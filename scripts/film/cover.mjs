// Writes media/cover.png (1600 x 900). Usage: PLAYWRIGHT=<path to playwright/index.mjs> node scripts/film/cover.mjs
import { fonts, media } from './shared.mjs';
import { poster } from './poster.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.setContent(`<style>${fonts}body{margin:0}svg{display:block}</style>${poster()}`);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: `${media}cover.png` });
await b.close();
