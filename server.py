import sys, re, time, threading, os, hashlib
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, '.deps')
for _out in (sys.stdout, sys.stderr):  # a Hindi title in a message must not stop a request on Windows
    if hasattr(_out, 'reconfigure'):
        _out.reconfigure(errors='backslashreplace')
import asyncio
from fastapi import FastAPI, HTTPException, Response
from starlette.datastructures import Headers
from starlette.responses import FileResponse
from starlette.staticfiles import NotModifiedResponse, StaticFiles
import uvicorn
from ytmusicapi import YTMusic

COUNTRY = os.environ.get('ARIA_COUNTRY', 'IN')
app = FastAPI()
HOSTED = bool(os.environ.get('VERCEL'))  # public website: no Whisper, shared CDN cache
STARTED = time.time()  # launch.py restarts servers older than the code on disk


# The same for every visitor, so Vercel's CDN can answer repeats.
SHARED = re.compile(r'/api/(home|search|everything|artists?|album|playlist|youtube|lyrics|charts|moods?)\b')


@app.middleware('http')
async def cache_policy(request, call_next):
    """Never let a cached page point at files a rebuild has replaced."""
    path = request.url.path
    # Other websites may not use this server as their own API.
    if path.startswith('/api/') and request.headers.get('sec-fetch-site') == 'cross-site':
        return Response(status_code=403)
    response = await call_next(request)
    if (HOSTED and SHARED.match(path) and response.status_code == 200
            and int(response.headers.get('content-length') or 0) > 200):  # shorter means no results
        response.headers['Cache-Control'] = 'public, max-age=0, s-maxage=1800, stale-while-revalidate=86400'
    if path.startswith('/assets/'):
        response.headers['Cache-Control'] = 'public, max-age=31536000, immutable'  # names are content hashes
    elif not path.startswith('/api/') and not path.endswith('.tar.gz'):
        response.headers['Cache-Control'] = 'no-cache'
    return response
from transcribe import router as speech_router, preload as preload_speech
app.include_router(speech_router)
_local = threading.local()


def yt():
    if not hasattr(_local, 'client'):
        _local.client = YTMusic(location=COUNTRY)
    return _local.client


_cache = {}


def cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    value = fn()
    _cache[key] = (time.time(), value)
    if len(_cache) > 400:
        for k, _ in sorted(_cache.items(), key=lambda kv: kv[1][0])[:100]:
            _cache.pop(k, None)
    return value


def cover(item, size=544):
    thumbs = item.get('thumbnails') or item.get('thumbnail') or []
    if isinstance(thumbs, dict):
        thumbs = thumbs.get('thumbnails', [])
    url = thumbs[-1]['url'] if thumbs else ''
    if 'googleusercontent' in url or 'ggpht' in url:
        base, sep, tail = url.rpartition('=')
        if sep:
            tail = re.sub(r'(^|-)w\d+', rf'\1w{size}', tail)
            tail = re.sub(r'(^|-)h\d+', rf'\1h{size}', tail)
            tail = re.sub(r'(^|-)s\d+', rf'\1s{size}', tail)
            url = base + '=' + tail
    elif 'ytimg.com' in url and item.get('videoId'):
        url = f"https://i.ytimg.com/vi/{item['videoId']}/hqdefault.jpg"
    return url


def seconds(item):
    if item.get('duration_seconds'):
        return item['duration_seconds']
    text = item.get('duration') or item.get('length') or ''
    try:
        total = 0
        for part in str(text).split(':'):
            total = total * 60 + int(part)
        return total
    except ValueError:
        return 0


def track(item):
    vid = item.get('videoId')
    if not vid:
        return None
    names = [a.get('name') for a in item.get('artists') or [] if a.get('name')]
    names = [n for n in names if not re.search(r'\b(views|plays|likes)\b', n, re.I)]
    album = item.get('album')
    return {
        'id': 'yt:' + vid,
        'audioId': vid,
        'title': item.get('title') or 'Unknown title',
        'artist': ', '.join(names) or 'Unknown artist',
        'artistId': next((a.get('id') for a in item.get('artists') or [] if a.get('id')), None),
        'album': album.get('name') if isinstance(album, dict) else None,
        'duration': seconds(item),
        'cover': cover(item),
        'explicit': bool(item.get('isExplicit')),
        'quality': 'YouTube Music',
        'src': 'yt:' + vid,
    }


def tracks(items):
    seen, out = set(), []
    for item in items or []:
        t = track(item)
        if t and t['id'] not in seen:
            seen.add(t['id'])
            out.append(t)
    return out


