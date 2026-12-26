#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")


def run(c, cmd, timeout=120):
    print(f">>> {cmd[:140]}", flush=True)
    _, o, e = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    out = o.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    if out:
        print(out[-12000:])
    print(f"exit {code}\n", flush=True)
    return code, out


def main():
    if not PASSWORD:
        print("REMOTE_SSH_PASSWORD required")
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

    run(c, "dig +short dostore.online A; dig +short dostore.online AAAA | head -3")
    run(c, "which certbot || apt-get update -qq && apt-get install -y -qq certbot")

    run(c, "mkdir -p /var/www/certbot /opt/da-store/docker/ssl")
    # HTTP-01 on host port 80 (domain must hit this server on :80)
    acme_snippet = r"""
mkdir -p /etc/nginx/snippets
cat > /etc/nginx/snippets/dastore-acme.conf <<'EOF'
location ^~ /.well-known/acme-challenge/ {
    default_type "text/plain";
    root /var/www/certbot;
    allow all;
}
EOF
"""
    run(c, acme_snippet)

    # Try to include snippet in existing dostore vhost if present
    run(
        c,
        r"""grep -rl 'dastore.online' /etc/nginx 2>/dev/null | head -5 || true
for f in $(grep -rl 'server_name.*dastore' /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null); do
  grep -q 'dastore-acme.conf' "$f" || sed -i '/server_name/a \    include /etc/nginx/snippets/dastore-acme.conf;' "$f"
done
nginx -t && systemctl reload nginx || true""",
    )

    code, _ = run(
        c,
        "certbot certonly --webroot -w /var/www/certbot -d dostore.online "
        "--non-interactive --agree-tos --register-unsafely-without-email || "
        "certbot certonly --standalone -d dostore.online --preferred-challenges http "
        "--non-interactive --agree-tos --register-unsafely-without-email --http-01-port 80 "
        "--pre-hook 'systemctl stop nginx' --post-hook 'systemctl start nginx'",
        timeout=300,
    )

    if code != 0:
        print("Certbot failed — see output above")
        c.close()
        return 1

    run(
        c,
        "cp -f /etc/letsencrypt/live/dastore.online/fullchain.pem /opt/da-store/docker/ssl/fullchain.pem && "
        "cp -f /etc/letsencrypt/live/dastore.online/privkey.pem /opt/da-store/docker/ssl/privkey.pem && "
        "chmod 644 /opt/da-store/docker/ssl/fullchain.pem && chmod 600 /opt/da-store/docker/ssl/privkey.pem",
    )
    run(
        c,
        "openssl x509 -in /opt/da-store/docker/ssl/fullchain.pem -noout -issuer -subject -dates",
    )

    # Upload updated project nginx + compose
    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
        scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")

    run(c, f"cd {REMOTE} && docker compose up -d --force-recreate frontend")
    run(c, "docker ps --filter name=da-store-frontend --format '{{.Names}} {{.Ports}}'")

    run(c, "curl -sk -o /dev/null -w '%{http_code}' --resolve dostore.online:5468:127.0.0.1 https://dostore.online:5468/")
    run(
        c,
        "echo | openssl s_client -connect 127.0.0.1:5468 -servername dostore.online 2>/dev/null | openssl x509 -noout -issuer -dates",
    )

    # renewal deploy hook copies certs into docker/ssl
    run(c, "mkdir -p /etc/letsencrypt/renewal-hooks/deploy")
    run(
        c,
        r"""cat > /etc/letsencrypt/renewal-hooks/deploy/da-store-copy.sh <<'HOOK'
#!/bin/sh
cp -f /etc/letsencrypt/live/dastore.online/fullchain.pem /opt/da-store/docker/ssl/fullchain.pem
cp -f /etc/letsencrypt/live/dastore.online/privkey.pem /opt/da-store/docker/ssl/privkey.pem
cd /opt/da-store && docker compose restart frontend
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/da-store-copy.sh""",
    )

    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())