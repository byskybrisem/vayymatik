"""Persist validated, muted Remotion chunks; partial files never become checkpoints."""
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

from ..paths import ENGINE
from . import check_clip


# Values that never change a frame's pixels. Keeping them out of the identity lets a build with a
# different worker count, output path or frame range reuse every verified chunk.
VOLATILE = {"--out", "--log", "--concurrency", "--frames"}


def normalized(command):
    kept, skip = [], False
    for part in command:
        if skip:
            skip = False
        elif part in VOLATILE:
            skip = True
        else:
            kept.append(part)
    return kept


def window_key(timeline, first, last, media):
    """Identity of frames [first, last): only the scenes, captions and disclaimers that overlap the
    window (transitions live in their own scene spec) plus the digests of the plates they reference."""
    view = {k: v for k, v in timeline.items() if k not in ("audioSrc", "scenes", "captions", "disclaimer")}
    view["scenes"] = [s for s in timeline.get("scenes", []) if s["from"] < last and s["from"]+s["dur"] > first]
    for k in ("captions", "disclaimer"):
        view[k] = [v for v in timeline.get(k, []) if v["from"] < last and v["to"] > first]
    props = json.dumps(view, sort_keys=True)
    relevant = {k: v for k, v in media.items() if k in props}
    return hashlib.sha256((props + json.dumps(relevant, sort_keys=True)).encode()).hexdigest()


def fingerprint(command, media):
    digest = hashlib.sha256(json.dumps(normalized(command)).encode())
    for folder in ("src", "public"):
        for path in sorted((ENGINE / folder).rglob("*")):
            if path.is_file():
                if path.parent == ENGINE/"public/current" and path.name in {"mix.wav","timeline.json"}:
                    continue  # renderMedia is always muted
                if path.parent == ENGINE/"public/current" and path.suffix==".mp4":
                    with path.open("rb") as stream:
                        media["current/"+path.name]=hashlib.file_digest(stream,"sha256").hexdigest()
                    continue
                digest.update(str(path.relative_to(ENGINE)).encode())
                with path.open("rb") as stream:
                    digest.update(hashlib.file_digest(stream, "sha256").digest())
    for name in ("package-lock.json", "render.mjs", "lib.mjs"):
        digest.update((ENGINE / name).read_bytes())
    return digest.hexdigest()


def render_chunks(command, timeline, directory, output, chunk_size=120, runner=None):
    media={}
    folder = directory / fingerprint(command,media)
    folder.mkdir(parents=True, exist_ok=True)
    chunks = []
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        work = Path(temp)
        for first in range(0, timeline["durationInFrames"], chunk_size):
            count = min(chunk_size, timeline["durationInFrames"] - first)
            last=first+count
            key=window_key(timeline,first,last,media)
            clip = folder / f"{first:08d}-{count}-{key}.mp4"
            spec = dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"], frames=count)
            valid = False
            if clip.exists():
                try:
                    check_clip(clip, spec)
                    valid = True
                except (subprocess.CalledProcessError, ValueError, IndexError, KeyError):
                    pass
            log = clip.with_suffix(".log.json")
            if "--log" in command and not log.exists():
                valid=False
            if not valid:
                part = work / clip.name
                cmd = command.copy()
                cmd[cmd.index("--out") + 1] = str(part)
                if "--log" in cmd:
                    cmd[cmd.index("--log")+1]=str(work/"log.json")
                cmd += ["--frames", f"{first}-{first+count-1}"]
                if runner:
                    runner(cmd)
                else:
                    subprocess.run(cmd, cwd=ENGINE, check=True)
                check_clip(part, spec)
                if "--log" in cmd:
                    (work/"log.json").replace(log)
                part.replace(clip)
            chunks.append(clip)
        listing = work / "clips.txt"
        listing.write_text("".join(f"file '../{p.name}'\n" for p in chunks))
        joined = work / "joined.mp4"
        subprocess.run(["ffmpeg","-v","error","-f","concat","-safe","0","-i",str(listing),
                        "-c","copy",str(joined)],check=True)
        check_clip(joined, dict(size=[timeline["width"],timeline["height"]],fps=timeline["fps"],
                                frames=timeline["durationInFrames"]))
        joined.replace(output)
        if "--log" in command:
            logs=[entry for part in chunks for entry in json.loads(part.with_suffix(".log.json").read_text())]
            Path(command[command.index("--log")+1]).write_text(json.dumps(logs))
