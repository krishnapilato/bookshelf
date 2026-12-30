# Bookshelf — public catalog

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

The public catalog lets readers browse an interactive 3D shelf or a list and search or filter the full collection.
It is read-only and uses no cookies or personal data.

<table>
  <tr>
    <td width="50%"><img src="docs/scaffale.png" alt="The oak shelf with 3D book spines, search and filters"></td>
    <td width="50%"><img src="docs/scheda.png" alt="An open book showing its title page, a curled corner and a ribbon"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/elenco.png" alt="The same books in a card index by author initial, with titles, authors and publication years"></td>
    <td width="50%" align="center"><img src="docs/telefono.png" alt="The shelf and an open book on a phone"></td>
  </tr>
</table>

## What readers can do

- Search by title or author with Enter, so the books stay still while you type, and filter available books by genre, author initial or publication year.
- Browse the oak shelf or switch to the list. Books move to their new positions during the transition.
- Pick up a book, rotate it by dragging, and zoom with a pinch or the mouse wheel. Flick down to return it.
- Tap or pull the cover to open it. Turn the pages to see the endpapers, title page and library card.
- Share a link to a book. Back closes the book, and a sideways flick opens a neighboring volume.

The mobile layout supports touch targets around 48 px, screen cutouts and landscape orientation.
The catalog has been tried with 10,000 books. It loads 50 initially, then loads pages of 48 as readers scroll.

## Architecture

```mermaid
flowchart LR
    browser([Browser])
    subgraph server [SvelteKit server]
        load["+page.server.ts · libri/+server.ts"]
        criteria["catalog/criteria.ts<br/>Validate URL parameters"]
        data["server/catalog.ts<br/>Read and normalize data"]
    end
    store[("Supabase<br/>or mock catalog")]

    browser -- "GET /?q=…&lettera=C" --> load
    load --> criteria
    load --> data --> store
```

Search, filters, layout and the selected book are represented in the URL. The server ignores unknown filter values.
The views share a `CatalogController` that tracks the pagination cursor and discards duplicates, including when a reader
arrives through a link to a book. Switching layouts reuses data already loaded.

The HTML buttons provide the layout, focus and hit targets for the shelf. Three.js reads their positions and state
when a frame needs to be drawn. A CSS shelf is available without WebGL.

```mermaid
flowchart LR
    subgraph build [Development]
        blender["blender/ · Python"] -- "npm run model" --> assets["Book and shelf meshes, wood textures and drop samples"]
        rust["physics/ · Rust"] -- "npm run physics" --> table["flight-table.json"]
    end
    subgraph runtime [Browser]
        buttons["HTML buttons"] --> scene["scene.ts<br/>Shelf"]
        buttons -- "Click" --> flight["flight.ts · reading.ts<br/>Held book"]
        switch["view-switch.ts<br/>Shelf and list transition"]
        scene & flight & switch --> engine["engine.ts<br/>Shared WebGL context"]
    end
    assets --> engine
    table --> flight & switch
```

One offscreen WebGL context renders the shelf, view transitions and the held book. These views share meshes,
shaders and spine textures. Instancing keeps the number of draw calls low on the shelf, and the renderer prints
book spines over several frames. The book in hand uses a more detailed model. An automated check compares book
dimensions across TypeScript, Blender and Rust.

## Directory guide

| Path                  | Contents                                                                              |
| --------------------- | ------------------------------------------------------------------------------------- |
| `blender/`            | Python scripts for the books, the carved shelf, wood textures and the drop simulation |
| `physics/`            | Rust motion model compiled to WASI and run with Node                                  |
| `scripts/`            | Commands that generate assets and mock data                                           |
| `demo/`               | Serverless demo for GitHub Pages                                                      |
| `e2e/`                | Playwright browser tests                                                              |
| `src/routes/`         | Pages and HTTP endpoints                                                              |
| `src/lib/catalog/`    | Catalog data, filters, URL parameters and book spine designs                          |
| `src/lib/server/`     | Data access                                                                           |
| `src/lib/components/` | Interface components                                                                  |
| `src/lib/motion/`     | Transitions between the shelf, list and book details                                  |
| `src/lib/shelf3d/`    | Three.js scenes and book animation                                                    |
| `src/lib/styles/`     | Material 3 styles                                                                     |

Unit tests live next to their source files. See the [repository map](../docs/mappa.md) for the other applications.

## Commands

| Command              | Purpose                                                         |
| -------------------- | --------------------------------------------------------------- |
| `npm run dev`        | Run local checks, then start the development server             |
| `npm run verify`     | Run type checks, lint, unused code checks and unit tests        |
| `npm run ci`         | Run verification, the build, size checks and browser tests      |
| `npm run model`      | Regenerate the models and textures with Blender 5.3             |
| `npm run model:book` | Regenerate the detailed book and the shelf drop samples         |
| `npm run physics`    | Regenerate the Rust motion table for the `wasm32-wasip1` target |
| `npm run demo`       | Build the serverless GitHub Pages demo                          |
| `npm run mock`       | Regenerate the mock catalog                                     |

To generate the detailed book without the Blender UI, activate a Python 3.13 environment, install dependencies
with `python -m pip install -r blender/requirements.txt`, and run `npm run model:book`. It exports the cover
and spine hierarchy with its pivots to `static/models/book.glb`. A separate Blender scene simulates two book
weights landing on the shelf and writes normalized heights to `src/lib/shelf3d/drop.json`. Both renderers use
these samples. Three.js handles interactive gestures. For the other motion curves, `physics/rust-toolchain.toml`
selects Rust 1.101.0 and WASI through rustup.

## Release checks

| Area          | Requirement                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| Types         | `strict`, `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`                                              |
| Lint          | ESLint `strictTypeChecked`, Stylelint and Prettier, with zero warnings and complexity at most 12                   |
| Unused code   | No findings from Knip                                                                                              |
| Size          | At most 226 kB JavaScript and 8 kB CSS after Brotli compression                                                    |
| Accessibility | axe WCAG 2.1 AA checks, AA contrast for spine titles and 3:1 contrast for decorative rules                         |
| Requests      | CSP with `default-src 'none'`, no third-party resources or cookies, and application routes limited to GET and HEAD |

## Deployment

The production Vercel project is `bookshelf-catalog`, with root directory `public`, Node 26 and region `fra1`.
Run the Vercel CLI from the repository root, linked to that project.

```sh
npx vercel deploy --prod --archive=tgz
```

Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Vercel. The production build requires both
variables to prevent publishing mock catalog entries.
