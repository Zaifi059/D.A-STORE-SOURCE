insert into public.business_settings (key, value)
values (
  'whatsapp_contact',
  jsonb_build_object('phone', '', 'message', 'Hello, I need help from D.A STORE.')
)
on conflict (key) do nothing;

create or replace function public.get_store_whatsapp_contact()
returns table (phone text, message text)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    coalesce(settings.value ->> 'phone', ''),
    coalesce(settings.value ->> 'message', 'Hello, I need help from D.A STORE.')
  from public.business_settings as settings
  where settings.key = 'whatsapp_contact'
  limit 1;
$$;

revoke all on function public.get_store_whatsapp_contact() from public;
grant execute on function public.get_store_whatsapp_contact() to anon, authenticated;
grant select on public.business_settings to anon, authenticated;
drop policy if exists "settings: public whatsapp contact" on public.business_settings;
create policy "settings: public whatsapp contact"
  on public.business_settings for select to anon, authenticated
  using (key = 'whatsapp_contact');

alter table public.products drop column if exists vton_category;
drop policy if exists "tryon: user upload own" on storage.objects;
drop policy if exists "tryon: user read own" on storage.objects;
drop policy if exists "tryon: user delete own" on storage.objects;
