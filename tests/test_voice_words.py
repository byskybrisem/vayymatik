"""ElevenLabs word-timing sidecars for external voice lines and the notify/fabric/city SFX."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

from vayy import voice
from vayy.audio import sfx
from vayy.audio.dsp import SR
from vayy.markup import parse_line


class SidecarWords(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.mp3 = Path(self.tmp.name) / "hook.mp3"
        self.mp3.write_bytes(b"x")
        self.parsed = parse_line("Sabah uyandığında {g:on milyon} lira.")

    def tearDown(self):
        self.tmp.cleanup()

    def sidecar(self, words):
        self.mp3.with_suffix(".words.json").write_text(json.dumps({"words": words}), encoding="utf-8")

    def spoken(self, starts=(0.1, 0.5, 1.2, 1.5, 1.9)):
        return [{"text": w, "start": s, "end": s + 0.3} for w, s in zip(self.parsed.spoken, starts)]

    def test_matching_sidecar_wins(self):
        self.sidecar(self.spoken())
        words = voice._sidecar_words(self.mp3, self.parsed)
        self.assertEqual([w["start"] for w in words], [0.1, 0.5, 1.2, 1.5, 1.9])
        self.assertEqual([w["text"] for w in words], self.parsed.spoken)

    def test_missing_or_mismatching_sidecar_falls_back(self):
        self.assertIsNone(voice._sidecar_words(self.mp3, self.parsed))
        self.sidecar(self.spoken()[:-1])
        self.assertIsNone(voice._sidecar_words(self.mp3, self.parsed))
        bad = self.spoken()
        bad[1]["text"] = "yanlış"
        self.sidecar(bad)
        self.assertIsNone(voice._sidecar_words(self.mp3, self.parsed))
        self.mp3.with_suffix(".words.json").write_text("{not json")
        self.assertIsNone(voice._sidecar_words(self.mp3, self.parsed))

    def test_external_line_uses_sidecar_and_keeps_estimate_otherwise(self):
        audio = (0.3 * np.sin(np.linspace(0, 400, 48000))).astype(np.float32)
        with mock.patch("subprocess.run"), mock.patch.object(voice.sf, "read", return_value=(audio, 48000)):
            estimate = voice._external_line(self.mp3, self.parsed)[1]
            self.sidecar(self.spoken())
            real = voice._external_line(self.mp3, self.parsed)[1]
        self.assertEqual(real[2]["start"], 1.2)
        self.assertNotEqual([w["start"] for w in estimate], [w["start"] for w in real])


class NewSfx(unittest.TestCase):
    def test_shapes_and_determinism(self):
        for fn, kw, dur in ((sfx.notify, {}, 0.35), (sfx.fabric, {"dur": 1.4}, 1.4), (sfx.city, {"dur": 3.0}, 3.0)):
            a, b = fn(**kw), fn(**kw)
            self.assertEqual(a.ndim, 2)
            self.assertEqual(a.shape[1], 2)
            self.assertLessEqual(abs(len(a) - int(dur * SR)), int(0.05 * SR) + 1)
            self.assertTrue(np.array_equal(a, b))
            self.assertTrue(np.isfinite(a).all())
            self.assertGreater(float(np.abs(a).max()), 0.01)
            self.assertLess(float(np.abs(a).max()), 1.5)

    def test_city_fades_at_edges(self):
        x = sfx.city(dur=3.0)
        self.assertLess(float(np.abs(x[:50]).max()), 0.01 + 0.02 * float(np.abs(x).max()))
        self.assertLess(float(np.abs(x[-50:]).max()), 0.02 * float(np.abs(x).max()) + 0.01)

    def test_registered_and_rendered(self):
        for kind in ("notify", "fabric", "city"):
            self.assertIn(kind, sfx.SFX)
        events = [{"type": "notify", "t": 0.1}, {"type": "fabric", "t": 0.5, "dur": 0.8}, {"type": "city", "t": 0.0, "dur": 1.5, "gain": -12}]
        out = sfx.render_sfx(events, 2.5)
        self.assertEqual(out.shape, (int(2.5 * SR), 2))
        self.assertGreater(float(np.abs(out).max()), 0.01)


if __name__ == "__main__":
    unittest.main()
