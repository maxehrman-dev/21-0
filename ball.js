/* The daily challenge: Ball Knowledge. Seven "name something" football prompts, 25 seconds each. Keep trying until something
   counts: the first answer that fits is locked in, and only the clock ends a prompt with nothing. The rarer the answer, the
   more it is worth: every answer is a run of that many yards, and 100 goes the distance. Everyone gets the same seven each day.
   What each answer is worth is picked by hand, like the questions themselves.
   No DOM and no clock of its own: the game and the tests both use this file. */
(function (root) {
'use strict';
const hashS = str => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };
function roll(...k) { let t = (hashS(k.join('|')) + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const DAY0 = Date.UTC(2026, 11, 22);
const dayNo = k => Math.round((Date.parse(k + 'T00:00:00Z') - DAY0) / 864e5) + 1;

// points, name, square. The last one is no answer
const GRADES = [[10, 'Common', '⬜'], [15, 'Familiar', '🟨'], [30, 'Uncommon', '🟩'], [60, 'Rare', '🟦'], [85, 'Epic', '🟪'], [100, 'Legendary', '💎'], [0, 'Out of time', '⬛']];

/* The prompts are in tools/questions.txt, seven to a day, each written by hand with what every answer is worth. tools/build.py
   makes people.json out of it. The rule for any new one: if the list cannot hold every right answer, it cannot be asked.
   "A way to get past a tackler" has no list, and good answers get turned away. */
const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.'’*!?]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1$1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an|some|my) (?=\S)/, '');
const NICK = {mike: 'michael', matt: 'matthew', chris: 'christopher', joe: 'joseph', nick: 'nicholas', dan: 'daniel', dave: 'david', rob: 'robert', bob: 'robert', bobby: 'robert', bill: 'william', will: 'william', tom: 'thomas', tommy: 'thomas', jim: 'james', jimmy: 'james', steve: 'steven', stephen: 'steven', tony: 'anthony', ben: 'benjamin', josh: 'joshua', alex: 'alexander', zach: 'zachary', zack: 'zachary', sam: 'samuel', ken: 'kenneth', kenny: 'kenneth', greg: 'gregory', jeff: 'jeffrey', jon: 'jonathan', drew: 'andrew', andy: 'andrew', pat: 'patrick', rich: 'richard', ron: 'ronald', don: 'donald', ed: 'edward', eddie: 'edward', cam: 'cameron', jake: 'jacob', nate: 'nathaniel', gabe: 'gabriel', charlie: 'charles'};
const SUF = /^(jr|sr|ii|iii|iv|v)$/;
const nameKey = s => { const w = clean(String(s).replace(/ \(.*/, '')).split(' ').filter((x, i) => !i || !SUF.test(x)); w[0] = NICK[w[0]] || w[0]; return w; };

let OF = null, BANK = null;
// every prompt, ready to look answers up in. PEOPLE is people.json, its rows [answer, grade, count or year, fact, other ways to say it...]
function bank(DATA, PEOPLE) {
  if (BANK && OF === PEOPLE) return BANK;
  const all = {}, order = [];
  PEOPLE.q.forEach((Q, n) => {
    const P = {q: Q.q, k: Q.who ? 'who' : 'thing', u: Q.u, N: {}, F: {}, L: []}, at = new Set(), key = P.k === 'who' ? x => nameKey(x).join(' ') : clean;
    for (const [n, r, c, f, ...also] of Q.a) {      // two men of one name are one answer
      const keys = [n, ...also].map(key).filter(k => k && !at.has(k) && at.add(k)); if (!keys.length) continue;
      P.L.push({n, r, keys, last: P.k === 'who' ? nameKey(n).slice(1).join(' ') : ''}); if (c != null) P.N[n] = c; if (f) P.F[n] = f;
    }
    all[P.q] = P; (order[Math.floor(n / QS)] ??= []).push(P.q);
  });
  OF = PEOPLE; return BANK = {all, order};
}
// something worth knowing about an answer
const fact = (q, n) => { const P = BANK && BANK.all[q]; return (P && P.F[n]) || ''; };
// what is on record about it: "called 2 times since 2023", "drafted in 2018"
function why(q, n) {
  const P = BANK && BANK.all[q], c = P && P.N[n]; if (!P || !P.u || c == null) return '';
  return P.u.replace('#', c.toLocaleString('en-US')).replace('~', c === 1 ? '' : 's').replace('*', c === 1 ? '' : 'es');
}
const answers = P => P.L;
// how many of each letter a word has. Letters one has and the other lacks are slips for certain, which rules most of a long list out at a glance
const BAG = new Map(), bag = s => { let n = BAG.get(s); if (!n) { n = new Uint8Array(37); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n[c > 96 && c < 123 ? c - 97 : c > 47 && c < 58 ? c - 22 : 36]++; } if (BAG.size > 4e4) BAG.clear(); BAG.set(s, n); } return n; };
function apart(a, b) { const A = bag(a), B = bag(b); let x = 0, y = 0; for (let i = 0; i < 37; i++) { const d = A[i] - B[i]; if (d > 0) x += d; else y -= d; } return [Math.min(x, y), Math.max(x, y)]; }
// how many slips apart two words are, up to a limit
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max || apart(a, b)[1] > max) return max + 1; let p = Array.from({length: b.length + 1}, (_, i) => i), pp = null;
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); } pp = p; p = c; }
  return p[b.length];
}
const glue = s => s.replace(/ /g, '');
const FILL = /^(the|a|an|to|of|his|her|your|their|my|you|they|it|and)$/;
const stem = w => { const x = w.replace(/ies$/, 'y').replace(/(..)(ing|ed|es|s)$/, '$1').replace(/e$/, ''); return x.replace(/(.)\1$/, '$1'); };
const stems = s => s.split(' ').filter(w => !FILL.test(w)).map(stem).join('');
// how a word sounds, roughly: "mahomez" and "mahomes", "quaterback" and "quarterback"
const HEAR = new Map(), sound = s => { let x = HEAR.get(s); if (x == null) { if (HEAR.size > 4e4) HEAR.clear(); HEAR.set(s, x = sounded(s)); } return x; };
const sounded = s => glue(s).replace(/ph/g, 'f').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ck|q/g, 'k').replace(/c(?=[eiy])|z/g, 's').replace(/c/g, 'k').replace(/x/g, 'ks').replace(/gh/g, '').replace(/(?!^)[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
// every answer to every prompt: something that is spelled right but does not fit is wrong, not a typo
let VOC = null, VOF = null;
function real(t) {
  if (VOF !== BANK) { VOF = BANK; VOC = new Set(); for (const p of Object.values(BANK.all)) for (const x of p.L) x.keys.forEach(k => VOC.add(k)); }
  return VOC.has(t);
}
const isMen = P => P.k !== 'thing';
// the answer someone meant: {x, how}. how: 'yes' as typed, 'fixed' a slip put right, 'close' the same thing in other words, 'maybe' a guess to ask about
const SHORT = {td: 'touchdown', tds: 'touchdowns', fg: 'field goal', fgs: 'field goals', endzone: 'end zone', qb: 'quarterback', qbs: 'quarterbacks', hof: 'hall of fame', int: 'interception', ints: 'interceptions', st: 'state'};
function read(P, text) {
  const m = readAs(P, text); if ((m && m.how === 'yes') || P.k !== 'thing') return m;
  const t = clean(text), l = t.split(' ').map(w => SHORT[w] || w).join(' ').replace(/^pick 6/, 'pick six'), x = l !== t ? readAs(P, l) : null; return x && x.how !== 'maybe' ? x : m;
}
function readAs(P, text) {
  const t = clean(text), u = t.replace(/ (plays?|route|stadium|field|penalty|movie|team|trophy|award|celebration|coach|defense|injury|pass|run)$/, '');
  const kin = P.k === 'thing' ? ['bowl', 'trophy', 'award', 'block', 'tackle', 'kick', 'pass'].filter(w => P.q.includes(w)).map(w => t + ' ' + w) : [], whole = kin.length && answers(P).find(x => x.keys.some(k => kin.includes(k)));      // "orange" is the Orange Bowl
  const m = look(P, t) || (whole ? {x: whole, how: 'yes'} : null) || (u !== t && look(P, u)) || null; if (m && m.how === 'yes') return m;
  // a slip or two in the spelling comes before an answer that only shares a word
  const known = real(t), c = known ? null : [t, u, ...kin].map((v, i) => { const c = near(P, v); return c && {x: c.x, d: c.d + (i ? .05 : 0)}; }).filter(Boolean).sort((a, b) => a.d - b.d)[0]; if (c && c.d <= .17) return {x: c.x, how: 'fixed'};
  if (m && (P.k !== 'thing' || !t.includes(' '))) return m;
  const g = guess(P, t); if (g && g.how === 'close') return g; if (c && c.d <= .24) return {x: c.x, how: 'fixed'};
  return m || (c && c.d <= .27 ? {x: c.x, how: 'maybe'} : g);
}
const find = (P, text) => { const m = read(P, text); return m && m.how !== 'maybe' ? m.x : null; };
// how far off the spelling is. When both end in the same everyday word, only what comes before it is compared: "dust bowl" is not the LA Bowl
const TAIL = / (bowl|block|tackle|kick|pass|trophy|award|route|play|league|formation|coverage|hit|punt|throw|line|shot|football|stadium)$/;
function off(t, k, max) {
  const a = t.match(TAIL), b = k.match(TAIL); if (!a || !b || a[1] !== b[1]) return slips(t, k, max);
  const x = t.slice(0, a.index), y = k.slice(0, b.index), m = Math.min(max, x.length < 4 ? 0 : x.length < 8 ? 1 : 2), n = slips(x, y, m); return n > m ? 99 : n;
}
// ---- spelling ----
// what a slip costs. The ones thumbs and ears make, a key next door, a letter doubled, a vowel or a sound mixed up, cost less
// than a letter that makes no sense, so the answer that was meant comes out nearest
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], SPOT = {}; KEYS.forEach((r, y) => [...r].forEach((c, x) => SPOT[c] = [x + y * .5, y]));
const LIKE = ['aeiouy', 'ckq', 'szc', 'gj', 'fv', 'dt', 'mn', 'bp'], COST = {};
const swap = (a, b) => a === b ? 0 : COST[a + b] ??= LIKE.some(g => g.includes(a) && g.includes(b)) ? .55 : SPOT[a] && SPOT[b] && Math.hypot(SPOT[a][0] - SPOT[b][0], SPOT[a][1] - SPOT[b][1]) < 1.3 ? .6 : 1;
const DROP = new Map(), drops = s => { let d = DROP.get(s); if (!d) { if (DROP.size > 4e4) DROP.clear(); DROP.set(s, d = [...s].map((c, i) => c === s[i - 1] || c === s[i + 1] ? .45 : 'aeiouhy'.includes(c) ? .75 : .9)); } return d; };
function cost(a, b, max) {
  if (Math.abs(a.length - b.length) * .45 > max) return 99; const X = drops(a), Y = drops(b);
  let p = [0], pp = null; for (let j = 1; j <= b.length; j++) p[j] = p[j - 1] + Y[j - 1];
  for (let i = 1; i <= a.length; i++) {
    const c = [p[0] + X[i - 1]]; let low = c[0]; for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + X[i - 1], c[j - 1] + Y[j - 1], p[j - 1] + swap(a[i - 1], b[j - 1])); if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + .7);
      c[j] = v; if (v < low) low = v; }
    if (low > max + 1) return 99; pp = p; p = c;
  }
  return p[b.length];
}
const heard = s => s.replace(/ph/g, 'f').replace(/shun|sion/g, 'tion').replace(/kw/g, 'qu').replace(/ght/g, 't').replace(/ck/g, 'k');
// the nearest answer and how near: 0 is the same, .3 is a third of its letters wrong. Spaces are free. With as many words in both, each has to be close
function near(P, t) {
  const last = isMen(P), A = t.split(' '), g = glue(t), h = heard(g), T = t.match(TAIL); if (g.length < 3) return null; let best = null, top = .271;      // anything further off is never used
  for (const x of answers(P)) for (const [k, b, B, hb, tail] of x.near || (x.near = [...new Set(last ? [...x.keys, clean(x.n), lastName(x)] : x.keys)].map(k => [k, glue(k), k.split(' '), heard(glue(k)), k.match(TAIL)]))) {
    if (b.length < 4) continue; const n = Math.max(g.length, b.length), max = top * n; if (Math.abs(g.length - b.length) * .45 > max) continue;
    const least = (p, q) => { const [lo, hi] = apart(p, q); return lo * .55 + (hi - lo) * .45; }, plain = h === g && hb === b;
    if (least(g, b) > max && (plain || .3 + least(h, hb) > max)) continue;
    let common = 0; for (const c of b) if (g.includes(c)) common++; if ((b.length - common) * .55 > max) continue;
    let d = cost(g, b, max); if (!plain) d = Math.min(d, .3 + cost(h, hb, max)); if (d / n >= top) continue;
    if (A.length === B.length && A.length > 1 && A.some((w, i) => cost(w, B[i], 9) > Math.max(w.length < 4 ? 1 : 1.3, .42 * Math.max(w.length, B[i].length)))) continue;
    if (tail && T && tail[1] === T[1]) { const v = t.slice(0, T.index), w = k.slice(0, tail.index); if (cost(v, w, 9) > Math.max(.8, .3 * w.length)) continue; }
    top = d / n; best = x;
  }
  return best && {x: best, d: top};
}
const lastName = x => x.last || (x.last = nameKey(x.n).slice(1).join(' ') || '-');
function look(P, raw) {
  const L = answers(P), who = P.k !== 'thing', t = who ? nameKey(raw).join(' ') : raw; if (!t) return null;
  const yes = x => x ? {x, how: 'yes'} : null, by = f => L.find(x => x.keys.some(f));
  let x = by(k => k === t) || by(k => glue(k) === glue(t)); if (x || t.length < 2) return yes(x);
  if (isMen(P)) {
    const same = /last name (is|with)/.test(P.q) ? [] : L.filter(x => lastName(x) === t); if (same.length) return {x: same[0], how: same.length > 1 ? 'close' : 'yes'};      // which Manning?
    if (!who) { const u = nameKey(raw).join(' '); x = L.find(x => nameKey(x.n).join(' ') === u); if (x) return yes(x); }
  } else { const s = stems(t); if (s.length > 2) x = by(k => stems(k) === s); if (x) return yes(x); }
  if (real(t)) return null;
  const n = t.length, max = n < 4 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3, snd = sound(t); if (!max) return null;
  let best = null, d = 9;
  for (const y of L) for (const k of isMen(P) && !/last name (is|with)/.test(P.q) ? [...y.keys, lastName(y)] : y.keys) {
    if (k.length < 4) continue; const ear = n > 4 && snd.length > 2 && sound(k) === snd, s = off(t, k, ear ? 4 : max); if (s <= (ear ? 4 : Math.min(max, k.length < 8 ? 1 : 3)) && s - (ear ? 1 : 0) < d) { d = s - (ear ? 1 : 0); best = y; }
  }
  return best ? {x: best, how: 'fixed'} : null;
}
// words that mean the same here, a group a line
const SAME = `ref referee refs official
qb quarterback
rb halfback tailback
throw toss
hit smash
foul penalty
field turf
steal strip
helmet headgear
illegal ineligible
stand standing`;
const EXTRA = /^(big|large|huge|little|small|really|very|some|lot|lots|bunch|get|gets|getting|got|go|goes|going|have|has|having|be|being|is|are|was|for|on|in|at|with|from|into|out|by|too|so|this|that|these|those|its|own|i|me|we|some|one|more|other|another|new|old|nfl|football|people|someone|guy|guys|person|thing|stuff)$/;
let MEAN = null;
const mean = w => { if (!MEAN) { MEAN = {}; for (const l of SAME.split('\n')) { const g = l.split(' '); for (const x of g) MEAN[stem(x)] = MEAN[stem(x)] || stem(g[0]); } } const x = stem(w); return MEAN[x] || x; };
const sense = k => { const W = k.split(' ').filter(w => !FILL.test(w)), M = W.filter(w => !EXTRA.test(w)); return [...new Set((M.length ? M : W).map(mean))]; };
const alike = (a, b) => a === b || (a.length > 4 && b.length > 4 && slips(a, b, 1) <= 1);
// a prompt about a letter or a word still means that letter or word
function fits(P, t) { const l = /starts with (\w)$/.exec(P.q), w = /word with "(\w+)"/.exec(P.q); return l ? t[0] === l[1].toLowerCase() : w ? t.includes(w[1]) : true; }
// the words half a list is made of, like "bowl" or "block": sharing only those says nothing about which one was meant
function dull(P) {
  if (P.dull) return P.dull; const n = new Map(), L = answers(P); for (const x of L) for (const w of new Set(x.keys.flatMap(sense))) n.set(w, (n.get(w) || 0) + 1);
  return P.dull = new Set([...n].filter(([, c]) => c > Math.max(5, L.length * .07)).map(([w]) => w));
}
function guess(P, t) {
  const L = answers(P); if (P.k !== 'thing' || t.length < 3 || !fits(P, t)) return maybe(P, t);
  const A = sense(t), D = dull(P), own = A.some(a => !D.has(a)), size = W => W.reduce((n, w) => n + Math.max(2, w.length), 0); let best = null, top = 0, tie = 0, whole = false; const holds = new Set();
  for (const x of L) for (const k of x.keys) {
    if (k.length < 3) continue; const B = sense(k), hit = A.filter(a => B.some(b => alike(a, b))); if (!hit.length || (own && hit.every(a => D.has(a)))) continue; if (hit.length === A.length) holds.add(x);
    // how much of the two is shared. All of the answer inside what was typed is nearly the same thing
    const h = size(hit), v = Math.max(h / (size(A) + size(B) - h), hit.length === B.length ? .62 + h / 1e3 : 0); if (v > top) { top = v; best = x; tie = 0; whole = hit.length === B.length; } else if (v === top && x !== best) tie++;
  }
  if (!whole && holds.size > 1) tie++;      // "illegal" fits half the list
  // said in other words, or the only answer with that word in it
  if (best && ((top >= .6 && (whole || !tie)) || (!tie && top >= .4 && !real(t)))) return {x: best, how: 'close'};
  return maybe(P, t) || (best && !tie && top >= .3 && !real(t) ? {x: best, how: 'maybe'} : null);
}
function maybe(P, raw) {      // spelled too far off to be sure
  const who = P.k !== 'thing', t = who ? nameKey(raw).join(' ') : raw; if (t.length < 4 || real(t) || !fits(P, t)) return null;
  let best = null, d = 9; const max = Math.min(4, Math.floor(t.length * .34)); for (const y of answers(P)) for (const k of y.keys) { if (k.length < 4) continue; const s = off(t, k, max); if (s <= max && s < d) { d = s; best = y; } }
  return best ? {x: best, how: 'maybe'} : null;
}

