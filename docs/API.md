# MyTrack API 설계

> 작성일 2026-12-09. 실제 기준은 `contracts/openapi/*.yaml` 이고, 이 문서는 그 규칙과 이유를 설명합니다. core-api 명세는 코드에서 생성하고 테스트가 둘이 같은지 검사합니다. 모든 요청과 응답은 JSON, 시각은 ISO 8601 UTC.

## 1. 공통 규칙

| 항목 | 규칙 |
| --- | --- |
| 기본 경로 | core-api `/api/v1`, stats `/stats/v1` |
| 인증 | `Authorization: Bearer <액세스 토큰>`. 로그인과 토큰 갱신만 예외 |
| 이슈 식별 | 경로에는 `id`(uuid) 또는 `BLOG-12` 같은 키 둘 다 허용 |
| 목록 | 커서 방식 `?cursor=&limit=50`(최대 100), 응답은 `{ items[], nextCursor }`. 마지막 쪽이면 `nextCursor` 는 `null`. 커서는 같은 `sort` 에서만 씀 |
| 수정 | `PATCH` 는 보낸 필드만 바꿈. 비울 수 있는 값(`dueDate`, 프로젝트 `description`)은 `null` 을 보내면 지움. 본문에 `version` 필수, 다르면 409 |
| 오류 | RFC 9457 Problem Details: `{ type, title, status, detail, errors[] }` |
| 멱등성 | 프로젝트·이슈 생성과 빠른 추가에 `Idempotency-Key` 헤더(200자까지)를 받으면 24시간 동안 같은 키의 재요청은 같은 응답. 같은 키로 다른 내용을 보내면 422. 실패한 요청은 기억하지 않음 |

## 2. core-api

### 인증

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| POST | /auth/login | `{email, password}` → 액세스 토큰 + 리프레시 쿠키 |
| POST | /auth/refresh | 리프레시 쿠키로 새 액세스 토큰 |
| POST | /auth/logout | 리프레시 토큰 폐기 |
| GET | /me | 내 정보, 시간대 |
| GET | `/api/.well-known/jwks.json` | 토큰 검증용 공개키 (인증 없음). `/v1` 아래가 아님 |

- 로그인과 갱신 응답: `{ accessToken, tokenType: "Bearer", expiresIn }` (초 단위).
- 리프레시 쿠키 `mytrack_refresh`: HttpOnly, Secure, SameSite=Strict, 경로 `/api/v1/auth`. 갱신해도 쿠키는 바뀌지 않고 로그인 후 14일이 지나면 다시 로그인합니다.
- 같은 IP 에서 로그인에 1분 안에 5번 실패하면 429 와 `Retry-After` 헤더를 돌려줍니다. 성공하면 횟수를 지웁니다.
- 가입 화면은 두지 않습니다. 사용자가 한 명도 없을 때 서버가 시작하면 환경 변수 `MYTRACK_ADMIN_EMAIL`, `MYTRACK_ADMIN_PASSWORD` 로 첫 사용자를 만듭니다.

### 프로젝트

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | /projects?archived=false | 목록 + 프로젝트별 열린 이슈 수 |
| POST | /projects | `{key, name, color, description?}` 기본 상태 3개도 함께 생성 |
| GET | /projects/{id} | 상세 + 상태 목록 |
| PATCH | /projects/{id} | 이름, 키, 색, 설명 |
| POST | /projects/{id}/archive | 보관 |
| POST | /projects/{id}/unarchive | 보관 해제 |
| DELETE | /projects/{id} | 이슈까지 삭제. 이슈가 있으면 `?confirm=true` 필요, 없으면 409 |

- 응답: `{ id, key, name, description, color, archivedAt, issueCount, openIssueCount, states[{id, name, isResolved}], createdAt, updatedAt, version }`. 목록과 상세가 같은 모양입니다. `issueCount` 는 완료한 것까지 센 전체 이슈 수로, 삭제를 확인할 때 보여줍니다.
- 목록은 개수가 적으므로 커서 없이 `{ items[] }` 로 모두 돌려줍니다. `archived=true` 면 보관한 것만 나옵니다.
- 같은 키의 프로젝트가 이미 있으면 409.

