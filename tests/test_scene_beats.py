from vayy.timeline import visual_events


def test_scene_level_beats_count_as_visual_events():
    scenes = [{"from": 0, "dur": 300, "props": {}, "beats": [60, 150]},
              {"from": 300, "dur": 60, "props": {"beats": [30]}}]
    ev = visual_events(scenes, 30)
    assert {0.0, 2.0, 5.0, 10.0, 11.0} <= set(ev)


def test_scene_without_beats_unchanged():
    assert visual_events([{"from": 30, "dur": 30, "props": {}}], 30) == [1.0]
