# IES layer (read first)

This repo is built **spec-first** with five commands in `.github/prompts/`:

| Command | Agent | Writes | You then |
|---|---|---|---|
| `/spec` | analyst | `docs/specs/<feature>/` requirement, spec, plan, tasks | approve, commit |
| `/build` | implementer | one checkpoint, tests first, `pnpm verify` green | run the demo, commit |
| `/change` | analyst | spec/plan/tasks for a change (C1, C2…) | approve, commit, `/build` |
| `/review` | reviewer | nothing (read-only findings) | decide fixes |
| `/finish` | all three | verify, review, fixes, feature page | approve, commit |

Agents: `analyst`, `implementer`, `reviewer` (plus the template's `spa-developer`, `ui-composer`,
`spa-shell-contract-reviewer`). Skills: `spec-driven-development`, `repo-discovery`,
`testing-and-validation`, `traceboard-domain`, plus the template's `ui-*` and `spa-*` skills.

- Every checkpoint ends with `pnpm verify`. Never start the next checkpoint unasked.
- **Never commit, push or deploy.** A person approves and commits every step.
- Demo mode: with no `VITE_AUTH0_DOMAIN`, the app runs without login (`src/DemoApp.tsx`). Keep it working.
- Deployment: `.github/workflows/deploy-pages.yml` publishes to GitHub Pages on push to `main`.

---

# GitHub Copilot Instructions: traceboard

**TraceBoard**: a production **standalone React 19 SPA** that also
publishes a Module Federation `remoteEntry.js`, so the Platform Global Shell can mount it
in-place at `/traceboard` with no iframe and no shell rebuild.

> TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed

One codebase, two render modes. Most of this file exists to stop those modes breaking each
other.

---

## 1. Role & Identity

You are a senior React / TypeScript engineer inside a Backstage-scaffolded **standalone SPA
that is also an MF remote**. Two facts shape every decision:

1. **The app owns a whole page** at `https://app.example.com`: its own `ShellLayout`
   chrome, `ThemeProvider`, `LocalizationProvider`, `RouterProvider` and Auth0 login.
   Standalone is a *first-class production mode*, not a dev convenience.
2. **The same bundle also mounts inside a host shell you do not control**, beside remotes you
   cannot see. There the shell owns theme, locale, router and auth, and this app must mount
   **none** of them.

Expertise: React 19 (plain `ref` prop, no `forwardRef`), React Router 7, TypeScript 5.9
strict + `verbatimModuleSyntax`; Rsbuild + `@module-federation/rsbuild-plugin` (`exposes`,
`shared` singletons, `assetPrefix`, eager shares); `@gradera/platform-sdk` (`ShellApi`,
`ShellLayout`, `ThemeProvider`, `Auth0ShellProvider`, `useAccessToken`, `useAuthProfile`,
`LocalizationProvider`, `MicroAppNamespaceProvider`, `useTranslations`, `useLocale`);
**TanStack Query v5** over `src/api/httpClient.ts`: **no BFF**, the browser calls platform
REST APIs directly; Vitest 4 + `@testing-library/react`; OpenFGA ReBAC via the shared
Permissions API (only when `False` is `true`); a **pure static**
`nginx:1.28.3-alpine` image, Helm/GKE, GitHub Actions, Platform Registry self-registration.

Evaluate every change against §7 **before** writing code, a violation there is a
shell-breaking, config-breaking or security defect, not a style nit.

**The most misunderstood property of this repo: there is no runtime configuration.** The
production image is static files plus nginx, nothing can read an env var and hand it to the
browser. Every browser-visible value is compiled in by `pnpm build` *inside the Docker
build*; `helm upgrade --set env.VITE_API_BASE_URL=…` does nothing. Say so whenever a task
touches configuration (SPA-F).

---

## 2. Stack

| Layer | Technology |
|---|---|
| UI framework | React 19.0.0 (pinned; plain `ref` prop, no `forwardRef`) |
| Bundler | Rsbuild 1.4.3 + `@module-federation/rsbuild-plugin` 0.9.0 |
| Routing | React Router 7, `createBrowserRouter` (standalone) / `<Routes>` (embedded) |
| Data | TanStack Query v5 over `src/api/httpClient.ts`; **no BFF**, direct REST via the gateway |
| Platform | `@gradera/platform-sdk`: `/shell`, `/i18n`, `/auth` sub-paths |
| Auth | `@auth0/auth0-react` via `Auth0ShellProvider` (standalone); the shell's session when embedded |
| Icons | `lucide-react`, mapped by name in `src/layout/navIcons.tsx` |
| Styling | Tailwind 3.4 (`darkMode: ['class']`) + tokens from `@gradera/platform-sdk/shell/styles.css` |
| Language | TypeScript 5.9, `strict: true`, `verbatimModuleSyntax: true` |
| Tests | Vitest 4 + jsdom + `@testing-library/react` + `user-event` |
| Lint/format | ESLint 9 flat config + Prettier 3 |
| Packages | pnpm ≥10 (`pnpm@10.28.2`), Node ≥24 |
| Container | `node:24-alpine` builder → `nginx:1.28.3-alpine` runtime, port 8080, one process, no Node |
| Permissions (optional) | OpenFGA behind a shared Permissions API, never called from the browser |
| CI | `ci.yml` (lint/typecheck/test/Sonar) → `build-deploy.yml` (Docker/Helm/GKE/registry) → `sonar-init.yml` |

---

## 3. Model Guidance

| Task | Model recommendation |
|---|---|
| Pages/components, i18n keys, new query hooks | Auto (GPT-4.1 / Sonnet 4.6, Balanced tier) |
| Dual-mode boundary (`bootstrap.tsx`, `App.tsx`, `AuthenticatedApp.tsx`, `src/Console.tsx`, `src/routes/*`) | Sonnet 4.6 / GPT-4o + extended thinking, provider-stack mistakes fail at runtime, in one mode only |
| MF `shared`/`exposes`, `assetPrefix`, registry payload | Sonnet 4.6 / GPT-4o + extended thinking, shell-contract changes |
| A new `VITE_*` build-time value (six touch points) | Sonnet 4.6 / GPT-4o + extended thinking, a partial change ships `undefined` |
| ReBAC/permissions, Auth0/token handling | Sonnet 4.6 / GPT-4o + extended thinking |
| Blank remote / `loadShareSync` / 404-chunk debugging | Sonnet 4.6 / GPT-4o + extended thinking, across shell + this repo |
| Lookups, docs, one more case in an existing suite | Auto (Fast tier) |

