-- D.A Store campaign banner, hero offers, editable collections, and guest checkout.
-- The existing retail schema is retained; product category text stays compatible
-- with the POS while category_id gives the storefront an editable category table.

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists categories_active_order_idx on public.categories (is_active, sort_order, name);
alter table public.categories enable row level security;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
drop policy if exists "categories: public read active" on public.categories;
create policy "categories: public read active" on public.categories for select to anon, authenticated
  using (is_active or public.get_my_role() = 'admin');
drop policy if exists "categories: admin manage" on public.categories;
create policy "categories: admin manage" on public.categories for all to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');

insert into public.categories (name, slug, sort_order) values
  ('Shirts', 'shirts', 1), ('T-Shirts', 't-shirts', 2), ('Pants', 'pants', 3),
  ('Suits', 'suits', 4), ('Shoes', 'shoes', 5), ('Accessories', 'accessories', 6)
on conflict (slug) do nothing;

alter table public.products add column if not exists category_id uuid references public.categories(id) on delete set null;
alter table public.products add column if not exists compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0);
alter table public.products add column if not exists slug text generated always as (
  trim(both '-' from lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))) || '-' || left(id::text, 8)
) stored;
create index if not exists products_category_id_idx on public.products (category_id);
create index if not exists products_slug_idx on public.products (slug);
update public.products p set category_id = c.id
from public.categories c where p.category_id is null and lower(trim(p.category)) = lower(c.name);

create or replace function public.sync_product_category()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.category_id is not null and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    select name into new.category from public.categories where id = new.category_id;
  elsif new.category is not null and (tg_op = 'INSERT' or new.category is distinct from old.category) then
    select id into new.category_id from public.categories where lower(name) = lower(trim(new.category)) limit 1;
  end if;
  return new;
end;
$$;
drop trigger if exists products_sync_category on public.products;
create trigger products_sync_category before insert or update of category, category_id on public.products
  for each row execute function public.sync_product_category();
revoke all on function public.sync_product_category() from public, anon, authenticated;

create or replace function public.sync_category_name_to_products()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.name is distinct from old.name then
    update public.products set category = new.name where category_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists categories_sync_product_names on public.categories;
create trigger categories_sync_product_names after update of name on public.categories
  for each row execute function public.sync_category_name_to_products();
revoke all on function public.sync_category_name_to_products() from public, anon, authenticated;

