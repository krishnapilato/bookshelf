// Package proxy è la funzione che sta tra l'app Android e il resto del mondo: associa i telefoni, cerca i
// libri nelle fonti, li ripulisce e li scrive nel catalogo. Le chiavi (Supabase, Google Books) vivono solo qui.
package proxy

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// server tiene insieme database, fonti e limiti. Con un server per test si sostituiscono database e fonti.
type server struct {
	DB      database
	Sources []source
	// Quante richieste al minuto per telefono, e quanti tentativi di associazione per indirizzo ogni 10 minuti.
	PerDevice  *limiter
	PerStaff   *limiter
	PerAddress *limiter
}

const (
	maxBody     = 16 << 10
	cacheMaxAge = 30 * 24 * time.Hour
	maxText     = 300
)

var hexCode = regexp.MustCompile(`^[0-9a-f]{48}$`)

// Handler restituisce le rotte della funzione. Tutte le risposte sono JSON, senza cache.
func (s *server) Handler() http.Handler {
	mux := http.NewServeMux()
	// Chi apre l'indirizzo nel browser vede che il servizio è vivo; nessun dato, nessuna versione.
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, _ *http.Request) {
		reply(w, http.StatusOK, map[string]string{"service": "Bookshelf", "status": "ok"})
	})
	mux.HandleFunc("POST /v1/pair", s.pair)
	mux.HandleFunc("GET /v1/isbn/{isbn}", s.device(s.byISBN))
	mux.HandleFunc("POST /v1/text", s.device(s.byText))
	mux.HandleFunc("POST /v1/books", s.device(s.register))
	mux.HandleFunc("POST /v1/books/{id}/undo", s.device(s.undo))
	mux.HandleFunc("DELETE /v1/books/{id}", s.device(s.remove))
	mux.HandleFunc("PUT /v1/books/{id}/check", s.device(s.setToCheck))
	mux.HandleFunc("GET /v1/demo/isbn", s.device(s.randomISBN))
	mux.HandleFunc("POST /v1/import", s.staff(s.importBooks))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
		mux.ServeHTTP(w, r)
	})
}

func reply(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if body != nil {
		_ = json.NewEncoder(w).Encode(body)
	}
}

// fail risponde con un codice d'errore stabile, che l'app traduce in un messaggio per chi la usa.
func fail(w http.ResponseWriter, status int, code string) {
	reply(w, status, map[string]string{"error": code})
}

func broken(w http.ResponseWriter, r *http.Request, err error) {
	slog.ErrorContext(r.Context(), "richiesta non riuscita", "path", r.URL.Path, "error", err)
	fail(w, http.StatusBadGateway, "unavailable")
}

func read(r *http.Request, into any) error {
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(into); err != nil {
		return err
	}
	if decoder.More() {
		return errors.New("dati in più dopo il JSON")
	}
	return nil
}

func hash(secret string) string {
	sum := sha256.Sum256([]byte(secret))
	return hex.EncodeToString(sum[:])
}

func clientAddress(r *http.Request) string {
	// Su Cloud Run il primo indirizzo di X-Forwarded-For è quello del client.
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		return strings.TrimSpace(strings.Split(forwarded, ",")[0])
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	return host
}

// device lascia passare solo i telefoni associati e non revocati, entro il loro limite di richieste.
func (s *server) device(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || len(token) != 64 {
			fail(w, http.StatusUnauthorized, "not_paired")
			return
		}
		id, found, err := s.DB.DeviceByToken(r.Context(), hash(token))
		if err != nil {
			broken(w, r, err)
			return
		}
		if !found {
			fail(w, http.StatusUnauthorized, "not_paired")
			return
		}
		if !s.PerDevice.Allow(strconv.FormatInt(id, 10)) {
			fail(w, http.StatusTooManyRequests, "slow_down")
			return
		}
		next(w, r)
	}
}

