// Draws each caption of edit.json as a clear 1920 x 1080 picture in the game's own type. Usage: node captions.mjs <folder>
import { readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const edit = JSON.parse(readFileSync(new URL('./edit.json', import.meta.url), 'utf8'));
const face = (f) => readFileSync(new URL(`../../node_modules/${f}`, import.meta.url)).toString('base64');
const css = `@font-face{font-family:BC;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${face('@fontsource/barlow-condensed/files/barlow-condensed-latin-900-italic.woff2')})}
@font-face{font-family:B;font-weight:600;src:url(data:font/woff2;base64,${face('@fontsource/barlow/files/barlow-latin-600-normal.woff2')})}
*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;position:relative}
.c{position:absolute;max-width:1500px}.low{left:90px;bottom:84px}.under{left:0;right:0;bottom:64px;margin:auto;width:fit-content;text-align:center}.side{left:130px;top:400px;max-width:820px}.fare{left:56px;bottom:56px;max-width:850px}.high{left:56px;top:170px;max-width:1100px}.top{left:0;right:0;top:44px;margin:auto;width:fit-content;text-align:center}
b{display:inline-block;font:italic 900 92px/1 BC;color:#19182c;background:#ffbe24;padding:14px 34px 18px;text-transform:uppercase;clip-path:polygon(1.4% 0,100% 0,98.6% 100%,0 100%)}
.under b,.top b,.high b{font-size:68px}.fare b{font-size:62px}.fare p{font-size:32px}p{display:table;font:600 38px/1.25 B;color:#fff3d6;background:#19182cf0;padding:12px 26px 15px;margin:10px 0 0 14px;border-radius:6px}.under p,.top p{margin:10px auto 0}`;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [i, s] of edit.entries()) {
  if (!s.cap) continue;
  await p.setContent(`<style>${css}</style><div class="c ${s.at || 'low'}">${s.cap[0] ? `<b>${s.cap[0]}</b>` : ''}${s.cap[1] ? `<p>${s.cap[1]}</p>` : ''}</div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${process.argv[2]}/cap${String(i).padStart(2, '0')}.png`, omitBackground: true });
}
await browser.close();