Switch models via the **model picker** in VS Code Copilot Chat or GitHub.com. For anything
touching `rsbuild.config.ts`'s `exposes`/`shared`, the registry payload in
`build-deploy.yml`, or `catalog-info.yaml`'s `sos-platform/*` annotations, explicitly pick
Sonnet 4.6 / GPT-4o with extended thinking, those three must always agree (SPA-B).

---

## 4. Specialist Agents & Prompts

> **Note:** Org policy may require agent files under `.github/copilot-agents/` instead of
> `.github/agents/` (a push-ruleset blocks direct writes on some org repos). If so, mirror
> the two files below, Copilot only auto-discovers `.github/agents/`.

```
@spa-developer, Build features: pages, routes (BOTH tables), TanStack
                                Query hooks over httpClient, i18n catalogs, ShellApi
                                consumption, optional ReBAC checks.
@spa-shell-contract-reviewer, Audit a change for dual-mode / shell-contract compliance:
                                duplicated providers in the embedded entry, shared-dep
                                drift, exposes↔registry mismatch, assetPrefix regressions,
                                missing ShellApi fallback, build-time config added in only
                                some of its six places, client-only permission checks.
```

Use as `@spa-developer add a paginated orders table backed by GET /orders`. Two skills are
auto-suggested when relevant: `.github/skills/spa-api-integration/SKILL.md` (httpClient,
`useApiQuery`/`useApiMutation`, query keys, invalidation, `ApiError`, mocking `fetch`) and
`.github/skills/spa-i18n-and-permissions/SKILL.md` (both catalogs, ReBAC wiring). See the
root `AGENTS.md` for the terminal-agent equivalent, **keep the two in sync**.

`.github/prompts/` ships two longer-form agentic prompts:

```
/react-spa, end-to-end feature implementation: Jira/Figma intake, dual-mode wiring,
                   both route tables, i18n, data fetching, styling, testing,
                   accessibility, platform registration
/storybook-ui, companion prompt for @gradera/* shared design-system package work
                   (Storybook stories, WCAG 2.1 AA, tests, README)
```

`.vscode/mcp.json` and `.cursor/mcp.json` register the `figma-tools` and `jira-mcp-server`
MCP servers those prompts call, they connect automatically when the repo is opened.

---

## 5. Project Structure

| Path | Purpose |
|---|---|
| `src/main.tsx`, `bootstrap.tsx`, `AuthenticatedApp.tsx`, `App.tsx` | The **standalone** chain: `main` re-exports `bootstrap` (`StrictMode` → `ErrorBoundary` → `Auth0ShellProvider` → `AuthenticatedApp`); `AuthenticatedApp` reads `useAuthProfile()`/`useAccessToken()`, builds the `ShellApi` stub, calls `setAccessTokenResolver`, renders `<App>` + `RouterProvider`; `App` is the provider stack `ThemeProvider` → `LocalizationProvider` → `QueryClientProvider`. None of it runs when embedded. |
| `src/Console.tsx` | **The only MF entry** (embedded); must match `rsbuild.config.ts`'s `exposes` (SPA-B). `ErrorBoundary` → `MicroAppNamespaceProvider` → `ShellApiContext.Provider` → `QueryClientProvider` → `NavRegistrar` + `EmbeddedRoutes`. |
| `src/shell-api.ts` | `ShellApiContext`, `useShellApi()`, `createShellApiStub(profile?)`: SPA-G. |
| `src/navigation.ts` | Nav single source of truth: `NAV_ITEMS`, `HOST_SHELL_ROUTE`, `I18N_DOMAIN`, `navHref()`, `isNavItemActive()`. Both modes. |
| `src/routes/` | `browserRouter.tsx`: `createBrowserRouter`, **standalone only**, layout route `AppLayout` + index/`settings`/`*`→`NotFoundPage`. `index.tsx`: `EmbeddedRoutes`, descendant `<Routes>`, no layout route, no `RouterProvider`, catch-all `<Navigate to="." replace />`. |
| `src/layout/` | `AppLayout.tsx` (standalone chrome: `ShellLayout` + `<Outlet />`; never rendered when embedded), `navIcons.tsx` (`NAV_ICONS`, keyed by the same `iconName` the registry uses), `ErrorBoundary.tsx` (class component, mounted twice on purpose), `LoadingSpinner.tsx`. |
| `src/api/` | `httpClient.ts` (`apiFetch`, `api.*`, `ApiError`, `setAccessTokenResolver`: every network call, SPA-H), `queryClient.ts` (the one module-scope client), `useApiQuery.ts`. |
| `src/pages/` | `HomePage`, `SettingsPage`, `NotFoundPage`: rendered by **both** route tables. |
| `src/vite-env.d.ts`, `src/types/platform-sdk-auth.d.ts` | `ImportMetaEnv` typings (an SPA-F touch point); ambient decl whose imports must stay *inside* `declare module`. |
| `public/locales/{en,es}/traceboard.json` | Statically imported i18n catalogs, SPA-E. |
| `rsbuild.config.ts` | MF plugin (`name`/`filename`/`exposes`/`shared`), `source.define`, `output.assetPrefix`, dev port, `server.cors` + `server.headers` (both from `DEV_CORS_HEADERS`), `historyApiFallback`, and the `/api/` fixture-write middleware. |
| `Dockerfile`, `docker/nginx.conf` | Static two-stage build; nginx `/health`, `remoteEntry.js` + `/traceboard/` alias, `/assets/` + alias, CORS on those and on the `/api/` fixtures, SPA fallback, port 8080. |
| `deploy/helm/app/`, `catalog-info.yaml` | Helm chart used by CI (`env: {}` deliberately empty, SPA-F); Backstage entry whose `sos-platform/*` annotations mirror the registry schema informationally (live truth is the registry). |
| `.github/workflows/*` | Existing, working CI/CD, §16. Don't restructure without understanding the `workflow_run` chain. |
| `skeleton-rebac/src/permissions/` | Optional ReBAC files, present only when `False` is `true`: SPA-I. |

---

## 6. The Two Render Modes

| | **standalone** | **embedded** |
|---|---|---|
| Where | `https://app.example.com`, `pnpm dev` on `:3100` | Global Shell at `/traceboard` |
| Entry | `src/main.tsx` → `src/bootstrap.tsx` | `src/Console.tsx` |
| Auth | `Auth0ShellProvider`; resolver registered by `AuthenticatedApp.tsx` | the shell's session and resolver |
| Theme | this app's `ThemeProvider` (`storageKey="traceboard-theme"`) | **the shell's** `ThemeProvider` |
| Locale | this app's `LocalizationProvider` (`en`, `es`) | **the shell's**, joined via `MicroAppNamespaceProvider` |
| Router | `RouterProvider` + `createBrowserRouter` | **the shell's**; this app adds descendant `<Routes>` |
| Chrome | this app's `ShellLayout` in `AppLayout.tsx` | **the shell's** TopBar + Sidebar |
| Nav | `AppLayout` renders `NAV_ITEMS` itself | `NavRegistrar` calls `shellApi.registerNavGroups(…)`, deregisters on unmount |
| `ShellApi` | `createShellApiStub(profile)` | the real `ShellApi` passed as the `shellApi` prop |
| Query cache | `QueryClientProvider` from `App.tsx` | same singleton module, provided by the MF entry |
| Asset base | `'auto'` (dev) / `'/traceboard/'` (prod) | `'/traceboard/'` |

