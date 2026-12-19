# Panthera Bot

An automated restock monitor and checkout bot. Panthera watches product pages across supported retailers and buys an item as soon as it comes back in stock, using your saved account, shipping, and payment details.

> **Status:** Early development. The monorepo skeleton is in place: a Hono API server and a React dashboard that shows the server's live health. Monitoring and checkout are not built yet (see [Roadmap](#roadmap)).

---

## Running the Project

### Prerequisites

- **Node.js 24** (the repo requires `>=24 <25`; a `.node-version` file is included for version managers like fnm, nvm or Volta).
- **pnpm 12.29.0**, provided by **Corepack**, which ships with Node. You don't need to install pnpm globally.

### First-time setup

```sh
corepack enable            # lets Node provide the pinned pnpm version
pnpm install               # installs all workspace dependencies
cp .env.example .env       # optional: local settings (see Configuration)
```

### Start in development

```sh
pnpm dev
```

This builds the shared packages once, then runs everything in watch mode:

| What      | URL                              | Notes                                        |
| --------- | -------------------------------- | -------------------------------------------- |
| Dashboard | http://127.0.0.1:5173            | Vite dev server with hot reload              |
| API       | http://127.0.0.1:8787/api        | Hono server, restarts on file changes        |
| Health    | http://127.0.0.1:8787/api/health | Returns `{ status, version, uptimeSeconds }` |

The dashboard calls the API through Vite's `/api` proxy, so both run on the same origin and no CORS is needed. Stop everything with `Ctrl+C`. The server finishes in-flight requests before exiting; press `Ctrl+C` again to force it.

### Run a production build

```sh
pnpm build                                 # compiles every package and the dashboard
pnpm --filter @panthera/server start       # runs the compiled server with NODE_ENV=production
```

The built dashboard is written to `apps/web/dist/`. Serving it from the server is planned for a later phase.

### Configuration

Settings are read from environment variables. The server and the dashboard's dev proxy also load the repo-root `.env` file if it exists. Variables already set in your shell take precedence over `.env`.

