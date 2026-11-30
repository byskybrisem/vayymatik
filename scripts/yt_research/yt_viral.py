#!/usr/bin/env python3
"""VAYYMATİK ücretsiz viral Shorts araştırma hattı (vidIQ'ya bağımlı değil).

Katmanlar:
  1. search  : yt-dlp ytsearchdate ile aday Shorts (API anahtarı yok).
  2. enrich  : aday video detayları (yayın tarihi, izlenme, abone). yt-dlp ile;
               YOUTUBE_API_KEY tanımlıysa YouTube Data API v3 (ücretsiz kota) kullanılır.
  3. report  : viral oranı hesapla, düşük abonelikli yüksek izlenmeli olanları filtrele,
               research/yt-viral/ altına Markdown + JSON yaz.

Not: ytsearchdate bu yt-dlp sürümünde yok; ytsearch kullanılır, yaş enrich aşamasında hesaplanır.

Kullanım:
  python3 scripts/yt_research/yt_viral.py search  [--config scripts/yt_research/queries.json]
  python3 scripts/yt_research/yt_viral.py enrich
  python3 scripts/yt_research/yt_viral.py report  [--max-subs 50000 --min-views 100000 --days 30]
  python3 scripts/yt_research/yt_viral.py run     (üçü birden)

Veri uydurma yok: alan alınamazsa null kalır ve raporda "veri yok" işaretlenir.
"""
import argparse, datetime as dt, json, os, subprocess, sys, time, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "research" / "yt-viral"
RAW = OUT / "raw"
CACHE = OUT / "cache.json"          # video_id -> enriched metadata (tekrar istek atmaz)
DEFAULT_QUERIES = HERE / "queries.json"
NOW = dt.datetime.now(dt.timezone.utc)


def load_json(p, default):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(p, data):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    Path(p).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


# ---------- 1. SEARCH (yt-dlp, anahtarsız) ----------
def cmd_search(args):
    cfg = load_json(args.config, {})
    queries = cfg.get("queries", [])
    per_query = cfg.get("per_query", 40)
    RAW.mkdir(parents=True, exist_ok=True)
    stamp = NOW.strftime("%Y%m%d")
    out_path = RAW / f"candidates_{stamp}.jsonl"
    seen, rows = set(), []
    for q in queries:
        cmd = ["yt-dlp", "--flat-playlist", "--dump-json", "--no-warnings",
               f"ytsearch{per_query}:{q}"]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        except subprocess.TimeoutExpired:
            print(f"[search] zaman aşımı: {q}", file=sys.stderr); continue
        for line in r.stdout.splitlines():
            try:
                d = json.loads(line)
            except json.JSONDecodeError:
                continue
            vid = d.get("id")
            if not vid or vid in seen:
                continue
            seen.add(vid)
            rows.append({"id": vid, "title": d.get("title"), "channel": d.get("channel"),
                         "channel_id": d.get("channel_id"), "duration": d.get("duration"),
                         "view_count_search": d.get("view_count"), "query": q,
                         "url": f"https://www.youtube.com/shorts/{vid}"})
    with out_path.open("w", encoding="utf-8") as f:
        for r_ in rows:
            f.write(json.dumps(r_, ensure_ascii=False) + "\n")
    print(f"[search] {len(rows)} benzersiz aday -> {out_path}")


def latest_candidates():
    files = sorted(RAW.glob("candidates_*.jsonl"))
    if not files:
        return []
    rows = []
    for line in files[-1].read_text(encoding="utf-8").splitlines():
        if line.strip():
            rows.append(json.loads(line))
    return rows


