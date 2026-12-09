# PROGRESS — VAYYMATİK V2 güncel kontrol noktası (2026-11-28)

Bu kısa kayıt yalnız geliştirmeye devam ederken okunur. Tam geçmiş, kaynaklar, CI ölçümleri ve eski görevler: [V2 arşivi](docs/archive/PROGRESS-2026-11-28.md), [main arşivi](docs/archive/PROGRESS-main-2026-11-28.md). Yeni kayıtlar kısa tutulur; eski ayrıntıları arşivle.

## Mevcut motor
- V2: studio/cinematic-v2 (main ile belge çakışmaları bu dalda giderildi); ana motor Remotion/Three.js + Python ses, timeline, Foley/müzik, FFmpeg, QA. Blender Cycles hibrit klipler, içerik adresli cache, manifest, checkpoint, yatay/dikey build mevcut.
- ElevenLabs/Furkan kayıtları korunur; harici MP3 sağlayıcısı vayy/voice.py, Piper yedek. Topic örnekleri: zirve, redbull, milyon, atolye ve rotor-benchmark. Blender şablonları: rotor-section, fracture, water-baffle, fire-plume, underground-section, factory-bay. Parametrik varlıklar, rig/IK, fizik/Foley olayları mevcut.
- Kullanım: CLAUDE.md, AGENTS.md, docs/production-reference.md. Motoru yeniden kurma; mevcut topic JSON'larını kullan.

## Son kayıtlı kabul sonuçları (kaynak commit 3570ba6)
- Atölye 23 sn, 30 FPS, 690 kare: [dikey 1080×1920](https://github.com/byskybrisem/vayymatik/actions/runs/46167739127/artifacts/15273116073), [yatay 1920×1080](https://github.com/byskybrisem/vayymatik/actions/runs/46167741652/artifacts/15273225447). Her biri QA 23/24, kritik hata yok; isteğe bağlı döngü benzerliği geçmedi. ASR 37/40; medyan altyazı farkı 30,5 ms; 11 Foley olayı AAC'de 0 ms. Bu test Piper kullandı.
- [Altı Blender test klibi](https://github.com/byskybrisem/vayymatik/actions/runs/46139195758/artifacts/15261417159); resmi Blender 4.2.5 LTS ile su/ateş bake'i, sınırlı kırılma ve diğer şablonlar. [Red Bull regresyonu](https://github.com/byskybrisem/vayymatik/actions/runs/46167744526) geçti. Artifact erişimi/süresi yeniden kontrol edilmeli.

## Sınırlar / sonraki adım
- Claude çalışma ortamında doğrudan doğrulanmadı; ihtiyaçta doctor çalıştır. CPU render uzun sürebilir; fotogerçekçilik, genel anatomik çözücü, gerçek çatlak yayılımı doğrulanmış değil; su/ateş benchmark'ları kaba çözünürlükte. Referans karşılaştırması üç videoyla sınırlı.
- Sonraki yeni konu: mevcut motorla üret, örnek kareleri ve gerçek QA'yı kontrol et; kesintide cache/checkpoint kullan. Yeni motor özelliği yalnız gerekirse. Geçmiş işleri tekrar yürütme.

## V2.1 performans dalı

Temel 957b27b. Doğal Full HD teslim kapısı, ayrı Three.js klipleri, Chromium oturumu, fizik ve sahne cache’i ile 34 kayıtlık varlık indeksi eklendi. [Ölçüm yöntemi ve sonuçlar](docs/performance-v2-1.md). Ham günlükler yalnız ilgili build veya CI artifact içindedir.

## 2026-12-09 — 24 Saatte 10 Milyon B1 (`topics/milyon24-b1`)
- Cartoon motoru, Furkan sesi (10 satır + ElevenLabs kelime zaman sidecar'ları), seri kitabı `series/24-saatte-10-milyon/SERIES.md`.
- Motor: `vayy/voice.py` sidecar kelime zamanları; SFX `notify`, `fabric`, `city`; QA için sahne düzeyi `beats`; konu bazlı `qa.duration_range`.
- Final QA GEÇTİ 21/22 (isteğe bağlı döngü benzerliği kaldı). İlk build 4.504 sn (plate 4.181 sn), cache'li yeniden build 215–427 sn.
