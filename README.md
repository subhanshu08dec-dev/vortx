<img src="brand/icon.png" width="120" alt="VORTX logo: a black V with two sharp eyes">

# VORTX

A music player for the MP3 files on your phone. The tab bar, mini player and buttons are liquid glass that bends the covers scrolling behind it, and the whole app takes its colours from the song that is playing.

- Finds the songs on the phone by itself. Nothing is copied or uploaded.
- Plays with the screen off, with controls on the lock screen and on headphones.
- Albums, playlists, favourites, search, queue, shuffle, repeat, sleep timer.
- No ads, no account. The internet is only used to look for updates.

## Install

Open [Releases](../../releases/latest) on your phone, download `vortx.apk` and open it. Needs Android 8 or newer. The glass bends in any up-to-date Android System WebView.

Updates: **⋯ → Check for updates**, or tap the note on Home when a new version is there. This needs the repository to be public.

## Make a new version

1. Raise the number in `VERSION` and add its points to the top of `CHANGELOG.md`.
2. Push to `main`. GitHub builds and signs the APK and puts it in Releases.

The APK is signed with the secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD` of this repository. Do not delete them: Android only accepts updates signed with the same key.

## What is where

| Folder | What is in it |
|---|---|
| `web/glass.js` | The glass. Three small pictures bend a pill of any size, so nothing is drawn again while it moves. |
| `web/app.js` | The app: library, pages, dock, player, playlists, updates. |
| `web/tags.js` | Reads MP3 tags. Only the web version needs it. |
| `web/index.html` | Layout and styles. |
| `android/` | The Android shell: `Player` (Media3), `Library`, `Art`, `Updates`, `Main`. |
| `scripts/look.mjs` | Runs the real app on an Android emulator and takes pictures (Actions, **Look on Android**). |
| `brand/` | The logo. `node brand/draw.js` draws all icons from `logo.html`. |

To try it on a computer: `npx serve web`. The web version comes with twelve sample songs made for this project.

The typeface is Inter Display (SIL Open Font License, see `web/fonts/LICENSE-Inter.txt`).
