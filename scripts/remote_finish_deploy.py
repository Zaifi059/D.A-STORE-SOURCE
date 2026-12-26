#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = os.environ.get("REMOTE_HOST", "31.97.215.18")
USER = os.environ.get("REMOTE_USER", "root")
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
REMOTE_DIR = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]

STUB_LOCAL = ROOT / "supabase/migrations/20261214112540_docker_rls_auto_enable_stub.sql"


def run(client, cmd):
    print(f">>> {cmd[:100]}")
    _, stdout, stderr = client.exec_command(cmd, get_pty=True)
    out = stdout.read().decode()
    err = stderr.read().decode()
    code = stdout.channel.recv_exit_status()
    if out:
        print(out[-12000:])
    if err:
        print("ERR:", err[-4000:])
    print(f"exit {code}")
    return code


def main():
    if not PASSWORD:
        print("REMOTE_SSH_PASSWORD required")
        return 1
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

    with SCPClient(client.get_transport()) as scp:
        scp.put(str(STUB_LOCAL), f"{REMOTE_DIR}/supabase/migrations/20261214112540_docker_rls_auto_enable_stub.sql")

    run(
        client,
        "docker exec -i da-store-postgres psql -U dostore -d dostore <<'EOSQL'\n"
        "create or replace function public.rls_auto_enable() returns event_trigger\n"
        "language plpgsql as $$ begin null; end; $$;\nEOSQL",
    )
    run(client, f"cd {REMOTE_DIR} && docker compose run --rm api npm run migrate")
    run(client, f"cd {REMOTE_DIR} && docker compose up -d --build")
    run(client, "docker ps -a")
    run(client, "ss -tlnp | grep -E ':80|:443' || netstat -tlnp 2>/dev/null | grep -E ':80|:443' || true")
    client.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())