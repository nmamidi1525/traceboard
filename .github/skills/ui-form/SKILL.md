---
name: ui-form
description: Adds and edits form blocks in traceboard's src/app.manifest.json, the nine field types, when options is mandatory, the four built-in validators, the submit-disabled-until-required-complete behaviour, submit.endpoint resolution through src/api/api-catalog.json, successMessage and error surfacing, one vs two columns, and the accessibility guarantees Field/AppForm provide for free. Use when asked for a form, an intake or request form, "let users submit…", or a set of input fields.
model_tier: balanced
context_load:
  - src/app.manifest.json
  - src/manifest/schema/app.schema.json
  - src/components/ui/AppForm.tsx
  - src/components/ui/Field.tsx
  - src/api/api-catalog.json
context_skip:
  - node_modules/
  - dist/
  - coverage/
extended_thinking: false
extended_thinking_triggers:
  - Writing a `pattern` regular expression for a field (a wrong one blocks valid input silently)
  - A form whose fields do not line up with the target endpoint's `accepts` list
---

# UI Form

## Overview

A `form` block renders through `AppForm` (`src/components/ui/AppForm.tsx`), which renders each
field through `Field` (`src/components/ui/Field.tsx`) and submits through
`useApiMutation` against the endpoint the manifest names. State, validation, disabled logic,
the busy state, the error banner and the success banner all live in `AppForm`: the manifest
supplies **field definitions and a submit target**, nothing else.

There is one form component. There is no form layout, no fieldset, no step, no conditional
field, no cross-field rule. Every generated form in the app behaves identically, which is what
makes regenerating one safe.

## When to Use

- "A form", "a request form", "an intake form", "let them submit a…"
- Adding, removing or reordering fields on an existing form
- Wiring a form to a POST endpoint, or changing its success message
- Deciding one column vs two

## The block

| Field | Req | Type | Notes |
|---|---|---|---|
| `type` | ✅ | `"form"` | Literal |
| `title` | ✅ | string, non-empty | Rendered as an `h2` inside the form panel |
| `description` |, | string | Muted line under the title |
| `columns` |, | `1 \| 2` | Default `1`. Two columns only from `md` up |
| `fields` | ✅ | array, `minItems: 1` | Rendered in array order |
| `submit` | ✅ | object | `{ endpoint, method?, label, successMessage? }` |

Property order: `type`, `title`, `description`, `columns`, `fields`, `submit`.

## Field types

| `type` | Control | Notes |
|---|---|---|
| `text` | `<input type="text">` | The default when unsure |
| `email` | `<input type="email">` | **Also enables the email validator**: see below |
| `password` | `<input type="password">` | No strength meter, no confirm-field pairing |
| `number` | `<input type="number">` | The value is still a **string** in the submitted payload |
| `tel` | `<input type="tel">` | No formatting or masking; pair with `pattern` if you need a shape |
| `date` | `<input type="date">` | Native picker; submits `YYYY-MM-DD` |
| `textarea` | `<textarea rows={4}>` | Vertically resizable |
| `select` | `<select>` | **`options[]` is required** |
| `checkbox` | `<input type="checkbox">` | Boolean in the payload; label sits beside the box |

Field properties, in schema order:

| Field | Req | Notes |
|---|---|---|
| `name` | ✅ | `^[a-zA-Z][a-zA-Z0-9_]*$`. The payload key **and** the DOM `id`: unique within the form |
| `label` | ✅ | Non-empty. Visible, and bound to the control via `htmlFor` |
| `type` | ✅ | One of the nine above |
| `required` |, | Default `false`. Drives the `*`, the validator **and** the submit button |
| `placeholder` |, | On a `select` it becomes the empty first option's text (default `: `) |
| `help` |, | Muted hint under the control, wired to `aria-describedby` |
| `minLength` |, | Integer ≥ 1. Only applies to string values |
| `pattern` |, | Regex **source string**, e.g. `"^SVC-[0-9]{4}$"`: no slashes, no flags |
| `options` |, | `[{ value, label }]`. **Required when `type` is `select`** |

### When `options` is required

The schema enforces it conditionally: `if type === "select" then required: ["options"]`. A
select without options fails `pnpm ui:verify`, and would render as an empty dropdown.

`options` is ignored for every other type. There is no radio group, no multi-select, no
combobox, and no "other, please specify". A `select` with two options is how you express a
binary choice that is not a checkbox.

