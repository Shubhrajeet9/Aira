// media.py generates public/1.wav from this exact four-bar score.
export const practice = {
  id: "aria:practice:84", title: "Seventh Chords", artist: "ARIA · Guitar practice",
  quality: "WAV", cover: "/1.jpg", src: "/1.wav", duration: 96 * 60 / 84,
};
export const score = Array.from({length:24}, (_, i) => ({
  start: i * 240 / 84, end: (i+1) * 240 / 84,
  chord: ["Fmaj7","Cmaj7","Dmaj7","Bbmaj7"][i % 4],
}));

const names = ["C","Db","D","Eb","E","F","F#","G","Ab","A","Bb","B"];
const notes = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const label = /^([A-G][b#]?)(maj7|maj9|maj13|maj|m7b5|mMaj7|m6|m7|m9|m11|m13|m|5|6|7|9|11|13|sus2|sus4|7sus4|dim7|dim|aug|add9|7b5|7#5|7b9|7#9)?(?:\/([A-G][b#]?))?$/;

export function shape(chord, capo) {
  if (!capo || chord === "N") return chord;
  const [,root,quality="",bass] = chord.match(label);
  function down(note) {
    const accidental = note[1] === "b" ? -1 : note[1] === "#" ? 1 : 0;
    return names[(notes[note[0]] + accidental - capo + 24) % 12];
  }
  return down(root) + quality + (bass ? "/" + down(bass) : "");
}

// Timed LAB intervals are half-open. A gap has no implied chord.
export function parseChart(text, duration) {
  const rows = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\S+)$/.exec(line);
    const start = Number(match?.[1]), end = Number(match?.[2]);
    const chord = match?.[3].replaceAll("♭","b").replaceAll("♯","#")
      .replace(/^([A-G][b#]?):(maj|min|dim|aug|sus)/, "$1$2").replace("min","m");
    if (!match || !Number.isFinite(end) || start < (rows.at(-1)?.end ?? 0) ||
        end <= start || end > duration + 0.5 || (chord !== "N" && !label.test(chord)))
      throw Error("Check timing or chord on line " + (index+1) + ".");
    rows.push({start,end,chord});
  }
  if (!rows.some(row => row.chord !== "N")) throw Error("No playable chords in this chart.");
  return rows;
}

export function intervalAt(rows, seconds) {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].end <= seconds) lo = mid+1;
    else hi = mid;
  }
  return lo;
}

// Section patterns in concert pitch. No timestamps or chord-to-word alignment.
const guides = [{
  title:"perfect", artist:"ed sheeran",
  source:"National Guitar Academy",
  url:"https://nationalguitaracademy.com/songs/perfect-chords/",
  sections:[
    {name:"Verse", chords:["Ab","Fm","Db","Eb"], anchor:/^(?:well )?i found a (?:love for me|woman)\b/},
    {name:"Pre-chorus", chords:["Ab","Fm","Db","Ebsus4","Eb"], anchor:/^(?:(?:cos|cause|because) )?we (?:were|are) (?:just|still) kids\b/},
    {name:"Chorus", chords:["Fm","Db","Ab","Eb"], anchor:/^(?:\w+ )?baby i m dancin(?:g)?\b/},
  ],
}];

export function songGuide(track,recording) {
  if (!recording || (track.audioId && recording !== "yt:"+track.audioId)) return null;
  const normalize = s => s?.trim().replace(/\s+/g," ").toLowerCase();
  return guides.find(g=>g.title===normalize(track.title) && g.artist===normalize(track.artist)) ?? null;
}

export function lyricSection(guide,line,following="") {
  if (!line.trim()) return;
  const words=(line+" "+following).toLowerCase().replace(/[^a-z]+/g," ").trim();
  return guide?.sections.find(section=>section.anchor.test(words));
}

// ChordPro subset. Only attach a progression to the same original lyric line.
export const lineKey = text => text.normalize("NFC").trim().toLowerCase().replace(/\s+/g," ");
export function parseUntimed(text) {
  const lines = new Map();
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    if (/^\s*\{(?:capo|transpose)\s*:/i.test(raw))
      throw Error("Use a concert-pitch chart without capo or transpose directives.");
    if (/^\s*\{/.test(raw)) continue;
    const chords = [];
    const words = raw.replace(/\[([^\]]*)\]/g,(_,chord)=>{
      if (!label.test(chord)) throw Error("Check the chord symbols in your chart.");
      chords.push(chord);
      return "";
    });
    const key = lineKey(words);
    if (!key || !chords.length) continue;
    if (lines.has(key) && lines.get(key).chords.join() !== chords.join())
      throw Error("A repeated line has different chords. Use a timed chart instead.");
    lines.set(key,{name:"Your chart",chords});
  }
  if (!lines.size) throw Error("No lyrics with bracketed chords found.");
  return {lines};
}
