import os, re, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
_, o, _ = c.exec_command("""
JS=/usr/share/nginx/html/assets/index-DbEPg0TF.js
docker exec da-store-frontend sh -c "grep -oE '/assets/[^\\\"'\\'' ]+\\.js' $JS | sort -u"
echo '--- chunks on disk ---'
docker exec da-store-frontend ls -la /usr/share/nginx/html/assets/
""", get_pty=True, timeout=60)
out = o.read().decode(errors="replace")
print(out)
chunks = re.findall(r"/assets/[\w.-]+\.js", out)
for ch in sorted(set(chunks)):
    _, o2, _ = c.exec_command(f"curl -sk -o /dev/null -w '{ch} %{{http_code}} %{{size_download}}\\n' https://127.0.0.1:5468{ch} -H 'Host: dastore.online'", timeout=30)
    print(o2.read().decode())
c.close()