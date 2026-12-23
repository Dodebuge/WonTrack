-- 같은 칸에서 순서가 겹치면 사이에 끼워 넣을 수 없습니다.
drop index issues_board_idx;
create unique index issues_board_idx on issues (project_id, state_id, board_rank);

-- 검색은 한국어에 맞게 부분 일치(ilike)로 합니다.
drop index issues_search_idx;

create table idempotency_keys (
    owner_id     uuid        not null references users on delete cascade,
    key          text        not null,
    request_hash char(64)    not null,
    response     text, -- 같은 트랜잭션에서 채우므로 커밋된 행에는 항상 있습니다
    created_at   timestamptz not null,
    primary key (owner_id, key)
);
