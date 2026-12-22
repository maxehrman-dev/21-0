// XP, levels, medals, called shots and live win odds: the rules only, no screen code.
// Nothing here touches the simulation. Levels and medals never change a rating, a game or a challenge score.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.FUN = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
// ---------- levels ----------
const need = n => 60 + 30 * (n - 1);                                  // XP from level n to n + 1
const TITLES = [[1, 'Intern'], [3, 'Area scout'], [5, 'Pro scout'], [8, 'Cap analyst'], [11, 'Director of scouting'], [15, 'Assistant GM'], [20, 'General manager'], [26, 'Executive of the Year'], [33, 'Team president'], [40, 'Dynasty builder'], [50, 'Hall of Famer']];
const titleOf = n => TITLES.filter(t => t[0] <= n).pop()[1];
function level(xp) {
  let n = 1, left = Math.max(0, Math.floor(+xp || 0));
  while (left >= need(n)) { left -= need(n); n++; }
  return {n, title: titleOf(n), into: left, need: need(n), pct: left / need(n)};
}
// what the confetti looks like: a new one every few levels
const PARTY = [['classic', 'Confetti', 1], ['balls', 'Footballs', 3], ['stars', 'Stars', 6], ['cash', 'Cash drop', 10], ['fireworks', 'Fireworks', 15], ['rings', 'Championship rings', 22]];
const nextUnlock = n => { const p = PARTY.find(x => x[2] > n), t = TITLES.find(x => x[0] > n); return !p && !t ? null : !p || (t && t[0] < p[2]) ? {n: t[0], what: `the title ${t[1]}`} : {n: p[2], what: `the ${p[1]} celebration`}; };

// ---------- medals ----------
const TIER_XP = {bronze: 10, silver: 25, gold: 60, legend: 200};
const M = (id, n, d, tier, ico) => ({id, n, d, tier, ico});
const MEDALS = [
  M('firstwin', 'On the board', 'Win a game', 'bronze', 'ball'),
  M('blowout', 'Blowout', 'Win by 21 or more', 'bronze', 'bolt'),
  M('demolition', 'Demolition', 'Win by 35 or more', 'gold', 'bolt'),
  M('forty', 'Forty burger', 'Score 40 or more', 'silver', 'flame'),
  M('fifty', 'Half a hundred', 'Score 50 or more', 'gold', 'flame'),
  M('lockdown', 'Lockdown', 'Win and allow 7 or fewer', 'bronze', 'shield'),
  M('shutout', 'Shutout', 'Win and allow nothing', 'gold', 'shield'),
  M('nailbiter', 'Nail-biter', 'Win by 3 or fewer', 'bronze', 'clock'),
  M('overtime', 'Free football', 'Win in overtime', 'silver', 'clock'),
  M('comeback', 'Never out of it', 'Win after trailing by 14', 'gold', 'up'),
  M('upset', 'Upset', 'Win with 40% odds or worse', 'silver', 'up'),
  M('shocker', 'Shock the world', 'Win with 20% odds or worse', 'gold', 'up'),
  M('airshow', 'Air show', 'One passer throws for 350 yards', 'silver', 'ball'),
  M('fivetd', 'Five-star passer', 'One passer throws 5 touchdowns', 'gold', 'star'),
  M('workhorse', 'Workhorse', 'One runner goes for 150 yards', 'silver', 'bolt'),
  M('mossed', 'Uncoverable', 'One receiver catches 150 yards', 'silver', 'star'),
  M('sackparty', 'Sack party', 'Five sacks in a game', 'silver', 'shield'),
  M('ballhawks', 'Ball hawks', 'Three interceptions in a game', 'silver', 'eye'),
  M('heat3', 'Heating up', 'Win 3 straight', 'bronze', 'flame'),
  M('heat5', 'On fire', 'Win 5 straight', 'silver', 'flame'),
  M('heat8', 'Inferno', 'Win 8 straight', 'gold', 'flame'),
  M('ten0', 'Ten and oh', 'Start a season 10-0', 'gold', 'star'),
  M('reg17', '17-0', 'Finish a regular season unbeaten', 'legend', 'star'),
  M('powin', 'January football', 'Win a playoff game', 'silver', 'trophy'),
  M('ring', 'World champions', 'Win the Super Bowl', 'legend', 'trophy'),
  M('perfect', '21-0', 'Win all 21', 'legend', 'trophy'),
  M('shot1', 'Called it', 'Hit a called shot', 'bronze', 'target'),
  M('shot3', 'Clairvoyant', 'Hit 3 called shots in a row', 'gold', 'target'),
  M('longshot', 'Long shot', 'Hit a called shot worth 90 XP or more', 'silver', 'target'),
  M('deal', 'Wheeler-dealer', 'Make a trade', 'bronze', 'swap'),
  M('heist', 'Heist', 'Win a trade by 25% or more in value', 'silver', 'swap'),
  M('stealpick', 'Draft steal', 'Draft a player 15 or more spots after his rank', 'silver', 'eye'),
  M('gem', 'Hidden gem', 'A rookie you drafted beats every scout', 'gold', 'eye'),
  M('stars3', 'Three-star day', 'Earn all 3 stars in a daily', 'gold', 'star'),
  M('week', 'Every day', 'Play the daily 7 days in a row', 'gold', 'clock'),
];
const medal = id => MEDALS.find(m => m.id === id) || null;
const medalXp = (id, again) => { const m = medal(id); return !m ? 0 : again ? Math.round(TIER_XP[m.tier] / 5) : TIER_XP[m.tier]; };

