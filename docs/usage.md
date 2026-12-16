# Usage guide

## Workflow

The rail on the left lists the steps in order, and Ctrl+1 to Ctrl+7 open them. A new, empty project shows start buttons in the preview, and a few messages carry a button for the next step, such as **Choose colors** after an import.

1. **CD or tape.** Pick the format in the bar above the preview. The cover tabs next to it change with it.
2. **Import.** Pick a source, search "Artist - Album" or paste a link such as `https://www.discogs.com/release/1460518` or `https://music.apple.com/us/album/the-slip/1862007907`, then choose what to apply. You can also drop an image on the preview or paste one with Ctrl+V.
3. **Text and tracks.** Fix titles, durations and sides, or open **Edit as text…** to paste a tracklist. That editor accepts `1. Title (3:29)`, `A1 Title 3:29` or `Title<TAB>3:29`. A line `Side B` or `---` starts side B and `# Disc 2` adds a heading. CD projects hide the side buttons and warn when the tracks run past 80 minutes.
4. **Style.** Click a colour scheme, then adjust colours, fonts and text sizes.
5. **Images.** Load the album cover and a label logo. A transparent PNG/SVG logo can be drawn in the text colour.
6. **Layout.** The Layout tab shows the settings of the cover in the preview: its arrangement, spines, own image and case size. Click items in the preview to move, resize or turn them. **Put everything back** under "Moved items" undoes all moves on that cover.
7. **Print.** The Print tab shows the actual sheets. **Print** in the top bar opens it too. Choose the cover types and copies, add other saved projects, then use **Export PDF…** or **Print…** at the bottom of the panel. A project only prints the covers of its own format. See [Printing](printing.md).

## Features

### Projects and formats

The CD/Tape switch above the preview sets what a project is for. A CD project shows and prints the insert, the tray card and the disc label. A tape project shows and prints the J-card. Switching keeps the text, tracks and artwork, so you can turn a CD design into a tape one.

Projects are `.cover.json` files with the artwork and fonts embedded. The app autosaves the current state and restores it on the next start. The top bar shows the project name and whether it has unsaved edits. Undo and redo cover the whole project.

### Album import

Import an album from Discogs, Apple Music (iTunes), Spotify or MusicBrainz. Search with "Artist - Album" or paste a release URL. The import brings in cover art, the tracklist with durations and sides, the label, catalog number and barcode. Some sources need an account, see [Album sources](sources.md).

Release and track credits from Discogs become lines such as "Produced by …", "Mixed by …", "℗ 2008 Label". **Find production info on Discogs** only fills the credits, so you can take the tracklist and artwork from Apple Music and the credits from Discogs.

### Colours

The app pulls a palette out of the cover and offers up to six schemes. Each one keeps text at a WCAG contrast of at least 4.5:1. Every colour field also offers the palette as quick picks. The eyedropper button next to a colour field picks a colour from anywhere on the screen; on Wayland the desktop's own colour picker opens for this.

### Fonts

48 open-licensed fonts are bundled, grouped into sans serif, serif, display, handwriting and monospace. The font picker shows every font in its own face and has a search field. Hover over it and turn the mouse wheel to step through the fonts one at a time while the preview follows. You can also add your installed system fonts or load a TTF/OTF/WOFF file.

Titles and body text use separate fonts. For titles you can set weight, uppercase and letter spacing.

### Backgrounds and artwork

A background is a solid colour, a gradient, or the blurred cover art under a colour overlay.

Every cover uses the album cover unless you give it its own image, so the disc label can show a different picture than the insert. Each cover keeps its own fit (fill the area or show the whole image), zoom, position, rotation and opacity. The artwork always keeps its proportions and the frame hides what lies outside it. Drag the image to choose which part shows. While it is selected, the hidden parts show faintly outside the frame. Lower the opacity to let the background colour show through the art.

### Moving items

Click a text block, the tracklist, the artwork, the barcode, a logo or a spine in the preview, then drag it. The bar above the preview makes it bigger or smaller and turns it. Arrow keys move it by 0.5 mm, or 5 mm with Shift. The print and the PDF use the same positions.

### Layouts

- **Tray card back.** Classic, centered, split (tracklist left, credits right), cover art on the left, or the tracks as running text.
- **Tray card spines.** Five styles: classic, centered, artist and album at opposite ends, two lines, album only. Each can show the catalog number and label logo, and the two spines can read in opposite directions or both the same way.
- **J-card front.** Square art at the top or centered, or the art filling the whole front. A square cover is then wider than the front, so you can drag it to show its left, centre or right part.
- **CD labels.** Round labels sized for HERMA 5115 (Ø 116 mm, 18.5 mm hole) or other stock. The printable area is either "hub" (print right up to the hole) or "standard" (the Ø 41 mm clamping ring stays blank). The tracklist runs around the rim, sits right of the hole or flows below it.

Every cover starts at the standard size. [Cover sizes](sizes.md) explains how to enter the measurements of your own cases.

### Text fitting

Tracklists, credits and spines shrink until they fit. The credits shrink along with the tracklist, so a long tracklist does not get squeezed while the credits keep their size.

### Cassette sides

In tape projects the app splits tracks into side A and B, either from vinyl or tape positions (A1, B2) or by balancing the running time. It shows the side lengths and suggests a tape length (C46, C60, …).

### Barcode

A valid EAN-13 or UPC-A code is drawn on the tray card.

## Offline use

Everything except the online search works without a network connection: editing, colour extraction, all bundled fonts, saving projects, printing and PDF export. Imported artwork is stored inside the project file, so a saved project opens offline too.

System fonts are not embedded in the project file. On a computer without the font, the covers fall back to Inter.
