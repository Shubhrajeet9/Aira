// What's in your library and how to sort, group, repair and carry it. Plain
// functions, so they can be checked without a browser:  node library.test.mjs
import { artistKey, performer } from "./radio.mjs";

const DAY = 86400000;
// Accents are dropped from Latin letters only: in Hindi and Punjabi, marks are vowels.
export const plain = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const names = (a) => String(a.catalogArtist || a.artist || "").split(/, | & | feat\.? | ft\.? /i).map(plain).filter((n) => n && n !== "unknown artist");
const onDevice = (a) => !a.audioId && !a.legacy;
const near = (a, b, seconds = 3) => !a.duration || !b.duration || Math.abs(a.duration - b.duration) <= seconds;

// ---- finding and sorting ----

export function matching(songs, text) {
  const words = plain(text).split(" ").filter(Boolean);
  if (!words.length) return songs;
  return songs.filter((a) => {
    const all = plain([a.title, a.catalogArtist, a.artist, a.album, a.genre].join(" "));
    return words.every((w) => all.includes(w));
  });
}

export const SORTS = [
  ["", "Your order"], ["title", "Title"], ["artist", "Artist"], ["album", "Album"],
  ["recent", "Last played"], ["most", "Most played"], ["short", "Shortest first"], ["long", "Longest first"],
];
const letters = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export function sorted(songs, by, plays = {}) {
  const text = (key) => (a, b) => (!a[key] - !b[key]) || letters.compare(a[key] || "", b[key] || "");
  const number = (value, down) => (a, b) => (down ? value(b) - value(a) : value(a) - value(b));
  const order = {
    title: text("title"), artist: text("artist"),
    album: (a, b) => text("album")(a, b) || (a.track || 0) - (b.track || 0),
    recent: number((a) => plays[a.id]?.at || 0, true), most: number((a) => plays[a.id]?.n || 0, true),
    short: number((a) => a.duration || Infinity), long: number((a) => a.duration || 0, true),
  }[by];
  return order ? [...songs].sort(order) : songs;
}

/** Albums from files and streaming together. A name alone isn't enough ("Greatest
 *  Hits"), and film albums credit a different singer on each song, so songs share
 *  an album when the name matches and so does the cover, a singer or the source. */
export function albumsOf(songs) {
  const found = [];
  for (const a of songs) {
    if (!a.album && !onDevice(a)) continue; // a music video, with no album
    const key = plain(a.album), people = [...names(a), plain(a.albumArtist)].filter(Boolean), local = onDevice(a);
    const same = found.filter((g) => g.key === key &&
      ((local && g.local) || (a.cover && g.covers.has(a.cover)) || people.some((p) => g.people.has(p))));
    const group = same[0] || { key, name: a.album || "Unknown album", songs: [], covers: new Set(), people: new Set(), local: false, online: false };
    if (!same.length) found.push(group);
    for (const other of same.slice(1)) { // this song joins two that looked separate
      group.songs.push(...other.songs);
      for (const c of other.covers) group.covers.add(c);
      for (const p of other.people) group.people.add(p);
      group.local ||= other.local; group.online ||= other.online;
      found.splice(found.indexOf(other), 1);
    }
    group.songs.push(a);
    if (a.cover) group.covers.add(a.cover);
    for (const p of people) group.people.add(p);
    if (local) group.local = true; else group.online = true;
  }
  return found.map((g) => {
    // The same song from both places is listed once: your own file.
    const files = g.songs.filter(onDevice);
    const list = g.songs.filter((a) => onDevice(a) || !files.some((f) => plain(f.title) === plain(a.title) && near(f, a)));
    if (list.some((a) => a.track)) list.sort((a, b) => (a.disc || 1) - (b.disc || 1) || (a.track || 999) - (b.track || 999));
    const count = new Map();
    for (const a of g.songs) count.set(performer(a), (count.get(performer(a)) || 0) + 1);
    const artist = g.songs.find((a) => a.albumArtist)?.albumArtist ||
      (count.size > 3 ? "Various artists" : [...count.keys()].filter(Boolean).slice(0, 2).join(", "));
    return { id: g.key + "|" + g.songs[0].id, name: g.name, artist, songs: list, local: g.local, online: g.online,
      cover: g.songs.find((a) => a.cover && a.cover !== "8.jpg")?.cover || g.songs[0].cover };
  });
}
export function sortedAlbums(albums, by) {
  if (by === "songs") return [...albums].sort((a, b) => b.songs.length - a.songs.length || letters.compare(a.name, b.name));
  return [...albums].sort((a, b) => (by === "artist" ? letters.compare(a.artist, b.artist) : 0) || letters.compare(a.name, b.name));
}

