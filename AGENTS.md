# AGENTS.md — VAYYMATİK üretim rehberi

Yeni videolarda güncel main tabanlı V2 hibrit motor zorunludur; V1 kullanma. Motoru yeniden yazma, mevcut sistemi genişlet. CLAUDE.md ortak bağlam/araç kurallarıdır; başka belgeleri sırf başlangıç için topluca okuma. Bu rehberi yalnız gereken başlık için kullan.

## Üretim
- Kurulum eksikse `./scripts/setup.sh` (pinned paketler, SHA-256 doğrulamalı Piper).
- Yeni video: `topics/<konu>/topic.json`; yalnız uygun bir örnek seç: zirve (3D), redbull (2D), milyon (ekonomi/harici ses), atolye (V2), rotor-benchmark (Blender). `lines`: {vurgu}, {g:altın}, {kelime|okunuş}; duration isteğe bağlı. Sahne: type, start (@satır.word:kelime), transition (cut/fade/blur/zoom/whip/flash/glitch), props. Music: rise/story; sfx sözlüğü vayy/audio/sfx.py.
- `python3 -m vayy stills <konu> 0,60,120` ile temsilî kareleri incele. `python3 -m vayy build <konu>` → gerçek MP4, QA ve metadata. Yatay: <konu>@wide. Aynı çalışma kopyasında sıralı build. Sadece ses değiştiyse audio/remux; ayrı QA için `python3 -m vayy qa <konu>`.
- Teslimde doğrudan indirilebilir MP4, mümkün değilse doğrulanmış erişilebilir CI artifact/indirme bağlantısı + YouTube başlık/açıklama/etiket, TikTok açıklama/hashtag, kapak, altyazı; erişimi ve QA sonucunu bildir. Sadece yerel dosya yolu teslim değildir.

## Uzun render ve token bütçesi
- `CLAUDE.md` içindeki Uzun render kurallarını uygula: gerçek runner/timeout sınırını baştan doğrula; tek build, tek bitiş/hata olayı; periyodik monitor yenileme, AI polling ve klip başına uyanma yok. Gerekiyorsa süreç düzeyinde takip kullan. Log/exit code/checkpoint diskte; gerçek kesintide aktif iş olmadığını doğrula ve tamamlanmış klipleri koruyarak devam et. Yetersiz runner süresini açıkça bildir. Kalite, FPS, çözünürlük, paralellik, fizik, ses ve QA düşürülmez; yalnız final teslim veya müdahale gerektiren hata bildirilir.

## Kod haritası (ihtiyaç halinde)
- 3D: find_asset ile kind/template ve parametreleri seç. Final doğal Full HD/30; önizleme dağıtılmaz.
- 2D: engine/src/scenes/registry.ts; Blender/physics: vayy/studio/ ve docs/production-reference.md#blender-kesitleri.
- Müzik/SFX: vayy/audio/{music,sfx}.py; zaman: vayy/timeline.py; QA: vayy/qa.py; marka: brand/brand.json.
- Mimari: README.md; devam eden iş: PROGRESS.md. Ayrıntılı eski kayıt: docs/archive/PROGRESS-2026-11-28.md ve docs/archive/PROGRESS-main-2026-11-28.md (yalnız tarihsel ihtiyaç).

## Değişmez kalite kuralları
- useCurrentFrame, seeded rng; Three.js useFrame veya wall clock yok. GPU yok varsay (swangle), en fazla iki gölgeli ışık, ışık sayısı sabit, geometriler useMemo/modül düzeyi.
- Yeni kullanıcı videolarında yalnız mevcut ElevenLabs/Furkan (Dzgub2SzfGvifooR4JMV); kullanıcı açıkça değiştirmedikçe Piper ve diğer anlatıcılar yasak. Harici MP3 ve provider=external için CLAUDE.md kuralını uygula; eksik/başarısız ses varsa render başlatma. Teknik testler ve tarihsel benchmark'lar korunur; secret yalnız ortam/CI. Başka ücretli API yok. Görsel kaynakları lisanslı/kamu malı veya özgün; prosedürel müzik/SFX. Yeni varlıkları assets/LICENSES.md'ye yaz.
- Kod değişince ilgili testleri ve `cd engine && npx tsc --noEmit` çalıştır; görsel kareleri incele. QA eşiklerini gevşetme. MP4/WAV/build commit etme; main'e yalnız açık kullanıcı izniyle doğrudan push/merge.
