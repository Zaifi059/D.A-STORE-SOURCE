#!/usr/bin/env bash
# Creates self-signed TLS once (skipped if files already exist).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
KEY="$DIR/selfsigned.key"
CRT="$DIR/selfsigned.crt"
if [[ -f "$CRT" && -f "$KEY" ]]; then
  echo 'SSL files already exist.'
  exit 0
fi
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$KEY" -out "$CRT" \
  -subj "/CN=dastore.local/O=D.A STORE"
echo "Wrote $CRT and $KEY"