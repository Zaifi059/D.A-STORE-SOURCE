import os
import sys
import paramiko

HOST = "31.97.215.18"
PWD = os.environ["REMOTE_SSH_PASSWORD"]

def run(cmd, timeout=20):
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=30, allow_agent=False, look_for_keys=False)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    chunks = []
    try:
        while True:
            if o.channel.exit_status_ready() and not o.channel.recv_ready():
                break
            if o.channel.recv_ready():
                chunks.append(o.channel.recv(4096))
            else:
                import select
                if o.channel.closed:
                    break
                import time
                time.sleep(0.1)
    except Exception:
        pass
    code = o.channel.recv_exit_status() if o.channel.exit_status_ready() else -1
    out = b"".join(chunks).decode(errors="replace")
    c.close()
    return code, out

cmds = [
    "docker ps --filter name=da-store-frontend --format '{{.Names}} {{.Ports}}'",
    "ufw status 2>&1 | head -8",
    "iptables -L INPUT -n 2>&1 | head -15",
    "test -f /etc/csf/csf.conf && grep -E '^TCP_IN' /etc/csf/csf.conf | head -3 || echo no-csf",
]

for cmd in cmds:
    code, out = run(cmd)
    print(f">>> {cmd}\n{out.strip()}\nexit {code}\n")