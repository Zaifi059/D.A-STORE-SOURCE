import os
import paramiko

PASSWORD = os.environ["REMOTE_SSH_PASSWORD"]
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)
cmds = [
    "docker ps --filter name=da-store",
    "cd /opt/da-store && docker compose ps -a",
    "docker port da-store-frontend 2>&1 || true",
    "docker exec da-store-postgres printenv POSTGRES_USER POSTGRES_DB 2>&1",
    "cd /opt/da-store && docker compose run --rm api npm run migrate 2>&1 | tail -30",
]
for cmd in cmds:
    print("===", cmd)
    _, o, _ = c.exec_command(cmd, get_pty=True)
    print(o.read().decode(errors="replace")[-5000:])
c.close()