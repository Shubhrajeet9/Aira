import React, {useEffect, useRef, useState} from "react";
import {Guitar, Play, Upload, Trash2} from "lucide-react";
import {get, set, del} from "idb-keyval";
import {intervalAt, lineKey, parseChart, parseUntimed, score, shape} from "./chords.mjs";
import {loadLibrary,matchLibrary,timedOption} from "./chord-lookup.mjs";
import {GuitarTools} from "./GuitarTools";

function Credit({item}) {
  return <small className="chord-credit">
    <a href={item.url} target="_blank" rel="noopener noreferrer">{item.source} ↗</a>
    {item.id} · <a href="/CHORDS.md" target="_blank" rel="noopener noreferrer">Credits</a>
    {" · "}<a href={item.license} target="_blank" rel="noopener noreferrer">
      {item.rows ? "CC BY-NC-SA 4.0" : "CC BY 4.0"}
    </a>
  </small>;
}

function SongSheet({item,capo}) {
  const render = c => !c ? "…" : c==="N" ? "Rest" : shape(c,capo);
  const chords = item.groups.flatMap(([,seq])=>seq);
  const unique = [...new Set(chords.filter(c=>c && c!=="N"))];
  return <div className="guitar-guide">
    <strong>Untimed chords</strong>
    <small>Song reference only · No lyric timing</small>
    <div className="chord-palette">{unique.map(c=><b key={c}>{render(c)}</b>)}</div>
    <details className="chord-order" open>
      <summary>Chord sequence</summary>
      {item.groups.map(([name,seq],i)=><p key={i}>
        {name && name!=="silence" && <small>{name}</small>}
        {seq.map(render).join(" · ")}
      </p>)}
    </details>
    {chords.includes(null) && <small>… indicates an unavailable chord.</small>}
    <Credit item={item}/>
  </div>;
}

