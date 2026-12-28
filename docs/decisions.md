# Twelve decisions

The choices that hold Bookshelf together: the problem behind each one, what was decided, what was rejected and what it
costs. Written for whoever maintains the project, and for anyone who wants to know why it is the way it is.

**Product and design**

- [1. A 3D shelf on top of an accessible page](#1-a-3d-shelf-on-top-of-an-accessible-page)
- [2. One app, two spaces that never touch](#2-one-app-two-spaces-that-never-touch)
- [3. Color says whose book it is, gray never does](#3-color-says-whose-book-it-is-gray-never-does)
- [4. The address is the only state of the view](#4-the-address-is-the-only-state-of-the-view)
- [5. Pair phones with a QR, sign people in with passkeys](#5-pair-phones-with-a-qr-sign-people-in-with-passkeys)

**Architecture and engineering**

- [6. Separate projects in one repository](#6-separate-projects-in-one-repository)
- [7. SvelteKit, rendered on the server](#7-sveltekit-rendered-on-the-server)
- [8. Native Android with Jetpack Compose](#8-native-android-with-jetpack-compose)
- [9. No keys in the app: a Go proxy](#9-no-keys-in-the-app-a-go-proxy)
- [10. Supabase in Europe, with the rules in the database](#10-supabase-in-europe-with-the-rules-in-the-database)
- [11. The whole catalog in memory](#11-the-whole-catalog-in-memory)
- [12. Strict checks that block everything](#12-strict-checks-that-block-everything)

---

## 1. A 3D shelf on top of an accessible page

**Problem.** A library catalog is usually a list of results. The goal was the feeling of browsing a real shelf, without
shutting out anyone who uses a keyboard or a screen reader. For an Italian public body, WCAG 2.1 AA is a legal duty.

**Decision.** Every book is a real HTML `<button>`. Three.js draws the spines in a layer that follows the page. Without
WebGL, a CSS shelf takes over and works the same way.

**Why.** Accessibility does not depend on the 3D: keyboard, focus, labels and screen readers all work on the DOM. The 3D
is progressive enhancement, not a requirement.

**Rejected.** A single canvas with accessibility rebuilt by hand: fragile, and always one step behind the DOM.

**Cost.** Two representations of the same shelf to keep aligned: positions, animations and the opening flight.

## 2. One app, two spaces that never touch

**Problem.** The app that registers the library's books is just as useful at home or in an office. But private people
need features a library does not, such as profiles and sharing, and none of that may put the public service at risk.

**Decision.** The first screen asks one question: library or private. Both open the same core views, the list and the
camera. Private data lives in its own database project, behind its own server function. A private profile needs a
username and a passkey; email is optional.

**Why.** People learn one interface, while a mistake in the private space cannot reach the public catalog or the back
office. Asking for almost no personal data is both the easiest sign-up and the safest one.
Shared books stay apart from your own, and whoever receives them cannot change them.

**Rejected.** One big table with an owner column and feature flags: less to set up, but every new private feature would
have touched the tables the library depends on. Two separate apps: twice the work for nearly the same screens.

**Cost.** A second backend to run. Without an email to fall back on, recovering a lost passkey is still
[an open problem](../README.md#limits-and-risks).

## 3. Color says whose book it is, gray never does

**Problem.** When someone shares a catalog, their books appear next to yours. You need to tell them apart at a glance.

**Decision.** Every card stays the same. A shared book carries a small label with the owner's `@username`, in the
color that person has everywhere in the app.

**Why.** Two versions were tried first. Gray cards looked disabled, as if the books could not be opened. Tinted cards
were loud in one color and nearly invisible in another. The label keeps the list calm, and because the name is written
out, the meaning never depends on color alone.

**Cost.** One more line on the cards of shared books.

## 4. The address is the only state of the view

**Problem.** Search, filters, groups, page and open book must survive a reload, the back button and a link sent to a
colleague.

**Decision.** The whole view lives in the URL (`?q=…&genere=…&pagina=…&libro=…`), read and written by a single function
validated with valibot.

**Why.** There is no hidden state to keep in sync: the server receives the URL and answers with the right page.
Unexpected values are ignored, never interpreted.

**Cost.** Every new filter has to be added to both the reader and the writer of the criteria, with tests.

## 5. Pair phones with a QR, sign people in with passkeys

**Problem.** Library staff should not type passwords on a phone, yet every phone must be authorized and revocable. On
the computer, staff need a secure way in.

**Decision.** The back office shows a **single-use code** as a QR, valid for 10 minutes. The phone scans it and the proxy
gives it a token of its own. The database keeps only SHA-256 fingerprints. On the computer, staff sign in with email and
password or with a **passkey**; only an administrator creates accounts.

**Why.** Nothing to type for the people registering books, and a lost phone is revoked with one click. Passkeys are bound
to the site, so a phishing page cannot use them.

**Cost.** Passkeys are tied to the domain: changing the domain means registering them again.

## 6. Separate projects in one repository

**Problem.** Different users carry different risks: the site is open to anyone, the back office handles personal data, the
app writes to the catalog.

**Decision.** One repository whose projects **share no code**: `public/` (site), `admin/` (back office), `android/` (app),
`proxy/` (Go function) and the functions in `supabase/`. The site, the back office and the proxy have only the database in
common, described by its migrations.

**Why.** A bug or a vulnerable library in one project does not spread to the others, and back office code never ends up in
the site's bundle. Each project uses the best tool for its job and ships on its own. One repository keeps history,
decisions and conventions together, so whoever opens it sees the whole service.

**Rejected.** A monorepo with shared packages (Turborepo, workspaces): it saves a few lines but ties releases together and
blurs the security boundaries. Separate repositories: they scatter history and decisions.

**Cost.** A few duplicated lines, such as the Material tokens in the `styles/` of the site and the back office.

## 7. SvelteKit, rendered on the server

**Problem.** Pages that are fast on old phones, forms that work before the JavaScript is ready, and a strict Content
Security Policy.

**Decision.** SvelteKit 3 with Svelte 5 (runes), server rendering, progressively enhanced form actions, and a CSP with
nonces generated by the framework.

**Why.** Svelte compiles to little JavaScript. The budget is 220 kB for the site and 145 kB for the back office, counting
every page and every module loaded on demand. Forms are real `<form>` elements, so a click before hydration still works.
Database keys stay on the server.

**Rejected.** Next.js with React: more runtime in the browser for the same result. A pure SPA: no HTML from the server,
which is worse for performance, SEO and CSP.

## 8. Native Android with Jetpack Compose

**Problem.** The people registering books are few and often elderly. The camera has to read barcodes and text quickly,
even in poor light.

**Decision.** Kotlin, Jetpack Compose and Material 3 Expressive, with CameraX and ML Kit running **on the phone**.

**Why.** On-device reading is fast and private: no photo leaves the phone, only text reaches the server. Compose brings
fluid animation and the system's accessibility, from 200% text to TalkBack.

**Rejected.** Flutter or React Native: one more layer between the camera and ML Kit, and more weight. A PWA: weaker camera
access and slower reading.

**Cost.** Android only. For the two to five phones of the library, that is a choice rather than a limit.

## 9. No keys in the app: a Go proxy

**Problem.** An APK can be opened in minutes: any key inside the app has to be considered public.

**Decision.** To register library books, the phone talks only to a Go function on Cloud Run functions (Milan). The function
searches the sources (OPAC SBN first, then the Swiss, German and Swedish library catalogs, and Open Library to
fill the gaps), cleans the data and writes to Supabase with the secret key, held in Secret Manager.

**Why.** Go starts quickly, its standard library covers HTTP, JSON and cryptography (the only external dependency is
`golang.org/x/text`), and it reads fast. The proxy validates everything again and limits requests per address,
per phone, and per week and month.

**Rejected.** Writing to the database straight from the phone: it would need a key with write access inside the APK. Deno
Edge Functions: possible, but the library's service was meant to stay separate from its database.

## 10. Supabase in Europe, with the rules in the database

**Problem.** A relational database with live updates, authentication and data in the EU, free during the trial and with no
server to look after.

**Decision.** Supabase (Postgres) in Frankfurt. Access rules are **Row Level Security** in the database; sensitive
operations are SQL functions (`lend_book`, `proxy_register`) with explicit permissions.

**Why.** The rules hold for every client in the same way: even with the public key in hand, a reader can only read the
catalog. Postgres is standard and portable, so there is no lock-in.

**Rejected.** Firebase: non-relational data and less expressive rules. A custom backend: more code to write, secure and
keep running.

## 11. The whole catalog in memory

**Problem.** Search that ignores accents and case, filters, groups and the order books have on a real shelf: fast, and the
same on the site, the back office and the app.

**Decision.** A town library's catalog holds thousands of books, so it is read whole and searched in memory: on the server
for the web (with a one-minute cache on the site), on the phone for the app, which reads it again only when it changes. It
is tested with 10,000 books, and the app with 100,000.

**Why.** The same search logic runs on fake and real data, so tests on the first hold for the second. There are no search
indexes to maintain.

**Rejected.** Full-text search in the database: needed beyond a few tens of thousands of books, pure complexity today. The
place to move it is isolated (`store.ts`, `catalog.ts`, `LiveCatalog.kt`).

## 12. Strict checks that block everything

**Problem.** A project maintained by a few people decays over time if mistakes pile up.

**Decision.** A warning is an error, everywhere. TypeScript `strict` with `exactOptionalPropertyTypes` and
`noUncheckedIndexedAccess`; ESLint `strictTypeChecked`, Stylelint, Prettier and knip; Kotlin with `allWarningsAsErrors`,
Android Lint with every check on, ktlint and Dependency Analysis; `gofmt`, `go vet` and golangci-lint (with gosec) for the
proxy. Size budgets, axe for accessibility, end-to-end tests in Chrome, Firefox and Safari's engine. The site and the back
office **do not even start locally** if a check fails.

**Why.** A mistake caught by a check costs a minute; caught by a reader, it costs trust in the service. Strict checks also
keep the code predictable for whoever comes next.

**Cost.** More time for every change, and a few rules that need explaining.