# ---------- 2. ENRICH (yayın tarihi, izlenme, abone) ----------
def api_video_chan(ids, key):
    """YouTube Data API v3: videos + channels. Kota: videos.list=1, channels.list=1 birim."""
    base = "https://www.googleapis.com/youtube/v3"
    out = {}
    for i in range(0, len(ids), 50):
        chunk = ids[i:i + 50]
        q = urllib.parse.urlencode({"part": "snippet,statistics,contentDetails",
                                    "id": ",".join(chunk), "key": key})
        vids = json.load(urllib.request.urlopen(f"{base}/videos?{q}", timeout=30))
        chans = {}
        cids = list({v["snippet"]["channelId"] for v in vids.get("items", [])})
        for j in range(0, len(cids), 50):
            cq = urllib.parse.urlencode({"part": "statistics,snippet", "id": ",".join(cids[j:j + 50]),
                                         "key": key})
            c = json.load(urllib.request.urlopen(f"{base}/channels?{cq}", timeout=30))
            for it in c.get("items", []):
                st = it["statistics"]
                chans[it["id"]] = {"subs": int(st["subscriberCount"]) if not st.get("hiddenSubscriberCount") else None,
                                   "hidden": bool(st.get("hiddenSubscriberCount"))}
        for v in vids.get("items", []):
            s, cs, ch = v["snippet"], v.get("statistics", {}), chans.get(v["snippet"]["channelId"], {})
            out[v["id"]] = {"published": s["publishedAt"], "views": int(cs.get("viewCount", 0)),
                            "likes": int(cs.get("likeCount", 0)) if "likeCount" in cs else None,
                            "subs": ch.get("subs"), "subs_hidden": ch.get("hidden"),
                            "duration_iso": v["contentDetails"]["duration"],
                            "source": "youtube_data_api_v3"}
    return out


def ytdlp_one(vid):
    """Anahtarsız yol: tek video yt-dlp metadata. YouTube bot/429 verirse None + hata."""
    cmd = ["yt-dlp", "--skip-download", "--dump-json", "--no-warnings",
           f"https://www.youtube.com/watch?v={vid}"]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if r.returncode != 0 or not r.stdout.strip():
        return None, (r.stderr.strip().splitlines() or ["bilinmeyen hata"])[-1][:200]
    d = json.loads(r.stdout.splitlines()[0])
    up = d.get("upload_date")
    return {"published": f"{up[:4]}-{up[4:6]}-{up[6:]}" if up else None,
            "views": d.get("view_count"), "likes": d.get("like_count"),
            "subs": d.get("channel_follower_count"), "subs_hidden": None,
            "duration_iso": d.get("duration"), "source": "yt-dlp"}, None


def cmd_enrich(args):
    cache = load_json(CACHE, {})
    cands = latest_candidates()
    todo = [c["id"] for c in cands if c["id"] not in cache]
    key = os.environ.get("YOUTUBE_API_KEY")
    if key and todo:
        try:
            got = api_video_chan(todo, key)
            cache.update(got)
            print(f"[enrich] API ile {len(got)} video")
            todo = [t for t in todo if t not in got]
        except Exception as e:  # API hatası -> yt-dlp yoluna düş
            print(f"[enrich] API hatası: {e}; yt-dlp'ye geçiliyor", file=sys.stderr)
    blocked = 0
    for vid in todo:
        if blocked >= 3:
            print("[enrich] üst üste 3 engel: duruyorum (rate limit/bot koruması)", file=sys.stderr)
            break
        try:
            meta, err = ytdlp_one(vid)
        except subprocess.TimeoutExpired:
            meta, err = None, "zaman aşımı"
        if meta:
            cache[vid] = meta; blocked = 0
        else:
            blocked += 1
            print(f"[enrich] {vid}: {err}", file=sys.stderr)
        time.sleep(args.sleep)
        save_json(CACHE, cache)
    save_json(CACHE, cache)
    print(f"[enrich] cache: {len(cache)} video")


# ---------- 3. REPORT ----------
def parse_iso_dur(d):
    if not d:
        return None
    if isinstance(d, (int, float)):
        return float(d)
    import re
    m = re.match(r"PT(?:(\d+)M)?(?:(\d+)S)?", d)
    return (int(m.group(1) or 0) * 60 + int(m.group(2) or 0)) if m else None


