---
name: repo-discovery
description: Learn this React SPA's layout and conventions before writing a spec or code. Load at the start of /spec and /build.
---

# Repo discovery

- Stack: React 19, Rsbuild, React Router 7, TanStack Query 5, Tailwind tokens, Vitest, pnpm.
- Pages are declared in `src/app.manifest.json` (routes and sidebar are derived – `src/navigation.ts`). Bespoke pages register in `src/manifest/bespokePages.ts`.
- Shared UI: `src/components/ui/` (PageHeader, Surface, CardGrid, AppCard, DataTable, AppForm, Field, Button, EmptyState, NavTabs, Icon).
- Data: `src/api/useApiQuery.ts` + `src/api/api-catalog.json`; demo JSON in `public/api/`.
- Two render modes: standalone (`bootstrap.tsx`, demo mode when no Auth0 domain) and embedded (`Console.tsx`). Never break either.
- Gate: `pnpm verify` = typecheck + lint + ui:verify + test.
- Write a short "Repo context" section at the top of `plan.md`.
