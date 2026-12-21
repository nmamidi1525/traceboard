# TraceBoard portfolio

Status: Draft

## User stories

- As an engineering manager, I want a portfolio view of every project with its readiness
  verdict and Trace score, so that I can see at a glance which are healthy and which are blocked.
- As a reviewer, I want to open one project's trace as a timeline of steps, so that I can audit
  how it was built (spec → checkpoints → tests → review → deploy).
- As a client auditor, I want every approval recorded with who and when, so that I have evidence
  every AI step was approved by a person.
- As a manager, I want to see which projects are ready or already deployed with their deploy link,
  so that I can track what is shipping and what can ship next.
- As any user, I want the five summary numbers (projects, ready, needs attention, blocked, average
  Trace score) and a recent-activity list on Overview, so that I can orient before diving in.

## Rules

- R1 The app shows four top-level sections of the portfolio — Overview, Projects, Approvals,
  Releases — as tabs across the top of the main content area on the index route. No new sidebar
  entry appears for the sections; they are tabs within the one "TraceBoard" index page.
- R2 Every section is derived from the same project list, read live through `useApiQuery` from a
  single `projects` endpoint whose demo JSON lives in `public/api/` (requirement row 9).
- R3 A readiness verdict is computed for each project exactly as defined by the TraceBoard domain:
  Blocked if any unfixed Blocking finding or any red gate; Needs attention if any unfixed
  Should-fix finding or a step Needs rework; otherwise Ready to release when the stage is Finish or
  Deployed.
- R4 The Trace score (0–100) is computed exactly as defined by the domain:
  40 × (gates passed / gates total) + 30 × (steps Passed / steps total) + 20 if no unfixed Blocking
  finding else 0 + 10 if every step has an approvedBy else 0.
- R5 Verdict colours are used only for verdicts: green = Ready to release, amber = Needs attention,
  red = Blocked. No other meaning reuses a verdict colour.
- R6 The corporate style is: navy (#1E3A5F) header and sidebar, slate grey text, white cards, one
  accent blue (#2563EB). Colours are expressed as semantic tokens in src/styles/tokens.css (or the
  UI kit), never as raw hex in a page (ui:verify STYLING rule).
- R7 Overview renders five summary tiles — projects, ready, needs attention, blocked, average Trace
  score — and a recent-activity list (most recent steps across all projects, newest first).
- R8 Projects renders a grid of project cards. Each card shows the Trace score, the stage, the
  verdict badge and a "Last updated" date (changed by C1). Clicking a card opens that project's
  trace page.
- R9 The trace page for a project shows the timeline of its steps in order, each with command,
  agent, approving person, commit, date and result. It is reached from the Projects card and is a
  distinct route.
- R10 Approvals renders every step that is waiting for a person's approval or has been given one,
  with who and when.
- R11 Releases renders the projects that are Ready to release or Deployed, each with its deploy link.
- R12 Cards are rounded with soft shadows and clear spacing; the layout works in light and dark mode
  and on mobile.
- R13 Styling and layout decisions live in the UI kit and the token file only (SPA-K). No raw
  palette colour, no hardcoded hex, no inline style, and no bare layout HTML outside
  src/components/ui (enforced by `pnpm ui:verify`).
- R14 Each project card shows a "Last updated" date — the project's most recent step date,
  derived on the client from the same project list (added by C1).

## Messages

| Id | Text (word for word) | Used by |
|---|---|---|
| portfolio.overview.tab | Overview | Tabs |
| portfolio.projects.tab | Projects | Tabs |
| portfolio.approvals.tab | Approvals | Tabs |
| portfolio.releases.tab | Releases | Tabs |
| portfolio.tiles.projects | Projects | Overview tile label |
| portfolio.tiles.ready | Ready to release | Overview tile label |
| portfolio.tiles.needsAttention | Needs attention | Overview tile label |
| portfolio.tiles.blocked | Blocked | Overview tile label |
| portfolio.tiles.avgScore | Average Trace score | Overview tile label |
| portfolio.recent.title | Recent activity | Overview list heading |
| portfolio.projects.empty | No projects yet | Projects empty state |
| portfolio.projects.lastUpdated | Last updated | Projects card label (added by C1) |
| portfolio.trace.title | {name} — trace | Trace page heading |
| portfolio.approvals.empty | No approvals to show | Approvals empty state |
| portfolio.releases.empty | Nothing ready to release | Releases empty state |

## Screens

### Portfolio tabs – route `/` (index)
A `NavTabs`-style tab bar across the top of the main area with four tabs: Overview, Projects,
Approvals, Releases. The active tab fills the content area. No new sidebar entry (R1).

### Overview – tab
Five summary tiles (Projects, Ready to release, Needs attention, Blocked, Average Trace score)
followed by a Recent activity list (latest steps, newest first).

### Projects – tab
A grid of project cards. Each card: project name, owner, stack, stage, verdict badge (coloured
by R5), the Trace score (0–100), and a "Last updated" date (the project's most recent step date,
added by C1). Clicking a card navigates to the project's trace route.

### Trace – route `/projects/:id`
Timeline of the selected project's steps in order (spec → build → change → review → finish →
deploy), each with command, agent, approving person, commit, date, result. A back link returns to
the Projects tab.

