"""Harici ses: tahmini kelime zamanları duyulan kelime başlangıçlarına oturur; eşleşmeyen kelime tahminde kalır."""
import unittest

from vayy.voice import _align_words


def est(*items):
    return [{"text": t, "start": s, "end": e} for t, s, e in items]


class AlignWords(unittest.TestCase):
    def test_matched_words_take_heard_starts(self):
        words = est(("Siz", 0.0, 0.3), ("trene", 0.3, 0.7), ("binmedim.", 0.7, 1.2))
        heard = [{"word": "Siz", "start": 0.05, "end": 0.3}, {"word": "trene", "start": 0.42, "end": 0.7}, {"word": "binmedim", "start": 0.81, "end": 1.2}]
        out = _align_words(words, heard)
        self.assertEqual([w["start"] for w in out], [0.05, 0.42, 0.81])
        self.assertEqual(out[0]["end"], 0.42)  # bir kelimenin bitişi sonrakinin başı
        self.assertGreaterEqual(out[-1]["end"], 1.2)

    def test_unmatched_word_keeps_estimate_and_order_is_monotonic(self):
        words = est(("Bir", 0.0, 0.2), ("garip", 0.2, 0.6), ("kelime", 0.6, 1.0))
        heard = [{"word": "Bir", "start": 0.0, "end": 0.2}, {"word": "kelime", "start": 0.55, "end": 1.0}]
        out = _align_words(words, heard)
        self.assertEqual(out[1]["start"], 0.2)  # eşleşmedi: tahmin
        starts = [w["start"] for w in out]
        self.assertEqual(starts, sorted(starts))
        self.assertTrue(all(b - a >= 0.05 for a, b in zip(starts, starts[1:])))

    def test_no_heard_words_returns_estimate(self):
        words = est(("A", 0.0, 0.5), ("b", 0.5, 1.0))
        out = _align_words(words, [])
        self.assertEqual([(w["start"], w["end"]) for w in out], [(0.0, 0.5), (0.5, 1.0)])

    def test_bounds_keep_words_inside_measured_speech(self):
        words = est(("Siz", 0.2, 0.5), ("trene", 0.5, 0.9), ("bindim.", 0.9, 1.3))
        heard = [{"word": "Siz", "start": 0.08, "end": 0.4}, {"word": "trene", "start": 0.5, "end": 0.9}, {"word": "bindim", "start": 1.4, "end": 1.6}]
        out = _align_words(words, heard, (0.2, 1.3))
        self.assertGreaterEqual(out[0]["start"], 0.2)
        self.assertLessEqual(out[-1]["start"], 1.3 - 0.1)
        self.assertLessEqual(out[-1]["end"], 1.3 + 1e-9)


if __name__ == "__main__":
    unittest.main()
