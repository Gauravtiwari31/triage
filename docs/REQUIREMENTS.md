# Requirements

> Product spec for Triage: problem, personas, scope, workflows, user stories and domain rules.
> Domain rules in section 6 are the single source of truth for the code and the tests.

## 1. Problem statement

Small engineering teams (startups, agencies, student dev clubs) handle production incidents in chat threads. That causes four problems:

- Nobody can answer "what's broken right now?" at a glance.
- The timeline needed for the postmortem is scattered across messages.
- There's no way to tell whether the team is getting faster at fixing things.
- Stakeholders keep asking "is it fixed yet?".

Enterprise tools (PagerDuty, incident.io, Statuspage) solve this, but they're priced and designed for larger organisations. **Triage is the minimum viable incident workflow** (declare → coordinate → resolve → learn), plus a public status page that updates itself from the same data.

## 2. Personas

- **Responder** (on-call engineer): declares, updates and resolves incidents. Needs speed and clarity under pressure.
- **Admin / engineering lead:** owns the service catalog, watches MTTA/MTTR and repeat offenders, and makes sure postmortems happen.
- **Stakeholder** (support, customers, management; no account): needs the current status without pinging engineers.

## 3. Scope (MoSCoW)

**MUST** (the core; every MUST ships before any SHOULD)

| ID  | Feature                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Accounts: register, login, logout, session restore. Roles `admin` / `responder`; the admin account comes from the seed                                        |
| M2  | Service catalog: create, read, update, archive                                                                                                                |
| M3  | Incidents: declare; list with filters, search, sort and pagination; detail page                                                                               |
| M4  | Lifecycle: acknowledge, transitions (state machine, message required), notes, severity change, resolve, reopen. The timeline records everything automatically |
| M5  | Concurrency safety: a `version` compare-and-set on every state-changing write                                                                                 |
| M6  | Dashboard: open incidents by severity, MTTA, MTTR (overall and by severity), daily trend, top services                                                        |
| M7  | Public status page (no auth): derived per-service status and active public incidents                                                                          |
| M8  | Validation and error handling in every layer; consistent error envelope; UI loading/empty/error states                                                        |
| M9  | API integration tests and unit tests; CI                                                                                                                      |
| M10 | README (all 9 items), Code0 log, known limitations                                                                                                            |

**SHOULD**

| ID  | Feature                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------- |
| S1  | Postmortem (summary, root cause, impact, action items) and a "postmortems due" list on the dashboard |
| S2  | Playwright E2E journey in CI                                                                         |
| S3  | Live deployment with seeded demo data and demo accounts                                              |
| S4  | `npm run dev:demo`: runs on an in-memory MongoDB with seed data, so reviewers need zero setup        |
| S5  | Rate limiting on auth; request IDs in logs and error bodies                                          |
| S6  | 3–4 React component tests                                                                            |

**COULD** (only once every SHOULD is done)

| ID  | Feature                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Alert-ingest webhook (`POST /api/v1/alerts`, API key). Deduplicate with a partial unique index on `dedupKey` where `isOpen: true` |
| C2  | Live timeline refresh (15-second polling or SSE)                                                                                  |
| C3  | Admin screen for changing user roles                                                                                              |
| C4  | CSV export of incidents                                                                                                           |

**WON'T** (deliberately out of scope for v1):

- multi-tenancy / organisations
- paging via SMS, email or Slack
- on-call schedules and escalation policies
- file attachments
- SSO
- i18n

## 4. Core workflows

- **W1 – Incident loop (Responder):**
  1. Login → Dashboard → "Declare incident".
  2. Fill the form (title, severity, services, optional start time, description). The incident page opens as `INC-0007`, status _investigating_.
  3. Acknowledge.
  4. Move to _identified_ with a message, then _monitoring_, then _resolved_.
  5. For SEV1/SEV2, write the postmortem.
  6. The dashboard's MTTA and MTTR move.
- **W2 – Stakeholder:** opens `/status` without logging in and sees the overall banner, per-service status, and the active incident with its latest public update. After resolution the page reads "All systems operational".
- **W3 – Triage queue:** a responder filters Open + SEV1/SEV2 + "Payments API", searches "timeout", and shares the URL. A teammate opens the identical filtered view.
- **W4 – Catalog:** an admin adds "Search API" (tier: high), then tries to delete "Payments API". It's in use, so the app says to archive it instead. Once archived, it disappears from the new-incident picker and from the status page.

## 5. User stories & acceptance criteria

1. **US-1 Declare** (Responder)
   - Valid input (title 5–120 chars, a severity, 1–10 active services) creates `INC-####` in _investigating_, adds a "declared" timeline entry attributed to me, and redirects to its page.
   - Invalid input shows field-level errors without losing what I typed.
   - An unknown or archived service → `400 INVALID_SERVICE`.
2. **US-2 Coordinate** (Responder)
   - Acknowledge sets `acknowledgedAt` exactly once; a repeat is a no-op.
   - The transition dialog only offers valid next states, and each transition needs a message.
   - I can add internal notes.
   - If someone changed the incident after I loaded it, I get a conflict message showing the latest state, and my typed message is kept.
