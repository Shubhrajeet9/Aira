"""Builds the spoken test clips used by voice-assistant.e2e.cjs.

Each clip is synthesized speech (from the ARIA server's /api/tts) followed by
4 seconds of silence, so a recognizer hears the end of the sentence the way it
would after a real person stops talking. 16 kHz mono 16-bit WAV.
Run with the ARIA server on port 5187:  python voice-fixtures/make.py
"""
import io, sys, wave
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / ".voice-deps"))
import av, numpy as np

CLIPS = {
    "search-arijit.wav": ("neerja", "Arijit Singh"),
    "cmd-pause.wav": ("neerja", "Pause the song"),
    "cmd-next-hindi.wav": ("swara", "अगला गाना बजाओ"),
    "cmd-volume-hinglish.wav": ("neerja", "Volume kam karo"),
}
for name, (voice, text) in CLIPS.items():
    mp3 = urlopen("http://127.0.0.1:5187/api/tts?" + urlencode({"voice": voice, "text": text}), timeout=30).read()
    container = av.open(io.BytesIO(mp3))
    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    pcm = b"".join(bytes(f.planes[0]) for frame in container.decode(audio=0) for f in resampler.resample(frame))
    pcm = b"\0" * 16000 + pcm + b"\0" * (16000 * 2 * 4)  # 0.5 s before, 4 s after
    with wave.open(str(root / name), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(pcm)
    print(name, round(len(pcm) / 32000, 1), "s")
