# AGENTS.md — rules for coding agents in this repo

## Project

Triage: incident management + public status page. MERN + TypeScript monorepo (npm workspaces):
server/ (Express 5, Mongoose 9, Zod 4), client/ (React 19, Vite 8, React Router 8, TanStack Query 5, Tailwind 4), e2e/ (Playwright).
Spec: docs/REQUIREMENTS.md. API contract: docs/API.md. Decisions: docs/DECISIONS.md.

## Version rules (Dec 2026) — do not use older patterns

- Node 26, ESM everywhere. Server imports use `.js` extensions (module NodeNext).
- Express 5: async errors propagate automatically (no try/catch wrappers, no express-async-errors).
  `req.query` is read-only → validated input goes to `res.locals.input`. SPA fallback is `app.get('/{*splat}')`.
  `req.body` may be undefined. Do not use express-mongo-sanitize.
- Mongoose 9: middleware are async functions; never call `next()` in pre hooks. Never pass null filters.
  `sanitizeFilter` is on: a filter value with `$` keys is wrapped in `$eq`, so `{ status: { $in: list } }`
  throws a CastError (the API answers 400 INVALID_ID). Wrap operators you mean:
  `{ status: mongoose.trusted({ $in: list }) }`. `$or`/`$and` themselves are fine, but operators inside them
  still need `trusted()`. For "contains this text" searches use `containsText(q)` from `lib/regex.ts`;
  never build a RegExp from user text (a line separator in it makes MongoDB fail with a 500).
- React Router 8: import from `react-router`; `RouterProvider` from `react-router/dom`. Never `react-router-dom`.
- Zod 4: `z.email()`, `{ error: '...' }`, strict objects at the HTTP boundary.
- Tailwind 4 via `@tailwindcss/vite` + `@import "tailwindcss";`.
- Lint = oxlint, format = Prettier, types = tsc. Do not add ESLint/typescript-eslint (incompatible with TS 7).
- Tests: never `vi.useFakeTimers()` around DB code; stub `clock.now()`.

## Architecture rules

- `server/src/modules/<feature>/`: `*.routes.ts` → `*.controller.ts` (HTTP only) → `*.service.ts` (rules + DB) → `*.model.ts`.
- Controllers never import models. Services never touch req/res. Pure logic lives in `*.lifecycle.ts` with unit tests.
- All input validated by Zod schemas in `*.schemas.ts` via `validate()`. Throw AppError subclasses from `lib/errors.ts`.
- Responses: `{ data }` or `{ data, meta }`. Errors only via the central error handler.
- Incident writes that change state go through the version compare-and-set helper.
- client: API calls only in `src/api/*`; components use hooks from `features/*/hooks`; server state = TanStack Query;
  filters live in the URL.
- client, colours: only the tokens in `index.css` (`ink`, `muted`, `edge`, `line`, `wash`, `accent`, `sev1`…`sev4`, `ok`).
  Red, orange and amber mean something is wrong; never use them as decoration.
- client, reuse before writing new: `components/ui/*` (PageHeader, Dialog, FormField and its fields, SeverityTag, StatusMark,
  Skeleton, EmptyState, ErrorState, toasts), `lib/labels.ts` (names and colours of severities and statuses), `lib/format.ts`, `lib/query-keys.ts`.
  After a change, put the answer in the cache and invalidate every key worked out from it (see `useIncident.ts`).

## Conventions

- Named exports. No `any`. No non-null `!` without a comment. Components PascalCase.tsx, hooks useX.ts.
- Every endpoint ships with Supertest tests asserting status, body AND database state.
- Conventional Commits. Small PRs.

## Never

- Add dependencies without asking. Disable lint rules. Delete or skip tests to go green.
- Put tokens in localStorage. Commit .env or secrets. Return passwordHash.
