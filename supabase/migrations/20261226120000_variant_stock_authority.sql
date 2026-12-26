-- Each size/color variant owns its stock on product_variants.stock_count.
-- Product.stock_count is a rolled-up total for reporting only (active variants).

create or replace function public.sync_product_stock_from_variants(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.products p
     set stock_count = coalesce((
           select sum(pv.stock_count)::int
             from public.product_variants pv
            where pv.product_id = p_product_id
              and pv.is_active
         ), 0),
         updated_at = now()
   where p.id = p_product_id
     and exists (select 1 from public.product_variants pv where pv.product_id = p_product_id);
end;
$$;

create or replace function public.adjust_variant_stock(
  p_variant_id uuid,
  p_change integer,
  p_reason text default 'manual_adjustment'
)
returns public.product_variants
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.product_variants;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'Only admins can adjust stock' using errcode = '42501';
  end if;
  if p_change is null or p_change = 0 then
    raise exception 'Change must be a non-zero number' using errcode = '22023';
  end if;

  select * into v from public.product_variants where id = p_variant_id for update;
  if not found then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;
  if v.stock_count + p_change < 0 then
    raise exception 'Stock cannot go below 0 (current: %)', v.stock_count using errcode = '23514';
  end if;

  update public.product_variants
     set stock_count = stock_count + p_change, updated_at = now()
   where id = p_variant_id
   returning * into v;

  perform public.sync_product_stock_from_variants(v.product_id);

  insert into public.inventory_logs (product_id, variant_id, change_amount, reason, created_by)
  values (v.product_id, v.id, p_change, coalesce(nullif(trim(p_reason), ''), 'manual_adjustment'), auth.uid());

  return v;
end;
$$;

create or replace function public.adjust_stock(
  p_product_id uuid,
  p_change integer,
  p_reason text default 'manual_adjustment'
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.products;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'Only admins can adjust stock' using errcode = '42501';
  end if;
  if p_change is null or p_change = 0 then
    raise exception 'Change must be a non-zero number' using errcode = '22023';
  end if;
  if exists (select 1 from public.product_variants pv where pv.product_id = p_product_id) then
    raise exception 'This product has size/color variants. Adjust stock on each variant instead.'
      using errcode = '22023', hint = 'Open Variants in the catalog and use the stock column per size.';
  end if;

  update public.products
     set stock_count = stock_count + p_change, updated_at = now()
   where id = p_product_id
     and stock_count + p_change >= 0
   returning * into v_product;
  if not found then
    raise exception 'Product not found or stock cannot go below zero' using errcode = '23514';
  end if;

  insert into public.inventory_logs (product_id, change_amount, reason, created_by)
  values (p_product_id, p_change, coalesce(nullif(trim(p_reason), ''), 'manual_adjustment'), auth.uid());

  return v_product;
end;
$$;

-- Align legacy rows: product total = sum of active variant stock.
do $$
declare
  r record;
begin
  for r in
    select p.id
      from public.products p
     where exists (select 1 from public.product_variants pv where pv.product_id = p.id)
  loop
    perform public.sync_product_stock_from_variants(r.id);
  end loop;
end $$;