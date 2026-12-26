#!/usr/bin/env python3
"""Deploy stack + migrate. Data wipe only when WIPE_OPERATIONAL_DATA=1 (never by default)."""
import os
import sys
import tarfile
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = os.environ.get("REMOTE_HOST", "31.97.215.18")
USER = os.environ.get("REMOTE_USER", "root")
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"
TAR = ROOT.parent / "da-store-deploy-upload.tar.gz"
EXCLUDE_DIRS = {"node_modules", ".git", ".cursor", "agent-transcripts", "coverage", "dist"}
EXCLUDE_FILES = {".env", "STORE_FLAWS_REPORT.txt"}


def log(msg: str) -> None:
    print(msg, flush=True)


def build_tar() -> None:
    if TAR.exists():
        TAR.unlink()
    with tarfile.open(TAR, "w:gz") as tf:
        for path in ROOT.rglob("*"):
            rel = path.relative_to(ROOT)
            if rel.parts and rel.parts[0] in EXCLUDE_DIRS:
                continue
            if any(p in EXCLUDE_DIRS for p in rel.parts):
                continue
            if path.name in EXCLUDE_FILES:
                continue
            if path.is_file():
                tf.add(path, arcname=str(rel).replace("\\", "/"))
    log(f"packed {TAR} ({TAR.stat().st_size} bytes)")


def run(client, cmd: str, timeout: int = 1200) -> tuple[int, str]:
    log(f">>> {cmd[:140]}")
    _, stdout, stderr = client.exec_command(cmd, get_pty=True, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    if out.strip():
        log(out[-16000:] if len(out) > 16000 else out)
    if err.strip():
        log("stderr: " + err[-4000:])
    log(f"exit {code}")
    return code, out


def main() -> int:
    if not PASSWORD:
        log("Set REMOTE_SSH_PASSWORD")
        return 1
    build_tar()
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASSWORD, timeout=90, allow_agent=False, look_for_keys=False)
    with SCPClient(client.get_transport()) as scp:
        scp.put(str(TAR), f"{REMOTE}/da-store-deploy.tar.gz")
        scp.put(
            str(ROOT / "scripts" / "reset_operational_data.sql"),
            f"{REMOTE}/scripts/reset_operational_data.sql",
        )

    code, _ = run(
        client,
        f"cd {REMOTE} && tar -xzf da-store-deploy.tar.gz && bash ./redeploy.sh",
        timeout=2400,
    )
    if code != 0:
        client.close()
        return code

    code, _ = run(client, f"cd {REMOTE} && docker compose run --rm api npm run migrate", timeout=600)
    if code != 0:
        client.close()
        return code

    if os.environ.get("WIPE_OPERATIONAL_DATA") == "1":
        log("WIPE_OPERATIONAL_DATA=1 — running reset SQL (explicit opt-in only)")
        wipe = r"""
set -e
cd /opt/da-store
set -a && source .env && set +a
docker exec -i da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 < scripts/reset_operational_data.sql
"""
        code, _ = run(client, wipe, timeout=300)
        if code != 0:
            client.close()
            return code
    else:
        log("Skipping data wipe (set WIPE_OPERATIONAL_DATA=1 only if you intend to clear the catalog)")

    verify = r"""
set -a && source /opt/da-store/.env && set +a
echo "=== row counts ==="
for t in products orders payments customers suppliers purchase_orders inventory_logs; do
  n=$(docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select count(*) from public.$t" 2>/dev/null || echo err)
  echo "$t=$n"
done
echo "=== health ==="
curl -sk -o /dev/null -w "api_health:%{http_code}\n" "https://127.0.0.1:5468/api/health" -H 'Host: dastore.online'
curl -sk -o /dev/null -w "storage_bucket:%{http_code}\n" "https://127.0.0.1:5468/api/storage/v1/bucket" -H 'Host: dastore.online'
curl -sk -o /dev/null -w "rest_products:%{http_code}\n" "https://127.0.0.1:5468/api/rest/v1/products?select=id&limit=1" -H 'Host: dastore.online' -H "apikey: ${VITE_SUPABASE_ANON_KEY:-docker-deploy-placeholder}" -H "Authorization: Bearer ${VITE_SUPABASE_ANON_KEY:-docker-deploy-placeholder}"
echo "=== nginx 404 sample (last 20) ==="
docker logs da-store-frontend 2>&1 | grep ' 404 ' | tail -20 || true
"""
    run(client, verify, timeout=180)
    client.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())