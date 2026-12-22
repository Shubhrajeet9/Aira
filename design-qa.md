# ARIA Classic Home

Classic is the only interface. Home combines a horizontal recommendation rail, Cards & Flags, Featured Artists, followed artists and recent playback. Settings retains local wallpaper selection. Removing a wallpaper restores album lighting.

## Browser checks

Run `node themes.test.cjs` against the local build on port 5187. Set ARIA_PREVIEW=1 to capture [desktop](classic1440.jpg), [compact desktop](classic1040.jpg) and [phone](classic390.jpg) previews. The test uses isolated Edge storage and deterministic audio and catalog fixtures. It checks Home navigation, playback, search from lyrics and guitar, artist following, gallery access, media keys and wallpaper persistence.

Run `node tactile.test.cjs` for Walkman transport, queue, volume, likes, seeking and mode switching. These tests do not measure live catalog coverage.
