import unittest

from vayy.timeline import visual_events


class SceneBeats(unittest.TestCase):
    def test_scene_level_beats_count_as_visual_events(self):
        scenes = [{"from": 0, "dur": 300, "props": {}, "beats": [60, 150]},
                  {"from": 300, "dur": 60, "props": {"beats": [30]}}]
        self.assertLessEqual({0.0, 2.0, 5.0, 10.0, 11.0}, set(visual_events(scenes, 30)))

    def test_scene_without_beats_unchanged(self):
        self.assertEqual(visual_events([{"from": 30, "dur": 30, "props": {}}], 30), [1.0])


if __name__ == "__main__":
    unittest.main()
