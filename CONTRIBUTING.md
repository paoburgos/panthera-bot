# Contributing

## Setup

Requires Node 24 (see `.node-version`).

```sh
corepack enable        # installs the pnpm version pinned in package.json
pnpm install
cp .env.example .env
pnpm dev               # server on 127.0.0.1:8787, dashboard on http://127.0.0.1:5173
```

The repo-root `.env` is optional. The server's `dev` and `start` scripts load it with Node's `--env-file-if-exists` (Node prints a one-line notice when it is missing), and `apps/web/vite.config.ts` reads `HOST` and `PORT` from it so the `/api` dev proxy follows the server. Variables already set in the shell win over the file (so `pnpm start` always runs with `NODE_ENV=production`). These values are only used in config and never reach browser code.

`pnpm dev` also runs the packages' `tsc --watch`, so edits in `packages/*` are picked up without restarting.

`pnpm-workspace.yaml` holds the pnpm settings: exact version pinning, a one-day minimum release age, strict engines, and the install-script allowlist.

## Branches and commits

- Branch names: `feat/...`, `fix/...`, `chore/...`, `docs/...`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(server): add health route`.
- Never commit anything under `.superpowers/`, and never commit `.env` files.

## Before pushing

Run `pnpm check` (format check, lint, typecheck, test). It must pass; CI is the gate and runs the same checks plus `pnpm build`, `pnpm audit` and gitleaks. If the repo ever moves to a GitHub organization, gitleaks-action v2 needs a `GITLEAKS_LICENSE` secret.

Every package exposes the same scripts: `dev`, `build`, `typecheck`, `lint`, `test`. At the root, `pnpm build:deps` builds the shared packages and the server's types; it runs automatically before `dev`, `lint`, `typecheck` and `test`.

## Dependencies

- Versions are pinned exactly (`pnpm add` does this by default) and must be at least a day old.
- Dependency install scripts are blocked. Only `esbuild` is allowed, in `allowBuilds` in `pnpm-workspace.yaml`. The "skills" install scripts of TanStack packages are intentionally not approved. Add an exception only with a written reason.

## Lint rules

ESLint runs with zero warnings allowed. Do not add `eslint-disable` comments or config-level exceptions without a written reason next to them. No `any` in hand-written code.

## Security

- No secrets in logs or code. Configuration comes from the environment (see `.env.example`).
- The server binds to `127.0.0.1` by default and has no CORS middleware.
- An authentication layer is required before adding any endpoint that makes purchases or handles credentials.
