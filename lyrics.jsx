import React, { useEffect, useRef, useState } from "react";
import { X, Minus, Plus, Languages } from "lucide-react";
import GuitarPanel from "./Guitar";
import {practice, score, shape, songGuide, lyricSection, lineKey} from "./chords.mjs";

const languages = {en:"English", hi:"हिन्दी", pa:"ਪੰਜਾਬੀ", es:"Español", fr:"Français", ur:"اردو", bn:"বাংলা", ta:"தமிழ்", te:"తెలుగు"};
function script(text) {
  for (const [id, re] of Object.entries({hi:/[ऀ-ॿ]/,pa:/[਀-੿]/,ur:/[؀-ۿ]/,bn:/[ঀ-৿]/,ta:/[஀-௿]/,te:/[ఀ-౿]/}))
    if (re.test(text)) return id;
  return "en";
}
const cache = new Map();
async function translateLine(line, pair, signal) {
  const key = pair + ":" + line;
  if (cache.has(key)) return cache.get(key);
  if (new TextEncoder().encode(line).length > 500) throw Error();
  const params = new URLSearchParams({q:line, langpair:pair});
  const r = await fetch("https://api.mymemory.translated.net/get?" + params, {
    signal:AbortSignal.any([signal, AbortSignal.timeout(10000)]), referrerPolicy:"no-referrer"
  });
  const json = await r.json();
  const value = json.responseData?.translatedText?.trim();
  if (!r.ok || Number(json.responseStatus)!==200 || !value || json.quotaFinished) throw Error();
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key,value);
  return value;
}

async function fetchLyrics(track, signal) {
  const q = new URLSearchParams({
    id: track.video || (track.quality==="Audius" ? "" : track.audioId || ""),
    title: track.title || "",
    artist: track.artist || "",
    duration: String(Math.round(track.duration || 0)),
  });
  const r = await fetch("/api/lyrics?" + q, { signal });
  const d = r.ok ? await r.json() : { none: true };
  if (d.synced) d.synced = d.synced.filter((l, i, a) => l.text || (a[i - 1] && a[i - 1].text));
  return d;
}

/** Lyrics on the Walkman's screen. Follows the song; tap a line to go there. */
export function ScreenLyrics({ track, clock, seek }) {
  const [data, setData] = useState({ loading: true }), [active, setActive] = useState(-1);
  const box = useRef(), touched = useRef(0);
  const offset = Number(localStorage.getItem("lyricsOffset:" + track.id)) || 0;
  useEffect(() => {
    setData({ loading: true });
    setActive(-1);
    if (!track.id) return setData({ none: true });
    const c = new AbortController();
    fetchLyrics(track, c.signal).then(setData, (e) => e.name !== "AbortError" && setData({ none: true, failed: true }));
    return () => c.abort();
  }, [track.id]);
  useEffect(() => {
    if (!data.synced?.length) return;
    let frame;
    const view = box.current.ownerDocument.defaultView; // the mini Walkman's own window runs while ARIA is minimized
    const tick = () => {
      const now = clock() + 0.2 - offset;
      setActive(data.synced.findLastIndex((l) => l.t <= now));
      frame = view.requestAnimationFrame(tick);
    };
    tick();
    return () => view.cancelAnimationFrame(frame);
  }, [data, offset]);
  useEffect(() => {
    const view = box.current, line = view?.children[Math.max(0, active)];
    if (!data.synced || !line || Date.now() - touched.current < 3500) return;
    view.scrollTo({ top: line.offsetTop - (view.clientHeight - line.clientHeight) / 2, behavior: "smooth" });
  }, [active, data]);
  const hold = () => (touched.current = Date.now());
  return (
    <div className={"screen-lyrics" + (data.synced ? " synced" : "")} ref={box} onWheel={hold} onTouchMove={hold} role="region" aria-label="Lyrics" tabIndex={0}>
      {data.synced?.length ? data.synced.map((l, i) => (
        <p key={i} className={i === active ? "on" : ""} onClick={() => { touched.current = 0; seek(Math.max(0, l.t + offset)); }}>{l.text || "♪"}</p>
      )) : data.plain ? data.plain.split("\n").map((l, i) => <p key={i}>{l || "\u00a0"}</p>)
        : <p className="note">{data.loading ? "Finding lyrics…" : data.failed ? "Couldn't reach the lyrics service." : "No lyrics available for this song."}</p>}
    </div>
  );
}