create table if not exists public.shopping_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.shopping_cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.shopping_carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists shopping_cart_items_line_uidx
  on public.shopping_cart_items (cart_id, product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists shopping_cart_items_cart_id_idx on public.shopping_cart_items (cart_id);
alter table public.shopping_carts enable row level security;
alter table public.shopping_cart_items enable row level security;
revoke all on public.shopping_carts, public.shopping_cart_items from anon, authenticated;
grant select, insert, update, delete on public.shopping_carts, public.shopping_cart_items to authenticated;
drop policy if exists "shopping carts: owner manage" on public.shopping_carts;
create policy "shopping carts: owner manage" on public.shopping_carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "shopping cart items: owner manage" on public.shopping_cart_items;
create policy "shopping cart items: owner manage" on public.shopping_cart_items for all to authenticated
  using (exists (select 1 from public.shopping_carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.shopping_carts c where c.id = cart_id and c.user_id = (select auth.uid())));

create or replace function public.sync_user_cart(p_items jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_cart_id uuid; v_item record; v_product public.products; v_variant public.product_variants;
begin
  if v_uid is null then raise exception 'Sign in to sync your cart' using errcode = '28000'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 50 then
    raise exception 'Cart must contain up to 50 lines' using errcode = '22023';
  end if;
  insert into public.shopping_carts (user_id) values (v_uid)
    on conflict (user_id) do update set updated_at = now() returning id into v_cart_id;
  delete from public.shopping_cart_items where cart_id = v_cart_id;
  for v_item in
    select (e->>'product_id')::uuid product_id, nullif(e->>'variant_id','')::uuid variant_id,
      sum((e->>'quantity')::integer)::integer quantity
    from jsonb_array_elements(p_items) e group by 1, 2 order by 1, 2
  loop
    if v_item.quantity < 1 or v_item.quantity > 100 then raise exception 'Each cart quantity must be between 1 and 100' using errcode = '22023'; end if;
    select * into v_product from public.products where id = v_item.product_id and is_active for share;
    if not found then raise exception 'A cart product is unavailable' using errcode = 'P0002'; end if;
    if v_item.variant_id is null then
      if exists (select 1 from public.product_variants where product_id = v_product.id and is_active) then
        raise exception 'Choose a size and color for "%"', v_product.name using errcode = '22023';
      end if;
    else
      select * into v_variant from public.product_variants where id = v_item.variant_id and product_id = v_product.id and is_active for share;
      if not found then raise exception 'A cart size or color is unavailable' using errcode = 'P0002'; end if;
    end if;
    insert into public.shopping_cart_items (cart_id, product_id, variant_id, quantity)
    values (v_cart_id, v_product.id, v_item.variant_id, v_item.quantity);
  end loop;
end;
$$;
revoke all on function public.sync_user_cart(jsonb) from public, anon, authenticated;
grant execute on function public.sync_user_cart(jsonb) to authenticated;

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 100),
  subtitle text not null default '',
  discount_percent integer not null check (discount_percent between 1 and 90),
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists offers_live_idx on public.offers (is_active, ends_at desc, created_at desc);
create unique index if not exists offers_one_active_idx on public.offers ((is_active)) where is_active;
alter table public.offers enable row level security;
grant select on public.offers to anon, authenticated;
grant insert, update, delete on public.offers to authenticated;
drop policy if exists "offers: public read live" on public.offers;
create policy "offers: public read live" on public.offers for select to anon, authenticated
  using ((is_active and ends_at > now()) or public.get_my_role() = 'admin');
drop policy if exists "offers: admin manage" on public.offers;
create policy "offers: admin manage" on public.offers for all to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');

insert into public.offers (title, subtitle, discount_percent, ends_at, is_active)
select 'December Deal', 'Year ending so get 20% off', 20, '2026-12-31 23:59:00 Asia/Karachi'::timestamptz, true
where not exists (select 1 from public.offers where title = 'December Deal')
  and not exists (select 1 from public.offers where is_active);

create table if not exists public.hero_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  subtitle text not null default '',
  image_url text,
  link text not null default '/shop',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hero_offers_active_order_idx on public.hero_offers (is_active, sort_order, created_at desc);
alter table public.hero_offers enable row level security;
grant select on public.hero_offers to anon, authenticated;
grant insert, update, delete on public.hero_offers to authenticated;
drop policy if exists "hero offers: public read active" on public.hero_offers;
create policy "hero offers: public read active" on public.hero_offers for select to anon, authenticated
  using (is_active or public.get_my_role() = 'admin');
drop policy if exists "hero offers: admin manage" on public.hero_offers;
create policy "hero offers: admin manage" on public.hero_offers for all to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);
create index if not exists newsletter_subscribers_created_idx on public.newsletter_subscribers (created_at desc);
alter table public.newsletter_subscribers enable row level security;
revoke all on public.newsletter_subscribers from anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;
drop policy if exists "newsletter: admin read" on public.newsletter_subscribers;
create policy "newsletter: admin read" on public.newsletter_subscribers for select to authenticated using (public.get_my_role() = 'admin');
drop policy if exists "newsletter: admin delete" on public.newsletter_subscribers;
create policy "newsletter: admin delete" on public.newsletter_subscribers for delete to authenticated using (public.get_my_role() = 'admin');
create or replace function public.subscribe_to_newsletter(p_email text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(coalesce(p_email,'')));
begin
  if char_length(v_email) > 254 or v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  insert into public.newsletter_subscribers(email) values (v_email) on conflict (email) do nothing;
