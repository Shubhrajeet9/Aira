// Music folders ARIA keeps up with: songs you add, change or delete there show
// up here too. The files stay where they are; ARIA remembers where, and reads
// them when they play. (Chrome and Edge on computers, and ARIA for Windows.)
import { useEffect, useRef, useState } from "react";
import { get, set } from "idb-keyval";

// ARIA for Windows before 1.1.3 loses the folder at every restart.
export const canWatch = "showDirectoryPicker" in window && (!window.ariaDesktop || !!window.ariaDesktop.folders);
const AUDIO = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus)$/i;

export async function readTags(file) {
  const { parseBlob } = await import("music-metadata");
  const { common: c, format: f } = await parseBlob(file, { duration: true });
  const picture = c.picture?.[0];
  return {
    title: c.title || file.name.replace(/\.[^.]+$/, ""), artist: c.artist || "Unknown artist", album: c.album,
    albumArtist: c.albumartist, genre: c.genre?.join(", "), track: c.track?.no || undefined, disc: c.disk?.no || undefined,
    isrc: c.isrc?.[0], duration: f.duration, quality: f.lossless ? "Lossless" : "Local", size: file.size,
    art: picture && new Blob([picture.data], { type: picture.format }),
  };
}
async function* walk(dir, path = "") {
  for await (const [name, item] of dir.entries()) {
    if (name.startsWith(".")) continue;
    if (item.kind === "directory") yield* walk(item, path + name + "/");
    else if (AUDIO.test(name)) yield [path + name, item];
  }
}
const allowed = async (handle) => (await handle.queryPermission?.({ mode: "read" }) ?? "granted") === "granted";

