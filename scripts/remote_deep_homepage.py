#!/usr/bin/env python3
import os, re, subprocess, sys
from pathlib import Path

import paramiko

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")


def run(c, cmd, timeout=120):
    print(f"\n>>> {cmd}\n", flush=True)
    _, o, e = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    err = e.read().decode(errors="replace")
    code = o.channel.recv_exit_status()
    print(out)
    if err:
        print("STDERR:", err[:2000])
    print(f"--- exit {code} ---")
    return code, out


def main():
    if not PWD:
        print("REMOTE_SSH_PASSWORD required")
        return 1

    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)

    run(c, f"curl -sk https://127.0.0.1:5468/ -H 'Host: dastore.online' -o /tmp/home.html && wc -c /tmp/home.html")
    run(c, "grep -oE 'src=\"[^\"]+\"|href=\"/assets/[^\"]+\"' /tmp/home.html")

    run(
        c,
        """JS=$(grep -oE '/assets/index-[^"]+\\.js' /tmp/home.html | head -1)
for u in $JS $(grep -oE '/assets/[^"]+\\.(js|css)' /tmp/home.html); do
  code=$(curl -sk -o /dev/null -w '%{http_code}:%{size_download}' "https://127.0.0.1:5468$u" -H 'Host: dastore.online')
  echo "$u -> $code"
done
echo "main js head:"; curl -sk "https://127.0.0.1:5468$JS" -H 'Host: dastore.online' | head -c 120
echo
echo "main js size:"; curl -sk "https://127.0.0.1:5468$JS" -H 'Host: dastore.online' | wc -c
""",
    )

    run(
        c,
        f"""set -a && source {REMOTE}/.env && set +a
echo "SUPABASE_ANON_KEY len=${{SUPABASE_ANON_KEY:+set}} chars=$(echo -n "$SUPABASE_ANON_KEY" | wc -c)"
echo "JWT_SECRET len=$(echo -n "$JWT_SECRET" | wc -c)"
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=id,name&is_active=eq.true&limit=3" \\
  -H 'Host: dastore.online' -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" | head -c 500
echo
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=id,name&limit=1" \\
  -H 'Host: dastore.online' -H 'apikey: local-postgres-docker' -H 'Authorization: Bearer local-postgres-docker' | head -c 200
echo
""",
    )

    run(
        c,
        """JS=$(grep -oE '/assets/index-[^"]+\\.js' /tmp/home.html | head -1)
docker exec da-store-frontend sh -c "ls -la /usr/share/nginx/html$JS 2>&1; wc -c /usr/share/nginx/html$JS"
docker exec da-store-frontend sh -c "grep -oE '/api[^\\\"'\\'' ]{0,30}|rest/v1|local-postgres|eyJhbG[A-Za-z0-9._-]{20,80}' /usr/share/nginx/html$JS 2>/dev/null | sort -u | head -25"
""",
    )

    run(c, "docker logs --tail 30 da-store-postgrest 2>&1")
    run(c, "docker exec da-store-frontend sh -c 'tail -50 /var/log/nginx/access.log 2>/dev/null || cat /dev/stdout' 2>&1 | head -5")
    run(c, "docker exec da-store-frontend wget -qO- http://127.0.0.1/api/rest/v1/ 2>&1 | head -5 || docker exec da-store-frontend sh -c 'wget -qO- https://127.0.0.1/api/health --no-check-certificate 2>&1'")

    c.close()

    print("\n=== LOCAL remote_bundle_check ===")
    subprocess.run([sys.executable, str(ROOT / "scripts/remote_bundle_check.py")], env={**os.environ, "REMOTE_SSH_PASSWORD": PWD})

    print("\n=== LOCAL remote_homepage_diag ===")
    subprocess.run([sys.executable, str(ROOT / "scripts/remote_homepage_diag.py")], env={**os.environ, "REMOTE_SSH_PASSWORD": PWD})

    return 0


if __name__ == "__main__":
    sys.exit(main())