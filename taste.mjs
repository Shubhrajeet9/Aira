// What a listener likes, worked out only from how they use ARIA (and, if they
// signed in with Google, from their YouTube likes and playlists). Nothing here
// is set by hand, and it all stays on the listener's own device.
import { artistKey, blocked, identity, performer } from "./radio.mjs";

const DAY = 86400000;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

/**
 * Every song and artist with a score. Likes last; plays, finished songs and
 * early skips count for less as they get older (half after 45 days).
 */
export function profile({ likes, plays, taste, youtube, find, hour = new Date().getHours(), now = Date.now() }) {
  const songs = new Map(), sums = new Map();
  const liked = new Set(likes.map(String)), there = new Set((youtube?.likes || []).map((a) => a.id));
  const listed = new Set((youtube?.lists || []).flatMap((l) => l.songs.map((a) => a.id)));
  const part = "h" + Math.floor(hour / 6);
  const heard = Object.keys(taste).filter((k) => !(/h[0-3]$/.test(k) && k.slice(0, -2) in taste));
  for (const id of new Set([...liked, ...there, ...listed, ...Object.keys(plays), ...heard])) {
    const p = plays[id], age = p?.at ? 0.5 ** ((now - p.at) / (45 * DAY)) : 0.5;
    const value = (liked.has(id) ? 3 : there.has(id) ? 2 : 0) + (listed.has(id) ? 0.7 : 0) +
      age * (clamp(taste[id] || 0, -4, 5) * 0.8 + Math.log2(1 + (p?.n || 0)) + clamp(taste[id + part] || 0, -1, 2) * 0.3);
    if (!value) continue;
    songs.set(id, value);
    const a = find(id), key = a && artistKey(a);
    if (key && key !== "@" && key !== "@unknown artist") sums.set(key, (sums.get(key) || 0) + value);
  }
  const artists = new Map([...sums].map(([k, v]) => [k, Math.sign(v) * Math.min(5, Math.log2(1 + Math.abs(v)))]));
  return { songs, artists };
}

/** Songs whose YouTube Music radio stands for this listener: different artists, and a few change each day. */
export function seedsFor(me, { find, hidden, day = Math.floor(Date.now() / DAY), count = 6 }) {
  const seen = new Set();
  const best = [...me.songs].filter(([, v]) => v >= 0.7).map(([id, v]) => [find(id), v])
    .filter(([a]) => a?.video && !blocked(a, hidden)).map(([a, v]) => [a, v + (me.artists.get(artistKey(a)) || 0)])
    .sort((a, b) => b[1] - a[1]).map(([a]) => a)
    .filter((a) => !seen.has(artistKey(a)) && seen.add(artistKey(a)));
  const steady = best.slice(0, Math.ceil(count / 2)), rest = best.slice(steady.length, 18);
  const from = rest.length ? (day * (count - steady.length)) % rest.length : 0;
  return [...steady, ...rest.slice(from), ...rest.slice(0, from)].slice(0, count);
}

/**
 * One ranked list from several radios. A song that follows more than one
 * favourite comes first, then the listener's own taste decides.
 */
export function recommend(radios, me, { hidden, recent = [] }) {
  const found = new Map(), avoid = new Set(recent.filter(Boolean).map(identity));
  for (const { seed, tracks } of radios) tracks.forEach((a, i) => {
    const key = identity(a);
    if (!a?.src || !key || avoid.has(key) || blocked(a, hidden)) return;
    const was = found.get(key) || { a, from: seed, value: clamp(me.songs.get(a.id) || 0, -4, 2) + (me.artists.get(artistKey(a)) || 0) * 0.6 };
    was.value += 3 * (1 - i / (tracks.length + 10));
    found.set(key, was);
  });
  // The same artist again counts for a little less each time, so no one takes over.
  const times = new Map();
  return [...found.values()].sort((a, b) => b.value - a.value).map((x) => {
    const key = artistKey(x.a), n = times.get(key) || 0;
    times.set(key, n + 1);
    return { ...x, value: x.value - n * 1.5 };
  }).sort((a, b) => b.value - a.value);
}

/** Songs this listener hasn't met, from artists they haven't played either where there are enough. */
export function discoveries(picks, me, played) {
  const heard = new Set(played), unheard = picks.filter((x) => !heard.has(x.a.id) && !me.songs.has(x.a.id));
  const fresh = unheard.filter((x) => !me.artists.has(artistKey(x.a)));
  return (fresh.length >= 12 ? fresh : [...fresh, ...unheard.filter((x) => !fresh.includes(x))]).slice(0, 30).map((x) => x.a);
}

/** YouTube Music's shelves, the ones closest to this listener first. */
export function sortShelves(shelves, me) {
  if (!me.artists.size) return shelves;
  const fit = (s) => s.tracks.slice(0, 20).reduce((n, a) => n + (me.artists.get(artistKey(a)) || 0), 0) / Math.min(20, s.tracks.length || 1);
  return shelves.map((s) => [s, fit(s)]).sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

/**
 * How adventurous the radio is, 15 to 80. Finishing songs that were new raises
 * it; skipping them lowers it.
 */
export const explore = (now, { fresh, delta }) => (fresh && delta ? clamp(now + (delta > 0 ? 3 : -4), 15, 80) : now);

export const mixName = (a) => performer(a) + " mix";
