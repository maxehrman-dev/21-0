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

test('every prompt has answers at all six grades, one of them worth 100, and no answer stands twice', () => {
  assert.ok(B.decks.thing.length > 90);
  for (const p of all) {
    const L = BK.answers(p); assert.ok(L.length >= 10, p.q); for (let r = 0; r < 6; r++) assert.ok(L.some(x => x.r === r), `${p.q}: grade ${r}`); assert.equal(L.filter(x => x.r === 5).length, 1, p.q);
    assert.equal(new Set(L.map(x => x.keys[0])).size, L.length, p.q); assert.ok(L.every(x => x.n && x.keys[0] && x.r < 6), p.q);
    for (const x of L.filter((_, i) => i % 9 === 0)) assert.equal(BK.find(p, x.n), x, `${p.q}: ${x.n}`);
  }
});

test('every day has seven different prompts, and none comes back within a week', () => {
  const last = {};
  for (let i = 0; i < 400; i++) {
    const L = BK.forDay(day(i), D, P).qs; assert.equal(new Set(L).size, 7); assert.ok(L.filter(q => B.all[q].k !== 'thing').length === 1, 'one about players');
    assert.ok(L.filter(q => q.startsWith('a football term')).length < 2, 'one "starts with" a day'); assert.ok(L.filter(q => q.startsWith('an NFL team')).length < 2);
    for (const q of L) { assert.ok(last[q] == null || i - last[q] > 7, `${q}: ${i - last[q]} days`); last[q] = i; }
  }
  assert.deepEqual(BK.forDay(day(20), D, P), BK.forDay(day(20), D, P));
});

test('answers count however they are typed', () => {
  for (const [q, t, n] of [['named after an animal', 'the eagles', 'Eagles'], ['named after an animal', 'Philadelphia Eagles', 'Eagles'], ['a penalty', 'ofsides', 'Offside'], ['a penalty', 'facemask penalty', 'Face mask'],
    ['went to Michigan', 'brady', 'Tom Brady'], ['went to Michigan', 'tom bradey', 'Tom Brady'], ['Heisman', 'Johny Manziel', 'Johnny Manziel'], ['tailgate', 'burger', 'Burgers'], ['halftime', 'beyonce', 'Beyoncé'], ['halftime', 'the weekend', 'The Weeknd'],
    ['a position', 'QB', 'Quarterback'], ['a football play', 'statue of liberty play', 'Statue of Liberty'], ['name Smith', 'emmitt smith', 'Emmitt Smith'], ['Ole Miss', 'dk metcalf', 'DK Metcalf'], ['Ole Miss', 'aj brown', 'A.J. Brown'], ['name Joe', 'joe namath', 'Joe Namath'], ['to Notre Dame', 'Joe Montana', 'Joe Montana']]) assert.equal(says(q, t), n, `${q}: ${t}`);
  const how = (q, t) => (BK.read(Q(q), t) || {}).how || null;
  for (const [q, t, h] of [['a position', 'quaterback', 'fixed'], ['a position', 'tite end', 'fixed'], ['Super Bowl MVP', 'patrik mahomez', 'fixed'], ['Super Bowl MVP', 'jalin herts', 'fixed'], ['fans yell', 'booooo', 'yes'], ['does on the sideline', 'yelling', 'yes'], ['tailgate', 'a big grill', 'close'], ['tailgate', 'barbecuing on the grill', 'close'], ['does on the sideline', 'hollering at people', 'close'], ['a penalty', 'grabbing the facemask', 'close'], ['ruins a football', 'the tv broke', 'close'], ['lose', 'got too many injuries', 'close'], ['starts with P', 'fake punt', null], ['starts with P', 'sack', null], ['a penalty', 'touchdown', null], ['starts with P', 'passing the ball', 'close'], ['named after an animal', 'bills', null], ['a position', 'goalie', null]]) assert.equal(how(q, t), h, `${q}: ${t}`);
  for (const [q, t] of [['named after an animal', 'cowboys'], ['went to Michigan', 'Peyton Manning'], ['a penalty', ''], ['a penalty', '<b>x'], ['no NFL team', 'texas'], ['a position', 'x']]) assert.equal(says(q, t), null, `${q}: ${t}`);
});

test('what everyone says is worth little, what nobody says is worth 100', () => {
  const g = (q, t) => BK.GRADES[BK.find(Q(q), t).r][0];
  assert.equal(g('a penalty', 'holding'), 10); assert.equal(g('a penalty', 'palpably unfair act'), 100); assert.equal(g('football movie', 'Ace Ventura'), 15); assert.equal(g('to Alabama', 'Derrick Henry'), 10); assert.equal(g('a quarterback drafted in the first', 'Mahomes'), 10); assert.ok(g('a quarterback drafted in the first', 'Johnny Manziel') < 85, 'a famous bust is not a deep cut');
});

