# MyTrack

개인 프로젝트를 YouTrack 처럼 관리하는 도구이자, 여러 언어를 쓰는 이직용 포트폴리오입니다.
화면은 TypeScript와 React, 핵심 API는 Kotlin과 Spring Boot, 알림은 Go, 통계는 Python으로 만들고 직접 서버에 배포합니다.

## 로컬에서 실행하기

준비물은 [Docker](https://docs.docker.com/engine/install/)(Compose 포함)와 [mise](https://mise.jdx.dev/getting-started.html)입니다.
Node, Java, Go, Python, uv 는 mise 가 `mise.toml` 에 적힌 버전으로 설치합니다.
아래 명령은 [셸에 mise 를 활성화](https://mise.jdx.dev/getting-started.html#activate-mise)한 상태를 기준으로 합니다.

```bash
mise trust && mise install
docker compose -f infra/compose.yaml up -d --wait   # PostgreSQL, Redis
```

앱은 터미널을 하나씩 열어 실행합니다.

| 앱 | 명령 | 확인 |
| --- | --- | --- |
| web | `cd apps/web && npm ci && npm run dev` | http://localhost:5173 |
| core-api | `cd apps/core-api && ./gradlew bootRun` | http://localhost:8080/health |
| notifier | `cd apps/notifier && go run .` | http://localhost:8081/health |
| stats | `cd apps/stats && uv run uvicorn mytrack_stats.main:app --reload --port 8082` | http://localhost:8082/health |

core-api 를 로컬에서 처음 실행하면 `me@mytrack.local` / `mytrack-local` 사용자가 생깁니다. core-api 테스트에는 Docker 가 필요합니다.

web 개발 서버가 `/api` 는 core-api 로, `/stats` 는 stats 로 넘겨줍니다.

## 설계 문서

| 문서 | 내용 |
| --- | --- |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | 시스템 구성, 서비스별 책임, 이벤트 규약, 기술 선택, 배포와 보안 |
| [DATA-MODEL.md](docs/DATA-MODEL.md) | 서비스별 DB 스키마와 표, 값 규칙 |
| [API.md](docs/API.md) | core-api 와 stats 의 엔드포인트, 빠른 추가 문법 |
| [UI.md](docs/UI.md) | 화면 구조, 라우팅, 화면별 명세, 상호작용, 디자인 토큰 |
| [DEPLOY.md](docs/DEPLOY.md) | 서버 준비, 자동 배포, 백업과 복구 |
| [ROADMAP.md](docs/ROADMAP.md) | 17주 개발 일정, 주차별 작업과 완료 기준 |

문서 안의 **[가정]** 표시는 아직 확인하지 않은 부분입니다. 개발하면서 바뀌면 문서를 먼저 고치고 코드를 고칩니다.
