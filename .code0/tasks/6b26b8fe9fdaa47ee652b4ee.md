# Trace the "incident status transition" feature across UI, API and model, then plan a "Change status" dialog for the incident page next to Edit: offer only statuses allowed from the current one (resolved → reopen only), require a 3–2000 char message with a note that customers see it on the status page, send expectedVersion, handle 409 VERSION_CONFLICT by reloading the incident, showing its latest status and keeping the typed message. Reuse Dialog, the form fields and the EditIncidentDialog.tsx pattern. Include component tests. No new dependencies.

Plan: `6b26b8fe9fdaa47ee652b4ee`
Repositories: gauravtiwari31/triage

## Tasks

- [x] Add the transition call and its hook to the client
- [x] Add ChangeStatusDialog
- [ ] Put a Change status button on the incident page
- [ ] Cover the dialog in IncidentPage.test.tsx

---

Written by code0 when the plan was approved. The plan itself lives outside this
repository — see `~/.code0/plans/` — because a plan can span repositories and is
not a source file. This note is the thread back to it.
