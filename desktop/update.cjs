// Looks for a newer ARIA for Windows on GitHub. When asked, it downloads it,
// checks it, and hands over to its setup, which replaces this one and opens it.
const { app, net } = require("electron");
const { execFile, spawn } = require("child_process"), { createHash } = require("crypto"), { once } = require("events");
const fs = require("original-fs"), path = require("path"), { promisify } = require("util");
const { Readable, Transform } = require("stream"), { pipeline } = require("stream/promises");
const { version } = require("./package.json");

const latest = "https://api.github.com/repos/Shubhrajeet9/Aira/releases/latest";
const folder = () => path.join(app.getPath("temp"), "aria-update");
function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number)), i = [0, 1, 2].find((n) => x[n] !== y[n]);
  return i !== undefined && x[i] > y[i];
}

module.exports = (tell, quit) => {
  let found, now = { version, status: "idle" };
  const set = (status, more) => tell((now = { version, next: found?.version, status, ...more }));
  const busy = () => ["checking", "downloading", "installing"].includes(now.status);

  async function check() {
    if (busy()) return;
    set("checking");
    try {
      const answer = await net.fetch(latest, { cache: "no-store" });
      if (!answer.ok) throw new Error("HTTP " + answer.status);
      const { tag_name: tag, assets } = await answer.json();
      const next = /^windows-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1], file = assets.find((a) => a.name === "ARIA-Windows.zip");
      if (next && newer(next, version) && /^sha256:[0-9a-f]{64}$/.test(file?.digest))
        found = { version: next, url: file.browser_download_url, size: file.size, hash: file.digest.slice(7) };
      set(found ? "ready" : "none");
    } catch { set(found ? "ready" : "unknown"); }
  }

  async function start() {
    if (busy() || !found) return;
    set("downloading", { part: 0 });
    const dir = folder(), zip = path.join(dir, "ARIA-Windows.zip"), files = path.join(dir, "files");
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(files, { recursive: true });
      const answer = await net.fetch(found.url);
      if (!answer.ok) throw new Error("HTTP " + answer.status);
      const hash = createHash("sha256");
      let done = 0, shown = 0;
      await pipeline(Readable.fromWeb(answer.body), new Transform({ transform(bytes, _type, next) {
        hash.update(bytes);
        const part = Math.floor(((done += bytes.length) / found.size) * 100) / 100;
        if (part > shown) set("downloading", { part: (shown = part) });
        next(null, bytes);
      } }), fs.createWriteStream(zip));
      if (hash.digest("hex") !== found.hash) throw new Error("The download was damaged.");
      set("installing");
      await promisify(execFile)(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", zip, "-C", files], { windowsHide: true });
      const setup = spawn(path.join(files, "ARIA Setup.exe"), ["--update"], { detached: true, stdio: "ignore", cwd: app.getPath("temp") });
      await once(setup, "spawn"); // throws if Windows blocks it: this ARIA stays
      setup.unref();
      quit();
    } catch (error) {
      console.error("[update]", error);
      set("failed");
    }
  }

  function watch() {
    setTimeout(() => {
      if (!busy()) fs.rm(folder(), { recursive: true, force: true }, () => {}); // left by the last update
      check();
    }, 10000);
    setInterval(check, 6 * 60 * 60 * 1000);
  }
  return { check, start, watch, state: () => tell(now) };
};
