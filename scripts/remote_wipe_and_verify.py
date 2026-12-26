#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")


def run(c, cmd, timeout=600):
    print(f">>> {cmd[:120]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    print(out[-12000:], flush=True)
    code = o.channel.recv_exit_status()
    print(f"exit {code}\n", flush=True)
    return code


def main():
    if not PWD:
        print("REMOTE_SSH_PASSWORD required")
        return 1
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=90, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "scripts" / "reset_operational_data.sql"), f"{REMOTE}/scripts/reset_operational_data.sql")

    wipe = r"""
set -e
cd /opt/da-store
set -a && source .env && set +a
docker exec -i da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 < scripts/reset_operational_data.sql
docker exec da-store-api sh -c 'rm -rf /data/uploads/product-images/* 2>/dev/null; mkdir -p /data/uploads/product-images; echo uploads_cleared'
"""
    if run(c, wipe, 300) != 0:
        c.close()
        return 1

    verify = r"""
set -a && source /opt/da-store/.env && set +a
TOK=$(curl -sk -X POST "https://127.0.0.1:5468/api/auth/v1/token?grant_type=password" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${DEPLOY_ADMIN_EMAIL}\",\"password\":\"${DEPLOY_ADMIN_PASSWORD}\"}" | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
echo "=== counts ==="
for t in products orders payments customers suppliers purchase_orders inventory_logs; do
  echo -n "$t="
  docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select count(*) from public.$t"
done
echo "=== storage ==="
curl -sk -o /dev/null -w "bucket:%{http_code}\n" "https://127.0.0.1:5468/api/storage/v1/bucket" -H 'Host: dastore.online'
curl -sk -o /dev/null -w "upload:%{http_code}\n" -X POST "https://127.0.0.1:5468/api/storage/v1/object/product-images/verify-deploy.txt" \
  -H 'Host: dastore.online' -H "Authorization: Bearer $TOK" -H 'x-upsert: true' --data-binary 'ok'
curl -sk -o /dev/null -w "public_read:%{http_code}\n" "https://127.0.0.1:5468/storage/v1/object/public/product-images/verify-deploy.txt" -H 'Host: dastore.online'
"""
    code = run(c, verify, 180)
    c.close()
    return code


if __name__ == "__main__":
    sys.exit(main())