#!/usr/bin/env bash

set -Eeuo pipefail

readonly image="${AIRPLAN_CONTAINER_IMAGE:-airplan:container-test}"
readonly minio_image="cgr.dev/chainguard/minio:latest@sha256:a1d2b3516a41296510f7fb49184c18b88287fa8f35cf3ce5c047289053b94964"
readonly mc_image="cgr.dev/chainguard/minio-client:latest@sha256:778b2dac231584d5d5749ab663f9f61979d60dd5c00abf682af888db6a9f46e4"
readonly suite="airplan-container-${RANDOM}-$$"
readonly network="${suite}-network"
readonly state="${suite}-state"
readonly minio="${suite}-minio"
readonly server="${suite}-server"
readonly root_user="airplan-test"
readonly root_password="airplan-container-test-password"
readonly bucket="airplan-container-test"
readonly mc_host_local="http://$root_user:$root_password@$minio:9000"
readonly token="01234567890123456789012345678901"
temporary="$(mktemp -d)"
readonly temporary
phase="infrastructure-setup"

cleanup() {
  docker rm -f "$server" "$minio" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  docker volume rm "$state" >/dev/null 2>&1 || true
  rm -rf "$temporary"
}

# Invoked by the ERR trap below.
# shellcheck disable=SC2329
report_error() {
  local status="$?"
  local line="$1"
  printf 'container integration failed: phase=%s line=%s status=%s\n' \
    "$phase" "$line" "$status" >&2
  return "$status"
}

trap cleanup EXIT
trap 'report_error "$LINENO"' ERR

docker network create "$network" >/dev/null
docker volume create "$state" >/dev/null
docker run -d --name "$minio" --network "$network" \
  -e "MINIO_ROOT_USER=$root_user" \
  -e "MINIO_ROOT_PASSWORD=$root_password" \
  "$minio_image" server /data >/dev/null

phase="bucket-setup"
bucket_ready=false
for _ in {1..30}; do
  if docker run --rm --network "$network" \
    -e "MC_HOST_local=$mc_host_local" \
    "$mc_image" \
    mb --ignore-existing "local/$bucket" \
    >/dev/null 2>"$temporary/mc-error"; then
    bucket_ready=true
    break
  fi
  sleep 1
done
if [[ "$bucket_ready" != "true" ]]; then
  echo "MinIO bucket creation failed after 30 attempts" >&2
  cat "$temporary/mc-error" >&2
  docker logs "$minio" >&2
  exit 1
fi

phase="fixture-setup"
printf '%s\n' "$token" >"$temporary/token"
chmod 0600 "$temporary/token"
cat >"$temporary/config.toml" <<EOF
endpoint = "http://$minio:9000"
bucket = "$bucket"
region = "us-east-1"
access_key_id = "$root_user"
secret_access_key = "$root_password"
public_base_url = "https://container-test.invalid"
repo = "none"
EOF
chmod 0600 "$temporary/config.toml"
printf '# Container integration\n\nPersistent state.\n' \
  >"$temporary/document.md"

phase="fixture-ownership"
docker run --rm --user 0 \
  --mount "type=bind,source=$temporary,target=/setup" \
  --entrypoint /usr/bin/chown \
  "$mc_image" 65532:65532 /setup/token /setup/config.toml

start_environment_server() {
  docker run -d --name "$server" --network "$network" \
    -p 127.0.0.1::18081 \
    --mount "type=volume,source=$state,target=/var/lib/airplan" \
    --mount "type=bind,source=$temporary/token,target=/run/secrets/airplan-token,readonly" \
    -e AIRPLAN_SERVER_PORT=18081 \
    -e AIRPLAN_SERVER_TOKEN_FILE=/run/secrets/airplan-token \
    -e "AIRPLAN_ENDPOINT=http://$minio:9000" \
    -e "AIRPLAN_BUCKET=$bucket" \
    -e AIRPLAN_REGION=us-east-1 \
    -e "AIRPLAN_ACCESS_KEY_ID=$root_user" \
    -e "AIRPLAN_SECRET_ACCESS_KEY=$root_password" \
    -e AIRPLAN_PUBLIC_BASE_URL=https://container-test.invalid \
    -e AIRPLAN_REPO=none \
    "$image" >/dev/null
}

start_file_server() {
  docker run -d --name "$server" --network "$network" \
    -p 127.0.0.1::8080 \
    --mount "type=volume,source=$state,target=/var/lib/airplan" \
    --mount "type=bind,source=$temporary/token,target=/run/secrets/airplan-token,readonly" \
    --mount "type=bind,source=$temporary/config.toml,target=/etc/airplan/config.toml,readonly" \
    -e AIRPLAN_SERVER_TOKEN_FILE=/run/secrets/airplan-token \
    "$image" >/dev/null
}

start_local_server() {
  # The image sets no storage directory: a local deployment chooses one.
  # It points at the state volume, which starts without that directory, so
  # the runtime user has to create it itself.
  docker run -d --name "$server" --network "$network" \
    -p 127.0.0.1::18082 \
    --mount "type=volume,source=$state,target=/var/lib/airplan" \
    --mount "type=bind,source=$temporary/token,target=/run/secrets/airplan-token,readonly" \
    -e AIRPLAN_BACKEND=local \
    -e AIRPLAN_STORAGE_DIR=/var/lib/airplan/storage \
    -e AIRPLAN_PUBLIC_BASE_URL=https://container-test.invalid \
    -e AIRPLAN_REPO=none \
    -e AIRPLAN_SERVER_PORT=18082 \
    -e AIRPLAN_SERVER_TOKEN_FILE=/run/secrets/airplan-token \
    "$image" >/dev/null
}

