# Mappa: dove guardare

Per chi deve trovare la causa di un problema o aggiungere qualcosa al sito e al gestionale. Il _perché_ delle scelte è
nelle [dieci decisioni](decisioni.md). Un test controlla che i file nominati qui esistano: se uno cambia posto, la mappa
va aggiornata.

## Come viaggia una richiesta

Le due applicazioni funzionano allo stesso modo: **l'indirizzo della pagina decide tutto**.

1. `routes/+page.server.ts` legge l'indirizzo (`criteria.ts`) e chiede i dati;
2. solo `lib/server/` parla con i dati: Supabase, o il catalogo finto se mancano le variabili d'ambiente;
3. `routes/+page.svelte` mostra ciò che è arrivato; per cambiare, cambia l'indirizzo o invia un modulo.

Se una cosa a video è sbagliata, la prima domanda è: **il dato che arriva è giusto?** Se sì, il problema è in un
componente; se no, è in `lib/server/` o nel database.

## Sito: ho un problema con…

| Sintomo                                               | Guarda                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Un libro manca, o non dovrebbe esserci                | [`catalog.ts`](../public/src/lib/server/catalog.ts): legge e filtra; il catalogo si rilegge ogni minuto                                                |
| Ricerca o filtri danno risultati sbagliati            | [`filters.ts`](../public/src/lib/catalog/filters.ts), [`criteria.ts`](../public/src/lib/catalog/criteria.ts)                                           |
| Il menu dei filtri si vede male                       | [`FilterMenu.svelte`](../public/src/lib/components/FilterMenu.svelte), [`FilterOption.svelte`](../public/src/lib/components/FilterOption.svelte)       |
| Manca un genere                                       | [`genres.ts`](../public/src/lib/catalog/genres.ts), uguale a quello del gestionale (un test li confronta)                                              |
| Un titolo o un autore sul dorso si legge male         | [`spine-label.ts`](../public/src/lib/shelf3d/spine-label.ts) (disegno), [`spine-author.ts`](../public/src/lib/catalog/spine-author.ts) (autore intero) |
| Colore, spessore o aspetto di un dorso                | [`spine.ts`](../public/src/lib/catalog/spine.ts); usura ed età in [`wear.ts`](../public/src/lib/shelf3d/wear.ts)                                       |
| Lo scaffale 3D non appare                             | La console: [`report.ts`](../public/src/lib/report.ts) dice dove e perché; poi [`Shelf3D.svelte`](../public/src/lib/components/Shelf3D.svelte)         |
| I libri 3D non sono sopra i bottoni, o non si piegano | [`scene.ts`](../public/src/lib/shelf3d/scene.ts): copia i bottoni a ogni fotogramma                                                                    |
| Luci, ombre, materiali, il modello del libro          | [`book-model.ts`](../public/src/lib/shelf3d/book-model.ts), [`book.py`](../public/blender/book.py)                                                     |
| Il ripiano di legno                                   | [`wood.py`](../public/blender/wood.py), stile in [`Shelf.svelte`](../public/src/lib/components/Shelf.svelte)                                           |
| Il libro che esce, vola e rientra                     | [`flight.ts`](../public/src/lib/shelf3d/flight.ts); la scheda è [`BookModal.svelte`](../public/src/lib/components/BookModal.svelte)                    |
| Girare il libro trascinandolo                         | [`spin.ts`](../public/src/lib/shelf3d/spin.ts)                                                                                                         |
| Tempi del gesto quando si apre un libro               | [`gesture.ts`](../public/src/lib/shelf3d/gesture.ts) e le costanti `_MS` in [`flight.ts`](../public/src/lib/shelf3d/flight.ts)                         |
| Peso, oscillazione, posa dei libri                    | [`lib.rs`](../public/physics/src/lib.rs) calcola, [`motion.ts`](../public/src/lib/shelf3d/motion.ts) legge la tabella                                  |
| Il passaggio scaffale ↔ elenco                        | [`view-switch.ts`](../public/src/lib/motion/view-switch.ts) è la regia; i pezzi sono elencati qui sotto                                                |
| Una misura non torna tra codice, Blender e Rust       | [`measures.ts`](../public/src/lib/shelf3d/measures.ts)                                                                                                 |
| Su un telefono qualcosa è tagliato                    | Le `@media` di [`Shelf.svelte`](../public/src/lib/components/Shelf.svelte) e [`SearchBar.svelte`](../public/src/lib/components/SearchBar.svelte)       |
| Una risorsa è bloccata, o una richiesta è rifiutata   | [`vite.config.ts`](../public/vite.config.ts) (CSP), [`hooks.server.ts`](../public/src/hooks.server.ts) (metodi, intestazioni)                          |

Il passaggio tra le due viste, pezzo per pezzo:

| File                                                        | Fa una cosa sola                                               |
| ----------------------------------------------------------- | -------------------------------------------------------------- |
| [`+page.svelte`](../public/src/routes/+page.svelte)         | chiama, in ordine: `lift`, cambio di pagina, `land`, `release` |
| [`view-switch.ts`](../public/src/lib/motion/view-switch.ts) | la regia: chi parte quando, cosa è nascosto, quando è finito   |
| [`travellers.ts`](../public/src/lib/motion/travellers.ts)   | quali libri volano e da dove                                   |
| [`reach.ts`](../public/src/lib/motion/reach.ts)             | quanti libri servono per riempire lo schermo                   |
| [`flight-path.ts`](../public/src/lib/motion/flight-path.ts) | la strada: solo conti, con i suoi test                         |
| [`list-rows.ts`](../public/src/lib/motion/list-rows.ts)     | le righe che si aprono e si chiudono                           |
| [`shelf-dom.ts`](../public/src/lib/motion/shelf-dom.ts)     | dove sono le parti nella pagina (attributi `data-part`)        |
| [`morph.ts`](../public/src/lib/shelf3d/morph.ts)            | disegna tanti libri in 3D su tutta la finestra                 |

