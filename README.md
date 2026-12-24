# ARIA

## What's new
- **Home on phones** (`PhoneHome.jsx`): short rows instead of the large cover, tiles and chart shortcuts: Quick picks, Made for you, Listen again, artists and new releases. The Walkman opens from the full-screen player.
- **Microphone in ARIA for Windows** (from 1.1.4, `desktop/voice.cjs`): a small Chrome or Edge window listens, because their speech services don't answer other programs. Test: `node voice/desktop-mic.test.cjs`.
- **Library tools**: Albums shows albums from your files and YouTube Music together. Every list can be searched, sorted and edited in bulk (**Select**), with Undo. Code: `library.mjs` (the rules), `LibraryTools.jsx`. Tests: `node library.test.mjs`, and `node library.e2e.cjs` with the server running.
- **It learns by itself**: radio, autoplay and the mixes on Home follow what each listener plays, finishes, skips and likes. YouTube Music's own radio for their favourite songs supplies the music and `taste.mjs` ranks it. Everything learned stays on their device; Settings can reset it. Tests: `node taste.test.mjs`.
- **Sign in with Google** (Settings, in a browser) brings in YouTube likes and playlists (`google.js`). It appears once `GOOGLE_CLIENT_ID` is set on the server: a Web application client from Google Cloud with the YouTube Data API v3 on and ARIA's address as a JavaScript origin. No client secret is needed.
- **Playback** (Settings; all off at first): even loudness, crossfade and the choice of speakers for Local Files. YouTube's player accepts only a volume, so its songs fade out and in without overlapping. Code: `playback.js`.
- **Backup and other devices**: save or restore the library as a file (Settings), send the queue to another device (**Send** in Up next), and share a playlist as a link or QR code. Links carry only YouTube Music song ids and the playlist's name. There are no accounts, so nothing syncs by itself.
- **Music folders** (Local Files; Chrome, Edge and ARIA for Windows from 1.1.3): ARIA follows a folder as songs are added or deleted. It also finds duplicates and corrects song details, in ARIA only: your files are never changed. Code: `folders.js`.
- **Accessibility**: keyboard shortcuts (press **?**), more contrast and less motion.
- **ARIA for Windows** (`desktop/`): ARIA as its own program. Close ARIA and the Walkman stays on the desktop, playing, with no title bar. ARIA's own window has none either: its menu is the title bar, beside Windows' buttons. Move it by its case, resize it by the bottom-right corner, click the cover to open ARIA, and × to stop. It shows the live site, so it updates with it, and it looks for newer versions of the program itself (`desktop/update.cjs`; also in Settings); its library is separate from the browser's, and it has no voice search. Build: `cd desktop`, `npm install`, `npm run build`, then open `desktop/dist/ARIA-Setup.exe`. On Windows, the website's Settings offers it as a download; pushing a `windows-v…` tag builds and publishes a new one (`.github/workflows/windows.yml`). It installs for your Windows account only, never starts by itself, and uninstalls from Windows' Installed apps. To use another address, set `ARIA_URL`.
- The mini Walkman stretches to fill its window, whatever its shape.
- **Mini Walkman on the desktop** (Chrome and Edge on computers): press the small-window button in the song bar, or **Keep on desktop** above the Walkman. The Walkman opens in its own window that stays on top of other apps, with all its controls and lyrics. Then minimize ARIA. Click the cover to come back. The window belongs to ARIA, so closing ARIA closes it. Code: `MiniWalkman.jsx`. Test: `node mini.e2e.cjs`.
- **Next song while minimized**: on computers, the next song now starts by itself when ARIA is minimized or behind another tab. Every YouTube song plays in the same player, because Chrome won't start a new one off screen. Test: `node media.e2e.cjs`.
- **Walkman**: hold the previous or next arrow to run back or forward through the song (a tap still changes song). The lyrics key, between shuffle and repeat, shows the lyrics on its screen: they follow the song, and tapping a line goes there. Test: `node tactile.test.cjs`.
- **On phones**: the installed app fills the whole screen. ARIA keeps your place in the song after it closes, and the installed app carries on if music was playing. The notification and lock screen show ARIA's song, progress, previous, play and next. (For YouTube songs `engine.js` plays a silent sound alongside, or Chrome would show YouTube's own controls.) On phones YouTube's player stops whenever ARIA is off screen or the phone is locked (background play is part of YouTube Premium); ARIA keeps the place and continues when it is back on screen. Songs from Local Files keep playing. Test: `node media.e2e.cjs`.
- **New home screen**: one large recommendation (as cards or a flag), rows to browse, and tiles for your mixes, recent songs, artists, radio and library. The menu is Home, Trending, Radio and Library: at the top on laptops, a tab bar on phones and tablets. **Library** holds Liked Songs, Recently Played, Albums, Local Files and playlists. Code: `Home.jsx`, `home.css`, `shell.css`.
- **Full screen** shows the song, progress bar and controls under the cover or flag. On phones, tapping the song bar opens it, with buttons for Up next, Lyrics and Chords. Test: `node fullscreen.test.cjs`.
- **All online music comes from YouTube Music** (via `ytmusicapi` on the local server, no API key needed). Songs show their real titles, singers, albums and album art, and play in full through the official YouTube player.
- **Autoplay follows YouTube Music's own algorithm**: when a song ends, ARIA plays the next song from YouTube Music's radio for it (its "Up next"), shown in the queue. Songs play in a YouTube player kept off-screen, so ARIA's own screen stays in front (YouTube's embed terms ask for a visible player, so YouTube changes could break this).
- Code: `ytcatalog.py` (search, home, artists, albums, playlists, voice requests, up next). Songs saved earlier from Audius still play. To go back to the Audius catalog, set `ARIA_CATALOG=audius`. Test: `node youtube-catalog.e2e.cjs` with the server running.
- **Trending** page: YouTube Music's own home shelves and India charts (top music videos, top songs by language), refreshed every 30 minutes. Set the country with the `ARIA_COUNTRY` environment variable (default `IN`).
- **Install as an app**: open http://localhost:5187 in Chrome or Edge and click **Install ARIA** in Library or Settings (or the install icon in the address bar). The installed app needs ARIA's server: if it's off, the window says so and continues once ARIA is started. Code: `install.js`, `public/sw.js`. Test: `node install.e2e.cjs`.
- Next, Previous and Play no longer switch the screen to the full-artwork view. Only clicking a song in a list does that.
- **ARIA voice assistant** (rebuilt): say “Hey ARIA …” with hands-free on, or press Alt+A, then speak. Commands: play <song>, play <song> by <artist>, play songs by <artist>, pause, resume, next, previous, volume 40, turn it up/down, mute, what's playing, like this song, skip ahead 30 seconds, restart, shuffle, repeat this, play more like this, stop playing in 20 minutes, stop listening. Hindi, Punjabi, Hinglish and Punglish work too: “Kesariya chalao”, “agla gaana”, “ਆਵਾਜ਼ ਘੱਟ ਕਰੋ”. See **Voice assistant** below.

