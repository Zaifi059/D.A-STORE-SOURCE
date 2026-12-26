import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
for cmd in [
    'grep -oE "/api|supabase\\.co|local-postgres|true" /opt/da-store/.env 2>/dev/null; cat /opt/da-store/.env | grep VITE',
    'docker exec da-store-postgres psql -U dastore -d dastore -t -c "select count(*) from products where is_active"',
    'docker exec da-store-frontend sh -c "strings /usr/share/nginx/html/assets/index-B7XQbYAc.js | grep -E \"^/api|local-postgres|useLocal\" | head -10"',
]:
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=60)
    print(">>>", cmd[:80])
    print(o.read().decode(errors="replace"))
c.close()