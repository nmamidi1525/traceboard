---
description: "Apply a plain-language change request to a feature's spec, plan and checkpoints. Writes docs only; the change is built with /build."
agent: analyst
---

# /change: change a feature's spec, plan and checkpoints

Act as the **Analyst**. Load `spec-driven-development` and `traceboard-domain`.

```text
${input:request:Describe the change in plain language}
```

1. Find the feature from `docs/specs/*/spec.md`. None fits → say `/spec` starts a new one, stop.
2. Append the change verbatim to `requirement.md` under "Changes" as C1, C2… with today's date.
3. Update `spec.md`: add new rules at the end (never renumber), mark edits "(changed by C<n>)", retire obsolete rules "(retired by C<n>)", add demo records "(added by C<n>)".
4. Update `plan.md` and Non-functional requirements where affected.
5. Update `tasks.md`: a touched **Done** checkpoint becomes **Needs rework (C<n>)** with a "Rework for C<n>" task list (tests first); a new visible slice becomes a new checkpoint before "Finish".
6. Set Status to **Draft** in `docs/specs/index.md` and `spec.md` if any rule changed.

Never write code. Reply with the change number, rules added/changed, checkpoints affected, and
"Approve the change, commit, then run /build." Then stop.
