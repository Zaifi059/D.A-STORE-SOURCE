#!/usr/bin/env python3
import os
import paramiko

PWD = os.environ.get("REMOTE_SSH_PASSWORD")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)
cmd = r"""
JS=$(curl -sk https://127.0.0.1:5468/pos -H 'Host: dastore.online' | grep -oE '/assets/index-[^"]+\.js' | head -1)
echo "bundle=$JS"
docker exec da-store-frontend sh -c "grep -oE 'Advance applied|Later payments|Total paid' /usr/share/nginx/html$JS | sort -u"
curl -sk -o /dev/null -w "pos_http=%{http_code}\n" https://127.0.0.1:5468/pos -H 'Host: dastore.online'
"""
_, o, _ = c.exec_command(cmd, get_pty=True)
print(o.read().decode(errors="replace"))
c.close()