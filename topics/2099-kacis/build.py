#!/usr/bin/env python3
"""2099 - Insanligin Son Gunu / Bolum 1: Kacis. Higgsfield klipleri + ElevenLabs Furkan + SFX -> tek MP4.

Kullanim: python3 build.py   (clips/s1..s6.mp4, voice/narration.mp3, sfx/*.mp3 gerekir)
"""
import json, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).parent
CLIPS = [ROOT / "clips" / f"s{i}.mp4" for i in range(1, 7)]
VOICE = ROOT / "voice" / "narration.mp3"
SFX = ROOT / "sfx"
OUT_DIR = ROOT / "out"
OUT_DIR.mkdir(exist_ok=True)
VOICE_OFFSET = 2.0  # anlatim, ilk saniyelerdeki aksiyondan sonra baslar
W, H, FPS = 1080, 1920, 30

# ElevenLabs kelime zamanlari (orijinal, saniye): (metin, baslangic, bitis)
CUES = [
    [("Yıl", 0.0, 0.24), ("2099.", 0.4, 1.92)],
    [("İnsanlık,", 1.96, 2.56), ("kendi", 2.72, 2.96), ("yarattığı", 3.04, 3.44)],
    [("yapay", 3.52, 3.84), ("zekâya", 3.92, 4.32), ("karşı", 4.44, 4.64), ("savaşı", 4.72, 5.04), ("kaybetti.", 5.12, 5.92)],
    [("Şehirler", 6.16, 6.64), ("artık", 6.72, 7.04), ("makinelerin", 7.12, 7.68), ("kontrolünde.", 7.76, 8.68)],
    [("Üç", 8.96, 9.08), ("gündür", 9.12, 9.44), ("saklanıyorsun.", 9.48, 10.4)],
    [("Ancak", 10.56, 10.88), ("bugün", 10.96, 11.2), ("insanlığın", 11.36, 11.92), ("kaderini", 12.0, 12.4)],
    [("değiştirebilecek", 12.48, 13.2), ("bir", 13.28, 13.36), ("cihaz", 13.44, 13.68), ("buldun.", 13.76, 14.16)],
    [("Cihaz", 14.64, 14.88), ("sana", 14.96, 15.2), ("iki", 15.28, 15.44), ("seçenek", 15.52, 15.84), ("sunuyor.", 15.92, 16.52)],
    [("Yapay", 16.72, 17.04), ("zekânın", 17.12, 17.52), ("merkezine", 17.64, 18.08), ("sızmak", 18.16, 18.56)],
    [("ya", 18.88, 18.96), ("da", 19.04, 19.12), ("yer", 19.2, 19.36), ("altında", 19.44, 19.76), ("saklanan", 19.8, 20.24)],
    [("direnişçilere", 20.36, 20.96), ("ulaşmak.", 21.08, 21.6)],
    [("Ama", 22.0, 22.16), ("robotlar", 22.32, 22.64), ("seni", 22.72, 22.88), ("bulmak", 22.96, 23.2), ("üzere.", 23.28, 23.6)],
    [("Karar", 24.0, 24.24), ("vermek", 24.32, 24.56), ("zorundasın.", 24.6, 25.2)],
    [("A", 25.68, 25.84), ("mı,", 25.92, 26.4), ("B", 26.48, 26.64), ("mi?", 26.72, 26.88)],
    [("Hikâyenin", 27.36, 27.84), ("devamını", 27.92, 28.32), ("sen", 28.4, 28.56), ("belirle.", 28.64, 29.28)],
]


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-4000:])
        raise SystemExit(f"komut basarisiz: {' '.join(map(str, cmd))[:200]}")
    return r.stdout


def dur(p):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)]).strip())


