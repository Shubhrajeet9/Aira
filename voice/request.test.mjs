// What the search microphone makes of a request heard in many languages. node --test voice/request.test.mjs
import assert from "node:assert/strict";
import { candidates, control, decide, fits, nameIn, romanize } from "./request.mjs";

for (const [script, sounds] of [["केसरिया", "kesariya"], ["ಬೊಂಬೆ", "bombe"], ["బుట్ట బొమ్మ", "butt bomm"], ["ਕੇਸਰੀਆ", "kesaria"], ["கேசரியா", "kechariya"]]) assert.equal(romanize(script), sounds);
for (const [said, name] of [["Tum Hi Ho gana play karo", "Tum Hi Ho"], ["झिंगाट गाणं लाव", "झिंगाट"], ["நான் பிழை பாடல்", "நான் பிழை"], ["బుట్ట బొమ్మ పాట", "బుట్ట బొమ్మ"],
  ["Arijit Singh ke gaane", "Arijit Singh"], ["play Sahiba", "Sahiba"], ["ਮਿੱਟੀ ਦੀ ਖੁਸ਼ਬੂ ਲਾ ਦਿਓ", "ਮਿੱਟੀ ਦੀ ਖੁਸ਼ਬੂ"], ["Dil Diyan Gallan", "Dil Diyan Gallan"], ["gaana bajao", ""], ["Gaana", ""]]) assert.equal(nameIn(said), name, said);
for (const [said, type] of [["அடுத்த பாட்டு", "next"], ["తరువాత పాట", "next"], ["ಮುಂದಿನ ಹಾಡು", "next"], ["পরের গান", "next"], ["पुढचं गाणं", "next"], ["பாட்டை நிறுத்து", "pause"], ["అరబిక్ కుత్తు", undefined], ["Stop Me If You Can", undefined]]) assert.equal(control(said)?.type, type, said);

const a = (title, artist) => ({ id: title + artist, title, artist });
assert.ok(fits("Butta Bomma", a("Buttabomma (feat. Allu Arjun)", "Armaan Malik")) > fits("Butta Bomma", a("Putta Bomma", "Karthik")), "b is not p");
assert.ok(fits("ಬೊಂಬೆ ಹೇಳುತೈತೆ", a("Bombe Helutaithe", "Vijay Prakash")) > 0.85);
// English heard only "Bombay"; Kannada heard the song.
const heard = [["en-IN", "Bombay", 0.89], ["hi-IN", "बॉम्बे", 0.6], ["kn-IN", "ಬೊಂಬೆ ಹೇಳುತೈತೆ", 0.77], ["te-IN", "బొంబే హెల్త్ అయితే", 0.9], ["mr-IN", "बॉम्बे खेळता येते", 0.77]].map(([lang, text, confidence]) => ({ lang, text, confidence }));
const wanted = candidates(heard);
assert.equal(wanted[0].name, "Bombay");
const bombe = a("Bombe Helutaithe", "Vijay Prakash");
const got = decide(wanted.map((w) => ({ ...w, songs: /Bombay|बॉम्बे$/.test(w.name) ? [a("Bombay Theme", "A.R. Rahman")] : [bombe] })));
assert.equal(got.song, bombe);
const arijit = ["Channa Mereya", "Kesariya", "Tum Hi Ho"].map((t) => a(t, "Arijit Singh"));
assert.deepEqual([decide([{ name: "Arijit Singh", weight: 1.4, songs: arijit }])].map((d) => [d.artist, d.songs.length])[0], [true, 3]);
assert.equal(decide([{ name: "x", weight: 1, songs: [] }]), null);
console.log("Requests in every language passed");
