#!/usr/bin/env bash
#
# Runs ON the server. Pulls the latest commit from GitHub, rebuilds the
# containers and brings them up, then smoke-tests the result.
#
#   bash ~/memezis/deploy/deploy.sh            # deploy origin/main
#   BRANCH=some-branch bash .../deploy.sh      # deploy another branch
#
# Safe to re-run. It never touches the nginx config, the TLS certificate or
# any other app on this shared host.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/memezis}"
BRANCH="${BRANCH:-main}"
COMPOSE_FILE="docker-compose.prod.yml"
ENV_FILE="deploy/.env"

log()  { printf '\n\033[1;36m>> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mXX %s\033[0m\n' "$*" >&2; exit 1; }

[ -d "$APP_DIR/.git" ] || die "$APP_DIR is not a git checkout - run deploy/bootstrap.sh first"
cd "$APP_DIR"

[ -f "$ENV_FILE" ] || die "missing $ENV_FILE - copy deploy/.env.example to it first"
# shellcheck disable=SC1090
set -a; . "./$ENV_FILE"; set +a

COMPOSE="docker compose --env-file $ENV_FILE -f $COMPOSE_FILE"

# This box builds several apps; two concurrent builds thrash its 11 GB of RAM.
while pgrep -f "docker compose .* build" >/dev/null 2>&1; do
  warn "another docker build is running, waiting 5s..."
  sleep 5
done

PREV_SHA="$(git rev-parse HEAD)"
log "current commit: $(git log -1 --oneline)"

log "fetching origin/$BRANCH"
git fetch --prune origin "$BRANCH"

NEW_SHA="$(git rev-parse "origin/$BRANCH")"
if [ "$PREV_SHA" = "$NEW_SHA" ]; then
  log "already at origin/$BRANCH - rebuilding anyway to pick up any local edits"
else
  git log --oneline "$PREV_SHA..$NEW_SHA" | sed 's/^/    /'
fi

# A deploy checkout is disposable: discard local drift rather than fail on it.
if ! git diff --quiet || ! git diff --cached --quiet; then
  warn "local modifications found in the deploy checkout - discarding them"
  git status --short | sed 's/^/    /'
fi
git checkout -q "$BRANCH" 2>/dev/null || git checkout -q -B "$BRANCH" "origin/$BRANCH"
git reset --hard -q "origin/$BRANCH"
log "now at: $(git log -1 --oneline)"

log "building images"
$COMPOSE build

log "starting containers"
$COMPOSE up -d --remove-orphans

log "waiting for health"
deadline=$(( $(date +%s) + 120 ))
while :; do
  unhealthy="$($COMPOSE ps --format '{{.Name}} {{.Health}}' | awk '$2 != "healthy" && $2 != "" {print $1}')"
  [ -z "$unhealthy" ] && break
  if [ "$(date +%s)" -ge "$deadline" ]; then
    warn "still not healthy after 120s: $unhealthy"
    $COMPOSE ps
    break
  fi
  sleep 3
done

log "smoke test"
fail=0
code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:${CLIENT_PORT}/" || echo 000)"
printf '    client  http://127.0.0.1:%s/        -> %s\n' "$CLIENT_PORT" "$code"
[ "$code" = "200" ] || fail=1

health="$(curl -s --max-time 10 "http://127.0.0.1:${SERVER_PORT}/health" || echo '')"
printf '    server  http://127.0.0.1:%s/health  -> %s\n' "$SERVER_PORT" "${health:-<no response>}"
printf '%s' "$health" | grep -q '"ok":true' || fail=1

# The SPA is useless without its images, so check one that really exists.
sample="$(grep -oE "'/memes/[^']+'" client/src/memes.ts | head -1 | tr -d "'")"
if [ -n "$sample" ]; then
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:${CLIENT_PORT}${sample}" || echo 000)"
  printf '    asset   %-28s -> %s\n' "$sample" "$code"
  [ "$code" = "200" ] || fail=1
fi

$COMPOSE ps --format 'table {{.Name}}\t{{.Status}}'

if [ "$fail" -ne 0 ]; then
  echo
  die "smoke test FAILED. To roll back:
     cd $APP_DIR && git reset --hard $PREV_SHA && bash deploy/deploy.sh"
fi

log "RESULT: DONE  ($(git rev-parse --short HEAD))"
