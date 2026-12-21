# Tasks — TraceBoard portfolio

## C1 Portfolio shell with tabs + demo data
Status: Done (2026-12-20)
Rules: R1, R2, R6, R12, R13

Tasks:
- [x] Test: domain unit tests (score + verdict) using curated fixtures covering every branch — Blocking finding, red gate, Needs-rework step, unfixed Should-fix, all-clear; average; releasable; pending approvals.
- [x] Test: demo `projects` endpoint resolves via the catalog (REFERENCE/`ui:verify`).
- [x] Code: `src/portfolio/domain.ts` — pure `deriveScore`, `deriveVerdict`, `averageScore`, `releasable`, `pendingApprovals` (R3, R4).
- [x] Code: `public/api/projects.json` — 6–8 fictional projects (id, name, owner, stack, repoUrl, deployUrl, stage, steps[], gates[], findings[], changes[]).
- [x] Code: register `projects` endpoint in `src/api/api-catalog.json`.
- [x] Code: `src/pages/portfolio/PortfolioPage.tsx` — index page with `NavTabs` (Overview, Projects, Approvals, Releases) and active-tab state; renders one tab content area (R1).
- [x] Code: register `PortfolioPage` in `src/manifest/bespokePages.ts` and switch the `home` page to `component: "PortfolioPage"` in `src/app.manifest.json`.
- [x] Code: add navy `--navy`, accent `--brand-blue` and verdict tone tokens to `src/styles/tokens.css` (light + dark) (R6, Q5/Q6).
- [x] Test: `src/routes/index.test.tsx` — `/` renders the portfolio page; tab bar has four labelled tabs with `aria-current`; no new sidebar entry appears.
Files: src/portfolio/domain.ts, src/portfolio/domain.test.ts, public/api/projects.json, src/api/api-catalog.json, src/pages/portfolio/PortfolioPage.tsx, src/manifest/bespokePages.ts, src/app.manifest.json, src/styles/tokens.css, src/routes/index.test.tsx
Done when: pnpm verify green; `/` shows the four tabs and at least one demo tab renders; verdict/score unit tests pass.
Demo (30 s): open http://localhost:3100/ → the four tabs (Overview, Projects, Approvals, Releases) are visible across the top; click each tab and the content area switches; no sidebar growth.

## C2 Overview summary tiles + recent activity
Status: Done (2026-12-20)
Rules: R5, R7, R8, R12, R13

Tasks:
- [x] Test: OverviewSection renders five tiles (Projects, Ready to release, Needs attention, Blocked, Average Trace score) with the correct derived numbers from a fixed query result; verdict tiles only use verdict colours.
- [x] Test: recent-activity list shows the latest steps across projects, newest first, with person/date; empty state when no steps.
- [x] Code: `src/pages/portfolio/OverviewSection.tsx` — `cardGrid` of five `AppCard` metric tiles + a recent-activity list (R7).
- [x] Test: `src/routes/index.test.tsx` — Overview is the default active tab and shows the tiles.
Files: src/pages/portfolio/OverviewSection.tsx, src/pages/portfolio/OverviewSection.test.tsx, src/routes/index.test.tsx
Done when: pnpm verify green; Overview tab shows five tiles and a recent-activity list with fixed demo numbers.
Demo (30 s): open http://localhost:3100/ → Overview is active; five tiles show projects/ready/needs attention/blocked/average score; the recent-activity list scrolls newest-first.

## C3 Projects grid with verdict badge → trace page
Status: Needs rework (C1)
Rules: R5, R8, R13, R14

Tasks:
- [x] Test: ProjectsSection renders a card per project with Trace score, stage and verdict badge; the verdict badge texts and colours match the verdict; clicking a card navigates to `/projects/:id`.
- [x] Test: TracePage reads the `:id`, fetches that project, and renders its steps in order with command, agent, approving person, commit, date, result; a back link returns to the projects tab; unknown id shows the empty state.
- [x] Code: `src/pages/portfolio/ProjectsSection.tsx` — `cardGrid` of project `AppCard`s with score, stage and `VerdictBadge`; whole card navigates (via an action `href` or onCard click) (R8).
- [x] Code: `src/pages/portfolio/TracePage.tsx` — timeline of steps, semantic ordered list, per R9.
- [x] Code: `src/components/ui/VerdictBadge.tsx` (+ barrel export) and/or a verdict tone in `badgeVariants` — green/amber/red only for verdicts (R5, Q6).
- [x] Code: register `TracePage` in `bespokePages.ts`; add the `trace` page (route `/projects/:id`, `showInNav: false`) to `src/app.manifest.json`.
- [x] Test: `src/routes/index.test.tsx` — `/projects/:id` renders the trace page in both route tables; it has no sidebar entry.

Rework for C1 (Last updated on project cards):
- [ ] Test: ProjectsSection renders a "Last updated" date on each card equal to the project's most recent step date (R14); missing/empty steps shows an em dash.
- [ ] Code: `src/portfolio/domain.ts` — `lastUpdated(project)` returns the most recent step date (or undefined for no steps).
- [ ] Code: `src/pages/portfolio/ProjectsSection.tsx` — render the derived "Last updated" date on each card (R14).
- [ ] i18n: add `portfolio.projects.lastUpdated` to both `en` and `es` catalogs.
Files: src/pages/portfolio/ProjectsSection.tsx, src/pages/portfolio/ProjectsSection.test.tsx, src/portfolio/domain.ts, src/portfolio/domain.test.ts, public/locales/{en,es}/traceboard.json
Done when: pnpm verify green; Projects tab lists every project with score/stage/verdict; clicking a card opens its trace timeline and Back returns.
Demo (30 s): open http://localhost:3100/ → Projects tab → a grid of cards each with score, stage and a coloured verdict badge → click "Payments Gateway" → its trace timeline shows spec → build → review → finish → deploy → click Back.

## C4 Approvals + Releases sections
Status: Done (2026-12-21)
Rules: R10, R11, R13

Tasks:
- [x] Test: ApprovalsSection renders every step waiting for or given an approval with the person and when; empty state when none.
- [x] Test: ReleasesSection renders only projects that are Ready to release or Deployed, each with its deploy link; empty state when none.
- [x] Code: `src/pages/portfolio/ApprovalsSection.tsx` — `DataTable` (or list) of approval steps with approver + date (R10).
- [x] Code: `src/pages/portfolio/ReleasesSection.tsx` — list of ready/deployed projects with a deploy link from `deployUrl` (R11).
- [x] Test: `src/routes/index.test.tsx` — Approvals and Releases tabs render their sections as active tabs.
Files: src/pages/portfolio/ApprovalsSection.tsx, src/pages/portfolio/ReleasesSection.tsx, src/pages/portfolio/ApprovalsSection.test.tsx, src/pages/portfolio/ReleasesSection.test.tsx, src/routes/index.test.tsx
Done when: pnpm verify green; Approvals and Releases tabs show the correct demo data with who/when and deploy links.
Demo (30 s): open http://localhost:3100/ → Approvals tab shows each approval step with approver and date → Releases tab lists "Payments Gateway" (ready, has a deploy link) and the deployed projects with working links.

## C5 Finish
Status: Done (2026-12-21)
Rules: R1–R13

Tasks:
- [x] pnpm verify and pnpm build green.
- [x] Independent review; fix blocking and should-fix findings.
- [x] Confirm demo mode (no Auth0 domain) still renders the portfolio without login.
- [x] Confirm both render modes: standalone sidebar shows one "TraceBoard" entry; embedded `NavTabs`/portfolio renders inside the shell.
- [x] Feature page docs/features/portfolio.md.