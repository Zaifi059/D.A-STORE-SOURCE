revoke all on function public.rls_auto_enable() from public, anon, authenticated;

create index if not exists bank_accounts_created_by_idx on public.bank_accounts (created_by);
create index if not exists customer_ledger_order_id_idx on public.customer_ledger (order_id);
create index if not exists customer_ledger_payment_id_idx on public.customer_ledger (payment_id);
create index if not exists customer_ledger_reversal_of_idx on public.customer_ledger (reversal_of);
create index if not exists inventory_logs_created_by_idx on public.inventory_logs (created_by);
create index if not exists inventory_logs_order_id_idx on public.inventory_logs (order_id);
create index if not exists inventory_logs_variant_id_idx on public.inventory_logs (variant_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);
create index if not exists order_items_variant_id_idx on public.order_items (variant_id);
create index if not exists orders_cashier_id_idx on public.orders (cashier_id);
create index if not exists orders_customer_id_idx on public.orders (customer_id);
create index if not exists orders_user_id_idx on public.orders (user_id);
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
