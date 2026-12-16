# Development

```sh
npm install
npm start   # run the app
npm test    # run the unit tests
```

The tests use the Node.js test runner and cover the parts without a UI: tracklist parsing and side splitting, palette extraction and contrast, barcode encoding, sheet packing and HERMA slots, label geometry, CD and tape formats, custom cover sizes, URL recognition, project migration, version comparison and the Discogs, Apple Music, Spotify and MusicBrainz mappers.

The album test data uses Nine Inch Nails' "The Slip" (2008). The band released the album and its artwork under the [Creative Commons BY-NC-SA 3.0 US](https://creativecommons.org/licenses/by-nc-sa/3.0/us/) license.

Pull requests and pushes to `main` run the tests and a syntax check of every file in `src` (`.github/workflows/test.yml`).

## Code layout

```
src/main/          Electron main process: window, IPC, settings, PDF export, printing, update check
src/main/sources/  Discogs, Apple Music, Spotify and MusicBrainz clients and mappers
src/preload.cjs    Bridge between the editor window and the main process
src/renderer/      Editor UI, cover renderer (render.js) and the print page
src/shared/        Logic shared by both processes and the tests
test/              Unit tests
scripts/           Maintenance scripts, such as the icon render (npm run icon)
```

The preview and the PDF use the same renderer (`src/renderer/lib/render.js`) and stylesheet (`cover.css`). `src/renderer/lib/printDoc.js` lays out the sheets for the Print tab preview, the PDF and direct printing. Chromium renders them in a hidden window and either writes the PDF or sends them to the printer, so the output matches the preview.
