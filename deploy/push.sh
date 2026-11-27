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

# Never let git block on an interactive credential prompt. WSL git has no
# credential helper of its own by default, so without this a push to GitHub
# hangs forever with no output instead of failing.
export GIT_TERMINAL_PROMPT=0
export GIT_ASKPASS=echo
export SSH_ASKPASS=echo

command -v ssh >/dev/null || die "no ssh in PATH - run this inside WSL, not Windows"
ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" true \
  || die "cannot reach '$HOST' over ssh"

if [ "$DO_PUSH" -eq 1 ]; then
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git status --short
    die "working tree is dirty - commit or stash first"
  fi
  log "pushing $BRANCH to origin"
  if ! git push origin "$BRANCH"; then
    die "git push failed.
     If this is WSL and the failure is about credentials, point WSL git at the
     Windows credential manager once:
       git config --global credential.helper \\
         '/mnt/c/Program Files/Git/mingw64/bin/git-credential-manager.exe'
     Or push from Windows and re-run this with --no-push."
  fi
fi

log "deploying $BRANCH on $HOST"
ssh "$HOST" "APP_DIR=$APP_DIR BRANCH=$BRANCH bash $APP_DIR/deploy/deploy.sh"
