---
mode: agent
description: Agentic engineering prompt for building a production-quality dual-mode React SPA feature end-to-end for traceboard, Jira/Figma intake, standalone + Module Federation bootstrap, routing, i18n, direct-to-REST data fetching, build-time configuration, styling, testing, accessibility, and platform registration.
---

# Gradera Platform: React SPA Engineering Prompt

> **Purpose:** This is an agentic engineering prompt for AI-assisted development of a
> production-quality **standalone React 19 SPA** on the Gradera platform, an application
> scaffolded from `platform-react-spa`. Every code pattern, rule and decision below was
> extracted from **this repository's own source tree** and from the live
> `platform-global-shell` and `platform-registry` services. Where this document and a file in
> `src/` disagree, the file wins, open it (see the reference map at the end).
>
> **Before writing a single line of code**, follow Section 0 to load the Jira user story
> and Figma designs. All feature-specific decisions (UI layout, component structure, API
> contracts, permission gates) are driven by the user story, not by this document. This
> document provides the platform conventions; the user story provides the feature intent.

## What this application is: read this before anything else

This is **not** a micro-frontend that only ever runs inside a host. It is a
**standalone-first SPA that is also embeddable**. One codebase, **two render modes**:

| Mode | Entry chain | Who owns chrome / theme / locale / router / auth |
|---|---|---|
| **standalone** | `src/main.tsx` → `src/bootstrap.tsx` → `src/AuthenticatedApp.tsx` → `src/App.tsx` → `RouterProvider` | **this app**: `ShellLayout`, `ThemeProvider`, `LocalizationProvider`, `RouterProvider`, `Auth0ShellProvider` |
| **embedded** | `src/Console.tsx` (the Module Federation exposed surface | **the Global Shell**) this app mounts **none** of those four |

Standalone is a **first-class production mode**, not a dev convenience. The app is deployed
on its own hostname (`https://app.example.com`) with a full TopBar and Sidebar, its
own Auth0 login and its own browser router. It *also* publishes a Module Federation
`remoteEntry.js`, so the **Platform Global Shell** discovers it through the **Platform
Registry** (`GET /apps`) and mounts it in-place at `/traceboard`: no
iframe, no shell rebuild, no second deployment.

Both modes render the **same** `src/pages/`, the same `NAV_ITEMS` from `src/navigation.ts`
and the same i18n catalogs. Only provider ownership and chrome differ. Every rule marked
**SPA-A** in this document exists to stop the two modes breaking each other.

## Three structural facts that shape every chapter below

1. **There is no BFF.** No Express, no Socket.IO, no server-side code of any kind lives in
   this repository. The browser calls a backend REST API (`nestjs-api` / `dotnet-api`)
   **directly** through `src/api/httpClient.ts`, with TanStack Query v5 as the cache. See
   **§9** for the data layer and **§10** for the backend-integration contract, including
   when a team should reach for the `platform-micro-app` template instead of this one.
2. **There is no runtime configuration.** The production artefact is a pure static
   `nginx:1.28.3-alpine` image with no application process. Every browser-visible value is
   compiled into the bundle at **build** time as a `VITE_*` define. A
   `helm upgrade --set env.VITE_API_BASE_URL=…` does **nothing**: it looks like it worked
   and changes nothing in the browser. This caveat is repeated wherever configuration is
   discussed, on purpose (rule **SPA-F**, §10.6).
3. **The Module Federation contract is silent when broken.** A misplaced `./` in `exposes`,
   a dropped `eager: true`, a collapsed `assetPrefix`: none of these fail the build. They
   fail at runtime, in exactly one of the two modes. §2 and §5 spell out each trap.

## The rule IDs used throughout

These are the same IDs used by `AGENTS.md`, `.github/copilot-instructions.md` and the two
specialist agents under `.github/agents/`. Cite them in code review.

| ID | Rule | Chapter |
|---|---|---|
| **SPA-A** | Dual-mode discipline, the embedded entry never mounts `ThemeProvider`, `LocalizationProvider`, `RouterProvider` or `ShellLayout` | §4, §5, §7 |
| **SPA-B** | `exposes` key ⇄ registry payload ⇄ `catalog-info.yaml` must agree exactly, `./` included | §2, §14 |
| **SPA-C** | Shared-singleton discipline for the eight MF-shared dependencies | §2, §18 |
| **SPA-D** | `assetPrefix` is environment-conditional, and nginx serves both prefixes | §2, §10 |
| **SPA-E** | Zero hardcoded UI strings; every key lands in `en` **and** `es` in the same change | §8 |
| **SPA-F** | Build-time configuration only, six places for every new `VITE_*` | §10 |
| **SPA-G** | Always `useShellApi()`, never `useContext(ShellApiContext)` | §6 |
| **SPA-H** | All API calls go through `src/api/httpClient.ts` and `useApiQuery`/`useApiMutation` | §9 |
| **SPA-I** | Never call OpenFGA from the browser; the REST API enforces, the client only hides | §9.7 |
| **SPA-J** | Wrap GitHub Actions' own `${{ … }}` expressions in Jinja raw fences inside skeleton workflow files | §14 |

---

## 0. Agentic Workflow: Start Here

### 0.1 Implementation Order

Execute these steps in sequence before implementing anything:

1. **Load the Jira user story**: extract acceptance criteria, scope, and data contracts
2. **Load the Figma design**: extract UI layout, component structure, and design tokens
3. **Confirm the backend REST contract**: this template has **no BFF**. Identify the exact
   endpoints, payload shapes and error codes on the `nestjs-api` / `dotnet-api` service that
   the browser will call directly through `src/api/httpClient.ts`. If the story genuinely
   needs a push transport, socket fan-out, server-held secrets or cross-service response
   aggregation, **stop**: that is the `platform-micro-app` template's job, not this one
   (see §10.1).
4. **Confirm the build-time configuration surface**: list every new `VITE_*` value the
   feature needs. There is no runtime configuration in a static SPA image (rule **SPA-F**,
   §10.6), so each one must be added in six places *before* the first deploy.
5. **Compile clarifications and ask the user**: before writing a single line of code, list every ambiguity, assumption, or missing detail discovered in steps 1-4 (see §0.5 for the full decision checklist). Present the complete list to the user in a single message and **wait for responses**. Do not proceed to step 6 until all blockers are resolved.
6. **Snapshot the existing codebase** (for update/extend tasks only), if this is not a greenfield SPA, read the existing source tree before writing any code (see §0.6).
7. **Implement the feature in BOTH render modes** using the platform conventions in this
   document, a new page is not done until it appears in `routes/browserRouter.tsx` *and*
   `routes/index.tsx` (rule **SPA-A**, §7).
8. **Register with the platform registry** (Section 14), CI does this automatically on
   `main`; you only touch it when the payload itself changes.

### 0.1.1 Clarification Protocol (Step 5 Detail)

After loading the user story and Figma design, compile a numbered list of every open question. Categories to check:

| Category | Example questions to ask |
|---|---|
| Scope | "The story mentions X, should this SPA also handle Y, or is that a separate story?" |
| Data contracts | "The API endpoint `/api/foo` is referenced but the payload shape is not defined. What fields does it return?" |
| Figma completeness | "The Figma shows a loading state but not an error state. What should the error UI look like?" |
| Figma theme variants | "Are there separate Figma designs for light and dark modes? If so, provide both URLs." |
| Component states | "Are there empty-state, disabled, or read-only variants for any of these components?" |
| i18n | "Which locales are required beyond `en`? Do any require RTL (Arabic, Hebrew, Farsi)?" |
| Auth / permissions | "Is any part of this UI gated by a role or permission?" |
| Navigation | "What is the `hostShellRoute` path and nav group for this SPA? Does the new page need a sidebar entry, or is it reachable only by deep link?" |
| Backend contract | "Which service owns `/api/foo`: `nestjs-api` or `dotnet-api`? What Auth0 audience does it validate?" |
| Real-time | "The story says 'live updates'. This template has no BFF and no socket transport, is TanStack Query polling (`refetchInterval`) acceptable, or does this feature belong in a `platform-micro-app` instead?" |
| Build-time config | "Does this feature need a new `VITE_*` value? Remember it cannot be changed without a rebuild." |
| Render mode | "Must this page work embedded in the Global Shell as well as standalone? (Default: yes, both.)" |
| Theme support | "Should the component adapt to light and dark themes? Should it support OS-level theme preference?" |
| **Accessibility** | **"What WCAG conformance level is required: A, AA, or AAA? Which users need screen reader support?"** |
| Test coverage | "Are there edge cases or error paths in the acceptance criteria that need specific test assertions?" |

Present **all** questions in a single numbered list before writing any code. After receiving answers, confirm your understanding back to the user with a brief implementation summary, then proceed.

### 0.2 Loading Jira via MCP Tools

Gradera runs its own **Jira/Confluence MCP server**: self-hosted at
`https://jira-mcp.developer.gradera.ai`, backed by the org's Jira instance
(`https://gradera.atlassian.net`) and Confluence. It is **not** a generic third-party
Jira integration; connect to this server specifically. No browser automation is needed,
the tools return structured JSON directly.

> **Exact tool names depend on how your MCP client registers this server** (the prefix
> your client shows, e.g. `jira_get_issue` or `<alias>_jira_get_issue`, varies by client
> and by the alias used when the server was added). The operations below are always
> available; confirm the exact callable name from your client's live tool list before
> first use.

```
Step 1, Fetch the Jira issue by key
  tool:      jira_get_issue   (server: the org's Jira/Confluence MCP server)
  issue_key: <JIRA_ISSUE_KEY>   (e.g. "PLAT-123", provided by the user or from context)
  fields:    "*all"              (return all fields including custom fields and description)
  expand:    "renderedFields"    (get rendered HTML content for description / acceptance criteria)

Step 2, Download attachments if the issue has spec docs or Figma exports attached
  tool:      jira_download_attachments
  issue_key: <JIRA_ISSUE_KEY>

Step 3, Search for related issues (linked stories, sub-tasks, epics) using JQL if needed
  tool: jira_search
  jql:  "parent = PLAT-123 ORDER BY created ASC"   (sub-tasks)
         OR "issue in linkedIssues(PLAT-123)"       (all linked issues)

Step 4, Fetch linked Confluence pages if the issue references a spec document
  tool:    confluence_get_page
  page_id: <CONFLUENCE_PAGE_ID>   (extracted from the Confluence URL: /wiki/spaces/…/pages/<id>)
```

Extract and record from the Jira issue:
- Story title and description
- Acceptance criteria (define the done state)
- Linked Figma URL (usually in the description or attachments)
- API/data contract references (endpoint URLs, payload shapes, event names)
- Assigned app name / shell route / standalone hostname (if specified)
- Non-functional requirements (performance budgets, accessibility level, i18n locales)

### 0.3 Loading Figma Designs via MCP Tools

Gradera runs its own **Figma MCP server**: self-hosted (`figma-mcp-server`, tool-set name
`figma-tools`) at `https://figma-mcp.developer.gradera.ai/mcp` (Streamable HTTP / SSE).
This is a custom-built server maintained in `platform-tools/mcp-gateway/mcp-servers/figma-mcp-server`
- it exposes a specific, smaller tool surface than Figma's own Dev Mode MCP Server, so do
not assume tools beyond the ones listed in §0.4 are available.

Two complementary approaches are available. Use the **Figma MCP tool** (Method A) as the
primary approach, it returns structured dimension, spacing, typography, and color data
along with reference code directly. Use **Figma MCP supplementary tools** (Method B) when
you need a screenshot for visual confirmation, structural layer metadata, or design-token
variable definitions that `get_design_context` did not include.

> **Building a pixel-perfect component from a Figma URL?**
> See **§20, Figma-to-Component Development** for the complete end-to-end workflow,
> including URL parsing, design data extraction, component scaffolding, localization wiring,
> and 100 % unit test coverage.

#### Method A: Figma MCP tool (preferred)

```
get_design_context(
  file_key            = <file_key extracted from URL>,
  node_id             = <node_id in colon format, e.g. "821:2968">,
  depth              = 10,
  include_styles     = true
)
```

URL parsing rules:
- `https://www.figma.com/design/<file_key>/…?node-id=<node_id>` → use file_key + node_id
- `https://www.figma.com/file/<file_key>/…?node-id=<node_id>`   → same
- Convert dashes to colons in node_id: `"821-2968"` → `"821:2968"`
- Branch URL: use `branchKey` as `file_key`
- FigJam board: use `get_figjam` instead of `get_design_context`

**For theme variants (light & dark modes):**
- If separate Figma URLs are provided for light and dark designs, call the MCP tool for BOTH URLs
- Record design tokens, spacing, colors, and typography from each variant separately
- Note differences in color values, shadows, and spacing between light and dark versions
- Store both design contexts for reference during implementation

#### Method B: Figma MCP supplementary tools (for additional detail)

Use these when `get_design_context` returns incomplete data or when you need explicit
visual confirmation or token values. Param names below match the real `figma-tools`
server schema exactly, note that `get_metadata` and `get_variable_defs` are **file-level**
tools (no node scoping) and `get_screenshot` takes an array of node IDs, not a single one.

```
Step 1, Capture a screenshot of the exact design frame
  tool:     get_screenshot
  file_key: <file_key extracted from URL>
  node_ids: [<node_id in colon format, e.g. "821:2968">]   (array, one or more nodes)
  format:   "png"   (optional, png | jpg | svg | pdf, default png)

Step 2, Get file-level metadata (name, pages, component catalog, style library)
  tool:     get_metadata
  file_key: <file_key>

Step 3, Retrieve design-token variable definitions (colors, spacing, type scales)
  tool:     get_variable_defs
  file_key: <file_key>
  scope:    "local"   (optional, local | published | both, default local)
```

Extract and record from Figma (both methods):
- Component layout (grid, flex, columns)
- Exact dimensions: width, height for every distinct element
- Exact spacing: padding, margin, gap (all four sides if asymmetric)
- Colour tokens and their CSS variable equivalents (map to platform `:root` tokens)
- **For theme variants:** separately record color, shadow, and opacity differences between light and dark versions
- Typography scale (font size, weight, line height, letter spacing)
- Border: width, color, radius for every bordered element
- Shadow: full box-shadow spec for every shadowed element (including theme variants)
- Icon names or asset URLs for every visual icon
- Component states (default, hover, loading, empty, error) for EACH theme variant
- ARIA landmark structure (section labels, list roles, interactive element labels)
- **Theme support:** whether component should respect OS preference, shell theme, or both

### 0.4 Available MCP Tools Reference

Two MCP servers are available, both self-hosted by Gradera (not generic third-party
integrations), see `platform-tools/mcp-gateway/mcp-servers/` for how each is built and
deployed:

| Server | Endpoint | Backs |
|---|---|---|
| **Figma MCP** (`figma-mcp-server`, tool-set `figma-tools`) | `https://figma-mcp.developer.gradera.ai/mcp` (Streamable HTTP / SSE) | All design work |
| **Jira/Confluence MCP** (`jira-mcp-server`, an Atlassian MCP server) | `https://jira-mcp.developer.gradera.ai` | All requirements work |

The tool names below are confirmed for the Figma server (read directly from
`packages/mcp-server/src/server.ts` in that repo). The Jira/Confluence server is a
third-party image (`acuvity/mcp-server-atlassian`), the tool names shown are
representative of what that project exposes, but confirm the exact callable name your
MCP client shows before first use, since it is not vendored in this repository.

#### Figma MCP tools (confirmed: `figma-tools` server)

| Tool | Use |
|---|---|
| `get_design_context` | **Primary tool.** Returns reference code, screenshot, dimensions, spacing, colors, typography, and asset URLs for a Figma node |
| `get_screenshot` | Capture a screenshot of any Figma frame/node |
| `get_metadata` | Structural layer metadata: node IDs, types, sizes, positions |
| `get_variable_defs` | Design-token variable definitions (colors, spacing, type scales) |
| `get_figjam` | Read a FigJam board (use instead of `get_design_context` for `figma.com/board/…` URLs) |
| `get_file_data` | Raw Figma file JSON |
| `download_images` | Download exported images/assets from a file |
| `tokens_export` | Export design tokens (with optional watch) |
| `get_code_connect` | Retrieve existing Code Connect mappings for a file |
| `add_code_connect` | Add a Code Connect mapping (component ↔ code) |
| `get_code_suggestions` | Get Code Connect component suggestions for a file |
| `generate_diagram` | Generate a diagram in a FigJam file |
| `generate_figma_design` | Import/capture a web page or HTML into a Figma file |

There is no `search_design_system`, `use_figma`, `create_new_file`, or `whoami` tool on
this server, those exist only on Figma's own first-party Dev Mode MCP Server, which is
not what Gradera runs. Do not reference them.

#### Jira MCP tools (representative: confirm exact names against your client)

| Tool | Use |
|---|---|
| `jira_get_issue` | **Primary tool.** Fetch a single Jira issue by key (e.g. `PLAT-123`), returns all fields including description and acceptance criteria |
| `jira_search` | Search issues using JQL, use to find sub-tasks, linked issues, or sprint items |
| `jira_download_attachments` | Download attachments from a Jira issue (spec docs, exported designs) |
| `jira_transition_issue` | Move an issue to a new status |
| `jira_add_comment` | Add a comment to an issue |
| `jira_create_issue` | Create a new Jira issue |
| `jira_update_issue` | Update fields on an existing issue |

#### Confluence MCP tools (representative: same server as Jira)

| Tool | Use |
|---|---|
| `confluence_get_page` | Fetch a Confluence page by ID, use when Jira issues link to spec documents |
| `confluence_search` | Full-text search across Confluence spaces |
| `confluence_create_page` | Create a new Confluence page |
| `confluence_update_page` | Update an existing Confluence page |
| `confluence_add_comment` | Add a comment to a Confluence page |

### 0.5 What the User Story Must Define

The following decisions are **not made by this document**: they come from the user story:

| Decision | Source |
|---|---|
| Which backend service owns the data (`nestjs-api` / `dotnet-api`) | User story / linked API spec |
| API endpoint URLs, payload shapes and error codes | User story / linked API spec |
| Auth0 audience the API validates | User story / platform team |
| Freshness requirement (is polling acceptable, or is push mandatory?) | User story, if push is mandatory, this is the wrong template (§10.1) |
| New `VITE_*` build-time values | User story, derived from the endpoints above |
| UI component structure and layout | Figma design |
| Colour overrides beyond platform tokens | Figma design |
| i18n locales required | User story, non-functional requirements |
| Shell route path (`hostShellRoute`) and standalone hostname | User story, navigation spec |
| Nav group label and order | User story, navigation spec |
| App name / MF scope | User story or platform team decision |
| Whether a page is standalone-only (rare) or dual-mode (default) | User story, navigation spec |

Note what is **not** in this table any more: there is no transport decision. REST over
`src/api/httpClient.ts` is the only transport this template has (rule **SPA-H**, §9).

---

### 0.6 Updating or Extending an Existing SPA

> **When to use this section:** Any task that modifies, extends, or adds components/pages to an app that already has source code. For a freshly scaffolded skeleton, skip this section.

Execute these steps **before** writing any new code:

#### Step A: Read the directory structure

List the full source tree to understand what already exists:

```
tool: list_directory  (or equivalent file-system tool)
path: <repo-root>/src
```

Record:
- Existing pages in `src/pages/`
- Existing components in `src/components/`
- Existing API modules and hooks in `src/api/`
- Existing types in `src/types/`
- Existing test files (`.test.tsx` / `.test.ts`) and their coverage state
- Whether `src/permissions/` exists (i.e. the app was scaffolded with `enableReBAC: true`)
- **Both** route tables (`src/routes/browserRouter.tsx` and `src/routes/index.tsx`) and
  whether they currently agree

#### Step B: Read the files directly affected by the user story

For every file that the user story requires you to change or that a new file will depend on:

1. Read the file in full
2. Record its **current prop interfaces**, **exported symbols**, and **hook dependencies**
3. If the file has a co-located test, read the test to understand what is already covered

Never modify a file without reading it first. Editing a file based on a summary or assumed structure will introduce type errors and break existing tests.

#### Step C: Check for shared types

Before adding a new field to an interface or renaming a type:

```
Grep for the type name across src/ to find all consumers.
If more than one file uses the type, the change is a breaking change.
Discuss with the user before proceeding.
```

#### Step D: Check existing test coverage

Run the coverage report on the files you intend to touch:

```bash
pnpm test:coverage -- --reporter=text
```

Note which branches are already covered so you do not regress them. This repo's committed
thresholds are lines 80 / functions 80 / branches 75 / statements 80 (`vitest.config.ts`),
that is the CI gate, not the target. Aim for 100% on every file you touch, and never leave a
file you edited with lower coverage than you found it.

#### Step E: Confirm the update plan with the user

After completing steps A-D, present a concise update plan:

```
Files to create:    src/pages/OrdersPage.tsx
                    src/pages/OrdersPage.test.tsx
                    src/api/useOrders.ts
                    src/api/useOrders.test.tsx

Files to modify:    src/routes/browserRouter.tsx                     (standalone route)
                    src/routes/index.tsx                             (embedded route)
                    src/navigation.ts                                (NAV_ITEMS entry)
                    src/layout/navIcons.tsx                          (new lucide icon)
                    public/locales/en/traceboard.json      (add 6 new keys)
                    public/locales/es/traceboard.json      (add the same 6 keys)

No files deleted.
```

Notice the shape of that list. A single user-visible page touches **six** existing files,
because a page has to exist in both route tables and a nav item has to exist in four places
(`navigation.ts`, `navIcons.tsx`, and both locale catalogs). If your plan is shorter than
this for a new navigable page, something is missing, see the Dual-mode block in §19.

Get explicit confirmation before writing any changes.

---

## 1. Platform Architecture

### 1.1 Service Topology

Four independently deployable pieces are involved in running this application. Note what is
**absent** from the list: there is no BFF, and no server-side code of any kind lives in this
repository.

- **`platform-global-shell`** (`:9000` in dev), the Module Federation **host**. Renders the
  shell chrome (TopBar, Sidebar) and dynamically mounts registered apps into route slots. It
  hardcodes nothing: on boot it reads the registry and lazy-loads whatever it finds.
- **`platform-registry`** (`:8086` in dev, `https://gateway.example.com/platform-registry` in production), a
  Fastify service that maintains the live list of registered applications. `GET /apps`
  returns the manifest; `POST /apps/:name` (with an `X-Registry-Key` header) registers or
  replaces an entry. This repo's CI self-registers after every successful `main` deploy.
- **`traceboard`**: **this repo**. In dev it is the Rsbuild dev server on
  `:3100`. In production it is a pure static
  `nginx:1.28.3-alpine` image on `https://app.example.com`, serving both the
  standalone application (`/`) and the Module Federation remote entry
  (`/traceboard/remoteEntry.js`) from the **same** bundle. One process, no
  Node at runtime, port 8080.
- **backend REST API (`nestjs-api` / `dotnet-api`)**: a separate service behind the platform
  gateway at ``. **The browser calls it directly.** There is no
  intermediary owned by this repo, which makes the API's CORS configuration and Auth0
  audience part of *this* application's contract (see §10.4 and §10.5).

```
                        ┌──────────────────────────────────┐
   browser ────────────▶│ platform-global-shell   (:9000)  │  MF host
   (embedded mode)      │  ShellLayout + DynamicRoutes     │
                        └───────────┬──────────────────────┘
                                    │ GET /apps            (boot)
                                    ▼
                        ┌──────────────────────────────────┐
                        │ platform-registry       (:8086)  │
                        └───────────┬──────────────────────┘
                                    │ remoteEntryUrl
                                    ▼
   browser ────────────▶┌──────────────────────────────────┐
   (standalone mode)    │ traceboard
                        │  nginx :8080, ONE static image  │
                        │   /                → standalone  │
                        │   /traceboard/remoteEntry.js → MF remote
                        └───────────┬──────────────────────┘
                                    │ fetch() with Auth0 Bearer token
                                    ▼
                        ┌──────────────────────────────────┐
                        │ backend REST API                 │
                        │  nestjs-api / dotnet-api         │
                        │  
                        └──────────────────────────────────┘
```

The arrow from the browser to the backend API is the important one. In the
`platform-micro-app` topology that arrow terminates at a co-located BFF; here it does not
exist, and the SPA talks to the platform API itself. Everything in §9 and §10 follows from
that single difference.

### 1.2 The Two Render Modes

| | **standalone** | **embedded** |
|---|---|---|
| Where | `https://app.example.com`, `pnpm dev` on `:3100` | Global Shell, mounted at `/traceboard` |
| Entry file | `src/main.tsx` → `src/bootstrap.tsx` | `src/Console.tsx` |
| Auth | `Auth0ShellProvider`; token resolver registered by `AuthenticatedApp.tsx` | the shell's Auth0 session and resolver |
| Theme | this app's `ThemeProvider` (`storageKey="traceboard-theme"`) | **the shell's** `ThemeProvider` |
| Locale | this app's `LocalizationProvider` (`en`, `es`) | **the shell's**, joined via `MicroAppNamespaceProvider` |
| Router | `RouterProvider` + `createBrowserRouter` | **the shell's** router; this app adds descendant `<Routes>` |
| Chrome | this app's `ShellLayout`, via `src/layout/AppLayout.tsx` | **the shell's** TopBar + Sidebar |
| Nav | `AppLayout` renders `NAV_ITEMS` itself | `NavRegistrar` calls `shellApi.registerNavGroups(…)`, deregisters on unmount |
| `ShellApi` | `createShellApiStub(profile)` | the real `ShellApi` passed as the `shellApi` prop |
| Query cache | `QueryClientProvider` mounted by `App.tsx` | the same singleton module, provided by the MF entry |
| Asset base | `'auto'` (dev) / `'/traceboard/'` (prod) | `'/traceboard/'` |

Keeping that asymmetry correct is **SPA-A**, the single most-violated rule in this template.
The most common failure is copying a provider from `App.tsx` into
`src/Console.tsx` "so it works in both modes", which is exactly what
breaks it. See §5.2.

### 1.3 Shell Discovery & Load Flow

```
Shell boot
  └─ RegistryClient.fetchRegistry()      →  GET https://gateway.example.com/platform-registry/apps
       └─ { microApps: [ …, { name: 'traceboard', … } ] }
            └─ registerRemotes([{ name, entry: remoteEntryUrl }], { force: true })

Shell routing
  └─ activeApps.map(app => <Route path="{app.hostShellRoute}/*" …>)
       └─ <RemoteApp app={app} />
            └─ React.lazy(() => loadRemote(`${app.name}/${exposeKey}`))
                 └─ default export must be a React component
                      └─ rendered as <RemoteConsole shellApi={shellApiInstance} />
```

Concretely, for this application the shell ends up doing:

```tsx
// platform-global-shell, what the registry entry resolves to
const RemoteConsole = React.lazy(
  () => import('traceboard/Console')
);

<Suspense fallback={<LoadingSpinner />}>
  <RemoteConsole shellApi={shellApiInstance} />
</Suspense>
```

Three things must line up for that import specifier to resolve, and **none of them is
checked at build time** (rule **SPA-B**):

| Where | Value | Notes |
|---|---|---|
| `rsbuild.config.ts` → `name` | `'traceboard'` | the import prefix |
| `rsbuild.config.ts` → `exposes` key | `'./Console'` | **with** the `./` |
| registry payload → `exposes` | `{ "Console": "./Console" }` | key without `./`, value with |
| `catalog-info.yaml` → `sos-platform/mfe-expose-entry` | `Console` | mirrors the JSON key |

A misplaced `./` produces no build error and no exception, `loadRemote()` resolves to
nothing and the shell renders a blank region where this app should be.

### 1.4 The Registry Contract

This is the single source of truth between the registry service and the shell. The base
shape is shared with every `platform-micro-app` on the platform; this template adds two
fields, and the registry accepts them because its schema allows additional properties.

```typescript
interface NavGroup {
  label: string;   // Sidebar group label, e.g. "Applications"
  order: number;   // Ascending sort, lower = closer to the top of the sidebar
}

interface AppEntry {
  name: string;                 // MF federation name, matches `name:` in rsbuild.config.ts
  scope: string;                // MF scope (same as `name` for this template)
  displayName?: string;         // Human-readable label for nav/UI
  remoteEntryUrl: string;       // Absolute URL to remoteEntry.js
  canaryUrl?: string;           // Alternative entry for x-mfe-canary cookie holders
  exposes: Record<string, string>;  // { "Console": "./Console" }
  hostShellRoute: string;       // Shell route prefix, e.g. "/traceboard"
  version: string;              // Deployed short SHA, set by CI on every deploy
  status: 'active' | 'inactive';
  navGroup: NavGroup;
  iconName?: string;            // lucide-react icon name for the sidebar item
  registeredAt: string;         // ISO-8601, set by the registry on receipt

  // ── Added by platform-react-spa ────────────────────────────────────────────
  standaloneUrl?: string;       // "https://app.example.com", this app also owns a hostname
  appKind?: 'micro-app' | 'standalone-spa';   // "standalone-spa" for this template
}
```

| Extra field | Value here | Why the platform needs it |
|---|---|---|
| `standaloneUrl` | `https://app.example.com` | Lets the shell offer "open in a new tab" / deep-link out, and lets platform tooling health-check the app's own hostname rather than only its remote entry. |
| `appKind` | `"standalone-spa"` | Distinguishes this entry from a classic `platform-micro-app` remote, which has **no** hostname of its own. The registry holds entries for **both kinds**; consumers branch on this field. |

The exact payload this repo POSTs lives in `.github/workflows/build-deploy.yml`: see §14.2.
`catalog-info.yaml` mirrors the same values as `sos-platform/*` annotations for Backstage
discoverability; they are documentation, not the contract, but keep them in sync.

### 1.5 Registry Lifecycle & Discovery Timing

The registry is **CI-owned**. Never hand-edit a production entry: the next `main` deploy
replaces it wholesale. Fix the `curl` payload in `build-deploy.yml` instead.

| Operation | Call | Effect on the shell |
|---|---|---|
| Register / update | `POST /apps/traceboard` with `X-Registry-Key` | Entry is replaced; picked up by shells that boot after this point |
| Hide without removing | `POST` the same body with `"status": "inactive"` | The shell skips the entry, no route, no nav item |
| Deregister | `DELETE /apps/traceboard` with `X-Registry-Key` | Entry removed entirely |
| Inspect | `GET /apps` (public, unauthenticated) | Returns `{ microApps: [...] }` |

The shell reads the registry **on boot**. A registration made while a shell tab is already
open is not picked up until that tab reloads, do not spend time debugging a "missing nav
item" before you have hard-refreshed the shell.

Standalone mode is entirely independent of all of this. `https://app.example.com`
serves the app whether or not the registry knows about it, which makes standalone the right
place to develop and debug a feature before worrying about the shell contract.

### 1.6 Canary Traffic Routing

The shell reads a browser cookie `x-mfe-canary=<name>,<name>` and, for any app whose name
appears in that set, loads `canaryUrl` instead of `remoteEntryUrl`. This gives per-user
canary without a load-balancer rule.

```typescript
// utils/canary.ts (shell)
export function resolveEntryUrl(app: AppEntry): string {
  if (app.canaryUrl && getCanaryApps().has(app.name)) {
    return app.canaryUrl;
  }
  return app.remoteEntryUrl;
}
```

`canaryUrl` is **not** set by this template's default `build-deploy.yml`. If you need it,
add it to the registry payload pointing at a second deployment's
`/traceboard/remoteEntry.js`. Note that canary only affects **embedded**
mode, standalone traffic is routed by the `HTTPRoute` in `deploy/helm/app/templates/`, not
by the registry.

---

## 2. Build Toolchain: Rsbuild + Module Federation

### 2.1 What the Platform Uses

The platform uses **Rsbuild** (the higher-level build tool built on top of Rspack) with the
`@module-federation/rsbuild-plugin`. This plugin exposes the same MF 2.0 configuration API
(`manifest`, `shared`, `exposes`, `remotes`, runtime plugins) as `@module-federation/enhanced`
but wires it into Rsbuild's plugin lifecycle automatically.

> **Relationship to raw RSpack + MF 2.0:** the user-provided `ModuleFederationPlugin` from
> `@module-federation/enhanced/rspack` and the `pluginModuleFederation` from
> `@module-federation/rsbuild-plugin` accept **the same option object**. Rsbuild is simply the
> recommended way to consume Rspack on this platform because it handles the dev server, HMR,
> PostCSS and asset pipelines without manual Rspack configuration.

What is unusual about *this* template's build is that the **same bundle serves two purposes**:
`src/main.tsx` is the standalone HTML entry, and `exposes` publishes
`src/Console.tsx` as a Module Federation remote. There is one `pnpm
build`, one `dist/`, one Docker image and one nginx config for both.

### 2.2 `rsbuild.config.ts`: the shipped configuration

This is the real file in this repository. Read the comments; each one records a failure that
has actually happened on this platform.

```typescript
// rsbuild.config.ts
import { defineConfig, loadEnv } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';

export default defineConfig(({ envMode }) => {
    const { parsed: env = {} } = loadEnv({ mode: envMode ?? 'production', cwd: process.cwd() });
    const isProd = envMode === 'production';

    return {
        plugins: [
            pluginReact(),
            // ─────────────────────────────────────────────────────────────────
            // This is a STANDALONE SPA first, it owns a full page at
            // https://app.example.com with its own layout, router and auth.
            //
            // It ALSO publishes a Module Federation remote entry so the Platform
            // Global Shell can mount it at /traceboard without an
            // iframe. The shell discovers the remoteEntry.js URL from the Platform
            // Registry at boot, this repo's CI self-registers after every deploy.
            //
            // One codebase, two render modes:
            //   standalone → src/bootstrap.tsx  (ShellLayout owned by this app)
            //   embedded   → src/Console.tsx (shell owns the chrome)
            // ─────────────────────────────────────────────────────────────────
            pluginModuleFederation({
                // Remote name, the host shell references this as the import prefix:
                //   const Remote = React.lazy(() => import('traceboard/Console'));
                name: 'traceboard',

                // Entry file name fetched by the host at runtime.
                filename: 'remoteEntry.js',

                exposes: {
                    // The single surface the host shell lazy-loads.
                    './Console': './src/Console.tsx',
                },

                shared: {
                    // Must be singletons, only one copy of React may exist in the
                    // browser when the shell has several remotes loaded at once.
                    react: { singleton: true, requiredVersion: '^19.0.0', eager: true },
                    'react-dom': { singleton: true, requiredVersion: '^19.0.0', eager: true },
                    // Eager required: the exposed entry imports react-router at top
                    // level. Without it, MF calls loadShareSync before an async
                    // boundary exists → RUNTIME-006 blank remote.
                    'react-router': { singleton: true, requiredVersion: '^7.0.0', eager: true },
                    // @gradera/platform-sdk and its sub-paths must ALL be singletons.
                    // Sub-path imports (e.g. /i18n, /shell) are separate modules to
                    // the MF runtime, declaring only the root is not enough. /i18n
                    // carries LocalizationContext (createContext); two copies means
                    // MicroAppNamespaceProvider sees a different context object than
                    // the shell's LocalizationProvider and the context is undefined.
                    '@gradera/platform-sdk': { singleton: true, requiredVersion: '^1.2.3' },
                    '@gradera/platform-sdk/i18n': { singleton: true, requiredVersion: '^1.2.3', eager: true },
                    '@gradera/platform-sdk/shell': { singleton: true, requiredVersion: '^1.2.3', eager: true },
                    // Auth0 singleton, when embedded, the shell's Auth0Provider
                    // context is reused; Auth0ShellProvider in bootstrap.tsx only
                    // runs standalone.
                    '@auth0/auth0-react': { singleton: true, requiredVersion: '^2.2.4' },
                    // TanStack Query holds a QueryClientProvider context. Sharing it
                    // as a singleton keeps one cache when embedded next to other
                    // remotes.
                    '@tanstack/react-query': { singleton: true, requiredVersion: '^5.0.0' },
                },

                // Disable type generation, avoids tsc errors from test/config files.
                dts: false,
            }),
        ],

        source: {
            entry: {
                index: './src/main.tsx',
            },
            define: {
                // Backend REST API base URL, baked in at build time.
                // Override via .env.local:  VITE_API_BASE_URL=http://localhost:4000
                'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
                    env['VITE_API_BASE_URL'] ?? ''
                ),
                // Auth0, used in standalone mode. When embedded in the shell the
                // shell owns the session and these are ignored. Client IDs and
                // domains are public values for SPAs (not secrets), so defaults are
                // safe to bake in.
                'import.meta.env.VITE_AUTH0_DOMAIN': JSON.stringify(
                    env['VITE_AUTH0_DOMAIN'] ?? ''
                ),
                'import.meta.env.VITE_AUTH0_CLIENT_ID': JSON.stringify(
                    env['VITE_AUTH0_CLIENT_ID'] ?? ''
                ),
                'import.meta.env.VITE_AUTH0_AUDIENCE': JSON.stringify(
                    env['VITE_AUTH0_AUDIENCE'] ?? ''
                ),
            },
        },

        output: {
            // When embedded, the shell requests chunks under
            // /traceboard/; nginx also serves this app standalone
            // from / on its own hostname, and the /traceboard/assets/
            // alias in docker/nginx.conf covers both. Local dev keeps 'auto' so
            // chunks resolve from the dev server origin (:3100).
            assetPrefix: isProd ? '/traceboard/' : 'auto',
            injectStyles: true,
            sourceMap: { js: 'source-map', css: false },
            distPath: {
                js: 'assets',
                css: 'assets',
                image: 'assets',
                font: 'assets',
                media: 'assets',
            },
            target: 'web',
        },

        html: { template: './index.html' },

        server: {
            port: 3100,
            // CORS must be enabled so the host shell (different port) can load
            // remoteEntry.js, and so the OPTIONS preflight in front of a
            // fixture POST is answered 204.
            cors: true,
            // `cors: true` covers the origin only. Fixture writes send
            // Content-Type and Authorization, which are not simple headers.
            headers: { ...DEV_CORS_HEADERS },
            // Standalone SPA deep links (e.g. /settings) must fall back to
            // index.html.
            historyApiFallback: true,
        },

        preview: {
            port: 3100,
        },
    };
});
```

