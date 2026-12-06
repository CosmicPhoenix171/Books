"""Render existing Atherien Markdown chapters to static 96 kbps MP3s with Kokoro Heart."""
from pathlib import Path
import hashlib
import json
import os
import re
import subprocess
import tempfile
import markdown
from bs4 import BeautifulSoup
import soundfile as sf
import numpy as np
import torch
from kokoro import KPipeline

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/audio/atherien"
OUT.mkdir(parents=True, exist_ok=True)
VOICE = "af_heart"
RATE = 24000
VERSION = "kokoro-0.9.4-af_heart-96k-v1"

def paragraphs(source):
    body = re.sub(r"\A---\s*\n[\s\S]*?\n---\s*\n", "", source, count=1)
    soup = BeautifulSoup(markdown.markdown(body), "html.parser")
    return [el.get_text().strip() for el in soup.select("p, li, blockquote") if not el.select("p, li, blockquote") and el.get_text().strip()]

def chunks(text, limit=270):
    words = text.split()
    buf = []
    length = 0
    for word in words:
        if buf and length + 1 + len(word) > limit:
            yield " ".join(buf)
            buf, length = [], 0
        buf.append(word)
        length += len(word) + 1
    if buf:
        yield " ".join(buf)

def valid_previous(n, source_hash):
    mp3 = OUT / f"chapter-{n}.mp3"
    meta = OUT / f"chapter-{n}.json"
    if not mp3.exists() or not meta.exists():
        return False
    try:
        data = json.loads(meta.read_text())
        return (
            data["source_sha256"] == source_hash
            and data["voice"] == VOICE
            and data["render_version"] in (VERSION, "kokoro-v1.0-heart-local-v1")
            and mp3.stat().st_size > 10000
        )
    except (OSError, ValueError, KeyError):
        return False

def main():
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    pipeline = None
    manifest = {}
    for n in range(1, 6):
        src = ROOT / f"phoenix-rising/chapter-{n}.md"
        raw = src.read_bytes()
        source_hash = hashlib.sha256(raw).hexdigest()
        mp3 = OUT / f"chapter-{n}.mp3"
        meta = OUT / f"chapter-{n}.json"
        if not valid_previous(n, source_hash):
            if pipeline is None:
                pipeline = KPipeline(lang_code="a", device="cpu")
            paras = paragraphs(raw.decode("utf-8"))
            if not paras:
                raise ValueError(f"No text in chapter {n}")
            position = 0
            timings = []
            with tempfile.TemporaryDirectory() as tmp:
                wav = Path(tmp) / "chapter.wav"
                encoded = Path(tmp) / "chapter.mp3"
                with sf.SoundFile(str(wav), "w", RATE, 1, subtype="PCM_16") as stream:
                    for i, para in enumerate(paras):
                        start = position / RATE
                        for text in chunks(para):
                            if not re.search(r"\w", text):
                                stream.write(np.zeros(RATE, np.float32))
                                position += RATE
                                continue
                            for _, _, audio in pipeline(text, voice=VOICE, speed=1.0):
                                if audio is None:
                                    raise RuntimeError(f"Empty audio for chapter {n} paragraph {i+1}")
                                samples = audio.detach().cpu().numpy().astype(np.float32).reshape(-1) if hasattr(audio, "detach") else np.asarray(audio, dtype=np.float32).reshape(-1)
                                if not samples.size:
                                    raise RuntimeError("Empty waveform")
                                stream.write(samples)
                                position += samples.size
                        if position / RATE <= start:
                            raise RuntimeError(f"No audio for chapter {n} paragraph {i+1}")
                        pause = np.zeros(int(RATE * 0.18), np.float32)
                        stream.write(pause)
                        position += pause.size
                        timings.append({"start": round(start, 3), "end": round(position/RATE, 3), "text": para})
                        if i % 20 == 0:
                            print(f"Chapter {n}: {i+1}/{len(paras)} paragraphs", flush=True)
                subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(wav), "-c:a", "libmp3lame", "-b:a", "96k", "-metadata", f"title=Atherien Chapter {n}", "-metadata", "artist=Stellar Vail", str(encoded)], check=True)
                if not encoded.exists() or encoded.stat().st_size < 10000:
                    raise RuntimeError("Encoded audio missing")
                import shutil
                shutil.copyfile(encoded, mp3)
                data = {"chapter": n, "voice": VOICE, "render_version": VERSION, "source_sha256": source_hash, "duration": round(position / RATE, 3), "paragraphs": timings}
                meta.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        data = json.loads(meta.read_text())
        manifest[str(n)] = {"audio": mp3.name, "timings": meta.name, "duration": data["duration"], "voice": VOICE, "source_sha256": source_hash}
        print(f"Chapter {n}: {data['duration']:.1f} seconds, {mp3.stat().st_size:,} bytes", flush=True)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