### Approvals – tab
A table/list of every step waiting for or already given a person's approval, with the person's
name and the when (date). Reuses the verdict/status badge colours for the step result.

### Releases – tab
A list of projects that are Ready to release or Deployed, each with its deploy link (from the
project's `deployUrl`).

## Demo data

Fictional only, fixed ids, absolute dates in December 2026 (domain rule). One endpoints file:

`projects` → `public/api/projects.json` returns an array of projects in the TraceBoard entity
shape (id, name, owner, stack, repoUrl, deployUrl, stage, steps[], gates[], findings[], changes[]).
`score`, `verdict` and `lastUpdated` (the project's most recent step date) are derived per project
on the client (see open question Q1; lastUpdated added by C1). 6–8 projects spanning all four
verdict/stage combinations, e.g.:

| id | name | owner | stack | stage | verdict | canvas steps |
| --- | --- | --- | --- | --- | --- | --- |
| payments-gateway | Payments Gateway | A. Rao | Java / Kafka | Deployed | Ready to release | spec, build(C1,C2), review, finish, deploy |
| leave-request | Leave Request App | M. Benitez | React | Deployed | Ready to release | spec, build, review, finish, deploy |
| claims-portal | Claims Portal | S. Osei | Node | Needs attention | Needs attention | spec, build, review (needs rework) |
| reporting-dash | Reporting Dashboard | J. Wallace | Python | Review | Needs attention | spec, build, change, review |
| auth-migration | Auth Migration | L. Tran | Go | Blocked | Blocked | spec, build, change (blocking finding) |
| mobile-check-in | Mobile Check-in | P. Novak | React Native | Finish | Ready to release | spec, build, review, finish |
| data-pipeline | Data Pipeline | A. Rao | Python / Airflow | Build | Blocked | spec, build (red gate) |

### Trace score / verdict canvas values
- payments-gateway: gates 4/4 passed, steps 6/6 Passed, no findings, all approvedBy → score 100, Ready to release.
- claims-portal: gates 3/4 passed, 3/4 steps Passed, one fixed Should-fix, all approvedBy → Needs attention; a Needs rework step.
- auth-migration: has an unfixed Blocking finding → Blocked regardless of score.
- data-pipeline: a red gate (Unit tests failed) → Blocked.

## Non-functional requirements

- **Accessibility**: tabs are a labelled nav with `aria-current`; tiles and cards use semantic
  headings; the trace timeline uses a semantic ordered list; verdict badges carry a text label
  (not colour alone) for screen readers; keyboard navigable; mobile single-column.
- **Privacy**: all data is fictional demo JSON; no personal data beyond fictional names.
- **Performance**: demo JSON is small; each section issues at most one query for the shared
  project list (TanStack Query dedupes by key, so tabs reuse one request).
- **Resilience**: an unavailable endpoint shows the shared error EmptyState, never a blank page;
  a project with missing optional fields degrades gracefully (em dash / empty state).
- **Localisation**: all user-facing strings are i18n keys in both `en` and `es` catalogs
  (SPA-E). No hardcoded UI strings in pages.
- **Operations**: both render modes (standalone and embedded) show the same portfolio from the
  same manifest route; no server, single static image.

## Out of scope

Live GitHub API reads, editing data via the app, real customer data, filtering/search UI from
requirement row 7 (documented as a follow-up change, not built here), notifications, charts or
graphs beyond the tiles, sharpening the token palette to an exact brand system.

## Open questions

- Q1 Where is `score`/`verdict` computed? Default: derived on the client from the raw project
  fields in a pure domain module (matches "no server" and keeps the demo honest).
- Q2 Does "tabs across the top of the main area" reuse the existing `NavTabs` component verbatim?
  Default: yes — render `<NavTabs>` on the index page with `Overview`/`Projects`/`Approvals`/
  `Releases` items and derive the active tab from the current hash/path state.
- Q3 Should Approvals and Releases be separate *routes* or tab panels? Default: tab panels on the
  index route with the active tab in state; the trace page stays its own route (`/projects/:id`).
- Q4 Do the five summary tiles reuse the existing `AppCard`/metric pattern (static tiles with
  bound metrics) or need a bespoke `SummaryTile` component? Default: add a small
  `SummaryTile` to the UI kit only if AppCard cannot express count + label cleanly; prefer AppCard + cardGrid.
- Q5 The accent blue #2563EB and navy #1E3A5F are not in the current token set. Default: add
  semantic tokens (e.g. `--brand-blue`, `--navy`) to src/styles/tokens.css (light and dark) and
  leave the existing neutral/semantic tokens untouched.
- Q6 A verdict badge colour (green/amber/red) does not map onto the existing four badge tones
  (success/warning/neutral/destructive) cleanly. Default: extend `badgeVariants`'s tone set to
  include a verdict tone derived from ticked tokens, keeping existing tones unchanged.