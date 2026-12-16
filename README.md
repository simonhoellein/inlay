<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-on-dark.svg">
    <img alt="Inlay" src="docs/brand/logo-on-light.svg" height="72">
  </picture>
</h1>

[![Latest release](https://img.shields.io/github/v/release/simonhoellein/inlay?sort=semver)](https://github.com/simonhoellein/inlay/releases/latest)
[![Release date](https://img.shields.io/github/release-date/simonhoellein/inlay)](https://github.com/simonhoellein/inlay/releases/latest)
[![Tests](https://github.com/simonhoellein/inlay/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/simonhoellein/inlay/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/github/license/simonhoellein/inlay)](LICENSE)

Inlay is a desktop app for printable CD inserts, CD tray cards, cassette J-cards and CD labels. Import an album from Discogs, Apple Music, Spotify or MusicBrainz, pick a colour scheme taken from the cover art, and print at real size or export a PDF with crop and fold marks.

Everything except the album search works offline.

![The Inlay editor with a CD insert, colour schemes taken from the cover art and the editing steps on the left](docs/screenshots/style.webp)

| Move, resize and turn any item on a cover | Print at real size with crop and fold marks |
| --- | --- |
| ![The Layout step with the tracklist of a tray card selected](docs/screenshots/layout.webp) | ![The Print step with the insert, the tray card and a CD label on their sheets](docs/screenshots/print.webp) |

The album and its artwork in the screenshots are made up.

## Features

- CD projects print the insert, the tray card and a round disc label. Tape projects print the J-card.
- The album import brings in the cover art, tracklist, label, catalog number, barcode and Discogs credits.
- Colour schemes come from the cover art and keep text at a WCAG contrast of at least 4.5:1.
- 48 open-licensed fonts are bundled. You can add your system fonts or load a font file.
- You can drag, resize and rotate every item on a cover. Tracklists, credits and spines shrink until they fit.
- PDFs come on A4, US Letter or A3 with crop marks, fold marks and bleed. Direct printing on Linux and macOS prints at 100 % scale.
- Covers from several projects share a sheet, so two CD labels from different albums fill one HERMA 5115 sheet.

The [usage guide](docs/usage.md) describes each feature in detail.

## Install

On Arch, CachyOS and Manjaro, install the [`inlay-bin`](https://aur.archlinux.org/packages/inlay-bin) package from the AUR with an AUR helper. Your system update then also updates Inlay:

```sh
yay -S inlay-bin
```

On other systems, download the package for your distribution from the [releases page](https://github.com/simonhoellein/inlay/releases). Each release has packages for x86_64 (`x64`, `amd64`, `x86_64`) and 64-bit ARM (`arm64`, `aarch64`):

| System | Install |
| --- | --- |
| Debian, Ubuntu, Raspberry Pi OS (64-bit) | `sudo apt install ./inlay-<version>-<arch>.deb` |
| Fedora, openSUSE | `sudo dnf install ./inlay-<version>-<arch>.rpm` |
| Arch without the AUR | `sudo pacman -U inlay-<version>-<arch>.pacman` |
| Any distribution | `chmod +x inlay-<version>-<arch>.AppImage`, then run the file |

There is no prebuilt macOS package. To run Inlay from source you need Node.js 20 or newer:

```sh
npm install
npm start
```

[Installing and building](docs/install.md) covers macOS builds and the Linux packages.

## Quick start

1. Choose CD or tape above the preview.
2. In the Import tab, search for "Artist - Album" or paste a Discogs, Apple Music, Spotify or MusicBrainz link.
3. In the Style tab, click a colour scheme.
4. Drag items in the preview to move them. The Layout tab sets the arrangement and the case size.
5. In the Print tab, choose the covers and copies, then print or export a PDF.

The Discogs search needs a free API token and the Spotify search needs a developer app. [Album sources](docs/sources.md) explains how to get both.

## Documentation

- [Usage guide](docs/usage.md): the editing workflow and every feature
- [Cover sizes](docs/sizes.md): standard sizes and how to measure your own cases
- [Printing](docs/printing.md): real-size printing, label sheets, paper and command-line export
- [Album sources](docs/sources.md): Discogs and Spotify setup
- [Installing and building](docs/install.md): packages, Linux and macOS builds, update check and the Linux taskbar icon
- [Development](docs/development.md): tests and code layout
- [Releasing](docs/releasing.md): how a new version gets published
- [Visual guidelines](docs/visual-guidelines.md): logo, app icon, colours and type

## Credits

The bundled fonts come from [Fontsource](https://fontsource.org). Permanent Marker, Rock Salt and Special Elite use the Apache License 2.0, all others the SIL Open Font License. `src/shared/fonts.js` lists them all.

Record label logos are trademarks of their owners, so the app ships none. Load a logo file you are entitled to use in the Images tab, or use the label image from Discogs.

Album data comes from [Discogs](https://www.discogs.com), the [iTunes Search API](https://performance-partners.apple.com/search-api), the [Spotify Web API](https://developer.spotify.com/documentation/web-api) and [MusicBrainz](https://musicbrainz.org) with the [Cover Art Archive](https://coverartarchive.org). Respect the rights of artists and labels and make covers for your own copies only.

## License

Inlay is released under the [MIT License](LICENSE). The bundled fonts keep their own licenses.