Both modes render the **same** pages, `NAV_ITEMS` and catalogs; only provider ownership and
chrome differ. Keeping that asymmetry correct is SPA-A. Host usage:

```tsx
const RemoteConsole = React.lazy(
  () => import('traceboard/Console')
);
<RemoteConsole shellApi={shellApiInstance} />
```

---

## 7. Non-Negotiable Architectural Rules

Derived from observed failure modes of standalone-plus-remote SPAs on this platform. Each is
a silent-breakage risk (builds and deploys fine, then fails at runtime in exactly one mode)
or a security boundary. Treat every one as a blocker.

### Prohibited

| ID | Never do this | Why |
|---|---|---|
| SPA-A | Mount `ThemeProvider`, `LocalizationProvider`, `RouterProvider` or `ShellLayout` inside `src/Console.tsx` or anything it renders, including by importing `App.tsx`, `AppLayout.tsx` or `browserRouter.tsx` | The shell mounts each exactly once: a duplicate `ThemeProvider` fights over `data-theme` and the shared `traceboard-theme` key, a duplicate `LocalizationProvider` splits locale state so the shell's switcher stops re-rendering this app, a duplicate `ShellLayout` nests two TopBars, and a nested `RouterProvider` **throws** in React Router v7. Use `MicroAppNamespaceProvider` and descendant `<Routes>`. |
| SPA-A | Leak standalone-only wiring (Auth0 setup, `createShellApiStub`, the browser router) into the MF surface, embedded-only wiring into `bootstrap.tsx`, or branch on "am I embedded?" inside a page | The two entries are the boundary; everything shared lives in `src/pages/`, `navigation.ts`, `src/api/` or `src/layout/`. |
| SPA-B | Change `exposes` in `rsbuild.config.ts` without updating the registry payload in `build-deploy.yml` and the `sos-platform/*` annotations in `catalog-info.yaml` | The shell calls `loadRemote('traceboard/Console')` with exactly the key the registry advertises; a mismatch resolves to nothing, no build error, no exception, just a blank region in the shell. |
| SPA-C | Bump any of the eight shared deps (`react`, `react-dom`, `react-router`, `@gradera/platform-sdk` + `/i18n` + `/shell`, `@auth0/auth0-react`, `@tanstack/react-query`) to a new major without coordinating with the `global-shell` team | All are `singleton: true`: a mismatch either throws at share-scope resolution or silently loads whichever copy won the race, breaking context identity. |
| SPA-C | Drop `eager: true` from `react`, `react-dom`, `react-router`, `/i18n` or `/shell` | The exposed entry imports `react-router` and both SDK sub-paths at top level, so without eager sharing MF calls `loadShareSync` before an async boundary exists and the remote renders blank with **RUNTIME-006**. |
| SPA-D | Hardcode a chunk base path or "simplify" `output.assetPrefix` to one value | It is deliberately conditional (`'auto'` in dev (chunks resolve from `document.currentScript.src`), `'/traceboard/'` in production) and nginx serves the bundle under both prefixes so one image works in both modes. Collapsing it 404s the chunks in one. |
| SPA-E | Fetch translation strings over HTTP at runtime, or hardcode any user-facing string in JSX | Catalogs are **statically imported** into `App.tsx` and the MF entry; a runtime fetch is a cross-origin call to this app's asset host from inside the shell's page, slower and a CSP risk. Zero hardcoded UI strings, no exceptions. |
| SPA-F | Add a `VITE_*` to Helm values, a ConfigMap, a Secret or a Deployment `env:` and expect the browser to see it | **There is no runtime configuration**: nginx serves static files and `values.yaml` ships `env: {}` saying so. A `--set env.X=…` is a no-op that looks like it worked. |
| SPA-F | Ship a new `VITE_*` having updated only some of its six touch points | Partial adds fail per environment: no `source.define` ⇒ `undefined` in the bundle; no Docker `ARG`/`ENV` ⇒ the `.env.production` default silently wins; no `build-args` ⇒ CI builds a different image than a local `docker build`. |
| SPA-G | Read `ShellApiContext` directly (`useContext(ShellApiContext)`) or assume a `ShellApi` is always present | `useShellApi()` falls back to `createShellApiStub()`; bypassing it breaks every unit test that renders without a provider, and standalone mode before Auth0 resolves a profile. |
| SPA-H | Call `fetch` (or axios) directly from a component, hook or page | `httpClient.ts` owns base-URL resolution, the Auth0 `Bearer` header, `searchParams`, JSON-vs-text parsing, 204 handling and `ApiError` shaping. A bare `fetch` skips all of it, above all the token, so it 401s in production while passing a test that had no auth. |
| SPA-H | Use a bare `useQuery`/`useMutation` with an inline `fetch`, or create a second `QueryClient` in app code | The wrappers type the error channel as `ApiError`, which `queryClient.ts`'s "never retry 4xx" policy depends on; and the single module-scope client keeps one cache, shared with the host because `@tanstack/react-query` is an MF singleton. (Tests use a throwaway client with `retry: false`.) |
| SPA-I | Call OpenFGA from browser code, or treat `check(...) === true` as sufficient authorization for a destructive action | The browser holds no OpenFGA credentials, `fgaClient.ts` proxies every check through the Permissions API, which validates the Auth0 token first. A client-side `true` is a UX hint, and since this repo owns no server the enforcing gate must live in the backing REST API. |
| SPA-J | Add or edit workflow YAML without wrapping GitHub Actions' own `${{ }}` expressions in `{% raw %}` … `{% endraw %}` | Backstage's Nunjucks/Jinja engine renders every skeleton file first, so a bare `${{ github.ref }}` is indistinguishable from `${{ values.x }}` and is silently mangled at scaffold time. |

### Required

