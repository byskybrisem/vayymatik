# VAYYMATİK — Cartoon production engine

New video production uses only the real Cartoon 3D Short skill (MIT), pinned to the exact tested fork revision:
- https://github.com/EssouliAnas/claude-animated-shorts/tree/772f51f425fcc9e17f205d454946efe035134e6f
- Original: https://github.com/mromidev/claude-animated-shorts (Mr omi)
- Kenney Nature Kit and Fantasy Town Kit: CC0.

The old engine's picture generators are not used for new topics. Its established Remotion compositor,
voice, music, Foley, captions, transitions, QA and metadata delivery remain in use.
Historical technical fixtures redbull, zirve, atolye and rotor-benchmark may still run their original
visuals for regression tests; they are not new-video templates.

## Setup and authoring

1. Install the existing VAYYMATİK dependencies (scripts/setup.sh). Node 22, git and ffmpeg/ffprobe are required.
2. Run python3 -m vayy.cartoon. This fetches the pinned commit and runs npm ci and the original CC0 model setup.
3. Read the real SKILL.md in .cache/cartoon-upstream/772f51f425fcc9e17f205d454946efe035134e6f/ and the relevant reference reports.
4. Research the topic; write original narration, shot plans, assets and animation source.
   Do not copy the bridge story or its characters into unrelated content. Reuse the real upstream technique:
   flat cartoon characters in 3D worlds, ink, lens depth, bloom, grading, lighting and frame-driven camera.
   The bridge template is a starting point for adapting the actual source, not stock footage.
5. Put topic-specific TSX/TS files inside topics/<topic>/cartoon/. Each scene entry must default-export a React
   component accepting {data: Record<string, unknown>}. Read useCurrentFrame() and useVideoConfig()
   for local frame, duration, width, height and FPS. Use the skill's actual character/world/render/post source
   (copy/adapt the relevant bridge files preserving MIT attribution, or import reusable upstream modules).
   In the staged project a root-level scene may import ../bridge/ink, ../bridge/lensblur, ../bridge/grade, etc.
   Put optional original/licensed assets in cartoon/public/ and refer to them as staticFile('vayy-topic/...').
   Include licenses and credits in topic assets_credits; keep copyrighted reference imagery out.
6. Every scene in topic.json must have type cartoon and props.entry, e.g.:
   
       {"id":"hook","type":"cartoon","start":"@start","props":{"entry":"Hook.tsx","seed":7}}

   All existing narration-relative timing and caption rules apply. Scene props other than entry/titles/source
   metadata are passed as data to the component; timing keys are converted by the existing timeline resolver.
   Choose the exact shot movement and physical events to match narration. Use topic-level sfx events and
   authored beats for sound/visual synchronization; the old Blender physics engine is not automatically invoked.
7. For production use the existing external ElevenLabs Furkan voice, verify every line MP3, and then run
   python3 -m vayy build <topic>. For landscape use <topic>@wide and author scenes for the landscape aspect
   ratio; use dynamic canvas dimensions, never stretch portrait output. Stills use the native cached scene
   plates; first preview may be expensive. Inspect stills and final QA before delivery.

## Runtime contract

- Source is pinned and dependencies are isolated from the existing compositor.
- Native scene plates render muted at the timeline's full dimensions and 30 FPS, CRF 12; no resolution,
  FPS or effect reduction. Validated clips are cached under .cache/cartoon-plates; missing/corrupt clips
  alone are rendered again. Completed compositor ranges retain existing checkpoint behavior.
- CPU runner uses swangle; for a known working GPU explicitly set VAYY_CARTOON_GL=angle.
  The previous 60-frame bridge experiment took 7m39s on CPU. Production render cost is scene-dependent.
  The production workflow is manual with an explicit topic and a six-hour runner limit.
- Source cache uses pinned revision, authored source/asset bytes, resolved props, dimensions, FPS, frame count
  and backend. Logs stay in build/<topic>. QA checks clips before reuse and checks final video/audio.
- No fallback to unrelated animation, no demo substitution, no AI polling or recurring monitors.
- Existing old topic JSON files outside the technical fixtures must be migrated to original cartoon scenes
  before re-rendering. A new video cannot be produced without authored scene code.


## Runner modes (GitHub-hosted ubuntu-24.04 + optional self-hosted)

- **Hosted `ubuntu-24.04`** (default, free standard runner; GitHub Free allows 20 concurrent jobs, the real limit).
  `.github/workflows/ci.yml` runs every independent software check as its own job: one unit job per
  `tests/test_*.py` module, engine typecheck, a native Cartoon plate render smoke test and the real-Remotion
  composite range-equivalence test (270×480, bounded), then one `gate` job. Nothing is padded to reach 20: the
  concurrent job count is the number of independent checks, and GitHub's queue enforces the account limit.
  `.github/actions/setup-hosted` installs Python 3.12, Node 22, ffmpeg and content-keyed caches (lock-file hash).
