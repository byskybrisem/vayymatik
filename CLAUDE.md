# CLAUDE.md — VAYYMATİK

## Çalışma sözleşmesi
- Motoru yeniden yazma. Mevcut konu JSON'u, sahne kayıtları ve üretim hattını kullan. Kullanıcı sadece konuyu verirse araştırma, senaryo, sahne, ses, render, QA ve gerçek teslimi tamamla.
- Teknik sohbet Türkçe Caveman: kısa, dolgusuz; kod, hata, sayı, birim ve olumsuzlukları aynen koru. Ultracave yalnız açık istekle; normal mode ile kapat. Senaryo, seslendirme, altyazı, yayın metni ve dosya içeriği tam ve doğal olsun. Kalite, doğruluk, güvenlik ve testleri kısaltma.
- Normal video işinde varsayılan düşünme/efor seviyesini kullan; Max isteme. Geniş geliştirme gerekiyorsa kapsamı belirle. Alt ajan yalnız istenirse veya geniş tarama gerçekten gerekirse.
- Başlangıçta tüm depoyu veya belgeleri tarama. `AGENTS.md` yalnız gerekli üretim ayrıntısı için, `PROGRESS.md` yalnız devam eden geliştirme için. README, 3D README, eski konular, arşiv ve referanslar yalnız ilgili bölüm gerektiğinde. Aynı dosyayı değişmedikçe yeniden okuma. Skill'leri görev bazında yükle; hepsini körlemesine çağırma.

## Araçlar ve bağlam
- Yapı sorusu: yerel `graphify query "<soru>" --budget 1500`, explain/path; yoksa/eskiyse kod değişikliğinden sonra `graphify update .` (graphifyy, yalnız AST, API yok). Kurulu değilse pip install graphifyy. Cloud Graphify, graphify_* MCP, extract ve semantik tarama yok. `graphify-out/` git'e girmez.
- Sonuç yetmezse Grep, dar Read offset/limit. Gereksiz node_modules, build, cache, deliverables, medya, eski topic ve arşiv taraması yok. Bağımsız okumaları paralelleştir.
- Yeni/değişen API gerektiğinde Context7: resolve-library-id bir kez, dar query-docs; gerekirse web. Mevcut JSON üretiminde sırf formalite için doküman sorgulama.
- RTK 1.2.1 kontrolü oturumda bir kez; yoksa scripts/setup-rtk.sh (kurulum başarısızsa ham komut). Telemetri kapalı, global hook yok. İzinli komutlar ve ham hata kuralları: docs/production-reference.md#rtk--komut-çıktısı-sıkıştırma-proje-bazlı-hook-yok. Render/ses/QA komutlarında RTK yok.
- Uzun render/kurulum logunu dosyada eksiksiz sakla; bağlama tekrar tekrar basma. Seyrek ilerleme ve son durum/exit code yeterli; başarısızlıkta ilgili ham hata ve çevresini oku, gerekirse tam loga dön. QA raporunu gerçek sonuçtan doğrula. Hata veya başarısız testleri gizleme.

## Üretim ve teslim
- `python3 -m vayy stills <konu> 0,60,120` ile örnek kareleri incele; `python3 -m vayy build <konu>`; yatay V2 için `<konu>@wide`. Aynı çalışma kopyasında build'leri paralel başlatma. Kesilirse aynı komutla mevcut checkpoint/cache üzerinden sürdür; doğrulanmış çıktıları gereksiz üretme. Yalnız ses değiştiyse audio/remux; ayrı QA için `python3 -m vayy qa <konu>`.
- Konu: topics/<konu>/topic.json. Skill: shorts-script-to-scenes (senaryo), three-scene-builder (3D), remotion-video-creation (uygulama), render-qa (kontrol/teslim). Skill aracı yoksa ilgili SKILL.md'yi oku.
- ElevenLabs yalnız seslendirme için izinli, mevcut Furkan profili tercih; milyon konusundaki kayıtları koru. Harici MP3 seslendirme vayy/voice.py içinde desteklenir. Piper ücretsiz yedek; başka ücretli API yok, anahtar yalnız ortam/CI secret.
- Sahne, kamera, fizik, Foley, altyazı ve kalite kontrollerini koru. Örnek kareleri incele; final render ölçeğini düşürme. Gerçek MP4/erişilebilir artifact ve yayın metadata'sını kullanıcıya gönder; QA olmadan tamamlandı deme.
- Blender/3D ayrıntıları gerekirse docs/production-reference.md#blender-kesitleri ve engine/src/three/README.md. Kod değişirse ilgili testler/tsc; git'e MP4/WAV/build koyma. Küçük commit; main'e doğrudan push/merge veya PR yalnız açık kullanıcı isteğiyle.
