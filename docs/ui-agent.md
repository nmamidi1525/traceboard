# UI Agent

**TraceBoard** composes its pages from a manifest, not from hand-written page
files. `src/app.manifest.json` declares what pages exist and what is on them; everything else,
routes in both render modes, the sidebar, the markup, is derived from it.

That design exists so a natural-language request can build a page **reproducibly**. The
`@ui-composer` Copilot agent edits exactly one file, never writes TSX and never emits a
`className`, so the same request produces the same JSON and therefore byte-identical markup.
`pnpm ui:verify` enforces it in CI.

---

## Why the manifest exists

A page used to be four edits: a component in `src/pages/`, a `NAV_ITEMS` entry, a route in
`src/routes/browserRouter.tsx` and a route in `src/routes/index.tsx`. Miss either route table
and the page exists in exactly one render mode (standalone or embedded) and nothing in CI
noticed. That was rule SPA-A, and it was a rule because it was a recurring bug.

Now there is one array. `src/navigation.ts` reads `pages[]`; both route tables read
`navigation.ts`. Adding a page is one JSON object, and drift between the modes is structurally
impossible rather than merely discouraged.

The second reason is consistency. Every visual decision lives in `src/components/ui/` and
`src/styles/tokens.css`. A manifest block cannot carry a colour, a class or a spacing value,
`additionalProperties: false` throughout the schema means styling is not *rejected*, it is
**unrepresentable**. So generated pages look like hand-built pages, and a restyle is one pull
request against the token file instead of an audit of every page.

| Property | How it is guaranteed |
|---|---|
| One page = one route in **both** modes + one nav entry | `navigation.ts`, `routes/browserRouter.tsx` and `routes/index.tsx` all derive from `pages[]` |
| Generated markup is on-brand | `PageRenderer.tsx` and `blocks.tsx` only instantiate components from `src/components/ui/` |
| The same request regenerates identically | The agent writes JSON in schema property order; `src/manifest/determinism.test.tsx` renders every page four times and diffs the markup strings |
| Nobody bypasses it | `pnpm ui:verify` runs in `.github/workflows/ci.yml` |

---

## File map

```
src/
├── app.manifest.json               # THE source of truth, the only file @ui-composer edits
├── manifest/
│   ├── schema/app.schema.json      # JSON Schema the manifest must satisfy (draft-07)
│   ├── types.ts                    # TypeScript mirror of the schema; exports BLOCK_TYPES
│   ├── PageRenderer.tsx            # page object → React; owns the layout grids
│   ├── blocks.tsx                  # block dispatch, the only place a block becomes React
│   ├── bespokePages.ts             # BESPOKE_PAGES registry, the eject hatch
│   └── determinism.test.tsx        # renders every page 4× and asserts identical markup
├── components/ui/                  # THE design system. All styling lives here
│   ├── Icon.tsx                    # ICON_REGISTRY, every legal iconName
│   ├── Button.tsx  Surface.tsx  PageHeader.tsx  EmptyState.tsx
│   ├── AppCard.tsx CardGrid.tsx    # cardGrid blocks
│   ├── Field.tsx   AppForm.tsx     # form blocks (+ the validators)
│   ├── DataTable.tsx               # table blocks (sorting + paging, both opt-in)
│   └── index.ts                    # the only import surface for pages and blocks
├── styles/tokens.css               # CSS variables, swap this to adopt a design system
├── api/
│   ├── api-catalog.json            # endpoint registry: id → path, method, shape, fields
│   └── apiCatalog.ts               # resolveEndpoint(id), endpointIds(), frozen ENDPOINTS
├── navigation.ts                   # NAV_ITEMS / PAGES, DERIVED from the manifest
└── routes/
    ├── browserRouter.tsx           # standalone route table, DERIVED
    └── index.tsx                   # embedded route table, DERIVED

public/api/*.json                   # HTTP fixtures the catalog points at (no backend in this repo)
scripts/ui-verify.mjs               # the design-system gate, `pnpm ui:verify`
scripts/ui-i18n-sync.mjs            # manifest strings → locale catalogs, `pnpm ui:i18n-sync`
.github/agents/ui-composer.agent.md # the agent definition
.github/skills/ui-{layout,card,form,table}/SKILL.md
```

**Never hand-edit `src/navigation.ts`, `src/routes/browserRouter.tsx` or
`src/routes/index.tsx`.** All three are derived; editing one recreates the drift the manifest
exists to prevent.

### How a page becomes React

