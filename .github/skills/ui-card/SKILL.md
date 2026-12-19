---
name: ui-card
description: Adds and edits cardGrid blocks in traceboard's src/app.manifest.json, the columns-and-cards contract, the rows-are-implied rule, static vs binding-driven metrics with select and format, the delta/trend pairing, card actions with href navigation, and the questions to ask when "add a card" arrives with no detail. Use for KPI tiles, stat boxes, counter grids, a card rail beside a form, or any request phrased as "cards", "tiles" or "a grid of cards".
model_tier: balanced
context_load:
  - src/app.manifest.json
  - src/manifest/schema/app.schema.json
  - src/components/ui/AppCard.tsx
  - src/components/ui/CardGrid.tsx
  - src/api/api-catalog.json
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Choosing a `select` path against an endpoint whose response shape is not in api-catalog.json's `fields` list
  - Deciding whether a request needs a card grid at all versus a table or an eject-path chart
---

# UI Card

## Overview

`cardGrid` is the block that renders a row (or rows) of cards. It has exactly two required
properties (`columns` and `cards[]`) and every card renders through **one** component,
`AppCard`. There is no small card, no wide card, no highlighted card, no card variant.

That is the point. Six cards on a page read as one grid rather than six independent decisions,
and regenerating the page from the same request produces the same markup because the only
thing the manifest controls is *data*.

```
cardGrid → CardGrid (src/components/ui/CardGrid.tsx)   ← owns the grid, the gap, the breakpoints
  card   → AppCard  (src/components/ui/AppCard.tsx)    ← owns header / body / footer, always in that order
```

## When to Use

- "Add some cards", "KPI tiles", "stat boxes", "metrics at the top", "a summary row"
- A counter rail beside a form or a table
- Turning a number from `dashboard-summary` into something visible
- Any request where the answer is *"grid of cards"* rather than *"table of records"*, see the
  ambiguity rule in `ui-composer.agent.md` if the user only said "grid"

## The block

| Field | Req | Type | Notes |
|---|---|---|---|
| `type` | ✅ | `"cardGrid"` | Literal |
| `columns` | ✅ | `1 \| 2 \| 3 \| 4` | Cards per row **at the widest breakpoint** |
| `cards` | ✅ | array, `minItems: 1` | Rendered in array order |

Property order is `type`, `columns`, `cards`. Nothing else is allowed,
`additionalProperties: false`.

## The card

| Field | Req | Type | What it does |
|---|---|---|---|
| `id` | ✅ | string | React key and the query key segment for a bound card. Unique within the grid |
| `title` | ✅ | string, non-empty | Card heading. Truncates to one line |
| `description` |, | string | Muted sub-line under the title. Clamps to two lines |
| `iconName` |, | `ICON_REGISTRY` key | Tinted square in the card header |
| `metric` |, | string | The headline figure, e.g. `"1,284"`. **Ignored when `binding` is set** |
| `metricLabel` |, | string | Small qualifier under the metric, e.g. `"sessions now"` |
| `delta` |, | string | Change indicator, e.g. `"+12.4%"`. Rendered **only** when a metric is present |
| `trend` |, | `up \| down \| flat` | Colours and orients the delta. Defaults to `flat` |
| `binding` |, | object | Live value; see below. Replaces `metric` |
| `actions` |, | array | Footer buttons, above a divider |

Property order: `id`, `title`, `description`, `iconName`, `metric`, `metricLabel`, `delta`,
`trend`, `binding`, `actions`.

A card with only `id` and `title` is valid and renders as a bare titled panel. It is rarely
what anyone wants, a card with no metric and no description is a heading in an expensive box.

## Rows are implied: never nest a grid

**There is no row property.** The number of rows is `ceil(cards.length / columns)`, and
`CardGrid` produces it with a single CSS grid so the horizontal and vertical gutters match.

**"Two rows of three" is `"columns": 3` with six cards:**

