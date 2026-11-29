# Collections

A website for keeping track of collections of anything, built with Expo so it can become a phone app
later. Each collection has a name, an optional photo and items; each item has a title, an optional
photo and an optional description. A collection can also have custom fields (text, long text,
number, date, yes/no, image, single select or multi select) that every item in it can fill in.
Items can be searched by text. By default the search covers the title, the description and every
field except image and yes/no fields; under **Fields** it can be limited to chosen fields (any of
them except image fields, which have no text; a chosen yes/no field matches "Yes" or "No").

Single and multi select fields keep a list of entries. While filling in an item, typing suggests
matching entries from the list; typing something new and pressing Enter (or tapping "Add") asks
whether to add it to the list. A single select picks one entry, a multi select any number. The list
can also be edited in the collection form; removing an entry that items use asks first and takes it
off those items.

Everything is stored in the visitor's own browser (IndexedDB), including photos, which are shrunk to
at most 1280 px on their longest side. Nothing is sent to a server. Collections can be exported to a
file and imported on another device or browser. CSV files from other apps can be imported as new
collections.

> Safari on iPhone deletes a site's stored data if it is not visited for 7 days, unless the site has
> been added to the home screen. Export collections regularly as a backup.

## Running it

```powershell
npm install
npx expo start --web
```

Open `http://localhost:8081/Collections-App/`. To try it on a phone, open
`http://<your computer's IP>:8081/Collections-App/` (e.g. `http://192.168.1.9:8081/Collections-App/`)
in the phone's browser while both are on the same Wi-Fi.

## Tests

```powershell
npx playwright install chromium webkit   # once
npm test                                 # unit tests + browser tests
npm run test:unit                        # only the unit tests (fast)
npm run typecheck
```

`npm test` builds the site, serves it at `http://localhost:4173/Collections-App/` the way GitHub
Pages does, and runs the browser tests in desktop Chrome, Android Chrome (Pixel 7) and iPhone Safari
(iPhone 15) emulation. Tests are in `tests/`: `unit/` for the file format, CSV import, custom
fields and import comparison, `e2e/` for creating, editing and deleting collections, items and
custom fields, select fields, search, navigation and import/export.

## Publishing to GitHub Pages

The workflow in `.github/workflows/pages.yml` runs the tests on every push and pull request, and on
pushes to `master` publishes the site to `https://<user>.github.io/Collections-App/`. One-time
setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

To build the site locally: `npm run build:web` (output in `dist/`).

## Export file format

An export is a ZIP file named `<collection name>.collection.zip` containing:

- `collection.json` — `format` (`collections-app/collection`), `version` (currently `1`),
  `exportedAt`, the `collection` (`id`, `name`, `image`, `fields`, `createdAt`, `updatedAt`) and its
  `items` (`id`, `title`, `description`, `image`, `values`, `createdAt`, `updatedAt`). Times are
  milliseconds since 1970; `image` is a path inside the ZIP or `null`. Each field is
  `{ id, name, type }` with `type` one of `singleLineText`, `multiLineText`, `number`,
  `date` (`YYYY-MM-DD`), `boolean`, `image`, `singleSelect` or `multiSelect`; select fields also
  have `options`, the list of entries. `values` maps field ids to values: image values are paths
  inside the ZIP, a single select value is one entry and a multi select value a list of entries.
- `images/<id>.jpg` — one file per photo.

Collections and items keep their ids across devices. Importing a file whose collection id already
exists shows what would change (new, changed and removed items, and name, photo or field changes). Changed
items take the file's version, except where this device has the newer edit; there the user picks.
Items only on this device can be kept or removed.

## Importing CSV files

Choosing a `.csv` file under Import creates a new collection, with new ids for the collection and
every item. The first row must name the columns; the delimiter (`;`, `,` or tab) and the text
encoding (UTF-8, Windows-1252, or UTF-8 that was saved twice, as the old collection app does) are
detected. Before importing, pick the collection name, the column that holds the item titles, and
the type of field every other column becomes. Columns start as "Multi-line text" when any of their
cells spans several lines, otherwise "Single-line text", and can be made any type except image:

- **Single select** / **Multi select** — the field's list holds every value found in the column
  (sorted, with repeats that differ only in capitals or spacing merged). A multi select takes each
  line of a cell as a separate entry and drops a comma at the end of a line.
- **Number** — a dot or a comma as decimal mark.
- **Date** — `YYYY-MM-DD`, or day first as `D-M-YYYY`, `D.M.YYYY` or `D/M/YYYY`.
- **Yes / no** — yes/no, true/false, 1/0, x, ja/nej.

The review screen says how many items get a value for each field, how many entries a list gets,
and how many cells do not fit the chosen type; those are left empty.

## Project layout

| Path | What it holds |
|---|---|
| `src/app/` | Screens (Expo Router — every file is a route) |
| `src/components/` | Shared UI pieces (header buttons, back button, chips, thumbnails, photo field, custom field editor and inputs, select input, add button) |
| `src/hooks/` | Photo picking for forms, loading stored photos |
| `src/styles/` | Style sheets for each screen (`screens/`), shared component (`components/`) and the forms (`form.styles.ts`) |
| `src/data/` | Data types, the storage interface (`types.ts`), its IndexedDB implementation, and the operations screens use (`collections.ts`, `importExport.ts`) |
| `src/platform/` | Things that differ per platform: dialogs, saving and picking files, shrinking photos (`*.web.ts` is the website version) |
| `src/lib/` | Export file format, CSV import, import comparison, custom fields, ids, error messages |
| `scripts/build-web.mjs` | Builds the site for GitHub Pages |
| `tests/` | Playwright unit and browser tests |

### Adding the phone apps later

The screens only talk to `src/data/store.ts` and `src/platform/*`. To support Android and iOS, add
`src/data/store.native.ts` (a `CollectionStore`, for example on `expo-sqlite`, with
`storeSupported = true`) and native versions of `src/platform/files.ts` and `photos.ts` (for example
with `expo-sharing`, `expo-document-picker` and `expo-image-manipulator`). Until then the phone apps
show a notice pointing to the website.