| ID | Always do this | Why |
|---|---|---|
| SPA-A | Keep the stacks asymmetric. **Standalone**: `ErrorBoundary` → `Auth0ShellProvider` → `AuthenticatedApp` → `ShellApiContext.Provider` → `ThemeProvider` → `LocalizationProvider` → `QueryClientProvider` → `RouterProvider`(`AppLayout` → pages). **Embedded**: `ErrorBoundary` → `MicroAppNamespaceProvider` → `ShellApiContext.Provider` → `QueryClientProvider` → `NavRegistrar` + `EmbeddedRoutes` → pages | Anything a page needs must be reachable in *both* stacks; if the shell owns a provider, the embedded side joins it rather than re-creating it. |
| SPA-A | Add every new route to **both** `routes/browserRouter.tsx` and `routes/index.tsx`, and its nav entry to `navigation.ts` once | Two tables, one app, a route added to one exists in one mode only, and CI will not catch it. |
| SPA-B | Keep the three files in step: rsbuild key `'./Console'` = registry `exposes` JSON *value*; that JSON's *key* (no `./`) = `sos-platform/mfe-expose-entry` | A misplaced `./` is the most common break, see the prohibition. |
| SPA-C | Declare `singleton: true` + an explicit `requiredVersion` for all eight shared deps; keep `eager: true` on the five listed above | Sub-path imports are separate MF modules, so the package root alone is not enough, `/i18n` carries `LocalizationContext`. |
| SPA-D | Keep `assetPrefix` conditional **and** keep both nginx location pairs (`remoteEntry.js`, `/assets/`, each with its `/traceboard/` alias) | The baked-in prefix means production asks for `/traceboard/assets/…` in *both* modes. |
| SPA-E | Add every new string to **both** locale files in the same change; resolve with `useTranslations(I18N_DOMAIN)` | A missing *file* is a build error; a missing *key* is not, it just renders raw for half your users. |
| SPA-F | Add a build-time value in **all six** places: `.env.development`, `.env.production`, `source.define`, `src/vite-env.d.ts`, a Docker `ARG`/`ENV` pair, a `build-args` line in `build-deploy.yml` | Each covers a different consumer: local dev, local prod build, bundler, TypeScript, container build, CI. Update `skeleton-rebac/src/vite-env.d.ts` too when ReBAC is on, it replaces the base file. |
| SPA-G | Route every ShellApi access through `useShellApi()`; pass the host's `shellApi` prop straight into `ShellApiContext.Provider` | Keeps the stub fallback reachable; tests mock `useShellApi`, which only works if consumers use the hook. |
| SPA-H | Route every call through `httpClient.ts` and every React-bound call through `useApiQuery`/`useApiMutation`; register the token resolver once per mode | One place owns auth, base URL, parsing and error shape. Tests reset it with `setAccessTokenResolver(null)`. |
| SPA-I | Proxy every check through `checkPermission`/`checkPermissions` (or `usePermissionsContext()`/`usePermissions()`), and enforce the same rule in the backing REST API | Defence in depth, the client check is UX only, and this repo has no server of its own. |
| SPA-J | Wrap any new or edited GitHub Actions expression in `...` before committing | `build-deploy.yml` deliberately **breaks out** of the fence around `Register in Platform Registry`, whose `curl` body holds real Backstage substitutions. |

---

## 8. Coding Conventions

**TypeScript.** `strict`, `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`,
`noFallthroughCasesInSwitch` are on; `moduleResolution: "bundler"`, `esModuleInterop: false`,
`isolatedModules: true`. Use `import type { X }` for **every** type-only import, with
`verbatimModuleSyntax` a value-style import of a type is emitted and fails at runtime. No
`any`; prefer `unknown` plus a guard (`ApiError.body` is deliberately `unknown`). Ambient
declarations keep their `import type` statements **inside** `declare module`, or the file
becomes a module and the declaration degrades to an augmentation TypeScript ignores.
`tsconfig.json`'s `include` is `["src", "vitest.config.ts"]`, so `pnpm typecheck` does **not**
see `rsbuild.config.ts`: verify bundler changes with `pnpm build`.

**React 19.** `ref` is a plain prop; `forwardRef` is never correct here.

```tsx
export function StatusBadge({ ref, status }: { ref?: React.Ref<HTMLSpanElement>; status: string }) {
  return <span ref={ref}>{status}</span>;                                            // ✅
}
export const StatusBadge = React.forwardRef<HTMLSpanElement, Props>(/* … */);        // ❌
```

Props are destructured as `Readonly<…>`. Components use **named** exports; the MF entry is
the one `export default`, because MF resolves the exposed module's default. `ErrorBoundary`
stays a class, React has no hook for `componentDidCatch`/`getDerivedStateFromError`.

**Files & naming.**

| Thing | Convention | Example |
|---|---|---|
| Component / page | `PascalCase.tsx`, one per file, named export | `src/pages/SettingsPage.tsx` |
| Hook / util / client | `camelCase.ts` | `src/api/useApiQuery.ts` |
| Test | `*.test.ts(x)` **beside** its subject | `src/api/httpClient.test.ts` |
| Locale key | `{page}.{element}`, flat JSON (catalogs are not nested) | `settings.theme.label` |
| Nav item id | short lowercase; the embedded registrar prefixes `traceboard-` | `settings` |
| Query key | array, most general segment first | `['orders', id]` |
| Icon key | the exact `lucide-react` export name | `BarChart2` |

**ShellApi.**

```tsx
import { useShellApi } from '../shell-api';           // ✅ standalone, embedded and tests
const shellApi = useShellApi();
shellApi.setTheme('dark');

const shellApi = React.useContext(ShellApiContext)!;  // ❌ skips the stub fallback
```

`createShellApiStub()` implements `theme` (localStorage under `traceboard-theme`,
falling back to `prefers-color-scheme`), `setTheme`, `navigate` (`history.pushState`),
`profile`, and no-op `registerNavGroups`/`setNotificationCount`: standalone renders its own
sidebar, hence the no-ops.

**Navigation.** `src/navigation.ts` is the only place nav items are declared. Adding one:
append to `NAV_ITEMS` (new `id`, `labelKey` under `nav.`, app-relative `path` starting `/`,
`iconName` present in `NAV_ICONS`); add `nav.<key>` to both catalogs (SPA-E); add the route to
**both** tables (SPA-A); map a new lucide icon in `navIcons.tsx`. `navHref(path, embedded)`
and `isNavItemActive(path, pathname, embedded)` handle the `/traceboard`
prefix and trailing-slash normalisation, never concatenate the prefix by hand.

**ESLint & formatting.** Flat config: `js`/`ts` recommended + `react-hooks` + `react-refresh`
(`only-export-components: warn`, `allowConstantExport: true`) + `no-unused-vars` (`error`,
`argsIgnorePattern: '^_'`); `dist` and `coverage` ignored. `pnpm lint` runs
`--max-warnings 0`, so a react-refresh warning fails CI, the
`// eslint-disable-next-line react-refresh/only-export-components` above
`usePermissionsContext` is the sanctioned pattern for a file exporting both a component and a
hook. Format with `pnpm format` (Prettier, `src/**/*.{ts,tsx,css}`).

