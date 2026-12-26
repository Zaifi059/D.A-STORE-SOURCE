-- FIX PLAN steps 1, 2, 3, 4, 9, 11 (database)

-- Step 1: Cashiers cannot change credit_limit or opening_balance
create or replace function public.guard_customer_financial_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    if new.credit_limit is distinct from old.credit_limit then
      raise exception 'Only administrators can change credit limits' using errcode = '42501';
    end if;
    if new.opening_balance is distinct from old.opening_balance then
      raise exception 'Only administrators can change opening balance' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists customers_guard_financial on public.customers;
create trigger customers_guard_financial before update on public.customers
for each row execute function public.guard_customer_financial_update();

create or replace function public.set_customer_credit_limit(p_customer_id uuid, p_limit numeric)
returns public.customers language plpgsql security definer set search_path = public as $$
declare v public.customers;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 0 then
    raise exception 'Credit limit must be zero or positive' using errcode = '22023';
  end if;
  update public.customers set credit_limit = round(p_limit, 2), updated_at = now()
  where id = p_customer_id returning * into v;
  if not found then raise exception 'Customer not found' using errcode = 'P0002'; end if;
  return v;
end $$;

revoke all on function public.set_customer_credit_limit(uuid, numeric) from public, anon;
grant execute on function public.set_customer_credit_limit(uuid, numeric) to authenticated;

create or replace function public.guard_customer_financial_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    if coalesce(new.credit_limit, 0) <> 0 or coalesce(new.opening_balance, 0) <> 0 then
      raise exception 'Only administrators can set credit limit or opening balance when creating a customer' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists customers_guard_financial_insert on public.customers;
create trigger customers_guard_financial_insert before insert on public.customers
for each row execute function public.guard_customer_financial_insert();

-- Step 2: Revoke legacy overloads when present (signatures vary by migration order).
do $revoke_pos$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'create_pos_sale'
      and pg_get_function_identity_arguments(p.oid) not like '%uuid%' -- keep p_sale_key wrapper
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end;
$revoke_pos$;
-- 8-arg POS sale (see 20261222150000_round2_remaining_flaws.sql) supersedes 7-arg grant.

