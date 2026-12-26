alter table public.orders drop constraint orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cash','online','bank_transfer') or (channel='pos' and payment_method='credit'));
alter table public.orders add column pos_request_id uuid unique;
alter table public.customer_ledger drop constraint customer_ledger_entry_type_check;
alter table public.customer_ledger add constraint customer_ledger_entry_type_check
  check (entry_type in ('opening_balance','pos_sale','payment','payment_reversal','advance_refund','cash_loan'));
alter table public.customer_ledger add column cash_request_id uuid unique;

create function public.post_customer_cash_out(p_customer_id uuid, p_kind text, p_amount numeric, p_reason text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  cust public.customers;
  previous public.customer_ledger;
  balance numeric;
begin
  if coalesce(public.get_my_role(),'') not in ('cashier','admin') then raise exception 'Staff access required'; end if;
  if p_request_id is null or p_kind is null or p_kind not in ('advance_refund','cash_loan')
    or p_amount is null or not (p_amount > 0 and p_amount < 10000000000) or round(p_amount,2) <> p_amount
    or length(trim(coalesce(p_reason,''))) not between 3 and 300 then raise exception 'Enter a valid amount and reason.'; end if;
  select * into strict cust from public.customers where id=p_customer_id and status='active' for update;
  select * into previous from public.customer_ledger where cash_request_id=p_request_id;
  if found then
    if previous.customer_id<>cust.id or previous.entry_type<>p_kind or previous.debit<>p_amount then
      raise exception 'This request number was already used.'; end if;
    return previous.id;
  end if;
  balance := public.customer_outstanding(cust.id);
  if p_kind='advance_refund' and p_amount > greatest(-balance,0) then raise exception 'Refund exceeds available advance.'; end if;
  if p_kind='cash_loan' and (cust.credit_limit<=0 or balance+p_amount>cust.credit_limit) then raise exception 'Cash loan exceeds available credit.'; end if;
  insert into public.customer_ledger(customer_id,entry_type,description,debit,cash_request_id)
    values(cust.id,p_kind,case p_kind when 'cash_loan' then 'Cash loan: ' else 'Advance refunded: ' end || trim(p_reason),p_amount,p_request_id)
    returning id into previous.id;
  return previous.id;
end $$;
revoke all on function public.post_customer_cash_out(uuid,text,numeric,text,uuid) from public,anon;
grant execute on function public.post_customer_cash_out(uuid,text,numeric,text,uuid) to authenticated;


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

  -- process_order handles stock and base prices; account tender is finalized below in this transaction.
  v_order := public.process_order('pos', case when p_payment_method='credit' then 'cash' else p_payment_method end, v_info, p_items);
  v_subtotal := v_order.total_amount;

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

  -- Match earlier deposits to the bill without posting a second receipt of cash.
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
    -- Any remaining credit came from the immutable opening balance.
    if v_advance>0 then update public.orders set amount_paid=amount_paid+v_advance where id=v_order.id; end if;
  end if;

  select * into v_order from public.orders where id = v_order.id;
  return v_order;
end $$;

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
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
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

  select id into v_orig from public.customer_ledger where payment_id = v_pay.id and entry_type = 'payment';

  insert into public.customer_ledger (customer_id, entry_type, payment_id, reversal_of, description, debit)
  values (v_pay.customer_id, 'payment_reversal', v_pay.id, v_orig,
          'Reversal of ' || v_pay.payment_number || ': ' || trim(p_reason), v_pay.amount);

  update public.payments set status = 'reversed', reversal_reason = trim(p_reason)
   where id = v_pay.id returning * into v_pay;

  return v_pay;
end $$;

create function public.create_pos_sale(p_items jsonb,p_customer_id uuid,p_discount numeric,p_payment_method text,p_amount_received numeric,p_override_reason text,p_sale_key uuid)
returns public.orders language plpgsql security definer set search_path=public as $$
declare saved public.orders;
begin
  if coalesce(public.get_my_role(),'') not in ('cashier','admin') or p_sale_key is null then raise exception 'Staff sale key required.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_sale_key::text,0));
  select * into saved from public.orders where pos_request_id=p_sale_key;
  if found then
    if saved.cashier_id is distinct from auth.uid() then raise exception 'Sale key already used.'; end if;
    return saved;
  end if;
  saved := public.create_pos_sale(p_items,p_customer_id,p_discount,p_payment_method,p_amount_received,p_override_reason);
  update public.orders set pos_request_id=p_sale_key where id=saved.id returning * into saved;
  return saved;
end $$;
revoke all on function public.create_pos_sale(jsonb,uuid,numeric,text,numeric,text,uuid) from public,anon;
grant execute on function public.create_pos_sale(jsonb,uuid,numeric,text,numeric,text,uuid) to authenticated;
