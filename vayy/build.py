"""Tek komutla Shorts üretimi: konu JSON → ses → zaman çizelgesi → müzik/SFX → miks → render → mux → QA → teslim."""
from __future__ import annotations

import copy
import os
import json
import shutil
import subprocess
import time
from pathlib import Path

import numpy as np
import soundfile as sf

from . import captions as cap
from .assets import ensure_public
from .audio import mix as mixmod
from .audio.music import compose
from .audio.sfx import render_sfx
from .geo import make_mask
from .paths import BRAND, ENGINE, ENGINE_PUBLIC, TOPICS, build_dir, deliver_dir
from .timeline import Resolver, build_scenes, visual_events, _convert
from .voice import SR_OUT, layout, render_voice_track, synth_lines


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def load_topic(topic_id: str) -> tuple[dict, dict]:
    topic = json.loads((TOPICS / topic_id.removesuffix("@wide") / "topic.json").read_text(encoding="utf-8"))
    brand = json.loads((BRAND / "brand.json").read_text(encoding="utf-8"))
    if topic_id.endswith("@wide"):
        brand["render"].update(width=1920, height=1080)
        brand["safe"].update(top=90, bottom=88, left=110, right=110)
        brand["captions"].update(centerY=870, maxWidth=1440, fontSize=60)
    v = dict(brand["voice"])
    v.update(topic.get("voice", {}))
    topic["voice"] = v
    return topic, brand


def _subst_detail(obj, topic):
    if isinstance(obj, dict):
        return {k: _subst_detail(v, topic) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_subst_detail(v, topic) for v in obj]
    if isinstance(obj, str) and obj.startswith("$detail."):
        return topic["detail_textures"][obj.split(".", 1)[1]]
    return obj


def _abs_durations(obj, res: Resolver, scene_start: float):
    """'dur': '@ref' -> saniye cinsinden süre (aynı sözlükteki 'from'a göre)."""
    if isinstance(obj, dict):
        if isinstance(obj.get("dur"), str) and obj["dur"].startswith("@"):
            fr = obj.get("from", 0)
            a = res.abs(fr) if isinstance(fr, str) else scene_start + float(fr)
            obj["dur"] = res.abs(obj["dur"]) - a
        for v in obj.values():
            _abs_durations(v, res, scene_start)
    elif isinstance(obj, list):
        for v in obj:
            _abs_durations(v, res, scene_start)


def _inject_words(scenes_src: list[dict], lines_by_id: dict, res: Resolver):
    for s in scenes_src:
        for t in s.get("props", {}).get("titles", []):
            lid = t.pop("wordsFromLine", None)
            if not lid:
                continue
            la = lines_by_id[lid]
            words = []
            for dw in la.parsed.display:
                w0 = la.words[dw.spoken[0]]
                words.append({"text": dw.text, "at": la.start + w0["start"] - 0.06, "style": dw.style})
            t["text"] = la.parsed.plain_text
            t["words"] = words  # mutlak saniye; aşağıda karelere çevrilir


def _inject_talk(obj, lines_by_id: dict, scene_start: float):
    """3D karakter dudak senkronu: {"talkFromLine": "satır"} -> talk: [{from,to}] (sahneye göre sn).
    Kelime aralıkları Piper fonem sürelerinden gelir; motor bunları ağız hareketine çevirir."""
    if isinstance(obj, dict):
        lid = obj.pop("talkFromLine", None)
        if lid:
            selected = lid if isinstance(lid, list) else [lid]
            obj["talk"] = [{"from": round(la.start + w["start"] - scene_start, 3), "to": round(la.start + w["end"] - scene_start, 3)} for key in selected for la in [lines_by_id[key]] for w in la.words]
        for v in obj.values():
            _inject_talk(v, lines_by_id, scene_start)
    elif isinstance(obj, list):
        for v in obj:
            _inject_talk(v, lines_by_id, scene_start)


