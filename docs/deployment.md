# Deployment

## Container

The production image (`Dockerfile`) is a **two-stage build producing a pure static bundle**:

1. **builder**: `node:24-alpine`: installs private npm packages using a BuildKit secret, then runs `pnpm build` to produce `dist/`.
2. **runtime**: `nginx:1.28.3-alpine`: copies `dist/` to `/usr/share/nginx/html` and `docker/nginx.conf` to `/etc/nginx/nginx.conf`, exposes `8080`, and runs `nginx -g "daemon off;"`.

**One process. No Node at runtime, no BFF, no entrypoint script.**

The `NODE_AUTH_TOKEN` used to pull `@nmamidi1525/*` and `@gradera/*` packages is passed as a BuildKit secret (`--mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN`) and never stored in any image layer.

### Configuration is baked in at build time

The builder stage declares an `ARG` / `ENV` pair for every browser-visible value, `VITE_API_BASE_URL`, `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE` (plus `VITE_PERMISSIONS_API_URL` when ReBAC is enabled), **before** `RUN pnpm build`, so Rsbuild inlines them into the JS. To point this app at a different API or Auth0 tenant, rebuild:

```bash
export NODE_AUTH_TOKEN=<your-pat>

docker buildx build \
  --build-arg VITE_API_BASE_URL=https://api.staging.example.com \
  --secret id=npm_token,env=NODE_AUTH_TOKEN \
  -t us-central1-docker.pkg.dev/not-used/not-used/traceboard:<tag> .
```

## Helm Values

`deploy/helm/app/` renders a Deployment, a Service and an HTTPRoute.

| Key | Helm default | CI override |
|---|---|---|
| `replicaCount` | `2` |, |
| `image.repository` | `us-central1-docker.pkg.dev/not-used/not-used/traceboard` | `--set image.repository=…` |
| `image.tag` | `latest` | `--set image.tag=$SHORT_SHA` |
| `service.port` / `service.targetPort` | `8080` |, |
| `httproute.hostname` | `app.example.com` |, |
| `httproute.parentRefs[0]` | `external-http` in `shared-infra` |, |
| `env` | `{}` | **do not use** |
| `resources.requests` | `25m` CPU / `64Mi` memory |, |
| `resources.limits` | `250m` CPU / `256Mi` memory |, |
| `podSecurityContext.runAsNonRoot` | `false` | `nginx:alpine` needs root for its pid/temp paths (redirected to `/tmp` in `nginx.conf`) |

### `env: {}` is deliberate

The Deployment template does loop over `.Values.env` and render each key into the pod spec, but nothing in the container reads it. This is a static image; the only process is nginx, and the browser bundle was frozen at `docker build` time. **`helm upgrade --set env.VITE_API_BASE_URL=…` will render the variable, start the pod, and change nothing.** Configuration changes go through `--build-arg` and a rebuild. See [Configuration](configuration.md).

## HTTPRoute

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
spec:
  parentRefs:
    - name: external-http
      namespace: shared-infra
  hostnames:
    - "app.example.com"
  rules:
    - matches:
        - path: { type: PathPrefix, value: / }
      backendRefs:
        - name: traceboard
          port: 8080
```

A single `PathPrefix: /` rule sends the whole hostname to the pod, and that one rule covers both render modes: `https://app.example.com/` is the standalone app, and `https://app.example.com/traceboard/remoteEntry.js` is what the Global Shell fetches. No separate route is needed for the embedded surface.

## CORS Requirements

`docker/nginx.conf` sets explicit CORS headers on **four** locations, all required for the Global Shell to load this app cross-origin:

| Location | Headers |
|---|---|
| `= /remoteEntry.js` | `Access-Control-Allow-Origin *`, `Allow-Methods "GET, OPTIONS"`, `Allow-Headers "Content-Type"`, `no-cache, no-store, must-revalidate`, plus a `204` short-circuit for `OPTIONS` preflight |
| `= /traceboard/remoteEntry.js` | Same headers, `alias`-ed to the same file |
| `/assets/` | `Allow-Origin *`, `Allow-Methods "GET, OPTIONS"`, `public, max-age=31536000, immutable` |
| `/traceboard/assets/` | Same headers, `alias`-ed to the same directory |

