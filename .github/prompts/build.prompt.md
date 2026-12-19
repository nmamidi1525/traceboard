---
description: "Build the next checkpoint of an approved feature, tests first, until pnpm verify is green, then stop with a demo script."
agent: implementer
---

# /build: build one checkpoint

Act as the **Implementer** (`.github/agents/implementer.agent.md`). Load `spec-driven-development`,
`traceboard-domain`, `testing-and-validation`, `ui-layout`, `ui-card`, `ui-table`, `ui-form` and `spa-api-integration`.

Input: `${input:request:Optional feature and checkpoint number, e.g. traceboard 2}`

## Which checkpoint
- Use the named feature, or the only one with open checkpoints in `tasks.md`.
- Build the named checkpoint, else the first **Needs rework**, else the first **Not started**. "Finish" is built by `/finish`.
- If the spec's Status in `docs/specs/index.md` is not **Approved**, stop and ask for approval.

## How
1. Read `spec.md`, `plan.md` and the checkpoint. Say which files you will create or change.
2. Tests first: write the test, see it fail for the right reason, then the code. Tick each task in `tasks.md`.
3. Stay inside the checkpoint. Every rule, text and demo value comes from the spec. If the spec is silent, stop: the fix is `/change`.
4. Run `pnpm verify`. Fix only what it reports; never weaken tests or the spec. After two failed attempts, stop and explain.

## Finish
Set the checkpoint to **Done** (dated), update Checkpoints `<done>/<total>` in `docs/specs/index.md`.
Reply with files changed, the `pnpm verify` result, the demo script, and the suggested commit message
`feat(<feature>): checkpoint <n>, <title>`. Name the next checkpoint. Do not commit or push. Then stop.
