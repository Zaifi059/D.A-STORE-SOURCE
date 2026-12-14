-- customer_outstanding is an internal helper called by guarded RPCs only.
revoke all on function public.customer_outstanding(uuid) from public, anon, authenticated;
alter function public.guard_payment_change() set search_path=public;
alter function public.reject_ledger_change() set search_path=public;

<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
