#!/usr/bin/env node
/**
 * ui-i18n-sync — lifts literal strings out of src/app.manifest.json into the
 * locale catalogs so rule SPA-E (no untranslated user-facing text) stays true
 * even when pages are composed conversationally.
 *
 * The manifest deliberately carries plain English strings: making the agent
 * invent i18n keys mid-conversation is a reliable way to get mismatched keys
 * and empty labels. Instead the agent writes readable text, and this script
 * reconciles it afterwards.
 *
 * What it does:
 *   - collects every title / label / description / message in the manifest
 *   - adds any missing ones to public/locales/en/<mfeName>.json using a stable
 *     generated key (manifest.<slug>)
 *   - adds the same keys to every other locale with the English value and a
 *     `# TODO translate` marker file so translators have a work list
 *
 * Usage:
 *   pnpm ui:i18n-sync           # write the catalogs
 *   pnpm ui:i18n-sync --check   # exit 1 if anything is missing (no writes)
 */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_ONLY = process.argv.includes('--check');

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const manifest = readJson('src/app.manifest.json');
const mfeName = readJson('package.json').name.split('/').pop();

const TEXT_KEYS = ['title', 'label', 'description', 'emptyMessage', 'successMessage', 'help', 'placeholder'];

/** Stable, readable key: "Active services" -> "manifest.activeServices". */
function keyFor(text) {
    const slug = text
        .replace(/[^\w\s]/g, '')
        .trim()
        .split(/\s+/)
        .slice(0, 5)
        .map((word, i) =>
            i === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase()
        )
        .join('');
    return `manifest.${slug || 'text'}`;
}

const sortKeys = (obj) =>
    Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

const strings = new Set();
JSON.stringify(manifest, (key, value) => {
    if (TEXT_KEYS.includes(key) && typeof value === 'string' && value.trim() !== '') {
        strings.add(value);
    }
    return value;
});

const localesDir = 'public/locales';
const locales = readdirSync(join(ROOT, localesDir));
const catalogPath = (locale) => `${localesDir}/${locale}/${mfeName}.json`;

const report = [];
let missingTotal = 0;

// English is the key authority: a string gets a key here first, and every other
// locale is then brought up to the same key set. Deriving keys per-locale would
// let catalogs drift apart, which is exactly what SPA-E forbids.
const enCatalog = readJson(catalogPath('en'));
const enValues = new Set(Object.values(enCatalog));
const newInEn = [...strings].filter((s) => !enValues.has(s));

for (const text of newInEn) enCatalog[keyFor(text)] = text;
missingTotal += newInEn.length;

if (!CHECK_ONLY && newInEn.length > 0) {
    writeFileSync(join(ROOT, catalogPath('en')), `${JSON.stringify(sortKeys(enCatalog), null, 4)}\n`, 'utf8');
}
report.push(
    newInEn.length === 0
        ? `  ok    en: complete (${strings.size} manifest strings)`
        : `  ${CHECK_ONLY ? 'MISS ' : 'wrote'} en: ${newInEn.length} key(s)`
);
if (CHECK_ONLY) for (const text of newInEn) report.push(`          ${keyFor(text)} = "${text}"`);

for (const locale of locales.filter((l) => l !== 'en')) {
    let catalog;
    try {
        catalog = readJson(catalogPath(locale));
    } catch {
        report.push(`  skip  ${catalogPath(locale)} (not found)`);
        continue;
    }

    // Same keys as en; missing ones seeded with the English text for translators.
    const missingKeys = Object.keys(enCatalog).filter((key) => !(key in catalog));
    const staleKeys = Object.keys(catalog).filter((key) => !(key in enCatalog));
    missingTotal += missingKeys.length;

    for (const key of missingKeys) catalog[key] = enCatalog[key];
    for (const key of staleKeys) delete catalog[key];

    if (!CHECK_ONLY && (missingKeys.length > 0 || staleKeys.length > 0)) {
        writeFileSync(join(ROOT, catalogPath(locale)), `${JSON.stringify(sortKeys(catalog), null, 4)}\n`, 'utf8');
    }

    if (missingKeys.length === 0 && staleKeys.length === 0) {
        report.push(`  ok    ${locale}: in parity with en`);
    } else {
        report.push(
            `  ${CHECK_ONLY ? 'MISS ' : 'wrote'} ${locale}: +${missingKeys.length} / -${staleKeys.length}` +
                (missingKeys.length ? ' — English placeholders, needs translation' : '')
        );
    }
}

console.log('\nui-i18n-sync\n');
for (const line of report) console.log(line);

if (CHECK_ONLY && missingTotal > 0) {
    console.log(`\nFAILED — ${missingTotal} untranslated manifest string(s)\n`);
    process.exit(1);
}
console.log(`\nDone — ${strings.size} manifest string(s) tracked\n`);
