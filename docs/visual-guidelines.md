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

The app UI is dark only. Its tokens live at the top of `src/renderer/styles.css`:

| Token | Value | Use |
| --- | --- | --- |
| `--ui-bg` | `#141418` | window background |
| `--ui-panel` | `#1d1d23` | top bar, sidebar |
| `--ui-panel-2` | `#26262e` | inputs, raised controls |
| `--ui-border` | `#33333d` | borders and dividers |
| `--ui-text` | `#e9e9ee` | text |
| `--ui-muted` | `#9a9aa8` | hints and secondary text |
| `--ui-accent` | `#ffb938` | accent |
| `--ui-accent-text` | `#1a1206` | text on the accent |
| `--ui-danger` | `#ff6b6b` | errors and destructive actions |
| `--ui-radius` | `7px` | corner radius of controls |

All text pairs meet WCAG AA (4.5:1). Text on the window background is 15.2:1, muted text on a panel 6.0:1, amber on a panel 9.8:1 and ink on amber 10.8:1. Check new pairs against the same limit.

## Typography

| Role | Font |
| --- | --- |
| Wordmark | Space Grotesk Bold (700), lowercase |
| Interface | Inter, 13 px with 1.4 line height, weights 400 and 700 |
| Tracklist text editor | Space Mono, 12 px |

All three fonts ship with the app through Fontsource under the SIL Open Font License, so the interface looks the same offline and on every system.

## Updating the assets

1. Edit `src/assets/icon.svg`.
2. Run `npm run icon` to render `src/assets/icon.png`. The script uses Electron's Chromium. ImageMagick's built-in SVG renderer drops the gradients and the shadow.
3. Both logo files contain a copy of the icon in a nested `<svg>`, with ids prefixed `icon-`. Copy the change there too.
4. If the sleeve or disc shape changes, update `src/assets/mark.svg` to match.
