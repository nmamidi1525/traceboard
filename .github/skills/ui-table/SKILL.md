---
name: ui-table
description: Adds and edits table blocks in traceboard's src/app.manifest.json, the read-only DataTable with opt-in sorting and pagination. Covers the column schema, the binding + select pattern for array responses, text/number/badge formatting and the badge tone map, alignment, sortable columns, defaultSort, pageSize, emptyMessage, and the loading/empty/error states. Also covers what is deliberately NOT implemented, row selection, CSV export, filtering, row actions and expandable rows, and how to decline those instead of faking them. Use for "a table", "rows", "a list of records", "sort by", "paginate", or "grid" meaning records rather than cards.
model_tier: balanced
context_load:
  - src/app.manifest.json
  - src/manifest/schema/app.schema.json
  - src/components/ui/DataTable.tsx
  - src/api/api-catalog.json
  - src/manifest/blocks.tsx
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Choosing a `select` path against an endpoint whose array location is not documented in api-catalog.json
  - A request that needs selection, export or filtering, decide whether to decline or route to the eject path
---

# UI Table

## What this milestone ships

`DataTable` (`src/components/ui/DataTable.tsx`) renders:

- a header row from `columns[]`, with uppercase labels and per-column alignment
- one row per record, with `text` / `number` / `badge` cell formatting
- **column sorting**, opt-in per column, client-side over the rows already fetched
- **pagination**, opt-in per table, client-side, with a range readout and prev/next
- a four-bar animated **loading skeleton** with `role="status"` + `aria-live="polite"`
- an **empty state** when the array is empty
- an **error state** when the query fails

Both sorting and pagination are **opt-in**. A table that asks for neither renders exactly the
markup it did before those features existed, and a table's behaviour is therefore readable
from its own block rather than from the component's defaults. That is the whole reason they
are manifest fields and not automatic.

It still does **not** implement:

| Feature | Status |
|---|---|
| Row selection / checkboxes / bulk actions | not implemented |
| CSV / Excel export | not implemented |
| Filtering, search, column visibility, resizing, reordering | not implemented |
| Row click-through, row actions, expandable rows | not implemented |
| Sticky headers, virtualisation, footer totals | not implemented |
| Server-side sorting or paging (query params to the API) | not implemented |

There is no manifest field that turns any of those on, and inventing one fails
`pnpm ui:verify`. See "Not yet supported" at the end for exactly what to say when asked.

## When to Use

- "A table", "rows", "a list of records", "columns of data", "show me the services"
- "Sort by X", "highest first", "paginate that", "ten per page"
- "A grid" that means records, not cards. The ambiguity rule lives in
  `ui-composer.agent.md`; if the user has not said table/rows/columns-of-data and has not
  named an array endpoint, ask which they mean before reaching for this skill
- Adding, removing or reordering columns on an existing table
- Explaining why the table cannot be filtered or exported

## The block

| Field | Req | Type | Notes |
|---|---|---|---|
| `type` | yes | `"table"` | Literal |
| `title` | no | string | Renders in a bordered strip above the table, and doubles as the `<caption>` for screen readers |
| `columns` | yes | array, `minItems: 1` | Header order = render order |
| `binding` | yes | object | `{ endpoint, select?, format? }`: must resolve to an **array** |
| `defaultSort` | no | object | `{ key, direction }`. `key` must name a column with `sortable: true` |
| `pageSize` | no | `5` \| `10` \| `25` \| `50` \| `100` | Rows per page. Omit for one un-paginated page |
| `emptyMessage` | no | string | Default: `"No records to display"` |

Property order is `type`, `title`, `columns`, `binding`, `defaultSort`, `pageSize`,
`emptyMessage`.

> **Note on the existing manifest.** The `services` page today writes `binding` **before**
> `columns`. New blocks should follow schema order; normalise that one only if you are already
> editing it, so the fix does not arrive as unrelated diff noise.

### Columns

