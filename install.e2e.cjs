// "Install ARIA" button and the page shown when ARIA's server is off.
// Starts its own server on port 5198 and a throwaway browser profile, so it
// never installs anything or touches the running ARIA. Needs a build in dist/.
// BROWSER=chrome|msedge (default msedge): node install.e2e.cjs
const { chromium } = require("playwright"), assert = require("node:assert/strict");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const port = process.env.PORT || "5198", origin = "http://localhost:" + port;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function serve() {
  const server = spawn("python", ["server.py"], { env: { ...process.env, ARIA_PORT: port }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    if (await fetch(origin + "/api/health").then((r) => r.ok, () => false)) return server;
    await wait(500);
  }
  server.kill();
  throw Error("test server did not start");
}
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aria-install-"));
  let server = await serve(), context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: process.env.BROWSER || "msedge", viewport: { width: 1280, height: 850 },
      args: ["--bypass-app-banner-engagement-checks"],
    });
    const page = context.pages()[0] || (await context.newPage());
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.addEventListener("beforeinstallprompt", (e) => { e.prompt = () => { window.asked = true; }; });
    });
    await page.goto(origin);
    await page.getByRole("button", { name: "Library", exact: true }).click();
    const button = page.getByRole("button", { name: "Install ARIA" });
    await button.waitFor({ timeout: 15000 });
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await button.click();
    assert.equal(await page.evaluate(() => window.asked), true, "opens the browser's install dialog");
    await button.waitFor({ state: "detached" });
    console.log("ok   the browser offers to install ARIA and the button asks it to");

    await page.evaluate(() => navigator.serviceWorker.ready);
    server.kill();
    await wait(800);
    await page.goto(origin);
    await page.getByRole("heading", { name: "ARIA isn't running" }).waitFor();
    console.log("ok   help page when the server is off");
    server = await serve();
    await page.locator(".search input").waitFor({ timeout: 15000 });
    console.log("ok   ARIA opens by itself once the server is back");
    assert.deepEqual(errors, []);
    console.log("all passed");
  } finally {
    await context?.close();
    server.kill();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
