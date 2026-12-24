package proxy

import (
	"context"
	"math/rand/v2"
	"net/http"
	"slices"
)

// Parole comuni nei titoli italiani: una a caso, una pagina a caso, e le fonti propongono un libro diverso ogni
// volta. Serve a "Simula lettura" sul telefono, per provare il flusso vero senza un libro in mano.
var demoWords = []string{
	"amore", "casa", "mare", "notte", "storia", "giardino", "viaggio", "montagna", "città", "fiume",
	"cucina", "inverno", "estate", "lettere", "memorie", "segreto", "isola", "bosco", "guerra", "pane",
}

// randomISBN cerca un libro vero a caso nelle fonti e ne restituisce l'ISBN-13.
func randomISBN(ctx context.Context, sources []source, pick func(n int) int) string {
	for range 3 {
		word := demoWords[pick(len(demoWords))]
		for _, src := range sources {
			found, err := src.ByText(ctx, word)
			if err != nil {
				continue
			}
			var isbns []string
			for _, c := range found {
				if isbn := normalizeISBN(c.ISBN); isbn != "" && c.Title != "" && len(c.Authors) > 0 {
					isbns = append(isbns, isbn)
				}
			}
			if len(isbns) > 0 {
				return isbns[pick(len(isbns))]
			}
		}
	}
	return ""
}

func (s *server) randomISBN(w http.ResponseWriter, r *http.Request) {
	sources := slices.Concat(s.Sources...)
	// Fonti, parola e libro a caso per la prova: nessun segreto dipende da questi numeri.
	rand.Shuffle(len(sources), func(i, j int) { sources[i], sources[j] = sources[j], sources[i] }) //nolint:gosec // casualità non crittografica, voluta
	isbn := randomISBN(r.Context(), sources, rand.IntN)
	if isbn == "" {
		fail(w, http.StatusBadGateway, "unavailable")
		return
	}
	reply(w, http.StatusOK, map[string]string{"isbn": isbn})
}
