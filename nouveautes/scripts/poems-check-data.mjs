// Sanity checks on the generated data. Run after poems-clean-archive.mjs and
// poems-decode-images.mjs: node scripts/poems-check-data.mjs  (or `npm run check:poems`).
// Errors fail the run (exit 1); warnings are only printed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataFile = join(root, 'src', 'data', 'poems.json');
const submittedDir = join(root, 'src', 'data', 'submitted-poems');

const errors = [];
const warnings = [];
const error = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

if (!existsSync(dataFile)) {
  console.error(`Missing ${dataFile}: run poems-clean-archive.mjs first.`);
  process.exit(1);
}
const poems = JSON.parse(readFileSync(dataFile, 'utf8'));
if (!Array.isArray(poems) || poems.length === 0) {
  console.error('poems.json is empty or not an array.');
  process.exit(1);
}

const ids = new Set();
for (const [i, p] of poems.entries()) {
  const where = `poem #${i} (${p.id ?? 'no id'})`;
  if (!p.id || !/^[A-Za-z0-9_-]+$/.test(p.id)) error(`${where}: id missing or not URL-safe`);
  if (ids.has(p.id)) error(`${where}: duplicate id`);
  ids.add(p.id);
  if (!p.title?.trim()) error(`${where}: empty title`);
  if (!p.content?.trim()) error(`${where}: empty content`);
  if (/See less|See more/.test(p.content ?? '')) error(`${where}: "See less/more" left in content`);
  if ((p.content ?? '').includes('�')) error(`${where}: replacement character in content`);
  if ((p.title ?? '').length > 100) warn(`${where}: title longer than 100 characters`);
  if (!p.author) warn(`${where}: no author`);
  else if (!p.isByThierry) warn(`${where}: author is "${p.author}"`);

  for (const img of p.images ?? []) {
    if (img.data_url) error(`${where}: base64 image left in data (run poems-decode-images.mjs)`);
    else if (!img.src) error(`${where}: image without src`);
    else if (!existsSync(join(root, 'public', img.src))) error(`${where}: image file missing: ${img.src}`);
  }
}

// Submitted poems must sit after every scraped poem (the clean script appends them).
const firstSubmitted = poems.findIndex((p) => /^issue-\d+$/.test(p.id));
if (firstSubmitted !== -1 && poems.slice(firstSubmitted).some((p) => !/^issue-\d+$/.test(p.id))) {
  error('scraped poems found after submitted poems (ordering broken)');
}

// Every file in submitted-poems must have the shape poems-issue-to-file.mjs writes, and be in poems.json.
if (existsSync(submittedDir)) {
  for (const name of readdirSync(submittedDir).filter((n) => n.endsWith('.json'))) {
    const s = JSON.parse(readFileSync(join(submittedDir, name), 'utf8'));
    for (const key of ['id', 'title', 'author', 'content', 'createdAt']) {
      if (!s[key]) error(`${name}: missing "${key}"`);
    }
    if (s.id !== name.replace(/\.json$/, '')) error(`${name}: id "${s.id}" does not match the file name`);
    if (s.publishedAt && !/^\d{4}-\d{2}-\d{2}$/.test(s.publishedAt)) error(`${name}: bad publishedAt "${s.publishedAt}"`);
    if (!ids.has(s.id)) error(`${name}: not present in poems.json (rerun poems-clean-archive.mjs)`);
  }
}

for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
console.log(`${poems.length} poems checked: ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
