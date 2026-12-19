---
name: spa-api-integration
description: Safely adds a new backend REST call to traceboard, domain type, useApiQuery/useApiMutation hook over src/api/httpClient.ts, query-key and invalidation conventions, ApiError handling, loading/empty/error UI, a new build-time VITE_* value across all six places, backend CORS expectations, and the fetch-stubbing test recipe. Use when asked to fetch or mutate data from a backing API, add an endpoint call, or debug a 401/CORS/undefined-base-URL failure.
model_tier: balanced
context_load:
  - src/api/httpClient.ts
  - src/api/queryClient.ts
  - src/api/useApiQuery.ts
  - src/vite-env.d.ts
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Adding a new VITE_* build-time value (six touch points, partial adds ship undefined)
  - Changing the retry policy, staleTime or error typing in queryClient.ts
  - Any change to token resolution or the Authorization header in httpClient.ts
  - Designing a query-key hierarchy for a new resource family with nested detail routes
---

# SPA API Integration

## Overview

This SPA has **no BFF**. The browser calls platform REST APIs directly, a `nestjs-api` or
`dotnet-api` service behind the gateway, through exactly one module,
`src/api/httpClient.ts`, wrapped by exactly one React surface,
`src/api/useApiQuery.ts`, backed by exactly one module-scope `QueryClient`
(`src/api/queryClient.ts`). Three layers, one of each. This skill covers extending that stack
without losing the auth header, the error type, the retry policy, or the single cache, and
without pretending a static image can be configured at runtime.

## When to Use

- Adding a call to a new (or newly-needed) backend endpoint, query or mutation
- Deciding a query key, or what a mutation should invalidate
- Adding the loading / empty / error states around new data
- Adding a new `VITE_*` value the API layer needs (a second service base URL, a feature flag)
- Debugging a call that 401s in the browser, is blocked by CORS, or resolves against an
  `undefined` base URL

## Process

1. **Read `src/api/httpClient.ts` in full first.** It is one small file, do not assume its
   shape from memory. Confirm the current `API_BASE_URL` derivation, `ApiError`, the
   `ApiRequestOptions` fields (`body`, `searchParams`, `anonymous`) and how
   `setAccessTokenResolver` is wired before adding anything.

2. **Declare the domain type before the hook.** Give the response an explicit interface beside
   the consuming page, or in a shared module under `src/api/` once a second page needs it.
   `strict` + `verbatimModuleSyntax` are on, so import it with `import type`. Never type a
   response as `any`; `unknown` plus a guard is the sanctioned escape hatch (`ApiError.body`
   is deliberately `unknown`).

   ```ts
   export interface Order {
       id: string;
       status: 'open' | 'shipped' | 'cancelled';
       total: number;
   }
   ```

3. **Add the hook, `useApiQuery` / `useApiMutation`, never a bare `useQuery`.**

   ```tsx
   // ✅ typed error channel (ApiError), auth header, base URL and parsing all handled
   const { data, isLoading, error } = useApiQuery<Order[]>(['orders'], '/orders', {
       searchParams: { status: 'open', page },
   });

   // ❌ Never, a bare fetch skips base-URL resolution, the Bearer token, 204 handling and
   // ApiError shaping. It passes a test with no auth and 401s in production.
   const { data } = useQuery({ queryKey: ['orders'], queryFn: () => fetch('/orders').then(r => r.json()) });
   ```

   `useApiQuery(queryKey, path, requestOptions?, options?)` forwards `requestOptions` to
   `api.get`, so `searchParams`, `anonymous` and extra headers all work.
   `useApiMutation(path, method = 'POST', options?)` covers `POST`/`PUT`/`PATCH`/`DELETE`;
   `'DELETE'` ignores its variables, so type it `useApiMutation<null, void>(path, 'DELETE')`.

   Body handling is worth knowing before you fight it: a plain object is `JSON.stringify`'d
   with `Content-Type: application/json`, while a `FormData`/`Blob`/`URLSearchParams`/`string`
   body passes through untouched **with no `Content-Type`** so the browser can add the
   multipart boundary, do not set that header yourself. `searchParams` drops `undefined`
   values and omits the `?` when nothing survives.

