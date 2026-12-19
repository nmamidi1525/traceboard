---
name: spa-i18n-and-permissions
description: Adds new i18n translation keys to traceboard (both locale catalogs, zero hardcoded strings, correct provider per render mode) and correctly adds new ReBAC permission checks (proxied through the Permissions API, never OpenFGA from the browser, never trusted as the only gate). Use when asked to add user-facing text, add or rename a nav label, or gate a UI element by permission.
model_tier: balanced
context_load:
  - public/locales/en/
  - public/locales/es/
  - src/navigation.ts
  - src/permissions/fgaClient.ts
  - src/permissions/permissionsContext.tsx
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Designing a new OpenFGA relation or object type not already in policy/traceboard.fga
  - Any change where a permission check result could gate a destructive or irreversible action
  - Restructuring the locale catalog key hierarchy, or changing which provider owns locale state in either render mode
---

# SPA i18n and Permissions

## Overview

This SPA has two hard boundaries that are easy to violate under time pressure: **zero
hardcoded UI strings** (every string comes from a statically-imported locale catalog, resolved
through the right provider for the render mode), and **zero client-trusted authorization**
(every OpenFGA check is proxied through the shared Permissions API, and this repo owns no
server, so the real gate lives in the backing REST API). This skill covers both correctly.

## When to Use

- Adding any new user-facing string, a label, button text, error message, empty state,
  tooltip, ARIA label
- Adding or renaming a nav item, whose label crosses into the host shell's sidebar
- Adding a permission-gated UI element (a button, a route, a section) when
  `False` is `true` for this repo instance
- Reviewing whether an existing string or permission check was added incorrectly

## Process: i18n

1. **Locate the catalogs.** `public/locales/en/traceboard.json` and
   `public/locales/es/traceboard.json`. They are **flat**: dotted keys, not nested
   objects, and are **statically imported** in two places: `src/App.tsx` (standalone) and
   `src/Console.tsx` (embedded). There is no runtime fetch of translation
   data, and adding one would be a cross-origin request to this app's asset host from inside
   the shell's page: slower, and a CSP risk (SPA-E).

2. **Know which provider owns locale state in each mode.** This is the part that breaks.

   | | standalone | embedded |
   |---|---|---|
   | Provider | `LocalizationProvider` in `src/App.tsx`: `defaultLocale="en"`, `supportedLocales={['en','es']}`, `persistLocale` | `MicroAppNamespaceProvider` in `src/Console.tsx`: `appName`, `domains={[I18N_DOMAIN]}`, `loadLocale` |
   | Who owns the switcher | this app's `SettingsPage` | the shell's language switcher |
   | Why | this app owns the whole page | `MicroAppNamespaceProvider` registers this app's domain **into the shell's existing** `LocalizationProvider`, so a shell locale change re-renders this app for free |

   Never mount `LocalizationProvider` in the embedded entry: it creates a second, disconnected
   locale state, the shell's switcher stops affecting this app, and
   `useLocalizationContext()` can come back `undefined` (SPA-A). Both work only because
   `@gradera/platform-sdk/i18n` is a `singleton: true, eager: true` MF share, two copies mean
   two different `LocalizationContext` objects (SPA-C).

3. **Choose a key following `{page}.{element}`.** A refresh button on an orders page becomes
   `orders.refreshLabel`; a nested control gets a third segment, as the shipped
   `settings.theme.label` does. Do not use a flat key with no hierarchy (`refresh` alone
   collides across pages) and do not encode the language or locale into the key.

4. **Add the key to both files in the same change.**

   ```jsonc
   // public/locales/en/traceboard.json
   {
     "orders.title": "Orders",
     "orders.refreshLabel": "Refresh",
     "orders.emptyState": "No orders yet"
   }
   ```

   ```jsonc
   // public/locales/es/traceboard.json
   {
     "orders.title": "Pedidos",
     "orders.refreshLabel": "Actualizar",
     "orders.emptyState": "Aún no hay pedidos"
   }
   ```

   A key present in only one file is worse than no key at all, it renders correctly for one
   language and as a raw key for the other. A missing *file* is a build error; a missing *key*
   is not, which is exactly why this has to be a discipline rather than a CI check.

5. **Consume it through `useTranslations(I18N_DOMAIN)`, never inline.**

   ```tsx
   import { useTranslations } from '@gradera/platform-sdk/i18n';
   import { I18N_DOMAIN } from '../navigation';          // === 'traceboard'

   const t = useTranslations(I18N_DOMAIN);
   <button onClick={onRefresh}>{t('orders.refreshLabel')}</button>   // ✅
   <button onClick={onRefresh}>Refresh</button>                      // ❌
   ```

   Always `I18N_DOMAIN` from `src/navigation.ts`, never a re-typed `'traceboard'`
   literal, a typo in the domain resolves nothing and renders raw keys for every string on
   the page. This applies to every user-visible string without exception: labels, button text,
   placeholders, error messages, validation feedback, ARIA labels/descriptions, `title`
   attributes, tooltips, empty states and loading text.

