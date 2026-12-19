---
name: ui-layout
description: Composes pages in traceboard's src/app.manifest.json, adding a page (which yields a route in both render modes, a nav entry and an icon for free), choosing between stack and the three two-column splits, deciding which region a block belongs in, page-level actions, showInNav, section separators, and the lg-breakpoint collapse. Use when asked to create a page, restructure one, put blocks side by side, hide a page from the sidebar, or add a header button.
model_tier: balanced
context_load:
  - src/app.manifest.json
  - src/manifest/schema/app.schema.json
  - src/manifest/PageRenderer.tsx
  - src/navigation.ts
  - src/components/ui/Icon.tsx
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Changing an existing page's `route` or `id` (both are load-bearing for nav and deep links)
  - Converting a composed page to a bespoke `component` page, or back
  - Reorganising blocks across regions on a page that already ships
---

# UI Layout

## Overview

A page in **TraceBoard** is one object in `src/app.manifest.json`. It is not
a file, not a route registration, and not a nav edit, those are all **derived**:

- `src/navigation.ts` maps `pages[]` to `NAV_ITEMS` and `PAGES`
- `src/routes/browserRouter.tsx` builds the standalone route table from `PAGES`
- `src/routes/index.tsx` builds the embedded (`EmbeddedRoutes`) table from the same `PAGES`
- `src/manifest/PageRenderer.tsx` turns one page object into React

That is the whole reason the manifest exists. Under the old four-touch-point rule (SPA-A) a
route added to one table existed in one render mode and CI never noticed. Here it is
structurally impossible: both tables read the same array.

This skill covers the **page and layout** level. Blocks have their own skills,
`ui-card`, `ui-form`, `ui-table`.

## When to Use

- Creating a page, or being asked for "a screen", "a tab", "a layout"
- Choosing `stack` vs `two-column-60-40` / `-50-50` / `-70-30`
- Deciding which region (`main`, `left`, `right`) a block goes in, or moving one
- Adding a page-level action button, or hiding a page from the sidebar
- Separating blocks with a heading (`section`)
- Explaining what happens on a narrow viewport

## The page object

Required: `id`, `route`, `title`, `iconName`. Then **either** `layout` **or** `component`:
the schema's `oneOf` makes them mutually exclusive.

| Field | Req | Rules |
|---|---|---|
| `id` | ✅ | `^[a-z][a-z0-9-]*$`. Also the nav item id. Stable forever, renaming it is a breaking change |
| `route` | ✅ | `^/[a-z0-9/-]*$`, app-relative. `"/"` is the index page. Exactly one page may be `"/"` |
| `title` | ✅ | Page heading **and** sidebar label, one string does both. `pnpm ui:i18n-sync` lifts it into the locale catalogs |
| `description` |, | Sub-heading under the title in `PageHeader` |
| `iconName` | ✅ | Key from `ICON_REGISTRY` (`src/components/ui/Icon.tsx`). Shown in the sidebar |
| `showInNav` |, | Defaults `true`. `false` = routable but not listed |
| `component` |, | Eject hatch; must be a key of `BESPOKE_PAGES` in `src/manifest/bespokePages.ts` |
| `actions` |, | Buttons in the page header; see below |
| `layout` | (| `{ type, regions }`) the composed path |

Write the fields in that order. It is the schema's property order, and following it keeps
regenerated manifests diff-clean.

### What adding a page gives you automatically

One JSON object, four consequences, zero extra edits:

1. **A standalone route**: `browserRouter.tsx` maps every page to a child of the `AppLayout`
   layout route, using `childRoutePath()` to strip the leading slash. `route: "/"` becomes the
   `index` route.
2. **An embedded route**: `EmbeddedRoutes` renders the same list as descendant `<Route>`s
   under the shell's `/traceboard/*` mount.
