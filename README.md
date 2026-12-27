<img src="brand/icon.png" width="120" alt="VORTX logo: a black V with two sharp eyes">

# VORTX

A music player for the MP3 files on your phone. Covers fill the screen and melt away in a progressive blur, and every page takes its colours from its picture. The tab bar, buttons, switches and sliders are liquid glass that bends what is behind it.

- Finds the songs on the phone by itself. The files stay on the phone.
- Finds sharp covers by song name, at MusicBrainz and the Cover Art Archive. Can be turned off.
- Playlists and albums with your own photo, title font, layout and colour.
- Lyrics from the song's file, or pasted in. Lines with times light up with the song.
- Plays with the screen off, with controls on the lock screen and on headphones.
- Albums, playlists, favourites, search, queue, shuffle, repeat, sleep timer.
- No ads, no account. The internet is only used for updates and covers. For a cover, only the names of the song, artist and album are sent.

## Install

Open [Releases](../../releases/latest) on your phone, download `vortx.apk` and open it. Needs Android 8 or newer. The glass bends in any up-to-date Android System WebView.

Updates: **⋯ → Settings, first line**, or tap the note on Home when a new version is there. This needs the repository to be public.

## Make a new version

1. Raise the number in `VERSION` and add its points to the top of `CHANGELOG.md`.
2. Push to `main`. GitHub builds and signs the APK and puts it in Releases.

The APK is signed with the secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD` of this repository. Do not delete them: Android only accepts updates signed with the same key.

## What is where

| Folder | What is in it |
|---|---|
| `web/glass.js` | The glass. Three small pictures bend a pill of any size, so nothing is drawn again while it moves. |
| `web/motion.js` | Springs, the soft glass drop, the switch and the slider. |
| `web/poster.js` | Covers that melt away: the progressive blur. |
| `web/icons.js` | All icons, drawn for VORTX. |
| `web/app.js` | The app: library, pages, dock, player, playlists, updates. |
| `web/tags.js` | Reads MP3 tags and lyrics. |
| `web/index.html` | Layout and styles. |
| `android/` | The Android shell: `Player` (Media3), `Library`, `Art`, `Finder` (covers online), `Updates`, `Main`. |
| `scripts/look.mjs` | Runs the real app on an Android emulator and takes pictures (Actions, **Look on Android**). |
| `brand/` | The logo. `node brand/draw.js` draws all icons from `logo.html`. |

To try it on a computer: `npx serve web`. The web version comes with twelve sample songs made for this project.

The typeface is Inter Display (SIL Open Font License, see `web/fonts/LICENSE-Inter.txt`). The title fonts are open fonts from Google Fonts, fetched by `scripts/fonts.sh` when the app is built.
