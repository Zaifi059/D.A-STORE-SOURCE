#!/usr/bin/env python3
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST, REMOTE = "31.97.215.18", "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")
FILES = [
    "src/lib/storage.js",
    "src/lib/storage.test.js",
    "src/components/ProductImage.jsx",
    "src/components/admin/ProductForm.jsx",
    "src/components/admin/ProductManager.jsx",
    "src/hooks/useProducts.js",
    "supabase/migrations/20261226143000_fix_product_image_public_urls.sql",
]


def main() -> int:
    if not PWD:
        print("REMOTE_SSH_PASSWORD required")
        return 1
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=90, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        for rel in FILES:
            scp.put(str(ROOT / rel), f"{REMOTE}/{rel}")
    for cmd in (
        f"cd {REMOTE} && docker compose run --rm api npm run migrate",
        f"cd {REMOTE} && docker compose build --no-cache frontend && docker compose up -d --force-recreate frontend",
    ):
        print(">>>", cmd)
        _, o, _ = c.exec_command(cmd, get_pty=True, timeout=1800)
        out = o.read().decode(errors="replace")
        print(out[-10000:])
        code = o.channel.recv_exit_status()
        print("exit", code)
        if code != 0:
            c.close()
            return code
    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())