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
		DB: database{Client: client, URL: url, Key: key},
		Sources: []source{
			openLibrary{Client: client, Base: "https://openlibrary.org"},
			googleBooks{Client: client, Base: "https://www.googleapis.com", Key: strings.TrimSpace(os.Getenv("GOOGLE_BOOKS_KEY"))},
		},
		PerDevice:  newLimiter(60, time.Minute),
		PerAddress: newLimiter(10, 10*time.Minute),
		// Un import di diecimila libri sono quattrocento gruppi: abbastanza, senza lasciare porte aperte.
		PerStaff: newLimiter(600, time.Minute),
	}
}