### 이슈

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | /issues | 검색·필터 (아래 표) |
| POST | /projects/{id}/issues | 생성 |
| POST | /issues/quick | 빠른 추가 한 줄 `{projectId, text}` 를 서버에서 해석해 생성 |
| GET | /issues/{idOrKey} | 상세 |
| PATCH | /issues/{idOrKey} | 필드 수정, 상태 변경 포함 |
| POST | /issues/{idOrKey}/move | 보드 이동 `{stateId, afterIssueId?, beforeIssueId?, version}` |
| POST | /issues/bulk | 여러 개 한 번에 `{ids[], set: {stateId?, priority?, addTags?, removeTags?}}` |
| DELETE | /issues/{idOrKey} | 삭제 |
| POST | /issues/{idOrKey}/restore | 30초 안의 삭제 되돌리기 (2단계, 1단계는 화면에서 재생성) |

`GET /issues` 쿼리:

| 파라미터 | 예 | 뜻 |
| --- | --- | --- |
| projectId | `p_1` | 없으면 모든 프로젝트 |
| q | `댓글` | 제목, 설명, 키의 부분 일치. 띄어 쓴 단어는 모두 들어 있어야 함 |
| state | `todo,doing` | 상태 이름, 여러 개 |
| resolved | `false` | 열린 것만 |
| priority | `0,1` | |
| tag | `버그` | 대소문자를 가리지 않음 |
| due | `overdue`, `today`, `week`, `none`, `2026-12-01..2026-12-31` | |
| sort | `priority`, `due`, `updated`, `-created`, `rank` | `-` 는 내림차순. 기본 `-created`. 마감 없는 이슈는 `due`, `-due` 모두 맨 뒤 |

- `due=overdue` 는 완료하지 않은 것만, `week` 는 오늘부터 이번 주 일요일까지. 기간은 양 끝 날짜를 포함합니다. 모두 사용자 시간대 기준.
- `projectId` 없이 찾으면 보관한 프로젝트의 이슈는 빠집니다.

보드 이동과 여러 개 바꾸기:

- `move`: `afterIssueId` 는 그 이슈 바로 뒤, `beforeIssueId` 는 바로 앞. 둘 다 있으면 `afterIssueId` 를 따르고, 둘 다 없으면 칸 맨 뒤. 기준 이슈가 그 칸에 없으면 409.
- `PATCH` 나 `bulk` 로 상태를 바꾸면 새 칸 맨 뒤로 갑니다.
- `bulk`: `ids` 는 1~100개의 uuid, 순서대로 새 칸에 놓임. 응답은 `{ items[] }`. `version` 없이 덮어쓰며, 하나라도 없거나 실패하면 아무것도 바꾸지 않습니다.

### 오늘 화면용

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | /today | `{overdue[], dueToday[], dueThisWeek[], urgentNoDue[]}` 사용자 시간대 기준 |

완료한 이슈와 보관한 프로젝트는 빠집니다. `dueThisWeek` 는 내일부터 이번 주 일요일까지.

### 태그

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | /tags | 전체, 사용 수 포함 |
| PATCH | /tags/{id} | 이름, 색 |
| DELETE | /tags/{id} | 이슈에서도 빠짐 |

태그 응답은 `{ id, name, color, issueCount }`, 목록은 커서 없이 `{ items[] }`. `PATCH` 에 `version` 은 필요 없고 `color` 는 `null` 로 지웁니다. 이미 있는 이름으로 바꾸면 409.

### 데이터 이동

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | /export | 전체 JSON |
| POST | /import | 같은 형식으로 가져오기. 시험판의 데이터 형식도 받음 |

- 내보내기: `{ format: "mytrack", version: 1, exportedAt, tags[], projects[{ ..., states[], issues[] }] }`. id 는 넣지 않고, `issues` 는 보드에 보이는 순서(칸, 칸 안 순서)대로입니다. 비밀번호와 토큰은 들어가지 않습니다.
- 가져오기는 기존 데이터에 더합니다. 이슈 번호, 만든 때, 완료한 때를 유지하고 id 는 새로 만듭니다. 응답은 `{ projects, issues, tags }` 개수이고, `tags` 는 파일에 나온 태그 수입니다.
- 이미 있는 프로젝트 키가 하나라도 있으면 409, 값이 잘못되면 400 이고 아무것도 가져오지 않습니다.
- **[가정]** 시험판 형식은 실제 파일을 확인하지 못해 아래로 추정했습니다. `format` 이 없고 맨 위에 `issues` 가 있으면 시험판으로 봅니다. 11주차에 실제로 옮기기 전에 확인합니다.

