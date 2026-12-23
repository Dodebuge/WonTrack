# MyTrack 아키텍처

> 작성일 2026-12-09. 개인 프로젝트 관리 툴이자 이직용 포트폴리오.
> 표시: **[가정]** 은 아직 확인이 필요한 부분입니다.

## 1. 한 줄 요약

화면은 TypeScript와 React, 핵심 API는 Kotlin과 Spring Boot, 알림은 Go, 통계는 Python으로 나눠 만들고, 한 대의 서버에서 Docker Compose로 함께 돌립니다. 서비스끼리는 이벤트 스트림으로 느슨하게 연결하고, 각 서비스가 자기 데이터만 소유합니다.

## 2. 왜 이렇게 나누나

| 목표 | 설계에서의 답 |
| --- | --- |
| 이직 포트폴리오로 여러 언어를 보여준다 | 언어마다 맡은 일이 분명한 서비스 하나씩 |
| 혼자 끝까지 만들 수 있어야 한다 | 서버 1대, 저장소 하나(모노레포), DB 인스턴스 하나 |
| 면접에서 설명할 거리가 있어야 한다 | 이벤트 기반 연동, 아웃박스 패턴, JWT/JWKS, 서비스별 스키마 분리, CI/CD |
| 실제로 매일 쓴다 | 핵심 API와 화면을 먼저 끝내 11주차에 실사용 시작 |

## 3. 시스템 구성

```mermaid
flowchart LR
  user([브라우저 / 휴대폰])
  subgraph server[VPS 1대 · Docker Compose]
    caddy[Caddy<br/>HTTPS, 라우팅]
    web[web<br/>React 정적 파일]
    core[core-api<br/>Kotlin · Spring Boot]
    notifier[notifier<br/>Go]
    stats[stats<br/>Python · FastAPI]
    redis[(Redis Streams<br/>mytrack.events)]
    pg[(PostgreSQL<br/>스키마: core / notifier / stats)]
  end
  mail[[메일 또는 메신저]]

  user --> caddy
  caddy -- "/" --> web
  caddy -- "/api/*" --> core
  caddy -- "/stats/*" --> stats
  core -- 읽기·쓰기 --> pg
  core -- 아웃박스 릴레이 --> redis
  redis -- 소비 --> notifier
  redis -- 소비 --> stats
  notifier -- 자기 스키마 --> pg
  stats -- 자기 스키마 --> pg
  notifier --> mail
```

## 4. 서비스별 책임

| 서비스 | 언어·프레임워크 | 책임 | 공개 경로 | 소유 데이터 |
| --- | --- | --- | --- | --- |
| web | TypeScript, React, Vite | 모든 화면. 보드, 목록, 오늘, 이슈 상세, 리포트 | `/` | 없음 (브라우저 상태만) |
| core-api | Kotlin, Spring Boot | 로그인, 프로젝트·이슈·태그 CRUD, 이슈 번호, 검색·필터, 이벤트 발행 | `/api/*` | `core` 스키마 |
| notifier | Go | 마감 임박·지남 알림, 매일 아침 요약 발송 | 없음 (헬스체크만) | `notifier` 스키마 |
| stats | Python, FastAPI | 주간 처리량, 리드타임, 기한 초과 추이 계산과 조회 | `/stats/*` | `stats` 스키마 |
| Caddy | - | HTTPS 인증서 자동 발급, 경로별 라우팅 | 80, 443 | - |
| PostgreSQL | - | 서비스별 스키마와 DB 사용자 분리 | 내부 | - |
| Redis | - | 이벤트 스트림 (Redis Streams, 소비자 그룹) | 내부 | - |

규칙: 서비스는 **다른 서비스의 스키마를 읽지 않습니다**. 필요한 데이터는 이벤트로 받아 자기 스키마에 투영(projection)해 둡니다.

## 5. 핵심 흐름

### 5.1 이슈를 "완료"로 옮길 때

```mermaid
sequenceDiagram
  participant W as web
  participant C as core-api
  participant DB as PostgreSQL(core)
  participant R as Redis Streams
  participant S as stats
  participant N as notifier
  W->>C: PATCH /api/issues/{id} {state: "done"}
  C->>DB: 트랜잭션: issues 수정 + outbox 행 추가
  C-->>W: 200 (수정된 이슈)
  loop 1초마다
    C->>DB: 보내지 않은 outbox 읽기
    C->>R: XADD mytrack.events issue.state_changed
    C->>DB: outbox 보냄 표시
  end
  R-->>S: issue.state_changed (stats 그룹)
  S->>S: 상태 변경 기록 저장, 처리량 갱신
  R-->>N: issue.state_changed (notifier 그룹)
  N->>N: 끝난 이슈는 알림 대상에서 제거
```

