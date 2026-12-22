import { strict as assert } from "node:assert";
import { parseSpeech } from "./speech.mjs";
const phrases = [
  ["Hey Aria, play Faded by Alan Walker", "play faded by alan walker"],
  ["Hey Aria, Gaana pause karo", "pause"],
  ["hey aria, agla gaana bajao", "next"],
  ["हे आरिया, आवाज़ कम करो", "volume down"],
  ["हे आर्या, वॉल्यूम बढ़ाओ", "volume up"],
  ["Hey Aria, volume kam karo", "volume down"],
  ["Hey Aria, Faded chalao", "play faded"],
  ["हे आरिया, केसरिया चलाओ", "play kesariya"],
  ["हे आरिया, पिछला गाना बजाओ", "previous"],
  ["Hey Aria गाना रोक दो", "pause"],
  ["Hey Aria, play केसरिया", "play kesariya"],
  ["Hey Aria, stop listening", "stop listening"],
  ["हे आरिया सुनना बंद करो", "stop listening"],
  ["हे आरिया तुम ही हो बजाओ", "play tum hi ho"],
  ["Hey Aria, bajao Kesariya", "play kesariya"],
  ["Hey Aria, music chalu karo", "resume"],
  ["Hey Aria, volume badhao", "volume up"],
  ["Hey Aria, gaana chalao", "resume"],
  ["Hey Aria, play Bachke Bachke", "play bachke bachke"],
];
for (const [phrase, expected] of phrases) {
  const r = parseSpeech(phrase);
  assert.ok(r.awake, phrase);
  assert.equal(r.command, expected, phrase);
}
assert.equal(parseSpeech("play a song").awake, false);
console.log(phrases.length + " commands passed");

import { rankSpeech, titleHint } from "./speech.mjs";
for (const phrase of [
  "Hey Aria play kesaria",
  "केशरिया चलाओ",
  "केसरिया बजाओ",
  "केसरिया जाओ",
  "हे आर्या केसरिया चला दो",
  "play keshariya",
  "caesarea cello",
  "kesriya chalao",
]) {
  assert.equal(rankSpeech(phrase).command, "play kesariya", phrase);
}
assert.equal(
  rankSpeech("play violet skys", ["Violet Skies"]).command,
  "play violet skies",
);
assert.equal(rankSpeech("play something new").command, "play something new");
assert.equal(titleHint("random chatter"), null);
assert.equal(rankSpeech("next").command, "next");
console.log("Title checks passed");

import { hindiHint } from "./speech.mjs";
assert.equal(hindiHint("[unk] केसरिया चलाओ"), "kesariya");
assert.equal(hindiHint("हे आर्या तुम ही हो बजाओ"), "tum hi ho");
assert.equal(hindiHint("पिछला गाना"), "");

for (const phrase of [
  "hey aria play 52 bar by karan aujhla",
  "play fifty two bars by Karan Aujla",
  "हे आर्या प्ले बावन बार बाय करण औजला",
  "hey aria play fifty to bar by karan ojla",
  "करण औजला का बावन बार बजाओ",
]) {
  assert.equal(
    rankSpeech(phrase).command,
    "play 52 bars by karan aujla",
    phrase,
  );
}
console.log("Numbered titles passed");
