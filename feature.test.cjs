const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    channel:process.env.BROWSER||'msedge',
    args: ["--mute-audio"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(16000);
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 240));
    });
    await p.goto((process.env.ORIGIN||'http://localhost:5187'));
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await click("Flags");
    await p.waitForTimeout(1300);
    await p.screenshot({ path: "3d.png" });
    await click("Play");
    await p.waitForTimeout(1500);
    await p.screenshot({ path: "wavy.png" });
    console.log(
      await p
        .locator(".artwork canvas")
        .evaluate((c) => [c.width, c.height, c.style.opacity]),
    );
    await click("Exit fullscreen");
    await p.locator(".search input").fill("deadmau5");
    await click("Artists");
    await p.locator(".artists button").first().click();
    await p.getByText("Play artist").waitFor();
    console.log((await p.locator("main").innerText()).slice(0, 200));
    await p.screenshot({ path: "artist.png" });
  } finally {
    await b.close();
  }
})();
