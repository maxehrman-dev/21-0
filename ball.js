/* The daily challenge: Ball Knowledge. Six questions built from real rosters and 2025 stats, then a finale: land on 21.
   Name one player who fits. The less famous he is among everyone who fits, the more he scores. One house rule changes every
   day. Everyone gets the same questions. No DOM and no clock of its own: the game and the tests both use this file. */
(function (root) {
'use strict';
const hashS = str => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };
function roll(...k) { let t = (hashS(k.join('|')) + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const pick = (L, ...k) => L[Math.floor(roll(...k) * L.length)];
const DAY0 = Date.UTC(2026, 11, 22);
const dayNo = k => Math.round((Date.parse(k + 'T00:00:00Z') - DAY0) / 864e5) + 1;

// ---------- the players ----------
const num = (s, re) => { const m = s && s.match(re); return m ? +m[1].replace(/,/g, '') : 0; };
function stats(pos, s) {
  if (!s) return null; const o = {g: num(s, /(\d+) G/)}, td = num(s, /(\d+) TD/), i = num(s, /(\d+) INT/);
  if (pos === 'QB') return Object.assign(o, {pass: num(s, /([\d,]+) pass yds/), ptd: td, picks: i, rush: num(s, /(-?[\d,]+) rush yds/)});
  if (pos === 'RB') return Object.assign(o, {rush: num(s, /(-?[\d,]+) rush yds/), rtd: td, rec: num(s, /(\d+) rec,/), yds: num(s, /(-?[\d,]+) rec yds/)});
  if (pos === 'WR' || pos === 'TE') return Object.assign(o, {rec: num(s, /(\d+) rec/), yds: num(s, /(-?[\d,]+) yds/), ctd: td});
  if (['EDGE', 'DT', 'LB', 'CB', 'S'].includes(pos)) return Object.assign(o, {tkl: num(s, /(\d+) tkl/), sk: num(s, /([\d.]+) sk/), int: i, pd: num(s, /(\d+) PD/)});
  return o;
}
const words = s => s.normalize('NFD').replace(/[\u0300-\u036f.'’]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
const DRAFT = {'top-10 pick': 0, 'first-round pick': 1, 'round 2 pick': 2, 'round 3 pick': 3, 'day 3 pick': 4, undrafted: 5};
const LOUD = {QB: 14, WR: 6, RB: 6, TE: 4, EDGE: 3, LB: 0, CB: 0, S: 0, DT: -1, OT: -5, IOL: -8, K: -4, P: -9};
// how well known a player is: how good, what he plays, what he did last year, where he was drafted, how long he has been around
function fame(p) {
  const s = p.s || {};
  return p.ovr + LOUD[p.pos] + (p.d === 0 ? 6 : p.d === 1 ? 4 : 0) + Math.min(6, Math.max(0, p.age - 23) * .6)
    + Math.min(14, (s.pass || 0) / 350 + ((s.rush || 0) + (s.yds || 0)) / 110 + (s.sk || 0) * .8 + (s.int || 0) * 1.2 + (s.tkl || 0) / 30) + roll(p.id) * .5;
}
let CTX = null, CTX_OF = null;
function ctx(DATA) {
  if (CTX_OF === DATA) return CTX;
  const L = DATA.players.filter(a => DATA.teams[a[3]]).map(a => {
    const w = words(a[1]), last = w.filter(x => !['jr', 'sr', 'ii', 'iii', 'iv', 'v'].includes(x));
    const p = {id: a[0], n: a[1], pos: a[2], tm: a[3], age: a[4], ovr: a[5], s: stats(a[2], a[8]), d: DRAFT[String(a[14] || '').split(',')[0]], w, f: w[0], l: last[last.length - 1], div: DATA.teams[a[3]].div, nick: DATA.teams[a[3]].nick};
    p.fame = fame(p); return p;
  });
  CTX_OF = DATA; return CTX = {L, id: new Map(L.map(p => [p.id, p]))};
}

// ---------- what a question can ask for ----------
const POS = {QB: ['quarterback'], RB: ['running back'], WR: ['wide receiver'], TE: ['tight end'], OT: ['offensive tackle'], IOL: ['guard or center', 'guards and centers'], EDGE: ['pass rusher'], DT: ['defensive tackle'], LB: ['linebacker'], CB: ['cornerback'], S: ['safety', 'safeties'], K: ['kicker'], P: ['punter']};
const posN = k => POS[k][0], posL = k => POS[k][1] || POS[k][0] + 's';
const an = s => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s;
const SAY = {g: 'games', pass: 'passing yards', ptd: 'touchdown passes', picks: 'interceptions thrown', rush: 'rushing yards', rtd: 'rushing touchdowns', rec: 'catches', yds: 'receiving yards', ctd: 'touchdown catches', tkl: 'tackles', sk: 'sacks', int: 'interceptions', pd: 'passes broken up'};
const fmt = n => n.toLocaleString('en-US'), st = (p, k) => (p.s && p.s[k]) || 0;
const had = (p, k) => p.s ? `had ${fmt(st(p, k))} ${SAY[k]}` : 'did not play in 2025';
const OFF = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL'], DEF = ['EDGE', 'DT', 'LB', 'CB', 'S'];
const DN = ['a top-10 pick', 'a first-round pick', 'a second-round pick', 'a third-round pick', 'picked in rounds 4 to 7', 'undrafted'];
// each: does he fit, and if not, what is wrong with him
const COND = {
  pos: {ok: (p, k) => p.pos === k, no: p => `is ${an(posN(p.pos))}`},
  side: {ok: (p, k) => (k === 'off' ? OFF : DEF).includes(p.pos), no: p => `is ${an(posN(p.pos))}`},
  conf: {ok: (p, k) => p.div.startsWith(k), no: p => `plays for the ${p.nick} (${p.div})`},
  div: {ok: (p, k) => p.div === k, no: p => `plays for the ${p.nick} (${p.div})`},
  min: {ok: (p, k, v) => st(p, k) >= v, no: (p, k) => had(p, k)},
  max: {ok: (p, k, v) => !!p.s && st(p, k) <= v, no: (p, k) => had(p, k)},
  more: {ok: (p, k, v) => st(p, k) > v, no: (p, k) => had(p, k)},
  less: {ok: (p, k, v) => !!p.s && st(p, k) < v, no: (p, k) => had(p, k)},
  avg: {ok: (p, v) => st(p, 'rec') > 0 && st(p, 'yds') / st(p, 'rec') >= v, no: p => st(p, 'rec') ? `averaged ${(st(p, 'yds') / st(p, 'rec')).toFixed(1)} a catch` : 'had no catches'},
  draft: {ok: (p, a, b) => p.d >= a && p.d <= b, no: p => `was ${DN[p.d] || 'not a match'}`},
  old: {ok: (p, v) => p.age >= v, no: p => `is ${Math.floor(p.age)}`},
  young: {ok: (p, v) => p.age < v + 1, no: p => `is ${Math.floor(p.age)}`},
  first: {ok: (p, x) => p.f === x, no: () => 'has a different first name'},
  init: {ok: p => p.f[0] === p.l[0], no: () => 'has two different initials'},
  let: {ok: (p, x) => p.l[0] === x, no: (p, x) => `does not have a last name starting with ${x.toUpperCase()}`},
};
const fits = (p, c) => c.every(([k, ...a]) => COND[k].ok(p, ...a));

// ---------- the house rules ----------
const RULES = [
  {id: 'und', n: 'Nobody believed', d: 'Every answer has to be a round 4 to 7 pick or undrafted.', c: ['draft', 4, 5], skip: 'draft'},
  {id: 'old', n: 'Old heads', d: 'Every answer has to be 28 or older.', c: ['old', 28], skip: 'age'},
  {id: 'kid', n: 'Kids table', d: 'Every answer has to be 25 or younger.', c: ['young', 25], skip: 'age'},
  {id: 'nfc', n: 'NFC only', d: 'Every answer has to play in the NFC.', c: ['conf', 'NFC']},
  {id: 'afc', n: 'AFC only', d: 'Every answer has to play in the AFC.', c: ['conf', 'AFC']},
  {id: 'teams', n: 'One per team', d: 'You can never use two players from the same team.'},
  {id: 'letters', n: 'Alphabet', d: 'No two answers can have last names that start with the same letter.'},
  {id: 'fast', n: 'Two-minute drill', d: 'Half the time on every question.', time: .5},
  {id: 'all', n: 'High stakes', d: 'Your double is a triple.', mult: 3},
  {id: 'one', n: 'One shot', d: 'No second tries. Every right answer is worth 10 more.', one: 1, plus: 10},
];
const rule = id => RULES.find(r => r.id === id) || null;
const order = c => RULES.slice().sort((a, b) => hashS(`b${c}:${a.id}`) - hashS(`b${c}:${b.id}`));
function ruleFor(day) {
  const i = dayNo(day) - 1, n = RULES.length, c = Math.floor(i / n), L = order(c), prev = order(c - 1);
  if (L[0].id === prev[n - 1].id) [L[0], L[1]] = [L[1], L[0]];
  return L[i - c * n];
}

// ---------- writing the questions ----------
const BARS = {QB: [['pass', 2500, 3000, 3500], ['ptd', 15, 20, 25], ['picks', 8, 10, 12], ['rush', 200, 300]], RB: [['rush', 500, 700, 1000], ['rtd', 5, 7], ['rec', 25, 40], ['yds', 200, 300]], WR: [['yds', 500, 700, 1000], ['ctd', 5, 7], ['rec', 45, 60, 80]], TE: [['yds', 300, 500], ['ctd', 3, 5], ['rec', 30, 50]],
  EDGE: [['sk', 5, 8, 10], ['tkl', 40, 50]], DT: [['sk', 2, 4], ['tkl', 35, 50]], LB: [['tkl', 70, 100], ['sk', 2, 4], ['pd', 4, 6]], CB: [['pd', 7, 10], ['int', 2, 3], ['tkl', 50, 65]], S: [['tkl', 60, 80], ['int', 2, 3], ['pd', 5, 7]]};
const SHAPES = [
  ['A wide receiver with 40+ catches and 2 or fewer touchdowns', [['pos', 'WR'], ['min', 'rec', 40], ['max', 'ctd', 2]]], ['A running back with 500+ rushing yards and 4 or fewer touchdowns', [['pos', 'RB'], ['min', 'rush', 500], ['max', 'rtd', 4]]],
  ['A wide receiver who averaged 14+ yards a catch on 20+ catches', [['pos', 'WR'], ['min', 'rec', 20], ['avg', 14]]], ['A tight end who averaged 11+ yards a catch on 15+ catches', [['pos', 'TE'], ['min', 'rec', 15], ['avg', 11]]],
  ['A cornerback who broke up 6+ passes without a single interception', [['pos', 'CB'], ['min', 'pd', 6], ['max', 'int', 0]]], ['A pass rusher with 4+ sacks and 35 or fewer tackles', [['pos', 'EDGE'], ['min', 'sk', 4], ['max', 'tkl', 35]]],
  ['A linebacker with 60+ tackles and zero sacks', [['pos', 'LB'], ['min', 'tkl', 60], ['max', 'sk', 0]]], ['A safety with 50+ tackles and zero interceptions', [['pos', 'S'], ['min', 'tkl', 50], ['max', 'int', 0]]],
  ['A running back with 20+ catches and under 500 rushing yards', [['pos', 'RB'], ['min', 'rec', 20], ['less', 'rush', 500]]], ['A quarterback who threw 8 or fewer interceptions in 10+ games', [['pos', 'QB'], ['min', 'g', 10], ['max', 'picks', 8]]],
  ['A tight end with 25+ catches and 2 or fewer touchdowns', [['pos', 'TE'], ['min', 'rec', 25], ['max', 'ctd', 2]]], ['A defensive tackle with 3+ sacks and 40 or fewer tackles', [['pos', 'DT'], ['min', 'sk', 3], ['max', 'tkl', 40]]],
];
const VS = {QB: [['pass', 'ptd'], ['ptd', 'pass'], ['rush', 'pass']], RB: [['rush', 'rtd'], ['rec', 'rush'], ['rtd', 'rush']], WR: [['yds', 'ctd'], ['ctd', 'yds'], ['rec', 'ctd']], TE: [['yds', 'ctd'], ['ctd', 'rec']], EDGE: [['sk', 'tkl'], ['tkl', 'sk']], LB: [['tkl', 'sk'], ['sk', 'tkl']], CB: [['pd', 'tkl'], ['tkl', 'pd']], S: [['tkl', 'pd'], ['pd', 'tkl']], DT: [['sk', 'tkl'], ['tkl', 'sk']]};
const cap = s => s[0].toUpperCase() + s.slice(1);
const plus = (k, v) => `${fmt(v)}+ ${SAY[k]}`;
// the positions people argue about come up most
const some = ['QB', 'QB', 'QB', 'RB', 'RB', 'RB', 'WR', 'WR', 'WR', 'WR', 'TE', 'TE', 'EDGE', 'EDGE', 'DT', 'LB', 'CB', 'S'], HARD = ['DT', 'LB', 'CB', 'S'];
const MAKE = {
  stat: r => { const k = r(some, 'p'), [s, ...v] = r(BARS[k], 's'), n = r(v, 'v'); return [cap(`${an(posN(k))} with ${plus(s, n)} in 2025`), [['pos', k], ['min', s, n]]]; },
  place: (r, C) => { const k = r(some, 'p'), d = r([...new Set(C.L.map(p => p.div))].sort(), 'd'); return [cap(`${an(posN(k))} in the ${d}`), [['pos', k], ['div', d]]]; },
  draft: r => { const k = r(some, 'p'), [s, v] = r(BARS[k], 's'), [a, b, t] = r([[0, 0, 'a top-10 pick'], [0, 1, 'a first-round pick'], [2, 3, 'a second or third-round pick'], [4, 5, 'drafted after round 3 or not at all'], [5, 5, 'undrafted']], 'd'); return [cap(`${an(posN(k))} with ${plus(s, v)} in 2025 who was ${t}`), [['pos', k], ['min', s, v], ['draft', a, b]]]; },
  age: r => { const k = r(some, 'p'), [s, v] = r(BARS[k], 's'), [c, a, t] = r([['old', 29, '29 or older'], ['old', 30, '30 or older'], ['young', 24, '24 or younger'], ['young', 23, '23 or younger']], 'a'); return [cap(`${an(posN(k))}, ${t}, with ${plus(s, v)} in 2025`), [['pos', k], ['min', s, v], [c, a]]]; },
  shape: r => { const x = r(SHAPES, 'x'); return [x[0] + (x[0].includes('2025') ? '' : ' in 2025'), x[1]]; },
  // more of one thing than one star, less of another than the same star: you have to work out both numbers
  versus: (r, C) => { const k = r(some, 'p'), [a, b] = r(VS[k], 's'), S = C.L.filter(p => p.pos === k && p.s && st(p, a) && st(p, b)).sort((x, y) => y.fame - x.fame).slice(0, 16), p = r(S, 'w');
    return [`${cap(an(posN(k)))} with more ${SAY[a]} than ${p.n} in 2025, but fewer ${SAY[b]}`, [['pos', k], ['more', a, st(p, a)], ['less', b, st(p, b)]], p.id]; },
  name: (r, C) => {
    const how = r(['first', 'init', 'let'], 'h'), [sd, sn] = r([['off', 'offensive'], ['def', 'defensive']], 'o');
    if (how === 'init') return [`${cap(an(sn))} player whose first and last names start with the same letter`, [['side', sd], ['init']]];
    if (how === 'let') { const k = r(some, 'p'), x = r([...'bcdghjmrstw'], 'l'); return [`${cap(an(posN(k)))} whose last name starts with ${x.toUpperCase()}`, [['pos', k], ['let', x]]]; }
    const c = {}; for (const p of C.L) c[p.f] = (c[p.f] || 0) + 1;
    const f = r(Object.keys(c).filter(x => c[x] >= 9 && x.length > 2).sort(), 'f'); return [`Any player whose first name is ${cap(f)}`, [['first', f]]];
  },
};
// the finale: up to three players whose 2025 numbers add up to 21, and never more
const TWENTYONE = [['sk', ['EDGE', 'DT', 'LB', 'CB', 'S'], 'sacks', 'defenders'], ['ctd', ['WR', 'TE'], 'touchdown catches', 'receivers or tight ends'], ['rtd', ['RB'], 'rushing touchdowns', 'running backs'], ['picks', ['QB'], 'interceptions thrown', 'quarterbacks'], ['pd', ['CB', 'S', 'LB'], 'passes broken up', 'linebackers, corners or safeties']];
const TARGET = 21, PICKS = 3, QS = 7, SECS = 45, LAST = 90;
// before: questions already asked in the days just before this one
function setup(key, id, DATA, before) {
  const C = ctx(DATA), T = rule(id), kinds = Object.keys(MAKE).filter(k => k !== T.skip).sort((a, b) => hashS(key + a) - hashS(key + b)).slice(0, QS - 1), used = {}, seen = new Set(before), qs = []; let hard = 0;
  // a gentle one first and the comparison late
  kinds.sort((a, b) => ({stat: -1, place: -1, versus: 1}[a] || 0) - ({stat: -1, place: -1, versus: 1}[b] || 0));
  kinds.forEach((k, i) => {
    let best = null;
    // if this kind has nothing good under today's rule, another kind takes its place
    for (let t = 0; t < 480 && !(best && !best.off); t++) {
      const kk = t < 160 ? k : t < 320 ? 'versus' : 'stat', [text, c, not] = MAKE[kk]((L, tag) => pick(L, key, k, t, tag), C), all = T.c ? [...c, T.c] : c, pos = (c.find(x => x[0] === 'pos') || [])[1] || '';
      if (seen.has(text)) continue;
      const n = C.L.filter(p => p.id !== not && fits(p, all)).length, max = kk === 'place' || kk === 'name' ? 45 : 60, off = (n < 8 ? 4 * (8 - n) : n > max ? n - max : 0) + (used[pos] ? 6 * used[pos] : 0) + (HARD.includes(pos) && (hard > 1 || !i) ? 8 : 0);
      if (n >= 4 && (!best || off < best.off)) best = {off, pos, q: {t: text, c: all, not: not || null, n}};
    }
    if (best) { used[best.pos] = (used[best.pos] || 0) + 1; if (HARD.includes(best.pos)) hard++; seen.add(best.q.t); qs.push(best.q); }
  });
  return {qs, fin: pick(TWENTYONE, key, 'fin')[0]};
}
const open = (key, day, id, S) => Object.assign({v: 2, key, day, rule: id, step: 'intro', i: 0, at: 0, tries: 0, dbl: null, picks: [], ans: []}, S);
const dayKey = n => new Date(DAY0 + (n - 1) * 864e5).toISOString().slice(0, 10);
// days are written two weeks at a time, so nothing is asked twice in a fortnight
let BLOCK = null;
function forDay(day, DATA) {
  const n = dayNo(day), b = Math.floor((n - 1) / 14);
  if (!BLOCK || BLOCK.b !== b || BLOCK.D !== DATA) {
    const seen = new Set(), all = {};
    for (let i = b * 14 + 1; i <= b * 14 + 14; i++) { const k = dayKey(i), id = ruleFor(k).id, S = setup('ball' + k, id, DATA, seen); S.qs.forEach(q => seen.add(q.t)); all[k] = [id, S]; }
    BLOCK = {b, D: DATA, all};
  }
  const [id, S] = BLOCK.all[day]; return open('ball' + day, day, id, JSON.parse(JSON.stringify(S)));
}
function practice(n, DATA) { const id = RULES[hashS('r' + n) % RULES.length].id; return open('try' + n, null, id, setup('try' + n, id, DATA)); }

// ---------- playing ----------
const isLast = R => R.i === R.qs.length;
const finale = R => { const [k, pos, what, who] = TWENTYONE.find(x => x[0] === R.fin); return {k, pos, what, who}; };
const secs = R => Math.round((isLast(R) ? LAST : SECS) * (rule(R.rule).time || 1));
const left = (R, now) => R.step !== 'ask' ? 0 : Math.max(0, Math.min(secs(R), secs(R) - (now - R.at) / 1000));
const total = R => Math.round(R.picks.reduce((t, p) => t + p.v, 0) * 10) / 10;
const usedIds = R => new Set([...R.ans.map(a => a.id), ...R.picks.map(p => p.id)].filter(Boolean));
function start(R, now) { if (!['intro', 'shown'].includes(R.step) || (R.step === 'shown' && R.ans.length === R.qs.length + 1)) return false; if (R.step === 'shown') R.i++; R.step = 'ask'; R.at = now; R.tries = 0; R.picks = []; R.oops = null; return true; }
function double(R) { if (R.step !== 'ask' || R.tries || R.picks.length) return false; if (R.dbl === R.i) R.dbl = null; else if (R.dbl == null) R.dbl = R.i; else return false; return true; }
// everyone who could still be given, most famous first. The most famous is worth 10, the least 100
const board = (R, i, DATA) => { const q = R.qs[i]; return ctx(DATA).L.filter(p => p.id !== q.not && fits(p, q.c)).sort((a, b) => b.fame - a.fame); };
const worth = (r, n) => Math.round(10 + 90 * (n > 1 ? r / (n - 1) : 1));
const TIERS = [[100, 'The deepest cut', '💎'], [82, 'Certified ball knower', '🟪'], [64, 'Deep cut', '🟦'], [46, 'Good pull', '🟩'], [28, 'Familiar face', '🟨'], [1, 'Household name', '⬜'], [0, 'Nothing', '⬛']];
const tier = base => TIERS.findIndex(t => base >= t[0]);
function close(R, a, DATA) {
  const T = rule(R.rule);
  if (a.base > 0) { a.pts = Math.round((a.half ? a.base / 2 : a.base) + (T.plus || 0)); if (R.dbl === R.i) { a.x = T.mult || 2; a.pts *= a.x; } } else a.pts = 0;
  a.tier = a.base > 0 ? tier(a.base) : TIERS.length - 1;
  if (!isLast(R)) { const B = board(R, R.i, DATA), row = (p, r) => ({id: p.id, n: p.n, tm: p.tm, pts: worth(r, B.length)}); a.of = B.length; a.easy = row(B[0], 0); a.deep = B.slice(-3).map((p, k) => row(p, B.length - 3 + k)).filter(p => p.id !== a.id).reverse().slice(0, 2); }
  R.ans.push(a); R.step = 'shown';
}
// why he does not fit, or null
function wrong(R, p) {
  const q = R.qs[R.i], T = rule(R.rule), good = R.ans.filter(a => a.base > 0 && a.id);
  if (p.id === q.not) return 'is the player you have to beat';
  for (const [k, ...a] of q.c) if (!COND[k].ok(p, ...a)) return COND[k].no(p, ...a);
  if (T.id === 'teams') { const o = good.find(a => a.tm === p.tm); if (o) return `plays for the ${p.nick}, and you already used ${o.n}`; }
  if (T.id === 'letters') { const o = good.find(a => a.l === p.l[0]); if (o) return `starts with ${p.l[0].toUpperCase()}, and you already used ${o.n}`; }
  return null;
}
function answer(R, id, DATA, now) {
  const p = ctx(DATA).id.get(id); if (R.step !== 'ask' || !p || usedIds(R).has(id)) return false; if (left(R, now) <= 0) return expire(R, DATA, now);
  if (isLast(R)) {
    const F = finale(R); if (!F.pos.includes(p.pos)) { R.oops = `${p.n} is ${an(posN(p.pos))}. That one is free: pick someone else.`; return true; }
    R.oops = null; R.picks.push({id, n: p.n, tm: p.tm, v: st(p, F.k)});
    if (total(R) >= TARGET || R.picks.length === PICKS) stand(R, DATA); return true;
  }
  const bad = wrong(R, p);
  if (bad) { R.tries++; R.oops = `${p.n} ${bad}.`; if (R.tries > 1 || rule(R.rule).one) close(R, {base: 0, miss: R.oops}, DATA); return true; }
  const B = board(R, R.i, DATA), r = B.findIndex(x => x.id === id);
  close(R, {id, n: p.n, tm: p.tm, l: p.l[0], base: worth(r, B.length), rank: r + 1, half: R.tries ? 1 : 0}, DATA); return true;
}
function stand(R, DATA) {
  if (R.step !== 'ask' || !isLast(R) || !R.picks.length) return false; const t = total(R);
  close(R, {fin: 1, sum: t, picks: R.picks, base: t > TARGET ? 0 : Math.max(0, Math.round(100 - (TARGET - t) * 7)), miss: t > TARGET ? `${t} is over ${TARGET}.` : ''}, DATA); R.picks = []; return true;
}
function skip(R, DATA) { if (R.step !== 'ask') return false; if (isLast(R) && R.picks.length) return stand(R, DATA); close(R, Object.assign({base: 0, miss: ''}, isLast(R) ? {fin: 1, sum: 0, picks: []} : {}), DATA); return true; }
function expire(R, DATA, now) { if (R.step !== 'ask' || left(R, now) > 0) return false; skip(R, DATA); R.ans[R.ans.length - 1].late = 1; return true; }
const finish = R => { if (R.step !== 'shown' || R.ans.length < R.qs.length + 1) return false; R.step = 'over'; return true; };

// names that match what has been typed: every word typed starts a word of the name. In alphabetical order, so the list gives nothing away
function search(R, text, DATA, max) {
  const w = words(text), no = usedIds(R); if (w.join('').length < 2) return {L: [], more: 0};
  const M = ctx(DATA).L.filter(p => !no.has(p.id) && w.every((x, i) => p.w.some((y, j) => y.startsWith(x) && (w.length === 1 || i === 0 || j > 0)))).sort((a, b) => a.l < b.l ? -1 : a.l > b.l ? 1 : a.n < b.n ? -1 : 1);
  return {L: M.slice(0, max || 6).map(p => ({id: p.id, n: p.n, pos: p.pos})), more: Math.max(0, M.length - (max || 6))};
}

// ---------- the score ----------
const STARS = [150, 280, 420];
const TITLES = [[520, 'Certified ball knower'], [420, 'General manager'], [320, 'Scout'], [220, 'Film room regular'], [120, 'Sunday watcher'], [0, 'Box score reader']];
function result(R) {
  const score = R.ans.reduce((t, a) => t + a.pts, 0), best = R.ans.filter(a => a.id).sort((a, b) => b.base - a.base)[0] || null;
  return {score, stars: STARS.filter(n => score >= n).length, label: TITLES.find(t => score >= t[0])[1], grid: R.ans.map(a => a.tier).join(''), pts: R.ans.map(a => a.pts), best, rec: `${R.ans.filter(a => a.base > 0).length}/${R.qs.length + 1}`};
}
const emoji = grid => [...String(grid)].map(x => (TIERS[+x] || TIERS[6])[2]).join('');
// a friend's score in a link: the day, and what each question was worth. Never the answers
const pack = (no, pts) => [no, ...pts].join('.');
function unpack(s) {
  const L = String(s || '').split('.').map(x => /^\d{1,5}$/.test(x) ? +x : NaN); if (L.length !== QS + 1 || L.some(isNaN) || L[0] < 1 || L.slice(1).some(x => x > 330)) return null;
  return {no: L[0], pts: L.slice(1), score: L.slice(1).reduce((a, b) => a + b, 0)};
}

const api = {RULES, TIERS, STARS, TARGET, PICKS, QS, rule, ruleFor, dayNo, forDay, practice, ctx, board, isLast, finale, secs, left, total, start, double, answer, stand, skip, expire, finish, search, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
