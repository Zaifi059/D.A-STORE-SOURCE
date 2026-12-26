import json, os, urllib.request, ssl
import paramiko

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE
base = "https://dastore.online:5468"

def post(path, body):
    req = urllib.request.Request(f"{base}{path}", data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req, context=ctx, timeout=20).read())

tok = post("/api/auth/v1/token?grant_type=password", {"email": "admin@dastore.online", "password": "DaStore#Admin2026!xK9m"})
at, uid = tok["access_token"], tok["user"]["id"]

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=30, allow_agent=False, look_for_keys=False)
_, o, _ = c.exec_command(f"""set -a && source /opt/da-store/.env && set +a
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select id, role from profiles where id='$uid';"
""", timeout=30)
print("db profile:", o.read().decode())

for label, hdr in [
    ("bearer only", {"Authorization": f"Bearer {at}"}),
    ("apikey anon", {"apikey": os.environ.get("ANON", "")}),
]:
    pass

_, o, _ = c.exec_command("grep ^SUPABASE_ANON_KEY= /opt/da-store/.env | cut -d= -f2-", timeout=15)
anon = o.read().decode().strip()

import urllib.parse
url = f"{base}/api/rest/v1/profiles?select=id,role&id=eq.{uid}"
for name, headers in [("jwt+anon", {"Authorization": f"Bearer {at}", "apikey": anon}), ("jwt only", {"Authorization": f"Bearer {at}"})]:
    req = urllib.request.Request(url, headers=headers)
    try:
        r = urllib.request.urlopen(req, context=ctx, timeout=20)
        print(name, r.status, r.read()[:200])
    except Exception as e:
        print(name, e)
c.close()