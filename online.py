"""Public, ungated Audius catalog and same-origin range streaming."""
import discovery as d
import re
import time
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from urllib.parse import urlsplit

import requests
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

router = APIRouter(prefix="/api")
BASE = "https://api.audius.co/v1/"
ID = re.compile(r"[a-zA-Z0-9]{3,32}")


def identifier(key):
    if not ID.fullmatch(key):
        raise HTTPException(404)
    return key


@lru_cache(maxsize=140)
def read(path, query, bucket):
    try:
        response = requests.get(BASE + path, params=dict(query), timeout=(3, 5))
        response.raise_for_status()
        return response.json()["data"]
    except (requests.RequestException, ValueError, KeyError):
        raise HTTPException(502, "Music catalog unavailable") from None


def get(path, **params):
    return read(path, tuple(params.items()), int(time.time() // 600))


def image(item, field="artwork"):
    art = item.get(field) or {}
    return art.get("480x480") or art.get("1000x1000") or art.get("150x150") or ""


def artwork_mirrors(item):
    art=item.get("artwork") or {}
    path=urlsplit(image(item)).path
    if not path.startswith("/content/"):
        return []
    return [origin.rstrip("/")+path for origin in (art.get("mirrors") or [])[:4]
            if re.fullmatch(r"https://[a-zA-Z0-9.-]+/?",origin)]


def tracks(items):
    out = {}
    for item in items:
        key = item.get("id", "")
        if not ID.fullmatch(key) or not item.get("is_streamable") or any(
            item.get(k) for k in ("is_stream_gated", "is_delete", "is_unlisted", "is_blocked")
        ):
            continue
        user = item.get("user") or {}
        out[key] = dict(id="au:"+key, audioId=key, title=item["title"].strip(),
                        artist=user.get("name") or user.get("handle") or "Unknown artist",
                        artistId=user.get("id"), genre=item.get("genre") or "", mood=item.get("mood") or "",
                        tags=str(item.get("tags") or "")[:160], isrc=item.get("isrc") or "",
                        region=d.regional(item["title"]+" "+str(item.get("tags") or "")),
                        release=item.get("release_date") or "", duration=item.get("duration") or 0,
                        cover=image(item) or image(user,"profile_picture"), quality="Audius",covers=artwork_mirrors(item),
                        src="/api/audio/"+key)
    return list(out.values())


@router.get("/audio/{key}")
def audio(key: str, request: Request):
    headers = {"Accept-Encoding":"identity"}
    byte_range = request.headers.get("range")
    if byte_range:
        if not re.fullmatch(r"bytes=(?:[0-9]+-[0-9]*|-[0-9]+)", byte_range):
            raise HTTPException(416)
        headers["Range"] = byte_range
    try:
        upstream = requests.get(BASE+"tracks/"+identifier(key)+"/stream", headers=headers,
                                stream=True, timeout=(6, 20))
    except requests.RequestException:
        raise HTTPException(502,"Stream unavailable") from None
    mime = upstream.headers.get("Content-Type","").split(";")[0]
    if upstream.status_code not in (200,206) or not mime.startswith("audio/"):
        upstream.close()
        raise HTTPException(416 if upstream.status_code==416 else 404,"Stream unavailable")
    response_headers = {k:upstream.headers[k] for k in ("Content-Range","Content-Length","Accept-Ranges")
                        if k in upstream.headers}
    def body():
        with upstream:
            yield from upstream.iter_content(65536)
    from starlette.background import BackgroundTask
    return StreamingResponse(body(), status_code=upstream.status_code, media_type=mime,
                             headers=response_headers, background=BackgroundTask(upstream.close))


def raw(q,limit=50):
    return tracks(get("tracks/search",query=q,limit=limit)) if q else []


def optional(job):
    try:
        return job.result()
    except (HTTPException,KeyError,TypeError,ValueError):
        return []


def discover(q):
    q=re.sub(r"\s+by\s+", " ", q.strip(),flags=re.I)[:150]
    with ThreadPoolExecutor(2) as pool:
        first=pool.submit(raw,q)
        refs=d.context(q,d.music(q,int(time.time()//1800)))
        if not refs:
            refs=d.context(q,d.lookup(q))
        songs=optional(first)
        # Title-only retrieval recovers uploads indexed without performer credits.
        titles=[d.base(r["title"]) for r in refs if d.base(r["title"]) in d.norm(q)]
        title=max(titles,key=len,default="")
        if not title and len(q.split())>=3:
            title=" ".join(q.split()[:-2])
        if title and title!=d.norm(q) and len(title)>=3:
            songs+=optional(pool.submit(raw,title))
        if title and not any(a.get("video") for a in d.rank(q,songs,refs)):
            # Exact catalog spelling helps when artist and title were typed out of order.
            canonical=next((r for r in refs if d.base(r["title"])==title),None)
            if canonical:
                phrase=title+" "+canonical["artist"].split(",")[0]
                if d.norm(phrase)!=d.norm(q):
                    songs+=optional(pool.submit(raw,phrase))
        if first.exception() and not songs and not refs:
            raise HTTPException(502,"Music catalog unavailable")
    ranked=d.rank(q,songs,refs)
    return ranked,refs


@router.get("/search")
def search(q: str, limit: int=30):
    return discover(q)[0][:min(50,max(1,limit))] if q.strip() else []


@router.get("/related/{key}")
def related(key: str, artist: str="", region: str="", video: str="", title: str="", seconds: int=0):
    path="tracks/"+identifier(key)+"/related"
    with ThreadPoolExecutor(6) as pool:
        primary=pool.submit(get,path,limit=40)
        extra=[]
        if not video and 0<len(title)<=120 and seconds:
            # Entries saved before catalog matching can reuse a seed only with artist evidence.
            records=d.music(title,int(time.time()//1800))
            seed=dict(id=key,title=title,artist=artist,duration=seconds)
            matches=d.rank(title,[seed],records)
            if matches and matches[0].get("video"):
                video=matches[0]["video"]
                artist=matches[0]["catalogArtist"].split(",")[0]
                region=matches[0]["region"]
        if artist and len(artist)<=60:
            extra.append((artist,pool.submit(raw,artist,24)))
        refs=d.music(video,int(time.time()//1800),True) if re.fullmatch(r"[\w-]{11}",video) else []
        # Resolve a small batch of actual radio recommendations in parallel.
        jobs=[]
        for r in refs:
            title=d.base(r["title"])
            if not title or not r["duration"] or d.version.search(r["title"]):
                continue
            name=r["artist"].split(",")[0]
            jobs.append((r,pool.submit(raw,title+" "+name,25)))
            if len(jobs)==4:
                break
        songs=[]
        for r,job in jobs:
            matches=d.rank(d.base(r["title"]),optional(job),[r])
            best=next((x for x in matches if x.get("video")==r["video"]),None)
            if best:
                songs.append(dict(best,related=True,radioMatch=True,region=best.get("region") or region))
        if refs:
            peer=next((r["artist"].split(",")[0] for r in refs if r["artist"].split(",")[0].lower()!=artist.lower()),None)
            if peer and peer!=artist:
                extra.append((peer,pool.submit(raw,peer,16)))
        for name,job in extra:
            for a in d.rank(name,optional(job),[]):
                songs.append(dict(a,radioArtist=name,region=a.get("region") or d.regional(name) or region))
        songs.extend(dict(a,related=True) for a in tracks(optional(primary)))
        # Carry high-confidence seeds forward so the following track has its own radio.
        if refs:
            identified={x["id"]:x for x in d.rank("",songs,refs) if x.get("video")}
            songs=[dict(a,**{k:v for k,v in identified.get(a["id"],{}).items()
                            if k in ("video","catalogTitle","catalogArtist")}) for a in songs]
    unique={}
    for a in songs:
        if a["audioId"]!=key and a["duration"]>=45:
            unique.setdefault(a["id"],a)
    return list(unique.values())[:60]


@router.get("/home")
def home():
    songs=tracks(get("tracks/trending",limit=50))
    return [{"title":"Trending on Audius","tracks":songs}] if songs else []


@router.get("/artists")
def artists(q: str):
    return [dict(kind="artist",id=a["id"],name=a["name"],photo=image(a,"profile_picture"))
            for a in get("users/search",query=q,limit=10) if a.get("track_count")]


@router.get("/artist/{key}")
def artist_tracks(key: str):
    return tracks(get("users/"+identifier(key)+"/tracks",limit=100))


@router.get("/playlist/{key}")
def playlist(key: str):
    return tracks(get("playlists/"+identifier(key)+"/tracks"))


@router.get("/album/{key}")
def album(key: str):
    return {"tracks":playlist(key)}


def collections(q):
    return [dict(kind="album" if a.get("is_album") else "playlist", id=a["id"],
                 title=a["playlist_name"],artist=a["user"]["name"],cover=image(a))
            for a in get("playlists/search",query=q,limit=20)
            if not a.get("is_stream_gated") and not a.get("is_unlisted")]


@router.get("/everything")
def everything(q: str):
    with ThreadPoolExecutor(3) as pool:
        jobs=[pool.submit(fn,q.strip()) for fn in (discover,artists,collections)]
        try:
            songs,refs=jobs[0].result()
        except HTTPException:
            songs,refs=[],[]
        clean=re.sub(r"\s+by\s+", " ", q.strip(),flags=re.I)[:150]
        videos=embedded(d.music(clean,int(time.time()//1800))) if clean else []
        people, lists=optional(jobs[1]),optional(jobs[2])
    top=next((a for a in people if a["name"].casefold()==q.strip().casefold()),None)
    if not top and songs and (not refs or not songs[0].get("variant") or d.version.search(q)):
        top=dict(songs[0],kind="song")
    return dict(top=top,songs=songs,artists=people,recordings=refs,youtube=videos,
                albums=[a for a in lists if a["kind"]=="album"],
                playlists=[a for a in lists if a["kind"]=="playlist"])


@router.get("/smart")
def smart(q: str, artist: int=0):
    result=everything(re.sub(r"^(songs by|album|playlist|radio) +","",q,flags=re.I))
    top=result["top"]
    if artist or (top and top["kind"]=="artist"):
        if result["artists"]:
            who=next((a for a in result["artists"] if a["name"].casefold()==q.casefold()),None)
            if who:
                return dict(kind="artist",say="songs by "+who["name"],tracks=artist_tracks(who["id"]))
        return {"tracks":[]}
    for kind in ("album","playlist"):
        if q.lower().startswith(kind+" "):
            match=next((a for a in result[kind+"s"] if a["title"].casefold()==q.split(" ",1)[1].casefold()),None)
            return dict(kind=kind,say=q,tracks=playlist(match["id"]) if match else [])
    songs=[a for a in result["songs"] if not a.get("variant") or d.version.search(q)]
    return dict(kind="song",say=songs[0]["title"] if songs else "",tracks=songs[:1])


@router.get("/charts/india")
def india():
    return chart_artists(int(time.time()//21600))


@lru_cache(maxsize=2)
def chart_artists(bucket):
    try:
        charts=d.music_client().get_charts(country="IN")
        return [a["title"] for a in charts.get("artists",[]) if a.get("title")][:18]
    except Exception:
        return []

def embedded(items):
    """Keep explicit embedded playback separate from audio-only sources."""
    songs={}
    for item in items:
        video=item.get("video","")
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}",video):
            continue
        key="embed:"+video
        songs.setdefault(key,dict(id=key,src=key,audioId=key,video=video,embedded=True,
                                  title=item["title"],artist=item["artist"],album=item["album"],
                                  cover="https://i.ytimg.com/vi/"+video+"/hqdefault.jpg",
                                  duration=item["duration"],quality="YouTube Music",related=True,radioMatch=True))
    return list(songs.values())


@router.get("/youtube")
def youtube_search(q:str):
    return embedded(d.music(q.strip()[:150],int(time.time()//1800))) if q.strip() else []


@router.get("/youtube/radio/{video}")
def youtube_radio(video:str):
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}",video):
        raise HTTPException(404)
    return embedded(d.music(video,int(time.time()//1800),True))