`Field` prepends an empty `<option value="">` using `placeholder` (or `: `). So a `required`
select starts empty and the submit button stays disabled until the user chooses, you do not
need, and must not add, a synthetic `{ "value": "", "label": "Select…" }` option.

## Validation

Four validators, all in `AppForm.validate()`. There are no others, and none are configurable.

| Trigger | Rule | Message |
|---|---|---|
| `required: true` | Non-checkbox: trimmed value ≠ `''`. Checkbox: must be `true` | `{label} is required` |
| `type: "email"` | `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` | `Enter a valid email address` |
| `minLength: n` | `value.length >= n` | `{label} must be at least {n} characters` |
| `pattern: "…"` | `new RegExp(pattern).test(value)` | `{label} is not in the expected format` |

Behaviour worth knowing before you fight it:

- **Only the first failing rule per field is reported**: `required` short-circuits, then
  email / minLength / pattern in that order, `else if` chained. A field never shows two errors.
- **Empty optional fields skip every rule.** `minLength`/`pattern`/email only run on a
  non-empty string, so an optional `email` field is valid when blank.
- **`required: true` on a checkbox means "must be ticked"**: the consent-box semantic. Do not
  mark an optional flag like `expedite` as required.
- Validation runs **on submit**, and then on every change for a field that has already errored
  (or once the form has been submitted once). The standard "don't nag until they've tried"
  behaviour, implemented once.
- Messages are generated from `label`, so a good label is the whole error-message strategy.
  There is no per-field custom message.

## The submit button

`AppForm` renders exactly one button: `type="submit"`, `variant="primary"`, label from
`submit.label`.

**It is disabled while any `required` field is empty.** Not invalid, *empty*: a non-checkbox
required field whose trimmed value is `''`, or a required checkbox that is not ticked. This is
computed on every render as `requiredComplete`, independent of the error map.

The consequences to explain when asked:

- A form with **no required fields** has a button that is enabled immediately.
- Format errors (bad email, failed pattern) do **not** disable the button, the user can press
  it, and validation surfaces the error inline. Only emptiness disables.
- While the mutation is in flight, `busy` is `true`: the button shows a spinner, is
  `aria-busy`, and every `Field` is disabled.

There is no cancel button, no reset, no secondary action, and no way to add one from the
manifest.

## `submit`

```json
"submit": {
  "endpoint": "provisioning-requests",
  "method": "POST",
  "label": "Submit request",
  "successMessage": "Request submitted to the provisioning queue."
}
```

| Field | Req | Notes |
|---|---|---|
| `endpoint` | ✅ | An **id** from `src/api/api-catalog.json`: never a URL, never a path |
| `method` |, | `POST` \| `PUT` \| `PATCH`. Default `POST` |
| `label` | ✅ | Non-empty. The button text |
| `successMessage` |, | Shown in a `role="status"` banner after a successful submit |

**Resolution.** `blocks.tsx` calls `resolveEndpoint(block.submit.endpoint)` and passes the
resolved `path` to `useApiMutation`, so the request goes through `src/api/httpClient.ts` with
the base URL, the `Authorization` header, JSON encoding and `ApiError` shaping already handled.
If the id is not in the catalog, the block renders an `EmptyState` with
`tone="error"` (*"Unknown endpoint"*) instead of a form. That is the renderer telling you the
id is wrong, not a bug.

**The only POST endpoint today is `provisioning-requests`**, which accepts `siteName`,
`contactEmail`, `plan`, `installDate`, `notes`, `expedite`. `dashboard-summary` and
`service-catalog` are GETs, do not submit to them. Match your field `name`s to the endpoint's
`accepts` list; a field the endpoint does not accept is silently dropped server-side, which is
the worst kind of wrong.

**Payload shape.** `AppForm` submits `Record<string, string | boolean>` keyed by field `name`.
Checkboxes are booleans; everything else (including `number` and `date`) is a string. There
is no coercion layer and no place in the manifest to add one.

**Feedback.** On failure, `AppForm` renders the `ApiError` message in a `role="alert"` banner
above the button. On success, `successMessage` in a `role="status"` banner. The form does
**not** clear, navigate, close, or invalidate a query, nothing in the manifest can express
that. If the user wants "redirect after submit", name the gap and offer the eject path.

## One vs two columns

`columns: 2` becomes `grid-cols-1 md:grid-cols-2`: one column on a phone, two from `md` up.
Fields flow left-to-right in array order; there is no row span, no "full width" field, and no
way to keep a `textarea` on its own line.

Use two columns when:

