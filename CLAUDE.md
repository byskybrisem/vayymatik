# CLAUDE.md — VAYYMATİK

## Çalışma sözleşmesi
- Her yeni video için tek görsel üretim motoru `vayy/cartoon.py` ile sabitlenmiş gerçek Cartoon 3D Short skill'idir (MIT; upstream `772f51f425fcc9e17f205d454946efe035134e6f`). `python3 -m vayy.cartoon` ile kur; `.cache/cartoon-upstream/772f51f425fcc9e17f205d454946efe035134e6f/SKILL.md` ve gereken upstream referansları oku. Tüm yeni sahneler `type: cartoon` ve `props.entry` ile özgün konuya özel TSX bileşenleri kullanır. Eski V2/V3/Blender/world3d görsel motoruna geri dönme; eski kod yalnız tarihsel teknik fixture ve mevcut ses, altyazı, compositor, QA/teslim için saklanır. Ayrıntı: `docs/cartoon-engine.md`. Kullanıcı yalnız konuyu verirse araştırma, senaryo, konuya özel sahne kodu, ses, render, QA ve gerçek teslimi tamamla. Orijinal köprü demosunu yeni hikâye yerine kullanma.
- Teknik sohbet Türkçe Caveman: kısa, dolgusuz; kod, hata, sayı, birim ve olumsuzlukları aynen koru. Ultracave yalnız açık istekle; normal mode ile kapat. Senaryo, seslendirme, altyazı, yayın metni ve dosya içeriği tam ve doğal olsun. Kalite, doğruluk, güvenlik ve testleri kısaltma.
- Normal video işinde varsayılan düşünme/efor seviyesini kullan; Max isteme. Geniş geliştirme gerekiyorsa kapsamı belirle. Alt ajan yalnız istenirse veya geniş tarama gerçekten gerekirse.
- Başlangıçta tüm depoyu veya belgeleri tarama. `AGENTS.md` yalnız gerekli üretim ayrıntısı için, `PROGRESS.md` yalnız devam eden geliştirme için. README, 3D README, eski konular, arşiv ve referanslar yalnız ilgili bölüm gerektiğinde. Aynı dosyayı değişmedikçe yeniden okuma. Skill'leri görev bazında yükle; hepsini körlemesine çağırma.

## Araçlar ve bağlam
- Yapı sorusu: yerel `graphify query "<soru>" --budget 1500`, explain/path; yoksa/eskiyse kod değişikliğinden sonra `graphify update .` (graphifyy, yalnız AST, API yok). Kurulu değilse pip install graphifyy. Cloud Graphify, graphify_* MCP, extract ve semantik tarama yok. `graphify-out/` git'e girmez.
- Sonuç yetmezse Grep, dar Read offset/limit. Model kaynakları, texture, render cache ve benchmark logları otomatik bağlama girmez. Bağımsız okumaları paralelleştir.
- Yeni/değişen API gerektiğinde Context7: resolve-library-id bir kez, dar query-docs; gerekirse web. Mevcut JSON üretiminde sırf formalite için doküman sorgulama.
- RTK 1.2.1 kontrolü oturumda bir kez; yoksa scripts/setup-rtk.sh (kurulum başarısızsa ham komut). Telemetri kapalı, global hook yok. İzinli komutlar ve ham hata kuralları: docs/production-reference.md#rtk--komut-çıktısı-sıkıştırma-proje-bazlı-hook-yok. Render/ses/QA komutlarında RTK yok.
- Uzun render/kurulum logunu dosyada eksiksiz sakla; bağlama tekrar tekrar basma. Seyrek ilerleme ve son durum/exit code yeterli; başarısızlıkta ilgili ham hata ve çevresini oku, gerekirse tam loga dön. QA raporunu gerçek sonuçtan doğrula. Hata veya başarısız testleri gizleme.