def build(topic_id: str, render: bool = True, stills: list[int] | None = None, concurrency: int = 4, crf: int | None = None, *, prepare_composite: bool = False) -> dict:
    t_start = time.time()
    topic, brand = load_topic(topic_id)
    from .cartoon import validate_topic
    cartoon = validate_topic(topic_id, topic)
    if prepare_composite and (not cartoon or render or stills):
        raise ValueError('Composite preparation is only for native cartoon scenes without a local render')
    if prepare_composite and os.environ.get('VAYY_CARTOON_REQUIRE_CACHE') != '1':
        raise ValueError('Distributed preparation requires validated plate cache')
    from .studio.performance import slots, stage
    concurrency = slots(concurrency)
    fps = brand["render"]["fps"]
    W, H = brand["render"]["width"], brand["render"]["height"]
    bdir = build_dir(topic_id)
    ddir = deliver_dir(topic_id)

    if fps != 30 or (W,H) != ((1920,1080) if topic_id.endswith("@wide") else (1080,1920)):
        raise ValueError("Üretim yalnızca Full HD / 30 FPS destekler")
    # 1) Seslendirme
    log("1/8 Seslendirme")
    if topic_id.removesuffix("@wide") not in {"atolye","rotor-benchmark","redbull","zirve"} and (topic["voice"].get("provider")!="external" or "Dzgub2SzfGvifooR4JMV" not in topic["voice"].get("name","")):
        raise ValueError("Furkan ElevenLabs ses kaydı gerekli")
    with stage(bdir,"voice"):
        lines = synth_lines(topic, bdir / "voice", log=log)
    speech_end = layout(lines, topic["voice"].get("lead_in", 0.25))
    total = round(speech_end + topic["voice"].get("tail", 0.8), 3)
    if topic.get("duration"):  # sabit süreli videolar (ör. 8 sn demo / reklam)
        if speech_end > topic["duration"]:
            raise ValueError(f"Seslendirme ({speech_end:.2f} sn) sabit süreyi ({topic['duration']} sn) aşıyor")
        total = float(topic["duration"])
    total = round(np.ceil(total * fps) / fps, 4)
    res = Resolver(lines, total)
    lines_by_id = {l.id: l for l in lines}
    log(f"    süre: {total:.2f} sn ({len(lines)} satır)")

    # 2) Zaman çizelgesi
    log("2/8 Zaman çizelgesi ve altyazılar")
    scenes_src = _subst_detail(copy.deepcopy(topic["scenes"]), topic)
    _inject_words(scenes_src, lines_by_id, res)
    for s in scenes_src:
        st = res.abs(s["start"])
        _abs_durations(s.get("props", {}), res, st)
        _inject_talk(s.get("props", {}), lines_by_id, st)
        # words[].at mutlak saniye -> sahneye göre kare
        for t in s.get("props", {}).get("titles", []):
            if "words" in t:
                for w in t["words"]:
                    w["at"] = w["at"] - st  # saniye (sahneye göre); _convert kareye çevirir
    scenes = build_scenes({"scenes": scenes_src}, res, fps)
    cap_lines = [l for l, src in zip(lines, topic["lines"]) if src.get("captions", True)]
    pages = cap.pages(cap.display_words(cap_lines))
    cap_json = cap.caption_pages_json(pages, fps)
    disclaimers = [{"text": d["text"], "from": int(round(res.abs(d["start"]) * fps)), "to": int(round(res.abs(d["end"]) * fps))} for d in topic.get("disclaimers", [])]
    timeline = {
        "topic": topic_id,
        "fps": fps,
        "width": W,
        "height": H,
        "durationInFrames": int(round(total * fps)),
        "brand": {k: brand[k] for k in ("name", "colors", "safe", "captions", "watermark")},
        "audioSrc": "current/mix.wav",
        "scenes": scenes,
        "captions": cap_json,
        "disclaimer": disclaimers,
        "foreignWords": topic.get("foreign_words", []),
    }

    if render:
        for scene in scenes:
            if scene["type"]=="world3d":
                scene["props"].setdefault("stage",{})["scale"]=1
    ensure_public()
    cur = ENGINE_PUBLIC / "current"
    if cur.exists():
        shutil.rmtree(cur)
    cur.mkdir(parents=True)
    physics = {"fracture", "water-baffle", "fire-plume"}
    if any(s["type"] == "cinematic" and
           (render or stills or s["props"].get("template") in physics) for s in scenes):
        from .studio import prepare
        with stage(bdir,"scene-preparation"):
            prepare(timeline, cur, preview=bool(stills) and not render)

    # 3) Müzik
    log("3/8 Müzik (prosedürel, özgün)")
    m = topic["music"]
    sections = {k: res.abs(v) for k, v in m["sections"].items()}
    hits = [(res.abs(h["at"]), h["kind"]) for h in m.get("hits", [])]
    risers = [(res.abs(r["to"]), r["dur"]) for r in m.get("risers", [])]
    music = compose(total, sections, hits, risers, bpm=m.get("bpm", 120), seed=m.get("seed", 7), style=m.get("style", "story"))

    # 4) Efektler
    log("4/8 Ses efektleri")
    events = []
    from .studio.drop import expand
    for scene, source in zip(scenes, scenes_src):
        expand(scene, fps, events, source.get("drop"))
        for beat in scene["props"].get("bakedEvents", []):
            frame = beat["frame"]
            scene["props"].setdefault("beats", []).append(frame)
            events.append({"type": beat["type"], "t": (scene["from"] + frame) / fps,
                           "seed": frame + 42, "gain": -16})
    baked_events = list(events)
    for e in topic.get("sfx", []):
        e = dict(e)
        e["t"] = res.abs(e.pop("at"))
        events.append(e)
    sfx = render_sfx(events, total)

    event_sync = [{"type": event["type"], "visual_frame": round(event["t"] * fps),
                   "parameters": {"seed": event["seed"]}} for event in baked_events]
    # 5) Miks
    log("5/8 Miks + loudness")
    voice = render_voice_track(lines, total)
    mixed, astats = mixmod.master(voice, music, sfx, brand.get("mix"))
    sf.write(bdir / "mix.wav", mixed, SR_OUT, subtype="PCM_24")
    sf.write(bdir / "voice_dry.wav", voice, SR_OUT, subtype="PCM_24")
    sf.write(bdir / "music.wav", music, SR_OUT, subtype="PCM_16")
    log(f"    {astats}")

    # 6) Motor girdileri
    if cartoon:
        from .cartoon import prepare as prepare_cartoon
        with stage(bdir, "cartoon-preparation"):
            prepare_cartoon(timeline, cur, TOPICS / topic_id.removesuffix("@wide") / "cartoon", concurrency, bdir, render_missing=bool(render or stills or prepare_composite))
    log("6/8 Motor girdileri (engine/public/current)")
    geo = topic.get("geo", {})
    make_mask(cur / "geo_mask.png", geo.get("highlight_a"), geo.get("highlight_b"))
    shutil.copy2(bdir / "mix.wav", cur / "mix.wav")
    (cur / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False), encoding="utf-8")
    (bdir / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1), encoding="utf-8")
    meta = {
        "total": total,
        "lines": [{"id": l.id, "start": l.speech_start, "end": l.speech_end, "text": l.parsed.plain_text, "tts": l.parsed.tts_text, "words": [{"text": w["text"], "start": round(l.start + w["start"], 3), "end": round(l.start + w["end"], 3)} for w in l.words]} for l in lines],
        "visual_events": visual_events(scenes, fps),
        "audio": astats,
        "event_sync": event_sync,
        "sfx_events": [{"type": e["type"], "t": round(e["t"], 3)} for e in events],
        "sections": sections,
    }
    (bdir / "build_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    from .studio.manifest import manifest
    plan = manifest(topic, timeline, meta["lines"], meta["sfx_events"])
    (bdir / "scene-manifest.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")

    # Altyazı/metin teslimleri (render'dan bağımsız)
    (ddir / "Subtitles.srt").write_text(cap.srt(lines), encoding="utf-8")

    out = {"total": total, "build": str(bdir), "deliver": str(ddir), "audio": astats}
    if stills:
        log(f"   kareler: {stills}")
        subprocess.run(["node", "still.mjs", "--frames", ",".join(map(str, stills)), "--dir", str(bdir / "stills"), "--scale", "0.5"], cwd=ENGINE, check=True)
    if not render:
        log(f"Bitti (render atlandı) · {time.time() - t_start:.0f} sn")
        return out

    # 7) Render
    log("7/8 Render (Remotion + WebGL)")
    raw = bdir / "video_noaudio.mp4"
    cmd = ["node", "render.mjs", "--out", str(raw), "--concurrency", str(concurrency), "--crf", str(crf or brand["render"]["crf"]), "--preset", brand["render"].get("preset", "slow"), "--log", str(bdir / "render_log.json")]
    from .studio.session import Session
    with Session(bdir) as session:
        picture = copy.deepcopy(timeline)
        session.plates(picture, cur, concurrency)
        (cur / "timeline.json").write_text(json.dumps(picture,ensure_ascii=False))
        with stage(bdir,"remotion-composite",frames=timeline["durationInFrames"]):
            if topic.get("checkpoints", True):
                from .studio.checkpoint import render_chunks
                render_chunks(cmd, picture, bdir / "checkpoints", raw, runner=session.run)
            else:
                session.run(cmd)
    # QA and thumbnail tools use the authored timeline.
    (cur / "timeline.json").write_text(json.dumps(timeline,ensure_ascii=False))

    out["video"] = str(finalize_picture(topic_id))
    log(f"Video: {out['video']} · toplam {time.time() - t_start:.0f} sn")
    return out


def build_deliver_qa(topic_id: str, concurrency: int = 4, crf: int | None = None, qa: bool = True) -> bool:
    """`vayy build`: render (resumable caches/checkpoints), then delivery texts and the full QA."""
    build(topic_id, render=True, concurrency=concurrency, crf=crf)
    if not qa:
        return True
    from .deliver import deliver
    from .qa import run_qa
    from .studio.performance import stage
    with stage(build_dir(topic_id), "metadata-thumbnail-delivery"):
        deliver(topic_id)
    with stage(build_dir(topic_id), "content-audio-qa"):
        return run_qa(topic_id)


def finalize_picture(topic_id: str) -> Path:
    """Record the validated picture origin, then mux once; shared by local and distributed builds."""
    import hashlib
    from .studio import check_clip
    bdir = build_dir(topic_id)
    raw = bdir / "video_noaudio.mp4"
    timeline = json.loads((bdir / "timeline.json").read_text())
    check_clip(raw, dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"],
                         frames=timeline["durationInFrames"]))
    with raw.open("rb") as stream:
        digest=hashlib.file_digest(stream,"sha256").hexdigest()
    proof=bdir/"picture-origin.json"
    temporary=proof.with_suffix(".tmp")
    temporary.write_text(json.dumps(dict(sha256=digest,timeline={k:timeline[k] for k in ("fps","width","height","scenes")})))
    temporary.replace(proof)
    return mux(topic_id)


