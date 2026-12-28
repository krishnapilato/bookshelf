package proxy

import (
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

// handler si costruisce alla prima richiesta e poi resta per tutta la vita dell'istanza.
var handler = sync.OnceValue(func() http.Handler { return newServer().Handler() })

// Proxy è la funzione su Cloud Run functions (entry point "Proxy"): la piattaforma chiama direttamente una
// funzione HTTP esportata, quindi non serve nessun framework. Le variabili arrivano dal deploy; la chiave
// segreta di Supabase da Secret Manager, mai dal codice né dal repository.
func Proxy(w http.ResponseWriter, r *http.Request) {
	handler().ServeHTTP(w, r)
}

func newServer() *server {
	client := &http.Client{Timeout: 8 * time.Second}
	url := strings.TrimRight(os.Getenv("SUPABASE_URL"), "/")
	// Secret Manager può restituire il valore con un a capo finale: non fa parte della chiave.
	key := strings.TrimSpace(os.Getenv("SUPABASE_SECRET_KEY"))
	if !strings.HasPrefix(url, "https://") || !strings.HasPrefix(key, "sb_secret_") {
		// Con la configurazione sbagliata la funzione parte ma risponde sempre 502.
		log.Print("SUPABASE_URL o SUPABASE_SECRET_KEY mancanti o non validi")
	}
	return &server{
		// Il database non segue i reindirizzamenti: porterebbero la chiave segreta a un altro indirizzo.
		DB: database{Client: &http.Client{Timeout: client.Timeout, CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		}}, URL: url, Key: key},
		// In ordine di precedenza, un gruppo alla volta.
		Sources: [][]source{{
			sbn{Client: client, Base: "https://opac.sbn.it"},
		}, {
			// Per i libri stranieri: cataloghi di biblioteche, gratis e senza chiave.
			marc{Client: client, Label: "swisscovery", Address: "https://swisscovery.slsp.ch/view/sru/41SLSP_NETWORK" +
				"?version=1.2&operation=searchRetrieve&recordSchema=marcxml&maximumRecords=5&query=alma.isbn="},
			marc{Client: client, Label: "Deutsche Nationalbibliothek", Address: "https://services.dnb.de/sru/dnb" +
				"?version=1.1&operation=searchRetrieve&recordSchema=MARC21-xml&maximumRecords=5&query=isbn%3D"},
			marc{Client: client, Label: "Libris", Address: "https://libris.kb.se/xsearch?format=marcxml&n=5&query=isbn:"},
		}, {
			// Per ultima: ha quasi tutto, ma mescola le edizioni di un libro.
			openLibrary{Client: client, Base: "https://openlibrary.org"},
		}},
		PerDevice:  newLimiter(60, time.Minute),
		PerAddress: newLimiter(120, time.Minute),
		Pairing:    newLimiter(10, 10*time.Minute),
		// Un import di diecimila libri sono quattrocento gruppi: abbastanza, senza lasciare porte aperte.
		PerStaff: newLimiter(600, time.Minute),
	}
}
