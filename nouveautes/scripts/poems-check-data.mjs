// Sanity checks on poemes/. Run: npm run check:poems
// Errors fail the run (exit 1) and so the deploy; warnings are only printed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE, poemsDir } from './poems-lib.mjs';

const errors = [];
const warnings = [];
const ids = new Map();
let count = 0;

for (const entry of readdirSync(poemsDir, { withFileTypes: true, recursive: true })) {
  const path = join(entry.parentPath, entry.name);
  const name = path.slice(poemsDir.length + 1);
  if (!entry.isFile() || name === GUIDE || name.startsWith('images/')) continue;
  if (!name.endsWith('.md')) {
    warnings.push(`${name}: ignored, the file name must end with .md`);
    continue;
  }
  const [, header = '', body] = /^(?:---\r?\n(.*?)\r?\n---\r?\n)?(.*)$/s.exec(readFileSync(path, 'utf8'));
  if (!body.trim()) {
    warnings.push(`${name}: empty, not shown on the site`);
    continue;
  }
  count++;
  const id = /^id:\s*["']?([^"'\r\n]+)/m.exec(header)?.[1].trim();
  if (id && ids.has(id)) errors.push(`${name}: same "id" as ${ids.get(id)} (remove the id line from the copy)`);
  if (id) ids.set(id, name);

  for (const [, target] of body.matchAll(/!\[[^\]]*\]\(<?([^)>]+)>?\)/g)) {
    if (/^https?:/.test(target)) continue;
    if (!existsSync(join(entry.parentPath, decodeURI(target)))) errors.push(`${name}: photo not found: ${target}`);
  }
}

if (!count) errors.push('no poem found in poemes/');

// ::warning:: / ::error:: make GitHub show the message on the workflow run.
for (const w of warnings) console.log(`::warning::${w}`);
for (const e of errors) console.log(`::error::${e}`);
console.log(`${count} poems checked: ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
