# Monorepo Skeleton — Design

- **Date:** 2026-12-17
- **Branch:** `chore/monorepo-skeleton`
- **Status:** Approved by owner (2026-12-17). Owner approved pushing the branch to `origin`; the owner opens the PR (no `gh` CLI installed).

## 1. Intent

Panthera Bot is a personal restock monitor and auto-checkout bot (see `README.md`). Before any bot features get written, we need the empty-but-working project structure: four packages, wired together, with strict standards for code quality, security and design applied from the very first commit.

The owner's bar is "highest standard", and they want to go slow and thorough. The skeleton's job is to make the right thing the easy thing: every later feature starts inside strict types, strict linting, tests, CI, and secure defaults, so quality doesn't depend on remembering to add it later.

The product competes with other bots on checkout speed. The skeleton doesn't implement any of the speed work, but it must not make choices that work against it (see §6).

## 2. Goals

1. A pnpm workspace monorepo with `apps/server`, `apps/web`, `packages/shared`, `packages/sites`.
2. **Runnable end to end:** `pnpm dev` starts the Hono API and the Vite dashboard. The dashboard shows the server's health, fetched through Hono's typed client and validated by a Zod schema from `packages/shared`.
3. **One-command quality gate:** `pnpm check` runs formatting check, lint, typecheck and tests across every package, and CI runs the same thing on every push and pull request.
4. **Security baseline** in place before any sensitive code exists (§7).
5. **Written standards** (`CONTRIBUTING.md`) so conventions are explicit, not tribal.

## 3. Non-goals

- No bot features: no monitoring, checkout, retailer logic, Playwright, notifications.
- No database, ORM or migrations (SQLite + Drizzle comes with the first feature that stores data).
- No authentication. The server is local-only for now (§7.1). Auth must land before any endpoint that can trigger a purchase or read credentials.
- No shadcn/ui components beyond its base setup, no real dashboard screens.
- No Turborepo/Nx, no Docker, no deployment, no Tauri.

## 4. Anti-goals (failure even if it "works")

