// The menu behind a song's ••• button.
import React from "react";
import { Ban, Check, ChevronRight, Heart, ListEnd, ListMusic, ListStart, Pencil, Plus, Radio, ThumbsDown, ThumbsUp, UserX, X } from "lucide-react";
import { Art, length } from "./LibraryTools";
import { performer } from "./radio.mjs";

const Quick = ({ icon: Icon, label, on, click }) => <button aria-pressed={on} onClick={click}><Icon />{label}</button>;

export default function SongMenu({ song, close, liked, like, playNext, addToQueue, startRadio, edit, showArtist, lists, coverOf, toggleIn, newList, reasons, more, less, hideSong, hideArtist }) {
  const artist = performer(song), known = artist && artist !== "Unknown artist";
  return (
    <>
      <div className="song-head">
        <Art song={song} />
        <div>
          <h2>{song.title}</h2>
          {known ? <button className="song-artist" title={"Show " + artist} onClick={showArtist}><span>{song.catalogArtist || song.artist}</span><ChevronRight /></button> : <small>{song.artist}</small>}
          <small>{[song.album !== song.title && song.album, song.duration > 0 && length(song.duration)].filter(Boolean).join(" · ")}</small>
        </div>
        <button className="pill round" title="Close" aria-label="Close" onClick={close}><X /></button>
      </div>
      <div className="song-body">
        <div className="song-quick">
          <Quick icon={ListStart} label="Play next" click={playNext} />
          <Quick icon={ListEnd} label="Add to queue" click={addToQueue} />
          <Quick icon={Radio} label="Start radio" click={startRadio} />
          <Quick icon={Heart} label={liked ? "Liked" : "Like"} on={liked} click={like} />
        </div>
        <section>
          <h3>Add to playlist</h3>
          <div className="song-rows">
            {Object.entries(lists).map(([name, ids]) => {
              const inside = ids.includes(song.id);
              return (
                <button key={name} role="checkbox" aria-checked={inside} aria-label={name} onClick={() => toggleIn(name)}>
                  {coverOf(ids[0]) ? <img src={coverOf(ids[0])} alt="" /> : <i><ListMusic /></i>}
                  <span><b>{name}</b><small>{ids.length} {ids.length === 1 ? "song" : "songs"}</small></span>
                  <em>{inside && <Check />}</em>
                </button>
              );
            })}
            <button onClick={newList}><i><Plus /></i><span><b>New playlist</b><small>Starts with this song</small></span></button>
          </div>
        </section>
        {reasons.length > 0 && <section>
          <h3>Why this song</h3>
          <ul>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <div className="tool-row">
            <button className="pill" onClick={more}><ThumbsUp />More like this</button>
            <button className="pill" onClick={less}><ThumbsDown />Less like this</button>
          </div>
        </section>}
        <section className="song-rows">
          {edit && <button onClick={edit}><i><Pencil /></i><span><b>Edit details</b></span></button>}
          <button onClick={hideSong}><i><Ban /></i><span><b>Not interested</b><small>Stop suggesting this song</small></span></button>
          {known && <button onClick={hideArtist}><i><UserX /></i><span><b>Don’t recommend {artist}</b><small>Stop suggesting this artist</small></span></button>}
        </section>
      </div>
    </>
  );
}
