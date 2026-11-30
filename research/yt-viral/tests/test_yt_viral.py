import datetime as dt
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import yt_viral as yv  # noqa: E402

SNAP = dt.date(2026, 11, 30)


def video(i, views, days_ago=100, duration=45, channel="A", title=None, url=None):
    return {
        "channel": channel,
        "title": title or f"Video {i}",
        "views": views,
        "url": url or f"{channel}-{i}",
        "duration": duration,
        "published": (SNAP - dt.timedelta(days=days_ago)).isoformat(),
    }


class FoldTests(unittest.TestCase):
    def test_turkish_capitals_fold(self):
        self.assertEqual(yv.fold("İNANILMAZ"), "inanilmaz")
        self.assertEqual(yv.fold("ŞOK Edici"), "sok edici")
        self.assertEqual(yv.fold("ÇÖĞÜ ı"), "cogu i")

    def test_apostrophe_normalised(self):
        self.assertEqual(yv.fold("you’re"), "you're")


class ClassifyTests(unittest.TestCase):
    def setUp(self):
        self.f = yv.load_formulas()

    def cls(self, t):
        return yv.classify(t, self.f)

    def test_turkish_shock_with_and_without_diacritics(self):
        self.assertEqual(self.cls("Şok edici gerçek!"), "Şok Edici Gerçek")
        self.assertEqual(self.cls("sok edici gercek"), "Şok Edici Gerçek")

    def test_turkish_formulas(self):
        self.assertEqual(self.cls("Dünya dönmeyi bıraksa ne olurdu?"), "Ne Olurdu?")
        self.assertEqual(self.cls("Uçaklar nasıl çalışır"), "Nasıl Çalışır?")
        self.assertEqual(self.cls("Bir hafta boyunca roket denedim"), "Ben Denedim")
        self.assertEqual(self.cls("Kimse anlatmaz bunu"), "Kimse Anlatmaz")
        self.assertEqual(self.cls("30 saniyede Ay"), "Zaman Baskısı")
        self.assertEqual(self.cls("Evrendeki en soğuk yer"), "En Üstünlük")

    def test_turkish_wins_tie_over_generic_english(self):
        self.assertEqual(self.cls("30 saniyede Ay"), "Zaman Baskısı")

    def test_english_formulas_kept(self):
        self.assertEqual(self.cls("You're doing this wrong"), "The Mistake")
        self.assertEqual(self.cls("I tried it for 30 days"), "I Tried It")

    def test_unclassified(self):
        self.assertEqual(self.cls("Mars"), yv.UNCLASSIFIED)

    def test_fold_applies_to_english_too(self):
        self.assertEqual(self.cls("EVERYONE SAYS this is WRONG"), "Contrarian Flip")


class AnalyseTests(unittest.TestCase):
    def test_outlier_is_multiple_of_channel_median_excluding_itself(self):
        rows = [video(i, 30000, days_ago=10 * i) for i in range(1, 11)]
        rows.append(video(99, 400000, days_ago=5, title="Uzay hakkında şok eden gerçek", url="hit"))
        results, skipped = yv.analyse(rows, SNAP, formulas=yv.load_formulas())
        hit = next(r for r in results if r["url"] == "hit")
        self.assertEqual(hit["baseline_median"], 30000)  # kendisi medyana girmiyor
        self.assertEqual(hit["baseline_n"], 10)
        self.assertEqual(hit["confidence"], "yüksek")
        self.assertAlmostEqual(hit["view_multiple"], 13.33, places=2)
        self.assertEqual(hit["formula"], "Şok Edici Gerçek")

    def test_baseline_capped_at_ten_nearest_in_time(self):
        rows = [video(i, 1000 * i, days_ago=i) for i in range(1, 16)]
        target = video(0, 5000, days_ago=0, url="t")
        rows.append(target)
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        t = next(r for r in results if r["url"] == "t")
        self.assertEqual(t["baseline_n"], 10)

    def test_thin_channel_skipped_not_scored(self):
        rows = [video(i, 1000) for i in range(1, 4)]
        results, skipped = yv.analyse(rows, SNAP, formulas=[])
        self.assertEqual(results, [])
        self.assertEqual(len(skipped), 3)
        self.assertIn("en az 4", skipped[0]["reason"])

    def test_shorts_compared_only_to_shorts(self):
        rows = [video(i, 1000, duration=40) for i in range(1, 6)]
        rows += [video(i + 10, 900000, duration=600, url=f"long{i}") for i in range(4)]
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        shorts = [r for r in results if r["kind"] == "short"]
        self.assertTrue(all(r["baseline_median"] == 1000 for r in shorts))

    def test_unknown_duration_skipped(self):
        rows = [video(i, 1000) for i in range(1, 6)]
        rows.append({"channel": "A", "title": "x", "views": 5, "url": "nod", "published": None})
        _, skipped = yv.analyse(rows, SNAP, formulas=[])
        self.assertTrue(any(s["reason"] == "süre yok" for s in skipped))

    def test_early_video_has_no_daily_multiple(self):
        rows = [video(i, 10000, days_ago=200) for i in range(1, 6)]
        rows.append(video(50, 12000, days_ago=2, url="new"))
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        r = next(x for x in results if x["url"] == "new")
        self.assertTrue(r["early"])
        self.assertIsNone(r["daily_multiple"])
        self.assertEqual(r["score"], r["view_multiple"])

    def test_daily_multiple_for_mature_video(self):
        rows = [video(i, 10000, days_ago=200) for i in range(1, 6)]
        rows.append(video(50, 12000, days_ago=20, url="mature"))
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        r = next(x for x in results if x["url"] == "mature")
        self.assertFalse(r["early"])
        # 12000/20 günlük = 600; baseline 10000/200 = 50 -> 12x
        self.assertAlmostEqual(r["daily_multiple"], 12.0, places=1)

    def test_views_per_sub_context(self):
        rows = [video(i, 1000) for i in range(1, 6)]
        rows.append(dict(video(9, 5000, url="s"), subs=10000))
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        r = next(x for x in results if x["url"] == "s")
        self.assertEqual(r["views_per_sub"], 0.5)

    def test_low_confidence_flag_under_ten(self):
        rows = [video(i, 1000) for i in range(1, 7)]
        rows.append(video(9, 9000, url="low"))
        results, _ = yv.analyse(rows, SNAP, formulas=[])
        r = next(x for x in results if x["url"] == "low")
        self.assertEqual(r["confidence"], "düşük")


class CliTests(unittest.TestCase):
    def test_cli_json_roundtrip(self):
        import tempfile
        rows = [video(i, 30000) for i in range(1, 11)]
        rows.append(video(99, 400000, url="hit", title="Şok edici"))
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.json")
            with open(p, "w", encoding="utf-8") as fh:
                json.dump(rows, fh)
            import io
            from contextlib import redirect_stdout
            buf = io.StringIO()
            with redirect_stdout(buf):
                yv.main([p, "--json", "--snapshot", SNAP.isoformat(), "--min", "2"])
            data = json.loads(buf.getvalue())
            self.assertEqual(data["outliers"][0]["url"], "hit")


if __name__ == "__main__":
    unittest.main()
