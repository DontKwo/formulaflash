import fs from 'node:fs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { unplugin as stylex } from '@stylexjs/unplugin';
import { defineConfig, type Plugin } from 'vite';

const appDir = import.meta.dirname;
const astryxDir = path.resolve(appDir, '../../packages/astryx-ui/src');
const appNodeModules = path.resolve(appDir, 'node_modules');
const distDir = path.resolve(appDir, 'dist');
const appPkg = JSON.parse(readFileSync(path.resolve(appDir, 'package.json'), 'utf-8')) as { version: string };
const thirdPartyNotices = readFileSync(path.resolve(appDir, '../../THIRD_PARTY_NOTICES.md'), 'utf-8');

function inlineExtraStylexAsset(): Plugin {
  return {
    name: 'astryx-inline-stylex-css',
    enforce: 'post',
    closeBundle(): void {
      const htmlPath = path.join(distDir, 'index.html');
      const stylexCssPath = path.join(distDir, 'assets', 'stylex.css');
      if (!fs.existsSync(htmlPath) || !fs.existsSync(stylexCssPath)) return;
      const css = fs.readFileSync(stylexCssPath, 'utf-8');
      const html = fs.readFileSync(htmlPath, 'utf-8');
      if (css.trim() && !html.includes(css)) {
        fs.writeFileSync(htmlPath, html.replace('</head>', `<style>${css}</style></head>`), 'utf-8');
      }
      fs.rmSync(stylexCssPath, { force: true });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    stylex.vite({
      useCSSLayers: false,
      aliases: {
        '@dontkwo/astryx-ui/tokens.stylex': [path.join(astryxDir, 'tokens.stylex.ts')],
        '@dontkwo/astryx-ui/*': [path.join(astryxDir, '*')],
        '@dontkwo/astryx-ui': [path.join(astryxDir, 'index.ts')],
      },
      unstable_moduleResolution: {
        type: 'commonJS',
        rootDir: appDir,
      },
    }),
    react(),
    inlineExtraStylexAsset(),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appPkg.version),
    __THIRD_PARTY_NOTICES__: JSON.stringify(thirdPartyNotices),
  },
  resolve: {
    alias: [
      { find: /^@formulaflash\/core$/, replacement: path.resolve(appDir, '../../packages/core/index.ts') },
      { find: /^@dontkwo\/astryx-ui\/tokens\.css$/, replacement: path.join(astryxDir, 'themeTokens.css') },
      { find: /^@dontkwo\/astryx-ui\/(.+)$/, replacement: path.join(astryxDir, '$1') },
      { find: /^@dontkwo\/astryx-ui$/, replacement: path.join(astryxDir, 'index.ts') },
      { find: /^@stylexjs\/stylex$/, replacement: path.join(appNodeModules, '@stylexjs/stylex') },
    ],
  },
});
