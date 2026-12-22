/* 21-0 challenges: the scenarios, the daily and weekly picks, and how they are scored. No DOM: the game, a background
   worker and the tests all use this file. */
(function (root) {
'use strict';
const hashS = str => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };

// band: where the team ranks in the opening roster ratings. stars: three targets for the daily, each harder than the last.
// goal/goalT: the weekly's goal. setup(E, G) puts the twist in place on a fresh game.
const PO = {k: 'po'}, SB = {k: 'sb'}, W = n => ({k: 'w', n}), PW = n => ({k: 'pw', n});
const LIST = [
  {id: 'leap', n: 'Make the leap', d: 'A team stuck in the middle. Get it into the playoffs.', tip: 'One upgrade at a weak spot can be worth a win or two.', band: [13, 20], goal: 'po', goalT: 'Make the playoffs', stars: [W(9), PW(1), PW(3)]},
  {id: 'cap', n: 'Cap hell', d: 'Dead money leaves you $5M over the cap: every trade has to shed salary. Win anyway.', tip: 'Restructure a contract or trade a veteran to get under.', band: [5, 14], goal: 9, goalT: 'Win 9 games', stars: [W(9), PW(1), PW(3)],
    setup: (E, G) => { G.dead[G.user] = (G.dead[G.user] || 0) + Math.max(0, E.capSpace(G.user) + 5); }},
  {id: 'qb', n: 'Next man up', d: 'Your starting quarterback is out for the first 8 weeks.', tip: 'Survive until he is back, or go and get a better backup.', band: [3, 12], goal: 9, goalT: 'Win 9 games', stars: [W(8), PO, PW(2)],
    setup: (E, G) => { const q = E.depth(G.user).QB[0]; if (q) hurt(q, 8, 'high ankle sprain'); }},
  {id: 'worst', n: 'Long shot', d: 'One of the four worst rosters in football. Surprise everyone.', tip: 'Future picks are worth more to other teams than to you today.', band: [29, 32], goal: 8, goalT: 'Win 8 games', stars: [W(7), PO, PW(1)]},
  {id: 'quiet', n: 'No phone calls', d: 'No trades all season. Win with the roster you have.', tip: 'Free agents and your game plan are all you get.', band: [6, 12], goal: 11, goalT: 'Win 11 games', stars: [W(9), PW(1), PW(3)],
    setup: (E, G) => { G.rules = {noTrades: 1}; G.offers = []; }},
  {id: 'seat', n: 'Hot seat', d: 'The owner is out of patience. Make the playoffs or you are fired.', tip: 'Next year does not matter. Spend the future.', band: [15, 22], goal: 'po', goalT: 'Make the playoffs', stars: [W(9), PW(1), PW(3)],
    setup: (E, G) => { G.conf = 22; G.mandate = {season: G.season, goal: 'Make the playoffs'}; }},
  {id: 'crown', n: 'Defend the crown', d: 'The best roster in football. Anything less than a title is a failure.', tip: 'Win the division for home field, then win it all.', band: [1, 2], goal: 'sb', goalT: 'Win the Super Bowl', stars: [W(12), PW(2), SB]},
  // the daily only
  {id: 'chest', daily: 1, n: 'War chest', d: 'You hold four extra first-round picks and one season to spend them.', tip: 'Call teams with a star at your weakest spot. Offer the picks.', band: [17, 26], stars: [W(9), PW(1), PW(3)],
    setup: (E, G) => { G.picks.filter(p => p.rd === 1 && p.owner !== G.user && p.orig === p.owner).sort((a, b) => hashS(a.id + G.user) - hashS(b.id + G.user)).filter((p, i, L) => L.findIndex(x => x.owner === p.owner) === i).slice(0, 4).forEach(p => { p.owner = G.user; }); }},
  {id: 'ward', daily: 1, n: 'Injury ward', d: 'Four of your best starters are out until Week 7.', tip: 'Patch the holes in free agency and stay close.', band: [2, 9], stars: [W(10), PW(1), PW(3)],
    setup: (E, G) => { const d = E.depth(G.user); E.POS_ORDER.filter(p => !['QB', 'K', 'P'].includes(p)).map(p => d[p][0]).filter(p => p && !p.inj).sort((a, b) => b.ovr - a.ovr || a.id.localeCompare(b.id)).slice(0, 4).forEach(p => hurt(p, 6, 'hamstring strain')); }},
  {id: 'clock', daily: 1, n: 'Deadline day', d: 'You take over at the trade deadline. The record is what it is. Fix it now.', tip: 'Trades close when you play the next game.', band: [9, 20], late: 1, stars: [W(9), PO, PW(2)],
    setup: (E, G) => { E.setExpectations(G.season); E.simTo(E.DEADLINE_WEEK); G.phase = 'deadline'; G.injLog = []; }},
  {id: 'sour', daily: 1, n: 'Toxic locker room', d: 'The last GM wrecked the room. Nobody trusts anybody.', tip: 'Winning heals a locker room. Trading away veterans does not.', band: [7, 16], stars: [W(9), PW(1), PW(3)],
    setup: (E, G) => { G.chem = 8; G.chemLog = [{s: G.season, d: -52, why: 'The last GM', now: 8}]; }},
];
function hurt(p, wk, type) { p.inj = true; p.injW = wk; p.injT = type; p.injS = 'Out'; delete p.injPre; }
const byId = id => LIST.find(c => c.id === id) || null;
const WEEKLY = LIST.filter(c => !c.daily);

// ---------- which one is on ----------
// The daily turns over at midnight where you are. No scenario repeats until all of them have been played.
const DAY0 = Date.UTC(2026, 11, 22);
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayMs = k => Date.parse(k + 'T00:00:00Z');
const dayNo = k => Math.round((dayMs(k) - DAY0) / 864e5) + 1;
const shiftDay = (k, n) => new Date(dayMs(k) + n * 864e5).toISOString().slice(0, 10);
const nextDayAt = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
function order(cycle) { return LIST.slice().sort((a, b) => hashS(`c${cycle}:${a.id}`) - hashS(`c${cycle}:${b.id}`)); }
function dailyMeta(day) {
  const i = dayNo(day) - 1, n = LIST.length, c = Math.floor(i / n), L = order(c), prev = order(c - 1);
  if (L[0].id === prev[n - 1].id) [L[0], L[1]] = [L[1], L[0]];   // never the same one two days running
  return L[i - c * n];
}
// Monday of this week (UTC): the key every player shares
const weekKey = (d = new Date()) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const weeklyMeta = wk => WEEKLY[hashS('weekly' + wk) % WEEKLY.length];
// opening rosters, best to worst. This loads a throwaway game, so call it only when no game is in the engine.
function rankTeams(E, DATA) {
  E.newGame(DATA, 'KC', 1);
  const L = Object.keys(DATA.teams).map(t => [t, E.teamRating(t).ovr]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), out = L.map(x => x[0]);
  out.pos = Object.fromEntries(L.map(([t, o]) => [t, L.filter(x => x[1] > o).length + 1]));      // ties share a rank, as on the team grid
  return out;
}
function situation(C0, h, rank) { const band = rank.slice(C0.band[0] - 1, C0.band[1]); return {...C0, t: band[(h >>> 8) % band.length], seed: (h % 2000000000) || 1}; }
const dailyFor = (day, rank) => ({day, no: dayNo(day), ...situation(dailyMeta(day), hashS('daily' + day), rank)});
const weeklyFor = (wk, rank) => ({wk, ...situation(weeklyMeta(wk), hashS('weekly' + wk), rank)});

// ---------- stars and score ----------
const STAR_PTS = 50;
const starText = x => x.k === 'w' ? `Win ${x.n} games` : x.k === 'po' ? 'Make the playoffs' : x.k === 'pw' ? (x.n === 1 ? 'Win a playoff game' : x.n === 3 ? 'Reach the Super Bowl' : `Win ${x.n} playoff games`) : 'Win the Super Bowl';
// each target, whether it is done, and how far along a win target is. Works mid-season too.
function stars(E, C0, s) {
  const G = E.G, u = G.user, P = G.playoffs[s], w = E.record(u, s).w;
  const won = (G.results[s] || []).filter(g => g.po && ((g.h === u && g.hs > g.as) || (g.a === u && g.as > g.hs))).length;
  const seed = P && P.seeds ? P.seeds[G.teams[u].conf].indexOf(u) : -1;
  return C0.stars.map(x => ({t: starText(x), done: x.k === 'w' ? w >= x.n : x.k === 'po' ? seed > -1 : x.k === 'pw' ? won >= x.n : !!(P && P.champ === u), prog: x.k === 'w' ? `${Math.min(w, x.n)}/${x.n}` : ''}));
}
function result(E, C0, s) {
  const S = E.seasonPoints(s), st = stars(E, C0, s), n = st.filter(x => x.done).length;
  return {score: S.total + n * STAR_PTS, base: S.total, stars: n, rec: S.rec, label: S.label};
}
// The house: the same team and the same start, played by a GM who never picks up the phone. That is the score to beat.
function house(E, DATA, t, seed, id) {
  const G = E.newGame(DATA, t, seed), C0 = byId(id);
  E.setExpectations(G.season);
  if (C0.setup) C0.setup(E, G);
  E.simTo(18); E.startPlayoffs(); while (E.simPlayoffRound());
  return result(E, C0, G.season);
}
// how many days in a row, ending today or yesterday
function streak(log, today) { let k = log[today] ? today : shiftDay(today, -1), n = 0; while (log[k]) { n++; k = shiftDay(k, -1); } return n; }

const api = {LIST, WEEKLY, byId, hashS, dayKey, dayNo, shiftDay, nextDayAt, dailyMeta, dailyFor, weekKey, weeklyMeta, weeklyFor, rankTeams, stars, starText, result, house, streak, STAR_PTS};
if (typeof module !== 'undefined') module.exports = api; else root.CH = api;
})(typeof self !== 'undefined' ? self : this);
