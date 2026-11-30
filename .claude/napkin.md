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
1. **[2026-11-30] YouTube detay çekimi container'dan bot korumasına takılır**
   Do instead: `yt-dlp` arama (ytsearch) çalışır; video metadata 429/"Sign in to confirm" verir. Kullanıcıdan `YOUTUBE_API_KEY` iste; çerez kullanma ilk seçenek değil.
2. **[2026-11-30] yt-dlp bu sürümde `ytsearchdate` desteklemez**
   Do instead: `ytsearchN:` kullan, yaşı enrich aşamasında hesapla.
1. **[2026-11-30] Web search cannot give per-video Shorts stats**
   Do instead: WebSearch returns vendor blogs and channel-stat pages, not verified view/sub counts for specific 30-day Shorts. Ask the user for video links or vidIQ credits; never fill in numbers.

## User Directives
1. **[2026-11-30] "yt-viral" skill'i bu repoda/sistemde yok**
   Do instead: slash komutu çağırmadan önce ListSkills ile doğrula; yoksa kullanıcıya belirt, varmış gibi davranma.
1. **[2026-11-30] Research-only requests: no video production**
   Do instead: when asked for "araştırma" / viral research, deliver the research only; do not start topic JSON, scenes, voice or render.
