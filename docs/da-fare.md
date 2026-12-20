# Da fare

Stato al 30 novembre 2026, per riprendere da un altro computer. Da togliere quando è tutto fatto.

## A che punto è

| Parte       | Stato                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `android/`  | Caricamento corretto; tutti i controlli passano. Pronta la firma per il Play Store (manca la chiave). |
| `public/`   | Sola lettura, prima il telefono, fisica in Rust, modello nuovo. Online.                               |
| `admin/`    | "Nuovo prestito" al posto delle prenotazioni. Online.                                                 |
| `supabase/` | `nuovo_prestito` applicata. Resta il punto qui sotto.                                                 |

## 1. Database: via le prenotazioni

Con una migrazione da approvare prima: via `reserve_book`, `reservation_status`, `cancel_reservation`, `hand_over`, la
tabella `reservations` e le sue due pulizie notturne; `lend` non deve più leggere `reservations`. Cancella per sempre le
prenotazioni rimaste: prima si controlla se ce ne sono. Dal 20 dicembre
2026 non si possono più chiamare dall'esterno ([migrazione](../supabase/migrations/20261220190000_chiude_prenotazioni.sql)).

## 2. Da decidere con la biblioteca

Quanto conservare nome e telefono dopo la restituzione: oggi restano.

## 3. Scaffale 3D fisico: un progetto a parte

Il 30 novembre è cambiata una parte: volo, rientro, usura e modello nuovo stanno in Bookshelf, con Rust
eseguito in sviluppo (niente WebAssembly, CSP intatta). Resta a parte quello che segue e non è ancora fatto: vicini che
si inclinano, urti, ricerca dal vivo. Da decidere: se tenerlo a parte, e il nome.

- **Cosa fa.** Massa del libro dai metadati (pagine, anno, editore; se mancano, valori verosimili sempre uguali per
  quel libro). Estrazione, volo e rientro calcolati con le forze, vicini che si inclinano e si assestano, aria, urti.
  Usura, ombre calibrate, dettagli molto più fini.
- **Ricerca dal vivo.** Chi visita scrive un titolo, un autore o un ISBN; un proxy nuovo in Go lo cerca insieme su più
  fonti, unisce le risposte e manda i metadati man mano che arrivano (flusso SSE): il primo libro compare subito e si
  completa sotto gli occhi. Si riparte da `proxy/sources.go` (Open Library e Google Books, 4 secondi al massimo per
  fonte), senza telefoni, scritture né database di Bookshelf.
- **Metadati per la fisica.** Pagine, formato, misure e peso quando la fonte li ha; altrimenti stimati, sempre uguali
  per quel libro, e segnati come stimati. Da verificare fonte per fonte: quali campi, condizioni d'uso, limiti di
  richieste, e se le copertine si possono mostrare (altrimenti solo i colori).
- **Libri semi-pronti.** Blender e Python preparano prima, una volta sola, i pezzi: legature, dorsi, blocchi di pagine,
  usure, con massa e inerzia. Nel browser Rust li monta e li deforma sulle misure del libro trovato. Python non gira a
  ogni ricerca: avviare Blender per ogni visitatore sarebbe lento e caro.
- **Proxy aperto a tutti.** Limite di richieste per indirizzo, cache, tetto di istanze e di spesa, nessuna ricerca
  registrata. La chiave di Google Books resta sul server.
- **Fisica.** Un nostro crate in Rust sopra `rapier3d`, compilato in WebAssembly: così anche l'aria si calcola in Rust,
  senza passare da JavaScript a ogni fotogramma. Le ombre le disegna la scheda grafica con Three.js r187.
- **Modello.** Blender 5.3, con una libreria Python per massa e inerzia; si riparte da `public/blender/book.py`.
- **Pagina.** SvelteKit e TypeScript, con lo scaffale di Bookshelf come punto di partenza. Se WebAssembly non parte, si
  vede comunque.
- **Nessun budget.** Né peso del JavaScript, né del WebAssembly, né triangoli, né texture: prima viene il realismo.
  Si misura solo la fluidità, così se uno scatto c'è si sa da dove viene.
- **Zero avvisi dal primo commit.** TypeScript `strict` come in `public/`, ESLint, Stylelint, Prettier, knip, Vitest,
  Playwright con axe; per Rust `rustfmt`, `clippy -D warnings` e `cargo-machete` per le dipendenze inutilizzate;
  per Go `gofmt`, `go vet`, `staticcheck` e test con le fonti simulate.
  Gli stessi controlli girano in GitHub Actions, e senza si pubblica niente.

Servono sul computer: Go, Rust (rustup, con `wasm32-unknown-unknown`), Blender 5.3 e Python.

## 4. Spazio dei privati

Pubblicato il 20 dicembre 2026, separato dalla biblioteca:

- **Database e funzione** nel progetto Supabase `bookshelf-privati`: solo
  le migrazioni `*_spazio_privato*` ([la prima](../supabase/migrations/20261220120000_spazio_privato.sql)) e
  [la funzione](../supabase/functions/personal/personal.ts). Le altre migrazioni sono della biblioteca e lì non vanno.
- **Sito delle passkey** `bookshelf-io.vercel.app`, dalla cartella [passkey/](../passkey). Il nome non si cambia più: le
  passkey esistenti smetterebbero di valere.

Le prove girano su un Postgres vero in memoria e controllano anche che della biblioteca non cambi nulla:

```sh
cd supabase && npm ci && npm run check && npm test
```

Ancora aperto:

- **La chiave del Play Store.** Quando ci sarà, la sua impronta va aggiunta in `assetlinks.json` e in `ORIGINS`
  ([index.ts](../supabase/functions/personal/index.ts)), poi vanno ripubblicati sito e funzione.
- **Rientrare con l'email.** L'indirizzo si salva, ma chi perde la passkey non ha ancora modo di usarlo: serve un
  servizio che spedisca i messaggi.
- **Eliminare il profilo.** La funzione lo fa già (`DELETE profile`), nell'app manca il pulsante; il Play Store lo chiede.
  Con le iscrizioni serve anche un'informativa sulla privacy.
- **Pausa di Supabase.** Nel piano gratuito un progetto che nessuno usa per qualche giorno può essere messo in pausa, e
  va riattivato dal pannello.

## Su un altro computer

Questi file non sono nel repository, di proposito: `android/local.properties`, `public/.env.local`, le cartelle
`.vercel/` e `android/apk/`. Le cartelle `.vercel/` si ricreano con `npx vercel@66.6.0 link` in `public/` e `admin/`.

L'APK installato a mano è firmato con la chiave di debug del computer che lo costruisce: uno costruito altrove non
aggiorna quello già sul telefono, che va disinstallato e riassociato con il QR.
