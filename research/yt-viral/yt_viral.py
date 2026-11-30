#!/usr/bin/env python3
"""yt_viral.py - Shorts araştırması: her videoyu KENDİ kanalının medyanına göre ölçer.

    python3 research/yt-viral/yt_viral.py collected.json
    python3 research/yt-viral/yt_viral.py collected.json --min 2.0 --snapshot 2026-11-30 --json

Girdi: topladığın videoların listesi. Alanlar:

    [{"channel": "Kanal", "title": "...", "views": 412000, "url": "...",
      "duration": 45, "published": "2026-11-20", "subs": 150000}, ...]

    duration  saniye; <= 60 Short, > 60 uzun video. Bilinmiyorsa video değerlendirilmez.
    published YYYY-MM-DD; günlük izlenme için gerekir.
    subs      kanalın o anki abone sayısı; izlenme/abone oranı için (opsiyonel).

Ölçüm:
  view_multiple   izlenme / kanalın benzer Shorts medyanı
  daily_multiple  günlük izlenme / benzer Shorts'ların günlük izlenme medyanı
  score           view_multiple ve daily_multiple'ın geometrik ortalaması (günlük yoksa view_multiple)
  views_per_sub   izlenme / abone (bağlam; kanal içinde sıralamayı değiştirmez)

Kurallar:
  - Değerlendirilen video kendi medyanına DAHİL EDİLMEZ.
  - Baseline: aynı kanalın aynı türdeki (Short/uzun) en yakın tarihli en fazla 10 videosu.
  - 10'dan az benzer video varsa güven "düşük" işaretlenir; 4'ten az ise hiç skorlanmaz.
  - Formül etiketi başlığa bakar, yorum değil. En çok kalıp tutan kazanır; eşitlikte
    --lang setindeki (varsayılan tr) formül önce gelir.
  - 7 günden yeni videoda günlük oran kullanılmaz (erken izlenme şişirir); skor görünüm oranıdır.
"""
import argparse, datetime as dt, json, math, os, re, statistics, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FORMULA_FILES = [os.path.join(HERE, "formulas", "en.json"), os.path.join(HERE, "formulas", "tr.json")]
SHORT_MAX_SECONDS = 60
BASELINE_IDEAL = 10
BASELINE_MIN = 4
EARLY_DAYS = 7
UNCLASSIFIED = "Unclassified"

# Türkçe harfleri ASCII'ye katlar. İ ve I ayrı ele alınır: İ -> i, I -> i (ı ayrıca katlanır).
TR_FOLD = str.maketrans({"ı": "i", "ş": "s", "ğ": "g", "ç": "c", "ö": "o", "ü": "u", "â": "a", "î": "i", "û": "u"})
APOSTROPHES = str.maketrans({"’": "'", "‘": "'", "`": "'"})


def fold(text):
    """Başlığı karşılaştırma biçimine getirir: Türkçe büyük/küçük harf ve aksan farkını siler."""
    t = (text or "").replace("İ", "i").replace("I", "i").translate(APOSTROPHES)
    return t.lower().translate(TR_FOLD)


def load_formulas(paths=FORMULA_FILES):
    out = []
    for p in paths:
        with open(p, encoding="utf-8") as fh:
            data = json.load(fh)
        for h in data["hooks"]:
            out.append({
                "name": h["name"],
                "lang": data.get("lang", "en"),
                "patterns": [re.compile(x, re.I) for x in h["match"]],
            })
    return out


_FORMULAS = None


def classify(title, formulas=None, lang="tr"):
    """Başlığın formülünü bulur. Eşitlikte `lang` setindeki formül önce gelir (varsayılan Türkçe)."""
    global _FORMULAS
    if formulas is None:
        if _FORMULAS is None:
            _FORMULAS = load_formulas()
        formulas = _FORMULAS
    formulas = sorted(formulas, key=lambda f: f["lang"] != lang)  # sort stabil: sıra korunur
    t = fold(title)
    best, best_name = (0, 0), UNCLASSIFIED
    for f in formulas:
        # Önce kaç kalıp tuttu, eşitlikte daha uzun (özgül) eşleşme, sonra dil sırası kazanır.
        hits = [m.group(0) for m in (p.search(t) for p in f["patterns"]) if m]
        score = (len(hits), sum(len(h) for h in hits))
        if score > best:
            best, best_name = score, f["name"]
    return best_name


def parse_date(s):
    if not s:
        return None
    try:
        return dt.date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def num(v, key):
    try:
        return float(v.get(key) or 0)
    except (TypeError, ValueError):
        return 0.0


def kind(v):
    d = num(v, "duration")
    if d <= 0:
        return "unknown"
    return "short" if d <= SHORT_MAX_SECONDS else "long"


def age_days(published, snapshot):
    if published is None:
        return None
    return max(1, (snapshot - published).days)


