# Triage

> Incident management and a public status page for small engineering teams. MERN + TypeScript.

[![CI](https://github.com/Gauravtiwari31/triage/actions/workflows/ci.yml/badge.svg)](https://github.com/Gauravtiwari31/triage/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live demo:** https://triage-dc69.onrender.com. The [status page](https://triage-dc69.onrender.com/status) needs no account; for the rest, register one (it becomes a responder). It runs on free hosting, so the first load can take about a minute.

![Filtering the incident list by severity](docs/screenshots/02-incident-list.png)

## Reviewer guide

| To check                      | Look at                                                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The problem and the workflows | [Section 1](#1-project-name-and-description), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)                                                                           |
| Architecture and decisions    | [Section 4](#4-application-architecture), [docs/DECISIONS.md](docs/DECISIONS.md)                                                                                     |
| Validation and error handling | [validate.ts](server/src/middleware/validate.ts), [errors.ts](server/src/lib/errors.ts), [error-handler.ts](server/src/middleware/error-handler.ts)                  |
| The incident rules            | [incident.lifecycle.ts](server/src/modules/incidents/incident.lifecycle.ts) and its unit tests                                                                       |
| Two people editing at once    | [incidents.service.ts](server/src/modules/incidents/incidents.service.ts), [EditIncidentDialog.tsx](client/src/features/incidents/components/EditIncidentDialog.tsx) |
| Tests, and bugs found         | [Testing](#testing), [docs/TESTING.md](docs/TESTING.md)                                                                                                              |
| Code0 usage                   | Sections [8](#8-ai-development-experience-how-code0-was-used) and [9](#9-code0-tasks-during-development)                                                             |
| What is missing               | [Known limitations](#known-limitations)                                                                                                                              |

## 1. Project name and description

**Triage** helps a small team handle production incidents: declare one, coordinate the fix, and keep customers informed.

Small teams usually do this in a chat thread. Nobody can see at a glance what is broken, the history is scattered across messages, and support keeps asking "is it fixed yet?". The tools that solve this are priced and built for large companies.

Triage keeps each incident in one place, with a timeline that writes itself. The public status page is worked out from the same data, so nobody has to remember to update it.

It has three kinds of users:

- **Responders** declare incidents and work on them.
- **Admins** also manage the list of services.
- **Customers** read the status page, without an account.

## 2. Features and functionality

**Incidents**

- Declare one with a title, a severity (SEV1 to SEV4), the affected services and an optional earlier start time.
- Acknowledge it, which records the response time and makes you the commander.
- Change its status with a message for customers, resolve it, and reopen it if the problem comes back. Only the moves that make sense are offered.
- Edit it, and add internal notes.
- Read everything that happened in the timeline, with who did it and when.
- Filter the list by status, severity and service, search by words or by number (`INC-42`), sort it and page through it. The filters are in the address, so a link shows a teammate the same list.

**Dashboard**

- Shows the open incidents, worst first, what customers see for each service right now, and the latest resolved incidents with how long they took.

**Safe teamwork**

- If two people change the same incident at once, the second one is told instead of silently overwriting the first. The text they typed is kept.

**Public status page**

- Shows the status of each service and the active incidents with their public updates. It refreshes every minute.
- Internal notes, names, emails and SEV4 incidents never appear.

**Services**

- Admins add, edit, archive and delete services. One that incidents use can't be deleted; the app offers to archive it.

**Accounts**

- Register, sign in and sign out, with two roles. The server checks the role on every request; the interface only hides what you can't use.

## 3. Technologies used

| Part     | Technology                                                          | Why                                                                                                       |
| -------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Database | MongoDB, Mongoose 9                                                 | An incident and its timeline are one document, so a change and its entry save together                    |
| API      | Node.js, Express 5, Zod 4                                           | Express 5 handles async errors itself; a Zod schema is both the check and the type                        |
| Frontend | React 19, React Router 8, TanStack Query 5, React Hook Form, Vite 8 | Server data lives in one cache, and filters live in the address                                           |
| Styling  | Tailwind CSS 4, IBM Plex                                            | Own components and one small set of colours; red, orange and amber only ever mean that something is wrong |
| Language | TypeScript 7, strict, on both sides                                 | Mistakes show up before the code runs                                                                     |
| Tests    | Vitest, Supertest, Testing Library, Playwright                      | API tests run on a real in-memory MongoDB, not on mocks                                                   |
| Quality  | oxlint, Prettier, GitHub Actions                                    | Every pull request runs all checks                                                                        |

## 4. Application architecture

Everything runs as one web service: Express serves the built React app and the API from the same address. That keeps sign-in simple, with one `httpOnly` cookie and no cross-origin setup.

```mermaid
flowchart LR
  B[Browser<br/>React app] -- "JSON + httpOnly cookie" --> E
  C[Customer<br/>no account] -- "/status" --> E
  subgraph Render
    E[Express 5<br/>API and built client]
  end
  E -- Mongoose --> M[(MongoDB Atlas)]
```

**Server layers.** Each feature has its own folder in `server/src/modules`, with one job per file:

```mermaid
flowchart LR
  R[routes] --> V[validate<br/>Zod] --> C[controller<br/>HTTP only] --> S[service<br/>rules and queries] --> D[model<br/>Mongoose]
  S --> L[lifecycle<br/>pure functions]
```

Anything that goes wrong is thrown as an `AppError`, and one error handler turns it into the same JSON shape with a request ID.

**An incident's life.** An open incident can move to any other status. A resolved one can only be reopened.

```mermaid
stateDiagram-v2
  [*] --> investigating: declare
  investigating --> identified
  identified --> monitoring
  monitoring --> resolved
  resolved --> investigating: reopen
```

(The common path. [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md#6-domain-rules-single-source-of-truth) has every allowed move.)

**Two people at once.** Every incident has a `version`. A change says which version it was based on, and the update only matches that version. If someone else saved first, nothing matches and the API answers `409 VERSION_CONFLICT`.

```mermaid
sequenceDiagram
  participant A as Asha
  participant API
  participant B as Ben
  A->>API: edit, expectedVersion 3
  API-->>A: 200, now version 4
  B->>API: edit, expectedVersion 3
  API-->>B: 409 VERSION_CONFLICT
  Note over B: sees the latest, keeps the typed text, saves again
```

**Data model**

| Collection  | Holds                                                   | Indexes                                                                                 |
| ----------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `users`     | Name, email, password hash, role                        | unique `email`                                                                          |
| `services`  | Name, tier, owner team, archived or not                 | unique `slug`                                                                           |
| `incidents` | Everything about an incident, its timeline included     | unique `number`; `status, severity, startedAt`; `services, status`; `startedAt, number` |
| `counters`  | The last incident number, so `INC-0042` is never reused | `_id`                                                                                   |

[docs/DECISIONS.md](docs/DECISIONS.md) lists each decision with the alternatives and what it costs.

## 5. Setup and installation

You need [Node.js](https://nodejs.org) 26 (22.22 or newer also works) and npm.

```bash
git clone https://github.com/Gauravtiwari31/triage.git
cd triage
npm install
```

That is all for the demo. To use your own MongoDB (local or Atlas) instead:

1. Copy `.env.example` to `.env`.
2. Set `MONGODB_URI`, and set `JWT_SECRET` to at least 32 random characters.
3. Fill a local database with demo data: `npm run seed`.

## 6. Running the application

**The quick way**, with an in-memory database full of demo data:

```bash
npm run dev:demo
```

Open http://localhost:5173 and sign in:

| Role      | Email                   | Password                |
| --------- | ----------------------- | ----------------------- |
| Responder | `responder@triage.demo` | `triage-responder-demo` |
| Admin     | `admin@triage.demo`     | `triage-admin-demo`     |

These work only on your machine. The first run downloads MongoDB (about 880 MB) and keeps it for later. Everything you change is gone when you stop it.

**Other commands**

| Command             | What it does                                                                |
| ------------------- | --------------------------------------------------------------------------- |
| `npm run dev`       | Runs it with the database in `.env`                                         |
| `npm run build`     | Builds the client and the server                                            |
| `npm start`         | Runs the build on port 4000 (set `NODE_ENV=production` to serve the client) |
| `npm test`          | Server and client tests                                                     |
| `npm run test:e2e`  | The browser test. Needs Chrome, and `npm run build` first                   |
| `npm run lint`      | Lint                                                                        |
| `npm run typecheck` | Type check                                                                  |

## 7. Screenshots and demo

| An incident and its timeline                                       | The public status page                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------- |
| ![An incident with its timeline](docs/screenshots/04-incident.png) | ![Public status page](docs/screenshots/05-status-page.png) |

Changing the status, with a message for customers:

![Change status dialog](docs/screenshots/08-change-status.png)

| Declaring, with the errors on their fields                                 | Services, as an admin                             |
| -------------------------------------------------------------------------- | ------------------------------------------------- |
| ![Declare form showing errors](docs/screenshots/03-declare-validation.png) | ![Service list](docs/screenshots/06-services.png) |

| Dashboard                                       | On a phone                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![Dashboard](docs/screenshots/01-dashboard.png) | <img src="docs/screenshots/07-phone.png" alt="Incident list on a phone" width="260"> |

## 8. AI development experience: how Code0 was used

[Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (2.3.5) works from two files in this repository: [AGENTS.md](AGENTS.md) has the project's rules, and [docs/API.md](docs/API.md) has the contract each endpoint must follow.

Each task followed the same steps:

1. Ask for a plan, not for code.
2. Read the plan against the contract, and correct it.
3. Approve it, and let Code0 build it step by step.
4. Run the tests and read the diff.

The sessions for tasks 1 and 3 ended early, so what was left of them, including some of the commits, was done without Code0.

Code0 was used for the three tasks below. For the rest of the project I also used another AI assistant, Claude Code.

## 9. Code0 tasks during development

### Task 1. API creation: the incident list

`GET /incidents` with filters, search, sorting and pages ([PR #7](https://github.com/Gauravtiwari31/triage/pull/7)).

- **How Code0 helped:** it planned the endpoint from the contract in docs/API.md and reused the existing search and validation helpers. It also noticed that the interface shows numbers as `INC-0042`, so a search for that has to find number 42.
- **Corrected before approving:** the plan said the existing indexes covered the default sort. They didn't, because the sort has two fields and no index had both.
- **Verified independently:** with 2,000 incidents, the database read all 2,000 to return 20. With the corrected index it reads 20. Test INC-23 checks this with `explain()`.
- **Final outcome:** the endpoint and 28 API tests. [The first plan](docs/code0/A2-1-plan.png).

### Task 2. Component development: changing an incident's status

A dialog on the incident page ([PR #10](https://github.com/Gauravtiwari31/triage/pull/10)).

- **How Code0 helped:** it traced the feature through the interface, the API and the model, and showed that only the client part was missing. Then it built the dialog on the pattern of the edit dialog.
- **Corrected before approving:** the first plan chose a status in advance, which could be a step backwards that customers would see. Now you have to choose one. The hint for SEV4 incidents was also wrong, because customers never see those.
- **Verified independently:** in the browser, moving, resolving and reopening an incident, reading the message as a customer, and a teammate changing the same incident at the same time.
- **Final outcome:** the dialog and 11 tests. [The plan](docs/code0/A4-1-plan.png), [the test run](docs/code0/A4-3-verify.png).

### Task 3. Debugging: a team-only message that became public

Two bugs found while trying out the new dialog ([PR #11](https://github.com/Gauravtiwari31/triage/pull/11)).

- **How Code0 helped:** it found the cause of both. Every status message was stored as public, even on a SEV4 incident that customers never see, so raising the severity later published it. And the dialog took any conflict to mean that the incident had moved, even when a teammate had only added a note. It wrote a failing test for each before the fix, and found the same mistake in the demo data.
- **Decided:** to fix it where the message is stored, not to hide it on the page. Older messages stay as they are, because nothing records what the severity was when they were written.
- **Verified independently:** the steps that showed each bug were repeated after the fix. The agent's usage limit ended the session before the documentation step, so that part was written without Code0.
- **Final outcome:** both fixed, with 7 new tests. They are BUG-09 and BUG-10 in the [bug log](docs/TESTING.md#bug-log). [The plan](docs/code0/A5-1-plan.png).

## Testing

| Level      | Tool                                 | Tests |
| ---------- | ------------------------------------ | ----- |
| API, rules | Vitest, Supertest, in-memory MongoDB | 254   |
| Interface  | Vitest, Testing Library              | 94    |
| End to end | Playwright, on the production build  | 1     |

Server coverage is 97.7% of statements and 93.9% of branches. [docs/TESTING.md](docs/TESTING.md) has the approach, the manual checks and the log of bugs found and fixed.

## API overview

The API lives under `/api/v1`. Answers are `{ "data": … }`, lists add `"meta"`, and errors are `{ "error": { "code", "message", "details", "requestId" } }`. [docs/API.md](docs/API.md) describes every endpoint, with examples and error codes.

## Known limitations

- **No metrics yet.** The times to acknowledge and to resolve are recorded, but the dashboard doesn't show averages or trends.
- Status messages written on a SEV4 incident before BUG-09 was fixed are still stored as public (see [docs/TESTING.md](docs/TESTING.md#bug-log)).
- One organisation per installation, and no alerts by email, SMS or chat.
- Signing out clears the cookie, but a stolen session can't be cancelled before it expires (24 hours).
- No email verification and no password reset.
- The sign-in rate limit is kept in memory, so it resets when the server restarts.
- Search finds text inside titles without ranking, and can't use an index. Very deep pages get slower.
- The timeline is part of the incident document, which MongoDB limits to 16 MB.
- The live demo sleeps when nobody uses it, and its database accepts connections from any address (with a password), because the free host has no fixed one.

## Future improvements

- Postmortems for resolved incidents, with action items.
- An endpoint for monitoring tools to declare incidents.
- Live updates instead of refreshing on a timer.

## Project structure

```text
client/   React app: api/ (requests), features/ (one folder per screen), components/ui/
server/   Express API: modules/ (one folder per feature), middleware/, lib/, scripts/ (demo data)
e2e/      Playwright test of the whole app
docs/     Requirements, API contract, decisions, testing
```

## License

MIT, see [LICENSE](LICENSE).
