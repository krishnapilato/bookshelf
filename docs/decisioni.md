# Dieci decisioni

Le scelte che reggono Bookshelf, ciascuna con il problema da cui nasce, la decisione, le alternative scartate e
quanto costa. Sono scritte per chi deve mantenere il progetto o capire perché è fatto così.

- [1. Quattro progetti separati in un solo repository](#1-quattro-progetti-separati-in-un-solo-repository)
- [2. Uno scaffale in 3D, ma sopra una pagina accessibile](#2-uno-scaffale-in-3d-ma-sopra-una-pagina-accessibile)
- [3. SvelteKit con rendering sul server](#3-sveltekit-con-rendering-sul-server)
- [4. L'indirizzo della pagina come unica fonte di verità](#4-lindirizzo-della-pagina-come-unica-fonte-di-verità)
- [5. Android nativo con Jetpack Compose](#5-android-nativo-con-jetpack-compose)
- [6. Nessuna chiave nell'app: un proxy in Go](#6-nessuna-chiave-nellapp-un-proxy-in-go)
- [7. Supabase in Europa, con le regole nel database](#7-supabase-in-europa-con-le-regole-nel-database)
- [8. Telefoni associati con un QR, personale con passkey](#8-telefoni-associati-con-un-qr-personale-con-passkey)
- [9. Il catalogo intero in memoria](#9-il-catalogo-intero-in-memoria)
- [10. Controlli severi, che bloccano tutto](#10-controlli-severi-che-bloccano-tutto)

---

## 1. Quattro progetti separati in un solo repository

**Problema.** Tre tipi di utente (lettori, personale al banco, personale con il telefono) con rischi diversi:
il sito è aperto a chiunque, il gestionale tratta dati personali, l'app scrive nel catalogo.

**Decisione.** Un repository con quattro progetti che **non condividono codice**: `public/` (sito),
`admin/` (gestionale), `android/` (app), `proxy/` (funzione in Go). In comune hanno solo il database, descritto
dalle migrazioni in `supabase/`.

**Perché.** Un errore o una libreria vulnerabile in un progetto non passa agli altri, e il codice del
gestionale non finisce mai nel bundle del sito. Ognuno usa lo strumento migliore per il suo lavoro e si
pubblica da solo. Il repository unico tiene insieme storia, decisioni e convenzioni: chi lo apre vede tutto il
servizio.

**Scartato.** Un monorepo con pacchetti condivisi (Turborepo, workspace): risparmia qualche riga, ma lega i
rilasci e mescola i perimetri di sicurezza. Repository separati: frammentano la storia e le decisioni.

**Costo.** Qualche riga duplicata (per esempio i token Material in `styles/` del sito e del gestionale).

## 2. Uno scaffale in 3D, ma sopra una pagina accessibile

**Problema.** Un catalogo è di solito un elenco di risultati; si voleva l'esperienza di sfogliare uno
scaffale, senza escludere chi usa tastiera o screen reader (WCAG 2.1 AA è un obbligo per la PA).

**Decisione.** Ogni libro è un vero `<button>` HTML; Three.js disegna i dorsi in uno strato che segue la
pagina. Senza WebGL resta lo scaffale in CSS, identico nell'uso.

**Perché.** L'accessibilità non dipende dal 3D: tastiera, focus, etichette e lettori di schermo lavorano sul
DOM. Il 3D è un miglioramento progressivo, non una condizione.

**Scartato.** Un canvas unico con accessibilità ricostruita a mano: fragile e sempre in ritardo sul DOM.

**Costo.** Due rappresentazioni dello stesso scaffale da tenere allineate (posizioni, animazioni, volo).

## 3. SvelteKit con rendering sul server

**Problema.** Pagine veloci anche su telefoni vecchi, moduli che funzionano anche prima che il JavaScript sia
pronto, una Content Security Policy severa.

**Decisione.** SvelteKit 3 con Svelte 5 (runes), rendering sul server, azioni dei moduli con miglioramento
progressivo e CSP con nonce generata dal framework.

**Perché.** Svelte compila in poco JavaScript (budget: 220 kB il sito; 145 kB il gestionale, contando tutte le pagine e i moduli caricati solo al bisogno). I moduli sono
veri `<form>`: un clic prima dell'idratazione funziona lo stesso. Le chiavi del database restano sul server.

**Scartato.** Next.js/React: più runtime nel browser per lo stesso risultato. Una SPA pura: niente HTML dal
server, peggio per prestazioni, SEO e CSP.

## 4. L'indirizzo della pagina come unica fonte di verità

**Problema.** Ricerca, filtri, gruppi, pagina e libro aperto devono sopravvivere a un ricaricamento, al tasto
indietro e a un link mandato a un collega.

**Decisione.** Tutto lo stato della vista vive nell'URL (`?q=…&genere=…&pagina=…&libro=…`), letto e scritto da
una sola funzione validata con valibot.

**Perché.** Nessuno stato nascosto da sincronizzare: il server riceve l'URL e risponde con la pagina giusta.
Valori non previsti vengono ignorati, mai interpretati.

**Costo.** Ogni nuovo filtro va aggiunto al lettore e allo scrittore dei criteri, con i loro test.

## 5. Android nativo con Jetpack Compose

**Problema.** Le persone che registrano i libri sono poche, spesso anziane; la fotocamera deve leggere codici
a barre e testo velocemente, anche con poca luce.

**Decisione.** Kotlin, Jetpack Compose e Material 3 Expressive; CameraX con ML Kit **sul telefono**, con i
modelli inclusi nell'APK.

**Perché.** La lettura sul dispositivo è istantanea e privata: nessuna foto esce dal telefono, arriva al
server solo il testo. Compose dà animazioni fluide e accessibilità di sistema (caratteri al 200%, TalkBack).

**Scartato.** Flutter o React Native: un livello in più tra la fotocamera e ML Kit, e più peso. Una PWA:
accesso alla fotocamera e prestazioni di lettura peggiori.

**Costo.** Solo Android: per due-cinque telefoni della biblioteca è una scelta, non un limite.

## 6. Nessuna chiave nell'app: un proxy in Go

**Problema.** Un APK si apre in pochi minuti: qualsiasi chiave dentro l'app è da considerare pubblica.

**Decisione.** Il telefono parla solo con una funzione in Go su Cloud Run functions (Milano). La funzione
cerca nelle fonti (Open Library, Google Books), ripulisce i dati e scrive in Supabase con la chiave segreta,
custodita in Secret Manager.

**Perché.** Go parte in pochi millisecondi, ha una libreria standard che basta per HTTP, JSON e crittografia
(una sola dipendenza esterna, `golang.org/x/text`) e si legge in fretta. Il proxy valida tutto di nuovo e
limita le richieste per telefono.

**Scartato.** Scrivere dal telefono direttamente nel database: servirebbe una chiave con permessi di
scrittura nell'APK. Edge Functions in Deno: possibile, ma si voleva un servizio separato dal database.

## 7. Supabase in Europa, con le regole nel database

**Problema.** Un database relazionale con aggiornamenti in tempo reale, autenticazione e dati in UE, gratis
nella fase di prova e senza un server da gestire.

**Decisione.** Supabase (Postgres) a Francoforte. Le regole di accesso sono **Row Level Security** nel
database; le operazioni delicate sono funzioni SQL (`lend_book`, `proxy_register`) con permessi
espliciti.

**Perché.** Le regole valgono per tutti i client allo stesso modo: anche con la chiave pubblica in mano, un
lettore può solo leggere il catalogo. Postgres è standard e portabile: niente legame con un
fornitore.

**Scartato.** Firebase: dati non relazionali e regole meno espressive. Un backend su misura: più codice da
scrivere, mettere in sicurezza e tenere acceso.

## 8. Telefoni associati con un QR, personale con passkey

**Problema.** Nessuna password per chi usa il telefono, ma ogni telefono deve essere autorizzato e
revocabile; il personale al computer deve entrare in modo sicuro.

**Decisione.** Il gestionale genera un **codice monouso** (10 minuti) mostrato come QR; il telefono lo
inquadra e riceve dal proxy un gettone tutto suo. Nel database restano solo le impronte SHA-256. Il personale
entra con email e password o con una **passkey**; gli account li crea solo un amministratore.

**Perché.** Zero digitazione per chi registra i libri, e un telefono perso si revoca con un clic. Le passkey
non si possono rubare con il phishing.

**Costo.** Le passkey sono legate al dominio: cambiare dominio vuol dire registrarle di nuovo.

## 9. Il catalogo intero in memoria

**Problema.** Ricerca senza accenti e maiuscole, filtri, gruppi e ordine "come sugli scaffali", veloci e
uguali su sito, gestionale e app.

**Decisione.** Il catalogo di una biblioteca comunale (migliaia di libri, decine di kB) si legge tutto e si
cerca in memoria: sul server per il web (con una cache di un minuto sul sito), sul telefono per l'app, che lo
rilegge solo quando cambia. Le prove sono fatte con 10.000 libri, e l'app anche con 100.000.

**Perché.** Una sola logica di ricerca, testata con dati finti, vale identica sui dati veri. Niente indici di
ricerca da mantenere.

**Scartato.** Ricerca full-text nel database: necessaria oltre qualche decina di migliaia di libri, ma oggi
solo complessità in più. Il punto in cui spostarla è isolato (`store.ts`, `catalog.ts`, `LiveCatalog.kt`).

## 10. Controlli severi, che bloccano tutto

**Problema.** Un progetto mantenuto da poche persone, nel tempo, si degrada se gli errori si accumulano.

**Decisione.** Un avviso è un errore, ovunque. TypeScript `strict` con `exactOptionalPropertyTypes` e
`noUncheckedIndexedAccess`; ESLint `strictTypeChecked`, Stylelint, Prettier e knip; Kotlin con
`allWarningsAsErrors`, Android Lint con tutti i controlli, ktlint e Dependency Analysis; `gofmt`, `go vet` e golangci-lint (con gosec) per il proxy.
Budget sulle dimensioni, axe per l'accessibilità, test end-to-end su Chrome, Firefox e Safari. Il sito e il
gestionale **non partono nemmeno in locale** se un controllo fallisce.

**Perché.** Un errore trovato da un controllo costa un minuto; trovato da un lettore costa la fiducia nel
servizio. I controlli severi rendono anche il codice prevedibile per chi arriva dopo.

**Costo.** Più tempo per ogni modifica e qualche regola da spiegare (per questo questo documento).