### 5.2 마감 알림

1. notifier는 `issue.created`, `issue.updated`, `issue.deleted` 이벤트로 `notifier.due_issues` 표를 최신으로 유지합니다.
2. 매일 08:00 KST에 오늘 마감, 기한 지남, 이번 주 마감 목록을 만들어 한 통으로 보냅니다. **[가정]** 채널은 이메일.
3. 마감 1시간 전 알림은 2단계 기능입니다 (마감에 시각이 없으므로).

### 5.3 로그인

- core-api가 RS256으로 서명한 액세스 토큰(15분)과 리프레시 토큰(14일, HttpOnly 쿠키)을 발급합니다.
- 공개키는 `GET /api/.well-known/jwks.json` 으로 공개하고, stats는 이 키로 토큰을 검증합니다.
- 사용자는 한 명이지만 `users` 표와 `owner_id` 를 처음부터 둡니다. 나중에 여러 사용자로 넓히기 쉽고, 면접에서 설명하기도 좋습니다.

## 6. 이벤트 규약

스트림 이름 `mytrack.events`, 메시지 한 건의 형식:

```json
{
  "id": "01JF3K8M2Q...",          // ULID, 중복 처리 방지용
  "type": "issue.state_changed",
  "occurredAt": "2026-12-09T12:00:00Z",
  "ownerId": "0b9c...",
  "version": 1,
  "data": {
    "issueId": "4e2a...", "projectId": "7f1c...",
    "from": { "id": "...", "name": "진행 중", "isResolved": false },
    "to": { "id": "...", "name": "완료", "isResolved": true },
    "resolvedAt": "2026-12-09T12:00:00Z"
  }
}
```

정확한 형식은 `contracts/events/events.v1.schema.json` 이 기준이고, core-api 테스트가 실제 이벤트를 이 스키마로 검사합니다.

| type | 언제 | data |
| --- | --- | --- |
| project.created / updated / archived / deleted | 프로젝트 변경. 보관 해제는 updated | `project` (전체) |
| issue.created | 이슈 생성, 가져오기 | `issue` (전체). 가져온 이슈는 이미 완료 상태일 수 있음 |
| issue.updated | 상태 외 필드 변경 | `issue` (전체), `changedFields` |
| issue.state_changed | 상태 변경 | issueId, projectId, from, to, resolvedAt |
| issue.deleted | 삭제 | issueId, projectId |

원칙:

- 상태와 다른 필드를 함께 바꾸면 `issue.state_changed` 와 `issue.updated` 가 둘 다 나옵니다. 값이 그대로인 수정과 칸 안 순서만 바꾼 이동은 이벤트가 없습니다.
- 프로젝트를 지우면 `project.deleted` 하나만 나옵니다. 소비자가 그 프로젝트의 이슈도 지웁니다. 태그 이름 변경과 삭제는 이벤트가 없습니다.
- **적어도 한 번** 전달. 소비자는 `id` 로 중복을 걸러냅니다(각 서비스의 `processed_events` 표).
- 이벤트는 추가만 하고 고치지 않습니다. 형식을 바꾸면 `version` 을 올립니다.
- 소비자가 처리에 5번 실패하면 `mytrack.events.dead` 로 옮기고 로그를 남깁니다.

## 7. 저장소(리포지토리) 구조

하나의 Git 저장소(모노레포)로 관리합니다.

```
mytrack/
├─ apps/
│  ├─ web/          # React + TypeScript
│  ├─ core-api/     # Kotlin + Spring Boot (Gradle Kotlin DSL)
│  ├─ notifier/     # Go
│  └─ stats/        # Python (uv)
├─ contracts/
│  ├─ openapi/      # core-api.yaml, stats.yaml (API 명세가 기준)
│  └─ events/       # 이벤트 JSON Schema
├─ infra/
│  ├─ compose.yaml          # 로컬 개발
│  ├─ compose.prod.yaml     # 서버 배포
│  ├─ Caddyfile
│  ├─ backup.sh, restore.sh, new-env.sh
│  └─ db/init.sql           # 스키마와 DB 사용자 생성
├─ docs/            # 이 설계 문서들
└─ .github/workflows/       # 서비스별 CI, 배포
```

## 8. 기술 선택

버전은 2026-12-09에 확인한 최신 안정판 기준입니다. 시작할 때 한 번 더 확인하세요.

