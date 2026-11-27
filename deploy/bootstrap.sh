#!/usr/bin/env bash
#
# One-time server setup. Run ON the server, as the deploy user (needs sudo).
#
#   bash bootstrap.sh
#
# Steps, each skipped if already done, so the script is safe to re-run:
#   1. clone the repo into ~/memezis
#   2. create deploy/.env from the example
#   3. issue the TLS certificate (DNS-01 via the box's existing Cloudflare creds)
#   4. install + enable the nginx site, validate the config, reload
#   5. hand over to deploy/deploy.sh for the actual build
#
# PREREQUISITE: the DNS record must already exist and resolve, e.g.
#   memezis.21-lucky.fun  A  148.113.249.100  (proxied)
set -euo pipefail

REPO="${REPO:-https://github.com/is1ruslan/MemeGame.git}"
APP_DIR="${APP_DIR:-$HOME/memezis}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-memezis.21-lucky.fun}"
CF_INI="${CF_INI:-/etc/letsencrypt/cloudflare.ini}"
CERT_EMAIL="${CERT_EMAIL:-}"

log()  { printf '\n\033[1;36m>> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mXX %s\033[0m\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- 0. preflight
log "preflight"
command -v docker  >/dev/null || die "docker is not installed"
command -v certbot >/dev/null || die "certbot is not installed"
docker compose version >/dev/null || die "docker compose v2 plugin is missing"

if ! getent hosts "$DOMAIN" >/dev/null; then
  die "$DOMAIN does not resolve.
     Create the DNS record first (Cloudflare, proxied):
       $DOMAIN  A  $(curl -s --max-time 5 https://api.ipify.org || echo '<this server IP>')
     then re-run this script."
fi
echo "    $DOMAIN resolves to: $(getent hosts "$DOMAIN" | awk '{print $1}' | paste -sd, -)"

# ------------------------------------------------------------------- 1. clone
if [ -d "$APP_DIR/.git" ]; then
  log "repo already present at $APP_DIR"
else
  log "cloning $REPO -> $APP_DIR"
  git clone --branch "$BRANCH" "$REPO" "$APP_DIR"
fi
cd "$APP_DIR"

# --------------------------------------------------------------------- 2. env
if [ -f deploy/.env ]; then
  log "deploy/.env already present - leaving it alone"
else
  log "creating deploy/.env from the example"
  cp deploy/.env.example deploy/.env
fi
# shellcheck disable=SC1091
set -a; . ./deploy/.env; set +a
echo "    client port: $CLIENT_PORT   server port: $SERVER_PORT"

for p in "$CLIENT_PORT" "$SERVER_PORT"; do
  if ss -tln | grep -q ":$p "; then
    # Our own containers may legitimately hold the port on a re-run.
    owner="$(docker ps --filter "publish=$p" --format '{{.Names}}' | head -1)"
    case "$owner" in
      memezis-*) echo "    port $p held by $owner (ours) - fine" ;;
      "")        die "port $p is taken by something that is not a container - pick another in deploy/.env" ;;
      *)         die "port $p is taken by container '$owner' - pick another in deploy/.env" ;;
    esac
  fi
done

# -------------------------------------------------------------------- 3. cert
if sudo test -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem"; then
  log "certificate for $DOMAIN already exists"
else
  log "issuing certificate for $DOMAIN (DNS-01)"
  sudo test -f "$CF_INI" || die "no Cloudflare credentials at $CF_INI - certbot cannot do DNS-01"
  email_args=(--register-unsafely-without-email)
  [ -n "$CERT_EMAIL" ] && email_args=(-m "$CERT_EMAIL")
  sudo certbot certonly \
    --dns-cloudflare \
    --dns-cloudflare-credentials "$CF_INI" \
    --dns-cloudflare-propagation-seconds 30 \
    -d "$DOMAIN" \
    --agree-tos --non-interactive "${email_args[@]}"
fi

# ------------------------------------------------------------------- 4. nginx
SITE_SRC="$APP_DIR/deploy/nginx/$DOMAIN.conf"
SITE_DST="/etc/nginx/sites-available/$DOMAIN.conf"
[ -f "$SITE_SRC" ] || die "missing $SITE_SRC"

log "installing nginx site"
sudo install -o root -g root -m 0644 "$SITE_SRC" "$SITE_DST"
sudo ln -sfn "$SITE_DST" "/etc/nginx/sites-enabled/$DOMAIN.conf"

log "validating nginx config"
if ! sudo nginx -t; then
  warn "config invalid - removing our symlink so the other sites keep working"
  sudo rm -f "/etc/nginx/sites-enabled/$DOMAIN.conf"
  sudo nginx -t
  die "nginx config was rejected; nothing was reloaded"
fi

log "reloading nginx"
sudo systemctl reload nginx

# ------------------------------------------------------------------ 5. deploy
log "handing over to deploy.sh"
bash "$APP_DIR/deploy/deploy.sh"

log "bootstrap complete -> https://$DOMAIN"
