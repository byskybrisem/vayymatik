"""Komut satırı: python -m vayy <komut> <konu>

  build <konu>        Ses + müzik + render + QA + teslim dosyaları (tek komut)
  produce <konu>      Ön kontrol (konu, Furkan MP3'leri) + kapasite + build + QA + production-report.json
  audio <konu>        Yalnızca ses/zaman çizelgesi (render yok)
  remux <konu>        Sesi yeniden üret, mevcut görüntüyle birleştir (görüntü yeniden render edilmez)
  stills <konu> 0,90  Seçili kareleri PNG olarak üret
  qa <konu>           Var olan MP4 için kalite kontrol
  deliver <konu>      Metin teslimleri + kapak görseli
"""
from __future__ import annotations

import argparse
import sys


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="vayy", description="VAYYMATİK Shorts üretim hattı")
    ap.add_argument("command", choices=["build", "produce", "audio", "remux", "stills", "qa", "deliver"])
    ap.add_argument("topic")
    ap.add_argument("frames", nargs="?", default="")
    ap.add_argument("--concurrency", type=int, default=4)
    ap.add_argument("--crf", type=int, default=None)
    ap.add_argument("--no-qa", action="store_true")
    a = ap.parse_args(argv)

    from . import build as b

    if a.command == "audio":
        b.build(a.topic, render=False)
        return 0
    if a.command == "remux":
        b.build(a.topic, render=False)
        b.mux(a.topic)
        return 0
    if a.command == "stills":
        frames = [int(x) for x in a.frames.split(",") if x.strip()] or [0]
        b.build(a.topic, render=False, stills=frames)
        return 0
    if a.command == "build":
        return 0 if b.build_deliver_qa(a.topic, a.concurrency, a.crf, qa=not a.no_qa) else 2
    if a.command == "produce":
        from .produce import produce

        return produce(a.topic, concurrency=a.concurrency, crf=a.crf)
    if a.command == "qa":
        from .qa import run_qa

        return 0 if run_qa(a.topic) else 2
    if a.command == "deliver":
        from .deliver import deliver

        deliver(a.topic)
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