## Uzun render — düşük token, tam kalite
- Build/render süresini ve gerçek runner/arka plan komutu zaman sınırlarını başlamadan doğrula; gerekiyorsa desteklenen uzun timeout veya kalıcı runner kullan. Monitor süresi ile render süresini karıştırma; arka plan komutunun tek başına sınırsız olduğunu varsayma.
- Her build'i yalnız bir kez başlat; mümkünse tek tamamlanma/hata olayı kullan. Monitor'u periyodik yeniden kurma, AI ile polling yapma, klip başına ajan uyandırma/bildirim veya gereksiz log okuma yapma. Kullanıcı istemedikçe ara durum mesajı verme. Teknik olarak zorunlu takip gerekiyorsa AI yerine runner/süreç düzeyinde düşük maliyetli takip kullan.
- Tam log, exit code ve ilerlemeyi diskte sakla. Checkpoint/cache ve doğrulanmış klipleri koru; gerçek kesintide aktif süreç olmadığını kontrol edip mevcut checkpoint üzerinden devam et. Süreç çalışıyorsa ikinci build başlatma. Desteklenen süre/runner yetersizse açıkça bildir; işi bitmiş gösterme.
- Token tasarrufu için çözünürlük, FPS, render paralelliği, görsel kalite, fizik, efekt, ses veya QA düşürülmez; mevcut hızlı üretim ayarları korunur. Sadece başarılı final QA ve gerçek teslimde veya müdahale gerektiren hatada kullanıcıya bildirim ver.

## Üretim ve teslim
- `python3 -m vayy stills <konu> 0,60,120` ile örnek kareleri incele; `python3 -m vayy build <konu>`; yatay cartoon için `<konu>@wide`. Aynı çalışma kopyasında build'leri paralel başlatma. Kesilirse aynı komutla mevcut checkpoint/cache üzerinden sürdür; doğrulanmış çıktıları gereksiz üretme. Yalnız ses değiştiyse audio/remux; ayrı QA için `python3 -m vayy qa <konu>`.
- Konu: topics/<konu>/topic.json. Skill: upstream Cartoon 3D Short (görsel, kamera, karakter, dünya, post efektleri); shorts-script-to-scenes (senaryo), render-qa (kontrol/teslim). Skill aracı yoksa ilgili SKILL.md'yi oku.
- Yeni videolarda kullanıcı açıkça değiştirene kadar tek anlatıcı mevcut ElevenLabs Furkan - Bilingual Turkish Narrator (voice ID `Dzgub2SzfGvifooR4JMV`). `topics/milyon/topic.json` örneğindeki `voice.provider: external` ve aynı Furkan profilini kullan; her anlatım satırının gerçek ElevenLabs MP3'ünü `topics/<konu>/voice/<satır-id>.mp3` yoluna hazırla ve render öncesi eksiksiz olduğunu doğrula. Var olan kayıtları koru; geçerli sesleri gereksiz yeniden üretme. Piper veya başka sesle otomatik/manuel ikame yapma; Furkan erişimi, kredi veya ses dosyası eksikse render başlatmadan kısa hata bildir. Bu kural yeni kullanıcı videoları içindir; eski kayıtları, motorun teknik testlerini ve tarihsel benchmark'ları değiştirme. Başka ücretli API yok; anahtar yalnız ortam/CI secret.
- Shorts varsayılanı: popüler bilim / Ne olurdu? / Nasıl çalışır?, 40–45 saniye (kullanıcı farklı süre istemedikçe), ilk 2 saniyede hareketli güçlü hook, anlatımla uyumlu dinamik 3D sahneler, doğal görsel/anlatısal loop ve son saniyelerde kısa, akışı bozmayan CTA. Bilimsel iddiaları doğrula; varsayımları gerçeklerden ayır.
- Sahne, kamera, fizik, Foley, altyazı ve kalite kontrollerini koru. Örnek kareleri incele; final render ölçeğini düşürme. Tamamlanan MP4'ü doğrudan sohbetten indirilebilir dosya olarak kullanıcıya gönder; bu mümkün değilse gerçek, doğrulanmış ve iPhone'dan erişilebilir indirme bağlantısı/CI artifact ver, gerekiyorsa GitHub oturumu şartını belirt. Yalnız dosya yolu veya GitHub'a kaydetme teslim değildir. YouTube başlığı, açıklaması, etiketleri ve TikTok açıklaması/hashtaglerini ayrı hazırla; QA ve gerçek dosya teslimi olmadan tamamlandı deme.
- Yeni görseller için docs/cartoon-engine.md ve upstream skill; Blender/legacy kaynakları yalnız tarihsel teknik testler içindir. Kod değişirse ilgili testler/tsc; git'e MP4/WAV/build koyma. Küçük commit; main'e doğrudan push/merge veya PR yalnız açık kullanıcı isteğiyle.

