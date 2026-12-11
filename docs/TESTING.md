# Testing

> Work in progress: strategy, inventory, coverage and manual results get filled in as features land.

## How to run

```bash
npm test               # server (Vitest + Supertest + in-memory MongoDB) and client (Vitest + Testing Library)
npm run test:coverage  # same, with server coverage
```

The first server run downloads a MongoDB binary (about 880 MB), then caches it.

## Bug log

| ID     | Found by | Symptom                                                                     | Root cause                                                                                                                                                                         | Fix                                                                                                                       | Regression test                                                                            |
| ------ | -------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| BUG-01 | test     | A request for a missing hashed asset (`/assets/x.js`) returned 500, not 404 | `serve-static` (via `send`) raises the 404 with `expose: false`, because its message holds the server's file path. The error handler only passed through `expose: true` 4xx errors | Keep any 4xx status from Express internals; use the library's message only when `expose` is true, otherwise a generic one | `spa.test.ts`: "returns 404 for a missing asset, never index.html or the server file path" |