export default function GuitarPanel({track, recording, duration, clock, playPractice, playTimed, practice, onCapo, guide, onGuide, originals}) {
  const key = "guitar:v1:" + recording;
  const [savedChart, setChart] = useState(practice ? {rows:score} : null);
  const [library, setLibrary] = useState(null);
  const [offline, setOffline] = useState(false);
  const [capo, setCapo] = useState(() => {
    const saved = Number(localStorage.getItem(key));
    return Number.isInteger(saved) && saved >= 0 && saved <= 11 ? saved : 0;
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [custom,setCustom] = useState(null);
  const matches = sheet => originals.some(line=>sheet.lines.has(lineKey(line || "")));
  const [loading, setLoading] = useState(!practice && !!recording);
  const [position, setPosition] = useState({index:0, active:false});
  const input = useRef();
  useEffect(()=>{
    if (!recording || practice || savedChart || custom || loading) return;
    let live=true;
    loadLibrary().then(data=>{if(live) setLibrary(data);})
      .catch(()=>{if(live) setOffline(true);});
    return ()=>{live=false;};
  },[recording,practice,savedChart,custom,loading]);
  const result=React.useMemo(()=>library && !practice ?
    matchLibrary(track,recording,duration,...library) : {},
    [library,practice,track.artist,track.title,track.album,track.audioId,recording,duration]);
  const chart=savedChart || (custom ? null : result.timed);
  const sheet=!guide && result.guide;
  const version=timedOption(track,recording,library?.[1]);
  const checking=loading || (!chart && !custom && !guide && recording && !library && !offline);
  useEffect(() => {
    onGuide((custom || guide) && !loading && !chart ? {guide:custom || guide,recording,capo} : null);
  }, [guide,custom,loading,chart,capo,recording,onGuide]);
  useEffect(() => { if (practice) onCapo(capo); }, [practice, capo, onCapo]);
  useEffect(() => {
    if (practice || !recording) return;
    let live = true;
    get(key).then(saved => {
      if (!live || !saved) return;
      if (saved.untimed) {
        setCustom({...parseUntimed(saved.text),name:saved.name});
        return;
      }
      setChart({rows:parseChart(saved.text, duration), name:saved.name});
    }).catch(() => {
      if (live) {
        setChart(null);
        setError("Couldn’t load a matching chart for this recording.");
      }
    }).finally(() => { if (live) setLoading(false); });
    return () => {live = false;};
  }, [key, practice, duration]);

  // Read the audio clock directly, including seeks, pauses and instrumental gaps.
  useEffect(() => {
    if (!chart) return;
    let frame, previous;
    function tick() {
      const seconds = clock();
      const index = intervalAt(chart.rows, seconds);
      const active = chart.rows[index]?.start <= seconds;
      if (previous !== index * 2 + Number(active)) {
        previous = index * 2 + Number(active);
        setPosition({index,active});
      }
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [chart,clock]);

  async function read(file) {
    if (!file) return;
    setError("");
    try {
      if (file.size > 512000) throw Error("Choose a chart smaller than 500 KB.");
      const text = await file.text();
      if (/\.(cho|chordpro)$/i.test(file.name)) {
        const sheet = parseUntimed(text);
        if (!matches(sheet)) throw Error("No matching lyric lines. Check the lyrics and recording.");
        setPending({text,name:file.name,untimed:true,sheet});
        return;
      }
      const rows = parseChart(text, duration);
      setPending({text, rows, name:file.name});
    } catch (e) {setError(e.message);}
  }
  async function save(data) {
    try {
      if (data) {
        if (!data.untimed) parseChart(data.text,duration);
        await set(key, {text:data.text, name:data.name, untimed:data.untimed});
      }
      else await del(key);
      setChart(data?.untimed ? null : data);
      setCustom(data?.untimed ? {...data.sheet,name:data.name} : null);
      setPending(null);
      setError("");
    } catch {setError("Couldn’t update the chart in this browser.");}
  }
  const current = position.active && chart?.rows[position.index];
  const next = chart?.rows[position.index + Number(position.active)];
  const display = row => !row.chord ? "—" : row.chord === "N" ? "Rest" : shape(row.chord,capo);
  return (
    <section className="guitar-panel" aria-label="Guitar chords">
      <div className="guitar-heading">
        <Guitar/> Guitar chords
        {(chart || guide || custom || sheet) && <select aria-label="Capo fret" value={capo} onChange={e=>{
          setCapo(Number(e.target.value));
          localStorage.setItem(key,e.target.value);
        }}>
          <option value="0">No capo</option>
          {Array.from({length:11},(_,i)=><option key={i} value={i+1}>Capo · fret {i+1}</option>)}
        </select>}
      </div>
      {checking ? <small>Checking this recording…</small> : pending ? (
        <div className="guitar-actions">
          <span>Use {pending.name} for this recording? {pending.untimed ? "Untimed chords appear only above matching lines." : "Confirm the timings match."} ARIA can’t verify imported charts.</span>
          <button onClick={()=>save(pending)}>Use chart</button>
          <button onClick={()=>setPending(null)}>Cancel</button>
        </div>
      ) : chart ? (
        <>
          <div className="guitar-changes">
            <div><small>Play now</small><strong data-testid="current-chord">{current ? display(current) : "—"}</strong></div>
            <div><small>Up next</small><strong>{next ? display(next) : "—"}</strong></div>
            {capo > 0 && current?.chord && current.chord !== "N" &&
              <div><small>Sounds as</small><strong>{current.chord}</strong></div>}
          </div>
          <div className="guitar-source">
            {chart.id ? <Credit item={chart}/> : <small>{practice ? "Original score · 84 BPM" : "Your chart · " + chart.name}</small>}
            {!practice && !chart.id && <button aria-label="Remove chord chart" title="Remove chord chart" onClick={()=>save(null)}><Trash2/></button>}
            {chart.id && <button onClick={()=>input.current.click()}>Import chart</button>}
          </div>
        </>
      ) : (
        <>
          {custom ? <div className="guitar-guide">
            <strong>Untimed chords</strong>
            <small>{matches(custom) ? "Your chart · " + custom.name : "No matching lyrics available for your chart."}</small>
            <button onClick={()=>save(null)}>Remove chord chart</button>
          </div> : guide ? <div className="guitar-guide">
            <strong>Untimed chords</strong>
            <small>Section patterns only. Follow the lyrics for your place.</small>
            {guide.sections.map(section=><div key={section.name}>
              <small>{section.name}</small>
              <b>{section.chords.map(c=>shape(c,capo)).join(" · ")}</b>
            </div>)}
            <a href={guide.url} target="_blank" rel="noopener noreferrer">{guide.source} ↗</a>
          </div> : sheet ? <SongSheet item={sheet} capo={capo}/> :
            <span role="status">{!recording ? "Play a song to check for timed chords." :
              offline ? "Couldn’t load the chord library." : result.reason || "No verified chords available for this recording."}</span>}
          <div className="guitar-actions">
            {recording && duration > 1 && <button onClick={()=>input.current.click()}><Upload/>Import chart</button>}
            
          </div>
          {recording && !guide && !custom && !sheet && <small>Timed .lab or .txt · <code>0 4 Am</code><br/>Untimed .cho · <code>[Am]Lyric line</code></small>}
        </>
      )}
      {!checking && !pending && recording && <GuitarTools
        chart={chart} current={current?.chord} capo={capo} custom={custom} guide={guide} sheet={sheet}/>}
      {playTimed && version && !pending && !chart && !custom && <div className="guitar-actions">
        <button onClick={()=>playTimed(version)}><Play/>Play timed version</button>
        <small>CASD · {Math.floor(version.duration/60)}:{String(Math.floor(version.duration%60)).padStart(2,"0")} · Different recording</small>
      </div>}
      {recording && !practice && <a className="ug-search" target="_blank" rel="noopener noreferrer"
        href={"https://www.ultimate-guitar.com/search.php?search_type=title&value="+encodeURIComponent(track.artist+" "+track.title)}>
        Search Ultimate Guitar ↗
      </a>}
      <input hidden type="file" accept=".lab,.txt,.cho,.chordpro" ref={input} onChange={e=>{
        read(e.target.files[0]);
        e.target.value="";
      }}/>
      {error && <span role="alert">{error}</span>}
    </section>
  );
}
