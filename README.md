# Cover Generator

A desktop app for printable CD inserts, CD tray cards, cassette J-cards and CD labels. It runs on your own machine. Editing, colour extraction, printing and PDF export work offline. Only album lookups need an internet connection.

## Features

- **CD or tape projects.** The switch in the top bar sets what a project is for. A CD project shows and prints the insert, the tray card and the disc label. A tape project shows and prints the J-card. Switching keeps the text, tracks and artwork, so you can turn a CD design into a tape one.
- **Import an album** from Discogs, Apple Music (iTunes), Spotify or MusicBrainz. Search with "Artist - Album" or paste a release URL. The import brings in cover art, the tracklist with durations and sides, the label, catalog number and barcode.
- **Production info from Discogs.** Release and track credits become lines such as "Produced by …", "Mixed by …", "℗ 2019 Label". "Find production info on Discogs" only fills credits, so you can take the tracklist and artwork from Apple Music and the credits from Discogs.
- **Colour schemes from the artwork.** The app pulls a palette out of the cover and offers up to six schemes. Each one keeps text at a WCAG contrast of at least 4.5:1. Every colour field also has the palette as quick picks.
- **Fonts.** 48 open-licensed fonts are bundled, grouped into sans serif, serif, display, handwriting and monospace. The font picker shows every font in its own face and has a search field. Hover over it and turn the mouse wheel to step through the fonts one at a time while the preview follows. You can also add your installed system fonts or load a TTF/OTF/WOFF file. Titles and body text use separate fonts, and you can set weight, uppercase and letter spacing for titles.
- **Backgrounds and artwork.** Choose a solid colour, a gradient, or the blurred cover art under a colour overlay. Every cover uses the album cover unless you give it its own image, so the disc label can show a different picture than the insert. Each cover keeps its own fit (fill the area or show the whole image), zoom, position, rotation and opacity. The artwork always keeps its proportions; the frame hides what lies outside it. Drag the image to choose which part shows; while it is selected, the hidden parts show faintly outside the frame. Lower the opacity to let the background colour show through the art.
- **Move anything.** Click a text block, the tracklist, the artwork, the barcode, a logo or a spine in the preview, then drag it. The bar above the preview makes it bigger or smaller and turns it. Arrow keys move it by 0.5 mm (5 mm with Shift). The print and the PDF use the same positions.
- **Tray card layouts.** The back can be classic, centered, split (tracklist left, credits right), have the cover art on the left, or show the tracks as running text. The spines come in five styles (classic, centered, artist and album at opposite ends, two lines, album only), with or without catalog number and label logo, and can read in opposite directions or both the same way.
- **J-card front.** Square art at the top or centered, or the art filling the whole front. A square cover is then wider than the front, so you can drag it to show its left, centre or right part.
- **CD labels.** Round labels sized for HERMA 5115 (Ø 116 mm, 18.5 mm hole) or other stock. The printable area is either "hub" (print right up to the hole) or "standard" (the Ø 41 mm clamping ring stays blank). The tracklist runs around the rim, sits right of the hole or flows below it.
- **Sizes for your case.** Every cover starts at the standard size. If your cases differ, enter your own measurements in the Layout tab and save them as the default for new projects.
- **Automatic text fitting.** Tracklists, credits and spines shrink until they fit. The credits shrink along with the tracklist, so a long tracklist does not get squeezed while the credits keep their size.
- **Cassette sides.** In tape projects, tracks are split into side A and B from vinyl/tape positions (A1, B2) or by balancing the running time. The app shows side lengths and suggests a tape length (C46, C60, …).
- **Print-ready PDFs.** A4, US Letter or A3, with crop marks, fold marks and optional bleed (0 to 3 mm). Several covers share a sheet and get rotated when that fits better. Fonts are embedded.
- **Direct printing.** Print from the app at real size. On Linux and macOS the app hands the PDF to CUPS with scaling switched off. A ruler page checks that nothing shrinks the print, and a shift setting corrects printers that place the page slightly off.
- **Several projects in one print.** Add saved projects to the print job, pick the cover types and copies for each, and they share sheets. Two CD labels from different albums fill one HERMA sheet.
- **Barcode.** A valid EAN-13 or UPC-A code is drawn on the tray card.
- **Projects.** Save and open `.cover.json` files (artwork and fonts are embedded). The current state is autosaved and comes back on the next start. Undo and redo cover the whole project.

## Covers and sizes

These are the standard sizes. Inserts and tray cards follow the usual jewel case templates, J-cards the 4 inch cassette card.

