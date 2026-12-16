# Installing and building

## AUR

On Arch, CachyOS, Manjaro and Arch Linux ARM, install [`inlay-bin`](https://aur.archlinux.org/packages/inlay-bin) with an AUR helper such as `yay` or `paru`:

```sh
yay -S inlay-bin
```

`yay -Syu` then updates Inlay along with the rest of the system. Without a helper, build it by hand:

```sh
git clone https://aur.archlinux.org/inlay-bin.git
cd inlay-bin
makepkg -si
```

For an update, run `git pull` and `makepkg -si` again. The package uses the pacman package of the GitHub release for x86_64 or aarch64 and replaces a manually installed `inlay` package. Remove it with `sudo pacman -R inlay-bin`.

## Linux packages

Download a package from the [releases page](https://github.com/simonhoellein/inlay/releases). Each release has packages for x86_64 and 64-bit ARM (arm64/aarch64):

| System | x86_64 | 64-bit ARM | Install |
| --- | --- | --- | --- |
| Arch, CachyOS, Manjaro | `inlay-<version>-x64.pacman` | `inlay-<version>-aarch64.pacman` | `sudo pacman -U <file>` |
| Debian, Ubuntu, Raspberry Pi OS (64-bit) | `inlay-<version>-amd64.deb` | `inlay-<version>-arm64.deb` | `sudo apt install ./<file>` |
| Fedora, openSUSE | `inlay-<version>-x86_64.rpm` | `inlay-<version>-aarch64.rpm` | `sudo dnf install ./<file>` |
| Any distribution | `inlay-<version>-x86_64.AppImage` | `inlay-<version>-arm64.AppImage` | `chmod +x` the file and run it |

There are no 32-bit packages, because Electron no longer ships 32-bit Linux builds.

The packages install the app to `/opt/Inlay` and add the `inlay` command and a menu entry. Remove it with `sudo pacman -R inlay`, `sudo apt remove inlay` or `sudo dnf remove inlay`.

`SHA256SUMS.txt` on the release page lets you check a download:

```sh
sha256sum -c --ignore-missing SHA256SUMS.txt
```

## Run from source

You need Node.js 20 or newer and npm.

```sh
npm install
npm start
```

`npm install` also downloads the Electron runtime through the `postinstall` script.

## Build Linux packages

```sh
npm run dist           # AppImage, pacman, deb and rpm
npm run dist:pacman    # only the pacman package
npm run dist:appimage  # only the AppImage
```

The files end up in `dist/`. The packages are for the architecture of the build machine. Add `-- --arm64` or `-- --x64` to build for the other one, e.g. `npm run dist:pacman -- --arm64`. The pacman package needs `bsdtar` (package `libarchive`), the rpm needs `rpmbuild` (package `rpm-tools` on Arch, `rpm` on Debian). electron-builder downloads everything else.

## Build for macOS

On a Mac, install the dependencies with `npm ci`, then choose an architecture:

```sh
npx electron-builder --mac --arm64      # Apple Silicon
npx electron-builder --mac --x64        # Intel
npx electron-builder --mac --universal  # Apple Silicon and Intel in one app
```

The output goes into `dist/`. To build only the `.app` bundle without a DMG, add `--dir` to the command. Copy the app from the `dist/mac*` directory to Applications. The `.blockmap` files are for differential updates and the app runs without them.

To run the app on other Macs, sign and notarize it with an Apple Developer account. macOS may block an unsigned or unnotarized app.

## Update check

Settings shows the installed version and whether a newer GitHub release exists, with a link to its release page. **Check for updates** asks again. Otherwise the app caches the answer for 30 minutes. It downloads and installs nothing. With the AUR package, update through your AUR helper instead of the release page.

Checks need no account. Without a token GitHub allows 60 requests per hour, and Settings says so if that runs out. A [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) with read-only access to public repositories raises the limit. Paste it into Settings and save. The app stores and encrypts it like the Discogs token and only sends it to `api.github.com`. If GitHub rejects a stored token, Settings shows a message for that.

## Taskbar icon on Linux

Wayland taskbars find a window's icon through a `.desktop` file named after the app ID. The pacman, deb and rpm packages install it to `/usr/share/applications`. The AppImage and `npm start` have no installer, so on every start they install or refresh:

- `~/.local/share/applications/org.shoellein.Inlay.desktop`
- `~/.local/share/icons/hicolor/<size>/apps/org.shoellein.Inlay.png`

The entry starts the app the way it was last started (the AppImage, or `electron` with the source folder). If you edit the entry and remove its `X-Inlay-Managed=true` line, the app leaves it alone. Set `INLAY_NO_DESKTOP_ENTRY=1` to switch the installation off, and delete the files above to remove it.
