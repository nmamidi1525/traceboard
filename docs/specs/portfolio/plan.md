# Plan — TraceBoard portfolio

## Repo context

- Stack: React 19, Rsbuild, React Router 7, TanStack Query 5, Vitest 4, Tailwind semantic tokens.
  Gate: `pnpm verify` = typecheck + lint + `ui:verify` + test.
- Pages are declared in `src/app.manifest.json`; routes and the sidebar are derived by
  `src/navigation.ts`. Bespoke pages eject via `src/manifest/bespokePages.ts` (`"component"`).
  The manifest `home` page currently has an empty stack layout — this feature fills it.
- Shared UI in `src/components/ui/` (`index.ts`): `PageHeader`, `Surface`, `CardGrid`, `AppCard`,
  `DataTable` (+ `badgeVariants`, `BADGE_TONE`), `EmptyState`, `NavTabs`, `Button`, `Icon`, `Field`,
  `AppForm`. Rule SPA-K: pages and manifest blocks import only from this barrel.
- Styling lives in the UI kit and `src/styles/tokens.css`; `pnpm ui:verify` fails on raw palette
  colours / hardcoded hex / inline styles outside `src/components/ui/` and `src/styles/`. Theme
  follows `[data-theme]` tokens (light/dark).
- Data: `src/api/useApiQuery.ts` + `src/api/api-catalog.json`; demo JSON in `public/api/` fetched
  through `httpClient.ts` via the `useApiQuery` hook, keyed arrays (`['projects']`).
- Two render modes render the same manifest pages: standalone (`bootstrap.tsx`, demo mode when no
  Auth0 domain) and embedded (`Console.tsx`). Never break either; new routes go in both route
  tables via the manifest.

## Approach

Keep the index page manifested (`home` page with a stack layout), and make the four portfolio
tabs a **bespoke eject** (`home` page gets `"component": "PortfolioPage"`). The trace detail page
is added as a normal manifest page (route `/projects/:id`) also ejected. The heavy per-project
rendering (tiles, cards, approvals, releases, trace timeline) is composable, so it is built as
small UI-kit-adjacent layout components under `src/pages/portfolio/` that consume the shared
`src/components/ui` barrel. The domain derivation (score, verdict) lives in a pure module so both
the client derivation and the tests share one source of truth.

Real clickable card → trace navigation is satisfied with plain `data-testid`s and semantic markup;
no new UI-kit dependency is needed beyond what exists.

## Files

| Area | File | Change |
|---|---|---|
| Domain | `src/portfolio/domain.ts` | New. Pure `deriveScore(project)`, `deriveVerdict(project)`, `isReady/deployed`, helpers. Unit-tested. |
| Demo data | `public/api/projects.json` | New. 6–8 fictional projects (fields per entity). |
| Endpoint | `src/api/api-catalog.json` | Add `projects` endpoint id → `/api/projects.json`. |
| Page (eject) | `src/pages/portfolio/PortfolioPage.tsx` | New. Manages the active tab state; renders the tab bar and the four section components. |
| Page (eject) | `src/pages/portfolio/TracePage.tsx` | New. Reads `:id`, fetches the project, renders the timeline. |
| Sections | `src/pages/portfolio/OverviewSection.tsx`, `ProjectsSection.tsx`, `ApprovalsSection.tsx`, `ReleasesSection.tsx` | New. Each derives from the shared project query. |
| Wiring | `src/manifest/bespokePages.ts` | Register `PortfolioPage`, `TracePage`. |
| Manifest | `src/app.manifest.json` | Home page → `component: "PortfolioPage"`; add `trace` page (route `/projects/:id`). |
| Tests | `src/portfolio/domain.test.ts`, `src/pages/portfolio/*.test.tsx`, `src/routes/index.test.tsx` | New tests / extend. |

## Domain functions

- `deriveVerdict(project): 'Ready to release' | 'Needs attention' | 'Blocked'` — per R3.
- `deriveScore(project): number` — the 0–100 score per R4; exported for the tiles and the cards.
- `averageScore(projects): number` — mean of non-empty scores for the Overview tile.
- `pendingApprovals(projects)` and `givenApprovals(project)` — for the Approvals section.
- `releasable(projects)` — projects whose verdict is Ready to release or whose stage is Deployed.
- `lastUpdated(project)` — the project's most recent step date, for the "Last updated" on each
  project card (added by C1).

## Components (all read from `src/components/ui` barrel only)

- `PortfolioPage` — `NavTabs` (Overview, Projects, Approvals, Releases) + active section state.
- `OverviewSection` — `cardGrid` of 5 `AppCard` metric tiles + a recent-activity `DataTable`/list.
- `ProjectsSection` — `cardGrid` of project `AppCard`s with the verdict badge and a "Last updated"
  date; whole card clickable (navigate to the trace route).
- `TracePage` — back link + a timeline list (steps in order with command, agent, approver, commit,
  date, result).
- `ApprovalsSection` — `DataTable` of steps with approval person + when.
- `ReleasesSection` — `DataTable`/list of ready/deployed projects with a deploy link.
- UI-kit additions (only if AppCard/DataTable genuinely cannot express the need): a
  `VerdictBadge` component + a verdict tone in `badgeVariants`, and optionally a `SummaryTile`;
  both behind the `src/components/ui` barrel. Default per Q5/Q6 is to add tokens (`--brand-blue`,
  `--navy`, verdict tones) to `tokens.css` and reuse AppCard concepts.

## Routes

- `/` (index) — `PortfolioPage` with the four tabs (no new sidebar entry; tabs are in-page).
- `/projects/:id` — `TracePage` (a manifest page so it appears in both route tables; `showInNav:
  false` so it has no sidebar entry).

## Test strategy

- Unit: `src/portfolio/domain.test.ts` — score and verdict for curated project fixtures covering
  all branches (Blocking finding, red gate, Needs-rework step, Should-fix unfixed, all-clear),
  average, releasable, approvals.
- Unit: `src/pages/portfolio/*.test.tsx` — render each section from a mocked `useApiQuery`/
  `fetch`; assert strings via i18n keys, verdict colour on the badge, click card navigates to the
  trace route, Approvals shows who/when, Releases shows the deploy link, empty states.
- Component/route: `src/routes/index.test.tsx` — extend so `/` renders the portfolio and
  `/projects/:id` renders the trace page for both route tables (tests already iterate manifest
  pages).
- Accessibility: tabs have `aria-current`, trace is a semantic ordered list, badges carry text.
- Keep `pnpm verify` green (typecheck, lint, `ui:verify`, test). New strings go in both `en` and
  `es` catalogs.