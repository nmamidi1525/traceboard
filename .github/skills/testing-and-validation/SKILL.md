---
name: testing-and-validation
description: Test rules and quality gates for this repo. Load for /build, /review and /finish.
---

# Testing and validation

- Vitest + Testing Library; test files next to code (`X.test.ts(x)`).
- Rule tests named after the rule: `it('R4 shows Blocked when a gate is red')`.
- Pure rules in `src/domain/` get unit tests for every branch; components get tests for loading, empty, error and the happy path, using roles and labels (no test ids).
- Pin the clock in tests (`vi.setSystemTime('2026-12-19T09:00:00Z')`) for any date logic.
- Gate before a checkpoint is Done: `pnpm verify` green. Report only gates you ran, with totals.
- Never `.only`/`.skip`, never edit an existing test to make code pass.
