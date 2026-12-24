"""YouTube Music as ARIA's music catalog.

Search, home, artists, albums, playlists, voice requests ("/smart") and
autoplay all come from YouTube Music through ytmusicapi (no API key, no
sign-in). Every song plays in the official YouTube IFrame player, shown in
ARIA's video dock (engine.js, source "embed:<videoId>"). Nothing is
downloaded or extracted.

Autoplay ("Up next") is YouTube Music's own radio for the playing song
(get_watch_playlist with radio=True, served at /api/youtube/radio/<id>), so
it follows YouTube Music's recommendation algorithm.

These routes are registered before online.py's Audius routes, so they take
precedence. Audius stays for /api/audio, which plays songs saved from it.
Set ARIA_CATALOG=audius to switch the whole catalog back to Audius.
"""
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from difflib import get_close_matches

import requests
from fastapi import APIRouter, HTTPException
from ytmusicapi import YTMusic

router = APIRouter(prefix="/api")
COUNTRY = os.environ.get("ARIA_COUNTRY", "IN")
VIDEO = re.compile(r"[A-Za-z0-9_-]{11}")
BROWSE = re.compile(r"[A-Za-z0-9_-]{6,80}")
_local = threading.local()


class _Session(requests.Session):
    def request(self, *args, **kwargs):
        kwargs.setdefault("timeout", (3, 8))
        return super().request(*args, **kwargs)


def api():
    if not hasattr(_local, "client"):
        _local.client = YTMusic(location=COUNTRY, requests_session=_Session())
    return _local.client


_cache, _cache_lock = {}, threading.Lock()


def cached(key, ttl, fn):
    with _cache_lock:
        hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    value = fn()
    if not value or value == {"tracks": []}:
        return value  # nothing found, or YouTube Music failed: ask again next time
    with _cache_lock:
        _cache[key] = (time.time(), value)
        if len(_cache) > 500:
            for k, _ in sorted(_cache.items(), key=lambda kv: kv[1][0])[:150]:
                _cache.pop(k, None)
    return value


def guarded(fn, fallback):
    """ytmusicapi reads an unofficial format: one failing call shouldn't break a page."""
    try:
        return fn()
    except Exception as error:  # noqa: BLE001 - network or format changes
        print("[ytcatalog]", type(error).__name__, error)
        return fallback


def cover(item, size=544, video=""):
    thumbs = item.get("thumbnails") or item.get("thumbnail") or []
    if isinstance(thumbs, dict):
        thumbs = thumbs.get("thumbnails", [])
    url = thumbs[-1]["url"] if thumbs else ""
    if "googleusercontent" in url or "ggpht" in url:
        base, sep, tail = url.rpartition("=")
        if sep:
            for letter in "whs":
                tail = re.sub(rf"(^|-){letter}\d+", rf"\g<1>{letter}{size}", tail)
            url = base + "=" + tail
    elif not url and video:
        url = f"https://i.ytimg.com/vi/{video}/hqdefault.jpg"
    return url


def seconds(item):
    if item.get("duration_seconds"):
        return item["duration_seconds"]
    total = 0
    for part in str(item.get("duration") or item.get("length") or "").split(":"):
        if not part.strip().isdigit():
            return 0
        total = total * 60 + int(part)
    return total


def song(item, album=None, art=None):
    """A YouTube Music song or video in the shape main.jsx plays."""
    video = item.get("videoId") or ""
    if not VIDEO.fullmatch(video):
        return None
    people = [a for a in item.get("artists") or [] if a.get("name")]
    people = [a for a in people if not re.search(r"\b(views|plays|likes|subscribers)\b", a["name"], re.I)]
    record = item.get("album")
    key = "embed:" + video
    return dict(
        id=key, src=key, audioId=key, video=video, embedded=True,
        title=(item.get("title") or "Unknown title").strip(),
        artist=", ".join(a["name"] for a in people) or "Unknown artist",
        artistId=next((a.get("id") for a in people if a.get("id")), None),
        album=(record.get("name") if isinstance(record, dict) else None) or album or "",
        duration=seconds(item),
        cover=cover(item, video=video) or art or "",
        explicit=bool(item.get("isExplicit")),
        quality="YouTube Music",
    )


def songs(items, album=None, art=None):
    seen, out = set(), []
    for item in items or []:
        s = song(item, album, art)
        if s and s["id"] not in seen:
            seen.add(s["id"])
            out.append(s)
    return out


def clean(q):
    return re.sub(r"\s+", " ", q).strip()[:150]


# ---- search ---------------------------------------------------------------

