-- Normalize online payment states, store bank recipients, and protect customer transfer proofs.
alter table public.orders
  add column if not exists payment_token uuid not null default gen_random_uuid(),
  add column if not exists payment_status text not null default 'not_required',
  add column if not exists payment_reference text,
  add column if not exists payment_proof_path text;
create unique index if not exists orders_payment_token_uidx on public.orders(payment_token);
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('not_required','awaiting_transfer','proof_submitted','confirmed','rejected'));

create or replace function public.set_order_payment_state()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.channel = 'online' and new.payment_method = 'bank_transfer' then
    new.payment_status := 'awaiting_transfer';
  else
    new.payment_status := 'not_required';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_payment_state on public.orders;
create trigger orders_payment_state before insert on public.orders
for each row execute function public.set_order_payment_state();
revoke all on function public.set_order_payment_state() from public, anon, authenticated;

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null check (char_length(trim(bank_name)) between 2 and 100),
  account_title text not null check (char_length(trim(account_title)) between 2 and 120),
  iban text not null unique check (iban ~ '^PK[0-9A-Z]{22}$'),
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bank_accounts enable row level security;
create policy "bank accounts: active read" on public.bank_accounts for select to authenticated
  using (is_active or public.get_my_role() = 'admin');
create policy "bank accounts: admin manage" on public.bank_accounts for all to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');
revoke all on public.bank_accounts from anon, authenticated;
grant select, insert, update, delete on public.bank_accounts to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];
create policy "payment proof: customer upload own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.orders o where o.user_id = (select auth.uid())
      and o.payment_token::text = (storage.foldername(name))[2]
      and o.payment_method = 'bank_transfer' and o.payment_status in ('awaiting_transfer','rejected'))
  );
create policy "payment proof: customer or staff read" on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.get_my_role() in ('cashier','admin'))
  );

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
      coalesce((select jsonb_agg(jsonb_build_object('bank_name',b.bank_name,'account_title',b.account_title,'iban',b.iban) order by b.bank_name) from public.bank_accounts b where b.is_active), '[]'::jsonb)
      else '[]'::jsonb end
  );
end;
$$;
revoke all on function public.get_payment_invoice(uuid) from public;
grant execute on function public.get_payment_invoice(uuid) to anon, authenticated;

create or replace function public.submit_payment_proof(p_token uuid, p_reference text, p_proof_path text)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_order public.orders;
begin
  if v_uid is null then raise exception 'Sign in to submit your payment proof' using errcode = '28000'; end if;
  if nullif(trim(p_reference),'') is null or char_length(trim(p_reference)) > 120 then
    raise exception 'Enter the transaction reference from your bank or JazzCash receipt' using errcode = '22023';
  end if;
  if p_proof_path is null or p_proof_path !~ ('^' || v_uid::text || '/' || p_token::text || '/[^/]+$') then
    raise exception 'Invalid proof file path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects s where s.bucket_id = 'payment-proofs' and s.name = p_proof_path and s.owner_id = v_uid::text) then
    raise exception 'Upload the transfer receipt before submitting' using errcode = '22023';
  end if;
  select * into v_order from public.orders where payment_token = p_token and user_id = v_uid for update;
  if not found or v_order.payment_method <> 'bank_transfer' or v_order.payment_status not in ('awaiting_transfer','rejected') then
    raise exception 'This order cannot accept another payment proof' using errcode = '42501';
  end if;
  update public.orders set payment_reference = trim(p_reference), payment_proof_path = p_proof_path,
    payment_status = 'proof_submitted', updated_at = now()
  where id = v_order.id returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.submit_payment_proof(uuid,text,text) from public, anon;
grant execute on function public.submit_payment_proof(uuid,text,text) to authenticated;
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
