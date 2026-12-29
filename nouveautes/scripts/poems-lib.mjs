// Shared by the poem scripts: where the poems live and how a poem file is written.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const poemsDir = join(root, '..', 'poemes');
export const imagesDir = join(poemsDir, 'images');
export const importedFile = join(root, 'imported-ids.json');
export const GUIDE = 'LISEZMOI.md';

const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

// Keeps letters (accents included), digits and ordinary punctuation; unique whatever the case.
export function fileName(title) {
  mkdirSync(poemsDir, { recursive: true });
  let base = (title ?? '')
    .replace(/[^\p{L}\p{M}\p{N} '’,.!()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (base.length > 60) base = base.slice(0, 60).replace(/\s+\S*$/, '');
  base = base.replace(/^[-., ]+|[., ]+$/g, '') || 'Poème';
  const taken = new Set(readdirSync(poemsDir).map((n) => n.toLowerCase()));
  let name = `${base}.md`;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} (${i}).md`;
  return name;
}

// Plain text -> Markdown that shows the same text, on the site and in GitHub's preview
// (two trailing spaces = line break).
export function toMarkdown(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((line) =>
    line
      .trimEnd()
      // Indentation is kept as non-breaking spaces, which Markdown does not strip.
      .replace(/^\s+/, (spaces) => '\u00a0'.repeat(spaces.length))
      .replace(/[\\`*[\]<]/g, '\\$&')
      .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
      .replace(/~~/g, '\\~\\~')
      .replace(/^(#|>|\||[-+](?=\s|$)|[-=_]{2,}|~{3})/, '\\$1')
      .replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2'),
  );
  return lines.map((line, i) => (line && lines[i + 1] ? `${line}  ` : line)).join('\n');
}

// Writes poemes/<title>.md (and its images). `meta` values left undefined are omitted.
export function writePoem({ title, content, images = [], ...meta }) {
  const header = Object.entries({ titre: title ?? undefined, ...meta })
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  let body = toMarkdown(content);
  images.forEach((img, i) => {
    const match = /^data:([^;]+);base64,(.+)$/s.exec(img.data_url ?? '');
    let name = img.src?.split('/').pop();
    if (match) {
      mkdirSync(imagesDir, { recursive: true });
      name = `${meta.id}-${i}.${extensions[match[1]] ?? 'bin'}`;
      writeFileSync(join(imagesDir, name), Buffer.from(match[2], 'base64'));
    }
    if (name && existsSync(join(imagesDir, name))) body += `\n\n![](images/${name})`;
  });
  const file = fileName(title);
  writeFileSync(join(poemsDir, file), `---\n${header.join('\n')}\n---\n\n${body}\n`);
  return file;
}
