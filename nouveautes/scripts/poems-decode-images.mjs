// Decodes base64 data_url images from src/data/poems.json into
// public/poem-images/ and rewrites them as { src }. Run after poems-clean-archive.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataFile = join(root, 'src', 'data', 'poems.json');
const imageDir = join(root, 'public', 'poem-images');

const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

rmSync(imageDir, { recursive: true, force: true });
mkdirSync(imageDir, { recursive: true });

const poems = JSON.parse(readFileSync(dataFile, 'utf8'));
let written = 0;
for (const poem of poems) {
  poem.images = poem.images.flatMap((img, i) => {
    const match = /^data:([^;]+);base64,(.+)$/s.exec(img.data_url ?? '');
    if (!match) return [];
    const ext = extensions[match[1]] ?? 'bin';
    const safeId = poem.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const name = `${safeId}-${i}.${ext}`;
    writeFileSync(join(imageDir, name), Buffer.from(match[2], 'base64'));
    written++;
    return [{ src: `poem-images/${name}`, alt: img.alt ?? '', width: img.width, height: img.height }];
  });
}

writeFileSync(dataFile, JSON.stringify(poems, null, 1));
console.log(`Decoded ${written} images into ${imageDir}`);
