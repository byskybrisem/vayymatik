"""Exact stream-copy join: frame-grid timestamps, decoded-hash equality and the motion statistics."""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from vayy import joinutil
from vayy.joinutil import concat_exact, frame_hashes, motion_stats, packet_times

HAVE_FFMPEG = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))


def clip(path, first, frames, *, source="testsrc", timescale=None):
    """Frames [first, first+frames) of a deterministic 64x64 30 FPS source, libx264 (with B-frames)."""
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"{source}=s=64x64:r=30",
           "-vf", f"trim=start_frame={first},setpts=PTS-STARTPTS", "-frames:v", str(frames),
           "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p"]
    if timescale:
        cmd += ["-video_track_timescale", str(timescale)]
    subprocess.run(cmd + [str(path)], check=True)
    return path


@unittest.skipUnless(HAVE_FFMPEG, "FFmpeg required")
class ExactJoin(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_join_is_lossless_ordered_and_on_the_frame_grid(self):
        sizes = [7, 6, 8]
        parts, first = [], 0
        for i, n in enumerate(sizes):
            parts.append((clip(self.root / f"p{i}.mp4", first, n), n))
            first += n
        out = self.root / "out" / "joined.mp4"
        report = concat_exact(parts, out, 30)
        self.assertEqual(report["frames"], 21)
        base, pts = packet_times(out)
        self.assertEqual((base.numerator, base.denominator), (1, 90000))
        self.assertEqual(pts, list(range(0, 21 * 3000, 3000)))
        expected = [h for p, _ in parts for h in frame_hashes(p)]
        self.assertEqual(frame_hashes(out), expected)
        self.assertEqual(list(out.parent.iterdir()), [out])  # no temporary leftovers
        # faststart: the moov atom precedes mdat.
        head = out.read_bytes()
        self.assertLess(head.index(b"moov"), head.index(b"mdat"))

    def test_millisecond_parts_drift_is_retimed_without_touching_pixels(self):
        parts = [(clip(self.root / f"q{i}.mp4", i * 7, 7, timescale=1000), 7) for i in range(3)]
        # A naive concat drifts off the 30 FPS grid with these parts ...
        listing = self.root / "naive.txt"
        listing.write_text("".join(f"file '{p.name}'\n" for p, _ in parts))
        naive = self.root / "naive.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy",
                        "-video_track_timescale", "90000", str(naive)], check=True)
        self.assertNotEqual(packet_times(naive)[1], list(range(0, 21 * 3000, 3000)))
        # ... the exact join measures the drift (< half a frame), rewrites timestamps only and proves pixels.
        out = self.root / "joined.mp4"
        report = concat_exact(parts, out, 30)
        self.assertGreater(report["raw_max_drift_ticks"], 0)
        self.assertLess(2 * report["raw_max_drift_ticks"], 3000)
        self.assertEqual(packet_times(out)[1], list(range(0, 21 * 3000, 3000)))
        self.assertEqual(frame_hashes(out), [h for p, _ in parts for h in frame_hashes(p)])

    def test_rejects_wrong_frame_count_large_drift_and_changed_pixels(self):
        part = clip(self.root / "a.mp4", 0, 5)
        out = self.root / "joined.mp4"
        with self.assertRaises(ValueError):
            concat_exact([(part, 6)], out, 30)
        with self.assertRaises(ValueError):
            concat_exact([], out, 30)
        real = packet_times
        with patch.object(joinutil, "packet_times", lambda p: (real(p)[0], [i * 3000 + 1500 for i in range(5)])):
            with self.assertRaisesRegex(ValueError, "half a frame"):
                concat_exact([(part, 5)], out, 30)
        hashes = frame_hashes(part)
        calls = []

        def tampered(p):
            calls.append(p)
            return hashes if len(calls) == 1 else hashes[::-1]
        with patch.object(joinutil, "frame_hashes", tampered):
            with self.assertRaisesRegex(ValueError, "reordered"):
                concat_exact([(part, 5)], out, 30)
        self.assertFalse(out.exists())
        with self.assertRaises(ValueError):
            concat_exact([(part, 5)], out, 7)  # no integer tick in 1/90000

    def test_motion_stats_separate_moving_from_frozen(self):
        moving = clip(self.root / "moving.mp4", 0, 12)
        stats = motion_stats(moving, size=(64, 64))
        self.assertEqual(stats["frames"], 12)
        self.assertEqual(stats["unique_decoded_frames"], 12)
        self.assertEqual(stats["longest_identical_run"], 1)
        self.assertEqual(stats["total_adjacent_pairs"], 11)
        frozen = self.root / "frozen.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=64x64:r=30", "-frames:v", "40",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(frozen)], check=True)
        stats = motion_stats(frozen, size=(64, 64))
        self.assertEqual(stats["unique_decoded_frames"], 1)
        self.assertEqual(stats["longest_identical_run"], 40)
        self.assertEqual(stats["moving_adjacent_pairs"], 0)


if __name__ == "__main__":
    unittest.main()
