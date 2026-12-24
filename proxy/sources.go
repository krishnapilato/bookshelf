package proxy

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"
)

// candidate è un libro come lo propongono le fonti, già ripulito e unito: ciò che il telefono mostra.
type candidate struct {
	Key       string   `json:"key"`
	ISBN      string   `json:"isbn,omitempty"`
	Title     string   `json:"title"`
	Authors   []string `json:"authors"`
	Publisher string   `json:"publisher,omitempty"`
	Year      int      `json:"year,omitempty"`
	Pages     int      `json:"pages,omitempty"`
	Subjects  []string `json:"subjects,omitempty"`
	// Quante copie ha già la biblioteca: > 0 vuol dire che registrarlo aggiunge una copia.
	CopiesInLibrary int `json:"copiesInLibrary"`
	// Le fonti che l'hanno trovato e se concordano su titolo e autore: se no, il libro va controllato.
	Sources []string `json:"sources"`
	Agree   bool     `json:"agree"`
}

// source è una fonte di dati bibliografici.
type source interface {
	Name() string
	ByISBN(ctx context.Context, isbn string) ([]candidate, error)
	ByText(ctx context.Context, text string) ([]candidate, error)
}

const (
	sourceTimeout = 4 * time.Second
	// Quanto si aspetta un gruppo di fonti prima di chiedere anche al successivo: di solito bastano pochi decimi.
	stepPatience = time.Second
)

// lookupISBN chiede a un gruppo di fonti alla volta, dal più affidabile, e passa al successivo solo se manca ancora
// qualcosa; si ferma appena il libro è completo. Un gruppo guasto non fa perdere tempo, uno lento al massimo
// stepPatience. settled dice se il risultato è definitivo: completo, o incompleto pur avendo risposto tutte le fonti.
func lookupISBN(ctx context.Context, steps [][]source, isbn string) (found []candidate, settled bool) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	type answer struct {
		source int
		found  []candidate
		err    error
	}
	sources := slices.Concat(steps...)
	// Con un posto per fonte, chi risponde quando si è già finito non resta appeso.
	arrived := make(chan answer, len(sources))
	patience := time.NewTimer(stepPatience)
	defer patience.Stop()
	asked, answered, failed := 0, 0, false
	askNext := func() {
		if len(steps) == 0 {
			return
		}
		for range steps[0] {
			go func(i int) {
				limited, stop := context.WithTimeout(ctx, sourceTimeout)
				defer stop()
				books, err := sources[i].ByISBN(limited, isbn)
				arrived <- answer{i, books, err}
			}(asked)
			asked++
		}
		steps = steps[1:]
		patience.Reset(stepPatience)
	}
	answers := make([][]candidate, len(sources))
	for askNext(); answered < asked; {
		select {
		case a := <-arrived:
			answered++
			name := sources[a.source].Name()
			if a.err != nil {
				// Una fonte guasta non ferma le altre, ma resta nei log: senza, un libro "non trovato" non si spiega.
				slog.WarnContext(ctx, "fonte non disponibile", "fonte", name, "error", a.err)
				failed = true
			} else {
				slog.InfoContext(ctx, "fonte", "fonte", name, "risultati", len(a.found))
				// Solo i risultati con questo ISBN: una fonte può rispondere con edizioni vicine.
				answers[a.source] = slices.DeleteFunc(a.found, func(c candidate) bool { return normalizeISBN(c.ISBN) != isbn })
				found = merge(slices.Concat(answers...))
				if len(found) > 0 && complete(found[0]) {
					return found, true
				}
			}
			if answered == asked {
				askNext()
			}
		case <-patience.C:
			askNext()
		}
	}
	return found, !failed
}

// complete dice se di un libro si sa tutto ciò che le fonti possono dire, argomento compreso.
func complete(c candidate) bool {
	return c.Title != "" && len(c.Authors) > 0 && c.Publisher != "" && c.Year != 0 && c.Pages != 0 && len(c.Subjects) > 0
}

// lookupText interroga tutte le fonti in parallelo e unisce i risultati nell'ordine delle fonti, non in quello di arrivo:
// la prima ha la precedenza, le altre riempiono ciò che le manca. Una fonte lenta o guasta non blocca le altre: si
// risponde con quello che è arrivato entro il tempo.
func lookupText(ctx context.Context, sources []source, text string) []candidate {
	ctx, cancel := context.WithTimeout(ctx, sourceTimeout)
	defer cancel()
	answers := make([][]candidate, len(sources))
	var wg sync.WaitGroup
	for i, src := range sources {
		wg.Go(func() {
			found, err := src.ByText(ctx, text)
			if err != nil {
				slog.WarnContext(ctx, "fonte non disponibile", "fonte", src.Name(), "error", err)
				return
			}
			slog.InfoContext(ctx, "fonte", "fonte", src.Name(), "risultati", len(found))
			answers[i] = found
		})
	}
	wg.Wait()
	return merge(slices.Concat(answers...))
}

