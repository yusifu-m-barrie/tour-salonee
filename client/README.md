# Tour Salone

For a concise explanation of the product goals, current tools, workflows and
scope, see the [project overview](../PROJECT_OVERVIEW.md).

The customer-facing site and tourism management workspace use the Next.js App
Router. PostgreSQL stores user accounts, provider applications, staff
invitations, destinations, tour packages, bookings, visit check-ins, payment
ledger entries, reviews, notifications and audit events.

## Run the website

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Create a production build
with `npm run build`, then serve it with `npm start`.

## Neon PostgreSQL and account setup

1. In Neon, use project `red-sound-70948994` and branch
   `br-weathered-night-bmvizy8q` for development. Confirm the branch is the
   intended development branch before connecting the app; schema setup creates
   tables and indexes on its first database connection.
2. Copy the branch's PostgreSQL connection string from the Neon Console and set
   it as `DATABASE_URL` in the Next.js service. Keep the connection string
   private; do not paste it into source files, commits or chat.
3. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and
   `ADMIN_SETUP_KEY`. Generate a long random setup key and keep both values
   server-only; do not use a `NEXT_PUBLIC_` prefix. Set `DATABASE_SSL=true`
   only if your PostgreSQL provider requires TLS. Dashboard photos are stored
   locally during development (up to 50 photos per property, destination or
   package and one profile photo; JPEG, PNG, WebP and GIF are supported). For
   deployment, mount persistent storage and set `PROPERTY_UPLOAD_DIRECTORY` to
   its absolute path.
4. Start the website and open [http://localhost:3000/admin/setup](http://localhost:3000/admin/setup).
   Create the first owner account with the setup key. Initial setup is one-time.
5. Sign in at [http://localhost:3000/login](http://localhost:3000/login).
   The owner adds every account except travellers: open **Users** in the
   administrator dashboard and choose **Add user**. The person signs in with the
   temporary password and is asked to change it. The owner can also send an
   invite link, which is single-use and expires after 72 hours. From the same panel, the owner can edit or revoke pending
   invitations, edit accepted staff details and roles, or remove access by
   suspending an account and revoking its active sessions. Staff history is
   retained; editing an invitation refreshes its link and invalidates the old one.
6. Travellers can register at [http://localhost:3000/register](http://localhost:3000/register) and sign in at `/login`.
   Public registration creates traveller accounts only. Applications sent by
   businesses before this rule can still be approved or rejected in the
   dashboards.
7. The owner manages stays, users and staff access from the administrator
   dashboard. Authority administrators use `/authority` to
   publish destinations and issue tourism announcements.
8. Providers manage tour packages, respond to booking requests,
   record offline payments and check in completed visits from `/workspace`.
   Travellers use `/workspace` to manage their profile, bookings, saved items,
   payment history, reviews and notifications.

After five failed sign-ins for one email address within 15 minutes, sign-in for
that address is blocked until the 15 minutes are over. A correct password resets
the count. A browser that has signed in to the account in the last 90 days has a
count of its own, so other people's wrong passwords do not block it.

When deployed, set `CLIENT_IP_HEADER` (see `.env.example`) to also limit each
visitor address to 30 failed sign-ins in 15 minutes across all accounts. Without
it, that second limit is off.

Anyone can browse hotels and places. Booking needs a traveller account: the
form sends visitors to sign in or register and brings them back with their
choices kept. For a hotel, the traveller chooses the check-in date, number of
nights, room type (with its bed), number of rooms and guests. Each booking
starts as `pending` and is then accepted or rejected:

- the owner and authority administrators can answer any booking, including tours;
- an accommodation manager answers bookings for the properties they are put in
  charge of (the "Hotel admin" field in the property editor);
- a destination manager answers destination visits.

Everyone who can answer a stay or visit request is notified when it arrives.
Staff and providers see unread notifications at the top of their dashboard.

A pending or accepted stay holds its rooms, so a room type cannot be booked
twice for the same night. Rejecting or cancelling frees it. Room types are
entered in the property editor; a property with a price but no room types asks
for a single, double or twin bed instead. No payment is collected online.

The property editor has an Orange Money and an Afrimoney number for each hotel.
Travellers see them only after their booking is accepted; they are never sent to
public pages. Every change is recorded with who made it, shown as "Payment number
history" in the editor, and sent to the hotel admin as a notification.

Once a stay is accepted, the traveller pays the hotel by Orange Money or
Afrimoney and sends the transaction ID with a picture of it from `/workspace`.
The hotel admin (or the owner or an authority administrator) confirms or rejects
it under "Payments to check"; after a rejection the traveller can send it again.
Staff can also record a payment themselves, such as cash. One transaction ID
cannot be used for two bookings. The pictures are kept in the `payment_proofs`
table, and only the traveller and the staff in charge can open them.
The ID is not checked with Orange or Africell, so staff confirm the money has
arrived first. A paid stay can be marked as refunded, and staff are told when a
traveller cancels.

The repository's `.vscode/mcp.json` configures the Neon MCP server with OAuth,
scoped to the Neon project above and enabling branch, schema and query tools.
Secret values are hidden from MCP results. Reload VS Code and authorize Neon
when prompted, then select the named branch when using Neon tools. This agent
connection is separate from the app's `DATABASE_URL`.

If the app is deployed at a non-local URL, optionally set `APP_BASE_URL` to
the public origin so generated administrator invitations use that domain.

## Places and hotels

Run `npm run seed:places` to add real beaches, islands, parks, museums and
hotels from `src/data/places.js`. It can be run again safely: records that
already exist are left alone, so dashboard edits are kept. Hotels are added
without a nightly rate and show "Rate on request" until the owner sets one.
Photos are in `public/places`, with authors and licences in
`src/data/photo-credits.js` and on the `/photo-credits` page.

When PostgreSQL is not configured, the public site shows clearly labelled
illustrative content from `src/data/stays.js`. Add verified stays through the
administrator dashboard and destinations through the authority workspace.
Tour booking requests are confirmed or rejected by providers. Payment records
are an offline ledger only: Tour Salone does not collect or process payments.
Provider check-ins are used for destination and visitor-origin statistics.

## Travel navigation

The main menu has Beaches, Hotels, Islands and Things to do. Each place has its
own page at `/places/[slug]` with photos and a visit reservation form.
Traveller and provider
accounts share PostgreSQL identity and secure sessions with the staff
workspace; public signup cannot assign administrative roles.

## Tests and project structure

Run the focused checks with `npm test` and create an optimized build with
`npm run build`.

- `src/app/` — Next.js pages, layout, API routes and global styles
- `src/components/` — public navigation, role dashboards and management screens
- `src/data/stays.js` — preview stays used without a database
- `src/data/places.js` — real places and hotels copied in by `npm run seed:places`
- `src/lib/search.js` — search and filter rules for stays and places
- `src/lib/postgres.js` — PostgreSQL pool and application schema
- `src/lib/admin-auth.js` — shared user sessions, cookie and access helpers
- `src/lib/sign-in-limit.js` — limit on sign-in attempts
- `src/lib/staff-notifications.js` — who is told about new stay and visit requests
- `src/lib/access-control.js` — account roles and invitation/application role lists
- `src/lib/account-data.js` — registration validation and account onboarding rules
- `src/lib/property-data.js` — property serialization, reads and validation
