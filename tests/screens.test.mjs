import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newCampaign, DAYS } from '../sim/days.js';

// The end of the week once froze the game: the results card took the class of the Monday to Saturday strip, was laid out as one row, and
// its buttons went off the side of the screen. scripts/screens.mjs plays the same endings in a real browser.
const box = { className: '', innerHTML: '' };
globalThis.document = { querySelector: () => box, fullscreenEnabled: false };
const { menu } = await import('../web/ui.js');
const css = ['style', 'hud', 'fare'].map((f) => readFileSync(new URL(`../web/${f}.css`, import.meta.url), 'utf8')).join('\n');

test('no menu card shares its class with another part of the screen, and every ending has a way on', () => {
  const summary = { day: DAYS[5], cash: 9, target: 15, met: false, kept: 0, delivered: 9, rating: 4, best: 60, rivals: [], tricks: null };
  const show = (screen, over) => {
    const campaign = { ...newCampaign(), over, log: over ? DAYS.map((d) => ({ day: d.id, cash: 9, met: true, delivered: 9 })) : [] };
    menu(screen, campaign, {}, summary, false, '', { ask: null, aboard: [] });
    const [, card] = box.innerHTML.match(/<section class="sheet ([^"]*)"/), inside = box.innerHTML.slice(box.innerHTML.indexOf('>') + 1);
    const used = new Set([...inside.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)));
    for (const name of card.split(/\s+/).filter(Boolean)) {
      assert.ok(!used.has(name), `${screen} ${over}: the card and something in it are both .${name}`);
      assert.ok(!new RegExp(`(^|[},])\\s*\\.${name}\\s*[,{]`, 'm').test(css), `${screen} ${over}: a rule for .${name} alone also lays out the card`);
    }
    return box.innerHTML;
  };
  for (const over of ['week', 'king', 'fired']) {
    assert.match(show('ending', over), /data-do="new"/);
    assert.match(show('summary', over), /data-do="ending"/);
  }
  assert.match(show('summary', null), /data-do="garage"/);
  assert.match(show('garage', null), /data-do="week"/);
  assert.match(show('week', null), /data-do="start"/);
});
