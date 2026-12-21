# Requirement — TraceBoard portfolio layout

Changes appended as C1, C2…; each after the previous is approved and committed.

## R0 (from docs/requirements.md §6, §7, §9 and "Look and feel")

Build the TraceBoard portfolio: the single page that proves how each AI-built app
was specified, built, reviewed and deployed. It must show a portfolio of projects
with their readiness verdicts and let the user drill into one project's trace.

Three previous rows pin the domain and are treated as standing constraints
(unchanged by this feature, but the feature depends on them):

- 6. Readiness verdict — a clear badge: Ready to release / Needs attention / Blocked, with the reasons.
- 7. Filters — by stage, by verdict, by owner; search by project name.
- 9. Data comes from demo JSON files in `public/api/` for now (fictional projects only); later from GitHub.

### Look and feel (the spec this feature implements)

- **Corporate, calm style**: navy (#1E3A5F) header and sidebar, slate grey text, white cards,
  one accent blue (#2563EB).
- **Verdict colours only**: green = Ready to release, amber = Needs attention, red = Blocked.
- **Tabs across the top of the main area**: Overview, Projects, Approvals, Releases.
- **Overview**: summary tiles (projects, ready, needs attention, blocked, average Trace score)
  and a recent-activity list.
- **Projects**: project cards with Trace score, stage and verdict badge; click a card to open
  its trace page (timeline of steps).
- **Approvals**: every step waiting for or given a person's approval, with who and when.
- **Releases**: projects that are Ready to release or Deployed, with their deploy link.
- Rounded cards, soft shadows, clear spacing; works in light and dark mode and on mobile.

## Changes

### C1 (2026-12-21) — Last updated on project cards

Add a "Last updated" date to each project card on the Projects tab, so a manager
can see at a glance how recently a project was worked on. The date is the
project's most recent step date, derived on the client from the same project
list (rule R2); no new entity field is needed.