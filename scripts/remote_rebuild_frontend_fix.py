#!/usr/bin/env python3
import os, sys
from pathlib import Path
import paramiko
from scp import SCPClient

HOST, REMOTE = "31.97.215.18", "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")


def run(c, cmd, timeout=600):
    print(f">>> {cmd[:140]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    print(out[-12000:])
    print(f"exit {o.channel.recv_exit_status()}\n", flush=True)
    return out


def main():
    if not PWD:
        return 1
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        for rel in ["src/lib/supabase.js", "src/main.jsx", "public/sw.js"]:
            scp.put(str(ROOT / rel), f"{REMOTE}/{rel}")
    run(c, f"cd {REMOTE} && docker compose build --no-cache frontend && docker compose up -d --force-recreate frontend", timeout=900)
    run(
        c,
        """JS=$(curl -sk https://127.0.0.1:5468/ -H 'Host: dastore.online' | grep -oE '/assets/index-[^"]+\\.js' | head -1)
docker exec da-store-frontend sh -c "grep -c 'Must be a valid HTTP or HTTPS URL' /usr/share/nginx/html$JS || true"
docker exec da-store-frontend sh -c "grep -o 'location.origin' /usr/share/nginx/html$JS | head -3"
set -a && source /opt/da-store/.env && set +a
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=id&is_active=eq.true" -H 'Host: dastore.online' -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" | grep -o '"id"' | wc -l
""",
    )
    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())