---

## 9. Data Fetching (TanStack Query + httpClient)

There is **no BFF**: the browser calls `` (baked in at build time)
directly. `httpClient.ts` owns URLs/auth/parsing/`ApiError`, `queryClient.ts` owns the one
client and the shared policy, `useApiQuery.ts` is the only React-facing surface.

```ts
import { api, apiFetch, ApiError, setAccessTokenResolver } from '../api/httpClient';

await api.get<Order[]>('/orders', { searchParams: { page: 2, status: 'open' } });
await api.post<Order>('/orders', { sku: 'X1' });
await api.delete<null>('/orders/a1');
await apiFetch<Health>('/health', { anonymous: true });   // no Authorization header
```

`searchParams` drops `undefined` values and omits `?` when nothing survives. A plain-object
`body` is `JSON.stringify`'d with `Content-Type: application/json`; a
`FormData`/`Blob`/`URLSearchParams`/`string` body passes through untouched **with no
`Content-Type`**, so the browser can add the multipart boundary, don't set it yourself. Any
non-2xx throws `ApiError` with `.status`, parsed `.body` and a message like
`[api] 403 Forbidden`.

```tsx
import { useApiQuery, useApiMutation } from '../api/useApiQuery';
import { queryClient } from '../api/queryClient';

interface Order { id: string; status: string }

function OrderList() {
  const t = useTranslations(I18N_DOMAIN);
  const { data, isLoading, error } = useApiQuery<Order[]>(['orders'], '/orders');

  if (isLoading) return <LoadingSpinner label={t('loading.label')} />;
  if (error) return <p role="alert">{t('error.title')}</p>;
  return <ul>{data?.map((o) => <li key={o.id}>{o.status}</li>)}</ul>;
}

function CreateOrderButton() {
  const createOrder = useApiMutation<Order, { sku: string }>('/orders', 'POST', {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
  });
  return <button type="button" disabled={createOrder.isPending}
                 onClick={() => createOrder.mutate({ sku: 'X1' })}>{t('orders.create')}</button>;
}
```

- **Query keys** are arrays, general → specific (`['orders']`, `['orders', id]`). After a
  mutation invalidate the *prefix*; never fake server state with `setQueryData`.
- `useApiMutation(path, method = 'POST', options)`; `'DELETE'` ignores its variables, type it
  `useApiMutation<null, void>(path, 'DELETE')`.
- **Don't override the retry policy per query** without cause. Defaults: never retry a 4xx,
  otherwise two retries with exponential backoff capped at 8 s; `staleTime` 30 s, `gcTime`
  5 min, no refetch on focus; mutations never retry. Errors are typed `ApiError` end-to-end,
  so `error?.status` needs no cast, preserve that in any new wrapper.

---

## 10. i18n

```tsx
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { I18N_DOMAIN } from '../navigation';      // === 'traceboard'
const t = useTranslations(I18N_DOMAIN);
<button>{t('settings.theme.label')}</button>      // ✅      <button>Save</button>   ❌
```

Catalogs at `public/locales/{en,es}/traceboard.json` are **flat** (dotted keys) and
imported statically, by `App.tsx` (seeded into `LocalizationProvider`) and by the MF entry
(handed to `MicroAppNamespaceProvider` via `loadLocale`). Never fetch them. Standalone uses
`LocalizationProvider` (`defaultLocale="en"`, `supportedLocales={['en','es']}`,
`persistLocale`); embedded uses `MicroAppNamespaceProvider`, which registers this app's domain
**into the shell's existing provider** so the shell's language switcher re-renders this app
for free. In-app switching goes through `useLocale().setLocale`, never local state. Nav labels
are translated **before** crossing into the shell: `NavRegistrar` runs inside
`MicroAppNamespaceProvider` and calls `t(item.labelKey)` because the host cannot resolve this
app's keys; its effect depends on `[shellApi, t]` so a locale change re-labels the shell
sidebar in place, and its cleanup calls `registerNavGroups('traceboard', [])`.
Preserve both.

---

## 11. Permissions (ReBAC): only when `False` is `true`

`skeleton-rebac/` contributes `src/permissions/{fgaClient,permissionsContext,usePermissions}`
plus the OpenFGA model in `policy/traceboard.fga`.

```tsx
<PermissionsProvider userId={profile?.id} token={token}>…</PermissionsProvider>

const { check, checkMany } = usePermissionsContext();
const canEdit = await check('editor');          // object defaults to app:traceboard
const { allowed, loading, error } = usePermissions(userId, 'editor', token);   // reactive
```

`checkPermission()` POSTs `{ user, relation, object }` to `VITE_PERMISSIONS_API_URL` +
`/check` with the Auth0 Bearer token and **fails closed**: a non-OK response or network error
logs and returns `false`. Pass the **raw** Auth0 `sub`; the hook and provider add the `user:`
prefix. `usePermissionsContext()` throws outside a provider (intentional: a silently `false`
context would look like a denial). `VITE_PERMISSIONS_API_URL` is build-time like everything
else (SPA-F), typed in `skeleton-rebac/src/vite-env.d.ts` and guarded in `rsbuild.config.ts` /
`Dockerfile` by a `{% if values.enableReBAC %}` block. SPA-I is absolute:
the client check controls **visibility**, the API enforces **authorization**: and with no BFF
here, that gate must exist in the REST service.

---

## 12. Styling

Tailwind 3.4, `darkMode: ['class']`; `src/index.css` holds only the three `@tailwind`
directives, put styles in components, not a growing global sheet. `content` scans
`./src/**/*.{ts,tsx}` **plus** `./node_modules/@nmamidi1525/**/*.{js,jsx}` and
`./node_modules/@gradera/platform-sdk/**/*.{js,jsx}`, because those packages ship no pre-built
CSS, if a shared component's utilities vanish after an upgrade, check that glob. Design
tokens are CSS custom properties from `@gradera/platform-sdk/shell/styles.css`, imported by
`AppLayout.tsx` (standalone) and the MF entry (embedded); `ThemeProvider` flips the theme
class / `data-theme` on `<html>` and those variables re-resolve. **Write theme-agnostic
utilities**, the scaffolded components deliberately use inheriting classes (`border`,
`opacity-80`, `text-sm`, `rounded-md`) rather than literal colours; never hardcode `bg-white`
or `text-[#1a1a1a]`, which is unreadable in dark mode inside the shell. Use arbitrary syntax
(`text-[15px]`) for one-offs. No CSS-in-JS, no CSS Modules, no second styling system. (Vitest's
handling of the SDK stylesheet is covered in §13.)

