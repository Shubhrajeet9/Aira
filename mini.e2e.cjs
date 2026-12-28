// The mini Walkman that stays on top of the desktop.
// node mini.e2e.cjs [origin]   BROWSER=chrome|msedge
const { chromium } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://localhost:5187";
const songs = ["aaaaaaaaaa1", "aaaaaaaaaa2", "aaaaaaaaaa3"].map((video, i) => ({ id: "embed:" + video, audioId: "embed:" + video, video, embedded: true, related: true, radioMatch: true, src: "embed:" + video, title: ["Straight Up Gypsy", "Second Song", "ਤੀਜਾ ਗੀਤ With A Very Long Name (From \"Some Film\")"][i], artist: ["Karan Aujla, Mxrci", "Singer", "A Singer With A Long Name, And Another"][i], album: "", cover: `/${i + 1}.jpg`, duration: 200 }));

// A stand-in YouTube player. Like the real one it only makes sound off screen
// if it has played on screen before.
function fakes() {
  Object.defineProperty(document, "hidden", { get: () => !!window.away });
  window.YT = { Player: class {
    constructor(node, o) { window.yt = this; this.o = o; this.at = 0; this.s = -1; this.sound = true; window.heard = window.heard || []; node.replaceWith(document.createElement("i")); setTimeout(() => o.events.onReady({ target: this }), 60); }
    state(s) { if (this.s !== s) this.o.events.onStateChange({ data: (this.s = s) }); }
    mute() { this.sound = false; } unMute() { this.sound = true; }
    playVideo() { if (window.away && !this.began) return this.o.events.onAutoplayBlocked(); this.began = true; if (this.sound) window.heard.push(this.at); clearInterval(this.t); this.t = setInterval(() => (this.at += 0.1), 100); setTimeout(() => this.state(1), 40); }
    pauseVideo() { clearInterval(this.t); this.state(2); }
    loadVideoById({ startSeconds = 0 }) { clearInterval(this.t); this.state(-1); this.at = startSeconds; this.playVideo(); }
    destroy() { clearInterval(this.t); } seekTo(n) { this.at = n; } getCurrentTime() { return this.at; } getDuration() { return 200; } getPlayerState() { return this.s; } setVolume(v) { window.loud = v; }
  } };
}
async function open(browser, stored = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(fakes);
  await page.route("**/api/home", (r) => r.fulfill({ json: [{ title: "Music", tracks: songs }] }));
  await page.route("**/api/youtube/mix/**", (r) => r.fulfill({ json: { tracks: songs, mixes: [] } }));
  await page.route("**/api/youtube/radio/**", (r) => r.fulfill({ json: songs }));
  await page.route("**/api/lyrics?*", (r) => r.fulfill({ json: { synced: Array.from({ length: 60 }, (_, i) => ({ t: i * 3, text: "Line at " + i * 3 })) } }));
  await page.goto(origin);
  await page.evaluate((s) => Object.assign(localStorage, s), stored);
  await page.reload();
  await page.locator(".stage-play").waitFor();
  return { context, page, errors };
}
async function widget(context, page) {
  const [mini] = await Promise.all([context.waitForEvent("page"), page.locator('footer [title="Mini Walkman"]').click()]);
  mini.setDefaultTimeout(8000);
  await mini.locator(".hardware").waitFor();
  await page.evaluate(() => { window.away = true; });
  return mini;
}
const seen = (mini) => mini.evaluate(() => ({ song: document.querySelector(".screen-song strong").innerText, at: Number(document.querySelector("[aria-label=Seek]").value), playing: !!document.querySelector("[title=Pause]") }));
const key = (mini, name) => mini.getByRole("button", { name, exact: true });
const tests = {
  async "controls the music from the widget"(b) {
    const { context, page, errors } = await open(b);
    await page.locator(".stage-play").click();
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) > 0.5);
    const mini = await widget(context, page);
    await key(mini, "Pause").click(); await key(mini, "Play").click(); await key(mini, "Pause").waitFor();
    const first = await seen(mini);
    await key(mini, "Next").click();
    await mini.waitForFunction((s) => document.querySelector(".screen-song strong").innerText !== s, first.song);
    const song = (await seen(mini)).song, k = await key(mini, "Next").boundingBox();
    await mini.mouse.move(k.x + 9, k.y + 9); await mini.mouse.down(); await mini.waitForTimeout(1500); await mini.mouse.up(); await mini.waitForTimeout(200);
    let s = await seen(mini);
    assert.ok(s.song === song && s.at > 8 && s.playing, "hold: " + JSON.stringify(s));
    await key(mini, "Lyrics").click();
    await mini.locator(".screen-lyrics p", { hasText: /^Line at 30$/ }).click();
    await mini.waitForFunction(() => document.querySelector(".screen-lyrics .on")?.innerText === "Line at 33", null, { timeout: 6000 });
    await mini.locator(".dial").press("Home"); assert.equal(await page.evaluate(() => loud), 0);
    await mini.locator(".dial").press("PageUp");
    await key(mini, "Like").click(); await key(mini, "Unlike").waitFor();
    await key(mini, "Lyrics").click();
    await mini.evaluate(() => document.activeElement.blur());
    await mini.keyboard.press("Space"); await key(mini, "Play").waitFor();
    s = await seen(mini); await mini.keyboard.press("ArrowRight"); await mini.waitForTimeout(150);
    assert.ok(Math.abs((await seen(mini)).at - s.at - 5) < 0.5, "arrow key");
    await mini.locator(".sleeve").click(); // the cover: back to ARIA
    await page.locator('footer [title="Mini Walkman"]').waitFor();
    assert.ok(mini.isClosed());
    assert.deepEqual(errors, []);
  },
  async "nothing played yet: Play on the widget starts it, silent until then"(b) {
    const { context, page } = await open(b), mini = await widget(context, page);
    assert.deepEqual(await page.evaluate(() => heard), [], "opening the widget makes no sound");
    assert.deepEqual(await seen(mini), { song: songs[0].title, at: 0, playing: false });
    await key(mini, "Play").click(); await key(mini, "Pause").waitFor();
    assert.equal(await page.evaluate(() => heard.length && yt.sound), true);
  },
  async "a song waiting from last time continues from its place"(b) {
    const { context, page } = await open(b, { playing: JSON.stringify(songs[1].id), catalog: JSON.stringify({ [songs[1].id]: songs[1] }), position: "90" });
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) === 90);
    const mini = await widget(context, page);
    assert.deepEqual(await page.evaluate(() => heard), []);
    await key(mini, "Play").click(); await key(mini, "Pause").waitFor(); await mini.waitForTimeout(400);
    const s = await seen(mini);
    assert.ok(s.song === "Second Song" && s.at >= 90 && s.at < 92, JSON.stringify(s));
  },
  async "fits every widget size; closing it leaves the music on"(b) {
    const { context, page } = await open(b);
    await page.locator(".stage-play").click();
    const mini = await widget(context, page);
    await key(mini, "Next").click(); await key(mini, "Next").click();
    for (const lyrics of [false, true]) {
      if (lyrics) await key(mini, "Lyrics").click();
      for (const [width, height] of [[460, 300], [320, 200], [300, 420], [700, 300], [900, 640]]) {
        await mini.setViewportSize({ width, height }); await mini.waitForTimeout(350);
        assert.deepEqual(await mini.evaluate(() => {
          const box = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()), bad = [];
          const parts = [...box(".transport-well"), ...box(".mode-keys button"), ...box(".dial"), ...box(".bezel")], [c] = box(".hardware");
          if (c.left < 0 || c.top < -4 || c.right > innerWidth || c.bottom > innerHeight) bad.push("case off the window");
          if (document.documentElement.scrollHeight > innerHeight + 1) bad.push("scrolls");
          parts.forEach((a, i) => { if (a.left < c.left || a.right > c.right || a.bottom > c.bottom) bad.push("outside " + i);
            parts.slice(i + 1).forEach((d, j) => { if (a.left < d.right - 1 && d.left < a.right - 1 && a.top < d.bottom - 1 && d.top < a.bottom - 1) bad.push(`overlap ${i} ${i + 1 + j}`); }); });
          const [t] = box(".screen-song"), [w] = box(".stereo-seek"), [l] = box(".screen-lyrics");
          if (l ? l.top < t.bottom - 1 || l.bottom > w.top + 1 : t.bottom > w.top + 1) bad.push("screen " + [t.bottom, l?.top, l?.bottom, w.top].map(Math.round));
          return bad;
        }), [], `${width}x${height} lyrics ${lyrics}`);
      }
    }
    await mini.close();
    await page.locator('footer [title="Mini Walkman"]').waitFor();
    assert.ok(await page.locator("footer [title=Pause]").count(), "still playing");
    await page.locator("[aria-label=Walkman]").first().click();
    await page.getByRole("button", { name: "Keep on desktop" }).waitFor();
  },
};
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio"] });
  let bad = 0;
  for (const [name, run] of Object.entries(tests))
    await run(b).then(() => console.log("ok  ", name), (e) => { bad++; console.error("FAIL", name + "\n     " + e.message.slice(0, 500)); });
  await b.close();
  console.log(bad ? bad + " failed" : "all passed");
  process.exit(bad ? 1 : 0);
})();
