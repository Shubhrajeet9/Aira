// End-to-end checks for the ARIA voice assistant in Microsoft Edge.
//
// The microphone is a fake device that plays a WAV file on a loop. The
// browser's online recognizer is replaced by a stand-in that "hears" a fixed
// sentence (or fails), so results don't depend on Google. The on-device wake
// word (Vosk) and the Whisper backup (ARIA server) run for real.
//
// Usage: start the server, then
//   node voice-assistant.e2e.cjs [http://localhost:5187]
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const ORIGIN = process.argv[2] || "http://localhost:5187";

// Replaces window.SpeechRecognition. window.__speech controls what it hears:
//   {say: "text"}  one final result, then the session ends
//   {fail: "network"}  an error event, as when offline
function fakeRecognizer() {
  class FakeRecognition {
    start() {
      window.__recognitionStarts = (window.__recognitionStarts || 0) + 1;
      const plan = window.__speech || {};
      setTimeout(() => {
        if (plan.fail) return this.onerror?.({ error: plan.fail }), this.onend?.();
        if (!plan.say) return;
        const alt = { transcript: plan.say, confidence: 0.9 };
        const result = Object.assign([alt], { isFinal: true });
        this.onresult?.({ resultIndex: 0, results: [result] });
      }, 300);
    }
    stop() {
      this.onend?.();
    }
    abort() {}
  }
  window.SpeechRecognition = window.webkitSpeechRecognition = FakeRecognition;
}

async function session(wav, { config = {}, speech = {}, realRecognition = false } = {}) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER || "msedge",
    args: [
      "--mute-audio",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-audio-capture=" + path.resolve(wav),
    ],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (!realRecognition) await page.addInitScript(fakeRecognizer);
  await page.addInitScript(
    ([config, speech]) => {
      localStorage.ariaConfig = JSON.stringify({ speak: false, ...config });
      window.__speech = speech;
    },
    [config, speech],
  );
  await page.goto(ORIGIN, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Ask ARIA").waitFor();
  const volume = () => page.getByLabel("Volume", { exact: true }).first().inputValue().then(Number);
  const hud = () => page.locator(".voice-hud").innerText().catch(() => "");
  return { browser, page, errors, volume, hud };
}