def search(q: str, limit: int = 20):
    q = q.strip()
    if not q:
        return []

    def run():
        found = tracks(yt().search(q, filter='songs', limit=limit))
        if len(found) < 5:
            found += [t for t in tracks(yt().search(q, filter='videos', limit=10)) if t not in found]
        return found

    return cached('s:' + q.lower(), 1800, run)


def words(text):
    return set(re.findall(r'\w+', re.sub(r'\(.*?\)|\[.*?\]', ' ', text.lower())))


# YouTube Music is the catalog; its routes come first and take precedence.
# Audius (online.py) still streams songs saved from it, or set ARIA_CATALOG=audius.
if os.environ.get('ARIA_CATALOG', 'youtube').lower() != 'audius':
    from ytcatalog import router as youtube_router
    from moods import router as moods_router
    from mixes import router as mixes_router
    app.include_router(youtube_router)
    app.include_router(moods_router)
    app.include_router(mixes_router)
from online import router as online_router
app.include_router(online_router)


@app.on_event('startup')
def warm():
    if not HOSTED:
        preload_speech()


VOICES = {'neerja': 'en-IN-NeerjaNeural', 'aria': 'en-US-AriaNeural', 'jenny': 'en-US-JennyNeural',
          'sonia': 'en-GB-SoniaNeural', 'swara': 'hi-IN-SwaraNeural'}
_speech = {}


@app.get('/api/tts')
async def tts(text: str, voice: str = 'neerja'):
    import edge_tts
    text = text.strip()[:300]
    key = voice + '|' + text
    if key not in _speech:
        audio = b''
        comm = edge_tts.Communicate(text, VOICES.get(voice, VOICES['neerja']), rate='+6%', pitch='+2Hz')
        try:
            async for chunk in comm.stream():
                if chunk['type'] == 'audio':
                    audio += chunk['data']
        except Exception:
            raise HTTPException(503)
        if not audio:
            raise HTTPException(503)
        if len(_speech) > 300:
            _speech.pop(next(iter(_speech)))
        _speech[key] = audio
    return Response(_speech[key], media_type='audio/mpeg', headers={'Cache-Control': 'max-age=86400'})


def parse_lrc(text):
    lines = []
    for raw in (text or '').splitlines():
        stamps = re.findall(r'\[(\d+):(\d+(?:\.\d+)?)\]', raw)
        words = re.sub(r'\[[^\]]*\]', '', raw).strip()
        for m, sec in stamps:
            lines.append({'t': int(m) * 60 + float(sec), 'text': words})
    return sorted(lines, key=lambda x: x['t'])


def clean_title(title):
    t = re.sub(r'\s*[\(\[](from|feat|ft\.|with|official|lyric|full|video|audio)[^\)\]]*[\)\]]', '', title, flags=re.I)
    return re.split(r'\s[|\-–]\s', t)[0].strip() or title


def shift(lines, offset):
    return [{'t': max(0, l['t'] + offset), 'text': l['text']} for l in lines] if offset else lines


def lrclib(title, artist, duration):
    import requests
    name, first = clean_title(title), artist.split(',')[0].strip()
    ask = lambda params: requests.get('https://lrclib.net/api/search', params=params,
                                      headers={'User-Agent': 'ARIA local music player'}, timeout=8).json()
    items = ask({'track_name': name, 'artist_name': first})
    if not any(x.get('syncedLyrics') for x in items):
        want = words(name)
        items += [x for x in ask({'track_name': name}) if words(x.get('trackName', '')) == want]
    synced = [x for x in items if x.get('syncedLyrics')]
    if synced:
        best = min(synced, key=lambda x: abs((x.get('duration') or 0) - (duration or 0)))
        gap = (duration or 0) - (best.get('duration') or 0)
        if not duration or abs(gap) <= 6:
            return {'synced': parse_lrc(best['syncedLyrics']), 'source': 'LRCLIB'}
        if 0 < gap <= 45:  # music video with an intro: start the lyrics later
            return {'synced': shift(parse_lrc(best['syncedLyrics']), gap), 'source': 'LRCLIB', 'estimated': True}
    plain = next((x['plainLyrics'] for x in items if x.get('plainLyrics')), None)
    return {'plain': plain, 'source': 'LRCLIB'} if plain else None


