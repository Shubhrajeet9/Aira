// Only local, attributed sources. Do not send listening history to search sites.
const normalize = s => String(s || "").normalize("NFKC").toLowerCase()
  .replace(/&/g," and ").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const edition = s => normalize(s).replace(/ (?:\d{4} )?remaster(?:ed)?(?: \d{4})?$/,"");
const artistKey = s => normalize(s).replace(/^the /,"");
const variant = /\b(live|concert|remix|instrumental|demo|unplugged|acoustic|karaoke|sped up|slowed|radio edit|alternate take|re recorded|cover version)\b/;
export function timedOption(track,recording,casd) {
  if (!casd || !recording || (track.audioId && recording!=="yt:"+track.audioId)) return null;
  const options=casd.records.filter(item=>artistKey(item.artist)===artistKey(track.artist) &&
    edition(item.title)===edition(track.title));
  if (options.length!==1 || recording==="yt:"+options[0].video) return null;
  return options[0];
}
const versionError = "No verified chart for this version.";
const ambiguous = "Several charts match. The recording is ambiguous.";
const sources = {
  billboard:"McGill Billboard", isophonics:"Isophonics", "rock-corpus":"Rock Corpus",
  "robbie-williams":"Robbie Williams corpus", uspop2002:"USPop2002", "rwc-pop":"RWC Pop",
  casd:"Chordify CASD · Guitar A1"
};
function credit(entry, dataset) {
  return {source:"ChoCo · "+sources[entry.id.split("_")[0]], url:dataset.source,
    license:dataset.license, id:entry.id, album:entry.album};
}
export function matchLibrary(track, recording, duration, library, casd) {
  const title=edition(track.title), artist=artistKey(track.artist), album=edition(track.album);
  if (!artist || !title || !recording) return {};
  if (track.audioId && recording!=="yt:"+track.audioId) return {reason:versionError};
  const matches = item => artistKey(item.artist)===artist && edition(item.title)===title;
  const exact=casd.records.filter(item=>item.video && "yt:"+item.video===recording);
  if (exact.length) {
    const item=exact[0];
    if (exact.length>1) return {reason:ambiguous};
    if (!matches(item) || !(Math.abs(duration-item.duration)<=1)) return {reason:versionError};
    const rows=item.intervals.map(([start,end,chord])=>({start,end,chord}));
    return {timed:{...credit(item,casd),rows}};
  }
  if (variant.test(album) || variant.test(title)) return {reason:versionError};
  const candidates=library.records.filter(matches);
  if (!candidates.length) return {};
  const comparable=candidates.filter(item=>!variant.test(edition(item.album)) &&
    !variant.test(edition(item.title)) && item.duration);
  // A conflicting recorded version must not fall through to a generic score.
  let eligible = comparable.length ? comparable.filter(item=>
    duration>1 && Math.abs(item.duration-duration)<=Math.min(6,Math.max(3,duration*.015))
  ) : candidates.filter(item=>!item.duration && item.id.startsWith("rock-corpus_"));
  if (!eligible.length) return {reason:versionError};
  const sameAlbum=eligible.filter(item=>album && edition(item.album)===album);
  if (sameAlbum.length) eligible=sameAlbum;
  if (eligible.length!==1) return {reason:ambiguous};
  const item=eligible[0];
  return {guide:{...credit(item,library),groups:item.groups}};
}

let index;
export function loadLibrary(){
  if (!index) index=Promise.all(["choco","casd"].map(async name=>{
    const response=await fetch("/"+name+".json",{signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw Error("Chord library unavailable");
    return response.json();
  })).catch(error=>{ index=null; throw error; });
  return index;
}
