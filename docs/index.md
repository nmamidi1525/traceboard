# traceboard

**TraceBoard**: standalone React 19 SPA, also embeddable in the Platform Global Shell as a Module Federation remote.

> TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed

This app runs on its **own hostname** at `https://app.example.com` with its own chrome, theme, router and Auth0 login. It **also** publishes a Module Federation `remoteEntry.js`, so the **Platform Global Shell** can discover it through the **Platform Registry** and mount it in-place at `/traceboard`: no iframe, no shell rebuild.

There is **no BFF in this repository**. The browser calls the backend REST API at `` directly, through the typed client in `src/api/httpClient.ts`.

---

## Two Render Modes

| Mode | Entry | Who owns chrome / theme / locale / router / auth |
|---|---|---|
| **standalone** | `src/main.tsx` → `src/bootstrap.tsx` → `AuthenticatedApp.tsx` → `App.tsx` | **this app**: `ShellLayout`, `ThemeProvider`, `LocalizationProvider`, `RouterProvider`, `Auth0ShellProvider` |
| **embedded** | `src/Console.tsx` (the MF exposed surface) | **the Global Shell**: this app mounts none of the four |

Both modes render the same `src/pages/`, the same `NAV_ITEMS` from `src/navigation.ts`, and the same i18n catalogs. Never branch on "am I embedded?" inside a page, the difference belongs in the provider stack.

---

## How It Connects to the Shell

The global shell does **not** hardcode this app's URL. It discovers all remotes at boot by fetching a live manifest from the **Platform Registry**. This repo's CI registers itself into that manifest after every successful production deploy.

**Boot flow:**

```
Shell boots
  → GET https://gateway.example.com/platform-registry/apps
  ← { "apps": [{ "scope": "traceboard",
                 "appKind": "standalone-spa",
                 "standaloneUrl": "https://app.example.com",
                 "remoteEntryUrl": "https://app.example.com/traceboard/remoteEntry.js", ... }] }
  → registerRemotes([{ name: "traceboard", entry: remoteEntryUrl }])
  → React.lazy(() => loadRemote("traceboard/Console"))
  → Route created at "/traceboard"
  → Sidebar nav item added under "Applications" (order: 10)
```

**Self-registration (CI-driven):**

After every successful `helm upgrade` on `main`, `build-deploy.yml` calls:

```bash
curl -sf -X POST \
  -H "X-Registry-Key: ${REGISTRY_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
    "scope":          "traceboard",
    "displayName":    "TraceBoard",
    "remoteEntryUrl": "https://app.example.com/traceboard/remoteEntry.js",
    "standaloneUrl":  "https://app.example.com",
    "appKind":        "standalone-spa",
    "exposes":        { "Console": "./Console" },
    "hostShellRoute": "/traceboard",
    "version":        "<git-sha>",
    "status":         "active",
    "navGroup":       { "label": "Applications", "order": 10 },
    "iconName":       "ShieldCheck"
  }' \
  "https://gateway.example.com/platform-registry/apps/traceboard"
```

`standaloneUrl` and `appKind` tell the shell this app is also directly reachable, so it can offer an "open in new tab" affordance rather than treating it as shell-only.

The global shell picks up the entry on the **next page load**: no shell redeploy needed.

---

## Repository Structure