| Field | Req | Notes |
|---|---|---|
| `key` | yes | Property name on each row object. Must match the API field exactly, case-sensitive |
| `label` | yes | Header text. Rendered uppercase by the component; write it in sentence case |
| `align` | no | `left` (default) \| `right` |
| `format` | no | `text` (default) \| `number` \| `badge` |
| `sortable` | no | `true` only. See below |

Property order: `key`, `label`, `align`, `format`, `sortable`.

**`"sortable": false` is not expressible**, and the schema rejects it. A column either carries
`"sortable": true` or omits the property. One way to say each thing is what makes the same
request produce the same bytes twice.

One behaviour that comes from `DataTable`, not from you:

- **A `key` that does not exist on the row renders an empty cell**, not an error.
  `String(value ?? '')` is the fallback for `text`, so a typo is a silently blank column, and
  a blank column sorts as all-blank. Check every `key` against the endpoint's `fields` list in
  `src/api/api-catalog.json`.

Rows are keyed internally by their position in the API response, not by the first column and
not by their position on screen, so sorting and paging move rows rather than rewriting them.
You do not need a unique id column for correctness. Put the id first anyway, because it is
what a reader scans for.

## Binding an array

```json
"binding": {
  "endpoint": "service-catalog",
  "select": "services"
}
```

`blocks.tsx` resolves it in four steps:

1. `resolveEndpoint(binding.endpoint)`: the id must exist in `src/api/api-catalog.json`. An
   unknown id renders an `EmptyState` with `tone="error"`: *"Unknown endpoint"*.
2. `useApiQuery` fetches the resolved `path` through `src/api/httpClient.ts`: base URL, auth
   header, `ApiError` typing all handled.
3. `selectPath(query.data, binding.select)` walks the dot path without throwing.
4. `Array.isArray(selected) ? selected : []`: **anything that is not an array becomes zero
   rows.**

Step 4 is the one that bites. `service-catalog` returns
`{ "services": [ … ] }`, so **`"select": "services"` is mandatory**: omit it and the selected
value is the wrapper object, which is not an array, so the table renders its empty state while
the request succeeded perfectly.

The catalog records this for you. `service-catalog` declares `"returns": "array"` and
`"select": "services"`. Read those two fields before writing a binding.

`binding.format` (`text`/`number`/`count`) exists for **card** metrics and is meaningless on a
table binding, because the array is consumed as rows. Omit it. Per-column formatting is
`columns[].format`, which is a different enum.

### Endpoints usable as a table source today

| endpoint | `select` | Rows | Row fields |
|---|---|---|---|
| `service-catalog` | `services` | 28 | `id`, `name`, `site`, `plan`, `status`, `subscribers`, `throughputMbps` |
| `dashboard-summary` | n/a | n/a | Object of scalars, no array anywhere. Not a table source |
| `provisioning-requests` | n/a | n/a | POST. Not a table source |

**There is exactly one array endpoint.** If a user wants a table of something else, say so and
note that adding an endpoint to `src/api/api-catalog.json` (and a fixture under `public/api/`)
is a human code change owned by `@spa-developer`.

## Cell formatting

| `format` | Renders | Use for |
|---|---|---|
| *(omitted)* / `text` | `String(value ?? '')` | Ids, names, free text |
| `number` | `Number(value).toLocaleString('en-US')`, falling back to the raw string when not finite | Counts, throughput, currency-free figures |
| `badge` | A tinted pill, tone chosen from the value | Status, state, health |

Pair `format: "number"` with `align: "right"`: the component adds `tabular-nums` on
right-aligned cells, so digits line up column-wise. A right-aligned `text` column gets the same
treatment, which is usually wrong for prose.

`format` also picks the comparator when the column sorts. See "Sorting" below.

### The badge tone map

`BADGE_TONE` in `DataTable.tsx` keys on the **lowercased** cell value:

| Value (lowercased) | Tone |
|---|---|
| `active`, `live` | success (green) |
| `pending`, `scheduled` | warning (amber) |
| `inactive` | neutral grey |
| `failed` | danger (red) |
| *anything else* | falls back to the **neutral grey** `inactive` tone |

