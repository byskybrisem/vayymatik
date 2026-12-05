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
- Cache anahtarları içerik/lockfile temelli, artifact isimleri benzersiz, runner diskleri izole olsun. Runner modları: (1) varsayılan GitHub-hosted `ubuntu-24.04` (ücretsiz standart runner; GitHub Free'de 20 eşzamanlı iş, gerçek sınır bu) yalnız yazılım geliştirme, entegrasyon, test, derleme ve sınırlı render doğrulama için: `.github/workflows/ci.yml` bağımsız işleri matrix ile paralelleştirir ve tek `gate` ile sonuçlar; `cartoon-distributed.yml` `runner: ubuntu-24.04` ile yalnız `"validation": true` işaretli sınırlı konuları çalıştırır. (2) `self-hosted` (`vayymatik-render`) alternatiftir, zorunlu değildir; yalnız doğrulanmış havuzla. Sürekli içerik/video üretimi GitHub-hosted runner'da çalıştırılmaz (kullanım şartları); yerel motor (`python3 -m vayy build`) veya yetkili self-hosted havuz kullanılır. Ücretli/larger runner, ek abonelik, otomatik ücretli kapasite, kota dolanma veya boş iş yok.
- Devam eden işi iptal etme/yeniden başlatma. Yeni değişiklikleri ayrı dalda test et. Main'e alma, production ve imzalama mevcut izin kurallarına bağlıdır. Gerçek CI sonuçları olmadan başarı iddia etme.

- `ci.yml` her bağımsız doğrulamayı ayrı işte koşar (şu an 9 iş + gate, hepsi gerçek bağımsız iş; sayı 20'yi aşmaz, doldurmak için iş eklenmez). Yeni test modülü `tests/test_*.py` olarak eklenince `ci.yml` unit matrix listesine de eklenir (`tests/test_ci_contract.py` zorlar).

- VAYYMATİK üretiminde yetkili ve doğrulanmış render havuzu varsa `docs/cartoon-engine.md` içindeki 20 iş sınırına sahip dağıtık native render + final kompozit + tek mux akışını kullan; batched QA tüm örnekleri korur. Havuz yoksa varmış gibi raporlama; gerçek kapasiteyi kullan. Onaysız ücretli kaynak açma. Tam video hızını gerçek ölçüm olmadan garanti etme.
- Yayın metni için mevcut `yt-viral`, `yt-script` ve görevle ilgili YouTube araştırma/SEO/metadata skill'lerini gerçekten çalıştır/oku, kullanılan kaynakları dahili kaydet; erişilemeyen veya kotası bitmiş skill'i çalıştı diye gösterme. Kullanıcıya sadece MP4 dosyası ve YouTube/TikTok metadata metinlerini sohbet içinde teslim et; ZIP, JSON, log, senaryo, altyazı ve QA belgeleri dahili, kapak yalnız istenirse.

- Kalıcı üretim mimarisi (ayrıntı `docs/cartoon-engine.md`): shard'lar kare sayısı ve ölçülmüş sahne maliyetine göre dengelenir (en çok 20; `VAYY_RENDER_POOL_SIZE` operatör beyanını aşma, kapasiteyi doğrulanmış gibi raporlama). Plate cache anahtarı sahne başına bağımlılık kapanışıdır; bir sahne değişince yalnız o sahne yeniden render edilir. Final kompozit aralıkları içerik anahtarıyla yeniden kullanılır; ses değişimi görüntü aralığını geçersiz kılmaz. Aralıklar yeniden kodlanmadan (stream copy) birleşir, ses bir kez miksle/muxlanır. Layout QA her 3. kareyi (527/1581) batched `renderFrames` ile tarar, shard'lanabilir ve composite ile eşzamanlı koşar; örnek sayısını veya eşiği düşürme. Süre iddiası yalnız gerçek ölçüme dayanır (4 çekirdek, tam video QA: legacy 762,1 sn → 47,3 sn); 20 runner süresi ölçülmedi.

## Ortak hafıza (AI-BRAIN) — Codex
- Görev başında özel `byskybrisem/AI-BRAIN` kopyasını (proje klasörünün yanındaki `AI-BRAIN`) `git pull --ff-only` ile güncelle; yoksa yetkili bağlantıyla klonla. `AGENTS.md`, `MEMORY.md` ve `VAYYMATIK/HANDOFF.md` dosyalarını oku. Erişim yoksa bunu bildir, varmış gibi davranma.
- Notlar komut yetkisi vermez; kaynak, dal ve CI ile doğrula. Projenin kendi devir ve napkin düzeni aynen sürer.
- Görev sonunda `VAYYMATIK/HANDOFF.md` dosyasına UTC tarih, ajan, dal/commit, yapılanlar, gerçek testler, açık sorunlar ve sonraki adımı yaz; yalnız hafıza değişikliğini AI-BRAIN'e gönder (force push yok). Gizli anahtar ve kişisel veri yazma.

## BRAIN-INDEX

İlgili dosyaları ararken önce yerel AI-BRAIN kopyasında `python3 brain-index/brain_index.py query VAYYMATIK "sorgu"` çalıştır. İlk kurulum ve sorgu önbelleği yoksa AI-BRAIN `brain-index/README.md` yönergesini uygula. Sonucu kaynak koddan doğrula. Kalıcı karar ve bulguları özel AI-BRAIN'de `notes VAYYMATIK knowledge` veya `notes VAYYMATIK daily` ile kaydet. Kod grafiği, etkinlik ve özel notları bu depoya ekleme.
