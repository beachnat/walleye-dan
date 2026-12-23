# walleye-dan

Online scheduling for Walleyedan's Guide Service. This branch holds the phase 1
prototype: Shelley's admin calendar, modelled on her paper scheduling book.

## Run it

```
npm install
npm run dev      # http://localhost:3000
npm test         # guide assignment rules
```

## What the prototype does

- Day view with a column per guide in open water season and a column per fish house in ice season, each split into morning and afternoon.
- Add, edit, hold, cancel and delete bookings, with the fields from the paper intake card (no card details).
- Drag a trip to another guide or house. A trip Shelley places by hand is marked "Placed".
- Multi-boat parties: set Boats on a new booking to create linked trips.
- Mark a guide off, or a house closed, for a half day.
- "Run rules for this week": unrequested trips are sorted largest party first within each half day and matched to free guides in rank order. Requested and hand-placed trips stay put.
- Week review: lock the week and run the rules (stands in for Sunday noon), review, then send (stands in for 2 pm). Shows what each guide would be sent, their own trips only.
- Customers page: a searchable list built from the bookings, with each customer's trip history. Typing a returning customer's name in a new booking fills in their phone and email.
- Customer booking page (`/book`): pick a date, hours and party size, see which start times are open, optionally request a guide or house, get a price estimate, and book. The trip appears on the schedule at once, with no guide unless one was requested.
- Guides & houses page: reorder the ranking, add or remove guides, edit houses and their lake and location.

## What it does not do yet

- Data is sample data saved in the browser (`src/lib/store.tsx`). There is no sign-in and no shared online calendar yet.
- No real notifications. The Sunday lock and send are buttons, not timed.
- Seasons are a placeholder (December to March is ice).

`supabase/migrations/0001_init.sql` is a first draft of the real database schema.
Guide names, rank order and house names come from the scheduling book; customers in the sample data are invented.