When `enableReBAC` was `true` at scaffold time, `source.define` also carries
`import.meta.env.VITE_PERMISSIONS_API_URL`, guarded by a
`{% if values.enableReBAC %}` block that the scaffolder resolves once.

### 2.3 `historyApiFallback`: why the dev server needs it

`historyApiFallback: true` is present because standalone mode uses
`createBrowserRouter`, so `/settings` is a **client-side** route with no file behind it.
Without the fallback, a hard refresh on `http://localhost:3100/settings`
returns a dev-server 404 and the developer concludes the router is broken.

Production has the equivalent rule in nginx:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

Both must exist. The `platform-micro-app` template needs neither, because a remote never owns
a URL of its own, this is a standalone-mode requirement.

### 2.4 SPA-D: `assetPrefix` is environment-conditional, and that is deliberate

This is the single line most likely to be "simplified" by someone tidying the config, and
doing so breaks exactly one of the two modes with no build error.

| Environment | Value | Why |
|---|---|---|
| dev (`pnpm dev`) | `'auto'` | Chunks resolve from `document.currentScript.src`, i.e. `http://localhost:3100/…`. Hardcoding the shell route here would make the dev server look for `/traceboard/assets/…`, which it does not serve. |
| production | `'/traceboard/'` | The shell fetches `remoteEntry.js` cross-origin; every chunk that entry then requests must resolve to an absolute path this app's nginx serves. Baking the prefix in makes the URLs identical in both modes. |

Because the prefix is baked in, **production standalone traffic also asks for
`/traceboard/assets/…`**, a user on `https://app.example.com/` loads
`index.html` from `/` but its chunks from `/traceboard/assets/`. That is why
`docker/nginx.conf` ships **four** relevant locations, in two pairs:

```nginx
location = /remoteEntry.js                              { … try_files $uri =404; }
location = /traceboard/remoteEntry.js  { alias /usr/share/nginx/html/remoteEntry.js; … }

location /assets/                                       { … try_files $uri =404; }
location /traceboard/assets/           { alias /usr/share/nginx/html/assets/; … }
```

Delete either alias and one mode 404s its chunks. Collapse `assetPrefix` to a single value
and the other mode breaks instead. Both nginx `remoteEntry.js` locations and both `assets`
locations carry `Access-Control-Allow-Origin *`, because the shell imports them from a
different origin. The `/api/` demo-fixture block carries the same headers plus an
`OPTIONS` 204 branch, for the same reason: embedded, the page origin is the shell's, so
even a fetch back to this app's own host is cross-origin.

### 2.5 SPA-C: shared singleton discipline

Eight entries are shared, all `singleton: true`, five of them `eager: true`.

| Package | `eager` | What breaks without singleton |
|---|---|---|
| `react` | ✅ | Two React copies, every context (theme, locale, query, router) silently splits |
| `react-dom` | ✅ | Mismatched renderer against the shared React |
| `react-router` | ✅ | The embedded `<Routes>` cannot see the shell's router context |
| `@gradera/platform-sdk` |, | Divergent `ShellApi` type identity across the boundary |
| `@gradera/platform-sdk/i18n` | ✅ | `MicroAppNamespaceProvider` registers into a *different* `LocalizationContext` than the shell's provider, translations never resolve |
| `@gradera/platform-sdk/shell` | ✅ | Two `ThemeProvider` module instances fight over `data-theme` |
| `@auth0/auth0-react` |, | Two Auth0 contexts; the embedded tree cannot see the shell's session |
| `@tanstack/react-query` |, | Two caches; a mutation in one does not invalidate the other |

Two traps here:

1. **Sub-paths are separate modules to the MF runtime.** Declaring `@gradera/platform-sdk`
   alone does **not** cover `@gradera/platform-sdk/i18n`. Each sub-path used across the
   boundary needs its own entry.
2. **Dropping `eager: true` gives you RUNTIME-006 and a blank remote.**
   `src/Console.tsx` imports `react-router`, `/i18n` and `/shell` at top
   level. Without eager sharing, MF calls `loadShareSync` before an async boundary exists and
   throws at container init, which the shell swallows into an empty region.

Never bump a major on any of the eight without coordinating with the `global-shell` team.

### 2.6 Equivalent Raw RSpack + MF 2.0 Form

If you are reading a config written directly against RSpack (not used on this platform, but
equivalent), the mapping is:

```typescript
// rspack.config.ts  (direct RSpack, NOT used here, shown for translation only)
import { ModuleFederationPlugin } from '@module-federation/enhanced/rspack';

export default {
  plugins: [
    new ModuleFederationPlugin({
      name: 'traceboard',
      filename: 'remoteEntry.js',
      exposes: { './Console': './src/Console.tsx' },
      shared: {
        react: { singleton: true, requiredVersion: '^19.0.0', eager: true },
        'react-dom': { singleton: true, requiredVersion: '^19.0.0', eager: true },
        'react-router': { singleton: true, requiredVersion: '^7.0.0', eager: true },
        '@gradera/platform-sdk': { singleton: true, requiredVersion: '^1.2.3' },
        '@auth0/auth0-react': { singleton: true, requiredVersion: '^2.2.4' },
        '@tanstack/react-query': { singleton: true, requiredVersion: '^5.0.0' },
      },
      dts: false,
    }),
  ],
  output: {
    publicPath: 'auto',            // same as assetPrefix: 'auto' in Rsbuild
    uniqueName: 'traceboard',
  },
};
```

### 2.7 Shell Host Configuration Reference

The host shell declares **no compile-time remotes**: everything is registered at runtime via
`registerRemotes()` from `@module-federation/enhanced/runtime` after the registry responds.

```typescript
// Shell rsbuild.config.ts (key MF section)
pluginModuleFederation({
  name: 'platform_globalshell',
  remotes: {},                    // intentionally empty, runtime registration only
  shared: {
    react: { singleton: true, requiredVersion: '^19.0.0' },
    'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
    'react-router': { singleton: true, requiredVersion: '^7.0.0' },
    '@gradera/platform-sdk': { singleton: true, requiredVersion: '^1.2.3' },
  },
  shareStrategy: 'loaded-first',  // safe because the shell provides shared libs first
}),
```

`shareStrategy: 'loaded-first'` means the shell always wins version negotiation. That is why
a major bump on this side must be coordinated: the shell's copy is the one that loads.

### 2.8 Key Build Rules

| Rule | Reason |
|---|---|
| `assetPrefix` conditional (`'auto'` dev / `'/traceboard/'` prod) | One image serves both modes; collapsing it 404s chunks in one (**SPA-D**) |
| Both nginx location pairs retained | The baked-in prefix means production asks for the shell path in *both* modes |
| `injectStyles: true` | Avoids cross-origin CSS chunk CORS errors when the shell loads the remote |
| `singleton: true` on all eight shared deps | Duplicate module instances = broken context identity (**SPA-C**) |
| `eager: true` on the five top-level-imported deps | Prevents `loadShareSync` before an async boundary → RUNTIME-006 |
| `dts: false` | Prevents tsc errors in test/config files from blocking CI |
| `server.cors: true` | The shell on another origin must be able to fetch `remoteEntry.js` in dev |
| `server.historyApiFallback: true` | Standalone deep links must resolve to `index.html` in dev |
| `exposes` key keeps its `./` | Registry/`catalog-info.yaml` mismatch is a silent runtime failure (**SPA-B**) |

---

## 3. Project Structure

There is exactly one package here. No `bff/`, no workspace, no second process.

```
traceboard/
│
├── public/
│   ├── favicon.svg
│   ├── logo.svg                          # rendered in the standalone TopBar
│   └── locales/
│       ├── en/traceboard.json  # the i18n catalog, statically imported
│       └── es/traceboard.json  # identical keys, Spanish values
│
├── src/
│   ├── main.tsx                          # MF async gate, `import './bootstrap'` only
│   ├── bootstrap.tsx                     # STANDALONE entry: ErrorBoundary + Auth0ShellProvider
│   ├── AuthenticatedApp.tsx              # STANDALONE: profile → ShellApi, token resolver, RouterProvider
│   ├── App.tsx                           # STANDALONE providers: Theme + Localization + QueryClient
│   ├── Console.tsx   # THE MF-exposed surface (embedded mode), SPA-A lives here
│   │
│   ├── shell-api.ts                      # ShellApiContext, useShellApi(), createShellApiStub()
│   ├── navigation.ts                     # NAV_ITEMS, HOST_SHELL_ROUTE, I18N_DOMAIN, navHref(), isNavItemActive()
│   ├── index.css                         # the three @tailwind directives, nothing else
│   ├── vite-env.d.ts                     # ImportMetaEnv typing for every VITE_* value
│   │
│   ├── api/
│   │   ├── httpClient.ts                 # apiFetch, api.{get,post,put,patch,delete}, ApiError, token resolver
│   │   ├── queryClient.ts                # THE single QueryClient + retry policy
│   │   ├── useApiQuery.ts                # useApiQuery / useApiMutation, the only React-facing surface
│   │   └── *.test.ts(x)
│   │
│   ├── layout/
│   │   ├── AppLayout.tsx                 # STANDALONE chrome, ShellLayout (TopBar + Sidebar) + <Outlet/>
│   │   ├── navIcons.tsx                  # lucide-react icon name → element map
│   │   ├── ErrorBoundary.tsx             # class component; mounted in BOTH entries
│   │   ├── LoadingSpinner.tsx            # role="status" + aria-live="polite"
│   │   └── *.test.tsx
│   │
│   ├── pages/
│   │   ├── HomePage.tsx                  # rendered by BOTH route tables
│   │   ├── SettingsPage.tsx              # theme via shellApi, locale via useLocale
│   │   ├── NotFoundPage.tsx              # standalone-only (embedded redirects instead)
│   │   └── *.test.tsx
│   │
│   ├── routes/
│   │   ├── browserRouter.tsx             # createBrowserRouter + AppLayout, STANDALONE only
│   │   └── index.tsx                     # EmbeddedRoutes, descendant <Routes>, no layout
│   │
│   └── types/
│       └── platform-sdk-auth.d.ts        # ambient types for @gradera/platform-sdk/auth
│
├── index.html                            # <div id="root"> + title/description/favicon
├── rsbuild.config.ts                     # MF exposes/shared, source.define, output.assetPrefix
├── tsconfig.json                         # strict, moduleResolution: bundler
├── tailwind.config.js                    # darkMode: ['class'], scans SDK dist
├── postcss.config.js                     # tailwindcss + autoprefixer
├── vitest.config.ts                      # jsdom, coverage thresholds, VITE_* test defaults
├── vitest.setup.ts                       # jest-dom, cleanup, matchMedia stub
├── eslint.config.js  .prettierrc         # ESLint 9 flat config + Prettier 3
├── .env.development  .env.production     # build-time VITE_* values (SPA-F)
├── .npmrc                                # scoped registry https://npm.pkg.github.com
├── Dockerfile                            # node:24-alpine build → nginx:1.28.3-alpine runtime
├── docker/nginx.conf                     # /health, CORS, dual asset prefixes, SPA fallback
├── deploy/helm/app/                      # Chart, values.yaml (env: {}), deployment/service/httproute
├── k8s/traceboard.yaml   # plain-manifest alternative to Helm
├── scripts/sonar-local-report.sh
├── test/styleMock.ts                     # stub for the SDK's shell/styles.css in Vitest
├── sonar-project.properties  mkdocs.yml
├── catalog-info.yaml                     # Backstage entry + sos-platform/* annotations
└── .github/
    ├── workflows/{ci.yml,build-deploy.yml,sonar-init.yml}
    ├── copilot-instructions.md  agents/  skills/  prompts/
    └── …
```

When `enableReBAC` was `true` at scaffold time, `skeleton-rebac/` also contributed
`src/permissions/{fgaClient.ts,permissionsContext.tsx,usePermissions.ts}` (+ tests),
`policy/traceboard.fga` and a `src/vite-env.d.ts` that **replaces** the base one.

### 3.1 What lives where: the decision table

Before creating a file, check this table. Putting shared code in a standalone-only file is
the most common way to break embedded mode.

| You are adding… | Put it in | Reachable from |
|---|---|---|
| A page | `src/pages/` + **both** route tables | both modes |
| A sidebar entry | `src/navigation.ts` `NAV_ITEMS` (+ icon in `navIcons.tsx`, + `nav.*` keys in both catalogs) | both modes |
| An API call | `src/api/` (or a hook beside the page that uses `useApiQuery`) | both modes |
| A shared UI primitive | `src/components/` (create it; the skeleton ships none) | both modes |
| Auth0 wiring | `src/bootstrap.tsx` / `src/AuthenticatedApp.tsx` | standalone only |
| A provider the shell already owns | **nowhere**: join the shell's instead (§5.2) |, |
| TopBar / Sidebar behaviour | `src/layout/AppLayout.tsx` | standalone only |
| A 404 view | `src/pages/NotFoundPage.tsx` (embedded redirects to the index instead) | standalone only |

### 3.2 `package.json`: the shipped manifest

```json
{
    "name": "@nmamidi1525/traceboard",
    "version": "0.1.0",
    "private": true,
    "type": "module",
    "description": "TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed",
    "engines": {
        "node": ">=24.0.0",
        "pnpm": ">=10.0.0"
    },
    "packageManager": "pnpm@10.28.2",
    "scripts": {
        "dev": "rsbuild dev",
        "build": "rsbuild build",
        "preview": "rsbuild preview",
        "typecheck": "tsc --noEmit",
        "test": "vitest run",
        "test:watch": "vitest",
        "test:coverage": "vitest run --coverage",
        "lint": "eslint src --max-warnings 0",
        "sonar:local-report": "bash scripts/sonar-local-report.sh",
        "format": "prettier --write \"src/**/*.{ts,tsx,css}\""
    },
    "dependencies": {
        "@auth0/auth0-react": "^2.2.4",
        "@gradera/platform-sdk": "^1.2.3",
        "@tanstack/react-query": "^5.62.0",
        "lucide-react": "^0.577.0",
        "react": "19.0.0",
        "react-dom": "19.0.0",
        "react-router": "^7.5.0"
    },
    "devDependencies": {
        "@eslint/js": "^9.0.0",
        "@module-federation/rsbuild-plugin": "0.9.0",
        "@rsbuild/core": "1.4.3",
        "@rsbuild/plugin-react": "1.4.3",
        "@tanstack/react-query-devtools": "^5.62.0",
        "@testing-library/jest-dom": "^6.6.3",
        "@testing-library/react": "^16.3.0",
        "@testing-library/user-event": "^14.6.1",
        "@types/node": "^25.5.2",
        "@types/react": "^19.0.0",
        "@types/react-dom": "^19.0.0",
        "@vitejs/plugin-react": "^4.3.4",
        "@vitest/coverage-v8": "^4.0.0",
        "autoprefixer": "^10.4.27",
        "eslint": "^9.0.0",
        "eslint-plugin-react-hooks": "^5.0.0",
        "eslint-plugin-react-refresh": "^0.4.0",
        "jsdom": "^26.1.0",
        "postcss": "^8.5.8",
        "prettier": "^3.0.0",
        "tailwindcss": "^3.4.19",
        "typescript": "^5.9.3",
        "typescript-eslint": "^8.0.0",
        "vitest": "^4.0.0"
    }
}
```

Things to notice, because they differ from `platform-micro-app`:

| Present here | Absent here | Why |
|---|---|---|
| `@tanstack/react-query` as a **runtime dependency** | `socket.io-client` | REST + query cache is the only data transport (§9) |
| `@gradera/platform-sdk` (one package, sub-path exports) | `@gradera/i18n`, `@gradera/shell`, `@gradera/types`, `@gradera/utils` | The SDK consolidates all four; import from `/i18n`, `/shell`, `/auth` |
| `@auth0/auth0-react` |, | Standalone mode owns its own login |
| A single `"dev": "rsbuild dev"` | `concurrently`, `dev:ui`, `build:bff`, `build:all` | One process. There is no second thing to run. |
| `"format"` and `"sonar:local-report"` |, | Prettier 3 and the local Sonar helper are part of the standard |

That is the **complete** script list. If a document, prompt or agent tells you to run
`pnpm dev:ui`, `pnpm build:bff` or `pnpm build:all`, it is describing a different template.

### 3.3 Run commands

```bash
pnpm install                 # requires NODE_AUTH_TOKEN with read:packages (@nmamidi1525 + @gradera)
pnpm dev                     # Rsbuild dev server, http://localhost:3100 (standalone mode)
pnpm build                   # production build → dist/
pnpm preview                 # serve the production build on :3100
pnpm typecheck               # tsc --noEmit
pnpm lint                    # eslint src --max-warnings 0
pnpm format                  # prettier --write "src/**/*.{ts,tsx,css}"
pnpm test / pnpm test:watch  # vitest run / watch
pnpm test:coverage           # thresholds: lines 80 / functions 80 / branches 75 / statements 80
pnpm sonar:local-report      # bash scripts/sonar-local-report.sh
```

Local overrides go in `.env.local` (git-ignored), e.g.
`VITE_API_BASE_URL=http://localhost:4000`. **Restart `pnpm dev` afterwards**: the value is
inlined into the bundle by `source.define` even in development, so a hot reload will not pick
it up.

---

## 4. Bootstrap Pattern: the Standalone Entry Chain

This chapter covers the **standalone** half of the dual-mode model: the four files that run
when a user opens `https://app.example.com` or `http://localhost:3100`.
The **embedded** half (`src/Console.tsx`) is §5. Read both before
touching either.

```
src/main.tsx                 import './bootstrap'            ← MF async gate
      └─ src/bootstrap.tsx   ErrorBoundary + Auth0ShellProvider
            └─ src/AuthenticatedApp.tsx
                  │            profile → ShellApiContext
                  │            useAccessToken → setAccessTokenResolver
                  └─ src/App.tsx      ThemeProvider + LocalizationProvider + QueryClientProvider
                        └─ <RouterProvider router={router} />
                              └─ src/routes/browserRouter.tsx
                                    └─ src/layout/AppLayout.tsx  (ShellLayout: TopBar + Sidebar)
                                          └─ <Outlet /> → src/pages/*
```

Four providers are mounted in that chain: `Auth0ShellProvider`, `ThemeProvider`,
`LocalizationProvider`, `RouterProvider`: plus `ShellLayout` as the chrome, and
`QueryClientProvider` for the cache. **None of the first four, and not `ShellLayout`, may
appear in `src/Console.tsx`.** That is rule **SPA-A**, and it is
restated at the end of §4, in §5.2, in §7.3 and in §19 because it is the single most
frequently violated rule in this template.

### 4.1 `src/main.tsx`: the async gate

```typescript
import './bootstrap';
```

That is the whole file, and it must stay that way.

The Module Federation runtime needs an **async boundary** between the HTML entry and any
code that touches a shared singleton. `main.tsx` is compiled as the Rsbuild entry
(`source.entry.index`); the `import './bootstrap'` statement is what Rspack turns into that
boundary, so the MF runtime can negotiate versions for `react`, `react-dom`, `react-router`
and `@gradera/platform-sdk/*` **before** `bootstrap.tsx` evaluates and starts calling
`React.createContext`.

Do not add a second import to `main.tsx`, do not inline `createRoot` here, and do not point
`source.entry.index` at `bootstrap.tsx`. Each removes the boundary, and the result is a
duplicated shared context or a blank remote with `RUNTIME-006`.

`src/main.tsx` and `src/bootstrap.tsx` are both excluded from coverage in
`vitest.config.ts`: they are pure side-effect modules with nothing meaningful to assert.

### 4.2 `src/bootstrap.tsx`: standalone root and Auth0

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Auth0ShellProvider } from '@gradera/platform-sdk/auth';
import { AuthenticatedApp } from './AuthenticatedApp';
import { ErrorBoundary } from './layout/ErrorBoundary';
import './index.css';

// ─────────────────────────────────────────────────────────────────────────────
// STANDALONE entry point.
//
// Used when this SPA owns the whole page, `pnpm dev` locally and the deployed
// standalone hostname (https://app.example.com).
//
// When the Platform Global Shell loads this app as a Module Federation remote,
// this file is NOT executed: Console.tsx is the entry and
// the shell owns auth, theme, layout and routing.
//
// Auth0ShellProvider handles the login redirect automatically; AuthenticatedApp
// feeds the real user profile into ShellApiContext for the whole tree.
// ─────────────────────────────────────────────────────────────────────────────
ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <ErrorBoundary label="Root">
            <Auth0ShellProvider
                domain={import.meta.env.VITE_AUTH0_DOMAIN}
                clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
                audience={import.meta.env.VITE_AUTH0_AUDIENCE}
            >
                <AuthenticatedApp />
            </Auth0ShellProvider>
        </ErrorBoundary>
    </React.StrictMode>
);
```

Four things worth stating explicitly:

1. **`./index.css` is imported here, not in `main.tsx`**: inside the async boundary, and
   injected as a `<style>` tag because `output.injectStyles: true` (§11.5). The embedded
   entry imports it again; that is idempotent, not duplication.
2. **`ErrorBoundary` wraps everything, including the auth provider.** A failure in the Auth0
   redirect handling would otherwise unmount to a blank page with no breadcrumb.
3. **The Auth0 values come from `import.meta.env`**: inlined at build time by `source.define`
   (§10.6). Domain, client ID and audience are public values for a SPA, which is fortunate,
   because a static image cannot hold a secret.
4. **`React.StrictMode` is on**, so effects run twice in development. Anything in a
   `useEffect` must be idempotent, most relevantly `registerNavGroups` (§5.3).

### 4.3 `src/AuthenticatedApp.tsx`: profile, token resolver, router

```tsx
import { useMemo } from 'react';
import { RouterProvider } from 'react-router';
import { useAccessToken, useAuthProfile } from '@gradera/platform-sdk/auth';
import { App } from './App';
import { router } from './routes/browserRouter';
import { ShellApiContext, createShellApiStub } from './shell-api';
import { setAccessTokenResolver } from './api/httpClient';

/**
 * Reads the Auth0 user profile (available once Auth0ShellProvider has authenticated
 * the user), registers the token resolver used by the REST client, and renders the
 * standalone router.
 *
 * Must be rendered inside Auth0ShellProvider.
 *
 * Standalone mode only, when embedded in the host shell,
 * Console.tsx is the MF entry and this file is never loaded.
 */
export function AuthenticatedApp() {
    const profile = useAuthProfile();
    const getAccessToken = useAccessToken();

    const shellApi = useMemo(() => createShellApiStub(profile), [profile]);

    // Register the Auth0 token resolver once so every fetch made by
    // src/api/httpClient.ts carries a fresh Bearer token.
    useMemo(() => setAccessTokenResolver(getAccessToken), [getAccessToken]);

    return (
        <ShellApiContext.Provider value={shellApi}>
            <App>
                <RouterProvider router={router} />
            </App>
        </ShellApiContext.Provider>
    );
}
```

This is the seam where standalone mode manufactures the two things the shell would
otherwise hand it:

| Thing the shell provides when embedded | How standalone produces it |
|---|---|
| a real `ShellApi` | `createShellApiStub(profile)`: same interface, localStorage-backed theme, `history.pushState` navigation (§6.3) |
| an access-token resolver for outgoing API calls | `setAccessTokenResolver(useAccessToken())`: registers the Auth0 SDK's resolver into `httpClient` (§9.3) |

**Why `useMemo` and not `useEffect` for the token resolver.** `httpClient` reads the
resolver lazily, at request time, not at import time. Registering it during render is safe
and (critically) happens *before* the first child renders, so a `useApiQuery` that fires
in a mount effect on the very first page already has a token. A `useEffect` would run after
that first query, and the first request of every session would go out unauthenticated and
come back 401.

**Why the stub receives the profile.** `createShellApiStub()` with no argument returns
`profile: undefined`, which is right for unit tests but wrong for a logged-in standalone
user, `AppLayout` would render "User" in the TopBar instead of the person's name.

### 4.4 `src/App.tsx`: the standalone provider stack

```tsx
import { LocalizationProvider } from '@gradera/platform-sdk/i18n';
import { ThemeProvider } from '@gradera/platform-sdk/shell';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './api/queryClient';
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

const SEED_MESSAGES = { 'traceboard': messagesEN as Record<string, string> };

const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

// MUST be outside the component, a new identity per render re-fires the provider's effect.
const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

export function App({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <ThemeProvider storageKey="traceboard-theme" defaultTheme="system">
            <LocalizationProvider
                defaultLocale="en"
                supportedLocales={['en', 'es']}
                availableLocales={[
                    { code: 'en', label: 'English' },
                    { code: 'es', label: 'Español' },
                ]}
                domains={['traceboard']}
                messages={SEED_MESSAGES}
                loadLocale={loadLocale}
                persistLocale
            >
                <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
            </LocalizationProvider>
        </ThemeProvider>
    );
}
```

| Prop | Why it is set this way |
|---|---|
| `storageKey="traceboard-theme"` | The **same** localStorage key the Global Shell uses. A user who flips to dark mode standalone sees dark mode when the same app is opened inside the shell, and vice versa. Changing this key silently breaks that continuity. |
| `defaultTheme="system"` | Respect the OS preference until the user chooses explicitly. |
| `messages={SEED_MESSAGES}` | Seeds the **English** catalog synchronously so the first paint has real text instead of raw keys. `loadLocale` resolves the rest. |
| `domains={['traceboard']}` | Must list every i18n domain this app owns (§8.2). |
| `persistLocale` | Writes the chosen locale to storage so a reload keeps it. |
| `CATALOGS` / `loadLocale` **outside** the component | A new object identity per render re-fires the provider's internal effect, leaving translations perpetually pending and `t()` returning raw key names (§8.3). |

Note `QueryClientProvider` takes the **imported** `queryClient` from
`src/api/queryClient.ts`. It is never constructed here. Both entries import the same module,
and `@tanstack/react-query` is an MF singleton, so both modes share one cache (§16.1).

### 4.5 The standalone chrome: `AppLayout` and `navIcons`

Standalone mode renders the same TopBar and Sidebar the Global Shell renders, by importing
`ShellLayout` from the SDK. That is what makes standalone a production mode rather than a
bare dev harness, a user landing on `https://app.example.com` sees platform chrome,
not an unstyled page.

```tsx
// src/layout/AppLayout.tsx
import React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { ShellLayout, mapShellNavGroupsToSidebar } from '@gradera/platform-sdk/shell';
import '@gradera/platform-sdk/shell/styles.css';

import { I18N_DOMAIN, NAV_ITEMS, isNavItemActive, navHref } from '../navigation';
import { NAV_ICONS, DEFAULT_NAV_ICON } from './navIcons';
import { useShellApi } from '../shell-api';

/**
 * Standalone application chrome. Rendered ONLY in standalone mode, when the shell
 * loads this app as an MF remote it already renders ShellLayout, and a second one
 * would nest two TopBars and fight over `data-theme` on <html>.
 */
export function AppLayout() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const shellApi = useShellApi();
    const t = useTranslations(I18N_DOMAIN);

    const navGroups = React.useMemo(
        () => [
            {
                id: 'traceboard-main',
                label: t('nav.group'),
                items: NAV_ITEMS.map((item) => ({
                    id: item.id,
                    label: t(item.labelKey),
                    href: navHref(item.path, false),
                    iconName: item.iconName,
                    active: isNavItemActive(item.path, pathname, false),
                })),
            },
        ],
        [pathname, t]
    );

    const sidebarGroups = mapShellNavGroupsToSidebar(navGroups, NAV_ICONS, {
        defaultIcon: DEFAULT_NAV_ICON,
    });

    const profileName = shellApi.profile?.name ?? shellApi.profile?.email ?? 'User';

    return (
        <ShellLayout
            defaultSidebarOpen
            topBar={{
                logo: { src: '/logo.svg', alt: t('app.title'), renderImage: /* wordmark */ … },
                showThemeToggle: true,
                profile: {
                    name: profileName,
                    menuItems: [
                        { id: 'settings', label: t('nav.settings'), onClick: () => navigate('/settings') },
                    ],
                },
            }}
            sidebar={{ groups: sidebarGroups, navIconById: NAV_ICONS, defaultNavIcon: DEFAULT_NAV_ICON }}
        >
            {/* Renders the matched child route. */}
            <Outlet />
        </ShellLayout>
    );
}
```

Points that matter when you extend this file:

- **`navHref(item.path, false)` and `isNavItemActive(item.path, pathname, false)`**: the
  `false` is "not embedded". Standalone hrefs are bare (`/settings`); embedded hrefs are
  prefixed with `/traceboard`. The same `NAV_ITEMS` array feeds both, and
  the boolean is the only difference (§7.4).
- **`mapShellNavGroupsToSidebar(navGroups, NAV_ICONS, { defaultIcon })`** turns the
  platform's `ShellNavGroup` shape (icon *names*) into the sidebar's shape (icon
  *elements*). Any `iconName` missing from `NAV_ICONS` silently falls back to
  `DEFAULT_NAV_ICON`, which is a `LayoutGrid`: if a new nav item shows the wrong icon, you
  forgot step 2 below.
- **`t('app.title')` is used for both the logo `alt` and the wordmark**, so the app name is
  translatable. There are no hardcoded strings in this file, and there must not be
  (**SPA-E**).
- **`showThemeToggle: true`** delegates theme switching to the SDK's TopBar control, which
  writes to the same `traceboard-theme` key as `shellApi.setTheme` (§6.3).
- **`profile.menuItems` uses `navigate` from `react-router`,** not `shellApi.navigate`.
  Inside `AppLayout` we are unambiguously standalone and inside a router, so the router hook
  is the correct, history-aware choice. Pages that must work in both modes use
  `shellApi.navigate` or a relative `<Link>` instead (§7.5).

#### `src/layout/navIcons.tsx`: the icon registry

`NAV_ICONS` maps a lucide-react icon **name** to a rendered element, with `DEFAULT_NAV_ICON`
(a `LayoutGrid`) as the fallback. The map is deliberately explicit rather than a dynamic
lookup: a static object lets the bundler tree-shake the ~1 400 icons the package ships down
to the fourteen this app uses. `'aria-hidden': true` is applied centrally, because every icon
sits next to a visible label and announcing both would double-read the item.

The same `iconName` strings appear in `NAV_ITEMS`, in `NAV_ICONS` and in the registry
payload, so the sidebar icon is identical standalone and inside the shell.

**Adding a nav item is a four-file change** (this is the checklist item people miss):

1. `src/navigation.ts`: append to `NAV_ITEMS` with an `id`, `labelKey`, `path`, `iconName`.
2. `src/layout/navIcons.tsx`: add the `iconName` → element entry if it is not already there.
3. `public/locales/en/traceboard.json`: add the `labelKey`.
4. `public/locales/es/traceboard.json`: add the **same** key with a Spanish value.

Plus the route itself in **both** `src/routes/browserRouter.tsx` and `src/routes/index.tsx`.

### 4.6 SPA-A restated, in the terms of this chapter

Everything in §4.2 to §4.5, `Auth0ShellProvider`, `ThemeProvider`, `LocalizationProvider`,
`RouterProvider`, `ShellLayout`: is **standalone-only**. The embedded entry mounts none of
it, and §5.2 tabulates exactly how each one fails when it leaks across.

If you find yourself wanting a provider in both places, the answer is almost always to move
the *consumer* down into a page (which is shared) rather than to move the *provider* up into
both entries. §5.6 is the decision procedure for the rare genuine case.

---

## 5. The MF-Exposed Root Component

`src/Console.tsx` is the **single most important file in this
repository**. It is the entire surface the Global Shell can see, and the only file whose
contract is enforced by three places at once (`rsbuild.config.ts`, the registry payload and
`catalog-info.yaml`: rule **SPA-B**). Everything the shell renders of this app goes through
its default export.

It is also the file where **SPA-A** is either honoured or broken. §4.6 listed what happens
when standalone providers leak in here; this chapter shows the correct shape.

### 5.1 `src/Console.tsx`: the shipped file

```tsx
import { useEffect } from 'react';
import type { ShellApi } from '@gradera/platform-sdk/shell';
import { MicroAppNamespaceProvider, useTranslations } from '@gradera/platform-sdk/i18n';
import { QueryClientProvider } from '@tanstack/react-query';
import '@gradera/platform-sdk/shell/styles.css';
import './index.css';

// Statically import locale catalogs so translations are available instantly,
// regardless of which origin this app is served from (shell vs standalone).
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

import { queryClient } from './api/queryClient';
import { ErrorBoundary } from './layout/ErrorBoundary';
import { I18N_DOMAIN, NAV_ITEMS, navHref } from './navigation';
import { EmbeddedRoutes } from './routes';
import { ShellApiContext } from './shell-api';

const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

/**
 * Registers this app's sidebar nav groups in the host shell.
 *
 * Rendered INSIDE MicroAppNamespaceProvider so `useTranslations` resolves this
 * app's domain, the host cannot translate our i18n keys, so labels must be
 * resolved here before they are handed over. Re-runs whenever the shell's
 * locale changes, which re-labels the sidebar in place.
 */
function NavRegistrar({ shellApi }: Readonly<{ shellApi: ShellApi }>) {
    const t = useTranslations(I18N_DOMAIN);

    useEffect(() => {
        shellApi.registerNavGroups('traceboard', [
            {
                id: 'traceboard-main',
                label: t('nav.group'),
                items: NAV_ITEMS.map((item) => ({
                    id: 'traceboard-' + item.id,
                    label: t(item.labelKey),
                    href: navHref(item.path, true),
                    iconName: item.iconName,
                })),
            },
        ]);

        // Deregister when this remote unmounts so the shell's sidebar stays clean.
        return () => {
            shellApi.registerNavGroups('traceboard', []);
        };
    }, [shellApi, t]);

    return null;
}

export interface ConsoleProps {
    /**
     * ShellApi instance injected by the host shell via Module Federation.
     *
     * Host usage (platform-global-shell):
     * ```tsx
     * const RemoteConsole = React.lazy(
     *   () => import('traceboard/Console')
     * );
     * <RemoteConsole shellApi={shellApiInstance} />
     * ```
     */
    shellApi: ShellApi;
}

/**
 * Module Federation exposed entry point for TraceBoard.
 *
 * This is the EMBEDDED surface only. The standalone application entry is
 * `bootstrap.tsx`, which renders its own ShellLayout, ThemeProvider,
 * LocalizationProvider and RouterProvider.
 *
 * What this component does, and deliberately does not do:
 *
 *  ✔ Forwards the host's ShellApi through ShellApiContext.
 *  ✔ Registers this app's sidebar nav groups in the host shell (NavRegistrar).
 *  ✔ Mounts MicroAppNamespaceProvider, registers this app's i18n domain into
 *    the HOST's existing LocalizationProvider so shell language changes
 *    propagate here automatically.
 *  ✔ Provides the shared TanStack Query cache.
 *  ✔ Wraps everything in an ErrorBoundary so a crash here degrades to a panel
 *    instead of taking down the whole shell.
 *
 *  ✘ No ThemeProvider, the shell mounts exactly one as an MF singleton; a
 *    second instance fights over `data-theme` on <html>.
 *  ✘ No LocalizationProvider, that would create a second, disconnected locale
 *    state. Use MicroAppNamespaceProvider.
 *  ✘ No RouterProvider, the shell owns the router; React Router v7 throws on
 *    a nested RouterProvider.
 *  ✘ No ShellLayout, the shell already renders the TopBar and Sidebar.
 */
export default function Console({ shellApi }: Readonly<ConsoleProps>) {
    return (
        <ErrorBoundary label="Console">
            <MicroAppNamespaceProvider
                appName="traceboard"
                domains={[I18N_DOMAIN]}
                loadLocale={loadLocale}
                cacheCatalogs={false}
            >
                <ShellApiContext.Provider value={shellApi}>
                    <QueryClientProvider client={queryClient}>
                        <NavRegistrar shellApi={shellApi} />
                        <EmbeddedRoutes />
                    </QueryClientProvider>
                </ShellApiContext.Provider>
            </MicroAppNamespaceProvider>
        </ErrorBoundary>
    );
}
```

### 5.2 Critical rules: what breaks, and how it breaks

