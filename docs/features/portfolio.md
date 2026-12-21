# TraceBoard portfolio

A single page that proves how each AI-built app was specified, built, reviewed
and deployed — one codebase, two render modes (standalone and embedded in the
Global Shell), driven by demo JSON in `public/api/projects.json`.

## Overview

The index route (`/`) renders the portfolio with four tabs across the top of the
main area: **Overview, Projects, Approvals, Releases**. Each tab is derived from
the same project list, read live through `useApiQuery` from the single
`projects` endpoint (rule R2).

- **Overview** — five summary tiles (projects, ready to release, needs
  attention, blocked, average Trace score) and a recent-activity list of the
  latest steps across projects, newest first.
- **Projects** — a grid of project cards, each with the Trace score, stage and a
  coloured verdict badge. Clicking a card opens that project's trace page.
- **Trace** (`/projects/:id`) — a timeline of the project's steps in order, each
  with command, agent, approving person, commit, date and result. Reachable from
  a Projects card; a back link returns to the Projects tab.
- **Approvals** — every step waiting for or already given a person's approval,
  with who and when.
- **Releases** — projects that are Ready to release or Deployed, each with its
  deploy link.

## Domain

The readiness verdict and the 0–100 Trace score are pure functions in
`src/portfolio/domain.ts`:

- **Verdict** (R3): Blocked if any unfixed Blocking finding or red gate; Needs
  attention if any unfixed Should-fix finding or a step needs rework; otherwise
  Ready to release when the stage is Finish or Deployed.
- **Score** (R4): `40 × (gates passed / total) + 30 × (steps Passed / total) +
  20 if no unfixed Blocking finding else 0 + 10 if every step has an approver`.

A shared `VerdictBadge` (UI kit) maps verdict → colour: green = Ready to
release, amber = Needs attention, red = Blocked (R5). Verdict colours are used
only for verdicts.

## Styling

The corporate, calm style (R6) is expressed as semantic tokens in
`src/styles/tokens.css` and the UI kit — navy `--navy` (#1E3A5F), slate grey
text, white cards, one accent blue `--brand-blue` (#2563EB). The accent blue is
used for the portfolio's interactive elements (e.g. deploy links); the navy is
available for the SDK-owned header/sidebar chrome. Rounded cards, soft shadows
and clear spacing come from `Surface`/`AppCard`, and the layout works in light
and dark mode and on mobile (R12).

## Files

| Area | File |
| --- | --- |
| Domain | `src/portfolio/domain.ts` |
| Sections | `src/pages/portfolio/{OverviewSection,ProjectsSection,ApprovalsSection,ReleasesSection}.tsx` |
| Trace page | `src/pages/portfolio/TracePage.tsx` |
| Portfolio page | `src/pages/portfolio/PortfolioPage.tsx` |
| UI kit | `src/components/ui/{SummaryTile,VerdictBadge}.tsx`; `AppCard`/`Surface` onClick |
| Demo data | `public/api/projects.json` |
| Endpoint | `api-catalog.json` → `projects` |
| Spec | `docs/specs/portfolio/` |

## Running

```bash
pnpm dev      # standalone dev server on http://localhost:3100
pnpm verify   # typecheck + lint + ui:verify + tests
pnpm build    # production build
```