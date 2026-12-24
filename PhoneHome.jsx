// Home on phones: short rows of songs and mixes, one idea per row. Trending,
// Radio and Library have their own tabs, so they aren't repeated here.
import React, { useEffect } from "react";
import { ChevronLeft, EllipsisVertical, Play } from "lucide-react";
import { Cover, lead, usePhotos } from "./Home";

const Row = ({ title, action, children }) => (
  <section className="p-row">
    <div className="p-head"><h2>{title}</h2>{action}</div>
    <div className="p-rail">{children}</div>
  </section>
);

function Card({ title, note, open, play, round, art }) {
  return (
    <div className={"p-card" + (round ? " round" : "")}>
      <button onClick={open}>{art}<b>{title}</b>{note && <small>{note}</small>}</button>
      {play && <button className="p-play" aria-label={"Play " + title} onClick={play}><Play /></button>}
    </div>
  );
}

export default function PhoneHome({ songs, forYou, personal, shelves, status, recent, following, trendingArtists, current, play, playAll, onArt, list, setList, rows, go, artist, more }) {
  const quick = (forYou.length >= 8 ? forYou : songs).filter((s) => s.id !== current).slice(0, 16);
  const groups = [];
  for (let i = 0; i < quick.length; i += 4) groups.push(quick.slice(i, i + 4));

  // "Because you played" is the radio that's already playing, so it's left out.
  const order = ["Your daily mix", "Discover weekly", "On repeat"];
  const place = (m) => (order.indexOf(m.title) + 1 || 9);
  const mixes = personal.filter((m) => !m.title.startsWith("Because you played")).sort((a, b) => place(a) - place(b)).slice(0, 8);
  const by = (m) => (/ mix$/.test(m.title) && m.title !== "Your daily mix" ? m.title.replace(/ mix$/, "") : "");
  const releases = shelves.find((s) => /new release/i.test(s.title));
  const artists = [...new Set([...following.map((a) => a.name || a.artist || a.title), ...trendingArtists])].filter(Boolean).slice(0, 10);
  const photos = usePhotos([...mixes.map(by), ...artists].filter(Boolean));

  useEffect(() => { onArt(quick[0]?.cover || ""); }, [quick[0]?.cover]);
  useEffect(() => () => onArt(""), []);
  const open = (chosen) => { setList(chosen); requestAnimationFrame(() => document.querySelector("main")?.scrollTo(0, 0)); };

  if (list) return (
    <div className="home p-home">
      <div className="p-list">
        <button className="p-back" onClick={() => setList(null)}><ChevronLeft />Home</button>
        <div className="p-head"><h2>{list.title}</h2><button className="p-all" onClick={() => playAll(list.tracks)}><Play />Play all</button></div>
        <div className="home-rows">{rows(list.tracks.map((s) => s.id))}</div>
      </div>
    </div>
  );

  // Each mix shows a cover no other mix shows.
  const shown = new Set();
  const cover = (m) => {
    const photo = photos[by(m)];
    if (photo) return <img alt="" src={photo.replace(/=w\d+-h\d+/, "=w400-h400")} />;
    const song = m.tracks.find((s) => s.cover && !shown.has(s.cover)) || m.tracks[0];
    shown.add(song.cover);
    return <Cover song={song} />;
  };
  const names = (tracks) => [...new Set(tracks.map(lead))].filter(Boolean).slice(0, 2).join(", ");
  const song = (s, i, all) => <Card key={s.id} title={s.title} note={s.catalogArtist || s.artist} art={<Cover song={s} />} open={() => play(s, all.slice(i + 1))} />;

  return (
    <div className="home p-home">
      {!quick.length && <div className="home-empty"><p>{status || "Play a song to start your recommendations."}</p><button onClick={() => go("Trending")}>Browse trending</button></div>}
      {quick.length > 0 && <Row title="Quick picks" action={<button className="p-all" onClick={() => playAll(quick)}><Play />Play all</button>}>
        {groups.map((group) => (
          <div className="p-group" key={group[0].id}>
            {group.map((s) => (
              <div className="p-song" key={s.id}>
                <button onClick={() => play(s, quick.slice(quick.indexOf(s) + 1))} aria-label={"Play " + s.title}><Cover song={s} /><span><b>{s.title}</b><small>{s.catalogArtist || s.artist}</small></span></button>
                <button aria-label={"Options for " + s.title} onClick={() => more(s)}><EllipsisVertical /></button>
              </div>
            ))}
          </div>
        ))}
      </Row>}
      {mixes.length > 0 && <Row title="Made for you">
        {mixes.map((m) => <Card key={m.title} title={m.title.replace("Your daily", "Daily")} note={m.title === "Discover weekly" ? "New to you" : names(m.tracks)} art={cover(m)} open={() => open(m)} play={() => playAll(m.tracks)} />)}
      </Row>}
      {recent.length > 1 && <Row title="Listen again">{recent.slice(0, 12).map(song)}</Row>}
      {artists.length > 0 && <Row title={following.length ? "Artists for you" : "Popular artists"}>
        {artists.map((name) => <Card key={name} round title={name} open={() => artist(name)} art={photos[name] ? <img alt="" src={photos[name]} /> : <i>{name[0]}</i>} />)}
      </Row>}
      {releases && <Row title="New releases" action={<button className="p-all" onClick={() => open(releases)}>See all</button>}>{releases.tracks.slice(0, 12).map(song)}</Row>}
    </div>
  );
}
