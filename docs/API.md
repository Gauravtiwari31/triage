# API

The REST API behind Triage. Every path below is relative to `/api/v1`.

Endpoints marked **Live** are implemented and covered by Supertest tests in `server/test/`.
Endpoints marked **Planned** are the agreed contract for work that lands in later pull requests.
The domain rules these endpoints enforce (lifecycle, status page, metrics) are written once, in
[REQUIREMENTS.md §6](REQUIREMENTS.md#6-domain-rules-single-source-of-truth).

## Try it in one minute

`npm run dev:demo` starts the API on `http://localhost:4000` with an in-memory database and
demo data. Then:

```bash
# Sign in as the demo responder; the session cookie goes into jar.txt.
curl -c jar.txt -H "Content-Type: application/json" \
  -d '{"email":"responder@triage.demo","password":"triage-responder-demo"}' \
  http://localhost:4000/api/v1/auth/login

# Any later request sends the cookie back.
curl -b jar.txt http://localhost:4000/api/v1/services
```

These are bash commands. On Windows, run them in Git Bash: PowerShell handles the quotes and line
breaks differently.

## Conventions

**Requests**

- JSON bodies only, at most 100 kb, sent with `Content-Type: application/json`. A body of any other
  type isn't read, so the request fails validation as if it were empty.
- Schemas are strict: an unknown field in a body is a `400 VALIDATION_ERROR`, not silently ignored.
  So is an unknown query parameter on an endpoint that documents a query.
- Ids are MongoDB ObjectIds: 24 hexadecimal characters. A malformed id in the path is a
  `400 INVALID_ID`.
- Dates are ISO-8601 strings. Responses are always UTC (`2026-12-13T08:40:00.000Z`). Inputs must
  carry an offset: `Z` or one like `+05:30`.

**Authentication and roles**

- Signing in sets a `triage_session` cookie: httpOnly, `SameSite=Lax`, `Secure` in production,
  valid for `JWT_TTL` (default 24 hours). Browsers send it automatically.
- No cookie, or an invalid or expired one, is a `401 UNAUTHENTICATED`.
- There are two roles. `responder` can declare and work incidents. `admin` can also manage the
  service catalog and delete incidents. Registering creates a responder; the admin account comes
  from the seed. The role is read from the database on every request, so a role change applies at
  once.
- A signed-in user without the required role gets `403 FORBIDDEN`.

**Responses**

- One resource: `{ "data": { ... } }`.
- A paginated list: `{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }`.
  The service catalog is small, so `GET /services` returns everything with no `meta`.
- Deletes and sign-out: `204` with no body.

**Errors** always have this shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are invalid.",
    "details": [{ "path": "title", "message": "Use at least 5 characters" }],
    "requestId": "8b2679b3-0d6f-43de-9cab-4b4c0f2677e0"
  }
}
```

`code` is stable and meant for programs; `message` is meant for people. `details` appears when
there is something per field to say. The full list of codes is at the end of this page.

**Request ids.** Every response has an `X-Request-Id` header, and every error body repeats it as
`requestId`. The server logs carry the same id, so a bug report with that id leads straight to the
log line. You can send your own `X-Request-Id` (up to 128 letters, digits, `_`, `.` or `-`);
anything else is replaced with a fresh UUID.

**Rate limit.** `POST /auth/login` and `POST /auth/register` allow `AUTH_RATE_LIMIT_MAX` attempts
(default 10) per IP address per 15 minutes, counted together. Past that: `429 RATE_LIMITED`. The
`RateLimit` and `RateLimit-Policy` headers show what is left.

## Endpoints at a glance

| Method | Path                         | Who       | Status  |
| ------ | ---------------------------- | --------- | ------- |
| POST   | `/auth/register`             | anyone    | Live    |
| POST   | `/auth/login`                | anyone    | Live    |
| POST   | `/auth/logout`               | anyone    | Live    |
| GET    | `/auth/me`                   | signed in | Live    |
| GET    | `/services`                  | signed in | Live    |
| POST   | `/services`                  | admin     | Live    |
| GET    | `/services/:id`              | signed in | Live    |
| PATCH  | `/services/:id`              | admin     | Live    |
| DELETE | `/services/:id`              | admin     | Live    |
| GET    | `/incidents`                 | signed in | Live    |
| POST   | `/incidents`                 | signed in | Live    |
| GET    | `/incidents/:id`             | signed in | Live    |
| PATCH  | `/incidents/:id`             | signed in | Live    |
| DELETE | `/incidents/:id`             | admin     | Live    |
| POST   | `/incidents/:id/acknowledge` | signed in | Live    |
| POST   | `/incidents/:id/transitions` | signed in | Live    |
| POST   | `/incidents/:id/notes`       | signed in | Live    |
| GET    | `/metrics/summary`           | signed in | Planned |
| GET    | `/public/status`             | anyone    | Live    |
| GET    | `/health`                    | anyone    | Live    |

## Auth

The user object, as every auth endpoint returns it (there is never a password hash):

```json
{
  "id": "6b1e56a5dcf8dec7cf11b543",
  "name": "Demo Responder",
  "email": "responder@triage.demo",
  "role": "responder",
  "createdAt": "2026-12-13T08:26:13.999Z"
}
```

### POST /auth/register — Live

Body: `name` (2–60 characters), `email`, `password` (at least 8 characters and at most 72 bytes,
the most bcrypt reads). Emails are trimmed and lower-cased.

- `201` with the new user, and the session cookie is set: registering also signs you in.
- `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN`, `429 RATE_LIMITED`.

### POST /auth/login — Live

Body: `email`, `password`.

- `200` with the user, and the session cookie is set.
- `401 INVALID_CREDENTIALS` with the same message for an unknown email and for a wrong password,
  so the response doesn't reveal which emails have accounts.
- `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### POST /auth/logout — Live

