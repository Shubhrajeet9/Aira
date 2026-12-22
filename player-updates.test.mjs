import assert from "node:assert/strict";
import {fingerings,rhythmFor} from "./guitar-shapes.mjs";
import {voiceIntent,wake,joinSpeechParts} from "./intents.mjs";
import {matchRecording} from "./speech.mjs";
import {shape} from "./chords.mjs";
const pc=name=>"C D EF G A B".indexOf(name[0])+(name[1]==="#"?1:name[1]==="b"?-1:0);
const sets={"":[0,4,7],m:[0,3,7],maj7:[0,4,7,11],m7:[0,3,7,10],7:[0,4,7,10],
  sus4:[0,5,7],sus2:[0,2,7],"7sus4":[0,5,7,10],add9:[0,2,4,7],5:[0,7]};
for(const [name,frets] of Object.entries(fingerings)){
  assert.match(frets,/^[x0-9]{6}$/);
  const [,root,quality,bass]=name.match(/^([A-G][b#]?)([^/]*)(?:\/(.+))?$/);
  const notes=[...frets].flatMap((f,i)=>f==="x"?[]:[([4,9,2,7,11,4][i]+Number(f))%12]);
  assert.equal(notes[0],pc(bass||root),name+" bass");
  const expected=sets[quality].map(n=>(n+pc(root))%12);
  if(bass) expected.push(pc(bass));
  assert.deepEqual(new Set(notes),new Set(expected),name);
}
assert.equal(fingerings[shape("Ab",1)],"320003");
assert.equal(fingerings[shape("Ab",0)],"466544");
assert.equal(fingerings["B13"],undefined);
assert.equal(rhythmFor({sheet:{id:"isophonics_148"}}),null);
assert.equal(rhythmFor({chart:{},guide:{title:"perfect",artist:"ed sheeran"}}),null);
const cmd=text=>voiceIntent(wake(text).rest);
assert.equal(joinSpeechParts(["play Perfect by Ed Sheeran","Sheeran."]),"play Perfect by Ed Sheeran");
assert.equal(joinSpeechParts(["play Perfect by Ed","Ed Sheeran"]),"play Perfect by Ed Sheeran");
assert.equal(joinSpeechParts(["play Bachke Bachke"]),"play Bachke Bachke");
assert.equal(cmd("hey aria play Perfect by Ed Sheeran Sheeran").query,"perfect ed sheeran");
for(const s of ["झिंगाट वाजव","जिंगाट वाजवा","zingat wajav","zhingaat wajav na","jhingat waja v","झिंगाट वाजवून दे"])
  assert.equal(cmd(s).query,"zingaat",s);
for(const s of ["ਮਿੱਟੀ ਦੀ ਖੁਸ਼ਬੂ ਲਾ ਦਿਓ","mitti di khushbu la deo","mitti di khushboo la dio","mitty di khushbu laa deyo"])
  assert.equal(cmd(s).query,"mitti di khushboo",s);
const options=[{title:"Perfect (Remix)",artist:"Ed Sheeran"},{title:"Perfect",artist:"Different singer"},
  {title:"Perfect Ed Sheeran",artist:"Tribute act"},{title:"Perfect",artist:"Ed Sheeran"}];
for(const phrase of ["Hey Aria play Perfect by Ed Sheeran","Aria play perfect bye Ed Sharon",
  "हे आरिया एड शीरन का परफेक्ट बजाओ","हे आरिया प्ले परफेक्ट बाय एड शीरन","एड शीरनचे परफेक्ट वाजव"]){
  const request=cmd(phrase);
  assert.equal(request.query,"perfect ed sheeran",phrase);
  assert.equal(matchRecording(request.query,options,request),options[3]);
  assert.equal(matchRecording(request.query,options.slice(0,3),request),null);
}
for(const s of ["play um uh","play perfect by","play [inaudible]","play something else","play perfect by someone"])
  assert.equal(cmd(s).type,"unclear",s);
console.log(Object.keys(fingerings).length,"diagrams verified for string pitches and bass. Voice matching and unclear input passed.");