| 영역 | 선택 | 이유 |
| --- | --- | --- |
| 화면 | React 19, TypeScript, Vite, React Router, TanStack Query, dnd-kit | 채용 공고에서 가장 흔한 조합, 드래그 보드에 dnd-kit |
| API 클라이언트 | openapi-typescript 로 `contracts/openapi` 에서 타입 생성 | 명세와 코드가 어긋나지 않게 |
| 핵심 API | Kotlin 2.4, Spring Boot 4.1, Java 25 | 국내 백엔드 채용 수요 최다 |
| 데이터 접근 | Spring Data JPA + Flyway | JPA 경험을 많이 물어봄, 마이그레이션은 Flyway |
| 인증 | Spring Security, 자체 JWT 발급 + JWKS | 표준 방식 설명 가능 |
| 테스트 | JUnit 5, Kotest 단언, Testcontainers(PostgreSQL, Redis) | 실제 DB로 통합 테스트 |
| 알림 | Go 1.27, pgx, sqlc, go-redis | 가볍고 단일 바이너리, 백그라운드 작업에 적합 |
| 통계 | Python, FastAPI, Polars, psycopg, uv | 데이터 처리와 AI 쪽 확장 |
| DB | PostgreSQL | 스키마 분리, JSONB, 전문 검색 |
| 메시징 | Redis Streams | Kafka보다 가볍고 소비자 그룹 개념은 같음 |
| 배포 | Docker Compose, Caddy, GitHub Actions, GHCR | 서버 1대에 맞는 가장 단순한 구성 |

다른 선택지와 버린 이유:

- **Kafka**: 서버 1대에 비해 무겁습니다. 이벤트 규약을 지켜 두면 나중에 바꿀 수 있습니다.
- **Kubernetes**: 혼자 운영하기에 비용과 시간이 큽니다. 포트폴리오에 꼭 필요하면 마지막 단계에서 k3s로 옮기는 것을 선택 과제로 둡니다.
- **Java 대신 Kotlin**: 둘 다 Spring Boot 채용에서 통합니다. Kotlin으로 정했습니다.

## 9. 배포와 운영

| 항목 | 방식 |
| --- | --- |
| 서버 | **[가정]** 2 vCPU, 4GB 메모리 VPS 한 대 (월 1~2만 원대) |
| 도메인 | **[가정]** 개인 도메인 하나, Caddy가 HTTPS 자동 발급 |
| CI | 서비스 폴더가 바뀐 경우에만 해당 서비스 빌드·테스트 (paths 필터) |
| CD | main 에서 그 앱의 CI 가 통과하면 이미지 빌드 → GHCR 푸시 → SSH로 `docker compose pull && up -d`. 서버 주소(`DEPLOY_HOST`)를 등록하기 전에는 이미지만 올림. 순서와 설정은 [DEPLOY.md](DEPLOY.md) |
| 백업 | 매일 새벽 `infra/backup.sh` 가 `pg_dump` 를 압축해 두고 다른 저장소로 복사(rclone), 14일 보관. 복사할 곳은 **[가정]** 미정. `infra/restore.sh --check` 로 운영 DB 를 건드리지 않고 복구를 연습 |
| 로그 | 모든 서비스 JSON 한 줄 로그, `docker compose logs` 로 확인 |
| 헬스체크 | 서비스마다 `/health`. Compose healthcheck에 연결 |
| 비밀값 | 서버의 `.env` 파일(깃에 올리지 않음), GitHub Actions Secrets |

선택 과제(시간이 남으면): Prometheus와 Grafana 대시보드, OpenTelemetry로 서비스 간 추적.

## 10. 보안 기본

- 운영 구성에는 지금 쓰는 서비스(Caddy, web, core-api, PostgreSQL)만 둡니다. Redis 와 notifier 는 12주차, stats 는 14주차에 더합니다.
- 공개되는 것은 Caddy의 80, 443 포트뿐입니다. DB와 Redis는 내부 네트워크에만 둡니다.
- 서비스마다 DB 사용자를 따로 두고, 자기 스키마 권한만 줍니다.
- 비밀번호는 Argon2id로 저장하고, 로그인 실패는 IP당 분당 5회로 제한합니다.
- CORS는 내 도메인만 허용합니다. 같은 도메인 아래 경로로 나누므로 대부분 필요 없습니다.

## 11. 열린 질문

1. 알림 채널: 이메일, 텔레그램, 디스코드 중 무엇으로 받으실까요? **[가정]** 이메일.
2. ~~핵심 API 언어~~: Kotlin으로 결정 (2026-12-22).
3. 서버: 이미 쓰시는 클라우드나 VPS가 있나요? **[가정]** 새로 VPS 한 대.
4. 포트폴리오로 공개할 때 저장소를 public으로 둘 예정인가요? 그렇다면 비밀값 관리 규칙을 처음부터 더 엄격히 잡겠습니다.
