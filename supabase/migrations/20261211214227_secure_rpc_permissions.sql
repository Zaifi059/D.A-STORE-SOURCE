-- Limit executable SECURITY DEFINER functions to authenticated app users.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.guard_profile_role_update() from public, anon, authenticated;
revoke all on function public.post_opening_balance() from public, anon, authenticated;
revoke all on function public.adjust_stock(uuid, integer, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, text) to authenticated;
revoke all on function public.adjust_variant_stock(uuid, integer, text) from public, anon;
grant execute on function public.adjust_variant_stock(uuid, integer, text) to authenticated;
revoke all on function public.process_order(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.process_order(text, text, jsonb, jsonb) to authenticated;
revoke all on function public.create_pos_sale(jsonb, uuid, numeric, text, numeric, text) from public, anon;
grant execute on function public.create_pos_sale(jsonb, uuid, numeric, text, numeric, text) to authenticated;
revoke all on function public.customer_outstanding(uuid) from public, anon;
grant execute on function public.customer_outstanding(uuid) to authenticated;
revoke all on function public.get_customer_summary(uuid) from public, anon;
grant execute on function public.get_customer_summary(uuid) to authenticated;
revoke all on function public.record_customer_payment(uuid, numeric, text, uuid, text, text) from public, anon;
grant execute on function public.record_customer_payment(uuid, numeric, text, uuid, text, text) to authenticated;
revoke all on function public.reverse_payment(uuid, text) from public, anon;
grant execute on function public.reverse_payment(uuid, text) to authenticated;
revoke all on function public._apply_payment(uuid, numeric, text, text, text, uuid, uuid) from public, anon, authenticated;

<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
