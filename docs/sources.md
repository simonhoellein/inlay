# Album sources

Apple Music and MusicBrainz need no account. Set the store country in Settings if an album is missing from the default Apple Music store.

## Discogs

Discogs answers every API request with "401 Unauthorized" unless it carries a token, so the Discogs search needs one:

1. Log in at [discogs.com](https://www.discogs.com/settings/developers) and open **Settings → Developers**.
2. Click **Generate new token** and copy it.
3. In Inlay, open **Settings** (the sliders icon in the top bar) and paste the token.

The app stores the token in `settings.json` in its user data folder (`~/.config/Inlay` on Linux). When the system keyring is available (KWallet, GNOME Keyring, macOS Keychain), Electron's `safeStorage` encrypts it. The editor window never receives the token. Only the main process sends it to Discogs.

## Spotify

A pasted Spotify album link works without an account and imports the album title and the cover art (2000 × 2000 px when Spotify has it, otherwise 640 px). Searching Spotify and importing the artist, tracklist, ℗/© lines and barcode needs a Spotify developer app:

1. Open [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and create an app. Any redirect URI works. Tick "Web API".
2. Copy the Client ID and the Client Secret into **Settings**.

Since February 2026 Spotify requires the owner of a developer app to have Spotify Premium, and a search returns at most 10 albums. Spotify no longer reports the record label, so the app reads it from the ℗ line. The app stores both values like the Discogs token.
