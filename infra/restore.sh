#!/usr/bin/env bash
# 백업에서 되살립니다.
#   ./restore.sh --check backups/mytrack-....dump   임시 DB 에 풀어 개수만 확인 (운영 DB 는 그대로)
#   ./restore.sh backups/mytrack-....dump           운영 DB 를 백업 내용으로 바꿈
set -euo pipefail

is_check=false
if [[ ${1:-} == --check ]]; then
	is_check=true
	shift
fi
file=$(realpath "${1:?백업 파일을 적어 주세요}")
cd "$(dirname "$0")"

compose=(docker compose -f compose.prod.yaml)
pg() { "${compose[@]}" exec -T postgres "$@"; }
count() {
	pg psql -U postgres -d "$1" -Atc \
		"select format('프로젝트 %s개, 이슈 %s개', (select count(*) from core.projects), (select count(*) from core.issues))" \
		< /dev/null # 아래에서 받을 확인 답을 삼키지 않게
}

if $is_check; then
	db=mytrack_restore_check
	trap 'pg dropdb -U postgres --if-exists "$db"' EXIT
	pg dropdb -U postgres --if-exists "$db"
	pg createdb -U postgres "$db"
	pg pg_restore -U postgres -d "$db" --exit-on-error < "$file"
	echo "백업: $(count "$db")"
	echo "지금: $(count mytrack)"
	exit
fi

echo "지금 데이터($(count mytrack))를 지우고 $file 의 내용으로 바꿉니다."
read -rp "계속하려면 restore 를 입력하세요: " answer
[[ $answer == restore ]] || exit 1

./backup.sh # 잘못 골랐을 때 돌아올 수 있게
trap '"${compose[@]}" start core-api' EXIT
"${compose[@]}" stop core-api
pg pg_restore -U postgres -d mytrack --clean --if-exists --single-transaction < "$file"
echo "되살렸습니다: $(count mytrack)"