def ass_time(t):
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def build_ass(total):
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Sub,DejaVu Sans,62,&H00FFFFFF,&H0000E6FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,6,2,2,70,70,330,1
Style: CardA,DejaVu Sans,58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
Style: Box,DejaVu Sans,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Cta,DejaVu Sans,52,&H0000E6FF,&H0000E6FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,5,2,5,0,0,0,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
    ev = []
    for words in CUES:
        s = words[0][1] + VOICE_OFFSET
        e = words[-1][2] + VOICE_OFFSET + 0.25
        parts = []
        t = s
        for w, ws, we in words:
            ws += VOICE_OFFSET
            we += VOICE_OFFSET
            gap = max(0, ws - t)
            k = int(round((we - ws) * 100))
            if gap > 0.001:
                parts.append(f"{{\\k{int(round(gap * 100))}}}")
            parts.append(f"{{\\kf{k}}}{w} ")
            t = we
        text = "{\\fad(80,120)\\fscx92\\fscy92\\t(0,120,\\fscx100\\fscy100)}" + "".join(parts).strip()
        ev.append(f"Dialogue: 1,{ass_time(s)},{ass_time(e)},Sub,,0,0,0,,{text}")

    # Final karar ekrani
    t0 = 32.0
    t1 = total
    def rect(x, y, w, h, color, alpha):
        return (f"{{\\an7\\pos({x},{y})\\1c{color}\\1a{alpha}\\bord4\\3c&HFFFFFF&\\3a&H40&\\p1}}"
                f"m 0 0 l {w} 0 {w} {h} 0 {h}{{\\p0}}")
    ya, yb, bh = 1020, 1230, 170
    for (y, col, label, rest, delay) in (
        (ya, "&HC8641E&", "A", "Yapay zekânın merkezine sız.", 0.0),
        (yb, "&H1E8CE6&", "B", "Yer altındaki direnişçilere ulaş.", 0.45),
    ):
        a = t0 + delay
        ev.append(f"Dialogue: 2,{ass_time(a)},{ass_time(t1)},Box,,0,0,0,,{{\\fad(180,0)}}{rect(70, y, 940, bh, col, '&H55&')}")
        ev.append(
            f"Dialogue: 3,{ass_time(a)},{ass_time(t1)},CardA,,0,0,0,,"
            f"{{\\an4\\pos(120,{y + bh // 2})\\fad(180,0)\\fs96}}{label}{{\\fs42}}  —  {rest}"
        )
    ev.append(
        f"Dialogue: 3,{ass_time(t0 + 1.2)},{ass_time(t1)},Cta,,0,0,0,,"
        f"{{\\an5\\pos({W // 2},1520)\\fad(250,0)}}Yorumlarda seçimini yap."
    )
    return hdr + "\n".join(ev) + "\n"


