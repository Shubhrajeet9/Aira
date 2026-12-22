import assert from "node:assert/strict";
import {shape, intervalAt, parseChart, score, practice, songGuide} from "./chords.mjs";

for (const [chord, capo, expected] of [
  ["Fmaj7",0,"Fmaj7"], ["Fmaj7",1,"Emaj7"], ["D",2,"C"],
  ["Bbmaj7",3,"Gmaj7"], ["C#m7/G#",4,"Am7/E"], ["A7sus4",2,"G7sus4"],
  ["C",11,"Db"], ["N",3,"N"], ["F#dim7",6,"Cdim7"],
]) assert.equal(shape(chord,capo),expected);
const parsed=parseChart("0 2 Ab:min7\n2 4 N\n5 6 F♯/A♯",6);
assert.equal(parsed[0].chord,"Abm7");
assert.equal(parsed[2].chord,"F#/A#");
for(const invalid of ["", "0 1 N","0 4 H","0 2 Am\n1 4 B","4 3 C","0 9 C","A B C","0 1 C:majfoo"]) {
  assert.throws(()=>parseChart(invalid,6));
}
assert.equal(intervalAt(score,0),0);
assert.equal(intervalAt(score,240/84),1);
assert.equal(intervalAt(score,practice.duration),24);
assert.equal(intervalAt(parsed,2),1);
const perfect={title:"Perfect",artist:"Ed Sheeran",audioId:"original"};
const guide=songGuide(perfect,"yt:original");
assert.deepEqual(guide.sections[0].chords.map(c=>shape(c,1)),["G","Em","C","D"]);
assert.equal(songGuide({...perfect,artist:"Cover artist"},"yt:original"),null);
assert.equal(songGuide({...perfect,title:"Perfect (Remix)"},"yt:original"),null);
assert.equal(songGuide(perfect,"yt:alternate"),null);
console.log("Capo, chord labels, chart validation and timing boundaries passed");
