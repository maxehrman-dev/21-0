// The daily challenge: the same for everyone, always answerable, and it always says why an answer is wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const BK = createRequire(import.meta.url)('../ball.js');
const DATA = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const day = i => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);
const P = BK.ctx(DATA).L, copy = x => JSON.parse(JSON.stringify(x));

test('every day has six answerable questions, a new rule, and nothing asked twice in two weeks', () => {
  let last = null;
  for (let b = 0; b < 12; b++) {
    const seen = new Set();
    for (let i = b * 14; i < b * 14 + 14; i++) {
      const R = BK.forDay(day(i), DATA); assert.notEqual(R.rule, last); last = R.rule; assert.equal(R.qs.length, 6, day(i));
      R.qs.forEach((q, k) => { assert.ok(!seen.has(q.t), q.t); seen.add(q.t); assert.ok(q.n >= 6, `${day(i)} ${q.t} ${q.n}`); assert.equal(BK.board(R, k, DATA).length, q.n); });
    }
  }
  assert.deepEqual(BK.forDay(day(20), DATA), BK.forDay(day(20), DATA));
});

test('famous answers are worth 10, forgotten ones 100, and a double doubles', () => {
  const R = BK.forDay(day(6), DATA); assert.equal(BK.answer(R, P[0].id, DATA, 0), false, 'not before it starts');
  R.rule = 'nfc'; BK.start(R, 1000); const B = BK.board(R, 0, DATA); assert.ok(BK.double(R)); BK.answer(R, B[0].id, DATA, 2000);
  assert.equal(R.ans[0].pts, 20); BK.start(R, 3000); assert.equal(BK.double(R), false, 'one double a day');
  const C = BK.board(R, 1, DATA); BK.answer(R, C.filter(p => p.id !== B[0].id).at(-1).id, DATA, 4000); assert.ok(R.ans[1].base >= 90);
  assert.equal(BK.answer(R, C[0].id, DATA, 4000), false, 'the question is closed');
});

test('a wrong answer says why, gives one more try for half, and then closes', () => {
  const R = BK.forDay(day(6), DATA); R.rule = 'nfc'; BK.start(R, 0); const B = BK.board(R, 0, DATA), no = P.filter(p => !B.includes(p));
  BK.answer(R, no[0].id, DATA, 1); assert.equal(R.step, 'ask'); assert.ok(R.oops.startsWith(no[0].n)); BK.answer(R, B[0].id, DATA, 2); assert.equal(R.ans[0].pts, 5);
  BK.start(R, 0); BK.answer(R, no[5].id, DATA, 1); BK.answer(R, no[6].id, DATA, 1); assert.equal(R.step, 'shown'); assert.equal(R.ans[1].pts, 0); assert.ok(R.ans[1].miss);
  for (let i = 0; i < 40; i++) { const X = BK.forDay(day(i), DATA); for (let q = 0; q < 6; q++) { X.i = q; X.step = 'ask'; X.at = 0; X.tries = 0; const f = new Set(BK.board(X, q, DATA)); for (const p of P.filter((p, k) => k % 97 === i % 97 && !f.has(p))) { X.tries = 0; X.step = 'ask'; X.ans = []; BK.answer(X, p.id, DATA, 1); assert.ok(X.oops && !/undefined|NaN/.test(X.oops), X.oops); } } }
});

test('the house rules that look back at earlier answers hold', () => {
  for (const [id, same] of [['teams', (a, b) => a.tm === b.tm], ['letters', (a, b) => a.l[0] === b.l[0]]]) {
    const R = BK.forDay(day(6), DATA); R.rule = id; BK.start(R, 0); const A = BK.board(R, 0, DATA), B = BK.board(R, 1, DATA); const a = A.find(x => B.some(b => b !== x && same(x, b)));
    BK.answer(R, a.id, DATA, 1); BK.start(R, 1); BK.answer(R, B.find(b => b !== a && same(a, b)).id, DATA, 2); assert.match(R.oops, /already used/);
  }
});

test('time runs out on the real clock, even through a reload', () => {
  let R = BK.forDay(day(6), DATA); R.rule = 'nfc'; BK.start(R, 0); R = copy(R); assert.equal(BK.expire(R, DATA, 44000), false); assert.equal(Math.ceil(BK.left(R, 44500)), 1);
  BK.answer(R, BK.board(R, 0, DATA)[0].id, DATA, 46000); assert.equal(R.ans[0].pts, 0); assert.equal(R.ans[0].late, 1);
});

test('the finale: land on 21, stop short, or go over', () => {
  const go = ids => { const R = BK.forDay(day(6), DATA); R.rule = 'nfc'; R.fin = 'sk'; for (let i = 0; i < 6; i++) { BK.start(R, 0); BK.skip(R, DATA); } BK.start(R, 0); for (const id of ids) BK.answer(R, id, DATA, 1); return R; };
  const sk = p => (p.s && p.s.sk) || 0, by = v => P.find(p => p.pos === 'EDGE' && sk(p) === v), big = P.filter(p => p.pos === 'EDGE').sort((a, b) => sk(b) - sk(a));
  let R = go([P.find(p => p.pos === 'QB').id]); assert.equal(R.picks.length, 0); assert.equal(R.step, 'ask', 'the wrong position is free');
  R = go([big[0].id]); assert.equal(R.ans[6].sum, 23); assert.equal(R.ans[6].pts, 0);
  R = go([big[1].id]); assert.equal(R.step, 'ask'); const need = 21 - BK.total(R), y = big.slice(2).find(a => big.some(b => b !== a && b !== big[1] && sk(a) + sk(b) === need)), z = big.find(b => b !== y && b !== big[1] && sk(y) + sk(b) === need);
  R = go([big[1].id, y.id, z.id]); assert.equal(R.ans[6].pts, 100); assert.ok(BK.finish(R)); assert.equal(R.step, 'over'); assert.equal(BK.result(R).score, 100); assert.equal(BK.finish(R), false);
  R = go([by(8).id]); assert.ok(BK.stand(R, DATA)); assert.equal(R.ans[6].pts, 9);
});

test('search finds people however they are typed, and hides who is famous', () => {
  const R = BK.forDay(day(6), DATA), f = t => BK.search(R, t, DATA, 6).L.map(p => p.n);
  assert.deepEqual(f('jj mcc'), ['J.J. McCarthy']); assert.ok(f("ja'marr ch").includes("Ja'Marr Chase")); assert.ok(f('jamarr chase').includes("Ja'Marr Chase")); assert.deepEqual(f('j'), []); assert.deepEqual(f('<b>zzz'), []);
  assert.ok(f('st brown').includes('Amon-Ra St. Brown'));
});

test('a friend link carries the score and nothing else', () => {
  const u = BK.unpack(BK.pack(5, [10, 0, 100, 40, 200, 33, 76])); assert.deepEqual([u.no, u.score], [5, 459]);
  for (const x of ['', 'a.b', '5.1.2', '5.10.0.100.40.200.33.9999', '5.10.0.100.40.200.33.<b>', null]) assert.equal(BK.unpack(x), null);
});
