---
name: spec-driven-development
description: The IES method for this repo – requirement → spec, plan, tasks → one checkpoint at a time → review → finish, with a person approving and committing every step. Load for every /hw command.
---

# Spec-driven development (IES)

## Command sequence
`/spec` → person approves + commits → `/build` once per checkpoint (commit after each) →
`/change` for any change (then `/build` again) → `/review` any time → `/finish` → commit.

## Folder per feature: `docs/specs/<feature>/`
| File | Holds |
|---|---|
| `requirement.md` | the requirement verbatim; changes appended as C1, C2… |
| `spec.md` | status, user stories, rules R1…, messages, screens, demo data, non-functional, out of scope, open questions |
| `plan.md` | files, domain functions, components, routes, test strategy |
| `tasks.md` | checkpoints C1…Cn + Finish, each with rules, tests-first tasks, files, done-when, 30-second demo script |

Formats: `references/formats.md`.

## Rules that make runs repeatable
- Feature name: kebab-case, 1–3 words, from the requirement's main noun.
- Rules: one behaviour each, numbered, never renumbered.
- Checkpoints: vertical slices a user can see; 3–6 plus Finish; first one renders real UI.
- Status values: Draft → Approved (person only). Checkpoint: Not started → In progress → Done (date) / Needs rework (C<n>).
- Commit messages: `docs(<feature>): spec, plan and tasks` · `feat(<feature>): checkpoint <n>, <title>` · `docs(<feature>): C<n> <summary>` · `feat(<feature>): finish, review fixes and feature page`.
- AI never commits, pushes or deploys.
