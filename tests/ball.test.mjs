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

test('every prompt has plenty of answers, the rarest worth the most, and no answer stands twice', () => {
  assert.ok(Object.values(B.decks).flat().length > 140); assert.ok(!all.some(p => /^an? (NFL team|college(?! football rivalry)|US state)|mascot|^a city/.test(p.q)), 'no plain lists of teams, colleges or places');
  for (const p of all) {
    const L = BK.answers(p); assert.ok(L.length >= 8, p.q); assert.ok(new Set(L.map(x => x.r)).size >= 4, p.q); assert.ok(L.some(x => x.r === 0), p.q); assert.equal(L.filter(x => x.r === 5).length, 1, `${p.q}: one answer is worth 100`);
    if (!p.u && !BK.who(p.q)) for (let r = 0; r < 6; r++) assert.ok(L.some(x => x.r === r), `${p.q}: grade ${r}`);
    assert.equal(new Set(L.map(x => x.keys[0])).size, L.length, p.q); assert.ok(L.every(x => x.n && x.keys[0] && x.r < 6), p.q);
    for (const x of L.filter((_, i) => i % 9 === 0)) assert.equal(BK.find(p, x.n), x, `${p.q}: ${x.n}`);
  }
});

test('where something is counted, a rarer answer is never worth less, and the count is shown', () => {
  const F = all.filter(p => p.u); assert.equal(F.length, 2);
  for (const p of F) { const L = BK.answers(p); for (let i = 1; i < L.length; i++) { assert.ok((p.N[L[i].n] ?? 1) <= (p.N[L[i - 1].n] ?? 1), p.q); assert.ok(L[i].r >= L[i - 1].r, `${p.q}: ${L[i].n}`); if (L[i].r < 5 && p.N[L[i].n] === p.N[L[i - 1].n]) assert.equal(L[i].r, L[i - 1].r, `${p.q}: the same count, the same points`); } assert.match(BK.why(p.q, L[0].n), /\d/); }
  assert.equal(BK.answers(Q('hosted an NFL game')).length > 170, true); const s = 'a stadium that has hosted an NFL game'; assert.equal(BK.why(s, 'Santiago Bernabéu'), '2 games played there'); assert.match(BK.why('a penalty in the NFL', 'Clipping'), /^called \d+ times? since/); assert.equal(BK.why('a running play', 'Draw'), '');
});

test('people are worth more the less they are looked up, and the game says how often that is', () => {
  const W = all.filter(p => BK.who(p.q)); assert.ok(W.length > 120);
  for (const p of W) {
    const L = BK.answers(p), v = L.map(x => +(BK.why(p.q, x.n).match(/looked up ([\d,]+) times/) || [0, '0'])[1].replace(/,/g, '')); assert.ok(v[0] > 0, p.q);
    for (let i = 1; i < L.length - 1; i++) { assert.ok(v[i] <= v[i - 1], `${p.q}: ${L[i].n}`); assert.ok(L[i].r >= L[i - 1].r, `${p.q}: ${L[i].n}`); }
    const top = L.filter(x => x.r === 0).length; assert.ok(top >= 2 && top <= 12, p.q);
  }
  for (const k of ['twist', 'both']) for (const q of B.decks[k]) { const x = BK.answers(B.all[q]).find(x => x.r === 5); assert.ok(BK.fact(q, x.n).length > 10, q); }
});

test('two players with one name are told apart', () => {
  const R = BK.forDay(day(6), D, P); R.qs[0] = Q('both the Broncos and the Chiefs').q; BK.start(R, 0); const m = BK.answer(R, 'Lamar Jackson', D, P, 1); assert.deepEqual(m, { maybe: 'Lamar Jackson (cornerback)' }); assert.equal(BK.answer(R, m.maybe, D, P, 2), true);
});

