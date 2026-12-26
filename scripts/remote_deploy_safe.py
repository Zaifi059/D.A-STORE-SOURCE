#!/usr/bin/env python3
"""Deploy code + migrations only. Never wipes catalog, orders, or upload files."""
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = os.environ.get("REMOTE_HOST", "31.97.215.18")
REMOTE = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
TAR = ROOT.parent / "da-store-deploy-upload.tar.gz"
EXCLUDE_DIRS = {"node_modules", ".git", ".cursor", "agent-transcripts", "coverage", "dist"}
EXCLUDE_FILES = {".env", "STORE_FLAWS_REPORT.txt"}


def build_tar() -> None:
    import tarfile

    if TAR.exists():
        TAR.unlink()
    with tarfile.open(TAR, "w:gz") as tf:
        for path in ROOT.rglob("*"):
            rel = path.relative_to(ROOT)
            if rel.parts and rel.parts[0] in EXCLUDE_DIRS:
                continue
            if any(p in EXCLUDE_DIRS for p in rel.parts):
                continue
            if path.name in EXCLUDE_FILES:
                continue
            if path.is_file():
                tf.add(path, arcname=str(rel).replace("\\", "/"))


def run(c, cmd: str, timeout: int = 2400) -> int:
    print(">>>", cmd[:120], flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    print(o.read().decode(errors="replace")[-12000:], flush=True)
    code = o.channel.recv_exit_status()
    print("exit", code, flush=True)
    return code


def main() -> int:
    pwd = os.environ.get("REMOTE_SSH_PASSWORD")
    if not pwd:
        print("REMOTE_SSH_PASSWORD required")
        return 1
    build_tar()
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=pwd, timeout=90, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        scp.put(str(TAR), f"{REMOTE}/da-store-deploy.tar.gz")
    if run(c, f"cd {REMOTE} && tar -xzf da-store-deploy.tar.gz && bash ./redeploy.sh") != 0:
        c.close()
        return 1
    if run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate", 600) != 0:
        c.close()
        return 1
    run(
        c,
        "set -a && source /opt/da-store/.env && set +a && "
        "docker exec da-store-postgres psql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -tAc 'select count(*) from products'",
        60,
    )
    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())