- the form has **five or more** short fields, **and**
- it sits in a `main` region or the `left` region of a two-column page

Use one column when:

- the form is in a narrow region (`right` of a 60-40 or 70-30 page)
- it has four or fewer fields
- it is mostly `textarea`s, half-width multi-line boxes read badly

The `requests` page today uses `columns: 2` with six fields in a 60% region; the pairing falls
out as siteName/contactEmail, plan/installDate, notes/expedite. Ordering fields so the pairs
make sense is the only layout control you have, use it.

## Accessibility, free

Everything below is a property of `Field` and `AppForm`. You get it by using the block and you
cannot lose it from the manifest, which is exactly why forms are generated, not hand-written.

- **Label association**: every control has `id={name}` and its `<label htmlFor={name}>`.
  Clicking the label focuses the control. This is why `name` must be unique in the form.
- **Required marking**: a `*` after the label, plus a submit disabled until it is filled.
- **`aria-invalid`**: `true` on the control exactly when that field has an error.
- **`aria-describedby`**: points at `{name}-error` and/or `{name}-help`, so a screen reader
  announces the hint and the error with the control instead of stranding them visually.
- **`role="alert"` on the inline field error** and on the submit-failure banner;
  **`role="status"`** on the success banner.
- **`aria-busy` on the submit button** while the mutation is pending, with every field
  disabled so a double submit is impossible.
- **`noValidate` on the `<form>`**: validation is the app's, so messages are consistent and
  translatable rather than browser- and locale-dependent.

The one thing you must supply: a **real `label`**. Every message, every association and every
announcement is built from it. A label of `"Field 1"` throws all of the above away.

## The provisioning-request form, in full

This is the `form` block on the `requests` page in `src/app.manifest.json` today. It exercises
six of the nine field types, both validator kinds, `help`, a `select` with `options`, and a
full `submit`:

```json
{
  "type": "form",
  "title": "New provisioning request",
  "description": "Submitted to the provisioning queue for scheduling.",
  "columns": 2,
  "fields": [
    {
      "name": "siteName",
      "label": "Site name",
      "type": "text",
      "required": true,
      "placeholder": "Cedar Ridge Senior Living"
    },
    {
      "name": "contactEmail",
      "label": "Site contact email",
      "type": "email",
      "required": true,
      "placeholder": "ops@example.com"
    },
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
    {
      "name": "installDate",
      "label": "Requested install date",
      "type": "date",
      "required": true
    },
    {
      "name": "notes",
      "label": "Site notes",
      "type": "textarea",
      "help": "Access constraints, existing infrastructure, anything the field team should know."
    },
    {
      "name": "expedite",
      "label": "Expedite this request",
      "type": "checkbox"
    }
  ],
  "submit": {
    "endpoint": "provisioning-requests",
    "method": "POST",
    "label": "Submit request",
    "successMessage": "Request submitted to the provisioning queue."
  }
}
```

Four required fields, so the button is disabled until `siteName`, `contactEmail`, `plan` and
`installDate` all have values. `notes` and `expedite` are optional and never gate it. Every
`name` appears in `provisioning-requests`'s `accepts` list, check that pairing every time.

## When the user says "add a form" with no detail

Batch these into one message, each with a default:

1. **What is it for, and where does it submit?**: "The only POST endpoint in the catalog is
   `provisioning-requests`. Use it, or is this a new endpoint someone needs to add first?"
2. **Which fields?**: "The endpoint accepts `siteName`, `contactEmail`, `plan`, `installDate`,
   `notes`, `expedite`. All six, or the four required ones?"
3. **Title and submit label**: "`New provisioning request` / `Submit request`?"
4. **Success message**: "`Request submitted to the provisioning queue.`?"
5. **Columns and placement**: "`columns: 2` in the `left` region of a `two-column-60-40`
   page?"

If the target endpoint does not exist, stop there. A form pointed at an invented id renders an
error panel; say plainly that the endpoint has to be added to `src/api/api-catalog.json` first
and that it is a human code change.

## Decision Defaults

| Decision | Default |
|---|---|
| `columns` | `1`; `2` only for 5+ short fields in a wide region |
| Field `type` when unstated | `text` |
| An email address | `type: "email"`: you get the validator for free |
| A yes/no | `checkbox`; a `select` with two options only when the choice is not a flag |
| A fixed set of values | `select` with explicit `options` |
| Free text over one line | `textarea` |
| `required` | Mirror the endpoint's mandatory inputs; optional otherwise |
| `placeholder` | On free-text fields, a realistic example, never a restatement of the label |
| `help` | Only where the label genuinely under-explains |
| `minLength` / `pattern` | Omit unless the user states a rule; a wrong regex blocks valid input |
| `method` | Omit it, `POST` is the default |
| `successMessage` | Always include one; a silent success reads as a broken button |
| Field order | Required first, in the order a human would fill them; optional last |
| Field `name` | camelCase matching the endpoint's `accepts` entry exactly |

