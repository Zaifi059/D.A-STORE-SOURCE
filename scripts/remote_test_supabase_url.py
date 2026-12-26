import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
cmd = r"""JS=/assets/index-DbEPg0TF.js
docker exec da-store-frontend sh -c "grep -o 'Invalid [^\"]*' /usr/share/nginx/html$JS | head -5; grep -c 'Must be a valid HTTP' /usr/share/nginx/html$JS || true"
curl -sk https://127.0.0.1:5468/sw.js -H 'Host: dastore.online' | head -15
curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:5468/assets/index-DbEPg0TF.js -H 'Host: dastore.online'
# external via domain
curl -sk https://dastore.online:5468/ | grep -oE '/assets/index-[^\"]+\.js'
curl -sk -o /dev/null -w 'ext-js:%{http_code} size:%{size_download}\n' https://dastore.online:5468/assets/index-DbEPg0TF.js
"""
_, o, _ = c.exec_command(cmd, get_pty=True, timeout=60)
print(o.read().decode(errors="replace"))
c.close()