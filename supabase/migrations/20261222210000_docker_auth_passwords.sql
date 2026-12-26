-- Docker local auth (Express GoTrue-compatible) password storage.

alter table auth.users
  add column if not exists encrypted_password text,
  add column if not exists email_confirmed_at timestamptz,
  add column if not exists aud text default 'authenticated',
  add column if not exists role text default 'authenticated';

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('app.current_user_id', true), '')
  )::uuid
$$;