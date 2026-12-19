---
description: "Finish a feature whose checkpoints are built: full gates, an independent review, fixes, and the feature page."
agent: implementer
---

# /finish: verify, review, fix, document

Input: `${input:request:Optional feature name}`

Every checkpoint except "Finish" must be **Done**; if not, list them and stop.
Load `spec-driven-development` and `testing-and-validation`.

1. **Verify (Implementer)**: run `pnpm verify` and `pnpm build`; both green.
2. **Independent review (Reviewer)**: switch role, review read-only from the spec and code exactly as `/review` does; produce the findings table; fix nothing yet.
3. **Fix (Implementer)**: fix every Blocking and Should-fix finding with tests; re-run `pnpm verify`.
4. **Document (Analyst)**: write `docs/features/<feature>.md` from the code as it is (what it does, screens, rules, how to demo, the deployed URL), add it to `docs/features/index.md`, set Feature page and Checkpoints `<total>/<total>` in `docs/specs/index.md`.

Tick the "Finish" checkpoint, set it **Done**, reply with gate results, review verdict and fixes,
the feature page path, the suggested commit `feat(<feature>): finish, review fixes and feature page`,
and "Ready for approval." Do not commit or push.
