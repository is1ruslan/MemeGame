#!/usr/bin/env bash
#
# Runs on YOUR machine (inside WSL, where `ssh padfather` resolves).
# Pushes the current branch to GitHub, then tells the server to pull and rebuild.
#
#   bash deploy/push.sh              # push current branch + deploy
#   bash deploy/push.sh --no-push    # deploy what is already on GitHub
#
# Everything server-side happens in deploy/deploy.sh; this is just the trigger.
set -euo pipefail

HOST="${HOST:-padfather}"
APP_DIR="${APP_DIR:-\$HOME/memezis}"
BRANCH="${BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"
DO_PUSH=1
[ "${1:-}" = "--no-push" ] && DO_PUSH=0

log() { printf '\n\033[1;36m>> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mXX %s\033[0m\n' "$*" >&2; exit 1; }

command -v ssh >/dev/null || die "no ssh in PATH - run this inside WSL, not Windows"
ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" true \
  || die "cannot reach '$HOST' over ssh"

if [ "$DO_PUSH" -eq 1 ]; then
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git status --short
    die "working tree is dirty - commit or stash first"
  fi
  log "pushing $BRANCH to origin"
  git push origin "$BRANCH"
fi

log "deploying $BRANCH on $HOST"
ssh "$HOST" "APP_DIR=$APP_DIR BRANCH=$BRANCH bash $APP_DIR/deploy/deploy.sh"
