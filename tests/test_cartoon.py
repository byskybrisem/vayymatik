import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from vayy import cartoon
from vayy.joinutil import frame_hashes
from vayy.studio.delivery import native_sources


class CartoonContract(unittest.TestCase):
    def test_requires_cartoon_and_real_entry(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / "new" / "cartoon"
            source.mkdir(parents=True)
            (source / "Hook.tsx").write_text("export default function Hook() { return null; }")
            with patch.object(cartoon, "TOPICS", root):
                self.assertTrue(cartoon.validate_topic("new", {"scenes": [
                    {"type": "cartoon", "props": {"entry": "Hook.tsx"}}]}))
                for scene in [
                    {"type": "world3d"},
                    {"type": "cartoon", "props": {"entry": "../Hook.tsx"}},
                    {"type": "cartoon", "props": {"entry": "Missing.tsx"}},
                ]:
                    with self.assertRaises(ValueError):
                        cartoon.validate_topic("new", {"scenes": [scene]})
                self.assertFalse(cartoon.validate_topic("redbull", {"scenes": [{"type": "earth"}]}))

    def test_source_changes_invalidate_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder)
            entry = source / "Hook.tsx"
            entry.write_text("first")
            first = cartoon._digest(source)
            entry.write_text("second")
            self.assertNotEqual(first, cartoon._digest(source))

    def test_delivery_rejects_preview_or_unpinned_source(self):
        props = dict(sourceSize=[1080, 1920], renderProfile="PRODUCTION",
                     renderBackend="cartoon-skill@" + cartoon.REVISION)
        timeline = dict(width=1080, height=1920, fps=30,
                        scenes=[dict(type="cartoon", props=props)])
        native_sources(timeline, False)
        props["sourceSize"] = [540, 960]
        with self.assertRaises(ValueError):
            native_sources(timeline, False)
        props["sourceSize"] = [1080, 1920]
        props["renderBackend"] = "cartoon-skill@wrong"
        with self.assertRaises(ValueError):
            native_sources(timeline, False)


REAL_RUN = subprocess.run


