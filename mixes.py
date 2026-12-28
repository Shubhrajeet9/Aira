"""The choices above a song's radio, such as Popular, Discover, Deep cuts and
Romance. They are YouTube Music's own, and differ from song to song."""
import re

from fastapi import APIRouter, HTTPException
from ytmusicapi.parsers.watch import parse_watch_playlist

from ytcatalog import VIDEO, api, cached, guarded, songs, up_next

router = APIRouter(prefix="/api")


def every(node, key):
    """All values stored under `key`, however deep."""
    if isinstance(node, dict):
        for name, value in node.items():
            if name == key:
                yield value
            else:
                yield from every(value, key)
    elif isinstance(node, list):
        for value in node:
            yield from every(value, key)


def ask(video, list_id, params):
    answer = api()._send_request("next", {
        "enablePersistentPlaylistPanel": True, "isAudioOnly": True, "tunerSettingValue": "AUTOMIX_SETTING_NORMAL",
        "videoId": video, "playlistId": list_id, "params": params,
    })
    panel = next(every(answer, "playlistPanelRenderer"), {})
    tracks = [dict(s, related=True, radioMatch=True)
              for s in songs(parse_watch_playlist(panel.get("contents") or [])) if s["video"] != video]
    return tracks, answer


def station(video):
    """The song's radio, and what it can be narrowed to: {name: (list, params)}."""
    def run():
        tracks, answer = ask(video, "RDAMVM" + video, "wAEB")
        choices = {}
        for chip in every(answer, "chipCloudChipRenderer"):
            name = "".join(r.get("text", "") for r in (chip.get("text") or {}).get("runs", []))
            to = next(every(chip, "watchEndpoint"), {})
            if name and name != "All" and to.get("playlistId") and to.get("params"):
                choices[name] = (to["playlistId"], to["params"])
        return {"tracks": tracks, "choices": choices} if tracks else None

    return cached("station:" + video, 1800, lambda: guarded(run, None))


@router.get("/youtube/mix/{video}")
def youtube_mix(video: str, name: str = ""):
    if not VIDEO.fullmatch(video):
        raise HTTPException(404)
    found = station(video)
    if not found:
        return {"tracks": up_next(video), "mixes": []}
    tracks = found["tracks"]
    if name in found["choices"]:
        key = "mix:" + video + ":" + re.sub(r"\W+", "-", name)
        tracks = cached(key, 1800, lambda: guarded(lambda: ask(video, *found["choices"][name])[0], []))
    return {"tracks": tracks, "mixes": list(found["choices"])}