// Time-synced lyrics, Apple Music / YouTube Music style: the current line is
// highlighted and kept centred, tap any line to jump there.
export default function Lyrics({ track, clock, seek, playing, close, guitar, recording, duration, playPractice, playTimed }) {
  const study = track?.id === practice.id;
  const [practiceCapo,setPracticeCapo] = useState(0);
  const [reference,setReference] = useState(null);
  const guide = guitar && !study ? songGuide(track,recording) : null;
  const inlineGuide = guitar && reference?.recording === recording && reference?.guide;
  function sectionLabel(i) {
    const section = sections[i];
    if (!section) return null;
    return <div className="chord-section">
      <small>{section.name} · Untimed</small>
      {section.chords.map(c=>shape(c,reference.capo)).join(" · ")}
    </div>;
  }
  const [data, setData] = useState({ loading: true }),
    [active, setActive] = useState(-1),
    box = useRef(),
    lines = useRef([]),
    userScroll = useRef(0),
    key = "lyricsOffset:" + (track?.id || ""),
    [offset, setOffset] = useState(0),
    offsetRef = useRef(0);
  offsetRef.current = offset;
  const [options, setOptions] = useState(false);
  const [pair, setPair] = useState("");
  const [translated, setTranslated] = useState(new Map());
  const [progress, setProgress] = useState("");
  const originals = React.useMemo(() => data.synced?.map(l=>l.text) || data.plain?.split("\n") || [], [data]);
  const sections = React.useMemo(() => {
    if (!inlineGuide) return [];
    if (inlineGuide.lines) return originals.map(line=>inlineGuide.lines.get(lineKey(line || "")));
    let last;
    return originals.map((line,i) => {
      const section = lyricSection(guide,line || "", originals[i+1]);
      // A section opening may also match the next line after a split.
      if (!section || (last?.section === section && i === last.index+1)) return null;
      last = {section,index:i};
      return section;
    });
  }, [originals, inlineGuide, guide]);
  const source = script(originals.join(" "));
  useEffect(() => {
    setTranslated(new Map());
    setProgress("");
    if (!pair || !originals.length) return;
    const controller = new AbortController();
    const queue = [...new Set(originals.filter(line=>line?.trim()))];
    const total = queue.length;
    let failed = 0, done = 0;
    async function worker() {
      while (queue.length && !controller.signal.aborted && failed < 3) {
        const text = queue.shift();
        try {
          const out = await translateLine(text,pair,controller.signal);
          if (controller.signal.aborted) return;
          setTranslated(prev => new Map(prev).set(text,out));
        } catch {
          if (controller.signal.aborted) return;
          failed++;
        }
        setProgress("Translating " + (++done) + " / " + total);
      }
    }
    setProgress("Translating…");
    Promise.all([worker(),worker()]).then(()=>{
      if (!controller.signal.aborted) setProgress(failed ? "Some translations unavailable" : "");
    });
    return () => controller.abort();
  }, [pair, originals]);
  useEffect(() => setOffset(Number(localStorage.getItem(key)) || 0), [key]);
  function nudge(d) {
    const v = Math.round((offset + d) * 10) / 10;
    setOffset(v);
    if (v) localStorage.setItem(key, String(v));
    else localStorage.removeItem(key);
  }

  useEffect(() => {
    setData({ loading: true });
    setPair("");
    setOptions(false);
    setActive(-1);
    if (study && guitar) {
      setData({measures:true,synced:score.map(row=>({t:row.start,text:row.chord}))});
      return;
    }
    if (!track?.id || study) {
      setData({ none: true });
      return;
    }
    const c = new AbortController();
    fetchLyrics(track, c.signal)
      .then(setData)
      .catch((e) => e.name !== "AbortError" && setData({ none: true, failed: true }));
    return () => c.abort();
  }, [track?.id, study && guitar]);

  // Follow playback with requestAnimationFrame for smooth, exact timing.
  useEffect(() => {
    const synced = data.synced;
    if (!synced?.length) return;
    let frame,
      last = -2;
    const tick = () => {
      const now = clock() + (data.measures ? 0 : 0.2 - offsetRef.current);
      let i = -1;
      while (i + 1 < synced.length && synced[i + 1].t <= now) i++;
      if (i !== last) {
        last = i;
        setActive(i);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [data]);

  useEffect(() => {
    const el = lines.current[Math.max(0, active)];
    const view = box.current;
    if (!el || !view || Date.now() - userScroll.current < 3500) return;
    view.scrollTo({
      top: el.offsetTop - view.clientHeight * 0.38 + el.clientHeight / 2,
      behavior: "smooth",
    });
  }, [active, data, translated, inlineGuide, reference?.capo]);

  const art = (track?.cover || "").replace(/=w\d+-h\d+/, "=w800-h800");
  return (
    <div className={"lyrics-view" + (guitar ? " with-guitar" : "")}>
      <div className="lyric-tools">
        {!data.measures && originals.length > 0 && <button aria-expanded={options} onClick={() => setOptions(!options)}>
          <Languages size={17}/> {pair ? languages[pair.split("|")[1]] : "Translate"}
        </button>}
        <button aria-label="Close lyrics" onClick={close}><X size={18}/></button>
        {options && <form onSubmit={e=>{
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const from=values.get("from"), to=values.get("to");
          setPair(from===to ? "" : from+"|"+to);
          setOptions(false);
        }}>
          {["from","to"].map((name,i)=><label key={name}>{i?"Translate to":"Original language"}
            <select name={name} defaultValue={pair.split("|")[i] || (i ? (source==="en"?"hi":"en") : source)}>
              {Object.entries(languages).map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select></label>)}
          <small>Translate sends this song’s lyrics to MyMemory. Originals stay visible.</small>
          <button type="submit" className="primary">Translate</button>
          {pair && <button type="button" onClick={()=>{setPair(""); setOptions(false)}}>Original only</button>}
        </form>}
        {progress && <small role="status">{progress}</small>}
      </div>
      <div className="lyrics-side">
        {guitar ? <GuitarPanel key={recording || track.id} track={track} recording={recording} practice={study}
          guide={guide} onGuide={setReference} originals={originals}
          duration={duration} clock={clock} playPractice={playPractice} playTimed={playTimed} onCapo={setPracticeCapo}/> :
          <img src={art || track?.cover} alt="" onError={(e) => (e.currentTarget.src = track?.cover)} />}
        <strong>{track?.title}</strong>
        <small>{track?.artist}</small>
        {data.source && <span className="lyrics-source">Lyrics · {String(data.source).replace(/^Source:\s*/, "")}</span>}
        {data.synced && !data.measures && (
          <div className="lyrics-timing">
            <span>Timing</span>
            <button aria-label="Lyrics earlier" title="Show lyrics earlier" onClick={() => nudge(-0.5)}>
              <Minus />
            </button>
            <code>{(offset > 0 ? "+" : "") + offset.toFixed(1)}s</code>
            <button aria-label="Lyrics later" title="Show lyrics later" onClick={() => nudge(0.5)}>
              <Plus />
            </button>
          </div>
        )}
        {data.estimated && (
          <small className="lyrics-hint">
            This is a video version, so the timing is estimated. Use − / + if the lyrics run early or late.
          </small>
        )}
      </div>
      <div
        className={"lyrics-lines" + (data.synced ? " synced" : "")}
        ref={box}
        onWheel={() => (userScroll.current = Date.now())}
        onTouchMove={() => (userScroll.current = Date.now())}
      >
        {data.loading && <p className="lyrics-note">Finding lyrics…</p>}
        {data.none && (
          <p className="lyrics-note">
            {study ? "Instrumental · Four beats per chord" : data.failed ? "Couldn't reach the lyrics service." : "No lyrics available for this song."}
          </p>
        )}
        {data.synced?.map((l, i) => (
          <React.Fragment key={i}>
          {sectionLabel(i)}
          <p
            ref={(el) => (lines.current[i] = el)}
            className={i === active ? "on" : i < active ? "past" : ""}
            onClick={() => {
              userScroll.current = 0;
              seek(Math.max(0, l.t + (data.measures ? 0 : offset)));
            }}
          >
            {data.measures ? <><small className="measure-number">Bar {i+1}</small>{shape(l.text,practiceCapo)}</> : l.text || "♪"}
            {translated.has(l.text) && <span dir="auto">{translated.get(l.text)}</span>}
          </p>
          </React.Fragment>
        ))}
        {!data.synced && data.plain && (
          <div className="plain">
            <p className="lyrics-note">These lyrics aren't time-synced.</p>
            {data.plain.split("\n").map((l, i) => (
              <React.Fragment key={i}>{sectionLabel(i)}
              <p>{l || "\u00a0"}{translated.has(l) && <span dir="auto">{translated.get(l)}</span>}</p></React.Fragment>
            ))}
          </div>
        )}
        <div className="lyrics-pad" />
      </div>
    </div>
  );
}
