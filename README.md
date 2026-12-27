<img src="brand/icon.png" width="120" alt="VORTX logo: a black V with two sharp eyes">

# VORTX

A music player for the MP3 files on your phone. Covers fill the screen and melt away in a progressive blur, and every page takes its colours from its picture. The tab bar, buttons, switches and sliders are liquid glass that bends what is behind it.

- Finds the songs on the phone by itself. The files stay on the phone.
- Finds sharp covers by song name: Deezer, MusicBrainz with the Cover Art Archive, TheAudioDB. Can be turned off. For personal use only. A picture shared to VORTX from another app becomes a cover too.
- Covers that are not found by name can be picked by hand with [COV](https://covers.musichoarders.xyz), which looks in many music shops at once. It is only opened by you, and only the cover you tap is taken. Songs without any cover get one drawn from their name.
- Playlists and albums with your own photo, title font, layout and colour.
- Lyrics from the song's file, from LRCLIB, or pasted in. They fill word by word with the song.
- A living cover: the app finds the beat in the song itself, and the light in the cover rises softly with it.
- Online music from open services you connect yourself. A source is a small data file, never a program: see [sources](sources/README.md).
- Radio: endless mixes from your own songs.
- Plays with the screen off, with controls on the lock screen and on headphones.
- Albums, playlists, favourites, search, queue, shuffle, repeat, sleep timer.
- No ads, no account. The internet is only used for updates, covers, the sources you connect and lyrics. For those, only the names and the length of the song are sent.

## Install

Open the branch [updates](../../tree/updates) on your phone, download the APK and open it. Needs Android 8 or newer. The glass bends in any up-to-date Android System WebView.

Updates: the app looks for a new version each time it opens and offers it. You can also look yourself: tap your photo, then the version line. This needs the repository to be public.

## Make a new version

1. Raise the number in `VERSION` and add its points to the top of `CHANGELOG.md`.
2. Build and sign the APK, put it in the branch `updates` as `vortx-<number>.apk`, and change `latest.json` there: `code` (1.2.3 is 10203), `version`, `notes`, `file`, `sha256`.

If the secrets `KEYSTORE_BASE64` and `KEYSTORE_PASSWORD` are set, GitHub also builds a signed APK for every push to `main` and puts it in Releases. Android only accepts updates signed with the same key, so keep it safe and never put it in this repository.

## What is where

| Folder | What is in it |
|---|---|
| `web/glass.js` | The glass. One sheet bends what is behind the whole bar; a round lens follows the finger. |
| `web/switch.js` | The switch, worked out point by point. |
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