6. **In-app locale switching goes through `useLocale().setLocale`, never local state.**
   `SettingsPage.tsx` is the reference: `const { locale, setLocale } = useLocale();`. Local
   state would change this app's rendering while leaving every other registered domain, and
   the shell, on the old locale.

7. **Nav labels are a special case: resolve them before they cross into the shell.** The host
   cannot translate this app's keys, so `NavRegistrar`: which lives inside
   `src/Console.tsx`, rendered **inside** `MicroAppNamespaceProvider`
   precisely so `useTranslations` resolves this domain, calls `t()` first and hands the shell
   finished strings:

   ```tsx
   function NavRegistrar({ shellApi }: Readonly<{ shellApi: ShellApi }>) {
       const t = useTranslations(I18N_DOMAIN);

       useEffect(() => {
           shellApi.registerNavGroups('traceboard', [{
               id: 'traceboard-main',
               label: t('nav.group'),
               items: NAV_ITEMS.map((item) => ({
                   id: 'traceboard-' + item.id,
                   label: t(item.labelKey),                 // resolved HERE, not by the host
                   href: navHref(item.path, true),
                   iconName: item.iconName,
               })),
           }]);
           // Deregister on unmount so the shell's sidebar stays clean.
           return () => { shellApi.registerNavGroups('traceboard', []); };
       }, [shellApi, t]);

       return null;
   }
   ```

   Preserve both details: the `[shellApi, t]` dependency array is what re-labels the shell
   sidebar in place when the locale changes, and the cleanup call with `[]` is what stops a
   stale group lingering after this remote unmounts. A new `NAV_ITEMS` entry therefore needs
   its `nav.*` key in **both** catalogs, plus its `iconName` present in `NAV_ICONS`
   (`src/layout/navIcons.tsx`), otherwise the shell renders a raw key beside a default icon.

8. **Verify.** In `pnpm dev`, switch language on the Settings page and confirm both languages
   render with no raw key strings anywhere, including the sidebar. In tests, mock
   `useTranslations` as `() => (key: string) => key` and assert on the **key**, not English
   copy, that is the shipped convention, and it keeps tests stable when copy changes.

## Process: Permissions (only when `False` is true)

> Confirm `src/permissions/` exists in this repo instance before following this section, the
> ReBAC files are only scaffolded when `False` was `true` at template
> time, along with `policy/traceboard.fga` and the
> `VITE_PERMISSIONS_API_URL` entries fenced by
> `{% if values.enableReBAC %}` in `rsbuild.config.ts`, `.env.*` and the
> `Dockerfile`.

1. **Read `fgaClient.ts` and `permissionsContext.tsx` in full first.** The browser holds no
   OpenFGA credentials and never calls it. `checkPermission` POSTs
   `{ user, relation, object }` to `VITE_PERMISSIONS_API_URL` + `/check` with an
   `Authorization: Bearer {token}` header; the Permissions API validates the token with Auth0,
   evaluates the OpenFGA `Check`, and returns `{ allowed: boolean }`. It **fails closed**: a
   non-OK response or a network error logs and returns `false` (SPA-I).

2. **Identify the relation and object.** OpenFGA tuples are `(user, relation, object)`. The
   model in `policy/traceboard.fga` defines `viewer`, `editor` and `admin` on the
   `app` type, with `can_view`/`can_edit`/`can_manage` derived from them. The default object is
   `app:traceboard` (`DEFAULT_OBJECT` in `permissionsContext.tsx`); pass a different
   `object` only when gating a specific resource instance, e.g. `order:${orderId}`. Pass the
   **raw** Auth0 `sub`: the provider and hook add the `user:` prefix themselves; passing
   `user:abc` yields `user:user:abc` and a permanent `false`.

3. **Mount the provider once, where Auth0 data is available.**

   ```tsx
   <PermissionsProvider userId={profile?.id} token={token}>…</PermissionsProvider>
   ```

   `usePermissionsContext()` **throws** outside a provider. That is intentional: a context that
   silently returned `false` would be indistinguishable from a real denial. If it throws, trace
   up to where the profile and token exist and wrap there, do not create a second ad hoc
   provider.

