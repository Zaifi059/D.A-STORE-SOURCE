#!/usr/bin/env python3
"""Discover host certbot pattern, issue LE cert, deploy TLS frontend."""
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


def run(c, cmd, timeout=180):
    print(f">>> {cmd[:160]}", flush=True)
    _, o, e = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    try:
        out = o.read().decode(errors="replace")
    except Exception as ex:
        print(f"read error: {ex}", flush=True)
        out = ""
    code = o.channel.recv_exit_status()
    if out:
        print(out[-15000:])
    print(f"exit {code}\n", flush=True)
    return code, out


def main():
    if not PASSWORD:
        print("REMOTE_SSH_PASSWORD required", flush=True)
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)

    run(c, f"dig +short {DOMAIN} A; dig +short dostore.online A 2>/dev/null; hostname -I | awk '{{print $1}}'")
    run(c, "ls -la /etc/nginx/sites-enabled/ 2>/dev/null | head -25")
    run(
        c,
        "grep -hE 'ssl_certificate|certbot|letsencrypt|webroot' /etc/nginx/sites-enabled/* /etc/nginx/conf.d/* 2>/dev/null | head -30",
    )
    run(c, "certbot --version 2>/dev/null || true; systemctl is-active certbot.timer 2>/dev/null || true")
    run(c, f"test -d /etc/letsencrypt/live/{DOMAIN} && openssl x509 -in /etc/letsencrypt/live/{DOMAIN}/fullchain.pem -noout -issuer -dates || echo no-existing-le")

    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())