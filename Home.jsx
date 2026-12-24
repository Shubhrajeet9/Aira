import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, Clock3, Disc3, Download, Flag as FlagIcon, Flame, Folder, GalleryHorizontal,
  GalleryHorizontalEnd, Sparkles, Guitar, Heart, ListMusic, MicVocal, Pause, Play, Plus, Radio, RadioReceiver,
} from "lucide-react";
import Flag from "./Flag";
import { fallbackFor } from "./audio";
import PhoneHome from "./PhoneHome";
import "./home.css";

export const lead = (song) => (song.catalogArtist || song.artist || "").split(/,| & | feat\.? /i)[0].trim();
const key = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// "Top Weekly Videos Tamil" is a language chart: the language is enough.
const shortTitle = (title) => title.replace(/^Top Weekly Videos /, "");

export function Cover({ song, className }) {
  return (
    <img className={className} src={song.cover || fallbackFor(song.id)} alt="" draggable={false}
      onError={(e) => { const backup = fallbackFor(song.id); if (!e.currentTarget.src.endsWith(backup)) e.currentTarget.src = backup; }} />
  );
}

// Artist photos from the catalog, remembered on this device.
const STORE = "artistPhotos";
let known;
export function usePhotos(names) {
  known ??= (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  const [, redraw] = useState(0);
  useEffect(() => {
    let live = true;
    for (const name of names) {
      if (!name || name in known) continue;
      known[name] = ""; // asked for; stays empty when there's no match
      fetch("/api/artists?q=" + encodeURIComponent(name))
        .then((r) => (r.ok ? r.json() : []))
        .then((found) => {
          const match = found.slice(0, 3).find((a) => a.photo && (key(a.name).includes(key(name)) || key(name).includes(key(a.name))));
          if (!match) return;
          known[name] = match.photo;
          try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(known).filter((e) => e[1]).slice(-60)))); } catch { /* storage full */ }
          if (live) redraw((n) => n + 1);
        })
        .catch(() => { delete known[name]; });
    }
    return () => { live = false; };
  }, [names.join("\n")]);
  return known;
}

/** Cards, Flags and Walkman: how the music looks. */
export function LookSwitch({ look, setLook, walkman }) {
  return (
    <div className="look artwork-switch" role="group" aria-label="Artwork style">
      {[["Cards", GalleryHorizontal], ["Flags", FlagIcon]].map(([name, Icon]) => (
        <button key={name} aria-pressed={look === name} className={look === name ? "selected" : ""} onClick={() => setLook(name)}>
          <Icon />{name}
        </button>
      ))}
      {walkman && <button aria-label="Walkman" onClick={walkman}><RadioReceiver />Walkman</button>}
    </div>
  );
}

