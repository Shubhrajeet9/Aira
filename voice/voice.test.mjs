// Run: node --test voice/
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, replyVoice, DEFAULTS, LANGUAGES } from "./config.mjs";
import { reduce, initialState } from "./session.mjs";
import { understand, isIncomplete, normalizeReply, commandFrom } from "./understand.mjs";

test("config: empty input gives defaults", () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULTS });
  assert.deepEqual(normalizeConfig(null), { ...DEFAULTS });
});

test("config: migrates settings saved by the old assistant", () => {
  const c = normalizeConfig({ handsFree: true, recognition: "pa", intensity: 150, suppression: false, persona: "swara" });
  assert.equal(c.handsFree, true);
  assert.equal(c.language, "pa");
  assert.equal(c.sensitivity, 150);
  assert.equal(c.noiseSuppression, false);
  assert.equal(c.persona, "swara");
});

test("config: rejects invalid values", () => {
  const c = normalizeConfig({ language: "klingon", sensitivity: 9999, listenVolume: -4, persona: "alexa", mic: 5, handsFree: "yes" });
  assert.equal(c.language, "auto");
  assert.equal(c.sensitivity, 200);
  assert.equal(c.listenVolume, 0);
  assert.equal(c.persona, "neerja");
  assert.equal(c.mic, "");
  assert.equal(c.handsFree, false);
});

test("config: every language has browser locales and a Whisper profile", () => {
  for (const [id, l] of Object.entries(LANGUAGES)) {
    assert.ok(l.browser.length >= 1 && l.browser.every((x) => /^[a-z]{2}-IN$/.test(x)), id);
    assert.equal(new Set(l.browser).size, l.browser.length, id);
    assert.ok(["auto", "en", "hi", "hinglish", "pa", "punglish", "mr"].includes(l.whisper), id);
  }
});

test("config: Hindi replies use the Hindi voice", () => {
  assert.equal(replyVoice({ language: "hi" }), "swara");
  assert.equal(replyVoice({ language: "hi", persona: "sonia" }), "sonia");
  assert.equal(replyVoice({ language: "en" }), "neerja");
});

const run = (state, ...events) => events.reduce(reduce, state);

test("session: hands-free turn returns to standby", () => {
  const s = run(initialState(true), { type: "start" }, { type: "ready" }, { type: "listen" },
    { type: "interim", text: "play kes" }, { type: "think", text: "play kesariya" },
    { type: "speak", text: "Playing Kesariya" }, { type: "done" });
  assert.equal(s.status, "standby");
  assert.equal(s.heard, "play kesariya");
  assert.equal(s.reply, "Playing Kesariya");
});

test("session: push-to-talk turn ends off", () => {
  const s = run(initialState(false), { type: "listen" }, { type: "think", text: "pause" }, { type: "done", text: "Paused" });
  assert.equal(s.status, "off");
  assert.equal(s.reply, "Paused");
});

test("session: late events after stop are ignored", () => {
  const stopped = run(initialState(true), { type: "start" }, { type: "ready" }, { type: "listen" }, { type: "stop" });
  assert.equal(stopped.status, "off");
  for (const type of ["interim", "think", "speak", "done", "ready"])
    assert.equal(reduce(stopped, { type, text: "late" }), stopped, type);
});

test("session: cannot think or speak without listening first", () => {
  const s = run(initialState(true), { type: "start" }, { type: "ready" });
  assert.equal(reduce(s, { type: "think", text: "x" }), s);
  assert.equal(reduce(s, { type: "speak", text: "x" }), s);
});

test("session: a failed start turns the assistant off", () => {
  const s = run(initialState(true), { type: "start" }, { type: "fail", message: "No microphone found." });
  assert.equal(s.status, "off");
  assert.equal(s.reply, "No microphone found.");
});

test("session: retry listens again after speaking", () => {
  const s = run(initialState(true), { type: "listen" }, { type: "think" }, { type: "speak", text: "Which song?" }, { type: "listen", prompt: "Which song?" });
  assert.equal(s.status, "listening");
  assert.equal(s.reply, "Which song?");
});

