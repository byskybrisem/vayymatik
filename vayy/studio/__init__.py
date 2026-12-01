"""Content-addressed Cycles shots for the existing Remotion timeline."""
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from ..paths import CACHE
from .performance import accelerator, renderer, slots, stage

SCRIPT = Path(__file__).with_name("blender_scene.py")
CATALOG = SCRIPT.with_name("assets.json")


def asset_catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def check_clip(path, job):
    raw = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_streams",
        "-of", "json", str(path)])
    stream = json.loads(raw)["streams"][0]
    from fractions import Fraction
    if ([stream["width"], stream["height"]] != job["size"]
        or int(stream["nb_frames"]) != job["frames"]
        or Fraction(stream["avg_frame_rate"]) != job["fps"]):
        raise ValueError("Blender klip boyutu, FPS veya kare sayısı hatalı")
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path),
                    "-f", "null", "-"], check=True)


def render(props, width, height, fps, frames, *, cpu_only=False):
    catalog = asset_catalog()
    template = props.get("template")
    if template not in catalog:
        raise ValueError(f"Bilinmeyen Blender şablonu: {template}")
    blender = shutil.which("blender")
    if not blender:
        raise RuntimeError("Bu sahne Blender gerektiriyor. Ortamda blender bulunamadı.")
    version = subprocess.check_output([blender, "-v"], text=True).splitlines()[0]
    job = dict(size=[width, height], fps=fps, frames=frames,
               samples=int(props.get("samples", 16)), seed=int(props.get("seed", 7)))
    job.update(renderer(template, props, {} if cpu_only else accelerator(blender), props.get("profile", "PRODUCTION")))
    if min(width, height, frames, fps, job["samples"]) < 1 or width % 2 or height % 2:
        raise ValueError("Boyutlar pozitif ve çift, örnek ve kare sayıları pozitif olmalı")
    profile = props.get("cameraProfile", "original")
    if profile not in {"original", "short-orbit", "dolly", "handheld"}:
        raise ValueError(f"Bilinmeyen kamera profili: {profile}")
    job["cameraProfile"] = profile
    job["template"] = template
    for extra in ("story", "cues", "lip", "photoTex"):
        if extra in props:
            job[extra] = props[extra]
    for name, limits in catalog[template]["parameters"].items():
        value = props.get(name, limits["default"])
        if type(value) is not int or not limits["min"] <= value <= limits["max"]:
            raise ValueError(f"{name}: {limits['min']}–{limits['max']} arasında bir tam sayı gerekli")
        job[name] = value
    sources = b"".join(SCRIPT.with_name(name).read_bytes() for name in catalog[template]["dependencies"])
    key = hashlib.sha256(sources + json.dumps(catalog[template],sort_keys=True).encode() + version.encode() +
                         json.dumps(job, sort_keys=True).encode()).hexdigest()
    cache = CACHE / "cinema"
    cache.mkdir(parents=True, exist_ok=True)
    clip = cache / (key + ".mp4")
    beats = clip.with_suffix(".json")
    if clip.exists() and beats.exists():
        try:
            events=json.loads(beats.read_text())
            if not isinstance(events,list) or not all(isinstance(b,dict) and type(b.get("frame")) is int and 0<=b["frame"]<frames and isinstance(b.get("type"),str) for b in events):
                raise ValueError("Bozuk fizik olayları")
            check_clip(clip, job)
            with stage(cache,"blender-cache",hit=True,key=key):
                return clip
        except (ValueError, KeyError, IndexError, subprocess.CalledProcessError):
            pass
    if template=="fracture":
        bake=hashlib.sha256(sources+version.encode()+json.dumps([template,fps,frames,job["seed"]]).encode()).hexdigest()
        job["physicsCache"]=str(CACHE/"physics"/(bake+".json"))
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        root = Path(tmp)
        job["prefix"] = str(root / "frame")
        with (root / "render.log").open("w+") as log:
            with stage(cache, "blender", frames=frames, key=key, engine=job["engine"]):
                proc = subprocess.run([blender, "-t", str(slots()), "-b", "--factory-startup", "--python-exit-code", "1",
                                   "--python", str(SCRIPT), "--", json.dumps(job)],
                                  stdout=log, stderr=subprocess.STDOUT)
            if proc.returncode:
                shutil.copyfile(root / "render.log", cache / (key + ".error.log"))
                log.seek(0)
                from collections import deque
                error="".join(deque(log,maxlen=24))
                if job["device"]!="CPU" and any(word in error.lower() for word in (
                    "egl","cuda error","out of memory","unable to create","failed to create opengl","optix error","hip error")):
                    return render(props,width,height,fps,frames,cpu_only=True)
                raise RuntimeError(error)
        out = root / "clip.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-framerate", str(fps), "-start_number", "1",
                        "-i", str(root / "frame%04d.png"), "-c:v", "libx264", "-crf", "17",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], check=True)
        check_clip(out, job)
        metrics=root/"frame.timing"
        if metrics.exists():
            metrics.replace(clip.with_suffix(".timing"))
        settings=root/"render-info.json"
        settings.write_text(json.dumps({k:job[k] for k in ("engine","device","profile","samples")}))
        settings.replace(clip.with_suffix(".settings"))
        (root / "frame.json").replace(beats)
        out.replace(clip)
    return clip


def prepare(timeline, current, preview=False):
    for scene in timeline["scenes"]:
        if scene["type"] == "cinematic":
            props = scene["props"]
            scale = props.get("renderScale", .5 if preview else 1)
            if not isinstance(scale, (int, float)) or isinstance(scale, bool) or not 0.25 <= scale <= 1:
                raise ValueError("Blender renderScale, 0.25–1 arasında olmalı")
            if not preview:
                scale = 1
            width = 2 * round(timeline["width"] * scale / 2)
            height = 2 * round(timeline["height"] * scale / 2)
            if props.get("template") == "story-scene":
                story_prepare(props, timeline)
            plan=dict(props, profile="PREVIEW" if preview else props.get("profile", "CINEMATIC" if props.get("photoreal") or props["template"]=="tape-measure" else "PRODUCTION"))
            clip = render(plan, width, height, timeline["fps"], scene["dur"])
            props["bakedEvents"] = json.loads(clip.with_suffix(".json").read_text())
            plan=json.loads(clip.with_suffix(".settings").read_text()) if clip.with_suffix(".settings").exists() else renderer(props["template"], props, accelerator(shutil.which("blender")),plan["profile"])
            props["renderBackend"]=f'blender-{plan["engine"].lower()}-{plan["device"].lower()}'
            props["renderProfile"]=plan["profile"]
            props["sourceSize"] = [width, height]
            shutil.copyfile(clip, current / clip.name)
            scene["props"]["src"] = "current/" + clip.name


def story_prepare(props, timeline):
    """Resolve cue lists into frame dicts, audio-driven mouth curves and the 1896 photograph texture."""
    from ..paths import TOPICS
    if isinstance(props.get("cues"), list):
        props["cues"] = {c["name"]: int(c["t"]) for c in props["cues"]}
    lines = props.pop("lipLines", None)
    if lines:
        from .lipsync import curves
        topic = str(timeline["topic"]).removesuffix("@wide")
        props["lip"] = {}
        for item in lines:
            off, v = curves(TOPICS / topic / "voice" / f"{item['id']}.mp3", timeline["fps"])
            props["lip"][item["id"]] = {"t0": int(item["t"]), "v": v}
    if props.get("story") == "porch":
        from .story_photo import photo_texture
        props["photoTex"] = str(photo_texture(shutil.which("blender")))
