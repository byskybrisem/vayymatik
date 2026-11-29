"""Hardware-aware production decisions and compact, local stage timings."""
import contextlib
import functools
import json
import os
import resource
import shutil
import subprocess
import time
from pathlib import Path


def slots(requested=None):
    cpu = len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 1
    mem = os.sysconf("SC_PHYS_PAGES") * os.sysconf("SC_PAGE_SIZE")
    try:
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
        if quota != "max":
            cpu = min(cpu, max(1, int(quota)//int(period)))
        remaining = int(Path("/sys/fs/cgroup/memory.max").read_text()) - int(Path("/sys/fs/cgroup/memory.current").read_text())
        mem = min(mem, remaining)
    except (OSError, ValueError):
        pass
    return max(1, min(cpu, max(1, mem//(1800*1024**2)), requested or 4))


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
    engine = "EEVEE" if devices and not cinematic and props.get("lighting") == "raster" else "CYCLES"
    return dict(engine=engine, device=next(iter(devices),"CPU"), devices=devices,
                profile=profile, samples=int(props.get("samples",32 if profile=="CINEMATIC" else 16)))


@contextlib.contextmanager
def stage(folder, name, **extra):
    folder.mkdir(parents=True, exist_ok=True)
    tick=time.monotonic()
    before=os.times()
    ok=False
    try:
        yield
        ok=True
    finally:
        after=os.times()
        usage=resource.getrusage(resource.RUSAGE_CHILDREN)
        row=dict(stage=name,seconds=time.monotonic()-tick,
                 cpu_seconds=sum(after[:4])-sum(before[:4]),success=ok,
                 child_peak_rss_kib_so_far=usage.ru_maxrss,
                 disk_free_bytes=shutil.disk_usage(folder).free,**extra)
        with (folder/"performance.jsonl").open("a") as stream:
            stream.write(json.dumps(row)+"\n")
