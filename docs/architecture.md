# Architecture

## The Two Render Modes

Everything below follows from one fact: the same bundle runs in two places, and the two places disagree about who owns the page.

| | standalone | embedded |
|---|---|---|
| Entry | `src/bootstrap.tsx` (via `main.tsx`) | `src/Console.tsx` |
| Reached via | `https://app.example.com/` | Global Shell route `/traceboard` |
| Chrome (TopBar + Sidebar) | this app, `layout/AppLayout.tsx` renders `ShellLayout` | the shell |
| Theme | this app, `ThemeProvider` | the shell |
| Locale state | this app, `LocalizationProvider` | the shell; this app registers a namespace into it |
| Router | this app, `RouterProvider` + `createBrowserRouter` | the shell; this app renders descendant `<Routes>` |
| Auth0 session | this app, `Auth0ShellProvider` | the shell |
| Route table | `src/routes/browserRouter.tsx` | `src/routes/index.tsx` (`EmbeddedRoutes`) |
| `ShellApi` | `createShellApiStub(profile)` | the host's real `ShellApi`, passed as a prop |

### Provider stacks side by side

```
STANDALONE  (bootstrap.tsx)              EMBEDDED  (Console.tsx)
────────────────────────────             ──────────────────────────────────────────
React.StrictMode                         ErrorBoundary
└ ErrorBoundary                          └ MicroAppNamespaceProvider   ← registers this
  └ Auth0ShellProvider     ← this app      │   app's i18n domain into the HOST's
    └ AuthenticatedApp                     │   LocalizationProvider
      └ ShellApiContext.Provider           └ ShellApiContext.Provider  ← host's real
        │   (stub from Auth0 profile)        │   ShellApi, forwarded
        └ App                                └ QueryClientProvider
          ├ ThemeProvider        ← this app    ├ NavRegistrar → registerNavGroups()
          ├ LocalizationProvider ← this app    └ EmbeddedRoutes → pages/
          └ QueryClientProvider
            └ RouterProvider     ← this app  NOT mounted here, deliberately:
              └ AppLayout(ShellLayout)         ✘ ThemeProvider
                └ Outlet → pages/              ✘ LocalizationProvider
                                               ✘ RouterProvider
                                               ✘ ShellLayout
```

**Why the embedded entry mounts none of those four.** The shell already mounts each one, and `@gradera/platform-sdk` is a Module Federation singleton, so a second instance is not an isolated copy, it is a second consumer of the same module-level state:

- A second `ThemeProvider` fights over `data-theme` on `<html>`; last writer wins and the theme toggle looks broken somewhere.
- A second `LocalizationProvider` creates a disconnected locale state, so the shell's `LanguageSwitcher` stops affecting this app.
- A second `RouterProvider` **throws**: React Router v7 rejects nesting one.
- A second `ShellLayout` nests two TopBars and two Sidebars.

`QueryClientProvider` is the exception: both modes mount it, and because `@tanstack/react-query` is a singleton both point at the same module-scope `queryClient`.

---

## Platform Registry & Self-Registration

The global shell hardcodes no remote URLs. It discovers apps at runtime via the **Platform Registry**: a Fastify API backed by a Kubernetes ConfigMap in the same cluster.

**1. CI self-registration (automatic)**: after every successful Helm deploy on `main`, `build-deploy.yml` calls `POST /apps/traceboard` with the full entry payload. This upserts the ConfigMap entry so the shell picks it up on the next page load; the registration is always in sync with the running version.

**2. Catalog metadata**: `catalog-info.yaml` carries `sos-platform/*` annotations mirroring the registry schema (`app-kind`, `standalone-url`, `remote-entry-url`, `mfe-scope`, `mfe-expose-entry`, `host-shell-route`, `nav-group-label`, `nav-group-order`). These power Backstage dependency graphs; the live routing truth is always the registry ConfigMap.

**Registry entry managed by this app:**

```json
{
  "scope":          "traceboard",
  "displayName":    "TraceBoard",
  "remoteEntryUrl": "https://app.example.com/traceboard/remoteEntry.js",
  "standaloneUrl":  "https://app.example.com",
  "appKind":        "standalone-spa",
  "exposes":        { "Console": "./Console" },
  "hostShellRoute": "/traceboard",
  "status":         "active",
  "navGroup":       { "label": "Applications", "order": 10 },
  "iconName":       "ShieldCheck"
}
```

`standaloneUrl` and `appKind` are what distinguish this from a shell-only micro-app remote.

---

## Module Federation

`rsbuild.config.ts` configures this app as a remote with exactly one exposed surface:

