#!/usr/bin/env bash
# 비밀값을 새로 만들어 .env 를 씁니다. 이미 있으면 덮어쓰지 않습니다.
# 사용법: ./new-env.sh track.example.com me@example.com
set -euo pipefail
cd "$(dirname "$0")"

domain=${1:?도메인을 적어 주세요}
email=${2:?로그인할 이메일을 적어 주세요}
if [[ -e .env ]]; then
	echo ".env 가 이미 있습니다. DB 비밀번호는 처음 만들 때 정해지므로 덮어쓰지 않습니다." >&2
	exit 1
fi

secret() { openssl rand -hex 24; }
admin_password=$(openssl rand -hex 12)
jwt_key=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null | grep -v -- ----- | tr -d '\n')

umask 077
cat > .env <<ENV
DOMAIN=$domain
IMAGE_PREFIX=${IMAGE_PREFIX:-ghcr.io/dodebuge/wontrack}
POSTGRES_PASSWORD=$(secret)
CORE_DB_PASSWORD=$(secret)
NOTIFIER_DB_PASSWORD=$(secret)
STATS_DB_PASSWORD=$(secret)
MYTRACK_JWT_PRIVATE_KEY=$jwt_key
MYTRACK_ADMIN_EMAIL=$email
MYTRACK_ADMIN_PASSWORD=$admin_password
BACKUP_REMOTE=
ENV
echo ".env 를 만들었습니다. 첫 로그인 비밀번호: $admin_password"
