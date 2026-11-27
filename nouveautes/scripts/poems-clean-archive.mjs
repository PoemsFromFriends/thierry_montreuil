// Reads the most complete bonus/poem_data/facebook-poetry-archive*.json, cleans it and
// writes src/data/poems.json (oldest post first). Run: node scripts/poems-clean-archive.mjs
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, '..', 'bonus', 'poem_data');
const out = join(root, 'src', 'data', 'poems.json');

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

const seen = new Set();
const poems = [];
// The scrape starts at the top of the feed (newest first): reverse for oldest first.
for (const post of [...postsNewestFirst].reverse()) {
  const content = cleanContent(post.content);
  if (!content) continue;
  const id = makeId(post, content);
  if (seen.has(id)) continue;
  seen.add(id);
  const author = cleanAuthor(post.author);
  poems.push({
    id,
    title: post.title,
    author,
    isByThierry: author === 'Thierry Montreuil',
    content,
    images: (post.images ?? []).map(({ alt, data_url, mime, width, height }) => ({
      alt, data_url, mime, width, height,
    })),
    linkPreview: post.link_preview,
    postUrl: post.post_url,
    publishedAtRaw: post.published_at_raw,
    publishedAt: dated.get(post) ?? 'missing', // Facebook gave no readable date for this post
    extractedAt: post.extracted_at,
  });
}

// Poems submitted through GitHub issues (see poems-issue-to-file.mjs) come after the scrape.
const submittedDir = join(root, 'src', 'data', 'submitted-poems');
const submitted = existsSync(submittedDir)
  ? readdirSync(submittedDir)
      .filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(submittedDir, n), 'utf8')))
      .sort((a, b) => (a.publishedAt ?? a.createdAt).localeCompare(b.publishedAt ?? b.createdAt))
  : [];
for (const s of submitted) {
  poems.push({
    id: s.id,
    title: s.title,
    author: s.author,
    isByThierry: s.author === 'Thierry Montreuil',
    content: s.content,
    images: [],
    linkPreview: null,
    postUrl: null,
    publishedAtRaw: null,
    publishedAt: s.publishedAt ?? s.createdAt,
    extractedAt: s.createdAt,
  });
}

writeFileSync(out, JSON.stringify(poems, null, 1));
const notThierry = poems.filter((p) => !p.isByThierry).length;
console.log(`dates: ${poems.filter((p) => p.publishedAt !== 'missing').length}/${poems.length} resolved, the rest are marked "missing"`);
console.log(`${source}: ${archive.posts.length} posts -> ${poems.length} poems (${notThierry} not clearly by Thierry)`);