def mux(topic_id: str) -> Path:
    """Görüntü akışını kopyalayarak sesi ekler (ses değişince yalnızca bu adım tekrarlanır)."""
    topic, _ = load_topic(topic_id)
    bdir, ddir = build_dir(topic_id), deliver_dir(topic_id)
    raw = bdir / "video_noaudio.mp4"
    log("8/8 Mux (AAC 320k, faststart)")
    final = ddir / f"{topic['output_name']}.mp4"
    from tempfile import TemporaryDirectory
    from .studio.delivery import validate, native_sources
    import hashlib
    proof=bdir/"picture-origin.json"
    if proof.exists():
        origin=json.loads(proof.read_text())
        with raw.open("rb") as stream:
            if hashlib.file_digest(stream,"sha256").hexdigest()!=origin["sha256"]:
                raise ValueError("Görüntü değişmiş; doğrulanmış render gerekli")
        native_sources(origin["timeline"],topic_id.endswith("@wide"))
        if any(s["type"] == "cartoon" for s in origin["timeline"]["scenes"]):
            current_timeline = json.loads((bdir / "timeline.json").read_text())
            if current_timeline["scenes"] != origin["timeline"]["scenes"]:
                raise ValueError("Cartoon timeline or source plates changed; run build before remux")
    else:
        raise ValueError("Kaynak çözünürlük kaydı eksik. Önce doğal çözünürlükte build çalıştırın.")
    from .studio.performance import stage
    with TemporaryDirectory(dir=ddir) as tmp:
        candidate=Path(tmp)/"candidate.mp4"
        with stage(bdir,"ffmpeg-mux"):
            subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", str(raw), "-i", str(bdir / "mix.wav"),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
        "-shortest", "-movflags", "+faststart", "-metadata", "title=" + topic["metadata"]["title"],
        "-metadata", "artist=VAYYMATİK", str(candidate),
            ], check=True)
        with stage(bdir,"delivery-qa"):
            validate(candidate, topic_id.endswith("@wide"),round(json.loads((bdir/"build_meta.json").read_text())["total"]*30))
        with stage(bdir,"delivery"):
            candidate.replace(final)
    return final