```
traceboard/
├── src/
│   ├── main.tsx                            # → imports ./bootstrap
│   ├── bootstrap.tsx                       # STANDALONE entry, Auth0ShellProvider
│   ├── AuthenticatedApp.tsx                # Auth0 profile → ShellApi stub + token resolver
│   ├── App.tsx                             # Standalone providers: Theme + Localization + Query
│   ├── Console.tsx    # MF-exposed EMBEDDED entry (ShellApi prop)
│   ├── shell-api.ts                        # ShellApiContext, useShellApi(), stub
│   ├── app.manifest.json                   # PAGES, the source of truth; the only file @ui-composer edits
│   ├── navigation.ts                       # NAV_ITEMS, HOST_SHELL_ROUTE, I18N_DOMAIN, DERIVED from the manifest
│   ├── manifest/                           # schema/app.schema.json, types.ts, PageRenderer.tsx,
│   │                                       #   blocks.tsx, bespokePages.ts, determinism.test.tsx
│   ├── components/ui/                      # THE design system, Icon (ICON_REGISTRY), Button, Surface,
│   │                                       #   AppCard, CardGrid, Field, AppForm, DataTable,
│   │                                       #   PageHeader, EmptyState. All styling lives here
│   ├── styles/tokens.css                   # CSS variables, swap to adopt a customer design system
│   ├── api/                                # httpClient.ts, queryClient.ts, useApiQuery.ts,
│   │                                       #   api-catalog.json + apiCatalog.ts (endpoint registry)
│   ├── routes/browserRouter.tsx            # createBrowserRouter, standalone only, DERIVED
│   ├── routes/index.tsx                    # EmbeddedRoutes, no RouterProvider, DERIVED
│   ├── layout/                             # AppLayout, navIcons, ErrorBoundary, LoadingSpinner
│   └── pages/                              # SettingsPage (ejected page), NotFoundPage, BOTH modes
├── public/api/                             # JSON fixtures the api-catalog points at (`pnpm demo`)
├── public/locales/                         # i18n catalogs (EN + ES), statically imported
│   ├── en/traceboard.json
│   └── es/traceboard.json
├── scripts/ui-verify.mjs                   # Design-system gate, `pnpm ui:verify`, also runs in CI
├── scripts/ui-i18n-sync.mjs                # Manifest strings → locale catalogs, `pnpm ui:i18n-sync`
├── docker/nginx.conf                       # Static SPA: CORS, /health, dual-prefix serving
├── Dockerfile                              # node:24-alpine builder → nginx:1.28.3-alpine
├── deploy/helm/app/                        # Helm chart for GKE (env: {}, build-time config only)
├── catalog-info.yaml                       # Backstage entry + sos-platform/* annotations
└── .github/workflows/                      # ci.yml, build-deploy.yml, sonar-init.yml
```

Pages are composed, not hand-written: one object in `src/app.manifest.json` yields a route in
both render modes, a sidebar entry and an icon. See [UI Agent](ui-agent.md).

---

## Local Development

```bash
# 1. Authenticate to GitHub Packages
export NODE_AUTH_TOKEN=<your-pat>

# 2. Install dependencies
pnpm install

# 3. Start the dev server: standalone mode, full chrome
pnpm dev
# → http://localhost:3100
```

One process, one port. There is no BFF to start alongside it.

`Auth0ShellProvider` handles the login redirect locally exactly as it does in production, so add `http://localhost:3100` to the Auth0 application's Allowed Callback / Logout / Web Origin URLs.

Local overrides go in `.env.local` (git-ignored):

```env
VITE_API_BASE_URL=http://localhost:4000
```

Restart `pnpm dev` afterwards, the value is inlined into the bundle even in development. See [Configuration](configuration.md).

To exercise the **embedded** path, run the Global Shell locally and point its registry entry at `http://localhost:3100/remoteEntry.js`. The dev server sets `cors: true` so a shell on a different port can load it.

---

## Available Commands

| Command | Description |
|---|---|
| `pnpm dev` | Rsbuild dev server on `http://localhost:3100` (standalone mode) |
| `pnpm demo` | The same dev server with `VITE_API_BASE_URL` pointed at itself, so the fixtures in `public/api/` answer the manifest's bindings with no backend running |
| `pnpm ui:verify` | Design-system gate, manifest schema, icon/endpoint references, styling, block parity, i18n coverage. Also runs in CI. See [UI Agent](ui-agent.md) |
| `pnpm ui:i18n-sync` | Lift manifest strings into the locale catalogs (`--check` to verify only) |
| `pnpm build` | Production build → `dist/` |
| `pnpm preview` | Serve the production build on `3100` |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | `eslint src --max-warnings 0` |
| `pnpm format` | `prettier --write "src/**/*.{ts,tsx,css}"` |
| `pnpm test` | Run unit tests once (`vitest run`) |
| `pnpm test:watch` | Unit tests in watch mode |
| `pnpm test:coverage` | Unit tests with v8 coverage, thresholds: lines 80 / functions 80 / branches 75 / statements 80 |
| `pnpm sonar:local-report` | Local SonarQube analysis via `scripts/sonar-local-report.sh` |

That is the complete script list, one build, one dev server.
