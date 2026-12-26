import os
import paramiko

PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
if not PASSWORD:
    raise SystemExit("REMOTE_SSH_PASSWORD not set")

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

cmds = [
    "grep -r dostore.online /etc/nginx 2>/dev/null | head -20 || true",
    "ls -la /etc/nginx/sites-enabled 2>/dev/null | head -15 || ls -la /etc/nginx/conf.d 2>/dev/null | head -15",
    "curl -sk -o /dev/null -w '%{http_code}' -H 'Host: dostore.online' https://127.0.0.1:18443/ || true",
]
for cmd in cmds:
    print("===", cmd)
    _, o, _ = c.exec_command(cmd, get_pty=True)
    print(o.read().decode(errors="replace")[-4000:])
c.close()