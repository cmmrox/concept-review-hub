# BUG-01: QA server provider mismatch causes upload timeout false failures

Status: Resolved in QA execution  
Product defect: No

## Reproduction

1. Reuse a development server configured with `LLM_PROVIDER=codex-sdk`.
2. Run the Playwright suite with `PLAYWRIGHT_SKIP_WEBSERVER=1`.
3. Observe upload-dependent tests wait only five seconds for ingestion redirect.

## Expected

The QA suite runs against its configured deterministic provider and completes ingestion inside the
assertion window.

## Actual

Twenty-six upload-dependent desktop/mobile cases timed out before Codex-backed ingestion returned.
Database inspection showed the concepts later reached their expected states.

## Resolution

Run a clean QA server with `LLM_PROVIDER=deterministic` and `CODEX_AUTH_REQUIRED=false`. The rerun
completed with 72 passed, 8 intentional skips, and no failures. No application change was needed.