```ts
pluginModuleFederation({
  name: 'traceboard',
  filename: 'remoteEntry.js',
  exposes: {
    './Console': './src/Console.tsx',
  },
  shared: { /* see table below */ },
  dts: false,
})
```

### Shared dependencies

| Package | Settings | Why |
|---|---|---|
| `react`, `react-dom` | `singleton`, `eager`, `^19.0.0` | One React instance in the browser |
| `react-router` | `singleton`, `eager`, `^7.0.0` | One router. Without `eager`, MF calls `loadShareSync` before an async boundary exists → **RUNTIME-006** blank remote |
| `@gradera/platform-sdk` | `singleton`, `^1.2.3` | Root package |
| `@gradera/platform-sdk/i18n` | `singleton`, `eager`, `^1.2.3` | Sub-paths are **separate modules** to the MF runtime. `/i18n` carries `LocalizationContext`; two copies means `MicroAppNamespaceProvider` sees a different context object than the shell's provider and `useLocalizationContext()` is `undefined` |
| `@gradera/platform-sdk/shell` | `singleton`, `eager`, `^1.2.3` | `ShellLayout`, `ThemeProvider`, `ShellApi` |
| `@auth0/auth0-react` | `singleton`, `^2.2.4` | Embedded, the shell's `Auth0Provider` context is reused |
| `@tanstack/react-query` | `singleton`, `^5.0.0` | One cache when embedded alongside other remotes |

Never bump a major on any of these without coordinating with the `global-shell` team.

### The exposes contract

Three files must agree. A mismatch (especially a misplaced `./`) is a **silent runtime failure**: `loadRemote()` resolves to nothing and the shell renders a blank panel, with no error at build time.

| File | Field | Value |
|---|---|---|
| `rsbuild.config.ts` | `exposes` key | `'./Console'`: **with** `./` |
| `.github/workflows/build-deploy.yml` | payload `exposes` value | `"./Console"`: with `./` |
| `.github/workflows/build-deploy.yml` | payload `exposes` key | `"Console"`: **without** `./` |
| `catalog-info.yaml` | `sos-platform/mfe-expose-entry` | `Console`: without `./` |

### `assetPrefix`

`'auto'` in development, `'/traceboard/'` in production.

`'auto'` derives the chunk base URL from `document.currentScript.src`, so dev chunks resolve against `localhost:3100` whichever port the shell runs on. In production the bundle requests `/traceboard/assets/…`, and `docker/nginx.conf` aliases both `/traceboard/assets/` and `/traceboard/remoteEntry.js` back onto the same files so a browser sitting at `https://app.example.com/` gets them too. Collapsing `assetPrefix` to one value, or deleting either alias block, 404s the chunks in exactly one of the two modes.

---

## Static Single-Process Container

The production image is `nginx:1.28.3-alpine` serving `dist/`. **No Node process, no BFF, no entrypoint script**: one process, port 8080.

```
Container (port 8080)
│
└── nginx, the ONLY process
      ├── /                                       → index.html + SPA history fallback
      ├── /index.html                             → no-store
      ├── /remoteEntry.js                         → CORS, no-store
      ├── /traceboard/remoteEntry.js → alias, CORS, no-store
      ├── /assets/*                               → CORS + immutable (1 year)
      ├── /traceboard/assets/*   → alias, CORS + immutable
      └── /health  → return 200 '{"status":"ok","service":"traceboard"}'
```

Two things follow, and both matter:

1. **`/health` is answered by nginx itself.** There is no backend process for the Kubernetes probes to wait on, so pods go Ready as soon as nginx binds the port.
2. **There is no runtime configuration.** A static image has no process that could read an env var and hand it to the browser. Every browser-visible value is compiled into the JS bundle by `pnpm build` *inside* `docker build`. `deploy/helm/app/values.yaml` ships `env: {}` saying exactly this, and `helm upgrade --set env.VITE_API_BASE_URL=…` does nothing. See [Configuration](configuration.md).

---

## Data Layer: TanStack Query over `httpClient`

No backend lives in this repo. The browser calls `` directly.

```
Component
  └ useApiQuery(['orders'], '/orders')      ← src/api/useApiQuery.ts
      └ useQuery (TanStack Query v5)        ← cache, retry, staleTime
          └ api.get('/orders')              ← src/api/httpClient.ts
              ├ base URL from VITE_API_BASE_URL (baked in at build time)
              ├ Authorization: Bearer <fresh Auth0 access token>
              ├ JSON serialisation + searchParams
              └ throws ApiError(status, statusText, body) on non-2xx
```

