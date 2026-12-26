import os
from pathlib import Path

import paramiko
from scp import SCPClient

ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"
PASSWORD = os.environ["REMOTE_SSH_PASSWORD"]

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

with SCPClient(c.get_transport()) as scp:
    scp.put(str(ROOT / "docker/nginx/nginx.conf"), f"{REMOTE}/docker/nginx/nginx.conf")
    scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
    scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")

cmds = [
    f"cd {REMOTE} && docker compose up -d --force-recreate frontend",
    "sleep 2",
    f"cd {REMOTE} && docker compose exec -T frontend nginx -t",
    "docker ps --filter name=da-store-frontend --format '{{.Names}} {{.Ports}}'",
    "docker logs --tail 25 da-store-frontend 2>&1",
    "curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5468/",
    "curl -s http://127.0.0.1:5468/ | head -c 120",
    "curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:5468/ || true",
]
for cmd in cmds:
    print("===", cmd, flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=60)
    o.channel.settimeout(60)
    print(o.read().decode(errors="replace"), flush=True)
c.close()