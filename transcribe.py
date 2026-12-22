"""Short, in-memory, local multilingual speech recognition for the player."""
import sys
from pathlib import Path
from threading import Lock, Thread

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

root = Path(__file__).resolve().parent
sys.path.append(str(root / ".voice-deps"))
router = APIRouter()
model = None
guard = Lock()
max_bytes = 16000 * 4 * 16
# A short vocabulary hint so fast speech still yields the right names and
# command words. Whisper treats it as preceding context, not as output.
# Keep it a plain list: a full example sentence ("play X by Y") made Whisper
# bend other titles toward it ("Faded" became "Fated").
HINT = ("Songs and artists: Arijit Singh, Diljit Dosanjh, Karan Aujla, AP Dhillon, "
        "Shubh, Badshah, Shreya Ghoshal. Gaana chalao, agla gaana, awaaz kam karo.")


# Mixed profiles pair Indian English browser recognition with a regional
# local decoder. No new speech service or model is needed.
PROFILES = {
    "auto": (None, HINT),
    "en": ("en", HINT),
    "hi": ("hi", "गाना बजाओ, गीत चलाओ, अगला गाना, आवाज़ कम करो।"),
    "hinglish": ("hi", "Hindi and English song titles. Gaana chalao, play karo, गाना बजाओ।"),
    "pa": ("pa", "ਗਾਣਾ ਲਾ ਦਿਓ, ਗੀਤ ਸੁਣਾਓ, ਗਾਣਾ ਚਲਾਓ।"),
    "punglish": ("pa", "Punjabi and English songs. Gaana la deo, play karo, ਗਾਣਾ ਲਾ ਦਿਓ।"),
    "mr": ("mr", "मराठी गाणी, गाणं वाजव, गाणं लाव, पुढचं गाणं।"),
}


def load():
    """Load the model once. Callers must hold `guard`."""
    global model
    if model is None:
        from faster_whisper import WhisperModel
        model = WhisperModel(str(root / ".voice-model"), device="cpu",
                             compute_type="int8", cpu_threads=4, local_files_only=True)
    return model


def preload():
    """Load the model in the background so the first voice request is fast."""
    def run():
        try:
            with guard:
                load()
        except Exception as exc:  # the endpoint reports it on first use
            print("Voice model not loaded:", exc, file=sys.stderr)
    Thread(target=run, daemon=True, name="voice-model").start()


def decode(pcm, profile="auto"):
    import numpy as np
    samples = np.frombuffer(pcm, dtype="<f4")
    if not np.isfinite(samples).all() or np.max(np.abs(samples)) < .008:
        return {"text": ""}
    with guard:
        model = load()
        language, hint = PROFILES[profile]
        segments, info = model.transcribe(np.clip(samples,-1,1), language=language,
            beam_size=3, temperature=0, condition_on_previous_text=False,
            without_timestamps=True, initial_prompt=hint)
        text = " ".join(s.text.strip() for s in segments if s.no_speech_prob < .75 and s.avg_logprob > -1.35)
        return {"text": text, "language": info.language}


@router.post("/api/transcribe")
async def transcribe(request: Request):
    profile = request.headers.get("x-aria-profile", "auto")
    if profile not in PROFILES:
        raise HTTPException(400, "Unsupported speech profile")
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(415)
    if request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
        raise HTTPException(403)
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > max_bytes:
            raise HTTPException(413)
        data.extend(chunk)
    if len(data) < 6400 or len(data) % 4:
        raise HTTPException(400)
    try:
        return await run_in_threadpool(decode, data, profile)
    except (OSError, ImportError, ValueError, RuntimeError) as exc:
        raise HTTPException(503, "Local speech model unavailable") from exc