- **`cartoon-distributed.yml`** takes `runner: ubuntu-24.04 | self-hosted`. A `select` job picks the runner and the
  real worker cap (hosted: min(requested, 20, optional `VAYY_HOSTED_JOBS`); self-hosted: the operator-attested
  `VAYY_RENDER_POOL_SIZE`). Hosted mode accepts only bounded validation topics (`"validation": true` in topic.json):
  GitHub's terms do not allow Actions as a general content-render farm, so continuous content production uses the
  local engine (`python3 -m vayy build <topic>`). Self-hosted stays an alternative for an authorized, verified pool;
  it is not required. Native render shards, parallel final composite, per-scene plate cache, range-keyed composite
  reuse and batched layout QA are unchanged in both modes; a final `verify` job requires every stage to succeed.
- No larger/paid runners and no add-on subscriptions. `tests/test_ci_contract.py` enforces: only `ubuntu-24.04` or the
  self-hosted label set, `fail-fast: false`, `max-parallel` ≤ 20, a gate over all jobs.

## Permanent 20-way render orchestration

`vayy/cartoon_parallel.py` plans exact frame ranges, not just whole scenes. A 1,581-frame episode
can use 20 balanced jobs of 79–80 frames. Every scene keeps its original duration and local frame clock.
A shard's identity binds the source and render settings, scene ID, and exact range; the collector
checks every expected range and file, validates each native clip, concatenates in order without re-encoding,
and places verified plates in the existing cache. The final build refuses to regenerate missing plates.

For ongoing content production, use an authorized dedicated render pool rather than treating GitHub's
standard hosted CI capacity as a free general-purpose render farm. See
https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
and https://docs.github.com/en/actions/reference/limits.

The manual workflow .github/workflows/cartoon-distributed.yml defaults to 20 jobs, but **is not an
allocation of 20 machines**. It needs pre-provisioned trusted Linux runners tagged vayymatik-render,
with Node 22, Python 3.12, git, ffmpeg/ffprobe, compatible Chrome dependencies and enough disk/RAM.
Use a private, access-controlled controller or dedicated isolated ephemeral runners; do not register
persistent sensitive runners in a public repository accessible to arbitrary pull requests.
Do not enable the repository variable VAYY_RENDER_POOL_READY until the pool and its isolation are verified.
No paid resources are provisioned automatically. Configure VAYY_CARTOON_GL consistently on the pool;
VAYY_CARTOON_SHARD_CACHE can point to a persistent trusted cache mounted on all workers.
Keep runner capacity and transfer/storage within the provider's approved limits.
Run only one production job at a time. The current episode's existing run is not modified.

Workflow: prepare deterministic audio/timeline -> make plan -> parallel render -> validate and collect ->
prepare one canonical full-resolution input -> parallel final composite -> ordered copy-concat, single mux, full delivery QA. A failed shard can be retried; a verified
cached shard is reused if available on the selected worker. Missing shards cause failure, not silent fallback.
Use hosted CI only for bounded software unit/integration tests. No polling by AI; use the final job status.

## Parallel final compositor and batched QA

The same worker limit applies to native scene shards and final composite shards. The final
composite uses the **actual output timeline** (not the sum of overlapping scene durations).
For 1563 final frames and 20 workers, three ranges contain 79 frames and seventeen contain 78.
Each worker receives the full prepared timeline and native plates, renders only its inclusive
frame range with the original H.264 settings, and validates its output before upload. The
assembler rejects missing/duplicate ranges, validates frame count, dimensions, FPS and decode,
joins in order without re-encoding, records the picture origin and muxes the audio once.
The complete QA is still required. Failed QA retains the MP4 as a diagnostic artifact, not as an
approved publication. Metadata and reports are internal; send only the MP4 to the user and put
platform-specific title/description/tags in the conversation. Do not attach a thumbnail unless requested.

### Cost-balanced shards

`partition()` cuts the global timeline into contiguous ranges whose *estimated cost*, not just frame count,
is equal (within one frame). A scene's cost per frame comes from measured history
(`.cache/cartoon-cost.json`, or `VAYY_COST_HISTORY` on a shared mount; each shard writes seconds/frame next to its
MP4 and `collect` merges them), else the authored `props.renderCost` hint (relative, 1 = typical), else 1.
Equal costs reproduce the exact 79–80-frame split. Measured seconds include per-shard Remotion start-up, so
ratios are slightly compressed; this errs toward balance, never toward dropping frames.

### Per-scene dependency cache

