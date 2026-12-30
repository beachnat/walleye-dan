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

## Database mode (branch `real-db`)

```
NEXT_PUBLIC_DATA_SOURCE=database npm run dev
```

runs the same screens against a database through `/api/state` and `/api/rpc`. With no `DATABASE_URL` it starts a
throwaway Postgres in memory with the sample data, so two browsers see the same schedule. With `DATABASE_URL` set it
uses that Postgres (apply `supabase/migrations` first). See `.env.example`.

- `src/server/repo.ts`: bookings, rules run, Sunday lock and send
- `src/server/state.ts`: what the admin screens read and write
- `npm test` runs the rules, the schema and the database layer against an in-memory Postgres

Sign-in: with a real database the admin API needs a signed-in Supabase user whose email is in `ADMIN_EMAILS`. The customer booking page has its own public endpoints under `/api/public` (choices, open times, book), which re-check everything on the server.

Settings (ice season dates, start times, rates, boat limits, card fee, phone) are edited on the Guides, houses & settings page and
stored in the `settings` table (`0003_settings.sql`). Invitation and password-reset emails must link to
`/auth/confirm?token_hash=...&type=invite|recovery`; see the Supabase email templates. Online bookings are limited per visitor
address per hour, and a hidden form field catches simple bots.