```json
{
  "type": "cardGrid",
  "columns": 3,
  "cards": [
    { "id": "active-services", "title": "Active services", "iconName": "Signal", "metricLabel": "services live", "binding": { "endpoint": "dashboard-summary", "select": "summary.activeServices", "format": "number" } },
    { "id": "active-sessions", "title": "Active sessions", "iconName": "Users", "metricLabel": "sessions now", "binding": { "endpoint": "dashboard-summary", "select": "summary.activeSessions", "format": "number" } },
    { "id": "open-incidents", "title": "Open incidents", "iconName": "AlertTriangle", "metricLabel": "incidents open", "binding": { "endpoint": "dashboard-summary", "select": "summary.openIncidents", "format": "number" } },
    { "id": "throughput", "title": "Throughput", "iconName": "Activity", "metricLabel": "Gbps aggregate", "binding": { "endpoint": "dashboard-summary", "select": "summary.throughputGbps", "format": "text" } },
    { "id": "uptime", "title": "Network uptime", "iconName": "Gauge", "metricLabel": "trailing 30 days", "binding": { "endpoint": "dashboard-summary", "select": "summary.uptimePercent", "format": "text" } },
    { "id": "queue-depth", "title": "In queue", "iconName": "Clock", "metricLabel": "requests awaiting scheduling", "binding": { "endpoint": "dashboard-summary", "select": "summary.provisioningQueue", "format": "number" } }
  ]
}
```

What **not** to write, ever:

```json
// ❌ two cardGrid blocks to force a line break, different gutters, and a diff that
//    changes shape every time someone adds a card
{ "type": "cardGrid", "columns": 3, "cards": [ /* 3 */ ] },
{ "type": "cardGrid", "columns": 3, "cards": [ /* 3 */ ] }
```

Two `cardGrid` blocks in one region are legitimate **only** when they are two different
things, normally separated by a `section` block. "The second row of the same group" is not
two things.

### Ragged rows

`columns` divides the cards; leftovers sit alone on the last row. Five cards at `columns: 3`
is 3 + 2, which reads as unfinished. Prefer a column count that divides the card count
cleanly, and say so when you change it:

| Cards | Good | Avoid |
|---|---|---|
| 2 | `2` | `3` (2 + gap), `4` |
| 3 | `3` | `2` (2 + 1) |
| 4 | `2` or `4` | `3` (3 + 1) |
| 5 |, pick 4 or 6 cards, or accept `3` | `4` (4 + 1) |
| 6 | `3` | `4` (4 + 2) |

### Responsive collapse

`CardGrid` always steps `1 → 2 → n`: `columns: 3` is one column on a phone, two at `sm`, three
at `lg`. `columns: 4` behaves the same way, ending at four. So "three across" never becomes
three unreadable slivers, and **you cannot force multi-column on mobile**: that is a
`CardGrid.tsx` change, not a manifest value.

Inside a narrow region (`right` of a 60-40 or 70-30 page) use `columns: 1`. The region is
already narrow; a 2-column grid inside it produces two half-width cards on a desktop.

## Static vs bound metrics

**Static**: the manifest holds the literal string. Use for a demo placeholder or a genuinely
fixed figure:

```json
{ "id": "sla", "title": "Contracted SLA", "metric": "99.95%", "metricLabel": "per master agreement" }
```

**Bound**: the value comes from the API at render time:

```json
{
  "id": "active-sessions",
  "title": "Active sessions",
  "iconName": "Users",
  "metricLabel": "sessions now",
  "binding": { "endpoint": "dashboard-summary", "select": "summary.activeSessions", "format": "number" }
}
```

`binding` has three fields, in this order:

| Field | Req | Notes |
|---|---|---|
| `endpoint` | ✅ | An **id** from `src/api/api-catalog.json`, never a URL or a path |
| `select` |, | Dot path into the response body, e.g. `summary.activeSessions`. Omit to use the whole body |
| `format` |, | `text` (default) \| `number` \| `count` |

How `blocks.tsx` resolves it:

- `resolveEndpoint(binding.endpoint)` looks the id up; an unknown id makes the query inert and
  the card shows `, `.
- `selectPath` walks the dot path without throwing; a wrong path yields `undefined`.
- `formatBound` renders: `undefined`/`null` → `: `; `number` → `Number.toLocaleString('en-US')`
  (so `1284` → `1,284`), non-numeric → `: `; `count` → `value.length` for an array, `: `
  otherwise; `text` → `String(value)`.
- While the query is loading the card shows `…`; on error, `: `.

**`binding` wins over `metric`.** A card with both silently ignores the literal. Do not write
both "as a fallback", there is no fallback, only a stale string nobody will notice is dead.

`format: "count"` is the way to show *how many records* an array endpoint returns without a
table:

```json
{
  "id": "service-count",
  "title": "Provisioned services",
  "iconName": "Layers",
  "metricLabel": "in the catalog",
  "binding": { "endpoint": "service-catalog", "select": "services", "format": "count" }
}
```

