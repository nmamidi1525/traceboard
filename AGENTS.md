# traceboard: AI Agent Context

**TraceBoard**: a production **standalone React 19 SPA** (Rsbuild) that
runs on its own hostname with its own chrome, **and** publishes a Module Federation
`remoteEntry.js` so the Platform Global Shell can mount it in-place at
`/traceboard`. No BFF, no iframe, no shell rebuild.
TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed

Compatible with: **OpenCode**, **aider**, and other `AGENTS.md`-aware terminal AI agents.
This file is the condensed, terminal-tool equivalent of `.github/copilot-instructions.md`
- **keep the two files in sync**. If you change a rule here, mirror it there (and vice
versa), including the two specialist agent files under `.github/agents/` and the two skills
under `.github/skills/`.

Two longer-form agentic prompts ship in `.github/prompts/`: `react-spa.prompt.md`
(end-to-end feature implementation, Jira/Figma intake through platform registration) and
`storybook-ui.prompt.md` (`@gradera/*` shared design-system package work). Invoke with
`/react-spa` or `/storybook-ui` in Copilot Chat, or paste the body into any other agentic
tool's system prompt. `.vscode/mcp.json` and `.cursor/mcp.json` register Gradera's
self-hosted `figma-tools` and `jira-mcp-server` MCP servers so the tools those prompts call
are available, they connect automatically when this repo is opened.

## IES commands

Build every feature with `/spec` → `/build` (per checkpoint) → `/change` → `/review` → `/finish`
(see `.github/prompts/` and `.github/copilot-instructions.md`). AI never commits or pushes.

---

## Project overview

One codebase, **two render modes**. Every rule below exists to stop them breaking each
other:

| Mode | Entry | Who owns chrome / theme / locale / router / auth |
|---|---|---|
| **standalone** | `src/main.tsx` → `src/bootstrap.tsx` → `AuthenticatedApp.tsx` → `App.tsx` | **this app**: `ShellLayout`, `ThemeProvider`, `LocalizationProvider`, `RouterProvider`, `Auth0ShellProvider` |
| **embedded** | `src/Console.tsx` (the MF exposed surface) | **the Global Shell**: this app mounts none of the four |

Both modes render the same `src/pages/`, `NAV_ITEMS` and i18n catalogs. Deploy target: GKE
via Helm, built by GitHub Actions to GCP Artifact Registry as a **pure static
`nginx:1.28.3-alpine` image** (no Node at runtime). The shell discovers this app via the
**Platform Registry**: CI self-registers after every successful `main` deploy, including
`standaloneUrl` and `appKind: "standalone-spa"`.

**No backend service lives in this repo, and there is no runtime configuration.** The
browser calls platform REST APIs directly through `src/api/httpClient.ts`, and every
browser-visible value is compiled into the bundle at BUILD time, a
`helm upgrade --set env.VITE_API_BASE_URL=…` does nothing.

---

## Stack

| Layer | Technology |
|---|---|
| UI framework | React 19 (plain `ref` prop, no `forwardRef`) |
| Bundler | Rsbuild 1.4 + `@module-federation/rsbuild-plugin` 0.9 |
| Routing | React Router 7, `createBrowserRouter` (standalone) / descendant `<Routes>` (embedded) |
| Data | TanStack Query v5 over a typed `fetch` wrapper (`src/api/httpClient.ts`), **no BFF** |
| Platform integration | `@gradera/platform-sdk`: `ShellApi`, `ShellLayout`, `ThemeProvider`, `Auth0ShellProvider`, i18n (`LocalizationProvider`, `MicroAppNamespaceProvider`) |
| Auth | `@auth0/auth0-react` (standalone); the shell's session when embedded |
| Icons / styling | `lucide-react` (mapped in `src/layout/navIcons.tsx`); Tailwind 3.4 (`darkMode: ['class']`) + tokens from `@gradera/platform-sdk/shell/styles.css` |
| Language | TypeScript 5.9, `strict: true`, `verbatimModuleSyntax: true` |
| Test runner | Vitest 4 + jsdom + `@testing-library/react` + `@testing-library/user-event` |
| Lint / format / packages | ESLint 9 flat config + Prettier 3; pnpm ≥10, Node ≥24 |
| Container | `node:24-alpine` build → `nginx:1.28.3-alpine` runtime, port 8080, one process |
| Permissions (optional, `False`) | OpenFGA via a shared Permissions API, never called directly from the browser |
| CI | GitHub Actions, `ci.yml` (lint/typecheck/test/SonarQube) → `build-deploy.yml` (Docker/Helm/GKE/registry) → `sonar-init.yml` |

