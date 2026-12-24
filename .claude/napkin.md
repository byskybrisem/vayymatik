# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-11-30] Viral ölçümünde test çalıştır**
   Do instead: `python3 -m unittest discover -s research/yt-viral/tests` çalışmadan commit etme.
2. **[2026-12-24] ElevenLabs hizalaması ilk kelimeyi 0,00 sn yazar, ses 20–90 ms sonra başlar**
   Do instead: `<satır>.words.json` ilk kelime `start` değerini ölçülen ses başlangıcına çek, aynı farkı `lead_in`/`pause_after` alanına ekle (ses yerinde kalır).
3. **[2026-12-24] Sahne başlığı üst şeritteyse marka ve uyarı etiketi üstüne biner**
   Do instead: konuya `"overlay": {"tagsTop": 1346, "vignette": 0.16}` ekle; `sources` öğelerinde `claim`, `title`, `url`, `accessed` zorunlu.

## Domain Behavior Guardrails
1. **[2026-11-30] Formül eşitliği dil sırasıyla kırılır**
   Do instead: Türkçe kanal için `--lang tr` (varsayılan); İngilizce generic kalıplar (`^\d+ \w+`) Türkçe başlığı çalar.
2. **[2026-11-30] Yeni videoda günlük izlenme şişer**
   Do instead: 7 günden yeni videoda günlük oranı kullanma; yalnız görünüm oranını raporla.
3. **[2026-11-30] Medyan hesabında hedef video hariç tutulur**
   Do instead: baseline'a değerlendirilen videoyu hiçbir zaman ekleme; en fazla 10 en yakın tarihli benzer Short kullan.

## User Directives
1. **[2026-11-30] Ücretli API yok, video üretme yok**
   Do instead: yt-viral yalnız toplanmış JSON'u okur ve ölçer; render/üretim yapma.
