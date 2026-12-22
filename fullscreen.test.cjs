// Full screen: song, progress bar and controls, on laptop, tablet and phone.
// node fullscreen.test.cjs   ORIGIN=<address>  BROWSER=chrome|msedge  SHOTS=<folder>
const { chromium } = require("playwright"), assert = require("node:assert/strict");
const songs = [1, 2, 3].map((n) => ({ id: "wav" + n, title: "Song " + n + " (From \"A Film With A Long Name\")", artist: "Shashwat Sachdev, Arijit Singh, Armaan Khan, Irshad Kamil, Shreya Ghoshal", src: `/${n}.wav`, cover: `/${n}.jpg`, duration: 40 }));
const sizes = { laptop: [1440, 900], small: [1280, 660], tablet: [820, 1180], phone: [390, 844], sideways: [844, 390] };
async function run(b, name, [width, height]) {
  const p = await b.newPage({ viewport: { width, height } }), errors = [];
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  await require("./fixture-audio.cjs")(p);
  await p.route("**/api/home", (r) => r.fulfill({ json: [{ title: "Music", tracks: songs }] }));
  await p.route("**/api/related/**", (r) => r.fulfill({ json: [] }));
  await p.goto(process.env.ORIGIN || "http://localhost:5187");
  await p.locator(".stage-play").click();
  const at = async () => Number(await p.getByLabel("Seek").inputValue());
  await p.waitForFunction(() => Number(document.querySelector("[aria-label=Seek]")?.value) > 0.3);
  if (width > 740) await p.locator("footer").getByRole("button", { name: "Expand", exact: true }).click();
  else { await p.locator("footer .track").click(); await p.getByLabel("Expand cover").click(); }
  const full = p.locator(".full-player"), press = (label) => full.getByRole("button", { name: label, exact: true }).click();
  for (const look of ["Cards", "Flags"]) {
    await p.getByRole("button", { name: look, exact: true }).click();
    await p.waitForTimeout(400);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/full-${name}-${look}.png` });
    // Everything on screen, long names included, nothing over the cover, one progress bar.
    const r = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect(), art = box(".art-stage .artwork");
      const parts = [...document.querySelectorAll(".full-player button, .full-player .seek, .full-song, .art-stage .artwork")].map((e) => [e.className, e.getBoundingClientRect()]);
      const song = box(".full-player");
      return { bars: document.querySelectorAll("[aria-label=Seek]").length, off: parts.filter(([, b]) => b.x < 0 || b.y < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || !b.width).map((e) => e[0]),
        over: art.bottom > song.top + 1 && art.right > song.left + 1, others: [...document.querySelectorAll("header, footer")].filter((e) => e.checkVisibility()).length };
    });
    assert.deepEqual(r, { bars: 1, off: [], over: false, others: 0 }, name + " " + look);
  }
  const title = () => full.locator("strong").innerText(), first = await title();
  await press("Pause"); await press("Play");
  await p.getByLabel("Seek").focus();
  const before = await at();
  for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowRight");
  await p.waitForFunction((n) => Number(document.querySelector("[aria-label=Seek]").value) > n, before);
  await press("Next");
  await p.waitForFunction((t) => document.querySelector(".full-song strong").innerText !== t, first);
  await press("Like"); await full.getByRole("button", { name: "Unlike" }).waitFor();
  await p.getByLabel("Close full screen").click(); await p.locator("footer").waitFor();
  assert.equal(await p.getByLabel("Seek").count(), 1);
  assert.deepEqual(errors, []);
  console.log("ok  ", name);
  await p.close();
}
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist"] });
  const all = await Promise.allSettled(Object.entries(sizes).map(([n, s]) => run(b, n, s).catch((e) => { throw Error(n + ": " + e.message.slice(0, 500)); })));
  await b.close();
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.message));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
})();
