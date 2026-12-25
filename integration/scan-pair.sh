set -euo pipefail
node src/image-release.js "$EDITOR_ID" --pair > tags
mapfile -t tags < tags
test "${#tags[@]}" = 2
for i in 0 1; do
  target="${tags[i]}"
  mkdir result
  flags=()
  auto=true
  if (( i )); then
    flags+=(--skip-db-update)
    auto=false
  fi
echo "$target" | tee result/tag
docker pull --platform linux/amd64 "$target"
digest=$(docker image inspect --format '{{index .RepoDigests 0}}' "$target")
echo "$digest" | tee result/digest
docker image inspect "$target" > result/image-inspect.json
uname -a > result/runner.txt
docker version > result/docker-version.txt
for scanner in aquasec/trivy:0.77.0 anchore/syft:v1.58.0 anchore/grype:v0.124.0; do
  docker pull "$scanner" >/dev/null
  docker image inspect "$scanner" --format '{{.Id}} {{json .RepoDigests}}' >> result/scanner-images.txt
done
for attempt in 1 2 3; do
  if docker run --rm -v trivy-cache:/root/.cache/trivy -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD/result:/out" aquasec/trivy:0.77.0 image "${flags[@]}" --offline-scan --skip-java-db-update --image-src docker --scanners vuln --timeout 15m --format json --output /out/report.json "$target"; then
    date -u +%FT%TZ > result/done
    break
  fi
  sleep 10
done
test -s result/done
cid=$(docker create "$target")
docker export "$cid" | tar -tf - | grep -E '^(etc/os-release|usr/lib/os-release|var/lib/dpkg/status|lib/apk/db/installed|var/lib/rpm/Packages|usr/share/sbom/.*)$' > result/metadata || true
docker export "$cid" | python3 src/embedded.py
docker rm "$cid"
cat result/metadata | head -30
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock anchore/syft:v1.58.0 "docker:$target" -o syft-json > result/syft.json
for attempt in 1 2 3; do
  if docker run --rm -e GRYPE_DB_AUTO_UPDATE="$auto" -v "$PWD/result:/data:ro" -v grype-db:/db -e GRYPE_DB_CACHE_DIR=/db anchore/grype:v0.124.0 sbom:/data/syft.json -o json > result/grype.json; then
    date -u +%FT%TZ > result/grype-done
    break
  fi
  sleep 10
done
test -s result/grype-done
for bom in result/bom-*.json; do
  test -f "$bom" || continue
  if timeout 180 docker run --rm --network none -e GRYPE_DB_AUTO_UPDATE=false -e GRYPE_CHECK_FOR_APP_UPDATE=false -v "$PWD/result:/data:ro" -v grype-db:/db -e GRYPE_DB_CACHE_DIR=/db anchore/grype:v0.124.0 "sbom:/data/${bom##*/}" -o json > "$bom.tmp"; then
    mv "$bom.tmp" "$bom.scan"
  fi
done
if (( ! i )); then mv result current; fi
done
mv result current/previous
mv current result