// merge unisce i candidati che parlano dello stesso libro (stesso ISBN, o stesso titolo e primo autore).
func merge(found []candidate) []candidate {
	var out []candidate
	index := map[string]int{}
	disputed := map[int]bool{}
	for _, c := range found {
		c = clean(c)
		if c.Title == "" {
			continue
		}
		key := c.ISBN
		if key == "" {
			key = "t:" + fold(c.Title) + "|" + fold(first(c.Authors))
		}
		i, seen := index[key]
		if !seen {
			c.Key = key
			index[key] = len(out)
			out = append(out, c)
			continue
		}
		have := &out[i]
		if !same(have.Title, c.Title) ||
			(len(have.Authors) > 0 && len(c.Authors) > 0 && !same(strings.Join(have.Authors, " "), strings.Join(c.Authors, " "))) {
			disputed[i] = true
		}
		if len(have.Authors) == 0 {
			have.Authors = c.Authors
		}
		have.Publisher = or(have.Publisher, c.Publisher)
		if have.Year == 0 {
			have.Year = c.Year
		}
		if have.Pages == 0 {
			have.Pages = c.Pages
		}
		for _, s := range c.Subjects {
			if len(have.Subjects) < 10 && !slices.Contains(have.Subjects, s) {
				have.Subjects = append(have.Subjects, s)
			}
		}
		have.Sources = append(have.Sources, c.Sources...)
	}
	// Alla fine: l'autore che manca alla prima fonte può averlo detto un'altra.
	for i := range out {
		out[i].Agree = len(out[i].Authors) > 0 && !disputed[i]
	}
	return out
}

// clean rimette in forma i dati di una fonte: spazi, lunghezze, anni impossibili.
func clean(c candidate) candidate {
	c.ISBN = normalizeISBN(c.ISBN)
	c.Title = limit(tidy(c.Title), 200)
	// Mai nil: in JSON una lista vuota resta [], non null (l'app si aspetta sempre una lista).
	authors := make([]string, 0, len(c.Authors))
	for _, a := range c.Authors {
		if a = limit(tidy(a), 120); a != "" && len(authors) < 10 && !slices.Contains(authors, a) {
			authors = append(authors, a)
		}
	}
	c.Authors = authors
	c.Publisher = limit(tidy(c.Publisher), 120)
	if c.Year < 1450 || c.Year > time.Now().Year()+1 {
		c.Year = 0
	}
	if c.Pages < 1 || c.Pages > 20000 {
		c.Pages = 0
	}
	subjects := make([]string, 0, len(c.Subjects))
	for _, s := range c.Subjects {
		if s = limit(tidy(s), 80); s != "" && len(subjects) < 10 {
			subjects = append(subjects, s)
		}
	}
	c.Subjects = subjects
	if c.Sources == nil {
		c.Sources = []string{}
	}
	return c
}

func tidy(s string) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, s)
	return strings.Join(strings.Fields(s), " ")
}

func limit(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return strings.TrimSpace(string(r[:n]))
	}
	return s
}

// fold confronta i testi senza accenti, maiuscole e punteggiatura.
func fold(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(strings.ToLower(s)) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// same dice se due titoli, o due autori, sono gli stessi scritti in modo diverso: più di metà delle parole del più
// corto sta anche nell'altro, in qualsiasi ordine. Così un sottotitolo o un'iniziale non chiedono un controllo.
func same(a, b string) bool {
	x, y := words(a), words(b)
	if len(x) == 0 || len(y) == 0 {
		return fold(a) == fold(b)
	}
	shared := 0
	for w := range x {
		if y[w] {
			shared++
		}
	}
	return 2*shared > min(len(x), len(y))
}

// words sono le parole diverse di un testo, senza accenti né lettere sole (iniziali, articoli con l'apostrofo).
func words(s string) map[string]bool {
	out := map[string]bool{}
	for _, w := range strings.FieldsFunc(s, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) && !unicode.IsMark(r) }) {
		if w = fold(w); utf8.RuneCountInString(w) > 1 {
			out[w] = true
		}
	}
	return out
}

func first(list []string) string {
	if len(list) == 0 {
		return ""
	}
	return list[0]
}

