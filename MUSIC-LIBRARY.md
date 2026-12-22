# ARIA music discovery

## Sources and limitations

- The installed unofficial ytmusicapi library provides public song metadata, India chart artists and radio candidates. No account, account history, private API keys or player code is used. This upstream can change or be temporarily unavailable.
- The iTunes Search API is a limited fallback for recording information. Catalog entries never become playback URLs. No Apple previews are used as songs.
- Online playback uses YouTube Music songs in the YouTube IFrame player (`ytcatalog.py`). Audius uploads are only streamed for songs saved from it, or when `ARIA_CATALOG=audius` is set. Imports remain local.
- Search terms and public online track details can be sent to the catalog services. Recent searches, history, ratings and exclusions stay in the browser. Local files are not uploaded by this integration.

## Listening

Play a search result, open Up next and enable Autoplay. The manual queue comes first. Generated recommendations change with the seed. They can run out if no suitable streams exist. The Discover dial on Radio adjusts familiarity. Use a track menu to start radio or suppress a song or artist. Reset hidden items from Radio. Mixes appear when enough listening history and playable candidates exist. Daily and weekly rows rotate existing candidates locally.

## Checks

Build with npm run build and run ARIA on localhost port 5187. The desktop launcher checks the Python source timestamp before startup.

- node radio.test.mjs checks normalization, ranking, repeat exclusion, region filtering and mixes.
- node station.test.cjs checks queue priority and autoplay using isolated browser fixtures.
- node catalog-live.test.cjs checks real provider search and HTML audio playback in a muted Edge session. It seeks near the end of a song and waits for a real ended event and advancing playback of the displayed next track. It checks that no secondary page or embedded player was created. Availability, response time and exact results depend on location and provider status.
