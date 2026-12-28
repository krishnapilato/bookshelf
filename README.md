# Bookshelf

[![Public site](https://img.shields.io/badge/site-live-1E8E3E?style=flat-square)](https://bookshelf-catalog.vercel.app)
[![Back office](https://img.shields.io/badge/back_office-live,_sign--in_required-1E8E3E?style=flat-square)](https://bookshelf-backoffice.vercel.app)
[![Kotlin](https://img.shields.io/badge/Kotlin-Compose-7F52FF?style=flat-square)](android/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)](public/)
[![Go](https://img.shields.io/badge/Go-Cloud_Run-00ADD8?style=flat-square)](proxy/)
[![Rust](https://img.shields.io/badge/Rust-physics-B7410E?style=flat-square)](public/physics/)
[![Postgres](https://img.shields.io/badge/Postgres-RLS_·_EU-3ECF8E?style=flat-square)](supabase/migrations/)

**A town library's books, and the ones you have at home.** Point an Android phone at a book and it is in the catalog.
Readers browse it on a 3D shelf, staff lend it from the desk, and private people keep and share libraries of their own.

**[See the presentation](https://krishnapilato.github.io/bookshelf/)** ·
[Try the Android demo](https://github.com/krishnapilato/bookshelf/releases/latest)

One product, designed and built end to end: the idea, the experience, the interface, three clients, the backend and its
security.

## The app

<table>
  <tr>
    <td align="center"><img src="android/app/src/testMock/screenshots/benvenuto.png" width="200" alt="Books seen from above and two buttons: library or private"><br><sub>One question to start</sub></td>
    <td align="center"><img src="android/app/src/testMock/screenshots/lista.png" width="200" alt="A list of books rising from a pile at the bottom of the screen"><br><sub>Books as a vertical carousel</sub></td>
    <td align="center"><img src="android/app/src/testMock/screenshots/lista-condivisa.png" width="200" alt="Books shared by other people, each with its owner's name in a colored label"><br><sub>Whose book is it?</sub></td>
    <td align="center"><img src="android/app/src/testMock/screenshots/impostazioni-privato.png" width="200" alt="Settings with profile, passkeys and sharing"><br><sub>Profile and passkeys</sub></td>
  </tr>
</table>

One app, two spaces that never touch:

- **Library.** Staff scan the ISBN or the title page, confirm, and the book is in the public catalog. A phone is paired
  once, with a QR from the back office.
- **Private.** The books at home or in the office. A username and a **passkey** are enough: no password, and email is
  optional. Share the whole catalog or just a few books, and take it back whenever you like.

Italian and English, light and dark. How it works and how to try it: [`android/`](android/).

## The site

<p align="center">
  <a href="https://bookshelf-catalog.vercel.app"><img src="public/docs/shelf.webp" alt="At sunset, a book leaves the shelf, opens, turns a page and goes back to its place; then the books fly one by one into a list and return to the shelf" width="100%"></a>
</p>

## At a glance

|                 |                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Problem**     | Thousands of books and a small staff, not always at ease with computers. Loans and catalog on paper.                           |
| **Solution**    | An app, a site and a back office on one database. Private people get a server of their own.                                    |
| **Constraints** | Public service: WCAG 2.1 AA accessibility, GDPR, data in the EU, reusable software. Cost close to zero.                        |
| **Scale**       | 2 to 5 staff and thousands of books; tested with 10,000 (the app with 100,000).                                                |
| **Status**      | In trial. What production still needs: [limits and risks](#limits-and-risks).                                                  |
| **Read next**   | [Twelve decisions](docs/decisions.md) (why) · [Map](docs/mappa.md) (where, in Italian) · [To do](docs/da-fare.md) (in Italian) |

## Design principles

Each one is a choice you can check in the product.

- **The content is the interface.** Books look like books: spines have a thickness and a color, they leave the shelf and go
  back to it. Everything around them stays quiet.
- **One decision per screen.** The people registering books may be elderly and new to smartphones. Scan, confirm, done;
  anything optional stays out of the way.
- **Ask for less.** Readers are never tracked. A private profile is a username. Data that is not collected cannot leak.
- **Delight never blocks.** The 3D, the carousels and the motion sit on top of plain, accessible controls. Remove them and
  everything still works.
- **Never rely on color alone.** A shared book shows its owner's name, not just a tint.

## Architecture

```mermaid
flowchart LR
    readers([Readers])
    staff([Staff])
    people([Private people])

    subgraph open [Open to everyone · read only]
        public["public/<br/>SvelteKit · Three.js"]
    end
    subgraph restricted [Staff only]
        admin["admin/<br/>SvelteKit"]
    end
    android["android/<br/>Kotlin · Compose"]
    proxy["proxy/<br/>Go · Cloud Run · Milan"]
    sources["OPAC SBN · swisscovery · DNB<br/>Libris · Open Library · Google Books"]
    data[("supabase/<br/>Postgres · Frankfurt")]
    subgraph private [Private space · kept apart]
        personal["supabase/functions/personal<br/>passkeys · Edge Function"]
        own[("Postgres · Frankfurt")]
    end

    readers --> public
    staff --> admin
    staff --> android
    people --> android
    public -- "public key · reads" --> data
    admin -- "staff session · RLS" --> data
    data -- "live updates" --> admin
    android -- "reads the catalog" --> data
    android -- "phone token" --> proxy
    proxy --> sources
    proxy -- "secret key · writes" --> data
    android -- "personal token" --> personal
    android -- "private ISBN lookups" --> sources
    personal --> own
```

| Project                  | Responsibility                                             | Does not                         | Runs on                |
| ------------------------ | ---------------------------------------------------------- | -------------------------------- | ---------------------- |
| [`android/`](android/)   | Register a book; private catalogs                          | Hold keys or send photos         | APK, installed by hand |
| [`public/`](public/)     | Help people find a book: 3D shelf or list, search, filters | Write, or ask for data           | Vercel, Frankfurt      |
| [`admin/`](admin/)       | Loans, returns, late books, book records                   | Keep a registry of readers       | Vercel, Frankfurt      |
| [`proxy/`](proxy/)       | Pair phones, search the sources, write                     | Talk to browsers                 | Cloud Run, Milan       |
| [`supabase/`](supabase/) | Schema, access rules, sensitive functions, private space   | Hold interface logic             | Supabase, Frankfurt    |
| [`passkey/`](passkey/)   | Tell Android that the app may use its site's passkeys      | Serve pages: it is a single file | Vercel                 |

The projects **share no code**, only data: a bug or a vulnerable library does not spread from one to another, and each ships
on its own ([decision 6](docs/decisions.md#6-separate-projects-in-one-repository)). Each client has **one access point to
its data**, with a real and a fake version, so it can be built and tested offline.

### The four flows that matter

1. **Find.** The page address holds the whole view. The server validates it, filters the catalog in memory and answers with
   HTML. The 3D comes later, if the device can draw it.
2. **Lend.** In the back office: _New loan_ → book → name and phone. A SQL function locks the book's row, so two computers
   never lend the same copy, and opens a loan for the days chosen at the desk (30 suggested).
3. **Register.** The phone reads the ISBN; the proxy asks the sources in parallel, merges and cleans the data, and writes it
   in one atomic operation. The back office updates by itself.
4. **Share.** A private person picks someone and some books. The other person sees them apart from their own and cannot
   change them. The server decides what is visible, not the app.

## Choices and their price

| Choice                                          | Why                                                  | Price                                             |
| ----------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| The 3D sits on top of real HTML `<button>`s     | Keyboard and screen readers never depend on WebGL    | Two representations to keep aligned               |
| Private data on a separate server               | A mistake there cannot reach the public service      | A second backend to run                           |
| The URL is the only state of the view           | Nothing to sync; every view is a link                | Every filter must be read, written and tested     |
| The whole catalog lives in memory               | One search, identical on fake and real data          | Fine for tens of thousands of books, not millions |
| Access rules live in the database (RLS)         | They hold for every client, even with the public key | Every rule is a migration to approve              |
| No keys in the APK: a Go proxy                  | An APK can be opened in minutes                      | One more service to look after                    |
| The physics is Rust, but runs **at build time** | The browser gets a 33 kB table, no WebAssembly       | Only planned motion, no free collisions           |
| A warning is an error, everywhere               | The code stays predictable for whoever comes next    | Every change takes longer                         |

The reasoning, the context and what was rejected: [twelve decisions](docs/decisions.md).

## Requirements, and how they are checked

| Requirement         | Goal                                                              | Check                                                     |
| ------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| **Accessibility**   | WCAG 2.1 AA; everything by keyboard; works without WebGL          | axe on pages and dialogs; spine contrast in the tests     |
| **Performance**     | Compressed JS ≤ 220 kB (site) and ≤ 171 kB (back office)          | size-limit, in `npm run ci`                               |
| **Security**        | CSP `default-src 'none'`, CSRF, RLS, input validated twice        | Tests on headers and methods; gosec on the proxy          |
| **Privacy**         | The site collects nothing: no cookies, no tracking                | The site's security tests; only GET and HEAD are accepted |
| **Devices**         | Site: phone first. Back office: 13 inches and up, a single screen | Playwright: phones, Chrome, Firefox, WebKit, 200% zoom    |
| **Maintainability** | Files under 400 lines, complexity ≤ 12, no unused code            | ESLint, knip; a test checks the links in the map          |

### Tests

| Project     | Unit           | End to end and interface                             |
| ----------- | -------------- | ---------------------------------------------------- |
| `android/`  | 54             | 38 — Compose and Roborazzi                           |
| `public/`   | 101 + 9 (Rust) | 87 — Playwright, desktop and phone                   |
| `admin/`    | 66             | 142 — Playwright, Chrome, Firefox, WebKit, 200% zoom |
| `proxy/`    | 8              | Tried live after every release                       |
| `supabase/` | —              | 15 — the private space and loans on a real Postgres  |

[GitHub runs these checks](.github/workflows) on every push, only for the folders it touches, and all of them every
Monday, when dependency updates are proposed too. In the two web projects `npm run ci` runs everything, build and budgets included, and `npm run dev` **does not start** if a
check fails.

## Security

| Threat                           | Defense                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| Injected scripts (XSS)           | CSP with nonces or hashes, no third-party resources                                            |
| Forms from other sites (CSRF)    | Protection on every form; unused methods refused                                               |
| Malicious data                   | The same valibot schema in the browser and on the server; unknown URL values ignored           |
| Huge requests                    | Limits on addresses and bodies; on the proxy, a limit per phone                                |
| Access to the back office        | Email and password, or a passkey; only an administrator creates accounts; RLS on every table   |
| Back office data in caches       | `no-store`, `noindex`, `Referrer-Policy: same-origin`                                          |
| Keys stolen from the app         | There are none; each phone has a revocable token, stored only as SHA-256                       |
| Theft of a private account       | Passkeys only, bound to the site and the app's signature; only the token's fingerprint is kept |
| Tampered or vulnerable libraries | Pinned versions, no unused dependencies, Gradle verified by checksum                           |

## Public service: the rules

- **Accessibility** — [Italian Law 4/2004](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2004-01-09;4) and the
  [AgID guidelines](https://designers.italia.it/normativa/linee-guida-accessibilita/): EN 301 549, that is
  [WCAG 2.1](https://www.w3.org/TR/WCAG21/) AA.
- **Personal data** — [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj): only a reader's name and phone number are kept,
  entered at the desk and stored in the EU. Only text leaves the camera.
- **Reuse** — [CAD](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-03-07;82), articles 68 and
  69: open components, standard Postgres, adapters for other hosting.
- **Cloud** — [ACN](https://www.acn.gov.it/portale/cloud): the final hosting must be chosen among qualified services.

## Limits and risks

**To decide with the library, before production**

- [ ] How long to keep a name and phone number after a return: **today they stay**.
- [ ] Loans in the record of processing activities and a notice at the desk, with the data protection officer.
- [ ] Accessibility statement on the [AgID form](https://form.agid.gov.it), ACN-qualified hosting, license.
- [ ] An independent security review.

**Technical**

- Vercel publishes the site and the back office on its own: a failed check on GitHub is visible, but does not stop it.
- The app needs a connection: an offline queue (Room and WorkManager) is missing.
- Beyond a few tens of thousands of books, search has to move to the database; the place to do it is isolated.
- Without a graphics card the processor draws the 3D, more slowly.
- Italy's national catalog (OPAC SBN) answers from its app's undocumented address, which can change without notice. The text
  of a title page is searched only in Open Library and Google Books; for private people almost only in Open Library:
  without a key, Google Books often refuses requests.
- A private person who loses their passkey cannot get back in yet, and a profile cannot be deleted from the app yet.

## Try it

You need Node 26. Without environment variables it uses a fake catalog of 10,000 books.

```sh
cd public && npm install && npm run dev   # site
cd admin  && npm install && npm run dev   # back office
```

App, proxy and optional tools (Blender, Rust): see each project's README. Those are still in Italian, like the site and the
back office, which serve an Italian town. Names in the code are in English.

## Who made it

- **[Khova Krishna Pilato](https://github.com/krishnapilato)** — product, UX and UI design, and technical direction across the
  whole stack: every choice was decided, tried and approved before entering the repository.
- **The library's technical team** — requirements, data, security, public administration constraints.

## License

All rights reserved. See [LICENSE](LICENSE).