| Cover | Size | Panels, left to right |
| --- | --- | --- |
| CD insert | 240 × 120 mm (front only: 120 × 120 mm) | back of the booklet, front |
| CD tray card | 151 × 118 mm | spine 6.5, back 138, spine 6.5 |
| Cassette J-card, 3 panels | 91.2 × 101.6 mm | back flap 15, spine 12.7, front 63.5 |
| Cassette J-card, 4 panels | 153.2 × 101.6 mm | + inside panel 62 with the tracklist |
| Cassette J-card, 5 panels | 168.2 × 101.6 mm | + extra back flap 15 |
| CD label (HERMA 5115) | Ø 116 mm, hole Ø 18.5 mm | one disc; labels sit at x = 105 mm, y = 74.5 mm and 222.5 mm on the A4 sheet |

Cases vary by a millimetre or two. To fit yours, open the cover in the Layout tab, expand **Case size** and enter your measurements:

- **CD insert.** Width per panel and height. Measure the inside of the front lid between the tabs that hold the booklet, then take off about 0.5 mm so it slides in.
- **CD tray card.** Take the tray out. Back is the flat bottom between the two side walls, spine is the depth of a side wall, height is the inside height of the case bottom.
- **J-card.** Front, spine, back flap, inside panel and height.

**Use for new projects** stores the sizes of that cover in the settings. **Standard size** puts the table values back. The fold lines, text fitting and print layout follow the new sizes.

If every cover comes out about 4 % small, the size is not the problem. Something scaled the page while printing. Print the ruler page first (see Printing).

## Install and run

You need Node.js 20 or newer and npm.

```sh
npm install
npm start
```

`npm install` also downloads the Electron runtime through the `postinstall` script.

## Install a release