function Stage({ why, songs, current, playing, look, setLook, walkman, heart, play, show, gallery, onArt }) {
  const [index, setIndex] = useState(0);
  // Playing a pick changes the recommendations. Keep the ones on screen once used.
  const held = useRef(null);
  const fresh = songs.filter((s) => s.id !== current).slice(0, 8);
  const picks = held.current || (fresh.length ? fresh : songs.slice(0, 1));
  const at = picks.length ? index % picks.length : 0;
  const song = picks[at];
  const behind = [1, 2].filter((n) => n < picks.length).map((n) => picks[(at + n) % picks.length]);
  const swipe = useRef(null);
  useEffect(() => { onArt(song?.cover || ""); }, [song?.cover]);
  useEffect(() => () => onArt(""), []);
  if (!song) return null;
  const use = (action) => () => { held.current = picks; action(); };
  const step = (by) => use(() => setIndex((at + by + picks.length) % picks.length));
  const on = playing && song.id === current;
  const toggle = use(() => play(song, picks.slice(at + 1)));
  return (
    <section className="stage">
      <div className="stage-text">
        <small title="Why this song is here">{why(song) || (at ? "Recommended for you" : "Top recommendation")}</small>
        <h1 title={song.title}>{song.title}</h1>
        <p>{song.catalogArtist || song.artist}</p>
        <div className="stage-acts">
          <button className="stage-play" onClick={toggle}>{on ? <Pause /> : <Play />}{on ? "Pause" : "Play"}</button>
          {heart(song.id)}
          <button title="Show lyrics" aria-label="Show lyrics" onClick={use(() => show(song, true))}><MicVocal /></button>
          <button title="Show guitar chords" aria-label="Show guitar chords" onClick={use(() => show(song, "guitar"))}><Guitar /></button>
        </div>
        <LookSwitch look={look} setLook={setLook} walkman={walkman} />
      </div>
      <div className="stage-art">
        <div className="stack" onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            const from = swipe.current;
            swipe.current = null;
            if (!from || Math.abs(e.clientX - from.x) < 40 || Math.abs(e.clientX - from.x) < Math.abs(e.clientY - from.y)) return;
            swipe.done = true;
            setTimeout(() => (swipe.done = false)); // after the click that ends a swipe
            step(e.clientX < from.x ? 1 : -1)();
          }}
          onClickCapture={(e) => { if (swipe.done) { e.preventDefault(); e.stopPropagation(); } }}>
          {behind.map((s, i) => (
            <button key={s.id} className={"behind b" + (i + 1)} aria-label={"Show " + s.title} onClick={step(i + 1)}><Cover song={s} /></button>
          )).reverse()}
          <button key={song.id + look} className={"front " + (look === "Flags" ? "as-flag" : "as-card")} aria-label={(on ? "Pause " : "Play ") + song.title} onClick={toggle}>
            {look === "Flags" ? <Flag track={song} src={song.cover || fallbackFor(song.id)} large /> : <Cover song={song} />}
          </button>
        </div>
        <div className="stage-nav">
          <button aria-label="Previous recommendations" title="Previous" onClick={step(-1)}><ChevronLeft /></button>
          <button aria-label="Next recommendations" title="Next recommendation" onClick={step(1)}><ChevronRight /></button>
          <button aria-label="Cards & Flags" title="Browse all covers" onClick={gallery}><GalleryHorizontalEnd /></button>
        </div>
      </div>
    </section>
  );
}

// The whole tile opens; `play` adds a separate play button.
function Tile({ title, note, label, art, icon: Icon, tone = "", size = "", open, play, children }) {
  return (
    <div className={`tile ${tone} ${size} ${art ? "pictured" : ""}`}>
      {art}
      <button className="tile-open" onClick={open}>
        {Icon && <Icon className="tile-icon" />}
        {label && <small>{label}</small>}
        <strong>{title}</strong>
        {note && <small>{note}</small>}
      </button>
      {play && <button className="tile-play" aria-label={"Play " + title} onClick={play}><Play /></button>}
      {children}
    </div>
  );
}

const small = matchMedia("(max-width: 680px)");
export default function Home(props) {
  const [phone, setPhone] = useState(small.matches);
  useEffect(() => {
    const change = () => setPhone(small.matches);
    small.addEventListener("change", change);
    return () => small.removeEventListener("change", change);
  }, []);
  return phone ? <PhoneHome {...props} /> : <WideHome {...props} />;
}

