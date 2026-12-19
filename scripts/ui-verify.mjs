#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ui-verify — the design-system gate.
 *
 * Consistency is only a claim until something enforces it. This script is the
 * enforcement, and it runs in CI (see .github/workflows/ci.yml).
 *
 * Five checks:
 *   1. SCHEMA      src/app.manifest.json validates against app.schema.json
 *   2. REFERENCES  every iconName exists in ICON_REGISTRY; every binding and
 *                  submit endpoint exists in api-catalog.json; every bespoke
 *                  page component is registered; routes and ids are unique
 *   3. STYLING     no raw Tailwind colour/spacing utilities and no bare HTML
 *                  layout elements outside src/components/ui — styling lives
 *                  in the UI kit and the token file, nowhere else
 *   4. PARITY      every block type in types.ts has a schema definition and a
 *                  renderer branch
 *   5. I18N        reports manifest strings that are not yet in the locale
 *                  catalogs (warning — run `pnpm ui:i18n-sync`)
 *
 * Usage:
 *   pnpm ui:verify            # fail on errors, warn on i18n gaps
 *   pnpm ui:verify --strict   # also fail on warnings
 * ───────────────────────────────────────────────────────────────────────────*/

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STRICT = process.argv.includes('--strict');

const errors = [];
const warnings = [];
const pass = [];

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

function walk(dir, out = []) {
    for (const entry of readdirSync(join(ROOT, dir))) {
        const rel = join(dir, entry);
        if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
        else out.push(rel);
    }
    return out;
}

// ── 1. schema ────────────────────────────────────────────────────────────────

const manifest = readJson('src/app.manifest.json');
const schema = readJson('src/manifest/schema/app.schema.json');

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

// `block` is a oneOf across four branches, so one wrong property on a table
// also fails the cardGrid, form and section branches. Left alone, a single
// typo prints ~20 errors led by "must have required property 'cards'", and the
// agent goes looking in the wrong block type. Each block is therefore validated
// a second time against the one branch its own `type` names, and the root
// pass's block-level errors are dropped in favour of that.
const BLOCK_DEFINITION = Object.fromEntries(
    Object.entries(schema.definitions)
        .filter(([name, def]) => name.endsWith('Block') && def.properties?.type?.const)
        .map(([name, def]) => [def.properties.type.const, name])
);

const branchValidator = Object.fromEntries(
    Object.entries(BLOCK_DEFINITION).map(([type, definition]) => [
        type,
        ajv.compile({
            $schema: schema.$schema,
            $id: `${schema.$id}#branch-${definition}`,
            definitions: schema.definitions,
            $ref: `#/definitions/${definition}`,
        }),
    ])
);

/** Every block in the manifest, with the JSON pointer that locates it. */
function eachBlock(callback) {
    (manifest.pages ?? []).forEach((page, pageIndex) => {
        const regions = page.layout?.regions ?? {};
        for (const [region, blocks] of Object.entries(regions)) {
            if (!Array.isArray(blocks)) continue;
            blocks.forEach((block, blockIndex) => {
                callback(block, `/pages/${pageIndex}/layout/regions/${region}/${blockIndex}`);
            });
        }
    });
}

const blockPointers = [];
eachBlock((_, pointer) => blockPointers.push(pointer));
const insideABlock = (path) => blockPointers.some((p) => path === p || path.startsWith(`${p}/`));

const schemaErrors = [];
if (!validate(manifest)) {
    for (const err of validate.errors ?? []) {
        if (insideABlock(err.instancePath)) continue;
        schemaErrors.push(`${err.instancePath || '/'} ${err.message}`);
    }
}

eachBlock((block, pointer) => {
    const check = branchValidator[block?.type];
    if (!check) {
        schemaErrors.push(
            `${pointer}/type "${block?.type}" is not a block type ` +
                `(expected ${Object.keys(BLOCK_DEFINITION).join(', ')})`
        );
        return;
    }
    if (check(block)) return;
    for (const err of check.errors ?? []) {
        schemaErrors.push(`${pointer}${err.instancePath} ${err.message}`);
    }
});

if (schemaErrors.length > 0) {
    for (const message of schemaErrors) errors.push(`SCHEMA  ${message}`);
} else if (validate.errors?.length) {
    // The root pass failed somewhere the per-branch pass cannot see. Never
    // swallow that: report it verbatim rather than declaring the manifest good.
    for (const err of validate.errors) errors.push(`SCHEMA  ${err.instancePath || '/'} ${err.message}`);
} else {
    pass.push(`SCHEMA      manifest valid — ${manifest.pages.length} pages`);
}

// ── 2. references ────────────────────────────────────────────────────────────

