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
prenotazioni rimaste: prima si controlla se ce ne sono. Fino ad allora `reserve_book` si può ancora chiamare con la chiave
pubblica.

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

### Nel portfolio

Il secondo pezzo, accanto a Bookshelf e non al suo posto: Bookshelf mostra un problema reale risolto (una biblioteca vera, tre
strumenti, accessibilità, sicurezza, dati personali); questo mostra fin dove si arriva tecnicamente.

**Cosa lo rende interessante**

- Si capisce in dieci secondi: si scrive un titolo e il libro esce dallo scaffale con il suo peso.
- I dati sono veri: peso e misure vengono dal libro cercato, non sono un effetto finto.
- Ogni linguaggio ha un motivo: Go cerca su più fonti insieme, Rust calcola la fisica, Python prepara i modelli,
  TypeScript disegna.
- Una fisica calcolata dai metadati è rara. Prima di scrivere «il primo» va cercato: non è stato verificato.

**Cosa può rovinarlo**

- Troppi linguaggi senza prove: serve la stessa fisica in TypeScript e in Rust, misurate, con i numeri.
- Restare a metà: un pezzo piccolo e rifinito vale più di uno enorme incompiuto.
- Non saperlo spiegare: attrito, inerzia e resistenza dell'aria vanno saputi raccontare e modificare da soli; se
  chiedono dell'AI, lo si dice apertamente.
- Andare lento sul telefono: molti lo apriranno da lì.

**A traguardi piccoli, ognuno da poter mostrare**

1. Verifica delle fonti: campi, limiti, condizioni d'uso, copertine. Decide quanto può essere realistico il resto.
2. Prima versione, una cosa sola: si cerca un libro, esce, si gira e rientra.
3. Confronto misurato tra TypeScript e Rust.
4. Presentazione: video di 20 secondi, demo che parte anche senza scrivere nulla, pagina «come funziona» con formule
   e misure.
5. Poi vicini che si inclinano, urti, usura e il resto dei dettagli.

Il repository resta privato finché la prima versione non è pronta; per il portfolio poi diventa pubblico, con una
licenza.

## 4. Spazio dei privati: pubblicarlo

Scritto e provato in locale il 20 dicembre 2026, **non pubblicato**:
[la migrazione](../supabase/migrations/20261220120000_spazio_privato.sql), solo tabelle nuove in uno schema a parte, e
[la funzione](../supabase/functions/personal/personal.ts) che fa entrare con la passkey. Le prove girano su un Postgres
vero in memoria con tutte le migrazioni, e controllano anche che della biblioteca non cambi nulla:

```sh
cd supabase && npm ci && npm run check && npm test
```

Per pubblicarlo, nell'ordine:

1. **Il dominio delle passkey.** Si sceglie una volta: cambiarlo le rende tutte inutilizzabili. Quel dominio deve servire
   `/.well-known/assetlinks.json` con il nome dell'app e le impronte dei certificati che la firmano (oggi la chiave di
   debug, poi quella del Play Store).
2. **La migrazione**, dopo l'approvazione.
3. **La funzione:** i segreti `PERSONAL_SITE` (il dominio) e `PERSONAL_ORIGINS` (`android:apk-key-hash:…`, uno per
   certificato), poi `npx supabase functions deploy personal --no-verify-jwt`: i gettoni li controlla lei.
4. **L'app vera:** un `Personal` che parla con la funzione, al posto di `null` in `AppGraph` di `live`.

Ancora aperto:

- **Rientrare con l'email.** L'indirizzo si salva, ma chi perde la passkey non ha ancora modo di usarlo: serve un
  servizio che spedisca i messaggi.
- **Cercare un libro da ISBN o copertina.** Il proxy risponde solo ai telefoni della biblioteca; ai privati per ora
  resta l'inserimento a mano.
- **Eliminare il profilo.** La funzione lo fa già (`DELETE profile`), nell'app manca il pulsante; il Play Store lo chiede.
  Con le iscrizioni serve anche un'informativa sulla privacy.
- **Lo stesso database della biblioteca.** Per non riempirlo ci sono due tetti: 200 iscritti al giorno e 5.000 libri a
  persona. La migrazione non usa nulla della biblioteca, quindi va bene anche per un progetto Supabase a parte.

## Su un altro computer

Questi file non sono nel repository, di proposito: `android/local.properties`, `public/.env.local`, le cartelle
`.vercel/` e `android/apk/`. Le cartelle `.vercel/` si ricreano con `npx vercel@66.6.0 link` in `public/` e `admin/`.

L'APK installato a mano è firmato con la chiave di debug del computer che lo costruisce: uno costruito altrove non
aggiorna quello già sul telefono, che va disinstallato e riassociato con il QR.
