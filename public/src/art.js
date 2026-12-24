// The city's look. Everything here is drawn by code for this game: no image files, nothing traced or copied.
import { W, H, ROAD, ROADS_X, ROADS_Y, STOPS, rng } from './game.js';

const HALF = ROAD / 2;
const PAVE = 9; // pavement width round each block
const SKIN = ['#6b4226', '#8d5a36', '#4e2f1c', '#7a4b2b'];
const CLOTH = ['#e4572e', '#2e86ab', '#f2b134', '#7b4fa3', '#3aa17e', '#d9dde0', '#c23b6b', '#35507a'];
export const SIGN = {
  rank: '#e8a33d', market: '#d9483b', clinic: '#2f9e8f', college: '#3d6fb6',
  flats: '#a8693d', mall: '#8b4fa8', depot: '#5d6b75', church: '#c98a1b',
};

const edges = (roads, end) => {
  const out = [];
  let from = 0;
  for (const r of roads) (out.push([from, r - HALF]), (from = r + HALF));
  out.push([from, end]);
  return out;
};
export const BLOCKS = edges(ROADS_Y, H).flatMap(([y0, y1]) => edges(ROADS_X, W).map(([x0, x1]) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })));
const blockAt = (x, y) => BLOCKS.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);

function box(c, x, y, w, h, r, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

// A building seen from above and a little in front: shadow, roof, then the front wall with its windows.
function building(c, x, y, w, h, { roof, wall, front = 13, ridge = 'v', windows = 0, door = true }) {
  box(c, x + 5, y + 6, w, h, 2, 'rgba(20, 12, 6, .28)');
  box(c, x, y, w, h, 2, wall);
  c.fillStyle = roof;
  c.fillRect(x, y, w, h - front);
  c.strokeStyle = 'rgba(0, 0, 0, .13)';
  c.lineWidth = 1;
  c.beginPath();
  if (ridge === 'v') for (let i = x + 5; i < x + w; i += 5) (c.moveTo(i, y), c.lineTo(i, y + h - front));
  if (ridge === 'h') for (let i = y + 6; i < y + h - front; i += 6) (c.moveTo(x, i), c.lineTo(x + w, i));
  c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, .2)';
  c.fillRect(x, y, w, 3);
  c.fillStyle = 'rgba(0, 0, 0, .25)';
  c.fillRect(x, y + h - front, w, 2);
  const n = windows || Math.max(1, Math.floor(w / 20));
  for (let i = 0; i < n; i++) {
    const wx = x + ((i + 0.5) * w) / n - 3;
    if (door && i === Math.floor(n / 2)) (c.fillStyle = '#5a3a24', c.fillRect(wx, y + h - front + 4, 6, front - 4));
    else (c.fillStyle = '#cfe6ee', c.fillRect(wx, y + h - front + 4, 6, 5));
  }
}