| Variable    | Default       | Meaning                                                                                                                          |
| ----------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`      | `127.0.0.1`   | Interface the server binds to. Keep loopback; anything else logs a warning, because the bot becomes reachable from your network. |
| `PORT`      | `8787`        | Server port. The dashboard proxy follows it automatically.                                                                       |
| `LOG_LEVEL` | `info`        | `fatal`, `error`, `warn`, `info`, `debug` or `trace`.                                                                            |
| `NODE_ENV`  | `development` | `development` (pretty logs), `production` (JSON logs) or `test`.                                                                 |

Invalid values stop the server at startup with a message naming the bad variable.

### Common commands

Run these from the repo root:

| Command          | What it does                                                                   |
| ---------------- | ------------------------------------------------------------------------------ |
| `pnpm dev`       | Start the server, dashboard and package watchers                               |
| `pnpm build`     | Build every package and app                                                    |
| `pnpm test`      | Run all tests (Vitest)                                                         |
| `pnpm lint`      | ESLint with zero warnings allowed                                              |
| `pnpm typecheck` | TypeScript project-wide type check                                             |
| `pnpm format`    | Format all files with Prettier                                                 |
| `pnpm check`     | Format check, lint, type check and tests. CI runs this; run it before pushing. |

To work on one package, use pnpm's filter, for example `pnpm --filter @panthera/server test` or `pnpm --filter @panthera/web dev`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for branch naming, commit conventions and coding standards.

---

## Goals

- **Fast detection.** Notice restocks within seconds of an item going live.
- **Reliable checkout.** Get from "in stock" to "order placed" without a human, and handle the common failure points (carts, queues, session timeouts).
- **Multi-retailer.** One core engine, with a separate module ("site adapter") for each retailer.
- **Safe by default.** Purchase limits, a dry-run mode, and clear logs so the bot never buys more than intended.
- **Easy to configure.** Define tasks (item, size/variant, quantity, max price, account) in a simple config file or UI.

## Planned Retailers

| Retailer       | Priority | Notes                                                |
| -------------- | -------- | ---------------------------------------------------- |
| Pokémon Center | High     | Frequent limited drops; queue system on big releases |
| Amazon         | High     | Variants, third-party sellers, price checks needed   |
| Target         | Medium   | Popular for TCG restocks                             |
| Best Buy       | Medium   | Queue/"please wait" flow on hot items                |
| Walmart        | Low      | Bot protection is aggressive                         |

The list will grow as the adapter system matures.

## How It Will Work

```
┌────────────┐     ┌────────────┐     ┌──────────────┐     ┌──────────────┐
│   Tasks    │ ──▶ │  Monitor   │ ──▶ │   Checkout   │ ──▶ │ Notifications│
│  (config)  │     │ (polling / │     │ (site adapter│     │ (Discord,    │
│            │     │  watching) │     │  per store)  │     │  email, SMS) │
└────────────┘     └────────────┘     └──────────────┘     └──────────────┘
```

1. **Tasks:** You define what to watch: product URL or SKU, variant, quantity, max price, and which account/profile to use.
2. **Monitor:** Checks stock on an interval (or through faster signals where available) and emits an "in stock" event.
3. **Checkout:** The retailer's adapter takes over: add to cart, proceed to checkout, apply saved details, place the order.
4. **Notify:** Reports success, failure, or a manual step it needs (CAPTCHA, 2FA, payment confirmation).

## Core Components

- **Task manager:** Loads, schedules, and tracks tasks and their state.
- **Monitor engine:** Shared polling and stock-detection logic, with per-site parsers.
- **Site adapters:** One module per retailer with a common interface (`checkStock`, `addToCart`, `checkout`, `login`).
- **Profile & secrets store:** Accounts, shipping addresses, and payment references, encrypted at rest.
- **Session manager:** Keeps logins alive and handles cookies and re-authentication.
- **Notifier:** Pluggable alerts (Discord webhook first, then others).
- **Logging & history:** Every check and purchase attempt is recorded for debugging and auditing.

## Tech Stack

The whole project is **TypeScript** (ESM only, strict mode): backend, frontend and shared types.

### In use today

Exact versions are pinned in each `package.json` and the lockfile.

| Area            | Technology                                                                  | Version        |
| --------------- | --------------------------------------------------------------------------- | -------------- |
| Runtime         | Node.js                                                                     | 24 LTS         |
| Package manager | pnpm workspaces (via Corepack)                                              | 12.29.0        |
| Language        | TypeScript                                                                  | 6.0.3          |
| API server      | Hono on `@hono/node-server`                                                 | 5.0.3 / 2.1.13 |
| Validation      | Zod (schemas shared between server and dashboard)                           | 4.6.7          |
| Logging         | pino (JSON, with secret redaction), pino-pretty in dev                      | 10.4.0         |
| Dashboard       | React + Vite                                                                | 19.3 / 8.4     |
| Routing         | TanStack Router (file-based)                                                | 1.171          |
| Data fetching   | TanStack Query + Hono's typed client (`hc`)                                 | 5.108          |
| Styling         | Tailwind CSS + shadcn/ui base setup (no components yet)                     | 4.3            |
| Tests           | Vitest, Testing Library, jsdom                                              | 5.1            |
| Lint and format | ESLint (typescript-eslint, type-aware strict rules) + Prettier              | 10.17 / 3.10   |
| CI              | GitHub Actions (SHA-pinned), gitleaks secret scan, `pnpm audit`, Dependabot | n/a            |

### Security defaults

- The server listens on `127.0.0.1` only, with no CORS. Security headers and a 100 KB request size limit apply to every response.
- Error responses never include stack traces or internal messages. Each one carries a request ID that matches the server log.
- Logs redact passwords, tokens, cookies, authorization headers and any field with "card" in its name.
- Supply chain: exact version pins, newly published packages held back for 1 day (`minimumReleaseAge`), dependency install scripts blocked except `esbuild`, and installs fail on a wrong Node version. These settings live in `pnpm-workspace.yaml`.

### Planned additions

These come in later phases (see the tables below for why each was chosen): Playwright, SQLite + Drizzle ORM, p-queue, Server-Sent Events or WebSocket, OS keychain or master-password encryption for secrets, TanStack Table, Recharts, and later Tauri for a desktop app.

### Why TypeScript and not Rust?

Most of a restock bot's time goes to network round-trips, retailer queues and browser rendering, not CPU. Rust would make the code around those waits faster, but that part takes microseconds. TypeScript gives us:

- **Playwright**, the best browser automation tool, with official TypeScript support. The Rust options are thinner community libraries.
- **Faster changes.** Retailers change their checkout flows often, so we'll spend a lot of time fixing site modules.
- **One language end to end**, with types shared between the backend and the dashboard.

If a heavy part shows up later (for example, watching thousands of products), we can move just the monitor into a small Rust or Go service.

### Full backend plan

| Concern              | Choice                                               | Notes                                                                |
| -------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| Runtime              | Node.js 24 LTS                                       | Bun's Playwright support is still uneven                             |
| API server           | Hono                                                 | Lightweight and type-safe                                            |
| Browser automation   | Playwright                                           | A saved browser profile per account so logins persist                |
| Simple stock checks  | Native `fetch`                                       | For stores with public product or stock data; lighter than a browser |
| Database             | SQLite + Drizzle ORM                                 | One file, no server; Postgres only if it ever goes multi-user        |
| Scheduling           | In-process scheduler + p-queue                       | Limits how many tasks run at once; no Redis until needed             |
| Live updates         | Server-Sent Events or WebSocket                      | Dashboard updates instantly on stock or checkout changes             |
| Validation and types | Zod                                                  | Schemas in a shared package used by backend and frontend             |
| Secrets              | OS keychain (`keytar`) or master-password encryption | Credentials are never stored in plain text                           |

### Full frontend plan

| Concern       | Choice                   | Notes                                                          |
| ------------- | ------------------------ | -------------------------------------------------------------- |
| Build tool    | Vite + React             | A single-page app; the dashboard doesn't need server rendering |
| Routing       | TanStack Router          | Type-safe routes                                               |
| Data fetching | TanStack Query           | Caching, refetching, and live updates                          |
| Tables        | TanStack Table           | Watchlist and checkout history                                 |
| UI            | shadcn/ui + Tailwind CSS | Dashboard-ready components we own                              |
| Charts        | Recharts                 | Stock and price history                                        |

We picked a Vite app over TanStack Start because Start's server rendering and server functions aren't needed when there's already a separate backend. We can move to Start later if that changes.

### Later

- **Tauri** to package the app for the desktop.

## Repo Structure

A pnpm workspace monorepo:

```
apps/
  server/       # @panthera/server: Hono API (today: config, logger, health route, startup/shutdown)
                #   later: scheduler, monitors, checkout
  web/          # @panthera/web: React dashboard (today: live server status)
