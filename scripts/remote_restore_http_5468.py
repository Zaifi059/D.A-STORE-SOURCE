import os
from pathlib import Path
import paramiko
from scp import SCPClient

ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"

def main():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)

    def run(cmd):
        print(f">>> {cmd[:130]}", flush=True)
        _, o, _ = c.exec_command(cmd, get_pty=True, timeout=90)
        out = o.read().decode(errors="replace")
        print(out[-12000:], flush=True)
        return o.channel.recv_exit_status(), out

    run("docker logs --tail 50 da-store-frontend 2>&1 | grep -E '400|error|HTTP' || docker logs --tail 50 da-store-frontend 2>&1")
    run("docker exec da-store-frontend cat /etc/nginx/conf.d/default.conf 2>&1 | head -25")
    run("docker ps --filter name=da-store-frontend --format '{{.Ports}}'")

    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
        scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")

    run(f"cd {REMOTE} && docker compose up -d --force-recreate frontend")
    run("docker ps --filter name=da-store-frontend --format '{{.Ports}}'")
    run("curl -s -o /dev/null -w 'http_local:%{http_code}\\n' http://127.0.0.1:5468/")
    run("curl -s http://127.0.0.1:5468/ | head -c 80")
    run("curl -sk -o /dev/null -w 'https_local:%{http_code}\\n' https://127.0.0.1:5468/ || true")
    run("curl -s -o /dev/null -w 'http_public:%{http_code}\\n' --connect-timeout 10 http://31.97.215.18:5468/")
    c.close()

if __name__ == "__main__":
    main()