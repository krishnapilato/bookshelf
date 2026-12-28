# Bookshelf · proxy

La funzione in Go che sta tra l'app Android e il resto del mondo. Il telefono non conosce né chiavi né
password: parla solo con questa funzione, che cerca i libri nelle fonti, li ripulisce e li scrive nel catalogo
su Supabase con la chiave segreta, custodita in Secret Manager.

```mermaid
flowchart LR
    app([App Android]) -- "gettone del telefono" --> fn["Proxy Go<br/>Cloud Run functions · Milano"]
    fn -- "SBN, poi le altre" --> src["OPAC SBN · swisscovery · DNB<br/>Libris · Open Library"]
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

## Le fonti

Per un ISBN si va a tappe, e ci si ferma appena si sa tutto: titolo, autore, editore, anno, pagine e argomento.

1. Si chiede a OPAC SBN, prima con le 13 cifre e poi con le 10 stampate sui libri fino al 2006: molti vecchi libri sono
   a catalogo solo con quelle. Se la scheda è completa, si risponde subito.
2. Se manca qualcosa, se SBN non conosce il libro o è guasta, si chiede insieme ai cataloghi
   svizzero, tedesco e svedese.
3. Se manca ancora qualcosa, si chiede a Open Library. È ultima perché mescola le edizioni: per un libro tedesco può
   dare editore e anno di quello americano.

Un gruppo che tarda più di un secondo non blocca il successivo. Dopo 4 secondi per fonte (6 in tutto) si risponde con
quello che c'è. Un libro incompleto resta in cache solo se tutte le fonti hanno risposto.

Il testo di un frontespizio si cerca invece solo in Open Library.

- **Precedenza fissa, campo per campo:** [OPAC SBN](https://opac.sbn.it), [swisscovery](https://swisscovery.slsp.ch),
  [Deutsche Nationalbibliothek](https://www.dnb.de), [Libris](https://libris.kb.se), Open Library. Ognuna
  riempie ciò che manca alle precedenti. I cataloghi delle biblioteche si usano solo con l'ISBN, non con il testo del
  frontespizio.
- **Libri stranieri:** i cataloghi svizzero, tedesco e svedese sono gratuiti, senza chiave, e parlano tutti MARC 21:
  li legge un file solo, `marc.go`. Un altro catalogo MARC 21 è una riga in `function.go`.
- **Genere:** da questi cataloghi si prendono la classe Dewey, uguale in ogni lingua, e i soggetti in inglese.
- **Ristampe:** per lo stesso ISBN SBN può avere molte schede; si tengono quelle con l'autore più
  frequente e si prende l'anno mediano, così una scheda catalogata male non vince.
- **Accordo:** due titoli (o due autori) coincidono se hanno in comune più di metà delle parole del più corto. Se le
  fonti non sono d'accordo, il libro va controllato.
- SBN risponde dall'indirizzo della sua app, che non è documentato: può cambiare senza preavviso.

## Sicurezza

- **Nessuna chiave nell'app.** Il telefono riceve un gettone suo (256 bit) in cambio di un codice monouso valido
  10 minuti; nel database restano solo le impronte SHA-256 di codici e gettoni.
- **Il proxy non si fida di nessuno.** Ogni ISBN è controllato con la cifra di controllo; testi ripuliti da
  caratteri di controllo e tagliati alle lunghezze del database; campi sconosciuti rifiutati; corpo massimo 16 KB.
- **Limiti brevi, in memoria:** 120 richieste al minuto per indirizzo, contate prima di toccare il database; 60 al minuto
  per telefono; 10 tentativi di associazione ogni 10 minuti per indirizzo. L'indirizzo è l'ultimo di `X-Forwarded-For`,
  quello che aggiunge Google: i precedenti li può inventare chi chiama.
- **Tetto lungo, nel database:** 5.000 richieste in sette giorni e 15.000 in trenta (`proxy_allow`), per tutti i telefoni
  e gli import insieme. È meno dell'1% dei due milioni gratuiti di Cloud Run. Raggiunto il tetto, si risponde `429`.
- **Richieste lente:** devono arrivare entro 10 secondi, così nessuno tiene occupata la funzione.
- **Una sola istanza**, una richiesta per volta: basta per i pochi telefoni della biblioteca. Un attacco rallenta il servizio, non moltiplica la spesa.
- **Cosa resta scoperto:** anche una richiesta respinta conta per Google. Un attacco che dura giorni può superare la parte
  gratuita: lo segnala il budget del progetto, che avvisa ma non spegne.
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
  --max-instances=1 --concurrency=1 --memory=256Mi --timeout=60s \
  --run-service-account=bookshelf-proxy@<progetto>.iam.gserviceaccount.com \
  --set-env-vars=SUPABASE_URL=https://<ref>.supabase.co \
  --set-secrets=SUPABASE_SECRET_KEY=supabase-secret-key:latest
```

Prima vanno applicate le migrazioni di [`supabase/`](../supabase/migrations/): il proxy conta le richieste lì.

`bookshelf-proxy` è un account che può solo leggere la chiave di Supabase (`roles/secretmanager.secretAccessor` su quel
segreto), non quello predefinito del progetto.

`--allow-unauthenticated` perché i telefoni non hanno un account Google: l'accesso lo decide il gettone.