end;
$$;
revoke all on function public.subscribe_to_newsletter(text) from public;
grant execute on function public.subscribe_to_newsletter(text) to anon, authenticated;

do $publication$
begin
  alter publication supabase_realtime add table public.categories, public.offers, public.hero_offers;
exception when duplicate_object then null;
end;
$publication$;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending','confirmed','processing','shipped','delivered','completed','cancelled'));
drop policy if exists "orders: owner update pending" on public.orders;
create policy "orders: owner update pending" on public.orders for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'pending');

create or replace function public.get_payment_invoice(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where payment_token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'order_number', v_order.order_number,
    'total_amount', v_order.total_amount,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'payment_reference', case when v_order.user_id = auth.uid() then v_order.payment_reference else null end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.name, 'size', oi.size, 'color', oi.color,
        'quantity', oi.quantity, 'unit_price', oi.unit_price
      ) order by oi.id)
      from public.order_items oi join public.products p on p.id = oi.product_id
      where oi.order_id = v_order.id
    ), '[]'::jsonb),
    'bank_accounts', case when v_order.payment_method = 'bank_transfer' then
      coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'bank_name', b.bank_name, 'account_title', b.account_title, 'iban', b.iban) order by b.bank_name)
        from public.bank_accounts b where b.is_active), '[]'::jsonb)
      else '[]'::jsonb end
  );
end;
$$;
revoke all on function public.get_payment_invoice(uuid) from public;
grant execute on function public.get_payment_invoice(uuid) to anon, authenticated;

-- A fresh development database receives a small, usable catalog. Existing store
-- catalogs are left untouched, and these names are only inserted once.
insert into public.products (name, description, price, category, image_url, stock_count, sku, is_active, is_featured, is_new)
select seed.name, seed.description, seed.price, seed.category, seed.image_url, seed.stock_count, seed.sku, true, seed.is_featured, seed.is_new
from (values
  ('Oxford White Shirt','A crisp cotton shirt for work and occasion wear.',4490,'Shirts','https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=82',18,'DA-SEED-001',true,true),
  ('Linen Sand Shirt','A relaxed linen blend in a warm neutral shade.',3990,'Shirts','https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=82',14,'DA-SEED-002',false,true),
  ('Midnight Dress Shirt','A deep navy shirt with a refined slim cut.',4790,'Shirts','https://images.unsplash.com/photo-1603252110481-7ba873bf42ab?auto=format&fit=crop&w=900&q=82',12,'DA-SEED-003',false,false),
  ('Classic Black Tee','A soft everyday cotton tee with a clean finish.',1990,'T-Shirts','https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=82',25,'DA-SEED-004',true,true),
  ('Stone Crew T-Shirt','A versatile crew neck in a muted stone tone.',2190,'T-Shirts','https://images.unsplash.com/photo-1622445275463-afa2ab738c34?auto=format&fit=crop&w=900&q=82',20,'DA-SEED-005',false,true),
  ('Everyday Navy Tee','A substantial jersey tee for easy layering.',2190,'T-Shirts','https://images.unsplash.com/photo-1618354691373-d851c5c3a990?auto=format&fit=crop&w=900&q=82',16,'DA-SEED-006',false,false),
  ('Tailored Charcoal Trouser','A tapered formal trouser with a comfortable rise.',5290,'Pants','https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=82',12,'DA-SEED-007',true,false),
  ('Relaxed Chino','A straight fit chino for daily wear.',4290,'Pants','https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=82',17,'DA-SEED-008',false,true),
  ('Black Two-Piece Suit','A timeless two-piece suit with a modern silhouette.',18990,'Suits','https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=82',5,'DA-SEED-009',true,false),
  ('Camel Occasion Blazer','A tailored blazer in a warm camel finish.',12990,'Suits','https://images.unsplash.com/photo-1617127365659-c47fa864d8bc?auto=format&fit=crop&w=900&q=82',7,'DA-SEED-010',false,true),
  ('Leather Derby Shoe','A polished leather lace-up for formal occasions.',8990,'Shoes','https://images.unsplash.com/photo-1614252369475-531eba835eb1?auto=format&fit=crop&w=900&q=82',9,'DA-SEED-011',false,false),
  ('Leather Card Holder','A slim leather essential for everyday carry.',2490,'Accessories','https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=82',24,'DA-SEED-012',false,true)
) as seed(name,description,price,category,image_url,stock_count,sku,is_featured,is_new)
where not exists (select 1 from public.products p where p.is_active)
  and not exists (select 1 from public.products p where p.name = seed.name);