---

## Mandatory rules (short form: full rationale in `.github/copilot-instructions.md` §7)

- **SPA-A, dual-mode discipline**: `bootstrap.tsx` owns standalone;
  `Console.tsx` owns embedded. The embedded entry must NEVER mount
  `ThemeProvider`, `LocalizationProvider`, `RouterProvider` or `ShellLayout`: the shell
  already mounts each one, and duplicates fight over `data-theme`, split locale state, nest
  two TopBars, or throw (React Router v7 rejects a nested `RouterProvider`). Standalone
  mounts all four. Add every new route to **both** route tables; never branch on "am I
  embedded?" inside a page.
- **SPA-B, exposes/registry contract**: `rsbuild.config.ts`'s `exposes` key
  (`'./Console'`, WITH the `./`) must equal the *value* side of the
  registry payload's `exposes` JSON in `build-deploy.yml`; that JSON's *key* side (no `./`)
  must equal `catalog-info.yaml`'s `sos-platform/mfe-expose-entry`. A mismatch, especially
  a misplaced `./`: is a silent runtime failure (`loadRemote()` resolves to nothing).
- **SPA-C, shared singleton discipline**: `react`, `react-dom`, `react-router`,
  `@gradera/platform-sdk` (+ `/i18n`, `/shell`), `@auth0/auth0-react` and
  `@tanstack/react-query` are all `singleton: true`: never bump a major without
  coordinating with the `global-shell` team. Keep `eager: true` on the first five: the
  exposed entry imports them at top level, and without eager sharing MF calls
  `loadShareSync` before an async boundary exists and the remote renders blank with
  **RUNTIME-006**.
- **SPA-D, `assetPrefix` is environment-conditional**: `'auto'` in dev,
  `'/traceboard/'` in production, and nginx serves the bundle under both
  `/` and `/traceboard/` so one image works in both modes. Collapsing it,
  or deleting either nginx alias location, 404s the chunks in one of the two.
- **SPA-E, zero hardcoded UI strings**: every key goes into BOTH
  `public/locales/{en,es}/traceboard.json` in the same change, resolved with
  `useTranslations(I18N_DOMAIN)`. Catalogs are statically imported, never fetched at runtime.
- **SPA-F, build-time config only**: the image is nginx serving static files, and
  `deploy/helm/app/values.yaml` ships `env: {}` saying so. Add a new `VITE_*` value in SIX
  places, `.env.development`, `.env.production`, `rsbuild.config.ts` `source.define`,
  `src/vite-env.d.ts`, a Docker `ARG`/`ENV` pair, a `build-args` line in
  `build-deploy.yml`: or it is `undefined` in exactly one environment.
- **SPA-G, always use `useShellApi()`**, never read `ShellApiContext` directly. The hook's
  `createShellApiStub()` fallback is what lets components render in unit tests and in
  standalone mode before Auth0 resolves a profile.
- **SPA-H, all API calls go through `src/api/httpClient.ts`**. Never call `fetch` directly
  from a component: the client owns base-URL resolution, the Auth0 Bearer token,
  `searchParams`, JSON parsing and `ApiError` shaping. Use `useApiQuery`/`useApiMutation`,
  not a bare `useQuery`: `queryClient.ts`'s retry policy keys off `ApiError.status` to
  never retry a 4xx. One module-scope `QueryClient`, never a second.
- **SPA-I, never call OpenFGA from the browser**: all permission checks go through
  `fgaClient.ts`'s Permissions API proxy (present only when `False` is
  `true`). A client-side `true` is UX only, and this repo owns no server, the backing REST
  API must enforce the same check.