**`src/api/httpClient.ts`** owns base-URL resolution, the Bearer token, body serialisation, query-string building, response parsing and error shaping, and exports `api.get/post/put/patch/delete`. The token resolver is registered exactly once, by whichever entry owns the session, `AuthenticatedApp.tsx` calls `setAccessTokenResolver(getAccessToken)` standalone; the host shell's resolver is used embedded. Never call `fetch` directly from a component: it skips all of the above and will 401 in production while passing its test.

**`src/api/queryClient.ts`** creates one `QueryClient` at module scope, `staleTime` 30 s, `gcTime` 5 min, no refetch on window focus, mutations never retried, and a retry predicate that keys off `ApiError.status` so a **4xx is never retried** (the request itself is wrong; retrying burns quota and delays the error). 5xx and network errors retry twice with exponential backoff capped at 8 s.

**`src/api/useApiQuery.ts`** exports `useApiQuery` and `useApiMutation`. Prefer them over a bare `useQuery` so auth, base URL, parsing and `ApiError` shaping stay in one place, and so the retry policy actually receives an `ApiError`.

---

## ShellApi

`src/shell-api.ts` exports:

- `ShellApiContext`: React context carrying the `ShellApi` instance.
- `useShellApi()`: the hook every component uses.
- `createShellApiStub(profile?)`: a working `ShellApi` with no host shell.

Two producers fill the context: `Console.tsx` forwards the host's real `ShellApi` when embedded; `AuthenticatedApp.tsx` builds a stub from the Auth0 profile when standalone.

The stub is not test scaffolding, it is what makes standalone a real production mode:

| Member | Stub behaviour |
|---|---|
| `theme` / `setTheme` | `localStorage` under `traceboard-theme`: the same key the Global Shell uses, so the preference survives moving between modes |
| `navigate(path)` | `window.history.pushState` |
| `profile` | the Auth0 user when provided; `undefined` in tests |
| `registerNavGroups` | no-op, standalone renders its own sidebar from `NAV_ITEMS` |
| `setNotificationCount` | no-op, logged to console |

Always call `useShellApi()`; never read `ShellApiContext` directly. The hook's `?? createShellApiStub()` fallback is what lets any component render in a unit test with no provider, and standalone before Auth0 resolves a profile.

---

## i18n

`public/locales/en/traceboard.json` and `public/locales/es/traceboard.json` hold the translation keys. They are **statically imported** in both entries, never fetched at runtime, because when embedded this app is served from a different origin than the shell.

| Mode | Provider | What it does |
|---|---|---|
| standalone | `LocalizationProvider` (in `App.tsx`) | Owns locale state outright, `defaultLocale` `en`, `supportedLocales` `['en','es']`, seed messages, `loadLocale`, `persistLocale` |
| embedded | `MicroAppNamespaceProvider` (in `Console.tsx`) | Registers the `traceboard` domain into the **host's existing** `LocalizationProvider` |

`MicroAppNamespaceProvider` is why switching language in the shell's `LanguageSwitcher` updates every remote at once, they share one i18n context, which only works because `@gradera/platform-sdk/i18n` is a singleton.

Everything resolves through `useTranslations(I18N_DOMAIN)`. **Zero hardcoded UI strings**: every new key goes into both catalogs in the same change, or one locale renders a raw key. To add a language, add a locale folder and extend the `CATALOGS` map in **both** `App.tsx` and `Console.tsx`.

---

## Manifest-driven UI composition

Pages are **declared, not hand-written**. `src/app.manifest.json` is the single source of truth for what pages exist and what is on them; routes, navigation and markup are all derived from it. See [UI Agent](ui-agent.md) for the block vocabulary, the agent workflow and the verification gate.

```
src/app.manifest.json           ← declares pages[]
  ├ src/navigation.ts           PAGES / NAV_ITEMS            (derived)
  │   ├ src/routes/browserRouter.tsx   standalone routes     (derived)
  │   └ src/routes/index.tsx           embedded routes       (derived)
  └ src/manifest/PageRenderer.tsx  page → PageHeader + layout grid + regions
      └ src/manifest/blocks.tsx    block → a component from src/components/ui
          └ src/styles/tokens.css  the only source of colour, radius, shadow, spacing
```

Two problems drove it.

**One page, two render modes.** Under the old rule a page meant four edits (a component, a `NAV_ITEMS` entry and a route in *each* of the two route tables) and forgetting one table shipped a page that existed standalone but 404'd embedded, with nothing in CI to notice. Both tables now map the same `PAGES` array, so the failure mode is structurally impossible rather than merely discouraged.

