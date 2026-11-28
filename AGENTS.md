# AGENTS.md — VAYYMATİK üretim rehberi

Motoru yeniden yazma; mevcut sistemi genişlet. CLAUDE.md ortak kurallardır. Başlangıçta tüm belgeleri okuma; bu rehberin gereken kısmına bak.

## Üretim
- Kurulum eksikse `./scripts/setup.sh` (pinned paketler, SHA-256 doğrulamalı Piper).
- Yeni video: topics/<konu>/topic.json. Tek uygun örnek: zirve (3D), redbull (2D), milyon (ekonomi/harici ses). lines: {vurgu}, {g:altın}, {kelime|okunuş}; duration isteğe bağlı. Sahne: type, start (@satır.word:kelime), transition (cut/fade/blur/zoom/whip/flash/glitch), props. Music: rise/story; sfx: vayy/audio/sfx.py.
- `python3 -m vayy stills <konu> 0,60,120` ile temsilî karelere bak. `python3 -m vayy build <konu>` ile gerçek MP4, QA ve metadata. Aynı çalışma kopyasında build'leri sıralı çalıştır. Yalnız ses değiştiyse audio/remux; ayrı QA: `python3 -m vayy qa <konu>`.
- MP4 veya doğrulanmış CI artifact + başlık, açıklama, etiket, kapak, altyazı teslim et; erişimi ve QA sonucunu bildir.

## Kod haritası
- 3D: engine/src/three/{objects,env,fx,charts}/, registry.tsx, character/rig.ts (POSES, EXPRESSIONS); şema engine/src/three/README.md.
- 2D: engine/src/scenes/registry.ts; müzik/SFX: vayy/audio/{music,sfx}.py; zaman: vayy/timeline.py; QA: vayy/qa.py; marka: brand/brand.json.
- Mimari: README.md; devam eden geliştirme: PROGRESS.md; eski kayıt: docs/archive/PROGRESS-main-2026-11-28.md (yalnız tarihsel ihtiyaç).

## Kalite
- useCurrentFrame ve seeded rng; Three.js useFrame veya wall clock yok. GPU yok varsay (swangle); en fazla iki gölgeli ışık, sabit ışık sayısı, geometriler useMemo/modül düzeyi.
- ElevenLabs/Furkan harici ses veya Piper. Başka ücretli API yok; secret yalnız ortam/CI. Özgün/kamu malı veya uygun lisanslı görseller, prosedürel müzik/SFX; yeni varlığı assets/LICENSES.md'ye yaz.
- Kod değişince ilgili testler, `cd engine && npx tsc --noEmit` ve görsel kare kontrolü. QA eşiklerini gevşetme. MP4/WAV/build commit etme. Main'e yalnız açık kullanıcı izniyle doğrudan push/merge.
