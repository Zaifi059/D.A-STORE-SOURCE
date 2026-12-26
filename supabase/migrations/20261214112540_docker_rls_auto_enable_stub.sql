-- Supabase defines rls_auto_enable as an event trigger; plain PostgreSQL needs a no-op stub.
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
as $$
begin
  null;
end;
$$;