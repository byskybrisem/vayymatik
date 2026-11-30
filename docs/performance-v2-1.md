# V2.1 render ölçümleri

## Şerit metre incelemesi

Üretim dalındaki konu altı Blender planı tanımlıyor. İlkinde adım 1, diğer beşinde adım 2. Dalın fill_frames işlemi eksik kareleri komşu görüntüleri ortalayarak oluşturuyor. V2.1 aynı prosedürel varlığı altı kamera seçeneğiyle çağırır ve her karede gerçek sahneyi değerlendirir. Kullanıcının elindeki dosyaya erişilemedi. Dalda kayıtlı Video-QA 41,7 sn, 1080×1920, 30 FPS ve 741,6 sn QA süresi bildiriyor. 512×910 dosyanın hangi ara aşamada üretildiği ve 4,5 saatin aşama dağılımı doğrulanamadı.

## Aynı sahnede ilk A/B

Linux, Blender 4.3.2, CPU kotası 2 çekirdek, 8 GiB cgroup sınırı, GPU aygıtı yok. Aynı rotor, 320×180, 30 kare, 16 örnek, aynı kamera ve ışıklar. Her sürümde boş klip cache’i ile gerçek Blender ve FFmpeg çalıştırıldı.

| Ölçü | main 957b27b | V2.1 |
|---|---:|---:|
| Soğuk klip üretimi | 76,08 sn | 51,96 sn |
| Kare başına duvar süresi | 2,54 sn | 1,73 sn |
| En yüksek alt süreç RSS | 259 MiB | 270 MiB |

Bu ölçümde süre %31,7 düştü. Çözülen kareleri karşılaştıran FFmpeg SSIM tüm kanallarda 1,000 verdi. İlk kurulum sırasında başka işlemler de çalıştı. Tek tekrarlı bu deneyden persistent data ile thread sınırının bireysel katkısı çıkarılamaz.

## Doğal çözünürlük ve kabul

Hybrid render comparison işi aynı GitHub runner üzerinde PR tabanını ve adayı sıralı çalıştırır. Her iki yönde 4 kare native metal mekanizma, 14 kare hareketli karakter/kamera, ortak altyazı ve 6. karede başlayan AAC test sinyali vardır. Önce/sonra MP4’leri, timings.json, comparison.json, donanım envanteri, fizik/ses testleri ve performance.jsonl tek artifact içindedir. Bu 0,6 saniyelik klipler teknik örneklerdir. Uzun uçtan uca regresyon ayrı Shorts render işinde mevcut test sesini kullanır.

Karşılaştırma gerçek PTS, kare sayısı, boyut, codec, AAC, faststart, decode, ardışık kare farkı, SSIM ve ses başlangıcını denetler. Kullanıcı videosunda tarihsel içerik QA kontrolleri ayrıca çalışır. Belirli bir kare aralığının kasıtlı sabitliği sahnenin direction.holdReason alanında açıklanabilir. Rapor niyeti gösterir; hareket eşikleri korunur.

Bu CPU’da ilk native dikey temel ölçümde yalnızca dört rotor karesi 122,08 sn sürdü. Ayrıcalıklı GPU ve 40–45 saniyelik tam şerit metre koşusu ölçülmedi. 15–30 dakika hedefinin elde edildiği yönünde sonuç yok. Tümü metalik makro olan videonun süresini basit Three.js veya cache isabetiyle karşılaştırmak yanıltıcı olur.

## Üretim kararları ve sınırlar

- world3d kayıtları doğrudan Three.js kullanır. Ham 3D klip ayrı cache’lenir; başlıklar ve altyazılar Remotion aşamasında eklenir. İlk üretimde ara kodlama ek maliyet getirir. Cache anahtarı motor, geometri, malzeme, ışık, kamera, animasyon ve doku girdilerini kapsar. Görsel kayıp A/B’de ölçülür.
- Blender’da CPU/GPU seçimi gerçek Cycles aygıt envanterinden yapılır. Uygun GPU ve opak mimari sahnede EEVEE, hacim/cam/metalik makro sahnelerde Cycles seçilir. Gerçek cihazda EEVEE, CUDA, HIP, Metal, OptiX ve oneAPI yolları bu CPU ölçümüyle doğrulanmadı.
- Demo veya stills PREVIEW kullanabilir. Üretim girdileri tam çözünürlüğe getirilir. Kaydedilmiş JPEG/MP4 önizlemesi ölçeklenmez. Özel fotogerçekçilik gerektiren Blender planı otomatik CINEMATIC örnek bütçesini kullanır. Sanatçı örnek sayısını belirtmişse korunur.
- Kare aralıkları ve sahne klipleri geçici dosyadan doğrulanarak yayınlanır. Rigid-body hareketi kamera değişikliğinde saklanan çözücü dönüşümlerinden oynatılır. Sıvı ve duman için tamamlanmış klip cache’i vardır. Çözücü grid’inin farklı işlerde paylaşımı uygulanmadı.
- Blender aşamasında model hazırlığı, fizik ve render ayrı zamanlanır. Build aşama ölçümleri cgroup belleği, disk değişimi, CPU zamanı ve kullanılabilir NVIDIA sayacı içerir. Ortak cgroup sayaçları eşzamanlı işleri de kapsar. Ölçülemeyen GPU sayacı boş kalır.
- Kamera dışındaki nesneleri genel olarak silmek yansıma ve gölgeyi değiştirir. Açıkça doğrulanmış bir görsel eşdeğerlik yoksa Cycles ışın bütçesi ve kamera dışı yansıtıcı geometri korunur. Three.js’in mevcut geometri, texture, instancing ve frustum culling davranışı kullanılır.
- Yeni kullanıcı videolarının external Furkan ses kaydı zorunludur. Benchmark sentetik sesi ve tarihsel örnekler ayrı tutulur. Basit dosya adı tek başına konuşmacıyı biyometrik olarak doğrulamaz.

