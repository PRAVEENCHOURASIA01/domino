import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

/** Serve previews with the exact headers Vercel will send, so browser tests run under the real policy. */
const vercelHeaders = (): Plugin => ({
  name: 'vercel-headers',
  configurePreviewServer(server) {
    const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: HeaderRule[] };
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '/').split('?')[0]!;
      for (const rule of headers) {
        if (new RegExp(`^${rule.source}$`).test(path)) for (const { key, value } of rule.headers) response.setHeader(key, value);
      }
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), vercelHeaders()],
  // The preload polyfill uses fetch, which the policy blocks. Every supported browser preloads modules itself.
  build: { target: 'es2023', modulePreload: { polyfill: false }, assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'film.html'] } },
  worker: { format: 'es' },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