/** The same recording more than once among the files on this device. */
export function duplicatesOf(songs) {
  const groups = [];
  for (const a of songs.filter(onDevice)) {
    const title = plain(a.title), people = names(a);
    const group = groups.find(([b]) => plain(b.title) === title && a.duration && b.duration && near(a, b) &&
      (!people.length || !names(b).length || people.some((p) => names(b).includes(p))));
    if (group) group.push(a);
    else groups.push([a]);
  }
  // Best copy first: lossless, then the larger file.
  return groups.filter((g) => g.length > 1).map((g) => [...g].sort((a, b) =>
    (b.quality === "Lossless") - (a.quality === "Lossless") || (b.size || 0) - (a.size || 0)));
}

// ---- smart playlists ----

export const FIELDS = {
  mood: { name: "Mood or genre is", kind: "mood" },
  artist: { name: "Artist contains", kind: "text", test: (a, v) => plain([a.catalogArtist, a.artist].join(" ")).includes(plain(v)) },
  title: { name: "Title contains", kind: "text", test: (a, v) => plain(a.title).includes(plain(v)) },
  album: { name: "Album contains", kind: "text", test: (a, v) => plain(a.album).includes(plain(v)) },
  liked: { name: "Is in Liked Songs", kind: "choice", options: [["yes", "Yes"], ["no", "No"]], test: (a, v, s) => s.likes.has(a.id) === (v !== "no") },
  source: { name: "Comes from", kind: "choice", options: [["device", "This device"], ["online", "YouTube Music"]], test: (a, v) => onDevice(a) === (v === "device") },
  within: { name: "Played in the last … days", kind: "number", usual: 30, test: (a, v, s) => s.now - (s.plays[a.id]?.at || 0) <= v * DAY },
  notWithin: { name: "Not played in the last … days", kind: "number", usual: 30, test: (a, v, s) => s.now - (s.plays[a.id]?.at || 0) > v * DAY },
  times: { name: "Played at least … times", kind: "number", usual: 3, test: (a, v, s) => (s.plays[a.id]?.n || 0) >= v },
  shorter: { name: "Shorter than … minutes", kind: "number", usual: 4, test: (a, v) => a.duration > 0 && a.duration < v * 60 },
  longer: { name: "Longer than … minutes", kind: "number", usual: 5, test: (a, v) => a.duration > v * 60 },
};
const complete = (r) => FIELDS[r?.field] && String(r.value ?? "").trim() !== "" && (FIELDS[r.field].kind !== "number" || Number(r.value) > 0);
export const moodsIn = (list) => [...new Set((list?.rules || []).filter((r) => r.field === "mood" && r.value).map((r) => r.value))];

