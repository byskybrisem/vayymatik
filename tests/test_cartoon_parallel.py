import json
import os
import random
import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

from vayy import cartoon_parallel
from vayy.cartoon_parallel import partition, part_name


class ParallelCartoon(unittest.TestCase):
    def test_episode_one_distribution(self):
        frames = [187,170,150,148,148,132,121,111,99,90,83,71,71]
        scenes = [{"id": str(i), "dur": n} for i,n in enumerate(frames)]
        bins = partition(scenes, 20)
        self.assertEqual(len(bins), 20)
        self.assertEqual(sum(b["frames"] for b in bins), 1581)
        self.assertEqual(sorted(b["frames"] for b in bins), [79]*19+[80])
        self.check_coverage(scenes,bins)

    def check_coverage(self, scenes, bins):
        expected = [(s["id"], f) for s in scenes for f in range(s["dur"])]
        actual = [(p["scene"],f) for b in bins for p in b["parts"]
                  for f in range(p["first"],p["last"]+1)]
        self.assertEqual(actual, expected)
        for b in bins:
            self.assertEqual(b["frames"],sum(p["last"]-p["first"]+1 for p in b["parts"]))
        if len({s.get("cost", 1) for s in scenes}) == 1:
            self.assertLessEqual(max(b["frames"] for b in bins)-min(b["frames"] for b in bins),1)

    def test_random_coverage(self):
        rng = random.Random(42)
        for _ in range(200):
            scenes = [{"id": str(i), "dur":rng.randint(1,300)} for i in range(rng.randint(1,30))]
            count = rng.randint(1,20)
            bins = partition(scenes,count)
            self.assertEqual(len(bins),min(count,sum(s["dur"] for s in scenes)))
            self.check_coverage(scenes,bins)

    def test_limits(self):
        self.assertEqual(len(partition([{"id":"a","dur":3}],20)),3)
        for n in [0,21,-1,True]:
            with self.assertRaises(ValueError):
                partition([{"id":"a","dur":3}],n)
        for scenes in [[],[{"id":"a","dur":0}],[{"id":"a","dur":3},{"id":"a","dur":4}]]:
            with self.assertRaises(ValueError):
                partition(scenes,20)

    def test_cost_weighted_balance(self):
        rng = random.Random(7)
        for _ in range(300):
            scenes = [{"id": str(i), "dur": rng.randint(1, 300), "cost": rng.choice([0.5, 1, 4, 12.5])}
                      for i in range(rng.randint(1, 30))]
            workers = rng.randint(1, 20)
            bins = partition(scenes, workers)
            self.assertEqual(len(bins), min(workers, sum(s["dur"] for s in scenes)))
            self.check_coverage(scenes, bins)
            cost = {s["id"]: s["cost"] for s in scenes}
            share = sum(s["dur"]*s["cost"] for s in scenes) / len(bins)
            for b in bins:
                self.assertGreaterEqual(b["frames"], 1)
                got = sum((p["last"]-p["first"]+1)*cost[p["scene"]] for p in b["parts"])
                self.assertAlmostEqual(got, b["cost"], places=4)
                # contiguous cut: never more than one (most expensive) frame over the ideal share,
                # unless the 1-frame-per-runner floor forces it.
                if sum(s["dur"] for s in scenes) >= 2*len(bins):
                    self.assertLessEqual(b["cost"], share + max(cost.values()) + 1e-6)

    def test_weighted_beats_frame_split_on_heterogeneous_scenes(self):
        scenes = [{"id": "heavy", "dur": 100, "cost": 10.0}, {"id": "light", "dur": 900, "cost": 1.0}]
        weighted = partition(scenes, 10)
        even = partition([{k: v for k, v in s.items() if k != "cost"} for s in scenes], 10)
        costs = {"heavy": 10.0, "light": 1.0}
        evencost = max(sum((p["last"]-p["first"]+1)*costs[p["scene"]] for p in b["parts"]) for b in even)
        self.assertLess(max(b["cost"] for b in weighted), 0.55*evencost)

    def test_invalid_cost(self):
        for bad in (0, -1, float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                partition([{"id": "a", "dur": 5, "cost": bad}, {"id": "b", "dur": 5, "cost": 1}], 4)

    def test_cost_history_and_estimates(self):
        with tempfile.TemporaryDirectory() as tmp:
            os.environ["VAYY_COST_HISTORY"] = str(Path(tmp)/"cost.json")
            try:
                scenes = [{"id": "a", "props": {"entry": "A.tsx"}}, {"id": "b", "props": {"entry": "B.tsx", "renderCost": 3}},
                          {"id": "c", "props": {"entry": "C.tsx"}}]
                self.assertEqual(cartoon_parallel.estimate_costs("t", scenes), {"a": 1.0, "b": 3.0, "c": 1.0})
                cartoon_parallel.record_history({"t/A.tsx": 2.0, "t/C.tsx": 6.0})
                self.assertEqual(cartoon_parallel.estimate_costs("t@wide", scenes), {"a": 2.0, "b": 18.0, "c": 6.0})
                cartoon_parallel.record_history({"t/A.tsx": 4.0})
                self.assertEqual(json.loads((Path(tmp)/"cost.json").read_text())["t/A.tsx"], 3.0)
                with self.assertRaises(ValueError):
                    cartoon_parallel.estimate_costs("t", [{"id": "x", "props": {"entry": "X.tsx", "renderCost": -1}}])
            finally:
                del os.environ["VAYY_COST_HISTORY"]

    def test_plan_end_to_end_isolated_invalidation_and_cost_balance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            topics, build = root/"topics", root/"build"
            (topics/"demo/cartoon/lib").mkdir(parents=True)
            (build/"demo").mkdir(parents=True)
            for name, dep in (("A", "lib/a"), ("B", "lib/b"), ("C", "lib/c")):
                (topics/"demo/cartoon"/f"{name}.tsx").write_text(f"import x from './{dep}';\nexport default () => x;")
                (topics/"demo/cartoon"/f"{dep}.ts").write_text(f"export default '{name}';")
            durs = {"a": 300, "b": 100, "c": 200}
            frames, scenes = 0, []
            for sid, entry in (("a", "A"), ("b", "B"), ("c", "C")):
                scenes.append({"id": sid, "type": "cartoon", "from": frames, "dur": durs[sid],
                               "props": {"entry": f"{entry}.tsx", "seed": 1}})
                frames += durs[sid]
            (build/"demo/timeline.json").write_text(json.dumps(dict(width=1080, height=1920, fps=30, scenes=scenes)))
            env = {"VAYY_COST_HISTORY": str(root/"cost.json")}
            with unittest.mock.patch.dict(os.environ, env), \
                 unittest.mock.patch.object(cartoon_parallel, "TOPICS", topics), \
                 unittest.mock.patch.object(cartoon_parallel, "build_dir", lambda t: build/t.removesuffix("@wide")):
                first = cartoon_parallel.make_plan("demo", 6)
                self.assertEqual(sum(r["frames"] for r in first["runners"]), 600)
                (topics/"demo/cartoon/lib/b.ts").write_text("export default 'B2';")
                second = cartoon_parallel.make_plan("demo", 6)
                key = lambda plan: {k: v["key"] for k, v in plan["scenes"].items()}
                self.assertEqual(key(first)["a"], key(second)["a"])
                self.assertEqual(key(first)["c"], key(second)["c"])
                self.assertNotEqual(key(first)["b"], key(second)["b"])
                # Measured cost: scene A is 9x as expensive per frame -> gets proportionally more runners.
                cartoon_parallel.record_history({"demo/A.tsx": 9.0, "demo/B.tsx": 1.0, "demo/C.tsx": 1.0})
                weighted = cartoon_parallel.make_plan("demo", 6)
                cost = {k: v["cost"] for k, v in weighted["scenes"].items()}
                self.assertEqual(cost, {"a": 9.0, "b": 1.0, "c": 1.0})
                share = (300*9 + 100 + 200) / 6
                self.assertLessEqual(max(r["cost"] for r in weighted["runners"]), share + 9.0)
                a_runners = sum(any(p["scene"] == "a" for p in r["parts"]) for r in weighted["runners"])
                self.assertGreaterEqual(a_runners, 4)
                # A worker rejects a scene whose source changed after planning.
                (topics/"demo/cartoon/lib/a.ts").write_text("export default 'tampered';")
                s = weighted["scenes"]["a"]
                self.assertNotEqual(cartoon_parallel.cartoon.scene_digest(topics/"demo/cartoon", s["entry"]), s["source_hash"])

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg required")
    def test_collect_joins_real_shards_exactly_and_rejects_missing(self):
        from vayy.joinutil import frame_hashes, packet_times
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            topics, build, cache, shards = root/"topics", root/"build", root/"cache", root/"shards"
            (topics/"demo/cartoon").mkdir(parents=True)
            (build/"demo").mkdir(parents=True)
            shards.mkdir()
            (topics/"demo/cartoon/A.tsx").write_text("export default () => null;")
            scenes = [{"id": "a", "type": "cartoon", "from": 0, "dur": 17, "props": {"entry": "A.tsx"}},
                      {"id": "b", "type": "cartoon", "from": 17, "dur": 5, "props": {"entry": "A.tsx", "seed": 2}}]
            (build/"demo/timeline.json").write_text(json.dumps(dict(width=64, height=64, fps=30, scenes=scenes)))
            env = {"VAYY_COST_HISTORY": str(root/"cost.json"), "VAYY_CARTOON_GL": "swangle"}
            with unittest.mock.patch.dict(os.environ, env), \
                 unittest.mock.patch.object(cartoon_parallel, "TOPICS", topics), \
                 unittest.mock.patch.object(cartoon_parallel, "CACHE", cache), \
                 unittest.mock.patch.object(cartoon_parallel, "build_dir", lambda t: build/t.removesuffix("@wide")):
                plan = cartoon_parallel.make_plan("demo", 4)
                cartoon_parallel.plan_path("demo").write_text(json.dumps(plan))
                for runner in plan["runners"]:
                    for part in runner["parts"]:
                        s = plan["scenes"][part["scene"]]
                        name = part_name(s["key"], part["first"], part["last"], part["scene"])
                        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=64x64:r=30", "-vf",
                                        f"trim=start_frame={part['first']},setpts=PTS-STARTPTS",
                                        "-frames:v", str(part["last"]-part["first"]+1), "-c:v", "libx264",
                                        "-pix_fmt", "yuv420p",
                                        str(shards/name)], check=True)
                victim = next(shards.glob("*.mp4"))
                held = victim.read_bytes()
                victim.unlink()
                with self.assertRaises(ValueError):
                    cartoon_parallel.collect("demo", shards)
                victim.write_bytes(held)
                cartoon_parallel.collect("demo", shards)
                for sid, s in plan["scenes"].items():
                    plate = cache/"cartoon-plates"/(s["key"]+".mp4")
                    parts = sorted((p["first"], p["last"]) for r in plan["runners"] for p in r["parts"] if p["scene"] == sid)
                    expected = [h for a, b in parts for h in frame_hashes(shards/part_name(s["key"], a, b, sid))]
                    self.assertEqual(frame_hashes(plate), expected)
                    self.assertEqual(packet_times(plate)[1], list(range(0, s["spec"]["frames"]*3000, 3000)))

    def test_scene_artifact_identity(self):
        self.assertNotEqual(part_name("a"*64,0,5,"scene-a"),part_name("a"*64,0,5,"scene-b"))


if __name__ == "__main__":
    unittest.main()
