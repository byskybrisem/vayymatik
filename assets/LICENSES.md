# Varlıklar — kaynak ve lisans

| Dosya | Kaynak | Lisans | SHA-256 |
|---|---|---|---|
| `textures/bmng_200407_topo_bathy_5400x2700.jpg` | NASA Earth Observatory, Blue Marble Next Generation w/ Topography & Bathymetry, Temmuz 2004 — `assets.science.nasa.gov/.../july/world.topo.bathy.200407.3x5400x2700.jpg` | Kamu malı (NASA) | `4f4240673a3a1b173d61b92ca4b07bac5fd17059ea5f725ba6da5a9c5386b7ba` |
| `textures/bmng_200407_newmexico_240ppd.jpg` | Aynı veri setinin 500 m çözünürlüklü A1 karosundan (21600×21600) kesit: 41°K–26°K, 114°B–96°B (Stratos bölgesi) | Kamu malı (NASA) | `7f55645e6853badfeabf8674b94ce47553d1d0fc2a0f8bcf493c199882383f05` |
| `geo/ne_50m_admin_0_countries.zip` | Natural Earth 1:50m Cultural Vectors — Admin 0 Countries (`naciscdn.org`) | Kamu malı | — |

NASA görselleri NASA'nın onayını ima edecek şekilde kullanılmaz. Shader içinde dokular yalnızca canlandırma zemini olarak kullanılır; sahneler videoda "TEMSİLİ" etiketiyle işaretlenir.
Ses modeli (`tr_TR-fahrettin-medium`, CC0 veri seti) depoya eklenmez; `vayy/assets.py` Hugging Face'ten indirip SHA-256 ile doğrular.

## Seslendirme modeli — lisans notu (2026-11-24 doğrulandı)
`tr_TR-fahrettin-medium` model kartı (huggingface.co/rhasspy/piper-voices, v1.0.0): veri seti NabuCasa voice-datasets, **CC0**;
model, ABD İngilizcesi **lessac** sesinden ince ayarlanmıştır (lessac veri seti: Blizzard Challenge 2013 lisansı, cstr.ed.ac.uk).
Piper yazılımı açık kaynaktır; üretilen ses dosyaları için ayrıca telif talep edilmez. Türkçe veri CC0 olduğu için ticari kullanım
yaygın kabul görür; ancak taban modelin lessac verisinden türemesi nedeniyle **tam hukuki kesinlik isteyen ticari projelerde**
bu durum değerlendirilmelidir. Alternatifler: `tr_TR-fettah-medium` (aynı lisans durumu), `tr_TR-dfki-medium` (CC BY-NC-SA — ticari
kullanıma **uygun değil**), espeak-ng (GPL yazılım, çıktı serbest; robotik ses), kendi kaydınız.

## 3D motor varlıkları
`engine/src/three` altındaki tüm geometri, karakter, şehir, banknot ("VAYY" kurgusal tasarım) ve dokular koddan üretilir; dış görsel/model dosyası yoktur.
Three.js (MIT), @react-three/fiber (MIT), @remotion/three (Remotion lisansı: bireyler/≤3 kişilik şirketler ücretsiz).

Atölye karakter hareketleri, top ve tezgâh, kırılma/su/yanma örnekleri, tünel, fabrika, ses efektleri ve kamera hareketleri depo koduyla prosedürel üretilir. Referans videolardan görsel veya ses alınmaz.

V2.1 parametrik varlıkları aynı deponun üretim dallarından seçildi. Şerit metre (tape-measure-hook), asansör (asansor-halati), uçak dış gövdesi (jet-ejection), Dünya kesiti (earth-tunnel) ve Satürn (saturn) kaynakları prosedüreldir. Dünya yüzeyi yukarıdaki NASA Blue Marble dokusunu kullanır. Bu aktarım harici model, yeni texture veya ses içermez.

## İnsan karakter modeli (V3 anatomi)
| Dosya | Kaynak | Lisans | SHA-256 |
|---|---|---|---|
| `models/human/human_mpfb_default_rig.glb` | MPFB2 v2.0.18 (MakeHuman Community, `makehumancommunity/mpfb2`) ile üretilmiş temel insan + `default` rig + skin weights, glTF 2.0 export | Kod: GPL-3.0-or-later (üretici araç, çıktıya bulaşmaz); temel varlıklar: CC0 1.0 (`LICENSE.md` §C); üretilen çıktı: kısıtsız (`LICENSE.md` §D) | `e60b9814eb39680622e90c9a239c5e0c18d7c6c77ccc0fe268aca53fad80a244` |

Üretim betiği: `scripts/anatomy/mpfb_export_base.py` (Blender 4.2.5 headless, MPFB2 extension olarak yüklü). Üçüncü taraf kıyafet/saç eklenmeden önce her biri ayrı doğrulanıp bu tabloya eklenecek.
| `models/human/human_mpfb_anim_v2.glb` | Aynı MPFB2 temel insan + rig; `scripts/anatomy/mpfb_add_clips.py` ile `idle` (göğüs nefesi) ve `gesture_right_arm` (sağ kol yan kaldırma, dirsek 60°) klipleri eklendi | Aynı: temel varlıklar CC0 1.0, çıktı kısıtsız | `341e1e004adc19c3dad92c78353c7bc0fdf88e17a800c4526e2c0eb8b5b51e48` |

### Güncel insan modeli (yardımcı geometri temizlendi)
Önceki iki GLB (`human_mpfb_default_rig.glb`, `human_mpfb_anim_v2.glb`) MPFB yardımcı geometrisini (saç kartları, etek, taytlar, eklem küpleri, genital helper) içeriyordu; kaldırıldı.

| Dosya | Kaynak | Lisans | SHA-256 |
|---|---|---|---|
| `models/human/human_mpfb_clean_rig.glb` | MPFB2 v2.0.18 temel insan; yardımcı grupları (HelperGeometry, JointCubes, helper-skirt/tights/hair/genital) silindi; nötr cilt materyali; 163 kemikli default rig; `scripts/anatomy/mpfb_export_clean.py` | Aynı: temel varlık CC0 1.0, çıktı kısıtsız | `e46a7483aba733586d26a92d72b770156ceebf4b6f22739d97c881dcc3caa0ae` |
| `models/human/human_mpfb_clean_anim.glb` | Yukarıdaki + `idle`, `gesture_right_arm` ve `grip_right` (sağ parmak kıvırma) klipleri; `scripts/anatomy/mpfb_add_grip.py`; `scripts/anatomy/mpfb_add_clips.py` | Aynı | `e834309a1b23a7cb725940045af18b5b3c7d47fe64aa1fd4afba7f0f9a553063` |