- Any `any`, unchecked promise, or unexplained disabled lint rule in hand-written code. Config-level exceptions are allowed when each has a written reason in `eslint.config.js`: ignore globs for generated files (e.g. TanStack Router's `routeTree.gen.ts`), and framework-required rule options (e.g. `react-refresh/only-export-components` with `allowExportNames: ["Route"]`, `restrict-template-expressions` allowing numbers).
- The server reachable from other machines on the network.
- Secrets, `.env` files or credentials committable by accident.
- Dependencies installed with floating version ranges, or able to run install scripts unchecked.
- A setup that only works on one machine (unpinned Node/pnpm versions).

## 5. Decisions

### 5.1 Already decided by the owner

| Topic                     | Decision                                                                 |
| ------------------------- | ------------------------------------------------------------------------ |
| Language                  | TypeScript everywhere                                                    |
| Runtime                   | **Node.js 24 LTS** (README to be updated from 22)                        |
| API framework             | **Hono** (on `@hono/node-server`)                                        |
| Package manager           | pnpm workspaces                                                          |
| Frontend                  | Vite + React + TanStack Router + TanStack Query, Tailwind CSS, shadcn/ui |
| Validation / shared types | Zod in `packages/shared`                                                 |
| Tests                     | Vitest                                                                   |

### 5.2 Approaches considered for tooling

| Approach                                                                            | Trade-off                                                                                | Outcome                                                                   |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **A. pnpm workspaces + ESLint (typescript-eslint, type-aware) + Prettier + Vitest** | Slower lint, more config; strongest type-aware checks (unawaited promises, unsafe `any`) | **Chosen**                                                                |
| B. Same, with Biome instead of ESLint + Prettier                                    | Fast and simple; type-aware checks are less complete                                     | Rejected: weakest exactly where an async money-spending bot needs it most |
| C. A + Turborepo/Nx                                                                 | Caching pays off in large repos; extra layer for 4 packages                              | Deferred: easy to add if builds get slow                                  |

The owner asked for "whatever is quicker" because the bot must be fast. Dev tooling never ships with the bot, so it has no effect on runtime speed; A was chosen for reliability. (Builder: this was Claude's call on the owner's behalf.)

## 6. Runtime speed principles (guardrails for the skeleton)

The skeleton implements none of the speed work, but it must not block it:

- **Long-running server process.** No serverless/edge assumptions; the bot will keep sessions, browser contexts and connection pools warm in memory.
- **Server is plain Node ESM**, compiled with `tsc` for production (`node dist/index.js`), not run through a TS loader in production. `tsx watch` is for dev only.
- **Fast structured logging:** `pino` (JSON), never synchronous console logging in hot paths.
- **Lean server dependencies.** Every server dependency must be justified; the hot path (monitor → checkout) will stay small.
- `packages/sites` defines the adapter interface now so the future monitor can call a cheap HTTP stock check before ever touching a browser.

## 7. Security baseline

### 7.1 Server exposure

- Server binds to **`127.0.0.1` only** by default (configurable via env, validated). Never `0.0.0.0` by default.
- **No CORS.** In dev, Vite proxies `/api/*` to the server so the dashboard is same-origin. In production the server will serve the built dashboard itself (later phase). CORS stays off unless a future need is documented.
- Hono `secureHeaders()` middleware on all responses.
- Request body size limit middleware (small default, e.g. 100 KB).
- Unknown routes return a generic 404; errors return a generic 500 JSON body. Stack traces and internal messages are logged, never sent to the client.

### 7.2 Configuration and secrets

- All server config read once at startup from `process.env`, **parsed with a Zod schema**; the process exits with a clear message if invalid.
- `.env` files gitignored; a committed `.env.example` documents every variable with safe defaults.
- `pino` configured with **redaction** paths for likely secret fields (`password`, `token`, `authorization`, `cookie`, `card*`), so the habit exists before secrets do.

### 7.3 Supply chain

- `packageManager` field pins the exact pnpm version (installed via Corepack). `engines` requires Node `>=24 <25`; `engineStrict: true` (set in `pnpm-workspace.yaml`; pnpm 12 ignores `.npmrc`).
- `.node-version` file (`24`) for version managers.
- All dependency versions pinned **exactly** (`saveExact: true` in `pnpm-workspace.yaml`); `pnpm-lock.yaml` committed; CI installs with `--frozen-lockfile`.
- pnpm's default of **blocking dependency install scripts** stays on; any exception is listed explicitly in `allowBuilds` with a reason (expected: `esbuild`, used by Vite/tsx).
- pnpm `minimumReleaseAge` set (e.g. 1440 minutes / 1 day) so freshly published, possibly compromised versions aren't installed immediately.
- Dependabot for npm and GitHub Actions, weekly, grouped.

### 7.4 CI hardening

- GitHub Actions workflow with top-level `permissions: contents: read`.
- Third-party actions pinned to **full commit SHAs** (with a version comment).
- Steps: checkout → setup Node 24 → enable Corepack → `pnpm install --frozen-lockfile` → `pnpm check` → `pnpm build` → `pnpm audit --prod --audit-level=high`.
- Secret scanning via `gitleaks` in CI.

## 8. Code standards

### 8.1 TypeScript

- A root `tsconfig.base.json` that every package extends, with: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`, `skipLibCheck: true`.
- **ESM only** (`"type": "module"` everywhere).
- Server and packages: `module`/`moduleResolution` `NodeNext`, target ES2024. Web: `moduleResolution: Bundler`, plus DOM libs.
- TypeScript project references with `composite` so `tsc -b` typechecks the graph incrementally.

### 8.2 Lint and format

- ESLint flat config at the root: `typescript-eslint` **`strictTypeChecked` + `stylisticTypeChecked`** with type information (`projectService`), plus `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh` for `apps/web`, and `eslint-config-prettier` to turn off style rules Prettier owns.
- Rules emphasised: `no-floating-promises`, `no-misused-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`, `no-console` (error in server; use the logger).
- Prettier with a minimal config; formatting is checked in CI, not debated in review.
- No `eslint-disable` without an inline reason; zero warnings allowed (`--max-warnings 0`).

### 8.3 Conventions (`CONTRIBUTING.md`)

- Branch names: `feat/…`, `fix/…`, `chore/…`, `docs/…`.
- Conventional Commits for messages.
- `pnpm check` must pass before pushing; CI is the gate.
- Every package exposes the same script names: `dev`, `build`, `typecheck`, `lint`, `test`.

## 9. Package design

### `packages/shared`

- Zod schemas + inferred types shared by server and web.
- Skeleton content: `HealthResponseSchema` (`{ status: "ok", version: string, uptimeSeconds: number }`) and its type.
- Built with `tsc` to `dist/` with declarations; consumed via `workspace:*` and `exports` in `package.json`.
- Tests: schema accepts valid / rejects invalid input.

### `packages/sites`

- The retailer adapter **contract only**: a `SiteAdapter` interface (e.g. `id`, `checkStock`, `addToCart`, `checkout`, `login`) with input/output types, plus an empty, typed adapter registry.
- No implementations. The interface is a first draft and is expected to change when the first real adapter (Pokémon Center) is built.
- Tests: the registry rejects duplicate IDs and looks up by ID.

### `apps/server`

- Hono app built in a factory (`createApp(deps)`) separate from `index.ts`, which handles env parsing, `serve()` and **graceful shutdown** on `SIGINT`/`SIGTERM`.
- Routes mounted under `/api`. Skeleton route: `GET /api/health` returning `HealthResponse`.
- Exports `AppType` for the typed client (type-only export, consumed by web).
- Middleware: request ID, pino request logging, secure headers, body limit, error handler, 404 handler.
- Tests: `app.request()` against `/api/health`, 404 shape, error handler hides internals, secure headers present.

### `apps/web`

- Vite + React + TypeScript, TanStack Router (file-based routing via its Vite plugin), TanStack Query, Tailwind CSS, shadcn/ui base config (`components.json`, `cn` util, theme tokens) with **no components yet**.
- An API client module using Hono's `hc<AppType>` against `/api`, and a `useHealth()` query hook that validates responses with `HealthResponseSchema`.
- One route `/` that shows server status (loading / ok / unreachable).
- Vite dev server proxies `/api` → server; dev server bound to `127.0.0.1`.
- Tests: Vitest + Testing Library + jsdom; the status component renders each state.

### Root

- `pnpm-workspace.yaml`, root `package.json` with workspace scripts (`dev` runs server + web in parallel via `pnpm -r --parallel`, `check`, `build`, `format`).
- `.editorconfig`, `.gitignore`, `.node-version`, `.env.example`, `.prettierrc`, `eslint.config.js`, `tsconfig.base.json`, `vitest` workspace config.
- `.github/workflows/ci.yml`, `.github/dependabot.yml`.
- `CONTRIBUTING.md`; README updated (Node 24, Hono decided, Getting Started section).

## 10. Definition of done

- Fresh clone + `corepack enable` + `pnpm install` + `pnpm dev` shows a dashboard page reporting the server as healthy.
- `pnpm check` and `pnpm build` pass locally with zero warnings.
- CI passes on the branch.
- `curl` to the server from another machine fails (bound to loopback).
- Committing a file named `.env` is ignored by git.

## 11. Builder calls already settled

- `version` in `HealthResponse` comes from the server's `package.json`.
- Web gets `AppType` via a `workspace:*` dev dependency on `apps/server` plus a TS project reference (type-only import; no server code in the web bundle).
- pnpm setting names follow the latest stable pnpm release.
- Vitest uses `projects` in a root config (not the deprecated workspace file).
- Dependabot's `cooldown` option matches pnpm's `minimumReleaseAge`.
- A high-severity advisory with no available fix may be ignored in `pnpm audit` only with an explicit, commented entry.
- Ignore globs for generated files apply to Prettier as well as ESLint.

## 12. Left to the builder

- Exact dependency versions: latest stable at build time, pinned exactly (must also respect `minimumReleaseAge`).
- File-level layout inside each package, as long as §9 holds.
- Exact Prettier options, body size limit value, pino dev pretty-printing setup.
- Whether Vitest uses a root workspace file or per-package configs.
