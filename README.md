# Panthera Bot

An automated restock monitor and checkout bot. Panthera watches product pages across supported retailers and buys an item as soon as it comes back in stock, using your saved account, shipping, and payment details.

> **Status:** Planning. Nothing is implemented yet, and the tech stack is still open. This document lays out the goals and a rough roadmap.

---

## Goals

- **Fast detection.** Notice restocks within seconds of an item going live.
- **Reliable checkout.** Get from "in stock" to "order placed" without a human, and handle the common failure points (carts, queues, session timeouts).
- **Multi-retailer.** One core engine, with a separate module ("site adapter") for each retailer.
- **Safe by default.** Purchase limits, a dry-run mode, and clear logs so the bot never buys more than intended.
- **Easy to configure.** Define tasks (item, size/variant, quantity, max price, account) in a simple config file or UI.

## Planned Retailers

| Retailer        | Priority | Notes                                               |
| --------------- | -------- | --------------------------------------------------- |
| Pokémon Center  | High     | Frequent limited drops; queue system on big releases |
| Amazon          | High     | Variants, third-party sellers, price checks needed  |
| Target          | Medium   | Popular for TCG restocks                            |
| Best Buy        | Medium   | Queue/"please wait" flow on hot items              |
| Walmart         | Low      | Bot protection is aggressive                        |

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

## Roadmap

### Phase 0: Foundations
- Decide on the tech stack (language, browser automation vs. HTTP requests, storage, UI)
- Set up the project structure, linting, testing, and CI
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
- Simple UI (CLI dashboard or web app) to manage tasks and profiles
- Better handling of queues, CAPTCHAs (manual hand-off), and 2FA
- Retry/backoff strategies and better error reporting

### Phase 5: Expansion
- More retailers (Target, Best Buy, etc.)
- Scheduled drops (start tasks at a known release time)
- Optional deployment to a server/VPS for 24/7 uptime

## Open Questions (for the tech spec discussion)

- **Language/runtime:** Node.js/TypeScript vs. Python vs. Go?
- **Automation approach:** Headless browser (Playwright/Puppeteer), direct HTTP requests, or a hybrid?
- **Interface:** CLI only, a local web dashboard, or a desktop app?
- **Storage:** Plain config files, SQLite, or something else? How do we encrypt credentials?
- **Hosting:** Run locally, or on a cloud server close to retailer infrastructure?
- **Bot protection:** How do we handle CAPTCHAs, rate limits, and anti-bot systems responsibly (e.g., hand off to the user instead of bypassing them)?

## Responsible Use

Automated purchasing may go against some retailers' Terms of Service, and accounts can be flagged or banned. This project is meant for personal use: buying items for yourself at retail price, within the purchase limits each store sets. Respect rate limits, and don't use it to hoard stock.

## License

TBD