### Legal endpoints and paths today

| endpoint | `select` values that resolve | Sensible `format` |
|---|---|---|
| `dashboard-summary` | `summary.activeServices`, `summary.activeSessions`, `summary.openIncidents`, `summary.throughputGbps`, `summary.uptimePercent`, `summary.provisioningQueue` | `number` for counts, `text` for `uptimePercent` / `throughputGbps` |
| `service-catalog` | `services` | `count` |
| `provisioning-requests` |, POST only; do not bind a card to it |, |

Anything else must be added to `api-catalog.json` first, which is a human code change. List
these three and ask rather than inventing a fourth.

## `delta` and `trend`

They are a pair, and they only render **next to a metric**.

- `delta` is a free string, `"+12.4%"`, `"-2"`, `"+18 this week"`. The manifest supplies the
  sign; nothing computes it.
- `trend` colours it: `up` → success, `down` → danger, `flat` → muted (the default), and the
  indicator icon flips for `down`.

So `trend` is **semantic, not directional**. Falling incident counts are good news: the
`open-incidents` card in the manifest today uses `"delta": "-2"` with `"trend": "down"`, which
renders red, correct as *"the number went down"*, and a deliberate choice to keep the mapping
mechanical rather than guessing which metrics are "good when rising".

Rules:

- `delta` without `metric` or `binding` renders nothing. Do not write one.
- `trend` without `delta` renders nothing. Do not write one.
- **A bound metric with a static `delta` is a lie with a shelf life.** There is no binding for
  deltas. Either omit it, or state explicitly that the figure is hardcoded and needs an
  endpoint field before it means anything.

## Card actions

```json
"actions": [
  { "id": "view", "label": "View all", "iconName": "Layers", "href": "/services" }
]
```

| Field | Req | Notes |
|---|---|---|
| `id` | ✅ | Unique within the card |
| `label` | ✅ | Visible text, there is no icon-only card button |
| `iconName` |, | `ICON_REGISTRY` key, before the label |
| `variant` |, | `primary` \| `secondary` \| `ghost` \| `danger`. **`AppCard` defaults to `ghost`**: a footer full of primary buttons fights the page's real action |
| `href` |, | App-relative path; `blocks.tsx` wires `navigate(href)` |

**An action without `href` does nothing.** `useActionHandlers` attaches `onClick` only when
`href` is present. There is no way to bind a card button to a mutation, open a modal, or run a
callback, if that is the request, name the gap and offer the eject path.

Keep it to one action per card, two at the outside. The footer sits above a divider and
inherits the card's height, so uneven action counts across a row are visible.

## When the user says "add a card" with no detail

Ask these, **batched into one message**, each with a default:

1. **What number is on it?**: "`dashboard-summary` exposes active services, active sessions,
   open incidents, throughput, uptime and queue depth. Which one? (default: active sessions,
   `format: number`)"
2. **Title and sub-line**: "Title `Active sessions`, `metricLabel` `sessions now`, no
   `description`?"
3. **Icon**: "`Users`? (others that fit: `Activity`, `Signal`, `Gauge`)"
4. **Where does it go?**: "Append to the existing `cardGrid` on `<page>`, or a new grid? If
   it joins the 3-card grid, `columns` stays `3` and it starts a second row alone, I'd add it
   as a 4th only if you want `columns: 2`."
5. **Any action?**: "A `View all` button linking to `/services`, or no footer?"

If the user says "some cards" without a count, default to **three at `columns: 3`**, bound to
`dashboard-summary`, and show the JSON, it is faster to correct a concrete grid than to
answer five questions about an abstract one.

## `AppCard` is the only card

Changing how a card *looks*, its padding, its border, its metric size, its hover shadow, the
tint behind the icon, means editing `src/components/ui/AppCard.tsx` (structure) or
`src/styles/tokens.css` (colour, radius, spacing). **Never the manifest.**

There is no `variant`, `size`, `tone`, `color`, `width` or `className` on a card, and none will
be added: the moment one page can look different from another, regenerating a page stops being
safe and the design system stops being a system. A restyle applied in `AppCard.tsx` lands on
every card in the app at once, which is the feature.

If a user wants one card to stand out, the honest answers are: give it an `iconName` the others
lack, put it in its own `cardGrid` under a `section`, or accept that emphasis belongs in the
design system. Adopting a customer's look means swapping `tokens.css`, not annotating cards.

