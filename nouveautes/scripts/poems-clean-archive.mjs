// Reads the newest bonus/poem_data/facebook-poetry-archive*.json, cleans it and
// writes src/data/poems.json (oldest post first). Run: node scripts/poems-clean-archive.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, '..', 'bonus', 'poem_data');
const out = join(root, 'src', 'data', 'poems.json');

// Newest run = highest "(n)" suffix; the unnumbered file counts as 0.
const runNumber = (name) => Number(/\((\d+)\)/.exec(name)?.[1] ?? 0);
const source = readdirSync(dataDir)
  .filter((n) => /^facebook-poetry-archive.*\.json$/.test(n))
  .sort((a, b) => runNumber(b) - runNumber(a))[0];
if (!source) throw new Error(`No archive found in ${dataDir}`);

const archive = JSON.parse(readFileSync(join(dataDir, source), 'utf8'));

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

const seen = new Set();
const poems = [];
// The scrape starts at the top of the feed (newest first): reverse for oldest first.
for (const post of [...archive.posts].reverse()) {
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
    extractedAt: post.extracted_at,
  });
}

writeFileSync(out, JSON.stringify(poems, null, 1));
const notThierry = poems.filter((p) => !p.isByThierry).length;
console.log(`${source}: ${archive.posts.length} posts -> ${poems.length} poems (${notThierry} not clearly by Thierry)`);
