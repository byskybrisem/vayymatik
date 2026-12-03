# Render pool operations

Production capacity must be measured on actual authorized hosts, not inferred from the number of matrix entries. No paid provisioning without explicit owner approval. Check the cloud console's actual quota, remaining hours, regional availability and charges first. Oracle Always Free documentation currently lists 1,500 A1 OCPU-hours and 9,000 GB-hours monthly; paid tenancy terms can differ. See https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm.

## Per host

- Use a dedicated Linux host, non-root render account, Python 3.12+, Node 22+, FFmpeg/ffprobe, Git, locked engine dependencies and a working Chromium/WebGL backend. Use the repository setup scripts in an isolated environment. Verify ARM64 compatibility in a real render before counting any A1 host. Never count virtual workers on a shared CPU as independent compute capacity.
- Run `bash scripts/render-pool-preflight.sh` once; this is a dependency check, not a render benchmark.
- Run a bounded representative full-resolution render, compare frame coverage, image fidelity, audio and QA with the baseline, record wall time, RAM and CPU. Keep all existing quality settings. Only count simultaneously verified hosts; never set pool-ready on a failed or untested host.
- The source repository is public: do NOT attach persistent self-hosted runners to it. Use a separately authorized private production execution repository or isolated ephemeral single-job hosts with a security review first. Never expose credentials to public PRs. See https://docs.github.com/en/actions/reference/security/secure-use.
- Existing distributed workflow expects `vayymatik-render` runner labels, `VAYY_RENDER_POOL_READY=true` and `VAYY_RENDER_POOL_SIZE` 1–20. These variables are operator attestations only; configure them in the authorized execution repository only after end-to-end validation. Do not bypass hosted validation-only policy.
- Benchmark at 1, then at actual available capacity. Preserve original frame range, FPS, resolution, effects, encoding and QA. Ensure composite and audit jobs together respect measured capacity. Preserve successful shard artifacts and logs; retry only failed jobs where supported. One dispatch per production job; no periodic polling or agent wakeups.

## Acceptance

An actual full distributed render must complete planning, native shards, composite shards, audit, assembly and final QA. Download and verify output before declaring the pool ready. A preflight pass alone is insufficient. No cloud account, runner or workflow setting is modified by this documentation or diagnostic script.
