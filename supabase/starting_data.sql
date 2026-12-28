-- Starting data for a new Walleyedan database: guides, lakes and fish houses.
-- Run once, after the two migrations. No customers or bookings are created.
-- Everything here can be changed later on the Guides & houses page.

insert into guides (name, rank, requestable_online, auto_assign) values
  ('Dan', 1, false, false),   -- Shelley fills Dan's schedule herself
  ('Dustin', 2, true, true),
  ('Matt', 3, true, true),
  ('Alex', 4, true, true),
  ('Chuck', 5, true, true),
  ('Bruce', 6, true, true);

insert into lakes (name) values
  ('Gull'), ('Whitefish Chain'), ('North Long'), ('Pelican'), ('Mille Lacs');

-- Names from the scheduling book; capacities and lakes are placeholders for Shelley to correct.
insert into houses (name, kind, capacity, lake_id) values
  ('Our Castle', 'sleeper', 6, (select id from lakes where name = 'Gull')),
  ('Ice Castle', 'sleeper', 4, (select id from lakes where name = 'Gull')),
  ('T-House', 'day', 4, (select id from lakes where name = 'Gull')),
  ('8x17', 'day', 6, (select id from lakes where name = 'North Long')),
  ('SnoBear', 'snobear', 4, (select id from lakes where name = 'Gull'));
