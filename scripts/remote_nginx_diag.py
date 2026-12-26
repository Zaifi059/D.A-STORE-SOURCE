import os
import paramiko

PASSWORD = os.environ["REMOTE_SSH_PASSWORD"]
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

cmds = [
    "docker ps -a --filter name=da-store-frontend",
    "docker logs da-store-frontend --tail 80 2>&1",
    "docker exec da-store-frontend cat /var/log/nginx/error.log 2>&1 | tail -50",
    "docker exec da-store-frontend nginx -t 2>&1",
    "docker exec da-store-frontend ls -la /usr/share/nginx/html/ | head -20",
    "docker exec da-store-frontend ls -la /etc/nginx/ssl/ 2>&1",
    "docker exec da-store-frontend cat /etc/nginx/conf.d/default.conf 2>&1",
    "curl -sk -I https://127.0.0.1:5468/ 2>&1 | head -15",
    "curl -sk https://127.0.0.1:5468/api/health 2>&1",
]
for cmd in cmds:
    print("\n===", cmd, flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=45)
    o.channel.settimeout(45)
    try:
        text = o.read().decode(errors="replace")
    except Exception as exc:
        text = f"<read timeout or error: {exc}>"
    print(text[-8000:], flush=True)
c.close()