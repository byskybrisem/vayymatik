---
name: shorts-script-to-scenes
description: Use automatically when the user requests a video topic, short-form script, hook, voiceover, storyboard, titles, captions or platform metadata.
---

# Shorts script to scenes
- Default to original Turkish narration, popular science / what-if / how-it-works unless the user requests a different niche, a compelling visual hook in the first two seconds, a visual payoff, seamless loop, and brief non-disruptive CTA. No fabricated statistics or quotes; record reliable sources for factual claims. Do not copy reference wording.
- Create topics/<slug>/topic.json following existing topics/zirve/topic.json or topics/redbull/topic.json and AGENTS.md. Use existing scene types, speech anchors, brand safe areas and visual changes matched to narration. Avoid static slides and unrelated decorative cuts.
- For demos respect requested 5–10 seconds; otherwise follow requested duration. Default Shorts duration is 40–45 seconds unless requested otherwise. For new user videos use the actual ElevenLabs Furkan external MP3 timings and verify subtitle sync, not Piper or estimated duration alone. Follow CLAUDE.md; if Furkan cannot be obtained, report the blocker before rendering instead of switching voices. Existing technical benchmarks remain unchanged. Use existing procedural music and SFX and licensed assets; only the approved ElevenLabs voice service may use a paid API.
- For full Shorts provide platform-specific YouTube and TikTok title, description and hashtags using existing delivery pipeline; do not publish automatically. For short technical demos only provide necessary deliverables.
- Reuse the engine and existing assets; do not start a new project.