3. **US-3 Resolve & reopen**
   - Resolving sets `resolvedAt` (server time).
   - A resolved incident can only be reopened (→ _investigating_). Reopening clears `resolvedAt` and increments `reopenCount`.
4. **US-4 Postmortem** (S1)
   - Only for resolved incidents: summary, root cause, impact, and action items (text, owner, done).
   - SEV1/SEV2 incidents resolved without a postmortem show under "postmortems due".
5. **US-5 Find incidents**
   - Filter by status, severity and service; search by title or INC number; sort; paginate.
   - Filters live in the URL, so a view is shareable and refresh/back-button safe.
6. **US-6 Metrics** (Lead)
   - For a date range (default: the last 30 days), see open incidents by severity, MTTA and MTTR (overall and per severity), incidents per day, and the top 5 services.
   - An empty range shows "—", never `NaN` or a misleading `0`.
7. **US-7 Public status** (Stakeholder)
   - Without logging in, I see each active service's status and the active public incidents with their latest public update.
   - SEV4 incidents and internal notes never appear.
8. **US-8 Service catalog** (Admin)
   - Create, edit and archive services. Names are unique, ignoring case and spacing.
   - Deleting a service that incidents reference → `409 SERVICE_IN_USE`, with a hint to archive instead.
9. **US-9 Accounts**
   - Register, login and logout. The session survives a page refresh.
   - Responders can't do admin actions: the UI hides them and the API returns `403`.

## 6. Domain rules (single source of truth)

**Severity**

| Level | Meaning                          | Effect on public status |
| ----- | -------------------------------- | ----------------------- |
| SEV1  | Critical customer-facing outage  | `major_outage`          |
| SEV2  | Major degradation for many users | `partial_outage`        |
| SEV3  | Minor or partial degradation     | `degraded_performance`  |
| SEV4  | Internal / low impact            | none (never public)     |

**Lifecycle**

| from \ to     | investigating | identified | monitoring | resolved |
| ------------- | ------------- | ---------- | ---------- | -------- |
| investigating | —             | ✅         | ✅         | ✅       |
| identified    | ✅            | —          | ✅         | ✅       |
| monitoring    | ✅            | ✅         | —          | ✅       |
| resolved      | ✅ _(reopen)_ | ❌         | ❌         | —        |

```mermaid
stateDiagram-v2
  [*] --> investigating: declare
  investigating --> identified
  investigating --> monitoring
  identified --> investigating
  identified --> monitoring
  monitoring --> investigating
  monitoring --> identified
  investigating --> resolved
  identified --> resolved
  monitoring --> resolved
  resolved --> investigating: reopen
```

**Transitions and actions**

- No self-transitions. _Resolved_ is terminal except for **reopen → investigating**.
- Every transition needs a `message` of 3–2000 chars. **Transition messages are public** (they show on the status page), except on a SEV4, where they are internal and stay internal if the severity is raised later. **Notes are internal.**
- **Resolve** sets `resolvedAt = now`, using the server clock; the client can't set it. If the incident was never acknowledged, it sets `acknowledgedAt = now` too.
- **Reopen** clears `resolvedAt`, increments `reopenCount`, and adds a `reopened` timeline entry.
- **Acknowledge** works only while the incident is open. The first one sets `acknowledgedAt`, and sets `commander` if it's empty. A repeat returns `200` and changes nothing (idempotent).
- **Severity change** works only while open, and adds a timeline entry with from/to.
- **Postmortem** works only on resolved incidents.

**Concurrency**

- Every write increments `version`.
- State-changing writes (edit, transition, postmortem) must send `expectedVersion`. A mismatch → `409 VERSION_CONFLICT`, with the expected and current version in `details`.
- Notes are append-only and acknowledge is idempotent, so they don't need a version.

**Incident fields**

- `startedAt` defaults to now. It can be back-dated up to 30 days, but can't be in the future (1 minute of clock skew is allowed).
- An incident lists 1–10 unique services. At creation, each must exist and not be archived.

**Status page derivation**

- For each non-archived service: take the worst severity among _open_ incidents that list it, excluding SEV4, and map it with the table above. No open incidents → `operational`.
- The overall banner shows the worst service status.
- An open incident is listed unless it's SEV4 or every service it lists is archived.

**Metrics.** The cohort is incidents whose `startedAt` falls in `[from, to)`, using timezone `tz` (default: the last 30 days).

- **MTTA** = mean(`acknowledgedAt − startedAt`) over cohort incidents that were acknowledged.
- **MTTR** (mean time to _resolve_) = mean(`resolvedAt − startedAt`) over cohort incidents that are currently resolved.
- Both are reported overall and per severity. With no data they're `null` (the UI shows "—"), never `0` or `NaN`.
- **Trend** = incidents per day in `tz`, with zero-count days filled in server-side.
- **Top services** = count per service in the cohort, top 5.

**Service catalog**

- Names are 2–60 chars, unique by slug (ignoring case and spacing).
- Tier is `critical`, `high` or `standard`.
- `DELETE` is blocked while any incident references the service (409). Archive it instead.
