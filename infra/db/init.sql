-- 서비스별 스키마와 DB 사용자. 볼륨이 비어 있을 때 한 번만 실행됩니다.
-- 표는 각 서비스의 마이그레이션이 만듭니다.
\set ON_ERROR_STOP on
\getenv core_password CORE_DB_PASSWORD
\getenv notifier_password NOTIFIER_DB_PASSWORD
\getenv stats_password STATS_DB_PASSWORD

create user core with password :'core_password';
create user notifier with password :'notifier_password';
create user stats with password :'stats_password';

-- 소유자만 접근할 수 있으므로 다른 서비스의 스키마는 읽지 못합니다.
create schema core authorization core;
create schema notifier authorization notifier;
create schema stats authorization stats;

alter role core set search_path = core;
alter role notifier set search_path = notifier;
alter role stats set search_path = stats;

revoke all on schema public from public;