Clears the cookie. Always `204`, with or without a session.

### GET /auth/me — Live

`200` with the signed-in user, or `401`. The client calls this on load to restore the session.

## Services

The service catalog: the things that can break. Incidents list the services they affect, and the
status page shows one row per service.

```json
{
  "id": "675a1c0e9b1e8a0012ab34cd",
  "name": "Payments API",
  "slug": "payments-api",
  "description": "Card, UPI and wallet payments for checkout.",
  "tier": "critical",
  "ownerTeam": "Payments",
  "isArchived": false,
  "createdAt": "2026-12-13T08:26:14.120Z",
  "updatedAt": "2026-12-13T08:26:14.120Z"
}
```

`slug` comes from the name, in lower case. Letters and digits of any script are kept, with their
accents and vowel signs; invisible characters are dropped; every other run of characters becomes
one `-`. Names are unique by slug, so "Payments API" and "payments api!" clash.

### GET /services — Live

Query (both optional):

- `includeArchived=true` also returns archived services (default `false`).
- `q` (up to 100 characters) keeps services whose name contains it, ignoring case. It is matched as
  plain text, so `.*` finds nothing.

`200` with every matching service, sorted by slug (name order, ignoring case).
`400 VALIDATION_ERROR` for a bad query.

### POST /services — Live (admin)

Body: `name` (2–60 characters, with at least one letter or digit), `tier` (`critical`, `high` or
`standard`), and optionally `description` (up to 500) and `ownerTeam` (up to 60).

- `201` with the new service.
- `409 DUPLICATE` when the name clashes with another service, including an archived one. Its
  `details` point at `name`.
