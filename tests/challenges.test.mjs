// The daily and weekly challenges: rotation, setups, scoring and streaks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const CH = require('../challenges.js');
const DATA = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const rank = CH.rankTeams(E, DATA);

test('the daily is the same for everyone and never repeats two days running', () => {
  let last = null; const seen = new Set();
  for (let i = -3; i < 400; i++) {
    const day = CH.shiftDay('2026-12-22', i), D = CH.dailyFor(day, rank);
    assert.deepEqual([D.t, D.seed, D.id], (x => [x.t, x.seed, x.id])(CH.dailyFor(day, rank)));
    assert.ok(DATA.teams[D.t] && D.seed > 0 && D.stars.length === 3);
    assert.notEqual(D.id, last, `${day} repeats ${last}`);
    last = D.id; seen.add(D.id);
  }
  assert.equal(seen.size, CH.LIST.length);
  assert.equal(CH.dayNo('2026-12-22'), 1);
});

test('the daily turns over at local midnight', () => {
  assert.equal(CH.dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(CH.dayKey(new Date(2027, 0, 1, 0, 0)), '2027-01-01');
  assert.equal(CH.nextDayAt(new Date(2026, 11, 31, 12)), new Date(2027, 0, 1).getTime());
});

test('streaks count back from today or yesterday', () => {
  const L = {'2026-12-31': 1, '2027-01-01': 1, '2027-01-02': 1};
  assert.equal(CH.streak(L, '2027-01-02'), 3);
  assert.equal(CH.streak(L, '2027-01-03'), 3);
  assert.equal(CH.streak(L, '2027-01-04'), 0);
});

for (const C0 of CH.LIST) test(`${C0.n}: sets up, plays out and scores the same every time`, () => {
  const t = rank[C0.band[0]], a = CH.house(E, DATA, t, 4321, C0.id);
  assert.match(a.rec, /^\d+-\d+$/);
  assert.equal(a.score, a.base + a.stars * CH.STAR_PTS);
  assert.deepEqual(CH.house(E, DATA, t, 4321, C0.id), a);
});

test('the twists do what they say', () => {
  const start = id => { const G = E.newGame(DATA, 'DAL', 9); CH.byId(id).setup(E, G); return G; };
  start('cap'); assert.ok(E.capSpace('DAL') <= -4.9);
  let G = start('quiet'); assert.equal(E.doTrade('PHI', [], []).ok, false);
  G = E.newGame(DATA, 'DAL', 9); const n = G.picks.filter(p => p.rd === 1 && p.owner === 'DAL').length;
  CH.byId('chest').setup(E, G); assert.equal(G.picks.filter(p => p.rd === 1 && p.owner === 'DAL').length, n + 4);
  G = start('clock'); assert.equal(G.phase, 'deadline'); assert.equal(G.week, E.DEADLINE_WEEK);
  G = start('ward'); assert.ok(E.roster('DAL').filter(p => p.injT === 'hamstring strain').length === 4);
});

test('injury news never prints a missing injury', () => {
  E.newGame(DATA, 'KC', 5); E.simTo(9);
  assert.ok(!E.G.news.some(x => /undefined/.test(x)));
});
