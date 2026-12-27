# Bookshelf — sito pubblico

[![SvelteKit](https://img.shields.io/badge/SvelteKit-3.4.1-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://svelte.dev/docs/kit)
[![Svelte](https://img.shields.io/badge/Svelte-5.59.2-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3_strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8.4.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Three.js](https://img.shields.io/badge/Three.js-0.188.0-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A526-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
<br>
[![Vitest](https://img.shields.io/badge/Vitest-5.1.2-6E9F18?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/Playwright-1.65.1-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev)
[![Valibot](https://img.shields.io/badge/Valibot-1.5.0-1E293B?style=flat-square)](https://valibot.dev)
[![Blender](https://img.shields.io/badge/Blender-5.3-E87D0D?style=flat-square&logo=blender&logoColor=white)](https://www.blender.org)
[![WCAG](https://img.shields.io/badge/WCAG-2.1_AA-005A9C?style=flat-square)](https://www.w3.org/TR/WCAG21/)
[![Vercel](https://img.shields.io/badge/Vercel-fra1-000000?style=flat-square&logo=vercel&logoColor=white)](https://bookshelf-catalog.vercel.app)

Il catalogo per i lettori: uno scaffale 3D da sfogliare, o un elenco, con ricerca e filtri su tutto. **Sola lettura**:
nessun modulo, nessun cookie, nessun dato personale.

<table>
  <tr>
    <td width="50%"><img src="docs/scaffale.png" alt="Lo scaffale di rovere con i dorsi in 3D, la ricerca e i filtri"></td>
    <td width="50%"><img src="docs/scheda.png" alt="Un libro aperto: il frontespizio, un angolo che si arriccia, il nastro"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/elenco.png" alt="Gli stessi libri come elenco: titolo, autore e anno"></td>
    <td width="50%" align="center"><img src="docs/telefono.png" alt="Lo scaffale e un libro aperto sul telefono"></td>
  </tr>
</table>

## In breve

| Cosa                       | Come                                                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ricerca e filtri**       | Testo, genere, lettera dell'autore, anno; solo libri disponibili adesso                                                                         |
| **Scaffale 3D**            | Modelli Blender in Three.js, sopra veri bottoni HTML; senza WebGL resta lo scaffale in CSS                                                      |
| **Libro in mano**          | Si sporge e arriva di tre quarti; si gira trascinandolo, si avvicina con due dita o la rotella, si lancia in basso per rimetterlo a posto       |
| **Si apre**                | Un tocco, o il bordo della copertina: guardie stampate, pagine che si curvano, frontespizio e scheda della biblioteca                           |
| **Scaffale vivo**          | I libri cadono sul rovere con il loro peso, si appoggiano nel vuoto, restano indietro scorrendo; una ricerca ne sfila alcuni e sposta gli altri |
| **Un libro, un indirizzo** | Si condivide; il tasto indietro lo richiude, un colpo di lato lo scambia in volo con quello accanto                                             |
| **Si sente**               | Carta, tela e legno, suoni calcolati e messi nello spazio; gli angoli si arricciano, il nastro dondola, e scosso si socchiude                   |
| **Scaffale ↔ elenco**      | Ogni libro vola al suo posto, con il suo peso                                                                                                   |
| **Fisica**                 | Massa, aria, inerzia e attrito in Rust; nel browser arriva solo una tabella                                                                     |
| **Telefono**               | Prima il telefono: bersagli da 48 px, anche in orizzontale e con le tacche                                                                      |
| **Volume**                 | Provato con 10.000 libri: 50 all'apertura, poi pagine da 48 scorrendo                                                                           |

## Architettura

```mermaid
flowchart LR
    browser([Browser])
    subgraph server [SvelteKit · server]
        load["+page.server.ts · libri/+server.ts"]
        criteria["catalog/criteria.ts<br/>valida l'URL"]
        data["server/catalog.ts<br/>unico accesso ai dati"]
    end
    store[("Supabase<br/>o catalogo finto")]

    browser -- "GET /?q=…&lettera=C" --> load
    load --> criteria
    load --> data --> store
```

**L'URL è l'unico stato della vista.** La pagina lo cambia, il server risponde. Valori ignoti: ignorati.

**Il 3D ricopia l'HTML, non lo sostituisce.** A ogni fotogramma utile legge posizione e stato dei bottoni; da fermo non
disegna nulla.

```mermaid
flowchart LR
    subgraph build [In sviluppo]
        blender["blender/ · Python"] -- "npm run model" --> glb["book.glb<br/>book-shelf.glb"]
        rust["physics/ · Rust"] -- "npm run physics" --> table["flight-table.json"]
    end
    subgraph run [Nel browser]
        buttons["Bottoni HTML"] --> scene["scene.ts<br/>scaffale"]
        buttons -- "clic" --> flight["flight.ts · reading.ts<br/>libro in mano"]
        switch["view-switch.ts<br/>scaffale ↔ elenco"]
        scene & flight & switch --> engine["engine.ts<br/>un contesto WebGL"]
    end
    glb --> engine
    table --> flight & switch
```

**Fluido per costruzione.** Piatti e pagine di tutti i libri dello scaffale sono un disegno solo per parte; il libro in mano è un
telaio che cambia veste; i dorsi si stampano pochi millisecondi per fotogramma, i suoni fuori dalla pagina.

**Un solo contesto WebGL.** Disegna fuori schermo e copia su tre superfici (scaffale, volo, libro in mano): modelli, programmi
e dorsi si condividono, quindi passare da una vista all'altra parte in 55 ms la prima volta e in meno di 10 poi.

I libri hanno due modelli: leggero per lo scaffale, dettagliato per quello in mano. Un test confronta le misure usate da
TypeScript, Blender e Rust.

## Struttura

```text
public/
├── blender/            modelli del libro e del legno (Python)
├── physics/            fisica (Rust → WASI, eseguito con Node)
├── scripts/            genera modello e catalogo finto
├── demo/               la versione senza server, per GitHub Pages
├── e2e/                prove Playwright
└── src/
    ├── routes/         pagine ed endpoint
    └── lib/
        ├── catalog/    dominio: filtri, criteri, dorsi
        ├── server/     accesso ai dati
        ├── components/ interfaccia
        ├── motion/     coreografie tra scaffale, elenco e scheda
        ├── shelf3d/    Three.js
        └── styles/     Material 3 Expressive
```

Per trovare la causa di un problema o aggiungere qualcosa: [**la mappa**](../docs/mappa.md). I test stanno accanto al
codice.

## Comandi

| Comando           | Cosa fa                                                       |
| ----------------- | ------------------------------------------------------------- |
| `npm run dev`     | Avvia in locale, solo se tutti i controlli passano            |
| `npm run verify`  | Tipi, lint, codice inutilizzato, test unitari                 |
| `npm run ci`      | `verify`, build, budget, prove end-to-end                     |
| `npm run model`   | Rigenera i modelli (Blender 5.3)                              |
| `npm run physics` | Ricalcola la tabella dei movimenti (Rust con `wasm32-wasip1`) |
| `npm run demo`    | Costruisce la versione senza server, per GitHub Pages         |
| `npm run mock`    | Rigenera il catalogo finto                                    |

### Modello e movimento

Per rigenerare il libro senza installare l’interfaccia di Blender, attiva un ambiente Python 3.13, esegui
`python -m pip install -r blender/requirements.txt` e poi `npm run model:book`. Il comando esporta in
`static/models/book.glb` la gerarchia di dorso e copertina con i loro perni. In una seconda scena Blender simula
la caduta di due legature sul legno con corpi rigidi e salva le altezze normalizzate in `src/lib/shelf3d/drop.json`.
La versione CSS e quella WebGL leggono gli stessi campioni. I gesti restano interattivi in Three.js.
Per le altre traiettorie `physics/rust-toolchain.toml` seleziona Rust 1.101.0 e WASI tramite rustup.

Il modello del catalogo valida e normalizza libri e criteri. Ogni ricerca ha un `CatalogController`
che tiene il cursore delle pagine e scarta i duplicati, anche quando si arriva da un link a un libro.
Le viste Svelte condividono la stessa ricerca e cambiano disposizione senza scaricare di nuovo i dati.

## Soglie che bloccano

| Ambito        | Soglia                                                                             |
| ------------- | ---------------------------------------------------------------------------------- |
| Tipi          | `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`                 |
| Lint          | ESLint `strictTypeChecked`, Stylelint, Prettier: zero avvisi; complessità ≤ 12     |
| Codice morto  | knip: zero                                                                         |
| Peso          | JS ≤ 220 kB, CSS ≤ 8 kB (brotli)                                                   |
| Accessibilità | axe WCAG 2.1 AA; titoli AA sulla loro tela, filetti 3:1                            |
| Sicurezza     | CSP `default-src 'none'`, nessuna risorsa di terzi, nessun cookie, solo GET e HEAD |

## Pubblicazione

```sh
npx vercel@66.6.0 --prod
```

Da questa cartella. Vercel, Node 26, `fra1`. Online servono `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`: senza, la build di
produzione si ferma, così i libri finti non possono finire online.