// ---------- one game ----------
// A game from your side: everything the medals and called shots look at. box: your players' lines, [{st}]
function view(g, me, box) {
  const home = g.h === me, us = home ? g.hs : g.as, them = home ? g.as : g.hs, A = (home ? g.bh : g.ba) || {}, B = (home ? g.ba : g.bh) || {}, L = (box || []).map(x => x.st);
  const top = k => L.reduce((m, s) => Math.max(m, s[k] || 0), 0);
  let down = 0; for (const p of g.pl || []) down = Math.max(down, home ? p[8] - p[9] : p[9] - p[8]);
  return {us, them, d: us - them, win: us > them, ot: !!g.ot, po: g.po || null, down, py: A.py || 0, ry: A.ry || 0, ints: A.ints || 0, sacks: B.sk || 0, takes: B.ints || 0, topPy: top('py'), topTd: top('ptd'), topRy: top('ry'), topRec: top('recy')};
}
// medals from one game. odds: your chance to win before kickoff, or null; run: the winning streak with this game in it
function gameMedals(v, odds, run) {
  const out = [], on = (id, ok) => { if (ok) out.push(id); }, w = v.win;
  on('firstwin', w); on(v.d >= 35 ? 'demolition' : 'blowout', v.d >= 21); on(v.us >= 50 ? 'fifty' : 'forty', v.us >= 40);
  on(v.them === 0 ? 'shutout' : 'lockdown', w && v.them <= 7); on('nailbiter', w && v.d <= 3); on('overtime', w && v.ot); on('comeback', w && v.down >= 14);
  if (odds != null) on(odds <= .2 ? 'shocker' : 'upset', w && odds <= .4);
  on('airshow', v.topPy >= 350); on('fivetd', v.topTd >= 5); on('workhorse', v.topRy >= 150); on('mossed', v.topRec >= 150); on('sackparty', v.sacks >= 5); on('ballhawks', v.takes >= 3);
  on('heat3', run === 3); on('heat5', run === 5); on('heat8', run === 8); on('powin', w && v.po);
  return out;
}
// XP for the result itself
function gameXp(v, run) {
  if (!v.win) return [['Played it out', 5]];
  const L = [[v.po ? `${v.po} win` : 'Win', v.po ? 40 : 20]];
  if (run >= 2) L.push([`${run} straight`, Math.min(25, (run - 1) * 5)]);
  return L;
}

// ---------- call your shot ----------
// Pick one thing your team will do next game. Right: the XP. Wrong: nothing lost. The harder it is, the more it pays.
const SHOTS = [
  {id: 'by10', t: 'Win by 10 or more', xp: 50, ok: v => v.d >= 10, live: v => `${v.d >= 0 ? 'up' : 'down'} ${Math.abs(v.d)}`},
  {id: 'close', t: 'Win by 7 or fewer', xp: 60, ok: v => v.win && v.d <= 7, live: v => `${v.d >= 0 ? 'up' : 'down'} ${Math.abs(v.d)}`},
  {id: 'by20', t: 'Win by 20 or more', xp: 110, ok: v => v.d >= 20, live: v => `${v.d >= 0 ? 'up' : 'down'} ${Math.abs(v.d)}`},
  {id: 'pts30', t: 'Score 30 or more', xp: 60, ok: v => v.us >= 30, live: v => `${v.us} of 30`},
  {id: 'pts38', t: 'Score 38 or more', xp: 130, ok: v => v.us >= 38, live: v => `${v.us} of 38`},
  {id: 'hold17', t: 'Allow 17 or fewer', xp: 40, ok: v => v.them <= 17, live: v => `${v.them} allowed`},
  {id: 'hold10', t: 'Allow 10 or fewer', xp: 100, ok: v => v.them <= 10, live: v => `${v.them} allowed`},
  {id: 'sack3', t: 'Get 3 sacks', xp: 70, ok: v => v.sacks >= 3},
  {id: 'pick2', t: 'Grab 2 interceptions', xp: 80, ok: v => v.takes >= 2},
  {id: 'clean', t: 'Throw no interceptions', xp: 30, ok: v => v.ints === 0},
  {id: 'run140', t: 'Run for 140 yards', xp: 50, ok: v => v.ry >= 140},
  {id: 'pass275', t: 'Throw for 275 yards', xp: 60, ok: v => v.py >= 275},
];
const shot = id => SHOTS.find(s => s.id === id) || null;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// three for each game: a safer one, a middle one and a big one, the same three however often you look
function shotsFor(key) {
  const by = SHOTS.slice().sort((a, b) => a.xp - b.xp), n = by.length / 3;
  return [0, 1, 2].map(i => by[Math.floor(i * n) + hash(key + ':' + i) % Math.floor(n)]);
}

// ---------- live win odds ----------
const phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
// diff: your lead; left: seconds to play; pre: your odds at kickoff; ball: expected points of the current drive, minus theirs
function winOdds(diff, left, pre, ball) {
  const f = Math.max(0, Math.min(1, left / 3600)), P = Math.max(.03, Math.min(.97, pre == null ? .5 : pre));
  let lo = -40, hi = 40; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (phi(m / 13.5) < P) lo = m; else hi = m; }
  if (f <= 0) return diff > 0 ? 1 : diff < 0 ? 0 : .5;
  return Math.max(.01, Math.min(.99, phi((diff + lo * f + (ball || 0) * Math.min(1, left / 120)) / (13.5 * Math.sqrt(f) + .6))));
}
// how hot a streak looks: 0 cold to 3 inferno
const heat = n => n >= 8 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0;
return {need, level, titleOf, TITLES, PARTY, nextUnlock, MEDALS, medal, medalXp, TIER_XP, view, gameMedals, gameXp, SHOTS, shot, shotsFor, winOdds, heat};
});