// pair scambia il codice monouso del QR con un gettone tutto del telefono, che resta solo sul telefono.
func (s *server) pair(w http.ResponseWriter, r *http.Request) {
	if !s.PerAddress.Allow(clientAddress(r)) {
		fail(w, http.StatusTooManyRequests, "slow_down")
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := read(r, &body); err != nil || !hexCode.MatchString(body.Code) {
		fail(w, http.StatusBadRequest, "bad_code")
		return
	}
	name, ok, err := s.DB.UsePairingCode(r.Context(), hash(body.Code))
	if err != nil {
		broken(w, r, err)
		return
	}
	if !ok {
		fail(w, http.StatusForbidden, "code_expired")
		return
	}
	secret := make([]byte, 32)
	_, _ = rand.Read(secret)
	token := hex.EncodeToString(secret)
	if err := s.DB.AddDevice(r.Context(), name, hash(token)); err != nil {
		broken(w, r, err)
		return
	}
	reply(w, http.StatusOK, map[string]string{"token": token, "name": name})
}

// withCopies aggiunge a ogni candidato quante copie ne ha già la biblioteca.
func (s *server) withCopies(ctx context.Context, candidates []candidate) ([]candidate, error) {
	var isbns []string
	for _, c := range candidates {
		if c.ISBN != "" {
			isbns = append(isbns, c.ISBN)
		}
	}
	copies, err := s.DB.CopiesByISBN(ctx, isbns)
	if err != nil {
		return nil, err
	}
	for i := range candidates {
		candidates[i].CopiesInLibrary = copies[candidates[i].ISBN]
	}
	return candidates, nil
}

// findISBN chiede alle fonti (o alla cache di 30 giorni) che cosa sanno di un ISBN.
func (s *server) findISBN(ctx context.Context, isbn string) []candidate {
	candidates, cached := s.DB.CachedLookup(ctx, isbn, cacheMaxAge)
	// Anche ciò che viene dalla cache passa dalla pulizia: le regole possono essere cambiate da allora.
	for i := range candidates {
		candidates[i] = clean(candidates[i])
	}
	if cached {
		return candidates
	}
	found := lookup(ctx, s.Sources, func(src source, ctx context.Context) ([]candidate, error) {
		return src.ByISBN(ctx, isbn)
	})
	// Solo i risultati con questo ISBN: una fonte può rispondere con edizioni vicine.
	kept := found[:0]
	for _, c := range found {
		if c.ISBN == isbn {
			kept = append(kept, c)
		}
	}
	if len(kept) > 0 {
		s.DB.StoreLookup(ctx, isbn, kept)
	}
	return kept
}

func (s *server) byISBN(w http.ResponseWriter, r *http.Request) {
	isbn := normalizeISBN(r.PathValue("isbn"))
	if isbn == "" {
		fail(w, http.StatusBadRequest, "bad_isbn")
		return
	}
	candidates, err := s.withCopies(r.Context(), s.findISBN(r.Context(), isbn))
	if err != nil {
		broken(w, r, err)
		return
	}
	reply(w, http.StatusOK, map[string]any{"candidates": nonNil(candidates)})
}

func (s *server) byText(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Text string `json:"text"`
	}
	if err := read(r, &body); err != nil {
		fail(w, http.StatusBadRequest, "bad_text")
		return
	}
	text := limit(tidy(body.Text), maxText)
	if len([]rune(text)) < 3 {
		fail(w, http.StatusBadRequest, "bad_text")
		return
	}
	candidates := lookup(r.Context(), s.Sources, func(src source, ctx context.Context) ([]candidate, error) {
		return src.ByText(ctx, text)
	})
	if len(candidates) > 5 {
		candidates = candidates[:5]
	}
	candidates, err := s.withCopies(r.Context(), candidates)
	if err != nil {
		broken(w, r, err)
		return
	}
	reply(w, http.StatusOK, map[string]any{"candidates": nonNil(candidates)})
}

// register scrive il libro scelto sul telefono. I dati arrivano dal telefono, quindi si ripuliscono di nuovo:
// il proxy non si fida di nessuno.
func (s *server) register(w http.ResponseWriter, r *http.Request) {
	var body candidate
	if err := read(r, &body); err != nil {
		fail(w, http.StatusBadRequest, "bad_book")
		return
	}
	agree := body.Agree
	book := clean(body)
	if book.Title == "" || (body.ISBN != "" && book.ISBN == "") {
		fail(w, http.StatusBadRequest, "bad_book")
		return
	}
	book.Agree = agree && len(book.Authors) > 0
	saved, err := s.DB.Register(r.Context(), book, extras{})
	if err != nil {
		broken(w, r, err)
		return
	}
	reply(w, http.StatusOK, saved)
}

func bookID(r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id, err == nil && id > 0
}

func (s *server) undo(w http.ResponseWriter, r *http.Request) {
	id, ok := bookID(r)
	var body struct {
		AddedCopy bool `json:"addedCopy"`
	}
	if !ok || read(r, &body) != nil {
		fail(w, http.StatusBadRequest, "bad_book")
		return
	}
	done, err := s.DB.Undo(r.Context(), registration{BookID: id, AddedCopy: body.AddedCopy})
	if err != nil {
		broken(w, r, err)
		return
	}
	if !done {
		fail(w, http.StatusNotFound, "not_found")
		return
	}
	reply(w, http.StatusNoContent, nil)
}

// remove toglie un libro dal catalogo, dopo la conferma sul telefono. Le prenotazioni se ne vanno con lui.
func (s *server) remove(w http.ResponseWriter, r *http.Request) {
	id, ok := bookID(r)
	if !ok {
		fail(w, http.StatusBadRequest, "bad_book")
		return
	}
	done, err := s.DB.Remove(r.Context(), id)
	if err != nil {
		broken(w, r, err)
		return
	}
	if !done {
		fail(w, http.StatusNotFound, "not_found")
		return
	}
	reply(w, http.StatusNoContent, nil)
}

func (s *server) setToCheck(w http.ResponseWriter, r *http.Request) {
	id, ok := bookID(r)
	var body struct {
		ToCheck bool `json:"toCheck"`
	}
	if !ok || read(r, &body) != nil {
		fail(w, http.StatusBadRequest, "bad_book")
		return
	}
	if _, err := s.DB.SetToCheck(r.Context(), id, body.ToCheck); err != nil {
		broken(w, r, err)
		return
	}
	// Un libro ancora da completare resta com'è: non è un errore per chi tocca il pulsante.
	reply(w, http.StatusNoContent, nil)
}

func nonNil(c []candidate) []candidate {
	if c == nil {
		return []candidate{}
	}
	return c
}