const tests = {
  async "push-to-talk: button, browser recognizer, command runs"() {
    const s = await session("aria-command.wav", { speech: { say: "volume 30" } });
    try {
      await s.page.getByLabel("Ask ARIA").click();
      await s.page.waitForFunction(() => document.querySelector(".voice-hud")?.innerText.includes("Volume 30%"), null, { timeout: 8000 });
      assert.equal(await s.volume(), 0.3);
      // The microphone is released after a push-to-talk request.
      await s.page.waitForFunction(() => !document.querySelector(".ask-aria.active"));
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "keyboard: Alt+A starts a request"() {
    const s = await session("aria-command.wav", { speech: { say: "volume 60" } });
    try {
      await s.page.keyboard.press("Alt+a");
      await s.page.waitForFunction(() => document.querySelector(".voice-hud")?.innerText.includes("Volume 60%"), null, { timeout: 8000 });
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "offline: browser recognizer fails, Whisper backup understands"() {
    // aria-mixed.wav says "Hey ARIA, volume kam karo" (volume down) in Hindi.
    const s = await session("aria-mixed.wav", { speech: { fail: "network" } });
    try {
      const before = await s.volume();
      await s.page.getByLabel("Ask ARIA").click();
      await s.page.waitForFunction((v) => Number(document.querySelector('input[aria-label="Volume"]').value) < v, before, { timeout: 40000 });
      console.log("    heard:", (await s.hud()).replace(/\s+/g, " "));
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "hands-free: on-device wake word, then the command"() {
    // aria-command.wav starts with "Hey ARIA". Only after the wake word may the
    // browser recognizer start.
    const s = await session("aria-command.wav", { config: { handsFree: true }, speech: { say: "volume 20" } });
    try {
      await s.page.waitForFunction(() => document.querySelector(".voice-hud")?.className.includes("standby"), null, { timeout: 60000 });
      assert.equal(await s.page.evaluate(() => window.__recognitionStarts || 0), 0, "nothing sent before the wake word");
      await s.page.waitForFunction(() => document.querySelector(".voice-hud")?.innerText.includes("Volume 20%"), null, { timeout: 30000 });
      assert.equal(await s.volume(), 0.2);
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "hands-free: 20 s of music never wakes ARIA"() {
    // test-fixtures/1.wav is one of ARIA's synthesized instrumental tracks.
    const s = await session("test-fixtures/1.wav", { config: { handsFree: true }, speech: { say: "volume 20" } });
    try {
      await s.page.waitForFunction(() => document.querySelector(".voice-hud")?.className.includes("standby"), null, { timeout: 60000 });
      await s.page.waitForTimeout(20000);
      assert.equal(await s.page.evaluate(() => window.__recognitionStarts || 0), 0, "woke without the wake word");
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "search mic: a name is searched"() {
    const s = await session("aria-command.wav", { speech: { say: "Kesariya" } });
    try {
      await s.page.getByLabel("Voice search").click();
      await s.page.waitForFunction(() => [...document.querySelectorAll("header input")].some((i) => i.value === "Kesariya"), null, { timeout: 8000 });
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "search mic: a command runs instead of searching"() {
    const s = await session("aria-command.wav", { speech: { say: "volume 40" } });
    try {
      await s.page.getByLabel("Voice search").click();
      await s.page.waitForFunction(() => Number(document.querySelector('input[aria-label="Volume"]').value) === 0.4, null, { timeout: 8000 });
      assert.equal(await s.page.locator("header input").first().inputValue(), "", "nothing searched");
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  // The next two use the live YouTube Music catalog, so they need internet.
  async "catalog: a clear request plays the song"() {
    const s = await session("aria-command.wav", { speech: { say: "play Perfect by Ed Sheeran" } });
    try {
      await s.page.getByLabel("Ask ARIA").click();
      await s.page.waitForFunction(() => /Playing Perfect/i.test(document.querySelector(".voice-hud")?.innerText || ""), null, { timeout: 20000, polling: 250 });
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  async "catalog: an unclear request shows search results, like voice search"() {
    // A misheard Marathi request from a real session.
    const s = await session("aria-command.wav", { speech: { say: "play ridaat waja something marathi song" } });
    try {
      await s.page.getByLabel("Ask ARIA").click();
      await s.page.waitForFunction(() => /Here's what I found/i.test(document.querySelector(".voice-hud")?.innerText || ""), null, { timeout: 20000, polling: 250 });
      const box = await s.page.locator("header input").first().inputValue();
      assert.match(box, /ridaat/i, "search box shows what was heard");
      assert.deepEqual(s.errors, []);
    } finally {
      await s.browser.close();
    }
  },

  // Live: real browser recognition (Google in Chrome), no stand-in. Needs
  // internet. Clips are synthesized speech + silence, from voice-fixtures/.
  async "live search mic: English name is searched quickly"() {
    await liveSearch("voice-fixtures/search-arijit.wav", (p) => [...document.querySelectorAll("header input")].some((i) => /arijit singh/i.test(i.value)));
  },
  async "live search mic: Hindi 'agla gaana bajao' skips to the next song"() {
    await liveSearch("voice-fixtures/cmd-next-hindi.wav", () => /next song/i.test(document.querySelector(".toast")?.innerText || ""));
  },
  async "live search mic: Hinglish 'volume kam karo' lowers the volume"() {
    await liveSearch("voice-fixtures/cmd-volume-hinglish.wav", () => Number(document.querySelector('input[aria-label="Volume"]').value) < 0.7);
  },
  async "live search mic: 'pause the song' pauses"() {
    await liveSearch("voice-fixtures/cmd-pause.wav", () => /paused/i.test(document.querySelector(".toast")?.innerText || ""));
  },
};

// Click the search mic, wait for `done` in the page, and report the time.
async function liveSearch(wav, done) {
  const s = await session(wav, { realRecognition: true });
  try {
    const transcribed = [];
    s.page.on("request", (r) => r.url().includes("/api/transcribe") && transcribed.push(1));
    const start = Date.now();
    await s.page.getByLabel("Voice search").click();
    await s.page.waitForFunction(done, null, { timeout: 15000, polling: 100 });
    console.log(`    result after ${((Date.now() - start) / 1000).toFixed(1)}s (clip starts with 0.5s silence)` + (transcribed.length ? ", used Whisper backup" : ", Google only"));
    assert.equal(transcribed.length, 0, "should not need the slow Whisper backup");
    assert.deepEqual(s.errors, []);
  } finally {
    await s.browser.close();
  }
}

(async () => {
  let failed = 0;
  const only = process.env.ONLY;
  for (const [name, run] of Object.entries(tests)) {
    if (only && !name.includes(only)) continue;
    const started = Date.now();
    try {
      await run();
      console.log(`ok   ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}\n     ${String(error.message).split("\n").slice(0, 4).join("\n     ")}`);
    }
  }
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
})();
