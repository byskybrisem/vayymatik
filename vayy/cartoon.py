"""Pinned cartoon skill adapter. Old engine is used only for final compositing."""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from .paths import CACHE, TOPICS

UPSTREAM = "https://github.com/EssouliAnas/claude-animated-shorts.git"
REVISION = "772f51f425fcc9e17f205d454946efe035134e6f"
LEGACY_FIXTURES = frozenset({"redbull", "zirve", "atolye", "rotor-benchmark"})
ENTRY = re.compile(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.tsx")


def scene_entry(source: Path, entry: str) -> Path:
    if not isinstance(entry, str) or not ENTRY.fullmatch(entry):
        raise ValueError("cartoon.props.entry must be a relative .tsx file")
    path = source / entry
    if not path.is_file() or not path.resolve().is_relative_to(source.resolve()):
        raise ValueError(f"Cartoon scene missing or outside topic: {entry}")
    return path


def validate_topic(topic_id: str, topic: dict) -> bool:
    """New production must explicitly author cartoon scenes; never reuse unrelated demo footage."""
    name = topic_id.removesuffix("@wide")
    scenes = topic.get("scenes", [])
    if not scenes:
        raise ValueError("At least one authored scene is required")
    if name in LEGACY_FIXTURES and all(s["type"] != "cartoon" for s in scenes):
        return False
    if any(s["type"] != "cartoon" for s in scenes):
        raise ValueError("Cartoon is the production engine. Migrate every scene to type=cartoon; no legacy fallback.")
    source = TOPICS / name / "cartoon"
    for scene in scenes:
        scene_entry(source, scene.get("props", {}).get("entry"))
    return True


def setup() -> Path:
    """The exact working demo revision, with its own dependency tree and CC0 assets."""
    root = CACHE / "cartoon-upstream" / REVISION
    root.parent.mkdir(parents=True, exist_ok=True)
    if not (root / ".git").exists():
        with tempfile.TemporaryDirectory(dir=root.parent) as tmp:
            candidate = Path(tmp) / "upstream"
            subprocess.run(["git", "init", str(candidate)], check=True)
            subprocess.run(["git", "-C", str(candidate), "fetch", "--depth=1", UPSTREAM, REVISION], check=True)
            subprocess.run(["git", "-C", str(candidate), "checkout", "--detach", "FETCH_HEAD"], check=True)
            candidate.replace(root)
    actual = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
    if actual != REVISION:
        raise RuntimeError("Cartoon upstream revision mismatch")
    subprocess.run(["git", "-C", str(root), "diff", "--quiet", "HEAD", "--"], check=True)
    studio = root / "studio"
    marker = root / ".vayy-ready"
    if not marker.exists() or not (studio / "node_modules/.bin/remotion").exists():
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=studio, check=True)
        subprocess.run(["node", "scripts/get-models.mjs"], cwd=studio, check=True)
        marker.touch()
    return studio


