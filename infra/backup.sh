#!/usr/bin/env bash
# DB 전체를 backups/ 에 압축해 두고 14일이 지난 것을 지웁니다. cron 이 매일 새벽에 돌립니다.
set -euo pipefail
cd "$(dirname "$0")"

keep_days=14
compose=(docker compose -f compose.prod.yaml)
remote=$(sed -n 's/^BACKUP_REMOTE=//p' .env)

umask 077
mkdir -p backups
file=backups/mytrack-$(date -u +%Y%m%dT%H%M%SZ).dump
trap 'rm -f "$file.part"' EXIT
"${compose[@]}" exec -T postgres pg_dump -U postgres -Fc mytrack > "$file.part"
# 끝까지 읽히는 파일만 백업으로 남깁니다.
"${compose[@]}" exec -T postgres pg_restore --list < "$file.part" > /dev/null
mv "$file.part" "$file"
echo "백업: $file ($(du -h "$file" | cut -f1))"

find backups -name 'mytrack-*.dump' -mtime +$((keep_days - 1)) -delete
if [[ -n $remote ]]; then
	rclone copy "$file" "$remote"
	rclone delete "$remote" --include 'mytrack-*.dump' --min-age "${keep_days}d"
	echo "복사: $remote"
else
	echo "BACKUP_REMOTE 가 비어 있어 이 서버에만 두었습니다." >&2
fi
