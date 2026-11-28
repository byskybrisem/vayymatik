# CLAUDE.md — VAYYMATİK

## Çalışma
- Motoru yeniden yazma. Konu verildiğinde araştırma, senaryo, sahne, ses, render, QA ve gerçek teslimi mevcut topic JSON ve motorla tamamla.
- Teknik sohbet Türkçe Caveman: kısa, dolgusuz; kod, hata, sayı, birim ve olumsuzluklar aynen. Ultracave yalnız açık istekle; normal mode ile kapat. Senaryo, seslendirme, altyazı, yayın metni ve dosya içeriği tam ve doğal. Kalite, doğruluk, güvenlik ve testlerden ödün verme.
- Normal video üretiminde varsayılan eforu kullan; Max isteme. Alt ajan yalnız istenirse veya geniş tarama gerçekten gerekirse.
- Tüm depoyu/belgeleri başlangıçta tarama. AGENTS.md yalnız gerekli üretim ayrıntısı, PROGRESS.md yalnız devam eden geliştirme için. README, 3D README, eski konular, arşiv ve referanslardan sadece ilgili bölümü oku. Değişmedikçe tekrar okuma; yalnız gereken skill'i yükle.

## Araçlar
- Yapı sorusu: yerel `graphify query "<soru>" --budget 1500`, explain/path. Grafik yoksa/eskiyse `graphify update .` (yalnız AST, API yok); gerekirse pip install graphifyy. Cloud Graphify, graphify_* MCP, extract ve semantik tarama yok. graphify-out/ git'e girmez.
- Sonuç yetmezse Grep ve dar Read offset/limit. node_modules, build, cache, deliverables, medya ve eski topic/arşivleri gereksiz tarama. Bağımsız okumaları paralelleştir.
- Yeni/değişen API için Context7: resolve-library-id bir kez, dar query-docs; gerekirse web. Bilinen JSON üretimi için gereksiz sorgu yok.
- RTK 1.2.1 kontrolü oturumda bir kez; yoksa scripts/setup-rtk.sh, başarısızsa ham komut. Telemetri kapalı, global hook yok. İzinli komutlar ve ham hata kuralları: docs/rtk-reference.md. Render/ses/QA komutlarına RTK uygulama.
- Uzun render/kurulum logunu eksiksiz dosyada sakla; tekrar tekrar bağlama basma. Seyrek ilerleme ve exit code; hatada ilgili ham logu, gerekirse tamamını oku. QA başarısızlıklarını gizleme.

## Üretim
- Konu: topics/<konu>/topic.json. Var olan sahne kayıtlarını kullan; kod yalnız gerçekten gerekli olduğunda. `python3 -m vayy stills <konu> 0,60,120` → kareleri incele → `python3 -m vayy build <konu>`. Yalnız ses değiştiyse audio/remux; doğrulanmış çıktıları gereksiz üretme.
- Skill: shorts-script-to-scenes, three-scene-builder, remotion-video-creation, render-qa; ilgili olanları kendin çağır, araç yoksa SKILL.md'yi oku. Referansın metnini/karakterini kopyalama.
- Mevcut ElevenLabs hesabı yalnız seslendirme için izinli; Furkan tercih, milyon konusunun kayıtlarını koru. Main harici MP3 seslendirmeyi destekler (vayy/voice.py); Piper yedek. Başka ücretli API yok; anahtar yalnız ortam/CI secret.
- Sahne, kamera, ses, altyazı, kalite kontrolleri ve final render kalitesini koru. Gerçek MP4 veya erişilebilir artifact ve yayın metadata'sını kullanıcıya gönder. Gerçek QA olmadan tamamlandı deme.
- 3D şema: engine/src/three/README.md, 2D: engine/src/scenes/registry.ts. Kod değişirse ilgili testler/tsc. MP4/WAV/build git'e girmez; küçük commit; kullanıcı açıkça istemedikçe main'e doğrudan push/merge veya PR açma.
