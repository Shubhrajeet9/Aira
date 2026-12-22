// ARIA as a public website (Vercel): the YouTube player must be visible, at
// least 200 x 200 px, uncovered and on screen, on a computer and on a phone.
//   VERCEL=1 ARIA_PORT=5199 python server.py
//   node hosted.e2e.cjs [origin]      (default http://aria.localhost:5199)
// SHOTS=<folder> saves screenshots. BROWSER=chrome|msedge.
const { chromium, devices } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://aria.localhost:5199";
async function run(name, options) {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const search = page.locator(".search input");
    await search.fill("Kesariya Arijit Singh");
    await search.press("Enter");
    await page.locator("main .row .track").first().click();
    await page.locator(".video-surface iframe").waitFor();
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]")?.value) > 1);
    await page.waitForTimeout(800);
    const visible = async (where) => {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${where}.png` });
      const r = await page.evaluate(() => {
        const f = document.querySelector(".video-surface iframe"), b = f.getBoundingClientRect();
        const points = [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]].map(([x, y]) => document.elementFromPoint(b.x + b.width * x, b.y + b.height * y));
        return { w: b.width, h: b.height, inside: b.x >= 0 && b.y >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, covered: points.filter((p) => p !== f).map((p) => p?.className || p?.tagName || "outside") };
      });
      assert.ok(r.w >= 200 && r.h >= 200 && r.inside && !r.covered.length, `${where}: ${JSON.stringify(r)}`);
      console.log(`ok   ${name}: YouTube player visible (${where}) ${Math.round(r.w)}x${Math.round(r.h)}`);
    };
    await visible("playing");
    await page.getByLabel(/expand cover/i).first().click({ timeout: 4000 }).then(() => page.waitForTimeout(900).then(() => visible("artwork")), () => console.log("     no expand button here"));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
const { defaultBrowserType, ...phone } = devices["Pixel 7"];
Promise.allSettled([run("desktop", { viewport: { width: 1440, height: 900 } }), run("laptop", { viewport: { width: 1280, height: 680 } }), run("phone", phone)]).then((all) => {
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.message));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
});
