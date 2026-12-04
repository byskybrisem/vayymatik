"""FABRİKATÖR reklamı ortak zaman çizelgesi (saniye, 30 fps)."""
FPS = 30
W, H = 1080, 1920
# Furkan satırları: gerçek MP3 süreleri (ffprobe) ve satır başlangıçları.
LINES = [
    ("hook", 0.15, 1.802),
    ("kur", 2.25, 5.407),
    ("hat", 7.95, 4.519),
    ("siparis", 12.77, 4.676),
    ("buyu", 17.75, 4.441),
    ("cta", 22.50, 3.553),
]
TOTAL = 27.2
FRAMES = round(TOTAL * FPS)
# Telefon ekranı: (çıkış başlangıcı, çıkış bitişi, kayıt başlangıcı) saniye.
SEGMENTS = [
    (1.9, 7.8, 1.6),     # işe alım, hat ataması
    (7.8, 12.6, 15.3),   # hareketli 3B fabrika (kayıtta 15-20,5 sn)
    (12.6, 17.6, 26.4),  # siparişler, kabul et
    (17.6, 22.4, 48.4),  # banka
]
CROP_TOP = 190  # durum çubuğu, kayıt noktası, TestFlight yazısı atılır