The fixture's `services` array uses `Live`, `Provisioning`, `Scheduled` and `Failed`. Three of
those are mapped; **`Provisioning` is not**, so it renders grey. That is a real, visible
consequence of the map, and the fix is a `DataTable.tsx` change (a human decision), not a
manifest workaround.

Rules:

- Do not apply `badge` to a high-cardinality column. Every unmapped value is the same grey
  pill, so a badge column of names is just slower text.
- Do not rewrite server values to hit the tone map. The manifest cannot transform cell values,
  and pretending otherwise means editing the API.
- One badge column per table. Two competing colour scales stop signalling anything.

## Sorting

Add `"sortable": true` to a column and its header becomes a button. Clicking sorts ascending,
clicking again flips to descending, and choosing a different column starts that one at
ascending and releases the previous one. There is no third "unsorted" click: reverting to API
order would be a state the manifest cannot describe.

```json
{ "key": "subscribers", "label": "Subscribers", "align": "right", "format": "number", "sortable": true }
```

### What the comparator does

Chosen by the column's `format`, so you get the right one by describing the data correctly:

| `format` | Comparator |
|---|---|
| `number` | Numeric. `9` before `120` before `1840`. A non-numeric value in a `number` column falls back to text rather than becoming `NaN` and scrambling the column |
| `text`, `badge`, omitted | `Intl.Collator('en', { numeric: true })`. Natural order, so `SVC-2` comes before `SVC-10`, not after it |

Two guarantees worth knowing, because they are what make a sorted table trustworthy:

- **Blank cells sink to the bottom in both directions.** Flipping a column never fills the
  first screen with empty rows.
- **Ties keep the order the API returned.** The sort is stable, so the same data and the same
  sort always put the same rows in the same seats. Sorting by `plan` does not shuffle the
  accounts inside each plan on every click.

### `defaultSort`

Applies on first render:

```json
"defaultSort": { "key": "subscribers", "direction": "desc" }
```

`direction` is `"asc"` or `"desc"`. Not `"ascending"`, not `"descending"`, not `1`.

`defaultSort.key` **must name a column that declares `"sortable": true`**. Both halves are
valid JSON on their own, so the schema cannot catch the mismatch, and at runtime the component
drops the sort silently, which looks like the table ignoring the manifest. `pnpm ui:verify`
rejects it instead, with the column list in the message.

