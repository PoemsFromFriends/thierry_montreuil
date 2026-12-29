// @ts-check
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';

import tailwindcss from '@tailwindcss/vite';

import { poemMarkdown } from './src/lib/poem-markdown.mjs';

// https://astro.build/config
// ASTRO_SITE / ASTRO_BASE are set by the GitHub Pages workflow; unset locally.
export default defineConfig({
  site: process.env.ASTRO_SITE,
  base: process.env.ASTRO_BASE,
  markdown: {
    // Poems are shown as typed: no "smart" quotes or dashes.
    processor: satteri({ mdastPlugins: [poemMarkdown], features: { smartPunctuation: false } }),
  },
  vite: {
    plugins: [tailwindcss()]
  }
});
