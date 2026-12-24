// Smaller windows: what ARIA learned, backup, sending music to another device,
// keyboard shortcuts, and the playback and accessibility settings.
import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, FolderPlus, Minus, Plus, RotateCcw, Share2, Undo2, Upload, X } from "lucide-react";
import { canPickOutput, outputs } from "./playback";

const songCount = (n) => n + (n === 1 ? " song" : " songs");

// ---- what ARIA learned ----

function Learned({ title, items, more, less, forget }) {
  const [all, showAll] = useState(false), most = Math.max(1, ...items.map((a) => Math.abs(a.value)));
  if (!items.length) return null;
  return (
    <section className="learned">
      <h3>{title}</h3>
      {items.slice(0, all ? 100 : 8).map((a) => (
        <div key={a.key}>
          <span><b>{a.name}</b>{a.by && <small>{a.by}</small>}</span>
          <i className={a.value < 0 ? "less" : ""} role="img" aria-label={a.value < 0 ? "Plays less" : "Plays more"} title={a.value < 0 ? "ARIA plays this less" : "ARIA plays this more"}><u style={{ width: Math.max(6, 100 * Math.abs(a.value) / most) + "%" }} /></i>
          <button className="pill round" aria-label={"Play less of " + a.name} title="Play less" onClick={() => less(a)}><Minus /></button>
          <button className="pill round" aria-label={"Play more of " + a.name} title="Play more" onClick={() => more(a)}><Plus /></button>
          <button className="pill round" aria-label={"Forget " + a.name} title="Forget" onClick={() => forget(a)}><X /></button>
        </div>
      ))}
      {items.length > 8 && <button className="pill" onClick={() => showAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </section>
  );
}
export function Taste({ artists, songs, hidden, searches, dial, more, less, forget, unhide, clearSearches, reset }) {
  const empty = !artists.length && !songs.length && !hidden.length && !searches.length;
  return (
    <div className="sheet-scroll">
      <p>{empty ? "Nothing yet. ARIA learns from what you finish, repeat, skip early and like." : "ARIA uses this to choose your radio and mixes. It stays on this device. Your likes, playlists and history are separate."}</p>
      <div className="between dial-row">Familiar{dial}Explore</div>
      <Learned title="Artists" items={artists} more={more} less={less} forget={forget} />
      <Learned title="Songs" items={songs} more={more} less={less} forget={forget} />
      {hidden.length > 0 && <section className="learned"><h3>Never recommended</h3>
        {hidden.map((a) => <div key={a.key}><span><b>{a.name}</b><small>{a.kind}</small></span><button className="pill" onClick={() => unhide(a.key)}>Allow again</button></div>)}</section>}
      {searches.length > 0 && <section className="learned"><h3>Recent searches</h3><p>{searches.join(", ")}</p><button className="pill" onClick={clearSearches}>Clear searches</button></section>}
      {!empty && <button className="pill danger" onClick={reset}><RotateCcw />Reset everything ARIA learned</button>}
    </div>
  );
}

// ---- backup ----

export function Backup({ make, read, restore, notify }) {
  const input = useRef(), [found, setFound] = useState(null);
  function download() {
    const link = document.createElement("a"), url = URL.createObjectURL(new Blob([make()], { type: "application/json" }));
    link.href = url;
    link.download = `ARIA backup ${new Date().toLocaleDateString("en-CA")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return (
    <div className="sheet-scroll">
      <p>A backup holds your likes, playlists, smart playlists, history and what ARIA learned. Use it to move your library to another browser, your phone or ARIA for Windows. Songs from Local Files aren't in it: copy those files yourself.</p>
      <div className="tool-row">
        <button className="primary" onClick={download}><Download />Save a backup</button>
        <button className="pill" onClick={() => input.current.click()}><Upload />Restore a backup</button>
      </div>
      <input ref={input} type="file" hidden accept=".json,application/json" onChange={async (e) => {
        const file = e.target.files[0];
        e.target.value = "";
        try { if (file) setFound(read(await file.text())); } catch (error) { setFound(null); notify(error.message); }
      }} />
      {found && <section className="found">
        <h3>Backup from {new Date(found.saved).toLocaleDateString(undefined, { dateStyle: "long" })}</h3>
        <p>{songCount(found.data.likes.length)} liked, {Object.keys(found.data.lists).length} playlists, {Object.keys(found.data.smart).length} smart playlists. They're added to what you have here; nothing is removed.</p>
        <button className="primary" onClick={() => restore(found.data)}><Check />Add to my library</button>
      </section>}
    </div>
  );
}

// ---- another device ----

export function ShareLink({ link, note, title, notify }) {
  const [code, setCode] = useState(null);
  useEffect(() => {
    let on = true;
    // A code with too many songs is too fine for a phone's camera.
    if (link.count && link.url.length < 700) import("qrcode-generator").then(({ default: qr }) => {
      const q = qr(0, "L");
      q.addData(link.url);
      q.make();
      const n = q.getModuleCount();
      let d = "";
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
      if (on) setCode({ n, d });
    }).catch(() => {});
    return () => { on = false; };
  }, [link.url]);
  if (!link.count) return <div className="sheet-scroll"><p>Only songs from YouTube Music can be sent. Files on this device stay on it.</p></div>;
  return (
    <div className="sheet-scroll share">
      {code && <svg viewBox={`-3 -3 ${code.n + 6} ${code.n + 6}`} role="img" aria-label="QR code for this link" shapeRendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff" /><path d={code.d} fill="#000" /></svg>}
      <p>{note}</p>
      <div className="tool-row">
        <button className="primary" onClick={() => navigator.clipboard.writeText(link.url).then(() => notify("Link copied"), () => notify("Your browser didn't allow copying."))}><Copy />Copy link</button>
        {navigator.share && <button className="pill" onClick={() => navigator.share({ title, url: link.url }).catch(() => {})}><Share2 />Share</button>}
      </div>
      <small>The link holds only the song list{title ? " and playlist name" : ""}. Anyone with it can see those.</small>
    </div>
  );
}
export function Incoming({ link, songs, existing, accept, close }) {
  const fresh = existing ? songs.filter((a) => !existing.includes(a.id)).length : songs.length;
  return (
    <div className="sheet-scroll">
      {!songs.length ? <p>These songs couldn't be found on YouTube Music right now. Open the link again later.</p> : link.kind === "queue"
        ? <p><b>{songs[0].title}</b> by {songs[0].artist}{link.at > 5 ? `, from ${Math.floor(link.at / 60)}:${String(link.at % 60).padStart(2, "0")}` : ""}{songs.length > 1 ? `, then ${songCount(songs.length - 1)} more` : ""}. This replaces the queue on this device.</p>
        : <p>{existing ? (fresh ? `You already have a playlist called “${link.name}”. ${songCount(fresh)} would be added to it.` : `You already have every song in “${link.name}”.`) : `“${link.name}” has ${songCount(songs.length)}: ${songs.slice(0, 3).map((a) => a.title).join(", ")}${songs.length > 3 ? " and more" : ""}.`}</p>}
      {songs.length > 0 && songs.length < link.ids.length && <p>{songCount(link.ids.length - songs.length)} couldn't be found.</p>}
      <div className="tool-row">
        {songs.length > 0 && (link.kind === "queue" || fresh > 0) && <button className="primary" autoFocus onClick={accept}>{link.kind === "queue" ? "Play here" : existing ? "Add the new songs" : "Add playlist"}</button>}
        <button className="pill" onClick={close}>{songs.length > 0 && (link.kind === "queue" || fresh > 0) ? "Not now" : "Close"}</button>
      </div>
    </div>
  );
}

// ---- shortcuts ----

const KEYS = [["Space", "Play or pause"], ["← →", "Back or forward 5 seconds (with Shift, 10)"], ["N", "Next song"], ["P", "Previous song"], ["M", "Mute"], ["L", "Like this song"], ["Q", "Up next"], ["/ or Ctrl K", "Search"], ["Esc", "Close or go back"], ["Alt A", "Talk to ARIA (in a browser)"], ["?", "This list"]];
export function Shortcuts({ on, setOn }) {
  return (
    <div className="sheet-scroll">
      <dl className="keys">{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
      <Switch label="Single-key shortcuts" note="Turn off N, P, M, L, Q, / and ? if you press them by accident or use voice typing." on={on} set={setOn} />
    </div>
  );
}

// ---- settings ----

export function Switch({ label, note, on, set }) {
  return <section className="aria-settings">
    <label className="aria-toggle"><strong>{label}</strong><input type="checkbox" role="switch" checked={!!on} onChange={(e) => set(e.target.checked)} /></label>
    {note && <p>{note}</p>}
  </section>;
}
export function PlaybackSettings({ prefs, set, notify }) {
  const [found, setFound] = useState([]), change = (next) => set({ ...prefs, ...next });
  useEffect(() => { if (canPickOutput) outputs().then(setFound).catch(() => {}); }, []);
  async function ask() {
    try {
      const list = await outputs(true);
      setFound(list);
      if (!list.length) notify("No other speakers or headphones found.");
    } catch { notify("Your browser shows other speakers only if you allow the microphone. ARIA doesn't record."); }
  }
  return <>
    <Switch label="Even out loudness" note="For songs from Local Files: quiet ones are turned up and loud ones down. YouTube's player doesn't let ARIA do this." on={prefs.even} set={(even) => change({ even })} />
    <section className="aria-settings">
      <label className="aria-toggle"><strong>Crossfade</strong><output>{prefs.blend ? prefs.blend + " seconds" : "Off"}</output></label>
      <input type="range" aria-label="Crossfade seconds" min={0} max={12} step={1} value={prefs.blend} style={{ "--pos": 100 * prefs.blend / 12 + "%" }} onChange={(e) => change({ blend: Number(e.target.value) })} />
      <p>Songs from Local Files overlap with the next one. YouTube allows one song at a time, so those fade out and the next one fades in.</p>
    </section>
    {canPickOutput && <section className="aria-settings">
      <label className="aria-toggle"><strong>Play Local Files on</strong>
        <select value={prefs.output} onChange={(e) => change({ output: e.target.value })}>
          <option value="">Default output</option>
          {prefs.output && !found.some((d) => d.id === prefs.output) && <option value={prefs.output}>{prefs.outputName || "Chosen output"} (not connected)</option>}
          {found.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <p>YouTube songs always use the computer's default output.</p>
      {!found.length && <button className="pill" onClick={ask}>Find other speakers</button>}
    </section>}
  </>;
}
export function AccessSettings({ prefs, set }) {
  return <>
    <Switch label="More contrast" note="Brighter text, clearer edges and calmer backgrounds." on={prefs.contrast} set={(contrast) => set({ ...prefs, contrast })} />
    <Switch label="Less motion" note="Flags stay still and screens change without animation. Also on when your device asks for it." on={prefs.still} set={(still) => set({ ...prefs, still })} />
  </>;
}

// ---- folders and undo ----

export function Folders({ folders, busy, add, reconnect, remove, hiddenCount, showHidden }) {
  return (
    <div className="folders">
      {folders.map((f) => (
        <div key={f.id}>
          <span><b>{f.name}</b><small>{f.state === "ask" ? "Your browser needs your permission again" : f.state === "missing" ? "Not found. Is the drive connected?" : f.state === "ready" ? songCount(f.count) + " · updates by itself" : "Reading…"}</small></span>
          {f.state === "ask" && <button className="pill" onClick={() => reconnect(f.id)}>Allow</button>}
          <button className="pill round" aria-label={"Stop using folder " + f.name} title="Stop using this folder. Your files stay." onClick={() => remove(f.id)}><X /></button>
        </div>
      ))}
      {busy && <p role="status">{busy}</p>}
      {hiddenCount > 0 && <button className="pill" onClick={showHidden}>Show {songCount(hiddenCount)} you removed</button>}
      <button className="pill" disabled={!!busy} onClick={add}><FolderPlus />Add a music folder</button>
    </div>
  );
}
export function UndoToast({ undo, done }) {
  useEffect(() => { const timer = setTimeout(done, 8000); return () => clearTimeout(timer); }, [undo]);
  return <div className="toast undo" role="status"><span>{undo.text}</span><button onClick={() => { undo.run(); done(); }}><Undo2 />Undo</button></div>;
}
