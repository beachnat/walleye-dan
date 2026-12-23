-- Walleyedan scheduling: first draft of the real schema (Postgres / Supabase).
-- The prototype does not use this yet; it stores sample data in the browser.
-- Card numbers are never stored here.

create extension if not exists btree_gist;

create type season as enum ('summer', 'winter');
create type booking_status as enum ('hold', 'confirmed', 'cancelled', 'completed');
create type booking_source as enum ('phone', 'online');
create type house_kind as enum ('day', 'sleeper', 'snobear');
create type half_day as enum ('AM', 'PM');

create table guides (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  rank int not null,                 -- 1 is highest; Dan is always 1
  active boolean not null default true,
  schedule_token uuid not null default gen_random_uuid()  -- private read-only schedule link
);

create table lakes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text                          -- abbreviation used in the paper book
);

create table houses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind house_kind not null default 'day',
  size text,
  capacity int not null,
  lake_id uuid references lakes(id),
  location text,                     -- where it sits this season
  active boolean not null default true
);

create table blockouts (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid references guides(id) on delete cascade,
  house_id uuid references houses(id) on delete cascade,
  day date not null,
  half half_day not null,
  reason text,
  check ((guide_id is null) <> (house_id is null))
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  billing_address text,
  notes text
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  season season not null,
  customer_id uuid not null references customers(id),
  during tstzrange not null,         -- start and end of the trip or stay
  status booking_status not null default 'confirmed',
  source booking_source not null,
  adults int not null default 1,
  children int not null default 0,
  child_ages text,
  fishing int,                       -- null means the whole party
  lake_id uuid references lakes(id), -- null means guide's choice
  staying_at text,
  species text,
  referral text,
  notes text,
  pontoon boolean not null default false,
  overnight boolean not null default false,
  requested_guide_id uuid references guides(id),
  guide_id uuid references guides(id),
  placed_by_hand boolean not null default false,  -- reruns leave these alone
  requested_house_id uuid references houses(id),
  house_id uuid references houses(id),
  group_id uuid,                     -- one party across several boats
  guide_told_at timestamptz,
  paid boolean not null default false,
  quoted_price numeric(8, 2),
  created_at timestamptz not null default now(),
  check (season = 'summer' or house_id is not null),

  -- The database itself refuses double bookings, whichever screen the change comes from.
  constraint no_guide_overlap exclude using gist (guide_id with =, during with &&)
    where (guide_id is not null and status in ('hold', 'confirmed')),
  constraint no_house_overlap exclude using gist (house_id with =, during with &&)
    where (house_id is not null and status in ('hold', 'confirmed'))
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id) on delete cascade,
  guide_id uuid references guides(id),
  trigger text not null,             -- weekly_schedule, last_minute, requested, changed, cancelled
  channel text not null,             -- email, later sms
  sent_at timestamptz,
  status text
);

create table audit_log (
  id bigint generated always as identity primary key,
  booking_id uuid,
  actor text not null,
  at timestamptz not null default now(),
  before jsonb,
  after jsonb
);
