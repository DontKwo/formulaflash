import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const appPkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8')) as { version: string };
const thirdPartyNotices = readFileSync(path.resolve(import.meta.dirname, '../../THIRD_PARTY_NOTICES.md'), 'utf-8');

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appPkg.version),
    __THIRD_PARTY_NOTICES__: JSON.stringify(thirdPartyNotices),
  },
  resolve: {
    alias: {
      '@formulaflash/core': path.resolve(import.meta.dirname, '../../packages/core/index.ts'),
    },
  },
});
