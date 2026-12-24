# Bookshelf — app Android

[![Stato](https://img.shields.io/badge/stato-in_prova_con_dati_veri-1E8E3E?style=flat-square)](#stato)
[![Kotlin](https://img.shields.io/badge/Kotlin-2.5-7F52FF?style=flat-square&logo=kotlin&logoColor=white)](https://kotlinlang.org)
[![Compose](https://img.shields.io/badge/Jetpack_Compose-Material_3_Expressive-0B57D0?style=flat-square&logo=jetpackcompose&logoColor=white)](https://m3.material.io)
[![Android](https://img.shields.io/badge/Android-12_→_17-146C2E?style=flat-square&logo=android&logoColor=white)](#tecnologie)
[![Java](https://img.shields.io/badge/Java-21_LTS-B3261E?style=flat-square&logo=openjdk&logoColor=white)](#tecnologie)

L'app con cui il personale di una **biblioteca comunale** registra i libri: inquadra il codice
ISBN o il frontespizio, sceglie il libro giusto e il catalogo si aggiorna da solo. In biblioteca la useranno da **2 a 5
persone**, anche anziane e poco pratiche di telefoni, su un catalogo di migliaia di libri. La stessa app tiene anche i
**libri di un privato**, in uno spazio a parte.

<table>
  <tr>
    <td align="center"><img src="app/src/testMock/screenshots/benvenuto.png" width="200" alt="Libri visti dall’alto e due pulsanti: biblioteca o privato"><br><sub>Biblioteca o privato</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/lista.png" width="200" alt="Lista dei libri che esce da una pila in fondo allo schermo"><br><sub>I libri, in un carosello</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/condividi.png" width="200" alt="Scelta dei libri da condividere con un’altra persona"><br><sub>Condividi quelli che vuoi</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/impostazioni-privato.png" width="200" alt="Impostazioni con profilo, passkey e condivisione"><br><sub>Profilo e passkey</sub></td>
  </tr>
</table>

## Indice

- [Cosa fa](#cosa-fa)
- [Principi](#principi)
- [Aspetto](#aspetto)
- [Architettura](#architettura)
- [Stato](#stato)
- [Provarla](#provarla)
- [Qualità](#qualità)
- [Tecnologie](#tecnologie)
- [Struttura del codice](#struttura-del-codice)
- [Prossimi passi](#prossimi-passi)

## Cosa fa

### La biblioteca

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/02-lettere.png" width="200" alt="Barra delle lettere"><br><sub>Lettere A–Z sul bordo</sub></td>
    <td align="center"><img src="docs/screenshots/03-sezioni.png" width="200" alt="Sezioni per genere"><br><sub>Sezioni per genere</sub></td>
    <td align="center"><img src="docs/screenshots/04-ricerca.png" width="200" alt="Ricerca"><br><sub>Ricerca</sub></td>
    <td align="center"><img src="docs/screenshots/05-scheda.png" width="200" alt="Scheda del libro"><br><sub>Scheda del libro</sub></td>
  </tr>
</table>

- **In ordine alfabetico come in biblioteca**: il titolo si archivia senza l'articolo, quindi «Il nome della
  rosa» sta sotto **N**. Una piccola linguetta sulla card segna l'inizio di ogni lettera.
- **Un carosello verticale**: i libri passati si impilano in alto, i prossimi escono dalla pila in basso. Con TalkBack la
  lista resta semplice, senza pile.
- **Lettere A–Z sul bordo destro**: invisibili finché il dito non tocca il bordo, poi si scorre sulle
  lettere e una bolla mostra quella scelta. Il salto funziona anche con 100.000 libri.
- **"Torna su"** compare solo quando serve davvero, come nelle app Google: molto in basso nella lista, dopo
  uno scatto veloce verso l'alto o più di una schermata risalita. È una piccola pillola azzurra, e dentro una
  sezione aperta riporta al suo titolo («Torna a «Narrativa italiana»»).
- **Ricerca** senza accenti né maiuscole, con tutte le parole scritte in qualsiasi ordine: «campane po» trova
  «Le campane del Po».
- **Raggruppamenti** per genere, autore o decennio, in sezioni che si aprono una alla volta con il numero di
  libri.
- **Ricerca, filtri e "Scansiona libro"** si fanno da parte scorrendo giù e tornano appena si scorre su; con
  pochi libri, che stanno tutti nello schermo, restano fermi. Mentre si scrive, il pulsante si fa da parte.
- **Trascinando un libro verso destra** lo si elimina, sempre dopo una conferma. Con TalkBack la stessa azione è nel
  menu delle azioni.
- **Si torna dove si era**: la scheda del libro sale dal basso sopra la lista, che resta al punto lasciato.
- **Biblioteca vuota**: niente ricerca né filtri, solo un messaggio gentile e il pulsante "Scansiona libro".
  Nella versione di prova il chip «Prova: biblioteca vuota», in fondo ai filtri, la mostra subito.
- **La scheda dice tutto in un colpo d'occhio**: anno, pagine, copie, genere, editore e ISBN, con "N.D." se un dato
  non si conosce. I titoli lunghi si scorrono con il dito.

### La registrazione

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/06-scansione.jpg" width="200" alt="Fotocamera"><br><sub>Inquadra il codice</sub></td>
    <td align="center"><img src="docs/screenshots/09-registrato.jpg" width="200" alt="Libro completato"><br><sub>Dati completati</sub></td>
    <td align="center"><img src="docs/screenshots/10-frontespizio.jpg" width="200" alt="Frontespizio"><br><sub>Libri senza codice</sub></td>
    <td align="center"><img src="docs/screenshots/11-scegli.jpg" width="200" alt="Scelta dell'edizione"><br><sub>Scegli tra pochi risultati</sub></td>
  </tr>
</table>

1. **Con ISBN**: la cornice diventa verde, il telefono vibra e suona, sale la scheda già compilata. Se il libro
   c'è già, il pulsante diventa "Aggiungi una copia".
2. **Senza ISBN** (libri prima del 1970, classici come Odissea o Divina Commedia): "Fotografa il
   frontespizio", il testo viene letto sul telefono e la persona tocca il libro giusto tra pochi risultati
   grandi.
3. **Conferma**: il libro si salva, la scheda mostra "Sto completando i dati…" e si riempie mentre il server
   finisce il lavoro. Sotto, "Annulla" al posto di "Sei sicuro?".

### Lo spazio dei privati

<table>
  <tr>
    <td align="center"><img src="app/src/testMock/screenshots/profilo.png" width="200" alt="Creazione del profilo con il solo nome utente"><br><sub>Basta un nome utente</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/condividi-tutto.png" width="200" alt="Condivisione dell’intero catalogo"><br><sub>Tutto il catalogo, o una parte</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/a-mano.png" width="200" alt="Inserimento di un libro a mano"><br><sub>Un libro scritto a mano</sub></td>
    <td align="center"><img src="app/src/testMock/screenshots/benvenuto-scuro.png" width="200" alt="Pagina iniziale nel tema scuro"><br><sub>Anche al buio</sub></td>
  </tr>
</table>

- **Si entra con una passkey**: niente password. Il nome utente, solo lettere minuscole, si controlla mentre lo si scrive.
- **Condividere**: si sceglie una persona che si fa trovare, poi tutto il catalogo o solo alcuni libri. Chi riceve guarda e
  basta; chiunque dei due può smettere.
- **Correggere un libro**: dalla sua scheda, «Modifica». Il genere si sceglie da un elenco o si scrive. I libri degli altri portano il nome di chi li condivide, nel suo colore, e si possono solo guardare.
- **Separato dalla biblioteca**: un altro database e un altro server ([`supabase/functions/personal`](../supabase/functions/personal)).
  Un telefono può tenere insieme i due spazi e passare dall'uno all'altro.

## Principi

- **Solo metadati testuali, mai immagini.** Niente copertine, niente foto salvate o inviate. La fotocamera
  legge il codice a barre o il testo **sul telefono** (ML Kit); al server arriva solo il testo letto.
- **Nessuna chiave nell'app.** Ogni servizio esterno passa da una funzione proxy in Go.
- **Nessun login per chi registra in biblioteca.** Niente password, registrazione o 2FA: il telefono si associa una volta
  con un QR code mostrato dal gestionale.
- **Il telefono non fa fatica.** Ricerche nelle fonti, unione dei risultati e indicizzazione avvengono sul
  server; il telefono mostra, scansiona e conferma.
- **Pensata per persone anziane.** Un'azione principale per schermata, pulsanti grandi con etichetta,
  conferma con vibrazione e suono, "Annulla" dopo l'azione invece di "Sei sicuro?", testo leggibile anche
  con i caratteri di sistema al 200%.
- **Proporzionata.** 2–5 utenti: niente infrastruttura da app pubblica, ma i libri sono migliaia, quindi
  lista e ricerca devono reggere 100.000 righe.

## Aspetto

Un'app che sembri di Google, come Drive o Foto: **Material 3 Expressive**, tema chiaro e scuro, azzurro. Si stacca
volutamente dal terracotta del sito e del gestionale; in comune con loro ha il marchio.

| Ruolo                | Colore    | Uso                                         |
| -------------------- | --------- | ------------------------------------------- |
| Colore base          | `#325DA8` | Pulsanti principali, "Scansiona libro"      |
| Contenitore primario | `#D8E2FF` | Elementi selezionati, chip attivi           |
| Sfondo               | `#F3F3FA` | Sfondo leggermente azzurrato                |
| Superficie           | `#FFFFFF` | Schede e righe                              |
| Testo                | `#1A1B20` | Quasi nero, mai grigio chiaro               |
| Successo             | `#216A4D` | Libro registrato                            |
| Errore               | `#BA1A1A` | Lettura non riuscita                        |
| Elimina              | `#BA1A1A` | Il solo pulsante che non si può annullare   |

- **Colori dinamici di Android disattivati**: il pulsante blu è blu su ogni telefono, così si può dire
  "tocca il pulsante blu".
- **Roboto Flex**, font variabile incluso nell'app: ogni stile ha peso, larghezza e dimensione ottica propri.

  | Stile                      | Peso                     | Note                           |
  | -------------------------- | ------------------------ | ------------------------------ |
  | Intestazioni, lettere A–Z  | 500, leggermente stretto | Più carattere ai titoli grandi |
  | Titoli dei libri, pulsanti | 600                      |                                |
  | Testo da leggere           | 400, 18 sp               | Un gradino sopra Material      |

- **Il marchio Bookshelf**, lo stesso del sito e del gestionale: il dorso sullo scaffale con il segnalibro
  terracotta, nell'icona e all'avvio, dove si disegna da solo in un secondo e poi sfuma piano sulla lista.
- **Angoli molto arrotondati**, barra di ricerca a pillola, pulsante principale esteso con etichetta e un alone
  azzurro che si allarga piano intorno, per trovarlo sempre con lo sguardo.
- **Animazioni morbide e a molla**, senza rimbalzi, lente abbastanza da seguirle con lo sguardo (mezzo secondo,
  quasi uno per la scheda che si apre): righe che entrano a cascata, scheda che sale
  dal basso, fotocamera che nasce dal pulsante, cornice che diventa verde. L'impostazione di sistema "Rimuovi
  animazioni" viene rispettata.

## Architettura

```mermaid
flowchart LR
    app([App Android]) -- "ISBN o testo letto<br/>+ permesso del telefono" --> fn["Funzione in Go<br/>valida · limita · ripulisce"]
    fn -- "SBN, poi le altre; chiavi solo qui" --> src["OPAC SBN · swisscovery · DNB<br/>Libris · Open Library · Google Books"]
    fn -- "candidati ripuliti" --> app
    app -- "conferma del libro" --> fn
    fn -- "scrive" --> db[(Supabase · Postgres)]
    db -- "trigger: indicizza, rende disponibile" --> db
    db -- "tempo reale: solo la riga cambiata" --> app
```

- **La funzione cerca, la persona conferma, la funzione scrive.** Il trigger del database lavora solo sui
  dati e non aspetta mai le fonti esterne, così resta istantaneo.
- **L'app legge** il catalogo direttamente da Supabase con la chiave pubblica e regole di sola lettura;
  **non scrive mai** direttamente nel database.
- Nell'app i due lati sono due interfacce: `Catalog` (lettura, a pagine, in tempo reale) e `Proxy` (ricerca,
  registrazione, annulla). Le schermate conoscono solo quelle, quindi passare dai dati finti a quelli veri
  non tocca l'interfaccia.

## Stato

Due varianti, con la stessa interfaccia:

- **`live`**: la biblioteca vera. Legge il catalogo da Supabase con la chiave pubblica e regole di sola
  lettura, e scrive solo tramite il [proxy Go](../proxy/). Indirizzi e chiave pubblica arrivano dal QR del
  gestionale: nell'app non c'è scritto nulla della biblioteca.
- **`mock`**: catalogo e proxy finti in memoria, per provare senza rete. Non ha una build di release.

| Parte                                  | Stato                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------- |
| Interfaccia (lista, scansione, scheda) | ✅ Completa                                                                 |
| Lettura di codice e frontespizio       | ✅ Vera, sul telefono (ML Kit, modelli da Google Play services)             |
| Associazione con il QR del gestionale  | ✅ Una volta per telefono; una revoca riporta al QR in pochi secondi        |
| Catalogo                               | ✅ Supabase, si aggiorna da solo (controllo ogni 3 secondi mentre è aperta) |
| Ricerca nelle fonti e registrazione    | ✅ Tramite il proxy: OPAC SBN, poi altre cinque fonti                       |
| Elimina                                | ✅ Swipe a destra o dalla scheda, con conferma (non si può annullare)       |
| Inserimento a mano                     | ✅ Titolo e autori, il resto facoltativo; serve anche senza ISBN            |
| Spazio dei privati                     | ✅ Server a parte, già pubblicato (vedi docs/da-fare.md)                    |
| Lavoro offline (Room, WorkManager)     | ⬜ Da fare                                                                  |

## Provarla

Serve il JDK 21 e l'Android SDK con la piattaforma 37.2.

```sh
# La biblioteca vera, ottimizzata con R8 (non di debug): quella da provare su un telefono vero
./gradlew :app:assembleLivePreview
adb install -r app/build/outputs/apk/live/preview/app-live-arm64-v8a-preview.apk

# Con i dati finti, senza rete
./gradlew :app:assembleMockPreview

# Versione di sviluppo (più lenta: Compose in debug gira diverse volte più piano)
./gradlew :app:assembleMockDebug
```

I modelli di lettura (codici a barre, testo) arrivano da Google Play services e non stanno nell'APK: un'installazione
dal Play Store li scarica subito, una a mano alla prima apertura della fotocamera (serve la rete una volta). Senza
Google Play services la fotocamera non legge. La variante con dati finti non ha una build di release: non si può
pubblicare per errore.

## Qualità

Ogni controllo qui sotto fa fallire la build:

| Controllo          | Come                                                                               |
| ------------------ | ---------------------------------------------------------------------------------- |
| Compilatore Kotlin | Ogni avviso è un errore (`allWarningsAsErrors`)                                    |
| Android Lint       | Tutti i controlli, avvisi come errori, anche sulle dipendenze                      |
| Stile              | ktlint con le regole Compose (Spotless)                                            |
| Dipendenze         | Dependency Analysis: nessuna dipendenza inutile o nella configurazione sbagliata   |
| Test               | Unit test di ISBN, ordinamento, ricerca, dorsi, catalogo finto, scansione          |
| Interfaccia        | Test Compose e screenshot test (Roborazzi), anche con i caratteri al 200%           |

```sh
./gradlew :app:verifyRoborazziMockDebug :app:lintMockDebug spotlessCheck buildHealth
```

I test di interfaccia e gli screenshot girano sul computer, senza telefono, con il codice grafico vero di Android
(Robolectric). Le immagini di riferimento stanno in [`app/src/testMock/screenshots`](app/src/testMock/screenshots):
se una modifica cambia l'aspetto di proposito, si rifanno con `./gradlew :app:recordRoborazziMockDebug`.

### Prestazioni

Si misurano, non si dichiarano: [`docs/prestazioni.md`](docs/prestazioni.md) è scritto dai risultati di
**Macrobenchmark**, con 10.000 e 100.000 libri, senza e con il **Baseline Profile**: avvio, scorrimento e ricerca, in
circa cinque minuti.

```sh
scripts/benchmark.sh            # registra il profilo, misura e scrive il rapporto (telefono o emulatore collegato)
scripts/benchmark.sh measure    # solo le misure
```

Ancora da aggiungere: flussi Maestro e integrazione continua.

Gli screenshot in cima e quelli dei privati sono le immagini di riferimento dei test: si aggiornano da soli. Gli altri si
rifanno con `scripts/screenshots.sh` su un emulatore Pixel 9 Pro XL (poi ridimensionati a 600 px).

## Tecnologie

| Area        | Scelta                                                                         |
| ----------- | ------------------------------------------------------------------------------ |
| Build       | Gradle 9.9.3, Android Gradle Plugin 9.5, catalogo delle versioni, Java 21 LTS  |
| Linguaggio  | Kotlin 2.5, coroutine e Flow                                                   |
| Android     | Target Android 17 (API 37), compatibile da Android 12 (API 31)                 |
| Interfaccia | Jetpack Compose (BOM 2026.12), Material 3 1.5 Expressive, elementi condivisi   |
| Lista       | Paging 3 con segnaposto e salti, LazyColumn con chiavi stabili                 |
| Fotocamera  | CameraX 1.7 + ML Kit sul dispositivo (codici a barre e testo)          |
| Navigazione | Navigation Compose con rotte tipizzate (kotlinx.serialization)                 |
| Font        | Roboto Flex variabile (SIL Open Font License)                                  |
| Prove       | JUnit, Robolectric, Roborazzi, Macrobenchmark, Baseline Profiles               |

## Struttura del codice

```
app/src/
├── main/kotlin/it/biblioteca/bookshelf/
│   ├── data/        Modelli, interfacce Catalog e Proxy, ISBN, chiavi di ricerca e ordinamento
│   ├── scan/        Lettura di codici e frontespizio con ML Kit
│   └── ui/
│       ├── library/ Lista, barra A–Z, sezioni, ricerca
│       ├── scan/    Fotocamera e passi della registrazione
│       ├── book/    Scheda del libro
│       ├── components/  Pulsanti grandi, stati, vibrazione e suono
│       └── theme/   Colori, Roboto Flex, forme, movimento
├── main/baselineProfiles/  Codice da compilare già all'installazione (registrato, non scritto a mano)
├── mock/            Catalogo e proxy finti
├── test/            Unit test della logica
└── testMock/        Test del catalogo finto, della scansione, dell'interfaccia e screenshot

benchmark/           Macrobenchmark e registrazione del Baseline Profile
```

## Prossimi passi

1. Lavoro offline: Room come copia locale e WorkManager per le registrazioni senza rete.
2. Integrazione continua, e misure di prestazioni su un telefono vero.

## Licenze

Roboto Flex è distribuito con la [SIL Open Font License 1.1](app/src/main/assets/licenses/roboto_flex_OFL.txt).