| Rule | Consequence of violating it |
|---|---|
| **Never** mount `ThemeProvider` here | Two providers write `data-theme` on `<html>`; the theme toggle appears to do nothing or flickers on route change |
| **Never** mount `LocalizationProvider` here, use `MicroAppNamespaceProvider` | An isolated locale context: the shell's language switcher changes the chrome but not this panel |
| **Never** mount `RouterProvider` / `createBrowserRouter` here | React Router v7 throws on a nested `RouterProvider`; the shell shows the ErrorBoundary fallback |
| **Never** mount `ShellLayout` here | Two nested TopBars and Sidebars, with the inner one scrolling independently |
| **Never** mount `Auth0ShellProvider` here | A second Auth0 client runs its own redirect handling and corrupts the shell's session |
| The component must be the file's **`default` export** | `loadRemote()` resolves the module but `mod.default` is `undefined` → blank region, no error |
| `CATALOGS` and `loadLocale` defined **outside** the component | New identities per render re-fire `MicroAppNamespaceProvider`'s effect; namespaces stay pending and `t()` returns raw key names |
| Locale catalogs are **static imports**, never `fetch()` | The remote is served from a different origin than the shell; a runtime fetch of `/locales/...` resolves against the *shell's* origin and 404s or fails CORS |
| `cacheCatalogs={false}` | Stale catalogs survive locale switches and hot reloads |
| `registerNavGroups(..., [])` cleanup on unmount | Nav items for an unmounted app linger in the shell's sidebar and 404 when clicked |
| Import `@gradera/platform-sdk/shell/styles.css` here | The SDK's CSS custom properties and base reset must be present; standalone gets them via `AppLayout`, embedded only gets them from this import |
| The `exposes` key keeps its `./` prefix | `loadRemote()` silently resolves to nothing (**SPA-B**, §2.2) |

Nothing in that table produces a build error. Every single one is a runtime failure, and
most of them are *silent* runtime failures visible only in one of the two modes. That is why
this chapter is longer than the file it documents.

### 5.3 `NavRegistrar`: why it is a child component and not a `useEffect`

The obvious implementation is a `useEffect` inside the default export. It does not work,
for a reason worth internalising:

```tsx
// ❌ WRONG, this is what NOT to do
export default function Console({ shellApi }) {
    const t = useTranslations(I18N_DOMAIN);   // ← no provider above it yet!
    useEffect(() => {
        shellApi.registerNavGroups('traceboard', [/* … t(item.labelKey) … */]);
    }, [shellApi, t]);
    return (
        <MicroAppNamespaceProvider …>{/* the provider is BELOW the hook */}</MicroAppNamespaceProvider>
    );
}
```

`useTranslations` must run **underneath** `MicroAppNamespaceProvider`, because that provider
is what registers this app's domain into the host's localization state. Calling it in the
same component that renders the provider puts the hook above the provider in the tree, so it
resolves against the *shell's* domains (which do not contain this app's keys) and every
sidebar label renders as a raw key like `nav.home`.

Extracting `NavRegistrar` as a child solves it cleanly:

- It sits inside `MicroAppNamespaceProvider`, so `t` resolves `traceboard` keys.
- It returns `null`: it renders nothing, it only performs the registration side effect.
- Its effect depends on `[shellApi, t]`. When the user changes language in the shell's
  TopBar, `t` changes identity, the effect re-runs, and the sidebar **re-labels in place**
  without a reload. This is the whole reason labels are resolved here rather than passed as
  keys: the shell has no way to translate another app's i18n domain.
- The cleanup `registerNavGroups('traceboard', [])` runs on unmount **and**
  between re-runs, so a locale change replaces rather than duplicates the group.

Two details about the item shape:

- **`id: 'traceboard-' + item.id`**: the shell's sidebar holds items from every
  registered app in one namespace. A bare `'settings'` would collide with another app's
  settings entry. Standalone (`AppLayout`) does not prefix, because there is only one app.
- **`href: navHref(item.path, true)`**: the `true` means "embedded", so `/settings` becomes
  `/traceboard/settings`. Handing the shell an unprefixed href produces a
  sidebar link that navigates out of this app's route subtree and lands on the shell's 404.
- **No `active` flag is sent.** The shell computes active state from its own router. In
  standalone, `AppLayout` computes it with `isNavItemActive` because there is no shell to do
  it (§7.4).

### 5.4 The `shellApi` prop is required, not optional

```tsx
export interface ConsoleProps {
    shellApi: ShellApi;      // ← required
}
```

The Global Shell always injects it:

```tsx
// platform-global-shell
const RemoteConsole = React.lazy(
  () => import('traceboard/Console')
);

<Suspense fallback={<LoadingSpinner />}>
  <RemoteConsole shellApi={shellApiInstance} />
</Suspense>
```

Do **not** make it optional with a `createShellApiStub()` fallback in this file. The stub's
`registerNavGroups` is a `console.debug` no-op, so an optional prop would turn "the shell
forgot to inject the API" (a contract violation that must be loud) into "the nav items
mysteriously never appear", which is a much worse afternoon.

The stub fallback belongs in exactly one place: `useShellApi()` (§6.2), where it makes
components renderable in unit tests and in standalone mode. That is rule **SPA-G**.

### 5.5 `ErrorBoundary`: blast-radius containment

`ErrorBoundary` is mounted twice on purpose: around the standalone root in `bootstrap.tsx`,
and here around the embedded surface.

Why it matters more embedded: without a boundary at the top of the remote, a render error in
one of this app's pages propagates through `React.lazy`/`Suspense` into the **shell's** tree
and unmounts the entire platform UI, the user loses the TopBar, the Sidebar and every other
app on screen. With it, the shell keeps running and the failure degrades to a panel with a
"Try again" button.

Three implementation notes:

- It is a **class component** by necessity. React still has no hook equivalent of
  `componentDidCatch` / `getDerivedStateFromError`; this is the one place a class is correct.
- The `label` prop (`"Root"` / `"Console"`) is what tells you, from a
  production console log alone, which boundary caught the error and therefore which mode the
  user was in.
- The default fallback text is **not** translated, deliberately: the most likely cause of a
  top-level render error is the localization layer itself, and a fallback that calls `t()`
  can throw inside the fallback. Localized fallbacks belong on page-level boundaries known to
  sit inside a working provider, never on this outermost one.

### 5.6 Adding a provider: the decision procedure

You will eventually need a provider that both modes require (a feature-flag context, an
analytics context, a domain store). Do **not** add it to both entry files by copy-paste.

1. **Does the shell already provide it?** (theme, locale, router, auth, query cache.) Consume
   it, do not mount it: `useShellApi`, `useTranslations`, `useLocale`, `useNavigate`,
   `useQueryClient`.
2. **Is it app-specific and cheap?** Mount it *below* the two entries, inside `AppLayout`
   and inside `EmbeddedRoutes`: so there is one definition and both modes pick it up.
3. **Must it genuinely wrap the whole tree in both modes?** Create
   `src/providers/AppProviders.tsx`, mount that one component in `App.tsx` **and** in
   `Console.tsx`, and make it safe to nest. Justify it in the PR; this is
   the rare case. §17.5 shows the shape for a design-system provider.

The `QueryClientProvider` in this file is an instance of case 3 done correctly: it wraps
both trees, but the client itself is a module-scope singleton imported from
`src/api/queryClient.ts`, so nesting or double-mounting cannot fork the cache.

---

## 6. Shell API Contract

`ShellApi` is the whole interface between this app and its host. It is small on purpose:
six members, no transport, no lifecycle. Everything the shell can do *for* this app, and
everything this app can ask *of* the shell, is in this one object.

The important property of the design is that it is **mode-agnostic**. A page calls
`useShellApi()` and gets a working object whether it is running inside the Global Shell,
standalone on `https://app.example.com`, or in a jsdom unit test with no provider at
all. Pages therefore never branch on "am I embedded?", which is precisely why adding such
a branch is a code-review rejection.

### 6.1 The `ShellApi` interface (from `@gradera/platform-sdk/shell`)

```typescript
type ShellTheme = 'light' | 'dark' | 'system';

interface ShellProfile {
  name: string;
  email?: string;
  avatarUrl?: string;
}

interface ShellNavItem {
  id: string;
  label: string;        // already-translated text, NOT an i18n key
  href: string;
  iconName?: string;    // lucide-react icon name
  active?: boolean;
}

interface ShellNavGroup {
  id: string;
  label: string;        // already-translated text
  items: ShellNavItem[];
}

interface ShellApi {
  /** Resolved theme, never 'system'; the provider has already resolved it. */
  readonly theme: Exclude<ShellTheme, 'system'>;
  setTheme(theme: ShellTheme): void;
  navigate(path: string): void;
  readonly profile: ShellProfile | undefined;
  registerNavGroups(appId: string, groups: ShellNavGroup[]): void;
  setNotificationCount(appId: string, count: number): void;
}
```

| Member | Embedded (host implementation) | Standalone (`createShellApiStub`) |
|---|---|---|
| `theme` | the shell's resolved theme | resolved from `localStorage['traceboard-theme']`, falling back to `prefers-color-scheme` |
| `setTheme` | updates the shell's `ThemeProvider` | writes the same localStorage key |
| `navigate` | the shell's router navigation | `history.pushState` |
| `profile` | the shell's authenticated user | the Auth0 profile passed in by `AuthenticatedApp` |
| `registerNavGroups` | adds/replaces this app's sidebar groups | no-op (`console.debug`), `AppLayout` renders the sidebar itself |
| `setNotificationCount` | sets the badge on this app's nav entry | no-op (`console.debug`) |

Two members deserve a note:

- **`theme` is a getter, not a snapshot.** It reads storage (or the shell's state) on every
  access, so a component that stores it in a `useState` on mount will show stale values
  after the user toggles. Read it during render (`shellApi.theme === 'dark'`) or subscribe
  through the SDK's `ThemeProvider` rather than caching it.
- **`registerNavGroups` takes already-translated labels.** The host has no access to this
  app's i18n domain, so it cannot resolve `nav.home` into "Home". This is why
  `NavRegistrar` exists as a child of `MicroAppNamespaceProvider` (§5.3).

There is **no `eventBus`** on this interface. Cross-app messaging is not part of the
contract for this template, see §6.5.

### 6.2 `src/shell-api.ts`: the shipped file

```typescript
import React from 'react';
import type { ShellApi, ShellProfile, ShellTheme } from '@gradera/platform-sdk/shell';

// ---------------------------------------------------------------------------
// ShellApi React context
// ---------------------------------------------------------------------------

/**
 * React context carrying the ShellApi instance for the whole app tree.
 *
 * Two producers fill it:
 *   - standalone → AuthenticatedApp.tsx creates a stub from the Auth0 profile
 *   - embedded   → Console.tsx forwards the host shell's real ShellApi
 *
 * Consumed via useShellApi(), never read the context directly.
 */
export const ShellApiContext = React.createContext<ShellApi | undefined>(undefined);

/**
 * Returns the nearest ShellApi from context.
 * Falls back to the stub implementation when no provider is present (e.g. tests).
 */
export function useShellApi(): ShellApi {
    const ctx = React.useContext(ShellApiContext);
    return ctx ?? createShellApiStub();
}

// ---------------------------------------------------------------------------
// Stub implementation, used for standalone mode and unit tests
// ---------------------------------------------------------------------------

const THEME_STORAGE_KEY = 'traceboard-theme';

/**
 * Creates a ShellApi that works without a host shell.
 *
 * navigate             → window.history.pushState (keeps the URL in sync)
 * theme                → reads from / writes to localStorage under
 *                        "traceboard-theme" (same key the Global Shell
 *                        uses, so the preference survives a switch between modes)
 * profile              → Auth0 user when provided; undefined otherwise (tests)
 * registerNavGroups    → no-op (this app renders its own sidebar in standalone mode)
 * setNotificationCount → no-op (logged to console)
 *
 * @param profile - Optional ShellProfile from Auth0 (see AuthenticatedApp.tsx).
 */
export function createShellApiStub(profile?: ShellProfile): ShellApi {
    const resolvedTheme = (): Exclude<ShellTheme, 'system'> => {
        if (globalThis.window === undefined) return 'light';
        const stored = localStorage.getItem(THEME_STORAGE_KEY) as ShellTheme | null;
        if (stored === 'dark') return 'dark';
        if (stored === 'light') return 'light';
        return globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    };

    return {
        get theme() {
            return resolvedTheme();
        },
        setTheme(theme: ShellTheme) {
            if (globalThis.window !== undefined) {
                localStorage.setItem(THEME_STORAGE_KEY, theme);
            }
        },
        navigate(path: string) {
            globalThis.history.pushState(null, '', path);
        },
        get profile() {
            return profile;
        },
        registerNavGroups(appId, groups) {
            console.debug('[ShellApiStub] registerNavGroups', { appId, groups });
        },
        setNotificationCount(appId, count) {
            console.debug('[ShellApiStub] setNotificationCount', { appId, count });
        },
    };
}
```

### 6.3 Reading the stub carefully

**`globalThis`, not `window`.** Every environment guard uses
`globalThis.window === undefined` rather than `typeof window === 'undefined'`. The behaviour
is equivalent under jsdom and in the browser, and it keeps `verbatimModuleSyntax` +
`noUnusedLocals` happy without a `typeof` narrowing dance. Keep the style consistent if you
extend the stub.

**localStorage wins over `prefers-color-scheme`.** The order in `resolvedTheme()` is
deliberate and is asserted by `src/shell-api.test.tsx`:

```typescript
it('resolves theme from localStorage before matchMedia', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const matchMediaSpy = vi.mocked(globalThis.matchMedia);

    const shellApi = createShellApiStub();

    expect(shellApi.theme).toBe('dark');
    expect(matchMediaSpy).not.toHaveBeenCalled();   // ← explicit user choice short-circuits
});
```

An explicit user choice must beat the OS preference, and it must do so **without calling
`matchMedia` at all**, that assertion is what stops a future refactor from reordering the
branches.

**The storage key is shared with the shell.** `traceboard-theme` is the same
key the Global Shell's `ThemeProvider` reads. Both origins are usually the same eTLD+1, so a
user who picks dark mode on `https://app.example.com` gets dark mode when they open
the shell. Changing this key to something app-specific "for isolation" breaks that and is a
regression, not a hardening.

**`setTheme` writes but does not re-render.** The stub has no subscribers. In standalone the
re-render comes from the SDK's `ThemeProvider`, which owns the same key; the stub write is
what keeps the two in sync. That is why `SettingsPage` can call `shellApi.setTheme(...)` and
have the whole page respond.

**`navigate` uses `history.pushState`, not the router.** The stub has no router reference,
it is constructed in `AuthenticatedApp` *above* `RouterProvider`, and in tests there may be
no router at all. `pushState` keeps the address bar correct in every context. For in-app
navigation from a component that is definitely inside a router, prefer `<Link>` or
`useNavigate` (§7.5); use `shellApi.navigate` when you need a path that works identically in
both modes.

### 6.4 SPA-G: always `useShellApi()`, never the context directly

```tsx
// ✅ correct
import { useShellApi } from '../shell-api';
const shellApi = useShellApi();

// ❌ wrong, no stub fallback
import { useContext } from 'react';
import { ShellApiContext } from '../shell-api';
const shellApi = useContext(ShellApiContext);   // ShellApi | undefined
```

The second form compiles, then fails in three places:

1. **Unit tests.** Almost every page test renders the component bare, with no
   `ShellApiContext.Provider`. `useContext` returns `undefined` and the first
   `shellApi.theme` throws `Cannot read properties of undefined`. You would have to wrap
   every test render in a provider, which is exactly the boilerplate the hook removes.
2. **Standalone deep links.** Anything rendered outside `AuthenticatedApp`'s provider (an
   error fallback, a portal, a lazily-mounted dialog) gets `undefined`.
3. **Type noise.** `ShellApi | undefined` forces `shellApi?.` optional chaining through
   every call site, and optional chaining hides the bug rather than surfacing it.

`useShellApi()` returns a non-optional `ShellApi` in all three situations. The stub is
cheap (it is a plain object literal with two getters, constructed per call) so there is no
reason to memoise it or hoist it.

**Testing with a specific ShellApi.** Either provide a real context value (when the wiring
itself is the subject) or `vi.mock('../shell-api', () => ({ useShellApi: () => ({ … }) }))`
(when the ShellApi is incidental). `src/layout/AppLayout.test.tsx` uses the second form; the
full object literal is in §13.3.

### 6.5 Cross-app communication: what this contract deliberately omits

`ShellApi` on this platform has **no event bus**. If you have seen `shellApi.eventBus.emit`
in older `platform-micro-app` documentation, that is a different, richer host contract; the
SDK's `ShellApi` used by `platform-react-spa` does not expose one, and inventing a global
`window` event channel to work around it is not acceptable.

Reach for these instead, in order of preference:

| Need | Do this |
|---|---|
| Share server state between two apps | Both read the same backend endpoint through TanStack Query. The API is the integration point, not the browser. |
| Deep-link into another app | `shellApi.navigate('/<their-hostShellRoute>/…')`: the shell resolves it; standalone falls back to a full navigation. |
| Show a count on your own nav entry | `shellApi.setNotificationCount('traceboard', n)` |
| Share user identity | `shellApi.profile`: already the same object in both modes. |
| Share theme / locale | The SDK singletons already do this. Do not re-broadcast them. |
| Genuinely need push-driven fan-out between apps | You need a BFF and a socket transport. That is the `platform-micro-app` template (§10.1). |

The reason for the omission is coupling. An event bus makes two independently deployed apps
depend on an untyped string channel that no CI job can verify; the first rename breaks the
other team silently. A shared REST endpoint has a schema, a version and an owner.

### 6.6 Notification badges

```tsx
const shellApi = useShellApi();
const { data } = useApiQuery<Alert[]>(['alerts', 'unread'], '/alerts', { searchParams: { unread: true } });

useEffect(() => {
    if (data) shellApi.setNotificationCount('traceboard', data.length);
    return () => shellApi.setNotificationCount('traceboard', 0);
}, [shellApi, data]);
```

Two rules: pass `'traceboard'` as the `appId` (the shell keys badges by app, and
another app's id will move the badge onto their nav entry), and always clear the count in
the effect cleanup so an unmounted remote does not leave a stale badge behind. In standalone
the call is a `console.debug` no-op, which is correct, `AppLayout` does not render badges.

---

## 7. Routing: Two Route Tables, One Set of Pages

This template has **two** route definitions and they must be kept in step by hand. There is
no code generation and no shared array of route objects, because the two tables are
structurally different: the standalone one is a data router with a layout route, the
embedded one is a descendant `<Routes>` element with no layout at all.

| | standalone | embedded |
|---|---|---|
| File | `src/routes/browserRouter.tsx` | `src/routes/index.tsx` |
| API | `createBrowserRouter([...])` + `<RouterProvider>` | `<Routes>` / `<Route>` elements |
| Mounted by | `AuthenticatedApp.tsx` | `Console.tsx` |
| Layout route | `<AppLayout />` (TopBar + Sidebar + `<Outlet/>`) | **none**: the shell renders the chrome |
| Base path | `/` | `/traceboard/` (supplied by the shell's matched route) |
| Unmatched path | `<NotFoundPage />` | `<Navigate to="." replace />` |

**A new page is not finished until it exists in both files.** That is rule **SPA-A** applied
to routing, and it is the first thing to check when "the page works locally but is missing
in the shell".

### 7.1 `src/routes/browserRouter.tsx`: standalone

```tsx
import { createBrowserRouter } from 'react-router';
import { AppLayout } from '../layout/AppLayout';
import { HomePage } from '../pages/HomePage';
import { SettingsPage } from '../pages/SettingsPage';
import { NotFoundPage } from '../pages/NotFoundPage';

/**
 * React Router v7 browser router, STANDALONE mode only.
 *
 * Owns the full browser history and renders `AppLayout` (TopBar + Sidebar) as
 * the layout route. Used by `bootstrap.tsx` / `AuthenticatedApp.tsx`.
 *
 * When embedded in the Global Shell, `routes/index.tsx` is used instead, the
 * shell already provides a router context and the chrome, so this file's
 * RouterProvider must never mount there (React Router v7 throws on a nested
 * RouterProvider).
 *
 * Keep the route table in sync with `src/navigation.ts`.
 */
export const router = createBrowserRouter([
    {
        path: '/',
        element: <AppLayout />,
        children: [
            { index: true, element: <HomePage /> },
            { path: 'settings', element: <SettingsPage /> },
            { path: '*', element: <NotFoundPage /> },
        ],
    },
]);
```

Notes:

- **The router object is created at module scope**, exactly once, and imported by
  `AuthenticatedApp`. Creating it inside a component would rebuild the history stack on
  every render and lose the current location.
- **`<AppLayout />` is the layout route**, so the TopBar and Sidebar persist across
  navigations and only the `<Outlet/>` content changes.
- **Child paths have no leading slash** (`'settings'`, not `'/settings'`). They are relative
  to the layout route's `path: '/'`.
- **The `'*'` child sits inside the layout**, so a 404 still renders with the app chrome
  around it rather than as a bare page.
- **`historyApiFallback: true`** in `rsbuild.config.ts` and the `try_files $uri $uri/
  /index.html` rule in `docker/nginx.conf` are what make a deep link like
  `https://app.example.com/settings` reach this router instead of returning a server
  404. Both are required, the first for `pnpm dev`, the second for production (§2.3).

### 7.2 `src/routes/index.tsx`: embedded

```tsx
import { Navigate, Route, Routes } from 'react-router';
import { HomePage } from '../pages/HomePage';
import { SettingsPage } from '../pages/SettingsPage';

/**
 * Route tree for EMBEDDED mode, this app running inside the Global Shell.
 *
 * The shell mounts this remote at `/traceboard/*`. React Router
 * matches these <Route> paths relative to that prefix, so `index` resolves to
 * `/traceboard/` and `settings` to
 * `/traceboard/settings`.
 *
 * No layout route here: the shell already renders ShellLayout (TopBar +
 * Sidebar). Mounting AppLayout as well would nest two shells.
 *
 * Do NOT wrap in <RouterProvider>, the shell already provides a router
 * context and a second RouterProvider throws in React Router v7.
 *
 * Keep in sync with `routes/browserRouter.tsx` and `src/navigation.ts`.
 */
export function EmbeddedRoutes() {
    return (
        <Routes>
            <Route index element={<HomePage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="." replace />} />
        </Routes>
    );
}
```

How the relative matching works: the shell mounts
`<Route path="/traceboard/*" element={<RemoteApp … />} />`. A descendant
`<Routes>` rendered underneath a splat route matches against the *remaining* pathname, so
`index` resolves to `/traceboard/`, `settings` to
`/traceboard/settings`, and this app never has to know or hardcode the
prefix.

The catch-all is `<Navigate to="." replace />`, **not** `<NotFoundPage />`. Two reasons:

1. Inside the shell, a page-level 404 belongs to the shell, it owns the URL bar and the
   overall page identity. A remote rendering its own full-page 404 inside the shell's
   content region looks broken.
2. `to="."` resolves to this app's own index, so a stale bookmark to a removed sub-route
   drops the user on the app's landing page rather than nowhere. `replace` keeps that
   redirect out of the history stack, so Back does not bounce.

`NotFoundPage` therefore exists only in the standalone table, it is the one page that is
legitimately mode-specific.

### 7.3 Adding a route: the exact procedure

Adding `/orders` and `/orders/:id`:

```tsx
// 1. src/routes/browserRouter.tsx, standalone
children: [
    { index: true, element: <HomePage /> },
    { path: 'orders', element: <OrdersPage /> },
    { path: 'orders/:id', element: <OrderDetailPage /> },
    { path: 'settings', element: <SettingsPage /> },
    { path: '*', element: <NotFoundPage /> },       // ← must stay last
],
```

```tsx
// 2. src/routes/index.tsx, embedded
<Routes>
    <Route index element={<HomePage />} />
    <Route path="orders" element={<OrdersPage />} />
    <Route path="orders/:id" element={<OrderDetailPage />} />
    <Route path="settings" element={<SettingsPage />} />
    <Route path="*" element={<Navigate to="." replace />} />   {/* ← must stay last */}
</Routes>
```

```typescript
// 3. src/navigation.ts, only if it needs a sidebar entry
export const NAV_ITEMS: readonly NavItem[] = [
    { id: 'home',     labelKey: 'nav.home',     path: '/',         iconName: 'ShieldCheck' },
    { id: 'orders',   labelKey: 'nav.orders',   path: '/orders',   iconName: 'Box' },
    { id: 'settings', labelKey: 'nav.settings', path: '/settings', iconName: 'Settings' },
] as const;
```

4. `src/layout/navIcons.tsx`: ensure `Box` is in `NAV_ICONS` (it is, in the shipped map).
5. `public/locales/en/traceboard.json`: add `"nav.orders": "Orders"`.
6. `public/locales/es/traceboard.json`: add `"nav.orders": "Pedidos"`.

A detail page (`orders/:id`) gets routes but **no** `NAV_ITEMS` entry, it is reached from
the list, not the sidebar. `isNavItemActive` still keeps the "Orders" item highlighted while
you are on the detail page, because non-index items match their own sub-paths (§7.4).

### 7.4 `src/navigation.ts`: the single source of truth for nav

```typescript
export interface NavItem {
    /** Stable id, used as the React key and the ShellNavGroup item id. */
    id: string;
    /** i18n key in the "traceboard" domain. */
    labelKey: string;
    /** App-relative path, always starting with "/". "/" is the index route. */
    path: string;
    /** lucide-react icon name rendered in the sidebar. */
    iconName: string;
}

/** Route prefix the Global Shell mounts this app under when embedded. */
export const HOST_SHELL_ROUTE = '/traceboard';

/** i18n domain for this app's message catalogs. */
export const I18N_DOMAIN = 'traceboard';

export const NAV_ITEMS: readonly NavItem[] = [
    { id: 'home', labelKey: 'nav.home', path: '/', iconName: 'ShieldCheck' },
    { id: 'settings', labelKey: 'nav.settings', path: '/settings', iconName: 'Settings' },
] as const;

/**
 * Builds the absolute href for a nav item.
 *
 * @param path     - App-relative path from {@link NAV_ITEMS}.
 * @param embedded - true when running inside the Global Shell.
 */
export function navHref(path: string, embedded: boolean): string {
    if (!embedded) return path;
    if (path === '/') return HOST_SHELL_ROUTE;
    return `${HOST_SHELL_ROUTE}${path}`;
}

/**
 * True when `pathname` is the active route for `path`.
 *
 * The index route ("/") only matches exactly; every other route also matches
 * its own sub-paths so a nested detail page keeps the parent item highlighted.
 */
export function isNavItemActive(path: string, pathname: string, embedded: boolean): boolean {
    const href = navHref(path, embedded);
    const normalised = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    const target = href.length > 1 ? href.replace(/\/$/, '') : href;

    if (path === '/') return normalised === target || normalised === '';
    return normalised === target || normalised.startsWith(`${target}/`);
}
```

`NAV_ITEMS` stores **paths, not hrefs**, and `labelKey`s, **not labels**. Both are resolved
late, differently per mode:

| Consumer | Mode | Call |
|---|---|---|
| `layout/AppLayout.tsx` | standalone | `navHref(item.path, false)` → `/settings` |
| `Console.tsx` (`NavRegistrar`) | embedded | `navHref(item.path, true)` → `/traceboard/settings` |

The two edge cases `navHref` exists to handle:

- `navHref('/', true)` returns `/traceboard`: **not**
  `/traceboard/`. A trailing slash on the index href makes the shell's
  active-link comparison miss and the Home item never highlights.
- `isNavItemActive` normalises trailing slashes on both sides before comparing, then
  distinguishes the index route (exact match only, or the empty string) from every other
  route (exact match **or** a `/`-delimited prefix). The `/`-delimited part is what stops
  `/settings-other` from lighting up the `/settings` item while still letting
  `/settings/profile` do so.

Both functions are pure and fully unit-tested in `src/navigation.test.ts`: extend those
tests when you add a case, they run in milliseconds and catch exactly the class of bug that
is otherwise only visible by clicking around in two deployments.

### 7.5 Navigating in code

```tsx
// ✅ Declarative links inside a page, relative, works in both modes
import { Link } from 'react-router';
<Link to="orders/abc">Open order</Link>          // resolves under the current route
<Link to="/settings">Settings</Link>             // standalone-absolute, see caveat below

// ✅ Programmatic, mode-agnostic
const shellApi = useShellApi();
shellApi.navigate(navHref('/orders', embedded)); // embedded flag from context, rarely needed

// ✅ Programmatic, inside a component that is definitely under a router
const navigate = useNavigate();
navigate('orders/abc');                          // relative, safe in both modes
```

The one thing to be careful about is **absolute paths**. `<Link to="/settings">` navigates
to the host origin's `/settings`, which is correct standalone and wrong when embedded (the
shell expects `/traceboard/settings`). Prefer relative targets inside
pages; when you genuinely need an absolute one, build it with `navHref`.

`AppLayout` is the exception that proves the rule: it uses `useNavigate()` with an absolute
`/settings` because it only ever runs standalone (§4.5).

### 7.6 Testing routes

Both route modules have committed tests, and they use two different techniques worth
copying.

**`EmbeddedRoutes`: render it inside `MemoryRouter` and assert on the page:**

```tsx
import { MemoryRouter } from 'react-router';
import { EmbeddedRoutes } from './index';

it('redirects unknown paths back to the app index instead of 404ing the shell', () => {
    render(
        <MemoryRouter initialEntries={['/nope']}>
            <EmbeddedRoutes />
        </MemoryRouter>,
    );

    expect(screen.getByTestId('home-page')).toBeInTheDocument();
});
```

Use `MemoryRouter`, never `BrowserRouter`, in tests, jsdom's history is shared between
tests in a file and leaks state between them.

**`browserRouter`: mock `createBrowserRouter` and assert on the route table:**

```tsx
const { createBrowserRouterMock } = vi.hoisted(() => ({
    createBrowserRouterMock: vi.fn(() => ({ id: 'router' })),
}));

vi.mock('react-router', () => ({
    createBrowserRouter: createBrowserRouterMock,
    Outlet: () => null,
    Link: () => null,
    useLocation: () => ({ pathname: '/' }),
    useNavigate: () => vi.fn(),
}));

it('builds a layout route with index, settings and catch-all children', async () => {
    await import('./browserRouter');

    const routes = createBrowserRouterMock.mock.calls[0][0];
    expect(routes[0].path).toBe('/');
    expect(routes[0].children.map((c) => c.path ?? 'index')).toEqual(['index', 'settings', '*']);
});
```

`vi.hoisted` is required because `vi.mock` factories are hoisted above the imports, a plain
top-level `const` would still be in the temporal dead zone when the factory runs. The dynamic
`await import('./browserRouter')` is what evaluates the module *after* the mock is installed;
a static import would evaluate the real `createBrowserRouter` first.

**When you add a route, extend both tests.** The `browserRouter` assertion is a literal
array comparison, so it fails loudly if the two tables drift, which is the point.

---

## 8. Internationalisation (`@gradera/platform-sdk/i18n`)

### 8.0 Localization from Day 1: Bootstrap Sequence

**Do this before writing any UI text.** Wiring localization after the fact requires touching
every component. The skeleton already ships steps 1-5 wired up; steps 6-8 are yours on every
change. This is rule **SPA-E**.

| Step | Action | See |
|---|---|---|
| 1 | `@gradera/platform-sdk` is in `dependencies` (i18n ships from the `/i18n` sub-path) | §3.2 |
| 2 | `public/locales/en/traceboard.json` and `public/locales/es/traceboard.json` exist | §8.4 |
| 3 | Populate **both** locale files using the key taxonomy | §8.4 |
| 4 | `App.tsx` (standalone) mounts `LocalizationProvider` + `SEED_MESSAGES` | §8.2 |
| 5 | `Console.tsx` (embedded) mounts `MicroAppNamespaceProvider` | §8.3 |
| 6 | Use `useTranslations(I18N_DOMAIN)` in every component that renders visible text | §8.5 |
| 7 | Add the `@gradera/platform-sdk/i18n` mock to every test file that renders such a component | §8.7 |
| 8 | Add each new key to `en` **and** `es` in the same commit | §8.4 |

> Every string visible to the user must come from a locale key, never hardcode display text
> in JSX. This includes `aria-label`, `alt`, `title`, placeholder text and button labels.
> The two exceptions in the shipped skeleton are the `ErrorBoundary` fallback (§5.5, it must
> survive a broken i18n layer) and the literal theme names `light` / `dark` / `system` on
> `SettingsPage`, which are protocol values rather than prose.

---

### 8.1 Key Distinction: `MicroAppNamespaceProvider` vs `LocalizationProvider`

| Provider | Where to use | Effect |
|---|---|---|
| `LocalizationProvider` | Shell root + this app's standalone `App.tsx` | **Creates** the locale context tree, owns locale state and persistence |
| `MicroAppNamespaceProvider` | `Console.tsx` (the MF-exposed root) | **Joins** the EXISTING host context and registers this app's domains into it, does NOT create a new context |

Exactly one `LocalizationProvider` may exist per page. Standalone, this app mounts it.
Embedded, the shell has already mounted it and this app joins with
`MicroAppNamespaceProvider`. Mounting `LocalizationProvider` in the exposed entry creates a
second, isolated context: the shell's language switcher changes the chrome, your panel stays
in English, and nothing logs a warning (**SPA-A**, §5.2).

Both providers come from `@gradera/platform-sdk/i18n`, which is declared `singleton: true`
**with `eager: true`** in `rsbuild.config.ts`. That matters here more than anywhere else:
the sub-path carries `LocalizationContext`, created by `React.createContext`. Two copies of
the module means two distinct context objects, so `MicroAppNamespaceProvider` writes into
one and the shell's `LocalizationProvider` reads the other, `useLocalizationContext()`
comes back `undefined` and every `t()` returns its raw key. Declaring only the package root
as a singleton is **not** enough; sub-paths are separate modules to the MF runtime (§2.5).

---

### 8.2 `App.tsx`: Standalone Provider with `SEED_MESSAGES`

`App.tsx` runs **only in standalone mode** (via `bootstrap.tsx` → `AuthenticatedApp.tsx`).
When this app runs inside the shell, the file is never evaluated, the shell's
`LocalizationProvider` supplies the context.

`SEED_MESSAGES` seeds the English catalog synchronously so text is visible on first render without waiting for `loadLocale` to resolve.

The full file is in §4.4. The localization-relevant part:

```tsx
// src/App.tsx (excerpt)
import { LocalizationProvider } from '@gradera/platform-sdk/i18n';

// Static imports, no cross-origin fetch at runtime. One pair (en + es) per domain.
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

// SEED_MESSAGES: the initial English catalog, loaded synchronously on first render.
const SEED_MESSAGES = { 'traceboard': messagesEN as Record<string, string> };

// CATALOGS: every supported locale. loadLocale resolves from here.
const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

// MUST be outside the component, a stable reference across renders.
const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

<LocalizationProvider
    defaultLocale="en"
    supportedLocales={['en', 'es']}
    availableLocales={[{ code: 'en', label: 'English' }, { code: 'es', label: 'Español' }]}
    domains={['traceboard']}
    messages={SEED_MESSAGES}
    loadLocale={loadLocale}
    persistLocale
>
```

| Prop | Purpose |
|---|---|
| `defaultLocale="en"` | Locale used before the user chooses and before storage is read |
| `supportedLocales={['en','es']}` | Locales the app will attempt to load |
| `availableLocales={[…]}` | `{ code, label }` pairs the shell's / app's language switcher renders. The `label` is intentionally **not** translated, a language name is always shown in its own language |
| `domains={['traceboard']}` | Every domain this app owns. A key in a domain that is not listed never resolves |
| `messages={SEED_MESSAGES}` | Synchronous English seed, so the first paint shows real text |
| `loadLocale` | Async resolver for the other locales; here it just reads the statically imported `CATALOGS` |
| `persistLocale` | Writes the choice to storage so a reload keeps it |

#### Multiple domains in `App.tsx`

The skeleton ships with exactly one domain, `traceboard`. When the app grows a
second one (typically a shared component library with its own catalog) import all locale
files and register them in **both** `SEED_MESSAGES` and `CATALOGS`, and list every domain in
the `domains` prop:

```tsx
// Multiple domains
import appEN    from '../public/locales/en/traceboard.json';
import sharedEN from '../public/locales/en/shared-components.json';
import appES    from '../public/locales/es/traceboard.json';
import sharedES from '../public/locales/es/shared-components.json';

const SEED_MESSAGES = {
    'traceboard': appEN    as Record<string, string>,
    'shared-components':     sharedEN as Record<string, string>,
};

const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: {
        'traceboard': appEN    as Record<string, string>,
        'shared-components':     sharedEN as Record<string, string>,
    },
    es: {
        'traceboard': appES    as Record<string, string>,
        'shared-components':     sharedES as Record<string, string>,
    },
};

// Also list all domain names in LocalizationProvider's domains prop:
//   domains={['traceboard', 'shared-components']}
// …and in MicroAppNamespaceProvider's domains prop in the exposed entry.
// The two lists must match. A domain registered standalone but not embedded
// renders raw keys inside the shell and only inside the shell.
```

---

### 8.3 `Console.tsx`: `MicroAppNamespaceProvider` wiring

The MF-exposed root uses the same static-import + `CATALOGS` / `loadLocale` pattern as
`App.tsx`, but wraps with `MicroAppNamespaceProvider` (**not** `LocalizationProvider`). See
§5.1 for the complete file.

Four rules that **must** be followed:

1. `CATALOGS` and `loadLocale` are defined **outside the component function**. A new
   object/function identity on every render re-fires `MicroAppNamespaceProvider`'s internal
   `useEffect`, leaving namespaces perpetually pending and `t()` returning raw key names.
   The same applies to the `domains` array, `[I18N_DOMAIN]` is a fresh array literal per
   render, so if you extend this to several domains, hoist the array to module scope.
2. Use `cacheCatalogs={false}` so locale switches always re-resolve from the bundled
   catalogs, avoiding stale entries after a hot reload or a language change.
3. All catalog imports are **static**. A `fetch('/locales/en/…')` at runtime resolves
   against the **shell's** origin, not this app's, and returns the shell's `index.html` (or
   a CORS error). Static imports are inlined into the chunk and cannot fail this way.
4. Anything that needs `useTranslations` must be a **child** of the provider, not the same
   component that renders it, which is why `NavRegistrar` exists (§5.3).

```tsx
// src/Console.tsx, localization excerpt (see §5.1 for the full file)

import { MicroAppNamespaceProvider, useTranslations } from '@gradera/platform-sdk/i18n';
import { I18N_DOMAIN } from './navigation';

// 1. Static imports, one pair per domain
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

// 2. Stable references, OUTSIDE the component
const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

// 3. Use MicroAppNamespaceProvider in the component render
export default function Console({ shellApi }: Readonly<ConsoleProps>) {
    return (
        <ErrorBoundary label="Console">
            <MicroAppNamespaceProvider
                appName="traceboard"
                domains={[I18N_DOMAIN]}
                loadLocale={loadLocale}
                cacheCatalogs={false}
            >
                <ShellApiContext.Provider value={shellApi}>
                    <QueryClientProvider client={queryClient}>
                        {/* NavRegistrar calls useTranslations, it must be INSIDE the provider */}
                        <NavRegistrar shellApi={shellApi} />
                        <EmbeddedRoutes />
                    </QueryClientProvider>
                </ShellApiContext.Provider>
            </MicroAppNamespaceProvider>
        </ErrorBoundary>
    );
}
```

There is no `messages` / seed prop here. Seeding is the *creating* provider's job; the
joining provider hands over `loadLocale` and lets the host resolve. The host already has a
locale selected by the time this remote mounts, so there is no first-paint gap to cover.

#### The duplication between `App.tsx` and the exposed entry is intentional

Both files declare a `CATALOGS` map and a `loadLocale`. Factoring them into a shared
`src/i18n.ts` looks tidy and is a trap: the two providers take different props, and a shared
module invites someone to also share the *provider choice*, which is exactly the SPA-A
violation this chapter exists to prevent. Fifteen duplicated lines are cheaper than a
disconnected locale context. If you do extract the catalogs (not the providers), keep the
extracted module free of any React import.

### 8.4 Locale Catalog: File Structure and Key Taxonomy

#### Directory layout

```
public/
└── locales/
    ├── en/
    │   └── traceboard.json   ← one file per i18n domain (English)
    └── es/
        └── traceboard.json   ← identical keys, Spanish values
```

Every key present in `en/` **must** also exist in `es/`, added in the **same commit**.
A missing key falls back to the raw key name in production, the user sees `orders.title`
where a heading should be. Nothing warns you; the catalogs are plain JSON with no schema
check in CI, so the discipline is the control.

These files live under `public/` but are **never served as static assets to the browser at
runtime**. They are `import`ed by `App.tsx` and `Console.tsx`, which
means Rspack inlines them into the JS bundle (`resolveJsonModule: true` in
`tsconfig.json` is what makes the import type-check). `public/` is simply a conventional
home for them.

#### The shipped catalog

This is `public/locales/en/traceboard.json` exactly as scaffolded, the minimum
key set every screen in the skeleton needs:

```json
{
    "app.title": "TraceBoard",
    "app.subtitle": "TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed",
    "nav.group": "Applications",
    "nav.home": "Home",
    "nav.settings": "Settings",
    "home.title": "TraceBoard",
    "home.subtitle": "Welcome to TraceBoard",
    "home.emptyState": "Replace this placeholder with your first feature.",
    "settings.title": "Settings",
    "settings.theme.label": "Theme",
    "settings.language.label": "Language",
    "notFound.title": "Page not found",
    "notFound.body": "The page you requested does not exist.",
    "notFound.backHome": "Back to home",
    "error.title": "Something went wrong",
    "error.retry": "Try again",
    "loading.label": "Loading"
}
```

`nav.group` is special: it is the label of the sidebar **group**, rendered by `AppLayout`
standalone and passed to `shellApi.registerNavGroups` when embedded. It is seeded from the
`navGroupLabel` scaffolder parameter so the group reads the same in the shell's sidebar as
the registry payload's `navGroup.label`.

#### Key taxonomy: `en` reference file

Use these categories as a fill-in checklist when you add a feature area to the catalog. Any
screen that fetches data needs at minimum the `status`, `action`, `empty`, `error` and `aria`
groups, those are the states §13.5 will ask you to test, and a state you cannot name in the
catalog is a state you have not designed.

```json
{
  "page.title":          "My Page",
  "section.primary":     "Primary Section",
  "section.secondary":   "Secondary Section",

  "status.live":         "Live",
  "status.connecting":   "Connecting to live data…",
  "status.loading":      "Loading…",
  "status.error":        "Something went wrong",
  "status.empty":        "No items to show",

  "badge.active":        "Active",
  "badge.inactive":      "Inactive",
  "badge.error":         "Error",

  "action.refresh":      "Refresh",
  "action.retry":        "Retry",
  "action.save":         "Save",
  "action.cancel":       "Cancel",
  "action.delete":       "Delete",
  "action.viewDetails":  "View Details",

  "filter.all":          "All",
  "filter.active":       "Active only",
  "sort.label":          "Sort by",

  "status.updatedAt":    "Updated {date}",
  "count.items":         "{count} items",
  "trend.increase":      "{pct}% increase since last update",
  "trend.decrease":      "{pct}% decrease since last update",

  "aria.mainList":       "Main items list",
  "aria.filterPanel":    "Filter panel",
  "aria.refreshButton":  "Refresh data",
  "aria.closeDialog":    "Close dialog",
  "aria.loadingItem":    "Loading {label}",

  "empty.title":         "No items yet",
  "empty.subtitle":      "Items will appear here once they are created.",
  "error.default":       "Unable to load data",
  "error.retryHint":     "Check your connection and try again."
}
```

The Spanish counterpart must contain **every** key from the English file, in the same order,
with translated values:

```json
{
  "page.title":          "Mi Página",
  "status.connecting":   "Conectando a datos en vivo…",
  "status.empty":        "Sin elementos para mostrar",
  "action.retry":        "Reintentar",
  "count.items":         "{count} elementos",
  "aria.mainList":       "Lista principal de elementos",
  "empty.title":         "Sin elementos aún",
  "error.default":       "No se pueden cargar los datos"
}
```

Keeping the two files in the same key order is a convention, not a requirement, but it makes
a missing key visible in a side-by-side diff, which is the only check there is.

#### Interpolation syntax

Use `{paramName}` for runtime values. Pass the interpolation object as the second argument to `t()`:

```tsx
// Locale JSON:  "status.updatedAt": "Updated {date}"
String(t('status.updatedAt', { date: '10:30 AM' }, 'Updated'))
// → "Updated 10:30 AM"

// Locale JSON:  "trend.increase": "{pct}% increase since last update"
String(t('trend.increase', { pct: 12 }, '+12%'))
// → "12% increase since last update"
```

---

### 8.5 `useTranslations` in pages and components

The SDK's hook takes the **domain** and returns the translate function **directly**:

```tsx
const t = useTranslations(I18N_DOMAIN);   // t: (key: string) => string
t('home.title');
```

It does **not** return `{ t }`, and `t` does **not** take a fallback argument. If you have
seen `const { t } = useTranslations(...)` or `t(key, params, fallback)` in older
`platform-micro-app` material, that is a different i18n package, code written that way
fails to compile here (`Property 't' does not exist on type '(key: string) => string'`).

```tsx
// src/pages/HomePage.tsx, the shipped page, in full
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { I18N_DOMAIN } from '../navigation';

export function HomePage() {
    const t = useTranslations(I18N_DOMAIN);

    return (
        <section className="flex flex-col gap-4 p-8" data-testid="home-page">
            <h1 className="text-3xl font-bold">{t('home.title')}</h1>
            <p className="max-w-2xl opacity-80">{t('home.subtitle')}</p>
            <p className="max-w-2xl text-sm opacity-60">{t('home.emptyState')}</p>
        </section>
    );
}
```

Always import the domain constant from `src/navigation.ts` rather than typing the string:

```tsx
import { I18N_DOMAIN } from '../navigation';        // ✅ one definition
const t = useTranslations(I18N_DOMAIN);

const t = useTranslations('traceboard'); // ❌ a typo here silently returns raw keys
```

#### `useTranslations` rules

| Rule | Reason |
|---|---|
| Call it at the top level of the component | It is a React hook, never inside a loop, condition or callback |
| Pass the domain constant, not a literal | A misspelled domain resolves nothing and warns nowhere |
| Call it once per domain | A component using two domains calls the hook twice, with two names |
| Keys are flat, dot-separated strings | There is no nesting in these catalogs; `"home.title"` is one key, not an object path |
| Put `t` in the dependency array of any effect that uses it | Its identity changes when the locale changes, that is what re-labels the sidebar in `NavRegistrar` (§5.3) |
| Never build a key by concatenation from user data | `t('status.' + row.state)` cannot be grepped, so the key silently disappears from the catalog in the next cleanup. Use an explicit map |

```tsx
// Using keys from two domains in one component
const t       = useTranslations(I18N_DOMAIN);
const tShared = useTranslations('shared-components');
```

```tsx
// ✅ Explicit map instead of a computed key
const STATUS_KEY = {
    open: 'status.open',
    closed: 'status.closed',
    pending: 'status.pending',
} as const;

<span>{t(STATUS_KEY[order.status])}</span>
```

#### `useLocale`: reading and changing the language

`useLocale()` returns `{ locale, setLocale }` and works identically in both modes: standalone
it drives this app's `LocalizationProvider`, embedded it drives the **shell's**, so changing
the language from a page inside the remote also re-labels the shell chrome.

```tsx
// src/pages/SettingsPage.tsx (excerpt)
import { useLocale, useTranslations } from '@gradera/platform-sdk/i18n';
import { I18N_DOMAIN } from '../navigation';
import { useShellApi } from '../shell-api';

const LOCALES = [
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Español' },
] as const;

export function SettingsPage() {
    const t = useTranslations(I18N_DOMAIN);
    const shellApi = useShellApi();
    const { locale, setLocale } = useLocale();

    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">{t('settings.language.label')}</legend>
            <div className="flex gap-2">
                {LOCALES.map((option) => (
                    <button
                        key={option.code}
                        type="button"
                        aria-pressed={locale === option.code}
                        onClick={() => setLocale(option.code)}
                        className="rounded-md border px-3 py-1.5 text-sm"
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </fieldset>
    );
}
```

Two accessibility points that are easy to lose: the group is a `<fieldset>` with a
`<legend>`, so a screen reader announces "Language" before each option; and the current
choice is exposed with `aria-pressed`, not a CSS class, so the state is perceivable without
sight. The same pattern is used for the theme buttons above it (§13.5A).

Language names (`English`, `Español`) are **not** translated. A language is always listed in
its own language, that is the one legitimate hardcoded-string case in a picker.

### 8.6 Domain naming convention

This app's domain is `traceboard`: the value of the `mfeName` scaffolder
parameter, and it appears in five places that must agree:

| Place | Value |
|---|---|
| `src/navigation.ts` | `export const I18N_DOMAIN = 'traceboard'` |
| `public/locales/{en,es}/…json` | the **file name** |
| `App.tsx` | the `SEED_MESSAGES` / `CATALOGS` key and the `domains` prop |
| `Console.tsx` | the `CATALOGS` key, `appName` and `domains` prop |
| the MF remote name in `rsbuild.config.ts` | `name: 'traceboard'`: same string by convention |

For a **second** domain, use `<appname>-<noun>`:

| Use case | Domain name pattern | Example |
|---|---|---|
| Primary feature area | the app name itself | `traceboard` |
| Additional feature area | `<appname>-<feature>` | `traceboard-orders` |
| Shared component library | `<library>-<component>` | `flow-card-dashboard` |
| Sub-feature page | `<appname>-<page>` | `traceboard-detail` |

Multiple domains are allowed and encouraged for separation of concerns, most usefully when
a catalog is shared with another app through a published package. What is *not* allowed is
one app registering a domain another app owns: the host merges all registered domains into
one namespace map, and the second registration wins non-deterministically.

### 8.7 Testing: mocking `@gradera/platform-sdk/i18n`

Every test file that renders a component calling `useTranslations` must mock the module.
Without it, the hook throws because no provider is present, and wrapping every render in a
real `LocalizationProvider` would make each test load and resolve catalogs asynchronously.

```tsx
// Place ABOVE the import of the component under test.
vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => (key: string) => key,
}));

