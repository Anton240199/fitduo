// Textinventar: sammelt alle sichtbaren Texte (siehe text-rules.mjs) und
// meldet Verstöße gegen die Sprachregeln.
// Aufruf: node scripts/text-inventory.mjs [--all]
//   ohne --all: nur Befunde; mit --all: komplettes Inventar (für die Durchsicht)
// Ergebnis zusätzlich in test-results/textinventar.tsv
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectTexts, findIssues } from './text-rules.mjs';

const root = process.cwd();
const out = collectTexts(root);
const findings = findIssues(out);

mkdirSync(join(root, 'test-results'), { recursive: true });
writeFileSync(join(root, 'test-results', 'textinventar.tsv'), out.map((o) => `${o.file}:${o.line}\t${o.text}`).join('\n'), 'utf8');
if (process.argv.includes('--all')) for (const o of out) console.log(`${o.file}:${o.line}\t${o.text}`);
for (const f of findings) console.log(`[${f.cat}] ${f.msg} – ${f.file}:${f.line}\t${f.text}`);
console.error(`${out.length} Texte, ${findings.length} Befunde`);
process.exitCode = findings.length ? 1 : 0;
