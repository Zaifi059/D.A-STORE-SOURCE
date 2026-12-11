-- Public product policies check for staff access; let anonymous sessions evaluate the safe role lookup.
grant execute on function public.get_my_role() to anon;
