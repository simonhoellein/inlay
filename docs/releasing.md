# Releasing

Versions follow [semantic versioning](https://semver.org). A tag like `v0.3.0` starts the release workflow (`.github/workflows/release.yml`). It builds the Linux packages and attaches them to a draft release, which you publish by hand.

## Label pull requests

GitHub generates the release notes from the pull requests merged since the last published release. [`.github/release.yml`](../.github/release.yml) sorts them into sections by label:

| Label | Section |
| --- | --- |
| `changelog:breaking-change` | 🚨 Breaking Changes |
| `changelog:security` | 🔒 Security |
| `enhancement` | 🌟 Enhancements |
| `bug` | 🐛 Bugs |
| `documentation` | 📚 Documentation |

A pull request without one of these labels does not appear in the notes. Label each one before merging. Its title becomes the line in the notes, so write it as a short description of the change.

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

4. The workflow checks that the tag matches the version in `package.json` and runs the tests. It then builds the AppImage, pacman, deb and rpm packages plus a `SHA256SUMS.txt` and creates a draft release named "Inlay 0.3.0". Follow it in the Actions tab or with `gh run watch`.
5. Open the draft on the [releases page](https://github.com/simonhoellein/inlay/releases), read the generated notes, edit them if needed and click **Publish release**.

The update check in the app only sees published releases, so a draft triggers no update notice.

## Special cases

- A tag with a hyphen, such as `v0.3.0-beta.1`, becomes a pre-release.
- If the build fails, fix it on `main`, then move the tag to the fixed commit and push it again:

  ```sh
  git tag -f -a v0.3.0 -m "Release 0.3.0"
  git push -f origin v0.3.0
  ```

  A run for an existing draft replaces its files and keeps the notes you edited.
- Running the workflow by hand from the Actions tab builds the packages without a release. They show up as a download on the run's page.
