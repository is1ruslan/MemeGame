# Deploy

Production target: **https://memezis.21-lucky.fun** on the `padfather` box
(`148.113.249.100`, Ubuntu 26.04).

That host is **shared with about ten other apps**. Everything here is namespaced
and bound to loopback so it cannot collide with them:

| Thing | Value |
|---|---|
| Checkout | `~/memezis` |
| Containers | `memezis-client`, `memezis-server`, `memezis-redis` |
| Compose project | `memezis` |
| Ports | `127.0.0.1:8880` (client), `127.0.0.1:8881` (server) |
| nginx site | `/etc/nginx/sites-available/memezis.21-lucky.fun.conf` |
| Certificate | Let's Encrypt, DNS-01 via the box's `/etc/letsencrypt/cloudflare.ini` |

Nothing here writes outside `~/memezis`, its own nginx site file and its own
certificate.

## Layout

```
deploy/
  bootstrap.sh    one-time server setup: clone, cert, nginx, first build
  deploy.sh       runs on the server: git pull + docker build + up + smoke test
  push.sh         runs on your machine: git push, then triggers deploy.sh over ssh
  .env.example    ports and public URL; copy to deploy/.env on the server
  nginx/          the public nginx site config
```

## Everyday update

From WSL, on your machine:

```bash
git commit -am "..."
bash deploy/push.sh
```

That pushes the branch and runs `deploy.sh` on the server over ssh. The script
pulls, rebuilds, restarts and then smoke-tests the client, the `/health`
endpoint and one real meme image. It exits non-zero and prints a rollback
command if any of those fail.

Deploy straight on the server instead:

```bash
ssh padfather
bash ~/memezis/deploy/deploy.sh
```

## First-time setup

1. **DNS first.** The record has to exist before certbot can run:

   ```
   memezis.21-lucky.fun   A   148.113.249.100   (proxied / orange cloud)
   ```

   The box's other subdomains all sit behind Cloudflare with Authenticated
   Origin Pulls, and the nginx config here assumes the same — an unproxied
   ("grey cloud") record will fail the TLS handshake, because nginx requires a
   client certificate that only Cloudflare presents.

2. Then, on the server:

   ```bash
   git clone https://github.com/is1ruslan/MemeGame.git ~/memezis
   bash ~/memezis/deploy/bootstrap.sh
   ```

`bootstrap.sh` is idempotent: it skips the clone, the cert and the `.env` if
they already exist, validates the nginx config before reloading, and backs its
own symlink out again if `nginx -t` fails, so a mistake here cannot take the
other sites down.

## Architecture note

The game socket and the static site share one hostname:

```
https://memezis.21-lucky.fun/      -> memezis-client  (nginx + built SPA)
wss://memezis.21-lucky.fun/ws      -> memezis-server  (express-ws)
```

The server registers the same handler on both `/` and `/ws`: `/` keeps local
development (`ws://localhost:5000`) working unchanged, `/ws` is what production
uses so it does not collide with the SPA at `/`.

`proxy_read_timeout` on `/ws` is 3600s. Players idle between rounds, and the
nginx default of 60s would drop perfectly healthy sockets.

## Rollback

```bash
ssh padfather
cd ~/memezis
git log --oneline -5
git reset --hard <good-sha>
bash deploy/deploy.sh
```

## Troubleshooting

```bash
docker compose --env-file deploy/.env -f docker-compose.prod.yml logs -f --tail=100
docker compose --env-file deploy/.env -f docker-compose.prod.yml ps
sudo tail -f /var/log/nginx/memezis.21-lucky.fun.error.log
```