```
src/app.manifest.json
  └ navigation.ts        PAGES = manifest.pages
      ├ NAV_ITEMS        = PAGES.filter(p => p.showInNav !== false)
      ├ browserRouter    standalone: one child route per page under AppLayout
      └ EmbeddedRoutes   embedded: the same list as descendant <Route>s
  └ PageRenderer.tsx     page → PageHeader + layout grid + regions
      └ blocks.tsx       block → AppCard / CardGrid / AppForm / DataTable / heading
          └ components/ui  the only source of class names, colour and spacing
              └ styles/tokens.css  the only source of values
```

Bindings resolve through the same data layer as everything else:
`resolveEndpoint(id)` → `useApiQuery` / `useApiMutation` → `src/api/httpClient.ts`. A block never
holds a URL.

---

## Block vocabulary

Authoritative source: `src/manifest/schema/app.schema.json`. These tables are the reference; the
schema is the contract.

### Page

Required: `id`, `route`, `title`, `iconName`, then **either** `layout` **or** `component`
(`oneOf`: never both).

| Field | Req | Rules |
|---|---|---|
| `id` | ✅ | `^[a-z][a-z0-9-]*$`. Also the nav item id. Stable forever, renaming breaks deep links |
| `route` | ✅ | `^/[a-z0-9/-]*$`, app-relative. Exactly one page may be `"/"` |
| `title` | ✅ | Page heading **and** sidebar label. Lifted into the locale catalogs by `pnpm ui:i18n-sync` |
| `description` |, | Sub-heading rendered by `PageHeader` |
| `iconName` | ✅ | Key of `ICON_REGISTRY` in `src/components/ui/Icon.tsx` |
| `showInNav` |, | Defaults `true`. `false` = routable but unlisted |
| `component` |, | Eject hatch; must be a key of `BESPOKE_PAGES` |
| `actions` |, | Header buttons: `id`, `label`, `iconName?`, `variant?`, `href?` |
| `layout` | (| `{ type, regions }`) the composed path |

Write the fields in that order; it is the schema's property order and it keeps regenerated
manifests diff-clean.

### Layout

| `type` | Regions | Grid at `lg`+ | Use for |
|---|---|---|---|
| `stack` | `main` | none, full-width stack | Dashboards, a single table |
| `two-column-60-40` | `left`, `right` | 5 cols: 3 + 2 | Primary content + supporting rail |
| `two-column-50-50` | `left`, `right` | 2 cols: 1 + 1 | Two peers |
| `two-column-70-30` | `left`, `right` | 10 cols: 7 + 3 | Wide content + narrow metadata rail |

`stack` reads **only** `main`; two-column layouts read **only** `left` and `right`. Blocks in a
region the layout does not render are silently dropped, `pnpm ui:verify` catches it. All
two-column layouts collapse to one column below `lg`, `left` first, so put the primary content
there. There are exactly four layouts because `REGION_CLASS` / `GRID_CLASS` are static maps,
Tailwind cannot see class names computed at runtime, and fixed maps are part of what makes the
output reproducible.

### Blocks

Four types. A region is an array of them; they stack vertically with a consistent gap.
"Below the grid" is the next element of the same array, **never** a nested structure.

| Block | Required | Optional | Renders |
|---|---|---|---|
| `cardGrid` | `columns` (1-4), `cards[]` |, | `CardGrid` + one `AppCard` per card |
| `form` | `title`, `fields[]`, `submit{}` | `description`, `columns` (1-2) | `AppForm` |
| `table` | `columns[]`, `binding` | `title`, `defaultSort`, `pageSize`, `emptyMessage` | `DataTable` (sorts and paginates on request) |
| `section` | `title` | `description` | A heading between blocks, a label, not a container |

**Rows are implied by `columns` and the number of cards.** "Two rows of three" is
`"columns": 3` with six cards. There is no row concept, no nested grid, and no wrapper block.

#### `card`

| Field | Req | Notes |
|---|---|---|
| `id` | ✅ | Unique within the grid; also the React key |
| `title` | ✅ | Non-empty |
| `description` |, | One muted line under the title |
| `iconName` |, | `ICON_REGISTRY` key |
| `metric` |, | Literal value. **Ignored when `binding` is present** |
| `metricLabel` |, | Caption under the metric |
| `delta` / `trend` |, | Free string + `up` \| `down` \| `flat`. `trend` is *semantic* (falling incidents are `down` and should read as good news only if you say so) |
| `binding` |, | Live value; see below |
| `actions[]` |, | `id`, `label`, `iconName?`, `variant?` (defaults `ghost`), `href?`. **Without `href` the button does nothing** |

