const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    channel:process.env.BROWSER||'msedge',
    args: ["--mute-audio"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(18000);
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    let popups = 0;
    p.on("popup", () => popups++);
    await p.goto((process.env.ORIGIN||'http://localhost:5187'));
    let before;
    for (const [i, term] of [
      "Faded Alan Walker",
      "Bachke Bachke Karan Aujla",
    ].entries()) {
      await p.locator(".search input").fill(term);
      await p.keyboard.press("Enter");
      await p.locator("main .row .track").first().click();
      await p.waitForFunction(
        () => +document.querySelector("[aria-label=Seek]").value > 1,
      );
      await p.waitForTimeout(1800);
      console.log(
        "time",
        await p.getByLabel("Seek").inputValue(),
        "windows",
        p.context().pages().length,
      );
      assert.equal(popups, 0);
      assert.equal(await p.locator("iframe").count(), 0);
      assert.equal(await p.locator(".listen-nav [aria-pressed=true]").innerText(), "Up next");
      assert.equal(await p.locator(".artwork-only").count(), 0);
      await p.getByLabel("Expand cover").click();
      await p.waitForFunction(
        () => document.querySelector(".artwork img")?.naturalWidth > 0,
      );
      await p.waitForTimeout(1800);
      console.log(await p.locator(".artwork img").getAttribute("src"));
      const src = await p.locator(".aura").getAttribute("src");
      assert.notEqual(src, before);
      before = src;
      await p.screenshot({ path: "direct" + i + ".png" });
      await p.getByLabel("Exit fullscreen").click();
      await p.locator(".listen-nav").waitFor();
    }
  } finally {
    await b.close();
  }
})();
