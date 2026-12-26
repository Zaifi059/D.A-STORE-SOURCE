import os, re, paramiko
HOST, REMOTE = "31.97.215.18", "/opt/da-store"
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(HOST, username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)

def run(cmd, t=90):
    print(f">>> {cmd[:140]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=t)
    out = o.read().decode(errors="replace")
    print(out[-12000:])
    print(f"exit {o.channel.recv_exit_status()}\n", flush=True)
    return out

html = run("curl -sk https://127.0.0.1:5468/ -H 'Host: dastore.online' | head -40")
run("curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:5468/assets/ 2>&1 || true")
# extract asset js from html
m = re.search(r'src="(/assets/[^"]+\.js)"', html)
if m:
    run(f"curl -sk -o /dev/null -w '%{{http_code}}' https://127.0.0.1:5468{m.group(1)} -H 'Host: dastore.online'")
    run(f"docker exec da-store-frontend sh -c \"grep -oE 'VITE_[A-Z_]+|local-postgres|supabase.co|/rest/v1' /usr/share/nginx/html{m.group(1)} 2>/dev/null | head -20\"")
run("docker logs --tail 40 da-store-api 2>&1")
run("docker exec da-store-api wget -qO- http://127.0.0.1:3000/api/health 2>&1")
run("docker exec da-store-frontend wget -qO- http://api:3000/api/health 2>&1")
run("docker exec da-store-frontend wget -qS -O /dev/null http://api:3000/rest/v1/products 2>&1 | head -15")
run("curl -sk 'https://127.0.0.1:5468/api/rest/v1/products?select=id,name&limit=2' -H 'Host: dastore.online' -H 'apikey: local-postgres-docker' -H 'Authorization: Bearer local-postgres-docker' 2>&1 | head -20")
run(f"docker exec da-store-postgres psql -U dostore -d dostore -t -c \"select count(*) from products where is_active=true\" 2>&1")
c.close()