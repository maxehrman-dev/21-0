// The daily challenge: the same for everyone, a fair list behind every prompt, and answers read the way people type them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const BK = createRequire(import.meta.url)('../ball.js');
const json = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const D = json('data.json'), P = json('people.json'), B = BK.bank(D, P), all = Object.values(B.all);
const day = i => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);
const Q = s => { const p = all.find(p => p.q === s) || all.find(p => p.q.includes(s)); assert.ok(p, s); return p; }, says = (s, t) => (BK.find(Q(s), t) || {}).n || null;

test('every question has plenty of answers, exactly one worth 100 with a story, and no answer twice', () => {
  assert.equal(all.length, B.order.length * 7); assert.ok(B.order.length >= 9);
  for (const p of all) {
    const L = BK.answers(p), gem = L.filter(x => x.r === 5); assert.ok(L.length >= 75, `${p.q}: only ${L.length} answers`); assert.ok(L.filter(x => x.r < 2).length >= 8, `${p.q}: easy ones come to mind`); assert.equal(gem.length, 1, `${p.q}: one answer is worth 100`); assert.ok(BK.fact(p.q, gem[0].n).length > 10, `${p.q}: ${gem[0].n} has a story`);
    for (let r = 0; r < 4; r++) assert.ok(L.some(x => x.r === r), `${p.q}: something worth ${BK.GRADES[r][0]}`);
    const keys = L.flatMap(x => x.keys); assert.equal(new Set(keys).size, keys.length, p.q);
    for (const x of L) for (const k of x.keys) assert.equal(BK.find(p, k), x, `${p.q}: ${k}`);
  }
});

test('most questions are not about players, and none asks for a number or a plain list of teams or colleges', () => {
  for (const L of B.order) { assert.equal(L.length, 7); assert.ok(L.filter(q => !/player|quarterback|kicker|receiver|running back|lineman|Heisman|MVP/.test(q) || !BK.who(q)).length >= 4, L.join()); }
  assert.ok(P.q.filter(q => q.who === 1).length < all.length / 2); B.order.forEach(L => assert.ok(L.filter(q => P.q.find(x => x.q === q).who === 1).length <= 3, L.join()));
  for (const p of all) assert.ok(!/in the cast of|character (in|on)|the TV show/.test(p.q), 'nothing about one show or movie: ' + p.q);
  for (const p of all) { assert.ok(!/^(how many|an? NFL team$|a college$)/.test(p.q), p.q); assert.ok(BK.answers(p).every(x => !/^\d+$/.test(x.n)), p.q); }
});

test('no two alike in a day or two days in a row, the last day running into the first', () => {
  const days = readFileSync(new URL('../tools/questions.txt', import.meta.url), 'utf8').split(/^== day \d+$/m).slice(1).map(t => [...t.matchAll(/^[?@&] (.+)$/gm)].map(m => m[1].split('|').map(x => x.trim())));
  assert.deepEqual(days.map(L => L.map(x => x[1])), B.order, 'people.json is built from it');
  days.forEach((L, i) => { const k = L.map(x => x[3]), next = days[(i + 1) % days.length].map(x => x[3]); assert.ok(k.every(Boolean)); assert.equal(new Set(k).size, 7, k.join()); assert.deepEqual(k.filter(x => next.includes(x)), [], `day ${i + 1}`); });
});

