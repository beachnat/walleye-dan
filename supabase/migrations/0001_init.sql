-- Walleyedan scheduling: database schema (Postgres / Supabase).
-- Card numbers are never stored here.

create extension if not exists btree_gist;

create type season as enum ('summer', 'winter');
create type booking_status as enum ('hold', 'confirmed', 'cancelled', 'completed');
create type booking_source as enum ('phone', 'online');
create type house_kind as enum ('day', 'sleeper', 'snobear');
create type half_day as enum ('AM', 'PM');

-- Guides. Rank 1 is highest; Dan is always 1. Shelley reorders these.
create table guides (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  rank int not null,
  active boolean not null default true,
  works_summer boolean not null default true,
  works_winter boolean not null default true,
  -- Customers can pick this guide on the public booking page. Off for Dan.
  requestable_online boolean not null default true,
  -- The rules may give this guide unrequested trips. When off, only Shelley fills this guide's schedule.
  auto_assign boolean not null default true,
  -- Private link to a guide's own schedule; no login needed.
  schedule_token uuid not null default gen_random_uuid() unique,
  constraint guides_rank_unique unique (rank) deferrable initially deferred
);

create table lakes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text  -- abbreviation used in the paper book, e.g. NL
);

-- Fish houses, the SnoBear and the pontoon. Lake and location change by season.
create table houses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind house_kind not null default 'day',
  size text,
  capacity int not null check (capacity > 0),
  lake_id uuid references lakes(id),
  location text,
  active boolean not null default true
);

-- Season dates are set by Shelley each year because ice-in and ice-out move.
create table seasons (
  id uuid primary key default gen_random_uuid(),
  mode season not null,
  starts_on date not null,
  ends_on date not null,
  check (ends_on >= starts_on)
);

create table rates (
  id uuid primary key default gen_random_uuid(),
  mode season not null,
  label text not null,          -- e.g. 'Guided trip', 'Fish house', 'SnoBear'
  hours numeric(4, 1) not null,
  price numeric(8, 2) not null,
  guests_included int not null default 3,
  extra_guest_per_hour numeric(6, 2) not null default 0
);

-- A guide off, or a house closed, for half a day.
create table blockouts (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid references guides(id) on delete cascade,
  house_id uuid references houses(id) on delete cascade,
  day date not null,
  half half_day not null,
  reason text,
  check ((guide_id is null) <> (house_id is null)),
  unique nulls not distinct (guide_id, house_id, day, half)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  -- Digits only, so "(218) 555-0101" and "218-555-0101" are the same customer.
  phone_digits text generated always as (nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '')) stored,
  email text,
  billing_address text,
  staying_at text,
  notes text,
  created_at timestamptz not null default now()
);
create unique index customers_phone_unique on customers (phone_digits) where phone_digits is not null;

create table bookings (
  id uuid primary key default gen_random_uuid(),
  season season not null,
  customer_id uuid not null references customers(id),
  during tstzrange not null check (not isempty(during)),
  status booking_status not null default 'confirmed',
  source booking_source not null,
  adults int not null default 1 check (adults >= 0),
  children int not null default 0 check (children >= 0),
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
  -- Set when Shelley puts a trip on a guide herself. Rule reruns leave these alone.
  placed_by_hand boolean not null default false,
  requested_house_id uuid references houses(id),
  house_id uuid references houses(id),
  group_id uuid,                     -- one party across several boats
  guide_told_at timestamptz,
  paid boolean not null default false,
  quoted_price numeric(8, 2),
  created_at timestamptz not null default now(),
  check (adults + children > 0),
  check (season = 'summer' or status = 'cancelled' or house_id is not null),

  -- The database itself refuses double bookings, whichever screen the change comes from.
  constraint no_guide_overlap exclude using gist (guide_id with =, during with &&)
    where (guide_id is not null and status in ('hold', 'confirmed')),
  constraint no_house_overlap exclude using gist (house_id with =, during with &&)
    where (house_id is not null and status in ('hold', 'confirmed'))
);
create index bookings_during_idx on bookings using gist (during);
create index bookings_customer_idx on bookings (customer_id);

-- The Sunday routine: a Monday-to-Sunday week locks at noon and is sent at 2 pm Central.
create table weeks (
  week_start date primary key check (extract(isodow from week_start) = 1),
  locked_at timestamptz,
  sent_at timestamptz
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id) on delete cascade,
  guide_id uuid references guides(id),
  trigger text not null,  -- weekly_schedule, last_minute, requested, changed, cancelled
  channel text not null,  -- email, later sms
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
