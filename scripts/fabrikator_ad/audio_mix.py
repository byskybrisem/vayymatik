"""FABRİKATÖR reklamı sesi: Furkan MP3 + mevcut prosedürel müzik/SFX + mevcut master()."""
import subprocess, sys, tempfile, json
from pathlib import Path
import numpy as np, soundfile as sf
sys.path.insert(0, "/home/user/vayymatik")
sys.path.insert(0, str(Path(__file__).parent))
from vayy.audio import dsp, mix as mx, music, sfx  # noqa: E402
from timeline import LINES, TOTAL  # noqa: E402

VOICE = Path("/home/user/vayymatik/topics/fabrikator-reklam/voice")
OUT = Path("/home/user/vayymatik/.cache/fabrikator-reklam/audio.wav")
SR = dsp.SR


def load(path):
    with tempfile.TemporaryDirectory() as td:
        w = Path(td) / "x.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), str(w)], check=True)
        a, _ = sf.read(w, dtype="float32")
    return a


voice = np.zeros(int((TOTAL + 1) * SR), np.float32)
for lid, start, _dur in LINES:
    a = load(VOICE / f"{lid}.mp3")
    i = int(start * SR)
    voice[i:i + len(a)] += a[: len(voice) - i]

sections = {"hook": 0.0, "origin": 1.9, "rise": 7.8, "drive": 12.6, "break": 21.85, "climax": 22.4, "resolve": 25.6, "end": TOTAL}
hits = [(0.05, "impact"), (22.4, "boom")]
risers = [(1.9, 0.9), (7.8, 1.0), (12.6, 0.8), (22.4, 1.1)]
mus = music.compose(TOTAL, sections, hits, risers, bpm=112, seed=41, style="story")

ev = [
    {"type": "impact", "t": 0.1, "gain": -7},
    {"type": "whoosh", "t": 1.72, "dur": 0.55, "up": True, "gain": -5},
    {"type": "pop", "t": 2.55, "gain": -9},
    {"type": "pop", "t": 3.45, "gain": -9}, {"type": "pop", "t": 4.25, "gain": -9}, {"type": "pop", "t": 5.65, "gain": -9},
    {"type": "whoosh", "t": 7.55, "dur": 0.6, "up": True, "gain": -5},
    {"type": "ticks", "t": 8.05, "dur": 4.1, "rate0": 7, "rate1": 5, "gain": -11},
    {"type": "whoosh", "t": 12.45, "dur": 0.6, "up": False, "gain": -6},
    {"type": "pop", "t": 12.95, "gain": -8}, {"type": "pop", "t": 14.05, "gain": -8},
    {"type": "cash", "t": 14.45, "gain": -4},
    {"type": "whoosh", "t": 17.35, "dur": 0.6, "up": True, "gain": -6},
    {"type": "pop", "t": 18.35, "gain": -8}, {"type": "cash", "t": 19.1, "gain": -5},
    {"type": "whoosh", "t": 21.45, "dur": 0.9, "up": True, "gain": -4},
    {"type": "riser", "t": 21.25, "dur": 1.15, "gain": -8},
    {"type": "impact", "t": 22.4, "size": 1.3, "gain": -3},
    {"type": "pop", "t": 23.7, "gain": -8}, {"type": "pop", "t": 24.82, "gain": -7},
]
fx = sfx.render_sfx(ev, TOTAL)
n = int(TOTAL * SR)
final, stats = mx.master(voice[:n], mus[:n], fx[:n], {"voice_lufs": -16.0, "music_lufs": -21.5, "target_lufs": -14.0})
sf.write(OUT, final, SR, subtype="PCM_24")
stats["seconds"] = round(len(final) / SR, 3)
print(json.dumps(stats), OUT)