function WideHome({
  why, songs, personal, shelves, status, recent, liked, following, trendingArtists, current, playing, look, setLook, walkman,
  heart, play, playAll, show, gallery, onArt, list, setList, rows, go, artist, station,
}) {
  const chips = useRef();
  const named = (test) => personal.find((m) => test(m.title));
  const daily = named((t) => t === "Your daily mix"), because = named((t) => t.startsWith("Because you played"));
  const discover = named((t) => t === "Discover weekly");
  const releases = shelves.find((s) => /new release/i.test(s.title));
  const feature = daily || because || personal[0] || shelves[0];
  const counts = new Map();
  for (const song of feature?.tracks || []) if (lead(song)) counts.set(lead(song), (counts.get(lead(song)) || 0) + 1);
  const stars = [...counts].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const artists = [...new Map([...following.map((a) => [a.name || a.artist || a.title, a]), ...trendingArtists.map((n) => [n, null])].filter((a) => a[0])).entries()].slice(0, 5);
  const photos = usePhotos([stars[0], ...artists.map((a) => a[0])].filter(Boolean));

  // No cover appears twice: each tile takes the first of its songs not yet shown.
  const shown = new Set(recent.slice(0, 2).map((s) => s.cover));
  const cover = (tracks) => {
    const song = tracks.find((s) => s.cover && !shown.has(s.cover)) || tracks[0];
    shown.add(song.cover);
    return <Cover song={song} className="tile-art" />;
  };
  const open = (chosen) => {
    setList(chosen);
    // Scroll the page itself: scrollIntoView would move the whole app on phones.
    requestAnimationFrame(() => {
      const row = chips.current, page = row?.closest("main");
      page?.scrollTo({ top: page.scrollTop + row.getBoundingClientRect().top - page.getBoundingClientRect().top - 6, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };
  const mix = (m, title, note, extra) => m && <Tile key={m.title} title={title} note={note} art={cover(m.tracks)} open={() => open(m)} play={() => playAll(m.tracks)} {...extra} />;

  const tiles = [];
  const add = (cells, tile) => tile && tiles.push([cells, tile]);
  if (feature) {
    const photo = photos[stars[0]];
    add(4, <Tile key="feature" size="big" label={feature.title.replace(/^Your daily/, "Daily")}
      title={stars.length > 1 ? stars[0] + " and friends" : stars[0] || feature.title} note={stars.slice(1, 4).join(", ")}
      art={photo ? <img className="tile-art" alt="" src={photo.replace(/=w\d+-h\d+/, "=w800-h800")} /> : cover(feature.tracks)}
      open={() => open(feature)} play={() => playAll(feature.tracks)} />);
  }
  add(1, mix(discover, "Discover weekly", "Songs you haven't played"));
  if (recent.length) add(1,
    <div className="tile listed" key="recent"><strong>Continue playing</strong>
      {recent.slice(0, 2).map((s) => (
        <button key={s.id} className="mini" onClick={() => play(s)}><Cover song={s} /><span><b>{s.title}</b><small>{s.catalogArtist || s.artist}</small></span></button>
      ))}
    </div>);
  add(1, <Tile key="liked" tone="red" icon={Heart} title="Liked Songs" note={liked ? liked + (liked === 1 ? " song" : " songs") : "Tap a heart to save a song"} open={() => go("Liked Songs")} />);
  if (because !== feature) add(1, mix(because, "Because you played", because?.title.replace("Because you played ", "More like ")));
  if (artists.length) add(2,
    <div className="tile listed wide" key="artists"><strong>{following.length ? "Artists you follow and trending" : "Trending artists"}</strong>
      <div className="people">{artists.map(([name, a]) => (
        <button key={name} onClick={() => artist(name)}>
          {photos[name] || a?.cover ? <img src={photos[name] || a.cover} alt="" /> : <i>{name[0]}</i>}
          <b>{name}</b>
        </button>
      ))}</div>
    </div>);
  add(1,
    <div className="tile plum" key="radio">
      <button className="tile-open" onClick={() => go("Radio")}><Radio className="tile-icon" /><strong>Your radio</strong><small>Learns from what you play</small></button>
      <button className="tile-play" aria-label="Play your radio" onClick={station}><Play /></button>
    </div>);
  add(1, <Tile key="trending" tone="teal" icon={Flame} title="Trending" note="YouTube Music charts" open={() => go("Trending")} />);
  if (releases && releases !== feature) add(2, mix(releases, "New releases", releases.tracks.slice(0, 3).map((s) => s.title).join(", "), { size: "wide" }));
  for (const m of personal.filter((m) => ![daily, because, discover, feature].includes(m)).slice(0, 7))
    add(1, mix(m, m.title, m.title === "On repeat" ? "What you keep playing" : m.tracks.slice(0, 2).map(lead).join(", ")));
  add(1, <Tile key="albums" icon={Disc3} title="Albums" note="As a list or as flags" open={() => go("Albums")} />);
  add(1, <Tile key="local" icon={Folder} title="Local Files" note="Music from this device" open={() => go("Local Files")} />);
  // The last tile grows to finish its row, for four columns and for two.
  const cells = tiles.reduce((sum, t) => sum + t[0], 0);
  const last = { "--fill4": 1 + ((4 - (cells % 4)) % 4), "--fill2": 1 + (cells % 2) };

  const shelfNames = new Set(shelves.map((s) => s.title));
  return (
    <div className="home">
      <Stage {...{ why, songs, current, playing, look, setLook, walkman, heart, play, show, gallery, onArt }} />
      {!songs.length && <div className="home-empty"><p>{status || "Choose music to start your recommendations."}</p><button onClick={() => go("Trending")}>Browse trending</button></div>}
      <div className="home-chips" ref={chips} role="group" aria-label="Browse">
        <button aria-pressed={!list} onClick={() => setList(null)}>For you</button>
        {list && !shelfNames.has(list.title) && <button aria-pressed="true">{list.title}</button>}
        {shelves.map((s) => <button key={s.title} aria-pressed={list?.title === s.title} onClick={() => open(s)}>{shortTitle(s.title)}</button>)}
      </div>
      {list ? (
        <div className="home-list">
          <div className="between"><h2>{list.title}</h2><button className="stage-play" onClick={() => playAll(list.tracks)}><Play />Play all</button></div>
          <div className="home-rows">{rows(list.tracks.map((s) => s.id))}</div>
        </div>
      ) : (
        <div className="bento">{tiles.map(([, tile], i) => (i === tiles.length - 1 ? <div className="last" style={last} key="last">{tile}</div> : tile))}</div>
      )}
    </div>
  );
}

export function Library({ counts, lists, smart, youtube, coverOf, go, create, install }) {
  const songs = (n) => n + (n === 1 ? " song" : " songs");
  return (
    <div className="library">
      <div className="bento">
        <Tile tone="red" icon={Heart} title="Liked Songs" note={songs(counts.liked)} open={() => go("Liked Songs")} />
        <Tile tone="teal" icon={Clock3} title="Recently Played" note={songs(counts.recent)} open={() => go("Recently Played")} />
        <Tile tone="plum" icon={Disc3} title="Albums" note={counts.albums + (counts.albums === 1 ? " album" : " albums")} open={() => go("Albums")} />
        <Tile icon={Folder} title="Local Files" note={songs(counts.local)} open={() => go("Local Files")} />
      </div>
      <h2>Playlists</h2>
      <div className="library-lists">
        <button onClick={create} aria-label="Create playlist"><i><Plus /></i><span><b>New playlist</b><small>Name it, then add songs</small></span></button>
        {Object.entries(smart).map(([name, ids]) => (
          <button key={"smart " + name} title={name} onClick={() => go(name)}>
            {coverOf(ids[0]) ? <img src={coverOf(ids[0])} alt="" /> : <i><Sparkles /></i>}
            <span><b>{name}</b><small>Smart · {songs(ids.length)}</small></span>
          </button>
        ))}
        {Object.entries(youtube).map(([name, ids]) => (
          <button key={"youtube " + name} title={name} onClick={() => go(name)}>
            {coverOf(ids[0]) ? <img src={coverOf(ids[0])} alt="" /> : <i><ListMusic /></i>}
            <span><b>{name}</b><small>From YouTube · {songs(ids.length)}</small></span>
          </button>
        ))}
        {Object.entries(lists).map(([name, ids]) => (
          <button key={name} title={name} onClick={() => go(name)}>
            {coverOf(ids[0]) ? <img src={coverOf(ids[0])} alt="" /> : <i><ListMusic /></i>}
            <span><b>{name}</b><small>{songs(ids.length)}</small></span>
          </button>
        ))}
      </div>
      {install && <button className="library-install" onClick={install}><Download />Install ARIA</button>}
    </div>
  );
}
