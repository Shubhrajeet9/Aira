import React, { useRef } from "react";
import { ChevronDown, ChevronRight, Ellipsis, Guitar, ListPlus, MicVocal, RadioReceiver } from "lucide-react";
import Flag from "./Flag";
import { LookSwitch } from "./Home";

/** What the song's radio should play: YouTube Music's own choices for it, and Familiar. */
export function MixChoices({ names, on, busy, pick }) {
  const row = useRef();
  return (
    <div className="mix-choices" role="group" aria-label="Kind of mix" aria-busy={busy} ref={row}>
      {names.map((name) => <button key={name} aria-pressed={on === name} onClick={() => pick(name)}>{name}</button>)}
      {/* A mouse has no sideways swipe. */}
      <button className="mix-more" aria-label="More kinds of mix" onClick={() => {
        const el = row.current, end = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
        el.scrollTo({ left: end ? 0 : el.scrollLeft + el.clientWidth * 0.7, behavior: "smooth" });
      }}><ChevronRight /></button>
    </div>
  );
}

/** The song page on phones: artwork, controls, and the mix that follows on one page that scrolls. */
export default function PhoneSong({ song, art, retry, look, setLook, close, options, heart, progress, controls, playing, lyrics, chords, walkman, title, save, choices, children }) {
  return (
    <div className="phone-song queue-body">
      <div className="phone-hero" data-look={look}>
        {look === "Flags" ? <Flag key={song.id} track={song} src={art} large />
          : <img key={song.id} alt={song.title} src={art.replace(/=w\d+-h\d+/, "=w1200-h1200")} onError={(e) => (e.currentTarget.src.endsWith(art) ? retry(e.currentTarget, song) : (e.currentTarget.src = art))} />}
        <div className="phone-top">
          <button aria-label="Close song" onClick={close}><ChevronDown /></button>
          <LookSwitch look={look} setLook={setLook} />
          <button aria-label="Song options" onClick={options}><Ellipsis /></button>
        </div>
        <div className="phone-title"><div><strong>{song.title}</strong><small>{song.artist}</small></div>{heart}</div>
      </div>
      <div className="phone-controls">
        {progress}
        {controls}
        <div className="phone-extras">
          <button onClick={lyrics}><MicVocal />Lyrics</button>
          <button onClick={chords}><Guitar />Chords</button>
          <button onClick={walkman}><RadioReceiver />Walkman</button>
        </div>
      </div>
      <section className="phone-next" aria-label="Up next">
        <div className="phone-mix"><h2>{title}</h2><button aria-label="Save queue as playlist" onClick={save}><ListPlus /></button></div>
        {choices}
        <div className="phone-now" aria-current="true">
          <span><img alt="" src={art} onError={(e) => retry(e.currentTarget, song)} /><i className={playing ? "bars" : "bars still"}><b /><b /><b /></i></span>
          <div><strong>{song.title}</strong><small>{song.artist}</small></div>
        </div>
        {children}
      </section>
    </div>
  );
}
