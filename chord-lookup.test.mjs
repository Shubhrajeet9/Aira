import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {matchLibrary,timedOption} from "./chord-lookup.mjs";
import {shape} from "./chords.mjs";
const [library,casd]=["choco","casd"].map(name=>JSON.parse(readFileSync("public/"+name+".json")));
const match=(artist,title,duration,album="",audioId="sample")=>
  matchLibrary({artist,title,album,audioId},"yt:"+audioId,duration,library,casd);
assert.equal(match("The Beatles","Yesterday (Remastered 2009)",126,"Help!").guide.id,"isophonics_148");
assert.equal(match("Oasis","Wonderwall",259).guide.id,"uspop2002_6");
assert.equal(match("Robbie Williams","Angels",266).guide.id,"robbie-williams_4");
assert.equal(match("The Beatles","Come Together",260,"Abbey Road").guide.id,"isophonics_137");
assert.match(match("The Beatles","Come Together",260).reason,/ambiguous/);
assert.match(match("The Beatles","Let It Be",231).reason,/version/);
assert.match(match("Oasis","Wonderwall",259,"Live at Wembley").reason,/version/);
assert.match(match("Oasis","Wonderwall (Remix)",259).reason,/version/);
assert.deepEqual(match("Cover artist","Wonderwall",259),{});
assert.deepEqual(match("Unknown","Unlisted",250),{});
assert.equal(match("Laura Branigan","Gloria",229,"","355Fk8drgZE").timed.rows[1].chord,"A");
assert.equal(match("Laura Branigan","Gloria",231,"","nNEb2k_EmMg").guide.id,"billboard_377");
assert.match(match("Laura Branigan","Gloria",295,"Branigan","fxf2y8Tl9Ts").reason,/version/);
const gloria={artist:"Laura Branigan",title:"Gloria",audioId:"fxf2y8Tl9Ts"};
assert.equal(timedOption(gloria,"yt:fxf2y8Tl9Ts",casd).video,"355Fk8drgZE");
assert.equal(timedOption(gloria,"yt:unrelated",casd),null);
assert.equal(timedOption({...gloria,artist:"Other artist"},"yt:fxf2y8Tl9Ts",casd),null);
assert.equal(match("Laura Branigan","Gloria",296,"","355Fk8drgZE").timed,undefined);
assert.equal(match("Laura Branigan","Gloria",229,"","other").timed,undefined);
assert.equal(match("Wrong artist","Gloria",229,"","355Fk8drgZE").timed,undefined);
const labels=new Set();
for(const item of library.records) for(const [,seq] of item.groups) for(const chord of seq) labels.add(chord);
for(const item of casd.records) {
  let end=0;
  for(const [start,stop,chord] of item.intervals) {
    assert.ok(start>=end && stop>start && stop<=item.duration+.1);
    labels.add(chord);
    end=stop;
  }
}
for(const label of labels) if(label) for(let fret=1;fret<12;fret++) assert.ok(shape(label,fret));
console.log(library.records.length,"song charts,",casd.records.length,"timed charts,",labels.size,"symbols checked");
