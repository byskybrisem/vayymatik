# VAYYMATİK prepared render image for authorized self-hosted pool hosts (vayymatik-render).
# Validated (branch test/docker-render-startup): the same native Cartoon fixture rendered in this image on
# another VM was pixel-identical to the normal setup (PSNR inf). Not run on GitHub-hosted runners.
#
# Build from the tracked tree only (no caches, builds, deliverables or secrets in the context):
#   rm -rf /tmp/vayy-context && mkdir -p /tmp/vayy-context && git archive HEAD | tar -x -C /tmp/vayy-context
#   docker build -f docker/render.Dockerfile -t vayy-render:$(git rev-parse --short HEAD) /tmp/vayy-context
# Run (Chromium needs a larger /dev/shm):
#   docker run --rm --shm-size=2g -v "$PWD/out:/out" vayy-render:<rev> python -m vayy.capacity
FROM node:22-bookworm-slim AS node
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg git ca-certificates curl unzip fonts-liberation fonts-dejavu-core libasound2t64 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 libgtk-3-0t64 libnspr4 libnss3 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 libxshmfence1 libxrender1 libxi6 libxss1 libegl1 libgl1 && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/ /usr/local/
RUN python3 -m venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH PYTHONPATH=/work
WORKDIR /work
COPY . .
RUN pip install --no-cache-dir -r requirements.txt && bash scripts/ensure-engine-deps.sh
# Exercise the exact adapter to warm the pinned upstream revision, its npm tree, models and browser.
# Remove the rendered plate so a worker always renders (or reuses a validated cache), never a stale hit.
RUN python tests/cartoon_render_smoke.py && rm -rf .cache/cartoon-plates build/cartoon-integration-smoke
