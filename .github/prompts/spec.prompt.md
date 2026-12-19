---
description: "Turn a plain-language requirement into an approval-ready spec, plan and checkpoint task list for one feature. Writes docs only, never code."
agent: analyst
---

# /spec: requirement to spec, plan and tasks

Act as the **Analyst** (`.github/agents/analyst.agent.md`). Load the `spec-driven-development`,
`repo-discovery` and `traceboard-domain` skills first and follow them exactly.

## The requirement

```text
${input:request:Paste the requirement in plain language, or say "use docs/requirements.md"}
```

If the requirement is empty, ask for it in one sentence and stop.

## What you do

1. **Name the feature** as a short kebab-case slug. If `docs/specs/<feature>/` exists, stop: `/change` changes an existing feature.
2. **Read before you write**: `AGENTS.md`, `docs/requirements.md`, `src/app.manifest.json`, `src/pages/`, `src/components/ui/`, `public/api/`.
3. **Save the requirement verbatim** in `docs/specs/<feature>/requirement.md` under "Original requirement", with today's date. Never edit it later.
4. **Write `spec.md`, `plan.md` and `tasks.md`** in the formats of `spec-driven-development/references/formats.md`. Rules numbered R1, R2…; every user-facing text word for word; every demo record with a fixed id and absolute date; a Non-functional section (accessibility, privacy, performance, resilience, localisation, operations) where each line is testable or "Not applicable, because …".
5. **Plan checkpoints** as vertical slices the user can see. The first shows real UI; the last is "Finish".
6. **Resolve gaps** with the smallest reasonable default; list each under Open questions as "Default: …".
7. **Register** the feature in `docs/specs/index.md`: Status **Draft**, Checkpoints `0/<n>`, Feature page `Not yet`.

## You must not
Write code, tests, fixtures or config. Set Status to Approved.

## Finish
Reply with: the feature name and the four files; a checkpoint table (number, title, what the user sees);
open questions with defaults; and "Approve the spec (Status → Approved in docs/specs/index.md and spec.md),
commit, then run /build." Then stop.
