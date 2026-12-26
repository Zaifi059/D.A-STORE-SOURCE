alter table public.custom_requests
  add column final_code text unique,
  add column approved_at timestamptz;

-- Keep previous quotes as admin-only suggestions. Approval is required to publish them.
create table public.custom_request_previous_prices (
  request_id uuid primary key references public.custom_requests(id) on delete cascade,
  total numeric(12,2),
  quote_note text not null
);
alter table public.custom_request_previous_prices enable row level security;
revoke all on public.custom_request_previous_prices from public, anon, authenticated;
grant select on public.custom_request_previous_prices to authenticated;
create policy "Admin reads previous quotes" on public.custom_request_previous_prices
  for select to authenticated using ((select public.get_my_role()) = 'admin');

drop trigger custom_request_response on public.custom_requests;
alter table public.custom_requests drop constraint custom_requests_status_check;
insert into public.custom_request_previous_prices(request_id,total,quote_note)
  select id,total,quote_note from public.custom_requests where total is not null or quote_note <> '';
update public.custom_requests
  set status = case when status = 'Declined' then 'Declined' else 'Pending review' end,
      total = null, quote_note = '', revision = revision + 1
  where status in ('Quoted','Accepted','Declined');
alter table public.custom_requests
  add constraint custom_requests_status_check check (status in ('Pending review','Processing','Completed','Declined')),
  add constraint custom_requests_final_terms_check check (
    (status in ('Processing','Completed') and total is not null and
      final_code is not null and final_code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$' and approved_at is not null)
    or
    (status in ('Pending review','Declined') and total is null and final_code is null and approved_at is null and quote_note = '')
  );

drop policy "Respond to own quote or administer" on public.custom_requests;
create policy "Only admin approves custom requests" on public.custom_requests
  for update to authenticated
  using ((select public.get_my_role()) = 'admin')
  with check ((select public.get_my_role()) = 'admin');
grant update (final_code) on public.custom_requests to authenticated;

create or replace function public.prepare_custom_request() returns trigger language plpgsql set search_path = '' as $$
declare
  artwork bytea;
begin
  if tg_op = 'INSERT' then
    select p.name into new.article from public.products p where p.id = new.product_id and p.is_active and p.customizable;
    if not found then raise exception 'This article is no longer available for customization.'; end if;
    artwork := decode(new.design, 'base64');
    if octet_length(artwork) > 2097152 or not (
      (new.design_type = 'image/png' and substring(artwork from 1 for 8) = decode('89504e470d0a1a0a','hex'))
      or (new.design_type = 'image/jpeg' and substring(artwork from 1 for 3) = decode('ffd8ff','hex'))
    ) then raise exception 'Upload a PNG or JPEG up to 2 MB.'; end if;
    new.status := 'Pending review';
  else
    if (select public.get_my_role()) is distinct from 'admin' then
      raise exception 'Only an admin can approve customization.' using errcode = '42501';
    end if;
    if old.status = 'Pending review' and new.status = 'Processing' then
      new.final_code := upper(trim(new.final_code));
      new.approved_at := now();
    elsif old.status = 'Processing' and new.status = 'Completed'
      and new.total is not distinct from old.total
      and new.final_code is not distinct from old.final_code
      and new.quote_note = old.quote_note then
      null;
    else
      raise exception 'This status change is not allowed.';
    end if;
    new.revision := old.revision + 1;
  end if;
  return new;
end $$;

create trigger custom_request_response before update of status,total,quote_note,final_code on public.custom_requests
  for each row execute function public.prepare_custom_request();
