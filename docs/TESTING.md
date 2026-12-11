# Testing

> Work in progress: strategy, inventory, coverage and manual results get filled in as features land.

## How to run

```bash
npm test               # server (Vitest + Supertest + in-memory MongoDB) and client (Vitest + Testing Library)
npm run test:coverage  # same, with server coverage
```

The first server run downloads a MongoDB binary (about 880 MB), then caches it.

## Bug log

| ID     | Found by                 | Symptom                                                                                                                                          | Root cause                                                                                                                                                                                                                            | Fix                                                                                                                                                                        | Regression test                                                                                     |
| ------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| BUG-01 | test                     | A request for a missing hashed asset (`/assets/x.js`) returned 500, not 404                                                                      | `serve-static` (via `send`) raises the 404 with `expose: false`, because its message holds the server's file path. The error handler only passed through `expose: true` 4xx errors                                                    | Keep any 4xx status from Express internals; use the library's message only when `expose` is true, otherwise a generic one                                                  | `spa.test.ts`: "returns 404 for a missing asset, never index.html or the server file path"          |
| BUG-02 | manual (browser console) | Signing out logged "useCurrentUser() was called outside &lt;RequireAuth&gt;" from React Router's error boundary; React recovered by re-rendering | Sign-out cleared the query cache and set `['me']` to null while `AppShell` was mounted. The router transition re-rendered `AppShell` before `RequireAuth` swapped it for the redirect, and `useCurrentUser()` read the now-null cache | `RequireAuth` provides the user through a React context, so pages read the value from the guard's last render; sign-out only sets `['me']` to null and drops other queries | `AppShell.test.tsx`: "signs out to the login page without any render error" (failed before the fix) |
