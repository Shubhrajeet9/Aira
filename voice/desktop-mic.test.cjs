// ARIA for Windows' microphone with a recorded voice: node voice/desktop-mic.test.cjs
// Uses the browser's real speech service, so it needs internet. BROWSER=chrome|msedge
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path");
const { listen, stop } = require("../desktop/voice.cjs");
(async () => {
  let b;
  const open = async (url) => {
    const other = await fetch(url.replace(/[0-9a-f]{32}/, "0".repeat(32)));
    assert.equal(other.status, 404, "only the secret address answers");
    b = await chromium.launch({ channel: process.env.BROWSER || "chrome", headless: false, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--window-position=-2400,-2400",
      "--use-file-for-fake-audio-capture=" + path.resolve("voice-fixtures/search-arijit.wav")] });
    await (await b.newPage()).goto(url);
  };
  const answer = await listen({ langs: ["en-IN", "hi-IN"], open, port: 0, wait: 25000 });
  await b?.close();
  console.log("heard:", JSON.stringify(answer).slice(0, 300));
  assert.ok(answer.alternatives?.some((a) => /arijit/i.test(a.text)), "hears the request");
  const cancelled = listen({ langs: [], open() {}, port: 0 }); setTimeout(stop, 200);
  assert.deepEqual(await cancelled, { error: "aborted" });
  assert.deepEqual(await listen({ open() { throw Error(); }, port: 0 }), { error: "browser" });
  console.log("Windows microphone passed");
})().catch((e) => { console.log("FAIL", String(e).slice(0, 400)); process.exit(1); });