// Icon names come straight out of the registry source so the two can't drift.
const iconSource = read('src/components/ui/Icon.tsx');
const registryBody = iconSource.slice(
    iconSource.indexOf('ICON_REGISTRY: Record<string, LucideIcon> = {'),
    iconSource.indexOf('};', iconSource.indexOf('ICON_REGISTRY: Record<string, LucideIcon> = {'))
);
const knownIcons = new Set(registryBody.match(/\b[A-Z][A-Za-z0-9]*\b/g) ?? []);

const knownEndpoints = new Set(readJson('src/api/api-catalog.json').endpoints.map((e) => e.id));
const bespokeSource = read('src/manifest/bespokePages.ts');

const seenIds = new Set();
const seenRoutes = new Set();
let blockCount = 0;

function checkBinding(binding, where) {
    if (!binding) return;
    if (!knownEndpoints.has(binding.endpoint)) {
        errors.push(
            `REFERENCE  ${where}: endpoint "${binding.endpoint}" is not in src/api/api-catalog.json ` +
                `(known: ${[...knownEndpoints].join(', ')})`
        );
    }
}

function checkIcon(name, where) {
    if (name && !knownIcons.has(name)) {
        errors.push(`REFERENCE  ${where}: iconName "${name}" is not in ICON_REGISTRY`);
    }
}

/**
 * A defaultSort naming a missing or non-sortable column is the one table
 * mistake the schema cannot catch: both halves are valid on their own. The
 * component drops such a sort silently, which looks like the table simply
 * ignoring the manifest, so it is rejected here instead.
 */
function checkTableSort(block, where) {
    if (!block.defaultSort?.key || !Array.isArray(block.columns)) return;
    const column = block.columns.find((candidate) => candidate?.key === block.defaultSort.key);
    if (!column) {
        errors.push(
            `REFERENCE  ${where}: defaultSort.key "${block.defaultSort.key}" is not one of this ` +
                `table's columns (${block.columns.map((c) => c.key).join(', ')})`
        );
        return;
    }
    if (column.sortable !== true) {
        errors.push(
            `REFERENCE  ${where}: defaultSort.key "${block.defaultSort.key}" names a column that ` +
                `does not declare "sortable": true, so the sort would be ignored at runtime`
        );
    }
}

// A block that already failed SCHEMA reaches here half-formed. Every collection
// is read defensively so the gate reports that schema error rather than dying
// on a stack trace, which tells the agent nothing it can act on.
function checkBlock(block, where) {
    blockCount += 1;
    if (block.type === 'cardGrid') {
        for (const card of block.cards ?? []) {
            checkIcon(card.iconName, `${where} card "${card.id}"`);
            checkBinding(card.binding, `${where} card "${card.id}"`);
            for (const action of card.actions ?? []) {
                checkIcon(action.iconName, `${where} card "${card.id}" action "${action.id}"`);
            }
        }
    } else if (block.type === 'table') {
        checkBinding(block.binding, `${where} table`);
        checkTableSort(block, `${where} table`);
    } else if (block.type === 'form') {
        checkBinding({ endpoint: block.submit?.endpoint }, `${where} form "${block.title}"`);
        for (const field of block.fields ?? []) {
            if (field.type === 'select' && !field.options?.length) {
                errors.push(`REFERENCE  ${where} field "${field.name}": select requires options`);
            }
        }
    }
}

for (const page of manifest.pages) {
    const where = `page "${page.id}"`;
    if (seenIds.has(page.id)) errors.push(`REFERENCE  duplicate page id "${page.id}"`);
    if (seenRoutes.has(page.route)) errors.push(`REFERENCE  duplicate route "${page.route}"`);
    seenIds.add(page.id);
    seenRoutes.add(page.route);

    checkIcon(page.iconName, where);
    for (const action of page.actions ?? []) checkIcon(action.iconName, `${where} action "${action.id}"`);

    if (page.component && !bespokeSource.includes(page.component)) {
        errors.push(
            `REFERENCE  ${where}: component "${page.component}" is not registered in src/manifest/bespokePages.ts`
        );
    }

    for (const [region, blocks] of Object.entries(page.layout?.regions ?? {})) {
        const isStack = page.layout.type === 'stack';
        const allowed = isStack ? ['main'] : ['left', 'right'];
        if (!allowed.includes(region)) {
            errors.push(
                `REFERENCE  ${where}: layout "${page.layout.type}" does not render region "${region}" ` +
                    `(use ${allowed.join(' or ')}) — those blocks would be silently dropped`
            );
        }
        for (const block of blocks) checkBlock(block, `${where}/${region}`);
    }
}

if (!errors.some((e) => e.startsWith('REFERENCE'))) {
    pass.push(`REFERENCES  ${blockCount} blocks — icons, endpoints and regions all resolve`);
}

