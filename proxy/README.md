# Bookshelf · proxy

La funzione in Go che sta tra l'app Android e il resto del mondo. Il telefono non conosce né chiavi né
password: parla solo con questa funzione, che cerca i libri nelle fonti, li ripulisce e li scrive nel catalogo
su Supabase con la chiave segreta, custodita in Secret Manager.

```mermaid
flowchart LR
    app([App Android]) -- "gettone del telefono" --> fn["Proxy Go<br/>Cloud Run functions · Milano"]
    fn -- "in parallelo" --> src["Open Library · Google Books"]
    fn -- "chiave segreta" --> db[(Supabase · Francoforte)]
```

## Rotte

| Metodo e percorso          | Cosa fa                                                                     |
| -------------------------- | --------------------------------------------------------------------------- |
| `POST /v1/pair`            | Scambia il codice monouso del QR del gestionale con il gettone del telefono |
| `GET /v1/isbn/{isbn}`      | Candidati per un ISBN (in cache per 30 giorni), con le copie già a catalogo |
| `POST /v1/text`            | Candidati per il testo letto dal frontespizio                               |
| `POST /v1/books`           | Registra il libro scelto, o una copia in più se l'ISBN c'è già              |
| `POST /v1/books/{id}/undo` | "Annulla" subito dopo la registrazione                                      |
| `DELETE /v1/books/{id}`    | Toglie un libro dal catalogo (dopo la conferma sul telefono)                |
| `PUT /v1/books/{id}/check` | Segna un libro da controllare nel gestionale, o toglie il segno             |
| `GET /v1/demo/isbn`        | Un ISBN vero a caso, per "Simula lettura" senza un libro in mano            |

Tutte tranne `/v1/pair` vogliono `Authorization: Bearer <gettone>`. Un telefono revocato nel gestionale riceve
`401` e l'app torna alla schermata di associazione.

## Sicurezza

- **Nessuna chiave nell'app.** Il telefono riceve un gettone suo (256 bit) in cambio di un codice monouso valido
  10 minuti; nel database restano solo le impronte SHA-256 di codici e gettoni.
- **Il proxy non si fida di nessuno.** Ogni ISBN è controllato con la cifra di controllo; testi ripuliti da
  caratteri di controllo e tagliati alle lunghezze del database; campi sconosciuti rifiutati; corpo massimo 16 KB.
- **Limiti:** 60 richieste al minuto per telefono, 10 tentativi di associazione ogni 10 minuti per indirizzo.
- **Scritture atomiche** con funzioni del database (`proxy_register`, `proxy_undo`) che
  solo il ruolo `service_role` può chiamare.

## Qualità

Severo come il resto di Bookshelf: ogni segnalazione blocca.

| Controllo       | Cosa verifica                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gofmt`         | Formattazione unica, senza discussioni                                                                                                                            |
| `go vet`        | Errori che compilano ma non funzionano                                                                                                                            |
| golangci-lint 2 | [`.golangci.yml`](.golangci.yml): errori non gestiti, sicurezza (gosec), staticcheck, risposte HTTP chiuse, contesti fino in fondo, `//nolint` solo con un motivo |
| `go test`       | ISBN, unione delle fonti, limiti, associazione, registrazione, libro a caso                                                                                       |

Una sola dipendenza esterna (`golang.org/x/text`, del team di Go) e una sola cosa esportata: `Proxy`,
il punto d'ingresso della funzione. Cloud Run functions la chiama direttamente, senza framework.

```sh
go vet ./...
go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 run ./...
go test ./...
```

## Pubblicazione

```sh
gcloud functions deploy dorso-proxy --gen2 --region=europe-west8 --runtime=go127 \
  --source=. --entry-point=Proxy --trigger-http --allow-unauthenticated \
  --set-env-vars=SUPABASE_URL=https://<ref>.supabase.co \
  --set-secrets=SUPABASE_SECRET_KEY=supabase-secret-key:latest,GOOGLE_BOOKS_KEY=google-books-key:latest
```

`--allow-unauthenticated` perché i telefoni non hanno un account Google: l'accesso lo decide il gettone.
