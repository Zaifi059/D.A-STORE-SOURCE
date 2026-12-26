-- Re-seed storefront collections if the table was cleared (idempotent).

insert into public.categories (name, slug, sort_order, is_active) values
  ('Shirts', 'shirts', 1, true),
  ('T-Shirts', 't-shirts', 2, true),
  ('Pants', 'pants', 3, true),
  ('Suits', 'suits', 4, true),
  ('Shoes', 'shoes', 5, true),
  ('Accessories', 'accessories', 6, true)
on conflict (slug) do update set
  name = excluded.name,
  sort_order = excluded.sort_order,
  is_active = true,
  updated_at = now();