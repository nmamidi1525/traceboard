# Configuration

## Environment Variables

> **Everything here is resolved at BUILD time. This repository has no runtime configuration.**
>
> The production image is `nginx:1.28.3-alpine` serving a directory of static files. There is no Node process, no BFF, nothing that could read an environment variable and hand it to the browser. Every browser-visible value is inlined into the JS bundle by `pnpm build`, which runs *inside* `docker build`.
>
> - **`helm upgrade --set env.VITE_API_BASE_URL=…` does nothing.** The chart renders the variable into the pod spec and no code ever reads it. `deploy/helm/app/values.yaml` ships `env: {}` with a comment saying so.
> - Changing the API URL, the Auth0 tenant or the Permissions API URL means **rebuilding the image** with the matching `--build-arg`.
> - Even locally the value is inlined, so restart `pnpm dev` after editing `.env.local`.

| Variable | Resolved at | Description | Value in this repo |
|---|---|---|---|
| `VITE_API_BASE_URL` | Build time | Backend REST API base URL used by `src/api/httpClient.ts`. Trailing slash is stripped. | `` |
| `VITE_AUTH0_DOMAIN` | Build time | Auth0 tenant domain for standalone login. Ignored when embedded, the shell owns the session. | `` |
| `VITE_AUTH0_CLIENT_ID` | Build time | Auth0 SPA client ID for standalone login. | `` |
| `VITE_AUTH0_AUDIENCE` | Build time | Auth0 API Identifier requested for the access token; backend APIs validate it. | `` |
| `VITE_PERMISSIONS_API_URL` | Build time | Base URL of the Permissions API proxy used by `src/permissions/fgaClient.ts`. Present only when ReBAC is enabled (this repo: `False`). | `` |

Auth0 client IDs and domains are public values for a SPA, not secrets, baking them into the bundle is expected.

### Env file precedence

```
.env.local        ← local overrides, git-ignored
.env.production   ← baked in by pnpm build during docker build
.env.development  ← used by pnpm dev
```

Docker `--build-arg` values become `ENV` in the builder stage and win over `.env.production`, because `rsbuild.config.ts` reads `env['VITE_…'] ?? '<scaffolded default>'` through `loadEnv`.

Create `.env.local` to override locally:

```env
VITE_API_BASE_URL=http://localhost:4000
```

### Adding a new `VITE_*` value: six places

Miss one and the value is `undefined` in exactly one environment:

| # | File | What to add |
|---|---|---|
| 1 | `.env.development` | `VITE_MY_VALUE=<dev default>` |
| 2 | `.env.production` | `VITE_MY_VALUE=<prod default>` |
| 3 | `rsbuild.config.ts` → `source.define` | `'import.meta.env.VITE_MY_VALUE': JSON.stringify(env['VITE_MY_VALUE'] ?? '<fallback>')` |
| 4 | `src/vite-env.d.ts` → `ImportMetaEnv` | `readonly VITE_MY_VALUE: string;` |
| 5 | `Dockerfile` | an `ARG` / `ENV` pair **before** `RUN pnpm build` |
| 6 | `.github/workflows/build-deploy.yml` | a line in the `build-args:` block |

If a value must vary per environment *without* a rebuild, it does not fit the static-image model, escalate rather than reintroducing a runtime server.

### Test-time values

`vitest.config.ts` supplies its own `define` block (`http://api.test`, `http://permissions.test`) so modules that read `import.meta.env` at module-evaluation time (`httpClient.ts`, `fgaClient.ts`) do not throw when no `.env` file is present during a CI test run.

---

## GitHub Secrets

Set at the **GitHub organisation** level unless noted. Every workflow in this repository reads from these names.

