// Catalog client. All online songs come from Audius through the local
// server (/api), which returns real titles, artists, albums and cover art.
async function call(path, signal) {
  const res = await fetch("/api/" + path, {
    signal: signal || AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error("Catalog unavailable");
  return res.json();
}

export async function audioTracks(query, related, signal, artist, params) {
  if (artist) return call("artist/" + encodeURIComponent(artist), signal);
  if (related) return call("related/" + encodeURIComponent(related)+(params?"?"+params:""), signal);
  return call("search?q=" + encodeURIComponent(query), signal);
}

export const homeShelves = (signal) => call("home", signal);

export function fallbackFor(id) {
  return (
    1 +
    Array.from(String(id)).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 8, 0) +
    ".jpg"
  );
}

export async function resolveCover(track) {
  return track.cover || fallbackFor(track.id);
}

export async function artists(term) {
  return call("artists?q=" + encodeURIComponent(term));
}

export const everything = (q, signal) =>
  call("everything?q=" + encodeURIComponent(q), signal);
export const smart = (q, artist = false) =>
  call("smart?q=" + encodeURIComponent(q) + (artist ? "&artist=1" : ""));
export async function collection(item) {
  if (item.kind === "album") return call("album/" + encodeURIComponent(item.id));
  if (item.kind === "playlist")
    return { tracks: await call("playlist/" + encodeURIComponent(item.id)) };
  if (item.kind === "artist")
    return { tracks: await call("artist/" + encodeURIComponent(item.id)) };
  return { tracks: [] };
}
