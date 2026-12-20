-- The price is the complete customized unit price, or NULL for a manual quote.
alter table public.products
  add column customizable boolean not null default false,
  add column custom_unit_price numeric(12,2) check (custom_unit_price > 0 and custom_unit_price < 100000000);

create table public.custom_requests (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  article text not null,
  customer_name text not null check (length(trim(customer_name)) between 1 and 120),
  phone text not null check (phone ~ '^[0-9+() -]{7,25}$' and length(regexp_replace(phone,'[^0-9]','','g')) between 7 and 15),
  method text not null check (method in ('Print','Embroidery')),
  placement text not null check (placement in ('Front','Back','Sleeve','Chest')),
  quantity integer not null check (quantity between 1 and 100),
  notes text not null default '' check (length(notes) <= 1000),
  design_type text not null check (design_type in ('image/png','image/jpeg')),
  design_name text not null check (length(design_name) between 1 and 200),
  -- One transaction saves both the request and its private artwork. List queries omit this column.
  design text not null check (length(design) between 8 and 2796204),
  total numeric(12,2) check (total > 0 and total < 10000000000),
  status text not null check (status in ('Pending review','Quoted','Accepted','Declined')),
  quote_note text not null default '' check (length(quote_note) <= 600),
  revision integer not null default 1,
  created_at timestamptz not null default now()
);
create index custom_requests_customer on public.custom_requests(user_id, created_at desc);
create index custom_requests_product on public.custom_requests(product_id);
alter table public.custom_requests enable row level security;
revoke all on public.custom_requests from public, anon, authenticated;
grant select, insert (id,product_id,customer_name,phone,method,placement,quantity,notes,design_type,design_name,design),
  update (total,quote_note,status) on public.custom_requests to authenticated;

create policy "Read own requests or administer" on public.custom_requests for select to authenticated
using (user_id = (select auth.uid()) or (select public.get_my_role()) = 'admin');
create policy "Submit own request" on public.custom_requests for insert to authenticated
with check (user_id = (select auth.uid()));
create policy "Respond to own quote or administer" on public.custom_requests for update to authenticated
using (user_id = (select auth.uid()) or (select public.get_my_role()) = 'admin')
with check (user_id = (select auth.uid()) or (select public.get_my_role()) = 'admin');

create function public.prepare_custom_request() returns trigger language plpgsql set search_path = '' as $$
declare
  unit_price numeric;
  artwork bytea;
begin
  if tg_op = 'INSERT' then
    select p.name, p.custom_unit_price into new.article, unit_price from public.products p
      where p.id = new.product_id and p.is_active and p.customizable;
    if not found then raise exception 'This article is no longer available for customization.'; end if;
    artwork := decode(new.design, 'base64');
    if octet_length(artwork) > 2097152 or not (
      (new.design_type = 'image/png' and substring(artwork from 1 for 8) = decode('89504e470d0a1a0a','hex'))
      or (new.design_type = 'image/jpeg' and substring(artwork from 1 for 3) = decode('ffd8ff','hex'))
    ) then raise exception 'Upload a PNG or JPEG up to 2 MB.'; end if;
    new.total := unit_price * new.quantity;
    new.status := case when unit_price is null then 'Pending review' else 'Quoted' end;
  else
    if old.status in ('Accepted','Declined') then raise exception 'This quote is already closed.'; end if;
    if new.status = 'Quoted' and (select public.get_my_role()) = 'admin' then
      if new.total is null then raise exception 'Enter a quote total.'; end if;
    elsif new.user_id = (select auth.uid()) and old.status = 'Quoted' and new.status in ('Accepted','Declined')
        and new.total is not distinct from old.total and new.quote_note = old.quote_note then
      null;
    else raise exception 'This quote change is not allowed.'; end if;
    new.revision := old.revision + 1;
  end if;
  return new;
end $$;
create trigger custom_request_create before insert on public.custom_requests
  for each row execute function public.prepare_custom_request();
create trigger custom_request_response before update of status,total,quote_note on public.custom_requests
  for each row execute function public.prepare_custom_request();
revoke execute on function public.prepare_custom_request() from public, anon, authenticated;
