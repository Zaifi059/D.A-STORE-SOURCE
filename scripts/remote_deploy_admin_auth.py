#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST, REMOTE = "31.97.215.18", "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")
ADMIN_EMAIL = "admin@dastore.online"
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "DaStore#Admin2026!xK9m")


def run(c, cmd, timeout=300):
    print(f">>> {cmd[:150]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    chunks = []
    try:
        while True:
            if o.channel.recv_ready():
                chunks.append(o.channel.recv(8192))
            elif o.channel.exit_status_ready():
                break
            else:
                import time
                time.sleep(0.05)
    except Exception:
        pass
    if o.channel.recv_ready():
        chunks.append(o.channel.recv(8192))
    code = o.channel.recv_exit_status() if o.channel.exit_status_ready() else -1
    out = b"".join(chunks).decode(errors="replace")
    print(out[-15000:])
    print(f"exit {code}\n", flush=True)
    return code, out


def main():
    if not PWD:
        print("REMOTE_SSH_PASSWORD required")
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=45, allow_agent=False, look_for_keys=False)

    files = [
        "backend/src/index.js",
        "backend/src/dockerAuth.js",
        "backend/src/seed-admin.js",
        "backend/package.json",
        "supabase/migrations/20261222210000_docker_auth_passwords.sql",
    ]
    with SCPClient(c.get_transport()) as scp:
        for rel in files:
            scp.put(str(ROOT / rel), f"{REMOTE}/{rel}")

    run(c, f"cd {REMOTE} && docker compose build api && docker compose up -d --force-recreate api", timeout=600)
    run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate", timeout=180)

    pw = ADMIN_PASSWORD.replace("'", "'\\''")
    run(
        c,
        f"cd {REMOTE} && docker compose run --rm -e ADMIN_EMAIL={ADMIN_EMAIL} -e ADMIN_PASSWORD='{pw}' api npm run seed-admin",
        timeout=120,
    )

    run(
        c,
        f"""set -a && source {REMOTE}/.env && set +a
docker compose -f {REMOTE}/docker-compose.yml exec -T da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select u.email, p.role from auth.users u join profiles p on p.id=u.id where p.role='admin';" 2>/dev/null || docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select u.email, p.role from auth.users u join profiles p on p.id=u.id where p.role='admin';"
curl -sk -o /dev/null -w 'login:%{{http_code}} admin:%{{http_code}}\\n' https://127.0.0.1:5468/login https://127.0.0.1:5468/admin -H 'Host: dastore.online'
curl -sk -X POST 'https://127.0.0.1:5468/api/auth/v1/token?grant_type=password' -H 'Host: dastore.online' -H 'Content-Type: application/json' -d '{{"email":"{ADMIN_EMAIL}","password":"{ADMIN_PASSWORD}"}}' | head -c 200
echo
""",
        timeout=120,
    )

    c.close()
    print(f"\n=== ADMIN LOGIN ===\nURL: https://dastore.online:5468/login\nThen: https://dastore.online:5468/admin\nEmail: {ADMIN_EMAIL}\nPassword: {ADMIN_PASSWORD}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())