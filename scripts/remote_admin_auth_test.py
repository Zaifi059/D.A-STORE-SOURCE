import json, os, urllib.request, ssl
import paramiko

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE
HOST = "dastore.online"
PORT = 5468

def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", "Host": HOST})
    with urllib.request.urlopen(req, context=ctx, timeout=20) as r:
        return json.loads(r.read().decode())

def get(url, headers):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, context=ctx, timeout=20) as r:
        return r.read().decode(), r.status

base = f"https://{HOST}:{PORT}"
tok = post(f"{base}/api/auth/v1/token?grant_type=password", {"email": "admin@dastore.online", "password": "DaStore#Admin2026!xK9m"})
print("token keys", tok.keys())
uid = tok["user"]["id"]
at = tok["access_token"]

# get anon from server .env
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=30, allow_agent=False, look_for_keys=False)
_, o, _ = c.exec_command("grep ^SUPABASE_ANON_KEY= /opt/da-store/.env | cut -d= -f2-", timeout=15)
anon = o.read().decode().strip()
c.close()

prof_url = f"{base}/api/rest/v1/profiles?select=id,role,full_name&id=eq.{uid}"
body, status = get(prof_url, {"Host": HOST, "apikey": anon, "Authorization": f"Bearer {at}"})
print("profile", status, body[:300])

# what supabase getUser expects
body2, st2 = get(f"{base}/api/auth/v1/user", {"Host": HOST, "Authorization": f"Bearer {at}"})
print("auth user", st2, body2[:200])