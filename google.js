// Signing in with Google brings a listener's YouTube likes and playlists into
// ARIA. The browser talks to Google directly: ARIA's server never sees the
// sign-in or the songs, and the sign-in itself is never saved.
import { del, get, set } from "idb-keyval";
import { useEffect, useRef, useState } from "react";

const SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const API = "https://www.googleapis.com/youtube/v3/";
const KEEP = 30 * 86400000; // YouTube's rules: refresh what was read within 30 days, or delete it
const LIKES = 500, LISTS = 25, EACH = 100; // keeps one import small in Google's daily allowance

let loading;
const script = () => (loading ??= new Promise((ok, no) => {
  if (window.google?.accounts?.oauth2) return ok();
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.onload = ok;
  s.onerror = () => { loading = null; no(new Error("Couldn't reach Google. Check your connection.")); };
  document.head.append(s);
}));

const permit = (client) => new Promise((ok, no) => {
  const oauth = window.google.accounts.oauth2;
  oauth.initTokenClient({
    client_id: client, scope: SCOPE,
    callback: (answer) => (answer.error || !oauth.hasGrantedAllScopes(answer, SCOPE)
      ? no(new Error("ARIA needs permission to view your YouTube account to bring in your music."))
      : ok(answer.access_token)),
    error_callback: (e) => no(new Error(e?.type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for ARIA and try again." : "")),
  }).requestAccessToken();
});

// ARIA for Windows signs in through the listener's own browser (desktop/google.cjs).
const inBrowser = async (client) => {
  const { token, error } = await window.ariaDesktop.google(client);
  if (token) return token;
  throw new Error({ busy: "ARIA couldn't start the sign-in. Close other ARIA windows and try again.", browser: "ARIA couldn't open your browser." }[error] || "");
};

async function ask(path, params, token) {
  const r = await fetch(API + path + "?" + new URLSearchParams(params), { headers: { Authorization: "Bearer " + token } });
  if (r.ok) return r.json();
  const why = (await r.json().catch(() => ({})))?.error?.errors?.[0]?.reason;
  if (why === "quotaExceeded") throw new Error("ARIA used up today's Google allowance. Try again tomorrow.");
  if (why === "youtubeSignupRequired" || why === "channelNotFound") throw new Error("This Google account has no YouTube channel, so there's nothing to bring in.");
  throw new Error("YouTube didn't answer. Try again in a moment.");
}
async function pages(path, params, token, most) {
  const out = [];
  let next;
  do {
    const page = await ask(path, { ...params, maxResults: 50, ...(next && { pageToken: next }) }, token);
    out.push(...(page.items || []));
    next = page.nextPageToken;
  } while (next && out.length < most);
  return out.slice(0, most);
}

const seconds = (text) => {
  const [, h, m, s] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(text || "") || [];
  return Number(h || 0) * 3600 + Number(m || 0) * 60 + Number(s || 0);
};
/** YouTube describes the songs that labels send it the same way each time: title · artists, then the album. */
function released(text) {
  const [first, names, album] = String(text || "").split(/\n\s*\n/).map((x) => x.trim());
  if (!/^Provided to YouTube by /.test(first) || !album || /^(℗|Released on:|Auto-generated)/.test(album)) return null;
  return { album, artist: (names || "").split(" · ").slice(1).join(", ") };
}
/** A YouTube video as a song. Anything that isn't music, or is as long as an album, is left out. */
export function toSong(v) {
  const length = seconds(v.contentDetails?.duration), info = v.snippet || {};
  if (info.categoryId !== "10" || !length || length > 900) return null;
  const key = "embed:" + v.id, label = released(info.description);
  return {
    id: key, src: key, audioId: key, video: v.id, embedded: true, title: (info.title || "Unknown title").trim(),
    artist: label?.artist || (info.channelTitle || "").replace(/ - Topic$/, "").replace(/VEVO$/, "").trim() || "Unknown artist",
    album: label?.album || "", duration: length, cover: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, quality: "YouTube Music",
  };
}

export async function collect(token) {
  const about = "snippet,contentDetails";
  const [liked, lists] = await Promise.all([
    pages("videos", { part: about, myRating: "like" }, token, LIKES),
    pages("playlists", { part: "snippet", mine: "true" }, token, LISTS),
  ]);
  const inside = await Promise.all(lists.map((l) => pages("playlistItems", { part: "contentDetails", playlistId: l.id }, token, EACH)
    .then((items) => items.map((i) => i.contentDetails?.videoId).filter(Boolean), () => [])));
  const known = new Map(liked.map((v) => [v.id, v]));
  const missing = [...new Set(inside.flat())].filter((v) => !known.has(v)), jobs = [];
  for (let i = 0; i < missing.length; i += 50) jobs.push(ask("videos", { part: about, id: missing.slice(i, i + 50).join(",") }, token));
  for (const page of await Promise.all(jobs)) for (const v of page.items || []) known.set(v.id, v);
  const songs = new Map([...known].map(([id, v]) => [id, toSong(v)]));
  return {
    at: Date.now(),
    likes: liked.map((v) => songs.get(v.id)).filter(Boolean),
    lists: lists.map((l, i) => ({ name: l.snippet?.title || "Playlist", songs: [...new Set(inside[i])].map((v) => songs.get(v)).filter(Boolean) })).filter((l) => l.songs.length),
  };
}

/** `available` is false until this ARIA has a Google client id, and in ARIA for Windows before 1.1.6. */
export function useYouTube(notify) {
  const [data, setData] = useState(null), [client, setClient] = useState(""), [busy, setBusy] = useState(false), [prepared, setPrepared] = useState(false);
  const token = useRef("");
  useEffect(() => {
    get("youtube").then((saved) => {
      if (!saved) return;
      if (Date.now() - saved.at < KEEP) return setData(saved);
      return del("youtube").then(() => notify("Sign in with Google again to refresh your YouTube likes and playlists."));
    }).catch(() => {});
    if (!window.ariaDesktop || window.ariaDesktop.google) fetch("/api/google").then((r) => (r.ok ? r.json() : null)).then((x) => setClient(x?.client || "")).catch(() => {});
  }, []);
  // Google's window only opens straight from a tap, so its code has to be ready before it.
  const prepare = () => window.ariaDesktop ? setPrepared(true) : script().then(() => setPrepared(true), (e) => notify(e.message));
  async function signIn() {
    try {
      const allowed = window.ariaDesktop ? inBrowser(client) : permit(client);
      if (window.ariaDesktop) notify("Continue in your browser");
      setBusy(window.ariaDesktop ? "browser" : true);
      token.current = await allowed;
      setBusy(true);
      const found = await collect(token.current);
      await set("youtube", found).catch(() => {});
      setData(found);
      const n = found.likes.length;
      notify(n || found.lists.length ? `Brought in ${n} liked ${n === 1 ? "song" : "songs"} and ${found.lists.length} ${found.lists.length === 1 ? "playlist" : "playlists"}` : "No music found in this YouTube account.");
    } catch (e) {
      if (e.message) notify(e.message);
    } finally { setBusy(false); }
  }
  async function signOut() {
    if (token.current && window.ariaDesktop) fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(token.current), { method: "POST", mode: "no-cors" }).catch(() => {});
    else if (token.current) window.google?.accounts.oauth2.revoke(token.current, () => {});
    token.current = "";
    setData(null);
    await del("youtube").catch(() => {});
    notify("Your YouTube likes and playlists were removed from ARIA");
  }
  return { data, busy, prepared, prepare, signIn, signOut, available: !!client };
}
