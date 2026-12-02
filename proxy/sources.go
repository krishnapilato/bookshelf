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

const sourceTimeout = 4 * time.Second

// lookup interroga tutte le fonti in parallelo e unisce i risultati. Una fonte lenta o guasta non blocca le
// altre: si risponde con quello che è arrivato entro il tempo.
func lookup(ctx context.Context, sources []source, ask func(source, context.Context) ([]candidate, error)) []candidate {
	ctx, cancel := context.WithTimeout(ctx, sourceTimeout)
	defer cancel()
	var (
		mu  sync.Mutex
		all []candidate
		wg  sync.WaitGroup
	)
	for _, src := range sources {
		wg.Go(func() {
			found, err := ask(src, ctx)
			if err != nil {
				// Una fonte guasta non ferma le altre, ma resta nei log: senza, un libro "non trovato" non si spiega.
				slog.WarnContext(ctx, "fonte non disponibile", "fonte", src.Name(), "error", err)
				return
			}
			slog.InfoContext(ctx, "fonte", "fonte", src.Name(), "risultati", len(found))
			mu.Lock()
			all = append(all, found...)
			mu.Unlock()
		})
	}
	wg.Wait()
	return merge(all)
}

// merge unisce i candidati che parlano dello stesso libro (stesso ISBN, o stesso titolo e primo autore).
func merge(found []candidate) []candidate {
	var out []candidate
	index := map[string]int{}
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
			c.Agree = len(c.Authors) > 0
			index[key] = len(out)
			out = append(out, c)
			continue
		}
		have := &out[i]
		if fold(have.Title) != fold(c.Title) || (len(have.Authors) > 0 && len(c.Authors) > 0 && fold(first(have.Authors)) != fold(first(c.Authors))) {
			have.Agree = false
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

// getJSON scarica e decodifica una risposta JSON, con un limite di dimensione.
func getJSON(ctx context.Context, client *http.Client, address string, into any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, http.NoBody)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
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
	return json.NewDecoder(io.LimitReader(res.Body, 2<<20)).Decode(into)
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