test('every day has seven different prompts, and none comes back within five days', () => {
  const last = {};
  for (let i = 0; i < 400; i++) {
    const L = BK.forDay(day(i), D, P).qs; assert.equal(new Set(L).size, 7);
    assert.equal(L.filter(q => B.decks.list.includes(q)).length, 3); assert.ok(!L.some(q => /how many|the number|score of/.test(q)), 'none asks for a number');
    for (const d of ['twist', 'both', 'place', 'star']) assert.equal(L.filter(q => B.decks[d].includes(q)).length, 1, d);
    for (const q of L) { assert.ok(last[q] == null || i - last[q] >= 5, `${q}: ${i - last[q]} days`); last[q] = i; }
  }
  assert.deepEqual(BK.forDay(day(20), D, P), BK.forDay(day(20), D, P));
});

test('answers people were right about, and the same thing under another name is worth the same', () => {
  const got = (q, t) => { const m = BK.read(B.all[Object.keys(B.all).find(k => k.includes(q))], t); return m && m.how !== 'maybe' ? m.x.n : null; }, pts = (q, t) => BK.read(B.all[Object.keys(B.all).find(k => k.includes(q))], t).x.r;
  for (const [q, L] of [['head coach since 2000', ['John Fassel', 'Darren Rizzi', 'Jeff Ulbrich', 'Jerry Rosburg']], ['went to Alabama', ['Don Hutson', 'Bart Starr']]]) for (const t of L) assert.ok(got(q, t), `${q}: ${t}`);
  for (const [q, a, b] of [['football field', '30 yard line', 'Yard line'], ['game or play with', 'Tyree catch', 'Helmet Catch']]) assert.equal(got(q, a), b);
  for (const [q, t] of [['kind of block', 'cinder block']]) assert.equal(got(q, t), null, t);
});

test('every question is about the game itself, and says so when college counts too', () => {
  for (const p of all) assert.ok(!/movie|video game|bowl game|trophy or award|quote|tradition|calendar|broadcast|every year|banned|something a (quarterback|receiver|kicker)|a mistake|a decision|a reason|a way (a|to)|who owns|halftime|announcer|league other|joins or/.test(p.q), p.q);
  assert.equal(BK.college('a kind of kick in football'), true); for (const q of ['a penalty in the NFL', "an NFL player's nickname", 'a Heisman Trophy winner', 'a college football rivalry with a name', B.decks.place[0]]) assert.equal(BK.college(q), false, q);
});

test('the ten a day are all different, and the first is the daily', () => {
  for (const i of [0, 3, 40]) {
    const L = Array.from({ length: BK.DAILIES }, (_, n) => BK.forDay(day(i), D, P, n + 1)); assert.deepEqual(L[0], BK.forDay(day(i), D, P)); assert.equal(new Set(L.map(R => R.key)).size, BK.DAILIES);
    for (const R of L) { assert.ok(BK.ok(R, D, P)); assert.equal(new Set(R.qs).size, 7); assert.equal(R.qs.filter(q => B.decks.list.includes(q)).length, 3); }
    const five = L.slice(0, 5).flatMap(R => R.qs); assert.equal(new Set(five).size, 35, 'nothing twice in the first five');
  }
});

test('every fact belongs to an answer, and everything worth 100 on a written list has one', () => {
  const W = all.filter(p => p.F && p.k === 'thing' && Object.keys(p.F).length); assert.ok(W.length > 20);
  for (const p of W) {
    assert.deepEqual(Object.keys(p.F).filter(n => n[0] === '?'), [], p.q);
    for (const x of BK.answers(p).filter(x => x.r === 5)) { const f = BK.fact(p.q, x.n); assert.ok(f.length > 10 && f.length < 100, `${p.q}: ${x.n}`); }
  }
  assert.match(BK.fact('a kind of kick in football', 'Fair catch kick'), /57 yards/); assert.equal(BK.fact('a kind of kick in football', 'Punt'), ''); assert.equal(BK.fact('nothing', 'x'), '');
  const R = BK.forDay(day(6), D, P); R.qs[0] = 'a kind of kick in football'; BK.start(R, 0); BK.answer(R, 'punt', D, P, 1);
  for (const [g, n] of R.ans[0].also.filter(a => a[0] > 3)) assert.ok(BK.fact(R.qs[0], n), `${n}, worth ${BK.GRADES[g][0]}, is shown with its fact`);
});