-- Step 3: Net payments in customer summary (subtract payment_reversal debits)
create or replace function public.get_customer_summary(p_customer_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_cust public.customers;
  v_days integer;
  v_outstanding numeric(12,2);
  v_overdue numeric(12,2);
  v_purchases numeric(12,2);
  v_gross_payments numeric(12,2);
  v_reversals numeric(12,2);
begin
  if public.get_my_role() not in ('cashier','admin') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_cust from public.customers where id = p_customer_id;
  if not found then raise exception 'Customer not found' using errcode = 'P0002'; end if;

  select coalesce((value #>> '{}')::int, 30) into v_days from public.business_settings where key = 'credit_terms_days';
  v_days := coalesce(v_days, 30);

  v_outstanding := public.customer_outstanding(p_customer_id);
  select coalesce(sum(balance_due), 0) into v_overdue from public.orders
    where customer_id = p_customer_id and balance_due > 0
      and status not in ('cancelled')
      and created_at < now() - make_interval(days => v_days);
  select coalesce(sum(debit), 0) into v_purchases from public.customer_ledger
    where customer_id = p_customer_id and entry_type = 'pos_sale';
  select coalesce(sum(credit), 0) into v_gross_payments from public.customer_ledger
    where customer_id = p_customer_id and entry_type = 'payment';
  select coalesce(sum(debit), 0) into v_reversals from public.customer_ledger
    where customer_id = p_customer_id and entry_type = 'payment_reversal';

  return jsonb_build_object(
    'outstanding', v_outstanding,
    'credit_limit', v_cust.credit_limit,
    'available_credit', greatest(v_cust.credit_limit - v_outstanding, 0),
    'overdue', v_overdue,
    'total_purchases', v_purchases,
    'total_payments', greatest(v_gross_payments - v_reversals, 0),
    'gross_payments', v_gross_payments,
    'payment_reversals', v_reversals,
    'credit_terms_days', v_days
  );
end $$;

-- Step 4 + 11: PO variant receive, merge duplicate lines, cancel PO
alter table public.purchase_order_items
  add column if not exists variant_id uuid references public.product_variants(id);

create or replace function public.create_purchase_order(
  p_supplier_id uuid, p_items jsonb, p_expected_at date default null, p_notes text default null
) returns public.purchase_orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_po public.purchase_orders;
  v_line record;
  v_total numeric(12,2) := 0;
  v_product public.products;
  v_variant_id uuid;
  v_active_variants integer;
  v_existing public.purchase_order_items;
begin
  if v_uid is null or public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.suppliers where id = p_supplier_id and status = 'active') then
    raise exception 'Choose an active supplier' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product to the purchase order' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) > 100 then
    raise exception 'A purchase order can contain at most 100 lines' using errcode = '22023';
  end if;
  insert into public.purchase_orders(supplier_id, expected_at, notes, created_by)
  values (p_supplier_id, p_expected_at, nullif(trim(p_notes), ''), v_uid)
  returning * into v_po;
  for v_line in select value from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products where id = (v_line.value->>'product_id')::uuid and is_active;
    if not found then raise exception 'A selected product is unavailable' using errcode = '22023'; end if;
    if coalesce((v_line.value->>'quantity')::integer, 0) <= 0 or coalesce((v_line.value->>'unit_cost')::numeric, 0) <= 0 then
      raise exception 'Each line needs a positive quantity and unit cost' using errcode = '22023';
    end if;
    v_variant_id := nullif(v_line.value->>'variant_id', '')::uuid;
    select count(*) into v_active_variants from public.product_variants
      where product_id = v_product.id and is_active;
    if v_active_variants > 0 then
      if v_variant_id is null then
        raise exception 'Variant is required for product %', v_product.name using errcode = '22023';
      end if;
      if not exists (
        select 1 from public.product_variants
        where id = v_variant_id and product_id = v_product.id and is_active
      ) then
        raise exception 'Invalid variant for product %', v_product.name using errcode = '22023';
      end if;
    else
      v_variant_id := null;
    end if;
    select * into v_existing from public.purchase_order_items
      where purchase_order_id = v_po.id
        and product_id = v_product.id
        and variant_id is not distinct from v_variant_id
      limit 1;
    if found then
      update public.purchase_order_items
        set quantity_ordered = quantity_ordered + (v_line.value->>'quantity')::integer,
            unit_cost = (v_line.value->>'unit_cost')::numeric
      where id = v_existing.id;
    else
      insert into public.purchase_order_items(purchase_order_id, product_id, variant_id, quantity_ordered, unit_cost)
      values (v_po.id, v_product.id, v_variant_id,
        (v_line.value->>'quantity')::integer, (v_line.value->>'unit_cost')::numeric);
    end if;
  end loop;
  select coalesce(sum(quantity_ordered * unit_cost), 0) into v_total
    from public.purchase_order_items where purchase_order_id = v_po.id;
  update public.purchase_orders set total_amount = v_total where id = v_po.id returning * into v_po;
  return v_po;
end;
$$;

create or replace function public.receive_purchase_order(p_purchase_order_id uuid, p_items jsonb)
returns public.purchase_orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_po public.purchase_orders;
  v_line record;
  v_item public.purchase_order_items;
  v_received integer;
  v_amount numeric(12,2) := 0;
  v_active_variants integer;
begin
  if v_uid is null or public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Enter at least one received quantity' using errcode = '22023';
  end if;
  select * into v_po from public.purchase_orders where id = p_purchase_order_id for update;
  if not found or v_po.status not in ('ordered','partially_received') then
    raise exception 'This purchase order cannot be received' using errcode = '22023';
  end if;
  for v_line in select value from jsonb_array_elements(p_items)
  loop
    v_received := coalesce((v_line.value->>'quantity')::integer, 0);
    if v_received < 0 then raise exception 'Received quantities cannot be negative' using errcode = '22023'; end if;
    if v_received = 0 then continue; end if;
    select * into v_item from public.purchase_order_items
      where id = (v_line.value->>'item_id')::uuid and purchase_order_id = v_po.id for update;
    if not found or v_item.quantity_received + v_received > v_item.quantity_ordered then
      raise exception 'Received quantity exceeds the outstanding quantity' using errcode = '23514';
    end if;
    update public.purchase_order_items set quantity_received = quantity_received + v_received where id = v_item.id;

    select count(*) into v_active_variants from public.product_variants
      where product_id = v_item.product_id and is_active;
    if v_active_variants > 0 then
      if v_item.variant_id is null then
        raise exception 'Purchase line missing variant for variant product' using errcode = '22023';
      end if;
      perform public.adjust_variant_stock(v_item.variant_id, v_received, 'purchase_received');
    else
      update public.products set stock_count = stock_count + v_received, updated_at = now() where id = v_item.product_id;
      insert into public.inventory_logs(product_id, change_amount, reason, purchase_order_id, created_by)
      values(v_item.product_id, v_received, 'purchase_received', v_po.id, v_uid);
    end if;
    v_amount := v_amount + (v_received * v_item.unit_cost);
  end loop;
  if v_amount <= 0 then raise exception 'Receive at least one item with a positive cost' using errcode = '22023'; end if;
  insert into public.supplier_ledger(supplier_id, purchase_order_id, entry_type, description, credit, created_by)
  values(v_po.supplier_id, v_po.id, 'purchase', 'Goods received for PO-' || lpad(v_po.po_number::text, 6, '0'), v_amount, v_uid);
  update public.purchase_orders po set
    status = case when not exists (select 1 from public.purchase_order_items i where i.purchase_order_id = po.id and i.quantity_received < i.quantity_ordered) then 'received' else 'partially_received' end,
    received_at = case when not exists (select 1 from public.purchase_order_items i where i.purchase_order_id = po.id and i.quantity_received < i.quantity_ordered) then now() else po.received_at end,
    updated_at = now()
  where po.id = v_po.id returning * into v_po;
  return v_po;
end;
$$;

create or replace function public.cancel_purchase_order(p_purchase_order_id uuid)
returns public.purchase_orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_po public.purchase_orders;
begin
  if auth.uid() is null or public.get_my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into v_po from public.purchase_orders where id = p_purchase_order_id for update;
  if not found then raise exception 'Purchase order not found' using errcode = 'P0002'; end if;
  if v_po.status not in ('ordered') then
    raise exception 'Only open orders with no receipts can be cancelled' using errcode = '22023';
  end if;
  if exists (select 1 from public.purchase_order_items where purchase_order_id = v_po.id and quantity_received > 0) then
    raise exception 'Cannot cancel after stock has been received' using errcode = '22023';
  end if;
  update public.purchase_orders set status = 'cancelled', updated_at = now() where id = v_po.id returning * into v_po;
  return v_po;
end;
$$;

revoke all on function public.cancel_purchase_order(uuid) from public, anon;
grant execute on function public.cancel_purchase_order(uuid) to authenticated;

-- Step 9: Storage read only for active product images (product-images bucket)
drop policy if exists "product-images: public read" on storage.objects;
create policy "product-images: public read active products" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'product-images'
  and (
    exists (
      select 1 from public.products p
      where p.is_active
        and (
          p.image_path = objects.name
          or (p.image_path is not null and objects.name like p.image_path || '%')
        )
    )
    or exists (
      select 1 from public.product_images pi
      join public.products p on p.id = pi.product_id and p.is_active
      where pi.image_path = objects.name
    )
  )
);

drop policy if exists "product images: public read" on storage.objects;
create policy "product images: public read active products" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'products'
  and exists (
    select 1 from public.products p
    where p.is_active
      and (
        p.image_path = objects.name
        or (p.image_path is not null and objects.name like p.image_path || '%')
      )
  )
);