-- ROUND 2 — POS idempotency, ledger uniqueness, cashier discount cap, checkout keys, misc hardening

alter table public.orders
  add column if not exists pos_payload_hash text,
  add column if not exists bank_account_id uuid references public.bank_accounts(id),
  add column if not exists checkout_request_id uuid unique;

alter table public.supplier_ledger
  add column if not exists payment_request_id uuid unique;

insert into public.business_settings (key, value) values
  ('max_cashier_discount_percent', '25'::jsonb),
  ('pos_max_line_quantity', '500'::jsonb),
  ('tax_rate_percent', '0'::jsonb)
on conflict (key) do nothing;

create unique index if not exists customer_ledger_pos_sale_order_uidx
  on public.customer_ledger (order_id) where entry_type = 'pos_sale' and order_id is not null;

alter table public.promotions drop constraint if exists promotions_percent_discount_check;
alter table public.promotions add constraint promotions_percent_discount_check check (
  discount_type <> 'percent' or (discount_value >= 0 and discount_value <= 100)
);

create or replace function public.create_pos_sale(
  p_items jsonb,
  p_customer_id uuid,
  p_discount numeric,
  p_payment_method text,
  p_amount_received numeric,
  p_override_reason text default null
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_role      text;
  v_cust      public.customers;
  v_info      jsonb;
  v_order     public.orders;
  v_subtotal  numeric(12,2);
  v_disc      numeric(12,2) := coalesce(p_discount, 0);
  v_max_disc_pct numeric(5,2);
  v_final     numeric(12,2);
  v_received  numeric(12,2);
  v_short     numeric(12,2);
  v_change    numeric(12,2);
  v_outst     numeric(12,2);
  v_override  boolean := false;
  v_reason    text := nullif(trim(p_override_reason), '');
  v_pay       public.payments;
  v_advance numeric := 0;
  v_apply numeric;
  v_source record;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if coalesce(v_role,'') not in ('cashier','admin') then
    raise exception 'Only cashiers or admins can make POS sales' using errcode = '42501';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash','bank_transfer','credit') then
    raise exception 'Unsupported POS payment method: %', p_payment_method using errcode = '22023';
  end if;

  if p_payment_method='credit' and (p_customer_id is null or coalesce(p_amount_received,0) <> 0) then raise exception 'Credit requires a customer and zero tender.'; end if;
  if p_customer_id is not null then
    select * into v_cust from public.customers where id = p_customer_id and status = 'active' for update;
    if not found then
      raise exception 'Customer not found or archived' using errcode = 'P0002';
    end if;
    v_outst := public.customer_outstanding(p_customer_id);
    v_advance := greatest(-v_outst,0);
    v_info := jsonb_build_object(
      'name', v_cust.full_name, 'phone', v_cust.phone, 'email', v_cust.email,
      'address', v_cust.address, 'city', v_cust.city, 'customer_code', v_cust.customer_code);
  else
    v_info := jsonb_build_object('name', 'Walk-in customer');
  end if;

  v_order := public.process_order('pos', case when p_payment_method='credit' then 'cash' else p_payment_method end, v_info, p_items);
  v_subtotal := v_order.total_amount;

  select coalesce((value #>> '{}')::numeric, 25) into v_max_disc_pct from public.business_settings where key = 'max_cashier_discount_percent';
  if v_role = 'cashier' and v_subtotal > 0 and v_disc > round(v_subtotal * v_max_disc_pct / 100, 2) then
    raise exception 'Cashier discount cannot exceed % percent of subtotal', v_max_disc_pct using errcode = '42501';
  end if;

  if v_disc < 0 or v_disc > v_subtotal then
    raise exception 'Discount must be between 0 and the subtotal (%)', v_subtotal using errcode = '22023';
  end if;
  v_final := v_subtotal - v_disc;

  v_received := coalesce(p_amount_received, 0);
  if v_received < 0 then
    raise exception 'Amount received cannot be negative' using errcode = '22023';
  end if;
  if p_payment_method = 'bank_transfer' and v_received > v_final then
    raise exception 'Bank transfer cannot exceed the payable total (%)', v_final using errcode = '22023';
  end if;

  v_short  := greatest(v_final - v_received, 0);
  v_change := greatest(v_received - v_final, 0);

  if p_payment_method='credit' and v_final <= 0 then raise exception 'A credit sale needs a positive total.'; end if;
  if v_short > v_advance then
    if p_customer_id is null then
      raise exception 'Partial payment needs a customer account. Collect the full amount for walk-in sales.' using errcode = '22023';
    end if;
    if v_cust.credit_limit <= 0 then
      raise exception 'Credit is not enabled for this customer. Collect the full amount.' using errcode = '22023';
    end if;

    v_outst := public.customer_outstanding(p_customer_id);
    if v_outst + v_short > v_cust.credit_limit then
      if v_role <> 'admin' or v_reason is null or char_length(v_reason) < 3 then
        raise exception 'Credit limit exceeded. Available credit is %. Only an admin can override with a reason.',
          greatest(v_cust.credit_limit - v_outst, 0) using errcode = '42501';
      end if;
      v_override := true;
    end if;
  end if;

  update public.orders
     set payment_method = p_payment_method,
         amount_paid = case when p_customer_id is null then least(v_received,v_final) else 0 end,
         customer_id = p_customer_id,
         subtotal_amount = v_subtotal,
         discount_amount = v_disc,
         total_amount = v_final,
         amount_received = least(v_received, v_final),
         change_due = v_change,
         credit_override_reason = case when v_override then v_reason end
   where id = v_order.id
   returning * into v_order;

  if p_customer_id is not null then
    insert into public.customer_ledger (customer_id, entry_type, order_id, description, debit)
    values (
      p_customer_id, 'pos_sale', v_order.id,
      'POS sale ' || v_order.order_number::text
        || case when v_override then ' (credit limit override: ' || v_reason || ')' else '' end,
      v_final
    );

    if least(v_received, v_final) > 0 then
      v_pay := public._apply_payment(
        p_customer_id, least(v_received, v_final), p_payment_method, null,
        'POS sale ' || v_order.order_number::text, gen_random_uuid(), v_order.id);
    end if;
  end if;

  v_advance := least(v_short,v_advance);
  if v_advance > 0 then
    for v_source in
      select p.id, p.amount - coalesce((select sum(a.amount) from public.payment_allocations a where a.payment_id=p.id),0) as unused
        from public.payments p where p.customer_id=p_customer_id and p.status='active'
        order by p.received_at,p.id
    loop
      v_apply := least(v_source.unused,v_advance);
      if v_apply>0 then
        insert into public.payment_allocations(payment_id,order_id,amount) values(v_source.id,v_order.id,v_apply);
        update public.orders set amount_paid=amount_paid+v_apply where id=v_order.id;
        v_advance := v_advance-v_apply;
      end if;
      exit when v_advance <= 0;
    end loop;
    if v_advance>0 then update public.orders set amount_paid=amount_paid+v_advance where id=v_order.id; end if;
  end if;

  select * into v_order from public.orders where id = v_order.id;
  return v_order;
end $$;

drop function if exists public.create_pos_sale(jsonb, uuid, numeric, text, numeric, text, uuid);

create or replace function public.create_pos_sale(
  p_items jsonb,
  p_customer_id uuid,
  p_discount numeric,
  p_payment_method text,
  p_amount_received numeric,
  p_override_reason text,
  p_sale_key uuid,
  p_bank_account_id uuid default null
)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  saved public.orders;
  payload_hash text;
begin
  if coalesce(public.get_my_role(),'') not in ('cashier','admin') or p_sale_key is null then
    raise exception 'Staff sale key required.' using errcode = '42501';
  end if;
  payload_hash := md5(jsonb_build_object(
    'items', p_items,
    'customer_id', p_customer_id,
    'discount', coalesce(p_discount, 0),
    'method', p_payment_method,
    'received', coalesce(p_amount_received, 0),
    'override', coalesce(p_override_reason, '')
  )::text);
  perform pg_advisory_xact_lock(hashtextextended(p_sale_key::text, 0));
  select * into saved from public.orders where pos_request_id = p_sale_key;
  if found then
    if saved.cashier_id is distinct from auth.uid() then
      raise exception 'Sale key already used.' using errcode = '42501';
    end if;
    if saved.pos_payload_hash is distinct from payload_hash then
      raise exception 'This sale key was already used for a different cart.' using errcode = '23505';
    end if;
    return saved;
  end if;
  saved := public.create_pos_sale(p_items, p_customer_id, p_discount, p_payment_method, p_amount_received, p_override_reason);
  update public.orders
    set pos_request_id = p_sale_key,
        pos_payload_hash = payload_hash,
        bank_account_id = coalesce(p_bank_account_id, bank_account_id)
    where id = saved.id
    returning * into saved;
  return saved;
end $$;

revoke all on function public.create_pos_sale(jsonb, uuid, numeric, text, numeric, text, uuid, uuid) from public, anon;
grant execute on function public.create_pos_sale(jsonb, uuid, numeric, text, numeric, text, uuid, uuid) to authenticated;

create or replace function public.record_customer_payment(
  p_customer_id uuid, p_amount numeric, p_payment_method text, p_request_id uuid,
  p_reference text default null, p_notes text default null
) returns public.payments
language plpgsql security definer set search_path = public as $$
declare
  v_role text;
  v_active boolean;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if coalesce(v_role,'') not in ('cashier','admin') then
    raise exception 'Only cashiers or admins can record payments' using errcode = '42501';
  end if;
  if p_request_id is null then
    raise exception 'A payment request id is required to prevent duplicates' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) <> p_amount then
    raise exception 'Payment amount must be greater than zero with at most two decimal places' using errcode = '22023';
  end if;
  if p_payment_method not in ('cash','bank_transfer') then
    raise exception 'Unsupported payment method: %', p_payment_method using errcode = '22023';
  end if;
  select status = 'active' into v_active from public.customers where id = p_customer_id for update;
  if v_active is null or not v_active then
    raise exception 'Customer not found or archived' using errcode = 'P0002';
  end if;
  return public._apply_payment(p_customer_id, p_amount, p_payment_method, p_reference, p_notes, p_request_id, null);
end $$;

create or replace function public.reverse_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql security definer set search_path = public as $$
declare
  v_pay   public.payments;
  v_orig  uuid;
  a       record;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'Only admins can reverse payments' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A reason is required to reverse a payment' using errcode = '22023';
  end if;

  perform 1 from public.customers where id=(select customer_id from public.payments where id=p_payment_id) for update;
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if v_pay.status = 'reversed' then
    raise exception 'This payment has already been reversed.' using errcode = '23505';
  end if;

  for a in select order_id, amount from public.payment_allocations where payment_id = v_pay.id loop
    update public.orders set amount_paid = amount_paid - a.amount where id = a.order_id;
  end loop;
  delete from public.payment_allocations where payment_id = v_pay.id;

  select id into v_orig from public.customer_ledger where payment_id = v_pay.id and entry_type = 'payment';

  insert into public.customer_ledger (customer_id, entry_type, payment_id, reversal_of, description, debit)
  values (v_pay.customer_id, 'payment_reversal', v_pay.id, v_orig,
          'Reversal of ' || v_pay.payment_number || ': ' || trim(p_reason), v_pay.amount);

  update public.payments set status = 'reversed', reversal_reason = trim(p_reason)
   where id = v_pay.id returning * into v_pay;

  return v_pay;
end $$;

create or replace function public.record_supplier_payment(
  p_supplier_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text default null,
  p_notes text default null,
  p_request_id uuid default null
) returns public.supplier_ledger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_entry public.supplier_ledger;
  v_req uuid := coalesce(p_request_id, gen_random_uuid());
begin
  if v_uid is null or public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) <> p_amount then
    raise exception 'Payment must be greater than zero with at most two decimal places' using errcode = '22023';
  end if;
  if p_method not in ('cash','bank_transfer') then raise exception 'Choose cash or bank transfer' using errcode = '22023'; end if;
  if not exists (select 1 from public.suppliers where id = p_supplier_id) then raise exception 'Supplier not found' using errcode = '22023'; end if;

  select * into v_entry from public.supplier_ledger where payment_request_id = v_req;
  if found then
    if v_entry.supplier_id <> p_supplier_id or v_entry.debit <> p_amount then
      raise exception 'This payment request id was already used for a different payment.' using errcode = '23505';
    end if;
    return v_entry;
  end if;

  insert into public.supplier_ledger(supplier_id, entry_type, description, debit, created_by, payment_request_id)
  values(p_supplier_id,'payment',concat('Supplier payment · ',p_method,
    case when nullif(trim(coalesce(p_reference,'')),'') is not null then ' · Ref ' || trim(p_reference) else '' end,
    case when nullif(trim(coalesce(p_notes,'')),'') is not null then ' · ' || trim(p_notes) else '' end),p_amount,v_uid,v_req)
  returning * into v_entry;
  return v_entry;
end $$;

revoke all on function public.record_supplier_payment(uuid, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.record_supplier_payment(uuid, numeric, text, text, text, uuid) to authenticated;

create or replace function public.process_order(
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
  v_max_qty integer;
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
  v_max_qty := case
    when p_channel = 'pos' and v_role = 'admin' then 99999
    else coalesce((select (value #>> '{}')::int from public.business_settings where key = 'pos_max_line_quantity'), 500)
  end;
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
    if v_item.quantity < 1 or v_item.quantity > v_max_qty then raise exception 'Invalid item quantity (max % per line)', v_max_qty using errcode = '22023'; end if;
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

revoke all on function public.place_online_order(text, jsonb, jsonb, text) from public, anon, authenticated;

create or replace function public.place_online_order(
  p_payment_method text,
  p_customer_info jsonb,
  p_items jsonb,
  p_promo_code text default null,
  p_checkout_key uuid default null
) returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text; saved public.orders;
begin
  v_role := public.get_my_role();
  if v_role is null or v_role not in ('customer', 'admin') then
    raise exception 'Online checkout is for store customers' using errcode = '42501';
  end if;
  if p_checkout_key is not null then
    select * into saved from public.orders where checkout_request_id = p_checkout_key;
    if found then return saved; end if;
  end if;
  saved := public.process_order('online', p_payment_method, p_customer_info, p_items, p_promo_code);
  if p_checkout_key is not null then
    update public.orders set checkout_request_id = p_checkout_key where id = saved.id returning * into saved;
  end if;
  return saved;
end $$;

grant execute on function public.place_online_order(text, jsonb, jsonb, text, uuid) to authenticated;
revoke all on function public.place_online_order(text, jsonb, jsonb, text, uuid) from public, anon;

create or replace function public.submit_contact_message(
  p_name text, p_email text, p_message text, p_phone text default null, p_website text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if nullif(trim(coalesce(p_website, '')), '') is not null then
    return;
  end if;
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_message,''))) < 10 then
    raise exception 'Please provide your name and a longer message.' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_email,''))) < 5 or position('@' in p_email) < 2 then
    raise exception 'Please provide a valid email address.' using errcode = '22023';
  end if;
  insert into public.contact_messages (name, email, phone, message)
  values (trim(p_name), trim(p_email), nullif(trim(coalesce(p_phone,'')), ''), trim(p_message));
end $$;

revoke all on function public.submit_contact_message(text, text, text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated;

drop policy if exists "contact messages: public insert" on public.contact_messages;
create policy "contact messages: no direct insert" on public.contact_messages for insert to anon, authenticated
  with check (false);

create or replace function public.upsert_business_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_key !~ '^[a-z][a-z0-9_]{2,63}$' then
    raise exception 'Invalid setting key' using errcode = '22023';
  end if;
  if p_key not in (
    'whatsapp_contact', 'max_cashier_discount_percent', 'pos_max_line_quantity', 'tax_rate_percent',
    'credit_terms_days', 'store_name', 'receipt_footer'
  ) then
    raise exception 'Setting key is not allowlisted' using errcode = '42501';
  end if;
  insert into public.business_settings (key, value, updated_at)
  values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
end $$;

grant execute on function public.upsert_business_setting(text, jsonb) to authenticated;