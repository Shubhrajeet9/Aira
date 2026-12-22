"""Download the multilingual speech weights into the local project."""
from pathlib import Path
from urllib.request import urlopen
import shutil

model = Path(".voice-model")
model.mkdir(exist_ok=True)
for name in ("config.json", "tokenizer.json", "vocabulary.txt", "model.bin"):
    path = model / name
    if path.exists():
        continue
    partial = path.with_suffix(".part")
    with urlopen("https://huggingface.co/Systran/faster-whisper-small/resolve/main/" + name, timeout=120) as src, partial.open("wb") as dst:
        shutil.copyfileobj(src, dst)
    partial.replace(path)
    print(name, path.stat().st_size, flush=True)
