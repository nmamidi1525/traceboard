# Requirements (mock, broad) — TraceBoard

## Problem
AI agents now write specs, code and tests. Managers, reviewers and clients ask one question:
**"How do we know what the AI built is right?"** Today the answer is buried across commits,
CI logs and pull requests. Nobody can see, in one place, how a feature was specified, built,
reviewed and deployed.

## Idea
Every app built with the IES commands (/spec, /build, /change, /review, /finish)
gets a **TraceBoard**: one page that proves how it was delivered.

## Users
- **Engineering manager** – wants a portfolio view: which projects are healthy, which are blocked.
- **Reviewer / tech lead** – wants the trail for one feature: spec → checkpoints → tests → review → deploy.
- **Client auditor** (banks, healthcare) – wants evidence that every AI step was approved by a person.

## Broad needs
1. **Portfolio page** – a card per project: name, owner, stack, current IES stage, test pass rate,
   open review findings, deploy status, and an overall **Trace score** (0–100).
2. **Trace page** for one project – a timeline of every IES step in order, each showing the
   command, the agent that ran it (Analyst, Implementer, Reviewer), the person who approved it,
   the commit, the date, and the result (passed / failed / needs rework).
3. **Quality gates** – per checkpoint: typecheck, lint, UI gate, unit tests; green/red with counts.
4. **Review findings** – a table by severity (blocking, should-fix, nice-to-have) and whether each was fixed.
5. **Change history** – every /change (C1, C2…) with what it changed and which checkpoints it reopened.
6. **Readiness verdict** – a clear badge: Ready to release / Needs attention / Blocked, with the reasons.
7. **Filters** – by stage, by verdict, by owner; search by project name.
8. **Share** – every trace has its own URL so it can be pasted into a chat or a client report.
9. Data comes from demo JSON files in `public/api/` for now (fictional projects only); later from GitHub.

## Non-functional
- Works for anyone with the link: no login in demo mode.
- Accessible (keyboard, screen reader labels), responsive (laptop and mobile), light and dark theme.
- Deployed automatically by CI/CD on every push to main.

## Out of scope (for now)
Live GitHub API reads, editing data, real customer data.

## Look and feel
- Corporate, calm style: navy (#1E3A5F) header and sidebar, slate grey text, white cards, one accent blue (#2563EB).
- Verdict colours only: green = Ready to release, amber = Needs attention, red = Blocked.
- Tabs across the top of the main area: Overview, Projects, Approvals, Releases.
- Overview: summary tiles (projects, ready, needs attention, blocked, average Trace score) and a recent-activity list.
- Projects: project cards with Trace score, stage and verdict badge; click a card to open its trace page (timeline of steps).
- Approvals: every step waiting for or given a person's approval, with who and when.
- Releases: projects that are Ready to release or Deployed, with their deploy link.
- Rounded cards, soft shadows, clear spacing; works in light and dark mode and on mobile.
