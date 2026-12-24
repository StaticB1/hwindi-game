// The game's poster, drawn by code (SVG): the kombi from the side with its six passengers at the windows.
// Used for the cover image, the film's first and last cards, and the presentation.
import { face } from '../../public/src/faces.js';

const at = (id, mood, x, y, w) => face(id, mood).replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${w}" `);

const flats = (x, y, w, h, wall) => {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><rect x="${x}" y="${y}" width="${w}" height="14" fill="rgba(0,0,0,.22)"/>`;
  for (let r = 0; r < Math.floor((h - 40) / 46); r++)
    for (let c = 0; c < Math.floor((w - 20) / 38); c++)
      s += `<rect x="${x + 18 + c * 38}" y="${y + 34 + r * 46}" width="20" height="24" fill="${(r * 5 + c * 3) % 4 ? '#7b3f2c' : '#ffd36b'}" opacity=".8"/>`;
  return s;
};
const jacaranda = (x, y, r) =>
  `<path d="M${x - 5} ${y}h10l4 ${r * 2}h-18Z" fill="#5a3322"/><circle cx="${x}" cy="${y - r * 0.2}" r="${r}" fill="#8f6bc4"/><circle cx="${x - r * 0.75}" cy="${y + r * 0.25}" r="${r * 0.62}" fill="#8f6bc4"/><circle cx="${x + r * 0.75}" cy="${y + r * 0.2}" r="${r * 0.66}" fill="#7d5ab0"/><circle cx="${x - r * 0.25}" cy="${y - r * 0.45}" r="${r * 0.42}" fill="#a987d8"/>`;
const wheel = (x) =>
  `<circle cx="${x}" cy="716" r="74" fill="#1d1a18"/><circle cx="${x}" cy="716" r="40" fill="#cfcac0"/><circle cx="${x}" cy="716" r="13" fill="#57504a"/>`;

const RIDERS = [['preacher', null], ['nurse', 'kind'], ['clerk', 'dear'], ['student', 'kind'], ['vendor', null], ['gogo', 'left']];

export function poster({ line = 'Run a kombi. Argue every fare.', small = '' } = {}) {
  const windows = RIDERS.map(([id, mood], i) => {
    const x = 190 + i * 172;
    return `<g><rect x="${x - 6}" y="274" width="164" height="164" rx="20" fill="#27455a"/><clipPath id="w${i}"><rect x="${x}" y="280" width="152" height="152" rx="15"/></clipPath><g clip-path="url(#w${i})">${at(id, mood, x, 280, 152)}</g></g>`;
  }).join('');
  return `<svg class="poster" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
<rect width="1600" height="900" fill="#f0a04b"/><circle cx="1290" cy="190" r="150" fill="#ffd36b"/>
${flats(40, 190, 170, 520, '#b5523a')}${flats(230, 290, 200, 420, '#c9683f')}${flats(560, 240, 160, 470, '#a8472f')}${flats(860, 300, 250, 410, '#c9683f')}${flats(1400, 260, 170, 450, '#a8472f')}
${jacaranda(490, 250, 74)}${jacaranda(790, 262, 60)}${jacaranda(1250, 300, 78)}${jacaranda(20, 330, 80)}${jacaranda(1590, 380, 70)}
<rect y="690" width="1600" height="210" fill="#57504a"/><rect y="690" width="1600" height="16" fill="#b8ab98"/>
<ellipse cx="810" cy="790" rx="680" ry="26" fill="rgba(20,12,6,.4)"/>
<g><rect x="250" y="176" width="760" height="10" rx="5" fill="#8b857a"/><path d="M300 180v30M500 180v30M700 180v30M900 180v30" stroke="#8b857a" stroke-width="9"/>
<rect x="290" y="112" width="150" height="66" rx="14" fill="#7b4fa3"/><rect x="452" y="96" width="120" height="82" rx="10" fill="#a8693d"/><path d="M452 124h120M512 96v82" stroke="#7d4a28" stroke-width="6"/><rect x="586" y="126" width="180" height="52" rx="22" fill="#3aa17e"/><rect x="782" y="104" width="104" height="74" rx="12" fill="#d9483b"/></g>
<path d="M150 716V256Q150 206 200 206H1230Q1290 206 1330 262L1424 416Q1480 432 1486 500V716Z" fill="#f6f4ec"/>
<path d="M150 462H1454Q1480 480 1486 508V520H150Z" fill="#2f7dc0"/><rect x="150" y="672" width="1336" height="44" fill="#2f7dc0"/>
${windows}
<path d="M1232 274H1262Q1284 276 1300 298L1382 432Q1384 438 1376 438H1232Q1224 438 1224 430V282Q1224 274 1232 274Z" fill="#27455a"/>
<path d="M1262 438c4-46 18-62 44-62s40 20 42 62Z" fill="#f2b134"/><circle cx="1306" cy="352" r="30" fill="#6b4226"/><path d="M1274 348q2-36 34-36 26 0 32 28h16q2 8-8 9Z" fill="#d9483b"/><path d="M1352 438l24-34" stroke="#1d1a18" stroke-width="9" stroke-linecap="round"/>
<rect x="1440" y="540" width="46" height="46" rx="12" fill="#ffe9a3"/><rect x="146" y="540" width="20" height="60" rx="8" fill="#c0392b"/><rect x="1410" y="650" width="96" height="30" rx="12" fill="#8b857a"/><rect x="130" y="650" width="70" height="30" rx="12" fill="#8b857a"/>
<text x="790" y="660" text-anchor="middle" font-family="Bowlby One" font-size="168" letter-spacing="4" fill="#d9483b">HWINDI</text>
${wheel(370)}${wheel(1236)}
<g><path d="M1010 34h470a28 28 0 0 1 28 28v72a28 28 0 0 1-28 28H1180l-62 84 6-84h-114a28 28 0 0 1-28-28V62a28 28 0 0 1 28-28Z" fill="#fff6e4" stroke="#2b2118" stroke-width="6" stroke-linejoin="round"/><text x="1245" y="90" text-anchor="middle" font-family="Rubik" font-weight="700" font-size="35" fill="#2b2118">Hayi, my grandson!</text><text x="1245" y="133" text-anchor="middle" font-family="Rubik" font-weight="700" font-size="35" fill="#2b2118">I have 45c.</text></g>
<text x="800" y="862" text-anchor="middle" font-family="Bowlby One" font-size="50" fill="#fff6e4">${line}</text>
${small ? `<text x="40" y="56" font-family="Rubik" font-weight="600" font-size="28" fill="#2b2118">${small}</text>` : ''}
</svg>`;
}
