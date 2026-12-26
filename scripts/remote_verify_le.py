import os, paramiko
HOST="31.97.215.18"
REMOTE="/opt/da-store"
DOMAIN="dastore.online"
c=paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(HOST,username="root",password=os.environ["REMOTE_SSH_PASSWORD"],timeout=60,allow_agent=False,look_for_keys=False)
cmds=[
    f"grep ssl_certificate /etc/nginx/sites-enabled/dastore.online.conf | head -4",
    f"wc -c /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh; head -5 /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh",
    "systemctl is-active certbot.timer",
]
for cmd in cmds:
    _,o,_=c.exec_command(cmd,timeout=30)
    print(o.read().decode(errors='replace'))
hook = f"""#!/bin/sh
set -e
cp -fL /etc/letsencrypt/live/{DOMAIN}/fullchain.pem {REMOTE}/docker/ssl/fullchain.pem
cp -fL /etc/letsencrypt/live/{DOMAIN}/privkey.pem {REMOTE}/docker/ssl/privkey.pem
chmod 644 {REMOTE}/docker/ssl/fullchain.pem
chmod 600 {REMOTE}/docker/ssl/privkey.pem
cd {REMOTE} && docker compose restart frontend
"""
sftp=c.open_sftp()
with sftp.file("/etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh","w") as f:
    f.write(hook)
sftp.close()
_,o,_=c.exec_command("chmod +x /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh",timeout=15)
o.read()
c.close()
print("hook rewritten ok")