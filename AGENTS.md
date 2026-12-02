# AGENTS.md — VAYYMATİK üretim rehberi

Yeni videolarda tek görsel motor pinned Cartoon 3D Short skill (`vayy/cartoon.py`) zorunludur. `docs/cartoon-engine.md` ve upstream SKILL.md kurallarını kullan. Eski V2/V3/Blender görsellerine dönme; yalnız tarihsel teknik fixture korunur. CLAUDE.md ortak bağlam/araç kurallarıdır; başka belgeleri sırf başlangıç için topluca okuma. Bu rehberi yalnız gereken başlık için kullan.

## Üretim
- Kurulum eksikse `./scripts/setup.sh` (pinned paketler, SHA-256 doğrulamalı Piper).
- Yeni video: `topics/<konu>/topic.json` ve `topics/<konu>/cartoon/` özgün TSX sahneleri. Her sahne `type: cartoon`, `props.entry: <dosya>.tsx` olmalı. Eski örneklerden yalnız ses/metadata şemasını al, görselleri alma. `lines`: {vurgu}, {g:altın}, {kelime|okunuş}; duration isteğe bağlı. Sahne: type, start (@satır.word:kelime), transition (cut/fade/blur/zoom/whip/flash/glitch), props. Music: rise/story; sfx sözlüğü vayy/audio/sfx.py.
- `python3 -m vayy stills <konu> 0,60,120` ile temsilî kareleri incele. `python3 -m vayy build <konu>` → gerçek MP4, QA ve metadata. Yatay: <konu>@wide. Aynı çalışma kopyasında sıralı build. Sadece ses değiştiyse audio/remux; ayrı QA için `python3 -m vayy qa <konu>`.
- Teslimde doğrudan indirilebilir MP4, mümkün değilse doğrulanmış erişilebilir CI artifact/indirme bağlantısı + YouTube başlık/açıklama/etiket, TikTok açıklama/hashtag (metadata sohbet içinde); kapak yalnız kullanıcı isterse, altyazı ve teknik dosyalar dahili; erişimi ve QA sonucunu bildir. Sadece yerel dosya yolu teslim değildir.

## Uzun render ve token bütçesi
- `CLAUDE.md` içindeki Uzun render kurallarını uygula: gerçek runner/timeout sınırını baştan doğrula; tek build, tek bitiş/hata olayı; periyodik monitor yenileme, AI polling ve klip başına uyanma yok. Gerekiyorsa süreç düzeyinde takip kullan. Log/exit code/checkpoint diskte; gerçek kesintide aktif iş olmadığını doğrula ve tamamlanmış klipleri koruyarak devam et. Yetersiz runner süresini açıkça bildir. Kalite, FPS, çözünürlük, paralellik, fizik, ses ve QA düşürülmez; yalnız final teslim veya müdahale gerektiren hata bildirilir.

## Kod haritası (ihtiyaç halinde)
- Cartoon 3D: upstream karakter/ink/ışık/kamera/post efektleri, özgün konuya özel dünyalar ve hareket. Final doğal Full HD/30; önizleme dağıtılmaz.
- Kompozit: engine/src/scenes/registry.ts; eski Blender/physics yalnız teknik fixture için.
- Müzik/SFX: vayy/audio/{music,sfx}.py; zaman: vayy/timeline.py; QA: vayy/qa.py; marka: brand/brand.json.
- Mimari: README.md; devam eden iş: PROGRESS.md. Ayrıntılı eski kayıt: docs/archive/PROGRESS-2026-11-28.md ve docs/archive/PROGRESS-main-2026-11-28.md (yalnız tarihsel ihtiyaç).

## Değişmez kalite kuralları
- useCurrentFrame, seeded rng; Three.js useFrame veya wall clock yok. GPU yok varsay (swangle); gerçek GPU varsa açıkça angle seç. Upstream post efektlerini, doğal çözünürlüğü ve deterministik kare hesaplarını koru. Geometrileri yeniden üretme.
- Yeni kullanıcı videolarında yalnız mevcut ElevenLabs/Furkan (Dzgub2SzfGvifooR4JMV); kullanıcı açıkça değiştirmedikçe Piper ve diğer anlatıcılar yasak. Harici MP3 ve provider=external için CLAUDE.md kuralını uygula; eksik/başarısız ses varsa render başlatma. Teknik testler ve tarihsel benchmark'lar korunur; secret yalnız ortam/CI. Başka ücretli API yok. Görsel kaynakları lisanslı/kamu malı veya özgün; prosedürel müzik/SFX. Yeni varlıkları assets/LICENSES.md'ye yaz.
- Kod değişince ilgili testleri ve `cd engine && npx tsc --noEmit` çalıştır; görsel kareleri incele. QA eşiklerini gevşetme. MP4/WAV/build commit etme; main'e yalnız açık kullanıcı izniyle doğrudan push/merge.