test('one answer each, wrong is worth nothing, and the clock runs through a reload', () => {
  let R = BK.forDay(day(6), D, P); const list = i => BK.answers(B.all[R.qs[i]]); assert.equal(BK.answer(R, 'x', D, P, 0), false, 'not before it starts'); BK.start(R, 0);
  assert.equal(BK.answer(R, '  ', D, P, 1000), false, 'nothing typed is not an answer');
  const x = list(0).find(x => x.r === 5); assert.equal(BK.answer(R, x.n, D, P, 2000), true); assert.equal(R.ans[0].y, 100); assert.ok(R.ans[0].also.length === 5 && R.ans[0].also.every(a => a[1] !== x.n));
  assert.equal(BK.answer(R, list(0)[0].n, D, P, 2000), false, 'locked in');
  BK.start(R, 10000); R = JSON.parse(JSON.stringify(R)); assert.ok(BK.ok(R, D, P)); assert.equal(BK.expire(R, D, P, 34000), false); assert.equal(Math.ceil(BK.left(R, 34500)), 1);
  BK.answer(R, list(1)[0].n, D, P, 36000); assert.equal(R.ans[1].y, 0); assert.equal(R.ans[1].late, 1);
  BK.start(R, 0); assert.equal(BK.answer(R, 'qqxxqqzz', D, P, 1), true); assert.deepEqual([R.ans[2].y, R.ans[2].miss], [0, 'qqxxqqzz']);
  while (R.ans.length < 7) { BK.start(R, 0); BK.skip(R, D, P); } assert.equal(BK.start(R, 0), false); assert.ok(BK.finish(R)); assert.equal(BK.finish(R), false);
  const r = BK.result(R); assert.deepEqual([r.score, r.rec, r.grid, r.pts.length, r.label], [100, '1/7', '5666666', 7, 'Drove to your 13']); assert.equal(BK.emoji(r.grid), '💎⬛⬛⬛⬛⬛⬛');
});

test('something close is asked about once, and then it is your answer', () => {
  const N = BK.forDay(day(6), D, P); N.qs[0] = Q('last name Smith').q; BK.start(N, 0); assert.deepEqual(BK.answer(N, 'Smith', D, P, 1), { which: 'Smith' }); assert.equal(N.step, 'ask');
  const R = BK.forDay(day(6), D, P); R.qs[0] = Q('a penalty').q; BK.start(R, 0);
  assert.deepEqual(BK.answer(R, 'hit in the head', D, P, 1), { maybe: 'Late hit' }); assert.equal(R.step, 'ask'); assert.equal(BK.answer(R, 'hit in the head', D, P, 2, true), true); assert.equal(R.ans[0].y, 0);
});

test('a touchdown takes nearly everything', () => {
  const end = pts => BK.result({ qs: Array(7).fill('x'), ans: pts.map(y => ({ n: 'x', y, g: BK.GRADES.findIndex(g => g[0] === y) })) }).label;
  assert.equal(end([85, 85, 85, 85, 85, 85, 85]), 'Drove to their 21'); assert.equal(end([100, 85, 85, 85, 85, 85, 85]), 'Touchdown'); assert.equal(end([100, 100, 85, 85, 85, 85, 60]), 'Touchdown'); assert.equal(end([100, 85, 85, 85, 85, 85, 60]), 'Drove to their 22');
  assert.equal(end([60, 60, 60, 30, 30, 30, 30]), 'Drove to your 40'); assert.equal(end([0, 0, 0, 0, 0, 0, 0]), 'Went nowhere');
});

test('the shout after an answer is true, and quiet when there is nothing to shout', () => {
  const R = (...pts) => ({ ans: pts.map(y => ({ y })) });
  for (const [p, h] of [[[10], ''], [[60, 0], ''], [[60], ''], [[60, 60], '2 in a row. Heating up!'], [[60, 60, 60], '3 in a row. On fire!'], [[0, 85], 'Bounced right back!'], [[100], 'You found the hidden one!'], [[85, 85, 85, 30, 100], 'You found the hidden one!'], [[85, 85, 85, 85, 30, 15], 'Across midfield!'], [[85, 85, 85, 85, 85, 85, 100], 'Touchdown!']]) assert.equal(BK.hype(R(...p)), h, p.join());
  assert.ok(BK.forTD(R(85, 85, 85, 85, 85, 85))); assert.ok(!BK.forTD(R(85, 85, 85, 85, 85, 60))); assert.ok(!BK.forTD(R(85, 85)));
});

test('a friend link carries the score and nothing else', () => {
  const u = BK.unpack(BK.pack(5, [10, 0, 100, 60, 85, 30, 15])); assert.deepEqual([u.no, u.score], [5, 300]);
  for (const x of ['', 'a.b', '5.1.2', '5.10.0.100.40.60.30.10', '5.10.0.100.60.85.30.<b>', null]) assert.equal(BK.unpack(x), null);
});
