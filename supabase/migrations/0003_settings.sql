-- Settings Shelley edits (seasons, start times, rates) and a log used to slow down junk bookings.
-- Run once in the Supabase SQL editor, after 0001 and 0002.

create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- One row per online booking attempt. The address is stored only as a one-way hash.
create table if not exists booking_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists booking_attempts_recent on booking_attempts (ip_hash, at);

alter table settings enable row level security;
alter table booking_attempts enable row level security;
drop policy if exists admin_all on settings;
create policy admin_all on settings for all to authenticated using (true) with check (true);
drop policy if exists admin_all on booking_attempts;
create policy admin_all on booking_attempts for all to authenticated using (true) with check (true);
