import os, paramiko
DOMAIN = "dastore.online"
f = "/etc/nginx/sites-enabled/dastore.online.conf"
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)

script = rf"""
set -e
certbot install --cert-name {DOMAIN} --nginx --non-interactive 2>&1 || true
# Ensure LE paths if panel paths remain
sed -i 's|/etc/nginx/ssl-certificates/dastore.online.crt|/etc/letsencrypt/live/{DOMAIN}/fullchain.pem|g' {f}
sed -i 's|/etc/nginx/ssl-certificates/dastore.online.key|/etc/letsencrypt/live/{DOMAIN}/privkey.pem|g' {f}
grep -q 'options-ssl-nginx.conf' {f} || sed -i '/fullchain.pem/a \    include /etc/letsencrypt/options-ssl-nginx.conf;\n    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;' {f}
sed -i 's|proxy_pass http://127.0.0.1:5468/|proxy_pass https://127.0.0.1:5468/|g' {f}
grep -q proxy_ssl_verify {f} || sed -i '/proxy_pass https:\/\/127.0.0.1:5468/i \    proxy_ssl_server_name on;\n    proxy_ssl_verify off;' {f}
nginx -t && systemctl reload nginx
grep ssl_certificate {f} | head -4
curl -sS -o /dev/null -w '%{{http_code}}' https://127.0.0.1/ -H 'Host: {DOMAIN}' --resolve {DOMAIN}:443:127.0.0.1 -k
"""
_, o, e = c.exec_command(script, get_pty=True, timeout=120)
print(o.read().decode(errors="replace"))
c.close()