test('answers count however they are typed', () => {
  for (const [q, t, n] of [['kind of kick', 'fg', 'Field goal'], ['beat a tackler', 'jump backwards', 'Backward hurdle'], ['rivalry', 'ohio state michigan', 'The Game'], ['player wears', 'jock', 'Jock strap'], ['caught a touchdown', 'jamarr chase', "Ja'Marr Chase"], ['a penalty', 'ofsides', 'Offside'], ['a penalty', 'facemask penalty', 'Face mask'],
    ['went to Michigan', 'brady', 'Tom Brady'], ['went to Michigan', 'tom bradey', 'Tom Brady'], ['Heisman', 'Johny Manziel', 'Johnny Manziel'], ['hosted an NFL game', 'stub hub', 'StubHub Center'], ['hosted an NFL game', 'azteca', 'Estadio Azteca'], ['hosted an NFL game', 'jerry world', 'AT&T Stadium'], ['hosted an NFL game', 'rfk', 'RFK Stadium'], ['hosted an NFL game', 'the astrodome', 'Astrodome'], ['hosted an NFL game', 'connie mack stadium', 'Shibe Park'], ['hosted an NFL game', 'triangle park', 'Triangle Park'], ['hosted an NFL game', 'croke park', 'Croke Park'], ['hosted an NFL game', 'tiger stadium', 'Tiger Stadium'], ['hosted an NFL game', 'lsu', 'Tiger Stadium in Baton Rouge'], ['started for the Browns', 'manziel', 'Johnny Manziel'], 
    ['a position', 'QB', 'Quarterback'], ['a trick play', 'statue of liberty play', 'Statue of Liberty'], ['Ole Miss', 'dk metcalf', 'DK Metcalf'], ['Ole Miss', 'aj brown', 'A.J. Brown'], ['to Notre Dame', 'Joe Montana', 'Joe Montana']]) assert.equal(says(q, t), n, `${q}: ${t}`);
  const how = (q, t) => (BK.read(Q(q), t) || {}).how || null;
  for (const [q, t, h] of [['a position', 'quaterback', 'fixed'], ['a position', 'tite end', 'fixed'], ['Super Bowl MVP', 'patrik mahomez', 'fixed'], ['Super Bowl MVP', 'jalin herts', 'fixed'], ['a penalty', 'grabbing the facemask', 'close'], ['a penalty', 'touchdown', null], ['a position', 'goalie', null]]) assert.equal(how(q, t), h, `${q}: ${t}`);
  for (const [q, t] of [['went to Michigan', 'Peyton Manning'], ['a penalty', ''], ['a penalty', '<b>x'], ['a stadium', 'michigan stadium'], ['a position', 'x']]) assert.equal(says(q, t), null, `${q}: ${t}`);
});

test('what everyone says is worth little, what nobody says is worth 100', () => {
  const g = (q, t) => BK.GRADES[BK.find(all.find(p => p.A && p.q.includes(q)) || Q(q), t).r][0];
  assert.equal(g('a penalty', 'holding'), 10); assert.equal(g('a penalty', 'palpably unfair act'), 85); assert.equal(g('to Alabama', 'Derrick Henry'), 10); assert.equal(g('a teammate of Tom Brady', 'Rob Gronkowski'), 10); assert.ok(g('a quarterback who has started for the Browns', 'Johnny Manziel') < 60, 'a famous bust is not a deep cut');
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
  const W = BK.forDay(day(6), D, P); W.qs[0] = 'a running play'; BK.start(W, 0); assert.deepEqual(BK.answer(W, 'Tom Brady', D, P, 1), { no: 'Tom Brady', real: true });
});

