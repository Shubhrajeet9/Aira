import {mixes,searchTerm,stationFor,performer,blocked,artistKey} from "./radio.mjs";
import { matchRecording } from "./speech.mjs";
import { decide, fits } from "./voice/request.mjs";
import Flag from "./Flag";
import {
  artists,
  audioTracks,
  fallbackFor,
  homeShelves,
  everything,
  smart,
  collection,
} from "./audio";
import { Flags } from "./extras";
import { DesktopMic, VoiceAssistant } from "./voice/VoiceAssistant.jsx";
import { watchForUpdates } from "./update-check.js";
import { VoiceSettings } from "./voice/VoiceSettings.jsx";
import { DEFAULTS as VOICE_DEFAULTS, normalizeConfig as voiceSettings } from "./voice/config.mjs";
import { Engine } from "./engine";
import Lyrics from "./lyrics";

import "./utilities.css";

import QueueList from "./QueueList";
import PhoneSong, { MixChoices } from "./PhoneSong";
import "./phone-song.css";
import { MotionConfig } from "motion/react";
import { albumsOf, duplicatesOf, listLink, makeBackup, matching, mergeBackup, moodsIn, queueLink, readBackup, readLink, reasonsFor, smartSongs, sorted, sortedAlbums } from "./library.mjs";
import { AlbumPage, Albums, Duplicates, EditDetails, PickBar, SongTools } from "./LibraryTools";
import SongMenu from "./SongMenu";
import { discoveries, explore, profile, recommend, seedsFor, sortShelves } from "./taste.mjs";
import { useYouTube } from "./google";
import YouTubeAccount from "./YouTubeAccount";
import { AccessSettings, Backup, Folders, Incoming, PlaybackSettings, ShareLink, Shortcuts, UndoToast } from "./Sheets";
import { canWatch, readTags, useFolders } from "./folders";
import * as deck from "./playback";
import { useUpdate } from "./update";
import { CoverDeck } from "./components/ui/cover-deck";
import Tactile from "./Tactile";
import MiniWalkman, { canFloat, desktop, miniOpen, openMini } from "./MiniWalkman";
import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Compass,
  Radio,
  Heart,
  Disc3,
  Clock3,
  Folder,
  Plus,
  Settings2,
  Search,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Shuffle,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Maximize2,
  PictureInPicture2,
  Minimize2,
  Ellipsis,
  AudioLines,
  Library as LibraryIcon,
  X,
  Import,
  Sunset,
  Check,
  ExternalLink,
  Music2,
  Flame,
  MicVocal,
  Guitar,
  Smartphone,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Copy,
  DatabaseBackup,
  Keyboard,
  Pencil,
  RotateCcw,
  RadioReceiver,
} from "lucide-react";
import { del, get, set } from "idb-keyval";
import { installed, onWindows, useInstall } from "./install.js";
import WindowsInstall from "./WindowsInstall.jsx";
import { UpdatePill, UpdateRow, useDesktopUpdate } from "./DesktopUpdate.jsx";
import "@fontsource-variable/manrope";
import "./style.css";
import Home, { Library, LookSwitch } from "./Home";
import { Background, useWallpaper } from "./Appearance";
import "./themes.css";
import "./surfaces.css";
import "./listening.css";
import "./shell.css";
import "./library-tools.css";

const idle = {
  id: 0,
  title: "Nothing playing",
  artist: "Search or pick a trending song",
  cover: "0.jpg",
  quality: "—",
  duration: 0,
};
const nav = [
  [House, "Home"],
  [Flame, "Trending"],
  [Radio, "Radio"],
  [LibraryIcon, "Library"],
];
// Pages reached from Library, with the saved playlists.
const libraryPages = ["Library", "Liked Songs", "Recently Played", "Albums", "Local Files"];
const fmt = (n) =>
  Math.floor((n || 0) / 60) +
  ":" +
  String(Math.floor(n || 0) % 60).padStart(2, "0");
