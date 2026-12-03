"""Exact, pixel-lossless joins of H.264 frame-range shards and decoded-frame motion statistics.

concat_exact() joins validated shards by stream copy (never re-encodes), rewrites only the packet
timestamps onto the exact 30 FPS grid, and proves the result: presentation timestamps are exactly
[0, T, 2T, ...] in a 1/90000 time base and the decoded frame hashes equal the concatenation of the
shards' decoded hashes (same pixels, same order). Validated on 20 hosted shards (1080x1920, 30 FPS).
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from fractions import Fraction
from pathlib import Path

TIMESCALE = 90000


def frame_hashes(path) -> list[str]:
    """MD5 of every decoded video frame in presentation order (decode errors are fatal)."""
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-map", "0:v:0",
                                   "-fps_mode", "passthrough", "-f", "framemd5", "-"], text=True)
    return [row.rsplit(",", 1)[-1].strip() for row in raw.splitlines() if row.strip() and not row.startswith("#")]


def packet_times(path) -> tuple[Fraction, list[int]]:
    """Video stream time base and the sorted packet presentation timestamps."""
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=time_base:packet=pts",
        "-of", "json", str(path)]))
    return Fraction(info["streams"][0]["time_base"]), sorted(int(p["pts"]) for p in info["packets"])


def _tick(fps) -> int:
    tick = Fraction(TIMESCALE) / Fraction(fps)
    if tick.denominator != 1:
        raise ValueError(f"FPS {fps} has no integer tick in a 1/{TIMESCALE} time base")
    return int(tick)


def _place(source: Path, target: Path):
    try:
        os.link(source, target)  # cheap and read-only use; falls back to a copy across filesystems
    except OSError:
        shutil.copy2(source, target)


def concat_exact(parts, output, fps) -> dict:
    """Join [(clip, frames), ...] in order into `output` without re-encoding; raise on any mismatch.

    Steps: decode-hash every part (frame count must match), ffconcat stream copy into a 90 kHz track,
    require the raw timestamp drift to stay below half a frame, rewrite timestamps only
    (setts: pts/dts rounded to the frame grid, duration = one frame), then require exact PTS
    [0, T, 2T, ...] and decoded hashes identical to the parts' hashes in order. Atomic publication."""
    parts = [(Path(p), int(n)) for p, n in parts]
    if not parts or any(n < 1 for _, n in parts):
        raise ValueError("concat_exact needs at least one non-empty part")
    tick = _tick(fps)
    expected = []
    for clip, frames in parts:
        hashes = frame_hashes(clip)
        if len(hashes) != frames:
            raise ValueError(f"Part frame count mismatch: {clip.name} has {len(hashes)}, expected {frames}")
        expected.extend(hashes)
    total = len(expected)
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        work = Path(folder)
        # Controlled file names: no quoting/escaping of arbitrary paths in ffconcat.
        lines = ["ffconcat version 1.0"]
        for i, (clip, frames) in enumerate(parts):
            name = f"{i:05d}.mp4"
            _place(clip, work / name)
            lines.extend([f"file {name}", f"duration {Fraction(frames) / Fraction(fps):.9f}"])
        listing = work / "list.txt"
        listing.write_text("\n".join(lines) + "\n")
        raw = work / "raw.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "1", "-i", str(listing),
                        "-map", "0:v:0", "-c", "copy", "-video_track_timescale", str(TIMESCALE), str(raw)], check=True)
        base, pts = packet_times(raw)
        if base != Fraction(1, TIMESCALE) or len(pts) != total:
            raise ValueError(f"Joined stream has time base {base} and {len(pts)} packets, expected {total}")
        drift = max(abs(t - i * tick) for i, t in enumerate(pts))
        if 2 * drift >= tick:
            raise ValueError(f"Timestamp drift {drift} ticks is not below half a frame; refusing to retime")
        joined = work / "joined.mp4"
        setts = f"setts=pts=round(PTS/{tick})*{tick}:dts=round(DTS/{tick})*{tick}:duration={tick}"
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(raw), "-map", "0:v:0", "-c:v", "copy", "-bsf:v", setts,
                        "-video_track_timescale", str(TIMESCALE), "-movflags", "+faststart", str(joined)], check=True)
        base, pts = packet_times(joined)
        if base != Fraction(1, TIMESCALE) or pts != list(range(0, total * tick, tick)):
            raise ValueError("Joined presentation timestamps are not the exact frame grid")
        if frame_hashes(joined) != expected:
            raise ValueError("Decoded frames changed or were reordered by the join")
        os.replace(joined, output)
    return dict(frames=total, parts=len(parts), raw_max_drift_ticks=drift, tick=tick)


def motion_stats(path, hashes=None, size=(135, 240), threshold=0.5) -> dict:
    """Decoded-frame motion evidence from a small grey analysis copy (the video itself is untouched).

    unique_decoded_frames and longest_identical_run come from exact decoded hashes; moving pairs are
    adjacent frames whose mean absolute luma change is >= `threshold` (0-255 scale)."""
    import numpy as np

    hashes = frame_hashes(path) if hashes is None else hashes
    longest = run = 1 if hashes else 0
    for a, b in zip(hashes, hashes[1:]):
        run = run + 1 if a == b else 1
        longest = max(longest, run)
    width, height = size
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-fps_mode", "passthrough",
                          "-vf", f"scale={width}:{height},format=gray", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                         capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, height, width).astype(np.int16)
    if len(frames) != len(hashes):
        raise ValueError("Analysis copy frame count differs from decoded frame count")
    diffs = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2)) if len(frames) > 1 else np.zeros(0)
    return dict(frames=len(hashes), unique_decoded_frames=len(set(hashes)), longest_identical_run=longest,
                moving_adjacent_pairs=int((diffs >= threshold).sum()), total_adjacent_pairs=int(len(diffs)),
                mean_adjacent_luma_change=round(float(diffs.mean()), 3) if len(diffs) else 0.0)
