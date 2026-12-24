// The daily challenge: the same for everyone, a fair list behind every prompt, and answers read the way people type them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const BK = createRequire(import.meta.url)('../ball.js');
const json = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const D = json('data.json'), P = json('people.json'), B = BK.bank(D, P), all = Object.values(B.all);
const day = i => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);
const Q = s => { const p = all.find(p => p.q.includes(s)); assert.ok(p, s); return p; }, says = (s, t) => (BK.find(Q(s), t) || {}).n || null;

test('every prompt has answers at all six grades, and no answer stands twice', () => {
  assert.ok(all.length > 160);
  for (const p of all) {
    const L = BK.answers(p); assert.ok(L.length >= 10, p.q); for (let r = 0; r < 6; r++) assert.ok(L.some(x => x.r === r), `${p.q}: grade ${r}`);
    assert.equal(new Set(L.map(x => x.keys[0])).size, L.length, p.q); assert.ok(L.every(x => x.n && x.keys[0] && x.r < 6), p.q);
    for (const x of L.filter((_, i) => i % 9 === 0)) assert.equal(BK.find(p, x.n), x, `${p.q}: ${x.n}`);
  }
});

test('every day has seven different prompts, and none comes back within five days', () => {
  const last = {};
  for (let i = 0; i < 400; i++) {
    const L = BK.forDay(day(i), D, P).qs; assert.equal(new Set(L).size, 7);
    assert.ok(L.filter(q => q.startsWith('a football term')).length < 2, 'one "starts with" a day'); assert.ok(L.filter(q => q.startsWith('an NFL team')).length < 2);
    for (const q of L) { assert.ok(last[q] == null || i - last[q] > 5, `${q}: ${i - last[q]} days`); last[q] = i; }
  }
  assert.deepEqual(BK.forDay(day(20), D, P), BK.forDay(day(20), D, P));
});

test('answers count however they are typed', () => {
  for (const [q, t, n] of [['named after an animal', 'the eagles', 'Eagles'], ['named after an animal', 'Philadelphia Eagles', 'Eagles'], ['a penalty', 'ofsides', 'Offside'], ['a penalty', 'facemask penalty', 'Face mask'],
    ['went to Michigan', 'brady', 'Tom Brady'], ['went to Michigan', 'tom bradey', 'Tom Brady'], ['Heisman', 'Johny Manziel', 'Johnny Manziel'], ['tailgate', 'burger', 'Burgers'], ['halftime', 'beyonce', 'Beyoncé'], ['halftime', 'the weekend', 'The Weeknd'],
    ['a position', 'QB', 'Quarterback'], ['a football play', 'statue of liberty play', 'Statue of Liberty'], ['name Smith', 'emmitt smith', 'Emmitt Smith'], ['Ole Miss', 'dk metcalf', 'DK Metcalf'], ['Ole Miss', 'aj brown', 'A.J. Brown'], ['name Joe', 'joe namath', 'Joe Namath'], ['to Notre Dame', 'Joe Montana', 'Joe Montana']]) assert.equal(says(q, t), n, `${q}: ${t}`);
  for (const [q, t] of [['named after an animal', 'cowboys'], ['went to Michigan', 'Peyton Manning'], ['name Smith', 'smith'], ['a penalty', ''], ['a penalty', '<b>x'], ['no NFL team', 'texas'], ['a position', 'x']]) assert.equal(says(q, t), null, `${q}: ${t}`);
});

test('what everyone says is worth little, what nobody says is worth 100', () => {
  const g = (q, t) => BK.GRADES[BK.find(Q(q), t).r][0];
  assert.equal(g('a penalty', 'holding'), 10); assert.equal(g('a penalty', 'palpably unfair act') >= 85, true); assert.equal(g('to Alabama', 'Derrick Henry'), 10); assert.equal(g('a quarterback drafted in the first', 'Mahomes'), 10); assert.ok(g('a quarterback drafted in the first', 'Johnny Manziel') < 85, 'a famous bust is not a deep cut');
});

test('one answer each, a miss only costs time, and the clock runs through a reload', () => {
  let R = BK.forDay(day(6), D, P); assert.equal(BK.answer(R, 'x', D, P, 0), false, 'not before it starts'); BK.start(R, 0);
  assert.equal(BK.answer(R, 'zzzzzz', D, P, 1000), 'no'); assert.equal(R.step, 'ask');
  const L = BK.answers(B.all[R.qs[0]]), x = L[L.length - 1]; assert.equal(BK.answer(R, x.n, D, P, 2000), true); assert.equal(R.ans[0].y, 100); assert.ok(R.ans[0].also.length >= 5 && R.ans[0].also.every(a => a[1] !== x.n));
  assert.equal(BK.answer(R, L[0].n, D, P, 2000), false, 'locked in');
  BK.start(R, 10000); R = JSON.parse(JSON.stringify(R)); assert.ok(BK.ok(R, D, P)); assert.equal(BK.expire(R, D, P, 34000), false); assert.equal(Math.ceil(BK.left(R, 34500)), 1);
  BK.answer(R, BK.answers(B.all[R.qs[1]])[0].n, D, P, 36000); assert.equal(R.ans[1].y, 0); assert.equal(R.ans[1].late, 1);
  while (R.ans.length < 7) { BK.start(R, 0); BK.skip(R, D, P); } assert.equal(BK.start(R, 0), false); assert.ok(BK.finish(R)); assert.equal(BK.finish(R), false);
  const r = BK.result(R); assert.deepEqual([r.score, r.rec, r.grid, r.pts.length], [100, '1/7', '5666666', 7]); assert.equal(BK.emoji(r.grid), '💎⬛⬛⬛⬛⬛⬛');
});

test('a friend link carries the score and nothing else', () => {
  const u = BK.unpack(BK.pack(5, [10, 0, 100, 60, 85, 30, 15])); assert.deepEqual([u.no, u.score], [5, 300]);
  for (const x of ['', 'a.b', '5.1.2', '5.10.0.100.40.60.30.10', '5.10.0.100.60.85.30.<b>', null]) assert.equal(BK.unpack(x), null);
});