#### `formField`

| Field | Req | Notes |
|---|---|---|
| `name` | ✅ | `^[a-zA-Z][a-zA-Z0-9_]*$`. Payload key and DOM id |
| `label` | ✅ | Bound to the control via `htmlFor` |
| `type` | ✅ | `text` \| `email` \| `password` \| `number` \| `tel` \| `date` \| `textarea` \| `select` \| `checkbox` |
| `required` |, | Drives the `*`, the validator **and** the submit button's disabled state |
| `placeholder`, `help` |, | `help` is wired to `aria-describedby`; on a `select`, `placeholder` labels the empty first option |
| `minLength`, `pattern` | (| `pattern` is a regex source string) no slashes, no flags |
| `options[]` | conditional | `[{ value, label }]`. **Required when `type` is `select`** |

Validation is four rules in `AppForm.validate()`: required, email shape, `minLength`,
`pattern`: first failure per field only. The submit button is disabled while any required field
is *empty* (not merely invalid). `submit` takes `endpoint` (✅), `method` (`POST` default),
`label` (✅) and `successMessage`.

#### `tableColumn`

`key` (✅), `label` (✅), `align` (`left` \| `right`), `format` (`text` \| `number` \| `badge`),
`sortable` (`true` only, never `false`). Pair `format: "number"` with `align: "right"`:
right-aligned cells get `tabular-nums`. Badge tones key off the lowercased cell value
(`active`/`live` → success, `pending`/`scheduled` → warning, `inactive` → neutral, `failed` →
danger, anything else → neutral).

#### `tableSort`

`{ key, direction }`, `direction` being `asc` or `desc`. `key` must name a column that carries
`"sortable": true`. The schema cannot see across the two, so `pnpm ui:verify` checks it.

**Sorting and pagination are opt-in; everything else is still out.** A column sorts when it
carries `"sortable": true`, and a table paginates when it carries `pageSize` (`5`, `10`, `25`,
`50` or `100`). Both are client-side over the rows already fetched, and a table that asks for
neither renders the markup it always did. Row selection, CSV export, filtering, column
visibility, row actions, expandable rows and server-side paging are not implemented, and no
manifest field enables them. See `.github/skills/ui-table/SKILL.md`.

#### `binding`

`{ endpoint, select?, format? }`, in that order.

| Field | Req | Notes |
|---|---|---|
| `endpoint` | ✅ | An **id** from `src/api/api-catalog.json`: never a URL or a path |
| `select` |, | Dot path into the body, e.g. `summary.activeSessions`. Omit for the whole body |
| `format` |, | `text` (default) \| `number` \| `count` (array length) |

`selectPath` never throws; a wrong path yields `undefined` and `formatBound` renders `: `. While
the query is loading a card shows `…`. An endpoint id that is not in the catalog renders an
`EmptyState` with `tone="error"`, not a blank space.

### The registries

`iconName` must be a key of `ICON_REGISTRY` (`src/components/ui/Icon.tsx`):

```
Activity  AlertTriangle  BarChart2  Bell     Box       Calendar  CheckCircle2  Clock
Database  FileText       Filter     Gauge    Globe     Home      Inbox         LayoutGrid
Layers    ListChecks     Mail       MonitorPlay  Package  PlayCircle  Plus      RefreshCw
Search    Settings       Shield     Signal   Star      Trash2    TrendingUp    Users
Wifi      Workflow
```

An unknown name falls back to `LayoutGrid` at runtime, a typo ships as a silently wrong icon,
which is exactly why `pnpm ui:verify` rejects it at build time. Adding an icon is a code change
to `Icon.tsx`.

`endpoint` must be an id in `src/api/api-catalog.json`:

| id | Method | Shape | Usable for |
|---|---|---|---|
| `dashboard-summary` | GET | object: `summary.activeServices`, `.activeSessions`, `.openIncidents`, `.throughputGbps`, `.uptimePercent`, `.provisioningQueue` | card `binding` |
| `service-catalog` | GET | array at `services`: `id`, `name`, `site`, `plan`, `status`, `subscribers`, `throughputMbps` | table `binding` (`select: "services"`); card `binding` with `format: "count"` |
| `provisioning-requests` | POST | accepts `siteName`, `contactEmail`, `plan`, `installDate`, `notes`, `expedite` | form `submit.endpoint` |
| `resident-experience` | GET | object: `adoption.` + `fisionTvActive`, `fisionVoiceLines`, `wifiDevicesConnected`, `myCommunityBookings`, `streamingSessionsToday`, `portalActiveUsers` | card `binding` |
| `support-load` | GET | object: `support.` + `callsToday`, `avgHandleTimeMinutes`, `firstCallResolutionPercent`, `escalations`, `truckRollsScheduled`, `remoteResolutionsToday` | card `binding` |

