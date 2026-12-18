# Tour Salone — Project Overview

## What the system is for

Tour Salone is a Sierra Leone-focused tourism platform. It is intended to help
travellers discover places to stay, destinations and local tour packages, while
giving tourism authorities and service providers tools to manage listings,
applications and bookings.

The product goal is a polished, responsive, locally relevant experience:

- Help visitors explore Sierra Leone and compare accommodation and tour options.
- Give tourism providers a way to apply, publish packages and manage booking
  requests.
- Give tourism authority staff tools to review providers, publish destinations
  and share announcements.
- Give the platform owner tools to manage accommodation listings, staff access
  and platform activity.
- Give travellers a workspace for their bookings, saved items, profile and
  notifications.
- Let travellers reserve accommodation and destination visits in no-charge
  test mode.

The visual direction uses familiar travel-booking patterns, adapted for Tour
Salone and Sierra Leone. It is not intended to reproduce another booking
service's exact branding or design.

## Tools and technologies in the current application

| Tool | How it is used |
| --- | --- |
| **Visual Studio Code** | The development environment for editing and running the project. |
| **Node.js and npm** | Run the application scripts, install dependencies, run tests and build for production. |
| **Next.js 15 App Router** | Serves the website pages and the application's backend API routes from the `client` project. |
| **React 19** | Builds interactive pages, forms and role-specific workspaces. |
| **JavaScript (ES modules)** | The current application code is JavaScript; the project is not currently set up as a TypeScript application. |
| **Neon PostgreSQL and `pg`** | The hosted database for accounts, sessions, invitations, properties, destinations, packages, bookings, payments, check-ins, reviews and other application records. The app connects through `DATABASE_URL`. |
| **CSS** | Provides the responsive site and dashboard styling in the Next.js application. |
| **lucide-react** | Supplies interface icons. |
| **bcryptjs** | Hashes account passwords before they are stored. |

### Application structure

- `client/src/app/` — public pages, dashboard pages and Next.js API routes.
- `client/src/components/` — reusable site, form and dashboard interfaces.
- `client/src/lib/postgres.js` — PostgreSQL connection pool and schema setup.
- `client/src/lib/access-control.js` — account roles and access groupings.
- `client/src/lib/admin-auth.js` — session and authentication helpers.
- `client/src/lib/` — shared validation and data-handling helpers.
- `client/.env.example` — names and descriptions of server configuration values.

## Main areas and user workflows

### Public website

Travellers can browse accommodation, attractions and destinations, and view
tour packages. The site includes informational travel guides for flights, car
hire and airport transfers. Those guides are not live transport search or
booking systems.

### Accounts and provider onboarding

- Travellers can register and manage an account.
- Tourism operators, tour guides, accommodation managers and transport
  providers can apply for an account.
- Provider applications start pending and are reviewed by an authorized
  tourism authority administrator.
- Public registration cannot create administrator or staff accounts.

### Platform owner and staff

The owner can create and manage accommodation listings, invite staff, manage
staff access and review platform activity. Invitations are single-use and
expire. Removing staff access suspends the account and revokes its active
sessions; records are retained.

### Tourism authority

Tourism authority administrators can review provider applications, publish
destinations and issue tourism announcements. Destination managers have
authority-scoped access.

### Service providers

Approved providers use the workspace to manage tour packages and booking
requests. The platform supports booking status updates, offline payment
records, tour check-ins and visitor-origin information.

### Travellers

The traveller workspace supports profile management, upcoming and past
bookings, saved items, payment history, reviews and notifications.

## Data, uploads and integrations

- The application initializes its required PostgreSQL schema when it connects
  to the configured database. Neon project `red-sound-70948994` branch
  `br-weathered-night-bmvizy8q` is the intended development target; configure
  the branch's private connection string as `DATABASE_URL` before running the
  app against it.
- `.vscode/mcp.json` configures Neon MCP with OAuth and project-level scoping
  for branch, schema and query operations. Reload VS Code and authorize access
  before using MCP; this is separate from the app's database connection.
- Uploaded property, destination and package photos are stored on the local
  filesystem in development. A deployment needs persistent storage configured
  with `PROPERTY_UPLOAD_DIRECTORY`.
- `DATABASE_URL` configures PostgreSQL. `ADMIN_SETUP_KEY` is used only for the
  one-time initial owner setup. Keep both values server-side in
  `client/.env.local`; do not commit secrets or expose them as public
  environment variables.
- Payment information is an offline ledger. The application does not collect
  card or mobile-money payments.
- Reservations for published properties and destinations are test-mode only.
  Stay availability is checked against configured room/unit inventory, test
  reservations are confirmed, and no payment is collected.

## Run and verify locally

Run these commands from the repository root in PowerShell:

```powershell
cd .\client
npm install
Copy-Item .env.example .env.local
```

Edit `client/.env.local` with the PostgreSQL connection and one-time owner
setup key, then start the app:

```powershell
$env:PORT = "3010"
npm run dev
```

Open `http://localhost:3010`. The default Next.js development port is `3000`;
set `PORT` when that port is already in use. Initial owner setup is at
`/admin/setup`, and the admin sign-in page is at `/admin/login`.

Useful commands, run from `client`:

```powershell
npm test
npm run build
npm start
```

The operational setup and deployment steps are documented in
[client/README.md](./client/README.md).

## Current scope boundaries

- The application provides tourism discovery and booking-request workflows,
  not a live flight, car-hire or airport-transfer inventory.
- Booking payments are recorded for operational tracking; they are not
  processed by a payment gateway.
- Live transport search and online payment processing are outside the current
  application scope.