def main():
    for p in CLIPS + [VOICE]:
        if not p.exists():
            raise SystemExit(f"eksik: {p}")
    durs = [dur(p) for p in CLIPS]
    total = sum(durs)
    print("klip sureleri:", [round(d, 2) for d in durs], "toplam", round(total, 2))

    (OUT_DIR / "subs.ass").write_text(build_ass(total), encoding="utf-8")

    # Video: her klip 1080x1920 / 30 fps, kisa capraz gecis yok (sert kesim, aksiyon), hafif sinematik gradyan + vinyet + tane
    vf_inputs, v_labels = [], []
    for i, p in enumerate(CLIPS):
        vf_inputs += ["-i", str(p)]
        v_labels.append(
            f"[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},fps={FPS},setsar=1,format=yuv420p[v{i}]"
        )
    concat = "".join(f"[v{i}]" for i in range(len(CLIPS))) + f"concat=n={len(CLIPS)}:v=1:a=0[vc]"
    post = (
        "[vc]eq=contrast=1.06:saturation=1.08,vignette=PI/6,noise=alls=3:allf=t,"
        f"ass={OUT_DIR / 'subs.ass'}[vout]"
    )

    # Ses zaman cizelgesi (saniye); sure toplamina gore kirpilir
    sfx_inputs = [
        # (dosya, baslangic_ss, kullanilacak_sure, timeline_baslangic, ses, fade_in, fade_out, loop)
        ("crush.mp3", 0.0, 4.2, 0.0, 1.0, 0.0, 0.5, False),
        ("boom.mp3", 0.0, 4.0, 3.4, 0.7, 0.0, 1.0, False),
        ("drone.mp3", 20.0, 14.0, 4.2, 0.30, 1.5, 2.0, False),
        ("door.mp3", 0.0, 4.5, 11.3, 0.8, 0.0, 0.8, False),
        ("powerup.mp3", 0.0, 3.0, 17.3, 0.9, 0.0, 0.6, False),
        ("holo.mp3", 0.0, 6.5, 17.9, 0.40, 0.3, 1.0, True),
        ("alarm.mp3", 0.0, 14.5, 24.0, 0.45, 0.8, 1.5, False),
        ("steps.mp3", 0.0, 10.0, 22.8, 0.85, 2.0, 1.2, False),
        ("riser.mp3", 0.0, 14.7, 23.8, 0.55, 0.0, 0.0, False),
        ("boom.mp3", 0.0, 5.0, 28.4, 0.9, 0.0, 1.5, False),
        ("boom.mp3", 0.0, 5.0, 33.2, 0.7, 0.0, 2.0, False),
    ]
    a_inputs = ["-i", str(VOICE), "-i", str(SFX / "music.mp3")]
    for f, *_ in sfx_inputs:
        a_inputs += ["-i", str(SFX / f)]
    nv = len(CLIPS)
    vi, mi = nv, nv + 1
    chains = [
        f"[{vi}:a]adelay={int(VOICE_OFFSET * 1000)}|{int(VOICE_OFFSET * 1000)},highpass=f=70,"
        "acompressor=threshold=-18dB:ratio=3:attack=5:release=120,volume=1.35,asplit=2[voice][vsc]",
        f"[{mi}:a]atrim=0:{total},volume=0.55,afade=t=in:d=1.0,afade=t=out:st={total - 1.5}:d=1.5[mus]",
        "[mus][vsc]sidechaincompress=threshold=0.04:ratio=6:attack=15:release=350[musd]",
    ]
    sfx_labels = []
    for k, (f, ss, d, t, vol, fi, fo, loop) in enumerate(sfx_inputs):
        idx = nv + 2 + k
        loopf = "aloop=loop=-1:size=44100," if loop else ""
        fade = ""
        if fi:
            fade += f",afade=t=in:d={fi}"
        if fo:
            fade += f",afade=t=out:st={max(d - fo, 0)}:d={fo}"
        ms = int(t * 1000)
        chains.append(
            f"[{idx}:a]{loopf}atrim=start={ss}:duration={d},asetpts=PTS-STARTPTS{fade},volume={vol},"
            f"adelay={ms}|{ms}[sx{k}]"
        )
        sfx_labels.append(f"[sx{k}]")
    mixin = "[voice][musd]" + "".join(sfx_labels)
    chains.append(
        f"{mixin}amix=inputs={2 + len(sfx_labels)}:duration=longest:normalize=0,"
        f"atrim=0:{total},alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=9[aout]"
    )

    fc = ";".join(v_labels + [concat, post] + chains)
    out = OUT_DIR / "2099_bolum1_kacis.mp4"
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + vf_inputs + a_inputs + [
        "-filter_complex", fc, "-map", "[vout]", "-map", "[aout]", "-dn", "-map_metadata", "-1",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-maxrate", "16M", "-bufsize", "32M", "-profile:v", "high", "-pix_fmt", "yuv420p",
        "-r", str(FPS), "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", "-t", f"{total:.3f}",
        str(out),
    ]
    run(cmd)
    print("OK", out, round(dur(out), 2), "sn")


if __name__ == "__main__":
    main()