- `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### GET /services/:id — Live

`200` with the service, archived or not. `404 NOT_FOUND`, `400 INVALID_ID`.

### PATCH /services/:id — Live (admin)

Body: any of `name`, `tier`, `description`, `ownerTeam`, `isArchived`, at least one. A rename
updates the slug.

- `200` with the updated service.
- Archiving (`"isArchived": true`) hides the service from the new-incident picker and from the
  status page. Incidents that already list it keep it.
- `409 DUPLICATE` for a rename that clashes. `400`, `403`, `404`.

### DELETE /services/:id — Live (admin)

- `204` when no incident lists the service.
- `409 SERVICE_IN_USE` when any incident, open or resolved, lists it: archive it instead, so the
  history stays intact.
- `403`, `404`.

## Incidents

An incident as `GET /incidents/:id` returns it:

```json
{
  "id": "675b2d1f4c9e7a0012cd56ef",
  "number": 39,
  "title": "Checkout API returning 502s",
  "description": "",
  "severity": "SEV2",
  "status": "identified",
  "services": [
    {
      "id": "675a1c0e9b1e8a0012ab34cd",
      "name": "Payments API",
      "tier": "critical",
      "isArchived": false
    }
  ],
  "commander": { "id": "6b1e56a5dcf8dec7cf11b543", "name": "Demo Responder" },
  "createdBy": { "id": "6b1e56a5dcf8dec7cf11b543", "name": "Demo Responder" },
  "startedAt": "2026-12-13T07:10:00.000Z",
  "acknowledgedAt": "2026-12-13T07:16:00.000Z",
  "resolvedAt": null,
  "reopenCount": 0,
  "timeline": [
    {
      "id": "675b2d1f4c9e7a0012cd56f0",
      "type": "declared",
      "visibility": "internal",
      "authorId": "6b1e56a5dcf8dec7cf11b543",
      "authorName": "Demo Responder",
      "at": "2026-12-13T07:10:00.000Z"
    },
    {
      "id": "675b2d1f4c9e7a0012cd56f2",
      "type": "status_change",
      "from": "investigating",
      "to": "identified",
      "message": "A bad config in the latest payment gateway release. Rolling it back now.",
      "visibility": "public",
      "authorId": "6b1e56a5dcf8dec7cf11b543",
      "authorName": "Demo Responder",
      "at": "2026-12-13T07:35:00.000Z"
    }
  ],
  "version": 3,
  "createdAt": "2026-12-13T07:10:00.410Z",
  "updatedAt": "2026-12-13T07:37:00.000Z"
}
```

- `number` is a readable id shown as `INC-39`. Numbers go up by one per incident and are never
  reused.
- `severity` is `SEV1` (worst) to `SEV4`. `status` is `investigating`, `identified`, `monitoring`
  or `resolved`.
- `commander` is the person running the response: whoever acknowledged first. `null` until then.
- `timeline[].type` is one of `declared`, `acknowledged`, `status_change`, `severity_change`,
  `note` or `reopened`. `from`, `to` and `message` appear on the types that have them.
- `timeline[].visibility` decides what the public status page may show. Entries written by a
  transition (`status_change`, `reopened`) are `public`, because their message is the public
  update, unless the incident is a SEV4 at that moment: then they are `internal`, and stay so if
  the severity is raised later. Everything else, notes included, is `internal`.
- `version` goes up by one on every write. Writes that change state must send it back as
  `expectedVersion` (see below).
- An entry's `authorName` is copied when the entry is written, so the history reads the same even
  if the person renames their account later.

### POST /incidents — Live

Declares an incident. Body:

| Field         | Rules                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `title`       | 5–120 characters                                                                                              |
| `severity`    | `SEV1`, `SEV2`, `SEV3` or `SEV4`                                                                              |
| `services`    | 1–10 service ids, no repeats; each must exist and not be archived                                             |
| `startedAt`   | optional, defaults to now. No more than 1 minute in the future (clock skew), no more than 30 days in the past |
| `description` | optional, up to 5000 characters                                                                               |

```http
POST /api/v1/incidents
Content-Type: application/json

{ "title": "Checkout API returning 502s", "severity": "SEV2",
  "services": ["675a1c0e9b1e8a0012ab34cd"], "description": "Spike after the 14:05 deploy" }