packages/
  shared/       # @panthera/shared: Zod schemas and types shared by server and dashboard
  sites/        # @panthera/sites: retailer adapter interface and registry (no adapters yet)
docs/
  superpowers/  # design specs and implementation plans
```

The packages compile to `dist/` and the apps import them from there. `pnpm dev`, `lint`, `typecheck` and `test` build them first automatically.

## Features

### Dashboard

- **Watchlist:** each item with its retailer, variant, max price, current stock status, last checked time, and a live status badge.
- **Checkout history:** orders placed, price paid, order number, account used, and time from restock to order.
- **Live activity feed and logs** per task, with screenshots captured when a step fails.
- **Stock and price history** charts per item, to spot restock patterns (day of week, time of day).
- **Account health:** whether each store account is still logged in and has a payment method saved.

### Safety

- **Dry-run mode:** go through every step except "Place Order".
- **Spending limits:** max price per item, total budget per day or week, and max quantity per item.
- **Kill switch:** stop every task at once.
- **Duplicate-order protection:** a task stops after one successful order.

### Reliability

- **Manual-step queue:** when the bot hits a CAPTCHA, 2FA prompt or payment confirmation, it alerts you and opens the browser at that step so you can finish it yourself.
- **Scheduled drops:** start a task at a known release time, with a warm-up beforehand (log in, clear the cart).
- **Retry with backoff**, with per-site request rate limits.

### Notifications

- A Discord webhook first, then optional push notifications (through a PWA or ntfy) and email.
- Configurable alerts: restock spotted, checkout succeeded, checkout failed, or "needs you now".

### Quality of Life

- Add an item by pasting its URL. The bot works out the retailer and pulls the product details automatically.
- Multiple profiles (shipping and payment combinations).
- Import and export of tasks and settings for backups.

## Roadmap

### Phase 0: Foundations (skeleton done)

- Set up the pnpm monorepo (`apps/server`, `apps/web`, `packages/shared`, `packages/sites`)
- Set up linting, formatting, testing, and CI
- Define the site adapter interface and the task config format

### Phase 1: Monitoring MVP

- Stock monitoring for one retailer (likely Pokémon Center)
- Discord/desktop notifications when an item restocks
- No purchasing yet. Validate detection speed and accuracy first

### Phase 2: Checkout MVP

- Automated checkout for the first retailer
- Dry-run mode (go through every step except the final "Place Order")
- Purchase safeguards: max price, max quantity, one-order-per-task

### Phase 3: Multi-Retailer

- Add an Amazon adapter
- Generalize shared logic out of the first two adapters
- Run multiple tasks concurrently

### Phase 4: Usability & Hardening

- Dashboard for watchlist, checkout history, logs and account health
- Better handling of queues, CAPTCHAs (manual hand-off), and 2FA
- Retry/backoff strategies and better error reporting

### Phase 5: Expansion

- More retailers (Target, Best Buy, etc.)
- Scheduled drops (start tasks at a known release time)
- Optional deployment to a server/VPS for 24/7 uptime

## Open Questions

- **Secrets:** OS keychain vs. master-password encryption.
- **Hosting:** run locally, or on a VPS for 24/7 uptime.

## Responsible Use

Automated purchasing may go against some retailers' Terms of Service, and accounts can be flagged or banned. This project is meant for personal use: buying items for yourself at retail price, within the purchase limits each store sets. Respect rate limits, and don't use it to hoard stock.

## License

TBD