import { HomePage } from './HomePage';
```

Add `useLocale` when the component uses it, and the two providers when the component
renders them:

```tsx
vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => (key: string) => key,
    useLocale: () => ({ locale: 'en', setLocale: vi.fn() }),
    MicroAppNamespaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    LocalizationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
```

**The mock returns the key itself**, so assertions are written against keys:

```tsx
// ✅ Assert against the key, that is what the mock renders
it('renders the localized title, subtitle and empty state', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('home.title');
    expect(screen.getByText('home.subtitle')).toBeInTheDocument();
    expect(screen.getByText('home.emptyState')).toBeInTheDocument();
});

// ❌ Never assert against English prose, the mock never produces it
expect(screen.getByText('Welcome to …')).toBeInTheDocument();   // always fails
```

This is the opposite convention to `platform-micro-app`, whose i18n mock returns a
`fallback` argument. Here there is no fallback parameter, so the key **is** the readable
identifier. The upside is that a renamed key breaks its test immediately, at the assertion,
rather than silently continuing to pass against an unchanged fallback string.

Three consequences worth internalising:

- **The mock is fully synchronous.** Never wrap a translated render in `waitFor` or `act`
  loops waiting for catalogs, there is nothing to wait for.
- **The mock must be declared before the component import.** `vi.mock` is hoisted, but the
  file reads far more clearly with the mock first, and the shipped tests all follow that
  order.
- **Tests never assert that a key exists in the catalog.** Nothing does. Key/catalog drift is
  caught by the `en`/`es` discipline in §8.4 and by review, which is exactly why both files
  must change in the same commit.

---

## 9. Data Fetching: Direct to REST

This is the primary data chapter. There is one transport, one client, and one cache:

```
component
   └─ useApiQuery / useApiMutation      src/api/useApiQuery.ts     ← the only React surface
        └─ api.get / api.post / …       src/api/httpClient.ts      ← base URL, Bearer token, JSON, ApiError
             └─ fetch()                  the browser
                  └─    nestjs-api / dotnet-api behind the gateway
   … all cached by the single QueryClient in src/api/queryClient.ts
```

**There is no transport decision to make.** `platform-micro-app` asks you to choose between
Socket.IO, SSE, REST and GraphQL because it owns a BFF that can speak any of them. This
template owns no server, so REST-over-`fetch` with TanStack Query on top is the whole story.
If a user story genuinely requires server push, that is a signal to use a different
template, not to bolt a `WebSocket` onto this one, see §10.1.

Rule **SPA-H**: every network call goes through `src/api/httpClient.ts`, and every component
reaches it through `useApiQuery` / `useApiMutation`. A bare `fetch` in a component bypasses
base-URL resolution, the Auth0 token, JSON parsing and `ApiError` shaping, all four of which
are load-bearing.

### 9.1 Choosing the shape of the call

| The user story says… | Use |
|---|---|
| "show a list of…", "search", "paginate", "filter" | `useApiQuery` with the filter in the query key |
| "create / update / delete" | `useApiMutation` + `invalidateQueries` |
| "the number should stay up to date" | `useApiQuery` with `refetchInterval` (polling) |
| "only load when the user opens the panel" | `useApiQuery` with `enabled: isOpen` |
| "must update the instant the server changes" (sub-second push) | **Wrong template.** §10.1 |
| "needs data from four services in one payload" | Ask the backend for an aggregate endpoint, or **wrong template.** §10.1 |

Polling is the honest answer to most "live" requirements on a template with no push
transport. Say so explicitly in the clarification step (§0.1.1) rather than discovering it
after implementation:

```tsx
// A 15-second poll. Pauses automatically when the tab is hidden.
const { data } = useApiQuery<Job[]>(['jobs'], '/jobs', undefined, {
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
});
```

### 9.2 `src/api/httpClient.ts`: the typed fetch wrapper

```typescript
/**
 * REST client for TraceBoard.
 *
 * This SPA has NO BFF, the browser calls backend REST APIs directly
 * (e.g. a `nestjs-api` or `dotnet-api` service behind the platform gateway).
 *
 * Base URL is baked in at build time from VITE_API_BASE_URL. There is no
 * runtime server that could inject it: a static SPA image contains only the
 * files produced by `pnpm build`, so the value must be correct at build time.
 *
 * Auth: every request carries a fresh Auth0 access token. The token resolver is
 * registered once by whichever entry owns the session:
 *   - standalone → AuthenticatedApp.tsx  (useAccessToken from the SDK)
 *   - embedded   → Console.tsx (the host shell's resolver)
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

type AccessTokenResolver = () => Promise<string>;

let resolveAccessToken: AccessTokenResolver | null = null;

/**
 * Registers the function used to obtain a fresh access token.
 * Call once during app bootstrap. Passing null clears it (used by tests).
 */
export function setAccessTokenResolver(resolver: AccessTokenResolver | null): void {
    resolveAccessToken = resolver;
}

/** Thrown for any non-2xx response. Carries the status and parsed body. */
export class ApiError extends Error {
    readonly status: number;
    readonly body: unknown;

    constructor(status: number, statusText: string, body: unknown) {
        super(`[api] ${status} ${statusText}`);
        this.name = 'ApiError';
        this.status = status;
        this.body = body;
    }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
    /** Request body, serialised as JSON unless it is already a BodyInit. */
    body?: unknown;
    /** Query string parameters appended to the path. Undefined values are dropped. */
    searchParams?: Record<string, string | number | boolean | undefined>;
    /** Skip the Authorization header (public endpoints). Defaults to false. */
    anonymous?: boolean;
}
```

The request pipeline (`apiFetch`) then, in order: normalises the path and appends defined
search params; sets `Accept: application/json` unless overridden; serialises a plain-object
body as JSON (and passes `FormData` / `Blob` / `URLSearchParams` / `string` through
untouched); resolves a fresh Bearer token unless `anonymous`; calls `fetch`; parses the body
by content type; and throws `ApiError` on any non-2xx. The verb helpers are thin wrappers:

```typescript
export const api = {
    get:    <T>(path: string, options?: ApiRequestOptions) => apiFetch<T>(path, { ...options, method: 'GET' }),
    post:   <T>(path: string, body?: unknown, o?: ApiRequestOptions) => apiFetch<T>(path, { ...o, method: 'POST', body }),
    put:    <T>(path: string, body?: unknown, o?: ApiRequestOptions) => apiFetch<T>(path, { ...o, method: 'PUT', body }),
    patch:  <T>(path: string, body?: unknown, o?: ApiRequestOptions) => apiFetch<T>(path, { ...o, method: 'PATCH', body }),
    delete: <T>(path: string, options?: ApiRequestOptions) => apiFetch<T>(path, { ...options, method: 'DELETE' }),
};
```

Each behaviour and the reason it is there:

| Behaviour | Why |
|---|---|
| `API_BASE_URL` read **once at module scope**, trailing slash stripped | It is a compile-time constant (`source.define`); reading it per call would be pointless. Stripping the slash makes `${base}${path}` unambiguous whether or not the configured value ends in `/` |
| `buildUrl` prefixes a missing leading `/` on the path | `api.get('orders')` and `api.get('/orders')` behave identically, a caller should not have to remember |
| `searchParams` drops `undefined` values, and omits `?` entirely if nothing survives | Prevents `?q=undefined` reaching the backend, and prevents a bare trailing `?` from creating a distinct cache key at the CDN |
| A plain object body is `JSON.stringify`-ed and gets `Content-Type: application/json` | The common case, without boilerplate at every call site |
| `FormData` / `Blob` / `URLSearchParams` / `string` bodies pass through untouched, with **no** `Content-Type` | The browser must set the multipart boundary itself. Setting `Content-Type` on a `FormData` request corrupts it, a classic, hard-to-diagnose upload bug |
| The token resolver is consulted **per request**, not cached | Auth0 access tokens expire. `useAccessToken()` returns a resolver that refreshes silently; caching the string would start returning 401 an hour into a session |
| `anonymous: true` opts out of the `Authorization` header | Public endpoints that reject unexpected credentials |
| `204` returns `null`; non-JSON content types return `res.text()` | A `DELETE` returning 204 must not blow up in `res.json()` |
| Non-2xx throws `ApiError` carrying `status` and the **parsed** body | The retry policy branches on `status` (§9.5) and the UI can render the server's own error message |
| `Accept: application/json` is set unless the caller overrides it | Content negotiation, without preventing a caller from asking for CSV |

### 9.3 Registering the access-token resolver

`httpClient` has no dependency on Auth0 or on the shell, it holds a module-level function
reference that whichever entry owns the session installs at bootstrap:

```tsx
// src/AuthenticatedApp.tsx, standalone
const getAccessToken = useAccessToken();          // from @gradera/platform-sdk/auth
useMemo(() => setAccessTokenResolver(getAccessToken), [getAccessToken]);
```

Embedded, the host shell already holds an authenticated session; the resolver comes from the
shell side of the MF boundary and `@auth0/auth0-react` is a singleton, so there is exactly
one token cache in the page.

Three properties of this design:

- **`httpClient` is importable in a unit test with no auth at all.** `resolveAccessToken`
  starts as `null` and requests simply go out unauthenticated. Tests call
  `setAccessTokenResolver(null)` in `beforeEach` and `afterEach` to keep that state clean
  (§13.4).
- **Registration happens during render, not in an effect.** An effect would run *after* the
  first child's mount-time query, and the first request of every session would 401 (§4.3).
- **Never store a token in a module variable, `localStorage` or a React context.** Store the
  *resolver*. Tokens expire; resolvers do not.

### 9.4 `src/api/useApiQuery.ts`: the React surface

```typescript
import { useMutation, useQuery, type UseMutationOptions, type UseQueryOptions } from '@tanstack/react-query';
import { api, type ApiError, type ApiRequestOptions } from './httpClient';

type QueryOptions<T> = Omit<UseQueryOptions<T, ApiError>, 'queryKey' | 'queryFn'>;

export function useApiQuery<T>(
    queryKey: readonly unknown[],
    path: string,
    requestOptions?: ApiRequestOptions,
    options?: QueryOptions<T>
) {
    return useQuery<T, ApiError>({
        queryKey,
        queryFn: () => api.get<T>(path, requestOptions),
        ...options,
    });
}

type MutationOptions<TData, TVariables> = Omit<
    UseMutationOptions<TData, ApiError, TVariables>,
    'mutationFn'
>;

export function useApiMutation<TData, TVariables = void>(
    path: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST',
    options?: MutationOptions<TData, TVariables>
) {
    return useMutation<TData, ApiError, TVariables>({
        mutationFn: (variables: TVariables) => {
            switch (method) {
                case 'PUT':
                    return api.put<TData>(path, variables);
                case 'PATCH':
                    return api.patch<TData>(path, variables);
                case 'DELETE':
                    return api.delete<TData>(path);
                default:
                    return api.post<TData>(path, variables);
            }
        },
        ...options,
    });
}
```

The error type is pinned to `ApiError`, which is the whole point of the wrapper: `error` in
a component is typed `ApiError | null`, so `error?.status === 404` type-checks without a
cast, and the retry policy in §9.5 can rely on it.

```tsx
interface Order { id: string; status: string }

// Read
const { data, isLoading, error } = useApiQuery<Order[]>(['orders'], '/orders');

// Read with query params, note they belong in the KEY as well as the request
const { data } = useApiQuery<Order[]>(
    ['orders', { status: 'open', page }],
    '/orders',
    { searchParams: { status: 'open', page } },
);

// Write
const createOrder = useApiMutation<Order, { sku: string }>('/orders');
createOrder.mutate({ sku: 'X1' });
```

**The query key must contain every input the request depends on.** `useApiQuery` cannot
derive the key from the path and `searchParams`: if you pass the page number to
`searchParams` but not to the key, page 2's response overwrites page 1's cache entry under
the same key and the list stops changing when you paginate. Use a serialisable object as the
last key element, as above.

#### When to drop to `useQuery` directly

`useApiQuery` covers `GET` with a stable path. Use `useQuery` with `api.get` in the
`queryFn` when you need something it does not model, an infinite query, a dependent chain,
a `select` transform over a big payload, or a path built from the variables:

```tsx
// A path derived from an id, with a select transform. Still goes through `api`.
const { data: names } = useQuery<Order[], ApiError, string[]>({
    queryKey: ['orders', 'by-customer', customerId],
    queryFn: () => api.get<Order[]>(`/customers/${customerId}/orders`),
    enabled: Boolean(customerId),
    select: (orders) => orders.map((o) => o.id),
});
```

That is still **SPA-H**-compliant: the rule is "go through `httpClient`", not "never call
`useQuery`". What is never acceptable is `queryFn: () => fetch('/orders').then(r => r.json())`.

### 9.5 `src/api/queryClient.ts`: one client, one retry policy

```typescript
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './httpClient';

/**
 * Shared TanStack Query client.
 *
 * Created once at module scope so the cache survives re-renders. When this app
 * is embedded in the Global Shell, @tanstack/react-query is an MF singleton, so
 * this module (and therefore this cache) is shared with the host.
 *
 * Retry policy: never retry a 4xx (the request itself is wrong, retrying just
 * burns quota and delays the error surfacing). Retry 5xx and network errors
 * twice with exponential backoff.
 */
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
                if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
                    return false;
                }
                return failureCount < 2;
            },
            retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
        },
        mutations: {
            retry: false,
        },
    },
});
```

| Default | Value | Rationale |
|---|---|---|
| `staleTime` | `30_000` | Half a minute of "fresh" is long enough to make tab-switching and remounts free, short enough that a user who navigates away and back sees current data. Override per query for slow-moving reference data |
| `gcTime` | `5 * 60_000` | Unused entries are dropped after five minutes, bounding memory in a long-lived shell session where many apps mount and unmount |
| `refetchOnWindowFocus` | `false` | The platform default is dashboards, where refetch-on-focus produces a spinner storm every time someone alt-tabs. Enable it per query where freshness genuinely matters |
| `retry` | never on 4xx, twice otherwise | A 400/401/403/404 will not fix itself; retrying delays the error reaching the user by seconds and triples the load on an already-failing auth path. 5xx and network errors are usually transient |
| `retryDelay` | `min(1000 · 2ⁿ, 8000)` | 1 s, 2 s, capped at 8 s, backs off without leaving the user staring at a spinner |
| `mutations.retry` | `false` | Retrying a non-idempotent `POST` can create duplicate records. Retry explicitly, per mutation, only where the endpoint is idempotent |

The policy is unit-tested by reading the defaults back off the client, which is worth
copying if you change them:

```typescript
const defaults = queryClient.getDefaultOptions().queries!;

it('never retries a 4xx', () => {
    const retry = defaults.retry as (count: number, error: unknown) => boolean;
    expect(retry(0, new ApiError(404, 'Not Found', null))).toBe(false);
});

it('caps the exponential backoff at 8s', () => {
    const retryDelay = defaults.retryDelay as (attempt: number) => number;
    expect(retryDelay(0)).toBe(1000);
    expect(retryDelay(10)).toBe(8000);
});
```

**Construct the client exactly once, at module scope.** See §16.1 for what happens when it
is constructed inside a component, and §16 generally for the TanStack patterns this template
expects.

### 9.6 Mutations, invalidation and optimistic updates

```tsx
import { useQueryClient } from '@tanstack/react-query';
import { useApiMutation, useApiQuery } from '../api/useApiQuery';