/** Songs that fit the rules now. `moods` holds the songs YouTube Music lists for each mood. */
export function smartSongs(list, songs, { likes = [], plays = {}, moods = {}, now = Date.now() } = {}) {
  const rules = (list.rules || []).filter(complete);
  if (!rules.length) return [];
  const state = { likes: new Set(likes), plays, now };
  const inMood = new Map(moodsIn(list).map((m) => [m, new Set((moods[m] || []).map((a) => a.id))]));
  const pool = new Map(songs.map((a) => [a.id, a]));
  for (const m of inMood.keys()) for (const a of moods[m] || []) if (!pool.has(a.id)) pool.set(a.id, a);
  const fits = (a) => (r) => r.field === "mood"
    ? inMood.get(r.value).has(a.id) || (" " + plain(a.genre) + " ").includes(" " + plain(r.value) + " ")
    : FIELDS[r.field].test(a, FIELDS[r.field].kind === "number" ? Number(r.value) : r.value, state);
  const out = [...pool.values()].filter((a) => (list.match === "any" ? rules.some(fits(a)) : rules.every(fits(a))));
  return sorted(out, list.sort, plays).slice(0, Number(list.limit) || 50);
}

// ---- what ARIA learned ----

/** Turns the raw listening scores into artists and songs a person can check. */
export function learned(taste, find) {
  const songs = [], artists = new Map();
  for (const [id, value] of Object.entries(taste)) {
    if (/h[0-3]$/.test(id) && id.slice(0, -2) in taste) continue; // the same song by time of day
    const a = find(id);
    if (!a?.title || Math.abs(value) < 0.5) continue;
    songs.push({ id, song: a, value });
    const key = artistKey(a), was = artists.get(key) || { key, name: performer(a), value: 0, ids: [] };
    was.value += value; was.ids.push(id);
    artists.set(key, was);
  }
  const strongest = (a, b) => Math.abs(b.value) - Math.abs(a.value);
  return { songs: songs.sort(strongest), artists: [...artists.values()].filter((a) => a.name && a.name !== "Unknown artist").sort(strongest) };
}
/** Forget what was learned from these songs, at every time of day. */
export function forget(taste, ids) {
  const gone = new Set(ids.flatMap((id) => [String(id), ...[0, 1, 2, 3].map((h) => id + "h" + h)]));
  return Object.fromEntries(Object.entries(taste).filter(([k]) => !gone.has(k)));
}
export const nudge = (taste, ids, by) => ({ ...taste, ...Object.fromEntries(ids.map((id) => [id, (taste[id] || 0) + by])) });

/** Why ARIA suggests a song, strongest reason first. */
export function reasonsFor(a, { seed, pick, likes, past, taste, find, recentQueries = [], shelf }) {
  const out = [], by = performer(a), key = artistKey(a), known = by && by !== "Unknown artist";
  if (pick) out.push(pick.a.radioMatch ? `YouTube Music plays it after “${seed.title}”` : pick.reason);
  if (likes.includes(a.id)) out.push("It's in your Liked Songs");
  if ((taste[a.id] || 0) >= 2) out.push("You usually play it to the end");
  const others = known ? [...new Set([...likes, ...past])].filter((i) => i !== a.id && find(i) && artistKey(find(i)) === key).length : 0;
  if (others) out.push(`You played or liked ${others} other ${others === 1 ? "song" : "songs"} by ${by}`);
  if (known && recentQueries.some((q) => plain(q).includes(plain(by)))) out.push(`You searched for ${by}`);
  if (onDevice(a)) out.push("It's one of your own files");
  if (shelf) out.push(`It's in “${shelf}” on YouTube Music`);
  if (past.includes(a.id) && !out.length) out.push("You played it before");
  if ((taste[a.id] || 0) <= -1) out.push("You often skip it, so it comes up less");
  return out;
}

// ---- backup ----

const isList = (v) => Array.isArray(v), isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const SHAPE = { likes: isList, lists: isMap, smart: isMap, history: isList, taste: isMap, radioFeedback: isList,
  followedArtists: isList, plays: isMap, edits: isMap, catalog: isMap };