def cmd_report(args):
    cache = load_json(CACHE, {})
    cands = latest_candidates()
    rows, missing = [], 0
    for c in cands:
        m = cache.get(c["id"])
        if not m or not m.get("published"):
            missing += 1
            continue
        pub = dt.datetime.fromisoformat(m["published"].replace("Z", "+00:00"))
        if pub.tzinfo is None:
            pub = pub.replace(tzinfo=dt.timezone.utc)
        age_days = max((NOW - pub).total_seconds() / 86400, 0.04)
        views = m.get("views") or 0
        subs = m.get("subs")
        dur = parse_iso_dur(m.get("duration_iso"))
        if age_days > args.days:
            continue
        vph = views / (age_days * 24)
        ratio = (views / subs) if subs else None   # viral oranı: izlenme / abone
        row = {**c, "published": m["published"], "age_days": round(age_days, 1), "views": views,
               "subs": subs, "subs_hidden": m.get("subs_hidden"), "views_per_hour": round(vph, 1),
               "viral_ratio": round(ratio, 2) if ratio is not None else None,
               "duration_s": dur, "data_source": m.get("source")}
        rows.append(row)
    hit = [r for r in rows if r["subs"] is not None and r["subs"] <= args.max_subs
           and r["views"] >= args.min_views and r["viral_ratio"] and r["viral_ratio"] >= args.min_ratio]
    hit.sort(key=lambda r: r["viral_ratio"], reverse=True)
    stamp = NOW.strftime("%Y%m%d")
    OUT.mkdir(parents=True, exist_ok=True)
    save_json(OUT / f"report_{stamp}.json", {"generated": NOW.isoformat(), "params": vars(args),
                                             "candidates": len(cands), "enriched_in_window": len(rows),
                                             "missing_metadata": missing, "hits": hit})
    lines = [f"# VAYYMATİK viral Shorts raporu — {NOW.date()}", "",
             f"- Aday: {len(cands)} · Son {args.days} gün ve detayı alınmış: {len(rows)} · Eksik detay: {missing}",
             f"- Eşik: abone ≤ {args.max_subs:,}, izlenme ≥ {args.min_views:,}, viral oranı ≥ {args.min_ratio} (izlenme/abone)",
             "", "| # | Başlık | Kanal | Yayın | Gün | İzlenme | Abone | Viral oranı | Saat başı | Kaynak |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    for i, r in enumerate(hit, 1):
        lines.append(f"| {i} | [{(r['title'] or '')[:70]}]({r['url']}) | {r['channel']} | {r['published']} | "
                     f"{r['age_days']} | {r['views']:,} | {r['subs']:,} | {r['viral_ratio']} | {r['views_per_hour']} | {r['data_source']} |")
    if not hit:
        lines.append("\nEşiği geçen video yok veya detay verisi eksik. Veri uydurulmadı.")
    if missing:
        lines.append(f"\nNot: {missing} adayın detayı alınamadı (YouTube engeli/eksik veri); bunlar raporda yok sayıldı.")
    (OUT / f"report_{stamp}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[report] {len(hit)} eşleşme -> {OUT / f'report_{stamp}.md'}")


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search"); s.add_argument("--config", default=str(DEFAULT_QUERIES))
    e = sub.add_parser("enrich"); e.add_argument("--sleep", type=float, default=4.0)
    r = sub.add_parser("report")
    r.add_argument("--days", type=int, default=30)
    r.add_argument("--max-subs", type=int, default=50000)
    r.add_argument("--min-views", type=int, default=100000)
    r.add_argument("--min-ratio", type=float, default=3.0)
    a = sub.add_parser("run"); a.add_argument("--config", default=str(DEFAULT_QUERIES))
    a.add_argument("--sleep", type=float, default=4.0)
    a.add_argument("--days", type=int, default=30); a.add_argument("--max-subs", type=int, default=50000)
    a.add_argument("--min-views", type=int, default=100000); a.add_argument("--min-ratio", type=float, default=3.0)
    args = p.parse_args()
    if args.cmd == "search":
        cmd_search(args)
    elif args.cmd == "enrich":
        cmd_enrich(args)
    elif args.cmd == "report":
        cmd_report(args)
    else:
        cmd_search(args); cmd_enrich(args); cmd_report(args)


if __name__ == "__main__":
    main()