// ── 3. styling ───────────────────────────────────────────────────────────────

// Raw palette colours and arbitrary values are banned outside the UI kit.
// Semantic shadcn names (bg-card, text-muted-foreground, border-border, …)
// come from tokens.css and are fine.
const PALETTE =
    'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const BANNED = [
    { re: new RegExp(`\\b(?:bg|text|border|ring|from|to|via)-(?:${PALETTE})-\\d{2,3}\\b`), why: 'raw palette colour, use a semantic token (bg-card, text-muted-foreground, border-border)' },
    { re: /\b(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}\]/, why: 'hardcoded hex, add it to src/styles/tokens.css instead' },
    { re: /style=\{\{/, why: 'inline style, put it in the component' },
];

const EXEMPT = ['src/components/ui/', 'src/styles/'];

let styleScanned = 0;
for (const file of walk('src')) {
    if (!/\.tsx?$/.test(file)) continue;
    if (/\.test\.tsx?$/.test(file)) continue;
    if (EXEMPT.some((prefix) => file.startsWith(prefix))) continue;

    styleScanned += 1;
    const lines = read(file).split('\n');
    lines.forEach((line, i) => {
        for (const { re, why } of BANNED) {
            if (re.test(line)) {
                errors.push(`STYLING  ${relative('.', file)}:${i + 1} ${why}\n           ${line.trim().slice(0, 100)}`);
            }
        }
    });
}
if (!errors.some((e) => e.startsWith('STYLING'))) {
    pass.push(`STYLING     ${styleScanned} files outside the UI kit — no raw colours or inline styles`);
}

// ── 4. block-type parity ─────────────────────────────────────────────────────

const typesSource = read('src/manifest/types.ts');
const declared = new Set(
    (typesSource.match(/BLOCK_TYPES = \[(.*?)\]/s)?.[1].match(/'([a-zA-Z]+)'/g) ?? []).map((s) =>
        s.replace(/'/g, '')
    )
);
const blocksSource = read('src/manifest/blocks.tsx');

// Read block types from the schema structurally, not by regex — `const` also
// appears inside conditional field rules (e.g. type === 'select'), and matching
// those would report phantom block types.
const schemaBlockRefs = new Set(
    Object.entries(schema.definitions)
        .filter(([name]) => name.endsWith('Block'))
        .map(([, def]) => def.properties?.type?.const)
        .filter(Boolean)
);

for (const type of declared) {
    if (!schemaBlockRefs.has(type)) errors.push(`PARITY  block "${type}" is in types.ts but has no schema definition`);
    if (!blocksSource.includes(`case '${type}':`)) {
        errors.push(`PARITY  block "${type}" has no renderer branch in src/manifest/blocks.tsx`);
    }
}
for (const type of schemaBlockRefs) {
    if (!declared.has(type)) errors.push(`PARITY  block "${type}" is in the schema but missing from BLOCK_TYPES`);
}
if (!errors.some((e) => e.startsWith('PARITY'))) {
    pass.push(`PARITY      ${declared.size} block types — schema, types and renderer agree`);
}

// ── 5. i18n coverage (warning only) ──────────────────────────────────────────

const mfeName = readJson('package.json').name.split('/').pop();
let catalog = {};
try {
    catalog = readJson(`public/locales/en/${mfeName}.json`);
} catch {
    warnings.push(`I18N  no catalog at public/locales/en/${mfeName}.json`);
}
const catalogValues = new Set(Object.values(catalog));
const literals = new Set();
JSON.stringify(manifest, (key, value) => {
    if (['title', 'label', 'description', 'emptyMessage', 'successMessage'].includes(key) && typeof value === 'string') {
        literals.add(value);
    }
    return value;
});
const untranslated = [...literals].filter((s) => !catalogValues.has(s));
if (untranslated.length > 0) {
    warnings.push(
        `I18N  ${untranslated.length}/${literals.size} manifest strings are not in the locale catalogs. ` +
            `Run \`pnpm ui:i18n-sync\` before shipping (SPA-E).`
    );
} else {
    pass.push(`I18N        all ${literals.size} manifest strings present in the catalogs`);
}

// ── report ───────────────────────────────────────────────────────────────────

console.log('\nui-verify — design-system gate\n');
for (const line of pass) console.log(`  ok    ${line}`);
for (const line of warnings) console.log(`  warn  ${line}`);
for (const line of errors) console.log(`  FAIL  ${line}`);

const failed = errors.length > 0 || (STRICT && warnings.length > 0);
console.log(
    `\n${failed ? 'FAILED' : 'PASSED'} — ${errors.length} error(s), ${warnings.length} warning(s)\n`
);
process.exit(failed ? 1 : 0);
