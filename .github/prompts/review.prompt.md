---
description: "Independent read-only review of a feature or the current branch against its spec, AGENTS.md and the quality bar, with every gate run. Edits nothing."
agent: reviewer
---

# /review: review without editing

Act as the **Reviewer** (`.github/agents/reviewer.agent.md`). Load `spec-driven-development`,
`traceboard-domain`, `testing-and-validation` and the `ui-*` skills.

Input: `${input:request:Optional feature or branch to review}`

1. Scope: a feature → `docs/specs/<feature>/` against its code; nothing → `git diff main...HEAD` or the working tree.
2. Read `AGENTS.md`, then spec, plan and tasks.
3. Check every rule has a test named after it, every text matches the spec, every screen has loading/empty/error states, keyboard access and labels, no secrets or real customer data.
4. Run `pnpm verify` and quote the totals.
5. Report a findings table: severity (Blocking / Should fix / Nice to have), file:line, rule, what, suggested fix; then a verdict.

Edit nothing. Do not commit or push.