-- Keep online totals authoritative: the current live deal is applied in the
-- same stock-locked transaction that creates the order. POS prices are unchanged.
create or replace function public.process_order(p_channel text, p_payment_method text, p_customer_info jsonb, p_items jsonb)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_role text; v_order public.orders; v_product public.products; v_variant public.product_variants;
  v_item record; v_unit numeric(12,2); v_total numeric(12,2) := 0; v_discount integer := 0;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null then raise exception 'Profile not found' using errcode = '28000'; end if;
  if p_channel not in ('online','pos') then raise exception 'Invalid channel' using errcode = '22023'; end if;
  if p_channel = 'pos' and v_role not in ('cashier','admin') then raise exception 'Only cashiers or admins can create POS orders' using errcode = '42501'; end if;
  if p_payment_method not in ('cash','bank_transfer','online') then raise exception 'Invalid payment method' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Items are required' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p_customer_info, '{}'::jsonb)) <> 'object' then raise exception 'Customer details must be an object' using errcode = '22023'; end if;
  if p_channel = 'online' then
    select discount_percent into v_discount from public.offers where is_active and ends_at > now() order by created_at desc limit 1;
    v_discount := coalesce(v_discount, 0);
  end if;
  insert into public.orders (user_id, cashier_id, channel, payment_method, status, customer_info)
  values (case when p_channel = 'online' then v_uid end, case when p_channel = 'pos' then v_uid end,
    p_channel, p_payment_method, case when p_channel = 'pos' then 'completed' else 'pending' end,
    coalesce(p_customer_info, '{}'::jsonb)) returning * into v_order;
  for v_item in
    select (e->>'product_id')::uuid product_id, nullif(e->>'variant_id','')::uuid variant_id, sum((e->>'quantity')::int)::int quantity
    from jsonb_array_elements(p_items) e group by 1,2 order by 1,2
  loop
    if v_item.quantity < 1 or v_item.quantity > 100 then raise exception 'Invalid item quantity' using errcode = '22023'; end if;
    select * into v_product from public.products where id = v_item.product_id for update;
    if not found or not v_product.is_active then raise exception 'Product is unavailable' using errcode = 'P0002'; end if;
    if v_item.variant_id is null then
      if exists (select 1 from public.product_variants where product_id = v_product.id and is_active) then raise exception 'Choose a size and color for "%"', v_product.name using errcode = '22023'; end if;
      if v_product.stock_count < v_item.quantity then raise exception 'Insufficient stock for "%"', v_product.name using errcode = '23514'; end if;
      v_unit := round(coalesce(v_product.sale_price, v_product.price) * (100 - v_discount)::numeric / 100, 2);
      update public.products set stock_count = stock_count - v_item.quantity where id = v_product.id;
      insert into public.order_items (order_id, product_id, quantity, unit_price) values (v_order.id, v_product.id, v_item.quantity, v_unit);
      insert into public.inventory_logs (product_id, change_amount, reason, order_id, created_by) values (v_product.id, -v_item.quantity, p_channel || '_sale', v_order.id, v_uid);
    else
      select * into v_variant from public.product_variants where id = v_item.variant_id and product_id = v_product.id for update;
      if not found or not v_variant.is_active then raise exception 'Selected size/color is unavailable' using errcode = 'P0002'; end if;
      if v_variant.stock_count < v_item.quantity then raise exception 'Insufficient stock for "%"', v_product.name using errcode = '23514'; end if;
      v_unit := round(coalesce(v_variant.price_override, v_product.sale_price, v_product.price) * (100 - v_discount)::numeric / 100, 2);
      update public.product_variants set stock_count = stock_count - v_item.quantity, updated_at = now() where id = v_variant.id;
      update public.products set stock_count = stock_count - v_item.quantity where id = v_product.id;
      insert into public.order_items (order_id, product_id, variant_id, size, color, quantity, unit_price)
        values (v_order.id, v_product.id, v_variant.id, v_variant.size, v_variant.color, v_item.quantity, v_unit);
      insert into public.inventory_logs (product_id, variant_id, change_amount, reason, order_id, created_by)
        values (v_product.id, v_variant.id, -v_item.quantity, p_channel || '_sale', v_order.id, v_uid);
    end if;
    v_total := v_total + v_unit * v_item.quantity;
  end loop;
  update public.orders set total_amount = v_total where id = v_order.id returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.process_order(text,text,jsonb,jsonb) from public, anon;
