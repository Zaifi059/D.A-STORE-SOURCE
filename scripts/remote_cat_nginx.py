import os, paramiko
HOST="31.97.215.18"
c=paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(HOST,username="root",password=os.environ["REMOTE_SSH_PASSWORD"],timeout=60,allow_agent=False,look_for_keys=False)
for f in ["/etc/nginx/sites-enabled/dastore.online.conf","/etc/nginx/sites-available/aioulibrary.com.conf"]:
    _,o,_=c.exec_command(f"cat {f} 2>/dev/null",timeout=30)
    print(f"=== {f} ===\n",o.read().decode(errors='replace'))
c.close()