export function makeBackup(state, now = new Date()) {
  const used = new Set([...state.likes, ...state.history, ...Object.values(state.lists).flat()]);
  const data = Object.fromEntries(Object.keys(SHAPE).map((k) => [k, state[k]]));
  data.catalog = Object.fromEntries(Object.entries(state.catalog).filter(([id]) => used.has(id)));
  return JSON.stringify({ app: "ARIA", version: 1, saved: now.toISOString(), data });
}
/** Reads a backup, ignoring anything in it that isn't what ARIA wrote. */
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw Error("That file isn't an ARIA backup."); }
  if (file?.app !== "ARIA" || !isMap(file.data)) throw Error("That file isn't an ARIA backup.");
  if (file.version > 1) throw Error("This backup is from a newer ARIA. Update ARIA first.");
  const data = {};
  for (const [k, fits] of Object.entries(SHAPE)) data[k] = fits(file.data[k]) ? file.data[k] : k === "likes" || k === "history" || k === "radioFeedback" || k === "followedArtists" ? [] : {};
  data.lists = Object.fromEntries(Object.entries(data.lists).filter(([, v]) => isList(v)));
  data.smart = Object.fromEntries(Object.entries(data.smart).filter(([, v]) => isList(v?.rules)));
  // Only addresses ARIA itself plays from.
  data.catalog = Object.fromEntries(Object.entries(data.catalog).filter(([id, a]) => isMap(a) && a.id === id && /^(embed:[\w-]{11}|\/api\/audio\/[\w-]+|yt:[\w-]+)$/.test(a.src || "")));
  return { saved: file.saved, data };
}
/** Adds a backup to what's here. Nothing you have now is removed. */
export function mergeBackup(mine, theirs) {
  const union = (a, b) => [...new Set([...a, ...b])];
  const lists = { ...mine.lists };
  for (const [name, ids] of Object.entries(theirs.lists)) lists[name] = union(lists[name] || [], ids);
  const plays = { ...theirs.plays };
  for (const [id, p] of Object.entries(mine.plays)) plays[id] = { n: Math.max(p.n || 0, plays[id]?.n || 0), at: Math.max(p.at || 0, plays[id]?.at || 0) };
  return {
    lists, plays, likes: union(mine.likes, theirs.likes), history: union(mine.history, theirs.history).slice(0, 250),
    radioFeedback: union(mine.radioFeedback, theirs.radioFeedback), followedArtists: union(mine.followedArtists, theirs.followedArtists),
    smart: { ...theirs.smart, ...mine.smart }, taste: { ...theirs.taste, ...mine.taste },
    edits: { ...theirs.edits, ...mine.edits }, catalog: { ...theirs.catalog, ...mine.catalog },
  };
}

// ---- links to another device ----

// Links carry only YouTube Music ids, after the "#", which browsers don't send to the server.
const VIDEO = /^[\w-]{11}$/;
export const MOST = 100;
const videos = (songs) => [...new Set(songs.filter((a) => a?.embedded && VIDEO.test(a.video || "")).map((a) => a.video))];
export function queueLink(site, current, position, next) {
  const ids = videos([current, ...next]).slice(0, 25);
  return { count: ids.length, url: site + "/#queue=" + (current?.embedded ? Math.max(0, Math.floor(position || 0)) : 0) + "," + ids.join(",") };
}
export function listLink(site, name, songs) {
  const ids = videos(songs), sent = ids.slice(0, MOST);
  return { count: sent.length, left: songs.length - sent.length, url: site + "/#playlist=" + encodeURIComponent(name.slice(0, 60)) + "," + sent.join(",") };
}
export function readLink(hash) {
  const [, kind, rest] = /^#(queue|playlist)=(.+)$/s.exec(hash || "") || [];
  if (!kind) return null;
  const [first, ...ids] = rest.split(",");
  const songs = [...new Set(ids)].filter((i) => VIDEO.test(i)).slice(0, MOST);
  if (!songs.length) return null;
  if (kind === "queue") return { kind, at: Math.min(86400, Math.max(0, parseInt(first, 10) || 0)), ids: songs };
  let name = "";
  try { name = decodeURIComponent(first).replace(/\s+/g, " ").trim().slice(0, 60); } catch { /* a damaged link */ }
  return { kind, name: name || "Shared playlist", ids: songs };
}
