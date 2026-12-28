package proxy

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// database parla con Supabase (PostgREST) con la chiave segreta: è l'unico posto che la conosce.
type database struct {
	Client *http.Client
	URL    string // https://<ref>.supabase.co
	Key    string // sb_secret_…
}

func (db database) do(ctx context.Context, method, path string, body any, into any, prefer string) error {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(encoded)
	}
	req, err := http.NewRequestWithContext(ctx, method, db.URL+"/rest/v1/"+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("apikey", db.Key)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if prefer != "" {
		req.Header.Set("Prefer", prefer)
	}
	res, err := db.Client.Do(req)
	if err != nil {
		return err
	}
	// Errore di chiusura irrilevante: la risposta è già stata letta o scartata.
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode >= 300 {
		detail, _ := io.ReadAll(io.LimitReader(res.Body, 2048))
		return fmt.Errorf("database %s %s: %s %s", method, path, res.Status, detail)
	}
	if into == nil {
		return nil
	}
	return json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(into)
}

func (db database) rpc(ctx context.Context, name string, args any, into any) error {
	return db.do(ctx, http.MethodPost, "rpc/"+name, args, into, "")
}

// UseDevice trova il telefono non revocato con questo gettone (ne riceve l'impronta), ne segna l'uso e conta la
// richiesta. L'id è zero se il telefono non c'è; allowed è falso se il tetto della settimana o del mese è raggiunto.
func (db database) UseDevice(ctx context.Context, tokenHash string) (id int64, allowed bool, err error) {
	var rows []struct {
		ID      int64 `json:"id"`
		Allowed bool  `json:"allowed"`
	}
	if err := db.rpc(ctx, "proxy_device", map[string]string{"p_token_hash": tokenHash}, &rows); err != nil || len(rows) == 0 {
		return 0, false, err
	}
	return rows[0].ID, rows[0].Allowed, nil
}

// Allow conta una richiesta del personale e dice se rientra nel tetto della settimana e del mese.
func (db database) Allow(ctx context.Context) (allowed bool, err error) {
	err = db.rpc(ctx, "proxy_allow", map[string]any{}, &allowed)
	return allowed, err
}

// UsePairingCode consuma un codice monouso valido e restituisce il nome dato al telefono. Il PATCH con il
// filtro "non ancora usato" è atomico: due telefoni con lo stesso QR non vengono associati entrambi.
func (db database) UsePairingCode(ctx context.Context, codeHash string) (string, bool, error) {
	var rows []struct {
		Name string `json:"name"`
	}
	now := time.Now().UTC().Format(time.RFC3339)
	path := "pairing_codes?select=name&used_at=is.null&expires_at=gt." + url.QueryEscape(now) +
		"&code_hash=eq." + url.QueryEscape(codeHash)
	err := db.do(ctx, http.MethodPatch, path, map[string]string{"used_at": now}, &rows, "return=representation")
	if err != nil || len(rows) == 0 {
		return "", false, err
	}
	return rows[0].Name, true, nil
}

func (db database) AddDevice(ctx context.Context, name, tokenHash string) error {
	return db.do(ctx, http.MethodPost, "devices", map[string]string{"name": name, "token_hash": tokenHash}, nil, "return=minimal")
}

// CopiesByISBN dice quante copie ha già la biblioteca di ciascun ISBN.
func (db database) CopiesByISBN(ctx context.Context, isbns []string) (map[string]int, error) {
	out := map[string]int{}
	if len(isbns) == 0 {
		return out, nil
	}
	list := strings.Join(isbns, ",")
	var rows []struct {
		ISBN   string `json:"isbn"`
		Copies int    `json:"copies"`
	}
	if err := db.do(ctx, http.MethodGet, "books?select=isbn,copies&isbn=in.("+list+")", nil, &rows, ""); err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ISBN] = row.Copies
	}
	return out, nil
}

func (db database) CachedLookup(ctx context.Context, isbn string, maxAge time.Duration) ([]candidate, bool) {
	var rows []struct {
		Candidates []candidate `json:"candidates"`
	}
	since := time.Now().Add(-maxAge).UTC().Format(time.RFC3339)
	path := "lookup_cache?select=candidates&isbn=eq." + isbn + "&fetched_at=gt." + url.QueryEscape(since)
	if err := db.do(ctx, http.MethodGet, path, nil, &rows, ""); err != nil || len(rows) == 0 {
		return nil, false
	}
	return rows[0].Candidates, true
}

func (db database) StoreLookup(ctx context.Context, isbn string, candidates []candidate) {
	row := map[string]any{"isbn": isbn, "candidates": candidates, "fetched_at": time.Now().UTC().Format(time.RFC3339)}
	_ = db.do(ctx, http.MethodPost, "lookup_cache?on_conflict=isbn", row, nil, "resolution=merge-duplicates,return=minimal")
}

