#!/usr/bin/env python3
"""Deploy POS receipt + demo cleanup: upload changed sources, migrate, rebuild frontend."""
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST, REMOTE = "31.97.215.18", "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")

FILES = [
    "src/lib/posReceipt.js",
    "src/lib/posReceipt.test.js",
    "src/components/pos/Receipt.jsx",
    "src/components/pos/Receipt.test.jsx",
    "src/pages/PosPage.jsx",
    "supabase/migrations/20261223120000_remove_demo_seed_catalog.sql",
]


def run(c, cmd, timeout=900):
    print(f">>> {cmd[:160]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    print(out[-14000:])
    code = o.channel.recv_exit_status()
    print(f"exit {code}\n", flush=True)
    return code, out


def main():
    if not PWD:
        print("Set REMOTE_SSH_PASSWORD", flush=True)
        return 1
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        for rel in FILES:
            local = ROOT / rel
            scp.put(str(local), f"{REMOTE}/{rel.replace(chr(92), '/')}")
    code, _ = run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate", timeout=300)
    if code != 0:
        c.close()
        return code
    code, _ = run(
        c,
        f"cd {REMOTE} && docker compose build --no-cache frontend && docker compose up -d --force-recreate frontend",
        timeout=1200,
    )
    verify = """
set -a && source /opt/da-store/.env && set +a
echo "=== demo SKU count ==="
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select count(*) from products where sku like 'DA-SEED-%';"
echo "=== active products ==="
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=sku&is_active=eq.true" -H 'Host: dastore.online' -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" | head -c 800
echo
JS=$(curl -sk https://127.0.0.1:5468/pos -H 'Host: dastore.online' | grep -oE '/assets/index-[^"]+\\.js' | head -1)
docker exec da-store-frontend sh -c "grep -c 'computeReceiptCoverage\\|loadPosReceipt' /usr/share/nginx/html$JS || true"
"""
    run(c, verify, timeout=120)
    c.close()
    return 0 if code == 0 else 1


if __name__ == "__main__":
    sys.exit(main())