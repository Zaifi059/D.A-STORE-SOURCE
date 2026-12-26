import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
sql = r"""
SELECT 'products' as t, count(*)::text FROM products
UNION ALL SELECT 'active_products', count(*)::text FROM products WHERE is_active
UNION ALL SELECT 'product_variants', count(*)::text FROM product_variants
UNION ALL SELECT 'product_images', count(*)::text FROM product_images
UNION ALL SELECT 'categories', count(*)::text FROM categories;
SELECT id, name, category, price, sale_price, stock_count, image_url, is_active FROM products ORDER BY created_at LIMIT 15;
SELECT p.name, v.size, v.color, v.stock_count FROM product_variants v JOIN products p ON p.id=v.product_id LIMIT 10;
"""
script = f"""
set -a && source /opt/da-store/.env && set +a
docker exec da-store-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "{sql.replace(chr(10), ' ')}"
curl -sk "https://127.0.0.1:5468/api/rest/v1/products?select=id,name,stock_count,image_url,product_variants(stock_count)&is_active=eq.true&limit=5" -H 'Host: dastore.online' -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" 2>/dev/null | head -c 1200
echo
docker exec da-store-frontend ls /usr/share/nginx/html/*.jpeg /usr/share/nginx/html/*.png 2>/dev/null | head -20
"""
_, o, _ = c.exec_command(script, get_pty=True, timeout=120)
print(o.read().decode(errors="replace"))
c.close()