Set `defaultSort` when the user names an order ("highest first", "newest at the top", "sorted
by site"). Leave it off otherwise. API order is a defensible default, and an unrequested sort
is a decision the user did not make.

### When to make a column sortable

Default to `"sortable": true` on **every column**. On a 28-row service catalog there is no
column a user will not want to reorder by at some point, and a header that does nothing when
clicked is worse than one that sorts something mildly useful.

The exception is a column of long free text, a description or a note, where alphabetical order
carries no meaning and the header button is just noise. Leave those off.

## Pagination

Set `pageSize` and the table shows that many rows with a pager beneath it: a
`1-10 of 28` range readout, plus Previous and Next.

```json
"pageSize": 10
```

Allowed values are `5`, `10`, `25`, `50` and `100`. An arbitrary number is rejected by the
schema, which is deliberate: a closed set is one the agent cannot drift on.

Behaviour that is the component's, not yours:

- **The pager only appears when there is more than one page.** `pageSize: 25` on a 6-row
  response renders no pager at all, which is why the value has to match the data.
- **Sorting resets to page 1.** A new sort re-shuffles every row, so staying on page 3 would
  show results the user never asked to be near.
- **Paging follows the sorted order**, not the API order.
- **A refetch that shrinks the array clamps to the last page that exists**, rather than
  painting a blank page.
- The range readout is `aria-live="polite"`, so a screen reader hears the new range on each
  page change.

Choosing a value:

| Where | Default |
|---|---|
| `main` region of a `stack` page | `10` (28 fixture rows gives 3 pages, so the pager is visible) |
| `left` or `right` region of a two-column page | `5` |
| A source that cannot exceed roughly 15 rows | Omit `pageSize` entirely |

Do not set `pageSize` larger than the row count and call the table paginated. It is not, and
the demo will show no pager.

## Loading, empty and error

Three states, all owned by the component; nothing in the manifest selects between them.

- **Error**: `query.isError` passes `error.message` through, and the table is replaced by an
  `EmptyState` with `tone="error"` (`role="alert"`), titled *"Could not load data"*. The error
  wins over every other state.
- **Loading**: four pulsing bars inside a `Surface`, `role="status"` + `aria-live="polite"`
  with an `sr-only` "Loading". No layout jump when the rows arrive.
- **Empty**: `rows.length === 0` renders `EmptyState` with your `emptyMessage`.

`emptyMessage` is the one you control, so make it say something. `"No services provisioned
yet"` tells the user the request worked and there is nothing there; the default `"No records to
display"` reads like a bug. It is also what the user sees when the binding is misconfigured,
which is why an empty table and a broken `select` look identical.

## Accessibility, free

Supplied by `DataTable`; you cannot lose it from the manifest.

- A real `<table>` with `<thead>`/`<tbody>` and `scope="col"` on every header cell.
- A `<caption class="sr-only">`: `blocks.tsx` passes `block.title` as both the visible title
  and the caption, so the table is announced by name even when the title strip is visible.
- `aria-sort` on every sortable header, `"none"` until it is used and then `"ascending"` or
  `"descending"`. A column that did not opt in carries no `aria-sort` at all, rather than
  announcing itself as sortable-but-unsorted.
- The pager is a `<nav aria-label="Table pagination">` whose range readout is `aria-live`.
- Loading is announced (`role="status"`, `aria-live="polite"`); errors are announced
  (`role="alert"`).
- Horizontal overflow scrolls inside the panel rather than blowing out the page.

The only thing you supply is a **meaningful `label` per column and a `title` per table**. If
you omit `title`, the caption is empty and the table is announced as "table" and nothing else,
so always set one.

## A complete table block

The `services` page's table, sortable and paginated:

```json
{
  "type": "table",
  "title": "Provisioned services",
  "columns": [
    { "key": "id", "label": "Service ID", "sortable": true },
    { "key": "name", "label": "Account", "sortable": true },
    { "key": "site", "label": "Site", "sortable": true },
    { "key": "plan", "label": "Plan", "sortable": true },
    { "key": "status", "label": "Status", "format": "badge", "sortable": true },
    { "key": "subscribers", "label": "Subscribers", "align": "right", "format": "number", "sortable": true },
    { "key": "throughputMbps", "label": "Throughput (Mbps)", "align": "right", "format": "number", "sortable": true }
  ],
  "binding": {
    "endpoint": "service-catalog",
    "select": "services"
  },
  "defaultSort": { "key": "subscribers", "direction": "desc" },
  "pageSize": 10,
  "emptyMessage": "No services provisioned yet"
}
```

Seven columns is comfortable in a `stack` layout's `main` region. In the `right` region of a
`two-column-60-40` page, take three or four and drop `pageSize` to `5`: the panel scrolls
horizontally rather than wrapping, and a scrollbar under four sliver columns is not a table
anyone reads.

## When the user says "add a table" with no detail

Batch these, each with a default:

1. **Which records?**: "The only array endpoint in the catalog is `service-catalog`
   (`select: "services"`, 28 rows). Use it, or does a new endpoint need adding first?"
2. **Which columns?**: "All seven fields, or the four that fit a narrow region
   (`id`, `name`, `plan`, `status`)?"
3. **Title and empty message**: "`Provisioned services` / `No services provisioned yet`?"
4. **Formatting**: "`status` as a `badge`, `subscribers` and `throughputMbps` right-aligned
   numbers?"
5. **Sorting and paging**: "Every column sortable, 10 per page? And should it open sorted by
   anything in particular, or in API order?"
6. **Placement**: "The `main` region of a `stack` page?"

If the user asks for selection, export or filtering in the same breath, answer it in this same
batched turn. Do not let them discover it after the table lands.

## Not yet supported: say so rather than faking it

When a request needs row selection, bulk actions, CSV export, filtering, search, row actions,
expandable rows or server-side paging, do all three of these and nothing else:

1. **Decline plainly and immediately**, before writing any JSON:

   > *"The table sorts and paginates, both client-side over the rows already fetched. Row
   > selection, CSV export and filtering are not implemented, and there is no manifest field
   > that enables them. I can add the table now with the columns you want, sortable and paged;
   > export would be a `src/components/ui/DataTable.tsx` change."*

2. **Record it as follow-up work**, concretely: *"Follow-up: CSV export in `DataTable`
   (component change plus a manifest `exportable` flag on `tableBlock`, plus a
   schema/`types.ts` parity update). Owner: `@spa-developer`."* Put it in the turn's final
   section, where the agent's Output Format lists items requiring developer follow-up.

3. **Offer what does exist**, clearly labelled as a substitute:
   - `defaultSort` on the column they care about, which answers most "show me the worst ones"
     requests without any filtering
   - a `cardGrid` card with `format: "count"` for *"how many are there"*
   - `emptyMessage` for the zero-row case
   - the **eject path** for a genuinely interactive grid: a page with
     `"component": "ServicesGridPage"` registered in `src/manifest/bespokePages.ts`, keeping
     its route, nav entry and icon while a human writes the interaction. Bespoke pages still
     build from `src/components/ui`: `pnpm ui:verify` checks that.

Never do any of these:

- add `selectable`, `exportable`, `filterable`, `searchable`, `onRowClick`, `stickyHeader` or
  any other property to a `table` block. `additionalProperties: false` rejects it, and if it
  did not, it would render nothing
- write `"sortable": false`, which the schema rejects. Omit the property
- pick a `pageSize` outside `5 | 10 | 25 | 50 | 100`
- point `defaultSort` at a column that did not opt in, which `ui:verify` rejects
- pre-sort by reordering the fixture in `public/api/services.json` and present it as a feature
- add a page-level `action` labelled "Export" with no `href`, which is a dead button
- describe filtering or selection in chat as arriving "once the data is wired up"

The honest "not yet" is the whole reason this system is trustworthy. A faked feature costs
more than the missing one.

## Decision Defaults

| Decision | Default |
|---|---|
| Endpoint | `service-catalog` with `"select": "services"`, the only array source |
| `select` | Always required for `service-catalog`; without it you get zero rows |
| Column count in `main` | All useful fields (up to about 7) |
| Column count in a narrow region | 3 to 4 |
| First column | The unique id, because it is what a reader scans for |
| `id`-like and text columns | `format` omitted (`text`), `align` omitted (left) |
| Numeric columns | `format: "number"` **and** `align: "right"` |
| Status columns | `format: "badge"`, one per table |
| `sortable` | `true` on every column, except long free-text columns |
| `defaultSort` | Omitted, unless the user named an order |
| `pageSize` | `10` in `main`, `5` in a narrow region, omitted under about 15 rows |
| `title` | Always set one, it is also the screen-reader caption |
| `emptyMessage` | Always set one, specific to the data |
| `binding.format` | Omit, it is a card concept |
| Selection / export / filtering | Decline, record as follow-up, offer the eject path |

## Common Rationalizations

- *"`service-catalog` returns an array, so I can skip `select`"*: it returns an **object**
  wrapping `services`. Skip it and every row disappears with no error.
- *"I'll bind the table to `dashboard-summary`"*: it is a flat object of scalars. Zero rows.
- *"`sortable: false` documents the intent nicely"*: the schema rejects it. Two ways to write
  the same table is exactly how byte-identical regeneration dies.
- *"`pageSize: 20` is close enough"*: it is not in the enum, and `ui:verify` fails.
- *"`pageSize: 25` on 28 rows shows pagination"*: it shows two pages, the second holding three
  rows. Use `10` if you want the pager to look like a pager.
- *"I'll set `defaultSort` on the id column without making it sortable, the user will never
  click it"*: `ui:verify` rejects it, and at runtime the sort is silently dropped.
- *"I'll add `filterable: true`; worst case it's ignored"*: `additionalProperties: false`
  rejects the block outright and `pnpm ui:verify` fails.
- *"I'll paginate by slicing the fixture"*: the fixture is not the product, and the next
  endpoint swap deletes the illusion.
- *"Badge every column so it looks richer"*: unmapped values all render the same grey pill.
- *"I'll rename the API's `Provisioning` to `Pending` so it goes amber"*: the manifest cannot
  transform values. Extend `BADGE_TONE` instead (a human change).
- *"A card grid with one card per service is basically a table"*: it is not, and it scales
  terribly. Use the table and note the missing features.

## Red Flags

- A `table` block with no `select` on a `service-catalog` binding
- `binding.endpoint` of `dashboard-summary` or `provisioning-requests`
- A `columns[].key` not in the endpoint's `fields` list (silently blank column)
- `"sortable": false`, or `sortable` on the block instead of on a column
- `defaultSort` whose `key` is not a column, or names a column without `"sortable": true`
- `defaultSort.direction` written as `ascending` / `descending` / `1` / `-1`
- `pageSize` outside `5 | 10 | 25 | 50 | 100`, or larger than the source can return
- `format: "number"` without `align: "right"`, or `align: "right"` on a text column
- More than one `badge` column, or a badge on a high-cardinality field
- Any of `selectable`, `exportable`, `filterable`, `searchable`, `onRowClick`, `stickyHeader`
- No `title`, or no `emptyMessage`
- `binding.format` set on a table binding
- Seven-plus columns inside a `right` region
- A chat reply promising selection, export or filtering

## Constraints & Boundaries

- Do not add properties to `tableBlock`, `tableColumn` or `tableSort`. Schema,
  `src/manifest/types.ts` and `DataTable.tsx` move together, and a parity test enforces it.
- Do not edit `src/components/ui/DataTable.tsx` or `src/styles/tokens.css` from this skill.
  Adding a comparator, a tone, a format or an export button is a design-system change a human
  makes once for the whole app.
- Do not edit fixtures under `public/api/` to change what a table shows or what order it
  shows it in.
- Do not invent an `endpoint` id; adding one is a code change owned by `@spa-developer` (see
  `.github/skills/spa-api-integration/SKILL.md`).
- Do not present unimplemented table features as available, forthcoming in this change, or
  enabled by a manifest flag.

## Error Recovery

1. **"Unknown endpoint"**: `binding.endpoint` is not in `src/api/api-catalog.json`.
2. **The empty state shows although the API returned data**: `binding.select` did not resolve
   to an array. `service-catalog` needs `"select": "services"`.
3. **A column is blank for every row**: the `key` does not match the API field
   (case-sensitive). Compare against the endpoint's `fields` list.
4. **A number column shows the raw string**: `Number(value)` was not finite; the API is
   sending something non-numeric for that field. It sorts as text in that case.
5. **A badge is grey when it should be coloured**: the lowercased value is not in
   `BADGE_TONE` (`Provisioning` is the live example). Extending the map is a `DataTable.tsx`
   change.
6. **`ui:verify` says defaultSort names a column that does not declare sortable**: add
   `"sortable": true` to that column, or point `defaultSort` somewhere else. Do not delete the
   check.
7. **The header does not respond to clicks**: the column has no `"sortable": true`.
8. **No pager appears**: `pageSize` is greater than or equal to the number of rows the
   endpoint returned. Lower it, or drop it.
9. **A numeric column sorts 1, 120, 9**: the column is missing `format: "number"`, so it is
   being compared as text.
10. **The loading skeleton never goes away, or "Could not load data" appears**: the query
    never settled or threw. The message shown is the `ApiError` message; that is an API
    problem for `@spa-developer`, not a manifest one.
11. **The table scrolls horizontally in a narrow region**: too many columns. Cut some, or
    move the block to a `stack` page's `main`.
12. **`pnpm ui:verify` rejects the block**: almost always an invented property (a selection
    or export flag) or a missing `columns`/`binding`. The message names the exact JSON pointer
    and property. Remove it; do not loosen the schema.
