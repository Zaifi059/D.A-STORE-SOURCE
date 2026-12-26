#!/usr/bin/env python3
"""Upload project and finalize Docker deploy on port 5468 (no volume delete)."""
import os
import secrets
import tarfile
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = os.environ.get("REMOTE_HOST", "31.97.215.18")
USER = os.environ.get("REMOTE_USER", "root")
PASSWORD = os.environ.get("REMOTE_SSH_PASSWORD")
ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"
TAR = ROOT.parent / "da-store-deploy-upload.tar.gz"

EXCLUDE_DIRS = {"node_modules", ".git", ".cursor", "agent-transcripts", "coverage", "dist"}
EXCLUDE_FILES = {".env", "STORE_FLAWS_REPORT.txt"}


def log(msg: str) -> None:
    print(msg, flush=True)


def build_tar() -> None:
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
    log(f"packed {TAR} ({TAR.stat().st_size} bytes)")


def run(c, cmd: str) -> tuple[int, str]:
    log(f">>> {cmd[:120]}")
    _, stdout, _ = c.exec_command(cmd, get_pty=True)
    out = stdout.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    if out.strip():
        log(out[-15000:] if len(out) > 15000 else out)
    log(f"exit {code}")
    return code, out


def ensure_env(c) -> None:
    """Preserve POSTGRES_PASSWORD if .env exists; set Docker-only vars."""
    code, out = run(c, f"test -f {REMOTE}/.env && echo yes || echo no")
    if "yes" in out:
        run(
            c,
            f"grep -v '^VITE_SUPABASE' {REMOTE}/.env | grep -v '^HTTPS_PORT=' | "
            f"grep -v '^VITE_USE_LOCAL_POSTGRES=' | grep -v '^VITE_API_URL=' > {REMOTE}/.env.tmp "
            f"&& mv {REMOTE}/.env.tmp {REMOTE}/.env",
        )
    else:
        pg = secrets.token_urlsafe(24)
        jwt = secrets.token_urlsafe(32)
        run(
            c,
            f"cat > {REMOTE}/.env <<'EOF'\n"
            f"POSTGRES_USER=dastore\nPOSTGRES_PASSWORD={pg}\nPOSTGRES_DB=dastore\n"
            f"JWT_SECRET={jwt}\nEOF",
        )
    run(c, f"grep -q '^VITE_API_URL=' {REMOTE}/.env || echo 'VITE_API_URL=/api' >> {REMOTE}/.env")
    run(c, f"grep -q '^VITE_USE_LOCAL_POSTGRES=' {REMOTE}/.env || echo 'VITE_USE_LOCAL_POSTGRES=true' >> {REMOTE}/.env")
    run(c, f"grep -q '^HTTPS_PORT=' {REMOTE}/.env || echo 'HTTPS_PORT=5468' >> {REMOTE}/.env")
    run(c, f"sed -i 's/^HTTPS_PORT=.*/HTTPS_PORT=5468/' {REMOTE}/.env")


def main() -> int:
    if not PASSWORD:
        log("REMOTE_SSH_PASSWORD required")
        return 1

    build_tar()
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PASSWORD, timeout=90, allow_agent=False, look_for_keys=False)
    log("SSH connected")

    run(c, f"mkdir -p {REMOTE}")
    with SCPClient(c.get_transport()) as scp:
        scp.put(str(TAR), f"{REMOTE}/da-store-deploy.tar.gz")
    log("SCP upload OK")

    code, _ = run(
        c,
        f"cd {REMOTE} && tar -xzf da-store-deploy.tar.gz && "
        "chmod +x setup-first-deploy.sh redeploy.sh docker/ssl/generate-self-signed.sh",
    )
    if code != 0:
        return 1

    ensure_env(c)
    code, _ = run(c, f"cd {REMOTE} && bash ./setup-first-deploy.sh")
    if code != 0:
        log("setup-first-deploy returned non-zero; attempting compose up anyway")
        run(c, f"cd {REMOTE} && docker compose up -d --build")

    run(c, "docker ps --filter name=da-store --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'")
    run(c, "docker volume inspect da_store_pgdata --format '{{.Name}} mount={{.Mountpoint}}'")
    code_curl, curl_out = run(c, "curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:5468/")
    run(c, "curl -sk -I https://127.0.0.1:5468/ | head -5")
    external_code, _ = run(c, f"curl -sk -o /dev/null -w '%{{http_code}}' https://{HOST}:5468/ || echo fail")

    c.close()
    log(f"local curl 5468: {curl_out.strip()}")
    log(f"FINAL URL: https://{HOST}:5468/")
    ok = code_curl == 0 and "200" in str(curl_out)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())