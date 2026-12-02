# V3 performans doğrulaması

Taban `f3c8e22`. Ortam AMD EPYC, 4 vCPU, 7,8 GiB RAM, Blender 4.2.5 LTS, Chromium 154.0.8037.57, Node 22.23.3, FFmpeg n9.0.2 geliştirme derlemesi. Blender yalnız CPU aygıtını gördü.

## Bir saniyelik yerel A/B ölçümü

Her örnekte 30 gerçek kare, 4 Cycles rotor karesi, 26 Three.js karakter karesi, altyazı, iki 15 karelik checkpoint ve AAC test sesi var. Boyutlar 1080×1920 ve 1920×1080. Taban ve aday aynı örnek, kamera ve kalite ayarlarıyla sıralı çalıştırıldı.

| Aşama (sn) | Dikey taban | Dikey aday | Yatay taban | Yatay aday |
|---|---:|---:|---:|---:|
| Soğuk Blender klibi | 41,62 | 42,10 | 49,91 | 48,91 |
| Soğuk Three.js katmanı, ilk Chromium ve bundle dahil | 22,79 | 21,68 | 9,64 | 9,31 |
| Soğuk kompozisyon | 18,39 | 15,68 | 15,98 | 17,18 |
| Aynı kompozisyon, sıcak checkpoint | 0,597 | 0,013 | 0,626 | 0,013 |
| AAC mux | 0,054 | 0,056 | 0,057 | 0,058 |
| Teslim sözleşmesi | 0,267 | 0,268 | 0,274 | 0,305 |

Her yönde sessiz MP4 SHA-256 değerleri eşleşti, 30 kare çıktı, SSIM 1,000000 ve 29 ardışık kare farkı sıfırdan büyüktü. AAC test sinyali 0,200042 sn, altyazı başlangıcı 0,200000 sn. Dikey mekanik ve karakter örnek kareleri görsel olarak incelendi. Karakter örneği V2.1 karakterini kullanıyor. Bu ölçüm V3 anatomisini doğrulamıyor.

Dikey tabanın ilk Chromium çalıştırması ortam sandbox'ında `setsockopt: Operation not permitted` ile durdu. Ölçüm aynı makinede tamamlanan dört Blender karesi korunarak sürdürüldü. Tablo Blender'ın ilk soğuk, kalan aşamaların sürdürülen ölçümünü gösteriyor. A/B tek tekrarlı. Soğuk kompozisyonun yönler arasında farklı sonucu var. Soğuk adayda Blender, dört rotor karesinde 42–49 sn ile ana darboğaz. 45 saniye, 5 dakika ve 10 dakika hedefleri için ölçüm yok.

## Regresyonlar

Checkpoint testleri kesintiden devamı, tek altyazı aralığının yeniden üretimini, bozuk parça ve birleşik dosyanın kurtarılmasını doğruladı. Teslim sözleşmesi, remux görsel girdisi, mevcut temas testi ve TypeScript kontrolü geçti.

Yatay örnekte mevcut 10 karelik yerleşim taraması 20,76 sn, tek tarayıcı ve tek kare dizisiyle 6,67 sn sürdü. Eski tarama bulgu vermedi. Yeni tarama tam render logunda bulunan 6. ve 9. kare taşmalarını yakaladı. Bu örnek altyazı yerleşimi QA'sından kaldı. Altyazı güvenli konuma alındığında aynı 10 karede taşma kalmadı. [Remotion kare tarama API'si](https://www.remotion.dev/docs/renderer/render-frames)

Mevcut teknik fizik paketi altı adet 1,2 sn klibi 384×512 doğal test çözünürlüğünde üretti. Kırılma, su ve ateş/duman fizik süreleri sırasıyla 0,13, 4,41 ve 2,03 sn. Üç Foley ölçümünde de AAC olay farkı 0 ms. Paketin bu çözünürlüğü fizik regresyonu içindir. Full HD A/B yukarıdaki ayrı deneydir.

Full HD yatay örnek 30 kareden 36 kareye uzatıldı. 0–29 aralığı iki mevcut checkpoint'ten geldi ve çözülen karelerin her biri kaynakla birebir eşleşti. Yalnız 30–35 aralığı render edildi. Yeni Chromium oturumu ve birleştirme dahil süre 13,29 sn. Regresyon ayrıca eski cache'den doğrudan bölüm eklemeyi ve iki checkpoint'e yayılan geçiş etkisini doğruladı.

## Kullanım

- Üretim için `python -m vayy build KONU` ve yatay `python -m vayy build KONU@wide`. Gerçek kesintiden sonra aynı komutla sürdür. `.cache/cinema`, `.cache/world3d` ve `build/<konu>/checkpoints` korunur.
- Ses miksine özel değişiklikte `python -m vayy remux KONU`. Yeni build kaydında zamanlama, altyazı veya sahne girdisi değişmişse `build` gerekir. Eski kayıtlar önceki remux davranışını kullanır.
- A/B için iki ayrı çalışma ağacında bu daldaki `tests/performance_render.py --checkpoints` dosyasını çalıştır. `PYTHONPATH=.` ve her koşuda yeni bir `VAYY_BENCH_DIR` kullan. Yatay için `--landscape` ekle. `python tests/compare_renders.py TABAN ADAY --checkpoints` ile karşılaştır. Yatay karşılaştırmada da `--landscape` ekle.
- Aşama süreleri `build/<konu>/performance.jsonl`, Blender modelleme/fizik/render ayrımı `.cache/cinema/*.timing` dosyasında. Chromium ve FFmpeg çıktı süreleri kompozisyon worker'ında örtüşebilir.

Metalik makrolarda Cycles örnek bütçesi ve mevcut ışıklar korunuyor. EEVEE için desteklenen GPU gerekir. GitHub standart runner'ı mevcut CI karşılaştırmasını çalıştırabilir. GitHub GPU runner'ları ücretli sınıftadır. [Blender EEVEE sınırları](https://docs.blender.org/manual/en/4.2/render/eevee/limitations/limitations.html) · [GitHub Actions ücretlendirmesi](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

Flamenco açık kaynak ve kendi Blender worker'larını sıra ile yönetebilen bir seçenek. Kullanılabilir yerel GPU worker'ı bu ortamda doğrulanmadı. [Flamenco kurulum koşulları](https://flamenco.blender.org/usage/quickstart/)

Depodaki `.claude/skills` altında Caveman, Three sahne, Remotion ve render QA doğrulandı. Remotion kılavuzu ECC `4adeee6` seçkisinden uyarlanmış. Napkin runbook `.claude/napkin.md` konumunda. Tam ECC, Graphify ve Context7 bu oturumda erişilebilir değildi. RTK 1.2.1 kurulumu GitHub DNS erişimi yokken durdu.

## Devir

- `feat/v3-anatomy` hazır olduğunda iki dalı ayrı bir entegrasyon dalında birleştir ve bağımsız incelemeleri tamamla. Rigged GLB dokuları ve sahne girdileri değiştiğinde sıcak cache geçersizleştirmesini kontrol et.
- El, kavrama, yürüyüş, fizik, uzun kurgu ve Furkan kayıtlarıyla uçtan uca kabul bekliyor. Kısa kontrollerden sonra yalnız bir tam Shorts kabul render'ı başlat. GPU/EEVEE ve gerçek uzun video süreleri ayrıca doğrulanmalı.
