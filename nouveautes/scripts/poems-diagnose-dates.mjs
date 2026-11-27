// Diagnoses why published_at_raw is unusable. Read-only.
// Usage: node scripts/poems-diagnose-dates.mjs "<path to archive json>"
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Pass the archive path as the first argument.');
const posts = JSON.parse(readFileSync(file, 'utf8')).posts;

const show = (s) => JSON.stringify(s?.length > 90 ? `${s.slice(0, 90)}…` : s);
const count = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});

const total = posts.length;
const nullRaw = posts.filter((p) => p.published_at_raw == null).length;
const withUrl = posts.filter((p) => p.post_url).length;
console.log({ total, publishedAtRawNull: nullRaw, withPostUrl: withUrl, withPostId: posts.filter((p) => p.post_id).length });

// Shape of the raw string: how many lines / characters it has.
const raws = posts.map((p) => p.published_at_raw).filter((r) => r != null);
console.log('lines per raw  :', count(raws.map((r) => Math.min(r.split('\n').length, 20))));
console.log('length buckets :', count(raws.map((r) => (r.length === 0 ? '0' : r.length < 20 ? '<20' : r.length < 60 ? '<60' : '60+'))));

// Does collapsing the newlines recover anything readable?
const collapsed = raws.map((r) => r.replace(/\s+/g, ''));
console.log('\nSamples (raw -> newlines removed):');
for (const r of raws.slice(0, 6)) console.log(' ', show(r), '->', show(r.replace(/\s+/g, '')));

// Characters that should not appear in a timestamp: invisible/combining marks Facebook injects.
const odd = new Map();
for (const r of raws) for (const ch of r) {
  if (/[̀-ͯ​-‏⁠-⁯︀-️]/.test(ch)) odd.set(ch.codePointAt(0).toString(16), (odd.get(ch.codePointAt(0).toString(16)) ?? 0) + 1);
}
console.log('\nInvisible/combining code points (hex: count):', Object.fromEntries([...odd].sort((a, b) => b[1] - a[1]).slice(0, 8)));

// Does stripping those marks leave a real date-looking string?
const strip = (s) => s.replace(/[̀-ͯ​-‏⁠-⁯︀-️]/g, '');
const dateLike = /(\d{1,2}\s+\w+(\s+\d{4})?|\w+\s+\d{1,2}(,\s*\d{4})?|\d{4}|\d+\s*(h|m|d|w|y|min|hr|hrs|j|sem)\b|yesterday|hier)/i;
const recoverable = raws.filter((r) => dateLike.test(strip(r).replace(/\s+/g, ' '))).length;
const recoverableCollapsed = raws.filter((r) => dateLike.test(strip(r).replace(/\s+/g, ''))).length;
console.log({ rawCount: raws.length, looksLikeDateAfterStripping: recoverable, looksLikeDateAfterCollapsing: recoverableCollapsed });

// Are posts that have a post_url the ones with usable text?
const byUrl = count(posts.map((p) => `${p.post_url ? 'url' : 'no-url'}/${p.published_at_raw == null ? 'null' : 'has-raw'}`));
console.log('\npost_url vs published_at_raw:', byUrl);

// Is the raw string just the anchor's visible text of something other than a date?
console.log('\nPost URL kinds:', count(posts.filter((p) => p.post_url).map((p) =>
  /\/videos\//.test(p.post_url) ? 'video' : /\/photo/.test(p.post_url) ? 'photo' : /\/posts\//.test(p.post_url) ? 'post' : 'other')));
