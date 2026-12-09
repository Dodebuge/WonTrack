# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Design-only so far: no code, no build, no tests. The repo holds the design docs (Korean) for **MyTrack**, a personal YouTrack-style issue tracker that doubles as a multi-language job-hunting portfolio. Work follows the 17-week plan in `ROADMAP.md` (starts 2026-12-14, week 1 = monorepo scaffolding).

Rule from README: **when a decision changes, update the doc first, then the code.** Items marked **[가정]** are unconfirmed assumptions — ask the user before treating them as settled.

| Doc | Source of truth for |
| --- | --- |
| `ARCHITECTURE.md` | services, event contract, tech choices, deploy, security |
| `DATA-MODEL.md` | per-service DB schemas and value rules |
| `API.md` | endpoints, query params, quick-add syntax (draft; `contracts/openapi/*.yaml` wins once it exists) |
| `UI.md` | routes, screen specs, shortcuts, design tokens, `apps/web/src` layout |
| `ROADMAP.md` | weekly tasks and "완료 기준" (done criteria) |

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

None yet. Once scaffolded (ROADMAP week 1), local infra is `docker compose -f infra/compose.yaml up`, and CI runs per-service via GitHub Actions `paths` filters. Add the real build/test/single-test commands here when each app is created.
