// XP, levels, medals, called shots and live win odds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const F = require('../fun.js');
const DATA = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));

test('levels climb one at a time and never lose XP', () => {
  let total = 0;
  for (let n = 1; n < 60; n++) { assert.equal(F.level(total).n, n); assert.equal(F.level(total).into, 0); total += F.need(n); assert.equal(F.level(total - 1).n, n); }
  assert.equal(F.level(-5).n, 1); assert.equal(F.level(NaN).n, 1);
});

const V = o => ({us: 20, them: 10, d: 10, win: true, ot: false, po: null, down: 0, py: 0, ry: 0, ints: 0, sacks: 0, takes: 0, topPy: 0, topTd: 0, topRy: 0, topRec: 0, ...o});
test('medals go to the right games', () => {
  assert.deepEqual(F.gameMedals(V({}), .5, 1), ['firstwin']);
  assert.deepEqual(F.gameMedals(V({us: 10, them: 20, d: -10, win: false}), .1, 0), []);
  assert.ok(F.gameMedals(V({us: 52, them: 0, d: 52}), .5, 3).join() === 'firstwin,demolition,fifty,shutout,heat3');
  assert.ok(F.gameMedals(V({}), .35, 1).includes('upset') && F.gameMedals(V({}), .15, 1).includes('shocker'));
  assert.ok(!F.gameMedals(V({}), null, 1).includes('upset'));
  assert.equal(new Set(F.MEDALS.map(m => m.id)).size, F.MEDALS.length);
});

test('three different shots per game, always the same three', () => {
  for (let i = 0; i < 200; i++) { const L = F.shotsFor('k' + i); assert.equal(new Set(L.map(s => s.id)).size, 3); assert.ok(L[0].xp < L[2].xp); assert.deepEqual(L, F.shotsFor('k' + i)); }
});

test('live odds behave', () => {
  assert.ok(Math.abs(F.winOdds(0, 3600, .7, 0) - .7) < .05);
  assert.ok(F.winOdds(14, 300, .5, 0) > .95 && F.winOdds(-14, 300, .5, 0) < .05);
  assert.ok(F.winOdds(3, 600, .5, 0) > F.winOdds(0, 600, .5, 0));
  assert.equal(F.winOdds(1, 0, .5, 0), 1);
});

test('a real season reads cleanly', () => {
  E.newGame(DATA, 'KC', 5); E.simTo(18);
  const L = E.G.results[2026].filter(g => !g.po && (g.a === 'KC' || g.h === 'KC')); assert.equal(L.length, 17);
  for (const g of L) {
    const v = F.view(g, 'KC', E.unpackBox((g.h === 'KC' ? g.bh : g.ba).box));
    assert.ok(Object.values(v).every(x => x === null || typeof x !== 'number' || Number.isFinite(x)));
    assert.equal(v.py > 0, true); F.SHOTS.forEach(s => assert.equal(typeof s.ok(v), 'boolean'));
    F.gameMedals(v, .5, 1).forEach(id => assert.ok(F.medal(id)));
  }
});