4. **Query keys: arrays, general segment first.** `['orders']` for the collection,
   `['orders', id]` for one, `['orders', { status, page }]` for a filtered view. The prefix is
   the contract, `invalidateQueries({ queryKey: ['orders'] })` matches all three. Do not
   build a key by string concatenation (`['orders-' + id]`), which makes prefix invalidation
   impossible.

5. **Invalidate on mutation; never fabricate server state.**

   ```tsx
   const createOrder = useApiMutation<Order, { sku: string }>('/orders', 'POST', {
       onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
   });
   ```

   Import the shared `queryClient` from `src/api/queryClient.ts`: do **not** construct a
   second one in app code. It is module-scope on purpose: `@tanstack/react-query` is an MF
   singleton, so embedded mode shares that one cache with the host. A second client means two
   caches, and an invalidation that silently updates neither view the user is looking at.
   Prefer invalidation over `setQueryData`: writing a guessed shape into the cache diverges
   from the server the moment a field is computed server-side.

6. **Errors are `ApiError` end to end, keep it that way.** Any non-2xx throws
   `ApiError` with `.status`, the parsed `.body` and a message like `[api] 403 Forbidden`. The
   wrappers type the error channel as `ApiError`, and `queryClient.ts`'s retry policy depends
   on that type:

   ```ts
   retry: (failureCount, error) => {
       if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
       return failureCount < 2;
   },
   ```

   So `error?.status` needs no cast at the call site. Don't override `retry` per query without
   a stated reason, and don't catch-and-rethrow a plain `Error` in a new wrapper, that
   silently turns a 404 into something retried twice with backoff.

7. **Loading, empty and error UI, three states, three existing patterns, no fourth.**

   ```tsx
   if (isLoading) return <LoadingSpinner label={t('loading.label')} />;
   if (error) return <p role="alert">{error.status === 404 ? t('orders.notFound') : t('error.title')}</p>;
   if (!data?.length) return <p className="opacity-60">{t('orders.emptyState')}</p>;
   ```

   `LoadingSpinner` (`src/layout/LoadingSpinner.tsx`) is `role="status"` + `aria-live="polite"`
   with an aria-hidden spinner; pass `fullPage` only for a route-level fallback.
   `ErrorBoundary` is for **render crashes**, not fetch failures, it is already mounted twice
   (root in `bootstrap.tsx`, embedded surface in `src/Console.tsx`), so a
   crash inside this app degrades to a panel instead of blanking the whole shell. A rejected
   query does not reach it; that is what the inline `role="alert"` branch is for. Every string
   in all three states is a locale key in both catalogs (SPA-E).

8. **A new `VITE_*` value goes in all six places, in the same change (SPA-F).** There is no
   runtime configuration: the production image is `nginx:1.28.3-alpine` serving static files,
   so nothing can inject a value after `pnpm build`. A `helm upgrade --set env.X=…` is a
   no-op that looks like it worked, and `deploy/helm/app/values.yaml` ships `env: {}` to say
   so.

   | # | File | What to add |
   |---|---|---|
   | 1 | `.env.development` | `VITE_REPORTS_API_URL=` |
   | 2 | `.env.production` | the production default |
   | 3 | `rsbuild.config.ts` `source.define` | `'import.meta.env.VITE_REPORTS_API_URL': JSON.stringify(env['VITE_REPORTS_API_URL'] ?? '…')` |
   | 4 | `src/vite-env.d.ts` | `readonly VITE_REPORTS_API_URL: string;` (also `skeleton-rebac/src/vite-env.d.ts` when ReBAC is on, it replaces the base file) |
   | 5 | `Dockerfile` | an `ARG`/`ENV` pair **above** `RUN pnpm build` |
   | 6 | `.github/workflows/build-deploy.yml` | an `env:` entry plus a `build-args` line, e.g. `VITE_REPORTS_API_URL=${{ env.SPA_REPORTS_API_URL }}`, the `build-args` block sits inside the workflow's existing raw fence, so leave that fence intact (SPA-J) |

   Miss one and it fails in exactly one environment: no `source.define` ⇒ `undefined` in the
   bundle; no Docker `ARG`/`ENV` ⇒ the `.env.production` default silently wins; no
   `build-args` ⇒ CI builds a different image than your local `docker build`. Modules read
   `import.meta.env` at **module-evaluation** time, so a missing value is baked in as
   `undefined` and every URL becomes `undefined/orders`.