def _files(source: Path):
    for path in sorted(source.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Symlink is not allowed in cartoon sources: {path}")
        if path.is_file():
            yield path


def _digest(source: Path) -> str:
    digest = hashlib.sha256()
    for path in _files(source):
        digest.update(str(path.relative_to(source)).encode())
        digest.update(b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def _stage_source(studio: Path, source: Path):
    # One build at a time per workspace (same contract as engine/public/current).
    target = studio / "src/videos/vayy-topic"
    assets = studio / "public/vayy-topic"
    for path in (target, assets):
        if path.exists():
            shutil.rmtree(path)
    shutil.copytree(source, target, ignore=shutil.ignore_patterns("public"))
    if (source / "public").is_dir():
        shutil.copytree(source / "public", assets)


def _render_clip(studio: Path, entry: str, data: dict, spec: dict, destination: Path,
                 concurrency: int, log: Path, gl: str, frame_range: tuple[int, int] | None = None):
    root = studio / "src/vayy-root.tsx"
    main = studio / "src/vayy-entry.ts"
    module = "./videos/vayy-topic/" + entry.removesuffix(".tsx")
    width, height = spec["size"]
    root.write_text(
        "import React from 'react';\n"
        "import {Composition} from 'remotion';\n"
        f"import Scene from {json.dumps(module)};\n"
        "export const Root: React.FC = () => <Composition id=\"VayyCartoon\" "
        "component={Scene} "
        f"width={{{width}}} height={{{height}}} fps={{{spec['fps']}}} "
        f"durationInFrames={{{spec['frames']}}} "
        "defaultProps={{data:" + json.dumps(data, ensure_ascii=True) + "}} />;\n",
        encoding="utf-8",
    )
    main.write_text("import {registerRoot} from 'remotion';\nimport {Root} from './vayy-root';\nregisterRoot(Root);\n")
    command = ["npx", "--no-install", "remotion", "render", "src/vayy-entry.ts", "VayyCartoon",
               str(destination.resolve()), "--muted", f"--gl={gl}", f"--concurrency={concurrency}",
               "--timeout=180000", "--crf=12", "--log=verbose"]
    if frame_range is not None:
        first, last = frame_range
        if not 0 <= first <= last < spec["frames"]:
            raise ValueError("Invalid cartoon frame range")
        command.append(f"--frames={first}-{last}")
    log.parent.mkdir(parents=True, exist_ok=True)
    with log.open("w", encoding="utf-8") as stream:
        proc = subprocess.run(command, cwd=studio, stdout=stream, stderr=subprocess.STDOUT)
    if proc.returncode:
        raise RuntimeError(f"Cartoon render failed ({proc.returncode}): {log}")


def plate_identity(timeline: dict, scene: dict, source_hash: str, gl: str):
    """Canonical identity shared by local rendering and distributed workers."""
    props = scene["props"]
    data = {k: v for k, v in props.items() if k not in {
        "entry", "titles", "plateTitles", "src", "sourceSize", "renderProfile", "renderBackend"
    }}
    spec = dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"], frames=scene["dur"])
    key = hashlib.sha256(json.dumps(
        [REVISION, source_hash, props["entry"], data, spec, gl, "crf12-v1"], sort_keys=True
    ).encode()).hexdigest()
    return data, spec, key


def prepare(timeline: dict, current: Path, source: Path, concurrency: int, log_dir: Path, *, render_missing: bool = True):
    from .studio import check_clip
    from .studio.performance import stage

    scenes = [s for s in timeline["scenes"] if s["type"] == "cartoon"]
    if not scenes:
        return
    source_hash = _digest(source)
    for scene in scenes:
        scene_entry(source, scene["props"].get("entry"))
    gl = os.environ.get("VAYY_CARTOON_GL", "swangle")
    if gl not in {"swangle", "angle", "egl", "vulkan", "swiftshader"}:
        raise ValueError("Invalid VAYY_CARTOON_GL")
    studio = None
    folder = CACHE / "cartoon-plates"
    folder.mkdir(parents=True, exist_ok=True)
    current.mkdir(parents=True, exist_ok=True)
    for scene in scenes:
        props = scene["props"]
        entry = props["entry"]
        data, spec, key = plate_identity(timeline, scene, source_hash, gl)
        clip = folder / (key + ".mp4")
        valid = False
        if clip.exists():
            try:
                check_clip(clip, spec)
                valid = True
            except (ValueError, KeyError, IndexError, subprocess.CalledProcessError):
                pass
        if not valid and not render_missing:
            continue
        with stage(log_dir, "cartoon-plate", hit=valid, frames=scene["dur"], key=key):
            if not valid:
                if os.environ.get('VAYY_CARTOON_REQUIRE_CACHE') == '1':
                    raise RuntimeError(f'Missing validated distributed plate: {scene["id"]}')
                if studio is None:
                    studio = setup()
                    _stage_source(studio, source)
                with tempfile.TemporaryDirectory(dir=folder) as tmp:
                    candidate = Path(tmp) / "clip.mp4"
                    _render_clip(studio, entry, data, spec, candidate, concurrency, log_dir / (key + ".log"), gl)
                    check_clip(candidate, spec)
                    candidate.replace(clip)
            shutil.copy2(clip, current / clip.name)
        props.update(src="current/" + clip.name, plateTitles=props.get("titles"),
                     sourceSize=spec["size"], renderProfile="PRODUCTION",
                     renderBackend="cartoon-skill@" + REVISION)


if __name__ == "__main__":
    print(setup())
