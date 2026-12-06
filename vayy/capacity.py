"""Real render capacity of this host and the operator-declared pool. Never claims undeclared capacity.

Usage: python -m vayy.capacity   (prints JSON)
"""
from __future__ import annotations

import json
import os

from .cartoon_parallel import MAX_WORKERS
from .studio.performance import SOFTWARE_GL, browser_tabs, cpus, memory, slots

GL_BACKENDS = {"swangle", "angle", "egl", "vulkan", "swiftshader"}
HOSTED_POLICY = ("GitHub-hosted ubuntu-24.04 runners run only bounded validation topics "
                 "(topic.json \"validation\": true); continuous content production uses the local engine "
                 "or an authorized self-hosted pool.")


def pool() -> dict:
    """Self-hosted pool as declared by the operator (VAYY_RENDER_POOL_READY + VAYY_RENDER_POOL_SIZE).

    A declaration is an attestation, not a verification: `verified` stays False because nothing here can
    prove that the runners are online, isolated and trusted."""
    ready = os.environ.get("VAYY_RENDER_POOL_READY", "").strip().lower() in {"1", "true"}
    try:
        size = int(os.environ.get("VAYY_RENDER_POOL_SIZE", "0"))
    except ValueError:
        size = 0
    if not ready or not 1 <= size <= MAX_WORKERS:
        return dict(mode="local", size=0, declared=False, verified=False)
    return dict(mode="self-hosted", size=size, declared=True, verified=False)


def assess(requested: int = 4) -> dict:
    gl = os.environ.get("VAYY_CARTOON_GL", "swangle")
    if gl not in GL_BACKENDS:
        raise ValueError("Invalid VAYY_CARTOON_GL")
    local = slots(requested)
    return dict(
        cpus=cpus(),
        memory_bytes=memory(),
        gl=gl,
        software_gl=gl in SOFTWARE_GL,
        local_slots=local,
        # Plates create a WebGL <ThreeCanvas/> per tab (capped under software GL); the compositor keeps
        # its measured tab count. Both retry once with half the tabs on failure.
        browser_tabs=dict(plates=browser_tabs(local, gl), compositor=local),
        pool=pool(),
        max_workers=MAX_WORKERS,
        hosted_policy=HOSTED_POLICY,
    )


if __name__ == "__main__":
    print(json.dumps(assess(), indent=2))
