# Releasing

Versions follow [semantic versioning](https://semver.org). A tag like `v0.3.0` starts the release workflow (`.github/workflows/release.yml`). It builds the Linux packages for x64 and arm64 and attaches them to a draft release, which you publish by hand. Publishing the release starts the AUR workflow (`.github/workflows/aur.yml`), which updates the AUR package `inlay-bin`.

## Label pull requests

GitHub generates the release notes from the pull requests merged since the last published release. [`.github/release.yml`](../.github/release.yml) sorts them into sections by label:

| Label | Section |
| --- | --- |
| `changelog:breaking-change` | 🚨 Breaking Changes |
| `changelog:security` | 🔒 Security |
| `enhancement` | 🌟 Enhancements |
| `bug` | 🐛 Bugs |
| `documentation` | 📚 Documentation |
| any other label, or none | 🧩 Other Changes |

Label each pull request before merging. Its title becomes the line in the notes, so write it as a short description of the change.

## Publish a version

1. Pull the latest `main` and check that its tests pass.
2. Set the version, commit and tag in one step:

   ```sh
   npm version 0.3.0 -m "Release %s"
   ```

3. Push the commit and the tag:

   ```sh
   git push --follow-tags
   ```

4. The workflow checks that the tag matches the version in `package.json` and runs the tests. It then builds the AppImage, pacman, deb and rpm packages for x64 on an x64 runner and for arm64 on an arm64 runner. It adds a `SHA256SUMS.txt` for all of them and creates a draft release named "Inlay 0.3.0". Follow it in the Actions tab or with `gh run watch`.
5. Open the draft on the [releases page](https://github.com/simonhoellein/inlay/releases), read the generated notes, edit them if needed and click **Publish release**.
6. The AUR workflow writes a `PKGBUILD` for the new version with `scripts/aur-pkgbuild.sh`, using the checksums from `SHA256SUMS.txt`. It builds the package as a test and pushes it to [`inlay-bin`](https://aur.archlinux.org/packages/inlay-bin). AUR helpers then offer the update.

The update check in the app only sees published releases, so a draft triggers no update notice.

## Set up the AUR package

The AUR workflow pushes with an SSH key. To set it up once:

1. Create an account on the [AUR](https://aur.archlinux.org/register).
2. Create a key for the workflow only:

   ```sh
   ssh-keygen -t ed25519 -N '' -C 'inlay release workflow' -f aur_inlay
   ```

3. Add the content of `aur_inlay.pub` to **SSH Public Key** in your [AUR account settings](https://aur.archlinux.org/account). The field takes one key per line, so keep any existing ones.
4. Add the private key `aur_inlay` as the repository secret `AUR_SSH_PRIVATE_KEY`, then delete both files:

   ```sh
   gh secret set AUR_SSH_PRIVATE_KEY < aur_inlay
   ```

5. Run the AUR workflow by hand (Actions tab, "AUR", "Run workflow") with the tag of the latest release. The first push creates the package on the AUR.

To check the generated package locally, write the `PKGBUILD` for a published release and build it:

```sh
gh release download v0.3.0 -p SHA256SUMS.txt -D /tmp/inlay-aur
scripts/aur-pkgbuild.sh 0.3.0 /tmp/inlay-aur/SHA256SUMS.txt > /tmp/inlay-aur/PKGBUILD
cd /tmp/inlay-aur && makepkg -si
```

## Special cases

- A tag with a hyphen, such as `v0.3.0-beta.1`, becomes a pre-release. The AUR workflow skips pre-releases, because pacman versions cannot contain a hyphen.
- To fix only the AUR packaging of a released version, change `scripts/aur-pkgbuild.sh` on `main`. Then run the AUR workflow by hand from `main` with the same tag and a higher `pkgrel`.
- If the build fails, fix it on `main`, then move the tag to the fixed commit and push it again:

  ```sh
  git tag -f -a v0.3.0 -m "Release 0.3.0"
  git push -f origin v0.3.0
  ```

  A run for an existing draft replaces its files and keeps the notes you edited.
- Running the workflow by hand from the Actions tab builds the packages without a release. They show up as a download on the run's page.
