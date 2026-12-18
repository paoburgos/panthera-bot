# Panthera Bot

An automated restock monitor and checkout bot. Panthera watches product pages across supported retailers and buys an item as soon as it comes back in stock, using your saved account, shipping, and payment details.

> **Status:** Early development. The monorepo skeleton (a Hono server and a Vite dashboard showing server health) is in place; no monitoring or checkout yet. The tech stack is chosen (see [Tech Stack](#tech-stack)), and this document lays out the goals, features and roadmap.

---

## Getting Started

```sh
corepack enable
pnpm install
cp .env.example .env
pnpm dev
```

The server listens on `127.0.0.1:8787` and the dashboard on `http://127.0.0.1:5173`. The root `.env` is read by the server and by the dashboard's dev proxy, so changing `PORT` there moves both; variables already set in your shell take precedence. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow.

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

The whole project is **TypeScript**: backend, frontend and shared types.

### Why TypeScript and not Rust?

Most of a restock bot's time goes to network round-trips, retailer queues and browser rendering, not CPU. Rust would make the code around those waits faster, but that part takes microseconds. TypeScript gives us:

- **Playwright**, the best browser automation tool, with official TypeScript support. The Rust options are thinner community libraries.
- **Faster changes.** Retailers change their checkout flows often, so we'll spend a lot of time fixing site modules.
- **One language end to end**, with types shared between the backend and the dashboard.

If a heavy part shows up later (for example, watching thousands of products), we can move just the monitor into a small Rust or Go service.

### Backend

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

### Frontend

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
  server/       # API, scheduler, monitors, checkout
  web/          # dashboard
packages/
  shared/       # Zod schemas, shared types
  sites/        # one module per retailer (pokemon-center, amazon, ...)
```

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

### Phase 0: Foundations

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
