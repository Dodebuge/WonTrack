create table users (
    id            uuid primary key,
    email         text        not null unique check (email = lower(email)),
    password_hash text        not null,
    display_name  text        not null,
    timezone      text        not null default 'Asia/Seoul',
    created_at    timestamptz not null
);

create table refresh_tokens (
    id         uuid primary key,
    user_id    uuid        not null references users on delete cascade,
    token_hash char(64)    not null unique,
    expires_at timestamptz not null,
    created_at timestamptz not null
);

create index refresh_tokens_user_id_idx on refresh_tokens (user_id);

create table projects (
    id          uuid primary key,
    owner_id    uuid        not null references users,
    key         varchar(8)  not null check (key ~ '^[A-Z][A-Z0-9]{1,7}$'),
    name        text        not null,
    description text,
    color       char(7)     not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
    next_number int         not null default 1 check (next_number >= 1),
    archived_at timestamptz,
    created_at  timestamptz not null,
    updated_at  timestamptz not null,
    unique (owner_id, key)
);

create table project_states (
    id          uuid primary key,
    project_id  uuid    not null references projects on delete cascade,
    name        text    not null,
    position    int     not null,
    is_resolved boolean not null default false,
    unique (project_id, name)
);