// ---------- the day's seven ----------
const QS = 7, SECS = 25;
const open = (key, day, qs) => ({v: 11, key, day, qs, step: 'intro', i: 0, at: 0, ans: []});
// How many dailies a day. The first is the one that counts: the streak, the leaderboard and friends
const DAILIES = 1;
// The sets go in the order they are written, the first of them on Daily #4, and come round again once they are used up.
// round: 1 is the daily, and any after it go on through the same sets
const FIRST = 4;
function forDay(day, DATA, PEOPLE, round = 1) {
  const O = bank(DATA, PEOPLE).order, m = round - 1, i = (dayNo(day) - FIRST) * DAILIES + m;
  return Object.assign(open('ball' + day + (m ? '-' + round : ''), day, O[((i % O.length) + O.length) % O.length].slice()), {n: round});
}
const ok = (R, DATA, PEOPLE) => !!R && R.v === 11 && Array.isArray(R.qs) && R.qs.length === QS && Array.isArray(R.ans) && R.qs.every(q => bank(DATA, PEOPLE).all[q]);

// ---------- playing ----------
const left = (R, now) => R.step !== 'ask' ? 0 : Math.max(0, Math.min(SECS, SECS - (now - R.at) / 1000));
function start(R, now) {
  if (R.step === 'shown' && R.ans.length < QS) R.i++; else if (R.step !== 'intro') return false;
  R.step = 'ask'; R.at = now; return true;
}
// what each grade could have been: one example of each, with something to say about it if there is one, never the one given
function shelf(P, key, not) { const L = answers(P); return [5, 4, 3, 2, 1, 0].map(r => { let M = L.filter(x => x.r === r && x.n !== not); const K = M.filter(x => fact(P.q, x.n) || why(P.q, x.n)); if (K.length) M = K; return M.length ? [r, M[Math.floor(roll(key, P.q, r) * M.length)].n] : null; }).filter(Boolean); }
function close(R, a, DATA, PEOPLE) { a.y = GRADES[a.g][0]; a.also = shelf(bank(DATA, PEOPLE).all[R.qs[R.i]], R.key, a.n); R.ans.push(a); R.step = 'shown'; return true; }
// The first answer that fits is locked in. Anything else costs nothing but time: {no: what was typed, real: it is an answer to
// something else}. An answer under any other name than the one typed is never locked in without asking: {maybe: the answer}.
// Sending that name confirms it. Whoever is asked gets five seconds to do so, once a prompt
const ASK = 5;
const same = (P, t, n) => { const a = clean(t), b = clean(n); return stem(glue(a)) === stem(glue(b)) || stems(a) === stems(b) || (isMen(P) && !/\(/.test(n) && nameKey(t).join(' ') === nameKey(n).join(' ')); };
function answer(R, text, DATA, PEOPLE, now) {
  if (R.step !== 'ask') return false; if (left(R, now) <= 0) return expire(R, DATA, PEOPLE, now);
  const P = bank(DATA, PEOPLE).all[R.qs[R.i]], t = String(text).trim().slice(0, 80); if (!clean(t)) return false;
  const its = answers(P).find(x => clean(x.n) === clean(t)), m = its ? {x: its, how: 'yes'} : read(P, t); if (!m) return {no: t, real: real(clean(t)) || real(nameKey(t).join(' '))}; 
  if (m.how !== 'yes' || !same(P, t, m.x.n)) { if (left(R, now) < ASK && R.ext !== R.i) { R.ext = R.i; R.at = now - (SECS - ASK) * 1000; } return {maybe: m.x.n}; }
  return close(R, {n: m.x.n, g: m.x.r}, DATA, PEOPLE);
}
function expire(R, DATA, PEOPLE, now) { if (R.step !== 'ask' || left(R, now) > 0) return false; close(R, {n: '', g: 6, late: 1}, DATA, PEOPLE); return true; }
const finish = R => { if (R.step !== 'shown' || R.ans.length < QS) return false; R.step = 'over'; return true; };

// ---------- the score ----------
// how many answers in a row, up to now, were worth 60 or more
const hot = R => { let n = 0; for (let i = R.ans.length - 1; i >= 0 && R.ans[i].y >= 60; i--) n++; return n; };
// the one line worth shouting after an answer, or nothing
function hype(R) {
  const a = R.ans[R.ans.length - 1]; if (!a || !a.y) return '';
  const n = hot(R), before = R.ans[R.ans.length - 2];
  return a.y === 100 ? 'The one answer worth 100!' : n >= 5 ? `${n} in a row. Unreal!` : n >= 3 ? `${n} in a row. On fire!` : n === 2 ? '2 in a row. Heating up!' : before && !before.y && a.y >= 60 ? 'Bounced right back!' : '';
}
// the whole day gets one of the same names
const DAYS = [[600, 'Legendary'], [455, 'Epic'], [315, 'Rare'], [175, 'Uncommon'], [1, 'Common'], [0, 'Blank']];
const STARS = [150, 280, 390];
const points = R => R.ans.reduce((t, a) => t + a.y, 0);
function result(R) {
  const score = points(R), best = R.ans.map((a, i) => ({n: a.n, g: a.g, y: a.y, q: R.qs[i]})).filter(a => a.y).sort((a, b) => b.y - a.y)[0] || null;
  return {score, best, stars: STARS.filter(n => score >= n).length, label: DAYS.find(d => score >= d[0])[1] + ' day', grid: R.ans.map(a => a.g).join(''), pts: R.ans.map(a => a.y), rec: `${R.ans.filter(a => a.y).length}/${QS}`};
}
const emoji = grid => [...String(grid)].map(x => (GRADES[+x] || GRADES[6])[2]).join('');
// a friend's score in a link: the day, the points of each answer, and which of the day's dailies it was if not the first. Never the answers
const pack = (no, pts, n) => [no, ...pts, ...(n > 1 ? [n] : [])].join('.');
function unpack(s) {
  const L = String(s || '').split('.').map(x => /^\d{1,5}$/.test(x) ? +x : NaN), n = L.length === QS + 2 ? L.pop() : 1; if (L.length !== QS + 1 || L.some(isNaN) || !(n >= 1 && n <= 99) || L[0] < 1 || L.slice(1).some(x => !GRADES.some(g => g[0] === x))) return null;
  return {no: L[0], n, pts: L.slice(1), score: L.slice(1).reduce((a, b) => a + b, 0)};
}

const who = q => !!BANK && isMen(BANK.all[q]);
const api = {clean, who, GRADES, STARS, DAILIES, QS, SECS, dayNo, bank, answers, find, read, forDay, ok, left, start, answer, why, fact, expire, finish, points, hot, hype, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
