"""Songs by mood or genre for smart playlists, and the songs in a shared link."""
from concurrent.futures import ThreadPoolExecutor
from itertools import zip_longest

from fastapi import APIRouter, HTTPException

from ytcatalog import VIDEO, api, cached, guarded, playlist, song

router = APIRouter(prefix="/api")


def categories():
    return cached("moods", 86400, lambda: guarded(lambda: api().get_mood_categories(), {}))


@router.get("/moods")
def moods():
    """YouTube Music's own moods and genres for this country."""
    groups = [dict(title=title, names=[c["title"] for c in found if c.get("title")]) for title, found in categories().items()]
    # "For you" and similar groups need an account; the names must be unique to look them up again.
    return [g for g in groups if g["names"]]


def playlists_in(node):
    """Every playlist on a page, whatever else is listed there."""
    if isinstance(node, list):
        for item in node:
            yield from playlists_in(item)
    elif isinstance(node, dict):
        key = node.get("browseId")
        if isinstance(key, str) and key.startswith("VL"):
            yield key[2:]
        for item in node.values():
            yield from playlists_in(item)


def mood_playlists(params):
    try:
        return [p["playlistId"] for p in api().get_mood_playlists(params) if p.get("playlistId")]
    except Exception:  # noqa: BLE001 - some moods also list songs, which ytmusicapi can't read
        page = api()._send_request("browse", {"browseId": "FEmusic_moods_and_genres_category", "params": params})
        return list(dict.fromkeys(playlists_in(page)))


@router.get("/mood")
def mood(name: str):
    """About 150 songs: a few from each of the mood's first playlists, so no single one takes over."""
    params = next((c["params"] for found in categories().values() for c in found if c.get("title") == name), None)
    if not params:
        raise HTTPException(404)

    def run():
        listed = mood_playlists(params)[:6]
        with ThreadPoolExecutor(6) as pool:
            lists = list(pool.map(lambda key: guarded(lambda: playlist(key), []), listed))
        found = {}
        for turn in zip_longest(*lists):
            for s in turn:
                if s and len(found) < 150:
                    found.setdefault(s["id"], s)
        return list(found.values())

    return cached("mood:" + name, 21600, lambda: guarded(run, []))


def one(video):
    def run():
        listed = api().get_watch_playlist(videoId=video, limit=1).get("tracks") or []
        s = song(listed[0]) if listed else None
        # YouTube Music can answer with the song's other version: keep the one that was shared.
        key = "embed:" + video
        return dict(s, id=key, src=key, audioId=key, video=video) if s else None

    return cached("one:" + video, 86400, lambda: guarded(run, None))


@router.get("/youtube/songs")
def shared_songs(ids: str):
    wanted = list(dict.fromkeys(i for i in ids.split(",") if VIDEO.fullmatch(i)))[:25]
    if not wanted:
        raise HTTPException(404)
    with ThreadPoolExecutor(8) as pool:
        return [s for s in pool.map(one, wanted) if s]