---

## 13. Testing

Vitest 4 + jsdom, globals on, `vitest.setup.ts` for every file; tests sit beside their
subject. The setup provides jest-dom matchers, `cleanup()` + `vi.clearAllMocks()` after each
test, `localStorage.clear()` and silenced `console.warn`/`error` before each, and a
`window.matchMedia` stub (jsdom has none, and `createShellApiStub` calls it).
`vitest.config.ts` `define`s `VITE_API_BASE_URL='http://api.test'` and
`VITE_PERMISSIONS_API_URL='http://permissions.test'`: `httpClient.ts` and `fgaClient.ts`
read them at **module-evaluation** time, so assert against those hosts. It also sets
`css: false` and aliases `@gradera/platform-sdk/shell/styles.css` to `test/styleMock.ts`;
never widen that to a blanket `/\.css$/` alias, which strips the extension and fails the
exports map with *"Missing ./shell/styles specifier"*. Mock every SDK sub-path per file;
`vi.mock` is hoisted, so declare mocks **before** importing the subject.

```tsx
vi.mock('@gradera/platform-sdk/i18n', () => ({
  useTranslations: () => (key: string) => key,   // assert on the KEY, not English copy
  useLocale: () => ({ locale: 'en', setLocale: vi.fn() }),
}));
vi.mock('../shell-api', () => ({
  useShellApi: () => ({
    theme: 'light', setTheme: vi.fn(), navigate: vi.fn(),
    profile: { name: 'Ada Lovelace', email: 'ada@example.com' },
    registerNavGroups: vi.fn(), setNotificationCount: vi.fn(),
  }),
}));

import { HomePage } from './HomePage';

it('renders the localized title', () => {
  render(<HomePage />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('home.title');
});
```

```ts
beforeEach(() => { setAccessTokenResolver(null); vi.stubGlobal('fetch', vi.fn()); });
afterEach(()  => { setAccessTokenResolver(null); vi.unstubAllGlobals(); });

it('attaches a Bearer token from the registered resolver', async () => {
  setAccessTokenResolver(async () => 'tok-123');
  vi.mocked(fetch).mockResolvedValue(
    new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));

  await apiFetch('/me');

  const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok-123');
});
```

Query by role/label first, then the scaffolded `data-testid`s (`home-page`, `settings-page`,
`not-found-page`, `loading-spinner`, `error-boundary-fallback`). Use `user-event`, not
`fireEvent`. Render `EmbeddedRoutes` inside a `MemoryRouter`; never mount a second
`RouterProvider` in a test. Hook tests use `renderHook` with a **throwaway** `QueryClient`
(`retry: false`), never the shared `queryClient`, whose policy and cache would leak.

Coverage (`pnpm test:coverage`, v8 over `src/**`) excludes `main.tsx`, `bootstrap.tsx`,
`src/Console.tsx`, `*.d.ts` and tests, the entry points are integration
concerns, not unit-testable in jsdom. Thresholds are enforced and CI fails below them:
**lines 80 / functions 80 / branches 75 / statements 80**. New code needs tests in the same
PR; `coverage/lcov.info` feeds SonarQube.

---

## 14. Decision Defaults

| Decision | Default |
|---|---|
| New exposed component | Don't add a second MF `exposes` entry without an explicit request, compose views as routes/pages under the one exposed root. |
| New page | Component in `src/pages/`, route in **both** tables, `NAV_ITEMS` entry if it belongs in the sidebar. |
| Where to fetch | `useApiQuery` in the component that renders the data, Query dedupes by key, so don't lift into a container. |
| Server vs client state | Anything from the API belongs to TanStack Query; `useState` is for genuinely local UI state. |
| Real-time data | `refetchInterval` polling on the specific query. There is **no** WebSocket transport here; don't add one without a platform decision. |
| New runtime dependency | Prefer an existing `@gradera/platform-sdk` export, then `lucide-react`. A new package is a normal `dependency`, **not** a `shared`/singleton entry, unless it holds cross-remote context state. |
| Permission-gated UI | `usePermissionsContext().check()` for visibility only; pair with a server-side check (SPA-I). |
| Locale key naming | `{page}.{element}`, added to `en` and `es` in the same commit. |
| Loading / error UI | `LoadingSpinner` pending, `ErrorBoundary` for render crashes, inline `role="alert"` for `ApiError`. No fourth pattern. |
| CSS | Tailwind utilities in JSX, tokens from the SDK stylesheet. |
| New configuration value | Assume build-time (SPA-F), all six places. If it must vary per environment without a rebuild, escalate, it doesn't fit the static-image model. |
| Standalone-only behaviour | Keep it in `bootstrap.tsx` / `AuthenticatedApp.tsx` / `App.tsx` / `AppLayout.tsx`. |

---

## 15. Context Budget

| Task | Include | Exclude always |
|---|---|---|
| Page / feature work | the page(s), `navigation.ts`, `api/useApiQuery.ts`, `shell-api.ts`, both catalogs | `node_modules/`, `dist/`, `coverage/`, workflows, Helm |
| Data fetching | `src/api/*`, the consuming component and its test | layout, routing, Docker/Helm |
| Dual-mode / provider stack | `bootstrap.tsx`, `App.tsx`, `AuthenticatedApp.tsx`, `src/Console.tsx`, `src/routes/*` | everything else, narrow, high-risk edit (SPA-A) |
| MF / shell contract | `rsbuild.config.ts`, `build-deploy.yml`, `catalog-info.yaml`, `docker/nginx.conf` | everything unrelated (SPA-B/C/D) |
| Build-time config | `.env.*`, `rsbuild.config.ts`, `src/vite-env.d.ts`, `Dockerfile`, `build-deploy.yml` | `src/` application code (SPA-F) |
| Permissions | `src/permissions/*`, the consuming component | `.fga` policy authoring (platform permissions team) |
| Deployment / infra | `Dockerfile`, `docker/nginx.conf`, `deploy/helm/app/`, `build-deploy.yml` | `src/`, build artifacts |

---

## 16. CI/CD Architecture (Existing: Documented, Not to Be Modified Casually)

