// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
// ASTRO_SITE / ASTRO_BASE are set by the GitHub Pages workflow; unset locally.
export default defineConfig({
  site: process.env.ASTRO_SITE,
  base: process.env.ASTRO_BASE,
  vite: {
    plugins: [tailwindcss()]
  }
});