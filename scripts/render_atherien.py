"""Render existing Atherien Markdown chapters to static 96 kbps MP3s with Kokoro Heart."""
from pathlib import Path
from difflib import SequenceMatcher
import hashlib
import json
import os
import re
import subprocess
import tempfile
import shutil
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

def chapter_sources():
    sources = []
    for source in (ROOT / "book/atherien").glob("chapter-*.md"):
        match = re.fullmatch(r"chapter-(\d+)\.md", source.name)
        if match:
            sources.append((int(match.group(1)), source))
    return sorted(sources)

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

def previous_blocks(mp3, meta):
    if not mp3.exists() or not meta.exists():
        return None
    try:
        data = json.loads(meta.read_text(encoding="utf-8"))
        if (
            data["voice"] != VOICE
            or data["render_version"] not in (VERSION, "kokoro-v1.0-heart-local-v1")
            or mp3.stat().st_size <= 10000
            or not data["paragraphs"]
        ):
            return None
        return data["paragraphs"]
    except (OSError, ValueError, KeyError, TypeError):
        return None

def matching_blocks(old_paragraphs, new_paragraphs):
    old_text = [item["text"] for item in old_paragraphs]
    new_text = list(new_paragraphs)
    matches = {}
    matcher = SequenceMatcher(a=old_text, b=new_text, autojunk=False)
    for tag, old_start, old_end, new_start, new_end in matcher.get_opcodes():
        if tag == "equal":
            for old_index, new_index in zip(range(old_start, old_end), range(new_start, new_end)):
                matches[new_index] = old_index
    return matches

def extract_previous_block(mp3, block, destination):
    subprocess.run(
        [
            "ffmpeg", "-nostdin", "-v", "error", "-y",
            "-ss", str(block["start"]), "-i", str(mp3),
            "-t", str(block["end"] - block["start"]),
            "-ar", str(RATE), "-ac", "1",
            "-c:a", "pcm_s16le", str(destination),
        ],
        check=True,
    )
    samples, sample_rate = sf.read(str(destination), dtype="float32")
    if sample_rate != RATE or not samples.size:
        raise RuntimeError("Extracted previous audio is empty or has the wrong sample rate")
    return np.asarray(samples, dtype=np.float32).reshape(-1)

def render_new_block(pipeline, text, chapter, paragraph_number):
    samples = []
    for chunk in chunks(text):
        if not re.search(r"\w", chunk):
            samples.append(np.zeros(RATE, np.float32))
            continue
        for _, _, audio in pipeline(chunk, voice=VOICE, speed=1.0):
            if audio is None:
                raise RuntimeError(f"Empty audio for chapter {chapter} paragraph {paragraph_number}")
            part = audio.detach().cpu().numpy().astype(np.float32).reshape(-1) if hasattr(audio, "detach") else np.asarray(audio, dtype=np.float32).reshape(-1)
            if not part.size:
                raise RuntimeError(f"Empty waveform for chapter {chapter} paragraph {paragraph_number}")
            samples.append(part)
    samples.append(np.zeros(int(RATE * 0.18), np.float32))
    result = np.concatenate(samples) if samples else np.array([], dtype=np.float32)
    if not result.size:
        raise RuntimeError(f"No audio for chapter {chapter} paragraph {paragraph_number}")
    return result

def main():
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    pipeline = None
    manifest = {}
    sources = chapter_sources()
    if not sources:
        raise FileNotFoundError("No Atherien chapter Markdown files found")
    for n, src in sources:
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
            old_blocks = previous_blocks(mp3, meta)
            reused = matching_blocks(old_blocks, paras) if old_blocks else {}
            position = 0
            timings = []
            with tempfile.TemporaryDirectory() as tmp:
                wav = Path(tmp) / "chapter.wav"
                encoded = Path(tmp) / "chapter.mp3"
                old_audio = Path(tmp) / "old-block.wav"
                with sf.SoundFile(str(wav), "w", RATE, 1, subtype="PCM_16") as stream:
                    for i, para in enumerate(paras):
                        start = position / RATE
                        if i in reused:
                            samples = extract_previous_block(mp3, old_blocks[reused[i]], old_audio)
                            print(f"Chapter {n}: reusing paragraph {i + 1}", flush=True)
                        else:
                            samples = render_new_block(pipeline, para, n, i + 1)
                            print(f"Chapter {n}: rendering paragraph {i + 1}", flush=True)
                        stream.write(samples)
                        position += samples.size
                        timings.append({"start": round(start, 3), "end": round(position/RATE, 3), "text": para})
                subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(wav), "-c:a", "libmp3lame", "-b:a", "96k", "-metadata", f"title=Atherien Chapter {n}", "-metadata", "artist=Stellar Vail", str(encoded)], check=True)
                if not encoded.exists() or encoded.stat().st_size < 10000:
                    raise RuntimeError("Encoded audio missing")
                shutil.copyfile(encoded, mp3)
                data = {"chapter": n, "voice": VOICE, "render_version": VERSION, "source_sha256": source_hash, "duration": round(position / RATE, 3), "paragraphs": timings}
                meta.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        data = json.loads(meta.read_text())
        manifest[str(n)] = {"audio": mp3.name, "timings": meta.name, "duration": data["duration"], "voice": VOICE, "source_sha256": source_hash}
        print(f"Chapter {n}: {data['duration']:.1f} seconds, {mp3.stat().st_size:,} bytes", flush=True)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
