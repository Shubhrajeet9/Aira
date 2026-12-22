const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel:process.env.BROWSER||'msedge' });
  try {
    const p = await b.newPage();
    await p.addInitScript(() => {
      if (location.hostname === "127.0.0.1") {
        localStorage.lists = '{"Imported favorites":[1,3]}';
        localStorage.likes = "[3]";
      }
    });
    await p.goto("http://127.0.0.1:5187");
    const wait = p.waitForEvent("popup");
    await p.getByText("Copy library and open").click({ timeout: 4000 });
    const other = await wait;
    await other.getByText("Imported favorites").waitFor({ timeout: 5000 });
    console.log(
      "library copied",
      await other.evaluate(() => localStorage.likes),
    );
  } finally {
    await b.close();
  }
})();