export function OrdersPage() {
    const t = useTranslations(I18N_DOMAIN);
    const qc = useQueryClient();
    const { data: orders = [], isLoading, error } = useApiQuery<Order[]>(['orders'], '/orders');

    const createOrder = useApiMutation<Order, { sku: string }>('/orders', 'POST', {
        onSuccess: () => {
            // Refetch anything under the ['orders'] prefix.
            qc.invalidateQueries({ queryKey: ['orders'] });
        },
    });

    if (isLoading) return <LoadingSpinner label={t('loading.label')} />;
    if (error) return <p role="alert">{t('error.title')}</p>;
    …
}
```

Invalidation is **prefix-based**: `invalidateQueries({ queryKey: ['orders'] })` matches
`['orders']`, `['orders', { page: 2 }]` and `['orders', 'by-customer', id]`. Design keys
hierarchically (resource name first, then discriminators) so one invalidation call after a
write does the right thing everywhere.

Optimistic updates, for the cases where the round trip is visible:

```tsx
const updateStatus = useApiMutation<Order, { id: string; status: string }>('/orders', 'PATCH', {
    onMutate: async (vars) => {
        await qc.cancelQueries({ queryKey: ['orders'] });
        const previous = qc.getQueryData<Order[]>(['orders']);
        qc.setQueryData<Order[]>(['orders'], (old = []) =>
            old.map((o) => (o.id === vars.id ? { ...o, status: vars.status } : o)),
        );
        return { previous };
    },
    onError: (_err, _vars, ctx) => {
        qc.setQueryData(['orders'], ctx?.previous);   // roll back
    },
    onSettled: () => {
        qc.invalidateQueries({ queryKey: ['orders'] });   // reconcile with the server
    },
});
```

The three-callback shape is not optional: `cancelQueries` prevents an in-flight refetch from
landing on top of the optimistic value, `onError` rolls back, and `onSettled` reconciles on
both paths. Omit any one and you get a UI that occasionally shows a value the server
rejected. React 19's `useOptimistic` is an alternative for purely local, transient
optimism, see §15.2 for when each is appropriate.

### 9.7 Errors, loading and permissions in the UI

Every data-driven screen renders four states, and §13.5 will ask for a test per state:

```tsx
if (isLoading) return <LoadingSpinner label={t('loading.label')} />;
if (error)     return <ErrorPanel error={error} onRetry={refetch} />;
if (!data?.length) return <EmptyState />;
return <OrdersTable rows={data} />;
```

`ApiError` makes error handling specific rather than generic:

```tsx
function ErrorPanel({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
    const t = useTranslations(I18N_DOMAIN);
    const messageKey =
        error.status === 403 ? 'error.forbidden'
      : error.status === 404 ? 'error.notFound'
      : 'error.default';

    return (
        <div role="alert" className="flex flex-col items-start gap-3 p-8">
            <p>{t(messageKey)}</p>
            {error.status >= 500 && (
                <button type="button" onClick={onRetry}>{t('error.retry')}</button>
            )}
        </div>
    );
}
```

Note the retry button only appears for 5xx, offering "Try again" on a 403 is a lie. And
every one of those keys goes into **both** locale catalogs (**SPA-E**).

#### Permission gating (`enableReBAC`): SPA-I

When the app was scaffolded with `enableReBAC: true`, `src/permissions/` is present and
`usePermissions()` is available. Gate UI with it, and understand exactly what the gate is
worth:

```tsx
const { can } = usePermissions();

{can('order', orderId, 'delete') && (
    <button type="button" onClick={() => deleteOrder.mutate({ id: orderId })}>
        {t('action.delete')}
    </button>
)}
```

**A client-side permission check is UX, not security.** It hides a control the user cannot
successfully use; it does not prevent anything. The `DELETE /orders/:id` endpoint must
perform the same check server-side and return 403 regardless of what the browser believes.

**Never call OpenFGA from the browser.** `fgaClient.ts` talks to the shared Permissions API
proxy at `VITE_PERMISSIONS_API_URL`; that service holds the OpenFGA store credentials.
Calling OpenFGA directly would mean shipping a store ID and an API token inside a static
bundle that anyone can read, and a static SPA has no way to keep a secret at all (§10.6).

### 9.8 Organising data code as the app grows

The skeleton puts everything in `src/api/`. Once you have more than a handful of endpoints:

| File | Contents |
|---|---|
| `src/api/httpClient.ts` | Never changes. Transport only |
| `src/api/queryClient.ts` | Never changes, unless the retry/staleness policy genuinely shifts |
| `src/api/useApiQuery.ts` | Never changes |
| `src/api/orders.ts` | `useOrders()`, `useOrder(id)`, `useCreateOrder()`: one module per resource, each a thin wrapper over `useApiQuery` / `useApiMutation` |
| `src/api/orderKeys.ts` (optional) | A key factory: `orderKeys.all`, `orderKeys.list(filters)`, `orderKeys.detail(id)` |
| `src/types/order.ts` | The response/request interfaces |

```typescript
// src/api/orders.ts
import { useApiMutation, useApiQuery } from './useApiQuery';
import type { Order, NewOrder } from '../types/order';

export const orderKeys = {
    all: ['orders'] as const,
    list: (filters: Record<string, unknown>) => ['orders', filters] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
};

export const useOrders = (filters: { status?: string } = {}) =>
    useApiQuery<Order[]>(orderKeys.list(filters), '/orders', { searchParams: filters });

export const useCreateOrder = () => useApiMutation<Order, NewOrder>('/orders');
```

Components then import `useOrders()` and never see a path string. That keeps endpoint
changes to one file, keeps query keys consistent (so invalidation actually matches), and
makes the hooks trivially mockable in page tests.

**Type the responses; do not trust them.** The `<T>` on `useApiQuery` is an assertion about
what the server sends, not a validation of it. For payloads that cross a team boundary and
change without warning, validate at the edge, inside the resource module's `queryFn`, not
scattered through components, and let a parse failure surface as an ordinary query error.

---

## 10. Backend Integration: There Is No BFF

The `platform-micro-app` template ships an Express 5 + Socket.IO **Backend For Frontend**
co-located in the same container as the UI. This template ships nothing of the kind, and
that absence is a design decision with consequences in six places: the request path, the
auth flow, the CORS contract, the container image, the Helm chart and the CI build. This
chapter covers all of them.

The rule that ties them together is **SPA-F**: *there is no runtime configuration.* The
production artefact is a `nginx:1.28.3-alpine` image containing static files and no
application process. Nothing can read an environment variable at request time, because
nothing is running. A `helm upgrade --set env.VITE_API_BASE_URL=…` will succeed, restart the
pods, and change absolutely nothing in the browser. Read §10.6 before you touch any
configuration.

### 10.1 Why no BFF: and when to switch templates

A BFF earns its keep when the browser cannot, or must not, do the work itself. If none of
those conditions hold, it is a second deployable, a second image layer, a second on-call
surface and a second place for the Auth0 audience to be wrong.

**This template is the right choice when:**

- The data the UI needs already exists on a platform REST service (`nestjs-api`,
  `dotnet-api`) that the browser is allowed to call.
- Freshness requirements are satisfied by request/response plus polling.
- No secret is needed beyond the user's own access token.
- The number of round trips per screen is small, or the backend already offers a suitable
  aggregate endpoint.

**Stop and use `platform-micro-app` instead when any of these is true:**

| Requirement | Why this template cannot do it |
|---|---|
| **Real-time push**: sub-second server-initiated updates, live metrics, presence, streaming logs | There is no server here to hold a connection. A browser-side `WebSocket` or `EventSource` straight to a backend is possible in principle but has no fan-out, no auth refresh on a long-lived socket, and no reconnect policy owned by anyone. `platform-micro-app` has Socket.IO for exactly this |
| **Socket fan-out**: one upstream event delivered to many connected clients | Requires a stateful process holding the client set. Static nginx has none |
| **Server-side secrets**: a third-party API key, a service-to-service credential, an HMAC signing key | Anything in the bundle is public. `curl https://app.example.com/assets/index.<hash>.js \| grep -i secret` is a thing people do. There is no way to hold a secret here, full stop |
| **Response aggregation across many services**: one screen needs five services joined, reshaped and filtered | Doing it in the browser means five round trips, five failure modes and a waterfall on a mobile connection. Ask the owning team for an aggregate endpoint first; if that is refused, you need a BFF |
| **Protocol translation**: the upstream speaks SOAP, gRPC, or a binary format | The browser cannot |
| **A backend that cannot enable CORS**: a legacy service you do not own and cannot change | See §10.5. Without CORS the browser simply refuses. A BFF is a same-origin proxy; nginx here is not proxying anything |

Raise this in the clarification step (§0.1.1), not after implementation. Migrating a
finished SPA to `platform-micro-app` means a new repo, a new image, a new Helm chart and a
new registry entry, it is a re-scaffold, not a refactor.

**What is *not* a reason to want a BFF:** "the API shape is awkward" (fix it in
`src/api/<resource>.ts`), "I need to hide the API URL" (you cannot, it is in the bundle and
in the browser's network tab), "I want to cache responses" (TanStack Query already does,
§9.5), or "I need to poll" (`refetchInterval`, §9.1).

### 10.2 The request path

```
browser (https://app.example.com  or  the shell's origin)
   │
   │  fetch(`${VITE_API_BASE_URL}/orders`, { headers: { Authorization: 'Bearer …' } })
   ▼
platform gateway  (Gateway API / HTTPRoute)
   │
   ├──▶ nestjs-api      ── validates the Auth0 JWT against 
   └──▶ dotnet-api      ── same

(no hop owned by this repository)
```

`` (the `apiBaseUrl` scaffolder parameter) is the gateway-fronted
base URL, compiled into the bundle as `VITE_API_BASE_URL`. `src/api/httpClient.ts` strips a
trailing slash from it and concatenates the path, so both `https://api.example.com` and
`https://api.example.com/` behave identically.

Three things this repository owns in that picture, and must therefore get right:

1. **The base URL is correct for the environment the image was built for.** Staging and
   production need different images if their API base URLs differ (§10.6).
2. **The Auth0 audience matches what the API validates** (§10.4).
3. **The backend allows this app's origins** (§10.5).

Nothing else. In particular, `docker/nginx.conf` contains no `proxy_pass` and must not grow
one: nginx here serves files and answers `/health`. Adding a reverse proxy would make the
API base URL a runtime concern again, which sounds attractive until you remember it also
makes this pod a single point of failure in front of every backend call, with no
observability, no retries and no owner.

### 10.3 Environments and base URLs

| Context | `VITE_API_BASE_URL` | Set in |
|---|---|---|
| `pnpm dev` | `` | `.env.development` |
| `pnpm dev` against a locally running API | `http://localhost:4000` | `.env.local` (git-ignored), **restart the dev server**, the value is inlined by `source.define` even in dev |
| `pnpm build` locally | `` | `.env.production` |
| Docker build | the `--build-arg` value, defaulting to `` | `Dockerfile` `ARG`/`ENV` |
| CI (staging and production) | `env.SPA_API_BASE_URL` | `.github/workflows/build-deploy.yml` `build-args` |
| Vitest | `http://api.test` | `vitest.config.ts` `define`: so `httpClient.ts` has a value at module evaluation and tests assert against a fixed origin |

The default `build-deploy.yml` builds **one** image per commit and deploys it to both
staging and production, which is only correct while both environments share an API base URL
and Auth0 tenant. If they diverge, you must build two images with different build args,
you cannot promote a single artefact between environments the way you can with a
runtime-configured service. That trade-off is the price of having no server, and it is
called out in the workflow header for the same reason it is called out here.

### 10.4 Auth0: audience and the Bearer token flow

```
Auth0ShellProvider  (standalone; the shell's provider when embedded)
   │   domain   = VITE_AUTH0_DOMAIN
   │   clientId = VITE_AUTH0_CLIENT_ID
   │   audience = VITE_AUTH0_AUDIENCE      ← the API's identifier, not the SPA's
   ▼
useAccessToken()  →  () => Promise<string>
   ▼
setAccessTokenResolver(resolver)          ← AuthenticatedApp.tsx, during render
   ▼
httpClient: Authorization: Bearer <token> ← attached per request, never cached
   ▼
nestjs-api / dotnet-api validates: signature, issuer, expiry, and `aud`
```

**The audience is the single most commonly misconfigured value in this template.**
`VITE_AUTH0_AUDIENCE` must be the **API identifier** registered under *Applications → APIs*
in the Auth0 dashboard, the thing the backend validates the `aud` claim against. It is not
the SPA's client ID and not the tenant domain.

Get it wrong and the failure is deceptive: login succeeds, the user sees their name in the
TopBar, and every API call returns 401. Auth0 issues an **opaque** token instead of a JWT
when no valid audience is requested, and the backend cannot validate an opaque token.
Diagnose it by pasting the token from the request's `Authorization` header into jwt.io, if
it does not decode into three base64 segments, the audience is wrong or missing.

| Value | What it is | Public? |
|---|---|---|
| `VITE_AUTH0_DOMAIN` | tenant domain, e.g. `dev-abc123.us.auth0.com` | yes |
| `VITE_AUTH0_CLIENT_ID` | the SPA application's client ID | yes, SPAs are public clients, there is no client secret |
| `VITE_AUTH0_AUDIENCE` | the backend API's identifier | yes |

All three are safe to compile into the bundle, which is fortunate, because there is no other
option (§10.6). The security boundary is the redirect-URI allowlist and the token's
signature, not the secrecy of these values.

**Auth0 dashboard configuration this app depends on.** Both origins must be registered, or
login breaks in one mode and works in the other:

| Auth0 setting | Must include |
|---|---|
| Allowed Callback URLs | `https://app.example.com`, `http://localhost:3100`, and the shell's origin |
| Allowed Logout URLs | the same three |
| Allowed Web Origins | the same three |

**Embedded mode does not run any of this.** `Auth0ShellProvider` lives in `bootstrap.tsx`,
which the shell never executes. The shell owns the session; `@auth0/auth0-react` is an MF
singleton, so there is exactly one token cache in the page and the shell's resolver is the
one `httpClient` uses. This is why `SPA-A` forbids mounting `Auth0ShellProvider` in the
exposed entry (§5.2), a second Auth0 client would run its own redirect handling and destroy
the shell's session mid-render.

**Token expiry is handled by the resolver, not by this app.** `useAccessToken()` returns a
function that silently refreshes; `httpClient` calls it on **every** request rather than
caching the string (§9.3). Never store a token in a variable, in `localStorage` or in a
context.

### 10.5 CORS: three origins, and the backend must allow all of them

Because there is no BFF, **every** API request is cross-origin. The backend team owns the
CORS configuration, and this app's contract with them is:

| Origin | When it applies | Example |
|---|---|---|
| the dev server | `pnpm dev` | `http://localhost:3100` |
| the standalone hostname | production / staging, user on this app's own hostname | `https://app.example.com` |
| the shell hostname | production / staging, user inside the Global Shell (the browser sends the **shell's** origin, not this app's) | the Global Shell's deployed hostname, and `http://localhost:9000` in dev |

The third row is the one that gets missed. When the shell loads this remote, the JavaScript
runs in a document served from the *shell's* origin. The `Origin` header on every
`fetch` from this app is therefore the shell's, not `https://app.example.com`. An
API that allows only the standalone hostname works perfectly in standalone testing and fails
for every embedded user.

What the backend must send:

```
Access-Control-Allow-Origin: <the requesting origin, echoed>
Access-Control-Allow-Headers: Authorization, Content-Type
Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
```

and it must answer the `OPTIONS` preflight with a 2xx. A preflight is triggered on
essentially every call this app makes, because the `Authorization` header is not a
CORS-safelisted header.

`Access-Control-Allow-Credentials` is **not** required, this app authenticates with a
Bearer header, not cookies. If the backend does set it, `Access-Control-Allow-Origin: *`
becomes illegal and the origin must be echoed explicitly.

**Symptom-to-cause table**, because CORS failures are reported by the browser in a way that
points at the wrong layer:

| Console message | Actual cause |
|---|---|
| `No 'Access-Control-Allow-Origin' header is present` | The backend does not allow this origin. Check which of the three it saw |
| `Request header field authorization is not allowed` | The backend's `Access-Control-Allow-Headers` omits `Authorization` |
| `Response to preflight request doesn't pass access control check` | The `OPTIONS` handler returns 4xx/5xx, often because the auth middleware runs before the CORS middleware |
| `Failed to fetch` with no CORS text, only in the shell | Frequently *not* CORS, check that `VITE_API_BASE_URL` is not a relative path. A relative path resolves against the **shell's** origin when embedded |
| Works standalone, 403 embedded | Origin allowlist is missing the shell hostname |

**The other CORS contract (the one this repo does own**) is in `docker/nginx.conf`, and it
points the other way: the shell must be allowed to *load this app's bundle*. That is why
`remoteEntry.js`, `/traceboard/remoteEntry.js` and both `assets/` locations
send `Access-Control-Allow-Origin: *`. Do not confuse the two. Deleting those headers breaks
Module Federation; adding a `proxy_pass` does not fix backend CORS.

### 10.6 SPA-F: the six-place build-time configuration contract

**A static SPA image has no runtime configuration.** Say it out loud once, then internalise
the mechanics: `pnpm build` runs *inside the Docker build*, Rsbuild's `source.define`
textually substitutes each `import.meta.env.VITE_*` reference with a string literal, and the
result is minified into a hashed chunk. After that point the value is a constant in a file.
Kubernetes cannot change it. Helm cannot change it. Only a rebuild can.

`deploy/helm/app/values.yaml` says the same thing, in the file where someone is most likely
to try:

```yaml
# ─────────────────────────────────────────────────────────────────────────────
# NOTE: this is a STATIC SPA. Setting a VITE_* variable here has NO effect:
# there is no server process to read it. Every browser-visible value is baked
# into the bundle by `pnpm build` inside the Docker build. To change an API
# URL or Auth0 tenant you must rebuild the image with the matching
# --build-arg (see Dockerfile and .github/workflows/build-deploy.yml).
#
# The env block below is kept for genuinely runtime-only nginx concerns.
# ─────────────────────────────────────────────────────────────────────────────
env: {}
```

The `env` block still exists and is still rendered into the Deployment, because nginx itself
may one day need a genuine runtime variable. It is not a place to put `VITE_*` values.

#### Adding a new `VITE_*` value: all six places

Miss one and the failure mode differs by which one you missed. Do all six in the same
commit.

**1. `.env.development`**: the value used by `pnpm dev`.

```bash
# Backend REST API consumed by src/api/httpClient.ts
VITE_API_BASE_URL=
VITE_REPORTS_API_URL=/reports     # ← new
```

**2. `.env.production`**: the value used by `pnpm build`, including inside Docker.

```bash
VITE_API_BASE_URL=
VITE_REPORTS_API_URL=/reports     # ← new
```

**3. `rsbuild.config.ts` → `source.define`**: nothing is inlined unless it is listed here.

```typescript
define: {
    'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
        env['VITE_API_BASE_URL'] ?? ''
    ),
    // ← new
    'import.meta.env.VITE_REPORTS_API_URL': JSON.stringify(
        env['VITE_REPORTS_API_URL'] ?? '/reports'
    ),
},
```

The `?? '<default>'` fallback matters: it is what makes a build succeed on a machine with no
`.env` file, and it is the value a developer gets if they forget step 1.

**4. `src/vite-env.d.ts`**: the type declaration. Add the field to `ImportMetaEnv`:

```typescript
interface ImportMetaEnv {
    readonly VITE_API_BASE_URL: string;
    readonly VITE_REPORTS_API_URL: string;        // ← new
    readonly VITE_AUTH0_DOMAIN: string;
    readonly VITE_AUTH0_CLIENT_ID: string;
    readonly VITE_AUTH0_AUDIENCE: string;
}
```

> When `enableReBAC` is true, `skeleton-rebac/src/vite-env.d.ts` **replaces** this file and
> adds `VITE_PERMISSIONS_API_URL`. Edit the file that is actually in your repo.

**5. `Dockerfile`: an `ARG`/`ENV` pair**, placed *before* `RUN pnpm build`.

```dockerfile
ARG VITE_REPORTS_API_URL=/reports
ENV VITE_REPORTS_API_URL=${VITE_REPORTS_API_URL}
```

Both lines are required. `ARG` alone makes the value available to the Docker build but not
to the `pnpm build` process; `ENV` is what puts it in the environment Rsbuild's `loadEnv`
reads.

**6. `.github/workflows/build-deploy.yml`: a `build-args` line**, and usually an `env:` entry
to feed it.

```yaml
env:
  SPA_REPORTS_API_URL: /reports

# …

      - name: Build and push to GAR
        uses: docker/build-push-action@v6
        with:
          # Build-time configuration: a static SPA has no runtime config.
          build-args: |
            VITE_API_BASE_URL=${{ env.SPA_API_BASE_URL }}
            VITE_REPORTS_API_URL=${{ env.SPA_REPORTS_API_URL }}
```

> **SPA-J.** In a Backstage skeleton file, `${{ … }}` is a scaffolder substitution. GitHub
> Actions expressions must therefore be wrapped in `` / `` fences, as
> the shipped `ci.yml` and `build-deploy.yml` already do at block level. The scaffolder
> parameter `` above is *not* wrapped, because that one really is a
> substitution.

#### Failure mode by omitted step

| Omitted | Symptom |
|---|---|
| 1 (`.env.development`) | Works in CI, wrong value under `pnpm dev` |
| 2 (`.env.production`) | Local `pnpm build` gets the `source.define` default; may or may not be right |
| 3 (`source.define`) | `import.meta.env.VITE_X` is `undefined` at runtime in **every** environment. The most common cause of `fetch('undefined/orders')` |
| 4 (`vite-env.d.ts`) | `pnpm typecheck` fails, the only one of the six that CI catches for you |
| 5 (`Dockerfile`) | Local build fine, container build silently uses the `source.define` default |
| 6 (`build-deploy.yml`) | Container build uses the `Dockerfile` `ARG` default; per-environment values are impossible |

Only step 4 is enforced by a tool. The other five are a checklist, which is why it appears
again in §19.

#### Rotating a value in production

There is no "update the config and restart". The sequence is:

1. Change the value at its source (usually `build-deploy.yml`'s `env:` block, or the
   scaffolder default in `.env.production`).
2. Merge to `main`.
3. CI rebuilds the image with new `--build-arg`s and pushes a new tag.
4. Helm deploys the new tag.

Budget for a full build-and-deploy cycle, and never promise a config change can be made
"in a couple of minutes with a `--set`".

### 10.7 Things you cannot do here, and what to do instead

| Tempting | Why it fails | Instead |
|---|---|---|
| Put an API key in `.env.production` | It ends up in a public JS file. `curl` + `grep` finds it in seconds | The backend holds the key. If the browser needs the capability, the backend exposes an endpoint |
| Add `proxy_pass` to `docker/nginx.conf` to dodge CORS | Turns this pod into an unmonitored, unowned reverse proxy in front of every backend call | Get the backend to send CORS headers (§10.5) |
| Read config from `window.__CONFIG__` injected by an entrypoint script | There is no entrypoint script; the runtime image is stock nginx with a static `CMD` | Build-time `VITE_*` (§10.6) |
| Fetch `/config.json` at boot | Adds a blocking round trip, and the file would still have to be baked into the image | Build-time `VITE_*` |
| Open a `WebSocket` from the browser to a backend | No fan-out, no owned reconnect policy, and the token cannot be refreshed on a live socket | Poll with `refetchInterval` (§9.1), or use `platform-micro-app` (§10.1) |
| Call OpenFGA directly to check a permission | Requires a store ID and credentials in the bundle | The Permissions API proxy via `fgaClient.ts` (**SPA-I**, §9.7) |
| Aggregate five services in a `Promise.all` inside a component | Five failure modes, a waterfall, and no caching coherence | Ask for an aggregate endpoint; if refused, you need a BFF (§10.1) |
| Set `env.VITE_API_BASE_URL` in `values.yaml` for a hotfix | Deploys cleanly, changes nothing, and costs an afternoon of debugging | Rebuild (§10.6) |

---

## 11. Styling: Tailwind + CSS Variables

### 11.1 `tailwind.config.js`

```javascript
/** @type {import('tailwindcss').Config} */
export default {
    darkMode: ['class'],
    content: [
        './src/**/*.{ts,tsx}',
        // Component packages ship no pre-built CSS, scan their dist so Tailwind
        // generates all utility classes they use at runtime.
        './node_modules/@nmamidi1525/**/*.{js,jsx}',
        './node_modules/@gradera/platform-sdk/**/*.{js,jsx}',
    ],
    theme: {
        extend: {},
    },
    plugins: [],
};
```

Two entries in `content` that are easy to delete by accident and expensive to debug:

- **`./node_modules/@nmamidi1525/**/*.{js,jsx}`**, this org's published component
  packages (§17, §18.3). They ship compiled JS with Tailwind class *strings* in it and no CSS
  of their own, on the assumption that the consuming app generates the utilities. Drop this
  line and every such component renders unstyled, with no error anywhere.
- **`./node_modules/@gradera/platform-sdk/**/*.{js,jsx}`**, the same, for `ShellLayout`,
  `ThemeProvider` and the rest of the SDK. Drop it and the standalone TopBar and Sidebar lose
  their layout.

`darkMode: ['class']` matches how the SDK's `ThemeProvider` works: it toggles a class /
`data-theme` attribute on `<html>` rather than relying on the `prefers-color-scheme` media
query, so an explicit user choice can override the OS. Switching this to `'media'` would
make `dark:` utilities ignore the theme toggle entirely.

`theme.extend` is deliberately empty in the skeleton. Add Figma-derived tokens here only
when a value is genuinely app-specific; anything that exists as a platform token should be
referenced as a CSS custom property instead (§11.3, §20.3).

### 11.2 `postcss.config.js`

```javascript
export default {
    plugins: {
        tailwindcss: {},
        autoprefixer: {},
    },
};
```

Rsbuild picks this file up automatically, there is no PostCSS configuration in
`rsbuild.config.ts`. Note `vitest.config.ts` sets `css: false`, so this pipeline never runs
during tests; jsdom has no CSS engine and computed styles are not assertable (§13.1).

### 11.3 `src/index.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

That is the entire file, and the presence of `@tailwind base` is a deliberate difference from
`platform-micro-app`, where the exposed root is the *only* entry and the shell always
supplies the base layer.

Here there are two entries with different needs:

- **Standalone** owns the whole document. Nothing else provides Tailwind's preflight, the
  box-sizing reset, margin zeroing, default border colour, so `@tailwind base` must be
  present or every page renders with browser default margins.
- **Embedded** imports the SDK's stylesheet **first** and `./index.css` **second**:

  ```tsx
  // src/Console.tsx
  import '@gradera/platform-sdk/shell/styles.css';
  import './index.css';
  ```

  Preflight resets *element* styles; the SDK stylesheet's contribution is a set of **CSS
  custom properties** on `:root` and the theme selectors, which preflight does not touch.
  The two coexist, and the ordering is what keeps it that way. Reversing the two imports, or
  importing `./index.css` from `main.tsx`, changes the cascade, don't.

`AppLayout.tsx` imports `@gradera/platform-sdk/shell/styles.css` as well, which is how
standalone mode gets the same tokens. Both imports resolve to the same module, so this is
idempotent, not duplication.

**Where app-specific tokens go.** If a Figma design introduces values that are not platform
tokens, add them to this file under the directives, scoped to `:root`, and reference them
from Tailwind arbitrary values (`bg-[var(--color-brand)]`) or from `theme.extend`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

/* ── App-specific design tokens (from Figma) ──────────────────────────────── */
:root {
    --color-brand: #0891b2;
    --color-brand-hover-bg: rgba(8, 145, 178, 0.1);
    --color-danger: #dc2626;

    --spacing-xs: 4px;
    --spacing-sm: 8px;
    --spacing-md: 12px;
    --spacing-lg: 16px;

    --rounded-lg: 8px;
    --rounded-full: 9999px;
}
```

Before adding any of these, check whether the SDK already publishes an equivalent token,
duplicating a platform colour with a hardcoded hex is how a design system drifts, and it
will not follow the theme when the user switches to dark mode. A token defined only under
`:root` and not under the dark selector is a light-mode-only value; that is almost always a
bug (§20.3).

### 11.4 `index.html`

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="TraceBoard: a traceable record of how each AI-built app was specified, built, reviewed and deployed" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <title>TraceBoard</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
```

This file is used by **standalone mode only**: Rsbuild emits it as `dist/index.html`, nginx
serves it at `/` and falls back to it for every deep link. The shell never loads it; embedded
mode enters through `remoteEntry.js` and mounts into the shell's own document. Consequently:

- The `<title>` and `<meta name="description">` describe the standalone site. They have no
  effect inside the shell, which sets its own.
- `<div id="root">` is what `bootstrap.tsx` mounts into. Renaming it breaks standalone with a
  null-dereference in `createRoot`.
- **Anything you add here is invisible when embedded.** A font `<link>`, an analytics
  snippet or a CSP `<meta>` added here applies to the standalone site and nothing else. If
  something must apply in both modes, it belongs in JS or CSS that both entries import.

If a design needs a web font, add the preconnect and stylesheet links here **and** verify
the font actually loads in embedded mode, usually by importing an `@font-face` declaration
from `src/index.css` instead, so it travels with the bundle (§20.4):

```html
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap"
      rel="stylesheet"
    />
```

### 11.5 Why `injectStyles: true`

Rsbuild's default is to extract CSS into separate `.css` chunk files. That is wrong for a
Module Federation remote: when the shell loads this app cross-origin, those CSS chunks are
fetched from this app's origin by a document on the shell's origin, and the browser blocks
them unless the server sends CORS headers for the CSS MIME type, which is easy to get
subtly wrong and produces an unstyled panel with a console message most people scroll past.

```typescript
// rsbuild.config.ts
output: {
    assetPrefix: isProd ? '/traceboard/' : 'auto',
    injectStyles: true,      // ← CSS is bundled into the JS and injected as <style>
    …
}
```

With `injectStyles: true` the CSS travels inside the JS chunk that already loads
successfully, and is injected as a `<style>` element at runtime. One fewer request, one
fewer CORS surface, and identical behaviour in both modes.

The cost is that styles are not cacheable independently of the JS. For an app of this size
that is a rounding error; do not "optimise" it back to extraction without also solving the
cross-origin CSS problem, which the shipped `docker/nginx.conf` deliberately does not
attempt.

### 11.6 Responsive component overrides with CSS container queries

When overriding a component library's styles, use CSS container queries rather than viewport
media queries. A remote can be rendered in the shell's full content area, in a narrower
column, or full-width standalone, the viewport tells you nothing useful about how much room
the component actually has.

```css
.my-card {
    container-type: inline-size;
    container-name: mycard;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
}

.my-card [data-slot='card-footer'] {
    gap: clamp(6px, 2cqi, 12px) !important;
    padding: 10px clamp(8px, 4cqi, 16px) 18px !important;
}

@container mycard (max-width: 340px) {
    .my-card [data-slot='card-footer'] {
        flex-direction: column !important;
    }
}
```

`min-width: 0` on the container is not optional, a flex item defaults to `min-width: auto`,
which refuses to shrink below its content and makes the container query never fire.

`!important` is acceptable **only** for overriding a third-party component's own styles
through its `data-slot` hooks, as above. It is never acceptable in this app's own components.

### 11.7 Theming rules

| Rule | Reason |
|---|---|
| Never mount a second `ThemeProvider` (**SPA-A**) | Two providers write `data-theme` on `<html>`; the last effect wins and the toggle appears broken |
| Read the current theme with `useShellApi().theme`, not `matchMedia` | The stub already resolves storage → OS preference in the right order (§6.3) |
| Use `dark:` utilities and CSS custom properties, not JS branches on the theme | A JS branch does not re-run on a theme change unless you subscribe to it; CSS does, for free |
| Every custom token gets a dark value | A `:root`-only token is a light-mode-only token, and looks broken in dark mode |
| Do not set `data-theme` yourself anywhere | It is the `ThemeProvider`'s output, not an input |
| Keep `storageKey="traceboard-theme"` | Shared with the Global Shell so the preference survives a mode switch (§4.4) |

---

## 12. TypeScript Configuration

There is exactly one `tsconfig.json` in this repository. `platform-micro-app` has two,
one for the frontend and one for the BFF running under Node, but there is no second runtime
here, so there is no second config, no `NodeNext` module resolution anywhere, and no
project-references graph to keep in step.

### 12.1 `tsconfig.json`

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "lib": ["ES2022", "DOM", "DOM.Iterable"],
        "module": "ESNext",
        "moduleResolution": "bundler",
        "jsx": "react-jsx",
        "strict": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "noFallthroughCasesInSwitch": true,
        "verbatimModuleSyntax": true,
        "resolveJsonModule": true,
        "isolatedModules": true,
        "esModuleInterop": false,
        "allowSyntheticDefaultImports": true,
        "skipLibCheck": true,
        "outDir": "dist",
        "baseUrl": "."
    },
    "include": ["src", "vitest.config.ts"]
}
```

| Option | Why it is set this way |
|---|---|
| `moduleResolution: "bundler"` | Correct for Rsbuild/Rspack. It is also what makes the SDK's sub-path exports (`@gradera/platform-sdk/i18n`, `/shell`, `/auth`) resolve through the package's `exports` map. `node` or `node16` will fail on those imports |
| `verbatimModuleSyntax: true` | Type-only imports must say so: `import type { ShellApi } from '@gradera/platform-sdk/shell'`. Without it, a type import can survive into the emitted module graph and drag a runtime dependency along with it |
| `isolatedModules: true` | Each file must be transpilable on its own, which is exactly how Rspack and esbuild-style transforms work. Catches re-exported types that need `export type` |
| `resolveJsonModule: true` | Required for the locale catalog imports in `App.tsx` and the exposed entry (§8.4) |
| `strict: true` | All strict flags. `strictNullChecks` in particular is what makes `shellApi.profile?.name` a compile-time obligation rather than a runtime surprise |
| `noUnusedLocals` / `noUnusedParameters` | Dead imports and forgotten parameters fail `pnpm typecheck`. Prefix a genuinely unused parameter with `_` |
| `noFallthroughCasesInSwitch` | The `switch` in `useApiMutation` (§9.4) is exactly the shape this protects |
| `esModuleInterop: false` + `allowSyntheticDefaultImports: true` | Type-check default imports from CJS packages without emitting interop helpers, Rspack handles the runtime side |
| `jsx: "react-jsx"` | The automatic runtime. No `import React from 'react'` needed for JSX alone (several files still import it for `React.createContext`, `React.useMemo`, `React.ElementType`) |
| `include: ["src", "vitest.config.ts"]` | `rsbuild.config.ts`, `tailwind.config.js` and `postcss.config.js` are **not** type-checked. `dts: false` on the MF plugin exists for the same reason: keeping build configuration out of the app's type graph |

`pnpm typecheck` runs `tsc --noEmit` against this file and is a required CI gate. `outDir`
is never actually used (Rsbuild emits `dist/`, `tsc` never emits) but it must be set so
`tsc` does not complain about overwriting inputs.

### 12.2 Ambient declarations

Two `.d.ts` files carry types the packages themselves do not provide.

**`src/vite-env.d.ts`**: every build-time value, typed:

```typescript
interface ImportMetaEnv {
    /** Backend REST API base URL, consumed by src/api/httpClient.ts */
    readonly VITE_API_BASE_URL: string;

    // Auth0, standalone mode (ignored when embedded in the Global Shell)
    readonly VITE_AUTH0_DOMAIN: string;
    readonly VITE_AUTH0_CLIENT_ID: string;
    readonly VITE_AUTH0_AUDIENCE: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
```

This is step 4 of the six-place `VITE_*` contract (§10.6), and it is the **only** one of the
six that a tool enforces: reference an undeclared `import.meta.env.VITE_X` and
`pnpm typecheck` fails. When `enableReBAC` is true, `skeleton-rebac/src/vite-env.d.ts`
replaces this file and adds `VITE_PERMISSIONS_API_URL`.

**`src/types/platform-sdk-auth.d.ts`**: an ambient module for the SDK's `auth` sub-path:

```typescript
declare module '@gradera/platform-sdk/auth' {
    import type { ReactNode } from 'react';
    import type { ShellApi, ShellProfile } from '@gradera/platform-sdk/shell';

    export interface Auth0ShellProviderProps {
        domain: string;
        clientId: string;
        audience: string;
        redirectUri?: string;
        children: ReactNode;
    }

    export function Auth0ShellProvider(props: Auth0ShellProviderProps): JSX.Element | null;
    export function useAccessToken(): () => Promise<string>;
    export function useAuthProfile(): ShellProfile | undefined;
    export function createAuth0ShellApi(profile: ShellProfile | undefined): ShellApi;
}
```

> **The imports must be inside the `declare module` block.** A top-level `import` turns the
> file into a module, which converts `declare module` from an *ambient declaration* into a
> *module augmentation*, and TypeScript then silently ignores it, leaving every
> `@gradera/platform-sdk/auth` import as `any` (or an error under `noImplicitAny`). The
> comment at the top of the shipped file says exactly this; do not "tidy" the imports out.

Delete this file once the SDK ships its own types for the sub-path. Until then, keep the
signatures in sync with the installed version, an ambient declaration that lies is worse
than no declaration.

### 12.3 Domain types

Mirror the backend's REST payload shapes in `src/types/`, one module per domain, and import
them into the resource hooks in `src/api/` (§9.8):

```typescript
// src/types/order.ts
export type OrderStatus = 'open' | 'pending' | 'closed' | 'cancelled';

export interface OrderLine {
    sku: string;
    quantity: number;
    unitPrice: number;
}

export interface Order {
    id: string;
    status: OrderStatus;
    customerId: string;
    lines: OrderLine[];
    /** ISO-8601. The API returns strings; do not type this as Date. */
    createdAt: string;
    /** Absent for orders that have never shipped. */
    shippedAt?: string;
}

/** Request body for POST /orders, a subset, deliberately not Partial<Order>. */
export interface NewOrder {
    customerId: string;
    lines: OrderLine[];
}
```

Rules that pay off later:

- **Model dates as `string`.** JSON has no date type; the API sends ISO-8601 strings and
  `JSON.parse` does not revive them. Typing the field as `Date` is a lie that survives
  compilation and fails at the first `.getTime()`.
- **Use string-literal unions for enumerations**, not TypeScript `enum`. Unions are erased at
  compile time, work with `verbatimModuleSyntax`, and narrow correctly in a `switch`.
- **Distinguish "absent" from "null" honestly.** `shippedAt?: string` and
  `shippedAt: string | null` mean different things on the wire; match what the API actually
  sends.
- **Write request types separately** rather than deriving them with `Partial<Order>`. The
  server's accepted input is rarely the mirror of its output, and `Partial` silently allows
  fields the API rejects.
- **These types are assertions, not validation.** `useApiQuery<Order[]>` casts; it does not
  check. For payloads that cross a team boundary, validate inside the resource module's
  `queryFn` and let a parse failure surface as an ordinary query error (§9.8).

Do **not** create a `src/types/` module that merely re-exports SDK types. Import
`ShellApi`, `ShellProfile` and `ShellTheme` from `@gradera/platform-sdk/shell` directly at
each use site; an indirection layer just adds a file that goes stale on the next SDK bump.

---

## 13. Testing: Vitest + Testing Library

### 13.1 `vitest.config.ts`

```typescript
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            // Stub SDK shell CSS in tests, the published package may not expose this subpath
            // in `exports` (or Vite resolves it before mocks). Do not use a blanket `/\.css$/`
            // test alias: stripping `.css` turns this import into `.../shell/styles`, which
            // fails exports map resolution with "Missing ./shell/styles specifier".
            '@gradera/platform-sdk/shell/styles.css': path.join(__dirname, 'test/styleMock.ts'),
        },
    },
    // Replace VITE_* env vars with test-safe defaults so modules that read
    // import.meta.env at module-evaluation time (e.g. httpClient.ts, fgaClient.ts)
    // don't throw when no .env file is present during test runs.
    define: {
        'import.meta.env.VITE_API_BASE_URL': JSON.stringify('http://api.test'),
        'import.meta.env.VITE_PERMISSIONS_API_URL': JSON.stringify('http://permissions.test'),
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./vitest.setup.ts'],
        include: ['src/**/*.{test,spec}.{ts,tsx}'],
        // Disable CSS processing, jsdom has no CSS engine.
        css: false,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/**'],
            exclude: [
                'src/main.tsx',
                'src/bootstrap.tsx',
                'src/Console.tsx',
                'src/**/*.d.ts',
                'src/**/*.test.ts',
                'src/**/*.test.tsx',
                'src/**/*.spec.ts',
                'src/**/*.spec.tsx',
            ],
            thresholds: {
                lines: 80,
                functions: 80,
                branches: 75,
                statements: 80,
            },
        },
    },
});
```

Four decisions in this file are load-bearing and are commented in the source for a reason:

**The CSS alias is a single exact specifier, not a pattern.** `@gradera/platform-sdk/shell/styles.css`
is imported by `AppLayout.tsx` and by the MF-exposed entry. A blanket `{ find: /\.css$/, replacement: '' }`
alias (which is what `platform-micro-app` uses) strips the extension and turns the import
into `@gradera/platform-sdk/shell/styles`, a specifier the package's `exports` map does not
contain, producing `Missing "./shell/styles" specifier`. Mapping the one exact path to
`test/styleMock.ts` avoids the whole class of problem. Individual test files also
`vi.mock('@gradera/platform-sdk/shell/styles.css', () => ({}))` for the same reason; belt and
braces is correct here.

**`define` supplies test values for the `VITE_*` constants.** `src/api/httpClient.ts` reads
`import.meta.env.VITE_API_BASE_URL` at **module evaluation time**, not per call. Without
this block the base URL is `undefined` in tests, every asserted URL becomes
`undefined/orders`, and the failure looks like a bug in `buildUrl`. `http://api.test` is the
value every API test asserts against (§13.4).

**The three entry files are excluded from coverage.** `main.tsx` is one import statement;
`bootstrap.tsx` calls `createRoot().render()`; `Console.tsx` is pure
provider composition whose only logic (`NavRegistrar`) is exercised through the shell
contract rather than in isolation. Testing them means asserting that React renders, which
tests nothing about this app.

**Thresholds are the CI gate, not the target.** 80/80/75/80 is what fails the build. The
expectation on code you write or touch is **100%** (§13.1.1, §20.10). The gap exists so a
legitimately hard-to-reach branch in an unrelated file cannot block an unrelated PR, not so
that new code can ship at 80.

### 13.1.1 Coverage iteration protocol

After writing all tests for a task, run the coverage report and iterate:

```bash
pnpm test:coverage
```

The text reporter prints a table of uncovered lines. For each one:

1. Identify which component state or code branch is not exercised.
2. Add a test case that reaches that branch (see §13.5 for state enumeration).
3. Re-run `pnpm test:coverage` and verify the row for that file reads 100%.

**When a branch is genuinely untestable**: a defensive `never` case, an environment guard
that only fires in a real browser, suppress it inline, with a justification:

```typescript
// globalThis.window is always defined under jsdom and in the browser; this guard
// exists for a future SSR/prerender path and cannot be reached from a test.
/* v8 ignore next */
if (globalThis.window === undefined) return 'light';
```

Use `/* v8 ignore next */` sparingly, every suppression is a code-review item. Two things
that look untestable but are not: the `resolvedTheme()` branches in `shell-api.ts` (mock
`globalThis.matchMedia`, as `shell-api.test.tsx` does) and the `retry` / `retryDelay`
callbacks in `queryClient.ts` (read them back off the client and call them directly, as
`queryClient.test.ts` does).

### 13.2 `vitest.setup.ts`

```typescript
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

// jsdom does not implement matchMedia, provide a minimal stub so any code
// that calls window.matchMedia('(prefers-color-scheme: dark)') doesn't throw.
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }),
});
```

| Line | Why |
|---|---|
| `'@testing-library/jest-dom/vitest'` | The `/vitest` sub-path, not the bare package, it registers the matchers with Vitest's `expect` rather than Jest's |
| `cleanup()` + `clearAllMocks()` in `afterEach` | Unmounts every rendered tree and resets call counts. Without it, `screen.getByTestId` finds elements left over from the previous test |
| `localStorage.clear()` in `beforeEach` | `createShellApiStub` reads `traceboard-theme` from storage; a test that calls `setTheme('dark')` would otherwise leak into the next one |
| `console.warn` / `console.error` silenced | React logs expected act/boundary warnings; a silenced console keeps real failures visible. **If you are debugging, comment these two lines out temporarily**: a swallowed error is the usual reason a test fails with an unhelpful message |
| `matchMedia` stub | jsdom does not implement it, and `shell-api.ts` calls it. `matches: false` means "OS prefers light" by default; individual tests override it with `vi.mocked(globalThis.matchMedia).mockReturnValue(...)` |

### 13.3 Test file template

The house style: **mocks first, then the import of the component under test**, then the
describe block. `vi.mock` is hoisted, so the ordering is for the reader, not the runtime,
but every shipped test follows it and so should yours.

```tsx
// src/pages/OrdersPage.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

// 1. i18n, the mock returns the key, so assertions read against keys (§8.7)
vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => (key: string) => key,
    useLocale: () => ({ locale: 'en', setLocale: vi.fn() }),
}));

// 2. ShellApi, only when the component actually uses it
vi.mock('../shell-api', () => ({
    useShellApi: () => ({
        theme: 'light',
        setTheme: vi.fn(),
        navigate: vi.fn(),
        profile: { name: 'Ada Lovelace', email: 'ada@example.com' },
        registerNavGroups: vi.fn(),
        setNotificationCount: vi.fn(),
    }),
}));

// 3. Data hooks, mock the resource module, not fetch, for page-level tests
vi.mock('../api/orders', () => ({
    useOrders: vi.fn(() => ({ data: [{ id: 'a1', status: 'open' }], isLoading: false, error: null })),
}));

// 4. Component under test, imported AFTER the mocks
import { OrdersPage } from './OrdersPage';

function renderOrdersPage() {
    return render(
        <MemoryRouter>
            <OrdersPage />
        </MemoryRouter>,
    );
}

describe('OrdersPage', () => {
    it('renders the localized heading', () => {
        renderOrdersPage();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('orders.title');
    });

    it('lists one row per order', () => {
        renderOrdersPage();
        expect(screen.getAllByRole('row')).toHaveLength(2);   // header + one order
    });

    it('opens the detail view when a row is activated', async () => {
        const user = userEvent.setup();
        renderOrdersPage();

        await user.click(screen.getByRole('button', { name: 'orders.action.open' }));

        expect(screen.getByTestId('order-detail')).toBeInTheDocument();
    });
});
```

Rules this template enforces:

| Rule | Reason |
|---|---|
| `MemoryRouter`, never `BrowserRouter` | jsdom's history is shared across tests in a file and leaks state between them |
| Query by **role** first, then label, then `data-testid` | A role query asserts the accessibility tree at the same time (§13.5A). `getByTestId` is the last resort, for containers with no semantics |
| `userEvent.setup()`, not `fireEvent` | `userEvent` dispatches the full event sequence a real user produces (pointerdown, focus, keydown…), and `await`s the resulting state updates |
| Mock the **resource hook** for page tests; mock `fetch` for API-layer tests | A page test asserting on JSON parsing is testing the wrong layer (§13.4) |
| One assertion theme per `it` | A test named "renders correctly" that asserts nine things reports one failure and hides eight |
| Never assert on class names or computed styles | `css: false` means jsdom computes nothing, and a class name is an implementation detail |

