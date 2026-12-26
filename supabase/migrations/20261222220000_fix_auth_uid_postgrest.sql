-- PostgREST exposes JWT claims as request.jwt.claim.* and request.jwt.claims JSON.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(trim(both '"' from (current_setting('request.jwt.claims', true)::json ->> 'sub')), ''),
      nullif(current_setting('app.current_user_id', true), '')
    ),
    ''
  )::uuid
$$;