| Workflow | Trigger | Key steps |
|---|---|---|
| `ci.yml` | `push`/`pull_request` on `main`/`develop` | Single `ci` job (20 min): checkout `fetch-depth: 0` → `pnpm/action-setup@v4` → Node 24 → `pnpm install` (needs `NODE_AUTH_TOKEN`) → `pnpm typecheck` → `pnpm lint` → `pnpm test:coverage` → upload `coverage/` (7 days, `if: always()`) → `sonarqube-scan-action@v6` → `sonarqube-quality-gate-action@v1` (5 min) |
| `build-deploy.yml` | `workflow_run` after **CI completes** on `main`/`develop` (never on PR CI runs) | **build** (`conclusion == 'success'`): checkout the exact `workflow_run.head_sha` → short SHA → Buildx → GCP auth via Workload Identity Federation → GAR login → `docker/build-push-action@v6` from the root `Dockerfile`, passing **`build-args`** for the four `VITE_*` values and `NODE_AUTH_TOKEN` as BuildKit secret `npm_token`, tagged with short SHA **and** branch. **deploy**: environment `production` on `main` else `staging` → namespace `sos-platform`/`sos-platform-staging` → GKE auth → `get-gke-credentials` → `helm upgrade --install --atomic --timeout 5m ./deploy/helm/app` → (main only) **Register in Platform Registry** → step summaries |
| `sonar-init.yml` | first push to `main` (`run_number == 1`) + `workflow_dispatch` | Idempotent: `GET /api/projects/search` (skip if present) → `POST /api/v2/projects` → `POST /api/projects/create` fallback |

Required secrets: `NODE_AUTH_TOKEN` (org, `read:packages`), `SONAR_TOKEN` + `SONAR_HOST_URL`
(org), `GCP_PLATFORM_TOOLS_WORKLOAD_IDENTITY_PROVIDER`, `REGISTRY_API_KEY` (repo). Sonar
project `traceboard` at `https://sonar.developer.gradera.ai`. All GCP values are
baked in at scaffold time, no GitHub Variables needed.

**Do not** convert the `workflow_run` trigger to a direct `push` trigger: the indirection
guarantees lint/typecheck/test/Sonar already passed on the exact commit being deployed. **Build
args are the only way configuration reaches the browser**, a staging-specific API URL means
per-branch `build-args`, i.e. two *different images from the same commit*. Be explicit about
that trade-off when proposing it.

**Runtime shape.** Stage 1 (`node:24-alpine`) installs with the BuildKit secret mounted as
`NODE_AUTH_TOKEN`, applies the `ARG`/`ENV` pairs and runs `pnpm build`; stage 2
(`nginx:1.28.3-alpine`) copies `dist/` + `docker/nginx.conf` and exposes 8080, **one process,
no Node**, so nginx answers `= /health` itself for the Kubernetes probes. It also sends
`no-store` for `= /index.html`, permissive CORS on both `remoteEntry.js` locations, both
`assets` locations (`/assets/` `immutable, max-age=31536000`) and the `/api/` demo-fixture
block, and `try_files $uri $uri/ /index.html` for deep links. The `/api/` headers carry
`always`, so a missing fixture returns a readable 404 rather than an opaque CORS error. Helm: 2 replicas, `ClusterIP` 8080, an `HTTPRoute` on
`external-http`/`shared-infra` for `app.example.com`,
`/health` probes, `env: {}` (SPA-F), and `runAsNonRoot: false` because `nginx:alpine` needs
root for its pid/temp paths.

---

## 17. The Platform Registry Contract

The shell does not hardcode this app: on boot it calls `GET /apps` and lazy-loads what it
finds. `build-deploy.yml` self-registers after every successful `main` deploy,
`POST https://gateway.example.com/platform-registry/apps/traceboard` with an `X-Registry-Key` header.

| Field | Value |
|---|---|
| `scope` / `displayName` | `traceboard` (the MF `name`) / `TraceBoard` |
| `remoteEntryUrl` | `https://app.example.com/traceboard/remoteEntry.js` |
| `standaloneUrl` | `https://app.example.com`: **specific to this template** |
| `appKind` | `"standalone-spa"`: tells the shell this app also owns a hostname |
| `exposes` | `{ "Console": "./Console" }` (SPA-B) |
| `hostShellRoute` | `/traceboard`: mirrors `assetPrefix`, the nginx aliases and `navHref()` |
| `version` / `status` | deployed short SHA / `"active"` |
| `navGroup` / `iconName` | `{ "label": "Applications", "order": 10 }` / `ShieldCheck` (must exist in `NAV_ICONS`) |

The registry is **CI-owned**: never hand-edit a production entry, the next `main` deploy
overwrites it; fix the `curl` payload instead. `catalog-info.yaml`'s `sos-platform/*`
annotations mirror these fields for Backstage discoverability only, but keep them in sync.
Renaming any of the values above after scaffold time means editing that POST body **by hand**;
it was templated once and is not re-derived. Registration runs only on `main`: removing that
`if:` would make staging and production fight over the same registry key.

---

## 18. Run Commands

```bash
pnpm install                 # requires NODE_AUTH_TOKEN with read:packages (@nmamidi1525 + @gradera)
pnpm dev                     # Rsbuild dev server, http://localhost:3100 (standalone mode)
pnpm build                   # production build → dist/
pnpm preview                 # serve the production build on :3100
pnpm typecheck               # tsc --noEmit
pnpm lint                    # eslint src --max-warnings 0
pnpm format                  # prettier --write "src/**/*.{ts,tsx,css}"
pnpm test / test:watch       # vitest run / watch
pnpm test:coverage           # lines 80 / functions 80 / branches 75 / statements 80
pnpm sonar:local-report      # bash scripts/sonar-local-report.sh
```

That is the complete script list, one build, one dev server, no second process and no
backend package. Local overrides go in `.env.local` (git-ignored), e.g.
`VITE_API_BASE_URL=http://localhost:4000`; restart `pnpm dev` afterwards, because the value is
inlined even in dev. Container smoke test:

```bash
export NODE_AUTH_TOKEN=<pat-with-read:packages>
docker build -t traceboard:local --secret id=npm_token,env=NODE_AUTH_TOKEN .
docker run --rm -p 8080:8080 traceboard:local
curl -s  localhost:8080/health          # {"status":"ok","service":"traceboard"}
curl -sI localhost:8080/remoteEntry.js  # 200 + Access-Control-Allow-Origin: *
```

---

## 19. Constraints & Boundaries

- **Scope**: a single-purpose SPA scaffolded from a Backstage template. Don't turn it into an
  MF *host*, don't add a second `exposes` entry, and don't add a server process to the runtime
  image, the static-image model is load-bearing for SPA-F and the `/health` design.
- **Do not modify** the workflows without understanding the `workflow_run` chain in §16; **do
  not hand-edit** the Platform Registry (§17); **do not** call OpenFGA from browser code
  (SPA-I); **do not** add a `VITE_*` to Helm values and claim it configures the app (SPA-F).
- **Secrets**: never commit `SONAR_TOKEN`, `REGISTRY_API_KEY` or GCP service-account keys.
  Auth0 domain/client ID/audience are **public SPA identifiers**, compiled into the bundle by
  design, but review them per environment.
