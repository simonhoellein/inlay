# Visual guidelines

## Name

Write "Inlay" with a capital I in running text, window titles and package descriptions. The lowercase "inlay" belongs to the wordmark, the `inlay` command and the package names.

## Logo

The logo is the app icon followed by the lowercase wordmark.

| File | Use on |
| --- | --- |
| [`brand/logo-on-dark.svg`](brand/logo-on-dark.svg) | dark backgrounds (wordmark `#f3f3f6`) |
| [`brand/logo-on-light.svg`](brand/logo-on-light.svg) | light backgrounds (wordmark `#17171c`) |

The README picks the matching file through `<picture>` and `prefers-color-scheme`.

- The wordmark is Space Grotesk Bold, set lowercase with a letter spacing of -0.01 em. The SVG files contain it as outlines, so they look the same without the font installed. Do not retype it in another font.
- The gap between icon and wordmark is about a quarter of the icon height.
- Keep a clear space of half the icon height around the logo.
- Below 24 px height, use the icon or the mark on its own.
- Do not recolour, stretch, rotate or outline the logo, and do not add shadows or glows. On photos or busy artwork, place it on a solid panel.

## App icon

[`src/assets/icon.svg`](../src/assets/icon.svg) is the source. `src/assets/icon.png` is a 1024 × 1024 render with a transparent background. electron-builder takes it for the Linux packages and macOS, and the app resizes it for the Linux icon theme (`src/main/desktop.js`).

The icon is a CD sleeve with a holographic disc sliding out to the right. On the 1024 px grid it is built from these layers, bottom to top:

| Layer | Geometry | Colour |
| --- | --- | --- |
| Tile | 880 × 880 at (72, 72), corner radius 200 | linear gradient `#2d2d39` (top left) to `#121217` (bottom right) |
| Disc | centre (654, 512), radius 232 | radial gradient `#fafafc` to `#cfd0da` |
| Holographic overlay | same circle | diagonal gradient `#ff8fd0`, `#8fe3ff`, `#fff09a` at 30 to 35 % opacity |
| Grooves | radius 184 and 134, 4 px stroke | black at 7 % |
| Hub and hole | radius 74 and 32 | `#e4e5ec` and `#17171d` |
| Sleeve | 460 × 460 at (141, 282), corner radius 44 | linear gradient `#ffd463` to `#ff7f1f`, drop shadow 14/10 px offset, 18 px blur, black at 38 % |
| Title lines | 200 × 26 and 128 × 26 at x = 211, round ends | `#1a1206` at 82 % and 45 % |
| Sheen | whole tile | white at 10 % fading out by the middle |

The hole stays fully visible next to the sleeve. The 72 px transparent margin keeps the icon in line with others in the macOS Dock and Linux launchers.

## Mark

[`src/assets/mark.svg`](../src/assets/mark.svg) is a flat version for small sizes: the sleeve and disc without the tile, shadow, grooves and title lines. The disc is `#e9e9ee`, cut back 24 px from the sleeve edge, with a transparent hole.

- Use it below 32 px and inside the app UI. The top bar shows it at 18 px height next to the wordmark set in Space Grotesk.
- Use it on dark backgrounds only. On light backgrounds the disc disappears, so use the full icon there.

## Colours

### Brand

| Name | Value | Use |
| --- | --- | --- |
| Amber | `#ffb938` | accent colour, buttons, selection |
| Amber light | `#ffd463` | start of the sleeve gradient |
| Amber deep | `#ff7f1f` | end of the sleeve gradient |
| Ink | `#1a1206` | text and lines on amber |
| Disc | `#e9e9ee` | disc in the mark, main UI text |

### Interface

The app UI is dark only. Its tokens live at the top of `src/renderer/styles.css` in three layers: primitives hold the raw values (`--gray-900`, `--amber-400`), semantic tokens say what a value is for (`--ui-panel`, `--ui-accent`), and component tokens size single controls (`--control-h`, `--sidebar-w`). Rules use semantic and component tokens only, so a colour changes in one place.

| Token | Value | Use |
| --- | --- | --- |
| `--ui-canvas` | `#0e0e12` | preview area behind the covers |
| `--ui-bg` | `#131317` | window background, bar above the preview |
| `--ui-panel` | `#18181d` | top bar, step rail, side panel, dialogs |
| `--ui-panel-2` | `#1f1f25` | buttons, cards, list rows |
| `--ui-hover` | `#27272e` | hover and the selected segment |
| `--ui-input` | `#111115` | inputs and segmented controls |
| `--ui-border` | `#2e2e36` | borders of controls and cards |
| `--ui-border-subtle` | white at 6 % | dividers between areas and sections |
| `--ui-text` | `#ececf1` | text |
| `--ui-muted` | `#a1a1ae` | labels, hints and secondary text |
| `--ui-accent` | `#ffb938` | primary buttons, the active step, focus |
| `--ui-accent-soft` | amber at 14 % | background of active and highlighted items |
| `--ui-accent-text` | `#1a1206` | text on the accent |
| `--ui-danger` | `#ff7676` | errors and destructive actions |
| `--ui-success` | `#6fd08c` | saved state, success messages |
| `--ui-warning` | `#ffcf70` | fitting warnings under the preview |
| `--ui-radius` | `8px` | corner radius of controls; `-sm` 6, `-lg` 12 and `-xl` 16 px for chips, cards and dialogs |

All text pairs meet WCAG AA (4.5:1). Text on the panel is 15.0:1, muted text on a button 6.4:1, amber on the panel 10.3:1, danger on a button 6.3:1 and ink on amber 10.8:1. Check new pairs against the same limit.

## Interface layout

- The top bar holds the logo, the project name with its save state, the file actions as icon buttons and one primary **Print** button. Icon-only buttons need a `title` and an `aria-label`.
- The rail on the left lists the editing steps in workflow order, with Print after a divider. The side panel next to it shows one step at a time.
- Controls that change the preview sit next to it: the CD/Tape switch and the cover tabs above it, zoom and guides at the bottom right, and the item bar at the top while an item is selected.
- Amber marks the one main action of an area. Everything else uses neutral buttons, so the main action stays easy to find.
- Long panels group their settings into collapsible sections that remember whether they were open.

## Typography

| Role | Font |
| --- | --- |
| Wordmark | Space Grotesk Bold (700), lowercase |
| Interface | Inter, 13 px with 1.45 line height, weights 400, 500, 600 and 700 |
| Tracklist text editor | Space Mono, 12 px |

All three fonts ship with the app through Fontsource under the SIL Open Font License, so the interface looks the same offline and on every system.

## Updating the assets

1. Edit `src/assets/icon.svg`.
2. Run `npm run icon` to render `src/assets/icon.png`. The script uses Electron's Chromium. ImageMagick's built-in SVG renderer drops the gradients and the shadow.
3. Both logo files contain a copy of the icon in a nested `<svg>`, with ids prefixed `icon-`. Copy the change there too.
4. If the sleeve or disc shape changes, update `src/assets/mark.svg` to match.
