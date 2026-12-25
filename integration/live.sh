#!/usr/bin/env bash
# Disposable GitHub-hosted runner only. No shared Nextcloud or production credentials.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]] || exit 2
export OC_EDITOR=$1 OC_TARGET=acceptance OC_URL=http://127.0.0.1:8080 OC_USER=canary
export OC_PASSWORD=$(openssl rand -hex 18)
secret=$(openssl rand -hex 32)
admin=$(openssl rand -hex 18)
for value in "$admin" "$secret" "$OC_PASSWORD"; do echo "::add-mask::$value"; done
case "$OC_EDITOR" in
  onlyoffice) image=onlyoffice/documentserver:latest ;;
  eurooffice) image=ghcr.io/euro-office/documentserver:latest ;;
  collabora) image=collabora/code:latest ;;
  *) exit 2 ;;
esac
cloudImage=nextcloud:33-apache
if [[ -n ${OC_SIDE:-} ]]; then
  image=$(node -p 'require("./integration/images.json")[process.env.OC_EDITOR][process.env.OC_SIDE]')
  cloudImage=nextcloud@sha256:ad7c9d301382ed1c2f4624ee55a087959ed6617f33fc193602fa940ed8494bdd
fi
mkdir -p reports
occ() { docker exec -u www-data cloud php occ "$@"; }
app() { occ config:app:set "$connector" "$1" --value="$2" >/dev/null; }
wait_http() {
  for i in {1..100}; do
    if curl -fs --max-time 3 "$1" | grep -q "$2"; then return; fi
    sleep 3
  done
  echo "Timeout waiting for $1"
  docker ps -a --format '{{.Names}} {{.Status}}'
  return 1
}
docker network create canary
docker run -d --name cloud --network canary -p 127.0.0.1:8080:80 \
  -e NEXTCLOUD_ADMIN_USER=admin -e NEXTCLOUD_ADMIN_PASSWORD="$admin" \
  -e SQLITE_DATABASE=cloud -e NEXTCLOUD_TRUSTED_DOMAINS="cloud 127.0.0.1:8080" "$cloudImage"
connector=$OC_EDITOR
if [[ $OC_EDITOR == collabora ]]; then
  connector=richdocuments
  docker run -d --name office --network canary -p 127.0.0.1:9980:9980 --cap-add MKNOD \
    -e aliasgroup1=http://cloud:80 -e 'extra_params=--o:welcome.enable=false --o:ssl.enable=false --o:ssl.termination=false --o:server_name=127.0.0.1:9980' "$image"
else
  docker run -d --name office --network canary -p 127.0.0.1:8081:80 \
    -e JWT_SECRET="$secret" -e ALLOW_PRIVATE_IP_ADDRESS=true "$image"
fi
wait_http "$OC_URL/status.php" '"installed":true'
occ config:system:set allow_local_remote_servers --type=boolean --value=true
occ config:system:set skeletondirectory --value=''
occ app:disable firstrunwizard
docker exec -u www-data -e OC_PASS="$OC_PASSWORD" cloud php occ user:add --password-from-env "$OC_USER"
occ app:install "$connector"
{
  occ status
  occ app:list | grep -F -- "- $connector:"
  docker image inspect "$cloudImage" "$image" --format '{{json .RepoDigests}}'
  node --version
  npx playwright --version
} | tee reports/versions.txt
export OC_RELEASE=$(docker inspect office --format '{{.Image}}' | cut -c8-19)
if [[ $OC_EDITOR == collabora ]]; then
  wait_http http://127.0.0.1:9980/hosting/discovery wopi-discovery
  occ richdocuments:activate-config --wopi-url=http://office:9980 --callback-url=http://cloud | tee -a reports/versions.txt
  app public_wopi_url http://127.0.0.1:9980
else
  wait_http http://127.0.0.1:8081/healthcheck true
  app DocumentServerUrl http://127.0.0.1:8081/
  app DocumentServerInternalUrl http://office/
  app StorageUrl http://cloud/
  app jwt_secret "$secret"
  occ "$connector:documentserver" --check | tee -a reports/versions.txt
fi
if [[ -n ${OC_SIDE:-} ]]; then
  export OC_IMAGE="$image" OC_CLOUD_IMAGE="$cloudImage"
  failed=0
  node integration/sample.js || failed=1
  node integration/assert-dav.js || failed=1
  exit "$failed"
fi
export READER_PASSWORD=$(openssl rand -hex 18)
echo "::add-mask::$READER_PASSWORD"
docker exec -u www-data -e OC_PASS="$READER_PASSWORD" cloud php occ user:add --password-from-env reader
failed=0
if [[ $1 == onlyoffice && ${OC_PROFILE:-} == 1 ]]; then
  pid=$(docker inspect -f '{{.State.Pid}}' office)
  export OC_PROFILE_DIR="/sys/fs/cgroup$(cut -d: -f3 /proc/$pid/cgroup)"
fi
for format in pptx xlsx docx; do
  echo "Testing $format"
  OC_SAVE_SECONDS=30 OC_FORMAT=$format node src/cli.js check || failed=1
done
unset OC_PROFILE_DIR
node integration/recovery.js || failed=1
node integration/assert-dav.js
exit "$failed"
