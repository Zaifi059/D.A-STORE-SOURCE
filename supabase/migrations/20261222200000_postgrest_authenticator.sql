-- PostgREST authenticator role (password set on server to match PGRST_AUTHENTICATOR_PASSWORD).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit password 'da_store_authenticator_setup';
  end if;
end $$;

grant anon, authenticated, service_role to authenticator;

-- Read paths for storefront (RLS still applies).
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;