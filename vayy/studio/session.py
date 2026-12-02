"""One lazy Chromium + bundle per build; completed clips stay valid if the worker exits."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from ..paths import ENGINE, CACHE, MPFB_MODEL
from .clip_cache import digest_file, publish, verify
from .performance import stage


class Session:
    def __init__(self, folder):
        self.folder=folder
        self.proc=None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        if self.proc:
            self.proc.stdin.close()
            code=self.proc.wait()
            if code and not exc[0]:
                raise RuntimeError(f"Render worker exit {code}")

    def run(self, command):
        if not self.proc:
            self.proc=subprocess.Popen(["node","render.mjs","--worker"],cwd=ENGINE,
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
        self.proc.stdin.write(json.dumps(command[2:])+"\n")
        self.proc.stdin.flush()
        log=self.folder/"render-worker.log"
        with log.open("a") as stream:
            for line in self.proc.stdout:
                if line.rstrip()=="VAYY_JOB_OK":
                    return
                stream.write(line)
        raise RuntimeError(f"Render worker başarısız: {log}")

    def plates(self,timeline,current,concurrency):
        scenes=[s for s in timeline["scenes"] if s["type"]=="world3d"]
        if not scenes:
            return
        folder=CACHE/"world3d"
        folder.mkdir(parents=True,exist_ok=True)
        deps=hashlib.sha256()
        public = ENGINE / "public"
        # Rigged character assets may use their own static directories.
        directories = [ENGINE / "src", *sorted(p for p in public.iterdir() if p.name != "current")]
        for directory in directories:
            files = [directory] if directory.is_file() else sorted(directory.rglob("*"))
            for f in files:
                if f.is_file():
                    deps.update(str(f.relative_to(ENGINE)).encode())
                    with f.open("rb") as inp:
                        deps.update(hashlib.file_digest(inp,"sha256").digest())
        for name in ("package-lock.json","render.mjs","lib.mjs"):
            deps.update((ENGINE/name).read_bytes())
        if MPFB_MODEL.is_file():
            deps.update(digest_file(MPFB_MODEL).encode())
        browser=os.environ.get("REMOTION_BROWSER")
        if not browser:
            # Include the installed headless-shell revision when using Remotion discovery.
            for directory in [Path("/opt/pw-browsers"),ENGINE/"node_modules/.remotion"]:
                if directory.exists():
                    for binary in sorted(directory.rglob("chrome-headless-shell")):
                        if binary.is_file():
                            deps.update(subprocess.check_output([str(binary),"--version"]))
        else:
            deps.update(subprocess.check_output([browser,"--version"]))
        for s in scenes:
            props=dict(s["props"])
            titles=props.pop("titles",None)
            t={k:timeline[k] for k in ("width","height","fps")}
            t.update(durationInFrames=s["dur"],scenes=[dict(props=props)])
            key=deps.copy()
            key.update(json.dumps(t,sort_keys=True).encode())
            clip=folder/(key.hexdigest()+".mp4")
            spec=dict(size=[t["width"],t["height"]],fps=t["fps"],frames=s["dur"])
            try:
                verify(clip, spec)
                hit=True
            except (OSError, ValueError, IndexError, KeyError, subprocess.CalledProcessError):
                hit=False
            with stage(self.folder,"three-plate",hit=hit,frames=s["dur"],key=clip.stem):
                if not hit:
                    with tempfile.TemporaryDirectory(dir=folder) as tmp:
                        out=Path(tmp)/"clip.mp4"
                        data=Path(tmp)/"props.json"
                        data.write_text(json.dumps(dict(timeline=t)))
                        self.run(["node","render.mjs","--comp","WorldPlate","--props",str(data),
                                  "--crf","12","--preset","fast","--out",str(out),"--concurrency",str(concurrency)])
                        verify(out, spec)
                        publish(out, clip)
                if not (current/clip.name).exists():
                    shutil.copy2(clip,current/clip.name)
            s.update(type="cinematic",props=dict(src="current/"+clip.name,plateTitles=titles))