`service-catalog` is the only array source, so it is the only table source today.

---

## Invoking `@ui-composer`

Open Copilot Chat in VS Code, select **Agent** mode, and address the agent by name. It is
defined in `.github/agents/ui-composer.agent.md`.

```
@ui-composer create a layout
@ui-composer add a card section on the left, two rows of three cards
@ui-composer put a grid next to it
@ui-composer add a form below the grid
@ui-composer make the card grid three columns and rename the submit button
```

**What it does, every turn:**

1. Restates the request as a target manifest patch, page id, region, block type.
2. Diffs the draft against the schema's `required` fields.
3. Asks for **everything missing in one batched message**, each item with a default you can
   accept with "yes". Never a chain of one-question turns.
4. Applies the patch to `src/app.manifest.json`: and nothing else.
5. Runs `pnpm ui:verify`, then `pnpm typecheck`, and fixes anything red before reporting.
6. Reports the patch, the results and the URL:
   `http://localhost:3100/<route>` standalone, or
   `/traceboard/<route>` inside the Global Shell.

**"Grid" is ambiguous and the agent will ask.** A grid of *cards* is a `cardGrid`; a grid of
*records* is a `table`. It resolves without asking only when you have said "table", "rows",
"columns of data", or named an array endpoint.

**What it will refuse.** It will not write or edit a `.tsx` file, will not emit a `className`,
colour, hex, pixel or Tailwind utility, in a file *or* in a chat message presented as something
to paste, will not invent an icon or endpoint, and will not nest a grid inside a grid. That is
rule **SPA-K** in `AGENTS.md`: *the agent edits the manifest, the design system owns the pixels.*
For a chart, a wizard, drag-and-drop or a modal, it names the gap and offers the eject path.

### Skills

The agent loads these on demand; read them directly when you are doing the work yourself.

| Skill | Covers |
|---|---|
| `.github/skills/ui-layout/SKILL.md` | Pages, `stack` vs the three splits, regions, page actions, `showInNav`, `section`, responsive collapse |
| `.github/skills/ui-card/SKILL.md` | `cardGrid`: columns vs rows, static vs bound metrics, `delta`/`trend`, card actions |
| `.github/skills/ui-form/SKILL.md` | `form`: field types, `options`, the four validators, submit resolution, one vs two columns |
| `.github/skills/ui-table/SKILL.md` | `table`: columns, array bindings, badge tones, and the read-only scope of this milestone |

For anything outside the manifest, a new UI component, a catalog endpoint, a registry icon,
i18n catalogs, permissions, hand off to `@spa-developer` and
`.github/skills/spa-api-integration/SKILL.md`.

### Determinism contract

Regenerating the same request must produce the same manifest. Two conventions make that true,
and both are checked by review rather than by a linter:

- **Field order follows the schema's property order** (page: `id`, `route`, `title`,
  `description`, `iconName`, `showInNav`, `component`, `actions`, `layout`: and so on for each
  definition).
- **Omit optional fields nobody asked for.** Writing `"showInNav": true` or `"format": "text"`
  explicitly is noise that diffs against the next person's omission.

Two-space indent, no trailing commas, keep the leading `"$schema"` key, append rather than
reshuffle, and never rename an existing `id` to make room.

---

## Design tokens

`src/styles/tokens.css` is the **only** place a colour, radius, shadow or spacing value is
defined. `tailwind.config.js` exposes them as semantic utility names backed by CSS variables:

| Token group | Variables | Tailwind names |
|---|---|---|
| Surfaces | `--gr-bg`, `--gr-surface`, `--gr-surface-2` | `bg-canvas`, `bg-surface`, `bg-surface-2` |
| Foreground | `--gr-fg`, `--gr-fg-muted`, `--gr-fg-subtle` | `text-fg`, `text-fg-muted`, `text-fg-subtle` |
| Lines | `--gr-line`, `--gr-line-strong` | `border-line`, `border-line-strong` |
| Brand + intent | `--gr-primary`, `--gr-primary-fg`, `--gr-primary-soft`, `--gr-success`, `--gr-warning`, `--gr-danger`, `--gr-ring` | `bg-primary`, `text-primary-fg`, `bg-success`, … |
| Geometry | `--gr-radius-sm`, `--gr-radius`, `--gr-radius-lg` | `rounded-sm`, `rounded`, `rounded-lg` |
| Elevation | `--gr-shadow-sm`, `--gr-shadow`, `--gr-shadow-lg` | `shadow-sm`, `shadow`, `shadow-lg` |
| Rhythm | `--gr-gap`, `--gr-gap-lg`, `--gr-page-pad` | `gap-grid`, `gap-grid-lg`, `p-page` |

