alter table projects add column version int not null default 1;

create table issues (
    id          uuid primary key,
    project_id  uuid             not null references projects on delete cascade,
    number      int              not null,
    title       varchar(200)     not null check (title <> ''),
    description text             not null default '',
    state_id    uuid             not null references project_states,
    priority    smallint         not null default 2 check (priority between 0 and 3),
    due_date    date,
    board_rank  text collate "C" not null, -- 바이트 순서로 비교해야 순서가 맞습니다
    resolved_at timestamptz,
    created_at  timestamptz      not null,
    updated_at  timestamptz      not null,
    version     int              not null default 1,
    unique (project_id, number)
);

create index issues_board_idx on issues (project_id, state_id, board_rank);
create index issues_due_date_idx on issues (due_date) where resolved_at is null;
create index issues_search_idx on issues using gin (to_tsvector('simple', title || ' ' || description));

create table tags (
    id       uuid primary key,
    owner_id uuid not null references users,
    name     text not null check (name <> ''),
    color    char(7) check (color ~ '^#[0-9A-Fa-f]{6}$')
);

create unique index tags_owner_name_idx on tags (owner_id, lower(name));

create table issue_tags (
    issue_id uuid not null references issues on delete cascade,
    tag_id   uuid not null references tags on delete cascade,
    primary key (issue_id, tag_id)
);

create index issue_tags_tag_id_idx on issue_tags (tag_id);