wait_for_server() {
  local container_port="$1"
  local host_port
  host_port="$(docker port "$server" "$container_port/tcp" |
    sed -n 's/.*://p')"
  for _ in {1..30}; do
    if curl --fail --silent \
      "http://127.0.0.1:$host_port/healthz" >/dev/null; then
      printf '%s' "$host_port"
      return
    fi
    if ! docker inspect --format '{{.State.Running}}' "$server" |
      grep -qx true; then
      docker logs "$server" >&2
      return 1
    fi
    sleep 1
  done
  docker logs "$server" >&2
  return 1
}

stop_server_gracefully() {
  local exit_code
  docker stop --time 15 "$server" >/dev/null
  exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$server")"
  if [[ "$exit_code" != "0" ]]; then
    echo "server exited with $exit_code after SIGTERM" >&2
    docker logs "$server" >&2
    return 1
  fi
  docker rm "$server" >/dev/null
}

phase="environment-server-start"
start_environment_server

phase="environment-server-readiness"
port="$(wait_for_server 18081)"

phase="environment-server-capabilities"
curl --fail --silent --show-error \
  --output "$temporary/capabilities.json" \
  -H "Authorization: Bearer $token" \
  "http://127.0.0.1:$port/api/v1/capabilities"
jq -e '.api_version == "v1"' "$temporary/capabilities.json" >/dev/null

phase="environment-server-upload"
curl --fail --silent --show-error \
  --output "$temporary/upload.json" \
  -H "Authorization: Bearer $token" \
  -F 'metadata={"name":"document.md","format":"md"};type=application/json' \
  -F "document=@$temporary/document.md;type=text/markdown" \
  "http://127.0.0.1:$port/api/v1/uploads/documents"
jq -e '.kind == "document"' "$temporary/upload.json" >/dev/null

phase="environment-server-shutdown"
stop_server_gracefully

phase="file-server-start"
start_file_server

phase="file-server-readiness"
port="$(wait_for_server 8080)"

phase="file-server-list"
curl --fail --silent --show-error \
  --output "$temporary/uploads.json" \
  -H "Authorization: Bearer $token" \
  "http://127.0.0.1:$port/api/v1/uploads"
jq -e '
  (.warnings | length == 0) and
  (.records | length == 1) and
  (.records[0].type == "upload") and
  (.records[0].kind == "document") and
  (.records[0].key | type == "string" and length > 0)
' "$temporary/uploads.json" >/dev/null

phase="file-server-shutdown"
stop_server_gracefully

phase="local-server-start"
start_local_server

phase="local-server-readiness"
port="$(wait_for_server 18082)"

phase="local-server-upload"
curl --fail --silent --show-error \
  --output "$temporary/local-upload.json" \
  -H "Authorization: Bearer $token" \
  -F 'metadata={"name":"document.md","format":"md"};type=application/json' \
  -F "document=@$temporary/document.md;type=text/markdown" \
  "http://127.0.0.1:$port/api/v1/uploads/documents"
key="$(jq -r '.key' "$temporary/local-upload.json")"
if [[ -z "$key" || "$key" == "null" ]]; then
  echo "local upload returned no object key" >&2
  exit 1
fi

# The manifest volume already holds the s3 upload recorded earlier. The
# local upload is recorded against the storage directory, and the server's
# listing is scoped to its own storage location, so it must show exactly the
# local upload and not the other backend's record.
phase="local-server-list"
curl --fail --silent --show-error \
  --output "$temporary/local-uploads.json" \
  -H "Authorization: Bearer $token" \
  "http://127.0.0.1:$port/api/v1/uploads"
jq -e --arg key "$key" '
  (.records | length == 1)
  and (.records[0].kind == "document")
  and (.records[0].key == $key)
' "$temporary/local-uploads.json" >/dev/null

phase="local-object-fetch"
curl --fail --silent --show-error \
  --dump-header "$temporary/local-object-headers" \
  --output "$temporary/local-object-body" \
  "http://127.0.0.1:$port/$key"
if ! grep -qi '^content-type:[[:space:]]*text/html' \
  "$temporary/local-object-headers"; then
  echo "served object lacks the stored content type" >&2
  cat "$temporary/local-object-headers" >&2
  exit 1
fi
if ! grep -qi '^cache-control:[[:space:]]*no-store' \
  "$temporary/local-object-headers"; then
  echo "served object lacks Cache-Control: no-store" >&2
  cat "$temporary/local-object-headers" >&2
  exit 1
fi

phase="local-server-delete"
curl --fail --silent --show-error \
  --output /dev/null \
  -H "Authorization: Bearer $token" \
  -H 'Content-Type: application/json' \
  --data "$(jq -nc --arg key "$key" '{url_or_key: $key}')" \
  "http://127.0.0.1:$port/api/v1/uploads/delete"
status="$(curl --silent --output /dev/null --write-out '%{http_code}' \
  "http://127.0.0.1:$port/$key")"
if [[ "$status" != "404" ]]; then
  echo "deleted object still answers with $status, want 404" >&2
  exit 1
fi

phase="local-server-shutdown"
stop_server_gracefully

phase="non-loopback-check"
if docker run --rm \
  -e AIRPLAN_SERVER_HOST=0.0.0.0 \
  -e AIRPLAN_SERVER_ALLOW_NON_LOOPBACK=false \
  "$image" >/dev/null 2>"$temporary/non-loopback-error"; then
  echo "server accepted non-loopback binding without acknowledgement" >&2
  exit 1
fi
if ! grep -q 'non-loopback' "$temporary/non-loopback-error"; then
  echo "server rejection did not explain the non-loopback requirement" >&2
  exit 1
fi