```json
{
  "projects": [{ "id": "p_1", "key": "BLOG", "name": "블로그 리뉴얼", "color": "#0B4F8A", "archived": false }],
  "issues": [{
    "id": "i_42", "projectId": "p_1", "number": 12, "title": "댓글 기능", "description": "",
    "state": "doing", "priority": 1, "dueDate": "2026-12-20", "tags": ["기능"],
    "createdAt": "2026-12-01T09:00:00Z", "updatedAt": "2026-12-02T09:00:00Z", "resolvedAt": null
  }]
}
```

`state` 는 `todo`, `doing`, `done`. `id`, `projectId`, `number`, `title`, `state` 와 프로젝트의 `key`, `name` 만 필수입니다.

### 이슈 생성과 수정 규칙

- 생성: `title` 만 필수. `description`, `stateId`(기본은 첫 번째 상태), `priority`, `dueDate`, `tags` 는 선택.
- 수정: 위 필드 중 보낸 것만 바꿈. `tags` 는 보낸 목록으로 통째로 바꿈.
- `tags` 는 이름 목록이고, 없는 태그는 새로 만듭니다. 대소문자만 다른 이름은 같은 태그입니다.
- 다른 프로젝트의 `stateId` 는 400. 다른 사용자의 프로젝트와 이슈는 404.

### 예시: 이슈 생성

```http
POST /api/v1/projects/0b9c.../issues
Authorization: Bearer eyJ...
Idempotency-Key: 7f1c...

{ "title": "댓글 기능 붙이기", "priority": 1, "dueDate": "2026-12-20", "tags": ["기능"] }
```

```json
201 Created
{
  "id": "4e2a...", "key": "BLOG-13", "projectId": "0b9c...", "number": 13,
  "title": "댓글 기능 붙이기", "description": "",
  "state": { "id": "...", "name": "할 일", "isResolved": false },
  "priority": 1, "dueDate": "2026-12-20", "tags": ["기능"], "resolvedAt": null,
  "createdAt": "2026-12-09T12:00:00Z", "updatedAt": "2026-12-09T12:00:00Z", "version": 1
}
```

## 3. stats

모두 `GET`, 인증 필요. 기간은 `?from=2026-10-01&to=2026-12-31&projectId=`.

| 경로 | 응답 |
| --- | --- |
| /throughput?bucket=week | 주별 완료 이슈 수 |
| /lead-time | 생성→완료 일수의 중앙값, 85번째 백분위, 분포 |
| /overdue-trend | 날짜별 열린 이슈 수와 기한 지남 수 |
| /summary | 이번 주 완료, 지난주 대비, 가장 오래 열린 이슈 5개 |

## 4. notifier

외부 API 없음. 운영용으로 `GET /health` 와 `POST /internal/digest/run` (관리 토큰 필요, 아침 요약 즉시 발송 테스트용)만 둡니다.

## 5. 빠른 추가 문법

| 입력 | 해석 |
| --- | --- |
| `!긴급` `!높음` `!보통` `!낮음` 또는 `!1`~`!4` | 우선순위 |
| `#태그` | 태그, 여러 개 가능 |
| `오늘`, `내일`, `모레`, `월요일`~`일요일`, `12/24`, `2026-12-24` | 마감일. 요일은 다가오는 그 요일 |
| 나머지 | 제목 |

- 띄어쓰기로 나눈 낱말 단위로 해석합니다. 해석하지 못한 `!` `#` 낱말과 없는 날짜는 제목에 남습니다.
- 오늘이 금요일일 때 `금요일` 은 다음 주 금요일입니다. `12/24` 가 이미 지났으면 내년입니다.
- 날짜가 여러 개면 마지막 것만 마감이고 앞의 것은 제목에 남습니다. 우선순위가 여러 개면 마지막 것을 씁니다.
- 제목이 비면 400.

예: `도메인 갱신 !긴급 #관리 금요일` → 제목 "도메인 갱신", 긴급, 태그 관리, 마감 이번 금요일.
