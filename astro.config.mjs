import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  output: 'static',
  integrations: [react()],
  // For project GitHub Pages, set these in .env.production or edit directly:
  // site: 'https://daveFromGrogtag.github.io',
  // base: '/print-job-manager',
});
