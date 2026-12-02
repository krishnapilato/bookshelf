# Bookshelf

[![Sito pubblico](https://img.shields.io/badge/sito-online-1E8E3E?style=flat-square)](https://bookshelf-catalogo.vercel.app)
[![Gestionale](https://img.shields.io/badge/gestionale-online_con_accesso-1E8E3E?style=flat-square)](https://bookshelf-gestionale.vercel.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)](public/)
[![Kotlin](https://img.shields.io/badge/Kotlin-Compose-7F52FF?style=flat-square)](android/)
[![Go](https://img.shields.io/badge/Go-Cloud_Run-00ADD8?style=flat-square)](proxy/)
[![Rust](https://img.shields.io/badge/Rust-fisica-B7410E?style=flat-square)](public/physics/)
[![Postgres](https://img.shields.io/badge/Postgres-RLS_·_UE-3ECF8E?style=flat-square)](supabase/migrations/)

Il catalogo digitale di una **biblioteca comunale**: uno scaffale 3D per i lettori, un gestionale per il banco, un'app
Android per registrare i libri con la fotocamera.

<p align="center">
  <a href="https://bookshelf-catalogo.vercel.app"><img src="public/docs/scaffale.gif" alt="Un libro esce dallo scaffale, si apre e torna al suo posto; poi una ricerca sfila alcuni libri e ne fa cadere altri" width="100%"></a>
</p>

## In breve

|                |                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Problema**   | Migliaia di libri e pochi addetti, non sempre pratici di computer. Prestiti e catalogo su carta.                           |
| **Soluzione**  | Tre strumenti separati, uno per ogni tipo di persona, sopra un solo database.                                              |
| **Vincoli**    | Servizio pubblico: accessibilità WCAG 2.1 AA, GDPR, dati in UE, software riusabile. Costo vicino a zero.                   |
| **Scala**      | Da 2 a 5 addetti e migliaia di libri; provato con 10.000 (l'app con 100.000).                                              |
| **Stato**      | In prova. Cosa manca per la produzione: [limiti e rischi](#limiti-e-rischi).                                               |
| **Da leggere** | [Dieci decisioni](docs/decisioni.md) (perché è così) · [Mappa](docs/mappa.md) (dove si tocca) · [Da fare](docs/da-fare.md) |

## Architettura

```mermaid
flowchart LR
    lettori([Lettori])
    personale([Personale])

    subgraph aperto [Aperto a tutti · sola lettura]
        public["public/<br/>SvelteKit · Three.js"]
    end
    subgraph riservato [Solo personale]
        admin["admin/<br/>SvelteKit"]
        android["android/<br/>Kotlin · Compose"]
    end
    proxy["proxy/<br/>Go · Cloud Run · Milano"]
    fonti["Open Library<br/>Google Books"]
    data[("supabase/<br/>Postgres · Francoforte")]

    lettori --> public
    personale --> admin
    personale --> android
    public -- "chiave pubblica · legge" --> data
    admin -- "sessione dell'addetto · RLS" --> data
    data -- "tempo reale" --> admin
    android -- "legge il catalogo" --> data
    android -- "gettone del telefono" --> proxy
    proxy --> fonti
    proxy -- "chiave segreta · scrive" --> data
```

| Progetto                 | Responsabilità                                              | Non fa                               | Pubblicato su         |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------ | --------------------- |
| [`public/`](public/)     | Far trovare un libro: scaffale 3D o elenco, ricerca, filtri | Non scrive, non chiede dati          | Vercel, Francoforte   |
| [`admin/`](admin/)       | Registrare a chi va un libro, rientri, ritardi, schede      | Nessuna anagrafe dei lettori         | Vercel, Francoforte   |
| [`android/`](android/)   | Registrare un libro da ISBN o frontespizio                  | Nessuna chiave, nessuna foto inviata | APK installato a mano |
| [`proxy/`](proxy/)       | Associare i telefoni, cercare nelle fonti, scrivere         | Non parla con i browser              | Cloud Run, Milano     |
| [`supabase/`](supabase/) | Schema, regole di accesso, funzioni delicate                | Nessuna logica di interfaccia        | Supabase, Francoforte |

I quattro progetti **non condividono codice**, solo i dati: un errore o una libreria vulnerabile non passa da uno
all'altro, e ognuno si pubblica da solo ([decisione 1](docs/decisioni.md#1-quattro-progetti-separati-in-un-solo-repository)).
In ognuno c'è **un solo punto d'accesso ai dati**, con una versione vera e una finta: si sviluppa e si prova senza rete.

### I tre flussi che contano

1. **Cercare.** L'indirizzo della pagina contiene tutta la vista; il server lo valida, filtra il catalogo in memoria e
   risponde con l'HTML. Il 3D si aggiunge dopo, se c'è.
2. **Prestare.** Nel gestionale: _Nuovo prestito_ → libro → nome e telefono. Una funzione SQL blocca la riga del libro,
   così due computer non danno la stessa copia, e apre un prestito di 30 giorni.
3. **Registrare.** Il telefono legge l'ISBN; il proxy interroga le fonti in parallelo, unisce e ripulisce i dati, li
   scrive in un'operazione atomica. Il gestionale si aggiorna da solo.

## Le scelte e il loro prezzo

| Scelta                                        | Perché                                                        | Prezzo                                         |
| --------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| Il 3D sta sopra veri `<button>` HTML          | Tastiera e screen reader non dipendono da WebGL               | Due rappresentazioni da tenere allineate       |
| L'URL è l'unico stato della vista             | Niente da sincronizzare; ogni vista è un link                 | Ogni filtro va letto, scritto e provato        |
| Il catalogo intero sta in memoria             | Una sola ricerca, uguale sui dati finti e veri                | Regge decine di migliaia di libri, non milioni |
| Le regole d'accesso stanno nel database (RLS) | Valgono per ogni client, anche con la chiave pubblica in mano | Ogni regola è una migrazione da approvare      |
| Nessuna chiave nell'APK: un proxy in Go       | Un APK si apre in pochi minuti                                | Un servizio in più da tenere                   |
| La fisica è in Rust, ma gira **in sviluppo**  | Nel browser arriva una tabella di 33 kB: niente WebAssembly   | Solo movimenti previsti, nessun urto libero    |
| Un avviso è un errore, ovunque                | Il codice resta prevedibile per chi arriva dopo               | Più tempo per ogni modifica                    |

Motivi, alternative scartate e contesto: [le dieci decisioni](docs/decisioni.md).

## Requisiti e come si verificano

| Requisito          | Obiettivo                                                              | Verifica                                                        |
| ------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Accessibilità**  | WCAG 2.1 AA; tutto da tastiera; funziona senza WebGL                   | axe sulle pagine e sulle finestre; contrasto dei dorsi nei test |
| **Prestazioni**    | JS compresso ≤ 220 kB (sito) e ≤ 145 kB (gestionale)                   | size-limit, in `npm run ci`                                     |
| **Sicurezza**      | CSP `default-src 'none'`, CSRF, RLS, input validati due volte          | Prove sulle intestazioni e sui metodi; gosec sul proxy          |
| **Riservatezza**   | Il sito non raccoglie nulla; nessun cookie né tracciamento             | Prove di sicurezza del sito; accetta solo GET e HEAD            |
| **Dispositivi**    | Sito: prima il telefono. Gestionale: da 13 pollici, una sola schermata | Playwright: telefoni, Chrome, Firefox, Safari, zoom al 200%     |
| **Manutenibilità** | File sotto 400 righe, complessità ≤ 12, niente codice inutilizzato     | ESLint, knip; un test controlla i link della mappa              |

### Test

| Progetto   | Unitari        | End-to-end                                          |
| ---------- | -------------- | --------------------------------------------------- |
| `public/`  | 101 + 9 (Rust) | 87 — Playwright, computer e telefono                |
| `admin/`   | 50             | 99 — Playwright, Chrome, Firefox, Safari, zoom 200% |
| `android/` | 24             | 23 — Compose e Roborazzi                            |
| `proxy/`   | 8              | Prova dal vivo dopo ogni pubblicazione              |

`npm run ci` esegue tutto, build e budget compresi. `npm run dev` **non parte** se un controllo fallisce.

## Sicurezza

| Minaccia                         | Difesa                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| Script iniettati (XSS)           | CSP con nonce o hash, nessuna risorsa di terzi                                            |
| Moduli da altri siti (CSRF)      | Protezione su ogni modulo; metodi non usati rifiutati                                     |
| Dati malevoli                    | Stesso schema valibot nel browser e sul server; valori ignoti nell'URL ignorati           |
| Richieste enormi                 | Limiti su indirizzi e corpi; sul proxy, limite per telefono                               |
| Accesso al gestionale            | Email e password o passkey; account creati solo da un amministratore; RLS su ogni tabella |
| Dati del gestionale in cache     | `no-store`, `noindex`, `no-referrer`                                                      |
| Chiavi rubate dall'app           | Nell'app non ce ne sono; gettone per telefono, revocabile, conservato solo come SHA-256   |
| Librerie manomesse o vulnerabili | Versioni fissate, niente dipendenze inutilizzate, Gradle verificato con checksum          |

## Servizio pubblico: le norme

- **Accessibilità** — [Legge 4/2004](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2004-01-09;4) e
  [linee guida AgID](https://designers.italia.it/normativa/linee-guida-accessibilita/): EN 301 549, cioè
  [WCAG 2.1](https://www.w3.org/TR/WCAG21/) AA.
- **Dati personali** — [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj): dei lettori si tengono solo nome e
  telefono, scritti al banco, in UE. Dalla fotocamera parte solo testo.
- **Riuso** — [CAD](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-03-07;82), artt. 68 e
  69: componenti aperti, Postgres standard, adattatori per altri hosting.
- **Cloud** — [ACN](https://www.acn.gov.it/portale/cloud): l'hosting definitivo va scelto tra i servizi qualificati.

## Limiti e rischi

**Da decidere con la biblioteca, prima della produzione**

- [ ] Quanto conservare nome e telefono dopo la restituzione: **oggi restano**.
- [ ] Prestiti nel registro dei trattamenti, informativa al banco, con il responsabile della protezione dei dati.
- [ ] Dichiarazione di accessibilità sul [modulo AgID](https://form.agid.gov.it), hosting qualificato ACN, licenza.
- [ ] Verifica di sicurezza indipendente.

**Tecnici**

- Nessuna integrazione continua: i controlli girano in locale, prima di pubblicare.
- L'app ha bisogno della rete: manca la coda offline (Room e WorkManager).
- Oltre qualche decina di migliaia di libri la ricerca va spostata nel database; il punto è isolato.
- Senza scheda grafica il 3D lo disegna il processore, più lentamente.
- Le fonti bibliografiche sono due; manca l'OPAC SBN.

## Provarlo

Serve Node 26. Senza variabili d'ambiente si usa un catalogo finto di 10.000 libri.

```sh
cd public && npm install && npm run dev   # sito
cd admin  && npm install && npm run dev   # gestionale
```

App, proxy e strumenti facoltativi (Blender, Rust): nei rispettivi README.

Documentazione e interfaccia sono in italiano, i nomi nel codice in inglese, lo stile in [`.editorconfig`](.editorconfig).

## Chi l'ha fatto

- **[Khova Krishna Pilato](https://github.com/krishnapilato)** — idea, esperienza, priorità e direzione: ogni scelta è
  stata decisa, provata e approvata prima di entrare nel repository.
- **Il team tecnico della biblioteca** — requisiti, dati, sicurezza, vincoli della PA.

## Licenza

Da definire con la biblioteca; per il riuso nella PA è consigliata la
[EUPL-1.2](https://eur-lex.europa.eu/eli/dec_impl/2017/863/oj).
