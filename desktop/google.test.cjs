// The sign-in page and what it hands back, with a stand-in for Google. BROWSER=chrome node desktop/google.test.cjs
const assert = require("node:assert/strict"), { chromium } = require("playwright"), { signIn } = require("./google.cjs");
const client = "123-abc.apps.googleusercontent.com", token = "ya29." + "a".repeat(60);
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "chrome" });
  const visit = async (answer) => {
    const page = await browser.newPage();
    await page.route("https://accounts.google.com/**", (r) => r.fulfill({ contentType: "text/javascript", body:
      `window.google={accounts:{oauth2:{hasGrantedAllScopes:(a)=>!!a.access_token,initTokenClient:(o)=>{window.asked=o;return{requestAccessToken:()=>o.callback(${JSON.stringify(answer)})}}}}}` }));
    let url;
    const result = signIn({ client, port: 0, open: async (u) => { url = u; await page.goto(u); } });
    await page.waitForFunction(() => !document.getElementById("b").disabled);
    return { page, result, url };
  };
  try {
    let { page, result, url } = await visit({ access_token: token });
    assert.deepEqual(await page.evaluate(() => [asked.client_id, asked.scope]), [client, "https://www.googleapis.com/auth/youtube.readonly"]);
    const other = url.replace("localhost", "127.0.0.1");
    assert.equal((await fetch(other)).status, 403, "only by its own address");
    assert.equal((await fetch(new URL("/x/done", url), { method: "POST", body: JSON.stringify({ token }) })).status, 404, "only with the key");
    await page.getByRole("button").click();
    assert.deepEqual(await result, { token });
    await page.getByText("You're signed in").waitFor();
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/google-done.png" });
    ({ page, result } = await visit({ error: "access_denied" }));
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/google-ask.png" });
    await page.getByRole("button").click();
    await page.getByText("ARIA needs your permission").waitFor(); // and can try again
    await page.goto("about:blank");
    assert.deepEqual(await result, { error: "closed" });
    assert.deepEqual(await signIn({ client: '"><script>', open() {} }), { error: "failed" });
    const first = signIn({ client, port: 0, open() {} }), second = signIn({ client, port: 0, wait: 50, open() {} });
    assert.deepEqual([await first, await second], [{ error: "closed" }, { error: "closed" }], "a second try replaces the first");
    console.log("Windows Google sign-in passed");
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
