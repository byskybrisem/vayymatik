# Ayrıntılı üretim referansı (yalnız ihtiyaç duyulan başlık)

Bu dosya başlangıçta topluca okunmaz. RTK kurulumu ve Blender seçenekleri için ilgili bölümü aç. Aktif kurallar CLAUDE.md'dedir.

## RTK — komut çıktısı sıkıştırma (proje bazlı, hook yok)
- Her yeni oturumda, ilk komuttan önce bir kez kontrol et: `RTK_BIN=$(command -v rtk || echo "$HOME/.local/bin/rtk"); "$RTK_BIN" --version 2>/dev/null` çıktısı tam olarak `rtk 1.2.1` ise RTK kuruludur; yeniden kurma.
- Eşleşmiyorsa (komut yok veya sürüm farklı) `./scripts/setup-rtk.sh` çalıştır (sürüm sabit v1.2.1, Apache-2.0 edition, kaynaktan `--locked` derleme, yaklaşık 5 dk, `cargo` gerekir). Kurulumdan sonra shell PATH değişikliği kalıcı olmadığı için `$HOME/.local/bin/rtk` mutlak yolunu kullan.
- Kurulum başarısız olursa RTK'siz devam et, komutları ham çalıştır ve bunu tek satırla bildir.
- Doğrulama: `rtk --version`, `rtk gain`.
- Yalnızca bu komutlarda `rtk` öneki kullan: `rtk git status|diff|log|show|branch`, `rtk cargo test`, `rtk pytest`, `rtk npm test|ci|run build` (test/derleme çıktısı çoksa), `cd engine && rtk npx tsc --noEmit`.
- Asla `rtk` ile çalıştırma: `ffmpeg`, `ffprobe`, `npx remotion` (render/bundle), `python3 -m vayy build|audio|remux|qa|stills`, Piper ve diğer render/ses/QA komutları. Bunların hata kayıtları ve çıktıları eksiksiz görünmeli.
- Exit code ≠ 0, test kırmızı, çıktı boş/çelişkili/bozuk ise: `rtk bypass <cmd>` ile ham çıktıyı al veya komutu `rtk`siz yeniden çalıştır. Hata metnini özetleme; kritik satırları birebir aktar.
- Telemetri kapalı tut (`rtk telemetry status` → enabled: no). Global hook (`rtk init -g`) kurma.

## Blender kesitleri
Mekanik rotor kesiti için mevcut konu JSON'unda sahne türünü `cinematic`, props'u
`{"template":"rotor-section","seed":7,"samples":16}` seç. Diğer konularda kayıtlı
sahne türlerini kullan. Sahnenin amacını, ortamını ve kontrol edilecek ayrıntıları
`direction` nesnesine yaz. Çözülmüş anlatım, altyazı ve efekt zamanları
`build/<konu>/scene-manifest.json` içinde saklanır. Normal build komutu ses profilini
ve miks yolunu korur. Blender gerekli olan sahnelerde PATH'te bulunmalıdır.
Hızlı sessiz önizleme: `python -m vayy.studio rotor-section /tmp/rotor.mp4`.
Başarıyla çözülen sahneler .cache/cinema altında yeniden kullanılır.
Ortam envanteri: `python -m vayy.studio.doctor`. Blender/FFmpeg sürümlerini,
CPU/RAM kotasını ve boş diski kontrol et. Tarayıcı tespiti WebGL testi yerine geçmez.
Sesli mekanik benchmark: `python -m vayy build rotor-benchmark --concurrency 2`.
Bu test Blender kaynağını 270×480 üretir ve Shorts kompozisyonunda birleştirir.
Yayın kaynak kalitesi için `renderScale` varsayılanı 1'dir.
Karakter kabul konusu: `python -m vayy build atolye`. Normal teslim kanalı
GitHub Actions render.yml çalışmasının konu isimli artifact'idir. MP4, altyazı,
kapak, ortam ve QA kayıtları aynı arşivdedir. İndirme GitHub oturumu gerektirebilir.

Yatay kopya için `python -m vayy build atolye@wide` aynı konunun 1920×1080 paketini ayrı bir dizine yazar. Dikey komut `python -m vayy build atolye` olarak kalır. Aynı çalışma kopyasında iki build sırayla çalışmalı (engine/public/current ortaktır). CI ayrı runner kullanır. Kesilen karakter render'ını aynı komutla sürdür. Sonuçta Video-QA.json içinde hem ASR hem teslim AAC’sindeki temas farklarına bak.

Blender sahnesinde props.template için fracture, water-baffle, fire-plume, underground-section, factory-bay veya rotor-section seçilebilir. cameraProfile seçenekleri original, short-orbit, dolly ve handheld. Fabrikanın bays değeri 1–6. Kırılma hazır eklem çizgileri olan karo, su ve yanma kaba çözünürlüklü Mantaflow örnekleridir. Render workflow'unda konu olarak studio-benchmarks seçildiğinde sabitlenmiş Blender LTS kurulur, altı kısa test ve ölçüm raporu artifact olarak teslim edilir.
