import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
script = r"""
set -a && source /opt/da-store/.env && set +a
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d auth.users" 2>&1
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select p.id, p.role, p.full_name, u.email from public.profiles p left join auth.users u on u.id=p.id where p.role='admin' order by p.created_at;" 2>&1
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select id, email from auth.users order by created_at limit 20;" 2>&1
curl -sk -o /dev/null -w 'login:%{http_code}\n' https://127.0.0.1:5468/login -H 'Host: dastore.online'
curl -sk -o /dev/null -w 'admin:%{http_code}\n' https://127.0.0.1:5468/admin -H 'Host: dastore.online'
"""
_, o, _ = c.exec_command(script, get_pty=True, timeout=90)
print(o.read().decode(errors="replace"))
c.close()