EXTRA = re.compile(r"\b(reaction|cover|karaoke|status|making|lo-?fi|remix|mashup|dance|slowed|reverb|"
                   r"instrumental|ringtone|lyrics?|lyrical|8d|tutorial|review|trailer|teaser|shorts?)\b", re.I)


def words(text):
    return [w for w in re.split(r"[\s|,.\-–—_&()\[\]\"'“”’:/#!?+]+", text.casefold()) if w]


def label(item):
    return " ".join([item.get("title") or "", *(a.get("name") or "" for a in item.get("artists") or [])])


def matches(q, item):
    """Every word asked for is in the title or artists, give or take a spelling."""
    there = words(label(item))
    return all(get_close_matches(w, there, 1, 0.8) for w in words(q))


def views(item):
    found = re.match(r"([\d.]+)\s*([KMB]?)", str(item.get("views") or ""))
    return float(found[1]) * {"": 1, "K": 1e3, "M": 1e6, "B": 1e9}[found[2]] if found else 0


def same(video, track):
    """The music video of a song that is already listed."""
    there = set(words(label(video)))
    title = set(words(re.sub(r"\(.*|\[.*", "", track.get("title") or "")))
    singers = [set(words(a.get("name") or "")) for a in track.get("artists") or []]
    return bool(title) and title <= there and any(s and s <= there for s in singers)


def with_videos(q, tracks, clips):
    """Some originals (Coke Studio, unreleased and live songs) are on YouTube Music
    only as videos. Put such an original first, and other matches after the songs."""
    clips = [c for c in clips if matches(q, c) and not any(same(c, t) for t in tracks)]
    best = max((c for c in clips if not EXTRA.search(label(c)) or EXTRA.search(q)), key=views, default=None)
    if best and tracks:
        first = tracks[0]
        # A song that fits the words loses its place only to a far better known one.
        need = 10 * (views(first) or float("inf")) if matches(q, first) else max(1e6, views(first))
        if views(best) < need:
            best = None
    return ([best] if best else []) + tracks + [c for c in clips if c is not best][:6]


def find_songs(q, limit=30):
    q = clean(q)
    if not q:
        return []

    def run():
        with ThreadPoolExecutor(2) as pool:
            clips = pool.submit(guarded, lambda: api().search(q, filter="videos", limit=12), [])
            tracks = api().search(q, filter="songs", limit=limit)
            if sum(not t.get("artists") for t in tracks) * 2 > len(tracks):
                tracks = api().search(q, filter="songs", limit=limit)  # now and then the singers are left out
            clips = clips.result()
        return songs(with_videos(q, tracks, clips))

    return cached("songs:" + q.casefold(), 1800, lambda: guarded(run, []))


def artist_card(a):
    return dict(kind="artist", id=a.get("browseId"), name=a.get("artist") or a.get("title") or "",
                photo=cover(a, 300))


def collection_card(a, kind):
    who = a.get("artists") or []
    return dict(kind=kind, id=a.get("browseId") or a.get("playlistId"),
                title=a.get("title") or "",
                artist=", ".join(x["name"] for x in who if x.get("name")) or a.get("author") or "",
                cover=cover(a, 400))


@router.get("/search")
def search(q: str, limit: int = 30):
    return find_songs(q, min(50, max(1, limit)))


@router.get("/artists")
def artists(q: str):
    q = clean(q)
    if not q:
        return []
    found = cached("artists:" + q.casefold(), 1800, lambda: guarded(lambda: api().search(q, filter="artists", limit=10), []))
    return [artist_card(a) for a in found if a.get("browseId")]


def collections(q, kind):
    q = clean(q)
    if not q:
        return []
    found = cached(kind + ":" + q.casefold(), 1800, lambda: guarded(
        lambda: api().search(q, filter="albums" if kind == "album" else "community_playlists", limit=12), []))
    return [collection_card(a, kind) for a in found if a.get("browseId") or a.get("playlistId")]


@router.get("/everything")
def everything(q: str):
    q = clean(re.sub(r"\s+by\s+", " ", q, flags=re.I))
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(find_songs, q), pool.submit(artists, q),
                pool.submit(collections, q, "album"), pool.submit(collections, q, "playlist")]
        tracks, people, albums, lists = (j.result() for j in jobs)
    top = next((a for a in people if a["name"].casefold() == q.casefold()), None)
    if not top and tracks:
        top = dict(tracks[0], kind="song")
    # "recordings" and "youtube" were Audius-era extras: everything is YouTube Music now.
    return dict(top=top, songs=tracks, artists=people, albums=albums, playlists=lists,
                recordings=[], youtube=[])