For components using React 19's `use()` with a promise, wrap the render in `<Suspense>` and
`await screen.findBy…` rather than `waitFor` on a boolean (§15.1).

### 13.5 Figma states → test cases

Every UI component has multiple states defined in Figma. **Each state must have at least one
test.** Use this mapping as a checklist when writing tests, and note how closely it lines up
with the four states every data-driven screen renders in §9.7.

#### State Enumeration Checklist

Before writing tests for any component, extract all states from the Figma design and map them to test cases:

| Figma State | What to assert in the test |
|---|---|
| Default / loaded | Content is rendered; key data values appear in the DOM |
| Loading / skeleton | Loading indicator is present; data content is absent |
| Empty | Empty-state message or illustration is rendered |
| Error | Error message is visible; retry button (if present) is accessible |
| Hover | Interactive element responds to user events (use `userEvent.hover`) |
| Disabled | Interactive controls have `disabled` attribute; click has no effect |
| Read-only | Inputs are not editable (`aria-readonly` or `readOnly`) |
| Selected / active | Selected item has correct ARIA or CSS class state |
| Partial data | When optional fields are absent, no crash and graceful fallback renders |

#### Example: Multi-State Component Test

```tsx
import userEvent from '@testing-library/user-event';

describe('MyComponent, all Figma states', () => {
  it('default: renders metric values from data', () => {
    render(<MyComponent data={mockData} status="loaded" />);
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('loading: shows skeleton and hides content', () => {
    render(<MyComponent data={undefined} status="loading" />);
    expect(screen.getByRole('status', { name: /loading/i })).toBeInTheDocument();
    expect(screen.queryByText('42')).not.toBeInTheDocument();
  });

  it('empty: shows empty state message', () => {
    render(<MyComponent data={[]} status="loaded" />);
    expect(screen.getByText(/no items/i)).toBeInTheDocument();
  });

  it('error: shows error message and retry button', () => {
    const onRetry = vi.fn();
    render(<MyComponent data={undefined} status="error" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('disabled: action button cannot be clicked', async () => {
    const onAction = vi.fn();
    render(<MyComponent data={mockData} status="loaded" disabled onAction={onAction} />);
    const btn = screen.getByRole('button', { name: /action/i });
    expect(btn).toBeDisabled();
    await userEvent.click(btn);
    expect(onAction).not.toHaveBeenCalled();
  });
});
```

#### Connecting Figma States to Acceptance Criteria

When reading the Jira user story and Figma design (Section 0), explicitly record which states are shown:

```
State inventory for <ComponentName>:
  [x] default (loaded)
  [x] loading
  [x] empty
  [x] error
  [ ] disabled   ← not in Figma; confirm with user (clarification step)
```

Any state marked `[ ]` should be raised in the clarification step (§0.1 Step 5) before
implementation.

For a screen backed by `useApiQuery`, the four states are not optional and map directly onto
the hook's flags:

| State | Trigger in a test | Assertion |
|---|---|---|
| loading | mock the hook with `{ isLoading: true }` | `getByRole('status')` present, data absent |
| error | mock with `{ error: new ApiError(500, 'Server Error', null) }` | `getByRole('alert')` present, retry button present |
| empty | mock with `{ data: [] }` | empty-state copy present, no rows |
| loaded | mock with a populated array | one row per item |

Mocking the resource hook (§13.3) makes all four one-line variations. Driving them through
`vi.stubGlobal('fetch')` at page level works but couples the page test to the wire format,
keep that technique for the API layer (§13.4).

---

### 13.4 API-client and hook testing

The layer `platform-micro-app` covers with supertest and Socket.IO emitter tests does not
exist here. What replaces it is testing the **client**: `src/api/httpClient.ts`,
`src/api/useApiQuery.ts` and `src/api/queryClient.ts`. All three run in the same jsdom
environment as everything else, there is no second Vitest config, no `node` environment and
no `pnpm --prefix bff test`.

Two recipes cover everything.

#### Recipe 1: `vi.stubGlobal('fetch')` for the HTTP client

```typescript
// src/api/httpClient.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, apiFetch, setAccessTokenResolver } from './httpClient';

const BASE = 'http://api.test';        // must match vitest.config.ts `define`

function jsonResponse(body: unknown, init: ResponseInit = {}) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
        ...init,
    });
}

describe('httpClient', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('prefixes the base URL and parses a JSON response', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'a1' }));

        await expect(apiFetch<{ id: string }>('/orders')).resolves.toEqual({ id: 'a1' });

        const [url] = vi.mocked(fetch).mock.calls[0];
        expect(url).toBe(`${BASE}/orders`);
    });

    it('appends defined search params only', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse([]));

        await apiFetch('/orders', { searchParams: { page: 2, active: true, q: undefined } });

        expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${BASE}/orders?page=2&active=true`);
    });

    it('attaches a Bearer token from the registered resolver', async () => {
        setAccessTokenResolver(async () => 'tok-123');
        vi.mocked(fetch).mockResolvedValue(jsonResponse({}));

        await apiFetch('/me');

        const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
        expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok-123');
    });

    it('throws ApiError carrying the status and parsed body', async () => {
        vi.mocked(fetch).mockResolvedValue(
            jsonResponse({ message: 'nope' }, { status: 403, statusText: 'Forbidden' }),
        );

        await expect(apiFetch('/secret')).rejects.toMatchObject({
            name: 'ApiError',
            status: 403,
            body: { message: 'nope' },
        });
    });
});
```

Why each piece is shaped this way:

| Detail | Reason |
|---|---|
| `vi.stubGlobal('fetch', vi.fn())` in `beforeEach`, `vi.unstubAllGlobals()` in `afterEach` | jsdom provides a real `fetch`; stubbing globally is cleaner than `vi.spyOn(globalThis, 'fetch')` and `unstubAllGlobals` restores it even if the test throws |
| A real `Response` object, not a hand-rolled `{ json: () => … }` | `parseBody` reads `res.status` and `res.headers.get('content-type')`, and `res.ok` is derived. A fake object that omits one of them passes the test and lies about production |
| `setAccessTokenResolver(null)` in **both** hooks | The resolver is module-level state. Leaving `tok-123` installed makes an unrelated later test assert the wrong header, and the failure surfaces in a different file |
| `BASE` matches `vitest.config.ts`'s `define` | The base URL is inlined at module evaluation; hardcoding a different origin in the test just fails |
| Assertions read `mock.calls[0][1] as RequestInit` and wrap headers in `new Headers(...)` | `headers` may be a `Headers` instance or a plain object depending on the call path; `new Headers(x)` normalises both, and header lookup is case-insensitive |

Cover, at minimum: base-URL prefixing, a path without a leading slash, search-param
filtering, the empty-search-param case, JSON body serialisation, `BodyInit` passthrough,
`Authorization` present, `anonymous: true`, 204 → `null`, non-JSON → text, non-2xx →
`ApiError`, and each verb helper.

#### Recipe 2: `renderHook` with a throwaway `QueryClient`

Never import the app's shared `queryClient` into a hook test. It is a module-scope singleton:
cache entries and retry state leak from one test into the next, and its retry policy makes a
failing query take seconds. Build a fresh, retry-disabled client per render instead.

```tsx
// src/api/useApiQuery.test.tsx
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useApiMutation, useApiQuery } from './useApiQuery';

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

describe('useApiQuery / useApiMutation', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('fetches and returns typed data', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse([{ id: 'a1' }]));

        const { result } = renderHook(
            () => useApiQuery<Array<{ id: string }>>(['orders'], '/orders'),
            { wrapper },
        );

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual([{ id: 'a1' }]);
    });

    it('surfaces an ApiError on failure', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ message: 'boom' }, 500));

        const { result } = renderHook(() => useApiQuery(['orders-fail'], '/orders'), { wrapper });

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.error?.status).toBe(500);   // typed as ApiError, no cast
    });

    it.each(['PUT', 'PATCH', 'DELETE'] as const)('supports the %s method', async (method) => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ ok: true }));

        const { result } = renderHook(() => useApiMutation('/orders/a1', method), { wrapper });

        result.current.mutate(undefined as never);

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect((vi.mocked(fetch).mock.calls[0][1] as RequestInit).method).toBe(method);
    });
});
```

| Detail | Reason |
|---|---|
| `wrapper` constructs a **new** `QueryClient` on every call | Per-test isolation; no cross-test cache hits |
| `retry: false` on both queries and mutations | The real policy retries 5xx twice with backoff, a failure test would take ~3 s and might time out |
| Distinct query keys per test (`['orders']`, `['orders-fail']`) | Belt and braces against cache bleed if the wrapper is ever hoisted |
| `await waitFor(() => expect(result.current.isSuccess).toBe(true))` | Wait on the state you are about to assert, not on a timer |
| `it.each` for the verb matrix | Four near-identical tests collapse to one, and a missing verb in the `switch` fails loudly |

#### Recipe 3: asserting the client's defaults

`queryClient.ts` has no rendering surface, so read the options back off the client and call
the callbacks directly:

```typescript
const defaults = queryClient.getDefaultOptions().queries!;

it('never retries a 4xx', () => {
    const retry = defaults.retry as (count: number, error: unknown) => boolean;
    expect(retry(0, new ApiError(404, 'Not Found', null))).toBe(false);
    expect(retry(0, new ApiError(422, 'Unprocessable', null))).toBe(false);
});

it('retries 5xx and network errors twice', () => {
    const retry = defaults.retry as (count: number, error: unknown) => boolean;
    expect(retry(0, new ApiError(503, 'Unavailable', null))).toBe(true);
    expect(retry(1, new Error('network'))).toBe(true);
    expect(retry(2, new Error('network'))).toBe(false);
});

it('caps the exponential backoff at 8s', () => {
    const retryDelay = defaults.retryDelay as (attempt: number) => number;
    expect(retryDelay(0)).toBe(1000);
    expect(retryDelay(1)).toBe(2000);
    expect(retryDelay(10)).toBe(8000);
});
```

This is the one place importing the shared `queryClient` is correct, the module *is* the
subject. It performs no I/O and mutates nothing, so there is no leakage.

#### API-layer coverage checklist

- [ ] Every branch of `buildUrl` (leading slash, no slash, params, all-undefined params)
- [ ] Every body type: plain object, `string`, `FormData`, `Blob`, `URLSearchParams`, absent
- [ ] Auth: resolver registered, resolver absent, `anonymous: true`, resolver returns `''`
- [ ] Every response shape: JSON 2xx, text 2xx, 204, JSON error, text error
- [ ] Every verb helper on `api`
- [ ] `ApiError` is an `Error` subclass and carries `status` + `body`
- [ ] Each resource hook in `src/api/<resource>.ts`: success, error, and the key it produces
- [ ] `queryClient` retry/backoff callbacks, `refetchOnWindowFocus`, mutation retry

There is nothing to test with supertest, no emitters, no `disconnect` cleanup and no
`bff/vitest.config.ts`. If a checklist you are following mentions any of those, it is written
for `platform-micro-app`.

---

## 14. Registration & Dev Lifecycle

### 14.1 Service port map

| Service | Port | Start command |
|---|---|---|
| `platform-registry` | 8086 | `pnpm dev` in `platform-registry/platform-registry/` |
| **this SPA** | `3100` (default 3100) | `pnpm dev` |
| `platform-global-shell` | 9000 | `pnpm dev` in `platform-global-shell/` |

Three processes, not four. There is no BFF port and **no `bffPort` scaffolder parameter**:
if a document, script or agent refers to one, it is describing `platform-micro-app`.

`3100` is used by three things that must stay in agreement:
`rsbuild.config.ts` `server.port`, `rsbuild.config.ts` `preview.port`, and the Auth0
"Allowed Callback URLs" entry for local development (§10.4). If you change the port, change
all three.

When running a second app locally alongside this one, increment by **one** (3101, 3102),
the old "increment by 2" rule existed only to leave room for each app's BFF.

### 14.2 Registering with the registry

Registration is **CI-owned**. `.github/workflows/build-deploy.yml` POSTs the payload after
every successful `main` deploy, so in normal operation you never run this by hand. What you
do change is the payload, and when you do, change it there, not in the live registry.

The shipped step, verbatim:

```yaml
      # ── Register in Platform Registry ────────────────────────────────────────
      # Publishes this app's remoteEntry.js URL so the Global Shell can mount it
      # in-place, plus the standalone URL for direct access. The shell fetches
      # GET /apps on every boot: no shell redeploy needed.
      # Runs only on main (production). Remove the `if:` to also register staging.
      - name: Register in Platform Registry
        if: github.event.workflow_run.head_branch == 'main'
        run: |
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

| Field | Value | Notes |
|---|---|---|
| `scope` | `traceboard` | Must equal `name:` in `rsbuild.config.ts` |
| `displayName` | `TraceBoard` | Human-readable label |
| `remoteEntryUrl` | `https://app.example.com/traceboard/remoteEntry.js` | **With** the shell-route prefix, production `assetPrefix` is `/traceboard/`, so this is where the chunks resolve from (**SPA-D**, §2.4) |
| `standaloneUrl` | `https://app.example.com` | **New in this template.** The app's own hostname |
| `appKind` | `"standalone-spa"` | **New in this template.** Distinguishes this entry from a classic micro-app remote, which owns no hostname. The registry holds both kinds; consumers branch on this field |
| `exposes` | `{ "Console": "./Console" }` | Key **without** `./`, value **with**. This is **SPA-B**: see below |
| `hostShellRoute` | `/traceboard` | The route prefix the shell mounts this app under |
| `version` | the deployed short SHA | Set by CI from the build job's output |
| `status` | `"active"` | `"inactive"` hides the app without deregistering it |
| `navGroup` | `{ label, order }` | Sidebar group label and sort position |
| `iconName` | `ShieldCheck` | lucide-react name; must exist in `src/layout/navIcons.tsx` so standalone and embedded show the same icon |

**SPA-B, once more, because this is where it is broken.** Four places must agree, and no
build step checks any of them:

| Place | Value |
|---|---|
| `rsbuild.config.ts` → `name` | `'traceboard'` |
| `rsbuild.config.ts` → `exposes` **key** | `'./Console'`: **with** `./` |
| registry payload → `exposes` | `{ "Console": "./Console" }`: key without, value with |
| `catalog-info.yaml` → `sos-platform/mfe-expose-entry` | `Console`: matches the JSON key |

A misplaced `./` produces no build error and no runtime exception. `loadRemote()` resolves
to nothing and the shell renders a blank region. If the app is missing from the shell but
its `remoteEntry.js` returns 200 in a browser tab, check these four before anything else.

**SPA-J.** `build-deploy.yml` is a Backstage skeleton file, so Backstage substitutions like
`traceboard` are literal, and GitHub Actions' own `${{ … }}` expressions must sit
inside `` / `` fences. Note how the shipped workflow lifts
`${{ needs.build.outputs.short-sha }}` and
`${{ secrets.REGISTRY_API_KEY }}` into `$GITHUB_ENV` as
`DEPLOY_SHORT_SHA` and `DEPLOY_REGISTRY_KEY` **in a separate, raw-fenced step**, so the curl
payload (which is full of Backstage substitutions) needs no fences at all. Copy that
pattern rather than interleaving fences inside the JSON.

`catalog-info.yaml` mirrors the same values as `sos-platform/*` annotations, including
`sos-platform/app-kind: "standalone-spa"` and `sos-platform/standalone-url`. Those are for
Backstage discoverability, not the runtime contract, but keep them in sync, because they
are what a human reads when the runtime contract is wrong.

### 14.3 Registry lifecycle operations

Ad-hoc operations against a running registry, for local development and incident response:

```bash
# Inspect what the shell will see (public, unauthenticated)
curl -s https://gateway.example.com/platform-registry/apps | jq '.microApps[] | select(.name=="traceboard")'

# Hide the app without removing it: re-POST the same body with status: inactive.
# The shell skips inactive entries: no route, no nav item.
curl -sf -X POST \
  -H "X-Registry-Key: $REGISTRY_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ …same payload…, "status": "inactive" }' \
  "https://gateway.example.com/platform-registry/apps/traceboard"

# Remove the entry entirely
curl -sf -X DELETE \
  -H "X-Registry-Key: $REGISTRY_API_KEY" \
  "https://gateway.example.com/platform-registry/apps/traceboard"
```

Two operational realities:

- **Never hand-edit a production entry.** The next `main` deploy replaces it wholesale. Fix
  the payload in `build-deploy.yml` and merge.
- **The shell reads the registry on boot.** A registration made while a shell tab is already
  open is not picked up until that tab reloads. Hard-refresh the shell before spending time
  debugging a "missing nav item".

**Deregistering does not take the app down.** `https://app.example.com` keeps serving
the standalone application regardless of what the registry knows, the two are routed
independently, standalone by the `HTTPRoute` in `deploy/helm/app/templates/` and embedded by
the registry. That is a genuine operational advantage of this template: you can pull the app
out of the shell instantly, without a deploy, while leaving it fully available to users who
have its URL.

### 14.4 Local dev startup

The full local loop is three terminals. Standalone-only work needs just the first.

```bash
# Terminal 1: this app (standalone; sufficient for most feature work)
pnpm dev                       # → http://localhost:3100

# Terminal 2: the registry (only needed to test embedded mode)
cd ../platform-registry/platform-registry && pnpm dev    # → :8086

# Terminal 3: the shell (only needed to test embedded mode)
cd ../platform-global-shell && pnpm dev                  # → :9000
```

Then register the local dev server with the local registry so the shell can find it:

```bash
curl -sf -X POST \
  -H "X-Registry-Key: dev-key" \
  -H "Content-Type: application/json" \
  -d '{
    "scope":          "traceboard",
    "displayName":    "TraceBoard",
    "remoteEntryUrl": "http://localhost:3100/remoteEntry.js",
    "standaloneUrl":  "http://localhost:3100",
    "appKind":        "standalone-spa",
    "exposes":        { "Console": "./Console" },
    "hostShellRoute": "/traceboard",
    "version":        "dev",
    "status":         "active",
    "navGroup":       { "label": "Applications", "order": 10 },
    "iconName":       "ShieldCheck"
  }' \
  "http://localhost:8086/apps/traceboard"
```

Note the **local** `remoteEntryUrl` has no `/traceboard` prefix. In
development `assetPrefix` is `'auto'`, so `remoteEntry.js` is served from the dev server
root; only production builds move it under the shell route (**SPA-D**, §2.4). Getting this
backwards is the usual reason a locally registered app 404s inside the shell.

On Windows, the same three processes can be launched from a `start-dev.ps1` that opens three
`pwsh` windows and then POSTs the payload above with `Invoke-RestMethod`. Note the header:
`-Headers @{ 'X-Registry-Key' = 'dev-key' }`. There is no fourth window, there is no BFF.

### 14.5 The two verification loops

Develop standalone; verify embedded before you open the PR. They fail differently, and
neither catches the other's bugs.

**Standalone loop**: fast, and where 90% of the work happens:

```bash
pnpm dev
# → http://localhost:3100
# HMR, full chrome, real Auth0 login, deep links work via historyApiFallback
```

**Embedded loop**: slower, and the only place SPA-A/B/D failures appear:

```bash
# with all three processes running and the app registered
open http://localhost:9000/traceboard
```

| Check | Standalone | Embedded |
|---|---|---|
| Page renders and data loads | ✅ | ✅ |
| Both route tables agree | ❌ only tests `browserRouter.tsx` | ✅ only tests `routes/index.tsx` |
| Nav item appears with the right label and icon | ✅ via `AppLayout` | ✅ via `registerNavGroups`: a **different** code path |
| Shell language switch re-labels this app's nav | ❌ | ✅ |
| Duplicate-provider bugs (SPA-A) | ❌ invisible | ✅ this is where they surface |
| `exposes` / registry mismatch (SPA-B) | ❌ invisible | ✅ blank region |
| `assetPrefix` mistakes (SPA-D) | ❌ invisible in dev | ✅ 404s on chunk loads in prod-like builds |
| Deep link to a sub-route | ✅ | ✅, and check the shell-route prefix is present |

### 14.6 Deploy pipeline overview

```
push to main / develop
   └─ ci.yml                lint → typecheck → test+coverage → SonarQube
        └─ build-deploy.yml (workflow_run, only if CI succeeded)
             ├─ build   docker buildx → GCP Artifact Registry
             │            --build-arg VITE_*  ← SPA-F: the ONLY chance to set config
             ├─ deploy  helm upgrade --install --set image.tag=$SHORT_SHA
             │            main → sos-platform
             │            develop → sos-platform-staging
             └─ register  POST https://gateway.example.com/platform-registry/apps/traceboard   (main only)
```

Two properties of this pipeline that follow from having no runtime configuration:

- **The image is environment-specific.** You cannot promote a staging image to production if
  the two environments differ in API base URL or Auth0 tenant, the values are compiled in.
  By default the shipped workflow builds one image with the scaffolded defaults and deploys
  it to both; override the `build-args` per branch when the environments diverge (§10.3).
- **`helm upgrade` only ever changes the image tag and infrastructure concerns.** Replica
  count, resources, probes and the `HTTPRoute` hostname are genuine runtime values. Anything
  beginning `VITE_` is not, and `values.yaml` says so in a comment where someone would try
  (§10.6).

Rollback is `helm rollback traceboard`: but the registry entry still points
at whatever `version` the last successful run POSTed. If the rollback matters to embedded
users, re-POST the registry payload with the older short SHA, or accept that `version` is
metadata and the actual bundle served is whatever the pod now has.

---

## 15. React 19 Patterns

React 19.0.0 is pinned exactly (`"react": "19.0.0"`, no caret) in `package.json`, and
`react` / `react-dom` are MF singletons with `eager: true`. Bumping either is a
cross-repository change that must be coordinated with the `global-shell` team (**SPA-C**,
§2.5), the shell and every other remote share the same instance at runtime.

The following React 19 features are available and encouraged.

### 15.1 `use()` Hook with Suspense

Read a Promise or Context inside render. Pair with `<Suspense>` for async UI:

```tsx
import { use, Suspense } from 'react';

function UserCard({ userPromise }: { userPromise: Promise<User> }) {
  const user = use(userPromise); // Suspends until resolved
  return <div>{user.name}</div>;
}

function UserSection() {
  const userPromise = fetchUser('123'); // Must be stable (memoised or from state)
  return (
    <Suspense fallback={<div>Loading user…</div>}>
      <UserCard userPromise={userPromise} />
    </Suspense>
  );
}
```

> **`use()` vs TanStack Query.** For server data, prefer `useApiQuery` (§9.4). It gives you
> caching, deduplication, the retry policy and invalidation, none of which `use()` provides.
> `use()` earns its place for one-shot promises that are not server state, a lazily
> resolved config object, a dynamically imported module, or reading a context conditionally
> (which the rules of hooks otherwise forbid).

### 15.2 `useOptimistic`: Snappy Mutation UX

```tsx
import { useOptimistic } from 'react';

function TaskList({ tasks }: { tasks: Task[] }) {
  const [optimisticTasks, addOptimisticTask] = useOptimistic(
    tasks,
    (state, newTask: Task) => [...state, newTask]
  );

  async function handleCreate(formData: FormData) {
    const title = formData.get('title') as string;
    addOptimisticTask({ id: 'temp', title, status: 'pending' });
    await createTask({ title }); // Real API call
  }

  return (
    <ul>
      {optimisticTasks.map((t) => <li key={t.id}>{t.title}</li>)}
    </ul>
  );
}
```

> **`useOptimistic` vs TanStack Query's `onMutate`.** Use `useOptimistic` for transient,
> component-local optimism where the source of truth arrives back as a prop. Use
> `onMutate` + rollback + `onSettled` (§9.6) when the optimistic value must live in the query
> cache, because other components read the same cache entry. Do not do both for one mutation.

### 15.3 `useFormStatus`: Child Reads Parent Form State

```tsx
import { useFormStatus } from 'react-dom';

function SubmitButton() {
  const { pending } = useFormStatus(); // Must be inside a <form> with an action
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Saving…' : 'Save'}
    </button>
  );
}
```

### 15.4 `useActionState`: Form Action State

