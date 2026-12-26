import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
_, o, _ = c.exec_command(r"""
set -a && source /opt/da-store/.env && set +a
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT 'products_bad' as k, count(*) FROM products WHERE image_url IS NOT NULL AND image_url !~ '^https?://';
SELECT 'products_sample' as k, left(image_url,90) FROM products LIMIT 3;
SELECT count(*) as img_rows FROM product_images;
SELECT id, left(image_url,100) FROM product_images LIMIT 5;
SELECT name, left(image_url,80) FROM categories WHERE image_url IS NOT NULL LIMIT 6;
"
docker volume inspect da_store_uploads 2>/dev/null | head -5
docker exec da-store-api ls -la /data/uploads 2>/dev/null | head -10
curl -sk -o /dev/null -w 'storage_probe:%{http_code}\n' 'https://127.0.0.1:5468/storage/v1/object/public/product-images/test' -H 'Host: dastore.online'
""", get_pty=True, timeout=90)
print(o.read().decode(errors="replace"))
c.close()