Values are space-separated RGB channels so Tailwind's opacity modifiers work, `bg-primary/10`.
The `[data-theme='dark']` block re-declares the same variables for dark mode; the theme
attribute is owned by `ThemeProvider` standalone and by the Global Shell when embedded.

### Adopting a customer's design system

1. Replace the values in `src/styles/tokens.css`: both the `:root` and the
   `[data-theme='dark']` block. Keep every variable name.
2. Run `pnpm demo` and look at each page. That is the whole review surface, because no component
   and no page holds a literal value.
3. Anything the tokens cannot express, a different card shape, a denser table, a different
   button height, is a change inside `src/components/ui/`, made **once**, applied to every page
   including every page generated afterwards.

Never restyle a single page by editing a component or a token to suit it. A restyle is a
design-system change or it is drift; `pnpm ui:verify`'s styling check exists to make the second
option fail.

---

## The `pnpm ui:verify` gate

`scripts/ui-verify.mjs`. Runs locally and in `.github/workflows/ci.yml` as the *UI consistency
gate*, after `typecheck` and `lint`. Five checks; four fail the build, one warns.

```bash
pnpm ui:verify            # fail on errors, warn on i18n gaps
pnpm ui:verify --strict   # also fail on warnings
```

| # | Check | What it does | Typical failure |
|---|---|---|---|
| 1 | **SCHEMA** | Validates `src/app.manifest.json` against `app.schema.json` with Ajv (`allErrors`) | `SCHEMA /pages/2/... must NOT have additional properties`: an invented field such as `className`, `selectable` or `exportable`. Each block is also validated against the one branch its own `type` names, so the message points at the offending property instead of listing what every other block type would have required |
| 2 | **REFERENCES** | Every `iconName` is in `ICON_REGISTRY`; every `binding.endpoint` and `submit.endpoint` is in `api-catalog.json`; every `component` is registered in `bespokePages.ts`; page ids and routes are unique; every region is one the layout actually renders; a `select` field has `options`; a table's `defaultSort.key` names a column that carries `"sortable": true` | `iconName "Sparkles" is not in ICON_REGISTRY`; `endpoint "billing-invoices" is not in src/api/api-catalog.json (known: …)` |
| 3 | **STYLING** | Scans every non-test `.ts`/`.tsx` outside `src/components/ui/` and `src/styles/` for raw Tailwind palette colours (`bg-blue-500`), hardcoded hex (`text-[#1a1a1a]`) and JSX inline `style` attributes | `STYLING src/pages/X.tsx:27 raw palette colour, use a semantic token` |
| 4 | **PARITY** | Every entry in `BLOCK_TYPES` (`src/manifest/types.ts`) has a schema definition **and** a `case` in `blocks.tsx`, and vice versa | `PARITY block "chart" is in the schema but missing from BLOCK_TYPES` |
| 5 | **I18N** *(warning)* | Reports manifest `title` / `label` / `description` / `emptyMessage` / `successMessage` strings absent from the English catalog | `I18N 6/24 manifest strings are not in the locale catalogs` → run `pnpm ui:i18n-sync` |

The failure messages are written to be actionable, they name the page, the region, the block
and the field. Read them literally; the fix is almost always the one named.

Determinism itself is asserted by `src/manifest/determinism.test.tsx` under `pnpm test`: every
page is rendered to static markup three times plus once more from a freshly re-imported manifest
module, and the strings must match character for character. If that suite goes red, regeneration
is no longer reproducible, find the nondeterminism (a `Date`, a `Math.random`, an unkeyed map,
a runtime-built class string), never skip the test.

---

## `pnpm ui:i18n-sync`

The manifest deliberately carries plain English. Making an agent invent i18n keys mid-conversation
reliably produces mismatched keys and empty labels, so the agent writes readable text and this
script reconciles it afterwards, keeping rule **SPA-E** (no untranslated user-facing text) true
for composed pages.

```bash
pnpm ui:i18n-sync           # write the catalogs
pnpm ui:i18n-sync --check   # exit 1 if anything is missing, write nothing (CI-friendly)
```