```tsx
import { useActionState } from 'react';

async function submitAction(_prev: State, formData: FormData): Promise<State> {
  const value = formData.get('email') as string;
  const result = await sendEmail(value);
  return { success: result.ok, error: result.ok ? null : 'Failed' };
}

function ContactForm() {
  const [state, formAction, isPending] = useActionState(submitAction, {
    success: false,
    error: null,
  });

  return (
    <form action={formAction}>
      <input name="email" type="email" />
      <button type="submit" disabled={isPending}>
        {isPending ? 'Sending…' : 'Send'}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

### 15.5 `ref` as a Prop (No More `forwardRef`)

```tsx
// React 19: ref is a regular prop on function components
function MyInput({ ref, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return <input ref={ref} {...props} />;
}

// Usage
const inputRef = React.useRef<HTMLInputElement>(null);
<MyInput ref={inputRef} placeholder="Type here…" />
```

### 15.6 React Compiler

React Compiler is an **opt-in build plugin** that automatically inserts memoisation. It is
NOT enabled by simply upgrading to React 19. Enable per project policy:

```bash
pnpm add -D babel-plugin-react-compiler
```

```javascript
// In babel config or Rsbuild's tools.babel
plugins: [['babel-plugin-react-compiler', {}]]
```

When enabled, you can remove most manual `useMemo`, `useCallback`, and `React.memo` calls.

**It is not enabled in this skeleton**, and enabling it is a deliberate, reviewed decision,
not a default. Two things in this template depend on stable identities in ways the compiler
must not be assumed to preserve: the module-scope `CATALOGS` / `loadLocale` references that
`MicroAppNamespaceProvider` and `LocalizationProvider` depend on (§8.3), and the
`[shellApi, t]` dependency array in `NavRegistrar` that re-labels the sidebar on a locale
change (§5.3). If you turn the compiler on, verify both behaviours in embedded mode before
merging.

---

## 16. TanStack Query v5: Core, Not Optional

In `platform-micro-app`, TanStack Query is one of several data options. Here it is **the**
data layer: `@tanstack/react-query` is a runtime `dependency`, an MF singleton, and the
backing cache for every screen (§9). This chapter covers the architectural rules; §9 covers
the client and the hooks.

### 16.1 `QueryClient` creation rules

```typescript
// ✅ CORRECT, src/api/queryClient.ts, module scope, exactly one instance
export const queryClient = new QueryClient({ defaultOptions: { … } });

// ❌ WRONG, a new client on every render destroys the cache
function Console() {
    const queryClient = new QueryClient();   // never
    …
}

// ❌ ALSO WRONG, looks safe, still wrong for this template
function Console() {
    const [queryClient] = useState(() => new QueryClient());   // see below
    …
}
```

The `useState` form is the pattern the TanStack docs recommend for an ordinary SPA, and it is
still wrong **here**, for a reason specific to Module Federation: two entry files
(`App.tsx` and `Console.tsx`) both mount a `QueryClientProvider`. A
per-component client would give the two modes different caches (harmless on its own) but
it also means that if a future refactor ever renders both trees in one page, the two would
diverge silently. A module-scope singleton imported by both is unambiguous:

```tsx
// src/App.tsx, standalone
<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>

// src/Console.tsx, embedded
<QueryClientProvider client={queryClient}>
    <NavRegistrar shellApi={shellApi} />
    <EmbeddedRoutes />
</QueryClientProvider>
```

Because `@tanstack/react-query` is declared `singleton: true` in `rsbuild.config.ts`
(**SPA-C**), the shell and every remote share one copy of the library, so
`QueryClientProvider`'s context object is the same everywhere, and a `useQueryClient()` call
anywhere in the tree resolves correctly. Removing that singleton declaration produces two
context objects and `useQueryClient()` throws "No QueryClient set" inside the shell while
working perfectly standalone.

**Exception: tests.** Hook tests build a fresh, retry-disabled client per render and must
never import the shared one (§13.4).

### 16.2 The shipped defaults

`src/api/queryClient.ts` sets `staleTime: 30_000`, `gcTime: 5 * 60_000`,
`refetchOnWindowFocus: false`, a `retry` predicate that never retries a 4xx and otherwise
retries twice, `retryDelay` of `min(1000 · 2ⁿ, 8000)`, and `mutations.retry: false`. The file
is listed in full (with the rationale for each value) in §9.5.

Override **per query**, never by editing the client, unless the change is genuinely app-wide:

```tsx
// Reference data that changes daily, no point refetching every 30 s
const { data: regions } = useApiQuery<Region[]>(['regions'], '/regions', undefined, {
    staleTime: 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
});

// A live-ish counter, poll, and do refetch when the user comes back to the tab
const { data: queue } = useApiQuery<QueueStats>(['queue'], '/queue/stats', undefined, {
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
});

// A one-shot idempotent write that is worth retrying
const republish = useApiMutation<void, { id: string }>('/reports/republish', 'POST', {
    retry: 2,
});
```

Changing a default in `queryClient.ts` changes behaviour for every screen in the app,
including ones you have not read. Treat it as an architectural change: justify it in the PR
and update the assertions in `src/api/queryClient.test.ts`, which read the callbacks back
off the client and will fail loudly (§13.4, recipe 3).

### 16.3 Query keys

Keys are the cache's primary index and the unit of invalidation. Three rules:

1. **Hierarchical, resource-first.** `['orders']`, `['orders', filters]`,
   `['orders', 'detail', id]`. Prefix invalidation then does the right thing:
   `invalidateQueries({ queryKey: ['orders'] })` matches all three.
2. **Every input that changes the request is in the key.** `useApiQuery` cannot derive the
   key from the path plus `searchParams`: pass both. A page number in `searchParams` but not
   in the key means page 2 overwrites page 1's entry and the list stops updating.
3. **Serialisable only.** Strings, numbers, booleans, plain objects, arrays. TanStack hashes
   the key deterministically (object key order does not matter); a `Date`, a `Map` or a
   function breaks that.

A key factory per resource keeps this consistent and greppable:

```typescript
// src/api/orderKeys.ts
export const orderKeys = {
    all: ['orders'] as const,
    lists: () => [...orderKeys.all, 'list'] as const,
    list: (filters: Record<string, unknown>) => [...orderKeys.lists(), filters] as const,
    details: () => [...orderKeys.all, 'detail'] as const,
    detail: (id: string) => [...orderKeys.details(), id] as const,
};
```

```typescript
qc.invalidateQueries({ queryKey: orderKeys.all });        // everything orders-related
qc.invalidateQueries({ queryKey: orderKeys.lists() });    // lists only, leave details cached
qc.invalidateQueries({ queryKey: orderKeys.detail(id) }); // one record
```

### 16.4 Patterns worth knowing

| Pattern | Why |
|---|---|
| A resource module per domain (`src/api/orders.ts`) | Components import `useOrders()`, never a path string. Endpoint changes stay in one file (§9.8) |
| `select` | Derive a slice so the component re-renders only when that slice changes, valuable when a query returns a large object and a component needs one field |
| `enabled: Boolean(id)` | Guard a dependent query so it does not fire with `undefined` in the path |
| `placeholderData: keepPreviousData` | Pagination without a spinner flash between pages |
| `prefetchQuery` on hover/intent | Removes the loading waterfall for predictable navigation |
| `onMutate` + rollback + `onSettled` | Optimistic UI that reconciles correctly on both paths (§9.6) |
| `invalidateQueries` after a write | Keeps the cache honest. Prefer it to `setQueryData` unless you are certain the server returns exactly what you wrote |
| `refetchInterval` | The only "live data" mechanism this template has (§9.1) |
| `useSuspenseQuery` | Only if the surrounding tree has a `<Suspense>` boundary **and** an error boundary, it throws on error rather than returning it |

```tsx
// select, re-render only when the count changes, not on every field of every order
const openCount = useQuery({
    queryKey: orderKeys.list({ status: 'open' }),
    queryFn: () => api.get<Order[]>('/orders', { searchParams: { status: 'open' } }),
    select: (orders) => orders.length,
});

// Dependent query
const { data: customer } = useApiQuery<Customer>(['customer', id], `/customers/${id}`, undefined, {
    enabled: Boolean(id),
});

// Prefetch on hover
const qc = useQueryClient();
<tr onMouseEnter={() => qc.prefetchQuery({
        queryKey: orderKeys.detail(order.id),
        queryFn: () => api.get<Order>(`/orders/${order.id}`),
    })}>
```

### 16.5 v4 → v5 differences you will still trip over

| v4 | v5 |
|---|---|
| `cacheTime` | `gcTime` |
| `keepPreviousData: true` | `placeholderData: keepPreviousData` (imported from the package) |
| Multiple positional arguments (`useQuery(key, fn, options)`) | A single options object, this is the change that breaks most copy-pasted snippets |
| `isLoading` meant "no data yet, including background refetch" | `isPending` means "no data yet"; `isLoading` is `isPending && isFetching` |
| `onSuccess` / `onError` on `useQuery` | **Removed.** Handle in render, or in a `useEffect` on `data` / `error`. Still available on `useMutation` |
| `useQuery` error type defaulted to `unknown` | Generic; this template pins it to `ApiError` in `useApiQuery` (§9.4) |

The removal of `onSuccess` on queries is the one that changes how code is written: side
effects that used to hang off a query now belong either in the render path or in a mutation
callback. Do not reintroduce them with a `useEffect` that fires on every `data` identity
change, that is the bug the removal was meant to prevent.

### 16.6 Devtools

`@tanstack/react-query-devtools` is in `devDependencies`. It is not mounted in the skeleton,
because a floating panel inside a Module Federation remote overlays the shell's chrome. Mount
it locally, in **standalone only**, when you need it:

```tsx
// src/App.tsx, temporary, do not commit
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

<QueryClientProvider client={queryClient}>
    {children}
    {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
</QueryClientProvider>
```

Never add it to `Console.tsx`. Even guarded by `import.meta.env.DEV`, it
puts a fixed-position element into the shell's document and it is one careless merge away
from production.

---

## 17. shadcn/ui Integration (Optional)

shadcn/ui is **not used** in this skeleton, but its patterns (CSS variables for tokens,
copy-paste components you own) are fully compatible with this stack. Add it when the app
needs a rich component library beyond what `@gradera/platform-sdk` and the org's published
`@nmamidi1525/*` packages provide.

Before you do, check §18.3 and §20.2: a component that belongs to the design system should
be built as a publishable `@gradera/*` package (see the companion `storybook-ui.prompt.md`
prompt), not copied into this repo.

### 17.1 Initialise shadcn

```bash
pnpm dlx shadcn@latest init
```

Answer the prompts:
- TypeScript: **Yes**
- Style: **Default**
- Base color: **Zinc** (matches existing `--text-primary: #27272a`)
- CSS variables: **Yes**
- `tailwind.config.js` location: `tailwind.config.js`
- Components location: `src/components/ui`
- Import alias: `@/components`

### 17.2 `components.json` (typical for this platform)

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "tailwind.config.js",
    "css": "src/index.css",
    "baseColor": "zinc",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils"
  }
}
```

### 17.3 `src/lib/utils.ts`

```typescript
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * cn(), conditional Tailwind class helper.
 * Merges class strings with tailwind-merge to prevent conflicting utilities.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
```

### 17.4 CSS Variable Alignment

shadcn's generated `:root` block uses `--background`, `--foreground`, `--primary`, etc.
Map them to the platform's existing design tokens to avoid duplication:

```css
/* In index.css, map shadcn vars to platform tokens */
:root {
  --background: var(--backgroud-background-01, #ffffff);
  --foreground: var(--text-primary, #27272a);
  --primary: var(--color-brand, #0891b2);
  --muted-foreground: var(--text-muted, #a1a1aa);
  --border: var(--border-default, #f4f4f5);
}
```

---

### 17.5 DRJS Component Usage & Testing

> **What is DRJS?** DRJS is the organisation's internal design-system component library. It is separate from `@gradera/platform-sdk` and its `/shell` and `/i18n` sub-paths. Components are imported from the `@drjs/` npm scope.

#### 17.5.1 Import Pattern

```tsx
// Named imports from the DRJS component library
import { Button, Input, Select } from '@drjs/components';
import { DataTable, DataTableColumn } from '@drjs/data-table';
import { Badge, Tooltip } from '@drjs/feedback';
```

Add DRJS packages to `package.json` dependencies as needed:

```json
{
  "dependencies": {
    "@drjs/components": "^<version>",
    "@drjs/data-table": "^<version>",
    "@drjs/feedback": "^<version>"
  }
}
```

> **Version:** Check the current DRJS version from `https://npm.pkg.github.com` or from `package.json` in an existing app on the platform. Always use `^` to pick up patch/minor updates within the same major.

#### 17.5.2 Provider Requirements

DRJS components may require a provider wrapper. If DRJS ships a `DrjsProvider` (or equivalent
theme/config provider), it is a **dual-mode** provider: it must be mounted in *both* entries,
because the shell does not mount it for you. Follow case 3 of the decision procedure in §5.6,
put it in `src/providers/AppProviders.tsx` and mount that one component in both places:

```tsx
// src/providers/AppProviders.tsx
import type { ReactNode } from 'react';
import { DrjsProvider } from '@drjs/core';

/** Providers this app owns in BOTH render modes. Must be safe to nest. */
export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
    return <DrjsProvider>{children}</DrjsProvider>;
}
```

```tsx
// src/App.tsx, standalone (inside ThemeProvider / LocalizationProvider)
<QueryClientProvider client={queryClient}>
    <AppProviders>{children}</AppProviders>
</QueryClientProvider>
```

```tsx
// src/Console.tsx, embedded
<QueryClientProvider client={queryClient}>
    <NavRegistrar shellApi={shellApi} />
    <AppProviders>
        <EmbeddedRoutes />
    </AppProviders>
</QueryClientProvider>
```

Note what is **not** duplicated: `ThemeProvider`, `LocalizationProvider`, `RouterProvider`
and `ShellLayout` stay out of the embedded entry (**SPA-A**, §5.2). `AppProviders` contains
only providers the shell genuinely does not own.

> **Check the DRJS docs** to confirm whether a provider is required and what props it accepts.

#### 17.5.3 Figma Token Mapping for DRJS Components

DRJS components accept a `variant`, `size`, and `colorScheme` (or equivalent) prop. Map the Figma design's component properties to these props:

| Figma property | DRJS prop | Example value |
|---|---|---|
| Fill = Primary | `variant="primary"` | `<Button variant="primary">` |
| Fill = Outlined | `variant="outlined"` | `<Button variant="outlined">` |
| Size = Small | `size="sm"` | `<Button size="sm">` |
| Status = Error | `colorScheme="error"` | `<Badge colorScheme="error">` |

> **If the mapping is unclear**, take a screenshot of the Figma inspect panel (§0.3) and use it to identify the exact prop values from the DRJS Storybook for that component.

#### 17.5.4 Mocking DRJS in Vitest Tests

DRJS components must be mocked in unit tests for the same reason `@gradera/platform-sdk/shell` is mocked: they may import CSS, use browser APIs unavailable in jsdom, or have provider dependencies that are not present in test renders.

Add a module mock at the top of each test file that uses DRJS components:

```tsx
// Mock @drjs/components, render children transparently; avoid jsdom incompatibilities
vi.mock('@drjs/components', () => ({
  Button: ({ children, onClick, disabled, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode }) =>
    <button onClick={onClick} disabled={disabled} data-testid={rest['data-testid']}>{children}</button>,
  Input: ({ value, onChange, placeholder, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) =>
    <input value={value} onChange={onChange} placeholder={placeholder} data-testid={rest['data-testid']} />,
  Select: ({ value, onChange, children }: React.SelectHTMLAttributes<HTMLSelectElement> & { children?: React.ReactNode }) =>
    <select value={value} onChange={onChange}>{children}</select>,
}));

// Mock @drjs/feedback
vi.mock('@drjs/feedback', () => ({
  Badge: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

// Mock @drjs/data-table
vi.mock('@drjs/data-table', () => ({
  DataTable: ({ data, columns }: { data: unknown[]; columns: unknown[] }) =>
    <table data-testid="data-table"><tbody>{data.map((_, i) => <tr key={i} />)}</tbody></table>,
  DataTableColumn: () => null,
}));
```

> **Shared mock file:** If many test files mock the same DRJS packages, extract the mocks to `src/__mocks__/@drjs/` using Vitest's automatic mock resolution, or create a shared `src/test-utils/drjsMocks.tsx` that each test imports.

#### 17.5.5 DRJS Component Checklist

When using DRJS components in this SPA:

- [ ] DRJS package versions are pinned in `package.json`
- [ ] `DrjsProvider` (or equivalent) is mounted via `AppProviders` in **both** entries if required
- [ ] All DRJS imports are mocked in test files
- [ ] Figma component properties are mapped to the correct DRJS props
- [ ] `tailwind.config.js` `content` array includes `./node_modules/@drjs/*/dist/*.js` so Tailwind generates classes used by DRJS components
- [ ] DRJS component tokens align with platform CSS variables (avoid overriding DRJS internal CSS variables directly)

---

## 18. pnpm Workspaces & Dependency Hygiene

### 18.1 This repo is a single package, not a workspace

| | **this SPA** | Shell monorepo (`platform-global-shell`) |
|---|---|---|
| Structure | One standalone npm package | Turborepo workspace (`apps/`, `packages/`) |
| pnpm workspace | **No**: a single `package.json`, no `pnpm-workspace.yaml` | Yes |
| Shared packages | Consumed from `https://npm.pkg.github.com` | Local `packages/` with `workspace:*` |
| Build | `rsbuild build` directly | `turbo build` |
| Processes | one (`pnpm dev`) | several |

`platform-micro-app` is a two-package repo (`.` plus `bff/`), which is why its documentation
talks about `pnpm --prefix bff` and workspace roots. This template is not: there is one
`package.json`, one `node_modules`, one lockfile and one `pnpm install`.

Keep it that way. An app scaffolded from `platform-react-spa` is an independently deployable
unit; adding it to the shell monorepo couples its release cadence to the shell's and defeats
the point of Module Federation.

### 18.2 Version alignment for MF singletons: SPA-C

Every participant in the federation (the shell and every remote) must agree on the same
**major** version of each singleton. A mismatch produces duplicate module instances, and the
symptom is always a context that resolves to `undefined` in one of the two modes.

The eight singletons declared in `rsbuild.config.ts`:

| Package | Version pin here | `eager` | What breaks on a mismatch |
|---|---|---|---|
| `react` | `19.0.0` (exact) | ✅ | Two React copies: hooks throw "invalid hook call" |
| `react-dom` | `19.0.0` (exact) | ✅ | Two renderers, one document |
| `react-router` | `^7.0.0` | ✅ | The shell's router context is invisible to `EmbeddedRoutes` |
| `@gradera/platform-sdk` | `^1.2.3` |, | SDK state forks |
| `@gradera/platform-sdk/i18n` | `^1.2.3` | ✅ | `LocalizationContext` duplicates; `t()` returns raw keys (§8.1) |
| `@gradera/platform-sdk/shell` | `^1.2.3` | ✅ | Two `ThemeProvider` contexts; the theme toggle does nothing |
| `@auth0/auth0-react` | `^2.2.4` |, | Two token caches; the second one has no session |
| `@tanstack/react-query` | `^5.0.0` |, | `useQueryClient()` throws "No QueryClient set" inside the shell |

Two things to hold on to:

- **The sub-paths are separate singleton entries.** `@gradera/platform-sdk/i18n` and
  `/shell` must be declared explicitly; declaring only the package root is not enough,
  because the MF runtime keys shares by module specifier.
- **`eager: true` on the first five** is required because the exposed entry imports them at
  top level. Without it MF calls `loadShareSync` before an async boundary exists and the
  remote renders blank with **RUNTIME-006** (§2.5).

Never bump a major on any of these without coordinating with the `global-shell` team. A
minor or patch bump is safe when it stays inside the declared `requiredVersion` range.

### 18.3 Consuming shared packages

This app consumes shared UI from the registry, never from a relative path:

```json
{
    "dependencies": {
        "@gradera/platform-sdk": "^1.2.3"
    }
}
```

```ini
# .npmrc
@nmamidi1525:registry=https://npm.pkg.github.com
@gradera:registry=https://npm.pkg.github.com
```

`pnpm install` therefore needs `NODE_AUTH_TOKEN` with `read:packages`: locally in your
shell environment, and in CI as an org secret passed to the Docker build as a BuildKit
secret so it never lands in an image layer (§10.6, `Dockerfile`).

When you publish a package this app consumes:

- Use the `exports` field for stable entry points; avoid deep imports into `dist/`.
- Ship compiled JS **without** pre-built CSS if the component uses Tailwind classes, and add
  the package's `dist` to this app's `tailwind.config.js` `content` array, the shipped
  config already scans `./node_modules/@nmamidi1525/**/*.{js,jsx}` and
  `./node_modules/@gradera/platform-sdk/**/*.{js,jsx}` (§11.1).
- Declare `react` and `react-dom` as `peerDependencies`, never `dependencies`. A shared
  package that bundles its own React defeats the singleton and reintroduces the duplicate
  hooks problem regardless of what `rsbuild.config.ts` says.
- If the component belongs in the design system, build it as a publishable `@gradera/*`
  package with Storybook and WCAG 2.1 AA coverage, that is what the companion
  `storybook-ui.prompt.md` prompt (`/storybook-ui`) is for.

### 18.4 pnpm catalogs

Catalogs (pnpm ≥ 9.5) centralise singleton versions **inside a workspace**. This repo is not
a workspace, so there is no catalog here and versions are pinned literally in
`package.json`. The mechanism is documented because the shell monorepo and any shared-package
repo you touch will use it:

```yaml
# pnpm-workspace.yaml: in a workspace repo, not here
catalog:
  react: "19.0.0"
  react-dom: "19.0.0"
  react-router: "^7.5.0"
  "@gradera/platform-sdk": "^1.2.3"
  "@tanstack/react-query": "^5.62.0"
```

```json
// package.json in each app/package of that workspace
{
    "dependencies": {
        "react": "catalog:",
        "react-dom": "catalog:",
        "@gradera/platform-sdk": "catalog:"
    }
}
```

### 18.5 Lock file and duplicate hygiene

```bash
# After any dependency change
pnpm install

# Verify exactly one react instance is installed
pnpm ls react --depth=2

# Deduplicate if versions drifted
pnpm dedupe

# What the CI image will actually install
pnpm install --frozen-lockfile
```

`pnpm ls react --depth=2` returning more than one version is a **build-time** warning of the
**runtime** failure MF singletons are meant to prevent: a transitive dependency has pulled in
its own React, and whether that copy ends up in the bundle depends on hoisting order. Fix it
with a `pnpm.overrides` entry rather than hoping.

`pnpm-lock.yaml` should be committed. The `Dockerfile` copies `pnpm-lock.yaml*`: the glob
matches zero files if it is absent, and the build falls back to a non-frozen `pnpm install`,
which means the image can silently pick up a different dependency tree than your machine.
Commit the lockfile.

`packageManager: "pnpm@10.28.2"` in `package.json` plus `corepack enable` in the Dockerfile
pins the package manager itself. Do not run `npm install` or `yarn` in this repo, they will
produce a competing lockfile that CI ignores and the container build may not.

---

## 19. Pre-Flight Checklist

Run through this before opening a PR, and again before the first production deploy of a new
app. Items marked ⚙️ are checked by CI; everything else is checked by you or by review.

```bash
pnpm typecheck        # ⚙️ tsc --noEmit, 0 errors
pnpm lint             # ⚙️ eslint src --max-warnings 0
pnpm test:coverage    # ⚙️ thresholds: lines 80 / functions 80 / branches 75 / statements 80
pnpm build            # ⚙️ production build must succeed
pnpm sonar:local-report
```

### Dual-mode (SPA-A): check this first

- [ ] Every new page is registered in **both** `src/routes/browserRouter.tsx` **and**
      `src/routes/index.tsx`
- [ ] Every new nav item exists in **all four** places: `src/navigation.ts` `NAV_ITEMS`,
      `src/layout/navIcons.tsx` `NAV_ICONS`, `public/locales/en/traceboard.json`,
      `public/locales/es/traceboard.json`
- [ ] `src/Console.tsx` mounts **no** `ThemeProvider`, **no**
      `LocalizationProvider`, **no** `RouterProvider`/`createBrowserRouter`, **no**
      `ShellLayout` and **no** `Auth0ShellProvider`
- [ ] No component branches on "am I embedded?", the only place that distinction exists is
      the `embedded` boolean passed to `navHref` / `isNavItemActive`
- [ ] Any provider genuinely needed in both modes lives in one shared component mounted from
      both entries (§5.6), not copy-pasted
- [ ] The app has been opened **standalone** at `http://localhost:3100`
      *and* **embedded** at `http://localhost:9000/traceboard` (§14.5)
- [ ] Switching language in the shell's TopBar re-labels this app's sidebar items in place
- [ ] Toggling the theme in one mode is reflected in the other (same
      `traceboard-theme` key)

### Build & Module Federation

- [ ] MF `name` in `rsbuild.config.ts` equals the `scope` field in the registry payload
- [ ] `exposes` is `{ './Console': './src/Console.tsx' }`
      - the key keeps its `./` (**SPA-B**)
- [ ] The registry payload's `exposes` is
      `{ "Console": "./Console" }`: key without
      `./`, value with
- [ ] `catalog-info.yaml`'s `sos-platform/mfe-expose-entry` matches that JSON key
- [ ] `output.assetPrefix` is `isProd ? '/traceboard/' : 'auto'` (**SPA-D**)
- [ ] `docker/nginx.conf` still serves both `/assets/` **and**
      `/traceboard/assets/`, and both `remoteEntry.js` locations
- [ ] `output.injectStyles: true`
- [ ] `server.cors: true` and `server.historyApiFallback: true`
- [ ] All eight `shared` entries are `singleton: true` with the right `requiredVersion`, and
      the five that need `eager: true` still have it (**SPA-C**)
- [ ] `dts: false` on the MF plugin

### Bootstrap & entries

- [ ] `src/main.tsx` contains only `import './bootstrap';`
- [ ] `src/bootstrap.tsx` renders `ErrorBoundary` → `Auth0ShellProvider` → `AuthenticatedApp`
- [ ] `src/AuthenticatedApp.tsx` calls `setAccessTokenResolver(...)` during render, not in a
      `useEffect`
- [ ] `src/Console.tsx` exports the component as **`default`**
- [ ] The `shellApi` prop is **required**, with no `createShellApiStub()` fallback in that file
- [ ] `ErrorBoundary` wraps both entries, with distinct `label` values

### MF-exposed root component

- [ ] `CATALOGS` and `loadLocale` are defined **outside** the component function
- [ ] `MicroAppNamespaceProvider` is used, never `LocalizationProvider`
- [ ] `cacheCatalogs={false}`
- [ ] All locale catalogs are **static imports**, never `fetch()`
- [ ] `@gradera/platform-sdk/shell/styles.css` is imported before `./index.css`
- [ ] `NavRegistrar` is a **child** of `MicroAppNamespaceProvider` (so `t` resolves this
      app's domain) and its effect depends on `[shellApi, t]`
- [ ] `NavRegistrar` deregisters on unmount:
      `return () => shellApi.registerNavGroups('traceboard', [])`
- [ ] Embedded nav item ids are prefixed (`'traceboard-' + item.id`) and hrefs use
      `navHref(item.path, true)`

### Backend integration & build-time config (SPA-F)

- [ ] Every API call goes through `src/api/httpClient.ts`; there is no bare `fetch` in any
      component (**SPA-H**)
- [ ] Components use `useApiQuery` / `useApiMutation`, or `useQuery` with `api.*` in the
      `queryFn`: never `fetch` in a `queryFn`
- [ ] `queryClient` is imported from `src/api/queryClient.ts`, never constructed in a
      component (§16.1)
- [ ] Every query key contains every input the request depends on (filters, page, id)
- [ ] Every new `VITE_*` value is added in **all six** places: `.env.development`,
      `.env.production`, `rsbuild.config.ts` `source.define`, `src/vite-env.d.ts`,
      `Dockerfile` `ARG`+`ENV`, `build-deploy.yml` `build-args`
- [ ] No secret of any kind is in a `VITE_*` value, `.env.*`, or anywhere else in the bundle
- [ ] Nothing relies on runtime configuration, no `values.yaml` `env.VITE_*`, no
      `/config.json` fetch, no `window.__CONFIG__`
- [ ] `VITE_AUTH0_AUDIENCE` is the backend **API identifier**, not the SPA client ID (§10.4)
- [ ] The backend's CORS allowlist covers all three origins: dev server, standalone hostname,
      **shell hostname** (§10.5)
- [ ] Auth0 Allowed Callback / Logout / Web Origins cover the same three
- [ ] No `WebSocket`, `EventSource` or `socket.io-client` has been introduced, if the story
      needs push, it needs `platform-micro-app` (§10.1)
- [ ] Permission checks (when `enableReBAC`) go through `usePermissions` → `fgaClient`, never
      to OpenFGA directly, and the backing endpoint enforces the same check (**SPA-I**)

### Styling

- [ ] `src/index.css` contains the three `@tailwind` directives
- [ ] `tailwind.config.js` `content` still includes
      `./node_modules/@nmamidi1525/**/*.{js,jsx}` and
      `./node_modules/@gradera/platform-sdk/**/*.{js,jsx}`
- [ ] `darkMode: ['class']` is unchanged
- [ ] Every new CSS custom property has a dark-mode value, not just a `:root` value
- [ ] No `!important` outside third-party `data-slot` overrides
- [ ] Nothing was added to `index.html` that the app needs in embedded mode

### TypeScript

- [ ] `pnpm typecheck` passes with 0 errors, and no `any` was used to get there
- [ ] Type-only imports use `import type` (`verbatimModuleSyntax`)
- [ ] New `VITE_*` values are declared in `src/vite-env.d.ts`
- [ ] Domain types in `src/types/` mirror the API payloads: dates as `string`, string-literal
      unions rather than `enum`, separate request/response shapes
- [ ] No `tsconfig` was added, there is exactly one, and `moduleResolution` is `"bundler"`

### Localisation (SPA-E)

- [ ] `public/locales/en/traceboard.json` and the `es` counterpart have
      **identical key sets**, changed in the same commit
- [ ] Every user-visible string comes from `t(...)`: including `aria-label`, `alt`, `title`
      and placeholder text
- [ ] `useTranslations(I18N_DOMAIN)` is called with the imported constant, not a literal
- [ ] `t` is in the dependency array of any effect that uses it
- [ ] `App.tsx`'s `domains` prop and the exposed entry's `domains` prop list the same domains
- [ ] No key is built by string concatenation from data

### Testing

- [ ] `pnpm test:coverage` passes; files you touched are at 100%, not 80%
- [ ] `@gradera/platform-sdk/i18n` is mocked in every test that renders a translated
      component, and assertions read against **keys** (§8.7)
- [ ] `MemoryRouter` is used, never `BrowserRouter`
- [ ] Queries are by role first, `getByTestId` last
- [ ] `userEvent.setup()` is used rather than `fireEvent`
- [ ] API-layer tests use `vi.stubGlobal('fetch', vi.fn())` + `vi.unstubAllGlobals()`, and
      reset `setAccessTokenResolver(null)` in both hooks (§13.4)
- [ ] Hook tests build a **throwaway** `QueryClient` with `retry: false`; the shared
      `queryClient` is imported only by `queryClient.test.ts`
- [ ] Every Figma state has a test: loading, error, empty, loaded, plus disabled/selected
      where they exist (§13.5)
- [ ] `src/main.tsx`, `src/bootstrap.tsx` and `src/Console.tsx` are still
      the only coverage exclusions
- [ ] Each `/* v8 ignore next */` has a justification comment

### Accessibility

- [ ] One `<h1>` per page, no skipped heading levels (§13.5A)
- [ ] Interactive elements are `<button>` / `<a>`, not `<div onClick>`
- [ ] Loading states use `role="status"` + `aria-live="polite"`; errors use `role="alert"`
- [ ] Toggle state is exposed with `aria-pressed` / `aria-selected`, not only a CSS class
- [ ] Icons next to text labels are `aria-hidden`; icon-only buttons have an accessible name
- [ ] Everything reachable and operable by keyboard, with a visible focus indicator (§13.5B)

### Registration & deploy

- [ ] The registry payload in `build-deploy.yml` includes `standaloneUrl` and
      `appKind: "standalone-spa"`
- [ ] `remoteEntryUrl` includes the `/traceboard` prefix (production
      `assetPrefix`), while a **locally** registered dev server does not
- [ ] `iconName` in the payload exists in `src/layout/navIcons.tsx`
- [ ] `navGroup.label` matches the `nav.group` key in both locale catalogs
- [ ] Any GitHub Actions `${{ … }}` expression added to a workflow is inside
      `` / `` (**SPA-J**)
- [ ] `catalog-info.yaml` annotations still mirror the payload
- [ ] After deploying: the shell shows the nav item **after a hard refresh**, and
      `https://app.example.com` serves the standalone app
- [ ] `https://app.example.com/health` returns `{"status":"ok",…}`
- [ ] A deep link (`https://app.example.com/settings`) returns the app, not a 404

---

## 20. Figma-to-Component Development

When a user provides a Figma URL, execute the workflow in this section end-to-end,
autonomously, without stopping to ask clarifying questions unless a step fails with an
unrecoverable error. **Partial implementations that silently skip design fidelity are not
acceptable.** If any REQUIRED step fails, STOP immediately, report the exact error, and do
NOT proceed to later steps.

### 20.0 Inputs

| Input | Required | How to obtain |
|---|---|---|
| **Figma URL** | REQUIRED | Provided by the user |
| **Component name** | Optional | Infer from the Figma frame name |
| **Output folder** | Optional | Infer from existing `src/components/` conventions |

---

### 20.1 Step 1: Parse the Figma URL(s) and Fetch the Design(s)  ⛔ FAIL FAST

#### 1a. Extract `file_key` and `node_id` (handle light AND dark variants)

| URL pattern | Extraction rule |
|---|---|
| `figma.com/design/<file_key>/…?node-id=<node_id>` | file_key = segment after `/design/`; node_id = `node-id` query param |
| `figma.com/file/<file_key>/…?node-id=<node_id>` | same |
| Branch URL: `…/branch/<branchKey>/…` | use `branchKey` as `file_key` |
| FigJam `figma.com/board/<file_key>/…` | use `get_figjam` instead of `get_design_context` |

**Theme variants:**
- If the user provided a light mode URL, extract `file_key` and `node_id` from it
- If the user provided a dark mode URL, extract `file_key` and `node_id` from it separately
- Both URLs may reference the same Figma file with different `node-id` values, or different files entirely
- If only ONE URL is provided, the component should still support both light and dark via CSS variables (see Step 5)

Always convert dashes to colons in node_id: `"821-2968"` → `"821:2968"`.

Stop and report if:
- No Figma URL was provided
- The URL matches no known pattern
- The `node-id` query param is absent ("Open Figma, select the frame, and use *Copy link to selection*")

#### 1b. Call the Figma MCP tool for each variant

**For LIGHT mode design:**
```
get_design_context(
  file_key            = <extracted file_key for light>,
  node_id             = <node_id in colon format>,
  depth              = 10,
  include_styles     = true
)
```

**For DARK mode design (if provided):**
```
get_design_context(
  file_key            = <extracted file_key for dark>,
  node_id             = <node_id in colon format>,
  depth              = 10,
  include_styles     = true
)
```

Read the full output file in 300-line chunks until complete. Stop and report if:
- Any tool returns an error or times out
- The output file path is absent
- The output is empty or fewer than 20 lines
- Dark mode URL was provided but the tool fails (explicitly report this error)

#### 1c. Extract and explicitly list: do not silently skip missing items

| Item | What to capture |
|---|---|
| **a**: Component structure | Regions, zones, repeating elements |
| **b**: Dimensions | Exact width + height for every distinct element |
| **c** (Spacing | Padding, margin, gap) all four sides if asymmetric |
| **d**: Colors | Background, text, border, icon (hex values), **capture for BOTH light and dark** |
| **e**: Typography | Font family, weight, size, line-height, letter-spacing per text element |
| **f**: Borders | Width, color, radius per bordered element, **capture for BOTH light and dark** |
| **g**: Shadows | Full box-shadow spec per shadowed element, **capture for BOTH light and dark** |
| **h**: Icons | Icon names or asset URLs |
| **i**: Asset URLs | `const imgXxx = "https://…"` for image assets |
| **j**: Node IDs | `data-node-id` on every element |
| **k**: Theme differences | **Document every color/shadow/opacity difference between light and dark variants** |
| **l**: Fallback to CSS variables | **If only one URL is provided, plan to use dark mode CSS variables (e.g., `dark:bg-slate-900`)** |

Stop and report if width/height values are entirely absent, the node ID likely points to the wrong frame. If font data is absent, note it clearly in a code comment and use the platform default (`--font-family-body: "Geist"`).

> **Figma asset URLs are rasterised PNGs, not SVGs.** Do NOT use them as SVG sources.
> Extract SVG path data from the installed icon library (Step 5).

---

### 20.2 Step 2: Audit the SPA  ⚙️ REQUIRED

Run ALL reads in **parallel** before writing a single file:

```
a. package.json
   → note: React version, lucide-react version, Tailwind version,
     @gradera/platform-sdk version, any @nmamidi1525/* deps

b. src/components/ui/** (the skeleton ships none, you may be creating it)
   → check whether @gradera/platform-sdk or a published @nmamidi1525/*
     package already provides what the design needs

c. tailwind.config.js
   → note: darkMode strategy, theme extensions, custom colors

d. src/index.css
   → check for existing CSS variables and @tailwind directives

e. index.html
   → check if the design font is already loaded via <link>

f. tsconfig.json
   → note "paths" aliases, imports MUST use relative paths unless an alias
     is explicitly configured here

g. src/components/ tree
   → understand naming conventions and existing component files

h. public/locales/en/traceboard.json
   → the i18n domain this app owns, and the existing key taxonomy

i. src/routes/browserRouter.tsx AND src/routes/index.tsx
   → BOTH route tables; a new page must be added to both (SPA-A)

j. src/navigation.ts + src/layout/navIcons.tsx
   → NAV_ITEMS and the icon map, if the design adds a navigable page

k. src/api/
   → the httpClient / useApiQuery surface any data-bound component must use
```

Stop and report if `package.json` is missing or unreadable.

---

### 20.3 Step 3: Bootstrap Shared Primitives (only if absent)

Check the audit results from Step 2 first. Only create what does not already exist.

#### 3a. Class-merging utility

The platform uses plain Tailwind class strings. If you need a `cn()` helper for conditional
class merging (e.g. for a variant-based component), create it at `src/lib/utils.ts`:

```typescript
// src/lib/utils.ts
export function cn(...classes: Array<string | false | null | undefined>): string {
    return classes.filter(Boolean).join(' ');
}
```

#### 3b. UI primitives

Check `@gradera/platform-sdk` and the org's published `@nmamidi1525/*` packages
first, the design may already be served by a platform component. Only create a custom
primitive (Card, Button, Badge…) if the published libraries do not cover the design's exact
variant. If the primitive is genuinely reusable across apps, it belongs in a publishable
design-system package built with the companion `/storybook-ui` prompt, not in this repo.

Use this pattern for custom primitives (shadcn-style, no Radix required):

```tsx
// src/components/ui/Card.tsx
import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
    ({ className, ...props }, ref) => (
        <div ref={ref} className={cn('rounded-lg border border-[var(--border-default)]', className)} {...props} />
    )
);
Card.displayName = 'Card';
```

#### 3c. Tailwind token extensions

Add only the tokens the design requires. Use CSS variable references with a fallback so
tokens work even when the variable is not set:

```javascript
// tailwind.config.js, theme.extend additions
colors: {
    brand:   'var(--color-brand, #0891b2)',
    danger:  'var(--color-danger, #dc2626)',
},
borderRadius: {
    card: 'var(--rounded-lg, 8px)',
},
```

#### 3d. Theme-Aware Styling: Light & Dark Mode Implementation

**If the user provided separate Figma URLs for light and dark designs**, implement theme support as follows:

1. **Capture color differences from Step 1 (item k)**
   - Document every color that differs between light and dark variants
   - Example: `bg-white` (light) vs `bg-slate-950` (dark); `text-slate-900` (light) vs `text-slate-50` (dark)

2. **Use Tailwind's `dark:` prefix for theme-aware classes**
   - Apply Tailwind's dark mode modifier to any color/shadow/opacity that changes:
   ```tsx
   <div className="bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50">
       Content that adapts to theme
   </div>
   ```

3. **Use CSS variables for platform tokens**
   - `@gradera/platform-sdk/shell/styles.css` defines CSS variables that respond to the active theme in **both** render modes
   - Use these in preference to hardcoded hex values when possible:
   ```tsx
   <div className="bg-[var(--bg-default)] text-[var(--text-primary)]">
       Platform-themed content
   </div>
   ```

4. **Add theme-specific tokens to `tailwind.config.js`** (only if custom design colors are required)
   - Define colors that support both light and dark schemes via CSS variables with fallbacks:
   ```javascript
   // tailwind.config.js
   extend: {
       colors: {
           // Light / dark-aware via CSS variables (set by shell ThemeProvider)
           surface:     'var(--surface-light, #ffffff) / <alpha-value>',
           'surface-dark': 'var(--surface-dark, #1e1e1e) / <alpha-value>',
           
           // Or use Tailwind's built-in dark mode + arbitrary values
           // then apply via: bg-white dark:bg-slate-950
       },
   }
   ```

5. **Validate color contrast (WCAG Accessibility Requirement)**
   - **WCAG AA Minimum** (industry standard):
     - Normal text (< 18px): 4.5:1 contrast ratio
     - Large text (18px+ or 14px+ bold): 3:1 contrast ratio
     - UI components (borders, icons): 3:1 contrast ratio
   - **WCAG AAA Enhanced** (recommended for healthcare, government):
     - Normal text: 7:1 contrast ratio
     - Large text: 4.5:1 contrast ratio
   - **Check BOTH light and dark theme variants independently**: a color pair that passes in light mode may fail in dark mode
   - **Tools to validate**:
     - [WebAIM Contrast Checker](https://webaim.org/resources/contrastchecker/), manual hex color testing
     - [axe DevTools](https://www.deque.com/axe/devtools/), browser extension with visual overlay
     - [Contrast Ratio](https://contrast-ratio.com/), real-time ratio calculator
     - Build automation: `npm install --save-dev wcag-contrast` for CI/CD validation
   - **Example validation flow**:
     ```typescript
     // Validate contrast in tests using axe-core
     import { axe } from 'vitest-axe';
     
     it('meets WCAG AA contrast in light mode', async () => {
       const { container } = render(<Component />, { wrapper: LightTheme });
       const results = await axe(container);
       expect(results).toHaveNoViolations();
     });
     
     it('meets WCAG AA contrast in dark mode', async () => {
       const { container } = render(<Component />, { wrapper: DarkTheme });
       const results = await axe(container);
       expect(results).toHaveNoViolations();
     });
     ```
   - **Common failures to check**:
     - Text on colored backgrounds (especially light grays on white or dark grays on black)
     - Icon colors (if not using `currentColor`, check against background)
     - Placeholder text (often gray, must meet 3:1 minimum with background)
     - Disabled state text (if grayed out, must still meet ratios)
     - Focus indicators (outline color must contrast with background)

6. **Test both themes during development**
   - Use the shell's theme switcher in dev mode to verify light and dark rendering
   - Run tests with both themes (or use color-aware snapshot testing)
   - If only ONE Figma URL was provided, the implementation should still gracefully adapt to both themes using:
     - Tailwind's `dark:` prefix for default theme reversal
     - Platform CSS variables that the shell provides automatically

---

### 20.4 Step 4: Verify Font Loading

The platform base font is provided by `@gradera/platform-sdk/shell/styles.css`, imported by
`src/layout/AppLayout.tsx` (standalone) and by `src/Console.tsx`
(embedded). Before adding any font, check `index.html` and `src/index.css`:

> **`index.html` is standalone-only.** A `<link>` added there is invisible when the app runs
> inside the shell (§11.4). If the font must be present in both modes, declare it with
> `@font-face` in `src/index.css` so it travels with the bundle.

- If the Figma design uses **Inter** or **Geist**: these are already loaded by the shell.
  Do not add a duplicate `<link>`.
- If the design uses a different font, add it to `index.html` (for standalone dev only):

```html
<!-- index.html, add inside <head> -->
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap"
  rel="stylesheet"
/>
```

And in `src/index.css` (do **not** add `@tailwind base`: the shell already provides it):

```css
/* src/index.css, add after @tailwind components */
:root {
    --font-family-body: 'Poppins', 'Geist', sans-serif;
}
```

---

### 20.5 Step 5: Acquire SVG Icon Data  ⛔ FAIL FAST (if design uses icons)

Identify all icons from Step 1 (item h). For each icon:

#### Strategy A: lucide-react (installed in phistudio and available in the platform)

```
1. Locate the icon in the CJS bundle:
   grep in node_modules/lucide-react/dist/cjs/lucide-react.js
   for: createLucideIcon("<IconName>"

2. Read the surrounding lines to copy the full __iconNode array:
   [["path", { d: "…" }], ["circle", { cx: … }], …]

3. Known canonical renames:
   CheckCircle  → CircleCheckBig
   CheckCircle2 → CircleCheck
```

Stop and report if:
- lucide-react is in `package.json` but its bundle does not exist → run `pnpm install` first
- An icon cannot be found after trying canonical renames → ask the user for an alternative
- Extracted path data is an empty array `[]`

Normalise all color references extracted from the bundle:
```
fill="var(--fill-0, #xxxxxx)"    → fill="currentColor"
stroke="var(--stroke-0, #xxxxx)" → stroke="currentColor"
```

#### Strategy B: Custom Figma SVG exports only (no icon library)

Skip to Step 6 and use the Figma asset URLs to obtain the SVG markup, then save locally.

---

### 20.6 Step 6: Create the Inline-SVG Icon Component (if icons are used)

Create `src/components/icons/<ComponentName>Icons.tsx` with one named export per icon:

```tsx
// src/components/icons/FeatureIcons.tsx
import type { SVGProps } from 'react';

// Source: lucide-react@0.577.0 __iconNode$42
export function IconInfo(props: SVGProps<SVGSVGElement>) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={props.strokeWidth ?? 1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            {...props}
        >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
        </svg>
    );
}
```

Rules:
- Accept `SVGProps<SVGSVGElement>`: all SVG attributes (including `aria-*`) are passable
- Set `strokeWidth` via `props.strokeWidth ?? <default>`: never hardcode
- Do NOT import `lucide-react`: all paths are inlined
- Size icons via a `className` on the wrapper, not via `width`/`height` attributes

---

### 20.7 Step 7: Implement the Component(s)  ⛔ FAIL FAST

Before writing any component, confirm **all** of the following are known from Step 1.
If any is missing, STOP and report, do not substitute guesses:

- ✓ Exact width and height for every distinct element
- ✓ All padding and gap values (per side if asymmetric)
- ✓ All colors (background, text, border, icon)
- ✓ All font sizes, weights, and line-heights
- ✓ Border radius and shadow specs

#### Implementation rules

| Rule | Detail |
|---|---|
| **Pixel-perfect** | Use exact `px` values from Figma for every dimension |
| **Fixed-width elements** | Set `w-[Xpx]` **and** `min-w-[Xpx]` **and** `shrink-0` |
| **Fixed-height elements** | Set `h-[Xpx]` exactly |
| **Colors** | Use `text-[#hex]` / `bg-[#hex]` arbitrary Tailwind values matching Figma exactly |
| **Border** | `border border-[#xxxxxx]` with the exact Figma hex |
| **Shadow** | Full arbitrary shadow: `shadow-[0px_1px_3px_0px_rgba(0,0,0,0.10)]` |
| **Font** | Add `font-sans` on root elements; all text from `useTranslations` (§8) |
| **Icons** | Use inline-SVG components from Step 6, sized via `size-[Xpx]` className |
| **No `src/` aliases** | Use relative imports unless tsconfig "paths" explicitly maps an alias |
| **No hardcoded UI text** | All user-visible strings must come from `useTranslations` (see §8.5) |
| **No `lucide-react` import** | Icons are inlined from Step 6 |

#### Component structure: infer from the Figma design

| Design pattern | Structure to create |
|---|---|
| Repeating items (cards, rows, list items) | Base component with props + pre-configured variant wrappers |
| Single unique layout | One component with props interface for every variable part |
| Multiple related sections | One component per section + parent layout component |

#### Layout patterns

```tsx
// Horizontal row of fixed-width items (metric cards, tab bars):
// Inner: min-w-max prevents wrapping; outer: overflow-x-auto enables scroll
<div className="overflow-x-auto">
    <div className="flex min-w-max items-start gap-[Xpx]">
        {items.map(item => <MyCard key={item.id} {...item} />)}
    </div>
</div>

// Vertical stack:
<div className="flex flex-col gap-[Xpx]">…</div>

// Responsive grid:
<div className="grid grid-cols-[repeat(auto-fill,minmax(Xpx,1fr))] gap-[Xpx]">…</div>
```

---

### 20.8 Step 8: Wire Localization  ⚠️ MANDATORY

Every string rendered to the user in the new component must go through `useTranslations`.
Follow the full process from §8.0, do not skip even for "simple" components.

Checklist for this step:
- Add all new visible-text keys to `public/locales/en/traceboard.json`
- Add the same keys (translated) to `public/locales/es/traceboard.json`, in the
  same commit
- If you introduced a NEW domain, import its files in both `App.tsx` (`SEED_MESSAGES` +
  `CATALOGS`) and `src/Console.tsx` (`CATALOGS`), and add it to both
  `domains` props
- Use `t('key')` from `const t = useTranslations(I18N_DOMAIN)` for every text element,
  including `aria-label`, `alt`, `title` and placeholders (§8.5)
- Assert against the **key** in tests, because the i18n mock returns the key (§8.7, §20.10)

---

### 20.9 Step 9: Wire into the App Routes

- Import and render the new component in the relevant `src/pages/` page, or create a new page
- **If you created a new page, register it in BOTH route tables**: `src/routes/browserRouter.tsx`
  (standalone, as a child of the `AppLayout` route) and `src/routes/index.tsx`
  (`EmbeddedRoutes`). A page in only one table works in exactly one render mode and looks
  fine locally (**SPA-A**, §7.3)
- **If the page needs a sidebar entry**, add it in all four places: `src/navigation.ts`
  `NAV_ITEMS`, `src/layout/navIcons.tsx` `NAV_ICONS`, and both locale catalogs (§4.5)
- Keep the `'*'` catch-all last in both tables
- Wrap horizontal-scroll groups in `overflow-x-auto` at the page level
- Ensure at least one element with stable, readable text exists so existing text queries
  continue to pass
- Verify the page in **both** modes before moving on (§14.5)

---

### 20.10 Step 10: Write 100% Unit Tests  ⛔ FAIL FAST

**Every component created in Step 7 must have a co-located test file achieving 100 % coverage** across lines, functions, branches, and statements before the task is considered complete.

#### Test file location

```
src/components/__tests__/MyComponent.test.tsx   ← component test
src/pages/MyPage.test.tsx                       ← page test (co-located)
```

#### Required mock block (place at the top of every test file)

```tsx
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router';

// ── Mocks ─────────────────────────────────────────────────────────────────────
// The mock returns the KEY, assertions are written against keys, not prose (§8.7)
vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => (key: string) => key,
    useLocale: () => ({ locale: 'en', setLocale: vi.fn() }),
    MicroAppNamespaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    LocalizationProvider:      ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@gradera/platform-sdk/shell', () => ({
    ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    ShellLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    mapShellNavGroupsToSidebar: (groups: unknown) => groups,
}));

vi.mock('@gradera/platform-sdk/shell/styles.css', () => ({}));

// If the component reads the ShellApi
vi.mock('../shell-api', () => ({
    useShellApi: () => ({
        theme: 'light',
        setTheme: vi.fn(),
        navigate: vi.fn(),
        profile: { name: 'Ada Lovelace', email: 'ada@example.com' },
        registerNavGroups: vi.fn(),
        setNotificationCount: vi.fn(),
    }),
}));

// If the component fetches data, mock the RESOURCE HOOK, not fetch (§13.3).
// There is no socket.io-client in this template, nothing to mock for transport.
vi.mock('../api/orders', () => ({
    useOrders: () => ({ data: [{ id: 'a1' }], isLoading: false, error: null }),
}));
```

#### State coverage checklist: test every Figma state

Every Figma component state must have at least one test case:

| Figma state | What to assert |
|---|---|
| Default / loaded | All key content is visible; primary data values appear |
| Loading / skeleton | Loading indicator present; data content absent |
| Empty | Empty-state message or illustration renders |
| Error | Error message visible; retry button accessible (if present) |
| Hover | Interactive element responds to `userEvent.hover` |
| Disabled | Button has `disabled` attribute; click fires no handler |
| Selected / active | Correct ARIA or CSS class on the selected item |
| Partial data | No crash when optional fields are absent |

#### 100% coverage iteration protocol

After writing tests, run the coverage report and iterate until every threshold passes:

```bash
pnpm test:coverage
```

The text reporter prints a table showing uncovered lines. For each uncovered line:

1. Identify which state or code branch is not exercised
2. Add a test that reaches that branch
3. Re-run `pnpm test:coverage` and verify the threshold row shows 100 %

**When a branch is genuinely untestable** (defensive `never` cast, environment guard), suppress it with an inline comment and a justification, use sparingly:

```typescript
/* v8 ignore next, 'system' theme is always resolved by ThemeProvider before components read it */
default: return 'light';
```

#### Canonical test patterns

```tsx
// ── Default state ─────────────────────────────────────────────────────────────
it('renders the component title', () => {
    render(
        <MemoryRouter>
            <MyComponent data={mockData} status="loaded" />
        </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My Component Title');
});

// ── Loading state ─────────────────────────────────────────────────────────────
it('shows loading indicator when status is loading', () => {
    render(<MemoryRouter><MyComponent data={undefined} status="loading" /></MemoryRouter>);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
});

// ── Empty state ───────────────────────────────────────────────────────────────
it('shows empty state when data array is empty', () => {
    render(<MemoryRouter><MyComponent data={[]} status="loaded" /></MemoryRouter>);
    expect(screen.getByText('No items yet')).toBeInTheDocument();
});

// ── Error state ───────────────────────────────────────────────────────────────
it('shows error message and retry button on error', async () => {
    const onRetry = vi.fn();
    render(<MemoryRouter><MyComponent data={undefined} status="error" onRetry={onRetry} /></MemoryRouter>);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledOnce();
});

// ── Disabled state ────────────────────────────────────────────────────────────
it('does not call handler when action button is disabled', async () => {
    const onAction = vi.fn();
    render(<MemoryRouter><MyComponent data={mockData} status="loaded" disabled onAction={onAction} /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: /action/i }));
    expect(onAction).not.toHaveBeenCalled();
});

// ── Partial data ──────────────────────────────────────────────────────────────
it('renders without crashing when optional fields are absent', () => {
    const minimal = { id: '1' }; // no optional fields
    expect(() => render(<MemoryRouter><MyComponent data={minimal} status="loaded" /></MemoryRouter>)).not.toThrow();
});
```

#### Theme Testing (Light & Dark Mode): if separate Figma URLs were provided

If the component was designed with separate light and dark variants, verify both themes render correctly:

```tsx
// ── Theme variants ────────────────────────────────────────────────────────────
describe('Theme variants', () => {
    // Mock the shell's theme context to test both variants
    const renderInTheme = (component: React.ReactNode, theme: 'light' | 'dark') => {
        const wrapper = ({ children }: { children: React.ReactNode }) => (
            <div data-theme={theme} className={theme === 'dark' ? 'dark' : ''}>
                {children}
            </div>
        );
        return render(component, { wrapper });
    };

    it('renders correctly in light mode', () => {
        renderInTheme(
            <MemoryRouter>
                <MyComponent data={mockData} status="loaded" />
            </MemoryRouter>,
            'light'
        );
        // Check that light-mode classes are applied
        const container = screen.getByRole('heading').closest('div');
        expect(container).toHaveClass('bg-white'); // light variant
    });

    it('renders correctly in dark mode', () => {
        renderInTheme(
            <MemoryRouter>
                <MyComponent data={mockData} status="loaded" />
            </MemoryRouter>,
            'dark'
        );
        // Check that dark-mode classes are applied
        const container = screen.getByRole('heading').closest('div');
        expect(container).toHaveClass('dark:bg-slate-950'); // dark variant
    });

    it('toggles theme without breaking layout', async () => {
        const { rerender } = renderInTheme(
            <MemoryRouter>
                <MyComponent data={mockData} status="loaded" />
            </MemoryRouter>,
            'light'
        );
        
        // Switch to dark theme
        rerender(
            <div data-theme="dark" className="dark">
                <MemoryRouter>
                    <MyComponent data={mockData} status="loaded" />
                </MemoryRouter>
            </div>
        );
        
        // Component should still be accessible and rendered
        expect(screen.getByRole('heading')).toBeInTheDocument();
    });
});
```

**Theme testing checklist:**
- ✓ Light mode rendering: all light-variant colors visible and readable
- ✓ Dark mode rendering: all dark-variant colors visible and readable
- ✓ **WCAG AA color contrast: both light and dark variants meet 4.5:1 (normal text) / 3:1 (large text, UI)**
- ✓ **Contrast validated with WebAIM or axe DevTools**: not visual inspection alone
- ✓ Icons appear correctly in both themes (check color inheritance via `currentColor`)
- ✓ Shadows and borders render correctly in both themes (if design provided variants)
- ✓ Text on colored backgrounds maintains contrast in both themes
- ✓ Placeholder text, disabled states meet contrast minimums
- ✓ Focus indicators (outline/ring) have sufficient contrast

---

### 20.11 Step 11: Validate  ⛔ REQUIRED, fix all failures before finishing

Run in this exact order. Fix each failure before running the next command.

```bash
# 1. Type-check: 0 errors required; do not use `any` to silence errors
pnpm typecheck

# 2. Lint: 0 warnings required
pnpm lint

# 3. Full coverage: all thresholds must reach 100% on the files you touched
pnpm test:coverage

# 4. Production build: must succeed; catches MF/asset issues typecheck cannot
pnpm build

# 5. Render in BOTH modes (§14.5)
#    standalone → http://localhost:3100
#    embedded   → http://localhost:9000/traceboard
pnpm dev
```

**Common failures to fix proactively:**

| Failure | Fix |
|---|---|
| `src/…` import path without a tsconfig alias | Change to a relative path |
| Unused `import * as React` in React 19 + react-jsx mode | Remove it |
| SVG `fill="var(--fill-0, #xxxxxx)"` not normalised | Replace with `fill="currentColor"` |
| `shrink-0` or `min-w-[Xpx]` missing on fixed-width elements | Add both |
| `verbatimModuleSyntax` violation, value import used as type | Change to `import type` |
| Uncovered branch in coverage report | Add test case (see §20.10 iteration protocol) |
| Component renders standalone but not in the shell | The page is missing from `src/routes/index.tsx` (**SPA-A**, §7.3) |
| Sidebar item shows a raw key like `nav.orders` | The key is missing from a locale catalog, or `useTranslations` was called above `MicroAppNamespaceProvider` (§5.3) |
| Sidebar item shows the default `LayoutGrid` icon | The `iconName` is not in `src/layout/navIcons.tsx` (§4.5) |
| `Missing "./shell/styles" specifier` in a test | A blanket `/\.css$/` alias was added to `vitest.config.ts`: use the exact-path alias (§13.1) |

Do NOT declare the task complete with any typecheck error, lint warning, or coverage gap outstanding.

---

### 20.12 Component Pre-flight Checklist (Figma workflow)

Before committing or handing off a Figma-derived component:

**Design fidelity**
- [ ] Every dimension (width, height, padding, gap) matches Figma exactly, no approximations
- [ ] Colors match Figma hex values exactly (`text-[#hex]`, `bg-[#hex]`)
- [ ] Border radius and box-shadow match the Figma spec
- [ ] Font size, weight, and line-height match Figma typography
- [ ] Fixed-width elements have `w-[Xpx]` + `min-w-[Xpx]` + `shrink-0`
- [ ] Horizontal-scroll containers have `overflow-x-auto` wrapping `min-w-max` children

**Platform compliance**
- [ ] `src/index.css` still has all three `@tailwind` directives (standalone owns the document, §11.3)
- [ ] No `lucide-react` import, icons are inlined from the local icon component
- [ ] No `src/…` import paths unless tsconfig aliases are confirmed
- [ ] All user-visible text uses `t('key')` from `useTranslations(I18N_DOMAIN)`: no
      hardcoded strings, and no `{ t }` destructuring (§8.5)

**Localization**
- [ ] All text keys added to `public/locales/en/traceboard.json`
- [ ] All text keys added to `public/locales/es/traceboard.json` with Spanish values
- [ ] Any NEW locale file is imported in both `App.tsx` (`SEED_MESSAGES` + `CATALOGS`) and
      `Console.tsx` (`CATALOGS`), and listed in both `domains` props

**Testing**
- [ ] Co-located test file exists for every new component
- [ ] `@gradera/platform-sdk/i18n`, `@gradera/platform-sdk/shell` and the SDK stylesheet mocked at the top of every test file
- [ ] Every Figma state (default, loading, empty, error, disabled, partial) has at least one test
- [ ] `pnpm test:coverage` passes with 100 % on lines, functions, branches, and statements
- [ ] `pnpm typecheck` passes with 0 errors
- [ ] `pnpm lint` passes with 0 warnings

**Theme support** (if separate light & dark Figma URLs were provided)
- [ ] Light and dark color values captured separately from Figma designs
- [ ] All theme-aware colors use `dark:` Tailwind prefix or CSS variables
- [ ] Component renders correctly in light mode (verify via the theme toggle in BOTH modes)
- [ ] Component renders correctly in dark mode (verify via the theme toggle in BOTH modes)
- [ ] Icons use `currentColor` so they inherit text color in both themes
- [ ] Shadows and borders render correctly in both themes
- [ ] No hardcoded colors that ignore theme context (all colors should be theme-aware)
- [ ] Theme-specific test cases verify light and dark rendering
- [ ] Color contrast remains accessible in both light and dark modes

**Accessibility**
- [ ] Semantic HTML used (h1, h2, button, nav, main, section vs generic div/span)
- [ ] ARIA labels present on icon buttons (`aria-label="Close"` for close icons)
- [ ] ARIA landmarks used (main, nav, section with aria-label, form)
- [ ] Color not used alone to convey meaning (error status also uses icon or text)
- [ ] Text color contrast meets WCAG AA minimum (4.5:1 normal text, 3:1 large text)
- [ ] Keyboard navigation works: Tab, Shift+Tab, Enter, Space, Arrow keys as appropriate
- [ ] Focus visible: focused elements have clear visual indicator (outline or ring)
- [ ] Form fields have associated labels or aria-labels
- [ ] Error messages visible and associated with form fields (aria-describedby or aria-invalid)
- [ ] Loading and status states use role="status" or role="alert" for screen readers
- [ ] Tested with keyboard only (no mouse), all functionality accessible
- [ ] Tested with NVDA (Windows) or VoiceOver (Mac), component usable without vision

---

## 13.5A. ARIA & Semantic HTML Implementation

Accessibility is not a separate pass at the end. Every rule here has a test in §13.5's state
checklist, and querying by role in `@testing-library/react` (§13.3) asserts the accessibility
tree at the same time as the render, a component that is hard to query by role is usually a
component that is hard to use with a screen reader.

Two patterns from the shipped skeleton are worth reading before this section, because they
are the house style: `src/layout/LoadingSpinner.tsx` (`role="status"` + `aria-live="polite"`,
with the visual spinner `aria-hidden`) and `src/pages/SettingsPage.tsx` (`<fieldset>` +
`<legend>` groups with `aria-pressed` toggle state).

### When to Use Semantic HTML (Always First Choice)

Use native semantic elements before ARIA. They provide accessibility automatically:

```typescript
// ✅ Good: semantic HTML
<button onClick={handleClose}>Close</button>
<nav><a href="/dashboard">Dashboard</a></nav>
<main><h1>Page Title</h1></main>
<section aria-label="User Information"><h2>Profile</h2></section>
<article><h2>Blog Post</h2></article>
<form><label htmlFor="email">Email</label><input id="email" /></form>

// ❌ Avoid: div with role instead of semantic HTML
<div role="button" onClick={handleClose}>Close</div>
<div role="navigation"><div className="link">Dashboard</div></div>
<div role="main"><div className="title">Page Title</div></div>
```

### Key Semantic Elements in SPA Patterns

| Element | Purpose | When to use | ARIA supplement |
|---------|---------|------------|-----------------|
| `<button>` | Interactive action | Clickable things | `aria-pressed` if toggle, `aria-expanded` if menu |
| `<a>` | Navigation link | Links to routes or URLs | None (semantic alone) |
| `<main>` | Primary content | Wraps main app content | None (once per page) |
| `<nav>` | Navigation section | Menu, breadcrumbs, sidebar | `aria-label` if multiple navs on page |
| `<header>` | Page/section header | Top of page or section | None (semantic alone) |
| `<footer>` | Page/section footer | Bottom of page or section | None (semantic alone) |
| `<section>` | Thematic grouping | Groups related content | **Required: `aria-label` or `<h2>` child** |
| `<article>` | Self-contained content | Blog post, card, widget | None if has `<h2>` heading |
| `<form>` | Data input group | Login, search, filter form | None (semantic alone) |
| `<label>` | Form field label | Associates text with input | **Required: `htmlFor` linked to input `id`** |
| `<fieldset>` | Form field group | Radio buttons, checkboxes | **`<legend>` for group label** |
| `<input>` | User text input | Text, email, number, date | `aria-label` if no visible label |
| `<select>` | Dropdown list | Option selection | None (semantic alone) |
| `<textarea>` | Multi-line input | Long text input | `aria-label` if no visible label |
| `<h1>` through `<h6>` | Heading hierarchy | Section titles | None (semantic alone) |
| `<ul>`, `<ol>`, `<li>` | Lists | Navigation, options, bullet points | None (semantic alone) |
| `<table>` | Tabular data | Data tables (NOT layout) | `aria-label` for table summary |
| `<th>` | Table header | Column/row headers | `scope="col"` or `scope="row"` |

### Common ARIA Attributes

**aria-label**: Provides accessible name when visible text is missing (ICON BUTTONS):
```typescript
// ❌ Bad: icon button with no accessible name
<button><X /></button>  // Screen reader says "button" (no label)

// ✅ Good: icon button with aria-label
<button aria-label="Close dialog"><X /></button>  // SR: "Close dialog, button"

// ✅ Good alternative: visible text (preferred if space allows)
<button>Close</button>
```

**aria-describedby**: Links element to description (ERROR MESSAGES, HELPER TEXT):
```typescript
// Form field with error message
<div>
  <label htmlFor="email">Email address</label>
  <input 
    id="email" 
    type="email" 
    aria-invalid="true"
    aria-describedby="email-error"
  />
  <span id="email-error">Invalid email format</span>
</div>

// Equivalent to reading: "Email address, invalid, text input. Invalid email format."
```

**aria-live**: Announces dynamic content changes to screen readers (LOADING, STATUS UPDATES):
```typescript
// ✅ Polite announcement (doesn't interrupt current screen reader speech)
<div aria-live="polite" aria-atomic="true">
  {isLoading ? 'Loading data...' : `Loaded ${itemCount} items`}
</div>

// ✅ Assertive announcement (interrupts for important alerts)
<div aria-live="assertive" role="alert">
  {error && `Error: ${error}`}
</div>
```

**aria-hidden**: Hides decorative elements from screen readers:
```typescript
// ❌ Bad: decorative icons read aloud
<WarningIcon /> Warning: Check your connection

// ✅ Good: aria-hidden on decorative icon
<WarningIcon aria-hidden="true" /> Warning: Check your connection

// Screen reader only hears: "Warning: Check your connection" (icon skipped)
```

**aria-expanded, aria-selected, aria-pressed**: Toggle/selection states:
```typescript
// Menu button that toggles a dropdown
const [isOpen, setIsOpen] = useState(false);
<button aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
  Menu
</button>

// Tab with selected state
<button 
  role="tab" 
  aria-selected={activeTab === 'overview'} 
  onClick={() => setActiveTab('overview')}
>
  Overview
</button>

// Toggle button (on/off)
<button 
  aria-pressed={isDarkMode} 
  onClick={toggleDarkMode}
>
  Dark Mode {isDarkMode ? 'On' : 'Off'}
</button>
```

**aria-invalid, aria-required**: Form field states:
```typescript
<input 
  type="email"
  aria-label="Email address"
  aria-required="true"
  aria-invalid={hasError}
  aria-describedby={hasError ? 'error-msg' : undefined}
/>
{hasError && <span id="error-msg">Invalid email</span>}
```

### Role Attributes (Use Sparingly)

Most roles should come from semantic HTML, but these are common in interactive components:

```typescript
// Status messages and alerts
<div role="status">Operation completed successfully</div>
<div role="alert">Critical error occurred</div>

// Tabs and tab panels
<div role="tablist">
  <button role="tab" aria-selected={true} aria-controls="panel-1">Tab 1</button>
  <button role="tab" aria-selected={false} aria-controls="panel-2">Tab 2</button>
</div>
<div role="tabpanel" id="panel-1">Tab 1 content</div>

// Dialogs and modals
<div role="dialog" aria-labelledby="dialog-title" aria-modal="true">
  <h2 id="dialog-title">Confirm Delete</h2>
  <p>Are you sure?</p>
  <button>Cancel</button> <button>Delete</button>
</div>

// Search regions
<div role="search"><input type="text" placeholder="Search..." /></div>

// Tooltips
<div role="tooltip" id="tooltip-1">This is a helpful tip</div>
<button aria-describedby="tooltip-1">Help</button>
```

### Heading Hierarchy (One h1 Per Page)

```typescript
// ✅ Correct hierarchy (one h1, logical nesting)
<main>
  <h1>Dashboard</h1>
  
  <section>
    <h2>Quick Stats</h2>
    <p>Overview metrics</p>
  </section>
  
  <section>
    <h2>Recent Activity</h2>
    <h3>Today</h3>
    <p>Activities from today</p>
    <h3>Yesterday</h3>
    <p>Activities from yesterday</p>
  </section>
</main>

// ❌ Wrong: multiple h1, skipped levels (h1 → h3)
<main>
  <h1>Dashboard</h1>
  <h1>Another Section</h1>  // Wrong: only one h1 per page
  <h3>Stats</h3>           // Wrong: skipped h2
</main>
```

### Lists (Semantics Matter)

```typescript
// ✅ Navigation list
<nav>
  <ul>
    <li><a href="/dashboard">Dashboard</a></li>
    <li><a href="/settings">Settings</a></li>
  </ul>
</nav>

// ✅ Steps (ordered list)
<ol>
  <li>Step 1: Create account</li>
  <li>Step 2: Verify email</li>
  <li>Step 3: Set profile</li>
</ol>

// ✅ Unordered list of items
<ul>
  <li>Item 1</li>
  <li>Item 2</li>
</ul>

// ❌ Wrong: list-like items without semantic tags
<div>Item 1</div>
<div>Item 2</div>
```

### Table Accessibility

```typescript
// ✅ Accessible data table
<table>
  <caption>Monthly Sales by Region</caption>
  <thead>
    <tr>
      <th scope="col">Region</th>
      <th scope="col">Sales</th>
      <th scope="col">Growth</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>North</td>
      <td>$100,000</td>
      <td>+15%</td>
    </tr>
  </tbody>
</table>

// ❌ Wrong: no headers, no scope
<table>
  <tr><td>Region</td><td>Sales</td></tr>
  <tr><td>North</td><td>$100,000</td></tr>
</table>
```

### Common Mistakes to Avoid

| ❌ Mistake | ✅ Fix | Why |
|-----------|--------|-----|
| Icon button with no label | Add `aria-label="Action name"` | SR users need to know button purpose |
| Color-only error indicator | Add error text + icon | Color-blind users can't see red-only errors |
| `<div role="button">` | Use `<button>` | Native semantics work better |
| No form labels | Add `<label htmlFor="id">` or `aria-label` | SR users need field context |
| Hiding errors with `display: none` | Use `aria-hidden="true"` or keep visible | Display:none hides from SR too |
| Focus outline removed (`outline: none`) | Replace with custom outline/ring | Users need visible focus indicator |
| Auto-playing audio/video | Let user start playback | Startles SR users |
| Text in images | Use OCR or add `aria-label` | SR can't read image text |
| Decorative images with alt text | Remove alt or use `alt=""` | Don't clutter SR output |
| Infinite scroll | Provide pagination or "Load More" button | SR users can't reach end of list |

### Testing Checklist

- [ ] Semantic elements used instead of div+role (except where necessary)
- [ ] Button labels visible or provided via `aria-label`
- [ ] Form fields have labels (`<label>` or `aria-label`)
- [ ] Error messages associated with fields (`aria-describedby` or visible)
- [ ] Heading hierarchy correct (one h1, no skipped levels)
- [ ] Lists use `<ul>`/`<ol>`/`<li>` semantics
- [ ] Tables have headers with `scope="col"` or `scope="row"`
- [ ] Dynamic content uses `aria-live` regions (status, alerts)
- [ ] Focus visible on all interactive elements
- [ ] Keyboard navigation works (Tab, Shift+Tab, Enter, Space, arrows)
- [ ] Tested with NVDA or VoiceOver (screen reader)

---

## 13.5B. Keyboard Navigation & Focus Management

### Required Keyboard Support

Every interactive element must work with keyboard:

```typescript
// ✅ Button (works with Space, Enter, Tab)
<button onClick={handleAction}>Click me</button>

// ✅ Link (works with Enter, Tab)
<a href="/page">Navigate</a>

// ✅ Form input (works with Tab, type characters)
<input type="text" placeholder="Enter text" />

// ❌ Div with click handler (keyboard doesn't work without JS)
<div onClick={handleAction}>Click me</div>  // No keyboard support
```

### Focus Management

**Focus order (Tab key):**
```typescript
// ✅ Natural Tab order (left-to-right, top-to-bottom)
<div>
  <button>Button 1</button>
  <button>Button 2</button>
  <button>Button 3</button>
</div>

// ⚠️  Using tabIndex (avoid if possible)
<div>
  <button tabIndex={0}>Button 1</button>
  <input tabIndex={1} />
  <button tabIndex={2}>Button 2</button>
</div>

// ❌ Wrong: jumbled Tab order with arbitrary tabIndex values
<div>
  <button tabIndex={5}>Button 1</button>
  <input tabIndex={2} />  // Jumps backward
  <button tabIndex={1}>Button 2</button>  // Goes to this next
</div>
```

**Skip links** (let users jump over repetitive navigation):
```typescript
// ✅ Skip link at top of page (visible on focus)
<a href="#main-content" className="skip-link">
  Skip to main content
</a>

<nav>Logo, menu, search...</nav>

<main id="main-content">
  {/* Page content starts here */}
</main>

// CSS for skip link (hidden by default, visible on focus)
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  background: #000;
  color: #fff;
  padding: 8px;
  text-decoration: none;
}

.skip-link:focus {
  top: 0;  // Becomes visible when focused
}
```

### Modal/Dialog Focus Trapping

When modal opens, focus must stay inside:

```typescript
import { useEffect, useRef } from 'react';

function Modal({ isOpen, onClose }) {
  const modalRef = useRef<HTMLDivElement>(null);
  const firstFocusableRef = useRef<HTMLButtonElement>(null);
  const lastFocusableRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Move focus into modal when it opens
    firstFocusableRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      const focusableElements = modalRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );

      if (!focusableElements || focusableElements.length === 0) return;

      const first = focusableElements[0] as HTMLElement;
      const last = focusableElements[focusableElements.length - 1] as HTMLElement;

      // Trap focus: if pressing Tab on last element, go to first
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h2 id="modal-title">Modal Title</h2>
      <button ref={firstFocusableRef}>First Button</button>
      <input type="text" />
      <button ref={lastFocusableRef} onClick={onClose}>Close</button>
    </div>
  );
}
```

### Arrow Keys (for tabs, menus, selects)

```typescript
// ✅ Tab component with Arrow key navigation
function Tabs() {
  const [activeTab, setActiveTab] = useState(0);
  const tabs = ['Overview', 'Details', 'Settings'];

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab((index + 1) % tabs.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab((index - 1 + tabs.length) % tabs.length);
    }
  };

  return (
    <div role="tablist">
      {tabs.map((tab, i) => (
        <button
          key={i}
          role="tab"
          aria-selected={i === activeTab}
          aria-controls={`panel-${i}`}
          onKeyDown={(e) => handleKeyDown(e, i)}
          onClick={() => setActiveTab(i)}
        >
          {tab}
        </button>
      ))}
      {tabs.map((tab, i) => (
        <div key={i} id={`panel-${i}`} role="tabpanel" hidden={i !== activeTab}>
          {tab} content
        </div>
      ))}
    </div>
  );
}

// ✅ Menu with Up/Down Arrow keys
function Menu() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const items = ['Edit', 'Delete', 'Share', 'Archive'];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((selectedIndex + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((selectedIndex - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelectItem(items[selectedIndex]);
    }
  };

  return (
    <ul role="menu" onKeyDown={handleKeyDown}>
      {items.map((item, i) => (
        <li key={i} role="none">
          <button
            role="menuitem"
            aria-selected={i === selectedIndex}
            onClick={() => handleSelectItem(item)}
          >
            {item}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

### Form Keyboard Support

```typescript
// ✅ Enter key in text input submits form
<form onSubmit={handleSubmit}>
  <input type="text" placeholder="Search..." />
  <button type="submit">Search</button>  // Ctrl+Enter also works
</form>

// ✅ Space/Enter activates checkbox
<label>
  <input type="checkbox" onChange={(e) => setChecked(e.target.checked)} />
  Agree to terms
</label>

// ✅ Arrow keys navigate radio buttons
<fieldset>
  <legend>Choose one</legend>
  <label>
    <input type="radio" name="choice" value="a" />
    Option A
  </label>
  <label>
    <input type="radio" name="choice" value="b" />
    Option B
  </label>
</fieldset>

// ✅ Arrow keys navigate select options
<select onChange={(e) => setSelected(e.target.value)}>
  <option value="">Choose...</option>
  <option value="a">Option A</option>
  <option value="b">Option B</option>
</select>
```

### Visible Focus Indicator

Never remove focus outlines without replacing them:

```css
/* ❌ Bad: removes focus indicator */
button:focus {
  outline: none;  /* NEVER do this alone */
}

/* ✅ Good: replaces outline with custom focus ring */
button:focus {
  outline: 2px solid #0066cc;
  outline-offset: 2px;
}

/* ✅ Or using Tailwind */
<button className="focus:outline-2 focus:outline-blue-600 focus:outline-offset-2">
  Action
</button>

/* ✅ Or using Tailwind ring utility */
<button className="focus:ring-2 focus:ring-blue-600 focus:ring-offset-2">
  Action
</button>
```

### Common Patterns

```typescript
// Close button with Escape key
useEffect(() => {
  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  
  document.addEventListener('keydown', handleEscape);
  return () => document.removeEventListener('keydown', handleEscape);
}, [onClose]);

// Combobox (search input + dropdown list)
function Combobox() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setSelectedIndex(prev => prev + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => Math.max(-1, prev - 1));
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault();
      selectItem(items[selectedIndex]);
      setIsOpen(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  return (
    <div>
      <input
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls="listbox"
        onKeyDown={handleKeyDown}
        onFocus={() => setIsOpen(true)}
      />
      {isOpen && (
        <ul id="listbox" role="listbox">
          {items.map((item, i) => (
            <li key={i} role="option" aria-selected={i === selectedIndex}>
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

### Testing Checklist

- [ ] All interactive elements accessible via Tab key
- [ ] Tab order follows visual left-to-right, top-to-bottom flow
- [ ] Focus indicator always visible (outline or ring)
- [ ] Buttons work with Space and Enter keys
- [ ] Form inputs work with Tab and type
- [ ] Menus support Arrow Up/Down keys
- [ ] Modals trap focus (Tab doesn't leave modal)
- [ ] Escape key closes modals/menus
- [ ] Skip links work (jump over navigation)
- [ ] Tested with keyboard only (no mouse)

---

## Reference: Where Each Pattern Lives in This Repository

Every code block in this document was extracted from a real file in this repository, from
the `platform-global-shell` source tree, or from the `platform-registry` service. When this
document and the source disagree, **the source wins**: open the file.

### This repository

```
Entries and dual-mode wiring
  src/main.tsx                            §4.1  MF async gate, one import, nothing else
  src/bootstrap.tsx                       §4.2  standalone root: ErrorBoundary + Auth0ShellProvider
  src/AuthenticatedApp.tsx                §4.3  profile → ShellApi, token resolver, RouterProvider
  src/App.tsx                             §4.4  standalone providers: Theme + Localization + Query
  src/Console.tsx     §5    THE MF-exposed surface + NavRegistrar

Platform integration
  src/shell-api.ts                        §6.2  ShellApiContext, useShellApi(), createShellApiStub()
  src/navigation.ts                       §7.4  NAV_ITEMS, navHref(), isNavItemActive(), I18N_DOMAIN

Routing
  src/routes/browserRouter.tsx            §7.1  createBrowserRouter + AppLayout (standalone)
  src/routes/index.tsx                    §7.2  EmbeddedRoutes, descendant <Routes>, no layout

Data
  src/api/httpClient.ts                   §9.2  apiFetch, api.*, ApiError, setAccessTokenResolver
  src/api/queryClient.ts                  §9.5  the single QueryClient and its retry policy
  src/api/useApiQuery.ts                  §9.4  useApiQuery / useApiMutation

Chrome and shared UI
  src/layout/AppLayout.tsx                §4.5  ShellLayout (TopBar + Sidebar), standalone only
  src/layout/navIcons.tsx                 §4.5  lucide-react icon name → element map
  src/layout/ErrorBoundary.tsx            §5.5  class boundary, mounted in both entries
  src/layout/LoadingSpinner.tsx           §13.5A role="status" + aria-live="polite"

Pages
  src/pages/HomePage.tsx                  §8.5  the minimal translated page
  src/pages/SettingsPage.tsx              §8.5  useLocale + shellApi.setTheme, fieldset/legend
  src/pages/NotFoundPage.tsx              §7.2  standalone-only (embedded redirects instead)

Types
  src/vite-env.d.ts                       §10.6 every VITE_* value, typed (SPA-F step 4)
  src/types/platform-sdk-auth.d.ts        §12.2 ambient module for the SDK auth sub-path

Build, config and container
  rsbuild.config.ts                       §2.2  MF exposes/shared, source.define, assetPrefix
  package.json                            §3.2  one package, no BFF scripts
  tsconfig.json                           §12.1 strict, moduleResolution: bundler
  tailwind.config.js  postcss.config.js   §11.1 darkMode: ['class'], SDK dist scanning
  src/index.css  index.html               §11.3 three @tailwind directives / standalone shell
  .env.development  .env.production       §10.6 build-time VITE_* values
  Dockerfile                              §10.6 node:24-alpine build → nginx:1.28.3-alpine runtime
  docker/nginx.conf                       §10.5 /health, MF CORS, dual asset prefixes, SPA fallback

Tests
  vitest.config.ts                        §13.1 jsdom, CSS alias, VITE_* defines, thresholds
  vitest.setup.ts                         §13.2 jest-dom, cleanup, matchMedia stub
  test/styleMock.ts                       §13.1 stub for the SDK stylesheet
  src/api/httpClient.test.ts              §13.4 recipe 1, vi.stubGlobal('fetch')
  src/api/useApiQuery.test.tsx            §13.4 recipe 2, renderHook + throwaway QueryClient
  src/api/queryClient.test.ts             §13.4 recipe 3, assert the defaults
  src/shell-api.test.tsx                  §6.3  theme resolution order, context fallback
  src/navigation.test.ts                  §7.4  navHref / isNavItemActive edge cases
  src/routes/browserRouter.test.tsx       §7.6  vi.hoisted + dynamic import
  src/routes/index.test.tsx               §7.6  MemoryRouter + redirect assertion

Deploy and platform registration
  deploy/helm/app/values.yaml             §10.6 env: {} and the "this does nothing" comment
  deploy/helm/app/templates/httproute.yaml      the standalone hostname route
  k8s/traceboard.yaml           plain-manifest alternative to Helm
  catalog-info.yaml                       §14.2 Backstage entry + sos-platform/* annotations
  .github/workflows/ci.yml                      lint → typecheck → test → SonarQube
  .github/workflows/build-deploy.yml      §14.2 build-args (SPA-F) + registry payload
  .github/workflows/sonar-init.yml              one-time SonarQube project bootstrap

Optional (present only when enableReBAC was true at scaffold time)
  src/permissions/fgaClient.ts            §9.7  Permissions API proxy, never OpenFGA directly
  src/permissions/permissionsContext.tsx
  src/permissions/usePermissions.ts
  src/vite-env.d.ts                             REPLACES the base file; adds VITE_PERMISSIONS_API_URL
  policy/traceboard.fga                the OpenFGA authorization model
```

### Companion documents in this repository

| File | Audience | Relationship to this prompt |
|---|---|---|
| `AGENTS.md` | OpenCode, aider, terminal agents | The condensed form of these rules. Keep in sync |
| `.github/copilot-instructions.md` | Copilot in-editor | Full rationale for SPA-A … SPA-J. Keep in sync |
| `.github/agents/spa-developer.agent.md` | a specialist review agent | Feature implementation review |
| `.github/agents/spa-shell-contract-reviewer.agent.md` | a specialist review agent | SPA-A/B/C/D contract review |
| `.github/skills/spa-api-integration/SKILL.md` | task-scoped skill | Adding an endpoint end-to-end |
| `.github/skills/spa-i18n-and-permissions/SKILL.md` | task-scoped skill | Adding strings and permission gates |
| `.github/prompts/storybook-ui.prompt.md` | `/storybook-ui` | Publishable `@gradera/*` design-system packages |

If you change a rule here, mirror it in `AGENTS.md` and `.github/copilot-instructions.md`.
Three documents disagreeing about SPA-A is worse than none of them mentioning it.

### The platform, outside this repository

```
platform-global-shell/apps/shell/src/
  rsbuild.config.ts             MF host config, empty remotes, runtime registration
  AppProviders.tsx              LocalizationProvider + RegistryProvider + router
  App.tsx                       ShellLayout + DynamicRoutes
  router/DynamicRoutes.tsx      activeApps → <Route path="{hostShellRoute}/*">
  mf/RemoteApp.tsx              React.lazy + Suspense wrapper; injects shellApi
  mf/remoteLoader.ts            registerRemotes + loadRemote runtime calls
  registry/RegistryContext.tsx  registry state + client
  registry/client.ts            GET /apps
  registry/types.ts             AppEntry / registry payload types
  shellApi.ts                   the real ShellApi implementation this app receives
  utils/canary.ts               x-mfe-canary cookie → resolveEntryUrl

platform-registry/
  GET    /apps                  public; what the shell reads on boot
  POST   /apps/:name            X-Registry-Key; what this repo's CI calls after a main deploy
  DELETE /apps/:name            X-Registry-Key
```

### When this document is wrong

It will be, eventually. The precedence order:

1. **The source file in this repository.** Open it. Every code block here claims to match one.
2. **`.github/copilot-instructions.md`** for rule rationale.
3. **This document** for the surrounding explanation and workflow.

If you find a genuine mismatch, fix the document in the same PR as the code. A prompt that
describes a file that no longer exists is worse than no prompt, because an agent will follow
it confidently.
