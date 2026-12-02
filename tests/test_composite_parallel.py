"""Bounded software fixture: exact range coverage, native concat, failure paths."""
import random
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from vayy.composite_parallel import ranges, filename, join

class CompositeTests(unittest.TestCase):
    def test_balanced_and_exact(self):
        rng = random.Random(81)
        for total in [1,3,13,1563,1581,1575]+[rng.randint(1,5000) for _ in range(100)]:
            for workers in [1,2,7,20]:
                result = ranges(total,workers)
                self.assertEqual(len(result),min(total,workers))
                self.assertEqual([f for r in result for f in range(r["first"],r["last"]+1)],list(range(total)))
                counts=[r["last"]-r["first"]+1 for r in result]
                self.assertLessEqual(max(counts)-min(counts),1)
        self.assertEqual([r["last"]-r["first"]+1 for r in ranges(1563,20)], [79]*3+[78]*17)

    def test_invalid(self):
        for total,workers in [(0,20),(1,0),(1,21),(True,1),(1,True)]:
            with self.assertRaises(ValueError): ranges(total,workers)

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg required")
    def test_real_concat_and_missing_duplicate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            artifacts=root/"parts"
            artifacts.mkdir()
            p=dict(width=64,height=96,fps=30,total=13,ranges=ranges(13,3))
            for r,color in zip(p["ranges"],["red","green","blue"]):
                dst=artifacts/filename(r)
                subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i",f"color=c={color}:s=64x96:r=30",
                                "-frames:v",str(r["last"]-r["first"]+1),"-c:v","libx264","-pix_fmt","yuv420p",str(dst)],check=True)
                dst.with_suffix(".json").write_text("[]")
            output=root/"joined.mp4"
            join(p,artifacts,output,root/"logs.json")
            rgb=subprocess.check_output(["ffmpeg","-v","error","-i",str(output),"-vf","scale=1:1",
                "-pix_fmt","rgb24","-f","rawvideo","-"])
            self.assertEqual(len(rgb),13*3)
            expected=[0]*5+[1]*4+[2]*4
            self.assertEqual([max(range(3),key=lambda i:rgb[f*3+i]) for f in range(13)],expected)
            first=artifacts/filename(p["ranges"][0])
            duplicate=artifacts/"dup"
            duplicate.mkdir()
            shutil.copy2(first,duplicate/first.name)
            with self.assertRaises(ValueError): join(p,artifacts,output,root/"logs.json")
            shutil.rmtree(duplicate)
            first.unlink()
            with self.assertRaises(ValueError): join(p,artifacts,output,root/"logs.json")
            self.assertTrue(output.exists())

if __name__=="__main__":
    unittest.main()


class CompositeIdentity(unittest.TestCase):
    """Range keys must change exactly when the pixels of that range can change."""

    def timeline(self):
        return dict(topic="t", fps=30, width=1080, height=1920, durationInFrames=300,
                    brand=dict(name="b", colors={"red": "#f00"}), audioSrc="current/mix.wav",
                    foreignWords=[],
                    scenes=[dict(id="a", type="cartoon", **{"from": 0}, dur=100, props=dict(src="current/a.mp4", titles=[])),
                            dict(id="b", type="cartoon", **{"from": 100}, dur=100,
                                 transitionIn=dict(type="whip", dur=8, dir="left"), props=dict(src="current/b.mp4")),
                            dict(id="c", type="cartoon", **{"from": 200}, dur=100, props=dict(src="current/c.mp4"))],
                    captions=[dict(**{"from": 10, "to": 40}, words=[]), dict(**{"from": 150, "to": 190}, words=[]),
                              dict(**{"from": 250, "to": 290}, words=[])],
                    disclaimer=[dict(text="T", **{"from": 0, "to": 50})])

    def keys(self, timeline, media=None):
        from vayy.studio.checkpoint import window_key
        media = media or {"current/a.mp4": "1", "current/b.mp4": "2", "current/c.mp4": "3"}
        rngs = ranges(timeline["durationInFrames"], 3)
        return [window_key(timeline, r["first"], r["last"]+1, media) for r in rngs]

    def changed(self, a, b):
        return [i for i, (x, y) in enumerate(zip(a, b)) if x != y]

    def test_only_touched_ranges_change(self):
        base = self.timeline()
        before = self.keys(base)
        self.assertEqual(len(set(before)), 3)

        t = self.timeline(); t["captions"][1]["words"] = [dict(text="x", **{"from": 150, "to": 160}, style="plain")]
        self.assertEqual(self.changed(before, self.keys(t)), [1])

        t = self.timeline(); t["scenes"][2]["props"]["seed"] = 5
        self.assertEqual(self.changed(before, self.keys(t)), [2])

        t = self.timeline(); t["scenes"][1]["transitionIn"]["type"] = "glitch"
        self.assertEqual(self.changed(before, self.keys(t)), [1])

        t = self.timeline(); t["disclaimer"][0]["text"] = "U"
        self.assertEqual(self.changed(before, self.keys(t)), [0])

        media = {"current/a.mp4": "1", "current/b.mp4": "2", "current/c.mp4": "changed"}
        self.assertEqual(self.changed(before, self.keys(base, media)), [2])

    def test_audio_only_edits_do_not_touch_picture(self):
        t = self.timeline(); t["audioSrc"] = "current/other.wav"
        self.assertEqual(self.keys(t), self.keys(self.timeline()))

    def test_global_fields_touch_everything(self):
        for mutate in (lambda t: t["brand"].update(name="x"), lambda t: t.update(foreignWords=["a"]),
                       lambda t: t.update(fps=24)):
            t = self.timeline(); mutate(t)
            self.assertEqual(self.changed(self.keys(self.timeline()), self.keys(t)), [0, 1, 2])

    def test_fingerprint_ignores_only_non_pixel_flags(self):
        from vayy.studio.checkpoint import fingerprint
        cmd = lambda *a: ["node", "render.mjs", *a]
        base = fingerprint(cmd("--out", "a.mp4", "--concurrency", "4", "--log", "a.json", "--crf", "12", "--preset", "slow"), {})
        same = fingerprint(cmd("--concurrency", "1", "--log", "z.json", "--out", "z.mp4", "--frames", "0-9", "--crf", "12", "--preset", "slow"), {})
        self.assertEqual(base, same)
        self.assertNotEqual(base, fingerprint(cmd("--out", "a.mp4", "--crf", "18", "--preset", "slow"), {}))
        self.assertNotEqual(base, fingerprint(cmd("--out", "a.mp4", "--crf", "12", "--preset", "fast"), {}))

    def test_affected_ranges(self):
        from vayy.composite_parallel import affected
        rngs = ranges(300, 3)
        plan = lambda k: dict(fingerprint="f", ranges=rngs, keys={"0": k[0], "1": k[1], "2": k[2]})
        old = plan(["a", "b", "c"])
        self.assertEqual(affected(old, plan(["a", "X", "c"])), [1])
        self.assertEqual(affected(old, plan(["a", "b", "c"])), [])
        self.assertEqual(affected(None, plan(["a", "b", "c"])), [0, 1, 2])
        self.assertEqual(affected(dict(old, fingerprint="g"), plan(["a", "b", "c"])), [0, 1, 2])
        shifted = dict(plan(["a", "b", "c"]), ranges=ranges(301, 3))
        self.assertEqual(affected(old, shifted), [0, 1, 2])
