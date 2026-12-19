---
name: traceboard-domain
description: Domain vocabulary and scoring rules for the TraceBoard (IES steps, agents, gates, findings, readiness verdict). Load for any spec or code about projects, traces or scores.
---

# TraceBoard domain

## Entities (demo JSON in `public/api/`)
- **Project**: id, name, owner, stack, repoUrl, deployUrl, stage, steps[], gates[], findings[], changes[].
- **Step** (one IES command run): id, command (`/spec` `/build` `/change` `/review` `/finish`), agent (Analyst · Implementer · Reviewer), approvedBy, commit (7-char sha), date (ISO), result (Passed · Failed · Needs rework), checkpoint (C1…).
- **Gate**: name (Typecheck · Lint · UI gate · Unit tests · Build), passed (bool), detail (e.g. "142/142").
- **Finding**: id, severity (Blocking · Should fix · Nice to have), title, fixed (bool).
- **Change**: id (C1…), summary, date, reopened checkpoints.

## Stage
The latest command run: Spec → Build → Review → Finish → Deployed.

## Trace score (0–100), suggested default
- 40 × (gates passed / gates total)
- 30 × (steps with result Passed / steps total)
- 20 if no unfixed Blocking finding, else 0
- 10 if every step has an approvedBy, else 0

## Readiness verdict
- **Blocked**: any unfixed Blocking finding, or any red gate.
- **Needs attention**: unfixed Should-fix findings, or a step Needs rework.
- **Ready to release**: otherwise, and stage is Finish or Deployed.

## Demo data rules
Fictional projects only (e.g. "Payments Gateway", "Leave Request App"), fixed ids, absolute dates in December 2026.
