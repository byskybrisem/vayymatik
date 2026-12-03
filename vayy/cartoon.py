"""Pinned cartoon skill adapter. Old engine is used only for final compositing."""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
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


# --- Per-scene dependency tracking -------------------------------------------------
# A plate depends on its entry file, every topic-local module it (transitively) imports and the
# topic assets it references. Everything else (npm packages, upstream bridge modules, models)
# is pinned by REVISION. Anything the static scan cannot resolve falls back to the whole source
# (or whole public folder), so a cache hit is never claimed on incomplete evidence.
_MODULE_EXT = (".tsx", ".ts", ".jsx", ".js", ".mjs", ".json")
_SPECIFIER = re.compile(
    r"""(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1""")
_DYNAMIC = re.compile(r"""\b(?:import|require)\s*\(\s*(?!['"])""")
_STATIC_CALL = re.compile(r"\bstaticFile\s*\(")
_STATIC_LITERAL = re.compile(r"""\bstaticFile\s*\(\s*(['"])([^'"\n$`]*)\1\s*\)""")
_ASSET_REF = re.compile(r"""vayy-topic/([^'"`\s)$]*)""")


def _resolve_module(base: Path, specifier: str, source: Path):
    target = (base.parent / specifier).resolve()
    if not target.is_relative_to(source.resolve()):
        return None  # upstream module of the pinned revision
    candidates = [target] + [target.with_name(target.name + ext) for ext in _MODULE_EXT]
    candidates += [target / ("index" + ext) for ext in _MODULE_EXT]
    return next((c for c in candidates if c.is_file()), None)


def scene_dependencies(source: Path, entry: str) -> dict:
    """Files a scene entry can read, or fallback markers when the scan is not exhaustive."""
    source = source.resolve()
    public = source / "public"
    modules, assets = set(), set()
    whole_source = whole_public = False
    pending = [scene_entry(source, entry).resolve()]
    while pending:
        path = pending.pop()
        if path in modules:
            continue
        modules.add(path)
        if path.suffix not in {".tsx", ".ts", ".jsx", ".js", ".mjs"}:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if _DYNAMIC.search(text):
            whole_source = True
        if len(_STATIC_CALL.findall(text)) != len(_STATIC_LITERAL.findall(text)):
            whole_public = True
        for _, spec in _SPECIFIER.findall(text):
            if spec.startswith("."):
                found = _resolve_module(path, spec, source)
                if found is not None:
                    pending.append(found)
        for ref in [m[1] for m in _STATIC_LITERAL.findall(text)] + _ASSET_REF.findall(text):
            ref = ref.removeprefix("vayy-topic/")
            if not ref or ref.endswith("/"):
                whole_public = whole_public or public.is_dir()
                continue
            asset = (public / ref).resolve()
            if asset.is_file() and asset.is_relative_to(public):
                assets.add(asset)
            elif asset.is_dir() and asset.is_relative_to(public):
                assets.update(p.resolve() for p in asset.rglob("*") if p.is_file())
    return dict(modules=sorted(modules), assets=sorted(assets), whole_source=whole_source, whole_public=whole_public)


