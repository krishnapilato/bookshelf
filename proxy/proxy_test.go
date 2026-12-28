package proxy

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestNormalizeISBN(t *testing.T) {
	cases := map[string]string{
		"978-88-04-66829-9": "9788804668299",
		"9788804668299":     "9788804668299",
		"9788804668294":     "", // cifra di controllo sbagliata
		"88-04-66829-0":     "", // ISBN-10 non valido
		"0-306-40615-2":     "9780306406157",
		"080442957X":        "9780804429573",
		"1234567890123":     "", // non è un libro (niente 978/979)
		"97888O4668293":     "",
		"":                  "",
	}
	for in, want := range cases {
		if got := normalizeISBN(in); got != want {
			t.Errorf("normalizeISBN(%q) = %q, voglio %q", in, got, want)
		}
	}
}

func TestMergeJoinsSourcesAndFlagsDisagreement(t *testing.T) {
	got := merge([]candidate{
		{ISBN: "9788804668299", Title: " Il  nome della rosa ", Authors: []string{"Umberto Eco"}, Sources: []string{"A"}},
		{ISBN: "9788804668299", Title: "Il nome della rosa", Authors: []string{"Umberto Eco"}, Year: 1980, Publisher: "Bompiani", Sources: []string{"B"}},
		{ISBN: "9780306406157", Title: "Un libro", Authors: []string{"Anna Rossi"}, Sources: []string{"A"}},
		{ISBN: "9780306406157", Title: "Un altro titolo", Authors: []string{"Anna Rossi"}, Sources: []string{"B"}},
		{Title: "", Authors: []string{"Nessuno"}},
	})
	if len(got) != 2 {
		t.Fatalf("voglio 2 candidati, ho %d: %+v", len(got), got)
	}
	rosa := got[0]
	if rosa.Title != "Il nome della rosa" || rosa.Year != 1980 || rosa.Publisher != "Bompiani" || !rosa.Agree {
		t.Errorf("unione sbagliata: %+v", rosa)
	}
	if strings.Join(rosa.Sources, ",") != "A,B" {
		t.Errorf("fonti: %v", rosa.Sources)
	}
	if got[1].Agree {
		t.Errorf("titoli diversi devono chiedere un controllo: %+v", got[1])
	}
}

func TestCleanDropsImpossibleValues(t *testing.T) {
	c := clean(candidate{Title: "T\x00itolo", Year: 1200, Pages: -3, Authors: []string{"A", "A", " "}, ISBN: "123"})
	if c.Title != "T itolo" || c.Year != 0 || c.Pages != 0 || len(c.Authors) != 1 || c.ISBN != "" {
		t.Errorf("pulizia: %+v", c)
	}
}

func TestLimiter(t *testing.T) {
	now := time.Unix(0, 0)
	l := newLimiter(2, time.Minute)
	l.clock = func() time.Time { return now }
	first, second, third := l.Allow("a"), l.Allow("a"), l.Allow("a")
	if !first || !second || third {
		t.Fatal("il terzo tentativo nel minuto deve fermarsi")
	}
	if !l.Allow("b") {
		t.Fatal("ogni chiave ha il suo limite")
	}
	now = now.Add(61 * time.Second)
	if !l.Allow("a") {
		t.Fatal("dopo un minuto si riparte")
	}
}

// fakeDB imita le poche chiamate PostgREST del proxy e registra cosa riceve.
type fakeDB struct {
	mu       sync.Mutex
	pairName string
	devices  map[string]int64
	calls    []string
	books    map[string]int
	full     bool // il tetto della settimana o del mese è raggiunto
}

