// Used by .github/workflows/publish-poem-from-issue.yml.
// Turns a "Nouveau poème" issue-form issue into src/data/submitted-poems/issue-<n>.json
// (or removes it on the "unpublished" label). Reads the event payload from GITHUB_EVENT_PATH,
// so no issue text ever goes through a shell. Writes `result` / `message` to GITHUB_OUTPUT.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'src', 'data', 'submitted-poems');

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const { issue, action } = event;

const finish = (result, message = '') => {
  console.log(`${result} ${message}`.trim());
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `result=${result}\nmessage=${message}\n`);
  process.exit(0);
};

// Only the listed GitHub accounts may publish (repo variable POEM_AUTHORS, comma separated).
const allowed = (process.env.POEM_AUTHORS || process.env.GITHUB_REPOSITORY_OWNER || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const labels = issue.labels.map((l) => l.name);

if (!labels.includes('poem')) finish('skipped', 'no poem label');
if (!allowed.includes(issue.user.login.toLowerCase())) finish('skipped', 'author not allowed');

const file = join(outDir, `issue-${issue.number}.json`);

if (action === 'labeled' && event.label?.name === 'unpublished') {
  if (!existsSync(file)) finish('skipped', 'nothing to remove');
  rmSync(file);
  finish('removed');
}
if (labels.includes('unpublished')) finish('skipped', 'unpublished');

// Issue forms render each field as "### <label>\n\n<value>".
const fields = {};
for (const part of (issue.body ?? '').replace(/\r\n/g, '\n').split(/^### /m).slice(1)) {
  const [heading, ...rest] = part.split('\n');
  const value = rest.join('\n').trim();
  fields[heading.trim().toLowerCase()] = value === '_No response_' ? '' : value;
}
const field = (prefix) => Object.entries(fields).find(([k]) => k.startsWith(prefix))?.[1] ?? '';

const title = field('titre').replace(/\s+/g, ' ');
const content = field('poème');
const date = field('date');

if (!title || !content) finish('invalid', 'Le titre et le poème sont obligatoires.');
if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) finish('invalid', 'La date doit être au format AAAA-MM-JJ.');

const existing = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
mkdirSync(outDir, { recursive: true });
writeFileSync(
  file,
  JSON.stringify(
    {
      id: `issue-${issue.number}`,
      title,
      author: 'Thierry Montreuil',
      content,
      publishedAt: date || null,
      createdAt: existing?.createdAt ?? issue.created_at,
    },
    null,
    1,
  ) + '\n',
);
finish(existing ? 'updated' : 'published');
