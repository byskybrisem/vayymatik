"""Single production command: preflight before rendering, report contents and exit codes."""
import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from vayy import build, cartoon, cli, produce
from vayy.studio.performance import stage

FURKAN = "ElevenLabs · Furkan - Bilingual Turkish Narrator (Dzgub2SzfGvifooR4JMV)"


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg required")
class Produce(unittest.TestCase):
    real_ensure = staticmethod(produce.ensure_engine_deps)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.root = Path(self.tmp.name)
        self.topics = root / "topics"
        source = self.topics / "demo" / "cartoon"
        source.mkdir(parents=True)
        (source / "Hook.tsx").write_text("export default () => null;")
        self.topic = dict(output_name="Demo_Shorts", voice=dict(provider="external", name=FURKAN),
                          lines=[dict(id="hook", text="Bir."), dict(id="son", text="İki.")],
                          scenes=[dict(id="hook", type="cartoon", start="@start", props=dict(entry="Hook.tsx"))])
        self.write_topic()
        self.voice = self.topics / "demo" / "voice"
        self.voice.mkdir()
        for line in ("hook", "son"):
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=f=440:d=0.3", "-c:a", "libmp3lame",
                            str(self.voice / f"{line}.mp3")], check=True)
        self.patches = [patch.object(m, "TOPICS", self.topics) for m in (build, cartoon, produce)]
        self.patches += [patch.object(produce, "build_dir", self.folder("build")),
                         patch.object(produce, "deliver_dir", self.folder("deliverables")),
                         patch.object(produce, "ensure_engine_deps", lambda: False)]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def folder(self, name):
        def make(topic):
            path = self.root / name / topic
            path.mkdir(parents=True, exist_ok=True)
            return path
        return make

    def write_topic(self):
        (self.topics / "demo" / "topic.json").write_text(json.dumps(self.topic), encoding="utf-8")

    def fake_build(self, passed=True):
        calls = []

        def run(topic, concurrency, crf, qa=True):
            calls.append((topic, concurrency, crf, qa))
            bdir, ddir = self.folder("build")(topic), self.folder("deliverables")(topic)
            with stage(bdir, "cartoon-plate-chunk", frames=10) as info:
                info["tabs"] = 2
            with stage(bdir, "remotion-composite", frames=10):
                pass
            (ddir / "Demo_Shorts.mp4").write_bytes(b"video-bytes")
            (ddir / "Video-QA.json").write_text(json.dumps(dict(
                overall_pass=passed, summary=dict(total=3, passed=3 if passed else 2,
                                                  critical_failed=[] if passed else ["Donmuş görüntü yok"]))))
            return passed
        return calls, run

    def report(self):
        return json.loads((self.root / "build/demo/production-report.json").read_text())

    def test_preflight_rejects_missing_empty_or_undecodable_voice_before_rendering(self):
        self.assertEqual(produce.preflight("demo")["lines"], 2)
        (self.voice / "son.mp3").unlink()
        with self.assertRaisesRegex(produce.PreflightError, "son"):
            produce.preflight("demo")
        (self.voice / "son.mp3").write_bytes(b"")
        with self.assertRaisesRegex(produce.PreflightError, "son"):
            produce.preflight("demo")
        (self.voice / "son.mp3").write_bytes(b"not an mp3 at all" * 20)
        with self.assertRaisesRegex(produce.PreflightError, "son"):
            produce.preflight("demo")
        calls, run = self.fake_build()
        with patch.object(build, "build_deliver_qa", run):
            self.assertEqual(produce.produce("demo"), 3)
        self.assertEqual(calls, [])
        report = self.report()
        self.assertEqual(report["status"], "preflight-failed")
        self.assertIn("son", report["error"])

    def test_preflight_requires_furkan_and_authored_cartoon_scenes(self):
        self.topic["voice"] = dict(provider="piper", name="fahrettin")
        self.write_topic()
        with self.assertRaisesRegex(produce.PreflightError, "Furkan"):
            produce.preflight("demo")
        self.topic["voice"] = dict(provider="external", name=FURKAN)
        self.topic["scenes"][0]["props"]["entry"] = "Missing.tsx"
        self.write_topic()
        with self.assertRaisesRegex(produce.PreflightError, "Konu"):
            produce.preflight("demo")

    def test_engine_deps_installed_from_lockfile_only_when_missing(self):
        engine = self.root / "engine"
        engine.mkdir()
        calls = []
        def fake_run(cmd, cwd, **kw):
            calls.append((cmd, cwd))
            pkg = engine / "node_modules" / "@remotion" / "renderer"
            pkg.mkdir(parents=True)
            (pkg / "package.json").write_text("{}")
        ensure = self.real_ensure
        with patch.object(produce.subprocess, "run", fake_run):
            self.assertTrue(ensure(engine))
            self.assertFalse(ensure(engine))
        self.assertEqual(calls, [(["npm", "ci", "--no-audit", "--no-fund"], engine)])
        def failing(cmd, cwd, **kw):
            raise subprocess.CalledProcessError(1, cmd)
        with patch.object(produce.subprocess, "run", failing), self.assertRaises(produce.PreflightError):
            ensure(self.root / "missing-engine")

    def test_report_on_pass_and_exit_codes(self):
        calls, run = self.fake_build(passed=True)
        perf = self.root / "build/demo/performance.jsonl"
        perf.parent.mkdir(parents=True)
        perf.write_text(json.dumps(dict(stage="old-run", seconds=99, success=True)) + "\n")
        with patch.object(build, "build_deliver_qa", run):
            self.assertEqual(produce.produce("demo", concurrency=4), 0)
        self.assertEqual(calls, [("demo", 4, None, True)])
        report = self.report()
        self.assertEqual(report["status"], "qa-passed")
        for key in ("started_utc", "finished_utc", "total_seconds", "capacity", "stages", "qa", "output"):
            self.assertIn(key, report)
        self.assertNotIn("old-run", report["stages"])  # only this run's stage records
        self.assertEqual(set(report["stages"]), {"cartoon-plate-chunk", "remotion-composite"})
        self.assertEqual(report["max_concurrent_hosts"], 1)
        self.assertEqual(report["browser_tabs"]["plates_used"], [2])
        self.assertTrue(report["qa"]["overall_pass"])
        self.assertEqual(report["output"]["size_bytes"], len(b"video-bytes"))
        self.assertEqual(report["output"]["sha256"], hashlib.sha256(b"video-bytes").hexdigest())
        self.assertEqual(report["capacity"]["pool"]["verified"], False)
        calls, run = self.fake_build(passed=False)
        with patch.object(build, "build_deliver_qa", run):
            self.assertEqual(produce.produce("demo"), 2)
        self.assertEqual(self.report()["status"], "qa-failed")
        self.assertEqual(self.report()["qa"]["critical_failed"], ["Donmuş görüntü yok"])

    def test_cli_dispatch(self):
        with patch.object(produce, "produce", return_value=0) as run:
            self.assertEqual(cli.main(["produce", "demo", "--concurrency", "3"]), 0)
        run.assert_called_once_with("demo", concurrency=3, crf=None)
        with patch.object(build, "build_deliver_qa", return_value=False) as run:
            self.assertEqual(cli.main(["build", "demo"]), 2)
        run.assert_called_once_with("demo", 4, None, qa=True)


if __name__ == "__main__":
    unittest.main()