```

- `201` with the full incident: the next `number`, `status: "investigating"`, `version: 0`, and a
  `declared` timeline entry.
- `400 INVALID_SERVICE` when a listed service doesn't exist or is archived. Each bad entry gets a
  detail such as `{ "path": "services.1", "message": "Unknown or archived service" }`. Nothing is
  written and no number is used up.
- `400 VALIDATION_ERROR` for anything else in the body.

### GET /incidents/:id — Live

`200` with the full incident: services, commander and creator filled in, and the whole timeline.
`404 NOT_FOUND`, `400 INVALID_ID`.

### GET /incidents — Live

The incident list, with filters, search, sorting and pages. Query (all optional):

| Parameter  | Meaning                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `page`     | page number, from 1 (default 1)                                                                                                             |
| `limit`    | page size, 1–100 (default 20)                                                                                                               |
| `sort`     | `-startedAt` (default, newest first), `startedAt`, `severity` (SEV1 first), `-severity`, `number`, `-number`                                |
| `status`   | comma-separated statuses, e.g. `status=investigating,identified`                                                                            |
| `severity` | comma-separated severities, e.g. `severity=SEV1,SEV2`                                                                                       |
| `service`  | one service id: incidents that list it                                                                                                      |
| `q`        | up to 100 characters. `INC-42` or `inc42` finds incident number 42 exactly; anything else is a case-insensitive plain-text search in titles |

- `200` with `data` (incidents without their `timeline`, to keep pages small) and `meta`.
- Ties in the chosen sort are broken by `-number`, so pages never overlap or skip an incident.
- A page past the end returns `data: []` with the real `total`.
- `400 VALIDATION_ERROR` for an unknown parameter, an unknown status or severity, a bad `service`
  id, or `page`/`limit` out of range.

### PATCH /incidents/:id — Live

Edits an incident. Body: `expectedVersion` plus any of `title`, `description`, `severity`.

- `200` with the updated incident. A severity change adds a `severity_change` entry. An edit that
  changes nothing writes nothing, so `version` stays the same.
- `400 VALIDATION_ERROR` when there is nothing to change or a field is invalid.
- `409 INVALID_STATE` when changing the severity of a resolved incident.
- `409 VERSION_CONFLICT` when `expectedVersion` is stale (see below).

### DELETE /incidents/:id — Live (admin)

`204`, or `403`, `404`. The incident and its timeline are gone for good, and its number is not reused.

### POST /incidents/:id/acknowledge — Live

"I'm on it." No body.

- The first acknowledgement sets `acknowledgedAt`, makes the caller the commander if there is none,
  and adds an `acknowledged` entry. `200` with the incident.
- A repeat changes nothing and still returns `200` (idempotent), so a double click is harmless.
- `409 INVALID_STATE` on a resolved incident.

### POST /incidents/:id/transitions — Live

Moves the incident to another status. Body: `expectedVersion`, `to`, and `message` (3–2000
characters). The message is public: it appears on the status page. On a SEV4, which is never on that
page, the message stays internal.

- Allowed moves are in the lifecycle table in REQUIREMENTS.md §6: any open status to any other
  status, and `resolved` only back to `investigating`, which counts as a reopen.
- Resolving sets `resolvedAt` from the server clock, and `acknowledgedAt` too if nobody
  acknowledged. Reopening clears `resolvedAt`, adds one to `reopenCount` and adds a `reopened`
  entry.
- `200` with the incident.
- `409 INVALID_TRANSITION` for a move the table doesn't allow, including to the same status.
- `409 VERSION_CONFLICT` when `expectedVersion` is stale.

### POST /incidents/:id/notes — Live

Adds an internal note. Body: `message` (1–2000 characters after trimming). Notes only append, so
no `expectedVersion` is needed.

- `201` with the new timeline entry. Like every write it raises the incident's `version`, so reload
  the incident before the next edit or transition.
- `400 VALIDATION_ERROR` for an empty note.

### Concurrent edits: `expectedVersion`

Two responders can work the same incident at once. Every state-changing write (edit, transition)
sends the `version` it last saw as `expectedVersion`. The server applies the write only if the
incident is still at that version, in one atomic database update. The version is checked before the
lifecycle rules, so a stale page always gets this answer, never a confusing `INVALID_TRANSITION`:

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "This incident changed since you loaded it.",
    "details": [{ "path": "version", "message": "expected 3, current 4" }],
    "requestId": "b6f1c2d0-5a7e-4f3b-9c1d-2e8a4b6f0c3d"
  }
}
```

The client then reloads the incident, shows what changed, and keeps what the user typed so they
can send it again. No update is ever lost silently.

## Metrics — Planned

### GET /metrics/summary

Numbers for the dashboard. Query (all optional):

- `from`, `to`: ISO-8601 with an offset. The window is `[from, to)`, by `startedAt`. Default: the
  last 30 days. `from` must be before `to`, and at most 365 days before it.
- `tz`: an IANA time zone such as `Asia/Kolkata` (default `UTC`). Used to cut days for the trend.

`200` with:

```json
{
  "data": {
    "openBySeverity": { "SEV1": 0, "SEV2": 1, "SEV3": 1, "SEV4": 0 },
    "mtta": {
      "overall": 912000,
      "bySeverity": { "SEV1": 420000, "SEV2": 840000, "SEV3": 1080000, "SEV4": null }
    },
    "mttr": {
      "overall": 9540000,
      "bySeverity": { "SEV1": 6600000, "SEV2": 8400000, "SEV3": 10200000, "SEV4": null }
    },
    "trend": [
      { "date": "2026-12-12", "count": 2 },
      { "date": "2026-12-13", "count": 0 }
    ],
    "topServices": [{ "id": "675a1c0e9b1e8a0012ab34cd", "name": "Payments API", "count": 9 }]
  }
}
```

