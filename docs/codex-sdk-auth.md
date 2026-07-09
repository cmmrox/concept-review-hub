# Codex SDK Auth

Concept Review Hub uses the Codex SDK for AI-assisted ingestion, authenticated with local Codex credentials.

The SDK runs in server-only app code and reuses Codex local authentication. Do not expose Codex auth files to the browser, logs, database rows, or client bundles.

## Local Setup

```bash
codex login
npm run qa:codex-auth
```

By default, Codex stores local auth under `~/.codex`. If you use another location, set `CODEX_HOME`.

```bash
CODEX_HOME=/path/to/codex-home npm run qa:codex-auth
```

## Docker Setup

The app container uses `CODEX_HOME=/codex-home` and a private Docker volume named `codex_home`.

Seed the Docker volume after logging in on the host:

```bash
docker compose -f docker-compose.local.yml run --rm --no-deps \
  -v "$HOME/.codex:/host-codex:ro" \
  app sh -lc 'mkdir -p /codex-home && cp /host-codex/auth.json /codex-home/auth.json && chmod 600 /codex-home/auth.json'
```

If you prefer a bind mount for local development, point `CODEX_HOME` at a private folder that is ignored by git.

## Production Rules

- Treat `auth.json` like a password.
- Use this only on trusted private hosts or trusted private runners.
- Do not commit, paste, print, or upload Codex auth files.
- Keep Codex SDK calls in server-only code.
- Keep deterministic ingestion fallback available for tests and controlled recovery.
- Codex SDK remains the primary AI planner when `LLM_PROVIDER=codex-sdk`. Recoverable runtime failures such as quota/usage-limit responses, timeouts, aborted requests, malformed JSON, or an invalid selected entry file fall back to deterministic ingestion so uploads can still be reviewed.
- Missing Codex setup, missing CLI binaries, and authentication/configuration failures remain strict when `CODEX_AUTH_REQUIRED=true`; fix the Codex installation or local auth instead of silently bypassing it.
- Fallback runs store `usedFallback=true` and the Codex error payload on the ingestion run so the UI, exports, and support staff can see that deterministic recovery was used.