class FakeRemotion:
    """Stands in for `npx remotion render`: writes frames [a, b] of a deterministic testsrc clip.

    fail(first, attempt) -> True makes that attempt exit 1 (simulated Chromium start-up timeout)."""

    def __init__(self, fail=lambda first, attempt: False):
        self.fail, self.calls, self.seen = fail, [], {}

    def __call__(self, cmd, *args, **kwargs):
        if cmd[:3] != ["npx", "--no-install", "remotion"]:
            return REAL_RUN(cmd, *args, **kwargs)
        out = Path(cmd[6])
        frames = next((c.split("=", 1)[1] for c in cmd if c.startswith("--frames=")), None)
        root = (Path(kwargs["cwd"]) / "src/vayy-root.tsx").read_text()
        total = int(root.split("durationInFrames={")[1].split("}")[0])
        first, last = map(int, frames.split("-")) if frames else (0, total - 1)
        tabs = int(next(c for c in cmd if c.startswith("--concurrency=")).split("=")[1])
        attempt = self.seen[first] = self.seen.get(first, 0) + 1
        self.calls.append(dict(first=first, last=last, tabs=tabs, attempt=attempt, cmd=cmd))
        if self.fail(first, attempt):
            kwargs["stdout"].write("Timeout (600000ms) exceeded rendering the component initially\n")
            return subprocess.CompletedProcess(cmd, 1)
        REAL_RUN(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=64x64:r=30", "-vf",
                  f"trim=start_frame={first},setpts=PTS-STARTPTS", "-frames:v", str(last - first + 1),
                  "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p", str(out)], check=True)
        return subprocess.CompletedProcess(cmd, 0)


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg required")
class StartupHardeningAndChunkedPlates(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.studio = self.root / "studio"
        (self.studio / "src").mkdir(parents=True)
        source = self.root / "topics" / "demo" / "cartoon"
        source.mkdir(parents=True)
        (source / "Hook.tsx").write_text("export default () => null;")
        self.source = source
        self.env = patch.dict(os.environ, {"VAYY_BROWSER_TABS": "4", "VAYY_COST_HISTORY": str(self.root / "cost.json"),
                                           "VAYY_CARTOON_GL": "swangle"})
        self.env.start()
        for name in ("VAYY_PLATE_CHUNK", "VAYY_RENDER_RETRIES", "VAYY_RENDER_TIMEOUT_MS", "VAYY_CARTOON_REQUIRE_CACHE"):
            os.environ.pop(name, None)

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def spec(self, frames):
        return dict(size=[64, 64], fps=30, frames=frames)

    def test_browser_tabs_cap_and_override(self):
        from vayy.studio import performance
        with patch.dict(os.environ, {"VAYY_BROWSER_TABS": ""}), patch.object(performance, "cpus", lambda: 4):
            self.assertEqual(performance.browser_tabs(4, "swangle"), 2)
            self.assertEqual(performance.browser_tabs(4, "swiftshader"), 2)
            self.assertEqual(performance.browser_tabs(1, "swangle"), 1)
            self.assertEqual(performance.browser_tabs(4, "angle"), 4)
        with patch.dict(os.environ, {"VAYY_BROWSER_TABS": ""}), patch.object(performance, "cpus", lambda: 1):
            self.assertEqual(performance.browser_tabs(4, "swangle"), 1)
        with patch.dict(os.environ, {"VAYY_BROWSER_TABS": "3"}):
            self.assertEqual(performance.browser_tabs(8, "swangle"), 3)
        with patch.dict(os.environ, {"VAYY_BROWSER_TABS": "0"}), self.assertRaises(ValueError):
            performance.browser_tabs(4, "swangle")
        self.assertEqual(performance.render_timeout_ms(), 600000)
        self.assertEqual(performance.render_attempts(), 2)

    def test_failed_startup_retries_with_fresh_process_and_half_the_tabs(self):
        fake = FakeRemotion(fail=lambda first, attempt: attempt == 1)
        out, log = self.root / "clip.mp4", self.root / "logs" / "clip.log"
        with patch.object(cartoon.subprocess, "run", fake):
            result = cartoon._render_clip(self.studio, "Hook.tsx", {}, self.spec(6), out, 4, log, "swangle")
        self.assertEqual(result, dict(tabs=2, attempts=2))
        self.assertEqual([(c["attempt"], c["tabs"]) for c in fake.calls], [(1, 4), (2, 2)])
        self.assertIn("--timeout=600000", fake.calls[0]["cmd"])
        self.assertIn("Timeout", (log.parent / "clip.log.attempt1").read_text())
        self.assertTrue((log.parent / "clip.log.attempt2").exists())
        self.assertEqual(log.read_text(), (log.parent / "clip.log.attempt2").read_text())
        # All attempts failing raises with the last attempt's log; no partial output stays behind.
        fake = FakeRemotion(fail=lambda first, attempt: True)
        with patch.object(cartoon.subprocess, "run", fake), \
                self.assertRaisesRegex(RuntimeError, r"after 2 attempt\(s\): .*clip\.log\.attempt2"):
            cartoon._render_clip(self.studio, "Hook.tsx", {}, self.spec(6), out, 4, log, "swangle")
        self.assertFalse(out.exists())
        self.assertEqual([c["tabs"] for c in fake.calls], [4, 2])

    def test_invalid_output_counts_as_a_failed_attempt(self):
        fake = FakeRemotion()
        out, log = self.root / "clip.mp4", self.root / "clip.log"
        checks = []

        def validate(path):
            checks.append(path)
            if len(checks) == 1:
                raise ValueError("wrong frame count")
        with patch.object(cartoon.subprocess, "run", fake):
            self.assertEqual(cartoon._render_clip(self.studio, "Hook.tsx", {}, self.spec(4), out, 4, log, "swangle",
                                                  validate=validate)["attempts"], 2)

    def test_plate_chunks_are_balanced_and_exact(self):
        self.assertEqual(cartoon.plate_chunks(25, 10), [(0, 8), (9, 16), (17, 24)])
        self.assertEqual(cartoon.plate_chunks(300, 300), [(0, 299)])
        self.assertEqual(cartoon.plate_chunks(299, 300), [(0, 298)])
        for frames in range(1, 70):
            for size in (1, 7, 30):
                chunks = cartoon.plate_chunks(frames, size)
                sizes = [b - a + 1 for a, b in chunks]
                self.assertEqual(sum(sizes), frames)
                self.assertLessEqual(max(sizes) - min(sizes), 1)
                self.assertLessEqual(max(sizes), size)
                self.assertEqual([a for a, _ in chunks], [0] + [b + 1 for _, b in chunks[:-1]])
        with self.assertRaises(ValueError):
            cartoon.plate_chunks(0, 10)
        with patch.dict(os.environ, {"VAYY_PLATE_CHUNK": "300"}):
            self.assertEqual(len(cartoon.plate_chunks(1581)), 6)

    def prepare(self, fake, frames=25):
        timeline = dict(width=64, height=64, fps=30, scenes=[
            dict(id="hook", type="cartoon", dur=frames, props=dict(entry="Hook.tsx"))])
        with patch.object(cartoon.subprocess, "run", fake), patch.object(cartoon, "CACHE", self.root / "cache"), \
                patch.object(cartoon, "TOPICS", self.root / "topics"), \
                patch.object(cartoon, "setup", lambda: self.studio), patch.object(cartoon, "_stage_source", lambda *a: None):
            cartoon.prepare(timeline, self.root / "current", self.source, 4, self.root / "build")
        return timeline

    def test_chunked_plate_resumes_only_missing_chunks_and_records_cost(self):
        with patch.dict(os.environ, {"VAYY_PLATE_CHUNK": "10", "VAYY_RENDER_RETRIES": "2"}):
            broken = FakeRemotion(fail=lambda first, attempt: first == 17)
            with self.assertRaisesRegex(RuntimeError, "Cartoon render failed"):
                self.prepare(broken)
            self.assertEqual([(c["first"], c["attempt"]) for c in broken.calls], [(0, 1), (9, 1), (17, 1), (17, 2)])
            parts = list((self.root / "cache/cartoon-plates/parts").rglob("*.mp4"))
            self.assertEqual(sorted(p.name for p in parts), ["00000000-00000008.mp4", "00000009-00000016.mp4"])
            # Rerun: validated chunks are reused; only the failed chunk renders.
            fixed = FakeRemotion()
            timeline = self.prepare(fixed)
            self.assertEqual([c["first"] for c in fixed.calls], [17])
        plate = self.root / "current" / Path(timeline["scenes"][0]["props"]["src"]).name
        self.assertEqual(len(frame_hashes(plate)), 25)
        self.assertFalse(any((self.root / "cache/cartoon-plates/parts").iterdir()))  # plate is the checkpoint now
        history = json.loads((self.root / "cost.json").read_text())
        self.assertIn("demo/Hook.tsx", history)
        self.assertGreater(history["demo/Hook.tsx"], 0)
        rows = [json.loads(r) for r in (self.root / "build/performance.jsonl").read_text().splitlines()]
        chunks = [r for r in rows if r["stage"] == "cartoon-plate-chunk" and r["success"]]
        self.assertEqual(sorted(r["first"] for r in chunks), [0, 9, 17])
        self.assertTrue(all(r["tabs"] == 4 for r in chunks))
        # A third run is a pure cache hit.
        again = FakeRemotion()
        self.prepare(again)
        self.assertEqual(again.calls, [])

    def test_short_scene_renders_in_one_call(self):
        fake = FakeRemotion()
        with patch.dict(os.environ, {"VAYY_PLATE_CHUNK": "300"}):
            self.prepare(fake, frames=12)
        self.assertEqual(len(fake.calls), 1)
        self.assertFalse(any(c.startswith("--frames=") for c in fake.calls[0]["cmd"]))


if __name__ == "__main__":
    unittest.main()
