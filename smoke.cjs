const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    channel: "msedge",
    args: ["--no-proxy-server"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on("pageerror", console.log);
    await p.goto("http://localhost:5187");
    const click = (s) =>
      p
        .getByRole("button", { name: s, exact: true })
        .first()
        .click({ timeout: 3500 });
    await p.waitForTimeout(650);
    await p.screenshot({ path: "home.png" });
    await click("Next cover");
    await p.waitForTimeout(800);
    await click("Flags");
    await p.waitForTimeout(700);
    await p.screenshot({ path: "aria-flags.png" });
    await click("Cards");
    await click("Play");
    await click("Exit fullscreen");
    await click("Walkman");
    await p.waitForTimeout(900);
    await p.screenshot({ path: "analog.png" });
    console.log(await p.getByLabel("Seek").inputValue());
    await click("Signature");
    await click("Next");
    await click("Exit fullscreen");
    await click("Up next");
    await click("Close");
    await p.locator("input[type=file]").setInputFiles("test-fixtures/1.wav");
    await p.getByText("Unknown artist").first().waitFor({ timeout: 5000 });
    await p.setViewportSize({ width: 390, height: 844 });
    await click("Menu");
    await click("Home");
    await p.waitForTimeout(450);
    await p.screenshot({ path: "mobile.png" });
    console.log("OK");
  } finally {
    await b.close();
  }
})();
