# Repository Guidelines

## Project Structure & Module Organization
This repository is a Cloudflare Workers MVP for CC98-based Telegram group verification.

- `src/index.ts`: Worker entry and HTTP routes.
- `src/telegram/`: grammY bot wiring and Telegram webhook handling.
- `src/services/`: CC98 OAuth exchange and Telegram Bot API calls.
- `src/db/`: D1 query helpers.
- `src/lib/`: shared helpers such as HTML rendering and state signing.
- `migrations/`: D1 schema migrations.
- `wrangler.jsonc`: Worker and D1 bindings.

If you add tests, place them under `tests/` and mirror the source layout.

## Build, Test, and Development Commands
- `npm install`: install project dependencies.
- `npm run dev`: start local Worker development with Wrangler.
- `npm run check`: run TypeScript type checks.
- `npm run db:migrate:local`: apply D1 migrations locally.
- `npm run deploy`: deploy the Worker.

Secrets belong in `.dev.vars` locally and Wrangler secrets in production. Do not commit real bot tokens or CC98 secrets.

## Coding Style & Naming Conventions
Use the existing TypeScript style:

- Use 4-space indentation and UTF-8 source files.
- Prefer `camelCase` for variables/functions and `PascalCase` only for types/classes.
- Keep route handlers and external API calls asynchronous.
- Put persistence in `src/db`, provider integrations in `src/services`, and transport logic in `src/telegram` or `src/index.ts`.

No formatter is enforced yet, so keep imports tidy and avoid mixing unrelated concerns in one file.

## Testing Guidelines
There is no automated test suite yet. For each change, at minimum:

- run `npm run check`,
- test the Worker with `npm run dev`,
- verify `/telegram/webhook`, `/verify/start`, and `/oauth/cc98/callback`,
- test one successful join flow and one expired-state flow against local D1.

If you introduce tests, prefer `vitest` or `wrangler test`, name files `*.test.ts`, and cover state validation, expiry, and D1 query behavior.

## Commit & Pull Request Guidelines
Recent history uses short Conventional Commit prefixes such as `feat:`, `fix:`, `docs:`, and `init:`. Keep commit messages imperative and scoped to one change.

Pull requests should include a short summary, config or migration impact, required secret changes, and manual verification steps. For verification-page UI changes, include a screenshot.

## Security & Configuration Tips
Never commit production `.dev.vars`, bot tokens, or CC98 secrets. Validate webhook secret checks, CC98 callback handling, and D1 schema changes carefully because they directly affect who gets approved into Telegram groups.
