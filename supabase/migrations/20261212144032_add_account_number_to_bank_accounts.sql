alter table public.bank_accounts
  add column if not exists account_number text
  check (account_number is null or char_length(trim(account_number)) between 3 and 50);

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
    'bank_accounts', case when v_order.payment_method = 'bank_transfer' then
      coalesce((select jsonb_agg(jsonb_build_object(
        'id',b.id,'bank_name',b.bank_name,'account_title',b.account_title,
        'account_number',b.account_number,'iban',b.iban
      ) order by b.bank_name, b.account_title) from public.bank_accounts b where b.is_active), '[]'::jsonb)
      else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.get_payment_invoice(uuid) from public;
grant execute on function public.get_payment_invoice(uuid) to anon, authenticated;
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
