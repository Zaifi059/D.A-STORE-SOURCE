import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
for cmd in [
    "curl -sk -o /dev/null -w 'Root %{http_code} %{size_download}\\n' https://dastore.online:5468/assets/Root-BXmY53pt.js",
    'docker exec da-store-frontend grep -o "Root-BXmY53pt" /usr/share/nginx/html/assets/index-DbEPg0TF.js | head -1',
    "docker exec da-store-frontend sh -c 'grep -o \"Must be a valid HTTP[^\"]*\" /usr/share/nginx/html/assets/index-DbEPg0TF.js | head -3'",
    "docker exec da-store-frontend sh -c 'grep -o \"./assets/Root-[^\"]*\" /usr/share/nginx/html/assets/index-DbEPg0TF.js | head -3'",
]:
    _, o, _ = c.exec_command(cmd, timeout=30)
    print(cmd)
    print(o.read().decode(errors="replace"))
c.close()