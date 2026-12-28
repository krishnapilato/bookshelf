package proxy

import (
	"net/http"
	"strings"
	"unicode/utf8"
)

// Un import arriva a gruppi piccoli: ogni richiesta resta sotto il limite di dimensione e l'avanzamento si vede.
const (
	maxImportRows     = 25
	maxOriginalFields = 20
)

// importRow è un libro letto da un file del personale (Excel, CSV, MARC), già abbinato alle colonne nel browser.
// Il proxy non si fida: ripulisce tutto come per una scansione.
type importRow struct {
	ISBN      string            `json:"isbn"`
	Title     string            `json:"title"`
	Authors   []string          `json:"authors"`
	Publisher string            `json:"publisher"`
	Year      int               `json:"year"`
	Genres    []string          `json:"genres"`
	Copies    int               `json:"copies"`
	Original  map[string]string `json:"original"`
}

// importResult dice al gestionale che fine ha fatto ogni riga.
type importResult struct {
	Status  string `json:"status"` // added, copy, error
	BookID  int64  `json:"bookId,omitempty"`
	ToCheck bool   `json:"toCheck"`
}

// staff lascia passare solo chi è entrato nel gestionale ed è del personale (sessione di Supabase Auth).
func (s *server) staff(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || len(token) < 20 || len(token) > 4096 {
			fail(w, http.StatusUnauthorized, "not_staff")
			return
		}
		member, err := s.DB.StaffMember(r.Context(), token)
		if err != nil {
			broken(w, r, err)
			return
		}
		if !member || !s.PerStaff.Allow(hash(token)) {
			fail(w, http.StatusUnauthorized, "not_staff")
			return
		}
		allowed, err := s.DB.Allow(r.Context())
		if err != nil {
			broken(w, r, err)
			return
		}
		if !allowed {
			overQuota(w, r)
			return
		}
		next(w, r)
	}
}

// fill completa dalle fonti ciò che il file non dice (spesso il file ha solo l'ISBN, o il titolo senza autore).
func (s *server) fill(r *http.Request, row importRow) candidate {
	c := candidate{
		ISBN: normalizeISBN(row.ISBN), Title: row.Title, Authors: row.Authors,
		Publisher: row.Publisher, Year: row.Year, Sources: []string{"Import"},
	}
	complete := c.Title != "" && len(c.Authors) > 0
	if c.ISBN == "" || complete {
		c = clean(c)
		c.Agree = complete
		return c
	}
	found := s.findISBN(r.Context(), c.ISBN)
	if len(found) == 0 {
		c = clean(c)
		return c
	}
	best := found[0]
	c.Title = or(c.Title, best.Title)
	if len(c.Authors) == 0 {
		c.Authors = best.Authors
	}
	c.Publisher = or(c.Publisher, best.Publisher)
	if c.Year == 0 {
		c.Year = best.Year
	}
	c.Pages, c.Subjects = best.Pages, best.Subjects
	c = clean(c)
	c.Agree = best.Agree && c.Title != "" && len(c.Authors) > 0
	return c
}

// genres tiene al massimo due generi brevi e puliti.
func cleanGenres(list []string) []string {
	out := make([]string, 0, 2)
	for _, genre := range list {
		if genre = limit(tidy(genre), 40); genre != "" && len(out) < 2 {
			out = append(out, genre)
		}
	}
	return out
}

// cleanOriginal tiene le colonne non abbinate, ma entro limiti ragionevoli: nomi e valori corti, poche colonne.
func cleanOriginal(original map[string]string) map[string]string {
	out := map[string]string{}
	for key, value := range original {
		key, value = limit(tidy(key), 60), limit(tidy(value), 500)
		if key != "" && value != "" && utf8.ValidString(key+value) && len(out) < maxOriginalFields {
			out[key] = value
		}
	}
	return out
}

func (s *server) importBooks(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Import int64       `json:"import"`
		Rows   []importRow `json:"rows"`
	}
	if err := read(r, &body); err != nil || body.Import <= 0 || len(body.Rows) == 0 || len(body.Rows) > maxImportRows {
		fail(w, http.StatusBadRequest, "bad_import")
		return
	}
	open, err := s.DB.OpenImport(r.Context(), body.Import)
	if err != nil {
		broken(w, r, err)
		return
	}
	if !open {
		fail(w, http.StatusConflict, "import_closed")
		return
	}
	results := make([]importResult, 0, len(body.Rows))
	for _, row := range body.Rows {
		c := s.fill(r, row)
		// Niente si perde: una riga senza titolo entra lo stesso, da controllare, con i suoi dati originali.
		if c.Title == "" {
			c.Title, c.Agree = "Senza titolo", false
		}
		copies := min(max(row.Copies, 1), 99)
		saved, err := s.DB.Register(r.Context(), c, extras{
			Copies: copies, Genres: cleanGenres(row.Genres), Original: cleanOriginal(row.Original), Import: body.Import,
		})
		switch {
		case err != nil:
			results = append(results, importResult{Status: "error"})
		case saved.AddedCopy:
			results = append(results, importResult{Status: "copy", BookID: saved.BookID, ToCheck: !c.Agree})
		default:
			results = append(results, importResult{Status: "added", BookID: saved.BookID, ToCheck: !c.Agree})
		}
	}
	reply(w, http.StatusOK, map[string]any{"results": results})
}