3. **A sidebar entry**: `NAV_ITEMS` is `PAGES.filter(p => p.showInNav !== false)`, feeding
   both the standalone sidebar and `NavRegistrar` → the host shell's sidebar.
4. **An icon in both sidebars**: `iconName` resolves through the single `ICON_REGISTRY`, so
   the icon is identical in this app's chrome and in the shell's.

Never hand-edit `navigation.ts` or either route table. If a route seems missing, the page
object is wrong; the derivation is not.

## Layout types

| `type` | Regions rendered | Grid at `lg` and up | Use for |
|---|---|---|---|
| `stack` | `main` | none, blocks stack full-width | Dashboards, a single table, anything that wants the full width |
| `two-column-60-40` | `left`, `right` | 5 cols: left 3, right 2 | Primary content + a supporting rail (the `requests` page today) |
| `two-column-50-50` | `left`, `right` | 2 cols: 1 + 1 | Two peers, compare, before/after, two equal forms |
| `two-column-70-30` | `left`, `right` | 10 cols: left 7, right 3 | Wide content + a narrow sidebar of counters or metadata |

`regions` needs at least one property, and each region is an array of blocks. Blocks inside a
region **stack vertically** with a consistent gap, "below the grid" is simply the next element
of the same array, never a nested structure.

Two rules that follow from `PageRenderer.tsx`:

- **`stack` reads only `main`.** Putting blocks in `left` on a `stack` page renders nothing,
  they are silently dropped. Likewise a two-column layout ignores `main`.
- **Region class strings are static.** `REGION_CLASS` and `GRID_CLASS` are literal maps
  because Tailwind cannot see computed class names. That is also why there are exactly four
  layouts and no arbitrary ratio: a new split is a code change, not a manifest value.

### Responsive collapse

Every two-column layout is `grid grid-cols-1` by default and only becomes two columns at the
`lg` breakpoint. Below `lg` the regions stack **left first, then right**, in DOM order.

The consequences you should plan for, not fight:

- Whatever is in `left` is what a phone user reads first. Put the primary content there, the
  form, the table, the thing the page is *for*, and the supporting rail in `right`.
- A `right` region full of counters becomes a full-width block at the bottom on mobile. That
  is fine; it is the standard rail behaviour.
- `cardGrid` collapses independently: `columns: 3` steps `1 → 2 → 3` as the viewport grows
  (see `ui-card`). So a 3-column grid inside a 40% region is legal but cramped, prefer
  `columns: 1` in a `right` region of a 60-40 or 70-30 page.
- There is no manifest control over the breakpoint, and there must not be one. Asking for
  "two columns on tablet too" is a `src/components/ui` change.

## A two-column page, in full

The shape to copy. This is the `requests` page as it exists in `src/app.manifest.json` today,
a form on the left, a heading plus a one-column card rail on the right:

```json
{
  "id": "requests",
  "route": "/requests",
  "title": "Provisioning requests",
  "description": "Submit a new site for fiber turn-up.",
  "iconName": "ListChecks",
  "layout": {
    "type": "two-column-60-40",
    "regions": {
      "left": [
        {
          "type": "form",
          "title": "New provisioning request",
          "description": "Submitted to the provisioning queue for scheduling.",
          "columns": 2,
          "fields": [
            { "name": "siteName", "label": "Site name", "type": "text", "required": true, "placeholder": "Cedar Ridge Senior Living" },
            { "name": "contactEmail", "label": "Site contact email", "type": "email", "required": true, "placeholder": "ops@example.com" },
            {
              "name": "plan",
              "label": "Plan",
              "type": "select",
              "required": true,
              "options": [
                { "value": "fiber-500m", "label": "Fiber 500M" },
                { "value": "fiber-1g", "label": "Fiber 1G" },
                { "value": "fiber-2g", "label": "Fiber 2G" }
              ]
            },
            { "name": "installDate", "label": "Requested install date", "type": "date", "required": true },
            { "name": "notes", "label": "Site notes", "type": "textarea", "help": "Access constraints, existing infrastructure, anything the field team should know." },
            { "name": "expedite", "label": "Expedite this request", "type": "checkbox" }
          ],
          "submit": {
            "endpoint": "provisioning-requests",
            "method": "POST",
            "label": "Submit request",
            "successMessage": "Request submitted to the provisioning queue."
          }
        }
      ],
      "right": [
        {
          "type": "section",
          "title": "Queue status",
          "description": "Live counters from the provisioning service."
        },
        {
          "type": "cardGrid",
          "columns": 1,
          "cards": [
            {
              "id": "queue-depth",
              "title": "In queue",
              "iconName": "Clock",
              "metricLabel": "requests awaiting scheduling",
              "binding": { "endpoint": "dashboard-summary", "select": "summary.provisioningQueue", "format": "number" }
            },
            {
              "id": "uptime",
              "title": "Network uptime",
              "iconName": "Gauge",
              "metricLabel": "trailing 30 days",
              "binding": { "endpoint": "dashboard-summary", "select": "summary.uptimePercent", "format": "text" }
            }
          ]
        }
      ]
    }
  }
}
```

