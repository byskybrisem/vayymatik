"""Hardware-aware production decisions and compact, local stage timings."""
import contextlib
import functools
import json
import os
import resource
import shutil
import subprocess
import time
import threading
from pathlib import Path


def cpus():
    """Usable CPUs: scheduler affinity, capped by a cgroup v2 CPU quota."""
    cpu = len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 1
    try:
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
        if quota != "max":
            cpu = min(cpu, max(1, int(quota)//int(period)))
    except (OSError, ValueError):
        pass
    return max(1, cpu)


def memory():
    """Available memory bytes: physical memory, capped by the cgroup v2 limit still unused."""
    mem = os.sysconf("SC_PHYS_PAGES") * os.sysconf("SC_PAGE_SIZE")
    try:
        remaining = int(Path("/sys/fs/cgroup/memory.max").read_text()) - int(Path("/sys/fs/cgroup/memory.current").read_text())
        mem = min(mem, remaining)
    except (OSError, ValueError):
        pass
    return mem


def slots(requested=None):
    return max(1, min(cpus(), max(1, memory()//(1800*1024**2)), requested or 4))


SOFTWARE_GL = frozenset({"swangle", "swiftshader"})


def browser_tabs(requested, gl):
    """Remotion browser tabs for a WebGL render. Tab count never changes pixels.

    Measured on hosted 4-vCPU runners with software GL (swangle): 4 tabs needed 100-156 s per tab to
    create the <ThreeCanvas/> and 7 of 20 shards timed out; 2 tabs succeeded 7/7 and then 20/20.
    So software GL uses at most half the CPUs. VAYY_BROWSER_TABS overrides (operator decision)."""
    override = os.environ.get("VAYY_BROWSER_TABS")
    if override:
        value = int(override)
        if value < 1:
            raise ValueError("VAYY_BROWSER_TABS must be >= 1")
        return value
    requested = max(1, int(requested or 1))
    if gl in SOFTWARE_GL:
        return min(requested, max(1, cpus()//2))
    return requested


def render_timeout_ms():
    """delayRender start-up timeout for Remotion (default 600 s; slow software-GL start-up)."""
    value = int(os.environ.get("VAYY_RENDER_TIMEOUT_MS", "600000"))
    if value < 1000:
        raise ValueError("VAYY_RENDER_TIMEOUT_MS must be >= 1000")
    return value


def render_attempts():
    """Total render attempts per call (first try + retries with a fresh browser and half the tabs)."""
    value = int(os.environ.get("VAYY_RENDER_RETRIES", "2"))
    if value < 1:
        raise ValueError("VAYY_RENDER_RETRIES must be >= 1")
    return value


@functools.lru_cache(maxsize=2)
def accelerator(blender):
    # Query enabled drivers in the actual Blender installation, including headless graphics.
    probe = """import bpy,json
p=bpy.context.preferences.addons['cycles'].preferences
found={}
for backend in ('OPTIX','CUDA','HIP','METAL','ONEAPI'):
 try:
  p.compute_device_type=backend
  p.refresh_devices()
  names=[d.name for d in p.devices if d.type==backend]
  if names: found[backend]=names
 except (TypeError,RuntimeError): pass
print('VAYY_HW='+json.dumps(found))
"""
    out = subprocess.run([blender, "-b", "--factory-startup", "--python-expr", probe],
                         capture_output=True, text=True, timeout=40, check=True)
    return next((json.loads(s[8:]) for s in out.stdout.splitlines() if s.startswith("VAYY_HW=")), {})


def renderer(template, props, devices, profile):
    # Glass, fluid, depth of field and metallic macro reflections require path tracing.
    cinematic = profile == "CINEMATIC" or template in {"tape-measure", "fracture", "fire-plume", "water-baffle", "rotor-section"}
    # Only opaque architectural templates opt in to raster lighting. Other scenes keep authored lighting.
    if profile not in {"PREVIEW","PRODUCTION","CINEMATIC"}:
        raise ValueError(f"Bilinmeyen profil: {profile}")
    engine = "EEVEE" if devices and not cinematic and template in {"factory-bay","underground-section"} and props.get("lighting", "raster") == "raster" else "CYCLES"
    return dict(engine=engine, device=next(iter(devices),"CPU"), devices=devices,
                profile=profile, samples=int(props.get("samples",{"PREVIEW":6,"PRODUCTION":16,"CINEMATIC":32}[profile])))


def disk_io():
    try:
        rows=Path("/sys/fs/cgroup/io.stat").read_text().splitlines()
        fields=[dict(x.split("=") for x in row.split()[1:]) for row in rows]
        return {k:sum(int(d.get(k,0)) for d in fields) for k in ("rbytes","wbytes")}
    except (ValueError,OSError):
        return {}


@contextlib.contextmanager
def stage(folder, name, **extra):
    folder.mkdir(parents=True, exist_ok=True)
    tick=time.monotonic()
    before=os.times()
    io=disk_io()
    ok=False
    samples=[]
    gpu_busy=[]
    nvidia=shutil.which("nvidia-smi")
    finished=threading.Event()
    def poll():
        while True:
            try:
                samples.append(int(Path("/sys/fs/cgroup/memory.current").read_text()))
            except (ValueError,OSError):
                return
            if nvidia:
                try:
                    reading=subprocess.run([nvidia,"--query-gpu=utilization.gpu","--format=csv,noheader,nounits"],
                                           capture_output=True,text=True,timeout=2)
                    gpu_busy.extend(int(v.strip()) for v in reading.stdout.splitlines() if v.strip().isdigit())
                except (OSError,subprocess.TimeoutExpired):
                    pass
            if finished.wait(.5):
                return
    watcher=threading.Thread(target=poll,daemon=True)
    watcher.start()
    late={}  # callers may add fields known only at the end (e.g. browser tabs used)
    try:
        yield late
        ok=True
    finally:
        finished.set()
        watcher.join()
        after=os.times()
        usage=resource.getrusage(resource.RUSAGE_CHILDREN)
        end_io=disk_io()
        seconds=time.monotonic()-tick
        row=dict(stage=name,seconds=seconds,cgroup_peak_bytes=max(samples,default=None),
                 sampled_gpu_busy_percent=max(gpu_busy,default=None),
                 cgroup_io_delta={k:end_io[k]-v for k,v in io.items() if k in end_io},
                 cpu_seconds=sum(after[:4])-sum(before[:4]),success=ok,
                 child_peak_rss_kib_so_far=usage.ru_maxrss,
                 disk_free_bytes=shutil.disk_usage(folder).free,**extra)
        row.update(late)
        if extra.get("frames"):
            row["seconds_per_frame"]=seconds/extra["frames"]
        with (folder/"performance.jsonl").open("a") as stream:
            stream.write(json.dumps(row)+"\n")
