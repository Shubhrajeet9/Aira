"""Catalog lookups provide discovery only. Only Audius and imports have playback IDs."""
from collections import deque
from difflib import SequenceMatcher
from functools import lru_cache
import re
import threading
import time
import requests

calls = deque()
gate = threading.Lock()
version = re.compile(r'\b(remix|cover|karaoke|instrumental|slowed|reverb|sped up|live|mashup|lo ?fi|flip|unplugged|nightcore|acoustic|edit|tribute|reprise|version|dj|fingerstyle|reaction|sped|remake|slowverb)\b', re.I)


def norm(value):
    return " ".join(re.findall(r'[^\W_]+', value.casefold()))


def base(title):
    return norm(re.split(r'\s*[\[(](?:feat|ft|from|official|lyrics)|\s+-\s+single$', title, flags=re.I)[0])


def lookup(q):
    return _lookup(norm(q), int(time.time() // 3600))


@lru_cache(maxsize=256)
def _lookup(q, hour):
    if not q or len(q)<3:
        return []
    with gate:
        now=time.monotonic()
        while calls and now-calls[0]>60:
            calls.popleft()
        if len(calls)>=18:
            return []
        calls.append(now)
    try:
        response=requests.get("https://itunes.apple.com/search",
            params=dict(term=q,entity="song",country="IN",limit=32),timeout=(2,3))
        response.raise_for_status()
        return [dict(title=r["trackName"],artist=r["artistName"],album=r.get("collectionName",""),
                     genre=r.get("primaryGenreName",""),duration=round(r.get("trackTimeMillis",0)/1000),
                     url=r["trackViewUrl"]) for r in response.json()["results"]
                if r.get("trackName") and r.get("artistName") and
                r.get("trackViewUrl","").startswith("https://music.apple.com/")]
    except (requests.RequestException,ValueError,KeyError,TypeError):
        return []


def fits(query, text):
    words=set(norm(text).split())
    return all(w in words or (len(w)>=5 and any(SequenceMatcher(None,w,b).ratio()>=.86 for b in words))
               for w in norm(query).split())


def context(q, records):
    query=norm(q)
    matches=[r for r in records if fits(query,r["title"]+" "+r["artist"]) and
             (version.search(query) or not version.search(norm(r["title"])))]
    matches.sort(key=lambda r: (base(r['title']) not in query,base(r['title'])!=query))
    unique={}
    for r in matches:
        unique.setdefault((base(r["title"]),norm(r["artist"]),r["duration"]),r)
    return list(unique.values())[:12]


def regional(text):
    for label, terms in (
        ("Punjabi","punjabi|panjabi|karan aujla|diljit dosanjh|ap dhillon|shubh|sidhu moose wala|guru randhawa|ikky"),
        ("Marathi","marathi|ajay atul|sairat"),
        ("Hindi","bollywood|hindi|arijit singh|pritam|shreya ghoshal|atif aslam|honey singh|vishal mishra"),
        ("Tamil","tamil|kollywood"),("Telugu","telugu|tollywood")):
        if re.search(r'\b('+terms+r')\b',norm(text)):
            return label
    return ""


def rank(q, items, refs):
    """Keep uploader attribution separate from catalog artist evidence."""
    query=norm(q)
    scored=[]
    seen=set()
    for s in items:
        title=norm(s["title"])
        names=title+" "+norm(s["artist"])
        alt=bool(version.search(title+" "+norm(s.get("tags",""))))
        exact=fits(query,names)
        reference=None
        for r in refs:
            key=base(r["title"])
            if not key or not (" "+key+" " in " "+title+" ") or alt or version.search(norm(r["title"])):
                continue
            if not r["duration"] or abs(s["duration"]-r["duration"])>4:
                continue
            credits=[norm(a) for a in re.split(r", | & ",r["artist"]) if len(a)>2]
            named=any(" "+a+" " in " "+names+" " for a in credits)
            if named:
                reference=r
                break
        if not reference and not exact and any(base(r["title"])==title and title in query and len(title)>=5 for r in refs):
            exact=True
            alt=True
        if not exact and not reference:
            continue
        if s["id"] in seen:
            continue
        seen.add(s["id"])
        song=dict(s)
        if reference:
            song.update(video=reference.get("video"),catalogArtist=reference["artist"],catalogTitle=reference["title"],
                        region=regional(reference["artist"]+" "+reference["genre"]) or s.get("region",""))
        score=60*bool(reference)+15*exact+30*(title==query)+5*(s["duration"]>=90)
        if not reference and refs and any(base(r["title"]) in query for r in refs):
            song.setdefault("variant","unverified version")
        if alt and not version.search(query):
            score-=25
        if alt:
            kind=version.search(title+" "+norm(s.get("tags","")))
            song["variant"]=kind.group() if kind else "unverified version"
        scored.append((score,song))
    unique={}
    for _,s in sorted(scored,key=lambda t:-t[0]):
        k=(norm(s.get("catalogTitle",s["title"])),norm(s.get("catalogArtist",s["artist"])),s["duration"],s.get("variant"))
        unique.setdefault(s.get("video") or k,s)
    return list(unique.values())


# Anonymous discovery. Never pass a catalog video ID to the audio endpoint.
def music_client():
    from ytmusicapi import YTMusic
    import os
    class Session(requests.Session):
        def request(self,*args,**kwargs):
            kwargs["timeout"]=(2,4)
            return super().request(*args,**kwargs)
    return YTMusic(location=os.getenv("ARIA_COUNTRY","IN"),requests_session=Session())


def recording(item):
    artists=", ".join(a["name"] for a in item.get("artists") or [] if a.get("name"))
    album=item.get("album") or {}
    seconds=0
    for part in str(item.get("length") or item.get("duration") or "0").split(":"):
        if part.isdigit():
            seconds=seconds*60+int(part)
    return dict(title=item["title"],artist=artists,album=album.get("name",""),genre="",
                duration=item.get("duration_seconds") or seconds,video=item["videoId"],
                source="YouTube Music")


@lru_cache(maxsize=200)
def music(q,bucket,radio=False):
    try:
        api=music_client()
        if radio:
            items=api.get_watch_playlist(videoId=q,radio=True,limit=24)["tracks"]
        else:
            items=api.search(q,filter="songs",limit=18)
        return [recording(i) for i in items if i.get("videoId") and i.get("title") and i.get("artists")
                and (not radio or i["videoId"]!=q)]
    except Exception:
        # Unofficial response formats and availability can change independently of playback.
        import logging
        logging.getLogger(__name__).warning("Music discovery unavailable",exc_info=True)
        return []
