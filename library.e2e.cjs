// The library's tools in a real browser, with made-up songs and no internet.
//   node library.e2e.cjs [origin]      BROWSER=chrome|msedge   ONLY=<part of a name>
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs");
const origin = process.argv[2] || "http://localhost:5187";
const vid = (n) => ("v" + n).padEnd(11, "x");
const yt = (n, title, artist, more = {}) => ({ id: "embed:" + vid(n), src: "embed:" + vid(n), audioId: "embed:" + vid(n), video: vid(n), embedded: true, title, artist, album: "", duration: 200, cover: "/" + (1 + n % 8) + ".jpg", quality: "YouTube Music", ...more });
const songs = [yt(1, "Kesariya", "Arijit Singh", { album: "Brahmastra", cover: "/1.jpg" }), yt(2, "Deva Deva", "Jonita Gandhi", { album: "Brahmastra", cover: "/1.jpg" }), yt(3, "Softly", "Karan Aujla", { album: "Making Memories" }), yt(4, "Pasoori", "Shae Gill")];
const calm = [yt(8, "Slow Rain", "Someone"), yt(9, "Night Drive", "Someone")];

async function open(browser, { size = { width: 1380, height: 880 }, seed = {}, phone = false, path = "" } = {}) {
  const context = await browser.newContext({ viewport: size, acceptDownloads: true, hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.route("**/api/**", (r) => {
    const url = new URL(r.request().url()), json = (body) => r.fulfill({ json: body });
    if (url.pathname === "/api/moods") return json([{ title: "Moods", names: ["Chill", "Party"] }]);
    if (url.pathname === "/api/mood") return json(url.searchParams.get("name") === "Chill" ? calm : []);
    if (url.pathname === "/api/youtube/songs") return json(url.searchParams.get("ids").split(",").map((v) => [...songs, ...calm].find((s) => s.video === v)).filter(Boolean));
    if (url.pathname === "/api/everything") return json({ songs: [yt(5, "Right Title", "Right Artist", { album: "Right Album", duration: 0 })], artists: [], albums: [], playlists: [] });
    return json([]);
  });
  await page.route(/youtube\.com/, (r) => r.abort());
  await page.addInitScript((seed) => { if (!localStorage.seeded) { localStorage.seeded = 1; for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v)); } }, seed);
  await page.goto(origin + "/" + path, { waitUntil: "load" });
  return page;
}
const library = { catalog: Object.fromEntries(songs.map((s) => [s.id, s])), likes: [songs[0].id, songs[2].id], lists: { Gym: songs.map((s) => s.id) }, history: [songs[3].id], playing: songs[0].id,
  plays: { [songs[2].id]: { n: 6, at: Date.now() - 3600e3 } }, taste: { [songs[0].id]: 5, [songs[2].id]: 2, [songs[3].id]: -2 }, radioFeedback: ["@badshah"] };
const go = async (p, name, inside) => { await p.locator(".main-nav").getByText(name, { exact: true }).click(); if (inside) await p.locator(".library").getByText(inside, { exact: true }).first().click(); };
const titles = (p) => p.locator("main .row .track span").evaluateAll((all) => all.map((a) => a.firstChild.textContent));
const sheet = (p) => p.getByRole("dialog");
const saved = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
const toast = (p, text) => p.locator(".toast").getByText(text).waitFor();
const wav = (n) => fs.readFileSync(`test-fixtures/${n}.wav`).toString("base64");
// Stands in for a folder on the computer. Files are added and deleted as Windows would.
async function folder(p) {
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory(), music = await root.getDirectoryHandle("My Music", { create: true });
    window.showDirectoryPicker = async () => music;
    window.put = async (path, data) => {
      const parts = path.split("/"), name = parts.pop();
      let dir = music;
      for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
      const file = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await file.write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      await file.close();
    };
    window.drop = (name) => music.removeEntry(name, { recursive: true });
  });
}