9. **CORS is the backing service's job, and it must allow both origins.** The browser sends
   `https://app.example.com` in standalone mode and the **shell's** origin when this app
   is embedded, plus `http://localhost:3100` in dev. The API must
   return `Access-Control-Allow-Origin` for all three (and
   `Access-Control-Allow-Headers: Authorization, Content-Type` plus a 204 preflight for any
   non-simple request). This repo cannot fix that. `docker/nginx.conf` sets CORS only on
   bytes this image serves itself: `remoteEntry.js` and `/assets/`, so the shell can load
   the module graph, and the `/api/` demo-fixture block, which reads static JSON out of the
   same image. Neither is a proxy, and there is no BFF to relay through. If a call to a
   real API is blocked, the change belongs in that API service, not here. Never "work
   around it" by adding a public CORS proxy, a `proxy_pass` in `docker/nginx.conf`, or
   `mode: 'no-cors'`.

10. **Test it, stub `fetch`, use a throwaway `QueryClient`.**

    ```tsx
    function wrapper({ children }: { children: ReactNode }) {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        });
        return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    }

    const jsonResponse = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

    beforeEach(() => { setAccessTokenResolver(null); vi.stubGlobal('fetch', vi.fn()); });
    afterEach(()  => { setAccessTokenResolver(null); vi.unstubAllGlobals(); });

    it('surfaces an ApiError on failure', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ message: 'boom' }, 500));
        const { result } = renderHook(() => useApiQuery<Order[]>(['orders'], '/orders'), { wrapper });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.error?.status).toBe(500);
    });
    ```

    A **fresh** client per test, with `retry: false`, is mandatory: the shared `queryClient`
    would leak its cache and its two-retry backoff between tests, turning a failing assertion
    into a 20-second timeout. `vitest.config.ts` `define`s `VITE_API_BASE_URL` as
    `http://api.test`, and `httpClient.ts` reads it at module evaluation, assert against that
    host, and reset the token resolver in both `beforeEach` and `afterEach` so one test's
    Bearer header can't bleed into the next.

## Common Rationalizations

- "It's one call, I'll just `fetch` it here", that one call has no base URL, no Bearer token,
  no 204 handling and no `ApiError`. It passes in jsdom (where nothing is authenticated) and
  401s in production. Route it through `api.*`.
- "I'll spin up a second `QueryClient` so my feature's cache is isolated", isolation is what
  query keys are for. A second client fragments the cache the host shares with this app as an
  MF singleton, and invalidation stops crossing the boundary.
- "I'll `setQueryData` after the mutation, it's faster than a refetch", until the server
  computes a field you guessed wrong, and the UI shows a value that never existed. Invalidate
  the prefix.
- "The API URL can be a Helm value so ops can change it without a rebuild", it cannot. The
  image is nginx plus static files; there is no process to read an env var. Changing it means
  a new image from a new build.
- "CORS is failing, I'll just proxy it through nginx in this repo", that turns a static image
  into an ad hoc gateway and hides a real service misconfiguration. Fix the allow-list on the
  API.
- "I'll add `retry: 5` on this query because the endpoint is flaky", a flaky endpoint is an
  API problem; five retries just delay the error by 30 s while the user stares at a spinner.

## Red Flags

- `fetch(`, `axios`, or `XMLHttpRequest` anywhere under `src/` outside `src/api/httpClient.ts`
  (the one sanctioned exception is `src/permissions/fgaClient.ts`, the Permissions API proxy)
- `useQuery`/`useMutation` imported directly into a page with an inline `queryFn`
- `new QueryClient(` in non-test application code
- A query key that is a bare string, or built by concatenation, instead of an array
- `setQueryData` used as the primary post-mutation update path
- `catch`-and-swallow around an `api.*` call that discards the `ApiError` status
- A per-query `retry` override with no comment explaining why the default policy is wrong
- A new `VITE_*` in fewer than six places, especially one added to
  `deploy/helm/app/values.yaml`, a ConfigMap or a Deployment `env:`