| Name | Scope | Description |
|---|---|---|
| `NODE_AUTH_TOKEN` | Org | GitHub PAT with `read:packages`. Used by `pnpm install` and as a Docker BuildKit secret (`id=npm_token`) to pull `@nmamidi1525/*` and `@gradera/*` packages during the image build. Never lands in an image layer. |
| `GCP_PLATFORM_TOOLS_WORKLOAD_IDENTITY_PROVIDER` | Org | Full Workload Identity Federation provider resource name. Both the build and deploy jobs authenticate with it, keyless, no service-account JSON anywhere. |
| `REGISTRY_API_KEY` | Repo | Platform Registry API key, sent as `X-Registry-Key`. Must match the value in the `platform-registry-key` Kubernetes Secret in the registry namespace. Authenticates the `POST /apps/traceboard` self-registration call. |
| `SONAR_TOKEN` | Org | SonarQube user token with **Execute Analysis** and **Create Projects** permissions. |
| `SONAR_HOST_URL` | Org | `https://sonar.developer.gradera.ai`: shared across all sos-platform repos. |

All other values (GCP project, GAR repo, GKE cluster, service account, namespaces, hostname, Auth0, API base URL) are baked in at scaffold time. No GitHub Variables are required.

`GITHUB_TOKEN` is provided automatically by GitHub Actions and does not need to be configured.

---

## SonarQube

| Property | Value |
|---|---|
| Project key | `traceboard` |
| Project name | `TraceBoard` |
| Host | `https://sonar.developer.gradera.ai` |
| Sources | `src/` |
| Exclusions | `src/main.tsx`, `src/bootstrap.tsx`, all `*.test.*` / `*.spec.*` |
| Coverage | `coverage/lcov.info` |

[Open SonarQube dashboard](https://sonar.developer.gradera.ai/dashboard?id=traceboard)

---

## Platform Registry Parameters

Set at scaffold time and baked into `build-deploy.yml`. They control how this app registers itself with the global shell.

| Parameter | Value | Description |
|---|---|---|
| `registryUrl` | `https://gateway.example.com/platform-registry` | Gateway-scoped base URL of the Platform Registry. CI calls `POST {registryUrl}/apps/traceboard` after each production deploy. |
| `mfeName` | `traceboard` | MF remote name, registry `scope`, i18n domain, and the host's import prefix. |
| `mfeExposeEntry` | `Console` | The component exposed via MF, `src/Console.tsx`. |
| `hostShellRoute` | `/traceboard` | Route the shell mounts this app under, and the production `assetPrefix`. |
| `navGroupLabel` | `Applications` | Sidebar section label, used in both modes. |
| `navGroupOrder` | `10` | Sort position within the section (lower = higher up). |
| `iconName` | `ShieldCheck` | `lucide-react` icon for the nav item, must exist in `src/layout/navIcons.tsx`. |
| `themeStorageKey` | `traceboard-theme` | `localStorage` key for the theme preference. Must match the Global Shell's key so the preference survives a switch between modes. |

To change these after scaffolding, update the corresponding values in `.github/workflows/build-deploy.yml`, `rsbuild.config.ts`, `catalog-info.yaml` and `src/navigation.ts` **together**, then re-run the workflow. The `exposes` key/value and `sos-platform/mfe-expose-entry` must stay in agreement or `loadRemote()` silently resolves to nothing.

---

## Kubernetes Namespaces

| Branch | Environment | Namespace |
|---|---|---|
| `main` | `production` | `sos-platform` |
| `develop` | `staging` | `sos-platform-staging` |

---

## Helm Values

Key values baked into `deploy/helm/app/values.yaml` at scaffold time. Override at deploy time with `--set`.

| Key | Baked-in Value | Override at deploy |
|---|---|---|
| `image.repository` | `us-central1-docker.pkg.dev/not-used/not-used/traceboard` | `--set image.repository=…` |
| `image.tag` | `latest` | `--set image.tag=$SHORT_SHA` |
| `service.port` | `8080` |, |
| `httproute.hostname` | `app.example.com` | `--set httproute.hostname=…` |
| `httproute.parentRefs[0]` | `external-http` in `shared-infra` |, |
| `env` | `{}` | **Do not use**: a static image reads no env vars |
| `replicaCount` | `2` | `--set replicaCount=…` |
