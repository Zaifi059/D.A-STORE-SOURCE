#!/usr/bin/env python3
"""One-off remote deploy helper (credentials via env REMOTE_SSH_PASSWORD)."""
import os
import secrets
import stat
import subprocess
import sys
import tarfile
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = os.environ.get("REMOTE_HOST", "31.97.215.18")
USER = os.environ.get("REMOTE_USER", "root")
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
ROOT = Path(__file__).resolve().parents[1]
REMOTE_DIR = "/opt/da-store"
TAR_PATH = ROOT.parent / "da-store-deploy-upload.tar.gz"

EXCLUDE_DIRS = {"node_modules", ".git", ".cursor", "agent-transcripts", "coverage", "dist"}
EXCLUDE_FILES = {".env", "STORE_FLAWS_REPORT.txt"}


def log(msg: str) -> None:
    print(msg, flush=True)


def build_tar() -> Path:
    log(f"STEP pack: building {TAR_PATH}")
    if TAR_PATH.exists():
        TAR_PATH.unlink()
    with tarfile.open(TAR_PATH, "w:gz") as tf:
        for path in ROOT.rglob("*"):
            rel = path.relative_to(ROOT)
            parts = rel.parts
            if parts and parts[0] in EXCLUDE_DIRS:
                continue
            if any(p in EXCLUDE_DIRS for p in parts):
                continue
            if path.name in EXCLUDE_FILES:
                continue
            if path.suffix in {".dump"} or path.name.endswith(".sql.gz"):
                continue
            if path.is_file():
                tf.add(path, arcname=str(rel).replace("\\", "/"))
    log(f"STEP pack: OK size={TAR_PATH.stat().st_size}")
    return TAR_PATH


def ssh_run(client: paramiko.SSHClient, cmd: str, label: str) -> tuple[int, str, str]:
    log(f"STEP {label}: {cmd[:120]}...")
    stdin, stdout, stderr = client.exec_command(cmd, get_pty=True)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    if out.strip():
        log(out[-8000:] if len(out) > 8000 else out)
    if err.strip():
        log("STDERR: " + (err[-4000:] if len(err) > 4000 else err))
    log(f"STEP {label}: exit {code}")
    return code, out, err


def main() -> int:
    if not PASSWORD:
        log("REMOTE_SSH_PASSWORD env required")
        return 1

    tar_path = build_tar()

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    log(f"STEP ssh: connecting to {USER}@{HOST}")
    try:
        client.connect(HOST, username=USER, password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)
    except Exception as e:
        log(f"STEP ssh: FAILED {e}")
        return 1
    log("STEP ssh: OK")

    code, out, _ = ssh_run(client, "cat /etc/os-release | head -5; uname -a", "detect_os")
    if code != 0:
        return 1

    install_docker = r"""
set -e
if command -v docker >/dev/null 2>&1; then
  echo "docker already installed: $(docker --version)"
else
  if [ -f /etc/os-release ]; then . /etc/os-release; fi
  if command -v apt-get >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y
    apt-get install -y ca-certificates curl openssl gnupg
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/${ID:-ubuntu}/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${ID:-ubuntu} ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -y
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    systemctl enable --now docker
  elif command -v yum >/dev/null 2>&1; then
    yum install -y yum-utils openssl
    yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo || true
    yum install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin openssl
    systemctl enable --now docker
  else
    echo "Unsupported package manager"; exit 1
  fi
fi
docker compose version || docker-compose version
command -v openssl
"""
    code, _, err = ssh_run(client, install_docker, "install_docker_openssl")
    if code != 0:
        return 1

    ssh_run(client, f"mkdir -p {REMOTE_DIR}", "mkdir")
    log("STEP scp: uploading tarball")
    with SCPClient(client.get_transport()) as scp:
        scp.put(str(tar_path), f"{REMOTE_DIR}/da-store-deploy.tar.gz")
    log("STEP scp: OK")

    extract = f"""
set -e
cd {REMOTE_DIR}
tar -xzf da-store-deploy.tar.gz
chmod +x setup-first-deploy.sh redeploy.sh docker/ssl/generate-self-signed.sh 2>/dev/null || true
ls -la setup-first-deploy.sh docker-compose.yml Dockerfile
"""
    code, _, _ = ssh_run(client, extract, "extract")
    if code != 0:
        return 1

    pg_pass = secrets.token_urlsafe(24)
    jwt = secrets.token_urlsafe(32)
    env_content = f"""POSTGRES_USER=dastore
POSTGRES_PASSWORD={pg_pass}
POSTGRES_DB=dastore
JWT_SECRET={jwt}
VITE_API_URL=/api
VITE_SUPABASE_URL=https://31.97.215.18/api
VITE_SUPABASE_ANON_KEY=docker-deploy-placeholder
"""
    sftp = client.open_sftp()
    with sftp.file(f"{REMOTE_DIR}/.env", "w") as f:
        f.write(env_content)
    sftp.close()
    log("STEP env: wrote .env with generated secrets (not printed)")

    code, out, err = ssh_run(
        client,
        f"cd {REMOTE_DIR} && bash ./setup-first-deploy.sh 2>&1",
        "setup_first_deploy",
    )
    if code != 0:
        log("setup-first-deploy FAILED")
        return 1

    code, out, _ = ssh_run(client, "docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'", "docker_ps")
    client.close()
    return 0 if code == 0 else 1


if __name__ == "__main__":
    sys.exit(main())