test('bad spelling still finds the answer', () => {
  for (const [q, t, n] of [['rivalry', 'ireon bowl', 'Iron Bowl'], ['game or play with', 'imaculate recption', 'Immaculate Reception'], ['game or play with', 'minniapolis mirical', 'Minneapolis Miracle'], ['a kind of tackle', 'shustring takle', 'Shoestring tackle'], ['a position', 'qaurter bak', 'Quarterback'], ['a position', 'cornrback', 'Cornerback'], ['a penalty', 'ruffing the pasr', 'Roughing the passer'], ['a penalty', 'intenshunal grounding', 'Intentional grounding'], ['a pass rusher uses', 'bullrsh', 'Bull rush'], ['a formation', 'wishbown', 'Wishbone'],
    ['head coach since', 'zndy reid', 'Andy Reid'], ['head coach since', 'bill bellicheck', 'Bill Belichick'], ['head coach since', 'mikeshanahan', 'Mike Shanahan'], ['Super Bowl MVP', 'nik foals', 'Nick Foles'], ['started for the Steelers', 'ben rothlesburger', 'Ben Roethlisberger'], ['hosted an NFL game', 'arowhed', 'Arrowhead Stadium']]) { const m = BK.read(Q(q), t); assert.equal(m && m.x.n, n, t); assert.notEqual(m.how, 'yes', t + ' is asked about'); }
  for (const [q, t] of [['a kind of block', 'cinder block'], ['a position', 'pencil'], ['head coach since', 'Tom Brady'], ['a penalty', 'touchdown']]) { const m = BK.read(Q(q), t); assert.ok(!m || m.how !== 'yes', t); }
});

test('something close is asked about, and nothing is locked until you say yes', () => {
  const R = BK.forDay(day(6), D, P); R.qs[0] = 'a penalty in the NFL'; BK.start(R, 0); const m = BK.answer(R, 'hit in the head', D, P, 1); assert.ok(m.maybe, JSON.stringify(m)); assert.equal(R.step, 'ask');
  assert.equal(BK.answer(R, m.maybe, D, P, 2), true); assert.ok(R.ans[0].y > 0);
  // a slip and other words are asked about too, never put right on the quiet. So is another name for it. Only its own name just counts
  const ask = (q, t) => { const R = BK.forDay(day(6), D, P); R.qs[0] = Q(q).q; BK.start(R, 0); const m = BK.answer(R, t, D, P, 1); return m === true ? R.ans[0].n : [m.maybe, R.ans.length]; };
  for (const [q, t, n] of [['a position', 'quaterback', 'Quarterback'], ['a penalty', 'grabbing the facemask', 'Face mask'], ['Super Bowl MVP', 'patrik mahomez', 'Patrick Mahomes'], ['Super Bowl MVP', 'manning', 'Peyton Manning'], ['Super Bowl MVP', 'mahomes', 'Patrick Mahomes'], ['a position', 'QB', 'Quarterback']]) assert.deepEqual(ask(q, t), [n, 0], t);
  for (const [q, t, n] of [['a position', 'quarterback', 'Quarterback'], ['a position', 'linebackers', 'Linebacker'], ['Super Bowl MVP', 'eli manning', 'Eli Manning']]) assert.equal(ask(q, t), n, t);
  // every name it can offer is taken when you say yes
  for (const p of all) for (const x of BK.answers(p).filter((_, i) => i % 7 === 0)) { const R = BK.forDay(day(6), D, P); R.qs[0] = p.q; BK.start(R, 0); assert.equal(BK.answer(R, x.n, D, P, 1), true, x.n); assert.equal(R.ans[0].n, x.n); }
});

test('asked at the last second, you still have time to say yes, once', () => {
  const R = BK.forDay(day(6), D, P); R.qs[0] = 'a position in football'; BK.start(R, 0); assert.ok(BK.answer(R, 'quaterback', D, P, 24000).maybe); assert.equal(BK.expire(R, D, P, 26000), false); assert.equal(Math.round(BK.left(R, 24000)), 5);
  BK.answer(R, 'quaterback', D, P, 28500); assert.equal(BK.expire(R, D, P, 29100), true); assert.equal(R.ans[0].y, 0);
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
