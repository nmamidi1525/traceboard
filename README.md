# TraceBoard

**One page that proves how an AI-built app was delivered.** For every project built with the IES
commands, the TraceBoard shows the spec it started from, every command and agent that ran,
who approved each step, the quality gates, the review findings and the deploy — with a
readiness verdict: *Ready to release*, *Needs attention* or *Blocked*.

Built on the **Platform React SPA** template (React 19, Rsbuild, TanStack Query, Tailwind).

## How it is built (IES)
```text
/spec    requirement → spec, plan, checkpoints        (Analyst, docs only)
/build   one checkpoint, tests first, pnpm verify     (Implementer)
/change  change request → spec first, then /build  (Analyst)
/review  independent read-only review                 (Reviewer)
/finish  verify, review, fixes, feature page          (all three)
```
A person approves and commits every step. AI never commits or pushes.
Requirements: [docs/requirements.md](docs/requirements.md) · Specs: [docs/specs/](docs/specs/index.md)

## Run locally
```bash
# PowerShell: $env:NODE_AUTH_TOKEN="<PAT with read:packages>"
npx pnpm@10.28.2 install
npx pnpm@10.28.2 dev        # http://localhost:3100 (demo mode, no login)
npx pnpm@10.28.2 verify     # quality gate
```

## Deploy
Every push to `main` runs **CI** (`ci.yml`) and **Deploy** (`deploy-pages.yml`), which publishes the
app to GitHub Pages. Repo secret needed: `NODE_AUTH_TOKEN`.
