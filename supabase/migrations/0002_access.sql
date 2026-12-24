-- Who can touch what. Supabase provides the `authenticated` and `anon` roles.
-- Only a signed-in admin (Shelley) reads or writes these tables directly.
-- The public booking page and guide schedule links never query tables; they go
-- through server-side code that checks availability and returns only what is needed.

do $$
declare t text;
begin
  foreach t in array array['guides','lakes','houses','seasons','rates','blockouts','customers','bookings','weeks','notifications','audit_log']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy admin_all on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;