Double-click Start ARIA.cmd. Keep the server open while listening. Use the same browser and http://localhost:5187 to retain your library. Browser storage holds copies of imported files, playlists, settings and listening history. Clearing site data removes these copies. Keep your originals.

Click the center cover to try the synthesized instrumental collection. The artist names are fictional. Local Files imports browser-supported audio. Click a track menu to edit playlists. Ctrl+K focuses search. Songs and hands-free requests use Audius audio streams. The catalog includes community uploads. Select Artists to find an artist profile, then open it to play tracks. Streaming is audio-only. Saved entries without a playable URL look for a matching audio version.

## Guitar chords

Open **Chord diagrams** to see a standard-tuning grip from low E to high E. Frets count from the nut or the selected capo. With a timed chart, **Follow current chord** updates the shape as playback advances. Select a specific shape to pin it. Unsupported shapes are labelled unavailable.

**Strumming · Suggested** shows a lesson arrangement only when a matching source is present. The verse examples for [Perfect](https://www.fender.com/articles/songs/learn-perfect-ed-sheeran-guitar) and [Wonderwall](https://www.laurenbateman.com/wonderwall-chord-chart/) are practice guidance. The arrows do not follow recording timestamps. Imported charts do not inherit those suggestions.

To try an exact recording, search for **Gloria Laura Branigan** and play the album track from **Branigan**. Exit the artwork view with Escape. In Guitar chords, select **Play timed version**. This switches to the separate CASD recording (355Fk8drgZE) and keeps the capo selectable. Its A1 chart changes from A to E near 8 seconds with no capo. Availability depends on the streaming provider. The shorter catalog video and the album track have different IDs, so neither inherits those timestamps.

Open the guitar icon next to Lyrics. Choose **Play practice track** for a timed instrumental study from the score in `media.py`. Tap a bar to jump to it. The capo menu changes the shapes you play while the recording stays in its original key.

Timed charts take priority. When timing is unavailable, ARIA can show untimed patterns above matching lyric sections. The built-in guide for Ed Sheeran’s “Perfect” uses the simplified [National Guitar Academy arrangement](https://nationalguitaracademy.com/songs/perfect-chords/) with the [first-fret capo](https://www.justinguitar.com/songs/ed-sheeran-perfect-chords-tabs-guitar-lesson-st-395). Select fret 1 for its familiar open chord shapes. Section patterns do not predict the current chord or indicate exact changes.

Guitar mode automatically checks a local [ChoCo](https://github.com/smashub/choco) index using artist, title, version, duration and album when available. Only exact CASD recording IDs with matching metadata and duration can enable automatic timing. Untimed charts stay beside the lyrics. A dot sequence (…) marks unsupported symbols. The link to Ultimate Guitar opens a manual search only. No artist or song name goes there unless you select it.

See [data attribution and licenses](public/CHORDS.md), including the noncommercial share-alike terms for the separate CASD data. To regenerate both bundled JSON files, run `python build_chord_library.py path/to/v1.0.0.zip` using the ChoCo 1.0.0 release. Rebuild ARIA after changing data. No download is needed to play songs.

To add an untimed chart, import a UTF-8 `.cho` or `.chordpro` file in concert pitch with bracketed chords, for example `[Am]First [G]line`. ARIA shows the sequence above matching original lines. This supports simple chord and lyric lines only. Repeated lines with conflicting chords require a timed chart.

For timed playback, import a UTF-8 `.lab` or `.txt` file in concert pitch. Confirm the chart matches your recording. Each line gives the start time in seconds, the end time in seconds and a chord symbol. This example illustrates the file format.

```text
0 2.5 D
2.5 5.0 Bm7
5.0 7.5 G/B
7.5 10 N
```

Use N for a rest. Unannotated gaps show a dash. ARIA checks timing and chord notation but cannot verify musical accuracy. Charts and capo preferences stay in the current browser profile. Remove a chart with the trash icon.

## Voice and search details
- The search microphone works like YouTube's: say a song, artist or album and it searches. Say a playback command instead (“pause”, “next”, “volume kam karo”, “अगला गाना बजाओ”, “play Kesariya”) and it runs it. A bare name is always searched. It listens in English (India) and Hindi at the same time by default, or in your chosen language plus English (Settings → Voice & language).
- ARIA prefers the original recording over slowed, reverb, lofi, remix or cover versions unless you ask for one, and skips long compilation videos.
- Search shows a top result plus songs, albums, artists and playlists, like YouTube Music.
- Home and Flags show the playing song first, followed by its radio (recommended) songs. Flags load cover art through the local server (/api/img) so WebGL can draw it.

## Lyrics
Click the microphone-with-lyrics button in the player bar (or say “Hey ARIA, show lyrics”) for running lyrics. The current line is highlighted and stays centred; click any line to jump there. Lyrics come from YouTube Music (time-synced, matched to the exact track) or LRCLIB, whichever has synced lyrics. Scroll freely and it resumes following the song after a few seconds.

## Use on your phone
1. Double-click **Allow phone access.cmd** once and click Yes when Windows asks. It marks your home Wi-Fi as Private and allows ARIA's ports (5187, 5188) on Private networks only.
2. Start ARIA with Start ARIA.cmd. The window shows the phone address, for example http://192.168.1.7:5187/. Settings → “Use on your phone” shows it too.
3. On your phone (same Wi-Fi), open that address in Chrome or Safari. Add it to your home screen for an app-like icon.

Notes: the phone keeps its own likes and playlists. “Hey ARIA” voice works on the PC only, because phone browsers allow the microphone only on https sites. Phone browsers may pause music when the screen locks. To keep ARIA private to this PC, set ARIA_HOST=127.0.0.1 before starting.

## YouTube player
The YouTube player is hidden by default on every device. Turn off **Settings → Hide the YouTube player** to show it as a small card. It also appears while a song needs a tap to start, which phones can require. Hiding it goes against YouTube's embed terms, so YouTube changes could break playback.

## Host on Vercel
Import this repository at https://vercel.com/new and select **Deploy**. `vercel.json` has the settings: Vercel builds the page, runs `server.py` as a function in Mumbai, and serves the files from its CDN. Then install it from the site: **Install ARIA** in Chrome or Edge on Windows, **Install app** in Chrome on Android, or Share → **Add to Home Screen** on iPhone.

Differences from running it on your PC:
- There is no offline Whisper backup; voice uses the browser's own recognition.
- Likes, playlists and imported files stay in each browser.
- YouTube Music can limit or block requests from cloud servers. If search comes back empty online but works on your PC, that is the likely cause.

Test hosted mode locally with `$env:VERCEL='1'; $env:ARIA_PORT='5199'; python server.py`, then `node hosted.e2e.cjs`.

## Build
Python 3.12 and Node 26 were used here. To restore dependencies and rebuild run

    python -m pip install --target .deps -r requirements.txt
    npm.cmd ci
    npm.cmd run build
    npm.cmd start

Run node smoke.cjs with the production server active and Edge installed. The optional media.py generator needs Pillow and NumPy and rewrites the sample collection.

This is an early local player. The discovery dial influences station generation using simple local scoring. Home mixes are curated examples. Quality labels describe source files. No bit-perfect output, subscription playback or gapless guarantee yet.

## UI
Signature uses the supplied components/ui/cover-deck.tsx. This shared component directory keeps reusable UI separate from playback state. Vite compiles TypeScript and Tailwind utility classes. Run npx tsc --noEmit to check the carousel. Global styles live in style.css. For optional shadcn scaffolding, configure the @ path alias to the project root in Vite and tsconfig, then run npx shadcn@latest init and select components/ui. Preserve the current global styles when merging generated CSS.

Walkman uses the tactile stereo player with a waveform, lyrics on its screen, raised transport buttons (hold an arrow to rewind or go forward) and a rotary volume control.

## Listening
Use http://localhost:5187 for streaming. To bring forward data from the previous address, open http://127.0.0.1:5187 in the original browser and select Copy library and open. The copy runs between two local browser windows. It leaves the originals intact.

Select Albums → Album Flags to display hanging artwork. The view also works on search results. The preference stays in this browser.

The Edge checks are node audio-next.test.cjs for real autoplay, node migration.test.cjs for library copying and node smoke.cjs for local playback. Run them with the production server active. Live checks require internet and available recordings.

## Aria update
The covers button on Home opens the full row of covers, as Cards or Flags. Click a side cover or use the arrows to browse. Click the center cover to play. The background follows the selected artwork. Queue and autoplay controls are available through the queue icon. In full screen, tap the cover or press Escape to return. Use node direct.test.cjs and node audio-next.test.cjs to check direct playback and queue handoff.


Flags use a WebGL fabric mesh with a 1080 × 1350 render surface for the main artwork. The cover fills the fabric by cropping its edges. Available detail depends on the uploaded artwork. The album grid uses a reduced resolution. Browsers without WebGL use a static fallback.

The blue ring shows what ARIA is doing: listening (it pulses with your voice), working on a request, or replying.

## Voice assistant

ARIA's voice assistant lives in `voice/`. It replaced the earlier “Hey Alexa” assistant (Alexa is Amazon's trademark).

**Using it**
- **Push to talk:** press **Alt+A**, then speak. Press it again or Esc to cancel. The microphone in the header is voice search, which also takes commands such as pause and next.
- **Hands-free:** turn on **Hands-free “Hey ARIA”** in Settings. Say “Hey ARIA”, “OK ARIA” or “Hi ARIA”, then the request. One breath works: “Hey ARIA, play Kesariya”.
- **Language:** Settings → Voice & language → Command language. Pick Hinglish or Punglish for Hindi or Punjabi mixed with English, or Hindi or Punjabi for mostly-regional speech.
- Music drops to the “Music while listening” level while ARIA listens and returns afterwards.

**How it works and what leaves your computer**
1. **Wake word, on this PC.** The small Vosk English model (`public/english.tar.gz`) runs in the browser with a grammar limited to the wake phrases. Until it hears one, no audio leaves the computer. A bare “aria” (in a lyric, say) is ignored.
2. **Recognition.** In Chrome and Edge the request goes to the browser's online speech service (Google in Chrome, Microsoft in Edge). It is free and handles Indian English, Hindi and Punjabi well. Two recognizers run at once on the same microphone, English (India) plus Hindi or your chosen language, and ARIA keeps the result that makes the most sense. It answers as soon as Google marks the speech finished, about a second after you stop talking.
3. **Whisper backup, on this PC.** The same audio is recorded while the browser listens. If the browser service fails, is offline, or hears nothing usable, the recording is transcribed by Whisper on the ARIA server (`transcribe.py`). Other browsers use Whisper directly. The model loads in the background when the server starts.
4. **Understanding.** `intents.mjs` and `speech.mjs` turn the text into a command, including Hindi and Punjabi script. `voice/understand.mjs` picks the best of the recognizer's alternatives.
5. **Replies** are spoken with the server's neural voice, or the browser's own voice if that fails.

**Code map**

| File | Role |
|---|---|
| `voice/config.mjs` | Settings, languages, validation and migration of old settings |
| `voice/session.mjs` | State machine: off, starting, standby, listening, thinking, speaking |
| `voice/understand.mjs` | Chooses and parses the best transcript |
| `voice/mic.js` | Shared 16 kHz microphone with filtering and a 2-second history |
| `voice/wake.js` | On-device wake word |
| `voice/recognize.js` | Browser recognizer with Whisper backup; voice activity detection |
| `voice/speak.js` | Spoken replies and chimes |
| `voice/useVoiceAssistant.js` | Connects everything to the app's command handler |
| `voice/VoiceAssistant.jsx`, `VoiceSettings.jsx`, `VoiceSearch.jsx` | UI |

To see what the wake detector hears, run `localStorage.ariaVoiceDebug = 1` in the browser console and reload.

**Tests**

```powershell
node --test voice/voice.test.mjs
node intents.test.mjs
node speech.test.mjs
node player-updates.test.mjs
```

With the server running, `node voice-assistant.e2e.cjs` (add `$env:BROWSER='chrome'` for Chrome) runs Edge with a fake microphone playing the sample WAV files. It covers push-to-talk, Alt+A, the offline Whisper backup, the wake word, no false wake on 20 seconds of music, voice search, and live tests with real Google recognition on the clips in `voice-fixtures/` (rebuild them with `python voice-fixtures/make.py`). Pass another address to test a second server, for example `node voice-assistant.e2e.cjs http://localhost:5199`.

For a fresh installation, run these before starting the server:

```powershell
python -m pip install --target .voice-deps faster-whisper==1.2.1
python setup_voice.py
npm.cmd run build
```

**Limits**
- Hands-free works on the PC only: phone browsers allow the microphone only on https sites.
- Browser recognition needs internet. The Whisper backup works offline but is slower (a few seconds per request) and weaker on Punjabi.
- Spoken replies use the `edge-tts` package, which relies on an unofficial Microsoft service that could stop working; the browser's voice is the fallback.
- Song matching is approximate. If ARIA picks the wrong recording, say the title and the artist.
