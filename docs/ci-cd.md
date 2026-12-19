# CI/CD

## Workflows

The three workflows are **chained**, not parallel: `build-deploy.yml` is triggered by `workflow_run`, so nothing is ever built or deployed unless CI passed first.

```
Push / PR to main or develop
│
└── ci.yml            typecheck → lint → test:coverage → SonarQube scan + Quality Gate
                        │
                        │  workflow_run: completed (branches: main, develop)
                        ▼
    build-deploy.yml  if conclusion == 'success'
                      docker build (config baked in) → push to GAR
                      → helm upgrade on GKE
                      → POST /apps/traceboard  (main only)

First push to main
│
└── sonar-init.yml    Create SonarQube project 'traceboard'
```

## CI Details

- `pnpm install` uses `NODE_AUTH_TOKEN` to pull `@nmamidi1525/*` and `@gradera/*` packages.
- Full git history (`fetch-depth: 0`) is checked out so SonarQube can calculate blame and new-code accurately.
- Coverage (`coverage/lcov.info`) is uploaded as a GitHub Actions artifact (7-day retention) and sent to SonarQube.
- Coverage thresholds are enforced by Vitest itself: lines 80 / functions 80 / branches 75 / statements 80.
- Concurrency group `ci-<ref>` with `cancel-in-progress`, so a new push supersedes an in-flight run.

## Build & Deploy Details

Both jobs check out `github.event.workflow_run.head_sha`: the exact commit CI validated, not the current branch tip. Pull-request CI runs produce no `workflow_run` on `main`/`develop`, so PRs never deploy.

### Keyless GCP authentication

Both jobs declare `permissions: id-token: write` and authenticate with `google-github-actions/auth@v3` using Workload Identity Federation against the `GCP_PLATFORM_TOOLS_WORKLOAD_IDENTITY_PROVIDER` secret and the service account `github-actions-sa@not-used.iam.gserviceaccount.com`. No service-account key file exists anywhere in the pipeline. The build job requests a short-lived `access_token` and feeds it straight into `docker/login-action` for Artifact Registry.

### Docker build

The static image is built with Buildx and pushed **directly to Artifact Registry** (no intermediate GHCR step), with GitHub Actions layer caching. `NODE_AUTH_TOKEN` is passed as a BuildKit secret, used during `pnpm install` in the `builder` stage and **never** stored in an image layer.

**Configuration is baked in here.** This step decides what the deployed browser bundle will talk to:


```yaml
build-args: |
  VITE_API_BASE_URL=${{ env.SPA_API_BASE_URL }}
  VITE_AUTH0_DOMAIN=${{ env.SPA_AUTH0_DOMAIN }}
  VITE_AUTH0_CLIENT_ID=${{ env.SPA_AUTH0_CLIENT_ID }}
  VITE_AUTH0_AUDIENCE=${{ env.SPA_AUTH0_AUDIENCE }}
```


Because the runtime image is nginx serving static files, **these `--build-arg` values are the only configuration mechanism that exists**: a `helm --set env.X` later in the pipeline does nothing. By default staging and production build the same configuration from the same commit; if they must differ, branch the `build-args` on the head branch **here**, not in Helm.

### Environments

| Branch | GitHub Environment | K8s Namespace |
|---|---|---|
| `main` | `production` | `sos-platform` |
| `develop` | `staging` | `sos-platform-staging` |

### Image path

```
us-central1-docker.pkg.dev/not-used/not-used/traceboard:<SHORT_SHA>
```

Two tags are pushed per build: `<SHORT_SHA>` and `<branch>`.

### Helm deploy

```bash
helm upgrade traceboard --install \
  --namespace "$NAMESPACE" --create-namespace \
  --set image.repository="...traceboard" \
  --set image.tag="$SHORT_SHA" --atomic --timeout 5m \
  ./deploy/helm/app
```

`--atomic` rolls back automatically if pods don't pass their probes within 5 minutes. Because `/health` is answered by nginx itself rather than proxied to a backend process, a healthy rollout is fast.