The shell loads `remoteEntry.js` from this origin and then **dynamically imports the hashed chunks** under `/assets/`: those requests are cross-origin too, so CORS on the assets is just as mandatory as on the entry. Do not remove any of them.

Separately: because the browser calls `` directly with no BFF in between, that backend must allow CORS from `https://app.example.com` (and, if the app is used embedded, from the shell's origin).

## Dual-Serving Under `/` and `/traceboard/`

Production builds set `assetPrefix: '/traceboard/'`, so the bundle asks for its chunks under that prefix. nginx therefore serves the same files twice:

```
/remoteEntry.js                                    ┐
/traceboard/remoteEntry.js        ┘ → /usr/share/nginx/html/remoteEntry.js

/assets/*                                          ┐
/traceboard/assets/*              ┘ → /usr/share/nginx/html/assets/

/  and any deep link (/settings)                     → index.html (SPA history fallback)
```

Deleting either `alias` block breaks exactly one render mode while leaving the other working, which is why the mistake tends to reach production. `/index.html` is served `no-cache, no-store, must-revalidate` so the browser always picks up the newest hashed asset references, while `/assets/*` is `immutable` for a year because those filenames are content-hashed.

## Health Checks

Both Kubernetes probes hit `GET /health` on port 8080, and nginx answers it itself:

```nginx
location = /health {
    access_log off;
    add_header Content-Type application/json;
    return 200 '{"status":"ok","service":"traceboard"}';
}
```

There is no backend process to proxy to and nothing to wait for, so a pod goes Ready as soon as nginx binds the port.

## Platform Registry Registration

Every production deploy (CI push to `main`) self-registers this app with the **Platform Registry** after Helm rolls out successfully. The payload carries `remoteEntryUrl`, `standaloneUrl`, `appKind: "standalone-spa"`, the exposed component, the shell route, the sidebar nav group, the icon name and the current git SHA as the version.

The global shell picks up the updated entry on the **next browser page load**: no shell redeploy required. If the Helm deploy fails and rolls back, `--atomic` returns non-zero, the workflow step aborts, and the registry `POST` is skipped, so the registry always reflects what is actually running.

To manually update or disable the embedded surface without a full deploy:

```bash
# Disable (shell hides the nav item and skips the route on next boot;
#          the standalone hostname keeps working)
curl -X POST https://gateway.example.com/platform-registry/apps/traceboard \
  -H "X-Registry-Key: <api-key>" \
  -H "Content-Type: application/json" \
  -d '{ "scope": "traceboard", "displayName": "TraceBoard", "remoteEntryUrl": "https://app.example.com/traceboard/remoteEntry.js", "standaloneUrl": "https://app.example.com", "appKind": "standalone-spa", "status": "inactive" }'

# Re-enable
curl -X POST https://gateway.example.com/platform-registry/apps/traceboard \
  -H "X-Registry-Key: <api-key>" \
  -H "Content-Type: application/json" \
  -d '{ "scope": "traceboard", "displayName": "TraceBoard", "remoteEntryUrl": "https://app.example.com/traceboard/remoteEntry.js", "standaloneUrl": "https://app.example.com", "appKind": "standalone-spa", "status": "active" }'
```

## Manual Deploy

```bash
# Authenticate
gcloud container clusters get-credentials not-used \
  --region us-central1 --project not-used

# Deploy
helm upgrade traceboard ./deploy/helm/app \
  --install \
  --namespace sos-platform \
  --create-namespace \
  --set image.tag=<tag> \
  --atomic

# Check rollout
kubectl rollout status deployment/traceboard \
  -n sos-platform

# View logs (nginx access/error only: there is no application process)
kubectl logs -n sos-platform \
  -l app.kubernetes.io/name=traceboard --tail=100 -f

# Roll back
helm rollback traceboard -n sos-platform
```

A manual Helm deploy does **not** update the Platform Registry, that step lives in `build-deploy.yml` and runs only on `main`. Deploy by hand and the registry's `version` field keeps showing the previous SHA until CI runs again.

A plain `k8s/traceboard.yaml` manifest ships in this repo for quick manual experiments, but Helm is the supported path for anything real, it is what provides atomic rollouts and rollback.