A plate key uses `cartoon.scene_digest(entry)`: the entry file, every topic-local module it imports
(transitively) and the `vayy-topic/` assets it references. npm packages and upstream modules are pinned by
the revision. If a scene uses a dynamic `import()`/`require` the whole topic source is hashed; a non-literal
`staticFile()` hashes the whole `cartoon/public` folder. Editing one scene (or a shared module only it imports)
therefore invalidates that scene's plates only. Workers recheck their own scenes' digests before rendering.
Plate keys changed format once (`crf12-v2`); existing plates are rendered again once.

### Final composite reuse (range keys)

Each composite range has a content key (`checkpoint.window_key`): the scenes, transitions, captions and
disclaimers overlapping its frames, brand/global timeline fields, absolute frame numbers and the SHA-256 of the
plates it references; plus a code fingerprint (engine sources, public assets, lock file, render scripts, CRF,
preset) and a runtime identity (browser, ffmpeg, node). Audio is muted in these renders, so audio-only edits
change no range. A validated shard with the same key is copied from the host cache
(`VAYY_COMPOSITE_CACHE`, may be a shared mount; writes are atomic) instead of rendered. Frame count and
dimensions are still validated, the join is a stream copy, and the audio is mixed and muxed once.
Cross-host reuse needs a shared cache mount; without one, a range is reused only when it lands on a host that
rendered it before. The `plan` step prints which ranges changed since the previous plan on that host.
Local checkpoints (`studio/checkpoint.py`) share the same key and now ignore `--concurrency/--out/--log/--frames`.

### Layout QA (batched, shardable)

Layout QA samples every third frame (527 of 1,581) in one batched `renderFrames` run and never drops samples.
`audit.mjs --shard I/N` takes interleaved samples; `--merge` joins shards and refuses missing, duplicate or
mismatched ones; `run_qa` reuses a precomputed audit only for the identical input identity and full coverage.
The workflow runs the sharded audit concurrently with the composite. `Audit.tsx` now re-measures text that is
still parked off-screen on a tab's first paint: before this, a one-still-per-frame audit measured nothing on any
sample and missed real overflows (0 findings versus 31 on the benchmark fixture).

Measured on this repository's 4-core container, full-size fixture (1080×1920, 1,581 frames, 13 plate scenes,
all transitions, captions, 527 samples), identical 527 frames and identical 31 findings in every mode:

| Layout audit | Time |
| --- | --- |
| Legacy one-still-per-frame loop | 762.1 s |
| Batched, concurrency 2 | 65.4 s (11.65×) |
| Batched, concurrency 4 (QA default `slots(4)`) | 47.3 s (16.11×) |
| 2 shard processes on the same host | 53.5 s (no gain on one host; sharding only helps across hosts) |

Real-Remotion range test (`tests/composite_range_equivalence.py`, 120 frames, 5 ranges cut inside transitions, run at 270×480 and at
1080×1920): joined ranges are as faithful to a near-lossless reference as the sequential render (1080×1920: mean 46.51 dB joined vs
44.67 dB sequential, worst frame 37.68 dB in both; 270×480: 42.82 vs 42.89 dB), frame order proven
with a shifted-frame check, coded slices byte-identical to the shards (stream copy), missing/duplicate shards
rejected, a one-page caption edit re-rendered 1 of 5 ranges, an untouched rerun rendered none. Each range pays its own
Remotion start-up (about 10 s at 1080×1920 here: 5 ranges in series 47.8 s versus 28.7 s sequential), which is why very small
ranges are not worth more runners.

This is measured on one 4-core host. 20 runners were not available, so no 20-runner wall-clock time is claimed.
`VAYY_RENDER_POOL_SIZE` (repository variable, set by the operator to the number of online trusted
`vayymatik-render` runners, 1–20) caps the workflow; GitHub's API cannot be used by the workflow to verify it.

## Production hardening (integrated from validation branches)

### Single command: `python3 -m vayy produce <topic>`

Local engine, one host. Order: preflight → capacity → the same build/delivery/QA path as `vayy build`
(`build.build_deliver_qa`) → `build/<topic>/production-report.json`. Preflight fails before any render if the
topic is not an authored cartoon topic, the voice is not the external Furkan profile, or any narration line lacks a
non-empty, ffprobe-decodable `topics/<topic>/voice/<line-id>.mp3` (exit 3). The report holds UTC start/finish, total
seconds, this run's `performance.jsonl` stage records (summed per stage, cache hits counted), the capacity
assessment, `max_concurrent_hosts: 1`, browser tabs actually used, the QA summary and the MP4 path, size and
SHA-256. Exit 0 only if QA passed (2 otherwise). Re-running the same command reuses every validated plate, plate
chunk and compositor checkpoint; nothing validated is rendered again.

### Capacity: `python -m vayy.capacity`