Note what is *not* here: no wrapper around the two right-hand blocks, no explicit gap, no
column widths. The `section` and the `cardGrid` are siblings in one array; `PageRenderer`
gives them the gap.

## Page-level actions

`actions[]` renders as buttons in the top-right of `PageHeader`, aligned with the title.

```json
"actions": [
  { "id": "new", "label": "New request", "iconName": "Plus", "variant": "primary", "href": "/requests" }
]
```

| Field | Req | Notes |
|---|---|---|
| `id` | ✅ | Unique within the page; the React key |
| `label` | ✅ | Visible text. There is no icon-only button |
| `iconName` |, | From `ICON_REGISTRY`, rendered before the label |
| `variant` |, | `primary` \| `secondary` \| `ghost` \| `danger`. `PageHeader` defaults to `secondary` |
| `href` |, | App-relative path; `PageRenderer` wires it to `navigate(href)` |

**An action without an `href` does nothing.** `PageRenderer` only attaches an `onClick` when
`href` is set, so a hrefless action is a dead button. There is no manifest way to bind an
action to a mutation, that is what a `form` block is for. If the user wants "an Export
button", say so plainly and note it as follow-up work.

Use at most two page actions, at most one `primary`. More than that and the header stops
reading as a header.

## `section` blocks

`section` is a **heading between blocks**, not a container. It requires `title`, optionally
takes `description`, and renders an `h2` plus a muted paragraph. It has no children and
nothing is nested inside it.

Use it when a region holds two unrelated groups and the reader needs a boundary. Do not use it:

- as the first block of a `stack` page, `PageHeader` already gives you the title
- before every single block; a page of headings is worse than a page without
- to fake spacing, the gap between blocks is already uniform

## Choosing a layout

| Situation | Choice |
|---|---|
| One table, one form, or one grid of cards | `stack` |
| A dashboard of counters | `stack`, one `cardGrid`, `columns: 3` or `4` |
| Content + a supporting rail of counters | `two-column-60-40`, rail on the `right` with `columns: 1` |
| A wide table + narrow metadata | `two-column-70-30` |
| Two things of equal weight | `two-column-50-50` |
| "Side by side" with no further detail | `two-column-60-40`, and say which side you put things on |
| Three columns | Not available. Offer `columns: 3` inside a `cardGrid` on a `stack` page |

## Decision Defaults

| Decision | Default |
|---|---|
| New page's layout | `stack` unless the request implies two things beside each other |
| Two-column split | `two-column-60-40` |
| Which region gets primary content | `left`: it is what mobile shows first |
| `showInNav` | Omit it (defaults `true`). Set `false` only for detail/utility pages |
| `iconName` | The closest real `ICON_REGISTRY` key; offer two alternatives when it isn't obvious |
| Page `route` | `/` + the `id`, kebab-case |
| Page `description` | Include one, `PageHeader` renders it and it costs a line |
| Page actions | None unless asked. Never a hrefless action |
| `section` blocks | Only when a region holds two distinct groups |
| Cards in a `right` region | `columns: 1` |
| Block order in a region | Append at the end unless the user says otherwise |