// registration è ciò che serve al telefono per mostrare il libro registrato e per "Annulla".
type registration struct {
	BookID    int64 `json:"bookId"`
	AddedCopy bool  `json:"addedCopy"`
}

// extras sono i dati in più che porta un import: copie, generi, colonne originali, registro dell'import.
type extras struct {
	Copies   int
	Genres   []string
	Original map[string]string
	Import   int64
}

func (db database) Register(ctx context.Context, c candidate, more extras) (registration, error) {
	status := "ready"
	if !c.Agree {
		status = "to_check"
	}
	args := map[string]any{
		"p_isbn": nullable(c.ISBN), "p_title": c.Title, "p_authors": c.Authors,
		"p_publisher": nullable(c.Publisher), "p_year": nullableInt(c.Year), "p_pages": nullableInt(c.Pages),
		"p_subjects": c.Subjects, "p_status": status,
	}
	if more.Copies > 1 {
		args["p_copies"] = more.Copies
	}
	if len(more.Genres) > 0 {
		args["p_genres"] = more.Genres
	}
	if len(more.Original) > 0 {
		args["p_original"] = more.Original
	}
	if more.Import > 0 {
		args["p_import"] = more.Import
	}
	var rows []struct {
		BookID    int64 `json:"book_id"`
		AddedCopy bool  `json:"added_copy"`
	}
	if err := db.rpc(ctx, "proxy_register", args, &rows); err != nil {
		return registration{}, err
	}
	if len(rows) == 0 {
		return registration{}, errors.New("proxy_register: nessuna riga")
	}
	return registration{BookID: rows[0].BookID, AddedCopy: rows[0].AddedCopy}, nil
}

// StaffMember verifica la sessione di chi usa il gestionale (il token di Supabase Auth) e che sia del personale.
func (db database) StaffMember(ctx context.Context, accessToken string) (bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, db.URL+"/auth/v1/user", http.NoBody)
	if err != nil {
		return false, err
	}
	req.Header.Set("apikey", db.Key)
	req.Header.Set("Authorization", "Bearer "+accessToken)
	res, err := db.Client.Do(req)
	if err != nil {
		return false, err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return false, nil
	}
	var user struct {
		ID string `json:"id"`
	}
	if decodeErr := json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&user); decodeErr != nil || user.ID == "" {
		return false, decodeErr
	}
	var rows []struct {
		UserID string `json:"user_id"`
	}
	err = db.do(ctx, http.MethodGet, "staff?select=user_id&user_id=eq."+url.QueryEscape(user.ID), nil, &rows, "")
	return len(rows) > 0, err
}

// OpenImport dice se un import esiste e non è stato annullato: solo allora gli si aggiungono libri.
func (db database) OpenImport(ctx context.Context, id int64) (bool, error) {
	var rows []struct {
		ID int64 `json:"id"`
	}
	err := db.do(ctx, http.MethodGet, fmt.Sprintf("imports?select=id&id=eq.%d&undone_at=is.null", id), nil, &rows, "")
	return len(rows) > 0, err
}

func (db database) Undo(ctx context.Context, r registration) (bool, error) {
	var done bool
	err := db.rpc(ctx, "proxy_undo", map[string]any{"p_book_id": r.BookID, "p_added_copy": r.AddedCopy}, &done)
	return done, err
}

// Remove toglie un libro dal catalogo; le sue prenotazioni spariscono con lui (on delete cascade).
func (db database) Remove(ctx context.Context, bookID int64) (bool, error) {
	var rows []struct {
		ID int64 `json:"id"`
	}
	err := db.do(ctx, http.MethodDelete, fmt.Sprintf("books?select=id&id=eq.%d", bookID), nil, &rows, "return=representation")
	return len(rows) > 0, err
}

// SetToCheck segna un libro da controllare (o toglie il segno). I libri ancora da completare non si toccano.
func (db database) SetToCheck(ctx context.Context, bookID int64, toCheck bool) (bool, error) {
	status, from := "to_check", "ready"
	if !toCheck {
		status, from = "ready", "to_check"
	}
	var rows []struct {
		ID int64 `json:"id"`
	}
	path := fmt.Sprintf("books?select=id&id=eq.%d&status=eq.%s", bookID, from)
	err := db.do(ctx, http.MethodPatch, path, map[string]string{"status": status}, &rows, "return=representation")
	return len(rows) > 0, err
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func nullableInt(n int) any {
	if n == 0 {
		return nil
	}
	return n
}