func or(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// leadingYear prende l'anno da date come "1980", "May 1980" o "1980-05-01".
func leadingYear(date string) int {
	for _, field := range strings.FieldsFunc(date, func(r rune) bool { return r < '0' || r > '9' }) {
		if len(field) == 4 {
			year, _ := strconv.Atoi(field)
			return year
		}
	}
	return 0
}

func getJSON(ctx context.Context, client *http.Client, address string, into any) error {
	return get(ctx, client, address, "application/json", func(body io.Reader) error { return json.NewDecoder(body).Decode(into) })
}

// get scarica una risposta e la fa leggere, con un limite di dimensione.
func get(ctx context.Context, client *http.Client, address, accept string, decode func(io.Reader) error) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, http.NoBody)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", accept)
	req.Header.Set("User-Agent", "Bookshelf/1.0 (catalogo di una biblioteca comunale)")
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	// Errore di chiusura irrilevante: la risposta è già stata letta o scartata.
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("%s: %s", req.URL.Host, res.Status)
	}
	return decode(io.LimitReader(res.Body, 2<<20))
}

// openLibrary: catalogo aperto dell'Internet Archive, senza chiave.
type openLibrary struct {
	Client *http.Client
	Base   string
}

func (openLibrary) Name() string { return "Open Library" }

type olSearch struct {
	Docs []struct {
		Title      string   `json:"title"`
		Authors    []string `json:"author_name"`
		Publishers []string `json:"publisher"`
		Year       int      `json:"first_publish_year"`
		Pages      int      `json:"number_of_pages_median"`
		Subjects   []string `json:"subject"`
		ISBNs      []string `json:"isbn"`
		Language   []string `json:"language"`
	} `json:"docs"`
}

const olFields = "title,author_name,publisher,first_publish_year,number_of_pages_median,subject,isbn,language"

func (o openLibrary) search(ctx context.Context, query url.Values, isbn string) ([]candidate, error) {
	query.Set("fields", olFields)
	query.Set("limit", "5")
	var res olSearch
	if err := getJSON(ctx, o.Client, o.Base+"/search.json?"+query.Encode(), &res); err != nil {
		return nil, err
	}
	var out []candidate
	for _, d := range res.Docs {
		code := isbn
		if code == "" {
			code = firstValidISBN(d.ISBNs)
		}
		out = append(out, candidate{
			ISBN: code, Title: d.Title, Authors: d.Authors, Publisher: first(d.Publishers),
			Year: d.Year, Pages: d.Pages, Subjects: d.Subjects, Sources: []string{o.Name()},
		})
	}
	return out, nil
}

func (o openLibrary) ByISBN(ctx context.Context, isbn string) ([]candidate, error) {
	return o.search(ctx, url.Values{"isbn": {isbn}}, isbn)
}

func (o openLibrary) ByText(ctx context.Context, text string) ([]candidate, error) {
	return o.search(ctx, url.Values{"q": {text}}, "")
}

// googleBooks: senza chiave funziona con una quota ridotta; con GOOGLE_BOOKS_KEY la quota è piena.
type googleBooks struct {
	Client *http.Client
	Base   string
	Key    string
}

func (googleBooks) Name() string { return "Google Books" }

type gbSearch struct {
	Items []struct {
		Info struct {
			Title       string   `json:"title"`
			Subtitle    string   `json:"subtitle"`
			Authors     []string `json:"authors"`
			Publisher   string   `json:"publisher"`
			Published   string   `json:"publishedDate"`
			Pages       int      `json:"pageCount"`
			Categories  []string `json:"categories"`
			Identifiers []struct {
				Type string `json:"type"`
				ID   string `json:"identifier"`
			} `json:"industryIdentifiers"`
		} `json:"volumeInfo"`
	} `json:"items"`
}

func (g googleBooks) search(ctx context.Context, q string, isbn string) ([]candidate, error) {
	query := url.Values{"q": {q}, "maxResults": {"5"}, "printType": {"books"}}
	if g.Key != "" {
		query.Set("key", g.Key)
	}
	var res gbSearch
	if err := getJSON(ctx, g.Client, g.Base+"/books/v1/volumes?"+query.Encode(), &res); err != nil {
		return nil, err
	}
	var out []candidate
	for _, item := range res.Items {
		info := item.Info
		code := isbn
		if code == "" {
			var ids []string
			for _, id := range info.Identifiers {
				ids = append(ids, id.ID)
			}
			code = firstValidISBN(ids)
		}
		out = append(out, candidate{
			ISBN: code, Title: info.Title, Authors: info.Authors, Publisher: info.Publisher,
			Year: leadingYear(info.Published), Pages: info.Pages, Subjects: info.Categories,
			Sources: []string{g.Name()},
		})
	}
	return out, nil
}

func (g googleBooks) ByISBN(ctx context.Context, isbn string) ([]candidate, error) {
	return g.search(ctx, "isbn:"+isbn, isbn)
}

func (g googleBooks) ByText(ctx context.Context, text string) ([]candidate, error) {
	return g.search(ctx, text, "")
}

func firstValidISBN(codes []string) string {
	for _, code := range codes {
		if isbn := normalizeISBN(code); isbn != "" {
			return isbn
		}
	}
	return ""
}
