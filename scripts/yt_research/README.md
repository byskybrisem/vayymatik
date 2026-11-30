# VAYYMATİK ücretsiz viral Shorts araştırma hattı

vidIQ'ya bağlı değil. Ücretli servis yok.

## Katmanlar
1. `search`: `yt-dlp` ile aday Shorts araması (anahtarsız). Çıktı: `research/yt-viral/raw/candidates_YYYYMMDD.jsonl`.
2. `enrich`: aday videonun yayın tarihi, izlenme, abone bilgisi.
   - Anahtar varsa (`YOUTUBE_API_KEY`): YouTube Data API v3 (ücretsiz kota).
   - Yoksa: `yt-dlp` (YouTube bot koruması/429 verebilir; bu durumda durur, uydurmaz).
   - Sonuç `research/yt-viral/cache.json` içinde, tekrar istek atılmaz.
3. `report`: son N gün, abone ≤ eşik, izlenme ≥ eşik, viral oranı (izlenme/abone) ≥ eşik. Çıktı: `research/yt-viral/report_YYYYMMDD.md` + `.json`.

## Kullanım
```
python3 scripts/yt_research/yt_viral.py run
python3 scripts/yt_research/yt_viral.py report --days 30 --max-subs 50000 --min-views 100000 --min-ratio 3
```
Sorgu listesi: `scripts/yt_research/queries.json`.

## Bilinen sınırlar
- Arama sonucu yaşı/detayı vermez; yaş ve abone `enrich` ile gelir.
- Bu container'dan YouTube detay isteği bot koruması ile engelleniyor (2026-11-30 denemesi). Çözüm: `YOUTUBE_API_KEY` ortam değişkeni (secret; repoya yazılmaz) veya kullanıcının izin verdiği çerez.
- Viral oranı = izlenme / abone; abone gizliyse hesaplanmaz ve eşleşmeye girmez.
