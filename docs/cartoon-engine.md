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

The distributed composite cache is conservative: exact complete input digest, encoder and browser
versions, settings, and frame range. Explicit REMOTION_BROWSER is required for persistent reuse;
without it, workers render the range. A changed complete input invalidates distributed composite
checkpoints; do not claim per-range reuse across changed timelines until verified dependency-aware
caching is implemented. Existing local checkpoints remain separate.

Layout QA batches the same every-third-frame samples using renderFrames; the deterministic 13-frame
fixture checks identical overflow findings at frames 3 and 9. Benchmark run 46893718986 measured
1417 ms serial versus 430 ms batched for five samples. This is not a full-video speed guarantee.
Production still requires real end-to-end validation, a trusted worker pool, and enough RAM, disk,
network bandwidth and authorized capacity. Transferring the complete prepared input to every worker
can be expensive; benchmark with real assets before choosing the number of workers.
