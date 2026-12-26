#!/usr/bin/env bash
# Create a tarball ready to upload to a Linux VPS (no node_modules, no local dumps).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
NAME="da-store-deploy-$(date +%Y%m%d)"
OUT="${1:-$ROOT/../${NAME}.tar.gz}"
shift || true

EXCLUDES=(
  --exclude=node_modules
  --exclude=./dist
  --exclude=.git
  --exclude=.env
  --exclude=.cursor
  --exclude=agent-transcripts
  --exclude=coverage
  --exclude=STORE_FLAWS_REPORT.txt
  --exclude='*.dump'
  --exclude='*.sql.gz'
)

for arg in "$@"; do
  if [[ "$arg" == "--include-flaws-report" ]]; then
    EXCLUDES=("${EXCLUDES[@]/--exclude=STORE_FLAWS_REPORT.txt/}")
  fi
done

tar -czf "$OUT" "${EXCLUDES[@]}" -C "$ROOT" .
echo "Created: $OUT"
echo "Upload to server, extract, copy .env.docker.example to .env, run ./setup-first-deploy.sh"