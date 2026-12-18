# Tour Salone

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

## Railway PostgreSQL and account setup

1. Add a PostgreSQL service to your Railway project. The app creates its
   required tables and indexes on its first database connection.
2. Set `DATABASE_URL` for the Next.js service to Railway's PostgreSQL
   connection string. For local development, use a Railway public connection
   URL if enabled; Railway's private/internal URL is only reachable by services
   inside Railway.
3. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and
   `ADMIN_SETUP_KEY`. Generate a long random setup key and keep both values
   server-only; do not use a `NEXT_PUBLIC_` prefix. Set `DATABASE_SSL=true`
   only if your PostgreSQL provider requires TLS. Dashboard photos are stored
   locally during development (up to 50 photos per property, destination or
   package and one profile photo; JPEG, PNG, WebP and GIF are supported). For deployment,
   mount persistent storage and set `PROPERTY_UPLOAD_DIRECTORY` to its
   absolute path.
4. Start the website and open [http://localhost:3000/admin/setup](http://localhost:3000/admin/setup).
   Create the first owner account with the setup key. Initial setup is one-time.
5. Sign in at [http://localhost:3000/admin/login](http://localhost:3000/admin/login).
   The tourism authority workspace can review provider applications. The owner
   can invite internal staff; each invitation is single-use and expires after
   72 hours. From the staff access panel, the owner can edit or revoke pending
   invitations, edit accepted staff details and roles, or remove access by
   suspending an account and revoking its active sessions. Staff history is
   retained; editing an invitation refreshes its link and invalidates the old one.
6. Travellers can register and sign in at [http://localhost:3000/account](http://localhost:3000/account).
   Tourism operators, guides, accommodation managers and transport providers
   can apply there; applications remain pending until an authority administrator
   approves or rejects them. Public registration cannot create staff accounts.
7. The owner manages stays, users and staff access from the administrator
   dashboard. Authority administrators use `/authority` to review providers,
   publish destinations and issue tourism announcements.
8. Approved providers manage tour packages, respond to booking requests,
   record offline payments and check in completed visits from `/workspace`.
   Travellers use `/workspace` to manage their profile, bookings, saved items,
   payment history, reviews and notifications.

If the app is deployed at a non-local URL, optionally set `APP_BASE_URL` to
the public origin so generated administrator invitations use that domain.

When PostgreSQL is not configured, the public site shows clearly labelled
illustrative content from `src/data/stays.js`. Existing Sanity documents are
not imported automatically; add verified stays through the administrator
dashboard and destinations through the authority workspace. Tour booking
requests are confirmed or rejected by providers. Payment records are an
offline ledger only: Tour Salone does not collect or process payments. Provider
check-ins are used for destination and visitor-origin statistics.

## Travel navigation

The site includes localized planning guides for flights, car hire and airport
transfers, plus the stays and attractions pages. These are informational
guides, not live transport search or booking services. Traveller and provider
accounts share PostgreSQL identity and secure sessions with the staff
workspace; public signup cannot assign administrative roles.

## Tests and project structure

Run the focused checks with `npm test` and create an optimized build with
`npm run build`.

- `src/app/` — Next.js pages, layout, API routes and global styles
- `src/components/` — public navigation, role dashboards and management screens
- `src/data/stays.js` — preview stays, destinations and experiences
- `src/lib/postgres.js` — PostgreSQL pool and application schema
- `src/lib/admin-auth.js` — shared user sessions, cookie and access helpers
- `src/lib/access-control.js` — account roles and invitation/application role lists
- `src/lib/account-data.js` — registration validation and account onboarding rules
- `src/lib/property-data.js` — property serialization, reads and validation

The older standalone Express API is not connected to this Next.js dashboard.