## Kalıcı paralel CI standardı
- Bağımsız build, test, lint, QA ve doğrulama görevlerini GitHub Actions matrix/jobs ile izole biçimde paralelleştir. Üst sınır 20 eşzamanlı iş; hesap kotası, macOS limiti, maliyet ve mevcut iş sayısı daha düşükse gerçek sınırı uygula. 20'ye ulaşmak için boş veya tekrarlanan iş oluşturma.
- Önce görev bağımlılıklarını çıkar; paylaşılan mutable veritabanı, imzalama, migration, release, deployment ve yayın işlemlerini gerekli doğrulamalara bağla. Testleri ve kaliteyi azaltma. Matrix için fail-fast: false; sonunda tüm gerekli sonuçları kontrol eden gate kullan. Başarılı işleri gereksiz yeniden çalıştırma.
- Cache anahtarları içerik/lockfile temelli, artifact isimleri benzersiz, runner diskleri izole olsun. GitHub-hosted runner'ları ilgili yazılımın geliştirme, test, derleme ve dağıtım işleri için kullan. Bağımsız içerik üretimi için yetkili ve maliyeti onaylı self-hosted/harici altyapı kullan; otomatik ücretli kapasite açma, kota dolanma veya boş runner tüketme.
- Devam eden işi iptal etme/yeniden başlatma. Yeni değişiklikleri ayrı dalda test et. Main'e alma, production ve imzalama mevcut izin kurallarına bağlıdır. Gerçek CI sonuçları olmadan başarı iddia etme.

- VAYYMATİK üretiminde yetkili ve doğrulanmış render havuzu varsa `docs/cartoon-engine.md` içindeki 20 iş sınırına sahip dağıtık native render + final kompozit + tek mux akışını kullan; batched QA tüm örnekleri korur. Havuz yoksa varmış gibi raporlama; gerçek kapasiteyi kullan. Onaysız ücretli kaynak açma. Tam video hızını gerçek ölçüm olmadan garanti etme.
- Yayın metni için mevcut `yt-viral`, `yt-script` ve görevle ilgili YouTube araştırma/SEO/metadata skill'lerini gerçekten çalıştır/oku, kullanılan kaynakları dahili kaydet; erişilemeyen veya kotası bitmiş skill'i çalıştı diye gösterme. Kullanıcıya sadece MP4 dosyası ve YouTube/TikTok metadata metinlerini sohbet içinde teslim et; ZIP, JSON, log, senaryo, altyazı ve QA belgeleri dahili, kapak yalnız istenirse.

- Kalıcı üretim mimarisi (ayrıntı `docs/cartoon-engine.md`): shard'lar kare sayısı ve ölçülmüş sahne maliyetine göre dengelenir (en çok 20; `VAYY_RENDER_POOL_SIZE` operatör beyanını aşma, kapasiteyi doğrulanmış gibi raporlama). Plate cache anahtarı sahne başına bağımlılık kapanışıdır; bir sahne değişince yalnız o sahne yeniden render edilir. Final kompozit aralıkları içerik anahtarıyla yeniden kullanılır; ses değişimi görüntü aralığını geçersiz kılmaz. Aralıklar yeniden kodlanmadan (stream copy) birleşir, ses bir kez miksle/muxlanır. Layout QA her 3. kareyi (527/1581) batched `renderFrames` ile tarar, shard'lanabilir ve composite ile eşzamanlı koşar; örnek sayısını veya eşiği düşürme. Süre iddiası yalnız gerçek ölçüme dayanır (4 çekirdek, tam video QA: legacy 762,1 sn → 47,3 sn); 20 runner süresi ölçülmedi.
