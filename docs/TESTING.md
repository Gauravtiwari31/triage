# Testing

## Approach

| Level      | What it covers                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit       | The incident rules: every move from one status to another, the status page derivation, text and time helpers                                           |
| API        | Every endpoint through real HTTP on a real in-memory MongoDB: the status code, the body, and what is in the database afterwards                        |
| Interface  | Each screen with its API calls replaced: loading, empty, failed, validation, conflicts                                                                 |
| End to end | One journey in Chrome on the production build: sign in, declare, acknowledge, add a note, find it in the list, then read the status page as a customer |

MongoDB isn't mocked, because unique indexes, atomic updates and aggregations are what the API relies on.

To check that the tests guard the rules, rules were broken on purpose, one at a time, to see a test fail. That found rules nothing was guarding, and tests were added for them.

## How to run

```bash
npm test               # server and client
npm run test:coverage  # same, with server coverage
npm run build && npm run test:e2e   # needs Chrome
```

The first server run downloads a MongoDB binary (about 880 MB), then caches it.

## Results

Server: 248 tests. Statements 97.7%, branches 93.8%, functions 100%, lines 98.2%. Client: 82 tests. End to end: 1.

**The list's index.** The default order is `startedAt`, then `number`. MongoDB can use an index for a sort only when the index holds every field of it, in that order. Measured with `explain('executionStats')` on 2,000 incidents, for a page of 20:

| Index on `incidents`                  | Documents read | Sorted in memory |
| ------------------------------------- | -------------- | ---------------- |
| `{ startedAt: -1 }` (before)          | 2,000          | yes              |
| `{ startedAt: -1, number: -1 }` (now) | 20             | no               |

Test INC-23 in `incident-list.test.ts` keeps it that way.

## Checked by hand

On the demo data, in a Chromium browser:

| Scenario                                                   | Result                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| Declare with an empty form                                 | An error on each field, nothing sent                          |
| A start time more than 30 days ago                         | The server's error appears on that field                      |
| A teammate changes the severity while you edit the title   | Conflict message; your title is kept, their severity is taken |
| Delete a service that incidents use                        | Refused, with an offer to archive it                          |
| An internal note on an incident that is on the status page | The note never appears there                                  |
| Filter and search the list, then open its address again    | Same list, with the filters filled in                         |
| An incident address that doesn't exist                     | "Incident not found", not an error page                       |
| Every screen at 360 px                                     | No sideways scrolling                                         |
| Dialogs with the keyboard                                  | Focus goes in, Escape closes, focus returns to the button     |

Not checked yet: Firefox, Safari and slow networks.

## Bug log

| ID     | Found by                 | Symptom                                                                                                                                                                                                       | Root cause                                                                                                                                                                                                                            | Fix                                                                                                                                                                                                                 | Regression test                                                                                                                                        |
| ------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| BUG-01 | test                     | A request for a missing hashed asset (`/assets/x.js`) returned 500, not 404                                                                                                                                   | `serve-static` (via `send`) raises the 404 with `expose: false`, because its message holds the server's file path. The error handler only passed through `expose: true` 4xx errors                                                    | Keep any 4xx status from Express internals; use the library's message only when `expose` is true, otherwise a generic one                                                                                           | `spa.test.ts`: "returns 404 for a missing asset, never index.html or the server file path"                                                             |
| BUG-02 | manual (browser console) | Signing out logged "useCurrentUser() was called outside &lt;RequireAuth&gt;" from React Router's error boundary; React recovered by re-rendering                                                              | Sign-out cleared the query cache and set `['me']` to null while `AppShell` was mounted. The router transition re-rendered `AppShell` before `RequireAuth` swapped it for the redirect, and `useCurrentUser()` read the now-null cache | `RequireAuth` provides the user through a React context, so pages read the value from the guard's last render; sign-out only sets `['me']` to null and drops other queries                                          | `AppShell.test.tsx`: "signs out to the login page without any render error" (failed before the fix)                                                    |
| BUG-03 | code review              | `GET /services?q=` with a NUL character returned 500 instead of a list                                                                                                                                        | `escapeRegex` left NUL in the pattern, and MongoDB refuses to serialize a regex whose source holds a raw NUL byte. That error is not an `AppError`, so the handler answered `500 INTERNAL_ERROR`                                      | `escapeRegex` writes NUL as `\x00`, which matches a literal NUL. The planned incident search reuses the helper, so it is covered too                                                                                | `services.test.ts`: "searches for a NUL character without failing (BUG-03)"; `text-helpers.test.ts`: the NUL case                                      |
| BUG-04 | code review              | Two different service names in Hindi or Tamil (for example "भुगतान सेवा" and "भिगतान सेवा") clashed with a false `409 DUPLICATE`                                                                                 | The slug kept only letters and digits, but vowel signs in these scripts are combining marks, so they became dashes and different words got the same slug                                                                              | The slug keeps combining marks, and first drops invisible characters (zero-width spaces, soft hyphens, variation selectors) so they can't make a look-alike name. The name rule now asks for a real letter or digit | `services.test.ts`: "keeps names in scripts with vowel signs apart"; `text-helpers.test.ts`: the new slug cases                                        |
| BUG-05 | code review              | A start time up to 1 minute ahead (allowed for clock skew) was stored as is, so an incident could start after it was declared                                                                                 | `createIncident` saved `startedAt` unchanged after validation, which allows 60 s of skew. Durations measured from it (MTTA, MTTR) could come out negative                                                                             | Store `startedAt` as now when the value given is later than now                                                                                                                                                     | `incidents.test.ts`: "stores a start time inside the clock-skew allowance as now, never in the future"                                                 |
| BUG-06 | code review              | `GET /services?q=` with a Unicode line separator (U+2028 or U+2029) returned 500 instead of a list                                                                                                            | The search built a `RegExp`. JavaScript writes a line separator in a RegExp's source as `\u2028`, and MongoDB's regex engine refuses `\u` escapes                                                                                     | Searches go through `containsText()`, which sends the escaped text as a `$regex` string, so JavaScript never rewrites it                                                                                            | `services.test.ts`: "searches for a line separator without failing (BUG-06)" and the paragraph separator case                                          |
| BUG-07 | code review              | A service name made of invisible letters (U+3164) was refused, but the error named `slug`, a field the form doesn't have. Separately, a zero-width space before an accent let a twin of "Café Orders" through | The name rule checked the name as typed, where U+3164 counts as a letter, while the slug drops it. The slug also joined letters and accents before dropping invisible characters                                                      | The name rule checks the slug; the slug drops invisible characters first                                                                                                                                            | `services.test.ts`: "rejects a name made of invisible letters, and says which field is wrong (BUG-07)"; `text-helpers.test.ts`: the two new slug cases |
| BUG-08 | code review              | `npm run seed -- --reset`, meant for a local database, could wipe the live one                                                                                                                                | The only guard was `NODE_ENV=production`, which is never set on a laptop. A `MONGODB_URI` left in the terminal from seeding the live site wins over `.env`                                                                            | Any database that isn't on this machine needs `--allow-prod`, and every message names the database and host                                                                                                         | `seed-guard.test.ts`: "refuses a database on another machine without --allow-prod (BUG-08)"                                                            |
