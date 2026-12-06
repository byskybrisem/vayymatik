# Claude Cloud telemetry (VAYYMATİK only)

If the existing private telemetry client is present, the hook runs it unchanged. If it is absent, the local fallback sends session and tool events, plus a scoped, non-sensitive repo-relative source file path for successful file access. The fallback does not read transcripts, send token estimates, publish task text, file contents, commands, or output, and does not require an AI-BRAIN checkout.

For a VAYYMATİK Claude Cloud environment, configure `NEXUS_NETWORK_AUTH=1` and `NEXUS_INGEST_URL` as the trusted HTTPS Worker ingest URL ending in `/api/events`. Configure the existing host-scoped Bearer Network Secret to inject `Authorization` for that same host, with exactly one Bearer prefix. Do not set a key in a prompt, file, or repository variable.

Start a new session with only this repository and the configured environment because hooks are loaded at session start. For verification only, enable `NEXUS_DIAGNOSTICS=1`, ask Claude to use the Read tool on this repository's README, and check the automatic hook result for HTTP 200 and accepted > 0, then check that the event appears in NEXUS. The diagnostic reports only status and counts. An HTTP 401 is a network secret configuration issue, not proof that the fallback ran successfully. Do not treat an existing running production session or a mocked response as a live verification.
