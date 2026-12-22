// YouTube Music catalog end to end: home, search, playback in the official
// YouTube player, YouTube Music's own "Up next", and autoplay at the end.
// The YouTube player plays off-screen; ARIA's own screen stays in front.
// Needs internet and an ARIA server: node youtube-catalog.e2e.cjs [origin]
// BROWSER=chrome|msedge (default msedge).
const { chromium } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://localhost:5187";
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin, { waitUntil: "domcontentloaded" });

    // Home: YouTube Music shelves.
    await page.getByRole("button", { name: "Trending" }).first().click().catch(() => {});
    await page.waitForFunction(() => /YouTube Music's home shelves/.test(document.body.innerText));
    const text = await page.locator("main").innerText();
    assert.ok(/Song mixes|biggest hits|Top 100|Trending/i.test(text), "home shelves");
    console.log("ok   home shows YouTube Music shelves");

    // Search and play.
    const search = page.locator(".search input");
    await search.fill("Kesariya Arijit Singh");
    await search.press("Enter");
    const tabs = await page.locator(".result-filters button").allInnerTexts();
    assert.ok(!tabs.includes("YouTube Music"), "no separate YouTube tab");
    const row = page.locator("main .row .track").first();
    await row.waitFor();
    const first = await row.innerText();
    assert.match(first, /Kesariya/i);
    await row.click();
    await page.locator(".video-surface iframe").waitFor();
    const playing = () => page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]")?.value) > 1 && document.querySelector("footer [title=Pause]"));
    await playing();
    assert.equal((await page.locator("footer .quality code").innerText()).trim(), "YouTube Music");
    const box = await page.locator(".video-surface iframe").boundingBox();
    assert.ok(box.x + box.width < 0, "the YouTube player is out of sight");
    assert.equal(await page.locator(".video-open").count(), 0, "ARIA's own view stays in front");
    console.log("ok   search result plays with the YouTube player hidden:", first.split("\n")[0]);

    await page.locator("footer [title=Pause]").click();
    await page.locator("footer [title=Play]").waitFor();
    const paused = await page.locator("[aria-label=Seek]").inputValue();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("[aria-label=Seek]").inputValue(), paused, "stays paused");
    await page.locator("footer [title=Play]").click();
    await playing();
    console.log("ok   pause and resume from ARIA's controls");

    // Up next from YouTube Music's radio.
    await page.waitForFunction(() => document.querySelectorAll(".queue-body .row").length >= 10);
    const upNext = await page.locator(".queue-body .row .track").evaluateAll((r) => r.slice(0, 4).map((x) => x.innerText.split("\n")[0]));
    console.log("ok   up next from YouTube Music:", upNext.join(" | "));

    // Autoplay: jump near the end and wait for the next song.
    const title = () => page.locator("footer .track").first().innerText();
    const before = await title();
    await page.getByLabel("Seek", { exact: true }).focus();
    await page.keyboard.press("End");
    await page.waitForFunction((b) => document.querySelector("footer .track")?.innerText !== b, before, { timeout: 40000 });
    await playing();
    console.log("ok   autoplay continued with:", (await title()).split("\n")[0]);
    assert.deepEqual(errors, []);
    console.log("all passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
