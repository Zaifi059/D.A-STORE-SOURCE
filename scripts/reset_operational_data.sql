-- Wipe sales, purchases, catalog, and ledgers. Keeps auth users, profiles, business_settings, bank_accounts, schema.
-- Temporarily disables immutable ledger triggers (operational reset only).

begin;

alter table public.customer_ledger disable trigger customer_ledger_immutable;
alter table public.payment_allocations disable trigger payment_allocations_immutable;
alter table public.payments disable trigger payments_guard;

delete from public.payment_allocations;
delete from public.customer_ledger;
delete from public.payments;
delete from public.order_items;
delete from public.orders;

delete from public.inventory_logs;

delete from public.supplier_ledger;
delete from public.purchase_order_items;
delete from public.purchase_orders;

delete from public.shopping_cart_items;
delete from public.shopping_carts;

delete from public.custom_request_previous_prices;
delete from public.custom_requests;

delete from public.product_images;
delete from public.product_variants;
delete from public.products;

delete from public.customers;
delete from public.suppliers;

delete from public.contact_messages;
delete from public.newsletter_subscribers;

delete from public.hero_offers;
delete from public.offers;
delete from public.promo_ticker_items;

alter table public.payments enable trigger payments_guard;
alter table public.payment_allocations enable trigger payment_allocations_immutable;
alter table public.customer_ledger enable trigger customer_ledger_immutable;

commit;