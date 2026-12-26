import os
from pathlib import Path

import paramiko
from scp import SCPClient

PASSWORD = os.environ["REMOTE_SSH_PASSWORD"]
ROOT = Path(__file__).resolve().parents[1]
REMOTE = "/opt/da-store"


def run(c, cmd):
    print(">>>", cmd[:90])
    _, o, _ = c.exec_command(cmd, get_pty=True)
    out = o.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    print(out[-8000:])
    return code


def main():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect("31.97.215.18", username="root", password=PASSWORD, timeout=60, allow_agent=False, look_for_keys=False)
    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")
        scp.put(
            str(ROOT / "supabase/migrations/20261222120000_fix_plan_steps_1_4_9_11.sql"),
            f"{REMOTE}/supabase/migrations/20261222120000_fix_plan_steps_1_4_9_11.sql",
        )
    run(c, f"grep -E 'HTTP_PORT|5443' {REMOTE}/docker-compose.yml | head -3")
    run(c, f"cd {REMOTE} && docker compose run --rm api npm run migrate")
    run(c, f"cd {REMOTE} && docker compose up -d --build frontend")
    run(c, "docker ps --filter name=da-store")
    run(c, "docker port da-store-frontend")
    run(c, "curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:5443/ || echo curl_fail")
    c.close()


if __name__ == "__main__":
    main()