function tree(c, x, y, r, colour) {
  c.fillStyle = 'rgba(20, 12, 6, .25)';
  c.beginPath();
  c.ellipse(x + 4, y + 5, r, r * 0.85, 0, 0, 7);
  c.fill();
  for (const [dx, dy, k, a] of [[0, 0, 1, 1], [-0.3, -0.25, 0.62, 0.35], [0.25, -0.35, 0.4, 0.35]]) {
    c.globalAlpha = a;
    c.fillStyle = a === 1 ? colour : '#fff';
    if (a < 1) c.globalAlpha = 0.16;
    c.beginPath();
    c.arc(x + dx * r, y + dy * r, r * k, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
}

function umbrella(c, x, y, r, a, b) {
  c.fillStyle = 'rgba(20, 12, 6, .25)';
  c.beginPath();
  c.arc(x + 4, y + 5, r, 0, 7);
  c.fill();
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? a : b;
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, r, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
    c.fill();
  }
}

// One landmark for each stop, drawn in the block given to it.
const LANDMARK = {
  rank(c, b) {
    box(c, b.x + 20, b.y + 34, 156, 104, 4, '#77706a'); // the yard where kombis wait
    building(c, b.x + 28, b.y + 40, 140, 30, { roof: '#d08a2e', wall: '#efe3c8', windows: 7, door: false });
    for (let i = 0; i < 4; i++) van(c, b.x + 44 + i * 36, b.y + 108, -Math.PI / 2, ['#2f7dc0', '#c0392b', '#3aa17e', '#7d5fb2'][i]);
  },
  market(c, b) {
    box(c, b.x + 20, b.y + 34, 156, 104, 4, '#b98a5a');
    const cs = [['#d9483b', '#fff1dc'], ['#2f9e8f', '#fff1dc'], ['#f2b134', '#c2571c'], ['#3d6fb6', '#fff1dc']];
    for (let i = 0; i < 10; i++) {
      const x = b.x + 38 + (i % 5) * 30;
      const y = b.y + 58 + Math.floor(i / 5) * 48;
      umbrella(c, x, y, 13, ...cs[i % 4]);
      for (let k = 0; k < 6; k++) (c.fillStyle = ['#d8342a', '#f08c1a', '#5c9b37'][i % 3], c.beginPath(), c.arc(x - 9 + k * 4, y + 20, 2.4, 0, 7), c.fill());
    }
  },
  clinic(c, b) {
    building(c, b.x + 40, b.y + 34, 126, 74, { roof: '#dfe7e6', wall: '#f7fbfa', ridge: 'h', windows: 6 });
    c.fillStyle = '#2f9e8f'; // a plain green cross
    c.fillRect(b.x + 97, b.y + 46, 12, 34);
    c.fillRect(b.x + 86, b.y + 57, 34, 12);
    tree(c, b.x + 28, b.y + 124, 13, '#4f7d3a');
    tree(c, b.x + 174, b.y + 128, 11, '#4f7d3a');
  },
  college(c, b) {
    building(c, b.x + 34, b.y + 34, 130, 42, { roof: '#a5452f', wall: '#e9d2ad', ridge: 'h', windows: 7 });
    box(c, b.x + 34, b.y + 90, 130, 48, 3, '#6aa04a'); // the sports field
    c.strokeStyle = 'rgba(255, 255, 255, .8)';
    c.lineWidth = 1.5;
    c.strokeRect(b.x + 40, b.y + 95, 118, 38);
    c.beginPath();
    c.moveTo(b.x + 99, b.y + 95);
    c.lineTo(b.x + 99, b.y + 133);
    c.moveTo(b.x + 108, b.y + 114);
    c.arc(b.x + 99, b.y + 114, 9, 0, 7);
    c.stroke();
  },
  flats(c, b) {
    for (let i = 0; i < 3; i++) {
      building(c, b.x + 24 + i * 52, b.y + 22 + (i % 2) * 8, 42, 92, { roof: '#8a8f94', wall: ['#e2b48a', '#d9cfa8', '#c98f77'][i], front: 48, ridge: '', windows: 1, door: false });
      for (let k = 0; k < 12; k++) (c.fillStyle = k % 5 ? '#cfe6ee' : '#ffd36b', c.fillRect(b.x + 29 + i * 52 + (k % 3) * 12, b.y + 72 + (i % 2) * 8 + Math.floor(k / 3) * 10, 7, 6));
    }
  },
  mall(c, b) {
    building(c, b.x + 30, b.y + 24, 140, 46, { roof: '#b9a3c9', wall: '#efe6f5', front: 16, ridge: '', windows: 7 });
    c.fillStyle = '#8b4fa8';
    c.fillRect(b.x + 30, b.y + 52, 140, 4);
  },
  depot(c, b) {
    building(c, b.x + 16, b.y + 42, 66, 56, { roof: '#7f8f99', wall: '#c4ccd1', windows: 3 });
    for (let i = 0; i < 4; i++) (c.fillStyle = ['#c2571c', '#35507a'][i % 2], c.fillRect(b.x + 17 + i * 17, b.y + 112, 14, 24));
  },
  church(c, b) {
    building(c, b.x + 60, b.y + 24, 76, 46, { roof: '#8d3f2d', wall: '#f7efe0', windows: 4 });
    building(c, b.x + 140, b.y + 18, 20, 52, { roof: '#8d3f2d', wall: '#f7efe0', front: 30, ridge: '', windows: 1 });
    tree(c, b.x + 36, b.y + 48, 14, '#8f6bc4');
  },
};
// Which block each landmark stands in: the offset from its stop.
const SIDE = { rank: [1, 1], market: [1, 1], clinic: [-1, 1], college: [1, 1], flats: [1, -1], mall: [1, 1], depot: [1, 1], church: [1, 1] };

// The whole still city, painted once.
export function paintCity(c) {
  const r = rng(20261222);
  c.fillStyle = '#57504a';
  c.fillRect(0, 0, W, H);
  const taken = new Map(STOPS.map((s) => [blockAt(s.x + SIDE[s.id][0] * 40, s.y + SIDE[s.id][1] * 40), s.id]));
  for (const b of BLOCKS) {
    box(c, b.x, b.y, b.w, b.h, 7, '#b8ab98'); // kerb and pavement
    const g = { x: b.x + PAVE, y: b.y + PAVE, w: b.w - 2 * PAVE, h: b.h - 2 * PAVE };
    box(c, g.x, g.y, g.w, g.h, 4, r() < 0.5 ? '#8fa05a' : '#a08a56');
    for (let i = 0; i < (g.w * g.h) / 90; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(60, 80, 30, .22)' : 'rgba(160, 95, 45, .25)';
      c.fillRect(g.x + r() * (g.w - 3), g.y + r() * (g.h - 2), 3, 2);
    }
    const id = taken.get(b);
    if (id) {
      LANDMARK[id](c, b);
      continue;
    }
    if (g.h < 80) {
      for (let x = g.x + 20; x < g.x + g.w - 12; x += 30 + r() * 14) tree(c, x, g.y + 18 + r() * 24, 10 + r() * 5, r() < 0.4 ? '#8f6bc4' : '#4f7d3a');
      continue;
    }
    const roofs = ['#b5523a', '#7f8f99', '#8a5a3c', '#5f8a8b', '#c07a3e'];
    for (let y = g.y + 24; y + 40 < g.y + g.h; y += 58) {
      for (let x = g.x + 12; x + 34 < g.x + g.w; x += 54) {
        if (r() < 0.24) tree(c, x + 17, y + 18, 13 + r() * 4, r() < 0.45 ? '#8f6bc4' : '#4f7d3a');
        else building(c, x + r() * 6, y + r() * 6, 34 + r() * 6, 36, { roof: roofs[Math.floor(r() * 5)], wall: ['#efe3c8', '#e2b48a', '#cfd8c4'][Math.floor(r() * 3)], ridge: r() < 0.6 ? 'v' : 'h' });
      }
    }
  }
  // road paint: dashes between crossings, zebra stripes at each side of a crossing
  c.strokeStyle = 'rgba(245, 232, 190, .75)';
  c.lineWidth = 2;
  c.setLineDash([10, 12]);
  c.beginPath();
  for (const x of ROADS_X) for (const [a, b] of edges(ROADS_Y, H)) (c.moveTo(x, a + 16), c.lineTo(x, b - 14));
  for (const y of ROADS_Y) for (const [a, b] of edges(ROADS_X, W)) (c.moveTo(a + 16, y), c.lineTo(b - 14, y));
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = 'rgba(250, 244, 228, .6)';
  for (const x of ROADS_X) for (const y of ROADS_Y) for (let i = -18; i <= 14; i += 8) {
    for (const d of [-HALF - 10, HALF + 2]) (c.fillRect(x + i, y + d, 4, 8), c.fillRect(x + d, y + i, 8, 4));
  }
}

export function van(c, x, y, dir, stripe, lights = false) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(20, 12, 6, .35)';
  c.beginPath();
  c.ellipse(3, 5, 20, 12, dir, 0, 7);
  c.fill();
  c.rotate(dir);
  if (lights) {
    const g = c.createLinearGradient(18, 0, 64, 0);
    g.addColorStop(0, 'rgba(255, 236, 170, .45)');
    g.addColorStop(1, 'rgba(255, 236, 170, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(18, -8);
    c.lineTo(64, -20);
    c.lineTo(64, 20);
    c.lineTo(18, 8);
    c.fill();
  }
  c.fillStyle = '#1d1a18'; // wheels
  for (const wx of [-13, 8]) (c.fillRect(wx, -12, 7, 3), c.fillRect(wx, 9, 7, 3));
  box(c, -19, -10.5, 38, 21, 5, '#f6f4ec');
  c.fillStyle = stripe;
  c.fillRect(-18, -10.5, 32, 3.5);
  c.fillRect(-18, 7, 32, 3.5);
  box(c, 8, -8.5, 7, 17, 2, '#27455a'); // windscreen
  box(c, -18, -7, 3, 14, 1, '#27455a');
  c.strokeStyle = '#9b958a'; // roof rack with bags
  c.lineWidth = 1;
  c.strokeRect(-12, -6, 17, 12);
  c.fillStyle = stripe;
  c.fillRect(-10, -4, 6, 5);
  c.fillStyle = '#a8693d';
  c.fillRect(-3, -2, 6, 6);
  c.fillStyle = '#ffe9a3';
  c.fillRect(17, -8, 2, 4);
  c.fillRect(17, 4, 2, 4);
  c.fillStyle = '#c0392b';
  c.fillRect(-19, -8, 1.5, 4);
  c.fillRect(-19, 4, 1.5, 4);
  c.restore();
}

// Other traffic: a small car, or a pickup with an open back.
export function car(c, x, y, dir, colour, truck, lights) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(20, 12, 6, .32)';
  c.beginPath();
  c.ellipse(2, 4, 14, 8, dir, 0, 7);
  c.fill();
  c.rotate(dir);
  if (lights) box(c, 13, -6, 22, 12, 6, 'rgba(255, 236, 170, .22)');
  c.fillStyle = '#1d1a18'; // wheels
  for (const wx of [-10, 5]) (c.fillRect(wx, -8, 5, 2), c.fillRect(wx, 6, 5, 2));
  box(c, -14, -7, 28, 14, 4, colour);
  if (truck) (box(c, -12.5, -5, 11, 10, 1, '#3b3430'), box(c, 0, -5.5, 4, 11, 1, '#27455a'));
  else (box(c, -8, -5.5, 14, 11, 2, '#27455a'), box(c, -5, -5.5, 7, 11, 1, colour));
  c.fillStyle = '#ffe9a3';
  c.fillRect(12.5, -6, 1.5, 3);
  c.fillRect(12.5, 3, 1.5, 3);
  c.restore();
}