test("understand: strips the wake word and parses", () => {
  assert.deepEqual(understand(["Hey ARIA, pause"])?.command, { type: "pause" });
  assert.equal(understand(["hey aria play Kesariya"])?.command.query, "kesariya");
});

test("wake: ARIA only; the old Alexa name no longer wakes", async () => {
  const { wake } = await import("../intents.mjs");
  for (const t of ["Hey ARIA play Kesariya", "OK Aria pause", "हे आरिया केसरिया बजाओ", "ਹੇ ਆਰੀਆ ਲਵਰ ਲਾ ਦਿਓ"]) assert.equal(wake(t).awake, true, t);
  for (const t of ["Hey Alexa play Kesariya", "Alexa pause", "हे एलेक्सा केसरिया बजाओ"]) assert.equal(wake(t).awake, false, t);
});

test("understand: prefers an alternative with a named artist", () => {
  const r = understand([
    { text: "play perfect bye ad sharon", confidence: 0.8 },
    { text: "play Perfect by Ed Sheeran", confidence: 0.7 },
  ]);
  assert.equal(r.command.performer, "ed sheeran");
});

test("understand: prefers a title in the user's library", () => {
  const r = understand([{ text: "play bars 52", confidence: 0.6 }, { text: "play Kesariya", confidence: 0.55 }], ["Kesariya"]);
  assert.equal(r.command.query, "kesariya");
});

test("understand: ignores silence, wake word alone and Whisper hallucinations", () => {
  assert.equal(understand([]), null);
  assert.equal(understand(["", "  "]), null);
  assert.equal(understand(["Hey ARIA"]), null);
  for (const t of ["Thank you.", "Thanks for watching!", "you", "Music"]) assert.equal(understand([t]), null, t);
});

test("understand: Hindi and Punjabi script commands", () => {
  assert.equal(understand(["वॉल्यूम कम करो"]).command.type, "volumeBy");
  assert.equal(understand(["ਦਿਲਜੀਤ ਦੋਸਾਂਝ ਦਾ ਲਵਰ ਲਾ ਦਿਓ"]).command.performer, "diljit dosanjh");
});

test("understand: Whisper's misspellings of volume", () => {
  // Heard in testing: "thi aadhya. valium kam karo." for "Hey ARIA, volume kam karo".
  for (const t of ["thi aadhya. valium kam karo.", "volium badhao", "valyum kam karo"])
    assert.equal(understand([t])?.command.type, "volumeBy", t);
});

test("isIncomplete: waits for the rest of a split request", () => {
  for (const t of ["play", "play Perfect by", "Diljit da", "केसरिया का"]) assert.equal(isIncomplete(t), true, t);
  for (const t of ["play Perfect by Ed Sheeran", "pause", ""]) assert.equal(isIncomplete(t), false, t);
});

test("normalizeReply: accepts strings and objects", () => {
  assert.deepEqual(normalizeReply("Paused"), { text: "Paused", speak: false });
  assert.equal(normalizeReply({ text: "Playing X", speak: true }).speak, true);
  assert.deepEqual(normalizeReply(undefined), { text: "", speak: false });
});

test("search mic: commands run, names are searched", () => {
  const cmd = (t) => commandFrom([t])?.type ?? "search";
  assert.equal(cmd("pause"), "pause");
  assert.equal(cmd("gaana band karo"), "pause");
  assert.equal(cmd("next song"), "next");
  assert.equal(cmd("agla gaana"), "next");
  assert.equal(cmd("volume kam karo"), "volumeBy");
  assert.equal(cmd("वॉल्यूम कम कर"), "volumeBy");
  assert.equal(cmd("play Kesariya"), "play");
  assert.equal(cmd("Kesariya chalao"), "play");
  assert.equal(cmd("Kesariya"), "search");
  assert.equal(cmd("Arijit Singh"), "search");
  assert.equal(cmd("Perfect by Ed Sheeran"), "search");
});

test("search mic: Hindi recognizer's result is used when English heard nothing", () => {
  assert.equal(commandFrom([{ text: "अगला गाना बजाओ", lang: "hi-IN" }])?.type, "next");
});
