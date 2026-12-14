-- Editable scrolling announcements and redeemable online checkout promo codes.

create table if not exists public.promo_ticker_items (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(trim(message)) between 1 and 120),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists promo_ticker_active_order_idx
  on public.promo_ticker_items (is_active, sort_order, created_at);
alter table public.promo_ticker_items enable row level security;
grant select on public.promo_ticker_items to anon, authenticated;
grant insert, update, delete on public.promo_ticker_items to authenticated;
drop policy if exists "promo ticker: public read active" on public.promo_ticker_items;
create policy "promo ticker: public read active" on public.promo_ticker_items for select to anon, authenticated
  using (is_active or public.get_my_role() = 'admin');
drop policy if exists "promo ticker: admin manage" on public.promo_ticker_items;
create policy "promo ticker: admin manage" on public.promo_ticker_items for all to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');

alter table public.orders
  add column if not exists promo_code text,
  add column if not exists promo_discount numeric(12,2) not null default 0 check (promo_discount >= 0);

-- Validate and calculate a code in the database so checkout cannot trust a
-- client-supplied discount. Codes apply after the active sitewide deal.
create or replace function public.calculate_promo_discount(p_code text, p_subtotal numeric)
returns table(applied_code text, discount_amount numeric(12,2))
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_code text := nullif(upper(trim(coalesce(p_code, ''))), '');
  v_promo public.promotions%rowtype;
begin
  if v_code is null then
    return query select null::text, 0::numeric(12,2);
    return;
  end if;
  if p_subtotal is null or p_subtotal < 0 then
    raise exception 'Invalid order subtotal' using errcode = '22023';
  end if;

  select * into v_promo
  from public.promotions
  where upper(trim(code)) = v_code
    and is_active
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  order by created_at desc
  limit 1
  for share;
  if not found then raise exception 'Promo code is invalid or expired' using errcode = '22023'; end if;

  return query select v_promo.code,
    (case when v_promo.discount_type = 'percent'
      then round(p_subtotal * v_promo.discount_value / 100, 2)
      else least(p_subtotal, v_promo.discount_value)
    end)::numeric(12,2);
end;
$$;
revoke all on function public.calculate_promo_discount(text, numeric) from public, anon, authenticated;

-- Keep existing four-argument POS and online callers compatible via the default
-- promo-code parameter. POS orders are not eligible for online coupons.
drop function if exists public.process_order(text, text, jsonb, jsonb);
create function public.process_order(
  p_channel text,
  p_payment_method text,
  p_customer_info jsonb,
  p_items jsonb,
  p_promo_code text default null
)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_role text; v_order public.orders; v_product public.products; v_variant public.product_variants;
  v_item record; v_unit numeric(12,2); v_total numeric(12,2) := 0; v_discount integer := 0;
  v_promo_code text := nullif(upper(trim(coalesce(p_promo_code, ''))), '');
  v_applied_code text; v_promo_discount numeric(12,2) := 0;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null then raise exception 'Profile not found' using errcode = '28000'; end if;
  if p_channel not in ('online','pos') then raise exception 'Invalid channel' using errcode = '22023'; end if;
  if p_channel = 'pos' and v_role not in ('cashier','admin') then raise exception 'Only cashiers or admins can create POS orders' using errcode = '42501'; end if;
  if p_channel = 'pos' and v_promo_code is not null then raise exception 'Promo codes are for online orders' using errcode = '22023'; end if;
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
  if p_channel = 'online' and v_promo_code is not null then
    select applied_code, discount_amount into v_applied_code, v_promo_discount
      from public.calculate_promo_discount(v_promo_code, v_total);
  end if;
  update public.orders
    set total_amount = greatest(v_total - v_promo_discount, 0), promo_code = v_applied_code, promo_discount = v_promo_discount
    where id = v_order.id returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.process_order(text, text, jsonb, jsonb, text) from public, anon;
grant execute on function public.process_order(text, text, jsonb, jsonb, text) to authenticated;

drop function if exists public.place_guest_order(jsonb, jsonb);
create function public.place_guest_order(p_customer_info jsonb, p_items jsonb, p_promo_code text default null)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order public.orders; v_product public.products; v_variant public.product_variants; v_item record;
  v_unit numeric(12,2); v_total numeric(12,2) := 0; v_discount integer := 0;
  v_promo_code text := nullif(upper(trim(coalesce(p_promo_code, ''))), '');
  v_applied_code text; v_promo_discount numeric(12,2) := 0;
  v_name text := nullif(trim(p_customer_info->>'name'), '');
  v_phone text := regexp_replace(coalesce(p_customer_info->>'phone',''), '[^0-9]','','g');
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
      if v_product.stock_count < v_item.quantity then raise exception 'Insufficient stock for "%"',v_product.name using errcode = '23514'; end if;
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
  if v_promo_code is not null then
    select applied_code, discount_amount into v_applied_code, v_promo_discount
      from public.calculate_promo_discount(v_promo_code, v_total);
  end if;
  update public.orders
    set total_amount = greatest(v_total - v_promo_discount, 0), promo_code = v_applied_code, promo_discount = v_promo_discount
    where id = v_order.id returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.place_guest_order(jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.place_guest_order(jsonb, jsonb, text) to anon;

create or replace function public.get_payment_invoice(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where payment_token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'order_number', v_order.order_number,
    'total_amount', v_order.total_amount,
    'promo_code', v_order.promo_code,
    'promo_discount', v_order.promo_discount,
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

do $publication$
begin
  alter publication supabase_realtime add table public.promo_ticker_items;
exception when duplicate_object then null;
end;
$publication$;
