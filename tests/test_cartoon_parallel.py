import random
import unittest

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

    def test_scene_artifact_identity(self):
        self.assertNotEqual(part_name("a"*64,0,5,"scene-a"),part_name("a"*64,0,5,"scene-b"))


if __name__ == "__main__":
    unittest.main()
