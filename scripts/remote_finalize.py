import os
from pathlib import Path

import paramiko
from scp import SCPClient

PASSWORD = os.environ["REMOTE_SSH_PASSWORD"]
ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"


def run(c, cmd):
    print(">>>", cmd[:100])
    _, o, _ = c.exec_command(cmd, get_pty=True)
    out = o.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    print(out[-6000:])
    return code


def main():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        scp.put(
            str(ROOT / "supabase/migrations/20261222150000_round2_remaining_flaws.sql"),
            f"{REMOTE}/supabase/migrations/20261222150000_round2_remaining_flaws.sql",
        )
    run(c, f"grep -q '^HTTP_PORT=' {REMOTE}/.env || echo 'HTTP_PORT=18080' >> {REMOTE}/.env")
    run(c, f"grep -q '^HTTPS_PORT=' {REMOTE}/.env || echo 'HTTPS_PORT=18443' >> {REMOTE}/.env")
    run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate")
    run(c, f"cd {REMOTE} && docker compose up -d")
    run(c, "docker ps --filter name=da-store --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'")
    run(c, "curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:18443/ || echo fail")
    c.close()


if __name__ == "__main__":
    main()