- A test that renders a hook against the shared `queryClient` instead of a throwaway one
- Hardcoded English in a loading, empty or error state

## Decision Defaults

| Decision | Default |
|---|---|
| Where the call lives | `useApiQuery` in the component that renders the data, Query dedupes by key, so don't lift it into a container |
| Query key shape | Array, general → specific: `['orders']`, `['orders', id]`, `['orders', filters]` |
| After a mutation | `invalidateQueries` on the key **prefix**, not `setQueryData` |
| Retry / staleTime | The `queryClient.ts` defaults (never retry 4xx; two retries with backoff capped at 8 s; `staleTime` 30 s, `gcTime` 5 min, no refetch on focus) |
| "Real-time" data | `refetchInterval` on that one query, there is no BFF and no WebSocket transport in this template |
| Public endpoint | `{ anonymous: true }` on the request options, so no `Authorization` header is attached |
| Error surface | Inline `role="alert"` with a localized key; `ErrorBoundary` is for render crashes only |
| New base URL / flag the API layer needs | A build-time `VITE_*` in all six SPA-F places |
| CORS problem | Fixed in the backing API's allow-list. The CORS in `docker/nginx.conf` covers only this image's own bytes (the MF assets and the `/api/` demo fixtures), never a real API |
| Test client | A fresh `QueryClient` with `retry: false` per test |

## Constraints & Boundaries

- Do not call `fetch` outside `src/api/httpClient.ts`, and do not add a second HTTP client
  library, `httpClient.ts` is the single network surface (SPA-H).
- Do not construct a second `QueryClient` in application code; import the shared one.
- Do not weaken the `ApiError` typing in `useApiQuery.ts`/`useApiMutation`: the retry policy
  and every call site's `error?.status` depend on it.
- Do not add a `VITE_*` to Helm values, a ConfigMap, a Secret or a Deployment `env:` and treat
  it as configuration, it reaches nothing (SPA-F).
- Do not add a WebSocket, SSE or long-polling transport without a platform decision; this
  template deliberately ships none.
- Do not put a secret in a `VITE_*`. Everything under `import.meta.env` is compiled into a
  bundle any user can read; Auth0 domain/client ID/audience are public SPA identifiers by
  design, an API key is not.
- Do not proxy backend traffic through `docker/nginx.conf`: the image is a static file server
  with a `/health` endpoint, and keeping it that way is load-bearing for SPA-F.

## Error Recovery

1. Every call 401s in the browser though `curl` with a token works → the token resolver was
   never registered for this mode, or the code called `fetch` directly. Confirm
   `AuthenticatedApp.tsx` still calls `setAccessTokenResolver(getAccessToken)` (standalone) or
   that the host registered its resolver (embedded), then replace any bare `fetch` with `api.*`.
2. Requests go to `undefined/orders` → `VITE_API_BASE_URL` was `undefined` at build time.
   Walk the six SPA-F places; remember the value is read at module evaluation, so a rebuild is
   required, redeploying the existing image tag changes nothing.
3. Browser console shows a CORS error against the API host → the API's allow-list is missing
   the origin the browser actually sent. Embedded mode sends the **shell's** origin, not this
   app's. Fix it in the API service. If the blocked host is this app's own origin and the
   path is under `/api/`, you are on the demo fixtures instead: look at `server.headers`
   in `rsbuild.config.ts` (dev) or the `location /api/` block in `docker/nginx.conf`
   (container).
4. A mutation succeeds but the list doesn't update → the invalidated key doesn't prefix-match
   the query key (a typo, or a concatenated key). Log both and compare them literally.
5. A test hangs or times out around a failing request → the shared `queryClient` leaked in, or
   `retry` wasn't disabled, so the query is backing off. Use a fresh client with
   `retry: false`.
6. A 4xx is being retried → something overrode the default `retry`, or the error reaching the
   policy is no longer an `ApiError` (usually a `catch` that rethrows a plain `Error`).
7. `pnpm typecheck` passes but the build breaks after editing `source.define` →
   `tsconfig.json`'s `include` is `["src","vitest.config.ts"]`, so `rsbuild.config.ts` is
   never typechecked. Verify bundler changes with `pnpm build`.
