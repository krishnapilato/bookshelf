package proxy

import (
	"cmp"
	"context"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// sbn è OPAC SBN, il catalogo collettivo delle biblioteche italiane: per i libri usciti in Italia la fonte più
// completa. È l'indirizzo che usa la sua app, senza chiave e senza garanzie: se cambia, rispondono le altre fonti.
type sbn struct {
	Client *http.Client
	Base   string
}

func (sbn) Name() string { return "OPAC SBN" }

type sbnRecord struct {
	ID        string   `json:"codiceIdentificativo"`
	ISBN      string   `json:"isbn"`
	Kind      string   `json:"tipo"`
	Title     string   `json:"titolo"`
	Author    string   `json:"autorePrincipale"`
	Names     []string `json:"nomi"`
	Published string   `json:"pubblicazione"`
	Extent    string   `json:"descrizioneFisica"`
	Dewey     string   `json:"classificazioneDewey"`
}

// ByISBN cerca il codice, poi apre la scheda completa, l'unica con le pagine e la classe Dewey.
func (o sbn) ByISBN(ctx context.Context, isbn string) ([]candidate, error) {
	books, err := o.search(ctx, isbn, isbn)
	// Un libro di prima del 2007 può essere a catalogo solo con le dieci cifre che ha stampate.
	if old := isbn10(isbn); err == nil && len(books) == 0 && old != "" {
		books, err = o.search(ctx, old, isbn)
	}
	if err != nil || len(books) == 0 {
		return nil, err
	}
	// Ogni ristampa ha la sua scheda, con lo stesso ISBN, e qualcuna è catalogata male ("Harper, Lee"). Vale l'autore
	// più frequente e, tra le sue, la scheda dell'anno mediano: un anno sbagliato sta di solito a un estremo.
	votes, most := map[string]int{}, 0
	for _, b := range books {
		votes[b.Author]++
		most = max(most, votes[b.Author])
	}
	books = slices.DeleteFunc(books, func(b sbnRecord) bool { return votes[b.Author] < most })
	slices.SortStableFunc(books, func(a, b sbnRecord) int {
		return cmp.Compare(sbnYear(a.Published), sbnYear(b.Published))
	})
	book := books[len(books)/2]
	var full sbnRecord
	if err := getJSON(ctx, o.Client, o.Base+"/opacmobilegw/full.json?bid="+url.QueryEscape(book.ID), &full); err != nil {
		// Senza la scheda completa il libro c'è lo stesso: mancano solo pagine e classe.
		slog.WarnContext(ctx, "scheda SBN non disponibile", "error", err)
	} else if full.Title != "" {
		book = full
	}
	return []candidate{{
		ISBN: isbn, Title: sbnTitle(book.Title), Authors: sbnAuthors(book), Publisher: sbnPublisher(book.Published),
		Year: sbnYear(book.Published), Pages: sbnPages(book.Extent), Subjects: sbnSubjects(book.Dewey),
		Sources: []string{o.Name()},
	}}, nil
}

// search cerca un codice, a dieci o tredici cifre, e tiene solo i libri a stampa che hanno davvero quell'ISBN.
func (o sbn) search(ctx context.Context, code, isbn string) ([]sbnRecord, error) {
	var res struct {
		Records []sbnRecord `json:"briefRecords"`
	}
	if err := getJSON(ctx, o.Client, o.Base+"/opacmobilegw/search.json?isbn="+url.QueryEscape(code), &res); err != nil {
		return nil, err
	}
	return slices.DeleteFunc(res.Records, func(b sbnRecord) bool {
		return b.ID == "" || b.Kind != "Testo a stampa" || normalizeISBN(b.ISBN) != isbn
	}), nil
}

// ByText non cerca: tra film, dischi e riviste, le parole di un frontespizio danno centinaia di risultati.
func (sbn) ByText(context.Context, string) ([]candidate, error) { return nil, nil }

var (
	// I due caratteri invisibili che racchiudono ciò che non conta per l'ordine: "Il " in "Il gattopardo".
	sbnMarks  = strings.NewReplacer("\u0088", "", "\u0089", "")
	sbnVolume = regexp.MustCompile(`^\[?\d+\]?: `)
	sbnDates  = regexp.MustCompile(`\s*<[^>]*>`)
	sbnLeaves = regexp.MustCompile(`(\d+)\]? p\.`)
)

// sbnTitle: da "1: Il gattopardo : romanzo / Giuseppe Tomasi" a "Il gattopardo". Il sottotitolo non lo danno nemmeno
// le altre fonti.
func sbnTitle(s string) string {
	s, _, _ = strings.Cut(s, " / ")
	s = sbnVolume.ReplaceAllString(sbnMarks.Replace(s), "")
	s, _, _ = strings.Cut(s, " : ")
	return s
}

// sbnAuthors: solo chi ha scritto il libro, non chi l'ha tradotto o curato, e con il nome prima del cognome.
func sbnAuthors(book sbnRecord) []string {
	var names []string
	for _, name := range book.Names {
		if author, ok := strings.CutPrefix(name, "[Autore]"); ok {
			names = append(names, author)
		}
	}
	if len(names) == 0 {
		names = append(names, book.Author)
	}
	for i, name := range names {
		name = sbnDates.ReplaceAllString(sbnMarks.Replace(name), "")
		if last, given, ok := strings.Cut(name, ", "); ok {
			name = given + " " + last
		}
		// La particella è un campo a parte: "Droste-Hülshoff, Annette : von".
		names[i] = strings.ReplaceAll(name, " : ", " ")
	}
	return names
}

// sbnPublisher: "Torino : Einaudi, 2015" dice luogo, editore e anno; con più editori conta il primo.
func sbnPublisher(s string) string {
	_, name, ok := strings.Cut(s, " : ")
	if !ok {
		return ""
	}
	if i := strings.LastIndex(name, ","); i >= 0 {
		name = name[:i]
	}
	name, _, _ = strings.Cut(name, " ; ")
	return strings.Trim(name, "[]")
}

// sbnYear guarda solo dopo l'ultima virgola: anche il nome di un editore può avere dei numeri.
func sbnYear(s string) int { return leadingYear(s[strings.LastIndex(s, ",")+1:]) }

// sbnPages: "XII, 341 p. ; 20 cm" sono 341 pagine.
func sbnPages(s string) int {
	found := sbnLeaves.FindStringSubmatch(s)
	if found == nil {
		return 0
	}
	// Una cifra troppo lunga dà zero, cioè "non si sa".
	pages, _ := strconv.Atoi(found[1])
	return pages
}

// sbnSubjects: "853.914 (23.) NARRATIVA ITALIANA" è una classe; dalle sue parole il database ricava il genere.
func sbnSubjects(dewey string) []string {
	_, class, _ := strings.Cut(dewey, ") ")
	return []string{strings.ToLower(class)}
}
