-- Prevent authenticated users from changing their own profile role.
create or replace function public.guard_profile_role_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.role is distinct from old.role and public.get_my_role() is distinct from 'admin' then
    raise exception 'Only administrators can change staff roles' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update of role on public.profiles
for each row execute function public.guard_profile_role_update();

<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