4. **Single check, `usePermissionsContext().check()`, or the reactive `usePermissions()`.**

   ```tsx
   const { check } = usePermissionsContext();
   const [canDelete, setCanDelete] = useState(false);

   useEffect(() => {
       let cancelled = false;
       check('editor', `order:${orderId}`).then((allowed) => { if (!cancelled) setCanDelete(allowed); });
       return () => { cancelled = true; };
   }, [orderId, check]);

   if (!canDelete) return null;   // hide, don't just disable, for destructive actions
   return <button onClick={() => onDelete(orderId)}>{t('orderDetail.deleteLabel')}</button>;
   ```

   `usePermissions(userId, relation, token, object?)` does the same thing reactively, returning
   `{ allowed, loading, error }` with `allowed: null` while in flight, use it when you need a
   loading state, and render `LoadingSpinner` rather than flashing the denied UI.

5. **Multiple relations for the same object, batch, don't loop.**

   ```tsx
   const { checkMany } = usePermissionsContext();
   const permissions = await checkMany(['viewer', 'editor', 'admin'], `order:${orderId}`);
   // { viewer: true, editor: false, admin: false }
   ```

   `checkMany` fans out via `Promise.all` inside `fgaClient.ts`'s `checkPermissions`; calling
   `check()` N times from a component duplicates that fan-out and loses the single
   `Record<string, boolean>` result shape.

6. **Never treat the client result as the only gate.** The check controls *visibility or
   enablement* of UI, nothing more. Whatever the gated control triggers is a REST call to a
   backing API, and **that** service must independently re-run the equivalent authorization
   check before performing the mutation. There is no BFF in this repo, so there is no
   in-repo place to add that check, if you cannot confirm the backing endpoint enforces it,
   say so explicitly in your output and recommend it as a required follow-up.

   ```ts
   // ❌ The client check is a UX hint, not a security boundary.
   async function deleteOrder(orderId: string) {
       await api.delete<null>(`/orders/${orderId}`);   // vulnerable if the API doesn't re-check
   }
   ```

7. **The unauthenticated case is already handled.** `check`/`checkMany` return `false` (or an
   all-`false` map) when `userId` or `token` is undefined, don't wrap every call site in a
   redundant `isAuthenticated` branch; trust the short-circuit in `permissionsContext.tsx`.

8. **Verify.** `VITE_PERMISSIONS_API_URL` is build-time like everything else (SPA-F): it must
   be present in `.env.development`, `.env.production`, `rsbuild.config.ts` `source.define`,
   `skeleton-rebac/src/vite-env.d.ts`, the `Dockerfile` `ARG`/`ENV` pair and
   `build-deploy.yml`'s `build-args`: no Helm override will supply it. Confirm the gated
   control hides/shows based on a real `/check` response in the network tab, not a stubbed
   `true`. `vitest.config.ts` `define`s it as `http://permissions.test`, so assert against that
   host in tests.

## Common Rationalizations

- "It's just one string, I'll hardcode it and add i18n later", there is no reliable "later"
  pass that catches every hardcoded string; add both locale keys in the same commit.
- "I'll add the English key now and get the Spanish translation from someone tomorrow", that
  ships a raw key to half your users. Put a best-effort translation in and flag it for review.
- "The embedded entry needs its own `LocalizationProvider` so translations definitely work",
  it doesn't, and that is exactly what breaks the shell's language switcher for this app.
  `MicroAppNamespaceProvider` joins the shell's provider (SPA-A).
- "I'll pass the raw `labelKey` to `registerNavGroups` and let the shell translate it", the
  shell has never seen this app's catalogs. Resolve labels in `NavRegistrar`.
- "This permission check is just a minor UI convenience, the backend doesn't really need to
  check too", irreversibility, not UI prominence, determines whether server-side enforcement
  is required. If the action mutates or exposes data, the API must check.
- "I'll call `check()` three times instead of `checkMany()`, it reads better", it triples the
  round trips and drifts from the batch pattern.
- "I'll disable the button instead of hiding it, so users know the feature exists", fine for
  non-destructive actions; for destructive ones prefer `return null`, so a disabled-but-visible
  control doesn't invite probing.

## Red Flags

- A JSX literal containing English (or any language) text with no `t(...)` wrapper
- A key present in `en/*.json` but absent from `es/*.json`, or vice versa; or a key added as a
  **nested object** when the catalogs are flat dotted keys
- `useTranslations('traceboard')` with a re-typed literal instead of `I18N_DOMAIN`
- Any `fetch`/dynamic `import()` of a locale JSON at runtime instead of the static imports in
  `App.tsx` and `src/Console.tsx`
- `LocalizationProvider`, `ThemeProvider`, `RouterProvider` or `ShellLayout` anywhere reachable
  from the embedded entry
- `registerNavGroups` called with an unresolved `labelKey`, a missing cleanup call, or a
  dependency array that drops `t`
