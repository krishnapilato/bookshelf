# Bookshelf — gestionale

[![SvelteKit](https://img.shields.io/badge/SvelteKit-3.4.1-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://svelte.dev/docs/kit)
[![Svelte](https://img.shields.io/badge/Svelte-5.59.2-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3_strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8.4.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A526-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
<br>
[![Vitest](https://img.shields.io/badge/Vitest-5.1.2-6E9F18?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/Playwright-1.65.1-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev)
[![Valibot](https://img.shields.io/badge/Valibot-1.5.0-1E293B?style=flat-square)](https://valibot.dev)
[![WCAG](https://img.shields.io/badge/WCAG-2.1_AA-005A9C?style=flat-square)](https://www.w3.org/TR/WCAG21/)
[![Vercel](https://img.shields.io/badge/Vercel-fra1-000000?style=flat-square&logo=vercel&logoColor=white)](https://bookshelf-backoffice.vercel.app)

Lo strumento del banco: trovare un libro in pochi secondi, segnare **a chi lo si dà**, seguire i rientri. Solo per il
personale, su schermi da 13 pollici in su.

<table>
  <tr>
    <td width="50%"><img src="docs/tabella.png" alt="L'elenco dei libri che scorre tra due pile di schede, con la ricerca e le scorciatoie"></td>
    <td width="50%"><img src="docs/prestito.png" alt="Nuovo prestito: il libro scelto, nome e telefono di chi lo prende"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/scheda.png" alt="La scheda di un libro in prestito: i dati, chi lo ha, quando torna"></td>
  </tr>
</table>

> [!IMPORTANT]
> Senza Supabase si usa un catalogo finto, solo in sviluppo e nei test. In produzione, senza Supabase, risponde `503`.

## In breve

| Cosa                  | Come                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| **Nuovo prestito**    | Libro, nome, telefono, giorni (30 proposti). Una funzione SQL impedisce di dare due volte la stessa copia |
| **Nessuna anagrafe**  | I lettori non si gestiscono: nome e telefono vivono nel prestito                                          |
| **Ricerca**           | Titolo, autore, ISBN o **nome di chi ha il libro**                                                        |
| **Viste**             | Gruppi per stato o genere, filtri, scorciatoie «in prestito» e «in ritardo»; un solo elenco che scorre    |
| **Prestito in corso** | Rinnovo dei giorni che servono, sollecito (WhatsApp, SMS, chiamata), restituzione                         |
| **Tempo reale**       | Ciò che registra l'app compare da solo                                                                    |
| **Come l'app**        | Stessi colori, caratteri e movimento (GSAP e Lenis); barra ferma, zoom al 200%                            |
| **Tema e lingua**     | Chiaro o scuro, italiano o inglese, dal profilo o sotto l'accesso                                         |

## Architettura

```mermaid
flowchart LR
    browser([Browser])
    subgraph server [SvelteKit · server]
        hooks["hooks.server.ts<br/>accesso, intestazioni, limiti"]
        load["+page.server.ts<br/>lettura e azioni"]
        criteria["library/criteria.ts<br/>valida l'URL"]
        forms["library/forms.ts<br/>valida i moduli"]
        data["server/library.ts<br/>unico accesso ai dati"]
    end
    store[("Supabase · RLS<br/>o catalogo finto")]

    browser -- "GET · POST" --> hooks --> load
    load --> criteria & forms
    load --> data --> store
    store -- "tempo reale" --> browser
```

- **L'URL è l'unico stato della vista**, libro aperto e «Nuovo prestito» compresi. Righe e chip sono link veri.
- **Le regole stanno due volte, apposta**: nel browser per aiutare, sul server per decidere; lo schema è lo stesso.
- **Due archivi, un contratto**: [`store.ts`](src/lib/server/store.ts) è realizzato da Supabase e dal catalogo finto.
- **I permessi li decide il database**: ogni lettura usa la sessione di chi è entrato.

## Struttura

```text
admin/
├── e2e/                prove Playwright
├── scripts/            genera i prestiti finti
└── src/
    ├── routes/         pagine e azioni
    └── lib/
        ├── library/    dominio: stati, criteri, moduli, formati
        ├── server/     dati, sessione, archivi
        ├── components/ interfaccia
        ├── styles/     Material 3 Expressive, un argomento per file
        └── motion.ts   le molle, uguali a quelle dell'app
```

Per trovare la causa di un problema o aggiungere qualcosa: [**la mappa**](../docs/mappa.md). I test stanno accanto al
codice.

## Comandi

| Comando          | Cosa fa                                            |
| ---------------- | -------------------------------------------------- |
| `npm run dev`    | Avvia in locale, solo se tutti i controlli passano |
| `npm run verify` | Tipi, lint, codice inutilizzato, test unitari      |
| `npm run ci`     | `verify`, build, budget, prove end-to-end          |
| `npm run mock`   | Rigenera i prestiti finti                          |

## Soglie che bloccano

| Ambito        | Soglia                                                                         |
| ------------- | ------------------------------------------------------------------------------ |
| Tipi          | `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`             |
| Lint          | ESLint `strictTypeChecked`, Stylelint, Prettier: zero avvisi; complessità ≤ 12 |
| Codice morto  | knip: zero                                                                     |
| Peso          | JS ≤ 170 kB, CSS ≤ 11,5 kB (brotli)                                            |
| Compatibilità | Chrome, Firefox, Safari, zoom al 200%                                          |
| Accessibilità | axe WCAG 2.1 AA su elenco, filtri, menu e scheda                               |

## Sicurezza

- **Accesso**: email e password o passkey; gli account li crea un amministratore. Chi non è del personale non legge nulla.
- **Pagina**: CSP `default-src 'none'` con nonce, protezione CSRF, limiti su indirizzi e corpi, metodi ignoti rifiutati.
- **Cache e motori di ricerca**: `no-store`, `noindex`, `Referrer-Policy: same-origin`.
- **Dati personali**: solo nome e telefono dei prestiti. Oggi restano anche dopo la restituzione: da decidere con la biblioteca.

## Pubblicazione

Un push su `main` pubblica da solo: Vercel, progetto `bookshelf-admin`, Node 26, `fra1`. Le migrazioni nuove vanno
applicate **prima**. Se dopo un push non parte nulla, si ripubblica dal pannello di Vercel.
