// Package proxy è la funzione che sta tra l'app Android e il resto del mondo: associa i telefoni, cerca i
// libri nelle fonti, li ripulisce e li scrive nel catalogo. La chiave di Supabase vive solo qui.
package proxy

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// server tiene insieme database, fonti e limiti. Con un server per test si sostituiscono database e fonti.
type server struct {
	DB      database
	Sources [][]source
	// Quante richieste per telefono, per persona del personale e per indirizzo, e quanti tentativi di associazione per
	// indirizzo. Il tetto della settimana e del mese sta nel database (proxy_allow): non si azzera quando la funzione si spegne.
	PerDevice  *limiter
	PerStaff   *limiter
	PerAddress *limiter
	Pairing    *limiter
}

const (
	maxBody     = 16 << 10
	cacheMaxAge = 30 * 24 * time.Hour
	maxText     = 300
	// Entro quanto deve arrivare una richiesta: chi la manda goccia a goccia non tiene occupata la funzione.
	readTimeout = 10 * time.Second
)

var (
	hexCode  = regexp.MustCompile(`^[0-9a-f]{48}$`)
	hexToken = regexp.MustCompile(`^[0-9a-f]{64}$`)
)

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
		// Prima di tutto il resto: un indirizzo che insiste non arriva né al database né alle fonti.
		if !s.PerAddress.Allow(clientAddress(r)) {
			fail(w, http.StatusTooManyRequests, "slow_down")
			return
		}
		receive(mux, readTimeout).ServeHTTP(w, r)
	})
}

// receive legge la richiesta per intero, entro una dimensione e un tempo, prima di lavorarci. La scadenza vale solo per
// la lettura: lasciata attiva, interromperebbe a metà un import lungo.
func receive(next http.Handler, within time.Duration) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Dove la scadenza non si può impostare resta quella di Cloud Run.
		control := http.NewResponseController(w)
		_ = control.SetReadDeadline(time.Now().Add(within))
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))
		if err != nil {
			fail(w, http.StatusBadRequest, "bad_request")
			return
		}
		_ = control.SetReadDeadline(time.Time{})
		r.Body = io.NopCloser(bytes.NewReader(body))
		next.ServeHTTP(w, r)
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

// overQuota: finito il tetto della settimana o del mese, si riparte da soli quando i giorni più vecchi escono dal conto.
func overQuota(w http.ResponseWriter, r *http.Request) {
	slog.ErrorContext(r.Context(), "tetto di richieste raggiunto")
	fail(w, http.StatusTooManyRequests, "slow_down")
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
	// Vale l'ultimo indirizzo, che lo aggiunge Google: quelli prima li può scrivere chi chiama.
	if forwarded := r.Header.Values("X-Forwarded-For"); len(forwarded) > 0 {
		all := strings.Join(forwarded, ",")
		return strings.TrimSpace(all[strings.LastIndex(all, ",")+1:])
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	return host
}

// device lascia passare solo i telefoni associati e non revocati, entro il loro limite di richieste.
func (s *server) device(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || !hexToken.MatchString(token) {
			fail(w, http.StatusUnauthorized, "not_paired")
			return
		}
		id, allowed, err := s.DB.UseDevice(r.Context(), hash(token))
		if err != nil {
			broken(w, r, err)
			return
		}
		if id == 0 {
			fail(w, http.StatusUnauthorized, "not_paired")
			return
		}
		if !allowed {
			overQuota(w, r)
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
	if !s.Pairing.Allow(clientAddress(r)) {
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
	found, settled := lookupISBN(ctx, s.Sources, isbn)
	// Con una fonte guasta un libro incompleto non si tiene da parte: la prossima volta può andare meglio.
	if len(found) > 0 && settled {
		s.DB.StoreLookup(ctx, isbn, found)
	}
	return found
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
	candidates := lookupText(r.Context(), slices.Concat(s.Sources...), text)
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