## Common Rationalizations

- *"I'll add a `three-column` layout type to the schema"*, the split classes are static
  strings in `PageRenderer.tsx`; a new type is a code change plus a types/schema parity update,
  not a manifest edit. Use `cardGrid` columns instead.
- *"`stack` with a `left` region is close enough"*, it renders nothing. `PageRenderer` reads
  `regions.main` for `stack` and `regions.left`/`.right` for everything else.
- *"I'll nest a two-column layout inside a region for a sub-split"*, `layout` exists only at
  page level. There is no nested layout and adding one would break the collapse contract.
- *"The user wants the sidebar item to say something other than the page heading"*, one
  `title` feeds both, on purpose. Two labels for one page is how sidebars start lying.
- *"I'll add the route to `browserRouter.tsx` as well, to be safe"*, both tables are generated
  from `PAGES`; a hand-added route is a duplicate that only exists in one mode.
- *"A page action can call the API directly"*, it cannot. `href` navigation is all `PageRenderer`
  wires up.

## Red Flags

- A `layout` object on a page that also has `component`, or a page with neither
- Blocks in `main` on a two-column page, or in `left`/`right` on a `stack` page
- Two pages with the same `id`, the same `route`, or two pages claiming `"/"`
- An `iconName` not in the `ICON_REGISTRY` list
- A `route` that does not match `^/[a-z0-9/-]*$` (uppercase, an underscore, a missing slash)
- A page `action` with no `href`
- A hand-edited `NAV_ITEMS`, `browserRouter.tsx` or `routes/index.tsx`
- A `section` block used as if it had children
- More than two page-level actions, or two `primary` buttons in one header
- Any `className`, colour or spacing value anywhere in the manifest

## Constraints & Boundaries

- Do not add a layout `type`, a region name, or a block type to the schema, that is a code
  change requiring `src/manifest/types.ts`, `blocks.tsx` and the parity test to move together.
- Do not edit `src/navigation.ts`, `src/routes/browserRouter.tsx` or `src/routes/index.tsx`.
- Do not change an existing page's `id` or `route` without saying that deep links and any
  host-shell nav registration change with it.
- Do not add a second page with `route: "/"`.
- Do not set `component` on a page unless the component is already registered in
  `src/manifest/bespokePages.ts`.
- Do not adjust spacing, widths or breakpoints, those live in `PageRenderer.tsx`,
  `tailwind.config.js` and `src/styles/tokens.css`.

## Error Recovery

1. **New page has no sidebar entry** → `showInNav` is `false`, or the page object never landed
   in `pages[]`. `NAV_ITEMS` filters only on `showInNav !== false`.
2. **Page renders the header and nothing else** → the blocks are in a region this layout does
   not read (`main` on two-column, `left` on `stack`), or the region array is empty.
3. **"Page has no layout"** → neither `layout` nor `component`. **"Unknown page component"** →
   `component` is not a key of `BESPOKE_PAGES`.
4. **Route 404s standalone but works embedded (or vice versa)** → not possible from the
   manifest; something hand-edited a route table. Revert it.
5. **The wrong icon appears** → the `iconName` is not a registry key, so `Icon` fell back to
   `LayoutGrid`. `pnpm ui:verify` reports the exact name.
6. **The right-hand rail looks squashed** → a multi-column `cardGrid` in a 40% or 30% region.
   Set `columns: 1`.
7. **Nav highlights the wrong item** → two routes share a prefix; `isNavItemActive` matches
   `path` and `path/*`. Rename one route, do not special-case the nav.
