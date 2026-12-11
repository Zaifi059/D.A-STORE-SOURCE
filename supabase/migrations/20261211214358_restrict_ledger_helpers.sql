-- customer_outstanding is an internal helper called by guarded RPCs only.
revoke all on function public.customer_outstanding(uuid) from public, anon, authenticated;
alter function public.guard_payment_change() set search_path=public;
alter function public.reject_ledger_change() set search_path=public;


