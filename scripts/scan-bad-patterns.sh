#!/usr/bin/env bash
# scan-bad-patterns.sh - fail CI on a small set of always-bad patterns.
# Each pattern is paired with a rationale; if you intentionally want one
# of these, add an inline `// eslint-disable-next-line` style comment
# OR refactor (the right answer 99% of the time).
#
# Patterns deliberately scoped to what cheap grep can decide definitively;
# fuzzier patterns belong in the ESLint plugin.

set -u

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

fail=0

# grep reports "no match" as exit 1 and a real problem as 2 or more, so
# a scan that swallows both reports clean when the tree it was pointed
# at has been renamed out from under it.
for required in src docs .github; do
  if [ ! -d "$required" ]; then
    echo "scan-bad-patterns: expected directory '$required' is missing; refusing to report clean."
    exit 1
  fi
done

# scan LABEL PATTERN [EXCLUDE_PATH_REGEX]
# Greps src/ and the HTML entry pages. Exclusions match the whole path
# from the repo root, so a file elsewhere that happens to share a
# basename with an allowed file is still scanned. Comment lines are
# ignored.
scan() {
  local label="$1"
  local pattern="$2"
  local exclude="${3:-}"
  local hits status
  local targets=(src/)
  shopt -s nullglob
  targets+=(./*.html)
  shopt -u nullglob
  hits=$(grep -rEn "$pattern" "${targets[@]}") || status=$?
  status=${status:-0}
  if [ "$status" -ge 2 ]; then
    echo "❌ $label: grep failed (exit $status); scan is not trustworthy"
    echo
    fail=1
    return
  fi
  hits=$(printf '%s\n' "$hits" | sed 's|^\./||' | grep -vE '^[^:]+:[0-9]+:\s*(//|\*|/\*)' || true)
  if [ -n "$exclude" ]; then
    hits=$(printf '%s\n' "$hits" | grep -vE "^($exclude):" || true)
  fi
  if [ -n "$hits" ]; then
    echo "❌ $label"
    echo "$hits" | sed 's/^/   /'
    echo
    fail=1
  fi
}

TESTS='src/(.*/)?__tests__/.*|src/.*\.test\.jsx?'

# JSON.parse(JSON.stringify(...)) - slow deep clone, almost never needed.
# structuredClone or a focused helper is the right answer.
scan "Deep-clone via JSON round-trip" 'JSON\.parse\(\s*JSON\.stringify\s*\(' "$TESTS"

# Any console use outside the logger modules - use utils/logger.js, which
# is the only place allowed to touch the console.
scan "Raw console use in src/ (use utils/logger.js)" \
  '\bconsole\s*(\.|\[)|=\s*console\b' \
  "$TESTS|src/utils/logger\.js|src/utils/remoteLogger\.js|[^/]+\.html"

# Reading `window.ui` outside the entry points that assign it. That global
# is set only under `import.meta.env.DEV`, and every call site was
# optional-chained, so three context-menu actions and the double-click
# token preview did nothing at all in a production build and said
# nothing about it. Components take `ui` as a prop; map modules read
# `mr._ui`, which MapCanvas assigns when it creates the renderer.
scan "Reading the dev-only window.ui global" \
  "window\.ui\b|window\s*\[\s*['\"]ui['\"]|globalThis\.ui\b|\{[^}]*\bui\b[^}]*\}\s*=\s*(window|globalThis)\b" \
  "$TESTS|src/app\.js|src/app-client\.js|src/globals\.d\.ts"

# eval / Function constructor - use the AST evaluator at
# src/engine/evaluate.js instead. ESLint's no-eval and no-new-func catch
# the indirect forms; this catches the spellings that reach the HTML
# entry pages too.
scan "eval or the Function constructor" '\beval\s*\(|\bFunction\s*\(' "$TESTS"

# HTML sinks in the entry pages, which no lint rule reads.
scan "HTML sink in an HTML entry page" \
  '\.(innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(' \
  'src/.*'

# input[type=url] on a field that holds image_url. Browsers refuse to
# submit forms whose <input type="url"> value isn't a fully-qualified
# URL - so our /matrixvtt/icons/<…>.svg paths from the built-in icon
# library trigger "please update the URL" on save. Use type="text"
# (or omit the type attribute) on any image_url input so URLs, mxc://
# URIs, and library paths are all accepted.
scan 'input[type="url"] on an image_url field (rejects library paths)' \
  '(id|name)[="]*"[a-zA-Z_-]*image[-_]?url"[^>]*type="url"|type="url"[^>]*(id|name)[="]*"[a-zA-Z_-]*image[-_]?url"'
scan 'JSX `type: "url"` on an image_url input (rejects library paths)' \
  "type:\\s*['\"]url['\"].*image[-_]?url|image[-_]?url.*type:\\s*['\"]url['\"]"

# Account-global Matrix mutations. The app must never change anything
# visible outside the rooms it runs in: display name and avatar are
# room-scoped m.room.member writes (MatrixClient.setRoomDisplayName /
# room-adapter.setRoomDisplayName), and profile / account data /
# presence / pushers are off-limits entirely. The manager-level
# setDisplayName methods are room-scoped wrappers and stay allowed.
scan "Account-global Matrix API (use room-scoped member events)" \
  "sdk\.setDisplayName\s*\(|widgetApi\)?\.setDisplayName\s*\(|(\.|\[\s*['\"])(setAvatarUrl|setProfileInfo|setAccountData|setPresence|setPusher|setPassword|addThreePid|setIgnoredUsers)(['\"]\s*\])?\s*\(" \
  "$TESTS"

# Em dash - house writing rule bans it everywhere the repo authors text.
# Vendored content keeps its own punctuation: third-party skills under
# .github/skills, licence texts, generated docs (examples/, VitePress
# cache) and any node_modules.
emdashdirs=()
for dir in src scripts tests docs eslint-rules .github/workflows; do
  [ -d "$dir" ] && emdashdirs+=("$dir/")
done
emdash=$(
  grep -rn "$(printf '\xe2\x80\x94')" "${emdashdirs[@]}" ./*.md ./*.js ./*.mjs ./*.json \
    --exclude-dir=node_modules --exclude-dir=examples --exclude-dir=.vitepress \
    --exclude-dir=licences 2>/dev/null
  true
)
if [ -n "$emdash" ]; then
  echo "❌ Em dash (house rule: never use em dashes)"
  echo "$emdash" | sed 's/^/   /'
  echo
  fail=1
fi

# Room announcements are permanent posts every Matrix client shows.
# They state what happened; they do not cheer.
shouty=$(
  grep -rnE "announce[A-Za-z]*\([^)]*![\`']" src/ --include=*.js --include=*.jsx \
    --exclude-dir=__tests__ 2>/dev/null
  true
)
if [ -n "$shouty" ]; then
  echo "❌ Exclamation mark in a room announcement"
  echo "$shouty" | sed 's/^/   /'
  echo
  fail=1
fi

# Commit hashes in the docs that ship. The public repository is an
# orphan branch whose history is one hand-written commit per release,
# so no hash from this tree resolves there. The docs that stay behind
# may cite whatever they like.
# The root *.md glob is expanded here rather than handed to grep, so an
# unmatched glob cannot masquerade as the grep failure below.
shopt -s nullglob
rootmd=(./*.md)
shopt -u nullglob
commitref=$(grep -rnE '`[0-9a-f]{7,40}`|[Cc]ommit +[0-9a-f]{7,40}' \
  docs/ "${rootmd[@]}" --include='*.md' \
  --exclude-dir=examples --exclude-dir=.vitepress) || commitstatus=$?
commitstatus=${commitstatus:-0}
if [ "$commitstatus" -ge 2 ]; then
  echo "❌ Commit hash scan: grep failed (exit $commitstatus); scan is not trustworthy"
  echo
  fail=1
elif [ -n "$commitref" ]; then
  echo "❌ Commit hash in a doc that ships (the published repo has no such commit)"
  echo "$commitref" | sed 's/^/   /'
  echo
  fail=1
fi

# Unawaited canEditRoomState(). The function is async; an unawaited
# call in a guard is a truthy Promise and passes for everyone.
# Definition files and tests are excluded; any other call site must
# carry an await on the same line.
unawaited=$(grep -rnE 'canEditRoomState(\?\.)?\(' src/ --include='*.js' --include='*.jsx' 2>/dev/null \
  | grep -vE '__tests__|ClientManager\.js|WidgetManager\.js|room-adapter\.js' \
  | grep -vE ':[0-9]+:\s*(//|\*|/\*)' \
  | sed -E 's#/\*[^*]*\*/##g; s#//.*$##' \
  | grep -vE 'await[[:space:]]+[^;]*canEditRoomState' || true)
if [ -n "$unawaited" ]; then
  echo "❌ canEditRoomState() without await (async guard always passes)"
  echo "$unawaited" | sed 's/^/   /'
  echo
  fail=1
fi

if [ "$fail" -eq 0 ]; then
  echo "✓ scan-bad-patterns: clean"
  exit 0
fi
echo "scan-bad-patterns: violations above - fix or refactor."
exit 1
