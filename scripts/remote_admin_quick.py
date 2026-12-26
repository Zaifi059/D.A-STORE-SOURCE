import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=30, allow_agent=False, look_for_keys=False)
cmds = [
    "set -a && source /opt/da-store/.env && set +a && docker exec da-store-postgres psql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -c \"select p.role, u.email from profiles p left join auth.users u on u.id=p.id where p.role in ('admin','cashier') order by p.role;\"",
    "docker exec da-store-postgres psql -U dostore -d dostore -c 'select count(*) from auth.users' 2>&1 | tail -3",
    "curl -sk -o /dev/null -w 'login:%{http_code} admin:%{http_code}\\n' https://127.0.0.1:5468/login https://127.0.0.1:5468/admin -H 'Host: dastore.online'",
]
for cmd in cmds:
    _, o, _ = c.exec_command(cmd, timeout=25)
    o.channel.settimeout(25)
    print(">>>", cmd[:70])
    print(o.read().decode(errors="replace"))
c.close()