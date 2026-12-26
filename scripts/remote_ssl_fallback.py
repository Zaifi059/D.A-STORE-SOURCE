import os
import paramiko
from scp import SCPClient
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
def connect():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
    return client

c = connect()

def run(cmd):
    global c
    print(">>>", cmd[:120])
    try:
        _, o, _ = c.exec_command(cmd, get_pty=True, timeout=90)
    except Exception:
        c = connect()
        _, o, _ = c.exec_command(cmd, get_pty=True, timeout=90)
    out = o.read().decode(errors="replace")
    print(out[-8000:])
    return o.channel.recv_exit_status(), out

run("dig +short dostore.online A; host dostore.online 2>&1 | head -3")
run("ls -la /etc/nginx/ssl-certificates/dastore.online* 2>&1; ls -la /etc/letsencrypt/live/dastore.online/ 2>&1")
run("openssl x509 -in /etc/nginx/ssl-certificates/dastore.online.crt -noout -issuer -subject -dates 2>&1")
run(
    "test -f /etc/nginx/ssl-certificates/dastore.online.crt && "
    "cp /etc/nginx/ssl-certificates/dastore.online.crt /opt/da-store/docker/ssl/fullchain.pem && "
    "cp /etc/nginx/ssl-certificates/dastore.online.key /opt/da-store/docker/ssl/privkey.pem || "
    "openssl req -x509 -nodes -days 365 -newkey rsa:2048 "
    "-keyout /opt/da-store/docker/ssl/privkey.pem -out /opt/da-store/docker/ssl/fullchain.pem "
    "-subj '/CN=dostore.online/O=D.A STORE' -addext 'subjectAltName=DNS:dostore.online,IP:31.97.215.18'"
)
run("openssl x509 -in /opt/da-store/docker/ssl/fullchain.pem -noout -issuer -subject -dates")
with SCPClient(c.get_transport()) as scp:
    scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
    scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")
run(f"cd {REMOTE} && docker compose up -d --force-recreate frontend")
run("docker ps --filter name=da-store-frontend --format '{{.Ports}}'")
run("curl -sk -o /dev/null -w '%{http_code}' --resolve dostore.online:5468:127.0.0.1 https://dostore.online:5468/")
run("echo | openssl s_client -connect 127.0.0.1:5468 -servername dostore.online 2>/dev/null | openssl x509 -noout -issuer -dates -subject")
c.close()