### Platform Registry self-registration (main only)

After a successful Helm deploy on `main`, the workflow registers this app so the global shell discovers it on the next page load:

```bash
curl -sf -X POST \
  -H "X-Registry-Key: ${DEPLOY_REGISTRY_KEY}" \
  -H "Content-Type: application/json" \
  -d "{
    \"scope\":          \"traceboard\",
    \"displayName\":    \"TraceBoard\",
    \"remoteEntryUrl\": \"https://app.example.com/traceboard/remoteEntry.js\",
    \"standaloneUrl\":  \"https://app.example.com\",
    \"appKind\":        \"standalone-spa\",
    \"exposes\":        { \"Console\": \"./Console\" },
    \"hostShellRoute\": \"/traceboard\",
    \"version\":        \"${DEPLOY_SHORT_SHA}\",
    \"status\":         \"active\",
    \"navGroup\":       { \"label\": \"Applications\", \"order\": 10 },
    \"iconName\":       \"ShieldCheck\"
  }" \
  "https://gateway.example.com/platform-registry/apps/traceboard"
```

Two fields set this apart from a shell-only micro-app registration:

| Field | Meaning |
|---|---|
| `standaloneUrl` | `https://app.example.com`: this app is also directly reachable, so the shell can offer an "open in new tab" affordance instead of assuming it is shell-only. |
| `appKind` | `"standalone-spa"`: marks the entry as a dual-mode SPA rather than a shell-only remote. |

`remoteEntryUrl` includes `/traceboard` in the path, matching the production `assetPrefix`. The `exposes` key must stay without the `./` and equal `catalog-info.yaml`'s `sos-platform/mfe-expose-entry`; the value keeps the `./` and must equal `rsbuild.config.ts`'s `exposes` key.

The step is idempotent, re-running updates the existing entry rather than creating a duplicate. If the Helm deploy fails, `--atomic` exits non-zero and the registration never runs, so the registry always reflects what is actually running.

### Template fences in the workflow YAML

Every file in this repository came through the Backstage scaffolder, whose own substitution
syntax collides with GitHub Actions expression syntax. The workflow YAML therefore wraps its
GitHub Actions expressions in scaffolder raw fences, and only genuinely templated values
(namespaces, hostnames, the registry payload) sit outside them. Open `ci.yml` or
`build-deploy.yml` to see the pattern, and keep that discipline if you contribute changes
back to the `platform-react-spa` template.

## Required Setup Checklist

Before the first push to this repository:

- [ ] Create GitHub Org Secret `NODE_AUTH_TOKEN` (GitHub PAT with `read:packages` scope)
- [ ] Create GitHub Org Secret `GCP_PLATFORM_TOOLS_WORKLOAD_IDENTITY_PROVIDER`
- [ ] Create GitHub Repo Secret `REGISTRY_API_KEY` (Platform Registry API key)
- [ ] Create GitHub Org Secret `SONAR_TOKEN` (may already exist)
- [ ] Create GitHub Org Secret `SONAR_HOST_URL` (may already exist)
- [ ] Create the GitHub Environments `production` and `staging`
- [ ] Ensure `github-actions-sa@not-used.iam.gserviceaccount.com` has `roles/artifactregistry.writer` + `roles/container.developer`
- [ ] Ensure the WIF pool/provider is bound to this GitHub repository
- [ ] Ensure the GKE cluster `not-used` is reachable by the GitHub Actions runner
- [ ] Ensure Gateway `external-http` exists in `shared-infra` and DNS for `app.example.com` points at it
- [ ] Add `https://app.example.com` to the Auth0 application's Allowed Callback / Logout / Web Origin URLs
- [ ] Confirm the backend at `` allows CORS from `https://app.example.com`: the browser calls it directly, with no BFF in between

## SonarQube Dashboard

[Open traceboard](https://sonar.developer.gradera.ai/dashboard?id=traceboard)
