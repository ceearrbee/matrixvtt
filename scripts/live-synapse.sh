#!/usr/bin/env bash
# Throwaway local Synapse for the live specs in tests/live/.
#
# Usage: scripts/live-synapse.sh start|stop
#   start  generates a fresh config in .live-synapse/ (gitignored), runs Synapse
#          in podman on 127.0.0.1:18008 (server_name localhost) and registers
#          the users gm, player1 and player2. Their passwords are
#          live-<name>-pw, for example live-gm-pw.
#   stop   removes the container. Run it after every start, pass or fail.
# Then: npm run build && npm run test:live
#
# Environment:
#   LIVE_SYNAPSE_PORT   host port, default 18008
#   SYNAPSE_IMAGE       image to run, default the pinned v1.164.2 digest
#   PODMAN              podman command; without podman on PATH the script asks
#                       the host through host-spawn (toolbox)
#   LIVE_SYNAPSE_RC_DEFAULTS  set to keep Synapse's default rc_message limit,
#                       for tests/live/rate-limit.spec.js (run it with the same variable)
#
# Settings that matter to the app: password registration needs
# registration_shared_secret, the rc_* limits are relaxed so specs do not hit
# 429, and refreshable_access_token_lifetime is 60s so a session that asks for
# a refresh token expires after a minute. Synapse sends CORS headers itself.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$ROOT/.live-synapse
IMAGE=${SYNAPSE_IMAGE:-docker.io/matrixdotorg/synapse:v1.164.2@sha256:f0df87cff259872637b4b5e5174b9977e5e3046dd421505407803b5e45c5f842}
NAME=matrixvtt-live-synapse
PORT=${LIVE_SYNAPSE_PORT:-18008}
USERS=(gm player1 player2)

if [[ -n "${PODMAN:-}" ]]; then read -ra PODMAN <<<"$PODMAN"
elif command -v podman >/dev/null; then PODMAN=(podman); else PODMAN=(host-spawn podman); fi
# A /run/host prefix is the toolbox view of the host filesystem; podman needs the host path.
HOSTWORK="${WORK#/run/host}"

remove_container() {
  "${PODMAN[@]}" rm -f "$NAME" >/dev/null 2>&1 || true
}

write_config() {
  rm -rf "$WORK"
  mkdir -p "$WORK/synapse"
  "${PODMAN[@]}" run --rm -v "$HOSTWORK/synapse:/data:Z" -e SYNAPSE_SERVER_NAME=localhost \
    -e SYNAPSE_REPORT_STATS=no -e UID=0 -e GID=0 "$IMAGE" generate >/dev/null
  grep -q '^registration_shared_secret:' "$WORK/synapse/homeserver.yaml" \
    || echo 'registration_shared_secret: live-test-shared-secret' >> "$WORK/synapse/homeserver.yaml"
  cat >> "$WORK/synapse/homeserver.yaml" <<'YAML'
# Test only: fast password hashing, relaxed limits, short refreshable tokens.
bcrypt_rounds: 4
refreshable_access_token_lifetime: 60s
rc_login: {address: {per_second: 10000, burst_count: 10000}, account: {per_second: 10000, burst_count: 10000}, failed_attempts: {per_second: 10000, burst_count: 10000}}
rc_registration: {per_second: 10000, burst_count: 10000}
rc_room_creation: {per_second: 10000, burst_count: 10000}
rc_joins: {local: {per_second: 10000, burst_count: 10000}, remote: {per_second: 10000, burst_count: 10000}}
rc_joins_per_room: {per_second: 10000, burst_count: 10000}
rc_invites: {per_room: {per_second: 10000, burst_count: 10000}, per_user: {per_second: 10000, burst_count: 10000}, per_issuer: {per_second: 10000, burst_count: 10000}}
rc_admin_redaction: {per_second: 10000, burst_count: 10000}
YAML
  [[ -n "${LIVE_SYNAPSE_RC_DEFAULTS:-}" ]] \
    || echo 'rc_message: {per_second: 10000, burst_count: 10000}' >> "$WORK/synapse/homeserver.yaml"
}

wait_ready() {
  for _ in $(seq 1 60); do
    if curl -fs "http://127.0.0.1:$PORT/_matrix/client/versions" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo "Synapse did not answer on port $PORT within 60 s" >&2
  "${PODMAN[@]}" logs --tail 40 "$NAME" >&2 || true
  return 1
}

start() {
  remove_container
  write_config
  "${PODMAN[@]}" run -d --name "$NAME" --memory 1g -p "127.0.0.1:$PORT:8008" \
    -v "$HOSTWORK/synapse:/data:Z" -e UID=0 -e GID=0 "$IMAGE" >/dev/null
  wait_ready || { remove_container; exit 1; }
  for user in "${USERS[@]}"; do
    "${PODMAN[@]}" exec "$NAME" register_new_matrix_user -u "$user" -p "live-$user-pw" \
      --no-admin -c /data/homeserver.yaml http://localhost:8008 >/dev/null
  done
  echo "Synapse up at http://localhost:$PORT, users: ${USERS[*]} (password live-<name>-pw)"
}

case "${1:-}" in
  start) start ;;
  stop) remove_container; echo "Synapse stopped" ;;
  *) echo "usage: $0 start|stop" >&2; exit 2 ;;
esac
