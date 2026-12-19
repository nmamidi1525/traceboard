// Prints each feature's checkpoints from docs/specs/<feature>/tasks.md.
// Usage: pnpm sdd:status [feature]
import fs from 'node:fs';
import path from 'node:path';
const root = 'docs/specs';
const only = process.argv[2];
const features = fs.existsSync(root)
    ? fs.readdirSync(root).filter((f) => fs.statSync(path.join(root, f)).isDirectory())
    : [];
if (!features.length) { console.log('No features yet. Run /spec.'); process.exit(0); }
for (const f of features.filter((x) => !only || x === only)) {
    const file = path.join(root, f, 'tasks.md');
    if (!fs.existsSync(file)) { console.log(`${f}: no tasks.md`); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const cps = [...text.matchAll(/^##\s+(C\d+[^\n]*)\n[\s\S]*?Status:\s*\**([A-Za-z ()0-9-]+?)\**\s*(?:\(|$)/gm)];
    const done = cps.filter((m) => /^Done/i.test(m[2].trim())).length;
    console.log(`\n${f}  ${done}/${cps.length}`);
    for (const m of cps) console.log(`  ${m[1].trim().padEnd(50)} ${m[2].trim()}`);
}