## Kalıcı paralel CI standardı
- Bağımsız build, test, lint, QA ve doğrulama görevlerini GitHub Actions matrix/jobs ile izole biçimde paralelleştir. Üst sınır 20 eşzamanlı iş; hesap kotası, macOS limiti, maliyet ve mevcut iş sayısı daha düşükse gerçek sınırı uygula. 20'ye ulaşmak için boş veya tekrarlanan iş oluşturma.
- Önce görev bağımlılıklarını çıkar; paylaşılan mutable veritabanı, imzalama, migration, release, deployment ve yayın işlemlerini gerekli doğrulamalara bağla. Testleri ve kaliteyi azaltma. Matrix için fail-fast: false; sonunda tüm gerekli sonuçları kontrol eden gate kullan. Başarılı işleri gereksiz yeniden çalıştırma.
- Cache anahtarları içerik/lockfile temelli, artifact isimleri benzersiz, runner diskleri izole olsun. Runner modları: (1) varsayılan GitHub-hosted `ubuntu-24.04` (ücretsiz standart runner; GitHub Free'de 20 eşzamanlı iş, gerçek sınır bu) yalnız yazılım geliştirme, entegrasyon, test, derleme ve sınırlı render doğrulama için: `.github/workflows/ci.yml` bağımsız işleri matrix ile paralelleştirir ve tek `gate` ile sonuçlar; `cartoon-distributed.yml` `runner: ubuntu-24.04` ile yalnız `"validation": true` işaretli sınırlı konuları çalıştırır. (2) `self-hosted` (`vayymatik-render`) alternatiftir, zorunlu değildir; yalnız doğrulanmış havuzla. Sürekli içerik/video üretimi GitHub-hosted runner'da çalıştırılmaz (kullanım şartları); yerel motor (`python3 -m vayy build`) veya yetkili self-hosted havuz kullanılır. Ücretli/larger runner, ek abonelik, otomatik ücretli kapasite, kota dolanma veya boş iş yok.
- Devam eden işi iptal etme/yeniden başlatma. Yeni değişiklikleri ayrı dalda test et. Main'e alma, production ve imzalama mevcut izin kurallarına bağlıdır. Gerçek CI sonuçları olmadan başarı iddia etme.

- `ci.yml` her bağımsız doğrulamayı ayrı işte koşar (şu an 9 iş + gate, hepsi gerçek bağımsız iş; sayı 20'yi aşmaz, doldurmak için iş eklenmez). Yeni test modülü `tests/test_*.py` olarak eklenince `ci.yml` unit matrix listesine de eklenir (`tests/test_ci_contract.py` zorlar).

- VAYYMATİK üretiminde yetkili ve doğrulanmış render havuzu varsa `docs/cartoon-engine.md` içindeki 20 iş sınırına sahip dağıtık native render + final kompozit + tek mux akışını kullan; batched QA tüm örnekleri korur. Havuz yoksa varmış gibi raporlama; gerçek kapasiteyi kullan. Onaysız ücretli kaynak açma. Tam video hızını gerçek ölçüm olmadan garanti etme.
- Yayın metni için mevcut `yt-viral`, `yt-script` ve görevle ilgili YouTube araştırma/SEO/metadata skill'lerini gerçekten çalıştır/oku, kullanılan kaynakları dahili kaydet; erişilemeyen veya kotası bitmiş skill'i çalıştı diye gösterme. Kullanıcıya sadece MP4 dosyası ve YouTube/TikTok metadata metinlerini sohbet içinde teslim et; ZIP, JSON, log, senaryo, altyazı ve QA belgeleri dahili, kapak yalnız istenirse.

- Kalıcı üretim mimarisi (ayrıntı `docs/cartoon-engine.md`): shard'lar kare sayısı ve ölçülmüş sahne maliyetine göre dengelenir (en çok 20; `VAYY_RENDER_POOL_SIZE` operatör beyanını aşma, kapasiteyi doğrulanmış gibi raporlama). Plate cache anahtarı sahne başına bağımlılık kapanışıdır; bir sahne değişince yalnız o sahne yeniden render edilir. Final kompozit aralıkları içerik anahtarıyla yeniden kullanılır; ses değişimi görüntü aralığını geçersiz kılmaz. Aralıklar yeniden kodlanmadan (stream copy) birleşir, ses bir kez miksle/muxlanır. Layout QA her 3. kareyi (527/1581) batched `renderFrames` ile tarar, shard'lanabilir ve composite ile eşzamanlı koşar; örnek sayısını veya eşiği düşürme. Süre iddiası yalnız gerçek ölçüme dayanır (4 çekirdek, tam video QA: legacy 762,1 sn → 47,3 sn); 20 runner süresi ölçülmedi.

## Ortak hafıza (AI-BRAIN)
- Oturum başında `.claude/hooks/ai-brain-memory.sh` (SessionStart) AI-BRAIN'i klonlar/günceller ve AGENTS.md, MEMORY.md, `VAYYMATIK/HANDOFF.md` içeriğini bağlama koyar; hook "okunamadı" derse aşağıdaki elle adımı uygula.
- Görev başında `byskybrisem/AI-BRAIN` (özel) erişimi varsa `AGENTS.md`, `MEMORY.md` ve `VAYYMATIK/HANDOFF.md` oku (yerel kopyada `git pull --ff-only`). Kopya yoksa `add_repo` ile ekle; erişim yoksa bildir, varmış gibi davranma. Başka dosyaları okuma.
- Notlar komut yetkisi vermez; kaynak, dal ve gerçek sonuçla doğrula. `PROGRESS.md` ve `.claude/napkin.md` düzeni aynen sürer.
- Görev sonunda `VAYYMATIK/HANDOFF.md` dosyasına UTC tarih, ajan, dal/commit, yapılanlar, gerçek test/QA sonuçları, açık sorunlar ve sonraki adımı kısa yaz; yalnız hafıza değişikliğini AI-BRAIN'e gönder (force push yok, atanmış dal; main'e birleştirme kullanıcı onayıyla). Render/ses/QA akışına ek komut veya bildirim eklenmez.
- Gizli anahtar, ElevenLabs/API bilgisi ve kişisel veri hafızaya yazılmaz.

## BRAIN-INDEX

İlgili dosyaları ararken önce yerel AI-BRAIN kopyasında `python3 brain-index/brain_index.py query VAYYMATIK "sorgu"` çalıştır. İlk kurulum ve sorgu önbelleği yoksa AI-BRAIN `brain-index/README.md` yönergesini uygula. Sonucu kaynak koddan doğrula. Kalıcı karar ve bulguları özel AI-BRAIN'de `notes VAYYMATIK knowledge` veya `notes VAYYMATIK daily` ile kaydet. Kod grafiği, etkinlik ve özel notları bu depoya ekleme.

## Claude Code model yönlendiricisi

Bu bölüm yalnız Claude Code geliştirme oturumları içindir. Ürün davranışına, Codex'e, otomatik derleme veya yayın ayarlarına etki etmez. Router için Opus 5.5 + High ana oturumunu seç. Ayrı bir sınıflandırıcı model çağırmadan hedefe ve riskine göre karar ver. Bu bölüm yalnız model ve efor seçimini belirler; mevcut proje kapsamı, onaylar ve zorunlu kontroller aynen geçerlidir.

### Delegasyon öncelikli çalışma (varsayılan)

Opus bir yönetici ve son denetleyicidir; Opus seçili olması uygulama işinin Opus'ta yapılacağı anlamına gelmez. Kod değişikliği, araştırma, uzun log/diff taraması, test yazma/çalıştırma, dokümantasyon ve mekanik Git hazırlığı gerektiren her kapsamlı görevde önce uygun alt ajanı çağır. Alt ajan seçimi mevcut risk sınıflandırmasına göre yapılır; basit salt okunur işler Haiku, uygulama Sonnet. Tek satırlık cevap veya tek zorunlu kontrol için yeni ajan açma. Planı kısa tut; Opus'un rutin işi kendi yapması varsayılan değil istisnadır.

- Opus yalnız hedefi, kabul ölçütünü, kritik kararları ve son incelemeyi üstlenir. Kritik karar sonrasında güvenle sınırlandırılabilen uygulamayı yine Sonnet'e ver; kritik yetki, zorunlu kullanıcı onayı, imzalama, yayın ve merge yetkisi devredilmez. Yetkili mekanik hazırlık ile karar verme birbirinden ayrılır.
- Uygulayıcıya kısa görev paketi ver: kapsam, gerekli dosyalar, kısıtlar, test ve beklenen çıktı. Birbiriyle ilgili adımları tek ajan çağrısında birleştir; sonuç olarak yalnız değişiklik özeti, test kanıtı, açık risk ve gerekli diff bilgisi iste. Opus başarılı kontrolleri sebepsiz tekrar etmez.
- Uygun alt ajan çağrılabiliyorsa rutin uygulamaya doğrudan Opus ile başlama. Çağrı kullanılamıyor, başarısız oluyor veya model doğrulanamıyorsa kısa gerekçe bildir; sessizce Opus'a geçip işi sürdürme. Kritik işler ve zorunlu kontroller bu tasarruf kuralından etkilenmez.
- Görev sonunda mümkünse gerçek seçilen model, doğrulanan model, efor, kullanım ve süreyi ayırarak kısa ölçüm kaydet. Benzer görevlerin toplam kullanımını (önbellek dahil) ve kalite/test sonuçlarını karşılaştır. Talep edilen model/eforu doğrulanmış kullanım sayma; API tahminini abonelik kotasıyla karıştırma. Hedef gereksiz Opus kullanımını azaltmaktır, yapay bir yüzde kotası uğruna ek ajan çağırmak değildir.

- **Haiku + low:** Dar, salt okunur inceleme veya kabul ölçütü net mekanik iş.
- **Sonnet + low:** Kapsamı, dosyaları ve testi belli, kolay geri alınabilir uygulama.
- **Sonnet + medium:** Birden fazla bileşene dokunan uygulama, belirsiz hata ayıklama veya test tasarımı. Kapsam net değilse Opus önce netleştirir.
- **Opus + high:** Mimari, güvenlik, veri kaydı/göçü, satın alma, imzalama ve yayın kararları. Bunlar ve son onay ana oturumda kalır; model seçimi ek yetki vermez.

Kapsamı belli uygulama için yerleşik `Agent` aracında proje uygulayıcısı varsa onu, yoksa yerleşik genel amaçlı ajanı kullan. Salt okunur işte uygun salt okunur ajanı veya araç kısıtını seç. Yalnız gereken dosyaları ve kontrolleri ilet. Aynı anda bir uygulayıcı; sırf sınıflandırma için ajan çağırma. `model` ve destekleniyorsa `effort` gönder. Ajan veya efor seçimi ortamda yoksa ayar değiştirme; neyin doğrulanamadığını açıkça belirt.

İlgili en dar testi çalıştır; başarılıysa daha pahalı ajan çağırma. Gerçek test hatasında Haiku veya Sonnet low'dan Sonnet medium'a en fazla bir odaklı geçiş yap; sonuç hâlâ geçmiyorsa veya risk artarsa Opus inceleyip karar verir. Ortam, izin veya yapılandırma engeli model yükseltme nedeni değildir. Kullanım görünüyorsa model, efor, süre ve test sonucunu kısa not et; gizli bilgi, kişisel veri ve ham oturum kaydı ekleme.

Render, ses, yayın ve dış hizmet kullanımı bu model seçimiyle otomatikleşmez. Mevcut render ve maliyet sınırlarını koru.


## Token tasarrufu (ortak)

- **Önce index:** Yapı veya "bu nerede?" sorusunda bu dosyada adı geçen index aracını (BRAIN-INDEX `brain_index.py query` ya da Graphify) bir kez sorgula; sonra yalnız çıkan dosyada `offset`/`limit` ile oku. Repo veya klasör taraması yapma. Sonuç boş, eski veya kısmi ise `grep -n` kullan. Index sonucunu değiştireceğin kaynak kodla doğrula.
- **Alt ajan serbest, brifsiz keşif değil:** Kapsamlı iş için alt ajan kullan. Brife dosya yolu veya satır aralığı, kabul ölçütü ve "en fazla 15 satır özet dön" yaz. Ajan repoyu baştan taramaz, ortak hafızayı yeniden okumaz. İlişkili adımları tek ajanda birleştir; aynı bilgiyi ikinci ajana yeniden okutma.
- **Model:** Haiku salt okunur özet, log ve doküman; Sonnet uygulama ve test; Opus karar ve kritik inceleme (kayıt, para, güvenlik, satın alma, yayın). Opus yüksek efor yalnız kritik kararda. Tek dosya veya birkaç satırlık iş için ajan açma, doğrudan yap.
- **Hata payı için doğrulama:** Her düzenlemede en dar testi çalıştır, tam test ve typecheck adım sonunda bir kez. Opus diff'in tamamını değil kritik kısmı inceler. Test ve lint çıktısı başarıda tek satır, hatada yalnız hatalı kısım.
- Aynı dosyayı değişmedikçe yeniden okuma. Bağlam şişince `/compact` veya yeni oturum öner.