## Gestionale: ho un problema con…

| Sintomo                                                  | Guarda                                                                                                                                                                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Un libro non si trova, l'ordine o i conteggi sono strani | [`library.ts`](../admin/src/lib/server/library.ts): ricerca, gruppi e conteggi, funzioni pure                                                                                                                |
| Disponibile / in prestito / in ritardo sbagliato         | `statusOf` in [`types.ts`](../admin/src/lib/library/types.ts); la data di rientro la calcola il database                                                                                                     |
| Un modulo rifiuta (o accetta) un valore                  | [`forms.ts`](../admin/src/lib/library/forms.ts): le stesse regole nel browser e sul server                                                                                                                   |
| Prestare, restituire, rinnovare, sollecitare             | [`loan-actions.ts`](../admin/src/lib/server/loan-actions.ts), poi lo store                                                                                                                                   |
| Funziona in prova ma non con i dati veri (o viceversa)   | [`store.ts`](../admin/src/lib/server/store.ts) è il contratto; [`supabase-store.ts`](../admin/src/lib/server/supabase-store.ts) e [`memory-store.ts`](../admin/src/lib/server/memory-store.ts) lo realizzano |
| «Permesso negato», righe che non si vedono               | Le regole RLS in `supabase/migrations/`                                                                                                                                                                      |
| Non si aggiorna da solo                                  | [`LiveUpdates.svelte`](../admin/src/lib/components/LiveUpdates.svelte): l'elenco delle tabelle ascoltate                                                                                                     |
| Entrare, uscire, passkey                                 | [`hooks.server.ts`](../admin/src/hooks.server.ts), [`accesso`](../admin/src/routes/accesso/+page.svelte)                                                                                                     |
| Testi, date, scadenze                                    | [`format.ts`](../admin/src/lib/library/format.ts); messaggi ai lettori in [`messages.ts`](../admin/src/lib/library/messages.ts)                                                                              |
| Un pulsante, una riga, la scheda si vedono male          | Lo stile del componente; se è comune, [`index.css`](../admin/src/lib/styles/index.css) dice in quale file sta                                                                                                |

## Aggiungere qualcosa

**Un filtro al sito.** `FILTERS` e `matchesFilters` in [`filters.ts`](../public/src/lib/catalog/filters.ts), il nome
nell'indirizzo in [`criteria.ts`](../public/src/lib/catalog/criteria.ts). Il menu si costruisce da solo.

**Un genere.** In [`types.ts`](../admin/src/lib/library/types.ts) del gestionale e in
[`genres.ts`](../public/src/lib/catalog/genres.ts) del sito, e con una migrazione in `genres_from_subjects`.

**Un campo di un libro.** Migrazione; schema in `types.ts`; lettura in
[`supabase-store.ts`](../admin/src/lib/server/supabase-store.ts); modulo in [`forms.ts`](../admin/src/lib/library/forms.ts)
e [`BookEditor.svelte`](../admin/src/lib/components/BookEditor.svelte). Dopo ogni passo il compilatore dice il successivo.

**Un'azione del banco.** Il metodo in [`store.ts`](../admin/src/lib/server/store.ts), nelle due realizzazioni e in
[`loan-actions.ts`](../admin/src/lib/server/loan-actions.ts); se tocca i dati, la funzione SQL in una migrazione nuova (le
vecchie non si cambiano mai). Le regole valgono nel catalogo finto **e** nel database.

**Un dettaglio del modello 3D.** [`book.py`](../public/blender/book.py) o [`wood.py`](../public/blender/wood.py), poi
`npm run model` (serve Blender). **Un movimento diverso:** [`lib.rs`](../public/physics/src/lib.rs), poi `npm run physics`
(serve Rust con `rustup target add wasm32-wasip1`).

## Cercare la causa

1. **Riprodurre** con il catalogo finto: senza le variabili di Supabase le due applicazioni partono da sole, sempre uguali.
2. **Restringere**: `npx vitest run nome` per i conti, `npx playwright test -g "titolo"` per il comportamento, con
   `--headed` per guardarlo. Un test fallito lascia in `test-results/` la registrazione passo per passo
   (`npx playwright show-trace`).
3. **Scrivere il test che fallisce**, poi correggere: i test raccontano comportamenti, quindi il titolo dice già cosa si
   è rotto.
4. **`npm run verify`** prima di tutto il resto: tipi, stile, codice inutilizzato, test. Se passa, `npm run ci`.

Il 3D senza scheda grafica lo disegna il processore: le prove end-to-end sono lente per questo, non per il sito. Una alla
volta: `npx playwright test --workers=1`.

## Regole che tengono semplice il codice

Le controlla il linter, non la buona volontà: file sotto le 400 righe (500 i componenti), complessità massima 12, niente
codice inutilizzato, niente avvisi. A queste si aggiungono:

- un file fa una cosa, e la prima riga dice quale;
- i commenti spiegano il **perché**, il codice il come;
- i conti stanno in funzioni pure, lontano dalla pagina: si provano senza browser;
- un guasto non si nasconde: o si mostra a chi usa, o passa da `report()`;
- un numero che deve essere uguale in due posti ha un test che li confronta.
