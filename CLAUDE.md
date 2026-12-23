# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

**MyTrack**: a personal YouTrack-style issue tracker that doubles as a multi-language job-hunting portfolio. Docs are in Korean. Work follows the 17-week plan in `docs/ROADMAP.md`; its checkboxes show progress. core-api has auth (`/api/v1/auth/*`, `/me`, JWKS), and every phase-1 endpoint in `docs/API.md`, and writes events to the `outbox` table (nothing publishes them until week 12); web has login, the app shell, and every phase-1 screen in `docs/UI.md` 4.1-4.8 (reports come in week 15); notifier and stats are skeletons with only `/health`, so much of the architecture below is still planned.

Rule from README: **when a decision changes, update the doc first, then the code.** Items marked **[가정]** are unconfirmed assumptions — ask the user before treating them as settled.

| Doc | Source of truth for |
| --- | --- |
| `docs/ARCHITECTURE.md` | services, event contract, tech choices, deploy, security |
| `docs/DATA-MODEL.md` | per-service DB schemas and value rules |
| `docs/API.md` | endpoints, query params, quick-add syntax (draft; `contracts/openapi/*.yaml` wins once it exists) |
| `docs/UI.md` | routes, screen specs, shortcuts, design tokens, `apps/web/src` layout |
| `docs/DEPLOY.md` | server setup, automatic deploy, backup and restore |
| `docs/ROADMAP.md` | weekly tasks and "완료 기준" (done criteria) |

## Planned architecture (the big picture)

Monorepo, one VPS, Docker Compose, Caddy in front:

- `apps/web` — React 19 + TS + Vite, TanStack Query, dnd-kit. Served at `/`.
- `apps/core-api` — Kotlin + Spring Boot (Gradle KTS), JPA + Flyway. Owns auth, projects, issues, tags. `/api/v1/*`.
- `apps/notifier` — Go (pgx, sqlc, go-redis). Due-date alerts + 08:00 KST daily digest. No public API.
- `apps/stats` — Python FastAPI + Polars, managed with `uv`. `/stats/v1/*`.
- `contracts/openapi`, `contracts/events` — API specs and event JSON Schemas; web types are generated from OpenAPI via openapi-typescript.
- `infra/` — `compose.yaml` (local), `compose.prod.yaml`, `Caddyfile`, `db/init.sql`.

Cross-cutting invariants that span multiple services:

- **One Postgres, one schema per service** (`core`, `notifier`, `stats`) with separate DB users. A service never reads another's schema; it projects what it needs from events.
- **Transactional outbox**: core-api writes the change + an `outbox` row in one transaction; a 1 s relay publishes to Redis Stream `mytrack.events`. Consumers use consumer groups, dedupe by event ULID in their own `processed_events` table (at-least-once), and move a message to `mytrack.events.dead` after 5 failures. Events are append-only; format changes bump `version`.
- **Auth**: core-api signs RS256 JWTs (15 min access, 14 d refresh in HttpOnly cookie) and publishes `/api/.well-known/jwks.json`; stats verifies with it. Single user today, but `owner_id` exists everywhere.
- **Concurrency**: `PATCH` requires `version` (optimistic lock → 409). Issue numbers come from `update projects set next_number = next_number + 1 ... returning` in the same transaction; numbers are never reused. Board order uses LexoRank strings (`board_rank`).
- **Time**: DB stores UTC `timestamptz`; `due_date` is a date-only value in the user's timezone (default `Asia/Seoul`).
- Errors are RFC 9457 Problem Details; list endpoints use cursor pagination.

## Commands

Tool versions are pinned in `mise.toml` (CI uses it too). If mise is not activated in the shell, prefix commands with `mise exec --`. Local infra: `docker compose -f infra/compose.yaml up -d --wait`. `infra/db/init.sql` only runs on an empty volume; `down -v` resets it (and deletes local data).

Run from each app's directory:

