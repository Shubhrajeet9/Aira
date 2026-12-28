// Up next: drag to reorder, swipe to remove, undo, keyboard. Also the new-version notice.
// node queue.e2e.cjs [origin]   BROWSER=chrome|msedge   SHOTS=<folder>
const { chromium, devices } = require("playwright"), assert = require("node:assert/strict");
const origin = process.argv[2] || "http://localhost:5187";
const { defaultBrowserType, ...pixel } = devices["Pixel 7"];
const launch = () => chromium.launch({ channel: process.env.BROWSER || "msedge", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
async function open(browser, options) {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(20000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(origin);
  await page.locator(".search input").fill("Jee Ni Lagda Karan Aujla");
  await page.locator(".search input").press("Enter");
  await page.locator("main .row .track").first().click();
  await page.locator(".queue-item").nth(9).waitFor();
  await page.waitForTimeout(1200); // the page's entry animation
  return page;
}
const titles = (page) => page.locator(".queue-item .track span").evaluateAll((all) => all.map((e) => e.firstChild.textContent));
const nowPlaying = (page) => page.locator(".record-meta strong, .phone-title strong").innerText();
const centre = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
async function check(page, name, input) {
  const song = await nowPlaying(page), item = (i) => page.locator(".queue-item").nth(i);
  const shot = (what) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/queue-${name}-${what}.png` });
  let was = await titles(page);
  // Third song to the top.
  let [x, y] = await centre(item(2).locator(input.handle));
  let [, top, box] = await centre(item(0));
  await input.drag([x, y], [x, top - box.height * 0.3], () => shot("drag"));
  let now = await titles(page);
  assert.deepEqual(now.slice(0, 4), [was[2], was[0], was[1], was[3]], "moved to the top");
  // First song down two places, among radio picks.
  was = now;
  [x, y] = await centre(item(0).locator(input.handle));
  [, top] = await centre(item(2));
  await input.drag([x, y], [x, top + 14]);
  now = await titles(page);
  assert.deepEqual(now.slice(0, 4), [was[1], was[2], was[0], was[3]], "moved down two");
  console.log(`ok   ${name}: drag a song up and down`);
  // A short swipe springs back.
  was = now;
  [x, y, box] = await centre(item(1).locator(".track"));
  await input.drag([x, y], [x - box.width * 0.12, y + 2], null, 25);
  assert.deepEqual((await titles(page)).slice(0, 3), was.slice(0, 3), "short swipe");
  // Left and right both remove.
  for (const way of [-1, 1]) {
    was = await titles(page);
    [x, y, box] = await centre(item(1).locator(".track"));
    await input.drag([x, y], [x + way * box.width * 0.62, y + 3], () => shot("swipe"));
    now = await titles(page);
    assert.ok(!now.includes(was[1]) && now[1] === was[2], "removed by swiping");
  }
  await shot("undo");
  await page.getByRole("button", { name: "Undo" }).click();
  assert.deepEqual((await titles(page)).slice(0, 3), was.slice(0, 3), "undo");
  console.log(`ok   ${name}: swipe either way removes, short swipe doesn't, undo restores`);
  assert.equal(await nowPlaying(page), song, "dragging must not play a song");
  await item(1).locator(".track").click();
  await page.waitForFunction((t) => document.querySelector(".record-meta strong, .phone-title strong").innerText === t, was[1]);
  console.log(`ok   ${name}: a plain click still plays the song`);
  assert.deepEqual(page.errors, []);
}
async function mouse() {
  const browser = await launch();
  try {
    const page = await open(browser, { viewport: { width: 1536, height: 864 } });
    const drag = async ([x, y], [tx, ty], during, wait = 16) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(x + ((tx - x) * i) / 10, y + ((ty - y) * i) / 10); await page.waitForTimeout(wait); }
      await page.waitForTimeout(150);
      await during?.();
      await page.mouse.up();
      await page.waitForTimeout(250);
    };
    // Keyboard, then a long drag that has to scroll the list.
    let was = await titles(page);
    await page.locator(".grip").first().press("ArrowDown");
    assert.deepEqual((await titles(page)).slice(0, 2), [was[1], was[0]]);
    assert.ok(await page.locator(".grip").nth(1).evaluate((e) => e === document.activeElement), "focus follows");
    const kept = await titles(page);
    await page.locator(".grip").nth(1).press("Delete");
    assert.ok(!(await titles(page)).includes(kept[1]));
    await page.getByRole("button", { name: "Undo" }).click();
    console.log("ok   laptop: keyboard moves and removes");
    was = await titles(page);
    const [x, y] = await centre(page.locator(".queue-item").first().locator(".track"));
    const pane = await page.locator(".queue-body").boundingBox();
    await drag([x, y], [x, pane.y + pane.height - 8], () => page.waitForTimeout(700));
    const at = (await titles(page)).indexOf(was[0]);
    assert.ok(at > 6, "dragged past the visible songs, to " + at);
    console.log("ok   laptop: holding at the edge scrolls the list");
    await page.locator(".queue-body").evaluate((e) => (e.scrollTop = 0));
    await check(page, "laptop", { handle: ".track", drag });
  } finally {
    await browser.close();
  }
}
async function touch() {
  const browser = await launch();
  try {
    const page = await open(browser, { ...pixel, deviceScaleFactor: 1 });
    const cdp = await page.context().newCDPSession(page);
    const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const drag = async ([x, y], [tx, ty], during, wait = 16) => {
      await send("touchStart", x, y);
      for (let i = 1; i <= 10; i++) { await send("touchMove", x + ((tx - x) * i) / 10, y + ((ty - y) * i) / 10); await page.waitForTimeout(wait); }
      await page.waitForTimeout(150);
      await during?.();
      await send("touchEnd");
      await page.waitForTimeout(250);
    };
    await page.locator(".phone-song").evaluate((e) => e.scrollTo(0, 430)); // down to the list
    await check(page, "phone", { handle: ".grip", drag });
    await page.locator(".queue-item").nth(9).waitFor(); // the new song's radio
    await page.waitForTimeout(1200);
    const was = await titles(page), [x, y] = await centre(page.locator(".queue-item").nth(2).locator(".track"));
    await drag([x, y], [x + 4, y - 200]);
    await page.waitForTimeout(300);
    assert.ok((await page.locator(".queue-body").evaluate((e) => e.scrollTop)) > 60, "finger scrolls the list");
    assert.deepEqual(await titles(page), was);
    console.log("ok   phone: moving a finger up the list still scrolls it");
  } finally {
    await browser.close();
  }
}
async function update() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ serviceWorkers: "block" }); // or it answers reloads, unseen here
    page.setDefaultTimeout(20000);
    let newer = false, loads = 0;
    await page.context().route((url) => url.pathname === "/", async (route) => {
      if (route.request().resourceType() === "document") { loads++; return route.continue(); }
      const response = await route.fetch(), body = await response.text();
      return route.fulfill({ response, body: newer ? body.replace(/assets\/index-[\w-]+\.js/, "assets/index-NEWER123.js") : body });
    });
    await page.clock.install();
    await page.goto(origin);
    await page.locator(".stage img").first().waitFor();
    const look = async () => { await page.clock.fastForward(40000); await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await page.waitForTimeout(800); };
    await look();
    assert.equal(loads, 1, "same version: no reload");
    assert.equal(await page.locator(".update-pill").count(), 0);
    newer = true;
    await page.locator(".search input").fill("something typed");
    await look();
    await page.locator(".update-pill").waitFor();
    assert.equal(loads, 1, "in use: ask first");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/queue-update.png` });
    newer = false;
    await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Update", exact: true }).click()]);
    await page.locator(".stage img").first().waitFor();
    assert.equal(loads, 2);
    newer = true;
    const reloaded = page.waitForEvent("load");
    await page.clock.fastForward(40000);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await reloaded;
    console.log("ok   an old window updates itself when idle, and asks when in use");
  } finally {
    await browser.close();
  }
}
Promise.allSettled([mouse(), touch(), update()]).then((all) => {
  const bad = all.filter((r) => r.status === "rejected");
  bad.forEach((r) => console.error("FAIL", r.reason.stack.slice(0, 700)));
  console.log(bad.length ? bad.length + " failed" : "all passed");
  process.exit(bad.length ? 1 : 0);
});
