#!/usr/bin/env bash
# D.A STORE — safe redeploy (Linux/macOS/Git Bash)
# Removes old frontend/API images and containers, prunes dangling cache, rebuilds, restarts stack.
# NEVER deletes volume da_store_pgdata (PostgreSQL data).

set -euo pipefail
cd "$(dirname "$0")"

if [[ -f docker/ssl/fullchain.pem ]]; then
  echo 'TLS: using Let'\''s Encrypt certs in docker/ssl (not modified by redeploy).'
elif [[ -f docker/ssl/selfsigned.crt ]]; then
  echo 'TLS: using self-signed docker/ssl certs (not regenerated on redeploy).'
else
  echo 'TLS: no certificate in docker/ssl — run setup-first-deploy or certbot first.'
fi

if docker volume inspect da_store_pgdata >/dev/null 2>&1; then
  echo 'DB: volume da_store_pgdata exists — redeploy will not create, remove, or reset it.'
else
  echo 'DB: volume da_store_pgdata missing — run ./setup-first-deploy.sh for first-time setup.'
fi

echo 'Stopping frontend and API (postgres keeps running)...'
docker compose stop frontend api 2>/dev/null || true

echo 'Removing frontend and API containers...'
docker compose rm -f frontend api 2>/dev/null || true

for svc in frontend api; do
  ids="$(docker compose images -q "$svc" 2>/dev/null || true)"
  if [[ -n "$ids" ]]; then
    echo "Removing image(s) for service: $svc"
    docker rmi -f $ids 2>/dev/null || true
  fi
done

if img="$(docker images -q da-store-frontend:latest 2>/dev/null)"; then
  echo 'Removing tagged image da-store-frontend:latest'
  docker rmi -f "$img" 2>/dev/null || true
fi

echo 'Building fresh frontend and API images (--no-cache)...'
docker compose build --no-cache frontend api

echo 'Pruning dangling images and build cache...'
docker image prune -f
docker builder prune -f

echo 'Starting full stack (postgres volume unchanged)...'
docker compose up -d

echo 'Done. Database volume da_store_pgdata was NOT modified.'