| App (port) | Run | Check everything | Single test |
| --- | --- | --- | --- |
| `apps/web` (5173) | `npm run dev` | `npm run lint && npm test && npm run build` | `npx vitest run -t '보관함'` |
| `apps/core-api` (8080) | `./gradlew bootRun` | `./gradlew build` | `./gradlew test --tests '*AuthTests'` |
| `apps/notifier` (8081) | `go run .` | `gofmt -l . && go vet ./... && go test ./...` | `go test -run TestHealth .` |
| `apps/stats` (8082) | `uv run uvicorn mytrack_stats.main:app --reload --port 8082` | `uv run ruff check . && uv run ruff format --check . && uv run pytest` | `uv run pytest tests/test_health.py::test_health` |

The Vite dev server proxies `/api` and `/stats` to the backends, mirroring Caddy. Kotlin is pinned above Spring Boot's managed version via `extra["kotlin.version"]` in `build.gradle.kts`; keep it equal to the plugin version.

Deploy: after CI passes on `main`, `web.yml` and `core-api.yml` call `deploy.yml`, which pushes images to GHCR and updates the server only when the `DEPLOY_HOST` variable is set (no server exists yet). To try `infra/compose.prod.yaml` locally, copy `infra/` elsewhere and set `COMPOSE_PROJECT_NAME`, `HTTP_PORT` and `HTTPS_PORT`; the same goes for `backup.sh` and `restore.sh`.

web notes:

- `npm run e2e` runs Playwright (`apps/web/e2e`) against a built web app, a real core-api (port 18080) and a throwaway DB from `infra/compose.e2e.yaml`; first run `npx playwright install chromium-headless-shell`. Each test makes its own project, so tests run in parallel.
- All issue caches live under the `['issues', ...]` query key. After changing an issue call `storeIssue` and `refreshIssues`; board moves go through `useMoveIssue`, edits in the panel through `issueEditor.ts` (autosave, 409 merge).
- `/issue/KEY` renders as a panel over the page in `location.state.background`; inside `Routes`, `useLocation` returns that background page.
- `features/issue/quickAdd.ts` mirrors core-api's `QuickAdd.kt` for previews; change both and their tests together.
- `src/api/schema.d.ts` is generated from `contracts/openapi/core-api.yaml`: run `npm run api:generate` after the contract changes and commit it (CI runs `api:check`). The generator runs through a pinned `npx` because it does not support TypeScript 7.
- Call the API with `unwrap(api.GET(...))` inside TanStack Query. `src/api/session.ts` keeps the access token in memory, adds it to requests and refreshes it once on 401; never store it elsewhere.
- Styles are CSS Modules using the tokens in `src/index.css`; change `docs/UI.md` section 7 first when a token changes. Below 900px the sidebar becomes a horizontal strip.

core-api notes:

- `bootRun` uses the `local` profile (`application-local.yaml`): login is `me@mytrack.local` / `mytrack-local`. Without that profile, `CORE_DB_PASSWORD` is required and logs are JSON.
- Tests that need the app or DB use `@IntegrationTest`: Testcontainers (Docker required) with the real `infra/db/init.sql`, connecting as the `core` user. Login is rate-limited per IP, so tests use a fresh `remoteAddr` per login. For other endpoints, `TestApi.newUser()` gives an isolated user with a signed token.
- Throw `ApiException(status, detail)` for client-visible errors; `ApiExceptionHandler` renders every error, including ones from security filters, as Problem Details.
- In `IssueService`, lock in the order tags → project → issue, and run queries before mutating entities (auto-flush would bump `version` twice). Any code that sets `board_rank` must hold the project row lock.
- `contracts/openapi/core-api.yaml` is generated: after changing an endpoint or DTO run `./gradlew updateOpenApi`, review the diff and commit it. `OpenApiTests` fails if it is stale, and `TestApi` checks every response against it. springdoc is test-only, so the running server has no docs endpoint.
- Every project/issue change must call `Outbox.record` in the same transaction, after flush. Payloads must match `contracts/events/events.v1.schema.json`.
- `./gradlew build` also fails if line coverage drops below 90% (`koverHtmlReport` shows details).
- The prototype import format (`PrototypeFile`) is a guess, marked **[가정]** in `docs/API.md`; confirm it against a real file before week 11.
- Flyway owns the schema (Hibernate only validates). Never edit a migration that has been pushed; add a new one.