- A `NAV_ITEMS` entry whose `iconName` has no matching key in `NAV_ICONS`
- Any `fetch` targeting an OpenFGA host, or an OpenFGA SDK import, in browser code, the only
  permitted network target for a permission check is `VITE_PERMISSIONS_API_URL`
- A `user:`-prefixed id passed into `check`/`usePermissions` (they add the prefix themselves)
- A mutation-triggering call behind a permission check with no evidence the backing API
  re-checks server-side
- Sequential `check()` calls for multiple relations on the same object instead of `checkMany()`

## Decision Defaults

| Decision | Default |
|---|---|
| New locale key naming | `{page}.{element}`, flat dotted key |
| Which files to touch for a new string | Both `public/locales/{en,es}/traceboard.json`, same commit |
| Which i18n provider | `LocalizationProvider` standalone (`App.tsx`), `MicroAppNamespaceProvider` embedded (the MF entry), never both, never swapped |
| Domain argument | `I18N_DOMAIN` imported from `src/navigation.ts` |
| Locale switching | `useLocale().setLocale`, never component state |
| Nav label translation | Resolved by `NavRegistrar` before `registerNavGroups`; cleanup registers `[]` on unmount |
| Single vs. batch permission check | `checkMany()` whenever more than one relation is needed for the same render |
| Object string | `app:traceboard` unless gating a specific resource instance, e.g. `order:${orderId}` |
| Gated control on `false` | Hide (`return null`) for destructive/irreversible actions; disable with a reason for non-destructive ones |
| Server-side enforcement | Always required in addition to the client check, flag explicitly if it cannot be confirmed |
| Test assertions on copy | Assert on the key (`t` mocked as identity), never on English text |

## Constraints & Boundaries

- Do not add a locale key to only one language file, even temporarily.
- Do not nest catalog keys, the catalogs are flat, and `t('a.b')` looks up the literal
  `"a.b"` path.
- Do not fetch or dynamically import a catalog at runtime (SPA-E).
- Do not mount a second `LocalizationProvider` (or `ThemeProvider`/`RouterProvider`/
  `ShellLayout`) in the embedded tree (SPA-A).
- Do not import or call any OpenFGA SDK/endpoint directly from `src/` (SPA-I).
- Do not add permission-check logic outside `src/permissions/` unless you are extending
  `fgaClient.ts`/`permissionsContext.tsx` themselves, component code consumes
  `usePermissionsContext()`/`usePermissions()`, it does not reimplement the fetch-and-check
  flow.
- Do not edit `policy/traceboard.fga` to invent a new relation without the platform
  permissions team, the model is applied to a shared store
  (``) used by every app.
- Do not assume `False` is enabled, check that `src/permissions/` exists
  in the actual repo before writing any permission code.

## Error Recovery

1. A string renders as a raw key (literally `orders.refreshLabel` on screen) → the key exists
   in code but not in the catalog, there's a typo between `t()` and the JSON path, or the
   domain passed to `useTranslations` is wrong. Diff them exactly.
2. A string is correct in English but missing or wrong in Spanish → the `es` catalog wasn't
   updated in the same change. Add it now; don't defer.
3. The shell's language switcher changes the shell's strings but not this app's, or
   `useLocalizationContext()` is `undefined` → a second `LocalizationProvider` in the embedded
   tree instead of `MicroAppNamespaceProvider`, or `@gradera/platform-sdk/i18n` lost its
   `singleton`/`eager` share (SPA-A / SPA-C).
4. The shell's sidebar shows a raw key, or a stale group after navigating away → the `nav.*`
   key is missing from a catalog, or `NavRegistrar`'s cleanup no longer calls
   `registerNavGroups('traceboard', [])`.
5. `usePermissionsContext must be used within a <PermissionsProvider>` → the tree is missing
   the wrapper above that component. Trace up to where Auth0/shell profile data is available
   and wrap there; do not add a second provider.
6. Every permission check returns `false` for a user who should be allowed → check the network
   tab: is the `/check` request firing at all, and to the right host? Then check
   `VITE_PERMISSIONS_API_URL` was actually baked in (SPA-F, six places, rebuild required),
   that the token is a valid unexpired bearer and not `undefined`, and that the `sub` was
   passed **without** the `user:` prefix.
7. A permission-gated action succeeds although the UI said `false` → the backing REST API has
   no server-side check and the client check was the only gate. Report it as a security
   follow-up on the API service; it cannot be fixed in this repo.
8. Uncertain whether the backing API enforces the same check → do not assume it does. State
   the gap explicitly in your output and recommend it as a required follow-up before the
   feature is considered complete.
