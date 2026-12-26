#!/usr/bin/env bash
# D.A STORE — first-time Docker deploy (run ONCE per server).
# Creates TLS + DB volume if missing, starts Postgres, runs API migrations, brings up full stack.
# Does NOT remove or reset volume da_store_pgdata. For updates use redeploy.sh only.

set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo '=== D.A STORE first-time deploy ==='

if ! command -v docker >/dev/null 2>&1; then
  echo 'Docker is not installed or not on PATH. Install Docker Engine, then run this script again.' >&2
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo 'openssl is required for first-time TLS. Install openssl package, then retry.' >&2
  exit 1
fi

if [[ ! -f "$ROOT/.env" ]]; then
  echo 'Missing .env — copy .env.docker.example to .env and set secrets first.' >&2
  exit 1
fi

SSL_CRT="$ROOT/docker/ssl/selfsigned.crt"
SSL_KEY="$ROOT/docker/ssl/selfsigned.key"
if [[ -f "$SSL_CRT" && -f "$SSL_KEY" ]]; then
  echo 'TLS: certificate already present — reusing (not regenerating).'
else
  echo 'TLS: generating self-signed certificate (one-time)...'
  bash "$ROOT/docker/ssl/generate-self-signed.sh"
fi

if docker volume inspect da_store_pgdata >/dev/null 2>&1; then
  echo 'Volume: da_store_pgdata already exists — data preserved.'
else
  echo 'Volume: creating da_store_pgdata...'
  docker volume create da_store_pgdata >/dev/null
fi

echo 'Starting PostgreSQL...'
docker compose up -d postgres

deadline=$((SECONDS + 180))
until [[ "$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' da-store-postgres 2>/dev/null || echo starting)" == healthy ]]; do
  if (( SECONDS > deadline )); then
    echo 'PostgreSQL did not become healthy in time.' >&2
    exit 1
  fi
  sleep 2
done

echo 'Building API image for migrations...'
docker compose build api

echo 'Applying database migrations (supabase/migrations via API container)...'
docker compose run --rm api npm run migrate

echo 'Building and starting full stack...'
docker compose up -d --build

echo ''
echo 'First deploy complete.'
echo 'SSL and database volume are installed once. Use ./redeploy.sh for every later code update.'
echo 'Never run: docker compose down -v  or  docker volume rm da_store_pgdata'