**Generated UI has to be reproducible.** The `@ui-composer` Copilot agent (`.github/agents/ui-composer.agent.md`) composes pages from natural language, and it edits exactly one file: `src/app.manifest.json`. It never writes TSX and never emits a `className`, a colour or a spacing value. Every visual decision lives in `src/components/ui/` and `src/styles/tokens.css`, so the same request produces the same JSON and therefore byte-identical markup, the property `src/manifest/determinism.test.tsx` asserts by rendering every page four times and diffing the markup strings.

| File | Role |
|---|---|
| `src/app.manifest.json` | The declaration. The only file the agent writes |
| `src/manifest/schema/app.schema.json` | Draft-07 schema the manifest must satisfy. `additionalProperties: false` throughout, so a `className` is not rejected, it is unrepresentable |
| `src/manifest/types.ts` | TypeScript mirror of the schema; exports `BLOCK_TYPES` for the parity check |
| `src/manifest/PageRenderer.tsx` | Page → React. Static `REGION_CLASS` / `GRID_CLASS` maps, because Tailwind cannot see computed class names |
| `src/manifest/blocks.tsx` | Block dispatch, the only place a block becomes React |
| `src/manifest/bespokePages.ts` | `BESPOKE_PAGES`: the eject hatch for pages that outgrow the vocabulary |
| `src/components/ui/` | The design system: `Icon` (and `ICON_REGISTRY`), `Button`, `Surface`, `AppCard`, `CardGrid`, `Field`, `AppForm`, `DataTable`, `PageHeader`, `EmptyState` |
| `src/styles/tokens.css` | CSS variables. Swapping this file adopts a customer's design system with no component change |
| `src/api/api-catalog.json` | Endpoint registry, id → path/method/shape. Bindings reference an **id**, never a URL |
| `public/api/*.json` | Fixtures the catalog points at, so `pnpm demo` runs with no backend |

A page object carries `id`, `route`, `title` and `iconName`, then **either** a `layout` (`stack` or one of three two-column splits, whose regions hold `cardGrid` / `form` / `table` / `section` blocks) **or** a `component` naming a hand-written page registered in `bespokePages.ts`: `SettingsPage` is the worked example. Either way the page keeps its route in both modes, its sidebar entry and its icon.

`scripts/ui-verify.mjs` (`pnpm ui:verify`, and a required step in `ci.yml`) is what makes this a guarantee rather than a convention: it validates the manifest against the schema, rejects unknown icon names, endpoint ids and unregistered bespoke components, fails any raw Tailwind colour or inline style outside the UI kit, checks that schema, `types.ts` and `blocks.tsx` agree on the block types, and warns when manifest strings are missing from the locale catalogs, which `scripts/ui-i18n-sync.mjs` (`pnpm ui:i18n-sync`) then fixes.

---

## Navigation

`src/navigation.ts` is the single source of truth for the sidebar, and it is **derived from the manifest**: never hand-maintained:

```ts
export const PAGES: readonly PageSpec[] = APP_MANIFEST.pages;

export const NAV_ITEMS = PAGES.filter((page) => page.showInNav !== false).map((page) => ({
  id: page.id, label: page.title, path: page.route, iconName: page.iconName,
}));
```

Items carry the page's `title` as their label and its app-relative `route` as their path. Two helpers reconcile the modes:

- `navHref(path, embedded)`: returns `path` unchanged standalone; prefixes `HOST_SHELL_ROUTE` (`/traceboard`) when embedded, mapping `/` to the bare prefix.
- `isNavItemActive(path, pathname, embedded)`: exact match for the index route, prefix match otherwise, so a nested detail page keeps its parent highlighted.

Standalone, `layout/AppLayout.tsx` maps `NAV_ITEMS` through `mapShellNavGroupsToSidebar` and hands them to `ShellLayout`. Embedded, `NavRegistrar` inside `Console.tsx` calls `shellApi.registerNavGroups('traceboard', […])` with the same items (resolving the group label through `useTranslations(I18N_DOMAIN)`, since the host cannot resolve this app's i18n keys) re-running on locale change so the sidebar re-labels in place, and deregistering with an empty array on unmount.

Adding a page is therefore **one edit**: a page object in `src/app.manifest.json`. The nav entry, the standalone route and the embedded route all follow. Never hand-edit `navigation.ts` or either route table, if a route seems missing, the page object is wrong; the derivation is not. Page titles are lifted into the locale catalogs by `pnpm ui:i18n-sync`.
