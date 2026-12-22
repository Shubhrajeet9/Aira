import Flag from "./Flag";
import React from "react";
import { Play } from "lucide-react";

export function Flags({ tracks, play }) {
  const albums = new Map();
  for (const a of tracks) {
    const name = a.album || a.title;
    const key = name + " / " + a.artist;
    if (!albums.has(key)) albums.set(key, { name, a, ids: [] });
    const item = albums.get(key);
    if (!item.ids.includes(a.id)) item.ids.push(a.id);
  }
  return (
    <div className="flags">
      {[...albums.values()].map(({ name, a, ids }, i) => (
        <button
          className="flag"
          key={a.id}
          onClick={() => play(a.id, ids.slice(1))}
        >
          <Flag track={a} />
          <strong>{name}</strong>{" "}
          <span>
            <Play size={16} />
            Play {ids.length > 1 ? "album" : "track"}
          </span>
        </button>
      ))}
    </div>
  );
}
