// 21-0 game engine: pure logic, no DOM. Works in browser and Node.
(function (root) {
'use strict';
if (root.E) return;                       // a second copy of this file, arriving late: the game is already running

const POS_ORDER = ['QB','RB','WR','TE','OT','IOL','EDGE','DT','LB','CB','S','K','P'];
const STARTERS = {QB:1,RB:1,WR:3,TE:1,OT:2,IOL:3,EDGE:2,DT:2,LB:2,CB:3,S:2,K:1,P:1};
const MIN_DEPTH = {QB:2,RB:2,WR:4,TE:2,OT:3,IOL:4,EDGE:3,DT:3,LB:3,CB:4,S:3,K:1,P:1};
// How much each position group moves the team. Set so that, across the league, the quarterback explains about 30% of the
// difference between teams, pass rush and coverage about 17% each, receivers 15%, the line 10%, and backs and linebackers little.
// QBs spread widest in talent, so one QB still outweighs any other single player by a lot. Offense counts a bit more than defense.
const OFF_W = {QB:.23,RB:.05,WR:.31,TE:.08,OT:.16,IOL:.17};
const DEF_W = {EDGE:.22,DT:.16,LB:.12,CB:.34,S:.16};
// Game model, calibrated to the real 17-game NFL: team wins spread with a standard deviation near 3.1, the best record
// usually 13 to 15 wins, and the final margin landing about 13.5 points either side of the expected one.
// talent: points per rating point of edge. cap: the most a matchup can tilt (any given Sunday). rep: an empty starting spot plays like a street free agent.
const SIM = {talent: 2.6, cap: 14, hfa: 1.6, teamNoise: 7.2, sharedNoise: 4, rep: 50, play: {sack: .062, int: .019, cmp: .028, ypc: 4.15}};
const POS_MULT = {QB:2.4,EDGE:1.25,OT:1.15,CB:1.1,WR:1.1,DT:1.0,IOL:.85,LB:.8,S:.85,TE:.85,RB:.7,K:.3,P:.25};
const MARKET_TOP = {QB:60,EDGE:40,WR:38,OT:30,DT:32,CB:28,LB:20,S:20,TE:18,IOL:22,RB:14,K:6,P:4};
const ROSTER_MAX = 53;

// ---------- rng ----------
function makeRng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  f.state = () => s; f.set = v => { s = v >>> 0 || 1; };
  return f;
}
let R = makeRng(Date.now());
const rand = () => R();
const randn = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const rint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const poisson = l => { let L = Math.exp(-Math.max(0, l)), k = 0, p = 1; do { k++; p *= rand(); } while (p > L); return k - 1; };

// ---------- state ----------
let G = null;
let POOL = {};
let REALCAP = {};       // each team's real dead money and cap space by year (data.json "realCap")          // college players for the future draft boards (data.json "pool"), kept out of the save file
function attachData(DATA) { NAMEDATA = DATA || NAMEDATA; POOL = (DATA && DATA.pool) || {}; REALCAP = (DATA && DATA.realCap) || {}; }

function newGame(DATA, userTeam, seed) {
  attachData(DATA);
  R = makeRng(seed || Date.now());
  const players = {};
  for (const a of DATA.players) {
    const [id, n, pos, tm, age, ovr, cap, end, st25, st26, inj, rook, prior, pot, potWhy, prod, hype, apy, why, r1] = a;
    players[id] = {id, n, pos, tm, age, ovr, cap, end, st25, st26, inj: !!inj, rook: !!rook, prior: prior || ovr, pot: pot || null, potWhy: potWhy || '', prod: prod == null ? -1 : prod, hype: hype == null ? 30 : hype, hist: [[2026, ovr, 'Week 1']]};
    if (why) { players[id].why = why; if (why.t) players[id].at = why.t; }
    if (r1) players[id].r1 = r1;
    rookieCeiling(players[id]);
    // contracts that pay more after this season (extensions, back-loaded deals) switch to their real average next year
    if (apy != null && end >= 2027) players[id].apy = apy;
    // hurt at kickoff: most come back during the season, about one in five is out for the year
    if (inj) { const h = hashStr(id) % 100; players[id].injW = h < 30 ? 1 + h % 4 : h < 80 ? 5 + h % 6 : 99; players[id].injPre = true; }
  }
  const picks = [];
  for (const yr of [2027, 2028]) for (let rd = 1; rd <= ROUNDS; rd++) for (const t of Object.keys(DATA.teams)) picks.push({id: `${yr}-${rd}-${t}`, yr, rd, orig: t, owner: t});
  G = {
    v: 1, rng: 0, user: userTeam, season: 2026, phase: 'preseason', week: 0,
    cap: {2026: DATA.cap26, 2027: DATA.cap27},
    teams: DATA.teams, games: DATA.games, prospects: DATA.prospects, realClasses: DATA.classes || {},
    players, picks, dead: {}, results: {2026: [], 2027: []}, stats: {2026: {}, 2027: {}},
    playoffs: {}, trades: [], news: [], history: {}, fa: null, draft: null, resign: null, prog: null,
  };
  G.startOvr = teamRating(userTeam).ovr;
  G.offers = []; G.expect = {}; G.conf = 55; G.confLog = []; G.chem = 60; G.chemLog = []; G.goals = {};
  // hidden potential: young players can grow past their current rating
  // potential comes from real data (age, draft pedigree, 2025 to 2026 trend); older saves fall back to an age estimate
  for (const p of Object.values(G.players)) if (!p.pot) p.pot = p.age <= 25 ? clamp(Math.round(p.ovr + (26 - p.age) * 1.5), p.ovr, 99) : p.ovr;
  startForm();
  G.start = snapshot(roster(userTeam), DATA.cap26);
  G.signings = [];
  // the other 31 teams trim their camp rosters to 53 before Week 1; the players they cut are the street free agents
  // you can sign during the season. Starters are never cut, so the season plays the same.
  for (const t of teamList()) {
    if (t === userTeam) continue;
    const d = depth(t), st = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
    const cut = roster(t).filter(p => !st.has(p.id)).sort((a, b) => (a.ovr + (a.age <= 24 ? 3 : 0)) - (b.ovr + (b.age <= 24 ? 3 : 0)));
    const counts = {}; for (const p of roster(t)) counts[p.pos] = (counts[p.pos] || 0) + 1;
    for (const p of cut) {
      if (roster(t).length <= ROSTER_MAX) break;
      if (counts[p.pos] <= (MIN_DEPTH[p.pos] || 1)) continue;
      counts[p.pos]--; p.fromTeam = t; p.tm = 'FA'; p.cap = 0; p.end = 2025; p.ask = askFor(p);
    }
  }
  startRealCap();
  applyPickTrades(DATA.pickTrades || []);
  G.coachPool = null; initStaff();
  return G;
}

// ---------- the real books ----------
// Every team starts with its real dead money (players released or traded, voided contract years) and its real cap
// space. The game's contract numbers are not exact cap hits, so a per-team adjustment (carryover, incentives, and the
// difference between the game's numbers and the real ones) is set so each team's cap space matches the real one for
// 2026, 2027 and 2028. In later years unused room carries over, as it does in the league.
const realYear = (t, y) => ((REALCAP[t] || {})[String(y)]) || null;
function projectedPay(t, y) {
  return roster(t).reduce((s, p) => s + (p.end >= y ? (y > 2026 && p.apy != null ? p.apy : p.cap) : 0), 0);
}
function startRealCap() {
  G.dead = {}; G.credit = {}; G.creditBy = {}; G.madeDead = 0;
  const caps = {2026: G.cap[2026], 2027: G.cap[2027], 2028: Math.round(G.cap[2027] * 1.07 * 10) / 10};
  for (const t of teamList()) {
    G.creditBy[t] = {};
    for (const y of [2026, 2027, 2028]) {
      const r = realYear(t, y); if (!r || r.space == null) continue;
      G.creditBy[t][y] = Math.round((r.space - (caps[y] - projectedPay(t, y) - r.dead)) * 10) / 10;
    }
    G.dead[t] = (realYear(t, 2026) || {}).dead || 0;
    G.credit[t] = G.creditBy[t][2026] || 0;
  }
}
// at the new league year: that year's real dead money, its adjustment, and whatever cap room went unused
function rollCap(next) {
  if (!G.credit) return;
  const roll = {};
  for (const t of teamList()) roll[t] = Math.max(0, Math.min(60, capSpace(t)));
  for (const t of teamList()) {
    const r = realYear(t, next);
    G.dead[t] = (r ? r.dead : 0) + ((G.deadNext || {})[t] || 0);
    G.credit[t] = ((G.creditBy || {})[t] || {})[next] != null ? G.creditBy[t][next] + roll[t] : roll[t];
  }
  G.deadNext = {};
}
// A team's books for this year, and the dead money already on next year's
function capBook(t) {
  const players = roster(t).reduce((s, p) => s + (p.end >= G.season ? p.cap : 0), 0);
  const r = realYear(t, G.season + 1);
  return {cap: G.cap[G.season], players: Math.round(players * 10) / 10, dead: Math.round((G.dead[t] || 0) * 10) / 10, credit: Math.round(((G.credit || {})[t] || 0) * 10) / 10,
    space: Math.round(capSpace(t) * 10) / 10, deadNext: r ? r.dead : 0, made: t === G.user ? Math.round((G.madeDead || 0) * 10) / 10 : 0,
    traded: G.picks.filter(k => k.real && (k.orig === t || k.owner === t)).map(k => ({id: k.id, yr: k.yr, rd: k.rd, orig: k.orig, owner: k.owner}))};
}
// Picks already traded in the real league before the game starts: each hop moves one pick of that round the
// sender holds, his own first
function applyPickTrades(moves) {
  let left = moves.slice();
  for (let pass = 0; pass < 4 && left.length; pass++) {
    const later = [];
    for (const [yr, rd, from, to] of left) {
      const own = G.picks.find(k => k.yr === yr && k.rd === rd && k.owner === from && k.orig === from) || G.picks.find(k => k.yr === yr && k.rd === rd && k.owner === from);
      if (own) { own.owner = to; own.real = 1; } else later.push([yr, rd, from, to]);
    }
    left = later;
  }
}

// Each season every player gets a hidden form: a breakout year, a normal year, or a slump.
// It drives his sim stats and, after the season, his progression.
function startForm() {
  G.form = {}; G.streak = {};
  for (const p of Object.values(G.players)) { const sd = (p.age <= 24 ? 4 : p.age <= 28 ? 3 : 2.5) * (personaOf(p) === 'Quiet pro' ? .6 : 1); G.form[p.id] = Math.round(randn() * sd * 10) / 10; }
}
const formOf = p => ((G.form && G.form[p.id]) || 0) + ((G.streak && G.streak[p.id]) || 0);
function formLabel(p) {
  if (G.phase === 'preseason' || G.phase === 'offseason' || G.phase === 'final' || (G.phase === 'season' && (G.week || 0) < 3)) return null;
  const f = formOf(p);
  return f >= 3.5 ? 'Breakout year' : f >= 1.5 ? 'Trending up' : f <= -3.5 ? 'Slumping' : f <= -1.5 ? 'Trending down' : null;
}
// Owner confidence, 0 to 100: results against what the front office expected
function updateConfidence(event) {
  const s = G.season, e = setExpectations(s);
  const r = record(G.user, s);
  let d = 0, why = '';
  if (event === 'deadline') {
    const exp = e.wins * (G.week / 17);
    d = Math.round((r.w - exp) * 4); why = `${r.w}-${r.l} at the deadline vs ${exp.toFixed(1)} expected wins`;
  } else {
    const gm = goalMet(s), P = G.playoffs[s];
    const poW = (G.results[s] || []).filter(g => g.po && ((g.h === G.user && g.hs > g.as) || (g.a === G.user && g.as > g.hs))).length;
    const hit = goalStatus(s).filter(x => x.done).length;
    d = Math.round((r.w - e.wins) * 3 + (gm && gm.met ? 15 : -12) + poW * 4 + (P && P.champ === G.user ? 15 : 0) + hit * 4);
    why = `${s} season: ${gm && gm.met ? 'met' : 'missed'} the goal (${e.goal})${hit ? `, ${hit} of 3 season goals` : ''}`;
    // who the owner is changes how he reads the same season
    const O = ownerOf(), madePO = userFinish(s).label !== 'Missed playoffs';
    if (O.type === 'patient' && d < 0) d = Math.round(d * .6);
    if (O.type === 'winnow') { d = Math.round(d * (d < 0 ? 1.35 : 1.1)); if (!madePO) { d -= 6; why += ', no playoffs'; } }
    if (O.type === 'frugal') { const pr = payroll(G.user) / G.cap[s]; if (pr > .97) { d -= 6; why += ', payroll at the cap'; } else if (pr < .88) { d += 5; why += ', money left over'; } }
    if (O.type === 'fans') { const fd = Math.round((fansOf().mood - 55) / 4); d += fd; if (fd) why += `, fans ${fanLabel(fansOf().mood).toLowerCase()}`; }
    // a promise at the podium is remembered
    if (G.promise && G.promise.s === s) {
      const kept = G.promise.k === 'title' ? P && P.champ === G.user : madePO;
      d += kept ? 4 : G.promise.k === 'title' && madePO ? -3 : -8; fanShift(kept ? 4 : -6, kept ? 'You kept your promise' : `Broken promise: ${G.promise.t.toLowerCase()}`);
      why += kept ? ', kept your promise' : ', broke your promise'; G.promise = null;
    }
    pressAsk('wrap', 0, P && P.champ === G.user ? 'champ' : madePO ? 'po' : 'miss');
    (G.goalsHit = G.goalsHit || {})[s] = hit;
  }
  G.conf = clamp((G.conf == null ? 55 : G.conf) + d, 0, 100);
  (G.confLog = G.confLog || []).push({s, event, d, why, now: G.conf});
  if (event === 'season') ownerVerdict(s);
  else if (G.conf < 25) G.news.unshift('The owner is losing patience. You are on the hot seat.');
  return d;
}
// What the owner decides when a season ends: a mandate from the hot seat, firing if you miss it, an extension if he loves you
function ownerVerdict(s) {
  const f = userFinish(s), madePO = f.label !== 'Missed playoffs';
  G.verdicts = G.verdicts || {};
  if (G.mandate && G.mandate.season === s) {
    if (madePO) { G.verdicts[s] = 'saved'; G.mandate = null; G.conf = Math.max(G.conf, 45); G.news.unshift('You met the owner\'s mandate. Your job is safe.'); }
    else { G.verdicts[s] = 'fired'; G.fired = s; G.news.unshift(`Fired. The ${G.teams[G.user].nick} missed the playoffs again.`); }
    return;
  }
  const hot = {patient: 18, winnow: 32}[ownerOf().type] || 25;
  if (G.conf < hot) { G.verdicts[s] = 'hotseat'; G.mandate = {season: s + 1, goal: 'Make the playoffs'}; G.news.unshift(`Hot seat: make the playoffs in ${s + 1} or you are fired.`); }
  else if (G.conf >= 80) { G.verdicts[s] = 'extended'; (G.extended = G.extended || []).push(s); G.news.unshift('The owner gave you a contract extension.'); }
}
const confLabel = c => c >= 75 ? 'Untouchable' : c >= 55 ? 'Secure' : c >= 35 ? 'Warm seat' : 'Hot seat';
// Week 1 picture of a roster, kept so the final screen can show what you inherited
function snapshot(list, cap) {
  const act = list.filter(p => !p.inj);
  const r = ratingOf(act);
  const starters = {};
  for (const pos of POS_ORDER) starters[pos] = r.d[pos].slice(0, STARTERS[pos]).map(p => ({id: p.id, n: p.n, ovr: p.ovr, age: p.age}));
  const pay = list.reduce((s, p) => s + p.cap, 0);
  return {ovr: r.ovr, off: r.off, def: r.def, age: starterAge(r.d), payroll: pay, space: cap - pay, ids: list.map(p => p.id), starters};
}
function starterAge(d) {
  let s = 0, n = 0;
  for (const pos of POS_ORDER) { if (pos === 'K' || pos === 'P') continue; for (const p of d[pos].slice(0, STARTERS[pos])) { s += p.age; n++; } }
  return n ? Math.round(s / n * 10) / 10 : 0;
}
// For saves made before snapshots existed: rebuild the Week 1 picture from the raw data
function snapshotFromData(DATA, t) {
  const list = DATA.players.filter(a => a[3] === t).map(a => ({id: a[0], n: a[1], pos: a[2], tm: a[3], age: a[4], ovr: a[5], cap: a[6], inj: !!a[10]}));
  return snapshot(list, DATA.cap26);
}

const teamList = () => Object.keys(G.teams).sort();
// Read-only work (rendering, trade searches) runs inside cached(): rosters, depth charts and ratings are computed once.
let CACHE = null;
function cached(fn) { return function () { if (CACHE) return fn.apply(this, arguments); CACHE = {r: null, d: {}, tr: {}, rb: {}}; try { return fn.apply(this, arguments); } finally { CACHE = null; } }; }
// A roster index kept up to date as players move, so finding a team's players never scans the whole league.
// Each player's team is a tracked property: setting p.tm moves him in the index. It still saves as plain "tm".
let IDX = null;
function trackPlayer(p) {
  const d = Object.getOwnPropertyDescriptor(p, 'tm');
  if (d && d.get) return;
  let v = p.tm;
  Object.defineProperty(p, 'tm', {enumerable: true, configurable: true, get() { return v; }, set(x) {
    if (x === v) return;
    if (IDX && IDX.of === G.players && G.players[p.id] === p) { idxDrop(v, p); (IDX.t[x] = IDX.t[x] || []).push(p); }
    v = x;
  }});
}
function idxDrop(t, p) { const L = IDX.t[t]; if (!L) return; const i = L.indexOf(p); if (i >= 0) L.splice(i, 1); }
function idxBuild() {
  IDX = {of: G.players, t: {}};
  for (const p of Object.values(G.players)) { trackPlayer(p); (IDX.t[p.tm] = IDX.t[p.tm] || []).push(p); }
}
// every new player and every removal goes through these two
function addPlayer(p) { G.players[p.id] = p; trackPlayer(p); if (IDX && IDX.of === G.players) (IDX.t[p.tm] = IDX.t[p.tm] || []).push(p); return p; }
function removePlayer(id) { const p = G.players[id]; if (!p) return; if (IDX && IDX.of === G.players) idxDrop(p.tm, p); delete G.players[id]; }
function rosterRaw(t) { if (!IDX || IDX.of !== G.players) idxBuild(); return (IDX.t[t] || []).slice(); }
function roster(t) {
  if (!CACHE) return rosterRaw(t);
  return rosterRaw(t);
}
// Contracts that ended before this season do not count, so expiring players you are still deciding on cost nothing until you re-sign them
const payroll = t => roster(t).reduce((s, p) => s + (p.end >= G.season ? p.cap : 0), 0) + (G.dead[t] || 0) - ((G.credit || {})[t] || 0);
const capSpace = t => G.cap[G.season] - payroll(t);
const activeRoster = t => roster(t).filter(p => !p.inj);

function depthOf(list) {
  const d = {};
  for (const pos of POS_ORDER) d[pos] = [];
  for (const p of list) if (d[p.pos]) d[p.pos].push(p);
  for (const pos of POS_ORDER) d[pos].sort((a, b) => b.ovr - a.ovr);
  return d;
}
// What a player is on his team, in a word or two: the label a fan would use, not just starter or backup
const ROTATE = new Set(['RB', 'WR', 'TE', 'DT', 'EDGE', 'LB', 'CB', 'S']);
// what each tag means in practice: trade value, the contract he asks for, and what else it touches
const ROLE_FX = {
  'Superstar': {v: 1.08, ask: 1.06, d: 'Worth a premium in any trade and asks for top money. Trading him shakes the locker room and the fans.'},
  'Franchise QB': {v: 1, ask: 1.08, d: 'The most valuable job in football: teams pay anything for one and he asks for top-of-market money.'},
  'Star': {v: 1.04, ask: 1.03, d: 'A difference-maker. Teams pay a little extra, and he expects to be paid like one.'},
  'Rising star': {v: 1.08, ask: 1, d: 'Young and already good: teams pay extra for the years ahead.'},
  'Rookie starter': {v: 1.05, ask: 1, d: 'Starting as a rookie on a cheap deal. Plays every snap, so he grows faster.'},
  'Young starter': {v: 1.04, ask: 1, d: 'Young, starting and still improving. A little extra value for the upside.'},
  'Aging starter': {v: .86, ask: .9, d: 'Still starting, but the decline is near. Teams pay less and short deals only.'},
  'Established vet': {v: 1, ask: 1, d: 'A proven veteran. Trading him costs locker-room chemistry; contenders like him most.'},
  'Stopgap starter': {v: .9, ask: .92, d: 'Starting because nobody better is here. Upgrading this spot is an easy win.'},
  'Core starter': {v: 1.02, ask: 1.02, d: 'One of the better starters at his spot. Teams build around players like him.'},
  'Solid starter': {v: 1, ask: 1, d: 'A dependable starter. Nobody is in a hurry to replace him.'},
  'Average starter': {v: .96, ask: .97, d: 'Starts, but an upgrade here would help. Teams see him as replaceable.'},
  'Platoon role': {v: .97, ask: .96, d: 'Splits snaps with the starter. Good depth, priced like it.'},
  'Developmental': {v: 1.04, ask: 1, d: 'Not ready yet, but there is room to grow. Snaps through a coach plan speed him up.'},
  'Rookie, developing': {v: 1.04, ask: 1, d: 'A rookie learning the job. Snaps through a coach plan speed him up.'},
  'Rotation player': {v: .96, ask: .95, d: 'Part of the rotation. Useful, replaceable.'},
  'Backup QB': {v: .95, ask: .95, d: 'One snap from starting. Worth more to a team with an injured starter.'},
  'Top backup': {v: .95, ask: .95, d: 'First one up if a starter goes down.'},
  'Situational': {v: .9, ask: .9, d: 'Plays in specific packages only.'},
  'Veteran depth': {v: .85, ask: .88, d: 'An older backup. Little trade value, but steady in the room.'},
  'Emergency depth': {v: .85, ask: .88, d: 'Last on the depth chart. A roster spot you can free up.'},
};
// a player's personality: most are steady pros; a few lead, teach, demand the ball, or keep their head down
const PERSONALITY = {
  Leader: {t: 'good', d: 'Keeps the room together: losses cost the locker room less while he is on the team.'},
  Mentor: {t: 'good', d: 'Young players at his position grow faster with him in the room.'},
  'Quiet pro': {t: '', d: 'Steady every week: his good and bad stretches are smaller.'},
  Diva: {t: 'warn', d: 'Wants the ball and the money: asks for more, and losses get louder with him around.'},
};
function personaOf(p) {
  if (!p || !p.id) return null;
  const h = hashStr('persona' + p.id) % 100, a = p.age || 25, star = p.ovr >= 84, skill = ['WR', 'QB', 'RB', 'TE'].includes(p.pos);
  if (h < (a >= 28 ? 11 : 5)) return 'Leader';
  if (h >= 11 && h < (a >= 29 ? 21 : 13)) return 'Mentor';
  if (h >= 90 && (star || skill) && h < (star && skill ? 99 : 95)) return 'Diva';
  if (h >= 30 && h < 42) return 'Quiet pro';
  return null;
}
const hasPersona = (t, k, pred) => roster(t).some(p => !p.inj && personaOf(p) === k && (!pred || pred(p)));
// a career's Hall of Fame case: credit he brought into the game, plus what he has done since
function hofCase(p) {
  if (!p) return 0;
  const a = p.age || 25, pm = p.pos === 'K' || p.pos === 'P' ? .3 : 1, pre = (Math.max(0, (p.ovr - 80) * Math.max(0, a - 26) * .85) + (p.ovr >= 92 ? 12 : 0)) * pm;
  return Math.round((p.hofPre != null ? p.hofPre : pre) + (p.hofIn || 0) * pm);
}
const hofLabel = sc => sc >= 60 ? 'Hall of Fame lock' : sc >= 42 ? 'Strong Hall of Fame case' : sc >= 26 ? 'Building a Hall of Fame case' : null;
function hofSeason(s) {
  // each season adds to every good player's case; a title adds more
  const P = G.playoffs && G.playoffs[s], champ = P && P.champ;
  for (const p of Object.values(G.players)) {
    if (!G.teams[p.tm]) continue;
    if (p.hofPre == null) p.hofPre = hofCase(p) - (p.hofIn || 0);
    let add = p.ovr >= 85 ? (p.ovr - 84) * 1.4 : 0;
    if (champ && p.tm === champ && p.ovr >= 80) add += 6;
    if (add) p.hofIn = Math.round(((p.hofIn || 0) + add) * 10) / 10;
    if (p.tm === G.user) p.withYou = (p.withYou || 0) + 1;
  }
}
function hofRetire(p) {
  const sc = hofCase(p); if (sc < 42) return;
  const tm = p.tm, ours = tm === G.user;
  (G.hof = G.hof || []).push({n: p.n, pos: p.pos, t: tm, s: G.season, sc, first: sc >= 60, ours});
  G.news.unshift(`${p.n} retires. ${sc >= 60 ? 'A first-ballot Hall of Famer' : 'Headed for the Hall of Fame'}.`);
  if (ours && ((p.withYou || 0) >= 2 || sc >= 60)) { (G.retiredNums = G.retiredNums || []).push({n: p.n, pos: p.pos, s: G.season}); G.news.unshift(`The ${G.teams[tm].nick} will retire ${p.n}'s number.`); fanShift(3, `Retired ${p.n}'s number`); }
}
function roleOf(p) {
  if (!p || !p.pos) return null;
  const ovr = p.ovr, age = p.age;
  if (p.tm === 'FA' || !G.teams[p.tm]) return ovr >= 88 ? {k: 'Star', t: 'gold'} : ovr >= 76 ? {k: 'Starter-caliber', t: 'good'} : ovr >= 66 ? {k: 'Depth piece', t: ''} : {k: 'Camp body', t: 'muted'};
  const L = depth(p.tm)[p.pos] || [], i = L.indexOf(p), n = STARTERS[p.pos] || 1, starter = i > -1 && i < n;
  if (ovr >= 93) return {k: 'Superstar', t: 'gold'};
  if (p.pos === 'QB' && starter && ovr >= 82) return {k: 'Franchise QB', t: 'gold'};
  if (ovr >= 88) return {k: 'Star', t: 'gold'};
  if (age <= 24 && ovr >= 79) return {k: 'Rising star', t: 'good'};
  if (starter) {
    if (p.draftYr === G.season) return {k: 'Rookie starter', t: 'good'};
    if ((p.rook || age <= 25) && age <= 25.5 && ovr >= 74) return {k: 'Young starter', t: 'good'};
    if (age >= 33) return {k: 'Aging starter', t: 'warn'};
    if (age >= 29 && ovr >= 77) return {k: 'Established vet', t: 'good'};
    if (ovr < 68) return {k: 'Stopgap starter', t: 'warn'};
    return ovr >= 84 ? {k: 'Core starter', t: 'good'} : ovr >= 76 ? {k: 'Solid starter', t: 'good'} : {k: 'Average starter', t: ''};
  }
  const first = L[n - 1], gap = first ? first.ovr - ovr : 99;
  if (i === n && ROTATE.has(p.pos) && gap <= 3) return {k: 'Platoon role', t: ''};
  if (age <= 25 && ((p.pot || 0) >= ovr + 4 || p.draftYr >= G.season - 1)) return {k: p.draftYr === G.season ? 'Rookie, developing' : 'Developmental', t: ''};
  if (i === n) return {k: ROTATE.has(p.pos) ? 'Rotation player' : p.pos === 'QB' ? 'Backup QB' : 'Top backup', t: ''};
  if (i === n + 1 && ROTATE.has(p.pos)) return {k: 'Situational', t: 'muted'};
  if (age >= 31) return {k: 'Veteran depth', t: 'muted'};
  return {k: 'Emergency depth', t: 'muted'};
}
function depth(t) {
  if (CACHE && CACHE.d[t]) return CACHE.d[t];
  const d = depthOf(activeRoster(t));
  if (t === G.user && G.flex) for (const id of Object.keys(G.flex)) {
    const p = G.players[id], pos = G.flex[id];
    if (!p || p.tm !== t || !canFlex(p, pos)) { delete G.flex[id]; continue; }
    const i = d[p.pos].indexOf(p); if (i < 0) continue;
    d[p.pos].splice(i, 1); d[pos].push(p); d[pos].sort((a, b) => (b.ovr - flexPen(b, pos)) - (a.ovr - flexPen(a, pos)));
  }
  if (CACHE) CACHE.d[t] = d;
  const o = t === G.user && G.depthOrder;
  if (o) for (const pos of POS_ORDER) {
    const L = o[pos];
    if (!L || !L.length) continue;
    // the set order first; anyone new here (a trade, a signing, a pick, back from injury) goes straight in
    // above everyone he is better than, so a new player never waits on the bench for the order to catch up
    const val = p => p.ovr - flexPen(p, pos);
    const out = L.map(id => d[pos].find(p => p.id === id)).filter(Boolean);
    const n = STARTERS[pos];
    for (const p of d[pos].filter(p => !L.includes(p.id)).sort((a, b) => val(b) - val(a))) {
      const w = out.slice(0, n).reduce((m, q) => !m || val(q) < val(m) ? q : m, null);
      if (out.length < n) out.splice(out.length, 0, p);
      else if (val(p) > val(w)) { out.splice(out.indexOf(w), 1, p); out.splice(n, 0, w); }   // he takes the weakest starter's job
      else { const k = out.slice(n).findIndex(q => val(q) < val(p)); out.splice(k < 0 ? out.length : n + k, 0, p); }
    }
    d[pos] = out;
  }
  if (t === G.user && G.plans) for (const id of Object.keys(G.plans)) {
    const pl = G.plans[id];
    if (pl.plan === 'start') promote(d, id, pl.vet);
  }
  return d;
}
// Move a young player into the spot of the starter he is replacing; the starter slides down one
function promote(d, id, vetId) {
  const p = G.players[id], v = G.players[vetId];
  if (!p || !v || !d[p.pos]) return;
  const L = d[p.pos], i = L.indexOf(p), j = L.indexOf(v);
  if (i < 0 || j < 0 || i < j) return;
  L.splice(i, 1); L.splice(j, 0, p);
}
// Your own depth chart order: move a player up or down at his position
// Position flexibility: some players can cover a neighbouring spot, a few points worse than at their own
const FLEX = {OT: {IOL: 2}, IOL: {OT: 4}, CB: {S: 3}, S: {CB: 4, LB: 5}, EDGE: {LB: 4, DT: 5}, DT: {EDGE: 5}, LB: {EDGE: 5, S: 6}, WR: {TE: 7, RB: 8}, TE: {WR: 5}, RB: {WR: 6}};
const flexPen = (p, pos) => p.pos === pos ? 0 : ((FLEX[p.pos] || {})[pos] || 0);
const canFlex = (p, pos) => p.pos === pos || !!(FLEX[p.pos] && FLEX[p.pos][pos] != null);
function setFlex(id, pos) {
  G.flex = G.flex || {}; const p = G.players[id];
  if (!p) return;
  if (!pos || pos === p.pos) delete G.flex[id]; else if (canFlex(p, pos)) G.flex[id] = pos;
  if (G.depthOrder) for (const k in G.depthOrder) G.depthOrder[k] = G.depthOrder[k].filter(x => x !== id);
}
function setDepth(pos, ids) {
  G.depthOrder = G.depthOrder || {}; G.depthOrder[pos] = ids.slice();
  G.depthBy = G.depthBy || {}; if (ids.length) G.depthBy[pos] = 'you'; else delete G.depthBy[pos];
  // setting the order by hand replaces any coach plan at that position
  for (const id of Object.keys(G.plans || {})) if (G.players[id] && G.players[id].pos === pos) delete G.plans[id];
}

function teamRating(t) {
  if (CACHE && CACHE.tr[t]) return CACHE.tr[t];
  const r = ratingOf(null, depth(t));
  // the coaching staff and how the starters fit its schemes count on the field (the displayed OVR is the players alone)
  if (G.staff && G.staff[t]) { const b = staffBonus(t, r.d); r.x = {off: r.x.off + b.off, def: r.x.def + b.def, ovr: r.x.ovr + b.off * .57 + b.def * .41}; r.staff = b; }
  if (CACHE) CACHE.tr[t] = r;
  return r;
}
function ratingOf(list, dd) {
  const d = dd || depthOf(list);
  const avg = (pos) => {
    const n = STARTERS[pos], L = d[pos];
    let s = 0; for (let i = 0; i < n; i++) s += L[i] ? L[i].ovr - flexPen(L[i], pos) : SIM.rep;
    return s / n;
  };
  let off = 0, def = 0;
  for (const k in OFF_W) off += OFF_W[k] * avg(k);
  for (const k in DEF_W) def += DEF_W[k] * avg(k);
  const k = avg('K');
  const raw = off * .57 + def * .41 + k * .02;
  // whole numbers for display; the sim reads the unrounded values so every upgrade counts
  return {off: Math.round(off), def: Math.round(def), k, ovr: Math.round(raw), d, x: {off, def, ovr: raw}};
}

// ---------- contracts / value ----------
// QBs age slower, running backs faster
// Years in the league: from the draft year when we know it, from the rookie deal when we can read it, else from age
function expOf(p, yr) {
  yr = yr || G.season;
  const dy = p.draftYr || p.dy;
  return dy ? Math.max(1, yr - dy + 1) : Math.max(4, Math.round(p.age - 22));
}
// A rookie's ceiling comes from where he was drafted first and his age second: a 25-year-old first-rounder still has room
function rookieCeiling(p) {
  if (!p.rook || !p.potWhy) return;
  const w = p.potWhy, bonus = /top-10/.test(w) ? 16 : /first-round/.test(w) ? 13 : /round 2/.test(w) ? 10 : /round 3/.test(w) ? 8 : /day 3/.test(w) ? 5 : 4;
  p.dy = p.dy || (p.end - (/undrafted/.test(w) ? 2 : 3));
  const ex = expOf(p, 2026), left = ex <= 1 ? 1 : ex === 2 ? .8 : ex === 3 ? .55 : .3;
  const agePen = Math.max(0, p.age - 23) * 1.1, room = Math.max(bonus * .45, bonus - agePen) * left;
  p.pot = Math.max(p.pot || p.ovr, Math.min(97, Math.round(p.ovr + room)));
}
function ageAdj(p) { return p.pos === 'QB' ? p.age - 4 : p.pos === 'RB' ? p.age + 2 : p.age; }
// What teams pay for is the track record, not one season: the current rating counts most, the career baseline and the
// last few years pull it back toward who he has been. A one-year spike gets paid less, a down year after good ones a bit more.
function trackOvr(p) {
  const past = (p.hist || []).filter(h => h[0] < G.season).map(h => h[1]).slice(-3);
  const base = p.prior || p.ovr, hist = past.length ? past.reduce((a, b) => a + b, 0) / past.length : p.ovr;
  const r = p.ovr * .6 + base * .25 + hist * .15;
  return clamp(r, p.ovr - 4, p.ovr + 3);
}
function market(p) {
  const top = MARKET_TOP[p.pos] || 10;
  let v = top * Math.pow(clamp((trackOvr(p) - 52) / 40, 0, 1.1), 2.3);
  const a = ageAdj(p);
  if (a >= 33) v *= .55; else if (a >= 31) v *= .75; else if (a >= 29) v *= .9;
  const rl = G.teams[p.tm] ? roleOf(p) : null, fx = rl && ROLE_FX[rl.k]; if (fx) v *= fx.ask;
  if (personaOf(p) === 'Diva') v *= 1.06;
  return Math.max(1.1, Math.round(v * 10) / 10);
}

// Trade value uses one points scale for players and picks:
// a young 99 OVR non-QB is about 100 points, the #1 pick about 70, a late 1st about 26.
// Order from real returns for traded starters: QB and EDGE first, then WR, CB, OT, then DT, then IOL, S, TE, then LB and RB
const TV_POS = {QB: 2.3, EDGE: 1.15, WR: 1.08, CB: 1.0, OT: 1.0, DT: .9, IOL: .8, S: .8, TE: .78, LB: .75, RB: .7, K: .15, P: .1};
// Value roughly doubles every 5 OVR, and climbs faster still for stars: 70 is a 6th-round pick, 75 a 4th, 80 a 3rd,
// 85 a 2nd, 90 a first and a second, and the best player at a position about two firsts, like Ramsey, Parsons or Hill.
const ordinal = n => { const r = n % 100, t = n % 10; return n + (r >= 11 && r <= 13 ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th'); };
// Calibrated on the last 1,000 NFL trades: the best non-QBs ever moved (Tyreek Hill, Davante Adams, Jalen Ramsey,
// DeForest Buckner) cost about a #12-16 pick; a typical traded starter costs a day 3 pick.
// a quarterback's worth climbs fast once he is good enough to start: a 78 starter is a real asset, not a backup with a premium
const QB_PTS = [[58, .3], [66, 2], [70, 5], [74, 16], [78, 36], [82, 54], [86, 76], [90, 112], [94, 190], [99, 280]];
const qbPts = e => { const T = QB_PTS; if (e <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (e <= T[i][0]) { const [a, va] = T[i - 1], [b, vb] = T[i]; return va + (vb - va) * (e - a) / (b - a); } return T[T.length - 1][1]; };
const ratingPts = ovr => ovr < 58 ? .2 : 1.2 * Math.exp(.13 * (ovr - 66)) * (1 + Math.max(0, ovr - 82) * .06);
const ageMult = a => a <= 23 ? 1.12 : a <= 25 ? 1.08 : a <= 27 ? 1 : a <= 28 ? .94 : a <= 29 ? .86 : a <= 30 ? .76 : a <= 31 ? .66 : a <= 32 ? .55 : a <= 33 ? .44 : .3;
function playerValue(p, forTeam) { return valueParts(p, forTeam).total; }
// Each front office is different. Built from a fixed hash so a team's taste never changes mid-game.
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const GM_STYLES = [
  ['Trenches first', {OT: 1.15, IOL: 1.15, EDGE: 1.1, DT: 1.1, WR: .9, RB: .85}],
  ['Air raid', {QB: 1.08, WR: 1.15, TE: 1.08, OT: 1.05, LB: .9, S: .9}],
  ['No-fly zone', {CB: 1.15, S: 1.12, EDGE: 1.05, RB: .85, TE: .9}],
  ['Ground and pound', {RB: 1.2, IOL: 1.1, TE: 1.1, WR: .9}],
  ['Pass rush or bust', {EDGE: 1.2, DT: 1.08, OT: .95, RB: .85}],
  ['Best player available', {}],
];
function gmOf(t) {
  const h = hashStr('gm:' + t);
  const style = GM_STYLES[h % GM_STYLES.length];
  const chart = ['steep', 'flat', 'standard'][(h >>> 20) % 3];
  return {style: style[0], pos: style[1], youth: ((h >>> 8) % 100) / 100, risk: ((h >>> 16) % 100) / 100, chart};
}
// ---------- team situation ----------
// Every team is a Contender, Bubble team, Seller or Rebuilding, from playoff odds in season and roster rank otherwise.
function situations() {
  const key = `${G.season}-${G.phase}-${G.week}-${G.step || ''}-${(G.trades || []).length}`;
  if (G._sit && G._sit.key === key) return G._sit.map;
  const map = {};
  const ts = teamList();
  const inSeason = G.phase === 'deadline' || (G.phase === 'season' && G.week > 0);
  const pr = inSeason ? project(G.season, 200) : null;
  const ranked = ts.map(t => ({t, o: teamRating(t).ovr})).sort((a, b) => b.o - a.o);
  for (const t of ts) {
    const rank = ranked.findIndex(x => x.t === t) + 1;
    const po = pr ? pr[t].po : clamp(1 - (rank - 1) / 24, .02, .95);
    const status = po >= .65 ? 'Contender' : po >= .3 ? 'Bubble' : inSeason ? 'Seller' : 'Rebuilding';
    const nextCap = G.cap[G.season + 1] || G.cap[G.season] * 1.07;
    const committed = rosterRaw(t).filter(p => p.end > G.season).reduce((s, p) => s + p.cap, 0);
    map[t] = {status, po, rank, tightNext: committed / nextCap > .88};
  }
  // your own label follows what you do, not just your roster: sell veterans for picks and the league treats you as rebuilding
  { const d = userDirection(), m = map[G.user];
    if (m && d.dir === 'sell' && (m.status === 'Contender' || m.status === 'Bubble')) { m.status = inSeason ? 'Seller' : 'Rebuilding'; m.why = d.line; }
    else if (m && d.dir === 'buy' && (m.status === 'Rebuilding' || m.status === 'Seller') && m.po >= .1) { m.status = 'Bubble'; m.why = d.line; }
    else if (m) m.why = d.line;
    if (m) m.dir = d; }
  // league-wide supply of good starters at each position
  const good = {};
  for (const p of Object.values(G.players)) if (G.teams[p.tm] && p.ovr >= 85) good[p.pos] = (good[p.pos] || 0) + 1;
  map._scarce = {};
  for (const pos of POS_ORDER) map._scarce[pos] = clamp((32 * STARTERS[pos] * .45) / Math.max(4, good[pos] || 4), .92, 1.12);
  G._sit = {key, map};
  return map;
}
const situation = t => situations()[t];
// How much this team's scouts like this player, from about 0.88 to 1.12
const scoutView = (t, p) => .88 + (hashStr(t + ':' + p.id) % 1000) / 1000 * .24;
// Position-specific aging: [young until, prime until, yearly decline after prime]
const AGE_CURVE = {QB: [24, 33, .07], RB: [22, 26, .16], WR: [23, 29, .1], TE: [24, 30, .09], OT: [24, 31, .07], IOL: [24, 31, .07],
  EDGE: [23, 29, .1], DT: [23, 30, .09], LB: [23, 29, .1], CB: [22, 28, .12], S: [23, 29, .1], K: [24, 36, .04], P: [24, 36, .04]};
function ageFactor(p) {
  const [young, prime, rate] = AGE_CURVE[p.pos] || [23, 29, .1], a = p.age;
  if (a <= young) return {m: 1.2, note: `${Math.floor(a)}: still years from his ${p.pos} prime`};
  if (a <= young + 2) return {m: 1.1, note: `${Math.floor(a)}: entering his ${p.pos} prime`};
  if (a <= prime) return {m: 1, note: `${Math.floor(a)}: in his prime (${p.pos}s peak until about ${prime})`};
  const m = Math.max(.25, Math.exp(-rate * 2.2 * (a - prime)));
  return {m: Math.round(m * 100) / 100, note: `${Math.floor(a)}: past the ${p.pos} prime of ${prime}. ${p.pos}s fall off ${rate >= .14 ? 'fast' : rate >= .1 ? 'quickly' : 'slowly'}`};
}
// Contract: what he costs against what his play would earn, for every year a team controls him
function contractFactor(p) {
  const mk = market(p), live = G.phase === 'deadline' || G.phase === 'season';
  const left = Math.max(0, p.end - G.season) + (live ? .5 : 1);   // years of control, this season counted if still ahead
  let surplus = 0, yrs = Math.min(4, Math.ceil(left));
  for (let t = 0; t < yrs; t++) {
    const mkt = market({...p, age: p.age + t, ovr: Math.min(99, p.ovr + (p.age + t <= 25 && p.pot > p.ovr ? Math.min(p.pot - p.ovr, 2 * (t + 1)) : 0))});
    surplus += Math.pow(.85, t) * (mkt - p.cap) * (t === 0 && live ? .5 : 1);
  }
  // a young player on his rookie deal is cost control, never a burden: teams know his price is fixed by the draft
  const rookieDeal = p.age <= 25.5 && (p.r1 || p.draft || p.rook);
  let m = clamp(1 + surplus / Math.max(8, mk * 2.2) * .5, rookieDeal ? .92 : .65, rookieDeal ? 1.45 : 1.3);
  const notes = [`$${p.cap.toFixed(1)}M cap hit vs about $${mk.toFixed(1)}M of play`];
  let status = '';
  if (p.end <= G.season && live) { status = 'Expiring: a rental for the rest of this season'; m *= .8; }
  else if (p.end <= G.season + 1 && mk > p.cap * 1.6 && p.ovr >= 85) { status = 'Due a big raise after next season'; m *= .94; }
  else if (Math.ceil(left) >= 3 && p.cap < mk * .7) status = `${Math.ceil(left)} cheap years of control`;
  else if (p.cap > mk * 1.3) status = 'Overpaid for what he gives you';
  else status = `${Math.ceil(left)} year${Math.ceil(left) === 1 ? '' : 's'} left at a fair price`;
  return {m: Math.round(m * 100) / 100, note: notes[0], status, mk, yrs: Math.ceil(left)};
}
function valueParts(p, forTeam) {
  const steps = [];
  // --- the player ---
  // young players are priced partly on what they will become; the weight fades by 27
  const eff = p.age <= 26.5 && p.pot > p.ovr ? p.ovr + (p.pot - p.ovr) * (p.age <= 23 ? .6 : p.age <= 25 ? .45 : .3) : p.ovr;
  let v = ratingPts(eff);
  steps.push({g: 'Player', k: 'Talent', note: eff > p.ovr + .5 ? `${p.ovr} OVR with room to grow: valued like ${aN(eff.toFixed(0))}` : `${p.ovr} OVR. Value doubles about every 6 points`, v});
  // kickers and punters: even the best one brings about a 5th-round pick, never a starter's price
  const kp = p.pos === 'K' || p.pos === 'P', kpVal = (p.pos === 'K' ? 1 : .85) * (.3 + 2.3 * clamp((eff - 70) / 24, 0, 1));
  const pm = kp ? Math.round(kpVal / Math.max(.01, v) * 10000) / 10000 : p.pos === 'QB' ? Math.round(qbPts(eff) / Math.max(.01, v) * 100) / 100 : (TV_POS[p.pos] || 1);
  v *= pm; steps.push({g: 'Player', k: 'Positional value', note: kp ? `Teams rarely give more than a late-round pick for a ${p.pos === 'K' ? 'kicker' : 'punter'}` : p.pos === 'QB' ? `Starting-caliber QBs carry a premium that grows with how good he is` : pm >= 1.05 ? `${p.pos} is a premium position` : pm >= .95 ? `${p.pos} is valued at par` : `${p.pos}s are cheaper to replace`, m: pm, v});
  const af = ageFactor(p), a = ageAdj(p);
  v *= af.m; steps.push({g: 'Player', k: 'Age', note: af.note, m: af.m, v});
  if (p.prod != null && p.prod >= 0) {
    const pf = Math.round((.82 + .36 * p.prod / 100) * 100) / 100;     // the tape matters: bottom of the league ×0.82, the best ×1.18
    v *= pf; steps.push({g: 'Player', k: 'Production', note: `His real stats rank in the ${ordinal(p.prod)} percentile among ${p.pos}s`, m: pf, v});
  }
  const live = (G.phase === 'deadline' || G.phase === 'season') && G.week >= 3;
  if (live && Math.abs(formOf(p)) >= 1.5) { const ff = Math.round(clamp(1 + formOf(p) / 30, .88, 1.12) * 100) / 100; v *= ff; steps.push({g: 'Player', k: 'This season', note: `${formLabel(p) || (formOf(p) > 0 ? 'Playing well' : 'Struggling')} so far`, m: ff, v}); }
  if (p.hype != null) {
    const hf = Math.round((.92 + .16 * p.hype / 100) * 100) / 100;
    v *= hf; steps.push({g: 'Player', k: 'Hype', note: p.hype >= 70 ? 'A household name. Teams pay for the brand' : p.hype >= 40 ? 'Known around the league' : 'Flies under the radar', m: hf, v});
  }
  // --- the contract ---
  const cf = contractFactor(p), mk = cf.mk, yrs = Math.max(1, cf.yrs);
  const rental = G.phase === 'deadline' && p.end <= G.season;
  v *= cf.m; steps.push({g: 'Contract', k: 'Status and cost', note: `${cf.status}. ${cf.note}`, m: cf.m, v});
  if (p.inj) { const im = p.injW === 99 || p.injW === undefined ? .7 : .9; v *= im; steps.push({g: 'Contract', k: 'Injury', note: p.injW === 99 || p.injW === undefined ? 'Out for the season' : `Out about ${p.injW} more weeks`, m: im, v}); }
  const vBase = v;
  let post = 1;              // what everyone knows about his situation: applied on top of any one team's view
  if (forTeam && G.teams[forTeam]) {
    const gm = gmOf(forTeam), nick = G.teams[forTeam].nick;
    const own = p.tm === forTeam;
    const sv = own ? 1 + (scoutView(forTeam, p) - 1) * .25 : scoutView(forTeam, p);
    v *= sv; steps.push({k: 'Scouting', note: own ? `${nick} know him best: ×${sv.toFixed(2)}` : `${nick} scouts ${sv >= 1.04 ? 'like him more than most' : sv <= .96 ? 'are lower on him than most' : 'grade him about the same as everyone'}: ×${sv.toFixed(2)}`, m: sv, v});
    const gp = gm.pos[p.pos] || 1;
    if (gp !== 1) { v *= gp; steps.push({k: 'GM style', note: `${nick} front office is "${gm.style}": ${p.pos} ×${gp}`, m: gp, v}); }
    const ya = a <= 25 ? 1 + (gm.youth - .5) * .2 : a >= 29 ? 1 - (gm.youth - .5) * .2 : 1;
    if (Math.abs(ya - 1) > .02) { v *= ya; steps.push({k: 'Age taste', note: `${nick} ${gm.youth > .5 ? 'lean young' : 'trust veterans'}: ×${ya.toFixed(2)}`, m: ya, v}); }
    const space = capSpace(forTeam);
    const cf = p.cap >= 15 && space < 12 ? .85 : p.cap >= 15 && space > 45 ? 1.05 : 1;
    if (cf !== 1) { v *= cf; steps.push({k: 'Cap room', note: `${nick} have ${space < 12 ? 'little' : 'lots of'} cap space for a $${p.cap.toFixed(1)}M deal: ×${cf}`, m: cf, v}); }
    if (p.inj) { const ri = .85 + gm.risk * .3; v *= ri; steps.push({k: 'Risk', note: `${nick} ${gm.risk > .5 ? 'will gamble on' : 'shy away from'} injured players: ×${ri.toFixed(2)}`, m: ri, v}); }
    const req = forTeam !== G.user && p.tm === G.user && (G.requests || {})[p.id] && !G.requests[p.id].done;
    if (req) { post *= .92; steps.push({k: 'Wants out', note: `He asked to be traded, and the ${G.teams[forTeam].nick} know it: ×0.92`, m: .92, v}); }
    const pl = forTeam !== G.user && p.tm === G.user ? planForVet(p.id) : null;
    if (pl && (pl.plan === 'start' || pl.plan === 'phase')) { post *= .9; steps.push({k: 'On his way out', note: `Everyone saw ${G.players[pl.young].n} take his snaps. Teams know you have to move him: ×0.90`, m: .9, v}); }
    else if (pl && pl.plan === 'showcase' && pl.wk >= 2) { post *= 1.06; steps.push({k: 'Showcased', note: `Your coach has featured him for ${plu(pl.wk, 'game')} and scouts noticed: ×1.06`, m: 1.06, v}); }
    const sit = situation(forTeam);
    const contend = sit.status === 'Contender', sell = sit.status === 'Seller' || sit.status === 'Rebuilding';
    let tm = 1, why = '';
    if (contend && a >= 27) { tm = 1.12; why = 'contending and pay for proven veterans'; }
    else if (sell && a >= 28) { tm = .72; why = `${sit.status === 'Seller' ? 'selling' : 'rebuilding'} and do not want veterans`; }
    else if (sell && a <= 25) { tm = 1.1; why = `${sit.status === 'Seller' ? 'selling' : 'rebuilding'} and want young players`; }
    else if (sit.status === 'Bubble' && needBoost(forTeam, p) > 1) { tm = 1.06; why = 'on the playoff bubble and need help now'; }
    if (tm !== 1) { v *= tm; steps.push({k: 'Situation', note: `${nick} are ${why} (${Math.round(sit.po * 100)}% playoff odds): ×${tm}`, m: tm, v}); }
    const wkLeft = G.phase === 'deadline' ? 0 : (G.phase === 'season' || G.phase === 'preseason') && G.week < DEADLINE_WEEK ? DEADLINE_WEEK - G.week : null;
    if (wkLeft != null && wkLeft <= 3 && wkLeft > 0 && a >= 27) {
      const dm = contend && p.tm !== forTeam ? 1 + .04 * (4 - wkLeft) : sell && p.tm === forTeam ? 1 - .03 * (4 - wkLeft) : 1;
      if (dm !== 1) { v *= dm; steps.push({k: 'Deadline clock', note: contend ? `${4 - wkLeft === 3 ? 'Days' : 'Weeks'} from the deadline, contenders pay up for help` : `With the deadline close, a seller takes less for a veteran`, m: Math.round(dm * 100) / 100, v}); }
    }
    if (G.phase === 'deadline' && contend && needBoost(forTeam, p) > 1) { const u = 1 + .35 * sit.po; v *= u; steps.push({k: 'Deadline push', note: `A starter now matters to a contender: ×${u.toFixed(2)}`, m: u, v}); }
    if (rental) { const rr = contend ? 1.15 : sell ? .7 : 1; if (rr !== 1) { v *= rr; steps.push({k: 'Rental', note: contend ? 'Contenders still want half a season of him: ×1.15' : 'A seller gets nothing from an expiring deal: ×0.7', m: rr, v}); } }
    const sc = situations()._scarce[p.pos] || 1;
    if (Math.abs(sc - 1) > .03) { v *= sc; steps.push({k: 'Scarcity', note: `${sc > 1 ? 'Few' : 'Plenty of'} good ${p.pos}s around the league: ×${sc.toFixed(2)}`, m: sc, v}); }
    const theirs = depth(forTeam)[p.pos] || [];
    const hurt = rosterRaw(forTeam).some(q => q.pos === p.pos && q.inj && q.ovr >= 78);
    if (hurt && p.tm !== forTeam) { v *= 1.1; steps.push({k: 'Injury need', note: `${nick} lost a starter at ${p.pos}: ×1.1`, m: 1.1, v}); }
    if (sit.tightNext && p.cap >= 15 && p.end > G.season) { v *= .88; steps.push({k: 'Next year cap', note: `${nick} are tight against next year's cap: ×0.88`, m: .88, v}); }
    if (sell && yrs >= 3 && p.cap < mk * .7) { v *= 1.08; steps.push({k: 'Control', note: `Cheap for ${yrs} more years, which rebuilders love: ×1.08`, m: 1.08, v}); }
    if (own && needBoost(forTeam, p) === 1 && p.ovr >= 75) { v *= 1.1; steps.push({k: 'Our guy', note: `${nick} do not like giving up a starter: ×1.1`, m: 1.1, v}); }
    if (p.pos === 'QB' && p.ovr >= 84 && p.tm !== forTeam) {
      const theirQB = (depth(forTeam).QB[0] || {ovr: 50}).ovr;
      if (theirQB < p.ovr - 4) { const fq = theirQB < 78 ? 1.3 : 1.15; v *= fq; steps.push({k: 'Franchise QB', note: `${nick} ${theirQB < 78 ? 'have no answer' : 'would upgrade'} at quarterback (${theirQB} OVR starter): ×${fq}`, m: fq, v}); }
    }
    const fit = needBoost(forTeam, p);
    if (fit !== 1) { v *= fit; steps.push({k: 'Fit', note: fit > 1 ? `Would start for the ${G.teams[forTeam].nick}: ×${fit}` : `Would be a backup for the ${G.teams[forTeam].nick}: ×${fit}`, m: fit, v}); }
    // a player built for their scheme is worth a little more to them, one who is not a little less
    { const sf = schemeFit(p, forTeam), sm = Math.round((1 + sf * .06) * 100) / 100;
      if (Math.abs(sm - 1) >= .02) { v *= sm; steps.push({k: 'Scheme', note: `${sf > 0 ? 'Fits' : 'Not built for'} the ${G.teams[forTeam].nick}' ${OFF_L.includes(p.pos) ? schemeOf(forTeam, 'off') + ' offense' : schemeOf(forTeam, 'def') + ' defense'}: ×${sm}`, m: sm, v}); } }
    // what his role says about him: a rising star costs extra, an aging starter or a depth piece less
    { const rl = roleOf(p), fx = rl && ROLE_FX[rl.k]; if (fx && Math.abs(fx.v - 1) >= .03) { v *= fx.v; steps.push({k: 'Role', note: `${rl.k}: ×${fx.v}`, m: fx.v, v}); } }
    // how much a win is worth to them right now: most for a bubble team, least for one that is tanking
    const lev = 4 * sit.po * (1 - sit.po), nowShare = a >= 29 ? .8 : a >= 26 ? .5 : .25, lm = Math.round((1 + nowShare * (lev - .5) * .36) * 100) / 100;
    if (Math.abs(lm - 1) >= .03) { v *= lm; steps.push({k: 'Win leverage', note: lev > .6 ? `Every win swings their playoff chances (${Math.round(sit.po * 100)}%), and he helps now` : `A few more wins barely move their season (${Math.round(sit.po * 100)}% playoff odds)`, m: lm, v}); }
    // the years they care about: contenders value this season most, rebuilders the seasons after
    const tw = timelineFactor(p, sit.status);
    if (Math.abs(tw - 1) >= .03) { v *= tw; steps.push({k: 'Timeline', note: tw > 1 ? `His best years line up with when the ${nick} plan to win` : contend ? `His best years are still ahead, and the ${nick} are trying to win now` : `His best years are now, and the ${nick} are building for later`, m: tw, v}); }
    // already deep at the spot: another one is worth less
    const deep = rosterRaw(forTeam).filter(q => q.pos === p.pos && q.id !== p.id && !q.inj && q.ovr >= p.ovr - 3).length - STARTERS[p.pos];
    if (deep >= 1 && p.tm !== forTeam) { const gm2 = deep >= 2 ? .8 : .9; v *= gm2; steps.push({k: 'Depth glut', note: `The ${nick} already have ${deep + STARTERS[p.pos]} ${p.pos}s at his level`, m: gm2, v}); }
  }
  if (forTeam && G.teams[forTeam]) {
    // no single team's view strays too far from the league
    // factors compound gently and stay within 0.65× to 1.45× of the league view
    const raw = v / Math.max(.01, vBase), soft = clamp(Math.pow(raw, .7), .88, 1.15);
    if (Math.abs(soft - raw) > .01) { v = vBase * soft * post; post = 1; steps.push({k: 'Overall', note: `All ${G.teams[forTeam].nick} factors together: ×${soft.toFixed(2)} on the league view (teams stay within 0.88× to 1.15×)`, v}); }
  }
  v *= post;
  return {steps, total: Math.max(.3, v), market: mk, yrs};
}
// Value by season over the years of control, weighted by when a team wants to win, against a neutral team's weights
function timelineFactor(p, status) {
  const yrs = Math.max(1, Math.min(4, p.end - G.season + 1));
  const W = status === 'Contender' ? [1, .7, .5, .35] : status === 'Rebuilding' ? [.55, .9, 1, 1] : status === 'Seller' ? [.65, .9, .95, .9] : [1, .85, .7, .55];
  const N = [1, .85, .72, .6];
  // the shape of his years against the shape of their window: average value per year, each team weighting its own years
  let t = 0, tw = 0, n = 0, nw = 0;
  for (let y = 0; y < yrs; y++) {
    const age = ageAdj(p) + y, d = age <= 25 ? 2 : age <= 29 ? 0 : age <= 32 ? -2 : -4;
    const o = clamp(p.ovr + d * y, 40, 99), val = ratingPts(o);
    t += W[y] * val; tw += W[y]; n += N[y] * val; nw += N[y];
  }
  return Math.round(clamp((t / tw) / Math.max(.01, n / nw), .85, 1.15) * 100) / 100;
}
// How much a team cares about a player given its depth chart
// What every other team would pay, low to high
function valueRange(p) {
  const L = teamList().filter(t => t !== p.tm).map(t => ({t, v: playerValue(p, t)})).sort((a, b) => b.v - a.v);
  return {hi: L[0], lo: L[L.length - 1], top: L.slice(0, 3), mid: L[Math.floor(L.length / 2)].v};
}
function needBoost(t, p) {
  const d = depth(t)[p.pos] || [], n = STARTERS[p.pos];
  if (p.tm === t) { const i = d.indexOf(p); return i >= 0 && i < n ? 1 : (p.pos === 'K' || p.pos === 'P') ? .3 : .8; }
  const worst = d[n - 1] ? d[n - 1].ovr : 40;
  if (p.ovr > worst + 3) return 1.15;
  if (p.ovr >= worst - 4) return 1;
  return (p.pos === 'K' || p.pos === 'P') ? .3 : .7;
}
function projectedSlot(team, yr) {
  // lower = earlier pick
  if (yr === G.season && G.phase === 'offseason' && G.draftOrder) return G.draftOrder.indexOf(team) + 1;
  const ts = teamList().map(t => ({t, s: (yr === G.season + 1 && G.phase !== 'offseason' && G.week > 0) ? winPct(t) * 100 + teamRating(t).ovr * .3 : teamRating(t).ovr}));
  ts.sort((a, b) => a.s - b.s);
  return ts.findIndex(x => x.t === team) + 1;
}
// Fitted from 375 real pick-for-pick swaps (2013-2026): #1 = 100, #10 = 56, #32 = 26, #64 = 11, #128 = 3 (scaled so #1 is 71.5)
// the very top is trimmed: a #1 pick is a lottery ticket on a prospect, not a proven starter, so it is worth about 60
const pickPts = slot => 71.5 * Math.exp(-.13 * Math.pow(Math.max(0, slot - 1), .68)) * (1 - .16 * Math.max(0, (6 - slot) / 5)) + .2;
function pickSlot(pk) {
  let s = projectedSlot(pk.orig, pk.yr);
  if (pk.yr > nextDraftYear()) s = 16.5 * .6 + s * .4; // a year out: nobody knows where it lands
  else if (pk.yr === G.season + 1 && G.phase !== 'offseason') { const c = .6 + .4 * clamp((G.week || 0) / 18, 0, 1); s = 16.5 * (1 - c) + s * c; } // this season is still being played: the projection firms up week by week
  return Math.round(s) + (pk.rd - 1) * 32;
}
const futureDisc = pk => { const n = pk.yr - nextDraftYear(); return n <= 0 ? 1 : n === 1 ? .8 : .72; };
function pickValue(pk, forTeam) {
  let v = pickPts(pickSlot(pk));
  const fut = futureDisc(pk);
  v *= fut; // next year's pick holds most of its value (about 80% of the same slot now), two years out a little less
  if (forTeam && G.teams[forTeam]) {
    const st = situation(forTeam).status;
    v *= st === 'Rebuilding' ? 1.22 : st === 'Seller' ? 1.15 : st === 'Bubble' ? .97 : .9;
    v *= .92 + gmOf(forTeam).youth * .16; // some front offices love the draft
    // each front office reads the draft with its own chart: old-school teams prize the top of the draft,
    // analytics teams see more value in a pile of later picks
    const ch = gmOf(forTeam).chart, sl = pickSlot(pk);
    if (ch !== 'standard') v *= ch === 'steep' ? clamp(1.25 - sl * .006, .8, 1.25) : clamp(.82 + sl * .004, .82, 1.2);
    // a conditional pick is worth its odds of turning into the better one; a protected one, less to the team getting it
    if (pk.cond) v = v * (1 - pk.cond.p) + pickPts(Math.max(1, pickSlot(pk) - 32)) * fut * pk.cond.p * (v / Math.max(.1, pickPts(pickSlot(pk)) * fut));
    if (pk.prot) v *= pk.owner === forTeam || pk.orig !== forTeam ? .85 : 1;
  }
  return v;
}
// The draft that comes next: in the offseason it is this one until it is done, otherwise next spring's
function nextDraftYear() { return G.phase === 'offseason' && !G.draftDone ? G.season : G.season + 1; }
// what your trades over the last year say about you
function userDirection() {
  const recent = (G.trades || []).filter(r => r.season === G.season || (r.season === G.season - 1 && /Offseason|Draft/.test(r.when) && G.phase !== 'offseason'));
  let sold = 0, bought = 0, picksIn = 0, picksOut = 0, youngIn = 0;
  for (const r of recent) {
    for (const id of r.giveIds || []) { const p = G.players[id]; if (!p) { picksOut++; continue; } if (ageAdj(p) >= 27 && p.ovr >= 76) sold += p.ovr >= 84 ? 2 : 1; }
    for (const id of r.getIds || []) { const p = G.players[id]; if (!p) { picksIn++; continue; } if (ageAdj(p) >= 28 && p.ovr >= 76) bought += p.ovr >= 84 ? 2 : 1; else if (ageAdj(p) <= 25) youngIn++; }
  }
  const sell = sold * 1.2 + (picksIn - picksOut) * .6 + youngIn * .4 - bought * 1.2, n = k => k === 1 ? '' : 's';
  if (sell >= 3) return {dir: 'sell', score: sell, line: `You have traded away ${sold} veteran starter${n(sold)}${picksIn - picksOut > 0 ? ` and added ${picksIn - picksOut} pick${n(picksIn - picksOut)}` : ''}${youngIn ? ` and ${youngIn} young player${n(youngIn)}` : ''}.`};
  if (sell <= -3) return {dir: 'buy', score: sell, line: `You have added ${bought} veteran${n(bought)}${picksOut - picksIn > 0 ? ` and spent ${picksOut - picksIn} pick${n(picksOut - picksIn)}` : ''}.`};
  return {dir: null, score: sell, line: ''};
}
function rebuilding(t) {
  if (CACHE && t in CACHE.rb) return CACHE.rb[t];
  const v = rebuildingRaw(t);
  if (CACHE) CACHE.rb[t] = v;
  return v;
}
function rebuildingRaw(t) {
  if (G.teams[t]) { const st = situation(t).status; return st === 'Seller' || st === 'Rebuilding'; }
  if (G.week === 0 || G.phase === 'offseason') return teamRating(t).ovr < 70;
  const rec = record(t, G.season);
  const gp = rec.w + rec.l;
  if (gp < 4) return teamRating(t).ovr < 70;
  return rec.w / gp < .4;
}
const condLabel = pk => pk.cond ? ` (becomes a ${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][pk.rd - 1]} if the ${G.teams[pk.cond.team] ? G.teams[pk.cond.team].nick : 'team'} make the playoffs)` : pk.prot ? ` (top-${pk.prot} protected)` : '';
function pickLabel(pk) {
  const pre = pk.yr === G.season && G.phase === 'offseason' && G.draftOrder ? `#${G.draftOrder.indexOf(pk.orig) + 1 + (pk.rd - 1) * 32}` : '';
  return `${pk.yr} Round ${pk.rd}${pk.orig !== pk.owner ? ' (' + pk.orig + ')' : ''}${pre ? ' ' + pre : ''}${condLabel(pk)}`;
}
const pickById = id => G.picks.find(x => x.id === id);
function assetValue(id, forTeam) { const p = G.players[id]; if (p) return playerValue(p, forTeam); const k = pickById(id); return k ? pickValue(k, forTeam) : 0; }
function assetName(id) { const p = G.players[id]; if (p) return `${p.n} (${p.pos} ${p.ovr})`; const k = pickById(id); return k ? pickLabel(k) : 'Unknown'; }
// Several pieces are worth less than one: teams pay for stars, not piles
const STACK = [1, .75, .55, .4, .3, .25];
const stacked = vals => vals.slice().sort((a, b) => b - a).reduce((s, v, i) => s + v * (STACK[i] || .2), 0);

// ---------- trades ----------
function tradeOpenNow() { return G.phase === 'deadline' || G.phase === 'offseason' || ((G.phase === 'preseason' || G.phase === 'season') && G.week === 0); }
function rosterLimit() { return G.phase === 'offseason' && G.step !== 'cutdown' ? 90 : 75; }
// How a deal looks, not just what it is worth. Real teams do not move a star for role players, even when the
// numbers add up: the best piece coming back has to be close to his level, or two strong pieces have to come back.
// Picks count by where they land: an early first is a star's worth, a third is a solid starter.
function assetLook(id) {
  const p = G.players[id]; if (p) return p.ovr;
  const k = pickById(id); if (!k) return 0;
  if (k.rd === 1) { const sl = pickSlot(k); return sl <= 10 ? 88 : sl <= 20 ? 85 : 83; }
  return k.rd === 2 ? 77 : k.rd === 3 ? 73 : 68;
}
function looksOk(out, back) {
  const star = out.map(id => G.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
  if (!star || star.ovr < 84) return {ok: true};
  const L = back.map(assetLook).sort((a, b) => b - a), S = star.ovr;
  const ok = (L[0] || 0) >= S - 6 || ((L[0] || 0) >= S - 10 && (L[1] || 0) >= S - 14);
  return {ok, star};
}
// The standing offer from this team that a deal matches or beats for them: you send at least what they asked for
// and ask for no more than they put on the table
function standingOffer(partner, give, get) {
  if (!partner || partner === G.user) return null;
  return (G.offers || []).find(o => o.from === partner && o.give.length && o.give.every(id => give.includes(id)) && get.every(id => o.get.includes(id))) || null;
}
// Your deadline stance moves the market. Selling: contenders pay a premium for your veterans. Buying: teams that are
// selling take a little less for theirs when you pay in picks and young players. Only before the deadline.
const isVet = p => p && (ageAdj(p) >= 28 || p.end === G.season);
function stanceBoost(partner, id) {
  const st = stanceOf(); if (!st || !(G.phase === 'season' || G.phase === 'deadline')) return 1;
  const p = G.players[id];
  if (st === 'sell') return p && isVet(p) && !rebuilding(partner) ? 1.12 : 1;
  if (st === 'buy') return rebuilding(partner) && (!p || (ageAdj(p) <= 25 && ((p.pot || p.ovr) - p.ovr >= 4 || p.ovr >= 70))) ? 1.08 : 1;
  return 1;
}
// Pad a package with their smallest extra picks until it is a good deal for you, as far as they will go
function padPackage(t, give, pkg, target) {
  let ev = evalTrade(t, give, pkg);
  const extra = G.picks.filter(k => k.owner === t && !pkg.includes(k.id) && livePick(k.id)).map(k => ({id: k.id, v: assetValue(k.id)})).sort((a, b) => a.v - b.v);
  for (const x of extra) {
    if (ev.fair >= target || pkg.length >= 4) break;
    const p2 = [...pkg, x.id], e2 = evalTrade(t, give, p2);
    if (e2.fleece || e2.ratio < 1 || e2.issues.length) continue;
    pkg = p2; ev = e2;
  }
  return pkg;
}
// The phone rings the way your stance says it should
function stanceOffers(st, n) {
  const offers = [], used = new Set();
  if (st === 'sell') {
    // contenders, the most desperate first, for your veterans; they pay in picks and young players
    const vets = roster(G.user).filter(p => p.pos !== 'K' && p.pos !== 'P' && !p.inj && p.ovr >= 68 && isVet(p) && !(p.pos === 'QB' && ageAdj(p) <= 30)).sort((a, b) => playerValue(b) - playerValue(a)).slice(0, 8);
    const buyers = shuffle(teamList().filter(t => t !== G.user && !rebuilding(t)));
    for (const p of vets) {
      let per = 0;
      for (const t of buyers) {
        if (offers.length >= n || per >= 2) break;
        if (needBoost(t, p) < .95 || !offerFresh(t, [p.id])) continue;
        let pkg = buildPackage(t, p.id, false, 'picks') || buildPackage(t, p.id, true, 'picks') || buildPackage(t, p.id, true);
        if (!pkg || pkg.some(id => G.players[id] && ageAdj(G.players[id]) > 25)) continue;   // no veterans back: you are selling
        pkg = padPackage(t, [p.id], pkg, 1.06);
        const ev = evalTrade(t, [p.id], pkg);
        if (!ev.ok || ev.fair < .97) continue;
        offers.push({id: 'o' + G.week + 's' + t + p.id, from: t, kind: 'want', give: [p.id], get: pkg, msg: `The ${G.teams[t].nick} are making a playoff push and want ${endName(p.n)}`});
        per++;
      }
      if (offers.length >= n) break;
    }
  }
  if (st === 'buy') {
    // teams that are selling call with veterans who would start for you, asking for picks first
    for (const t of shuffle(teamList().filter(x => x !== G.user && (rebuilding(x) || (situations()[x] || {}).status === 'Seller')))) {
      if (offers.length >= n) break;
      const vet = roster(t).filter(p => !used.has(p.id) && ageAdj(p) >= 26 && p.ovr >= 74 && !p.inj && p.pos !== 'K' && p.pos !== 'P' && needBoost(G.user, p) > 1 && offerFresh(t, [p.id])).sort((a, b) => b.ovr - a.ovr)[0];
      if (!vet) continue;
      const ask = fillSide(t, [], [vet.id], userPool('picks')) || fillSide(t, [], [vet.id], userPool('all'));
      if (!ask || ask.length > 3) continue;
      const ev = evalTrade(t, ask, [vet.id]);
      if (!ev.ok || ev.fair < .95 || ev.fair > 1.3) continue;
      used.add(vet.id);
      offers.push({id: 'o' + G.week + 'b' + t + vet.id, from: t, kind: 'sell', give: ask, get: [vet.id], msg: `The ${G.teams[t].nick} are selling and will move ${endName(vet.n)}`});
    }
  }
  return offers;
}
// The contracts a team would restructure to clear `need` of room this year, biggest savings first
function partnerRestr(t, skip, need) {
  const ids = []; let got = 0;
  for (const p of roster(t).filter(x => !skip.includes(x.id) && restrInfoAny(x)).sort((a, b) => restrInfoAny(b).save - restrInfoAny(a).save)) {
    if (got >= need) break;
    ids.push(p.id); got += restrInfoAny(p).save;
  }
  return {ok: got >= need, ids, got: Math.round(got * 10) / 10};
}
function evalTrade(partner, give, get) {
  // give = assets the user sends, get = assets the user receives. Scored from the partner's side.
  const vIn = stacked(give.map(id => assetValue(id, partner) * stanceBoost(partner, id)));
  const vOut = get.reduce((s, id) => s + assetValue(id, partner), 0);
  const capOf = ids => ids.reduce((s, id) => s + (G.players[id] ? G.players[id].cap : 0), 0);
  const capGive = capOf(give), capGet = capOf(get);
  const issues = [];
  const uAfter = payroll(G.user) - capGive + capGet, pAfter = payroll(partner) - capGet + capGive;
  const cap = G.cap[G.season];
  if (uAfter > cap && capGet > capGive) issues.push(`You would be $${(uAfter - cap).toFixed(1)}M over the cap. Send back more salary.`);
  // over the cap, they restructure their own contracts first (never anyone in the deal); only what that cannot cover is a problem
  let pRestr = [];
  if (pAfter > cap && capGive > capGet) {
    const R = partnerRestr(partner, [...give, ...get], pAfter - cap);
    if (R.ok) pRestr = R.ids;
    else issues.push(`${G.teams[partner].nick} would be over the cap. Take back more salary.`);
  }
  const pc = ids => ids.filter(id => G.players[id]).length;
  const uRoster = roster(G.user).length - pc(give) + pc(get);
  if (uRoster < 40 && pc(give) > pc(get)) issues.push('Your roster would drop under 40 players.');
  if (uRoster > rosterLimit()) issues.push(`Your roster would go over ${rosterLimit()}. Release someone first.`);
  if (!give.length || !get.length) issues.push('Both sides need at least one asset.');
  for (const id of give) { const b = ntcBlocks(G.players[id], partner); if (b) issues.push(b); }
  for (const id of get) { const b = ntcBlocks(G.players[id], G.user); if (b) issues.push(b); }
  { const v = ownerVeto(give, get); if (v) issues.push(v); }
  if (G.rules && G.rules.noTrades) issues.push('Challenge rules: no trades this season.');
  const ext = get.map(id => G.players[id]).filter(Boolean).map(p => ({p, x: extensionAsk(p)})).filter(e => e.x);
  const deadOut = give.reduce((a, id) => a + tradeDead(G.players[id]), 0);
  // they will not hand over a star for spare parts, however the values add up
  const look = give.length ? looksOk(get, give) : {ok: true};
  if (!look.ok) issues.push(`The ${G.teams[partner].nick} will not move ${look.star.n} for that. A star needs a player close to his level back, or a first-round pick and a strong second piece.`);
  const lookMine = get.length ? looksOk(give, get) : {ok: true};
  const rival = G.teams[partner].div === G.teams[G.user].div;
  // every extra body they take on costs a roster spot: someone gets cut to make room
  const extraIn = pc(give) - pc(get), full = roster(partner).length + extraIn > rosterLimit() - 2;
  const spotCost = extraIn > 0 ? extraIn * (full ? 1.6 : .7) : 0;
  // they remember how the last deals with you went
  const trust = (G.trust || {})[partner] || 0;
  // teams want a little extra to say yes; the premium scales with the deal, so a late-pick swap is not priced like a blockbuster
  const rel = relOf(partner).v;
  const need = (vOut * (rival ? 1.12 : 1.04) + Math.min(1, .05 + vOut * .08) + spotCost) * (1 + Math.max(0, -trust) * .06 - Math.max(0, trust) * .02) * (1 + Math.max(0, -rel) * .003 - Math.max(0, rel) * .0015);
  const ratio0 = need > 0 ? vIn / need : 1;
  // what a neutral observer thinks: is this fair to you?
  const fair = get.reduce((s, id) => s + assetValue(id), 0) / Math.max(1, give.reduce((s, id) => s + assetValue(id), 0));
  const st = G.teams[partner] ? situation(partner).status : '';
  const dump = (st === 'Seller' || st === 'Rebuilding') && get.every(id => { const q = G.players[id]; return q && ageAdj(q) >= 28; });
  // a team stands by the offers it made you: that deal, or one that is better for them, is a yes wherever you bring it
  const standing = !!standingOffer(partner, give, get);
  const fleece = !standing && give.length > 0 && get.length > 0 && fair > (dump ? 1.4 : 1.25);
  const ratio = standing ? Math.max(ratio0, 1) : ratio0;
  return {pRestr, rival, spotCost, trust, rel, gm: gmName(partner), relLabel: relLabel(rel), ext: ext.map(e => ({id: e.p.id, n: e.p.n, apy: e.x.apy, yrs: e.x.yrs})), deadOut: Math.round(deadOut * 10) / 10, vIn, vOut, need, ratio, fair, fleece, standing, ok: ratio >= 1 && !issues.length && !fleece, issues, capGive, capGet, badLook: lookMine.ok ? null : lookMine.star.n};
}
function doTrade(partner, give, get, how) {
  if (G.rules && G.rules.noTrades) return {ok: false, issues: ['Challenge rules: no trades this season.']};
  const ev = evalTrade(partner, give, get);
  if (!ev.ok && how !== 'offer' && how !== 'accepted') return ev;
  // a deal they proposed: only your side's limits can stop it, and acceptOffer clears those first
  const block = how === 'accepted' ? ev.issues.filter(i => i.startsWith('You') || i.startsWith('Your')) : ev.issues;
  if (block.length) return {...ev, issues: block};
  const when = G.phase === 'offseason' ? (G.step === 'draft' ? 'Draft day' : 'Offseason') : `Week ${G.week}`;
  const take = coachTake(give, get);
  const rec = {season: G.season, when, partner, gave: give.map(assetName), got: get.map(assetName), giveIds: give.slice(), getIds: get.slice(), coach: take.line,
    vGive: give.reduce((s, id) => s + assetValue(id), 0), vGet: get.reduce((s, id) => s + assetValue(id), 0)};
  const ch = chemTrade(give, get);
  if (ev.deadOut) { G.dead[G.user] = (G.dead[G.user] || 0) + ev.deadOut; G.madeDead = (G.madeDead || 0) + ev.deadOut; }
  for (const e of ev.ext || []) { const q = G.players[e.id]; if (q) { q.cap = e.apy; q.end = G.season + e.yrs - (G.phase === 'offseason' ? 1 : 0); G.news.unshift(`${q.n} signed an extension as part of the trade: ${e.yrs} yr at $${e.apy}M.`); } }
  for (const id of ev.pRestr || []) { const q = G.players[id], r = restrInfoAny(q); if (q && r) { q.cap = Math.round((q.cap - r.save) * 10) / 10; q.restr = {amt: r.per, left: r.left}; } }
  if ((ev.pRestr || []).length) G.news.unshift(`To fit the trade under the cap, the ${G.teams[partner].nick} restructured ${ev.pRestr.map(id => G.players[id].n).join(' and ')}.`);
  for (const id of give) if (G.players[id]) delete G.players[id].restr;
  for (const id of give) { if (G.players[id]) G.players[id].tm = partner; else { pickById(id).owner = partner; syncDraftSlot(id, partner); } }
  for (const id of get) { if (G.players[id]) { G.players[id].tm = G.user; G.players[id].how = 'Trade'; G.players[id].joined = G.season; } else { pickById(id).owner = G.user; syncDraftSlot(id, G.user); } }
  rec.chem = chemShift(ch.d, ch.why);
  G.trust = G.trust || {};
  const won = rec.vGet / Math.max(.5, rec.vGive);
  if (won > 1.15) G.trust[partner] = Math.max(-3, (G.trust[partner] || 0) - 1);
  else if (won < .9) G.trust[partner] = Math.min(3, (G.trust[partner] || 0) + 1);
  const big = rec.got && rec.got[0] ? rec.got[0] : 'that deal';
  if (won > 1.15) { grudge(partner, won > 1.35 ? -16 : -10, `You fleeced them for ${big}`); if (won > 1.3) trashTalk(partner, 'fleeced'); }
  else if (won < .9) grudge(partner, 7, `You gave them a good deal for ${big}`);
  else grudge(partner, 3, 'A fair trade');
  G.trades.push(rec);
  G.news.unshift(`Trade with ${G.teams[partner].nick}: you get ${rec.got.join(', ')}.`);
  // the crowd's read of it, and the reporters'
  { const out = give.map(id => G.players[id]).filter(Boolean), inn = get.map(id => G.players[id]).filter(Boolean);
    const fav = out.filter(p => p.joined == null || p.joined < G.season - 2).filter(p => p.ovr >= 82), star = inn.filter(p => p.ovr >= 86);
    for (const p of fav) fanShift(-(p.ovr >= 88 ? 7 : 5), `Traded fan favorite ${p.n}`);
    for (const p of star) fanShift(p.ovr >= 90 ? 6 : 4, `Traded for ${p.n}`);
    const big = [...out, ...inn].sort((a, b) => b.ovr - a.ovr)[0];
    if (big && big.ovr >= 85) pressAsk('trade', 0, big.n); }
  mail('Coach', `On the ${G.teams[partner].nick} trade: ${take.line}`);
  G.offers = (G.offers || []).filter(o => ![...o.give, ...o.get].some(id => give.includes(id) || get.includes(id)));
  aiCapFix(partner);
  return {...ev, ok: true};
}
function syncDraftSlot(pickId, owner) { if (G.draft) for (const s of G.draft.order) if (s.pickId === pickId && !s.sel) s.owner = owner; }

// Fill one side from a pool so the other team says yes, overpaying as little as possible.
function fillSide(partner, give, get, pool) {
  let g = give.slice();
  let ev = evalTrade(partner, g, get);
  // the cheapest way to get there: every set of one to three of your pieces, scored on value first, and the one
  // that lands closest to what they need wins (fewer pieces on a near tie). Only those few go through the full check.
  if (ev.ratio < 1) {
    const val = id => assetValue(id, partner) * stanceBoost(partner, id);
    const base = g.map(val), need = ev.need;
    const C = pool.filter(id => !g.includes(id) && !get.includes(id)).map(id => ({id, v: val(id), r: assetValue(id)})).filter(x => x.v > .05).sort((a, b) => b.v - a.v).slice(0, 28);
    const combos = [];
    // the measure is what it costs you in real value, not how they score it
    const add = L => { const sv = stacked([...base, ...L.map(x => x.v)]); if (sv >= need * .995) combos.push({ids: L.map(x => x.id), k: L.reduce((a, x) => a + x.r, 0) * (1 + .03 * (L.length - 1))}); };
    for (let i = 0; i < C.length; i++) { add([C[i]]); for (let j = i + 1; j < C.length; j++) { add([C[i], C[j]]); for (let k = j + 1; k < C.length; k++) add([C[i], C[j], C[k]]); } }
    combos.sort((a, b) => a.k - b.k);
    for (const c of combos.slice(0, 40)) { const e = evalTrade(partner, [...g, ...c.ids], get); if (e.ratio >= 1 && !e.fleece) { g = [...g, ...c.ids]; ev = e; break; } }
    if (ev.ratio < 1) return null;                         // no sensible deal: better none than a giveaway
  }
  for (let step = 0; step < 5 && ev.ratio < 1; step++) {
    const cands = pool.filter(id => !g.includes(id)).map(id => ({id, v: assetValue(id, partner)})).sort((a, b) => a.v - b.v);
    if (!cands.length) break;
    let best = null;
    for (const c of cands) { const e = evalTrade(partner, [...g, c.id], get); if (e.ratio >= 1) { best = c.id; break; } }
    g.push(best || cands[cands.length - 1].id);
    ev = evalTrade(partner, g, get);
  }
  for (let step = 0; step < 2 && ev.issues.some(i => i.includes('will not move')); step++) {
    // the cheapest piece that makes it look right, not the best thing you own
    const fix = pool.filter(id => !g.includes(id) && looksOk(get, [...g, id]).ok).sort((a, b) => assetValue(a, partner) - assetValue(b, partner));
    const c = fix[0] || pool.filter(id => !g.includes(id)).sort((a, b) => assetLook(b) - assetLook(a))[0];
    if (!c) break;
    g.push(c); ev = evalTrade(partner, g, get);
  }
  for (let step = 0; step < 4 && ev.ratio >= 1 && ev.issues.some(i => i.startsWith('You would be')); step++) {
    const short = payroll(G.user) - ev.capGive + ev.capGet - G.cap[G.season];
    const cands = roster(G.user).filter(p => !g.includes(p.id) && p.cap > 1.5 && pool.includes(p.id)).sort((a, b) => playerValue(a) / a.cap - playerValue(b) / b.cap);
    const c = cands.find(p => p.cap >= short) || cands[0];
    if (!c) break;
    g.push(c.id); ev = evalTrade(partner, g, get);
  }
  return ev.ok ? g : null;
}
function userPool(kind, keep) {
  const starters = new Set(Object.values(depth(G.user)).flatMap((L, i) => L.slice(0, STARTERS[POS_ORDER[i]] || 1).map(p => p.id)));
  const picks = G.picks.filter(p => p.owner === G.user).map(p => p.id);
  const pl = roster(G.user).filter(p => p.ovr >= 58 && p.pos !== 'K' && p.pos !== 'P' && !(keep || []).includes(p.id));
  const players = kind === 'picks' ? [] : kind === 'depth' ? pl.filter(p => !starters.has(p.id)).map(p => p.id) : pl.map(p => p.id);
  return kind === 'players' || kind === 'depth' ? players : [...picks, ...players];
}
function balanceTrade(partner, give, get) { return fillSide(partner, give, get, userPool('all', get)); }
// Several ways to get to yes, not just one: picks only, bench players, a mix, and one without the first ask's key piece
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
function askOptions(partner, give, get) {
  const out = [], seen = [];
  const push = g => { if (!g || !g.length || seen.some(x => sameSet(x, g))) return; const ev = evalTrade(partner, g, get); if (ev.ratio < 1 || ev.fleece || ev.issues.length) return; seen.push(g); out.push({give: g, get: get.slice(), ev}); };
  push(fillSide(partner, give, get, userPool('all', get)));
  push(fillSide(partner, give, get, userPool('picks', get)));
  push(fillSide(partner, give, get, userPool('depth', get)));
  push(fillSide(partner, give, get, userPool('players', get)));
  // without the piece the first ask leaned on hardest
  if (out[0]) { const key = out[0].give.filter(id => !give.includes(id)).sort((a, b) => assetValue(b) - assetValue(a))[0]; if (key) push(fillSide(partner, give, get, userPool('all', get).filter(id => id !== key))); }
  const cost = o => o.give.reduce((t, id) => t + assetValue(id), 0) - Math.max(0, winsDelta(G.user, o.get, o.give)) * 2;
  return out.sort((x, y) => cost(x) - cost(y)).slice(0, 4);
}
// The other way round: you put players or picks out there, they say what they would send for them
function theirOffer(partner, give, kind, skip) {
  const d = depth(partner), starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  const picks = G.picks.filter(k => k.owner === partner && livePick(k.id)).map(k => k.id);
  const pl = roster(partner).filter(p => p.ovr >= 62 && p.pos !== 'K' && p.pos !== 'P' && !p.inj && !(p.pos === 'QB' && starters.has(p.id)));
  const pool = (kind === 'picks' ? picks : kind === 'players' ? pl.map(p => p.id) : kind === 'bench' ? pl.filter(p => !starters.has(p.id)).map(p => p.id) : [...picks, ...pl.map(p => p.id)])
    .filter(id => !(skip || []).includes(id)).map(id => ({id, v: assetValue(id, partner)})).sort((a, b) => b.v - a.v);
  // biggest piece they would still say yes to first, then fill around it
  let pkg = [];
  for (const c of pool) {
    if (pkg.length >= 3) break;
    const e = evalTrade(partner, give, [...pkg, c.id]);
    if (e.ratio >= 1 && !e.issues.length) pkg = [...pkg, c.id];
  }
  if (!pkg.length) return null;
  const ev = evalTrade(partner, give, pkg), gv = give.reduce((t, id) => t + assetValue(id), 0), pv = pkg.reduce((t, id) => t + assetValue(id), 0);
  return pv >= gv * .55 ? {give: give.slice(), get: pkg, ev} : null;
}
function offerOptions(partner, give) {
  const out = [], seen = [];
  const push = o => { if (!o || seen.some(x => sameSet(x, o.get))) return; seen.push(o.get); out.push(o); };
  push(theirOffer(partner, give, 'any'));
  push(theirOffer(partner, give, 'picks'));
  push(theirOffer(partner, give, 'players'));
  push(theirOffer(partner, give, 'bench'));
  if (out[0]) push(theirOffer(partner, give, 'any', [out[0].get.slice().sort((a, b) => assetValue(b) - assetValue(a))[0]]));
  const worth = o => o.get.reduce((t, id) => t + assetValue(id), 0);
  return out.sort((x, y) => worth(y) - worth(x)).slice(0, 4);
}
// ---------- trade talks ----------
// A phone call with their GM. You open with an offer, then keep talking: ask what it takes, sweeten it, ask for more,
// bluff, pitch the fit, or call it your final offer. Every GM reacts a little differently. Pushing too hard costs
// patience, and at zero they hang up until the next trade window.
const TALK = {
  yes: ['You have got a deal.', 'Done. Send the paperwork over.', 'We can live with that. Deal.', 'That works for us. Shake on it?', 'Yeah, we will do that.'],
  eager: ['Deal! Before you change your mind.', 'Yes. Absolutely yes.', 'Wow. Okay. Deal.', 'We accept. Quickly.'],
  nibble: ['Almost. One more piece and we are there.', 'That is fair, but we want a little something for our trouble.', 'Close. Throw in one small thing.', 'We can get there. We just need a touch more.'],
  counter: ['Not quite. Here is what gets it done.', 'Close. Meet us here.', 'We like where your head is at, but not at that price.', 'Cannot do that one. How about this instead?'],
  close: ['We are close. Find a little more.', 'Not there yet, but we are listening.', 'Nudge it a bit and we can talk.'],
  far: ['That is not close.', 'We are a long way apart.', 'You will need a lot more than that.'],
  laugh: ['Is this a joke?', 'Ha. No.', 'Our whole front office just laughed out loud.', 'Did you dial the wrong team?'],
  fleece: ['Nice try. We are not giving that away.', 'Do you think we were born yesterday?', 'We know what that is worth.'],
  done: ['We are done talking for now. Call us next window.', 'Lose our number until the next window.', 'That is enough for today.'],
  ask: ['For that, we would want this.', 'Here is what it would take.', 'Put this together and we have a deal.'],
  noask: ['Honestly, nothing you have gets that done.', 'We do not see a deal there.'],
  bluffWin: ['Who? ...Fine. We would rather he come here.', 'Okay, you have our attention.', 'We do not want to lose him to them. Let us talk.'],
  bluffLose: ['Then go call them.', 'Sure they are. Nice try.', 'Good luck with that.'],
  fitWin: ['You are not wrong. We could use him.', 'Fair point. He fills a hole for us.', 'That does help us.'],
  fitLose: ['We are set there.', 'We do not need that.', 'That is not a need for us.'],
  finalWin: ['Fine. You win. Deal.', 'Okay. We will take it.', 'Alright, alright. Deal.'],
  finalLose: ['Then we are done here.', 'Then it is a no.', 'Final? Then we pass.'],
  middleWin: ['Fine. Middle it is. Deal.', 'Okay, we can meet you there.', 'Split the difference? Done.'],
  middleTry: ['Here is our middle.', 'Meet us here and it is done.', 'Halfway looks like this.'],
  walkWin: ['Wait. Okay, we will do it.', 'Hold on. Fine, deal.', 'Do not hang up. Deal.'],
  walkLose: ['Then walk.', 'Door is that way.', 'Suit yourself.'],
  alts: ['We would move one of these instead.', 'Not him. But we would talk about these guys.', 'He is off the table. Try one of these.'],
  noalts: ['We are not moving anyone else there.', 'Nobody else at that spot is available.'],
  workFrom: ['Okay. What are you thinking?', 'Go ahead.', 'We are listening.'],
  squeezeWin: ['Fine, throw it in. Deal.', 'Greedy. But okay.', 'Sure. Now we are done.'],
  squeezeLose: ['Do not push it. The deal stands as is.', 'No. Take it or leave it.', 'Nope. Original deal or nothing.'],
};
const say = k => TALK[k][Math.floor(Math.random() * TALK[k].length)];
// A point that lands still has to be followed by where the deal stands
const andYet = r => r.kind === 'laugh' ? 'But you are still way off.' : r.line;
const talkKey = () => `${G.season}-${G.phase}-${G.step || ''}`;
function talkWith(partner) {
  G.talks = G.talks || {};
  let T = G.talks[partner];
  if (!T || T.key !== talkKey()) T = G.talks[partner] = {key: talkKey(), patience: 3, log: [], deal: null, boost: 0, used: {}};
  T.used = T.used || {}; T.boost = T.boost || 0;
  if (T.firm == null) T.firm = 1 + openingAnchor(partner);
  return T;
}
// Every GM opens above fair value. Gamblers ask a little more than fair, hard bargainers a lot more,
// and a contender at the deadline is in a hurry. The bar comes down as you keep talking.
function temperament(partner) {
  const r = gmOf(partner).risk;
  return r > .66 ? {name: 'Gambler', note: 'moves fast and bites on a good story'} : r < .33 ? {name: 'Hard bargainer', note: 'starts high and makes you earn every point'} : {name: 'Fair dealer', note: 'starts a little high, meets you if you are reasonable'};
}
function openingAnchor(partner) {
  const gm = gmOf(partner), sit = situation(partner);
  let a = .06 + .14 * (1 - gm.risk);
  if (G.phase === 'deadline' && sit.status === 'Contender') a -= .03;
  return Math.round(clamp(a, .04, .2) * 100) / 100;
}
// Their reasons, in plain words: how they value each side, what moves their price, and where their bar is
// What they actually need to say yes: fair value, or for a deal they offered you, what they asked for
function talkBar(partner, give, get) {
  const T = talkWith(partner), ev = evalTrade(partner, give, get);
  return ev.standing ? Math.min(ev.need, ev.vIn * (1 + T.boost)) : ev.need;
}
function talkWhy(partner, give, get) {
  const T = talkWith(partner), ev = evalTrade(partner, give, get), nick = G.teams[partner].nick, out = [];
  const fmt = v => v < 20 ? v.toFixed(1) : String(Math.round(v)), vin = fmt(ev.vIn * (1 + T.boost)), need = fmt(talkBar(partner, give, get)), vout = fmt(ev.vOut);
  if (ev.standing) out.push(`That is the deal we offered you, and we stand by it.`);
  else out.push(`To us, what we give up is worth ${vout}. Your side is worth ${vin}. We need about ${need} to do it.`);
  const team = st => ['Role', 'Scouting', 'GM style', 'Age taste', 'Situation', 'Deadline push', 'Fit', 'Our guy', 'Franchise QB', 'Cap room', 'Rental', 'Control', 'Scarcity', 'Next year cap', 'Injury need', 'Risk', 'Win leverage', 'Timeline', 'Depth glut', 'Deadline clock', 'Scheme'].includes(st.k) && st.m != null && Math.abs(st.m - 1) >= .04;
  const top = ids => ids.filter(id => G.players[id]).map(id => G.players[id]).sort((a, b) => playerValue(b, partner) - playerValue(a, partner))[0];
  const key = (p, mine) => {
    if (!p) return;
    const st = valueParts(p, partner).steps.filter(team).sort((a, b) => Math.abs(Math.log(b.m)) - Math.abs(Math.log(a.m))).slice(0, 2);
    for (const x of st) out.push(`${mine ? 'On ' : 'On our '}${p.n}: ${x.note.replace(/: ×[\d.]+$/, '').replace(/\.$/, '')}. ${x.m > 1 ? 'Worth more' : 'Worth less'} to us.`);
  };
  key(top(get), false); key(top(give), true);
  const picks = give.filter(id => !G.players[id]);
  if (picks.length) { const sit = situation(partner); out.push(sit.status === 'Rebuilding' || sit.status === 'Seller' ? 'Picks are exactly what a team like ours wants.' : sit.status === 'Contender' ? 'Picks do not help us win this year, so they count for less.' : 'Picks are fine, but we would rather help now.'); }
  if (ev.spotCost > .1) out.push(`We would have to cut someone to fit ${plu(give.filter(id => G.players[id]).length, 'player')}. That costs us too.`);
  if (ev.trust < 0) out.push('We remember the last deal with you. We want a little more this time.');
  else if (ev.trust > 0) out.push('You have been fair with us before. That helps.');
  ev.issues.filter(i => !i.startsWith('Both')).forEach(i => out.push(i));
  return out;
}
// How their GM sees the deal on the table right now, with what you have talked them into.
function talkEval(partner, give, get) {
  const T = talkWith(partner), ev = evalTrade(partner, give, get);
  const ratio = ev.ratio * (1 + T.boost);
  // your own cap or roster count is not their problem: the same one-tap fix the trade screen offers settles it
  let blocking = ev.issues.filter(i => !i.startsWith('Both'));
  const mine = i => i.startsWith('You') || i.startsWith('Your');
  let plan = null;
  if (blocking.length && blocking.every(mine)) { plan = acceptPlan(give, get); if (plan.ok) blocking = []; else plan = null; }
  return {ev, ratio, blocking, plan, ok: ratio >= 1 && !blocking.length && !ev.fleece};
}
// Their answer to the deal on the table. Only lowballs and greed cost patience.
function nibble(partner, give, get, target) {
  // the smallest piece from your side that lifts the deal over their bar
  const T = talkWith(partner);
  const pool = userPool('all', get).filter(id => !give.includes(id)).map(id => ({id, v: assetValue(id, partner)})).filter(x => x.v >= .3).sort((a, b) => a.v - b.v);
  return pool.find(x => { const e = talkEval(partner, [...give, x.id], get); return e.ok && e.ratio >= target; });
}
// a counter that sends you salary so their side fits, as long as the deal still works for both of you
function capCounter(partner, give, get) {
  const back = salaryBackSet(partner, give, get); if (!back) return null;
  const g2 = [...get, ...back], e = talkEval(partner, give, g2);
  if (!(e.ratio >= .97 && !e.blocking.length && !e.ev.fleece)) return null;
  return {get: g2, n: back.length, names: back.map(id => G.players[id].n).join(' and '), cap: back.reduce((a, id) => a + G.players[id].cap, 0)};
}
function talkRespond(partner, free) {
  const T = talkWith(partner), {give, get} = T.deal, E2 = talkEval(partner, give, get);
  const cost = n => { if (!free) T.patience -= n; };
  let r;
  const why = talkWhy(partner, give, get);
  // a deal that works for them gets a yes, as is: the trade screen said they would take it, so they do.
  // Haggling is yours to do; they never hold out for more on a fair deal.
  if (E2.ok && E2.ratio >= T.firm + .3) r = {kind: 'yes', line: say('eager'), why: ['That is more than we hoped for.', ...why]};
  else if (E2.ok) r = {kind: 'yes', line: say('yes'), why};
  else if (E2.ratio >= .9 && E2.blocking.length && E2.blocking.every(i => i.includes('would be over the cap') && !i.startsWith('You')) && !E2.ev.fleece && capCounter(partner, give, get)) {
    const c = capCounter(partner, give, get);
    r = {kind: 'counter', line: `Our cap is the problem, not the deal. Take ${c.names} back and we can do it.`, counters: [{label: 'Their cap fix', give: give.slice(), get: c.get}], why: [`${c.names} ${c.n > 1 ? 'carry' : 'carries'} $${c.cap.toFixed(1)}M, enough to get the ${G.teams[partner].nick} under the cap.`, ...why]};
  }
  else if (E2.ratio >= 1 && E2.blocking.length && !E2.ev.fleece) r = {kind: 'issue', line: `We would do it, but the league will not. ${E2.blocking[0]}`, why};
  else if (E2.ev.fleece) { cost(1); r = {kind: 'laugh', line: say('fleece'), why: ['We know what we are giving up, and that deal is too good for you.', ...why]}; }
  else if (E2.ratio < .55) { cost(1); r = {kind: 'laugh', line: say('laugh'), why: [`You are offering about ${Math.round(E2.ratio * 100)}% of what we need.`, ...why]}; }
  else if (E2.ratio >= .85) { const c = counterTrade(partner, give, get); r = c ? {kind: 'counter', line: say('counter'), counters: c, why} : {kind: 'close', line: say('close'), why}; }
  else r = {kind: 'close', line: say('far'), why: [`You are offering about ${Math.round(E2.ratio * 100)}% of what we need.`, ...why]};
  if (r && r.kind === 'yes' && E2.plan && (E2.plan.cuts.length || (E2.plan.restr || []).length || E2.plan.fill)) {
    const steps = [...(E2.plan.restr || []).map(x => `restructure ${G.players[x.id].n}`), ...E2.plan.cuts.map(id => `release ${G.players[id].n}`), ...(E2.plan.fill ? [`sign ${E2.plan.fill} minimum player${E2.plan.fill !== 1 ? 's' : ''}`] : [])];
    r.why = [`To fit it under your cap and roster limits you would ${steps.join(', ')}. That happens when you shake on it.`, ...(r.why || [])];
  }
  if (r && r.kind === 'yes' && (E2.ev.pRestr || []).length) r.why = [`We are tight on the cap, so we will restructure ${E2.ev.pRestr.map(id => G.players[id].n).join(' and ')} to make room.`, ...(r.why || [])];
  // every exchange brings their bar down a little
  T.firm = Math.max(1, T.firm - .03);
  return r;
}
function talkReply(partner, r) {
  const T = talkWith(partner);
  if (r.kind !== 'yes' && T.patience <= 0) { r.line += ' ' + say('done'); r.done = true; r.kind = r.kind === 'yes' ? 'yes' : 'done'; }
  if (r.kind === 'yes') { r.give = T.deal.give.slice(); r.get = T.deal.get.slice(); }
  T.log.push({me: false, ...r});
  return r;
}
function hungUp(T) { if (T.patience > 0) return null; const r = {kind: 'done', line: say('done'), done: true}; T.log.push({me: false, ...r}); return r; }
// Open the call with an offer
function proposeTrade(partner, give, get) {
  const T = talkWith(partner);
  T.deal = {give: give.slice(), get: get.slice()}; T.boost = 0; T.used = {};
  T.log.push({me: true, give: give.slice(), get: get.slice()});
  // even a GM who hung up on you earlier this week takes a deal that works for him
  if (!talkEval(partner, give, get).ok) { const h = hungUp(T); if (h) return h; }
  return talkReply(partner, talkRespond(partner));
}
// Everything you can say once the call is going
const TALK_MOVES = {ask: 'What would it take?', add: 'Sweeten it', more: 'Ask for more', remove: 'Take something off', drop: 'Leave something out', middle: 'Meet me in the middle', alt: 'Who else would you move?', walk: 'I am walking away', work: 'Let us work from your number', swap: 'What about him instead?', bluff: 'Another team is interested', fit: 'He fills a need for you', final: 'That is my final offer', squeeze: 'Throw in a little more?'};
function talkMove(partner, move, arg) {
  const T = talkWith(partner);
  if (!T.deal) return null;
  const gm = gmOf(partner), d = T.deal;
  const me = {me: true, move, line: TALK_MOVES[move]};
  if (move === 'add' || move === 'more') {
    const into = move === 'add' ? d.give : d.get;
    if (!arg || into.includes(arg)) return null;
    into.push(arg);
    me.line = `${move === 'add' ? 'I can add' : 'I would need'} ${assetName(arg)}.`;
  }
  if (move === 'remove' || move === 'drop') {
    const from = move === 'remove' ? d.give : d.get;
    if (!arg || !from.includes(arg) || (move === 'drop' && from.length < 2) || (move === 'remove' && from.length < 2)) return null;
    from.splice(from.indexOf(arg), 1);
    me.line = move === 'remove' ? `Take ${assetName(arg)} off my side.` : `Leave ${assetName(arg)} out of it.`;
  }
  if (move === 'swap') {
    if (!arg || !G.players[arg] || G.players[arg].tm !== partner) return null;
    d.get = [arg];
    me.line = `What about ${assetName(arg)} instead?`;
  }
  if (move === 'work') {
    const c = (T.log.slice().reverse().find(m => !m.me && m.counters) || {}).counters;
    const x = c && c[+arg || 0];
    if (!x) return null;
    d.give = x.give.slice(); d.get = x.get.slice();
  }
  T.log.push(me);
  const h = hungUp(T); if (h) return h;
  if (move === 'add' || move === 'more' || move === 'remove' || move === 'drop' || move === 'swap') return talkReply(partner, talkRespond(partner));
  if (move === 'work') return talkReply(partner, {kind: 'close', line: say('workFrom')});
  if (move === 'alt') {
    // other players at the same spots that they would actually move
    const want = d.get.map(id => G.players[id]).filter(Boolean), posSet = new Set(want.map(q => q.pos));
    const top = want.length ? Math.max(...want.map(q => q.ovr)) : 99;
    const st = new Set(POS_ORDER.flatMap(pos => depth(partner)[pos].slice(0, STARTERS[pos]).map(q => q.id)));
    const alts = roster(partner).filter(q => posSet.has(q.pos) && !d.get.includes(q.id) && q.ovr >= 65 && (!st.has(q.id) || q.ovr < top)).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map(q => q.id);
    return talkReply(partner, alts.length ? {kind: 'alts', line: say('alts'), alts} : {kind: 'close', line: say('noalts')});
  }
  if (move === 'ask') {
    const g = balanceTrade(partner, d.give, d.get);
    return talkReply(partner, g ? {kind: 'counter', line: say('ask'), counters: [{label: 'Their ask', give: g, get: d.get.slice()}]} : {kind: 'close', line: say('noask')});
  }
  T.used[move] = 1;
  if (move === 'bluff') {
    // Gamblers bite more often; careful GMs call your bluff
    if (rand() < .3 + .35 * gm.risk) { T.boost += .07; T.firm = Math.max(1, T.firm - .04); const r = talkRespond(partner, true); r.line = say('bluffWin') + ' ' + andYet(r); r.why = [`They believed you: your side now looks about 7% better to them.`, ...(r.why || [])]; return talkReply(partner, r); }
    T.patience -= 1; const r = talkRespond(partner, true); r.line = say('bluffLose') + (r.kind === 'yes' ? ' But the deal still stands.' : ''); r.why = [`${temperament(partner).name}s call bluffs. That cost you patience.`, ...(r.why || [])]; return talkReply(partner, r);
  }
  if (move === 'fit') {
    const fills = d.give.some(id => G.players[id] && needBoost(partner, G.players[id]) > 1);
    const r = talkRespond(partner, true);
    if (fills) { T.boost += .05; const r2 = talkRespond(partner, true); r2.line = say('fitWin') + ' ' + andYet(r2); r2.why = ['Your player fills a real hole for them, so your side counts for about 5% more.', ...(r2.why || [])]; return talkReply(partner, r2); }
    r.line = say('fitLose') + (r.kind === 'yes' ? ' The deal still stands, though.' : ''); r.why = ['Nobody you are sending would start for them.', ...(r.why || [])]; return talkReply(partner, r);
  }
  if (move === 'final') {
    const {ratio} = talkEval(partner, d.give, d.get);
    if (ratio >= .9 && rand() < (ratio - .85) / .15) { T.boost = Math.max(T.boost, 1 / Math.max(.01, talkEval(partner, d.give, d.get).ev.ratio) - 1 + .001); return talkReply(partner, {kind: 'yes', line: say('finalWin')}); }
    T.patience -= 2; return talkReply(partner, {kind: 'close', line: say('finalLose'), final: true});
  }
  if (move === 'middle') {
    const {ratio} = talkEval(partner, d.give, d.get);
    if (ratio >= .88 && rand() < .55 + gm.risk * .2) { T.boost = Math.max(T.boost, 1 / Math.max(.01, talkEval(partner, d.give, d.get).ev.ratio) - 1 + .001); return talkReply(partner, {kind: 'yes', line: say('middleWin')}); }
    // otherwise they name a middle: the smallest single piece from your side that gets it done
    const pool = userPool('all', d.get).filter(id => !d.give.includes(id)).map(id => ({id, v: assetValue(id, partner)})).sort((a, b) => a.v - b.v);
    const one = pool.find(x => talkEval(partner, [...d.give, x.id], d.get).ok);
    if (one) return talkReply(partner, {kind: 'counter', line: say('middleTry'), counters: [{label: 'Their middle', give: [...d.give, one.id], get: d.get.slice()}]});
    T.patience -= 1; return talkReply(partner, {kind: 'close', line: say('far')});
  }
  if (move === 'walk') {
    const {ratio} = talkEval(partner, d.give, d.get);
    if (ratio >= .92 && rand() < .5) { T.boost = Math.max(T.boost, 1 / Math.max(.01, talkEval(partner, d.give, d.get).ev.ratio) - 1 + .001); return talkReply(partner, {kind: 'yes', line: say('walkWin')}); }
    T.patience -= 1; return talkReply(partner, {kind: 'close', line: say('walkLose')});
  }
  if (move === 'squeeze') {
    // Ask them to add their cheapest asset to a deal they already said yes to
    const theirs = [...roster(partner).filter(p => p.pos !== 'K' && p.pos !== 'P').map(p => p.id), ...G.picks.filter(k => k.owner === partner).map(k => k.id)]
      .filter(id => !d.get.includes(id)).map(id => ({id, v: assetValue(id, partner)})).sort((a, b) => a.v - b.v);
    const x = theirs.find(o => o.v >= .5) || theirs[0];
    if (x && talkEval(partner, d.give, [...d.get, x.id]).ok) { d.get.push(x.id); return talkReply(partner, {kind: 'yes', line: `${say('squeezeWin')} You get ${assetName(x.id)} too.`}); }
    T.patience -= 1; return talkReply(partner, {kind: 'yes', line: say('squeezeLose')});
  }
  return null;
}
// What you could add to sweeten it, and what you could ask for: cheapest first for them to say yes
function talkAssets(partner, side) {
  const T = talkWith(partner), d = T.deal || {give: [], get: []};
  if (side === 'add') {
    // every pick you own, plus your 8 cheapest useful players, cheapest first
    const L = userPool('all').filter(id => !d.give.includes(id)).map(id => ({id, v: assetValue(id, partner), pick: !G.players[id]})).filter(x => x.v >= 1).sort((a, b) => a.v - b.v);
    return [...L.filter(x => x.pick), ...L.filter(x => !x.pick).slice(0, 8)].sort((a, b) => a.v - b.v);
  }
  return [...roster(partner).filter(p => p.pos !== 'K' && p.pos !== 'P' && p.ovr >= 60).map(p => p.id), ...G.picks.filter(k => k.owner === partner).map(k => k.id)]
    .filter(id => !d.get.includes(id)).map(id => ({id, v: assetValue(id, partner)})).filter(x => x.v >= 1).sort((a, b) => a.v - b.v).slice(0, 8);
}
// Packages you could send for one of their players
function findPackages(pid) {
  const p = G.players[pid];
  if (!p || p.tm === G.user || !G.teams[p.tm]) return [];
  const out = [], seen = new Set();
  for (const [kind, label] of [['picks', 'Picks only'], ['depth', 'Backups only'], ['all', 'Best mix']]) {
    const g = fillSide(p.tm, [], [pid], userPool(kind));
    if (!g) continue;
    const key = g.slice().sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({label, partner: p.tm, give: g, get: [pid], ev: evalTrade(p.tm, g, [pid])});
  }
  // never pass off a giveaway as a deal: a package that pays far more than they asked for is dropped,
  // unless it is the only way to get him at all
  const sane = out.filter(x => x.ev.ratio <= 1.35 || x.ev.fair >= .8);
  return sane.length ? sane : out.sort((a, b) => a.ev.ratio - b.ev.ratio).slice(0, 1);
}
// A team builds an offer for one of your players from its own assets
// want: 'picks', 'players' or 'any'; pos narrows the players you will take
function buildPackage(t, pid, loose, kind, pos) {
  const want = assetValue(pid);
  const d = depth(t);
  const starterIds = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  const picks = G.picks.filter(k => k.owner === t).map(k => ({id: k.id, v: assetValue(k.id)})).sort((a, b) => b.v - a.v);
  const forPlayers = kind === 'players';
  const players = roster(t).filter(p => p.ovr >= (forPlayers ? 65 : 62) && p.pos !== 'K' && p.pos !== 'P' && !p.inj
    && (forPlayers ? (!pos || pos === 'ANY' || p.pos === pos) && !(p.pos === 'QB' && starterIds.has(p.id)) : !starterIds.has(p.id)))
    .map(p => ({id: p.id, v: assetValue(p.id)})).sort((a, b) => b.v - a.v);
  // Real teams pay mostly in picks: 95% of trades include picks, only 5% are player-for-player.
  const tryPool = pool => {
    const pkg = []; let sum = 0;
    for (const c of pool) {
      if (sum >= want * .92 || pkg.length >= 3) break;
      if (sum + c.v <= want * 1.08 || (pkg.length === 2 && sum + c.v <= want * 1.3)) { pkg.push(c.id); sum += c.v; }
    }
    return sum >= want * (loose ? .75 : .85) ? pkg : null;
  };
  // 'any' tries picks, then picks with backups, then players who start for them
  const starters = kind === 'picks' || forPlayers ? [] : roster(t).filter(p => p.ovr >= 65 && starterIds.has(p.id) && p.pos !== 'QB' && p.pos !== 'K' && p.pos !== 'P' && !p.inj).map(p => ({id: p.id, v: assetValue(p.id)})).sort((a, b) => b.v - a.v);
  const pools = kind === 'picks' ? [picks] : forPlayers ? [players] : [picks, [...picks, ...players].sort((a, b) => b.v - a.v), [...players, ...starters].sort((a, b) => b.v - a.v)];
  for (const pool of pools) {
    const pkg = tryPool(pool);
    if (!pkg || !pkg.length) continue;
    const ev = evalTrade(t, [pid], pkg);
    if (!ev.issues.length && !ev.badLook && ev.ratio >= (loose ? .9 : .95)) return pkg;
  }
  return null;
}
// Offers other teams send you
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// What an offer does to your team this season, and whether it is one worth showing you at all.
// Teams do not call to take a starter for picks unless you are selling, or unless they really pay.
function offerSense(give, get, fair) {
  if (fair < .95) return {ok: false};
  if (fair >= 1.15 || rebuilding(G.user) || stanceOf() === 'sell') return {ok: true};   // a seller wants exactly these calls
  // a starter is the usual target: check what losing him costs you before you ever see the offer
  const gone = give.some(id => G.players[id] && depth(G.user)[G.players[id].pos].slice(0, STARTERS[G.players[id].pos]).some(p => p.id === id));
  return {ok: !gone || winsDelta(G.user, get, give) >= -.25};
}
// Teams remember what they already offered: the same call does not come back every week, and a no sticks for a while
const offerKey = (t, ids) => t + ':' + ids.slice().sort().join(',');
function offerFresh(t, ids) {
  const m = (G.offerSeen || {})[offerKey(t, ids)];
  if (!m) return true;
  const tick = G.offerTick || 0;
  return m.no ? tick - m.at >= 8 : tick - m.at >= 3;
}
// the same player of yours is not the subject of a call week after week, whoever is calling
function playerFresh(id) { const t = (G.offerAbout || {})[id]; return t == null || (G.offerTick || 0) - t >= 3; }
function noteDecline(o) { G.offerSeen = G.offerSeen || {}; G.offerSeen[offerKey(o.from, o.kind === 'sell' ? o.get : o.give)] = {at: G.offerTick || 0, no: 1}; }
function genOffers(n, minimum) {
  n = n || 3; minimum = minimum == null ? 1 : minimum;
  const st0 = stanceOf() && (G.phase === 'season' || G.phase === 'deadline') ? stanceOf() : null;
  const offers = st0 === 'sell' || st0 === 'buy' ? stanceOffers(st0, 5) : [];
  if (offers.length >= 3) return offers;                 // the market you asked for, not the usual mix
  n = Math.max(n, offers.length + 1);
  const used = new Set(offers.flatMap(o => [...o.give, ...o.get]));
  const mine = roster(G.user).filter(p => p.ovr >= 70 && !p.inj && p.pos !== 'K' && p.pos !== 'P');
  for (const t of shuffle(teamList().filter(x => x !== G.user))) {
    if (offers.length >= n) break;
    const rb = rebuilding(t), st = stanceOf();
    if (st === 'sell' && rb) continue;                       // a seller hears from contenders, not other sellers
    if (rb && st !== 'sell' && rand() < (st === 'buy' ? 1 : .5)) {
      // a rebuilding team shops a veteran you could use
      const vet = roster(t).filter(p => ageAdj(p) >= 27 && p.ovr >= 76 && !p.inj && p.pos !== 'K' && p.pos !== 'P' && needBoost(G.user, p) > 1).sort((a, b) => b.ovr - a.ovr)[0];
      if (vet) {
        // like real sellers, ask for picks first and players only if picks will not do it
        const ask = fillSide(t, [], [vet.id], userPool('picks')) || fillSide(t, [], [vet.id], userPool('all'));
        if (ask) for (let k = 0; k < 2 && evalTrade(t, ask, [vet.id]).fair > 1.4; k++) {
          const extra = userPool('all', [vet.id]).filter(id => !ask.includes(id)).map(id => ({id, v: assetValue(id)})).sort((a, b) => a.v - b.v).find(x => x.v >= 2);
          if (extra) ask.push(extra.id);
        }
        const fv = ask ? evalTrade(t, ask, [vet.id]).fair : 0;
        if (ask && ask.length <= 3 && offerFresh(t, [vet.id]) && !ask.some(id => used.has(id)) && fv <= 1.35 && fv >= .93 && winsDelta(G.user, [vet.id], ask) >= .15) {
          ask.forEach(id => used.add(id));
          offers.push({id: 'o' + G.week + t + vet.id, from: t, kind: 'sell', give: ask, get: [vet.id], msg: `The ${G.teams[t].nick} are rebuilding and will move ${endName(vet.n)}`});
          continue;
        }
      }
    }
    const d0 = st ? depth(G.user) : null, startsForYou = p => d0 && d0[p.pos].slice(0, STARTERS[p.pos]).includes(p);
    const targets = mine.filter(p => !used.has(p.id) && offerFresh(t, [p.id]) && playerFresh(p.id) && needBoost(t, p) > 1 && (!rb || ageAdj(p) <= 26)
      && !(st === 'buy' && startsForYou(p)))                // a buyer is not selling his starters
      .sort((a, b) => st === 'sell' ? ((ageAdj(b) >= 28 || b.end === G.season) - (ageAdj(a) >= 28 || a.end === G.season)) || assetValue(b.id, t) - assetValue(a.id, t) : assetValue(b.id, t) - assetValue(a.id, t));
    const tgt = targets[Math.min(targets.length - 1, st === 'sell' ? rint(0, 1) : rint(0, 2))];
    if (!tgt) continue;
    const pkg = (st === 'sell' && (buildPackage(t, tgt.id, false, 'picks') || buildPackage(t, tgt.id, true, 'picks'))) || buildPackage(t, tgt.id);
    if (!pkg || !offerSense([tgt.id], pkg, evalTrade(t, [tgt.id], pkg).fair).ok) continue;
    used.add(tgt.id);
    offers.push({id: 'o' + G.week + t + tgt.id, from: t, kind: 'want', give: [tgt.id], get: pkg, msg: `The ${G.teams[t].nick} want ${tgt.n} to fill their ${tgt.pos} spot.`});
  }
  // second pass: looser terms so you always hear from a few teams
  for (const t of shuffle(teamList().filter(x => x !== G.user && !offers.some(o => o.from === x)))) {
    if (offers.length >= minimum) break;
    const tgt = mine.filter(p => !used.has(p.id) && offerFresh(t, [p.id]) && playerFresh(p.id) && needBoost(t, p) >= 1).sort((a, b) => assetValue(b.id, t) - assetValue(a.id, t))[rint(0, 3)];
    if (!tgt) continue;
    const pkg = buildPackage(t, tgt.id, true);
    if (!pkg || !offerSense([tgt.id], pkg, evalTrade(t, [tgt.id], pkg).fair).ok) continue;
    used.add(tgt.id);
    offers.push({id: 'o' + G.week + (G.step || '') + t + tgt.id, from: t, kind: 'want', give: [tgt.id], get: pkg, msg: `The ${G.teams[t].nick} called about ${tgt.n.replace(/\.$/, "")}.`});
  }
  // still nobody: go through every team and your best players in turn, so you always hear from someone
  if (offers.length < minimum) {
    const best = mine.filter(p => !used.has(p.id) && playerFresh(p.id)).sort((a, b) => assetValue(b.id, G.user) - assetValue(a.id, G.user)).slice(0, 10);
    outer: for (const t of shuffle(teamList().filter(x => x !== G.user && !offers.some(o => o.from === x)))) for (const tgt of best) {
      if (used.has(tgt.id) || needBoost(t, tgt) < 1 || !offerFresh(t, [tgt.id])) continue;
      const pkg = buildPackage(t, tgt.id, true);
      if (!pkg || !offerSense([tgt.id], pkg, evalTrade(t, [tgt.id], pkg).fair).ok) continue;
      used.add(tgt.id);
      offers.push({id: 'o' + G.week + (G.step || '') + t + tgt.id, from: t, kind: 'want', give: [tgt.id], get: pkg, msg: `The ${G.teams[t].nick} called about ${tgt.n.replace(/\.$/, "")}.`});
      if (offers.length >= minimum) break outer;
    }
  }
  // at most one offer that makes you worse this season: a seller hears from buyers, but not all day
  let costly = 0;
  const keep = offers.filter(o => o.kind !== 'want' || stanceOf() === 'sell' || winsDelta(G.user, o.get, o.give) >= -.25 || ++costly <= 1);
  // best for you first
  return keep.sort((a, b) => evalTrade(b.from, b.give, b.get).fair - evalTrade(a.from, a.give, a.get).fair);
}
function markOffers() {
  G.offerTick = (G.offerTick || 0) + 1; G.offerSeen = G.offerSeen || {};
  G.offerAbout = G.offerAbout || {};
  for (const o of G.offers) { const k = offerKey(o.from, o.kind === 'sell' ? o.get : o.give); if (!(G.offerSeen[k] && G.offerSeen[k].no)) G.offerSeen[k] = {at: G.offerTick}; if (o.kind !== 'sell') for (const id of o.give) if (G.players[id]) G.offerAbout[id] = G.offerTick; }
  return G.offers;
}
function refreshOffers() { if (G.rules && G.rules.noTrades) { G.offers = []; return markOffers(); } G.offers = [...blockOffers(), ...genOffers(3, 1)]; return markOffers(); }
// ---------- your trade block ----------
// Put players on the block, say what you want back, and teams send offers for them into your inbox.
function blockOf() {
  G.block = G.block || {ids: [], want: 'any', pos: 'ANY'};
  G.block.ids = G.block.ids.filter(id => G.players[id] && G.players[id].tm === G.user);
  return G.block;
}
// When nobody bites, say why in plain words
function whyNoMarket(pid, kind, pos) {
  const p = G.players[pid]; if (!p) return '';
  const POS = {QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end', OT: 'tackle', IOL: 'guard or center', EDGE: 'pass rusher', DT: 'defensive tackle', LB: 'linebacker', CB: 'cornerback', S: 'safety', K: 'kicker', P: 'punter'};
  if (!teamList().some(t => t !== G.user && needBoost(t, p) >= 1)) return `No team needs a ${POS[p.pos] || p.pos} right now.`;
  if (p.end > G.season && p.cap > market(p) * 1.4) return `His contract scares teams off: ${p.cap.toFixed(1)}M a year through ${p.end}.`;
  if (ageAdj(p) >= 31) return 'Teams think his best years are behind him.';
  if (p.ovr < 70) return 'Teams see him as a backup.';
  if (kind === 'picks') return 'Teams would have to send salary back. Try asking for players, or either.';
  if (kind === 'players' && pos && pos !== 'ANY') return `Nobody has a ${POS[pos] || pos} they would move for him. Try any position.`;
  return 'Nobody will pay what he is worth to you right now.';
}
// During the season, unsigned players take short, cheap deals: the rest of this season at about half their offseason ask
// late in the summer (camp, cutdown) the leftovers still cost more than in October
function midseasonPrice(p) { return Math.max(1.1, Math.round(askOf(p) * (G.phase === 'offseason' ? .7 : .5) * 10) / 10); }
function signMidseason(id) {
  const p = G.players[id];
  if (!p || p.tm !== 'FA') return {ok: false, msg: 'He already signed somewhere.'};
  if (G.phase === 'offseason' && (G.step === 'resign' || G.step === 'fa')) return {ok: false, msg: 'He is waiting for free agency. Make him an offer there.'};
  const price = midseasonPrice(p);
  if (price > capSpace(G.user) + .001) return {ok: false, msg: `Not enough cap space: he wants ${price.toFixed(1)}M and you have ${capSpace(G.user).toFixed(1)}M.`};
  p.tm = G.user; p.cap = price; p.end = G.season; p.how = 'Free agent'; p.inj = false;
  G.news.unshift(`Signed ${p.n} (${p.pos} ${p.ovr}) ${G.phase === 'offseason' ? 'to a one-year deal' : 'for the rest of the season'}.`);
  return {ok: true, price};
}
function toggleBlock(id) { const B = blockOf(), i = B.ids.indexOf(id); if (i >= 0) B.ids.splice(i, 1); else if (G.players[id] && G.players[id].tm === G.user) B.ids.push(id); return B.ids.includes(id); }
function setBlockWant(want, pos) { const B = blockOf(); if (want) B.want = want; if (pos) B.pos = pos; return B; }
// Offers for one player the moment you put him on the block
function blockOffersFor(pid) {
  const p = G.players[pid]; if (!p) return [];
  return shopPlayer(pid, blockOf().want).slice(0, 3).map(x => ({id: `b${G.season}${G.phase}${G.step || ''}${x.partner}${pid}`, from: x.partner, kind: 'block', give: [pid], get: x.get, msg: `For ${p.n}, off your trade block.`}));
}
function blockOffers() {
  const B = blockOf(), out = [];
  for (const id of B.ids) for (const x of shopPlayer(id, B.want, B.pos).slice(0, 2)) {
    out.push({id: `b${G.season}${G.phase}${G.step || ''}${x.partner}${id}`, from: x.partner, kind: 'block', give: [id], get: x.get, msg: `For ${G.players[id].n}, off your trade block.`});
  }
  return out;
}
// Which of your players a team wants most, by how far above the league baseline they value him
function interestIn(t, limit) {
  return roster(G.user).filter(p => p.ovr >= 65 && p.pos !== 'K' && p.pos !== 'P').map(p => {
    const base = playerValue(p), mine = playerValue(p, t);
    return {p, v: mine, lift: mine / Math.max(1, base)};
  }).filter(x => x.v >= 6 && x.lift >= 1.05).sort((a, b) => b.v * b.lift - a.v * a.lift).slice(0, limit || 6);
}
// Players a team will move, and why
function onBlock(t, limit) {
  const d = depth(t), st = situation(t).status;
  const starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  return roster(t).filter(p => p.ovr >= 70 && !p.inj && p.pos !== 'K' && p.pos !== 'P').map(p => {
    let why = null;
    if ((st === 'Seller' || st === 'Rebuilding') && ageAdj(p) >= 28) why = 'Veteran on a rebuilding team';
    else if (!starters.has(p.id) && p.ovr >= 74) why = 'Stuck behind a starter';
    else if (p.end <= G.season && G.phase === 'deadline' && st !== 'Contender') why = 'Contract is up';
    else if (situation(t).tightNext && p.cap >= 15 && p.end > G.season) why = 'They need cap room';
    return why ? {p, why, v: playerValue(p)} : null;
  }).filter(Boolean).sort((a, b) => b.v - a.v).slice(0, limit || 6);
}
// Every team's top target on your roster
function marketBoard(limit) {
  const out = [];
  for (const t of teamList().filter(x => x !== G.user)) { const top = interestIn(t, 1)[0]; if (top) out.push({t, ...top}); }
  return out.sort((a, b) => b.v * b.lift - a.v * a.lift).slice(0, limit || 8);
}
// What you would have to do to take a deal: release players to fit the cap or the roster limit, or sign
// minimum-salary players to stay above 40. Cheapest loss first, never a player in the deal, never a starter if avoidable.
function acceptPlan(give, get) {
  const pc = ids => ids.filter(id => G.players[id]).length;
  const capOf = ids => ids.reduce((a, id) => a + (G.players[id] ? G.players[id].cap : 0), 0);
  const cap = G.cap[G.season];
  let over = payroll(G.user) - capOf(give) + capOf(get) - cap;
  let extra = roster(G.user).length - pc(give) + pc(get) - rosterLimit();
  const short = 40 - (roster(G.user).length - pc(give) + pc(get));
  const d = depth(G.user), starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  const pool = roster(G.user).filter(p => !give.includes(p.id) && !get.includes(p.id) && p.pos !== 'K' && p.pos !== 'P')
    .map(p => ({p, c: cutCost(p), v: playerValue(p), st: starters.has(p.id)}));
  const cuts = [], restr = [];
  if (over > 0) {
    // restructures first: no one leaves, the bill comes later
    for (const q of roster(G.user).filter(x => !give.includes(x.id) && restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) {
      if (over <= 0) break; const r = restructureInfo(q); restr.push({id: q.id, save: r.save}); over -= r.save;
    }
  }
  if (over > 0) {
    const L = pool.filter(x => x.c.save > .3).sort((a, b) => (a.st - b.st) || a.v / a.c.save - b.v / b.c.save);
    for (const x of L) { if (over <= 0) break; cuts.push(x); over -= x.c.save; extra--; }
  }
  if (extra > 0) for (const x of pool.filter(x => !cuts.includes(x)).sort((a, b) => (a.st - b.st) || a.v - b.v)) { if (extra <= 0) break; cuts.push(x); extra--; }
  return {restr, cuts: cuts.map(x => x.p.id), save: Math.round(cuts.reduce((a, x) => a + x.c.save, 0) * 10) / 10, dead: Math.round(cuts.reduce((a, x) => a + x.c.dead, 0) * 10) / 10, fill: Math.max(0, short), ok: over <= 0};
}
function acceptOffer(oid, list) {
  const o = (list || G.offers || []).find(x => x.id === oid);
  if (!o) return {ok: false, msg: 'That offer is gone.'};
  const stillMine = o.give.every(id => (G.players[id] && G.players[id].tm === G.user) || (pickById(id) && pickById(id).owner === G.user));
  const stillTheirs = o.get.every(id => (G.players[id] && G.players[id].tm === o.from) || (pickById(id) && pickById(id).owner === o.from));
  if (!stillMine || !stillTheirs) { G.offers = (G.offers || []).filter(x => x !== o); return {ok: false, msg: 'Something in that offer already moved.'}; }
  const plan = acceptPlan(o.give, o.get);
  if (!plan.ok) return {ok: false, msg: 'Even releasing players would not fit that deal under your cap.'};
  for (const r of plan.restr || []) restructure(r.id);
  for (const id of plan.cuts) cutPlayer(id);
  const r = doTrade(o.from, o.give, o.get, 'accepted');
  if (r.ok && plan.fill) fillRoster(G.user, 40);
  return r.ok ? {ok: true, cuts: plan.cuts, msg: `Done. You got ${o.get.map(assetName).join(', ')}.`} : {ok: false, msg: r.issues[0] || 'It no longer works under the cap.'};
}
// Teams that would trade for one of your players, best offer first
function shopPlayer(pid, kind, pos) {
  const p = G.players[pid]; if (!p) return [];
  const want = assetValue(pid), out = [];
  // ask the teams that need him most first; a team with a mild need still picks up the phone
  const selling = stanceOf() === 'sell' && isVet(p) && (G.phase === 'season' || G.phase === 'deadline');
  const teams = teamList().filter(x => x !== G.user && !(selling && rebuilding(x))).map(t => ({t, nb: needBoost(t, p)})).filter(x => x.nb >= .95).sort((a, b) => b.nb - a.nb);
  for (const {t} of teams) {
    let pkg = (selling && kind !== 'players' && (buildPackage(t, pid, false, 'picks') || buildPackage(t, pid, true, 'picks'))) || buildPackage(t, pid, false, kind, pos) || buildPackage(t, pid, true, kind, pos);
    // role players move for a single pick, often a late one: the most common trade in the league
    if (!pkg && kind !== 'players') {
      const pk = G.picks.filter(k => k.owner === t).map(k => ({id: k.id, v: assetValue(k.id)})).filter(x => x.v >= want * .6 && x.v <= want * 1.5).sort((a, b) => a.v - b.v)[0];
      if (pk) { const ev = evalTrade(t, [pid], [pk.id]); if (!ev.issues.length && !ev.badLook && ev.ratio >= .9) pkg = [pk.id]; }
    }
    if (!pkg) continue;
    // a package that overshoots by a little: drop their smallest piece until they would say yes
    let ev = evalTrade(t, [pid], pkg);
    while (ev.ratio < 1 && pkg.length > 1) { const sm = pkg.slice().sort((x, y) => assetValue(x, t) - assetValue(y, t))[0]; pkg = pkg.filter(x => x !== sm); ev = evalTrade(t, [pid], pkg); }
    if (ev.ratio < 1 || ev.fleece) continue;
    if (selling) { pkg = padPackage(t, [pid], pkg, 1.06); ev = evalTrade(t, [pid], pkg); }
    out.push({partner: t, give: [pid], get: pkg, ev});
    if (out.length >= 8) break;
  }
  return out.sort((a, b) => b.ev.fair - a.ev.fair).slice(0, 5);
}
// Draft day: teams behind you offer to move up into your pick
function draftOffers() {
  const D = G.draft; if (!D) return [];
  const slot = D.order[D.at];
  if (!slot || slot.owner !== G.user || !slot.pickId) return [];
  const mine = pickById(slot.pickId); if (!mine) return [];
  const want = pickPts(slot.no) * 1.05;
  const out = [];
  for (const s of D.order.slice(D.at + 2, D.at + 20)) {
    if (out.length >= 3) break;
    if (s.owner === G.user || !s.pickId || out.some(o => o.from === s.owner)) continue;
    const theirs = pickById(s.pickId); if (!theirs) continue;
    const pkg = [theirs.id]; let sum = pickPts(s.no);
    const extras = G.picks.filter(k => k.owner === s.owner && k.id !== theirs.id && !(k.yr === G.season && D.order.findIndex(o => o.pickId === k.id) < D.at)).map(k => ({id: k.id, v: k.yr === 2027 ? pickPts(D.order.find(o => o.pickId === k.id)?.no || 200) : pickValue(k)})).sort((a, b) => a.v - b.v);
    for (const e of extras) { if (sum >= want) break; if (sum + e.v >= want * .9) { pkg.push(e.id); sum += e.v; } }
    if (sum < want * .95) { const big = extras.filter(e => !pkg.includes(e.id)).pop(); if (big) { pkg.push(big.id); sum += big.v; } }
    if (sum >= want * .95 && pkg.length <= 3) out.push({id: 'd' + slot.no + s.owner, from: s.owner, kind: 'draft', give: [mine.id], get: pkg, msg: `The ${G.teams[s.owner].nick} want to move up from #${s.no} to #${slot.no}.`});
  }
  return out;
}

// ---------- draft-day trades, pick for pick ----------
// Priced on the draft chart like real draft-day deals: moving up costs your later pick plus a little more.
// Picks already used this draft are gone; picks in later years count at their projected spot.
function draftSlotOf(id) { const D = G.draft; if (!D) return null; const i = D.order.findIndex(o => o.pickId === id); return i >= D.at ? D.order[i] : null; }
function livePick(id) { const k = pickById(id); if (!k) return false; if (!G.draft || k.yr !== G.season) return true; return !!draftSlotOf(id); }
// Trade value in words a fan uses: the draft pick it is worth, never a raw number
function valueWords(v) {
  if (v >= pickPts(1) * 1.15) return 'more than the #1 overall pick';
  if (v >= pickPts(1) * .97) return 'the #1 overall pick';
  if (v < pickPts(224) * 1.5) return 'a late-round flier';
  let slot = 1; while (slot < 224 && pickPts(slot + 1) >= v) slot++;
  const rd = Math.ceil(slot / 32), at = (slot - 1) % 32, ord = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][rd];
  if (rd === 1 && slot <= 5) return `a top-5 pick`;
  if (rd === 1 && slot <= 12) return `a top-12 pick`;
  return `${at < 11 ? 'an early' : at < 22 ? 'a mid' : 'a late'} ${ord}-round pick`.replace('a early', 'an early');
}
function chartValue(id) { const sl = draftSlotOf(id); if (sl) return pickPts(sl.no); const k = pickById(id); return k ? pickValue(k) : 0; }
function pickTag(id) { const sl = draftSlotOf(id); return sl ? `#${sl.no} (round ${sl.rd})` : assetName(id); }
// What it takes to move up to one of their picks, from your picks only
function moveUpPrice(pickId) {
  const target = pickById(pickId); if (!target || target.owner === G.user || !livePick(pickId)) return null;
  const want = chartValue(pickId) * 1.08 + .4;
  const mine = G.picks.filter(k => k.owner === G.user && livePick(k.id)).map(k => ({id: k.id, v: chartValue(k.id)}));
  // start from your best pick that comes after theirs, then add the smallest picks that close the gap
  const tSlot = draftSlotOf(pickId), after = mine.filter(x => { const sl = draftSlotOf(x.id); return !tSlot || !sl || sl.no > tSlot.no; }).sort((a, b) => b.v - a.v);
  if (!after.length) return {give: null, want, have: 0};
  const pkg = [after[0]]; let sum = after[0].v;
  // never a pick that comes before theirs: that would be moving down, not up
  const rest = after.filter(x => x.id !== after[0].id).sort((a, b) => a.v - b.v);
  while (sum < want && pkg.length < 4) {
    const fit = rest.find(x => !pkg.includes(x) && sum + x.v >= want) || rest.filter(x => !pkg.includes(x)).pop();
    if (!fit) break; pkg.push(fit); sum += fit.v;
  }
  const total = after.reduce((a, x) => a + x.v, 0);
  return sum >= want ? {give: pkg.map(x => x.id), get: [pickId], partner: target.owner, want, have: sum} : {give: null, want, have: Math.min(sum, total)};
}
// Teams behind you that would move up into one of your picks, each paying with their own picks
function moveDownOffers(pickId) {
  const mine = pickById(pickId); if (!mine || mine.owner !== G.user || !livePick(pickId)) return [];
  const mySlot = draftSlotOf(pickId), want = chartValue(pickId) * 1.04;
  const out = [];
  for (const t of teamList().filter(x => x !== G.user)) {
    const theirs = G.picks.filter(k => k.owner === t && livePick(k.id)).map(k => ({id: k.id, v: chartValue(k.id), sl: draftSlotOf(k.id)}));
    const behind = theirs.filter(x => mySlot ? x.sl && x.sl.no > mySlot.no : x.v < chartValue(pickId)).sort((a, b) => b.v - a.v)[0];
    if (!behind) continue;
    const pkg = [behind]; let sum = behind.v;
    // no filler: every extra pick has to be worth something on its own
    const extras = theirs.filter(x => x !== behind && x.v >= 1.5).sort((a, b) => a.v - b.v);
    for (const e of extras) { if (sum >= want * .97 || pkg.length >= 3) break; if (sum + e.v >= want * .97 || e === extras[extras.length - 1]) { pkg.push(e); sum += e.v; } }
    if (sum >= want * .95 && sum <= want * 1.35) out.push({from: t, give: [pickId], get: pkg.map(x => x.id), gain: sum / chartValue(pickId), first: behind.sl ? behind.sl.no : null});
  }
  return out.sort((a, b) => (a.first || 999) - (b.first || 999)).slice(0, 5);
}
// Make a draft-chart deal; the price already has their premium built in
function draftDeal(partner, give, get) { return doTrade(partner, give, get, 'offer'); }

// ---------- season sim ----------
function seasonGames(season) {
  if (typeof season !== 'number' || !isFinite(season)) season = G.season;
  if (season === 2026) return G.games;
  G.sched = G.sched || {};
  if (G.sched[season]) return G.sched[season];
  // a save from before the formula, already partway through this season: keep the schedule it was playing
  if ((G.results[season] || []).some(g => !g.po)) {
    if (season === 2027) return G.games.map(([w, a, h]) => [w, h, a]);
    return legacySchedule(season);
  }
  const prevDone = (G.results[season - 1] || []).filter(g => !g.po).length >= 272;
  const S = nflSchedule(season);
  if (prevDone || !(G.results[season - 1] || []).length) G.sched[season] = S;
  return S;
}
function legacySchedule(season) {
  const flip = (season - 2026) % 2 === 1, rng = makeRng(hashStr('sched' + season + G.user));
  const weeks = [...new Set(G.games.map(g => g[0]))].sort((a, b) => a - b), perm = weeks.slice();
  for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const to = {}; weeks.forEach((w, i) => { to[w] = perm[i]; });
  return G.games.map(([w, a, h]) => [to[w], flip ? h : a, flip ? a : h]).sort((x, y) => x[0] - y[0]);
}
// ---------- the NFL scheduling formula ----------
// 17 games: 6 in the division (home and away), 4 against a division in the conference on a three-year rotation,
// 4 against a division in the other conference on a four-year rotation, 2 against the teams that finished in the
// same place in the other two divisions of the conference, and a 17th against a same-place team from the other
// conference (the AFC hosts it in odd years). The rotations pick up from the real 2026 schedule.
const DIVS = ['East', 'North', 'South', 'West'];
// in-conference: 2026 East-West and North-South; 2027 East-South and North-West; 2028 East-North and South-West
const INTRA = [[['East', 'West'], ['North', 'South']], [['East', 'South'], ['North', 'West']], [['East', 'North'], ['South', 'West']]];
// cross-conference, AFC East, North, South, West against these NFC divisions, shifting one place a year
const INTER = ['North', 'South', 'East', 'West'];
function divRank(season) {
  // where each team finished in its division last season: record, then division record, then point difference
  const rank = {};
  const by = {};
  for (const t of teamList()) (by[G.teams[t].div] = by[G.teams[t].div] || []).push(t);
  for (const d in by) {
    const key = t => { const r = record(t, season); const n = r.w + r.l; return [n ? r.w / n : .5, r.dw - r.dl, r.pf - r.pa, -hashStr(t)]; };
    by[d].sort((a, b) => { const x = key(a), y = key(b); for (let k = 0; k < 4; k++) if (x[k] !== y[k]) return y[k] - x[k]; return 0; }).forEach((t, i) => { rank[t] = i; });
  }
  return {rank, by};
}
function nflMatchups(season) {
  const y = season - 2026, {rank, by} = divRank(season - 1), games = [];
  const div = (c, d) => by[`${c} ${d}`] || [];
  const at = (c, d, r) => div(c, d).find(t => rank[t] === r);
  const add = (a, h) => games.push([a, h]);
  // division: home and away against each rival
  for (const d in by) { const L = by[d]; for (let i = 0; i < L.length; i++) for (let j = 0; j < L.length; j++) if (i !== j) add(L[i], L[j]); }
  // a full division in the conference: each team two at home, two away
  const pairs = INTRA[((y % 3) + 3) % 3];
  for (const c of ['AFC', 'NFC']) for (const [d1, d2] of pairs) {
    const A = div(c, d1), B = div(c, d2);
    A.forEach((a, i) => B.forEach((b, j) => ((i + j + y) % 2 ? add(a, b) : add(b, a))));
  }
  // a full division in the other conference
  DIVS.forEach((d, i) => {
    const A = div('AFC', d), B = div('NFC', INTER[(i + y) % 4]);
    A.forEach((a, k) => B.forEach((b, m) => ((k + m + y + i) % 2 ? add(a, b) : add(b, a))));
  });
  // same-place games in the conference: the two divisions not on the rotation, one home and one away
  for (const c of ['AFC', 'NFC']) {
    const [[p1, p2], [q1, q2]] = pairs;
    const ring = y % 2 ? [p1, q1, p2, q2] : [p1, q2, p2, q1];   // each division meets both divisions of the other pair
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
      const home = at(c, ring[k], r), away = at(c, ring[(k + 1) % 4], r);
      if (home && away) add(away, home);
    }
  }
  // the 17th game: a same-place team from the other conference, from the division two turns down the rotation
  DIVS.forEach((d, i) => {
    for (let r = 0; r < 4; r++) {
      const a = at('AFC', d, r), n = at('NFC', INTER[(i + y + 2) % 4], r);
      if (a && n) (season % 2 ? add(n, a) : add(a, n));
    }
  });
  return games;
}
// Put the 272 games into 18 weeks: a bye for everyone in Weeks 5-14, every team plays every other week,
// and Week 18 is all division games, as in the NFL.
function nflSchedule(season) {
  const rng = makeRng(hashStr('nfl' + season + G.user)), M = nflMatchups(season), teams = teamList();
  const BYES = [[5, 2], [6, 4], [7, 4], [8, 4], [9, 2], [10, 4], [11, 6], [13, 4], [14, 2]];
  const shuffled = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  for (let attempt = 0; attempt < 400; attempt++) {
    const bye = {}, order = shuffled(teams); let k = 0;
    for (const [w, n] of BYES) for (let x = 0; x < n; x++) bye[order[k++]] = w;
    let left = M.map((g, i) => ({a: g[0], h: g[1], i})), out = [], ok = true;
    // the late weeks are the tight ones, so fill them first
    for (const w of [18, 17, 16, 15, 1, 2, 3, 4, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5]) {
      const avail = teams.filter(t => bye[t] !== w);
      const pool = w === 18 ? left.filter(g => G.teams[g.a].div === G.teams[g.h].div) : left;
      const pick = matchWeek(avail, pool, rng, w, out);
      if (!pick) { ok = false; break; }
      const used = new Set(pick.map(g => g.i));
      left = left.filter(g => !used.has(g.i));
      for (const g of pick) out.push([w, g.a, g.h]);
    }
    if (ok && !left.length) return out.sort((x, y) => x[0] - y[0]);
  }
  return legacySchedule(season);   // should not happen; never leave a season without games
}
// One week: every available team gets exactly one game. The team with the fewest options goes first.
function matchWeek(avail, pool, rng, w, done) {
  const by = {};
  for (const t of avail) by[t] = [];
  for (const g of pool) if (by[g.a] && by[g.h]) { by[g.a].push(g); by[g.h].push(g); }
  // the same two teams in back-to-back weeks is avoided when possible
  const last = new Set(done.filter(x => Math.abs(x[0] - w) === 1).map(x => [x[1], x[2]].sort().join()));
  const taken = new Set(), pick = []; let steps = 0;
  const go = () => {
    if (taken.size === avail.length) return true;
    if (++steps > 4000) return false;
    let best = null, opts = null;
    for (const t of avail) {
      if (taken.has(t)) continue;
      const o = by[t].filter(g => !taken.has(g.a) && !taken.has(g.h));
      if (!best || o.length < opts.length) { best = t; opts = o; if (!o.length) return false; }
    }
    const seen = new Set();
    const L = opts.map(g => ({g, r: rng() + (last.has([g.a, g.h].sort().join()) ? 1 : 0)})).sort((x, y) => x.r - y.r).map(x => x.g);
    for (const g of L) {
      const key = g.a + g.h; if (seen.has(key)) continue; seen.add(key);
      taken.add(g.a); taken.add(g.h); pick.push(g);
      if (go()) return true;
      taken.delete(g.a); taken.delete(g.h); pick.pop();
    }
    return false;
  };
  return go() ? pick : null;
}
function record(t, season) {
  const r = {w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0, cw: 0, cl: 0};
  for (const g of G.results[season] || []) {
    if (g.po) continue;
    const isH = g.h === t, isA = g.a === t;
    if (!isH && !isA) continue;
    const my = isH ? g.hs : g.as, op = isH ? g.as : g.hs, opp = isH ? g.a : g.h;
    const win = my > op;
    win ? r.w++ : r.l++;
    r.pf += my; r.pa += op;
    if (G.teams[opp].div === G.teams[t].div) win ? r.dw++ : r.dl++;
    if (G.teams[opp].conf === G.teams[t].conf) win ? r.cw++ : r.cl++;
  }
  return r;
}
function winPct(t) { const r = record(t, G.season); return (r.w + r.l) ? r.w / (r.w + r.l) : .5; }

// Playoff games keep their own stat lines, as the league does: season totals and leaders are the regular season.
let POSTSEASON = false;
function addStat(pid, k, v) {
  const S = POSTSEASON ? ((G.poStats = G.poStats || {})[G.season] = (G.poStats[G.season] || {})) : G.stats[G.season];
  S[pid] = S[pid] || {};
  S[pid][k] = (S[pid][k] || 0) + v;
}
// One team's box score, built play-count first so the numbers hang together like a real stat sheet:
// attempts and carries follow the game script, completion rate and yards per play follow the matchup,
// targets and carries are shared out by role and talent with game-to-game swings, and the defense gets
// tackles, sacks, interceptions and pass breakups. Season totals land in real NFL ranges.
const ov = p => p ? p.ovr + formOf(p) * 1.5 : 60;
const mean = L => { const v = L.filter(Boolean); return v.length ? v.reduce((a, p) => a + ov(p), 0) / v.length : 60; };
function share(n, W) { // hand out n events by weight
  const out = W.map(() => 0), tot = W.reduce((a, w) => a + w, 0);
  if (tot <= 0) return out;
  for (let i = 0; i < n; i++) { let x = rand() * tot, k = 0; for (; k < W.length - 1; k++) { x -= W[k]; if (x <= 0) break; } out[k]++; }
  return out;
}
// Box scores are kept as short text, one letter per stat: "00-0012345:a31c22y268t2" is 22 of 31 for 268 yards and 2 TD
const BOXK = {att: 'a', cmp: 'c', py: 'y', ptd: 't', int: 'i', sacked: 's', car: 'r', ry: 'R', rtd: 'T', tgt: 'g', rec: 'e', recy: 'Y', rectd: 'D', sk: 'k', dint: 'n', pd: 'p', tkl: 'l', fg: 'f', fga: 'F', xp: 'x', punts: 'u'};
const BOXR = Object.fromEntries(Object.entries(BOXK).map(([k, v]) => [v, k]));
function unpackBox(str) {
  if (!str) return [];
  return str.split(';').map(r => {
    const c = r.lastIndexOf(':'), raw = r.slice(0, c), id = /^\d+$/.test(raw) ? '00-00' + raw : raw, st = {}, re = /([a-zA-Z])(\d+)/g; let x;
    while ((x = re.exec(r.slice(c + 1)))) st[BOXR[x[1]]] = +x[2];
    return {id, st};
  });
}
function genBox(t, opp, pts, tr, otr, oppPts) {
  const d = tr.d, od = otr.d, L = {};
  const put = (p, k, v) => { if (!p || !v) return; (L[p.id] = L[p.id] || {})[k] = ((L[p.id] || {})[k] || 0) + v; };
  const qb = d.QB[0], rbs = d.RB.slice(0, 2), wrs = d.WR.slice(0, 4), tes = d.TE.slice(0, 2), k = d.K[0], pn = d.P && d.P[0];
  const ol = mean([...d.OT.slice(0, 2), ...d.IOL.slice(0, 3)]), rush = mean([...od.EDGE.slice(0, 2), ...od.DT.slice(0, 2)]);
  const cov = mean([...od.CB.slice(0, 3), ...od.S.slice(0, 2)]), runD = mean([...od.DT.slice(0, 2), ...od.LB.slice(0, 2)]);
  const recQ = mean([...wrs.slice(0, 3), tes[0]]), q = ov(qb), diff = pts - (oppPts == null ? 22 : oppPts);
  // game script: teams that trail throw, teams that lead run
  const att = clamp(Math.round(33 - diff * .28 + randn() * 4.5), 18, 58);
  const car = clamp(Math.round(25 + diff * .3 + randn() * 3.5), 12, 42);
  const sk = poisson(Math.max(.4, att * (.072 + (rush - ol) * .0022)));
  const pct = clamp(.622 + (q - 75) * .0042 + (recQ - cov) * .0018 + randn() * .065, .4, .86);
  const cmp = Math.round(att * pct);
  const ypc = clamp(10.05 + (q - 75) * .045 + (recQ - cov) * .035 + (pts - 22) * .07 + randn() * 1.6, 5.5, 17);
  const py = Math.round(cmp * ypc);
  const ints = poisson(Math.max(.15, att * (.022 - (q - 75) * .0005 + (cov - 75) * .00025)));
  const ypcR = clamp(4.3 + (ov(rbs[0]) - 75) * .018 + (ol - runD) * .028 + randn() * .85, 1.8, 8);
  // scoring: field goals first, then touchdowns split 60/40 pass and run
  const fg = clamp(Math.round(pts / 9 + randn() * .5), 0, Math.floor(pts / 3));
  let tds = Math.max(0, Math.round((pts - fg * 3) / 7)), ptd = 0, rtd = 0;
  for (let i = 0; i < tds; i++) rand() < .6 ? ptd++ : rtd++;
  // the quarterback
  if (qb) { put(qb, 'att', att); put(qb, 'cmp', cmp); put(qb, 'py', py); put(qb, 'ptd', ptd); put(qb, 'int', ints); put(qb, 'sacked', sk); }
  // carries: the starter's share grows with the gap over his backup; the quarterback scrambles a few times
  const qcar = qb ? poisson(2.6 + Math.max(0, diff) * .05) : 0;
  const rcar = Math.max(0, car - qcar);
  const s1 = rbs[1] ? clamp(.5 + (ov(rbs[0]) - ov(rbs[1])) * .01 + randn() * .06, .36, .78) : 1;
  const c1 = Math.round(rcar * s1), c2 = rcar - c1;
  const ry1 = Math.round(c1 * ypcR * (.8 + rand() * .4)), ry2 = Math.round(c2 * ypcR * (.75 + rand() * .4)), qry = Math.round(qcar * (4.4 + randn() * 2));
  put(rbs[0], 'car', c1); put(rbs[0], 'ry', ry1); put(rbs[1], 'car', c2); put(rbs[1], 'ry', ry2);
  if (qb) { put(qb, 'car', qcar); put(qb, 'ry', qry); }
  const rtdTo = share(rtd, [rbs[0] ? .62 * c1 / Math.max(1, rcar) * 1.3 : 0, rbs[1] ? .3 * c2 / Math.max(1, rcar) * 1.3 : 0, qb ? .14 : 0]);
  put(rbs[0], 'rtd', rtdTo[0]); put(rbs[1], 'rtd', rtdTo[1]); put(qb, 'rtd', rtdTo[2]);
  // targets: role weight, bent toward the better players, with week-to-week swings
  const R = [[wrs[0], .22, .64, 13], [wrs[1], .17, .63, 12.5], [wrs[2], .12, .62, 12], [wrs[3], .05, .6, 11.5], [tes[0], .15, .7, 10.2], [tes[1], .05, .68, 9.5], [rbs[0], .13, .78, 7.4], [rbs[1], .06, .77, 7]].filter(x => x[0]);
  const tw = R.map(([p, w]) => w * Math.pow(ov(p) / 75, 1.25) * (.55 + rand() * .9));
  const tg = share(att, tw);
  const cw = R.map(([, , c], i) => tg[i] * c);
  const rec = share(cmp, cw).map((c, i) => Math.min(c, tg[i]));
  const raw = R.map(([p, , , y], i) => rec[i] * y * Math.pow(ov(p) / 75, .35) * (.6 + rand() * .8));
  const rsum = raw.reduce((a, v) => a + v, 0) || 1;
  R.forEach(([p], i) => { put(p, 'tgt', tg[i]); put(p, 'rec', rec[i]); put(p, 'recy', Math.round(py * raw[i] / rsum)); });
  const tdTo = share(ptd, R.map(([p], i) => raw[i] * (p.pos === 'TE' ? 1.25 : 1) + .01));
  R.forEach(([p], i) => put(p, 'rectd', tdTo[i]));
  // the other defense: sacks to the pass rushers, picks and breakups to the secondary, tackles to everyone
  const rushers = [[od.EDGE[0], .28], [od.EDGE[1], .23], [od.DT[0], .16], [od.DT[1], .1], [od.LB[0], .12], [od.LB[1], .06], [od.S[0], .05]].filter(x => x[0]);
  const skTo = share(sk, rushers.map(([p, w]) => w * Math.pow(ov(p) / 75, 1.5)));
  rushers.forEach(([p], i) => put(p, 'sk', skTo[i]));
  const dbs = [[od.CB[0], .27], [od.CB[1], .23], [od.S[0], .17], [od.S[1], .14], [od.CB[2], .1], [od.LB[0], .06], [od.LB[1], .03]].filter(x => x[0]);
  const dbw = dbs.map(([p, w]) => w * Math.pow(ov(p) / 75, 3));
  share(ints, dbw).forEach((n, i) => put(dbs[i][0], 'dint', n));
  share(Math.round((att - cmp) * .36), dbw).forEach((n, i) => put(dbs[i][0], 'pd', n));
  const tk = [[od.LB[0], .12], [od.LB[1], .1], [od.S[0], .095], [od.S[1], .085], [od.CB[0], .07], [od.CB[1], .065], [od.CB[2], .045], [od.EDGE[0], .05], [od.EDGE[1], .045], [od.DT[0], .045], [od.DT[1], .04], [od.LB[2], .03]].filter(x => x[0]);
  share(Math.round((car + cmp + sk) * 1.1 + randn() * 3), tk.map(([p, w]) => w * (.8 + rand() * .4))).forEach((n, i) => put(tk[i][0], 'tkl', n));
  // kicking
  const fga = fg + poisson(.28);
  if (k) { put(k, 'fg', fg); put(k, 'fga', fga); put(k, 'xp', tds); }
  if (pn) put(pn, 'punts', clamp(poisson(4.6 - pts / 11), 0, 10));
  // season totals, games played, and the compact box kept on the game
  for (const pos of POS_ORDER) for (const p of d[pos].slice(0, STARTERS[pos])) addStat(p.id, 'gp', 1);
  const starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  const box = [];
  for (const id in L) {
    if (!starters.has(id)) addStat(id, 'gp', 1);
    let row = (id.startsWith('00-00') ? id.slice(5) : id) + ':';
    for (const kk in L[id]) { addStat(id, kk, L[id][kk]); row += BOXK[kk] + L[id][kk]; }
    box.push(row);
  }
  const ry = ry1 + ry2 + qry;
  return {py, ptd, rtd, ints, sk, ry, att, cmp, car, box: box.join(';')};
}
function simGameQuick(a, h, opts = {}) {
  const ta = teamRating(a), th = teamRating(h);
  const hfa = opts.neutral ? 0 : SIM.hfa, T = SIM.talent, A = ta.x || ta, H = th.x || th;
  const ce = t => t === G.user ? chemEdge() : 0;
  const um = (o, d) => { const U = k => unitRatingC(o, k), V = k => unitRatingC(d, k); return ((U('pass') - V('pd')) * .6 + (U('run') - V('rd')) * .4) * .18; };
  const ra = ((A.off - H.def) * .62 + (A.ovr - H.ovr) * .12) * T + ce(a) + um(a, h), rh = ((H.off - A.def) * .62 + (H.ovr - A.ovr) * .12) * T + ce(h) + um(h, a);
  // Any given Sunday: the edge from talent flattens out, so even a juggernaut loses now and then.
  const edge = softCap(rh - ra), mid = (ra + rh) / 2;
  const ea = 22.5 + mid - edge / 2 - hfa / 2, eh = 22.5 + mid + edge / 2 + hfa / 2;
  const noise = randn() * SIM.sharedNoise;
  let as = Math.round(ea + randn() * SIM.teamNoise - noise), hs = Math.round(eh + randn() * SIM.teamNoise + noise);
  as = clamp(as, 0, 62); hs = clamp(hs, 0, 62);
  const snap = x => { const ok = [0, 3, 6, 7, 9, 10, 13, 14, 16, 17, 20, 21, 23, 24, 26, 27, 28, 30, 31, 33, 34, 35, 37, 38, 41, 42, 44, 45, 48, 49, 51, 52, 55, 56, 59]; let b = ok[0]; for (const v of ok) if (Math.abs(v - x) < Math.abs(b - x)) b = v; return b; };
  as = snap(as); hs = snap(hs);
  let ot = false;
  if (as === hs) { ot = true; const pa = 1 / (1 + Math.exp(-(ta.ovr - th.ovr - hfa) / 6)); rand() < pa ? as += 3 : hs += 3; }
  const ba = genBox(a, h, as, ta, th, hs), bh = genBox(h, a, hs, th, ta, as);
  const hurt = [...injuries(a, ta), ...injuries(h, th)];
  return {a, h, as, hs, ot, ba, bh, hurt};
}
// ---------- the game, snap by snap ----------
// Every game is played out: possessions, downs and distance, the clock, play calls from each coach's tendencies,
// and every snap decided by the players on the field. Quarterback accuracy and decisions against coverage, pass rush
// against pass blocking, run blocking against run defense, hands, yards after catch, tackling, the kicker's range.
// Weather, home field, momentum and the locker room tilt it a little. The box score is what happened on the plays.
const DOMES = new Set(['ATL', 'DAL', 'DET', 'HOU', 'IND', 'LV', 'LA', 'LAC', 'MIN', 'NO', 'ARI']);
const COLD = new Set(['GB', 'BUF', 'CHI', 'CLE', 'KC', 'NE', 'NYG', 'NYJ', 'PIT', 'PHI', 'DEN', 'CIN', 'BAL', 'WAS', 'SEA', 'TEN', 'CAR', 'JAX', 'TB', 'MIA', 'SF']);
function gameWeather(h, wk) {
  if (DOMES.has(h)) return {k: 'dome', pass: 0, kick: 0, fum: 0};
  const r = (hashStr(G.season + '-' + wk + '-' + h) % 1000) / 1000, late = wk >= 12 || !wk;
  const cold = COLD.has(h) && ['GB', 'BUF', 'CHI', 'CLE', 'KC', 'NE', 'NYG', 'NYJ', 'PIT', 'PHI', 'DEN', 'CIN', 'BAL', 'WAS'].includes(h);
  if (late && cold && r < .18) return {k: 'snow', pass: -.06, kick: -.08, fum: .006};
  if (r < (late ? .32 : .14)) return {k: 'wind', pass: -.025, kick: -.1, fum: 0, deep: -.06};
  if (r < (late ? .45 : .26)) return {k: 'rain', pass: -.03, kick: -.04, fum: .005};
  return {k: 'clear', pass: 0, kick: 0, fum: 0};
}
// Each head coach: how often he throws, how aggressive he is on fourth down, how fast he plays
function coachOf(t) {
  const h = hashStr('coach' + t), S = G.staff && G.staff[t], O = {...(S && S.OC && OFF_SCHEMES[S.OC.sch]) || {}}, D = {...(S && S.DC && DEF_SCHEMES[S.DC.sch]) || {}};
  // what the coordinators are known for shows up snap to snap
  const oc = S && S.OC, dc = S && S.DC;
  if (oc && oc.tr === 'Run game guru') O.ypc = (O.ypc || 0) + .2;
  if (oc && oc.tr === 'QB whisperer') O.cmp = (O.cmp || 0) + .006;
  if (dc && dc.tr === 'Pressure artist') D.sack = (D.sack || 0) + .1;
  if (dc && dc.tr === 'Ball hawk') D.int = (D.int || 0) + .003;
  if (dc && dc.tr === 'Run stopper') D.ypc = (D.ypc || 0) - .2;
  const hc = S && S.HC;
  return {pass: .5 + (h % 9) / 100 + (O.pass || 0), aggr: Math.max(.08, .25 + ((h >> 4) % 50) / 100 + (hc && hc.tr === 'Tactician' ? .1 : 0) - (hc && hc.wk === 'Conservative' ? .14 : 0)), tempo: (h >> 9) % 3, O, D, tr: hc ? hc.tr : null};
}
const A = (p, k) => p ? (p.at && p.at[k] != null ? clamp(p.ovr + p.at[k], 35, 99) : p.ovr) + formOf(p) * 1.5 : 55;
const avgA = (L, k) => { const v = L.filter(Boolean); return v.length ? v.reduce((s, p) => s + A(p, k), 0) / v.length : 55; };
// Everything a side needs for the game, read once from its depth chart
function sideOf(t, alt) {
  const d = alt || depth(t);
  const wrs = d.WR.slice(0, 4), tes = d.TE.slice(0, 2), rbs = d.RB.slice(0, 2), ol = [...d.OT.slice(0, 2), ...d.IOL.slice(0, 3)];
  if (rbs.length === 1) { const sub = d.WR[3] || d.TE[1] || d.WR[2]; if (sub) rbs.push(sub); }   // one healthy back: someone else spells him
  const front = [...d.EDGE.slice(0, 2), ...d.DT.slice(0, 2)], secondary = [...d.CB.slice(0, 3), ...d.S.slice(0, 2)], lbs = d.LB.slice(0, 2);
  const qb = d.QB[0], sb = staffBonus(t, d), o = sb.off, x = sb.def;
  return {t, d, qb, rbs, wrs, tes, k: d.K[0], pn: d.P && d.P[0], coach: coachOf(t),
    acc: A(qb, 'Accuracy') + o, arm: A(qb, 'Arm') + o, dec: A(qb, 'Decisions') + o, poise: A(qb, 'Poise') + o, mob: A(qb, 'Mobility'),
    pblk: avgA(ol, 'Pass blocking') + o, rblk: avgA(ol, 'Run blocking') + o,
    rush: avgA(front, 'Pass rush') * .8 + avgA(lbs, 'Pass rush') * .2 + x, cover: avgA(secondary, 'Coverage') * .85 + avgA(lbs, 'Coverage') * .15 + x,
    hawk: avgA(secondary, 'Ball skills') + x, runD: avgA([...d.DT.slice(0, 2), ...lbs, ...d.EDGE.slice(0, 2)], 'Run defense') + x, tackle: avgA([...lbs, ...d.S.slice(0, 2), ...d.CB.slice(0, 2)], 'Tackling') + x,
    targets: [[wrs[0], .22], [wrs[1], .17], [wrs[2], .12], [wrs[3], .04], [tes[0], .15], [tes[1], .04], [rbs[0], .12], [rbs[1], .05]].filter(x => x[0]),
    rushers: [[d.EDGE[0], .28], [d.EDGE[1], .23], [d.DT[0], .16], [d.DT[1], .1], [d.LB[0], .12], [d.LB[1], .06], [d.S[0], .05]].filter(x => x[0]),
    dbs: [[d.CB[0], .27], [d.CB[1], .23], [d.S[0], .17], [d.S[1], .14], [d.CB[2], .1], [d.LB[0], .06], [d.LB[1], .03]].filter(x => x[0]),
    tacklers: [[d.LB[0], .13], [d.LB[1], .1], [d.S[0], .095], [d.S[1], .085], [d.CB[0], .07], [d.CB[1], .065], [d.CB[2], .045], [d.EDGE[0], .05], [d.EDGE[1], .045], [d.DT[0], .05], [d.DT[1], .045], [d.LB[2], .03]].filter(x => x[0])};
}
const pickW = L => { let tot = 0; for (const x of L) tot += x[1]; let r = rand() * tot; for (const x of L) { r -= x[1]; if (r <= 0) return x[0]; } return L[L.length - 1][0]; };
function simGame(a, h, opts = {}) {
  const S = {[a]: sideOf(a), [h]: sideOf(h)};
  // each side's game plan for this one: yours if you set it, otherwise the coach's read of the matchup
  const GP = {[a]: planFor(a, S[a], S[h]), [h]: planFor(h, S[h], S[a])}, GP0 = {[a]: GP[a], [h]: GP[h]}, adj = [];
  // your fourth-down call: by the book, the coach's nerve, or let it ride
  for (const t of [a, h]) if (GP[t].agg) S[t].coach = {...S[t].coach, aggr: GP[t].agg === 'safe' ? S[t].coach.aggr * .35 : Math.min(1.1, S[t].coach.aggr + .45)};
  const PO = t => GAME_PLANS.off[GP[t].off] || {}, PD = t => GAME_PLANS.def[GP[t].def] || {};
  // a coach plan that splits drives: the young player is in for his share of each team's possessions
  const split = {};
  for (const t of [a, h]) { const x = driveSplit(t); if (x) split[t] = {main: S[t], alt: sideOf(t, x.d), share: x.share}; }
  const rotate = () => { for (const t in split) S[t] = rand() < split[t].share ? split[t].alt : split[t].main; };
  const HURT = [...rollInjuries(a, S[a].d), ...rollInjuries(h, S[h].d)];
  // a player hurt mid-game: his backup takes the rest of the snaps
  const hurtNow = x => {
    x.done = true; const t = x.t, base = split[t] ? split[t].main.d : S[t].d, nd = {};
    for (const k of Object.keys(base)) nd[k] = base[k].filter(q => q !== x.p);
    const keepC = S[t].coach; S[t] = sideOf(t, nd); S[t].coach = keepC; delete split[t];
    const nx = (nd[x.p.pos] || [])[STARTERS[x.p.pos] - 1];
    if (keepLog) plog.push([pre ? pre.q : Math.min(q, 5), pre ? pre.c : '', t, 0, 0, '', `Injury: ${lastNameE(x.p)} (${x.type}) is out for the rest of the game${nx ? `. ${lastNameE(nx)} comes in` : ''}`, 'inj', score[a], score[h]]);
  };
  const wx = opts.neutral ? {k: 'dome', pass: 0, kick: 0, fum: 0} : gameWeather(h, opts.wk);
  const score = {[a]: 0, [h]: 0}, L = {[a]: {}, [h]: {}}, tot = {[a]: {py: 0, ry: 0, sk: 0, ints: 0, att: 0, cmp: 0, car: 0, ptd: 0, rtd: 0}, [h]: {py: 0, ry: 0, sk: 0, ints: 0, att: 0, cmp: 0, car: 0, ptd: 0, rtd: 0}};
  const put = (t, p, k, v) => { if (!p || !v) return; const o = L[t][p.id] = L[t][p.id] || {}; o[k] = (o[k] || 0) + v; };
  const sc = [], mo = {[a]: 0, [h]: 0};
  const edge = t => (t === G.user ? chemEdge() : 0) * .006 + (t === h && !opts.neutral ? .012 + (t === G.user ? crowdEdge() : 0) : 0) + mo[t] * .02
    + (S[t].coach.tr === 'Motivator' ? .004 : 0) + (S[t].coach.tr === 'Tactician' && q >= 4 && Math.abs(score[a] - score[h]) <= 8 ? .01 : 0);
  const T = SIM.play;
  let q = 1, clock = 900, poss = rand() < .5 ? a : h, firstRecv = poss, yl = 30, down = 1, togo = 10, ot = false, otPoss = 0, otDone = false;
  const opp = t => t === a ? h : a;
  const fmt = () => `Q${q > 4 ? 'OT' : q} ${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`;
  const keepLog = a === G.user || h === G.user, dlog = [], plog = [];
  let pre = null;
  const spot = (t, y0) => { const y = Math.round(y0); return y === 50 ? 'midfield' : y < 50 ? `${t} ${y}` : `${opp(t)} ${100 - y}`; };
  const gn = g => { g = Math.round(g); return g > 0 ? `${g}` : g === 0 ? 'no gain' : `a loss of ${-g}`; };
  // [quarter, clock, offense, down, to go, spot, what happened, kind, away score, home score]
  const pl = (x, k) => { if (keepLog && pre) plog.push([pre.q, pre.c, pre.t, pre.dn, pre.tg, pre.sp, x, k || '', score[a], score[h]]); };
  const side3 = () => ['left', 'middle', 'right'][Math.floor(rand() * 3)];
  let dcur = {t: poss, q: 1, c: 'Q1 15:00', n: 0, y: 0}, dres = '', tov = '';
  const endDrive = res => { if (keepLog && dcur) dlog.push({t: dcur.t, q: dcur.q, c: dcur.c, n: dcur.n, y: Math.round(dcur.y), r: res || dres || 'Drive ends', s: [score[a], score[h]]}); dcur = null; dres = ''; };
  const newDrive = (t, at) => { endDrive(); poss = t; yl = at; down = 1; togo = 10; if (ot) otPoss++; rotate(); dcur = {t, q: Math.min(q, 5), c: fmt(), n: 0, y: 0}; };
  const scoreTD = (t, how) => { dres = how; score[t] += 6; mo[t] = Math.min(1, mo[t] + .3); mo[opp(t)] = Math.max(-1, mo[opp(t)] - .2);
    // go for two when the chart says so: late, and the score after a kick would land on the wrong number
    const d6 = score[t] - score[opp(t)], late = !ot && (q >= 4 || (q === 3 && clock < 300)), bold = S[t].coach.aggr >= .7;
    const goTwo = !ot && ((late && [-2, -5, -10, 1, 5, -16, -13].includes(d6)) || (q >= 4 && clock < 60 && d6 === -1 && bold) || (bold && late && [-8, 12].includes(d6)));
    let note;
    if (goTwo) {
      const p2 = clamp(.47 + (S[t].acc - S[opp(t)].cover) * .004 + (S[t].rblk - S[opp(t)].runD) * .002, .3, .62), ok = rand() < p2;
      if (ok) score[t] += 2; tot[t].two = (tot[t].two || 0) + 1;
      note = ok ? ' (two-point try good)' : ' (two-point try fails)';
    } else {
      const k = S[t].k, xpOk = rand() < (.94 + (A(k, 'Accuracy') - 75) * .002 + wx.kick * .2);
      if (xpOk) { score[t] += 1; put(t, k, 'xp', 1); }
      note = xpOk ? ' (kick good)' : ' (kick missed)';
    }
    if (keepLog && plog.length) { const last = plog[plog.length - 1]; last[6] += note; last[8] = score[a]; last[9] = score[h]; }
    sc.push([fmt(), t, how + (goTwo ? note.replace(/[()]/g, '').replace(' (', ', ') : '')]); kickoff(t); };
  // after a score: a normal kickoff, or an onside try when there is no time to get the ball back otherwise
  const kickoff = t => {
    const behind = score[opp(t)] - score[t], left = q >= 4 && !ot ? clock : 9999;
    if (behind > 0 && behind <= 16 && left <= 150) {
      const got = rand() < .12;
      if (keepLog) plog.push([Math.min(q, 5), fmt().replace(/^Q\S+ /, ''), t, 0, 0, '', got ? `Onside kick recovered by the ${G.teams[t] ? G.teams[t].nick : t}!` : `Onside kick recovered by the ${G.teams[opp(t)] ? G.teams[opp(t)].nick : opp(t)}`, got ? 'to' : 'run', score[a], score[h]]);
      if (got) { newDrive(t, 46); return; }
      newDrive(opp(t), 54); return;
    }
    newDrive(opp(t), 35);
  };
  const kickFG = (t, dist) => { const k = S[t].k; const pr = clamp(1 / (1 + Math.exp((dist - (50 + (A(k, 'Power') - 75) * .3 + wx.kick * 25)) / 5.2)) + (A(k, 'Accuracy') - 75) * .004, .05, .99);
    put(t, k, 'fga', 1); clock -= 5;
    if (rand() < pr) { score[t] += 3; put(t, k, 'fg', 1); sc.push([fmt(), t, `${lastNameE(k)} ${Math.round(dist)}-yd field goal`]); dres = `${lastNameE(k)} ${Math.round(dist)}-yd field goal`; pl(`${lastNameE(k)} ${Math.round(dist)}-yard field goal is good`, 'fg'); kickoff(t); return true; }
    dres = `Missed ${Math.round(dist)}-yd field goal`; pl(`${lastNameE(k)} ${Math.round(dist)}-yard field goal is no good`, 'miss'); newDrive(opp(t), Math.max(20, 100 - (yl + 8))); return false; };
  const dupS = new Set();
  for (const t of [a, h]) { const seen = {}; for (const p of roster(t)) { const k = surname(p.n); if (seen[k]) { dupS.add(p.id); dupS.add(seen[k]); } else seen[k] = p.id; } }
  const lastNameE = p => p ? (dupS.has(p.id) ? shortName(p.n) : surname(p.n)) : 'Kicker';
  // play-calling: the coach's lean, then down and distance, the score and the clock
  const callPass = t => {
    const s = S[t], c = s.coach, diff = score[t] - score[opp(t)], left = (4 - Math.min(4, q)) * 900 + clock;
    // even the most pass-happy coach runs it sometimes on early downs
    let pp = clamp(c.pass + (s.acc + s.arm - 150) * .0025 - (s.rblk - 75) * .002 + (PO(t).pass || 0), .4, .62);
    if (down === 3) pp = togo >= 7 ? .9 : togo <= 2 ? .38 : .7;
    else if (down === 2 && togo >= 8) pp += .1;
    else if (down === 1 && togo <= 10) pp -= .03;
    if (q >= 3 && diff <= -9) pp += .18; if (q === 4 && diff >= 9) pp -= .28;
    if (left < 130 && diff <= 0) pp = .92;
    else if ((q >= 4 || q === 5) && diff < 0 && left < 300) pp = Math.max(pp, .78);
    else if (q >= 4 && diff > 0 && left < 360) pp = Math.min(pp, down === 3 && togo >= 6 ? .55 : .22);
    if (wx.k === 'snow') pp -= .08;
    return rand() < clamp(pp, .2, .95);
  };
  const tackleBy = (t, extra) => { const def = S[opp(t)]; put(opp(t), pickW(def.tacklers), 'tkl', 1); if (extra && rand() < .3) put(opp(t), pickW(def.tacklers), 'tkl', 1); };
  // coaches adjust: down big at the half, open it up; up big in the fourth, run the clock
  const adjust = when => { for (const t of [a, h]) { const diff = score[t] - score[opp(t)], g = GP[t];
    let to = null;
    if (when === 'half' && diff <= -10 && g.off !== 'air') to = 'air';
    else if (when === 'q4' && diff >= 11 && g.off !== 'ground') to = 'ground';
    else if (when === 'q4' && diff <= -9 && g.off !== 'air') to = 'air';
    if (!to) continue;
    GP[t] = {...g, off: to}; adj.push({t, q: when === 'half' ? 3 : 4, to});
    if (keepLog) plog.push([when === 'half' ? 3 : 4, '15:00', plog.length ? plog[plog.length - 1][2] : t, 0, 0, '', `${when === 'half' ? 'Halftime adjustment' : 'Fourth-quarter adjustment'}: the ${G.teams[t] ? G.teams[t].nick : t} switch to ${GAME_PLANS.off[to].n.toLowerCase()}`, 'adj', score[a], score[h]]); } };
  const tick = (sec) => { clock -= sec;
    while (clock <= 0) {
      if (q === 2) { q = 3; clock = 900; dres = 'End of the half'; adjust('half'); newDrive(opp(firstRecv), 35); return 'half'; }
      if (q < 4) { q++; clock += 900; if (q === 4) adjust('q4'); return; }
      return 'end';
    } };
  let plays = 0;
  while (plays++ < 400) {
    if (q > 4 && !ot) break;
    for (const x of HURT) if (!x.done && plays >= x.at) hurtNow(x);
    const off = S[poss], def = S[opp(poss)], t = poss, e = edge(t) - edge(opp(t)) * .5;
    pre = keepLog ? {q: Math.min(q, 5), c: fmt().replace(/^Q\S+ /, ''), t, dn: down, tg: togo >= 100 - yl ? 0 : Math.round(togo), sp: spot(t, yl)} : null;
    const lead = score[t] - score[opp(t)], leftR = (4 - Math.min(4, q)) * 900 + clock;
    // victory formation: leading late with the clock in hand, take a knee
    if (!ot && q === 4 && lead > 0 && down < 4 && clock <= (4 - down) * 40 + 2) { pl(`${lastNameE(off.qb)} takes a knee to run out the clock`, 'run'); dres = 'End of the game'; clock = 0; break; }
    if (q === 2 && down === 1 && clock <= 35 && yl < 45) { pl(`${lastNameE(off.qb)} takes a knee to end the half`, 'run'); tick(clock); continue; }
    // last snap before the half or the game: kick it if it is makeable
    { const dist = 100 - yl + 17, range = 55 + (A(off.k, 'Power') - 75) * .3 + wx.kick * 25;
      if (down < 4 && clock <= 8 && dist <= range && ((q === 2) || (q === 4 && lead >= -3 && lead <= 0) || (ot && lead === 0))) { kickFG(t, dist); if (tick(5) === 'end') break; continue; } }
    // fourth down: the coach weighs the score, the clock, the spot and the distance
    if (down === 4) {
      const dist = 100 - yl + 17, diff = lead, left = leftR;
      const range = 55 + (A(off.k, 'Power') - 75) * .3 + wx.kick * 25, inRange = dist <= range;
      const late = q >= 4 || ot, scores = Math.ceil(-diff / 8);
      let go = false;
      if (late && diff < 0) {
        // trailing late: a field goal only helps if it ties or wins, or if there is time for another possession
        const fgHelps = -diff <= 3 || (-diff <= 8 && left > 240) || (-diff <= 11 && left > 420);
        if (left < 120 + scores * 60) go = !(inRange && -diff <= 3);
        else if (!fgHelps || !inRange) go = left < 420 + scores * 120 ? (yl >= 25 || togo <= 4) : (togo <= 2 && yl >= 45) || (togo <= 5 && yl >= 60 && !inRange);
      } else if (late && diff >= 0 && diff <= 8) {
        // leading or tied late: take the points, pin them deep, unless it is short and a first down ends it
        go = togo <= 1 && yl >= 45 && left < 180 && rand() < .5 + off.coach.aggr * .5;
      } else {
        // the rest of the game: modern fourth-down math, leaned by the coach's nerve
        const ag = off.coach.aggr, trail = diff < 0 && q >= 3 ? Math.min(.25, -diff * .015) : 0;
        let p = 0;
        if (togo <= 1) p = yl >= 70 ? .55 : yl >= 40 ? .5 : yl >= 30 ? .25 : .05;
        else if (togo <= 3) p = yl >= 60 ? (inRange ? .22 : .55) : yl >= 45 ? .3 : .06;
        else if (togo <= 6) p = yl >= 60 && !inRange ? .4 : yl >= 55 && !inRange ? .2 : 0;
        else if (togo <= 10) p = yl >= 62 && !inRange ? .18 : 0;
        if (yl >= 97 && togo <= 3 && diff <= 0) p += .2;            // fourth and goal from the doorstep
        if (q === 2 && clock < 30 && inRange) p = 0;                  // take the points before the half
        if (diff >= 17 && q >= 3) p *= .4;                             // no need to gamble with a big lead
        go = rand() < clamp(p * (.55 + ag * 1.4) + trail, 0, .95);
      }
      if (!go) {
        if (inRange && !(late && diff < -8 && left < 300)) { kickFG(t, dist); if (tick(5) === 'end') break; continue; }
        // punt: a pooch when the field is short
        const room = 100 - yl, net = clamp(Math.min(41 + (A(off.pn, 'Distance') - 75) * .25 + randn() * 6 + wx.kick * 20, room <= 45 ? room - 8 + randn() * 4 : 99), 20, 60);
        put(t, off.pn, 'punts', 1);
        const tb = yl + net >= 100;
        pl(`${lastNameE(off.pn)} punts ${Math.round(net)} yards${tb ? ', touchback' : room <= 45 && yl + net >= 88 ? ', downed inside the 12' : ''}`, 'punt');
        const land = yl + net; dres = 'Punt'; newDrive(opp(t), tb ? 20 : Math.max(1, Math.round(100 - land))); if (tick(8) === 'end') break; continue;
      }
    }
    let gain = 0, clockUse = 36, turnover = false, td = false, tdTxt = '', pend = null;
    const hurry = (q === 2 && clock < 120) || ((q >= 4 || ot) && lead < 0 && leftR < 300) || (q >= 4 && lead <= 0 && clock < 120), milk = q >= 4 && !ot && lead > 0 && clock < 300;
    if (callPass(t)) {
      // the quarterback drops back
      const po = PO(t), pd = PD(opp(t)), so = off.coach.O, sd = def.coach.D;
      const sackP = clamp((T.sack + (def.rush - off.pblk) * .0032 - (off.poise - 75) * .0012 - (off.mob - 75) * .0008) * (1 + (po.sack || 0)) * (1 + (pd.sack || 0) + (sd.sack || 0)), .015, .15);
      const scramble = clamp(.035 + (off.mob - 75) * .0025, .01, .12);
      tot[t].att += 0;
      if (rand() < sackP) {
        gain = -Math.round(5 + rand() * 5); put(t, off.qb, 'sacked', 1); tot[t].sk++; const skr = pickW(def.rushers); put(opp(t), skr, 'sk', 1); clockUse = 32;
        if (rand() < .1 + wx.fum) { turnover = true; }
        pend = [`${lastNameE(off.qb)} sacked by ${lastNameE(skr)} for a loss of ${-gain}${turnover ? '. Fumble, recovered by ' + opp(t) : ''}`, turnover ? 'to' : 'sack'];
      } else if (rand() < scramble) {
        gain = Math.round(clamp(3 + (off.mob - 75) * .12 + randn() * 4, -2, 30)); put(t, off.qb, 'car', 1); put(t, off.qb, 'ry', gain); tot[t].car++; tot[t].ry += gain; tackleBy(t);
        pend = [`${lastNameE(off.qb)} scrambles ${side3()} for ${gn(gain)}`, 'run'];
      } else {
        const rec = pickW(off.targets.map(([p, w]) => [p, w * Math.pow(Math.max(.3, A(p, 'Route running')) / 75, .9) * (.6 + rand() * .8)]));
        put(t, off.qb, 'att', 1); put(t, rec, 'tgt', 1); tot[t].att++;
        const deepP = clamp(.13 + (off.arm - 75) * .002 + (A(rec, 'Deep threat') - 75) * .002 + (wx.deep || 0) + (po.deep || 0) + (pd.deep || 0) + (so.deep || 0) + (sd.deep || 0), .04, .34);
        const depth = rand() < deepP ? 'deep' : rand() < .36 ? 'mid' : 'short';
        const intP = clamp(T.int + (depth === 'deep' ? .018 : depth === 'mid' ? .006 : -.004) - (off.dec - 75) * .0007 + (def.cover - 75) * .0005 + (def.hawk - 75) * .0003 + (po.int || 0) + (pd.int || 0) + (sd.int || 0), .004, .075);
        if (rand() < intP) {
          const pick = pickW(def.dbs.map(([p, w]) => [p, w * Math.pow(A(p, 'Ball skills') / 75, 3)]));
          turnover = true; tov = `${lastNameE(off.qb)} intercepted`; put(t, off.qb, 'int', 1); tot[t].ints++; put(opp(t), pick, 'dint', 1); clockUse = 10;
          pend = [`${lastNameE(off.qb)} pass ${depth} ${side3()} intended for ${lastNameE(rec)}, INTERCEPTED by ${lastNameE(pick)}`, 'to'];
          gain = depth === 'deep' ? 25 : depth === 'mid' ? 12 : 4;
        } else {
          const base = depth === 'deep' ? .37 : depth === 'mid' ? .58 : .75;
          const cp = clamp(base + T.cmp + (off.acc - 75) * .0035 + (A(rec, 'Route running') - def.cover) * .003 + (A(rec, 'Hands') - 75) * .0015 + wx.pass + e + (po.cmp || 0) + (pd.cmp || 0) + (so.cmp || 0) + (sd.cmp || 0), .15, .93);
          if (rand() < cp) {
            const air = depth === 'deep' ? 20 + Math.round(rand() * 18) : depth === 'mid' ? 9 + Math.round(rand() * 9) : Math.round(rand() * 8) - 2;
            let yac = Math.max(0, Math.round((depth === 'short' ? 3.1 : depth === 'mid' ? 2.1 : 2.3) + (A(rec, 'After the catch') - def.tackle) * .06 + randn() * 2.6));
            if (rand() < .022 + (A(rec, 'After the catch') - 75) * .0008) yac += Math.round(8 + rand() * 26);
            gain = air + yac;
            put(t, off.qb, 'cmp', 1); put(t, rec, 'rec', 1); tot[t].cmp++;
            if (yl + gain >= 100) { gain = 100 - yl; td = true; }
            put(t, off.qb, 'py', gain); put(t, rec, 'recy', gain); tot[t].py += gain;
            if (td) { put(t, off.qb, 'ptd', 1); put(t, rec, 'rectd', 1); tot[t].ptd++; tdTxt = `${lastNameE(rec)} ${Math.round(gain)}-yd TD catch from ${lastNameE(off.qb)}`; } else tackleBy(t);
            clockUse = hurry ? 14 : rand() < .25 ? 9 : 39;
            if (!td && rand() < .005 + wx.fum) turnover = true;
            pend = [`${lastNameE(off.qb)} pass ${depth} ${side3()} to ${lastNameE(rec)} for ${gn(gain)}${td ? ', TOUCHDOWN' : ''}${turnover ? '. Fumble, recovered by ' + opp(t) : ''}`, td ? 'td' : turnover ? 'to' : gain >= 20 ? 'big' : 'pass'];
          } else {
            clockUse = 6;
            const brk = rand() < .36 ? pickW(def.dbs) : null; if (brk) put(opp(t), brk, 'pd', 1);
            pend = [`${lastNameE(off.qb)} pass ${depth} ${side3()} incomplete, intended for ${lastNameE(rec)}${brk ? ' (broken up by ' + lastNameE(brk) + ')' : ''}`, 'inc'];
          }
        }
      }
    } else {
      // the run game
      const rb = off.rbs[1] && rand() < clamp(.42 - (A(off.rbs[0], 'Vision') - A(off.rbs[1], 'Vision')) * .008, .35, .55) ? off.rbs[1] : off.rbs[0];   // most teams share the load
      const ro = PO(t), rd = PD(opp(t));
      const mean = T.ypc + (off.rblk - def.runD) * .045 + ((A(rb, 'Vision') + A(rb, 'Power')) / 2 - 75) * .022 + e * 20 + (wx.k === 'snow' ? -.4 : 0) + (ro.ypc || 0) + (rd.ypc || 0) + (off.coach.O.ypc || 0) + (def.coach.D.ypc || 0);
      const r = rand();
      gain = r < .11 ? -Math.round(rand() * 3) : r < .16 + (A(rb, 'Vision') - 75) * .0006 ? Math.round(10 + rand() * 26) : Math.round(mean + randn() * 2.6);
      if (yl + gain >= 100) { gain = 100 - yl; td = true; }
      put(t, rb, 'car', 1); put(t, rb, 'ry', gain); tot[t].car++; tot[t].ry += gain;
      if (td) { put(t, rb, 'rtd', 1); tot[t].rtd++; tdTxt = `${lastNameE(rb)} ${Math.round(gain)}-yd TD run`; } else tackleBy(t, true);
      clockUse = hurry ? 20 : 41;
      if (!td && rand() < clamp(.006 - (A(rb, 'Ball security') - 75) * .0002 + wx.fum, .001, .02)) turnover = true;
      pend = [`${lastNameE(rb)} runs ${['up the middle', 'left end', 'right end', 'off left tackle', 'off right tackle'][Math.floor(rand() * 5)]} for ${gn(gain)}${td ? ', TOUCHDOWN' : ''}${turnover ? '. Fumble, recovered by ' + opp(t) : ''}`, td ? 'td' : turnover ? 'to' : gain >= 15 ? 'big' : 'run'];
    }
    if (hurry) clockUse = Math.min(clockUse, 18);
    else if (milk && clockUse > 9) clockUse = Math.max(clockUse, 42);   // bleed it: snap late, stay in bounds
    if (dcur) { dcur.n++; dcur.y += gain; }
    if (pend && td) pl(pend[0], pend[1]);
    else if (pend) { const fd = !turnover && yl + gain > 0 && gain >= togo && down <= 4; pl(pend[0] + (fd ? ', first down' : ''), pend[1]); }
    if (td) { scoreTD(t, tdTxt || 'Touchdown'); if (tick(clockUse) === 'end') break; continue; }
    if (turnover) { dres = tov || 'Fumble, lost'; tov = ''; mo[t] = Math.max(-1, mo[t] - .25); mo[opp(t)] = Math.min(1, mo[opp(t)] + .25); newDrive(opp(t), clamp(100 - (yl + gain), 1, 99)); if (tick(clockUse) === 'end') break; continue; }
    yl += gain; if (yl <= 0) { score[opp(t)] += 2; sc.push([fmt(), opp(t), 'Safety']); if (keepLog && plog.length) { const L0 = plog[plog.length - 1]; L0[6] += ', SAFETY'; L0[7] = 'td'; L0[8] = score[a]; L0[9] = score[h]; } dres = 'Safety'; newDrive(t, 30); if (tick(clockUse) === 'end') break; continue; }
    if (gain >= togo) { down = 1; togo = Math.min(10, 100 - yl); } else { down++; togo -= gain; }
    if (down > 4) { mo[t] = Math.max(-1, mo[t] - .15); dres = 'Turnover on downs'; if (keepLog && plog.length) plog[plog.length - 1][6] += '. Turnover on downs'; newDrive(opp(t), 100 - yl); }
    const tk = tick(clockUse);
    if (tk === 'end') {
      // overtime: both teams get a chance, then the next score wins
      if (score[a] === score[h] && !ot) { ot = true; q = 5; clock = 600; otPoss = 0; dres = 'End of regulation'; newDrive(rand() < .5 ? a : h, 30); otPoss = 1; continue; }
      break;
    }
    if (ot && score[a] !== score[h] && otPoss >= 2) break;
  }
  endDrive(dres || 'End of the game');
  if (score[a] === score[h]) { const w = rand() < .5 ? a : h; score[w] += 3; sc.push(['OT', w, 'Walk-off field goal']); ot = true; if (keepLog) { dlog.push({t: w, q: 5, c: 'OT', n: 0, y: 0, r: 'Walk-off field goal', s: [score[a], score[h]]}); plog.push([5, '0:00', w, 4, 0, '', `${lastNameE(S[w].k)} walk-off field goal is good`, 'fg', score[a], score[h]]); } }
  // a plan is for one game: next week starts from the coach's new read, unless you told him to keep it
  if ((a === G.user || h === G.user) && G.gp && !G.gp.lock) G.gp = null;
  const ta = teamRating(a), th = teamRating(h);
  const ba = boxFrom(a, S[a].d, L[a], tot[a]), bh = boxFrom(h, S[h].d, L[h], tot[h]);
  const hurt = HURT.map(x => applyInjury(x.t, x));
  return {a, h, as: score[a], hs: score[h], ot, ba, bh, hurt, wx: wx.k === 'clear' || wx.k === 'dome' ? undefined : wx.k, sc: sc.slice(0, 14), dl: keepLog ? dlog : undefined, pl: keepLog ? plog : undefined,
    gp: keepLog ? {[a]: {off: GP0[a].off, def: GP0[a].def, mine: GP0[a].mine}, [h]: {off: GP0[h].off, def: GP0[h].def, mine: GP0[h].mine}, adj: adj.length ? adj : undefined, tot: {[a]: {py: tot[a].py, ry: tot[a].ry, sk: tot[a].sk}, [h]: {py: tot[h].py, ry: tot[h].ry, sk: tot[h].sk}}} : undefined};
}
// The game's stat lines into season totals and the compact box kept on the game
function boxFrom(t, d, Lt, tt) {
  for (const pos of POS_ORDER) for (const p of d[pos].slice(0, STARTERS[pos])) addStat(p.id, 'gp', 1);
  const starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
  const box = [];
  for (const id in Lt) {
    if (!starters.has(id)) addStat(id, 'gp', 1);
    let row = (id.startsWith('00-00') ? id.slice(5) : id) + ':';
    for (const kk in Lt[id]) { addStat(id, kk, Lt[id][kk]); row += BOXK[kk] + Lt[id][kk]; }
    box.push(row);
  }
  return {py: tt.py, ptd: tt.ptd, rtd: tt.rtd, ints: tt.ints, sk: tt.sk, ry: tt.ry, att: tt.att, cmp: tt.cmp, car: tt.car, box: box.join(';')};
}
// About one starter in a hundred gets hurt each game: most miss a few weeks, some the season.
// Injuries: none while the 2026 first half plays out on autopilot, rare after that, rarer still for quarterbacks.
// Every injury to your team goes in G.injLog so the game can tell you the moment you get control back.
const INJ_TYPES = {short: ['ankle sprain', 'hamstring strain', 'concussion', 'shoulder sprain', 'knee sprain', 'back spasms'], mid: ['high ankle sprain', 'MCL sprain', 'broken hand', 'hamstring tear', 'turf toe'],
  season: ['torn ACL', 'torn Achilles', 'broken leg', 'torn pectoral', 'Lisfranc injury']};
// what a season-ending injury takes from a player the next year: worse with age, worst for running backs and pass rushers
function injuryToll(p) {
  if (!p.injSev) return 0;
  const a = ageAdj(p), base = {'torn ACL': 2, 'torn Achilles': 3.5, 'broken leg': 1.5, 'torn pectoral': 1, 'Lisfranc injury': 2}[p.injSev] || 1.5;
  return base * (a >= 30 ? 1.6 : a >= 27 ? 1.2 : .8) * (p.pos === 'RB' || p.pos === 'EDGE' ? 1.3 : 1);
}
function injuries(t, tr) { return rollInjuries(t, tr.d).map(x => applyInjury(t, x)); }
// who gets hurt in a game, and on which snap: decided before kickoff so the injury plays out during it
function rollInjuries(t, d) {
  const out = [];
  if (G.season === 2026 && (G.phase === 'preseason' || (G.phase === 'season' && G.week < DEADLINE_WEEK))) return out;
  for (const pos of POS_ORDER) for (const p of d[pos].slice(0, STARTERS[pos])) {
    if (pos === 'K' || pos === 'P') continue;
    if (rand() > .0045 * (pos === 'QB' ? .5 : 1) * injMult(t)) continue;
    // older players and running backs break down more often and stay out longer
    const a = ageAdj(p), r = rand() - (a >= 31 ? .04 : 0) - (pos === 'RB' ? .03 : 0), wk = r < .65 ? rint(1, 3) : r < .94 ? rint(4, 7) : 99;
    const T = wk <= 3 ? INJ_TYPES.short : wk <= 7 ? INJ_TYPES.mid : INJ_TYPES.season, type = T[Math.floor(rand() * T.length)];
    out.push({t, p, wk, type, at: rint(6, 150)});
  }
  return out;
}
const injStatus = w => w == null ? null : w === 99 ? 'Season' : w <= 1 ? 'Questionable' : w === 2 ? 'Doubtful' : 'Out';
function applyInjury(t, x) {
  const {p, wk, type} = x, pos = p.pos;
  {
    p.inj = true; p.injW = wk; p.injT = type; p.injS = injStatus(wk);
    if (wk === 99) p.injSev = type;                 // it follows him into next season
    if (t === G.user) {
      (G.injLog = G.injLog || []).push({id: p.id, wk, season: G.season, week: G.week + 1, type});
      G.news.unshift(`${p.n} (${p.pos}) has a ${type}: ${wk === 99 ? 'out for the season' : `out about ${wk} week${wk !== 1 ? 's' : ''}`}.`);
    } else if (p.ovr >= 85 && wk >= 4) G.news.unshift(`${G.teams[t].nick} lose ${p.n} (${p.pos} ${p.ovr}) to a ${type} ${wk === 99 ? 'for the season' : `for about ${plu(wk, 'week')}`}.`);
  }
  return p.id;
}
// game-time decisions: a questionable player usually suits up, a doubtful one rarely does
function gameTimeCalls(w) {
  for (const p of Object.values(G.players)) {
    if (!p.inj || !G.teams[p.tm] || (p.injS !== 'Questionable' && p.injS !== 'Doubtful')) continue;
    const plays = rand() < (p.injS === 'Questionable' ? .6 : .2);
    if (p.tm === G.user) G.news.unshift(plays ? `${p.n} (${p.injS.toLowerCase()}${p.injT ? `, ${p.injT}` : ''}) is active for Week ${w}.` : `${p.n} (${p.injS.toLowerCase()}) is inactive for Week ${w}.`);
    if (plays) { p.inj = false; delete p.injW; delete p.injPre; delete p.injT; delete p.injS; if (CACHE) { delete CACHE.d[p.tm]; delete CACHE.tr[p.tm]; } }
  }
}
function injuryReport(t) {
  return roster(t).filter(p => p.inj).map(p => ({id: p.id, n: p.n, pos: p.pos, ovr: p.ovr, s: p.injS || injStatus(p.injW) || 'Out', type: p.injT || '', wk: p.injW}))
    .sort((a, b) => b.ovr - a.ovr);
}
const simWeek = w => cached(simWeekRaw)(w);
function simWeekRaw(w) {
  const out = [];
  gameTimeCalls(w);
  if (G.teams[G.user]) coachDepth(w);
  for (const [wk, a, h] of seasonGames(G.season)) {
    if (wk !== w) continue;
    const g = simGame(a, h, {wk: w});
    g.wk = w;
    // every play is kept for your latest game; older regular-season games keep their drives and box scores
    if (g.pl) for (const x of G.results[G.season]) if (x.pl && !x.po) delete x.pl;
    G.results[G.season].push(g);
    chemGame(g); fanGame(g); gmGame(g); pressAfterGame(g, w);
    out.push(g);
  }
  planWeek(out);
  weekNews(w, out);
  midseasonFirings(w);
  tradeRequests(w);
  if (G.teams[G.user]) coachMail(w);
  inSeasonGrowth(w);
  for (const p of Object.values(G.players)) if (p.injW !== undefined && p.injW !== 99) { p.injW--; if (p.injW <= 0) { p.inj = false; delete p.injW; delete p.injPre; delete p.injT; delete p.injS; } else p.injS = injStatus(p.injW); }
  G.week = w;
  // the league's own trades: a trickle early, a rush the week of the deadline
  if (w < DEADLINE_WEEK && w >= 2 && rand() < .28) aiTradeWindow(1);
  else if (w === DEADLINE_WEEK) aiTradeWindow(2 + Math.floor(rand() * 3));
  return out;
}
function simTo(week) { while (G.week < week) simWeek(G.week + 1); }
const DEADLINE_WEEK = 9;

// ---------- standings / playoffs ----------
function sortTeams(ts) {
  return ts.slice().sort((x, y) => {
    const a = record(x, G.season), b = record(y, G.season);
    const pa = a.w / Math.max(1, a.w + a.l), pb = b.w / Math.max(1, b.w + b.l);
    if (pb !== pa) return pb - pa;
    const da = a.dw / Math.max(1, a.dw + a.dl), db = b.dw / Math.max(1, b.dw + b.dl);
    if (G.teams[x].div === G.teams[y].div && db !== da) return db - da;
    const ca = a.cw / Math.max(1, a.cw + a.cl), cb = b.cw / Math.max(1, b.cw + b.cl);
    if (cb !== ca) return cb - ca;
    return (b.pf - b.pa) - (a.pf - a.pa);
  });
}
function divisions() {
  const d = {};
  for (const t of teamList()) { const k = G.teams[t].div; (d[k] = d[k] || []).push(t); }
  for (const k in d) d[k] = sortTeams(d[k]);
  return d;
}
function seeds(conf) {
  const divs = divisions();
  const winners = sortTeams(Object.keys(divs).filter(k => k.startsWith(conf)).map(k => divs[k][0]));
  const rest = sortTeams(teamList().filter(t => G.teams[t].conf === conf && !winners.includes(t))).slice(0, 4);
  return [...winners, ...rest]; // 8 seeds, no byes (21-0 rules)
}
function startPlayoffs() {
  const P = {round: 0, rounds: [], seeds: {AFC: seeds('AFC'), NFC: seeds('NFC')}, alive: {}, champ: null, elim: {}};
  for (const c of ['AFC', 'NFC']) P.alive[c] = P.seeds[c].slice();
  G.playoffs[G.season] = P;
  return P;
}
const ROUND_NAMES = ['Wild Card', 'Divisional', 'Conference Championship', 'Super Bowl'];
function simPlayoffRound() {
  const P = G.playoffs[G.season];
  if (P.champ) return null;
  const games = [];
  if (P.round < 3) {
    for (const c of ['AFC', 'NFC']) {
      const al = P.alive[c].slice().sort((x, y) => P.seeds[c].indexOf(x) - P.seeds[c].indexOf(y));
      const next = [];
      for (let i = 0; i < al.length / 2; i++) {
        const hi = al[i], lo = al[al.length - 1 - i];
        POSTSEASON = true; let g; try { g = simGame(lo, hi); } finally { POSTSEASON = false; } g.po = ROUND_NAMES[P.round]; g.conf = c;
        G.results[G.season].push(g); games.push(g); fanGame(g); gmGame(g);
        const win = g.hs > g.as ? hi : lo, lose = win === hi ? lo : hi;
        if (hi === G.user || lo === G.user) { const me = hi === G.user, us = me ? g.hs : g.as, them = me ? g.as : g.hs, opp = me ? lo : hi; G.news.unshift(`${ROUND_NAMES[P.round]}: ${us > them ? 'beat' : 'lost to'} the ${G.teams[opp].nick}, ${Math.max(us, them)}-${Math.min(us, them)}.${us > them ? '' : ' Season over.'}`); }
        P.elim[lose] = P.round; next.push(win);
      }
      P.alive[c] = next;
    }
  } else {
    const a = P.alive.AFC[0], n = P.alive.NFC[0];
    POSTSEASON = true; let g; try { g = simGame(a, n, {neutral: true}); } finally { POSTSEASON = false; } g.po = 'Super Bowl';
    G.results[G.season].push(g); games.push(g); fanGame(g); gmGame(g);
    P.champ = g.hs > g.as ? n : a;
    if (P.champ === G.user && record(G.user, G.season).l === 0) {
      const nick = G.teams[G.user].nick;
      G.news.unshift(`HISTORY: the ${nick} finish 21-0, the first perfect season of the 17-game era. Nobody had ever won 21 straight in one season.`);
      mail('Owner', `21-0. I have owned this team a long time and I have never felt anything like this. Whatever you need, you have it.`);
      mail('Coach', `Twenty-one games and we never blinked. I'll be telling people about this group for the rest of my life. Thank you for building it.`);
      (G.perfectSeasons = G.perfectSeasons || []).push(G.season);
    }
    { const L = P.champ === a ? n : a, w1 = Math.max(g.as, g.hs), w2 = Math.min(g.as, g.hs); G.news.unshift(P.champ === G.user ? `Super Bowl: you win it all, ${w1}-${w2} over the ${G.teams[L].nick}.` : L === G.user ? `Super Bowl: lost to the ${G.teams[P.champ].nick}, ${w1}-${w2}.` : `Super Bowl: the ${G.teams[P.champ].nick} win it all, ${w1}-${w2} over the ${G.teams[L].nick}.`); }
    P.elim[P.champ === a ? n : a] = 3;
    P.elim[P.champ] = 4;
  }
  P.rounds.push(games);
  P.round++;
  return games;
}
// This round's games before they are played: higher seed at home, the Super Bowl on a neutral field
function playoffMatchups() {
  const P = G.playoffs[G.season]; if (!P || P.champ) return [];
  if (P.round >= 3) return [{conf: 'SB', a: P.alive.AFC[0], h: P.alive.NFC[0], aSeed: P.seeds.AFC.indexOf(P.alive.AFC[0]) + 1, hSeed: P.seeds.NFC.indexOf(P.alive.NFC[0]) + 1, neutral: true}];
  const out = [];
  for (const c of ['AFC', 'NFC']) {
    const al = P.alive[c].slice().sort((x, y) => P.seeds[c].indexOf(x) - P.seeds[c].indexOf(y));
    for (let i = 0; i < al.length / 2; i++) out.push({conf: c, h: al[i], a: al[al.length - 1 - i], hSeed: P.seeds[c].indexOf(al[i]) + 1, aSeed: P.seeds[c].indexOf(al[al.length - 1 - i]) + 1});
  }
  return out;
}
function homeWinP(a, h, neutral) { return 1 - winProbR(teamRating(a), teamRating(h), neutral); }
function inPlayoffs(t) { const P = G.playoffs[G.season]; return P && (P.seeds.AFC.includes(t) || P.seeds.NFC.includes(t)); }
function userFinish(season) {
  const P = G.playoffs[season], t = G.user;
  const r = record(t, season);
  const poW = (G.results[season] || []).filter(g => g.po && (g.a === t || g.h === t) && ((g.h === t) === (g.hs > g.as))).length;
  const poL = (G.results[season] || []).filter(g => g.po && (g.a === t || g.h === t) && ((g.h === t) !== (g.hs > g.as))).length;
  let label = 'Missed playoffs';
  if (P && (P.seeds.AFC.includes(t) || P.seeds.NFC.includes(t))) {
    if (P.champ === t) label = 'Won the Super Bowl';
    else if (P.elim[t] !== undefined) label = 'Lost in the ' + ROUND_NAMES[P.elim[t]];
    else label = 'In the playoffs';
  }
  return {w: r.w + poW, l: r.l + poL, rw: r.w, rl: r.l, label, perfect: r.l === 0 && poL === 0 && P && P.champ === t};
}
function draftOrder(season) {
  season = season || G.season;
  const P = G.playoffs[season];
  const ts = teamList();
  const key = t => {
    const r = record(t, season), pct = r.w / Math.max(1, r.w + r.l);
    const po = P.elim[t] !== undefined ? P.elim[t] + 1 : 0;
    return po * 10 + pct + teamRating(t).ovr / 10000;
  };
  return ts.sort((a, b) => key(a) - key(b));
}

// ---------- offseason ----------
// Once a year, drop what the game no longer needs so the save stays small and the league stays quick:
// free agents nobody will sign, old box scores and drive logs, past draft classes and scouting, long rating
// histories, and tracking for players who are gone. Anyone named in your logs, offers or inbox is kept.
function compact(next) {
  const keep = new Set();
  const walk = o => { if (!o) return; if (typeof o === 'string') { if (G.players[o]) keep.add(o); return; } if (typeof o !== 'object') return; for (const k in o) walk(o[k]); };
  walk([G.trades, G.leagueTrades, G.signings, G.injLog, G.brkLog, G.inbox, G.requests, G.plans, G.offers, G.fa, G.resign, G.prog, G.camp, G.captains, G.campReveal, G.autoFilled, G.depthOrder]);
  // the free-agent pool: young players with a future and real veterans stay; the rest leave the league
  const fa = Object.values(G.players).filter(p => p.tm === 'FA' && !keep.has(p.id) && p.fromTeam !== G.user);
  const stay = p => p.ovr >= 72 || (ageAdj(p) <= 27 && p.ovr >= 60) || ((p.pot || 0) >= 70 && ageAdj(p) <= 24);
  const cut = fa.filter(p => !stay(p));
  const rest = fa.filter(stay).sort((a, b) => (b.ovr + (b.pot || b.ovr) * .3) - (a.ovr + (a.pot || a.ovr) * .3));
  for (const p of [...cut, ...rest.slice(450)]) removePlayer(p.id);
  // rating histories: where he started and the last few changes
  for (const p of Object.values(G.players)) if (p.hist && p.hist.length > 6) p.hist = [p.hist[0], ...p.hist.slice(-5)];
  // results: last season keeps scores and your box scores; older seasons keep only the scores
  for (const yr of Object.keys(G.results || {}).map(Number)) {
    if (yr >= next - 1) { for (const g of G.results[yr]) if (yr < next && g.h !== G.user && g.a !== G.user) delete g.dl; continue; }
    for (const g of G.results[yr]) {
      const mine = g.h === G.user || g.a === G.user;
      delete g.dl; delete g.pl; delete g.sc; delete g.hurt; delete g.wx;
      if (!mine) { delete g.ba; delete g.bh; }
    }
  }
  // stats for players who are gone, from seasons before last
  for (const k of ['stats', 'poStats']) for (const yr of Object.keys(G[k] || {}).map(Number)) if (yr < next - 1) for (const id in G[k][yr]) if (!G.players[id]) delete G[k][yr][id];
  // past drafts: the scouting reports and class lists are done with
  for (const k of ['scouted', 'classes']) if (G[k]) for (const yr of Object.keys(G[k]).map(Number)) if (yr < next) delete G[k][yr];
  // per-player tracking only for players still around
  for (const k of ['form', 'streak', 'startedWk']) if (G[k]) for (const id in G[k]) if (!G.players[id]) delete G[k][id];
  delete G.perfZ;
  if (G.news && G.news.length > 120) G.news.length = 120;
}
// Why a contract does not fit, in plain words, with what to do about it
function capRoomMsg(apy) {
  const room = capSpace(G.user);
  return room < 0 ? `You are $${(-room).toFixed(1)}M over the cap, so you cannot add $${apy.toFixed(1)}M. Restructure a contract or release someone first.`
    : `That is $${apy.toFixed(1)}M a year and you have $${room.toFixed(1)}M of room. Restructure a contract, release someone, or offer less.`;
}
function beginOffseason() {
  const prev = G.season, next = prev + 1;
  G.history[prev] = G.history[prev] || {finish: userFinish(prev), champ: G.playoffs[prev].champ, ovr: teamRating(G.user).ovr};
  hofSeason(prev);
  for (const r of Object.values(G.rel || {})) r.v = Math.round(r.v * .7);
  // where everyone stood when the offseason began, for the review before camp
  { const tm = {}; for (const t of teamList()) tm[t] = teamRating(t).ovr; const S = staffOf(G.user);
    G.offStart = {season: next, ovr: tm[G.user], rank: teamList().filter(t => tm[t] > tm[G.user]).length + 1, ids: roster(G.user).map(p => p.id), tm, staff: {HC: S.HC.id, OC: S.OC.id, DC: S.DC.id}}; }
  coachCarousel(prev);
  G.draftOrder = draftOrder(prev);
  rollCap(next);
  if (G.credit) aiNewLeagueYear();
  G.phase = 'offseason'; G.step = 'resign'; G.season = next; G.week = 0; G.draftDone = false; G.draft = null;
  // a new season: a decision to start someone stands; rotations and showcases end
  for (const id of Object.keys(G.plans || {})) if (G.plans[id].plan !== 'start') delete G.plans[id];
  if (G.chem != null) { const tgt = staffHas(G.user, 'HC', 'Culture builder') ? 68 : staffHas(G.user, 'HC', 'Hothead') ? 55 : 60; G.chem = Math.round(G.chem + (tgt - G.chem) / 3); }
  for (const p of Object.values(G.players)) if (p.opt && p.opt.year === next) { p.cap = p.opt.cap; delete p.opt; }
  for (const p of Object.values(G.players)) if (p.restr && p.restr.left > 0) { p.cap = Math.round((p.cap + p.restr.amt) * 10) / 10; if (--p.restr.left <= 0) delete p.restr; }
  aiOptions();
  settleConditions(prev);
  if (next > 2026) cached(aiTradeWindow)(2 + Math.floor(rand() * 3));
  // the cap: real figures through 2027, then about 7% a year, the league's recent pace
  G.cap[next] = G.cap[next] || Math.round(G.cap[prev] * 1.07 * 10) / 10;
  G.results[next] = G.results[next] || []; G.stats[next] = G.stats[next] || {};
  // last season's box scores: keep your own games, drop the rest so the save stays small
  for (const g of G.results[prev] || []) if (g.a !== G.user && g.h !== G.user) { if (g.ba) delete g.ba.box; if (g.bh) delete g.bh.box; delete g.sc; }
  // picks: every team always holds its picks for the next two drafts
  for (const yr of [next, next + 1]) for (let rd = 1; rd <= ROUNDS; rd++) for (const t of teamList()) if (!G.picks.some(k => k.yr === yr && k.rd === rd && k.orig === t)) G.picks.push({id: `${yr}-${rd}-${t}`, yr, rd, orig: t, owner: t});
  // contracts that step up after this season (extensions, back-loaded deals) now pay their real average
  for (const p of Object.values(G.players)) if (p.apy != null) { if (p.end >= next) p.cap = p.apy; delete p.apy; }
  // progression. Most of a rating's movement happens during the season, on the field. The offseason then asks how much
  // of that was real: a young player's jump mostly sticks, a veteran's bad year or a one-year spike is pulled back toward
  // his track record. Age and development add their own change on top, and the league as a whole does not inflate.
  const prog = [];
  // coaching moves players relative to the league: a good staff is worth something only because others are worse
  const devNorm = (() => { const Y = Object.values(G.players).filter(p => G.teams[p.tm] && ageAdj(p) <= 25); return Y.length ? Y.reduce((s, p) => s + coachDev(p), 0) / Y.length : 1; })();
  const progParts = p => {
    const a = ageAdj(p);
    const st = (G.stats[prev] || {})[p.id], gp = st ? st.gp || 0 : 0;
    const start = p.ovr - (p.inGain || 0), move = p.ovr - start, prior = p.prior || start;
    // how much of the season's move is the real player
    let keep = p.rook || a <= 23 ? .8 : a <= 25 ? .68 : a <= 28 ? .5 : .4;
    if (start >= 86 && move < 0) keep = Math.min(keep, .4);                    // a star's off year does not define him; a star's leap can
    if (move > 0 && prior >= p.ovr - 1) keep = .95;                            // he has been this good before
    if (move < 0 && prior <= p.ovr + 1) keep = .85;                            // he has been this player before
    if (gp < 6) keep = Math.min(keep, .6);                                     // a small sample proves little
    const back = Math.round(move * (keep - 1) * 10) / 10;                     // negative after a hot year, positive after a cold one
    let age = (a <= 22 ? 1.2 : a <= 24 ? .9 : a <= 26 ? .5 : a <= 28 ? .3 : a <= 30 ? 0 : a <= 32 ? -1.1 : a <= 34 ? -2.4 : -3.8 - Math.max(0, a - 35));
    // the first three years are when players grow, whatever their age: an older rookie still gets his jump
    const ex = expOf(p, prev), early = ex <= 3;
    if (early) age = Math.max(age, (ex <= 1 ? 1.3 : ex === 2 ? 1 : .6) * (a <= 24 ? 1 : a <= 26 ? .85 : a <= 28 ? .55 : .3));
    const parts = {age, dev: 0, back, move, inj: -injuryToll(p)};
    if (p.pot > p.ovr) parts.dev = (p.pot - p.ovr) * (early ? .24 * (a <= 26 ? 1 : .65) : a <= 24 ? .22 : a <= 26 ? .14 : .04);
    // a young player who earned snaps and played well grows faster; one who sat all year grows slower
    if (early && gp >= 12) parts.dev += .4; else if (early && gp <= 3 && !p.inj) parts.dev -= .3;
    if (p.devShare && a <= 26) parts.dev = parts.dev * (1 + .7 * Math.min(1, p.devShare / 12)) + Math.min(1, p.devShare / 12);   // a coach plan put him on the field
    // the staff he played for: a teacher speeds him up, an old-school head coach holds young players back
    { const m = coachDev(p) / devNorm; parts.coach = parts.dev > 0 ? Math.round(parts.dev * (m - 1) * 10) / 10 : 0; parts.dev += parts.coach; }
    let d = parts.age + parts.dev + (p.rook ? .6 : 0) + parts.inj;
    if (d > 0 && p.ovr >= 88) d *= p.ovr >= 92 ? .5 : .75;                   // the top is hard to reach and harder to climb
    d += back;
    return {parts, d, prior, start};
  };
  const rostered = Object.values(G.players).filter(p => G.teams[p.tm]);
  const drift = rostered.reduce((s, p) => s + progParts(p).d, 0) / Math.max(1, rostered.length);
  for (const p of Object.values(G.players)) {
    const {parts, prior, start} = progParts(p);
    let d = progParts(p).d - drift * .45 + randn() * (ageAdj(p) >= 25 && ageAdj(p) <= 30 ? .7 : 1);
    d = clamp(Math.round(d), -9, 7);
    const why = parts.inj <= -1.5 && d < 0 ? `Not the same after the ${p.injSev}` : parts.back >= 1.5 && d > 0 ? 'Bounced back' : parts.back <= -1.5 && d < 0 ? 'Came back to earth' : parts.move >= 3 && d >= 0 ? 'Proved it was real'
      : d >= 2 && parts.coach >= .6 && G.staff && G.staff[p.tm] ? `Coached up by ${(p.pos === 'QB' && staffHas(p.tm, 'OC', 'QB whisperer') ? G.staff[p.tm].OC : staffHas(p.tm, 'HC', 'Developer') ? G.staff[p.tm].HC : (OFF_L.includes(p.pos) ? G.staff[p.tm].OC : G.staff[p.tm].DC) || G.staff[p.tm].HC).n}`
      : d <= 0 && parts.coach <= -.4 ? 'Stuck behind the veterans' : d >= 3 && parts.dev >= 1.2 ? 'Development' : d <= -2 && parts.age <= -2.5 ? 'Age decline' : d > 0 ? 'Improved' : d < 0 ? 'Slipped' : 'Steady';
    // the season's story stays on his card: where he started, where he finished
    if (Math.abs(p.inGain || 0) >= 2 && G.teams[p.tm]) { histInit(p, start, prev); p.hist.push([prev, p.ovr, 'End of season']); }
    p.campD = clamp(p.ovr + d, 40, 99) - p.ovr; p.campWhy = why; p.campPrior = prior;
    p.age = Math.round((p.age + 1) * 10) / 10;
    p.inj = false; delete p.injW; delete p.injPre; delete p.injT; delete p.injSev; p.rook = false; delete p.devShare; delete p.inGain;
    // retirement: rare before 30, likely by 36; fringe players go sooner, stars hang on; nobody signing you is a hint
    const ra = p.pos === 'K' || p.pos === 'P' ? p.age - 6 : ageAdj(p);
    let rp = ra >= 36 ? .75 : ra >= 34 ? .45 : ra >= 32 ? .2 : ra >= 30 ? .06 : 0;
    if (p.ovr < 70) rp *= 1.6; else if (p.ovr >= 85) rp *= .5;
    if (p.tm === 'FA' && ra >= 30) rp = Math.max(rp, .5);
    if (rand() < Math.min(.9, rp)) p.retired = true;
  }
  const notable = [];
  for (const p of Object.values(G.players)) if (p.retired) hofRetire(p);
  for (const p of Object.values(G.players)) if (p.retired) { if (p.tm === G.user) prog.push({id: p.id, n: p.n, pos: p.pos, old: p.ovr, now: 0, ret: true}); if (p.tm === G.user || p.ovr >= 80) notable.push(p); removePlayer(p.id); }
  for (const p of notable.sort((a, b) => b.ovr - a.ovr).slice(0, 6)) G.news.unshift(`Retired: ${p.n} (${p.pos}${G.teams[p.tm] ? ', ' + G.teams[p.tm].nick : ''}) hangs it up at ${Math.floor(p.age)}.`);
  G.prog = prog;
  compact(next);
  // expiring
  const exp = Object.values(G.players).filter(p => p.end <= prev && G.teams[p.tm]);
  G.resign = {};
  const tagged = new Set();
  for (const p of exp) {
    if (p.tm === G.user) { G.resign[p.id] = {ask: resignPrice(p), yrs: yearsFor(p), done: null}; continue; }
    const keep = (p.ovr >= 82 ? .8 : p.ovr >= 72 ? .55 : p.ovr >= 62 ? .35 : .15) * (ageAdj(p) >= 32 ? .6 : 1);
    if (rand() < keep) { p.cap = askFor(p); p.end = prev + yearsFor(p); if (p.ovr >= 83) G.news.unshift(`Re-signed: the ${G.teams[p.tm].nick} keep ${p.n} (${p.pos} ${p.ovr}), ${yearsFor(p)} yr at $${p.cap.toFixed(1)}M.`); }
    else if (p.ovr >= 85 && ageAdj(p) <= 30 && !tagged.has(p.tm) && rand() < .7) { tagged.add(p.tm); p.cap = tagPrice(p, 'franchise'); p.end = prev + 1; p.tagN = (p.tagN || 0) + 1; G.news.unshift(`Franchise tag: the ${G.teams[p.tm].nick} keep ${p.n} (${p.pos} ${p.ovr}) for one year at $${p.cap.toFixed(1)}M.`); }
    else { if (p.ovr >= 83) G.news.unshift(`Free agent: ${p.n} (${p.pos} ${p.ovr}) leaves the ${G.teams[p.tm].nick} and hits the market.`); p.fromTeam = p.tm; p.tm = 'FA'; p.cap = 0; }
  }
  G.news.unshift(`${next} offseason is open. Contracts that ended after ${prev} are up for renewal.`);
}
// Every player has a preferred length. Young players charge more to give up their next payday;
// veterans charge more for a short deal and take less per year for security.
function lenFactor(p, yrs) {
  const pref = yearsFor(p), a = ageAdj(p), dl = yrs - pref;
  if (!dl) return 1;
  if (a <= 26) return dl > 0 ? 1 + .05 * dl : 1 + .02 * -dl;
  if (a >= 30) return dl < 0 ? 1 + .06 * -dl : 1 - .025 * dl;
  return 1 + .035 * Math.abs(dl);
}
function resignPrice(p, yrs) { return Math.round(askFor(p) * lenFactor(p, yrs || yearsFor(p)) * .97 * interest(p, G.user).mult * 10) / 10; }
// A free agent's current asking price; players cut late in the offseason get one on the spot.
function askOf(p) { if (!(p.ask > 0)) p.ask = askFor(p); return p.ask; }
function askFor(p) { const m = market(p); return Math.round(m * (1 + (p.ovr >= 80 ? .08 : 0)) * 10) / 10; }
// How long a deal runs: young stars lock in long, aging vets and depth players go year to year, running backs short
function yearsFor(p) {
  const a = ageAdj(p), o = p.ovr;
  if (p.pos === 'K' || p.pos === 'P') return p.age <= 33 ? 4 : p.age <= 37 ? 2 : 1;
  let y = a <= 28 ? 4 : a <= 30 ? 3 : a <= 32 ? 2 : 1;
  if (o >= 87 && a <= 28) y = 5;
  if (p.pos === 'RB') y = Math.min(y, a <= 25 ? 3 : 2);
  if (o < 66) y = 1; else if (o < 72) y = Math.min(y, 2);
  return y;
}
function resignPlayer(id, yes, yrs) {
  const p = G.players[id], r = G.resign[id];
  if (!p || !r || p.tm !== G.user) return;                 // traded away since: not yours to re-sign
  if (yrs) { r.yrs = yrs; r.ask = resignPrice(p, yrs); }
  if (yes) { p.cap = r.ask; p.end = G.season - 1 + r.yrs; r.done = 'signed'; if (p.ovr >= 78) chemShift(1, `Re-signed ${p.n}`); }
  else { p.fromTeam = p.tm; p.tm = 'FA'; p.cap = 0; r.done = 'released'; }
}
// ---------- franchise and transition tags ----------
// one tag a year. Franchise: a one-year deal at the average of the top five salaries at his position, and he cannot leave.
// Transition: the top-ten average, but another team can sign him to an offer sheet and you get to match it
function tagPrice(p, kind) {
  const L = Object.values(G.players).filter(q => q.pos === p.pos && G.teams[q.tm] && q.cap > 0).map(q => q.cap).sort((a, b) => b - a);
  const n = kind === 'transition' ? 10 : 5, top = L.slice(0, n), avg = top.reduce((a, b) => a + b, 0) / Math.max(1, top.length);
  return Math.round(Math.max(avg, (p.cap || 0) * 1.2, 1) * 10) / 10;
}
const tagUsed = () => (G.tags || {})[G.season] || null;
function tagPlayer(id, kind) {
  const p = G.players[id], r = G.resign && G.resign[id];
  if (!p || !r || r.done || p.tm !== G.user) return {ok: false, msg: 'He is not yours to tag.'};
  if (tagUsed()) return {ok: false, msg: `You already used your tag on ${tagUsed().n}.`};
  const price = tagPrice(p, kind);
  if (price > capSpace(G.user) + .001) return {ok: false, msg: capRoomMsg(price)};
  p.cap = price; p.end = G.season; r.done = 'tagged'; r.ask = price; r.yrs = 1; r.kind = kind;
  p.tagN = (p.tagN || 0) + 1;
  (G.tags = G.tags || {})[G.season] = {id, n: p.n, kind, price};
  // stars want long deals: a tag is a year of security he did not get
  const pk = personaOf(p), hit = p.ovr >= 84 && p.pos !== 'K' && p.pos !== 'P' ? (pk === 'Diva' ? 3 : pk === 'Leader' || pk === 'Quiet pro' ? 0 : 1) + (p.tagN >= 2 ? 1 : 0) : 0;
  if (hit) chemShift(-hit, `${p.n} unhappy about the ${kind} tag`);
  G.news.unshift(`The ${G.teams[G.user].nick} put the ${kind} tag on ${p.n} (${p.pos} ${p.ovr}): one year, $${price.toFixed(1)}M.`);
  return {ok: true, price, msg: `${p.n} is tagged: one year at $${price.toFixed(1)}M.${hit ? ' He wanted a long deal and is not thrilled.' : ''}${kind === 'transition' ? ' Another team can still make him an offer you would have to match.' : ''}`};
}
// at the start of free agency, a team with room and a need may sign your transition-tagged player to an offer sheet
function offerSheets() {
  const T = tagUsed(); if (!T || T.kind !== 'transition') return;
  const p = G.players[T.id]; if (!p || p.tm !== G.user) return;
  const yrs = Math.max(3, yearsFor(p)), apy = Math.round(Math.max(T.price * 1.08, askFor(p) * 1.12) * 10) / 10;
  const bidders = teamList().filter(t => t !== G.user && capSpace(t) > apy + 3 && needBoost(t, p) > 1).sort((a, b) => needBoost(b, p) - needBoost(a, p));
  if (!bidders.length || rand() > (p.ovr >= 84 ? .75 : p.ovr >= 78 ? .5 : .25)) return;
  G.fa.decisions.push({id: p.id, t: bidders[0], apy, yrs, mine: {apy: T.price}, match: apy, sheet: true});
  G.news.unshift(`Offer sheet: the ${G.teams[bidders[0]].nick} sign ${p.n} to ${yrs} years at $${apy}M. The ${G.teams[G.user].nick} can match.`);
}
function finishResign() {
  for (const id in G.resign) if (!G.resign[id].done && G.players[id] && G.players[id].tm === G.user) resignPlayer(id, false);
  G.step = 'fa'; startFA();
}
function cutPlayer(id) {
  const p = G.players[id];
  if (!p || p.tm !== G.user) return;
  const left = p.end - G.season + 1;
  const dead = left <= 0 ? 0 : Math.round(p.cap * (left >= 2 ? .5 : .25) * 10) / 10;
  G.dead[G.user] = (G.dead[G.user] || 0) + dead; G.madeDead = (G.madeDead || 0) + dead;
  if (fanFavorite(p)) fanShift(-5, `Released fan favorite ${p.n}`);
  chemShift(chemCut(p), `Released ${p.n}`);
  p.fromTeam = p.tm; p.tm = 'FA'; p.cap = 0; p.end = G.season - 1;
  G.news.unshift(`Released ${p.n}. Dead money: $${dead.toFixed(1)}M.`);
  return dead;
}

// ---------- player interest ----------
// Every player weighs money, winning, his role and loyalty differently. Age sets the base; personality nudges it.
const PERSONAS = ['Follows the money', 'Ring chaser', 'Wants the ball', 'Loyal', 'Coach first', 'City matters'];
// no state income tax: a dollar goes further. Warm weather is an easy sell too
const TAX_FREE = new Set(['MIA', 'JAX', 'TB', 'DAL', 'HOU', 'TEN', 'LV', 'SEA']);
const WARM = new Set(['MIA', 'JAX', 'TB', 'LAC', 'LA', 'ARI', 'LV', 'HOU', 'DAL', 'NO', 'ATL', 'CAR']);
const cityName = t => G.teams[t] ? G.teams[t].name.replace(' ' + G.teams[t].nick, '') : t;
// about a third of players grew up near a team and would like to play there
function homeOf(p) { const h = hashStr('home:' + p.id); if (h % 100 >= 32) return null; const L = teamList(); return L[(h >>> 8) % L.length]; }
function priorities(p) {
  const h = hashStr('pri:' + p.id), a = p.age, kind = h % 6, home = homeOf(p);
  const w = {money: .45, win: a >= 30 ? .32 : a >= 27 ? .22 : .12, role: a <= 27 ? .3 : .14, loyal: .08, coach: .07, scheme: a <= 30 ? .07 : .04, city: .06, home: home ? .06 : 0};
  if (kind === 0) w.money += .2; if (kind === 1) w.win += .2; if (kind === 2) w.role += .2; if (kind === 3) w.loyal += .2;
  if (kind === 4) { w.coach += .12; w.scheme += .08; }
  if (kind === 5) { if (home) w.home += .16; w.city += home ? .06 : .2; }
  const t = Object.values(w).reduce((x, y) => x + y, 0);
  for (const k in w) w[k] = w[k] / t;
  return {w, persona: kind === 5 && home ? 'Wants to go home' : PERSONAS[kind], home};
}
// what a player thinks of a team's coaches: the head coach's record and touch, plus the right coordinator for his position
function coachPull(p, t) {
  const S = staffOf(t); if (!S) return {v: .5, note: 'An unknown staff'};
  const side = OFF_L.includes(p.pos) ? 'OC' : 'DC', young = ageAdj(p) <= 25;
  let v = clamp((S.HC.rat - 64) / 26, 0, 1) * .65 + clamp((S[side].rat - 64) / 26, 0, 1) * .2, why = '';
  if (p.pos === 'QB' && staffHas(t, 'OC', 'QB whisperer')) { v += .25; why = `${surname(S.OC.n)} is a QB whisperer`; }
  else if (young && (staffHas(t, 'HC', 'Developer') || staffHas(t, side, 'Teacher'))) { v += .2; why = 'Your staff develops young players'; }
  else if (staffHas(t, 'HC', 'Motivator') || staffHas(t, 'HC', 'Culture builder')) { v += .12; why = `Players love playing for ${surname(S.HC.n)}`; }
  v = clamp(v, 0, 1);
  return {v, note: why || (v >= .65 ? `He respects ${surname(S.HC.n)}` : v >= .4 ? 'Your staff is fine by him' : 'He is not sold on your coaches')};
}
function cityPull(t) {
  const v = clamp(.3 + ((MARKET[t] || 3) - 2.4) / 7 * .35 + (TAX_FREE.has(t) ? .22 : 0) + (WARM.has(t) ? .12 : 0), 0, 1);
  const bits = [TAX_FREE.has(t) ? 'no state income tax' : '', WARM.has(t) ? 'warm weather' : '', (MARKET[t] || 3) >= 5.5 ? 'a big market' : ''].filter(Boolean);
  return {v, note: bits.length ? `${cityName(t)}: ${bits.join(', ')}` : `${cityName(t)} is not a draw for him`};
}
// How much a player wants to play for team t, from 0 to 100, with the reasons
function interest(p, t) {
  const {w, persona, home} = priorities(p);
  const sit = situation(t);
  const win = sit.status === 'Contender' ? 1 : sit.status === 'Bubble' ? .65 : .25;
  const L = depth(t)[p.pos] || [], n = STARTERS[p.pos];
  const worst = L[n - 1] ? L[n - 1].ovr : 0, rank = L.filter(q => q.id !== p.id && q.ovr > p.ovr).length;
  const role = rank < n || p.ovr > worst ? 1 : rank < n + 1 ? .55 : .2;
  const last = p.fromTeam || (p.tm !== 'FA' ? p.tm : null);
  const loyal = last === t ? 1 : .35;
  const C = coachPull(p, t), Y = cityPull(t), fit = schemeFit(p, t), sch = clamp(.5 + fit * .6, 0, 1), hv = home === t ? 1 : .3;
  const meet = t === G.user && G.fa && G.fa.met && G.fa.met[p.id] ? G.fa.met[p.id].boost / 100 : 0;
  // the locker room: players talk, and a room that is tight makes your team an easier sell (every other team counts as average)
  const room = t === G.user ? chemOf() / 100 : .6;
  const sum = w.win + w.role + w.loyal + w.coach + w.scheme + w.city + w.home;
  const non = clamp(((win * w.win + role * w.role + loyal * w.loyal + C.v * w.coach + sch * w.scheme + Y.v * w.city + hv * w.home) / sum) * .85 + room * .15 + meet, 0, 1);
  const parts = [
    {k: 'Winning', v: win, w: w.win, note: win >= 1 ? 'You are a contender' : win >= .6 ? 'You are on the bubble' : 'You are rebuilding'},
    {k: 'Role', v: role, w: w.role, note: role >= 1 ? 'He would start' : role >= .5 ? 'He would rotate in' : 'He would be a backup'},
    {k: 'Loyalty', v: loyal, w: w.loyal, note: last === t ? 'This is his team' : 'No ties to you'},
    {k: 'Coaches', v: C.v, w: w.coach, note: C.note},
    {k: 'Scheme', v: sch, w: w.scheme, note: `${fitLabel(fit)} for your scheme`},
    {k: 'City', v: Y.v, w: w.city, note: Y.note},
  ];
  if (home) parts.push({k: 'Home', v: hv, w: w.home, note: home === t ? `He grew up a ${G.teams[t].nick} fan` : `He grew up near ${cityName(home)}`});
  if (t === G.user) parts.push({k: 'Locker room', v: room, w: .15, note: room >= .75 ? 'Your locker room has a great reputation' : room >= .55 ? 'Your locker room is solid' : room >= .35 ? 'He has heard your locker room is uneasy' : 'He has heard your locker room is a mess'});
  if (meet) parts.push({k: 'Meeting', v: meet > 0 ? 1 : 0, w: 0, note: meet > 0 ? `Your pitch landed (+${Math.round(meet * 100)})` : `Your pitch missed (${Math.round(meet * 100)})`});
  let mult = 1.15 - .3 * non - (room - .6) * .2;   // a tight room takes up to 8% off what players ask you; a fractured one adds it
  if (w.win >= .3 && win < .3 && p.ovr >= 78) mult += .1; // ring chasers do not join rebuilds cheaply
  if (TAX_FREE.has(t) && w.money >= .4) mult -= .03;      // money guys take a little less where the state takes nothing
  return {score: Math.round(non * 100), mult: Math.round(mult * 100) / 100, parts, persona, w, home};
}

// Free agency: 3 waves. User offers resolve instantly; AI signs between waves.
function startFA() {
  G.fa = {wave: 1, log: [], offers: {}, met: {}, meetings: 0, decisions: []};
  for (const p of Object.values(G.players)) if (p.tm === 'FA') { p.ask = askFor(p); p.want = 1 + (p.ovr >= 80 ? rand() * .18 : rand() * .08); }
  offerSheets();
}
function faPool() { return Object.values(G.players).filter(p => p.tm === 'FA').sort((a, b) => b.ovr - a.ovr); }
// The yearly salary this player takes from you right now, at his preferred length
function faPrice(p, yrs) {
  yrs = yrs || yearsFor(p);
  const wave = G.fa ? G.fa.wave : 1;
  const need = (p.want || 1) * (wave === 1 ? 1 : wave === 2 ? .96 : .9);
  return Math.ceil(p.ask * need * lenFactor(p, yrs) * interest(p, G.user).mult * 10) / 10;
}
// How many other teams have the cap room and the need to chase him
function faSuitors(p) { return teamList().filter(t => t !== G.user && capSpace(t) > p.ask + 4 && needBoost(t, p) > 1).length; }
function contenderBonus(t) { const o = teamRating(t).ovr; return clamp((o - 74) / 100, -.05, .08); }
function offerFA(id, apy, yrs) {
  const p = G.players[id];
  if (!p || p.tm !== 'FA') return {ok: false, msg: 'Already signed elsewhere.'};
  if (apy > capSpace(G.user) + .001) return {ok: false, msg: capRoomMsg(apy)};
  if (roster(G.user).length >= 90) return {ok: false, msg: 'Your offseason roster is full (90). Release someone first.'};
  const price = faPrice(p, yrs);
  if (apy + .001 >= price) {
    p.tm = G.user; p.cap = Math.round(apy * 10) / 10; p.end = G.season - 1 + yrs; p.how = 'Free agent'; p.joined = G.season; if (p.ovr >= 84) fanShift(p.ovr >= 88 ? 5 : 3, `Signed ${p.n}`); poached(p);
    (G.signings = G.signings || []).push({id, n: p.n, pos: p.pos, ovr: p.ovr, apy: p.cap, yrs, from: p.fromTeam || ''});
    G.fa.log.unshift(`${p.n} signed with you: ${yrs} yr, $${p.cap}M per year.`);
    return {ok: true, msg: `${p.n} signed: ${yrs} yr at $${p.cap}M per year.`};
  }
  return {ok: false, msg: `${p.n} turned it down. For ${plu(yrs, 'year')} he wants $${price}M per year.`};
}
// ---------- negotiation ----------
// Each player has a hidden minimum below his asking price. Offers at or above it sign him. Lowballs cost patience;
// when patience runs out he walks for the rest of this window. While you haggle, a rival can sign him.
function negPrice(p, yrs, kind) { return kind === 're' ? resignPrice(p, yrs) : faPrice(p, yrs); }
function negStart(id, kind, yrs) {
  const p = G.players[id]; if (!p) return null;
  G.neg = G.neg || {};
  const key = kind + ':' + id;
  const n = G.neg[key];
  yrs = yrs || (n && n.yrs) || yearsFor(p);
  if (n && n.walked) return n;
  const ask = negPrice(p, yrs, kind);
  if (n && n.yrs === yrs) return n;
  const disc = n ? n.disc : .88 + rand() * .07;
  G.neg[key] = {id, kind, yrs, ask, floor: Math.round(ask * disc * 10) / 10, disc, patience: n ? n.patience : 3, log: n ? n.log : [], walked: false};
  return G.neg[key];
}
function negOffer(id, kind, apy, yrs) {
  const p = G.players[id];
  const n = negStart(id, kind, yrs);
  if (!p || !n) return {ok: false, msg: 'He is no longer available.'};
  if (n.walked) return {ok: false, msg: `${p.n} is done talking to you.`};
  if (kind === 'fa' && p.tm !== 'FA') return {ok: false, msg: `${p.n} already signed with the ${G.teams[p.tm] ? G.teams[p.tm].nick : 'another team'}.`};
  if (apy > capSpace(G.user) + .001) return {ok: false, msg: capRoomMsg(apy)};
  apy = Math.round(apy * 10) / 10;
  const it = interest(p, G.user);
  if (apy + .001 >= n.floor) {
    n.log.push({you: apy, him: 'Deal'});
    if (kind === 're') { resignPlayer(id, true, n.yrs); p.cap = apy; G.resign[id].ask = apy; }
    else {
      p.tm = G.user; p.cap = apy; p.end = G.season - 1 + n.yrs; p.how = 'Free agent'; poached(p);
      (G.signings = G.signings || []).push({id, n: p.n, pos: p.pos, ovr: p.ovr, apy, yrs: n.yrs, from: p.fromTeam || ''});
      G.fa.log.unshift(`${p.n} signed with you: ${n.yrs} yr, $${apy}M per year.`);
    }
    const saved = Math.round((n.ask - apy) * n.yrs * 10) / 10;
    return {ok: true, signed: true, msg: `${p.n} signed: ${n.yrs} yr at $${apy}M per year${saved > .05 ? `. You saved $${saved}M off his ask` : ''}.`};
  }
  const gap = (n.floor - apy) / n.floor;
  n.patience -= gap > .15 ? 2 : 1;
  if (n.patience <= 0) {
    n.walked = true; n.log.push({you: apy, him: 'Walked away'});
    if (kind === 're') { resignPlayer(id, false); return {ok: false, walked: true, msg: `${p.n} felt disrespected and will test free agency.`}; }
    return {ok: false, walked: true, msg: `${p.n} walked away from the table.`};
  }
  // a rival can swoop in while you haggle
  if (kind === 'fa') {
    const rivals = teamList().filter(t => t !== G.user && !posFull(t, p.pos) && capSpace(t) > n.ask + 4 && needBoost(t, p) > 1 && interest(p, t).score >= it.score);
    if (rivals.length && rand() < .12 + .04 * Math.min(4, rivals.length)) {
      const t = rivals[rint(0, rivals.length - 1)];
      p.tm = t; p.cap = Math.round(n.ask * (.95 + rand() * .1) * 10) / 10; p.end = G.season - 1 + yearsFor(p);
      G.fa.log.unshift(`${p.n} (${p.pos} ${p.ovr}) signed with the ${G.teams[t].nick} while you negotiated.`);
      n.log.push({you: apy, him: `Signed with the ${G.teams[t].nick}`});
      return {ok: false, lost: true, msg: `Too slow. ${p.n} signed with the ${G.teams[t].nick}.`};
    }
  }
  const counter = Math.max(n.floor, Math.round((n.ask - (n.ask - apy) * .35) * 10) / 10);
  n.ask = counter;
  const top = it.parts.slice().sort((a, b) => b.w - a.w)[0];
  const line = gap > .15 ? 'That is not a serious offer.' : gap > .07 ? 'We are still apart.' : 'We are close.';
  const why = top.v >= .9 ? ` He likes that ${top.note.toLowerCase()}.` : top.v <= .3 ? ` ${top.note}, so it will cost you.` : '';
  n.log.push({you: apy, him: counter});
  return {ok: false, countered: true, msg: `${line} He will do $${counter}M per year.${why}`};
}
// Trades: when a deal falls short, the other team answers with what would get it done
function counterTrade(partner, give, get) {
  const ev = evalTrade(partner, give, get);
  if (ev.ok || ev.ratio < .55 || ev.fleece) return null;
  const out = [];
  // 1. they name the player they want: one of yours who fills their biggest need
  const named = wantFromYou(partner, give, get);
  if (named) out.push(named);
  // 2. a pick swap: your pick for theirs in the same round, moving them up
  const sw = pickSwap(partner, give, get, ev);
  if (sw) out.push(sw);
  // 3. a conditional pick to bridge a small gap: theirs gets better only if they make the playoffs
  const cd = conditionalBridge(partner, give, get, ev);
  if (cd) out.push(cd);
  // 4. their own first, protected: if it lands in the top 10 they keep it and you get next year's instead
  const pr = protectFirst(partner, give, get, ev);
  if (pr) out.push(pr);
  const add = fillSide(partner, give, get, userPool('all', get));
  if (add && add.length > give.length && add.length - give.length <= 2) out.push({label: 'Add to your side', give: add, get: get.slice()});
  if (get.length > 1) {
    for (const id of get.slice().sort((a, b) => assetValue(a) - assetValue(b))) {
      const g2 = get.filter(x => x !== id);
      if (evalTrade(partner, give, g2).ok) { out.push({label: 'Take less back', give: give.slice(), get: g2}); break; }
    }
  }
  return out.length ? out.slice(0, 3) : null;
}
// The one player of yours they really want: he would start at their biggest need, and the deal clears their bar with him
function wantFromYou(partner, give, get) {
  const needs = teamNeeds(partner).filter(n => n.level !== 'Low').map(n => n.pos);
  const L = roster(G.user).filter(p => !give.includes(p.id) && needs.includes(p.pos) && needBoost(partner, p) > 1 && !hasNTC(p))
    .map(p => ({p, ev: evalTrade(partner, [...give, p.id], get)})).filter(x => x.ev.ok && !x.ev.fleece).sort((a, b) => a.ev.ratio - b.ev.ratio);
  const x = L[0]; if (!x) return null;
  return {label: `They want ${x.p.n}`, give: [...give, x.p.id], get: get.slice(), why: `${x.p.n} would start at ${x.p.pos} for them, their biggest need.`};
}
// Swap picks in the same round and year: yours lands earlier, so they move up and you move down
function pickSwap(partner, give, get, ev) {
  const short = ev.need - ev.vIn; if (short <= 0) return null;
  for (const mine of G.picks.filter(k => k.owner === G.user && !give.includes(k.id))) {
    const theirs = G.picks.find(k => k.owner === partner && k.yr === mine.yr && k.rd === mine.rd && !get.includes(k.id));
    if (!theirs || pickSlot(mine) >= pickSlot(theirs)) continue;
    const e2 = evalTrade(partner, [...give, mine.id], [...get, theirs.id]);
    if (e2.ok && !e2.fleece) return {label: 'Swap picks', give: [...give, mine.id], get: [...get, theirs.id], why: `Your ${pickLabel(mine)} for their ${pickLabel(theirs)}: they move up in round ${mine.rd}.`};
  }
  return null;
}
// A small gap closed with a condition: one of their picks in the deal upgrades a round if they make the playoffs
function conditionalBridge(partner, give, get, ev) {
  if (ev.ratio < .9) return null;
  const pk = get.map(id => pickById(id)).find(k => k && k.owner === partner && k.rd >= 2 && !k.cond);
  if (!pk) return null;
  // try it: the condition makes their pick worth more to you, so they accept a little less elsewhere
  const po = situation(partner).po, save = {...pk};
  pk.cond = {kind: 'po', team: partner, p: Math.round(clamp(po, .05, .95) * 100) / 100, season: G.season};
  const e2 = evalTrade(partner, give, get);
  const ok = e2.ratio >= 1 && !e2.fleece && !e2.issues.length;
  delete pk.cond;
  if (!ok) return null;
  return {label: 'Conditional pick', give: give.slice(), get: get.slice(), cond: {id: pk.id, team: partner, p: Math.round(clamp(po, .05, .95) * 100) / 100}, why: `Their ${pickLabel(save)} becomes a round earlier if they make the playoffs.`};
}
function protectFirst(partner, give, get, ev) {
  if (ev.ratio < .85) return null;
  const pk = get.map(id => pickById(id)).find(k => k && k.rd === 1 && k.orig === partner && k.owner === partner && !k.prot && pickSlot(k) <= 16);
  if (!pk) return null;
  pk.prot = 10; const e2 = evalTrade(partner, give, get); const ok = e2.ratio >= 1 && !e2.fleece && !e2.issues.length; delete pk.prot;
  return ok ? {label: 'Protected first', give: give.slice(), get: get.slice(), prot: {id: pk.id, n: 10}, why: `Their ${pickLabel(pk)} is top-10 protected: if it lands in the top 10 they keep it and you get their next first.`} : null;
}
// When a counter with a condition is accepted, the condition goes on the pick
function applyCond(c) { const k = pickById(c.id); if (k) k.cond = {kind: 'po', team: c.team, p: c.p, season: G.season}; }
function applyProt(c) { const k = pickById(c.id); if (k) k.prot = c.n; }
// Draft day settles protections: a protected first that lands too high goes back, and its new owner gets next year's
function settleProtections() {
  for (const k of G.picks.filter(x => x.yr === G.season && x.prot)) {
    const slot = G.draftOrder.indexOf(k.orig) + 1 + (k.rd - 1) * 32, holder = k.owner;
    if (slot <= k.prot && holder !== k.orig) {
      k.owner = k.orig;
      const nxt = G.picks.find(x => x.yr === G.season + 1 && x.rd === k.rd && x.orig === k.orig);
      if (nxt) nxt.owner = holder;
      G.news.unshift(`The ${G.teams[k.orig].nick} pick landed at #${slot}, inside its protection: they keep it, and the ${G.teams[holder].nick} get their ${G.season + 1} first.`);
    }
    delete k.prot;
  }
}
// A new league year settles last season's conditions
function settleConditions(prev) {
  for (const k of G.picks) if (k.cond && k.cond.season === prev) {
    const P = G.playoffs[prev], made = P && P.elim && Object.prototype.hasOwnProperty.call(P.elim, k.cond.team) || (P && P.champ === k.cond.team);
    if (made && k.rd > 1) { k.rd--; G.news.unshift(`A conditional pick came through: ${pickLabel(k)} after the ${G.teams[k.cond.team].nick} made the playoffs.`); }
    delete k.cond;
  }
}

function aiFAWave() {
  const pool = faPool();
  const ts = teamList().filter(t => t !== G.user).sort(() => rand() - .5);
  for (const t of ts) {
    const signs = G.fa.wave === 3 ? 4 : 2;
    let n = 0;
    for (const p of pool) {
      if (n >= signs) break;
      if (p.tm !== 'FA' || posFull(t, p.pos)) continue;
      const space = capSpace(t);
      const price = Math.round(askOf(p) * (.92 + rand() * .2) * 10) / 10;
      if (price > space - 4) continue;
      if (needBoost(t, p) < 1 && G.fa.wave < 3) continue;
      if (rand() < .55) continue;
      if (interest(p, t).score < 30 && rand() < .6) continue;
      p.tm = t; p.cap = price; p.end = G.season - 1 + yearsFor(p);
      if (p.ovr >= 76) G.fa.log.unshift(`${p.n} (${p.pos} ${p.ovr}) signed with the ${G.teams[t].nick}: $${price}M per year.`);
      n++;
    }
  }
  G.fa.wave++;
  for (const p of faPool()) p.ask = Math.max(1.1, Math.round(askOf(p) * .88 * 10) / 10);
}
function finishFA() {
  for (const d of (G.fa.decisions || []).slice()) faDecide(d.id, false);
  while (G.fa.wave <= 3) faEndWave();
  cached(aiTradeWindow)(1 + Math.floor(rand() * 2));
  G.step = 'draft'; startDraft();
}
// ---------- free agency: meetings, offers and waves ----------
const PITCHES = {win: ['Win now', 'win'], role: ['A starting role', 'role'], money: ['A big payday', 'money'], coach: ['Our coaches', 'coach'], city: ['The city', 'city'], home: ['Come home', 'loyal']};
function faMeet(id, pitch) {
  const p = G.players[id], F = G.fa;
  if (!p || p.tm !== 'FA') return {ok: false, msg: 'He is no longer available.'};
  if (F.met[id]) return {ok: false, msg: `You already met with ${p.n} this wave.`};
  if (F.meetings >= 3) return {ok: false, msg: 'You have used all 3 meetings this wave.'};
  const {w: w0, home} = priorities(p), key = PITCHES[pitch][1];
  const w = {...w0, loyal: w0.loyal + (home === G.user ? w0.home : 0), coach: w0.coach + w0.scheme}; delete w.home; delete w.scheme;
  const order = Object.keys(w).sort((a, b) => w[b] - w[a]);
  let boost = order[0] === key ? 10 : order[1] === key ? 4 : -3;
  let note = boost >= 10 ? 'That is exactly what he wanted to hear.' : boost > 0 ? 'He liked it, but it is not his top concern.' : 'That is not what he cares about.';
  const it = interest(p, G.user);
  if (key === 'win' && situation(G.user).status === 'Rebuilding') { boost = Math.min(boost, 2); note = 'He does not buy it. Your roster says rebuild.'; }
  if (key === 'role' && it.parts[1].v < .5) { boost = Math.min(boost, -2); note = 'He looked at your depth chart. He would not start.'; }
  if (key === 'loyal' && p.fromTeam !== G.user && home !== G.user) { boost = Math.min(boost, -3); note = 'He has no ties to your team.'; }
  if (key === 'loyal' && home === G.user && p.fromTeam !== G.user && boost > 0) note = `He grew up a ${G.teams[G.user].nick} fan. That landed.`;
  if (key === 'coach' && coachPull(p, G.user).v < .4) { boost = Math.min(boost, -2); note = 'He has looked at your staff. He is not impressed.'; }
  if (key === 'city' && cityPull(G.user).v < .4) { boost = Math.min(boost, -2); note = 'He is not sold on the city.'; }
  F.met[id] = {pitch, boost}; F.meetings++;
  return {ok: true, boost, msg: note};
}
// How good an offer looks to the player: money, length and how much he wants that team
function faUtility(p, t, apy, yrs) {
  const {w} = priorities(p);
  const len = 1 - .03 * Math.abs(yrs - yearsFor(p));
  return w.money * (apy / Math.max(.5, p.ask)) * len + (1 - w.money) * interest(p, t).score / 100 * 1.1;
}
function signFA(p, t, apy, yrs) {
  p.tm = t; p.cap = Math.round(apy * 10) / 10; p.end = G.season - 1 + yrs;
  if (t === G.user) {
    p.how = 'Free agent'; p.joined = G.season; if (p.ovr >= 84) fanShift(p.ovr >= 88 ? 5 : 3, `Signed ${p.n}`); poached(p);
    (G.signings = G.signings || []).push({id: p.id, n: p.n, pos: p.pos, ovr: p.ovr, apy: p.cap, yrs, from: p.fromTeam || '', season: G.season});
    G.fa.log.unshift(`${p.n} signed with you: ${yrs} yr, $${p.cap}M per year.`);
  } else if (p.ovr >= 74) G.fa.log.unshift(`${p.n} (${p.pos} ${p.ovr}) signed with the ${G.teams[t].nick}: $${p.cap}M per year.`);
}
const pendingCap = () => Object.values(G.fa.offers || {}).reduce((a, o) => a + o.apy, 0);
// Make an offer. A player who really wants you signs on the spot; otherwise he waits for the end of the wave.
function faOffer(id, apy, yrs) {
  const p = G.players[id], F = G.fa;
  if (!p || p.tm !== 'FA') return {ok: false, msg: 'He is no longer available.'};
  apy = Math.round(apy * 10) / 10;
  const prev = F.offers[id] ? F.offers[id].apy : 0;
  if (apy - prev > capSpace(G.user) - pendingCap() + .001) return {ok: false, msg: `Your open offers already use your cap space. You have $${(capSpace(G.user) - pendingCap() + prev).toFixed(1)}M left to offer.`};
  if (roster(G.user).length >= 90) return {ok: false, msg: 'Your offseason roster is full (90). Release someone first.'};
  const price = faPrice(p, yrs), it = interest(p, G.user);
  if (apy < price * .85) return {ok: false, msg: `${p.n} will not consider that. He is looking for about $${price}M per year over ${plu(yrs, 'year')}.`};
  if (apy + .001 >= price) { delete F.offers[id]; signFA(p, G.user, apy, yrs); return {ok: true, signed: true, msg: `${p.n} signed on the spot: ${yrs} yr at $${apy}M per year.`}; }
  F.offers[id] = {apy, yrs};
  return {ok: true, msg: `Offer in at ${Math.round(apy / price * 100)}% of his ask. ${p.n} will compare it with other teams when wave ${F.wave} ends. Pay $${price}M to sign him now.`};
}
function faCancel(id) { delete G.fa.offers[id]; }
// Free agency talks: every offer gets an answer right away. He signs, he names his number, or he says no.
// His floor sits a little under his ask, lower in later waves, higher when other teams want him.
// Three misses and he is done talking to you until the next wave.
function faFloor(p, yrs) {
  const F = G.fa, base = F.wave === 1 ? .88 : F.wave === 2 ? .85 : .8;
  return faPrice(p, yrs) * (base + Math.min(.04, faSuitors(p) * .008));
}
function faOdds(p, apy, yrs) {
  const price = faPrice(p, yrs), floor = faFloor(p, yrs);
  return apy + .001 >= floor ? (apy + .001 >= price ? 'Signs now' : 'Likely yes') : apy >= floor * .9 ? 'He may counter' : 'Long shot';
}
function faBid(id, apy, yrs) {
  const p = G.players[id], F = G.fa;
  F.tries = F.tries || {}; F.counter = F.counter || {}; F.walked = F.walked || {};
  if (!p || p.tm !== 'FA') return {ok: false, result: 'gone', msg: 'He already signed somewhere else.'};
  apy = Math.round(apy * 10) / 10; yrs = yrs || yearsFor(p);
  if (F.walked[id]) return {ok: false, result: 'walked', msg: `${p.n} is done talking until the next wave.`};
  if (apy > capSpace(G.user) + .001) return {ok: false, result: 'cap', msg: capRoomMsg(apy)};
  if (roster(G.user).length >= 90) return {ok: false, result: 'full', msg: 'Your offseason roster is full (90). Release someone first.'};
  const price = faPrice(p, yrs), floor = faFloor(p, yrs);
  if (apy + .001 >= floor) { delete F.counter[id]; delete F.offers[id]; signFA(p, G.user, apy, yrs); return {ok: true, result: 'signed', apy, yrs, msg: `${p.n} signed: ${yrs} yr at $${apy}M per year.`}; }
  F.tries[id] = (F.tries[id] || 0) + 1;
  if (apy >= floor * .9) {
    // a real back-and-forth: the first counter sits between his floor and his ask; when you move up, he comes down
    const prev = F.counter[id] && F.counter[id].yrs === yrs ? F.counter[id].apy : null;
    const c = prev ? Math.max(Math.ceil(floor * 10) / 10, Math.ceil((prev - (prev - apy) * .4) * 10) / 10) : Math.ceil((floor + (price - floor) * .35) * 10) / 10;
    F.counter[id] = {apy: c, yrs};
    if (F.tries[id] >= 4) F.walked[id] = true;
    const line = !prev ? `Close. He will sign for $${c}M per year over ${yrs} year${yrs !== 1 ? 's' : ''}.`
      : c < prev ? `He came down to $${c}M a year. ${c <= floor + .05 ? 'That is as low as he goes.' : 'Getting close.'}`
      : `He is holding at $${c}M a year.`;
    return {ok: true, result: 'counter', counter: c, yrs, msg: F.walked[id] ? line + ' That is his last word this wave.' : line};
  }
  if (F.tries[id] >= 3) { F.walked[id] = true; return {ok: false, result: 'walked', msg: `${p.n} is insulted and stops taking your calls this wave.`}; }
  return {ok: false, result: 'no', msg: `Not close. He is looking for about $${price}M per year.`};
}
// End the wave: rival teams bid, players choose, and close calls come back to you to match.
function faEndWave() {
  const F = G.fa;
  if (F.wave > 3) return {you: [], lost: []};
  // an offer sheet you never answered: he leaves when the wave ends
  for (const d of (F.decisions || []).filter(x => x.sheet)) faDecide(d.id, false);
  const res = {you: [], lost: [], notable: [], decisions: 0};
  const signedBy = {};
  const pool = faPool().slice(0, 160);
  for (const p of pool) {
    const bids = [];
    for (const t of teamList()) {
      if (t === G.user || (signedBy[t] || 0) >= (F.wave === 3 ? 4 : 2)) continue;
      if (needBoost(t, p) <= 1 && F.wave < 3) continue;
      const apy = Math.round(askOf(p) * (.94 + rand() * .16) * 10) / 10;
      if (capSpace(t) < apy + 3 || rand() < .5) continue;
      bids.push({t, apy, yrs: yearsFor(p), u: 0});
    }
    for (const b of bids) b.u = faUtility(p, b.t, b.apy, b.yrs);
    bids.sort((a, b) => b.u - a.u);
    const mine = F.offers[p.id];
    const uMine = mine ? faUtility(p, G.user, mine.apy, mine.yrs) : -1;
    const best = bids[0];
    if (mine && (!best || uMine >= best.u)) { signFA(p, G.user, mine.apy, mine.yrs); res.you.push({id: p.id, apy: mine.apy, yrs: mine.yrs}); continue; }
    if (mine && best && uMine >= best.u - .12) {
      // close call: the player gives you a chance to match
      const need = (best.u - (uMine - priorities(p).w.money * (mine.apy / p.ask) * (1 - .03 * Math.abs(mine.yrs - yearsFor(p))))) / (priorities(p).w.money * (1 - .03 * Math.abs(best.yrs - yearsFor(p))) / p.ask);
      F.decisions.push({id: p.id, t: best.t, apy: best.apy, yrs: best.yrs, mine, match: Math.ceil(Math.max(need, best.apy) * 10) / 10 + .1});
      res.decisions++;
      continue;
    }
    // the market moves in stages: most players wait for a better offer through the early waves, so wave 2 and 3 still have real starters
    const goNow = F.wave === 1 ? .36 : F.wave === 2 ? .48 : .85;
    if (best && (mine || rand() < goNow)) {
      signFA(p, best.t, best.apy, best.yrs); signedBy[best.t] = (signedBy[best.t] || 0) + 1;
      if (mine || F.met[p.id] || (F.tries && F.tries[p.id])) { res.lost.push({id: p.id, t: best.t, apy: best.apy, yrs: best.yrs, offered: !!mine}); if (mine) G.fa.log.unshift(`${p.n} chose the ${G.teams[best.t].nick} over you.`); }
      else if (p.ovr >= 80) res.notable.push({id: p.id, t: best.t, apy: best.apy, yrs: best.yrs});
      if (p.ovr >= 80) G.news.unshift(`Free agency: ${p.n} (${p.pos} ${p.ovr}) signs with the ${G.teams[best.t].nick}, ${best.yrs} yr at $${best.apy}M.`);
    }
  }
  F.offers = {};
  if (!F.decisions.length) faNextWave();
  return res;
}
function faNextWave() {
  const F = G.fa;
  F.wave++; F.met = {}; F.meetings = 0; F.offers = {}; F.tries = {}; F.counter = {}; F.walked = {};
  for (const p of faPool()) p.ask = Math.max(1.1, Math.round(askOf(p) * .88 * 10) / 10);
}
// Match the rival offer (at the price that wins him) or let him go
function faDecide(id, match) {
  const F = G.fa, i = F.decisions.findIndex(d => d.id === id);
  if (i < 0) return {ok: false, msg: 'That decision is closed.'};
  const d = F.decisions[i], p = G.players[id];
  F.decisions.splice(i, 1);
  let msg;
  if (d.sheet) {
    const room = capSpace(G.user) + p.cap;
    if (match && d.apy <= room + .001) { p.cap = d.apy; p.end = G.season - 1 + d.yrs; msg = `You matched. ${p.n} stays: ${d.yrs} yr at $${d.apy}M per year.`; }
    else { if (fanFavorite(p)) fanShift(-4, `Let ${p.n} walk`); p.fromTeam = G.user; p.tm = 'FA'; p.cap = 0; signFA(p, d.t, d.apy, d.yrs); msg = match ? `You could not fit $${d.apy}M. ${p.n} leaves for the ${G.teams[d.t].nick}.` : `${p.n} leaves for the ${G.teams[d.t].nick}.`; }
    return {ok: true, msg};
  }
  if (match && d.match <= capSpace(G.user) + .001 && roster(G.user).length < 90) { signFA(p, G.user, d.match, d.yrs); msg = `You matched. ${p.n} signed: ${d.yrs} yr at $${d.match}M per year.`; }
  else { signFA(p, d.t, d.apy, d.yrs); msg = match ? `You could not fit $${d.match}M under the cap. ${p.n} signed with the ${G.teams[d.t].nick}.` : `${p.n} signed with the ${G.teams[d.t].nick}.`; }
  if (!F.decisions.length) faNextWave();
  return {ok: true, msg};
}

// Draft: 7 rounds. The real 2027 big board covers the first 150 picks; the late rounds come from a generated tail.
function startDraft() {
  settleProtections();
  const order = [];
  for (let rd = 1; rd <= ROUNDS; rd++) for (let i = 0; i < 32; i++) {
    const orig = G.draftOrder[i];
    const pk = G.picks.find(x => x.yr === G.season && x.rd === rd && x.orig === orig);
    order.push({no: (rd - 1) * 32 + i + 1, rd, orig, owner: pk ? pk.owner : orig, pickId: pk && pk.id, sel: null});
  }
  G.draft = {order, at: 0, pool: scoutedClass(G.season).map(p => Object.assign({}, p))};
}
// Draft classes. 2027 is the real class. Later classes are generated: same size, the real mix of positions,
// and invented names, since those players have not been ranked yet.
const ROUNDS = 7, CLASS_SIZE = 260;
const CLASS_MIX = [['QB', 9], ['RB', 10], ['WR', 21], ['TE', 9], ['OT', 13], ['IOL', 13], ['EDGE', 17], ['DT', 15], ['LB', 12], ['CB', 19], ['S', 11], ['K', 1]];
const FIRST = ['Jaylen', 'Marcus', 'Tyler', 'Jordan', 'Caleb', 'Malik', 'Elijah', 'Isaiah', 'Cameron', 'Xavier', 'Darius', 'Trey', 'Mason', 'Logan', 'Bryce', 'Kendrick', 'Andre', 'Devin', 'Jalen', 'Micah', 'Owen', 'Carson', 'Quentin', 'Rashad', 'Tavion', 'Nolan', 'Gavin', 'Javon', 'Cole', 'Desmond', 'Keon', 'Landon', 'Dominic', 'Terrell', 'Brady', 'Amari', 'Zion', 'Corey', 'Myles', 'Jace',
  'Damon', 'Tre', 'Kobe', 'Jamal', 'Darnell', 'Austin', 'Hunter', 'Chase', 'Wyatt', 'Brock', 'Garrett', 'Reggie', 'Cedric', 'Dante', 'Jahmir', 'Kamari', 'Ty', 'Lamar', 'DeShawn', 'Jamarcus', 'Omari', 'Khalil', 'Tariq', 'Nate', 'Grant', 'Spencer', 'Blake', 'Colby', 'Drew', 'Evan', 'Jaden', 'Kaden', 'Zach', 'Luke', 'Sam', 'Ben', 'Will', 'Jack', 'Henry', 'Elliot',
  'Josiah', 'Ezekiel', 'Malachi', 'Gideon', 'Jabari', 'Kwame', 'Emeka', 'Tobi', 'Sione', 'Kalani', 'Tevita', 'Mateo', 'Diego', 'Rico', 'Marco', 'Andres', 'Bryson', 'Kingston', 'Ahmad', 'Idris', 'Rodney', 'Vernon', 'Clarence', 'Maurice', 'Lorenzo', 'Julius', 'Dorian', 'Everett', 'Silas', 'Rhett', 'Beau', 'Cade', 'Tanner', 'Colt', 'Reid', 'Shane', 'Troy', 'Jett', 'Rome', 'Saquan',
  'Quinton', 'Deion', 'Javion', 'Kyren', 'Treyvon', 'Ladarius', 'Demarcus', 'Cortez', 'Isaac', 'Simeon'];
const LAST = ['Washington', 'Carter', 'Brooks', 'Mitchell', 'Coleman', 'Hayes', 'Price', 'Bennett', 'Sanders', 'Jenkins', 'Porter', 'Ellis', 'Reed', 'Graham', 'Fields', 'Hunter', 'Dixon', 'Wallace', 'Burke', 'Holloway', 'Freeman', 'Stewart', 'Barnes', 'Fletcher', 'Lawson', 'Moss', 'Tate', 'Vaughn', 'Rhodes', 'McCoy', 'Shaw', 'Pruitt', 'Calloway', 'Whitfield', 'Booker', 'Ingram', 'Dawson', 'Kirkland', 'Lockett', 'Pryor',
  'Okafor', 'Adebayo', 'Mensah', 'Nwosu', 'Tuilagi', 'Fonoti', 'Mauga', 'Faleolo', 'Alvarez', 'Delgado', 'Navarro', 'Castillo', 'Romero', 'Guerrero', 'Lindqvist', 'Kowalski', 'Novak', 'Brennan', 'Gallagher', 'Doherty', 'Whitaker', 'Hollins', 'Cromartie', 'Batiste', 'Thibodeaux', 'Fontenot', 'Landry', 'Broussard', 'Guidry', 'Boudreaux', 'Pickett', 'Sutton', 'Merriweather', 'Ashford', 'Gaines', 'Hollis',
  'Strickland', 'McNeal', 'Overstreet', 'Truitt', 'Cheatham', 'Bledsoe', 'Kearse', 'Swanigan', 'Hairston', 'Bynum', 'Ware', 'Cobb', 'Odom', 'Tillman', 'Whitlock', 'Blount', 'Holcomb', 'Ridley', 'Pittman', 'Spurlock', 'Mabry', 'Langston', 'Fenwick', 'Hargrove', 'Stallworth', 'Weathers', 'Pendleton', 'Crutchfield', 'Hightower', 'Lyles', 'Garland', 'Easley', 'Kimbrough', 'Rucker', 'Dorsey', 'Arrington',
  'Shepard', 'Haskins', 'McGill', 'Prater', 'Vance', 'Thornburg', 'Ogletree', 'Battle', 'Peoples', 'Stokes'];
// Every generated name comes from a fixed shuffle of first x last, a fresh stretch of it for each year,
// so an invented player never shares a name with another one, or with a real player.
const REAL_NAMES = new Set(); let NAMEDATA = null;
function genName(yr, slot) {
  const DATA = NAMEDATA;
  if (!REAL_NAMES.size && DATA) { for (const a of DATA.players || []) REAL_NAMES.add(a[1]); for (const a of DATA.prospects || []) REAL_NAMES.add(a[2]); for (const L of Object.values(DATA.classes || {})) for (const a of L) REAL_NAMES.add(a[2]); }
  const F = FIRST.length, N = F * LAST.length;
  for (let k = 0; ; k++) {
    const i = ((((Math.max(0, yr - 2026) * 500 + slot + k * 7) * 7919 + 1237) % N) + N) % N;
    const n = FIRST[i % F] + ' ' + LAST[Math.floor(i / F)];
    if (!REAL_NAMES.has(n) || k > 40) return n;
  }
}
// a street free agent signed to fill a hole: a name nobody in the league has
function fillName() {
  const taken = new Set(Object.values(G.players).map(p => p.n));
  G.fillN = (G.fillN || 0);
  for (let k = 0; k < 200; k++) { const n = genName(G.season, 380 + (G.fillN++ % 120)); if (!taken.has(n)) return n; }
  return genName(G.season + 40, G.fillN++);
}
const SCHOOLS = ['Alabama', 'Ohio State', 'Georgia', 'Texas', 'Michigan', 'LSU', 'Oregon', 'Penn State', 'Notre Dame', 'Clemson', 'USC', 'Florida', 'Miami', 'Oklahoma', 'Tennessee', 'Texas A&M', 'Auburn', 'Washington', 'Utah', 'Iowa', 'Wisconsin', 'Florida State', 'Ole Miss', 'Missouri', 'Kansas State', 'Arizona State', 'Boise State', 'Louisville', 'Colorado', 'TCU'];
function genClass(yr, from, count) {
  from = from || 1; count = count || CLASS_SIZE;
  const rng = makeRng(hashStr('class' + yr + from + G.user)), pick = a => a[Math.floor(rng() * a.length)];
  const total = CLASS_MIX.reduce((a, [, n]) => a + n, 0), pos = () => { let r = rng() * total; for (const [p, n] of CLASS_MIX) { if ((r -= n) < 0) return p; } return 'WR'; };
  const used = new Set(), out = [];
  for (let i = 0; i < count; i++) { const n = genName(yr, from - 1 + i); let ps = pos(); while (ps === 'K' && from + i < 120) ps = pos(); used.add(n); out.push([from + i, ps, n, pick(SCHOOLS)]); }   // kickers go on day 3
  return out;
}
// Real names for the classes after 2027, from the recruiting rankings: the stars of today's college and high school
// classes, mixed into a full generated board. A recruiting rank is not a draft rank, so each lands near his ranking
// but not on it. Later years get a few Easter eggs.
const EGGS = {
  2029: [{n: 'Willie Beamen', pos: 'QB', sch: 'Miami (Sharks practice squad)', rank: 26, note: 'Throws through a wall, calls his own plays, and has a rap album dropping on draft day.', forty: 4.52, hype: 80}],
  2030: [{n: 'Forrest Gump', pos: 'WR', sch: 'Alabama', rank: 44, note: 'Fastest player anybody has ever timed. Runs until somebody tells him to stop. Bring the playbook in small words.', forty: 4.21, hype: 75}],
  2031: [{n: 'Bobby Boucher', pos: 'LB', sch: 'South Central Louisiana State', rank: 12, note: 'Tackles like a truck. Plays angry. Brings his own water. Mama says the NFL is the devil.', forty: 4.55, hype: 70},
         {n: 'Ray "Laces Out" Finkle', pos: 'K', sch: 'Collier County', rank: 118, note: 'Big leg, bigger grudge. Insists the laces face out on every hold.', forty: 5.1, hype: 40}],
  2032: [{n: 'Baby Gronk', pos: 'TE', sch: 'Viral Prep Academy', rank: 6, note: 'Hyped since the fifth grade. Has more followers than half the league. The ceiling, they say, is limitless.', forty: 4.6, hype: 99},
         {n: 'Tim Riggins', pos: 'RB', sch: 'Dillon Panthers (TX)', rank: 63, note: 'Runs downhill and never skips leg day. Texas forever.', forty: 4.54, hype: 55}],
  2033: [{n: 'Paul Crewe', pos: 'QB', sch: 'Allenville State', rank: 30, note: 'A former league MVP with a complicated past, back for one more shot. Somehow still eligible.', forty: 4.7, hype: 88}],
};
// Below the ranked recruits, every board fills with real college players from the 2026 rosters. Each one enters
// the draft the year a model picked for him (tools/collegerosters.py): starters on contenders leave early, backups
// on stacked rosters wait their turn, injured and redshirted players stay longer. A row's fifth field is his path.
function classFor(yr) {
  G.classes = G.classes || {};
  if (G.classes[yr]) return G.classes[yr];
  const pool = (POOL[yr] || POOL[String(yr)] || []).slice(), rng = makeRng(hashStr('real' + yr + G.user));
  if (yr === 2027) {
    const tail = genClass(2027, G.prospects.length + 1, CLASS_SIZE - G.prospects.length);
    pool.slice(0, tail.length).forEach(([pos, n, sch, path], i) => { tail[i] = [tail[i][0], pos, n, sch, path]; });
    return (G.classes[2027] = [...G.prospects, ...tail]);
  }
  const base = genClass(yr), real = ((G.realClasses || {})[yr] || (G.realClasses || {})[String(yr)] || []).slice();
  const eggs = EGGS[yr] || [], eggAt = new Set(eggs.map(e => e.rank));
  for (const e of eggs) base[e.rank - 1] = [e.rank, e.pos, e.n, e.sch];
  // recruiting rank to draft rank: around 2.2x the recruit rank (only the very best are listed), with a lot of spread.
  // College players without a recruiting rank start lower, in the order the model rated them.
  const step = (CLASS_SIZE - 10) / Math.max(pool.length, CLASS_SIZE - real.length);
  const ranked = [...real.map(([rr, pos, n, sch, path]) => ({s: (rr * 2.2 + 1) * Math.exp((rng() + rng() + rng() - 1.5) * .7), row: [pos, n, sch, path]})),
    ...pool.map((row, i) => ({s: (10 + i * step) * Math.exp((rng() + rng() - 1) * .35), row}))].sort((a, b) => a.s - b.s);
  // a full class of real names fills the board top to bottom; a thin one (years out) keeps generated players in the gaps
  const dense = ranked.length >= 150;
  let r = 0;
  for (const {s: sc, row: [pos, n, sch, path]} of ranked) {
    r = dense ? r + 1 : Math.max(r + 1, Math.round(sc));
    while (eggAt.has(r)) r++;
    if (r > base.length) break;
    base[r - 1] = path ? [r, pos, n, sch, path] : [r, pos, n, sch];
  }
  return (G.classes[yr] = base);
}
// A class is scouted once, the first time anyone looks, so the big board does not change between visits
function scoutedClass(yr) {
  G.scouted = G.scouted || {};
  const C = classFor(yr), have = G.scouted[yr] || [];
  if (have.length < C.length) G.scouted[yr] = have.concat(C.slice(have.length).map(([rank, pos, n, sch, path]) => scoutProspect(path ? {rank, pos, n, sch, path} : {rank, pos, n, sch})));
  return G.scouted[yr];
}
// Every prospect has a true rating, hidden until he is drafted, and a scouting range that can be wrong.
const MEAS = {QB: [74, 6, 218, 14, 4.78], RB: [70.5, 4, 210, 14, 4.48], WR: [72.5, 6, 198, 18, 4.45], TE: [76.5, 3, 248, 14, 4.68], OT: [77.5, 3, 315, 16, 5.2],
  IOL: [75.5, 3, 312, 14, 5.25], EDGE: [75.5, 4, 255, 18, 4.65], DT: [75, 4, 302, 18, 4.98], LB: [73.5, 3, 236, 12, 4.6], CB: [71.5, 4, 192, 12, 4.44], S: [72, 4, 204, 12, 4.5], K: [72, 4, 200, 20, 5], P: [74, 4, 210, 20, 5]};
const TRAITS = {QB: ['Arm strength', 'Accuracy', 'Pocket poise', 'Mobility', 'Reads defenses'], RB: ['Vision', 'Burst', 'Contact balance', 'Pass catching', 'Pass protection'],
  WR: ['Route running', 'Hands', 'Deep speed', 'Yards after catch', 'Contested catches'], TE: ['Blocking', 'Hands', 'Seam speed', 'Route running', 'Red zone target'],
  OT: ['Pass sets', 'Anchor', 'Run blocking', 'Length', 'Footwork'], IOL: ['Anchor', 'Run blocking', 'Pulling', 'Hand fighting', 'Awareness'],
  EDGE: ['First step', 'Bend', 'Power rush', 'Run defense', 'Motor'], DT: ['Penetration', 'Run stopping', 'Power', 'Hand usage', 'Motor'],
  LB: ['Range', 'Tackling', 'Coverage', 'Blitzing', 'Instincts'], CB: ['Man coverage', 'Zone instincts', 'Ball skills', 'Speed', 'Press'], S: ['Range', 'Ball skills', 'Tackling', 'Versatility', 'Instincts'],
  K: ['Leg strength', 'Accuracy', 'Clutch', 'Consistency', 'Kickoffs'], P: ['Hang time', 'Placement', 'Leg strength', 'Consistency', 'Directional']};
function eggOf(n) { for (const L of Object.values(EGGS)) for (const e of L) if (e.n === n) return e; return null; }
function scoutProspect(pr) {
  const egg = eggOf(pr.n);
  const h = hashStr('pros:' + pr.n), r = k => ((h >>> k) % 1000) / 1000;
  const ovr = Math.round(clamp(75 - .1 * pr.rank + randn() * 3.2, 50, 84));
  const est = ovr + randn() * 3;                       // what scouts think, give or take
  const width = 3 + Math.min(4, pr.rank / 30);
  const m = MEAS[pr.pos] || MEAS.LB;
  const ht = Math.round(m[0] + (r(1) - .5) * m[1]), wt = Math.round(m[2] + (r(5) - .5) * m[3]);
  const forty = egg && egg.forty ? egg.forty : Math.round((m[4] + (r(9) - .5) * .22) * 100) / 100;
  const tl = (TRAITS[pr.pos] || TRAITS.LB).slice();
  const traits = [tl.splice(h % tl.length, 1)[0], tl.splice((h >>> 3) % tl.length, 1)[0]];
  const weak = tl[(h >>> 6) % tl.length];
  // prospects' ceilings follow the consensus big board: the higher he ranks, the more room scouts see
  // and every class has a few with star upside: most top picks are good players, some become great ones
  const star = r(13) < (pr.rank <= 10 ? .45 : pr.rank <= 32 ? .25 : pr.rank <= 100 ? .1 : .03) ? 5 + Math.round(r(17) * 7) : 0;
  const pot = clamp(Math.round(ovr + 3 + (pr.rank <= 10 ? 9 : pr.rank <= 32 ? 7 : pr.rank <= 64 ? 4 : 2) + star + randn() * 1.5), ovr, 98);
  return Object.assign(pr, {ovr, pot, lo: Math.round(est - width), hi: Math.round(est + width), est: Math.round(est), ht: `${Math.floor(ht / 12)}'${ht % 12}"`, wt, forty, traits, weak,
    potGrade: egg ? 'High' : pot - est >= 10 ? 'High' : pot - est >= 6 ? 'Medium' : 'Low', potWhy: egg ? egg.note : `big board #${pr.rank}, ${pr.sch}`, egg: egg ? egg.note : undefined, round: pr.rank <= 32 ? '1st round' : pr.rank <= 64 ? '2nd round' : pr.rank <= 100 ? '3rd round' : 'Day 3'});
}
const draftVerdict = (ovr, lo, hi) => ovr > hi ? 'Steal' : ovr < lo ? 'Bust' : 'As projected';
function rookieOvr(rank) { return Math.round(clamp(72 - .1 * rank + randn() * 2.5, 50, 79)); }
function rookieCap(no) { return Math.round(Math.max(1.0, 11.5 * Math.exp(-.045 * (no - 1)) + .9) * 10) / 10; }
function makePick(prospect) {
  const D = G.draft, slot = D.order[D.at];
  const id = (G.season === 2027 ? 'R27-' : `R${G.season % 100}-`) + prospect.rank;
  if (prospect.ovr == null) scoutProspect(prospect);
  const verdict = draftVerdict(prospect.ovr, prospect.lo, prospect.hi);
  addPlayer({id, draftYr: G.season, n: prospect.n, pos: prospect.pos, tm: slot.owner, age: Math.round((21 + (hashStr('age' + prospect.n) % 26) / 10) * 10) / 10, ovr: prospect.ovr, pot: prospect.pot, potWhy: `drafted #${slot.no}, ${prospect.sch}`, prior: prospect.ovr, cap: rookieCap(slot.no), end: G.season + 3, st25: `${prospect.sch} (big board #${prospect.rank})`, st26: '', inj: false, rook: true, draft: slot.no, how: slot.owner === G.user ? 'Draft' : undefined,
    proj: [prospect.lo, prospect.hi], camp: 1, tr: prospect.traits, verdict, r1: slot.no <= 32 ? [G.season, slot.no] : undefined, prod: -1, hype: eggOf(prospect.n) ? eggOf(prospect.n).hype : Math.max(10, Math.round(70 - slot.no * .5)), egg: prospect.egg, hist: [[G.season, prospect.ovr, `Drafted #${slot.no}, scouts said ${prospect.lo}-${prospect.hi}`]]});
  slot.sel = {id, n: prospect.n, pos: prospect.pos, sch: prospect.sch, rank: prospect.rank, ovr: prospect.ovr, lo: prospect.lo, hi: prospect.hi, verdict};
  if (slot.owner === G.user) G.news.unshift(`Draft: you take ${prospect.n} (${prospect.pos}, ${prospect.sch}) at #${slot.no}.`);
  else if (slot.no <= 3) G.news.unshift(`Draft: the ${G.teams[slot.owner].nick} take ${prospect.n} (${prospect.pos}, ${prospect.sch}) at #${slot.no}.`);
  D.pool = D.pool.filter(x => x !== prospect);
  if (slot.pickId) G.picks = G.picks.filter(x => x.id !== slot.pickId);
  D.at++;
}
// nobody drafts three quarterbacks or two kickers in one class, or piles onto a position that is already full
function draftFit(owner, p) {
  const D = G.draft, took = D.order.filter(o => o.owner === owner && o.sel && o.sel.pos === p.pos).length;
  const have = roster(owner).filter(q => q.pos === p.pos).length, kp = p.pos === 'K' || p.pos === 'P';
  return -took * (p.pos === 'QB' ? 30 : kp ? 80 : 7) - Math.max(0, have - (IDEAL[p.pos] || 3)) * 4 - (kp && D.at < 100 ? 60 : kp && D.at < 150 ? 25 : 0) - (kp && have >= 1 ? 40 : 0);
}
function aiPick() {
  const D = G.draft, slot = D.order[D.at];
  let best = null, bs = -1e9;
  for (const p of D.pool.slice(0, 20)) {
    const fake = {pos: p.pos, ovr: p.est != null ? p.est : rookieOvr(p.rank)};
    const s = -p.rank + (needBoost(slot.owner, fake) > 1 ? 6 : 0) + randn() * 3 + (p.pos === 'QB' && depth(slot.owner).QB[0] && depth(slot.owner).QB[0].ovr > 82 ? -10 : 0) + ((p.pos === 'RB' || p.pos === 'S') ? -3 : 0) + draftFit(slot.owner, p);
    if (s > bs) { bs = s; best = p; }
  }
  makePick(best || D.pool[0]);
}
function simDraftToUser() {
  const D = G.draft;
  while (D.at < D.order.length && D.order[D.at].owner !== G.user) aiPick();
  return D.at < D.order.length;
}
function finishDraft(opts) {
  const D = G.draft;
  while (D.at < D.order.length) aiPick();   // your remaining picks go the way a sensible scout would take them
  G.draftDone = true;
  G.picks = G.picks.filter(k => k.yr > G.season);   // used picks are spent
  for (const yr of [G.season + 1, G.season + 2]) for (let rd = 1; rd <= ROUNDS; rd++) for (const t of teamList()) if (!G.picks.some(k => k.yr === yr && k.rd === rd && k.orig === t)) G.picks.push({id: `${yr}-${rd}-${t}`, yr, rd, orig: t, owner: t});
  addUndrafted();
  // the interface stops here for the offseason review; camp opens when you move on
  if (opts && opts.review) { G.step = 'review'; return; }
  startCamp();
}
function startCamp() {
  // training camp and the preseason: the rookies' real ratings come out, and everyone else's offseason shows
  G.campReveal = Object.values(G.players).filter(p => p.camp && p.tm === G.user).map(p => p.id);
  for (const p of Object.values(G.players)) delete p.camp;
  runCamp();
  G.step = 'camp';
  aiCleanup();
}
// A player's rating history starts at the rating he had in his first Week 1 here
function histInit(p, start, season) { if (!p.hist || !p.hist.length) p.hist = [[season, start, 'Week 1']]; }
function runCamp() {
  const changes = [];
  for (const p of Object.values(G.players)) {
    if (p.campD == null) continue;
    const old = p.ovr;
    p.ovr = clamp(p.ovr + p.campD, 40, 99);
    p.prior = Math.round((p.campPrior || old) * .6 + p.ovr * .4);
    if (p.pot < p.ovr) p.pot = p.ovr;
    histInit(p, old, G.season - 1); p.hist.push([G.season, p.ovr, p.campWhy || 'Training camp']);
    if (p.tm === G.user) changes.push({id: p.id, n: p.n, pos: p.pos, old, now: p.ovr, why: p.campWhy});
    delete p.campD; delete p.campWhy; delete p.campPrior;
  }
  const up = changes.filter(x => x.now - x.old >= 3).sort((a, b) => (b.now - b.old) - (a.now - a.old)).slice(0, 2), down = changes.filter(x => x.old - x.now >= 3).sort((a, b) => (a.now - a.old) - (b.now - b.old)).slice(0, 1);
  for (const x of [...down, ...up].reverse()) G.news.unshift(`Training camp: ${x.n} (${x.pos}) ${x.now > x.old ? 'up' : 'down'} from ${x.old} to ${x.now}${x.why ? ', ' + x.why.toLowerCase() : ''}.`);
  G.camp = {season: G.season, changes: changes.sort((a, b) => (b.now - b.old) - (a.now - a.old)), rookies: (G.campReveal || []).slice(), retired: (G.prog || []).filter(x => x.ret)};
}
function toCutdown() { G.step = 'cutdown'; }
// Undrafted rookies: the rest of the class plus a wave of camp bodies, all young and cheap
function addUndrafted() {
  const rng = makeRng(hashStr('udfa' + G.season + G.user)), pick = a => a[Math.floor(rng() * a.length)];
  const left = (G.draft ? G.draft.pool : []).map(x => ({n: x.n, pos: x.pos, ovr: Math.max(48, (x.ovr || 60) - 2), sch: x.sch}));
  const POSN = CLASS_MIX.flatMap(([pos, n]) => Array(n).fill(pos));
  const taken = new Set(Object.values(G.players).map(p => p.n));
  for (let i = 0; i < 120; i++) { const n = genName(G.season, 260 + i); if (taken.has(n)) continue; left.push({n, pos: pick(POSN), ovr: Math.round(50 + rng() * 11), sch: pick(SCHOOLS)}); }
  left.forEach((x, i) => {
    const id = `U${G.season}-${i}`;
    if (G.players[id]) return;
    addPlayer({id, n: x.n, pos: x.pos, tm: 'FA', age: 22 + Math.round(rng() * 10) / 10, ovr: x.ovr, pot: Math.min(80, x.ovr + 4 + Math.round(rng() * 8)), potWhy: `undrafted, ${x.sch}`, prior: x.ovr, cap: 0, end: G.season - 1, st25: '', st26: '', inj: false, rook: true, prod: -1, hype: 5, ask: 0.9, hist: [[G.season, x.ovr, 'Undrafted rookie']]});
  });
}
function aiCleanup() {
  for (const t of teamList()) {
    if (t === G.user) continue;
    // fill holes from FA pool
    const d = depth(t);
    for (const pos of POS_ORDER) {
      while ((d[pos] = depth(t)[pos]).length < MIN_DEPTH[pos]) {
        const fa = faPool().find(p => p.pos === pos);
        if (fa) { fa.tm = t; fa.cap = Math.max(1.1, Math.round(askOf(fa) * .7 * 10) / 10); fa.end = G.season; }
        else { const id = 'G-' + t + pos + rint(1, 1e6); addPlayer({id, n: fillName(), pos, tm: t, age: 25, ovr: 52, cap: 1.1, end: G.season, st25: '', st26: '', inj: false, rook: false}); }
      }
    }
    const keepScore = p => p.ovr + (p.rook ? 6 : 0) + (p.age <= 24 ? 4 : p.age <= 27 ? 2 : p.age <= 29 ? 0 : p.age <= 31 ? -3 : p.age <= 33 ? -6 : -9) - Math.max(0, p.cap - market(p)) * .5;
    // camp: the best undrafted rookies get a shot, like every real team's summer
    faPool().filter(p => p.rook && p.age <= 23.5).sort((a, b) => (b.ovr + (b.pot || b.ovr) / 4) - (a.ovr + (a.pot || a.ovr) / 4)).slice(0, 4).forEach(p => { p.tm = t; p.cap = .9; p.end = G.season + 1; });
    // cut to 53 and under the cap: aging backups and overpaid veterans go first, young cheap players stay
    // roster churn: a veteran backup loses his spot when a younger player is the better value, as on every real team
    const starters = new Set(POS_ORDER.flatMap(pos => depth(t)[pos].slice(0, STARTERS[pos]).map(p => p.id)));
    for (let k = 0; k < 10; k++) {
      const vet = roster(t).filter(p => !starters.has(p.id) && p.age >= 27 && !p.rook && p.pos !== 'K' && p.pos !== 'P').sort((a, b) => keepScore(a) - keepScore(b))[0];
      const kid = vet && faPool().filter(p => p.pos === vet.pos && p.age <= 25).sort((a, b) => keepScore(b) - keepScore(a))[0];
      if (!vet || !kid || keepScore(kid) <= keepScore(vet) + 1) break;
      vet.tm = 'FA'; vet.cap = 0; vet.end = G.season - 1;
      kid.tm = t; kid.cap = Math.max(.9, Math.min(askOf(kid), 2)); kid.end = G.season + 1;
    }
    // nobody carries two kickers, two punters or a fifth quarterback into the season
    for (const [pos, most] of [['K', 1], ['P', 1], ['QB', 3]]) {
      const extra = roster(t).filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(most).sort((a, b) => keepScore(a) - keepScore(b));
      while (roster(t).filter(p => p.pos === pos).length > most && extra.length) aiRelease(t, extra.shift());
    }
    let ros = roster(t).sort((a, b) => keepScore(a) - keepScore(b));
    const counts = {}; for (const p of roster(t)) counts[p.pos] = (counts[p.pos] || 0) + 1;
    for (const p of ros) {
      if (roster(t).length <= ROSTER_MAX && payroll(t) <= G.cap[G.season]) break;
      if (roster(t).length <= ROSTER_MAX && roster(t).length <= 46) break;      // money alone never strips a roster bare
      if (counts[p.pos] <= MIN_DEPTH[p.pos]) continue;
      counts[p.pos]--; aiRelease(t, p);
    }
    aiCapFix(t);
  }
}
// Every AI team plays by the same rules you do: at most 53 players and under the cap. Over the cap, they
// restructure their biggest deals first, then release whoever gives the least for the money, and a release
// leaves the same dead money yours would.
function aiRelease(t, p) {
  const c = cutCost(p);
  if (p.ovr >= 80 && G.news) G.news.unshift(`Released: the ${G.teams[t].nick} let ${p.n} (${p.pos} ${p.ovr}) go${c.save >= 3 ? ` to clear $${c.save.toFixed(1)}M` : ''}.`);
  G.dead[t] = Math.round(((G.dead[t] || 0) + c.dead) * 10) / 10;
  p.fromTeam = t; p.tm = 'FA'; p.cap = 0; p.end = G.season - 1;
}
function aiCapFix(t, final) {
  if (!t || t === G.user || !G.teams[t]) return;
  const cap = G.cap[G.season], inSeason = final || G.phase === 'season' || G.phase === 'deadline';
  const maxN = inSeason ? ROSTER_MAX : 90;                                  // camp rosters run long until final cuts
  const short = () => Math.max(0, 46 - roster(t).length) * .9;            // room the minimum fills will need
  const over = () => payroll(t) + short() > cap;
  if (over()) for (const p of roster(t).filter(x => restrInfoAny(x)).sort((a, b) => restrInfoAny(b).save - restrInfoAny(a).save)) {
    if (!over()) break;
    const r = restrInfoAny(p); p.cap = Math.round((p.cap - r.save) * 10) / 10; p.restr = {amt: r.per, left: r.left};
  }
  for (let k = 0; k < 40 && (over() || roster(t).length > maxN); k++) {
    const d = depth(t), tight = over();
    const counts = {}; for (const p of roster(t)) counts[p.pos] = (counts[p.pos] || 0) + 1;
    const starter = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(p => p.id)));
    const keep = p => p.ovr + (starter.has(p.id) ? 12 : 0) + (ageAdj(p) <= 24 ? 4 : ageAdj(p) >= 31 ? -4 : 0);
    if (tight && roster(t).length <= 46 && roster(t).length <= maxN) break;   // never strip a roster bare for money
    const L = roster(t).filter(p => counts[p.pos] > (MIN_DEPTH[p.pos] || 1) && p.pos !== 'K' && p.pos !== 'P' && !(p.pos === 'QB' && d.QB[0] === p) && (!tight || cutCost(p).save > .9));
    if (!L.length) break;
    const x = L.sort((a, b) => (tight ? keep(a) / Math.max(.5, cutCost(a).save) - keep(b) / Math.max(.5, cutCost(b).save) : keep(a) - keep(b)))[0];
    aiRelease(t, x);
  }
}
function aiCapFixAll() { for (const t of teamList()) aiCapFix(t); }
// The new league year: real teams clear their projected overage in March with restructures, releases and
// extensions before free agency opens. AI teams make the moves the game models, and the rest of the gap is
// taken as done, so the league starts free agency compliant. Your own books stay exactly as they are.
function aiNewLeagueYear() {
  for (const t of teamList()) {
    if (t === G.user) continue;
    aiCapFix(t);
    const over = payroll(t) - G.cap[G.season];
    if (over > 0) G.credit[t] = Math.round(((G.credit[t] || 0) + over + 1) * 10) / 10;
  }
}
function userReady() {
  const issues = [];
  const n = roster(G.user).length;
  if (n > ROSTER_MAX) issues.push(`Cut down to ${ROSTER_MAX} players (you have ${n}).`);
  if (capSpace(G.user) < 0) issues.push(`Get under the ${G.season} cap (you are $${(-capSpace(G.user)).toFixed(1)}M over).`);
  else if (G.phase === 'offseason' && n < ROSTER_MAX && capSpace(G.user) < (ROSTER_MAX - n) * .9) issues.push(`Leave room to fill ${ROSTER_MAX - n} open spots at the minimum: $${((ROSTER_MAX - n) * .9).toFixed(1)}M needed, $${capSpace(G.user).toFixed(1)}M free.`);
  const d = depth(G.user);
  return issues;
}
// one kicker, one punter, three quarterbacks at most: nobody signs a second kicker
const POS_MAX = {K: 1, P: 1, QB: 3};
const posFull = (t, pos) => POS_MAX[pos] != null && roster(t).filter(p => p.pos === pos).length >= POS_MAX[pos];
// Fill empty roster spots with leftover free agents on 1-year minimum deals: thin positions first, then the biggest needs.
function fillRoster(t, target) {
  t = t || G.user; target = target || ROSTER_MAX;
  const signed = [], MIN = 1.1;
  // Only players who would really take the minimum: a starter-quality free agent wants a real contract.
  const cheap = p => askOf(p) <= 2 || p.ovr < 70;
  const depthScore = p => p.ovr + (p.age <= 24 ? 3 : p.age >= 31 ? -3 : 0);
  const pick = pos => faPool().filter(p => (!pos || p.pos === pos) && cheap(p) && !posFull(t, p.pos)).sort((a, b) => depthScore(b) - depthScore(a))[0];
  const sign = p => { p.tm = t; p.cap = MIN; p.end = G.season; p.how = t === G.user ? 'Free agent' : p.how; signed.push({id: p.id, n: p.n, pos: p.pos, ovr: p.ovr}); };
  for (const pos of POS_ORDER) {
    while (roster(t).filter(p => p.pos === pos && !p.inj).length < MIN_DEPTH[pos] && roster(t).length < target && capSpace(t) >= MIN) { const p = pick(pos); if (!p) break; sign(p); }
  }
  const needs = teamNeeds(t).map(n => n.pos);
  let i = 0;
  while (roster(t).length < target && capSpace(t) >= MIN && i < 200) { const p = pick(needs[i % needs.length]) || pick(); i++; if (p) sign(p); else if (!faPool().length) break; }
  if (signed.length && t === G.user) G.news.unshift(`Filled ${signed.length} roster spot${signed.length !== 1 ? 's' : ''} with minimum-salary free agents.`);
  return signed;
}
// After the draft, the other 31 teams sign the good free agents still out there at their asking price, then fill to 53.
function lateMarket() {
  const ts = teamList().filter(t => t !== G.user);
  for (const p of faPool().filter(q => q.ovr >= 68).sort((a, b) => b.ovr - a.ovr)) {
    const price = Math.max(1.1, Math.round(askOf(p) * 10) / 10);
    let t = ts.filter(x => capSpace(x) >= price + 1 && roster(x).length < ROSTER_MAX + 2 && !posFull(x, p.pos)).sort((a, b) => needBoost(b, p) - needBoost(a, p) || capSpace(b) - capSpace(a))[0];
    // a full room does not stop a clear upgrade: a team whose starter is well short of him signs him and lets the weaker man go
    if (!t && p.ovr >= 72) {
      const up = ts.map(x => { const L = depth(x)[p.pos] || [], st = L[(STARTERS[p.pos] || 1) - 1]; return {x, st, gap: st ? p.ovr - st.ovr : 99}; })
        .filter(o => o.gap >= 4 && capSpace(o.x) + (o.st ? o.st.cap * .5 : 0) >= price + 1).sort((a, b) => b.gap - a.gap)[0];
      if (up) { t = up.x; if (up.st && posFull(t, p.pos)) { up.st.tm = 'FA'; up.st.ask = Math.max(1.1, askOf(up.st)); if (CACHE) { delete CACHE.d[t]; delete CACHE.tr[t]; } } }
    }
    if (!t) continue;
    p.tm = t; p.cap = price; p.end = G.season - 1 + yearsFor(p); if (CACHE) { delete CACHE.d[t]; delete CACHE.tr[t]; }
  }
  for (const t of ts) {
    aiCapFix(t, true);
    fillRoster(t);
    // every team kicks off with 53: the last spots go to minimum-salary players
    while (roster(t).length < ROSTER_MAX) {
      const p = faPool().filter(q => q.ovr < 70 && !posFull(t, q.pos)).sort((a, b) => (b.age <= 24) - (a.age <= 24) || b.ovr - a.ovr)[0];
      if (!p) break;
      p.tm = t; p.cap = .9; p.end = G.season;
    }
    const left = payroll(t) - G.cap[G.season];
    if (left > 0 && G.credit) G.credit[t] = Math.round(((G.credit[t] || 0) + left + .1) * 10) / 10;   // a restructure the game does not model
  }
}
function startSeason2() {
  lateMarket();
  G.autoFilled = fillRoster(G.user);
  while (roster(G.user).length < ROSTER_MAX) {
    const p = faPool().filter(q => q.ovr < 70).sort((a, b) => (b.age <= 24) - (a.age <= 24) || b.ovr - a.ovr)[0];
    if (!p) break;
    p.tm = G.user; p.cap = .9; p.end = G.season; p.how = 'Free agent';
    G.autoFilled.push({id: p.id, n: p.n, pos: p.pos, ovr: p.ovr});
  }
  // user fills any empty depth with replacement-level players automatically
  for (const pos of POS_ORDER) {
    while (depth(G.user)[pos].length < STARTERS[pos] || (depth(G.user)[pos].length < MIN_DEPTH[pos] && roster(G.user).length < ROSTER_MAX)) {
      // a full roster makes room first: your least valuable backup at a deep spot goes
      if (roster(G.user).length >= ROSTER_MAX) {
        const cnt = {}; for (const q of roster(G.user)) cnt[q.pos] = (cnt[q.pos] || 0) + 1;
        const dd = depth(G.user), st = new Set(POS_ORDER.flatMap(x => dd[x].slice(0, STARTERS[x]).map(q => q.id)));
        const out = roster(G.user).filter(q => !st.has(q.id) && cnt[q.pos] > (MIN_DEPTH[q.pos] || 1) && q.pos !== pos).sort((a, b) => playerValue(a) - playerValue(b))[0];
        if (out) { G.autoFilled.push({id: out.id, n: out.n, pos: out.pos, ovr: out.ovr, released: true}); cutPlayer(out.id); }
      }
      const id = 'G-U' + pos + rint(1, 1e6);
      addPlayer({id, n: fillName(), pos, tm: G.user, age: 25, ovr: 52, cap: .9, end: G.season, st25: '', st26: '', inj: false, rook: false});
    }
  }
  // the fill-ins never put you over the cap: restructure the biggest deals to make the room
  for (const q of roster(G.user).filter(x => restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) { if (capSpace(G.user) >= 0) break; restructure(q.id); }
  G.phase = 'season'; G.week = 0; G.step = null;
  startForm();
  G.news.unshift(`${G.season} regular season is underway.`);
}

// ---------- end ----------
function tradeGrades() {
  return G.trades.map(t => {
    const now = (ids) => ids.reduce((s, id) => {
      if (G.players[id]) return s + playerValue(G.players[id]);
      const pk = G.picks.find(x => x.id === id); if (pk) return s + pickValue(pk);
      // drafted or gone: look for drafted player from that pick
      return s + 4;
    }, 0);
    const got = t.vGet, gave = t.vGive;
    const r = got / Math.max(.5, gave);
    const grade = r >= 1.5 ? 'A+' : r >= 1.25 ? 'A' : r >= 1.1 ? 'B+' : r >= .95 ? 'B' : r >= .8 ? 'C' : r >= .6 ? 'D' : 'F';
    return {...t, grade};
  });
}

// ---------- roster tools ----------
function cutCost(p) {
  const left = p.end - G.season + 1;
  const dead = left <= 0 ? 0 : Math.round(p.cap * (left >= 2 ? .5 : .25) * 10) / 10;
  return {dead, save: Math.round((p.cap - dead) * 10) / 10};
}
// Who to release to reach 53 players and get under the cap, cheapest loss first
// Final cuts, the way a front office does them: keep the starters, the first backup at every spot and the young
// players with a future; release the extras at positions you are already deep at; and when the cap is the problem,
// release the backups whose salary buys the least. Each suggestion comes with a plain reason.
const IDEAL = {QB: 2, RB: 3, WR: 6, TE: 3, OT: 4, IOL: 5, EDGE: 4, DT: 4, LB: 4, CB: 5, S: 4, K: 1, P: 1};
let CUTWHY = {}, CUTRESTR = [];
function cutPlan() {
  const cap = G.cap[G.season], plan = [], why = {};
  const freshPick = p => p.draft && p.end === G.season + 3;
  let pool = roster(G.user).slice(), pay = payroll(G.user);
  const over = () => pay + Math.max(0, ROSTER_MAX - pool.length) * .9 > cap;
  // over the cap: restructures come first, because nobody has to leave
  const restr = [];
  for (const q of pool.filter(x => restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) {
    if (!over()) break;
    const r = restructureInfo(q); restr.push({id: q.id, save: r.save}); pay -= r.save;
  }
  const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  const byPos = () => { const m = {}; for (const p of pool) (m[p.pos] = m[p.pos] || []).push(p); for (const k in m) m[k].sort((a, b) => b.ovr - a.ovr); return m; };
  const keepScore = (p, i, tight, len) => {
    const n = STARTERS[p.pos] || 1, ideal = IDEAL[p.pos] || n + 1;
    const role = i < n ? 3 : i < n + 1 ? 1.4 : i < ideal ? .8 : i === ideal ? .3 : .08;   // starter, first backup, depth, one extra, surplus
    const a = ageAdj(p), room = Math.max(0, (p.pot || p.ovr) - p.ovr);
    const upside = a <= 23 ? room * .9 : a <= 25 ? room * .5 : 0;               // a young player with room to grow
    const pick = p.draft ? (p.draft <= 96 ? 4 : p.draft <= 160 ? 2 : 1) * (freshPick(p) ? 1 : .4) : 0;
    const c = cutCost(p), frees = Math.max(0, c.save - .9);                      // what he costs over a minimum player
    const thin = len <= ideal ? 6 : 0;                                          // a position you are not deep at keeps its bodies
    const crowd = (i > ideal ? -4 * (i - ideal) : 0) + ((p.pos === 'K' || p.pos === 'P') && i >= 1 ? -15 : 0) + (p.pos === 'QB' && i >= 3 ? -8 : 0);   // a second kicker, a fourth QB or a ninth DT is a roster spot wasted
    return (p.ovr - 50) * role + upside * (i < ideal ? 1 : .5) + pick + thin + crowd - frees * (tight ? 1.6 : .35) + (c.dead > c.save ? 4 : 0);
  };
  for (let guard = 0; guard < 60 && (pool.length > ROSTER_MAX || over()); guard++) {
    const m = byPos(), tight = over() && pool.length <= ROSTER_MAX, cands = [];
    for (const pos in m) {
      const L = m[pos], n = STARTERS[pos] || 1;
      L.forEach((p, i) => {
        if (L.length <= (MIN_DEPTH[pos] || 1)) return;                           // the minimum depth stays
        if (i < n && (!tight || (pos === 'QB' && i === 0) || pos === 'K' || pos === 'P')) return;   // starters only go for money; never QB1, K or P
        if (freshPick(p) && p.draft <= 64) return;                               // nobody cuts a fresh first- or second-round pick
        if (pool.length <= ROSTER_MAX && cutCost(p).save <= .9) return;           // releasing him only helps if he costs more than his replacement
        const k = keepScore(p, i, tight, L.length);
        // short on money: the least value lost for each dollar freed
        cands.push({p, i, k: tight ? k / Math.max(.5, cutCost(p).save - .9) : k});
      });
    }
    if (!cands.length) break;
    const x = cands.sort((a, b) => a.k - b.k)[0], p = x.p, c = cutCost(p), ideal = IDEAL[p.pos] || 2;
    why[p.id] = tight && x.i < (STARTERS[p.pos] || 1) ? `Starter, but his ${c.save.toFixed(1)}M is the cheapest way under the cap` : tight && c.save >= 2 ? `Frees ${c.save.toFixed(1)}M${c.dead ? ` (${c.dead.toFixed(1)}M dead)` : ''}, more than a backup ${p.pos} is worth`
      : x.i >= ideal ? `${ord(x.i + 1)} ${p.pos}: more than you need there` : `Backup ${p.pos} (${ord(x.i + 1)} on the depth chart)`;
    plan.push(p.id); pool = pool.filter(q => q !== p); pay -= c.save;
  }
  // a second kicker or punter never plays: he goes even when the roster has room
  for (const pos of ['K', 'P']) { const L = pool.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr); for (const p of L.slice(1)) if (!(freshPick(p) && p.draft <= 64)) { plan.push(p.id); why[p.id] = `Second ${pos === 'K' ? 'kicker' : 'punter'}: only one plays`; pool = pool.filter(q => q !== p); pay -= cutCost(p).save; } }
  // still over the cap with every backup gone: the starters who give the least for their money
  if (over()) for (const p of pool.filter(x => x.pos !== 'QB' && x.pos !== 'K' && x.pos !== 'P' && !plan.includes(x.id)).sort((a, b) => playerValue(a) / Math.max(1, cutCost(a).save) - playerValue(b) / Math.max(1, cutCost(b).save))) {
    if (!over()) break;
    const c = cutCost(p); if (c.save <= 1.5) continue;
    plan.push(p.id); why[p.id] = `Starter, but ${c.save.toFixed(1)}M is what gets you under the cap`; pool = pool.filter(q => q !== p); pay -= c.save;
  }
  CUTWHY = why; CUTRESTR = restr;
  return plan;
}
function cutReason(id) { return CUTWHY[id] || ''; }
function cutRestr() { return CUTRESTR.filter(r => G.players[r.id] && restructureInfo(G.players[r.id])); }
// Release the players you picked, then restructure only if you still need the room
function applyCuts(ids) {
  const done = {cuts: [], restr: []};
  for (const id of ids) { const q = G.players[id]; if (q && q.tm === G.user) { cutPlayer(id); done.cuts.push(q.n); } }
  const fill = () => Math.max(0, ROSTER_MAX - roster(G.user).length) * .9;
  for (const q of roster(G.user).filter(x => restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) {
    if (payroll(G.user) + fill() <= G.cap[G.season]) break;
    if (restructure(q.id)) done.restr.push(q.n);
  }
  return done;
}

// ---------- the deadline: buyer, seller or hold ----------
// Say which way you are going at the deadline and the market answers: buyers hear from teams selling veterans,
// sellers hear from contenders who want theirs and pay in picks. The coach has a read on it.
function stanceOf() { return G.stance && G.stance.s === G.season ? G.stance.v : null; }
function setStance(v) {
  const was = stanceOf();
  G.stance = v ? {s: G.season, v, w: G.week} : null;
  if (v && v !== was) {
    const r = record(G.user, G.season);
    // the room notices a team with a winning record that sells
    if (v === 'sell' && r.w > r.l) { chemShift(-3, 'Selling at the deadline with a winning record'); fanShift(-4, 'Selling at the deadline with a winning record'); if (ownerOf().type === 'winnow') confNudge(-6, 'The owner hates a sell-off with a winning record'); }
    G.news.unshift(v === 'buy' ? `${G.teams[G.user].nick} are buyers at the deadline.` : v === 'sell' ? `${G.teams[G.user].nick} are open for business: veterans are available.` : `${G.teams[G.user].nick} are standing pat at the deadline.`);
  }
  return stanceOf();
}
function stanceAdvice() {
  const pr = project(G.season, 300)[G.user] || {po: .5}, r = record(G.user, G.season), po = pr.po;
  const pick = po >= .55 ? 'buy' : po <= .2 ? 'sell' : 'hold';
  const pct = Math.round(po * 100);
  const line = pick === 'buy' ? `We are ${r.w}-${r.l} with ${aN(pct + '%')} shot at the playoffs. Go get me help.`
    : pick === 'sell' ? `${r.w}-${r.l} and ${pct}% playoff odds. Let's get picks for the veterans while they are worth something.`
    : `${r.w}-${r.l}, ${pct}% playoff odds. I would not mortgage the future, and I would not tear it down either.`;
  return {pick, po, line};
}
// your veterans worth shopping: older starters and anyone on an expiring deal
// Who a seller should shop: players who will not be part of the next good team, not just anyone over an age line.
// Older starters, well-paid vets near the end of their deals, and rentals about to cost a lot more. Young players
// on cheap deals with years left are the rebuild, so they stay off the list.
function sellCandidates() {
  const yr = G.season;
  return roster(G.user).filter(p => {
    if (p.pos === 'K' || p.pos === 'P' || p.inj || p.ovr < 70) return false;
    const a = ageAdj(p), left = p.end - yr, cheapYoung = a <= 26.5 && (left >= 1 && p.cap < 10);
    if (cheapYoung) return false;
    if (p.pos === 'QB' && a <= 31 && p.ovr >= 76) return false;          // a starting quarterback in his prime is not a rental
    if (a <= 28 && p.ovr >= 86 && left >= 2) return false;                  // cornerstones under contract
    const older = a >= 29, paidVet = a >= 27 && p.cap >= 8 && left <= 1, rental = left === 0 && a >= 27.5 && resignPrice(p, yearsFor(p)) >= Math.max(4, p.cap * 1.4);
    return older || paidVet || rental;
  }).map(p => ({p, s: playerValue(p) * (1 + Math.max(0, ageAdj(p) - 28) * .06) * (p.end === yr ? 1.1 : 1)}))
    .sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.p);
}
// Restructure the biggest contracts until you are under the cap. Nobody leaves; the money moves into later years.
function fixCap() {
  const restr = [];
  for (const q of roster(G.user).filter(x => restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) {
    if (capSpace(G.user) >= 0) break;
    if (restructure(q.id)) restr.push(q.n);
  }
  return {restr, ok: capSpace(G.user) >= 0};
}
// One tap from the final roster screen: restructure first (nobody leaves), then release the suggested players
function fixRoster() {
  const done = {restr: [], cuts: []};
  const cap = G.cap[G.season];
  const fill = () => Math.max(0, ROSTER_MAX - roster(G.user).length) * .9;
  for (const q of roster(G.user).filter(x => restructureInfo(x)).sort((a, b) => restructureInfo(b).save - restructureInfo(a).save)) {
    if (payroll(G.user) + fill() <= cap) break;
    if (restructure(q.id)) done.restr.push(q.n);
  }
  for (const id of cutPlan()) { const q = G.players[id]; if (q) { cutPlayer(id); done.cuts.push(q.n); } }
  done.ok = !userReady().length;
  return done;
}
// Team needs: each position group vs the league, with a plain-language need level
function teamNeeds(t) {
  t = t || G.user;
  const teams = teamList();
  const avgPos = (tm, pos) => { const L = depth(tm)[pos], n = STARTERS[pos]; let s = 0; for (let i = 0; i < n; i++) s += L[i] ? L[i].ovr : 40; return s / n; };
  return POS_ORDER.filter(p => p !== 'P').map(pos => {
    const me = avgPos(t, pos);
    const rank = teams.filter(x => avgPos(x, pos) > me).length + 1;
    const w = (OFF_W[pos] || DEF_W[pos] || .03);
    const level = rank >= 24 && w >= .1 ? 'High' : rank >= 20 || (rank >= 16 && w >= .2) ? 'Medium' : 'Low';
    const L = depth(t)[pos];
    return {pos, avg: Math.round(me), rank, level, weight: w, starters: L.slice(0, STARTERS[pos]), backup: L[STARTERS[pos]] || null};
  }).sort((a, b) => ({High: 0, Medium: 1, Low: 2}[a.level] - {High: 0, Medium: 1, Low: 2}[b.level]) || b.weight - a.weight || b.rank - a.rank);
}
// Upgrade targets at a position: free agents in the offseason, trade targets otherwise
// Realistic upgrade options, not just the best players at the position.
// Each candidate is scored on how much he helps, what he costs his team to give up, whether they would move him,
// and whether his salary fits. Returned in tiers so you see best fits, budget moves and splash moves.
function upgradeTargets(pos) {
  const L = depth(G.user)[pos], n = STARTERS[pos];
  const worst = L[n - 1] ? L[n - 1].ovr : 40;
  const space = capSpace(G.user);
  const out = {worst, fa: [], tr: []};
  if (G.phase === 'offseason' && G.step === 'fa') {
    const cands = faPool().filter(p => p.pos === pos && p.ovr > worst).map(p => {
      const price = faPrice(p), it = interest(p, G.user).score;
      const gain = p.ovr - worst, fits = price <= space;
      const score = gain / (1 + price / 6) * (.6 + it / 100) * (fits ? 1 : .4) * (ageAdj(p) >= 32 ? .75 : 1);
      return {p, gain, price, interest: it, fits, score};
    });
    out.fa = tierUp(cands, x => x.price);
  }
  const S = situations();
  const cands = Object.values(G.players).filter(p => p.pos === pos && G.teams[p.tm] && p.tm !== G.user && p.ovr > worst + 1 && !p.inj).map(p => {
    const gain = p.ovr - worst, cost = playerValue(p, p.tm);
    const theirs = depth(p.tm)[pos], starter = theirs.indexOf(p) > -1 && theirs.indexOf(p) < n;
    const st = S[p.tm].status;
    const avail = !starter ? 1.35 : st === 'Seller' || st === 'Rebuilding' ? 1.25 : st === 'Bubble' ? .95 : .7;
    const why = !starter ? `a backup for the ${G.teams[p.tm].nick}` : st === 'Seller' || st === 'Rebuilding' ? `${G.teams[p.tm].nick} are ${st === 'Seller' ? 'selling' : 'rebuilding'}` : st === 'Bubble' ? `${G.teams[p.tm].nick} are on the bubble` : `starter on a contender`;
    const fits = p.cap <= space + 1;
    const score = gain / Math.sqrt(1 + cost) * avail * (fits ? 1 : .6) * (ageAdj(p) >= 32 ? .8 : 1);
    return {p, gain, cost, avail, why, fits, score};
  });
  out.tr = tierUp(cands, x => x.cost);
  return out;
}
// Split candidates into Best fits (score), Budget (cheapest real upgrades) and Splash (biggest gains)
function tierUp(cands, price) {
  const used = new Set(), take = (L, k) => L.filter(x => !used.has(x.p.id)).slice(0, k).map(x => { used.add(x.p.id); return x; });
  const best = take(cands.slice().sort((a, b) => b.score - a.score), 4);
  const med = cands.length ? cands.map(price).sort((a, b) => a - b)[Math.floor(cands.length / 2)] : 0;
  const budget = take(cands.filter(x => x.gain >= 2 && price(x) <= med).sort((a, b) => price(a) - price(b) || b.gain - a.gain), 3);
  const splash = take(cands.slice().sort((a, b) => b.gain - a.gain || price(a) - price(b)), 2);
  return [{tier: 'Best fits', note: 'Most upgrade for the price', list: best}, {tier: 'Budget', note: 'Cheap real upgrades', list: budget}, {tier: 'Splash', note: 'The biggest upgrade, at a price', list: splash}].filter(t => t.list.length);
}

// ---------- projections ----------
function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + .3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x)); }
const Phi = x => .5 * (1 + erf(x / Math.SQRT2));
// What a set of moves is worth in regular-season wins: 17 games against an average team on a neutral field, same model the sim uses.
function leagueAvgRating() {
  const L = teamList().map(t => teamRating(t).x), n = L.length;
  return {off: L.reduce((a, r) => a + r.off, 0) / n, def: L.reduce((a, r) => a + r.def, 0) / n, ovr: L.reduce((a, r) => a + r.ovr, 0) / n};
}
function winsDelta(t, add, remove) {
  add = (add || []).filter(id => G.players[id]); remove = remove || [];
  const base = activeRoster(t);
  const list = base.filter(p => !remove.includes(p.id)).concat(add.map(id => G.players[id]).filter(p => !p.inj && !base.includes(p)));
  const avg = leagueAvgRating(), w = r => 17 * winProbR(r, avg, true);
  return w(ratingOf(list)) - w(ratingOf(base));
}
function softCap(m) { return SIM.cap * Math.tanh(m / SIM.cap); }
function winProbR(ta, th, neutral) {
  const hfa = neutral ? 0 : SIM.hfa;
  const A = ta.x || ta, H = th.x || th;
  const m = softCap(((A.off - H.def) * .62 - (H.off - A.def) * .62 + (A.ovr - H.ovr) * .24) * SIM.talent) - hfa;
  return Phi(m / Math.sqrt(2 * SIM.teamNoise ** 2 + 4 * SIM.sharedNoise ** 2));
}
// Monte Carlo the rest of a season. Uses its own random stream so it never changes your sim.
function project(season, sims, track) {
  sims = sims || 400;
  const TR = track ? {w: [0, 0], l: [0, 0], dw: [0, 0], dl: [0, 0]} : null;
  const rng = makeRng(7919 + season * 31 + G.week * 7);
  const ts = teamList(), R = {};
  for (const t of ts) R[t] = teamRating(t);
  const live = season === G.season && G.phase !== 'offseason' && G.phase !== 'preseason';
  const base = {}; for (const t of ts) base[t] = live ? record(t, season).w : 0;
  const games = seasonGames(season).filter(([w]) => !live || w > G.week).map(([w, a, h]) => [a, h, winProbR(R[a], R[h]), w]);
  const out = {}; for (const t of ts) out[t] = {w: 0, po: 0, div: 0, sb: 0};
  const divs = {}; for (const t of ts) (divs[G.teams[t].div] = divs[G.teams[t].div] || []).push(t);
  for (let i = 0; i < sims; i++) {
    const W = {...base};
    let won = null;
    for (const [a, h, p, w] of games) { const aw = rng() < p; aw ? W[a]++ : W[h]++; if (TR && won === null && w === track.w && (a === track.t || h === track.t)) won = (a === track.t) === aw; }
    const key = t => W[t] + rng() * .5;
    const field = {};
    for (const conf of ['AFC', 'NFC']) {
      const winners = Object.keys(divs).filter(k => k.startsWith(conf)).map(k => divs[k].slice().sort((x, y) => key(y) - key(x))[0]);
      const rest = ts.filter(t => G.teams[t].conf === conf && !winners.includes(t)).sort((x, y) => key(y) - key(x)).slice(0, 4);
      winners.sort((x, y) => key(y) - key(x));
      field[conf] = [...winners, ...rest];
      winners.forEach(t => out[t].div++);
      field[conf].forEach(t => out[t].po++);
    }
    const champ = {};
    for (const conf of ['AFC', 'NFC']) {
      let al = field[conf];
      while (al.length > 1) { const nx = []; for (let j = 0; j < al.length / 2; j++) { const hi = al[j], lo = al[al.length - 1 - j]; nx.push(rng() < winProbR(R[hi], R[lo]) ? hi : lo); } al = nx; }
      champ[conf] = al[0];
    }
    out[rng() < winProbR(R[champ.AFC], R[champ.NFC], true) ? champ.AFC : champ.NFC].sb++;
    for (const t of ts) out[t].w += W[t];
    if (TR && won !== null) { const k = won ? 'w' : 'l'; TR[k][1]++; if (field[G.teams[track.t].conf].includes(track.t)) TR[k][0]++; const dk = won ? 'dw' : 'dl'; TR[dk][1]++; if (field[G.teams[track.t].conf].indexOf(track.t) < 4 && field[G.teams[track.t].conf].indexOf(track.t) >= 0) TR[dk][0]++; }
  }
  if (TR) return {win: TR.w[1] ? TR.w[0] / TR.w[1] : null, loss: TR.l[1] ? TR.l[0] / TR.l[1] : null, divWin: TR.dw[1] ? TR.dw[0] / TR.dw[1] : null, divLoss: TR.dl[1] ? TR.dl[0] / TR.dl[1] : null};
  for (const t of ts) { const o = out[t]; o.w = Math.round(o.w / sims * 10) / 10; o.po = o.po / sims; o.div = o.div / sims; o.sb = o.sb / sims; }
  return out;
}
// What your next game means: how a win or a loss moves your playoff and division odds, plus the storylines
function gameStakes(w, opp) {
  const t = G.user, s = G.season, out = {tags: [], swing: 0};
  if (G.phase !== 'season' && G.phase !== 'deadline' && G.phase !== 'preseason') return out;
  const same = G.teams[opp].div === G.teams[t].div, r = record(t, s), ro = record(opp, s);
  const played = r.w + r.l;
  if (same) out.tags.push(played >= 8 && Math.abs((r.w - r.l) - (ro.w - ro.l)) <= 2 ? 'Division lead on the line' : 'Division game');
  const last = (G.results[s] || []).filter(g => (g.a === t && g.h === opp) || (g.h === t && g.a === opp)).pop();
  if (last && ((last.h === t) ? last.hs < last.as : last.as < last.hs)) out.tags.push(`Revenge: they beat you ${Math.max(last.hs, last.as)}-${Math.min(last.hs, last.as)} in Week ${last.wk}`);
  if (played < 6) return out;
  const P = project(s, 500, {t, w}), cur = project(s, 500)[t];
  if (P.win == null || P.loss == null) return out;
  out.win = P.win; out.loss = P.loss; out.now = cur.po; out.swing = P.win - P.loss;
  if (cur.po >= .985) out.tags.push(P.divWin != null && P.divWin - P.divLoss > .15 ? 'Playoff spot locked: the division is the prize' : 'Playoff spot all but locked');
  else if (cur.po <= .015) out.tags.push('Playing for pride and the draft order');
  else if (P.loss <= .03) out.tags.push('Must win: a loss all but ends the season');
  else if (P.win >= .97 && cur.po < .93) out.tags.push('A win all but clinches a playoff spot');
  else if (out.swing >= .25) out.tags.push('Huge playoff stakes');
  else if (out.swing >= .12) out.tags.push('Big playoff stakes');
  const oo = project(s, 500)[opp];
  if (oo && oo.po > .1 && oo.po < .9 && played >= 10) out.tags.push(`They need it too: ${Math.round(oo.po * 100)}% playoff odds`);
  return out;
}
// The number and the host city for each season's Super Bowl (the 2026 season ends with Super Bowl LXI)
const SB_HOSTS = [['Inglewood, California', 'SoFi Stadium'], ['Atlanta, Georgia', 'Mercedes-Benz Stadium'], ['New Orleans, Louisiana', 'Caesars Superdome'], ['Miami Gardens, Florida', 'Hard Rock Stadium'],
  ['Las Vegas, Nevada', 'Allegiant Stadium'], ['Houston, Texas', 'NRG Stadium'], ['Glendale, Arizona', 'State Farm Stadium'], ['Arlington, Texas', 'AT&T Stadium'], ['Tampa, Florida', 'Raymond James Stadium'],
  ['Minneapolis, Minnesota', 'U.S. Bank Stadium'], ['Santa Clara, California', 'Levi’s Stadium'], ['Indianapolis, Indiana', 'Lucas Oil Stadium'], ['Detroit, Michigan', 'Ford Field'], ['Nashville, Tennessee', 'Nissan Stadium']];
const roman = n => { let r = ''; for (const [v, k] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { r += k; n -= v; } return r; };
function superBowlInfo(season) {
  const n = season - 1965, i = season - 2026, H = i >= 0 && i < 2 ? SB_HOSTS[i] : SB_HOSTS[2 + (hashStr('sb' + season) % (SB_HOSTS.length - 2))];
  const d = new Date(Date.UTC(season + 1, 1, 1)); while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 7);
  return {n, name: `Super Bowl ${roman(n)}`, num: roman(n), city: H[0], venue: H[1], date: d.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'})};
}
// What the front office expects from this roster, set once per season
const GOALS = [
  [4, 'title', 'Win the Super Bowl'], [10, 'deep', 'Reach the conference title game'], [18, 'playoffs', 'Make the playoffs'],
  [25, 'winning', 'Finish with a winning record'], [32, 'progress', 'Win at least 6 games'],
];
function setExpectations(season) {
  G.expect = G.expect || {};
  if (G.expect[season]) return G.expect[season];
  const ovr = teamRating(G.user).ovr;
  const rank = teamList().filter(t => teamRating(t).ovr > ovr).length + 1;
  const g = GOALS.find(x => rank <= x[0]);
  const pr = project(season, 500)[G.user];
  G.expect[season] = {rank, key: g[1], goal: g[2], wins: pr.w, po: pr.po, div: pr.div, sb: pr.sb};
  return G.expect[season];
}
function goalMet(season) {
  const e = G.expect && G.expect[season]; if (!e) return null;
  const P = G.playoffs[season]; if (!P || !P.champ) return null;
  const r = record(G.user, season), el = P.elim[G.user];
  const met = {title: P.champ === G.user, deep: el !== undefined && el >= 2, playoffs: el !== undefined, winning: r.w > r.l, progress: r.w >= 6}[e.key];
  return {met, goal: e.goal, wins: r.w, proj: e.wins};
}

// ---------- attributes ----------
// Madden-style attributes, stored as offsets from OVR so they move with the player as he develops or declines.
const attr = (p, k) => p.at && p.at[k] != null ? clamp(p.ovr + p.at[k], 35, 99) : p.ovr;
const attrList = p => p.at ? Object.keys(p.at).map(k => ({k, v: attr(p, k)})) : [];
// What each position brings to each unit: the attributes that matter there, falling back to OVR
const UNIT_ATTR = {
  pass: {QB: ['Accuracy', 'Decisions', 'Arm', 'Poise'], WR: ['Route running', 'Hands', 'Deep threat'], TE: ['Route running', 'Hands'], OT: ['Pass blocking'], IOL: ['Pass blocking'], RB: ['Receiving']},
  run: {RB: ['Vision', 'Power'], IOL: ['Run blocking'], OT: ['Run blocking'], QB: ['Mobility'], TE: ['After the catch']},
  pd: {CB: ['Coverage', 'Ball skills'], S: ['Coverage', 'Ball skills'], EDGE: ['Pass rush'], DT: ['Pass rush'], LB: ['Coverage']},
  rd: {DT: ['Run defense', 'Tackling'], LB: ['Run defense', 'Tackling'], EDGE: ['Run defense'], S: ['Run support', 'Tackling']},
};
const unitScore = (p, k) => { const L = (UNIT_ATTR[k][p.pos] || []).filter(a => p.at && p.at[a] != null); return L.length ? L.reduce((s, a) => s + attr(p, a), 0) / L.length : p.ovr; };

// ---------- the league trades too ----------
// Sellers shop veterans, contenders and bubble teams with a need go get them, and the price is what both front
// offices see: the buyer's value of the player has to beat what it gives up, the seller's value of the package has
// to beat the player. Cap space, roster room and the look of the deal all apply, as they do for you.
function aiTradeOnce() {
  const teams = teamList().filter(t => t !== G.user);
  const S = situations();
  const sellers = shuffle(teams.filter(t => /Seller|Rebuilding/.test(S[t].status) || (G.phase === 'offseason' && rand() < .3)));
  // a team makes at most two in-season deals (three in an offseason), and nobody flips a player it just traded for
  const deals = t => (G.leagueTrades || []).filter(x => x.s === G.season && (x.when === 'Offseason') === (G.phase === 'offseason') && (x.a === t || x.b === t)).length;
  const cap = G.phase === 'offseason' ? 3 : 2;
  for (const seller of sellers) {
    if (deals(seller) >= cap) continue;
    const shop = onBlock(seller, 4).map(x => x.p).filter(p => !p.inj && p.tm === seller && p.acqT !== G.season);
    for (const p of shop) {
      const buyers = shuffle(teams.filter(t => t !== seller && deals(t) < cap && (S[t].status === 'Contender' || S[t].status === 'Bubble' || G.phase === 'offseason') && needBoost(t, p) > 1));
      for (const buyer of buyers.slice(0, 4)) {
        const want = playerValue(p, seller) * 1.02, worth = playerValue(p, buyer);
        if (worth < want * .95) continue;
        // the buyer pays mostly in picks, then backups, cheapest first, never a starter it needs
        const d = depth(buyer), starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(q => q.id)));
        const pool = [...G.picks.filter(k => k.owner === buyer).map(k => k.id), ...roster(buyer).filter(q => !starters.has(q.id) && q.acqT !== G.season && q.ovr >= 62 && q.pos !== 'K' && q.pos !== 'P').map(q => q.id)]
          .map(id => ({id, v: assetValue(id, seller), c: assetValue(id, buyer)})).sort((x, y) => y.v - x.v);
        const pkg = []; let sum = 0, cost = 0;
        for (const x of pool) { if (sum >= want || pkg.length >= 3) break; if (sum + x.v <= want * 1.25 || pkg.length === 2) { pkg.push(x.id); sum += x.v; cost += x.c; } }
        if (sum < want || cost > worth * 1.05 || !looksOk([p.id], pkg).ok) continue;
        const capIn = pkg.reduce((a, id) => a + (G.players[id] ? G.players[id].cap : 0), 0);
        if (capSpace(buyer) + capIn < p.cap || capSpace(seller) + p.cap < capIn) continue;
        // the analysts' view: every piece at the average of what the two teams think it is worth, then the fit
        const nv = id => (assetValue(id, seller) + assetValue(id, buyer)) / 2, pv = nv(p.id), kv = pkg.reduce((x, id) => x + nv(id), 0);
        const gr = {a: tradeGrade(kv / Math.max(.5, pv) + (/Rebuilding|Seller/.test(S[seller].status) && pkg.some(id => !G.players[id]) ? .05 : 0) - (S[seller].status === 'Contender' ? .06 : 0)),
          b: tradeGrade(pv / Math.max(.5, kv) + (S[buyer].status === 'Contender' && needBoost(buyer, p) > 1.15 ? .05 : 0) - (ageAdj(p) >= 31 ? .05 : 0) - (p.end <= G.season ? .04 : 0))};
        aiSwap(seller, buyer, [p.id], pkg, gr);
        return true;
      }
    }
  }
  return false;
}
// a letter grade for one side of a trade, from the value it got back for every unit it sent
const tradeGrade = r => r >= 1.3 ? 'A+' : r >= 1.18 ? 'A' : r >= 1.1 ? 'A-' : r >= 1.04 ? 'B+' : r >= .99 ? 'B' : r >= .95 ? 'B-' : r >= .91 ? 'C+' : r >= .86 ? 'C' : r >= .8 ? 'D' : 'F';
function gradeTake(x) {
  const A = G.teams[x.a].nick, B = G.teams[x.b].nick, ga = x.ga[0], gb = x.gb[0];
  if (ga === gb) return `Fair for both sides: the ${B} get their man and the ${A} get a fair return.`;
  return gb < ga ? `The ${B} win this one: ${x.aGives[0]} is worth more to them than what they gave up.` : `The ${A} did well: a strong return for ${x.aGives[0]}.`;
}
function aiSwap(a, b, aGives, bGives, gr) {
  for (const id of [...aGives, ...bGives]) if (G.players[id]) G.players[id].acqT = G.season;
  for (const id of aGives) { if (G.players[id]) { G.players[id].tm = b; G.players[id].joined = G.season; } else { const k = pickById(id); if (k) { k.owner = b; syncDraftSlot(id, b); } } }
  for (const id of bGives) { if (G.players[id]) { G.players[id].tm = a; G.players[id].joined = G.season; } else { const k = pickById(id); if (k) { k.owner = a; syncDraftSlot(id, a); } } }
  const star = G.players[aGives[0]];
  const line = `${G.teams[b].nick} get ${aGives.map(assetName).join(', ')} from the ${G.teams[a].nick} for ${bGives.map(assetName).join(', ')}`;
  const rec = {s: G.season, when: G.phase === 'offseason' ? 'Offseason' : `Week ${G.week}`, a, b, aGives: aGives.map(assetName), bGives: bGives.map(assetName), star: star ? star.n : ''};
  if (gr) { rec.ga = gr.a; rec.gb = gr.b; rec.take = gradeTake(rec); }
  (G.leagueTrades = G.leagueTrades || []).unshift(rec);
  G.leagueTrades = G.leagueTrades.slice(0, 40);
  G.news.unshift(`Trade: ${line}.`);
  // any offer that used these pieces is gone
  G.offers = (G.offers || []).filter(o => ![...o.give, ...o.get].some(id => aGives.includes(id) || bGives.includes(id)));
  aiCapFix(a); aiCapFix(b);
}
// How busy the market is: a trickle in September, a rush at the deadline, a wave in the offseason
function aiTradeWindow(n) { let done = 0; for (let i = 0; i < n * 3 && done < n; i++) if (aiTradeOnce()) done++; return done; }

// ---------- contracts inside trades ----------
// No-trade clauses: big-money veterans and star quarterbacks have one, and use it to stay off rebuilding teams.
function hasNTC(p) { return !!p && (p.pos === 'QB' && p.cap >= 40 || (p.cap >= 25 && ageAdj(p) >= 29)) && hashStr('ntc' + p.id) % 3 !== 0; }
function ntcBlocks(p, dest) {
  if (!hasNTC(p) || !G.teams[dest]) return null;
  const st = situation(dest).status;
  if (st === 'Rebuilding' || st === 'Seller') return `${p.n} has a no-trade clause and will not waive it to join a ${st === 'Seller' ? 'team that is selling' : 'rebuilding team'}.`;
  return null;
}
// A star in the last year of his deal wants a new one before he agrees to come
function extensionAsk(p) {
  if (!p || p.ovr < 84 || p.pos === 'K' || p.pos === 'P' || p.end > G.season) return null;
  const yrs = ageAdj(p) >= 30 ? 2 : 4, apy = Math.round(Math.max(p.cap, market(p) * 1.05) * 10) / 10;
  return {apy, yrs};
}
// Trading a player away leaves dead money: the rest of his signing bonus, more if you restructured him
function tradeDead(p) {
  if (!p) return 0;
  const left = p.end - G.season;
  const base = p.cap >= 10 && left >= 1 ? p.cap * .12 * Math.min(3, left) : 0;
  return Math.round((base + (p.restr ? p.restr.amt * p.restr.left : 0)) * 10) / 10;
}
// Restructure: turn part of this year's salary into bonus spread over the years left. Room now, a bill later.
function restructureInfo(p) {
  if (!p || p.tm !== G.user) return null;
  return restrInfoAny(p);
}
function restrInfoAny(p) {
  if (!p || p.restr) return null;
  const left = p.end - G.season + 1;
  if (left < 2 || p.cap < 6) return null;
  const save = Math.round(p.cap * .4 * (1 - 1 / left) * 10) / 10;
  return save >= 1 ? {save, per: Math.round(save / (left - 1) * 10) / 10, left: left - 1} : null;
}
function restructure(id) {
  const p = G.players[id], r = restructureInfo(p); if (!r) return null;
  p.cap = Math.round((p.cap - r.save) * 10) / 10;
  p.restr = {amt: r.per, left: r.left};
  G.news.unshift(`Restructured ${p.n}: $${r.save.toFixed(1)}M of room now, $${r.per.toFixed(1)}M more a year after this one.`);
  return r;
}
// When their side goes over the cap: the cheapest bad contract of theirs that, sent back to you, fixes it
// What it takes to make a deal work on paper: take back salary when they are over the cap, then restructure or
// release on your side. Null when it can't be fixed (they won't do it for the value, a no-trade clause, a star).
function dealFix(partner, give, get) {
  let g = get.slice(), ev = evalTrade(partner, give, g);
  const steps = [];
  const sid = salaryBack(partner, give, g);
  if (sid) { g = [...g, sid]; ev = evalTrade(partner, give, g); steps.push(`take back ${G.players[sid].n}'s salary`); }
  const mine = i => i.startsWith('You') || i.startsWith('Your');
  if (ev.issues.some(i => !mine(i)) || ev.ratio < 1 || ev.fleece) return null;
  const plan = acceptPlan(give, g);
  if (!plan.ok) return null;
  if ((plan.restr || []).length) steps.push(`restructure ${plan.restr.map(r => G.players[r.id].n).join(', ')}`);
  if (plan.cuts.length) steps.push(`release ${plan.cuts.map(id => G.players[id].n).join(', ')} (saves $${plan.save}M)`);
  if (plan.fill) steps.push(`sign ${plan.fill} minimum player${plan.fill !== 1 ? 's' : ''} to reach 40`);
  return {get: g, ev, plan, steps};
}
function makeFixed(partner, give, get, how) {
  const plan = acceptPlan(give, get);
  if (!plan.ok) return {ok: false, issues: ['It no longer fits under your cap.']};
  for (const r of plan.restr || []) restructure(r.id);
  for (const id of plan.cuts) cutPlayer(id);
  const r = doTrade(partner, give, get, how);
  if (r.ok && plan.fill) fillRoster(G.user, 40);
  return r;
}
function salaryBack(partner, give, get) {
  const ev = evalTrade(partner, give, get);
  if (!ev.issues.some(i => i.includes('would be over the cap'))) return null;
  const over = payroll(partner) - ev.capGet + ev.capGive - G.cap[G.season];
  const L = roster(partner).filter(q => !get.includes(q.id) && q.cap >= over && q.cap - market(q) > 0).sort((a, b) => (a.cap - market(a)) - (b.cap - market(b)));
  return L[0] ? L[0].id : null;
}
// Their way to make it fit: the fewest of their own contracts (two at most) that, sent to you, get them under the cap.
// Bad contracts and backups first; never a starter they need, never a player already in the deal.
function salaryBackSet(partner, give, get) {
  const ev = evalTrade(partner, give, get);
  if (!ev.issues.some(i => i.includes('would be over the cap'))) return null;
  const R = partnerRestr(partner, [...give, ...get], 999), over = payroll(partner) - ev.capGet + ev.capGive - G.cap[G.season] - R.got;
  const d = depth(partner), st = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(q => q.id)));
  const keep = q => st.has(q.id) && q.ovr >= 78;
  const L = roster(partner).filter(q => !get.includes(q.id) && !give.includes(q.id) && !keep(q) && q.cap >= 1.5 && !ntcBlocks(q, G.user))
    .map(q => ({id: q.id, cap: q.cap, cost: assetValue(q.id, partner) - (q.cap - market(q)) * .4})).sort((a, b) => a.cost - b.cost).slice(0, 14);
  const fits = ids => !evalTrade(partner, give, [...get, ...ids]).issues.some(i => i.includes('would be over the cap'));
  for (const x of L) if (x.cap >= over - 12 && fits([x.id])) return [x.id];
  const pairs = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (L[i].cap + L[j].cap >= over - 12) pairs.push({c: L[i].cost + L[j].cost, ids: [L[i].id, L[j].id]});
  for (const pr of pairs.sort((a, b) => a.c - b.c).slice(0, 25)) if (fits(pr.ids)) return pr.ids;
  return null;
}

// ---------- a bidding war for your player ----------
// Every interested team has a top price, its own value of him. The best bidder wins, and pays just past the
// second-best team's top price, the way a real auction for a player ends.
function biddingWar(pid) {
  const p = G.players[pid]; if (!p || p.tm !== G.user) return null;
  const bids = teamList().filter(t => t !== G.user && needBoost(t, p) >= 1).map(t => ({t, max: playerValue(p, t) * (1 + (gmOf(t).risk - .5) * .15)}))
    .filter(x => x.max >= assetValue(pid) * .8).sort((a, b) => b.max - a.max).slice(0, 5);
  if (bids.length < 2) return {bids, winner: null};
  const [w, second] = bids, target = Math.min(w.max, second.max * 1.04);
  // the winner's package at the target price, from its picks and backups
  const d = depth(w.t), starters = new Set(POS_ORDER.flatMap(pos => d[pos].slice(0, STARTERS[pos]).map(q => q.id)));
  const pool = [...G.picks.filter(k => k.owner === w.t).map(k => k.id), ...roster(w.t).filter(q => !starters.has(q.id) && q.ovr >= 64 && q.pos !== 'K' && q.pos !== 'P').map(q => q.id)]
    .map(id => ({id, v: assetValue(id)})).sort((x, y) => y.v - x.v);
  const pkg = []; let sum = 0;
  for (const x of pool) { if (sum >= target || pkg.length >= 3) break; if (sum + x.v <= target * 1.2 || pkg.length === 2) { pkg.push(x.id); sum += x.v; } }
  if (!pkg.length || sum < target * .9) return {bids, winner: null};
  const rounds = bids.slice(1, 4).map(b => ({t: b.t, out: Math.round(b.max * 10) / 10}));
  return {bids, winner: {t: w.t, give: [pid], get: pkg, value: Math.round(sum * 10) / 10, beat: second.t, rounds}};
}

// ---------- next game ----------
// How you match up, unit against unit, with the one thing to fix and the one thing to lean on
const UNITS = {
  pass: {name: 'passing game', pos: {QB: 2, WR: 1.4, TE: .6, OT: 1}}, run: {name: 'run game', pos: {RB: 1, IOL: 1.4, OT: .8}},
  pd: {name: 'pass defense', pos: {CB: 1.4, S: 1, EDGE: 1.2}}, rd: {name: 'run defense', pos: {DT: 1.3, LB: 1.2, EDGE: .5}},
};
function unitRatingC(t, k) { if (CACHE) { const key = 'u' + t + k; if (CACHE.tr[key] != null) return CACHE.tr[key]; return (CACHE.tr[key] = unitRating(t, k)); } return unitRating(t, k); }
function unitRating(t, k) {
  const d = depth(t); let s = 0, w = 0;
  for (const [pos, wt] of Object.entries(UNITS[k].pos)) { const L = d[pos], n = STARTERS[pos]; for (let i = 0; i < n; i++) { s += (L[i] ? unitScore(L[i], k) : 45) * wt; w += wt; } }
  return Math.round(s / w);
}
function matchup(opp, home) {
  const me = teamRating(G.user), th = teamRating(opp);
  const p = clamp((home ? 1 - winProbR(th, me) : winProbR(me, th)) + planOddsShift(opp), .02, .98);
  const U = k => unitRating(G.user, k), V = k => unitRating(opp, k);
  const fights = [
    {k: 'pass', mine: U('pass'), theirs: V('pd'), label: 'Your passing game vs their pass defense'},
    {k: 'run', mine: U('run'), theirs: V('rd'), label: 'Your run game vs their run defense'},
    {k: 'pd', mine: U('pd'), theirs: V('pass'), label: 'Your pass defense vs their passing game'},
    {k: 'rd', mine: U('rd'), theirs: V('run'), label: 'Your run defense vs their run game'},
  ].map(f => ({...f, name: UNITS[f.k].name, edge: f.mine - f.theirs}));
  const worst = fights.slice().sort((a, b) => a.edge - b.edge)[0], best = fights.slice().sort((a, b) => b.edge - a.edge)[0];
  // the weakest starter in your worst matchup is the spot to fix
  const d = depth(G.user);
  const weakPos = Object.keys(UNITS[worst.k].pos).map(pos => ({pos, ovr: d[pos][STARTERS[pos] - 1] ? d[pos][STARTERS[pos] - 1].ovr : 40})).sort((a, b) => a.ovr - b.ovr)[0];
  const star = roster(opp).filter(x => !x.inj).sort((a, b) => b.ovr - a.ovr)[0];
  const theirHurt = roster(opp).filter(x => x.inj && x.ovr >= 75).sort((a, b) => b.ovr - a.ovr).slice(0, 3);
  const last = (G.results[G.season] || []).filter(g => (g.h === opp && g.a === G.user) || (g.a === opp && g.h === G.user)).pop();
  return {p, fights, worst, best, weakPos, star, theirHurt, last, me: me.ovr, them: th.ovr};
}
// Why no deal for one of their players comes together, in plain words
function whyNoDeal(pid) {
  const p = G.players[pid]; if (!p || !G.teams[p.tm]) return 'He is not on a team you can trade with.';
  const t = p.tm, nick = G.teams[t].nick;
  const need = evalTrade(t, [], [pid]).need;
  const pool = userPool('all', [pid]).map(id => ({id, v: assetValue(id, t)})).sort((a, b) => b.v - a.v);
  const best = stacked(pool.slice(0, 3).map(x => x.v));
  const sendable = roster(G.user).filter(x => x.pos !== 'K' && x.pos !== 'P').map(x => x.cap).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0);
  const money = v => '$' + v.toFixed(1) + 'M';
  if (p.cap > capSpace(G.user) + sendable) return `His ${money(p.cap)} salary will not fit under your cap, even if you send big contracts back.`;
  if (best < need) {
    const sit = situation(t).status;
    return `The ${nick} value him like ${valueWords(need)}. Your best three assets together are only worth about ${valueWords(best)}${sit === 'Contender' ? ', and a contender does not sell a starter cheap' : ''}.`;
  }
  if (p.cap > capSpace(G.user)) return `You can only afford him by sending salary back, and no mix of your players both clears the cap and gets the ${nick} to yes. Free up cap space first.`;
  return `No mix of three of your assets gets the ${nick} to yes without breaking the cap or roster limits. Try a bigger package in Build a trade.`;
}

// ---------- fifth-year option ----------
// A first-round pick's rookie deal runs four years; before year four ends the team can add a fifth at a set price:
// based on the 3rd to 25th highest salaries at his position, a little less for picks after the top 10.
function optionPrice(p) {
  const caps = Object.values(G.players).filter(x => x.pos === p.pos && G.teams[x.tm]).map(x => x.cap).sort((a, b) => b - a);
  // like the CBA: the 3rd to 25th highest salaries at his spot, a step lower for picks after the top 10
  const top = caps.slice(2, 25), avg = top.reduce((a, b) => a + b, 0) / Math.max(1, top.length);
  return Math.round(Math.max(p.cap, avg * (p.r1 && p.r1[1] <= 10 ? .9 : .78)) * 10) / 10;
}
// Due this offseason: a first-rounder entering the last year of his rookie deal
const optionDue = p => p.r1 && G.phase === 'offseason' && G.season === p.r1[0] + 3 && p.end === G.season && !p.optDone;
function optionList() { return roster(G.user).filter(optionDue).map(p => ({p, price: optionPrice(p)})).sort((a, b) => b.p.ovr - a.p.ovr); }
function decideOption(id, yes) {
  const p = G.players[id]; if (!p || !optionDue(p)) return false;
  p.optDone = yes ? 'picked' : 'declined';
  if (yes) { p.opt = {year: G.season + 1, cap: optionPrice(p)}; p.end = G.season + 1; G.news.unshift(`Picked up ${p.n}'s fifth-year option: $${p.opt.cap.toFixed(1)}M in ${p.opt.year}.`); }
  else G.news.unshift(`Declined ${p.n}'s fifth-year option. He can be a free agent after ${G.season}.`);
  return true;
}
// Other teams decide theirs at the start of the offseason: they keep the good ones
function aiOptions() {
  for (const p of Object.values(G.players)) if (G.teams[p.tm] && p.tm !== G.user && optionDue(p)) {
    if (p.ovr >= 74 || (p.pos === 'QB' && p.ovr >= 70)) { p.optDone = 'picked'; p.opt = {year: G.season + 1, cap: optionPrice(p)}; p.end = G.season + 1; } else p.optDone = 'declined';
  }
}

// ---------- locker room ----------
// Chemistry runs 0-100. Winning builds it; trading away or cutting players the room trusts costs it.
// It is worth up to about 2 points a game either way, a bit under a win a season at the extremes.
const chemOf = () => G.chem == null ? 60 : G.chem;
// the room's effect on what players ask from you: .3 x .15 of the interest score, against an average room
const chemPrice = () => Math.round(-(.3 * .15 + .2) * (chemOf() - 60) / 100 * 100) || 0;
const chemLabel = c => c >= 75 ? 'Tight' : c >= 55 ? 'Solid' : c >= 35 ? 'Uneasy' : 'Fractured';
const chemEdge = () => (chemOf() - 50) / 25;
function chemShift(d, why) {
  d = Math.round(d);
  if (!d || !G.teams[G.user]) return 0;
  const was = chemOf();
  G.chem = clamp(was + d, 0, 100);
  const real = G.chem - was;
  if (real) (G.chemLog = G.chemLog || []).push({s: G.season, d: real, why, now: G.chem});
  return real;
}
// What a trade does to the room, before you make it: losing respected players hurts, landing a star lifts everyone
function chemTrade(give, get) {
  let d = 0; const lost = [];
  for (const id of give) {
    const p = G.players[id]; if (!p || p.tm !== G.user) continue;
    let hit = p.ovr >= 86 ? 5 : p.ovr >= 78 ? 3 : p.ovr >= 72 ? 1 : 0;
    if (hit && ageAdj(p) >= 29) hit += 2;                         // a veteran leader
    if (hit && p.how === 'Trade' && p.joined === G.season) hit = Math.min(hit, 1);   // he just got here
    if (isCaptain(p.id)) { hit += 4; lost.unshift(p.n + ' (captain)'); }
    else if (personaOf(p) === 'Leader' && p.ovr >= 72) { hit += 2; lost.unshift(p.n + ' (a leader)'); }
    if (personaOf(p) === 'Diva') hit = Math.max(0, hit - 3);
    if (hit >= 3) lost.push(p.n);
    d -= hit;
  }
  for (const id of get) { const p = G.players[id]; if (p && p.ovr >= 86) d += 2; }
  d = Math.max(-10, d);
  return {d, why: lost.length ? `Traded away ${lost.slice(0, 2).join(' and ')}` : d > 0 ? 'A star joined the team' : 'Trade'};
}
// ---------- captains ----------
// One captain on offense, one on defense. Respected veterans steady the room: losses sting less,
// and naming one gives the locker room a lift. Trading or cutting a captain costs a lot more than an ordinary player.
const OFF_POS = new Set(['QB', 'RB', 'WR', 'TE', 'OT', 'IOL']), DEF_POS = new Set(['EDGE', 'DT', 'LB', 'CB', 'S']);
const leadScore = p => p.ovr + Math.min(10, Math.max(0, ageAdj(p) - 24) * 1.6) + (p.pos === 'QB' ? 4 : p.pos === 'LB' || p.pos === 'S' ? 2 : 0) + (p.how ? 0 : 3);
function captainCandidates(side) {
  const d = depth(G.user), set = side === 'off' ? OFF_POS : DEF_POS;
  return Object.keys(d).filter(pos => set.has(pos)).flatMap(pos => d[pos].slice(0, STARTERS[pos])).filter(p => !p.inj || p.injW !== 99).sort((a, b) => leadScore(b) - leadScore(a));
}
function captains() {
  G.captains = G.captains || {};
  for (const side of ['off', 'def']) { const id = G.captains[side]; if (!id || !G.players[id] || G.players[id].tm !== G.user) G.captains[side] = (captainCandidates(side)[0] || {}).id || null; }
  return G.captains;
}
const isCaptain = id => { const c = G.captains || {}; return c.off === id || c.def === id; };
// How much the captains steady the room: veterans who play well count most
function leadership() {
  const c = captains();
  return ['off', 'def'].reduce((a, side) => { const p = G.players[c[side]]; return a + (p ? (ageAdj(p) >= 28 ? 1 : .55) * (p.ovr >= 80 ? 1 : .7) : 0); }, 0);
}
function setCaptain(side, id) {
  const p = G.players[id]; if (!p || p.tm !== G.user) return false;
  const c = captains(), was = G.players[c[side]];
  if (c[side] === id) return true;
  c[side] = id;
  const vet = ageAdj(p) >= 28 && p.ovr >= 78;
  if (G.phase === 'offseason' || G.phase === 'preseason' || G.week === 0) chemShift(vet ? 2 : 0, `${p.n} named ${side === 'off' ? 'offensive' : 'defensive'} captain`);
  else chemShift(vet ? 0 : -2, `Took the C from ${was ? was.n : 'a captain'} midseason`);
  G.news.unshift(`${p.n} is the new ${side === 'off' ? 'offensive' : 'defensive'} captain.`);
  return true;
}
function chemCut(p) {
  if (!p) return 0;
  const vet = ageAdj(p) >= 28 && p.ovr >= 73, young = p.draftYr === G.season || p.rook;
  return (vet ? -3 : young && p.ovr >= 65 ? -2 : 0) + (isCaptain(p.id) ? -5 : 0);
}
function chemGame(g) {
  if (g.h !== G.user && g.a !== G.user) return;
  const me = g.h === G.user ? g.hs : g.as, op = g.h === G.user ? g.as : g.hs;
  const opp = g.h === G.user ? g.a : g.h;
  if (me > op) chemShift(g.po ? 3 : 2, g.po ? 'Playoff win' : `Beat the ${G.teams[opp].nick}`);
  else {
    const steady = leadership() >= 1.5 || hasPersona(G.user, 'Leader', p => p.ovr >= 74) ? 1 : 0, diva = hasPersona(G.user, 'Diva', p => p.ovr >= 80 && formOf(p) < 0) ? 1 : 0, mot = staffHas(G.user, 'HC', 'Motivator') ? 1 : 0, hot = staffHas(G.user, 'HC', 'Hothead') ? 1 : 0, hc = surname(staffOf(G.user).HC.n);
    chemShift(-Math.max(0, (op - me >= 17 ? 3 : 2) - steady - mot + hot + diva), op - me >= 17 ? `Blown out by the ${G.teams[opp].nick}${hot ? `, ${hc} lost his temper` : ''}` : `Lost to the ${G.teams[opp].nick}${steady ? ', the captains kept the room together' : mot ? `, ${hc} kept them together` : hot ? `, ${hc} lost his temper` : ''}`);
  }
}

// ---------- fans ----------
// The fan base: how many people follow the team (market size, then results) and how they feel right now.
// A loud building is worth a little at home; a fan-first owner judges you by it; trading their favorites costs you.
const MARKET = {DAL: 9.5, PIT: 6.5, GB: 6.2, NE: 6, SF: 6, PHI: 5.8, KC: 5.6, NYG: 5.2, CHI: 5.2, DEN: 4.6, SEA: 4.4, LV: 4.4, MIA: 4.2, BUF: 4.2, BAL: 4.2, DET: 4.2, MIN: 4, CLE: 4, NO: 3.8, NYJ: 3.8, WAS: 3.6, HOU: 3.4, LAR: 3.4, CIN: 3.4, ATL: 3.2, IND: 3.2, TB: 3.2, CAR: 2.8, TEN: 2.8, ARI: 2.6, LAC: 2.6, JAX: 2.4};
function fansOf() {
  if (!G.fans || G.fans.t !== G.user) { const r = record(G.user, G.season - 1); G.fans = {t: G.user, n: Math.round((MARKET[G.user] || 3.2) * 1e6), mood: clamp(50 + (r && r.w + r.l ? (r.w - r.l) * 1.5 : 0), 25, 80), log: []}; }
  return G.fans;
}
function fanShift(d, why) {
  const F = fansOf(), was = F.mood; F.mood = clamp(was + d, 0, 100);
  const real = F.mood - was, base = (MARKET[G.user] || 3.2) * 1e6;
  // a happy crowd grows the base faster than an angry one shrinks it, and the base never collapses
  const dn = Math.round(base * d * (d > 0 ? .0045 : .0035) / 1000) * 1000;
  F.n = Math.max(Math.round(base * .6), F.n + dn);
  if (real || dn) F.log.push({s: G.season, w: G.week, d: real, dn, why, now: F.mood});
  if (F.log.length > 80) F.log.splice(0, F.log.length - 80);
  return dn;
}
const fanLabel = m => m >= 80 ? 'Fired up' : m >= 62 ? 'Excited' : m >= 45 ? 'Hopeful' : m >= 30 ? 'Restless' : 'Furious';
const attendance = () => Math.round(clamp(84 + (fansOf().mood - 50) * .35, 70, 100));
// the crowd's lift at home, in win probability
const crowdEdge = () => (fansOf().mood - 55) * .00015;
function fanGame(g) {
  if (g.h !== G.user && g.a !== G.user) return;
  const me = g.h === G.user ? g.hs : g.as, op = g.h === G.user ? g.as : g.hs, opp = g.h === G.user ? g.a : g.h, m = me - op;
  const div = G.teams[opp].div === G.teams[G.user].div, nick = G.teams[opp].nick;
  if (g.po) { fanShift(m > 0 ? 6 : -3, m > 0 ? `Playoff win over the ${nick}` : `Playoff loss to the ${nick}`); return; }
  // the whole country is watching a prime-time game: it counts for more either way
  const pt = primeOf(G.season, g.wk, g.a, g.h), x = pt ? 1.5 : 1, on = pt ? ` on ${pt.n}` : '';
  if (m > 0) fanShift(Math.round(((m >= 21 ? 3 : 2) + (div ? 1 : 0)) * x), m >= 21 ? `Rout of the ${nick}${on}` : `Beat the ${nick}${div && !pt ? ' in the division' : on}`);
  else fanShift(-Math.round(((m <= -21 ? 4 : 2) + (div ? 1 : 0)) * x), m <= -21 ? `Blown out by the ${nick}${on}` : `Lost to the ${nick}${on}`);
}
// a player the crowd loves: a long-time starter or a star who has been here a while
function fanFavorite(p) {
  if (!p || !G.teams[p.tm]) return false;
  const ten = p.joined != null ? G.season - p.joined : 4;
  return (p.ovr >= 84 && ten >= 3) || (p.ovr >= 78 && ten >= 6) || !!(G.captains && Object.values(G.captains[p.tm] || {}).includes(p.id) && ten >= 2);
}

// ---------- prime time ----------
const PRIME_SLOTS = {
  open: {n: 'Kickoff Night', at: 'Thursday · 8:20 PM ET', d: 'The champions open the season at home.'},
  thu: {n: 'Thursday Night', at: 'Thursday · 8:15 PM ET'},
  tg: {n: 'Thanksgiving', at: 'Thursday · 12:30 PM ET', d: 'A holiday tradition.'},
  sun: {n: 'Sunday Night', at: 'Sunday · 8:20 PM ET'},
  mon: {n: 'Monday Night', at: 'Monday · 8:15 PM ET'},
};
// each week's national games, set once for the season like the real schedule: the best matchups, the biggest markets
// and last year's winners, spread around so no team hogs the spotlight. The champions open the season; Detroit and Dallas host on Thanksgiving
function primeSeason(s) {
  if (G.prime && G.prime.s === s && G.prime.v === 2) return G.prime;
  const out = {s, v: 2}, cnt = {}, champ = lastChamp(s), all = seasonGames(s), wp = {};
  for (const t of teamList()) { const r = record(t, s - 1), n = r.w + r.l; wp[t] = n ? r.w / n : .5; }
  for (let w = 1; w <= 18; w++) {
    const free = all.filter(g => g[0] === w), wk = {}, used = new Set();
    if (!free.length) continue;
    const take = (g, k) => { wk[g[1] + '@' + g[2]] = k; used.add(k); free.splice(free.indexOf(g), 1); cnt[g[1]] = (cnt[g[1]] || 0) + 1; cnt[g[2]] = (cnt[g[2]] || 0) + 1; };
    if (w === 1) { const g = free.find(x => x[2] === champ); if (g) take(g, 'open'); }
    if (w === 12) for (const t of ['DET', 'DAL']) { const g = free.find(x => x[2] === t); if (g) take(g, 'tg'); }
    const score = ([, a, h]) => teamRating(a).ovr + teamRating(h).ovr + ((MARKET[a] || 3) + (MARKET[h] || 3)) * 1.3 + (wp[a] + wp[h]) * 12 + (G.teams[a].div === G.teams[h].div ? 3 : 0) + hashStr('pt' + s + w + a + h) % 6
      - ((cnt[a] || 0) + (cnt[h] || 0)) * 2.2 - ((cnt[a] || 0) >= 6 || (cnt[h] || 0) >= 6 ? 99 : 0);
    for (const k of ['sun', 'mon', 'thu']) { if (k === 'thu' && (used.has('open') || used.has('tg'))) continue; free.sort((x, y) => score(y) - score(x)); if (free.length) take(free[0], k); }
    out[w] = wk;
  }
  return (G.prime = out);
}
const primeWeek = (s, w) => primeSeason(s)[w] || {};
// the reigning champion going into season s (Seattle won the title before the game begins)
const lastChamp = s => G.playoffs[s - 1] && G.playoffs[s - 1].champ || (s === 2026 ? 'SEA' : null);
function primeOf(s, w, a, h) { if (!w) return null; const k = primeWeek(s, w)[a + '@' + h]; return k ? {k, ...PRIME_SLOTS[k]} : null; }
// the season ahead for your team: strength of schedule, national games and the dates to circle
function seasonPreview(s) {
  s = s || G.season;
  const t = G.user, games = seasonGames(s).filter(g => g[1] === t || g[2] === t);
  const oppAvg = tm => { const L = seasonGames(s).filter(g => g[1] === tm || g[2] === tm).map(g => teamRating(g[1] === tm ? g[2] : g[1]).ovr); return L.reduce((x, y) => x + y, 0) / Math.max(1, L.length); };
  const avgs = teamList().map(tm => [tm, oppAvg(tm)]).sort((x, y) => y[1] - x[1]);
  const rank = avgs.findIndex(x => x[0] === t) + 1;
  const P = G.playoffs[s - 1], ko = P && P.elim && P.elim[t] !== undefined ? (G.results[s - 1] || []).filter(g => g.po && (g.a === t || g.h === t)).pop() : null;
  const koBy = ko ? (ko.h === t ? ko.a : ko.h) : null;
  const L = games.map(([w, a, h]) => {
    const opp = a === t ? h : a, home = h === t, ovr = teamRating(opp).ovr, pt = primeOf(s, w, a, h), tags = [];
    if (pt) tags.push(pt.n);
    if (lastChamp(s) === opp) tags.push('Defending champions');
    if (koBy === opp) tags.push('Playoff rematch');
    if (G.teams[opp].div === G.teams[t].div) tags.push('Division');
    return {w, opp, home, ovr, pt, tags, p: home ? homeWinP(opp, t) : 1 - homeWinP(t, opp)};
  });
  const firstHome = L.find(g => g.home);
  return {games: L, rank, avg: Math.round(avgs.find(x => x[0] === t)[1] * 10) / 10, prime: L.filter(g => g.pt), toughest: L.slice().sort((x, y) => y.ovr - x.ovr).slice(0, 3), firstHome, koBy};
}
// deadline day: what has moved around the league and who is still on the phone
function deadlineBuzz() {
  const s = G.season, S = situations(), out = [];
  for (const x of (G.leagueTrades || []).filter(x => x.s === s && x.when !== 'Offseason').slice(0, 8)) out.push({k: 'deal', t: x.b, text: `${G.teams[x.b].nick} get ${x.aGives[0]} from the ${G.teams[x.a].nick}${x.aGives.length > 1 ? ` and more` : ''}, sending back ${x.bGives.join(', ')}`, when: x.when, ga: x.ga, gb: x.gb, a: x.a});
  const rng = makeRng(hashStr('buzz' + s + G.week + (G.leagueTrades || []).length));
  const others = teamList().filter(t => t !== G.user);
  const sellers = others.filter(t => /Seller|Rebuilding/.test(S[t].status)).sort(() => rng() - .5).slice(0, 4);
  for (const t of sellers) { const b = onBlock(t, 2).map(x => x.p).sort((x, y) => y.ovr - x.ovr)[0]; if (b) out.push({k: 'rumor', t, id: b.id, text: `Sources: the ${G.teams[t].nick} are taking calls on ${b.n} (${b.pos}, ${b.ovr})`}); }
  const buyers = others.filter(t => S[t].status === 'Contender').sort(() => rng() - .5).slice(0, 3);
  for (const t of buyers) { const n = teamNeeds(t)[0]; if (n && n.level !== 'Low') out.push({k: 'rumor', t, text: `The ${G.teams[t].nick} are working the phones for ${n.pos === 'EDGE' ? 'a pass rusher' : n.pos === 'OT' || n.pos === 'IOL' ? 'line help' : n.pos === 'CB' || n.pos === 'S' ? 'secondary help' : `a ${n.pos}`}`}); }
  const ud = userDirection(), st = S[G.user] && S[G.user].status;
  out.push({k: 'you', t: G.user, text: `Around the league, the ${G.teams[G.user].nick} are seen as ${ud.dir === 'sell' ? 'sellers' : ud.dir === 'buy' ? 'buyers' : st === 'Contender' ? 'buyers' : /Seller|Rebuilding/.test(st) ? 'sellers' : 'a team that could go either way'}`});
  return out;
}

// ---------- the other general managers ----------
// every front office has a GM with a memory: fleece him and he wants more from you next time; deal fairly and he gives a little
const GM_FIRST = ['Mike', 'Dave', 'Brian', 'Joe', 'Rick', 'Steve', 'Tom', 'Chris', 'Ryan', 'Matt', 'Kevin', 'Brad', 'Andy', 'Jim', 'Scott', 'Pete', 'Ray', 'Dan', 'Terry', 'Ed', 'Ken', 'Ian', 'Marcus', 'Glenn', 'Sam', 'Paul', 'Tony', 'Greg', 'Nate', 'Phil', 'Lou', 'Russ'];
const GM_LAST = ['Hale', 'Corbin', 'Strand', 'Whitfield', 'Pryor', 'Lassiter', 'Dunmore', 'Kearns', 'Vance', 'Ashby', 'Royce', 'Mercer', 'Tolliver', 'Garrity', 'Lindqvist', 'Rourke', 'Sutter', 'Bramlett', 'Okafor', 'Delgado', 'Fenwick', 'Calloway', 'Sorensen', 'Pike', 'Winslow', 'Abernathy', 'Quarles', 'Bettencourt', 'Cline', 'Draper', 'Haverford', 'Moody'];
function gmName(t) { const L = teamList(), i = Math.max(0, L.indexOf(t)), h = hashStr('gmname'); return `${GM_FIRST[(i * 7 + h) % GM_FIRST.length]} ${GM_LAST[(i * 11 + (h >>> 5)) % GM_LAST.length]}`; }
function relOf(t) { G.rel = G.rel || {}; return (G.rel[t] = G.rel[t] || {v: 0, log: []}); }
function grudge(t, d, why) {
  if (!G.teams[t] || t === G.user || !d) return;
  const r = relOf(t); r.v = clamp(r.v + d, -50, 50); r.log.unshift({s: G.season, d, why}); if (r.log.length > 8) r.log.length = 8;
}
const relLabel = v => v <= -25 ? 'Holds a grudge' : v <= -10 ? 'Wary of you' : v >= 20 ? 'Loves dealing with you' : v >= 8 ? 'Friendly' : 'Neutral';
// your rival: the GM who likes you least, if anyone really dislikes you
function rivalGM() { const L = teamList().filter(t => t !== G.user).map(t => [t, relOf(t).v]).sort((a, b) => a[1] - b[1]); return L[0] && L[0][1] <= -15 ? L[0][0] : null; }
const GM_TALK = {
  beat: ['Tell your quarterback we said hi.', 'Same time next year?', 'That one felt good. Safe travels.', 'Your fans left early. Smart people.', 'We had that one circled. Thanks for showing up.'],
  lost: ['Lucky bounce. See you in the rematch.', 'Enjoy it while it lasts.', 'One game. That is all that was.'],
  fleeced: ['I will remember that trade.', 'Enjoy it. I will get you back.', 'My owner is still asking me about that deal. Thanks for that.'],
  poach: ['You can have him. We were moving on anyway.', 'Nice of you to pay him that much. Really.', 'Took our guy. Noted.'],
  out: ['Congratulations. Do not get used to it.', 'Enjoy the next round. We will be back.'],
  pre: ['We have had this one circled since the schedule came out.', 'Our guys are tired of hearing about your team.', 'Your offensive line is in for a long day.', 'Hope your team is healthy. It will need to be.'],
};
function trashTalk(t, kind) {
  const w = G.week || 0, key = G.season + '-' + w;
  if (G.talkAt === key) return;
  const L = GM_TALK[kind]; if (!L) return;
  G.talkAt = key;
  mail(`${gmName(t)}, ${G.teams[t].nick} GM`, L[(hashStr(t + kind + G.season + w) >>> 3) % L.length]);
}
const preGameTalk = t => GM_TALK.pre[(hashStr(t + G.season + 'pre') >>> 3) % GM_TALK.pre.length];
// after each of your games: knocking a team out, or running up the score, is remembered; rivals and grudges talk
function gmGame(g) {
  if (g.h !== G.user && g.a !== G.user) return;
  const opp = g.h === G.user ? g.a : g.h, m = (g.h === G.user ? g.hs - g.as : g.as - g.hs), r = relOf(opp);
  const div = G.teams[opp].div === G.teams[G.user].div, hot = r.v <= -10 || div || rivalGM() === opp;
  if (g.po && m > 0) { grudge(opp, -8, 'You knocked them out of the playoffs'); trashTalk(opp, 'out'); return; }
  if (m >= 24) grudge(opp, -3, 'You ran up the score on them');
  if (m < 0 && hot && rand() < .45) trashTalk(opp, 'beat');
  else if (m > 0 && hot && rand() < .25) trashTalk(opp, 'lost');
}
// signing a player who just left another team
function poached(p) {
  const t = p.fromTeam; if (!t || !G.teams[t] || t === G.user || p.ovr < 80) return;
  grudge(t, -5, `You signed ${p.n} away from them`);
  if (p.ovr >= 85 && relOf(t).v <= -10) trashTalk(t, 'poach');
}

// ---------- the owner ----------
const OWNER_TYPES = {
  patient: {n: 'Patient', d: 'Gives you time to build. Bad years cost you less and he waits longer before the hot seat.'},
  winnow: {n: 'Win-now', d: 'Wants the playoffs every year. Losing hurts more, and he hates a sell-off.'},
  meddler: {n: 'Meddler', d: 'Has opinions on every move and will veto trading away a fan favorite for less than he is worth.'},
  frugal: {n: 'Penny-pincher', d: 'Watches payroll. Spending to the cap costs you with him; room to spare earns credit.'},
  fans: {n: 'Fan-first', d: 'Judges you by the crowd as much as the record. Keep the building full.'},
};
function ownerOf() {
  if (!G.ownerT || G.ownerT.t !== G.user) { const k = Object.keys(OWNER_TYPES), h = hashStr('owner' + G.user + (G.seed || '')); G.ownerT = {t: G.user, type: k[h % k.length]}; }
  return {...OWNER_TYPES[G.ownerT.type], type: G.ownerT.type};
}
// a move the owner reacts to right away, outside the season review
function confNudge(d, why) {
  if (!d) return 0;
  G.conf = clamp((G.conf == null ? 55 : G.conf) + d, 0, 100);
  (G.confLog = G.confLog || []).push({s: G.season, event: 'move', d, why, now: G.conf});
  return d;
}
function ownerVeto(give, get) {
  if (ownerOf().type !== 'meddler') return null;
  const vGive = give.reduce((s, id) => s + assetValue(id), 0), vGet = get.reduce((s, id) => s + assetValue(id), 0);
  const fav = give.map(id => G.players[id]).find(p => p && p.tm === G.user && fanFavorite(p));
  return fav && vGet < vGive * 1.1 ? `Your owner vetoes it: ${fav.n} is a fan favorite, and he will not move him without a clear win in return.` : null;
}

// ---------- press conferences ----------
// After big moments the reporters want you. What you say moves the locker room, the owner and the fans,
// and a promise is remembered at the end of the year.
const PRESS = {
  opener: {q: s => `Week 1 is coming. What is the goal for ${s}?`, o: [
    {t: 'Playoffs or bust.', fx: {conf: 3, fans: 4}, promise: 'playoffs', note: 'You promised the playoffs'},
    {t: 'We are here to win the Super Bowl.', fx: {conf: 2, fans: 7, chem: 1}, promise: 'title', note: 'You promised a title run'},
    {t: 'We are building something. Be patient.', fx: {conf: -1, fans: -3, chem: 1}, own: {patient: 4, winnow: -5}}]},
  skid: {q: (s, n) => `That is ${n} straight losses. Is the season slipping away?`, o: [
    {t: 'I believe in this group. We fix it together.', fx: {chem: 3, fans: 1}},
    {t: 'Changes are coming if it does not turn around.', fx: {chem: -3, conf: 3, fans: 2}},
    {t: 'Ask the players. They have to play better.', fx: {chem: -6, fans: -1, conf: 1}}]},
  hot: {q: (s, n) => `${n} wins in a row. Is this a Super Bowl team?`, o: [
    {t: 'One week at a time.', fx: {chem: 2}},
    {t: 'Yes. We expect to win it all.', fx: {fans: 5, chem: 1}, promise: 'title', note: 'You said Super Bowl'},
    {t: 'We still have a lot to clean up.', fx: {conf: 2, chem: -1}}]},
  blowout: {q: () => 'What happened out there today?', o: [
    {t: 'That is on me. We were not ready.', fx: {chem: 3, conf: -1}},
    {t: 'Nobody in that room should be comfortable.', fx: {chem: -4, conf: 2, fans: 2}},
    {t: 'One bad day. We move on.', fx: {fans: -2}}]},
  deadline: {q: () => 'The trade deadline is this week. Buyers or sellers?', o: [
    {t: 'Buyers. We are going for it.', fx: {fans: 4, chem: 2}, own: {winnow: 4, frugal: -3}},
    {t: 'We will be smart. No panic moves.', fx: {}, own: {patient: 2}},
    {t: 'Everything is on the table for the future.', fx: {fans: -4, chem: -3}, own: {winnow: -5, patient: 3}}]},
  trade: {q: (s, n, x) => `Why make the ${x} trade?`, o: [
    {t: 'It makes us better right now.', fx: {fans: 3}, own: {winnow: 3}},
    {t: 'It sets us up for years.', fx: {fans: -1}, own: {patient: 3, winnow: -2}},
    {t: 'Business decision. Nothing personal.', fx: {chem: -2, fans: -2}, own: {frugal: 3}}]},
  wrap: {q: (s, n, x) => x === 'champ' ? 'Champions. What does this one mean?' : x === 'po' ? 'The season is over. Was it a success?' : 'No playoffs. What went wrong?', o: [
    {t: 'It is on me. I will be better.', fx: {chem: 3, fans: 2, conf: -1}},
    {t: 'We need better players, and we will get them.', fx: {fans: 3, chem: -3, conf: 2}},
    {t: 'We were closer than the record says.', fx: {fans: -2}, own: {patient: 2, winnow: -3}}]},
};
function pressAsk(k, n, x) {
  const P = PRESS[k]; if (!P || !G.teams[G.user]) return;
  G.presser = {k, s: G.season, w: G.week, q: P.q(G.season, n, x), opts: P.o.map(o => ({t: o.t}))};
}
function pressNow() {
  const p = G.presser;
  if (p && (p.s !== G.season || (G.phase === 'season' && G.week > p.w + 1))) G.presser = null;
  // a new season: the first question is about the goal
  if (!G.presser && G.phase === 'preseason' && !(G.pressDone || {})[G.season + 'opener']) pressAsk('opener');
  return G.presser;
}
// what an answer does, in words, before you give it
function pressFx(i) {
  const p = pressNow(); if (!p) return null;
  const o = PRESS[p.k].o[i], fx = {...o.fx}, own = o.own && o.own[ownerOf().type];
  if (own) fx.conf = (fx.conf || 0) + own;
  return fx;
}
function answerPress(i) {
  const p = pressNow(); if (!p) return null;
  const o = PRESS[p.k].o[i]; if (!o) return null;
  const fx = pressFx(i), said = `"${o.t}"`;
  if (fx.chem) chemShift(fx.chem, `Press conference: ${said}`);
  if (fx.conf) confNudge(fx.conf, `Press conference: ${said}`);
  if (fx.fans) fanShift(fx.fans, `Press conference: ${said}`);
  if (o.promise) G.promise = {s: G.season, k: o.promise, t: o.note};
  (G.pressDone = G.pressDone || {})[G.season + p.k] = 1;
  (G.pressLog = G.pressLog || []).push({s: G.season, w: G.week, q: p.q, a: o.t});
  G.news.unshift(`At the podium: ${said}`);
  G.presser = null;
  return fx;
}
function pressAfterGame(g, w) {
  if (g.h !== G.user && g.a !== G.user) return;
  const me = g.h === G.user ? g.hs : g.as, op = g.h === G.user ? g.as : g.hs, k = streak(G.user, G.season);
  if (op - me >= 21) pressAsk('blowout');
  else if (k && !k.win && k.n >= 3) pressAsk('skid', k.n);
  else if (k && k.win && k.n >= 4 && k.n % 2 === 0) pressAsk('hot', k.n);
  else if (w === DEADLINE_WEEK - 1 && !(G.pressDone || {})[G.season + 'deadline']) pressAsk('deadline');
}

// ---------- trade requests ----------
// Now and then a veteran asks out: benched for a younger player, stuck on a losing team at his age, or in a room
// that has gone sour. Rare (at most two a season, one at a time), and it always comes with choices: shop him, talk
// him down once, or tell him no. Until it is settled the room frets a little each week and teams know he wants out.
const activeRequest = () => Object.entries(G.requests || {}).find(([id, r]) => !r.done && G.players[id] && G.players[id].tm === G.user);
function tradeRequests(w) {
  G.requests = G.requests || {};
  for (const [id, r] of Object.entries(G.requests)) if (!r.done && (!G.players[id] || G.players[id].tm !== G.user)) r.done = 'traded';
  const open = activeRequest();
  if (open) { chemShift(-1, `${G.players[open[0]].n} still wants out`); return; }
  if (Object.values(G.requests).filter(r => r.s === G.season).length >= 2 || w < 4) return;
  const rec = record(G.user, G.season), losing = rec.w + rec.l >= 4 && rec.w / (rec.w + rec.l) < .35, room = chemOf();
  for (const p of roster(G.user).filter(x => ageAdj(x) >= 27 && x.ovr >= 78 && !x.inj && x.pos !== 'K' && x.pos !== 'P')) {
    if (G.requests[p.id]) continue;
    const vp = planForVet(p.id), benched = vp && (vp.plan === 'start' || vp.plan === 'phase');
    const why = benched ? `He lost his job to ${G.players[vp.young].n} and wants to start somewhere` : losing && ageAdj(p) >= 29 ? 'He is running out of time to win and does not see it happening here' : room < 35 ? 'He is fed up with the locker room' : null;
    if (!why) continue;
    const pr = (benched ? .07 : .025) * (room < 35 ? 2 : 1) * (isCaptain(p.id) ? .5 : 1);
    if (rand() < pr) {
      G.requests[p.id] = {s: G.season, w, why, talked: 0};
      G.news.unshift(`${p.n} has asked to be traded. ${why}.`);
      return;
    }
  }
}
// talk him down: works best when the room is good and he is not benched; you only get one try
function requestTalk(id) {
  const r = (G.requests || {})[id], p = G.players[id]; if (!r || r.done || !p || r.talked) return null;
  r.talked = 1;
  const vp = planForVet(id), benched = vp && (vp.plan === 'start' || vp.plan === 'phase');
  const ok = rand() < clamp(.35 + (chemOf() - 50) / 100 + (isCaptain(id) ? .15 : 0) - (benched ? .25 : 0), .1, .85);
  if (ok) { r.done = 'talked'; chemShift(1, `${p.n} took back his trade request`); if (G.block && G.block.ids.includes(id)) toggleBlock(id); G.news.unshift(`${p.n} took back his trade request after a talk.`); }
  else chemShift(-2, `Talks with ${p.n} went nowhere`);
  return {ok};
}
// tell him no: he stays, the room takes a hit now, and he plays a little flat for a while
function requestRefuse(id) {
  const r = (G.requests || {})[id], p = G.players[id]; if (!r || r.done || !p) return null;
  r.done = 'refused';
  chemShift(-3, `You refused ${p.n}'s trade request`);
  G.streak = G.streak || {}; G.streak[id] = (G.streak[id] || 0) - 2;
  if (G.block && G.block.ids.includes(id)) toggleBlock(id);
  G.news.unshift(`You told ${p.n} he is not going anywhere.`);
  return {ok: true};
}

// ---------- the coach's take, and his messages ----------
// Your head coach has a view on every deal: does it help him win games, does it cost him a player he trusts,
// does it fill the hole he keeps complaining about. He is not always right, and you can always overrule him.
function coachTake(give, get) {
  const mine = give.map(id => G.players[id]).filter(Boolean), theirs = get.map(id => G.players[id]).filter(Boolean);
  const dw = winsDelta(G.user, get, give), sit = situation(G.user), rebuild = sit && (sit.status === 'Rebuilding' || sit.status === 'Seller');
  const needs = new Set(teamNeeds(G.user).filter(n => n.level !== 'Low').map(n => n.pos));
  const d = depth(G.user), starter = p => d[p.pos] && d[p.pos].indexOf(p) > -1 && d[p.pos].indexOf(p) < STARTERS[p.pos];
  const lostStar = mine.filter(p => starter(p) || isCaptain(p.id)).sort((a, b) => b.ovr - a.ovr)[0];
  const fill = theirs.find(p => needs.has(p.pos) && !mine.some(q => q.pos === p.pos));
  const young = theirs.some(p => ageAdj(p) <= 25) || get.some(id => !G.players[id]);
  const sn = surname;
  let mood, line;
  if (dw >= .4 && !rebuild) { mood = 'love'; line = fill ? `Get it done. ${sn(fill.n)} fixes our ${fill.pos} problem today.` : `Get it done. That makes us better right now.`; }
  else if (dw >= .1) { mood = 'like'; line = fill ? `I like it. ${sn(fill.n)} helps at ${fill.pos}.` : `I like it. We are a little better this year.`; }
  else if (rebuild && young && dw > -.6) { mood = 'like'; line = `It hurts now, but you are building something. I can coach young guys.`; }
  else if (lostStar && isCaptain(lostStar.id)) { mood = 'hate'; line = `You are trading my captain? ${sn(lostStar.n)} holds that locker room together. I hate it.`; }
  else if (dw <= -.4) { mood = 'hate'; line = lostStar ? `Losing ${sn(lostStar.n)} costs us games this year. I would not do it.` : `That makes us worse this season. I would not do it.`; }
  else if (dw <= -.1) { mood = 'meh'; line = lostStar ? `I will miss ${sn(lostStar.n)}. Your call.` : `We get a little worse now. Your call.`; }
  else { mood = 'meh'; line = `Not much changes for us on the field. Your call.`; }
  return {mood, line, dw: Math.round(dw * 10) / 10};
}
function mail(from, t, act, w) {
  G.inbox = G.inbox || [];
  G.inbox.unshift({id: 'm' + Date.now() + Math.floor(rand() * 1e4), from, t, s: G.season, w: w != null ? w : G.week, act, read: 0});
  if (G.inbox.length > 60) G.inbox.length = 60;
}
// a note from the coach most weeks something is worth saying, never more than one
function coachMail(w) {
  G.coachSaid = G.coachSaid || {};
  const say = (key, t, act) => { if (G.coachSaid[key]) return false; G.coachSaid[key] = 1; mail('Coach', t, act, w); return true; };
  const s = G.season, rec = record(G.user, s);
  const hurt = roster(G.user).filter(p => p.inj && p.injW >= 3 && p.injW !== 99 && depth(G.user)[p.pos] && p.ovr >= 75);
  if (hurt[0] && say(`hurt${s}${hurt[0].id}`, `We lost ${hurt[0].n} for about ${plu(hurt[0].injW, 'week')}. I need a body at ${hurt[0].pos}. There is help on the street.`, {act: 'faSheet', k: hurt[0].pos})) return;
  if (w === DEADLINE_WEEK - 3 && !stanceOf() && say(`stance${s}`, `${stanceAdvice().line} Tell me which way we are going: buyer, hold or seller is on the trade screen.`, {act: 'tradeTab'})) return;
  if (w >= DEADLINE_WEEK - 2 && w < DEADLINE_WEEK) {
    const N = teamNeeds(G.user).filter(n => n.level === 'High')[0];
    if (N && say(`dl${s}`, `The deadline is ${DEADLINE_WEEK - w} week${DEADLINE_WEEK - w !== 1 ? 's' : ''} away. ${rec.w >= rec.l ? 'We can make a run.' : 'We need to decide who we are.'} If you can get me help at ${N.pos}, I will use it.`, {act: 'tradeTab'})) return;
  }
  for (const p of roster(G.user)) {
    const C = coachPlans(p.id);
    if (C && C.opts.find(o => o.pick).plan === 'start' && C.v.ovr - p.ovr <= 4 && !planOf(p.id) && say(`ready${s}${p.id}`, `I think ${p.n} is ready. He has earned a real shot at ${p.pos}.`, {act: 'coachPlan', id: p.id})) return;
  }
  if (w >= 4 && w % 3 === 1) {
    const N = teamNeeds(G.user).filter(n => n.level === 'High')[0];
    if (N && say(`need${s}${w}`, `Our ${N.pos} spot is the weak link. Teams are going after it every week.`, {act: 'tradeTab'})) return;
  }
  if (rec.l >= 3 && rec.w === 0 && say(`slump${s}`, `${rec.l} losses and nothing to show for it. The room is watching how we respond.`)) return;
  if (rec.w >= 5 && rec.l === 0 && say(`hot${s}`, `${rec.w}-0. Nobody gets comfortable. We keep stacking weeks.`)) return;
}

// ---------- the coach runs the depth chart ----------
// Before every game the coach sets the lineup: the better player starts, a hot hand gets the nod in a close call,
// and an order you set by hand stands until a backup is clearly better (unless you told him to leave your order alone).
// When a starting job changes for football reasons he tells you, once.
const coachScore = (p, pos) => p.ovr - flexPen(p, pos) + clamp(formOf(p), -3, 3) * .5;
function coachDepth(w) {
  const t = G.user, auto = G.coachDepth !== false, moves = [];
  const fresh = () => { if (CACHE) { delete CACHE.d[t]; delete CACHE.tr[t]; } };
  G.depthOrder = G.depthOrder || {};
  if (!G.depthBy) { G.depthBy = {}; for (const k in G.depthOrder) if (G.depthOrder[k].length) G.depthBy[k] = 'you'; }   // older saves: an order there was yours
  const was0 = G.lastStart || {};
  for (const pos of POS_ORDER) {
    if (pos === 'K' || pos === 'P') continue;
    const n = STARTERS[pos], mine = G.depthBy[pos] === 'you' && G.depthOrder[pos] && G.depthOrder[pos].length;
    if (mine) {
      // your order stands until a backup is clearly better, and only if you let the coach step in
      if (!auto) continue;
      for (let k = 0; k < 2; k++) {
        fresh();
        const L = depth(t)[pos]; if (L.length <= n) break;
        const planned = id => (G.plans || {})[id] && G.plans[id].plan === 'start';
        const weak = L.slice(0, n).filter(p => !planned(p.id)).sort((a, b) => coachScore(a, pos) - coachScore(b, pos))[0];
        const best = L.slice(n).sort((a, b) => coachScore(b, pos) - coachScore(a, pos))[0];
        if (!weak || !best || coachScore(best, pos) - coachScore(weak, pos) < 3) break;
        const order = L.map(p => p.id), i = order.indexOf(weak.id), j = order.indexOf(best.id);
        order[i] = best.id; order[j] = weak.id;                 // a straight swap: he starts, the starter sits
        G.depthOrder[pos] = order; G.depthBy[pos] = 'coach';
        moves.push({pos, inn: best, out: weak, manual: true});
      }
      continue;
    }
    // the coach's own call: the best players start, last week's starter keeps the job in a close call
    delete G.depthOrder[pos]; delete G.depthBy[pos]; fresh();
    if (!auto) continue;                                   // coach off: straight by overall
    const L = depth(t)[pos]; if (L.length <= n) continue;
    const inc = new Set(was0[pos] || []), sc = p => coachScore(p, pos) + (inc.has(p.id) ? 1.5 : 0);
    const st = L.slice().sort((a, b) => sc(b) - sc(a)).slice(0, n).sort((a, b) => b.ovr - a.ovr);
    const order = [...st, ...L.filter(p => !st.includes(p))].map(p => p.id);
    if (order.some((id, i) => id !== L[i].id)) { G.depthOrder[pos] = order; G.depthBy[pos] = 'coach'; }
  }
  fresh();
  // who starts now, and who is new to the lineup for a football reason (not an injury or a trade)
  G.startedWk = G.startedWk || {};
  const d = depth(t), was = G.lastStart || {}, hurt = new Set(G.lastHurt || []), news = moves.slice();
  for (const pos of POS_ORDER) {
    const now = d[pos].slice(0, STARTERS[pos]);
    for (const p of now) {
      const back = G.startedWk[p.id] && G.startedWk[p.id].s === G.season && w - G.startedWk[p.id].w <= 8;
      if (w > 1 && was[pos] && !was[pos].includes(p.id) && !back && !hurt.has(p.id) && !news.some(m => m.inn === p)) {
        const gone = was[pos].map(id => G.players[id]).filter(q => q && q.tm === t && !q.inj && !now.includes(q))[0];
        if (gone) news.push({pos, inn: p, out: gone});
      }
      G.startedWk[p.id] = {s: G.season, w};
    }
    was[pos] = now.map(p => p.id);
  }
  G.lastStart = was; G.lastHurt = roster(t).filter(p => p.inj).map(p => p.id);
  if (!news.length) return;
  const why = m => m.inn.ovr > m.out.ovr ? `${m.inn.ovr} to ${m.out.ovr}${m.inn.inGain > 0 ? `, and he has climbed ${m.inn.inGain} this year` : ''}` : `he is playing better right now`;
  const lines = news.slice(0, 3).map(m => `${m.inn.n} starts at ${m.pos} over ${m.out.n} (${why(m)})${m.manual ? '. You had it the other way' : ''}`);
  mail('Coach', `Lineup change for Week ${w}: ${lines.join('; ')}.${news.some(m => m.manual) ? ' If you disagree, set it back on the depth chart and turn off Coach handles the depth chart.' : ''}`, {act: 'depthOpen', k: news[0].pos}, w);
  for (const m of news.slice(0, 3)) G.news.unshift(`Week ${w}: ${m.inn.n} takes over at ${m.pos} from ${endName(m.out.n)}`);
}
function lineupSpot(id) {
  const p = G.players[id]; if (!p || p.tm !== G.user) return null;
  const d = depth(G.user);
  for (const pos of POS_ORDER) { const i = d[pos].indexOf(p); if (i >= 0) return {pos, i, starter: i < STARTERS[pos], over: i < STARTERS[pos] ? d[pos][STARTERS[pos]] : null}; }
  return p.inj ? {pos: p.pos, hurt: true} : null;
}
function setCoachDepth(on) { G.coachDepth = !!on; }

// ---------- the week in a few lines ----------
function weekNews(w, games) {
  const g = games.find(x => x.h === G.user || x.a === G.user), r = record(G.user, G.season);
  if (g) { const home = g.h === G.user, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = G.teams[home ? g.a : g.h].nick;
    G.news.unshift(`Week ${w}: ${us > them ? 'beat' : us < them ? 'lost to' : 'tied'} the ${opp}, ${Math.max(us, them)}-${Math.min(us, them)}. You are ${r.w}-${r.l}.`); }
  else G.news.unshift(`Week ${w}: bye. You are ${r.w}-${r.l}.`);
  if (w >= 4) {
    const L = teamList().map(t => ({t, r: record(t, G.season)}));
    const unbeaten = L.filter(x => x.r.l === 0 && x.r.w > 0).map(x => G.teams[x.t].nick), winless = L.filter(x => x.r.w === 0 && x.r.l > 0).map(x => G.teams[x.t].nick);
    // only when the list changes: a streak ending is news, the same names every week are not
    const ku = unbeaten.join(), kw = winless.join(); G.wk = G.wk || {};
    if (ku !== G.wk.u) { if (unbeaten.length && unbeaten.length <= 4) G.news.unshift(`Still unbeaten after Week ${w}: ${unbeaten.join(', ')}.`); else if (!unbeaten.length && G.wk.u) G.news.unshift(`Nobody is unbeaten anymore. The last perfect season ended in Week ${w}.`); G.wk.u = ku; }
    if (kw !== G.wk.w) { if (winless.length && winless.length <= 3) G.news.unshift(`Still winless after Week ${w}: ${winless.join(', ')}.`); G.wk.w = kw; }
  }
  if (G.news.length > 150) G.news.length = 150;
}

// ---------- in-season development ----------
// Players change during the season too. Streaks come and go week to week; young players who play and have room to
// grow pick up a point here and there; a hot young player can break out in the middle of a season; and the oldest
// veterans wear down late in the year. Gains during the season count toward the offseason, so nobody grows twice.
// What a player produced so far this season, per game, in the numbers that matter at his position
function prodMetric(p, st, team) {
  const g = Math.max(1, st.gp || 0);
  switch (p.pos) {
    case 'QB': return st.att >= 30 ? (st.py + 20 * (st.ptd || 0) - 45 * (st.int || 0) - 6 * (st.sacked || 0)) / st.att : null;
    case 'RB': return st.car >= 15 ? ((st.ry || 0) + 20 * (st.rtd || 0) + .6 * (st.recy || 0)) / g / 10 : null;
    case 'WR': case 'TE': return st.tgt >= 8 ? ((st.recy || 0) + 20 * (st.rectd || 0)) / g / 10 + ((st.recy || 0) / st.tgt) * .3 : null;
    case 'EDGE': case 'DT': return g >= 2 ? (4 * (st.sk || 0) + .6 * (st.tkl || 0) + (st.pd || 0)) / g : null;
    case 'LB': return g >= 2 ? ((st.tkl || 0) + 3 * (st.sk || 0) + 4 * (st.dint || 0) + 1.5 * (st.pd || 0)) / g : null;
    case 'CB': case 'S': return g >= 2 ? (5 * (st.dint || 0) + 1.8 * (st.pd || 0) + .4 * (st.tkl || 0)) / g : null;
    case 'OT': case 'IOL': return team ? team.ol : null;     // linemen: how the line protects and opens holes
    default: return null;
  }
}
// The line's work, per team: fewer sacks allowed and more yards a carry
function lineByTeam() {
  const S = G.stats[G.season] || {}, out = {};
  for (const t of teamList()) {
    let sk = 0, ry = 0, car = 0, gp = 0;
    for (const p of roster(t)) { const st = S[p.id]; if (!st) continue; if (p.pos === 'QB') { sk += st.sacked || 0; gp = Math.max(gp, st.gp || 0); } if (p.pos === 'RB') { ry += st.ry || 0; car += st.car || 0; } }
    out[t] = {ol: gp ? -sk / gp + (car ? ry / car : 4) * .8 : null};
  }
  return out;
}
// Each week from Week 3: how every regular is producing against what his rating says he should, at his position
// (a z-score of his production after allowing for his overall). Good tape moves a rating up, bad tape down.
function perfScores() {
  const S = G.stats[G.season] || {}, line = lineByTeam(), byPos = {};
  for (const p of Object.values(G.players)) {
    if (!G.teams[p.tm]) continue;
    const st = S[p.id]; if (!st || (st.gp || 0) < 2) continue;
    const m = prodMetric(p, st, line[p.tm]); if (m == null || !isFinite(m)) continue;
    (byPos[p.pos] = byPos[p.pos] || []).push({p, m});
  }
  const z = {};
  for (const L of Object.values(byPos)) {
    if (L.length < 8) continue;
    const n = L.length, mx = L.reduce((a, x) => a + x.p.ovr, 0) / n, my = L.reduce((a, x) => a + x.m, 0) / n;
    const sxx = L.reduce((a, x) => a + (x.p.ovr - mx) ** 2, 0) || 1, b = L.reduce((a, x) => a + (x.p.ovr - mx) * (x.m - my), 0) / sxx;
    const res = L.map(x => x.m - (my + b * (x.p.ovr - mx))), sd = Math.sqrt(res.reduce((a, r) => a + r * r, 0) / n) || 1;
    L.forEach((x, k) => { z[x.p.id] = Math.round(res[k] / sd * 100) / 100; });
  }
  return z;
}
// How set in stone a player's rating is: rookies and young players move the most, veterans with a long record little
function establishment(p) {
  const a = ageAdj(p);
  const e = a <= 23 || p.rook ? 1 : a <= 25 ? .75 : a <= 28 ? .4 : .25;
  // a proven star is established at any age; linemen are judged as a unit, so each moves less
  return (p.ovr >= 86 ? Math.min(e, .4) : p.ovr >= 82 ? Math.min(e, .6) : e) * (p.pos === 'OT' || p.pos === 'IOL' ? .5 : 1);
}
// How far and how often a rating can swing in-season. Everyone moves with how he plays; the young move most.
function swing(p) {
  const a = ageAdj(p), ol = p.pos === 'OT' || p.pos === 'IOL';
  const rate = (a <= 23 || p.rook ? 1 : a <= 25 ? .85 : a <= 28 ? .7 : .6) * (ol ? .6 : 1);
  const cap = (a <= 23 || p.rook ? 8 : a <= 25 ? 7 : 6) - (p.ovr >= 86 ? 1 : 0) - (ol ? 2 : 0);
  return {rate, cap};
}
// How his production compares with his rating this year, and how far his rating has moved because of it
function perfTrend(p) {
  const z = (G.perfZ || {})[p.id], mv = p.perfMove && p.perfMove.s === G.season ? p.perfMove.n : 0;
  if (z == null && !mv) return null;
  const label = z == null ? (mv > 0 ? 'Played above his rating' : 'Played below his rating') : z >= 1.2 ? 'Playing well above his rating' : z >= .5 ? 'Playing above his rating' : z <= -1.2 ? 'Playing well below his rating' : z <= -.5 ? 'Playing below his rating' : 'Playing to his rating';
  return {label, z: z || 0, moved: mv, good: (z || mv) > 0 && Math.abs(z || 1) >= .5, bad: (z || mv) < 0 && Math.abs(z || 1) >= .5};
}
function inSeasonGrowth(w) {
  G.streak = G.streak || {};
  // hot and cold streaks come and go week to week
  for (const p of Object.values(G.players)) {
    if (!G.teams[p.tm] || p.inj) continue;
    const s = (G.streak[p.id] || 0) * .75 + randn() * .9;
    G.streak[p.id] = Math.round(s * 10) / 10;
  }
  // young players with room to grow and real snaps keep developing through the year, a little
  const starters = {};
  for (const t of teamList()) { const d = depth(t); for (const pos of POS_ORDER) for (const p of d[pos].slice(0, STARTERS[pos])) starters[p.id] = 1; }
  for (const p of Object.values(G.players)) {
    if (!G.teams[p.tm] || p.inj) continue;
    const a = ageAdj(p), room = (p.pot || p.ovr) - p.ovr, plays = starters[p.id] || (p.devShare || 0) > w * .2;
    const dev = coachDev(p);
    if (a <= 25 && room > 0 && plays && (p.inGain || 0) < 9 && rand() < Math.min(.15, room * .009 * dev) * (a <= 23 ? 1 : .7)) bump(p, 1);
  }
  if (w < 3) return;
  const Z = perfScores();
  G.perfZ = Z;
  for (const [id, z] of Object.entries(Z)) {
    const p = G.players[id]; if (!p || p.inj) continue;
    const est = establishment(p), sw = swing(p), cap = sw.cap, ol = p.pos === 'OT' || p.pos === 'IOL';
    const moved = p.perfMove && p.perfMove.s === G.season ? p.perfMove.n : 0;
    // the further his tape is from his rating, the likelier a point moves, and young players move most
    const pr = Math.min(.5, Math.max(0, Math.abs(z) - .4) * .34 * sw.rate);
    if (Math.abs(z) > .5 && rand() < pr) {
      const dir = z > 0 ? 1 : -1;
      if (dir > 0 && (moved >= cap || (p.inGain || 0) >= 9)) continue;
      if (dir < 0 && moved <= -cap) continue;
      bump(p, dir);
      if (dir > 0 && p.ovr > (p.pot || 0)) p.pot = p.ovr;
      p.perfMove = {s: G.season, n: moved + dir};
    }
    // a breakout: young, playing far above his rating for weeks
    if (!ol && est >= .75 && p.ovr < 82 && (p.inGain || 0) <= 4 && z >= 1.6 && w >= 5 && p.brk !== G.season && rand() < .08) {
      p.brk = G.season;
      const j = 3 + Math.floor(rand() * 3), old = p.ovr;
      bump(p, j);
      if (p.ovr > (p.pot || 0)) p.pot = p.ovr + 1;
      histInit(p, old - (p.inGain || 0) + j, G.season); p.hist.push([G.season, p.ovr, `Breakout, Week ${w}`]);
      G.form[p.id] = Math.max(G.form[p.id] || 0, 3);
      (G.brkLog = G.brkLog || []).push({id: p.id, old, now: p.ovr, s: G.season, w});
      if (p.tm === G.user || p.ovr >= 80) G.news.unshift(`${p.n} (${p.tm} ${p.pos}) is breaking out: ${old} → ${p.ovr}.`);
    }
  }
  // the oldest legs wear down late in the year, whatever the tape says
  if (w >= 10) for (const p of Object.values(G.players)) if (G.teams[p.tm] && !p.inj && ageAdj(p) >= 32 && rand() < .012) bump(p, -1);
}
function bump(p, d) {
  const old = p.ovr;
  p.ovr = clamp(p.ovr + d, 40, 99);
  p.inGain = (p.inGain || 0) + (p.ovr - old);
}

// ---------- coaching staff, scheme fits and game plans ----------
// Every team has a head coach and two coordinators. The offensive coordinator runs a scheme and so does the defensive
// coordinator; players whose attributes suit the scheme play a little better in it. Ratings run about 60 to 92.
// Staffs live their own lives: losing coaches get fired (some in midseason), hot coordinators land head jobs, and new
// head coaches bring their own people. You hire yours in one tap, before Week 1 of your first season and every offseason.
const OFF_SCHEMES = {
  'West Coast': {d: 'Quick, short throws and yards after the catch', pass: .02, deep: -.04, cmp: .02, ypc: 0, keys: {QB: ['Accuracy', 'Decisions'], WR: ['Route running', 'After the catch'], TE: ['Route running', 'After the catch'], RB: ['Receiving'], OT: ['Pass blocking'], IOL: ['Pass blocking']}},
  'Vertical': {d: 'Stretch the field and take shots deep', pass: .04, deep: .06, cmp: -.01, ypc: 0, keys: {QB: ['Arm', 'Poise'], WR: ['Deep threat', 'Hands'], TE: ['Deep threat', 'Hands'], RB: ['Ball security'], OT: ['Pass blocking'], IOL: ['Pass blocking']}},
  'Power Run': {d: 'Downhill runs behind a physical line', pass: -.07, deep: 0, cmp: .01, ypc: .25, keys: {QB: ['Decisions'], RB: ['Power', 'Ball security'], WR: ['Chains'], TE: ['Chains', 'Hands'], OT: ['Run blocking'], IOL: ['Run blocking']}},
  'Zone Run': {d: 'Outside zone, play action and a quarterback who moves', pass: -.03, deep: .02, cmp: .01, ypc: .15, keys: {QB: ['Mobility'], RB: ['Vision'], WR: ['After the catch'], TE: ['After the catch'], OT: ['Run blocking', 'Discipline'], IOL: ['Run blocking', 'Discipline']}},
};
const DEF_SCHEMES = {
  'Pressure': {d: 'Blitz-heavy: get after the quarterback', sack: .08, cmp: .01, deep: 0, ypc: 0, keys: {EDGE: ['Pass rush'], DT: ['Pass rush', 'Playmaking'], LB: ['Pass rush'], S: ['Blitzing'], CB: ['Coverage']}},
  'Coverage': {d: 'Two deep safeties: take away the big play', sack: -.05, cmp: -.015, deep: -.02, ypc: .05, keys: {CB: ['Coverage', 'Ball skills'], S: ['Coverage', 'Ball skills'], LB: ['Coverage'], EDGE: ['Pass rush'], DT: ['Pass rush']}},
  'Gap Control': {d: 'Win up front and stop the run', sack: 0, cmp: .005, deep: 0, ypc: -.2, keys: {DT: ['Run defense', 'Tackling'], LB: ['Run defense', 'Tackling'], EDGE: ['Run defense'], S: ['Run support', 'Tackling'], CB: ['Tackling']}},
};
// every coach has something he is known for, and about half of them have a habit that costs you
const COACH_TR = {
  HC: {Developer: 'Young players grow faster', Motivator: 'His teams play hard; losses sting the room less', Tactician: 'Wins the close calls on game day', 'Culture builder': 'The locker room starts every year tighter', 'Player health': 'Fewer injuries'},
  OC: {'QB whisperer': 'Quarterbacks develop faster and play sharper', 'Play designer': 'Gets more out of the offense he has', 'Run game guru': 'More yards per carry', Teacher: 'Young offensive players grow faster'},
  DC: {'Pressure artist': 'More sacks', 'Ball hawk': 'More interceptions', 'Run stopper': 'Fewer yards per carry allowed', Teacher: 'Young defensive players grow faster'},
};
const COACH_WK = {
  HC: {'Old school': 'Trusts veterans: young players grow slower', 'Hard camps': 'Tough practices: more injuries', Hothead: 'Losses hit the locker room harder', Conservative: 'Rarely goes for it on fourth down'},
  OC: {Predictable: 'Defenses figure him out: the offense plays a bit worse', Stubborn: 'Runs his system no matter who he has: fit counts double'},
  DC: {Predictable: 'Offenses figure him out: the defense plays a bit worse', Stubborn: 'Runs his system no matter who he has: fit counts double'},
};
const HC_TRAITS = COACH_TR.HC;
const COACH_BG = {college: 'College head coach', exHC: 'Former NFL head coach', coord: 'NFL coordinator', pos: 'NFL position coach', promo: 'Promoted from within'};
// real coaches who can turn up on the market. Labeled by the kind of résumé they bring, not by any current job; ages as of 2026.
const REAL_COACHES = [
  ['Kirby Smart', 'HC', 'college', 88, 51, 'Culture builder'], ['Curt Cignetti', 'HC', 'college', 85, 65, 'Culture builder'], ['Dan Lanning', 'HC', 'college', 84, 40, 'Motivator'],
  ['Ryan Day', 'HC', 'college', 84, 47, 'Tactician'], ['Marcus Freeman', 'HC', 'college', 83, 40, 'Motivator'], ['Kalen DeBoer', 'HC', 'college', 83, 52, 'Tactician'],
  ['Steve Sarkisian', 'HC', 'college', 83, 52, 'Developer'], ['Lane Kiffin', 'HC', 'college', 82, 51, 'Tactician'], ['Dabo Swinney', 'HC', 'college', 80, 57, 'Culture builder'],
  ['Brian Flores', 'HC', 'exHC', 82, 45, 'Tactician'], ['Doug Pederson', 'HC', 'exHC', 79, 58, 'Motivator'], ['Brian Daboll', 'HC', 'exHC', 78, 51, 'Developer'],
  ['Ron Rivera', 'HC', 'exHC', 77, 64, 'Culture builder'], ['Bill O\'Brien', 'HC', 'exHC', 76, 57, 'Developer'], ['Frank Reich', 'HC', 'exHC', 76, 65, 'Player health'],
  ['Jerod Mayo', 'HC', 'exHC', 74, 40, 'Motivator'], ['Antonio Pierce', 'HC', 'exHC', 73, 48, 'Motivator'],
  ['Josh McDaniels', 'OC', 'exHC', 82, 50, 'QB whisperer', 'West Coast'], ['Kliff Kingsbury', 'OC', 'exHC', 80, 47, 'Play designer', 'Vertical'], ['Greg Roman', 'OC', 'coord', 78, 54, 'Run game guru', 'Power Run'],
  ['Chip Kelly', 'OC', 'exHC', 78, 63, 'Play designer', 'Zone Run'], ['Arthur Smith', 'OC', 'exHC', 77, 44, 'Run game guru', 'Power Run'], ['Eric Bieniemy', 'OC', 'coord', 77, 57, 'Teacher', 'West Coast'],
  ['Byron Leftwich', 'OC', 'coord', 76, 46, 'QB whisperer', 'Vertical'], ['Pep Hamilton', 'OC', 'coord', 73, 51, 'QB whisperer', 'West Coast'], ['Shane Waldron', 'OC', 'coord', 72, 47, 'Teacher', 'Zone Run'],
  ['Vic Fangio', 'DC', 'coord', 86, 68, 'Ball hawk', 'Coverage'], ['Steve Spagnuolo', 'DC', 'coord', 85, 67, 'Pressure artist', 'Pressure'], ['Jim Schwartz', 'DC', 'exHC', 82, 60, 'Pressure artist', 'Pressure'],
  ['Lou Anarumo', 'DC', 'coord', 80, 60, 'Ball hawk', 'Coverage'], ['Wink Martindale', 'DC', 'coord', 79, 63, 'Pressure artist', 'Pressure'], ['Dennis Allen', 'DC', 'exHC', 79, 54, 'Run stopper', 'Gap Control'],
  ['Matt Eberflus', 'DC', 'exHC', 77, 56, 'Teacher', 'Coverage'], ['Gus Bradley', 'DC', 'exHC', 75, 60, 'Teacher', 'Coverage'], ['Todd Grantham', 'DC', 'coord', 72, 60, 'Run stopper', 'Gap Control'],
];
function realCoach(row) {
  const [n, role, bg, rat, age, tr, sch] = row;
  return {id: 'R' + hashStr(n).toString(36), n, role, rat, age: age + Math.max(0, G.season - 2026), since: G.season, tr, wk: null, sch: sch || undefined, bg: COACH_BG[bg], real: 1};
}
// older saves: give a coach his traits the first time he is looked at
function ensureTraits(c) {
  if (!c || c.trv) return c;
  const h = hashStr('trait' + c.id + c.n), T = COACH_TR[c.role] || {}, W = COACH_WK[c.role] || {};
  if (!c.tr || !T[c.tr]) c.tr = Object.keys(T)[h % Object.keys(T).length];
  if (c.wk === undefined) c.wk = c.real || ((h >> 5) % 100) >= 45 ? null : Object.keys(W)[(h >> 11) % Object.keys(W).length];
  if (!c.bg) c.bg = c.role === 'HC' ? ((h >> 3) % 3 ? COACH_BG.coord : COACH_BG.exHC) : (h >> 3) % 3 ? COACH_BG.pos : COACH_BG.coord;
  c.trv = 1; return c;
}
// a college coach needs a year to learn the pro game
const effRat = c => !c ? 70 : c.rat - (c.bg === COACH_BG.college && !c.nfl && G.season <= (c.since || 0) ? 3 : 0);
const staffHas = (t, role, k) => { const S = G.staff && G.staff[t], c = S && S[role]; return !!c && (c.tr === k || c.wk === k); };
// how fast a young player grows under his staff: the head coach's approach and his own coordinator's
function coachDev(p, S) {
  S = S || (G.staff && G.staff[p.tm]); if (!S) return 1;
  const a = ageAdj(p), young = a <= 25 || expOf(p, G.season) <= 3, side = OFF_L.includes(p.pos) ? S.OC : DEF_L.includes(p.pos) ? S.DC : null;
  let m = 1;
  if (young) {
    if (S.HC && S.HC.tr === 'Developer') m += .3;
    if (S.HC && S.HC.wk === 'Old school') m -= .22;
    if (side && side.tr === 'Teacher') m += .2;
    if (side) m += (side.rat - 74) * .008;
  }
  if (p.pos === 'QB' && a <= 30 && S.OC && S.OC.tr === 'QB whisperer') m += .4;
  if (young && p.tm && G.teams[p.tm] && (depth(p.tm)[p.pos] || []).some(q => q !== p && personaOf(q) === 'Mentor' && q.age >= 28)) m += .18;
  return Math.max(.6, m);
}
const injMult = t => staffHas(t, 'HC', 'Player health') ? .8 : staffHas(t, 'HC', 'Hard camps') ? 1.22 : 1;
const OFF_L = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL'], DEF_L = ['EDGE', 'DT', 'LB', 'CB', 'S'];
const CFIRST = ['Mike', 'Dan', 'Bill', 'Steve', 'Ron', 'Mark', 'Jim', 'Tom', 'Greg', 'Gary', 'Kevin', 'Brian', 'Scott', 'Todd', 'Pete', 'Rick', 'Frank', 'Joe', 'Dave', 'Ken', 'Doug', 'Jeff', 'Chris', 'Matt', 'Kyle', 'Sean', 'Ryan', 'Josh', 'Ben', 'Nick', 'Drew', 'Brent', 'Wade', 'Lou', 'Vic', 'Marcus', 'Darnell', 'Andre', 'Terrell', 'Derrick', 'Lamar', 'Curtis', 'Raheem', 'Jerome', 'Leslie', 'Hal', 'Glenn', 'Art'];
const CLAST = ['Halloran', 'Whitfield', 'Brennan', 'Castellano', 'Dunleavy', 'Hargrove', 'Kessler', 'Lombardo', 'McAllister', 'Novak', 'Pruitt', 'Radcliffe', 'Sandoval', 'Tolliver', 'Vance', 'Wexler', 'Yancey', 'Ashford', 'Bellamy', 'Corcoran', 'Delacroix', 'Engstrom', 'Fairbanks', 'Garrity', 'Holcomb', 'Iverson', 'Jessup', 'Kirkland', 'Lindqvist', 'Mercer', 'Oakley', 'Pendleton', 'Quarles', 'Rourke', 'Strickland', 'Thornburg', 'Upshaw', 'Valdez', 'Winslow', 'Abernathy', 'Blackwell', 'Crowder', 'Driscoll', 'Esposito', 'Flanagan', 'Gaffney', 'Hensley', 'Kowalski', 'Lattimore', 'Mabry', 'Nesbitt', 'Ogletree', 'Prescott', 'Rasmussen', 'Sorensen', 'Tierney', 'Underwood', 'Whitaker', 'Ackerman', 'Battaglia'];
const pickKey = (o, r) => { const k = Object.keys(o); return k[Math.floor(r() * k.length) % k.length]; };
function coachName(r) {
  const used = new Set(); if (G.staff) for (const S of Object.values(G.staff)) for (const c of Object.values(S)) if (c) used.add(c.n);
  for (const L of Object.values(G.coachPool || {})) for (const c of L) used.add(c.n);
  for (let k = 0; k < 60; k++) { const n = CFIRST[Math.floor(r() * CFIRST.length)] + ' ' + CLAST[Math.floor(r() * CLAST.length)]; if (!used.has(n)) return n; }
  return CFIRST[Math.floor(r() * CFIRST.length)] + ' ' + CLAST[Math.floor(r() * CLAST.length)] + ' Jr.';
}
function makeCoach(role, r, base) {
  const c = {id: 'C' + Math.floor(r() * 2e9).toString(36), n: coachName(r), role, rat: Math.round(clamp((base || 74) + (r() + r() - 1) * 13, 60, 92)), age: 36 + Math.floor(r() * 24), since: G.season};
  if (role === 'OC') c.sch = pickKey(OFF_SCHEMES, r);
  if (role === 'DC') c.sch = pickKey(DEF_SCHEMES, r);
  c.tr = pickKey(COACH_TR[role], r); if (role === 'HC') c.age += 4;
  c.wk = r() < .45 ? pickKey(COACH_WK[role], r) : null;
  c.bg = role === 'HC' ? (r() < .7 ? COACH_BG.coord : COACH_BG.exHC) : r() < .55 ? COACH_BG.pos : COACH_BG.coord;
  c.trv = 1;
  return c;
}
function initStaff() {
  G.staff = {};
  for (const t of teamList()) {
    const r = makeRng(hashStr('staff-' + t)), S = G.staff[t] = {HC: makeCoach('HC', r, 76), OC: makeCoach('OC', r, 74), DC: makeCoach('DC', r, 74)};
    S.HC.since = G.season - Math.floor(r() * 6);
  }
  refreshCoachPool(makeRng(hashStr('pool-' + G.season)));
}
function staffOf(t) {
  if (!G.staff) initStaff();
  if (G.teams[t] && !G.staff[t]) { const r = makeRng(hashStr('staff-' + t)); G.staff[t] = {HC: makeCoach('HC', r, 76), OC: makeCoach('OC', r, 74), DC: makeCoach('DC', r, 74)}; }
  const S = G.staff[t]; if (S) for (const c of Object.values(S)) ensureTraits(c);
  return S;
}
// coaches looking for work: a few at each job, some of them good
function refreshCoachPool(r) {
  r = r || rand;
  const P = G.coachPool = G.coachPool || {HC: [], OC: [], DC: []};
  for (const role of ['HC', 'OC', 'DC']) {
    P[role] = (P[role] || []).filter(c => c.age < (c.real ? 72 : 68)).sort((a, b) => b.rat - a.rat).slice(0, 10);
    for (const c of P[role]) ensureTraits(c);
    // a couple of real names on the market every year, until they have all found work
    const used = G.realCo = G.realCo || {}, real = REAL_COACHES.filter(x => x[1] === role && !used[x[0]]);
    for (let k = P[role].filter(c => c.real).length; k < 3 && real.length; k++) { const row = real.splice(Math.floor(r() * real.length), 1)[0]; used[row[0]] = 1; P[role].push(realCoach(row)); }
    while (P[role].length < 8) P[role].push(makeCoach(role, r, P[role].length < 4 ? 79 : 72));
    P[role].sort((a, b) => b.rat - a.rat);
  }
}
const schemeOf = (t, side) => { const S = staffOf(t); return S ? ((side === 'off' ? S.OC : S.DC) || {}).sch || null : null; };
// how well a player's strengths suit a scheme: -1 (wrong kind of player) to +1 (built for it)
function fitFor(p, sch) {
  if (!p || !p.at || !sch) return 0;
  const S = OFF_SCHEMES[sch] || DEF_SCHEMES[sch], keys = ((S && S.keys[p.pos]) || []).filter(k => p.at[k] != null);
  return keys.length ? clamp(keys.reduce((s, k) => s + p.at[k], 0) / keys.length / 5, -1, 1) : 0;
}
function schemeFit(p, t) {
  t = t || p.tm; if (!p || !G.teams[t]) return 0;
  const side = OFF_L.includes(p.pos) ? 'off' : DEF_L.includes(p.pos) ? 'def' : null;
  return side ? fitFor(p, schemeOf(t, side)) : 0;
}
const fitLabel = f => f >= .5 ? 'Great fit' : f >= .15 ? 'Good fit' : f <= -.4 ? 'Poor fit' : 'Fair fit';
// the starters' fit, side by side, for a scheme (yours or a coach you are thinking about hiring)
function rosterFit(t, side, sch) {
  const d = depth(t), P = side === 'off' ? OFF_L : DEF_L; sch = sch || schemeOf(t, side);
  let s = 0, n = 0, good = 0, poor = 0, cnt = 0;
  for (const pos of P) for (const p of d[pos].slice(0, STARTERS[pos])) { const f = fitFor(p, sch), w = pos === 'QB' ? 3 : 1; s += f * w; n += w; cnt++; if (f >= .15) good++; else if (f <= -.4) poor++; }
  return {avg: n ? s / n : 0, good, poor, n: cnt};
}
// what the staff is worth on the field, in rating points on each side of the ball
function staffBonus(t, d) {
  const S = G.staff && G.staff[t]; if (!S) return {off: 0, def: 0};
  const fit = P => { let s = 0, n = 0; for (const pos of P) for (const p of (d[pos] || []).slice(0, STARTERS[pos])) { const w = pos === 'QB' ? 3 : 1; s += schemeFit(p, t) * w; n += w; } return n ? s / n : 0; };
  const hc = (effRat(S.HC) - 76) * .03, O = S.OC || {rat: 70}, D = S.DC || {rat: 70};
  const side = (c, P) => (effRat(c) - 74) * .06 + fit(P) * (c.wk === 'Stubborn' ? 2.6 : 1.6) + (c.tr === 'Play designer' ? .8 : 0) - (c.wk === 'Predictable' ? .7 : 0);
  return {off: side(O, OFF_L) + hc, def: side(D, DEF_L) + hc};
}
const CROLE = {HC: 'Head coach', OC: 'Offensive coordinator', DC: 'Defensive coordinator'};
const hireOpen = () => G.phase === 'offseason' || ((G.phase === 'preseason' || G.phase === 'season') && G.week === 0);
// what a coach would be worth to you over a season, in wins, against the one you have now
function coachWins(role, c) {
  const S = staffOf(G.user), old = S[role], avg = leagueAvgRating(), w = () => { const r = ratingOf(null, depth(G.user)), b = staffBonus(G.user, r.d); return 17 * winProbR({off: r.x.off + b.off, def: r.x.def + b.def, ovr: r.x.ovr + b.off * .57 + b.def * .41}, avg, true); };
  const base = w(); S[role] = c; const v = w(); S[role] = old; return v - base;
}
function coachCandidates(role) { if (!G.coachPool) refreshCoachPool(); return (G.coachPool[role] || []).map(ensureTraits).slice(); }
// the best coaches choose where they go: a top name wants a team that can win now or a quarterback to build around
function coachInterest(role, c) {
  if (!c || c.rat < 84) return {ok: true};
  const tm = {}; for (const t of teamList()) tm[t] = teamRating(t).ovr;
  const rank = teamList().filter(t => tm[t] > tm[G.user]).length + 1, qb = (depth(G.user).QB || [])[0];
  const qbOk = qb && (qb.ovr >= 80 || ((qb.pot || 0) >= 84 && ageAdj(qb) <= 26));
  const bar = role === 'HC' ? 16 : 22;
  if (rank <= bar || qbOk) return {ok: true, why: rank <= bar ? 'Likes your roster' : `Wants to work with ${surname(qb.n)}`};
  return {ok: false, why: role === 'HC' ? 'Wants a contender or a franchise quarterback' : 'Holding out for a better situation'};
}
// everything a hire would change, good and bad, against the coach you have now
function coachImpact(role, c) {
  const S = staffOf(G.user), old = S[role], out = [], add = (t, tone) => out.push({t, tone});
  ensureTraits(c);
  const young = roster(G.user).filter(p => ageAdj(p) <= 25 || expOf(p, G.season) <= 3);
  const devAvg = () => young.length ? young.reduce((s, p) => s + coachDev(p, S), 0) / young.length : 1;
  const d0 = devAvg(); S[role] = c; const d1 = devAvg(); S[role] = old;
  if (d1 - d0 >= .04) add(`Your ${young.length} young players grow faster`, 'good'); else if (d0 - d1 >= .04) add(`Your ${young.length} young players grow slower`, 'bad');
  if (role === 'OC') { const qb = (depth(G.user).QB || [])[0]; if (qb && c.tr === 'QB whisperer' && old.tr !== 'QB whisperer') add(`${surname(qb.n)} plays sharper`, 'good'); else if (qb && old.tr === 'QB whisperer' && c.tr !== 'QB whisperer') add(`${surname(qb.n)} loses his QB whisperer`, 'bad'); }
  if (role === 'HC') {
    const inj = k => k.tr === 'Player health' ? .8 : k.wk === 'Hard camps' ? 1.22 : 1, i0 = inj(old), i1 = inj(c);
    if (i1 < i0) add(old.wk === 'Hard camps' ? `Fewer injuries than ${surname(old.n)}'s hard camps` : 'Fewer injuries', 'good'); else if (i1 > i0) add(old.tr === 'Player health' ? `Loses ${surname(old.n)}'s injury prevention` : 'More injuries: hard camps', 'bad');
    const ch = k => (k.tr === 'Culture builder' ? 2 : k.tr === 'Motivator' ? 1 : 0) - (k.wk === 'Hothead' ? 2 : 0), c0 = ch(old), c1 = ch(c);
    if (c1 > c0) add('Steadier locker room', 'good'); else if (c1 < c0) add('Shakier locker room', 'bad');
    const ag = k => (k.tr === 'Tactician' ? 1 : 0) - (k.wk === 'Conservative' ? 1 : 0), a0 = ag(old), a1 = ag(c);
    if (a1 > a0) add('Better on game day', 'good'); else if (a1 < a0) add('Plays it safe on fourth down', 'bad');
  } else {
    const side = role === 'OC' ? 'off' : 'def', F0 = rosterFit(G.user, side), F1 = rosterFit(G.user, side, c.sch);
    if (c.sch === old.sch) add(`Same ${c.sch} system: no relearning`, 'good');
    else if (F1.good > F0.good) add(`New ${c.sch} scheme fits ${F1.good - F0.good} more starters`, 'good');
    else if (F1.good < F0.good || F1.poor > F0.poor) add(`New ${c.sch} scheme: ${F1.poor > F0.poor ? `${F1.poor - F0.poor} more starters don't fit` : `${F0.good - F1.good} fewer starters fit`}`, 'bad');
    const tk = {'Pressure artist': 'More sacks', 'Ball hawk': 'More interceptions', 'Run stopper': 'Stouter run defense', 'Run game guru': 'Better run game', 'Play designer': 'Gets more out of the offense'};
    if (tk[c.tr] && c.tr !== old.tr) add(tk[c.tr], 'good');
    if (c.wk === 'Predictable') add('Predictable play-caller', 'bad'); else if (c.wk === 'Stubborn') add('Won\'t adapt his system to your players', 'bad');
  }
  if (c.bg === COACH_BG.college && !c.nfl) add('First NFL job: a year to learn the pro game', 'bad');
  if (c.age >= 64) add(`${Math.floor(c.age)} years old: may retire soon`, 'bad');
  return out;
}
function hireCoach(role, id) {
  if (!hireOpen()) return {ok: false, msg: 'Coaches are hired in the offseason.'};
  const L = G.coachPool[role] || [], i = L.findIndex(c => c.id === id); if (i < 0) return {ok: false, msg: 'He took another job.'};
  const want = coachInterest(role, L[i]); if (!want.ok) return {ok: false, msg: `${L[i].n} turned you down: ${want.why.toLowerCase()}.`};
  const S = staffOf(G.user), old = S[role], c = L.splice(i, 1)[0];
  c.since = G.season; S[role] = c;
  if (old) { old.rat = Math.max(60, old.rat - 1); L.push(old); L.sort((a, b) => b.rat - a.rat); }
  if (CACHE) CACHE.tr = {};
  const m = `You hired ${c.n} as ${CROLE[role].toLowerCase()}${c.sch ? ` (${c.sch})` : ''}.`;
  G.news.unshift(m);
  return {ok: true, msg: m, c, old};
}
// Black Monday and the hiring cycle: the league's coaches move every offseason
function coachCarousel(season) {
  staffOf(G.user);
  if (!G.coachPool) refreshCoachPool();
  const toMarket = (c, why) => { if (!c || c.interim || c.age >= 66) return; const P = G.coachPool[c.role] = G.coachPool[c.role] || []; P.push({...c, rat: Math.max(62, c.rat - 2), from: why, nfl: 1, trv: c.trv, since: season + 1}); };
  const pts = {}; for (const g of (G.results[season] || [])) if (!g.po) { pts[g.a] = (pts[g.a] || 0) + g.as; pts[g.h] = (pts[g.h] || 0) + g.hs; (pts['-' + g.a] = (pts['-' + g.a] || 0) + g.hs); (pts['-' + g.h] = (pts['-' + g.h] || 0) + g.as); }
  const ts = teamList(), offRank = ts.slice().sort((a, b) => (pts[b] || 0) - (pts[a] || 0)), defRank = ts.slice().sort((a, b) => (pts['-' + a] || 0) - (pts['-' + b] || 0));
  const fired = [], hot = [];
  for (const t of ts) {
    const S = staffOf(t); for (const c of Object.values(S)) c.age++;
    if (t === G.user) {
      // a winning season gets your coordinators interviews
      const rc = record(t, season);
      if (rc.w >= 10) for (const role of ['OC', 'DC']) if (S[role] && S[role].rat >= 79 && (S[role].since || 0) < season && rand() < .55) hot.push({t, role, c: S[role]});
      continue;
    }
    const rc = record(t, season), ten = season - (S.HC.since || season) + 1;
    const out = S.HC.interim || rc.w <= 3 || (rc.w <= 5 && ten >= 2 && rand() < .75) || (rc.w <= 7 && ten >= 4 && rand() < .4) || S.HC.age >= 70;
    if (out) fired.push(t);
    else {
      if (offRank.indexOf(t) >= 26 && rand() < .5) { G.news.unshift(`The ${G.teams[t].nick} fired offensive coordinator ${S.OC.n}.`); toMarket(S.OC, `Fired as the ${G.teams[t].nick}' OC`); S.OC = null; }
      if (defRank.indexOf(t) >= 26 && rand() < .5) { G.news.unshift(`The ${G.teams[t].nick} fired defensive coordinator ${S.DC.n}.`); toMarket(S.DC, `Fired as the ${G.teams[t].nick}' DC`); S.DC = null; }
    }
    // the league's story lines: who turned it around, who fell apart
    const pv = (G.results[season - 1] || []).length ? record(t, season - 1) : null;
    if (pv && rc.w - pv.w >= 5) G.news.unshift(`Turnaround: the ${G.teams[t].nick} went from ${pv.w}-${pv.l} to ${rc.w}-${rc.l}.`);
    else if (pv && pv.w - rc.w >= 5) G.news.unshift(`Collapse: the ${G.teams[t].nick} fell from ${pv.w}-${pv.l} to ${rc.w}-${rc.l}.`);
    if (rc.w >= 11) for (const role of ['OC', 'DC']) if (S[role] && S[role].rat >= 78) hot.push({t, role, c: S[role]});
  }
  hot.sort((a, b) => b.c.rat - a.c.rat);
  for (const t of fired) {
    const S = G.staff[t], rc = record(t, season);
    toMarket(S.HC, `Fired by the ${G.teams[t].nick} after ${rc.w}-${rc.l}`);
    G.news.unshift(S.HC.interim ? `Black Monday: the ${G.teams[t].nick} will not keep interim coach ${S.HC.n} after a ${rc.w}-${rc.l} season.` : `Black Monday: the ${G.teams[t].nick} fired head coach ${S.HC.n} after a ${rc.w}-${rc.l} season.`);
    // a hot coordinator gets the job about half the time; otherwise the best head coach on the market
    let c, from = null;
    const h = hot.find(x => x.t !== t && G.staff[x.t][x.role] === x.c && rand() < .55);
    if (h) {
      from = h; G.staff[h.t][h.role] = null; c = {...h.c, role: 'HC', tr: pickKey(HC_TRAITS, rand), wk: rand() < .4 ? pickKey(COACH_WK.HC, rand) : null, sch: undefined, since: season + 1, bg: COACH_BG.coord}; c.rat = Math.min(92, c.rat - 1);
      if (h.t === G.user) {
        // your coordinator got a head job: his top assistant moves up and runs the same system until you decide otherwise
        const up = makeCoach(h.role, rand, 71); up.sch = h.c.sch; up.bg = COACH_BG.promo; up.since = season + 1; G.staff[G.user][h.role] = up;
        mail('League office', `The ${G.teams[t].nick} hired your ${h.role === 'OC' ? 'offensive' : 'defensive'} coordinator, ${h.c.n}, as their head coach. ${up.n} (${up.rat}) moves up and keeps the ${up.sch} system. You can hire someone else in Coaching staff.`, 'staffSheet');
      }
    }
    else { const P = G.coachPool.HC.filter(x => !x.from || !x.from.includes(G.teams[t].nick)); P.sort((a, b) => b.rat - a.rat); c = P[rand() < .6 ? 0 : Math.min(1, P.length - 1)]; if (c) G.coachPool.HC.splice(G.coachPool.HC.indexOf(c), 1); else c = makeCoach('HC', rand, 74); c.since = season + 1; }
    if (c.bg === COACH_BG.college) c.nfl = 0;
    S.HC = c;
    G.news.unshift(`The ${G.teams[t].nick} hired ${c.n} as head coach${from ? `, the ${G.teams[from.t].nick}' ${from.role === 'OC' ? 'offensive' : 'defensive'} coordinator` : c.real && c.bg === COACH_BG.college ? ', making the jump from college' : c.from ? `, ${c.from.charAt(0).toLowerCase() + c.from.slice(1)}` : ''}.`);
    delete c.from;
    // a new head coach brings his own people: usually a new coordinator on his side of the ball, a new scheme with him
    const side = from ? from.role : rand() < .5 ? 'OC' : 'DC';
    if (rand() < .7) S[side] = null;
  }
  refreshCoachPool();
  for (const t of ts) {
    if (t === G.user) continue;
    const S = G.staff[t];
    for (const role of ['OC', 'DC']) if (!S[role]) {
      const P = G.coachPool[role]; P.sort((a, b) => b.rat - a.rat);
      const c = P.splice(Math.floor(rand() * Math.min(3, P.length)), 1)[0] || makeCoach(role, rand, 72); c.since = season + 1; S[role] = c; delete c.from;
      if (fired.includes(t) || rand() < .5) G.news.unshift(`The ${G.teams[t].nick} hired ${c.n} as ${role === 'OC' ? 'offensive' : 'defensive'} coordinator: a ${c.sch} ${role === 'OC' ? 'offense' : 'defense'}.`);
    }
    for (const c of Object.values(S)) if (c.age >= (c.real ? 70 : 66) && rand() < .25) { /* coaches retire */ const role = c.role; S[role] = role === 'HC' ? {...S.OC, role: 'HC', tr: pickKey(HC_TRAITS, rand), since: season + 1} : makeCoach(role, rand, 72); G.news.unshift(`${c.n} retired from coaching.`); if (role === 'HC') S.OC = makeCoach('OC', rand, 72); }
  }
  refreshCoachPool();
  if (CACHE) CACHE.tr = {};
}
// midseason: a team that falls apart fires its head coach and plays out the year with an interim
function midseasonFirings(w) {
  if (w < 8 || w > 13) return;
  for (const t of teamList()) {
    if (t === G.user) continue;
    const S = staffOf(t), rc = record(t, G.season);
    if (S.HC.interim || rc.w > 1 || rc.l < 7 || rand() > .35) continue;
    G.news.unshift(`The ${G.teams[t].nick} fired head coach ${S.HC.n} at ${rc.w}-${rc.l}. ${S.OC.n} takes over for the rest of the year.`);
    S.HC = {...S.OC, role: 'HC', tr: 'Motivator', interim: true, rat: S.OC.rat - 2};
  }
}

// Game plans. Before every game you pick how to attack and how to defend; your coach suggests one from the matchup,
// and the other team's coach does the same. Plans counter each other: stacking the box stops the run and opens
// the pass, bringing pressure gets sacks but gives up big plays, and a quick game takes the sting out of a blitz.
// Coaches adjust at halftime when the score says so, and the next week starts from a new suggestion.
const GAME_PLANS = {
  off: {balanced: {n: 'Balanced', d: 'Take what the defense gives you'}, air: {n: 'Air it out', d: 'Throw more and take shots downfield', pass: .1, deep: .06, int: .0015, cmp: .005},
    quick: {n: 'Quick game', d: 'Get the ball out fast: fewer sacks, shorter throws', deep: -.08, sack: -.28, cmp: .008}, ground: {n: 'Pound the rock', d: 'Run it and shorten the game', pass: -.14, ypc: .12}},
  def: {balanced: {n: 'Balanced', d: 'Play it straight'}, blitz: {n: 'Bring pressure', d: 'More sacks and hurried throws, but big plays behind it', sack: .3, cmp: .025, ypc: .1, int: .002},
    cover: {n: 'Drop into coverage', d: 'Take away the pass, give up some runs', sack: -.2, cmp: -.035, int: .004, deep: -.03, ypc: .35}, stack: {n: 'Stack the box', d: 'Stop the run, risk it through the air', ypc: -.6, cmp: .03, deep: .03}},
};
// the coach's read of a matchup, from both sides' units as they line up this week
function planRead(Sx, So) {
  const rushGap = So.rush - Sx.pblk, passEdge = (Sx.acc + Sx.arm) / 2 - So.cover, runEdge = Sx.rblk - So.runD;
  const theirRush = Sx.rush - So.pblk, theirPass = (So.acc + So.arm) / 2 - Sx.cover, theirRun = So.rblk - Sx.runD;
  const offV = {balanced: 0, air: passEdge * .16 - runEdge * .05 - Math.max(0, rushGap) * .08, quick: rushGap * .14 - .35, ground: runEdge * .16 - passEdge * .05};
  const defV = {balanced: 0, blitz: theirRush * .14 - Math.max(0, theirPass) * .05 - .25, cover: theirPass * .16 - theirRun * .06, stack: theirRun * .16 - theirPass * .06};
  const best = V => Object.keys(V).reduce((a, b) => V[b] > V[a] + .05 ? b : a, 'balanced');
  return {offV, defV, off: best(offV), def: best(defV), rushGap, passEdge, runEdge, theirRush, theirPass, theirRun};
}
// the plan a team takes into a game: yours if you set one, otherwise the coach's read (other coaches do the same)
function planFor(t, Sx, So) {
  if (t === G.user && G.gp && G.gp.off) return {off: G.gp.off, def: G.gp.def, mine: true, agg: G.gp.agg};
  const r = planRead(Sx, So); return {off: r.off, def: r.def};
}
function planAdvice(opp) {
  const Sx = sideOf(G.user), So = sideOf(opp), r = planRead(Sx, So), n = Math.round;
  const offWhy = {air: `Your passing game (${n((Sx.acc + Sx.arm) / 2)}) is ahead of their coverage (${n(So.cover)}).`, quick: `Their pass rush (${n(So.rush)}) beats your line (${n(Sx.pblk)}). Get the ball out fast.`,
    ground: `Your run blocking (${n(Sx.rblk)}) can move their front (${n(So.runD)}).`, balanced: 'No big edge either way. Mix it up.'};
  const defWhy = {blitz: `Their line (${n(So.pblk)}) cannot hold up against your rush (${n(Sx.rush)}).`, cover: `Their passing game (${n((So.acc + So.arm) / 2)}) is the threat. Keep it in front of you.`,
    stack: `They want to run (${n(So.rblk)} blocking vs your ${n(Sx.runD)} front). Make them throw.`, balanced: 'Nothing to sell out for. Play it straight.'};
  // what each choice does to your chances, against the plan their coach is likely to call
  // each choice in win odds, measured against playing it straight; their coach's read takes some of it back
  const k = .02, dp = V => c => clamp(V[c] * k, -.05, .05), o = dp(r.offV), df = dp(r.defV);
  const odds = {off: {}, def: {}};
  for (const c in GAME_PLANS.off) odds.off[c] = o(c);
  for (const c in GAME_PLANS.def) odds.def[c] = df(c);
  const th = planRead(So, Sx), theirs = clamp(th.offV[th.off] * k, 0, .05) + clamp(th.defV[th.def] * k, 0, .05);
  return {off: r.off, def: r.def, offWhy: offWhy[r.off], defWhy: defWhy[r.def], odds, theirs, their: {off: th.off, def: th.def}, why: {off: offWhy, def: defWhy}};
}
function setGamePlan(off, def, lock, agg) {
  if (!off && !def) { G.gp = null; return; }
  G.gp = {off: off || 'balanced', def: def || 'balanced', lock: !!lock, agg: agg && agg !== 'coach' ? agg : undefined};
}
// how much your plan moves the win odds this week (0 when you go with the coach)
function planOddsShift(opp) {
  const A = planAdvice(opp), g = G.gp && G.gp.off ? G.gp : A;
  return (A.odds.off[g.off] || 0) + (A.odds.def[g.def] || 0) - A.theirs;
}

// ---------- coach plans ----------
const plu = (n, one, many) => `${n} ${+n === 1 ? one : (many || one + 's')}`;   // 1 week, 2 weeks, 0 weeks
// a or an: an 87, an 11, an 18-yard, an edge
const aN = w => (/^(8|11|18)(?!\d)|^8\d|^[aeiou]/i.test(String(w)) ? 'an ' : 'a ') + w;
// ---------- names ----------
// "Marvin Harrison Jr." is Harrison, "Amon-Ra St. Brown" is St. Brown, "Jordan van den Berg" is van den Berg,
// "John Michael Schmitz" is Schmitz. Never "Jr." or "III" on its own.
const NAME_SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v|vi)$/i, NAME_PARTICLE = /^(van|von|vander|vanden|der|den|de|del|della|da|di|du|la|le|st\.?|ste\.?|san|santa)$/i;
const DOUBLE_SURNAME = {'Levi Drake Rodriguez': 2, 'Yerovi Valdes Alfonso': 2};
const NAME_MEMO = new Map();
function nameParts(n) {
  const hit = NAME_MEMO.get(n); if (hit) return hit;
  const r = namePartsRaw(n); if (NAME_MEMO.size < 20000) NAME_MEMO.set(n, r); return r;
}
function namePartsRaw(n) {
  const w = String(n || '').trim().split(/\s+/).filter(Boolean);
  let suf = '';
  if (w.length > 2 && NAME_SUFFIX.test(w[w.length - 1])) { suf = w.pop(); if (/^[js]r\.?$/i.test(suf)) suf = suf[0].toUpperCase() + 'r.'; else suf = suf.toUpperCase(); }
  if (w.length < 2) return {first: w[0] || '', last: w[0] || '', suf};
  let i = w.length - 1;
  const ds = DOUBLE_SURNAME[w.join(' ')];
  if (ds) i = w.length - ds; else while (i > 1 && NAME_PARTICLE.test(w[i - 1])) i--;
  return {first: w.slice(0, i).join(' '), last: w.slice(i).join(' '), suf};
}
// a name that ends a sentence: Frank Gore Jr. takes no second period
const endName = n => /\.$/.test(n) ? n : n + '.';
const surname = n => nameParts(n).last;                                          // in a sentence: Harrison
const lastLabel = n => { const x = nameParts(n); return x.suf ? `${x.last} ${x.suf}` : x.last; };   // on a chart: Harrison Jr.
// two teammates named Johnson: L. Johnson and F. Johnson
const shortName = n => { const x = nameParts(n), f = x.first.split(' ')[0] || ''; return x.first === x.last || !f ? x.last : `${/\./.test(f) ? f : f[0] + '.'} ${x.last}`; };
const initials = n => { const x = nameParts(n); const f = (x.first.match(/[A-Za-z]/) || [''])[0], l = (x.last.match(/[A-Za-z]/) || [''])[0]; return (f + (x.first === x.last ? '' : l)).toUpperCase() || '?'; };
const tradeWindow = () => G.phase === 'deadline' || G.phase === 'offseason' || ((G.phase === 'preseason' || G.phase === 'season') && G.week < DEADLINE_WEEK);
// A young player behind a starter can be worked in: start him now, phase him in over four games, give him spot
// drives, or keep the starter and showcase him for a trade. Playing time speeds up the young player's growth;
// benching a veteran costs some locker room chemistry, and teams pay less for a starter you are moving on from.
const PLAN_SHARE = {spot: .1};
const PHASE_GAMES = 4;
// who would he replace? the last starter at his position, if he is not already starting
function planTarget(id) {
  const p = G.players[id];
  if (!p || p.tm !== G.user || p.inj || ageAdj(p) > 26 || !STARTERS[p.pos] || p.pos === 'K' || p.pos === 'P') return null;
  const d = depthOf(activeRoster(G.user)), L = d[p.pos], n = STARTERS[p.pos];
  const i = L.indexOf(p);
  if (i < 0 || i < n) { const pl = (G.plans || {})[id]; return pl && G.players[pl.vet] && G.players[pl.vet].tm === G.user ? G.players[pl.vet] : null; }
  // young does not beat good: the starter he would push out is a veteran older than him, never a good young starter,
  // and the young player has to be close now or have the ceiling to be that good
  const vets = L.slice(0, n).filter(s => ageAdj(s) >= ageAdj(p) + 3 && ageAdj(s) >= 26).sort((a, b) => a.ovr - b.ovr);
  const v = vets[0];
  if (!v) return null;
  if (v.ovr - p.ovr > 4 && (p.pot || p.ovr) < v.ovr) return null;
  return v;
}
const planOf = id => (G.plans || {})[id] || null;
function planForVet(vetId) { for (const [young, pl] of Object.entries(G.plans || {})) if (pl.vet === vetId) return Object.assign({young}, pl); return null; }
// the drive split for one game, if a plan rotates a young player in
function driveSplit(t) {
  if (t !== G.user || !G.plans) return null;
  let share = 0; const d = Object.assign({}, depth(t));
  for (const [id, pl] of Object.entries(G.plans)) {
    const sh = pl.plan === 'phase' ? (pl.wk < 2 ? .3 : .5) : PLAN_SHARE[pl.plan];
    if (!sh) continue;
    const p = G.players[id]; if (!p || !d[p.pos]) continue;
    d[p.pos] = d[p.pos].slice(); promote(d, id, pl.vet);
    share = Math.max(share, sh);
  }
  return share ? {d, share} : null;
}
function planHit(p, v, plan) {
  if (plan !== 'start' && plan !== 'phase') return 0;
  let hit = (v.ovr >= 78 ? 3 : 1) + (ageAdj(v) >= 29 ? 1 : 0) + (isCaptain(v.id) ? 3 : 0);
  return plan === 'phase' ? Math.ceil(hit / 2) : hit;
}
// the choices, each with what it costs now and what it builds
function coachPlans(id) {
  const p = G.players[id], v = planTarget(id);
  if (!p || !v) return null;
  const cur = planOf(id), was = G.plans && G.plans[id];
  const now = teamRating(G.user).ovr;
  const ovrIf = plan => { G.plans = G.plans || {}; const keep = G.plans[id]; G.plans[id] = {plan, vet: v.id, wk: 0};
    const r = teamRating(G.user).ovr; if (keep) G.plans[id] = keep; else delete G.plans[id]; return r; };
  const base = was ? (() => { const keep = G.plans[id]; delete G.plans[id]; const r = teamRating(G.user).ovr; G.plans[id] = keep; return r; })() : now;
  const sit = situation(G.user), contend = sit && sit.status === 'Contender', rebuild = sit && (sit.status === 'Rebuilding' || sit.status === 'Seller');
  const gap = v.ovr - p.ovr, upside = (p.pot || p.ovr) - p.ovr, vl = surname(v.n), pl = surname(p.n);
  const old = ageAdj(v) >= 30, cap = isCaptain(v.id);
  // the coach has his own read: how far apart they are, how much the kid can grow, and what this season is for
  const willPass = (p.pot || p.ovr) >= v.ovr + 2;                                // can he become better than the man he replaces?
  const pick = gap <= 2 || (rebuild && willPass && gap <= 8) ? 'start' : contend && gap >= 5 ? (old && tradeWindow() ? 'showcase' : 'spot') : willPass && upside >= 6 ? 'phase' : old && tradeWindow() ? 'showcase' : 'spot';
  const say = {
    start: pick === 'start' ? (gap < 0 ? `"He's already the better player. I was going to ask you."` : gap === 0 ? `"They're dead even, and only one of them is getting better. Do it."` : `"Do it. ${rebuild ? 'This year is about finding out what he is.' : 'He is close enough, and he only gets better by playing.'}"`)
      : !willPass ? `"I don't see it. ${pl} is ${plu(gap, 'point')} behind ${vl} and I don't think he gets past him. Being younger doesn't make him better."`
      : contend ? `"I'd push back on that. We're contending and he's ${plu(gap, 'point')} behind ${vl}. If you want it, it will cost us games."`
      : `"I think it's early, but I'll start him if you want."${cap ? ` ${vl} is a captain, the room will notice.` : ''}`,
    phase: pick === 'phase' || pick === 'start' ? `"Smart. We ease him in, ${vl} keeps his dignity, and ${pl} gets real snaps."` : `"I can do that. He'll take a few drives a game and the job after ${PHASE_GAMES} games."`,
    spot: pick === 'spot' ? `"That's my call too. ${vl} gives us the best shot now, and ${pl} gets his reps."` : `"Fine, but he won't grow much at one drive in ten."`,
    showcase: pick === 'showcase' ? `"If you're moving ${vl}, let's raise his price first. We'll feature him and the scouts will notice."` : tradeWindow() ? `"We can feature him. Just know ${pl} sits while we do."` : `"Trades are closed right now, so a showcase only helps in the offseason."`,
  };
  const opts = [
    {plan: 'start', title: `Start ${p.n} now`, does: `He takes ${v.n}'s job this week.`, cost: ovrIf('start') - base, grow: 'Fastest growth', chem: -planHit(p, v, 'start')},
    {plan: 'phase', title: `Phase ${p.n} in`, does: `A few drives a game, then the job after ${PHASE_GAMES} games.`, cost: 0, grow: 'Strong growth', chem: -planHit(p, v, 'phase')},
    {plan: 'spot', title: `Spot drives for ${p.n}`, does: `${v.n} keeps the job; ${pl} gets about one drive in ten.`, cost: 0, grow: 'Some growth', chem: 0},
    {plan: 'showcase', title: `Showcase ${v.n}`, does: `Feature him so teams pay more in a trade. ${pl} waits.`, cost: 0, grow: 'No growth', chem: 0},
  ].map(o => Object.assign(o, {coach: say[o.plan], pick: o.plan === pick}));
  return {p, v, cur: cur && cur.plan, opts};
}
function setCoachPlan(id, plan) {
  const C = coachPlans(id); if (!C) return null;
  G.plans = G.plans || {};
  const old = G.plans[id];
  if (!plan) { delete G.plans[id]; return {cleared: true}; }
  const o = C.opts.find(x => x.plan === plan); if (!o) return null;
  // the veteran only takes the hit once: going from phase-in to starting costs the difference
  const paid = old ? old.hit || 0 : 0, hit = Math.max(0, -o.chem - paid);
  if (hit) chemShift(-hit, `${C.v.n} lost snaps to ${C.p.n}`);
  G.plans[id] = {plan, vet: C.v.id, wk: 0, s: G.season, hit: Math.max(paid, -o.chem)};
  if (plan === 'start') G.news.unshift(`${C.p.n} is your new starting ${C.p.pos}. ${C.v.n} moves to the bench.`);
  return Object.assign({}, o, {chemReal: -hit});
}
// after each week: playing time banked, phase-ins finished, plans dropped when a player is gone
function planWeek(games) {
  if (!G.plans) return;
  const played = games.some(g => g.h === G.user || g.a === G.user);
  for (const [id, pl] of Object.entries(G.plans)) {
    const p = G.players[id], v = G.players[pl.vet];
    if (!p || p.tm !== G.user || !v || v.tm !== G.user) { delete G.plans[id]; continue; }
    if (!played) continue;
    const share = pl.plan === 'start' ? 1 : pl.plan === 'phase' ? (pl.wk < 2 ? .3 : .5) : PLAN_SHARE[pl.plan] || 0;
    if (!p.inj) p.devShare = (p.devShare || 0) + share;
    pl.wk++;
    if (pl.plan === 'phase' && pl.wk >= PHASE_GAMES) { pl.plan = 'start'; G.news.unshift(`${p.n} has been phased in and takes over as your starting ${p.pos}.`); }
  }
}

// ---------- season goals ----------
// Three goals a season on top of the owner's: hit them for owner confidence, and they count on your résumé.
// Picked from your roster and schedule, the same way every time for the same team and season.
function hashStr(x) { let h = 2166136261; for (const c of String(x)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function seasonGoals(season) {
  G.goals = G.goals || {};
  if (G.goals[season]) return G.goals[season];
  if (!G.teams[G.user] || !G.results[season]) return [];
  const e = setExpectations(season), div = teamList().filter(t => t !== G.user && G.teams[t].div === G.teams[G.user].div);
  const rival = div.slice().sort((a, b) => teamRating(b).ovr - teamRating(a).ovr)[0];
  const wins = clamp(Math.round(e.wins + 1.5), 4, 15);
  const pool = [
    e.div >= .2 ? {k: 'div', t: 'Win the division'} : {k: 'divw', n: 4, t: 'Win 4 division games'},
    {k: 'off', n: 10, t: 'Top-10 scoring offense'},
    {k: 'def', n: 10, t: 'Top-10 scoring defense'},
    rival ? {k: 'rival', opp: rival, t: `Sweep the ${G.teams[rival].nick}`} : null,
    {k: 'streak', n: 4, t: 'Win 4 in a row'},
  ].filter(Boolean);
  let h = hashStr(G.user + season);
  const pick = [];
  while (pick.length < 2 && pool.length) { pick.push(pool.splice(h % pool.length, 1)[0]); h = Math.floor(h / 7) + 13; }
  G.goals[season] = [{k: 'wins', n: wins, t: `Win ${wins} regular-season games`}, ...pick];
  return G.goals[season];
}
// Live progress on each goal: done (locked in), failed (out of reach), or still open, with a short line
function goalStatus(season) {
  const L = seasonGoals(season); if (!L.length) return [];
  const R = (G.results[season] || []).filter(g => !g.po), mine = R.filter(g => g.h === G.user || g.a === G.user);
  const r = record(G.user, season), played = r.w + r.l, left = 17 - played, over = played >= 17 || season < G.season || ['playoffs', 'seasondone', 'final'].includes(G.phase);
  const won = g => (g.h === G.user ? g.hs > g.as : g.as > g.hs);
  const rankOf = k => {
    const T = {};
    for (const g of R) { for (const [t, me, op] of [[g.h, g.hs, g.as], [g.a, g.as, g.hs]]) { const x = T[t] = T[t] || {g: 0, pf: 0, pa: 0}; x.g++; x.pf += me; x.pa += op; } }
    const v = t => T[t] ? T[t][k] / T[t].g : (k === 'pf' ? 0 : 99), my = v(G.user);
    return teamList().filter(t => k === 'pf' ? v(t) > my : v(t) < my).length + 1;
  };
  return L.map(x => {
    let done = false, fail = false, line = '';
    if (x.k === 'wins') { done = r.w >= x.n; fail = !done && r.w + left < x.n; line = `${r.w} of ${x.n}`; }
    else if (x.k === 'divw') { done = r.dw >= x.n; fail = !done && r.dw + Math.max(0, 6 - r.dw - r.dl) < x.n; line = `${r.dw} of ${x.n}`; }
    else if (x.k === 'div') { const rk = teamList().filter(t => t !== G.user && G.teams[t].div === G.teams[G.user].div && record(t, season).w > r.w).length + 1; done = over && rk === 1; fail = over && rk > 1; line = played ? `${ordinal(rk)} in the division` : 'Not started'; }
    else if (x.k === 'off' || x.k === 'def') { const rk = played ? rankOf(x.k === 'off' ? 'pf' : 'pa') : null; done = over && rk <= x.n; fail = over && rk > x.n; line = rk ? `${ordinal(rk)}${over ? '' : ' so far'}` : 'Not started'; }
    else if (x.k === 'rival') { const vs = mine.filter(g => g.h === x.opp || g.a === x.opp); const w = vs.filter(won).length; fail = vs.length > w; done = !fail && w >= 2; line = `${w} of 2`; }
    else if (x.k === 'streak') { let best = 0, cur = 0; for (const g of mine.sort((a, b) => a.wk - b.wk)) { cur = won(g) ? cur + 1 : 0; best = Math.max(best, cur); } done = best >= x.n; fail = !done && over; line = `Best ${best} straight`; }
    return {...x, done, fail, line};
  });
}

// ---------- season awards ----------
// Built from the simulated season's box scores, credited to the player's current team.
function awards(season) {
  const S = G.stats[season] || {};
  const rows = Object.entries(S).map(([id, st]) => ({p: G.players[id], st})).filter(x => x.p && G.teams[x.p.tm]);
  const wins = t => record(t, season).w;
  const qbScore = st => (st.py || 0) / 25 + (st.ptd || 0) * 4 - (st.int || 0) * 2 + (st.ry || 0) / 10;
  const offScore = st => ((st.ry || 0) + (st.recy || 0)) / 10 + ((st.rtd || 0) + (st.rectd || 0)) * 6;
  const defScore = st => (st.sk || 0) * 4 + (st.dint || 0) * 5;
  const any = x => x.p.pos === 'QB' ? qbScore(x.st) : ['EDGE', 'DT', 'LB', 'CB', 'S'].includes(x.p.pos) ? defScore(x.st) * 1.6 : offScore(x.st);
  const line = x => {
    const st = x.st, n = v => Math.round(v || 0).toLocaleString();
    if (x.p.pos === 'QB') return `${n(st.py)} pass yds, ${n(st.ptd)} TD, ${n(st.int)} INT`;
    if (['EDGE', 'DT', 'LB', 'CB', 'S'].includes(x.p.pos)) return `${n(st.sk)} sacks, ${n(st.dint)} INT`;
    return `${n((st.ry || 0) + (st.recy || 0))} scrimmage yds, ${n((st.rtd || 0) + (st.rectd || 0))} TD`;
  };
  const best = (L, f) => L.slice().sort((a, b) => f(b) - f(a) || b.p.ovr - a.p.ovr)[0];
  const pick = (award, x) => x ? {award, id: x.p.id, n: x.p.n, pos: x.p.pos, tm: x.p.tm, line: line(x)} : null;
  // a 2026 rookie has no 2025 NFL season; a 2027 rookie came out of this game's draft
  const isRookie = x => season === 2026 ? !x.p.st25 && x.p.age < 24.5 && !x.p.draft : x.p.draft != null;
  return [
    pick('MVP', best(rows.filter(x => x.p.pos === 'QB'), x => qbScore(x.st) + wins(x.p.tm) * 3)),
    pick('Offensive Player of the Year', best(rows.filter(x => ['RB', 'WR', 'TE'].includes(x.p.pos)), x => offScore(x.st))),
    pick('Defensive Player of the Year', best(rows.filter(x => ['EDGE', 'DT', 'LB', 'CB', 'S'].includes(x.p.pos)), x => defScore(x.st))),
    pick('Rookie of the Year', best(rows.filter(isRookie), any)),
    pick('Your team MVP', best(rows.filter(x => x.p.tm === G.user), any)),
  ].filter(Boolean);
}
// Current run of wins or losses, playoffs included
function streak(t, season) {
  const L = (G.results[season] || []).filter(g => g.a === t || g.h === t);
  if (!L.length) return null;
  const won = g => (g.h === t) === (g.hs > g.as);
  const last = won(L[L.length - 1]);
  let n = 0;
  for (let i = L.length - 1; i >= 0 && won(L[i]) === last; i--) n++;
  return {win: last, n};
}

// ---------- rebuild report ----------
const LETTERS = [[92, 'A+'], [86, 'A'], [81, 'A-'], [77, 'B+'], [72, 'B'], [67, 'B-'], [62, 'C+'], [56, 'C'], [50, 'C-'], [42, 'D'], [0, 'F']];
const letter = s => LETTERS.find(([m]) => s >= m)[1];
const STAGE_BONUS = {miss: 8, 0: 26, 1: 34, 2: 41, 3: 47, 4: 55};
const PICK_W = {1: 3, 2: 2, 3: 1, 4: .5, 5: .25, 6: .15, 7: .1};

// a season's finish: filed in the history, or just finished with a champion crowned
function finishOf(season) { return (G.history[season] && G.history[season].finish) || (G.playoffs[season] && G.playoffs[season].champ ? userFinish(season) : null); }
function seasonScore(season) {
  const f = finishOf(season);
  if (!f) return 0;
  const P = G.playoffs[season];
  const stage = P && P.elim[G.user] !== undefined ? P.elim[G.user] : 'miss';
  // beating what the roster was expected to do counts: a 6-win team that goes 10-7 did its job
  const ex = G.expect && G.expect[season], beat = ex && ex.wins != null ? clamp((f.rw - ex.wins) * 3, -6, 15) : 0;
  return clamp(f.rw / 17 * 60 + STAGE_BONUS[stage] + beat, 0, 100);
}
// ---------- the season score ----------
// Achievements add up: every win, every playoff round, titles, goals, awards and beating expectations.
// A .500 season is worth about 100, a title run 350 or more, a perfect 21-0 season well over 600.
const PTS = {win: 10, playoffs: 25, division: 20, poWin: 25, conference: 30, title: 75, unbeaten: 100, perfect: 150, owner: 20, goal: 10, award: 15};
function seasonPoints(season) {
  const f = finishOf(season); if (!f) return null;
  const P = G.playoffs[season], u = G.user, L = [];
  const add = (k, label, pts) => { if (pts) L.push({k, label, pts: Math.round(pts)}); };
  add('wins', `${f.rw} wins`, f.rw * PTS.win);
  const conf = G.teams[u].conf, seed = P && P.seeds && P.seeds[conf] ? P.seeds[conf].indexOf(u) : -1;
  if (seed > -1) add('po', 'Made the playoffs', PTS.playoffs);
  if (seed > -1 && seed < 4) add('div', 'Won the division', PTS.division);
  const poW = f.w - f.rw; if (poW) add('poW', `${poW} playoff win${poW !== 1 ? 's' : ''}`, poW * PTS.poWin);
  const sb = (G.results[season] || []).filter(g => g.po).pop();
  if (sb && (sb.a === u || sb.h === u) && P.champ) add('conf', `${conf} champions`, PTS.conference);
  if (P && P.champ === u) add('title', 'Won the Super Bowl', PTS.title);
  if (f.rl === 0 && f.rw >= 17) add('unbeaten', 'Unbeaten regular season', PTS.unbeaten);
  if (f.perfect) add('perfect', '21-0: a perfect season', PTS.perfect);
  const ex = G.expect && G.expect[season];
  if (ex && ex.wins != null && f.rw > ex.wins) add('beat', `Beat the projection by ${Math.round(f.rw - ex.wins)}`, Math.min(40, (f.rw - ex.wins) * 5));
  const gm = goalMet(season); if (gm && gm.met) add('owner', "Met the owner's goal", PTS.owner);
  const gs = goalStatus(season).filter(x => x.done).length; if (gs) add('goals', `${gs} season goal${gs !== 1 ? 's' : ''}`, gs * PTS.goal);
  const aw = awards(season).filter(a => a.tm === u && a.award !== 'Your team MVP'); for (const a of aw) add('award', `${a.award}: ${a.n}`, PTS.award);
  const mine = (G.results[season] || []).filter(g => !g.po && (g.a === u || g.h === u)), diff = mine.reduce((t, g) => t + (g.h === u ? g.hs - g.as : g.as - g.hs), 0);
  if (diff > 0) add('diff', `+${diff} point differential`, diff / 10);
  return {season, total: L.reduce((t, x) => t + x.pts, 0), parts: L, rec: `${f.w}-${f.l}`, label: f.label};
}
// the run's score: every finished season added up, from the first one
function runPoints(from, to) {
  const ys = Object.keys(G.playoffs || {}).map(Number).filter(y => (!from || y >= from) && (!to || y <= to) && finishOf(y)).sort((a, b) => a - b);
  const seasons = ys.map(seasonPoints).filter(Boolean);
  return {total: seasons.reduce((t, x) => t + x.total, 0), seasons, n: seasons.length, avg: seasons.length ? Math.round(seasons.reduce((t, x) => t + x.total, 0) / seasons.length) : 0};
}
function picksWeight(yr, t) { return G.picks.filter(x => x.yr === yr && x.owner === t).reduce((s, x) => s + PICK_W[x.rd], 0); }

function rebuildReport() {
  const S = G.start, u = G.user;
  const tr = teamRating(u), d = tr.d;
  const rank = teamList().filter(t => teamRating(t).ovr > tr.ovr).length + 1;
  const ros = roster(u);
  const cap27 = G.cap[2027], proj28 = Math.round(cap27 * 1.07 * 10) / 10;
  const commit28 = ros.filter(p => p.end >= 2028).reduce((s, p) => s + p.cap, 0);
  const space = cap27 - payroll(u);
  const age = starterAge(d);
  const pk28 = G.picks.filter(x => x.yr === 2028 && x.owner === u).sort((a, b) => a.rd - b.rd);
  const pw = picksWeight(2028, u);
  const core = ros.filter(p => p.age <= 26 && p.ovr >= 78);

  // results: 2027 counts more, since that is the team you built
  // the two most recent finished seasons: 2026 and 2027 for the first card, then each season with the one before it
  const Y2 = Math.max(2027, ...[G.season, G.season - 1].filter(y => finishOf(y))), Y1 = Y2 - 1;
  const s26 = seasonScore(Y1), s27 = seasonScore(Y2);
  // 2027 counts more, but a great season in either year carries most of its weight
  const results = Math.round(Math.max(s26 * .35 + s27 * .65, Math.max(s26, s27) * .9));
  const delta = tr.ovr - S.ovr;
  const rosterS = Math.round(clamp(.35 * clamp(55 + delta * 5, 0, 100) + .65 * clamp(100 - (rank - 1) * 3, 0, 100), 0, 100));
  const grades = tradeGrades();
  const avgR = grades.length ? grades.reduce((s, t) => s + t.vGet / Math.max(.5, t.vGive), 0) / grades.length : null;
  const tradeS = avgR == null ? null : Math.round(clamp(70 + (avgR - .95) * 120, 15, 100));
  const ageS = clamp(100 - (age - 26) * 15, 0, 100), pickS = clamp(50 + (pw - 6.5) * 8, 0, 100), coreS = clamp(25 + core.length * 20, 0, 100);
  const future = Math.round((ageS + pickS + coreS) / 3);
  const dead = G.madeDead || 0;
  const capS = Math.round(clamp(40 + (space < 0 ? space * 3 : Math.min(space, 30)) + (1 - commit28 / proj28) * 60 - dead * 2, 0, 100));

  const cats = [
    {k: 'results', label: 'Results', w: .5, s: results, why: (() => { const a = finishOf(Y1), b = finishOf(Y2); return a && b ? `${a.w}-${a.l} in ${Y1}, then ${b.w}-${b.l} in ${Y2}. ${Y2} counts for about two thirds, and your best season carries most of its weight.` : a ? `${a.w}-${a.l} in ${Y1}. ${Y2} is still to come.` : 'No season finished yet.'; })()},
    {k: 'roster', label: 'Roster upgrade', w: .2, s: rosterS, why: `Team OVR ${S.ovr} to ${tr.ovr} (${delta >= 0 ? '+' : ''}${delta}). Now #${rank} of 32.`},
    {k: 'trades', label: 'Trades', w: .1, s: tradeS, why: grades.length ? `${grades.length} trade${grades.length !== 1 ? 's' : ''}. You got back ${Math.round(avgR * 100)}% of the value you sent.` : 'No trades. This one is left out of your grade.'},
    {k: 'future', label: 'Future', w: .12, s: future, why: `Starters average ${age} years old. ${core.length} young core player${core.length === 1 ? '' : 's'} (26 or under, 78+). ${pk28.length} 2028 pick${pk28.length === 1 ? '' : 's'}.`},
    {k: 'cap', label: 'Cap health', w: .08, s: capS, why: `${space >= 0 ? '$' + space.toFixed(1) + 'M under' : '$' + (-space).toFixed(1) + 'M over'} the 2027 cap${space > 40 ? ', much of it unused' : ''}. $${commit28.toFixed(1)}M already owed for 2028.`},
  ];
  for (const c of cats) c.g = c.s == null ? '-' : letter(c.s);
  const used = cats.filter(c => c.s != null), wsum = used.reduce((s, c) => s + c.w, 0);
  let score = Math.round(used.reduce((s, c) => s + c.s * c.w, 0) / wsum);
  // what you won sets the floor: a ring is never graded like an average season
  const F = [Y1, Y2].map(finishOf).filter(Boolean), won = F.filter(f => f.label === 'Won the Super Bowl').length;
  const stage = f => f.label === 'Won the Super Bowl' ? 4 : f.label === 'Lost in the Super Bowl' ? 3 : f.label === 'Lost in the Conference Championship' ? 2 : f.label === 'Missed playoffs' ? -1 : 0;
  const best = F.length ? Math.max(...F.map(stage)) : -1, poBoth = F.length === 2 && F.every(f => stage(f) >= 0);
  const f27 = finishOf(Y2), floor = F.some(f => f.perfect) ? 95 : won >= 2 ? 90 : f27 && stage(f27) === 4 ? 88 : won ? 84 : best === 3 ? 80 : best === 2 ? 72 : poBoth ? 68 : best >= 0 ? 62 : F.length === 2 && F.every(f => f.rw > f.rl) ? 57 : F.some(f => f.rw > f.rl) ? 50 : 0;
  if (score < floor) score = floor;

  // what kind of GM you were
  const changed = ros.filter(p => !S.ids.includes(p.id) && !String(p.id).startsWith('G-')).length;
  let style;
  // the GM you were, from what you actually did: the loudest habit wins
  const nTr = grades.length, sg = (G.signings || []).filter(x => x.apy >= 3), bigMoney = sg.reduce((t, x) => t + x.apy, 0);
  const drafted = ros.filter(p => p.how === 'Draft'), draftHits = drafted.filter(p => p.ovr >= 74).length;
  const ageD = age - S.age, scores = [
    ['The Gunslinger', pw <= 4 && ageD >= -.2 ? 6 + (6.5 - pw) : 0, 'Traded the future for a shot right now.'],
    ['The Architect', pw >= 8 && ageD < 0 ? 6 + (pw - 6.5) : 0, 'Sold veterans for picks and youth, and built it to last.'],
    ['The Wheeler-Dealer', nTr >= 4 ? 4 + nTr : 0, `${nTr} trades. Nobody in the league answered the phone more.`],
    ['The Big Spender', bigMoney >= 45 ? 4 + bigMoney / 12 : 0, `Handed out ${Math.round(bigMoney)} million a year in free agency.`],
    ['The Draft Whisperer', draftHits >= 2 ? 5 + draftHits * 1.5 : 0, `${draftHits} draft picks already playing like starters.`],
    ['The Loyalist', nTr === 0 && sg.length <= 1 ? 9 : 0, 'Trusted the roster you were handed, and rode it out.'],
  ].sort((x, y) => y[1] - x[1]);
  style = scores[0][1] > 0 ? {name: scores[0][0], line: scores[0][2]} : {name: 'The Fixer', line: 'Kept the core and went after the holes one at a time.'};
  style.changed = changed;

  // lineup before and after
  const kept = new Set(S.ids);
  const lineup = POS_ORDER.map(pos => {
    const n = STARTERS[pos], rows = [];
    for (let i = 0; i < n; i++) {
      const b = S.starters[pos][i] || null, a = d[pos][i] || null;
      let how = null;
      if (a) how = String(a.id).startsWith('G-') ? 'Fill-in' : a.how ? a.how : kept.has(a.id) ? (G.resign && G.resign[a.id] && G.resign[a.id].done === 'signed' ? 'Re-signed' : 'Kept') : (a.how || 'Added');
      rows.push({pos, slot: n > 1 ? pos + (i + 1) : pos, before: b, after: a ? {id: a.id, n: a.n, ovr: a.ovr, age: a.age} : null, how});
    }
    return rows;
  }).flat();

  // headline moves
  const bestTrade = grades.slice().sort((a, b) => b.vGet / Math.max(.5, b.vGive) - a.vGet / Math.max(.5, a.vGive))[0] || null;
  const sign = (G.signings || []).map(s => ({...s, now: G.players[s.id]})).filter(s => s.now && s.now.tm === u).sort((a, b) => b.now.ovr - a.now.ovr)[0] || null;
  const rookies = ros.filter(p => p.how === 'Draft').sort((a, b) => b.ovr - a.ovr);

  return {
    score, grade: letter(score), cats, style, lineup, rank, delta,
    then: {ovr: S.ovr, off: S.off, def: S.def, age: S.age, payroll: S.payroll, space: S.space, picks: 4},
    now: {ovr: tr.ovr, off: tr.off, def: tr.def, age, payroll: payroll(u), space, picks: pk28.length, commit28, proj28},
    bestTrade, sign, rookies, changed,
  };
}

function save() { return JSON.stringify({G, rs: R.state()}); }
function load(str) {
  const o = JSON.parse(str); G = o.G; R.set(o.rs);
  for (const p of Object.values(G.players || {})) if (/^Depth [A-Z]+$/.test(p.n)) p.n = fillName();   // older saves: placeholder names
  if (Array.isArray(G.news)) G.news = G.news.map(x => typeof x === 'string' ? x.replace(', undefined)', ')') : x);   // and an injury with no name
  oldStaff();
  return G;
}
// saves from December 8 kept coaches in another shape: the same people come over, with their ratings and what they run
const OLD_SCHEMES = {'Air Raid': 'Vertical', 'Wide Zone': 'Zone Run', 'Blitz': 'Pressure', '4-3 Attack': 'Pressure', 'Cover 2': 'Coverage', '3-4': 'Gap Control'};
function oldStaff() {
  for (const t of Object.keys(G.staff || {})) {
    const S = G.staff[t]; if (S && !S.hc && !S.oc && !S.dc) continue;
    delete G.staff[t]; const N = staffOf(t); if (!N || !S) continue;
    for (const [role, o] of [['HC', S.hc], ['OC', S.oc], ['DC', S.dc]]) {
      if (!o) continue;
      const c = N[role], sch = OLD_SCHEMES[o.scheme] || o.scheme;
      if (o.n) c.n = o.n; if (o.r) c.rat = o.r; if ((COACH_TR[role] || {})[o.trait]) c.tr = o.trait;
      if ((role === 'OC' ? OFF_SCHEMES : role === 'DC' ? DEF_SCHEMES : {})[sch]) c.sch = sch;
    }
  }
}

const interestInC = cached(interestIn), onBlockC = cached(onBlock), marketBoardC = cached(marketBoard), valueRangeC = cached(valueRange), genOffersC = cached(genOffers), findPackagesC = cached(findPackages), shopPlayerC = cached(shopPlayer), draftOffersC = cached(draftOffers),
  cutPlanC = cached(cutPlan), teamNeedsC = cached(teamNeeds), projectC = cached(project), setExpectationsC = cached(setExpectations), balanceTradeC = cached(balanceTrade);
function refreshOffersC() { if (G.rules && G.rules.noTrades) { G.offers = []; return markOffers(); } G.offers = [...blockOffers(), ...genOffersC(3, 1)]; return markOffers(); }
const api = {
  POS_ORDER, STARTERS, ROSTER_MAX, ROUND_NAMES, DEADLINE_WEEK,
  newGame, simGame, injuryReport, ROLE_FX, PERSONALITY, personaOf, salaryBackSet, partnerRestr, seasonPoints, runPoints, PTS, gmName, relOf, relLabel, rivalGM, preGameTalk, tagPrice, tagPlayer, tagUsed, homeOf, cityPull, coachPull, hofCase, hofLabel, fansOf, fanLabel, attendance, fanFavorite, PRIME_SLOTS, primeWeek, primeOf, seasonPreview, deadlineBuzz, ownerOf, OWNER_TYPES, pressNow, pressFx, answerPress, faFloor, roleOf, valueWords, askOptions, offerOptions, gameStakes, superBowlInfo, get G() { return G; }, staffOf, schemeFit, fitFor, coachWins, fitLabel, rosterFit, OFF_SCHEMES, DEF_SCHEMES, HC_TRAITS, CROLE, coachCandidates, hireCoach, hireOpen, coachInterest, coachImpact, COACH_TR, COACH_WK, COACH_BG,
  GAME_PLANS, planAdvice, setGamePlan, planOddsShift, awards, streak, draftVerdict, fillRoster, scoutProspect, faMeet, faOffer, faCancel, faEndWave, faDecide, faUtility, PITCHES, interest: cached(interest), priorities, negStart, negOffer, counterTrade: cached(counterTrade), formOf, formLabel, perfTrend, setCoachDepth, lineupSpot, talkBar, cutReason, cutRestr, applyCuts, stanceOf, setStance, stanceAdvice: cached(stanceAdvice), sellCandidates: cached(sellCandidates), seasonGames, nflMatchups, updateConfidence, confLabel, lenFactor, resignPrice, setDepth, faPrice, faSuitors, cutCost, cutPlan: cutPlanC, teamNeeds: teamNeedsC, upgradeTargets, project: projectC, setExpectations: setExpectationsC, goalMet, winProbR,
  interestIn: interestInC, onBlock: onBlockC, marketBoard: marketBoardC, situations: cached(situations), valueRange: valueRangeC, gmOf, cached, findPackages: findPackagesC, whyNoMarket, talkWhy: cached(talkWhy), temperament, unpackBox, setFlex, canFlex, flexPen, FLEX, faBid, faOdds, faFloor, midseasonPrice, signMidseason, blockOf, toggleBlock, setBlockWant, blockOffers: cached(blockOffers), blockOffersFor: cached(blockOffersFor), proposeTrade: cached(proposeTrade), talkWith, talkMove: cached(talkMove), talkAssets: cached(talkAssets), talkEval, TALK_MOVES, winsDelta: cached(winsDelta), shopPlayer: shopPlayerC, buildPackage, genOffers: genOffersC, refreshOffers: refreshOffersC, acceptOffer, acceptPlan: cached(acceptPlan), applyCond, applyProt, condLabel, hasNTC, restructureInfo, restructure, salaryBack: cached(salaryBack), tradeDead, aiTradeWindow: n => cached(aiTradeWindow)(n), biddingWar: cached(biddingWar), attr, attrList, timelineFactor, captains, captainCandidates, setCaptain, isCaptain, leadership, optionList, optionPrice, decideOption, offerSense, moveUpPrice: cached(moveUpPrice), moveDownOffers: cached(moveDownOffers), draftDeal, pickTag, chartValue, draftSlotOf, matchup: cached(matchup), whyNoDeal: cached(whyNoDeal), unitRating, chemOf, chemLabel, chemEdge, chemTrade, seasonGoals, goalStatus, draftOffers: draftOffersC, assetValue, assetName, pickSlot, rosterLimit, stacked, teamList, roster, payroll, capSpace, depth, teamRating, market, playerValue, valueParts, needBoost, pickValue, pickLabel, nextDraftYear,
  evalTrade, doTrade, balanceTrade: balanceTradeC, record, simWeek, simTo, divisions, seeds, startPlayoffs, simPlayoffRound, inPlayoffs, userFinish,
  surname, lastLabel, initials, nameParts, shortName,
  beginOffseason, startCamp, resignPlayer, finishResign, cutPlayer, faPool, offerFA, aiFAWave, finishFA, startDraft, makePick, aiPick, simDraftToUser, finishDraft,
  userReady, startSeason2, scoutedClass, nextDraftYear, classFor, tradeGrades, rebuildReport, snapshotFromData, save, load, attachData, perfScores, coachTake, inboxMail: (f, t, a) => mail(f, t, a), requestTalk, requestRefuse, activeRequest: () => activeRequest(), chemPrice, capBook, fixRoster, fixCap, playoffMatchups, homeWinP, toCutdown, runCamp, noteDecline, dealFix, makeFixed, coachPlans, setCoachPlan, planOf, planForVet, planTarget, seasonGames, winPct, askFor, yearsFor, rookieOvr, rebuilding, projectedSlot,
};
if (typeof module !== 'undefined') module.exports = api; else root.E = api;
})(this);
