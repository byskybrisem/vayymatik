"""Festive music style and the launch-film SFX (snap/party/sparkle/motor/pour/thud)."""
import unittest

import numpy as np

from vayy.audio import dsp, sfx
from vayy.audio.music import compose

SEC = {"hook": 0, "groove": 1.5, "drop": 3.5, "play": 6.0, "lift": 8.0, "party": 9.5, "end": 12.0}


class FestiveAudio(unittest.TestCase):
    def test_music_is_deterministic_and_covers_every_section(self):
        args = dict(hits=[(3.5, "impact"), (6.0, "stab"), (8.0, "boom")], risers=[(3.5, 1.0)], bpm=118, seed=56, style="festive")
        a, b = compose(12.0, SEC, **args), compose(12.0, SEC, **args)
        self.assertEqual(a.shape, (dsp.n_of(12.0), 2))
        self.assertTrue(np.isfinite(a).all())
        np.testing.assert_array_equal(a, b)
        names = list(SEC)
        for k, n in zip(names, names[1:]):
            part = a[dsp.n_of(SEC[k]):dsp.n_of(SEC[n])]
            self.assertGreater(float(np.sqrt((part ** 2).mean())), 0.02, k)

    def test_festive_differs_from_story_dispatch(self):
        with self.assertRaises(KeyError):  # story needs its own eight sections
            compose(12.0, SEC, [], [], style="story")

    def test_new_effects_render_clean(self):
        for kind in ("snap", "party", "sparkle", "motor", "pour", "thud"):
            x = sfx.SFX[kind]()
            self.assertEqual(x.shape[1], 2, kind)
            self.assertTrue(np.isfinite(x).all(), kind)
            self.assertGreater(float(np.abs(x).max()), 0.05, kind)
            self.assertLess(float(np.abs(x).max()), 1.5, kind)
            self.assertLess(float(np.abs(x[:3]).max()), 0.35, kind)
        self.assertEqual(len(sfx.motor(dur=1.7)), dsp.n_of(1.7))


if __name__ == "__main__":
    unittest.main()
