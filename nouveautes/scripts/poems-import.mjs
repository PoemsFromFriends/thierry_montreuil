// Adds the NEW posts of the Facebook scrape to poemes/, one Markdown file each. Run: npm run import:poems
// Reads the most complete bonus/poem_data/facebook-poetry-archive*.json. Existing files are never touched, and
// imported-ids.json remembers every imported post, so a poem deleted or edited by hand does not come back.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { importedFile, poemsDir, root, writePoem } from './poems-lib.mjs';

const dataDir = join(root, '..', 'bonus', 'poem_data');

// Use the MOST COMPLETE archive (most posts). Ties go to the highest "(n)" suffix; the unnumbered file counts as 0.
// A later run is not automatically better: a run that hit the time cap or lost its connection is smaller.
const runNumber = (name) => Number(/\((\d+)\)/.exec(name)?.[1] ?? 0);
const candidates = readdirSync(dataDir)
  .filter((n) => /^facebook-poetry-archive.*\.json$/.test(n))
  .flatMap((name) => {
    try {
      const data = JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
      return Array.isArray(data.posts) ? [{ name, data, count: data.posts.length }] : [];
    } catch {
      return []; // unreadable or half-written file
    }
  })
  .sort((a, b) => b.count - a.count || runNumber(b.name) - runNumber(a.name));
if (!candidates.length) throw new Error(`No usable archive found in ${dataDir}`);

const { name: source, data: archive } = candidates[0];
console.log('archives:', candidates.map((c) => `${c.name}=${c.count}`).join(', '));

// "X\nposted to\nThierry Montreuil", "X is with ...", etc. -> "X"
const cleanAuthor = (raw) => {
  if (!raw) return null;
  const name = raw
    .replace(/[‎‏]/g, '')
    .split(/\s*\n?\s*(?:posted to|is with|is\s+feeling|was\s+celebrating|shared a memory)/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  return name || null;
};

const cleanContent = (raw) =>
  (raw ?? '')
    .replace(/�/g, '')
    .replace(/\s*(?:See less|See more)\s*$/i, '')
    .trim();

// post_id is null for most posts, so derive a stable id from the text.
const makeId = (post, content) =>
  post.post_id ?? createHash('sha1').update(content).digest('hex').slice(0, 12);

// Facebook labels: "November 19 at 12:17 AM", "October 27", "August 7, 2009", "4 days ago", "Yesterday at 9:05 PM".
// Labels without a year are resolved walking the feed newest -> oldest: the year drops whenever the date
// would otherwise land after the previous (newer) post. Relative labels use the post's own extracted_at.
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d, hh, mm) => `${y}-${pad(m + 1)}-${pad(d)}` + (hh == null ? '' : `T${pad(hh)}:${pad(mm)}`);
const to24 = (h, ap) => (Number(h) % 12) + (/p/i.test(ap) ? 12 : 0);
const parseTime = (t) => { const m = /(\d{1,2}):(\d{2})\s*([AP]M)/i.exec(t ?? ''); return m ? [to24(m[1], m[3]), Number(m[2])] : [null, null]; };

function parseDate(raw, extractedAt, upper) {
  if (!raw) return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  const now = new Date(extractedAt);
  const relative = /^(?:(\d+) ?(d|w|h|m)\w* ago|(\d+) ?(d|w|h|m)|(yesterday)\b.*|(just now))$/i.exec(text);
  if (relative) {
    const n = Number(relative[1] ?? relative[3] ?? 0);
    const unit = (relative[2] ?? relative[4] ?? (relative[5] ? 'd' : 'h')).toLowerCase();
    const days = relative[5] ? 1 : unit === 'd' ? n : unit === 'w' ? n * 7 : 0; // hours/minutes ago = today
    const t = new Date(now); t.setDate(t.getDate() - days);
    const [hh, mm] = relative[5] ? parseTime(text) : [null, null];
    return { value: iso(t.getFullYear(), t.getMonth(), t.getDate(), hh, mm), explicitYear: false };
  }
  const m = /^([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?(?:\s+at\s+(.*))?$/.exec(text);
  const mon = m && MONTHS.indexOf(m[1].toLowerCase());
  if (!m || mon < 0) return undefined; // unrecognised label
  const [hh, mm] = parseTime(m[4]);
  const day = Number(m[2]);
  let year = m[3] ? Number(m[3]) : upper.getFullYear();
  if (!m[3] && new Date(year, mon, day, 23, 59) > upper) year -= 1;
  return { value: iso(year, mon, day, hh, mm), explicitYear: !!m[3] };
}

const postsNewestFirst = archive.posts;
const dated = new Map();
const unparsed = [];
let upper = new Date(postsNewestFirst[0]?.extracted_at ?? Date.now());
for (const post of postsNewestFirst) {
  const r = parseDate(post.published_at_raw, post.extracted_at ?? upper, upper);
  if (r === undefined) unparsed.push(post.published_at_raw);
  if (!r) continue;
  dated.set(post, r.value);
  upper = new Date(r.value.length > 10 ? r.value : `${r.value}T23:59`); // next (older) post cannot be newer
}
if (unparsed.length) console.warn('unparsed date labels:', [...new Set(unparsed)].join(' | '));

const imported = new Set(existsSync(importedFile) ? JSON.parse(readFileSync(importedFile, 'utf8')) : []);
// Poems added by hand with the post's id in their header count as imported too.
for (const name of readdirSync(poemsDir).filter((n) => n.endsWith('.md'))) {
  const id = /^id:\s*["']?([^"'\r\n]+)/m.exec(readFileSync(join(poemsDir, name), 'utf8'))?.[1].trim();
  if (id) imported.add(id);
}
let added = 0;
// The scrape starts at the top of the feed (newest first): reverse for oldest first.
for (const post of [...postsNewestFirst].reverse()) {
  const content = cleanContent(post.content);
  if (!content) continue;
  const id = makeId(post, content);
  if (imported.has(id)) continue;
  // A one-line text ending in "…" is Facebook's collapsed preview, not the post: scrape it again expanded.
  if (content.endsWith('…') && !content.includes('\n')) continue;
  // Only the poet's own posts: what others wrote on the page (wishes, comments) is left out.
  if (!cleanAuthor(post.author)?.startsWith('Thierry Montreuil')) continue;
  imported.add(id);
  // No `numero`: the site orders these by date, after the numbered poems.
  const file = writePoem({
    id,
    title: post.title,
    auteur: 'Thierry Montreuil',
    date: dated.get(post),
    lien: post.post_url,
    content,
    images: post.images ?? [],
  });
  console.log(`added poemes/${file}`);
  added++;
}

writeFileSync(importedFile, `${JSON.stringify([...imported].sort(), null, 1)}\n`);
console.log(`${source}: ${archive.posts.length} posts, ${added} new poems.`);
