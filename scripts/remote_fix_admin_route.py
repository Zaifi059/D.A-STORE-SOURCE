import os, sys, json, ssl, urllib.request
from pathlib import Path
import paramiko
from scp import SCPClient

ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ["REMOTE_SSH_PASSWORD"]
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE


def run(c, cmd, timeout=180):
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    o.channel.settimeout(timeout)
    out = o.read().decode(errors="replace")
    print(out[-8000:])
    return out


c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PWD, timeout=45, allow_agent=False, look_for_keys=False)
with SCPClient(c.get_transport()) as scp:
    scp.put(str(ROOT / "supabase/migrations/20261222220000_fix_auth_uid_postgrest.sql"), "/opt/da-store/supabase/migrations/20261222220000_fix_auth_uid_postgrest.sql")

run(c, "cd /opt/da-store && docker compose run --rm api npm run migrate")
run(c, "cd /opt/da-store && docker compose restart postgrest")

# verify
body = json.dumps({"email": "admin@dastore.online", "password": "DaStore#Admin2026!xK9m"}).encode()
req = urllib.request.Request("https://dastore.online:5468/api/auth/v1/token?grant_type=password", data=body, method="POST", headers={"Content-Type": "application/json"})
tok = json.loads(urllib.request.urlopen(req, context=ctx, timeout=30).read())
uid = tok["user"]["id"]
at = tok["access_token"]
_, o, _ = c.exec_command("grep ^SUPABASE_ANON_KEY= /opt/da-store/.env | cut -d= -f2-", timeout=15)
anon = o.read().decode().strip()
prof_req = urllib.request.Request(
    f"https://dastore.online:5468/api/rest/v1/profiles?select=role,full_name&id=eq.{uid}",
    headers={"Authorization": f"Bearer {at}", "apikey": anon},
)
prof = urllib.request.urlopen(prof_req, context=ctx, timeout=30).read().decode()
print("PROFILE RESPONSE:", prof)
c.close()