#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
DOMAIN = "dastore.online"
ROOT = Path(__file__).resolve().parents[1]
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
EMAIL = os.environ.get("CERTBOT_EMAIL", "admin@dastore.online")


def run(c, cmd, timeout=300):
    print(f">>> {cmd[:180]}", flush=True)
    _, o, e = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    out = o.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    if out:
        print(out[-20000:])
    print(f"exit {code}\n", flush=True)
    return code, out


def main():
    if not PASSWORD:
        print("REMOTE_SSH_PASSWORD required")
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

    # Ensure ACME reachable on host :80 (snippet already on dastore vhost)
    run(c, "nginx -t && systemctl reload nginx")

    code, out = run(
        c,
        f"certbot certonly --nginx -d {DOMAIN} -d www.{DOMAIN} "
        f"--non-interactive --agree-tos -m {EMAIL} --redirect 2>&1 || "
        f"certbot certonly --webroot -w /var/www/certbot -d {DOMAIN} -d www.{DOMAIN} "
        f"--non-interactive --agree-tos -m {EMAIL} 2>&1",
        timeout=300,
    )
    if code != 0 and "Certificate not yet due for renewal" not in out and "/etc/letsencrypt/live" not in out:
        # try if cert already exists from partial run
        _, check = run(c, f"test -f /etc/letsencrypt/live/{DOMAIN}/fullchain.pem && echo exists")
        if "exists" not in check:
            c.close()
            return 1

    run(c, f"openssl x509 -in /etc/letsencrypt/live/{DOMAIN}/fullchain.pem -noout -issuer -subject -dates")

    run(
        c,
        f"mkdir -p {REMOTE}/docker/ssl && "
        f"cp -fL /etc/letsencrypt/live/{DOMAIN}/fullchain.pem {REMOTE}/docker/ssl/fullchain.pem && "
        f"cp -fL /etc/letsencrypt/live/{DOMAIN}/privkey.pem {REMOTE}/docker/ssl/privkey.pem && "
        f"chmod 644 {REMOTE}/docker/ssl/fullchain.pem && chmod 600 {REMOTE}/docker/ssl/privkey.pem",
    )

    # Host nginx proxies to 5468 — must speak HTTPS after container serves TLS
    run(
        c,
        r"""f=/etc/nginx/sites-enabled/dastore.online.conf
if grep -q 'proxy_pass http://127.0.0.1:5468' "$f"; then
  sed -i 's|proxy_pass http://127.0.0.1:5468/|proxy_pass https://127.0.0.1:5468/|g' "$f"
  grep -q 'proxy_ssl_server_name' "$f" || sed -i '/proxy_pass https:\/\/127.0.0.1:5468/i \    proxy_ssl_server_name on;\n    proxy_ssl_verify off;' "$f"
  nginx -t && systemctl reload nginx
fi""",
    )

    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
        scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")

    run(c, f"cd {REMOTE} && docker compose up -d --force-recreate frontend")
    run(c, "docker ps --filter name=da-store-frontend --format '{{.Names}} {{.Ports}}'")

    run(
        c,
        f"curl -sk -o /dev/null -w '%{{http_code}}' --resolve {DOMAIN}:5468:127.0.0.1 https://{DOMAIN}:5468/",
    )
    run(
        c,
        f"echo | openssl s_client -connect 127.0.0.1:5468 -servername {DOMAIN} 2>/dev/null | openssl x509 -noout -issuer -dates -subject",
    )

    run(c, "mkdir -p /etc/letsencrypt/renewal-hooks/deploy")
    run(
        c,
        f"""cat > /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh <<'HOOK'
#!/bin/sh
set -e
cp -fL /etc/letsencrypt/live/{DOMAIN}/fullchain.pem {REMOTE}/docker/ssl/fullchain.pem
cp -fL /etc/letsencrypt/live/{DOMAIN}/privkey.pem {REMOTE}/docker/ssl/privkey.pem
chmod 644 {REMOTE}/docker/ssl/fullchain.pem
chmod 600 {REMOTE}/docker/ssl/privkey.pem
cd {REMOTE} && docker compose restart frontend
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh""",
    )
    run(c, "systemctl is-active certbot.timer; certbot renew --dry-run 2>&1 | tail -8")

    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())