const player = new Engine();
const playbackClock = () => player.currentTime || 0;
// A reload now would close the Walkman or lose something half done.
const inUse = () => miniOpen() || !!document.querySelector(".shade, .pick-bar") || !!document.querySelector(".search input")?.value;
const SEARCHING = "Searching…";
async function recoverSaved(track, signal) {
  // Older entries may credit the uploader. Search by title first.
  const norm = (s) => (s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const results = await audioTracks(track.title, null, signal);
  const candidates = results.filter((x) =>
    norm(x.title) === norm(track.title) &&
    (!track.duration || Math.abs(x.duration - track.duration) <= 4)
  );
  const credited = candidates.find((x) =>
    norm(track.artist) && x.artist?.split(",").some((name) => norm(name) === norm(track.artist))
  );
  const match = credited;
  return match ? { ...match, id: track.id } : null;
}
function CatalogArt({item}) {
  const [failed, setFailed] = state([]);
  const artist = item.kind === "artist";
  const src = [item.photo,item.cover,...(item.covers || []),item.tracks?.[0]?.cover].filter(Boolean)
    .flatMap(url=>url.startsWith("https://") && item.quality!=="Audius" ? [url,"/api/img?u="+encodeURIComponent(url)] : [url])
    .find(url=>!failed.includes(url));
  const initials=(item.name || item.title || "ARIA").split(/\s+/).slice(0,2).map(word=>word[0]).join("");
  return src ? <img className={artist?"round":""} src={src} alt="" onError={()=>setFailed(prev=>[...prev,src])}/>
    : <span aria-hidden="true" className={"monogram"+(artist?" round":"")}>{initials}</span>;
}

function retryArtwork(img, track) {
  const src = img.getAttribute("src");
  const fallback = fallbackFor(track.id);
  if (src === fallback) return;
  if (track.quality==="Audius") {
    const candidates=[...new Set([track.cover,...(track.covers||[]),fallback].filter(Boolean))];
    const index=candidates.indexOf(src);
    img.src=index<0 ? fallback : candidates[index+1] || fallback;
    return;
  }
  img.src = src?.startsWith("https://") && track.audioId
    ? "/api/img?u=" + encodeURIComponent(src)
    : fallback;
}

let sleep;
const sound = () => deck.sound(player);
const B = ({ icon: I, label, on, click, cls = "" }) => (
  <button
    title={label}
    aria-label={label}
    className={cls + (on ? " active" : "")}
    onClick={click}
  >
    <I />
  </button>
);
function slider(v, max, fn, label, step = 0.01) {
  return (
    <input
      type="range"
      aria-label={label}
      value={v}
      max={max || 1}
      step={step}
      onChange={(e) => fn(+e.target.value)}
      style={{ "--pos": (100 * v) / (max || 1) + "%" }}
    />
  );
}
function SeekBar({ time, duration, seek, wave }) {
  const [preview, setPreview] = state(null);
  const [waiting, setWaiting] = state(false);
  useEffect(() => {
    let timer;
    player.onbuffering = (active) => {
      clearTimeout(timer);
      if (active) timer = setTimeout(() => setWaiting(true), 800);
      else setWaiting(false);
    };
    return () => {
      clearTimeout(timer);
      player.onbuffering = null;
    };
  }, []);
  const pointer = useRef(null);
  const value = preview ?? time;
  const length = duration === 1 ? "–:––" : fmt(duration);
  function position(e) {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    // The thumb centre travels between two half-thumb insets.
    const fraction = (e.clientX - left - 5) / Math.max(1, width - 10);
    return duration * Math.min(1, Math.max(0, fraction));
  }
  function cancel() {
    pointer.current = null;
    setPreview(null);
  }
  return (
    <div className={wave?"seek stereo-seek":"seek"} aria-busy={waiting}
      style={wave ? {"--played":100*value/(duration||1)+"%"} : undefined}>
      {wave}
      {waiting && preview === null && <span className="seek-wait" role="status">Buffering…</span>}
      {wave ? <span>{fmt(value)}</span> : fmt(value)}
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={fmt(value) + " of " + (duration === 1 ? "unknown" : fmt(duration))}
        title="Seek with ← or → by 5 seconds"
        min={0}
        max={duration}
        disabled={duration === 1}
        step={0.01}
        value={value}
        style={{ "--pos": (100 * value) / (duration || 1) + "%" }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.focus({ preventScroll: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          pointer.current = e.pointerId;
          setPreview(position(e));
        }}
        onPointerMove={(e) => {
          if (pointer.current === e.pointerId) setPreview(position(e));
        }}
        onPointerUp={(e) => {
          if (pointer.current !== e.pointerId) return;
          cancel();
          seek(position(e));
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onChange={(e) => {
          if (pointer.current === null) seek(e.target.valueAsNumber);
        }}
      />
      {wave ? <span>{length}</span> : length}
    </div>
  );
}
function saved(k, v) {
  let [a, b] = state(() => JSON.parse(localStorage.getItem(k) ?? "null") ?? v);
  useEffect(() => {
    try {
      localStorage.setItem(k, JSON.stringify(a));
    } catch {
      console.warn("Storage full. Changes are session only.");
    }
  }, [a]);
  return [a, b];
}
function hydrate(t) {
  return {
    ...t,
    cover: t.art ? URL.createObjectURL(t.art) : "8.jpg",
    src: URL.createObjectURL(t.file),
  };
}
function App() {
  const wallpaper = useWallpaper();
  const desktopUpdate=useDesktopUpdate();
  const browserInstall=useInstall();
  const install=onWindows() ? ()=>M("Settings") : browserInstall;
  // The YouTube player is hidden unless turned on in Settings. It also appears
  // while a song needs a tap in it to start, which phones can require.
  const [miniVideo,showMini]=state(false);
  const [mini,setMini]=state(null); // the floating Walkman's window
  const [hidePlayer,setHidePlayer]=saved("hidePlayer",true);
  const [tapNeeded,askTap]=state(false);
  const playerCard=tapNeeded || (miniVideo && !hidePlayer);
  const newVersion=useUpdate(()=>!player.used && !inUse());
  const [videoOpen,showVideo]=state(false);
  const [videoError,videoNotice]=state("");
  const videoHost=useRef(null);
  useEffect(()=>{
    player.host=videoHost.current;
    // The YouTube player is off-screen, so its problems show as ARIA messages.
    player.onVideoError=message=>{videoNotice(message);if(message)E(message)};
    player.onNeedTap=()=>{askTap(true);E("Tap play in the YouTube player to start this song.")};
    // The first song can't start while ARIA is minimized: bring it back.
    player.onoffscreen=()=>{if(window.documentPictureInPicture?.window)window.focus()};
    return ()=>{player.destroyVideo();player.host=null;player.onVideoError=player.onNeedTap=player.onoffscreen=null};
  },[]);
  function closeVideo(){
    player.src="";showVideo(false);showMini(false);askTap(false);videoNotice("");S(false);U(0);
    setQueueTab("");
  }
  const [following, follow] = saved("followedArtists", []);
  const [coverHome, setCoverHome] = state(false);
  const [lengths, learn] = saved("songLengths", {});
  const [homeList, setHomeList] = state(null); // a mix or shelf opened on Home
  const [homeArt, setHomeArt] = state("");
  const [imported, L] = state([]),
    [ready, R] = state(false),
    [id, select] = saved("playing", 0),
    [manual, Q] = saved("queue", []),
    [hidden, hide] = saved("radioFeedback", []),
    [omitted, omit] = state([]),
    [suggestions, suggest] = state([]),
    [recentQueries, saveQueries] = saved("recentQueries", []),
    [past, H] = saved("history", []),
    [played, setPlayed] = saved("queuePlayed", 0),
    [ownLikes, setOwnLikes] = saved("likes", []),
    [unliked, setUnliked] = saved("youtubeUnliked", []), // liked on YouTube, but not wanted in Liked Songs
    [lists, P] = saved("lists", {}),
    [analog, A] = saved("analog", false),
    [vol, V] = saved("volume", 0.7),
    [taste, T] = saved("taste", {}),
    [dial, D] = saved("dial", 45),
    [smart, setSmart] = saved("smart", {}), // smart playlists: name → rules
    [plays, setPlays] = saved("plays", {}), // id → times played and when last
    [edits, setEdits] = saved("edits", {}), // corrected details of local files
    [gone, setGone] = saved("hiddenFiles", []), // folder songs removed from ARIA
    [sorts, setSorts] = saved("sorts", {}),
    [soundPrefs, setSoundPrefs] = saved("sound", { even: false, blend: 0, output: "" }),
    [access, setAccess] = saved("access", { contrast: false, still: false, keys: true });
  const folders = useFolders((message) => E(message));
  const local = React.useMemo(() => {
    const files = new Map([...imported, ...folders.songs.filter((a) => !gone.includes(a.id))].map((a) => [a.id, a]));
    return [...files.values()].map((a) => (edits[a.id] ? { ...a, ...edits[a.id] } : a));
  }, [imported, folders.songs, gone, edits]);
  const youtube = useYouTube((message) => E(message));
  // Liked Songs: hearts given in ARIA, then likes from YouTube. ARIA can't change
  // the YouTube account, so taking one of those out is only noted here.
  const ytLikes = React.useMemo(() => (youtube.data?.likes || []).filter((a) => !unliked.includes(a.id)), [youtube.data, unliked]);
  const likes = React.useMemo(() => [...new Set([...ownLikes, ...ytLikes.map((a) => a.id)])], [ownLikes, ytLikes]);
  function F(change) {
    const next = typeof change === "function" ? change(likes) : change;
    const own = new Set(ownLikes), wanted = new Set(next), there = (youtube.data?.likes || []).map((a) => a.id), shown = new Set(ytLikes.map((a) => a.id));
    setOwnLikes(next.filter((i) => own.has(i) || !shown.has(i)));
    setUnliked([...new Set([...unliked, ...there])].filter((i) => !wanted.has(i)));
  }
  const [undo, setUndo] = state(null), [picked, setPicked] = state(null),
    [listText, setListText] = state(""), [allRows, showAllRows] = state(false), [albumOpen, openAlbum] = state(null),
    [moodSongs, setMoodSongs] = state({});
  const [playing, S] = state(false),
    [time, U] = state(0),
    [page, G] = state("Home"),
    [back, J] = state([]),
    [modal, M] = state(""),
    [query, Y] = state(""),
    [queueTab, setQueueTab] = state(""),
    [category, setCategory] = state("All"),
    [error, E] = state(""),
    [repeat, W] = state(0),
    [shuffle, Z] = state(false),
    [offset, O] = state(0),
    [full, XF] = state(false),
    [online, C] = state([]),
    [loading, LD] = state(""),
    [eq, EQ] = state(Array(10).fill(0)),
    [lyricsOn, showLyrics] = state(false),
    [network, setNetwork] = state([]);
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => setNetwork(h.network || []))
      .catch(() => {});
  }, []);
  const input = useRef(),
    search = useRef(),
    serial = useRef(0);
  const [voiceConfig, changeVoice] = saved("ariaConfig", VOICE_DEFAULTS);
  const [listening, duck] = state(false);
  const busy = useRef(false);
  busy.current = listening;
  // Reload after an update, but never while music plays or ARIA is listening.
  useEffect(() => watchForUpdates(() => !player.paused || player.wanted || busy.current || inUse()), []);
  const [mode, modeSet] = state("audio"),
    [library, saveLibrary] = saved("catalog", {}),
    [auto, setAuto] = saved("autoplay", true),
    flow = useRef(),
    [radioStatus, setRadioStatus] = state("");

  const [chartArtists,setChartArtists]=state([]);
  useEffect(()=>{
    const ac=new AbortController();
    fetch("/api/charts/india",{signal:ac.signal}).then(r=>r.json()).then(items=>{
      if(Array.isArray(items))setChartArtists(items);
    }).catch(()=>{});
    return ()=>ac.abort();
  },[]);
  const [pool, setPool] = state({}),
    [shelves, setShelves] = state([]),
    [shelfState, setShelfState] = state("Loading the latest songs…");
  function remember(tracks) {
    tracks = tracks.filter((a) => a && a.audioId);
    if (!tracks.length) return;
    saveLibrary((prev) => {
      const next = { ...prev };
      for (const a of tracks) {
        delete next[a.id];
        next[a.id] = a;
      }
      const keys = Object.keys(next);
      for (const k of keys.slice(0, Math.max(0, keys.length - 600)))
        if (!likes.includes(k) && !Object.values(lists).some((l) => l.includes(k)))
          delete next[k];
      return next;
    });
  }
  function keep(tracks) {
    setPool((prev) => ({
      ...prev,
      ...Object.fromEntries(tracks.filter(Boolean).map((a) => [a.id, a])),
    }));
  }
  useEffect(() => {
    let alive = true;
    homeShelves()
      .then((list) => {
        if (!alive) return;
        setShelves(list);
        keep(list.flatMap((x) => x.tracks));
        setShelfState(list.length ? "" : "No charts available right now.");
      })
      .catch(() => alive && setShelfState("Couldn't reach YouTube Music. Check your connection and the ARIA server."));
    return () => {
      alive = false;
    };
  }, []);
  let all = [
      ...local,
      ...Object.values(pool).filter((a) => !library[a.id]),
      ...Object.values(library).filter(a=>!/^\/?[1-8]\.wav$/.test(a.src)).map((a) =>
        a.src && !String(a.src).startsWith("yt:")
          ? { ...a, ...Object.fromEntries(Object.entries(pool[a.id] || {}).filter(
              ([key, value]) => ["artist", "album", "cover", "artistId", "duration","catalogArtist","video","catalogTitle","region","genre","mood"].includes(key) && value
            )) }
          : {
              id: a.id,
              title: a.title,
              artist: a.artist,
              duration: a.duration,
              cover: a.cover || fallbackFor(a.id),
              quality: "Saved",
              legacy: true,
            },
      ),
      ...(youtube.data ? [...youtube.data.likes, ...youtube.data.lists.flatMap((l) => l.songs)] : []),
    ],
    index,
    find = (i) => {
      if (!index) {
        index = new Map();
        for (const a of all) {
          const was = index.get(a.id);
          if (!was) index.set(a.id, a);
          else if (a.album && !was.album) index.set(a.id, { ...was, album: a.album }); // only YouTube's own copy names it
        }
      }
      return index.get(i);
    },
    original = find(id) || idle,
    t = original.catalogArtist ? {...original,artist:original.catalogArtist} : original,
    duration = Number.isFinite(player.duration) && player.duration > 0
      ? player.duration : t.duration || lengths[t.id] || 1; // 1: not known yet
  // Some songs arrive without a length. Remember it once the player tells us.
  useEffect(() => {
    if (!t.id || t.duration || !(player.duration > 1)) return;
    const seconds = Math.round(player.duration);
    if (lengths[t.id] !== seconds) learn((prev) => Object.fromEntries([...Object.entries(prev).slice(-300), [t.id, seconds]]));
  }, [t.id, duration]);
  useEffect(() => {
    if (!t.legacy) return;
    const controller = new AbortController();
    recoverSaved(t, controller.signal).then((match) => {
      if (match && !controller.signal.aborted) remember([match]);
    }).catch(() => {});
    return () => controller.abort();
  }, [t.id, t.legacy]);
  function go(p) {
    setQueueTab("");
    showLyrics(false);
    setCol(null);
    setCoverHome(false);
    setHomeList(null);
    J([...back, page]);
    G(p);
    Y("");
    XF(false);
    A(false);
    M("");
    document.querySelector("main").scrollTop = 0;
  }
  useEffect(() => { setListText(""); setPicked(null); showAllRows(false); openAlbum(null); }, [page, query]);
  useEffect(() => {
    get("songs")
      .then((files) => L((files || []).map(hydrate)))
      .catch(() => E("Local storage unavailable"))
      .finally(() => R(true));
  }, []);
  useEffect(() => {
    if (!ready || !t.src || player.src) return;
    // Back to the same place in the same song.
    const saved = +localStorage.position || 0, whole = t.duration || lengths[t.id], place = whole && saved > whole - 5 ? 0 : saved;
    const carryOn = localStorage.listening === "1" && (installed() || document.wasDiscarded);
    player.src = t.src;
    if (!player.src) return;
    player.currentTime = place;
    U(place);
    // The app was closed while music played: carry on. If the phone refuses, Play continues from here.
    if (carryOn) {
      player.quiet = true;
      if (player.video) showMini(true);
      else sound();
      player.play().catch(() => (player.wanted = false));
    }
  }, [ready, t.src]);
  useEffect(() => {
    player.onwanted = (on) => (localStorage.listening = on ? "1" : "");
    // Phones can stop the music while ARIA is off screen. Carry on when it's back.
    let timer;
    const back = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => player.wanted && player.paused && player.src && player.play().catch(() => {}), 400);
    };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", back); player.onwanted = null; };
  }, []);
  useEffect(() => {
    player.volume = vol * (listening ? voiceSettings(voiceConfig).listenVolume / 100 : 1);
    deck.tailVolume(player.volume);
  }, [vol, listening, voiceConfig.listenVolume]);
  const searchDelay = useRef();
  const inFlight = useRef(null);
  useEffect(() => {
    if (!query.trim()) {
      inFlight.current?.abort?.abort();
      serial.current++;
      LD("");
      return;
    }
    searchDelay.current = setTimeout(() => catalog(mode, query), 450);
    return () => clearTimeout(searchDelay.current);
  }, [query, mode]);
  // What this listener likes (taste.mjs). It follows from what they do; there's nothing to set.
  const me=React.useMemo(()=>profile({likes:ownLikes,plays,taste,youtube:youtube.data && {...youtube.data,likes:ytLikes},find}),[ownLikes,plays,taste,youtube.data,ytLikes,library,local]);
  // The radios of their favourite songs, asked for again twice a day.
  const [radios,setRadios]=state([]), asked=useRef(""), oldRadios=useRef(null);
  const seeds=React.useMemo(()=>seedsFor(me,{find,hidden}),[me,hidden]);
  useEffect(()=>{
    if(!ready || !seeds.length)return;
    let live=true;
    (async()=>{
      const was=oldRadios.current ??= (await get("radios").catch(()=>null)) || {at:0,radios:[]};
      if(!live)return;
      const usable=was.radios.filter(r=>!blocked(r.seed,hidden));
      const enough=usable.length>=Math.min(4,seeds.length) && was.google===!!youtube.data;
      if(usable.length){setRadios(usable);keep(usable.flatMap(r=>[r.seed,...r.tracks]))}
      const names=seeds.map(a=>a.video).join();
      if((enough && Date.now()-was.at<12*3600000) || asked.current===names)return;
      asked.current=names;
      const lists=await Promise.all(seeds.map(seed=>fetch("/api/youtube/radio/"+encodeURIComponent(seed.video)).then(r=>r.ok ? r.json() : []).then(tracks=>({seed,tracks}),()=>null)));
      const found=lists.filter(r=>r?.tracks?.length);
      if(!found.length)return;
      oldRadios.current={at:Date.now(),google:!!youtube.data,radios:found};
      set("radios",oldRadios.current).catch(()=>{});
      setRadios(found);keep(found.flatMap(r=>[r.seed,...r.tracks]));
    })();
    return ()=>{live=false};
  },[ready,seeds.map(a=>a.video).join(),!!youtube.data]);
  const forYou=React.useMemo(()=>recommend(radios,me,{hidden,recent:[t,...past.slice(0,20).map(find)]}),[radios,me,hidden,t.id]);
  // This week's discoveries stay the same until Monday.
  const [weekly,setWeekly]=saved("discover",{week:0,tracks:[]}), week=Math.floor((Date.now()/86400000+3)/7);
  useEffect(()=>{
    if(weekly.week===week || radios.length<3)return;
    const tracks=discoveries(forYou,me,past);
    if(tracks.length>=12)setWeekly({week,tracks});
  },[radios]);
  // Manual requests always precede a replaceable, seed-specific radio tail.
  const ranked=React.useMemo(()=>stationFor(t,t.embedded?suggestions:[...suggestions,...local],{
    past,likes,find,dial,score,hidden,recentQueries,artists:me.artists
  }),[t.id,suggestions,local,past,me,dial,hidden,recentQueries]);
  const station=ranked.map(x=>x.a.id).filter(i=>!omitted.includes(i));
  const queue=auto ? [...manual,...station.filter(i=>!manual.includes(i))] : manual;
  const [songLook,setSongLook]=saved("songLook","Cards"); // the song page on phones
  const waiting=useRef(false), sameRadio=useRef(0);
  // The song whose radio this is, and the kind of mix picked for it (mixes.py).
  const [mix,setMix]=state({video:"",title:"",names:[],base:[],on:"All",busy:false}), mixAsk=useRef(null), [reseed,setReseed]=state(0);
  const mixSongs=(video,name,signal)=>fetch("/api/youtube/mix/"+encodeURIComponent(video)+(name?"?name="+encodeURIComponent(name):""),{signal})
    .then(r=>{if(!r.ok)throw Error("mix");return r.json()}).then(r=>({tracks:r.tracks||[],mixes:r.mixes||[]}));
  // Familiar: what they already like or played by the artists in this radio.
  const familiar=React.useMemo(()=>{
    if(!mix.base.length)return [];
    const around=new Set([mix.artist,...mix.base.map(artistKey)]);
    const own=[...new Set([...likes,...past])].map(find).filter(a=>a?.src && a.embedded && around.has(artistKey(a)));
    const known=mix.base.filter(a=>(me.artists.get(artistKey(a))||0)>0);
    return [...new Map([...own.slice(0,25),...known].map(a=>[a.id,a])).values()].filter(a=>a.video!==mix.video).map(a=>({...a,related:true,radioMatch:true}));
  },[mix.base,likes,past,me]);
  const mixNames=t.embedded && auto && mix.names.length ? ["All",...(familiar.length>=5 || mix.on==="Familiar"?["Familiar"]:[]),...mix.names] : [];
  async function pickMix(name) {
    if(name===mix.on)return;
    mixAsk.current?.abort();
    const ask=mixAsk.current=new AbortController(), was=mix.on;
    setMix(m=>({...m,on:name,busy:true}));
    try {
      const songs=name==="All" ? mix.base : name==="Familiar" ? familiar : (await mixSongs(mix.video,name,ask.signal)).tracks;
      if(ask.signal.aborted)return;
      if(!songs.length)throw Error("empty");
      keep(songs);omit([]);
      suggest(songs.map(a=>({...a,after:mix.title})));
      setMix(m=>({...m,busy:false}));
      if(manual.length)E((name==="All"?mix.title:name)+" mix plays after your "+countOf(manual.length));
    } catch {
      if(ask.signal.aborted)return;
      setMix(m=>({...m,on:was,busy:false}));
      E("Couldn't load that mix. Try again.");
    }
  }
  function startRadio(song) {
    setAuto(true);omit([]);M("");
    if(song.id!==id)return play(song.id,[],song,true);
    Q([]);sameRadio.current=0;setReseed(n=>n+1);
    if(phone)XF(true);else setQueueTab("Up next");
  }
  useEffect(()=>{
    // One radio goes on from song to song, as on YouTube Music. It is extended
    // from the song that's playing when it runs low.
    const goingOn=sameRadio.current===id && t.embedded && suggestions.length>0;
    waiting.current=false;
    if(!goingOn){
      suggest([]);omit([]);mixAsk.current?.abort();
      setMix({video:t.video,title:(t.catalogTitle||t.title||"").replace(/\s*[([].*$/,"")||t.title,artist:artistKey(t),names:[],base:[],on:"All",busy:false});
    }
    if(!t.audioId){setRadioStatus("");return}
    if(goingOn && station.length>=12)return;
    const abort=new AbortController();
    if(!goingOn)setRadioStatus("Finding similar tracks…");
    const params=new URLSearchParams({artist:performer(t),region:t.region||"",video:t.video||"",title:t.title,seconds:Math.round(t.duration||0)});
    const candidates=t.embedded
      ? mixSongs(t.video,goingOn && !["All","Familiar"].includes(mix.on) ? mix.on : "",abort.signal).then(r=>{
          if(!goingOn && !abort.signal.aborted)setMix(m=>({...m,names:r.mixes,base:r.tracks}));
          return r.tracks;
        })
      : audioTracks("",t.audioId,abort.signal,null,params);
    candidates
      .then(songs=>{
        if(abort.signal.aborted)return;
        const found=songs.map(a=>({...a,after:t.title}));
        keep(songs);setRadioStatus("");
        suggest(prev=>goingOn ? [...prev,...found.filter(a=>!prev.some(b=>b.id===a.id))] : found);
      }).catch(()=>{if(!abort.signal.aborted)setRadioStatus("Radio unavailable. Your queue is still playable.")});
    return ()=>abort.abort();
  },[t.audioId,t.video,reseed]);
  useEffect(()=>{
    if(waiting.current && auto && station.length && (player.audio.ended || player.video)){
      waiting.current=false;next();
    }
  },[suggestions,auto]);
  function exclude(value,name){
    hide(prev=>[...new Set([...prev,value])]);M("");
    undoable("ARIA won't suggest "+name,()=>hide(prev=>prev.filter(x=>x!==value)));
  }
  function seek(n) {
    if (!player.src || !Number.isFinite(n)) return;
    const target = Math.max(0, duration > 1 ? Math.min(duration, n) : n);
    player.currentTime = target;
    U(target);
    tellPosition(target);
  }
  function score(i) {
    return (me.songs.get(String(i)) || 0) - (past.slice(0, 6).includes(i) * dial) / 10;
  }
  function radio() {
    return station.length ? station : [...new Set([...likes,...past,...local.map(a=>a.id)])]
      .filter(i=>i!==id && find(i)?.src && !blocked(find(i),hidden))
      .sort((a,b)=>score(b)-score(a));
  }
  function start() {
    if(!player.video)sound();
    else {videoNotice("");showMini(true)}
    player.play().catch((e) => {
      if (e.name !== "AbortError" && !player.audio.error) {
        XF(false);
        if(player.video)E(e.message);
        else E("This recording is unavailable. Try another result.");
      }
    });
  }
  // On phones YouTube songs stop when the screen turns off, so keep it on while one plays.
  useEffect(() => {
    if (!playing || !player.video || !navigator.wakeLock || !matchMedia("(pointer: coarse)").matches) return;
    let lock, over = false;
    const hold = async () => {
      if (document.hidden) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (over) lock.release();
      } catch {} // low battery: the phone may refuse
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { over = true; document.removeEventListener("visibilitychange", hold); lock?.release().catch(() => {}); };
  }, [playing, id]);
  const resolving = useRef(0),
    requestedSong = useRef(null),
    retry = useRef(0);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !t.id) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album || "",
      artwork: [{ src: new URL(t.cover || "0.jpg", location.href).href, sizes: "544x544" }],
    });
  }, [t.id, t.title, t.cover]);
  function tellPosition(position) {
    if (!t.id || !(duration > 1)) return;
    try {
      navigator.mediaSession?.setPositionState?.({ duration, position: Math.min(duration, Math.max(0, position)), playbackRate: 1 });
    } catch {}
  }
  useEffect(() => {
    if (!("mediaSession" in navigator) || !t.id) return;
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    tellPosition(time);
  }, [t.id, playing, duration, Math.floor(time / 5)]);
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const handlers = {
      seekto: (e) => seek(e.seekTime),
      play: () => player.paused && start(),
      pause: () => player.pause(),
      nexttrack: () => next(),
      previoustrack: () =>
        time > 4 || !past.length ? seek(0) : play(past[0], [id, ...manual], undefined, false, null, -1),
    };
    for (const [k, fn] of Object.entries(handlers))
      try {
        navigator.mediaSession.setActionHandler(k, fn);
      } catch {}
  });
  async function play(i, q = manual.filter((n) => n !== i), supplied, openQueue = false, voiceRequest = null, step = 0) {
    const token = ++resolving.current;
    let a = supplied?.id===id && find(i) ? find(i) : supplied || find(i);
    if ((a?.legacy || a?.audioId) && !a.embedded && !a.exactChart) {
      const clean = (x) =>
        x
          .normalize("NFKD")
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]/gu, "");
      const match = local.find(
        (f) =>
          f.quality === "Lossless" &&
          ((a.isrc && a.isrc === f.isrc) ||
            (clean(a.title) === clean(f.title) &&
              clean(a.artist) === clean(f.artist) &&
              Math.abs(a.duration - f.duration) < 2)),
      );
      if (match) {
        a = match;
        i = a.id;
        E("Playing matching local lossless file");
      }
    }
    if (!a) return;
    if (a.legacy) {
      const query = a.title;
      try {
        const match = await recoverSaved(a);
        if (resolving.current !== token) return;
        if (match) {
          a = match;
          i = a.id;
          remember([a]);
        }
      } catch {}
      if (resolving.current !== token) return;
      if (!a.src) {
        M("");
        leaveArtwork();
        A(false);
        showResults(query);
        modeSet("audio");
        E("Choose an available audio version for this saved track.");
        return;
      }
    }
    const key = id + "h" + Math.floor(new Date().getHours() / 6),
      delta = time > duration * 0.7 ? 2 : time > 1 && time < 15 ? -1 : 0;
    T({
      ...taste,
      [id]: (taste[id] || 0) + delta,
      [key]: (taste[key] || 0) + delta,
      [i]: i === id ? (taste[i] || 0) + delta + 1 : (taste[i] || 0) + 0.2,
    });
    if (i !== id) D((d) => explore(d, { delta, fresh: !likes.includes(id) && (plays[id]?.n || 0) <= 1 }));
    if (id && id !== i) H([id, ...past.filter((x) => x !== id)].slice(0, 250));
    if (i !== id || openQueue || supplied) setPlayed(step && id ? Math.max(0, played + step) : 0);
    if(!step) retry.current=0;
    waiting.current=false;
    Q(q);
    sameRadio.current=!openQueue && station.includes(i) ? i : 0;
    if(i!==id && !sameRadio.current){suggest([]);omit([])}
    select(i);
    if (a.audioId) {
      keep([a]);
      remember([a]);
    }
    if (openQueue && !full && !queueTab) phone ? XF(true) : setQueueTab("Up next");
    // ARIA's own artwork view stays in front; the YouTube player is off-screen
    // or a small card (see playerCard).
    showVideo(false);showMini(!!a.embedded);askTap(false);videoNotice("");
    player.src = a.src;
    requestedSong.current = voiceRequest ? i : null;
    localStorage.position = 0;
    U(0);
    counted.current = false;
    if (!blending.current) deck.stopTail();
    start();
    arriving.current = (blending.current || faded.current) && player.video ? soundPrefs.blend : 0;
    if (arriving.current) player.fade = 0;
    else if (faded.current) deck.fadeIn(soundPrefs.blend);
    faded.current = false;
  }
  const counted = useRef(true), blending = useRef(false), arriving = useRef(0), faded = useRef(false);
  // What plays when this song ends.
  function advance() {
    if (!manual.length && !auto && !repeat) S(false);
    else if (repeat === 1) play(id, manual);
    else if (repeat === 2) play(queue[0] || id, [...queue.slice(1), id]);
    else next();
  }
  function blend() {
    const seconds = soundPrefs.blend, whole = player.duration, left = whole - player.currentTime;
    if (arriving.current) {
      const part = Math.min(1, player.currentTime / arriving.current);
      player.fade = part;
      if (part === 1) arriving.current = 0;
    }
    const follows = repeat !== 1 && (repeat === 2 ? queue[0] : manual.some((i) => i !== id && find(i)) || (auto && station[0]));
    const ends = seconds && follows && whole > seconds * 4;
    if (player.video) {
      if (!arriving.current) player.fade = ends && left < seconds ? Math.max(0, left / seconds) : 1;
      return;
    }
    if (!ends || blending.current) return;
    if (left < seconds + 5) deck.prepareTail();
    if (left > seconds || left < 0.5 || player.paused) return;
    blending.current = true;
    const from = player.src;
    deck.handOver(left - 0.2).then(() => {
      if (player.src !== from || player.paused) return deck.stopTail(); // paused or changed meanwhile
      latest.current.advance();
      if (!player.video) deck.fadeIn(left - 0.2);
    }).catch(() => deck.stopTail()).finally(() => (blending.current = false));
  }
  const latest = useRef({});
  latest.current = { advance };
  const preload=queue.length && playing && duration-time<25 ? find(queue[0])?.src : "";
  useEffect(()=>{
    if(!preload || !preload.startsWith("/api/audio/") || navigator.connection?.saveData)return;
    const audio=document.createElement("audio");
    audio.preload="metadata";audio.src=preload;
    return ()=>{audio.removeAttribute("src");audio.load()};
  },[preload]);
  function next() {
    const q = manual.filter(i=>find(i) && i!==id);
    const first=q[0] || (auto && station[0]);
    if (!first) {
      waiting.current=!!(auto && (player.audio.ended || player.video) && radioStatus);
      return;
    }
    play(first, q.slice(1), undefined, false, null, 1);
  }
  function previous() {
    if (time > 4 || !past.length) seek(0);
    else play(past[0], [id, ...manual], undefined, false, null, -1);
  }
  function toggle() {
    if (t.legacy) return play(id, manual);
    if (!player.src) {
      if (t.src) return play(id, manual);
      const first = shelves[0]?.tracks;
      if (first?.length)
        return play(first[0].id, first.slice(1).map((x) => x.id), first[0]);
      return E("Search for a song to start listening.");
    }
    player.paused ? start() : player.pause();
  }
  useEffect(() => {
    player.ontimeupdate = () => {
      if(player.currentTime>3)retry.current=0;
      U(player.currentTime);
      localStorage.position = player.currentTime;
      if (!counted.current && player.currentTime > Math.min(30, (duration > 1 ? duration : 60) / 2)) {
        counted.current = true;
        setPlays((prev) => Object.fromEntries([...Object.entries(prev).filter(([k]) => k !== String(id)).slice(-2999), [id, { n: (prev[id]?.n || 0) + 1, at: Date.now() }]]));
      }
      blend();
    };
    player.onerror = () => {
      S(false);
      if (!t.audioId) return E("This file can't be played.");
      if (requestedSong.current===t.id || !auto || !queue.some(i=>i!==id && find(i)) || retry.current>=3)
        return E("Stream unavailable. Choose another recording.");
      retry.current++;
      E("Stream unavailable. Skipping to the next song.");
      next();
    };
    player.onplay = () => {videoNotice("");askTap(false);S(true)};
    player.onpause = () => S(false);
    player.onended = () => { if (!blending.current) { faded.current = soundPrefs.blend > 0; advance(); } };
    function key(e) {
      if (
        (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey &&
        !e.target.isContentEditable &&
        (e.target.matches?.(".seek input") ||
          (!e.target.closest?.("input, textarea, select, [role=slider], [role=dialog], .shade") &&
            !document.querySelector(".shade"))) &&
        player.src
      ) {
        e.preventDefault();
        const seconds = e.shiftKey ? 10 : 5;
        seek(player.currentTime + (e.key === "ArrowRight" ? seconds : -seconds));
        return;
      }
      if (e.key === "Escape") {
        M("");
        if (!modal) {
          if (full) leaveArtwork();
          else if (queueTab) setQueueTab("");
          else if (lyricsOn) showLyrics(false);
          else if (analog) A(false);
          else if (col) { serial.current++; setCol(null); }
          else if (query) updateSearch("");
          else if (picked) setPicked(null);
          else if (albumOpen) openAlbum(null);
          else if (coverHome) setCoverHome(false);
          else setHomeList(null);
        }
      }
      const typing = e.target.isContentEditable || e.target.matches?.("input:not([type=range],[type=checkbox]), textarea, select");
      if (access.keys !== false && !typing && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && !document.querySelector(".shade")) {
        const act = {
          n: () => next(), p: () => previous(), q: () => setQueueTab(queueTab ? "" : "Up next"),
          m: () => { if (vol) muted.current = vol; V(vol ? 0 : muted.current || 0.7); E(vol ? "Muted" : "Sound on"); },
          l: () => { if (t.id) { heart(id).props.click(); E(likes.includes(id) ? "Removed from Liked Songs" : "Added to Liked Songs"); } },
          "?": () => M({ sheet: "keys", title: "Keyboard shortcuts" }),
        }[e.key.toLowerCase()];
        if (act) { e.preventDefault(); return act(); }
      }
      if ((e.ctrlKey && e.key === "k") || (e.key === "/" && access.keys !== false && !typing && !document.querySelector(".shade"))) {
        e.preventDefault();
        M("");
        if (full) leaveArtwork();
        if (full) requestAnimationFrame(() => search.current.select());
        else search.current.select();
      }
      if (
        e.code === "Space" &&
        !["INPUT", "BUTTON"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (error) {
      let tm = setTimeout(() => E(""), 3600);
      return () => clearTimeout(tm);
    }
  }, [error]);
  async function upload(e) {
    try {
      let files = Array.from(e.target.files),
        stored = (await get("songs")) || [];
      for (let file of files) {
        let key = file.name + file.size;
        if (stored.some((s) => s.id === key)) continue;
        try {
          stored.unshift({ file, id: key, added: Date.now(), ...(await readTags(file)) });
        } catch {
          E("Could not read " + file.name);
        }
      }
      await set("songs", stored);
      L(stored.map(hydrate));
      go("Local Files");
    } catch {
      E("Import failed. Check available browser storage.");
    }
    e.target.value = "";
  }
  const [found, setFound] = state(null),
    [col, setCol] = state(null),
    [allSongs, setAllSongs] = state(false);
  async function catalog(kind, key) {
    clearTimeout(searchDelay.current);
    key = key.trim();
    if (!key || (inFlight.current?.key === key && inFlight.current.n === serial.current)) return;
    setCol(null);
    setAllSongs(false);
    let n = ++serial.current;
    inFlight.current?.abort?.abort();
    inFlight.current = {key,n};
    LD(SEARCHING);
    C([]);
    setFound(null);
    try {
      inFlight.current.abort=new AbortController();
      const term=searchTerm(key)||key;
      const r = await everything(term,AbortSignal.any([inFlight.current.abort.signal,AbortSignal.timeout(18000)])).catch(() => null);
      if (n !== serial.current) return;
      if (!r) throw Error("Search unavailable");
      if(r.songs?.length)saveQueries(prev=>[term,...prev.filter(x=>x!==term)].slice(0,12));
      if (n !== serial.current) return;
      keep([...(r.songs || []),...(r.youtube||[])]);
      if (r.top?.kind === "song") keep([r.top]);
      C(r.songs || []);
      setFound(r);
      LD(r.top || r.youtube?.length || r.songs?.length || r.recordings?.length ? "" : "No matching stream found. Try another spelling or import the song.");
    } catch {
      if (n === serial.current)
        LD("Search unavailable. Check that the ARIA server is running.");
    } finally {
      if (inFlight.current?.n === n) inFlight.current = null;
    }
  }
  async function openItem(item) {
    if (item.kind === "song") return play(item.id, [], item, true);
    const n = ++serial.current;
    setCol({ ...item, tracks: null });
    document.querySelector("main").scrollTop = 0;
    try {
      const r = await collection(item);
      if (n !== serial.current) return;
      keep(r.tracks);
      setCol({
        ...item,
        title: item.title || item.name || r.title,
        artist: item.artist || r.artist,
        year: item.year || r.year,
        cover: item.cover || item.photo || r.cover,
        tracks: r.tracks,
      });
    } catch {
      if (n === serial.current) setCol({ ...item, tracks: [], failed: true });
    }
  }
  function playAlbum(first,rest) {
    return play(first, rest, undefined, true);
  }
  function playList(list, shuffled = false) {
    if (!list?.length) return;
    const order = shuffled ? [...list].sort(() => Math.random() - 0.5) : list;
    play(order[0].id, order.slice(1).map((x) => x.id), order[0], true);
  }
  function rail(title, items, round = false) {
    if (!items?.length) return null;
    return (
      <section className="shelf">
        <h2>{title}</h2>
        <div className={"cards rail" + (round ? " round" : "")}>
          {items.map((a) => (
            <button key={a.id} onClick={() => openItem(a)}>
              <div className="cover">
                <img
                  loading="lazy"
                  src={a.cover || a.photo}
                  alt=""
                  onError={(e) => retryArtwork(e.currentTarget,a)}
                />
                <Play />
              </div>
              <span className="name">{a.title || a.name}</span>
              <small>
                {a.kind === "artist"
                  ? "Artist"
                  : [a.type, a.artist, a.year].filter(Boolean).join(" · ")}
              </small>
            </button>
          ))}
        </div>
      </section>
    );
  }
  const heart = (i) => (
    <B
      icon={Heart}
      label={likes.includes(i) ? "Unlike" : "Like"}
      on={likes.includes(i)}
      click={() => {
        if (!likes.includes(i)) remember([find(i)]);
        F(likes.includes(i) ? likes.filter((a) => a !== i) : [i, ...likes]);
      }}
    />
  );
  const controls = (
    <div className="controls">
      <B
        icon={Shuffle}
        label="Shuffle queue"
        on={shuffle}
        click={() => {
          Z(!shuffle);
          Q([...queue].sort(() => Math.random() - 0.5));
        }}
      />
      <B
        icon={SkipBack}
        label="Previous"
        click={previous}
      />
      <B
        cls="play"
        icon={playing ? Pause : Play}
        label={playing ? "Pause" : "Play"}
        click={toggle}
      />
      <B icon={SkipForward} label="Next" click={next} />
      <B
        icon={repeat === 1 ? Repeat1 : Repeat}
        label={["Repeat off", "Repeat one", "Repeat queue"][repeat]}
        on={repeat}
        click={() => W((repeat + 1) % 3)}
      />
    </div>
  );
  // Dropping a song among radio picks keeps the picks above it in that order too.
  function moveInQueue(key, to) {
    const next = upcoming.filter((i) => i !== key);
    next.splice(to, 0, key);
    const last = Math.max(to, ...next.map((i, at) => (i !== key && manual.includes(i) ? at : -1)));
    const kept = next.slice(0, last + 1);
    remember(kept.map(find));
    Q([...kept, ...manual.filter((i) => !kept.includes(i))]);
  }
  function removeFromQueue(key) {
    const at = manual.indexOf(key);
    Q(manual.filter((i) => i !== key));
    omit((prev) => [...prev, key]);
    return { key, at };
  }
  function restoreToQueue({ key, at }) {
    omit((prev) => prev.filter((i) => i !== key));
    if (at >= 0) Q((prev) => [...prev.slice(0, at), key, ...prev.slice(at).filter((i) => i !== key)]);
  }
  const queueSong = (a) => phone ? (
    <button className="track" onClick={() => play(a.id, manual.filter((x) => x !== a.id), a)}>
      <img src={a.cover || fallbackFor(a.id)} draggable={false} onError={(e) => retryArtwork(e.currentTarget, a)} />
      <span>{a.title}<small>{a.explicit ? "🅴 " : ""}{a.artist}{a.duration ? " • "+fmt(a.duration) : ""}</small></span>
    </button>
  ) : (
    <>
      <button className="track" onClick={() => play(a.id, manual.filter((x) => x !== a.id), a)}>
        <img src={a.cover || fallbackFor(a.id)} draggable={false} onError={(e) => retryArtwork(e.currentTarget, a)} />
        <span>
          {a.title}
          <small>
            {a.explicit ? "🅴 " : ""}
            {a.catalogArtist ? a.catalogArtist+" · Upload by "+a.artist : a.artist}
            {a.variant && " · "+a.variant}
            {!manual.includes(a.id) && " · "+(ranked.find(x=>x.a.id===a.id)?.reason||"Radio")}
            {a.album && a.album !== a.title ? " · " + a.album : ""}
          </small>
        </span>
      </button>
      <small>{fmt(a.duration)}</small>
    </>
  );
  function rows(ids, stationStart = false, inline = false, pick = null, limit = Infinity) {
    const list = ids.map(find).filter(Boolean);
    return list.slice(0, limit)
      .map((a, i) => (
        <div className={"row " + (id === a.id ? "current" : "") + (pick?.has(a.id) ? " picked" : "")} key={i}>
          {pick && <input type="checkbox" className="pick" aria-label={"Select " + a.title} checked={pick.has(a.id)} onChange={() => togglePick(a.id)} />}
          <button
            className="track"
            onClick={() =>
              pick ? togglePick(a.id) :
              play(
                a.id,
                stationStart ? [] : list.slice(i + 1).map((x) => x.id),
                a,
                !inline,
              )
            }
          >
            <img
              src={a.cover || fallbackFor(a.id)}
              onError={(e) => retryArtwork(e.currentTarget, a)}
            />
            <span>
              {a.title}
              <small>
                {a.explicit ? "🅴 " : ""}
                {a.catalogArtist ? a.catalogArtist+" · Upload by "+a.artist : a.artist}
                {a.variant && " · "+a.variant}
                {a.album && a.album !== a.title ? " · " + a.album : ""}
              </small>
            </span>
          </button>
          <code>{a.quality}</code>
          <small>{fmt(a.duration)}</small>
          {heart(a.id)}
          <B
            icon={Ellipsis}
            label={"Options for " + a.title}
            click={() => M(a)}
          />
        </div>
      ));
  }
  // Read-only: they follow the listener's YouTube account.
  const ytLists=React.useMemo(()=>youtube.data ? {"Liked on YouTube":youtube.data.likes.map(a=>a.id),...Object.fromEntries(youtube.data.lists.map(l=>[l.name+" (YouTube)",l.songs.map(a=>a.id)]))} : {},[youtube.data]);
  const recent=[...new Set(t.id ? [id,...past] : past)]; // the song on now joins the history when the next one starts
  const searchWords=React.useMemo(()=>query ? searchTerm(query).split(/\s+/) : [],[query]);
  let ids = query
    ? all
        .filter((a) => !a.legacy && !a.audioId)
        .filter(a=>searchWords.every(w=>[a.title,a.artist,a.album].join(" ").toLowerCase().includes(w)))
        .map((a) => a.id)
    : lists[page] || ytLists[page] ||
      {
        "Recently Played": recent,
        "Liked Songs": likes,
        "Local Files": local.map((a) => a.id),
        Radio: radio(),
      }[page] ||
      all.map((a) => a.id);
  function shelf({ title, tracks }) {
    return (
      <section className="shelf" key={title}>
        <div className="between">
          <h2>{title}</h2>
          <button
            className="ghost"
            onClick={() =>
              play(tracks[0].id, tracks.slice(1).map((x) => x.id), tracks[0])
            }
          >
            <Play />
            Play all
          </button>
        </div>
        <div className="cards rail">
          {tracks.map((a, i) => (
            <button
              key={a.id}
              className={id === a.id ? "current" : ""}
              onClick={() =>
                a.id === id
                  ? toggle()
                  : play(a.id, tracks.slice(i + 1).map((x) => x.id), a)
              }
            >
              <div className="cover">
                <img
                  loading="lazy"
                  src={a.cover||fallbackFor(a.id)}
                  alt=""
                  onError={(e) => retryArtwork(e.currentTarget,a)}
                />
                {id === a.id && playing ? <Pause /> : <Play />}
              </div>
              <span className="name">{a.title}</span>
              <small>{a.catalogArtist||a.artist}</small>
            </button>
          ))}
        </div>
      </section>
    );
  }
  // ---- library tools (library.mjs, LibraryTools.jsx, Sheets.jsx) ----
  const mine = React.useMemo(() => [...new Set([...local.map((a) => a.id), ...likes, ...recent, ...Object.values(lists).flat(), ...Object.values(ytLists).flat()])]
    .map(find).filter((a) => a && !a.legacy), [local, likes, past, t.id, lists, ytLists, library, pool]);
  const smartIds = React.useMemo(() => Object.fromEntries(Object.entries(smart).map(([name, list]) =>
    [name, smartSongs(list, mine, { likes, plays, moods: moodSongs }).map((a) => a.id)])), [smart, mine, likes, plays, moodSongs]);
  if (!query && page in smart) ids = smartIds[page];
  const tools = !query && page !== "Albums" && (libraryPages.includes(page) || page in lists || page in smart || page in ytLists) && page !== "Library";
  const listSize = ids.length;
  if (tools) ids = sorted(matching(ids.map(find).filter(Boolean), listText), sorts[page], plays).map((a) => a.id);
  const albums = page === "Albums" && !query ? albumsOf(mine) : [];
  const albumShown = albumOpen && albums.find((a) => a.id === albumOpen);
  const taken = (name) => name in lists || name in smart || name in ytLists || name === "Trending" || nav.some((a) => a[1] === name) || libraryPages.includes(name);
  const togglePick = (i) => setPicked((prev) => { const next = new Set(prev); if (!next.delete(i)) next.add(i); return next; });
  const undoable = (text, run) => { E(""); setUndo({ text, run }); };
  const countOf = (n) => n + (n === 1 ? " song" : " songs");

  // Moods come from YouTube Music and are asked for again each day.
  const askedMoods = useRef(new Set());
  const loadMood = (name) => {
    if (!name || askedMoods.current.has(name)) return;
    askedMoods.current.add(name);
    const show = (tracks) => { keep(tracks); setMoodSongs((prev) => ({ ...prev, [name]: tracks })); };
    get("mood:" + name).catch(() => null).then((saved) => {
      if (saved) show(saved.tracks);
      if (saved && Date.now() - saved.at < 86400000) return;
      return fetch("/api/mood?name=" + encodeURIComponent(name)).then((r) => (r.ok ? r.json() : [])).then((tracks) => {
        if (tracks.length) { show(tracks); set("mood:" + name, { at: Date.now(), tracks }).catch(() => {}); }
        else if (!saved) show([]);
      });
    }).catch(() => setMoodSongs((prev) => ({ [name]: [], ...prev })));
  };
  useEffect(() => { Object.values(smart).flatMap(moodsIn).forEach(loadMood); }, [smart]);

  // Songs taken out of ARIA. The files themselves are never touched.
  async function removeLocal(keys) {
    const out = new Set(keys), stored = (await get("songs")) || [], fromFolders = folders.songs.filter((a) => out.has(a.id)).map((a) => a.id);
    const removed = stored.filter((a) => out.has(a.id));
    try { if (removed.length) await set("songs", stored.filter((a) => !out.has(a.id))); }
    catch { return E("ARIA couldn't change its saved songs."); }
    L((prev) => prev.filter((a) => !out.has(a.id)));
    setGone((prev) => [...new Set([...prev, ...fromFolders])]);
    undoable("Removed " + countOf(keys.length) + " from ARIA", async () => {
      setGone((prev) => prev.filter((i) => !fromFolders.includes(i)));
      if (!removed.length) return;
      const now = (await get("songs")) || [], all = [...removed, ...now.filter((a) => !out.has(a.id))];
      await set("songs", all);
      L(all.map(hydrate));
    });
  }
  function removePicked() {
    const playingNow = page === "Recently Played" && picked.has(id) && !past.includes(id);
    const out = [...picked].filter((i) => !playingNow || i !== id), left = (list) => list.filter((i) => !picked.has(i));
    setPicked(new Set());
    if (!out.length) return E("The song that's on now stays here");
    if (page === "Local Files") return removeLocal(out);
    if (page === "Liked Songs") { const was = likes; F(left(likes)); return undoable("Unliked " + countOf(out.length), () => F(was)); }
    if (page === "Recently Played") { const was = past; H(left(past)); return undoable("Removed " + countOf(out.length) + " from history", () => H(was)); }
    const was = lists[page], name = page;
    P({ ...lists, [name]: left(was) });
    undoable("Removed " + countOf(out.length) + " from " + name, () => P((prev) => ({ ...prev, [name]: was })));
  }
  function addPicked(where) {
    const out = [...picked];
    remember(out.map(find));
    if (where === "+") return M({ sheet: "name", title: "New playlist", songs: out });
    const name = where.slice(1);
    P({ ...lists, [name]: [...new Set([...lists[name], ...out])] });
    E("Added " + countOf(out.length) + " to " + name);
    setPicked(new Set());
  }
  function deleteList(name) {
    const isSmart = name in smart, was = isSmart ? smart[name] : lists[name];
    const without = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== name));
    (isSmart ? setSmart : P)(without);
    go("Library");
    undoable("Deleted " + name, () => (isSmart ? setSmart : P)((prev) => ({ ...prev, [name]: was })));
  }
  const editSongs = (songs) => M({ sheet: "details", title: "Edit details", songs });

  // Why a song is suggested, in words.
  const shelfOf = (a) => shelves.find((s) => s.tracks.some((x) => x.id === a.id))?.title;
  function resetTaste() {
    const was = [taste, plays, hidden, recentQueries, dial, weekly];
    T({}); setPlays({}); hide([]); saveQueries([]); D(45); setWeekly({ week: 0, tracks: [] }); setRadios([]);
    oldRadios.current = { at: 0, radios: [] }; asked.current = ""; del("radios").catch(() => {});
    M("");
    undoable("Recommendations start fresh from your likes", () => { T(was[0]); setPlays(was[1]); hide(was[2]); saveQueries(was[3]); D(was[4]); setWeekly(was[5]); });
  }
  const reasons = (a) => reasonsFor(a, { seed: t, pick: ranked.find((x) => x.a.id === a.id), from: forYou.find((x) => x.a.id === a.id)?.from, likes, past, taste, find, recentQueries, shelf: shelfOf(a) });
  const lessons = React.useMemo(() => (modal?.sheet === "taste" ? learned(taste, find) : null), [modal, taste]);

  // Links to and from another device.
  const site = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? "https://aira-three-wheat.vercel.app" : location.origin;
  useEffect(() => {
    async function open() {
      const link = readLink(location.hash);
      if (!link) return;
      history.replaceState(null, "", location.pathname + location.search);
      E("Opening the link…");
      const parts = [];
      for (let i = 0; i < link.ids.length; i += 25) parts.push(link.ids.slice(i, i + 25));
      const songs = (await Promise.all(parts.map((ids) => fetch("/api/youtube/songs?ids=" + ids.join(",")).then((r) => (r.ok ? r.json() : [])).catch(() => [])))).flat();
      E("");
      M({ sheet: "incoming", title: link.kind === "queue" ? "Continue listening?" : "Shared playlist", link, songs });
    }
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  function acceptLink({ link, songs }) {
    keep(songs); remember(songs); M("");
    if (link.kind === "playlist") {
      const name = link.name in lists || !taken(link.name) ? link.name : link.name + " (shared)";
      P((prev) => ({ ...prev, [name]: [...new Set([...(prev[name] || []), ...songs.map((a) => a.id)])] }));
      return go(name);
    }
    play(songs[0].id, songs.slice(1).map((a) => a.id), songs[0], true);
    if (link.at > 5 && songs[0].video === link.ids[0]) seek(link.at);
  }

  // Sound: even loudness, output, and settings for people who need them.
  const upNext = find(queue.find((i) => i !== id));
  useEffect(() => {
    if (!soundPrefs.even || !t.file) return deck.setLevel(0);
    let on = true;
    deck.gainFor(t).then((db) => on && deck.setLevel(db)).then(() => on && playing && deck.gainFor(upNext));
    return () => { on = false; };
  }, [t.id, soundPrefs.even, playing, upNext?.id]);
  useEffect(() => {
    deck.pickOutput(soundPrefs.output).catch(() => { deck.pickOutput(""); if (soundPrefs.output) E("Those speakers aren't available. Using the default output."); });
  }, [soundPrefs.output, playing]);
  useEffect(() => deck.equalize(eq), [eq]);
  useEffect(() => {
    for (const root of [document.documentElement, mini?.document?.documentElement]) {
      root?.classList.toggle("more-contrast", !!access.contrast);
      root?.classList.toggle("less-motion", !!access.still);
    }
  }, [access, mini]);

  const picks = [
    ...new Set([...likes, ...past, ...station]),
  ]
    .filter((i) => find(i)?.audioId)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 8);
  const [gallery, view] = saved("gallery", "Flags");
  const [center, focusCover] = state(0);
  const featured = [
    ...new Set([
      id,
      ...queue.slice(0, 12),
      ...station,
      ...picks,
      ...(shelves[0]?.tracks || []).map((a) => a.id),
      ...local.map((a) => a.id),
      ...shelves.slice(1).flatMap((x) => x.tracks.slice(0, 3).map((a) => a.id)),
    ]),
  ]
    .map(find)
    .filter(a=>a?.id && a.src && !blocked(a,hidden))
    .slice(0, 30)
    .map((a) => ({
      id: String(a.id),
      song: a,
      title: a.title,
      subtitle: a.artist,
      imageSrc: a.cover,
      imageAlt: a.title,
    }));
  useEffect(() => {
    focusCover(0);
  }, [id, page]);
  const personal=React.useMemo(()=>mixes({
    history:[...new Set([...past,...likes])].map(find).filter(Boolean),
    station:station.map(find).filter(Boolean),trending:shelves[0]?.tracks||[],seed:t,score,hidden,
    picks:forYou,radios,discover:weekly.tracks,plays
  }),[ranked,shelves,hidden,omitted,forYou,weekly]);
  const myShelves=React.useMemo(()=>sortShelves(shelves,me),[shelves,me]);
  const [albumFlags, setAlbumFlags] = saved("flags", false);
  const [searchFlags, setSearchFlags] = saved("searchFlags", false);
  const [flags,setFlags] = query ? [searchFlags,setSearchFlags] : [albumFlags,setAlbumFlags];
  const request = useRef(0),
    muted = useRef(0.7);
  // Show search results, as the voice search button does. The assistant also
  // uses this when it isn't sure which recording you meant.
  function updateSearch(term) {
    setQueueTab(""); setCategory("All");
    clearTimeout(searchDelay.current);
    serial.current++;
    if (full) leaveArtwork();
    M(""); A(false); XF(false); showLyrics(false);
    setCol(null); setFound(null); C([]); LD(""); Y(term);
    document.querySelector("main")?.scrollTo(0,0);
  }
  function showResults(term) {
    updateSearch(term);
    if (term === query) catalog(mode, term);
  }
  const offerResults = (term) => ({
    text: "Here's what I found for " + term,
    speak: true,
    start: () => showResults(term),
  });
  async function voice(c) {
    const n = ++request.current;
    const pct = (v) => Math.round(v * 100) + "%";
    switch (c.type) {
      case "pause":
        if (!player.paused) player.pause();
        return "Paused";
      case "resume":
        if (player.paused || !player.src) toggle();
        return "Playing " + t.title;
      case "next":
        next();
        return "Next song";
      case "previous":
        time > 4 || !past.length ? seek(0) : play(past[0], [id, ...manual], undefined, false, null, -1);
        return "Previous song";
      case "restart":
        seek(0);
        if (player.paused) start();
        return "From the top";
      case "seek":
        seek(Math.max(0, Math.min(duration - 1, time + c.delta)));
        return (c.delta > 0 ? "Forward " : "Back ") + Math.abs(c.delta) + " seconds";
      case "volume":
        V(Math.max(0, Math.min(1, c.value)));
        return "Volume " + pct(c.value);
      case "volumeBy": {
        const v = Math.max(0, Math.min(1, vol + c.delta));
        V(v);
        return "Volume " + pct(v);
      }
      case "mute":
        muted.current = vol || muted.current;
        V(0);
        return "Muted";
      case "unmute":
        V(muted.current || 0.7);
        return "Unmuted";
      case "like":
        if (!t.id) return { text: "Nothing is playing.", speak: true };
        remember([t]);
        F([...new Set([id, ...likes])]);
        return { text: "Added " + t.title + " to Liked Songs", speak: true };
      case "unlike":
        F(likes.filter((x) => x !== id));
        return "Removed from Liked Songs";
      case "shuffle":
        Z(c.on);
        if (c.on) Q([...queue].sort(() => Math.random() - 0.5));
        return "Shuffle " + (c.on ? "on" : "off");
      case "repeat":
        W(c.mode);
        return ["Repeat off", "Repeating this song", "Repeating the queue"][c.mode];
      case "sleepTimer":
        clearTimeout(sleep);
        if (!c.minutes) return { text: "Sleep timer cancelled", speak: true };
        sleep = setTimeout(() => player.pause(), c.minutes * 60000);
        return { text: "Okay, music will stop in " + c.minutes + " minutes", speak: true };
      case "lyrics":
        setQueueTab("");
        M("");
        if (full) leaveArtwork();
        A(false);
        XF(false);
        showLyrics(c.on);
        return c.on ? "Showing lyrics" : "Lyrics hidden";
      case "nowPlaying":
        return t.id
          ? { text: "This is " + t.title + " by " + t.artist, speak: true }
          : { text: "Nothing is playing right now.", speak: true };
      case "radio":
        if (!t.audioId) return { text: "Play a song first, then ask for more like it.", speak: true };
        setAuto(true);
        return {text: station.length ? "Queued songs like "+t.title : "Looking for more like "+t.title,speak:true};
      case "playSomething": {
        const list = station.length ? station.map(find).filter(Boolean) : shelves[0]?.tracks;
        if (!list?.length) return { text: "Trending songs are still loading.", speak: true };
        const pick = 0;
        return {
          text: "Playing " + list[pick].title + " by " + list[pick].artist,
          speak: true,
          after: () =>
            play(list[pick].id, [], list[pick]),
        };
      }
      case "heard": {
        // From the search microphone: look up the likeliest transcripts together and play what they lead to.
        const own = c.wanted.map((w) => matchRecording(w.name, local)).find(Boolean);
        if (own) return { text: "Playing " + own.title, start: () => play(own.id, [], own) };
        const found = [];
        const picked = await new Promise((done) => {
          let left = c.wanted.length;
          for (const w of c.wanted) audioTracks(w.name, null, AbortSignal.timeout(8000)).catch(() => []).then((songs) => {
            found.push({ ...w, songs: songs.filter((a) => a?.src) });
            const best = decide(found);
            // Sure early only when that song explains what every language heard.
            if (!--left || (best?.times > 1 && c.wanted.every((x) => fits(x.name, best.song) > 0.7))) done(best);
          });
        });
        if (n !== request.current) return "";
        const name = (picked && c.wanted.find((w) => fits(w.name, picked.song) > 0.85) || picked || c.wanted[0]).name; // English or Hindi letters when they fit
        if (!picked) return { text: "No songs found for " + name, start: () => showResults(name) };
        // A scrap such as "So" that one language heard is too little to play on.
        if (picked.times < 2 && picked.name.length < 4) return { text: "Here's what I found for " + name, start: () => showResults(name) };
        keep(picked.songs);
        return {
          text: "Playing " + (picked.artist ? "songs by " + performer(picked.song) : picked.song.title),
          start: () => { showResults(name); play(picked.song.id, picked.songs.filter((a) => a.id !== picked.song.id).map((a) => a.id), picked.song); },
        };
      }
      case "unclear":
        return {text:"I missed that. Please say the song title and artist.",speak:true,retry:true};
      case "play": {
        const term = c.query;
        const match = !c.artist && matchRecording(term,local,c);
        if (match && !c.artist)
          return { text: "Playing " + match.title, speak: true, start: () => play(match.id, [], match, false, c) };
        try {
          // Resolve a specific recording without waiting for a radio queue.
          const songs = c.artist || /^(album|playlist|songs by|radio) /.test(term)
            ? [] : await audioTracks(term, null, AbortSignal.timeout(6000)).catch(() => []);
          if (n !== request.current) return "";
          const exact = matchRecording(term,songs.filter(a=>!a.variant).map(a=>a.catalogArtist?
            {...a,title:a.catalogTitle,artist:a.catalogArtist,original:a}:a),c);
          const r = exact ? {tracks:[exact.original||exact], say: exact.title + " by " + exact.artist} : await smart(term, c.artist);
          if (n !== request.current) return "";
          if (!r.tracks?.length) return offerResults(term);
          // The catalog may return an unrelated top hit even for nonsense input.
          if (!exact && !c.artist && !/^(album|playlist|songs by|radio) /.test(term)) {
            const directArtist = r.kind==="artist" && !c.performer && !c.guess &&
              r.say?.replace(/^songs by /i,"").toLowerCase()===term.toLowerCase();
            // Not sure it's the right recording: let the user pick, like voice search.
            if (!directArtist && !matchRecording(term,[r.tracks[0]],c)) return offerResults(term);
          }
          keep(r.tracks);
          return {
            text: "Playing " + r.say,
            speak: true,
            start: () =>
              play(r.tracks[0].id, r.tracks.slice(1).map((x) => x.id), r.tracks[0], false, c.artist ? null : c),
          };
        } catch {
          return { text: "I couldn't load that. Try the song or artist again.", speak: true, retry: true };
        }
      }
    }
    return { text: "Sorry, I didn't catch that.", speak: true };
  }
  function expandArtwork() {
    if(videoOpen){videoHost.current?.querySelector("iframe")?.requestFullscreen?.().catch(()=>E("Use the video fullscreen button."));return}
    XF(true);
    document
      .querySelector(".app")
      .requestFullscreen?.()
      .catch(() => {});
  }
  // On phones the song bar opens full screen with the music controls. On larger
  // screens it opens the song with its Up next list, and Expand is full screen.
  const phone = matchMedia("(pointer: coarse) and (max-width: 740px), (pointer: coarse) and (max-height: 520px)").matches;
  function openSong() {
    if (!t.id) return search.current?.focus();
    if (phone) return expandArtwork();
    leaveArtwork();M("");
    setQueueTab("Up next");
  }
  function leaveArtwork() {
    XF(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    function changed() {
      if (!document.fullscreenElement) XF(false);
    }
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const visibleArt = t.cover || fallbackFor(t.id);
  const home = page === "Home" && !query;
  const stereo=analog && !full && !queueTab;
  // Pages that scroll run on behind the floating player; the others end above it.
  const scrolls=!full && !analog && !queueTab && !lyricsOn && !videoOpen && !(home && coverHome);
  const inside=!scrolls || !!query || page!=="Home" || !!homeList; // Back has somewhere to go
  const walkman=()=>{showLyrics(false);setQueueTab("");XF(false);A(true)};
  // The home stage can show lyrics or chords for a song that isn't playing yet.
  function showFor(song, kind) {
    if (song.id !== id) play(song.id, [], song);
    A(false);XF(false);setQueueTab("");showLyrics(kind);
  }
  const progress=<SeekBar key={id} time={time} duration={t.id ? duration : 0} seek={seek}/>;
  const walkmanDeck = (expand) => (
    <Tactile track={t} cover={visibleArt} retry={retryArtwork} playing={playing}
      time={time} duration={duration} analyser={deck.analyser} controls={controls} seekBar={progress}
      volume={vol} setVolume={V} like={heart(id).props.click} liked={likes.includes(id)}
      position={t.id?played+1:0} total={played+(t.id?1:0)+queue.filter(i=>i!==id&&find(i)).length}
      seek={seek} next={next} clock={playbackClock} expand={expand}/>
  );
  async function floatWalkman() {
    if (mini) return mini.close();
    if (!player.src && !t.src && shelves[0]?.tracks.length) {
      // Nothing played yet: have the first song waiting.
      const [first, ...rest] = shelves[0].tracks;
      remember([first]);
      Q(rest.map((x) => x.id));
      select(first.id);
      player.src = first.src;
    }
    if (player.video && !player.frame) E("Opening the mini Walkman…");
    try {
      if (!desktop) await player.warm(); // the Windows program may start songs at any time
      setMini(await openMini());
      E("");
    } catch {
      E("Your browser couldn't open the mini Walkman.");
    }
  }
  // ARIA for Windows calls this when its window is closed.
  window.openMiniWalkman = () => (miniOpen() ? undefined : floatWalkman());
  const lyricPane = (
            <Lyrics
              track={t}
              clock={playbackClock}
              guitar={!queueTab && lyricsOn === "guitar"}
              recording={t.file ? JSON.stringify([t.id,t.file.lastModified]) : player.src}
              duration={duration}
              seek={(n) => {
                seek(n);
                if (player.paused) start();
              }}
              playing={playing}
              close={() => queueTab ? setQueueTab("Up next") : showLyrics(false)}
            />
  );
  const upcoming = queueTab || (full && phone) ? [...new Set(queue)].filter(i=>find(i)) : [];
  const mixTitle = mix.title && t.embedded && auto ? mix.title+" mix" : "Up next";
  const mixBar = mixNames.length>0 && <MixChoices names={mixNames} on={mix.on} busy={mix.busy} pick={pickMix}/>;
  const matchesQuery = a => a && searchWords.every(w=>[a.title,a.artist,a.catalogArtist,a.album].join(" ").toLowerCase().includes(w));
  const again = query && !col ? [...new Set(past)].filter(i=>matchesQuery(find(i))).slice(0,4) : [];
  const libraryHits = query && category==="Library" ? [...new Set([...ids,...likes,...past,...Object.values(lists).flat(),...Object.values(ytLists).flat()])].filter(i=>matchesQuery(find(i))) : [];
  const showGroup = name => category==="All" || category===name;
  const artistTracks = found?.top?.kind==="artist" ? online.filter(a=>a.artist?.toLowerCase().split(/, | & /).includes(found.top.name?.toLowerCase())) : [];
  const related = queueTab==="Related" ? station.filter(i=>i!==id && find(i)) : [];
  const albumsShown = sortedAlbums(matching(albums.map(a=>({...a,title:a.name,album:a.songs.map(s=>s.title).join(" ")})), listText), sorts.Albums);
  function sheet(m) {
    const name = (i) => { const a = find(i); return a && { key: i, name: a.title, by: a.artist }; };
    switch (m.sheet) {
      case "duplicates": return <Duplicates groups={duplicatesOf(local)} remove={removeLocal}/>;
      case "details": return <EditDetails songs={m.songs} save={changes=>{
          setEdits(prev=>({...prev,...Object.fromEntries(m.songs.map(a=>[a.id,{...prev[a.id],...changes}]))}));M("");setPicked(null);E("Details saved")}}
        reset={m.songs.some(a=>edits[a.id]) && (()=>{setEdits(prev=>Object.fromEntries(Object.entries(prev).filter(([k])=>!m.songs.some(a=>a.id===k))));M("");E("Using the file's own details")})}/>;
      case "backup": return <Backup notify={E} read={readBackup}
        make={()=>makeBackup({likes:ownLikes,lists,smart,history:past,taste,radioFeedback:hidden,followedArtists:following,plays,edits,catalog:library})}
        restore={data=>{
          const all=mergeBackup({likes:ownLikes,lists,smart,history:past,taste,radioFeedback:hidden,followedArtists:following,plays,edits,catalog:library},data);
          saveLibrary(all.catalog);setOwnLikes(all.likes);P(all.lists);setSmart(all.smart);H(all.history);T(all.taste);hide(all.radioFeedback);follow(all.followedArtists);setPlays(all.plays);setEdits(all.edits);
          go("Library");E("Your backup was added to this library");
        }}/>;
      case "share": return <ShareLink link={m.link} title={m.name} notify={E} note={"Open this link or scan the code to add these "+countOf(m.link.count)+" as a playlist. Opening a newer link later adds only what's new."+(m.link.left ? " "+countOf(m.link.left)+(m.link.left===1?" isn't":" aren't")+" included: links hold up to 100 YouTube Music songs." : "")}/>;
      case "handoff": return <ShareLink link={m.link} notify={E} note={"Scan the code with your phone, or open the link on any device, to carry on with "+(t.embedded?"this song and ":"")+"your queue."}/>;
      case "incoming": return <Incoming link={m.link} songs={m.songs} existing={m.link.kind==="playlist" && lists[m.link.name]} accept={()=>acceptLink(m)} close={()=>M("")}/>;
      case "keys": return <Shortcuts on={access.keys!==false} setOn={keys=>setAccess({...access,keys})}/>;
    }
  }
  return (
    <MotionConfig reducedMotion={access.still ? "always" : "user"}>
    <div
      data-theme="classic"
      className={
        "app" + (full ? " artwork-only" : "") + (scrolls ? " scrolls" : "") + (home && !coverHome && scrolls ? " at-home" : "")
      }
    >
      {!full && wallpaper.url &&
        <img className="custom-wallpaper" alt="" src={wallpaper.url} />}
      <img
        className="aura"
        alt=""
        key={String(t.id) + ":" + center + visibleArt + (home ? homeArt : "")}
        src={
          (home && coverHome && !analog && !full && center
            ? featured[center]?.imageSrc
            : null) || (scrolls && home && homeArt) || visibleArt
        }
      />
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept="audio/*,.flac,.m4a"
        onChange={upload}
      />
      <section className={videoOpen ? "video-open"+(queueTab?" with-radio":"") : ""}>
        <header>
          <button className="brand" title="ARIA home" onClick={() => go("Home")}>
            <AudioLines /> <span>ARIA</span>
          </button>
          {inside && <B
            cls="back"
            icon={ChevronLeft}
            label="Back"
            click={() => {
              if (queueTab) return setQueueTab("");
              if (lyricsOn) return showLyrics(false);
              if (analog) return A(false);
              if (col) { serial.current++; return setCol(null); }
              if (query) return updateSearch("");
              if (albumOpen) return openAlbum(null);
              if (coverHome) return setCoverHome(false);
              if (home && homeList) return setHomeList(null);
              G(back.at(-1) || "Home");
              J(back.slice(0, -1));
              A(false);
              XF(false);
              Y("");
            }}
          />}
          <nav className="main-nav" aria-label="Main">
            {nav.map(([Icon, name]) => {
              const here = !query && (name === "Library" ? libraryPages.includes(page) || page in lists || page in smart || page in ytLists : page === name);
              return (
                <button key={name} className={here ? "here" : ""} aria-current={here ? "page" : undefined} onClick={() => go(name)}>
                  <Icon />{name}
                </button>
              );
            })}
          </nav>
          <label className={"search" + (query ? " open" : "")} title="Search (Ctrl+K)">
            {loading === SEARCHING && query.trim()
              ? <span className="search-spinner" role="status" aria-label="Searching songs" />
              : <Search />}
            <input
              ref={search}
              placeholder="Search songs, artists, albums"
              value={query}
              onChange={(e) => updateSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && query.trim()) {
                  setQueueTab(""); showLyrics(false); A(false); XF(false); M("");
                  catalog(mode, query);
                }
              }}
            />
            {query ? (
              <B icon={X} label="Clear search" click={() => updateSearch("")} />
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </label>
          {/* ARIA for Windows before 1.1.4 can't listen. */}
          {desktop?.listen && <DesktopMic remote={desktop} config={voiceConfig} search={showResults} duck={duck} command={voice} notify={E}
            titles={all.map((track) => track.title).filter(Boolean).slice(0, 200)}/>}
          {!desktop && <VoiceAssistant
            config={voiceConfig}
            change={changeVoice}
            search={showResults}
            titles={all.map((track) => track.title).filter(Boolean).slice(0, 200)}
            duck={duck}
            command={voice}
            notify={E}
          />}
          <button className="settings" title="Settings" aria-label="Settings" onClick={() => M("Settings")}>
            <Settings2 />
          </button>
        </header>
        <div className={"video-dock"+(videoOpen?"":playerCard?" video-mini":" video-offscreen")} aria-hidden={!videoOpen && !playerCard}>
          <div className="video-surface" ref={videoHost}/>
          <div className="video-label">
            <div><strong>{t.title}</strong><small>{t.artist}</small></div>
            {videoOpen && heart(id)}
            <B icon={X} label="Stop and close video" click={closeVideo}/>
          </div>
          {videoError && <div className="video-notice" role="status">{videoError}
            <button onClick={()=>showResults(t.title+" "+t.artist)}>Find versions</button>
            <button onClick={()=>play(t.id,manual,t,true)}>Retry</button></div>}
        </div>
        <main key={page + analog + full + Boolean(lyricsOn) + Boolean(queueTab)}>
          {queueTab && !full ? (
            <div className="listening">
              {!videoOpen && <div className="record-view">
                <LookSwitch look={gallery} setLook={view} walkman={walkman}/>
                <button className={"record-art"+(gallery==="Flags"?" record-flag":"")}
                  title="Expand cover" aria-label="Expand cover" onClick={expandArtwork}>
                  {gallery==="Flags" ? <Flag key={t.id} track={t} src={visibleArt} large/> :
                    <img alt={t.title} src={visibleArt} onError={e=>retryArtwork(e.currentTarget,t)}/>}
                  <Maximize2/>
                </button>
                <div className="record-meta">
                  <div><strong>{t.title}</strong><small>{t.artist}{t.variant && " · "+t.variant}</small></div>
                  {t.id ? heart(id) : null}
                  {t.id ? <B icon={Guitar} label="Show guitar chords" click={()=>showFor(t,"guitar")}/> : null}
                  {t.id ? <B icon={Ellipsis} label="Song options" click={()=>M(t)}/> : null}
                </div>
              </div>}
              <section className="listen-pane">
                <div className="listen-nav">
                  {["Up next","Lyrics","Related"].map(tab=>
                    <button key={tab} aria-pressed={queueTab===tab} onClick={()=>setQueueTab(tab)}>{tab}</button>)}
                  <B icon={X} label="Close" click={()=>setQueueTab("")}/>
                </div>
                {queueTab==="Lyrics" ? lyricPane :
                  <div className="queue-body" key={queueTab}>
                  {queueTab==="Related" ? <>
                    <h3>More like {t.title}</h3>
                    {related.length ? rows(related,false,true) : <p>No related tracks available yet.</p>}
                  </> : <>
                    <div className="queue-label">
                      <div><small>{mixBar ? "Coming up · "+countOf(upcoming.length) : "Coming up"}</small><h3>{mixBar ? mixTitle : upcoming.length+(upcoming.length===1?" track":" tracks")}</h3></div>
                      {(t.id || upcoming.length>0) ? <button className="save-queue" onClick={()=>M("Save queue")}><Plus/>Save queue</button>:null}
                      {t.id ? <button className="save-queue" title="Continue on another device" onClick={()=>M({sheet:"handoff",title:"Continue on another device",link:queueLink(site,t,player.currentTime,queue.map(find))})}><Send/>Send</button>:null}
                    </div>
                    {mixBar}
                    <button className="auto-switch" aria-pressed={auto} onClick={()=>{
                        
                        setAuto(!auto);
                      }}>
                      <span>Autoplay<small>Continue with similar songs</small></span><i/>
                    </button>
                    {t.audioId && <button className="lookup" onClick={()=>{modeSet("audio");showResults((t.catalogTitle||t.title)+" "+performer(t))}}>Find other versions <ChevronRight/></button>}
                    {!upcoming.length && <p>{auto && t.id ? radioStatus || "No similar streams available. Add songs from the track menu." : "Add songs from the track menu to build your queue."}</p>}
                    <QueueList songs={upcoming.map(find)} renderSong={queueSong}
                      onMove={moveInQueue} onRemove={removeFromQueue} onRestore={restoreToQueue}/>
                    <button className="station-action" onClick={()=>startRadio(t)}><Radio/>Start radio</button>
                  </>}
                  </div>}
              </section>
            </div>
          ) : lyricsOn && !full && !analog ? (
            lyricPane
          ) : stereo ? (
            <>
            <div className="walkman-bar">
              <button aria-label="Signature" onClick={()=>A(false)}><X/>Close Walkman</button>
              {canFloat && !phone && <button aria-pressed={!!mini} onClick={floatWalkman}><PictureInPicture2/>{mini ? "Close mini Walkman" : "Keep on desktop"}</button>}
            </div>
            {walkmanDeck(expandArtwork)}
            </>
          ) : full && phone ? (
            <PhoneSong song={t} art={visibleArt} retry={retryArtwork} look={songLook} setLook={setSongLook} close={leaveArtwork} options={()=>M(t)}
              heart={t.id ? heart(id) : null} progress={progress} controls={controls} playing={playing}
              lyrics={()=>{leaveArtwork();showFor(t,true)}} chords={()=>{leaveArtwork();showFor(t,"guitar")}} walkman={()=>{leaveArtwork();walkman()}}
              title={mixTitle} choices={mixBar} save={()=>M("Save queue")}>
              {!upcoming.length && <p>{auto && t.id ? radioStatus || "No similar songs found. Add songs from the song menu." : "Add songs from the song menu, or turn on Autoplay."}</p>}
              <QueueList songs={upcoming.map(find)} renderSong={queueSong} onMove={moveInQueue} onRemove={removeFromQueue} onRestore={restoreToQueue}/>
              <button className="auto-switch" aria-pressed={auto} onClick={()=>setAuto(!auto)}>
                <span>Autoplay<small>Continue with similar songs</small></span><i/>
              </button>
            </PhoneSong>
          ) : full ? (
            <div className="art-stage">
              <div className="full-top">
                <LookSwitch look={gallery} setLook={view}/>
                <B icon={Minimize2} label="Close full screen" click={leaveArtwork}/>
              </div>
              <button
                aria-label="Exit fullscreen"
                className={
                  gallery === "Flags" ? "artwork fabric-button" : "artwork"
                }
                onClick={leaveArtwork}
              >
                {gallery === "Flags" ? (
                  <Flag key={t.id} track={t} src={visibleArt} large />
                ) : (
                  <img
                    key={t.id}
                    src={visibleArt
                      .replace(/=w\d+-h\d+/, "=w1200-h1200")
                      .replace("/hqdefault.jpg", "/maxresdefault.jpg")}
                    alt={t.title}
                    onError={(e) => {
                      if (e.currentTarget.getAttribute("src") !== visibleArt)
                        e.currentTarget.src = visibleArt;
                    }}
                  />
                )}{" "}
              </button>
              <div className="full-player">
                <div className="full-song">
                  <div><strong>{t.title}</strong><small>{t.artist}</small></div>
                  {t.id ? heart(id) : null}
                </div>
                {progress}
                {controls}
              </div>
            </div>
          ) : home && !coverHome ? (
            <Home more={M} forYou={forYou.slice(0,20).map(x=>x.a)} why={song=>reasons(song)[0]} songs={[...new Set([...forYou.slice(0,8).map(x=>x.a),...featured.map(a=>a.song)])]} personal={personal} shelves={myShelves} status={shelfState}
              recent={[...new Set(past)].filter(i=>i!==id).map(find).filter(a=>a?.id)}
              liked={likes.length} following={following} trendingArtists={chartArtists}
              current={id} playing={playing} look={gallery} setLook={view} walkman={walkman} heart={heart}
              play={(song,rest)=>song.id===id ? toggle() : play(song.id,song.audioId ? [] : rest?.map(a=>a.id),song)}
              playAll={tracks=>play(tracks[0].id,tracks.slice(1).map(a=>a.id),tracks[0])}
              show={showFor} gallery={()=>setCoverHome(true)} onArt={setHomeArt}
              list={homeList} setList={setHomeList} rows={rows} go={go} artist={showResults}
              station={()=>{const q=radio();if(q.length)play(q[0],q.slice(1),undefined,true);else E("Play a song to start your personal station.")}} />
          ) : home ? (
            <>
              <div className="gallery">
                <div className="tabs">
                  <button onClick={()=>setCoverHome(false)}>Home</button>
                  {["Cards", "Flags"].map((g) => (
                    <button
                      key={g}
                      className={gallery === g ? "selected" : ""}
                      onClick={() => view(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <div className="fan">
                  <CoverDeck
                    key={String(id) + gallery}
                    ref={flow}
                    items={featured}
                    index={Math.min(center, featured.length - 1)}
                    onIndexChange={focusCover}
                    loop
                    showHint={false}
                    showTitle={false}
                    reflectionOpacity={gallery === "Flags" ? 0 : 0.28}
                    cardAspect={gallery === "Flags" ? 0.8 : 1}
                    renderImage={(item, { style }) =>
                      gallery === "Cards" ? (
                        <img
                          style={{ ...style, objectFit: "cover" }}
                          src={item.imageSrc}
                          onError={e=>retryArtwork(e.currentTarget,item.song)}
                          alt={item.title}
                        />
                      ) : (
                        <Flag
                          key={item.id}
                          track={item.song}
                          src={item.imageSrc}
                          active={featured[center]?.id === item.id}
                          large
                        />
                      )
                    }
                    onItemClick={(a) =>
                      a.song.id === id
                        ? toggle()
                        : play(
                            a.song.id,
                            featured
                              .slice(featured.indexOf(a) + 1)
                              .map((x) => x.song.id),
                            a.song,
                          )
                    }
                  />
                </div>
                <p className="radio-note">
                  {t.id
                    ? center === 0
                      ? "Now playing · " + t.title + " — " + t.artist
                      : (station.includes(featured[center]?.song.id)
                          ? "Radio · "
                          : queue.includes(featured[center]?.song.id)
                            ? "Up next · "
                            : "Trending · ") +
                        featured[center]?.title +
                        " — " +
                        featured[center]?.subtitle
                    : "Trending now"}
                </p>
                <div className="galleryNav">
                  <B
                    icon={ChevronLeft}
                    label="Previous cover"
                    click={() => flow.current.prev()}
                  />
                  <button onClick={() => flow.current.goTo?.(0)}>
                    {center + 1} / {featured.length}
                  </button>
                  <B
                    icon={ChevronRight}
                    label="Next cover"
                    click={() => flow.current.next()}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {!(query && col) && <h1>{query ? "Search" : page}</h1>}
              {query && !col && <div className="result-filters">
                {["All","Songs","Artists","Albums","Playlists","Library"].map(name=>
                  <button key={name} aria-pressed={category===name} onClick={()=>setCategory(name)}>{name}</button>)}
              </div>}
              {((!query && page === "Albums" && !albumShown) ||
                (query && !col && showGroup("Songs") && online.length > 0)) && (
                <div className="tabs">
                  <button
                    className={!flags ? "selected" : ""}
                    onClick={() => setFlags(false)}
                  >
                    List
                  </button>
                  <button
                    className={flags ? "selected" : ""}
                    onClick={() => setFlags(true)}
                  >
                    Album Flags
                  </button>
                </div>
              )}
              {!query && page === "Library" ? (
                <Library counts={{liked:likes.length,recent:recent.length,local:local.length,albums:albumsOf(mine).length}} lists={lists} smart={smartIds}
                  coverOf={i=>find(i)?.cover} go={go} create={()=>M("New playlist")} youtube={ytLists} install={install}/>
              ) : !query && page === "Trending" ? (
                <>
                  <p className="lede">
                    YouTube Music's home shelves and charts. Songs play in the YouTube player and autoplay continues with YouTube Music's own up next.
                  </p>
                  {shelfState && <p>{shelfState}</p>}
                  {shelves.map(shelf)}
                </>
              ) : (
                <>
                  {!query && page === "Local Files" && <>
                    <div className="tool-row">
                      <button className="primary" onClick={() => input.current.click()}><Import />Import music</button>
                      {local.length > 1 && <button className="pill" onClick={() => M({sheet:"duplicates",title:"Duplicate songs"})}><Copy />Find duplicates</button>}
                    </div>
                    {canWatch && <Folders {...folders} hiddenCount={folders.songs.filter(a=>gone.includes(a.id)).length} showHidden={()=>setGone([])}
                      add={async()=>{const f=await folders.add();if(f)E(f.count ? countOf(f.count)+" in "+f.name : "No songs found in "+f.name)}}/>}
                  </>}
                  {!query && page === "Radio" && (
                    <>
                      <p>Your radio follows what you play, finish, skip and like. It keeps learning by itself.</p>
                    </>
                  )}
                  {!query && page!=="Albums" && (ids.length > 0 || page in lists || page in smart) && <div className="tool-row">
                    {ids.length > 0 && <button
                      className="primary"
                      onClick={() => {
                        let q = page === "Radio" ? radio() : ids;
                        play(q[0], q.slice(1), undefined, true);
                      }}
                    >
                      <Play />
                      Play {page === "Radio" ? "station" : "all"}
                    </button>}
                    {(page in smart || page in lists) && <>
                      {ids.length > 0 && <button className="pill" onClick={()=>M({sheet:"share",title:"Share playlist",name:page,link:listLink(site,page,ids.map(find))})}><Share2/>Share</button>}
                      <button className="pill danger" onClick={()=>deleteList(page)}><Trash2/>Delete playlist</button>
                    </>}
                  </div>}
                  {tools && listSize > 1 && <SongTools text={listText} setText={setListText} sort={sorts[page]||""} setSort={by=>setSorts({...sorts,[page]:by})}
                    picking={picked} setPicking={on=>setPicked(on ? new Set() : null)} shown={ids.length} total={listSize}/>}
                  {tools && picked && <PickBar count={picked.size} total={ids.length} all={()=>setPicked(new Set(ids))} none={()=>setPicked(new Set())} lists={Object.keys(lists)}
                    queue={()=>{remember([...picked].map(find));Q([...new Set([...manual,...picked])]);E("Added "+countOf(picked.size)+" to the queue");setPicked(new Set())}}
                    like={()=>{remember([...picked].map(find));F([...new Set([...picked,...likes])]);E("Added "+countOf(picked.size)+" to Liked Songs");setPicked(new Set())}}
                    addTo={addPicked} edit={[...picked].every(i=>find(i)?.file) && (()=>editSongs([...picked].map(find)))}
                    remove={page in smart || page in ytLists ? null : removePicked} removeLabel={page==="Local Files" ? "Remove from ARIA" : page==="Liked Songs" ? "Unlike" : "Remove"}/>}
                  {page==="Albums" && !query && !flags && albums.length>1 && !albumShown && <SongTools what="albums" text={listText} setText={setListText} sort={sorts.Albums||""} setSort={by=>setSorts({...sorts,Albums:by})}
                    sorts={[["","Name"],["artist","Artist"],["songs","Most songs"]]} shown={albumsShown.length} total={albums.length}/>}
                  {page==="Albums" && !query && !flags && !albums.length &&
                    <p className="empty-library">Like songs, add them to playlists or import files, and their albums appear here.</p>}
                  {page === "Albums" && !query && flags ? (
                    <Flags
                      tracks={[
                        ...new Set([
                          id,
                          ...likes,
                          ...past,
                          ...local.map((a) => a.id),
                        ]),
                      ]
                        .map(find)
                        .filter(Boolean)}
                      play={playAlbum}
                    />
                  ) : page === "Albums" && !query ? (
                    albumShown ? <AlbumPage album={albumShown} back={()=>openAlbum(null)} play={playList} find={()=>showResults(albumShown.name+" "+(albumShown.artist==="Various artists"?"":albumShown.artist))}>
                      {rows(albumShown.songs.map(a=>a.id))}
                    </AlbumPage>
                    : <Albums albums={albumsShown} open={a=>{openAlbum(a.id);document.querySelector("main").scrollTop=0}} play={playList}/>
                  ) : (
                    query && (col || category!=="All") ? null : tools ? rows(ids, false, false, picked, allRows ? Infinity : 200) : rows(ids)
                  )}
                  {tools && ids.length > 200 && !allRows && <button className="pill" onClick={()=>showAllRows(true)}>Show all {ids.length} songs</button>}
                  {tools && listText && !ids.length && <p className="empty-library">Nothing here matches “{listText}”.</p>}
                  {!query && !ids.length && !listText && page!=="Albums" && (
                    <p className="empty-library">{({
                      "Local Files":"Import songs from this device to play them here.",
                      "Recently Played":"Play a song to start your listening history.",
                      "Liked Songs":"Select the heart on a song to save it here.",
                      "Radio":"Play a song to start your personal station."
                    })[page] || (page in smart ? (moodsIn(smart[page]).some(m=>!moodSongs[m]) ? "Getting songs from YouTube Music…" : "No songs fit these rules yet. Songs appear here as soon as they do.") : "Add songs from the track menu to build this playlist.")}</p>
                  )}
                  {query && !col && (category==="YouTube Music" || (category==="All" && !!found?.youtube?.length)) &&
                    <section className="video-results">
                      <div className="between"><h2>YouTube Music</h2>
                        {category==="All" && <button className="ghost" onClick={()=>setCategory("YouTube Music")}>See all <ChevronRight/></button>}
                      </div>
                      <small>Plays in a visible YouTube player inside ARIA. Some recordings may block playback.</small>
                      {rows((found?.youtube||[]).slice(0,category==="All"?3:30).map(a=>a.id),true)}
                      {!loading && found && !found.youtube?.length && <p>No YouTube Music results available.</p>}
                    </section>}
                  {query && !col && showGroup("Songs") && !found?.youtube?.length && !!found?.recordings?.length &&
                    <details className="catalog-info" open={!online.some(a=>a.catalogArtist) && !ids.length}>
                      <summary>{found.recordings[0].source || "Apple Music"} catalog · {online.some(a=>a.catalogArtist)?"Recording details":"No confirmed stream match"}</summary>
                      <p>Catalog only · Playback requires a separate stream or local file. Audius uploads may differ from the original.</p>
                      {found.recordings.slice(0,4).map((r,i)=><div key={i}>
                        <span><strong>{r.title}</strong> · {r.artist}</span>
                        <small>{fmt(r.duration)}</small>
                      </div>)}
                      <button className="ghost" onClick={()=>input.current.click()}>Import audio</button>
                    </details>}
                  {query &&
                    (col ? (
                      <div className="collection">
                        <button
                          className="ghost"
                          onClick={() => {
                            serial.current++;
                            setCol(null);
                          }}
                        >
                          <ChevronLeft />
                          Back to results
                        </button>
                        <div className="hero">
                          <CatalogArt key={col.id} item={col} />
                          <div>
                            <small className="eyebrow">{col.type || col.kind}</small>
                            <h2>{col.title || col.name}</h2>
                            <p>
                              {[col.artist, col.year, col.tracks && col.tracks.length + " songs"]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            <div className="actions">
                              {col.tracks?.length > 0 && <>
                                <button className="primary" onClick={() => playList(col.tracks)}>
                                  <Play />
                                  Play
                                </button>
                                <button className="ghost" onClick={() => playList(col.tracks, true)}>
                                  <Shuffle />
                                  Shuffle
                                </button>
                              </>}
                            {col.kind === "artist" && col.id && (
                              <button className="ghost follow" aria-pressed={following.some(a=>a.id===col.id)}
                                onClick={()=>follow(items=>items.some(a=>a.id===col.id)
                                  ? items.filter(a=>a.id!==col.id)
                                  : [{id:col.id,artist:col.name||col.title,cover:col.photo||col.cover},...items])}>
                                {following.some(a=>a.id===col.id)?"Following":"Follow artist"}
                              </button>
                            )}
                            </div>
                          </div>
                        </div>
                        {col.tracks?.length > 0 && <h3 className="song-heading">Songs</h3>}
                        {!col.tracks && <p>Loading…</p>}
                        {col.failed && <p>Couldn't load this. Try again.</p>}
                        {col.tracks && rows(col.tracks.map((x) => x.id))}
                      </div>
                    ) : (
                      <>
                        {category==="Library" ? (libraryHits.length ? rows(libraryHits) : <p>No matching songs in your library.</p>) : <p>{loading}</p>}
                        {found && !loading && category!=="All" && category!=="Library" && category!=="YouTube Music" &&
                          !(category==="Songs"?online:found[category.toLowerCase()])?.length &&
                          found.top?.kind!==category.toLowerCase().slice(0,-1) && <p>No matching {category.toLowerCase()}.</p>}
                        {found?.top && showGroup(found.top.kind.charAt(0).toUpperCase()+found.top.kind.slice(1)+"s") && (
                          <div className="topres">
                            <h2>Top result</h2>
                            <div className={artistTracks.length?"spotlight":""}>
                            <button className="topcard" onClick={() => openItem(found.top)}>
                              <CatalogArt key={found.top.id} item={found.top} />
                              <div>
                                <strong>{found.top.title || found.top.name}</strong>
                                <small>
                                  {[
                                    { song: "Song", album: found.top.type || "Album", artist: "Artist", playlist: "Playlist" }[
                                      found.top.kind
                                    ],
                                    found.top.catalogArtist||found.top.artist,
                                    found.top.variant,
                                    found.top.year,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </small>
                                <span className="primary">
                                  <Play />
                                  {found.top.kind === "song" ? "Play" : "Open"}
                                </span>
                              </div>
                            </button>
                            {artistTracks.length>0 && <div className="artist-picks">
                              <div><button onClick={()=>playList(artistTracks,true)}><Shuffle/>Shuffle</button>
                              <button onClick={()=>{
                                const seed=artistTracks[0];
                                setAuto(true);
                                play(seed.id,seed.id===id ? station : artistTracks.slice(1,4).map(a=>a.id),seed,true);
                              }}><Radio/>Mix</button></div>
                              {artistTracks.slice(0,3).map(song=><button key={song.id} onClick={()=>play(song.id,[],song,true)}>
                                <img src={song.cover} alt="" onError={e=>retryArtwork(e.currentTarget,song)}/>
                                <span>{song.title}</span><small>{fmt(song.duration)}</small>
                              </button>)}
                            </div>}
                            </div>
                          </div>
                        )}
                        {category==="All" && again.length>0 && !flags && <><h2>Listen again</h2>{rows(again)}</>}
                        {showGroup("Songs") && online.length > 0 && (
                          <div className="between">
                            <h2>Songs</h2>
                            {online.length > 6 && (
                              <button className="ghost" onClick={() => setAllSongs(!allSongs)}>
                                {allSongs ? "Show less" : "Show all"}
                              </button>
                            )}
                          </div>
                        )}
                        {!showGroup("Songs") ? null : flags ? (
                          <Flags tracks={online.filter((a) => a.audioId)} play={playAlbum} />
                        ) : (
                          rows(
                            online
                              .filter((a) => a.audioId)
                              .slice(0, allSongs ? 30 : 6)
                              .map((a) => a.id),
                            true,
                          )
                        )}
                        {showGroup("Albums") && rail("Albums", found?.albums)}
                        {showGroup("Artists") && rail("Artists", found?.artists, true)}
                        {showGroup("Playlists") && rail("Playlists", found?.playlists)}
                      </>
                    ))}
                </>
              )}
            </>
          )}
        </main>
      </section>
      {!full && <footer className={(stereo?"stereo-footer":"") + (phone?" on-phone":"")}
        onClick={e=>{if(phone && !stereo && !e.target.closest("button, input"))openSong()}}>
        <div className="now">
          <button className="track" title={phone ? "Open full screen" : "Show song and up next"} onClick={openSong}>
            <img src={visibleArt} onError={(e) => retryArtwork(e.currentTarget, t)} />
            <span>
              {t.title}
              <small title={[t.artist, t.album].filter(Boolean).join(" · ")}>
                {t.artist}{t.album && " · " + t.album}
              </small>
            </span>
          </button>
          {heart(id)}
        </div>
        {!stereo && <div className="transport">{controls}{progress}</div>}
        <div className="tools">
          <button className="quality" onClick={() => M("Signal path")}>
            <code>{t.quality}</code>
          </button>
          <B
            icon={MicVocal}
            label={!queueTab && lyricsOn === true ? "Hide lyrics" : "Lyrics"}
            on={!queueTab && lyricsOn === true}
            click={() => {
              A(false);
              XF(false);
              setQueueTab(""); showLyrics(queueTab ? true : lyricsOn !== true);
            }}
          />
          <B
            icon={Guitar}
            label={!queueTab && lyricsOn === "guitar" ? "Hide guitar chords" : "Guitar chords"}
            on={!queueTab && lyricsOn === "guitar"}
            click={() => {
              A(false);
              XF(false);
              setQueueTab(""); showLyrics(!queueTab && lyricsOn === "guitar" ? false : "guitar");
            }}
          />
          <B icon={ListMusic} label="Up next" on={!!queueTab} click={() => setQueueTab(queueTab?"":"Up next")} />
          <B
            cls="vol"
            icon={vol ? Volume2 : VolumeX}
            label="Mute"
            click={() => V(vol ? 0 : 0.7)}
          />
          {slider(vol, 1, V, "Volume")}
          {canFloat && !phone && <B icon={PictureInPicture2} label={mini ? "Close mini Walkman" : "Mini Walkman"} on={!!mini} click={floatWalkman}/>}
          <B
            icon={Maximize2}
            label="Expand"
            click={expandArtwork}
          />
        </div>
      </footer>}
      {mini && <MiniWalkman mini={mini} closed={()=>setMini(null)} toggle={toggle} skip={n=>seek(player.currentTime+n)}>
        {walkmanDeck(()=>{if(desktop)desktop.open();else{window.focus();mini.close()}})}
      </MiniWalkman>}
      {modal && (
        <div className="shade" onClick={() => M("")}>
          <div className="panel" key={modal.title || modal} data-page={typeof modal==="string"?modal:modal.sheet?"Tool":"Track"} role="dialog" aria-modal="true" aria-label={modal.title || modal} onClick={(e) => e.stopPropagation()}>
            {(typeof modal === "string" || modal.sheet) && <div className="between">
              <h2>{modal.title || modal}</h2>
              <B icon={X} label="Close" click={() => M("")} />
            </div>}
            {modal.sheet && modal.sheet !== "name" ? sheet(modal) : modal === "New playlist" || modal === "Save queue" || modal.sheet === "name" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  let name = e.target.elements.name.value.trim();
                  if (!name || taken(name)) return E("Choose another name");
                  const saving = modal==="Save queue";
                  const tracks = saving ? [id,...queue].filter(i=>i && find(i)) : modal.songs || [];
                  if (modal.songs) { E("Added "+countOf(tracks.length)+" to "+name); setPicked(prev=>prev && new Set()); }
                  if (saving) {
                    remember(tracks.map(find));
                    E("Saved "+tracks.length+" tracks to "+name);
                  }
                  P({ ...lists, [name]: tracks });
                  M("");
                  if (!saving && !modal.songs) go(name);
                }}
              >
                <input
                  autoFocus
                  required
                  name="name"
                  placeholder="Playlist name"
                />
                {modal==="Save queue" && <p>Includes the current song and upcoming tracks in order.</p>}
                <button className="primary">Create</button>
              </form>
            ) : modal === "Signal path" ? (
              <>
                <p>
                  {t.file
                    ? "Imported file"
                    : t.audioId
                      ? "Online stream"
                      : "Local"}{" "}
                  → {t.quality}
                </p>
                <p>
                  {t.embedded ? "YouTube embedded player → System output" : "Browser decoder → " +
                      (eq.some(Boolean) ? "Equalizer" : "Flat EQ") +
                      " → System output"}
                </p>
                <p>
                  {t.embedded ? "Local EQ is unavailable for video playback." : deck.ctx
                    ? "Audio context · " + deck.ctx.sampleRate + " Hz"
                    : "Start playback to inspect sample rate"}
                </p>
              </>
            ) : modal === "Settings" ? (
              <div className="sheet-scroll preferences">
                {onWindows() && <WindowsInstall browser={browserInstall && (()=>{M("");browserInstall()})}/>}
                <Background {...wallpaper}/>
                {!desktop && <VoiceSettings config={voiceConfig} change={changeVoice} />}
                <h3>Library &amp; playback</h3>
                <YouTubeAccount {...youtube} signOut={()=>{setUnliked([]);youtube.signOut()}}/>
                <section className="aria-settings">
                  <label className="aria-toggle">
                    <strong>Hide the YouTube player</strong>
                    <input type="checkbox" role="switch" checked={hidePlayer} onChange={e=>setHidePlayer(e.target.checked)}/>
                  </label>
                  <p>On this device only. It still appears when a song needs a tap to start.</p>
                </section>
                <PlaybackSettings prefs={soundPrefs} set={setSoundPrefs} notify={E}/>
                <div className="pref-links">
                {!onWindows() && install && <button onClick={install}>
                  <Import />
                  Install ARIA <ChevronRight/>
                </button>}
                {desktopUpdate && <UpdateRow state={desktopUpdate}/>}
                <button onClick={() => input.current.click()}>
                  <Folder />
                  Import audio files <ChevronRight/>
                </button>
                <button onClick={() => M({sheet:"backup",title:"Back up or restore"})}>
                  <DatabaseBackup />
                  Back up or restore your library <ChevronRight/>
                </button>
                <button onClick={resetTaste}>
                  <RotateCcw />
                  Reset recommendations <ChevronRight/>
                </button>
                <button onClick={() => M("Signal path")}>
                  <AudioLines />
                  Signal path <ChevronRight/>
                </button>
                </div>
                <h3 className="pref-title">Accessibility</h3>
                <AccessSettings prefs={access} set={setAccess}/>
                <div className="pref-links"><button onClick={() => M({sheet:"keys",title:"Keyboard shortcuts"})}><Keyboard />Keyboard shortcuts <ChevronRight/></button></div>
                <details className="pref-detail">
                <summary>Local audio equalizer</summary>
                {eq.map((g, i) => (
                  <div className="between" key={i}>
                    {[32, 64, 125, 250, 500, "1k", "2k", "4k", "8k", "16k"][i]}
                    {slider(
                      g + 12,
                      24,
                      (n) => {
                        EQ(eq.map((v, j) => (i === j ? n - 12 : v)));
                      },
                      "EQ " + i,
                      1,
                    )}
                    {g} dB
                  </div>
                ))}
                <button
                  onClick={() => {
                    EQ(eq.map(() => 0));
                  }}
                >
                  Reset EQ
                </button>
                </details>
                <details className="pref-detail">
                <summary>Sleep timer</summary>
                <button
                  onClick={() => {
                    clearTimeout(sleep);
                    sleep = setTimeout(() => {
                      player.pause();
                    }, 1800000);
                    E("Sleep timer set for 30 minutes");
                  }}
                >
                  Sleep in 30 minutes
                </button>
                <button
                  onClick={() => {
                    clearTimeout(sleep);
                    E("Timer cleared");
                  }}
                >
                  Cancel timer
                </button>
                </details>
                {network.length > 0 && (
                  <div className="netbox">
                    <h3>
                      <Smartphone /> Use on your phone
                    </h3>
                    <p>Connect your phone to the same Wi-Fi and open:</p>
                    {network.map((u) => (
                      <code key={u}>{u}</code>
                    ))}
                    <small>
                      Your phone keeps its own likes and playlists. “Hey ARIA” voice works on this PC only;
                      phone browsers allow the microphone only on secure (https) sites.
                    </small>
                  </div>
                )}
              </div>
            ) : (
              <SongMenu song={find(modal.id)||modal} close={()=>M("")} liked={likes.includes(modal.id)} lists={lists} coverOf={i=>find(i)?.cover} reasons={reasons(modal)}
                like={()=>{remember([modal]);F(prev=>prev.includes(modal.id) ? prev.filter(i=>i!==modal.id) : [modal.id,...prev])}}
                playNext={()=>{remember([modal]);Q([modal.id,...manual.filter(i=>i!==modal.id)]);M("");E(modal.title+" plays next")}}
                addToQueue={()=>{remember([modal]);Q([...manual.filter(i=>i!==modal.id),modal.id]);M("");E("Added "+modal.title+" to the queue")}}
                startRadio={()=>startRadio(modal)}
                showArtist={()=>showResults(performer(modal))} edit={modal.file && (()=>editSongs([modal]))}
                toggleIn={name=>{remember([modal]);P(prev=>({...prev,[name]:prev[name].includes(modal.id) ? prev[name].filter(i=>i!==modal.id) : [...prev[name],modal.id]}))}}
                newList={()=>{remember([modal]);M({sheet:"name",title:"New playlist",songs:[modal.id]})}}
                hideSong={()=>exclude(modal.id,modal.title)} hideArtist={()=>exclude(artistKey(modal),performer(modal))}/>
            )}
          </div>
        </div>
      )}
      {newVersion && <div className="update-pill" role="status">A new version of ARIA is ready
        <button onClick={()=>location.reload()}>Update</button></div>}
      {desktopUpdate && !newVersion && <UpdatePill state={desktopUpdate}/>}
      {undo && !error ? <UndoToast undo={undo} done={()=>setUndo(null)}/> : error && <div className="toast" role="status">{error}</div>}
    </div>
    </MotionConfig>
  );
}
import { boot } from "./address";
boot(() => createRoot(document.getElementById("root")).render(<App />));
