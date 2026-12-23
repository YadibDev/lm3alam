# Deploy maalem on one server

The whole site runs on one Linux server with Docker, in the production mode the project already has
(`compose.prod.yaml`, `nginx/production.conf`, `make up-prod`). Nginx answers on HTTPS; FastAPI and
PostgreSQL stay inside Docker's private network; the photos and voice messages are kept in a Docker
volume. Nothing in the code changes.

Rehearsed on 2026-12-23 on a copy of the project, with a self-signed certificate in place of Let's
Encrypt: the settings, the start, the checks, the three renewal scripts, the backup, the restore and an
update all worked. Not rehearsed: the server setup (steps 1 to 4), certbot itself, and an ARM server.

In the commands, write your domain in place of `maalem.example.com` and the server's address in place
of `SERVER_IP`.

## 1. The server

- **Ubuntu 24.04**, 2 CPUs, **4 GB of memory**, 40 GB of disk. The website is built on the server
  (`nginx/Dockerfile`), and that build needs the memory.
- **In France or Spain**: the closest big datacenters to Morocco.
- **Free: Oracle Cloud Always Free**, an "Ampere A1" server (ARM: every build tool of the project has an
  ARM version).
  - At sign-up, choose Madrid, Marseille or Paris as the *home region*: it cannot change later, and the
    free servers exist only there.
  - "Out of capacity" when you create the server: try again later, or in another availability domain.
  - Oracle can take back a free server that stays almost idle for 7 days. Upgrading the account to
    *Pay As You Go* stops that, and the Always Free resources stay free.
- **Paid**: any VPS in France or Spain, about €5–10 a month.

## 2. The domain

Buy a domain (a `.ma` from a Moroccan registrar, or a `.com`). In its DNS settings, add an **A record**
with the server's public IP address. Add no AAAA record (IPv6): Let's Encrypt would try it first.

The certificate (step 6) works only once the name leads to the server. On the server, this must print
its address:

```bash
getent hosts maalem.example.com
```

## 3. Prepare the server

Connect with `ssh ubuntu@SERVER_IP` (the user is `ubuntu` on Oracle). If the provider gives you only
`root`, make a user, then always connect as that user:

```bash
adduser deploy
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
```

**Swap**, only with less than 4 GB of memory, so the build of the website doesn't run out of it:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**Open ports 80 and 443** (SSH stays open), before Docker is installed:

- Oracle, in two places. In the console, open the security list of the server's network (Networking →
  Virtual cloud networks → your network → Security) and add two ingress rules: source `0.0.0.0/0`, TCP,
  destination port `80`, then the same with `443`. On the server, Oracle's Ubuntu has its own rules that
  block them:

  ```bash
  sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT
  sudo netfilter-persistent save
  ```

- Other providers:

  ```bash
  sudo ufw allow OpenSSH
  sudo ufw allow 80,443/tcp
  sudo ufw --force enable
  ```

**Install the tools.** Docker comes from Docker's own script: Ubuntu's `docker.io` package can be too old
for the `!override` of `compose.prod.yaml`.

```bash
sudo apt-get update
sudo apt-get install -y git make certbot
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
exit
```

Connect again (the new group needs a new login). This must answer without `sudo`:

```bash
docker compose version
```

## 4. The code

