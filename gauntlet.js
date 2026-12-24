/* The daily challenge: the Gauntlet. Its own game, not a season. Build an eight-man squad on a budget, then get past seven
   teams with one attack and one defense a game. Two losses and it is over. Everyone gets the same players, opponents and
   luck each day. No DOM: the game and the tests both use this file. */
(function (root) {
'use strict';
const hashS = str => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };
// the same words always give the same number from 0 to 1, so closing the page never changes the luck
function roll(...k) { let t = (hashS(k.join('|')) + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SLOTS = [['QB', 'Quarterback'], ['RB', 'Running back'], ['WR', 'Receiver'], ['OT', 'Blocker'], ['EDGE', 'Pass rusher'], ['LB', 'Linebacker'], ['CB', 'Cornerback'], ['S', 'Safety']];
// what you can call, and the two players each call leans on
const ATK = {run: {n: 'Runs', by: ['RB', 'OT']}, quick: {n: 'Quick passes', by: ['QB', 'OT']}, deep: {n: 'Deep shots', by: ['QB', 'WR']}};
const DEF = {run: {n: 'Stop the run', by: ['EDGE', 'LB']}, quick: {n: 'Jump short routes', by: ['LB', 'CB']}, deep: {n: 'Stay deep', by: ['CB', 'S']}};
const KINDS = ['run', 'quick', 'deep'];
const GAMES = 7, WEAK = 8, STRONG = -8, READ = 8, MISREAD = -3, WORN = -10;
const POWER = [75, 78, 82, 85, 88, 91, 94];

// one rule changes every day
const TWISTS = [
  {id: 'snow', n: 'Snow game', d: 'Deep shots are 8 worse all day, for you and for them.', deep: -8},
  {id: 'broke', n: 'Shoestring', d: 'You have $12 less to spend, but three lives instead of two.', budget: -12, lives: 1},
  {id: 'sudden', n: 'Sudden death', d: 'One loss ends it. You get four big plays instead of two.', lives: -1, big: 2},
  {id: 'fog', n: 'No film', d: 'You only see the next opponent on game day. Keep your options open.', fog: 1},
  {id: 'legs', n: 'Fresh legs', d: 'Calls never wear out. Every opponent is 3 better.', fresh: 1, power: 3},
  {id: 'rich', n: 'Blank check', d: 'You have $14 more to spend. Every opponent is 3 better.', budget: 14, power: 3},
  {id: 'trench', n: 'Trench war', d: 'Running and stopping the run are 5 better. Everything else is 2 worse.', trench: 1},
  {id: 'thin', n: 'Thin roster', d: 'Repeat a call and it is twice as worn. Mix it up.', worn: 2},
];
const twist = id => TWISTS.find(t => t.id === id) || null;
const DAY0 = Date.UTC(2026, 11, 22);
const dayNo = k => Math.round((Date.parse(k + 'T00:00:00Z') - DAY0) / 864e5) + 1;
const order = c => TWISTS.slice().sort((a, b) => hashS(`g${c}:${a.id}`) - hashS(`g${c}:${b.id}`));
function twistFor(day) {
  const i = dayNo(day) - 1, n = TWISTS.length, c = Math.floor(i / n), L = order(c), prev = order(c - 1);
  if (L[0].id === prev[n - 1].id) [L[0], L[1]] = [L[1], L[0]];   // never the same one two days running
  return L[i - c * n];
}

const price = (ovr, r) => Math.max(1, Math.round(Math.pow(Math.max(0, ovr - 64), 1.5) / 9 + (r - .5) * 4));
const card = p => ({id: p[0], n: p[1], tm: p[3], ovr: p[5]});
// the day's shop and its seven opponents. key: the day, or a practice name
function setup(key, tw, DATA) {
  const T = twist(tw), by = {};
  for (const p of DATA.players) if (DATA.teams[p[3]]) (by[p[2]] = by[p[2]] || []).push(p);
  for (const k in by) by[k].sort((a, b) => b[5] - a[5] || (a[0] < b[0] ? -1 : 1));
  const pickIn = (pos, lo, hi, tag) => { const L = by[pos].filter(p => p[5] >= lo && p[5] <= hi); return L[Math.floor(roll(key, pos, tag) * L.length)]; };
  const shop = SLOTS.map(([pos]) => [[89, 95, 'star'], [80, 86, 'solid'], [70, 77, 'value']].map(([lo, hi, tag]) => { const c = card(pickIn(pos, lo, hi, tag)); return Object.assign(c, {cost: price(c.ovr, roll(key, pos, tag, '$'))}); }));
  const teams = Object.keys(DATA.teams).sort((a, b) => hashS(key + a) - hashS(key + b)).slice(0, GAMES);
  // often the same weak spot twice running, so the obvious call is worn just when you want it
  const opp = [];
  teams.forEach((t, g) => {
    const p = opp[g - 1], any = tag => KINDS[Math.floor(roll(key, g, tag) * 3)];
    const weak = p && roll(key, g, 'again') < .5 ? p.weak : any('weak'), rest = KINDS.filter(k => k !== weak);
    opp.push({t, pow: POWER[g] + (T.power || 0), weak, strong: rest[Math.floor(roll(key, g, 'strong') * 2)], likes: p && roll(key, g, 'same') < .45 ? p.likes : any('likes')});
  });
  return {shop, opp, budget: 72 + (T.budget || 0)};
}
function start(key, day, tw, DATA) {
  const T = twist(tw), S = setup(key, tw, DATA);
  return Object.assign({v: 1, key, day, tw, step: 'draft', squad: [], left: S.budget, lives: 2 + (T.lives || 0), big: 2 + (T.big || 0), g: 0, last: {a: null, d: null}, call: {a: null, d: null}, res: []}, S);
}

// ---------- building the squad ----------
const cheapest = L => Math.min(...L.map(p => p.cost));
const canPay = (R, p) => p.cost + R.shop.slice(R.squad.length + 1).reduce((t, L) => t + cheapest(L), 0) <= R.left;   // always leaves enough to fill the rest
function draft(R, i) {
  const p = R.step === 'draft' && (R.shop[R.squad.length] || [])[i]; if (!p || !canPay(R, p)) return false;
  R.squad.push(p); R.left -= p.cost; if (R.squad.length === SLOTS.length) R.step = 'ready';
  return true;
}
function undraft(R) { if (!['draft', 'ready'].includes(R.step) || !R.squad.length) return false; R.left += R.squad.pop().cost; R.step = 'draft'; return true; }
function begin(R) { if (R.step !== 'ready') return false; R.step = 'call'; return true; }

// ---------- calling a game ----------
const at = (R, pos) => R.squad[SLOTS.findIndex(s => s[0] === pos)];
const base = (R, by) => by.reduce((t, pos) => t + at(R, pos).ovr, 0) / by.length;
// what a call is worth against this opponent, and the reasons why
function worth(R, side, k) {
  const T = twist(R.tw), o = R.opp[R.g], C = (side === 'a' ? ATK : DEF)[k], why = [];
  const add = (v, t) => { if (v) why.push([t, v]); };
  if (side === 'a') { add(k === o.weak ? WEAK : 0, 'weak spot'); add(k === o.strong ? STRONG : 0, 'their strength'); }
  else if (k === o.likes) add(READ, 'right read'); else add(MISREAD, 'wrong read');
  if (T.deep && k === 'deep' && side === 'a') add(T.deep, 'snow');
  if (T.trench) add(k === 'run' ? 5 : -2, 'trenches');
  if (R.last[side] === k && !T.fresh) add(WORN * (T.worn || 1), 'worn');
  const b = base(R, C.by);
  return {base: Math.round(b), why, v: Math.round(b + why.reduce((t, x) => t + x[1], 0))};
}
// a team that lives on deep shots is worse off in the snow too
const power = R => { const T = twist(R.tw), o = R.opp[R.g]; return o.pow + (T.deep && o.likes === 'deep' ? T.deep / 2 : 0); };
function odds(R, a, d) { return clamp(1 / (1 + Math.exp(-((worth(R, 'a', a).v + worth(R, 'd', d).v) / 2 - power(R)) / 6)), .05, .95); }
function call(R, side, k) { if (R.step !== 'call' || !KINDS.includes(k)) return false; R.call[side] = k; return true; }

// ---------- playing it ----------
const PTS = [10, 13, 14, 17, 20, 23, 24, 27, 30, 31, 34, 37, 38, 41];
const CLOSE = .18;
function finish(R, win, tight) {
  const u = roll(R.key, R.g, 'margin'), lo = Math.floor(roll(R.key, R.g, 'low') * (tight ? 7 : 5)), gap = tight ? 1 : 2 + Math.floor(u * 6);
  const a = PTS[lo], b = PTS[Math.min(PTS.length - 1, lo + gap)], o = R.opp[R.g];
  R.res.push({t: o.t, win, us: win ? b : a, them: win ? a : b, tight: tight ? 1 : 0, a: R.call.a, d: R.call.d});
  R.last = {a: R.call.a, d: R.call.d}; R.call = {a: null, d: null};
  if (!win) R.lives--;
  if (R.lives <= 0 || R.g === GAMES - 1) { R.step = 'over'; return; }
  R.step = win ? 'reward' : 'lost';
}
function play(R) {
  if (R.step !== 'call' || !R.call.a || !R.call.d) return false;
  const p = odds(R, R.call.a, R.call.d), u = roll(R.key, R.g, 'game');
  if (Math.abs(u - p) < CLOSE) R.step = 'clutch'; else finish(R, u < p, false);
  return true;
}
// two minutes left, all square: go for it, or trust the defense. A big play adds 25 points to either
const BIG = .25;
function clutchOdds(R, how, big) {
  const v = how === 'go' ? worth(R, 'a', R.call.a).v : worth(R, 'd', R.call.d).v, x = roll(R.key, R.g, how) * .16 - .08;
  return clamp(.5 + (v - power(R)) / 45 + x + (big ? BIG : 0), .12, .95);
}
function clutch(R, how, big) {
  if (R.step !== 'clutch' || !['go', 'hold'].includes(how) || (big && !R.big)) return false;
  const p = clutchOdds(R, how, big); if (big) R.big--;
  finish(R, roll(R.key, R.g, 'clutch') < p, true); return true;
}

// ---------- between games ----------
// after a win, one of three: two better players and something else
function rewards(R) {
  const L = [], used = new Set(), pos = SLOTS.map((s, i) => i).sort((a, b) => roll(R.key, R.g, 'pos', a) - roll(R.key, R.g, 'pos', b));
  for (const i of pos) {
    if (L.length === 2) break;
    const cur = R.squad[i], up = R.pool[i].filter(p => p.ovr >= cur.ovr + 3 && p.ovr <= cur.ovr + 10 && p.id !== cur.id && !used.has(p.id));
    if (up.length) { const p = up[Math.floor(roll(R.key, R.g, 'who', i) * up.length)]; used.add(p.id); L.push({k: 'player', i, p}); }
  }
  const T = twist(R.tw);
  L.push(R.lives === 1 && !T.lives && R.g >= 2 && !R.healed ? {k: 'life'} : roll(R.key, R.g, 'extra') < .5 || T.fresh ? {k: 'big'} : {k: 'rest'});
  return L;
}
function next(R) { R.g++; R.step = 'call'; }
function take(R, i) {
  if (R.step !== 'reward') return false; const x = rewards(R)[i]; if (!x) return false;
  if (x.k === 'player') R.squad[x.i] = Object.assign({}, x.p, {cost: 0});
  else if (x.k === 'life') { R.lives++; R.healed = 1; } else if (x.k === 'big') R.big++; else R.last = {a: null, d: null};
  next(R); return true;
}
function carryOn(R) { if (R.step !== 'lost') return false; next(R); return true; }
// players who can turn up as rewards: a few at each position, kept with the run so a roster update never changes it
function pool(key, DATA) { return SLOTS.map(([pos]) => DATA.players.filter(p => p[2] === pos && p[5] >= 74 && DATA.teams[p[3]]).sort((a, b) => hashS(key + a[0]) - hashS(key + b[0])).slice(0, 22).map(card)); }

// ---------- the score ----------
const wins = R => R.res.filter(x => x.win).length;
const STARS = [3, 5, 7];
function result(R) {
  const w = wins(R), l = R.res.length - w, margin = R.res.filter(x => x.win).reduce((t, x) => t + x.us - x.them, 0), done = R.res.length === GAMES;
  const parts = [['Wins', w * 100], ['Winning margin', margin], ['Lives left', done ? R.lives * 40 : 0], ['Big plays left', done ? R.big * 20 : 0]].filter(x => x[1]);
  return {score: parts.reduce((t, x) => t + x[1], 0), parts, stars: STARS.filter(n => w >= n).length, rec: `${w}-${l}`, perfect: w === GAMES,
    label: w === GAMES ? 'Perfect run' : done ? 'Survived all seven' : `Out in game ${R.res.length}`, grid: R.res.map(x => 'r' + (x.win ? 1 : 0)).join('')};
}
const open = (key, day, tw, DATA) => { const R = start(key, day, tw, DATA); R.pool = pool(key, DATA); return R; };
const forDay = (day, DATA) => open('day' + day, day, twistFor(day).id, DATA);
// one loss ends it
const sudden = (n, DATA) => open('sudden' + n, null, 'sudden', DATA);
// practice: a different squad and different teams every time, and it never counts
const ANY = TWISTS.filter(t => t.id !== 'sudden');
const practice = (n, DATA) => open('practice' + n, null, ANY[hashS('p' + n) % ANY.length].id, DATA);

const api = {SLOTS, ATK, DEF, KINDS, GAMES, TWISTS, STARS, BIG, twist, twistFor, dayNo, forDay, practice, sudden, canPay, draft, undraft, begin, worth, odds, call, play, clutchOdds, clutch, rewards, take, carryOn, wins, result};
if (typeof module !== 'undefined') module.exports = api; else root.GT = api;
})(typeof self !== 'undefined' ? self : this);
