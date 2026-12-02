"""Premium cover: cartoon still of Mert + Sayaç (03:17) with series title and decision hook. Output 1080x1920."""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB").resize((1080, 1920), Image.LANCZOS)
ov = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def txt(xy, s, size, fill, stroke=8, anchor="mm"):
    f = ImageFont.truetype(B, size)
    d.text(xy, s, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(5, 8, 20, 255))
# top gradient for title legibility
grad = Image.new("L", (1, 600)); grad.putdata([int(235 * (1 - y / 600) ** 1.4) for y in range(600)])
ov.paste(Image.new("RGBA", (1080, 600), (3, 6, 18, 255)), (0, 0), grad.resize((1080, 600)))
txt((540, 150), "BU ŞEHİRDE", 150, (255, 255, 255, 255), 10)
txt((540, 275), "BÖLÜM 1 · HENÜZ ÖLMEDİN", 52, (255, 211, 107, 255), 6)
grad2 = Image.new("L", (1, 520)); grad2.putdata([int(240 * (y / 520) ** 1.3) for y in range(520)])
ov.paste(Image.new("RGBA", (1080, 520), (3, 6, 18, 255)), (0, 1400), grad2.resize((1080, 520)))
txt((540, 1640), "TRENE BİN mi?", 92, (77, 255, 176, 255), 8)
txt((540, 1750), "ŞEHİRDE KAL mı?", 92, (255, 90, 77, 255), 8)
txt((540, 1855), "KARARI SEN VER · A / B", 44, (255, 255, 255, 255), 5)
Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB").save(dst, quality=95)
print(dst)