def scene_digest(source: Path, entry: str) -> str:
    """Content identity of one scene's real dependencies (see scene_dependencies)."""
    dep = scene_dependencies(source, entry)
    if dep["whole_source"]:
        return _digest(source)
    root = source.resolve()
    files = set(dep["modules"]) | set(dep["assets"])
    if dep["whole_public"] and (root / "public").is_dir():
        files |= {p.resolve() for p in _files(root / "public")}
    digest = hashlib.sha256(b"scene-deps-v1\0" + entry.encode() + b"\0")
    for path in sorted(files):
        if path.is_symlink():
            raise ValueError(f"Symlink is not allowed in cartoon sources: {path}")
        digest.update(str(path.relative_to(root)).encode() + b"\0")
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
                 concurrency: int, log: Path, gl: str, frame_range: tuple[int, int] | None = None,
                 validate=None):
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
    from .studio.performance import browser_tabs, render_attempts, render_timeout_ms

    command = ["npx", "--no-install", "remotion", "render", "src/vayy-entry.ts", "VayyCartoon",
               str(destination.resolve()), "--muted", f"--gl={gl}",
               f"--timeout={render_timeout_ms()}", "--crf=12", "--log=verbose"]
    if frame_range is not None:
        first, last = frame_range
        if not 0 <= first <= last < spec["frames"]:
            raise ValueError("Invalid cartoon frame range")
        command.append(f"--frames={first}-{last}")
    log.parent.mkdir(parents=True, exist_ok=True)
    # Tab count never changes pixels. Software GL start-up is CPU-bound, so tabs are capped
    # (browser_tabs) and a failed attempt is retried once in a fresh process (fresh browser) with half
    # the tabs. Every attempt keeps its full log as <log>.attemptN; <log> holds the last attempt.
    tabs = browser_tabs(concurrency, gl)
    attempts = render_attempts()
    for attempt in range(1, attempts + 1):
        attempt_log = log.with_name(f"{log.name}.attempt{attempt}")
        destination.unlink(missing_ok=True)
        with attempt_log.open("w", encoding="utf-8") as stream:
            stream.write(f"[vayy] attempt {attempt}/{attempts}, browser tabs {tabs}\n")
            stream.flush()
            proc = subprocess.run(command + [f"--concurrency={tabs}"], cwd=studio,
                                  stdout=stream, stderr=subprocess.STDOUT)
        failed = proc.returncode != 0
        if not failed and validate is not None:
            try:
                validate(destination)  # e.g. check_clip: an invalid output counts as a failed attempt
            except (ValueError, KeyError, IndexError, OSError, subprocess.CalledProcessError) as error:
                failed = True
                with attempt_log.open("a", encoding="utf-8") as stream:
                    stream.write(f"[vayy] output validation failed: {error}\n")
        shutil.copyfile(attempt_log, log)
        if not failed:
            return dict(tabs=tabs, attempts=attempt)
        if attempt < attempts:
            tabs = max(1, tabs // 2)
    destination.unlink(missing_ok=True)
    raise RuntimeError(f"Cartoon render failed (exit {proc.returncode}) after {attempts} attempt(s): {attempt_log}")


def plate_identity(timeline: dict, scene: dict, source_hash: str, gl: str):
    """Canonical identity shared by local rendering and distributed workers.

    source_hash is the scene's own dependency digest (scene_digest), so editing one scene
    never invalidates the plates of unrelated scenes."""
    props = scene["props"]
    data = {k: v for k, v in props.items() if k not in {
        "entry", "titles", "plateTitles", "src", "sourceSize", "renderProfile", "renderBackend", "renderCost"
    }}
    spec = dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"], frames=scene["dur"])
    key = hashlib.sha256(json.dumps(
        [REVISION, source_hash, props["entry"], data, spec, gl, "crf12-v2"], sort_keys=True
    ).encode()).hexdigest()
    return data, spec, key


def plate_chunks(frames: int, size: int | None = None) -> list[tuple[int, int]]:
    """Contiguous inclusive frame ranges of at most `size` frames, equal within one frame.

    Default size: VAYY_PLATE_CHUNK (300). A scene no longer than the chunk is one range."""
    size = int(os.environ.get("VAYY_PLATE_CHUNK", "300")) if size is None else size
    if type(frames) is not int or frames < 1 or size < 1:
        raise ValueError("Invalid plate frame count or chunk size")
    count = -(-frames // size)
    base, extra = divmod(frames, count)
    result, first = [], 0
    for i in range(count):
        n = base + int(i < extra)
        result.append((first, first + n - 1))
        first += n
    return result


def _valid(path: Path, spec: dict) -> bool:
    from .studio import check_clip
    try:
        if path.is_file():
            check_clip(path, spec)
            return True
    except (ValueError, KeyError, IndexError, subprocess.CalledProcessError):
        pass
    return False


def _render_plate(studio, entry, data, spec, key, clip, folder, concurrency, log_dir, gl, chunk_size=None):
    """Render one missing plate as validated, individually cached frame-range chunks, then join exactly.

    Chunks live in <folder>/parts/<key>/ and are published atomically after check_clip, so an
    interrupted or failed render resumes with only the missing/corrupt chunks. Returns
    (rendered_frames, rendered_seconds, tabs_used)."""
    from .joinutil import concat_exact
    from .studio import check_clip
    from .studio.performance import stage

    ranges = plate_chunks(spec["frames"], chunk_size)
    frames = seconds = 0.0
    tabs = set()

    def render(first, last, target, log):
        nonlocal frames, seconds
        part = dict(spec, frames=last - first + 1)
        started = time.monotonic()
        with stage(log_dir, "cartoon-plate-chunk", key=key, first=first, last=last, frames=part["frames"]) as info:
            result = _render_clip(studio(), entry, data, spec, target, concurrency, log, gl,
                                  None if len(ranges) == 1 else (first, last),
                                  validate=lambda path: check_clip(path, part))
            info.update(result)
        tabs.add(result["tabs"])
        frames += part["frames"]
        seconds += time.monotonic() - started

    if len(ranges) == 1:
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            candidate = Path(tmp) / "clip.mp4"
            render(0, spec["frames"] - 1, candidate, log_dir / (key + ".log"))
            check_clip(candidate, spec)
            candidate.replace(clip)
        return frames, seconds, sorted(tabs)
    parts_dir = folder / "parts" / key
    parts_dir.mkdir(parents=True, exist_ok=True)
    parts = []
    for first, last in ranges:
        part = parts_dir / f"{first:08d}-{last:08d}.mp4"
        if not _valid(part, dict(spec, frames=last - first + 1)):
            with tempfile.TemporaryDirectory(dir=parts_dir) as tmp:
                candidate = Path(tmp) / part.name
                render(first, last, candidate, log_dir / f"{key}-{first:08d}-{last:08d}.log")
                candidate.replace(part)
        parts.append((part, last - first + 1))
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        candidate = Path(tmp) / "clip.mp4"
        concat_exact(parts, candidate, spec["fps"])
        check_clip(candidate, spec)
        candidate.replace(clip)
    shutil.rmtree(parts_dir, ignore_errors=True)  # the validated plate is now the checkpoint
    return frames, seconds, sorted(tabs)


def prepare(timeline: dict, current: Path, source: Path, concurrency: int, log_dir: Path, *, render_missing: bool = True):
    from .studio.performance import stage

    scenes = [s for s in timeline["scenes"] if s["type"] == "cartoon"]
    if not scenes:
        return
    digests = {}
    for scene in scenes:
        entry = scene["props"].get("entry")
        scene_entry(source, entry)
        digests.setdefault(entry, scene_digest(source, entry))
    gl = os.environ.get("VAYY_CARTOON_GL", "swangle")
    if gl not in {"swangle", "angle", "egl", "vulkan", "swiftshader"}:
        raise ValueError("Invalid VAYY_CARTOON_GL")
    studio = None

    def staged():
        nonlocal studio
        if studio is None:
            studio = setup()
            _stage_source(studio, source)
        return studio

    folder = CACHE / "cartoon-plates"
    folder.mkdir(parents=True, exist_ok=True)
    current.mkdir(parents=True, exist_ok=True)
    measured = {}
    for scene in scenes:
        props = scene["props"]
        entry = props["entry"]
        data, spec, key = plate_identity(timeline, scene, digests[entry], gl)
        clip = folder / (key + ".mp4")
        valid = _valid(clip, spec)
        if not valid and not render_missing:
            continue
        with stage(log_dir, "cartoon-plate", hit=valid, frames=scene["dur"], key=key):
            if not valid:
                if os.environ.get('VAYY_CARTOON_REQUIRE_CACHE') == '1':
                    raise RuntimeError(f'Missing validated distributed plate: {scene["id"]}')
                frames, seconds, _ = _render_plate(staged, entry, data, spec, key, clip, folder,
                                                   concurrency, log_dir, gl)
                if frames:
                    total = measured.get(entry, (0.0, 0.0))
                    measured[entry] = (total[0] + seconds, total[1] + frames)
            shutil.copy2(clip, current / clip.name)
        props.update(src="current/" + clip.name, plateTitles=props.get("titles"),
                     sourceSize=spec["size"], renderProfile="PRODUCTION",
                     renderBackend="cartoon-skill@" + REVISION)
    if measured and source.resolve().parent.parent == TOPICS.resolve():
        # Real seconds/frame of rendered chunks feed the distributed planner's cost balance
        # (same key as cartoon_parallel: "<topic>/<entry>"; fixtures outside topics/ are not recorded).
        from .cartoon_parallel import record_history
        record_history({f"{source.parent.name}/{entry}": s / f for entry, (s, f) in measured.items()})


if __name__ == "__main__":
    print(setup())
