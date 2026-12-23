# MyTrack 배포

> 작성일 2026-12-23. 서버 한 대에 Docker Compose 로 올립니다. 구성과 이유는 [ARCHITECTURE.md](ARCHITECTURE.md) 9절.
> **[가정]** 새 VPS 한 대(2 vCPU, 4GB, Ubuntu LTS)와 개인 도메인 하나. 서버와 도메인은 아직 정하지 않았고, 아래 순서는 개발 컴퓨터에서 HTTPS·백업·복구까지 연습해 본 것입니다.

## 1. 어떻게 배포되나

```
main 에 푸시 → 앱의 CI 통과 → 이미지 빌드 → GHCR → (DEPLOY_HOST 가 있으면) SSH 로 서버에서 pull, up -d
```

- `.github/workflows/web.yml`, `core-api.yml` 이 테스트를 통과하면 `deploy.yml` 을 부릅니다. `infra/` 의 배포 파일만 바뀌면 `deploy.yml` 이 혼자 돕니다.
- 서버에는 소스가 없습니다. `/opt/mytrack` 에 `compose.prod.yaml`, `Caddyfile`, `db/init.sql`, 스크립트가 복사되고, 비밀값은 서버의 `.env` 에만 있습니다.

## 2. 서버 준비 (한 번)

1. 도메인의 A(와 AAAA) 레코드를 서버 IP 로 둡니다. Caddy 가 인증서를 받으려면 먼저 되어 있어야 합니다.
2. 방화벽은 SSH, 80/tcp, 443/tcp, 443/udp 만 엽니다. Docker 가 여는 포트는 `ufw` 를 거치지 않으므로 VPS 업체의 방화벽을 쓰는 편이 확실합니다. 구성에서 포트를 여는 것은 Caddy 뿐입니다.
3. [Docker Engine](https://docs.docker.com/engine/install/)(Compose 포함)을 설치하고 배포 전용 사용자를 만듭니다. `docker` 그룹은 root 와 같은 권한이므로 비밀번호 로그인은 막고 키만 씁니다.

   ```bash
   sudo adduser --disabled-password --gecos "" deploy
   sudo usermod -aG docker deploy
   sudo install -d -o deploy -g deploy -m 750 /opt/mytrack
   ```

4. 내 컴퓨터에서 배포용 키를 만들고 공개키를 서버의 `~deploy/.ssh/authorized_keys` 에 넣습니다.

   ```bash
   ssh-keygen -t ed25519 -f mytrack-deploy -N "" -C mytrack-deploy
   ```

5. 저장소의 `infra/` 파일을 서버로 옮기고 비밀값을 만듭니다. 첫 로그인 비밀번호가 화면에 한 번 나옵니다.

   ```bash
   tar -C infra -c compose.prod.yaml Caddyfile db backup.sh restore.sh new-env.sh | ssh deploy@서버 'tar -C /opt/mytrack -x'
   ssh deploy@서버 '/opt/mytrack/new-env.sh 내도메인 내이메일'
   ```

   `.env` 는 백업에 들어가지 않으니 비밀번호 관리자에 따로 보관합니다. DB 비밀번호는 DB 를 처음 만들 때 정해지므로 나중에 `.env` 만 고치면 접속하지 못합니다.

## 3. 자동 배포 켜기 (한 번)

GitHub 저장소의 Settings → Secrets and variables → Actions 에 넣습니다.

| 종류 | 이름 | 값 |
| --- | --- | --- |
| Secret | `DEPLOY_SSH_KEY` | `mytrack-deploy` 파일의 내용 |
| Secret | `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan 서버` 의 출력. 서버 콘솔에서 본 지문과 같은지 확인 |
| Variable | `DEPLOY_USER` | `deploy` |
| Variable | `DEPLOY_HOST` | 서버 주소. **이 값을 넣는 순간부터 배포가 켜짐** |

그다음 Actions → deploy → Run workflow 로 첫 배포를 합니다. 이미지가 GHCR 에 먼저 올라가 있어야 합니다(`main` 에서 web 과 core-api 가 한 번씩 돈 뒤).

확인: `https://내도메인` 에서 로그인 → 비밀번호를 비밀번호 관리자에 저장.

## 4. 백업과 복구

매일 새벽 4시(서버 시간대 기준)에 백업합니다. `deploy` 사용자의 `crontab -e`:

```cron
0 4 * * * /opt/mytrack/backup.sh >> /opt/mytrack/backups/backup.log 2>&1
```

처음 한 번은 `mkdir -p /opt/mytrack/backups` 를 먼저 합니다. **[가정]** 서버가 통째로 사라져도 되살릴 수 있게 다른 저장소로 복사해야 합니다. [rclone](https://rclone.org/) 으로 저장소를 등록하고 `.env` 의 `BACKUP_REMOTE` 에 적으면 켜집니다. 비워 두면 서버에만 남습니다.

| 할 일 | 명령 (`/opt/mytrack` 에서) |
| --- | --- |
| 지금 백업 | `./backup.sh` |
| 복구 연습 | `./restore.sh --check backups/파일` — 임시 DB 에 풀어 개수를 견줌. 운영 DB 는 그대로 |
| 진짜 복구 | `./restore.sh backups/파일` — 지금 상태를 먼저 백업하고, 확인을 받고 바꿈 |

새 서버로 옮길 때는 2절을 하고 예전 `.env` 를 그대로 가져온 뒤, 배포하고 복구합니다.

## 5. 문제가 생기면

```bash
cd /opt/mytrack
docker compose -f compose.prod.yaml ps
docker compose -f compose.prod.yaml logs --tail 100 core-api
```

- **앞 버전으로**: `.env` 에 `WEB_TAG=sha-<커밋 해시>` 나 `CORE_API_TAG=...` 를 적고 `docker compose -f compose.prod.yaml up -d`. 고친 뒤에는 지웁니다. DB 마이그레이션은 되돌아가지 않으므로 core-api 를 되돌릴 때는 그사이 마이그레이션이 있었는지 먼저 봅니다.
- **인증서가 안 나옴**: 도메인이 이 서버를 가리키는지, 80 번이 열렸는지 보고 `logs caddy` 를 확인합니다.
- **로그인이 5번 막힘**: 1분 기다리면 풀립니다.

## 6. 시험판 데이터 옮기기

첫 로그인 뒤 `POST /api/v1/import` 로 넣습니다. 시험판 형식은 아직 실제 파일로 확인하지 못했습니다([API.md](API.md) "데이터 이동"의 **[가정]**). 파일이 준비되면 로컬에서 먼저 넣어 봅니다.
