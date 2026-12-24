// The library's tools: search, sort and select; albums; smart playlists;
// duplicates; song details. The rules behind them are in library.mjs.
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCheck, Disc3, Heart, ListPlus, Pencil, Play, Plus, Search, Shuffle, Smartphone, SquareCheck, Trash2, Wand2, X } from "lucide-react";
import { everything, fallbackFor } from "./audio";
import { FIELDS, SORTS } from "./library.mjs";

const songCount = (n) => n + (n === 1 ? " song" : " songs");
export const length = (s) => (s ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "–:––");
export const Art = ({ song, src = song?.cover }) => <img src={src || fallbackFor(song?.id)} alt="" loading="lazy" onError={(e) => { const f = fallbackFor(song?.id); if (e.currentTarget.getAttribute("src") !== f) e.currentTarget.src = f; }} />;

export function SongTools({ text, setText, sort, setSort, picking, setPicking, shown, total, sorts = SORTS, what = "songs" }) {
  return (
    <div className="song-tools">
      <label className="tool-search"><Search />
        <input type="search" value={text} placeholder={"Find in these " + what} aria-label={"Find in these " + what} onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="tool-sort"><span>Sort by</span>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>{sorts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
      </label>
      {setPicking && <button className="pill" aria-pressed={!!picking} onClick={() => setPicking(!picking)}>{picking ? <X /> : <SquareCheck />}{picking ? "Done" : "Select"}</button>}
      {text && <small role="status">{shown} of {total}</small>}
    </div>
  );
}

export function PickBar({ count, total, all, none, lists, queue, like, addTo, edit, remove, removeLabel }) {
  return (
    <div className="pick-bar" role="toolbar" aria-label="Selected songs">
      <strong role="status">{count ? songCount(count) + " selected" : "Select songs below"}</strong>
      <button className="pill" onClick={count === total ? none : all}><CheckCheck />{count === total ? "Clear" : "Select all"}</button>
      {count > 0 && <>
        <button className="pill" onClick={queue}><ListPlus />Add to queue</button>
        <button className="pill" onClick={like}><Heart />Like</button>
        <select className="pill" aria-label="Add to playlist" value="" onChange={(e) => addTo(e.target.value)}>
          <option value="" disabled>Add to playlist…</option>
          {lists.map((name) => <option key={name} value={"=" + name}>{name}</option>)}
          <option value="+">New playlist…</option>
        </select>
        {edit && <button className="pill" onClick={edit}><Pencil />Edit details</button>}
        {remove && <button className="pill danger" onClick={remove}><Trash2 />{removeLabel}</button>}
      </>}
    </div>
  );
}

const where = (a) => (a.local && a.online ? "This device and YouTube Music" : a.local ? "This device" : "YouTube Music");
export function Albums({ albums, open, play }) {
  return (
    <div className="album-grid">
      {albums.map((a) => (
        <div className="album" key={a.id}>
          <button className="album-open" onClick={() => open(a)}>
            <Art song={a.songs[0]} src={a.cover} />
            <b>{a.name}</b><small>{a.artist || "Unknown artist"}</small>
            <small className="album-where">{a.local && <Smartphone aria-label="On this device" />}{a.online && <Disc3 aria-label="From YouTube Music" />}{songCount(a.songs.length)}</small>
          </button>
          <button className="tile-play" aria-label={"Play " + a.name} onClick={() => play(a.songs)}><Play /></button>
        </div>
      ))}
    </div>
  );
}
export function AlbumPage({ album, back, play, find, children }) {
  return (
    <div className="album-page">
      <button className="ghost" onClick={back}><ArrowLeft />All albums</button>
      <div className="album-head">
        <Art song={album.songs[0]} src={album.cover} />
        <div>
          <h2>{album.name}</h2>
          <p>{album.artist} · {songCount(album.songs.length)} · {where(album)}</p>
          <div className="tool-row">
            <button className="primary" onClick={() => play(album.songs)}><Play />Play all</button>
            <button className="pill" onClick={() => play(album.songs, true)}><Shuffle />Shuffle</button>
            {album.online && <button className="pill" onClick={find}><Search />Find the full album</button>}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

const fresh = () => ({ field: "liked", value: "yes" });
export function SmartForm({ start, name: was, taken, moods, loadMoods, loadMood, count, save }) {
  const [name, setName] = useState(was || ""), [list, setList] = useState(start || { match: "all", rules: [fresh()], sort: "", limit: 50 });
  const [error, setError] = useState("");
  useEffect(loadMoods, []);
  const change = (i, rule) => setList({ ...list, rules: list.rules.map((r, n) => (n === i ? rule : r)) });
  function pick(i, field) {
    const f = FIELDS[field];
    change(i, { field, value: f.kind === "choice" ? f.options[0][0] : f.kind === "number" ? f.usual : "" });
  }
  const fits = count(list);
  return (
    <form className="sheet-scroll smart-form" onSubmit={(e) => {
      e.preventDefault();
      const n = name.trim();
      if (!n || (n !== was && taken(n))) return setError(n ? "That name is already used. Choose another." : "Give the playlist a name.");
      if (list.rules.some((r) => String(r.value ?? "").trim() === "")) return setError("Fill in or remove the empty rule.");
      save(n, list);
    }}>
      <label>Name<input name="name" maxLength={60} value={name} autoFocus onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="For example, Songs I forgot" /></label>
      <label>Include songs that fit
        <select value={list.match} onChange={(e) => setList({ ...list, match: e.target.value })}><option value="all">all of these rules</option><option value="any">any of these rules</option></select>
      </label>
      {list.rules.map((r, i) => {
        const f = FIELDS[r.field];
        return (
          <div className="rule" key={i}>
            <select aria-label={"Rule " + (i + 1)} value={r.field} onChange={(e) => pick(i, e.target.value)}>{Object.entries(FIELDS).map(([id, x]) => <option key={id} value={id}>{x.name}</option>)}</select>
            {f.kind === "mood" ? (
              <select aria-label="Mood or genre" value={r.value} onChange={(e) => { change(i, { ...r, value: e.target.value }); loadMood(e.target.value); setError(""); }}>
                <option value="" disabled>{moods ? "Choose…" : "Loading…"}</option>
                {r.value && !moods?.some((g) => g.names.includes(r.value)) && <option>{r.value}</option>}
                {(moods || []).map((g) => <optgroup key={g.title} label={g.title}>{g.names.map((n) => <option key={n}>{n}</option>)}</optgroup>)}
              </select>
            ) : f.kind === "choice" ? (
              <select aria-label={f.name} value={r.value} onChange={(e) => change(i, { ...r, value: e.target.value })}>{f.options.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
            ) : (
              <input aria-label={f.name} type={f.kind === "number" ? "number" : "text"} min={1} max={3650} value={r.value} onChange={(e) => { change(i, { ...r, value: e.target.value }); setError(""); }} />
            )}
            <button type="button" className="pill round" aria-label={"Remove rule " + (i + 1)} title="Remove rule" disabled={list.rules.length === 1} onClick={() => setList({ ...list, rules: list.rules.filter((_, n) => n !== i) })}><X /></button>
          </div>
        );
      })}
      {list.rules.length < 8 && <button type="button" className="pill" onClick={() => setList({ ...list, rules: [...list.rules, fresh()] })}><Plus />Add a rule</button>}
      <div className="rule">
        <label>Sort by<select value={list.sort} onChange={(e) => setList({ ...list, sort: e.target.value })}>{SORTS.map(([id, n]) => <option key={id} value={id}>{id ? n : "As found"}</option>)}</select></label>
        <label>At most<select value={list.limit} onChange={(e) => setList({ ...list, limit: Number(e.target.value) })}>{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} songs</option>)}</select></label>
      </div>
      <p role="status">{error || (fits === null ? "Getting songs from YouTube Music…" : `${songCount(fits)} ${fits === 1 ? "fits" : "fit"} right now. The playlist updates by itself.`)}</p>
      <button className="primary"><Wand2 />{was ? "Save changes" : "Create smart playlist"}</button>
    </form>
  );
}

export function Duplicates({ groups, remove }) {
  return (
    <div className="sheet-scroll">
      <p>{groups.length ? "The best copy of each song is first. Removing one takes it out of ARIA only: your files aren't deleted." : "No duplicate songs among your files."}</p>
      {groups.length > 1 && <button className="pill" onClick={() => remove(groups.flatMap((g) => g.slice(1).map((a) => a.id)))}><CheckCheck />Keep only the best copy of each</button>}
      {groups.map((group) => (
        <section className="dupes" key={group[0].id}>
          <h3>{group[0].title}</h3>
          {group.map((a, i) => (
            <div key={a.id}>
              <span><b>{a.path || a.file?.name || a.title}</b><small>{[i ? "" : "Best copy", a.quality === "Lossless" ? "Lossless" : "Compressed", a.size && (a.size / 1048576).toFixed(1) + " MB", length(a.duration), a.album].filter(Boolean).join(" · ")}</small></span>
              <button className="pill" onClick={() => remove([a.id])}>Remove</button>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

const DETAILS = [["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["albumArtist", "Album artist"], ["genre", "Genre"]];
export function EditDetails({ songs, save, reset }) {
  const one = songs.length === 1 ? songs[0] : null;
  const shared = (key) => (songs.every((a) => (a[key] || "") === (songs[0][key] || "")) ? songs[0][key] || "" : "");
  const fields = one ? DETAILS : DETAILS.slice(1);
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key]) => [key, shared(key)]))), [cover, setCover] = useState("");
  const [found, setFound] = useState(null), begun = useRef(form);
  async function look() {
    setFound("Searching…");
    const known = form.artist && form.artist !== "Unknown artist" ? " " + form.artist : "";
    try {
      const r = await everything((form.title.replace(/[_]+/g, " ").replace(/^\s*\d{1,3}\s*[-.)]\s*/, "").replace(/\[[^\]]*\]|\((official|lyric|audio|video)[^)]*\)/gi, " ") + known).trim());
      const off = (a) => (a.duration && one.duration ? Math.abs(a.duration - one.duration) : 99);
      const list = (r.songs || []).slice(0, 12).map((a, i) => ({ a, i })).sort((x, y) => (off(y.a) <= 3) - (off(x.a) <= 3) || x.i - y.i).slice(0, 5).map(({ a }) => ({ ...a, fits: off(a) <= 3 }));
      setFound(list.length ? list : "Nothing found. Correct the title and try again.");
    } catch { setFound("Search is unavailable right now."); }
  }
  return (
    <form className="sheet-scroll details-form" onSubmit={(e) => {
      e.preventDefault();
      const changed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([k, v]) => v !== begun.current[k] && (k !== "title" || v)));
      save({ ...changed, ...(cover && { cover }) });
    }}>
      <p>{one ? "" : `Changes apply to all ${songs.length} songs. Fields you leave alone stay as they are. `}Your files aren't changed, only how ARIA shows them.</p>
      {fields.map(([key, name]) => <label key={key}>{name}<input name={key} maxLength={200} value={form[key]} placeholder={!one && !form[key] ? "Different on each song" : ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
      {one && <button type="button" className="pill" onClick={look}><Search />Find details online</button>}
      {typeof found === "string" && <p role="status">{found}</p>}
      {Array.isArray(found) && <div className="matches">{found.map((a) => (
        <button type="button" key={a.id} aria-pressed={cover === a.cover && form.title === a.title} onClick={() => { setForm({ ...form, title: a.title, artist: a.artist, album: a.album || form.album }); setCover(a.cover); }}>
          <Art song={a} /><span><b>{a.title}</b><small>{[a.artist, a.album, length(a.duration)].filter(Boolean).join(" · ")}</small></span>{a.fits && <em>Same length</em>}
        </button>
      ))}</div>}
      <div className="tool-row"><button className="primary">Save</button>{reset && <button type="button" className="pill" onClick={reset}>Use the file's own details</button>}</div>
    </form>
  );
}
