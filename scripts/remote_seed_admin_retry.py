import os
from pathlib import Path
import paramiko
from scp import SCPClient

ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ["REMOTE_SSH_PASSWORD"]
EMAIL, PASS = "admin@dastore.online", "DaStore#Admin2026!xK9m"

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PWD, timeout=45, allow_agent=False, look_for_keys=False)
with SCPClient(c.get_transport()) as scp:
    scp.put(str(ROOT / "backend/src/dockerAuth.js"), "/opt/da-store/backend/src/dockerAuth.js")

cmds = [
    "cd /opt/da-store && docker compose build api && docker compose up -d --force-recreate api",
    f"cd /opt/da-store && docker compose run --rm -e ADMIN_EMAIL={EMAIL} -e ADMIN_PASSWORD='{PASS}' api npm run seed-admin",
    """bash -lc 'set -a && source /opt/da-store/.env && set +a && docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select u.email,p.role from auth.users u join profiles p on p.id=u.id where u.email='"'"'admin@dastore.online'"'"';"'""",
    f"""curl -sk -X POST 'https://127.0.0.1:5468/api/auth/v1/token?grant_type=password' -H 'Host: dastore.online' -H 'Content-Type: application/json' -d '{{"email":"{EMAIL}","password":"{PASS}"}}'""",
]
for cmd in cmds:
    print(">>>", cmd[:100])
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=300)
    o.channel.settimeout(300)
    print(o.read().decode(errors="replace")[-5000:])
c.close()