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
    await button.click();
    const dialog = page.getByRole("dialog", { name: "Settings" }), link = dialog.getByRole("link", { name: "Download" });
    assert.match(await link.getAttribute("href"), /releases\/latest\/download\/ARIA-Setup\.exe$/);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await dialog.getByRole("button", { name: "Install the browser version instead" }).click();
    assert.equal(await page.evaluate(() => window.asked), true, "opens the browser's install dialog");
    await dialog.waitFor({ state: "detached" });
    console.log("ok   on Windows it offers the Windows program, and the browser version too");

    const mac = await context.newPage();
    await mac.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" });
      window.addEventListener("beforeinstallprompt", (e) => { e.prompt = () => { window.asked = true; }; });
    });
    await mac.goto(origin);
    await mac.getByRole("button", { name: "Library", exact: true }).click();
    await mac.getByRole("button", { name: "Install ARIA" }).click({ timeout: 15000 });
    assert.equal(await mac.evaluate(() => window.asked), true, "elsewhere the button opens the browser's install dialog");
    await mac.getByRole("button", { name: "Settings", exact: true }).click();
    assert.equal(await mac.getByRole("link", { name: "Download" }).count(), 0, "no Windows download elsewhere");
    await mac.close();
    console.log("ok   elsewhere the browser offers to install ARIA and the button asks it to");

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
