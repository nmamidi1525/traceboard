# AI Tools

This project includes GitHub Copilot agent-mode configuration and a terminal-agent-compatible context file, pre-wired to traceboard's dual-mode (standalone + Module Federation remote) conventions, its no-BFF data layer, and its build-time-only configuration model.

## What's Included

| File / Directory | Purpose |
|---|---|
| `AGENTS.md` | Condensed project context for OpenCode, aider, and other `AGENTS.md`-aware terminal agents, the two render modes, the stack, rules SPA-A…SPA-J in short form, run commands, project structure |
| `.github/copilot-instructions.md` | Full project context for GitHub Copilot Chat, role, stack, model guidance, structure, the two render modes, non-negotiable rules with rationale, coding conventions, data fetching, i18n, ReBAC, styling, testing, decision defaults, CI/CD architecture, the Platform Registry contract, boundaries and error recovery |
| `.github/agents/spa-developer.agent.md` | Specialist agent: implements features, pages and routes in **both** route tables, ShellApi consumption, TanStack Query hooks over `src/api/httpClient.ts`, i18n catalog updates, optional ReBAC-gated UI |
| `.github/agents/spa-shell-contract-reviewer.agent.md` | Specialist agent: audits changes for dual-mode / shell-contract compliance |
| `.github/skills/spa-api-integration/SKILL.md` | Skill: adds a backend REST call, domain type, `useApiQuery`/`useApiMutation` hook, query keys and invalidation, `ApiError` handling, loading/empty/error UI, a new `VITE_*` value across all six places, backend CORS expectations, `fetch`-stubbing test recipe |
| `.github/skills/spa-i18n-and-permissions/SKILL.md` | Skill: adds i18n translation keys (both catalogs, correct provider per render mode) and ReBAC permission checks |
| `.github/prompts/react-spa.prompt.md` | Prompt file: end-to-end feature implementation, Jira/Figma intake through platform registration |
| `.github/prompts/storybook-ui.prompt.md` | Prompt file: companion prompt for `@gradera/*` shared design-system package work |
| `.vscode/mcp.json` | Registers Gradera's `figma-tools` and `jira-mcp-server` MCP servers with VS Code / Copilot, connects automatically on repo open |
| `.cursor/mcp.json` | Same two MCP servers, registered for Cursor |

## Specialist Agents

Open Copilot Chat and invoke with `@<agent-name>`:

| Agent | Use for |
|---|---|
| `@spa-developer` | New pages and routes (registered in **both** `src/routes/browserRouter.tsx` and `src/routes/index.tsx`), new REST-backed data, new translation keys, new permission-gated controls |
| `@spa-shell-contract-reviewer` | Reviewing any change touching `rsbuild.config.ts`, `src/Console.tsx`, `shell-api.ts`, `navigation.ts`, `catalog-info.yaml`, `docker/nginx.conf`, the Dockerfile build args, or `build-deploy.yml`'s registry payload, duplicated providers in the embedded entry, shared-singleton drift, exposes↔registry↔annotation mismatch, `assetPrefix` and nginx-alias regressions, missing ShellApi stub fallback, build-time config added in fewer than all six places, direct `fetch` in components, client-side-only permission checks, unfenced GitHub Actions syntax |

Example: `@spa-developer add a paginated orders table backed by GET /orders`

The reviewer exists because every failure mode it hunts passes `pnpm typecheck`, `pnpm lint` and `pnpm test`, then breaks at runtime in exactly one render mode.

## Skills

| Skill | Use for |
|---|---|
| `spa-api-integration` | Fetching or mutating data from a backing REST API, adding an endpoint call, or debugging a 401 / CORS / undefined-base-URL failure |
| `spa-i18n-and-permissions` | Adding user-facing text, adding or renaming a nav label, or gating a UI element by permission |

## Prompt Files

Invoke with `/react-spa` or `/storybook-ui` in Copilot Chat:

| Prompt | Use for |
|---|---|
| `/react-spa` | Building a new feature end-to-end, Jira/Figma intake, dual-mode wiring, both route tables, i18n, data fetching, styling, testing, accessibility, platform registration |
| `/storybook-ui` | A story that touches the shared `@gradera/*` design-system package rather than this SPA directly |

## MCP Servers

`.vscode/mcp.json` and `.cursor/mcp.json` register Gradera's two self-hosted MCP servers
so they connect automatically when this repo is opened, no manual setup:

| Server | Endpoint | Used by |
|---|---|---|
| `figma-tools` | `https://figma-mcp.developer.gradera.ai/mcp` | `get_design_context`, `get_screenshot`, `get_metadata`, `get_variable_defs`, `get_figjam`, and other Figma tools referenced in the two prompt files above |
| `jira-mcp-server` | `https://jira-mcp.developer.gradera.ai` | `jira_get_issue`, `jira_search`, and other Jira/Confluence tools |

Neither endpoint requires a client-side API key.

## Model Guidance

| Task | Model recommendation |
|---|---|
| Pages/components, i18n keys, new query hooks | Auto (GPT-4.1 / Sonnet 4.6, Balanced tier) |
| Dual-mode boundary (`bootstrap.tsx`, `App.tsx`, `AuthenticatedApp.tsx`, `src/Console.tsx`, `src/routes/*`) | Sonnet 4.6 / GPT-4o + extended thinking, provider-stack mistakes fail at runtime, in one mode only |
| MF `shared`/`exposes`, `assetPrefix`, registry payload | Sonnet 4.6 / GPT-4o + extended thinking |
| A new `VITE_*` build-time value (six touch points) | Sonnet 4.6 / GPT-4o + extended thinking, a partial change ships `undefined` |
| ReBAC/permissions, Auth0/token handling | Sonnet 4.6 / GPT-4o + extended thinking |
| Blank remote / `loadShareSync` / 404-chunk debugging | Sonnet 4.6 / GPT-4o + extended thinking, across the shell and this repo |
| Quick lookups, doc/README edits | Auto (Fast tier) |

Switch models via the model picker in VS Code Copilot Chat or GitHub.com.

## Keeping Files in Sync

`.github/copilot-instructions.md` and `AGENTS.md` describe the same architecture for two different tool surfaces. If you change a rule in one, mirror it in the other in the same change, along with the two agent files under `.github/agents/` and the two skills under `.github/skills/`. A rule changed in one place diverges silently and confuses whichever tool wasn't updated.

> **Note on agent file location:** agent definitions live at `.github/agents/` (Copilot's standard auto-discovery path), and each agent file carries a comment saying so. If this repository is subject to an org push ruleset blocking `.github/agents/`, move both files to `.github/copilot-agents/` and update the links in `.github/copilot-instructions.md` and `AGENTS.md`.
