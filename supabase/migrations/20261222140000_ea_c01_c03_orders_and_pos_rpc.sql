-- EA-C01: Customers cannot tamper financial order columns via PostgREST UPDATE.
-- EA-C03: process_order is internal only; online checkout uses place_online_order.

create or replace function public.guard_order_customer_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.get_my_role() in ('admin', 'cashier') then
    return new;
  end if;
  if auth.uid() is distinct from old.user_id then
    raise exception 'Not allowed to reassign orders' using errcode = '42501';
  end if;
  if new.order_number is distinct from old.order_number
    or new.user_id is distinct from old.user_id
    or new.cashier_id is distinct from old.cashier_id
    or new.customer_id is distinct from old.customer_id
    or new.channel is distinct from old.channel
    or new.payment_method is distinct from old.payment_method
    or new.status is distinct from old.status
    or new.total_amount is distinct from old.total_amount
    or new.subtotal_amount is distinct from old.subtotal_amount
    or new.discount_amount is distinct from old.discount_amount
    or new.amount_received is distinct from old.amount_received
    or new.change_due is distinct from old.change_due
    or new.amount_paid is distinct from old.amount_paid
    or new.credit_override_reason is distinct from old.credit_override_reason
    or new.payment_token is distinct from old.payment_token
    or new.payment_status is distinct from old.payment_status
    or new.payment_reference is distinct from old.payment_reference
    or new.payment_proof_path is distinct from old.payment_proof_path
    or new.promo_code is distinct from old.promo_code
    or new.promo_discount is distinct from old.promo_discount
    or new.pos_request_id is distinct from old.pos_request_id
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Customers may only update delivery details on pending orders' using errcode = '42501';
  end if;
  if old.status <> 'pending' and new.customer_info is distinct from old.customer_info then
    raise exception 'Order details cannot be changed after checkout' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists orders_guard_customer_update on public.orders;
create trigger orders_guard_customer_update before update on public.orders
for each row execute function public.guard_order_customer_update();

drop policy if exists "orders: owner update pending" on public.orders;
create policy "orders: owner update pending" on public.orders for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'pending');

-- Online checkout entry (pos channel only via create_pos_sale → process_order as definer).
create or replace function public.place_online_order(
  p_payment_method text,
  p_customer_info jsonb,
  p_items jsonb,
  p_promo_code text default null
) returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text;
begin
  v_role := public.get_my_role();
  if v_role is null or v_role not in ('customer', 'admin') then
    raise exception 'Online checkout is for store customers' using errcode = '42501';
  end if;
  return public.process_order('online', p_payment_method, p_customer_info, p_items, p_promo_code);
end $$;

revoke all on function public.process_order(text, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.place_online_order(text, jsonb, jsonb, text) to authenticated;
revoke all on function public.place_online_order(text, jsonb, jsonb, text) from public, anon;