Download a package from the [releases page](https://github.com/simonhoellein/cover-generator/releases):

| System | File | Install |
| --- | --- | --- |
| Arch, CachyOS, Manjaro | `cover-generator-<version>-x64.pacman` | `sudo pacman -U cover-generator-<version>-x64.pacman` |
| Debian, Ubuntu | `cover-generator-<version>-amd64.deb` | `sudo apt install ./cover-generator-<version>-amd64.deb` |
| Fedora, openSUSE | `cover-generator-<version>-x86_64.rpm` | `sudo dnf install ./cover-generator-<version>-x86_64.rpm` |
| Any distribution | `cover-generator-<version>-x86_64.AppImage` | `chmod +x` the file and run it |

The packages install the app to `/opt/Cover Generator`, add the `cover-generator` command and a menu entry. Remove it with `sudo pacman -R cover-generator`, `sudo apt remove cover-generator` or `sudo dnf remove cover-generator`. `SHA256SUMS.txt` on the release page lets you check a download with `sha256sum -c --ignore-missing SHA256SUMS.txt`.

## Build Linux packages

```sh
npm run dist           # AppImage, pacman, deb and rpm
npm run dist:pacman    # only the pacman package
npm run dist:appimage  # only the AppImage
```

The files end up in `dist/`. The pacman package needs `bsdtar` (package `libarchive`), the rpm needs `rpmbuild` (package `rpm-tools` on Arch, `rpm` on Debian). electron-builder downloads everything else.

## Build for macOS

On a Mac, install the dependencies with `npm ci`, then choose an architecture:

```sh
npx electron-builder --mac --arm64      # Apple Silicon
npx electron-builder --mac --x64        # Intel
npx electron-builder --mac --universal  # Apple Silicon and Intel in one app
```

The output goes into `dist/`. To build only the `.app` bundle without a DMG, add `--dir` to the command. You can copy the resulting app from the `dist/mac*` directory to Applications. The `.blockmap` files are for differential updates and are not needed to run the app.

For distribution to other Macs, sign and notarize the app with an Apple Developer account. macOS may block an unsigned or unnotarized app.

## Publish a release

`.github/workflows/release.yml` builds all packages on GitHub and publishes them. To release a new version:

```sh
npm version 0.2.0 -m "Release %s"   # sets the version in package.json, commits and tags v0.2.0
git push --follow-tags
```

The workflow checks that the tag matches the version in `package.json`, runs the tests, builds the AppImage, pacman, deb and rpm packages and creates a release with them, a checksum file and notes generated from merged pull requests. Follow it in the Actions tab or with `gh run watch`. Running the workflow by hand from the Actions tab builds the packages without a release; they show up as a download on the run's page.

The release notes template in [`.github/release.yml`](.github/release.yml) groups pull requests by their GitHub labels:

| PR label | Release notes section |
| --- | --- |
| `feature` or `enhancement` | New features and improvements |
| `fix` or `bug` | Bugs |
| `accessibility` | Accessibility |
| `documentation` | Documentation |
| No matching label | Other changes |

Label PRs before generating the release notes and use their titles as short descriptions of the changes. The existing workflow's `--generate-notes` option and GitHub's **Generate release notes** button both use this template.

## Discogs token

Discogs answers every API request with "401 Unauthorized" unless it carries a token, so the Discogs search needs one:

1. Log in at [discogs.com](https://www.discogs.com/settings/developers) and open **Settings → Developers**.
2. Click **Generate new token** and copy it.
3. In Cover Generator, open **Settings** (gear icon) and paste the token.

The token is stored in `~/.config/Cover Generator/settings.json`. When the system keyring (KWallet, GNOME Keyring) is available, Electron's `safeStorage` encrypts it. The editor window never receives the token; only the main process sends it to Discogs.

Apple Music and MusicBrainz need no account. Set the store country in Settings if an album is missing from the default store.

## Update check

Settings shows the installed version and whether a newer GitHub release exists, with a link to its release page. **Check for updates** asks again; otherwise the answer is cached for 30 minutes. Nothing is downloaded or installed automatically.

The repository is private, so GitHub hides its releases from anonymous requests. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) limited to `simonhoellein/cover-generator` with the read-only repository permission **Contents**, paste it into Settings and save. It is stored and encrypted like the Discogs token and only goes to `api.github.com`. Without a token, Settings says so instead of guessing; a token that GitHub rejects or that cannot see the repository gets its own message.

## Spotify

A pasted Spotify album link works without an account and imports the album title and the cover art (2000 × 2000 px when Spotify has it, otherwise 640 px). Searching Spotify and importing the artist, tracklist, ℗/© lines and barcode needs a Spotify developer app:

1. Open [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and create an app. Any redirect URI works; tick "Web API".
2. Copy the Client ID and the Client Secret into **Settings**.

Since February 2026 Spotify requires the owner of a developer app to have Spotify Premium, and a search returns at most 10 albums. Spotify no longer reports the record label, so the app reads it from the ℗ line. Both values are stored like the Discogs token.

## Workflow

1. **CD or tape.** Pick the format in the top bar. The cover tabs next to it change with it.
2. **Import.** Pick a source, search "Artist - Album" or paste a link such as `https://www.discogs.com/release/14250330` or `https://music.apple.com/de/album/kiox/6793981376`, then choose what to apply. You can also drop an image on the preview or paste one with Ctrl+V.
3. **Text and tracks.** Fix titles, durations and sides, or open **Edit as text…** to paste a tracklist. That editor accepts `1. Title (3:29)`, `A1 Title 3:29` or `Title<TAB>3:29`. A line `Side B` or `---` starts side B and `# Disc 2` adds a heading. CD projects hide the side buttons and warn when the tracks run past 80 minutes.
4. **Style.** Click a colour scheme, then adjust colours, fonts and text sizes.
5. **Images.** Load the album cover and a label logo. A transparent PNG/SVG logo can be drawn in the text colour.
6. **Layout.** The Layout tab shows the settings of the cover in the preview: its arrangement, spines, own image and case size. Click items in the preview to move, resize or turn them. **Put everything back** under "Moved items" undoes all moves on that cover.
7. **Print.** The Print tab shows the actual sheets. Choose the cover types and copies, add other saved projects, then export a PDF or print directly. A project only prints the covers of its own format.

## Printing

- Many printer drivers shrink a full page to fit their unprintable margins. CUPS does this by default (`print-scaling=auto`), and covers come out about 4 % small. Direct printing from the app avoids it: on Linux and macOS it sends the PDF with `lp -o print-scaling=none` and the paper size of the job. The **System print dialog** option and Windows use Chromium's print dialog instead, where you should check that the scale is 100 %.
- When you print an exported PDF from another program, choose **Actual size** or **100 %**. "Fit to page" scales the covers down and they no longer fit the case.
- To check the scale, open **Printer alignment and scale test** in the Print tab and click **Print ruler page** (or save it as a PDF and print that). The rulers and the 100 × 100 mm square must measure exactly. A very wide border printer can still clip the edges of a full-bleed cover, but nothing is scaled.
- A job that mixes covers and HERMA label sheets is printed in two steps: first the plain pages, then the app asks you to load the label sheets.
- For a half-used HERMA sheet, set **Start at label** to 2 and the first label goes to the bottom position.
- To check the alignment before using label stock, open **Printer alignment and scale test** in the Print tab and print the outlines on plain paper. Hold the print against a label sheet in front of a window. If it is off, enter the shift in mm and test again. The shift applies to direct printing only; exported PDFs stay exact.
- A two-panel CD insert is 240 mm wide (more with your own sizes), so it never fits next to a tray card on A4 or Letter. A front-only insert (Layout tab) and a tray card share one A4 sheet, and on A3 all covers fit on one sheet.
- 120 to 170 g/m² paper works well for inserts and J-cards. Tray cards fold more cleanly on 120 to 140 g/m².
- Cut along the crop marks. With bleed the background runs past the cut line, so a slightly off cut leaves no white edge.
- The dashed fold marks outside the cover show where to fold. Score the line with a blunt knife or an empty ballpoint pen before folding thick paper.

## Command-line export

The app can render saved projects to PDF without opening a window. Repeat `--export` to combine several projects in one PDF:

```sh
npm start -- --export a.cover.json --export b.cover.json --out covers.pdf --templates insert,tray,label --paper A4 --labels herma5115
```

`--templates` (insert, tray, jcard, label), `--paper` (A4, Letter, A3) and `--labels` (herma5115 or plain) are optional. Without `--templates` each project exports the ticked covers of its own format (CD or tape). The other options default to the export settings stored in the first project.

## Taskbar icon on Linux

Wayland taskbars find a window's icon through a `.desktop` file named after the app ID. The pacman, deb and rpm packages install it to `/usr/share/applications`. The AppImage and `npm start` have no installer, so on every start they install or refresh:

- `~/.local/share/applications/org.shoellein.CoverGenerator.desktop`
- `~/.local/share/icons/hicolor/<size>/apps/org.shoellein.CoverGenerator.png`

The entry starts the app the way it was last started (the AppImage, or `electron` with the source folder). If you edit the entry and remove its `X-Cover-Generator-Managed=true` line, the app leaves it alone. Set `COVER_GENERATOR_NO_DESKTOP_ENTRY=1` to switch the installation off; delete the files above to remove it.

## Offline use

Everything except the online search works without a network connection: editing, colour extraction, all bundled fonts, saving projects, printing and PDF export. Imported artwork is stored inside the project file, so a saved project opens offline too.

System fonts are not embedded in the project file. On a computer without the font, the covers fall back to Inter.

## Development

```sh
npm test
```

The tests use the Node.js test runner and cover the parts without a UI: tracklist parsing and side splitting, palette extraction and contrast, barcode encoding, sheet packing and HERMA slots, label geometry, CD and tape formats, custom cover sizes, URL recognition, project migration and the Discogs, Apple Music, Spotify and MusicBrainz mappers.

Project layout:

```
src/main/          Electron main process: window, IPC, settings, PDF export and printing
src/main/sources/  Discogs, Apple Music, Spotify and MusicBrainz clients and mappers
src/preload.cjs    Bridge between the editor window and the main process
src/renderer/      Editor UI, cover renderer (render.js) and the print page
src/shared/        Logic shared by both processes and the tests
test/              Unit tests
```

The preview and the PDF use the same renderer (`src/renderer/lib/render.js`) and stylesheet (`cover.css`). `src/renderer/lib/printDoc.js` lays out the sheets for the Print tab preview, the PDF and direct printing. Chromium renders them in a hidden window and either writes the PDF or sends them to the printer, so the output matches the preview.

## Credits

The bundled fonts come from [Fontsource](https://fontsource.org). Permanent Marker, Rock Salt and Special Elite are licensed under the Apache License 2.0, all others under the SIL Open Font License. The full list is in `src/shared/fonts.js`.

Record label logos are trademarks of their owners, so the app ships none. Load a logo file you are entitled to use in the Images tab, or use the label image from Discogs.

Album data comes from [Discogs](https://www.discogs.com), the [iTunes Search API](https://performance-partners.apple.com/search-api), the [Spotify Web API](https://developer.spotify.com/documentation/web-api) and [MusicBrainz](https://musicbrainz.org) / [Cover Art Archive](https://coverartarchive.org). Respect the rights of the artists and labels; the covers you make are for your personal copies.

## License

Cover Generator is released under the MIT License, see [LICENSE](LICENSE). The bundled fonts keep their own licenses (see Credits).