export function useFolders(notify) {
  const [folders, setFolders] = useState([]), [songs, setSongs] = useState([]), [busy, setBusy] = useState("");
  const kept = useRef(new Map()), list = useRef([]), line = useRef(Promise.resolve()), last = useRef(0), watchers = useRef(new Map());

  const place = (folder, path) => folder.id + "/" + path;
  function show() {
    const open = new Set(list.current.filter((f) => f.state === "ready").map((f) => f.id));
    setSongs([...kept.current.values()].filter((s) => s.file && open.has(s.folder)));
    setFolders(list.current.map((f) => ({ ...f, count: [...kept.current.values()].filter((s) => s.folder === f.id).length })));
  }
  const save = () => Promise.all([
    set("folders", list.current.map(({ id, name, handle }) => ({ id, name, handle }))),
    set("folder-songs", [...kept.current.values()].map(({ file, src, cover, ...rest }) => rest)),
  ]).catch(() => notify("ARIA couldn't save this folder's songs. Check available browser storage."));
  const drop = (at) => {
    const song = kept.current.get(at);
    if (song?.src) URL.revokeObjectURL(song.src);
    if (song?.art && song.cover) URL.revokeObjectURL(song.cover);
    kept.current.delete(at);
  };

  async function scan(folder) {
    if (!(await allowed(folder.handle))) { folder.state = "ask"; return show(); }
    const found = [];
    try {
      for await (const [path, handle] of walk(folder.handle)) found.push([path, handle]);
    } catch { // the drive is unplugged, or the folder was moved
      folder.state = "missing";
      return show();
    }
    const here = new Set(found.map(([path]) => place(folder, path)));
    let changed = false, read = 0;
    for (const at of [...kept.current.keys()])
      if (at.startsWith(folder.id + "/") && !here.has(at)) { drop(at); changed = true; }
    const waiting = [...found];
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let item; (item = waiting.shift());) {
        const [path, handle] = item, at = place(folder, path);
        try {
          const file = await handle.getFile(), was = kept.current.get(at);
          const same = was && was.size === file.size && was.modified === file.lastModified;
          if (same && was.file) continue;
          const tags = same ? was : await readTags(file).catch(() => ({ title: file.name.replace(/\.[^.]+$/, ""), artist: "Unknown artist", quality: "Local", size: file.size }));
          if (was && !same) drop(at);
          let id = was?.id || file.name + file.size; // as for imported files, so likes and playlists fit both
          if (!was && [...kept.current.values()].some((s) => s.id === id)) id += "@" + path;
          kept.current.set(at, { ...tags, id, folder: folder.id, path, modified: file.lastModified, added: was?.added || Date.now(), file,
            src: URL.createObjectURL(file), cover: tags.art ? URL.createObjectURL(tags.art) : "8.jpg" });
          if (same) continue;
          changed = true;
          if (++read % 10 === 0) setBusy(`Reading ${folder.name}: ${read} songs so far…`);
          if (read % 60 === 0) { folder.state = "ready"; show(); await save(); }
        } catch { /* gone or locked since it was listed: next time */ }
      }
    }));
    folder.state = "ready";
    setBusy("");
    show();
    if (changed) await save();
    if (!watchers.current.has(folder.id) && "FileSystemObserver" in window) {
      let timer;
      const watcher = new FileSystemObserver(() => { clearTimeout(timer); timer = setTimeout(() => rescan(true), 1500); });
      watchers.current.set(folder.id, watcher);
      watcher.observe(folder.handle, { recursive: true }).catch(() => {});
    }
  }
  // One scan at a time.
  function rescan(now) {
    if (!list.current.length || (!now && Date.now() - last.current < 60000)) return line.current;
    last.current = Date.now();
    return (line.current = line.current.then(async () => { for (const f of [...list.current]) await scan(f); }).catch(() => setBusy("")));
  }
  useEffect(() => {
    if (!canWatch) return;
    Promise.all([get("folders"), get("folder-songs")]).then(([saved, known]) => {
      list.current = saved || [];
      for (const s of known || []) kept.current.set(s.folder + "/" + s.path, s);
      return rescan(true);
    }).then(() => { if (list.current.some((f) => f.state === "ask")) window.ariaDesktop?.folders?.(); }).catch(() => {});
    // ARIA for Windows answers by calling this, so its folders open without a click.
    window.openMusicFolders = async () => {
      const shut = list.current.filter((f) => f.state === "ask");
      for (const f of shut) await f.handle.requestPermission({ mode: "read" }).catch(() => {});
      if (shut.length) await rescan(true);
    };
    const again = () => { if (!document.hidden) rescan(); };
    const timer = setInterval(again, 5 * 60000);
    window.addEventListener("focus", again);
    return () => { clearInterval(timer); window.removeEventListener("focus", again); for (const w of watchers.current.values()) w.disconnect(); watchers.current.clear(); };
  }, []);

  async function add() {
    let handle;
    try { handle = await window.showDirectoryPicker({ id: "aria-music", startIn: "music", mode: "read" }); }
    catch (e) { return e.name === "AbortError" ? null : notify("ARIA couldn't open that folder."); }
    for (const f of list.current) if (await f.handle.isSameEntry(handle)) { await rescan(true); return f; }
    const folder = { id: crypto.randomUUID(), name: handle.name, handle, state: "reading" };
    list.current = [...list.current, folder];
    show();
    setBusy(`Reading ${folder.name}…`);
    await rescan(true);
    await save();
    return { ...folder, count: [...kept.current.values()].filter((s) => s.folder === folder.id).length };
  }
  async function reconnect(id) {
    const folder = list.current.find((f) => f.id === id);
    if (await folder.handle.requestPermission({ mode: "read" }) !== "granted") return notify("ARIA needs your permission to read that folder.");
    await rescan(true);
  }
  async function remove(id) {
    watchers.current.get(id)?.disconnect();
    watchers.current.delete(id);
    list.current = list.current.filter((f) => f.id !== id);
    for (const at of [...kept.current.keys()]) if (at.startsWith(id + "/")) drop(at);
    show();
    await save();
  }
  return { folders, songs, busy, add, reconnect, remove };
}
