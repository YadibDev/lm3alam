#!/bin/bash
# Starts the website in one container on Render (deploy/render/Dockerfile): the migrations
# and FastAPI (serve.py), then nginx. If one of the two stops, the container stops and Render starts it again.
set -euo pipefail

# Neon gives postgresql://… (or postgres://…): SQLAlchemy needs the driver in the name.
url=${DATABASE_URL:?Set DATABASE_URL to the connection string of the Neon database}
url=${url/#postgres:\/\//postgresql+psycopg://}
url=${url/#postgresql:\/\//postgresql+psycopg://}
# The live updates wait with LISTEN, which Neon's pooled address does not pass on.
if [[ $url == *-pooler.* ]]; then
    url=${url/-pooler./.}
    echo "start.sh: using Neon's direct address, the live updates need it"
fi
export DATABASE_URL=$url

# Google sends people back to the address of this website.
export GOOGLE_REDIRECT_URI=${GOOGLE_REDIRECT_URI:-${RENDER_EXTERNAL_URL:-}/api/auth/google/callback}

sed "s/__PORT__/${PORT:-10000}/" /srv/nginx.conf > /tmp/nginx.conf
running=()
stop() { [ ${#running[@]} -eq 0 ] || kill -TERM "${running[@]}" 2>/dev/null || true; }
trap 'stop; wait; exit 0' TERM INT  # Render stops the container: let both finish

python /srv/serve.py &  # the migrations, then FastAPI on 127.0.0.1:8000
running+=($!)
# The port opens only when FastAPI answers: Render's first visitor never gets a 502.
until (exec 3<>/dev/tcp/127.0.0.1/8000) 2>/dev/null; do
    kill -0 "${running[0]}" 2>/dev/null || exit 1  # the migrations or the app failed: see above
    sleep 1
done
nginx -e stderr -c /tmp/nginx.conf -g 'daemon off;' &
running+=($!)

wait -n || true
stop
wait || true
exit 1
