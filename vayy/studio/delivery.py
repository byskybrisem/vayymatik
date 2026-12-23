"""Mandatory delivery contract, also used by remux and standalone QA."""
import json
import struct
import subprocess
from fractions import Fraction


def validate(path, wide, frames, fps=30):
    result = subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(path)])
    streams = json.loads(result)["streams"]
    v = next((s for s in streams if s["codec_type"]=="video"), {})
    a = next((s for s in streams if s["codec_type"]=="audio"), {})
    size = (1920,1080) if wide else (1080,1920)
    if (v.get("width"),v.get("height")) != size or v.get("codec_name")!="h264" or v.get("pix_fmt")!="yuv420p":
        raise ValueError("Final görüntü biçimi veya boyutu hatalı")
    if a.get("codec_name")!="aac" or a.get("channels")!=2 or a.get("sample_rate")!="48000":
        raise ValueError("Final AAC stereo ses eksik")
    if abs(float(a["duration"])-frames/fps)>1/30 or Fraction(v["avg_frame_rate"])!=fps:
        raise ValueError("Ses süresi veya final FPS hatalı")
    # Each packet is a real presentation time, including reordered H.264 B frames.
    raw = subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_packets",
           "-show_entries","packet=pts","-of","json",str(path)])
    pts=sorted(int(p["pts"]) for p in json.loads(raw)["packets"])
    unit=Fraction(v["time_base"])
    if len(pts)!=frames or any(abs(t*unit-Fraction(i,fps))>unit/2 for i,t in enumerate(pts)):
        raise ValueError("Eksik kare veya düzensiz FPS zamanlaması")
    with path.open("rb") as stream:
        while header:=stream.read(8):
            size,kind=struct.unpack(">I4s",header)
            header_size=8
            if size==1:
                size=struct.unpack(">Q",stream.read(8))[0]
                header_size=16
            if kind==b"moov":
                break
            if kind==b"mdat" or size<header_size:
                raise ValueError("MP4 faststart eksik")
            stream.seek(size-header_size,1)
        else:
            raise ValueError("MP4 moov eksik")
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-map","0:v:0","-map","0:a:0","-f","null","-"],check=True)


def native_sources(timeline, wide):
    expected=[1920,1080] if wide else [1080,1920]
    if [timeline["width"],timeline["height"]]!=expected or timeline["fps"] not in (30,60):
        raise ValueError("Önizleme zaman çizelgesi teslim edilemez")
    from ..cartoon import REVISION
    for scene in timeline["scenes"]:
        p=scene["props"]
        if scene["type"]=="cartoon" and (p.get("sourceSize")!=expected or p.get("renderProfile")!="PRODUCTION" or p.get("renderBackend")!="cartoon-skill@"+REVISION):
            raise ValueError("Cartoon kaynak klibi doğal Full HD ve doğrulanmış olmalı")
        if scene["type"]=="cinematic" and (p.get("sourceSize")!=expected or p.get("renderProfile")=="PREVIEW"):
            raise ValueError("Blender kaynak klibi doğal Full HD olmalı")
        if scene["type"]=="world3d" and p.get("stage",{}).get("scale",1)<1:
            raise ValueError("ThreeCanvas önizleme ölçeğiyle teslim edilemez")