- `openBySeverity` counts incidents open right now, whatever the window.
- `mtta` and `mttr` are means in **milliseconds**, overall and per severity, as defined in
  REQUIREMENTS.md §6. With no data they are `null`, never `0` or `NaN`.
- `trend` has one entry per day of the window in `tz`, with empty days as `0`.
- `topServices` is the 5 services listed most often by incidents in the window.
- `400 VALIDATION_ERROR` for a bad range or an unknown time zone.

## Public status

### GET /public/status — Live

What the world sees at `/status`. No sign-in needed.

```json
{
  "data": {
    "overall": "partial_outage",
    "services": [
      { "name": "Payments API", "status": "partial_outage" },
      { "name": "Search API", "status": "degraded_performance" },
      { "name": "Auth Service", "status": "operational" }
    ],
    "activeIncidents": [
      {
        "number": 39,
        "title": "Checkout API returning 502s",
        "status": "identified",
        "impact": "partial_outage",
        "services": ["Payments API"],
        "startedAt": "2026-12-13T07:10:00.000Z",
        "updates": [
          {
            "status": "identified",
            "message": "A bad config in the latest payment gateway release. Rolling it back now.",
            "at": "2026-12-13T07:35:00.000Z"
          }
        ]
      }
    ],
    "generatedAt": "2026-12-13T08:00:00.000Z"
  }
}
```

- One row per service that isn't archived. Its status is the worst severity among the open
  incidents that list it: SEV1 → `major_outage`, SEV2 → `partial_outage`,
  SEV3 → `degraded_performance`. SEV4 incidents are internal and never change the page.
- `overall` is the worst service status, or `operational` when all is well.
- `activeIncidents` are the open SEV1–SEV3 incidents, worst first and then newest first. `updates`
  holds only `public` timeline entries, newest first. `services` leaves out archived services, and
  an incident whose services are all archived isn't listed.
- Nothing internal leaves the server here: no database ids, emails, people's names, notes or
  internal entries.

## Health

### GET /health — Live

`200 { "status": "ok", "db": "up" }` when the API can reach MongoDB, otherwise
`503 DB_UNAVAILABLE`. Never cached, and left out of the request log. It is the hosting
platform's health check.

## Error codes

| Code                     | HTTP | When                                                                                   |
| ------------------------ | ---- | -------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`       | 400  | A body or query field failed validation; `details` lists each field                    |
| `INVALID_JSON`           | 400  | The body is not valid JSON                                                             |
| `INVALID_ID`             | 400  | An id in the path is not a valid ObjectId                                              |
| `INVALID_SERVICE`        | 400  | A new incident lists an unknown or archived service                                    |
| `BAD_REQUEST`            | 400  | Any other malformed request                                                            |
| `UNAUTHENTICATED`        | 401  | No session, or an invalid or expired one                                               |
| `INVALID_CREDENTIALS`    | 401  | Wrong email or password (the same message for both)                                    |
| `FORBIDDEN`              | 403  | Signed in, but the role lacks permission                                               |
| `NOT_FOUND`              | 404  | The resource doesn't exist                                                             |
| `ROUTE_NOT_FOUND`        | 404  | No API route matches the method and path                                               |
| `EMAIL_TAKEN`            | 409  | Registering with an email that already has an account                                  |
| `DUPLICATE`              | 409  | A unique value is taken (a service name)                                               |
| `SERVICE_IN_USE`         | 409  | Deleting a service that incidents list                                                 |
| `INVALID_TRANSITION`     | 409  | A status move the lifecycle doesn't allow                                              |
| `INVALID_STATE`          | 409  | An action the incident's current status doesn't allow                                  |
| `VERSION_CONFLICT`       | 409  | `expectedVersion` is stale: someone changed the incident first                         |
| `PAYLOAD_TOO_LARGE`      | 413  | The body is over 100 kb                                                                |
| `UNSUPPORTED_MEDIA_TYPE` | 415  | The body uses a character set or compression the server can't read                     |
| `RATE_LIMITED`           | 429  | Too many sign-in or register attempts from one address                                 |
| `INTERNAL_ERROR`         | 500  | A bug on our side. The message is generic; the log has the stack under the `requestId` |
| `DB_UNAVAILABLE`         | 503  | The health check can't reach MongoDB                                                   |