def analyse(rows, snapshot, formulas=None, baseline_n=BASELINE_IDEAL, lang="tr"):
    by_channel = {}
    for i, r in enumerate(rows):
        r = dict(r)
        r["_id"] = r.get("url") or f"row{i}"
        r["_kind"] = kind(r)
        r["_date"] = parse_date(r.get("published"))
        by_channel.setdefault(r.get("channel", "?"), []).append(r)

    results, skipped = [], []
    for ch, vids in by_channel.items():
        for v in vids:
            title = v.get("title", "")
            if v["_kind"] == "unknown":
                skipped.append({"channel": ch, "title": title, "reason": "süre yok"})
                continue
            pool = [o for o in vids if o["_id"] != v["_id"] and o["_kind"] == v["_kind"]]
            if len(pool) < BASELINE_MIN:
                skipped.append({"channel": ch, "title": title,
                                "reason": f"{len(pool)} benzer video, en az {BASELINE_MIN} gerek"})
                continue
            # En yakın tarihli baseline; tarih yoksa sıra korunur.
            def closeness(o):
                if v["_date"] and o["_date"]:
                    return abs((o["_date"] - v["_date"]).days)
                return 10 ** 9
            base = sorted(pool, key=closeness)[:baseline_n]

            base_med = statistics.median(num(o, "views") for o in base)
            views = num(v, "views")
            if base_med <= 0:
                skipped.append({"channel": ch, "title": title, "reason": "baseline medyanı 0"})
                continue
            view_mult = views / base_med

            daily_mult = None
            age = age_days(v["_date"], snapshot)
            base_daily = [num(o, "views") / a for o in base
                          if (a := age_days(o["_date"], snapshot)) is not None]
            # Yeni videoda izlenmenin çoğu ilk günlerde gelir; günlük oran şişer, o yüzden kullanılmaz.
            if age is not None and age >= EARLY_DAYS and len(base_daily) >= BASELINE_MIN:
                bd = statistics.median(base_daily)
                if bd > 0:
                    daily_mult = (views / age) / bd

            score = math.sqrt(view_mult * daily_mult) if daily_mult else view_mult
            subs = num(v, "subs")
            results.append({
                "channel": ch,
                "title": title,
                "url": v.get("url", ""),
                "kind": v["_kind"],
                "views": int(views),
                "baseline_median": int(base_med),
                "baseline_n": len(base),
                "confidence": "yüksek" if len(base) >= baseline_n else "düşük",
                "view_multiple": round(view_mult, 2),
                "daily_multiple": round(daily_mult, 2) if daily_mult is not None else None,
                "score": round(score, 2),
                "age_days": age,
                "early": age is not None and age < EARLY_DAYS,
                "views_per_sub": round(views / subs, 4) if subs else None,
                "formula": classify(title, formulas, lang),
            })
    return results, skipped


def report(results, skipped, rows, lo, as_json=False):
    out = [r for r in results if r["score"] >= lo]
    out.sort(key=lambda r: -r["score"])
    if as_json:
        print(json.dumps({"outliers": out, "skipped": skipped}, ensure_ascii=False, indent=1))
        return
    print(f"\n  {len(rows)} video, {len(results)} skorlandı, eşik {lo}x\n")
    for r in out[:25]:
        d = f"{r['daily_multiple']:.2f}x" if r["daily_multiple"] is not None else "  -  "
        flag = " [erken: <7 gün]" if r["early"] else ""
        conf = "" if r["confidence"] == "yüksek" else f" [düşük güven: {r['baseline_n']} baseline]"
        print(f"    skor {r['score']:5.2f}x  görünüm {r['view_multiple']:5.2f}x  günlük {d}  "
              f"{r['views']:>9,} vs {r['baseline_median']:>9,}  {r['channel'][:20]:<20} {r['title'][:50]}{flag}{conf}")
        print(f"            {r['formula']}")
    if not out:
        print("    eşiği geçen yok - daha fazla video topla ya da --min düşür")
    if skipped:
        print(f"\n  atlanan {len(skipped)} video:")
        for s in skipped[:10]:
            print(f"    - {s['channel'][:20]}: {s['reason']}")
    unc = sum(1 for r in results if r["formula"] == UNCLASSIFIED)
    if results:
        print(f"\n  sınıflandırılamayan: {unc}/{len(results)} ({100 * unc // len(results)}%)")
    counts = {}
    for r in out:
        counts[r["formula"]] = counts.get(r["formula"], 0) + 1
    if counts:
        print("\n  eşiği geçenlerde formüller")
        for f, n in sorted(counts.items(), key=lambda x: -x[1]):
            print(f"    {n:2d}x  {f}")
    print()


def main(argv=None):
    p = argparse.ArgumentParser(description="Kanal medyanına göre Shorts viral ölçümü")
    p.add_argument("input")
    p.add_argument("--min", type=float, default=2.0, help="skor eşiği (varsayılan 2.0)")
    p.add_argument("--snapshot", default=None, help="ölçüm tarihi YYYY-MM-DD (varsayılan bugün)")
    p.add_argument("--baseline", type=int, default=BASELINE_IDEAL, help="baseline video sayısı (varsayılan 10)")
    p.add_argument("--lang", default="tr", choices=["tr", "en"], help="eşitlikte öncelikli formül dili")
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    snapshot = parse_date(a.snapshot) or dt.date.today()
    with open(a.input, encoding="utf-8") as fh:
        rows = json.load(fh)
    if isinstance(rows, dict):
        rows = rows.get("videos", [])
    results, skipped = analyse(rows, snapshot, baseline_n=a.baseline, lang=a.lang)
    report(results, skipped, rows, a.min, as_json=a.json)


if __name__ == "__main__":
    main()
