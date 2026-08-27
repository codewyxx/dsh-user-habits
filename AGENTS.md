# AGENTS.md

Rules for AI agents and contributors working in this repository.

## Build & test

- Always run `pnpm typecheck` and `pnpm test` before committing.
- Core logic must be pure and unit-testable; keep SDK-dependent code in
  `src/index.ts` (host) and `src/client/` (browser).
- Types come from `@deepseek-ai/*` npm SDK devDependencies. Never add
  tsconfig paths/references to a DSH source checkout.

## Code layout

- `src/core/` — pure shared logic (types, confidence, decay, filtering).
- `src/index.ts` — host half (session listeners, extraction, storage, APIs).
- `src/client/` — browser half (settings UI, new-session selector).

## Privacy

- Never store raw conversation content.
- Keep all user data local by default.
- Respect per-session opt-out and sensitive-data filtering.