@router.get("/smart")
def smart(q: str, artist: int = 0):
    """Voice requests: the song, artist, album or playlist to play."""
    q = clean(q)
    plain = re.sub(r"^(songs by|album|playlist|radio) +", "", q, flags=re.I)
    if artist or q.lower().startswith("songs by "):
        who = next((a for a in artists(plain) if a["name"].casefold() == plain.casefold()), None)
        return dict(kind="artist", say="songs by " + who["name"], tracks=artist_songs(who["id"])) if who else {"tracks": []}
    for kind in ("album", "playlist"):
        if q.lower().startswith(kind + " "):
            match = next(iter(collections(plain, kind)), None)
            if not match:
                return {"tracks": []}
            found = album(match["id"])["tracks"] if kind == "album" else playlist(match["id"])
            return dict(kind=kind, say=match["title"], tracks=found)
    result = everything(plain)
    top = result["top"]
    if top and top["kind"] == "artist":
        return dict(kind="artist", say="songs by " + top["name"], tracks=artist_songs(top["id"]))
    tracks = result["songs"]
    return dict(kind="song", say=tracks[0]["title"] if tracks else "", tracks=tracks[:1])


# ---- browsing -------------------------------------------------------------

def browse_id(key):
    if not BROWSE.fullmatch(key):
        raise HTTPException(404)
    return key


@router.get("/artist/{key}")
def artist_songs(key: str):
    key = browse_id(key)

    def run():
        page = api().get_artist(key)
        section = page.get("songs") or {}
        top = songs(section.get("results"))
        # The artist's full song list is a playlist ("VL…"): fetch it for more than the top 5.
        if section.get("browseId"):
            listed = guarded(lambda: api().get_playlist(section["browseId"], limit=100).get("tracks"), [])
            top += [s for s in songs(listed) if s not in top]
        return top

    return cached("artist:" + key, 3600, lambda: guarded(run, []))


@router.get("/album/{key}")
def album(key: str):
    key = browse_id(key)
    if not key.startswith("MPRE"):  # an album's audio playlist id ("OLAK…")
        return {"tracks": playlist(key)}

    def run():
        page = api().get_album(key)
        art = cover(page, 544)
        return {"tracks": songs(page.get("tracks"), page.get("title"), art), "title": page.get("title")}

    return cached("album:" + key, 3600, lambda: guarded(run, {"tracks": []}))


@router.get("/playlist/{key}")
def playlist(key: str):
    key = browse_id(key)
    key = key[2:] if key.startswith("VL") else key
    return cached("playlist:" + key, 1800, lambda: guarded(
        lambda: songs(api().get_playlist(key, limit=200).get("tracks")), []))


@router.get("/home")
def home():
    """YouTube Music's own home shelves and charts for this country (ARIA_COUNTRY).

    Most home shelves and all charts are playlists: each shelf shows the songs
    of its first playlist, fetched in parallel.
    """

    def run():
        shelves = []  # (title, songs or playlist id)
        for shelf in guarded(lambda: api().get_home(limit=10), []):
            contents = shelf.get("contents") or []
            title = (shelf.get("title") or "YouTube Music").replace("\u2019", "'")
            direct = songs(contents)
            if len(direct) >= 4:
                shelves.append((title, direct))
            else:
                first = next((c["playlistId"] for c in contents if c.get("playlistId")), None)
                if first:
                    shelves.append((title, first))
        charts = guarded(lambda: api().get_charts(country=COUNTRY), {})
        for key in ("videos", "languages"):
            for chart in (charts.get(key) or [])[:4]:
                if chart.get("playlistId"):
                    shelves.append((chart.get("title") or "Charts", chart["playlistId"]))
        with ThreadPoolExecutor(8) as pool:
            jobs = [(title, pool.submit(playlist, x) if isinstance(x, str) else None, x) for title, x in shelves]
            out, seen = [], set()
            for title, job, x in jobs:
                found = (job.result() if job else x)[:40]
                if len(found) >= 4 and title not in seen:
                    seen.add(title)
                    out.append({"title": title, "tracks": found})
        return out

    return cached("home", 1800, lambda: guarded(run, []))


# ---- autoplay -------------------------------------------------------------

def up_next(video):
    """YouTube Music's radio for a song: what its own "Up next" would play."""
    if not VIDEO.fullmatch(video):
        raise HTTPException(404)

    def run():
        listed = api().get_watch_playlist(videoId=video, radio=True, limit=40).get("tracks")
        return [dict(s, related=True, radioMatch=True) for s in songs(listed) if s["video"] != video]

    return cached("radio:" + video, 1800, lambda: guarded(run, []))


@router.get("/youtube/radio/{video}")
def youtube_radio(video: str):
    return up_next(video)
