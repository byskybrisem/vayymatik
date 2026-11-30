# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-11-30] Verify tool credits before data-heavy research**
   Do instead: call `vidiq_balance` (free) first; paid vidIQ calls cost 5-10 credits and fail when the balance is 0. Then fall back to WebSearch and say so.

## Domain Behavior Guardrails
1. **[2026-11-30] Web search cannot give per-video Shorts stats**
   Do instead: WebSearch returns vendor blogs and channel-stat pages, not verified view/sub counts for specific 30-day Shorts. Ask the user for video links or vidIQ credits; never fill in numbers.

## User Directives
1. **[2026-11-30] Research-only requests: no video production**
   Do instead: when asked for "araştırma" / viral research, deliver the research only; do not start topic JSON, scenes, voice or render.
