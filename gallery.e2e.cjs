// Flags when a phone drops WebGL, and what the song bar opens.
// node gallery.e2e.cjs [origin]   BROWSER=chrome|msedge   ONLY=phone|desktop   SHOTS=<folder>
const { chromium, devices } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://localhost:5187";
const { defaultBrowserType, ...pixel } = devices["Pixel 7"];
const sizes = { phone: { ...pixel, deviceScaleFactor: 1 }, desktop: { viewport: { width: 1280, height: 800 } } };
const launch = () => chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist"] });
// The middle card: is a flag or the plain cover showing?
const middle = () => {
  if (!document.querySelector(".gallery .fabric")) return "loading";
  const mid = innerWidth / 2 + (document.querySelector(".gallery").getBoundingClientRect().x) / 2;
  const f = [...document.querySelectorAll(".gallery .fabric")].sort((a, b) => { const d = (e) => { const r = e.getBoundingClientRect(); return Math.abs(r.x + r.width / 2 - mid); }; return d(a) - d(b); })[0];
  const c = f.querySelector("canvas"), i = f.querySelector("img");
  if (c.style.opacity === "1") return i.style.visibility === "hidden" && c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data[3] ? "flag" : "EMPTY";
  return i.style.visibility === "visible" && i.naturalWidth ? "cover" : "EMPTY";
};
async function flags(name) {
  const browser = await launch();
  try {
    const page = await (await browser.newContext(sizes[name])).newPage();
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        const c = get.call(this, type, ...rest);
        if (/webgl/.test(type) && c) window.gl = c;
        return c;
      };
    });
    await page.goto(origin);
    await page.locator(".stage img").first().waitFor();
    await page.getByRole("button", { name: "Cards & Flags" }).click();
    await page.getByRole("button", { name: "Flags", exact: true }).click();
    const shows = (what) => page.waitForFunction(`(${middle})() === "${what}"`, null, { polling: 100 });
    await shows("flag");
    const lose = () => page.evaluate(() => { window.lost = window.gl; window.ext = gl.getExtension("WEBGL_lose_context"); ext.loseContext(); });
    await lose();
    await shows("cover");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-graphics-lost.png` });
    await page.evaluate(() => ext.restoreContext());
    await shows("flag");
    console.log(`ok   ${name}: cover shows when graphics drop, flag returns when restored`);
    await lose();
    await shows("cover");
    await shows("flag"); // never restored: ARIA starts new graphics itself
    assert.ok(await page.evaluate(() => window.gl !== window.lost), "new graphics context");
    await page.locator(".galleryNav button").last().click();
    await page.waitForTimeout(700);
    await shows("flag");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-flag.png` });
    console.log(`ok   ${name}: flag restarts by itself, and works for the next song`);
  } finally {
    await browser.close();
  }
}
async function bar(name) {
  const browser = await launch();
  try {
    const page = await (await browser.newContext(sizes[name])).newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin);
    await page.locator(".search input").fill("Kesariya Arijit Singh");
    await page.locator(".search input").press("Enter");
    await page.locator("main .row .track").first().click();
    await page.locator(".queue-body .row").nth(5).waitFor();
    if (name === "phone") {
      // Phones: one page with the artwork, controls and the mix that follows.
      const song = page.locator(".phone-song"), kinds = page.locator(".mix-choices");
      await page.getByLabel("Close song").click();
      await song.waitFor({ state: "detached" });
      await page.locator("footer .track").first().click();
      await song.locator(".controls").waitFor();
      const before = await page.locator(".queue-item .track").allInnerTexts();
      await kinds.getByRole("button", { name: "Popular", exact: true }).click();
      await page.waitForFunction((was) => { const now = [...document.querySelectorAll(".queue-item .track")].map((x) => x.innerText); return now.length > 4 && now.join() !== was; }, before.join());
      assert.equal(await kinds.locator("[aria-pressed=true]").innerText(), "Popular");
      await page.getByRole("button", { name: "Lyrics", exact: true }).click();
      await song.waitFor({ state: "detached" });
      await page.locator("footer .track").first().click();
      await song.waitFor();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-bar.png` });
      console.log(`ok   ${name}: the song page shows the song, its controls and the mix, and changes the mix`);
      assert.deepEqual(errors, []);
      return;
    }
    const songBar = page.locator("footer .track").first(), list = page.locator(".listening .queue-body .row").first();
    const opens = async (from) => {
      await songBar.click();
      await list.waitFor();
      await page.locator(".record-view").waitFor();
      assert.equal(await page.evaluate(() => !!document.fullscreenElement), false, from + ": not full screen");
      console.log(`ok   ${name}: song bar opens the song and up next (from ${from})`);
    };
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await list.waitFor({ state: "detached" });
    await opens("search");
    await page.locator("footer").getByRole("button", { name: "Lyrics", exact: true }).click();
    await list.waitFor({ state: "detached" });
    await opens("lyrics");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-bar.png` });
    await page.getByLabel("Expand cover").first().click();
    await page.waitForFunction(() => document.fullscreenElement);
    console.log(`ok   ${name}: the expand button still opens full screen`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
const names = Object.keys(sizes).filter((n) => !process.env.ONLY || process.env.ONLY === n);
Promise.allSettled(names.flatMap((n) => [flags(n), bar(n)])).then((all) => {
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.message.slice(0, 400)));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
});
