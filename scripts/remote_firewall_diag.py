import os
import subprocess
import paramiko

HOST = "31.97.215.18"
PWD = os.environ["REMOTE_SSH_PASSWORD"]

def run_ssh(cmd, timeout=90):
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=45, allow_agent=False, look_for_keys=False)
    print(f">>> {cmd[:140]}", flush=True)
    _, o, e = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    if out:
        print(out[-15000:])
    print(f"exit {code}\n", flush=True)
    c.close()
    return code, out

cmds = [
    "docker ps --filter name=da-store-frontend --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'",
    "ss -tlnp | grep 5468 || netstat -tlnp 2>/dev/null | grep 5468",
    "curl -vk --connect-timeout 10 https://127.0.0.1:5468/ 2>&1 | tail -25",
    "curl -vk --connect-timeout 10 https://31.97.215.18:5468/ 2>&1 | tail -25",
    "ufw status verbose 2>&1 || true",
    "iptables -L INPUT -n -v --line-numbers 2>&1 | head -40",
    "iptables -L -n | grep -E '5468|REJECT|DROP' | head -20 || true",
    "which csf 2>/dev/null && csf -g 5468 2>&1 || true",
    "test -f /etc/csf/csf.conf && grep -E '^TCP_IN|^TCP6_IN' /etc/csf/csf.conf | head -5 || true",
    "docker port da-store-frontend",
]
for c in cmds:
    run_ssh(c)

print("=== LOCAL curl from this machine ===", flush=True)
r = subprocess.run(
    ["curl.exe", "-vk", "--connect-timeout", "15", f"https://{HOST}:5468/"],
    capture_output=True,
    text=True,
    timeout=30,
)
print(r.stdout[-4000:])
print(r.stderr[-4000:])
print("local exit", r.returncode)