def yt_lyrics(video_id):
    browse = yt().get_watch_playlist(videoId=video_id, limit=1).get('lyrics')
    if not browse:
        return None
    data = yt().get_lyrics(browse, timestamps=True) or {}
    lines = data.get('lyrics')
    if data.get('hasTimestamps') and isinstance(lines, list):
        get = lambda o, k: o.get(k) if isinstance(o, dict) else getattr(o, k, None)
        out = [{'t': (get(l, 'start_time') or 0) / 1000, 'text': (get(l, 'text') or '').strip()} for l in lines]
        return {'synced': out, 'source': data.get('source') or 'YouTube Music'}
    if isinstance(lines, str) and lines.strip():
        return {'plain': lines, 'source': data.get('source') or 'YouTube Music'}
    return None


def song_version_lyrics(video_id, title, artist, duration):
    """The track is a music video without lyrics: borrow them from the official song upload."""
    want, people = words(clean_title(title)), words(artist)
    for song in search(clean_title(title) + ' ' + artist.split(',')[0], 10):
        if song['audioId'] == video_id or not want or not want <= words(song['title']):
            continue
        if people and not people & words(song['artist']):
            continue
        gap = (duration or 0) - (song['duration'] or 0)
        if duration and not -150 <= gap <= 45:
            continue
        found = yt_lyrics(song['audioId'])
        if found and found.get('synced') and abs(gap) > 6:
            found = {**found, 'synced': shift(found['synced'], max(0, gap)), 'estimated': True}
        if found:
            return found
    return None


@app.get('/api/lyrics')
def lyrics(id: str = '', title: str = '', artist: str = '', duration: float = 0):
    def run():
        with ThreadPoolExecutor(2) as pool:
            a = pool.submit(yt_lyrics, id) if id else None
            b = pool.submit(lrclib, title, artist, duration) if title else None
            results = []
            for job in (a, b):
                try:
                    results.append(job.result() if job else None)
                except Exception:
                    results.append(None)
        results = [r for r in results if r]
        best = next((r for r in results if r.get('synced') and not r.get('estimated')), None)
        if not best and id and title:
            try:
                best = song_version_lyrics(id, title, artist, duration)
            except Exception:
                best = None
            if best and not best.get('synced'):
                results.append(best)
                best = None
        best = best or next((r for r in results if r.get('synced')), None) or next(iter(results), None)
        return best or {'none': True}

    return cached('ly2:' + (id or title + artist), 86400, run)


_images = {}
IMAGE_HOSTS = ('.googleusercontent.com', '.ytimg.com', '.ggpht.com')


@app.get('/api/img')
def image(u: str):
    """Same-origin copy of cover art so WebGL (Flags) can use it."""
    from urllib.parse import urlparse
    import requests
    host = urlparse(u).hostname or ''
    if not u.startswith('https://') or not host.endswith(IMAGE_HOSTS):
        raise HTTPException(400)
    if u not in _images:
        r = requests.get(u, timeout=10, allow_redirects=False)
        if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image/') or 'svg' in r.headers['content-type']:
            raise HTTPException(404)
        if len(_images) > 300:
            _images.pop(next(iter(_images)))
        _images[u] = (r.content, r.headers.get('content-type', 'image/jpeg'))
    body, kind = _images[u]
    return Response(body, media_type=kind, headers={'Cache-Control': 'max-age=604800'})


PORT = int(os.environ.get('ARIA_PORT', '5187'))


# From Google Cloud: lets listeners bring in their YouTube likes (google.js).
# It's a public name, not a secret. Without one, ARIA doesn't offer the sign-in.
GOOGLE_CLIENT = os.environ.get('GOOGLE_CLIENT_ID', '1077380982635-negprftc82etjosqqlcovdo0k64b9tdm.apps.googleusercontent.com').strip()


@app.get('/api/google')
def google_client():
    return {'client': GOOGLE_CLIENT}


@app.get('/api/health')
def health():
    return {'ok': True, 'country': COUNTRY, 'started': STARTED, 'pid': os.getpid()}


@lru_cache(maxsize=256)
def _tag(path, _date, _size):
    with open(path, 'rb') as file:
        return '"' + hashlib.md5(file.read()).hexdigest() + '"'


class Pages(StaticFiles):
    """Tags files by their content. The usual tag is made of date and size, but
    Vercel gives every file the same date and a new page is often as long as the
    old one, so browsers were told to keep the old ARIA."""

    def file_response(self, full_path, stat_result, scope, status_code=200):
        response = FileResponse(full_path, status_code=status_code, stat_result=stat_result)
        response.headers['etag'] = _tag(str(full_path), stat_result.st_mtime_ns, stat_result.st_size)
        if self.is_not_modified(response.headers, Headers(scope=scope)):
            return NotModifiedResponse(response.headers)
        return response


app.mount('/', Pages(directory='dist', html=True))
if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=PORT)
