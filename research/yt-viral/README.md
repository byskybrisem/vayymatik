# yt-viral

Kanal medyanına göre Shorts viral ölçümü. Ham izlenme sayısı kanal büyüklüğünü ölçer; bu araç her videoyu
kendi kanalının benzer Shorts medyanına böler.

```bash
python3 research/yt-viral/yt_viral.py collected.json --min 2.0 --snapshot 2026-11-30
python3 -m unittest discover -s research/yt-viral/tests
```

Girdi: `[{"channel","title","views","url","duration","published","subs"}]` (`subs` ve `published` opsiyonel,
günlük oran için `published` gerekir). Veri toplama dış ve ücretsizdir; bu araç API çağırmaz.

Formüller: `formulas/en.json` (21 İngilizce hook), `formulas/tr.json` (Türkçe başlık/hook kalıpları).
Eşleştirme Türkçe harfleri ASCII'ye katlar (ş/s, ğ/g, ı/i, ç/c, ö/o, ü/u, İ/i).

Metrikler: `view_multiple` (izlenme / baseline medyanı), `daily_multiple` (7 gün ve üstü videolarda günlük izlenme),
`score` (ikisinin geometrik ortalaması), `views_per_sub` (bağlam).
Baseline: en fazla 10 benzer Short; 10'dan az ise güven "düşük"; 4'ten az ise skorlanmaz.
