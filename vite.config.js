import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  root: 'web',
  plugins: [{
    name: 'hwindi-credits',
    generateBundle() {
      const notices = ['web/CREDITS.md', 'node_modules/three/LICENSE', 'node_modules/@fontsource/barlow/LICENSE'];
      const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
      const vite = read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0];
      const source = [...notices.map(read), vite].join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'credits.txt', source });
    },
  }],
  build: { outDir: '../dist', emptyOutDir: true },
});
