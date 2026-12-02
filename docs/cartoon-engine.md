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
