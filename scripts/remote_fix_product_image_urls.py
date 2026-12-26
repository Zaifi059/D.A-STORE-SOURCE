#!/usr/bin/env python3
"""Mirror product images into site storage and set absolute URLs."""
import os
import sys
from pathlib import Path

import paramiko
from scp import SCPClient

HOST = "31.97.215.18"
REMOTE = "/opt/da-store"
ORIGIN = "https://dastore.online:5468"
ROOT = Path(__file__).resolve().parents[1]
PWD = os.environ.get("REMOTE_SSH_PASSWORD")


def run(c, cmd, timeout=300):
    print(f">>> {cmd[:160]}", flush=True)
    _, o, _ = c.exec_command(cmd, get_pty=True, timeout=timeout)
    out = o.read().decode(errors="replace")
    print(out[-20000:])
    print(f"exit {o.channel.recv_exit_status()}\n", flush=True)
    return out


def main():
    if not PWD:
        return 1
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username="root", password=PWD, timeout=60, allow_agent=False, look_for_keys=False)

    with SCPClient(c.get_transport()) as scp:
        scp.put(str(ROOT / "docker/nginx/conf.d/default.conf"), f"{REMOTE}/docker/nginx/conf.d/default.conf")
        scp.put(str(ROOT / "docker-compose.yml"), f"{REMOTE}/docker-compose.yml")

    fix_sh = f"""#!/bin/bash
set -euo pipefail
cd {REMOTE}
set -a && source .env && set +a
BUCKET=product-images
mkdir -p /tmp/da-img-fix
docker exec da-store-api mkdir -p /data/uploads/$BUCKET

docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<'SQL'
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;
SQL

while IFS='|' read -r id src; do
  [ -z "$id" ] && continue
  fname="${{id}}.jpg"
  dest="/data/uploads/$BUCKET/$fname"
  if [ -n "$src" ] && [ "$src" != "null" ]; then
    curl -fsSL "$src" -o "/tmp/da-img-fix/$fname" || continue
    docker cp "/tmp/da-img-fix/$fname" "da-store-api:$dest"
  fi
  abs="{ORIGIN}/storage/v1/object/public/$BUCKET/$fname"
  docker exec -i da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
update public.products set image_url = '$abs', image_path = '$fname' where id = '$id';
delete from public.product_images where product_id = '$id';
insert into public.product_images (product_id, image_url, image_path, position)
values ('$id', '$abs', '$fname', 0);
SQL
done < <(docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F'|' -c "select id, coalesce(image_url,'') from products order by created_at;")

docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
update public.products
set image_url = '{ORIGIN}' || image_url
where image_url like '/%';
update public.product_images
set image_url = '{ORIGIN}' || image_url
where image_url like '/%';
update public.categories
set image_url = '{ORIGIN}' || image_url
where image_url like '/%';
update public.hero_offers
set image_url = '{ORIGIN}' || image_url
where image_url like '/%';
SQL

docker compose up -d --force-recreate frontend
"""
    # upload and run script
    sftp = c.open_sftp()
    with sftp.file("/tmp/fix_da_images.sh", "w") as f:
        f.write(fix_sh)
    sftp.close()
    run(c, "chmod +x /tmp/fix_da_images.sh && /tmp/fix_da_images.sh", timeout=600)

    run(
        c,
        f"""set -a && source {REMOTE}/.env && set +a
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=name,image_url,product_images(image_url)&is_active=eq.true&limit=3" \\
  -H 'Host: dastore.online' -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY"
PID=$(docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "select id from products limit 1")
curl -sk -o /dev/null -w "img_http:%{{http_code}} type:%{{content_type}}\\n" "https://127.0.0.1:5468/storage/v1/object/public/product-images/${{PID}}.jpg" -H 'Host: dastore.online'
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select count(*) filter (where image_url ~ '^https://dastore.online:5468/storage/') as site_urls, count(*) as total from products;"
""",
    )
    c.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())