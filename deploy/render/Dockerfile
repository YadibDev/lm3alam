# The whole website in one container, for Render's free plan (render.yaml at the root).
# nginx answers on $PORT with the pages, and sends /api/ to FastAPI on 127.0.0.1:8000,
# like nginx/production.conf but without HTTPS: Render does it in front.
# The usual setup (compose.yaml, make up-prod) does not use this file.

# The Angular application, built as nginx/Dockerfile does.
FROM node:22-alpine AS pages
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
# Only what the server runs, never backend/.env: the root .dockerignore drops only ./.env.
# Keep this list in step with buildFilter in render.yaml.
COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
# Compiled once here, not at each start (a tenth of a CPU).
RUN python -m compileall -q app alembic
COPY --from=pages /app/dist/frontend/browser/ /srv/site/
COPY deploy/render/nginx.conf deploy/render/serve.py deploy/render/start.sh /srv/

# Not root. var/media keeps copies of the photos: the database has the bytes.
RUN useradd --no-create-home --uid 10001 maalem \
    && mkdir -p var/media && chown maalem var/media
USER maalem

EXPOSE 10000
CMD ["bash", "/srv/start.sh"]
