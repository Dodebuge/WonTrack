# MyTrack 데이터 모델

> 작성일 2026-12-09. PostgreSQL 하나에 서비스별 스키마를 나눕니다. 마이그레이션은 각 서비스가 자기 스키마만 관리합니다.

## 1. core 스키마 (core-api 소유)

```mermaid
erDiagram
  users ||--o{ projects : owns
  projects ||--o{ project_states : has
  projects ||--o{ issues : contains
  issues }o--o{ tags : tagged
  users ||--o{ tags : owns
  users ||--o{ refresh_tokens : has
  issues ||--o{ issue_links : "from / to (2단계)"
  issues ||--o{ comments : "has (2단계)"
```

### users

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | uuid PK | |
| email | text unique | 로그인 아이디. 소문자로 저장 |
| password_hash | text | Argon2id |
| display_name | text | |
| timezone | text | 기본 `Asia/Seoul`. 마감과 아침 요약 기준 |
| created_at | timestamptz | |

### refresh_tokens

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | uuid PK | |
| user_id | uuid FK users | |
| token_hash | char(64) unique | 토큰의 SHA-256. 원문은 저장하지 않음 |
| expires_at | timestamptz | 발급 후 14일 |
| created_at | timestamptz | |

로그아웃하면 행을 지웁니다. 만료된 행은 다음 로그인 때 지웁니다.

### projects

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | uuid PK | |
| owner_id | uuid FK users | |
| key | varchar(8) | 영문 대문자로 시작, 사용자 안에서 유일. 예: BLOG |
| name | text | |
| description | text null | |
| color | char(7) | `#0B4F8A` 형식 |
| next_number | int | 다음 이슈 번호, 1부터 |
| archived_at | timestamptz null | 보관 시각 |
| created_at, updated_at | timestamptz | |
| version | int | 낙관적 잠금. 이슈 번호 발급으로는 바뀌지 않음 |

제약: `unique (owner_id, key)`

### project_states

프로젝트마다 상태 목록을 둡니다. 1단계에서는 프로젝트 생성 시 기본 세 개를 만들고 화면에서 편집하지 않습니다.

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | uuid PK | |
| project_id | uuid FK projects | |
| name | text | 할 일, 진행 중, 완료 |
| position | int | 보드 칸 순서 |
| is_resolved | boolean | 완료 계열이면 true. 리드타임과 "열린 이슈" 계산에 사용 |

제약: `unique (project_id, name)`

### issues

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | uuid PK | |
| project_id | uuid FK projects | |
| number | int | 프로젝트 안 번호. 화면에는 `BLOG-12` |
| title | varchar(200) | 필수 |
| description | text | 마크다운 |
| state_id | uuid FK project_states | |
| priority | smallint | 0 긴급, 1 높음, 2 보통, 3 낮음 |
| due_date | date null | 시각 없이 날짜만, 사용자 시간대 기준 |
| board_rank | text | 칸 안 순서. LexoRank 방식 문자열이라 사이에 끼워 넣어도 다른 행을 안 고침. 바이트 순서로 비교(`collate "C"`). 36진수 6자리로 시작하고 사이에 끼울 자리가 없으면 길어짐 |
| resolved_at | timestamptz null | 완료 계열 상태로 들어간 시각 |
| created_at, updated_at | timestamptz | |
| version | int | 낙관적 잠금. 두 기기 동시 수정 시 409 응답 |

제약과 인덱스:

- `unique (project_id, number)`
- `unique index (project_id, state_id, board_rank)` 보드 조회, 같은 칸의 순서 겹침 방지. 순서를 정할 때는 프로젝트 행을 잠금
- `index (due_date) where resolved_at is null` 오늘 화면, 알림
- 검색은 인덱스 없이 `ilike` 부분 일치. `to_tsvector` 는 단어 단위라 한국어 부분 검색이 안 됨. 느려지면 `pg_trgm` 을 검토

이슈 번호 발급: 같은 트랜잭션에서 `update projects set next_number = next_number + 1 ... returning` 으로 잠그고 받습니다. 지운 번호는 다시 쓰지 않습니다.

### tags, issue_tags

| 표 | 열 |
| --- | --- |
| tags | id uuid PK, owner_id, name text, color char(7) null. `unique (owner_id, lower(name))` |
| issue_tags | issue_id, tag_id. PK (issue_id, tag_id) |

태그는 프로젝트를 넘어 공통으로 씁니다.

### idempotency_keys

| 열 | 형식 | 설명 |
| --- | --- | --- |
| owner_id, key | uuid, text | PK |
| request_hash | char(64) | 경로와 본문의 SHA-256. 같은 키에 다른 내용이 왔는지 확인 |
| response | text | 처음 돌려준 응답 JSON |
| created_at | timestamptz | 24시간이 지난 행은 다음 생성 요청 때 지움 |

### outbox

| 열 | 형식 | 설명 |
| --- | --- | --- |
| id | text PK | 이벤트 ULID |
| type | text | `issue.created` 등 |
| payload | jsonb | 이벤트 전체 |
| created_at | timestamptz | |
| published_at | timestamptz null | Redis로 보낸 시각 |

`index (id) where published_at is null` 보내지 않은 것 조회. ULID 순서가 곧 발생 순서입니다.

### 2단계 표 (구조만 미리 정함)

| 표 | 열 |
| --- | --- |
| issue_links | id, from_issue_id, to_issue_id, kind (`subtask_of`, `blocks`, `relates`) |
| comments | id, issue_id, body text, created_at, updated_at |
| issue_history | id, issue_id, field, old_value jsonb, new_value jsonb, changed_at |
| work_logs | id, issue_id, minutes int, logged_on date, note |
| saved_searches | id, owner_id, name, query jsonb |

## 2. notifier 스키마 (notifier 소유)

| 표 | 열 | 설명 |
| --- | --- | --- |
| due_issues | issue_id PK, owner_id, project_key, number, title, due_date, priority, resolved bool | 이벤트로 만든 투영 |
| notification_log | id, owner_id, kind, sent_at, payload jsonb | 같은 날 같은 알림을 두 번 보내지 않게 |
| processed_events | event_id PK, processed_at | 중복 이벤트 무시 |

## 3. stats 스키마 (stats 소유)

| 표 | 열 | 설명 |
| --- | --- | --- |
| issue_facts | issue_id PK, owner_id, project_id, priority, created_at, resolved_at, due_date | 이슈 한 건의 요약 |
| state_changes | id, issue_id, from_state, to_state, is_resolved, changed_at | 상태 변경 기록 |
| daily_snapshot | owner_id, project_id, day, open_count, overdue_count | 매일 자정 계산 |
| processed_events | event_id PK, processed_at | 중복 이벤트 무시 |

## 4. 값 규칙 요약

| 항목 | 규칙 |
| --- | --- |
| 프로젝트 키 | `^[A-Z][A-Z0-9]{1,7}$` |
| 프로젝트 이름 | 1~100자, 앞뒤 공백 제거 |
| 제목 | 1~200자, 앞뒤 공백 제거 |
| 태그 | 이름 1~50자, 앞뒤 공백 제거. 이슈 하나에 20개까지 |
| 우선순위 | 0~3, 기본 2(보통) |
| 마감 | 날짜만. "기한 지남"은 사용자 시간대의 오늘보다 이전이고 미완료일 때 |
| 시각 | DB는 모두 UTC `timestamptz`, 화면에서 사용자 시간대로 표시 |
| 삭제 | 이슈는 실제 삭제 + `issue.deleted` 이벤트. 프로젝트는 보관이 기본, 삭제는 이슈까지 함께 |