const tests = {
  async "albums, sorting and selecting"(browser) {
    const p = await open(browser, { seed: library });
    await go(p, "Library", "Albums");
    assert.deepEqual(await p.locator(".album b").allTextContents(), ["Brahmastra", "Making Memories"]);
    await p.getByLabel("Find in these albums").fill("deva");
    assert.deepEqual(await p.locator(".album b").allTextContents(), ["Brahmastra"], "an album is found by its songs");
    await p.locator(".album-open").click();
    assert.deepEqual(await titles(p), ["Kesariya", "Deva Deva"]);
    await p.getByRole("button", { name: "Back", exact: true }).click();
    await p.locator(".album").first().waitFor();
    await go(p, "Library", "Gym");
    await p.getByLabel("Sort by").selectOption("title");
    assert.deepEqual(await titles(p), ["Deva Deva", "Kesariya", "Pasoori", "Softly"]);
    await p.getByLabel("Sort by").selectOption("most");
    assert.equal((await titles(p))[0], "Softly");
    await p.getByLabel("Find in these songs").fill("arijit");
    assert.deepEqual(await titles(p), ["Kesariya"]);
    await p.getByLabel("Find in these songs").fill("");
    await p.getByRole("button", { name: "Select", exact: true }).click();
    await p.getByLabel("Select Pasoori").check();
    await p.locator(".row .track", { hasText: "Softly" }).click(); // selects, doesn't play
    await p.getByText("2 songs selected").waitFor();
    await p.getByRole("button", { name: "Remove", exact: true }).click();
    assert.equal((await saved(p, "lists")).Gym.length, 2);
    await p.getByRole("button", { name: "Undo" }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.lists).Gym.length === 4);
    await p.getByRole("button", { name: "Select all" }).click();
    await p.getByLabel("Add to playlist").selectOption("+");
    await sheet(p).locator("[name=name]").fill("Road trip");
    await sheet(p).getByRole("button", { name: "Create" }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.lists)["Road trip"]?.length === 4);
    await p.getByRole("button", { name: "Delete playlist" }).click();
    await p.getByRole("button", { name: "Undo" }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.lists).Gym?.length === 4);
    return p;
  },
  async "smart playlists made earlier"(browser) {
    const p = await open(browser, { seed: { ...library, smart: { Forgotten: { match: "all", sort: "", limit: 50, rules: [{ field: "liked", value: "yes" }] }, Calm: { match: "all", sort: "", limit: 50, rules: [{ field: "mood", value: "Chill" }] } } } });
    await go(p, "Library");
    assert.equal(await p.getByRole("button", { name: "Create smart playlist" }).count(), 0, "nothing to set up");
    await p.locator(".library").getByText("Forgotten", { exact: true }).click();
    assert.deepEqual((await titles(p)).sort(), ["Kesariya", "Softly"]);
    await go(p, "Library", "Calm");
    await p.getByText("Slow Rain").waitFor();
    return p;
  },
  async "an update waits for a half-filled form"(browser) {
    const p = await open(browser, { seed: library });
    let loads = 0;
    p.on("load", () => loads++);
    await p.route((url) => url.pathname === "/", async (r) => {
      if (r.request().resourceType() === "document") return r.continue();
      const response = await r.fetch();
      return r.fulfill({ response, body: (await response.text()).replace(/assets\/index-[\w-]+\.js/, "assets/index-NEWER123.js") });
    });
    await go(p, "Library");
    await p.getByRole("button", { name: "Create playlist" }).click();
    await sheet(p).locator("[name=name]").fill("Half done");
    const later = () => p.evaluate(() => { const real = Date.now; Date.now = () => real() + 120000; window.dispatchEvent(new Event("focus")); });
    await later();
    await p.locator(".update-pill").waitFor({ state: "attached" });
    await p.waitForTimeout(700);
    assert.equal(loads, 0);
    assert.equal(await sheet(p).locator("[name=name]").inputValue(), "Half done");
    const reloaded = p.waitForEvent("load");
    await p.keyboard.press("Escape");
    await later();
    await reloaded;
    return p;
  },
  async "the song menu"(browser) {
    const long = yt(6, 'Veezha Veera (From "O.M: Operation Something Rather Long")', "Sai Abhyankkar", { album: "O.M" });
    const p = await open(browser, { seed: { ...library, catalog: { ...library.catalog, [long.id]: long }, lists: { Gym: [songs[0].id, long.id], Tamil: [] } } });
    await go(p, "Library", "Gym");
    const menu = async () => { await p.getByRole("button", { name: /^Options for Veezha/ }).click(); await sheet(p).waitFor(); };
    await menu();
    assert.equal(await sheet(p).locator("h2").evaluate((e) => e.scrollHeight <= e.clientHeight + 1), true, "the whole title shows");
    assert.equal(await sheet(p).getByRole("checkbox", { name: "Gym" }).getAttribute("aria-checked"), "true");
    await sheet(p).getByRole("checkbox", { name: "Tamil" }).click();
    await p.waitForFunction((id) => JSON.parse(localStorage.lists).Tamil.includes(id), long.id);
    await sheet(p).getByRole("button", { name: "Like", exact: true }).click();
    await sheet(p).getByRole("button", { name: "Liked", exact: true }).waitFor(); // still open: more than one thing can be done
    await sheet(p).getByRole("button", { name: "Play next" }).click();
    await toast(p, "plays next");
    assert.equal((await saved(p, "queue"))[0], long.id);
    await menu();
    await sheet(p).getByRole("button", { name: /^New playlist/ }).click();
    await sheet(p).locator("[name=name]").fill("Fresh");
    await sheet(p).getByRole("button", { name: "Create" }).click();
    await p.waitForFunction((id) => JSON.parse(localStorage.lists).Fresh?.join() === id, long.id);
    assert.equal(await p.locator(".pick-bar").count(), 0);
    await menu();
    await sheet(p).getByRole("button", { name: /Don.t recommend Sai Abhyankkar/ }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.radioFeedback).includes("@sai abhyankkar"));
    await p.getByRole("button", { name: "Undo" }).click();
    await p.waitForFunction(() => !JSON.parse(localStorage.radioFeedback).includes("@sai abhyankkar"));
    return p;
  },
  async "ARIA learns by itself"(browser) {
    // YouTube's player, faked: 30-second songs.
    const radio = (v) => Array.from({ length: 30 }, (_, i) => yt(`r${v}${i}`, `Radio ${v} ${i}`, i % 3 ? "Artist " + v + (i % 7) : "Sia", { related: true, radioMatch: true }));
    const asked = [];
    const p = await open(browser, { seed: library });
    await p.route("**/api/youtube/mix/**", (r) => { const v = r.request().url().split("/").pop(); r.fulfill({ json: { tracks: radio(v.slice(1, 2)), mixes: [] } }); });
    await p.route("**/api/youtube/radio/**", (r) => { const v = r.request().url().split("/").pop(); asked.push(v); r.fulfill({ json: radio(v.slice(1, 2)) }); });
    await p.route("**/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: `
      window.YT = { Player: class {
        constructor(node, o) { this.o = o; this.at = 0; this.id = o.videoId; window.tube = this; setTimeout(() => o.events.onReady({ target: this })); setInterval(() => { if (this.on) { this.at += .1; if (this.at >= 30) { this.on = false; this.say(0); } } }, 100); }
        say(data) { this.state = data; this.o.events.onStateChange({ data }); }
        playVideo() { this.on = true; setTimeout(() => this.say(1)); } pauseVideo() { this.on = false; setTimeout(() => this.say(2)); }
        loadVideoById({ videoId, startSeconds }) { this.id = videoId; this.at = startSeconds || 0; this.playVideo(); }
        seekTo(t) { this.at = t; } setVolume() {} getVolume() { return 80; } getCurrentTime() { return this.at; } getDuration() { return 30; } getPlayerState() { return this.state; } mute() {} unMute() {} destroy() { this.on = false; }
      } }; window.onYouTubeIframeAPIReady();` }));
    await p.reload();
    await p.getByRole("button", { name: /^Your daily mix|^Daily mix|Play .* and friends/ }).first().waitFor();
    await p.locator(".tile strong", { hasText: / mix$/ }).first().waitFor();
    assert.ok(asked.includes(vid(3)), "the favourites' own radios: " + asked);
    assert.equal(await p.getByLabel("Discovery").count(), 0, "no dial");
    // One radio goes on from song to song, and an artist that is skipped sinks.
    await go(p, "Library", "Liked Songs");
    await p.locator("main .row .track").first().click();
    await p.waitForFunction(() => window.tube?.at > 1);
    const upNext = () => p.locator(".queue-item .track span").evaluateAll((all) => all.map((a) => a.firstChild.textContent));
    await p.waitForFunction(() => document.querySelectorAll(".queue-item").length > 10);
    let before;
    for (const turn of [1, 2, 3]) { // the first is the list's other song, which starts its own radio
      if (turn === 2) { await p.waitForFunction(() => document.querySelector(".queue-item .track span")?.firstChild.textContent.startsWith("Radio")); before = asked.length; }
      const [next] = await upNext();
      await p.keyboard.press("n");
      await p.waitForFunction((t) => document.querySelector("footer .track span").firstChild.textContent === t, next);
      await p.waitForFunction(() => tube.at > 1.5 && tube.at < 6);
    }
    assert.equal(asked.length, before, "the same radio goes on");
    const taste = await saved(p, "taste");
    assert.ok(Object.entries(taste).some(([k, v]) => k.startsWith("embed:vr") && v < 0), "an early skip counts: " + JSON.stringify(taste));
    await p.getByRole("button", { name: "Settings" }).first().click();
    await sheet(p).getByRole("button", { name: "Reset recommendations" }).click();
    await p.waitForFunction(() => localStorage.taste === "{}");
    await p.getByRole("button", { name: "Undo" }).click();
    await p.waitForFunction(() => localStorage.taste !== "{}");
    await go(p, "Library", "Liked Songs");
    await p.getByRole("button", { name: "Options for Softly" }).click();
    await sheet(p).getByText("It's in your Liked Songs").waitFor();
    return p;
  },
  async "signing in with Google"(browser) {
    const p = await open(browser, { seed: library });
    const video = (n, title, by, more = {}) => ({ id: vid(n), snippet: { title, channelTitle: by, categoryId: "10", ...more }, contentDetails: { duration: "PT3M20S" } });
    await p.route("**/api/google", (r) => r.fulfill({ json: { client: "test-client" } }));
    await p.route("https://accounts.google.com/gsi/client", (r) => r.fulfill({ contentType: "text/javascript", body: `
      window.google = { accounts: { oauth2: { hasGrantedAllScopes: () => true, revoke: (t) => (window.revoked = t),
        initTokenClient: (o) => ({ requestAccessToken: () => { window.scope = o.scope; setTimeout(() => o.callback({ access_token: "tok" })); } }) } } };` }));
    await p.route("https://www.googleapis.com/youtube/v3/**", (r) => {
      const u = new URL(r.request().url()), kind = u.pathname.split("/").pop();
      assert.equal(r.request().headers().authorization, "Bearer tok");
      const items = kind === "playlists" ? [{ id: "PL1", snippet: { title: "Road" } }, { id: "PL2", snippet: { title: "Cooking" } }]
        : kind === "playlistItems" ? (u.searchParams.get("playlistId") === "PL1" ? [{ contentDetails: { videoId: vid(20) } }, { contentDetails: { videoId: vid(22) } }] : [{ contentDetails: { videoId: vid(21) } }])
        : u.searchParams.get("myRating") ? [video(20, "Tum Hi Ho", "Release - Topic", { description: "Provided to YouTube by Super Cassettes Industries Limited\n\nTum Hi Ho · Mithoon · Arijit Singh\n\nAashiqui 2\n\n℗ Super Cassettes" }), video(21, "Pasta in 5 minutes", "Chef", { categoryId: "26" })]
        : u.searchParams.get("id").split(",").map((v) => video(22, "Channa Mereya", "Pritam - Topic")).filter((v) => u.searchParams.get("id").includes(v.id));
      r.fulfill({ json: { items }, headers: { "access-control-allow-origin": "*" } });
    });
    await p.reload();
    await p.getByRole("button", { name: "Settings" }).first().click();
    await sheet(p).getByRole("button", { name: "Sign in with Google" }).click();
    await sheet(p).getByText("1 liked song and 1 playlist", { exact: false }).waitFor();
    assert.equal(await p.evaluate(() => scope), "https://www.googleapis.com/auth/youtube.readonly");
    await p.keyboard.press("Escape");
    await go(p, "Library", "Liked on YouTube");
    assert.deepEqual(await titles(p), ["Tum Hi Ho"], "only music");
    // They count as the listener's own: in Liked Songs, in Albums, and in the history while playing.
    const tile = (name) => p.locator(".library .bento").getByRole("button", { name: new RegExp("^" + name) }).innerText();
    const own = await p.evaluate(() => JSON.parse(localStorage.likes).length);
    await go(p, "Library");
    assert.match(await tile("Liked Songs"), new RegExp("\\b" + (own + 1) + " song"));
    await go(p, "Library", "Albums");
    await p.getByText("Aashiqui 2").first().waitFor();
    await go(p, "Library", "Liked Songs");
    const row = p.locator(".row").filter({ hasText: "Tum Hi Ho" }).first();
    await row.getByRole("button", { name: "Unlike" }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.youtubeUnliked).length === 1);
    assert(!(await titles(p)).includes("Tum Hi Ho"), "taken out of Liked Songs");
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.likes).length), own, "the listener's own likes are untouched");
    await go(p, "Library", "Road (YouTube)");
    assert.deepEqual(await titles(p), ["Tum Hi Ho", "Channa Mereya"]);
    await go(p, "Library", "Road (YouTube)");
    await p.locator(".row .track").first().click();
    await go(p, "Library", "Recently Played");
    assert.equal((await titles(p))[0], "Tum Hi Ho", "the song on now is in the history");
    await p.reload();
    await go(p, "Library", "Liked on YouTube");
    await p.getByRole("button", { name: "Settings" }).first().click();
    await sheet(p).getByRole("button", { name: "Remove from ARIA" }).click();
    await p.keyboard.press("Escape");
    await go(p, "Library");
    assert.equal(await p.locator(".library").getByText("Liked on YouTube").count(), 0);
    return p;
  },
  async "a music folder, duplicates and details"(browser) {
    const p = await open(browser, { seed: { lists: {} } });
    await folder(p);
    await p.evaluate(async ([a, b]) => { await put("One.wav", a); await put("Copy/One.wav", a); await put("Two.wav", b); await put("notes.txt", a); }, [wav(1), wav(2)]);
    await go(p, "Library", "Local Files");
    await p.getByRole("button", { name: "Add a music folder" }).click();
    await p.getByText("3 songs · updates by itself").waitFor();
    assert.deepEqual((await titles(p)).sort(), ["One", "One", "Two"]);
    await p.evaluate(async (a) => { await put("Three.wav", a); await drop("Two.wav"); }, wav(3));
    await p.waitForTimeout(300);
    await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 120000; window.dispatchEvent(new Event("focus")); }); // back to ARIA two minutes later
    await p.locator("main .row", { hasText: "Three" }).waitFor();
    assert.deepEqual((await titles(p)).sort(), ["One", "One", "Three"], "follows the folder");
    await p.getByRole("button", { name: "Find duplicates" }).click();
    await sheet(p).getByText("Best copy ·").waitFor();
    await sheet(p).getByRole("button", { name: "Remove", exact: true }).last().click();
    await sheet(p).getByText("No duplicate songs").waitFor();
    await p.keyboard.press("Escape");
    assert.deepEqual((await titles(p)).sort(), ["One", "Three"]);
    await p.getByRole("button", { name: "Options for Three" }).click();
    await sheet(p).getByRole("button", { name: "Edit details" }).click();
    await sheet(p).getByRole("button", { name: "Find details online" }).click();
    await sheet(p).locator(".matches button").click();
    await sheet(p).getByRole("button", { name: "Save" }).click();
    await p.locator("main .row", { hasText: "Right Title" }).getByText("Right Artist").waitFor();
    await p.reload();
    await go(p, "Library", "Local Files");
    await p.locator("main .row", { hasText: "Right Title" }).waitFor();
    assert.equal(await p.locator("main .row").count(), 2, "remembered after a restart");
    await p.locator("main .row .track", { hasText: "Right Title" }).click();
    await p.waitForFunction(() => document.querySelector(".seek input")?.value > 0.3);
    await go(p, "Library", "Local Files");
    await p.getByRole("button", { name: /Stop using folder/ }).click();
    await p.waitForFunction(() => !document.querySelector("main .row"));
    return p;
  },
  async "crossfade and even loudness"(browser) {
    const p = await open(browser, { seed: { lists: {}, sound: { even: true, blend: 3, output: "" }, autoplay: false } });
    await p.evaluate(() => { const Real = window.Audio; window.heard = []; window.Audio = function () { const a = new Real(); heard.push(a); return a; }; });
    await p.locator("input[type=file][multiple]").setInputFiles([1, 2].map((n) => ({ name: ["", "First", "Second"][n] + ".wav", mimeType: "audio/wav", buffer: Buffer.from(wav(n), "base64") })));
    await p.locator("main .row").nth(1).waitFor();
    await p.getByLabel("Sort by").selectOption("title");
    await p.locator("main .row .track", { hasText: "First" }).click();
    const now = () => p.locator("footer .track").innerText();
    assert.match(await now(), /First/);
    await p.waitForFunction(() => document.querySelector(".seek input").max > 5);
    await p.evaluate(() => { const s = document.querySelector(".seek input"), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(s, s.max - 5); s.dispatchEvent(new Event("input", { bubbles: true })); });
    await p.waitForFunction(() => window.heard.some((a) => !a.paused && a.currentTime > 1), null, { polling: 50 }); // the ending song, in the second player
    await p.waitForFunction(() => /Second/.test(document.querySelector("footer .track").innerText), null, { polling: 50 });
    assert.equal(await p.evaluate(() => heard.filter((a) => a.src && !a.paused).length), 1, "both songs sound together");
    await p.locator("footer .play").click();
    await p.waitForFunction(() => heard.every((a) => a.paused));
    await p.locator("footer .play").click();
    await p.waitForFunction(() => document.querySelector(".seek input").value > 1);
    assert.match(await now(), /Second/);
    const gains = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("keyval-store"); r.onsuccess = () => { const q = r.result.transaction("keyval").objectStore("keyval").get("loudness"); q.onsuccess = () => ok(Object.values(q.result || {})); }; }));
    assert.equal(gains.length, 2, "both files were measured");
    assert.ok(gains.every((g) => g >= -12 && g <= 6), "gains " + gains);
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    await sheet(p).getByText("3 seconds").waitFor();
    return p;
  },
  async "YouTube songs fade"(browser) {
    const p = await open(browser, { seed: { ...library, history: [], sound: { even: false, blend: 4, output: "" }, volume: 0.8, autoplay: false } });
    // A stand-in for YouTube's player: 30-second songs, and a note of every volume it is given.
    await p.route("**/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: `
      window.heard = [];
      window.YT = { Player: class {
        constructor(node, o) { this.o = o; this.at = 0; this.v = 100; this.id = o.videoId; window.tube = this; setTimeout(() => o.events.onReady({ target: this })); setInterval(() => { if (this.on) { this.at += .1; if (this.at >= 30) { this.on = false; this.say(0); } } }, 100); }
        say(data) { this.state = data; this.o.events.onStateChange({ data }); }
        playVideo() { this.on = true; setTimeout(() => this.say(1)); } pauseVideo() { this.on = false; setTimeout(() => this.say(2)); }
        loadVideoById({ videoId, startSeconds }) { this.id = videoId; this.at = startSeconds || 0; this.playVideo(); }
        seekTo(t) { this.at = t; } setVolume(v) { this.v = v; window.heard.push([this.id, Math.round(v)]); }
        getVolume() { return this.v; } getCurrentTime() { return this.at; } getDuration() { return 30; } getPlayerState() { return this.state; } mute() {} unMute() {} destroy() { this.on = false; }
      } }; window.onYouTubeIframeAPIReady();` }));
    await go(p, "Library", "Gym");
    await p.locator("main .row .track").first().click();
    await p.waitForFunction(() => window.tube?.at > 1);
    await p.evaluate(() => { heard.length = 0; tube.at = 25; });
    await p.waitForFunction((v) => tube.id === v && tube.at > 4.8, vid(2), { timeout: 20000 });
    const heard = await p.evaluate(() => heard), out = heard.filter(([v]) => v === vid(1)).map(([, v]) => v), up = heard.filter(([v]) => v === vid(2)).map(([, v]) => v);
    assert.ok(out.length > 5 && Math.min(...out) < 15 && out.every((v, i) => !i || v <= out[i - 1] || v === 80 || v === 0), "fades out: " + out);
    assert.ok(up.length > 5 && up[0] < 15 && up.at(-1) === 80 && up.every((v, i) => !i || v >= up[i - 1]), "fades in: " + up);
    await p.evaluate(() => { tube.at = 28.5; });
    await p.waitForFunction(() => tube.v < 40);
    await p.locator(".queue-item .track").last().click(); // another song, picked in the middle of the fade
    await p.waitForFunction((v) => tube.id === v && tube.at > 0.5 && tube.v === 80, vid(4));
    return p;
  },
  async "backup, sharing and sending"(browser) {
    const p = await open(browser, { seed: { ...library, smart: { Mix: { match: "all", rules: [{ field: "liked", value: "yes" }], sort: "", limit: 50 } } } });
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    await sheet(p).getByRole("button", { name: "Back up or restore" }).click();
    const [file] = await Promise.all([p.waitForEvent("download"), sheet(p).getByRole("button", { name: "Save a backup" }).click()]);
    assert.match(file.suggestedFilename(), /^ARIA backup \d{4}-\d\d-\d\d\.json$/);
    const path = await file.path(), other = await open(browser, { seed: { lists: { Mine: [] } } });
    await other.getByRole("button", { name: "Settings", exact: true }).click();
    await sheet(other).getByRole("button", { name: "Back up or restore" }).click();
    await sheet(other).locator("input[type=file]").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await toast(other, "isn't an ARIA backup");
    await sheet(other).locator("input[type=file]").setInputFiles(path);
    await sheet(other).getByText("2 songs liked").waitFor();
    await sheet(other).getByRole("button", { name: "Add to my library" }).click();
    await other.waitForFunction(() => JSON.parse(localStorage.lists).Gym?.length === 4);
    assert.deepEqual(Object.keys(await saved(other, "lists")).sort(), ["Gym", "Mine"]);
    await other.locator(".library").getByText("Mix", { exact: true }).click();
    assert.equal((await titles(other)).length, 2);

    await go(p, "Library", "Gym").catch(async () => { await p.keyboard.press("Escape"); await go(p, "Library", "Gym"); });
    await p.getByRole("button", { name: "Share", exact: true }).click();
    await sheet(p).getByRole("img", { name: /QR code/ }).waitFor();
    await p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
    await sheet(p).getByRole("button", { name: "Copy link" }).click();
    const link = new URL(await p.evaluate(() => window.copied));
    const phone = await open(browser, { size: { width: 390, height: 780 }, phone: true, path: link.hash });
    await sheet(phone).getByText("“Gym” has 4 songs").waitFor();
    assert.equal(await phone.evaluate(() => location.hash), "", "the address is cleaned");
    await sheet(phone).getByRole("button", { name: "Add playlist" }).click();
    await phone.waitForFunction(() => JSON.parse(localStorage.lists).Gym?.length === 4);
    await phone.goto(origin + "/#queue=83," + vid(3) + "," + vid(4));
    await sheet(phone).getByText("from 1:23, then 1 song more").waitFor();
    await sheet(phone).getByRole("button", { name: "Play here" }).click();
    await phone.waitForFunction((id) => JSON.parse(localStorage.playing) === id, songs[2].id);
    assert.deepEqual(await saved(phone, "queue"), [songs[3].id]);
    assert.deepEqual([other.errors, phone.errors], [[], []]);
    return p;
  },
  async "shortcuts and accessibility"(browser) {
    const p = await open(browser, { seed: { ...library, queue: [songs[1].id] } });
    await p.locator(".stage").waitFor().catch(() => {});
    await p.keyboard.press("Shift+?");
    await sheet(p).getByText("Next song").waitFor();
    await p.keyboard.press("Escape");
    await p.keyboard.press("m");
    await p.waitForFunction(() => localStorage.volume === "0");
    await p.keyboard.press("m");
    await p.waitForFunction(() => localStorage.volume === "0.7");
    await p.keyboard.press("l");
    await p.waitForFunction((id) => !JSON.parse(localStorage.likes).includes(id), songs[0].id);
    await p.keyboard.press("/");
    await p.keyboard.type("nm");
    assert.equal(await p.locator(".search input").inputValue(), "nm", "typing isn't a shortcut");
    await p.keyboard.press("Escape");
    await p.locator(".brand").click();
    await p.keyboard.press("n");
    await p.waitForFunction((id) => JSON.parse(localStorage.playing) === id, songs[1].id);
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    await sheet(p).getByRole("switch", { name: "More contrast" }).click();
    await sheet(p).getByRole("switch", { name: "Less motion" }).click();
    assert.equal(await p.evaluate(() => document.documentElement.className.split(" ").filter((c) => /more|less/.test(c)).sort().join()), "less-motion,more-contrast");
    await p.keyboard.press("Escape");
    // Every control has a name a screen reader can say.
    const unnamed = [];
    for (const [name, inside] of [["Home"], ["Trending"], ["Radio"], ["Library"], ["Library", "Albums"], ["Library", "Gym"], ["Library", "Local Files"]]) {
      await go(p, name, inside);
      unnamed.push(...await p.locator("button:visible, select:visible, input:visible").evaluateAll((all, at) => all.filter((e) =>
        !(e.getAttribute("aria-label") || e.title || e.innerText?.trim() || e.labels?.[0]?.innerText.trim() || e.placeholder || e.querySelector("img[alt]:not([alt=''])"))).map((e) => at + ": " + e.outerHTML.slice(0, 120)), inside || name));
    }
    assert.deepEqual(unnamed, []);
    return p;
  },
};
for (const size of [{ width: 390, height: 780 }, { width: 820, height: 1100 }, { width: 1380, height: 880 }])
  tests["layout at " + size.width] = async (browser) => {
    const p = await open(browser, { size, phone: size.width < 500, seed: library });
    const check = async (at) => {
      await p.waitForTimeout(250);
      const wide = await p.locator("main, .sheet-scroll, .song-body, .song-head, .panel, .song-tools, .pick-bar, .rule").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 2).map((e) => e.className || e.tagName));
      assert.deepEqual(wide, [], at + " at " + size.width);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${at}-${size.width}.png` });
    };
    await go(p, "Library"); await check("library");
    await go(p, "Library", "Albums"); await check("albums");
    await p.locator(".album-open").first().click(); await check("album");
    await go(p, "Library", "Local Files"); await check("local");
    await go(p, "Library", "Gym");
    await p.getByRole("button", { name: "Select", exact: true }).click();
    await p.getByLabel("Select Pasoori").check(); await check("selecting");
    await p.getByRole("button", { name: "Share", exact: true }).click(); await sheet(p).locator("svg[role=img]").waitFor(); await check("share");
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Done", exact: true }).click();
    await p.getByRole("button", { name: "Options for Softly" }).click(); await check("song");
    await p.keyboard.press("Escape");
    await go(p, "Library");
    await p.getByRole("button", { name: "Create playlist" }).click(); await check("name");
    await p.keyboard.press("Escape");
    await go(p, "Radio");
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Settings", exact: true }).click(); await check("settings");
    return p;
  };
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  let failed = 0;
  const wanted = Object.entries(tests).filter(([name]) => name.includes(process.env.ONLY || ""));
  // Four at a time: each has its own browser profile.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let next; (next = wanted.shift());) {
      const [name, run] = next;
      try {
        const p = await run(browser);
        if (p) { assert.deepEqual(p.errors, []); await p.context().close(); }
        console.log("ok   " + name);
      } catch (e) { failed++; console.log("FAIL " + name + "\n     " + String(e.stack || e).split("\n").slice(0, 12).join("\n     ")); }
    }
  }));
  await browser.close();
  console.log(failed ? failed + " failed" : "all passed");
  process.exit(failed ? 1 : 0);
})();
