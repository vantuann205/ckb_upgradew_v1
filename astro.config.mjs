import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

export default defineConfig({
  output: 'server',
  adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }),
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  server: { host: true },
});