## Common Rationalizations

- *"I'll add a Cancel button next to Submit"*, `AppForm` renders one button. A second is a
  component change. Likewise *"field B only shows when A is ticked"* and *"the end date must be
  after the start date"*: no conditional rendering, no cross-field rules.
- *"I'll set `type: 'number'` so I get a number in the payload"*, you get a string. The input
  mode changes; the value does not.
- *"A `pattern` for email is more precise than `type: email`"*, it also replaces a clear
  message with *"is not in the expected format"*. Use `type: "email"`.
- *"I'll POST to `service-catalog`, the path is right there"*, it is a GET returning a
  catalog. Submitting to it is a 405 at best.
- *"The form should redirect on success"*, nothing in the manifest navigates after a submit.
  `successMessage` is the whole feedback surface.
- *"I'll skip `label` and use `placeholder`"*, that removes the label association, the
  required marker and every validation message. Placeholders are not labels.
- *"I'll add a field the endpoint doesn't accept, in case it's useful"*, it is dropped
  silently, and the user believes they submitted it.

## Red Flags

- `type: "select"` with no `options`, or `options` on a non-select
- A `submit.endpoint` that is not in `src/api/api-catalog.json`, or a GET endpoint as a target
- A field `name` not in the endpoint's `accepts` list
- Duplicate `name` values in one form (breaks `htmlFor`, `aria-describedby` and the payload)
- A `name` that is not `^[a-zA-Z][a-zA-Z0-9_]*$`: kebab-case, a dot, a leading digit
- `pattern` written with slashes or flags (`"/^A-Z/i"`) instead of a bare source string
- A `label` that is a placeholder in disguise (`"e.g. ops@example.com"`)
- `required: true` on a genuinely optional checkbox
- `columns: 2` on a form of three fields, or in a narrow `right` region
- No `successMessage`
- Any expectation of conditional fields, steps, cross-field rules or post-submit navigation

## Constraints & Boundaries

- Do not add properties to `formBlock`, `formField` or `formSubmit`: `additionalProperties:
  false`, and schema/`types.ts`/`AppForm` move together.
- Do not edit `src/components/ui/AppForm.tsx` or `Field.tsx` from this skill. Adding a
  validator, a second button or a field type is a design-system change a human makes once.
- Do not invent a `submit.endpoint`; adding one to `src/api/api-catalog.json` is a code change
  belonging to `@spa-developer` (see `.github/skills/spa-api-integration/SKILL.md`).
- Do not describe behaviour the form does not have, no auto-save, no draft, no optimistic
  update, no query invalidation, no redirect.
- Do not put a secret, a token or a pre-filled credential in a `placeholder` or an `option`.
- Do not use a form as a filter bar for a table; the table does not read form state.

## Error Recovery

1. **The block renders "Unknown endpoint"** → `submit.endpoint` is not in
   `src/api/api-catalog.json`. Fix the id or have the endpoint added.
2. **`ui:verify` fails on a select** → `options` is missing. The schema's conditional rule
   requires it.
3. **The submit button never enables** → a `required` field is still empty. A required `select`
   starts on the empty option; a required `checkbox` must be ticked. Emptiness, not invalidity,
   is what disables it, so the converse (button enabled, submit shows errors) is expected.
4. **A field shows *"is not in the expected format"* for valid input** → the `pattern` is
   wrong, or was written as a JS literal with slashes/flags. It must be a bare source string.
5. **An optional email field never validates** → correct: empty optional values skip every
   rule.
6. **The submit succeeds but the server ignored a value** → the field `name` is not in the
   endpoint's `accepts` list, or a `number`/`date` arrived as a string the API drops silently.
   Compare the names literally.
7. **Focus jumps, or an error attaches to the wrong control** → duplicate `name` values, so two
   elements share an `id`.
8. **The success banner never appears** → `successMessage` is absent, or the mutation errored;
   the error banner is `role="alert"` above the button.
9. **Nothing happens after a successful submit** → by design. Post-submit navigation is not in
   the vocabulary; offer the eject path if it is genuinely required.