// A waiting passenger, always the same clothes for the same passenger. cross: about to give up.
export function person(c, x, y, id, cross, t) {
  const up = cross ? Math.abs(Math.sin(t * 9 + id)) * 2.5 : Math.sin(t * 2 + id) * 0.6;
  c.fillStyle = 'rgba(20, 12, 6, .3)';
  c.beginPath();
  c.ellipse(x + 1, y + 6, 4, 2, 0, 0, 7);
  c.fill();
  box(c, x - 3.2, y - 2 - up, 6.4, 8, 2.5, CLOTH[id % CLOTH.length]);
  c.fillStyle = SKIN[id % SKIN.length];
  c.beginPath();
  c.arc(x, y - 4.5 - up, 2.9, 0, 7);
  c.fill();
  if (id % 3 === 0) box(c, x - 3.2, y - 8.4 - up, 6.4, 3, 1.5, CLOTH[(id >> 1) % CLOTH.length]); // a doek or a cap
  if (cross) (c.fillStyle = '#d3261b', c.font = 'bold 11px system-ui', c.textAlign = 'center', c.fillText('!', x, y - 11 - up));
}

export function sign(c, x, y, text, colour, size = 14) {
  c.font = `700 ${size}px system-ui`;
  c.textAlign = 'center';
  const w = c.measureText(text).width + 14;
  box(c, x - w / 2, y - size, w, size + 7, 5, colour);
  c.fillStyle = '#fff';
  c.fillText(text, x, y + 1);
}

export function rain(c, w, h, t) {
  c.strokeStyle = 'rgba(200, 225, 240, .4)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 110; i++) {
    const x = (i * 97 + t * 90) % (w + 20);
    const y = (i * 53 + t * 620) % (h + 20);
    c.moveTo(x, y);
    c.lineTo(x - 3, y + 12);
  }
  c.stroke();
}
