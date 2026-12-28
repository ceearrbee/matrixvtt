#!/usr/bin/env bash
# Plays a whole session in front of you, in the Table look and then in Classic: a GM and two players in three browser
# windows, and a fourth window that names the step, who acts and what failed.
#
# Usage: npm run playthrough
# The videos and the report go to playwright-report/playthrough/<time>/.
#
# Environment:
#   PLAYTHROUGH_LOOK      table or classic, to play one look only
#   PLAYTHROUGH_PAUSE     milliseconds between actions, default 250
#   PLAYTHROUGH_HEADLESS  set to play without windows
#   LIVE_SYNAPSE_PORT     host port of the local Synapse, default 18008
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=${LIVE_SYNAPSE_PORT:-18008}
if ! curl -fs -m 3 "http://127.0.0.1:$PORT/_matrix/client/versions" >/dev/null; then
  if [[ -d .live-synapse/synapse ]]; then
    echo "The local Synapse is stopped, and starting it again wipes its rooms, the showcase included." >&2
    echo "If they may go: scripts/live-synapse.sh start, then run this again." >&2
    exit 1
  fi
  bash scripts/live-synapse.sh start
fi

npm run build
PLAYTHROUGH=1 npx playwright test --config playwright.live.config.js playthrough
