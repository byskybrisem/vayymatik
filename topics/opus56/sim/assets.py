"""Final.tsx varlıkları: sahne plate'lerinden kart atlasları, Yapboz ilk karesi ve sahnelerin GERÇEK kaynak kodu.
  python3 assets.py <plate-klasörü>   (klasörde <sahne>/*.mp4)   ·   python3 assets.py --sources"""
import json, re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

R = Path(__file__).resolve().parents[1] / "cartoon"
SCENES = {"yapboz": "Yapboz", "skor": "Skor", "isim": "Isim", "kod": "Kod", "devre": "Devre", "sekoya": "Sekoya", "pankek": "Pankek", "fiyat": "Fiyat", "final": "Final"}
START = {"yapboz": 20, "skor": 8, "isim": 40, "kod": 45, "devre": 36, "sekoya": 34, "pankek": 34, "fiyat": 36}


def sources():
    out = {}
    for sid, name in SCENES.items():
        text = (R / f"{name}.tsx").read_text(encoding="utf-8")
        body = text[text.index("build={"):]
        lines = []
        for raw in body.splitlines():
            ind = min(4, (len(raw) - len(raw.lstrip())) // 4)
            for part in re.split(r"(?<=[;{])\s+", raw.strip()):
                while part:
                    lines.append(" " * ind + part[:40]); part = part[40:]
            if len(lines) > 74:
                break
        out[name] = lines[:74]
    (R / "lib/sources.json").write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")


def atlases(folder: Path):
    pub = R / "public"
    for sid, first in START.items():
        clip = next((folder / sid).glob("*.mp4"))
        with tempfile.TemporaryDirectory() as t:
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), "-vf", f"select='gte(n,{first})*not(mod(n-{first},3))',scale=300:534:flags=lanczos", "-vsync", "0", "-frames:v", "16", f"{t}/%02d.png"], check=True)
            files = sorted(Path(t).glob("*.png")); assert len(files) == 16, (sid, len(files))
            sheet = Image.new("RGB", (1200, 2136))
            for i, f in enumerate(files):
                sheet.paste(Image.open(f), ((i % 4) * 300, (i // 4) * 534))
            sheet.save(pub / f"card_{sid}.jpg", quality=84)
            if sid == "yapboz":
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-frames:v", "1", f"{t}/f.png"], check=True)
                Image.open(f"{t}/f.png").convert("RGB").save(pub / "loop.jpg", quality=94, subsampling=0)


sources()
if sys.argv[1:] and sys.argv[1] != "--sources":
    atlases(Path(sys.argv[1]))