What it does:

- Collects every `title`, `label`, `description`, `emptyMessage`, `successMessage`, `help` and
  `placeholder` in the manifest.
- Adds anything missing to `public/locales/en/traceboard.json` under a stable
  generated key, `"Active services"` → `manifest.activeServices`.
- Brings every other locale to the **same key set**, seeding new keys with the English value so
  translators get a work list, and deleting keys English no longer has.
- Sorts each catalog by key, so the diff is reviewable.

English is the key authority; deriving keys per locale would let catalogs drift apart. Run it
before opening a pull request that adds pages, `pnpm ui:verify` warns until you do.

---

## The eject path

Some pages outgrow the vocabulary: a chart, a multi-step wizard, drag-and-drop, an
inline-editable grid. Do not approximate them with cards, and do not start writing markup inside
a block.

A page can render a hand-written component and **still keep its manifest entry**, so structure
stays in one place even when markup does not:

```json
{
  "id": "capacity",
  "route": "/capacity",
  "title": "Capacity",
  "iconName": "BarChart2",
  "component": "CapacityPage"
}
```

`component` and `layout` are mutually exclusive. Two steps, both human:

1. Write the component under `src/pages/`, importing **only** from `src/components/ui`: the
   styling check applies to it exactly as to everything else.
2. Register it in `src/manifest/bespokePages.ts`:

   ```ts
   export const BESPOKE_PAGES: Record<string, ComponentType> = {
       SettingsPage,
       CapacityPage,
   };
   ```

`SettingsPage` is the worked example already in the repo. The page keeps its route in both render
modes, its sidebar entry and its icon; `pnpm ui:verify` fails if `component` names something that
is not registered, and `PageRenderer` renders an *"Unknown page component"* error state rather
than a blank page.

Ejecting one page is cheap. Ejecting because a block "nearly" fits is how a design system dies.

---

## Adding a new block type

Four edits, in this order. The parity check exists to make sure you do not stop after two.

**1. Schema**: add a definition to `src/manifest/schema/app.schema.json` and add a `$ref` to it
from `definitions.block.oneOf`. Name it `<type>Block`; the parity check finds block definitions
by that suffix and reads `properties.type.const`. Keep `additionalProperties: false` and mark the
required fields.

**2. Types**: mirror it in `src/manifest/types.ts`: an interface with the literal `type`, added
to the `Block` union, and the string added to `BLOCK_TYPES`. Property order in the interface
should match the schema, because that is the order the agent writes.

**3. Renderer**: add a `case '<type>':` to `BlockRenderer` in `src/manifest/blocks.tsx` that
returns a component from `src/components/ui`. The `never` exhaustiveness guard turns a missing
branch into a compile error. If the block needs a component that does not exist yet, build it in
`src/components/ui/` first and export it from `index.ts`: no styling belongs in `blocks.tsx`.

**4. Skill doc**: add `.github/skills/ui-<type>/SKILL.md` following the shape of the four that
exist (front matter with `context_load`, the field table, worked JSON, decision defaults,
red flags, what is *not* supported), then list it in the Skills table of
`.github/agents/ui-composer.agent.md` and in the intent → block-type mapping. An undocumented
block is a block the agent will not use correctly.

**Then:**

```bash
pnpm ui:verify      # PARITY must pass, schema, types.ts and blocks.tsx agree
pnpm typecheck
pnpm test           # add renderer tests beside blocks.test.tsx
```

Leaving out step 1 or 2 fails PARITY; leaving out step 3 fails the type check; leaving out step 4
fails nothing and quietly degrades every future conversation.

---

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server on `http://localhost:3100` (standalone mode) |
| `pnpm demo` | Same server with `VITE_API_BASE_URL` pointed at itself, so the fixtures in `public/api/` answer the manifest's bindings with no backend |
| `pnpm ui:verify` | The design-system gate, five checks above. Also runs in CI |
| `pnpm ui:i18n-sync` | Lift manifest strings into the locale catalogs (`--check` to verify only) |
| `pnpm typecheck` | `tsc --noEmit`: catches a manifest shape the renderer's types reject |
| `pnpm test` | Vitest, including `src/manifest/determinism.test.tsx` |
| `pnpm lint` / `pnpm format` | ESLint (`--max-warnings 0`) / Prettier |

Run `pnpm ui:verify` and `pnpm typecheck` after **every** manifest change, that is what the
agent is instructed to do, and reviewers assume it happened.