grant execute on function public.process_order(text,text,jsonb,jsonb) to authenticated;

-- Public checkout is restricted to COD, validates contact fields and uses the
-- same row locks, variant checks, and live campaign price as signed-in checkout.
create or replace function public.place_guest_order(p_customer_info jsonb, p_items jsonb)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders; v_product public.products; v_variant public.product_variants; v_item record;
  v_unit numeric(12,2); v_total numeric(12,2) := 0; v_discount integer := 0;
  v_name text := nullif(trim(p_customer_info->>'name'), ''); v_phone text := regexp_replace(coalesce(p_customer_info->>'phone',''), '[^0-9]','','g');
begin
  if auth.uid() is not null then raise exception 'Use signed-in checkout for an account order' using errcode = '42501'; end if;
  if p_customer_info is null or jsonb_typeof(p_customer_info) <> 'object' then raise exception 'Delivery details are required' using errcode = '22023'; end if;
  if v_name is null or char_length(v_name) > 120 then raise exception 'Enter your name (up to 120 characters)' using errcode = '22023'; end if;
  if char_length(v_phone) < 10 or char_length(v_phone) > 15 then raise exception 'Enter a valid phone number' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_customer_info->>'address',''))) < 5 or char_length(p_customer_info->>'address') > 500 then raise exception 'Enter a delivery address (up to 500 characters)' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_customer_info->>'city',''))) < 2 or char_length(p_customer_info->>'city') > 100 then raise exception 'Enter your city' using errcode = '22023'; end if;
  if char_length(coalesce(p_customer_info->>'notes','')) > 500 then raise exception 'Order notes must be 500 characters or fewer' using errcode = '22023'; end if;
  if char_length(coalesce(p_customer_info->>'email','')) > 254 or (nullif(trim(p_customer_info->>'email'),'') is not null and p_customer_info->>'email' !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$') then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_phone, 0));
  if (select count(*) from public.orders o
      where o.user_id is null and o.channel = 'online' and o.payment_method = 'cash'
        and o.customer_info->>'phone' = v_phone and o.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many recent orders for this phone number. Please contact the store if you need help.' using errcode = '42900';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then raise exception 'Your cart must contain 1 to 50 products' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where e->>'product_id' is null or coalesce((e->>'quantity')::int,0) < 1 or coalesce((e->>'quantity')::int,0) > 100) then
    raise exception 'Each item must have a valid product and quantity between 1 and 100' using errcode = '22023';
  end if;
  select discount_percent into v_discount from public.offers where is_active and ends_at > now() order by created_at desc limit 1;
  v_discount := coalesce(v_discount, 0);
  insert into public.orders (user_id, channel, payment_method, status, customer_info)
    values (null, 'online', 'cash', 'pending', jsonb_build_object(
      'name', v_name, 'phone', v_phone, 'email', nullif(trim(p_customer_info->>'email'),''),
      'address', trim(p_customer_info->>'address'), 'city', trim(p_customer_info->>'city'),
      'notes', nullif(trim(p_customer_info->>'notes'),''), 'checkout_type', 'guest'))
    returning * into v_order;
  for v_item in
    select (e->>'product_id')::uuid product_id, nullif(e->>'variant_id','')::uuid variant_id, sum((e->>'quantity')::int)::int quantity
    from jsonb_array_elements(p_items) e group by 1,2 order by 1,2
  loop
    if v_item.quantity < 1 or v_item.quantity > 100 then raise exception 'Each product quantity must be between 1 and 100' using errcode = '22023'; end if;
    select * into v_product from public.products where id = v_item.product_id for update;
    if not found or not v_product.is_active then raise exception 'Product is unavailable' using errcode = 'P0002'; end if;
    if v_item.variant_id is null then
      if exists (select 1 from public.product_variants where product_id = v_product.id and is_active) then raise exception 'Choose a size and color for "%"', v_product.name using errcode = '22023'; end if;
      if v_product.stock_count < v_item.quantity then raise exception 'Insufficient stock for "%"', v_product.name using errcode = '23514'; end if;
      v_unit := round(coalesce(v_product.sale_price,v_product.price) * (100-v_discount)::numeric / 100, 2);
      update public.products set stock_count = stock_count - v_item.quantity where id = v_product.id;
      insert into public.order_items (order_id,product_id,quantity,unit_price) values (v_order.id,v_product.id,v_item.quantity,v_unit);
      insert into public.inventory_logs (product_id,change_amount,reason,order_id) values (v_product.id,-v_item.quantity,'online_guest_sale',v_order.id);
    else
      select * into v_variant from public.product_variants where id = v_item.variant_id and product_id = v_product.id for update;
      if not found or not v_variant.is_active then raise exception 'Selected size/color is unavailable' using errcode = 'P0002'; end if;
      if v_variant.stock_count < v_item.quantity then raise exception 'Insufficient stock for "%"',v_product.name using errcode = '23514'; end if;
      v_unit := round(coalesce(v_variant.price_override,v_product.sale_price,v_product.price) * (100-v_discount)::numeric / 100, 2);
      update public.product_variants set stock_count = stock_count-v_item.quantity, updated_at=now() where id=v_variant.id;
      update public.products set stock_count=stock_count-v_item.quantity where id=v_product.id;
      insert into public.order_items (order_id,product_id,variant_id,size,color,quantity,unit_price) values (v_order.id,v_product.id,v_variant.id,v_variant.size,v_variant.color,v_item.quantity,v_unit);
      insert into public.inventory_logs (product_id,variant_id,change_amount,reason,order_id) values (v_product.id,v_variant.id,-v_item.quantity,'online_guest_sale',v_order.id);
    end if;
    v_total := v_total + v_unit * v_item.quantity;
  end loop;
  update public.orders set total_amount=v_total where id=v_order.id returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.place_guest_order(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.place_guest_order(jsonb,jsonb) to anon;

-- Keep the named bucket requested for fresh catalog tooling. The current POS
-- The catalog uploader uses this bucket; the older POS bucket stays available.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "product-images: public read" on storage.objects;
create policy "product-images: public read" on storage.objects for select to anon, authenticated using (bucket_id='product-images');
drop policy if exists "product-images: admin upload" on storage.objects;
create policy "product-images: admin upload" on storage.objects for insert to authenticated with check (bucket_id='product-images' and public.get_my_role()='admin');
drop policy if exists "product-images: admin update" on storage.objects;
create policy "product-images: admin update" on storage.objects for update to authenticated using (bucket_id='product-images' and public.get_my_role()='admin') with check (bucket_id='product-images' and public.get_my_role()='admin');
drop policy if exists "product-images: admin delete" on storage.objects;
create policy "product-images: admin delete" on storage.objects for delete to authenticated using (bucket_id='product-images' and public.get_my_role()='admin');