## Bağlam maliyeti

İndeksi güncellemek için `node engine/asset-index.mjs`, sorgulamak için `python -m vayy.studio.find_asset 'şerit metre'` kullanılır. Satırlarda yalnız ad, kategori, amaç, parametre şeması ve dosya yolu vardır. İndeks, render logu ve benchmark çıktıları model talimatlarına gömülmez. Graphify AST sorgusu sonra dar dosya araması kullanılabilir. Markdown metin boyutu modelin gerçek faturalandırılmış oturum tokenlarını ölçmez.

### Yerel Full HD ölçümü

| Aşama | Dikey önce → sonra (sn) | Yatay önce → sonra (sn) |
|---|---:|---:|
| Blender, 4 kare | 122,08 → 95,55 | 190,78 → 151,09 |
| Three.js ve kompozisyon, 18 karelik kurgu | 50,41 → 24,65 + 29,72 | 45,28 → 38,68 + 32,10 |
| Son AAC mux | 0,14 → 0,15 | 0,16 → 0,12 |
| Altyazı değişikliğinde hazır Three.js katmanını doğrulama | 0,23 | 0,26 |
| V2.1 teslim sözleşmesi | 0,50 | 0,44 |

Soğuk kısa kompozisyonda ayrı 3D katman ek süre getirdi. Tekrar kullanıldığında karakter/kamera yeniden çizilmedi. Dikey SSIM 0,997514, yatay SSIM 0,997906. İki AAC akışında ses başlangıcı 0,200042 sn; altyazı başlangıcı 0,200000 sn. Her yön için 18 gerçek kare ve 17 sıfırdan büyük kare farkı ölçüldü. Test amaçlı sahnenin oyuncusu idle hareketi ve kamera yolu kullanıyor. Kırılma testi iki kamera yolu için aynı 15. karede zemin teması verdi. OIDN sunmayan yerel Blender paketinde şerit metre, artırılmış yerel örnek bütçesiyle üç kare olarak ayrıca render edildi.

Ortak başlangıç belgeleri UTF-8 bayt hesabıyla 8.394 → 8.378, o200k_base ile aynı birleştirme kuralında 2.392 → 2.378 token. Tek şerit metre arama sonucu 69 token. Bu arama isteğe bağlı bir araç çıktısıdır. Görevin tamamında gerçek token tasarrufu için üretim oturumu izleri gerekir. RTK kurulumu bu makinede cargo eksikliği nedeniyle tamamlanamadı. Yerel Graphify AST güncellemesi ve 150 token bütçeli World3DScene sorgusu çalıştı.

### Özgün şerit metre planlarında CPU sınırı

d99b0fc dalındaki altı planın gerçek sahne süreleriyle, her planın ortasından ardışık iki kare doğal 1080×1920 ölçüldü. Resmi Blender 4.2.5 LTS, CPU, özgün ışıklar, kamera, malzemeler ve plan başına 4 veya 6 örnek kullanıldı. Geçiş bindirmeleri 1.251 final karesi için 1.287 ayrı Blender karesi gerektiriyor.

| Plan | Sahne karesi | Ölçülen ikinci kare (sn) |
|---|---:|---:|
| Makro | 146 | 36,88 |
| Teknik | 200 | 20,01 |
| Dış | 256 | 25,13 |
| Duvar | 298 | 33,18 |
| Fark | 192 | 30,72 |
| Döngü | 195 | 27,39 |

Her ikinci kare süresini aynı planın uzunluğuyla çarparak elde edilen tahmin yalnız Blender için **10,26 saat**. İlk makro örneğinde başka test yükü de vardı. Ölçüm tüm videoyu kapsamadığı için bu bir tamamlanma süresi garantisi değildir. Bu cihazda aynı metalik makroları soğuk cache ile 15–30 dakikada teslim etme hedefi desteklenmiyor. Rigid-body deneyi aynı kamera ve aynı tohumla tekrarlandığında cache’den oynatılan kliple yeni simülasyon arasında SSIM 1,000 ölçüldü.