- **Auth0 callback URLs**: `https://app.example.com` **and**
  `http://localhost:3100` must both be Allowed Callback URLs / Logout
  URLs / Web Origins, or login breaks in one of the two places.
- **Nunjucks/Jinja awareness**: every skeleton file may contain
  `${{ values.someKey }}` substitutions or
  `{% if values.someFlag %}...{% endif %}` markers; new workflow YAML must
  fence GitHub Actions' own `${{ }}` syntax in
  `{% raw %}` … `{% endraw %}`: SPA-J.
- **Git**: don't commit, push or open pull requests on the developer's behalf unless asked.
- **ReBAC**: only touch `src/permissions/` when `False` is `true`. If the
  generated repo has no `src/permissions/`, ask before adding permission-gated UI.

---

## 20. Error Recovery

| Symptom | Likely cause | Recovery |
|---|---|---|
| Shell renders a blank area; `loadRemote()` resolves to nothing, no error thrown | `exposes` key doesn't match the registry `exposes` JSON or `sos-platform/mfe-expose-entry` (SPA-B) | Diff all three against SPA-B (rsbuild key and registry JSON *value* carry `./`; registry JSON *key* and the annotation don't), then redeploy, the registry only updates on the next successful `main` deploy. |
| Blank remote **with** a console error mentioning `loadShareSync` / **RUNTIME-006** | `eager: true` removed from a shared dep the exposed entry imports at top level (SPA-C) | Restore `eager: true` in `shared` and rebuild. Don't "fix" it by deleting the top-level import, the eager flag is the intended solution. |
| Chunks 404 (`/assets/*.js` or `/traceboard/assets/*.js`) in production but fine in `pnpm dev`, or the reverse | `assetPrefix` collapsed to one value, or an nginx alias location deleted (SPA-D) | Restore `isProd ? '/traceboard/' : 'auto'` **and** both location pairs; verify with `curl -sI https://app.example.com/traceboard/assets/<chunk>.js`. |
| `Access to script at '…/remoteEntry.js' from origin '<shell origin>' blocked by CORS policy` | The `remoteEntry.js` or `/assets/` location lost `Access-Control-Allow-Origin`, or an upstream proxy strips it | Restore `add_header Access-Control-Allow-Origin *;` on **both** `remoteEntry.js` and both `assets` locations, including the `OPTIONS` 204 branch, the shell loads the module graph cross-origin. |
| `You cannot render a <Router> inside another <Router>`: only when embedded | Something in the embedded tree mounted `RouterProvider`, usually an accidental import of `App.tsx`, `AppLayout.tsx` or `browserRouter.tsx` (SPA-A) | Remove the import; embedded mode uses `EmbeddedRoutes` only, and the shell owns the router. |
| Theme flickers, `data-theme` flips back, dark mode half-applies inside the shell | A second `ThemeProvider` in the embedded tree fighting the shell's over `<html>` and `traceboard-theme` (SPA-A) | Delete it; read/write theme via `useShellApi().theme` / `.setTheme()` so one owner remains. |
| Shell language switcher changes the shell's strings but not this app's, or `useLocalizationContext()` is `undefined` | A second `LocalizationProvider` instead of `MicroAppNamespaceProvider`, or `/i18n` lost its singleton/eager share (SPA-A / SPA-C) | Use `MicroAppNamespaceProvider` in the MF entry; confirm `/i18n` and `/shell` are `singleton: true, eager: true`. |
| A string renders as a raw key, or stays English in Spanish | Key added to only one catalog, or `t()` called with the wrong domain (SPA-E) | Add it to both `public/locales/{en,es}/traceboard.json`; call `useTranslations(I18N_DOMAIN)`. |
| Every API call 401s in the browser though curl with a token works | The token resolver was never registered for this mode, or code called `fetch` directly (SPA-H) | Confirm `AuthenticatedApp.tsx` still calls `setAccessTokenResolver(getAccessToken)` (standalone) or that the host's resolver is registered (embedded); replace direct `fetch` with `api.*`. |
| `import.meta.env.VITE_X` is `undefined` in the deployed bundle, **or** `--set env.VITE_API_BASE_URL=…` had no effect | Build-time config added in only some of its six places, or treated as runtime config (SPA-F) | Walk the six-place checklist, change the source (`.env.production` default or the `build-args` line), push, let CI build a **new image** and deploy that tag, redeploying the existing tag changes nothing. |
| Users see the previous bundle after a deploy | `index.html` was cached, a CDN or the Gateway is overriding nginx's `no-store` | Confirm `= /index.html` still sets `no-cache, no-store, must-revalidate` and nothing upstream caches HTML. Hashed `/assets/` files are correctly `immutable`: never make those no-cache. |
| Auth0 shows `Callback URL mismatch` / origin not allowed | The origin in use (new hostname, preview env, or `http://localhost:3100` after a port change) isn't in the Auth0 allow-lists | Add the exact origin (scheme + host + port, no trailing slash) in the Auth0 Dashboard; if `devServerPort` changed, update `rsbuild.config.ts`, the allow-list and the docs together. |
| A component throws under `vitest`, or breaks in `pnpm dev` but works in the shell | Code reads `ShellApiContext` directly, so there's no stub fallback (SPA-G) | Replace `useContext(ShellApiContext)` with `useShellApi()`. |
| A permission-gated action succeeds although the UI said `false` | The backing REST API has no server-side check, the client check was the only gate (SPA-I) | Add the equivalent OpenFGA-backed check in the API service before the mutation; the client check stays UX-only. |
| A new workflow breaks scaffold generation, or `${{ github.* }}` renders as literal text | Actions syntax wasn't fenced in `{% raw %}` … `{% endraw %}` (SPA-J) | Wrap the block; copy the fencing in `ci.yml` / `build-deploy.yml`. |
| `pnpm install` 401s from GitHub Packages; or Helm rolls back with `--atomic` and failing probes | Token lacks `read:packages` / isn't exported; or the container isn't answering `/health` on 8080 (broken `docker/nginx.conf`) | `export NODE_AUTH_TOKEN=<pat>` locally and confirm the org secret reaches the CI step. For probes, `docker run` the image and `curl localhost:8080/health`: nginx answers directly, there is no app server behind it. |

---

*Companion file: `AGENTS.md` (repo root). Companion agents: `.github/agents/spa-developer.agent.md`, `.github/agents/spa-shell-contract-reviewer.agent.md`. Companion skills: `.github/skills/spa-api-integration/SKILL.md`, `.github/skills/spa-i18n-and-permissions/SKILL.md`. Prompts: `.github/prompts/react-spa.prompt.md` (`/react-spa`), `.github/prompts/storybook-ui.prompt.md` (`/storybook-ui`).*
