// Closing and reopening ARIA, leaving it for another app, and the phone's media controls.
// node media.e2e.cjs [origin]   BROWSER=chrome|msedge   ("real" uses YouTube, so it needs internet)
const { chromium } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://localhost:5187";
const ids = ["aaaaaaaaaa1", "aaaaaaaaaa2", "aaaaaaaaaa3"];
const songs = ids.map((video, i) => ({ id: "yt" + video, audioId: "yt" + video, video, embedded: true, src: "embed:" + video, title: "Song " + (i + 1), artist: "Singer", album: "Album", cover: `/${i + 1}.jpg`, duration: 200 }));

// A stand-in YouTube player with a clock. localStorage.refuse makes it act like
// a phone that won't start sound without a tap.
function fakes() {
  if (localStorage.installed) {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/display-mode/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : real(q));
  }
  Object.defineProperty(document, "hidden", { get: () => !!window.away });
  window.leave = (on) => { window.away = on; document.dispatchEvent(new Event("visibilitychange")); };
  window.media = {}; window.locks = 0;
  Object.defineProperty(navigator, "wakeLock", { value: { request: async () => (window.locks++, { release: async () => { window.locks--; } }) } });
  const session = navigator.mediaSession, set = session.setActionHandler.bind(session), position = session.setPositionState.bind(session);
  session.setActionHandler = (name, fn) => { window.media[name] = fn; set(name, fn); };
  session.setPositionState = (p) => { window.media.position = p; position(p); };
  window.YT = { Player: class {
    constructor(node, o) { window.yt = this; window.made = (window.made || 0) + 1; this.length = 200; this.o = o; this.at = 0; this.s = -1; node.replaceWith(document.createElement("i")); setTimeout(() => o.events.onReady({ target: this }), 30); }
    state(s) { if (this.s === s) return; this.s = s; this.o.events.onStateChange({ data: s }); }
    shut() { clearInterval(this.t); this.at = 0; this.began = false; this.state(2); } // what YouTube does on phones off screen
    playVideo() { if (window.away && !this.began) return this.state(3); // Chrome holds back a new player off screen
       if (localStorage.refuse) return this.o.events.onAutoplayBlocked(); clearInterval(this.t); this.began = true; this.t = setInterval(() => (this.at += 0.1), 100); this.state(1); }
    // Reports the old song's end late, and its time and length until the new one plays.
    loadVideoById({ videoId, startSeconds = 0 }) { clearInterval(this.t); this.o.events.onStateChange({ data: 0 }); setTimeout(() => { this.state(-1); this.video = videoId; this.at = startSeconds; this.length = 150; this.playVideo(); }, 60); }
    end() { clearInterval(this.t); this.at = this.length; this.state(0); }
    pauseVideo() { clearInterval(this.t); this.state(2); }
    destroy() { clearInterval(this.t); }
    seekTo(n) { this.at = n; } getCurrentTime() { return this.at; } getDuration() { return this.length; } getPlayerState() { return this.s; } setVolume() {} mute() {} unMute() {}
  } };
}
const now = (page) => page.evaluate(() => ({ song: document.querySelector("footer .track strong, footer .track span").innerText.split("\n")[0], playing: !!document.querySelector("footer [title=Pause]"), at: Number(document.querySelector("[aria-label=Seek]").value) }));
async function open(browser, storage = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(fakes);
  await page.route("**/api/home", (r) => r.fulfill({ json: [{ title: "Music", tracks: songs }] }));
  await page.route("**/api/youtube/mix/**", (r) => r.fulfill({ json: { tracks: songs, mixes: [] } }));
  await page.route("**/api/youtube/radio/**", (r) => r.fulfill({ json: songs }));
  await page.goto(origin);
  await page.evaluate((s) => Object.entries(s).forEach(([k, v]) => (localStorage[k] = v)), storage);
  await page.reload();
  await page.locator(".stage-play, .p-song button").first().click();
  await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) > 0.5);
  await page.evaluate(() => window.media.seekto({ seekTime: 90 }));
  await page.waitForFunction(() => Number(localStorage.position) > 90);
  return { page, context, errors };
}
const settle = (page) => page.waitForTimeout(900);
const reopen = async (page) => { await page.reload(); await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]")?.value) >= 90); await settle(page); };
const tests = {
  async "closed while playing, opened again as the app: carries on"(b) {
    const { page, errors } = await open(b, { installed: 1 }), { song } = await now(page);
    await page.reload();
    await page.waitForFunction(() => document.querySelector("footer [title=Pause]") && Number(document.querySelector("[aria-label=Seek]").value) > 91);
    const after = await now(page);
    assert.ok(after.song === song && after.at < 100, JSON.stringify(after));
    assert.deepEqual(errors, []);
  },
  async "closed while paused: waits at the same place, Play continues"(b) {
    const { page } = await open(b, { installed: 1 });
    await page.locator("footer [title=Pause]").click();
    await reopen(page);
    let s = await now(page);
    assert.ok(!s.playing && s.at >= 90 && s.at < 95, JSON.stringify(s));
    await page.locator("footer [title=Play]").click();
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) > 91);
    s = await now(page);
    assert.ok(s.playing && s.at < 100, JSON.stringify(s));
  },
  async "in a browser tab: keeps the place, starts only when asked"(b) {
    const { page } = await open(b);
    await reopen(page);
    const s = await now(page);
    assert.ok(!s.playing && s.at >= 90 && s.at < 95, JSON.stringify(s));
  },
  async "the phone refuses to start by itself: no pop-up, Play continues"(b) {
    const { page } = await open(b, { installed: 1 });
    await page.evaluate(() => (localStorage.refuse = 1));
    await reopen(page);
    let s = await now(page);
    assert.ok(!s.playing && s.at >= 90 && s.at < 95, JSON.stringify(s));
    assert.equal(await page.locator(".video-mini, .toast").count(), 0);
    await page.evaluate(() => delete localStorage.refuse);
    await page.locator("footer [title=Play]").click();
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) > 91);
    assert.ok((await now(page)).at < 100);
  },
  async "stopped by the phone off screen: carries on when back"(b) {
    const { page } = await open(b);
    for (const pressPlay of [false, true]) {
      assert.equal(await page.evaluate(() => locks), 1, "screen stays on while playing");
      await page.evaluate(() => { leave(true); yt.shut(); });
      await settle(page);
      let s = await now(page);
      assert.ok(!s.playing && s.at >= 90 && (await page.evaluate(() => Number(localStorage.position))) >= 90, JSON.stringify(s));
      assert.equal(await page.evaluate(() => locks), 0, "screen may turn off");
      if (pressPlay) await page.evaluate(() => media.play());
      await page.evaluate(() => leave(false)); await settle(page);
      s = await now(page);
      assert.ok(s.playing && s.at >= 90 && s.at < 100, JSON.stringify(s));
    }
  },
  async "a song ends off screen: the next ones play without coming back"(b) {
    const { page, errors } = await open(b), heard = [(await now(page)).song];
    await page.evaluate(() => leave(true));
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => yt.end()); await settle(page);
      const s = await now(page);
      assert.ok(s.playing && s.at < 5 && !heard.includes(s.song), JSON.stringify([heard, s]));
      heard.push(s.song);
    }
    assert.equal(await page.evaluate(() => made), 1, "same player all along");
    assert.deepEqual(errors, []);
  },
  async "paused by you off screen: stays paused when back"(b) {
    const { page } = await open(b);
    await page.evaluate(() => { leave(true); media.pause(); }); await settle(page);
    await page.evaluate(() => leave(false)); await settle(page);
    assert.equal((await now(page)).playing, false);
    await page.locator("footer [title=Play]").click(); await settle(page);
    await page.evaluate(() => yt.pauseVideo()); await settle(page); // in YouTube's own player, on screen
    await page.evaluate(() => { leave(true); leave(false); }); await settle(page);
    assert.equal((await now(page)).playing, false);
  },
  async "paused while YouTube is loading: shows paused, Play continues"(b) {
    const { page } = await open(b);
    await page.evaluate(() => { yt.pauseVideo = function () { clearInterval(this.t); this.state(3); }; });
    await page.locator("footer [title=Pause]").click(); await settle(page);
    assert.equal((await now(page)).playing, false);
    await page.locator("footer [title=Play]").click(); await settle(page);
    const s = await now(page);
    assert.ok(s.playing && s.at >= 90 && s.at < 95, JSON.stringify(s));
  },
  async "media controls: song, progress, pause, play, next, previous"(b) {
    const { page, errors } = await open(b), session = () => page.evaluate(() => ({ title: navigator.mediaSession.metadata.title, artist: navigator.mediaSession.metadata.artist, state: navigator.mediaSession.playbackState, ...media.position }));
    let s = await session();
    assert.ok(s.title === (await now(page)).song && s.artist === "Singer" && s.state === "playing" && s.duration === 200 && s.position >= 90, JSON.stringify(s));
    await page.evaluate(() => media.pause()); await settle(page);
    assert.equal((await session()).state, "paused");
    await page.evaluate(() => media.play()); await settle(page);
    assert.equal((await session()).state, "playing");
    const first = (await now(page)).song;
    await page.evaluate(() => media.nexttrack()); await settle(page);
    s = await session();
    assert.ok(s.title !== first && s.state === "playing" && s.position < 5, JSON.stringify(s));
    await page.evaluate(() => media.previoustrack()); await settle(page);
    assert.equal((await session()).title, first);
    assert.deepEqual(errors, []);
  },
  async "real YouTube song: same place after closing"(b) {
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => { const real = matchMedia.bind(window); window.matchMedia = (q) => (/display-mode/.test(q) ? { matches: true } : real(q)); });
    await page.goto(origin);
    await page.locator(".stage-play, .p-song button").first().click();
    await page.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]").value) > 1);
    await page.getByLabel("Seek").evaluate(() => navigator.mediaSession && 0);
    await page.getByLabel("Seek").focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(2500);
    const before = await now(page);
    await page.reload();
    await page.waitForFunction((n) => document.querySelector("footer [title=Pause]") && Number(document.querySelector("[aria-label=Seek]").value) > n, before.at);
    const after = await now(page);
    assert.ok(before.at > 5 && after.song === before.song && after.at < before.at + 8, JSON.stringify([before, after]));
  },
};
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const all = [], left = Object.entries(tests);
  await Promise.all([1, 2, 3].map(async () => { // three at a time: more overload the computer
    for (let t; (t = left.shift()); ) {
      const [name, run] = t;
      await run(b).then(() => { console.log("ok  ", name); all.push({}); }, (e) => all.push({ status: "rejected", reason: Error(name + "\n     " + e.message.slice(0, 500)) }));
    }
  }));
  await b.close();
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.message));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
})();