The repository is private, so the server gets its own key, which can only read it:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 -C "maalem server"
cat ~/.ssh/id_ed25519.pub
```

The owner of the repository (Yassine) adds the printed line on GitHub: *Settings → Deploy keys → Add
deploy key*, with "Allow write access" left off. Then:

```bash
git clone git@github.com:YadibDev/lm3alam.git ~/lm3alam
```

Answer `yes` when it asks to trust github.com. The server follows `main`.

## 5. The settings

In each new SSH session where you run commands of this guide, first write your domain in a variable:

```bash
DOMAIN=maalem.example.com
```

Then write `.env.production`, with new random passwords. Git ignores it (`.env.*` in `.gitignore`): it
stays on the server.

```bash
cd ~/lm3alam
DB_PASSWORD=$(openssl rand -hex 24)
cat > .env.production <<EOF
POSTGRES_DB=maalem
POSTGRES_USER=maalem
POSTGRES_PASSWORD=$DB_PASSWORD
DATABASE_URL=postgresql+psycopg://maalem:$DB_PASSWORD@db:5432/maalem
HTTP_PORT=80
HTTPS_PORT=443
TLS_CERT_DIR=./certs
GOOGLE_CLIENT_ID=from_person_1
GOOGLE_CLIENT_SECRET=from_person_1
GOOGLE_REDIRECT_URI=https://$DOMAIN/api/auth/google/callback
AUTH_SESSION_SECRET=$(openssl rand -hex 32)
AUTH_SESSION_DAYS=7
GEMINI_API_KEY=
APP_ENV=production
EOF
chmod 600 .env.production
```

- PostgreSQL keeps the password it was created with: don't change `POSTGRES_PASSWORD` later.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: step 8. Until then Google sign-in fails, but sign-in
  with an email and a password works.
- `GEMINI_API_KEY` (optional): without it, Bouch3ayb gives its prepared answers.

## 6. The certificate

Nothing runs on port 80 yet, so certbot can use it. First a test, which doesn't count against Let's
Encrypt's limits, then the real one. Certbot asks for an email and to accept Let's Encrypt's terms.

```bash
sudo certbot certonly --standalone -d "$DOMAIN" --dry-run
sudo certbot certonly --standalone -d "$DOMAIN"
```

Copy the files into the project:

```bash
mkdir -p ~/lm3alam/certs
sudo cp -L /etc/letsencrypt/live/$DOMAIN/fullchain.pem /etc/letsencrypt/live/$DOMAIN/privkey.pem ~/lm3alam/certs/
sudo chmod 600 ~/lm3alam/certs/privkey.pem
```

Copy them: don't point `TLS_CERT_DIR` at `/etc/letsencrypt/live/...`. The files there are links into
`../../archive/`, which doesn't exist inside the container, so nginx couldn't read them.

**Renewal.** Certbot's timer renews the certificate by itself before it ends. It needs port 80, which
nginx holds, so three scripts stop nginx for a few seconds, copy the new files, and start nginx again:

```bash
sudo mkdir -p /etc/letsencrypt/renewal-hooks/pre /etc/letsencrypt/renewal-hooks/deploy /etc/letsencrypt/renewal-hooks/post

sudo tee /etc/letsencrypt/renewal-hooks/pre/maalem.sh >/dev/null <<EOF
#!/bin/sh
# Frees port 80 for certbot.
cd $HOME/lm3alam && docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml stop nginx
EOF

sudo tee /etc/letsencrypt/renewal-hooks/deploy/maalem.sh >/dev/null <<EOF
#!/bin/sh
# Copies the new files (the ones of live/ are links that don't work inside the container).
cp -L "\$RENEWED_LINEAGE/fullchain.pem" "\$RENEWED_LINEAGE/privkey.pem" $HOME/lm3alam/certs/
chmod 600 $HOME/lm3alam/certs/privkey.pem
EOF

sudo tee /etc/letsencrypt/renewal-hooks/post/maalem.sh >/dev/null <<EOF
#!/bin/sh
cd $HOME/lm3alam && docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml start nginx
EOF

