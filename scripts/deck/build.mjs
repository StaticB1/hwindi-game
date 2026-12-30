import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { capture } from './capture.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const file=name=>fileURLToPath(new URL(name,import.meta.url));
const read=name=>readFileSync(file(name));
const data=(type,name)=>`data:${type};base64,${read(name).toString('base64')}`;
const picture=(id,style='')=>`<img class="${style}" src="${id==='cover'?data('image/png','../../media/cover.png'):data('image/jpeg',`../../media/shots/${id}.jpg`)}">`;
const font=(family,weight,style)=>data('font/woff2',`../../node_modules/@fontsource/${family}/files/${family}-latin-${weight}-${style}.woff2`);
try {
  const faresOnly=process.argv.includes('--fares');
  if(faresOnly||process.argv.includes('--capture')) await capture(browser,faresOnly);
  const page=await browser.newPage();
  const html=read('./deck.html').toString()
    .replaceAll('{{headline}}',font('barlow-condensed',900,'italic'))
    .replaceAll('{{body}}',font('barlow',600,'normal'))
    .replace(/\[([a-z-]+)(?:\s+([a-z-]+))?\]/g,(_,id,style)=>picture(id,style));
  await page.setContent(html);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].map(image=>image.decode()));
  });
  await page.pdf({path:file('../../media/hwindi-presentation.pdf'),printBackground:true,preferCSSPageSize:true});
} finally {await browser.close();}
