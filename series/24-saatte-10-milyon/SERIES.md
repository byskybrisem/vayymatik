# 24 Saatte 10 Milyon — seri kitabı

Seçimli (interaktif) gizem/gerilim Shorts serisi. Her bölüm A/B seçimiyle biter; izleyici yorumlarda seçer,
en çok seçilen yol bir sonraki bölümün hikâyesidir. Seçim kaydedilmeden yeni bölüm yazılmaz.

## Değişmez kurallar
- Format: 1080×1920, 30 FPS, 30–35 sn, H.264 + AAC. İlk karede olay başlar; intro/logo yok.
- Motor: VAYYMATİK Cartoon 3D Short (pinned upstream `772f51f`), sahneler `topics/milyon24-bN/cartoon/*.tsx`.
- Anlatıcı: ElevenLabs Furkan (`Dzgub2SzfGvifooR4JMV`), `eleven_multilingual_v2`, satır başına bir MP3 +
  `<satır>.words.json` (ElevenLabs gerçek kelime zamanları). Aynı satır yeniden üretilmez.
- Ton: yetişkin gizem/gerilim; çocuk çizgi filmi değil. Mizah yok, kan/şiddet gösterilmez; tehdit ima edilir.
- Gönderen asla görünmez: yalnız mesaj, siluet, gölge, pencere yansıması. Kimliği seri sonuna kadar açıklanmaz.
- Her bölüm: hook (≤2 sn) → yeni görev → kişisel tehdit kanıtı (ipucu) → A/B kararı + "Kararını yorumlara yaz."
- Mesaj arayüzü her bölümde aynı (bkz. Telefon UI). Bakiye ve geri sayım bölümler arasında süreklidir.
- Kurgusal hikâye uyarısı ekranda (`Kurgusal hikâye · Bölüm N`). Gerçek banka/marka/kurum logosu yok.
- Önceki serilerin dosyalarına dokunulmaz.

## Ana karakter — Emre Aksoy
- 27 yaşında, Kadıköy benzeri bir semtte tek oda kiralık dairede yaşayan motokurye. Borçlu, yorgun, zeki.
  Motivasyon: annesinin ev kredisi borcu (B2+ için kullanılabilir, henüz söylenmedi).
- Tasarım (`cartoon/lib/emre.ts`, upstream `toon.ts` Pen API): fasulye kafa (h/w .94), 3.5 baş boyu,
  koyu kahve dağınık saç (alna düşen tutam), hafif sakal gölgesi (#3b2f2f %35), kalın kaşlar.
- Kıyafet: hardal sarısı kapüşonlu sweatshirt `#d9a521` (seri imzası, her bölümde aynı),
  antrasit eşofman altı `#2f3440`, beyaz spor ayakkabı, sol bilekte siyah saat. Uyurken: gri tişört `#8a8f99`.
- Telefon: siyah, sol üst köşesi çatlak ekran (süreklilik detayı).
- Mürekkep: mor-siyah `#241726`, upstream kart kuralları.

## Gönderen (antagonist)
- Görünmez. Mesaj avatarı: siyah daire içinde kırmızı `?`. Numara: `Bilinmeyen Numara`.
- İmza üslubu: kısa, sakin, emir kipinde cümleler. Mesaj vurgusu kırmızı `#e0312b`.

## Renk paleti
- Gece/şafak: soğuk teal-mavi `#1d2a3a`–`#3b5873`, sodyum sokak lambası `#ffb25a`.
- Para/altın vurgu: `#f2c14e`. Tehdit/kırmızı: `#e0312b` (kırmızı bank, mesaj vurgusu, B seçeneği değil).
- A seçeneği: altın/sarı `#f2c14e`; B seçeneği: polis mavisi `#2f7fe0` + kırmızı flaş.

## Mekânlar (yeniden kullanılabilir modüller `cartoon/lib/`)
1. **Emre'nin odası** (`room.ts`): tek kişilik yatak (lacivert nevresim), komodin + lamba + telefon, panjurlu
   tek pencere (sokağa bakar, karşı apartman cumbası görünür), duvarda motor posteri, kapı askısında kurye
   montu/kask. Sabah: panjurdan soğuk mavi ışık şeritleri. Gece: sokak lambası turuncusu.
2. **Çınarlı Meydan** (`square.ts`): büyük çınar, ortada **kırmızı bank**, simit tezgâhı, tramvay rayı ve durağı,
   çay ocağı, cumbalı 3–4 katlı apartmanlar, uzakta cami minaresi silueti, güvercinler, sabah sisi.

## Kamera dili
- Upstream look değerleri: smootherstep glide 18–40 kare, her hold'da push-in, darbe sarsıntısı 7 kare,
  4–5° roll, yakın/orta planlarda DOF. Gerilim anlarında yavaş dolly + pencereye/karanlığa dönüş.
- Telefon UI'si sahnenin içinde ekran olarak ve okunabilirlik için yakın planda DOM katmanı olarak gösterilir.

## Telefon UI (sabit)
- Koyu tema, üstte saat `07:42` (B1), bakiye kartı: `10.000.000,00 TL`, banka adı yok ("Hesabım").
- Mesaj: gri balon, Inter/Montserrat bold, alt köşede okunma saati. Geri sayım: kırmızı `23:59:59` sayacı.

## Bölüm zaman çizelgesi
| Bölüm | Konu | Saat (hikâye) | Görev | Kanıt/ipucu | Seçim |
| --- | --- | --- | --- | --- | --- |
| B1 Paranın Bedeli | 10 milyon yatar, 24 saat kuralı | 07:42, sayaç 24:00:00 | Telefonu siyah çantaya koyup meydandaki kırmızı bankın altına bırak | Uyurken çekilmiş oda fotoğrafı | A: Görevi yerine getir / B: Polisi ara |
| B2 | izleyici seçimine göre | | | | |

## İzleyici seçimleri
- B1 (render 2026-12-09, QA GEÇTİ 21/22, 31,7 sn; yayınlanmadı): yorum sayımı yayından sonra buraya yazılır.
- B1 teknik: plate render 4.181 sn (6 sahne, CPU swangle, 4 çekirdek); A/B ve CTA satırlarında altyazı kapalı (ekrandaki etiketler taşır); sahne içi kesmeler topic `beats` alanında.

## Sonraki bölüm için yeniden kullanım
- Yeni bölüm: `topics/milyon24-bN/` oluştur, `cartoon/lib/` klasörünü B1'den kopyala (sahne cache'i konu
  içi içerik özetine bağlı olduğundan kopya gerekir), yalnız yeni sahne TSX'lerini yaz.
- Seslendirme: yalnız yeni satırlar ElevenLabs'te üretilir; önce `account_get_usage` ile kredi kontrolü.