## Decision Defaults

| Decision | Default |
|---|---|
| `columns` for a full-width grid | `3` |
| `columns` inside a narrow `right` region | `1` |
| Static or bound | Bound, whenever a real field exists in `api-catalog.json` |
| `format` | `number` for counts, `text` for percentages and decimals, `count` for arrays |
| `metricLabel` | Always include one, a bare figure has no unit |
| `description` | Only when the title genuinely needs a gloss |
| `iconName` | Include one; the header looks unfinished without it |
| `delta` / `trend` | Omit both unless the user supplies a real figure |
| Card `actions` | None by default; one `ghost` action with an `href` when asked |
| Card `id` | kebab-case of the title (`active-sessions`) |
| Number of cards when unspecified | Three |

## Common Rationalizations

- *"Two grids will give me two rows"*, rows are implied. Two grids are two blocks with their
  own gutters and a diff that shifts whenever a card is added.
- *"I'll add `columns: 6` for a dense strip"*, the enum is `1|2|3|4`. Six unreadable cards is
  the outcome the enum exists to prevent.
- *"I'll set both `metric` and `binding` so there's a fallback"*, `binding` always wins; the
  literal is dead code that will drift.
- *"A hardcoded `+12.4%` delta makes the demo look alive"*, until someone reads it as real.
  There is no delta binding; say so.
- *"This card should be wider"* / *"I'll add `variant: 'highlight'`"*, there is no width and no
  variant, and adding one is the first step to pages that no longer match each other.
- *"The card button should POST"*, card actions only navigate. A submit is a `form` block.
- *"I'll bind to `/api/dashboard-summary.json` directly"*, bindings take a catalog **id**. The
  indirection is what lets the catalog be regenerated without touching any page.

## Red Flags

- Two `cardGrid` blocks adjacent in one region with no `section` between them
- A `cards` array whose length is not a multiple of `columns`, with no comment on the ragged row
- `metric` and `binding` on the same card
- `delta` with no `metric`/`binding`, or `trend` with no `delta`
- `binding.endpoint` that is not `dashboard-summary` or `service-catalog`
- A `select` path not listed under that endpoint's `fields` in `api-catalog.json`
- `format: "count"` on a scalar, or `format: "number"` on a string like `"99.97%"`
- A card action with no `href`, or three-plus actions on one card
- `columns: 3` or `4` inside a `right` region
- Any of `className`, `style`, `color`, `width`, `variant`, `size` on a card
- A duplicated card `id` within one grid (breaks the React key and the query key)

## Constraints & Boundaries

- Do not add properties to `card` or `cardGridBlock`: `additionalProperties: false`, and the
  schema, `types.ts` and `blocks.tsx` move together.
- Do not edit `src/components/ui/AppCard.tsx`, `CardGrid.tsx` or `src/styles/tokens.css` from
  this skill; a look change is a design-system decision a human makes once for the whole app.
- Do not invent an `endpoint` id or a `select` path, read `src/api/api-catalog.json`.
- Do not use `iconName` values outside `ICON_REGISTRY`; the runtime fallback hides the typo.
- Do not nest a `cardGrid` in a `cardGrid`, or wrap cards in a `section` expecting containment.
- Do not use a card grid to render a list of records, that is a `table` (see `ui-table`).

## Error Recovery

1. **Card shows `, `** → the `select` path missed, the value is `null`, `format: number` got a
   non-numeric string, or `format: count` got a non-array. Check the path against the
   endpoint's `fields` list. A permanent `…` means the query never settles, an API problem.
2. **The literal metric is ignored** → the card also has a `binding`. Remove one.
3. **The delta is missing** → there is no `metric`/`binding`, so `AppCard` never renders the
   delta row.
4. **The delta is the wrong colour** → `trend` is directional, not evaluative. `down` is always
   red. If that reads wrong for this metric, drop the delta rather than lie about direction.
5. **Cards are different heights** → they are not; `CardGrid` is `items-stretch` and `AppCard`
   is `h-full`. What varies is the content, usually a two-line `description` on one card only.
6. **The last row has one lonely card** → the card count is not a multiple of `columns`.
   Re-pick `columns`, or add/remove a card and say which you did.
7. **`ui:verify` rejects the icon or the endpoint** → the name is not in `ICON_REGISTRY` /
   `api-catalog.json`. Swap to a real one; adding to either registry is a human change.