test('where the points come from is nobody else\'s count: nothing on screen mentions one', () => {
  for (const f of ['app.js', 'ball.js', 'index.html', 'beat.html', 'people.json']) assert.ok(!/wikipedia|looked up/i.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')), f);
});

test('the long lists keep out nobodies, hold everyone who made the cut, and are quick to look through', () => {
  const has = (q, n) => assert.equal(says(q, n), n, `${q}: ${n}`), not = (q, n) => assert.equal(says(q, n), null, `${q}: ${n}`);
  assert.ok(BK.answers(Q('scored an NFL touchdown since 2010')).length > 2000); assert.ok(BK.answers(Q('drafted in the first round since 2000')).length > 800); assert.ok(all.filter(p => BK.answers(p).length >= 200).length >= 15);
  has('touchdown in a Super Bowl since 2000', 'Mike Vrabel'); has('player drafted in the first round since 2000', 'JaMarcus Russell'); not('drafted in the first round since 2000', 'Tom Brady'); has('played for the Eagles', 'Nick Foles'); not('played for the Eagles', 'Randall Cunningham'); has('Pro Football Hall of Fame', 'Joe Montana'); not('Pro Football Hall of Fame', 'Tom Brady'); not('20 or more career sacks', 'Tom Brady'); has('NFL teams has called home, any year', 'StubHub Center'); assert.equal(says('NFL teams has called home, any year', 'heinz field'), 'Acrisure Stadium'); has('coached 30 or more', 'Greg Schiano'); not('coached 30 or more', 'Urban Meyer');
  for (const p of [Q('played for the Eagles'), Q('scored an NFL touchdown since 2010')]) { BK.read(p, 'warm up please'); const ms = [...'abcde'].map(c => { const t = performance.now(); BK.read(p, 'some long wrong answer ' + c); return performance.now() - t; }).sort((a, b) => a - b); assert.ok(ms[1] < 150, `${p.q}: ${ms}`); }      // a busy machine slows some of them, not all
});

test('one round a day, the sets in order, and nothing repeats until every one has been played', () => {
  assert.equal(BK.DAILIES, 1); const N = B.order.length, seen = new Set(); assert.deepEqual(BK.forDay('2026-12-25', D, P).qs, B.order[0]);
  for (let i = 0; i < N; i++) for (const q of BK.forDay(day(3 + i), D, P).qs) { assert.ok(!seen.has(q), q); seen.add(q); }
  assert.equal(seen.size, all.length); assert.deepEqual(BK.forDay(day(3 + N), D, P).qs, B.order[0]); assert.equal(BK.forDay(day(0), D, P).qs.length, 7);
  assert.ok(BK.ok(BK.forDay(day(5), D, P), D, P)); assert.deepEqual(BK.forDay(day(5), D, P), BK.forDay(day(5), D, P));
});

test('people are right however they say it, nicknames too', () => {
  for (const [q, t, n] of [['200 or more career catches', 'gronk', 'Rob Gronkowski'], ['200 or more career catches', 'megatron', 'Calvin Johnson'], ['Heisman', 'rg3', 'Robert Griffin III'], ['Heisman', 'Johny Manziel', 'Johnny Manziel'], ['route', 'slant and go', 'Sluggo'], ['a football movie', 'the longest yard', 'The Longest Yard'], ['do to a football', 'fumble', 'Fumble it'], ['stat kept', 'ints', 'Interceptions'], ['a penalty', 'DPI', 'Pass interference'], ['a penalty', 'facemask penalty', 'Face mask'], ['a penalty', 'ofsides', 'Offside'],
    ['an NFL team has called home', 'saint louis', 'St. Louis'], ['an NFL team has called home', 'baltimore', 'Baltimore'], ['an NFL team has called home', 'houston', 'Houston'], ['someone who has performed at a Super Bowl halftime show', 'jlo', 'Jennifer Lopez'], ['performed at a Super Bowl halftime show', 'beyonce', 'Beyoncé'], ['performed at a Super Bowl halftime show', 'timberlake', 'Justin Timberlake'], ['owns part of an NFL team', 'the fans', 'The fans'], ['won a playoff game', 'mahomes', 'Patrick Mahomes'], ['a top-level college football team plays', 'the big house', 'Michigan Stadium']]) assert.equal(says(q, t), n, `${q}: ${t}`);
  for (const [q, t] of [['a football movie', 'kill them'], ['a penalty', 'quarterback'], ['a penalty', 'goalie'], ['a penalty', ''], ['a penalty', '<b>x'], ['an NFL team has called home', 'London'], ['won a playoff game', 'Archie Manning'], ['Monday Night', 'Barry Sanders']]) assert.equal(says(q, t), null, `${q}: ${t}`);
});

test('what is on record is said next to the answer', () => {
  assert.equal(BK.why(Q('200 or more career catches').q, 'Travis Kelce').replace(/[\d,]+/, 'N'), 'caught N'); assert.match(BK.why(Q('a top 10 pick').q, 'Joe Burrow'), /2020/); assert.equal(BK.why('nothing', 'x'), ''); assert.equal(BK.fact('nothing', 'x'), '');
  assert.equal(BK.fact(Q('name of a mascot').q, 'Swoop'), 'Philadelphia Eagles');
});

test('a wrong answer costs nothing but time, the first right one is locked in, and only the clock ends it with nothing', () => {
  let R = BK.forDay(day(6), D, P); const list = i => BK.answers(B.all[R.qs[i]]); assert.equal(BK.answer(R, 'x', D, P, 0), false, 'not before it starts'); BK.start(R, 0);
  assert.equal(BK.answer(R, '  ', D, P, 1000), false, 'nothing typed is not an answer');
  for (const t of ['qqxxqqzz', 'zzyyzz']) { assert.deepEqual(BK.answer(R, t, D, P, 1500), { no: t, real: false }); assert.equal(R.step, 'ask'); assert.equal(R.ans.length, 0); }
  const x = list(0).find(x => x.r === 5), y = list(1)[0]; assert.equal(BK.answer(R, x.n, D, P, 2000), true); assert.equal(R.ans[0].y, 100); assert.ok(R.ans[0].also.length >= 3 && R.ans[0].also.every(a => a[1] !== x.n));
  assert.equal(BK.answer(R, list(0)[0].n, D, P, 2000), false, 'locked in');
  BK.start(R, 10000); R = JSON.parse(JSON.stringify(R)); assert.ok(BK.ok(R, D, P)); assert.equal(BK.expire(R, D, P, 34000), false); assert.equal(Math.ceil(BK.left(R, 34500)), 1);
  BK.answer(R, list(1)[0].n, D, P, 36000); assert.equal(R.ans[1].y, 0); assert.equal(R.ans[1].late, 1);
  while (R.ans.length < 7) { BK.start(R, 0); BK.expire(R, D, P, 26000); } assert.equal(BK.start(R, 0), false); assert.ok(BK.finish(R)); assert.equal(BK.finish(R), false);
  const r = BK.result(R); assert.deepEqual([r.score, r.rec, r.grid, r.pts.length, r.label], [100, '1/7', '5666666', 7, 'Common day']); assert.equal(BK.emoji(r.grid), '💎⬛⬛⬛⬛⬛⬛');
  const W = BK.forDay(day(6), D, P); W.qs[0] = Q('a penalty').q; BK.start(W, 0); assert.deepEqual(BK.answer(W, 'Tom Brady', D, P, 1), { no: 'Tom Brady', real: true });
});

test('bad spelling still finds the answer', () => {
  for (const [q, t, n] of [['a penalty', 'ruffing the pasr', 'Roughing the passer'], ['a penalty', 'intenshunal grounding', 'Intentional grounding'], ['a penalty', 'horse coller', 'Horse-collar tackle'],
    ['head coach who has won', 'zndy reid', 'Andy Reid'], ['head coach who has won', 'bill bellicheck', 'Bill Belichick'], ['head coach who has won', 'mikeshanahan', 'Mike Shanahan'], ['won a playoff game', 'nik foals', 'Nick Foles'], ['won a playoff game', 'ben rothlesburger', 'Ben Roethlisberger'], ['a position on', 'quaterbak', 'Quarterback'], ['a football movie', 'forest gump', 'Forrest Gump']]) { const m = BK.read(Q(q), t); assert.equal(m && m.x.n, n, t); assert.notEqual(m.how, 'yes', t + ' is asked about'); }
  for (const [q, t] of [['a penalty', 'pencil'], ['head coach who has won', 'Tom Brady'], ['a penalty', 'quarterback']]) { const m = BK.read(Q(q), t); assert.ok(!m || m.how !== 'yes', t); }
});

test('something close is asked about, and nothing is locked until you say yes', () => {
  const R = BK.forDay(day(6), D, P); R.qs[0] = Q('a penalty').q; BK.start(R, 0); const m = BK.answer(R, 'hit in the head', D, P, 1); assert.ok(m.maybe, JSON.stringify(m)); assert.equal(R.step, 'ask');
  assert.equal(BK.answer(R, m.maybe, D, P, 2), true); assert.ok(R.ans[0].y > 0);
  // a slip and other words are asked about too, never put right on the quiet. So is another name for it. Only its own name just counts
  const ask = (q, t) => { const R = BK.forDay(day(6), D, P); R.qs[0] = Q(q).q; BK.start(R, 0); const m = BK.answer(R, t, D, P, 1); return m === true ? R.ans[0].n : [m.maybe, R.ans.length]; };
  for (const [q, t, n] of [['a penalty', 'taunning', 'Taunting'], ['a penalty', 'grabbing the facemask', 'Face mask'], ['won a playoff game', 'patrik mahomez', 'Patrick Mahomes'], ['won a playoff game', 'manning', 'Peyton Manning'], ['won a playoff game', 'mahomes', 'Patrick Mahomes'], ['a penalty', 'DPI', 'Pass interference']]) assert.deepEqual(ask(q, t), [n, 0], t);
  for (const [q, t, n] of [['a penalty', 'taunting', 'Taunting'], ['a penalty', 'false starts', 'False start'], ['won a playoff game', 'eli manning', 'Eli Manning']]) assert.equal(ask(q, t), n, t);
  // every name it can offer is taken when you say yes
  for (const p of all) for (const x of BK.answers(p).filter((_, i) => i % 41 === 0)) { const R = BK.forDay(day(6), D, P); R.qs[0] = p.q; BK.start(R, 0); assert.equal(BK.answer(R, x.n, D, P, 1), true, x.n); assert.equal(R.ans[0].n, x.n); }
});

test('asked at the last second, you still have time to say yes, once', () => {
  const R = BK.forDay(day(6), D, P); R.qs[0] = Q('a penalty').q; BK.start(R, 0); assert.ok(BK.answer(R, 'taunning', D, P, 24000).maybe); assert.equal(BK.expire(R, D, P, 26000), false); assert.equal(Math.round(BK.left(R, 24000)), 5);
  BK.answer(R, 'taunning', D, P, 28500); assert.equal(BK.expire(R, D, P, 29100), true); assert.equal(R.ans[0].y, 0);
});

test('the day is named by its score', () => {
  const end = pts => BK.result({ qs: Array(7).fill('x'), ans: pts.map(y => ({ n: 'x', y, g: BK.GRADES.findIndex(g => g[0] === y) })) }).label;
  assert.equal(end([100, 85, 85, 85, 85, 85, 85]), 'Legendary day'); assert.equal(end([85, 85, 85, 85, 85, 85, 85]), 'Epic day'); assert.equal(end([60, 60, 60, 60, 30, 30, 30]), 'Rare day'); assert.equal(end([30, 30, 30, 30, 30, 15, 10]), 'Uncommon day'); assert.equal(end([10, 0, 0, 0, 0, 0, 0]), 'Common day'); assert.equal(end([0, 0, 0, 0, 0, 0, 0]), 'Blank day');
});

test('the shout after an answer is true, and quiet when there is nothing to shout', () => {
  const R = (...pts) => ({ ans: pts.map(y => ({ y })) });
  for (const [p, h] of [[[10], ''], [[60, 0], ''], [[60], ''], [[60, 60], '2 in a row. Heating up!'], [[60, 60, 60], '3 in a row. On fire!'], [[0, 85], 'Bounced right back!'], [[100], 'The one answer worth 100!'], [[85, 85, 85, 30, 100], 'The one answer worth 100!'], [[85, 85, 85, 85, 30, 15], '']]) assert.equal(BK.hype(R(...p)), h, p.join());
});

test('a friend link carries the score and nothing else', () => {
  const u = BK.unpack(BK.pack(5, [10, 0, 100, 60, 85, 30, 15])); assert.deepEqual([u.no, u.n, u.score], [5, 1, 300]); assert.equal(BK.unpack(BK.pack(5, [10, 0, 100, 60, 85, 30, 15], 3)).n, 3, 'the third of the day');
  for (const x of ['', 'a.b', '5.1.2', '5.10.0.100.40.60.30.10', '5.10.0.100.60.85.30.<b>', null]) assert.equal(BK.unpack(x), null);
});
