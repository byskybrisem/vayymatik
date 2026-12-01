"""Audio-driven mouth curves: per-frame [open, wide, round] from a voice file (energy envelope + spectral centroid)."""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 22050


def curves(path: Path, fps=30):
    """Return (speech_offset_seconds, [[open, wide, round], ...]) with one entry per video frame from speech onset."""
    with tempfile.TemporaryDirectory() as td:
        wav = Path(td) / "x.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), str(wav)], check=True)
        x, _ = sf.read(wav, dtype="float32")
    hop = SR // fps
    n = len(x) // hop
    win = 1024
    rms, cen = [], []
    freqs = np.fft.rfftfreq(win, 1 / SR)
    for i in range(n):
        seg = x[i * hop:i * hop + win]
        if len(seg) < win:
            seg = np.pad(seg, (0, win - len(seg)))
        rms.append(float(np.sqrt(np.mean(seg ** 2))))
        sp = np.abs(np.fft.rfft(seg * np.hanning(win))) + 1e-9
        cen.append(float((freqs * sp).sum() / sp.sum()))
    rms = np.array(rms)
    cen = np.array(cen)
    peak = max(rms.max(), 1e-6)
    on = np.where(rms > 0.02 * peak)[0]
    if not len(on):
        return 0.0, [[0.0, 0.0, 0.0]] * n
    a, b = on[0], on[-1] + 1
    out = []
    o_prev = 0.0
    for i in range(a, b):
        lvl = min(1.0, (rms[i] / peak) ** 0.6 * 1.15)
        # attack fast, release slow: mouth does not snap shut between syllables
        o = lvl if lvl > o_prev else o_prev * 0.72 + lvl * 0.28
        o_prev = o
        c = cen[i]
        wide = float(np.clip((c - 1800) / 2200, 0, 1)) * o
        rnd = float(np.clip((900 - c) / 600, 0, 1)) * o
        out.append([round(float(min(1.0, o)), 3), round(float(wide), 3), round(float(rnd), 3)])
    out += [[0.0, 0.0, 0.0]] * 3
    return a / fps, out
