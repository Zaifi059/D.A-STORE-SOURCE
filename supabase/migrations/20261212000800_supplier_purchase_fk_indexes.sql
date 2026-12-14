-- Cover the foreign keys introduced by the purchasing workflow.
create index if not exists purchase_orders_created_by_idx on public.purchase_orders(created_by);
create index if not exists supplier_ledger_purchase_order_idx on public.supplier_ledger(purchase_order_id);
create index if not exists supplier_ledger_created_by_idx on public.supplier_ledger(created_by);
create index if not exists inventory_logs_purchase_order_idx on public.inventory_logs(purchase_order_id);
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
