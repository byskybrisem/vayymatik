"""FABRİKATÖR reklamı v2 sesi: Furkan MP3 + mevcut prosedürel müzik/SFX + master().
SFX, görüntü olaylarına (kart girişleri, telefon dönüşü, sayaç, marka vuruşu) göre yerleştirilir."""
import subprocess, sys, tempfile, json
from pathlib import Path
import numpy as np, soundfile as sf
sys.path.insert(0, "/home/user/vayymatik")
sys.path.insert(0, "/home/user/vayymatik/scripts/fabrikator_ad")
from vayy.audio import dsp, mix as mx, music, sfx  # noqa: E402
from timeline import LINES, TOTAL  # noqa: E402

VOICE = Path("/home/user/vayymatik/topics/fabrikator-reklam/voice")
OUT = Path("/home/user/vayymatik/.cache/fabrikator-reklam/v2/audio.wav")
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

sections = {"hook": 0.0, "origin": 2.25, "rise": 7.4, "drive": 10.35, "break": 21.9, "climax": 22.4, "resolve": 25.6, "end": TOTAL}
hits = [(0.05, "impact"), (22.4, "boom")]
risers = [(1.95, 0.5), (7.0, 0.55), (10.45, 2.0), (21.2, 1.2)]
mus = music.compose(TOTAL, sections, hits, risers, bpm=112, seed=41, style="story")

ev = [
    {"type": "impact", "t": 0.08, "gain": -8},
    {"type": "whoosh", "t": 1.95, "dur": 0.5, "up": True, "gain": -7},
    {"type": "pop", "t": 4.90, "gain": -10},                      # personel kartı
    {"type": "whoosh", "t": 4.85, "dur": 0.4, "up": False, "gain": -12},
    {"type": "pop", "t": 5.60, "gain": -8},                       # ÇALIŞAN ALINDI
    {"type": "pop", "t": 6.85, "gain": -9},                       # üretim bildirimi
    {"type": "whoosh", "t": 7.30, "dur": 0.75, "up": True, "gain": -5},   # telefon döner
    {"type": "whoosh", "t": 7.82, "dur": 0.55, "up": False, "gain": -8},  # ham madde kartı
    {"type": "ticks", "t": 8.25, "dur": 1.0, "rate0": 18, "rate1": 6, "gain": -12},
    {"type": "whoosh", "t": 9.20, "dur": 0.7, "up": True, "gain": -6},    # telefon geri döner
    {"type": "ticks", "t": 10.45, "dur": 2.1, "rate0": 7, "rate1": 5, "gain": -13},  # bant tıkırtısı
    {"type": "whoosh", "t": 12.50, "dur": 0.55, "up": False, "gain": -6},
    {"type": "whoosh", "t": 12.85, "dur": 0.4, "up": True, "gain": -10},  # sipariş kartı
    {"type": "pop", "t": 13.58, "gain": -8},                      # KABUL ET
    {"type": "pop", "t": 14.22, "gain": -7},                      # dokunuş
    {"type": "pop", "t": 15.03, "gain": -8},                      # PAZARLIK
    {"type": "pop", "t": 16.52, "gain": -8},                      # teslim bildirimi
    {"type": "pop", "t": 16.82, "gain": -9},
    {"type": "cash", "t": 16.95, "gain": -4},
    {"type": "ticks", "t": 16.95, "dur": 1.1, "rate0": 24, "rate1": 8, "gain": -13},
    {"type": "whoosh", "t": 19.55, "dur": 0.6, "up": True, "gain": -8},   # mağaza kartı
    {"type": "whoosh", "t": 21.88, "dur": 0.5, "up": False, "gain": -4},  # telefon düşer
    {"type": "riser", "t": 21.25, "dur": 1.15, "gain": -9},
    {"type": "impact", "t": 22.4, "size": 1.35, "gain": -3},
    {"type": "pop", "t": 23.82, "gain": -9},
    {"type": "pop", "t": 24.50, "gain": -8},
]
fx = sfx.render_sfx(ev, TOTAL)
n = int(TOTAL * SR)
final, stats = mx.master(voice[:n], mus[:n], fx[:n], {"voice_lufs": -16.0, "music_lufs": -21.5, "target_lufs": -14.0})
sf.write(OUT, final, SR, subtype="PCM_24")
stats["seconds"] = round(len(final) / SR, 3)
print(json.dumps(stats), OUT)
