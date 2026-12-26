import os, paramiko
PWD = os.environ["REMOTE_SSH_PASSWORD"]
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PWD, timeout=45, allow_agent=False, look_for_keys=False)

def run(cmd, t=90):
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=t)
    o.channel.settimeout(t)
    out = o.read().decode(errors="replace")
    print(">>>", cmd[:100])
    print(out[-4000:])
    return out

run("curl -sk -o /dev/null -w 'admin:%{http_code} type:%{content_type}\\n' https://127.0.0.1:5468/admin -H 'Host: dastore.online'")
run("curl -sk https://127.0.0.1:5468/admin -H 'Host: dastore.online' | grep -oE 'index-[^\"]+\\.js|/admin' | head -5")
run("docker exec da-store-frontend grep -rl '/admin' /usr/share/nginx/html/assets/Root-*.js 2>/dev/null | head -1")
run("""bash -lc 'set -a && source /opt/da-store/.env && set +a
TOK=$(curl -sk -X POST "https://127.0.0.1:5468/api/auth/v1/token?grant_type=password" -H "Host: dastore.online" -H "Content-Type: application/json" -d "{\"email\":\"admin@dastore.online\",\"password\":\"DaStore#Admin2026!xK9m\"}" | python3 -c "import sys,json; print(json.load(sys.stdin).get(\"access_token\",\"\"))")
echo token_len=${#TOK}
curl -sk "https://127.0.0.1:5468/api/rest/v1/profiles?select=id,role,full_name&id=eq.e517dfe9-881e-4491-a94e-0fa78f703d7a" -H "Host: dastore.online" -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $TOK"
echo
curl -sk https://127.0.0.1:5468/api/auth/v1/user -H "Host: dastore.online" -H "Authorization: Bearer $TOK" | head -c 250
echo
'""")
c.close()