# Monorepo Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A runnable, strictly-typed, linted, tested pnpm monorepo (`apps/server`, `apps/web`, `packages/shared`, `packages/sites`) where the dashboard shows the server's health through Hono's typed client, with CI and a security baseline in place.

**Architecture:** Plain pnpm workspaces with TypeScript project references (`tsc -b`). `packages/*` compile to `dist/` and are consumed via `workspace:*`. The Hono server is built by a `createApp` factory (tested with `app.request`) and started by a thin `index.ts`. The Vite dashboard proxies `/api` to the server (same-origin, no CORS) and imports only the server's _type_ `AppType`.

**Tech Stack:** Node 24, pnpm (Corepack), TypeScript, Hono + `@hono/node-server`, Zod, pino, Vite + React, TanStack Router/Query, Tailwind CSS, shadcn/ui base, Vitest, Testing Library, ESLint (typescript-eslint) + Prettier, GitHub Actions, Dependabot, gitleaks.

**Spec:** `docs/superpowers/specs/2026-12-17-monorepo-skeleton-design.md`

## Global Constraints

- Node `>=24 <25`; `.node-version` = `24`; `engineStrict: true` (in `pnpm-workspace.yaml`; pnpm 12 ignores `.npmrc`).
- `packageManager` pins an exact pnpm version; install via `corepack enable`.
- Every dependency pinned **exactly** (`saveExact: true` in `pnpm-workspace.yaml`), latest stable at build time, and old enough to satisfy `minimumReleaseAge` = 1440 minutes. Resolve versions with `pnpm view <pkg> version` / `time`.
- Dependency install scripts blocked by default; only `esbuild` allowed (with a comment saying it's needed by Vite/tsx). Use the setting names of the pnpm version you pin (spec §11).
- ESM only (`"type": "module"`) in every package.
- `tsconfig.base.json` flags: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`, `skipLibCheck: true`, target `ES2024`.
- Server/packages: `module`/`moduleResolution` `NodeNext`. Web: `moduleResolution` `Bundler` + DOM libs.
- ESLint: typescript-eslint `strictTypeChecked` + `stylisticTypeChecked` with `projectService`; `--max-warnings 0`; `no-console` is an error in `apps/server`. Config-level exceptions only with a written reason in `eslint.config.js`; inline disables only with a reason.
- No `any` in hand-written code.
- Server binds `127.0.0.1` by default. No CORS middleware anywhere.
- Every package exposes scripts `dev`, `build`, `typecheck`, `lint`, `test`.
- Package names: `@panthera/shared`, `@panthera/sites`, `@panthera/server`, `@panthera/web`. All `"private": true`.
- Conventional Commits; every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Dashboard opened while the server is down** → the page shows a clear "Server unreachable" state, not a blank page or an uncaught error. _(Task 7, test `renders unreachable state`)_
2. **Server responds with a body that doesn't match `HealthResponseSchema`** (e.g. old server, proxy error page returning HTML) → treated as an error state, never rendered as data. _(Task 7, test `fetchHealth rejects a schema-mismatched body`)_
3. **Port already in use at startup** → the server logs one fatal line naming the port and exits with code 1, instead of hanging or crashing with a raw stack. _(Task 6, test `startServer exits 1 when the port is taken`)_
4. **`HOST` deliberately set to a non-loopback address** → allowed, but startup logs a `warn` that the bot is reachable from the network. _(Task 4, test `isLoopbackHost`; Task 6, test `warns when host is not loopback`)_
5. **Oversized or thrown-error requests** → 413 / 500 with a generic JSON body and request ID; no stack trace or error message reaches the client. _(Task 5, tests `413 for oversized body`, `500 hides internals`)_

---

### Task 1: Root workspace and tooling

**Files:**

- Create: `package.json`, `pnpm-workspace.yaml`, `.node-version`, `.editorconfig`, `.gitignore`, `.env.example`, `.prettierrc.json`, `.prettierignore`, `tsconfig.base.json`, `tsconfig.json` (solution file, `files: []`, references filled in by later tasks), `eslint.config.js`, `vitest.config.ts`

**Interfaces:**

- Produces: root scripts `dev`, `build`, `typecheck` (`tsc -b`), `lint` (`eslint . --max-warnings 0`), `test` (`vitest run`), `format` (`prettier --write .`), `format:check` (`prettier --check .`), `check` (`format:check && lint && typecheck && test`), `build:deps` (`pnpm -r --filter "./packages/*" --filter @panthera/server build`: builds the packages, so the server and web can resolve their `dist/`, and the server's types, which the web imports for `AppType`); `predev`, `prelint`, `pretypecheck` and `pretest` all run `pnpm build:deps`. `dev` runs `pnpm -r --parallel --filter "./packages/*" --filter "./apps/*" dev` (the packages' `dev` is `tsc --watch`, so package edits are picked up). The repo-root `.env` is loaded by the server's `dev`/`start` scripts (`--env-file-if-exists`) and by `apps/web/vite.config.ts` (for the proxy target); shell variables win.
- Produces: `vitest.config.ts` with `test.projects: ["packages/*", "apps/*"]`. Each package adds its own `vitest.config.ts`.
- Produces: `eslint.config.js` that later tasks extend only by adding globs to an `ignores` entry or a per-folder override block.

- [ ] **Step 1:** `corepack enable`, then create `package.json` with `"private": true`, `"type": "module"`, `packageManager` (exact latest pnpm), `engines.node: ">=24 <25"`, the scripts above. `pnpm-workspace.yaml`: `packages: ["apps/*", "packages/*"]`, `engineStrict: true`, `saveExact: true`, `minimumReleaseAge: 1440`, `allowBuilds` with only `esbuild` (pnpm 12 ignores `.npmrc`, so there is none).
- [ ] **Step 2:** `.gitignore` covers `node_modules`, `dist`, `coverage`, `*.tsbuildinfo`, `.env`, `.env.*` with `!.env.example`, `.DS_Store`. Do **not** git-ignore `routeTree.gen.ts` (TanStack recommends committing it; it's only excluded from ESLint and Prettier). `.env.example` documents `HOST=127.0.0.1`, `PORT=8787`, `LOG_LEVEL=info`, `NODE_ENV=development`, each with a one-line comment.
- [ ] **Step 3:** Install dev deps at root: `typescript`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`, `prettier`, `vitest`. Write `tsconfig.base.json` (Global Constraints flags, `composite: true`, `declaration: true`, `sourceMap: true`) and `eslint.config.js` (ignores `**/dist`, `**/coverage`, `**/routeTree.gen.ts` with a reason comment; strictTypeChecked + stylisticTypeChecked; `projectService: true`; the rules in spec §8.2; `restrict-template-expressions` with `allowNumber: true` and a reason; react plugins scoped to `apps/web/**`; `no-console: error` scoped to `apps/server/**`; prettier config last). `.prettierignore` mirrors the generated-file globs and `pnpm-lock.yaml`.
- [ ] **Step 4: Verify**
      Run: `pnpm install && pnpm format:check && git check-ignore .env && ! git check-ignore .env.example`
      Expected: install succeeds without running any install scripts except esbuild's; Prettier reports all files formatted; `git check-ignore .env` prints `.env`; the last command exits 0.
- [ ] **Step 5: Commit** — `chore: add root workspace, TypeScript, ESLint, Prettier and Vitest config`

---

### Task 2: `packages/shared` — health schema

**Files:**

- Create: `packages/shared/package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`, `src/health.ts`
- Test: `packages/shared/src/health.test.ts`
- Modify: root `tsconfig.json` (add reference)

**Interfaces:**

- Produces (from `@panthera/shared`):
  - `HealthResponseSchema = z.object({ status: z.literal("ok"), version: z.string().min(1), uptimeSeconds: z.number().int().nonnegative() })`
  - `type HealthResponse = z.infer<typeof HealthResponseSchema>`
- `package.json`: `exports: { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } }`, `zod` as a dependency, `build: tsc -b`. Tests excluded from the build output (`tsconfig` `exclude: ["src/**/*.test.ts"]`; Vitest still type-checks via `typecheck` on a separate `tsconfig.test.json` or by including tests in `projectService` — builder's choice).

- [ ] **Step 1: Write the failing tests** in `health.test.ts`:
  - `accepts a valid response`: `HealthResponseSchema.parse({ status: "ok", version: "0.1.0", uptimeSeconds: 12 })` returns the same object.
  - `rejects a wrong status`: `safeParse({ status: "down", version: "0.1.0", uptimeSeconds: 1 }).success === false`.
  - `rejects negative or fractional uptime`: `-1` and `1.5` both fail.
  - `rejects an empty version`: `version: ""` fails.
- [ ] **Step 2:** Run `pnpm --filter @panthera/shared test` — Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `src/health.ts` and re-export from `src/index.ts`.
- [ ] **Step 4:** Run `pnpm --filter @panthera/shared test && pnpm --filter @panthera/shared build && pnpm lint` — Expected: 4 tests pass; `dist/index.d.ts` exists; zero lint warnings.
- [ ] **Step 5: Commit** — `feat(shared): add health response schema`

---

### Task 3: `packages/sites` — adapter contract and registry

**Files:**

- Create: `packages/sites/package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`, `src/adapter.ts`, `src/registry.ts`
- Test: `packages/sites/src/registry.test.ts`
- Modify: root `tsconfig.json` (add reference)

**Interfaces:**

- Produces (from `@panthera/sites`), in `adapter.ts` — first draft, expected to change (spec §9):
  ```ts
  export interface ProductRef {
    readonly url: string;
    readonly sku?: string;
    readonly variant?: string;
  }
  export type StockStatus =
    | {
        readonly inStock: true;
        readonly priceMinor: number;
        readonly currency: string;
      } // integer minor units (cents)
    | { readonly inStock: false };
  export type CheckoutResult =
    | { readonly ok: true; readonly orderId: string }
    | { readonly ok: false; readonly reason: string };
  export interface SiteAdapter {
    readonly id: string;
    readonly displayName: string;
    matchesUrl(url: URL): boolean;
    login(signal: AbortSignal): Promise<void>;
    checkStock(product: ProductRef, signal: AbortSignal): Promise<StockStatus>;
    addToCart(
      product: ProductRef,
      quantity: number,
      signal: AbortSignal,
    ): Promise<void>;
    checkout(signal: AbortSignal): Promise<CheckoutResult>;
  }
  ```
- Produces, in `registry.ts`:
  - `class DuplicateAdapterError extends Error` (message names the duplicate id)
  - `interface AdapterRegistry { get(id: string): SiteAdapter | undefined; findByUrl(url: URL): SiteAdapter | undefined; list(): readonly SiteAdapter[] }`
  - `function createAdapterRegistry(adapters: readonly SiteAdapter[]): AdapterRegistry`
  - `export const registry = createAdapterRegistry([])` (empty until the first adapter exists)
- No runtime dependencies.

- [ ] **Step 1: Write the failing tests** using a `fakeAdapter(id, host)` helper whose `matchesUrl` compares `url.hostname`:
  - `looks up an adapter by id`: `get("a")` returns adapter `a`; `get("missing")` is `undefined`.
  - `finds an adapter by URL`: `findByUrl(new URL("https://a.example/p/1"))` returns `a`; an unknown host returns `undefined`.
  - `throws DuplicateAdapterError on duplicate ids`: `expect(() => createAdapterRegistry([a, a2])).toThrow(DuplicateAdapterError)` where both have id `"a"`.
  - `list returns adapters in registration order` and the empty `registry.list()` has length 0.
- [ ] **Step 2:** Run `pnpm --filter @panthera/sites test` — Expected: FAIL.
- [ ] **Step 3:** Implement `adapter.ts` (types only) and `registry.ts` (a `Map` keyed by id, built once; `list()` returns a frozen array).
- [ ] **Step 4:** Run `pnpm --filter @panthera/sites test && pnpm --filter @panthera/sites build && pnpm lint` — Expected: all pass, zero warnings.
- [ ] **Step 5: Commit** — `feat(sites): add draft site adapter contract and registry`

---

### Task 4: `apps/server` — config and logger

**Files:**

- Create: `apps/server/package.json`, `tsconfig.json`, `vitest.config.ts`, `src/config.ts`, `src/logger.ts`
- Test: `apps/server/src/config.test.ts`, `apps/server/src/logger.test.ts`
- Modify: root `tsconfig.json` (add reference)

**Interfaces:**

- Produces, in `config.ts`:
  - `type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace"`
  - `interface Config { readonly host: string; readonly port: number; readonly logLevel: LogLevel; readonly nodeEnv: "development" | "production" | "test" }`
  - `class ConfigError extends Error` — message lists every invalid variable by name (never its value)
  - `function loadConfig(env: Readonly<Record<string, string | undefined>>): Config` — Zod schema; defaults `HOST=127.0.0.1`, `PORT=8787`, `LOG_LEVEL=info`, `NODE_ENV=development`; port is an integer 1–65535.
  - `function isLoopbackHost(host: string): boolean` — true for `127.0.0.1`, any `127.x.x.x`, `::1`, `localhost`.
- Produces, in `logger.ts`:
  - `type Logger = import("pino").Logger`
  - `function createLogger(config: Pick<Config, "logLevel" | "nodeEnv">, destination?: import("pino").DestinationStream): Logger`
  - `REDACT_PATHS`: `password`, `token`, `authorization`, `cookie`, `card*`-style fields, each at top level and one level deep (`*.password`, `req.headers.authorization`, `req.headers.cookie`). Censor value `"[Redacted]"`.
  - Dev pretty-printing (`pino-pretty` transport) only when `nodeEnv === "development"` and no `destination` is passed.
- Produces, in `src/test/memory-logger.ts` (test helper, excluded from build): `function createMemoryLogger(): { logger: Logger; lines(): Record<string, unknown>[] }` — a real `createLogger` writing to an in-memory stream at level `trace`. Used by Tasks 5 and 6.
- Dependencies: `hono`, `@hono/node-server`, `pino`, `zod`, `@panthera/shared: workspace:*`. Dev: `pino-pretty`, `tsx`, `@types/node`.
- Scripts: `dev: tsx watch src/index.ts`, `build: tsc -b`, `start: node dist/index.js`.

- [ ] **Step 1: Write the failing tests**:
  - `config.test.ts`: `uses safe defaults` (`loadConfig({})` → host `127.0.0.1`, port `8787`, logLevel `info`, nodeEnv `development`); `parses valid overrides` (`PORT: "9000"` → `9000`); `rejects invalid values` (`PORT: "0"`, `"70000"`, `"abc"`, `LOG_LEVEL: "loud"` each throw `ConfigError`; the message contains `PORT` / `LOG_LEVEL` and does **not** contain `"abc"`); `isLoopbackHost` (true for `127.0.0.1`, `127.0.0.2`, `::1`, `localhost`; false for `0.0.0.0`, `192.168.1.5`, `::`).
  - `logger.test.ts`: `redacts secret fields` — create a logger with an in-memory destination (a `Writable` collecting lines), log `{ password: "hunter2", user: { token: "abc" }, req: { headers: { authorization: "Bearer x", cookie: "s=1" } } }`; the parsed line has `"[Redacted]"` in all four places and the raw output contains none of `hunter2`, `abc`, `Bearer x`, `s=1`.
- [ ] **Step 2:** Run `pnpm --filter @panthera/server test` — Expected: FAIL.
- [ ] **Step 3:** Implement `config.ts` and `logger.ts`.
- [ ] **Step 4:** Run `pnpm --filter @panthera/server test && pnpm lint && pnpm typecheck` — Expected: all pass.
- [ ] **Step 5: Commit** — `feat(server): add validated config and redacting logger`

---

### Task 5: `apps/server` — Hono app, middleware and health route

**Files:**

- Create: `apps/server/src/app.ts`, `src/errors.ts`, `src/routes/health.ts`
- Test: `apps/server/src/app.test.ts`, `src/errors.test.ts`

**Interfaces:**

- Consumes: `Logger` (Task 4), `HealthResponse` (Task 2).
- Produces, in `errors.ts`:
  - `function notFoundHandler(c: Context): Response` → 404 `{ error: "not_found" }`
  - `function createErrorHandler(logger: Logger): ErrorHandler` → logs the error with the request ID, responds 500 `{ error: "internal_error", requestId }`. `HTTPException`s keep their status with body `{ error: <snake_case of status text> }`.
- Produces, in `routes/health.ts`: `function createHealthRoutes(deps: { version: string; startedAt: number; now: () => number }): Hono` with chained `.get("/health", …)` returning `c.json(body satisfies HealthResponse)`; `uptimeSeconds = Math.floor((now() - startedAt) / 1000)`.
- Produces, in `app.ts`:
  - `interface AppDeps { readonly logger: Logger; readonly version: string; readonly startedAt: number; readonly now?: () => number }`
  - `function createApp(deps: AppDeps)` — middleware order: `requestId()` → request logging via `deps.logger` (method, path, status, duration, request ID) → `secureHeaders()` → `bodyLimit({ maxSize: 100 * 1024, onError: 413 { error: "payload_too_large" } })`; then `.route("/api", createHealthRoutes(...))`, `.notFound(notFoundHandler)`, `.onError(createErrorHandler(logger))`. Written as one chained expression so route types flow into `AppType`.
  - `type AppType = ReturnType<typeof createApp>`
  - `package.json` `exports` adds `"./app": { "types": "./dist/app.d.ts" }` (types only; web must never import server runtime code).

- [ ] **Step 1: Write the failing tests** (`createMemoryLogger()` from Task 4; `now` fixed):
  - `app.test.ts`:
    - `GET /api/health returns ok`: status 200; `HealthResponseSchema.parse(await res.json())` succeeds; with `startedAt = 0`, `now = () => 42_900` → `uptimeSeconds === 42`; `version` equals the passed version.
    - `sets security headers`: response has `x-content-type-options: nosniff` and `x-frame-options`.
    - `returns a request id`: `x-request-id` header is non-empty.
    - `404 for unknown routes`: `GET /api/nope` → 404, body `{ error: "not_found" }`.
    - `413 for oversized body`: `POST /api/health` with `content-length: 200000` and a 200 KB body → 413, body `{ error: "payload_too_large" }`.
    - `no CORS headers`: `GET /api/health` with `Origin: https://evil.example` → no `access-control-allow-origin` header.
  - `errors.test.ts`:
    - `500 hides internals`: a test Hono app with `.onError(createErrorHandler(logger))` and a route throwing `new Error("db password is hunter2")` → 500, body is `{ error: "internal_error", requestId: <string> }`, response text doesn't contain `hunter2` or `at `; the logger output does contain the error message.
- [ ] **Step 2:** Run `pnpm --filter @panthera/server test` — Expected: new tests FAIL.
- [ ] **Step 3:** Implement `errors.ts`, `routes/health.ts`, `app.ts`.
- [ ] **Step 4:** Run `pnpm --filter @panthera/server test && pnpm lint && pnpm typecheck` — Expected: all pass.
- [ ] **Step 5: Commit** — `feat(server): add Hono app with health route and secure middleware`

---

### Task 6: `apps/server` — entry point, startup errors and graceful shutdown

**Files:**

- Create: `apps/server/src/index.ts`, `src/start.ts`, `src/version.ts`
- Test: `apps/server/src/start.test.ts`

**Interfaces:**

- Consumes: `loadConfig`, `isLoopbackHost`, `createLogger`, `createApp`.
- Produces, in `version.ts`: `function readVersion(): string` — reads `../package.json` relative to `import.meta.url` with `fs`, validates `{ version: string }` with Zod.
- Produces, in `start.ts`:
  - `interface StartOptions { readonly config: Config; readonly logger: Logger; readonly app: { fetch: (req: Request) => Response | Promise<Response> }; readonly exit: (code: number) => void; readonly shutdownTimeoutMs?: number /* default 10_000 */ }`
  - `function startServer(opts: StartOptions): { readonly server: import("node:http").Server; readonly shutdown: (signal: string) => Promise<void> }` — calls `serve({ fetch, hostname: config.host, port: config.port })`; logs `info` with the URL once listening; logs `warn` if `!isLoopbackHost(config.host)`; on server `error` (e.g. `EADDRINUSE`) logs one `fatal` line naming host:port and calls `exit(1)`; `shutdown` closes the server, calls `exit(0)` when closed, or `exit(1)` if `shutdownTimeoutMs` passes first. Calling `shutdown` twice is a no-op the second time.
- `index.ts`: `loadConfig(process.env)` (on `ConfigError`, write the message to stderr and `process.exit(1)` — the logger doesn't exist yet), create logger, `createApp({ logger, version: readVersion(), startedAt: Date.now() })`, `startServer({ …, exit: process.exit })`, register `SIGINT`/`SIGTERM` → `shutdown`.

- [ ] **Step 1: Write the failing tests** (use port `0` for a random free port; `exit` is a `vi.fn()`):
  - `listens on loopback and serves health`: start with `host: "127.0.0.1", port: 0`; `fetch` `/api/health` on the bound port → 200; then `await shutdown("SIGTERM")` → `exit` called with `0`.
  - `startServer exits 1 when the port is taken`: occupy a port with a plain `net.Server`, start on that port → `exit` called with `1`; the logger output has one `fatal` entry containing the port number.
  - `warns when host is not loopback`: start with `host: "0.0.0.0", port: 0` → logger output contains a `warn` entry; shut down.
  - `shutdown is idempotent`: two `shutdown` calls → `exit` called exactly once.
- [ ] **Step 2:** Run `pnpm --filter @panthera/server test` — Expected: FAIL.
- [ ] **Step 3:** Implement `version.ts`, `start.ts`, `index.ts`.
- [ ] **Step 4:** Run `pnpm --filter @panthera/server test && pnpm --filter @panthera/server build && pnpm lint && pnpm typecheck` — Expected: pass.
- [ ] **Step 5: Manual check**
      Run: `pnpm --filter @panthera/server start &` then `curl -s 127.0.0.1:8787/api/health`, then `curl -s --max-time 2 http://$(ipconfig getifaddr en0):8787/api/health; echo "exit=$?"`, then `kill %1`.
      Expected: first curl prints `{"status":"ok","version":"<version from apps/server/package.json>",…}`; second curl fails (non-zero exit); the server logs a clean shutdown.
- [ ] **Step 6: Commit** — `feat(server): add entry point with startup errors and graceful shutdown`

---

### Task 7: `apps/web` — dashboard shell and health status

**Files:**

- Create: `apps/web/package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `components.json`, `src/main.tsx`, `src/index.css`, `src/routes/__root.tsx`, `src/routes/index.tsx`, `src/lib/utils.ts`, `src/lib/api.ts`, `src/features/health/fetch-health.ts`, `src/features/health/use-health.ts`, `src/features/health/health-status.tsx`, `src/test/setup.ts`
- Generated (committed): `src/routeTree.gen.ts`
- Test: `src/features/health/fetch-health.test.ts`, `src/features/health/health-status.test.tsx`
- Modify: root `tsconfig.json` (add reference)

**Interfaces:**

- Consumes: `AppType` from `@panthera/server/app` (type-only import, `workspace:*` **dev** dependency + TS project reference), `HealthResponseSchema`/`HealthResponse` from `@panthera/shared`.
- Produces:
  - `lib/api.ts`: `export const apiClient = hc<AppType>("/")` (calls go to `apiClient.api.health.$get()`).
  - `lib/utils.ts`: `cn(...inputs: ClassValue[]): string` (shadcn standard: `clsx` + `tailwind-merge`).
  - `fetch-health.ts`: `function fetchHealth(client?: typeof apiClient): Promise<HealthResponse>` — throws `Error("Server returned <status>")` when `!res.ok`, and throws when the body fails `HealthResponseSchema.safeParse` (and when the body isn't JSON).
  - `use-health.ts`: `function useHealth(): UseQueryResult<HealthResponse, Error>` — query key `["health"]`, `refetchInterval: 5_000`, `retry: false` (the UI shows unreachable at once and the interval retries).
  - `health-status.tsx`: `type HealthState = { kind: "loading" } | { kind: "ok"; data: HealthResponse } | { kind: "error"; message: string }`; `function HealthStatusView(props: { state: HealthState }): JSX.Element` (presentational); `function HealthStatus(): JSX.Element` (maps `useHealth()` to `HealthState`).
- `vite.config.ts`: plugins TanStack Router (file-based, `autoCodeSplitting`), React, Tailwind; `server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: { "/api": "http://127.0.0.1:8787" } }` (comment: must match the server's default `PORT`).
- `index.css`: Tailwind import + shadcn theme tokens (light and dark). `components.json` configured, **no components added**.
- Dependencies: `react`, `react-dom`, `@tanstack/react-router`, `@tanstack/react-query`, `hono`, `zod`, `clsx`, `tailwind-merge`, `@panthera/shared`. Dev: `vite`, `@vitejs/plugin-react`, `@tanstack/router-plugin`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@panthera/server`.
- Vitest: `environment: "jsdom"`, `setupFiles: ["src/test/setup.ts"]` (jest-dom matchers + `cleanup`).

- [ ] **Step 1: Write the failing tests**:
  - `fetch-health.test.ts` (a stub `client` whose `api.health.$get` resolves a `Response`):
    - `returns parsed data for a valid body`.
    - `throws on a non-OK status`: 502 → rejects with message containing `502`.
    - `fetchHealth rejects a schema-mismatched body`: `{ status: "ok" }` (no version) → rejects.
    - `rejects a non-JSON body`: `new Response("<html>Bad Gateway</html>", { status: 200 })` → rejects.
  - `health-status.test.tsx` (render `HealthStatusView`):
    - `renders loading state`: text `Checking server…`.
    - `renders ok state`: text `Server online`, plus the version `v0.1.0` and uptime.
    - `renders unreachable state`: `{ kind: "error", message: "Server returned 502" }` → text `Server unreachable` and the message.
- [ ] **Step 2:** Run `pnpm --filter @panthera/web test` — Expected: FAIL.
- [ ] **Step 3:** Implement the files above; generate `routeTree.gen.ts` by running the dev server or build once. `__root.tsx` holds `QueryClientProvider` and a page shell with the app name; `routes/index.tsx` renders `<HealthStatus />`.
- [ ] **Step 4:** Run `pnpm --filter @panthera/web test && pnpm build && pnpm check` — Expected: all pass, zero warnings; `apps/web/dist` contains no server code (`grep -r "createApp\|pino" apps/web/dist` finds nothing).
- [ ] **Step 5: Manual check**
      Run: `pnpm dev`, open `http://127.0.0.1:5173`.
      Expected: "Server online" with version and uptime increasing every 5 s. Stop only the server → within 5 s the page shows "Server unreachable". Restart → back to online.
- [ ] **Step 6: Commit** — `feat(web): add dashboard shell with live server health`

---

### Task 8: CI, Dependabot, docs, and push

**Files:**

- Create: `.github/workflows/ci.yml`, `.github/dependabot.yml`, `CONTRIBUTING.md`
- Modify: `README.md`

**Interfaces:**

- Consumes: root `check` and `build` scripts (Task 1).

- [ ] **Step 1:** `ci.yml`: triggers `push` (all branches) and `pull_request`; top-level `permissions: contents: read`; `concurrency` cancels superseded runs per ref; one job on `ubuntu-latest`: checkout (`fetch-depth: 0` for gitleaks) → `actions/setup-node` with `node-version-file: .node-version` → `corepack enable` → `pnpm install --frozen-lockfile` → `pnpm check` → `pnpm build` → `pnpm audit --prod --audit-level=high` → gitleaks. Every `uses:` pinned to a full commit SHA with a `# vX.Y.Z` comment; look SHAs up with `git ls-remote https://github.com/<owner>/<action> refs/tags/<tag>`.
- [ ] **Step 2:** `dependabot.yml`: ecosystems `npm` (directory `/`) and `github-actions`; weekly; grouped (one group for dev deps, one for prod deps); `cooldown: default-days: 1` to match `minimumReleaseAge`.
- [ ] **Step 3:** `CONTRIBUTING.md` from spec §8.3: setup (`corepack enable`, `pnpm install`, `cp .env.example .env`), branch names, Conventional Commits, `pnpm check` before pushing, the shared script names, the lint-exception rule, the "no secrets in logs or code" rule, and that an auth layer is required before any purchase or credential endpoint. README: Node 22 → 24, Hono marked decided (drop it from Open Questions), add a "Getting Started" section linking CONTRIBUTING.
- [ ] **Step 4: Verify locally**
      Run: `rm -rf node_modules apps/*/node_modules packages/*/node_modules **/dist && pnpm install --frozen-lockfile && pnpm check && pnpm build && pnpm audit --prod --audit-level=high`
      Expected: every command exits 0.
- [ ] **Step 5: Commit** — `ci: add CI workflow, Dependabot, and contributing guide`
- [ ] **Step 6: Push** (owner approved)
      Run: `git push -u origin chore/monorepo-skeleton`
      Then check the run: `curl -s "https://api.github.com/repos/paoburgos/panthera-bot/actions/runs?branch=chore/monorepo-skeleton&per_page=1" | grep -E '"(status|conclusion)"'` until `status` is `completed`.
      Expected: `conclusion: success`. If the repo is private and the API returns 404, ask the owner to check the Actions tab. If CI fails, fix, commit, push again.
- [ ] **Step 7:** Tell the owner to open the PR from the link `git push` printed.
