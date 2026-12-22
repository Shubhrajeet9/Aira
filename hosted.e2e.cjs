// ARIA on phones, tablets, laptops and desktops: the YouTube player is hidden
// by default. When switched on in Settings it must be at least 200 x 200 px,
// uncovered and on screen.
//   VERCEL=1 ARIA_PORT=5199 python server.py
//   node hosted.e2e.cjs [origin]      (default http://aria.localhost:5199)
// SHOTS=<folder> saves screenshots. BROWSER=chrome|msedge.
const { chromium, devices } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://aria.localhost:5199";
async function setHidden(page, on) {
  const menu = page.getByRole("button", { name: "Settings", exact: true }).first();
  if (!(await menu.isVisible()) || page.viewportSize().width < 760) await page.locator("header button").first().click();
  await menu.click();
  const toggle = page.getByRole("switch", { name: "Hide the YouTube player" });
  await toggle.scrollIntoViewIfNeeded();
  assert.equal(await toggle.isChecked(), !on, "setting before the change");
  await toggle.click();
  await page.reload({ waitUntil: "domcontentloaded" }); // must be remembered
}
async function run(name, options) {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await setHidden(page, false);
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
// Hidden without changing any setting, and back only while a song waits for a tap (phones can block sound).
async function hidden(name, options) {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const context = await browser.newContext(options), page = await context.newPage();
    page.setDefaultTimeout(25000);
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const play = async (p) => {
      await p.locator(".search input").fill("Kesariya Arijit Singh");
      await p.locator(".search input").press("Enter");
      await p.locator("main .row .track").first().click();
    };
    await play(page);
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]")?.value) > 1);
    assert.equal(await page.locator(".video-mini").count(), 0, "player hidden");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-hidden.png` });
    console.log(`ok   ${name}: plays with the player hidden by default`);

    // A stand-in player that starts only when tapped.
    for (const reports of [true, false]) {
      const p = await context.newPage();
      p.setDefaultTimeout(15000);
      await p.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: `
        window.YT = { Player: class { constructor(node, o) { this.s = -1; const b = document.createElement("button"); b.textContent = "TAP"; b.style.cssText = "width:100%;height:100%"; node.replaceWith(b);
          b.onclick = () => { this.s = 1; o.events.onStateChange({ data: 1 }); }; setTimeout(() => o.events.onReady({ target: this }), 50); this.o = o; }
          playVideo() { ${reports ? "this.o.events.onAutoplayBlocked()" : ""} } getPlayerState() { return this.s; } setVolume() {} seekTo() {} pauseVideo() {} destroy() {} getCurrentTime() { return 2; } getDuration() { return 60; } } };
        window.onYouTubeIframeAPIReady();` }));
      await p.goto(origin, { waitUntil: "domcontentloaded" });
      await play(p);
      await p.locator(".video-mini").waitFor();
      await p.getByRole("button", { name: "TAP" }).click();
      await p.locator(".video-mini").waitFor({ state: "detached" });
      console.log(`ok   ${name}: player appears for a tap, then hides (${reports ? "block reported" : "silent block"})`);
      await p.close();
    }
  } finally {
    await browser.close();
  }
}
const { defaultBrowserType, ...phone } = devices["Pixel 7"];
const sizes = { desktop: { viewport: { width: 1440, height: 900 } }, laptop: { viewport: { width: 1280, height: 680 } }, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true }, phone: { ...phone, deviceScaleFactor: 1 } };
const picked = Object.entries(sizes).filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n));
Promise.allSettled(picked.flatMap(([n, o]) => [run(n, o), hidden(n, o)])).then((all) => {
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.message));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
});