JSON with CPUs (affinity and cgroup quota), cgroup-aware memory, GL backend (`VAYY_CARTOON_GL`, default swangle),
local slots, browser tabs for plates and compositor, and the pool. The pool is `self-hosted` only when the operator
declares it (`VAYY_RENDER_POOL_READY=1`/`true` and `VAYY_RENDER_POOL_SIZE` 1–20); otherwise `local`, size 0. A
declaration is an attestation, so `verified` is always false. GitHub-hosted runners stay validation-only.

### Chromium start-up hardening (measured)

On hosted 4-vCPU runners with software GL (swangle) and `--concurrency=4`, each tab needed 100–156 s to create the
`<ThreeCanvas/>` and 7 of 20 shards failed with "Timeout (180000ms) exceeded rendering the component initially".
Re-running only those 7 shards with 2 tabs succeeded 7/7, and a later 20-shard run with 2 tabs succeeded. Now:
- `performance.browser_tabs`: software GL (swangle, swiftshader) uses at most half the CPUs; `VAYY_BROWSER_TABS`
  overrides. The compositor keeps its measured `slots(4)` tabs (the 20-range distributed composite worked with it).
- Remotion start-up timeout 600000 ms (`VAYY_RENDER_TIMEOUT_MS`).
- A failed or invalid render is retried in a fresh process (fresh browser) with half the tabs; 2 attempts in total
  (`VAYY_RENDER_RETRIES`). Each attempt keeps its full log (`<log>.attemptN`); the error names the last log.
Tab count never changes pixels (`--concurrency` is excluded from every cache identity). Applies to local plates,
distributed shards (`cartoon_parallel render`) and composite ranges (`composite_parallel render`).

### Chunked, resumable plates

A missing plate renders as contiguous chunks of at most `VAYY_PLATE_CHUNK` (300) frames, equal within one frame
(a 700-frame scene → 234, 233, 233; a scene of at most 300 frames is one call). Each chunk is validated with `check_clip` and published
atomically under `.cache/cartoon-plates/parts/<plate key>/`; a rerun renders only missing or corrupt chunks. The
chunks are joined with `concat_exact`, the plate is validated and placed, and the chunk folder is removed (the plate
is the checkpoint). Measured seconds/frame of rendered chunks go to the cost history (`<topic>/<entry>`) so the
distributed planner balances on real cost.

### Exact join (`vayy/joinutil.py`)

`concat_exact(parts, output, fps)` is used by `cartoon_parallel.collect`, `composite_parallel.join` and
`studio/checkpoint.render_chunks` (their own validations stay). ffconcat stream copy into a 1/90000 track; the raw
timestamp drift must be below half a frame; a timestamp-only rewrite
`-bsf:v setts=pts=round(PTS/T)*T:dts=round(DTS/T)*T:duration=T` (T = 90000/fps = 3000 at 30 FPS); then PTS must be
exactly `[0, T, 2T, ...]` and the decoded `framemd5` hashes of the result must equal the parts' hashes in order
(pixel-lossless, order preserved); `+faststart`; atomic publication. Validated on 20 hosted 1080×1920 shards.

### Decoded-frame motion gate (QA)

`run_qa` adds a critical check on the delivered MP4: decoded frame hashes (`framemd5`) must not contain a run of
≥ 36 identical frames (1.2 s at 30 FPS, the same limit as `freezedetect`); it also reports unique decoded frames,
moving adjacent pairs (mean luma change ≥ 0.5 on a small grey analysis copy) and the mean change. The delivered video
is never scaled or re-encoded. Existing checks are unchanged.

### Failed-shard recovery

Distributed run: use GitHub "Re-run failed jobs". Successful shard artifacts of the earlier attempt stay in the run,
so only the failed shards render again and the later stages assemble saved and new shards (validated: re-rendering
only failed shards and assembling with saved successful shards worked). A validated shard in
`VAYY_CARTOON_SHARD_CACHE` or a range in `VAYY_COMPOSITE_CACHE` is reused instead of rendered. Validated: a 20-range
distributed composite plus 6 layout-audit shards (`audit.mjs --shard/--merge`) with the existing code.

### Prepared render image (self-hosted pool hosts)

`docker/render.Dockerfile`: ubuntu:24.04 + Node 22 + ffmpeg + Chrome runtime libraries + `npm ci` + pinned upstream
models, pre-warmed by the native smoke render (its plate is deleted from the image). Validated: the same fixture
rendered in the image on another VM was pixel-identical to the normal setup (PSNR inf). Build from tracked files only:

    rm -rf /tmp/vayy-context && mkdir -p /tmp/vayy-context && git archive HEAD | tar -x -C /tmp/vayy-context
    docker build -f docker/render.Dockerfile -t vayy-render:$(git rev-parse --short HEAD) /tmp/vayy-context
    docker run --rm --shm-size=2g vayy-render:<rev> python -m vayy.capacity

For authorized self-hosted pool hosts only; no workflow runs it on GitHub-hosted runners. No speed-up is claimed
here beyond what was measured on the validation branch.
