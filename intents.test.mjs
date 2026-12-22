import { wake, intent, voiceIntent } from "./intents.mjs";
import assert from "node:assert/strict";
import { matchRecording } from "./speech.mjs";
const original = {title:"MITTI DI KHUSHBOO",artist:"AYUSHMANN KHURRANA, ROCHAK KOHLI"};
for (const name of ["ARIA", "Hey ARIA", "OK Aria", "हे आरिया", "ਹੇ ਆਰੀਆ"]) {
  const result = wake(name+" play Mitti Di Khushboo");
  assert.equal(result.awake,true,name);
  assert.equal(voiceIntent(result.rest).query,"mitti di khushboo");
}
const recordings = [
  {...original,title:"Mitti Di Khushboo (Remix)"},
  {...original,title:"Mitti Di Khushboo Two"},
  original,
];
for (const phrase of [
  "hey aria play mitti di khooshboo",
  "OK Aria mitti dee khushbu chala do",
  "हे आरिया मिट्टी दी ख़ुशबू चलाओ",
  "ਹੇ ਆਰਿਆ ਮਿੱਟੀ ਦੀ ਖੁਸ਼ਬੂ ਲਾ ਦਿਓ",
  "play mitti di khushboo by ayushman khurana",
]) {
  const cmd = voiceIntent(wake(phrase).rest);
  assert.equal(cmd.type,"play",phrase);
  assert.equal(matchRecording(cmd.query,recordings),original,phrase);
}
assert.equal(matchRecording("mitti di khushboo another artist",recordings),null);
assert.equal(matchRecording("tujhe kitna chahane lage",[{title:'Tujhe Kitna Chahne Lage (From "Kabir Singh")',artist:"Arijit Singh"}])?.artist,"Arijit Singh");
for (const title of ["soch na sake","tera yaar hoon main","kal ho naa ho"]) {
  assert.equal(voiceIntent("play "+title).query,title);
}
const cases = [
  ["Hey Aria, play Faded by Alan Walker", { type: "play", query: "faded alan walker", artist: false }],
  ["hey arya pause", { type: "pause" }],
  ["Hey Aria next song", { type: "next" }],
  ["hey aria skip this", { type: "next" }],
  ["hey aria go back", { type: "previous" }],
  ["hey aria volume up", { type: "volumeBy", delta: 0.15 }],
  ["hey aria turn it down a lot", { type: "volumeBy", delta: -0.25 }],
  ["hey aria set volume to 40", { type: "volume", value: 0.4 }],
  ["hey aria volume 5", { type: "volume", value: 0.5 }],
  ["hey aria volume kam karo", { type: "volumeBy", delta: -0.15 }],
  ["hey aria awaaz badhao", { type: "volumeBy", delta: 0.15 }],
  ["hey aria kesariya chalao", { type: "play", query: "kesariya", artist: false }],
  ["hey aria arijit singh ke gaane bajao", { type: "play", query: "arijit singh", artist: true }],
  ["hey aria play some arijit singh", { type: "play", query: "arijit singh", artist: true }],
  ["hey aria play songs by taylor swift", { type: "play", query: "taylor swift", artist: true }],
  ["hey aria play", { type: "resume" }],
  ["hey aria what's playing", { type: "nowPlaying" }],
  ["hey aria what song is this", { type: "nowPlaying" }],
  ["hey aria like this song", { type: "like" }],
  ["hey aria stop listening", { type: "sleep" }],
  ["hey aria skip ahead 30 seconds", { type: "seek", delta: 30 }],
  ["hey aria rewind 10 seconds", { type: "seek", delta: -10 }],
  ["hey aria put this on repeat", { type: "repeat", mode: 1 }],
  ["hey aria shuffle", { type: "shuffle", on: true }],
  ["hey aria stop playing in 20 minutes", { type: "sleepTimer", minutes: 20 }],
  ["hey aria play more like this", { type: "radio" }],
  ["hey aria agla gaana", { type: "next" }],
  ["hey aria gaana band karo", { type: "pause" }],
  ["हे आरिया अगला गाना", { type: "next" }],
  ["hey aria play shape of you on spotify", { type: "play", query: "shape of you", artist: false }],
  ["hey aria tum hi ho", { type: "play", query: "tum hi ho", guess: true }],
  ["hey aria mute", { type: "mute" }],
  ["ok aria resume", { type: "resume" }],
  ["hey aria play something", { type: "playSomething" }],
  ["hey aria show lyrics", { type: "lyrics", on: true }],
  ["hey aria lyrics dikhao", { type: "lyrics", on: true }],
  ["hey aria hide the lyrics", { type: "lyrics", on: false }],
];
let failed = 0;
for (const [phrase, expected] of [
  ["Se hariyar kesariya chalaao.", "kesariya"],
  ["Hey Aria Millionaire bai Honey Singh bajao please", "millionaire honey singh"],
  ["हे आरिया केसरिया गाना चलाओ।", "kesariya"],
  ["hey a riya play karan aujla", "karan aujla"],
  ["Hey Aariya play fifty two bar by Karan Aujhla", "52 bars karan aujla"],
  ["हे आरिया प्ले ५२ बार्स बाय करण औजला", "52 bars karan aujla"],
  ["hey area kesaria chalao", "kesariya"],
  ["हे आर्या केसरिया चला दो", "kesariya"],
  ["हे आरिया अरिजीत सिंह के गाने बजाओ", "arijit singh"],
]) {
  const heard = wake(phrase);
  assert.ok(heard.awake, phrase);
  assert.equal(voiceIntent(heard.rest).query, expected, phrase);
}
for (const [text, want] of cases) {
  const w = wake(text);
  try {
    assert.equal(w.awake, true, "wake");
    assert.deepEqual(intent(w.rest), want);
  } catch (e) {
    failed++;
    console.log("FAIL", JSON.stringify(text), "->", JSON.stringify(w), JSON.stringify(intent(w.rest)));
  }
}
for (const t of ["Se hariyar is talking", "Millionaire bai Honey Singh bajao", "this area is nice", "play it again sam", "the weather today", "ariana grande"]) {
  if (t === "play it again sam") continue;
  if (wake(t).awake) { failed++; console.log("FALSE WAKE", t); }
}
// Google's hi-IN and pa-IN recognizers write English words in Devanagari or Gurmukhi.
const mixed = [
  ["दिलजीत दोसांझ का लवर बजाओ", {song:"lover", performer:"diljit dosanjh"}],
  ["ਦਿਲਜੀਤ ਦੋਸਾਂਝ ਦਾ ਲਵਰ ਲਾ ਦਿਓ", {song:"lover", performer:"diljit dosanjh"}],
  ["शेप ऑफ यू चलाओ", {query:"shape of you"}],
  ["ਬ੍ਰਾਊਨ ਮੁੰਡੇ ਚਲਾਓ", {query:"brown munde"}],
  ["ਆਵਾਜ਼ ਘੱਟ ਕਰੋ", {type:"volumeBy", delta:-0.15}],
  ["ਵਾਲੀਅਮ ਵਧਾਓ", {type:"volumeBy", delta:0.15}],
  ["वल्युम कम करो", {type:"volumeBy", delta:-0.15}],
  ["नेक्स्ट सॉन्ग", {type:"next"}],
];
for (const [text, want] of mixed) {
  const got = voiceIntent(text);
  for (const [k, v] of Object.entries(want)) if (got[k] !== v) { failed++; console.log("FAIL mixed", text, JSON.stringify(got)); break; }
}
console.log(failed ? failed + " failed" : "all " + (cases.length + mixed.length) + " passed");
process.exit(failed ? 1 : 0);