func (f *fakeDB) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if r.Header.Get("apikey") != "sb_secret_test" {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	body, _ := io.ReadAll(r.Body)
	f.calls = append(f.calls, r.Method+" "+r.URL.Path)
	q := r.URL.Query()
	switch {
	case r.URL.Path == "/rest/v1/pairing_codes" && r.Method == http.MethodPatch:
		if f.pairName == "" || q.Get("code_hash") != "eq."+hash(strings.Repeat("ab", 24)) {
			_, _ = w.Write([]byte(`[]`))
			return
		}
		_, _ = w.Write([]byte(`[{"name":"` + f.pairName + `"}]`))
		f.pairName = ""
	case r.URL.Path == "/rest/v1/devices" && r.Method == http.MethodPost:
		var d struct {
			TokenHash string `json:"token_hash"`
		}
		_ = json.Unmarshal(body, &d)
		f.devices[d.TokenHash] = int64(len(f.devices) + 1)
		w.WriteHeader(http.StatusCreated)
	case r.URL.Path == "/rest/v1/rpc/proxy_device":
		var args struct {
			TokenHash string `json:"p_token_hash"`
		}
		_ = json.Unmarshal(body, &args)
		id, ok := f.devices[args.TokenHash]
		if !ok {
			_, _ = w.Write([]byte(`[]`))
			return
		}
		_ = json.NewEncoder(w).Encode([]map[string]any{{"id": id, "allowed": !f.full}})
	case r.URL.Path == "/rest/v1/rpc/proxy_allow":
		_ = json.NewEncoder(w).Encode(!f.full)
	case r.URL.Path == "/auth/v1/user":
		if r.Header.Get("Authorization") != "Bearer "+staffToken {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		_, _ = w.Write([]byte(`{"id":"utente-1"}`))
	case r.URL.Path == "/rest/v1/staff":
		_, _ = w.Write([]byte(`[{"user_id":"utente-1"}]`))
	case r.URL.Path == "/rest/v1/imports":
		if q.Get("id") == "eq.7" {
			_, _ = w.Write([]byte(`[{"id":7}]`))
			return
		}
		_, _ = w.Write([]byte(`[]`))
	case r.URL.Path == "/rest/v1/lookup_cache":
		_, _ = w.Write([]byte(`[]`))
	case r.URL.Path == "/rest/v1/rpc/proxy_register":
		f.calls = append(f.calls, "args="+string(body))
		var args struct {
			ISBN   *string `json:"p_isbn"`
			Status string  `json:"p_status"`
		}
		_ = json.Unmarshal(body, &args)
		key := ""
		if args.ISBN != nil {
			key = *args.ISBN
		}
		f.books[key]++
		f.calls = append(f.calls, "status="+args.Status)
		_, _ = w.Write([]byte(`[{"book_id":7,"added_copy":` + map[bool]string{true: "true", false: "false"}[f.books[key] > 1] + `}]`))
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

func testServer(t *testing.T, db *fakeDB) *httptest.Server {
	t.Helper()
	backend := httptest.NewServer(db)
	t.Cleanup(backend.Close)
	s := &server{
		DB:         database{Client: backend.Client(), URL: backend.URL, Key: "sb_secret_test"},
		PerDevice:  newLimiter(100, time.Minute),
		PerAddress: newLimiter(100, time.Minute),
		Pairing:    newLimiter(3, time.Minute),
		PerStaff:   newLimiter(100, time.Minute),
	}
	front := httptest.NewServer(s.Handler())
	t.Cleanup(front.Close)
	return front
}

func call(t *testing.T, method, url, token, body string) (int, map[string]any) {
	t.Helper()
	req, _ := http.NewRequestWithContext(context.Background(), method, url, strings.NewReader(body))
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	// Errore di chiusura irrilevante: la risposta è già stata letta o scartata.
	defer func() { _ = res.Body.Close() }()
	out := map[string]any{}
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestPairingThenRegistering(t *testing.T) {
	db := &fakeDB{pairName: "Telefono del banco", devices: map[string]int64{}, books: map[string]int{}}
	front := testServer(t, db)

	if status, _ := call(t, "POST", front.URL+"/v1/books", "", `{"title":"X"}`); status != http.StatusUnauthorized {
		t.Fatalf("senza associazione: %d", status)
	}
	code := strings.Repeat("ab", 24)
	status, paired := call(t, "POST", front.URL+"/v1/pair", "", `{"code":"`+code+`"}`)
	token, _ := paired["token"].(string)
	if status != http.StatusOK || len(token) != 64 || paired["name"] != "Telefono del banco" {
		t.Fatalf("associazione: %d %v", status, paired)
	}
	if again, _ := call(t, "POST", front.URL+"/v1/pair", "", `{"code":"`+code+`"}`); again != http.StatusForbidden {
		t.Fatalf("un codice vale una volta sola: %d", again)
	}

	book := `{"key":"k","isbn":"978-88-04-66829-9","title":"Il nome della rosa","authors":["Umberto Eco"],"copiesInLibrary":0,"sources":["A"],"agree":true}`
	status, first := call(t, "POST", front.URL+"/v1/books", token, book)
	if status != http.StatusOK || first["addedCopy"] != false {
		t.Fatalf("registrazione: %d %v", status, first)
	}
	_, second := call(t, "POST", front.URL+"/v1/books", token, book)
	if second["addedCopy"] != true {
		t.Fatalf("lo stesso ISBN aggiunge una copia: %v", second)
	}
	if !strings.Contains(strings.Join(db.calls, " "), "status=ready") {
		t.Errorf("fonti concordi: pronto. Chiamate: %v", db.calls)
	}

	noAuthor := `{"key":"k","title":"Senza autore","authors":[],"copiesInLibrary":0,"sources":["A"],"agree":true}`
	call(t, "POST", front.URL+"/v1/books", token, noAuthor)
	if !strings.Contains(strings.Join(db.calls, " "), "status=to_check") {
		t.Errorf("senza autore va controllato. Chiamate: %v", db.calls)
	}

	if status, _ := call(t, "POST", front.URL+"/v1/books", token, `{"title":"X","isbn":"123"}`); status != http.StatusBadRequest {
		t.Errorf("un ISBN sbagliato non entra: %d", status)
	}
	if status, _ := call(t, "POST", front.URL+"/v1/books", token, `{"title":"X","evil":1}`); status != http.StatusBadRequest {
		t.Errorf("campi sconosciuti rifiutati: %d", status)
	}
}

func TestPairingIsRateLimited(t *testing.T) {
	front := testServer(t, &fakeDB{devices: map[string]int64{}, books: map[string]int{}})
	var last int
	for range 4 {
		last, _ = call(t, "POST", front.URL+"/v1/pair", "", `{"code":"`+strings.Repeat("cd", 24)+`"}`)
	}
	if last != http.StatusTooManyRequests {
		t.Fatalf("al quarto tentativo in un minuto: %d", last)
	}
}

func TestAddressComesFromGoogleNotFromTheCaller(t *testing.T) {
	r := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", http.NoBody)
	r.Header.Add("X-Forwarded-For", "203.0.113.1, 203.0.113.2")
	r.Header.Add("X-Forwarded-For", "198.51.100.7")
	if got := clientAddress(r); got != "198.51.100.7" {
		t.Errorf("indirizzo %q: i primi li scrive chi chiama", got)
	}
}

func TestSlowSendersAreCutOffButSlowWorkIsNot(t *testing.T) {
	const within = 100 * time.Millisecond
	front := httptest.NewServer(receive(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-r.Context().Done():
		case <-time.After(3 * within):
			w.WriteHeader(http.StatusNoContent)
		}
	}), within))
	defer front.Close()
	if status, _ := call(t, "POST", front.URL, "", `{}`); status != http.StatusNoContent {
		t.Errorf("un lavoro lungo non va interrotto: %d", status)
	}
	if status, _ := call(t, "POST", front.URL, "", strings.Repeat("x", maxBody+1)); status != http.StatusBadRequest {
		t.Errorf("richiesta troppo grande: %d", status)
	}

	conn, err := (&net.Dialer{}).DialContext(t.Context(), "tcp", front.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
	// Promette dieci byte e ne manda uno.
	_, _ = conn.Write([]byte("POST / HTTP/1.1\r\nHost: prova\r\nContent-Length: 10\r\n\r\n{"))
	line, err := bufio.NewReader(conn).ReadString('\n')
	if err != nil || !strings.Contains(line, "400") {
		t.Errorf("chi manda goccia a goccia va fermato: %q, %v", line, err)
	}
}

func TestInsistentAddressNeverReachesTheDatabase(t *testing.T) {
	db := &fakeDB{devices: map[string]int64{}}
	front := testServer(t, db)
	token := strings.Repeat("ab", 32)
	for range 100 {
		if status, _ := call(t, "GET", front.URL+"/v1/isbn/9788804668299", token, ""); status != http.StatusUnauthorized {
			t.Fatalf("gettone inventato: %d", status)
		}
	}
	if status, _ := call(t, "GET", front.URL+"/v1/isbn/9788804668299", token, ""); status != http.StatusTooManyRequests {
		t.Fatalf("oltre il limite dell'indirizzo: %d", status)
	}
	if len(db.calls) != 100 {
		t.Errorf("chiamate al database %d, voglio 100", len(db.calls))
	}
}

func TestFullQuotaStopsPhonesAndStaff(t *testing.T) {
	token := strings.Repeat("ab", 32)
	db := &fakeDB{devices: map[string]int64{hash(token): 1}, books: map[string]int{}, full: true}
	front := testServer(t, db)
	if status, _ := call(t, "POST", front.URL+"/v1/books", token, `{"title":"X"}`); status != http.StatusTooManyRequests {
		t.Errorf("telefono oltre il tetto: %d", status)
	}
	if status, _ := call(t, "POST", front.URL+"/v1/import", staffToken, `{"import":7,"rows":[{"title":"X"}]}`); status != http.StatusTooManyRequests {
		t.Errorf("import oltre il tetto: %d", status)
	}
	if len(db.books) != 0 {
		t.Errorf("oltre il tetto non si scrive niente: %v", db.books)
	}
}

func TestLimiterForgetsOldKeysAndStaysSmall(t *testing.T) {
	now := time.Unix(0, 0)
	l := newLimiter(1, time.Minute)
	l.clock = func() time.Time { return now }
	for i := range maxKeys {
		l.Allow(strconv.Itoa(i))
	}
	if l.Allow("nuova") {
		t.Error("memoria piena di chiavi recenti: una nuova aspetta")
	}
	now = now.Add(time.Minute)
	if !l.Allow("nuova") || len(l.seen) != 1 {
		t.Errorf("passata la finestra le vecchie spariscono: ne restano %d", len(l.seen))
	}
}

type fakeSource struct{ found []candidate }

func (fakeSource) Name() string                                          { return "finta" }
func (f fakeSource) ByISBN(context.Context, string) ([]candidate, error) { return f.found, nil }
func (f fakeSource) ByText(context.Context, string) ([]candidate, error) { return f.found, nil }

func TestRandomISBNSkipsBooksWithoutAuthorOrValidCode(t *testing.T) {
	fake := fakeSource{found: []candidate{
		{ISBN: "123", Title: "Codice sbagliato", Authors: []string{"A"}},
		{ISBN: "9780306406157", Title: "Senza autore"},
		{ISBN: "9788804668299", Title: "Il nome della rosa", Authors: []string{"Umberto Eco"}},
	}}
	if got := randomISBN(context.Background(), []source{fake}, func(int) int { return 0 }); got != "9788804668299" {
		t.Fatalf("voglio il solo libro valido, ho %q", got)
	}
	if got := randomISBN(context.Background(), []source{fakeSource{}}, func(int) int { return 0 }); got != "" {
		t.Fatalf("senza risultati: %q", got)
	}
}

func TestRootSaysTheServiceIsUp(t *testing.T) {
	front := testServer(t, &fakeDB{devices: map[string]int64{}, books: map[string]int{}})
	status, body := call(t, "GET", front.URL+"/", "", "")
	if status != http.StatusOK || body["status"] != "ok" {
		t.Fatalf("radice: %d %v", status, body)
	}
	if status, _ := call(t, "GET", front.URL+"/qualcosa", "", ""); status != http.StatusNotFound {
		t.Fatalf("altre pagine restano 404: %d", status)
	}
}

func TestCleanNeverReturnsNullLists(t *testing.T) {
	encoded, err := json.Marshal(clean(candidate{Title: "Senza autore"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), "null") || !strings.Contains(string(encoded), `"authors":[]`) {
		t.Fatalf("liste vuote, mai null: %s", encoded)
	}
}

// Solo per i test: una sessione finta, che il finto Supabase riconosce.
const staffToken = "sessione-finta-dei-test" //nolint:gosec // valore di prova, non una credenziale

func TestImportNeedsStaffAndKeepsEveryRow(t *testing.T) {
	db := &fakeDB{devices: map[string]int64{}, books: map[string]int{}}
	front := testServer(t, db)
	rows := `{"import":7,"rows":[
		{"isbn":"978-88-04-66829-9","title":"Il nome della rosa","authors":["Umberto Eco"],"copies":3,"genres":["Gialli"],"original":{"Collocazione":"N ECO 1"}},
		{"title":"","authors":[],"copies":1,"original":{"Note":"riga quasi vuota"}}
	]}`

	if status, _ := call(t, "POST", front.URL+"/v1/import", "falso-token-di-qualcuno", rows); status != http.StatusUnauthorized {
		t.Fatalf("senza sessione del personale: %d", status)
	}
	if status, _ := call(t, "POST", front.URL+"/v1/import", staffToken, strings.Replace(rows, `"import":7`, `"import":8`, 1)); status != http.StatusConflict {
		t.Fatalf("un import chiuso o inesistente non riceve libri: %d", status)
	}
	status, body := call(t, "POST", front.URL+"/v1/import", staffToken, rows)
	results, _ := body["results"].([]any)
	if status != http.StatusOK || len(results) != 2 {
		t.Fatalf("import: %d %v", status, body)
	}
	all := strings.Join(db.calls, " ")
	for _, want := range []string{`"p_copies":3`, `"p_import":7`, `"Collocazione":"N ECO 1"`, `"p_genres":["Gialli"]`, `"p_title":"Senza titolo"`, "status=to_check"} {
		if !strings.Contains(all, want) {
			t.Errorf("manca %s nelle chiamate: %s", want, all)
		}
	}
}

func TestMergeAgreesWhenAnotherSourceAddsTheAuthor(t *testing.T) {
	const isbn = "9780262033848"
	nameless := candidate{ISBN: isbn, Title: "Algorithms"}
	named := candidate{ISBN: isbn, Title: "Algorithms", Authors: []string{"Thomas H. Cormen"}}
	other := candidate{ISBN: isbn, Title: "Cucina toscana"}
	if got := merge([]candidate{nameless, named}); !got[0].Agree {
		t.Error("l'autore è arrivato dalla seconda fonte: non c'è disaccordo")
	}
	if got := merge([]candidate{nameless}); got[0].Agree {
		t.Error("senza autore il libro va controllato")
	}
	if got := merge([]candidate{nameless, other, named}); got[0].Agree {
		t.Error("un titolo diverso resta un disaccordo")
	}
}
