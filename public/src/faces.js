// The six named passengers, drawn by code for this game (SVG strings, no image files).
// face(id, mood): mood is null, 'kind', 'dear' or 'left' (haggle.js MEMORY), and changes brows and mouth.
const INK = '#2b1a10';

const PEOPLE = {
  gogo: {
    bg: '#f0c987', skin: '#6b4226', cloth: '#7b4fa3',
    // a headwrap with a knot, round glasses, a blanket
    back: '<path d="M22 46C16 16 84 16 78 46Z" fill="#d9483b"/><circle cx="72" cy="20" r="9" fill="#b8362b"/><circle cx="81" cy="27" r="6" fill="#d9483b"/>',
    front: '<path d="M25 42C30 27 70 27 75 42C62 35 38 35 25 42Z" fill="#b8362b"/><path d="M31 33l5-3M45 29l6-1M60 30l6 3" stroke="#f4c430" stroke-width="3" stroke-linecap="round"/><g fill="none" stroke="#f4ead8" stroke-width="2"><circle cx="40" cy="50" r="7.5"/><circle cx="60" cy="50" r="7.5"/><path d="M47.500 50h5"/></g><path d="M30 60q3 2 5 1M70 60q-3 2-5 1" stroke="#4a2a16" stroke-width="1.500" fill="none"/>',
  },
  student: {
    bg: '#9fd0e6', skin: '#8d5a36', cloth: '#e4572e',
    back: '<path d="M27 44C24 14 76 14 73 44Z" fill="#1c1310"/>',
    front: '<path d="M27 40C32 30 68 30 73 40L72 30C62 18 38 18 28 30Z" fill="#1c1310"/><path d="M23 50C22 8 78 8 77 50" fill="none" stroke="#35507a" stroke-width="5"/><rect x="19" y="45" width="9" height="16" rx="4" fill="#f2b134"/><rect x="72" y="45" width="9" height="16" rx="4" fill="#f2b134"/><path d="M42 86l3 12M58 86l-3 12" stroke="#fff6e4" stroke-width="2.500"/>',
  },
  vendor: {
    bg: '#bfe0b0', skin: '#4e2f1c', cloth: '#f2b134',
    back: '<path d="M20 40H80L70 24H30Z" fill="#a8693d"/><g fill="#d9483b"><circle cx="36" cy="20" r="8"/><circle cx="51" cy="16" r="9"/><circle cx="65" cy="21" r="8"/></g><g stroke="#3aa17e" stroke-width="2.500" stroke-linecap="round"><path d="M36 13v-3M51 8V5M65 14v-3"/></g>',
    front: '<path d="M26 44C30 31 70 31 74 44C60 38 40 38 26 44Z" fill="#2e86ab"/><circle cx="27" cy="62" r="3.500" fill="#f4c430"/><circle cx="73" cy="62" r="3.500" fill="#f4c430"/>',
  },
  clerk: {
    bg: '#cfd6dc', skin: '#7a4b2b', cloth: '#35507a',
    back: '<path d="M28 42C26 18 74 18 72 42Z" fill="#221814"/>',
    front: '<path d="M28 39C36 29 64 33 72 39L70 28C58 19 40 19 30 28Z" fill="#221814"/><path d="M40 80l10 9 10-9 4 20H36Z" fill="#fff"/><path d="M50 87l4 4-2.500 9h-3L46 91Z" fill="#d9483b"/><path d="M41 64q9-5 18 0" stroke="#221814" stroke-width="3" fill="none"/>',
  },
  preacher: {
    bg: '#e3d3ef', skin: '#5b3821', cloth: '#1f1b24',
    back: '<path d="M27 48C24 20 76 20 73 48Z" fill="#cfcac4"/>',
    front: '<path d="M28 41C34 30 66 30 72 41L71 32C60 21 40 21 29 32Z" fill="#cfcac4"/><path d="M33 68C38 82 62 82 67 68C60 76 40 76 33 68Z" fill="#cfcac4"/><rect x="43" y="84" width="14" height="8" rx="2" fill="#fff"/>',
  },
  nurse: {
    bg: '#a9dcd3', skin: '#6b4226', cloth: '#f7fbfc',
    back: '<path d="M22 60C16 14 84 14 78 60C80 72 70 74 68 66H32C30 74 20 72 22 60Z" fill="#1c1310"/>',
    front: '<path d="M27 44C32 28 48 30 52 34C60 30 70 34 73 44L70 28C58 19 42 19 30 28Z" fill="#1c1310"/><path d="M33 25H67L63 13H37Z" fill="#fff"/><path d="M50 15v8M46 19h8" stroke="#d9483b" stroke-width="3"/><path d="M35 57q5 3 10 0M55 57q5 3 10 0" stroke="#4a2a16" stroke-width="1.500" fill="none"/>',
  },
};

const MOUTH = {
  none: '<path d="M43 68q7 4 14 0" fill="none" stroke-width="2.800"/>',
  kind: '<path d="M40 66q10 12 20 0Z" fill="#fff" stroke-width="2"/>',
  dear: '<path d="M42 70q8-6 16 0" fill="none" stroke-width="2.800"/>',
  left: '<path d="M42 72q8-9 16 0" fill="none" stroke-width="2.800"/>',
};
const BROWS = {
  none: 'M34 42q6-3 11 0M55 42q5-3 11 0',
  kind: 'M34 40q6-5 11-1M55 39q5-4 11 1',
  dear: 'M34 39l11 5M66 39l-11 5',
  left: 'M34 44l11-5M66 44l-11-5',
};

export function face(id, mood = null) {
  const p = PEOPLE[id] || PEOPLE.clerk;
  const m = Object.hasOwn(MOUTH, String(mood)) ? mood : 'none';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${p.bg}"/>${p.back}
<path d="M12 100C14 80 34 78 50 78S86 80 88 100Z" fill="${p.cloth}"/><rect x="42" y="68" width="16" height="17" rx="7" fill="${p.skin}"/>
<ellipse cx="27" cy="53" rx="4.500" ry="6.500" fill="${p.skin}"/><ellipse cx="73" cy="53" rx="4.500" ry="6.500" fill="${p.skin}"/>
<path d="M27 46C27 28 73 28 73 46C73 70 62 80 50 80S27 70 27 46Z" fill="${p.skin}"/>
<g class="eyes" fill="${INK}"><circle cx="40" cy="50" r="3.200"/><circle cx="60" cy="50" r="3.200"/><circle cx="41" cy="49" r="1" fill="#fff"/><circle cx="61" cy="49" r="1" fill="#fff"/></g>
<path d="M50 53q3 6-2 7" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="2" stroke-linecap="round"/>
${p.front}<path d="${BROWS[m]}" fill="none" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/>
<g class="mouth" stroke="${INK}" stroke-linecap="round">${MOUTH[m]}</g></svg>`;
}
