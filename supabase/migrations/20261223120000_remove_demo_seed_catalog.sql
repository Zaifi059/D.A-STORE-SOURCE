-- Remove demo seed catalog (DA-SEED-*) from existing databases and stop re-seeding on fresh installs.

with seed_products as (
  select id from public.products where sku like 'DA-SEED-%'
),
seed_variants as (
  select pv.id from public.product_variants pv
  where pv.product_id in (select id from seed_products)
)
delete from public.purchase_order_items poi
where poi.product_id in (select id from seed_products)
   or poi.variant_id in (select id from seed_variants);

delete from public.inventory_logs
where product_id in (select id from public.products where sku like 'DA-SEED-%');

delete from public.product_images
where product_id in (select id from public.products where sku like 'DA-SEED-%');

delete from public.order_items
where product_id in (select id from public.products where sku like 'DA-SEED-%');

delete from public.product_variants
where product_id in (select id from public.products where sku like 'DA-SEED-%');

delete from public.products where sku like 'DA-SEED-%';

delete from public.categories c
where not exists (select 1 from public.products p where p.category = c.name);