sudo chmod 755 /etc/letsencrypt/renewal-hooks/*/maalem.sh
```

Step 7 tries the renewal once.

## 7. Start

```bash
cd ~/lm3alam
make up-prod
```

The first start takes a few minutes: it builds the website and the server. Then the server makes or
updates the tables by itself (the migrations run at each start) and answers a few seconds later. Check:

```bash
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml ps
curl -sI https://$DOMAIN | head -n 1
curl -s https://$DOMAIN/api/v1/trades | head -c 100; echo
```

`ps` lists `db`, `backend` and `nginx` as `Up`; the first `curl` prints `HTTP/2 200`, the second the
start of the list of trades (an error page instead: wait a few seconds and run it again). Then try the renewal: it stops nginx for a few seconds, and must end with
"all simulated renewals succeeded".

```bash
sudo certbot renew --dry-run
```

Open the site in a browser, make an account and send a request. Real maalems sign up from the site: the
test people of `seed_dev.py` are never added in production (the script refuses).

Logs: `make logs-prod` (Ctrl+C to leave).

## 8. Google sign-in (person 1)

In Google Cloud, on a production OAuth client (not the one of localhost):

- add the authorized redirect URI `https://maalem.example.com/api/auth/google/callback`;
- in *Google Auth Platform → Audience*, press *Publish app*. While it says "Testing", only the listed
  test users can sign in.

Write its client ID and secret in `.env.production` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`), then
run `make up-prod` again.

## 9. Backups

Nothing else saves the data: the database and the photos are only on this server's disk. This script
saves both every night at 03:30 (server time) and keeps the last 7 days:

```bash
mkdir -p -m 700 ~/backups
cat > ~/backups/backup.sh <<'EOF'
#!/bin/sh
# Saves the database and the photos and voice messages of maalem; keeps the last 7 days.
set -eu
umask 077  # only this user can read them: they hold the personal data of the users
cd "$HOME/lm3alam"
compose="docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml"
day=$(date +%F)
$compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$HOME/backups/db-$day.dump.part"
mv "$HOME/backups/db-$day.dump.part" "$HOME/backups/db-$day.dump"
$compose exec -T backend tar -czf - -C /app/var/media . > "$HOME/backups/media-$day.tar.gz.part"
mv "$HOME/backups/media-$day.tar.gz.part" "$HOME/backups/media-$day.tar.gz"
find "$HOME/backups" -name 'db-*.dump' -mtime +6 -delete
find "$HOME/backups" -name 'media-*.tar.gz' -mtime +6 -delete
EOF
chmod 700 ~/backups/backup.sh
~/backups/backup.sh && ls -lh ~/backups
(crontab -l 2>/dev/null; echo "30 3 * * * $HOME/backups/backup.sh >> $HOME/backups/backup.log 2>&1") | crontab -
```

The last line runs it every night; `~/backups/backup.log` says what happened.

**Copy them off the server too**: a lost server takes its backups with it. From your own computer, once
a week:

```bash
rsync -az ubuntu@SERVER_IP:backups/ ~/maalem-backups/
```

**Restore**, here the backup of 2026-12-24. It replaces the data of now:

```bash
cd ~/lm3alam
compose="docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml"
$compose stop backend
$compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < ~/backups/db-2026-12-24.dump
$compose start backend
$compose exec -T backend tar -xzf - -C /app/var/media < ~/backups/media-2026-12-24.tar.gz
```

Try one restore early, so you know it works when it counts.

## 10. Updates

```bash
cd ~/lm3alam
git pull
make up-prod
docker image prune -f
```

`make up-prod` builds the new version and restarts the server and nginx: the site is off for a few
seconds, and the migrations run by themselves. The last line deletes the old images.

To go back to an earlier version: `git log --oneline -5`, then `git checkout <commit>` and
`make up-prod`. If the bad version changed the tables, also restore the backup made before it (step 9).
`git checkout main` follows `main` again.

## Never on the server

- `make clean`, or any `down -v`: they delete the database. Use the `-prod` commands of the Makefile:
  `make up-prod`, `make logs-prod`, `make down-prod` (it stops the site; the data stays).

## Where things are

| What | Where |
|---|---|
| Code (follows `main`) | `~/lm3alam` |
| Settings | `~/lm3alam/.env.production` |
| Certificate | `/etc/letsencrypt/` (certbot's), copied into `~/lm3alam/certs/` |
| Renewal scripts | `/etc/letsencrypt/renewal-hooks/{pre,deploy,post}/maalem.sh` |
| Database | Docker volume `lm3alam_postgres_data` |
| Photos and voice messages | The database (table `job_media_files`), with a copy in the Docker volume `lm3alam_media_data` |
| Backups and their log | `~/backups/` |

## Before real users

- The towns and the usual prices are still test data (`docs/stand-ins.md`).
- The map loads its pictures from OpenStreetMap's own servers, which are meant for light use: a busy
  site needs a map tile provider.
- Moroccan law 09-08: the site keeps phone numbers, addresses and positions, so it must be declared to
  the CNDP.
- Renewal without stopping nginx: nginx would serve `/.well-known/acme-challenge/` itself. That is a
  change of `nginx/production.conf`, for the team to decide.
