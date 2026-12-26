#!/usr/bin/env python3
"""Deploy PostgREST + rebuild frontend with anon JWT."""
import os
import re
import subprocess
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ["REMOTE_SSH_PASSWORD"]


def run(c, cmd, timeout=600):
    print(f">>> {cmd[:150]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    print(out[-18000:])
    print(f"exit {o.channel.recv_exit_status()}\n", flush=True)
    return out


def main():
    if not PWD:
        print("REMOTE_SSH_PASSWORD required")
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)

    # Upload changed project files
    paths = [
        "docker-compose.yml",
        "Dockerfile",
        "docker/nginx/conf.d/default.conf",
        "src/lib/supabase.js",
        "src/context/AuthContext.jsx",
        "backend/src/index.js",
        "supabase/migrations/20261222200000_postgrest_authenticator.sql",
        "scripts/gen-supabase-anon-jwt.mjs",
        ".env.docker.example",
    ]
    with SCPClient(c.get_transport()) as scp:
        for rel in paths:
            scp.put(str(ROOT / rel), f"{REMOTE}/{rel}")

    run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate 2>&1 | tail -25")

    # Ensure .env has PGRST password + anon JWT from server JWT_SECRET
    run(
        c,
        f"""cd {REMOTE} && set -a && source .env && set +a
grep -q '^PGRST_AUTHENTICATOR_PASSWORD=' .env || echo "PGRST_AUTHENTICATOR_PASSWORD=${{POSTGRES_PASSWORD}}" >> .env
export PGRST_AUTHENTICATOR_PASSWORD="${{PGRST_AUTHENTICATOR_PASSWORD:-$POSTGRES_PASSWORD}}"
docker exec -i da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
ALTER ROLE authenticator WITH LOGIN PASSWORD '$PGRST_AUTHENTICATOR_PASSWORD';
SQL
ANON=$(JWT_SECRET="$JWT_SECRET" node scripts/gen-supabase-anon-jwt.mjs)
if grep -q '^SUPABASE_ANON_KEY=' .env; then
  sed -i "s|^SUPABASE_ANON_KEY=.*|SUPABASE_ANON_KEY=$ANON|" .env
else
  echo "SUPABASE_ANON_KEY=$ANON" >> .env
fi
grep SUPABASE_ANON_KEY .env | head -c 80
echo '…'
""",
        timeout=120,
    )

    run(
        c,
        f"cd {REMOTE} && docker compose up -d postgrest && docker compose build --no-cache frontend api && docker compose up -d --force-recreate api postgrest frontend",
        timeout=900,
    )

    run(c, "docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}' | grep -E 'NAME|da-store'")
    run(
        c,
        """set -a && source /opt/da-store/.env && set +a
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=id,name&is_active=eq.true&limit=2" \
  -H 'Host: dastore.online' \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" | head -c 400
echo
""",
    )
    run(c, "curl -sk https://127.0.0.1:5468/ -H 'Host: dastore.online' | grep -o 'index-[^\"]*\\.js' | head -1")

    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())