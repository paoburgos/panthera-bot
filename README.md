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

| Retailer       | Priority       | Notes                                                                                                                                                                    |
| -------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Amazon         | High (Phase 1) | Product pages load for plain requests; seller and price checks needed ([spike findings](#spike-findings-2026-12))                                                        |
| Pokémon Center | High (Phase 1) | Frequent limited drops; behind Imperva bot protection, so it needs a visible browser and you to solve its checks ([details](#pokémon-center-human-in-the-loop-proposed)) |
| Target         | Medium         | Popular for TCG restocks; pages load for plain requests                                                                                                                  |
| Best Buy       | Medium         | Queue/"please wait" flow on hot items; its stock data endpoints are disallowed in `robots.txt`, so stock comes from product pages                                        |
| Walmart        | Low            | Bot protection is aggressive                                                                                                                                             |

Retailers are plug-ins. Each one is an adapter, and you choose which to use by enabling it and pasting its product URLs (see [Choosing retailers](#choosing-retailers)).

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

## Phase 1 Design: Restock Monitor (Draft)

> **Status:** Draft for review. Nothing here is built yet. The owner's decisions are listed in [Phase 1 decisions](#phase-1-decisions). Items marked **(proposed)** are starting values to confirm or tune, mostly after the product-page experiments. **Phase 1 targets Amazon and Pokémon Center**, with retailers as adapters you can enable or disable.

### Spike findings (2026-12)

A short throwaway experiment tested whether each retailer can be monitored without getting around bot protection. It made only a handful of requests, identified itself honestly, and saved nothing to the repo.

| Retailer       | Plain HTTP request                                                                                                                             | Real browser (Playwright, no disguises)               | `robots.txt`                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pokémon Center | Blocked on the homepage and a product page: a 1 KB Imperva (Incapsula) bot-check page instead of content                                       | Blocked: Imperva shows an hCaptcha "I am human" check | Disallows its stock and price data (`/availabilities`, `/items`, `/prices`, `/cortex`, `/site/*/resourceapi/`)                                                                      |
| Amazon         | Works: full product page (about 700 KB), no bot check; stock is in the page's availability section (the sample showed "Currently unavailable") | Not needed                                            | Product pages (`/dp/...`) allowed; availability and variant-switching endpoints (`/gp/product/product-availability`, `/dp/product-availability/`, `/dp/twister-update/`) disallowed |
| Target         | Works: full homepage (about 380 KB), no bot check                                                                                              | Not needed                                            | Product pages (`/p/...`) allowed                                                                                                                                                    |
| Best Buy       | Works: full homepage (about 600 KB), no bot check                                                                                              | Not needed                                            | Product pages allowed; stock data endpoints (`/availability/*`, `/fulfillment/*`, `/api/*.json`) disallowed                                                                         |

**What this means:**

- **Amazon can be read with plain requests.** Stock, price and seller come from the product page itself, never from the endpoints `robots.txt` disallows.
- **Pokémon Center won't let a bot through on its own.** Imperva wants a human, even for a real browser. The owner decided on 2026-12-30 to keep it in Phase 1 with a **human-in-the-loop** design: a visible browser on your Mac, and you solve any check yourself (see [Pokémon Center: human-in-the-loop](#pokémon-center-human-in-the-loop-proposed)). Whether checks then go through for long enough to be useful is untested; that's the next experiment.
- **Target and Best Buy** are also readable with plain requests and stay on the list for later.

### Goal

Watch product pages on Amazon and Pokémon Center and tell you as soon as an item comes back in stock. Phase 1 only **detects and alerts**. It never logs in, adds to cart or buys anything. The point is to prove detection is fast and accurate before any money is involved.

### Scope

**In scope**

- Two retailers, US sites: Amazon (amazon.com) and Pokémon Center (pokemoncenter.com). Each is an adapter you can enable or disable (see [Choosing retailers](#choosing-retailers)).
- **Amazon seller condition (proposed):** only offers sold by Amazon count by default, so marked-up third-party listings don't alert. It can be turned off per product.
- Add, pause, resume and remove watched products from the dashboard by pasting a product URL.
- **Variants:** for products sold in sizes or other options that stock separately (plush sizes, apparel), choose which variants to watch. Each watched variant has its own stock status and alerts. Single items work the same way, with one variant.
- Periodic stock checks with safe rate limits.
- **Max price:** an optional price ceiling per product, with an optional override per variant. A variant only counts as available, and only alerts, when it's in stock **at or below** your max price. See [Price conditions](#price-conditions).
- An alert when a watched variant changes from out of stock to in stock: a Discord message, a macOS desktop notification, and a live update in the dashboard.
- A history of checks and stock changes per product and variant.
- Watches survive a restart.

**Out of scope (later phases)**

- Logging in, carts, checkout, payment.
- Other retailers (Target and Best Buy are next, see [Planned Retailers](#planned-retailers)).
- Scheduled drops (starting at a known release time).
- Email, SMS or push notifications.
- Running on a server; Phase 1 runs on your machine like the skeleton.

**Never**

- Bypassing CAPTCHAs, queues or bot protection: no disguising automation (stealth plugins, faked fingerprints or user agents), no rotating proxies, no automated CAPTCHA solving or solving services. If a retailer shows a challenge or blocks requests, the monitor backs off, pauses that retailer and tells you. A challenge is only ever solved by you, by hand.
- Requesting paths a retailer's `robots.txt` disallows.

### Choosing retailers

- **Each retailer is an adapter** in `packages/sites`, listed in a site registry. When you paste a URL, the registry picks the adapter whose `matchesUrl` accepts it. A URL from an unsupported retailer is rejected with the list of supported ones.
- **You enable or disable retailers** in the dashboard's settings. Disabling a retailer pauses all its products without deleting them.
- **Each adapter declares how it works:** its check method (plain HTTP or a browser), default and minimum interval, rate limits, and any retailer-specific conditions such as Amazon's seller condition.
- **Retailers run independently.** Each has its own scheduler queue and rate limiter, so a slow, blocked or paused retailer never delays another.
- **Adding a retailer later** means a new adapter plus test fixtures. The scheduler, notifier and dashboard don't change.

### Pokémon Center: human-in-the-loop (proposed)

Pokémon Center is protected by Imperva, which shows an hCaptcha to automated browsers. Panthera won't get around it, so a human handles it:

- **A visible browser.** Pokémon Center checks run in a visible Chromium window on your Mac, driven by Playwright, with its own Panthera browser profile. That profile is separate from your personal Chrome and has no Pokémon Center login in Phase 1.
- **No disguises.** It's unmodified Playwright Chromium: no stealth plugins, no faked fingerprint or user agent, no CAPTCHA-solving service.
- **You solve the checks.** When Imperva shows a challenge, Pokémon Center checks pause and you get an alert ("Pokémon Center needs you to solve a check"). You solve it yourself in that window, and checks resume once a product page loads. Until then Pokémon Center stays paused; Amazon keeps running.
- **Product pages only.** It loads `/product/...` pages, which `robots.txt` allows, and never calls the disallowed data endpoints itself. The page's own scripts load what any visitor's browser loads.
- **Slower.** Each check is a full page load taking a few seconds, so it starts at a 60-second interval, one page at a time.
- **Needs your Mac and you nearby.** It can't run headless or on a server, which fits Phase 1 running locally.
- **The risk, stated plainly.** Pokémon Center blocks automated visitors on purpose. Even with a human solving every check, automated checks may break its Terms of Service, and your IP (or later an account) could be flagged. The owner accepted this for personal use.
- **Untested:** after you solve a check, do page loads go through for minutes, hours, or not at all? If Imperva challenges nearly every load, Pokémon Center monitoring isn't practical and goes back on hold. The next experiment answers this.

### How it works

```
Dashboard ──(add URL, pick variants)──▶ API ──▶ Watch store (SQLite)
                                                    │
                                  Scheduler ◀───────┘   picks the next due product
                                      │
                                      ▼
                Retailer adapter: checkStock(product)
                (Amazon: HTTP request · Pokémon Center: browser page load)
                                      │
                                      ▼
                Change detector, per watched variant: out of stock → in stock?
                      │                         │
                      ▼                         ▼
            Check history (SQLite)     Notifier: Discord + macOS + dashboard (SSE)
```

1. **You add a product** by pasting its URL. The server asks the site registry which adapter matches and fetches the product once to show a preview: name, image and each variant with its current stock and price. You tick the variants to watch (all of them by default) and save. A product without options has a single variant, so the flow is the same.
2. **The scheduler** wakes each product on its interval, with a little random jitter so checks don't line up. Each retailer has its own queue and limiter, which caps how fast we hit that retailer no matter how many products are watched.
3. **The adapter** fetches the product **once** and returns the status of every variant: `in stock` (with price) or `out of stock`, or an error for the whole product such as "blocked" or "page changed". Watching five sizes of one plush costs the same single request as watching one.
4. **The change detector** compares each watched variant with its last known status. A variant is **available** when it's in stock and its price is at or below its max price (or it has no max price). Only a change from not available to available triggers an alert, one per variant. A variant must be seen not available first, so adding an already-available item doesn't fire an alert. Variants that appear or disappear on the retailer's side are flagged in the dashboard rather than silently dropped.
5. **The notifier** sends the alert to every enabled channel at once, naming the product and variant (for example "Snorlax Plush, Large"):
   - **Discord:** a message through a webhook, so it reaches your phone too.
   - **macOS desktop notification:** shown by the Mac the server runs on, through the built-in `osascript` tool (no extra dependency). On by default on macOS, and it can be turned off with `DESKTOP_NOTIFICATIONS=false`.
   - **Dashboard:** a live update to any open dashboard over SSE.

   Each channel is independent: if Discord is down, the desktop notification still shows, and the failed Discord alert is retried.

### Detecting stock (proposed)

**Amazon: plain HTTP request.**

- Fetch the clean product URL (`amazon.com/dp/<ASIN>`, with tracking parameters removed) and read the availability section, price, and "Ships from / Sold by" from the page.
- Variants (Amazon's "twister") are listed on the page. If the page doesn't include each variant's stock, each watched variant is its own `/dp/<ASIN>` page and costs one request. The next experiment confirms which.
- Never call `/gp/product/product-availability`, `/dp/product-availability/` or `/dp/twister-update/`; `robots.txt` disallows them.
- Amazon's "Robot Check" page counts as a challenge: back off and alert, never solve it automatically.

**Pokémon Center: visible browser.** Load the product page in the Panthera browser window and read stock, price and variants from the rendered page (see [Pokémon Center: human-in-the-loop](#pokémon-center-human-in-the-loop-proposed)).

**Next experiment:**

- Amazon: a product in stock, and one with options.
- Pokémon Center: a visible browser, you solve one check, then see how long product pages keep loading and where stock appears.

It saves real pages (in stock, out of stock, a product with variants where only some are in stock, an unavailable product, a challenge page) as test fixtures, so the parsers are tested without network access.

### Check frequency and rate limits (proposed)

**Decision:** aim for the fastest detection that is still safe from **one home IP address**, without proxies. Commercial bots get second-level checks mainly by spreading requests across many proxy IPs, which is exactly what retailer bot protection is built to stop. Panthera won't rotate proxies or try to slip past rate limits, so its speed comes from efficient checks instead (see below).

These are starting values per retailer, to tune after the next experiment:

| Setting                      | Amazon (HTTP)                                  | Pokémon Center (browser)             |
| ---------------------------- | ---------------------------------------------- | ------------------------------------ |
| Default interval per product | 15 seconds                                     | 60 seconds                           |
| Minimum interval             | 10 seconds                                     | 30 seconds                           |
| Jitter                       | ±20% of the interval                           | ±20% of the interval                 |
| Retailer-wide cap            | 1 request every 2 seconds                      | 1 page load at a time                |
| On 429 / 403 / challenge     | Back off exponentially, up to 15 minutes, warn | Pause and ask you to solve the check |
| Request timeout              | 10 seconds                                     | 30 seconds                           |

**The trade-off:** on Amazon, the retailer-wide cap means the 15-second interval holds for up to about 7 watched products (variants of the same product don't count extra, since one request covers them all). With more, each product is checked less often, and the dashboard shows the real interval each product is getting. Watching fewer, higher-priority products keeps detection fast.

**How Panthera stays fast without more requests:**

- **Lightweight checks.** Where a retailer allows it (Amazon), use plain HTTP requests instead of a browser.
- **Warm connections.** The server keeps its connection to each retailer open between checks, which saves the setup time on every request.
- **Instant alerts.** The alert is sent the moment a change is detected, with no batching.
- **Drop mode (later phase).** For a known release time, check faster for a short window around the drop, then return to normal. This gets the speed when it matters without constant high volume.

### Data model (proposed)

Stored in a local SQLite file through Drizzle ORM. Times are stored in UTC, prices in whole cents.

| Table          | Holds                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `retailers`    | Retailer ID, enabled flag, state (ok, backing off, waiting for you to solve a check)                                                                |
| `products`     | Product URL, retailer, name, image, check interval, paused flag, max price (optional), seller condition (Amazon), last checked time, back-off state |
| `variants`     | Product, the retailer's variant ID, label (e.g. "Large"), watched flag, max price override (optional), last status, last price                      |
| `stock_checks` | One row per product check: time, outcome (ok or error type), duration                                                                               |
| `stock_events` | Status changes per variant (out → in, in → out, appeared, disappeared), plus whether the alert was sent                                             |

The scheduler works on `products`; alerts and status work on `variants`. `stock_checks` grows quickly (about 5,760 rows per product per day at 15 s), so old rows are pruned after **7 days**. `stock_events` are kept.

### API (proposed)

All routes stay under `/api` on the local-only server.

| Method and route               | Purpose                                                                     |
| ------------------------------ | --------------------------------------------------------------------------- |
| `POST /api/products/preview`   | Look up a product URL: name, image, variants and their stock. Saves nothing |
| `POST /api/products`           | Start watching a product, with the chosen variant IDs                       |
| `GET /api/products`            | List watched products and variants with their current status                |
| `PATCH /api/products/:id`      | Change interval or max price, pause or resume                               |
| `PATCH /api/variants/:id`      | Turn watching a single variant on or off, or set its max price override     |
| `DELETE /api/products/:id`     | Stop watching a product and its variants                                    |
| `GET /api/products/:id/events` | Stock change history for the product's variants                             |
| `POST /api/products/:id/check` | Run a check now                                                             |
| `GET /api/stream`              | Server-Sent Events: live status changes                                     |
| `GET /api/retailers`           | Supported retailers, whether each is enabled, and its state                 |
| `PATCH /api/retailers/:id`     | Enable or disable a retailer                                                |
| `POST /api/notifications/test` | Send a test alert to every enabled channel (Discord and desktop)            |

Request and response bodies are Zod schemas in `@panthera/shared`, so the dashboard and server share them.

### Dashboard (proposed)

```
┌─────────────────────────────────────────────────────────────┐
│ Panthera Bot                               ● Server online   │
├─────────────────────────────────────────────────────────────┤
│ [ Paste an Amazon or Pokémon Center URL...      ] [ Watch ]  │
├─────────────────────────────────────────────────────────────┤
│ Product              Status          Price   Max     Check  │
│ Pikachu ETB          ● Available     $49.99  $55.00  12s ago│
│ ▾ Snorlax Plush                              $30.00  8s ago │
│     Small            ● Available     $24.99                 │
│     Large            ◐ Above max     $39.99                 │
│     Jumbo (not watched)                                     │
│ Mew Booster Box      ⚠ Backing off     —     —       3m ago │
└─────────────────────────────────────────────────────────────┘

Adding a product with variants:
┌─────────────────────────────────────────────────────────────┐
│ Snorlax Plush                                    [ image ]  │
│ [x] Small    ● In stock     $24.99                          │
│ [x] Large    ● In stock     $39.99                          │
│ [ ] Jumbo    ○ Out of stock                                 │
│ Max price: [ $30.00 ]  (optional)          [ Watch 2 ]      │
└─────────────────────────────────────────────────────────────┘
```

- The watchlist updates live over SSE. Products with variants expand to show each variant's status.
- Each product opens a detail view with the stock change history of its variants, and lets you change which variants are watched.
- A banner appears when a retailer is backing off, blocked, or waiting for you to solve a check.
- A settings page lists the supported retailers, with a switch to enable or disable each.
- Variants in stock but over the max price show as **Above max** with their current price, so you can see the price without getting alerted.

### Price conditions

You can set an optional **max price** on a product, and override it for individual variants (for example, a higher max for a Jumbo plush). Prices are compared in whole cents.

**In Phase 1 (alerts only):**

| Situation                                                | What happens                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Restocks at or below max price                           | Alert                                                                                 |
| Restocks above max price                                 | No alert. Dashboard shows "Above max" with the price                                  |
| In stock above max, then the price drops to max or below | Alert ("price dropped to $X")                                                         |
| Available, then the price rises above max                | No alert. Status changes to "Above max", recorded in the history                      |
| Price can't be read (missing or unparseable)             | Treated as **not** available when a max price is set: never alert on an unknown price |
| No max price set                                         | Alerts on any restock, as before                                                      |

For multi-seller retailers like Amazon, the price that counts is the offer that would actually be bought, so a seller condition (for example "sold by Amazon") would sit beside the max price. That's decided with the retailer choice.

**In Phase 2 (checkout), the max price becomes a hard stop before buying, not a reason to cancel afterwards.** Cancelling after an order is placed isn't reliable: a retailer may ship fast, refuse the cancellation, or charge first and refund days later. So the checkout flow:

1. Re-reads the item price when adding to cart and again on the final review page, right before "Place Order".
2. Compares the **final total** (item price × quantity, plus shipping and tax where shown) with your limits: max price per item, and optionally a max total per order.
3. Aborts without placing the order if anything is over the limit or can't be read, and alerts you with the reason and the prices it saw.

Dry-run mode goes through the same checks, so you can see exactly where it would have stopped.

### Code changes (proposed)

- **`packages/sites`:** split the adapter contract so a retailer can support stock checks before checkout exists, for example a `StockChecker` interface that the full checkout adapter extends later:
  - `matchesUrl(url)`: does this adapter handle the URL?
  - `describeProduct(url)`: name, image and the list of variants (ID and label).
  - `checkStock(product)`: one check returning the status (and price) of every variant.
  - Each adapter also declares its check method, interval limits and rate limits.

  Add the Amazon checker (HTTP) and the Pokémon Center checker (Playwright, a new dependency) with fixture-based parser tests.

- **`apps/server`:** add the database layer, scheduler, change detector, notifier, watch routes and SSE stream.
- **`packages/shared`:** add product, variant, check and event schemas.
- **`apps/web`:** add the watchlist page, the add-URL form with variant picker, the detail view, and the retailer settings page.

### Security and reliability

- **Discord webhook URL is a secret.** It lives in `.env` (`DISCORD_WEBHOOK_URL`), never in the database, and is added to the log redaction list.
- **Retailer text is untrusted.** Product and variant names come from the retailer's pages, so the desktop notifier never builds a shell command or script from them. It runs `osascript` with `execFile` (no shell) and passes the title and message as separate arguments that the script only reads, so a crafted product name can't run commands. Discord messages disable mentions, so a name containing `@everyone` can't ping anyone.
- **Server stays local-only.** Phase 1 still has no login, which is acceptable because nothing can buy anything. Before Phase 2 adds checkout, three items deferred from the skeleton must be done: an API login, log redaction for nested fields (such as `req.body.password`), and logging plus request IDs for `HTTPException` errors.
- **Never alert twice for one restock.** An event is recorded before the alert is sent, and the alert is retried if Discord fails.
- **A crash or restart loses nothing.** Watches and history are in SQLite, and the scheduler resumes from the stored last-check times.
- **The Panthera browser profile stays local.** It lives in the gitignored data folder and holds only Pokémon Center's cookies, no passwords or payment details in Phase 1.
- **No live network in tests or CI.** Adapters are tested against saved fixtures; the scheduler is tested with fake timers.

### Done when

- You can add a real Amazon or Pokémon Center product URL and see its live status in the dashboard. An unsupported URL is rejected with the list of supported retailers.
- Disabling a retailer pauses its products; enabling it resumes them.
- For a product with variants, you can choose which variants to watch, and each shows its own status.
- A watched variant going from out of stock to in stock produces exactly one Discord alert and one desktop notification naming the product and variant, within the check interval plus a few seconds. Unwatched variants never alert.
- Checking a product costs one request (or one page load) no matter how many of its variants are watched, unless the Amazon experiment shows variant stock needs one request per variant.
- On Amazon, a restock from a third-party seller doesn't alert while the seller condition is on.
- When Pokémon Center shows a challenge, its checks pause and you get one alert asking you to solve it; Amazon keeps running.
- No alert fires for variants that were in stock when added, or for errors.
- With a max price set, a restock above it doesn't alert, a price drop to the max or below does, and an unreadable price never alerts.
- Being blocked or rate-limited produces a visible warning and a back-off, not a stream of failed requests.
- Watches and history survive a restart.
- `pnpm check` and CI pass.

### Phase 1 decisions

- **Detection speed:** as fast as is safe from one IP without proxies. 15-second default, 10-second minimum (see [Check frequency](#check-frequency-and-rate-limits-proposed)).
- **Retailers:** choose per product by pasting its URL; enable or disable each retailer. Phase 1 supports Amazon and Pokémon Center (US). Pokémon Center uses a visible browser with you solving its checks, an approach the owner accepted on 2026-12-30.
- **Products:** both single items and products with variants. You choose which variants to watch.
- **Alerts:** Discord, plus macOS desktop notifications, plus live dashboard updates.
- **Check history:** kept for 7 days. Stock change events are kept indefinitely.
- **Max price:** optional per product, with per-variant overrides. Phase 1 alerts only at or below it; Phase 2 checkout aborts before placing an order if the price or total is over the limit.

The remaining **(proposed)** values (exact rate limits, table columns, route names, the Amazon seller default) are starting points. The next experiment will confirm or adjust them.

## Roadmap

### Phase 0: Foundations (skeleton done)

- Set up the pnpm monorepo (`apps/server`, `apps/web`, `packages/shared`, `packages/sites`)
- Set up linting, formatting, testing, and CI
- Define the site adapter interface and the task config format

### Phase 1: Monitoring MVP

- Stock monitoring for Amazon and Pokémon Center, with retailers you can enable or disable
- Discord/desktop notifications when an item restocks
- No purchasing yet. Validate detection speed and accuracy first
- Design: see [Phase 1 Design: Restock Monitor](#phase-1-design-restock-monitor-draft)

### Phase 2: Checkout MVP

- Automated checkout for the first retailer
- Dry-run mode (go through every step except the final "Place Order")
- Purchase safeguards: max price, max quantity, one-order-per-task
- Price re-checked at cart and final review; the order is aborted, never placed, if the price or total is over the limit (see [Price conditions](#price-conditions))

### Phase 3: Multi-Retailer

- Add Target and Best Buy adapters
- Checkout for the second retailer
- Run multiple tasks concurrently

### Phase 4: Usability & Hardening

- Dashboard for watchlist, checkout history, logs and account health
- Better handling of queues, CAPTCHAs (manual hand-off), and 2FA
- Retry/backoff strategies and better error reporting

### Phase 5: Expansion

- More retailers (Walmart, etc.)
- Scheduled drops (start tasks at a known release time)
- Optional deployment to a server/VPS for 24/7 uptime

## Open Questions

- **Secrets:** OS keychain vs. master-password encryption.
- **Hosting:** run locally, or on a VPS for 24/7 uptime.

## Responsible Use

Automated purchasing may go against some retailers' Terms of Service, and accounts can be flagged or banned. This project is meant for personal use: buying items for yourself at retail price, within the purchase limits each store sets. Respect rate limits, and don't use it to hoard stock.

## License

TBD
