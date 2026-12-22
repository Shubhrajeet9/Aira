// Phone icons from public/aria-mark.svg: red to every edge, because Android and
// iOS cut out their own shape and show black behind anything transparent.
// The bars stay inside Android's safe zone (the middle 80%).
const fs = require("node:fs");
const { chromium } = require("playwright");
const svg = fs.readFileSync("public/aria-mark.svg", "utf8");
const icons = [["aria-app-512.png", 512, 0.74], ["aria-app-192.png", 192, 0.74], ["aria-apple-180.png", 180, 0.84]];
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    for (const [name, size, scale] of icons) {
      const page = await browser.newPage({ viewport: { width: size, height: size } });
      const art = svg
        .replace('width="512" height="512"', `width="${size}" height="${size}"`)
        .replace(/<rect [^>]*\/>/, '<rect width="256" height="256" fill="url(#red)"/>')
        .replace('<path id="wave"', `<path id="wave" transform="translate(128 128) scale(${scale}) translate(-128 -128)"`);
      await page.setContent(`<style>body{margin:0}svg{display:block}</style>${art}`);
      await page.screenshot({ path: "public/" + name });
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