- **SPA-J, protect GitHub Actions syntax from the scaffolder**: every skeleton file may
  contain Backstage `${{ values.someKey }}` substitutions, so workflow
  YAML must wrap GitHub Actions' own `${{ }}` expressions in
  `{% raw %}` … `{% endraw %}`, exactly as `ci.yml` and `build-deploy.yml`
  already do.

---

## Run commands

```bash
pnpm install                 # needs NODE_AUTH_TOKEN with read:packages for @nmamidi1525 + @gradera
pnpm dev                     # Rsbuild dev server, http://localhost:3100 (standalone mode)
pnpm build / pnpm preview    # production build → dist/ ; serve it on :3100
pnpm typecheck               # tsc --noEmit
pnpm lint                    # eslint src --max-warnings 0
pnpm format                  # prettier --write "src/**/*.{ts,tsx,css}"
pnpm test / test:watch       # vitest run / watch
pnpm test:coverage           # thresholds: lines 80 / functions 80 / branches 75 / statements 80
pnpm sonar:local-report      # bash scripts/sonar-local-report.sh
```

Those are all the scripts, one build, one dev server, no second process. Local overrides go
in `.env.local` (git-ignored), e.g. `VITE_API_BASE_URL=http://localhost:4000`; restart
`pnpm dev` afterwards, because the value is inlined into the bundle even in dev.

---

## Project structure

```
src/main.tsx → bootstrap.tsx → AuthenticatedApp.tsx → App.tsx   # STANDALONE chain (never runs embedded)
src/Console.tsx   # THE Module Federation entry (must match rsbuild.config.ts exposes)
src/shell-api.ts                       # ShellApiContext, useShellApi(), createShellApiStub()
src/navigation.ts                      # NAV_ITEMS, HOST_SHELL_ROUTE, I18N_DOMAIN, navHref(), isNavItemActive()
src/routes/browserRouter.tsx           # createBrowserRouter, standalone only
src/routes/index.tsx                   # EmbeddedRoutes, descendant <Routes>, no RouterProvider
src/layout/                            # AppLayout (standalone chrome), navIcons, ErrorBoundary, LoadingSpinner
src/api/                               # httpClient.ts, queryClient.ts (one client), useApiQuery.ts
src/pages/                             # HomePage, SettingsPage, NotFoundPage, used by BOTH route tables
public/locales/{en,es}/traceboard.json   # statically imported i18n catalogs
rsbuild.config.ts                      # MF exposes/shared, source.define, output.assetPrefix
Dockerfile, docker/nginx.conf          # static two-stage build; nginx /health, CORS, SPA fallback, port 8080
deploy/helm/app/                       # Helm chart used by build-deploy.yml (env: {}, see SPA-F)
catalog-info.yaml                      # Backstage catalog entry + sos-platform/* annotations
.github/workflows/                     # ci.yml, build-deploy.yml (deploy + registry POST), sonar-init.yml
skeleton-rebac/src/permissions/        # Optional ReBAC files, present only when enableReBAC=true
```

---

## Companion files

- `.github/copilot-instructions.md`: the full standard: model guidance, coding conventions,
  data-fetching/i18n/ReBAC/styling/testing detail, decision defaults, CI architecture, the
  Platform Registry contract, and error-recovery tables.
- `.github/agents/spa-developer.agent.md`: feature-implementation specialist.
- `.github/agents/spa-shell-contract-reviewer.agent.md`: dual-mode / shell-contract reviewer.
- `.github/skills/spa-api-integration/SKILL.md`: REST-backed features (`httpClient`,
  `useApiQuery`/`useApiMutation`, query keys, invalidation, `ApiError`, mocking `fetch`).
- `.github/skills/spa-i18n-and-permissions/SKILL.md`: i18n keys and ReBAC checks.
- `.github/prompts/react-spa.prompt.md` (`/react-spa`),
  `.github/prompts/storybook-ui.prompt.md` (`/storybook-ui`).
- `.vscode/mcp.json`, `.cursor/mcp.json`: `figma-tools` and `jira-mcp-server` MCP servers.

**Keep this file and `.github/copilot-instructions.md` in sync.** They describe the same
rules for two different tool ecosystems (terminal agents vs. GitHub Copilot); a rule change
in one without the other will silently diverge and confuse whichever tool wasn't updated.
