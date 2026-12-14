create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  image_path text,
  position smallint not null check (position between 0 and 2),
  created_at timestamptz not null default now(),
  constraint product_images_product_position_key unique (product_id, position)
);

alter table public.product_images enable row level security;
grant select on public.product_images to anon, authenticated;
grant insert, update, delete on public.product_images to authenticated;

drop policy if exists "product images: public read active products" on public.product_images;
create policy "product images: public read active products"
on public.product_images
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.products p
    where p.id = product_images.product_id
      and (p.is_active or public.get_my_role() in ('cashier', 'admin'))
  )
);

drop policy if exists "product images: admin manage" on public.product_images;
create policy "product images: admin manage"
on public.product_images
for all
to authenticated
using (public.get_my_role() = 'admin')
with check (public.get_my_role() = 'admin');

insert into public.product_images (product_id, image_url, image_path, position)
select
  p.id,
  p.image_url,
  coalesce(
    p.image_path,
    nullif(substring(p.image_url from '/storage/v1/object/public/products/(.*)$'), '')
  ),
  0
from public.products p
where p.image_url is not null
  and btrim(p.image_url) <> ''
on conflict (product_id, position) do nothing;
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
