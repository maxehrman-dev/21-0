/* 21-0 UI */
(function () {
'use strict';
if (window.GAME_ON) return;               // a second copy of this file, arriving late: the game is already running
window.GAME_ON = true;
let DATA = null, G = null, HEADS = null;
const UI = {tab: 'home', partner: null, give: [], get: [], rview: 'lineup', rosterPos: 'ALL', statKey: null, league: 'standings',
  faFit: 'all', faPos: 'ALL', faYrs: {}, rYrs: {}, faApy: {}, ddOpen: null, cutSel: null, tq: '', found: null, share: ''};
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
// "Frank Gore Jr." at the end of a sentence reads "Jr.." on screen: fold the two periods into one, everywhere text appears
const TIDY = /\b(Jr|Sr|St|Ste)\.\.(?!\.)/g;
const tidyText = t => t.replace(TIDY, '$1.');
if (typeof MutationObserver !== 'undefined') new MutationObserver(ms => {
  for (const m of ms) for (const n of (m.type === 'characterData' ? [m.target] : m.addedNodes)) {
    if (n.nodeType === 3) { if (TIDY.test(n.data)) n.data = tidyText(n.data); TIDY.lastIndex = 0; continue; }
    if (n.nodeType !== 1 || !/\.\./.test(n.textContent)) continue;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let x;
    while ((x = w.nextNode())) { if (TIDY.test(x.data)) x.data = tidyText(x.data); TIDY.lastIndex = 0; }
  }
}).observe(document.documentElement, {childList: true, subtree: true, characterData: true});
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const money = v => (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(1) + 'M';
const pct = v => Math.round(v * 100) + '%';
const oc = o => o >= 90 ? 'o90' : o >= 80 ? 'o80' : o >= 68 ? 'o70' : 'o0';
const SAVE_KEY = '21-0-save-v1';
const MODES = {standard: ['Standard', 'Any team.'], worst: ['Worst to first', 'Only the 8 worst rosters. Take one to 21-0.']};
const modeTag = m => m === 'daily' && G && G.daily ? `<span class="tag gold">Daily #${G.daily.no}</span>` : m === 'weekly' && G && G.weekly ? `<span class="tag gold">Weekly · ${esc(G.weekly.goalT)}</span>` : m === 'vs' && G && G.vs ? `<span class="tag gold">vs ${esc(G.vs.nm || 'a friend')} · beat ${G.vs.s}</span>` : m && m !== 'standard' && m !== 'daily' ? `<span class="tag warn">${(MODES[m] || [])[0] || m}</span>` : '';
const RANK_LETTER = r => r <= 4 ? 'A' : r <= 12 ? 'B' : r <= 20 ? 'C' : r <= 26 ? 'D' : 'F';

// Saving never happens on the tap. A change marks the game dirty; once you pause, the save is compressed and
// written in the background. Leaving or hiding the page writes at once. Every write carries a number, so an
// older save that finishes late never overwrites a newer one.
const SAVE = {t: null, dirty: false, busy: false, seq: 0, wrote: 0, warned: false, gen: 0};
function persist() { if (!G) return; SAVE.dirty = true; clearTimeout(SAVE.t); SAVE.t = setTimeout(flushSave, 600); }
// what the loading screen says next time. It carries the save's own stamp, so it is never shown for a different save
function noteBack(stamp) {
  try { const L = userGames(G.season), w = L.filter(g => (g.h === G.user) === (g.hs > g.as)).length;
    localStorage.setItem('21-0-last', JSON.stringify({v: stamp, t: `Welcome back. Your ${G.teams[G.user].nick} are ${L.length ? `${w}-${L.length - w}` : `waiting for ${G.season}`}.`})); } catch (e) { /* it has a line of its own */ }
}
function writeLocal(str, seq, quiet) {
  if (seq < SAVE.wrote) return true;
  const stamp = String(Date.now());
  try { localStorage.setItem(SAVE_KEY, str); localStorage.setItem(SAVE_KEY + '-ver', stamp); SAVE.wrote = seq; noteBack(stamp); return true; }
  catch (e) {
    if (!SAVE.warned && !quiet) { SAVE.warned = true; toast('Could not save on this device: its storage is full. Free some space in your browser and keep playing; the game saves again on your next move.'); }
    return false;
  }
}
async function flushSave() {
  clearTimeout(SAVE.t); SAVE.t = null;
  if (!SAVE.dirty || !G) return;
  if (SAVE.busy) { SAVE.t = setTimeout(flushSave, 250); return; }
  SAVE.busy = true; SAVE.dirty = false;
  const seq = ++SAVE.seq, gen = SAVE.gen;
  try {
    const raw = E.save();
    let b64 = null;
    if (typeof CompressionStream !== 'undefined') { try { b64 = await packSave(raw); } catch (e) { b64 = null; } }
    if (gen !== SAVE.gen) return;                      // a new game started while this one was compressing
    if (!writeLocal(b64 ? 'gz1:' + b64 : raw, seq) && b64 == null) return;
    if (seq >= SAVE.wrote) { SAVE.warned = false; cloudSave(b64); }
  } catch (e) { /* the next change saves again */ } finally { SAVE.busy = false; }
}
// leaving the page: write now, plain, so nothing is lost
function saveNow() { if (!SAVE.dirty || !G) return; clearTimeout(SAVE.t); try { if (writeLocal(E.save(), ++SAVE.seq, true)) SAVE.dirty = false; } catch (e) { /* storage unavailable */ } if (SAVE.dirty) flushSave(); }
function forgetSave() { SAVE.dirty = false; clearTimeout(SAVE.t); SAVE.gen++; }
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
// a stored save is either plain JSON or gzip-compressed
function readSave() {
  let str = null; try { str = localStorage.getItem(SAVE_KEY); } catch (e) { return Promise.resolve(null); }
  if (!str) return Promise.resolve(null);
  return str.startsWith('gz1:') ? unpackSave(str.slice(4)) : Promise.resolve(str);
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
function toast(m, undo) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'toast' + (undo ? ' hasundo' : ''); d.setAttribute('role', 'status');
  const t = document.createElement('span'); t.textContent = m; d.appendChild(t);
  const life = undo ? 7000 : 3150;
  if (undo) { const b = document.createElement('button'); b.className = 'toastundo'; b.textContent = 'Undo'; b.onclick = () => { d.remove(); undo(); }; d.appendChild(b); }
  document.body.appendChild(d); setTimeout(() => d.classList.add('out'), life); setTimeout(() => d.remove(), life + 250);
}
// A release can be taken back for a few seconds: the whole game is put back exactly as it was before the tap
function undoable() {
  const snap = E.save();
  return () => { if (document.querySelector('#layer .modal')) closeModal(); G = E.load(snap); E.attachData(DATA); UI.cutSel = null; persist(); render(); toast('Release undone'); };
}

function badge(t, sm) {
  const tm = (G || DATA).teams[t];
  if (!tm) return `<span class="badge${sm ? ' sm' : ''}" style="background:#2a3550">FA</span>`;
  return `<span class="badge${sm ? ' sm' : ''}" style="background:${tm.c1};border-color:${tm.c2}${onLight(tm)}">${t}</span>`;
}
const tname = t => (G || DATA).teams[t] ? (G || DATA).teams[t].nick : 'Free agent';
function rec(t, s) { const r = E.record(t, s || G.season); return `${r.w}-${r.l}`; }
// Headshot from the team sprite sheet, or initials on team colors
function face(p, size) {
  const h = HEADS && p && HEADS.ix[p.id];
  const cls = `face${size ? ' ' + size : ''}`;
  if (h) {
    const cols = HEADS.cols, rows = HEADS.rows[h[0]], c = h[1] % cols, r = Math.floor(h[1] / cols);
    return `<span class="${cls}" style="background-image:url(img/${h[0]}.webp);background-size:${cols * 100}% ${rows * 100}%;background-position:${c / (cols - 1) * 100}% ${rows > 1 ? r / (rows - 1) * 100 : 0}%" aria-hidden="true"></span>`;
  }
  const ini = p ? E.initials(p.n) : '?';
  const tm = p && (G || DATA).teams[p.tm];
  return `<span class="${cls} ini" style="--tc:${tm ? tm.c1 + onLight(tm) : '#2a3550'}" aria-hidden="true">${esc(ini)}</span>`;
}
const injTag = p => p.inj ? ` <span class="tag bad">${p.injW === undefined || p.injW === 99 ? 'Out for season' : 'Out ' + p.injW + ' wk'}</span>` : '';
function formTag(p) { const l = E.formLabel(p); return l ? ` <span class="tag ${E.formOf(p) > 0 ? 'good' : 'bad'}">${l}</span>` : ''; }
const ordinalJ = n => { const r = n % 100, t = n % 10; return n + (r >= 11 && r <= 13 ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th'); };
// Rough pick equivalent for a value, using the same scale as draft picks
function pickEquiv(v) { if (v >= 65) return 'a top-5 pick'; if (v >= 45) return 'a top-12 pick'; if (v >= 26) return 'a 1st-round pick'; if (v >= 15) return 'an early 2nd'; if (v >= 8) return 'a 2nd-round pick'; if (v >= 4) return 'a 3rd-round pick'; if (v >= 1.8) return 'a 4th or 5th'; return 'a late-round pick'; }
// a player's short name; teammates who share a surname get an initial (L. Johnson, F. Johnson)
let AMBIG = new Set();
function buildAmbig() {
  AMBIG = new Set(); if (!G) return;
  const by = {};
  for (const p of Object.values(G.players)) if (G.teams[p.tm]) { const k = p.tm + '|' + E.surname(p.n); if (by[k]) { AMBIG.add(by[k]); AMBIG.add(p.n); } else by[k] = p.n; }
}
const plu = (n, one, many) => `${n} ${+n === 1 ? one : (many || one + 's')}`;   // 1 week, 2 weeks, 0 weeks
const lastName = n => { if (!AMBIG.has(n)) return E.lastLabel(n); const x = E.nameParts(n); return E.shortName(n) + (x.suf ? ' ' + x.suf : ''); };
// Rookies show the scouts' range until training camp is over, at final cuts
const inCamp = p => p && p.camp && p.proj;
const ovrBadge = (p, cls) => inCamp(p) ? `<span class="ovrb proj ${cls || ''}" title="Scouts' range. The real rating shows after training camp.">${p.proj[0]}–${p.proj[1]}</span>` : `<span class="ovrb ${cls || ''} ${oc(p.ovr)}">${p.ovr}</span>`;
const ovrNum = p => inCamp(p) ? `${p.proj[0]}–${p.proj[1]}` : p.ovr;
// Which way a player is going, right next to his name: +3 if his rating climbed this season (or this offseason), −2 if it
// slipped, and an arrow when he is hot or cold right now. No need to open his card to see it.
let TREND = null;
function trendDelta(p) {
  if (!p || !G || inCamp(p)) return 0;
  if (p.inGain) return p.inGain;
  if (!TREND) { TREND = {}; if (G.phase === 'offseason' || G.phase === 'preseason') {
    if (G.camp && G.camp.season === G.season) for (const x of G.camp.changes) TREND[x.id] = x.now - x.old;
    else for (const x of (G.prog || [])) if (!x.ret) TREND[x.id] = x.now - x.old; } }
  return TREND[p.id] || 0;
}
function trendOf(p, short) {
  if (!p || !G) return '';
  const d = trendDelta(p), f = E.formLabel(p), hot = f ? E.formOf(p) > 0 : null;
  if (!d && hot == null) return '';
  const up = d ? d > 0 : hot, tip = [d ? `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} ${G.phase === 'offseason' ? 'this offseason' : 'this season'}` : '', f || ''].filter(Boolean).join(' · ');
  return `<span class="trend ${up ? 'up' : 'down'}${short ? ' sm' : ''}" title="${tip}">${hot != null && (!d || hot === up) ? (up ? '▲' : '▼') : ''}${d ? (d > 0 ? '+' : '−') + Math.abs(d) : ''}</span>`;
}
// The answer to anything you propose: big, colored and animated, so a counter or a no can't be missed
const VB_ICON = {yes: '<path d="M5 12.5l4.5 4.5L19 7"/>', counter: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>', no: '<path d="M6 6l12 12M18 6L6 18"/>', warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'};
function vban(kind, title, sub) {
  return `<div class="vban ${kind}" role="status" aria-live="assertive"><span class="vbico" aria-hidden="true"><svg viewBox="0 0 24 24">${VB_ICON[kind] || VB_ICON.info}</svg></span><div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>`;
}
const cPatch = p => p && p.tm === G.user && E.isCaptain(p.id) ? '<span class="cpatch" title="Captain">C</span>' : '';
// The styles that fit a player, best first, from his real numbers and the seasons finished in this save (rules in tags.js)
const stylesOf = p => TAGS.styles(p, Object.keys(G.stats || {}).map(Number).filter(y => y < G.season || (y === G.season && !['preseason', 'season', 'deadline'].includes(G.phase))).sort((a, b) => b - a).map(y => (G.stats[y] || {})[p.id]));
// his standing on the team; an unrevealed rookie only gets the word, so nothing leaks before camp
const standing = p => !p.tm || p.lo ? null : inCamp(p) ? {k: 'Rookie', t: ''} : E.roleOf(p);
// orange is kept for a real weakness, so an aging starter's strength is not painted as a warning
const styleTone = (s, r, p) => s.bad ? 'warn' : r.t === 'warn' ? (p.ovr >= 76 ? 'good' : '') : r.t;
// What he is as a player comes first, colored by how good he is. Where he stands on the team follows when there is room.
function tagChips(p, cls) {
  const r = standing(p); if (!r) return '';
  const s = stylesOf(p)[0], c = cls ? ' ' + cls : '';
  return s ? `<span class="role ${styleTone(s, r, p)}${c}" title="${esc(s.d)}">${esc(s.k)}</span>${cls ? '' : `<span class="role stand">${esc(r.k)}</span>`}` : `<span class="role ${r.t}${c}">${esc(r.k)}</span>`;
}
function pRow(p, extra) {
  const deal = p.tm === 'FA' ? '' : ` · ${money(p.cap)} thru ${p.end}`;
  const plan = p.tm === G.user && G.plans ? planLabel(p) : '';
  return `<div class="prow">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)}${cPatch(p)}${tagChips(p)}${p.tm !== G.user ? fitTag(p) : ''}</div><div class="psub">${p.pos} · ${Math.floor(p.age)}${deal}${extra ? ' · ' + extra : ''}${plan ? ` · <span class="gold">${esc(plan)}</span>` : ''}</div></div>${ovrBadge(p)}</div>`;
}
// One side of a counter, compared with what you offered: what they kept, added, and took out
function diffSide(ids, base) {
  base = base || [];
  const kept = ids.filter(id => base.includes(id)), added = ids.filter(id => !base.includes(id)), gone = base.filter(id => !ids.includes(id));
  return [...kept.map(assetMini), ...added.map(id => `<div class="dnew"><span class="dtag">Added</span>${assetMini(id)}</div>`), ...gone.map(id => `<div class="dgone"><span class="dtag">Removed</span>${assetMini(id)}</div>`)].join('') || '<span class="small muted">Nothing</span>';
}
function assetMini(id) {
  const p = G.players[id];
  if (p) return `<div class="amini">${face(p, 'xs')}<span class="an">${pname(p)}</span><span class="muted small">${p.pos} · ${Math.floor(p.age)}</span>${ovrBadge(p, "sm")}</div>`;
  const k = G.picks.find(x => x.id === id);
  return `<div class="amini"><span class="face xs pk" aria-hidden="true">R${k ? k.rd : '?'}</span><span class="an">${k ? esc(E.pickLabel(k)) : 'Pick'}</span></div>`;
}
// Pop-up for results: signings, trades, rejections
function awardsCard(season) {
  const L = (G.awards || {})[season];
  if (!L || !L.length) return '';
  return `<div class="card awards"><div class="cardh"><h3>${season} awards</h3><span class="small muted">From the simulated season</span></div>${L.map(a => { const p = G.players[a.id]; return `<div class="award ${a.tm === G.user ? 'mine' : ''}"><span class="atrophy" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3M8.5 20h7"/></svg></span>${p ? face(p, 'sm') : ''}<div class="pmain"><div class="kicker">${esc(a.award)}</div><div class="pn">${p ? pname(p) : esc(a.n)} <span class="muted small">${a.pos}</span></div><div class="psub">${esc(a.line)}</div></div>${badge(a.tm, 1)}</div>`; }).join('')}</div>`;
}
// Celebration: a short burst of confetti in team colors (skipped for reduced motion)
// 21-0: the whole screen, every win in order, the history, the numbers and the people who did it
function perfectShow(season) {
  const t = G.user, team = G.teams[t], R = (G.results[season] || []).filter(g => g.a === t || g.h === t);
  const reg = R.filter(g => !g.po).sort((a, b) => a.wk - b.wk), po = R.filter(g => g.po);
  const games = [...reg, ...po];
  const mine = g => { const home = g.h === t; return {us: home ? g.hs : g.as, them: home ? g.as : g.hs, opp: home ? g.a : g.h, home}; };
  const pf = games.reduce((a, g) => a + mine(g).us, 0), pa = games.reduce((a, g) => a + mine(g).them, 0);
  const margins = games.map(g => { const m = mine(g); return {g, d: m.us - m.them, ...m}; });
  const big = margins.slice().sort((a, b) => b.d - a.d)[0], close = margins.slice().sort((a, b) => a.d - b.d)[0];
  const S = (G.stats || {})[season] || {}, P = id => G.players[id];
  const lead = (k, pos) => Object.entries(S).filter(([id, st]) => P(id) && P(id).tm === t && (!pos || pos.includes(P(id).pos))).sort((a, b) => (b[1][k] || 0) - (a[1][k] || 0))[0];
  const qb = lead('py', ['QB']), rb = lead('ry', ['RB']), wr = lead('recy', ['WR', 'TE', 'RB']), dl = lead('sk'), db = lead('dint');
  const star = [qb && qb[1].py ? `${esc(P(qb[0]).n)}: ${Math.round(qb[1].py).toLocaleString()} yds, ${qb[1].ptd || 0} TD` : '', rb && rb[1].ry ? `${esc(P(rb[0]).n)}: ${Math.round(rb[1].ry).toLocaleString()} rushing yds` : '',
    wr && wr[1].recy ? `${esc(P(wr[0]).n)}: ${Math.round(wr[1].recy).toLocaleString()} receiving yds` : '', dl && dl[1].sk ? `${esc(P(dl[0]).n)}: ${plu(dl[1].sk, 'sack')}` : '', db && db[1].dint ? `${esc(P(db[0]).n)}: ${db[1].dint} interceptions` : ''].filter(Boolean);
  const short = r => /wild/i.test(r) ? 'WC' : /div/i.test(r) ? 'DIV' : /conf|champ/i.test(r) ? 'CONF' : 'SB';
  const el = document.createElement('div');
  el.className = 'pfshow'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Perfect season');
  el.innerHTML = `<div class="pf-in">
    <div class="kicker">${season} · ${esc(team.name)}</div>
    <div class="pf-num"><span id="pf-w">0</span><i>-</i><span>0</span></div>
    <div class="pf-stamp">Perfect season</div>
    <div class="pf-grid">${games.map((g, i) => { const m = mine(g); return `<div class="pf-g ${g.po ? 'po' : ''}" style="--d:${i}"><b>${g.po ? short(g.po) : 'W' + g.wk}</b><span>${m.home ? 'vs' : '@'} ${esc(m.opp)}</span><em class="num">${m.us}-${m.them}</em></div>`; }).join('')}</div>
    <p class="pf-hist">No team in NFL history has gone 21-0. The 1972 Dolphins went 17-0. The 2007 Patriots got to 18-0 and lost the Super Bowl. <b>The ${esc(team.nick)} never lost.</b></p>
    <div class="pf-stats">
      <div><b class="num">${pf}-${pa}</b><span>Points for and against</span></div>
      <div><b class="num">+${((pf - pa) / games.length).toFixed(1)}</b><span>Average margin</span></div>
      <div><b class="num">${big.us}-${big.them}</b><span>Biggest: ${big.home ? 'vs' : 'at'} ${esc(big.opp)}</span></div>
      <div><b class="num">${close.us}-${close.them}</b><span>Closest call: ${close.home ? 'vs' : 'at'} ${esc(close.opp)}</span></div>
    </div>
    ${star.length ? `<div class="pf-stars"><div class="kicker">The season they had</div>${star.map(x => `<div>${x}</div>`).join('')}</div>` : ''}
    <div class="pf-quotes"><p><span class="kicker">Owner</span>"I have owned this team a long time and I have never felt anything like this."</p><p><span class="kicker">Coach</span>"Twenty-one games and we never blinked."</p></div>
    <div class="pf-btns"><button class="btn" data-pf="share">Share the perfect season</button><button class="btn go" data-pf="close">Soak it in</button></div>
  </div>`;
  document.body.appendChild(el);
  sfx('champ'); buzz([60, 40, 60, 40, 60, 40, 200]);
  // the count climbs one win at a time, then the stamp lands and the confetti keeps coming
  const w = el.querySelector('#pf-w'), reduce = reducedMotion();
  let k = 0;
  const tick = () => { k++; w.textContent = k; el.querySelectorAll('.pf-g')[k - 1] && el.querySelectorAll('.pf-g')[k - 1].classList.add('on'); if (k < games.length) setTimeout(tick, reduce ? 0 : k > games.length - 5 ? 260 : 110); else { el.classList.add('done'); confetti(); setTimeout(confetti, 900); setTimeout(confetti, 1900); } };
  if (reduce) { k = games.length - 1; el.querySelectorAll('.pf-g').forEach(x => x.classList.add('on')); }
  setTimeout(tick, reduce ? 0 : 500);
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-pf]'); if (!b) return;
    if (b.dataset.pf === 'share') { el.classList.add('under'); openShare('final'); return; }
    el.classList.add('out'); setTimeout(() => { el.remove(); if (dailyDue()) render(); }, 260);
  });
}
const buzz = pattern => { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* not supported */ } };
function popup(kicker, title, body, cls) {
  UI.sheetStack = []; UI.pushSheet = null;
  if (cls === 'win') { buzz(30); sfx('deal'); } else if (cls === 'loss') sfx('bad');
  modal(`<div class="sheeth"><div><div class="kicker">${kicker}</div><h3>${title}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${body}<div class="row end"><button class="btn go" data-act="closeModal">Got it</button></div>`, true);
  const sh = document.querySelector('.sheet'); if (sh && cls) sh.classList.add(cls);
}
const isPick = id => !G.players[id];
function assetGroup(ids) {
  const pl = ids.filter(id => !isPick(id)), pk = ids.filter(isPick);
  return [...pl, ...pk].map(assetMini).join('') || '<span class="small muted">Nothing</span>';
}
// Assets with an x on each one; mk(id) gives the button's data attributes, or '' for no x
function assetGroupX(ids, mk) {
  if (!ids.length) return '<span class="small muted">Nothing</span>';
  return ids.map(id => { const a = mk(id); return a ? `<div class="xitem">${assetMini(id)}<button class="xs" ${a} aria-label="Take ${esc(E.assetName(id))} out">×</button></div>` : assetMini(id); }).join('');
}
// Where the coach put a new arrival: straight into the lineup, or his place on the bench
// Where a player you might add would land on your depth chart, and who he pushes down: the chart at his position with
// him in it, starters in bold. `out` are players you would send away in the same move.
function depthPlace(p, out) {
  if (!p || !G.teams[G.user] || !E.depth(G.user)[p.pos]) return null;
  const pos = p.pos, n = E.STARTERS[pos], gone = new Set(out || []);
  const L = E.depth(G.user)[pos].filter(x => x.id !== p.id && !gone.has(x.id) && !x.inj);
  const val = x => inCamp(x) ? (x.proj[0] + x.proj[1]) / 2 : x.ovr, me = val(p);
  const i = L.findIndex(x => val(x) < me), at = i < 0 ? L.length : i;
  const chart = [...L.slice(0, at), p, ...L.slice(at)];
  return {pos, at, starter: at < n, n, chart, bumped: at < n ? chart[n] : null, over: at > 0 ? chart[at - 1] : null};
}
function depthChain(p, out) {
  const D = depthPlace(p, out); if (!D) return '';
  const lab = i => D.n > 1 ? `${D.pos}${i + 1}` : i === 0 ? D.pos : `${D.pos}${i + 1}`;
  const show = D.chart.slice(0, Math.max(D.n + 1, D.at + 2)).slice(0, 6);
  const line = D.starter ? `Starts at ${lab(D.at)}${D.bumped ? `. ${esc(lastName(D.bumped.n))} (${ovrNum(D.bumped)}) moves to the bench` : ''}.` : `Backup: ${lab(D.at)}, behind ${esc(lastName(D.over.n))} (${ovrNum(D.over)}).`;
  return `<div class="dchain"><span class="kicker">Your depth chart</span><span class="dcline ${D.starter ? 'good' : ''}">${line}</span><div class="dcrow">${show.map((x, i) => `<span class="dcs ${x === p ? 'new' : ''} ${i < D.n ? 'st' : ''}"><em>${lab(i)}</em><b>${esc(lastName(x.n))}</b><i class="num">${ovrNum(x)}</i></span>`).join('')}</div></div>`;
}
const depthShort = (p, out) => { const D = depthPlace(p, out); if (!D) return ''; const lab = D.n > 1 || D.at > 0 ? `${D.pos}${D.at + 1}` : D.pos; return D.starter ? `<span class="good">Starts at ${lab}</span>${D.bumped ? ` <span class="muted">over ${esc(lastName(D.bumped.n))} ${ovrNum(D.bumped)}</span>` : ''}` : `Backup · ${lab}`; };
// how close an offer is: red is a no, amber gets a counter, green gets a yes, gold signs on the spot
function negMeter(p, yrs, val) {
  const price = E.faPrice(p, yrs), floor = E.faFloor(p, yrs), lo = price * .7, hi = price * 1.08, x = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
  return `<div class="negm" id="negm-${esc(p.id)}" data-lo="${lo}" data-hi="${hi}" aria-hidden="true"><span class="z no" style="width:${x(floor * .9)}%"></span><span class="z maybe" style="left:${x(floor * .9)}%;width:${x(floor) - x(floor * .9)}%"></span><span class="z yes" style="left:${x(floor)}%;width:${x(price) - x(floor)}%"></span><span class="z now" style="left:${x(price)}%;right:0"></span><i style="left:${x(val)}%"></i></div>
    <div class="negl small muted"><span>Lowball</span><span>Counter</span><span>Likely yes</span><span>Signs now</span></div>`;
}
function spotLine(ids) {
  const L = ids.map(id => ({id, s: E.lineupSpot(id)})).filter(x => x.s && G.players[x.id]);
  if (!L.length) return '';
  return `<div class="coachline"><span class="kicker">Coach</span><span>${L.slice(0, 3).map(({id, s}) => { const p = G.players[id];
    return s.hurt ? `${esc(lastName(p.n))} is hurt; he slots in when healthy.` : s.starter ? `${esc(lastName(p.n))} starts at ${s.pos}${s.over ? `, ${esc(lastName(s.over.n))} goes to the bench` : ''}.` : `${esc(lastName(p.n))} is ${s.pos}${s.i + 1} on the depth chart.`; }).join(' ')}</span></div>`;
}
// how the value came out, on the same scale the trade history uses
function tradeMeter(partner) {
  const T = G.trades || [], t = T[T.length - 1]; if (!t || !(t.vGet > 0) || !(t.vGive > 0)) return '';
  const g = (E.tradeGrades().pop() || {}).grade || '', r = t.vGet / t.vGive, d = Math.round((r - 1) * 100);
  announce(give([], r >= 1.25 && t.vGet >= 8 ? ['deal', 'heist'] : ['deal'])); setTimeout(() => sfx('stamp'), 450);
  return `<div class="tmeter"><div class="tm-g ${gclass(g)}">${esc(g)}</div><div class="tm-b"><span class="small">${Math.abs(d) < 3 ? 'Even value' : d > 0 ? `You won the value by ${d}%` : `You paid ${-d}% extra`}</span><i class="xpbar"><i class="${d >= 0 ? 'good' : 'bad'}" style="width:${clampN(r / (1 + r) * 100, 6, 94)}%"></i></i><span class="tm-l small muted"><em>You</em><em>${esc(G.teams[partner].nick)}</em></span></div></div>`;
}
function tradePopup(partner, give, get, how) {
  popup(how || 'Trade complete', `Deal with the ${esc(G.teams[partner].nick)}`, `<div class="offerb tradedone"><div><div class="lbl">You got</div>${assetGroup(get)}</div><div><div class="lbl">You sent</div>${assetGroup(give)}</div></div>${tradeMeter(partner)}${spotLine(get.filter(id => G.players[id]))}`, 'win');
}
function signPopup(id, apy, yrs) {
  const p = G.players[id];
  popup('Signed with you', `${esc(p.n)} joins the ${esc(G.teams[G.user].nick)}`, `<div class="signhero">${face(p, 'xl')}<div><div class="kicker">${p.pos} · ${Math.floor(p.age)} · ${p.ovr} OVR</div><b class="num">${money(apy)} × ${yrs} yr</b><div class="small muted">${money(apy * yrs)} total</div></div></div>${spotLine([id])}`, 'win');
}
function fairTag(f) {
  const [c, l] = f >= 1.12 ? ['good', 'Great for you'] : f >= .96 ? ['', 'Fair'] : f >= .85 ? ['warn', 'You pay a bit more'] : ['bad', 'You overpay'];
  return `<span class="tag ${c}">${l}</span>`;
}
function seg(id, opts, cur) {
  return `<div class="seg" role="group">${opts.map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" data-act="seg" data-seg="${id}" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
}
const SHEET_NAV = new Set(['box', 'player', 'injurySheet', 'needPos', 'faSheet', 'prospect', 'depthSheet', 'ownerSheet', 'faOpen', 'depthPos', 'matchSheet', 'stopsSheet', 'draftCalls', 'findTrades', 'findFor', 'inboxSheet', 'capBook', 'chemSheet', 'leagueTrades']);
function modal(html, wide) {
  NEEDSET = null;
  if (UI.pushSheet) { (UI.sheetStack = UI.sheetStack || []).push(UI.pushSheet); UI.pushSheet = null; }
  else if (!$('#layer .modal:not(.closing)')) UI.sheetStack = [];
  UI.backing = false;
  const back = '<button class="sback" data-act="sheetBack" aria-label="Back">‹ Back</button>';
  if ((UI.sheetStack || []).length) html = html.includes('<div class="sheeth">') ? html.replace('<div class="sheeth">', '<div class="sheeth">' + back) : `<div class="sbackbar">${back}</div>` + html;
  modal0(html, wide);
  // an answer (yes, no, can't) that would sit under the pinned buttons is scrolled into view, so a tap never looks ignored
  requestAnimationFrame(() => {
    const sh = $('#layer .sheet'), v = sh && sh.querySelector('.vban'); if (!v) return;
    const foot = sh.querySelector(':scope > .row.end:last-child, .callfoot'), fr = foot && foot.getBoundingClientRect();
    const limit = (fr && getComputedStyle(foot).position === 'sticky' ? fr.top : sh.getBoundingClientRect().bottom) - 8, r = v.getBoundingClientRect();
    if (r.bottom > limit) sh.scrollTop += r.bottom - limit + 12;
  });
}
function modal0(html, wide) { navMark(); clearTimeout(UI.closeT); const had = !!$('#layer .modal:not(.closing)'); const old = $('#layer .sheet'), oldKey = old && (old.querySelector('h3') || {}).textContent, oldTop = old ? old.scrollTop : 0, oldIn = old ? saveScroll(old) : {}; $('#layer').innerHTML = `<div class="modal" data-act="closeModal"><div class="sheet${wide ? ' wide' : ''}" data-stop="1" role="dialog" aria-modal="true">${html}</div></div>`; if (had) { const m = $('#layer .modal'); if (m) m.classList.add('still'); const sh = $('#layer .sheet'); if (sh && oldKey && (sh.querySelector('h3') || {}).textContent === oldKey) { sh.scrollTop = oldTop; restoreScroll(sh, oldIn); } } }
// Phones: every sheet can always be closed. A close button that stays in view, a swipe down on the sheet, the
// page behind locked so a scroll never drags the wrong layer, and a sheet without its own close gets one.
function sheetReady() {
  const sh = $('#layer .sheet:not([data-ready])'); if (!sh) return;
  sh.dataset.ready = '1';
  if (!sh.querySelector('[data-act=closeModal]')) sh.insertAdjacentHTML('afterbegin', '<button class="x xfloat" data-act="closeModal" aria-label="Close">×</button>');
  let y0 = null, dy = 0;
  sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, {passive: true});
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; else { y0 = null; sh.style.transform = ''; } }, {passive: true});
  sh.addEventListener('touchend', () => { if (y0 != null && dy > 90) closeModal(); else sh.style.transform = ''; y0 = null; dy = 0; });
}
new MutationObserver(() => { document.documentElement.classList.toggle('modal-open', !!$('#layer .modal:not(.closing)')); sheetReady(); }).observe(document.getElementById('layer') || document.body, {childList: true, subtree: true});
const closeModal = () => {
  camStop();
  UI.sheetStack = []; UI.pushSheet = null;
  const m = $('#layer .modal');
  if (!m || reducedMotion()) { $('#layer').innerHTML = ''; return; }
  m.classList.add('closing'); clearTimeout(UI.closeT);
  UI.closeT = setTimeout(() => { const n = $('#layer .modal.closing'); if (n) $('#layer').innerHTML = ''; }, 170);
};
// ---------- motion ----------
function reducedMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
function countUp(el, from, to, dur, fmt) {
  if (reducedMotion() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}
// Cards rise in, bars fill and big numbers count up when you land on a new screen.
function animateEnter() {
  if (reducedMotion()) return;
  const app = $('#app');
  let i = 0;
  for (const el of app.querySelectorAll('.card, .tcard, .hero, .inboxrow, .need')) {
    if (el.parentElement.closest('.card, .tcard')) continue;
    el.style.setProperty('--i', Math.min(i++, 12)); el.classList.add('rise');
  }
  for (const el of app.querySelectorAll('[class$="bar"] > i, .meter > i')) el.classList.add('grow');
  for (const el of app.querySelectorAll('.kpis b')) {
    const m = /^(\d{1,3})(%?)$/.exec(el.textContent.trim());
    if (m && +m[1] > 0) countUp(el, 0, +m[1], 900, v => v + m[2]);
  }
  for (const el of app.querySelectorAll('.count')) el.classList.add('pulse');
}
// After a sim, your games flash by one at a time and the record ticks up. Tap to skip.
function simReel(games, kicker, start, done, brief) {
  const u = G.user;
  const mine = games.filter(g => g.h === u || g.a === u);
  if (!mine.length || (brief && mine.length < 2) || reducedMotion()) { done(); return; }
  let w = start.w, l = start.l, i = 0, finished = false;
  const el = document.createElement('div');
  el.className = 'reel'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="reel-in"><div class="reel-k">${esc(kicker)}</div><div class="reel-rec">${w}-${l}</div><div class="reel-sub">${esc(G.teams[u].name)}</div><div class="reel-combo"></div><div class="reel-grid"></div><div class="reel-skip">Tap to skip</div></div>`;
  document.body.appendChild(el);
  const recEl = el.querySelector('.reel-rec'), sub = el.querySelector('.reel-sub'), grid = el.querySelector('.reel-grid');
  const stepMs = Math.max(110, Math.min(240, 1700 / mine.length));
  const finish = () => {
    if (finished) return; finished = true; clearInterval(tm);
    el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 260);
  };
  let run = start.run || 0;
  const add = () => {
    const g = mine[i++], home = g.h === u, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h;
    const r = us > them ? 'w' : us < them ? 'l' : 't';
    if (r === 'w') w++; else if (r === 'l') l++;
    run = r === 'w' ? run + 1 : 0; const ht = FUN.heat(run);
    sfx(r === 'w' ? 'win' : 'loss', run - 1);
    el.className = `reel heat${ht}`; const cb = el.querySelector('.reel-combo'); cb.innerHTML = run >= 2 ? `${flameIco(ht)}${run} straight${ht ? ` · ${HEAT_WORD[ht]}` : ''}` : '';
    if (run >= 2 && !calm()) { cb.classList.remove('bump'); void cb.offsetWidth; cb.classList.add('bump'); }
    const c = document.createElement('div'); c.className = 'rchip ' + r;
    c.innerHTML = `<b>${r.toUpperCase()}</b><span>${us}-${them}</span><em>${home ? 'vs' : 'at'} ${esc(opp)}${g.wk && !g.po ? ` · Wk ${g.wk}` : ''}</em>`;
    grid.appendChild(c);
    recEl.textContent = `${w}-${l}`; recEl.classList.remove('bump'); void recEl.offsetWidth; recEl.classList.add('bump');
    if (l === 0 && w > 0 && start.seasonL === 0) sub.textContent = 'Still perfect'; else sub.textContent = r === 'w' ? `Beat the ${G.teams[opp].nick}` : `Lost to the ${G.teams[opp].nick}`;
    if (i >= mine.length) { clearInterval(tm); setTimeout(finish, brief ? 450 : 900); }
  };
  const tm = setInterval(add, stepMs);
  const skip = () => { clearInterval(tm); while (i < mine.length) add(); finish(); };
  LIVE.add(skip); const done0 = done; done = () => { LIVE.delete(skip); done0(); };
  el.addEventListener('click', skip);
  setTimeout(() => { if (!finished) { clearInterval(tm); while (i < mine.length) add(); finish(); } }, stepMs * mine.length + 4000);   // never leave the reel on screen
}
// The draft clock moving: each pick made since `from` slides in, then the bar says who is up. Tap to skip.
function pickReel(from, then) {
  const D = G.draft; if (!D) return;
  const made = D.order.slice(from, D.at).filter(o => o.sel);
  if (!made.length) { if (then) then(); return; }
  if (made.length === 1 || reducedMotion()) { if (then) then(); const o = made[made.length - 1]; toast(`#${o.no} ${G.teams[o.owner].nick}: ${o.sel.n}, ${o.sel.pos}`); return; }
  const el = document.createElement('div');
  el.className = 'reel'; el.setAttribute('role', 'status');
  const slot = D.order[D.at];
  el.innerHTML = `<div class="reel-in"><div class="reel-k">${G.season} draft · picks ${made[0].no} to ${made[made.length - 1].no}</div><div class="reel-rec">#${made[0].no}</div><div class="reel-sub">${plu(made.length, 'pick')}</div><div class="pickfeed"></div><div class="reel-skip">Tap to skip</div></div>`;
  document.body.appendChild(el);
  const rec = el.querySelector('.reel-rec'), sub = el.querySelector('.reel-sub'), feed = el.querySelector('.pickfeed');
  let i = 0, done = false;
  const step = Math.max(70, Math.min(260, 2200 / made.length));
  const finish = () => { if (done) return; done = true; clearInterval(tm); el.classList.add('out'); setTimeout(() => { el.remove(); if (then) then(); }, 260); if (slot && !then) toast(slot.owner === G.user ? `You are on the clock at #${slot.no}` : `#${slot.no}: ${G.teams[slot.owner].nick} are up`); };
  const add = () => {
    const o = made[i++];
    rec.textContent = '#' + o.no; sub.textContent = `${G.teams[o.owner].nick} take ${o.sel.n}`;
    const c = document.createElement('div'); c.className = 'pfeed';
    c.innerHTML = `<b>#${o.no}</b>${badge(o.owner, 1)}<span>${esc(o.sel.n)}</span><em>${o.sel.pos}</em>`;
    feed.prepend(c); while (feed.children.length > 6) feed.lastChild.remove();
    if (i >= made.length) { clearInterval(tm); setTimeout(finish, then ? 500 : 900); }
  };
  const tm = setInterval(add, step);
  el.addEventListener('click', () => { while (i < made.length) add(); finish(); });
  setTimeout(() => { if (!done) { while (i < made.length) add(); finish(); } }, step * made.length + 4000);
}
// Watch a game drive by drive: the scoreboard on top, each drive as it ends, quarter by quarter.
// Faster speeds it up; Final score jumps to the end.
// your chance to win the next game, before it is played
function nextOdds() {
  try {
    if (G.phase === 'playoffs') { const m = E.playoffMatchups().find(x => x.a === G.user || x.h === G.user); if (!m) return null; const p = E.homeWinP(m.a, m.h, m.neutral); return m.h === G.user ? p : 1 - p; }
    const nx = E.seasonGames(G.season).find(([w, a, h]) => w > G.week && (a === G.user || h === G.user)); if (!nx) return null;
    return E.matchup(nx[2] === G.user ? nx[1] : nx[2], nx[2] === G.user).p;
  } catch (e) { return null; }
}
function watchGame(g, title, done, pre, call) {
  if (!g || reducedMotion() || (!(g.pl && g.pl.length) && !(g.dl && g.dl.length))) { done(); return; }
  // every play when the game kept them; older saves fall back to drive by drive
  const plays = g.pl && g.pl.length ? g.pl : g.dl.filter(d => d.n > 0 || !/^End of/.test(d.r)).map(d => [d.q, d.c.replace(/^Q\S+ /, ''), d.t, 0, 0, '', `${d.r} · ${d.n} play${d.n === 1 ? '' : 's'}, ${d.y} yds`, /TD|field goal|Safety/.test(d.r) && !/Missed/.test(d.r) ? 'td' : /intercepted|Fumble|downs/i.test(d.r) ? 'to' : '', d.s[0], d.s[1]]);
  const el = document.createElement('div');
  el.className = 'cast'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Play by play');
  const tn = t => esc(G.teams[t].nick), QN = q => q > 4 ? 'OT' : `Q${q}`, DN = ['', '1st', '2nd', '3rd', '4th'];
  const SPEEDS = [['1x', 1700], ['2x', 800], ['4x', 300]];
  const sbn = g.po === 'Super Bowl' ? E.superBowlInfo(G.season) : null;
  el.innerHTML = `<div class="cast-in ${sbn ? 'sbcast' : ''}"><div class="kicker">${sbn ? `${esc(sbn.name)} · ${esc(sbn.venue)}, ${esc(sbn.city.split(',')[0])}` : `${G.season} ${esc(title || 'playoffs')}`}</div>
    <div class="cast-board"><div class="cteam">${badge(g.a)}<b>${tn(g.a)}</b><span class="cs num" id="cs-a">0</span></div><div class="cclock" id="cs-q">Kickoff</div><div class="cteam r"><span class="cs num" id="cs-h">0</span><b>${tn(g.h)}</b>${badge(g.h)}</div></div>
    <div class="cast-sit"><span id="cs-sit">Kickoff</span><div class="cfield" aria-hidden="true"><i id="cs-ball"></i></div>
      <div class="cwp"><span>Win odds</span><i class="xpbar"><i id="cs-wp" style="width:${Math.round((pre == null ? .5 : pre) * 100)}%"></i></i><b class="num" id="cs-wpn">${pct(pre == null ? .5 : pre)}</b></div>${call ? `<div class="ccall">${medIco('target', 'gold')}<span>${esc(call.t)}</span><b class="num" id="cs-call"></b></div>` : ''}</div>
    <div class="cast-feed" id="cs-feed" aria-live="polite"></div>
    <div class="cast-ctl" role="group" aria-label="Speed">
      <button class="cbtn" data-cast="pause" aria-label="Pause">❚❚</button>
      ${SPEEDS.map(([l], k) => `<button class="cbtn sp ${k === 1 ? 'on' : ''}" data-cast="speed" data-k="${k}">${l}</button>`).join('')}
      <button class="cbtn wide" data-cast="score">Next score ›</button>
      <button class="cbtn wide" data-cast="end">Final »</button>
    </div></div>`;
  document.body.appendChild(el);
  const $c = q => el.querySelector(q), feed = $c('#cs-feed');
  let i = 0, speed = SPEEDS[1][1], paused = false, tm = null, finished = false, lastQ = 0, lastT = null, toScore = false, lastS = [0, 0], hypeAt = null;
  // the big plays, big
  const hype = (p, sa, sh) => {
    const kind = p[7], x = p[6], me = g.h === G.user ? sh - lastS[1] : sa - lastS[0], op = g.h === G.user ? sa - lastS[0] : sh - lastS[1], sc = `${G.teams[g.a].nick} ${sa}, ${G.teams[g.h].nick} ${sh}`;
    if (me >= 6) { splash(el, 'Touchdown', sc, 'me'); sfx('td'); buzz([30, 30, 60]); if (!calm()) { const b = $c('.cast-board'); b.classList.remove('quake'); void b.offsetWidth; b.classList.add('quake'); party(36); } }
    else if (op >= 6) { splash(el, 'Touchdown', sc, 'op'); sfx('groan'); }
    else if (me > 0) { splash(el, me === 2 ? 'Safety' : 'Field goal', sc, 'me sm'); sfx('win'); }
    else if (op > 0) sfx('loss');
    else if (kind === 'to') { const mine = p[2] !== G.user, pick = /intercept|picked/i.test(x), fum = /fumble/i.test(x); if (mine) { splash(el, pick ? 'Picked off' : fum ? 'Fumble' : 'Stopped', 'Your ball', 'me sm'); sfx('win'); buzz(30); } else if (pick || fum) { splash(el, pick ? 'Intercepted' : 'Fumble', 'Their ball', 'op sm'); sfx('groan'); } }
  };
  const add = quiet => {
    const p = plays[i++]; if (!p) return;
    const [q, clock, t, dn, tg, sp, x, kind, sa, sh] = p;
    if (q !== lastQ) { lastQ = q; const m = document.createElement('div'); m.className = 'cq'; m.textContent = q > 4 ? 'Overtime' : ['', '1st quarter', '2nd quarter', '3rd quarter', '4th quarter'][q]; feed.append(m); lastT = null; }
    if (t !== lastT) { lastT = t; const m = document.createElement('div'); m.className = 'cdhead' + (t === G.user ? ' me' : ''); m.innerHTML = `${badge(t, 1)}<b>${tn(t)} ball</b>${sp ? `<span class="small muted">from ${esc(sp)}</span>` : ''}`; feed.append(m); }
    const row = document.createElement('div');
    row.className = 'cplay ' + (kind || '');
    row.innerHTML = `<span class="cpsit">${dn ? `${DN[dn]} & ${tg <= 0 ? 'goal' : tg} · ${esc(sp)}` : ''}<span class="cpclk">${QN(q)} ${esc(clock)}</span></span><span class="cptxt">${esc(x)}</span>${kind === 'td' || kind === 'fg' ? `<span class="num cpsc">${esc(g.a)} ${sa}, ${esc(g.h)} ${sh}</span>` : ''}`;
    feed.append(row);
    if (!quiet) feed.scrollTop = feed.scrollHeight;
    $c('#cs-a').textContent = sa; $c('#cs-h').textContent = sh;
    $c('#cs-q').textContent = `${QN(q)} ${clock}`;
    $c('#cs-sit').textContent = dn ? `${G.teams[t].nick} ball · ${DN[dn]} & ${tg <= 0 ? 'goal' : tg} at ${sp}` : `${G.teams[t].nick}`;
    // the ball on a field that runs from the away end zone to the home end zone
    const m = /^(\S+) (\d+)$/.exec(sp || ''), yd = sp === 'midfield' ? 50 : m ? (m[1] === g.a ? +m[2] : 100 - +m[2]) : null;
    { // live odds from the lead, the clock, the ball and who was favored
      const mh = g.h === G.user, d = mh ? sh - sa : sa - sh, [mm, ss] = String(clock).split(':').map(Number), left = q > 4 ? (mm * 60 + ss) * .4 : (4 - q) * 900 + mm * 60 + (ss || 0);
      const own = yd == null || kind === 'td' || kind === 'fg' || kind === 'to' ? 0 : -.5 + (t === g.a ? yd : 100 - yd) * .055, w = FUN.winOdds(d, left, pre, t === G.user ? own : -own);
      const bar = $c('#cs-wp'); bar.style.width = w * 100 + '%'; bar.className = w >= .6 ? 'good' : w <= .4 ? 'bad' : ''; $c('#cs-wpn').textContent = pct(w);
      $c('.cast-in').classList.toggle('redzone', t === G.user && yd != null && (t === g.a ? yd >= 80 : yd <= 20));
      if (call && call.live) $c('#cs-call').textContent = call.live({us: mh ? sh : sa, them: mh ? sa : sh, d});
      if (!quiet || p === hypeAt) hype(p, sa, sh); lastS = [sa, sh];
    }
    if (yd != null) { const b = $c('#cs-ball'); b.style.left = yd + '%'; b.className = t === g.a ? 'a' : 'h'; }
    if (quiet) return;
    if ((kind === 'td' || kind === 'fg') && toScore) toScore = false;
  };
  const step = () => {
    if (finished || paused) return;
    if (i >= plays.length) { finish(); return; }
    add(false);
    const last = plays[i - 1], big = last && (last[7] === 'td' || last[7] === 'to' || last[7] === 'fg');
    tm = setTimeout(step, toScore ? 60 : big ? speed * 1.6 : speed);
  };
  const finish = () => {
    if (finished) return; finished = true; clearTimeout(tm);
    while (i < plays.length) add(true);
    feed.scrollTop = feed.scrollHeight;
    $c('#cs-a').textContent = g.as; $c('#cs-h').textContent = g.hs;
    const won = (g.h === G.user) === (g.hs > g.as);
    $c('#cs-q').textContent = g.ot ? 'Final · OT' : 'Final'; $c('#cs-sit').textContent = `${tn(g.a)} ${g.as}, ${tn(g.h)} ${g.hs}`;
    $c('.cast-ctl').innerHTML = `<div class="cast-final ${won ? 'w' : 'l'}"><b>${won ? 'You win' : g.po ? 'Season over' : 'You lose'}</b><span class="small">${tn(g.a)} ${g.as}, ${tn(g.h)} ${g.hs}</span></div><button class="btn go" data-cast="close">Continue</button>`;
    $c('#cs-wp').style.width = won ? '100%' : '0%'; $c('#cs-wp').className = won ? 'good' : 'bad'; $c('#cs-wpn').textContent = won ? '100%' : '0%'; $c('.cast-in').classList.remove('redzone');
    sfx(won ? 'td' : 'loss'); if (won) { buzz([30, 40, 30]); party(90); } else $$('.confetti').forEach(x => x.remove());
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cast]'); if (!b) return;
    const k = b.dataset.cast;
    if (k === 'pause') { paused = !paused; b.textContent = paused ? '▶' : '❚❚'; b.setAttribute('aria-label', paused ? 'Play' : 'Pause'); b.classList.toggle('on', paused); if (!paused) { clearTimeout(tm); step(); } }
    else if (k === 'speed') { speed = SPEEDS[+b.dataset.k][1]; el.querySelectorAll('.cbtn.sp').forEach(x => x.classList.toggle('on', x === b)); if (paused) { paused = false; const pb = $c('[data-cast=pause]'); pb.textContent = '❚❚'; pb.classList.remove('on'); } clearTimeout(tm); step(); }
    else if (k === 'score') {
      // play on quickly to the next score, then carry on at your speed
      clearTimeout(tm); paused = false; const pb = $c('[data-cast=pause]'); if (pb) { pb.textContent = '❚❚'; pb.classList.remove('on'); }
      while (i < plays.length) { const nx = plays[i]; hypeAt = nx[7] === 'td' || nx[7] === 'fg' ? nx : null; add(true); if (nx[7] === 'td' || nx[7] === 'fg') break; }
      feed.scrollTop = feed.scrollHeight;
      if (i >= plays.length) finish(); else tm = setTimeout(step, speed * 1.6);
    }
    else if (k === 'end') finish();
    else if (k === 'close') { el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 220); }
  });
  tm = setTimeout(step, 600);
  // leaving the app mid-game pauses the broadcast; it waits on the same play when you come back
  const onHide = () => { if (finished || paused) return; paused = true; clearTimeout(tm); const pb = $c('[data-cast=pause]'); if (pb) { pb.textContent = '▶'; pb.setAttribute('aria-label', 'Play'); pb.classList.add('on'); } };
  CAST_HIDE.add(onHide);
  const done1 = done; done = () => { CAST_HIDE.delete(onHide); done1(); };
}
// Runs a sim, then plays the reel, then reports injuries and celebrations.
function simWithReel(kicker, sim, then) {
  const s = G.season, n0 = (G.results[s] || []).length, mark = (G.injLog || []).length, bmark = (G.brkLog || []).length;
  const r0 = E.record(G.user, s), start = {w: r0.w, l: r0.l, seasonL: r0.l, run: winRun(s)}; funOf(); const odds = nextOdds();
  const po = G.phase === 'playoffs';
  if (po) { const pw = poWins(s); start.w = pw; start.l = 0; }
  sim();
  const games = (G.results[s] || []).slice(n0);
  const haul = collect(odds);
  UI.reel = true; persist(); render();
  simReel(games, kicker, start, () => {
    UI.reel = false;
    if (then && then(haul)) return;   // it stopped for you: that sheet says everything below
    if (haul.games) announce(haul, plu(haul.games, 'game') + ' in the books');
    if (UI.celebrate) { UI.celebrate = false; setTimeout(() => { confetti(); buzz([40, 60, 40, 60, 120]); }, 100); }
    if (UI.perfect) { const s = UI.perfect; UI.perfect = null; setTimeout(() => perfectShow(s), 300); return; }
    if (dailyDue()) { if (!UI.perfect && !$('.pfshow')) render(); return; }
    injuryPopup(mark);
    // your own breakouts, the moment they happen
    const nb = (G.brkLog || []).slice(bmark).filter(x => G.players[x.id] && G.players[x.id].tm === G.user);
    if (nb.length) toast(`Breakout: ${nb.map(x => `${G.players[x.id].n} ${x.old} → ${x.now}`).join(', ')}`);
  }, !!then);
}
function poWins(s) { return (G.results[s] || []).filter(g => g.po && ((g.h === G.user && g.hs > g.as) || (g.a === G.user && g.as > g.hs))).length; }

// ---------- career / résumé storage ----------
// Saved to the viewer's private area in the page's database when available, and always mirrored on this device.
const CAREER_KEY = '21-0-career-v1';
const C = {gmName: '', runs: {}, cloud: 'pending', db: null, uid: null, q: Promise.resolve()};
function loadLocalCareer() { try { const o = JSON.parse(localStorage.getItem(CAREER_KEY) || 'null'); if (o) { C.gmName = o.gmName || ''; C.runs = o.runs || {}; } } catch (e) { /* storage unavailable */ } }
function saveLocalCareer() { try { localStorage.setItem(CAREER_KEY, JSON.stringify({gmName: C.gmName, runs: C.runs})); } catch (e) { /* storage unavailable */ } }
function cloudWrite(path, data) {
  if (!C.db) return;
  C.q = C.q.then(() => C.db.doc(path).set(data)).catch(err => { if (err && (err.code === 'invalid_argument' || err.code === 'revoked' || err.code === 'not_granted')) { C.db = null; C.cloud = 'off'; } });
}
// ---------- cloud save ----------
// Inside Claude, your game also lives in your private area of the page's database, so it follows you to any device.
// A save is gzipped and split into parts under 256 KB; the index document is written last, so a half-written save is never loaded.
const PART = 180000;
const CLOUD = {t: null};
async function packSave(str) {
  const gz = new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin = ''; for (let i = 0; i < gz.length; i += 0x8000) bin += String.fromCharCode.apply(null, gz.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function unpackSave(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
function cloudSave(packed) {
  if (!C.db || !G || isSide(G) || typeof CompressionStream === 'undefined') return;
  clearTimeout(CLOUD.t);
  CLOUD.t = setTimeout(async () => {
    try {
      const b64 = packed || await packSave(E.save()), n = Math.ceil(b64.length / PART), base = `data/users/${C.uid}/profile`, ver = Date.now();
      for (let i = 0; i < n; i++) cloudWrite(`${base}/save/${i}`, {ver, part: b64.slice(i * PART, (i + 1) * PART)});
      cloudWrite(`${base}/savemeta/latest`, {ver, parts: n, team: G.user, season: G.season, updatedAt: ver});
    } catch (e) { /* the device save still has it */ }
  }, 4000);
}
function cloudClear() { if (C.db) cloudWrite(`data/users/${C.uid}/profile/savemeta/latest`, {ver: Date.now(), cleared: true}); }
// On open: if your account has a newer game than this device, pick it up
async function cloudResume(db, uid) {
  if (typeof DecompressionStream === 'undefined') return;
  const base = `data/users/${uid}/profile`, meta = await db.doc(`${base}/savemeta/latest`).get();
  if (!meta.exists) return;
  const m = meta.data();
  let localVer = 0; try { localVer = +(localStorage.getItem(SAVE_KEY + '-ver') || 0); } catch (e) { /* storage unavailable */ }
  if (m.cleared || !m.parts || m.ver <= localVer) return;
  const parts = await Promise.all(Array.from({length: m.parts}, (_, i) => db.doc(`${base}/save/${i}`).get()));
  if (parts.some(d => !d.exists || d.data().ver !== m.ver)) return;
  const str = await unpackSave(parts.map(d => d.data().part).join(''));
  try { localStorage.setItem(SAVE_KEY, str); localStorage.setItem(SAVE_KEY + '-ver', String(m.ver)); } catch (e) { return; }
  const b = document.createElement('button'); b.dataset.act = 'resume'; b.hidden = true; document.body.appendChild(b); b.click(); b.remove();
  toast('Picked up your game from your account.');
}
async function connectCareer() {
  const timer = setTimeout(() => { if (C.cloud === 'pending') { C.cloud = 'slow'; if (UI.tab === 'resume') render(); } }, 10000);
  try {
    if (!window.claude || !window.claude.use) throw new Error('no viewer');
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const uid = user ? await user.id() : null;
    if (!db || !uid) throw new Error('no store');
    const base = `data/users/${uid}/profile`;
    const [ps, rs] = await Promise.all([db.doc(base).get(), db.doc(base).collection('runs').get()]);
    C.db = db; C.uid = uid;
    cloudResume(db, uid).catch(() => { /* the device save still works */ });
    const remote = {};
    rs.docs.forEach(d => { remote[d.id] = JSON.parse(JSON.stringify(d.data())); });
    const pd = ps.exists ? ps.data() : null;
    if (pd && pd.gmName) C.gmName = String(pd.gmName);
    else if (C.gmName) cloudWrite(base, {gmName: C.gmName, updatedAt: Date.now()});
    for (const id in C.runs) if (!remote[id] || (C.runs[id].updatedAt || 0) > (remote[id].updatedAt || 0)) cloudWrite(`${base}/runs/${id}`, C.runs[id]);
    for (const id in remote) if (!C.runs[id] || (remote[id].updatedAt || 0) >= (C.runs[id].updatedAt || 0)) C.runs[id] = remote[id];
    C.cloud = 'on';
    subscribeLeaderboard();
    if (careerList().some(r => r.done)) postLeaderboard();
    saveLocalCareer();
  } catch (e) {
    C.cloud = 'off';
  } finally {
    clearTimeout(timer);
    if (UI.tab === 'resume' || !G) render();
  }
}
function recordRun(final) {
  if (!G || !G.user) return;
  if (!G.startedAt) G.startedAt = Date.now();
  const id = 'run-' + G.startedAt;
  const prev = C.runs[id] || {};
  const seasons = Object.assign({}, prev.seasons || {});
  for (const s of Object.keys(G.playoffs || {}).map(Number)) {
    const P = G.playoffs[s];
    if (!P || !P.champ) continue;
    const f = E.userFinish(s), gm = E.goalMet(s);
    seasons[s] = {pts: (E.seasonPoints(s) || {}).total || 0, w: f.w, l: f.l, rw: f.rw, rl: f.rl, label: f.label, champ: P.champ === G.user, perfect: !!f.perfect, po: f.label !== 'Missed playoffs', sb: P.champ === G.user || f.label === 'Lost in the Super Bowl', goal: gm ? gm.goal : '', met: gm ? !!gm.met : null};
  }
  const run = Object.assign({}, prev, {pts: Object.values(seasons).reduce((t, x) => t + (x.pts || 0), 0), tries: G.tryN || null, team: G.user, startedAt: G.startedAt, updatedAt: Date.now(), startOvr: G.start ? G.start.ovr : G.startOvr, startRank: G.startRank || prev.startRank || null, seasons, trades: G.trades.length, goals: Object.values(G.goalsHit || {}).reduce((a, b) => a + b, 0), mode: G.mode || 'standard', fired: G.fired || null, extended: (G.extended || []).length});
  if (final) {
    const R = E.rebuildReport();
    Object.assign(run, {done: true, score: R.score, grade: R.grade, style: R.style.name, endOvr: R.now.ovr});
  }
  C.runs[id] = run;
  saveLocalCareer();
  if (final) postLeaderboard();
  if (C.db) cloudWrite(`data/users/${C.uid}/profile/runs/${id}`, run);
}

// ---------- leaderboard ----------
// Each viewer owns one row (leaderboard/<their id>): their GM name and best finished runs. Everyone with access reads it.
function postLeaderboard() {
  if (!C.db || !C.uid) return;
  const done = careerList().filter(r => r.done).sort((a, b) => b.score - a.score);
  if (!done.length) return;
  const T = careerTotals();
  const runs = done.slice(0, 5).map(r => ({team: r.team, score: r.score, grade: r.grade, mode: r.mode || 'standard', s26: r.seasons && r.seasons[2026] ? `${r.seasons[2026].w}-${r.seasons[2026].l}` : '', s27: r.seasons && r.seasons[2027] ? `${r.seasons[2027].w}-${r.seasons[2027].l}` : '', titles: Object.values(r.seasons || {}).filter(x => x.champ).length, perfect: Object.values(r.seasons || {}).some(x => x.perfect)}));
  const mineLb = (C.lb || []).find(x => x.id === C.uid) || {};
  cloudWrite(`leaderboard/${C.uid}`, Object.assign({gmName: (C.gmName || '').slice(0, 40), best: done[0].score, titles: T.titles.length, perfect: T.perfect.length, runs, updatedAt: Date.now()}, mineLb.weekly ? {weekly: mineLb.weekly} : {}, mineLb.daily ? {daily: mineLb.daily} : {}));
}
function subscribeLeaderboard() {
  if (!C.db || C.lbUnsub) return;
  try {
    C.lbUnsub = C.db.collection('leaderboard').onSnapshot(snap => {
      C.lb = snap.docs.map(d => Object.assign({id: d.id}, JSON.parse(JSON.stringify(d.data()))));
      if (UI.tab === 'resume') render();
    }, () => { C.lbErr = true; if (UI.tab === 'resume') render(); });
  } catch (e) { C.lbErr = true; }
}
function leaderboardCard() {
  if (!window.claude) return '';
  const rows = (C.lb || []).filter(x => x.runs && x.runs.length).sort((a, b) => (b.titles - a.titles) || (b.best - a.best)).slice(0, 25);
  const head = `<div class="cardh"><h3>Leaderboard</h3><span class="small muted">Ranked by titles, then best rebuild score</span></div>`;
  if (C.cloud !== 'on') return `<div class="card" style="margin-top:14px">${head}<p class="muted">${C.cloud === 'pending' ? 'Loading the leaderboard.' : 'The leaderboard needs you signed in to claude.ai with access to save. Your résumé is still saved on this device.'}</p></div>`;
  return `<div class="card" style="margin-top:14px">${head}${rows.length ? `<div class="tw"><table class="tbl"><thead><tr><th>#</th><th>GM</th><th>Titles</th><th>Best run</th><th>Score</th></tr></thead><tbody>${rows.map((x, i) => { const r = x.runs[0]; return `<tr class="${x.id === C.uid ? 'me' : ''}"><td class="num">${i + 1}</td><td><b>${esc(x.gmName || 'Anonymous GM')}</b>${x.id === C.uid ? ' <span class="tag gold">You</span>' : ''}</td><td class="num">${x.titles || 0}${x.perfect ? ' <span class="tag good">21-0</span>' : ''}</td><td><div class="row nowrap">${DATA.teams[r.team] ? badge(r.team, 1) : ''} ${DATA.teams[r.team] ? esc(DATA.teams[r.team].nick) : ''} <span class="small muted">${esc(r.s26)} · ${esc(r.s27)}</span> ${modeTag(r.mode)}</div></td><td><span class="tag ${gclass(r.grade)}">${esc(r.grade)}</span> <span class="num">${r.score}</span></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Nobody has finished a run yet. Finish both seasons to post yours.</p>'}
    <p class="small muted">Your GM name and best runs show here to anyone you share this game with.</p></div>`;
}

// ---------- help ----------
// Every screen says one line. The rest lives behind the ? button, so the depth is there when you want it.
const HELP = {
  run: ['How a run works', [
    ['Goal', 'Go 21-0: win all 17 regular-season games, then 4 playoff games.'],
    ['1 · Week 1 of 2026', 'Make trades before kickoff if you want, then Weeks 1 to 8 play out.'],
    ['2 · Week 9 trade deadline', 'Your one chance to trade in 2026. Take an offer from your inbox or build your own deal.'],
    ['3 · 2027 offseason', 'This is where you build the team: re-sign, free agency, the draft, training camp, then the final roster.'],
    ['4 · 2027 season', 'One more trade deadline, then one more shot at 21-0.'],
    ['The gold Next button', 'It always does the next step. On a computer, N does the same.']]],
  pre: ['Before the deadline', [
    ['What happens now', 'Trades are open until kickoff. The next window opens after Week 9.'],
    ['Play', 'Plays week after week and stops when something needs you: an injury, a losing streak, a national TV game or the trade deadline. You choose which.'],
    ['Just this week', 'Plays one game and shows how it went. You can also watch it live, or skip straight ahead.'],
    ['Team needs', 'Letter grades rank each position against the league. F and D spots are what to buy at the deadline.'],
    ['Outlook', 'Projected wins and odds come from hundreds of simulated seasons with the current rosters.']]],
  deadline: ['Trades', [
    ['Offers', 'Teams send offers. Every one on the table would go through as is. Ask for offers to hear from more teams.'],
    ['Trade block', 'Put players on your block and the teams that need them make offers right under them. Take one, edit it, or start a bidding war.'],
    ['Upgrade a position', 'Tap a weak spot for the best players you could trade for or sign there.'],
    ['Call a team directly', 'Opens the deal builder with one team. If it says they would take a deal, they do.'],
    ['Make the call', 'Every deal is a phone call. Their GM starts above fair value and comes down as you talk. Every answer comes with their reasons, and the bar at the top shows your offer against what they need. Lowballs and bluffs that miss cost patience.'],

    ['Picks', 'Seven rounds, like the real draft. Late picks are how role players change teams.'],
    ['Wins', 'Every trade shows what it is worth in wins a season for your team.']]],
  playoffs: ['Playoffs', [['How it works', 'Eight teams per conference, no byes. Win four in a row for the title. No moves during the playoffs.']]],
  progress: ['Progression', [['Ratings changed', 'Young players with upside grew, older players declined, and a big season can lift a rating more than one bad year can sink it.']]],
  resign: ['Re-signing', [
    ['Your plan', 'Your staff switches on the players worth keeping. Change anyone, then one tap signs them all at their asking price.'],
    ['Negotiate', 'Tap a player and offer less. He can counter or walk, and his patience runs out after a few tries.'],
    ['Everyone else', 'Anyone switched off leaves for free agency when you move on.']]],
  fa: ['Free agency', [
    ['Your shortlist', 'One upgrade for each need, inside your cap space. Switch any off or swap him. One tap makes every offer and ends the wave.'],
    ['Sign', 'Anyone on the market below: pay his ask and he signs on the spot.'],
    ['Offer less', 'Tap a player. He answers right away: yes, a counter you can accept, or no. Three misses and he stops talking until the next wave.'],
    ['Waves', 'When a wave ends, other teams sign players. You hear about anyone you talked to who went elsewhere.'],
    ['Prices', 'Asking prices drop about 12% each wave, but the best players go fast.']]],
  draft: ['The draft', [
    ['On the clock', 'The bar up top shows who is picking and how far away your next pick is. The strip below it shows the picks just made and the ones coming up.'],
    ['Big board', 'Seven rounds. 2027 is the real class at the top. Scouts give a range, and the real rating shows the moment a player is drafted.'],
    ['Draft order', 'Every pick, round by round, with who took whom. Gold rows are yours.'],
    ['Trades', 'Teams call to trade up into your pick. You can also trade up yourself.'],
    ['Auto', 'Auto-draft picks the best fit for your needs, handy for the late rounds.'],
    ['Next year', 'League › More shows the next class long before draft day.']]],
  cutdown: ['Camp and final roster', [
    ['Rookies', 'Turn over each rookie to see his real rating.'],
    ['Goal', 'Get to 53 players and under the cap.'],
    ['Suggested cuts', 'Backups with the least value for their pay. They are released when you start the season. Open the list to change it.'],
    ['Open spots', 'Fill them with minimum-salary free agents, or they fill on their own when the season starts.']]],
};
function helpKey() {
  if (!G) return 'run';
  if (UI.tab === 'trade') return 'deadline';
  if (G.phase === 'offseason') return G.step;
  if (G.phase === 'deadline') return 'deadline';
  if (G.phase === 'playoffs') return 'playoffs';
  if (G.phase === 'preseason' || G.phase === 'season') return 'pre';
  return 'run';
}
function helpSheet(k) {
  k = HELP[k] ? k : 'run';
  const [title, rows] = HELP[k];
  modal(`<div class="sheeth"><div><div class="kicker">How it works</div><h3>${title}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="helplist">${rows.map(([h, t]) => `<div class="helprow"><b>${h}</b><span>${t}</span></div>`).join('')}</div>
    <p class="small muted soundline">Sound effects are ${SND.on ? 'on' : 'off'}. <button class="linkbtn" data-act="sound">Turn ${SND.on ? 'off' : 'on'}</button></p>
    <div class="row helpfoot">${G ? '<button class="btn ghost dangertxt" data-act="switchTeam">New team</button>' : ''}${k !== 'run' ? '<button class="btn ghost" data-act="help" data-k="run">How a run works</button>' : G ? '<button class="btn ghost" data-act="guide">Show me around</button>' : ''}<button class="btn go" data-act="closeModal">Got it</button></div>`, true);
}
// ---------- first-time guide ----------
// Four stops, one thing lit up at a time: the goal, the button that moves the season, trades, and your roster.
const GUIDE = [
  {sel: ['.kpistrip'], k: 'Your job', t: 'Win, and keep the owner happy', b: 'These are your odds this season. The owner sets a goal, and you get three season goals of your own on top.'},
  {sel: ['#hdr .sidenext', '#bnav .bnext'], k: 'Moving forward', t: 'This button plays the season', b: 'It always does the next thing: play on until something needs you, sign your shortlist, start the next season. Nothing happens until you press it.'},
  {sel: ['#hdr nav.tabs [data-tab=trade]', '#bnav [data-tab=trade]'], k: 'Making moves', t: 'Trades are where you win', b: 'Teams send offers, and you can call any GM. Every offer shows what it does to your wins this season.'},
  {sel: ['#hdr nav.tabs [data-tab=roster]', '#bnav [data-tab=roster]'], k: 'Your team', t: 'Check your roster', b: 'Your lineup, your biggest needs, and every player\'s rating with the reasons behind it. Then press play.'},
];
function guideTarget(i) {
  for (const q of GUIDE[i].sel) { const el = document.querySelector(q); if (el) { const r = el.getBoundingClientRect(); if (r.width && r.height) return r; } }
  return null;
}
function showGuide(i) {
  UI.guide = i;
  let g = $('#guide');
  if (i == null || i >= GUIDE.length) { if (g) g.remove(); UI.guide = null; return; }
  if (!g) { g = document.createElement('div'); g.id = 'guide'; document.body.appendChild(g); }
  const r = guideTarget(i), S = GUIDE[i], pad = 6;
  if (r && (r.top < 0 || r.bottom > innerHeight)) { pageTo(Math.max(0, pageY() + r.top - 120)); return setTimeout(() => showGuide(i), 60); }
  const spot = r ? `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px` : 'left:50%;top:50%;width:0;height:0';
  const W = Math.min(340, innerWidth - 32), below = r && r.bottom + 220 < innerHeight;
  let left = r ? Math.min(Math.max(16, r.left), innerWidth - W - 16) : (innerWidth - W) / 2;
  let top = r ? (below ? r.bottom + 16 : Math.max(16, r.top - 16 - 210)) : innerHeight / 2 - 110;
  if (r && r.right + W + 32 < innerWidth && r.height > 120) { left = r.right + 20; top = Math.max(16, Math.min(r.top, innerHeight - 240)); }   // a tall target: put the tip beside it
  if (r && r.left < 260 && r.width < 260 && innerWidth >= 1100) { left = r.right + 20; top = Math.max(16, Math.min(r.top - 20, innerHeight - 240)); }      // sidebar items: tip to the right
  g.innerHTML = `<div class="gspot" style="${spot}"></div><div class="gtip" role="dialog" aria-label="${esc(S.t)}" style="left:${left}px;top:${top}px">
    <div class="kicker">${esc(S.k)} · ${i + 1} of ${GUIDE.length}</div><h3>${esc(S.t)}</h3><p>${esc(S.b)}</p>
    <div class="gfoot"><span class="gdots">${GUIDE.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><span class="row nowrap"><button class="btn ghost sm" data-act="guideSkip">Skip</button><button class="btn go sm" data-act="guideNext">${i === GUIDE.length - 1 ? 'Let\'s go' : 'Next'}</button></span></div></div>`;
}
addEventListener('resize', () => { if (UI.guide != null) showGuide(UI.guide); });
const helpBtn = k => `<button class="qhelp" data-act="help" data-k="${k}" aria-label="How this works">?</button>`;

// ---------- sound ----------
// Small synthesized sounds, no files. Off with one tap; the choice is remembered on this device.
const SND = {on: true, ctx: null};
try { SND.on = localStorage.getItem('21-0-sound') !== 'off'; } catch (e) { /* storage unavailable */ }
function audio() {
  if (!SND.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { SND.ctx = new A(); } catch (e) { return null; } }
  if (SND.ctx.state !== 'running' && SND.ctx.state !== 'closed') { try { const r = SND.ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* resumes on the next tap */ } }
  return SND.ctx;
}
function tone(c, f, dur, o = {}) {
  const t = c.currentTime + (o.at || 0), osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
  if (o.slide) osc.frequency.linearRampToValueAtTime(f + o.slide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.vol || .05, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  osc.connect(g); g.connect(c.destination); osc.start(t); osc.stop(t + dur + .02);
}
// a short crowd swell: filtered noise that rises and falls
function roar(c, vol, dur) {
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; src.buffer = b; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .6;
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * .25); g.gain.exponentialRampToValueAtTime(.0001, t + dur); src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
}
function sfx(name, n) {
  if (!SND.on || document.hidden) return;
  const c = audio(); if (!c) return;
  const play = {
    tap: () => tone(c, 520, .06, {type: 'triangle', vol: .025}),
    win: () => { const k = Math.pow(2, Math.min(12, n || 0) / 12); tone(c, 660 * k, .09, {type: 'triangle', vol: .04}); tone(c, 880 * k, .12, {type: 'triangle', vol: .04, at: .06}); },
    medal: () => { const k = Math.pow(2, Math.min(12, (n || 0) * 2) / 12); tone(c, 988 * k, .08, {type: 'triangle', vol: .035}); tone(c, 1319 * k, .22, {type: 'triangle', vol: .035, at: .07}); },
    big: () => [659, 784, 988, 1319].forEach((f, i) => tone(c, f, .24, {type: 'triangle', vol: .04, at: i * .06})),
    level: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(c, f, .3, {type: 'triangle', vol: .045, at: i * .08})); tone(c, 1568, .7, {vol: .03, at: .42}); roar(c, .04, 1.4); },
    lock: () => { tone(c, 440, .05, {type: 'square', vol: .02}); tone(c, 880, .1, {type: 'triangle', vol: .035, at: .05}); },
    td: () => { roar(c, .07, 1.5); [523, 659, 784].forEach((f, i) => tone(c, f, .16, {type: 'triangle', vol: .04, at: i * .07})); },
    groan: () => { tone(c, 220, .35, {type: 'sawtooth', vol: .02, slide: -90}); },
    loss: () => tone(c, 200, .22, {type: 'sawtooth', vol: .025, slide: -70}),
    deal: () => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, .18, {type: 'triangle', vol: .045, at: i * .07})),
    bad: () => { tone(c, 233, .16, {type: 'square', vol: .02}); tone(c, 175, .24, {type: 'square', vol: .02, at: .13}); },
    stamp: () => { tone(c, 110, .14, {type: 'square', vol: .05}); tone(c, 880, .08, {type: 'triangle', vol: .03, at: .02}); },
    tick: () => tone(c, 1400, .025, {type: 'triangle', vol: .012}),
    champ: () => { [523, 659, 784].forEach((f, i) => tone(c, f, .22, {type: 'triangle', vol: .05, at: i * .14})); [1047, 1319, 1568].forEach(f => tone(c, f, .9, {type: 'triangle', vol: .035, at: .45})); },
  }[name];
  if (play) try { play(); } catch (e) { /* audio is optional */ }
}

// ---------- the reward layer: XP, medals, called shots, streak heat ----------
// The rules are in fun.js. None of it reaches the engine, so it can never change a game or a challenge score.
const XP_KEY = '21-0-xp', FX = {on: true};
try { FX.on = localStorage.getItem('21-0-fx') !== 'off'; } catch (e) { /* storage unavailable */ }
const calm = () => !FX.on || reducedMotion();
let XP = {xp: 0, m: {}, style: 'classic', hits: 0};
const lvl = () => FUN.level(XP.xp);
function xpSave() { try { localStorage.setItem(XP_KEY, JSON.stringify(XP)); } catch (e) { /* storage unavailable */ } }
function xpLoad() {
  let o = null; try { o = JSON.parse(localStorage.getItem(XP_KEY) || 'null'); } catch (e) { /* unreadable: start fresh */ }
  if (o && typeof o === 'object') {
    const n = v => Math.max(0, Math.min(1e9, Math.floor(+v) || 0));
    XP = {xp: n(o.xp), m: Object.fromEntries(FUN.MEDALS.map(m => [m.id, n((o.m || {})[m.id])]).filter(x => x[1])), style: FUN.PARTY.some(p => p[0] === o.style) ? o.style : 'classic', hits: n(o.hits)};
    return;
  }
  // players from before levels start with credit for the seasons already on their résumé
  const T = careerTotals(); if (!T.seasons.length) return;
  XP.xp = T.w * 20 + T.po * 25 + T.titles.length * 200;
  if (T.w) XP.m.firstwin = 1; if (T.titles.length) XP.m.ring = T.titles.length; if (T.perfect.length) XP.m.perfect = T.perfect.length;
  xpSave();
}
const MED_ICO = {ball: '<ellipse cx="12" cy="12" rx="9" ry="5.6" transform="rotate(-35 12 12)"/><path d="M9 14l6-5M10 11l2 2.4M12.4 9.2l2 2.4"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', flame: '<path d="M12 3c1 4 5 5.5 5 10.500a5 5 0 0 1-10 0c0-2.200 1-3.500 2-4.500.3 1.500 1 2.300 1.800 2.500C10.500 8 10.800 5.500 12 3z"/>', shield: '<path d="M12 3l7.500 3v5.500c0 4.700-3 8-7.500 9.500-4.500-1.500-7.500-4.800-7.500-9.500V6z"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', up: '<path d="M4 17l5.500-6 4 3.500L20 7M14.500 7H20v5.500"/>', star: '<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6L3.400 9.800l6-.8z"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.500a2.500 2.500 0 0 0 2.600 4M17 6h2.500a2.500 2.500 0 0 1-2.600 4M12 14v3M8.500 20h7"/>', target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>', swap: '<path d="M4 8h13l-3.500-3.500M20 16H7l3.500 3.500"/>'};
const medIco = (ico, tier) => `<i class="med ${tier || ''}" aria-hidden="true"><svg viewBox="0 0 24 24">${MED_ICO[ico] || MED_ICO.star}</svg></i>`;
const flameIco = h => h ? `<svg class="flame h${h}" viewBox="0 0 24 24" aria-hidden="true">${MED_ICO.flame}</svg>` : '';
const HEAT_WORD = ['', 'Heating up', 'On fire', 'Inferno'];
const winRun = s => { const k = G && E.streak(G.user, s == null ? G.season : s); return k && k.win ? k.n : 0; };

// ---------- what a run has already been paid for ----------
function funOf() {
  if (!G) return null;
  if (!G.fun) {
    // a save from before this: everything already played counts as seen
    const F = G.fun = {n: {}, g: {}, s: {}, st: [], rev: {}};
    for (const s of Object.keys(G.results || {})) F.n[s] = userGames(s).length;
    F.g[G.season] = E.goalStatus(G.season).filter(x => x.done).map(x => x.k);
    if (F.n[G.season] && G.daily) F.st = liveStars().map((x, i) => x.done ? i : -1).filter(i => i >= 0);
  }
  return G.fun;
}
const seasonFun = s => { const F = funOf(); return F.s[s] = F.s[s] || {xp: 0, m: {}}; };
const gameNo = g => g.po ? 'p' + E.ROUND_NAMES.indexOf(g.po) : 'w' + g.wk;
// the game a called shot would be for, or null when there is none left
function shotKey() {
  if (!G) return null;
  if (G.phase === 'playoffs') { const P = G.playoffs[G.season]; return P && !P.champ && !Object.prototype.hasOwnProperty.call(P.elim, G.user) ? `${G.season}-p${P.round}` : null; }
  if (!['preseason', 'season', 'deadline'].includes(G.phase)) return null;
  const nx = E.seasonGames(G.season).find(([w, a, h]) => w > G.week && (a === G.user || h === G.user));
  return nx ? `${G.season}-w${nx[0]}` : null;
}
function shotCard(cls) {
  const key = shotKey(); if (!key) return '';
  const F = funOf(), on = F.shot && F.shot.key === key ? F.shot.id : null;
  return `<div class="card shotcard ${cls || ''}" data-cls="${cls || ''}"><div class="cardh"><h3>Call your shot</h3><span class="small muted">${on ? 'Locked in for the next game' : 'Right pays XP. Wrong costs nothing.'}</span></div>
    <div class="shots">${FUN.shotsFor(`${G.seed || G.user}-${key}`).map(s => `<button class="shot ${on === s.id ? 'on' : ''}" data-act="shot" data-k="${s.id}" aria-pressed="${on === s.id}"><span>${s.t}</span><b class="num">+${s.xp} XP</b></button>`).join('')}</div></div>`;
}
function pickShot(id) {
  const key = shotKey(), F = funOf(); if (!key || !FUN.shot(id)) return;
  F.shot = F.shot && F.shot.key === key && F.shot.id === id ? null : {key, id};
  if (F.shot) markFirst('shot');
  sfx(F.shot ? 'lock' : 'tap'); if (F.shot) buzz(15); persist();
  $$('.shotcard').forEach(el => { el.outerHTML = shotCard(el.dataset.cls); });
}
// Pays out every game played since the last look. odds: your chances before the first of them, when known
function collect(odds) {
  const F = funOf(), s = G.season, all = userGames(s), from = F.n[s] || 0, items = [], med = [], pays = {};
  const pay = (t, xp) => { if (!pays[t]) items.push(pays[t] = {t, xp: 0, n: 0}); pays[t].xp += xp; pays[t].n++; };
  const won = g => (g.h === G.user) === (g.hs > g.as);
  let run = 0, shot = null, wins = 0; for (let i = from - 1; i >= 0 && won(all[i]); i--) run++;
  const many = all.length - from > 1;
  for (let i = from; i < all.length; i++) {
    const g = all[i], v = FUN.view(g, G.user, boxLines(g.h === G.user ? g.bh : g.ba)); run = v.win ? run + 1 : 0; wins += v.win ? 1 : 0;
    for (const [t, xp] of FUN.gameXp(v, run)) pay(many ? (/straight/.test(t) ? 'Streaks' : v.po ? t : v.win ? 'Wins' : 'Losses') : t, xp);
    med.push(...FUN.gameMedals(v, i === from ? odds : null, run));
    if (run === 10 && i === 9) med.push('ten0');
    if (g.po === 'Super Bowl' && v.win) { med.push('ring'); if (all.length === 21 && all.every(won)) med.push('perfect'); }
    if (F.shot && F.shot.key === `${s}-${gameNo(g)}`) {
      const S = FUN.shot(F.shot.id), hit = !!(S && S.ok(v)); shot = S && {t: S.t, hit, xp: S.xp};
      XP.hits = hit ? XP.hits + 1 : 0;
      if (hit) { pay('Called shot', S.xp); med.push('shot1'); if (S.xp >= 90) med.push('longshot'); if (XP.hits === 3) med.push('shot3'); }
      F.shot = null;
    }
  }
  const reg = all.filter(g => !g.po); if (from < 17 && reg.length === 17 && reg.every(won)) med.push('reg17');
  F.n[s] = all.length;
  const goals = [], G0 = F.g[s] = F.g[s] || [];
  for (const x of E.goalStatus(s)) if (x.done && !G0.includes(x.k)) { G0.push(x.k); goals.push(x.t); pay('Season goal', 30); }
  const stars = [];
  if (G.daily && !G.kept && all.length) { liveStars().forEach((x, i) => { if (x.done && !F.st.includes(i)) { F.st.push(i); stars.push(x.t); pay('Daily star', 40); } }); if (stars.length && F.st.length === 3) med.push('stars3'); }
  return give(items, med, {shot, goals, stars, games: all.length - from, wins});
}
// Adds it to your level and to the season's haul. Returns what to show
function give(items, med, more) {
  const a = lvl(), got = {};
  for (const id of med) { if (id === 'firstwin' && XP.m[id]) continue; const again = !!XP.m[id], xp = FUN.medalXp(id, again); XP.m[id] = (XP.m[id] || 0) + 1; got[id] = got[id] || {id, xp: 0, n: 0, first: !again}; got[id].xp += xp; got[id].n++; }
  const medals = Object.values(got), xp = items.reduce((t, x) => t + x.xp, 0) + medals.reduce((t, x) => t + x.xp, 0);
  XP.xp += xp; xpSave();
  if (G && !(more && more.side)) { const S = seasonFun(G.season); S.xp += xp; for (const m of medals) S.m[m.id] = (S.m[m.id] || 0) + m.n; persist(); }
  return Object.assign({items, medals, xp, a, b: lvl()}, more);
}
const TIER_N = {legend: 3, gold: 2, silver: 1, bronze: 0};
const byTier = L => L.slice().sort((a, b) => b.first - a.first || TIER_N[FUN.medal(b.id).tier] - TIER_N[FUN.medal(a.id).tier]);

// ---------- showing it ----------
// Banners wait their turn, and wait for a broadcast, a reel or a full-screen moment to finish
const BOOM = {q: [], t: null};
const boomBusy = () => document.hidden || !!$('.cast, .reel, .pfshow');
const stageKey = () => G ? [G.season, G.phase, G.step].join('|') : '';
function boom(x) { x.at = Date.now(); x.st = stageKey(); BOOM.q.push(x); if (!BOOM.t) BOOM.t = setTimeout(boomNext, 350); }
function boomNext() {
  BOOM.t = null; if (!BOOM.q.length) return;
  if (boomBusy()) { BOOM.q.forEach(q => { q.at = Date.now(); }); BOOM.t = setTimeout(boomNext, 400); return; }
  BOOM.q = BOOM.q.filter(q => q.level || (q.st === stageKey() && Date.now() - q.at < 15000)); if (!BOOM.q.length) return;   // old news is dropped
  let x = BOOM.q.shift(); const life = x.level && !calm() ? 2600 : 2000; $$('.boom, .lvlup').forEach(e => e.remove());
  const el = document.createElement('div'); el.setAttribute('role', 'status');
  if (x.level && !calm()) {
    const L = x.level; el.className = 'lvlup';
    el.innerHTML = `<div class="lv-in"><span class="kicker">Level up</span><b class="lv-n num">${L.n}</b><span class="lv-t">${esc(L.title)}</span>${x.unlock ? `<span class="lv-u">Unlocked: ${esc(x.unlock)}</span>` : ''}</div>`;
    sfx('level'); buzz([30, 40, 30, 40, 80]); party(110);
  } else {
    if (x.level) x = {ico: 'star', tier: 'gold', kick: 'Level up', title: `Level ${x.level.n}: ${x.level.title}`, sub: x.unlock ? `Unlocked: ${x.unlock}` : ''};
    el.className = `boom ${x.tier || ''}`;
    el.innerHTML = `${medIco(x.ico, x.tier)}<span class="bm"><span class="kicker">${esc(x.kick)}</span><b>${esc(x.title)}</b>${x.sub ? `<span class="small">${esc(x.sub)}</span>` : ''}</span>${x.xp ? `<b class="num bx">+${x.xp}<em>XP</em></b>` : ''}`;
    sfx(x.tier === 'gold' || x.tier === 'legend' ? 'big' : 'medal'); buzz(20); if (x.tier === 'legend' || (x.tier === 'gold' && x.party)) party(80);
  }
  document.body.appendChild(el); setTimeout(() => el.classList.add('out'), life); setTimeout(() => el.remove(), life + 300);
  if (BOOM.q.length) BOOM.t = setTimeout(boomNext, life + 200);
}
// a tap moves a level-up splash out of the way; it never blocks what is under it
document.addEventListener('pointerdown', () => $$('.lvlup').forEach(e => { e.classList.add('out'); setTimeout(() => e.remove(), 250); }));
function levelBoom(R) {
  if (R.b.n <= R.a.n) return;
  const p = FUN.PARTY.filter(x => x[2] > R.a.n && x[2] <= R.b.n).pop();
  boom({level: R.b, unlock: p ? `${p[1]} celebration` : ''});
}
// after a sim, a trade or a pick: a banner for the total, then the best medals, then the level
function announce(R, title) {
  if (!R) return;
  BOOM.q = BOOM.q.filter(q => q.level || Date.now() - q.at < 3000);
  if (title && R.xp) boom({ico: 'bolt', tier: 'gold', kick: title, title: R.games > 1 ? `You went ${R.wins}-${R.games - R.wins}` : R.items.map(x => x.t).slice(0, 2).join(', ') || 'Medals', xp: R.xp});
  if (R.shot && R.shot.hit) boom({ico: 'target', tier: 'gold', kick: 'Called it', title: R.shot.t, xp: R.shot.xp});
  for (const t of (R.stars || [])) boom({ico: 'star', tier: 'gold', kick: 'Daily star', title: t, xp: 40, party: 1});
  const L = byTier(R.medals).filter(m => m.first || TIER_N[FUN.medal(m.id).tier] >= 2), show = L.slice(0, 2);
  for (const m of show) { const M = FUN.medal(m.id); boom({ico: M.ico, tier: M.tier, kick: m.first ? 'New medal' : `Medal ×${XP.m[m.id]}`, title: M.n, sub: M.d, xp: m.xp, party: m.first}); }
  levelBoom(R); $$('.xpside').forEach(e => { e.outerHTML = xpSide(); });
}
// One game's haul, on the result sheet
function haulCard(R) {
  if (!R) return '';
  const L = byTier(R.medals), S = R.shot;
  return `<div class="haul">${S ? `<div class="shotres ${S.hit ? 'hit' : ''}">${medIco('target', S.hit ? 'gold' : '')}<span><span class="kicker">${S.hit ? 'You called it' : 'Your call missed'}</span><b>${esc(S.t)}</b></span>${S.hit ? `<b class="num">+${S.xp}</b>` : ''}</div>` : ''}
    ${L.length ? `<div class="haulm">${L.map((m, i) => { const M = FUN.medal(m.id); return `<div class="hm ${M.tier}" style="--d:${i}" title="${esc(M.d)}">${medIco(M.ico, M.tier)}<b>${esc(M.n)}</b><span class="small">${m.first ? 'New' : '×' + XP.m[m.id]}</span></div>`; }).join('')}</div>` : ''}
    ${[...(R.goals || []).map(t => ['Season goal done', t]), ...(R.stars || []).map(t => ['Daily star earned', t])].map(([k, t]) => `<div class="shotres hit">${medIco('star', 'gold')}<span><span class="kicker">${k}</span><b>${esc(t)}</b></span></div>`).join('')}
    <button class="haulx" data-act="gmLevel"><span class="hx-l">Level <b class="num" id="hx-lv">${R.a.n}</b></span><i class="xpbar"><i id="hx-bar" style="width:${R.a.pct * 100}%"></i></i><b class="num hx-n">+<span id="hx-n">${R.xp}</span> XP</b></button></div>`;
}
function haulPlay(R) {
  const bar = $('#hx-bar'); if (!R || !bar) return;
  const set = () => { bar.style.width = R.b.pct * 100 + '%'; const n = $('#hx-lv'); if (n) n.textContent = R.b.n; };
  if (calm()) { set(); levelBoom(R); return; }
  countUp($('#hx-n'), 0, R.xp, 900, v => v);
  R.medals.forEach((m, i) => setTimeout(() => { if (bar.isConnected) sfx('medal', i); }, 350 + i * 180));
  setTimeout(() => {
    if (R.b.n === R.a.n) { set(); return; }
    bar.style.width = '100%'; setTimeout(() => { bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth; bar.style.transition = ''; set(); }, 650);
  }, 250);
  if (R.b.n > R.a.n) setTimeout(() => levelBoom(R), 700 + R.medals.length * 180);
}
// how the win moved the season: playoff odds and division place, before and after
const outlook = () => { const dv = E.divisions(), k = G.teams[G.user].div; return {po: UI.proj ? UI.proj.v.po : G.week < 1 ? E.setExpectations(G.season).po : null, place: (dv[k] || []).indexOf(G.user) + 1, div: k}; };
function movedLine(b) {
  if (!b || G.phase === 'seasondone' || G.phase === 'playoffs') return '';
  const po = liveProj(G.season).po, a = outlook(), d = b.po == null ? 0 : Math.round(po * 100) - Math.round(b.po * 100), up = b.place - a.place;
  const mv = (n, unit) => n ? `<em class="${n > 0 ? 'good' : 'bad'}">${n > 0 ? '▲' : '▼'}${Math.abs(n)}${unit}</em>` : '';
  return `<div class="moved"><div><span>Playoff odds</span><b class="num">${pct(po)}</b>${mv(d, '')}<i class="xpbar"><i style="width:${po * 100}%"></i></i></div><div><span>${esc(a.div)}</span><b class="num">${ordinalJ(a.place)}</b>${mv(up, '')}</div></div>`;
}
// the road to 21-0: every game a light, the playoffs in gold
function chaseBar() {
  const s = G.season, L = userGames(s), reg = L.filter(g => !g.po), po = L.filter(g => g.po), won = g => (g.h === G.user) === (g.hs > g.as);
  const w = L.filter(won).length, l = L.length - w, run = winRun(), h = FUN.heat(run), live = G.phase !== 'seasondone', nxt = run >= 8 ? null : run >= 5 ? [8, 'Inferno'] : run >= 3 ? [5, 'On fire'] : [3, 'Heating up'];
  const pip = (g, i, gold) => `<i class="${gold ? 'po ' : ''}${g ? (won(g) ? 'w' : 'l') : live && i === (gold ? po : reg).length && (gold ? G.phase === 'playoffs' && po.every(won) : G.phase !== 'playoffs') ? 'nx' : ''}"></i>`;
  const again = Object.values(G.history || {}).some(x => x && x.finish && x.finish.perfect);   // you have gone 21-0 before
  const txt = !L.length ? `Twenty-one wins to do ${again ? 'it again' : 'what nobody has done'}` : !l && w === 21 ? 'The perfect season. Nobody beat you' : !l && w >= 3 ? `${21 - w} win${21 - w !== 1 ? 's' : ''} from ${again ? 'another perfect season' : 'the first perfect season ever'}` : run >= 3 ? `${run} straight.${nxt ? ` ${nxt[0] - run} more for ${nxt[1]}` : ' Nobody wants to play you'}` : !l ? 'Still perfect' : nxt && live && G.phase !== 'playoffs' ? `Win ${nxt[0] - run} ${run ? 'more' : 'straight'} to heat up` : `${w} win${w !== 1 ? 's' : ''}${live ? ' so far' : ' this season'}`;
  return `<div class="road ${!l && w >= 3 ? 'unbeaten' : ''} heat${h}"><div class="rd-top">${flameIco(h)}<b class="num">${w}-${l}</b><span>${esc(txt)}</span>${h ? `<em>${HEAT_WORD[h]}</em>` : ''}</div>
    <div class="pips" role="img" aria-label="${w} wins and ${l} losses. 17 games, then 4 playoff games">${Array.from({length: 17}, (_, i) => pip(reg[i], i)).join('')}<s></s>${Array.from({length: 4}, (_, i) => pip(po[i], i, 1)).join('')}</div></div>`;
}
const xpSide = () => { const L = lvl(); return `<button class="xpside" data-act="gmLevel" aria-label="Level ${L.n}, ${esc(L.title)}: ${L.into} of ${L.need} XP"><span><b>Level ${L.n}</b> ${esc(L.title)}</span><span class="num">${L.into}/${L.need}</span><i class="xpbar"><i style="width:${L.pct * 100}%"></i></i></button>`; };
function gmStrip() {
  const L = lvl(), n = Object.keys(XP.m).length;
  return `<button class="gmstrip" data-act="gmLevel"><i class="lvring" style="--p:${L.pct * 100}"><b class="num">${L.n}</b></i><span class="gs-m"><b>${esc(L.title)}</b><i class="xpbar"><i style="width:${L.pct * 100}%"></i></i></span><span class="small muted num">${L.need - L.into} XP to go</span><span class="gs-n">${medIco('star', 'gold')}<b class="num">${n}</b></span></button>`;
}
const medalCase = () => `<div class="medcase">${FUN.MEDALS.map(M => { const n = XP.m[M.id] || 0; return `<div class="mc ${n ? 'on ' + M.tier : ''}">${medIco(M.ico, n ? M.tier : '')}<b>${esc(M.n)}${n > 1 ? ` <em class="num">×${n}</em>` : ''}</b><span class="small muted">${esc(M.d)}</span></div>`; }).join('')}</div>`;
function gmSheetLevel() {
  const L = lvl(), nx = FUN.nextUnlock(L.n), n = Object.keys(XP.m).length;
  modal(`<div class="sheeth"><div><div class="kicker">${XP.xp.toLocaleString()} XP all time</div><h3>Level ${L.n}: ${esc(L.title)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="lvhead"><i class="lvring big" style="--p:${L.pct * 100}"><b class="num">${L.n}</b></i><div><b class="num">${L.need - L.into} XP</b> to level ${L.n + 1}${nx ? `<span class="small muted">Level ${nx.n} unlocks ${esc(nx.what)}</span>` : ''}<span class="small muted">Win, call shots and earn medals. Levels are for show: they never change a game.</span></div></div>
    <h4 class="sub">Your celebration</h4><div class="parties">${FUN.PARTY.map(([k, t, at]) => `<button class="${XP.style === k ? 'on' : ''}" data-act="party" data-k="${k}" ${L.n < at ? 'disabled' : ''}><b>${t}</b><span class="small muted">${L.n < at ? `Level ${at}` : XP.style === k ? 'In use' : 'Tap to use'}</span></button>`).join('')}</div>
    <h4 class="sub">Medals <span class="small muted">${n} of ${FUN.MEDALS.length}</span></h4>${medalCase()}
    <div class="row fxrow"><button class="btn sm" data-act="fx">Effects: ${FX.on ? 'on' : 'off'}</button><button class="btn sm" data-act="soundLv">Sound: ${SND.on ? 'on' : 'off'}</button></div>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// what the season earned, once it is over
function seasonHaul(s) {
  const S = (funOf().s || {})[s]; if (!S || !S.xp) return '';
  const L = Object.entries(S.m).map(([id, n]) => ({id, n, first: false})).filter(x => FUN.medal(x.id));
  return `<div class="card"><div class="cardh"><h3>Your haul</h3><b class="num gold">+${S.xp.toLocaleString()} XP</b></div>${L.length ? `<div class="haulm">${byTier(L).map(m => { const M = FUN.medal(m.id); return `<div class="hm ${M.tier}" style="--d:0" title="${esc(M.d)}">${medIco(M.ico, M.tier)}<b>${esc(M.n)}</b><span class="small">${m.n > 1 ? '×' + m.n : ''}</span></div>`; }).join('')}</div>` : '<p class="small muted">No medals this time.</p>'}</div>`;
}
// Celebration: a burst in team colors, in the style you picked
function confetti() { sfx('champ'); if (!calm()) party(160); }
function party(n) {
  if (calm()) return;
  const cv = document.createElement('canvas'); cv.className = 'confetti'; cv.setAttribute('aria-hidden', 'true');
  const W = cv.width = innerWidth, H = cv.height = innerHeight; document.body.appendChild(cv);
  const ctx = cv.getContext('2d'), tm = G && G.teams[G.user], st = XP.style, R = Math.random;
  const cols = st === 'cash' ? ['#3fc07f', '#2f9a63', '#8fdcb3'] : st === 'rings' ? ['#f3b52f', '#ffd56a', '#eef2f8'] : ['#f3b52f', '#ffd56a', '#eef2f8', tm ? tm.c1 : '#3fc07f', tm ? tm.c2 : '#ef5b51'];
  const fw = st === 'fireworks', hubs = Array.from({length: 4}, (_, i) => [W * (.2 + .2 * i + R() * .1), H * (.18 + R() * .25), i * 14]);
  const P = Array.from({length: n}, (_, i) => { const h = hubs[i % 4], a = R() * 6.283, v = 2 + R() * 6; return {x: fw ? h[0] : W / 2 + (R() - .5) * W * .4, y: fw ? h[1] : H * .35, vx: fw ? Math.cos(a) * v : (R() - .5) * 14, vy: fw ? Math.sin(a) * v : -R() * 14 - 4, w: fw ? h[2] : 0, r: R() * 6 + (st === 'classic' ? 4 : 6), a: R() * 6, va: (R() - .5) * .3, c: cols[Math.floor(R() * cols.length)]}; });
  const draw = {
    classic: p => ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2),
    balls: p => { ctx.fillStyle = '#9a5a2c'; ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.3, p.r * .8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-p.r * .5, -1, p.r, 2); },
    stars: p => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? p.r * .45 : p.r * 1.1, a = i * Math.PI / 5; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.fill(); },
    cash: p => { ctx.fillRect(-p.r * 1.3, -p.r * .7, p.r * 2.6, p.r * 1.4); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(0, 0, p.r * .4, 0, 7); ctx.fill(); },
    fireworks: p => { ctx.beginPath(); ctx.arc(0, 0, p.r * .32, 0, 7); ctx.fill(); },
    rings: p => { ctx.lineWidth = p.r * .4; ctx.strokeStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * .8, 0, 0, 7); ctx.stroke(); ctx.fillStyle = '#dff3ff'; ctx.fillRect(-p.r * .4, -p.r * 1.3, p.r * .8, p.r * .6); },
  }[st];
  const t0 = performance.now(); let k = 0;
  (function frame(t) {
    ctx.clearRect(0, 0, W, H); k++; ctx.globalAlpha = Math.max(0, Math.min(1, (2600 - (t - t0)) / 500));
    for (const p of P) { if (p.w > k) continue; p.vy += fw ? .06 : .35; p.vx *= fw ? .97 : .99; if (fw) p.vy *= .98; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; draw(p); ctx.restore(); }
    if (t - t0 < 2600) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}
// the word across the field: touchdown, picked off
function splash(root, big, sub, cls) {
  if (calm()) return; root.querySelectorAll('.splash2').forEach(e => e.remove());
  const el = document.createElement('div'); el.className = 'splash2 ' + (cls || ''); el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<b>${esc(big)}</b><span>${esc(sub || '')}</span>`;
  root.appendChild(el); setTimeout(() => el.remove(), 1250);
}

// ---------- header ----------
function phaseLabel() {
  const p = G.phase;
  if (p === 'preseason' || p === 'season') return `${G.season} · Week ${G.week + 1}`;
  if (p === 'deadline') return `${G.season} · Trade deadline`;
  if (p === 'playoffs') return `${G.season} · Playoffs`;
  if (p === 'seasondone') return `${G.season} · Season over`;
  if (p === 'offseason') return `${G.season} offseason · ${({progress: 'Progression', resign: 'Re-sign', fa: 'Free agency', draft: 'Draft', review: 'Offseason review', camp: 'Training camp', cutdown: 'Final roster'})[G.step]}`;
  if (p === 'final') return 'Final results';
  return '';
}
// Trades are open before Week 1, at the Week 9 deadline and all offseason
const noTrades = () => !!(G && G.rules && G.rules.noTrades);
// a challenge's own rule (no trades) ends with the challenge: when you keep the team, or once its seasons are played
function liftRules() { const n = G.vs ? G.vs.n : G.weekly ? WEEKLY_SEASONS : 0; if (G.rules && (!isSide(G) || (n && finishedN() >= n))) delete G.rules; }
function toOffseason() { E.beginOffseason(); G.phase = 'offseason'; liftRules(); }
function tradeOpen() { return G && !noTrades() && (G.phase === 'deadline' || G.phase === 'offseason' || ((G.phase === 'preseason' || G.phase === 'season') && G.week < E.DEADLINE_WEEK)); }
// Weeks until the deadline, in words: "3 weeks left", "Deadline is now", or null once it has passed
function deadlineLine() {
  if (!G || noTrades() || G.phase === 'offseason') return null;
  if (G.phase === 'deadline') return 'Deadline day: last chance to trade until the offseason';
  if ((G.phase === 'preseason' || G.phase === 'season') && G.week < E.DEADLINE_WEEK) { const n = E.DEADLINE_WEEK - G.week; return `Trade deadline after Week ${E.DEADLINE_WEEK} · ${n} week${n !== 1 ? 's' : ''} left`; }
  return null;
}
function deadlineBanner() {
  if (!G || noTrades() || G.phase !== 'deadline') return '';
  const n = (G.offers || []).length;
  return `<button class="dlbanner" data-act="openInbox"><span class="dlclock" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2.5h6"/></svg></span>
    <span class="dlmain"><span class="kicker">Trade deadline</span><b>Last chance to trade this season</b><span class="small">Trades close when you play Week ${E.DEADLINE_WEEK + 1}. They reopen in the offseason. Free agents can still be signed.</span></span>
    <span class="dlgo">${n ? `${n} offer${n !== 1 ? 's' : ''} waiting` : 'Make a trade'} ›</span></button>`;
}
const offerCount = () => tradeOpen() ? ((G.offers || []).filter(o => o.kind !== 'block').length + (G.step === 'draft' ? E.draftOffers().length : 0)) : 0;

const TAB_ICON = {home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', roster: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-6 6.5-6s5.9 2.4 6.5 6"/><circle cx="17" cy="9" r="2.6"/><path d="M15.8 14.2c2.8.1 5 2.2 5.7 5.8"/>',
  trade: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>', league: '<path d="M5 20V10M12 20V4M19 20v-7"/>', resume: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3M8.5 20h7"/>'};
function nextAction() {
  if (!G) return null;
  const P = G.phase, S = G.step;
  // In season the big button always does the same thing: play on until something needs you. One week at a time sits next to it.
  if (P === 'preseason' || P === 'season') { const left = E.DEADLINE_WEEK - G.week;
    return {label: 'Play', act: 'playOn', sub: left > 0 && !noTrades() ? `Week ${G.week + 1} · deadline in ${plu(left, 'week')}` : `Week ${G.week + 1} · ${plu(18 - G.week, 'week')} left`, alt: {label: `Just Week ${G.week + 1}`, act: 'playWeek'}}; }
  if (P === 'deadline') { const n = offerCount(); return {label: 'Play', act: 'playOn', sub: noTrades() ? `${G.season} · ${plu(18 - G.week, 'game')} left` : `Trade deadline${n ? ` · ${n} offer${n !== 1 ? 's' : ''} waiting` : ': trades close when you play'}`, alt: {label: `Just Week ${G.week + 1}`, act: 'playWeek'}}; }
  if (P === 'playoffs') { const R = G.playoffs[G.season]; return {label: `Play the ${E.ROUND_NAMES[R.round]}`, act: 'poNext', sub: `${G.season} playoffs`, alt: {label: 'Skip', act: 'poSkip'}}; }
  if (P === 'seasondone' && G.daily && !G.kept) return Object.assign({label: 'See your daily result', act: 'dayShow', sub: `Daily #${G.daily.no} is over`}, slotMeta('main') ? {alt: {label: `Back to your ${DATA.teams[slotMeta('main').t].nick}`, act: 'backMain'}} : G.fired ? {alt: {label: 'Pick a team', act: 'newgame'}} : {alt: {label: `Keep the ${G.teams[G.user].nick}`, act: 'keepDaily'}});
  if (P === 'seasondone' && G.fired && isSide(G) && slotMeta('main')) return {label: `Back to your ${DATA.teams[slotMeta('main').t].nick}`, act: 'backMain', sub: 'You were fired'};
  if (P === 'seasondone' && G.fired && !needsReport()) return {label: 'Pick a new team', act: 'newgame', sub: 'You were fired'};
  if (P === 'seasondone') return needsReport() ? {label: 'See your report card', act: 'final', sub: `${G.season} is over`} : {label: `Start the ${G.season + 1} offseason`, act: 'offseason', sub: `${G.season} is over`, alt: {label: 'Let my staff run it', act: 'autoOff'}};
  if (P === 'offseason') {
    // a plan button signs people, so it only runs from the screen that shows the plan
    const plan = (label, act, sub, alt) => UI.tab === 'home' ? {label, act, sub, alt} : {label: 'Back to the plan', act: 'tabHome', sub, alt: null};
    if (S === 'progress') return {label: 'Next: re-sign players', act: 'toResign', sub: 'Offseason · step 1 of 5', alt: {label: 'Let my staff run it', act: 'autoOff'}};
    if (S === 'resign') { const n = keepPlan().keep.length; return plan(n ? `Keep ${n}, open free agency` : 'Open free agency', 'keepGo', 'Offseason · step 1 of 5', {label: 'Let my staff run it', act: 'autoOff'}); }
    if (S === 'fa') {
      if ((G.fa.decisions || []).length) return {label: 'Match or let go', act: 'tabHome', sub: `${G.fa.decisions.length} decision${G.fa.decisions.length !== 1 ? 's' : ''} waiting`};
      return G.fa.wave <= 3 ? plan(faGoLabel(), 'faGo', `Free agency · wave ${G.fa.wave} of 3`, {label: 'Skip to the draft', act: 'toDraft'}) : {label: 'Next: the draft', act: 'toDraft', sub: 'Free agency is over'};
    }
    if (S === 'draft') { const D = G.draft, slot = D.order[D.at]; if (!slot) return {label: 'Finish the draft', act: 'finishDraft', sub: 'Draft complete'}; return slot.owner === G.user ? {label: `Make pick #${slot.no}`, act: 'pickSheet', sub: 'You are on the clock', alt: {label: 'Auto', act: 'finishDraft'}} : {label: 'Sim to my pick', act: 'toMyPick', sub: `Pick #${slot.no}`, alt: {label: 'Auto', act: 'finishDraft'}}; }
    if (S === 'review') return {label: 'Next: training camp', act: 'toCamp', sub: 'Your offseason in review'};
    if (S === 'cutdown') return plan(`Start the ${G.season} season`, 'startYear', 'Offseason · step 5 of 5', null);
  }
  if (P === 'final') return G.fired ? {label: 'Run it back', act: 'runback', sub: 'Same team, new run', alt: {label: 'Share', act: 'share', k: 'final'}} : {label: `Keep going: ${G.season + 1}`, act: 'keepGoing', sub: 'Or stop here and run it back', alt: {label: 'Run it back', act: 'runback'}};
  return null;
}
function renderActionBar() {
  const el = $('#abar'); if (!el) return;
  const a = nextAction();
  if (!a) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="abar-txt"><span class="kicker">Next</span><span class="small muted">${esc(a.sub || '')}</span></div>${a.alt ? `<button class="btn" data-act="${a.alt.act}" ${a.alt.k ? `data-k="${a.alt.k}"` : ''}>${esc(a.alt.label)}</button>` : ''}<button class="btn go" data-act="${a.act}">${esc(a.label)}</button>`;
}
function renderBottomNav() {
  renderActionBar();
  const el = $('#bnav'); if (!el) return;
  if (!G) { el.innerHTML = ''; return; }
  const n = offerCount();
  const tab = ([k, l]) => `<button data-tab="${k}" class="${UI.tab === k || (k === 'league' && UI.tab === 'resume') ? 'on' : ''}" aria-current="${UI.tab === k ? 'page' : 'false'}"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON[k]}</svg><span>${l}</span>${k === 'trade' && n ? `<i class="bcount">${n}</i>` : ''}</button>`;
  const a = nextAction();
  const SHORT = {playOn: 'Play', keepGo: 'Keep', faGo: 'Sign', startYear: 'Kick off', toCamp: 'Camp', playWeek: 'Week 1', toDeadline: 'Deadline', simRest: 'Sim rest', poNext: 'Play', offseason: 'Offseason', final: 'Results', toResign: 'Re-sign', toDraft: 'Draft',
    toMyPick: 'My pick', pickSheet: 'Pick', finishDraft: 'Finish', fillRoster: 'Fill roster', runback: 'Run back', keepGoing: 'Keep going', tabHome: 'Go', dayShow: 'Result', backMain: 'Go back', newgame: 'New team'};
  const short = a ? (a.act === 'tabHome' && G.step === 'draft' ? 'Pick' : a.act === 'faGo' ? (faPlan().on.length ? `Sign ${faPlan().on.length}` : 'End wave') : a.act === 'keepGo' && !keepPlan().keep.length ? 'Next' : a.act === 'poNext' ? 'Play' : SHORT[a.act] || 'Next') : '';
  const center = a ? `<button class="bnext" data-act="${a.act}" aria-label="${esc(a.label)}" title="${esc(a.label)}"><span class="bnext-ring"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></span><span>${esc(short)}</span></button>` : '<span class="bnext off"></span>';
  const inb = (G.inbox || []).filter(m => !m.read).length;
  el.innerHTML = tab(['home', 'Home']) + tab(['roster', 'Roster']) + center + tab(['trade', 'Trade']) + `<button data-act="menu" class="${UI.tab === 'league' || UI.tab === 'resume' ? 'on' : ''}" aria-label="Menu: league, inbox, cap and more"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>Menu</span>${inb ? `<i class="bcount">${inb}</i>` : ''}</button>`;
}
// The whole game on one menu: every screen and sheet, grouped, each with what is waiting there right now
const MICO = {fans: '<path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5M13.6 15.2c.7-.5 1.5-.7 2.4-.7 2.7 0 4.9 2.1 5.5 5.5"/>', lineup: '<path d="M4 6h16M4 12h16M4 18h10"/>', needs: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>', coach: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20c.8-4 3.6-6.5 7-6.5s6.2 2.5 7 6.5"/><path d="M15.5 4.5l3-1.5"/>',
  stats: '<path d="M5 20V11M12 20V5M19 20v-7"/>', cap: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>', inbox: '<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  hurt: '<path d="M12 5v14M5 12h14"/>', owner: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', chem: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c.6-3 2.6-5 5-5s4.4 2 5 5M11 19c.6-3 2.6-5 5-5s4.4 2 5 5"/>',
  fa: '<path d="M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3S9.5 10.5 12 11s4.5 1.5 4.5 3.5-2 3-4.5 3-4.5-1.3-4.5-3"/>', trade: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>', find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  stand: '<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h7M10 18h4"/>', scores: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14M7 10v4M16 10h2v4h-2"/>', sched: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  lead: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/>', draft: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>', award: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13l-1.5 8 5-3 5 3-1.5-8"/>', moves: '<path d="M4 7h16M4 12h10M4 17h13"/>',
  news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h6M8 13h6"/>', resume: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3M8.5 20h7"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>', swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>'};
function menuGroups() {
  const cap = G.cap[G.season], pay = E.payroll(G.user), inb = (G.inbox || []).filter(m => !m.read).length, hurt = hurtStarters().length, n = offerCount();
  const dv = E.divisions(), dk = Object.keys(dv).find(x => dv[x].includes(G.user)), place = dk ? dv[dk].indexOf(G.user) + 1 : 0;
  const nx = E.seasonGames(G.season).find(([w, a, h]) => w > G.week && (a === G.user || h === G.user));
  const S = E.staffOf(G.user), fa = midseasonOpen() || G.phase === 'offseason' ? E.faPool().length : 0;
  const seg = (sg, k, tab) => `data-act="seg" data-seg="${sg}" data-k="${k}" data-go="${tab}"`;
  const it = (ico, label, sub, attrs, badgeN, tone) => ({ico, label, sub, attrs, badge: badgeN || 0, tone: tone || ''});
  return [
    ['Your team', [
      it('lineup', 'Lineup & depth chart', `${E.roster(G.user).length} players`, seg('rview', 'lineup', 'roster')),
      it('needs', 'Team needs', (() => { const N = E.teamNeeds().filter(x => x.level === 'High'); return N.length ? `${N.slice(0, 3).map(x => x.pos).join(', ')} need help` : 'No big holes'; })(), seg('rview', 'needs', 'roster')),
      it('coach', 'Coaching staff', S ? `HC ${esc(lastName(S.HC.n || 'Coach'))} · ${S.HC.rat}` : 'Your coaches', E.hireOpen() ? 'data-act="staffSheet"' : seg('rview', 'staff', 'roster')),
      it('stats', 'Player stats', `${G.season} season`, seg('rview', 'stats', 'roster')),
      it('cap', 'Cap & contracts', `${money(cap - pay)} free`, 'data-act="capBook"', 0, pay > cap ? 'bad' : ''),
      it('hurt', 'Injuries', hurt ? `${hurt} starter${hurt !== 1 ? 's' : ''} out` : 'Everyone healthy', 'data-act="injurySheet"', 0, hurt ? 'bad' : ''),
      it('chem', 'Locker room', esc(E.chemLabel(E.chemOf())), 'data-act="chemSheet"'),
    ]],
    ['Front office', [
      it('inbox', 'Inbox', inb ? `${inb} new` : 'All read', 'data-act="inboxSheet"', inb),
      it('trade', 'Trades', n ? `${n} offer${n !== 1 ? 's' : ''} waiting` : tradeOpen() ? 'Open' : 'Closed until the offseason', 'data-tab="trade"', n),
      it('fa', 'Free agents', faSoon() ? 'Opens after re-signing' : fa ? `${fa} available` : 'Closed right now', faNow() ? 'data-tab="home"' : fa ? 'data-act="faSheet"' : 'data-act="noop"'),
      it('owner', 'Owner', esc(shortGoal(E.setExpectations(G.season).goal)), 'data-act="ownerSheet"', 0, G.mandate ? 'bad' : ''),
      it('fans', 'Fans', `${fanNum(E.fansOf().n)} · ${esc(E.fanLabel(E.fansOf().mood))}`, 'data-act="fansSheet"'),
      it('news', 'Around the league', 'Trades and signings', 'data-act="leagueTrades"'),
      it('trade', 'Other GMs', (r => r ? `Rival: ${esc(E.gmName(r))}` : 'Who likes you, who does not')(E.rivalGM()), 'data-act="gmSheet"'),
      it('award', 'Banner wall', 'Titles and retired numbers', 'data-act="bannerWall"'),
      it('award', 'Hall of Fame', (G.retiredNums || []).length ? `${G.retiredNums.length} number${G.retiredNums.length !== 1 ? 's' : ''} retired` : 'Careers worth remembering', 'data-act="hofSheet"'),
    ]],
    ['League', [
      it('stand', 'Standings', place ? `${ordinalJ(place)} in the ${esc(dk)}` : '', seg('league', 'standings', 'league')),
      it('sched', 'Schedule', nx ? `Next: Week ${nx[0]} ${nx[2] === G.user ? 'vs' : 'at'} ${esc(G.teams[nx[2] === G.user ? nx[1] : nx[2]].nick)}` : `${G.season} season`, seg('league', 'schedule', 'league')),
      it('scores', 'Scores', 'Every game, every week', seg('league', 'scores', 'league')),
      it('lead', 'Stat leaders', 'Who is putting up numbers', seg('league', 'leaders', 'league')),
      it('draft', `${E.nextDraftYear()} draft class`, 'The big board', seg('league', 'classview', 'league')),
      it('award', 'Awards', 'MVP and the rest', seg('league', 'awards', 'league')),
      it('moves', 'Your moves', 'Every trade and signing', seg('league', 'moves', 'league')),
    ]],
    ['You', [
      it('award', 'Daily challenge', todayLog() ? 'Played today' : `#${todayD().no} · Ball Knowledge`, `data-act="gz" data-k="${todayLog() ? 'show' : 'daily'}"`, todayLog() ? 0 : 1),
      it('home', 'Main menu', 'Daily, team, Gauntlet', 'data-act="gz" data-k="menu"'),
      it('award', 'Level and medals', `Level ${lvl().n} · ${Object.keys(XP.m).length} of ${FUN.MEDALS.length} medals`, 'data-act="gmLevel"'),
      it('me', 'Your GM profile', 'Name, photo and share card', 'data-act="hiredCard"'),
      it('resume', 'Résumé', 'Career record and trophies', 'data-tab="resume"'),
      it('help', 'How to play', 'The quick tour', 'data-act="guide"'),
      it('swap', 'New team', 'Run a different franchise', 'data-act="switchTeam"'),
    ]],
  ];
}
function menuSheet() {
  modal(`<div class="sheeth"><div><div class="kicker">${esc(G.teams[G.user].name)} · ${esc(phaseLabel())}</div><h3>Menu</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${menuGroups().map(([g, L]) => `<h4 class="sub mgh">${g}</h4><div class="mgrid">${L.map(x => `<button class="mtile ${x.tone}" ${x.attrs}><span class="micon"><svg viewBox="0 0 24 24" aria-hidden="true">${MICO[x.ico]}</svg>${x.badge ? `<i class="bcount">${x.badge}</i>` : ''}</span><b>${x.label}</b>${x.tone === 'bad' || x.badge || /data-act="noop"/.test(x.attrs) || /^(Opens|Closed)/.test(x.sub) ? `<span class="msub">${x.sub}</span>` : ''}</button>`).join('')}</div>`).join('')}`, true);
  const m = $('#layer .sheet, #layer .modal'); if (m) m.classList.add('menusheet');
}
function perfectNow() {
  if (!G || G.phase === 'offseason' || G.phase === 'preseason') return false;
  const f = E.userFinish(G.season);
  return f.w > 0 && f.l === 0;
}
function renderHeader() {
  renderBottomNav();
  document.body.classList.toggle('ingame', !!G);
  try { document.title = G ? `${rec(G.user)} ${G.teams[G.user].nick} · 21-0` : '21-0: Run the Front Office'; } catch (e) { /* title is cosmetic */ }
  if (!G) {
    $('#hdr').innerHTML = `<div class="hbar"><button class="logo" data-act="gz" data-k="menu" aria-label="Main menu">21<span>-</span>0</button><div class="hright">${UI.tab === 'resume' || teamsRun() ? `<button class="btn ghost sm" data-tab="${UI.tab === 'resume' ? 'home' : 'resume'}">${UI.tab === 'resume' ? 'Pick a team' : 'Your résumé'}</button>` : ''}</div></div>`;
    return;
  }
  const tr = E.teamRating(G.user), cap = G.cap[G.season], pay = E.payroll(G.user);
  const rank = E.teamList().map(t => E.teamRating(t).ovr).filter(o => o > tr.ovr).length + 1;
  const n = offerCount();
  const tabs = [['home', 'Home'], ['roster', 'Roster'], ['trade', 'Trade'], ['league', 'League'], ['resume', 'Résumé']];
  const a = nextAction();
  $('#hdr').innerHTML = `<div class="hbar">
    <button class="logo" data-act="gz" data-k="menu" aria-label="Main menu" title="Main menu">21<span>-</span>0</button>
    <button class="hteam" data-act="switchTeam" aria-label="${esc(G.teams[G.user].name)}, ${rec(G.user)}. Switch team" title="Switch team">${badge(G.user)}<div class="hmeta"><b><em class="tfull">${esc(G.teams[G.user].name)}</em><em class="tnick">${esc(G.teams[G.user].nick)}</em>${perfectNow() ? ' <i class="perfect" title="Still unbeaten">Perfect</i>' : ''}</b><span class="hphase">${esc(phaseLabel())}</span><span class="hsub">${G.phase === 'offseason' ? '' : `<b class="num">${rec(G.user)}</b> · `}${esc(phaseLabel().split(' · ').pop())}</span></div><span class="hswitch">Switch<svg class="hswap" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></span></button>
    <div class="hstats">
      <div class="stat strec"><b class="num ${G.phase !== 'offseason' && FUN.heat(winRun()) ? 'hot h' + FUN.heat(winRun()) : ''}">${rec(G.user)}</b><span>${(() => { const k = E.streak(G.user, G.season); return k && G.phase !== 'offseason' ? `<em class="${k.win ? 'good' : 'bad'}">${k.win ? 'W' : 'L'}${k.n}</em> streak` : 'Record'; })()}</span></div>
      <div class="stat"><b class="num ${oc(tr.ovr)}">${tr.ovr}</b><span>OVR · #${rank}</span></div>
      <button class="stat mobcap" data-act="capBook" aria-label="Cap details"><b class="num ${pay > cap ? 'bad' : ''}">${money(cap - pay).replace('.0M', 'M')}</b><span>Cap room</span></button>
    </div>
    <button class="capbox" data-act="capBook" aria-label="Cap details"><div class="caprow"><span>${G.season} cap</span><span class="num"><b>${money(cap - pay)}</b> free</span></div>
      <div class="capbar ${pay > cap ? 'over' : ''}"><i style="width:${Math.min(100, pay / cap * 100)}%"></i></div></button>
    ${xpSide()}
  </div>
  <nav class="tabs" aria-label="Sections">
    ${a ? `<button class="sidenext${UI.tab === 'home' && a.act === 'playOn' ? ' soft' : ''}" data-act="${a.act}" ${a.k ? `data-k="${a.k}"` : ''} title="Shortcut: N"><span class="kicker">${esc(a.sub || 'Next')}</span><b>${esc(a.label)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>` : ''}
    ${tabs.map(([k, l]) => `<button data-tab="${k}" class="${UI.tab === k || (k === 'league' && UI.tab === 'league') ? 'on' : ''} ${k === 'resume' ? 'minor' : ''}" aria-current="${UI.tab === k ? 'page' : 'false'}"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON[k]}</svg><span>${l}</span>${k === 'trade' && n ? ` <span class="count">${n}</span>` : k === 'trade' && tradeOpen() ? ' <span class="dot" aria-label="open"></span>' : ''}</button>`).join('')}
    <div class="sidemenu">${menuGroups().slice(0, 3).map(([g, L]) => `<details class="sgroup" data-fold="sm-${g}" ${foldOpen('sm-' + g) || (g === 'Your team' && (UI.folds || {})['sm-' + g] === undefined ? 'open' : '')}><summary>${g}</summary>${L.map(x => `<button class="slink ${x.tone}" ${x.attrs}><svg viewBox="0 0 24 24" aria-hidden="true">${MICO[x.ico]}</svg><span>${x.label}</span>${x.badge ? `<i class="count">${x.badge}</i>` : ''}</button>`).join('')}</details>`).join('')}</div>
    <span class="tabtools">${a && UI.tab !== 'home' ? `<button class="btn go sm tabnext" data-act="${a.act}" title="Shortcut: N">Next: ${esc(a.label.replace(/^Next: /, ''))}</button>` : ''}<button class="btn ghost sm sidelink" data-act="guide">How to play</button><button class="btn sm sidelink" data-act="switchTeam">New team</button><button class="ibtn2" data-act="help" data-k="${helpKey()}" aria-label="How this works" title="How this works">?</button></span></nav>`;
}

const teamsRun = () => Object.keys(teamCareer()).length;
// ---------- team picker ----------
// A first visit sees the same page with three lines on what the game is. No slides: the first game teaches the rest.
let ONB_SEEN = false;
try { ONB_SEEN = localStorage.getItem('21-0-onboard') === '1'; } catch (e) { /* storage unavailable */ }
// ---------- the daily and weekly challenges ----------
// The rules live in challenges.js. The daily is its own game (gauntlet.js). The weekly is two seasons with as many tries as you like.
const weekKey = CH.weekKey, dayKey = CH.dayKey, weeklyMeta = CH.weeklyMeta, WEEKLY_SEASONS = 2;
const weekLabel = k => `Week of ${new Date(k + 'T00:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})}`;
// the opening rosters, best to worst; worked out once as the page loads, before any game is in the engine
let DAILY_RANK = null;
const weeklyFor = wk => CH.weeklyFor(wk, DAILY_RANK);
// a challenge run that is not your own franchise
const isSide = g => !!(g && !g.kept && (g.daily || g.weekly || g.vs));
const seenOnb = () => { ONB_SEEN = true; try { localStorage.setItem('21-0-onboard', '1'); } catch (e) { /* storage unavailable */ } };
const boardOff = () => `<p class="small muted">${window.claude ? 'The shared leaderboard needs you signed in to claude.ai. ' : ''}Your scores are kept on this device.</p>`;

// ---------- two games at once ----------
// Starting a challenge season puts your franchise aside. Nothing is overwritten.
const SLOT = {main: '21-0-save-main'};
function slotMeta(k) { try { const m = JSON.parse(localStorage.getItem(SLOT[k] + '-meta') || 'null'); return m && DATA.teams[m.t] && localStorage.getItem(SLOT[k]) ? m : null; } catch (e) { return null; } }
function dropSlot(k) { try { localStorage.removeItem(SLOT[k]); localStorage.removeItem(SLOT[k] + '-meta'); } catch (e) { /* storage unavailable */ } }
async function stash(k) {
  const raw = E.save(), meta = {t: G.user, rec: rec(G.user), season: G.season, day: G.daily ? G.daily.day : null};
  let s = raw; try { s = 'gz1:' + await packSave(raw); } catch (e) { /* no compression here: keep it plain */ }
  try { localStorage.setItem(SLOT[k], s); localStorage.setItem(SLOT[k] + '-meta', JSON.stringify(meta)); return true; } catch (e) { dropSlot(k); return false; }
}
async function readSlot(k) { const s = localStorage.getItem(SLOT[k]); return !s ? null : s.startsWith('gz1:') ? unpackSave(s.slice(4)) : s; }
// put the current game where it belongs, then start another one. start() returns the line to show.
async function beginSide(start) {
  if (UI.switching) return; UI.switching = true;
  try {
    if (G && !isSide(G)) { if (!(await stash('main')) && !confirm('There is no room on this device to keep your current game. Replace it?')) return; }
    const first = !ONB_SEEN; closeModal(); forgetSave();
    const msg = await start(); seenOnb();
    if (first && G) G.first = {};
    persist(); render(); toTop(); if (msg) toast(msg);
  } finally { UI.switching = false; }
}
async function backToMain() {
  if (UI.switching) return; UI.switching = true;
  try {
    const str = await readSlot('main'); if (!str) { toast('That game is not on this device any more.'); return; }
    closeModal(); forgetSave(); loadGame(str); persist(); render(); toTop();
    await flushSave(); if (!SAVE.dirty) dropSlot('main');        // only let go of the copy once the game is saved again
  } catch (e) { console.error(e); toast('Could not load that game.'); } finally { UI.switching = false; }
}

// ---------- the main menu, the daily and the Gauntlet ----------
// They have their own screen (#gz), over whatever team you run and never touching it. The rules live in ball.js and gauntlet.js.
const DAILY_KEY = '21-0-daily', RUN_KEY = '21-0-ball', BALL_KEY = '21-0-ball-p', PRAC_KEY = '21-0-gauntlet-p', SUD_KEY = '21-0-sudden', SUDB_KEY = '21-0-sudden-best', PAL_KEY = '21-0-ball-friend';
function dailyLog() { try { return JSON.parse(localStorage.getItem(DAILY_KEY) || '{}') || {}; } catch (e) { return {}; } }
const todayD = () => { const day = dayKey(); return {day, no: BK.dayNo(day)}; };
// the player answers (people.json) come after the rosters, so they never hold up the game
let PEOPLE = null, peopleIn = null;
const getPeople = () => peopleIn || (peopleIn = getJson('people.json').then(p => { BK.bank(DATA, p); PEOPLE = p; }).catch(e => { peopleIn = null; throw e; }));
const todayLog = () => { const r = dailyLog()[dayKey()]; return r && r.g === 8 ? r : null; };      // an older kind of daily does not count as today's
// how many of today's are done, and the ones after the first: only the first one counts for anything
const roundOf = R => R.n || 1, moreOf = r => r && Array.isArray(r.more) ? r.more.filter(Boolean) : [];
const doneToday = () => { const r = todayLog(), S = gzToday(); return Math.min(BK.DAILIES, Math.max(r ? 1 + moreOf(r).length : 0, S ? roundOf(S) - (S.step === 'over' ? 0 : 1) : 0)); };
const starsOf = r => r ? (r.stars == null ? (r.met ? 1 : 0) : r.stars) : 0;
const starRow = (n, cls) => `<span class="stars ${cls || ''}" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
const dayName = (k, o) => new Date(k + 'T00:00:00Z').toLocaleDateString('en-US', Object.assign({timeZone: 'UTC'}, o || {weekday: 'short', month: 'short', day: 'numeric'}));
const clockLeft = () => { const s = Math.max(0, Math.floor((CH.nextDayAt() - Date.now()) / 1000)), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
let CLOCK_DAY = dayKey();
function tickClock() {
  const t = clockLeft(); $$('.dcount').forEach(x => { if (x.textContent !== t) x.textContent = t; });
  // midnight: a new one is up
  if (dayKey() !== CLOCK_DAY && !$('#layer .modal:not(.closing)') && !$('.cast, .reel, .pfshow')) { CLOCK_DAY = dayKey(); if (GZ.view === 'menu') gzDraw(); render(); }
}
// view: null (closed), 'menu' or 'run'. R: the run on screen
const GZ = {view: null, R: null};
function gzSave() { const R = GZ.R; if (!R) return; try { localStorage.setItem(R.qs ? (R.day ? RUN_KEY : BALL_KEY) : R.tw === 'sudden' ? SUD_KEY : PRAC_KEY, JSON.stringify(R)); } catch (e) { /* private mode: it lasts as long as the page */ } }
function gzRead(k, ok) { try { const R = JSON.parse(localStorage.getItem(k) || 'null'); return R && ok(R) ? R : null; } catch (e) { return null; } }
const gzToday = () => gzRead(RUN_KEY, R => R.v === 8 && R.day === dayKey() && Array.isArray(R.qs) && R.qs.length === BK.QS && Array.isArray(R.ans));
const gauntSaved = k => gzRead(k, R => R.v === 1 && R.step !== 'over' && GT.twist(R.tw) && Array.isArray(R.shop) && Array.isArray(R.res) && Array.isArray(R.pool));
// a friend's score from a link, kept for the day it belongs to
const palFor = (no, n = 1) => { const P = BK.unpack(localGet(PAL_KEY)); return P && P.no === no && P.n === n ? P : null; };
const localGet = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
function gzShow(view) {
  GZ.view = view; const el = $('#gz'); if (!el) return;
  el.hidden = !view; for (const s of ['#hdr', '#app', '#bnav']) { const x = $(s); if (x) x.inert = !!view; }
  document.documentElement.classList.toggle('gz-on', !!view);
  if (view) gzDraw(); else { el.innerHTML = ''; GZ.R = null; }
}
function gzDraw() {
  const el = $('#gz'); if (!el || !GZ.view) return;
  el.innerHTML = GZ.view === 'menu' ? mainMenu() : GZ.R && GZ.R.qs ? bkRun() : gzRun(); const m = el.querySelector('.gz-mid'); if (m) m.scrollTop = 0; if (el.querySelector('.bk-stage') && !(GZ.view === 'run' && GZ.fly)) bkScene();
}
const suddenBest = () => { const n = parseInt(localGet(SUDB_KEY), 10); return n > 0 && n <= GT.GAMES ? `${plu(n, 'win', 'wins')} in a row` : ''; };
// The first screen, every time: today's challenge, or your team
function mainMenu() {
  const D = todayD(), mine = todayLog(), half = (R => R && !['intro', 'over'].includes(R.step) ? R : null)(gzToday()), done = doneToday(), pal = palFor(D.no, done + 1), all = done >= BK.DAILIES, tens = BK.DAILIES > 1, n = CH.streak(dailyLog(), D.day), main = slotMeta('main'), side = isSide(G), saved = !G && hasSave(), best = suddenBest();
  const what = !G ? '' : side ? (G.weekly ? 'Weekly challenge' : G.vs ? 'Friend challenge' : 'Challenge season') : 'Your team';
  return `<div class="gz-mid menu"><div class="mm">
    <div class="mm-logo">21<span>-</span>0</div>
    <button class="mm-tile daily" data-act="gz" data-k="${all ? 'show' : 'daily'}">${bkStage('loop')}<span class="kicker">Daily challenge #${D.no}${tens ? ` · ${all ? `all ${done} done` : `${done + 1} of ${BK.DAILIES}`}` : ''}</span><b>Ball Knowledge</b>
      <span class="mm-d">${mine && !half && !pal ? (x => `You scored <b class="num">${+x.score || 0}</b>. ${esc(x.label)}. ${starRow(starsOf(x))}`)(moreOf(mine).pop() || mine) : half ? `You are on question ${Math.min(BK.QS, half.ans.length + 1)} of ${BK.QS}.` : pal ? `A friend scored <b class="num">${pal.score}</b> today. Beat it.` : 'Name seven things. Go rare, go far.'}</span>
      <span class="mm-go">${all ? 'See your answers' : half ? 'Keep going' : done ? 'Play the next one' : 'Play'}</span>
      <span class="small mm-f">${all ? 'More in' : 'Ends in'} <span class="dcount num">${clockLeft()}</span>${n ? ` · ${n} day streak` : ''}</span></button>
    ${G ? `<div class="mm-tile"><span class="kicker">${what}</span><span class="mm-team">${badge(G.user)}<b>${esc(G.teams[G.user].nick)}</b></span><span class="mm-d">${G.phase === 'offseason' ? '' : `${rec(G.user)} · `}${esc(phaseLabel())}</span><button class="mm-go alt" data-act="gz" data-k="close">Continue</button>${side ? '' : `<span class="mm-two"><button data-act="switchTeam">Change team</button><button data-act="switchPick" data-t="${G.user}">Start over</button></span>`}</div>`
      : `<button class="mm-tile" data-act="gz" data-k="${saved && !main ? 'saved' : 'close'}"><span class="kicker">Your team</span><b>Go 21-0</b><span class="mm-d">Take over a team. Trade, sign, draft and play full seasons.</span><span class="mm-go alt">${saved && !main ? 'Resume' : 'Pick a team'}</span></button>`}
    ${main && (side || !G) ? `<button class="mm-tile slim" data-act="gz" data-k="main"><span class="mm-team">${badge(main.t)}<b>Back to your ${esc(DATA.teams[main.t].nick)}</b></span><span class="mm-d num">${esc(main.rec || '')}</span></button>` : ''}
    <button class="mm-tile sudden" data-act="gz" data-k="sudden"><span class="kicker">Play any time</span><b>Sudden Death</b><span class="mm-d">Build a squad and win seven in a row. One loss ends it.${best ? ` Your best: <b class="num">${best}</b>.` : ''}</span><span class="mm-go alt">${gauntSaved(SUD_KEY) ? 'Keep going' : 'Play'}</span></button>
    <button class="mm-tile slim" data-act="gz" data-k="gaunt"><span><b>The Gauntlet</b><span class="small muted">More lives, and a new twist each time.</span></span><span class="mm-d">›</span></button>
  </div></div>`;
}
// the parts every screen of a run shares: a bar on top, the middle, and the one next step at the bottom
const gzPage = (R, mid, foot) => `<div class="gz-top"><button class="gz-x" data-act="gz" data-k="menu">‹ Menu</button><b>${R.tw === 'sudden' ? 'Sudden Death' : 'The Gauntlet'}</b><span class="gz-lives" role="img" aria-label="${plu(R.lives, 'life', 'lives')} left">${'♥'.repeat(Math.max(0, R.lives))}</span></div><div class="gz-mid"><div class="gz-in">${mid}</div></div>${foot ? `<div class="gz-foot"><div class="gz-in">${foot}</div></div>` : ''}`;
const gzBtn = (k, label, off, cls) => `<button class="btn go lg ${cls || ''}" data-act="gz" data-k="${k}" ${off ? 'disabled' : ''}>${label}</button>`;
const gzTwist = R => { const T = GT.twist(R.tw); return `<p class="gz-tw"><b>${esc(T.n)}.</b> ${esc(T.d)}</p>`; };
const gzLadder = R => `<div class="gz-lad" role="img" aria-label="Game ${Math.min(R.g + 1, GT.GAMES)} of ${GT.GAMES}, ${GT.wins(R)} won">${Array.from({length: GT.GAMES}, (_, i) => { const x = R.res[i]; return `<i class="${x ? (x.win ? 'w' : 'l') : i === R.g && R.step !== 'over' ? 'on' : ''}">${x ? (x.win ? 'W' : 'L') : i + 1}</i>`; }).join('')}</div>`;
const KIND_N = {run: 'the run', quick: 'quick passes', deep: 'deep shots'};
const gzMan = (p, pos, extra) => `${face(p, 'sm')}<span class="gz-nm"><b>${esc(p.n)}</b><span class="small muted">${pos}${extra || ''}</span></span><b class="num ${oc(p.ovr)}">${p.ovr}</b>`;
const gzSquad = R => `<div class="gz-squad">${GT.SLOTS.map(([pos], i) => { const p = R.squad[i]; return `<span class="${p ? 'in' : i === R.squad.length ? 'on' : ''}"><em>${pos}</em><b class="num">${p ? p.ovr : '·'}</b></span>`; }).join('')}</div>`;
const gzHelps = pos => { const L = [...GT.KINDS.filter(k => GT.ATK[k].by.includes(pos)).map(k => GT.ATK[k].n), ...GT.KINDS.filter(k => GT.DEF[k].by.includes(pos)).map(k => GT.DEF[k].n)]; return L.map(x => `<b>${x}</b>`).join(' and '); };
// what the week looks like: how many opponents are weak against each attack, and how many live on it
const gzAhead = R => GT.twist(R.tw).fog ? '<p class="small muted">You will not know who is coming until game day.</p>'
  : `<div class="gz-ahead"><span></span><em>Run</em><em>Quick</em><em>Deep</em><span>Teams weak against</span>${GT.KINDS.map(k => `<b class="num">${R.opp.filter(o => o.weak === k).length}</b>`).join('')}<span>Teams that love</span>${GT.KINDS.map(k => `<b class="num">${R.opp.filter(o => o.likes === k).length}</b>`).join('')}</div>`;
function gzRun() {
  const R = GZ.R; if (!R) return mainMenu();
  if (R.step === 'draft') return R.squad.length || R.seen ? gzDraft(R) : gzIntro(R);
  if (R.step === 'ready') return gzPage(R, `<h2>Your squad</h2>${gzTwist(R)}<div class="gz-list">${R.squad.map((p, i) => `<div>${gzMan(p, GT.SLOTS[i][1])}</div>`).join('')}</div>`, `<button class="btn lg" data-act="gz" data-k="undo">Undo last</button>${gzBtn('begin', 'Start game 1')}`);
  if (R.step === 'call') return gzCall(R);
  if (R.step === 'clutch') return gzClutch(R);
  return R.step === 'over' ? gzOver(R) : gzAfter(R);
}
const gzIntro = R => gzPage(R, `<h2>${esc(GT.twist(R.tw).n)}</h2><p class="gz-lead">${esc(GT.twist(R.tw).d)}</p>
  <ol class="gz-how"><li><b>Build a squad</b><span>Eight players, $${R.budget} to spend.</span></li><li><b>Read each opponent</b><span>Pick one attack and one defense. ${GT.twist(R.tw).fresh ? 'Repeating a call costs nothing today.' : `Repeat a call from the last game and it loses ${GT.twist(R.tw).worn ? 20 : 10}.`}</span></li><li><b>Survive seven games</b><span>They get tougher. ${['', 'One loss', 'Two losses', 'Three losses'][R.lives]} and you are out.</span></li></ol>
`, gzBtn('seen', 'Build your squad'));
function gzDraft(R) {
  const i = R.squad.length, [pos, name] = GT.SLOTS[i], left = GT.SLOTS.length - i;
  return gzPage(R, `<div class="gz-h"><div><span class="kicker">Pick ${i + 1} of ${GT.SLOTS.length}</span><h2>${name}</h2></div><div class="gz-cash"><b class="num">$${R.left}</b><span class="small muted">about $${Math.floor(R.left / left)} a player</span></div></div>
    <p class="small">Helps ${gzHelps(pos)}.</p>
    <div class="gz-pick">${R.shop[i].map((p, j) => { const ok = GT.canPay(R, p); return `<button data-act="gz" data-k="draft" data-i="${j}" ${ok ? '' : 'disabled'}>${gzMan(p, ok ? esc(tname(p.tm)) : 'Leaves too little for the rest')}<span class="gz-cost num">$${p.cost}</span></button>`; }).join('')}</div>
    ${gzSquad(R)}${gzAhead(R)}`, i ? '<button class="btn lg" data-act="gz" data-k="undo">Undo last pick</button>' : '');
}
function gzCall(R) {
  const o = R.opp[R.g], nx = R.opp[R.g + 1], both = R.call.a && R.call.d, p = both ? GT.odds(R, R.call.a, R.call.d) : 0, fog = GT.twist(R.tw).fog;
  const row = (side, C) => `<div class="gz-calls">${GT.KINDS.map(k => { const w = GT.worth(R, side, k), on = R.call[side] === k; return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="gz" data-k="call" data-s="${side}" data-c="${k}"><b>${C[k].n}</b><strong class="num ${w.v >= o.pow ? 'good' : ''}">${w.v}</strong>${w.why.map(([t, v]) => `<span class="small ${v > 0 ? 'good' : 'bad'}">${t} ${v > 0 ? '+' : ''}${v}</span>`).join('')}</button>`; }).join('')}</div>`;
  return gzPage(R, `${gzLadder(R)}
    <div class="gz-opp">${badge(o.t)}<div><span class="kicker">Game ${R.g + 1}</span><h2>${esc(DATA.teams[o.t].nick)}</h2></div><span class="gz-tobeat"><strong class="num">${o.pow}</strong><span class="small muted">to beat</span></span></div>
    <p class="gz-read">Weak against <b class="good">${KIND_N[o.weak]}</b>. Strong against <b class="bad">${KIND_N[o.strong]}</b>. They love <b class="gold">${KIND_N[o.likes]}</b>.</p>
    <h3>Your attack</h3>${row('a', GT.ATK)}<h3>Your defense</h3>${row('d', GT.DEF)}
    ${nx ? `<p class="small muted">${fog ? 'Next: nobody knows.' : `Next: ${esc(DATA.teams[nx.t].nick)} (${nx.pow}). Weak against ${KIND_N[nx.weak]}, love ${KIND_N[nx.likes]}.`}</p>` : '<p class="small muted">This is the last one.</p>'}${gzTwist(R)}`,
    `<div class="gz-odds">${both ? `<b class="num ${p >= .5 ? 'good' : 'bad'}">${pct(p)}</b><span class="small muted">to win</span>` : '<span class="small muted">Pick one of each</span>'}</div>${gzBtn('play', 'Kick off', !both)}`);
}
function gzClutch(R) {
  const o = R.opp[R.g], big = GZ.big && R.big, opt = (how, t, d) => `<button data-act="gz" data-k="${how}"><b>${t}</b><span class="small muted">${d}</span><strong class="num">${pct(GT.clutchOdds(R, how, big))}</strong></button>`;
  return gzPage(R, `${gzLadder(R)}<div class="gz-big"><span class="kicker">Tied with the ${esc(DATA.teams[o.t].nick)}</span><h2>Two minutes left</h2><p>Fourth and short at midfield. Your call.</p></div>
    <div class="gz-clutch">${opt('go', 'Go for it', `${GT.ATK[R.call.a].n}, one more time`)}${opt('hold', 'Punt', `Trust the defense: ${GT.DEF[R.call.d].n.toLowerCase()}`)}</div>
    ${R.big ? `<button class="gz-bigp ${big ? 'on' : ''}" aria-pressed="${!!big}" data-act="gz" data-k="big"><b>Use a big play</b><span class="small muted">+25% on this call · ${R.big} left</span></button>` : '<p class="small muted">No big plays left.</p>'}`);
}
const gzScore = x => `<div class="gz-big ${x.win ? 'won' : 'lost'}"><span class="kicker">${x.win ? 'Win' : 'Loss'} · ${esc(DATA.teams[x.t].nick)}</span><strong class="num">${x.us}-${x.them}</strong>${x.tight ? '<p>Decided in the last two minutes.</p>' : ''}</div>`;
function gzAfter(R) {
  const x = R.res[R.res.length - 1];
  if (R.step === 'lost') return gzPage(R, `${gzLadder(R)}${gzScore(x)}<p class="gz-lead">${R.lives === 1 ? 'One more loss and the run is over.' : `${R.lives} lives left.`}</p>`, gzBtn('on', 'Next game'));
  const why = i => gzHelps(GT.SLOTS[i][0]).replace(/<\/?b>/g, '');
  return gzPage(R, `${gzLadder(R)}${gzScore(x)}<h3>Pick one reward</h3><div class="gz-pick">${GT.rewards(R).map((w, i) => `<button data-act="gz" data-k="take" data-i="${i}">${w.k === 'player' ? `${gzMan(w.p, why(w.i))}<span class="gz-cost num good">+${w.p.ovr - R.squad[w.i].ovr}</span>`
    : `<i class="gz-ic">${w.k === 'life' ? '♥' : w.k === 'big' ? '★' : '↻'}</i><span class="gz-nm"><b>${w.k === 'life' ? 'Extra life' : w.k === 'big' ? 'Another big play' : 'A week off'}</b><span class="small muted">${w.k === 'life' ? 'You can lose one more' : w.k === 'big' ? '+25% on one late call' : 'None of your calls are worn next game'}</span></span>`}</button>`).join('')}</div>`);
}
function gzOver(R) {
  const r = GT.result(R);
  return gzPage(R, `<div class="gz-big ${r.stars ? 'won' : ''}"><span class="kicker">${esc(r.label)}</span><strong class="num">${r.rec}</strong>${starRow(r.stars, 'big')}</div>${gzLadder(R)}
    <div class="gz-pts"><div class="tot"><span>Score</span><b class="num">${r.score}</b></div>${r.parts.map(([t, v]) => `<div><span>${t}</span><b class="num">+${v}</b></div>`).join('')}</div>
    <p class="small muted">${r.stars < 3 ? `Win ${GT.STARS[r.stars]} for ${r.stars ? 'another' : 'a'} star. ` : ''}</p>`, `<button class="btn lg" data-act="gz" data-k="menu">Menu</button>${gzBtn(R.tw === 'sudden' ? 'suddenNew' : 'gauntNew', 'New run')}`);
}
// ---------- Ball Knowledge ----------
// ball.js counts grades up from the easy ones; the colours count down from the best
const bkT = a => 't' + (a.g > 5 ? 6 : 5 - a.g);
const bkRows = R => `<div class="bk-row" aria-hidden="true">${Array.from({length: BK.QS}, (_, i) => { const a = R.ans[i]; return `<i class="${a ? bkT(a) + (i === R.ans.length - 1 ? ' new' : '') : i === R.i && R.step !== 'over' ? 'on' : ''}">${a ? a.y : i + 1}</i>`; }).join('')}</div>`;
const bkPage = (R, mid, foot, right) => `<div class="gz-top"><button class="gz-x" data-act="gz" data-k="menu">‹ Menu</button><b>${R.day ? `Daily #${BK.dayNo(R.day)}${BK.DAILIES > 1 ? ` · ${roundOf(R)} of ${BK.DAILIES}` : ''}` : 'Practice'}</b><span class="bk-right">${right || ''}</span></div><div class="gz-mid"><div class="gz-in">${mid}</div></div>${foot ? `<div class="gz-foot"><div class="gz-in">${foot}</div></div>` : ''}`;
// the run: every answer is its own run from the goal line, one yard a point. The camera sits behind the runner
const BK_HUE = ['#eef4f0', '#ffd95a', '#5fe39c', '#6fa8ff', '#c08bff', '#7fe9ff'];
const bkTime = y => y ? 750 + y * 25 : 520;      // how long a run takes, in ms
const bkStage = (mode, a) => `<div class="bk-stage ${mode}" role="img" aria-label="${a ? `${a.y} yards. ${BK.GRADES[a.g][1]}` : 'A runner on a football field'}"><canvas data-mode="${mode}" data-y="${a ? a.y : 0}"></canvas>${a ? `<div class="bk-hud"><span class="bk-said">${esc(a.n)}</span><strong id="bkPts" class="num">${a.y}</strong><b id="bkCall" class="bk-call ${bkT(a)}">${BK.GRADES[a.g][1]}</b></div>` : ''}</div>`;
let bkDraw = 0;
function bkScene(onGate) {
  cancelAnimationFrame(bkDraw); const cv = $('#gz .bk-stage canvas'), c = cv && cv.getContext && cv.getContext('2d'); if (!c) return;
  const {mode} = cv.dataset, goal = +cv.dataset.y, still = calm() || reducedMotion(), a0 = cv.getBoundingClientRect(); if (!a0.width || !a0.height) return;
  // the run fills the screen, then shrinks into the page: the picture is measured again whenever its size changes
  let W = 0, H = 0, k = 1, F = 0, F0 = 0, HY = 0; const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; k = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.4e6 / (w * h))); cv.width = W * k; cv.height = H * k; F0 = Math.min(H * 1.07, W * 1.75); HY = H * (F0 < H ? .42 : .37); }; size();
  const run = mode === 'run', loop = mode === 'loop', T = bkTime(goal), BACK = 9, SIDE = 15, G = BK.GRADES.slice(0, 6).map(g => g[0]), pts = $('#bkPts');
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, crowd = Array.from({length: 997}, () => [['#f3b52f', '#d8e6df', '#3fae78', '#8d9db5', '#e8d9b0', '#c2473c', '#45608a'][Math.floor(rnd() * 7)], rnd()]);
  // the men in the way, and the one who makes the tackle
  const men = []; for (let d = 7, i = 0; d < (loop ? 100 : goal - 5); d += 8 + rnd() * 5, i++) men.push([d, i % 2 ? 1 : -1, i % 3 === 2]); const hit = run && goal < 100;
  const over = at => men.reduce((h, [d, , low]) => low ? Math.max(h, 2 * (1 - ((at - d) / 3.6) ** 2)) : h, 0), dodge = at => men.reduce((x, [d, s, low]) => low ? x : x - s * 2.1 * Math.exp(-(((at - d) / 3) ** 2)), 0);
  let cx = 0, cz = 0, near = 1; const P = (x, z, h = 0) => { const q = F / Math.max(near, z - cz); return [W / 2 + (x - cx) * q, HY + (4.2 - h) * q, q]; };
  const quad = (x1, x2, z1, z2, col) => { const a = P(x1, z1), b = P(x2, z1), d = P(x2, z2), e = P(x1, z2); c.fillStyle = col; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.fill(); };
  const bar = (a, b, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); };
  // a player: legs that run, a lean, arms up or a ball tucked away
  const man = (x, z, shirt, hat, step, lean, up, ball, lift = 0) => {
    const [sx, sy, q] = P(x, z, lift); if (z - cz < 2) return; const u = q * .21, sw = Math.sin(step); c.save(); c.translate(sx, sy); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, lift * q, u * 3, u * .8, 0, 0, 7); c.fill(); c.rotate(lean); c.lineCap = 'round';
    c.strokeStyle = '#eef3ee'; c.lineWidth = u * 1.7; for (const m of [1, -1]) { c.beginPath(); c.moveTo(m * u * .8, -u * 4.4); c.lineTo(m * u * 1.1, -u * 2.3 - Math.max(0, m * sw) * u * 1.3); c.lineTo(m * u * .9, -Math.max(0, m * sw) * u * 2.6); c.stroke(); }
    c.strokeStyle = shirt; c.lineWidth = u * 1.5; for (const m of [1, -1]) { c.beginPath(); c.moveTo(m * u * 1.9, -u * 7.4); if (up) c.lineTo(m * u * 3.1, -u * 11); else { c.lineTo(m * u * 3, -u * 5.6); c.lineTo(m * u * (2.2 + m * sw * .5), -u * (4.6 + m * sw)); } c.stroke(); }
    c.fillStyle = shirt; c.beginPath(); c.moveTo(-u * 2.5, -u * 8); c.lineTo(u * 2.5, -u * 8); c.lineTo(u * 1.5, -u * 4); c.lineTo(-u * 1.5, -u * 4); c.fill();
    if (ball) { c.fillStyle = '#1b1203'; c.font = `800 ${u * 2.7}px sans-serif`; c.textAlign = 'center'; c.fillText('21', 0, -u * 5); }
    c.fillStyle = hat; c.beginPath(); c.arc(0, -u * 9.5, u * 1.65, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-u * .25, -u * 11.1, u * .5, u * 2.6);
    if (ball) { c.fillStyle = '#9c4f22'; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, u * .22); c.beginPath(); c.ellipse(u * (up ? 3.2 : 2.7), -u * (up ? 12 : 5.2), u * 1.25, u * .8, -.5, 0, 7); c.fill(); c.stroke(); } c.restore(); };
  const t0 = performance.now(); let last = 0, passed = -1, kick = -1e6, bits = [];
  const frame = now => {
    if (!cv.isConnected) return; if (!still) bkDraw = requestAnimationFrame(frame);
    const t = still ? 1e6 : now - t0, since = t - T, moving = loop || (run && since < 0); if (!still && now - last < (moving || (run && since < 1600) ? 12 : 60)) return; last = now; size();
    F = F0 * (1 + .2 * Math.exp(-(now - kick) / 150));
    // where he is: a quick start, then flat out
    const p = Math.min(1, t / T), at = loop ? (still ? 24 : (t / 105) % 100) : run ? goal * (p < .15 ? p * p / .3 : p - .075) / .925 : 0, speed = moving ? Math.min(1, .35 + at / 70) : 0, rx = dodge(at);
    const td = run && goal === 100 && since >= 0, down = hit && since >= 0 ? Math.min(1, since / 260) : 0, jolt = hit && since > 0 && since < 380 ? (1 - since / 380) * H * .035 : td && since < 500 ? (1 - since / 500) * H * .02 : 0;
    let tier = -1; for (let i = 0; i < 6; i++) if (at >= G[i] - .01) tier = i; const hue = tier < 0 ? '#ffffff' : BK_HUE[tier];
    if (run && !still) { if (pts) pts.textContent = Math.round(at); if (tier > passed) { passed = tier; kick = now; for (let i = 0; i < 26 + tier * 9; i++) bits.push([Math.random() * 6.28, .5 + Math.random(), now, hue, 2 + Math.random() * 5]); if (onGate) onGate(tier); } }
    const walk = td ? Math.min(5, since / 90) : 0, z = at + walk; cx = rx * .55; cz = z - BACK;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H); c.translate(W / 2 + Math.sin(t / 17) * jolt, H / 2 + Math.cos(t / 13) * jolt + (moving ? Math.abs(Math.sin(at * .75)) * H * .012 : 0)); c.rotate(-rx * .014); c.scale(1.04, 1.04); c.translate(-W / 2, -H / 2);
    let g = c.createLinearGradient(0, 0, 0, HY); g.addColorStop(0, '#070f2b'); g.addColorStop(1, '#25406e'); c.fillStyle = g; c.fillRect(-20, -20, W + 40, HY + 21); c.fillStyle = '#0d3b27'; c.fillRect(-20, HY, W + 40, H);
    for (const u of [.12, .36, .64, .88]) { const x = W * u, l = c.createRadialGradient(x, H * .06, 0, x, H * .06, H * .4); l.addColorStop(0, 'rgba(230,240,255,.55)'); l.addColorStop(.2, 'rgba(190,215,255,.16)'); l.addColorStop(1, 'rgba(190,215,255,0)'); c.fillStyle = l; c.fillRect(x - H * .4, 0, H * .8, H * .5); }
    // the stands: behind the end zone, then both sides, everybody on their feet when he goes by
    const wild = td ? 1 : moving ? .45 + speed * .5 : run && since < 900 ? .6 : .12, fan = (i, x, zz, h) => { const [col, r] = crowd[((i % 997) + 997) % 997], [sx, sy, q] = P(x, zz, h + Math.max(0, Math.sin(t / 95 + r * 40)) * wild * .7); if (sx < -20 || sx > W + 20 || sy < -20) return; c.fillStyle = td && Math.sin(t / 60 + r * 90) > .93 ? '#fff' : col; const w = Math.max(1.3, q * .75); c.fillRect(sx - w / 2, sy - w * .5, w, w * 1.3); if (w > 3.5) { c.fillStyle = ['#8a5a3c', '#c98f68', '#e8bd98', '#5c3a26'][i & 3]; c.beginPath(); c.arc(sx, sy - w * .85, w * .36, 0, 7); c.fill(); if (r > .55 && wild > .3) { c.lineWidth = w * .2; c.strokeStyle = c.fillStyle; c.beginPath(); c.moveTo(sx - w * .4, sy - w * .3); c.lineTo(sx - w * .6, sy - w * 1.5); c.moveTo(sx + w * .4, sy - w * .3); c.lineTo(sx + w * .6, sy - w * 1.5); c.stroke(); } } };
    { const a = P(-SIDE - 18, 116, 0), b = P(SIDE + 18, 116, 13); c.fillStyle = '#101d38'; c.fillRect(a[0], b[1], b[0] - a[0], a[1] - b[1]); for (let q = 5; q >= 0; q--) for (let x = -32; x <= 32; x += 1.7) fan(Math.round(x * 13) + q * 71, x + (q % 2) * .8, 116 + q * .5, 2 + q * 1.8); }
    for (const s of [1, -1]) { near = 1.5; const a = P(s * (SIDE + 4), cz + 1.5, 0), b = P(s * (SIDE + 4), 116, 0), d = P(s * (SIDE + 18), 116, 14), e = P(s * (SIDE + 18), cz + 1.5, 14); c.fillStyle = '#101d38'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.fill();
      for (let i = Math.floor(Math.min(116, cz + 75) / 1.8); i * 1.8 > cz + 5; i--) for (let q = 5; q >= 0; q--) fan(i * 7 + q * 131 + s * 50, s * (SIDE + 5 + q * 2.2), i * 1.8 + (q % 2) * .8, 1.5 + q * 2); }
    // the grass, the lines, the numbers
    near = 1; quad(-SIDE - 4, SIDE + 4, cz + 1, 116, '#0f4a30'); for (let y = Math.max(-20, Math.floor((cz + 1) / 5) * 5); y < 110; y += 5) { const a = Math.max(y, cz + 1); if (y + 5 <= a) continue; quad(-SIDE, SIDE, a, y + 5, y >= 100 ? '#e0a01c' : y < 0 ? '#123d6b' : (y / 5) % 2 ? '#1f8f58' : '#19794a'); }
    for (const s of [1, -1]) quad(s * SIDE, s * (SIDE + .7), cz + 1, 110, '#f4f8f4');
    for (let y = Math.max(0, Math.ceil((cz + 1) / 5) * 5); y <= 100; y += 5) { quad(-SIDE, SIDE, y - .14, y + .14, 'rgba(255,255,255,.85)'); if (y % 10 === 0 && y && y < 100 && y - cz > 3) for (const x of [-8, 8]) { const [sx, sy, q] = P(x, y + 1); c.save(); c.translate(sx, sy); c.scale(1, .5); c.fillStyle = 'rgba(255,255,255,.85)'; c.textAlign = 'center'; c.font = `800 ${q * 3.4}px sans-serif`; c.fillText(y > 50 ? 100 - y : y, 0, 0); c.restore(); } }
    for (let y = Math.max(0, Math.ceil(cz + 2)); y < Math.min(100, cz + 40); y++) for (const x of [-3, 3]) quad(x - .35, x + .35, y - .05, y + .05, 'rgba(255,255,255,.55)');
    if (102 - cz > 15) { const [sx, sy, q] = P(0, 101.5); c.save(); c.translate(sx, sy); c.scale(1, (sy - P(0, 108.5)[1]) / (q * 5.8)); c.fillStyle = '#1b1203'; c.textAlign = 'center'; c.font = `900 ${q * 8}px sans-serif`; c.fillText('21-0', 0, 0); c.restore(); }
    { const a = P(0, 110, 0), b = P(0, 110, 3.3), w = Math.max(1.5, b[2] * .28); bar(a, b, w, '#ffd34d'); bar(P(-3, 110, 3.3), P(3, 110, 3.3), w, '#ffd34d'); for (const x of [-3, 3]) bar(P(x, 110, 3.3), P(x, 110, 11), w, '#ffd34d'); }
    // a gate for every rarity, far to near, with the men between them
    const things = G.map((y, i) => [y, 1, i]).concat(men.map((m, i) => [m[0], 2, i]), [[z, 3, 0]], hit ? [[goal + .4, 4, 0]] : []).sort((a, b) => b[0] - a[0]);
    for (const [y, kind, i] of things) {
      const far = y - cz; if (far < 2.2) continue;
      if (kind === 1 && (run || loop) && far < 62) {
        const on = at >= y - .01, a = P(-5.6, y, 0), b = P(-5.6, y, 5.4), d = P(5.6, y, 5.4), e = P(5.6, y, 0), q = a[2]; c.globalAlpha = Math.min(1, (62 - far) / 14) * (on ? 1 : .8); c.shadowColor = BK_HUE[i]; c.shadowBlur = on ? 14 : 5; bar(a, b, q * .3, BK_HUE[i]); bar(d, e, q * .3, BK_HUE[i]); bar(b, d, q * .3, BK_HUE[i]); c.shadowBlur = 0;
        c.globalAlpha *= i > tier + 1 ? 0 : Math.max(0, Math.min(1, (far - 11) / 8)); if (c.globalAlpha < .02) c.globalAlpha = 0;      // the name goes as he gets there: the big one says it
        c.fillStyle = BK_HUE[i]; c.fillRect(b[0], b[1] - q * .2, d[0] - b[0], q * 1.75); c.fillStyle = '#07130f'; c.textAlign = 'center'; c.font = `900 ${q * 1.45}px sans-serif`; c.fillText(BK.GRADES[i][1].toUpperCase(), (b[0] + d[0]) / 2, b[1] + q * 1.2, (d[0] - b[0]) * .94); c.globalAlpha = 1; quad(-SIDE, SIDE, y - .3, y + .3, BK_HUE[i]);
      } else if (kind === 2) { const s = men[i][1], gap = y - z, dive = Math.max(0, Math.min(1, (4 - gap) / 4)); if (men[i][2]) { if (gap < 45) man(s * Math.min(5, Math.max(.3, gap * .2)), y, '#b3352b', '#7d1f18', now / 60 + i, -s * Math.max(0, Math.min(1, (9 - gap) / 5)) * 1.5, gap < 8, false); } else if (gap < 45) man(s * (1 + Math.max(0, Math.min(6, gap * .35))), y, '#b3352b', '#7d1f18', now / 60 + i, -s * dive * 1.35, dive > .3, false); }
      else if (kind === 3) man(rx, z, '#f3b52f', '#fff3cf', moving || (td && walk < 5) ? at * 1.5 : .6, down * 1.4 + (moving ? -rx * .05 : 0), td, true, td && !still ? Math.abs(Math.sin(since / 170)) * .8 : moving ? over(at) : 0);
      else if (kind === 4) { const gap = still || since >= 0 ? 0 : (T - t) / 90; if (gap < 12) man(rx + 1.6 + gap * .5, goal + .4 + gap, '#b3352b', '#7d1f18', now / 60, -down * 1.2 - .1, true, false); }
    }
    // speed, and the colour of the gate he has just gone through
    if (moving && speed > .55) { c.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 16 * speed; i++) { const an = Math.random() * 6.28, r1 = W * (.42 + Math.random() * .2), r2 = r1 + W * .2 * speed; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); c.moveTo(W / 2 + Math.cos(an) * r1, HY + Math.sin(an) * r1); c.lineTo(W / 2 + Math.cos(an) * r2, HY + Math.sin(an) * r2); c.stroke(); } }
    if (run && tier >= 0) { g = c.createRadialGradient(W / 2, H * .5, H * .35, W / 2, H * .5, Math.max(W, H) * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, hue); c.globalAlpha = tier < 2 ? .16 : .42; c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40); c.globalAlpha = 1; }
    // the gate breaks into pieces as he goes through it
    bits = bits.filter(b => now - b[2] < 620); for (const [an, v, t1, col, sz] of bits) { const q = (now - t1) / 620, d = q * v * Math.max(W, H) * .75; c.globalAlpha = 1 - q; c.fillStyle = col; c.save(); c.translate(W / 2 + Math.cos(an) * d, HY + H * .12 + Math.sin(an) * d + q * q * H * .15); c.rotate(an + q * 9); const z1 = sz * (1 + q * 2.5); c.fillRect(-z1, -z1 / 2, z1 * 2, z1); c.restore(); } c.globalAlpha = 1;
    { const q = (now - kick) / 420; if (q < 1 && passed >= 0) { c.globalAlpha = 1 - q; c.strokeStyle = BK_HUE[passed]; c.lineWidth = 10 * (1 - q) + 1; c.beginPath(); c.arc(W / 2, HY + H * .12, q * Math.max(W, H) * .7, 0, 7); c.stroke(); c.globalAlpha = 1; } }
    // fireworks over the stadium when he goes all the way
    if (td && !still && since < 5200) for (let j = 0; j < 9; j++) { const q = (since - j * 420) / 1100; if (q < 0 || q > 1) continue; const x = W * (.12 + crowd[j * 31][1] * .76), y = H * (.08 + crowd[j * 47][1] * .26), d = Math.sqrt(q) * Math.min(W, H) * .24; c.globalAlpha = 1 - q; c.fillStyle = ['#7fe9ff', '#ffd95a', '#ff8f86', '#c99bff', '#5fe39c'][j % 5]; for (let i = 0; i < 30; i++) { const an = i * .2094 + j; for (const m of [1, .62]) { c.beginPath(); c.arc(x + Math.cos(an) * d * m, y + Math.sin(an) * d * m + q * q * 40, 2.6 * (1 - q * .6), 0, 7); c.fill(); } } c.globalAlpha = 1; }
    if (hit && since >= 0 && since < 600 && !still) { const [sx, sy, q] = P(rx, z); c.fillStyle = `rgba(225,235,220,${.5 * (1 - since / 600)})`; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(sx + (i - 4) * q * .5 * (1 + since / 300), sy - (i % 3) * q * .3 - since / 30, q * (.3 + since / 900), 0, 7); c.fill(); } }
    if (run && !still && since >= 0 && since < 170) { c.fillStyle = `rgba(255,255,255,${(goal === 100 ? .8 : .3) * (1 - since / 170)})`; c.fillRect(-20, -20, W + 40, H + 40); }
  };
  if (still) frame(performance.now()); else bkDraw = requestAnimationFrame(frame);
}
function bkRun() {
  const R = GZ.R;
  if (R.step === 'intro') { const pal = R.day && palFor(BK.dayNo(R.day), roundOf(R)); return bkPage(R, `${bkStage('loop')}<h2>Ball Knowledge</h2>${pal ? `<p class="gz-lead">Your friend scored <b class="num gold">${pal.score}</b>. Your turn.</p>` : ''}
    <ol class="gz-how"><li><b>Seven football questions</b><span>Like "Name a penalty". ${BK.SECS} seconds each.</span></li><li><b>Keep trying until one counts</b><span>Wrong answers only cost time. The first right one is locked in.</span></li><li><b>Say what nobody else would</b><span>What every fan says goes 10 yards. The fewer people know it, the farther it goes. One answer goes all 100. Players count by how often they get looked up.</span></li></ol>
    <p class="small muted">${R.day ? 'Same questions for everyone. One try each. ' : ''}The clock keeps going if you leave.</p>`, gzBtn('start', 'Start')); }
  const l = BK.left(R, Date.now());
  if (R.step === 'ask') return bkPage(R, `${bkStage('wait')}${bkRows(R)}<div class="bk-panel"><div class="bk-time" style="--t:${l}s;--w:${l / BK.SECS}"><i></i></div><div><span class="kicker">Name</span><h2 class="bk-q">${esc(R.qs[R.i])}</h2>${BK.college(R.qs[R.i]) ? '<p class="small muted">NFL or college</p>' : ''}</div>
      <div class="bk-say"><input id="bkIn" class="bk-in" type="text" inputmode="text" maxlength="80" autocomplete="off" ${BK.who(R.qs[R.i]) ? 'autocorrect="off" spellcheck="false"' : 'autocorrect="on" spellcheck="true"'} autocapitalize="sentences" enterkeyhint="done" placeholder="Your answer" aria-label="Your answer"><button class="btn go" data-act="gz" data-k="say">Go</button></div><div id="bkMsg" class="bk-maybe" role="alert"></div></div>`, '', `<b id="bkClock" class="num bk-clock" role="timer">${Math.ceil(l)}</b>`);
  return R.step === 'over' ? bkOver(R) : bkShown(R);
}
function bkShown(R) {
  const a = R.ans[R.ans.length - 1], end = R.ans.length === BK.QS, h = BK.hype(R);
  const tell = n => BK.fact(R.qs[R.i], n) || BK.why(R.qs[R.i], n), w = a.n && tell(a.n);
  return bkPage(R, `${bkRows(R)}${bkStage('run', a)}<div class="bk-card ${bkT(a)}"><h2>${a.n ? esc(a.n) : 'No answer'}</h2>${w ? `<span class="bk-why">${esc(w[0].toUpperCase() + w.slice(1))}</span>` : ''}${h ? `<b class="bk-hype">${/in a row/.test(h) ? flameIco(3) : ''}${h}</b>` : ''}</div>
    <div class="bk-ans"><h3>You could have said</h3>${a.also.map(([g, n]) => { const w = tell(n); return `<div><span>${esc(n)}<em>${w ? esc(w) : BK.GRADES[g][1]}</em></span><b class="num ${'t' + (5 - g)}">${BK.GRADES[g][0]}</b></div>`; }).join('')}</div>`,
    `<div class="gz-odds"><b id="bkSum" class="num gold">${BK.points(R)}</b><span class="small muted">so far</span></div>${end ? gzBtn('finish', 'See your score') : gzBtn('start', 'Next question')}`);
}
// the best daily so far, other than this one
function bkBest(R, score) { const L = Object.entries(dailyLog()).filter(([d, x]) => d !== R.day && x && x.g >= 5).map(x => x[1].score || 0); return !!R.day && roundOf(R) === 1 && L.length > 0 && score > Math.max(...L); }
function bkOver(R) {
  const r = BK.result(R), n = CH.streak(dailyLog(), dayKey()), first = R.day && roundOf(R) === 1, next = R.day && roundOf(R) < BK.DAILIES, pal = R.day && palFor(BK.dayNo(R.day), roundOf(R)), d = pal ? r.score - pal.score : 0;
  setTimeout(() => bkReady(bkMine()), 60);      // the picture is made before anybody taps, so the share sheet opens at once
  return bkPage(R, `<div class="bk-poster t${bkHue(r)}"><span class="kicker">Ball Knowledge${R.day ? ` #${BK.dayNo(R.day)}` : ' practice'}</span><strong id="bkEnd" class="num">${r.score}</strong><span class="bk-of">points out of 700</span><h2>${esc(r.label)}</h2>${starRow(r.stars, 'big')}
      <div class="bk-row">${R.ans.map(a => `<i class="${bkT(a)}">${a.y}</i>`).join('')}</div>${bkBest(R, r.score) ? '<b class="bk-hype">New personal best!</b>' : n > 1 && first ? `<b class="bk-hype">${n} days in a row</b>` : ''}</div>
    ${pal ? `<div class="bk-vs ${d > 0 ? 'up' : ''}"><b>${d > 0 ? `You beat your friend by ${d}. Tell them.` : d < 0 ? `Your friend beat you by ${-d}` : 'Dead even with your friend'}</b><div><span>You</span>${r.pts.map((x, i) => `<b class="num ${x > pal.pts[i] ? 'good' : ''}">${x}</b>`).join('')}</div><div><span>Them</span>${pal.pts.map((x, i) => `<b class="num ${x > r.pts[i] ? 'good' : ''}">${x}</b>`).join('')}</div></div>` : ''}
    ${R.day ? `<div class="bk-do"><button class="btn" data-act="gz" data-k="copy">Copy link</button><button class="btn" data-act="gz" data-k="pic">Save picture</button></div><p class="small muted bk-safe">What you send shows your points, never your answers.</p>` : ''}
    <h4 class="sub">Your answers</h4>
    <div class="bk-ans">${R.ans.map((a, i) => `<div><span>${esc(R.qs[i][0].toUpperCase() + R.qs[i].slice(1))}<em>${a.n ? esc(a.n) : 'No answer'}</em></span><b class="num ${bkT(a)}">${a.y}</b></div>`).join('')}</div>
    <p class="small muted">${R.day ? `${first || BK.DAILIES < 2 ? '' : 'Only the first one each day counts for your streak. '}New ones in <span class="dcount num">${clockLeft()}</span>.` : 'Practice never counts.'}</p>
    <div class="gz-more"><button class="btn" data-act="gz" data-k="practice">Practice round</button><button class="btn" data-act="dailyBoard">Your dailies</button></div>`,
    R.day ? `${next ? `<button class="btn lg" data-act="gz" data-k="daily">Play ${roundOf(R) + 1} of ${BK.DAILIES}</button>` : ''}${gzBtn('share', d > 0 ? 'Send it back' : 'Challenge a friend')}` : gzBtn('practice', 'Go again'));
}
const BK_DAY = ['Legendary', 'Epic', 'Rare', 'Uncommon', 'Familiar', 'Common'];      // a day is never called Familiar: it only keeps the colours in step
const bkHue = r => { const i = BK_DAY.indexOf(r.label.split(' ')[0]); return i < 0 ? 0 : 5 - i; };
// the day's daily is over: it is written down once
function bkFinish(R) {
  const r = BK.result(R), L = dailyLog(); if (r.score >= 600) { confetti(); setTimeout(confetti, 700); setTimeout(confetti, 1400); } else if (r.stars > 1 || bkBest(R, r.score)) confetti(); else sfx('win');
  if (R.day && roundOf(R) > 1) {      // one of the extra ones: kept with the day, and that is all
    const T = L[R.day]; if (T) { T.more = moreOf(T); T.more[roundOf(R) - 2] = {score: r.score, stars: r.stars, label: r.label, rec: r.rec}; try { localStorage.setItem(DAILY_KEY, JSON.stringify(L)); } catch (e) { /* private mode */ } } return;
  }
  if (!R.day || (L[R.day] && L[R.day].g === 8)) return;
  L[R.day] = {g: 8, n: 'Ball Knowledge', score: r.score, stars: r.stars, rec: r.rec, label: r.label, grid: r.grid, pts: r.pts};
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(L)); } catch (e) { /* private mode */ }
  const n = CH.streak(L, R.day);
  announce(give([{t: 'Daily finished', xp: 50, n: 1}, ...(r.stars ? [{t: 'Daily stars', xp: 40 * r.stars, n: r.stars}] : [])], [...(r.stars === 3 ? ['stars3'] : []), ...(n && n % 7 === 0 ? ['week'] : [])], {side: 1}), n > 1 ? `${n} day streak` : 'Daily finished');
  if (C.db && C.uid) { const {id: _i, ...prev} = (C.lb || []).find(x => x.id === C.uid) || {}; cloudWrite(`leaderboard/${C.uid}`, Object.assign({}, prev, {gmName: (C.gmName || prev.gmName || '').slice(0, 40), daily: {day: R.day, score: r.score, stars: r.stars, rec: r.rec}, updatedAt: Date.now()})); }
}
function bkAct(k) {
  const R = GZ.R, now = Date.now(), had = R.ans.length, box = $('#bkIn'); let ok = false;
  if (k === 'say') {
    const t = box ? box.value.trim() : ''; if (!t) { if (box) box.focus({preventScroll: true}); return; }
    if (GZ.asked && now - GZ.asked < 500) { box.focus({preventScroll: true}); return; }      // the same tap twice is not a yes
    ok = BK.answer(R, t, DATA, PEOPLE, now); GZ.asked = 0;
    if (ok && ok.maybe) {      // not what was typed: put it in the box and ask. Sending it again says yes, with the clock still running
      GZ.asked = now; const m = $('#bkMsg'); if (m) m.innerHTML = `<div class="bk-ask"><p>"${esc(t)}" <i>→</i> <b>${esc(ok.maybe)}</b></p><span>Press Go again to confirm, or change it</span></div>`;
      if (box) { box.value = ok.maybe; box.focus({preventScroll: true}); box.setSelectionRange(box.value.length, box.value.length); box.parentNode.classList.add('sure'); }
      const l = BK.left(R, now), bar = $('#gz .bk-time'); if (bar) { bar.style.setProperty('--t', l + 's'); bar.style.setProperty('--w', l / BK.SECS); bar.innerHTML = '<i></i>'; } gzSave(); sfx('tick'); buzz(15); return;
    }
    if (ok && ok.no) {      // nothing locked: say so, clear the box, keep going
      const m = $('#bkMsg'); if (m) m.innerHTML = `<p class="bk-no"><b>${esc(ok.no)}</b> ${ok.real ? 'does not fit this one' : 'is not on the list'}. Keep going!</p>`;
      if (box) { box.value = ''; box.focus({preventScroll: true}); const w = box.parentNode; w.classList.remove('nope', 'sure'); void w.offsetWidth; w.classList.add('nope'); } sfx('bad'); buzz([20, 30, 20]); return;
    }
  } else if (k === 'start') { GZ.asked = 0; ok = BK.start(R, now); } else if (k === 'finish') ok = BK.finish(R);
  if (!ok) return;
  gzSave(); if (k === 'finish') bkFinish(R);
  const run = R.ans.length > had; GZ.fly = run; gzDraw(); GZ.fly = false; if (run) bkReveal(R); else if (k === 'finish') { const e = $('#bkEnd'); if (e) countUp(e, 0, BK.result(R).score, 1100, v => String(v)); }
  const i = $('#bkIn'); if (i) i.focus({preventScroll: true});
}
// the reveal: he runs, a note higher at every gate, and the rest of the page waits until he is down or in
function bkReveal(R) {
  const n = R.ans.length, a = R.ans[n - 1], el = $('#gz'), wait = calm() || reducedMotion() || !el ? 0 : bkTime(a.y), here = () => GZ.R === R && GZ.view === 'run' && R.ans.length === n && R.step === 'shown', call = $('#bkCall'), sum = $('#bkSum');
  const st = $('#gz .bk-stage'), sound = () => { if (!a.y) { sfx('loss'); buzz(60); } else if (a.y === 100) { sfx('td'); if (!calm()) confetti(); buzz([60, 40, 60, 40, 120]); } else { sfx('stamp'); if (a.y === 85) { sfx('big'); buzz([40, 30, 60]); } else if (a.y === 60) { sfx('medal', BK.hot(R)); buzz(40); } else buzz(30); } };
  if (wait) { el.classList.add('running'); if (sum) sum.textContent = BK.points(R) - a.y; if (call) call.textContent = ''; }
  let landed = false, shut = false;
  bkScene(i => { if (!wait || landed || !here()) return; if (call) { call.textContent = BK.GRADES[i][1]; call.className = `bk-call t${5 - i} go${i % 2}`; } sfx('win', i * 2); buzz(12); });
  // down, or in: the name is stamped on the whole screen, then the picture shrinks into the page with the answers under it
  const land = () => { if (landed) return; landed = true; if (!here()) return; const p = $('#bkPts'); if (p) p.textContent = a.y; if (call) { call.textContent = BK.GRADES[a.g][1]; call.className = `bk-call ${bkT(a)} land`; } sound(); };
  const done = () => {
    if (shut) return; shut = true; land(); if (st) st.onclick = null; if (!wait || !el.classList.contains('running')) return; const from = st.getBoundingClientRect(); el.classList.remove('running'); if (!here()) return;
    const to = st.getBoundingClientRect(), c = $('#gz .bk-card'); if (st.animate && to.width) st.animate([{transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`}, {transformOrigin: '0 0', transform: 'none'}], {duration: 380, easing: 'cubic-bezier(.3,1.25,.5,1)'});
    if (c) c.classList.add('hit'); if (sum && a.y) countUp(sum, BK.points(R) - a.y, BK.points(R), 500, v => String(v));
  };
  if (!wait) { done(); return; }
  if (st) st.onclick = done;      // a tap skips ahead
  setTimeout(land, wait); setTimeout(done, wait + (a.y === 100 ? 1900 : a.y ? 850 : 600));
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.id === 'bkIn') { e.preventDefault(); if (!e.repeat) bkAct('say'); } });
// changing the answer takes the question back
document.addEventListener('input', e => { if (e.target && e.target.id === 'bkIn' && GZ.asked) { GZ.asked = 0; e.target.parentNode.classList.remove('sure'); const m = $('#bkMsg'); if (m) m.innerHTML = ''; } });
// the question clock. It runs on the real time, so closing the page does not stop it
function bkTick() {
  const R = GZ.R; if (GZ.view !== 'run' || !R || !R.qs || R.step !== 'ask') return;
  if (BK.expire(R, DATA, PEOPLE, Date.now())) { gzSave(); gzDraw(); bkReveal(R); return; }
  const c = $('#bkClock'), s = String(Math.ceil(BK.left(R, Date.now()))); if (c && c.textContent !== s) { c.textContent = s; c.classList.toggle('low', +s <= 8); if (+s <= 5 && +s > 0) sfx('tick'); }
}
// what gets sent: the daily on the screen if it is over, or else the day's first
function bkMine() {
  const R = GZ.R; if (R && R.qs && R.day && R.step === 'over') return Object.assign({day: R.day, n: roundOf(R)}, BK.result(R));
  const r = todayLog(); return r && r.pts ? Object.assign({}, r, {day: dayKey(), n: 1}) : null;
}
const bkLink = r => `${SITE_URL}/beat?b=${BK.pack(BK.dayNo(r.day), r.pts, r.n)}`;
function bkText(r) {
  const n = r.n > 1 ? 0 : CH.streak(dailyLog(), dayKey()), pal = palFor(BK.dayNo(r.day), r.n), d = pal ? r.score - pal.score : 0;
  return [d > 0 ? `I beat you by ${d}. 🏈 Ball Knowledge #${BK.dayNo(r.day)}` : `I scored ${r.score} on Ball Knowledge #${BK.dayNo(r.day)} 🏈`, BK.emoji(r.grid), `${d > 0 ? `${r.score} to ${pal.score}` : r.label}${n > 1 ? ` · ${n} days in a row` : ''}`, d > 0 ? 'Your turn:' : `Can you beat ${r.score}?`, bkLink(r)].join('\n');
}
async function bkShare() {
  const r = bkMine(); if (!r) { toast('Finish a daily first.'); return; }
  const text = bkText(r), file = BK_PIC.k === bkLink(r) ? BK_PIC.file : null;
  try { if (navigator.share) { await navigator.share(file && navigator.canShare && navigator.canShare({files: [file], text}) ? {files: [file], text} : {text}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  bkCopy();
}
async function bkCopy() {
  const r = bkMine(); if (!r) return; const text = bkText(r);
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it to a friend.'); } catch (e) { modal(`<h3>Challenge a friend</h3><textarea class="sharetext" rows="6" readonly>${esc(text)}</textarea><div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`); }
}
// the picture: score, title and points, never the answers
const BK_PIC = {k: '', file: null};
async function bkReady(r) {
  if (!r) return null; const k = bkLink(r); if (BK_PIC.k === k) return BK_PIC.file;
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; const cv = document.createElement('canvas'); bkPoster(cv, r); const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')); if (!blob) return null; BK_PIC.file = new File([blob], `ball-knowledge-${BK.dayNo(r.day)}.png`, {type: 'image/png'}); BK_PIC.k = k; return BK_PIC.file; } catch (e) { return null; }
}
function bkPoster(cv, r) {
  const W = 1080, H = 1350, c = cv.getContext('2d'); cv.width = W; cv.height = H;
  const hue = BK_HUE[bkHue(r)] || BK_HUE[0], fam = getComputedStyle(document.documentElement).getPropertyValue('--display') || 'sans-serif', HY = 760;
  const put = (t, x, y, px, col) => { let z = px; do { c.font = `900 ${z}px ${fam}`; z -= 4; } while (c.measureText(t).width > W - 120 && z > 20); c.fillStyle = col; c.fillText(t, x, y); };
  let g = c.createLinearGradient(0, 0, 0, HY); g.addColorStop(0, '#070d1d'); g.addColorStop(1, '#1c3566'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // the field, running away to the goal line
  g = c.createLinearGradient(0, HY, 0, H); g.addColorStop(0, '#14663f'); g.addColorStop(1, '#23945a'); c.fillStyle = g; c.fillRect(0, HY, W, H - HY);
  for (let i = 1; i < 12; i++) { const y = HY + (H - HY) * 1.15 / i; c.fillStyle = `rgba(255,255,255,${.55 / Math.sqrt(i)})`; c.fillRect(0, y, W, 14 / i + 1); }
  // light behind the score, in the colour of the day
  g = c.createRadialGradient(W / 2, 430, 40, W / 2, 430, 640); g.addColorStop(0, hue); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = .38; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  c.textAlign = 'center'; put(`BALL KNOWLEDGE #${BK.dayNo(r.day)}`, W / 2, 130, 70, '#d5deee');
  c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 40; put(String(r.score), W / 2, 540, 440, '#ffffff'); c.shadowBlur = 0; put(r.label.toUpperCase(), W / 2, 680, 116, hue);
  const z = 126, gap = 14, x0 = (W - (z * BK.QS + gap * (BK.QS - 1))) / 2;
  r.pts.forEach((v, i) => { const t = +r.grid[i], x = x0 + i * (z + gap); c.fillStyle = v ? BK_HUE[t] || BK_HUE[0] : '#26332c'; c.beginPath(); if (c.roundRect) c.roundRect(x, 830, z, z, 22); else c.rect(x, 830, z, z); c.fill(); c.font = `900 58px ${fam}`; c.fillStyle = v ? '#07130f' : '#8fa399'; c.fillText(String(v), x + z / 2, 830 + 83); });
  put(`CAN YOU BEAT ${r.score}?`, W / 2, 1130, 120, '#ffffff'); put(CARD_URL, W / 2, 1240, 58, '#ffd95a');
}
async function bkPicture() {
  const file = await bkReady(bkMine()); if (!file) { toast('That did not work. Try Challenge a friend instead.'); return; }
  try { if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file]}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Picture saved.');
}
function gzAct(k, el) {
  const R = GZ.R, was = R && R.step; let ok = true;
  if (k === 'close') { gzShow(null); if (G && !isSide(G)) toTop(); return; }
  if (k === 'main') { gzShow(null); backToMain(); return; }
  if (k === 'saved') { gzShow(null); openSaved().catch(saveBroke); return; }
  if (k === 'menu') { closeModal(); gzShow('menu'); return; }
  if (['daily', 'show', 'practice'].includes(k) && !PEOPLE) {     // still on its way: open it the moment it lands, if you are still waiting for it
    if (GZ.wait) return; GZ.wait = k; const at = GZ.view; toast('Getting the questions...');
    getPeople().then(() => { const w = GZ.wait; GZ.wait = null; if (w && GZ.view === at) gzAct(w, el); }, () => { GZ.wait = null; toast('The questions did not load. Check your connection and tap again.'); }); return;
  }
  if (k === 'daily' || k === 'show') { closeModal(); const S = gzToday(); const done = doneToday(); GZ.R = S && BK.ok(S, DATA, PEOPLE) && (S.step !== 'over' || done >= BK.DAILIES || k === 'show') ? S : done >= BK.DAILIES ? null : BK.forDay(dayKey(), DATA, PEOPLE, done + 1); if (!GZ.R) { dailyBoard(); return; } navMark(); gzSave(); gzShow('run'); bkTick(); return; }
  if (k === 'practice') { closeModal(); GZ.R = BK.practice(Date.now(), DATA, PEOPLE); navMark(); gzSave(); gzShow('run'); return; }
  if (k === 'gaunt' || k === 'gauntNew') { closeModal(); GZ.R = (k === 'gaunt' && gauntSaved(PRAC_KEY)) || GT.practice(Date.now(), DATA); GZ.big = 0; navMark(); gzSave(); gzShow('run'); return; }
  if (k === 'sudden' || k === 'suddenNew') { closeModal(); GZ.R = (k === 'sudden' && gauntSaved(SUD_KEY)) || GT.sudden(Date.now(), DATA); GZ.big = 0; navMark(); gzSave(); gzShow('run'); return; }
  if (k === 'share') { shareDaily(); return; }
  if (k === 'pic') { bkPicture(); return; }
  if (k === 'copy') { bkCopy(); return; }
  if (R && R.qs) { bkAct(k); return; }
  if (!R) return;
  if (k === 'seen') R.seen = 1; else if (k === 'draft') ok = GT.draft(R, +el.dataset.i); else if (k === 'undo') ok = GT.undraft(R); else if (k === 'begin') ok = GT.begin(R);
  else if (k === 'call') ok = GT.call(R, el.dataset.s, el.dataset.c); else if (k === 'play') { GZ.big = 0; ok = GT.play(R); } else if (k === 'big') GZ.big = GZ.big ? 0 : 1;
  else if (k === 'go' || k === 'hold') { ok = GT.clutch(R, k, !!(GZ.big && R.big)); GZ.big = 0; } else if (k === 'take') ok = GT.take(R, +el.dataset.i); else if (k === 'on') ok = GT.carryOn(R);
  if (!ok) return;
  gzSave();
  if (R.step === 'over' && was !== 'over') {
    if (R.tw === 'sudden' && GT.wins(R) > (parseInt(localGet(SUDB_KEY), 10) || 0)) { try { localStorage.setItem(SUDB_KEY, String(GT.wins(R))); } catch (e) { /* private mode */ } }
    if (GT.result(R).stars > 1) confetti(); else sfx('win'); } else if (['play', 'go', 'hold'].includes(k) && R.step !== 'clutch') { const w = R.res[R.res.length - 1].win; sfx(w ? 'win' : 'loss'); if (w) buzz(25); }
  const m = $('#gz .gz-mid'), y = m ? m.scrollTop : 0; gzDraw(); if (k === 'call' || k === 'big') { const n = $('#gz .gz-mid'); if (n) n.scrollTop = y; }
}
// On your franchise's home screen: the way back from a side challenge, or one line for the daily
function dailyStrip() {
  if (isSide(G)) { const m = slotMeta('main'); return m ? `<button class="dline back" data-act="backMain">‹ Back to your ${esc(DATA.teams[m.t].nick)}${m.rec ? ` (${esc(m.rec)})` : ''}</button>` : ''; }
  const D = todayD(), r = todayLog();
  return `<button class="dline ${r ? 'played' : ''}" data-act="gz" data-k="${r ? 'show' : 'daily'}"><span class="dl-main"><span class="kicker">Daily #${D.no}</span><b>Ball Knowledge</b></span>${r ? `${starRow(starsOf(r))}<b class="num">${+r.score}</b>` : `<span class="small dl-next">Ends in <span class="dcount num">${clockLeft()}</span></span><span class="dl-go">Play ›</span>`}</button>`;
}
// ---------- daily seasons from before the Gauntlet: one that is under way can still be finished, but no longer scores as the day's ----------
const vsHouse = (s, h) => s > h.score ? `Beat the house by ${s - h.score}` : s === h.score ? 'Tied the house' : `The house wins by ${h.score - s}`;
const liveStars = () => CH.stars(E, CH.byId(G.daily.id), G.season);
// after each game: how the three stars are coming along
const starLine = () => `<div class="starline">${liveStars().map(x => `<span class="${x.done ? 'done' : ''}"><i>★</i>${esc(x.t)}${x.prog && !x.done ? ` <b class="num">${x.prog}</b>` : ''}</span>`).join('')}</div>`;
const toBeat = h => h ? `Score to beat: <b class="num gold">${h.score}</b>. The house went ${esc(h.rec)}.` : '';
function dailyCard() {
  const D = G.daily, H = D.house;
  if (!D.done) return `<div class="card dailycard dlive"><div class="cardh"><h3><span class="kicker">Daily #${D.no}</span>${esc(D.n)}</h3></div>${starLine()}${G.week < 1 || G.phase === 'deadline' ? `<p class="small">${esc(CH.byId(D.id).tip)}</p>` : ''}<p class="small muted dc-house">${toBeat(H)}</p></div>`;
  const R = D.done;
  return `<div class="card dailycard"><div class="cardh"><h3><span class="kicker">Daily #${D.no}${D.official ? '' : ' · practice'}</span>${esc(D.n)}</h3><b class="num dailyscore">${R.score}</b></div>
    ${starLine()}<p class="small">${H ? `${vsHouse(R.score, H)}. ` : ''}<span class="muted">${R.base} season points, plus ${CH.STAR_PTS} for each star.</span></p>
    <div class="row"><button class="btn" data-act="share" data-k="season">Share the card</button><button class="btn ghost" data-act="dailyShare">Copy as text</button><button class="btn ghost" data-act="vsShare">Challenge a friend</button><button class="btn ghost" data-act="runback">Practice again</button></div>${!slotMeta('main') && !G.fired ? `<button class="btn ghost full" data-act="keepDaily">Keep the ${esc(G.teams[G.user].nick)} and play on</button>` : ''}</div>`;
}
const resultGrid = () => userGames(G.season).map(g => ({po: !!g.po, win: (g.h === G.user) === (g.hs > g.as)}));
function finishDaily() {
  const D = G.daily; if (!D || G.kept || D.done) return;
  const R = CH.result(E, CH.byId(D.id), G.season);
  R.grid = resultGrid().map(x => (x.po ? 'p' : 'r') + (x.win ? 1 : 0)).join('');
  D.done = R; D.official = false;
}
const dailyDue = () => !!(G && G.phase === 'seasondone' && G.daily && !G.kept && G.daily.done && !G.daily.shown);
// The result, as a moment: the season plays back game by game, the stars land, the score counts up
function dayShow() {
  if (!G || !G.daily || !G.daily.done || $('.pfshow')) return;
  const D = G.daily, R = D.done, H = D.house, T = G.teams[G.user], S = liveStars(), main = slotMeta('main'), reduce = reducedMotion();
  const el = document.createElement('div');
  el.className = 'pfshow dayshow'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Daily result'); el.style.setProperty('--c1', panelOf(T));
  el.innerHTML = `<div class="pf-in"><div class="kicker">Daily #${D.no} · ${esc(D.n)}${D.official ? '' : ' · practice'}</div>
    <h2 class="ds-head">${esc(R.rec)}<span>${esc(R.label)}</span></h2>
    <div class="ds-grid" aria-hidden="true">${resultGrid().map((x, i) => `<i class="${x.win ? 'w' : 'l'}${x.po ? ' po' : ''}" style="--d:${i}"></i>`).join('')}</div>
    <div class="ds-stars">${S.map(x => `<div class="${x.done ? 'got' : 'miss'}"><i>★</i><span>${esc(x.t)}</span></div>`).join('')}</div>
    <div class="ds-score"><b class="num" id="ds-n">${reduce ? R.score : 0}</b><span>points</span></div>
    ${H ? `<p class="ds-house ${R.score > H.score ? 'good' : ''}">${vsHouse(R.score, H)}<span class="small muted">House: ${esc(H.rec)}, ${H.score} points</span></p>` : ''}
    <p class="small muted">Next daily in <span class="dcount num">${clockLeft()}</span></p>
    <div class="pf-btns">${main ? `<button class="btn" data-ds="main">Back to your ${esc(DATA.teams[main.t].nick)}</button>` : ''}<button class="btn" data-ds="close">See the season</button><button class="btn go" data-ds="share">Share result</button></div></div>`;
  document.body.appendChild(el);
  const got = [...el.querySelectorAll('.ds-stars > div')];
  if (reduce) got.forEach(x => x.classList.add('on'));
  else {
    got.forEach((x, i) => setTimeout(() => { x.classList.add('on'); if (x.classList.contains('got')) { sfx('win'); buzz(25); } }, 1300 + i * 480));
    setTimeout(() => { const b = el.querySelector('#ds-n'); if (b) countUp(b, 0, R.score, 900, v => Math.round(v)); if (R.stars === 3) confetti(); }, 2800);
  }
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ds]'); if (!b) return;
    el.classList.add('out'); setTimeout(() => el.remove(), 260);
    if (b.dataset.ds === 'share') { openShare('season'); return; }
    if (b.dataset.ds === 'main') backToMain();
  });
}
// spoiler-free: the grid, the stars and the score, never the moves
async function shareDaily() {
  const own = !GZ.view && G && G.daily && !G.kept && G.daily.done; if (!own) { await bkShare(); return; }
  const r = Object.assign({n: G.daily.n, day: G.daily.day}, G.daily.done);
  if (!r.rec) { toast('Finish a daily first.'); return; }
  const n = CH.streak(dailyLog(), dayKey());
  const box = k => ((r.grid || '').match(/../g) || []).filter(x => x[0] === k).map(x => x[1] === '1' ? '🟩' : '🟥').join('');
  const text = [`21-0 Daily #${CH.dayNo(r.day)}: ${r.n}`, `${box('r')}${box('p')} ${r.rec} ${'⭐'.repeat(starsOf(r))}`.trim(), `${r.score} points${n > 1 && !own ? ` · ${n} day streak` : ''}`, SITE_URL].join('\n');
  try { if (navigator.share) { await navigator.share({text}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  UI.share = text;
  const btn = document.createElement('button'); btn.dataset.act = 'copy'; btn.hidden = true; document.body.appendChild(btn); btn.click(); btn.remove();
}
function dailyBoard() {
  const day = dayKey(), L = dailyLog(), all = Object.entries(L).sort((a, b) => b[0].localeCompare(a[0]));
  const rows = (C.lb || []).filter(x => x.daily && x.daily.day === day).sort((a, b) => b.daily.score - a.daily.score).slice(0, 25);
  const best = all.reduce((m, x) => Math.max(m, +x[1].score || 0), 0);
  modal(`<div class="sheeth"><div><div class="kicker">Daily #${CH.dayNo(day)}</div><h3>Your dailies</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="kpis pickkpis"><div><b class="num">${CH.streak(L, day)}</b><span>Day streak</span></div><div><b class="num">${all.length}</b><span>Played</span></div><div><b class="num">${best}</b><span>Best score</span></div></div>
    ${C.cloud === 'on' ? `<h4 class="sub">Today's leaderboard</h4>${rows.length ? `<div class="tw"><table class="tbl"><thead><tr><th>#</th><th>GM</th><th>Record</th><th>Stars</th><th>Score</th></tr></thead><tbody>${rows.map((x, i) => `<tr class="${x.id === C.uid ? 'me' : ''}"><td class="num">${i + 1}</td><td>${esc(x.gmName || 'GM')}</td><td class="num">${esc(x.daily.rec)}</td><td>${starRow(+x.daily.stars || 0)}</td><td class="num"><b>${+x.daily.score || 0}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No scores yet today. Be the first.</p>'}` : ''}
    <h4 class="sub">Lately</h4>${all.length ? all.slice(0, 14).map(([d, r]) => `<div class="hofrow"><span>${esc(dayName(d))} <span class="small muted">${esc(r.n || (CH.byId(r.id) || {}).n || '')}${DATA.teams[r.t] ? ` · ${esc(DATA.teams[r.t].nick)}` : ''} · ${esc(r.rec)}</span></span><span class="row nowrap">${starRow(starsOf(r))}<b class="num">${+r.score || 0}</b></span></div>`).join('') : '<p class="small muted">Nothing yet. Today is a good day to start.</p>'}
    ${C.cloud === 'on' ? '' : boardOff()}
    <p class="small muted">Each answer is worth 10 to 100 points. Players go by how often they are looked up on Wikipedia, and stadiums and penalties by a real count too. The rest is our own ranking, not a count of what other players typed.</p>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}

// ---------- the first week ----------
// Your first game comes with a short list of things to try. Each one opens the real screen; it goes away when you are done with it.
function firstWeek() {
  const F = G.first; if (!F || G.season > 2026) return '';
  const top = E.teamNeeds()[0], n = offerCount();
  const L = [
    top && [F.need || G.week > 1, `Find your weak spot: ${top.pos}`, 'See who could start there tomorrow.', `data-act="needPos" data-pos="${top.pos}"`],
    tradeOpen() && [F.offers || G.week > 3, n ? `Answer your ${plu(n, 'trade offer')}` : 'See the trade market', 'Every offer shows what it does to your wins.', 'data-act="openInbox"'],
    G.week < 18 && [F.plan || G.week > 1, 'Set a game plan', 'Pick how to attack the next opponent.', 'data-act="matchSheet"'],
  ].filter(Boolean);
  if (!L.some(x => !x[0]) || G.phase === 'playoffs') return '';
  return `<div class="card firstweek"><div class="cardh"><h3>${G.week ? 'Worth a look' : 'Try these first'}</h3><button class="linkbtn small" data-act="firstDone">Hide</button></div>
    ${L.map(([done, t, d, act]) => `<button class="fwrow${done ? ' done' : ''}" ${act}><i aria-hidden="true">${done ? '✓' : ''}</i><span><b>${esc(t)}</b><span class="small muted">${esc(d)}</span></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>`;
}
function markFirst(k) {
  if (!G || !G.first || G.first[k]) return;
  G.first[k] = 1; persist();
  const el = $('#app .firstweek'); if (el) el.outerHTML = firstWeek();
}
function weeklyCard() {
  const W = weeklyFor(weekKey()), me = triesAll()[`${W.t}:${W.seed}`];
  return `<div class="wkrow">${badge(W.t)}<div class="wkmain"><span class="kicker">Weekly challenge · ${esc(weekLabel(W.wk))}</span><b>${esc(W.n)}</b><span class="small muted">${esc(W.d)} Two seasons, as many tries as you like.${me && me.best ? ` Your best: <b class="gold num">${me.best.score}</b>.` : ''}</span></div>
    <div class="row nowrap"><button class="btn ghost" data-act="weeklyBoard">Scores</button><button class="btn" data-act="weeklyStart">${me ? 'Try again' : 'Play'}</button></div></div>`;
}
// ---------- tries and situations ----------
// a situation is a team and a starting seed: run it back and you get the same league, the same Week 1. Every start is a try.
const TRY_KEY = '21-0-tries';
function triesAll() { try { return JSON.parse(localStorage.getItem(TRY_KEY) || '{}'); } catch (e) { return {}; } }
function triesSave(A) { try { localStorage.setItem(TRY_KEY, JSON.stringify(A)); } catch (e) { /* private mode */ } }
function bumpTry(key) { const A = triesAll(), x = A[key] = A[key] || {n: 0, best: null}; x.n++; triesSave(A); return x.n; }
function noteBest(key, score, tries, rec) {
  const A = triesAll(), x = A[key] = A[key] || {n: tries, best: null};
  const better = !x.best || score > x.best.score || (score === x.best.score && tries < x.best.tries);
  if (better) { x.best = {score, tries, rec, at: Date.now()}; triesSave(A); }
  return better;
}
// the run's score over its first n seasons
const firstSeasons = n => E.runPoints(2026, 2026 + n - 1);
const finishedN = () => E.runPoints(2026).n;
// ---------- challenge a friend ----------
// a link with your team, your starting seed, how many seasons you played, your score, your résumé and how many tries it took
const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = c => JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, '+').replace(/_/g, '/')))));
function vsPayload() {
  const n = Math.min((G.vs && G.vs.n) || (G.weekly ? WEEKLY_SEASONS : 99), finishedN()), R = firstSeasons(n);
  return {v: 1, t: G.user, sd: G.seed, n, s: R.total, per: R.seasons.map(x => x.total), rec: R.seasons.map(x => x.rec), lab: R.seasons.map(x => x.label), tr: G.tryN || 1, nm: (C.gmName || '').slice(0, 30), tw: G.twist || null, wk: G.weekly ? G.weekly.wk : null};
}
async function shareVs() {
  if (!G.seed) { toast('This run started before challenges existed. Run it back once to make it shareable.'); return; }
  const P = vsPayload(); if (!P.n) { toast('Finish a season first.'); return; }
  const url = `https://${CARD_URL}/?c=${b64(P)}`;
  const text = `I scored ${P.s} with the ${DATA.teams[P.t].nick} over ${P.n} season${P.n !== 1 ? 's' : ''} (${P.rec.join(', ')}) on try ${P.tr}. Same team, same start. Beat it in fewer tries.`;
  try { if (navigator.share) { await navigator.share({title: '21-0 challenge', text, url}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  UI.share = `${text}\n${url}`;
  const btn = document.createElement('button'); btn.dataset.act = 'copy'; btn.hidden = true; document.body.appendChild(btn); btn.click(); btn.remove();
}
// a challenge arriving in the link
// anyone can write a link, so only known teams, plain numbers and short text get through
function cleanVs(P) {
  if (!P || typeof P !== 'object' || !Object.prototype.hasOwnProperty.call(DATA.teams, P.t)) return null;
  const int = (v, lo, hi) => { const x = Math.round(+v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo; };
  const sd = int(P.sd, 0, 2e9), n = int(P.n, 1, 20), L = (a, f) => Array.from({length: n}, (_, i) => f(Array.isArray(a) ? a[i] : null));
  if (!sd) return null;
  const txt = m => v => String(v == null ? '' : v).slice(0, m);
  return {v: 1, t: P.t, sd, n, s: int(P.s, 0, 1e6), per: L(P.per, v => int(v, 0, 1e5)), rec: L(P.rec, txt(8)), lab: L(P.lab, txt(40)), tr: int(P.tr, 1, 9999), nm: txt(30)(P.nm), tw: CH.byId(P.tw) ? P.tw : null, wk: null};
}
function readVsLink() {
  try { const b = new URLSearchParams(location.search).get('b'); if (b) { if (BK.unpack(b)) { localStorage.setItem(PAL_KEY, b); UI.pal = BK.unpack(b); } history.replaceState(null, '', location.pathname); } } catch (e) { /* a broken link: ignore it */ }
  try { const q = new URLSearchParams(location.search).get('c'); if (!q) return; const P = cleanVs(unb64(q)); if (P) UI.vsIn = P; history.replaceState(null, '', location.pathname); } catch (e) { /* a broken link: ignore it */ }
}
function vsInvite() {
  const P = UI.vsIn; if (!P) return;
  const T = DATA.teams[P.t], who = P.nm || 'A friend';
  modal(`<div class="sheeth"><div><div class="kicker">Challenge</div><h3>${esc(who)} dares you</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="vshero">${badge(P.t)}<div><b>${esc(T.name)}</b><span class="small muted">Same league, same Week 1${P.tw ? `, ${esc((CH.byId(P.tw) || {}).n || '')}` : ''}. ${P.n} season${P.n !== 1 ? 's' : ''}.</span></div><b class="num dailyscore">${P.s}</b></div>
    <div class="vsres">${P.rec.map((r, i) => `<div><span class="kicker">${2026 + i}</span><b class="num">${esc(r)}</b><span class="small muted">${esc(P.lab[i] || '')}</span><span class="small gold num">${P.per[i]} pts</span></div>`).join('')}</div>
    <p class="small">It took ${esc(who)} <b>${P.tr} tr${P.tr === 1 ? 'y' : 'ies'}</b>. Beat ${P.s} in fewer. Run it back as often as you like: every restart is a try.</p>
    ${G && !isSide(G) ? `<p class="small muted">Your ${esc(G.teams[G.user].nick)} are saved. Come back to them any time.</p>` : ''}
    <div class="row end"><button class="btn ghost" data-act="closeModal">Not now</button><button class="btn go" data-act="vsStart">Take the challenge</button></div>`, true);
}
// start a situation: a team, a seed and maybe a twist. Every start is a try.
function startSituation(t, seed, twist) {
  startGame(t, seed);
  const C0 = twist && CH.byId(twist);
  if (C0) { if (C0.setup) C0.setup(E, G); G.twist = twist; E.refreshOffers(); }
}
function startVs(P) {
  startSituation(P.t, P.sd, P.tw);
  G.vs = P; G.mode = 'vs';
}
function startWeekly() {
  const W = weeklyFor(weekKey());
  startSituation(W.t, W.seed, W.id);
  G.mode = 'weekly'; G.weekly = {wk: W.wk, id: W.id, n: W.n, goal: W.goal, goalT: W.goalT};
}
// run it back: same situation, same challenge, one more try
function runBack() {
  const t = G.user, seed = G.seed, tw = G.twist, vs = G.vs, wk = G.weekly, D = G.daily, mode = G.mode;
  startSituation(t, seed, tw);
  if (mode === 'worst') G.mode = mode;
  if (D && mode === 'daily') { G.mode = mode; G.daily = {day: D.day, no: D.no, id: D.id, n: D.n, house: D.house || null}; }
  if (vs) G.vs = vs; if (wk) G.weekly = {wk: wk.wk, id: wk.id, n: wk.n, goal: wk.goal, goalT: wk.goalT}; if (mode === 'vs' || mode === 'weekly') G.mode = mode;
}
// how you stack up: season by season against a friend, or your weekly score
function vsRows(mine, P) {
  return `<div class="vsgrid"><span></span><b>You</b><b>${esc(P.nm || 'Them')}</b>${Array.from({length: P.n}, (_, i) => { const m = mine.seasons[i]; return `<span class="kicker">${2026 + i}</span><span>${m ? `<b class="num">${m.total}</b> <span class="small muted">${esc(m.rec)}</span>` : '<span class="muted">-</span>'}</span><span><b class="num">${P.per[i]}</b> <span class="small muted">${esc(P.rec[i])}</span></span>`; }).join('')}
    <span class="kicker">Total</span><b class="num gold">${mine.total}</b><b class="num">${P.s}</b><span class="kicker">Tries</span><b class="num">${G.tryN || 1}</b><b class="num">${P.tr}</b></div>`;
}
function challengeCard() {
  if (!G) return '';
  if (G.daily && !G.kept) return dailyCard();
  if (G.vs) {
    const P = G.vs, mine = firstSeasons(P.n), done = mine.n >= P.n || (!!G.fired && mine.n > 0), who = esc(P.nm || 'your friend');
    const win = mine.total > P.s || (mine.total === P.s && (G.tryN || 1) < P.tr);
    const head = !done ? `vs ${who}: ${mine.n} of ${P.n} season${P.n !== 1 ? 's' : ''} played` : win ? `You beat ${who}` : `${who} still leads`;
    if (!done && G.phase !== 'seasondone') return `<div class="card vscard vsmini"><span class="kicker">Challenge · try ${G.tryN || 1}</span><div class="vsline"><span>You <b class="num gold">${mine.total}</b></span><span>${who} <b class="num">${P.s}</b></span><span class="small muted">${mine.n} of ${P.n} seasons · ${who} took ${P.tr} tr${P.tr === 1 ? 'y' : 'ies'}</span></div></div>`;
    return `<div class="card vscard ${done ? (win ? 'won' : 'lost') : ''}"><div class="cardh"><h3><span class="kicker">Challenge · try ${G.tryN || 1}</span>${head}</h3></div>${vsRows(mine, P)}
      ${done ? `<p class="small">${win ? `${mine.total} to ${P.s}${G.tryN < P.tr ? `, in fewer tries (${G.tryN} vs ${P.tr})` : ''}. Send it back.` : `You need ${P.s - mine.total + 1} more. Run it back: same Week 1.`}</p>` : ''}
      <div class="row">${done ? `<button class="btn ${win ? 'go' : ''}" data-act="vsShare">${win ? 'Send it back' : 'Share your score'}</button><button class="btn ${win ? '' : 'go'}" data-act="runback">Try again</button>` : ''}</div></div>`;
  }
  if (G.weekly) {
    const W = G.weekly, R = firstSeasons(WEEKLY_SEASONS), done = R.n >= WEEKLY_SEASONS || (!!G.fired && R.n > 0), key = G.sit;
    let best = false;
    if (done && !W.posted) {
      W.posted = true; const last = R.seasons[R.n - 1];
      best = noteBest(key, R.total, G.tryN || 1, R.seasons.map(x => x.rec).join(', '));
      W.best = best;
      if (best && C.db && C.uid) { const {id: _i, ...prev} = (C.lb || []).find(x => x.id === C.uid) || {}; cloudWrite(`leaderboard/${C.uid}`, Object.assign({}, prev, {gmName: (C.gmName || prev.gmName || '').slice(0, 40), weekly: {wk: W.wk, score: R.total, tries: G.tryN || 1, rec: R.seasons.map(x => x.rec).join(', '), t: G.user, goal: dailyMet(W, last.season)}, updatedAt: Date.now()})); }
      persist();
    }
    const B = (triesAll()[key] || {}).best;
    return `<div class="card dailycard"><div class="cardh"><h3><span class="kicker">Weekly challenge · ${esc(weekLabel(W.wk))} · try ${G.tryN || 1}</span>${esc(W.n)}</h3><b class="num dailyscore">${R.total}</b></div>
      <p class="small">${done ? `Final: ${R.seasons.map(x => `${x.rec} (${x.total})`).join(', ')}.${W.best ? ' <b class="gold">Your best this week.</b>' : B ? ` Your best is ${B.score} (try ${B.tries}).` : ''}` : `${G.phase === 'seasondone' ? `Season ${R.n} of ${WEEKLY_SEASONS} done.` : `Season ${R.n + 1} of ${WEEKLY_SEASONS}.`} Goal: ${esc(W.goalT.toLowerCase())}.${R.n ? ` ${R.total} points so far.` : ''}`}</p>
      <div class="row"><button class="btn ghost" data-act="weeklyBoard">Leaderboard</button>${done ? '<button class="btn" data-act="vsShare">Challenge a friend</button><button class="btn go" data-act="runback">Try again</button>' : ''}</div></div>`;
  }
  return '';
}
function dailyMet(D, s) {
  const f = E.userFinish(s), P = G.playoffs[s];
  if (D.goal === 'po') return f.label !== 'Missed playoffs';
  if (D.goal === 'sb') return !!(P && P.champ === G.user);
  return f.rw >= D.goal;
}
// the season's points, with what earned them
function seasonScoreCard(s) {
  const S = E.seasonPoints(s); if (!S) return '';
  const R = E.runPoints(2026);
  return `<div class="card ptscard"><div class="cardh"><h3><span class="kicker">${s} season score</span><b class="num ptsbig">${S.total}</b></h3>${R.n > 1 ? `<span class="small muted">Run total <b class="num">${R.total}</b> over ${R.n} seasons</span>` : ''}</div>
    <div class="ptslist">${S.parts.map(x => `<div><span>${esc(x.label)}</span><b class="num">+${x.pts}</b></div>`).join('')}</div>
    ${isSide(G) ? '' : '<div class="row"><button class="btn sm ghost" data-act="vsShare">Challenge a friend</button></div>'}</div>`;
}
function weeklyBoard() {
  // in a weekly run, use that run's week and situation; never work out the week's team mid-game (that reloads the engine)
  const inRun = G && G.weekly, wk = inRun ? G.weekly.wk : weekKey();
  const key = inRun ? G.sit : (W => `${W.t}:${W.seed}`)(weeklyFor(wk));
  const mine = (key && triesAll()[key]) || {};
  const rows = (C.lb || []).filter(x => x.weekly && x.weekly.wk === wk).sort((a, b) => b.weekly.score - a.weekly.score || a.weekly.tries - b.weekly.tries).slice(0, 25);
  modal(`<div class="sheeth"><div><div class="kicker">${esc(weekLabel(wk))} · ${esc(weeklyMeta(wk).n)}</div><h3>Weekly leaderboard</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">Score over ${WEEKLY_SEASONS} seasons: 10 a win, 25 for the playoffs, 20 for the division, 25 a playoff win, 30 for the conference, 75 for the title, plus goals, awards and beating the projection. Best score counts; fewer tries breaks a tie.</p>
    ${C.cloud === 'on' ? (rows.length ? `<div class="tw"><table class="tbl"><thead><tr><th>#</th><th>GM</th><th>Seasons</th><th>Tries</th><th>Score</th></tr></thead><tbody>${rows.map((x, i) => `<tr class="${x.id === C.uid ? 'me' : ''}"><td class="num">${i + 1}</td><td>${esc(x.gmName || 'GM')}</td><td class="num small">${esc(x.weekly.rec)}</td><td class="num">${+x.weekly.tries || 1}</td><td class="num"><b>${+x.weekly.score || 0}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No scores yet this week. Be the first.</p>') : boardOff()}
    ${mine.best ? `<p class="small">Your best: <b class="gold num">${mine.best.score}</b> (${esc(mine.best.rec)}) on try ${mine.best.tries} of ${mine.n}.</p>` : ''}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
function renderPicker() {
  E.newGame(DATA, 'KC', 1);
  const tmp = E.G;
  const rows = Object.keys(DATA.teams).map(t => { const r = E.teamRating(t), qb = r.d.QB[0]; return {t, ovr: r.ovr, qb, cap: tmp.cap[2026] - E.payroll(t), div: DATA.teams[t].div}; });
  rows.forEach(r => { r.rank = rows.filter(x => x.ovr > r.ovr).length + 1; });
  const worst8 = new Set(rows.slice().sort((a, b) => a.ovr - b.ovr || a.t.localeCompare(b.t)).slice(0, 8).map(r => r.t));
  const coached = teamCareer();
  const divs = {};
  rows.forEach(r => (divs[r.div] = divs[r.div] || []).push(r));
  const order = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];
  const goal = rank => [[4, 'Win it all'], [10, 'Deep run'], [18, 'Playoffs'], [25, 'Winning record'], [32, 'Show progress']].find(g => rank <= g[0])[1];
  const main = slotMeta('main'), easy = [['Easy', DAILY_RANK[0]], ['Medium', DAILY_RANK[15]], ['Hard', DAILY_RANK[31]]];
  const allOpen = UI.mode === 'worst' || foldOpen('allteams32');
  $('#app').innerHTML = `
  <section class="hero picker-hero"><div>
    <h1 class="display">Go 21-0.</h1>
    <p class="lead">Run an NFL team. Win all 17 games and the Super Bowl. ${ONB_SEEN ? 'Nobody has done it yet.' : ''}</p>
    ${IN_APP ? '<p class="small muted inapp">Playing inside Instagram or TikTok? Your save stays in this app. To keep playing elsewhere, open this page in Safari or Chrome from the ··· menu first.</p>' : ''}
  </div>${main ? `<button class="btn go lg" data-act="backMain">Back to your ${esc(DATA.teams[main.t].nick)}${main.rec ? ` <span class="num">${esc(main.rec)}</span>` : ''}</button>` : hasSave() ? '<button class="btn go lg" data-act="resume">Resume saved game</button>' : ''}</section>
  <section class="ownteam"><h2>Pick your team</h2><p class="small muted">Pick how hard you want it.</p>
  ${UI.mode === 'worst' ? '' : `<div class="easy3">${easy.map(([l, t]) => `<button data-act="pick" data-t="${t}">${badge(t)}<span><b>${esc(DATA.teams[t].nick)}</b><span class="small muted">${l}</span></span></button>`).join('')}</div>`}
  <details class="fold" data-fold="allteams32" ${allOpen ? 'open' : ''}><summary>${UI.mode === 'worst' ? 'The 8 worst teams' : 'See all 32 teams'}</summary>
  <div class="mobonly confseg">${seg('pconf', [['AFC', 'AFC'], ['NFC', 'NFC']], UI.pconf || 'AFC')}</div>
  <div class="pickwrap show-${UI.pconf || 'AFC'}">${order.map(d => `<div class="div-${d.slice(0, 3)}"><h2 class="divh">${d}</h2><div class="teams">${(divs[d] || []).sort((a, b) => b.ovr - a.ovr).map(r => { const c = coached[r.t]; return `
    <button class="tcard ${UI.mode === 'worst' && !worst8.has(r.t) ? 'locked' : ''}" data-act="pick" data-t="${r.t}" ${UI.mode === 'worst' && !worst8.has(r.t) ? 'disabled title="Worst to first: bottom 8 rosters only"' : ''}>${badge(r.t)}<div class="tmid"><div class="tn">${esc(DATA.teams[r.t].name)}</div>
    ${c ? `<div class="ts gold">${c.titles ? c.titles + (c.titles > 1 ? ' titles' : ' title') : 'Coached'}</div>` : ''}</div>
    <div class="to ${oc(r.ovr)}"><b>${r.ovr}</b><span>#${r.rank}</span></div></button>`; }).join('')}</div></div>`).join('')}</div></details></section>
  <details class="fold" data-fold="moreways" ${foldOpen('moreways')}><summary>More ways to play</summary>${weeklyCard()}
    <div class="wkrow"><div class="wkmain"><b>Worst to first</b><span class="small muted">Take one of the 8 worst teams to 21-0.</span></div><button class="btn" data-act="modeSheet">${UI.mode === 'worst' ? 'On' : 'Choose'}</button></div></details>
  <p><button class="linkbtn" data-act="onbAgain">How the game works</button></p>
  <p class="legal">Unofficial fan project, not affiliated with the NFL, the NFLPA or any team. Names and photos belong to their owners. Stats, rosters, snap counts and trades come from <a href="https://github.com/nflverse/nflverse-data" target="_blank" rel="noopener">nflverse</a> (CC BY 4.0). Ratings, values and results are simulated estimates.</p>`;
}

// ---------- outlook / expectations ----------
function confMeter() {
  const c = G.conf == null ? 55 : G.conf, last = (G.confLog || []).slice(-1)[0];
  const col = c >= 55 ? 'var(--good)' : c >= 35 ? 'var(--warn)' : 'var(--bad)';
  return `<div class="conf"><div class="row" style="justify-content:space-between"><span class="kicker" style="color:var(--muted)">Owner confidence</span><b style="color:${col}">${E.confLabel(c)} · ${c}</b></div>
    <div class="gbar" title="${last ? esc((last.d >= 0 ? '+' : '') + last.d + ': ' + last.why) : ''}"><i style="width:${c}%;background:${col}"></i></div></div>`;
}

// ---------- needs ----------
function injuryCard() {
  const d = E.depth(G.user);
  const all = E.roster(G.user).filter(p => p.inj), wouldStart = p => { const L = d[p.pos], last = L[E.STARTERS[p.pos] - 1]; return !last || p.ovr > last.ovr; };
  const hurt = all.filter(wouldStart).sort((a, b) => b.ovr - a.ovr), backups = all.length - hurt.length;
  if (!hurt.length) return '';
  return `<div class="card injcard"><div class="cardh"><h3>Injured starters</h3><span class="tag bad">${hurt.length} out</span></div>${hurt.slice(0, 4).map(p => { const sub = d[p.pos][0]; return `<div class="prow resrow">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)} <span class="muted small">${p.pos} ${ovrNum(p)}</span></div><div class="psub">${p.injW === undefined || p.injW === 99 ? 'Out for the season' : `Back in about ${p.injW} week${p.injW !== 1 ? 's' : ''}`}${sub ? ` · ${esc(sub.n)} (${sub.ovr}) starts` : ''}</div></div>${midseasonOpen() ? `<button class="btn sm" data-act="faSheet" data-k="${p.pos}">Replace</button>` : ''}</div>`; }).join('')}${backups ? `<div class="small muted injmore">Plus ${backups} backup${backups !== 1 ? 's' : ''} out.</div>` : ''}</div>`;
}
// Sign a free agent mid-season, usually to replace an injured starter
const midseasonOpen = () => G && (G.phase === 'deadline' || G.phase === 'playoffs' || ((G.phase === 'preseason' || G.phase === 'season')));
// Not a way around free agency: before it opens there is nobody to sign yet, and while it is on you sign on that screen.
const faSoon = () => !!(G && G.phase === 'offseason' && (G.step === 'resign' || G.step === 'progress')), faNow = () => !!(G && G.phase === 'offseason' && G.step === 'fa');
function faSheet(pos) {
  if (faNow()) { closeModal(); go('home'); return; }
  if (faSoon()) { toast('Free agency opens once you have settled your own players.'); return; }
  UI.faSheetPos = pos || UI.faSheetPos || 'ALL';
  const d = E.depth(G.user), space = E.capSpace(G.user);
  const L = E.faPool().filter(p => inGroup(p.pos, UI.faSheetPos) || p.pos === UI.faSheetPos).slice(0, 30);
  modal(`<div class="sheeth"><div><div class="kicker">Free agents · ${money(space)} cap space</div><h3>Sign a free agent</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">${G.phase === 'offseason' ? 'A one-year deal for the coming season. The market has moved on, so prices are about 30% off.' : 'Signed for the rest of the season at about half his offseason price.'}</p>
    ${posChips('faSheetPos', UI.faSheetPos)}
    <div class="plist">${L.map(p => { const st = d[p.pos][E.STARTERS[p.pos] - 1], up = st ? p.ovr - st.ovr : p.ovr, price = E.midseasonPrice(p); return `<div class="trow">${pRow(p, !st ? '<span class="good">Fills an empty spot</span>' : depthShort(p))}<button class="btn sm go" data-act="midSign" data-id="${p.id}" ${price > space ? 'disabled title="Not enough cap space"' : ''}>Sign ${money(price)}</button></div>`; }).join('') || '<p class="muted">Nobody available at that position.</p>'}</div>`, true);
}
function injuryPopup(mark) {
  if (G.phase === 'seasondone') return false;
  const L = (G.injLog || []).slice(mark).filter(x => G.players[x.id] && G.players[x.id].tm === G.user && G.players[x.id].inj);
  if (!L.length) return false;
  const d = E.depth(G.user);
  popup('Injury report', `${L.length} of your starters got hurt`, `<p class="small muted">The sim does not stop for injuries, so here is what happened. Backups moved up automatically. You can change the depth chart in the Roster tab.</p>${L.map(x => { const p = G.players[x.id], sub = d[p.pos][0]; return `<div class="prow resrow">${face(p, 'sm')}<div class="pmain"><div class="pn">${esc(p.n)} <span class="muted small">${p.pos} ${ovrNum(p)}</span></div><div class="psub">Hurt in Week ${x.week} · ${x.wk === 99 ? 'out for the season' : `out about ${x.wk} week${x.wk !== 1 ? 's' : ''}`}${sub ? ` · ${esc(sub.n)} (${sub.ovr}) took over` : ''}</div></div><span class="tag ${x.wk === 99 ? 'bad' : 'warn'}">${x.wk === 99 ? 'Season' : x.wk + ' wk'}</span></div>`; }).join('')}<div class="row" style="margin-top:10px"><button class="btn" data-act="faSheet" data-k="${G.players[L[0].id].pos}">Find a replacement</button></div>`, 'loss');
  return true;
}
function needsList(limit) {
  const N = E.teamNeeds();
  return `<div class="needs">${N.slice(0, limit || N.length).map(n => `
    <button class="need" data-act="needPos" data-pos="${n.pos}">
      <span class="ng g${RANK_LETTER(n.rank)}">${RANK_LETTER(n.rank)}</span>
      <span class="nmain"><b>${n.pos}</b><span class="nfaces">${n.starters.map(p => face(p, 'xs')).join('')}</span>${n.starters.length ? '' : '<span class="small muted">Empty</span>'}</span>
      <span class="nright"><span class="tag ${n.level === 'High' ? 'bad' : n.level === 'Medium' ? 'warn' : ''}">${n.level}</span></span>
    </button>`).join('')}</div>`;
}
function needModal(pos) {
  const T = E.upgradeTargets(pos);
  const L = E.depth(G.user)[pos];
  const tierBlock = (tiers, kind) => tiers.map(t => `<div class="tierh"><b>${t.tier}</b><span class="small muted">${t.note}</span></div>${t.list.map(x => kind === 'fa'
    ? `<div class="trow">${pRow(x.p, `<span class="gold">+${x.gain}</span> · asks ${money(x.price)} · interest ${x.interest}${x.fits ? '' : ' · <span class="bad">over your cap</span>'}`)}<button class="btn sm go" data-act="faOpen" data-id="${x.p.id}" data-k="offer">Offer</button></div>`
    : `<div class="trow">${pRow(x.p, `<span class="gold">+${x.gain}</span> · ${esc(x.why)} · costs about ${pickEquiv(x.cost)}${x.fits ? '' : ' · <span class="warn">send salary back</span>'}`)}<button class="btn sm" data-act="findFor" data-id="${x.p.id}">Price it</button></div>`).join('')}`).join('');
  let fa = T.fa.length ? `<h4 class="sub">Free agents</h4>${tierBlock(T.fa, 'fa')}` : '';
  if (!fa && midseasonOpen() && G.phase !== 'playoffs' && G.phase !== 'offseason') {
    const space = E.capSpace(G.user), L = E.faPool().filter(p => p.pos === pos && p.ovr > T.worst - 3).slice(0, 5);
    if (L.length) fa = `<h4 class="sub">Free agents · sign today</h4>${L.map(p => { const price = E.midseasonPrice(p); return `<div class="trow">${pRow(p, `<span class="${p.ovr > T.worst ? 'gold' : ''}">${p.ovr > T.worst ? '+' + (p.ovr - T.worst) : 'depth'}</span> · ${money(price)} for the season${price > space ? ' · <span class="bad">not enough cap space</span>' : ''}`)}<button class="btn sm go" data-act="midSign" data-id="${p.id}" ${price > space ? 'disabled' : ''}>Sign</button></div>`; }).join('')}`;
  }
  const tr = tradeOpen() && T.tr.length ? `<h4 class="sub">Trade targets</h4>${tierBlock(T.tr, 'tr')}` : '';
  modal(`<div class="sheeth"><div><div class="kicker">${pos} · your starter is ${T.worst} OVR</div><h3>Upgrade ${pos}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="depthmini">${L.map((p, i) => `<span class="${i < E.STARTERS[pos] ? 'st' : ''}">${face(p, 'xs')} ${esc(lastName(p.n))} <b class="${inCamp(p) ? '' : oc(p.ovr)}">${ovrNum(p)}</b></span>`).join('')}</div>
    ${fa}${tr}${!fa && !tr ? `<p class="muted">${tradeOpen() ? 'Nobody available is a real upgrade here.' : `Trades are closed: ${G.phase === 'playoffs' ? 'no trades during the playoffs' : `the deadline after Week ${E.DEADLINE_WEEK} has passed`}. They reopen in the offseason.`}</p>` : ''}
    <div class="row end"><button class="btn" data-act="closeModal">Done</button></div>`, true);
}

// ---------- offers ----------
const COACH_ICON = {love: '★', like: '✓', meh: '–', hate: '✗'};
const coachLine = c => `<div class="coachline ${c.mood}"><span class="cl-k">Coach</span><span>${esc(c.line)}</span></div>`;
function offerCard(o, draft) {
  const ev = E.evalTrade(o.from, o.give, o.get);
  // the one line that decides it: what this does to your team this season
  const dw = E.winsDelta(G.user, o.get, o.give), onlyPicks = o.get.every(id => !G.players[id]);
  const ch = E.chemTrade(o.give, o.get).d, d0 = E.depth(G.user);
  const sentPos = new Set(o.give.map(id => G.players[id]).filter(Boolean).map(p => p.pos));
  const fills = o.get.map(id => G.players[id]).find(p => p && !sentPos.has(p.pos) && needSet().has(p.pos) && (!d0[p.pos][E.STARTERS[p.pos] - 1] || p.ovr > d0[p.pos][E.STARTERS[p.pos] - 1].ovr));
  const eff = (Math.abs(dw) < .05 ? 'No change this season' : `<b class="${dw > 0 ? 'good' : 'bad'}">${winsTxt(dw)}</b> this season${dw < 0 && onlyPicks ? ', picks for later' : ''}`) + (ch <= -3 ? ` · <span class="bad">locker room ${ch}</span>` : '');
  const ct = E.coachTake(o.give, o.get);
  return `<div class="offer"><div class="offerh">${badge(o.from, 1)}<div title="${esc(o.msg || '')}"><b>${esc(G.teams[o.from].name)}</b><div class="small muted">${fills ? `<span class="good">Fills your ${fills.pos} need</span> · ` : ''}${eff}</div></div>${fairTag(ev.fair)}</div>
    ${coachLine(ct)}
    ${o.get.map(id => G.players[id]).filter(p => p && !['K', 'P'].includes(p.pos)).slice(0, 2).map(p => depthChain(p, o.give)).join('')}
    <div class="offerb"><div><div class="lbl">Get</div>${assetGroupX(o.get, id => o.get.length > 1 ? `data-act="offerDrop" data-id="${o.id}" data-a="${id}" data-draft="${draft ? 1 : ''}"` : '')}</div><div><div class="lbl">Send</div>${assetGroupX(o.give, id => o.give.length > 1 ? `data-act="offerDrop" data-id="${o.id}" data-a="${id}" data-draft="${draft ? 1 : ''}"` : '')}</div></div>
    ${(() => { const pl = E.acceptPlan(o.give, o.get); UI.plans = UI.plans || {}; UI.plans[o.id] = pl;
      return pl.cuts.length || pl.fill || (pl.restr || []).length ? `<div class="small planline">${(pl.restr || []).length ? `To fit it, Accept restructures ${pl.restr.map(r => esc(lastName(G.players[r.id].n))).join(', ')}${pl.cuts.length ? ' and' : ''}` : ''}${pl.cuts.length ? `${(pl.restr || []).length ? ' releases' : 'To fit it, Accept also releases'} ${pl.cuts.map(id => esc(lastName(G.players[id].n))).join(', ')} (saves ${money(pl.save)}${pl.dead ? `, ${money(pl.dead)} dead money` : ''})` : ''}${pl.fill ? `${pl.cuts.length ? '. ' : ''}Signs ${pl.fill} minimum-salary player${pl.fill !== 1 ? 's' : ''} to stay at 40` : ''}.</div>` : ''; })()}
    <div class="row end"><button class="btn ghost sm" data-act="${draft ? 'declineDraft' : 'decline'}" data-id="${o.id}">Decline</button><button class="btn sm" data-act="counter" data-id="${o.id}" data-draft="${draft ? 1 : ''}">Counter</button><button class="btn sm ${(ev.fair >= 1.12 || (ev.fair >= .96 && (dw >= .1 || fills))) && ch > -3 ? 'go' : ''}" data-act="${draft ? 'acceptDraft' : 'accept'}" data-id="${o.id}">Accept${UI.plans[o.id].cuts.length ? ` · releases ${UI.plans[o.id].cuts.length}` : (UI.plans[o.id].restr || []).length ? ' · restructures' : ''}</button></div></div>`;
}
// ---------- home building blocks ----------
// Four numbers at a glance, then one row per thing that might need you. Every row opens the full detail.
const ICO = {fans: '<path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5M13.6 15.2c.7-.5 1.5-.7 2.4-.7 2.7 0 4.9 2.1 5.5 5.5"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>', swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>', phone: '<path d="M6.6 3.5h3l1.5 4-2 1.3a11 11 0 0 0 5.6 5.6l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', trade: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>', hurt: '<path d="M12 5v14M5 12h14"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  goal: '<path d="M4 12.5l4.5 4.5L20 6"/>', chem: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 19c.5-3 2.8-5 5.5-5 1.6 0 3 .7 4 1.8 1-1.1 2.4-1.8 4-1.8 2.7 0 5 2 5.5 5"/>',
  money: '<path d="M12 3v18M16.5 7.5c-.8-1.2-2.4-2-4.5-2-2.6 0-4 1.3-4 3s1.6 2.5 4 3 4 1.3 4 3-1.6 3-4.3 3c-2 0-3.6-.8-4.4-2"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'};
const srow = (ico, label, value, attrs, tone) => `<button class="srow ${tone || ''}" ${attrs}><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[ico]}</svg></span><span class="slabel">${label}</span><span class="sval">${value}</span><span class="chev" aria-hidden="true">›</span></button>`;
function liveProj(season) { const key = season + '-' + G.week; if (!UI.proj || UI.proj.key !== key) UI.proj = {key, v: E.project(season, 500)[G.user]}; return UI.proj.v; }
function kpiStrip(season, live) {
  const e = E.setExpectations(season), pr = live ? liveProj(season) : null, shown = pr || {w: e.wins, po: e.po, sb: e.sb};
  const diff = pr ? Math.round((pr.w - e.wins) * 10) / 10 : null;
  const c = G.conf == null ? 55 : G.conf, col = c >= 55 ? 'var(--good)' : c >= 35 ? 'var(--warn)' : 'var(--bad)';
  return `<div class="kpistrip ${shown.sb >= .05 ? '' : 'k3'}">
    <div class="kpi"><span>Projected wins</span><b class="num">${shown.w.toFixed(1)}</b>${diff != null ? `<em class="${diff >= 0 ? 'good' : 'bad'}">${diff >= 0 ? '+' : ''}${diff} vs preseason</em>` : `<em>#${e.rank} roster</em>`}</div>
    <div class="kpi"><span>Playoffs</span><b class="num">${pct(shown.po)}</b></div>
    ${shown.sb >= .05 ? `<div class="kpi"><span>Super Bowl</span><b class="num">${pct(shown.sb)}</b></div>` : ''}
    <button class="kpi" data-act="ownerSheet"><span>Owner</span><b style="color:${col}">${E.confLabel(c)}</b><i class="gbar"><i style="width:${c}%;background:${col}"></i></i></button></div>`;
}
function hurtStarters() {
  const d = E.depth(G.user), wouldStart = p => { const L = d[p.pos], last = L[E.STARTERS[p.pos] - 1]; return !last || p.ovr > last.ovr; };
  return E.roster(G.user).filter(p => p.inj).filter(wouldStart);
}
// The goal in as few words as possible: "Reach the conference title game" becomes "Conference title game"
const shortGoal = g => ({'Win the Super Bowl': 'Super Bowl', 'Reach the conference title game': 'Conference title game', 'Make the playoffs': 'Playoffs', 'Finish with a winning record': 'Winning record', 'Win at least 6 games': '6+ wins'})[g] || g;
// The biggest weakness so far this season: the stat where you rank worst in the league, and the positions behind it
function seasonIssue(season) {
  const R = (G.results[season] || []).filter(g => !g.po && g.ba && g.bh);
  if (R.length < 32) return null;
  const T = {};
  for (const t of E.teamList()) T[t] = {g: 0, pf: 0, pa: 0, py: 0, ry: 0, pya: 0, rya: 0, sk: 0, to: 0};
  const add = (t, me, op, pts, opp) => { const x = T[t]; x.g++; x.pf += pts; x.pa += opp; x.py += me.py || 0; x.ry += me.ry || 0; x.pya += op.py || 0; x.rya += op.ry || 0; x.sk += me.sk || 0; x.to += me.ints || 0; };
  for (const g of R) { add(g.a, g.ba, g.bh, g.as, g.hs); add(g.h, g.bh, g.ba, g.hs, g.as); }
  const M = [['Scoring', 'pf', false, v => `${v.toFixed(1)} points a game`, ['QB', 'WR', 'OT']], ['Points allowed', 'pa', true, v => `${v.toFixed(1)} points allowed a game`, ['CB', 'EDGE', 'S']],
    ['Passing game', 'py', false, v => `${Math.round(v)} pass yds a game`, ['QB', 'WR', 'TE']], ['Run game', 'ry', false, v => `${Math.round(v)} rush yds a game`, ['RB', 'IOL', 'OT']],
    ['Pass defense', 'pya', true, v => `${Math.round(v)} pass yds allowed a game`, ['CB', 'S', 'EDGE']], ['Run defense', 'rya', true, v => `${Math.round(v)} rush yds allowed a game`, ['DT', 'LB']],
    ['Pass protection', 'sk', true, v => `${v.toFixed(1)} sacks allowed a game`, ['OT', 'IOL']], ['Ball security', 'to', true, v => `${v.toFixed(1)} picks thrown a game`, ['QB']]];
  const per = (t, k) => T[t][k] / Math.max(1, T[t].g);
  let worst = null;
  for (const [label, k, low, fmt, pos] of M) {
    const mine = per(G.user, k), rank = E.teamList().filter(t => low ? per(t, k) < mine : per(t, k) > mine).length + 1;
    if (!worst || rank > worst.rank) worst = {label, rank, line: fmt(mine), pos};
  }
  const N = E.teamNeeds(), weakest = worst.pos.map(p => N.find(n => n.pos === p)).filter(Boolean).sort((a, b) => b.rank - a.rank)[0];
  worst.fix = weakest ? weakest.pos : worst.pos[0];
  return worst;
}
// Ordered by how much each one needs you: problems and offers first, then the season's scoreboard
function homeRowList(season) {
  const e = E.setExpectations(season), rows = [];
  const hurt = hurtStarters();
  if (hurt.length) rows.push(srow('hurt', 'Injured starters', `${hurt.length} out`, 'data-act="injurySheet"', 'bad'));
  if (tradeOpen()) { const n = (G.offers || []).length; rows.push(srow('trade', 'Trade offers', n ? `${n} waiting` : 'None yet', 'data-act="openInbox"', n ? 'hot' : '')); }
  const iss = (G.phase === 'season' || G.phase === 'deadline') && G.week >= 2 ? seasonIssue(season) : null;
  if (iss && iss.rank > 16) rows.push(srow('target', 'Biggest issue', `<span title="${esc(iss.line)}">${esc(iss.label)} · ${ordinalJ(iss.rank)}</span>`, `data-act="needPos" data-pos="${iss.fix}"`, iss.rank >= 25 ? 'bad' : ''));
  const fa = bestFreeAgent();
  if (fa) rows.push(srow('money', 'Free agents', `${fa.p.pos} ${ovrNum(fa.p)} available`, `data-act="faSheet" data-k="${fa.p.pos}"`, 'hot'));
  rows.push(srow('flag', 'Owner expects', `${esc(shortGoal(e.goal))} <span class="muted">· ${esc(E.ownerOf().n)}</span>`, 'data-act="ownerSheet"', G.mandate ? 'bad' : ''));
  { const F = E.fansOf(), gain = (F.log || []).filter(x => x.s === G.season).reduce((t, x) => t + x.dn, 0);
    rows.push(srow('fans', 'Fans', `${fanNum(F.n)}${gain ? ` <span class="${gain > 0 ? 'good' : 'bad'}">${gain > 0 ? '+' : '−'}${fanNum(Math.abs(gain))}</span>` : ''} · ${esc(E.fanLabel(F.mood))}`, 'data-act="fansSheet"', F.mood >= 75 ? 'good' : F.mood < 30 ? 'bad' : '')); }
  const lt = (G.leagueTrades || []).filter(x => x.s === season);
  if (lt.length) rows.push(srow('trade', 'Around the league', `<span title="${esc(lt[0].star)}">${esc(G.teams[lt[0].b].nick)} land ${esc(lastName(lt[0].star || 'a player'))}</span>`, 'data-act="leagueTrades"'));
  if (E.hireOpen()) { const S = E.staffOf(G.user); rows.push(srow('list', 'Coaching staff', `HC ${S.HC.rat} · OC ${S.OC.rat} · DC ${S.DC.rat}`, 'data-act="staffSheet"', G.week === 0 && G.season === 2026 ? 'hot' : '')); }
  const c = E.chemOf();
  rows.push(srow('chem', 'Locker room', E.chemLabel(c), 'data-act="chemSheet"', c >= 75 ? 'good' : c < 35 ? 'bad' : ''));
  { const N = (G.inbox || []).filter(m => !m.read).length; if ((G.inbox || []).length) rows.unshift(srow('list', 'Inbox', N ? `${N} new from your coach` : 'All read', 'data-act="inboxSheet"', N ? 'hot' : '')); }
  { const pr = E.pressNow(); if (pr) rows.unshift(srow('mic', 'Press conference', 'Reporters are waiting', 'data-act="pressSheet"', 'hot')); }
  { const rq = E.activeRequest(); if (rq) rows.unshift(srow('trade', 'Trade request', `${esc(G.players[rq[0]].n)} wants out`, `data-act="requestSheet" data-id="${rq[0]}"`, 'bad')); }
  return rows;
}
const urgentRow = r => /class="srow[^"]*\b(hot|bad)\b/.test(r);
// what needs you now, three at most. In your first weeks these are the first things to try instead
function needsYou(season) {
  const L = homeRowList(season).filter(urgentRow).slice(0, 3);
  return L.length ? `<div class="card slist needsyou"><div class="cardh"><h3>Needs you</h3></div>${L.join('')}</div>` : '';
}
// everything else about your team is here, folded, each with the one line worth knowing while it is closed
const homeFold = (k, title, line, body) => body ? `<details class="fold card hfold" data-fold="${k}" ${foldOpen(k)}><summary><span><b>${title}</b><span class="small muted">${line}</span></span></summary>${body}</details>` : '';
function homeFolds(season, extra) {
  const first = !!firstWeek(), rows = homeRowList(season), top = rows.filter(urgentRow).slice(0, 3), rest = first ? rows : rows.filter(r => !top.includes(r));
  const pr = G.week ? liveProj(season) : E.setExpectations(season), w = G.week ? pr.w : pr.wins;
  return `<div class="homeside">${homeFold('hseason', 'Season', `About ${Math.round(w)} wins · ${pct(pr.po)} to make the playoffs`, kpiStrip(season, G.week > 0) + goalsCard(season) + (extra || '') + resultsStrip(season) + divisionCard())}
    ${homeFold('hteam', 'Team', `Owner, fans, coaches and needs${first && top.length ? ` · ${top.length} waiting` : ''}`, `<div class="slist">${rest.join('')}</div>` + needsCard())}
    ${rewardsFold()}${homeFold('hnews', 'News', esc((G.news || [])[0] || ''), (G.phase === 'deadline' && !noTrades() ? deadlineTicker() : '') + activityCard())}</div>`;
}
function rewardsFold() {
  const sh = shotCard(), D = todayD(), open = !isSide(G) && !todayLog();
  return homeFold('hrewards', 'Rewards', `Level ${lvl().n}${sh ? ' · call your shot' : ''}${open ? ` · daily #${D.no} is open` : ''}`, gmStrip() + sh + (isSide(G) ? '' : dailyStrip()));
}
const homeTop = (kick, k) => `<section class="hero hometop"><div class="kicker">${kick}${helpBtn(k)}</div></section>`;
const homeBody = (season, extra) => `<div class="homegrid"><div class="homemain">${chaseBar()}${isSide(G) ? challengeCard() : ''}${nextGameCard() || `<div class="card nextgame"><h3>No game left before the playoffs</h3>${speedRow()}</div>`}${firstWeek() || needsYou(season)}</div>${homeFolds(season, extra)}</div>`;
// In season: the best unsigned player who would start for you at a position you need, if you can afford him
function bestFreeAgent() {
  if (!midseasonOpen() || G.phase === 'playoffs' || G.phase === 'offseason') return null;
  const d = E.depth(G.user), space = E.capSpace(G.user), NS = needSet();
  return E.faPool().filter(p => p.pos !== 'K' && p.pos !== 'P').map(p => { const st = d[p.pos][E.STARTERS[p.pos] - 1]; return {p, up: st ? p.ovr - st.ovr : p.ovr, price: E.midseasonPrice(p)}; })
    .filter(x => x.up >= 2 && x.price <= space && (NS.has(x.p.pos) || x.up >= 5)).sort((a, b) => b.up - a.up)[0] || null;
}
const fanNum = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n);
function hofSheet() {
  const H = (G.hof || []).slice().reverse(), R = G.retiredNums || [];
  const act = Object.values(G.players).filter(p => G.teams[p.tm]).map(p => [p, E.hofCase(p)]).filter(x => x[1] >= 26).sort((a, b) => b[1] - a[1]).slice(0, 12);
  modal(`<div class="sheeth"><div><div class="kicker">The league</div><h3>Hall of Fame</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <h4 class="sub">${esc(G.teams[G.user].nick)} retired numbers</h4>
    ${R.length ? `<div>${R.map(x => `<span class="retnum"><b>${esc(lastName(x.n))}</b><span class="small muted">${x.pos} · ${x.s}</span></span>`).join('')}</div>` : '<p class="small muted">None yet. A player with a strong case who retires after two or more seasons with you gets his number retired.</p>'}
    <h4 class="sub">Active players on the way</h4>
    ${act.map(([p, sc]) => `<div class="hofrow" data-act="player" data-id="${p.id}"><span>${esc(p.n)} <span class="small muted">${p.pos} · ${esc(G.teams[p.tm].abbr || p.tm)} · ${Math.floor(p.age)}</span></span><span class="small ${sc >= 60 ? 'gold' : sc >= 42 ? 'good' : 'muted'}">${esc(E.hofLabel(sc))}</span></div>`).join('') || '<p class="small muted">Nobody has a case yet.</p>'}
    ${H.length ? `<h4 class="sub">Inducted</h4>${H.map(x => `<div class="hofrow"><span>${esc(x.n)} <span class="small muted">${x.pos} · ${esc(x.t)}</span></span><span class="small ${x.first ? 'gold' : 'muted'}">${x.first ? 'First ballot' : 'Retired'} ${x.s}</span></div>`).join('')}` : ''}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
function fansSheet() {
  const F = E.fansOf(), log = (F.log || []).slice(-12).reverse(), att = E.attendance(), gain = (F.log || []).filter(x => x.s === G.season).reduce((t, x) => t + x.dn, 0);
  modal(`<div class="sheeth"><div><div class="kicker">${esc(G.teams[G.user].name)}</div><h3>The fans</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="fanhero"><div><b class="num">${fanNum(F.n)}</b><span>Fan base${gain ? ` · <span class="${gain > 0 ? 'good' : 'bad'}">${gain > 0 ? '+' : '−'}${fanNum(Math.abs(gain))} this season</span>` : ''}</span></div>
      <div><b>${esc(E.fanLabel(F.mood))}</b><span>Mood ${Math.round(F.mood)}/100</span></div><div><b class="num">${att}%</b><span>Home attendance</span></div></div>
    <div class="fanbar" aria-hidden="true"><i style="width:${F.mood}%"></i></div>
    <p class="small muted">Wins, big signings and keeping your stars grow the base. Losing, selling and trading fan favorites shrink it. A fired-up crowd is worth a little at home${E.ownerOf().type === 'fans' ? ', and your owner judges you by it' : ''}.</p>
    ${log.length ? `<h4 class="sub">What moved them</h4>${log.map(x => `<div class="confline"><b class="${x.dn >= 0 ? 'good' : 'bad'}">${x.dn >= 0 ? '+' : '−'}${fanNum(Math.abs(x.dn))}</b><span>${esc(x.why)}</span><span class="small muted">${x.s}</span></div>`).join('')}` : '<p class="small muted">Nothing yet. Play some games.</p>'}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// the podium: one question, three answers, and what each one would do before you say it
function pressSheet() {
  const p = E.pressNow(); if (!p) { closeModal(); return; }
  const chip = (k, v, l) => v ? `<span class="tag ${v > 0 ? 'good' : 'bad'}">${l} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>` : '';
  modal(`<div class="sheeth"><div><div class="kicker">Press conference · ${G.season}${G.week ? ` · Week ${G.week}` : ''}</div><h3>${esc(p.q)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="pressopts">${p.opts.map((o, i) => { const fx = E.pressFx(i) || {}; return `<button class="pressopt" data-act="pressAns" data-k="${i}"><b>"${esc(o.t)}"</b><span class="pfx">${chip('chem', fx.chem, 'Locker room')}${chip('conf', fx.conf, 'Owner')}${chip('fans', fx.fans, 'Fans')}${!fx.chem && !fx.conf && !fx.fans ? '<span class="small muted">Plays it safe</span>' : ''}</span></button>`; }).join('')}</div>
    <p class="small muted">Skip it and the question goes away next week. Promises are remembered at the end of the year.</p>`, true);
}
function ownerSheet() {
  const s = G.season, e = E.setExpectations(s);
  const log = (G.confLog || []).slice(-8).reverse();
  modal(`<div class="sheeth"><div><div class="kicker">${s} · #${e.rank} roster</div><h3>The owner</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="goal"><span class="kicker">Front office expects</span><b>${esc(e.goal)}</b></div>
    <div class="ownertype"><span class="tag gold">${esc(E.ownerOf().n)} owner</span><span class="small muted">${esc(E.ownerOf().d)}</span></div>
    ${G.promise && G.promise.s === s ? `<div class="ownertype"><span class="tag warn">Promise</span><span class="small muted">${esc(G.promise.t)} at the podium. He will remember at the end of the year.</span></div>` : ''}
    ${G.mandate ? `<div class="verdict bad">Hot seat: ${esc(G.mandate.goal.toLowerCase())} in ${G.mandate.season} or you are fired.</div>` : ''}
    ${confMeter()}
    ${log.length ? `<h4 class="sub">What moved it</h4>${log.map(x => `<div class="confline"><b class="${x.d >= 0 ? 'good' : 'bad'}">${x.d >= 0 ? '+' : ''}${x.d}</b><span>${esc(x.why)}</span><span class="small muted">${x.s}</span></div>`).join('')}` : '<p class="small muted">Win, hit your goal and make good trades to raise it. Losing streaks and bad deals lower it.</p>'}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// Season goals: three a season on top of the owner's, each with live progress
function goalsList(season) {
  return `<div class="goallist">${E.goalStatus(season).map(x => `<div class="goalrow ${x.done ? 'done' : x.fail ? 'fail' : ''}"><span class="gmark" aria-hidden="true">${x.done ? '✓' : x.fail ? '×' : ''}</span><b>${esc(x.t)}</b><span class="small muted">${x.done ? 'Done' : x.fail ? `Missed${x.line ? ' · ' + esc(x.line) : ''}` : esc(x.line)}</span></div>`).join('')}</div>`;
}
function goalsSheet() {
  modal(`<div class="sheeth"><div><div class="kicker">${G.season} · on top of the owner's goal</div><h3>Season goals</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${goalsList(G.season)}
    <p class="small muted">Each one you hit raises the owner's confidence when the season ends and counts on your résumé.</p>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// The locker room: what it is worth on Sundays and what moved it
function chemSheet() {
  const c = E.chemOf(), e = E.chemEdge(), col = c >= 55 ? 'var(--good)' : c >= 35 ? 'var(--warn)' : 'var(--bad)';
  const log = (G.chemLog || []).slice(-8).reverse();
  modal(`<div class="sheeth"><div><div class="kicker">${Math.abs(e) < .05 ? 'No effect on games' : `${e > 0 ? '+' : '−'}${Math.abs(e).toFixed(1)} points a game`}</div><h3>Locker room: ${E.chemLabel(c)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="chemmeter"><i style="width:${c}%;background:${col}"></i></div>
    ${log.length ? `<h4 class="sub">What moved it</h4>${log.map(x => `<div class="confline"><b class="${x.d >= 0 ? 'good' : 'bad'}">${x.d >= 0 ? '+' : ''}${x.d}</b><span>${esc(x.why)}</span><span class="small muted">${x.s}</span></div>`).join('')}` : ''}
    <h4 class="sub">What it does</h4>
    <div class="chemfx">
      <div><b class="${e > .05 ? 'good' : e < -.05 ? 'bad' : ''}">${Math.abs(e) < .05 ? 'Even' : `${e > 0 ? '+' : '−'}${Math.abs(e).toFixed(1)} pts`}</b><span>In every game. A tight room plays for each other; a fractured one does not.</span></div>
      <div><b class="${E.chemPrice() < 0 ? 'good' : E.chemPrice() > 0 ? 'bad' : ''}">${E.chemPrice() === 0 ? 'Even' : `${E.chemPrice() > 0 ? '+' : '−'}${Math.abs(E.chemPrice())}%`}</b><span>On contracts. Players talk: your own free agents and outside free agents ask ${E.chemPrice() < 0 ? 'less' : E.chemPrice() > 0 ? 'more' : 'the usual'} to sign with you.</span></div>
      <div><b class="${c < 35 ? 'bad' : ''}">${c < 35 ? 'Risk' : 'Calm'}</b><span>Trade requests. ${c < 35 ? 'With the room this low, unhappy veterans may ask to be traded.' : 'Below Uneasy, unhappy veterans may ask to be traded.'}</span></div>
    </div>
    <p class="small muted">Wins build it. Trading away or cutting players the room trusts costs it, veterans and captains most of all. Landing a star lifts everyone.</p>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// Messages: what your coach wants you to know. Opening the inbox marks them read.
function inboxSheet() {
  const all = G.inbox || [], recent = m => m.s === G.season && m.w >= G.week - 1;
  // a button only when it still leads somewhere: no "Open trades" after the deadline, no free agents when the market is shut
  const live = a => a && a.act && !(a.act === 'tradeTab' && !tradeOpen()) && !(a.act === 'faSheet' && !midseasonOpen() && G.phase !== 'offseason');
  const LBL = {faSheet: 'Find a free agent', coachPlan: 'Talk to coach', depthOpen: 'Depth chart', tradeTab: 'Open trades'};
  const S = E.staffOf(G.user), who = f => f === 'Coach' && S ? `Coach ${esc(lastName(S.HC.n))}` : esc(f);
  const card = m => { const a = m.act || {}; return `<div class="mail ${m.read ? '' : 'new'}"><div class="mailh"><b>${who(m.from)}</b><span class="small muted">${m.s !== G.season ? m.s + ' · ' : ''}${m.w ? `Week ${m.w}` : 'Offseason'}</span></div><p>${esc(m.t)}</p>${live(a) ? `<button class="btn sm go" data-act="${a.act}" ${a.k ? `data-k="${esc(a.k)}"` : ''} ${a.id ? `data-id="${esc(a.id)}"` : ''}>${LBL[a.act] || 'Open'}</button>` : ''}</div>`; };
  const line = m => `<div class="mline"><b>${who(m.from)}</b><span>${esc(m.t)}</span><em class="small muted">${m.w ? `Wk ${m.w}` : m.s}</em></div>`;
  const now = all.filter(m => recent(m) || !m.read).slice(0, 6), seen = new Set(now), old = all.filter(m => !seen.has(m)).slice(0, 25);
  for (const m of all) m.read = 1;
  persist();
  modal(`<div class="sheeth"><div><div class="kicker">${now.length ? `${now.length} new` : 'Nothing new'}</div><h3>Inbox</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${now.length ? `<div class="mails">${now.map(card).join('')}</div>` : '<p class="muted">No new messages. Your coach writes when something needs you.</p>'}
    ${old.length ? `<details class="fold" data-fold="mailold" ${foldOpen('mailold')}><summary>Earlier <span class="small muted">${old.length}</span></summary><div class="mlines">${old.map(line).join('')}</div></details>` : ''}`);
  render();
}
// A player asks out: why, what it costs while it lasts, and the three ways to settle it
function requestSheet(id) {
  const p = G.players[id], r = (G.requests || {})[id]; if (!p || !r) return;
  modal(`<div class="sheeth"><div><div class="kicker">Trade request · Week ${r.w}</div><h3>${esc(p.n)} wants out</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="dealhead">${face(p, 'sm')}<span class="small muted">${p.pos} · ${Math.floor(p.age)} · <b class="${oc(p.ovr)}">${p.ovr}</b> · ${money(p.cap)} thru ${p.end}</span></div>
    <p class="lead">${esc(r.why)}.</p>
    <p class="small muted">Until it is settled the locker room loses a point each week, and teams offer about 8% less, because they know he wants out. He is on your trade block.</p>
    <div class="planopts">
      ${tradeOpen() ? `<button class="planopt" data-act="findTrades" data-id="${id}"><span class="pot"><b>Shop him</b></span><span class="small muted">See what teams would give for him now.</span></button>` : ''}
      <button class="planopt" data-act="requestTalk" data-id="${id}" ${r.talked ? 'disabled' : ''}><span class="pot"><b>Talk him down</b>${r.talked ? '<span class="tag">Tried</span>' : ''}</span><span class="small muted">One try. Works best when the room is good and he is not being benched.</span></button>
      <button class="planopt" data-act="requestRefuse" data-id="${id}"><span class="pot"><b>Tell him no</b></span><span class="small muted">He stays. The room takes a hit now and he plays a little flat for a few weeks.</span></button>
    </div>
    <div class="row end"><button class="btn" data-act="closeModal">Later</button></div>`);
}
// Every trade around the league this season, newest first
const gradePill = g => g ? `<span class="grade g${g[0]}">${esc(g)}</span>` : '';
function leagueTradesSheet() {
  const L = (G.leagueTrades || []).filter(x => x.s === G.season);
  modal(`<div class="sheeth"><div><div class="kicker">${G.season} · ${L.length} trade${L.length === 1 ? '' : 's'}</div><h3>Around the league</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${L.map(x => `<div class="ltrade"><div class="ltop">${badge(x.b, 1)}<b>${esc(G.teams[x.b].nick)}</b><span class="small muted">get</span>${gradePill(x.gb)}<span class="small muted ltwhen">${esc(x.when)}</span></div>
      <div class="lside"><span>${x.aGives.map(esc).join(', ')}</span></div>
      <div class="ltop">${badge(x.a, 1)}<b>${esc(G.teams[x.a].nick)}</b><span class="small muted">get</span>${gradePill(x.ga)}</div><div class="lside"><span>${x.bGives.map(esc).join(', ')}</span></div>${x.take ? `<p class="small muted ltake">${esc(x.take)}</p>` : ''}</div>`).join('') || '<p class="muted">No trades yet this season.</p>'}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// A bidding war for one of your players: who dropped out where, and who won
function bidSheet(id) {
  const r = E.biddingWar(id), p = G.players[id];
  if (!r || !r.winner) { popup('Bidding war', 'Not enough bidders', vban('warn', 'Only one team is really in', r && r.bids.length ? `The ${tname(r.bids[0].t)} want ${p.n}, but nobody is pushing them. Take their offer on the block, or wait.` : `Nobody is pushing for ${p.n} right now.`)); return; }
  const w = r.winner; UI.bidWin = w;
  modal(`<div class="sheeth"><div><div class="kicker">Bidding war · ${esc(p.n)}</div><h3>The ${esc(tname(w.t))} win it</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${vban('yes', `The ${tname(w.t)} outbid ${r.bids.length - 1} team${r.bids.length > 2 ? 's' : ''}`, `They beat the ${tname(w.beat)}, who dropped out last.`)}
    <div class="lbl">Dropped out</div><div class="bidout">${w.rounds.slice().reverse().map(x => `<span class="tag">${badge(x.t, 1)} ${esc(G.teams[x.t].nick)}</span>`).join('')}</div>
    <div class="pkdeal"><div><div class="lbl">You send</div>${assetGroup(w.give)}</div><div class="pkarrow" aria-hidden="true">→</div><div><div class="lbl">You get</div>${assetGroup(w.get)}</div></div>
    <div class="row end"><button class="btn ghost" data-act="closeModal">Keep him</button><button class="btn go" data-act="bidTake">Take the winning bid</button></div>`, true);
}
function injurySheet() {
  const c = injuryCard();
  modal(`<div class="sheeth"><div><div class="kicker">Backups moved up on their own</div><h3>Injuries</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${c ? c.replace('<div class="card injcard">', '<div class="injcard">').replace(/<div class="cardh"><h3>Injured starters<\/h3>.*?<\/div>/, '') : '<p class="muted">Nobody important is hurt.</p>'}
    <div class="row end"><button class="btn" data-act="rview" data-k="lineup">Depth chart</button><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}

// ---------- home by phase ----------
const homeFoot = () => `<div class="homefoot"><button class="btn ghost sm" data-act="guide">How to play</button><button class="btn ghost sm dangertxt" data-act="switchTeam">New team</button></div>`;
function renderHome() {
  // during the season the page is built from the same few parts; everywhere else the rewards and the news come last
  const own = (G.phase === 'preseason' || G.phase === 'season' || G.phase === 'deadline');
  const act = own ? '' : activityCard();
  return (isSide(G) ? dailyStrip() : '') + renderHome0() + (own ? '' : `<div class="actwrap">${rewardsFold()}${homeFold('hnews', 'News', esc((G.news || [])[0] || ''), act)}</div>`) + (G.phase === 'offseason' ? '' : homeFoot());
}
function renderHome0() {
  const p = G.phase;
  if (p === 'preseason' || p === 'season') return G.week > 0 ? homeSeason() : homePre();
  if (p === 'deadline') return homeDeadline();
  if (p === 'playoffs') return homePlayoffs();
  if (p === 'seasondone') return homeSeasonDone();
  if (p === 'offseason') return ({progress: homeProgress, resign: homeResign, fa: homeFA, draft: homeDraft, review: homeReview, cutdown: homeCutdown})[G.step]();
  if (p === 'final') return homeFinal();
}
const poShort = r => /wild/i.test(r) ? 'WC' : /div/i.test(r) ? 'DIV' : /conf|champ/i.test(r) ? 'CONF' : /super/i.test(r) ? 'SB' : esc(r);
// Your games so far as small tappable results; each opens the box score
function resultsStrip(season) {
  const L = userGames(season);
  if (!L.length) return '';
  return `<div class="card resstrip"><div class="cardh"><h3>Your games</h3></div><div class="rstrip">${L.map(gameChip).join('')}</div></div>`;
}
const gameChip = g => {
    const home = g.h === G.user, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h, r = us > them ? 'w' : 'l';
    return `<button class="rchip ${r}" data-act="box" data-k="${gameKey(g)}" data-s="${G.season}"><b>${r.toUpperCase()}</b><span class="num">${us}-${them}</span><em>${home ? 'vs' : 'at'} ${esc(opp)}</em><em>${g.po ? poShort(g.po) : 'Wk ' + g.wk}</em></button>`;
};
// ---------- one game at a time ----------
// Optional: instead of simming to the deadline or the end, play the next game and see how it went.
// Three speeds, always the same three: on until something needs you, one week, or straight through.
const speedRow = () => { const pre = G.phase !== 'deadline' && G.week < E.DEADLINE_WEEK;
  return `<div class="speeds"><button class="btn go lg playbtn" data-act="playOn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>Play</button>
    <p class="small muted">Plays week after week and stops when something needs you. <button class="linkbtn" data-act="stopsSheet">Change</button></p>
    <div class="spd3"><button class="btn" data-act="playWeek">Just Week ${G.week + 1}</button><button class="btn" data-act="playWeek" data-pt="1" data-watch="1">Watch live</button><button class="btn" data-act="${pre ? 'toDeadline' : 'simRest'}">${pre ? (noTrades() ? 'To midseason' : 'To deadline') : 'To the end'}</button></div></div>`; };
// Your next opponent and your division, for following the season one game at a time
// the injury report both teams file before the game: who is out, who is a game-time decision
function injReport(me, opp) {
  const tone = {Questionable: 'warn', Doubtful: 'bad', Out: 'bad', Season: 'bad'}, word = {Season: 'Out for season'};
  const side = t => { const L = E.injuryReport(t).filter(x => x.ovr >= 70).slice(0, 4); if (!L.length) return '';
    return `<div class="irside"><span class="kicker">${esc(G.teams[t].nick)}</span>${L.map(x => `<span class="irrow"><b>${esc(lastName(x.n))}</b> <span class="muted">${x.pos} ${x.ovr}</span> <span class="tag ${tone[x.s] || ''}">${esc(word[x.s] || x.s)}</span><span class="small muted">${esc(x.type)}</span></span>`).join('')}</div>`; };
  const a = side(me), b = side(opp);
  return a || b ? `<div class="irep"><div class="irh small muted">Injury report</div><div class="irgrid">${a}${b}</div></div>` : '';
}
function previewCard(opp, home, title, sub, neutral) {
  const M = E.matchup(opp, home), pc = Math.round((neutral ? 1 - E.homeWinP(G.user, opp, true) : M.p) * 100);
  UI.nextOpp = {opp, home, w: G.week + 1};
  const me = G.teams[G.user], th = G.teams[opp];
  const myStar = E.roster(G.user).filter(x => !x.inj).sort((a, b) => b.ovr - a.ovr)[0];
  const side = (t, ovr, star, right) => `<div class="pvside ${right ? 'r' : ''}">${badge(t)}<b>${esc(G.teams[t].nick)}</b><span class="small muted">${rec(t)} · ${ovr} OVR</span>${star ? `<span class="small">${esc(lastName(star.n))} <span class="muted">${star.pos} ${ovrNum(star)}</span></span>` : ''}</div>`;
  const facts = [M.last ? `Last meeting: ${M.last.h === G.user ? (M.last.hs > M.last.as ? 'W' : 'L') : (M.last.as > M.last.hs ? 'W' : 'L')} ${Math.max(M.last.hs, M.last.as)}-${Math.min(M.last.hs, M.last.as)}` : '',
  ].filter(Boolean);
  const ir = injReport(G.user, opp);
  const key = (f, cls, kick) => `<div class="ngkey ${cls}"><span class="kicker">${kick}</span><b>${esc(f.label)}</b><span class="ngnums"><b>${f.mine}</b> vs ${f.theirs}</span></div>`;
  const ng = G.phase !== 'playoffs' && E.seasonGames(G.season).find(x => x[0] > G.week && ((x[1] === opp && x[2] === G.user) || (x[2] === opp && x[1] === G.user)));
  const pt = ng && E.primeOf(G.season, ng[0], ng[1], ng[2]);
  return `<div class="card nextgame${pt ? ' prime' : ''}"><div class="cardh"><h3>${esc(title)}</h3><span class="small muted">${esc(sub || '')}</span></div>
    ${pt ? `<div class="ptline"><span class="ptlive">National TV</span><b>${esc(pt.n)}</b></div>` : ''}
    <div class="pvhead">${side(G.user, M.me, myStar)}<div class="pvmid"><b class="num ${pc >= 55 ? 'good' : pc <= 45 ? 'bad' : ''}">${pc}%</b><span class="small muted">${neutral ? 'neutral field' : home ? 'at home' : 'on the road'}</span></div>${side(opp, M.them, M.star, true)}</div>
    <div class="pvbar" aria-hidden="true"><i style="width:${pc}%"></i></div>
    ${G.phase !== 'playoffs' ? speedRow() : ''}
    <details class="fold" data-fold="ngmore" ${foldOpen('ngmore')}><summary>Scouting report</summary>${pt ? `<p class="small muted">${esc(pt.at)} · fans react 50% more</p>` : ''}${ir}
    <div class="ngkeys">${M.best.edge > 0 ? key(M.best, 'good', 'Your edge') : ''}${M.worst.edge < 0 ? key(M.worst, 'bad', 'Their edge') : ''}</div>
    ${(() => { const r = E.relOf(opp).v; return G.phase !== 'playoffs' && (r <= -10 || E.rivalGM() === opp) ? `<p class="small gmquote">“${esc(E.preGameTalk(opp))}” <span class="muted">${esc(E.gmName(opp))}, their GM</span></p>` : ''; })()}
    ${stakesLine(opp)}${facts.length ? `<p class="small muted pvfacts">${facts.map(esc).join(' · ')}</p>` : ''}
    ${planLineFor(opp)}</details></div>`;
}
// What is riding on the next game, in one line: the storyline and how a win or a loss moves your playoff odds
function stakesLine(opp) {
  if (G.phase === 'playoffs' || !UI.nextOpp) return '';
  const key = `${G.season}-${G.week}-${opp}`;
  if (!UI.stakes || UI.stakes.key !== key) UI.stakes = {key, v: E.gameStakes(UI.nextOpp.w, opp)};
  const S = UI.stakes.v; if (!S.tags.length && S.win == null) return '';
  if (S.win != null) S.now = Math.min(Math.max(liveProj(G.season).po, S.loss), S.win);
  if (!S.tags.length && !(S.swing >= .04)) return '';
  const big = S.swing >= .12 || S.tags.some(t => /Must win|clinch|Division lead/.test(t));
  const P = v => `${Math.round(v * 100)}%`;
  return `<div class="stakes ${big ? 'big' : ''}">${S.tags.length ? `<b>${esc(S.tags[0])}</b>${S.tags.slice(1).map(t => `<span class="small muted">${esc(t)}</span>`).join('')}` : ''}${S.win != null && S.now > .015 && S.now < .985 && S.swing >= .04 ? `<span class="stodds"><span>Playoff odds now <b class="num">${P(S.now)}</b></span><span>With a win <b class="num good">${P(S.win)}</b></span><span>With a loss <b class="num bad">${P(S.loss)}</b></span></span>` : ''}</div>`;
}
function nextGameCard() {
  const s = G.season, games = E.seasonGames(s).filter(([w, a, h]) => w > G.week && (a === G.user || h === G.user));
  const g = games[0];
  if (!g || G.phase === 'playoffs' || G.phase === 'seasondone') return '';
  const [w, a, h] = g, home = h === G.user, opp = home ? a : h, bye = w > G.week + 1;
  if (w) return previewCard(opp, home, `Week ${w}: ${home ? 'vs' : 'at'} ${G.teams[opp].nick}`, bye ? `bye in Week ${G.week + 1}` : '');
  const tr = E.teamRating(opp).ovr, M = E.matchup(opp, home), pc = Math.round(M.p * 100);
  UI.nextOpp = {opp, home, w};
  const key = (f, cls, kick) => `<div class="ngkey ${cls}"><span class="kicker">${kick}</span><b>${esc(f.label)}</b></div>`;
  return `<div class="card nextgame"><div class="cardh"><h3>Next game</h3><span class="small muted">Week ${w}${bye ? ` · bye in Week ${G.week + 1}` : ''}</span></div>
    <div class="ngrow">${badge(opp)}<span class="ngmain"><b>${home ? 'vs' : 'at'} ${esc(G.teams[opp].nick)}</b><span class="small muted">${rec(opp)} · ${tr} OVR${M.star ? ` · watch ${esc(lastName(M.star.n))} (${M.star.pos} ${ovrNum(M.star)})` : ''}</span></span><span class="ngodds ${pc >= 55 ? 'good' : pc <= 45 ? 'bad' : ''}"><b class="num">${pc}%</b><span class="small muted">to win</span></span></div>
    <div class="ngkeys">${M.worst.edge < 0 ? key(M.worst, 'bad', 'Watch out') : ''}${M.best.edge > 0 ? key(M.best, 'good', 'Lean on') : ''}</div>
    ${planLineFor(opp)}</div>`;
}
// The full game plan: every unit against theirs, who is hurt, and what you can still do about it
function matchSheet() {
  const N = UI.nextOpp; if (!N) return;
  const {opp, home, w} = N, M = E.matchup(opp, home), pc = Math.round(M.p * 100), mineHurt = hurtStarters();
  const bar = f => { const lo = Math.min(f.mine, f.theirs) - 6, span = Math.max(12, Math.max(f.mine, f.theirs) - lo + 2);
    return `<div class="mrowx"><div class="mlab"><span>${esc(f.label)}</span><b class="${f.edge > 1 ? 'good' : f.edge < -1 ? 'bad' : ''}">${f.edge > 1 ? 'Edge: you' : f.edge < -1 ? 'Edge: them' : 'Even'}</b></div>
      <div class="mbars"><span class="small">You</span><i class="mine" style="width:${(f.mine - lo) / span * 100}%"></i><b class="num">${f.mine}</b></div><div class="mbars"><span class="small">Them</span><i style="width:${(f.theirs - lo) / span * 100}%"></i><b class="num">${f.theirs}</b></div></div>`; };
  const tips = [];
  if (M.worst.edge <= -2) tips.push(`<div class="trow"><div class="pmain"><b>Their edge: your ${esc(M.worst.name)}</b><div class="psub">Your weakest starter there is at ${M.weakPos.pos} (${M.weakPos.ovr}). Expect them to attack it.</div></div></div>`);
  if (mineHurt.length) tips.push(`<div class="trow"><div class="pmain"><b>${mineHurt.length} starter${mineHurt.length !== 1 ? 's' : ''} out</b><div class="psub">${mineHurt.map(p => `${esc(lastName(p.n))} (${p.pos})`).join(', ')}</div></div><button class="btn sm" data-act="faSheet" data-k="${mineHurt[0].pos}">Replace</button></div>`);
  if (M.best.edge > 1) tips.push(`<div class="trow"><div class="pmain"><b>Lean on your ${esc(M.best.name)}</b><div class="psub">It is ${plu(M.best.edge, 'point')} better than what they line up against it.</div></div></div>`);
  if (M.theirHurt.length) tips.push(`<div class="trow"><div class="pmain"><b>They are banged up</b><div class="psub">${M.theirHurt.map(p => `${esc(p.n)} (${p.pos} ${ovrNum(p)})`).join(', ')} out.</div></div></div>`);
  if (pc < 45) tips.push(`<div class="trow"><div class="pmain"><b>You are the underdog</b><div class="psub">${tradeOpen() ? 'A trade or a signing before kickoff can swing it.' : 'A free-agent signing before kickoff can still help.'}</div></div></div>`);
  modal(`<div class="sheeth"><div><div class="kicker">${w ? `Week ${w}` : 'Playoffs'} · ${home ? 'home' : 'away'} · <b class="${pc >= 55 ? 'good' : pc <= 45 ? 'bad' : ''}">${pc}% to win</b></div><h3>Game plan: ${home ? 'vs' : 'at'} ${esc(G.teams[opp].name)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${planPicker(opp)}
    <h4 class="sub">The matchup</h4>
    <div class="matchgrid">${M.fights.map(bar).join('')}</div>
    ${tips.length ? `<h4 class="sub">What you can do</h4><div class="plist">${tips.join('')}</div>` : ''}
    ${M.last ? `<p class="small muted">Last time: ${(() => { const g = M.last, me = g.h === G.user ? g.hs : g.as, op = g.h === G.user ? g.as : g.hs; return `${me > op ? 'won' : 'lost'} ${me}-${op} in Week ${g.wk}`; })()}.</p>` : ''}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// Pick how you attack and how you defend. The coach's read is marked; every choice shows what it does to your odds.
// The plan is for this game only: next week the coach makes a new read, unless you tell him to keep yours.
function planNow(opp) { const A = E.planAdvice(opp), g = G.gp && G.gp.off ? G.gp : null; return {A, off: g ? g.off : A.off, def: g ? g.def : A.def, agg: (g && g.agg) || 'coach', mine: !!g, lock: !!(g && g.lock)}; }
function planPicker(opp) {
  const P = planNow(opp), A = P.A, pctS = v => { const n = Math.round(v * 100); return n > 0 ? `+${n}%` : n < 0 ? `−${-n}%` : '±0'; };
  const side = (k, title) => `<div class="gpside"><div class="gphead"><b>${title}</b><span class="small muted">${esc(E.GAME_PLANS[k][P[k]].d)}</span></div><div class="gpopts">${Object.keys(E.GAME_PLANS[k]).map(c => `<button class="gpopt ${P[k] === c ? 'on' : ''}" data-act="gpSet" data-k="${k}" data-v="${c}" aria-pressed="${P[k] === c}"><b>${esc(E.GAME_PLANS[k][c].n)}</b><span class="gpodds ${A.odds[k][c] > .004 ? 'good' : A.odds[k][c] < -.004 ? 'bad' : 'muted'}">${pctS(A.odds[k][c])}</span>${A[k] === c ? '<span class="gpcoach">Coach</span>' : ''}</button>`).join('')}</div>
    <p class="small gpwhy"><b>Coach:</b> ${esc(A.why[k][A[k]])}</p></div>`;
  return `<div class="card gpcard"><div class="cardh"><h3>Your game plan</h3>${P.mine ? '<button class="linkbtn" data-act="gpCoach">Go with the coach</button>' : '<span class="tag good">Coach’s call</span>'}</div>
    ${side('off', 'On offense')}${side('def', 'On defense')}
    <div class="gpside"><div class="gphead"><b>Fourth downs</b><span class="small muted">${{safe: 'Punt and kick unless the game is on the line', coach: 'Your coach decides from the score, clock and spot', bold: 'Go for it on short yardage and in no-man’s land'}[P.agg]}</span></div><div class="gpopts">${[['safe', 'By the book'], ['coach', 'Coach’s feel'], ['bold', 'Aggressive']].map(([c, n]) => `<button class="gpopt ${P.agg === c ? 'on' : ''}" data-act="gpSet" data-k="agg" data-v="${c}" aria-pressed="${P.agg === c}"><b>${n}</b></button>`).join('')}</div></div>
    <p class="small muted">Their coach is likely to ${esc(E.GAME_PLANS.off[A.their.off].n.toLowerCase())} and ${esc(E.GAME_PLANS.def[A.their.def].n.toLowerCase())}. Coaches adjust at halftime when the score calls for it.</p>
    <label class="gplock"><input type="checkbox" data-act="gpLock" ${P.lock ? 'checked' : ''}> Keep my plan every week</label></div>`;
}
function planLineFor(opp) {
  const P = planNow(opp);
  return `<button class="gpline" data-act="matchSheet"><span class="kicker">Game plan${P.mine ? '' : ' · coach’s call'}</span><b>${esc(E.GAME_PLANS.off[P.off].n)} <span class="muted">on offense</span> · ${esc(E.GAME_PLANS.def[P.def].n)} <span class="muted">on defense</span></b><span class="gpchange">Change ›</span></button>`;
}
function divisionCard() {
  const dv = E.divisions(), k = Object.keys(dv).find(x => dv[x].includes(G.user));
  if (!k) return '';
  return `<div class="card divcard"><div class="cardh"><h3>${k}</h3><button class="linkbtn" data-act="seg" data-seg="league" data-k="standings" data-go="league">All standings</button></div>
    ${dv[k].map((t, i) => { const r = E.record(t, G.season); return `<div class="divrow ${t === G.user ? 'me' : ''}"><span class="num muted">${i + 1}</span>${badge(t, 1)}<span class="dn">${esc(G.teams[t].nick)}</span><b class="num">${r.w}-${r.l}</b></div>`; }).join('')}</div>`;
}
// Your biggest holes: the grade, who starts there now, who is behind him, and one tap to find an upgrade
function needsCard() {
  if (!G.teams[G.user]) return '';
  const all = E.teamNeeds(), N = all.filter(n => n.level !== 'Low').slice(0, 3), d = E.depth(G.user);
  const L = N.length ? N : all.slice(0, 2);
  return `<div class="card needscard"><div class="cardh"><h3>Team needs</h3><button class="linkbtn" data-act="rview" data-k="needs">All positions</button></div>
    ${L.map(n => { const back = d[n.pos][E.STARTERS[n.pos]]; return `<button class="needrow" data-act="needPos" data-pos="${n.pos}"><span class="ng sm g${RANK_LETTER(n.rank)}">${RANK_LETTER(n.rank)}</span>
      <span class="nr-main"><b>${n.pos}</b><span class="small muted">${n.starters.map(p => esc(lastName(p.n))).join(', ') || '<span class="bad">Nobody starting</span>'}${back ? ` · next up ${esc(lastName(back.n))}` : ' · no backup'}</span></span>
      <span class="tag ${n.level === 'High' ? 'bad' : n.level === 'Medium' ? 'warn' : ''}">${N.length ? n.level : 'OK'}</span></button>`; }).join('')}
    ${N.length ? '' : '<p class="small muted">No big holes. These are your weakest spots.</p>'}</div>`;
}
// Home layout: on a computer, the next game and your to-do list on the left, needs and the division on the right.
// On a phone the cards fall into one column in order of importance: next game, to-do, needs, results, division.
// What happened around the league since you last looked. New items are marked, then count as seen.
function activityCard() {
  const N = G.news || []; if (!N.length) return '';
  // new = everything that happened since your last step forward (a game, a sim, a wave, a pick)
  const fresh = Math.max(0, N.length - (G.newsMark == null ? N.length : G.newsMark));
  return `<div class="card activity o2"><div class="cardh"><h3>Recent activity</h3>${fresh ? `<span class="tag gold">${fresh} new</span>` : '<span class="small muted">Latest</span>'}</div>
    <ul class="news">${N.slice(0, 6).map((n, i) => `<li class="${i < fresh ? 'fresh' : ''}">${esc(n)}</li>`).join('')}</ul>
    ${N.length > 6 ? '<button class="linkbtn" data-act="wireSheet">All activity</button>' : ''}</div>`;
}
function wireSheet() {
  modal(`<div class="sheeth"><div><div class="kicker">${G.season}</div><h3>League wire</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <ul class="news">${(G.news || []).slice(0, 80).map(n => `<li>${esc(n)}</li>`).join('')}</ul><div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`);
}
const goalsCard = season => { const gs = E.goalStatus(season); return gs.length ? `<div class="card goalscard o2"><div class="cardh"><h3>Season goals</h3><span class="small muted">${gs.filter(x => x.done).length} of ${gs.length} done</span></div>${goalsList(season)}</div>` : ''; };
const userGameIn = (s, w) => (G.results[s] || []).find(g => !g.po && g.wk === w && (g.a === G.user || g.h === G.user));
function playWeek(watch) {
  const s = G.season, w = G.week + 1, mark = (G.injLog || []).length, wasDeadline = G.phase === 'deadline';
  closeModal(); funOf();
  const odds = nextOdds(), before = outlook(), call = G.fun.shot && G.fun.shot.key === shotKey() ? FUN.shot(G.fun.shot.id) : null;
  E.simWeek(w);
  G.phase = 'season';
  if (wasDeadline) { G.offers = []; UI.give = []; UI.get = []; }
  if (wasDeadline && !noTrades()) toast('The trade deadline has passed. Trades reopen in the offseason.');
  if (w === E.DEADLINE_WEEK) { G.phase = noTrades() ? 'season' : 'deadline'; E.updateConfidence('deadline'); E.refreshOffers(); UI.tview = null; }
  UI.proj = null;
  const last = w >= 18;
  const g = watch && userGameIn(s, w);
  const haul = collect(odds);
  if (last) finishRegular();
  persist();
  const after = () => { const due = dailyDue(); render(); if (!due) gameCard(s, w, mark, last, haul, before); else announce(haul, 'Season over'); };
  if (g) watchGame(g, `Week ${w}`, after, odds, call); else after();
}
function gameCard(s, w, mark, last, haul, before) {
  const g = userGameIn(s, w), r = E.record(G.user, s), k = E.streak(G.user, s);
  const hurt = (G.injLog || []).slice(mark).filter(x => G.players[x.id] && G.players[x.id].tm === G.user);
  const more = !last && G.phase === 'season';
  const next = more ? `<button class="btn go" data-act="playWeek"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>Week ${w + 1}</button>` : `<button class="btn go" data-act="closeModal">${G.phase === 'deadline' ? 'To the deadline' : 'Continue'}</button>`;
  if (!g) { modal(`<div class="sheeth"><div><div class="kicker">${s} · Week ${w}</div><h3>Bye week</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div><p class="muted">Rest week. Still ${r.w}-${r.l}.</p><div class="row end">${next}</div>`); return; }
  const home = g.h === G.user, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h, win = us > them;
  sfx(win ? 'win' : 'loss', winRun(s) - 1); if (win) { buzz(25); party(haul && haul.medals.length > 1 ? 80 : 30); }
  const all = [...(boxLines(g.ba) || []).map(x => ({...x, t: g.a})), ...(boxLines(g.bh) || []).map(x => ({...x, t: g.h}))];
  const mine = all.filter(x => x.t === G.user).sort((a, b) => gameScore(b.st) - gameScore(a.st))[0];
  modal(`<div class="sheeth"><div><div class="kicker">${s} · Week ${w}</div><h3>${win ? 'Win' : 'Loss'}${g.ot ? ' in overtime' : ''}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="gameres ${win ? 'w' : 'l'}"><div class="gteam">${badge(G.user)}<b class="num">${us}</b></div><span class="gvs">${home ? 'vs' : 'at'}</span><div class="gteam"><b class="num">${them}</b>${badge(opp)}</div></div>
    <div class="grec"><span><b class="num">${r.w}-${r.l}</b> record</span>${k ? `<span class="${k.win ? 'good' : 'bad'}">${k.win ? flameIco(FUN.heat(k.n)) : ''}${k.win ? 'W' : 'L'}${k.n} streak</span>` : ''}${r.l === 0 && r.w >= 3 ? `<span class="gold">${21 - r.w} from 21-0</span>` : ''}</div>
    ${haulCard(haul)}${movedLine(before)}
    ${G.daily && !G.kept ? starLine() : ''}
    ${mine && gameScore(mine.st) > 0 ? `<div class="potg">${face(G.players[mine.id], 'sm')}<div><div class="kicker">Your star</div><b>${esc(G.players[mine.id].n)}</b><div class="small">${perfLine(mine.st)}</div></div></div>` : ''}
    ${hurt.length ? `<button class="srow bad" data-act="injurySheet"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.hurt}</svg></span><span class="slabel">${esc(G.players[hurt[0].id].n)} hurt</span><span class="sval">${hurt.length > 1 ? `+${hurt.length - 1} more` : hurt[0].wk === 99 ? 'Season' : hurt[0].wk + ' wk'}</span><span class="chev" aria-hidden="true">›</span></button>` : ''}
    ${(() => { const L = (G.brkLog || []).filter(x => x.s === s && x.w === w && G.players[x.id] && G.players[x.id].tm === G.user);
      return L.map(x => `<button class="srow hot" data-act="player" data-id="${esc(x.id)}"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.target}</svg></span><span class="slabel">${esc(G.players[x.id].n)} is breaking out</span><span class="sval">${x.old} → ${x.now}</span></button>`).join(''); })()}
    ${planRecap(g)}
    ${afterGame()}${shotCard('mini')}
    <button class="linkbtn small" data-act="box" data-k="${gameKey(g)}" data-s="${s}">Full box score</button>
    <div class="row end">${more ? '<button class="btn" data-act="playOn">Play</button>' : ''}${next}</div>`);
  if (!calm()) { const [a, b] = $$('#layer .gameres b.num'); if (a && b) { countUp(a, 0, us, 700, v => v); countUp(b, 0, them, 700, v => v); } }
  haulPlay(haul);
}
// how your plan played: what you called, what it produced, and any adjustment the coach made
function planRecap(g) {
  const P = g.gp && g.gp[G.user]; if (!P) return '';
  const T = g.gp.tot && g.gp.tot[G.user], adj = (g.gp.adj || []).filter(x => x.t === G.user), them = g.gp[g.h === G.user ? g.a : g.h];
  const line = T ? `${T.py} passing yards, ${T.ry} rushing${T.sk ? `, sacked ${T.sk} time${T.sk !== 1 ? 's' : ''}` : ''}` : '';
  return `<div class="gprecap"><span class="kicker">Your game plan${P.mine ? '' : ' (coach’s call)'}</span><b>${esc(E.GAME_PLANS.off[P.off].n)} <span class="muted">on offense</span> · ${esc(E.GAME_PLANS.def[P.def].n)} <span class="muted">on defense</span></b>
    <span class="small muted">${esc(line)}${them ? ` · they called ${esc(E.GAME_PLANS.off[them.off].n.toLowerCase())}, ${esc(E.GAME_PLANS.def[them.def].n.toLowerCase())}` : ''}</span>
    ${adj.map(x => `<span class="small gold">${x.q === 3 ? 'At halftime' : 'In the fourth quarter'} the coach switched to ${esc(E.GAME_PLANS.off[x.to].n.toLowerCase())}.</span>`).join('')}</div>`;
}
function afterGame() {
  const dl = G.phase === 'deadline' ? `<button class="dlbanner sm" data-act="openInbox"><span class="dlmain"><span class="kicker">Trade deadline</span><b>Last chance to trade this season</b><span class="small">Trades close when you play Week ${E.DEADLINE_WEEK + 1}.</span></span><span class="dlgo">Trades ›</span></button>` : '';
  const left = !noTrades() && G.phase === 'season' && G.week < E.DEADLINE_WEEK && E.DEADLINE_WEEK - G.week <= 2 ? `<p class="small warn">Trade deadline in ${E.DEADLINE_WEEK - G.week} week${E.DEADLINE_WEEK - G.week !== 1 ? 's' : ''}.</p>` : '';
  const nx = E.seasonGames(G.season).filter(([w, a, h]) => w > G.week && (a === G.user || h === G.user))[0];
  let up = '';
  if (nx && G.week < 18) {
    const [w, a, h] = nx, home = h === G.user, opp = home ? a : h, M = E.matchup(opp, home), pc = Math.round(M.p * 100);
    UI.nextOpp = {opp, home, w};
    up = `<div class="upnext">${badge(opp, 1)}<span class="unmain"><span class="kicker">Next · Week ${w}</span><b>${home ? 'vs' : 'at'} ${esc(G.teams[opp].nick)} · ${pc}% to win</b>${M.worst.edge < 0 ? `<span class="small muted">Watch their ${esc(M.worst.k === 'pass' ? 'pass defense' : M.worst.k === 'run' ? 'run defense' : M.worst.k === 'pd' ? 'passing game' : 'run game')}</span>` : ''}</span><button class="btn sm" data-act="matchSheet">Set plan</button></div>`;
  }
  return dl + left + up;
}
// Starters who joined this offseason: signings, trades and draft picks
function newFaces(s) {
  const d = E.depth(G.user), st = new Set(E.POS_ORDER.flatMap(pos => d[pos].slice(0, E.STARTERS[pos]).map(p => p.id)));
  const ids = new Set([...(G.signings || []).filter(x => x.season === s).map(x => x.id), ...(G.trades || []).filter(t => t.season === s).flatMap(t => t.getIds || [])]);
  return E.roster(G.user).filter(p => st.has(p.id) && (ids.has(p.id) || (p.draft && p.end === s + 3 && p.how === 'Draft'))).sort((a, b) => b.ovr - a.ovr);
}
function homeSeason() {
  const k = E.streak(G.user, G.season), left = E.DEADLINE_WEEK - G.week;
  return homeTop(`${noTrades() ? 'No trades in this challenge' : left > 0 ? `<span class="${left <= 2 ? 'warn' : ''}">Trades close in ${plu(left, 'week')}</span>` : 'Trades are closed until the offseason'}${k && k.n >= 2 ? ` · ${k.win ? 'won' : 'lost'} ${k.n} straight` : ''}`, 'pre') + homeBody(G.season);
}
// Where the whole league is projected to finish, from 600 simulated seasons with today's rosters
function projAll(s) {
  const key = s + '-' + G.week + '-' + G.phase + '-' + (G.trades || []).length + '-' + E.teamRating(G.user).ovr.toFixed(1);
  if (!UI.projAll || UI.projAll.key !== key) UI.projAll = {key, v: E.project(s, 600)};
  return UI.projAll.v;
}
const projRec = w => { const x = Math.round(w); return `${x}-${17 - x}`; };
const pctS = p => p >= .995 ? '>99%' : p < .005 ? '<1%' : Math.round(p * 100) + '%';
function projCard(s) {
  const P = projAll(s), me = G.teams[G.user], ts = E.teamList();
  const div = ts.filter(t => G.teams[t].div === me.div).sort((a, b) => P[b].w - P[a].w || P[b].po - P[a].po);
  const conf = ts.filter(t => G.teams[t].conf === me.conf).sort((a, b) => P[b].po - P[a].po || P[b].w - P[a].w), seed = conf.indexOf(G.user) + 1;
  const fav = ts.slice().sort((a, b) => P[b].sb - P[a].sb).slice(0, 3), my = P[G.user], place = div.indexOf(G.user) + 1;
  const head = my.po >= .5 ? `Projected ${projRec(my.w)}: ${place === 1 ? `wins the ${esc(me.div)}` : `${ordinalJ(place)} in the ${esc(me.div)}`}, the ${ordinalJ(seed)} seed` : `Projected ${projRec(my.w)}: ${ordinalJ(place)} in the ${esc(me.div)}, outside the playoffs`;
  const row = t => `<div class="projrow${t === G.user ? ' me' : ''}">${badge(t, true)}<b>${esc(G.teams[t].nick)}</b><span class="num">${projRec(P[t].w)}</span><span class="small muted num">${pctS(P[t].po)}</span></div>`;
  return `<div class="card o3 projcard"><div class="cardh"><h3>Projected finish</h3><button class="btn sm ghost" data-act="projSheet">All 32 teams</button></div>
    <p class="projhead">${head}</p>
    <div class="projodds"><div><b class="num">${pctS(my.po)}</b><span>Playoffs</span></div><div><b class="num">${pctS(my.div)}</b><span>Division</span></div><div><b class="num">${pctS(my.sb)}</b><span>Super Bowl</span></div></div>
    <div class="projtbl"><div class="projrow hd"><span></span><span>${esc(me.div)}</span><span>Proj.</span><span>Playoffs</span></div>${div.map(row).join('')}</div>
    <p class="small muted">Title favorites: ${fav.map(t => `${esc(G.teams[t].nick)} ${pctS(P[t].sb)}`).join(' · ')}. From 600 simulated seasons with today's rosters.</p></div>`;
}
function projSheet() {
  const P = projAll(G.season), ts = E.teamList(), divs = [...new Set(ts.map(t => G.teams[t].div))].sort();
  const row = t => `<div class="projrow${t === G.user ? ' me' : ''}">${badge(t, true)}<b>${esc(G.teams[t].nick)}</b><span class="num">${projRec(P[t].w)}</span><span class="small muted num">${pctS(P[t].po)}</span></div>`;
  modal(`<div class="sheeth"><div><div class="kicker">${G.season} projection</div><h3>Projected standings</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">Average record over 600 simulated seasons, with playoff odds. It moves as rosters change.</p>
    <div class="projall">${divs.map(d => `<div class="projtbl"><div class="projrow hd"><span></span><span>${esc(d)}</span><span>Proj.</span><span>Playoffs</span></div>${ts.filter(t => G.teams[t].div === d).sort((a, b) => P[b].w - P[a].w).map(row).join('')}</div>`).join('')}</div>`, true);
}
function homePre() {
  const s = G.season, fresh = s === 2026 ? [] : newFaces(s);
  return homeTop(`${noTrades() ? 'No trades in this challenge' : `Trades close after Week ${E.DEADLINE_WEEK}`} ${modeTag(G.mode)}`, 'pre') + homeBody(s, hypeCard(s) + projCard(s) + (fresh.length ? `<div class="card o4"><div class="cardh"><h3>New this year</h3><span class="small muted">${fresh.length} new starter${fresh.length !== 1 ? 's' : ''}</span></div><div class="plist">${fresh.slice(0, 6).map(p => `<div class="trow">${pRow(p, `<span class="gold">${esc(p.how)}</span>`)}</div>`).join('')}</div></div>` : ''));
}
// The season ahead: how hard the schedule is, the national games, and the dates to circle
function hypeCard(s) {
  const P = E.seasonPreview(s), F = E.fansOf();
  const sw = P.rank <= 8 ? 'bad' : P.rank >= 25 ? 'good' : '';
  const circle = [...P.prime, ...P.games.filter(g => !g.pt && g.tags.some(t => /champions|rematch/.test(t))), ...P.toughest.filter(g => !g.pt)].filter((g, i, L) => L.indexOf(g) === i).slice(0, 4).sort((a, b) => a.w - b.w);
  return `<div class="card o3 hype"><div class="cardh"><h3>The season ahead</h3><button class="btn sm ghost" data-act="previewSheet">Full schedule</button></div>
    <div class="hypegrid"><div><span class="kicker">Schedule</span><b class="${sw}">${P.rank === 1 ? 'Toughest' : P.rank === 32 ? 'Easiest' : `${ordinalJ(P.rank)} toughest`}</b><span class="small muted">Opponents average ${P.avg} OVR</span></div>
      <div><span class="kicker">National TV</span><b>${P.prime.length ? `${P.prime.length} game${P.prime.length !== 1 ? 's' : ''}` : 'None yet'}</b><span class="small muted">${P.prime.length ? 'Wins there count more with fans' : 'Win and the networks will call'}</span></div>
      <div><span class="kicker">The fans</span><b>${esc(E.fanLabel(F.mood))}</b><span class="small muted">${fanNum(F.n)} strong</span></div></div>
    ${circle.length ? `<div class="kicker" style="margin-top:12px">Circle these</div>${circle.map(hypeRow).join('')}` : ''}</div>`;
}
const hypeRow = g => `<div class="hyperow${g.pt ? ' pt' : ''}"><span class="num muted">Wk ${g.w}</span>${badge(g.opp, 1)}<b>${g.home ? 'vs' : 'at'} ${esc(G.teams[g.opp].nick)}</b><span class="small ${g.pt ? 'gold' : 'muted'}">${esc(g.tags[0] || `${g.ovr} OVR`)}</span><span class="num small ${g.p >= .55 ? 'good' : g.p <= .45 ? 'bad' : 'muted'}">${Math.round(g.p * 100)}%</span></div>`;
function previewSheet() {
  const s = G.season, P = E.seasonPreview(s);
  modal(`<div class="sheeth"><div><div class="kicker">${s} · ${esc(G.teams[G.user].name)}</div><h3>Your schedule</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">${P.rank === 1 ? 'The toughest schedule in the league' : P.rank === 32 ? 'The easiest schedule in the league' : `The ${ordinalJ(P.rank)} toughest schedule of 32`}: opponents average ${P.avg} OVR. The percentage is your chance to win each game today.</p>
    ${P.games.map(g => { const r = (G.results[s] || []).find(x => !x.po && x.wk === g.w && (x.a === G.user || x.h === G.user)); if (!r) return hypeRow(g); const me = r.h === G.user ? r.hs : r.as, op = r.h === G.user ? r.as : r.hs; return hypeRow(g).replace(/<span class="num small [a-z]*">\d+%<\/span><\/div>$/, `<span class="pill ${me > op ? 'good' : 'bad'}">${me > op ? 'W' : 'L'} ${me}-${op}</span></div>`); }).join('')}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// Prime time: the national broadcast open before you kick off
function primeIntro(w) {
  const g = E.seasonGames(G.season).find(x => x[0] === w && (x[1] === G.user || x[2] === G.user)); if (!g) return false;
  const pt = E.primeOf(G.season, w, g[1], g[2]); if (!pt) return false;
  const a = G.teams[g[1]], h = G.teams[g[2]], qb = t => E.depth(t).QB[0];
  const M = E.matchup(g[2] === G.user ? g[1] : g[2], g[2] === G.user), pc = Math.round(M.p * 100);
  const side = (t, T) => { const q = qb(t); return `<div class="ptside">${badge(t)}<b>${esc(T.nick)}</b><span class="small">${rec(t)}</span>${q ? `<span class="small muted">${esc(lastName(q.n))} · QB ${ovrNum(q)}</span>` : ''}</div>`; };
  modal(`<div class="primeintro" style="--c1:${panelOf(a)};--c2:${panelOf(h)}">
    <div class="ptbrand"><span class="ptlive">Live</span><span class="kicker">${esc(pt.at)}</span></div>
    <h2 class="ptname">${esc(pt.n)}</h2>${pt.d ? `<p class="small">${esc(pt.d)}</p>` : ''}
    <div class="ptmatch">${side(g[1], a)}<span class="ptat">at</span>${side(g[2], h)}</div>
    <div class="ptfacts"><span>${esc(h.nick)} home crowd</span><span>Your chances <b class="${pc >= 55 ? 'good' : pc <= 45 ? 'bad' : ''}">${pc}%</b></span><span>The whole country is watching: fans react 50% more</span></div>
    <div class="row end"><button class="btn ghost" data-act="closeModal">Not yet</button><button class="btn" data-act="playWeek" data-pt="1">Skip to the result</button><button class="btn go lg" data-act="playWeek" data-pt="1" data-watch="1">Watch it live</button></div></div>`, true);
  return true;
}
// Deadline day: the league's moves and the rumors, on a ticker
function deadlineTicker() {
  const B = E.deadlineBuzz(); if (!B.length) return '';
  const item = x => `<span class="tkitem ${x.k}">${x.k === 'deal' ? '<b>Trade</b>' : x.k === 'rumor' ? '<b>Rumor</b>' : '<b>You</b>'} ${badge(x.t, 1)} ${esc(x.text)}</span>`;
  const run = B.map(item).join('');
  return `<div class="card dlday"><div class="cardh"><h3><span class="ptlive">Live</span> Deadline Day</h3><button class="btn sm ghost" data-act="leagueTrades">All trades</button></div>
    <div class="ticker" aria-hidden="true"><div class="tkrun">${run}${run}</div></div>
    <div class="dllist">${B.map(x => `<div class="dlitem ${x.k}">${badge(x.t, 1)}<span>${esc(x.text)}${x.when ? ` <span class="small muted">· ${esc(x.when)}</span>` : ''}${x.gb ? `<span class="dlgr">${esc(G.teams[x.t].nick)} ${gradePill(x.gb)} ${esc(G.teams[x.a].nick)} ${gradePill(x.ga)}</span>` : ''}</span>${x.id ? `<button class="btn sm ghost" data-act="player" data-id="${esc(x.id)}">Look</button>` : ''}</div>`).join('')}</div></div>`;
}
// The banner wall: titles won, numbers retired, and the franchise's best years
const REAL_TITLES = {PIT: [1974, 1975, 1978, 1979, 2005, 2008], NE: [2001, 2003, 2004, 2014, 2016, 2018], SF: [1981, 1984, 1988, 1989, 1994], DAL: [1971, 1977, 1992, 1993, 1995], GB: [1966, 1967, 1996, 2010], NYG: [1986, 1990, 2007, 2011], KC: [1969, 2019, 2022, 2023], DEN: [1997, 1998, 2015], LV: [1976, 1980, 1983], WAS: [1982, 1987, 1991], BAL: [2000, 2012], LAR: [1999, 2021], LA: [1999, 2021], MIA: [1972, 1973], TB: [2002, 2020], PHI: [2017, 2024], IND: [1970, 2006], SEA: [2013, 2025], CHI: [1985], NO: [2009], NYJ: [1968]};
function bannerWall() {
  const t = G.user, T = G.teams[t], B = [];
  for (const s of Object.keys(G.playoffs).map(Number).sort((a, b) => a - b)) {
    const P = G.playoffs[s]; if (!P || !P.champ) continue;
    const conf = T.conf, seed = (P.seeds[conf] || []).indexOf(t);
    const sb = (G.results[s] || []).filter(g => g.po).pop(), inSB = sb && (sb.a === t || sb.h === t);
    if (seed > -1 && seed < 4) B.push({s, k: 'div', n: `${T.div} champions`});
    if (P.champ === t) B.push({s, k: 'champ', n: 'Super Bowl champions'});
    else if (inSB) B.push({s, k: 'conf', n: `${conf} champions`});
  }
  const old = REAL_TITLES[t] || [], R = G.retiredNums || [], H = (G.hof || []).filter(x => x.t === t);
  const best = Object.keys(G.results).map(Number).filter(s => (G.results[s] || []).some(g => !g.po && (g.a === t || g.h === t))).map(s => ({s, r: E.record(t, s)})).sort((a, b) => b.r.w - a.r.w)[0];
  modal(`<div class="sheeth"><div><div class="kicker">${esc(T.name)}</div><h3>The banner wall</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="banners" style="--tc:${T.c1};--tc2:${T.c2}">${B.length ? B.slice().reverse().map(b => `<div class="banner ${b.k}" style="${onLight(T)}"><span class="bn">${b.s}</span><b>${esc(b.n)}</b></div>`).join('') : '<p class="small muted">No banners yet. Win the division to hang the first one.</p>'}</div>
    ${old.length ? `<h4 class="sub">Before you got here</h4><div class="oldtitles">${old.map(y => `<span class="pill gold">${y} Super Bowl</span>`).join('')}</div>` : ''}
    <h4 class="sub">Retired numbers</h4>${R.length ? `<div>${R.map(x => `<span class="retnum"><b>${esc(lastName(x.n))}</b><span class="small muted">${x.pos} · ${x.s}</span></span>`).join('')}</div>` : '<p class="small muted">None yet. Keep a star for two seasons or more and his number goes up when he retires with a strong Hall of Fame case.</p>'}
    ${H.length ? `<h4 class="sub">Hall of Famers</h4>${H.map(x => `<div class="hofrow"><span>${esc(x.n)} <span class="small muted">${x.pos}</span></span><span class="small gold">${x.s}</span></div>`).join('')}` : ''}
    ${best ? `<p class="small muted" style="margin-top:12px">Best season with you: <b>${best.r.w}-${best.r.l}</b> in ${best.s}.</p>` : ''}
    <div class="row end"><button class="btn ghost" data-act="hofSheet">League Hall of Fame</button><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
function homeDeadline() {
  return homeTop('Last day to trade', 'deadline') + deadlineBanner() + homeBody(G.season);
}
function homePlayoffs() {
  const P = G.playoffs[G.season];
  const alive = !Object.prototype.hasOwnProperty.call(P.elim, G.user) || P.champ === G.user;
  const conf = G.teams[G.user].conf, seed = P.seeds[conf].indexOf(G.user) + 1;
  const f = E.userFinish(G.season), rn = E.ROUND_NAMES[P.round];
  const games = E.playoffMatchups(), mine = games.find(m => m.a === G.user || m.h === G.user);
  const opp = mine && (mine.h === G.user ? mine.a : mine.h);
  return `<section class="hero"><div><div class="kicker">${G.season} playoffs · ${conf} #${seed} seed</div>
    <h2>${alive && opp ? `${esc(rn)}: ${mine.h === G.user || mine.neutral ? 'vs' : 'at'} the ${esc(G.teams[opp].nick)}` : esc(f.label) + '.'}${helpBtn('playoffs')}</h2>
    <p class="lead">${alive ? `${4 - P.round} win${4 - P.round !== 1 ? 's' : ''} from a title. Play one round at a time, or sim ahead.` : 'Your season is over. Finish the bracket to see who wins it.'}</p></div>
    <div class="row">${alive && P.round < 3 ? '<button class="btn" data-act="poRun">Sim to the Super Bowl</button>' : ''}<button class="btn ${alive ? 'ghost' : ''}" data-act="poSkip">${alive ? 'Sim to the end' : 'Finish the playoffs'}</button>${alive ? `<button class="btn go lg" data-act="poNext">Play the ${esc(rn)}</button>` : ''}</div></section>
  ${chaseBar()}
  ${P.round === 3 && games[0] ? sbHero(games[0]) : ''}
  ${alive && opp ? previewCard(opp, mine.h === G.user, `Your ${rn} game`, `#${seed} vs #${mine.h === G.user ? mine.aSeed : mine.hSeed}`, mine.neutral) : ''}
  ${games.length && P.round !== 3 ? `<div class="card"><div class="cardh"><h3>${esc(rn)}</h3><span class="small muted">${games.length} game${games.length !== 1 ? 's' : ''}</span></div><div class="pomatch">${games.map(m => { const p = Math.round(E.homeWinP(m.a, m.h, m.neutral) * 100), me = m.a === G.user || m.h === G.user;
    return `<div class="porow ${me ? 'me' : ''}"><span class="small muted">${m.conf}</span><span class="poteam">${badge(m.a, 1)}<b>#${m.aSeed} ${esc(G.teams[m.a].nick)}</b></span><span class="small muted">${m.neutral ? 'vs' : 'at'}</span><span class="poteam">${badge(m.h, 1)}<b>#${m.hSeed} ${esc(G.teams[m.h].nick)}</b></span><span class="num small ${p >= 50 ? '' : 'muted'}">${p >= 50 ? esc(G.teams[m.h].abbr || m.h) : esc(G.teams[m.a].abbr || m.a)} ${Math.max(p, 100 - p)}%</span></div>`; }).join('')}</div></div>` : ''}
  ${P.rounds.length ? `<details class="fold card" data-fold="porounds" ${foldOpen('porounds')}><summary>Results so far</summary>${bracket()}</details>` : ''}`;
}
// The big game gets a billboard: the number, the city, the date and the story of each side
function sbHero(m) {
  const sb = E.superBowlInfo(G.season), P = G.playoffs[G.season];
  const story = t => { const f = E.record(t, G.season), path = (G.results[G.season] || []).filter(g => g.po && (g.a === t || g.h === t)).map(g => { const o = g.a === t ? g.h : g.a; return `${G.teams[o].nick} ${g.a === t ? g.as : g.hs}-${g.a === t ? g.hs : g.as}`; });
    return `<div class="sbteam ${t === G.user ? 'me' : ''}">${badge(t)}<b>${esc(G.teams[t].name)}</b><span class="small">${G.teams[t].conf} champions · ${f.w}-${f.l}</span>${path.length ? `<span class="small muted">Beat ${path.map(esc).join(', ')}</span>` : ''}</div>`; };
  const p = Math.round(E.homeWinP(m.a, m.h, true) * 100);
  return `<section class="sbhero"><div class="sbtop"><span class="kicker">${G.season} season championship</span><h2>Super Bowl <em>${sb.num}</em></h2><span class="sbwhere">${esc(sb.venue)} · ${esc(sb.city)} · ${esc(sb.date)}</span></div>
    <div class="sbmatch">${story(m.a)}<div class="sbvs"><b>vs</b><span class="small muted">${p >= 50 ? esc(G.teams[m.h].nick) : esc(G.teams[m.a].nick)} ${Math.max(p, 100 - p)}%</span></div>${story(m.h)}</div></section>`;
}
function homeSeasonDone() {
  const f = E.userFinish(G.season), P = G.playoffs[G.season], gm = E.goalMet(G.season);
  const two = G.season === 2026;
  return `${challengeCard()}<section class="hero"><div><div class="kicker">${G.season} final</div>
    <h2>${f.w}-${f.l}. ${esc(f.label)}.</h2>
    <p class="lead">${f.perfect ? 'You did it. 21-0.' : `${esc(G.teams[P.champ].nick)} won it all.`}${gm ? ` Goal <b class="${gm.met ? 'gold' : 'bad'}">${gm.met ? 'met' : 'missed'}</b>.` : ''}</p>${verdictLine(G.season)}</div>
    ${isSide(G) && (G.daily || G.fired) ? `<button class="btn go lg" data-act="${nextAction().act}">${esc(nextAction().label)}</button></section>` : `<button class="btn go lg" data-act="${needsReport() ? 'final' : G.fired ? 'newgame' : 'offseason'}">${needsReport() ? 'See your report card' : G.fired ? 'Pick a new team' : `Start the ${G.season + 1} offseason`}</button>${!needsReport() && !G.fired ? '<button class="btn" data-act="autoOff" title="Keeps your starters, fills needs in free agency, drafts, then shows you the review">Let my staff run it</button>' : ''}</section>`}
  ${G.daily && !G.kept && G.daily.done ? '' : '<button class="btn sharebtn" data-act="share" data-k="season">Share this season</button>'}
  ${f.perfect ? `<div class="perfbanner"><b>21-0</b><span>The perfect season. Nobody has ever done it.</span><button class="btn go" data-act="relivePerfect">Relive it</button></div>` : ''}
  ${P.champ === G.user ? `<div class="champbanner"><span class="kicker">${esc(E.superBowlInfo(G.season).name)} champions · ${esc(E.superBowlInfo(G.season).city)}</span><b>${esc(G.teams[G.user].name)}</b><span class="small muted">${f.perfect ? 'And nobody beat them. 21-0.' : `${f.w}-${f.l}, ${G.season}`}</span></div>` : ''}
  ${chaseBar()}${seasonScoreCard(G.season)}${homeFold('sdhaul', 'Your haul', 'XP and medals you won this season', seasonHaul(G.season))}${resultsStrip(G.season)}${homeFold('sdgoals', 'Season goals', `${E.goalStatus(G.season).filter(x => x.done).length} of 3 done`, E.goalStatus(G.season).length ? goalsList(G.season) : '')}${homeFold('sdawards', 'Awards', 'MVP, rookie of the year and your best player', awardsCard(G.season))}
  <details class="fold card" style="margin-top:14px" data-fold="bracket" ${foldOpen('bracket')}><summary>Playoff bracket</summary>${bracket()}</details>`;
}
function verdictLine(s) {
  const v = (G.verdicts || {})[s];
  if (!v) return '';
  const T = {hotseat: ['bad', `Hot seat: make the playoffs in ${s + 1} or you are fired.`], fired: ['bad', `You are fired. The owner wanted the playoffs in ${s}.`],
    saved: ['good', 'Mandate met. Your job is safe.'], extended: ['good', 'The owner gave you a contract extension.']}[v];
  return `<div class="verdict ${T[0]}">${esc(T[1])}</div>`;
}
function stepper(i) {
  const L = ['Re-sign', 'Free agency', 'Draft', 'Review', 'Camp'];
  return `<ol class="stepper">${L.map((l, j) => `<li class="${j < i ? 'done' : j === i ? 'on' : ''}"${j === i ? ' aria-current="step"' : ''}><span>${j + 1}</span><em>${l}</em></li>`).join('')}</ol>`;
}
// Before camp: the whole offseason on one screen. Who came, who left, your draft class against the board, your
// coaching hires, where the team stands now against where it started, and what the rest of the league did.
function homeReview() {
  const O = G.offStart || {}, s = G.season, tr = E.teamRating(G.user), now = tr.ovr;
  const tm = {}; for (const t of E.teamList()) tm[t] = E.teamRating(t).ovr;
  const rank = E.teamList().filter(t => tm[t] > now).length + 1, d0 = O.ovr != null ? now - O.ovr : 0, r0 = O.rank ? O.rank - rank : 0;
  const start = new Set(O.ids || []), ros = E.roster(G.user), here = new Set(ros.map(p => p.id));
  const added = ros.filter(p => !start.has(p.id) && p.how !== 'Draft' && !String(p.id).startsWith('G-')).sort((a, b) => b.ovr - a.ovr);
  const gone = [...start].filter(id => !here.has(id)).map(id => G.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
  const cls = myClass();
  const pickVal = o => o.sel.rank && o.no ? o.no - o.sel.rank : 0;   // positive: he went later than the board had him
  const dv = cls.length ? cls.reduce((a, o) => a + clampN(pickVal(o), -40, 40) / Math.sqrt(o.no), 0) : 0;
  const S = E.staffOf(G.user), hires = O.staff ? ['HC', 'OC', 'DC'].filter(r => S[r].id !== O.staff[r]) : [];
  const score = 72 + d0 * 4 + r0 * 1.2 + dv * 2.5 + hires.length;
  const grade = score >= 92 ? 'A+' : score >= 86 ? 'A' : score >= 81 ? 'A-' : score >= 77 ? 'B+' : score >= 72 ? 'B' : score >= 67 ? 'B-' : score >= 62 ? 'C+' : score >= 56 ? 'C' : 'D';
  const gl = grade[0];
  const how = p => { const t = (G.trades || []).find(x => x.season === s && (x.getIds || []).includes(p.id)); if (t) return 'Trade'; const g = (G.signings || []).find(x => x.id === p.id && x.season === s); return g ? `Signed · ${money(g.apy)} × ${g.yrs}` : p.how || 'Added'; };
  const where = p => p.tm === 'FA' ? 'Unsigned' : G.teams[p.tm] ? `Now with the ${G.teams[p.tm].nick}` : p.ret ? 'Retired' : 'Gone';
  const row = (p, sub) => `<div class="prow" data-act="player" data-id="${esc(p.id)}" role="button" tabindex="0">${face(p, 'sm')}<div class="pmain"><div class="pn">${esc(p.n)}</div><div class="psub">${p.pos} · ${Math.floor(p.age)} · ${sub}</div></div>${ovrBadge(p, 'sm')}</div>`;
  const dRow = o => { const p = G.players[o.sel.id], v = pickVal(o); return `<div class="prow" ${p ? `data-act="player" data-id="${esc(p.id)}" role="button" tabindex="0"` : ''}><span class="num pickno">#${o.no}</span><div class="pmain"><div class="pn">${esc(o.sel.n)} <span class="muted small">${o.sel.pos}</span></div><div class="psub">Board #${o.sel.rank || '?'} · scouts ${o.sel.lo}–${o.sel.hi}</div></div><span class="tag ${v >= 8 ? 'good' : v <= -12 ? 'bad' : ''}">${v >= 20 ? 'Steal' : v >= 8 ? 'Value' : v <= -12 ? 'Reach' : 'Fair'}</span></div>`; };
  const moves = E.teamList().filter(t => t !== G.user && O.tm && O.tm[t] != null).map(t => ({t, d: tm[t] - O.tm[t]}));
  const risers = moves.slice().sort((a, b) => b.d - a.d).slice(0, 3), fallers = moves.slice().sort((a, b) => a.d - b.d).slice(0, 3);
  const mv = x => `<div class="divrow">${badge(x.t, 1)}<span class="dn">${esc(G.teams[x.t].nick)}</span><b class="num ${x.d > 0 ? 'good' : x.d < 0 ? 'bad' : ''}">${x.d > 0 ? '+' : ''}${x.d}</b><span class="small muted">${tm[x.t]} OVR</span></div>`;
  const coachNews = (G.news || []).filter(n => /head coach|coordinator/.test(n) && !/^You hired/.test(n)).slice(0, 5);
  return `${stepper(3)}<section class="hero"><div><div class="kicker">${s} offseason</div><h2>Your offseason</h2>
    <p class="lead">Free agency and the draft are done. Here is what changed before camp opens and the rookies show what they really are.</p></div>
    <button class="btn go lg" data-act="toCamp">Next: training camp</button></section>
  <div class="card revhead"><div class="revgrade g${gl}"><b>${grade}</b><span>Offseason grade</span></div>
    <div class="kpistrip three revk"><div class="kpi"><span>Team OVR</span><b class="num">${O.ovr != null ? `${O.ovr} → ${now}` : now}</b>${d0 ? `<em class="${d0 > 0 ? 'good' : 'bad'}">${d0 > 0 ? '+' : ''}${d0}</em>` : ''}</div>
    <div class="kpi"><span>League rank</span><b class="num">${O.rank ? `#${O.rank} → #${rank}` : '#' + rank}</b>${r0 ? `<em class="${r0 > 0 ? 'good' : 'bad'}">${r0 > 0 ? 'up ' : 'down '}${Math.abs(r0)}</em>` : ''}</div>
    <div class="kpi"><span>Cap space</span><b class="num">${money(E.capSpace(G.user))}</b></div></div></div>
  <div class="grid g2">
    <div class="card"><div class="cardh"><h3>Draft class</h3><span class="small muted">${cls.length} pick${cls.length !== 1 ? 's' : ''}</span></div><div class="plist">${cls.map(dRow).join('') || '<p class="muted small">No picks this year.</p>'}</div></div>
    <div class="card"><div class="cardh"><h3>Added</h3><span class="small muted">${added.length}</span></div><div class="plist">${added.slice(0, 8).map(p => row(p, how(p))).join('') || '<p class="muted small">Nobody from outside.</p>'}</div></div>
    <div class="card"><div class="cardh"><h3>Gone</h3><span class="small muted">${gone.length}</span></div><div class="plist">${gone.slice(0, 8).map(p => row(p, where(p))).join('') || '<p class="muted small">Nobody left.</p>'}</div></div>
    <div class="card"><div class="cardh"><h3>Coaches</h3>${hires.length ? `<span class="tag good">${hires.length} new</span>` : ''}</div>
      ${['HC', 'OC', 'DC'].map(r => `<div class="divrow"><span class="dn"><b>${esc(S[r].n)}</b> <span class="small muted">${esc(E.CROLE[r])}${S[r].sch ? ' · ' + esc(S[r].sch) : ''}</span></span><b class="num">${S[r].rat}</b>${hires.includes(r) ? '<span class="tag good">New</span>' : ''}</div>`).join('')}</div>
    <div class="card"><div class="cardh"><h3>Around the league</h3></div>
      <h4 class="sub">Got better</h4>${risers.map(mv).join('')}<h4 class="sub">Got worse</h4>${fallers.map(mv).join('')}
      ${coachNews.length ? `<h4 class="sub">Coaching changes</h4><ul class="news">${coachNews.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>
  </div>`;
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
// Training camp: the rookies' real ratings, and how everyone else's offseason went. Shown above the final roster.
function campCards() {
  const C = G.camp || {changes: [], rookies: [], retired: []};
  const up = C.changes.filter(x => x.now > x.old), down = C.changes.filter(x => x.now < x.old).reverse();
  const row = x => { const p = G.players[x.id]; if (!p) return ''; return `<div class="prow" data-act="player" data-id="${esc(p.id)}" role="button" tabindex="0">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)}</div><div class="psub">${x.pos} · ${Math.floor(p.age)} · ${esc(x.why || '')}</div></div><span class="campd ${x.now > x.old ? 'good' : 'bad'}">${x.old} → <b>${x.now}</b></span></div>`; };
  const rk = C.rookies.map(id => G.players[id]).filter(p => p && p.tm === G.user).sort((a, b) => (a.draft || 999) - (b.draft || 999));
  const rkRow = p => `<div class="prow" data-act="player" data-id="${esc(p.id)}" role="button" tabindex="0">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)}</div><div class="psub">${p.pos} · pick #${p.draft} · scouts said ${p.proj ? p.proj[0] + '–' + p.proj[1] : '?'}</div></div>${verdictTag(p.verdict)}<span class="obadge ${oc(p.ovr)}">${p.ovr}</span></div>`;
  const rev = funOf().rev = funOf().rev || {}, hid = rk.filter(p => !rev[p.id]);
  const list = (L, n, key) => `${L.slice(0, n).map(row).join('')}${L.length > n ? `<details class="fold" data-fold="${key}" ${foldOpen(key)}><summary>${L.length - n} more</summary>${L.slice(n).map(row).join('')}</details>` : ''}`;
  return `<div class="kpistrip three"><div class="kpi"><span>Improved</span><b class="num good">${up.length}</b></div><div class="kpi"><span>Declined</span><b class="num bad">${down.length}</b></div><div class="kpi"><span>Team now</span><b class="num">${E.teamRating(G.user).ovr}</b></div></div>
  ${rk.length ? `<div class="card"><div class="cardh"><h3>${hid.length ? 'Turn over your rookies' : 'Rookies'}</h3>${hid.length ? '<button class="btn sm" data-act="revealAll">Reveal all</button>' : G.draft ? '<button class="btn sm ghost" data-act="rookieReport">Rookie report</button>' : ''}</div><div class="plist">${rk.map(p => rev[p.id] ? rkRow(p) : `<button class="prow rkhide" data-act="reveal" data-id="${esc(p.id)}">${face(p, 'sm')}<span class="pmain"><span class="pn">${esc(p.n)}</span><span class="psub">${p.pos} · pick #${p.draft} · scouts said ${p.proj ? p.proj[0] + '–' + p.proj[1] : '?'}</span></span><span class="obadge q">?</span></button>`).join('')}</div></div>` : ''}
  <div class="grid g2"><div class="card"><h3>Got better</h3><div class="plist">${list(up, 6, 'campup') || '<p class="muted small">Nobody.</p>'}</div></div>
  <div class="card"><h3>Got worse</h3><div class="plist">${list(down, 6, 'campdown') || '<p class="muted small">Nobody.</p>'}</div></div></div>
  ${C.retired.length ? `<div class="card"><h3>Retired</h3><p class="small muted">${C.retired.map(x => `${esc(x.n)} (${x.pos})`).join(', ')}</p></div>` : ''}`;
}
function homeProgress() {
  const up = G.prog.filter(x => !x.ret), ret = G.prog.filter(x => x.ret);
  return `<section class="hero"><div><h2>A year older${helpBtn('progress')}</h2>
    <p class="lead">Ratings changed. Next, decide who to keep.</p></div>
    <button class="btn go lg" data-act="toResign">Next: re-sign your players</button></section>
  ${(() => { const ch = up.filter(x => x.now !== x.old).sort((a, b) => Math.abs(b.now - b.old) - Math.abs(a.now - a.old));
    const row = x => { const p = G.players[x.id]; return `<div class="prow">${face(p || {n: x.n, id: x.id}, 'sm')}<div class="pmain"><div class="pn">${p ? pname(p) : esc(x.n)}</div><div class="psub">${x.pos} · ${x.old} → ${x.now}</div></div><span class="tag ${x.now > x.old ? 'good' : x.now < x.old ? 'bad' : ''}">${x.now > x.old ? '+' : ''}${x.now - x.old}</span></div>`; };
    const gain = ch.filter(x => x.now > x.old).length;
    return `<div class="kpistrip three"><div class="kpi"><span>Improved</span><b class="num good">${gain}</b></div><div class="kpi"><span>Declined</span><b class="num bad">${ch.length - gain}</b></div><div class="kpi"><span>Retired</span><b class="num">${ret.length}</b></div></div>
    <div class="grid g2"><div class="card"><h3>Biggest changes</h3><div class="plist">${ch.slice(0, 8).map(row).join('') || '<p class="muted small">No changes.</p>'}</div>
    ${ch.length > 8 ? `<details class="fold" data-fold="progall" ${foldOpen('progall')}><summary>All ${ch.length} changes</summary><div class="plist">${ch.slice(8).map(row).join('')}</div></details>` : ''}</div>
    ${ret.length ? `<div class="card"><h3>Retired</h3><div class="plist">${ret.map(x => `<div class="prow">${face({n: x.n, id: x.id}, 'sm')}<div class="pmain"><div class="pn">${esc(x.n)}</div><div class="psub">${x.pos}</div></div><span class="tag bad">Retired</span></div>`).join('')}</div></div>` : ''}</div>`; })()}`;
}
// Unsigned players from the re-sign list: the starters among them, what they would cost, and what losing them costs in wins.
function pendingResign() {
  const d = E.depth(G.user);
  const isStarter = p => { const i = d[p.pos].indexOf(p); return i > -1 && i < E.STARTERS[p.pos]; };
  const list = Object.keys(G.resign || {}).filter(id => G.players[id] && G.players[id].tm === G.user && !G.resign[id].done).map(id => G.players[id]);
  const starters = list.filter(isStarter).sort((a, b) => b.ovr - a.ovr);
  const cost = starters.reduce((a, p) => a + E.resignPrice(p, E.yearsFor(p)), 0);
  const wins = starters.length ? -E.winsDelta(G.user, [], starters.map(p => p.id)) : 0;
  let room = E.capSpace(G.user); const fits = starters.filter(p => { const c = E.resignPrice(p, E.yearsFor(p)); if (c <= room) { room -= c; return true; } return false; });
  return {all: list, starters, cost, wins, fits, fitCost: fits.reduce((a, p) => a + E.resignPrice(p, E.yearsFor(p)), 0)};
}
// Release players under contract to free cap room for the players you want to keep
function capRoomSheet() {
  const d = E.depth(G.user), isStarter = p => { const i = d[p.pos].indexOf(p); return i > -1 && i < E.STARTERS[p.pos]; };
  const L = E.roster(G.user).filter(p => p.end >= G.season && p.cap > 1.2).map(p => ({p, c: E.cutCost(p), v: E.playerValue(p)}))
    .filter(x => x.c.save >= .5).sort((a, b) => a.v / a.c.save - b.v / b.c.save).slice(0, 12);
  const R = pendingResign();
  modal(`<div class="sheeth"><div><div class="kicker">Cap space ${money(E.capSpace(G.user))}${R.starters.length ? ` · keeping your unsigned starters costs ${money(R.cost)}` : ''}</div><h3>Make cap room</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">Release players under contract to free money for re-signing. Cutting someone with years left leaves dead money. Best savings for the least talent first.</p>
    <div class="plist">${L.map(({p, c}) => `<div class="trow">${pRow(p, `${isStarter(p) ? '<b>Starter</b> · ' : ''}saves ${money(c.save)}${c.dead ? ` · ${money(c.dead)} dead` : ''}`)}<button class="btn sm" data-act="cutNow" data-id="${p.id}">Cut</button></div>`).join('') || '<p class="muted">Nobody to cut who would free real money.</p>'}</div>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// The books: what you pay the players you have, the dead money from players who are gone, and what is left
function capBookSheet() {
  const B = E.capBook(G.user), t = G.teams[G.user];
  const row = (k, v, note, cls) => `<div class="bookrow"><span>${k}${note ? `<em class="small muted">${note}</em>` : ''}</span><b class="num ${cls || ''}">${v}</b></div>`;
  const pk = B.traded.map(k => k.owner === G.user ? `You own the ${G.teams[k.orig].nick}' ${k.yr} round ${k.rd}` : `The ${G.teams[k.owner].nick} own your ${k.yr} round ${k.rd}`);
  modal(`<div class="sheeth"><div><div class="kicker">${G.season} salary cap</div><h3>The ${esc(t.nick)}' books</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="book">${row('League cap', money(B.cap))}${row('Players on the roster', '−' + money(B.players))}
    ${row('Dead money', '−' + money(B.dead), `Players who are gone: released, traded, or contracts that voided${B.made ? `. ${money(B.made)} of it is from your moves` : ''}`, B.dead >= 30 ? 'bad' : '')}
    ${B.credit ? row(B.credit > 0 ? 'Carryover and adjustments' : 'Adjustments', (B.credit > 0 ? '+' : '−') + money(Math.abs(B.credit)), 'Unused room rolled over, incentives and other league adjustments') : ''}
    <div class="bookrow total"><span>Cap space</span><b class="num ${B.space < 0 ? 'bad' : 'good'}">${money(B.space)}</b></div></div>
    ${B.deadNext ? `<p class="small muted">Already on the ${G.season + 1} books: ${money(B.deadNext)} of dead money.</p>` : ''}
    ${pk.length ? `<h4 class="sub">Picks traded before you took over</h4><ul class="small booklist">${pk.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="row end"><button class="btn ghost" data-act="capRoom">Make cap room</button><button class="btn go" data-act="closeModal">Done</button></div>`);
}
// Over the cap in the offseason: say it first, and fix it in one tap
function overCapBar() {
  const sp = E.capSpace(G.user); if (sp >= 0) return '';
  return `<div class="vban warn overcap" role="status"><span class="vbico" aria-hidden="true"><svg viewBox="0 0 24 24">${VB_ICON.warn}</svg></span><div><b>${money(-sp)} over the ${G.season} cap</b><span>You cannot sign anyone until you are under it.</span></div><div class="row"><button class="btn sm go" data-act="fixCap">Fix it for me</button><button class="btn sm ghost" data-act="capRoom">Choose who to cut</button></div></div>`;
}
function homeResign() {
  const ids = Object.keys(G.resign).filter(id => G.players[id] && (G.players[id].tm === G.user || G.resign[id].done));
  const list = ids.map(id => ({p: G.players[id], r: G.resign[id]})).sort((a, b) => b.p.ovr - a.p.ovr);
  const d = E.depth(G.user);
  const starter = p => d[p.pos].indexOf(p) > -1 && d[p.pos].indexOf(p) < E.STARTERS[p.pos];
  return `${stepper(0)}<section class="hero"><div><h2>Expiring contracts${helpBtn('resign')}</h2>
    <p class="lead">Your staff marked who to keep. Switch anyone on or off, or tap a player to negotiate. The rest become free agents.</p></div>
    <div class="row"><button class="btn go lg" data-act="keepGo">${keepPlan().keep.length ? `Keep ${keepPlan().keep.length}, open free agency` : 'Open free agency'}</button><button class="btn ghost" data-act="autoOff" title="Keeps your starters, fills needs in free agency, drafts, then shows you the review">Let my staff run the rest</button></div></section>
  ${keepBar()}
  ${(() => { UI.rsShown = list.filter(x => UI.rsAll || starter(x.p) || x.p.ovr >= 70 || x.r.done || UI.keep.on[x.p.id]).map(x => x.p.id); return ''; })()}
  <div class="card"><div class="plist">${list.slice().sort((a, b) => (starter(b.p) - starter(a.p)) || b.p.ovr - a.p.ovr).filter(x => UI.rsShown.includes(x.p.id)).map(({p, r}) => `<div class="planrow keeprow trow ${r.done === 'signed' ? 'sel' : ''}" ${r.done ? '' : `data-act="negOpen" data-id="${p.id}"`}>${pRow(p, `${starter(p) ? '<b>Starter</b> · ' : ''}${r.done ? money(r.ask) + ' × ' + r.yrs + ' yr' : 'wants ' + E.yearsFor(p) + ' yr'}`)}
    ${r.done ? `<span class="tag ${r.done === 'signed' ? 'good' : r.done === 'tagged' ? 'gold' : 'bad'}">${r.done === 'signed' ? 'Re-signed' : r.done === 'tagged' ? (r.kind === 'transition' ? 'Transition tag' : 'Franchise tag') : 'Let go'}</span>` : `${togBtn(UI.keep.on[p.id], 'keepTog', p.id, money(keepPrice(p)))}`}</div>`).join('') || '<p class="muted">No expiring contracts.</p>'}</div>${list.length > UI.rsShown.length ? `<button class="btn ghost morebtn" data-act="rsAll">Show ${list.length - UI.rsShown.length} more expiring backups</button>` : ''}</div>
  ${homeFold('rsopts', 'Fifth-year options', plu(E.optionList().length, 'first-round pick') + ' to decide on', optionCard())}${homeFold('rstag', 'Franchise tag', 'Keep one player for a year without a long deal', tagCard(list, starter))}${homeFold('rsstaff', 'Coaching staff', 'Hire or replace coaches', staffStrip())}`;
}
// Franchise and transition tags: one a year, on a player you have not re-signed
function tagCard(list, starter) {
  const used = E.tagUsed();
  if (used) return `<div class="card tagcard"><div class="cardh"><h3>Tag used</h3></div><p class="small">${esc(used.n)} plays ${G.season} on the ${used.kind} tag at <b>${money(used.price)}</b>.${used.kind === 'transition' ? ' Another team may still make him an offer you can match.' : ''}</p></div>`;
  const C = list.filter(x => !x.r.done && (x.p.ovr >= 80 || (starter(x.p) && x.p.ovr >= 76)) && x.p.pos !== 'K' && x.p.pos !== 'P').slice(0, 3);
  if (!C.length) return '';
  const sp = E.capSpace(G.user), cheap = Math.min(...C.map(x => E.tagPrice(x.p, 'transition')));
  return `<div class="card tagcard"><div class="cardh"><h3>Franchise tag</h3><span class="small muted">One tag a year</span></div>
    <p class="small muted">Keep a player one more year without a long deal. <b>Franchise</b>: the average of the top 5 salaries at his position, and he cannot leave. <b>Transition</b>: the top 10 average, but another team can make him an offer and you have to match it to keep him. Stars would rather have a long deal.</p>
    ${cheap > sp ? `<p class="small warn">You have ${money(sp)} of cap room: not enough for a tag yet. Make room first.</p>` : ''}
    ${C.map(({p}) => { const f = E.tagPrice(p, 'franchise'), t = E.tagPrice(p, 'transition'); return `<div class="trow">${pRow(p, `asks ${money(E.resignPrice(p, E.yearsFor(p)))} × ${E.yearsFor(p)}`)}<div class="row nowrap"><button class="btn sm ghost" data-act="tagIt" data-id="${p.id}" data-k="transition" ${t > sp ? 'disabled' : ''}>Transition ${money(t)}</button><button class="btn sm" data-act="tagIt" data-id="${p.id}" data-k="franchise" ${f > sp ? 'disabled' : ''}>Franchise ${money(f)}</button></div></div>`; }).join('')}</div>`;
}
// Fifth-year options: your first-round picks entering the last year of their rookie deals
function optionCard() {
  const L = E.optionList(); if (!L.length) return '';
  return `<div class="card optcard"><div class="cardh"><h3>Fifth-year options</h3><span class="small muted">First-round picks: keep them one more year at a set price</span></div>
    ${L.map(({p, price}) => `<div class="trow">${pRow(p, `option year ${G.season + 1}: <b>${money(price)}</b>`)}<div class="row nowrap"><button class="btn sm ghost" data-act="optNo" data-id="${p.id}">Decline</button><button class="btn sm go" data-act="optYes" data-id="${p.id}" ${price - p.cap > E.capSpace(G.user) + 40 ? 'disabled' : ''}>Pick up</button></div></div>`).join('')}
    <p class="small muted">Picking it up adds ${G.season + 1} at that salary. Declining means he can leave as a free agent after this season.</p></div>`;
}
const CAMP_WORD = {Steal: 'Ahead of schedule', 'As projected': 'On track', Bust: 'Needs time'};
const verdictTag = v => v ? `<span class="tag ${v === 'Steal' ? 'good' : v === 'Bust' ? 'warn' : ''}">${CAMP_WORD[v] || v}</span>` : '';
const myClass = () => (G.draft ? G.draft.order : []).filter(o => o.sel && o.owner === G.user);
function prospectModal(rank) {
  const p = G.draft.pool.find(x => x.rank === rank); if (!p) return;
  const slot = G.draft.order[G.draft.at], onClock = slot && slot.owner === G.user;
  const st = E.depth(G.user)[p.pos][Math.max(0, E.STARTERS[p.pos] - 1)];
  const scale = v => Math.max(0, Math.min(100, (v - 45) / 50 * 100));
  modal(`<div class="pchead">${face({n: p.n, id: 'pros-' + p.rank, tm: G.user}, 'xl')}<div class="pcmid"><div class="kicker">${p.pos} · ${esc(p.sch)} · big board #${p.rank}</div><h3>${esc(p.n)}</h3><span class="tag">${p.round} talent</span></div>
      <div class="pcovr"><b class="${oc(p.hi)}">${p.lo}–${p.hi}</b><span>PROJECTED</span></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${p.egg ? `<div class="eggnote"><span class="kicker">Scouting legend</span><span>${esc(p.egg)}</span></div>` : ''}
    ${p.path ? `<p class="small muted">${esc(p.path)}</p>` : ''}
    <div class="ratingrow">
      <div class="rh"><span class="kicker" style="color:var(--muted)">Height</span><b>${p.ht}</b></div>
      <div class="rh"><span class="kicker" style="color:var(--muted)">Weight</span><b>${p.wt}</b><span class="small muted">lb</span></div>
      <div class="rh"><span class="kicker" style="color:var(--muted)">40-yard</span><b>${p.forty.toFixed(2)}</b><span class="small muted">sec</span></div>
      <div class="rh"><span class="kicker" style="color:var(--muted)">Potential</span><b class="${p.potGrade === 'High' ? 'good' : p.potGrade === 'Medium' ? 'gold' : ''}">${p.potGrade}</b></div>
    </div>
    <h4 class="sub">Scouting report</h4>
    <div class="seeline"><span class="good">✓</span>Strength: ${esc(p.traits[0].toLowerCase())}</div>
    <div class="seeline"><span class="good">✓</span>Strength: ${esc(p.traits[1].toLowerCase())}</div>
    <div class="seeline"><span class="bad">✗</span>Needs work: ${esc(p.weak.toLowerCase())}</div>
    <h4 class="sub">Projected overall</h4>
    <div class="rbar projbar"><i style="left:${scale(p.lo)}%;right:${100 - scale(p.hi)}%"></i>${st ? `<em style="left:${scale(st.ovr)}%" title="Your starter"></em>` : ''}</div>
    <div class="rlab small"><span>45</span><span>${st ? `Your ${p.pos} starter: ${esc(st.n)} ${ovrNum(st)}` : `You have no ${p.pos} starter`}</span><span>95</span></div>
    <p class="small muted">Scouts can be wrong. You find out his real overall after training camp. Some picks land outside the range, mostly early ones where scouts commit to a tight range.</p>
    <div class="row end"><button class="btn" data-act="closeModal">Close</button>${onClock ? `<button class="btn go" data-act="draftP" data-rank="${p.rank}">Draft ${esc(lastName(p.n))}</button>` : ''}</div>`, true);
}
function fillPopup(list, kicker) {
  const signed = list.filter(x => !x.released), out = list.filter(x => x.released);
  const row = x => { const p = G.players[x.id]; return `<div class="prow resrow">${face(p || {n: x.n, id: x.id}, 'sm')}<div class="pmain"><div class="pn">${p ? pname(p) : esc(x.n)}</div><div class="psub">${x.pos} · ${x.released ? 'released to make room' : `${money(p ? p.cap : .9)} × 1 yr`}</div></div>${ovrBadge(x, "sm")}</div>`; };
  popup(kicker, `${signed.length} minimum-salary signing${signed.length === 1 ? '' : 's'}${out.length ? `, ${out.length} release${out.length !== 1 ? 's' : ''}` : ''}`,
    `<p class="small muted">Open roster spots went to the best leftover free agents on 1-year minimum deals. Thin positions came first, then your biggest needs.${out.length ? ' A full roster made room by releasing the least valuable backup at a deep position.' : ''}</p>${signed.map(row).join('')}${out.map(row).join('')}`);
}
function revealPopup(sel, no, at) {
  const p = G.players[sel.id], gap = no - sel.rank, steal = gap >= 15, tier = steal || sel.rank <= 10 ? 'gold' : sel.rank <= 40 ? 'silver' : 'bronze';
  if (steal) announce(give([], ['stealpick']));
  setTimeout(() => sfx('stamp'), 700); if (steal || no <= 10) setTimeout(() => party(60), 800);
  popup(`Pick #${no}`, `${esc(sel.n)} joins the ${esc(G.teams[G.user].nick)}`, `<div class="flipwrap"><div class="flipcard ${tier}"><div class="fc-back"><span>The pick is in</span><b class="num">#${no}</b></div>
    <div class="fc-front">${face(p || {n: sel.n, id: sel.id}, 'xl')}<div><div class="kicker">${sel.pos} · ${esc(sel.sch)}</div><div class="reveal"><span class="small muted">Scouts project</span><b>${sel.lo}–${sel.hi}</b></div>
    <span class="fc-tag">${steal ? `Steal: #${sel.rank} on the board at pick ${no}` : gap >= 0 ? `#${sel.rank} on the board` : `A reach: #${sel.rank} on the board`}</span></div></div></div></div>
    <p class="small muted">You turn over his real rating after training camp.</p>`, 'win');
  // straight on to your next pick, with the best players who went in between
  const D = G.draft, nx = D.order[D.at], mine = nx && nx.owner === G.user, foot = $('#layer .sheet > .row.end'), gone = D.order.slice(at, D.at).filter(o => o.sel).sort((a, b) => a.sel.rank - b.sel.rank).slice(0, 3);
  if (!foot) return;
  if (gone.length) foot.insertAdjacentHTML('beforebegin', `<p class="small muted">Off the board since: ${gone.map(o => `${esc(o.sel.n)} (${o.sel.pos}, ${esc(G.teams[o.owner].nick)})`).join(', ')}.</p>`);
  foot.innerHTML = mine ? `<button class="btn" data-act="closeModal">See the board</button><button class="btn go" data-act="pickSheet">On to pick #${nx.no}</button>` : `<button class="btn" data-act="closeModal">See the board</button><button class="btn go" data-act="finishDraft">Finish the draft</button>`;
}
// Training camp is over: every rookie's real rating against what the scouts said
// On the clock: the best players left, the ones who fill a need first, each one tap away
function pickSheet() {
  const D = G.draft, slot = D && D.order[D.at]; if (!slot || slot.owner !== G.user) return;
  D.pool.forEach(p => { if (p.lo == null) E.scoutProspect(p); });
  const calls = tradeOpen() ? E.draftOffers().filter(o => !(UI.declined || []).includes(o.id)) : [];
  const needs = needSet(), top = D.pool.slice().sort((a, b) => a.rank - b.rank).slice(0, 12);
  const pick = [...top.filter(p => needs.has(p.pos)).slice(0, 3), ...top.filter(p => !needs.has(p.pos))].slice(0, 5).sort((a, b) => a.rank - b.rank);
  modal(`<div class="sheeth"><div><div class="kicker">${G.season} draft · pick #${slot.no}</div><h3>You are on the clock</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="plist">${pick.map(p => `<div class="trow"><button class="prow linkrow" data-act="prospect" data-rank="${p.rank}">${face({n: p.n, id: 'pros-' + p.rank, tm: G.user}, 'sm')}<div class="pmain"><div class="pn">${esc(p.n)}${needs.has(p.pos) ? ' <span class="tag gold">Need</span>' : ''}</div><div class="psub">${p.pos} · ${esc(p.sch)} · board #${p.rank} · scouts ${p.lo}–${p.hi}</div></div></button><button class="btn sm go" data-act="draftP" data-rank="${p.rank}">Draft</button></div>`).join('')}</div>
    ${calls.length ? `<button class="srow hot" data-act="draftCalls"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON.trade}</svg></span><span class="slabel">${plu(calls.length, 'team')} calling about this pick</span><span class="sval">Trade down</span><span class="chev" aria-hidden="true">›</span></button>` : ''}
    <div class="row end"><button class="btn ghost" data-act="finishDraft">Auto-draft the rest</button><button class="btn" data-act="closeModal">Whole board</button></div>`);
}
function draftRecap() {
  const mine = myClass(), all = G.draft.order.filter(o => o.sel && o.sel.ovr != null);
  const steals = all.filter(o => o.sel.verdict === 'Steal' && o.owner !== G.user).sort((a, b) => (b.sel.ovr - b.sel.hi) - (a.sel.ovr - a.sel.hi)).slice(0, 3);
  const row = o => `<div class="prow resrow"><span class="num pickno">#${o.no}</span>${badge(o.owner, 1)}<div class="pmain"><div class="pn">${esc(o.sel.n)} <span class="muted small">${o.sel.pos}</span></div><div class="psub">Scouts ${o.sel.lo}–${o.sel.hi}</div></div>${ovrBadge(o.sel, "sm")}${verdictTag(o.sel.verdict)}</div>`;
  const avg = mine.length ? Math.round(mine.reduce((a, o) => a + o.sel.ovr, 0) / mine.length) : 0;
  const n = k => mine.filter(o => o.sel.verdict === k).length;
  popup('Training camp is over', mine.length ? `Your rookies came in at ${avg} OVR` : 'Final cuts', `${mine.length ? `<p class="small muted">${[n('Steal') ? `${n('Steal')} ahead of schedule` : '', n('Bust') ? `${n('Bust')} need${n('Bust') > 1 ? '' : 's'} time` : ''].filter(Boolean).join(' · ') || 'Right about where the scouts had them. Their first season will tell the rest.'}</p><h4 class="sub">Your rookies</h4>${mine.map(row).join('')}` : ''}${steals.length ? `<h4 class="sub">Rookies who impressed around the league</h4>${steals.map(row).join('')}` : ''}`);
}
// The draft: a bar that says who is on the clock and when you pick, a ticker of the picks around now,
// and three tabs: the big board, the full draft order round by round, and your picks.
function homeDraft() {
  G.draft.pool.forEach(p => { if (p.lo == null) E.scoutProspect(p); });
  const D = G.draft, slot = D.order[D.at], onClock = slot && slot.owner === G.user;
  const left = D.order.slice(D.at).filter(o => o.owner === G.user), next = left[0];
  const tr = E.teamRating(G.user), trade = tradeOpen();
  const calls = onClock && trade ? E.draftOffers().filter(o => !(UI.declined || []).includes(o.id)) : [];
  const tab = slot ? UI.dtab || 'board' : 'mine';
  // the bar
  const away = next ? next.no - slot.no : 0;
  const bar = `<section class="draftbar"><div class="dclock ${onClock ? 'me' : ''}">
      ${slot ? `<div class="kicker">${G.season} draft · Round ${slot.rd}</div><div class="dpick"><span class="num">#${slot.no}</span>${badge(slot.owner)}<div><b>${onClock ? 'You are on the clock' : esc(tname(slot.owner)) + ' are up'}</b><span class="small muted">${onClock ? (calls.length ? `${calls.length} team${calls.length !== 1 ? 's' : ''} calling about this pick` : 'Pick from the big board') : next ? `Your next pick: #${next.no}, ${away} pick${away === 1 ? '' : 's'} away` : 'You have no picks left'}</span></div></div>`
        : `<div class="kicker">${G.season} draft</div><div class="dpick"><div><b>Draft complete</b><span class="small muted">${myClass().length} player${myClass().length === 1 ? '' : 's'} added</span></div></div>`}
    </div><div class="row dbtns">${slot ? `${!onClock && trade && slot.pickId ? `<button class="btn" data-act="draftUp" data-id="${slot.pickId}">Trade for #${slot.no}</button>` : ''}${!onClock ? `<button class="btn" data-act="draftNext">Next pick</button>${next ? `<button class="btn go" data-act="toMyPick">Sim to my pick</button>` : ''}` : ''}${calls.length ? `<button class="btn" data-act="draftCalls">Calls · ${calls.length}</button>` : ''}<button class="btn ghost" data-act="finishDraft">Auto-draft the rest</button>` : `<button class="btn go lg" data-act="finishDraft">Finish the draft</button>`}${helpBtn('draft')}</div></section>`;
  // the ticker: the last few picks, the pick on the clock, the next ten
  const tick = D.order.slice(Math.max(0, D.at - 3), D.at + 11).map(o => {
    const cur = slot && o.no === slot.no, mine = o.owner === G.user;
    const tappable = trade && !o.sel && !mine && o.pickId;
    return `<div class="dtile ${cur ? 'cur' : ''} ${mine ? 'mine' : ''} ${o.sel ? 'done' : ''} ${tappable ? 'tap' : ''}" ${tappable ? `data-act="draftUp" data-id="${o.pickId}" role="button" tabindex="0" title="Trade for #${o.no}"` : ''}><div class="dtop"><span class="num">#${o.no}</span>${badge(o.owner, 1)}</div>${o.sel ? `<b>${esc(lastName(o.sel.n))}</b><span>${o.sel.pos}${o.sel.lo != null ? ` · ${o.sel.lo}–${o.sel.hi}` : ''}</span>` : cur ? `<b>${mine ? 'You' : esc(G.teams[o.owner].nick)}</b><span class="gold">${!mine && trade ? 'On the clock · trade' : 'On the clock'}</span>` : `<b>${mine ? 'You' : esc(G.teams[o.owner].nick)}</b><span>${trade && !mine && o.pickId ? `<button class="linkbtn" data-act="tradeUp" data-id="${o.pickId}">Trade up</button>` : 'Rd ' + o.rd}</span>`}</div>`;
  }).join('');
  const tabs = `<div class="seg dtabs">${[['board', 'Big board'], ['order', 'Draft order'], ...(trade ? [['trades', 'Trades']] : []), ['mine', `My picks · ${left.length + myClass().length}`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="seg" data-seg="dtab" data-k="${k}">${l}</button>`).join('')}</div>`;
  let body = '';
  // how many players go before your next pick: the board gets a line there
  const ahead = onClock ? 0 : next ? next.no - slot.no : null;
  const yourLine = k => (UI.dboardPos || 'ALL') !== 'ALL' || ahead == null || k !== ahead ? '' :
    `<div class="yourline"><span>${onClock ? 'You are on the clock' : `Your pick · #${next.no} · about ${ahead} player${ahead === 1 ? '' : 's'} go before it`}</span></div>`;
  if (tab === 'board') {
    const pos = UI.dboardPos || 'ALL', all = D.pool.filter(p => inGroup(p.pos, pos)), L = all.slice(0, Math.min(80, UI.dShow || 30));
    body = `${posChips('dboardPos', pos)}<div class="card dboard">${L.map((p, k) => { const line = yourLine(k); const st = tr.d[p.pos] && tr.d[p.pos][Math.max(0, E.STARTERS[p.pos] - 1)]; const fits = !st || p.hi > st.ovr;
      return `${line}<div class="dkrow"><span class="num drank">${p.rank}</span><div class="pmain" data-act="prospect" data-rank="${p.rank}"><div class="pn">${esc(p.n)} ${k === 0 && pos === 'ALL' ? '<span class="tag gold">Best available</span>' : ''}</div><div class="psub">${p.pos} · ${esc(p.sch)} · <span class="${p.potGrade === 'High' ? 'good' : p.potGrade === 'Medium' ? 'gold' : ''}">${p.potGrade} potential</span></div></div>
        <span class="dproj"><span class="projr ${fits ? 'gold' : ''}">${p.lo}–${p.hi}</span><span class="small muted">${fits ? (st ? 'Upgrade' : 'Fills a need') : 'Depth'}</span></span>
        <span class="dstart small deskonly">${st ? `Your ${p.pos}: <span class="${inCamp(st) ? '' : oc(st.ovr)}">${ovrNum(st)}</span> ${esc(lastName(st.n))}` : `<span class="tag bad">No ${p.pos}</span>`}</span>
        ${onClock ? `<button class="btn sm go" data-act="draftP" data-rank="${p.rank}">Draft</button>` : ''}</div>`; }).join('') || '<p class="muted">Nobody left at that position.</p>'}${all.length > L.length && L.length < 80 ? `<button class="btn ghost morebtn" data-act="dMore">Show more prospects</button>` : ''}</div>`;
  } else if (tab === 'trades') {
    body = draftTradesTab(D, slot);
  } else if (tab === 'order') {
    const rd = +(UI.dround || (slot ? slot.rd : 1));
    const R = D.order.filter(o => o.rd === rd);
    body = `<div class="wkchips">${[1, 2, 3, 4, 5, 6, 7].map(r => `<button class="chip ${r === rd ? 'on' : ''}" data-act="seg" data-seg="dround" data-k="${r}">Round ${r}${D.order.some(o => o.rd === r && o.owner === G.user) ? ' ●' : ''}</button>`).join('')}</div>
      <div class="card dorder">${R.map(o => { const cur = slot && o.no === slot.no, mine = o.owner === G.user, past = D.order.indexOf(o) < D.at;
        return `<div class="dkrow ${mine ? 'me' : ''} ${cur ? 'cur' : ''}"><span class="num drank">#${o.no}</span>${badge(o.owner, 1)}<div class="pmain"><div class="pn">${esc(tname(o.owner))}${o.orig !== o.owner ? ` <span class="small muted">via ${esc(G.teams[o.orig].nick)}</span>` : ''}</div>
          <div class="psub">${o.sel ? `<b>${esc(o.sel.n)}</b> · ${o.sel.pos} · ${esc(o.sel.sch || '')}` : cur ? '<span class="gold">On the clock</span>' : past ? '' : mine ? 'Your pick' : 'Upcoming'}</div></div>
          ${o.sel && o.sel.ovr != null ? (G.draftDone ? `${ovrBadge(o.sel, "sm")}${verdictTag(o.sel.verdict)}` : `<span class="ovrb sm proj">${o.sel.lo}–${o.sel.hi}</span>`) : !o.sel && !mine && trade && o.pickId && !past ? `<button class="btn sm" data-act="draftUp" data-id="${o.pickId}">${cur ? 'Trade for it now' : 'Trade up'}</button>` : ''}</div>`; }).join('')}</div>`;
  } else {
    body = `<div class="grid g2"><div class="card"><h3>Picks left</h3>${left.map(o => `<div class="dkrow me"><span class="num drank">#${o.no}</span><div class="pmain"><div class="pn">Round ${o.rd}${o.orig !== G.user ? ` <span class="small muted">via ${esc(G.teams[o.orig].nick)}</span>` : ''}</div><div class="psub">${slot && o.no === slot.no ? '<span class="gold">On the clock</span>' : slot ? `${plu(o.no - slot.no, 'pick')} away` : ''}</div></div></div>`).join('') || '<p class="muted small">No picks left.</p>'}</div>
      <div class="card"><h3>Your class</h3>${myClass().map(o => `<div class="dkrow"><span class="num drank">#${o.no}</span>${face(G.players[o.sel.id] || {n: o.sel.n, id: o.sel.id}, 'sm')}<div class="pmain"><div class="pn">${G.players[o.sel.id] ? pname(G.players[o.sel.id]) : esc(o.sel.n)}</div><div class="psub">${o.sel.pos} · ${G.draftDone ? `scouts ${o.sel.lo}–${o.sel.hi}` : 'real rating after training camp'}</div></div>${G.draftDone ? `${ovrBadge(o.sel, "sm")}${verdictTag(o.sel.verdict)}` : `<span class="ovrb sm proj">${o.sel.lo}–${o.sel.hi}</span>`}</div>`).join('') || '<p class="muted small">Nobody drafted yet.</p>'}</div></div>`;
  }
  const side = slot && (tab === 'board' || tab === 'order') ? `<aside class="draftside">${teamPanel('dNeedPos', UI.dboardPos)}</aside>` : '';
  return `${stepper(2)}${bar}<div class="dticker" role="list" aria-label="Draft order">${tick}</div>${slot ? tabs : ''}${side ? `<div class="draftgrid"><div class="draftmain">${body}</div>${side}</div>` : body}`;
}
// ---------- draft-day trades ----------
// Trade by pick (every upcoming pick, priced on the spot) or by team (their picks and what they would give for yours)
const pickChip = id => { const sl = E.draftSlotOf(id); return `<span class="pkchip ${sl && sl.rd === 1 ? 'r1' : ''}">${sl ? `<b>#${sl.no}</b> R${sl.rd}` : esc(E.assetName(id).replace(' Round ', ' R'))}</span>`; };
const pickChips = ids => ids.map(pickChip).join('<span class="pkplus">+</span>');
function upRow(o) {
  const r = E.moveUpPrice(o.pickId);
  return `<div class="dkrow tradepick"><span class="num drank">#${o.no}</span>${badge(o.owner, 1)}<div class="pmain"><div class="pn">${esc(tname(o.owner))} <span class="small muted">Round ${o.rd}${o.orig !== o.owner ? ` · via ${esc(G.teams[o.orig].nick)}` : ''}</span></div>
    <div class="psub">${r && r.give ? `<span class="small muted">Costs</span> ${pickChips(r.give)}` : `<span class="small muted">Out of reach: your picks after it add up to ${Math.round((r ? r.have / r.want : 0) * 100)}% of its value</span>`}</div></div>
    ${r && r.give ? `<button class="btn sm go" data-act="draftUp" data-id="${o.pickId}">Trade up</button>` : ''}</div>`;
}
function downRow(o) {
  const L = E.moveDownOffers(o.pickId), top = L[0];
  return `<div class="dkrow me tradepick"><span class="num drank">#${o.no}</span>${badge(G.user, 1)}<div class="pmain"><div class="pn">Your pick <span class="small muted">Round ${o.rd}</span></div>
    <div class="psub">${top ? `<span class="small muted">Best: ${esc(G.teams[top.from].nick)} gives</span> ${pickChips(top.get)}` : '<span class="small muted">Nobody behind you wants to move up right now</span>'}</div></div>
    ${L.length ? `<button class="btn sm" data-act="draftDown" data-id="${o.pickId}">Trade down · ${L.length}</button>` : ''}</div>`;
}
function draftTradesTab(D, slot) {
  const view = UI.dtrview || 'pick';
  const upcoming = D.order.slice(D.at).filter(o => o.pickId && !o.sel);
  const seg2 = `<div class="tfind-seg">${seg('dtrview', [['pick', 'By pick'], ['team', 'By team']], view)}</div>`;
  if (view === 'pick') {
    const rd = +(UI.dtround || (slot ? slot.rd : 1));
    const theirs = upcoming.filter(o => o.owner !== G.user && o.rd === rd && !(slot && o.no === slot.no && slot.owner !== G.user && false));
    const mine = upcoming.filter(o => o.owner === G.user);
    return `${seg2}<div class="grid g2 dtrades">
      <div class="card"><div class="cardh"><h3>Move up</h3><span class="small muted">Priced like real draft-day deals</span></div>
        <div class="wkchips">${[1, 2, 3, 4, 5, 6, 7].filter(r => upcoming.some(o => o.rd === r)).map(r => `<button class="chip ${r === rd ? 'on' : ''}" data-act="seg" data-seg="dtround" data-k="${r}">Round ${r}</button>`).join('')}</div>
        ${theirs.map(upRow).join('') || '<p class="small muted">No other team picks left in this round.</p>'}</div>
      <div class="card"><div class="cardh"><h3>Move down</h3><span class="small muted">Teams behind you that want your pick</span></div>
        ${mine.map(downRow).join('') || '<p class="small muted">You have no picks left in this draft.</p>'}</div></div>`;
  }
  // by team: every team with picks left, then that team's picks and what they would give for yours
  const teams = E.teamList().filter(t => t !== G.user && upcoming.some(o => o.owner === t)).sort((a, b) => upcoming.find(o => o.owner === a).no - upcoming.find(o => o.owner === b).no);
  const T = teams.includes(UI.dteam) ? UI.dteam : teams[0];
  if (!T) return seg2 + '<p class="muted">No other team has picks left.</p>';
  const needs = E.teamNeeds(T).filter(n => n.level !== 'Low' && n.pos !== 'K').slice(0, 3).map(n => n.pos);
  const theirPicks = upcoming.filter(o => o.owner === T);
  const offers = upcoming.filter(o => o.owner === G.user).flatMap(o => E.moveDownOffers(o.pickId).filter(x => x.from === T).map(x => ({...x, no: o.no})));
  return `${seg2}<div class="teamstrip">${teams.map(t => `<button class="tchip ${t === T ? 'on' : ''}" data-act="seg" data-seg="dteam" data-k="${t}">${badge(t, 1)}<span>#${upcoming.find(o => o.owner === t).no}</span></button>`).join('')}</div>
    <div class="grid g2 dtrades">
      <div class="card"><div class="cardh"><h3>${badge(T, 1)} ${esc(G.teams[T].name)}</h3><span class="small muted">${needs.length ? `Need ${needs.join(', ')}` : ''}</span></div>
        <div class="lbl">Their picks</div>${theirPicks.map(upRow).join('')}</div>
      <div class="card"><div class="cardh"><h3>For your picks</h3><span class="small muted">What the ${esc(G.teams[T].nick)} would give</span></div>
        ${offers.map((x, i) => { UI.dteamOffers = offers; return `<div class="dkrow tradepick"><span class="num drank">#${x.no}</span><div class="pmain"><div class="pn">Move down from #${x.no}</div><div class="psub"><span class="small muted">You get</span> ${pickChips(x.get)}</div></div><button class="btn sm go" data-act="draftTake" data-i="${i}">Take it</button></div>`; }).join('') || `<p class="small muted">The ${esc(G.teams[T].nick)} have nothing behind your picks to offer.</p>`}</div></div>`;
}
// One deal on one sheet, without leaving the draft
function draftUpSheet(pickId) {
  const r = E.moveUpPrice(pickId), sl = E.draftSlotOf(pickId), k = G.picks.find(x => x.id === pickId);
  if (!k) return;
  const who = k.owner, best = G.draft.pool[0];
  if (!r || !r.give) { popup('Draft day', `#${sl ? sl.no : ''} is out of reach`, `<p class="lead">The ${esc(G.teams[who].nick)} want about ${esc(E.valueWords(r ? r.want : 0))} for it, and your picks after it are only worth about ${esc(E.valueWords(r ? r.have : 0))} together.</p><p class="small muted">Picks in later years count too, and players can make up the rest.</p><div class="row"><button class="btn go" data-act="draftHaggle">Offer players too</button></div>`); UI.dealX = {partner: who, give: [], get: [pickId]}; return; }
  UI.dealX = {partner: who, give: r.give, get: r.get};
  const vg = r.give.reduce((a, id) => a + E.chartValue(id), 0), vt = E.chartValue(pickId);
  modal(`<div class="sheeth"><div><div class="kicker">Draft day · move up${sl ? ` to #${sl.no}` : ''}</div><h3>Trade with the ${esc(G.teams[who].nick)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="pkdeal"><div><div class="lbl">You send</div>${pickChips(r.give)}</div><div class="pkarrow" aria-hidden="true">→</div><div><div class="lbl">You get</div>${pickChips(r.get)}</div></div>
    <p class="small muted">${vg > vt * 1.02 ? `You pay about ${Math.round((vg / vt - 1) * 100)}% over what the pick is worth, which is the usual price of moving up.` : 'A fair price for the move.'}${best && sl ? ` Best player on the board right now: ${esc(best.n)} (${best.pos}).` : ''}</p>
    <div class="row end"><button class="btn" data-act="draftHaggle">Haggle on the phone</button><button class="btn go" data-act="draftDo">Make the trade</button></div>`, true);
}
function draftDownSheet(pickId) {
  const L = E.moveDownOffers(pickId), sl = E.draftSlotOf(pickId);
  UI.dteamOffers = L;
  modal(`<div class="sheeth"><div><div class="kicker">Draft day · your pick${sl ? ` #${sl.no}` : ''}</div><h3>Trade down</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${L.map((x, i) => `<div class="dkrow tradepick">${badge(x.from, 1)}<div class="pmain"><div class="pn">${esc(G.teams[x.from].name)}</div><div class="psub"><span class="small muted">You get</span> ${pickChips(x.get)}</div></div><button class="btn sm go" data-act="draftTake" data-i="${i}">Take it</button></div>`).join('') || '<p class="muted">Nobody behind you wants to move up right now.</p>'}
    <div class="row end"><button class="btn" data-act="closeModal">Keep the pick</button></div>`, true);
}
// Veterans cut in camp land here: the ones who would start for you, one tap to sign
function lateFA() {
  const d = E.depth(G.user), space = E.capSpace(G.user);
  const L = E.faPool().map(p => { const st = d[p.pos][E.STARTERS[p.pos] - 1]; return {p, up: st ? p.ovr - st.ovr : 99}; }).filter(x => x.up > 0 && x.p.pos !== 'K' && x.p.pos !== 'P').sort((a, b) => b.up - a.up || b.p.ovr - a.p.ovr).slice(0, 4);
  if (!L.length) return '';
  return `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h3>Late free agents</h3><button class="btn sm" data-act="faSheet">See all</button></div>
    <p class="small muted" style="margin-top:0">Cut in camp or still unsigned. Each would start for you. One-year deals, ${money(space)} cap space.</p>
    <div class="plist">${L.map(({p}) => { const price = E.midseasonPrice(p); return `<div class="trow">${pRow(p, d[p.pos][E.STARTERS[p.pos] - 1] ? depthShort(p) : '<span class="good">Fills an empty spot</span>')}<button class="btn sm go" data-act="midSign" data-id="${p.id}" ${price > space ? 'disabled title="Not enough cap space"' : ''}>Sign ${money(price)}</button></div>`; }).join('')}</div></div>`;
}
function homeCutdown() {
  const issues = E.userReady();
  if (!UI.cutSel) UI.cutSel = E.cutPlan();
  UI.cutSel = UI.cutSel.filter(id => G.players[id] && G.players[id].tm === G.user);
  const ros = E.roster(G.user), cap = G.cap[G.season];
  const sel = UI.cutSel.map(id => G.players[id]);
  const save = sel.reduce((s, p) => s + E.cutCost(p).save, 0), dead = sel.reduce((s, p) => s + E.cutCost(p).dead, 0);
  const after = ros.length - sel.length, spaceAfter = cap - E.payroll(G.user) + save;
  const d = E.depth(G.user);
  const starters = new Set(E.POS_ORDER.flatMap(pos => d[pos].slice(0, E.STARTERS[pos]).map(p => p.id)));
  const others = ros.filter(p => !UI.cutSel.includes(p.id)).sort((a, b) => (starters.has(a.id) - starters.has(b.id)) || E.playerValue(a) - E.playerValue(b));
  const row = (p, on) => { const c = E.cutCost(p), why = on ? E.cutReason(p.id) : ''; return `<label class="trow cut ${on ? 'sel' : ''}"><input type="checkbox" data-cut="${p.id}" ${on ? 'checked' : ''}>${pRow(p, `${why ? `<span class="cutwhy">${esc(why)}</span> · ` : ''}${starters.has(p.id) && !why ? '<b>Starter</b> · ' : ''}saves ${money(c.save)}${c.dead ? ` · ${money(c.dead)} dead` : ''}`)}</label>`; };
  const restr = E.cutRestr();
  const open = UI.cutOpen || UI.cutMine;
  return `${stepper(4)}<section class="hero"><div><h2>Camp and final roster${helpBtn('cutdown')}</h2>
    <p class="lead">Your rookies' real ratings are in. ${sel.length ? `Kickoff releases the ${plu(sel.length, 'player')} your staff suggests and gets you to ${E.ROSTER_MAX}.` : 'Your roster is ready.'}</p></div>
    <button class="btn go lg" data-act="startYear">Start the ${G.season} season</button></section>
  ${sel.length && !open ? `<div class="card planbar"><div class="rwtxt"><b>Kickoff releases ${plu(sel.length, 'player')}</b><span class="small muted">Your staff picked them to reach ${E.ROSTER_MAX}${restr.length ? `, plus ${plu(restr.length, 'restructure')} to fit the cap` : ''}.</span></div><button class="btn" data-act="cutOpen">See and change</button></div>` : ''}
  ${campCards()}
  <div class="cutbar card"><div class="kpis">
    <div><b class="num ${after > 53 ? 'bad' : 'good'}">${after}</b><span>Players${sel.length ? ' after cuts' : ''}</span></div>
    <div><b class="num ${spaceAfter < 0 ? 'bad' : 'good'}">${money(spaceAfter)}</b><span>Cap space</span></div>
    ${dead ? `<div><b class="num">${money(dead)}</b><span>New dead money</span></div>` : ''}</div>
    <div class="row end">${ros.length < 53 ? `<button class="btn" data-act="fillRoster">Fill ${53 - ros.length} open spot${53 - ros.length !== 1 ? 's' : ''} at the minimum</button>` : ''}${sel.length || ros.length > 53 ? `<button class="btn ghost" data-act="cutAuto">Suggest again</button><button class="btn" data-act="cutApply" ${sel.length ? '' : 'disabled'}>Release ${sel.length} player${sel.length === 1 ? '' : 's'}</button>` : ''}</div>
    ${issues.length && !sel.length ? `<div class="small bad">${issues.map(esc).join(' ')}</div>` : (E.roster(G.user).length < E.ROSTER_MAX ? `<div class="small muted">Open spots fill with minimum-salary players when the season starts.</div>` : '<div class="small good">Roster is set at 53. You can start the season.</div>')}</div>
  ${lateFA()}
  ${open ? `<div class="grid g2"><div class="card"><h3>Release list</h3>${restr.length ? `<p class="small muted" style="margin-top:0">First, restructure ${restr.map(r => `${esc(G.players[r.id].n)} (+${money(r.save)})`).join(', ')}: nobody has to leave for that money.</p>` : ''}<div class="plist">${sel.map(p => row(p, true)).join('') || '<p class="muted">Nobody selected.</p>'}</div></div>
  <div class="card"><h3>Everyone else</h3><div class="plist scroll">${others.map(p => row(p, false)).join('')}</div></div></div>` : sel.length ? '' : '<button class="btn" data-act="cutOpen">Release someone</button>'}`;
}

// ---------- playing on: the season runs until something needs you ----------
// Same game, fewer taps. Weeks are played one after another and it stops the moment there is a decision to make.
// You choose what counts as a reason to stop. Playing a single week is always one tap away.
const STOP_KEY = '21-0-stops';
const STOPS = [['hurt', 'A starter gets hurt', 'Out two weeks or more'], ['big', 'A national TV game is next', 'Set your plan, or watch it live'], ['skid', 'You lose two in a row', 'A chance to fix something']];
const stopsOn = (() => { let o = {}; try { o = JSON.parse(localStorage.getItem(STOP_KEY) || '{}') || {}; } catch (e) { /* storage unavailable */ } return Object.fromEntries(STOPS.map(([k]) => [k, o[k] !== 0])); })();
function stopWhy(mark) {
  const s = G.season, w = G.week;
  if (G.phase === 'deadline') return {k: 'deadline'};
  const hurt = (G.injLog || []).slice(mark).filter(x => x.wk >= 2 && G.players[x.id] && G.players[x.id].tm === G.user && G.players[x.id].inj);
  if (stopsOn.hurt && hurt.length) return {k: 'hurt', ids: hurt.map(x => x.id)};
  const mine = userGameIn(s, w), k = mine && E.streak(G.user, s);
  if (stopsOn.skid && k && !k.win && k.n % 2 === 0) return {k: 'skid', n: k.n};
  const nx = E.seasonGames(s).find(([wk, a, h]) => wk === w + 1 && (a === G.user || h === G.user)), pt = nx && E.primeOf(s, nx[0], nx[1], nx[2]);
  if (stopsOn.big && pt) return {k: 'big', n: pt.n, at: pt.at};
  return null;
}
function playOn() {
  if (!['preseason', 'season', 'deadline'].includes(G.phase)) return;
  closeModal(); funOf();
  const w0 = G.week + 1, before = outlook(), bmark = (G.brkLog || []).length, closing = G.phase === 'deadline';
  let why = null;
  if (closing) { G.offers = []; UI.give = []; UI.get = []; }
  simWithReel(`${G.season} season`, () => {
    G.phase = 'season';
    while (!why && G.week < 18) {
      const w = G.week + 1, mark = (G.injLog || []).length; E.simWeek(w);
      if (w === E.DEADLINE_WEEK) { G.phase = noTrades() ? 'season' : 'deadline'; E.updateConfidence('deadline'); E.refreshOffers(); UI.tview = null; }
      if (w < 18) why = stopWhy(mark);
    }
    UI.proj = null; if (G.week >= 18) finishRegular();
  }, haul => { if (!why) return false; UI.cp = {s: G.season, w0, w: G.week, before, haul, why, bmark}; checkpoint(true); return true; });
}
// Where it stopped, why, and everything you can do about it on one sheet
function checkpoint(first) {
  const C0 = UI.cp; if (!C0 || C0.s !== G.season || C0.w !== G.week) return;
  const {why, haul} = C0, s = G.season, r = E.record(G.user, s), k = E.streak(G.user, s), L = userGames(s).filter(g => !g.po && g.wk >= C0.w0), trades = tradeOpen();
  const P = (why.ids || []).map(id => G.players[id]).filter(Boolean), nx = E.seasonGames(s).find(([w, a, h]) => w > G.week && (a === G.user || h === G.user));
  const title = {deadline: 'Trade deadline', hurt: P.length > 1 ? `${P.length} starters are hurt` : P[0] ? `${esc(P[0].n)} is hurt` : 'Injury report', skid: `${why.n} straight losses`, big: `${esc(why.n)} is next`}[why.k];
  const d = E.depth(G.user), space = E.capSpace(G.user);
  const fixRow = p => {
    const starter = d[p.pos][E.STARTERS[p.pos] - 1], x = (G.injLog || []).filter(y => y.id === p.id).pop(), out = !p.inj ? '' : x && x.wk === 99 ? 'out for the season' : `out about ${plu(p.injW || (x && x.wk) || 2, 'week')}`;
    const fa = E.faPool().find(q => q.pos === p.pos && q.ovr > (starter ? starter.ovr : 0) && E.midseasonPrice(q) <= space);
    return `<div class="trow cpfix">${pRow(p, `<span class="bad">${out}</span> · ${starter ? `${esc(lastName(starter.n))} (${ovrNum(starter)}) fills in` : 'nobody behind him'}`)}<div class="row nowrap">${fa ? `<button class="btn sm go" data-act="cpSign" data-id="${esc(fa.id)}">Sign ${esc(lastName(fa.n))} ${fa.ovr} · ${money(E.midseasonPrice(fa))}</button>` : '<span class="small muted">No better free agent</span>'}${trades ? `<button class="btn sm" data-act="needPos" data-pos="${p.pos}">Trade for one</button>` : ''}</div></div>`;
  };
  const need = why.k === 'skid' ? E.teamNeeds()[0] : null, off = offerCount();
  const act = why.k === 'hurt' ? P.map(fixRow).join('')
    : why.k === 'skid' && need ? `<button class="srow" data-act="needPos" data-pos="${need.pos}"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.target}</svg></span><span class="slabel">Your weak spot: ${need.pos}</span><span class="sval">See who could start</span><span class="chev" aria-hidden="true">›</span></button>`
      : why.k === 'big' ? `<p class="small muted">${esc(why.at)}. The whole country is watching: fans react 50% more.</p>` : '';
  const offers = trades && off ? `<button class="srow hot" data-act="openInbox"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON.trade}</svg></span><span class="slabel">${plu(off, 'trade offer')} waiting</span><span class="sval">Look</span><span class="chev" aria-hidden="true">›</span></button>` : '';
  let up = '';
  if (nx) { const home = nx[2] === G.user, opp = home ? nx[1] : nx[2]; UI.nextOpp = {opp, home, w: nx[0]};
    up = `<div class="upnext">${badge(opp, 1)}<span class="unmain"><span class="kicker">Next · Week ${nx[0]}</span><b>${home ? 'vs' : 'at'} ${esc(G.teams[opp].nick)} · ${Math.round(E.matchup(opp, home).p * 100)}% to win</b></span><button class="btn sm" data-act="matchSheet">Set plan</button></div>`; }
  const brk = (G.brkLog || []).slice(C0.bmark).filter(x => G.players[x.id] && G.players[x.id].tm === G.user);
  const body = `<div class="sheeth"><div><div class="kicker">${s} · ${L.length > 1 ? `Weeks ${C0.w0} to ${G.week}` : `Week ${G.week}`}</div><h3>${title}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="grec"><span><b class="num">${r.w}-${r.l}</b> record</span>${k ? `<span class="${k.win ? 'good' : 'bad'}">${k.win ? flameIco(FUN.heat(k.n)) : ''}${k.win ? 'W' : 'L'}${k.n} streak</span>` : ''}${r.l === 0 && r.w >= 3 ? `<span class="gold">${21 - r.w} from 21-0</span>` : ''}</div>
    ${L.length ? `<div class="rstrip cpres">${L.map(gameChip).join('')}</div>` : ''}
    ${act}${offers}
    ${brk.map(x => `<button class="srow hot" data-act="player" data-id="${esc(x.id)}"><span class="sicon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.target}</svg></span><span class="slabel">${esc(G.players[x.id].n)} is breaking out</span><span class="sval">${x.old} → ${x.now}</span></button>`).join('')}
    ${haulCard(haul)}${G.daily && !G.kept ? starLine() : ''}${movedLine(C0.before)}${up}${shotCard('mini')}
    <button class="linkbtn small cpstops" data-act="stopsSheet">Change what stops the season</button>
    <div class="row end">${why.k === 'deadline' ? `<button class="btn" data-act="playOn">Play</button><button class="btn go" data-act="closeModal">To the deadline</button>`
    : `${why.k === 'big' ? '<button class="btn" data-act="playWeek" data-pt="1" data-watch="1">Watch it live</button>' : `<button class="btn" data-act="playWeek">Just Week ${G.week + 1}</button>`}<button class="btn go" data-act="playOn">${PLAY_ICO}Play</button>`}</div>`;
  UI.sheetStack = []; UI.pushSheet = null; modal(body);
  if (first) { if (k) buzz(20); if (haul && haul.wins && haul.wins === haul.games) party(50); haulPlay(haul); }
  else { const b = $('#hx-bar'); if (b) { b.style.width = haul.b.pct * 100 + '%'; $('#hx-lv').textContent = haul.b.n; } }
}
const PLAY_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
function stopsSheet() {
  modal(`<div class="sheeth"><div><div class="kicker">Play</div><h3>What should stop the season?</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">Play runs week after week until one of these happens. The trade deadline always stops it.</p>
    ${STOPS.map(([k, t, sub]) => `<button class="stoprow" data-act="stopTog" data-k="${k}" role="switch" aria-checked="${stopsOn[k]}"><span><b>${t}</b><span class="small muted">${sub}</span></span><i class="tog ${stopsOn[k] ? 'on' : ''}"></i></button>`).join('')}
    <div class="row end"><button class="btn go" data-act="${UI.cp && UI.cp.s === G.season && UI.cp.w === G.week ? 'cpBack' : 'closeModal'}">Done</button></div>`);
}
// ---------- the offseason plan: your staff fills it in, you change what you like ----------
const isStarter = p => { const L = E.depth(G.user)[p.pos], i = L.indexOf(p); return i > -1 && i < E.STARTERS[p.pos]; };
const keepPrice = p => E.resignPrice(p, E.yearsFor(p));
function keepPlan() {
  const open = Object.keys(G.resign || {}).filter(id => G.players[id] && G.players[id].tm === G.user && !G.resign[id].done).map(id => G.players[id]);
  if (!UI.keep || UI.keep.s !== G.season || UI.keep.t !== G.user) {
    UI.keep = {s: G.season, t: G.user, on: {}};
    let room = E.capSpace(G.user) - 4;
    const st = new Set(open.filter(isStarter)), rank = p => (st.has(p) ? 100 : 0) + p.ovr;
    for (const p of open.filter(p => st.has(p) || (p.age <= 26 && (p.pot || p.ovr) >= 72)).sort((a, b) => rank(b) - rank(a))) { const c = keepPrice(p); if (c <= room) { UI.keep.on[p.id] = 1; room -= c; } }
  }
  const keep = open.filter(p => UI.keep.on[p.id]), go = open.filter(p => !UI.keep.on[p.id]), cost = keep.reduce((a, p) => a + keepPrice(p), 0);
  return {keep, go, cost, left: E.capSpace(G.user) - cost, lost: go.filter(isStarter)};
}
// Which contracts to restructure so every starter fits: the biggest savings first, nobody leaves
function roomPlan() {
  const st = keepPlan(), want = [...st.keep, ...st.lost].reduce((a, p) => a + keepPrice(p), 0) + 1, L = [];
  let room = E.capSpace(G.user), save = 0;
  for (const p of E.roster(G.user).filter(x => E.restructureInfo(x)).sort((a, b) => E.restructureInfo(b).save - E.restructureInfo(a).save)) { if (room >= want) break; const v = E.restructureInfo(p).save; L.push(p); room += v; save += v; }
  return room > E.capSpace(G.user) && (st.lost.length || st.left < 0) ? {L, save, all: room >= want} : null;
}
function keepBar() {
  const K = keepPlan(), RP = roomPlan(), over = K.left < 0 && (K.keep.length || !RP), wins = K.lost.length ? -E.winsDelta(G.user, [], K.lost.map(p => p.id)) : 0;
  return `<div class="card planbar ${over ? 'over' : ''}"><div class="rwtxt"><b>${K.keep.length ? `Keeping ${K.keep.length} for ${money(K.cost)}` : 'Keeping nobody'}</b><span class="small muted">${over ? `<span class="bad">${money(-K.left)} over your cap space.</span> Turn someone off or make room.` : `${K.left < 0 ? `<span class="bad">${money(-K.left)} over the cap</span>` : `${money(K.left)} left to spend`}${K.lost.length ? ` · <span class="${wins >= .5 ? 'bad' : ''}">${plu(K.lost.length, 'starter')} leaving${wins >= .1 ? `, about ${wins.toFixed(1)} wins` : ''}</span>` : ' · every starter stays'}`}</span></div>
    <div class="row nowrap">${RP ? `<button class="btn ${over || E.capSpace(G.user) < 0 ? 'go' : ''}" data-act="keepRoom" title="Moves part of their cap hit into later years. Nobody leaves.">Restructure ${RP.L.length} for ${money(RP.save)}</button>` : ''}<button class="btn ghost" data-act="capRoom">Cut someone</button></div>
    ${RP ? '<p class="small muted planwhy">Restructuring moves their cap hits into later years. Nobody leaves.</p>' : ''}</div>`;
}
const togBtn = (on, act, id, label, off) => `<button class="togbtn ${on ? 'on' : ''}" data-act="${act}" data-id="${esc(id)}" role="switch" aria-checked="${!!on}" ${off ? 'disabled' : ''}><span>${label}</span><i class="tog ${on ? 'on' : ''}"></i></button>`;
// Free agency: one target for each real need, inside the budget, each one yours to swap or drop
function faTargets(pos, bar) { return E.faPool().filter(p => p.pos === pos && p.ovr >= bar + 2 && p.age <= 33 && !((G.fa.walked || {})[p.id])).sort((a, b) => b.ovr - a.ovr); }
function faPlan() {
  const key = [G.season, G.user, G.fa.wave].join('|');
  if (!UI.fap || UI.fap.key !== key) {
    const F = UI.fap = {key, rows: []}; // rookies need room too, unless there are contracts left to restructure when they arrive
    const later = E.roster(G.user).reduce((a, p) => a + ((E.restructureInfo(p) || {}).save || 0), 0); let room = E.capSpace(G.user) - (later >= 10 ? 1 : 8);
    for (const n of E.teamNeeds(G.user).filter(x => x.level !== 'Low' && x.pos !== 'K').slice(0, 5)) {
      const bar = n.starters.length ? n.starters[n.starters.length - 1].ovr : 0, L = faTargets(n.pos, bar), pick = L.find(p => E.faPrice(p, E.yearsFor(p)) <= room) || L.slice().sort((a, b) => E.faPrice(a) - E.faPrice(b))[0];
      if (!pick) continue;
      const c = E.faPrice(pick, E.yearsFor(pick)), on = c <= room && F.rows.length < 4; if (on) room -= c;
      F.rows.push({pos: n.pos, id: pick.id, on, level: n.level});
    }
  }
  UI.fap.rows = UI.fap.rows.filter(r => G.players[r.id] && G.players[r.id].tm === 'FA');
  const on = UI.fap.rows.filter(r => r.on), cost = on.reduce((a, r) => { const p = G.players[r.id]; return a + E.faPrice(p, E.yearsFor(p)); }, 0);
  return {rows: UI.fap.rows, on, cost, left: E.capSpace(G.user) - cost};
}
const faGoLabel = () => { const n = faPlan().on.length; return n ? `Sign ${n}, end wave ${G.fa.wave}` : `End wave ${G.fa.wave}`; };
function faPlanCard() {
  if (G.fa.wave > 3) return '';
  const F = faPlan(), d = E.depth(G.user); if (!F.rows.length) return '';
  const over = F.on.length && F.left < 0;
  return `<div class="card faplan"><div class="cardh"><h3>Your shortlist</h3><span class="small ${over ? 'bad' : 'muted'}">${F.on.length ? `${money(F.cost)} · ${over ? `${money(-F.left)} over` : `${money(F.left)} left`}` : 'Nobody picked'}</span></div>
    <p class="small muted">${F.on.length ? 'Your staff picked one upgrade for each need. Switch any of them off, swap him, or tap him to negotiate.' : 'One upgrade for each need. Your staff left them off to save cap space, so switch on whoever you want.'} Everyone else is on the market below.</p>
    ${F.rows.map((r, i) => { const p = G.players[r.id], st = d[p.pos][E.STARTERS[p.pos] - 1], yrs = E.yearsFor(p); return `<div class="trow planrow ${r.on ? 'sel' : ''}"><button class="prow linkrow" data-act="faOpen" data-id="${esc(p.id)}">${face(p, 'sm')}<span class="pmain"><span class="pn">${esc(p.n)} <span class="tag ${r.level === 'High' ? 'gold' : ''}">${p.pos}</span></span><span class="psub">${st ? `${ovrNum(p)} over your ${ovrNum(st)}` : `${ovrNum(p)}, fills an empty spot`} · ${plu(yrs, 'year')}</span></span></button>
      <div class="row nowrap"><button class="btn sm ghost" data-act="fapSwap" data-i="${i}">Swap</button>${togBtn(r.on, 'fapTog', p.id, money(E.faPrice(p, yrs)))}</div></div>`; }).join('')}</div>`;
}
// What the wave did, kept on the page so nothing has to be closed
function faResult() {
  const R = UI.faRes; if (!R || R.s !== G.season || R.now !== G.fa.wave) return '';
  const row = (id, sub, tag) => { const p = G.players[id]; return p ? `<div class="prow resrow">${face(p, 'sm')}<div class="pmain"><div class="pn">${esc(p.n)} <span class="muted small">${p.pos} ${ovrNum(p)}</span></div><div class="psub">${sub}</div></div>${tag}</div>` : ''; };
  const oth = [...R.lost, ...R.notable].filter((x, i, L) => L.findIndex(y => y.id === x.id) === i).slice(0, 8);
  return `<div class="card fares"><div class="cardh"><h3>Wave ${R.wave} results</h3><span class="small ${R.got.length ? 'good' : 'muted'}">${R.got.length ? `${plu(R.got.length, 'player')} signed` : 'Nobody signed'}</span></div>
    ${R.got.map(id => row(id, G.players[id] ? `${money(G.players[id].cap)} a year` : '', '<span class="tag good">Yours</span>')).join('')}
    ${R.miss.map(id => row(id, 'Turned you down. Tap him on the market to negotiate', '<span class="tag bad">No deal</span>')).join('')}
    ${oth.length ? `<details class="fold" data-fold="fares" ${foldOpen('fares')}><summary>Who signed elsewhere</summary>${oth.map(x => row(x.id, `${esc(G.teams[x.t].nick)}: ${money(x.apy)} × ${x.yrs} yr`, badge(x.t, 1))).join('')}</details>` : ''}
    ${G.fa.wave <= 3 ? `<p class="small muted">Asking prices just dropped about 12% for wave ${G.fa.wave}.</p>` : ''}</div>`;
}
// Camp and the final roster are one stop: release the suggested cuts and kick off in one tap
function startYear() {
  if (!UI.cutSel) UI.cutSel = E.cutPlan();
  const n0 = E.roster(G.user).length, after = n0 - UI.cutSel.length;
  if (UI.cutMine && after > E.ROSTER_MAX) { toast(`Pick ${after - E.ROSTER_MAX} more to release, or tap Suggest again.`); UI.cutOpen = true; render(); return; }
  const r = E.applyCuts(UI.cutSel), cuts = r.cuts.slice(); UI.cutSel = []; UI.cutMine = false;
  if (E.userReady().length) cuts.push(...E.fixRoster().cuts);
  if (E.userReady().length) { UI.cutSel = null; persist(); render(); popup('Final roster', 'Almost there', vban('warn', 'Still not ready', esc(E.userReady().join(' ')))); return; }
  E.startSeason2(); E.refreshOffers(); UI.tview = null; UI.tab = 'home'; UI.proj = null; persist(); render(); toTop();
  const add = (G.autoFilled || []).filter(x => !x.released).length;
  toast(`${G.season} is here.${cuts.length ? ` Released ${cuts.length}.` : ''}${add ? ` Signed ${add} at the minimum to fill the roster.` : ''}`);
}

// ---------- roster: lineup, depth, needs, stats ----------
const OFF_ROWS = [[['WR', 0], ['OT', 0], ['IOL', 0], ['IOL', 1], ['IOL', 2], ['OT', 1], ['TE', 0], ['WR', 1]], [['WR', 2], ['QB', 0]], [['RB', 0]]];
const DEF_ROWS = [[['S', 0], ['S', 1]], [['CB', 0], ['LB', 0], ['LB', 1], ['CB', 1]], [['CB', 2], ['EDGE', 0], ['DT', 0], ['DT', 1], ['EDGE', 1]]];
function slotChip(d, pos, i, needs) {
  const p = d[pos][i];
  const n = needs.find(x => x.pos === pos);
  const lab = E.STARTERS[pos] > 1 ? pos + (i + 1) : pos;
  if (!p) return `<button class="slot empty" data-act="depthPos" data-pos="${pos}"><span class="slab">${lab}</span><span class="sname">Empty</span></button>`;
  return `<button class="slot ${n && n.level === 'High' ? 'weak' : ''}" data-act="depthPos" data-pos="${pos}" aria-label="${lab}: ${esc(p.n)}, ${ovrNum(p)} overall">${face(p)}<span class="sovr ${inCamp(p) ? 'proj' : oc(p.ovr)}">${inCamp(p) ? '?' : p.ovr}</span><span class="sname">${esc(lastName(p.n))}${cPatch(p)}${trendOf(p, 1)}</span>${tagChips(p, 'srole')}<span class="slab">${lab}</span></button>`;
}
// a role chip only when it says more than 'starter'
const roleChip = p => tagChips(p);
function lineupView() {
  const d = E.depth(G.user), needs = E.teamNeeds(), tr = E.teamRating(G.user);
  const field = (title, rows, sub) => `<div class="card fieldcard"><div class="cardh"><h3>${title}</h3><span class="tag">${sub}</span></div>
    <div class="field">${rows.map(r => `<div class="frow">${r.map(([pos, i]) => slotChip(d, pos, i, needs)).join('')}</div>`).join('')}</div></div>`;
  const order = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL', 'EDGE', 'DT', 'LB', 'CB', 'S', 'K', 'P'];
  const bench = pos => d[pos].slice(E.STARTERS[pos]);
  const hurt = pos => E.roster(G.user).filter(p => p.inj && p.pos === pos);
  const mob = `<div class="mobonly card mdepth">${order.map(pos => { const L = d[pos], n = E.STARTERS[pos], nd = needs.find(x => x.pos === pos), B = bench(pos), H = hurt(pos); return `<button class="mrow" data-act="depthPos" data-pos="${pos}"><span class="dpos">${pos}${nd ? `<i class="g${RANK_LETTER(nd.rank)}">${RANK_LETTER(nd.rank)}</i>` : ''}</span><span class="mcol"><span class="mfaces">${L.slice(0, n).map(p => `<span class="mp">${face(p, 'sm')}<span><b class="${inCamp(p) ? '' : oc(p.ovr)}">${ovrNum(p)}</b> ${esc(lastName(p.n))}${trendOf(p, 1)}${roleChip(p)}</span></span>`).join('') || '<span class="bad small">Empty</span>'}</span>${B.length || H.length ? `<span class="mbench">${[B.length ? plu(B.length, 'backup') : '', H.length ? `<span class="bad">${H.length} hurt</span>` : ''].filter(Boolean).join(' · ')}</span>` : ''}</span><span class="chev" aria-hidden="true">›</span></button>`; }).join('')}</div>`;
  // everyone who is not starting, by position, so nobody disappears off the depth chart
  const benchCard = `<div class="card benchcard"><div class="cardh"><h3>Bench</h3><span class="small muted">${order.reduce((a, pos) => a + bench(pos).length, 0)} backups · tap to change the depth chart</span></div>
    <div class="benchgrid">${order.filter(pos => bench(pos).length || hurt(pos).length).map(pos => `<button class="benchpos" data-act="depthPos" data-pos="${pos}"><span class="dpos">${pos}</span><span class="benchlist">${bench(pos).map(p => `<span class="bp">${face(p, 'xs')}<span class="bpn">${esc(lastName(p.n))}${trendOf(p, 1)}</span><b class="${inCamp(p) ? '' : oc(p.ovr)}">${ovrNum(p)}</b>${p.pos !== pos ? `<span class="small muted">${p.pos}</span>` : ''}</span>`).join('')}${hurt(pos).map(p => `<span class="bp hurt">${face(p, 'xs')}<span class="bpn">${esc(lastName(p.n))}</span><span class="tag bad">Hurt</span></span>`).join('')}</span></button>`).join('')}</div></div>`;
  return `${captainsCard()}${mob}<div class="deskonly"><p class="hint">Tap a player to change the depth chart. Red ring: a big need.</p>
    <div class="grid">${field('Offense', OFF_ROWS, `${tr.off} OVR`)}${field('Defense', DEF_ROWS, `${tr.def} OVR`)}</div>
    <div class="card" style="margin-top:14px"><div class="cardh"><h3>Specialists</h3></div><div class="frow left">${slotChip(d, 'K', 0, needs)}${slotChip(d, 'P', 0, needs)}</div></div>
    ${benchCard}</div>`;
}
// Captains: who wears the C on each side of the ball, and what it does for the room
function captainsCard() {
  const c = E.captains(), nm = side => { const p = G.players[c[side]]; return p ? `<button class="linkbtn" data-act="captSheet" data-k="${side}">${esc(lastName(p.n))}</button>` : `<button class="linkbtn" data-act="captSheet" data-k="${side}">pick one</button>`; };
  return `<p class="captline"><span class="cpatch">C</span> Captains: ${nm('off')} on offense, ${nm('def')} on defense</p>`;
}
function captSheet(side) {
  const c = E.captains(), L = E.captainCandidates(side).slice(0, 10);
  modal(`<div class="sheeth"><div><div class="kicker">${side === 'off' ? 'Offense' : 'Defense'} · starters only</div><h3>Pick a captain</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">Veterans who play well lead best. Changing captains in the middle of a season can sting the room. Trading or cutting a captain costs much more than an ordinary player.</p>
    <div class="plist">${L.map(p => `<div class="trow ${c[side] === p.id ? 'sel' : ''}">${pRow(p, `${Math.floor(p.age) >= 28 ? 'Veteran' : 'Young leader'}`)}${c[side] === p.id ? '<span class="tag gold">Captain</span>' : `<button class="btn sm" data-act="captSet" data-k="${side}" data-id="${p.id}">Make captain</button>`}</div>`).join('')}</div>
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
// Who sets the order at a spot: the coach, or you (and whether he may still change it)
function depthCoachLine(pos) {
  const manual = (G.depthBy || {})[pos] === 'you', on = G.coachDepth !== false;
  return `<div class="coachdepth"><p class="small muted" style="margin:0">${manual ? (on ? 'Your order. The coach changes it only if a backup is clearly better, and tells you.' : 'Your order. It stands.') : on ? 'The coach sets this before every game: the better player starts, and a hot hand wins a close call. Move a player to set it yourself.' : 'Sorted by overall. Move a player to set it yourself.'}</p>
    <label class="switch"><input type="checkbox" data-act="coachDepthToggle" ${on ? 'checked' : ''}><span>Coach handles the depth chart</span></label></div>`;
}
function depthModal(pos) {
  const L = E.depth(G.user)[pos];
  const n = E.STARTERS[pos];
  modal(`<div class="sheeth"><div><div class="kicker">Depth chart</div><h3>${pos}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${depthCoachLine(pos)}
    <div class="plist">${L.map((p, i) => `<div class="trow ${i < n ? 'sel' : ''}"><span class="num pickno">${i + 1}</span>${pRow(p, (i < n ? '<b>Starting</b>' : `#${i + 1} on the depth chart`) + (p.pos !== pos ? ` · <span class="warn">from ${p.pos}, plays ${p.ovr - E.flexPen(p, pos)}</span> <button class="linkbtn" data-act="flexMove" data-id="${p.id}" data-k="">Send back</button>` : ''))}
      <div class="row nowrap"><button class="btn icon sm" data-act="depthMove" data-pos="${pos}" data-id="${p.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(p.n)} up">↑</button><button class="btn icon sm" data-act="depthMove" data-pos="${pos}" data-id="${p.id}" data-d="1" ${i === L.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(p.n)} down">↓</button></div></div>`).join('')}</div>
    ${(() => { const C = E.roster(G.user).filter(p => p.pos !== pos && !p.inj && E.canFlex(p, pos) && !L.includes(p)).sort((a, b) => (b.ovr - E.flexPen(b, pos)) - (a.ovr - E.flexPen(a, pos))).slice(0, 4);
      return C.length ? `<h4 class="sub">Can also play ${pos}</h4><div class="plist">${C.map(p => `<div class="trow">${pRow(p, `would play ${pos} at ${p.ovr - E.flexPen(p, pos)}`)}<button class="btn sm" data-act="flexMove" data-id="${p.id}" data-k="${pos}">Move here</button></div>`).join('')}</div>` : ''; })()}
    <div class="row end">${(G.depthBy || {})[pos] === 'you' ? `<button class="btn ghost" data-act="depthReset" data-pos="${pos}">Let the coach set it</button>` : ''}<button class="btn" data-act="needPos" data-pos="${pos}">Find an upgrade</button><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
function statsView() {
  const ros = E.roster(G.user);
  const cut = false;
  const opts = seasonsFor({pos: 'QB', id: ''}).map(x => [x.key, x.label]);
  if (!UI.statKey || !opts.some(o => o[0] === UI.statKey)) UI.statKey = defaultStatKey();
  const shown = GROUPS.filter(g => UI.rosterPos === 'ALL' || g[0] === UI.rosterPos);
  const table = ([gk, label, poss, sch]) => {
    const cols = COLS[sch], rows = [];
    for (const pos of poss) E.depth(G.user)[pos].concat(ros.filter(p => p.pos === pos && p.inj)).forEach((p, i) => {
      const s = (seasonsFor(p).find(x => x.key === UI.statKey) || {}).s || {};
      const starter = i < E.STARTERS[pos] && !p.inj;
      rows.push(`<tr class="${starter ? 'st' : ''}"><td class="muted">${starter ? `<b>${pos}${E.STARTERS[pos] > 1 ? i + 1 : ''}</b>` : pos}</td>
        <td class="pcell"><div class="row nowrap">${face(p, 'xs')}${pname(p)}${injTag(p)}${formTag(p)}</div></td>
        <td class="num">${Math.floor(p.age)}</td><td>${ovrBadge(p, "sm")}</td><td class="num">${money(p.cap)}</td><td class="num">${p.end}</td>
        <td class="num muted">${Math.round(E.playerValue(p))}</td>${cols.map(([k]) => `<td class="num scol">${fmtStat(s[k])}</td>`).join('')}</tr>`);
    });
    return `<div class="card"><div class="cardh"><h3>${label}</h3><span class="small muted">${rows.length}</span></div><div class="tw"><table class="tbl rtable"><thead><tr><th>Spot</th><th>Player</th><th>Age</th><th>OVR</th><th>Cap</th><th>Thru</th><th>Value</th>
      ${cols.map(([, l], i) => `<th class="num scol${i === 0 ? ' sfirst' : ''}">${l}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
  };
  return `<div class="toolbar"><div class="chips">${[['ALL', 'All'], ...GROUPS.map(g => [g[0], g[0] === 'REC' ? 'WR/TE' : g[0] === 'ST' ? 'K/P' : g[0]])].map(([k, l]) => `<button class="chip ${UI.rosterPos === k ? 'on' : ''}" data-act="rpos" data-k="${k}">${l}</button>`).join('')}</div>
    ${dd('statKey', opts.map(([k, l]) => ({v: k, label: l, sub: k[0] === 's' ? 'Simulated season' : 'Real NFL stats'})), UI.statKey)}</div>
    <div class="grid">${shown.map(table).join('')}</div>`;
}
function renderRoster() {
  const ros = E.roster(G.user);
  const views = [['lineup', 'Lineup'], ['needs', 'Needs'], ['staff', 'Coaches'], ['stats', 'Stats']];
  const body = UI.rview === 'needs' ? `<div class="card">${needsList()}</div>` : UI.rview === 'stats' ? statsView() : UI.rview === 'staff' ? staffView() : lineupView();
  return `<section class="hero tight"><div><div class="kicker">${esc(G.teams[G.user].name)} · ${ros.length} players</div><h2>Roster</h2></div>${seg('rview', views, UI.rview)}</section>${body}`;
}

// ---------- coaching staff ----------
// Three coaches. Each card says what he does for you and how your starters fit his scheme; Replace opens the people
// you could hire, best fit first, and one tap hires him. Coaches change in the offseason (and before your first game).
const fitTone = f => f >= .15 ? 'good' : f <= -.4 ? 'bad' : '';
function fitMeter(F) { const pc = F.n ? Math.round(F.good / F.n * 100) : 0; return `<span class="fitm"><i style="width:${pc}%"></i></span><span class="small"><b>${F.good}</b> of ${F.n} starters fit${F.poor ? ` · <span class="bad">${F.poor} poor fit${F.poor !== 1 ? 's' : ''}</span>` : ''}</span>`; }
// what a coach is: his system, what he is known for, and the habit that costs you
function coachDesc(c, role) {
  const T = (E.COACH_TR[role] || {})[c.tr], W = c.wk && (E.COACH_WK[role] || {})[c.wk];
  return `${role !== 'HC' && c.sch ? `<div class="cline"><span class="tag gold">${esc(c.sch)}</span><span class="small muted">${esc((role === 'OC' ? E.OFF_SCHEMES : E.DEF_SCHEMES)[c.sch].d)}</span></div>` : ''}
    ${T ? `<div class="cline"><span class="tag good">${esc(c.tr)}</span><span class="small muted">${esc(T)}</span></div>` : ''}
    ${W ? `<div class="cline"><span class="tag bad">${esc(c.wk)}</span><span class="small muted">${esc(W)}</span></div>` : ''}`;
}
const coachBg = c => c.from || c.bg || '';
// the staff in one line during the offseason, with the way to change it right there
function staffStrip() {
  if (!E.hireOpen()) return '';
  const S = E.staffOf(G.user), F = E.rosterFit(G.user, 'off'), D = E.rosterFit(G.user, 'def');
  const gain = Math.max(...['HC', 'OC', 'DC'].map(r => Math.max(0, ...E.coachCandidates(r).map(c => E.coachWins(r, c)))));
  const moved = (G.news || []).filter(n => /^Black Monday|fired head coach/.test(n) && !/^You/.test(n)).length;
  return `<div class="card staffstrip"><div class="sstxt"><b>Coaching staff</b><span class="small muted">HC ${esc(lastName(S.HC.n))} ${S.HC.rat} · OC ${esc(lastName(S.OC.n))} ${S.OC.rat}, ${esc(S.OC.sch)} (${F.good}/${F.n} fit) · DC ${esc(lastName(S.DC.n))} ${S.DC.rat}, ${esc(S.DC.sch)} (${D.good}/${D.n} fit)${moved ? ` · ${moved} head coach${moved !== 1 ? 'es' : ''} fired around the league` : ''}</span></div>
    <button class="btn sm ${gain >= .3 ? 'go' : ''}" data-act="staffSheet">${gain >= .3 ? `Hire coaches · up to +${gain.toFixed(1)} wins` : 'Coaches'}</button></div>`;
}
function staffView() {
  const S = E.staffOf(G.user), open = E.hireOpen();
  const card = role => { const c = S[role], side = role === 'OC' ? 'off' : role === 'DC' ? 'def' : null, F = side ? E.rosterFit(G.user, side) : null;
    const better = open && E.coachCandidates(role).some(x => E.coachWins(role, x) >= .3);
    return `<div class="card coachcard"><div class="cch"><span class="coachav" aria-hidden="true">${esc(c.n.split(' ').map(x => x[0]).join('').slice(0, 2))}</span><div class="ccmain"><span class="kicker">${esc(E.CROLE[role])}${c.interim ? ' · interim' : ''}</span><b>${esc(c.n)}</b><span class="small muted">${Math.floor(c.age)} · ${c.since >= G.season ? 'first year' : `${ordinalJ(G.season - c.since + 1)} year`} with you${c.bg === E.COACH_BG.promo ? ' · promoted from within' : ''}</span></div><span class="ovrb ${oc(c.rat)}">${c.rat}</span></div>
      <div class="ccline">${coachDesc(c, role)}</div>${F ? `<div class="ccfit">${fitMeter(F)}</div>` : ''}
      ${open ? `<button class="btn ${better ? 'go' : ''} sm" data-act="hireSheet" data-k="${role}">${better ? 'Better options available' : 'Replace'}</button>` : ''}</div>`; };
  return `<p class="hint">${open ? 'You can change coaches now. Coaches change more than wins: how fast young players grow, injuries, the locker room and how your players fit the scheme.' : 'Coaches can be changed in the offseason. They shape development, injuries, the locker room and scheme fit.'}</p>
    <div class="grid g3 staffgrid">${card('HC')}${card('OC')}${card('DC')}</div>`;
}
function hireSheet(role) {
  const S = E.staffOf(G.user), cur = S[role], side = role === 'OC' ? 'off' : role === 'DC' ? 'def' : null;
  const L = E.coachCandidates(role).map(c => ({c, F: side ? E.rosterFit(G.user, side, c.sch) : null}));
  for (const x of L) x.v = E.coachWins(role, x.c);
  L.sort((a, b) => b.v - a.v);
  const curF = side ? E.rosterFit(G.user, side) : null;
  for (const x of L) { x.imp = E.coachImpact(role, x.c); x.want = E.coachInterest(role, x.c); }
  L.sort((a, b) => (b.want.ok - a.want.ok) || b.v - a.v);
  const row = (x, i) => { const v = x.v, tone = v >= .05 ? 'good' : v <= -.05 ? 'bad' : 'muted';
    return `<div class="coachrow2${x.want.ok ? '' : ' cold'}"><div class="crtop"><span class="ovrb ${oc(x.c.rat)}">${x.c.rat}</span><div class="pmain"><b>${esc(x.c.n)}</b>${i === 0 && v > .05 && x.want.ok ? ' <span class="tag good">Best for you</span>' : ''}
      <div class="psub">${Math.floor(x.c.age)} · ${esc(coachBg(x.c))}${x.c.sch ? ` · ${esc(x.c.sch)}` : ''}</div></div>
      <span class="cwins ${tone}">${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} wins</span></div>
      <div class="crtr"><span class="tag good">${esc(x.c.tr)}</span>${x.c.wk ? `<span class="tag bad">${esc(x.c.wk)}</span>` : ''}</div>
      ${x.imp.length ? `<ul class="cimp">${x.imp.map(m => `<li class="${m.tone}">${m.tone === 'good' ? '+' : '−'} ${esc(m.t)}</li>`).join('')}</ul>` : ''}
      <div class="crfoot">${x.want.ok ? `${x.want.why ? `<span class="small good">${esc(x.want.why)}</span>` : '<span></span>'}<button class="btn sm go" data-act="hire" data-k="${role}" data-id="${esc(x.c.id)}">Hire ${esc(lastName(x.c.n))}</button>` : `<span class="small bad">Not interested: ${esc(x.want.why.toLowerCase())}</span>`}</div></div>`; };
  modal(`<div class="sheeth"><div><div class="kicker">Replace ${esc(cur.n)} (${cur.rat}${cur.sch ? ', ' + esc(cur.sch) : ''})</div><h3>Hire a${role === 'OC' ? 'n offensive coordinator' : role === 'DC' ? ' defensive coordinator' : ' head coach'}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${curF ? `<p class="small muted">Now: ${esc(cur.sch)}, ${curF.good} of ${curF.n} starters fit.</p>` : ''}
    <div class="plist">${L.map(row).join('') || '<p class="muted">Nobody available right now.</p>'}</div>
    <div class="row end"><button class="btn" data-act="closeModal">Keep ${esc(lastName(cur.n))}</button></div>`, true);
}
// a scheme-fit chip for players you might add: only when it is clearly good or clearly bad
function fitTag(p) {
  if (!G || !p || !G.teams[G.user] || !p.at || ['K', 'P'].includes(p.pos)) return '';
  const f = E.schemeFit(p, G.user); if (f > -.4 && f < .5) return '';
  return `<span class="tag ${fitTone(f)} fittag" title="${esc(E.fitLabel(f))} for your scheme">${f >= .5 ? 'Scheme fit' : 'Poor fit'}</span>`;
}

// ---------- player card ----------
const winsTxt = d => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} win${Math.abs(d) >= .95 && Math.abs(d) < 1.05 ? '' : 's'}`;
function winsBlock(p) {
  if (!G.teams[G.user] || p.pos === 'P') return '';
  const mine = p.tm === G.user, d = mine ? -E.winsDelta(G.user, [], [p.id]) : E.winsDelta(G.user, [p.id], []);
  const label = Math.abs(d) < .05 ? (mine ? 'Not starting' : 'Would not start') : winsTxt(d);
  return `<div class="rh"><span class="kicker" style="color:var(--muted)">${mine ? 'Worth to you' : 'For your team'}</span><b class="${d >= .05 ? 'good' : ''}">${label}</b><span class="small muted">A season, vs an average team</span></div>`;
}
const WANTS = [['any', 'Either'], ['picks', 'Picks'], ['players', 'Players']];
function wantPicker(act, want) {
  return `<div class="wantrow"><span class="small muted">What you want back</span><div class="seg" role="group">${WANTS.map(([k, l]) => `<button class="${k === want ? 'on' : ''}" data-act="${act}" data-k="${k}" aria-pressed="${k === want}">${l}</button>`).join('')}</div></div>`;
}
// what a player's tags mean: playing style with the numbers behind it, role, personality, fan standing, Hall of Fame case
function tagInfo(p) {
  const out = [], r = standing(p), fx = r && E.ROLE_FX[r.k];
  if (r) stylesOf(p).slice(0, 2).forEach(x => out.push({k: x.k, t: styleTone(x, r, p), d: x.d}));
  if (r && fx) out.push({k: r.k, t: r.t, d: fx.d, v: fx.v});
  const pk = E.personaOf(p), pd = pk && E.PERSONALITY[pk];
  if (pd) out.push({k: pk, t: pd.t, d: pd.d});
  if (E.fanFavorite(p)) out.push({k: 'Fan favorite', t: 'gold', d: p.tm === G.user ? 'The crowd loves him. Trading or cutting him costs you fans.' : `A ${G.teams[p.tm].nick} fan favorite: their fans will not like losing him.`});
  const hl = E.hofLabel(E.hofCase(p));
  if (hl) out.push({k: hl, t: 'gold', d: 'His career so far. Retiring with your team can put his number on your wall.'});
  return out;
}
function tagNotes(p) {
  const L = tagInfo(p); if (!L.length) return '';
  return `<div class="tagfx">${L.map(x => `<div class="tfx"><span class="role ${x.t}">${esc(x.k)}</span><span class="small muted">${esc(x.d)}${x.v != null && x.v !== 1 ? ` <b class="${x.v > 1 ? 'good' : 'warn'}">Trade value ${x.v > 1 ? '+' : ''}${Math.round((x.v - 1) * 100)}%</b>` : ''}</span></div>`).join('')}</div>`;
}
function playerCard(id) {
  const p = G.players[id];
  if (!p) return '<p class="muted">This player is no longer in the league.</p>';
  const cols = COLS[SCHEMA[p.pos]];
  const V = E.valueParts(p);
  const tm = G.teams[p.tm];
  const yrsLeft = Math.max(0, p.end - G.season + 1);
  const R = tm ? E.valueRange(p) : null;
  const cf = V.steps.find(x => x.k === 'Status and cost');
  return `<div class="pchead">${face(p, 'xl')}<div class="pcmid"><div class="kicker">${p.pos} · ${tm ? esc(tm.name) : 'Free agent'}</div><h3>${esc(p.n)}</h3>
      <div class="pchips">${E.hasNTC(p) ? '<span class="tag warn" title="He can refuse a trade to a rebuilding or selling team">No-trade clause</span>' : ''}${p.why ? '' : p.prod >= 0 ? `<span class="tag ${p.prod >= 75 ? 'good' : p.prod <= 30 ? 'bad' : ''}">Production ${ordinalJ(p.prod)} pct</span>` : p.rook ? '<span class="tag">No NFL stats yet</span>' : ''}<span class="tag ${p.hype >= 70 ? 'gold' : ''}">Hype ${p.hype}</span>${E.FLEX[p.pos] ? `<span class="tag">Also plays ${Object.keys(E.FLEX[p.pos]).join(', ')}</span>` : ''}${cf ? `<span class="tag">${esc(cf.note.split('.')[0])}</span>` : ''}</div>
      ${(() => { if (!G.teams[G.user] || !p.at || ['K', 'P'].includes(p.pos)) return ''; const f = E.schemeFit(p, G.user), side = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL'].includes(p.pos) ? 'off' : 'def', sch = E.staffOf(G.user)[side === 'off' ? 'OC' : 'DC'].sch; return `<div class="small pcfit"><span class="${fitTone(f)}">${E.fitLabel(f)}</span> <span class="muted">for your ${esc(sch)} ${side === 'off' ? 'offense' : 'defense'}</span></div>`; })()}
      <div class="small muted">Age ${Math.floor(p.age)} · ${p.tm === 'FA' ? `asks ${money(p.ask || E.market(p))}` : `${money(p.cap)} per year through ${p.end} (${yrsLeft} yr left)`}${p.draft ? ` · drafted #${p.draft}` : ''}</div></div>
      ${inCamp(p) ? `<div class="pcovr proj"><b>${p.proj[0]}–${p.proj[1]}</b><span>Scouts</span></div>` : `<div class="pcovr ${oc(p.ovr)}"><b>${p.ovr}</b><span>OVR</span></div>`}<button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${tagNotes(p)}<div class="ratingrow">
      ${inCamp(p) ? `<div class="rh"><span class="kicker" style="color:var(--muted)">Scouts' range</span><b>${p.proj[0]}–${p.proj[1]}</b><span class="small muted">Real rating after training camp, at final cuts</span></div>` : `${(p.hist || []).map((h, i) => [h, i]).filter(([h, i], _, L) => i === 0 || i >= L.length - 3).map(([h, i]) => `<div class="rh"><span class="kicker" style="color:var(--muted)">${h[0]}${i === 0 ? ' start' : h[2] === 'End of season' ? ' end' : ''}</span><b class="${oc(h[1])}">${h[1]}</b><span class="small muted">${esc(i ? (h[2] === 'End of season' ? 'How he finished' : h[2]) : 'Week 1')}</span></div>`).join('<span class="rarrow">→</span>')}
      ${winsBlock(p)}<div class="rh"><span class="kicker" style="color:var(--muted)">Track record</span><b class="${oc(p.prior || p.ovr)}">${p.prior || p.ovr}</b><span class="small muted">Last 4 seasons</span></div>`}
      ${p.age <= 27 ? `<div class="rh"><span class="kicker" style="color:var(--muted)">Potential</span><b class="${(p.pot || p.ovr) - p.ovr >= 8 ? 'good' : (p.pot || p.ovr) - p.ovr >= 4 ? 'gold' : ''}">${(p.pot || p.ovr) - p.ovr >= 8 ? 'High' : (p.pot || p.ovr) - p.ovr >= 4 ? 'Medium' : 'Low'}</b><span class="small muted">${esc(p.potWhy || "Scouts' read")}</span></div>` : ''}
      ${(t => t && G.phase === 'season' || t && t.moved ? `<div class="rh"><span class="kicker" style="color:var(--muted)">On tape</span><b class="${t.good ? 'good' : t.bad ? 'bad' : ''}">${t.moved ? (t.moved > 0 ? '+' : '') + t.moved + ' OVR' : 'Steady'}</b><span class="small muted">${esc(t.label)}</span></div>` : '')(E.perfTrend(p))}
      ${E.formLabel(p) ? `<div class="rh"><span class="kicker" style="color:var(--muted)">This season</span><b class="${E.formOf(p) > 0 ? 'good' : 'bad'}">${E.formLabel(p)}</b><span class="small muted">Shapes next year's rating</span></div>` : ''}
    </div>
    ${p.egg ? `<div class="eggnote"><span class="kicker">Scouting legend</span><span>${esc(p.egg)}</span></div>` : ''}
    ${attrBlock(p)}
    ${ratingWhy(p)}
    ${p.inj ? `<p class="small bad">Injured: ${p.injW === undefined || p.injW === 99 ? 'out for the season' : `out about ${p.injW} more week${p.injW !== 1 ? 's' : ''}`}.</p>` : ''}
    ${planLine(p)}
    <h4 class="sub">Stats</h4>
    <div class="tw"><table class="tbl"><thead><tr><th>Season</th>${cols.map(([, l]) => `<th class="num">${l}</th>`).join('')}</tr></thead><tbody>
      ${seasonsFor(p).map(x => `<tr><td>${x.label}</td>${cols.map(([k]) => `<td class="num">${x.s ? fmtStat(x.s[k]) : '<span class="muted">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${p.draft && p.st25 ? `<p class="small muted">${esc(p.st25)}</p>` : ''}
    <details class="fold" data-fold="value" ${foldOpen('value')}><summary><span>Trade value <b class="num">${Math.round(V.total)}</b> <span class="small muted">≈ ${pickEquiv(V.total)} · why?</span></span></summary>
    ${R ? `<div class="range"><div class="rbar"><i style="left:${Math.min(100, R.lo.v / R.hi.v * 100)}%;right:0"></i><em style="left:${Math.min(100, R.mid / R.hi.v * 100)}%"></em></div>
      <div class="rlab small"><span>${esc(tname(R.lo.t))} ${Math.round(R.lo.v)}</span><span>Most teams ${Math.round(R.mid)}</span><span class="gold">${esc(tname(R.hi.t))} ${Math.round(R.hi.v)}</span></div>
      <p class="small muted">No two teams value him the same. Scouting, GM style, team situation, cap room, need, scarcity and injuries all move the number. Top bidders: ${R.top.map(x => esc(tname(x.t)) + ' ' + Math.round(x.v)).join(', ')}.</p></div>` : ''}
    <div class="vbreak">${['Player', 'Contract'].map(gname => `<div class="vgroup"><div class="lbl">${gname === 'Player' ? 'The player' : 'The contract'}</div>${V.steps.filter(x => (x.g || 'Market') === gname).map(x => `<div class="vrow"><span class="vk">${esc(x.k)}</span><span class="vn small muted">${esc(x.note)}</span>${x.m != null ? `<span class="vm ${x.m > 1.005 ? 'up' : x.m < .995 ? 'down' : ''}">×${x.m.toFixed(2)}</span>` : `<span class="vm base">${x.v.toFixed(1)}</span>`}</div>`).join('')}</div>`).join('')}
      <div class="vtotal"><span>League value</span><b class="num">${V.total.toFixed(1)}</b><span class="small muted">≈ ${pickEquiv(V.total)}</span></div></div></details>
    ${p.tm === G.user && E.restructureInfo(p) ? `<div class="restrrow"><span class="small muted">Restructure: ${money(E.restructureInfo(p).save)} of room this year, ${money(E.restructureInfo(p).per)} more in each of the next ${E.restructureInfo(p).left}</span><button class="btn sm" data-act="restructure" data-id="${esc(p.id)}">Restructure</button></div>` : ''}
    <div class="row end">${p.tm === G.user && E.coachPlans(p.id) ? `<button class="btn" data-act="coachPlan" data-id="${esc(p.id)}">Talk to coach</button>` : ''}${tradeOpen() && tm ? `<button class="btn go" data-act="${p.tm === G.user ? 'findTrades' : 'findFor'}" data-id="${esc(p.id)}">${p.tm === G.user ? 'See offers for him' : 'Trade for him'}</button>` : ''}<button class="btn" data-act="closeModal">Close</button></div>`;
}
// Why he is rated what he is: his strongest and weakest measures, and where he ranks on play, role and market
// Madden-style attributes as bars: what he is good at, at a glance
function attrBlock(p) {
  if (inCamp(p)) return '';
  const L = E.attrList(p); if (!L.length) return '';
  return `<div class="attrs">${L.map(x => `<div class="attr"><span>${esc(x.k)}</span><i><b class="${x.v >= 85 ? 'hi' : x.v < 70 ? 'lo' : ''}" style="width:${Math.max(4, (x.v - 40) / 59 * 100)}%"></b></i><em class="${oc(x.v)}">${x.v}</em></div>`).join('')}</div>`;
}
function ratingWhy(p) {
  const w = p.why;
  if (!w || G.season > 2026 && p.ovr !== (p.hist && p.hist[0] && p.hist[0][1])) return w ? `<p class="small muted">Rated on his NFL play since 2019, role and contract, then moved by how he has developed since.</p>` : '';
  const pct = (k, lab) => w.p && w.p[k] != null ? `<span class="tag">${lab} ${ordinalJ(w.p[k])} pct</span>` : '';
  return `<div class="ratewhy"><span class="small muted">Rated on</span>${(w.s || []).map(x => `<span class="tag good">${esc(x)}</span>`).join('')}${(w.w || []).map(x => `<span class="tag bad">${esc(x)}</span>`).join('')}${pct('Production', 'Play')}${pct('Role', 'Snaps')}${pct('Market', 'Contract')}${pct('Winning', 'Wins')}${w.a ? '<span class="tag warn">Age</span>' : ''}</div>`;
}
function openPlayer(id) { modal(playerCard(id), true); }
// ---------- coach plans ----------
const PLAN_WORD = {start: 'Starting', phase: 'Phasing in', spot: 'Spot drives', showcase: 'Showcased'};
function planLabel(p) {
  const pl = E.planOf(p.id);
  if (pl) return pl.plan === 'phase' ? `Phasing in · game ${Math.min(pl.wk + 1, 4)} of 4` : pl.plan === 'showcase' ? `${G.players[pl.vet] ? surname(G.players[pl.vet].n) : 'Starter'} showcased` : PLAN_WORD[pl.plan];
  const vp = E.planForVet(p.id);
  if (vp) return vp.plan === 'showcase' ? 'Showcased for a trade' : vp.plan === 'start' ? `Benched for ${surname(G.players[vp.young].n)}` : vp.plan === 'phase' ? `Sharing snaps with ${surname(G.players[vp.young].n)}` : '';
  return '';
}
const surname = n => E.surname(n);
function planLine(p) {
  if (p.tm !== G.user) return '';
  const t = planLabel(p);
  if (!t) return '';
  const pl = E.planOf(p.id), vp = E.planForVet(p.id), young = pl ? p : vp && G.players[vp.young];
  return `<div class="planline"><span class="kicker">Coach plan</span><span>${esc(t)}</span>${young ? `<button class="btn sm ghost" data-act="coachPlan" data-id="${esc(young.id)}">Change</button>` : ''}</div>`;
}
function coachSheet(id) {
  const C = E.coachPlans(id); if (!C) return;
  const pick = C.opts.find(o => o.pick);
  const meta = o => [o.grow, o.chem ? `locker room ${o.chem}` : '', o.cost ? `team ${o.cost > 0 ? '+' : ''}${o.cost} OVR now` : ''].filter(Boolean).join(' · ');
  modal(`<div class="sheeth"><div><div class="kicker">Talk to coach</div><h3>${esc(C.p.n)} or ${esc(C.v.n)}?</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="coachsays"><b>Coach</b><span>${esc(pick.coach)}</span></div>
    <div class="planopts">${C.opts.map(o => `<button class="planopt${o.plan === C.cur ? ' on' : ''}" data-act="setPlan" data-id="${esc(id)}" data-k="${o.plan}">
      <span class="pot"><b>${esc(o.title)}</b>${o.pick ? '<span class="tag gold">Coach\'s pick</span>' : ''}${o.plan === C.cur ? '<span class="tag good">Current</span>' : ''}</span>
      <span class="small muted">${esc(o.does)}</span><span class="small">${esc(meta(o))}</span></button>`).join('')}</div>
    <div class="row end">${C.cur ? `<button class="btn ghost" data-act="setPlan" data-id="${esc(id)}" data-k="">Clear plan</button>` : ''}<button class="btn" data-act="player" data-id="${esc(id)}">Back</button></div>`);
}
function setPlanDone(id, plan) {
  const C = E.coachPlans(id); if (!C) return;
  const o = C.opts.find(x => x.plan === plan);
  const r = E.setCoachPlan(id, plan || null);
  persist(); render();
  if (!plan) { toast('Plan cleared.'); openPlayer(id); return; }
  if (!r) return;
  modal(`${vban(o.pick ? 'yes' : 'counter', o.pick ? 'Coach agrees' : 'Coach pushes back, but it is your call', o.coach.replace(/^"|"$/g, ''))}
    <h3>${esc(o.title)}</h3><p class="small muted">${esc(o.does)}${r.chemReal ? ` Locker room ${r.chemReal}.` : ''}</p>
    <div class="row end"><button class="btn" data-act="player" data-id="${esc(id)}">Back to ${esc(surname(C.p.n))}</button><button class="btn go" data-act="closeModal">Done</button></div>`);
}

// ---------- trade ----------
function assetRow(id, side, P, tag) {
  const sel = (side === 'give' ? UI.give : UI.get).includes(id);
  const p = G.players[id];
  if (!p) {
    const x = G.picks.find(k => k.id === id); if (!x) return '';
    return `<div class="asset ${sel ? 'on' : ''}" data-act="toggle" data-side="${side}" data-id="${x.id}" role="button" tabindex="0" aria-pressed="${sel}">
      <span class="face sm pk" aria-hidden="true">R${x.rd}</span><div class="an"><div><b>${esc(E.pickLabel(x))}</b></div><div class="small muted">Projected #${E.pickSlot(x)}${tag ? ' · ' + tag : ''}</div></div><span class="aval num" title="Value to the ${esc(tname(P))}">${Math.round(E.pickValue(x, P))}</span></div>`;
  }
  return `<div class="asset ${sel ? 'on' : ''}" data-act="toggle" data-side="${side}" data-id="${p.id}" role="button" tabindex="0" aria-pressed="${sel}">
    ${face(p, 'sm')}<div class="an"><div><b>${esc(p.n)}</b> <span class="muted small">${p.pos} · ${Math.floor(p.age)}</span>${injTag(p)}</div><div class="small muted">${money(p.cap)} thru ${p.end}${tag ? ' · ' + tag : ''}</div></div>
    ${ovrBadge(p, "sm")}<span class="aval num" title="Value to the ${esc(tname(P))}">${Math.round(E.playerValue(p, P))}</span><button class="ibtn" data-act="player" data-id="${esc(p.id)}" aria-label="Card for ${esc(p.n)}">i</button></div>`;
}
// The phone call: you open with an offer and keep talking until you shake on it, they hang up, or you walk away.
// The phone call. Their GM, their read of the deal, the conversation with a reason under every answer,
// the deal on the table with an x on each piece, and everything you can say next.
const TALK_HINT = {ask: 'They name their price', middle: 'Split the gap, they may just agree', alt: 'Who else they would move', bluff: 'Can lower their bar · may cost patience',
  fit: 'Works if your player would start for them', final: 'Make or break · a no costs 2 patience', walk: 'Can shake a yes loose · costs patience', squeeze: 'Ask for a little extra on a done deal'};
// The call, built for a phone: one status strip, the latest exchange, the deal on the table once, then what you can say.
// Accept and Hang up stay pinned at the bottom; older messages and the GM's profile fold away.
function callStatus(P, typing, last, over) {
  const T = E.talkWith(P), d = T.deal || {give: [], get: []};
  if (!d.get.length) return '';
  const ev = E.evalTrade(P, d.give, d.get), you = ev.vIn * (1 + T.boost), bar = E.talkBar(P, d.give, d.get), top = Math.max(you, bar) * 1.15 || 1;
  const fmt = v => v < 20 ? v.toFixed(1) : String(Math.round(v));
  const ok = you >= bar;
  const [cls, word, sub] = typing || !last || last.me ? ['', 'Thinking it over', 'Their answer is coming.']
    : last.kind === 'yes' ? ['yes', 'They would say yes', 'Accept it, or push for a little more.']
    : last.kind === 'counter' ? ['counter', 'They countered', 'Work from their version or take it as is.']
    : over ? ['no', 'They hung up', 'Out of patience. Try later or call another team.']
    : last.kind === 'laugh' ? ['no', 'Laughed it off', 'Nowhere close, and it cost you patience.']
    : last.kind === 'issue' ? ['warn', 'Breaks a league rule', '']
    : ['warn', 'Not yet', 'You are short. Add something or change the deal.'];
  return `<div class="callstat ${cls}">
    <div class="cshead"><b class="cverd">${word}</b>${sub ? `<span class="small muted">${esc(sub)}</span>` : ''}</div>
    <div class="treadbar" role="img" aria-label="Your offer ${fmt(you)} against the ${fmt(bar)} they need"><i class="${ok ? 'ok' : you >= bar * .85 ? 'close' : ''}" style="width:${Math.min(100, you / top * 100)}%"></i><em style="left:${Math.min(100, bar / top * 100)}%"></em></div>
    <div class="treadnums"><span>Your offer <b class="num">${fmt(you)}</b></span><span>They need <b class="num">${fmt(bar)}</b></span><span>They give up <b class="num">${fmt(ev.vOut)}</b></span></div></div>`;
}
function gmAbout(P) {
  const sit = E.situations()[P], tmp = E.temperament(P), gm = E.gmOf(P);
  const prefer = sit.status === 'Contender' ? 'proven players who help now' : sit.status === 'Bubble' ? 'starters at their needs' : 'picks and young players';
  const needs = E.teamNeeds(P).filter(n => n.level !== 'Low').slice(0, 3).map(n => n.pos);
  return `<details class="callabout"><summary>About the ${esc(tname(P))} GM</summary><div class="treadtags"><span class="tag">${esc(sit.status)} · ${rec(P)}</span><span class="tag">Want ${prefer}</span>${needs.length ? `<span class="tag">Needs ${needs.join(', ')}</span>` : ''}<span class="tag" title="${esc(tmp.note)}">${esc(tmp.name)}: ${esc(tmp.note)}</span><span class="tag">${esc(gm.style)}</span>${(() => { const S = E.staffOf(P); if (!S || !S.HC) return ''; return `<span class="tag">Head coach ${esc(S.HC.n)} · ${esc(S.HC.tr || '')}</span>${S.OC ? `<span class="tag">${esc(S.OC.sch)} offense</span>` : ''}${S.DC ? `<span class="tag">${esc(S.DC.sch)} defense</span>` : ''}`; })()}</div></details>`;
}
function talkSheet(P, typing) {
  const T = E.talkWith(P), log = T.log.slice(-12), last = T.log[T.log.length - 1];
  const nick = esc(tname(P));
  const names = ids => ids.map(id => esc(E.assetName(id))).join(' + ') || 'nothing';
  const whyList = (w, open) => !w || !w.length ? '' : open ? `<p class="why1 small">${esc(w[0])}</p>${w.length > 1 ? `<details class="whyd"><summary>${w.length - 1} more reason${w.length > 2 ? 's' : ''}</summary><ul class="whyl">${w.slice(1, 6).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}` : `<details class="whyd"><summary>Why</summary><ul class="whyl">${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
  const bubble = (m, i, L) => {
    const isLast = i === L.length - 1;
    // your side of the call is one line: the deal is shown once, below
    if (m.me) return `<div class="bub me"><div class="bubl">${m.give ? `<span class="small muted">You offered</span> ${names(m.give)} <span class="muted">for</span> ${names(m.get)}` : esc(m.line)}</div></div>`;
    if (typing && isLast) return `<div class="bub them">${badge(P, 1)}<div class="typing" aria-label="${nick} are typing"><i></i><i></i><i></i></div></div>`;
    let extra = '';
    if (isLast && m.kind === 'counter') { UI.counter = {partner: P, list: m.counters}; const base = T.deal || {give: [], get: []}; extra = m.counters.map((x, j) => `<div class="talkcounter"><div class="bubt">${esc(x.label)}</div>${x.why ? `<div class="small cwhy">${esc(x.why)}</div>` : ''}<div class="talkdeal"><div><div class="lbl">You send</div>${diffSide(x.give, base.give)}</div><div><div class="lbl">You get</div>${diffSide(x.get, base.get)}</div></div><div class="row"><button class="btn sm" data-act="talkMove" data-k="work" data-id="${j}">Work from this</button><button class="btn sm go" data-act="counterAccept" data-i="${j}">Take it as is</button></div></div>`).join(''); }
    if (isLast && m.kind === 'alts') extra = `<div class="talkalts">${m.alts.map(id => `<div class="trow">${pRow(G.players[id])}<button class="btn sm" data-act="talkMove" data-k="swap" data-id="${id}">Ask about him</button></div>`).join('')}</div>`;
    return `<div class="bub them ${m.kind}">${badge(P, 1)}<div><div class="bubl">${esc(m.line)}</div>${whyList(m.why, isLast)}${extra}</div></div>`;
  };
  // the latest exchange up front; everything before it folds away
  const cut = Math.max(0, log.length - 2), older = log.slice(0, cut), recent = log.slice(cut);
  const chat = `${older.length ? `<details class="callhist"><summary>Earlier in the call · ${older.length}</summary><div class="talk">${older.map((m, i) => bubble(m, i, log)).join('')}</div></details>` : ''}<div class="talk">${recent.map((m, i) => bubble(m, i, recent)).join('')}</div>`;
  const pat = Math.max(0, T.patience), over = !last || last.done || pat <= 0;
  let body = '';
  const d = T.deal || {give: [], get: []};
  const xs = (ids, k) => assetGroupX(ids, id => ids.length > 1 && !over ? `data-act="talkMove" data-k="${k}" data-id="${id}"` : '');
  const table = d.get.length ? `<div class="calldeal"><div class="bubt">On the table</div><div class="cdcols${d.give.length + d.get.length > 4 ? ' many' : ''}"><div><div class="lbl">You send</div>${xs(d.give, 'remove')}</div><div><div class="lbl">You get</div>${xs(d.get, 'drop')}</div></div></div>` : '';
  if (!typing && !over && last && !last.me) {
    const M = E.TALK_MOVES;
    const chip = k => `<button class="talkchip3" data-act="talkMove" data-k="${k}"><b>${esc(M[k])}</b>${TALK_HINT[k] ? `<span>${esc(TALK_HINT[k])}</span>` : ''}</button>`;
    const hasPlayer = d.give.some(id => G.players[id]);
    const pickBtn = (k, label) => `<button class="btn ${UI.talkPick === k ? 'on' : ''}" data-act="talkPick" data-k="${k}" aria-expanded="${UI.talkPick === k}">${label} ${UI.talkPick === k ? '▴' : '▾'}</button>`;
    let pick = '';
    if (UI.talkPick) {
      const k = UI.talkPick, L = E.talkAssets(P, k);
      const evn = E.evalTrade(P, d.give, d.get), gap = Math.max(.5, E.talkBar(P, d.give, d.get) - evn.vIn * (1 + T.boost));
      const best = L.slice().sort((a, b) => Math.abs((k === 'add' ? a.v : -a.v) - gap) - Math.abs((k === 'add' ? b.v : -b.v) - gap)).slice(0, 5);
      const row = x => { const pl = G.players[x.id]; return `<button class="pickrow" data-act="talkMove" data-k="${k}" data-id="${x.id}"><span class="pkname">${esc(E.assetName(x.id))}</span><span class="small muted">${pl ? `${pl.pos} · ${Math.floor(pl.age)}` : 'Pick'}</span><span class="pkv num ${k === 'add' && x.v >= gap ? 'good' : ''}">${x.v < 20 ? x.v.toFixed(1) : Math.round(x.v)}</span></button>`; };
      pick = `<div class="talkpick2" id="talkpick"><div class="bubt">${k === 'add' ? `Add from your side · about ${gap < 20 ? gap.toFixed(1) : Math.round(gap)} closes the gap` : 'Ask for more from theirs'}</div>${best.map(row).join('') || '<p class="small muted">Nothing left to add.</p>'}${L.length > best.length ? `<details class="whyd"><summary>All ${L.length}</summary>${L.filter(x => !best.includes(x)).map(row).join('')}</details>` : ''}</div>`;
    }
    const moves = ['ask', 'middle', 'alt', T.used.bluff ? '' : 'bluff', T.used.fit || !hasPlayer ? '' : 'fit', T.used.final ? '' : 'final', T.used.walk ? '' : 'walk', last.kind === 'yes' && !T.used.squeeze ? 'squeeze' : ''].filter(Boolean);
    body = `${table}<div class="callchg">${pickBtn('add', M.add)}${pickBtn('more', M.more)}</div>${pick}
      <div class="callsay"><div class="bubt">Or say</div><div class="saygrid2">${moves.map(chip).join('')}</div></div>`;
  } else body = table;
  const orig = UI.counterOf && (G.offers || []).some(o => o.id === UI.counterOf && o.from === P) ? `<div class="origbar"><span>Their original offer still stands.</span><button class="btn sm" data-act="accept" data-id="${UI.counterOf}">Take the original offer</button></div>` : '';
  const yes = !typing && last && !last.me && last.kind === 'yes' && !over;
  modal(`<div class="sheeth callh"><div class="callwho">${badge(P, 1)}<div><div class="kicker">On the phone · ${nick} GM</div><h3>${esc(G.teams[P].name)}</h3></div></div><span class="pwrap"><span class="plab">Patience</span><span class="pdots" aria-label="Patience ${pat} of 3">${[0, 1, 2].map(k => `<i class="${k < pat ? 'on' : ''}"></i>`).join('')}</span></span><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${callStatus(P, typing, last, over)}
    ${last && last.kind === 'issue' && !typing ? `<p class="small warn" style="margin:0 0 8px">${esc(last.line)}</p>` : ''}
    ${chat}
    ${body}
    ${orig}
    ${gmAbout(P)}
    <div class="callfoot"><button class="btn ${yes ? 'ghost' : ''}" data-act="closeModal">${over ? 'Done' : 'Hang up'}</button>${yes ? `<button class="btn go" data-act="talkDeal">Accept deal</button>` : ''}</div>`, true);
  const t = $('#layer .talk:last-of-type'); if (t) t.scrollTop = t.scrollHeight;
  { const sh = $('#layer .sheet'), pk = $('#talkpick'); if (sh && pk && UI.talkPick) sh.scrollTop = Math.max(0, pk.offsetTop - 120); else if (sh) sh.scrollTop = 0; }
  if (!typing && last && !last.me) sfx(last.kind === 'yes' ? 'deal' : last.kind === 'counter' ? 'tap' : last.done || last.kind === 'laugh' ? 'bad' : 'tap');
  if (typing) setTimeout(() => { if ($('#layer .talk .typing')) talkSheet(P, false); }, reducedMotion() ? 0 : 750);
}
function blockLine() {
  const B = E.blockOf();
  if (!B.ids.length) return '';
  return `<div class="blockline2"><span class="small muted">On your trade block</span>${B.ids.map(id => `<span class="bchip">${esc(lastName(G.players[id].n))}<button class="xs" data-act="blockToggle" data-id="${id}" aria-label="Take ${esc(G.players[id].n)} off the block">×</button></span>`).join('')}</div>`;
}
// Position groups for quick filters
const POS_GROUPS = [['ALL', 'All'], ['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR'], ['TE', 'TE'], ['OL', 'OL'], ['DL', 'DL'], ['LB', 'LB'], ['DB', 'DB'], ['K', 'K/P']];
const inGroup = (pos, g) => !g || g === 'ALL' || g === pos || (g === 'NEEDS' && needSet().has(pos)) || (g === 'OL' && (pos === 'OT' || pos === 'IOL')) || (g === 'DL' && (pos === 'EDGE' || pos === 'DT')) || (g === 'DB' && (pos === 'CB' || pos === 'S')) || (g === 'K' && pos === 'P');
// Where you are shopping (free agents, the draft, other teams' players) there is a Needs chip, and need positions get a dot
const SHOP_KEYS = new Set(['faSheetPos', 'dboardPos', 'tposGet', 'tfPos', 'faPos']);
let NEEDSET = null;
const needSet = () => NEEDSET || (NEEDSET = new Set(G && G.teams[G.user] ? E.teamNeeds().filter(n => n.level !== 'Low').map(n => n.pos) : []));
const posChips = (key, cur) => { const shop = SHOP_KEYS.has(key), NS = shop ? needSet() : new Set(), hasNeed = g => [...NS].some(p => inGroup(p, g));
  return `<div class="poschips" role="group" aria-label="Filter by position">${(shop && NS.size ? [['NEEDS', 'My needs'], ...POS_GROUPS] : POS_GROUPS).map(([k, l]) => `<button class="pchip ${(cur || 'ALL') === k || (cur && cur !== k && k !== 'ALL' && k !== 'NEEDS' && cur !== 'NEEDS' && POS_GROUPS.every(([g]) => g !== cur) && inGroup(cur, k)) ? 'on' : ''} ${k === 'NEEDS' ? 'needchip' : ''}" data-act="posFilter" data-k="${key}" data-v="${k}">${l}${shop && k !== 'ALL' && k !== 'NEEDS' && hasNeed(k) ? '<i class="ndot" aria-label="a need"></i>' : ''}</button>`).join('')}</div>`; };
// One side of the deal, each item with an x to take it out
const dockSide = (ids, side) => ids.length ? ids.map(id => `<div class="dockitem">${assetMini(id)}<button class="xs" data-act="toggle" data-side="${side}" data-id="${id}" aria-label="Take ${esc(E.assetName(id))} out of the deal">×</button></div>`).join('') : '<span class="small muted">Nothing yet</span>';
// Ways to make a deal, one at a time: what they would want for your ask, or what they would send for what you offer
function optionsSheet(kind) {
  const P = UI.partner; if (!P || !G.teams[P]) return;
  const O = UI.opts && UI.opts.kind === kind && UI.opts.P === P && UI.opts.key === UI.give.join() + '|' + UI.get.join() ? UI.opts
    : (UI.opts = {kind, P, i: 0, key: UI.give.join() + '|' + UI.get.join(), list: E.cached(() => kind === 'ask' ? E.askOptions(P, UI.give, UI.get) : E.offerOptions(P, UI.give))()});
  if (!O.list.length) { closeModal(); toast(kind === 'ask' ? 'They do not see a deal for that. Try asking for less.' : `The ${tname(P)} do not have a fit for that. Try another team.`); return; }
  const i = Math.min(O.i, O.list.length - 1), x = O.list[i], n = O.list.length, wd = E.winsDelta(G.user, x.get, x.give);
  const dots = n > 1 ? `<div class="optnav"><button class="btn sm ghost" data-act="optGo" data-k="-1" ${i === 0 ? 'disabled' : ''} aria-label="Previous option">‹</button><span class="optdots">${O.list.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><button class="btn sm ghost" data-act="optGo" data-k="1" ${i === n - 1 ? 'disabled' : ''} aria-label="Next option">›</button></div>` : '';
  const list = ids => ids.map(id => `<div class="dockitem">${assetMini(id)}</div>`).join('');
  modal(`<div class="sheeth"><div><div class="kicker">${esc(G.teams[P].name)} · option ${i + 1} of ${n}</div><h3>${kind === 'ask' ? 'What they want' : 'What they would give'}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="optbody" data-swipe="opt">
    <div class="offerb dealsheet"><div><div class="lbl">You send</div>${list(x.give)}</div><div><div class="lbl">You get</div>${list(x.get)}</div></div>
    <div class="row" style="gap:8px;margin-top:8px">${fairTag(x.ev.fair)}<span class="small muted">For your team: <b class="${wd >= .05 ? 'good' : wd <= -.05 ? 'bad' : ''}">${winsTxt(wd)}</b> a season</span></div>
    ${coachLine(E.coachTake(x.give, x.get))}</div>
    ${dots}
    <div class="row end"><button class="btn" data-act="optUse">Edit this deal</button><button class="btn go" data-act="optCall">Make the call</button></div>`, true);
}
// Buyer, hold or seller: from Week 4 to the deadline. The coach gives his read; the choice shapes who calls.
function deadlinePlan() {
  const open = (G.phase === 'season' && G.week >= 4 && G.week < E.DEADLINE_WEEK) || G.phase === 'deadline';
  if (!open) return '';
  const key = G.season + '-' + G.week;
  if (!UI.adv || UI.adv.key !== key) UI.adv = {key, v: E.stanceAdvice()};
  const a = UI.adv.v, st = E.stanceOf();
  const opt = (k, l) => `<button class="${st === k ? 'on' : ''}" data-act="stance" data-k="${k}" aria-pressed="${st === k}">${l}${a.pick === k ? ' <i class="advdot" title="The coach\'s pick"></i>' : ''}</button>`;
  const vets = st === 'sell' ? E.sellCandidates().filter(p => !E.blockOf().ids.includes(p.id)) : [];
  const after = st === 'buy' ? `<div class="row"><button class="btn sm" data-act="leagueBlockSheet">Teams selling now</button><button class="btn sm" data-act="scrollUpgrade">Upgrade a position</button></div>`
    : st === 'sell' ? (vets.length ? `<div class="row"><button class="btn sm go" data-act="shopVets">Shop your veterans (${vets.length})</button><span class="small muted">${vets.slice(0, 3).map(p => esc(lastName(p.n))).join(', ')}${vets.length > 3 ? '…' : ''}</span></div>` : '<p class="small muted" style="margin:0">Your veterans are on the block. Contenders make offers under each one.</p>')
    : '';
  return `<div class="card deadplan"><div class="cardh"><h3>Deadline plan</h3><div class="seg" role="group" aria-label="Deadline plan">${opt('buy', 'Buyer')}${opt('hold', 'Hold')}${opt('sell', 'Seller')}</div></div>
    <div class="coachline"><span class="kicker">Coach</span><span>${esc(a.line)}</span></div>
    ${st ? `<p class="small muted" style="margin:8px 0 0">${st === 'buy' ? 'Teams that are selling call with veterans who would start for you, take a little less when you pay in picks and young players, and nobody asks about your starters.' : st === 'sell' ? 'Contenders call about your veterans and pay a deadline premium, mostly in picks and young players. Your trade block gets the same treatment.' : 'You hear from everyone and change nothing on purpose.'}</p>` : ''}
    ${after}</div>`;
}
function renderTrade() {
  if (noTrades()) return `<section class="hero"><div><h2>No trades</h2></div></section>
    <div class="card closedcard"><h3>That is the challenge.</h3><p class="muted">Every deal is off the table in this run. Free agents and your game plan are how you get better.</p>${midseasonOpen() && G.phase !== 'playoffs' ? '<div class="row"><button class="btn go" data-act="faSheet">Sign a free agent</button></div>' : ''}</div>`;
  if (!tradeOpen()) {
    const why = G.phase === 'playoffs' ? 'No trades during the playoffs.' : G.phase === 'final' ? 'The run is over.' : G.phase === 'seasondone' ? 'The season is over.' : `The trade deadline passed after Week ${E.DEADLINE_WEEK}, the same as in the NFL.`;
    return `<section class="hero"><div><h2>Trades are closed</h2></div></section>
      <div class="card closedcard"><h3>${esc(why)}</h3><p class="muted">Trades reopen when the offseason starts and stay open through the draft, then every week of next season until the deadline after Week ${E.DEADLINE_WEEK}.</p>
      ${midseasonOpen() && G.phase !== 'playoffs' ? '<div class="row"><button class="btn go" data-act="faSheet">Sign a free agent instead</button></div>' : ''}</div>`;
  }
  const draftOffers = G.step === 'draft' ? E.draftOffers().filter(o => !(UI.declined || []).includes(o.id)) : [];
  const n = (G.offers || []).length + draftOffers.length;
  const dl = deadlineLine();
  const head = `${deadlineBanner().replace('data-act="openInbox"', 'data-act="scrollOffers"')}<section class="hero tight"><div><div class="kicker">${G.phase === 'deadline' ? 'Deadline day' : G.phase !== 'offseason' ? `<span class="${G.week >= E.DEADLINE_WEEK - 2 ? 'warn' : ''}">${esc(dl || '')}</span>` : 'Offseason: trades are open'}</div><h2>Trades</h2></div></section>`;
  const others = E.teamList().filter(t => t !== G.user);
  const S = E.situations();
  // building a deal with one team is the only other screen; everything else lives on this one
  if (UI.tview === 'make' && UI.partner && others.includes(UI.partner)) return head + tradeBuilder(others, S, draftOffers);
  UI.partner = null;
  if (UI.tview === 'teams') return head + `<button class="btn ghost sm" data-act="tradeHome">‹ Back</button>` + teamGrid(others, S);
  const all = [...(G.offers || []).filter(o => o.kind !== 'block').map(o => offerCard(o)), ...draftOffers.map(o => offerCard(o, true))];
  const shown = UI.offersAll ? all : all.slice(0, 2);
  const shopping = E.cached(() => others.reduce((n, t) => n + E.onBlock(t, 2).length, 0))();
  const plan = deadlinePlan();
  const tool = (act, ico, t, sub) => `<button class="ttool" data-act="${act}"><span class="tticon"><svg viewBox="0 0 24 24" aria-hidden="true">${ico}</svg></span><b>${t}</b><span class="small muted">${sub}</span></button>`;
  return head + `
    <div class="tradeflow">
    ${plan}
    <div class="ttools">${tool('tradeTeams', ICO.phone, 'Call a team', 'Make your own deal')}${tool('finderSheet', ICO.search, 'Find a player', 'Anyone in the league')}${tool('leagueBlockSheet', ICO.list, 'Other teams\' blocks', shopping ? `${shopping} being shopped` : 'Who is available')}</div>
    <section id="offersfor"><div class="cardh"><h3>Offers${all.length ? ` <span class="small muted">${all.length}</span>` : ''}</h3><button class="btn sm" data-act="moreOffers">Ask for offers</button></div>
      ${all.length ? `<div class="offers">${shown.join('')}</div>${all.length > 2 ? `<button class="linkbtn morelink" data-act="offersAll">${UI.offersAll ? 'Show fewer' : `See all ${plu(all.length, 'offer')}`}</button>` : ''}` : `<div class="card empty"><p class="muted" style="margin:0">No offers right now. Ask for offers, or put a player on your trade block and teams will call.</p></div>`}</section>
    <section><div class="cardh"><h3>Your trade block</h3></div>${tradeBlock()}</section>
    <section><div class="cardh"><h3>Upgrade a position</h3></div>${upgradeChips()}</section>
    </div>`;
}
// The trade block: each player you are shopping, the best offers for him right there, and one tap to add more
function tradeBlock() {
  const B = E.blockOf();
  const offersFor = id => E.cached(() => E.shopPlayer(id, B.want))().map(x => { if (x.ev.ok) return x; const fix = E.dealFix(x.partner, x.give, x.get); return fix ? Object.assign({}, x, {fix, get: fix.get, ev: fix.ev}) : null; }).filter(Boolean).slice(0, 3);
  UI.blockDeals = {};
  const yours = B.ids.filter(id => G.players[id]).map(id => { const p = G.players[id], L = offersFor(id); UI.blockDeals[id] = L;
    const req = (G.requests || {})[id] && !G.requests[id].done;
    return `<div class="blockplayer"><div class="bphead">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)}${req ? ' <span class="tag bad">Wants out</span>' : ''}</div><div class="psub">${p.pos} · ${Math.floor(p.age)} · ${ovrNum(p)} OVR · ${money(p.cap)} thru ${p.end}</div></div><button class="xs" data-act="blockToggle" data-id="${id}" aria-label="Take ${esc(p.n)} off the block">×</button></div>
      ${L.length ? L.slice(0, (UI.bpOpen || {})[id] ? 3 : 1).map((x, i) => `<div class="bpoffer">${badge(x.partner, 1)}<span class="bpget">${x.get.map(g => esc(E.assetName(g))).join(' + ')}</span><button class="btn sm ghost" data-act="blockEdit" data-id="${id}" data-i="${i}">Edit</button><button class="btn sm go" data-act="blockAccept" data-id="${id}" data-i="${i}">Take it</button></div>`).join('')
        : `<div class="small muted bpnone">${esc(E.whyNoMarket(id, B.want))}</div>`}
      ${L.length >= 2 ? `<div class="row bpfoot">${(UI.bpOpen || {})[id] ? '' : `<button class="linkbtn" data-act="bpMore" data-id="${id}">${L.length - 1} more offer${L.length > 2 ? 's' : ''}</button>`}<button class="btn sm" data-act="bidWar" data-id="${id}">Start a bidding war</button></div>` : ''}</div>`; }).join('');
  return `<div class="card">
    ${B.ids.length ? `<div class="blockwant">${wantPicker('blockWant', B.want)}</div>${yours}` : '<p class="muted" style="margin:0 0 10px">Nobody on the block yet. Put a player up and the teams that need him make offers right here.</p>'}
    <div class="row"><button class="btn ${B.ids.length ? '' : 'go'}" data-act="blockAddSheet">${B.ids.length ? 'Add another player' : 'Put a player on the block'}</button></div></div>`;
}
// Find a player: anyone in the league, by name or position. Tap one for the deals his team would take.
function finderList() {
  const q = (UI.tsq || '').trim().toLowerCase(), pos = UI.tfPos || 'ALL', d = E.depth(G.user);
  let L = Object.values(G.players).filter(p => G.teams[p.tm] && p.tm !== G.user && p.pos !== 'P' && inGroup(p.pos, pos));
  if (q) L = L.filter(p => p.n.toLowerCase().includes(q) || p.pos.toLowerCase() === q || G.teams[p.tm].nick.toLowerCase().includes(q));
  L = L.sort((a, b) => b.ovr - a.ovr).slice(0, 25);
  return L.map(p => { const st = d[p.pos] && d[p.pos][E.STARTERS[p.pos] - 1], up = st ? p.ovr - st.ovr : p.ovr;
    return `<div role="button" tabindex="0" class="farow2 tapfull" data-act="findFor" data-id="${p.id}">${face(p, 'sm')}<div class="pmain"><div class="pn">${pname(p)}</div><div class="psub">${p.pos} · ${Math.floor(p.age)} · ${esc(G.teams[p.tm].nick)} · ${money(p.cap)} thru ${p.end}${up > 0 ? ` · <span class="good">+${up} on your starter</span>` : ''}</div></div>${ovrBadge(p)}<span class="chev" aria-hidden="true">›</span></div>`; }).join('') || '<p class="muted">Nobody matches.</p>';
}
function finderSheet() {
  modal(`<div class="sheeth"><div><div class="kicker">Trades</div><h3>Find a player</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <label class="search fasearch"><span class="sr">Search players</span><input id="tsq2" type="search" placeholder="Name, position or team" value="${esc(UI.tsq || '')}" autocomplete="off"></label>
    ${posChips('tfPos', UI.tfPos || 'ALL')}
    <div class="falist" id="findlist">${finderList()}</div>`, true);
}
function leagueBlockSheet() {
  const L = E.cached(() => E.teamList().filter(t => t !== G.user).flatMap(t => E.onBlock(t, 2).map(x => ({...x, t}))).sort((a, b) => b.v - a.v).slice(0, 20))();
  modal(`<div class="sheeth"><div><div class="kicker">Around the league</div><h3>Other teams' trade blocks</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted" style="margin-top:0">Teams are shopping these players now, so they come cheaper than asking for someone they want to keep.</p>
    <div class="falist">${L.map(x => `<div role="button" tabindex="0" class="farow2 tapfull" data-act="findFor" data-id="${x.p.id}">${face(x.p, 'sm')}<div class="pmain"><div class="pn">${pname(x.p)}</div><div class="psub">${x.p.pos} · ${Math.floor(x.p.age)} · ${esc(G.teams[x.t].nick)}${x.why ? ' · ' + esc(x.why) : ''}</div></div>${ovrBadge(x.p)}<span class="chev" aria-hidden="true">›</span></div>`).join('') || '<p class="muted">Nobody is being shopped right now.</p>'}</div>`, true);
}
// Picking who to shop: a sheet, not a list on the trade screen
function blockAddSheet() {
  const B = E.blockOf(), pos = UI.tposBlock || 'ALL';
  const mine = E.roster(G.user).filter(p => p.pos !== 'K' && p.pos !== 'P' && p.ovr >= 60 && !B.ids.includes(p.id) && inGroup(p.pos, pos)).sort((a, b) => E.playerValue(b) - E.playerValue(a)).slice(0, 30);
  modal(`<div class="sheeth"><div><div class="kicker">Trade block</div><h3>Who do you want to shop?</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${posChips('tposBlock', pos)}
    <div class="alist">${mine.map(p => `<div class="trow">${pRow(p)}<button class="btn sm go" data-act="blockPick" data-id="${p.id}">Shop him</button></div>`).join('') || '<p class="small muted">Nobody at that position.</p>'}</div>
    <div class="row end"><button class="btn" data-act="closeModal">Done</button></div>`, true);
}
// Your weak spots as chips, worst first; each opens the best trade targets and free agents for that spot
function upgradeChips() {
  const N = E.teamNeeds();
  const chip = n => `<button class="upchip ${n.level === 'High' ? 'hi' : n.level === 'Medium' ? 'md' : ''}" data-act="needPos" data-pos="${n.pos}"><span class="ng sm g${RANK_LETTER(n.rank)}">${RANK_LETTER(n.rank)}</span><b>${n.pos}</b><span class="small muted">${n.starters[0] ? esc(lastName(n.starters[n.starters.length - 1].n)) + ' ' + ovrNum(n.starters[n.starters.length - 1]) : 'empty'}</span></button>`;
  const weak = N.filter(n => n.level !== 'Low'), rest = N.filter(n => n.level === 'Low');
  return `<div class="card"><div class="upchips">${(weak.length ? weak : N.slice(0, 4)).map(chip).join('')}</div>
    ${rest.length && weak.length ? `<details class="fold" data-fold="uprest" ${foldOpen('uprest')}><summary>Every other position</summary><div class="upchips">${rest.map(chip).join('')}</div></details>` : ''}</div>`;
}
// the other GM: his name, what he thinks of you, and what that does to his price
function gmLine(t) {
  const r = E.relOf(t), v = r.v, last = r.log[0];
  const fx = v <= -10 ? `<span class="bad">wants about ${Math.round(-v * .3)}% more from you</span>` : v >= 8 ? `<span class="good">gives you about ${Math.round(v * .15)}% off</span>` : '';
  return `<button class="gmline" data-act="gmSheet"><span class="small">GM ${esc(E.gmName(t))}</span> · <span class="small ${v <= -10 ? 'bad' : v >= 8 ? 'good' : 'muted'}">${esc(E.relLabel(v))}</span>${fx ? ` · <span class="small">${fx}</span>` : ''}${last && v <= -10 ? `<span class="small muted gmwhy">${esc(last.why)}</span>` : ''}</button>`;
}
function gmSheet() {
  const L = E.teamList().filter(t => t !== G.user).map(t => [t, E.relOf(t)]).sort((a, b) => a[1].v - b[1].v), riv = E.rivalGM();
  modal(`<div class="sheeth"><div><div class="kicker">Around the league</div><h3>The other GMs</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <p class="small muted">They remember. Fleece a GM, beat his team badly or sign his players and he asks more from you in trades. Deal fairly and he gives a little back. Grudges fade a bit every offseason.</p>
    ${riv ? `<div class="vban warn"><div><b>Your rival: ${esc(E.gmName(riv))}, ${esc(G.teams[riv].nick)}</b><span>${esc((E.relOf(riv).log[0] || {}).why || '')}</span></div></div>` : ''}
    ${L.map(([t, r]) => `<div class="gmrow">${badge(t, 1)}<div><b>${esc(E.gmName(t))}</b> <span class="small muted">${esc(G.teams[t].nick)}</span>${r.log.length ? `<div class="small muted">${r.log.slice(0, 2).map(x => `${esc(x.why)} (${x.s})`).join(' · ')}</div>` : ''}</div><span class="small ${r.v <= -10 ? 'bad' : r.v >= 8 ? 'good' : 'muted'}">${esc(E.relLabel(r.v))}</span></div>`).join('')}
    <div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true);
}
function tradeBuilder(others, S, draftOffers) {
  const head = '';
  const P = UI.partner;
  const owns = (id, t) => (G.players[id] && G.players[id].tm === t) || G.picks.some(x => x.id === id && x.owner === t);
  UI.give = UI.give.filter(id => owns(id, G.user));
  UI.get = UI.get.filter(id => owns(id, P));
  const want = new Map(E.interestIn(P, 8).map(x => [x.p.id, x]));
  const mine = E.roster(G.user).filter(p => (p.ovr >= 60 || want.has(p.id)) && inGroup(p.pos, UI.tposGive)).sort((a, b) => (want.has(b.id) - want.has(a.id)) || b.ovr - a.ovr);
  const theirs = E.roster(P).filter(p => inGroup(p.pos, UI.tposGet)).sort((a, b) => b.ovr - a.ovr);
  const picks = t => G.picks.filter(x => x.owner === t).sort((a, b) => a.yr - b.yr || a.rd - b.rd);
  const ev0 = E.evalTrade(P, UI.give, UI.get);
  const ready = UI.give.length && UI.get.length;
  // only your own cap or roster count in the way: the call settles that with the usual fix, so say they would take it
  const fx = ready && ev0.issues.length && ev0.issues.every(i => /^Your? /.test(i)) && ev0.ratio >= 1 && !ev0.fleece && E.acceptPlan(UI.give, UI.get).ok;
  const ev = fx ? Object.assign({}, ev0, {issues: [], ok: true}) : ev0;
  const v1 = x => x < 20 ? x.toFixed(1) : String(Math.round(x));
  const mood = !UI.get.length ? 'Pick what you want from them.' : !UI.give.length ? 'Now pick what you send, or tap Ask what they want.' : ev.issues.length ? `Can't happen: ${ev.issues[0]}` : ev.fleece ? 'They know that deal is too good for you.' : ev.ok && ev.badLook ? `They would take it, but that is ${ev.badLook} for less than a star's return.` : ev.ok ? (fx ? 'They would take it. You make the cap room when you shake on it.' : 'They would take this deal.')
    : `${ev.ratio >= .85 ? 'Close' : 'Not close yet'}: your side is worth ${v1(ev.vIn)} to them and they want ${v1(ev.need)}.`;
  const dState = !ready ? '' : ev.issues.length ? 'no' : ev.fleece ? 'warn' : ev.ok ? 'yes' : ev.ratio >= .85 ? 'counter' : 'no';
  const pillMood = ready && ev.issues.length ? "Can't happen: tap Review" : ready && !ev.ok && !ev.fleece ? `${ev.ratio >= .85 ? 'Close' : 'Short'} · ${v1(ev.vIn)} of ${v1(ev.need)}` : mood;
  const row = (id, side) => { const w = side === 'give' && want.get(id); return assetRow(id, side, P, w ? '<span class="tag gold">Wanted</span>' : '').replace('class="asset ', `class="asset ${w ? 'wanted ' : ''}`); };
  const side = (key, list, pk, tposKey) => `${seg(key, [['players', 'Players'], ['picks', `Picks · ${pk.length}`]], UI[key] || 'players')}${(UI[key] || 'players') === 'players' ? posChips(tposKey, UI[tposKey]) : ''}<div class="alist">${(UI[key] || 'players') === 'players' ? list.map(p => row(p.id, key === 'tsGive' ? 'give' : 'get')).join('') || '<p class="small muted">Nobody at that position.</p>' : pk.map(x => row(x.id, key === 'tsGive' ? 'give' : 'get')).join('') || '<p class="small muted">No picks left.</p>'}</div>`;
  return head + `<div class="tradetop"><button class="btn ghost sm" data-act="tradeHome">‹ Trades</button>${badge(P)}<div><b>${esc(G.teams[P].name)}</b><div class="small muted">${rec(P)} · ${S[P].status} · ${money(E.capSpace(P))} cap space</div>${gmLine(P)}</div></div>
  <div class="mobonly tmobseg">${seg('tmob', [['give', 'Your team' + (UI.give.length ? ' · ' + UI.give.length : '')], ['get', esc(G.teams[P].nick) + (UI.get.length ? ' · ' + UI.get.length : '')], ['panel', 'Needs']], UI.tmob || 'give')}</div>
  <div class="tradecols m-${UI.tmob || 'give'}">
    <div class="card col-give"><div class="cardh"><h3>Your team</h3><span class="row nowrap">${want.size ? `<span class="tag gold">${want.size} they want</span>` : ''}<span class="small muted">Value to them</span></span></div>
      <div class="needline" title="Tap a need to see their players at that spot"><span class="lbl">You need</span>${needChips('tNeedPos', UI.tposGet)}<button class="linkbtn" data-act="depthSheet">Depth chart</button></div>${side('tsGive', mine, picks(G.user), 'tposGive')}</div>
    <div class="card col-get"><div class="cardh"><h3>${esc(G.teams[P].name)}</h3><span class="small muted">Value to them</span></div><div class="needline" title="Tap a need to see your players who could fill it"><span class="lbl">They need</span>${needChips('tTheirNeed', UI.tposGive, P)}</div>${side('tsGet', theirs, picks(P), 'tposGet')}</div>
    <div class="col-panel">${teamPanel('tNeedPos', UI.tposGet)}</div>
  </div>
  ${UI.give.length && !UI.get.length
    ? `<button class="dockpill mobonly" data-act="theirOffer"><span class="dp-count">${UI.give.length} for 0</span><span class="dp-mood">See what they would send</span><span class="dp-go">What would you give?</span></button>`
    : UI.get.length && !UI.give.length
    ? `<button class="dockpill mobonly" data-act="balance"><span class="dp-count">0 for ${UI.get.length}</span><span class="dp-mood">Let them build your side</span><span class="dp-go">Ask what they want</span></button>`
    : `<button class="dockpill mobonly" data-act="dealSheet"><span class="dp-count">${UI.give.length} for ${UI.get.length}</span><span class="dp-mood ${ready ? (ev.ok ? 'good' : ev.ratio >= .85 ? 'warn' : 'bad') : ''}">${esc(pillMood)}</span><span class="dp-go">Review</span></button>`}
  <div class="dealdock card deskonly-grid"><div class="dock-sides"><div><div class="lbl">You send${UI.give.length ? ' <button class="linkbtn small" data-act="clearGive">Clear</button>' : ''}</div>${dockSide(UI.give, 'give')}</div><div><div class="lbl">You get${UI.get.length ? ' <button class="linkbtn small" data-act="clearGet">Clear</button>' : ''}</div>${dockSide(UI.get, 'get')}</div></div>
    <div class="dock-right"><b class="dmood ${dState} ${UI.lastMood !== mood ? 'flash' : ''}">${esc(mood)}</b>${(() => { UI.lastMood = mood; return ''; })()}${ready ? `<span class="small muted">For your team: <b class="${E.winsDelta(G.user, UI.get, UI.give) >= .05 ? 'good' : E.winsDelta(G.user, UI.get, UI.give) <= -.05 ? 'bad' : ''}">${winsTxt(E.winsDelta(G.user, UI.get, UI.give))}</b> a season${(() => { const ch = E.chemTrade(UI.give, UI.get).d; return ch ? ` · locker room <b class="${ch > 0 ? 'good' : 'bad'}">${ch > 0 ? '+' : ''}${ch}</b>` : ''; })()}</span>` : ''}${ready ? `<div class="meter ${ev.ok ? 'yes' : ev.ratio >= .85 ? 'close' : ''}" role="meter" aria-valuemin="0" aria-valuemax="125" aria-valuenow="${Math.round(Math.min(1.25, ev.ratio) * 100)}" aria-label="How they feel"><i style="width:${Math.min(100, ev.ratio * 80)}%"></i></div>` : ''}
      ${ready ? contractLines(ev) : ''}${ready ? coachLine(E.coachTake(UI.give, UI.get)) : ''}
      <div class="row nowrap">${ready && E.salaryBackSet(P, UI.give, UI.get) ? `<button class="btn" data-act="takeSalary">Take back salary</button>` : ''}${UI.give.length && !UI.get.length ? '<button class="btn" data-act="theirOffer">What would you give?</button>' : `<button class="btn" data-act="balance" ${UI.get.length ? '' : 'disabled'}>Ask what they want</button>`}<button class="btn go" data-act="callTeam" ${ready ? '' : 'disabled'}>Make the call</button></div></div></div>`;
}
// Build a trade starts here: every team, with how much they want your players, so you can pick a partner that fits
function teamGrid(others, S) {
  const rows = others.map(t => { const I = E.interestIn(t, 40); return {t, wants: I.length, top: I[0] && I[0].p, s: S[t]}; }).filter(x => !UI.tgFilter || UI.tgFilter === 'all' || (UI.tgFilter === 'sell' ? /Seller|Rebuilding/.test(x.s.status) : /Contender|Bubble/.test(x.s.status)))
    .sort((a, b) => b.wants - a.wants || a.t.localeCompare(b.t));
  const me = (E.situations() || {})[G.user], meant = {Contender: 'Teams expect you to buy: they ask more for veterans and value your picks less.', Bubble: 'You could go either way. Teams will deal on both sides.', Seller: 'Teams expect you to sell: contenders will call about your veterans.', Rebuilding: 'Teams expect you to sell: they offer picks and young players, and veteran free agents are harder to sell on winning.'};
  const dirLine = me ? `<div class="mydir"><span class="tag ${/Seller|Rebuilding/.test(me.status) ? 'warn' : me.status === 'Contender' ? 'good' : ''}">League sees you as: ${esc(me.status)}</span><span class="small muted">${me.why ? esc(me.why) + ' ' : ''}${esc(meant[me.status] || '')}</span></div>` : '';
  return `<div class="card"><div class="cardh"><h3>Call a team</h3>${seg('tgFilter', [['all', 'All'], ['buy', 'Buying'], ['sell', 'Selling']], UI.tgFilter || 'all')}</div>${dirLine}
    <div class="teamgrid">${rows.map(({t, wants, top, s}) => `<button class="tgtile" data-act="tPartner" data-t="${t}">${badge(t)}<span class="tgmain"><b>${esc(G.teams[t].nick)}</b><span class="small muted">${rec(t)} · ${s.status}</span></span><span class="tgright">${top ? `<span class="tag gold">Wants ${esc(lastName(top.n))}${wants > 1 ? ` +${wants - 1}` : ''}</span>` : ''}<span class="small muted">${money(E.capSpace(t))} room</span></span></button>`).join('')}</div></div>`;
}
// The contract side of a deal, in plain lines
function contractLines(ev) {
  const L = [];
  for (const e of ev.ext || []) L.push(`<span class="cline warn">${esc(e.n)} wants an extension to come: ${e.yrs} yr at ${money(e.apy)}. It signs with the trade.</span>`);
  if (ev.deadOut >= .5) L.push(`<span class="cline">Dead money: ${money(ev.deadOut)} stays on your cap.</span>`);
  return L.length ? `<div class="clines">${L.join('')}</div>` : '';
}

// ---------- league ----------
// The next draft class, ranked by the scouts. Ratings are ranges until the day a player is drafted.
function classView() {
  const yr = E.nextDraftYear(), L = E.scoutedClass(yr), d = E.depth(G.user);
  return `<div class="card"><div class="cardh"><h3>${yr} big board</h3><span class="small muted">${yr === 2027 ? 'The real class' : 'A projected class'} · ${plu(L.length, 'prospect')}</span></div>
    <div class="tw"><table class="tbl"><thead><tr><th>Rank</th><th>Player</th><th>Pos</th><th>Projected</th><th>Your starter</th></tr></thead><tbody>${L.slice(0, 80).map(p => { const st = d[p.pos] && d[p.pos][Math.max(0, E.STARTERS[p.pos] - 1)]; return `<tr><td class="num">${p.rank}</td><td>${esc(p.n)} <span class="small muted">${esc(p.sch)}</span></td><td>${p.pos}</td><td class="num"><span class="projr ${!st || p.hi > st.ovr ? 'gold' : ''}">${p.lo}–${p.hi}</span></td><td class="small">${st ? `<span class="${inCamp(st) ? '' : oc(st.ovr)}">${ovrNum(st)}</span> ${esc(lastName(st.n))}` : '<span class="tag bad">Need</span>'}</td></tr>`; }).join('')}</tbody></table></div>
    </div>`;
}
function renderLeague() {
  const main = [['standings', 'Standings'], ['scores', 'Scores'], ['leaders', 'Leaders']];
  const more = [['schedule', 'Schedule'], ['awards', 'Awards'], ['moves', 'Your moves'], ['classview', `${E.nextDraftYear()} draft class`], ['resume', 'Résumé']];
  const cur = more.find(([k]) => k === UI.league), lg = UI.league || 'standings';
  const nav = `<div class="lgnav"><div class="seg">${main.map(([k, l]) => `<button class="${lg === k ? 'on' : ''}" data-act="seg" data-seg="league" data-k="${k}">${l}</button>`).join('')}</div><span class="moremenu"><button class="btn sm ${cur ? 'go' : 'ghost'}" data-act="lgMore" aria-expanded="${!!UI.lgMore}">${cur ? esc(cur[1]) : 'More'} ▾</button>${UI.lgMore ? `<span class="morepop down">${more.map(([k, l]) => `<button class="btn sm ${k === UI.league ? 'go' : 'ghost'}" data-act="seg" data-seg="league" data-k="${k}">${esc(l)}</button>`).join('')}</span>` : ''}</span></div>`;
  let body;
  if (UI.league === 'resume') return `<section class="hero tight"><div><h2>League</h2></div>${nav}</section>` + renderResume();
  if (UI.league === 'schedule') body = renderSchedule();
  else if (UI.league === 'scores') body = renderScores();
  else if (UI.league === 'leaders') body = renderLeaders();
  else if (UI.league === 'awards') { const yrs = Object.keys(G.awards || {}).map(Number).sort((a, b) => b - a); body = yrs.length ? `<div class="grid g2">${yrs.map(y => awardsCard(y)).join('')}</div>` : '<div class="card"><p class="muted">Awards are handed out when the season ends.</p></div>'; }
  else if (UI.league === 'classview') body = classView();
  else if (UI.league === 'moves') body = `<div class="grid g2"><div class="card"><h3>Your trades</h3>${G.trades.length ? G.trades.map(t => `<div class="offer slim"><div class="offerh">${badge(t.partner, 1)}<div><b>${t.season} ${esc(t.when)}</b></div></div><div class="small"><b>Got</b> ${t.got.map(esc).join(', ')}<br><span class="muted"><b>Gave</b> ${t.gave.map(esc).join(', ')}</span></div></div>`).join('') : '<p class="muted">No trades yet.</p>'}</div>
    <div class="card"><h3>League wire</h3><ul class="news">${G.news.map(n => `<li>${esc(n)}</li>`).join('') || '<li class="muted">Quiet so far.</li>'}</ul></div></div>
    <p style="margin-top:20px"><button class="btn" data-act="switchTeam">Switch to a new team</button></p>`;
  else body = G.phase === 'offseason' ? `<p class="muted">${G.season} has not started. Final ${G.season - 1} results set the draft order.</p>` : `<div class="grid g2">${divStandings('AFC')}${divStandings('NFC')}</div>`;
  return `<section class="hero tight"><div><div class="kicker">${G.phase === 'offseason' ? G.season - 1 : G.season}</div><h2>League</h2></div>${nav}</section>${body}`;
}

// ---------- résumé ----------
function careerList() { return Object.entries(C.runs).map(([id, r]) => Object.assign({id}, r)).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0)); }
function teamCareer() {
  const out = {};
  for (const r of careerList()) {
    const o = out[r.team] = out[r.team] || {runs: 0, w: 0, l: 0, titles: 0, best: null, bestScore: -1};
    o.runs++;
    for (const s of Object.values(r.seasons || {})) { o.w += s.w; o.l += s.l; if (s.champ) o.titles++; }
    if (r.done && r.score > o.bestScore) { o.bestScore = r.score; o.best = r.grade; }
  }
  return out;
}
function careerTotals() {
  const runs = careerList();
  const seasons = runs.flatMap(r => Object.entries(r.seasons || {}).map(([yr, s]) => Object.assign({yr: +yr, team: r.team, runId: r.id, startRank: r.startRank}, s)));
  const T = {runs, seasons, w: 0, l: 0, titles: seasons.filter(s => s.champ), perfect: seasons.filter(s => s.perfect), po: seasons.filter(s => s.po).length, sb: seasons.filter(s => s.sb).length,
    done: runs.filter(r => r.done), teams: teamCareer(), goalsMet: seasons.filter(s => s.met).length, goalsSet: seasons.filter(s => s.met !== null && s.met !== undefined).length};
  seasons.forEach(s => { T.w += s.w; T.l += s.l; });
  T.avg = T.done.length ? Math.round(T.done.reduce((s, r) => s + r.score, 0) / T.done.length) : null;
  T.best = T.done.slice().sort((a, b) => b.score - a.score)[0] || null;
  const divs = new Set(Object.keys(T.teams).filter(t => DATA.teams[t]).map(t => DATA.teams[t].div));
  const b2b = runs.some(r => r.seasons && r.seasons[2026] && r.seasons[2027] && r.seasons[2026].champ && r.seasons[2027].champ);
  T.ach = [
    ['First ring', 'Win a Super Bowl', T.titles.length >= 1, `${T.titles.length}/1`],
    ['21-0', 'Go perfect: 17-0 and 4 playoff wins', T.perfect.length >= 1, T.perfect.length ? 'Done' : 'Not yet'],
    ['Back to back', 'Win both seasons in one run', b2b, b2b ? 'Done' : 'Not yet'],
    ['Worst to first', 'Win a title with a bottom-8 roster', T.titles.some(s => s.startRank && s.startRank >= 25), 'Bottom 8 at kickoff'],
    ['Dynasty', 'Win 3 titles in your career', T.titles.length >= 3, `${Math.min(3, T.titles.length)}/3`],
    ['Architect', 'Earn an A- or better rebuild grade', T.done.some(r => r.score >= 84), T.best ? `Best ${T.best.grade}` : 'No finished runs'],
    ['Division tour', 'Run a team in all 8 divisions', divs.size >= 8, `${divs.size}/8`],
    ['Worst to first', 'Win a title starting from a bottom-8 roster', runs.some(r => r.mode === 'worst' && Object.values(r.seasons || {}).some(x => x.champ)), 'Not yet'],
    ['Every team', 'Run all 32 franchises', Object.keys(T.teams).length >= 32, `${Object.keys(T.teams).length}/32`],
  ];
  return T;
}
function renderResume() {
  const T = careerTotals();
  const name = C.gmName || 'Your name';
  const ini = (C.gmName || 'GM').split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const store = C.cloud === 'on' ? 'Your résumé and game are saved to your account' : C.cloud === 'pending' ? 'Connecting to your account' : C.cloud === 'slow' ? 'Your account is slow to answer. Showing this device for now.' : 'Saved on this device only';
  const order = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];
  const winPct = T.w + T.l ? (T.w / (T.w + T.l)).toFixed(3).replace(/^0/, '') : '.000';
  UI.share = [`21-0 GM résumé · ${C.gmName || 'Anonymous GM'}`, `Titles: ${T.titles.length}${T.titles.length ? ' (' + T.titles.map(s => `${s.yr} ${DATA.teams[s.team].nick}`).join(', ') + ')' : ''}`,
    `Perfect seasons: ${T.perfect.length}`, `Career record: ${T.w}-${T.l} (${winPct}) · ${T.po} playoff trips · ${T.sb} Super Bowl appearances`,
    `Teams run: ${Object.keys(T.teams).length} of 32${T.best ? ` · Best rebuild: ${T.best.grade} with the ${DATA.teams[T.best.team].nick}` : ''}`, 'Can you beat it? ' + SITE_URL].join('\n');
  return `<section class="hero"><div class="gmhead"><button class="gmav${GM_PHOTO ? ' photo' : ''}" data-act="gmPhoto" aria-label="${GM_PHOTO ? 'Change your photo' : 'Add your photo'}"${gmPhotoCss()}>${GM_PHOTO ? '' : esc(ini)}<span class="gmavcam">${GM_PHOTO ? 'Change' : '+ Photo'}</span></button><div><div class="kicker">General manager</div>
      <div class="row"><label class="namefield"><span class="sr">GM name</span><input id="gmName" maxlength="40" placeholder="Your name" value="${esc(C.gmName)}"></label><button class="btn sm" data-act="saveName">Save name</button>${G ? '<button class="btn sm" data-act="hiredCard">Hiring card</button>' : ''}</div>
      <p class="small muted">${T.runs.length ? `GM since ${new Date(Math.min(...T.runs.map(r => r.startedAt || Date.now()))).toLocaleDateString()} · ` : ''}${esc(store)}</p></div></div>
    <div class="row"><button class="btn" data-act="copyResume" ${T.runs.length ? '' : 'disabled'}>Copy as text</button><button class="btn go" data-act="share" data-k="resume" ${T.runs.length ? '' : 'disabled'}>Share card</button>${G ? '' : '<button class="btn go" data-tab="home">Pick a team</button>'}</div></section>
  <div class="kpis big card">
    <div><b class="num gold">${T.titles.length}</b><span>Super Bowls</span></div>
    <div><b class="num">${T.perfect.length}</b><span>Perfect seasons</span></div>
    <div><b class="num">${T.w}-${T.l}</b><span>Record · ${winPct}</span></div>
    <div><b class="num">${T.po}</b><span>Playoff trips</span></div>
    <div><b class="num">${T.goalsSet ? T.goalsMet + '/' + T.goalsSet : '–'}</b><span>Goals met</span></div>
    <div><b class="num">${T.avg == null ? '–' : T.avg}</b><span>Avg rebuild score</span></div>
  </div>
    <div class="card" style="margin-top:14px"><h3>Trophy case</h3>${T.titles.length ? `<div class="rings">${T.titles.map(s => `<div class="ring">${badge(s.team)}<div><b>${s.yr} ${esc(DATA.teams[s.team].name)}</b><div class="small muted">${s.w}-${s.l}${s.perfect ? ' · perfect' : ''}</div></div></div>`).join('')}</div>` : `<p class="muted">No rings yet. ${T.sb ? `You have reached ${T.sb} Super Bowl${T.sb !== 1 ? 's' : ''}.` : 'Every title starts at the deadline.'}</p>`}</div>
    <details class="fold card" style="margin-top:14px" data-fold="ach" ${foldOpen('ach')}><summary>Achievements <span class="small muted">${T.ach.filter(a => a[2]).length} of ${T.ach.length} unlocked</span></summary><div class="ach">${T.ach.map(([n, d, ok, prog]) => `<div class="a ${ok ? 'on' : ''}"><b>${n}</b><span class="small muted">${d}</span><span class="tag ${ok ? 'good' : ''}">${ok ? 'Unlocked' : esc(prog)}</span></div>`).join('')}</div></details>
  <details class="fold card" style="margin-top:14px" data-fold="medals" ${foldOpen('medals')}><summary>Medals <span class="small muted">${Object.keys(XP.m).length} of ${FUN.MEDALS.length} · level ${lvl().n}</span></summary>${medalCase()}</details>
  <details class="fold card" style="margin-top:14px" data-fold="allteams" ${foldOpen('allteams')}><summary>Every team <span class="small muted">${Object.keys(T.teams).length} of 32 run</span></summary>
    <div class="allteams">${order.map(dv => `<div><div class="kicker muted">${dv}</div>${Object.keys(DATA.teams).filter(t => DATA.teams[t].div === dv).sort().map(t => { const c = T.teams[t]; return `<div class="tline ${c ? 'on' : ''}">${badge(t, 1)}<span>${esc(DATA.teams[t].nick)}</span><span class="small ${c ? '' : 'muted'}">${c ? `${c.w}-${c.l}${c.titles ? ' · <b class="gold">' + c.titles + '×</b>' : ''}${c.best ? ' · ' + c.best : ''}` : 'Not yet'}</span></div>`; }).join('')}</div>`).join('')}</div></details>
  ${leaderboardCard()}
  <div class="card" style="margin-top:14px"><h3>Run history</h3>${T.runs.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Team</th><th>2026</th><th>2027</th><th>Later</th><th>OVR</th><th>Grade</th><th>Style</th></tr></thead><tbody>
    ${T.runs.map(r => { const a = (r.seasons || {})[2026], b = (r.seasons || {})[2027]; const cell = s => s ? `<b class="num">${s.w}-${s.l}</b> <span class="small muted">${esc(s.label)}</span>${s.champ ? ' <span class="tag good">Champs</span>' : ''}` : '<span class="muted">In progress</span>'; return `<tr><td><div class="row nowrap">${badge(r.team, 1)} ${esc(DATA.teams[r.team].nick)} ${modeTag(r.mode)}${r.fired ? ' <span class="tag bad">Fired</span>' : ''}${r.extended ? ' <span class="tag good">Extended</span>' : ''}</div></td><td>${cell(a)}</td><td>${cell(b)}</td><td class="small">${Object.entries(r.seasons || {}).filter(([y]) => +y > 2027).map(([y, x]) => `${y}: <b class="num">${x.w}-${x.l}</b>${x.champ ? ' <span class="tag good">Champs</span>' : ''}`).join('<br>') || '<span class="muted">–</span>'}</td><td class="num">${r.startOvr || ''}${r.endOvr ? ' → ' + r.endOvr : ''}</td><td>${r.grade ? `<span class="tag ${gclass(r.grade)}">${r.grade}</span>` : ''}</td><td class="small">${esc(r.style || '')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Finish a season and it shows up here.</p>'}</div>
  ${G ? '<p style="margin-top:20px"><button class="btn" data-act="switchTeam">Switch to a new team</button></p>' : ''}
  <p class="egg" aria-hidden="true">max ehrman is my idol</p>`;
}

function scoreCard(g, label, season) {
  const mine = g.a === G.user || g.h === G.user;
  const aw = g.as > g.hs;
  return `<button class="score ${mine ? 'mine' : ''}" data-act="box" data-k="${gameKey(g)}" data-s="${season || G.season}" aria-label="Box score: ${esc(tname(g.a))} ${g.as}, ${esc(tname(g.h))} ${g.hs}">
    ${label ? `<div class="tag">${esc(label)}</div>` : ''}
    <div class="t ${aw ? '' : 'l'}">${badge(g.a, 1)} ${esc(tname(g.a))}</div><div class="p num ${aw ? '' : 'l'}">${g.as}</div>
    <div class="t ${aw ? 'l' : ''}">${badge(g.h, 1)} ${esc(tname(g.h))}</div><div class="p num ${aw ? 'l' : ''}">${g.hs}${g.ot ? '<span class="small muted"> OT</span>' : ''}</div>
  </button>`;
}

// ---------- box scores ----------
const gameKey = g => `${g.a}-${g.h}-${g.wk || g.po || 0}`;
const findGame = (s, k) => (G.results[s] || []).find(g => gameKey(g) === k);
function boxLines(side) { return side && side.box ? E.unpackBox(side.box).filter(r => G.players[r.id]) : null; }
// One number per player for "player of the game"
const gameScore = st => (st.py || 0) / 25 + (st.ptd || 0) * 4 - (st.int || 0) * 2 + ((st.ry || 0) + (st.recy || 0)) / 10 + ((st.rtd || 0) + (st.rectd || 0)) * 6 + (st.sk || 0) * 4 + (st.dint || 0) * 5 + (st.tkl || 0) * .4;
function perfLine(st) {
  const n = v => (v || 0).toLocaleString(), out = [], yds = v => `${n(v)} yd${Math.abs(v || 0) === 1 ? '' : 's'}`;
  if (st.att) out.push(`${st.cmp}/${st.att}, ${yds(st.py)}${st.ptd ? `, ${st.ptd} TD` : ''}${st.int ? `, ${st.int} INT` : ''}`);
  if (st.car && (st.ry || 0) >= 20) out.push(`${st.car} car, ${yds(st.ry)}${st.rtd ? `, ${st.rtd} TD` : ''}`);
  if (st.rec) out.push(`${st.rec} rec, ${yds(st.recy)}${st.rectd ? `, ${st.rectd} TD` : ''}`);
  if (st.sk || st.dint || st.tkl) out.push([st.tkl ? `${st.tkl} tkl` : '', st.sk ? `${st.sk} sack${st.sk !== 1 ? 's' : ''}` : '', st.dint ? `${st.dint} INT` : ''].filter(Boolean).join(', '));
  return out.filter(Boolean).join(' · ');
}
function boxSheet(s, k, side) {
  const g = findGame(s, k);
  if (!g) return;
  UI.boxAt = {s, k};
  const me = g.h === G.user ? 'h' : 'a';
  side = side || (UI.boxSide && UI.boxSide.k === k ? UI.boxSide.v : (g.a === G.user || g.h === G.user ? me : (g.as > g.hs ? 'a' : 'h')));
  UI.boxSide = {k, v: side};
  const A = g.ba || {}, H = g.bh || {}, la = boxLines(g.ba), lh = boxLines(g.bh);
  const when = g.po === 'Super Bowl' ? esc(E.superBowlInfo(+s).name) : g.po ? esc(g.po) : `Week ${g.wk}`;
  const n = v => v == null ? '–' : Math.round(v).toLocaleString();
  const ry = (B, L) => B.ry != null ? B.ry : L ? L.reduce((a, r) => a + (r.st.ry || 0), 0) : null;
  const tot = (B, L) => B.py != null && ry(B, L) != null ? B.py + ry(B, L) : null;
  const cmpRow = (lab, a, h) => `<tr><td class="num">${a}</td><td class="lbl2">${lab}</td><td class="num">${h}</td></tr>`;
  const team = `<table class="tbl boxcmp"><tbody>
    ${cmpRow('Total yards', n(tot(A, la)), n(tot(H, lh)))}
    ${cmpRow('Passing', A.att ? `${A.cmp}/${A.att} · ${n(A.py)}` : n(A.py), H.att ? `${H.cmp}/${H.att} · ${n(H.py)}` : n(H.py))}
    ${cmpRow('Rushing', A.car ? `${A.car} · ${n(ry(A, la))}` : n(ry(A, la)), H.car ? `${H.car} · ${n(ry(H, lh))}` : n(ry(H, lh)))}
    ${cmpRow('Turnovers', n(A.ints), n(H.ints))}
    ${cmpRow('Sacks taken', n(A.sk), n(H.sk))}</tbody></table>`;
  // the scoring plays, in order, and the conditions
  const WX = {snow: 'Snow', rain: 'Rain', wind: 'Wind'};
  const scoring = g.sc && g.sc.length ? `<h4 class="sub">Scoring${g.wx ? ` <span class="tag">${WX[g.wx] || g.wx}</span>` : ''}</h4><div class="scoring">${g.sc.map(([tm, t, txt]) => `<div class="scrow"><span class="small muted num">${esc(tm)}</span>${badge(t, 1)}<span>${esc(txt)}</span></div>`).join('')}</div>` : '';
  const all = [...(la || []).map(r => ({...r, t: g.a})), ...(lh || []).map(r => ({...r, t: g.h}))];
  const win = g.as > g.hs ? g.a : g.h, gs = r => gameScore(r.st) + (r.t === win ? 4 : 0);
  const star = all.slice().sort((x, y) => gs(y) - gs(x))[0];
  const L = side === 'a' ? la : lh, t = side === 'a' ? g.a : g.h;
  const nm = r => `<button class="pname" data-act="player" data-id="${esc(r.id)}">${esc(G.players[r.id].n)}</button> <span class="muted small">${G.players[r.id].pos}</span>`;
  const sect = (title, head, rows) => rows.length ? `<h4 class="sub">${title}</h4><div class="tw"><table class="tbl boxt"><thead><tr><th></th>${head.map(h => `<th class="num">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '';
  const tr = (r, cells) => `<tr><td>${nm(r)}</td>${cells.map(c => `<td class="num">${c}</td>`).join('')}</tr>`;
  const players = L ? [
    sect('Passing', ['C/Att', 'Yds', 'TD', 'INT'], L.filter(r => r.st.att).map(r => tr(r, [`${r.st.cmp || 0}/${r.st.att}`, n(r.st.py), r.st.ptd || 0, r.st.int || 0]))),
    sect('Rushing', ['Car', 'Yds', 'Avg', 'TD'], L.filter(r => r.st.car).sort((x, y) => (y.st.ry || 0) - (x.st.ry || 0)).map(r => tr(r, [r.st.car, n(r.st.ry), ((r.st.ry || 0) / r.st.car).toFixed(1), r.st.rtd || 0]))),
    sect('Receiving', ['Rec', 'Tgt', 'Yds', 'TD'], L.filter(r => r.st.tgt).sort((x, y) => (y.st.recy || 0) - (x.st.recy || 0)).map(r => tr(r, [r.st.rec || 0, r.st.tgt, n(r.st.recy), r.st.rectd || 0]))),
    sect('Defense', ['Tkl', 'Sk', 'INT', 'PD'], L.filter(r => r.st.tkl || r.st.sk || r.st.dint || r.st.pd).sort((x, y) => ((y.st.tkl || 0) + (y.st.sk || 0) * 3 + (y.st.dint || 0) * 4) - ((x.st.tkl || 0) + (x.st.sk || 0) * 3 + (x.st.dint || 0) * 4)).slice(0, 8).map(r => tr(r, [r.st.tkl || 0, r.st.sk || 0, r.st.dint || 0, r.st.pd || 0]))),
    sect('Kicking', ['FG', 'XP', 'Punts'], L.filter(r => r.st.fga || r.st.xp || r.st.punts).map(r => tr(r, [r.st.fga ? `${r.st.fg || 0}/${r.st.fga}` : '–', r.st.xp || '–', r.st.punts || '–']))),
  ].join('') : '<p class="muted small">Player stats are only kept for your own games from past seasons.</p>';
  const aw = g.as > g.hs;
  modal(`<div class="sheeth"><div><div class="kicker">${s} · ${when}${g.ot ? ' · OT' : ''}</div><h3>Box score</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="boxhead"><div class="bt ${aw ? '' : 'l'}">${badge(g.a, 1)}<span>${esc(G.teams[g.a].nick)}</span><b class="num">${g.as}</b></div><span class="muted">at</span><div class="bt ${aw ? 'l' : ''}"><b class="num">${g.hs}</b><span>${esc(G.teams[g.h].nick)}</span>${badge(g.h, 1)}</div></div>
    ${star && gameScore(star.st) > 0 ? `<div class="potg">${face(G.players[star.id], 'sm')}<div><div class="kicker">Player of the game</div><b>${esc(G.players[star.id].n)}</b> <span class="small muted">${G.players[star.id].pos} · ${esc(G.teams[star.t].nick)}</span><div class="small">${perfLine(star.st)}</div></div></div>` : ''}
    ${team}${scoring}
    ${g.pl && g.pl.length ? `<details class="fold" data-fold="pbp" ${foldOpen('pbp')}><summary>Play by play <span class="small muted">${g.pl.length} plays</span></summary><div class="pbplist">${(() => { let lq = 0, lt = null; const DN = ['', '1st', '2nd', '3rd', '4th']; return g.pl.map(([q, c, t, dn, tg, sp, x, k, sa, sh]) => `${q !== lq ? `<div class="cq">${q > 4 ? 'Overtime' : ['', '1st quarter', '2nd quarter', '3rd quarter', '4th quarter'][(lq = q)]}</div>` : ''}${t !== lt ? `<div class="cdhead">${badge((lt = t), 1)}<b>${esc(G.teams[t].nick)} ball</b></div>` : ''}<div class="cplay ${k}"><span class="cpsit">${dn ? `${DN[dn]} & ${tg <= 0 ? 'goal' : tg} · ${esc(sp)}` : ''}<span class="cpclk">${q > 4 ? 'OT' : 'Q' + q} ${esc(c)}</span></span><span class="cptxt">${esc(x)}</span>${k === 'td' || k === 'fg' ? `<span class="num cpsc">${esc(g.a)} ${sa}, ${esc(g.h)} ${sh}</span>` : ''}</div>`).join(''); })()}</div></details>` : ''}
    <div class="seg boxseg"><button class="${side === 'a' ? 'on' : ''}" data-act="boxSide" data-k="a">${esc(G.teams[g.a].nick)}</button><button class="${side === 'h' ? 'on' : ''}" data-act="boxSide" data-k="h">${esc(G.teams[g.h].nick)}</button></div>
    ${players}`, true);
}
// Every game of one week, newest week first
function renderScores() {
  const s = G.phase === 'offseason' ? G.season - 1 : G.season;
  const R = G.results[s] || [];
  if (!R.length) return '<div class="card"><p class="muted">No games played yet this season.</p></div>';
  const weeks = [...new Set(R.map(g => g.po || g.wk))];
  const cur = weeks.includes(UI.scoreWk) ? UI.scoreWk : weeks[weeks.length - 1];
  const games = R.filter(g => (g.po || g.wk) === cur).sort((x, y) => (y.a === G.user || y.h === G.user) - (x.a === G.user || x.h === G.user));
  return `<div class="card"><div class="cardh"><h3>${s} scores</h3><span class="small muted">Tap a game for the box score</span></div>
    <div class="wkchips">${weeks.slice().reverse().map(w => `<button class="chip ${w === cur ? 'on' : ''}" data-act="scoreWk" data-k="${esc(String(w))}">${typeof w === 'number' ? 'Wk ' + w : poShort(w)}</button>`).join('')}</div>
    <div class="scoregrid">${games.map(g => scoreCard(g, '', s)).join('')}</div></div>`;
}

function divStandings(conf) {
  const dv = E.divisions();
  return Object.keys(dv).filter(k => k.startsWith(conf)).sort().map(k => `<div class="card"><h3>${k}</h3><table class="tbl">
    <tr><th>Team</th><th>W-L</th><th>PF</th><th>PA</th><th>OVR</th></tr>
    ${dv[k].map(t => { const r = E.record(t, G.season); return `<tr class="${t === G.user ? 'me' : ''}"><td><div class="row" style="gap:8px">${badge(t, 1)} ${esc(tname(t))}</div></td><td class="num">${r.w}-${r.l}</td><td class="num">${r.pf}</td><td class="num">${r.pa}</td><td class="num ${oc(E.teamRating(t).ovr)}">${E.teamRating(t).ovr}</td></tr>`; }).join('')}
  </table></div>`).join('');
}
function seedList(conf) {
  const s = E.seeds(conf);
  return `<div class="card"><h3>${conf} playoff picture</h3><table class="tbl">${s.map((t, i) => `<tr class="${t === G.user ? 'me' : ''}"><td class="num">${i + 1}</td><td><div class="row" style="gap:8px">${badge(t, 1)} ${esc(tname(t))}</div></td><td class="num">${rec(t)}</td></tr>`).join('')}</table></div>`;
}
function userGames(season) {
  return (G.results[season] || []).filter(g => g.a === G.user || g.h === G.user);
}


function bracket() {
  const P = G.playoffs[G.season];
  const cols = [0, 1, 2, 3].map(i => {
    const games = P.rounds[i] || [];
    return `<div class="col"><div class="kicker">${E.ROUND_NAMES[i]}</div>${games.length ? games.map(g => scoreCard(g, g.conf || '')).join('') : '<div class="small muted">Not played yet</div>'}</div>`;
  });
  return `<div class="bracket">${cols.join('')}</div>`;
}

const BEST_KEY = '21-0-best-v1';
function readBest() { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch (e) { return {}; } }
// Remembers your best rebuild per team on this device. Returns the best before this run.
function recordBest(t, entry) {
  const all = readBest(), prev = all[t] || null;
  if (!prev || entry.score > prev.score || (prev.key === entry.key)) {
    all[t] = entry;
    try { localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch (e) { /* storage unavailable */ }
  }
  return prev && prev.key !== entry.key ? prev : null;
}
const gclass = g => g[0] === 'A' ? 'good' : g[0] === 'B' ? 'gold' : g === '-' ? '' : 'bad';
function gradeColor(g) { return g[0] === 'A' ? 'var(--good)' : g[0] === 'B' ? 'var(--gold)' : g[0] === 'C' ? 'var(--warn)' : g === '-' ? 'var(--muted)' : 'var(--bad)'; }
function deltaPill(a, b, lowerIsBetter, fmt) {
  const d = Math.round((a - b) * 10) / 10;
  if (!d) return '<span class="pill">even</span>';
  const good = lowerIsBetter ? d < 0 : d > 0;
  return `<span class="pill ${good ? 'good' : 'bad'}">${d > 0 ? '+' : ''}${fmt ? fmt(d) : d}</span>`;
}

// the report card comes at the end of 2027 and of every season after it
const needsReport = () => G.season >= 2027 && !(G.season === 2027 ? G.reported : (G.reportedSeasons || {})[G.season]);
// One line that sums up the run, from what happened on the field first and the roster second
function finalHeadline(R, team) {
  const F = Object.keys(G.history).map(Number).filter(y => G.history[y] && G.history[y].finish).sort((a, b) => a - b).slice(-2).map(y => G.history[y].finish);
  const city = team.name.replace(' ' + team.nick, ''), rings = F.filter(f => f.label === 'Won the Super Bowl').length;
  const po = F.filter(f => f.label !== 'Missed playoffs').length, wins = F.reduce((t, f) => t + f.w, 0), games = F.reduce((t, f) => t + f.w + f.l, 0);
  if (F.some(f => f.perfect)) return 'Perfect. You did what nobody has ever done.';
  if (rings >= 2) return `Back-to-back. ${city} has a dynasty.`;
  if (rings) return `You brought a title to ${city}.`;
  if (F.some(f => f.label === 'Lost in the Super Bowl')) return 'One game short of everything.';
  if (F.some(f => f.label === 'Lost in the Conference Championship')) return 'Sixty minutes from the Super Bowl.';
  if (po === 2) return `Two years, two playoff trips for the ${team.nick}.`;
  if (po === 1 && R.delta >= 3) return `The ${team.nick} are on the rise.`;
  if (po === 1) return `You got the ${team.nick} to January.`;
  if (R.then.ovr <= 74 && R.delta >= 5) return `The build is on. The ${team.nick} are ${R.delta} points better.`;
  if (games && wins / games >= .5) return `Winning football, but no playoffs in ${city}.`;
  return R.delta >= 3 ? `Lean years, but the ${team.nick} are better than you found them.` : `A rough ride in ${city}.`;
}
// The run in five numbers worth bragging about
function finalHighlights() {
  const u = G.user, gs = [2026, 2027].flatMap(y => (G.results[y] || []).filter(g => g.a === u || g.h === u).map(g => ({...g, yr: y})));
  if (!gs.length) return '';
  const mine = g => g.h === u ? [g.hs, g.as] : [g.as, g.hs];
  let run = 0, best = 0; for (const g of gs) { const [a, b] = mine(g); run = a > b ? run + 1 : 0; best = Math.max(best, run); }
  const big = gs.slice().sort((x, y) => (mine(y)[0] - mine(y)[1]) - (mine(x)[0] - mine(x)[1]))[0], bm = mine(big);
  const po = gs.filter(g => g.po && mine(g)[0] > mine(g)[1]).length, pf = gs.reduce((t, g) => t + mine(g)[0], 0);
  const opp = g => G.teams[g.h === u ? g.a : g.h].nick;
  const H = [[`${best}`, 'Longest win streak'], [`${bm[0]}-${bm[1]}`, `Biggest win · ${esc(opp(big))}${big.po ? ', ' + esc(big.po) : ''}`], [`${po}`, `Playoff win${po === 1 ? '' : 's'}`], [`${(pf / gs.length).toFixed(1)}`, 'Points a game']];
  return `<div class="fhl">${H.map(([v, l]) => `<div><b class="num">${v}</b><span>${l}</span></div>`).join('')}</div>`;
}
function homeFinal() {
  const h = G.history, team = G.teams[G.user];
  const f26 = h[2026].finish, f27 = h[2027].finish;
  const perfect = f26.perfect || f27.perfect;
  const grades = E.tradeGrades();
  const R = E.rebuildReport();
  const key = `${G.startedAt || ''}|${R.score}|${f26.w}-${f26.l}|${f27.w}-${f27.l}`;
  const prev = recordBest(G.user, {score: R.score, grade: R.grade, rec: `${f27.w}-${f27.l}`, key});
  const beat = prev && R.score > prev.score;
  const headline = finalHeadline(R, team);

  UI.share = [
    `21-0 · ${headline}`,
    `Week 1 2026: ${R.then.ovr} OVR → end of 2027: ${R.now.ovr} OVR (#${R.rank} in the NFL)`,
    `2026: ${f26.w}-${f26.l}, ${f26.label}`,
    `2027: ${f27.w}-${f27.l}, ${f27.label}`,
    perfect ? 'PERFECT SEASON. 21-0.' : '',
    `Run score: ${E.runPoints(2026).total}${G.tryN ? ` (try ${G.tryN})` : ''} · GM grade ${R.grade} · ${R.style.name}`,
    `Report card: ${R.cats.map(c => `${c.label} ${c.g}`).join(' · ')}`,
    'Can you do better?',
  ].filter(Boolean).join('\n');

  const ring = `<div class="gring" style="--p:${R.score};--gc:${gradeColor(R.grade)}"><div><b>${R.grade}</b><span class="num">${R.score}/100</span></div></div>`;
  const tn = (label, a, b, lower, fmt, show) => `<tr><td class="muted">${label}</td><td class="num">${show ? show(b) : b}</td><td class="num"><b>${show ? show(a) : a}</b></td><td>${deltaPill(a, b, lower, fmt)}</td></tr>`;
  const m = v => money(v);

  const lineRows = R.lineup.filter(r => r.pos !== 'P').map(r => {
    const b = r.before, a = r.after;
    const same = b && a && b.id === a.id;
    const diff = a && b ? a.ovr - b.ovr : 0;
    return `<tr class="${same ? '' : 'chg'}"><td><b>${r.slot}</b></td>
      <td>${b ? `${esc(b.n)} <span class="${oc(b.ovr)} num">${b.ovr}</span>` : '<span class="muted">empty</span>'}</td>
      <td>${a ? `${esc(a.n)} <span class="${oc(a.ovr)} num">${a.ovr}</span>` : '<span class="muted">empty</span>'}</td>
      <td>${r.how ? `<span class="pill ${r.how === 'Kept' || r.how === 'Re-signed' ? '' : r.how === 'Fill-in' ? 'bad' : 'gold'}">${r.how}</span>` : ''}</td>
      <td>${a && b ? `<span class="pill ${diff > 0 ? 'good' : diff < 0 ? 'bad' : ''}">${diff > 0 ? '+' : ''}${diff}</span>` : ''}</td></tr>`;
  }).join('');

  const bt = R.bestTrade, sg = R.sign, rk = R.rookies[0];
  const moves = [
    bt ? `<div class="move"><div class="kicker">Best trade · <span class="pill ${gclass(bt.grade)}">${bt.grade}</span></div><div>Got <b>${bt.got.map(esc).join(', ')}</b></div><div class="small muted">for ${bt.gave.map(esc).join(', ')} · ${bt.season} ${esc(bt.when)}, ${esc(tname(bt.partner))}</div></div>`
       : `<div class="move"><div class="kicker">Best trade</div><div class="muted">No trades made.</div></div>`,
    sg ? `<div class="move"><div class="kicker">Best signing</div><div><b>${esc(sg.n)}</b> <span class="small muted">${sg.pos}</span> <span class="${oc(sg.now.ovr)} num">${sg.now.ovr}</span></div><div class="small muted">${sg.yrs} yr at ${money(sg.apy)} per year${sg.from ? ', from the ' + esc(tname(sg.from)) : ''}</div></div>`
       : `<div class="move"><div class="kicker">Best signing</div><div class="muted">No free agents signed.</div></div>`,
    rk ? `<div class="move"><div class="kicker">Best draft pick</div><div><b>${esc(rk.n)}</b> <span class="small muted">${rk.pos}</span> <span class="${oc(rk.ovr)} num">${rk.ovr}</span></div><div class="small muted">Pick #${rk.draft}${R.rookies.length > 1 ? ` · ${R.rookies.length} rookies still on the roster` : ''}</div></div>`
       : `<div class="move"><div class="kicker">Best draft pick</div><div class="muted">No draft picks on the roster.</div></div>`,
  ].join('');

  return `${challengeCard()}<section style="padding:24px 0 14px"><div class="final">
    <div class="fgm"><button class="gmav${GM_PHOTO ? ' photo' : ''}" data-act="gmPhoto" aria-label="${GM_PHOTO ? 'Change your photo' : 'Add your photo'}"${gmPhotoCss()}>${GM_PHOTO ? '' : esc((C.gmName || 'GM').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase())}<span class="gmavcam">${GM_PHOTO ? 'Change' : '+ Photo'}</span></button>
      <div><div class="kicker">General manager</div><b class="fgmname">${esc(C.gmName || 'Your name here')}</b><span class="small muted">${esc(team.name)} · ${esc(R.style.name)}</span>${C.gmName ? '' : '<button class="linkbtn small" data-act="hiredCard">Add your name and photo</button>'}</div></div>
    <div class="kicker">${esc(team.name)} · Week 1 2026 to the end of 2027</div>
    <div class="fhead">
      <div class="fside"><div class="small muted">You inherited</div><div class="fovr num ${oc(R.then.ovr)}">${R.then.ovr}</div><div class="small muted">Team OVR</div></div>
      <div class="farrow" aria-hidden="true">→</div>
      <div class="fside"><div class="small muted">You built</div><div class="fovr num ${oc(R.now.ovr)}">${R.now.ovr}</div><div class="small muted">#${R.rank} of 32</div></div>
      ${ring}
    </div>
    ${(() => { const RP = E.runPoints(2026); return `<div class="runpts"><span class="kicker">Run score</span><b class="num">${RP.total}</b><span class="small muted">${RP.seasons.map(x => `${x.season}: ${x.total}`).join(' · ')}${G.tryN ? ` · try ${G.tryN}` : ''}</span></div>`; })()}
    <h2 style="margin-top:12px">${esc(headline)}</h2>
    <p class="lead" style="margin:6px auto 0">${perfect ? 'Twenty-one games, zero losses. ' : ''}<b style="color:var(--chalk)">${esc(R.style.name)}.</b> ${esc(R.style.line)}</p>
    <div class="row" style="justify-content:center;gap:34px;margin-top:16px">
      ${Object.keys(h).map(Number).filter(y => h[y] && h[y].finish).sort((a, b) => a - b).map(y => `<div class="stat"><b class="num">${h[y].finish.w}-${h[y].finish.l}</b><span>${y} · ${esc(h[y].finish.label)}</span></div>`).join('')}
      <div class="stat"><b class="num">${Object.values(G.goalsHit || {}).reduce((a, b) => a + b, 0)}/6</b><span>Season targets hit</span></div>
    </div>
    ${finalHighlights()}
    ${prev ? `<p class="small" style="margin:14px 0 0;color:${beat ? 'var(--good)' : 'var(--muted)'}">${beat ? `New personal best with the ${esc(team.nick)}. Your old best was ${prev.grade} (${prev.score}).` : `Your best with the ${esc(team.nick)} is still ${prev.grade} (${prev.score}), ${esc(prev.rec)} in 2027.`}</p>` : ''}
    <div class="dare">Can you do better? Run it back from the same Week 1, or dare a friend to beat your score in fewer tries.</div>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn go" data-act="vsShare">Challenge a friend</button><button class="btn" data-act="share" data-k="final">Share my card</button>${G.fired ? '<span class="tag bad">Fired</span>' : `<button class="btn" data-act="keepGoing">Keep going: ${G.season + 1}</button>`}<button class="btn" data-act="runback">Run it back</button><button class="btn ghost" data-act="newgame">New team</button></div>
  </div></section>

  ${[2026, 2027].map(s => E.goalMet(s)).some(Boolean) ? `<div class="grid g2" style="margin-bottom:14px">${[2026, 2027].map(s => { const g = E.goalMet(s); return g ? `<div class="card goalcard"><div class="kicker">${s} front office goal</div><b>${esc(g.goal)}</b><div class="row"><span class="tag ${g.met ? 'good' : 'bad'}">${g.met ? 'Met' : 'Missed'}</span><span class="small muted">${plu(g.wins, 'win')} vs ${g.proj} projected</span></div></div>` : ''; }).join('')}</div>` : ''}
  <h3 class="sech">Report card</h3>
  <div class="grades">${R.cats.map(c => `<div class="gcard"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="kicker" style="color:var(--muted)">${c.label}</span><span class="small muted">${Math.round(c.w * 100)}%</span></div>
    <div class="gl" style="color:${gradeColor(c.g)}">${c.g}</div>
    <div class="gbar"><i style="width:${c.s == null ? 0 : c.s}%;background:${gradeColor(c.g)}"></i></div>
    <div class="small muted" style="margin-top:8px">${esc(c.why)}</div></div>`).join('')}</div>

  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3>Then and now</h3><div class="tw"><table class="tbl"><tr><th></th><th>Week 1, 2026</th><th>End of ${G.season}</th><th>Change</th></tr>
      ${tn('Team OVR', R.now.ovr, R.then.ovr)}
      ${tn('Offense', R.now.off, R.then.off)}
      ${tn('Defense', R.now.def, R.then.def)}
      ${tn('Starter age', R.now.age, R.then.age, true)}
      ${tn('Payroll', R.now.payroll, R.then.payroll, true, m, m)}
      ${tn('Cap space', R.now.space, R.then.space, false, m, m)}
      ${tn('Next-year picks', R.now.picks, R.then.picks)}
    </table></div><p class="small muted">Next-year picks are the rounds 1 to 4 picks you hold for the following draft (2027 at the start, 2028 at the end). You owe ${money(R.now.commit28)} for 2028 against a projected ${money(R.now.proj28)} cap.</p></div>
    <div class="card"><h3>Biggest moves</h3><div class="grid" style="gap:10px">${moves}</div></div>
  </div>

  <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><h3>Starting lineup, before and after</h3><span class="small muted">${R.lineup.filter(r => r.pos !== 'P' && (r.before && r.before.id) !== (r.after && r.after.id)).length} of ${R.lineup.filter(r => r.pos !== 'P').length} starting spots changed</span></div>
    <div class="tw"><table class="lineup"><tr><th>Spot</th><th>Week 1, 2026</th><th>End of ${G.season}</th><th>How</th><th>OVR</th></tr>${lineRows}</table></div></div>

  <div class="grid g2" style="margin-top:14px"><div class="card"><h3>Every trade, graded</h3>${grades.length ? `<div class="tw"><table class="tbl"><tr><th>Grade</th><th>When</th><th>Got</th><th>Gave</th></tr>${grades.map(t => `<tr><td><span class="pill ${gclass(t.grade)}">${t.grade}</span></td><td class="small">${t.season} ${esc(t.when)}<br>${badge(t.partner, 1)}</td><td class="small">${t.got.map(esc).join('<br>')}</td><td class="small muted">${t.gave.map(esc).join('<br>')}</td></tr>`).join('')}</table></div>` : '<p class="muted">No trades. You rode it out.</p>'}<p class="small muted">Grades compare value received vs. sent at the time of the deal.</p></div>
  <div class="card"><h3>Champions</h3><table class="tbl"><tr><td>2026</td><td><div class="row" style="gap:8px">${badge(h[2026].champ, 1)} ${esc(G.teams[h[2026].champ].name)}</div></td></tr><tr><td>2027</td><td><div class="row" style="gap:8px">${badge(h[2027].champ, 1)} ${esc(G.teams[h[2027].champ].name)}</div></td></tr></table>
    <p class="small muted" style="margin-top:12px">How the grade works: Results 35% (2027 weighs more), roster upgrade 25%, trades 15%, future 15% (age, young core, picks), cap health 10%.</p></div></div>`;
}


// ---------- stats: one set of columns per position ----------
const COLS = {
  QB: [['g', 'G'], ['ca', 'C/Att'], ['pct', 'Pct'], ['py', 'Pass yds'], ['ptd', 'Pass TD'], ['int', 'INT'], ['ry', 'Rush yds']],
  RB: [['g', 'G'], ['car', 'Car'], ['ry', 'Rush yds'], ['ypc', 'Avg'], ['rtd', 'Rush TD'], ['rec', 'Rec'], ['recy', 'Rec yds']],
  REC: [['g', 'G'], ['tgt', 'Tgt'], ['rec', 'Rec'], ['recy', 'Yds'], ['avg', 'Avg'], ['rectd', 'TD']],
  OL: [['g', 'G']],
  DEF: [['g', 'G'], ['tkl', 'Tkl'], ['sk', 'Sacks'], ['dint', 'INT'], ['pd', 'PD']],
  K: [['g', 'G'], ['fg', 'FG'], ['xp', 'XP']],
  P: [['g', 'G'], ['punts', 'Punts']],
};
const SCHEMA = {QB: 'QB', RB: 'RB', WR: 'REC', TE: 'REC', OT: 'OL', IOL: 'OL', EDGE: 'DEF', DT: 'DEF', LB: 'DEF', CB: 'DEF', S: 'DEF', K: 'K', P: 'P'};
const GROUPS = [
  ['QB', 'Quarterbacks', ['QB'], 'QB'], ['RB', 'Running backs', ['RB'], 'RB'], ['REC', 'Receivers', ['WR', 'TE'], 'REC'],
  ['OL', 'Offensive line', ['OT', 'IOL'], 'OL'], ['DL', 'Defensive line', ['EDGE', 'DT'], 'DEF'], ['LB', 'Linebackers', ['LB'], 'DEF'],
  ['DB', 'Secondary', ['CB', 'S'], 'DEF'], ['ST', 'Specialists', ['K', 'P'], 'ST'],
];
COLS.ST = [['g', 'G'], ['fg', 'FG'], ['punts', 'Punts']];

// Real stats arrive as text like "17 G, 119 rec, 1,793 yds, 10 TD". Turn that into fields.
function parseReal(str, pos) {
  if (!str) return null;
  const sch = SCHEMA[pos], out = {};
  let hit = false;
  for (const part of String(str).split(', ')) {
    const m = part.match(/^([\d,.]+(?:\/\d+)?)\s+(.+)$/);
    if (!m) continue;
    const raw = m[1], lab = m[2].trim();
    const n = raw.includes('/') ? raw : parseFloat(raw.replace(/,/g, ''));
    const key = {G: 'g', 'pass yds': 'py', 'rush yds': 'ry', 'rec yds': 'recy', yds: 'recy', rec: 'rec', tkl: 'tkl', sk: 'sk', PD: 'pd', FG: 'fg', punts: 'punts',
      TD: sch === 'QB' ? 'ptd' : sch === 'RB' ? 'rtd' : 'rectd', INT: sch === 'QB' ? 'int' : 'dint'}[lab];
    if (key) { out[key] = n; hit = true; }
  }
  return hit ? out : null;
}
function simStats(p, season) {
  const s = (G.stats[season] || {})[p.id];
  if (!s) return null;
  const o = {...s, g: s.gp}, r1 = v => Math.round(v * 10) / 10;
  if (SCHEMA[p.pos] !== 'QB' && SCHEMA[p.pos] !== 'RB') delete o.ry;
  if (s.att) { o.ca = `${s.cmp || 0}/${s.att}`; o.pct = r1((s.cmp || 0) / s.att * 100); }
  if (s.car) o.ypc = r1((s.ry || 0) / s.car);
  if (s.rec) o.avg = r1((s.recy || 0) / s.rec);
  if (s.fga) o.fg = `${s.fg || 0}/${s.fga}`;
  return o;
}
// Every season we have for a player, newest first
function seasonsFor(p) {
  const L = [];
  for (const yr of Object.keys(G.results).map(Number).sort((a, b) => b - a)) if ((G.results[yr] || []).length) L.push({key: 's' + yr, label: yr + ' sim', sim: true, s: simStats(p, yr)});
  L.push({key: 'r26', label: '2026 real', s: parseReal(p.st26, p.pos)});
  L.push({key: 'r25', label: '2025 real', s: p.draft ? null : parseReal(p.st25, p.pos)});
  return L;
}
const fmtStat = v => v == null ? '<span class="muted">–</span>' : typeof v === 'number' ? (Math.round(v * 10) / 10).toLocaleString() : esc(v);
// Short one-season summary for tight spots (free agency, re-sign lists)
function statLine(p) {
  if (p.draft && p.rook) return `Rookie · pick #${p.draft} · ${esc(p.st25)}`;
  const row = seasonsFor(p).find(x => x.s && Object.keys(x.s).some(k => k !== 'g' && k !== 'gp' && x.s[k]));
  if (!row) return '';
  const cols = COLS[SCHEMA[p.pos]];
  return `<b>${row.label}</b> ` + cols.filter(([k]) => row.s[k] != null).map(([k, l]) => `${fmtStat(row.s[k])} ${l}`).join(' · ');
}
const pname = p => `<button class="pname" data-act="player" data-id="${esc(p.id)}">${esc(p.n)}</button>${trendOf(p)}`;


function defaultStatKey() {
  if ((G.results[G.season] || []).length && G.phase !== 'offseason') return 's' + String(G.season).slice(2);
  if (G.phase === 'offseason' || G.season === 2027) return 's26';
  return 'r26';
}

function renderSchedule() {
  const s = G.phase === 'offseason' ? 2026 : G.season;
  const played = userGames(s);
  const games = E.seasonGames(s).filter(([w, a, h]) => a === G.user || h === G.user);
  return `
  <div class="card tw"><table class="tbl"><tr><th>Week</th><th>Opponent</th><th>Result</th></tr>
  ${games.map(([w, a, h]) => { const g = played.find(x => x.wk === w && !x.po); const home = h === G.user, opp = home ? a : h;
    let res = '<span class="muted">-</span>';
    if (g) { const my = home ? g.hs : g.as, op = home ? g.as : g.hs; res = `<button class="boxlink" data-act="box" data-k="${gameKey(g)}" data-s="${s}"><span class="pill ${my > op ? 'good' : 'bad'}">${my > op ? 'W' : 'L'}</span> <span class="num">${my}-${op}${g.ot ? ' OT' : ''}</span> <span class="chev">›</span></button>`; }
    return `<tr><td class="num">${w}</td><td><div class="row" style="gap:8px">${home ? 'vs' : '@'} ${badge(opp, 1)} ${esc(tname(opp))} <span class="muted small">${rec(opp, s)}</span>${(pt => pt ? `<span class="pill gold">${esc(pt.n)}</span>` : '')(E.primeOf(s, w, a, h))}</div></td><td>${res}</td></tr>`; }).join('')}
  ${played.filter(g => g.po).map(g => { const home = g.h === G.user, opp = home ? g.a : g.h, my = home ? g.hs : g.as, op = home ? g.as : g.hs; return `<tr><td>${esc(g.po)}</td><td><div class="row" style="gap:8px">${home ? 'vs' : '@'} ${badge(opp, 1)} ${esc(tname(opp))}</div></td><td><button class="boxlink" data-act="box" data-k="${gameKey(g)}" data-s="${s}"><span class="pill ${my > op ? 'good' : 'bad'}">${my > op ? 'W' : 'L'}</span> <span class="num">${my}-${op}</span> <span class="chev">›</span></button></td></tr>`; }).join('')}
  </table></div>`;
}
function renderLeaders() {
  const s = G.phase === 'offseason' ? 2026 : G.season;
  const st = G.stats[s] || {};
  const cats = [['py', 'Passing yards'], ['ptd', 'Passing TD'], ['ry', 'Rushing yards'], ['recy', 'Receiving yards'], ['rec', 'Receptions'], ['tkl', 'Tackles'], ['sk', 'Sacks'], ['dint', 'Interceptions'], ['rtd', 'Rushing TD']];
  const nameOf = id => G.players[id] ? G.players[id] : null;
  return `
  <div class="grid g3">${cats.map(([k, l]) => { const top = Object.entries(st).filter(([id, v]) => v[k] && nameOf(id)).sort((a, b) => b[1][k] - a[1][k]).slice(0, 8);
    return `<div class="card"><h3>${l}</h3><table class="tbl">${top.map(([id, v]) => { const p = G.players[id]; return `<tr class="${p.tm === G.user ? 'me' : ''}"><td>${badge(p.tm, 1)}</td><td>${esc(p.n)}</td><td class="num" style="text-align:right">${v[k].toLocaleString()}</td></tr>`; }).join('') || '<tr><td class="muted">No games yet.</td></tr>'}</table></div>`; }).join('')}</div>`;
}


// ---------- share cards ----------
// A 1080×1350 card (the 4:5 shape Instagram, X and Threads all show uncropped), drawn from game state.
const SHEETS = {};
function sheetImg(t) {
  if (!SHEETS[t]) SHEETS[t] = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `img/${t}.webp`; });
  return SHEETS[t];
}
async function drawFace(ctx, p, x, y, r, ring) {
  const h = HEADS && HEADS.ix[p.id];
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = (G.teams[p.tm] || {c1: '#22304a'}).c1; ctx.fill(); ctx.clip();
  const im = h ? await sheetImg(h[0]) : null;
  if (im) { const c = h[1] % HEADS.cols, rw = Math.floor(h[1] / HEADS.cols); ctx.drawImage(im, c * 96, rw * 96, 96, 96, x - r, y - r, r * 2, r * 2); }
  else { ctx.fillStyle = '#fff'; ctx.font = `800 ${r * .8}px "Big Shoulders Display", Impact, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(E.initials(p.n), x, y + 2); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = ring || 'rgba(255,255,255,.25)'; ctx.stroke();
}
// ---------- your GM photo: any selfie becomes a grey-backdrop studio headshot ----------
const PHOTO_KEY = '21-0-gmphoto', PH_W = 480, PH_H = 600;
let GM_PHOTO = null; try { GM_PHOTO = localStorage.getItem(PHOTO_KEY) || null; } catch (e) { /* storage unavailable */ }
// the parts of the photo, so the suit can come off and the tie can change color with the team
const PH = {get: k => { try { return localStorage.getItem(PHOTO_KEY + '-' + k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(PHOTO_KEY + '-' + k); else localStorage.setItem(PHOTO_KEY + '-' + k, v); } catch (e) { /* storage full */ } }};
const suitOn = () => PH.get('suit') !== '0';
const tieColor = () => G && G.teams[G.user] ? accentOf(G.teams[G.user]) : '#f3b52f';
async function recomposePhoto(force) {
  const base = PH.get('base'); if (!base) return false;
  const want = (suitOn() ? 'suit' : 'plain') + (suitOn() ? tieColor() : '');
  if (!force && PH.get('look') === want && GM_PHOTO) return false;
  let geo = null; try { geo = JSON.parse(PH.get('geo') || 'null'); } catch (e) { geo = null; }
  const url = await composeHeadshot(base, geo, suitOn(), tieColor(), PH.get('cut') === '1');
  GM_PHOTO = url; try { localStorage.setItem(PHOTO_KEY, url); } catch (e) { /* storage full */ } PH.set('look', want);
  return true;
}
const PHOTO_IMG = {src: null, im: null};
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }
async function gmPhotoImg() { if (!GM_PHOTO) return null; if (PHOTO_IMG.src !== GM_PHOTO) { PHOTO_IMG.src = GM_PHOTO; PHOTO_IMG.im = await loadImg(GM_PHOTO).catch(() => null); } return PHOTO_IMG.im; }
function studioBack(ctx, w, h) {
  const g = ctx.createRadialGradient(w * .5, h * .36, h * .04, w * .5, h * .46, h * .9);
  g.addColorStop(0, '#a3a9b1'); g.addColorStop(.5, '#737a83'); g.addColorStop(1, '#30343a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
// A selfie becomes a studio headshot in the browser: an on-device model cuts the person out onto a grey backdrop.
// If the model cannot load here, the photo is framed and graded with its own background.
let SEG = null;
async function segmenter() {
  if (SEG) return SEG;
  const base = new URL('vendor/mediapipe/', location.href).href;
  const v = await import(base + 'vision_bundle.mjs');
  const files = await v.FilesetResolver.forVisionTasks(base + 'wasm');
  SEG = await v.ImageSegmenter.createFromOptions(files, {baseOptions: {modelAssetPath: base + 'selfie_segmenter.tflite'}, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false});
  return SEG;
}
async function makeHeadshot(file) {
  const img = await createImageBitmap(file, {imageOrientation: 'from-image'});
  const sc = Math.min(1, 900 / Math.max(img.width, img.height)), W = Math.round(img.width * sc), H = Math.round(img.height * sc);
  const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').drawImage(img, 0, 0, W, H);
  // the person: a soft mask from the model, or nothing if it will not load here
  let mask = null;
  try {
    const seg = await Promise.race([segmenter(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 25000))]);
    const r = seg.segment(src), m = r.confidenceMasks && r.confidenceMasks[0];
    if (m) { mask = {a: m.getAsFloat32Array().slice(), w: m.width, h: m.height}; }
    if (r.close) r.close();
  } catch (e) { mask = null; }
  const OW = 640, OH = 800;
  // frame it like a team headshot: the head about a third of the width, its top just under the edge.
  // Without a cut-out, the upper middle of the shot.
  let s, cx, cy;
  const P = mask && headProfile((x, y) => mask.a[y * mask.w + x] > .5, mask.w, mask.h);
  if (P) {
    const fx = W / mask.w, fy = H / mask.h;
    s = Math.max(P.hw * fx / (OW * .42), .25); cx = P.hcx * fx - OW * s / 2; cy = P.top * fy - OH * s * .08;
  } else { mask = null; s = Math.min(W / OW, H / OH) * .9; cx = (W - OW * s) / 2; cy = Math.max(0, (H - OH * s) * .25); }
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const ctx = out.getContext('2d');
  studioBackdrop(ctx, OW, OH);
  // the person, graded: a touch more contrast and warmth, a little less saturation
  const person = document.createElement('canvas'); person.width = OW; person.height = OH;
  const pc = person.getContext('2d');
  pc.filter = 'contrast(1.08) saturate(.94) brightness(1.04)';
  pc.drawImage(src, -cx / s, -cy / s, W / s, H / s); pc.filter = 'none';
  let geo = null;
  if (mask) {
    // the mask, framed the same way and softened at the edge so hair does not look cut out with scissors
    const mc = document.createElement('canvas'); mc.width = mask.w; mc.height = mask.h;
    const id = mc.getContext('2d').createImageData(mask.w, mask.h);
    for (let i = 0; i < mask.a.length; i++) { const v = clampN((mask.a[i] - .25) / .5, 0, 1); id.data[i * 4 + 3] = Math.round(v * 255); }
    mc.getContext('2d').putImageData(id, 0, 0);
    const mo = document.createElement('canvas'); mo.width = OW; mo.height = OH;
    const mx = mo.getContext('2d'); mx.filter = 'blur(2px)';
    mx.drawImage(mc, -cx / s, -cy / s, W / s, H / s);
    pc.globalCompositeOperation = 'destination-in'; pc.drawImage(mo, 0, 0); pc.globalCompositeOperation = 'source-over';
    // a soft shadow behind the shoulders sells the studio
    ctx.save(); ctx.filter = 'blur(18px)'; ctx.globalAlpha = .35; ctx.drawImage(mo, 10, 14); ctx.restore();
    ctx.drawImage(person, 0, 0);
    geo = bodyGeo(mo.getContext('2d').getImageData(0, 0, OW, OH).data, OW, OH);
  } else {
    ctx.drawImage(person, 0, 0);
  }
  return {base: out.toDataURL('image/jpeg', .9), geo, cut: !!mask};
}
// grey-blue, lighter behind the head, with a painted mottle; always the same, so it can be repainted later
function studioBackdrop(ctx, OW, OH) {
  const g = ctx.createRadialGradient(OW * .5, OH * .38, OW * .08, OW * .5, OH * .45, OW * .85);
  g.addColorStop(0, '#a3adb9'); g.addColorStop(.55, '#7d8896'); g.addColorStop(1, '#4b5562');
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
  let rs = 7; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const x = rnd() * OW, y = rnd() * OH, r = 30 + rnd() * 110; const b = ctx.createRadialGradient(x, y, 0, x, y, r); const l = rnd() < .5; b.addColorStop(0, l ? 'rgba(255,255,255,.07)' : 'rgba(20,30,45,.08)'); b.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = b; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
}
// Read a silhouette from the top: the head widens to the ears, then either narrows into the neck and spreads into the
// shoulders, or (a collar, a hood, long hair) jumps straight out to the body. Returns the head and the neck.
function headProfile(on, W, H) {
  const L = [], R = [];
  for (let y = 0; y < H; y++) { let l = -1, r = -1; for (let x = 0; x < W; x++) if (on(x, y)) { if (l < 0) l = x; r = x; } L.push(l); R.push(r); }
  const w = y => L[y] < 0 ? 0 : R[y] - L[y] + 1;
  let top = -1; for (let y = 0; y < H; y++) if (w(y) > W * .03) { top = y; break; }
  if (top < 0) return null;
  let hw = 0, hy = top, narrowing = false, minW = Infinity, ny = -1;
  for (let y = top; y < H; y++) {
    const ww = w(y); if (!ww) continue;
    if (!narrowing) {
      if (hw && y - top > hw * .9 && ww > hw * 1.3) { ny = Math.round(y - hw * .12); minW = hw * .6; break; }   // straight into the body
      if (ww >= hw) { hw = ww; hy = y; } else if (ww < hw * .88 && y - top > hw * .6) { narrowing = true; minW = ww; ny = y; }
    } else { if (ww < minW) { minW = ww; ny = y; } else if (ww > minW * 1.45) break; }
  }
  if (ny < 0) { ny = Math.min(H - 1, Math.round(top + hw * 1.25)); minW = hw * .55; }
  const hcx = L[hy] >= 0 ? (L[hy] + R[hy]) / 2 : W / 2, ncx = L[ny] >= 0 ? (L[ny] + R[ny]) / 2 : hcx;
  return {top, hw, hy, hcx, ny, nw: Math.min(minW, hw * .75), ncx, L, R};
}
// Where the neck and shoulders are in the framed photo, and the body's outline below the neck, which the jacket follows
function bodyGeo(a, W, H) {
  const P = headProfile((x, y) => a[(y * W + x) * 4 + 3] > 128, W, H); if (!P) return null;
  const S = 8, rows = [];
  for (let y = P.ny; y < H; y += S) rows.push(P.L[y] >= 0 ? [P.L[y], P.R[y]] : null);
  return {cx: Math.round(P.ncx), ny: P.ny, nw: Math.max(30, Math.round(P.nw)), hw: P.hw, top: P.top, hy: P.hy, hcx: Math.round(P.hcx), S, rows};
}
// The suit, drawn to fit the neck and head it sits under: shoulders that slope away from the neck, a white collar that
// wraps it, a tie in the team's color and a dark jacket with lapels. Whatever of the old outfit shows past the jacket
// goes back to the studio backdrop.
function drawSuit(ctx, W, H, g, tie, back) {
  const {cx, nw} = g, hw = Math.max(g.hw, nw * 1.5), cy = g.ny + nw * .35;
  const sw = hw * 1.22, sy = cy + hw * .3, vy = cy + nw * 1.95;
  const nL = cx - nw * .58, nR = cx + nw * .58, nY = cy - nw * .2;
  const jacket = new Path2D();
  jacket.moveTo(nL, nY);
  // trapezius: a gentle line down from the neck, a rounded shoulder, then the sleeve straight down
  jacket.bezierCurveTo(nL - (sw - nw * .58) * .3, nY + hw * .06, cx - sw + hw * .2, sy - hw * .07, cx - sw + hw * .06, sy - hw * .02);
  jacket.quadraticCurveTo(cx - sw - hw * .02, sy + hw * .02, cx - sw - hw * .03, sy + hw * .14);
  jacket.lineTo(cx - sw - hw * .08, H + 4);
  jacket.lineTo(cx + sw + hw * .08, H + 4);
  jacket.lineTo(cx + sw + hw * .03, sy + hw * .14);
  jacket.quadraticCurveTo(cx + sw + hw * .02, sy + hw * .02, cx + sw - hw * .06, sy - hw * .02);
  jacket.bezierCurveTo(cx + sw - hw * .2, sy - hw * .07, nR + (sw - nw * .58) * .3, nY + hw * .06, nR, nY);
  jacket.quadraticCurveTo(cx, cy + nw * .3, nL, nY);
  jacket.closePath();
  if (back) {
    // below the neck, outside the jacket and the neck itself: back to backdrop, with a feathered edge
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mc = m.getContext('2d');
    mc.fillStyle = '#fff'; mc.fillRect(0, g.ny, W, H);
    mc.globalCompositeOperation = 'destination-out'; mc.fill(jacket);
    mc.beginPath(); mc.moveTo(cx - nw * .52, g.ny - 2); mc.lineTo(cx + nw * .52, g.ny - 2); mc.lineTo(cx + nw * .58, cy + nw * .3); mc.lineTo(cx - nw * .58, cy + nw * .3); mc.closePath(); mc.fill();
    const f = document.createElement('canvas'); f.width = W; f.height = H; const fc = f.getContext('2d');
    fc.filter = 'blur(3px)'; fc.drawImage(m, 0, 0); fc.filter = 'none';
    fc.globalCompositeOperation = 'source-in'; fc.drawImage(back, 0, 0);
    ctx.drawImage(f, 0, 0);
  }
  // a soft shadow under the jaw so the collar sits under the chin, not on top of the photo
  ctx.save(); ctx.filter = 'blur(8px)'; ctx.fillStyle = 'rgba(10,12,18,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy - nw * .05, nw * .5, nw * .2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  // the shirt: a collar band that wraps the neck, the front down to the V
  const shirt = ctx.createLinearGradient(0, cy - nw * .3, 0, vy); shirt.addColorStop(0, '#f6f8fb'); shirt.addColorStop(1, '#dde2ea');
  ctx.fillStyle = shirt; ctx.beginPath();
  ctx.moveTo(cx - nw * .6, cy - nw * .34); ctx.quadraticCurveTo(cx - nw * .42, cy + nw * .12, cx, cy + nw * .14); ctx.quadraticCurveTo(cx + nw * .42, cy + nw * .12, cx + nw * .6, cy - nw * .34);
  ctx.lineTo(cx + nw * .66, cy + nw * .2); ctx.lineTo(cx + nw * .4, vy); ctx.lineTo(cx - nw * .4, vy); ctx.lineTo(cx - nw * .66, cy + nw * .2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - nw * .6, cy - nw * .34); ctx.quadraticCurveTo(cx - nw * .42, cy + nw * .12, cx, cy + nw * .14); ctx.quadraticCurveTo(cx + nw * .42, cy + nw * .12, cx + nw * .6, cy - nw * .34); ctx.stroke();
  // the tie: a knot, then the blade
  const tg = ctx.createLinearGradient(cx - nw * .2, 0, cx + nw * .2, 0); tg.addColorStop(0, mix(tie, '#000000', .3)); tg.addColorStop(.45, tie); tg.addColorStop(1, mix(tie, '#000000', .4));
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.moveTo(cx - nw * .15, cy + nw * .14); ctx.lineTo(cx + nw * .15, cy + nw * .14); ctx.lineTo(cx + nw * .09, cy + nw * .44); ctx.lineTo(cx - nw * .09, cy + nw * .44); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - nw * .08, cy + nw * .44); ctx.lineTo(cx + nw * .08, cy + nw * .44); ctx.lineTo(cx + nw * .2, vy + nw * .3); ctx.lineTo(cx, vy + nw * .48); ctx.lineTo(cx - nw * .2, vy + nw * .3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.moveTo(cx - nw * .09, cy + nw * .44); ctx.lineTo(cx + nw * .09, cy + nw * .44); ctx.lineTo(cx + nw * .08, cy + nw * .52); ctx.lineTo(cx - nw * .08, cy + nw * .52); ctx.closePath(); ctx.fill();
  // collar points over the knot
  ctx.fillStyle = '#fbfcfd'; ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 1.5;
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + sd * nw * .04, cy + nw * .13); ctx.lineTo(cx + sd * nw * .3, cy + nw * .6); ctx.lineTo(cx + sd * nw * .6, cy + nw * .26); ctx.quadraticCurveTo(cx + sd * nw * .4, cy + nw * .1, cx + sd * nw * .04, cy + nw * .13); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  // the jacket, with the V open at the front
  ctx.save(); ctx.clip(jacket);
  const vcut = new Path2D(); vcut.rect(0, 0, W, H); vcut.moveTo(cx - nw * .52, cy - nw * .5); vcut.lineTo(cx + nw * .52, cy - nw * .5); vcut.lineTo(cx + nw * .52, cy - nw * .05); vcut.lineTo(cx, vy + nw * .2); vcut.lineTo(cx - nw * .52, cy - nw * .05); vcut.closePath();
  ctx.clip(vcut, 'evenodd');
  const jg = ctx.createLinearGradient(0, nY, 0, H); jg.addColorStop(0, '#323b4b'); jg.addColorStop(.3, '#202734'); jg.addColorStop(1, '#12161e');
  ctx.fillStyle = jg; ctx.fillRect(0, 0, W, H);
  // light on the shoulders, shadow down the sides
  for (const sd of [-1, 1]) { const sh = ctx.createRadialGradient(cx + sd * sw * .7, sy - hw * .05, 2, cx + sd * sw * .7, sy, hw * .55); sh.addColorStop(0, 'rgba(255,255,255,.09)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H); }
  const side = ctx.createLinearGradient(cx - sw - hw * .14, 0, cx + sw + hw * .14, 0); side.addColorStop(0, 'rgba(0,0,0,.35)'); side.addColorStop(.18, 'rgba(0,0,0,0)'); side.addColorStop(.82, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,.35)');
  ctx.fillStyle = side; ctx.fillRect(0, 0, W, H);
  // lapels: a lighter band along each edge of the V with a notch, and the roll line
  for (const sd of [-1, 1]) {
    ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.beginPath(); ctx.moveTo(cx + sd * nw * .54, cy - nw * .08); ctx.lineTo(cx + sd * nw * 1.0, cy + nw * .5); ctx.lineTo(cx + sd * nw * .8, cy + nw * .66); ctx.lineTo(cx + sd * nw * .92, cy + nw * .9); ctx.lineTo(cx + sd * nw * .06, vy + nw * .18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + sd * nw * 1.0, cy + nw * .5); ctx.lineTo(cx + sd * nw * .8, cy + nw * .66); ctx.lineTo(cx + sd * nw * .92, cy + nw * .9); ctx.lineTo(cx + sd * nw * .06, vy + nw * .18); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + sd * nw * .52, cy - nw * .05); ctx.lineTo(cx, vy + nw * .2); ctx.stroke();
  }
  ctx.restore();
  // a soft edge, so it is not a sticker
  ctx.save(); ctx.strokeStyle = 'rgba(8,10,14,.5)'; ctx.lineWidth = 3; ctx.filter = 'blur(1.5px)'; ctx.stroke(jacket); ctx.restore();
}
// Put the photo together: the cut-out, the suit if it is on, then the studio light falloff
async function composeHeadshot(base, geo, suit, tie, cut) {
  const im = await loadImg(base), OW = 640, OH = 800;
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const ctx = out.getContext('2d'); ctx.drawImage(im, 0, 0, OW, OH);
  if (suit) { const back = document.createElement('canvas'); back.width = OW; back.height = OH; if (cut) studioBackdrop(back.getContext('2d'), OW, OH);
    drawSuit(ctx, OW, OH, geo || {cx: OW / 2, ny: Math.round(OH * .6), nw: 130, hw: 250, S: 8, rows: []}, tie, cut ? back : null); }
  const v = ctx.createRadialGradient(OW / 2, OH * .42, OW * .35, OW / 2, OH * .5, OW * .85);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(10,14,22,${cut ? .38 : .55})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, OW, OH);
  return out.toDataURL('image/jpeg', .86);
}
// No photo yet: a suited silhouette on the same backdrop, tie in the team colour
function drawGmFigure(ctx, x, y, w, h, tie) {
  ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  studioBack(ctx, w, h);
  const cx = w / 2;
  ctx.fillStyle = '#4b5059'; ctx.fillRect(cx - w * .075, h * .5, w * .15, h * .2);
  ctx.beginPath(); ctx.ellipse(cx, h * .39, w * .165, h * .165, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c2129'; ctx.beginPath(); ctx.moveTo(cx - w * .5, h); ctx.bezierCurveTo(cx - w * .48, h * .78, cx - w * .32, h * .7, cx - w * .13, h * .66); ctx.lineTo(cx + w * .13, h * .66); ctx.bezierCurveTo(cx + w * .32, h * .7, cx + w * .48, h * .78, cx + w * .5, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8ecf1'; ctx.beginPath(); ctx.moveTo(cx - w * .1, h * .66); ctx.lineTo(cx + w * .1, h * .66); ctx.lineTo(cx, h * .93); ctx.closePath(); ctx.fill();
  ctx.fillStyle = tie; ctx.beginPath(); ctx.moveTo(cx - w * .028, h * .675); ctx.lineTo(cx + w * .028, h * .675); ctx.lineTo(cx + w * .045, h * .86); ctx.lineTo(cx, h * .925); ctx.lineTo(cx - w * .045, h * .86); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#12161c';
  ctx.beginPath(); ctx.moveTo(cx - w * .1, h * .66); ctx.lineTo(cx - .005 * w, h * .95); ctx.lineTo(cx - w * .19, h * .8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx + w * .1, h * .66); ctx.lineTo(cx + .005 * w, h * .95); ctx.lineTo(cx + w * .19, h * .8); ctx.closePath(); ctx.fill();
  const v = ctx.createRadialGradient(cx, h * .42, h * .3, cx, h * .46, h * .8); v.addColorStop(0, 'rgba(40,44,50,0)'); v.addColorStop(1, 'rgba(40,44,50,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
async function drawGmPortrait(ctx, x, y, w, h, team, rad) {
  ctx.save(); rrect(ctx, x, y, w, h, rad || 0); ctx.clip();
  const im = await gmPhotoImg();
  if (im) ctx.drawImage(im, x, y, w, h); else drawGmFigure(ctx, x, y, w, h, accentOf(team));
  ctx.restore();
}
function gmPhotoCss() { return GM_PHOTO ? ` style="background-image:url('${GM_PHOTO}')"` : ''; }
// The press release: HIRED, your headshot, your name, the team you now run
async function hiredCard(size) {
  const [W, H] = CARD_SIZES[size] || CARD_SIZES.post, story = H > 1500, t = G.user, team = DATA.teams[t];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  try { await document.fonts.load(`900 100px ${FD}`); await document.fonts.load(`600 30px ${FB}`); await document.fonts.load(`700 30px ${FB}`); } catch (e) { /* fonts optional */ }
  cardBase(ctx, W, H, team, '');
  const acc = accentOf(team), top = story ? 150 : 40, yr = G.season;
  header(ctx, W, top, `${yr} SEASON`);
  txt(ctx, 'HIRED', 58, top + (story ? 310 : 260), `900 ${story ? 260 : 220}px ${FD}`, '#ffffff');
  ctx.fillStyle = acc; ctx.fillRect(64, top + (story ? 336 : 282), story ? 330 : 280, 12);
  txt(ctx, 'GENERAL MANAGER', 64, top + (story ? 410 : 346), `800 ${story ? 58 : 48}px ${FD}`, accentText(team));
  const py = top + (story ? 450 : 376), pw = story ? 600 : 500, ph = Math.round(pw * 1.25);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; rrect(ctx, 64, py, pw, ph, 26); ctx.fillStyle = '#30343a'; ctx.fill(); ctx.restore();
  await drawGmPortrait(ctx, 64, py, pw, ph, team, 26);
  rrect(ctx, 64, py, pw, ph, 26); ctx.lineWidth = 6; ctx.strokeStyle = hexA(acc, .95); ctx.stroke();
  const rx = 64 + pw + 44, rw = W - 64 - rx, b = Math.min(rw, story ? 230 : 200);
  rrect(ctx, rx, py + 10, b, b, 34); ctx.fillStyle = team.c1; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = lum(team.c2) > .02 ? team.c2 : acc; ctx.stroke();
  txt(ctx, t, rx + b / 2, py + 10 + b / 2 + b * .17, fitFont(ctx, t, 900, Math.round(b * .48), b - 30), onTeam(team), 'center');
  const city = team.name.replace(new RegExp('\\s*' + team.nick + '$'), '').toUpperCase(), nick = team.nick.toUpperCase();
  let y = py + b + (story ? 90 : 76);
  txt(ctx, city, rx, y, fitFont(ctx, city, 700, story ? 44 : 38, rw, FB), '#c9d2e2'); y += story ? 92 : 78;
  txt(ctx, nick, rx, y, fitFont(ctx, nick, 900, story ? 104 : 88, rw), '#ffffff'); y += story ? 80 : 66;
  const ovr = E.teamRating(t).ovr, rank = G.startRank || (E.teamList().filter(x => E.teamRating(x).ovr > ovr).length + 1);
  const goal = [[4, 'WIN IT ALL'], [10, 'DEEP RUN'], [18, 'PLAYOFFS'], [25, 'WINNING RECORD'], [32, 'SHOW PROGRESS']].find(g => rank <= g[0])[1];
  [[`#${rank}`, 'ROSTER RANK'], [goal, 'OWNER EXPECTS']].forEach(([v, l]) => {
    const h = story ? 128 : 108; tile(ctx, rx, y, rw, h);
    txt(ctx, l, rx + 22, y + 36, `700 ${story ? 22 : 19}px ${FB}`, '#8f9cb4');
    txt(ctx, v, rx + 20, y + h - 22, fitFont(ctx, v, 900, story ? 58 : 48, rw - 40), '#ffffff'); y += h + 16;
  });
  const nm = (C.gmName || 'New GM').toUpperCase();
  txt(ctx, nm, 64, py + ph + (story ? 140 : 108), fitFont(ctx, nm, 900, story ? 132 : 104, W - 128), '#ffffff');
  footer(ctx, W, H, 'CAN I GO 21-0?', story);
  const caption = `${C.gmName ? C.gmName + ' is' : 'I am'} the new GM of the ${team.name}. Can I go 21-0? ${SITE_URL}`;
  return {cv, caption, file: `21-0-hired-${t}-${size || 'post'}.png`};
}
function hiredSheet(guide) {
  UI.hiredGuide = guide;
  const team = DATA.teams[G.user];
  modal(`<div class="sheeth"><div><div class="kicker">Official</div><h3>You're the ${esc(team.nick)} GM</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="hired"><img id="hiredImg" class="sharepreview post" alt="Your hiring card"><div class="hiredside">
      <label class="namefield"><span class="small muted">Your name</span><input id="gmNameH" maxlength="40" placeholder="Your name" value="${esc(C.gmName)}" autocomplete="name"></label>
      ${deskPhoto() ? `<div class="photodrop" data-act="gmPhoto" role="button" tabindex="0"><b>${GM_PHOTO ? 'Change your photo' : 'Add your photo'}</b><span class="small muted">Drop a selfie here, paste one (Ctrl/⌘ V) or click to choose a file</span></div>
      <div class="row">${camOk() ? '<button class="btn go" data-act="gmCam">Use webcam</button>' : ''}<button class="btn" data-act="gmPhoto">Choose a file</button></div>` : `<button class="btn" data-act="gmPhoto">${GM_PHOTO ? 'Change photo' : 'Add your photo'}</button>`}${PH.get('base') ? `<label class="suitsw"><input type="checkbox" data-act="gmSuit" ${suitOn() ? 'checked' : ''}> Suit and tie</label>` : ''}${GM_PHOTO ? ' <button class="btn sm" data-act="gmPhotoClear">Remove photo</button>' : ''}
      <p class="small muted" id="photoStatus">Any selfie works: face the camera, head and shoulders. It becomes a suit-and-tie studio headshot and stays on this device.</p>
    </div></div>
    <div class="row end"><button class="btn" data-act="share" data-k="hired">Share card</button><button class="btn go" data-act="hiredGo">Start the job</button></div>`, true);
  drawHiredPreview();
}
async function drawHiredPreview() {
  const img = $('#hiredImg'); if (!img || !G) return;
  try { await recomposePhoto(); } catch (e) { console.error(e); }
  try { const r = await hiredCard('post'); const i2 = $('#hiredImg'); if (i2) i2.src = r.cv.toDataURL('image/jpeg', .9); } catch (e) { console.error(e); }
}
// on a computer: drop, paste or the webcam; on a phone the file picker already offers the camera
const deskPhoto = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const camOk = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && deskPhoto();
let CAM = null;
function camStop() { if (CAM) { CAM.getTracks().forEach(t => t.stop()); CAM = null; } }
async function camSheet() {
  UI.camBack = !!$('#hiredImg');
  modal(`<div class="sheeth"><div><div class="kicker">Webcam</div><h3>Take your headshot</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="camwrap"><video id="camV" autoplay playsinline muted></video><div class="camguide" aria-hidden="true"></div><div id="camCount" class="camcount"></div><p id="camMsg" class="cammsg">Starting the camera…</p></div>
    <p class="small muted">Head and shoulders inside the oval, light in front of you. It turns into a studio headshot.</p>
    <div class="row end"><button class="btn" data-act="camClose">Cancel</button><button class="btn go" data-act="camSnap" id="camBtn" disabled>Take photo</button></div>`, true);
  try {
    CAM = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 1280}, height: {ideal: 960}}, audio: false});
    const v = $('#camV'); if (!v) { camStop(); return; }
    v.srcObject = CAM; await v.play().catch(() => {});
    const m = $('#camMsg'); if (m) m.remove(); const b = $('#camBtn'); if (b) b.disabled = false;
  } catch (e) { camStop(); const m = $('#camMsg'); if (m) m.textContent = 'The browser did not allow the camera. Choose a file instead.'; }
}
async function camSnap() {
  const v = $('#camV'), b = $('#camBtn'); if (!v || !v.videoWidth || UI.camBusy) return;
  UI.camBusy = true; if (b) b.disabled = true;
  const c = $('#camCount');
  for (const n of [3, 2, 1]) { if (c) { c.textContent = n; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } await new Promise(r => setTimeout(r, 750)); if (!$('#camV')) { UI.camBusy = false; return; } }
  const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0);
  if (c) c.textContent = ''; const fl = document.createElement('div'); fl.className = 'camflash'; v.parentNode.appendChild(fl);
  camStop(); UI.camBusy = false;
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
  if (UI.camBack) hiredSheet(UI.hiredGuide); else closeModal();
  pickGmPhoto(new File([blob], 'webcam.jpg', {type: 'image/jpeg'}));
}
async function pickGmPhoto(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) { toast('That is not a photo.'); return; }
  try {
    const box = $('#photoStatus'); if (box) box.textContent = 'Setting up the studio…';
    const r = await makeHeadshot(file);
    PH.set('base', r.base); PH.set('geo', r.geo ? JSON.stringify(r.geo) : null); PH.set('cut', r.cut ? '1' : '0'); PH.set('look', null);
    if (!PH.get('base')) toast('Photo is set for now, but this browser would not save it.');
    const url = await composeHeadshot(r.base, r.geo, suitOn(), tieColor(), r.cut);
    GM_PHOTO = url; try { localStorage.setItem(PHOTO_KEY, url); } catch (e) { /* storage full */ } PH.set('look', (suitOn() ? 'suit' : 'plain') + (suitOn() ? tieColor() : ''));
    toast(r.cut ? 'Headshot ready.' : 'Headshot ready. The background stayed: this browser could not run the cut-out.');
  } catch (e) { console.error(e); toast('Could not read that photo. Try another one.'); return; }
  if ($('#hiredImg')) hiredSheet(UI.hiredGuide); else render();
}
// ---------- card toolkit: two social sizes, team colors, one flowing layout ----------
const CARD_SIZES = {post: [1080, 1350, 'Post · 4:5'], story: [1080, 1920, 'Story · 9:16']};
const FD = '"Big Shoulders Display", Impact, sans-serif', FB = '"Barlow", sans-serif';
const CARD_URL = '21-0-rust.vercel.app';
const SITE_URL = 'https://' + CARD_URL;
// Instagram, TikTok, Facebook and Snapchat open links in their own browser, which cannot download files
const IN_APP = /Instagram|FBAN|FBAV|TikTok|musical_ly|Bytedance|Snapchat|Line\//i.test(navigator.userAgent || '');
const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({files: [new File([''], 'x.png', {type: 'image/png'})]})); } catch (e) { return false; } };
function rgbOf(hex) { const n = parseInt(String(hex).replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function hexA(hex, a) { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${a})`; }
function lum(hex) { return rgbOf(hex).map(v => { v /= 255; return v <= .04 ? v / 12.9 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); }
function mix(a, b, t) { const A = rgbOf(a), B = rgbOf(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
// The color that reads on a dark card: the primary if it is bright enough, else the secondary, else a lifted primary
function accentOf(t) {
  if (lum(t.c1) >= .045) return t.c1;
  if (lum(t.c2) >= .045) return t.c2;
  return mix(t.c1, '#ffffff', .4);
}
// The same for small words, which need more: the first team color bright enough to read, else the accent turned up until it is
function accentText(t) {
  let c = [t.c1, t.c2].find(x => lum(x) >= .2) || accentOf(t);
  for (let i = 0; i < 40 && lum(c) < .2; i++) { const v = rgbOf(c); c = Math.max(...v) < 250 ? '#' + v.map(x => Math.min(255, Math.ceil(x * 1.06)).toString(16).padStart(2, '0')).join('') : mix(c, '#ffffff', .1); }
  return c;
}
// Letters on a team's own color: white, or dark on a light one
function onTeam(t) { return lum(t.c1) > .4 ? '#14100a' : '#ffffff'; }
// A panel in a team's color, with white and gold on it: a light one is taken down first
function panelOf(t) { return lum(t.c1) > .4 ? mix(t.c1, '#000000', .45) : t.c1; }
function onLight(t) { return onTeam(t) === '#ffffff' ? '' : `;color:${onTeam(t)};text-shadow:none`; }
function txt(ctx, s, x, y, font, color, align) { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); }
function fitFont(ctx, s, weight, max, maxW, fam) { let size = max; do { ctx.font = `${weight} ${size}px ${fam || FD}`; size -= 4; } while (ctx.measureText(s).width > maxW && size > 20); return ctx.font; }
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function tile(ctx, x, y, w, h, edge) {
  rrect(ctx, x, y, w, h, 22); ctx.fillStyle = 'rgba(255,255,255,.055)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = edge || 'rgba(255,255,255,.1)'; ctx.stroke();
}
function logo(ctx, x, y, size) {
  ctx.font = `900 ${size}px ${FD}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const a = ctx.measureText('21').width, b = ctx.measureText('-').width;
  ctx.fillStyle = '#f3b52f'; ctx.fillText('21', x, y); ctx.fillStyle = '#eef2f8'; ctx.fillText('-', x + a, y); ctx.fillStyle = '#f3b52f'; ctx.fillText('0', x + a + b, y);
  return a + b + ctx.measureText('0').width;
}
// Dark field tinted with the team, a diagonal color slash, a giant ghost number and yard lines
function cardBase(ctx, W, H, team, ghost) {
  const c1 = team.c1, acc = accentOf(team);
  const g = ctx.createLinearGradient(0, 0, W * .3, H); g.addColorStop(0, mix(c1, '#060a12', .55)); g.addColorStop(.55, '#070b14'); g.addColorStop(1, '#03050a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 2;
  for (let y = 0; y < H; y += 96) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.restore();
  // the slash
  ctx.save(); ctx.translate(W * .78, H * .02); ctx.rotate(-.42);
  const sg = ctx.createLinearGradient(-200, 0, 260, 0); sg.addColorStop(0, hexA(acc, 0)); sg.addColorStop(.5, hexA(acc, .55)); sg.addColorStop(1, hexA(acc, .15));
  ctx.fillStyle = sg; ctx.fillRect(-200, -H, 300, H * 2.4);
  ctx.fillStyle = hexA(lum(team.c2) > .02 ? team.c2 : '#f3b52f', .7); ctx.fillRect(130, -H, 26, H * 2.4);
  ctx.restore();
  // ghost number
  if (ghost) { ctx.save(); ctx.font = `900 ${Math.round(W * .62)}px ${FD}`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.strokeText(ghost, W + 30, H * .62); ctx.restore(); }
  const vg = ctx.createRadialGradient(W / 2, H * .45, H * .3, W / 2, H * .45, H * .85); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
// Stack blocks top to bottom and share the spare room between them
async function flow(ctx, H, top, bottom, blocks) {
  const room = H - top - bottom, need = B => B.reduce((s, b) => s + b.h, 0) + (B.length - 1) * 12;
  while (need(blocks) > room && blocks.some(b => b.opt)) { const drop = blocks.filter(b => b.opt).sort((a, b) => b.opt - a.opt)[0]; blocks = blocks.filter(b => b !== drop); }
  const used = blocks.reduce((s, b) => s + b.h, 0), gap = Math.min(60, Math.max(8, (room - used) / Math.max(1, blocks.length - 1)));
  let y = top + Math.max(0, (room - used - gap * (blocks.length - 1)) / 2);
  for (const b of blocks) { await b.draw(y); y += b.h + gap; }
}
// Gold band: the challenge on the left, the game and its link on the right. On a story it sits above the reply bar.
const FOOT = {post: [150, 0], story: [140, 130]};
function footer(ctx, W, H, line, story) {
  const [h, lift] = FOOT[story ? 'story' : 'post'], y = H - h - lift;
  ctx.fillStyle = '#f3b52f'; ctx.fillRect(0, y, W, h + lift);
  ctx.fillStyle = 'rgba(27,18,3,.9)'; ctx.fillRect(0, y, W, 6);
  txt(ctx, line, 64, y + h / 2 + 28, fitFont(ctx, line, 900, 84, W - 128 - 290), '#1b1203');
  txt(ctx, 'RUN THE FRONT OFFICE', W - 64, y + h / 2 - 6, `800 30px ${FD}`, '#1b1203', 'right');
  txt(ctx, CARD_URL, W - 64, y + h / 2 + 30, `600 24px ${FB}`, 'rgba(27,18,3,.75)', 'right');
}
const cardBottom = story => FOOT[story ? 'story' : 'post'][0] + FOOT[story ? 'story' : 'post'][1] + 24;
function header(ctx, W, y, right) {
  logo(ctx, 64, y + 58, 66);
  if (right) txt(ctx, right, W - 64, y + 52, '700 26px ' + FB, '#c9d2e2', 'right');
}
const gradeCol = g => g[0] === 'A' ? '#3fc07f' : g[0] === 'B' ? '#f3b52f' : g[0] === 'C' ? '#e8a33c' : '#ef5b51';
function shortFinish(f) {
  if (f.perfect) return ['PERFECT SEASON', '#f3b52f'];
  if (f.label === 'Won the Super Bowl') return ['SUPER BOWL CHAMPS', '#f3b52f'];
  if (f.label === 'Missed playoffs') return ['MISSED PLAYOFFS', '#8f9cb4'];
  return [f.label.replace('Lost in the ', 'LOST IN ').toUpperCase(), '#c9d2e2'];
}
function cardSeasons() {
  const S = Object.keys(G.history || {}).map(Number).filter(y => G.history[y] && G.history[y].finish).sort().map(y => ({yr: y, f: G.history[y].finish}));
  if (!S.find(s => s.yr === G.season) && G.playoffs[G.season] && G.playoffs[G.season].champ) S.push({yr: G.season, f: E.userFinish(G.season)});
  return S;
}
// The best season: a ring beats everything, then wins
function bestSeason(S) { return S.slice().sort((a, b) => (b.f.label === 'Won the Super Bowl') - (a.f.label === 'Won the Super Bowl') || b.f.w - a.f.w || b.yr - a.yr)[0]; }
function keyMoves(R) {
  const M = [];
  const grades = (G.trades || []).filter(t => t.got && t.got.length).map(t => ({t, k: ((t.getIds || []).some(id => G.players[id]) ? 100 : 0) + t.vGet})).sort((a, b) => b.k - a.k);
  for (const {t} of grades.slice(0, 2)) M.push(['TRADED FOR', t.got.slice(0, 2).join(' + ') + (t.got.length > 2 ? ` +${t.got.length - 2}` : ''), `from ${G.teams[t.partner].nick}`]);
  if (R && R.sign) M.push(['SIGNED', R.sign.now.n, `${R.sign.now.pos} · ${R.sign.now.ovr} OVR`]);
  if (R && R.rookies && R.rookies[0]) M.push(['DRAFTED', R.rookies[0].n, `${R.rookies[0].pos} · ${R.rookies[0].ovr} OVR`]);
  return M;
}

async function rebuildCard(size) {
  const [W, H] = CARD_SIZES[size] || CARD_SIZES.post, story = size === 'story';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  try { await document.fonts.load(`900 100px ${FD}`); await document.fonts.load(`600 30px ${FB}`); await document.fonts.load(`700 30px ${FB}`); } catch (e) { /* fonts optional */ }
  const team = G.teams[G.user], acc = accentOf(team), word = accentText(team), R = E.cached(E.rebuildReport)();
  const S = cardSeasons(), best = bestSeason(S), perfect = S.some(s => s.f.perfect);
  const rings = S.filter(s => s.f.label === 'Won the Super Bowl').length;
  const yrs = S.length ? (S.length > 1 ? `${S[0].yr}–${S[S.length - 1].yr}` : String(S[0].yr)) : '';
  cardBase(ctx, W, H, team, best ? `${best.f.w}-${best.f.l}` : '');
  const name = team.name.toUpperCase(), d = E.depth(G.user);
  const starters = E.POS_ORDER.filter(p => p !== 'K' && p !== 'P').flatMap(pos => d[pos].slice(0, E.STARTERS[pos]));
  const core = starters.sort((a, b) => (b.how ? 3 : 0) + b.ovr - ((a.how ? 3 : 0) + a.ovr)).slice(0, 4);
  const moves = keyMoves(R).slice(0, story ? 3 : 1);
  const PW = story ? 230 : 184;   // your headshot, top right of the title
  const blocks = [
    {h: 70, draw: y => header(ctx, W, y, [C.gmName ? 'GM ' + C.gmName.toUpperCase() : '', yrs].filter(Boolean).join(' · '))},
    {h: story ? 230 : 200, draw: async y => {
      const verb = perfect ? 'I WENT 21-0 WITH THE' : rings ? 'I WON IT ALL WITH THE' : R.delta >= 4 ? 'I REBUILT THE' : 'I RAN THE';
      txt(ctx, verb, 64, y + (story ? 40 : 26), `800 ${story ? 44 : 38}px ${FD}`, word);
      txt(ctx, name, 60, y + (story ? 166 : 144), fitFont(ctx, name, 900, story ? 150 : 128, W - 124 - PW - 24), '#ffffff');
      ctx.fillStyle = acc; ctx.fillRect(64, y + (story ? 192 : 168), 200, 12); ctx.fillStyle = lum(team.c2) > .02 ? team.c2 : '#f3b52f'; ctx.fillRect(264, y + (story ? 192 : 168), 100, 12);
      const px = W - 64 - PW, py = y - 6;
      await drawGmPortrait(ctx, px, py, PW, PW, team, 26);
      ctx.lineWidth = 4; rrect(ctx, px, py, PW, PW, 26); ctx.strokeStyle = acc; ctx.stroke();
      if (C.gmName) { const gn = 'GM ' + C.gmName.toUpperCase(); rrect(ctx, px + 12, py + PW - 44, PW - 24, 34, 17); ctx.fillStyle = 'rgba(7,12,22,.85)'; ctx.fill(); txt(ctx, gn, px + PW / 2, py + PW - 20, fitFont(ctx, gn, 800, 22, PW - 44), '#ffffff', 'center'); }
    }},
    best && {h: story ? 260 : 214, draw: y => {
      const big = `${best.f.w}-${best.f.l}`, [lab, col] = shortFinish(best.f);
      txt(ctx, big, 56, y + (story ? 244 : 200), `900 ${story ? 300 : 246}px ${FD}`, perfect ? '#f3b52f' : '#ffffff');
      const bw = ctx.measureText(big).width, x = 56 + bw + 36, mw = W - 64 - x;
      txt(ctx, String(best.yr), x, y + (story ? 110 : 92), `800 ${story ? 56 : 46}px ${FD}`, '#8f9cb4');
      const lines = lab.split(' '), half = Math.ceil(lines.length / 2);
      const l1 = lines.slice(0, half).join(' '), l2 = lines.slice(half).join(' ');
      txt(ctx, l1, x, y + (story ? 178 : 148), fitFont(ctx, l1, 900, story ? 70 : 58, mw), col);
      if (l2) txt(ctx, l2, x, y + (story ? 244 : 200), fitFont(ctx, l2, 900, story ? 70 : 58, mw), col);
      if (rings > 1) txt(ctx, `${rings} RINGS`, x, y + (story ? 40 : 34), `800 ${story ? 34 : 28}px ${FD}`, '#f3b52f');
    }},
    {h: story ? 170 : 136, draw: y => {
      const h = story ? 170 : 136, gw = 28, w = (W - 128 - gw * 2) / 3;
      const T = [['TEAM OVR', `${R.then.ovr}→${R.now.ovr}`, R.now.ovr >= 90 ? '#f3b52f' : '#ffffff'], ['GRADE', R.grade, gradeCol(R.grade)], ['GM STYLE', R.style.name.toUpperCase(), '#ffffff']];
      T.forEach(([l, v, c], i) => {
        const x = 64 + i * (w + gw); tile(ctx, x, y, w, h, i === 1 ? hexA(gradeCol(R.grade), .6) : null);
        txt(ctx, l, x + 26, y + (story ? 44 : 38), `700 ${story ? 26 : 22}px ${FB}`, '#8f9cb4');
        txt(ctx, v, x + 24, y + h - (story ? 30 : 22), fitFont(ctx, v, 900, story ? 96 : 70, w - 48), c);
        if (i === 1) txt(ctx, `${R.score}/100`, x + w - 24, y + h - (story ? 34 : 26), `700 ${story ? 30 : 26}px ${FB}`, '#c9d2e2', 'right');
      });
    }},
    S.length > 1 && {h: story ? 140 : 112, opt: 1, draw: y => {
      const L = S.slice(-4), gw = 18, w = (W - 128 - gw * (L.length - 1)) / L.length, h = story ? 140 : 112;
      L.forEach((s, i) => {
        const x = 64 + i * (w + gw), [lab, col] = shortFinish(s.f), champ = s.f.label === 'Won the Super Bowl';
        rrect(ctx, x, y, w, h, 18); ctx.fillStyle = champ ? 'rgba(243,181,47,.14)' : 'rgba(255,255,255,.04)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = champ ? 'rgba(243,181,47,.7)' : 'rgba(255,255,255,.08)'; ctx.stroke();
        txt(ctx, String(s.yr), x + 20, y + (story ? 36 : 32), `800 ${story ? 28 : 24}px ${FD}`, '#8f9cb4');
        txt(ctx, `${s.f.w}-${s.f.l}`, x + 20, y + (story ? 98 : 80), `900 ${story ? 58 : 46}px ${FD}`, '#ffffff');
        txt(ctx, lab, x + 20, y + h - 14, fitFont(ctx, lab, 700, story ? 22 : 19, w - 40, FB), col);
      });
    }},
    moves.length && {h: (story ? 46 : 0) + moves.length * (story ? 80 : 66) - 10, opt: 2, draw: y => {
      let yy = y;
      if (story) { txt(ctx, 'KEY MOVES', 64, yy + 32, `800 36px ${FD}`, word); yy += 46; }
      moves.forEach(([k, v, sub]) => {
        const h = story ? 70 : 56; tile(ctx, 64, yy, W - 128, h);
        txt(ctx, k, 92, yy + h / 2 + 10, `800 ${story ? 30 : 26}px ${FD}`, word);
        const kx = 92 + (story ? 200 : 176);
        txt(ctx, v, kx, yy + h / 2 + 12, fitFont(ctx, v, 800, story ? 40 : 34, W - 128 - (kx - 64) - 260), '#ffffff');
        txt(ctx, sub, W - 92, yy + h / 2 + 9, `600 ${story ? 26 : 22}px ${FB}`, '#8f9cb4', 'right');
        yy += h + 10;
      });
    }},
    core.length && {h: story ? 50 + 152 + 92 : 50 + 116 + 78, draw: async y => {
      const r = story ? 76 : 58, cw = (W - 128) / 4;
      txt(ctx, 'THE CORE', 64, y + 30, `800 ${story ? 36 : 30}px ${FD}`, word);
      for (let i = 0; i < core.length; i++) {
        const p = core[i], x = 64 + cw * i + cw / 2, cy = y + 50 + r;
        await drawFace(ctx, p, x, cy, r, p.how ? '#f3b52f' : 'rgba(255,255,255,.3)');
        rrect(ctx, x - 34, cy + r - 24, 68, 36, 18); ctx.fillStyle = p.ovr >= 90 ? '#f3b52f' : '#eef2f8'; ctx.fill();
        txt(ctx, String(p.ovr), x, cy + r + 4, `900 28px ${FD}`, '#0b1424', 'center');
        const ln = lastName(p.n).toUpperCase();
        txt(ctx, ln, x, cy + r + (story ? 54 : 46), fitFont(ctx, ln, 800, story ? 36 : 30, cw - 16), '#ffffff', 'center');
        txt(ctx, p.pos + (p.how ? ' · ' + p.how.toUpperCase() : ''), x, cy + r + (story ? 88 : 76), `700 ${story ? 24 : 20}px ${FB}`, p.how ? '#f3b52f' : '#8f9cb4', 'center');
      }
    }},
  ].filter(Boolean);
  await flow(ctx, H, story ? 130 : 50, cardBottom(story), blocks);
  footer(ctx, W, H, perfect ? 'PERFECT. 21-0.' : 'CAN YOU DO BETTER?', story);
  const f26 = G.history[2026] && G.history[2026].finish, f27 = G.history[2027] && G.history[2027].finish;
  const recs = S.map(s => `${s.f.w}-${s.f.l}`).join(', then ');
  const caption = `I rebuilt the ${team.name} in 21-0: ${R.then.ovr} → ${R.now.ovr} OVR, ${recs || (f26 && f27 ? `${f26.w}-${f26.l} then ${f27.w}-${f27.l}` : '')}${rings ? ` with ${rings > 1 ? rings + ' rings' : 'a ring'}` : ''}. Rebuild grade ${R.grade}. Can you do better? ${SITE_URL}`;
  return {cv, caption, file: `21-0-${G.user}-rebuild-${size || 'post'}.png`};
}
async function resumeCard(size) {
  const [W, H] = CARD_SIZES[size] || CARD_SIZES.post, story = size === 'story';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  try { await document.fonts.load(`900 100px ${FD}`); await document.fonts.load(`600 30px ${FB}`); await document.fonts.load(`700 30px ${FB}`); } catch (e) { /* fonts optional */ }
  const T = careerTotals();
  const fav = Object.entries(T.teams).sort((a, b) => (b[1].titles || 0) - (a[1].titles || 0) || (b[1].w || 0) - (a[1].w || 0))[0];
  const team = fav ? DATA.teams[fav[0]] : {c1: '#f3b52f', c2: '#0b1424'};
  cardBase(ctx, W, H, team, String(T.titles.length));
  const nm = (C.gmName || 'Anonymous GM').toUpperCase();
  const pctS = T.w + T.l ? (T.w / (T.w + T.l)).toFixed(3).replace(/^0/, '') : '.000';
  const rings = T.titles.slice(0, story ? 6 : 3);
  const unlocked = T.ach.filter(a => a[2]).map(a => a[0]);
  const runs = T.runs.filter(r => r.seasons && Object.keys(r.seasons).length).slice(0, story ? 5 : 3);
  const blocks = [
    {h: 80, draw: y => header(ctx, W, y, 'GM RÉSUMÉ')},
    {h: story ? 220 : 180, draw: async y => {
      const ph = story ? 220 : 180, pw = Math.round(ph * .8), px = W - 64 - pw;
      await drawGmPortrait(ctx, px, y, pw, ph, team, 18); rrect(ctx, px, y, pw, ph, 18); ctx.lineWidth = 4; ctx.strokeStyle = hexA(accentOf(team), .9); ctx.stroke();
      const by = y + ph - (story ? 50 : 40);
      txt(ctx, 'GENERAL MANAGER', 64, by - (story ? 130 : 108), `800 ${story ? 34 : 30}px ${FD}`, '#f3b52f');
      txt(ctx, nm, 60, by, fitFont(ctx, nm, 900, story ? 150 : 120, px - 100), '#ffffff'); ctx.fillStyle = '#f3b52f'; ctx.fillRect(64, by + 20, 240, 10);
    }},
    {h: story ? 280 : 220, draw: y => {
      const n = String(T.titles.length);
      txt(ctx, n, 56, y + (story ? 250 : 200), `900 ${story ? 300 : 240}px ${FD}`, '#f3b52f');
      const x = 56 + ctx.measureText(n).width + 34;
      txt(ctx, T.titles.length === 1 ? 'SUPER' : 'SUPER', x, y + (story ? 150 : 120), `900 ${story ? 90 : 74}px ${FD}`, '#ffffff');
      txt(ctx, T.titles.length === 1 ? 'BOWL' : 'BOWLS', x, y + (story ? 240 : 194), `900 ${story ? 90 : 74}px ${FD}`, '#ffffff');
    }},
    {h: story ? 170 : 140, draw: y => {
      const st = [[`${T.w}-${T.l}`, 'RECORD'], [pctS, 'WIN PCT'], [String(T.perfect.length), 'PERFECT'], [`${Object.keys(T.teams).length}/32`, 'TEAMS']];
      const gw = 18, w = (W - 128 - gw * 3) / 4, h = story ? 170 : 140;
      st.forEach(([v, l], i) => { const x = 64 + i * (w + gw); tile(ctx, x, y, w, h); txt(ctx, l, x + 22, y + 40, `700 ${story ? 24 : 21}px ${FB}`, '#8f9cb4'); txt(ctx, v, x + 20, y + h - 28, fitFont(ctx, v, 900, story ? 74 : 62, w - 40), '#ffffff'); });
    }},
    {h: rings.length ? 46 + Math.ceil(rings.length / 3) * (story ? 120 : 104) : 100, draw: y => {
      txt(ctx, 'RINGS', 64, y + 32, `800 ${story ? 36 : 32}px ${FD}`, '#f3b52f');
      if (!rings.length) { txt(ctx, T.sb ? `${T.sb} Super Bowl trip${T.sb !== 1 ? 's' : ''}. Still chasing the first ring.` : 'Still chasing the first ring.', 64, y + 86, `600 ${story ? 36 : 32}px ${FB}`, '#c9d2e2'); return; }
      const cw = (W - 128) / 3;
      rings.forEach((s, i) => {
        const x = 64 + (i % 3) * cw, yy = y + 52 + Math.floor(i / 3) * (story ? 120 : 104), t = DATA.teams[s.team], b = story ? 96 : 84;
        rrect(ctx, x, yy, b, b, 18); ctx.fillStyle = t.c1; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = hexA(accentOf(t), .9); ctx.stroke();
        txt(ctx, s.team, x + b / 2, yy + b / 2 + 13, `900 ${story ? 38 : 34}px ${FD}`, onTeam(t), 'center');
        txt(ctx, String(s.yr), x + b + 16, yy + 40, `800 ${story ? 40 : 36}px ${FD}`, '#ffffff');
        txt(ctx, `${s.w}-${s.l}`, x + b + 16, yy + 76, `700 ${story ? 26 : 24}px ${FB}`, '#8f9cb4');
      });
    }},
    runs.length && {h: 46 + runs.length * (story ? 86 : 70) - 10, opt: 1, draw: y => {
      txt(ctx, 'RUNS', 64, y + 32, `800 ${story ? 36 : 32}px ${FD}`, '#f3b52f');
      runs.forEach((r, i) => {
        const h = story ? 76 : 60, yy = y + 46 + i * (h + 10), t = DATA.teams[r.team], yrsR = Object.keys(r.seasons || {}).map(Number).sort();
        const w = Object.values(r.seasons || {}).reduce((s, x) => s + x.w, 0), l = Object.values(r.seasons || {}).reduce((s, x) => s + x.l, 0);
        const ringsR = Object.values(r.seasons || {}).filter(x => x.champ).length;
        tile(ctx, 64, yy, W - 128, h, ringsR ? 'rgba(243,181,47,.6)' : null);
        rrect(ctx, 64, yy, 14, h, 7); ctx.fillStyle = accentOf(t); ctx.fill();
        txt(ctx, t.name.toUpperCase(), 98, yy + h / 2 + 12, `800 ${story ? 38 : 32}px ${FD}`, '#ffffff');
        const meta = `${yrsR.length ? (yrsR.length > 1 ? yrsR[0] + '–' + yrsR[yrsR.length - 1] : yrsR[0]) + ' · ' : ''}${w}-${l}${ringsR ? ' · ' + ringsR + ' ring' + (ringsR !== 1 ? 's' : '') : ''}${r.fired ? ' · fired' : ''}`;
        txt(ctx, meta, W - 64 - (r.grade ? 90 : 28), yy + h / 2 + 9, `600 ${story ? 26 : 22}px ${FB}`, ringsR ? '#f3b52f' : '#8f9cb4', 'right');
        if (r.grade) txt(ctx, r.grade, W - 92, yy + h / 2 + 15, `900 ${story ? 46 : 40}px ${FD}`, gradeCol(r.grade), 'right');
      });
    }},
    {h: 50, draw: y => { const s = unlocked.length ? unlocked.join(' · ').toUpperCase() : `${T.po} PLAYOFF TRIP${T.po === 1 ? '' : 'S'}`; txt(ctx, s, 64, y + 38, fitFont(ctx, s, 800, story ? 40 : 34, W - 128), '#c9d2e2'); }},
  ].filter(Boolean);
  await flow(ctx, H, story ? 130 : 50, cardBottom(story), blocks);
  footer(ctx, W, H, 'CAN YOU BEAT IT?', story);
  const caption = `My 21-0 GM résumé: ${T.titles.length} Super Bowl${T.titles.length === 1 ? '' : 's'}, ${T.w}-${T.l} career, ${Object.keys(T.teams).length} of 32 teams run. Can you beat it? ${SITE_URL}`;
  return {cv, caption, file: `21-0-resume-${size || 'post'}.png`};
}
// One season on one card: the record, every game as a square, and the player who carried it
async function seasonCard(size) {
  const [W, H] = CARD_SIZES[size] || CARD_SIZES.post, story = size === 'story', k = story ? 1.18 : 1;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  try { await document.fonts.load(`900 100px ${FD}`); await document.fonts.load(`600 30px ${FB}`); await document.fonts.load(`700 30px ${FB}`); } catch (e) { /* fonts optional */ }
  const s = G.season, f = E.userFinish(s), team = G.teams[G.user], acc = accentOf(team), hi = '#f3b52f', grid = resultGrid(), day = G.daily && !G.kept && G.daily.done ? G.daily : null;
  const [lab, col] = shortFinish(f), rec = `${f.w}-${f.l}`, name = team.name.toUpperCase();
  const star = E.roster(G.user).filter(p => p.pos !== 'K' && p.pos !== 'P').sort((a, b) => b.ovr - a.ovr)[0], line = star ? statLine(star).replace(/<[^>]+>/g, '').split(' · ').filter(x => /yds|TD|INT|Tkl|[Ss]ack|PD|Rec/.test(x)).slice(0, 3).join(' · ') : '';
  const tr = (G.trades || []).filter(t => t.season === s && t.got && t.got.length).sort((a, b) => b.vGet - a.vGet)[0];
  cardBase(ctx, W, H, team, rec);
  const reg = grid.filter(x => !x.po), po = grid.filter(x => x.po), cols = 9, gap = 14, sq = Math.min(story ? 92 : 82, (W - 128 - gap * (cols - 1)) / cols), rows = Math.ceil(reg.length / cols);
  const box = (x, y, g) => { rrect(ctx, x, y, sq, sq, 14); ctx.fillStyle = g.win ? (g.po ? '#f3b52f' : '#3fc07f') : 'rgba(239,91,81,.85)'; ctx.fill(); txt(ctx, g.win ? 'W' : 'L', x + sq / 2, y + sq / 2 + 14, `900 40px ${FD}`, g.win ? '#0b1424' : '#ffffff', 'center'); };
  const blocks = [
    {h: 70, draw: y => header(ctx, W, y, day ? `DAILY #${day.no} · ${String(day.n).toUpperCase()}` : [C.gmName ? 'GM ' + C.gmName.toUpperCase() : '', String(s)].filter(Boolean).join(' · '))},
    {h: 140 * k, draw: y => { txt(ctx, f.perfect ? 'I WENT 21-0 WITH THE' : 'MY SEASON RUNNING THE', 64, y + 30, `800 ${36 * k}px ${FD}`, hi); txt(ctx, name, 60, y + 132 * k, fitFont(ctx, name, 900, (story ? 120 : 104) * k, W - 124), '#ffffff'); }},
    {h: (story ? 330 : 235) * k, draw: y => { const sz = fitFont(ctx, rec, 900, (story ? 400 : 290) * k, W - 128); txt(ctx, rec, 52, y + (story ? 300 : 225) * k, sz, f.perfect ? '#f3b52f' : '#ffffff'); }},
    {h: 60 * k, draw: y => txt(ctx, lab, 64, y + 50 * k, fitFont(ctx, lab, 900, 66 * k, W - 128), col)},
    {h: rows * (sq + gap) + (po.length ? sq + 10 : -gap), draw: y => { reg.forEach((g, i) => box(64 + (i % cols) * (sq + gap), y + Math.floor(i / cols) * (sq + gap), g));
      if (po.length) { const yy = y + rows * (sq + gap) + 10; po.forEach((g, i) => box(64 + i * (sq + gap), yy, g)); txt(ctx, 'PLAYOFFS', 64 + po.length * (sq + gap) + 10, yy + sq / 2 + 12, `800 34px ${FD}`, '#8f9cb4'); } }},
    day && {h: 100, opt: 2, draw: y => { tile(ctx, 64, y, W - 128, 100, 'rgba(243,181,47,.6)'); txt(ctx, '★'.repeat(day.done.stars) || 'NO STARS', 96, y + 66, `900 48px ${FB}`, '#f3b52f'); txt(ctx, `${day.done.score} POINTS`, W - 96, y + 66, `900 50px ${FD}`, '#ffffff', 'right'); }},
    star && {h: 150, opt: 1, draw: async y => { tile(ctx, 64, y, W - 128, 150); await drawFace(ctx, star, 146, y + 75, 54, acc);
      txt(ctx, star.n.toUpperCase(), 226, y + 68, fitFont(ctx, star.n.toUpperCase(), 900, 52, W - 128 - 340), '#ffffff'); txt(ctx, `${star.pos}${line ? ' · ' + line : ''}`, 226, y + 112, fitFont(ctx, `${star.pos}${line ? ' · ' + line : ''}`, 600, 28, W - 128 - 340, FB), '#c9d2e2'); txt(ctx, String(star.ovr), W - 96, y + 98, `900 74px ${FD}`, '#f3b52f', 'right'); }},
    tr && {h: 60, opt: 3, draw: y => { tile(ctx, 64, y, W - 128, 60); txt(ctx, 'TRADED FOR', 92, y + 40, `800 28px ${FD}`, accentText(team)); txt(ctx, tr.got[0], 280, y + 42, fitFont(ctx, tr.got[0], 800, 36, W - 128 - 260), '#ffffff'); }},
  ].filter(Boolean);
  await flow(ctx, H, story ? 130 : 50, cardBottom(story), blocks);
  footer(ctx, W, H, f.perfect ? 'PERFECT. 21-0.' : 'CAN YOU GO 21-0?', story);
  const sqs = L => L.map(x => x.win ? '🟩' : '🟥').join('');
  const caption = `${day ? `21-0 Daily #${day.no}: ` : ''}I went ${rec} with the ${team.name}. ${f.label}.\n${sqs(reg)}${po.length ? `\nPlayoffs ${sqs(po)}` : ''}\nCan you go 21-0? ${SITE_URL}`;
  return {cv, caption, file: `21-0-${G.user}-${s}-${size || 'post'}.png`};
}
async function openShare(kind, size) {
  UI.shareKind = kind = kind || UI.shareKind || 'final'; UI.shareSize = size = size || UI.shareSize || 'post';
  modal(`<div class="sheeth"><div><div class="kicker">Share</div><h3>Making your card</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div><p class="muted">Drawing it now.</p>`, true);
  let r;
  try { r = kind === 'resume' ? await resumeCard(size) : kind === 'hired' ? await hiredCard(size) : kind === 'season' ? await seasonCard(size) : await rebuildCard(size); } catch (e) { console.error(e); modal(`<div class="sheeth"><h3>Could not draw the card</h3><button class="x" data-act="closeModal" aria-label="Close">×</button></div><p class="muted">Copy the text version instead.</p><div class="row end"><button class="btn" data-act="copy">Copy text</button></div>`); return; }
  UI.shareCard = r; UI.share = r.caption;
  const url = r.cv.toDataURL('image/png');
  const enc = encodeURIComponent(r.caption);
  modal(`<div class="sheeth"><div><div class="kicker">Share</div><h3>${kind === 'resume' ? 'Your GM résumé' : kind === 'hired' ? 'Your hiring card' : kind === 'season' ? `Your ${G.season} season` : 'Your rebuild'}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="seg sharesize">${Object.entries(CARD_SIZES).map(([k, v]) => `<button class="${k === size ? 'on' : ''}" data-act="shareSize" data-k="${k}">${v[2]}</button>`).join('')}</div>
    <img class="sharepreview ${size}" src="${url}" alt="${esc(r.caption)}">
    <div class="row end"><button class="btn" data-act="copy">Copy caption</button><a class="btn" href="https://twitter.com/intent/tweet?text=${enc}" target="_blank" rel="noopener">Post on X</a><a class="btn" href="https://www.threads.net/intent/post?text=${enc}" target="_blank" rel="noopener">Threads</a>${canShareFiles() ? '<button class="btn" data-act="saveCard" id="saveCardBtn">Save image</button><button class="btn go" data-act="shareCard">Share</button>' : '<button class="btn go" data-act="saveCard" id="saveCardBtn">Save image</button>'}</div>
    <p class="small muted">${size === 'story' ? 'Sized for Instagram, TikTok and Snapchat stories.' : 'Sized for Instagram and X feeds.'} Save it, then attach it to your post.</p>`, true);
}
// the phone's own share sheet: straight to a story, a group chat or a post, image and caption together
async function shareCard() {
  const r = UI.shareCard; if (!r) return;
  try {
    const blob = await new Promise(res => r.cv.toBlob(res, 'image/png'));
    await navigator.share({files: [new File([blob], r.file, {type: 'image/png'})], text: r.caption});
  } catch (e) { if (!e || e.name !== 'AbortError') toast('Sharing did not work here. Save the image instead, or press and hold it.'); }
}
async function saveCard() {
  const r = UI.shareCard; if (!r) return;
  const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
  if (!dl) {
    if (IN_APP) { toast('Press and hold the image to save it.'); return; }
    if (!window.claude) { const a = document.createElement('a'); a.href = r.cv.toDataURL('image/png'); a.download = r.file; document.body.appendChild(a); a.click(); a.remove(); toast('Saved.'); return; }
    toast('Saving is not available here. Long-press or right-click the image to save it.'); return;
  }
  const blob = await new Promise(res => r.cv.toBlob(res, 'image/png'));
  try { await dl.save({filename: r.file, data: blob}); toast('Saved.'); }
  catch (e) { toast(e && e.code === 'declined' ? 'Not saved.' : 'Could not save. Long-press or right-click the image instead.'); }
}

// ---------- your team panel: needs + depth chart ----------
// Your needs as small grade chips; tapping one filters a list to that position
function needChips(act, cur, t) {
  const needs = E.teamNeeds(t).filter(n => n.level !== 'Low' && n.pos !== 'K').slice(0, 5);
  return `<span class="needchips2">${needs.map(n => `<button class="nchip ${n.level === 'High' ? 'hi' : ''} ${cur === n.pos ? 'on' : ''}" data-act="${act}" data-k="${cur === n.pos ? 'ALL' : n.pos}"><span class="ng sm g${RANK_LETTER(n.rank)}">${RANK_LETTER(n.rank)}</span>${n.pos}</button>`).join('') || '<span class="small muted">No big holes</span>'}</span>`;
}
function teamPanel(act, cur) {
  const N = E.teamNeeds(), d = E.depth(G.user), tr = E.teamRating(G.user);
  const order = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL', 'EDGE', 'DT', 'LB', 'CB', 'S', 'K'];
  const grade = pos => { const n = N.find(x => x.pos === pos); return n ? RANK_LETTER(n.rank) : ''; };
  const needs = N.filter(n => n.level !== 'Low');
  return `<div class="card tpanel"><div class="cardh"><h3>${act === 'tNeedPos' || act === 'dNeedPos' ? 'Needs & depth chart' : 'Your team'}</h3><span class="small muted">${tr.ovr} OVR · off ${tr.off} · def ${tr.def}</span></div>
    <div class="lbl">Needs${act ? ' · tap to filter' : ''}</div>
    <div class="needchips2">${needs.length ? needs.map(n => `<button class="nchip ${n.level === 'High' ? 'hi' : ''} ${cur === n.pos ? 'on' : ''}" ${act ? `data-act="${act}" data-k="${n.pos}"` : 'disabled'}><span class="ng sm g${RANK_LETTER(n.rank)}">${RANK_LETTER(n.rank)}</span>${n.pos}</button>`).join('') : '<span class="small muted">No big holes. Upgrade anywhere.</span>'}${act && cur && cur !== 'ALL' ? `<button class="nchip" data-act="${act}" data-k="ALL">Show all</button>` : ''}</div>
    <details class="fold dfold" data-fold="depth" ${foldOpen('depth')}><summary>Depth chart</summary>
    <div class="dchart">${order.map(pos => { const L = d[pos], n = E.STARTERS[pos]; return `<div class="drow ${cur === pos ? 'on' : ''}"><span class="dpos">${pos}<i class="g${grade(pos)}">${grade(pos)}</i></span><span class="dplayers">${L.slice(0, n).map(p => `<span class="dp">${face(p, 'xs')}<span>${esc(lastName(p.n))}</span><b class="${inCamp(p) ? '' : oc(p.ovr)}">${ovrNum(p)}</b></span>`).join('') || '<span class="dp bad">Empty</span>'}${L[n] ? `<span class="dp bk"><span>${esc(lastName(L[n].n))}</span><b>${L[n].ovr}</b></span>` : ''}</span></div>`; }).join('')}</div></details></div>`;
}

// ---------- custom dropdown ----------
// A button that opens a rich list: icons, a second line and a right-hand detail per option.
function dd(id, opts, cur, cls) {
  const sel = opts.find(o => String(o.v) === String(cur)) || opts[0];
  const open = UI.ddOpen === id;
  return `<div class="dd ${cls || ''} ${open ? 'open' : ''}" data-dd="${id}"><button class="ddbtn" data-act="ddToggle" data-dd="${id}" aria-haspopup="listbox" aria-expanded="${open}">${sel.left || ''}<span class="ddlab"><b>${sel.label}</b>${sel.sub ? `<small>${sel.sub}</small>` : ''}</span><span class="ddchev" aria-hidden="true"></span></button>
    ${open ? `<div class="ddmenu" role="listbox">${opts.map(o => o.head ? `<div class="ddhead">${o.head}</div>` : `<button role="option" aria-selected="${String(o.v) === String(cur)}" class="ddopt ${String(o.v) === String(cur) ? 'on' : ''}" data-act="ddPick" data-dd="${id}" data-v="${esc(o.v)}">${o.left || ''}<span class="ddlab"><b>${o.label}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.right || ''}${String(o.v) === String(cur) ? '<span class="ddcheck" aria-hidden="true">✓</span>' : ''}</button>`).join('')}</div>` : ''}</div>`;
}
function ddPick(id, v) {
  if (id === 'partner') { UI.partner = v; UI.get = []; UI.tq = ''; UI.tpos = null; }
  else if (id === 'faPos') UI.faPos = v;
  else if (id === 'statKey') UI.statKey = v;
}

// ---------- free agency: meetings, offers, waves ----------
function interestBar(it) {
  const c = it.score >= 65 ? 'var(--good)' : it.score >= 40 ? 'var(--warn)' : 'var(--bad)';
  return `<div class="ibar" title="Interest: how much he wants to play for you" aria-label="Interest ${it.score}"><i style="width:${it.score}%;background:${c}"></i></div><b class="num" style="color:${c}">${it.score}</b>`;
}
// Free agency: one list of everyone, an offer sheet that answers right away, and a short list of open talks.
const interestWord = n => n >= 65 ? ['good', 'Wants you'] : n >= 40 ? ['warn', 'Open'] : ['bad', 'Not keen'];
function homeFA() {
  G.fa.met = G.fa.met || {}; G.fa.offers = G.fa.offers || {}; G.fa.decisions = G.fa.decisions || []; G.fa.meetings = G.fa.meetings || 0; G.fa.counter = G.fa.counter || {};
  const F = G.fa, d = E.depth(G.user), space = E.capSpace(G.user);
  const N = E.teamNeeds(), needPos = new Set(N.filter(n => n.level !== 'Low').map(n => n.pos));
  const upOf = p => { const st = d[p.pos][E.STARTERS[p.pos] - 1]; return st ? p.ovr - st.ovr : p.ovr; };
  let pool = E.faPool();
  const q = (UI.faQ || '').trim().toLowerCase();
  if (q) pool = pool.filter(p => p.n.toLowerCase().includes(q) || p.pos.toLowerCase() === q);
  if (UI.faPos && UI.faPos !== 'ALL') pool = pool.filter(p => inGroup(p.pos, UI.faPos));
  if (UI.faAfford) pool = pool.filter(p => upOf(p) > 0 && E.faPrice(p) <= space);
  const faMore = pool.length > (UI.faShow || 15) ? pool.length - (UI.faShow || 15) : 0;
  pool = pool.slice(0, Math.min(40, UI.faShow || 15));
  const mine = (G.signings || []).filter(x => G.players[x.id] && G.players[x.id].tm === G.user && G.players[x.id].end >= G.season && x.season === G.season).slice(-8).reverse();
  const talks = Object.entries(F.counter || {}).filter(([pid]) => G.players[pid] && G.players[pid].tm === 'FA');
  const sheets = (F.decisions || []).filter(dc => dc.sheet).map(dc => { const p = G.players[dc.id], room = space + p.cap; return `<div class="outbid">${vban('counter', `Offer sheet: the ${tname(dc.t)} want ${p.n}`, `${money(dc.apy)} × ${dc.yrs} yr. Match it and he stays, or let him go. Decide before this wave ends.`)}
    <div class="trow">${pRow(p)}<div class="row nowrap"><button class="btn ghost" data-act="faPass" data-id="${p.id}">Let him go</button><button class="btn go" data-act="faMatch" data-id="${p.id}" ${dc.apy > room ? 'disabled title="Not enough cap space"' : ''}>Match ${money(dc.apy)}</button></div></div></div>`; }).join('');
  const legacy = (F.decisions || []).filter(dc => !dc.sheet).map(dc => { const p = G.players[dc.id]; return `<div class="outbid">${vban('counter', `The ${tname(dc.t)} outbid you`, `${p.n} has ${money(dc.apy)} × ${dc.yrs} yr from them against your ${money(dc.mine.apy)}. Beat it and he is yours.`)}
    <div class="trow">${pRow(p)}<div class="row nowrap"><button class="btn ghost" data-act="faPass" data-id="${p.id}">Let him go</button><button class="btn go" data-act="faMatch" data-id="${p.id}" ${dc.match > space ? 'disabled title="Not enough cap space"' : ''}>Outbid: ${money(dc.match)}</button></div></div></div>`; }).join('');
  const oldOffers = Object.entries(F.offers || {});
  const row = p => {
    const it = E.interest(p, G.user), [ic, il] = interestWord(it.score), up = upOf(p), price = E.faPrice(p), yrs = E.yearsFor(p), c = F.counter[p.id];
    return `<div class="farow2" data-act="faOpen" data-id="${p.id}">${face(p, 'sm')}<div class="pmain"><div class="pn">${esc(p.n)}${needPos.has(p.pos) && up > 0 ? ' <span class="tag gold">Need</span>' : ''}</div>
      <div class="psub">${p.pos} · ${Math.floor(p.age)} · ${!d[p.pos][E.STARTERS[p.pos] - 1] ? '<span class="good">Fills an empty spot</span>' : depthShort(p)} · <span class="${ic}">${il}</span>${fitTag(p)}</div></div>
      ${ovrBadge(p)}
      <div class="faprice"><b class="num">${money(c ? c.apy : price)}</b><span class="small muted">${c ? 'his counter' : `× ${yrs} yr`}</span></div>
      ${G.fa && G.fa.offers && G.fa.offers[p.id] ? `<button class="btn sm" data-act="faOpen" data-id="${p.id}">Offer out</button>` : `<button class="btn sm ${price <= space ? 'go' : ''}" data-act="${price <= space ? 'faSign' : 'faOpen'}" data-id="${p.id}">${price <= space ? 'Sign' : 'Offer'}</button>`}</div>`;
  };
  return `${stepper(1)}${overCapBar()}<section class="hero"><div><div class="kicker">Wave ${Math.min(F.wave, 3)} of 3 · prices drop each wave</div><h2>Free agency${helpBtn('fa')}</h2>
    <p class="lead">${F.wave > 3 ? 'Every wave is over.' : 'One tap makes every offer on your shortlist and moves to the next wave.'}</p></div>
    <div class="row">${F.wave <= 3 && !F.decisions.length ? `<button class="btn go lg" data-act="faGo">${faGoLabel()}</button>` : ''}<button class="btn" data-act="toDraft">${F.wave > 3 ? 'Next: the draft' : 'Skip to the draft'}</button></div></section>
  <div class="kpistrip three"><div class="kpi"><span>Cap space</span><b class="num ${space < 5 ? 'warn' : ''}">${money(space)}</b></div><div class="kpi"><span>Signed</span><b class="num">${mine.length}</b></div><div class="kpi"><span>Biggest need</span><b>${N[0] ? N[0].pos : '–'}</b></div></div>
  ${sheets ? `<div class="card outbidcard"><h3>Match or let go</h3>${sheets}</div>` : ""}${legacy ? `<div class="card outbidcard"><h3>Outbid</h3>${legacy}</div>` : ''}
  ${talks.length || oldOffers.length ? `<div class="card negcard"><div class="cardh"><h3>Your offers</h3><span class="small muted">${talks.length ? `${talks.length} waiting on you` : ''}${talks.length && oldOffers.length ? ' · ' : ''}${oldOffers.length ? `${oldOffers.length} decided when wave ${F.wave} ends` : ''}</span></div>
    ${talks.map(([pid, c]) => `<div class="trow">${pRow(G.players[pid], `<span class="gold">will sign for ${money(c.apy)} × ${c.yrs}</span>`)}<div class="row nowrap"><button class="btn sm" data-act="faOpen" data-id="${pid}">Talk</button><button class="btn sm go" data-act="faTake" data-id="${pid}" ${c.apy > space ? 'disabled title="Not enough cap space"' : ''}>Accept ${money(c.apy)}</button></div></div>`).join('')}
    ${oldOffers.map(([pid, o]) => `<div class="trow">${pRow(G.players[pid], `your bid ${money(o.apy)} × ${o.yrs} yr · ${esc(E.faOdds(G.players[pid], o.apy, o.yrs))}`)}<div class="row nowrap"><button class="btn sm" data-act="faOpen" data-id="${pid}">Raise</button><button class="xs" data-act="faCancel" data-id="${pid}" aria-label="Withdraw offer">×</button></div></div>`).join('')}</div>` : ''}
  ${faResult()}${F.decisions.length ? '' : faPlanCard()}
  <h3 class="mkth">The market</h3>
  <div class="toolbar fatool"><label class="search fasearch"><span class="sr">Search free agents</span><input id="faQ" type="search" placeholder="Name or position" value="${esc(UI.faQ || '')}" autocomplete="off"></label>
    <button class="chip ${UI.faAfford ? 'on' : ''}" data-act="faAfford">Upgrades I can afford</button></div>
  ${posChips('faPos', UI.faPos || 'ALL')}
  <div class="grid fa-grid"><div class="card falist">${pool.map(row).join('')}${faMore && pool.length < 40 ? `<button class="btn ghost morebtn" data-act="faMore">Show more free agents</button>` : ''}${pool.length ? '' : (q ? `<p class="muted">Nobody matches "${esc(UI.faQ)}". He may have signed already.</p>` : UI.faAfford ? '<p class="muted">No upgrade fits your cap space. Turn off the filter to see everyone, or make cap room.</p>' : '<p class="muted">Nobody left at that position.</p>')}</div>
  <div class="grid">
    <div class="card"><h3>Signed this offseason</h3>${mine.length ? mine.map(x => `<div class="trow">${pRow(G.players[x.id], `${money(x.apy)}`)}</div>`).join('') : '<p class="small muted">Nobody yet.</p>'}</div>
    <details class="fold card" data-fold="wire" ${foldOpen('wire')}><summary>Around the league <span class="small muted">${F.log.length}</span></summary><ul class="news">${F.log.slice(0, 40).map(n => `<li>${esc(n)}</li>`).join('') || '<li class="muted">Nobody has signed yet.</li>'}</ul></details>
  </div></div>`;
}
function stepperRow(id, val, min) {
  return `<div class="stepper2"><button class="btn icon" data-act="apyStep" data-id="${id}" data-d="-0.5" aria-label="Lower">−</button><label><span class="sr">Per year ($M)</span><input id="apy-${id}" type="number" step="0.1" min="${min}" value="${val}"></label><button class="btn icon" data-act="apyStep" data-id="${id}" data-d="0.5" aria-label="Raise">+</button><span class="small muted">$M per year</span></div>`;
}
function playerHead(p, it) {
  const {w} = E.priorities(p);
  const pri = [['Money', w.money], ['Winning', w.win], ['Role', w.role], ['Loyalty', w.loyal], ['Coaches', w.coach + w.scheme], ['The city', w.city], ['Going home', w.home || 0]].sort((a, b) => b[1] - a[1]);
  return `<div class="pchead">${face(p, 'xl')}<div class="pcmid"><div class="kicker">${p.pos} · ${Math.floor(p.age)} · ${p.fromTeam ? 'last ' + esc(tname(p.fromTeam)) : esc(tname(p.tm))}</div><h3>${esc(p.n)}</h3><span class="tag">${esc(it.persona)}</span> <span class="small muted">wants ${plu(E.yearsFor(p), 'year')}</span></div>
    ${inCamp(p) ? `<div class="pcovr proj"><b>${p.proj[0]}–${p.proj[1]}</b><span>Scouts</span></div>` : `<div class="pcovr ${oc(p.ovr)}"><b>${p.ovr}</b><span>OVR</span></div>`}<button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="grid g2 meetgrid"><div><h4 class="sub">What he cares about</h4>${pri.map(([k, v]) => `<div class="prio"><span>${k}</span><div class="ibar"><i style="width:${Math.round(v * 100 / pri[0][1])}%"></i></div><b class="num">${Math.round(v * 100)}%</b></div>`).join('')}</div>
    <div><h4 class="sub">How he sees you <b class="num">${it.score}</b></h4>${it.parts.map(x => `<div class="seeline"><span class="${x.v >= .6 ? 'good' : x.v <= .3 ? 'bad' : 'warn'}">${x.v >= .6 ? '✓' : x.v <= .3 ? '✗' : '•'}</span>${esc(x.note)}</div>`).join('')}
      <p class="small muted">${it.score >= 65 ? 'He wants to be here, so his price is lower.' : it.score >= 40 ? 'He is open to it at full price.' : 'You will have to pay a premium.'} Meet his ask and he signs on the spot.</p></div></div>`;
}
function faModal(id, msg, kind) {
  const p = G.players[id], F = G.fa;
  if (!p) return;
  if (p.tm !== 'FA') { modal(`<div class="sheeth"><h3>${esc(p.n)}</h3><button class="x" data-act="closeModal" aria-label="Close">×</button></div><div class="agent">${esc(msg || (p.tm === G.user ? 'He is yours.' : `He signed with the ${tname(p.tm)}.`))}</div><div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`); return; }
  const it = E.interest(p, G.user), [ic, il] = interestWord(it.score), space = E.capSpace(G.user);
  const yrs = UI.faYrs[id] || E.yearsFor(p), price = E.faPrice(p, yrs), c = (F.counter || {})[id], walked = (F.walked || {})[id];
  const d = E.depth(G.user), st = d[p.pos][E.STARTERS[p.pos] - 1], up = st ? p.ovr - st.ovr : p.ovr;
  const {w} = E.priorities(p), pri = [['Money', w.money], ['Winning', w.win], ['Role', w.role], ['Loyalty', w.loyal], ['Coaches', w.coach + w.scheme], ['The city', w.city], ['Going home', w.home || 0]].sort((a, b) => b[1] - a[1]);
  // the table: his agent's opening ask, then every offer and answer so far
  UI.faChat = UI.faChat || {};
  const chat = UI.faChat[id] = UI.faChat[id] || [{agent: true, t: `He is looking for ${money(E.faPrice(p, E.yearsFor(p)))} a year over ${E.yearsFor(p)} year${E.yearsFor(p) !== 1 ? 's' : ''}. ${it.score >= 65 ? 'He likes your team.' : it.score >= 40 ? 'He is open to you.' : 'You are not his first choice.'} He cares most about ${pri[0][0].toLowerCase()}.`}];
  const mid = c && (UI.faLast || {})[id] ? Math.round(((UI.faLast[id] + c.apy) / 2) * 10) / 10 : null;
  const val = UI.faApy[id] != null ? UI.faApy[id] : c && !walked ? (mid && mid < c.apy ? mid : c.apy) : price;
  const odds = E.faOdds(p, val, yrs);
  modal(`<div class="pchead">${face(p, 'xl')}<div class="pcmid"><div class="kicker">${p.pos} · ${Math.floor(p.age)} · ${p.fromTeam ? 'last ' + esc(tname(p.fromTeam)) : 'free agent'}</div><h3>${esc(p.n)}</h3>
      <div class="pchips"><span class="tag ${ic}">${il}</span><span class="tag ${up > 0 || !st ? 'gold' : ''}">${!st ? 'Fills an empty spot' : up > 0 ? 'Would start' : 'Depth'}</span>${fitTag(p)}${(() => { const n = E.teamList().filter(t => t !== G.user && E.needBoost(t, p) > 1 && E.capSpace(t) >= price + 3).length; return `<span class="tag ${n >= 4 ? 'bad' : ''}">${n ? `${n} other team${n !== 1 ? 's' : ''} in the market` : 'No other team in the market'}</span>`; })()}</div></div>
      ${inCamp(p) ? `<div class="pcovr proj"><b>${p.proj[0]}–${p.proj[1]}</b><span>Scouts</span></div>` : `<div class="pcovr ${oc(p.ovr)}"><b>${p.ovr}</b><span>OVR</span></div>`}<button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    ${depthChain(p)}
    <div class="fachat">${chat.slice(-6).map(x => `<div class="fbub ${x.agent ? 'them' : 'me'}"><span class="kicker">${x.agent ? 'His agent' : 'You'}</span>${esc(x.t)}</div>`).join('')}</div>
    ${walked ? vban('no', 'He walked away', 'He stopped taking your calls. Try again next wave.')
      : c ? `<div class="counterbar"><div><b>He will sign for ${money(c.apy)} × ${c.yrs} yr</b><span class="small muted">Take it, or meet him in the middle</span></div><div class="row nowrap">${mid && mid < c.apy ? `<button class="btn" data-act="faMid" data-id="${id}" data-v="${mid}" ${mid > space ? 'disabled' : ''}>Meet in the middle · ${money(mid)}</button>` : ''}<button class="btn go" data-act="faTake" data-id="${id}" ${c.apy > space ? 'disabled' : ''}>Accept ${money(c.apy)}</button></div></div>` : ''}
    ${walked ? '' : space < .9 ? `${vban('warn', 'No cap room for him', space < 0 ? `You are ${money(-space)} over the cap, so no offer can go through. Restructure a contract or release someone, then come back to him.` : `You have ${money(space)} of room, less than the league minimum. Clear some room first.`)}<div class="row end"><button class="btn go" data-act="capRoom">Make cap room</button></div>` : `<div class="faoffer">
      <div class="lbl">Years</div><div class="seg yrs" role="group" aria-label="Contract length">${[1, 2, 3, 4, 5].map(y => `<button class="${y === yrs ? 'on' : ''}" data-act="faYrs" data-id="${id}" data-k="${y}"><b>${y}${y === E.yearsFor(p) ? ' ★' : ''}</b><small>${money(E.faPrice(p, y))}</small></button>`).join('')}</div>
      <div class="lbl">Per year · his ask is ${money(price)} · you have ${money(space)}</div>
      ${stepperRow(id, val, 1)}
      ${negMeter(p, yrs, val)}
      <div class="row quickrow"><button class="chip" data-act="faQuick" data-id="${id}" data-k="1">His ask</button><button class="chip" data-act="faQuick" data-id="${id}" data-k=".93">7% under</button><button class="chip" data-act="faQuick" data-id="${id}" data-k=".85">15% under</button><span id="faodds-${id}" class="small ${val > space || odds === 'Long shot' ? 'bad' : odds === 'He may counter' ? 'warn' : 'good'}">${val > space ? 'Over your cap' : odds}</span></div>
      <div class="row end">${val > space + .001 ? `<span class="small bad">That is more than your ${money(space)} of room.</span>` : ''}<button class="btn go" data-act="faSubmit" data-id="${id}" ${walked || val > space + .001 ? 'disabled' : ''}>${val + .001 >= price ? 'Sign him now' : 'Make offer'}</button></div></div>`}
    <details class="fold" data-fold="fawait" ${foldOpen('fawait')}><summary>Bid and wait for the end of wave ${F.wave}</summary>
      <p class="small muted">He weighs every team's offer when the wave ends. If someone beats you, you get a chance to outbid them.</p>
      <div class="row">${F.offers[id] ? `<span class="tag gold">Your bid: ${money(F.offers[id].apy)} × ${F.offers[id].yrs}</span><button class="btn sm ghost" data-act="faCancel" data-id="${id}">Withdraw</button>` : [.88, .94].map(k => { const v = Math.round(price * k * 10) / 10; return `<button class="btn sm" data-act="faWait" data-id="${id}" data-v="${v}" ${walked || v > space ? 'disabled' : ''}>Bid ${money(v)}</button>`; }).join('')}</div></details>
    <details class="fold" data-fold="fapitch" ${foldOpen('fapitch')}><summary>Sell him on your team <span class="small muted">${3 - (F.meetings || 0)} of 3 left this wave</span></summary>
      <p class="small muted">He cares most about ${pri[0][0].toLowerCase()}, then ${pri[1][0].toLowerCase()}. ${it.parts.map(x => x.note).join('. ')}.</p>
      ${F.met[id] ? `<p class="small"><b class="${F.met[id].boost > 0 ? 'good' : 'bad'}">${F.met[id].boost > 0 ? '+' : ''}${F.met[id].boost} interest</b> from your pitch.</p>` : `<div class="row">${Object.entries(E.PITCHES).map(([k, v]) => `<button class="chip" data-act="faPitch" data-id="${id}" data-k="${k}" ${(F.meetings || 0) >= 3 ? 'disabled' : ''}>${esc(v[0])}</button>`).join('')}</div>`}</details>
    <div class="row end"><button class="btn" data-act="closeModal">Close</button></div>`, true);
}
// every offer and answer goes on the table, so the talk reads like a negotiation
function faTalk(id, mine, r) {
  UI.faChat = UI.faChat || {}; UI.faLast = UI.faLast || {};
  const L = UI.faChat[id] = UI.faChat[id] || [];
  if (mine) { L.push({t: mine}); }
  if (r && r.msg) L.push({agent: true, t: r.msg});
}

const faKind = r => r.result === 'counter' ? 'counter' : r.result === 'no' || r.result === 'walked' ? 'no' : 'warn';
// ---------- re-sign negotiation ----------
function negModal(id, msg, kind) {
  const p = G.players[id]; if (!p) return;
  const yrs = UI.rYrs[id] || E.yearsFor(p);
  const n = E.negStart(id, 're', yrs);
  const it = E.interest(p, G.user);
  const apy = UI.faApy[id] != null ? UI.faApy[id] : Math.round(n.ask * .92 * 10) / 10;
  modal(`${playerHead(p, it)}
    <h4 class="sub">Contract</h4>
    <div class="seg yrs" role="group" aria-label="Contract length">${[1, 2, 3, 4, 5].map(y => `<button class="${y === yrs ? 'on' : ''}" data-act="negYrs" data-id="${id}" data-k="${y}" ${n.walked ? 'disabled' : ''}><b>${y} yr${y === E.yearsFor(p) ? ' ★' : ''}</b><small>${money(E.resignPrice(p, y))}</small></button>`).join('')}</div>
    <div class="row" style="justify-content:space-between"><span>His agent is asking <b>${money(n.ask)}</b> per year</span><span class="patience" aria-label="Patience ${Math.max(0, n.patience)} of 3">${[0, 1, 2].map(i => `<i class="${i < n.patience ? 'on' : ''}"></i>`).join('')} <small class="muted">patience</small></span></div>
    ${n.walked ? '' : stepperRow(id, apy, 1)}
    ${n.log.length ? `<div class="neglog">${n.log.map(l => `<div><span class="muted">You</span> ${money(l.you)} <span class="muted">→ He</span> ${typeof l.him === 'number' ? money(l.him) : esc(l.him)}</div>`).join('')}</div>` : ''}
    ${msg ? vban(kind || 'info', kind === 'no' ? 'He walked away' : kind === 'counter' ? 'Not enough' : kind === 'warn' ? 'Can\'t do that' : 'His agent', msg) : ''}
    <div class="row end"><button class="btn ghost" data-act="${n.walked ? 'closeModal' : 'letgo'}" data-id="${id}">${n.walked ? 'Done' : 'Let him go'}</button>${n.walked ? '' : `<button class="btn" data-act="negAsk" data-id="${id}">Pay ${money(n.ask)}</button><button class="btn go" data-act="negSubmit" data-id="${id}">Make offer</button>`}</div>`, true);
}

// ---------- render ----------
// Scroll boxes inside a screen (trade lists, the big board, free agents) keep their place when a tap re-renders the screen
const SCROLLERS = '.alist, .plist, .dboard, .dorder, .tw, .mboard, .scroll, .poschips, .wkchips, .teamgrid, .news';
const scrollKey = e => [e.className, (e.closest('.card') && e.closest('.card').querySelector('h3') || {}).textContent || ''].join('|');
function saveScroll(root) {
  const seen = {}, out = {};
  for (const e of root.querySelectorAll(SCROLLERS)) { const k = scrollKey(e); const i = seen[k] = (seen[k] || 0) + 1; if (e.scrollTop || e.scrollLeft) out[k + '#' + i] = [e.scrollTop, e.scrollLeft]; }
  return out;
}
function restoreScroll(root, saved) {
  const seen = {};
  for (const e of root.querySelectorAll(SCROLLERS)) { const k = scrollKey(e); const i = seen[k] = (seen[k] || 0) + 1; const v = saved[k + '#' + i]; if (v) { e.scrollTop = v[0]; e.scrollLeft = v[1]; } }
}
// On a phone, in a game, the page itself never scrolls: only #app does, between two bars that stay put. Everywhere else the window scrolls.
const boxed = () => !!G && innerWidth <= 760;
const pageY = () => boxed() ? $('#app').scrollTop : window.scrollY;
const pageTo = y => { if (boxed()) $('#app').scrollTop = y; else window.scrollTo(0, y); };
function toTop() { const a = $('#app'); if (a) a.scrollTop = 0; window.scrollTo(0, 0); }
const renderCached = () => { const app = $('#app'), saved = app ? saveScroll(app) : {}, y = pageY(); E.cached(renderInner)(); if (app) restoreScroll(app, saved); if (Math.abs(pageY() - y) > 2) pageTo(y); };
function renderInner() {
  renderHeader();
  if (!G) { $('#app').innerHTML = ''; if (UI.tab === 'resume') $('#app').innerHTML = renderResume(); else renderPicker(); return; }
  const tabs = {home: renderHome, roster: renderRoster, trade: renderTrade, league: renderLeague, resume: renderResume};
  $('#app').innerHTML = (tabs[UI.tab] || renderHome)();
  // every tab carries the next step at the top of the page, not just the sidebar
  const a = nextAction(), hero = $('#app .hero');
  if (a && hero && UI.tab !== 'home') hero.insertAdjacentHTML('beforeend', `<button class="btn go pagenext" data-act="${a.act}" ${a.k ? `data-k="${a.k}"` : ''}><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>${esc(a.label)}</button>`);
}
function render() {
  if (GZ.view === 'menu') gzDraw();      // a save that arrives late changes what the menu offers
  NEEDSET = null; TREND = null; buildAmbig();
  if (!G) {
    renderHeader();
    if (UI.tab === 'resume') $('#app').innerHTML = renderResume(); else renderPicker();
    return;
  }
  renderCached();
  // the tie follows the team: after a switch or a reload, redraw the headshot once if it was made for another team
  if (PH.get('base') && !UI.recomposing) { UI.recomposing = true; recomposePhoto().then(ch => { UI.recomposing = false; if (ch && !$('#hiredImg')) render(); }).catch(() => { UI.recomposing = false; }); }
  // the screen's own copy of the Next action hides where the bottom bar or the sidebar already shows it
  { const nx = nextAction(); if (nx) document.querySelectorAll(`#app .hero [data-act="${nx.act}"]`).forEach(b => b.classList.add('dupnext')); }
  const key = [UI.tab, G.phase, G.step, G.season, UI.league, UI.tview || '', UI.rview].join('|');
  if (key !== UI.lastKey) {
    const stage = [G.phase, G.step, G.season].join('|');
    if (UI.lastStage && stage !== UI.lastStage) toTop();
    UI.lastKey = key; UI.lastStage = stage; animateEnter();
  }
  const hv = $$('#hdr .hstats .num').map(x => x.textContent);
  if (UI.hdrVals && !reducedMotion()) $$('#hdr .hstats .num').forEach((x, i) => { if (UI.hdrVals[i] !== undefined && UI.hdrVals[i] !== hv[i]) x.classList.add('bump'); });
  UI.hdrVals = hv;
  if (UI.celebrate && !UI.reel) { UI.celebrate = false; setTimeout(() => { confetti(); buzz([40, 60, 40, 60, 120]); }, 150); }
  if (UI.perfect && !UI.reel && !$('.cast')) { const s = UI.perfect; UI.perfect = null; setTimeout(() => perfectShow(s), 250); }
  else if (dailyDue() && !UI.reel && !$('.cast') && !$('.pfshow')) { G.daily.shown = 1; persist(); setTimeout(dayShow, 350); }
  // the latest game in view in the results strip
  $$('.rstrip').forEach(rs => { if (rs.scrollWidth > rs.clientWidth) rs.scrollLeft = rs.scrollWidth; });
  // keep the pick on the clock in view in the draft ticker
  const cur = $('.dticker .dtile.cur'); if (cur) cur.parentNode.scrollLeft = Math.max(0, cur.offsetLeft - cur.parentNode.offsetLeft - 8 - cur.offsetWidth);
}
// swipe between trade options
{ let sx = null, sy = 0;
  document.addEventListener('touchstart', e => { const b = e.target.closest('[data-swipe=opt]'); sx = b ? e.touches[0].clientX : null; sy = b ? e.touches[0].clientY : 0; }, {passive: true});
  document.addEventListener('touchend', e => { if (sx == null || !UI.opts) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { const n = clampN((UI.opts.i || 0) + (dx < 0 ? 1 : -1), 0, UI.opts.list.length - 1); if (n !== UI.opts.i) { UI.opts.i = n; optionsSheet(UI.opts.kind); } } }, {passive: true}); }
// Animations that must not be left half-run when the app goes to the background and comes back
const LIVE = new Set(), CAST_HIDE = new Set();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { CAST_HIDE.forEach(f => f()); return; }
  // back in the app: finish any reel that was running, wake the sound, redraw from the saved state
  [...LIVE].forEach(f => { try { f(); } catch (e) { /* already gone */ } });
  if (SND.ctx && SND.ctx.state !== 'running') { try { SND.ctx.resume().catch(() => {}); } catch (e) { /* next tap */ } }
  if (G && !document.querySelector('.cast, .reel')) render();
});
window.addEventListener('pageshow', e => { if (e.persisted && G) render(); });
const OPEN_BY_DEFAULT = new Set(['fapitch', 'depth']);
const foldOpen = k => { const f = (UI.folds || {})[k]; return f === undefined ? (OPEN_BY_DEFAULT.has(k) ? 'open' : '') : f ? 'open' : ''; };
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.fold) (UI.folds = UI.folds || {})[d.dataset.fold] = d.open; }, true);
// 3. the back button: closes a sheet, then goes back to Home, before it ever leaves the game
const NAV = {pushed: false};
function navMark() { if (NAV.pushed) return; try { history.pushState({inGame: 1}, ''); NAV.pushed = true; } catch (e) { /* history unavailable */ } }
window.addEventListener('popstate', () => {
  NAV.pushed = false;
  if (GZ.view === 'run' && !$('#layer .modal:not(.closing)')) { gzShow('menu'); return; }
  if (UI.ddOpen) { UI.ddOpen = null; render(); }
  else if ($('#layer .modal:not(.closing)')) { closeModal(); UI.found = null; }
  else if (G && UI.tab !== 'home') { UI.tab = 'home'; render(); toTop(); }
  if ($('#layer .modal:not(.closing)') || (G && UI.tab !== 'home')) navMark();
});
function go(tab) { UI.tab = tab; UI.found = null; if (tab !== 'home') navMark(); render(); toTop(); }

// ---------- actions ----------
function finishRegular() {
  E.simTo(18);
  E.startPlayoffs();
  if (E.inPlayoffs(G.user)) G.phase = 'playoffs';
  else { while (E.simPlayoffRound()); endSeasonIfDone(); }
}
function endSeasonIfDone() {
  const P = G.playoffs[G.season];
  if (P.champ) {
    G.phase = 'seasondone';
    if (G.season >= 2027) G.history[G.season] = {finish: E.userFinish(G.season), champ: P.champ, ovr: E.teamRating(G.user).ovr};
    G.confDone = G.confDone || {};
    if (!G.confDone[G.season]) { G.confDone[G.season] = 1; E.updateConfidence('season'); if (P.champ === G.user) { if (E.userFinish(G.season).perfect) UI.perfect = G.season; else UI.celebrate = true; } }
    G.awards = G.awards || {};
    if (!G.awards[G.season]) G.awards[G.season] = E.awards(G.season);
    recordRun(false);
    finishDaily();
  }
}
// Switch team: every team on one sheet, one tap to choose, one to confirm
function switchSheet(pick) {
  const order = ['AFC East', 'AFC North', 'AFC South', 'AFC West', 'NFC East', 'NFC North', 'NFC South', 'NFC West'];
  if (pick) {
    const t = DATA.teams[pick], same = G && pick === G.user;
    modal(`<div class="sheeth"><div><div class="kicker">New team</div><h3>${same ? `Start the ${esc(t.nick)} over?` : `Take over the ${esc(t.name)}?`}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
      <div class="swconfirm">${badge(pick)}<div><b>${esc(t.name)}</b><span class="small muted">${E.teamRating(pick).ovr} OVR · Week 1, 2026</span></div></div>
      <p class="muted">${G ? 'Your current run ends here. Finished seasons stay on your résumé.' : ''}${slotMeta('main') ? ` This also replaces your saved ${esc(DATA.teams[slotMeta('main').t].nick)} game.` : ''}</p>
      <div class="row end"><button class="btn" data-act="switchTeam">Pick another</button><button class="btn go" data-act="switchGo" data-t="${pick}">${same ? 'Start over' : `Start with the ${esc(t.nick)}`}</button></div>`);
    return;
  }
  modal(`<div class="sheeth"><div><div class="kicker">New team</div><h3>Pick a team</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="swgrid">${order.map(dv => `<div><div class="small muted">${dv}</div><div class="swrow">${Object.keys(DATA.teams).filter(t => DATA.teams[t].div === dv).sort().map(t => `<button class="swteam ${G && t === G.user ? 'cur' : ''}" data-act="switchPick" data-t="${t}" aria-label="${esc(DATA.teams[t].name)}">${badge(t)}<span>${esc(DATA.teams[t].nick)}</span></button>`).join('')}</div></div>`).join('')}</div>`, true);
}
// Your staff runs the offseason: keep the starters you can afford, sign free agents for the real holes, draft, and hand you the review
function autoOffseason() {
  if (G.phase === 'seasondone') { toOffseason(); }
  if (G.phase !== 'offseason') return;
  if (G.step === 'progress') G.step = 'resign';
  if (G.step === 'resign') {
    const d = E.depth(G.user);
    for (const rid of Object.keys(G.resign || {})) {
      const p = G.players[rid], r = G.resign[rid];
      if (!p || r.done) continue;
      const i = d[p.pos].indexOf(p), starter = i > -1 && i < E.STARTERS[p.pos], young = p.age <= 26 && (p.pot || p.ovr) >= 72;
      if ((starter || young) && r.ask <= E.capSpace(G.user) - 4) E.resignPlayer(rid, true);
    }
    E.finishResign();
  }
  if (G.step === 'fa') {
    for (let guard = 0; guard < 6 && G.fa && G.fa.wave <= 3; guard++) {
      let signed = 0;
      for (const n of E.teamNeeds(G.user).filter(x => x.level !== 'Low')) {
        if (signed >= 3) break;
        const bar = n.starters.length ? n.starters[n.starters.length - 1].ovr : 0;
        const c = E.faPool().filter(p => p.pos === n.pos && p.ovr >= bar + 2 && p.age <= 32).sort((a, b) => b.ovr - a.ovr)
          .find(p => E.faPrice(p, E.yearsFor(p)) <= E.capSpace(G.user) - 8);
        if (!c) continue;
        let r = E.faBid(c.id, E.faPrice(c, E.yearsFor(c)), E.yearsFor(c));
        const k = r && r.result === 'counter' ? (G.fa.counter || {})[c.id] : null;
        if (k && k.apy <= E.capSpace(G.user) - 8) r = E.faBid(c.id, k.apy, k.yrs);
        if (r && r.result === 'signed') signed++;
      }
      E.faEndWave();
      for (const dd of (G.fa.decisions || []).slice()) { const q = G.players[dd.id]; E.faDecide(dd.id, !!q && dd.match <= E.capSpace(G.user) - 8 && dd.match <= dd.apy * 1.15); }
    }
    E.finishFA();
  }
  if (G.step === 'draft') E.finishDraft({review: true});
  // rookie deals can tip the books over: the staff restructures first and only then releases the least useful
  if (E.capSpace(G.user) < 0) E.applyCuts(E.cutPlan());
  UI.cutSel = null; E.refreshOffers(); UI.tab = 'home'; persist(); render(); toTop();
  toast('Your staff ran the offseason. Here is how it went.');
}
// nothing about one game may leak into the next one's screens
function resetUI() {
  Object.assign(UI, {give: [], get: [], partner: null, cutSel: null, found: null, proj: null, projAll: null, tab: 'home', tview: null, ptSeen: null, nextOpp: null, cp: null, keep: null, fap: null, faRes: null, cutMine: false, cutOpen: false, declined: [], counterOf: null, blockDeals: null, opts: null, faYrs: {}, rYrs: {}, faApy: {}, faLast: {}, hdrVals: null, celebrate: false, perfect: null, statKey: null, scoreWk: undefined});
}
function loadGame(str) {
  G = E.load(str); E.attachData(DATA); resetUI();
  // the first daily (December 11) had no number and went on like any other game: it stays, as your own team
  if (G.daily && G.daily.no == null) { G.kept = 1; if (G.mode === 'daily') G.mode = 'standard'; }
  liftRules();
  if (G.phase === 'offseason' && G.step === 'camp') E.toCutdown();   // camp and the final roster are one screen now
  if (!G.start) G.start = E.snapshotFromData(DATA, G.user);
  G.offers = G.offers || []; if (!G.startedAt) G.startedAt = Date.now();
  // closed during the Super Bowl broadcast: the game was played, so the season is over
  if (G.phase === 'playoffs' && G.playoffs[G.season] && G.playoffs[G.season].champ) { endSeasonIfDone(); persist(); }
  if (G.playoffs[2026] && G.playoffs[2026].champ) recordRun(G.phase === 'final');
}
function startGame(t, seed) {
  seed = seed || (Date.now() % 2000000000) || 1;
  G = E.newGame(DATA, t, seed);
  G.startedAt = Date.now(); G.seed = seed; G.sit = `${t}:${seed}`; G.tryN = bumpTry(G.sit);
  const o = E.teamRating(t).ovr;
  G.startRank = E.teamList().filter(x => E.teamRating(x).ovr > o).length + 1;
  G.mode = UI.mode === 'worst' ? 'worst' : 'standard';
  resetUI();
  E.refreshOffers();
}
// a deal is only listed if it can be made, as is or after the one-tap fix (restructure, release, salary back)
function openFound(id, list) { UI.found = {id, list: list.map(x => { if (x.ev.ok) return x; const fix = E.dealFix(x.partner, x.give, x.get); return fix ? Object.assign({}, x, {fix, get: fix.get, ev: fix.ev}) : null; }).filter(Boolean)}; dealsSheet(id); }
// Ask around (your player) or Find trades (theirs): the deals on one sheet, the best first
function dealsSheet(id) {
  const p = G.players[id]; if (!p || !UI.found) return;
  const mine = p.tm === G.user, list = UI.found.list;
  const deal = (x, i) => `<div class="offer slim"><div class="offerh">${badge(x.partner, 1)}<div><b>${esc(G.teams[x.partner].name)}</b>${x.label && !mine ? `<div class="small muted">${esc(x.label.split(' · ')[0])}</div>` : ''}</div>${fairTag(x.ev.fair)}</div>
    <div class="offerb"><div><div class="lbl">You get</div>${x.get.map(assetMini).join('')}</div><div><div class="lbl">You send</div>${x.give.map(assetMini).join('')}</div></div>
    ${coachLine(E.coachTake(x.give, x.get))}
    ${x.fix && x.fix.steps.length ? `<div class="small planline fixline"><b>To make it work:</b> ${esc(x.fix.steps.join('; '))}</div>` : ''}
    <div class="row end"><button class="btn sm ghost" data-act="loadFound" data-i="${i}">Edit</button><button class="btn sm go" data-act="proposeFound" data-i="${i}">${x.fix && x.fix.steps.length ? 'Fix it and trade' : 'Make this trade'}</button></div></div>`;
  modal(`<div class="sheeth"><div><div class="kicker">${mine ? 'What teams would give' : 'Deals his team would take'}</div><h3>${esc(p.n)}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
    <div class="dealhead">${face(p, 'sm')}<span class="small muted">${p.pos} · ${Math.floor(p.age)} · <b class="${inCamp(p) ? '' : oc(p.ovr)}">${ovrNum(p)}</b> · ${money(p.cap)} thru ${p.end}</span><button class="linkbtn" data-act="player" data-id="${esc(p.id)}">Player card</button></div>
    ${mine ? wantPicker('shopWant', UI.shopWant || 'any') : ''}
    <div class="offers">${list.length ? list.map(deal).join('') : (mine ? `<div class="nobite"><b>Nobody wants him right now.</b><span class="small muted">${esc(E.whyNoMarket(p.id, UI.shopWant || 'any'))}</span></div>` : `<div class="nobite"><b>No deal his team would take right now.</b><span class="small muted">${esc(E.whyNoDeal(p.id))}</span></div>`)}</div>
    <div class="row end dealmore">${mine
      ? `<button class="btn ghost" data-act="blockToggle" data-id="${esc(p.id)}">${E.blockOf().ids.includes(p.id) ? 'Take him off the block' : 'Put him on the trade block'}</button>${list.length >= 2 ? `<button class="btn" data-act="bidWar" data-id="${esc(p.id)}">Start a bidding war</button>` : ''}`
      : `<button class="btn ghost" data-act="tradeFor" data-id="${esc(p.id)}">Build the deal yourself</button>`}</div>`, true);
}

// Anything that skips ahead more than one game, closes trades, or lets the computer decide for you asks first,
// and says exactly what it will skip.
const TIME_ACTS = new Set(['playOn', 'playWeek', 'toDeadline', 'simRest', 'poNext', 'poSkip', 'poRun', 'offseason', 'toResign', 'keepGo', 'faGo', 'toDraft', 'toMyPick', 'draftNext', 'draftP', 'finishDraft', 'toCamp', 'startYear']);
const closeTrades = go => G.phase === 'deadline' && !noTrades() ? {title: `Play Week ${G.week + 1} and close trades?`, warn: true, body: `This is the trade deadline. Once you play, trades close until the offseason.${offerCount() ? ` Your ${offerCount()} offer${offerCount() !== 1 ? 's' : ''} will expire.` : ''}`, go} : null;
const BIG = {
  playOn: () => closeTrades('Play'),
  simRest: () => { const n = 18 - G.week, open = !noTrades() && (G.phase === 'deadline' || G.week < E.DEADLINE_WEEK), offers = offerCount();
    return {title: open ? 'Skip the trade deadline?' : `Sim the last ${n} weeks?`, warn: open,
      body: `Plays Weeks ${G.week + 1} to 18 without stopping.${open ? ` Trades close after Week ${E.DEADLINE_WEEK} and do not reopen until the offseason.` : ''}${offers ? ` Your ${offers} offer${offers !== 1 ? 's' : ''} will expire.` : ''}`, go: 'Sim to Week 18'}; },
  playWeek: () => closeTrades(`Play Week ${G.week + 1}`),
  poSkip: () => { const P = G.playoffs[G.season], alive = P && !Object.prototype.hasOwnProperty.call(P.elim, G.user); return alive ? {title: 'Sim the rest of the playoffs?', body: 'Your games are simmed too, all the way to the Super Bowl or until you are knocked out.', go: 'Sim to the end'} : null; },
  toDraft: () => { if (!G.fa || G.fa.wave > 3) return null; const d = E.depth(G.user), empty = E.POS_ORDER.filter(pos => d[pos].length < E.STARTERS[pos]);
    return {title: 'Leave free agency early?', warn: empty.length > 0, body: `Wave ${G.fa.wave} of 3 is still open. The players left sign elsewhere.${empty.length ? ` You still have no starter at ${empty.join(', ')}.` : ''}`, go: 'Go to the draft'}; },
  runback: () => ({title: 'Start over?', warn: true, body: `This run ends here and you go back to Week 1 of 2026 with the ${G.teams[G.user].nick}. Your report card stays in your résumé.`, go: 'Start over'}),
  finishDraft: () => { const D = G.draft; if (!D) return null; const left = D.order.slice(D.at).filter(o => o.owner === G.user).length; return left ? {title: `Auto-draft your ${left} pick${left !== 1 ? 's' : ''}?`, body: 'The computer picks the best player left for you every time, and the draft ends.', go: 'Auto-draft'} : null; },
};
function askFirst(c, el) {
  const keep = Object.entries(el.dataset).map(([k, v]) => `data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${esc(v)}"`).join(' ');
  modal(`${vban(c.warn ? 'warn' : 'info', c.title, c.body)}
    <div class="row end"><button class="btn ghost" data-act="closeModal">Not yet</button><button class="btn go" ${keep} data-force="1">${esc(c.go)}</button></div>`);
}
const ADVANCE = new Set(['playOn', 'playWeek', 'simRest', 'toDeadline', 'poRun', 'poNext', 'poSkip', 'startYear', 'toDraft', 'keepGo', 'faGo', 'toMyPick', 'toResign', 'finishDraft', 'toCamp', 'simWeeks', 'simTo']);
let lastAdvance = 0, lastAdvA = '';
document.addEventListener('click', e => {
  if (UI.guide != null && !e.target.closest('#guide')) showGuide(null);
  if (UI.ddOpen && !e.target.closest('.dd')) { UI.ddOpen = null; if (!e.target.closest('[data-act],[data-tab]')) { render(); return; } }
  const tb = e.target.closest('[data-tab]');
  if (tb && tb.dataset.tab === 'trade') markFirst('offers');
  if (tb && !tb.closest('[data-act]')) { closeModal(); go(tb.dataset.tab); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.act === 'closeModal' && e.target.closest('[data-stop]') && !e.target.closest('button')) return;
  if (el.disabled) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (el.classList.contains('go')) sfx('tap');
  if (a === 'needPos' || a === 'needsSheet') markFirst('need'); else if (a === 'openInbox' || a === 'tradeTab') markFirst('offers'); else if (a === 'matchSheet') markFirst('plan');
  const fromSheet = el.closest('#layer .sheet');
  if (fromSheet && SHEET_NAV.has(a)) UI.pushSheet = {html: fromSheet.innerHTML, wide: fromSheet.classList.contains('wide')};
  else if (a !== 'sheetBack') UI.pushSheet = null;
  if (BIG[a] && !el.dataset.force) { const c = BIG[a](el); if (c) { askFirst(c, el); return; } }
  // one tap moves the season once: the same button tapped again while the first tap is still landing is ignored
  if (ADVANCE.has(a)) { const now = Date.now(); if (a === lastAdvA && now - lastAdvance < 600) return; lastAdvance = now; lastAdvA = a; }
  if (BIG[a] && el.dataset.force && el.closest('#layer')) closeModal();     // you said yes: the question goes away before it runs
  if (TIME_ACTS.has(a) && G) G.newsMark = (G.news || []).length;
  if (a === 'seg' && el.dataset.go && el.closest('#layer')) closeModal();
  switch (a) {
    case 'sheetBack': { const prev = (UI.sheetStack || []).pop(); if (!prev) { closeModal(); return; } UI.backing = true; UI.pushSheet = null; modal(prev.html.replace(/<div class="sbackbar">[\s\S]*?<\/div>/, '').replace(/<button class="sback"[^>]*>‹ Back<\/button>/, ''), prev.wide); return; }
    case 'pick': {
      const t = el.dataset.t;
      modal(`<div class="sheeth"><div><div class="kicker">Take the job</div><h3>Run the ${esc(DATA.teams[t].name)}?</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${(() => { E.newGame(DATA, t, 1); const r = E.teamRating(t), qb = r.d.QB[0], rank = E.teamList().filter(x => E.teamRating(x).ovr > r.ovr).length + 1, cap = E.G.cap[2026] - E.payroll(t); const goal = [[4, 'Win it all'], [10, 'Deep run'], [18, 'Playoffs'], [25, 'Winning record'], [32, 'Show progress']].find(g => rank <= g[0])[1]; return `<div class="kpis pickkpis"><div><b class="num ${oc(r.ovr)}">${r.ovr}</b><span>OVR · #${rank}</span></div><div><b class="num">${money(cap)}</b><span>Cap space</span></div><div><b>${esc(goal)}</b><span>Owner expects</span></div></div>${qb ? `<p class="small muted">QB ${esc(qb.n)} (${qb.ovr})</p>` : ''}`; })()}${slotMeta('main') ? `<p class="small warn">This replaces your saved ${esc(DATA.teams[slotMeta('main').t].nick)} game.</p>` : ''}<div class="row end"><button class="btn" data-act="closeModal">Back</button><button class="btn go" data-act="confirmPick" data-t="${t}">Take the job</button></div>`);
      return;
    }
    case 'confirmPick': { dropSlot('main'); startGame(el.dataset.t); closeModal(); toTop(); let seen = false; try { seen = localStorage.getItem('21-0-guide') === '1'; localStorage.setItem('21-0-guide', '1'); } catch (e) { /* storage unavailable */ } seenOnb(); if (!seen) G.first = {}; persist(); render(); hiredSheet(false); return; }
    case 'runback': { const t = G.user; runBack(); toast(`Back to Week 1 with the ${DATA.teams[t].nick}. Try ${G.tryN}.`); toTop(); break; }
    case 'resume': openSaved().catch(saveBroke); return;
    case 'closeModal': closeModal(); UI.found = null; if (UI.hiredGuide) { UI.hiredGuide = false; setTimeout(() => showGuide(0), 300); } return;
    case 'faSheet': faSheet(el.dataset.k); return;
    case 'flexMove': { const p = G.players[id], back = !el.dataset.k, from = back ? (G.flex || {})[id] : p.pos; E.setFlex(id, el.dataset.k || null); persist(); render(); depthModal(back ? from : el.dataset.k); toast(back ? `${p.n} is back at ${p.pos}.` : `${p.n} now plays ${el.dataset.k}.`); return; }
    case 'ownerSheet': ownerSheet(); return;
    case 'fansSheet': fansSheet(); return;
    case 'hofSheet': hofSheet(); return;
    case 'bannerWall': bannerWall(); return;
    case 'gmSheet': gmSheet(); return;
    case 'weeklyBoard': weeklyBoard(); return;
    case 'weeklyStart': beginSide(() => { startWeekly(); return `${G.weekly.n}: try ${G.tryN}.`; }); return;
    case 'gz': gzAct(el.dataset.k, el); return;
    case 'dailyBoard': dailyBoard(); return;
    case 'dailyShare': shareDaily(); return;
    case 'dayShow': dayShow(); return;
    case 'backMain': backToMain(); return;
    case 'firstDone': delete G.first; break;
    case 'keepDaily': G.kept = 1; G.mode = 'standard'; toOffseason(); E.refreshOffers(); toast(`The ${G.teams[G.user].nick} are yours. On to ${G.season}.`); break;
    case 'vsShare': shareVs(); return;
    case 'vsStart': { const P = UI.vsIn; if (!P) return; UI.vsIn = null; beginSide(() => { startVs(P); return `Beat ${P.s}. Try ${G.tryN}.`; }); return; }
    case 'tagIt': { const r = E.tagPlayer(id, el.dataset.k); toast(r.msg); if (r.ok) { persist(); render(); } return; }
    case 'previewSheet': previewSheet(); return;
    case 'pressSheet': pressSheet(); return;
    case 'pressAns': { const fx = E.answerPress(+el.dataset.k); persist(); closeModal(); render(); if (fx) toast([fx.chem ? `Locker room ${fx.chem > 0 ? '+' : ''}${fx.chem}` : '', fx.conf ? `Owner ${fx.conf > 0 ? '+' : ''}${fx.conf}` : '', fx.fans ? `Fans ${fx.fans > 0 ? '+' : ''}${fx.fans}` : ''].filter(Boolean).join(' · ') || 'Noted.'); return; }
    case 'goalsSheet': goalsSheet(); return;
    case 'takeSalary': { const L = E.salaryBackSet(UI.partner, UI.give, UI.get); if (L) { UI.get.push(...L); toast(`Added ${L.map(id => G.players[id].n).join(' and ')}: ${L.length > 1 ? 'their salaries fix' : 'his salary fixes'} their cap.`); } break; }
    case 'coachPlan': coachSheet(id); return;
    case 'setPlan': setPlanDone(id, el.dataset.k); return;
    case 'restructure': { const r = E.restructure(id); if (r) { persist(); render(); openPlayer(id); toast(`${money(r.save)} of cap room now.`); } return; }
    case 'leagueTrades': leagueTradesSheet(); return;
    case 'wireSheet': wireSheet(); return;
    case 'bidWar': bidSheet(id); return;
    case 'bidTake': { const w = UI.bidWin; if (!w) return; const r = E.doTrade(w.t, w.give, w.get, 'accepted'); closeModal(); if (r.ok) { persist(); render(); tradePopup(w.t, w.give, w.get, 'Sold to the highest bidder'); return; } popup('Trade', 'It fell apart', vban('no', 'No deal', r.issues[0] || 'Something changed.')); return; }
    case 'captSheet': captSheet(el.dataset.k); return;
    case 'captSet': { E.setCaptain(el.dataset.k, id); persist(); render(); captSheet(el.dataset.k); toast(`${G.players[id].n} wears the C.`); return; }
    case 'optYes': case 'optNo': { const p = G.players[id]; if (E.decideOption(id, a === 'optYes')) toast(a === 'optYes' ? `${p.n} is signed through ${p.end}.` : `Declined. ${p.n} plays out ${G.season}.`); break; }
    case 'matchSheet': matchSheet(); return;
    case 'hireSheet': hireSheet(el.dataset.k); return;
    case 'projSheet': projSheet(); return;
    case 'staffSheet': modal(`<div class="sheeth"><div><div class="kicker">${esc(G.teams[G.user].name)}</div><h3>Coaching staff</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${staffView()}`, true); return;
    case 'hire': { const r = E.hireCoach(el.dataset.k, id); if (!r.ok) { toast(r.msg); return; } persist(); closeModal(); render(); toast(r.msg); return; }
    case 'gpSet': { const N = UI.nextOpp; if (!N) return; const P = planNow(N.opp); const nx = {off: P.off, def: P.def, agg: P.agg}; nx[el.dataset.k] = el.dataset.v; E.setGamePlan(nx.off, nx.def, P.lock, nx.agg); persist(); matchSheet(); render(); return; }
    case 'gpCoach': { E.setGamePlan(null); persist(); matchSheet(); render(); toast('Your coach calls the plan.'); return; }
    case 'gpLock': { const N = UI.nextOpp; if (!N) return; const P = planNow(N.opp); E.setGamePlan(P.off, P.def, el.checked, P.agg); persist(); toast(el.checked ? 'Your plan stays until you change it.' : 'Your coach makes a new plan each week.'); return; }
    case 'chemSheet': chemSheet(); return;
    case 'requestSheet': requestSheet(id); return;
    case 'inboxSheet': inboxSheet(); return;
    case 'menu': menuSheet(); return;
    case 'noop': toast('Free agency opens during the season and in the offseason.'); return;
    case 'tradeTab': closeModal(); UI.tview = null; go('trade'); return;
    case 'requestTalk': { const r = E.requestTalk(id); persist(); render(); if (!r) return; popup('Trade request', r.ok ? 'He is staying' : 'He still wants out', vban(r.ok ? 'yes' : 'no', r.ok ? `${G.players[id].n} took back his request` : 'The talk went nowhere', r.ok ? 'The room settles down a little.' : 'Shop him or tell him no. You only get one talk.')); return; }
    case 'requestRefuse': { E.requestRefuse(id); persist(); render(); popup('Trade request', 'You told him no', vban('warn', `${G.players[id].n} is staying`, 'The room took a hit, and he will play a little flat for a few weeks.')); return; }
    case 'depthSheet': modal(`<div class="sheeth"><h3>Your team</h3><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${teamPanel(null).replace('<details class="fold dfold" data-fold="depth" ', '<details class="fold dfold" open ')}`, true); return;
    case 'injurySheet': injurySheet(); return;
    case 'midSign': { const r = E.signMidseason(id); if (!r.ok) { toast(r.msg); return; } persist(); render(); signPopup(id, r.price, 1); return; }
    case 'posFilter': UI[el.dataset.k] = el.dataset.v; if (el.dataset.k === 'faSheetPos') { faSheet(); return; } if (el.dataset.k === 'tposBlock' && $('#layer .modal:not(.closing)')) { blockAddSheet(); return; } if (el.dataset.k === 'tfPos' && $('#layer .modal:not(.closing)')) { const l = $('#findlist'); if (l) { l.innerHTML = finderList(); document.querySelectorAll('#layer [data-k=tfPos]').forEach(b => b.classList.toggle('on', b.dataset.v === UI.tfPos)); } return; } break;
    case 'tPartner': UI.partner = el.dataset.t || null; UI.get = []; UI.tposGet = 'ALL'; UI.tview = UI.partner ? 'make' : null; toTop(); break;
    case 'tradeHome': UI.tview = null; UI.partner = null; UI.give = []; UI.get = []; toTop(); break;
    case 'tradeTeams': UI.tview = 'teams'; toTop(); break;
    case 'scrollOffers': { UI.tview = null; go('trade'); setTimeout(() => { const o = document.getElementById('offersfor'); if (o) o.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60); return; }
    case 'blockAccept': case 'blockEdit': {
      const x = ((UI.blockDeals || {})[id] || [])[+el.dataset.i]; if (!x) return;
      if (a === 'blockEdit') { UI.partner = x.partner; UI.give = x.give.slice(); UI.get = x.get.slice(); UI.tview = 'make'; break; }
      const r = x.fix ? E.makeFixed(x.partner, x.give, x.get) : E.doTrade(x.partner, x.give, x.get); if (r.ok) { if (E.blockOf().ids.includes(id)) E.toggleBlock(id); persist(); render(); tradePopup(x.partner, x.give, x.get, 'Trade block deal'); return; }
      toast(r.issues[0] || 'That deal fell apart.'); break;
    }
    case 'cutOpen': UI.cutOpen = true; break;
    case 'tradeUpOpen': UI.tradeUpOpen = true; break;
    case 'dockMore': UI.dockMore = !UI.dockMore; break;
    case 'lgMore': UI.lgMore = !UI.lgMore; break;
    case 'box': boxSheet(+el.dataset.s, el.dataset.k); return;
    case 'boxSide': if (UI.boxAt) boxSheet(UI.boxAt.s, UI.boxAt.k, el.dataset.k); return;
    case 'scoreWk': UI.scoreWk = isNaN(+el.dataset.k) ? el.dataset.k : +el.dataset.k; break;
    case 'modeSheet': modal(`<div class="sheeth"><div><div class="kicker">Optional</div><h3>Pick a mode</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div><div class="helplist">${Object.entries(MODES).map(([k, v]) => `<button class="modeopt ${(UI.mode || 'standard') === k ? 'on' : ''}" data-act="setMode" data-k="${k}"><b>${esc(v[0])}</b><span>${esc(v[1])}</span></button>`).join('')}</div>`, true); return;
    case 'setMode': UI.mode = el.dataset.k; closeModal(); renderPicker(); renderHeader(); return;
    case 'tAll': UI[el.dataset.k] = !UI[el.dataset.k]; break;
    case 'capRoom': capRoomSheet(); return;
    case 'capBook': capBookSheet(); return;
    case 'fixCap': { const r = E.fixCap(); persist(); render();
      popup('Cap room', r.ok ? 'Under the cap' : 'Still over the cap', `${vban(r.ok ? 'yes' : 'warn', r.ok ? `${money(E.capSpace(G.user))} of room now` : `${money(-E.capSpace(G.user))} still over`, r.restr.length ? `Restructured ${r.restr.join(', ')}. Their cap hits move into later years.` : 'No contracts left to restructure.')}${r.ok ? '' : '<div class="row"><button class="btn go" data-act="capRoom">Choose who to cut</button></div>'}`, r.ok ? 'win' : '');
      return; }
    case 'cutNow': { const p = G.players[id]; if (!p) return; const back = undoable(); const dead = E.cutPlayer(id); toast(`Released ${p.n}. Cap space is now ${money(E.capSpace(G.user))}${dead ? ` (${money(dead)} dead money)` : ''}.`, back); persist(); render(); capRoomSheet(); return; }
    case 'blockWant': E.setBlockWant(el.dataset.k); persist(); break;
    case 'blockAddSheet': blockAddSheet(); return;
    case 'relivePerfect': perfectShow(G.season); return;
    case 'dMore': UI.dShow = (UI.dShow || 30) + 30; break;
    case 'faMore': UI.faShow = (UI.faShow || 15) + 15; break;
    case 'rsAll': UI.rsAll = true; break;
    case 'stance': {
      const v = E.stanceOf() === el.dataset.k ? null : el.dataset.k; E.setStance(v);
      if (v) { const before = (G.offers || []).map(o => o.id); E.refreshOffers(); const n = (G.offers || []).filter(o => !before.includes(o.id) && o.kind !== 'block').length; toast(v === 'buy' ? `You are buying. ${n ? `${n} new offer${n !== 1 ? 's' : ''}.` : 'Sellers will call.'}` : v === 'sell' ? `You are selling. ${n ? `${n} new offer${n !== 1 ? 's' : ''}.` : 'Contenders will call.'}` : 'Standing pat.'); }
      persist(); break; }
    case 'shopVets': {
      const B = E.blockOf(), L = E.sellCandidates().filter(p => !B.ids.includes(p.id));
      for (const p of L) E.toggleBlock(p.id);
      B.want = 'picks'; persist(); render();
      setTimeout(() => { const s = [...document.querySelectorAll('.tradeflow section')].find(x => /Your trade block/.test(x.textContent)); if (s) s.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 80);
      toast(`${L.length} veteran${L.length !== 1 ? 's' : ''} on the block, asking for picks. Offers show under each one.`); return; }
    case 'scrollUpgrade': { const s = [...document.querySelectorAll('.tradeflow section')].find(x => /Upgrade a position/.test(x.textContent)); if (s) s.scrollIntoView({behavior: 'smooth', block: 'start'}); return; }
    case 'finderSheet': finderSheet(); return;
    case 'leagueBlockSheet': leagueBlockSheet(); return;
    case 'offersAll': UI.offersAll = !UI.offersAll; break;
    case 'bpMore': UI.bpOpen = Object.assign({}, UI.bpOpen, {[id]: 1}); break;
    case 'blockPick': { const p = G.players[id]; if (!p) return; if (!E.blockOf().ids.includes(id)) E.toggleBlock(id); closeModal(); persist(); render();
      const n = E.cached(() => E.shopPlayer(id, E.blockOf().want))().length;
      toast(n ? `${p.n} is on the block. The best offers are right under him.` : `${p.n} is on the block. Nobody bit yet: ${E.whyNoMarket(id, 'any')}`);
      setTimeout(() => { const s = [...document.querySelectorAll('.tradeflow section')].find(x => /Your trade block/.test(x.textContent)); if (s) s.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 80); return; }
    case 'blockToggle': {
      const p = G.players[id]; if (!p) return;
      const on = E.toggleBlock(id);
      if (on) {
        const n = E.cached(() => E.shopPlayer(id, E.blockOf().want))().length;
        toast(n ? `${p.n} is on the block. ${n} team${n !== 1 ? 's' : ''} made offers: they are under him on your trade block.` : `${p.n} is on the block. Nobody bit yet: ${E.whyNoMarket(id, 'any')}`);
      } else { G.offers = (G.offers || []).filter(o => !(o.kind === 'block' && o.give.includes(id))); toast(`${p.n} is off the block.`); }
      persist(); if ($('#layer .pchead')) openPlayer(id); render(); return;
    }
    case 'shopWant': { UI.shopWant = el.dataset.k; const fid = UI.found && UI.found.id; if (fid) openFound(fid, E.shopPlayer(fid, UI.shopWant)); return; }
    case 'help': helpSheet(el.dataset.k || helpKey()); return;
    case 'guideNext': showGuide(UI.guide + 1); return;
    case 'guideSkip': showGuide(null); return;
    case 'guide': closeModal(); toTop(); UI.tab = 'home'; render(); setTimeout(() => showGuide(0), 120); return;
    case 'gmLevel': gmSheetLevel(); return;
    case 'shot': pickShot(el.dataset.k); return;
    case 'toShot': { const c = $('#app .shotcard'), fd = c && c.closest('details'); if (fd) fd.open = true; if (c) c.scrollIntoView({behavior: calm() ? 'auto' : 'smooth', block: 'center'}); return; }
    case 'party': { const p = FUN.PARTY.find(x => x[0] === el.dataset.k); if (!p || lvl().n < p[2]) return; XP.style = p[0]; xpSave(); gmSheetLevel(); sfx('big'); party(90); return; }
    case 'fx': FX.on = !FX.on; try { localStorage.setItem('21-0-fx', FX.on ? 'on' : 'off'); } catch (e) { /* storage unavailable */ } document.body.classList.toggle('calm', !FX.on); gmSheetLevel(); return;
    case 'soundLv': SND.on = !SND.on; try { localStorage.setItem('21-0-sound', SND.on ? 'on' : 'off'); } catch (e) { /* storage unavailable */ } if (SND.on) sfx('tap'); gmSheetLevel(); return;
    case 'reveal': case 'revealAll': {
      const F = funOf(), L = a === 'reveal' ? [G.players[id]].filter(Boolean) : ((G.camp || {}).rookies || []).map(x => G.players[x]).filter(p => p && p.tm === G.user && !(F.rev || {})[p.id]);
      if (!L.length) return; F.rev = F.rev || {}; const hit = L.filter(p => p.proj && p.ovr > p.proj[1]);
      L.forEach(p => { F.rev[p.id] = 1; }); persist(); render(); L.forEach(p => { const r = document.querySelector(`#app .prow[data-id="${CSS.escape(p.id)}"]`); if (r) r.classList.add('flipin'); });
      if (hit.length) { sfx('big'); buzz([20, 30, 50]); party(70); announce(give([], hit.map(() => 'gem'))); } else sfx(L.some(p => p.proj && p.ovr < p.proj[0]) ? 'groan' : 'win'); return;
    }
    case 'sound': SND.on = !SND.on; try { localStorage.setItem('21-0-sound', SND.on ? 'on' : 'off'); } catch (e) { /* storage unavailable */ } if (SND.on) sfx('tap'); if ($('.helpfoot')) helpSheet(helpKey()); return;
    case 'seg': UI[el.dataset.seg] = el.dataset.k; if (el.dataset.seg === 'league') UI.lgMore = false; if (el.dataset.go) { go(el.dataset.go); return; } render(); return;
    case 'rview': UI.rview = el.dataset.k; go('roster'); return;
    case 'rpos': UI.rosterPos = el.dataset.k; render(); return;
    case 'player': e.stopPropagation(); openPlayer(id); return;   // the sheet you came from keeps its deals for Back
    case 'needPos': needModal(el.dataset.pos); return;
    case 'depthPos': depthModal(el.dataset.pos); return;
    case 'depthOpen': closeModal(); setTimeout(() => depthModal(el.dataset.k), 60); return;
    case 'coachDepthToggle': E.setCoachDepth(el.checked); persist(); { const m = $('#layer .modal .sheeth h3'); if (m) depthModal(m.textContent); } return;
    case 'depthMove': {
      const pos = el.dataset.pos, L = E.depth(G.user)[pos].map(p => p.id), i = L.indexOf(id), j = i + (+el.dataset.d);
      if (i < 0 || j < 0 || j >= L.length) return;
      [L[i], L[j]] = [L[j], L[i]]; E.setDepth(pos, L); persist(); depthModal(pos); render(); return;
    }
    case 'depthReset': E.setDepth(el.dataset.pos, []); persist(); depthModal(el.dataset.pos); render(); return;
    case 'playWeek': { const w = G.week + 1, k = `${G.season}-${w}`; if (!el.dataset.pt && G.phase !== 'playoffs' && UI.ptSeen !== k) { UI.ptSeen = k; if (primeIntro(w)) return; } playWeek(!!el.dataset.watch); return; }
    case 'toDeadline': if ((G.phase !== 'season' && G.phase !== 'preseason') || G.week >= E.DEADLINE_WEEK) return; G.phase = 'season'; UI.tview = null; simWithReel(`${G.season} · Weeks ${G.week + 1}-${E.DEADLINE_WEEK}`, () => { E.simTo(E.DEADLINE_WEEK); G.phase = noTrades() ? 'season' : 'deadline'; E.updateConfidence('deadline'); E.refreshOffers(); UI.proj = null; }); return;
    case 'simRest': if (G.phase !== 'season' && G.phase !== 'deadline' && G.phase !== 'preseason') return; if (G.phase === 'preseason') G.phase = 'season'; UI.give = []; UI.get = []; G.offers = []; simWithReel(`${G.season} · Weeks ${G.week + 1}-18`, () => { finishRegular(); UI.tab = 'home'; }); return;
    case 'poNext': {
      if ($('.cast')) return;                                   // one game on screen at a time
      // your playoff game plays out drive by drive; when you are out, the round just sims
      const P = G.playoffs[G.season], alive = P && !Object.prototype.hasOwnProperty.call(P.elim, G.user), mark = (G.injLog || []).length, rn = E.ROUND_NAMES[P.round];
      if (!alive) { simWithReel(`${G.season} playoffs`, () => { E.simPlayoffRound(); endSeasonIfDone(); }); return; }
      funOf(); const odds = nextOdds(), call = G.fun.shot && G.fun.shot.key === shotKey() ? FUN.shot(G.fun.shot.id) : null;
      const games = E.simPlayoffRound() || [], g = games.find(x => x.a === G.user || x.h === G.user), haul = collect(odds);
      persist();
      watchGame(g, rn, () => { endSeasonIfDone(); persist(); render(); announce(haul, haul.items.some(x => / win$/.test(x.t)) ? `${rn} won` : 'Season over'); injuryPopup(mark); }, odds, call);
      return;
    }
    case 'poRun': simWithReel(`${G.season} playoffs`, () => { const P = G.playoffs[G.season]; while (!P.champ && P.round < 3 && !Object.prototype.hasOwnProperty.call(P.elim, G.user)) E.simPlayoffRound(); endSeasonIfDone(); }); return;
    case 'poSkip': simWithReel(`${G.season} playoffs`, () => { while (E.simPlayoffRound()); endSeasonIfDone(); }); return;
    case 'keepGoing': G.reported = true; G.phase = 'seasondone'; UI.tview = null; toOffseason(); E.refreshOffers(); toast(`On to ${G.season}. Your report card is saved; you get a new one when this season ends.`); break;
    case 'offseason': UI.tview = null; toOffseason(); E.refreshOffers(); break;
    case 'final': G.reported = true; (G.reportedSeasons = G.reportedSeasons || {})[G.season] = 1; G.phase = 'final'; recordRun(true); if ([2026, 2027].some(y => G.history[y] && G.history[y].finish && G.history[y].finish.perfect)) UI.celebrate = true; break;
    case 'toResign': G.step = 'resign'; E.refreshOffers(); break;
    case 'rookieReport': draftRecap(); return;
    case 'letgo': E.resignPlayer(id, false); closeModal(); break;
    case 'faSign': {
      const p = G.players[id]; if (!p) return;
      const yrs = E.yearsFor(p), r = E.faBid(id, E.faPrice(p, yrs), yrs);
      if (r.result === 'signed') { persist(); render(); signPopup(id, r.apy, r.yrs); return; } toast(r.msg);
      break;
    }
    case 'faBid': case 'faTake': {
      const p = G.players[id]; if (!p) return;
      const c = (G.fa.counter || {})[id], yrs = a === 'faTake' && c ? c.yrs : UI.faYrs[id] || E.yearsFor(p), v = a === 'faTake' && c ? c.apy : +el.dataset.v;
      UI.faLast = UI.faLast || {}; UI.faLast[id] = v; UI.faApy[id] = null;
      const r = E.faBid(id, v, yrs); faTalk(id, a === 'faTake' ? `Deal at ${money(v)} × ${yrs} yr.` : `${money(v)} a year for ${yrs} year${yrs !== 1 ? 's' : ''}.`, r.result === 'signed' ? null : r); persist(); render();
      if (r.result === 'signed') { signPopup(id, r.apy, r.yrs); return; }
      faModal(id);
      return;
    }
    case 'faMid': { const p = G.players[id]; if (!p) return; const c = (G.fa.counter || {})[id], yrs = c ? c.yrs : UI.faYrs[id] || E.yearsFor(p), v = +el.dataset.v;
      UI.faLast = UI.faLast || {}; UI.faLast[id] = v; UI.faApy[id] = null;
      const r = E.faBid(id, v, yrs); faTalk(id, `Let's meet in the middle: ${money(v)} a year.`, r.result === 'signed' ? null : r); persist(); render();
      if (r.result === 'signed') { signPopup(id, r.apy, r.yrs); return; }
      faModal(id); return; }
    case 'faAfford': UI.faAfford = !UI.faAfford; break;
    case 'faOpen': faModal(id); return;
    case 'faPitch': { const r = E.faMeet(id, el.dataset.k); faTalk(id, (E.PITCHES[el.dataset.k] || [''])[0], r); persist(); render(); faModal(id); return; }
    case 'faYrs': UI.faYrs[id] = +el.dataset.k; UI.faApy[id] = null; faModal(id); return;
    case 'faQuick': { const p = G.players[id], yrs = UI.faYrs[id] || E.yearsFor(p); UI.faApy[id] = Math.round(E.faPrice(p, yrs) * +el.dataset.k * 10) / 10; faModal(id); return; }
    case 'apyStep': { const i = $('#apy-' + id); if (!i) return; i.value = Math.max(1, Math.round((+i.value + +el.dataset.d) * 10) / 10); i.dispatchEvent(new Event('input', {bubbles: true})); return; }
    case 'faSubmit': {
      const p = G.players[id], yrs = UI.faYrs[id] || (G.fa.offers[id] && G.fa.offers[id].yrs) || E.yearsFor(p);
      const v = +($('#apy-' + id) || {}).value; if (!(v > 0)) { toast('Enter a yearly salary.'); return; }
      UI.faLast = UI.faLast || {}; UI.faLast[id] = v; UI.faApy[id] = null;
      const r = E.faBid(id, v, yrs); faTalk(id, `${money(v)} a year for ${yrs} year${yrs !== 1 ? 's' : ''}.`, r.result === 'signed' ? null : r); persist(); render();
      if (r.result === 'signed') signPopup(id, r.apy, r.yrs); else faModal(id);
      return;
    }
    case 'faCancel': E.faCancel(id); toast('Bid withdrawn.'); if ($('#layer .modal:not(.closing)')) { render(); faModal(id); return; } break;
    case 'faWait': { const p = G.players[id], yrs = UI.faYrs[id] || E.yearsFor(p); const r = E.faOffer(id, +el.dataset.v, yrs); persist(); render();
      if (r.signed) { signPopup(id, +el.dataset.v, yrs); return; } faModal(id, r.msg, r.ok ? 'info' : 'warn'); return; }
    case 'faMatch': case 'faPass': {
      const d = (G.fa.decisions || []).find(x => x.id === id), r = E.faDecide(id, a === 'faMatch'), p = G.players[id];
      persist(); render();
      if (p && p.tm === G.user) signPopup(id, p.cap, p.end - G.season + 1); else if (p && d) popup('Free agency', `${esc(p.n)} signed with the ${esc(G.teams[p.tm].nick)}`, `<div class="signhero">${face(p, 'xl')}<div><div class="kicker">${p.pos} · ${p.ovr} OVR</div><b class="num">${money(p.cap)} × ${p.end - G.season + 1} yr</b><div class="small muted">${a === 'faMatch' ? esc(r.msg) : 'You let him go.'}</div></div></div>`);
      return;
    }
    case 'faGo': {
      const F = faPlan(), w = G.fa.wave, got = [], miss = []; if (w > 3) return;
      if (F.on.length && F.left < 0) { toast(`Your shortlist is ${money(-F.left)} over your cap space. Switch someone off.`); return; }
      for (const x of F.on) { const p = G.players[x.id], yrs = E.yearsFor(p); (E.faBid(x.id, E.faPrice(p, yrs), yrs).result === 'signed' ? got : miss).push(x.id); }
      const r = E.faEndWave(); UI.fap = null;
      UI.faRes = {s: G.season, wave: w, now: G.fa.wave, got: [...got, ...r.you.map(x => x.id)], miss, lost: r.lost, notable: r.notable || []};
      if (got.length) { sfx('deal'); buzz(30); party(30 + got.length * 20); }
      persist(); render(); toTop(); return;
    }
    case 'fapTog': { const x = faPlan().rows.find(y => y.id === id); if (x) x.on = !x.on; sfx('tap'); break; }
    case 'fapSwap': { const x = faPlan().rows[+el.dataset.i]; if (!x) return; const st = E.depth(G.user)[x.pos][E.STARTERS[x.pos] - 1], L = faTargets(x.pos, st ? st.ovr : 0); if (L.length < 2) { toast(`No other ${x.pos} would be an upgrade.`); return; } x.id = L[(L.findIndex(p => p.id === x.id) + 1) % L.length].id; break; }
    case 'keepRoom': { const P = roomPlan(); if (!P) return; for (const p of P.L) E.restructure(p.id); UI.keep = null; keepPlan(); sfx('deal'); toast(`${money(P.save)} freed. Your staff updated the plan.`); break; }
    case 'keepTog': { keepPlan(); if (UI.keep.on[id]) delete UI.keep.on[id]; else UI.keep.on[id] = 1; sfx('tap'); break; }
    case 'keepGo': {
      const K = keepPlan(); if (K.keep.length && K.left < 0) { toast(`${money(-K.left)} over your cap space. Switch someone off or make cap room.`); return; }
      for (const p of K.keep) E.resignPlayer(p.id, true, E.yearsFor(p));
      closeModal(); E.finishResign(); E.refreshOffers(); if (K.keep.length) { sfx('deal'); buzz(20); } toast(`${K.keep.length ? `Kept ${K.keep.length}. ` : ''}Free agency is open.`); persist(); render(); toTop(); return;
    }
    case 'playOn': playOn(); return;
    case 'cpSign': { const r = E.signMidseason(id); if (!r.ok) { toast(r.msg); return; } sfx('deal'); buzz(20); persist(); render(); checkpoint(); toast(`${G.players[id].n} signed for ${money(r.price)}.`); return; }
    case 'cpBack': checkpoint(); return;
    case 'stopsSheet': stopsSheet(); return;
    case 'stopTog': stopsOn[el.dataset.k] = !stopsOn[el.dataset.k]; try { localStorage.setItem(STOP_KEY, JSON.stringify(Object.fromEntries(Object.entries(stopsOn).map(([k, v]) => [k, v ? 1 : 0])))); } catch (e) { /* storage unavailable */ } sfx('tap'); stopsSheet(); return;
    case 'startYear': startYear(); return;
    case 'negOpen': UI.faApy[id] = null; negModal(id); return;
    case 'negYrs': UI.rYrs[id] = +el.dataset.k; UI.faApy[id] = null; negModal(id); return;
    case 'negAsk': case 'negSubmit': {
      const p = G.players[id], yrs = UI.rYrs[id] || E.yearsFor(p), n = E.negStart(id, 're', yrs);
      const v = a === 'negAsk' ? n.ask : +($('#apy-' + id) || {}).value;
      if (!(v > 0)) { toast('Enter a yearly salary.'); return; }
      UI.faApy[id] = v;
      const r = E.negOffer(id, 're', v, yrs); persist(); render();
      if (r.ok) { const q = G.players[id]; signPopup(id, q.cap, Math.max(1, q.end - G.season + 1)); } else negModal(id, r.msg, r.walked ? 'no' : /cap space|over the cap|of room|no longer|already/.test(r.msg) ? 'warn' : 'counter');
      return;
    }
    case 'ddToggle': UI.ddOpen = UI.ddOpen === el.dataset.dd ? null : el.dataset.dd; render(); return;
    case 'ddPick': ddPick(el.dataset.dd, el.dataset.v); UI.ddOpen = null; render(); return;
    case 'toDraft': {
      const d = E.depth(G.user), empty = E.POS_ORDER.filter(pos => d[pos].length < E.STARTERS[pos]);
      if (!el.dataset.force && G.fa && G.fa.wave <= 3 && empty.length) {
        modal(`<div class="sheeth"><div><div class="kicker">Before the draft</div><h3>You have empty starting spots</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
          <p>No starter at <b>${empty.join(', ')}</b>. Free agency is the surest way to fill them; rookies are a gamble. Skip now and the leftovers sign elsewhere.</p>
          <div class="row end"><button class="btn ghost" data-act="toDraft" data-force="1">Skip anyway</button><button class="btn go" data-act="closeModal">Stay in free agency</button></div>`, true);
        return;
      }
      closeModal(); E.finishFA(); E.refreshOffers(); break;
    }
    case 'toMyPick': { const at = G.draft.at; E.simDraftToUser(); persist(); render(); pickReel(at, () => { if (G.step === 'draft' && UI.tab === 'home' && !$('#layer .modal:not(.closing)')) pickSheet(); }); return; }
    case 'pickSheet': pickSheet(); return;
    case 'draftNext': { const at = G.draft.at; if (G.draft.order[G.draft.at] && G.draft.order[G.draft.at].owner !== G.user) E.aiPick(); persist(); render(); pickReel(at); return; }
    case 'draftP': {
      const p = G.draft.pool.find(x => x.rank === +el.dataset.rank); if (!p) return;
      const slot = G.draft.order[G.draft.at];
      E.makePick(p); const at = G.draft.at; E.simDraftToUser(); persist(); render(); revealPopup(slot.sel, slot.no, at); return;
    }
    case 'finishDraft': { closeModal(); E.finishDraft({review: true}); UI.cutSel = null; E.refreshOffers(); UI.tab = 'home'; persist(); render(); toTop(); return; }
    case 'toCamp': { E.startCamp(); E.toCutdown(); UI.cutSel = null; UI.cutMine = false; UI.cutOpen = false; E.refreshOffers(); UI.tab = 'home'; persist(); render(); toTop(); return; }
    case 'prospect': prospectModal(+el.dataset.rank); return;
    case 'tradeUp': {
      const pk = G.picks.find(x => x.id === id); if (!pk) return;
      UI.partner = pk.owner; UI.get = [id]; UI.give = [];
      const g = E.balanceTrade(UI.partner, [], UI.get);
      if (g) { UI.give = g; toast('Here is what it takes to move up. Review it, then propose.'); } else toast('They will not move that pick for what you have.');
      UI.tview = 'make'; persist(); go('trade'); return;
    }
    case 'cutAuto': UI.cutSel = E.cutPlan(); UI.cutMine = false; UI.cutOpen = true; break;
    case 'fixRoster': { const r = E.fixRoster(); UI.cutSel = []; persist(); render();
      popup('Final roster', r.ok ? 'Roster is set' : 'Almost there', `${vban(r.ok ? 'yes' : 'warn', r.ok ? 'Under the cap and at 53 or fewer' : 'Still not ready', [r.restr.length ? `Restructured ${r.restr.join(', ')}` : '', r.cuts.length ? `Released ${r.cuts.join(', ')}` : ''].filter(Boolean).join('. ') || 'Nothing needed changing.')}${r.ok ? '' : `<p class="small bad">${esc(E.userReady().join(' '))}</p>`}`, r.ok ? 'win' : '');
      return; }
    case 'cutApply': { const back = undoable(); const r = E.applyCuts(UI.cutSel); UI.cutSel = []; persist(); toast(`Released ${r.cuts.length} player${r.cuts.length === 1 ? '' : 's'}${r.restr.length ? `, restructured ${r.restr.join(', ')}` : ''}.`, r.cuts.length ? back : null); break; }
    case 'fillRoster': { const r = E.fillRoster(G.user); persist(); render(); if (r.length) fillPopup(r, 'Roster filled'); else toast('No affordable free agents left. Clear cap space first.'); return; }
    case 'toggle': { const L = UI[el.dataset.side]; const i = L.indexOf(id); i >= 0 ? L.splice(i, 1) : L.push(id); if (document.querySelector('#layer .dealsheet')) { render(); const ds = document.querySelector('[data-act=dealSheet]'); if (ds) ds.click(); return; }
      break; }
    case 'clearTrade': UI.give = []; UI.get = []; closeModal(); break;
    case 'faNeedPos': UI.faPos = el.dataset.k; UI.faFit = 'all'; break;
    case 'needsSheet': modal(`<div class="sheeth"><div><div class="kicker">Free agency</div><h3>Needs & depth chart</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>${teamPanel('faNeedPosM', UI.faPos)}<div class="row end"><button class="btn go" data-act="closeModal">Done</button></div>`, true); return;
    case 'faNeedPosM': UI.faPos = el.dataset.k; UI.faFit = 'all'; closeModal(); break;
    case 'tTheirNeed': UI.tposGive = el.dataset.k; UI.tsGive = 'players'; if (UI.tmob === 'panel' || UI.tmob === 'get') UI.tmob = 'give'; break;
    case 'dNeedPos': UI.dboardPos = el.dataset.k === 'ALL' || UI.dboardPos === el.dataset.k ? 'ALL' : el.dataset.k; UI.dtab = 'board'; break;
    case 'tNeedPos': UI.tposGet = el.dataset.k === 'ALL' ? 'ALL' : el.dataset.k; UI.tpos = el.dataset.k === 'ALL' ? null : el.dataset.k; if (UI.tmob === 'panel') UI.tmob = 'get'; break;
    case 'dealSheet': {
      const P = UI.partner, ev0 = E.evalTrade(P, UI.give, UI.get), ready = UI.give.length && UI.get.length;
      const fx = ready && ev0.issues.length && ev0.issues.every(i => /^Your? /.test(i)) && ev0.ratio >= 1 && !ev0.fleece && E.acceptPlan(UI.give, UI.get).ok;
      const ev = fx ? Object.assign({}, ev0, {issues: [], ok: true}) : ev0;
      modal(`<div class="sheeth"><div><div class="kicker">Trade with the ${esc(tname(P))}</div><h3>${ready ? (ev.ok ? 'They would take this' : ev.fleece ? 'Too good for you' : ev.ratio >= .85 ? 'Close' : 'Not close yet') : 'Build the deal'}</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div>
        <div class="offerb dealsheet"><div><div class="lbl">You send${UI.give.length ? ' <button class="linkbtn small" data-act="clearGive">Clear</button>' : ''}</div>${dockSide(UI.give, 'give')}</div><div><div class="lbl">You get${UI.get.length ? ' <button class="linkbtn small" data-act="clearGet">Clear</button>' : ''}</div>${dockSide(UI.get, 'get')}</div></div>
        ${ready ? `<div class="meter ${ev.ok ? 'yes' : ev.ratio >= .85 ? 'close' : ''}"><i style="width:${Math.min(100, ev.ratio * 80)}%"></i></div>${fairTag(ev.fair)} <span class="small muted">For your team: <b>${winsTxt(E.winsDelta(G.user, UI.get, UI.give))}</b> a season</span>` : ''}
        ${fx ? '<div class="small muted">You make the cap room when you shake on it.</div>' : ev.issues.filter(i => !i.startsWith('Both')).map(i => `<div class="small bad">${esc(i)}</div>`).join('')}
        <div class="row end"><button class="btn" data-act="balance" ${UI.get.length ? '' : 'disabled'}>Ask what they want</button><button class="btn go" data-act="callTeam" ${ready ? '' : 'disabled'}>Make the call</button></div>`, true);
      return;
    }
    case 'draftCalls': { const L = E.draftOffers().filter(o => !(UI.declined || []).includes(o.id)); modal(`<div class="sheeth"><div><div class="kicker">Draft day</div><h3>Teams want your pick</h3></div><button class="x" data-act="closeModal" aria-label="Close">×</button></div><div class="offers">${L.map(o => offerCard(o, true)).join('') || '<p class="muted">No calls right now.</p>'}</div>`, true); return; }
    case 'tabHome': go('home'); return;
    case 'openInbox': { UI.tview = null; go('trade'); setTimeout(() => { const o = document.getElementById('offersfor'); if (o) o.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60); return; }
    case 'openMake': UI.tview = 'make'; go('trade'); return;
    case 'counterAccept': { const x = UI.counter && UI.counter.list[+el.dataset.i]; if (!x) { closeModal(); toast('That counter is gone. Call them again.'); return; } if (x.cond) E.applyCond(x.cond); if (x.prot) E.applyProt(x.prot); const r = E.doTrade(UI.counter.partner, x.give, x.get, x.cond || x.prot ? 'offer' : undefined); closeModal(); if (r.ok) { UI.give = []; UI.get = []; persist(); render(); tradePopup(UI.counter.partner, x.give, x.get); return; } popup('Trade', 'It fell apart', vban('no', 'No deal', r.issues[0] || 'Something changed.')); return; }
    case 'counterEdit': { const x = UI.counter && UI.counter.list[+el.dataset.i]; if (!x) { closeModal(); toast('That counter is gone. Call them again.'); return; } UI.give = x.give.slice(); UI.get = x.get.slice(); closeModal(); break; }
    case 'pickPartner': UI.partner = el.dataset.t; UI.give = [id]; UI.get = []; UI.tq = ''; { const pkg = E.cached(() => E.buildPackage(UI.partner, id) || E.buildPackage(UI.partner, id, true))(); if (pkg) { UI.get = pkg; toast(`The ${tname(UI.partner)} would give this for ${G.players[id].n}.`); } } break;
    case 'askOffer': { const pid = UI.give[0]; const pkg = E.cached(() => E.buildPackage(UI.partner, pid) || E.buildPackage(UI.partner, pid, true))(); if (pkg) { UI.get = pkg; toast(`Their offer for ${G.players[pid].n}. Review it, then propose.`); } else toast(`The ${tname(UI.partner)} do not have a fit for ${G.players[pid].n}.`); break; }
    case 'balance': optionsSheet('ask'); return;
    case 'theirOffer': optionsSheet('offer'); return;
    case 'optGo': if (UI.opts) { UI.opts.i = clampN((UI.opts.i || 0) + +el.dataset.k, 0, UI.opts.list.length - 1); optionsSheet(UI.opts.kind); } return;
    case 'optUse': case 'optCall': { const x = UI.opts && UI.opts.list[UI.opts.i || 0]; closeModal(); if (!x) return; UI.give = x.give.slice(); UI.get = x.get.slice(); UI.opts = null;
      if (a === 'optCall') { const P = UI.partner; UI.talkPick = null; E.proposeTrade(P, UI.give.slice(), UI.get.slice()); talkSheet(P, true); return; }
      toast('Loaded into the deal. Change anything, then make the call.'); break; }
    case 'clearGive': case 'clearGet': { UI[a === 'clearGive' ? 'give' : 'get'] = []; if (document.querySelector('#layer .dealsheet')) { render(); const ds = document.querySelector('[data-act=dealSheet]'); if (ds) ds.click(); return; } break; }
    case 'propose':
    case 'callTeam': { closeModal(); if (!UI.partner || !G.teams[UI.partner]) return;
      const P = UI.partner; UI.talkPick = null;
      E.proposeTrade(P, UI.give.slice(), UI.get.slice());
      talkSheet(P, true); return;
    }
    case 'talkPick': UI.talkPick = UI.talkPick === el.dataset.k ? null : el.dataset.k; talkSheet(UI.partner, false); return;
    case 'talkMove': { UI.talkPick = null; const r = E.talkMove(UI.partner, el.dataset.k, el.dataset.id); if (!r) return; persist(); talkSheet(UI.partner, true); return; }
    case 'talkDeal': {
      const T = E.talkWith(UI.partner), last = T.log[T.log.length - 1];
      if (!last || last.kind !== 'yes') return;
      const r = E.makeFixed(UI.partner, last.give, last.get, 'offer'); closeModal();
      if (r.ok) { UI.give = []; UI.get = []; persist(); render(); tradePopup(UI.partner, last.give, last.get); return; }
      toast(r.issues[0] || 'It fell apart at the last second.'); break;
    }
    case 'accept': { const o = (G.offers || []).find(x => x.id === id); const r = E.acceptOffer(id); closeModal(); if (r.ok && o) { UI.counterOf = null; persist(); render(); tradePopup(o.from, o.give, o.get, r.cuts && r.cuts.length ? `Offer accepted · released ${r.cuts.map(c => lastName(G.players[c].n)).join(', ')}` : 'Offer accepted'); return; } toast(r.msg); break; }
    case 'decline': { const o = (G.offers || []).find(x => x.id === id); if (o) E.noteDecline(o); G.offers = (G.offers || []).filter(x => x.id !== id); if (o) toast(`Declined the ${G.teams[o.from].nick} offer.`); break; }
    case 'draftUp': draftUpSheet(id); return;
    case 'draftDown': draftDownSheet(id); return;
    case 'draftDo': { const x = UI.dealX; if (!x) return; const r = E.draftDeal(x.partner, x.give, x.get); closeModal(); if (r.ok) { persist(); render(); tradePopup(x.partner, x.give, x.get, 'Moved up'); return; } popup('Draft day', 'That deal fell apart', `<p class="lead">${esc(r.issues[0] || 'They changed their mind.')}</p>`); return; }
    case 'draftHaggle': { const x = UI.dealX; if (!x) return; closeModal(); UI.partner = x.partner; UI.give = x.give.slice(); UI.get = x.get.slice(); UI.tview = 'make'; persist(); go('trade'); return; }
    case 'draftTake': { const x = (UI.dteamOffers || [])[+el.dataset.i]; if (!x) return; const r = E.draftDeal(x.from, x.give, x.get); closeModal(); if (r.ok) { persist(); render(); tradePopup(x.from, x.give, x.get, 'Traded down'); return; } popup('Draft day', 'That deal fell apart', `<p class="lead">${esc(r.issues[0] || 'They changed their mind.')}</p>`); return; }
    case 'acceptDraft': { const L = E.draftOffers(), o = L.find(x => x.id === id); if (!o) return; const r = E.acceptOffer(id, L); closeModal(); if (r.ok) { persist(); render(); tradePopup(o.from, o.give, o.get, 'Traded down'); return; } toast(r.msg); break; }
    case 'declineDraft': UI.declined = (UI.declined || []).concat(id); closeModal(); break;
    case 'offerDrop': {
      const o = el.dataset.draft ? E.draftOffers().find(x => x.id === id) : (G.offers || []).find(x => x.id === id);
      if (!o) return;
      const a = el.dataset.a;
      UI.partner = o.from; UI.give = o.give.filter(x => x !== a); UI.get = o.get.filter(x => x !== a); UI.tview = 'make'; closeModal(); go('trade');
      toast(`Took out ${E.assetName(a)}. Propose it or keep adjusting.`); return;
    }
    case 'counter': {
      const o = el.dataset.draft ? E.draftOffers().find(x => x.id === id) : (G.offers || []).find(x => x.id === id);
      if (!o) return;
      UI.partner = o.from; UI.give = o.give.slice(); UI.get = o.get.slice(); UI.tview = 'make'; closeModal();
      if (!el.dataset.draft) { UI.counterOf = o.id; persist(); go('trade'); toast('Change the deal, then make the call. Their original offer stays on the table.'); return; }
      go('trade'); toast('Adjust the deal, then propose it.'); return;
    }
    case 'moreOffers': { const before = (G.offers || []).map(o => o.id); const fresh = E.genOffers(3).filter(o => !before.includes(o.id)); G.offers = (G.offers || []).concat(fresh).slice(-4); toast(fresh.length ? `${fresh.length} new offer${fresh.length !== 1 ? 's' : ''}.` : 'Nobody new is calling right now.'); break; }
    case 'findTrades': {
      const p = G.players[id]; if (!p) return;
      const list = p.tm === G.user ? E.shopPlayer(id, UI.shopWant || 'any') : E.findPackages(id).map(x => Object.assign(x, {label: x.label + ' · ' + G.teams[x.partner].nick}));
      openFound(id, list); return;
    }
    case 'tradeFor': {
      const p = G.players[id]; if (!p || !G.teams[p.tm]) return;
      UI.partner = p.tm; UI.get = [id]; UI.give = []; UI.tposGet = 'ALL';
      const g = E.balanceTrade(UI.partner, [], UI.get);
      if (!tradeOpen()) { closeModal(); popup('Trades are closed', 'Not right now', `<p class="lead">${esc(noTrades() ? 'This challenge does not allow trades.' : G.phase === 'playoffs' ? 'No trades during the playoffs. They reopen in the offseason.' : `The trade deadline after Week ${E.DEADLINE_WEEK} has passed. Trades reopen in the offseason.`)}</p>`); return; }
      if (g) { UI.give = g; toast('Here is what they would want. Take things out with ×, then make the call.'); UI.tview = 'make'; closeModal(); persist(); go('trade'); return; }
      UI.tview = 'make'; closeModal(); persist(); go('trade');
      { const why = E.whyNoDeal(id), cap = /cap/i.test(why);
        popup(`No deal for ${esc(p.n)}`, 'Why it will not work', `<p class="lead">${esc(why)}</p>${cap ? '<div class="row"><button class="btn go" data-act="capRoom">Make cap room</button></div>' : ''}<p class="small muted">You can still build a deal by hand below and make the call.</p>`); }
      return;
    }
    case 'findFor': { const list = E.findPackages(id).map(x => Object.assign(x, {label: x.label + ' · ' + G.teams[x.partner].nick})); openFound(id, list); return; }
    case 'loadFound': { const x = UI.found && UI.found.list[+el.dataset.i]; if (!x) { closeModal(); toast('That deal is gone. Open the player again for fresh deals.'); return; } UI.partner = x.partner; UI.give = x.give.slice(); UI.get = x.get.slice(); UI.tview = 'make'; closeModal(); UI.found = null; go('trade'); return; }
    case 'proposeFound': { const x = UI.found && UI.found.list[+el.dataset.i]; if (!x) { closeModal(); toast('That deal is gone. Open the player again for fresh deals.'); return; } const r = x.fix ? E.makeFixed(x.partner, x.give, x.fix.get) : E.doTrade(x.partner, x.give, x.get); closeModal(); UI.found = null; if (r.ok) { persist(); render(); tradePopup(x.partner, x.give, x.get); return; } popup('Trade', 'They said no', vban('no', 'No deal', r.issues[0] || 'They want more for it.')); return; }
    case 'saveName': {
      const v = ($('#gmName').value || '').trim().slice(0, 40);
      C.gmName = v; saveLocalCareer();
      if (C.db) cloudWrite(`data/users/${C.uid}/profile`, {gmName: v, updatedAt: Date.now()});
      postLeaderboard();
      toast(v ? `Saved. Welcome, GM ${v}.` : 'Name cleared.'); render(); return;
    }
    case 'copy': case 'copyResume': {
      const text = tidyText(String(UI.share || ''));
      const fallback = () => { modal(`<div class="sheeth"><h3>Copy this</h3><button class="x" data-act="closeModal" aria-label="Close">×</button></div><p class="small muted">Copy was blocked here. Select the text and copy it.</p><textarea id="shareText" readonly>${esc(text)}</textarea><div class="row end"><button class="btn" data-act="closeModal">Done</button></div>`); const ta = $('#shareText'); if (ta) ta.select(); };
      try { navigator.clipboard.writeText(text).then(() => toast('Copied. Send it and see if they can beat it.'), fallback); } catch (err) { fallback(); }
      return;
    }
    case 'share': openShare(el.dataset.k); return;
    case 'autoOff': autoOffseason(); return;
    case 'switchTeam': switchSheet(); return;
    case 'switchPick': switchSheet(el.dataset.t); return;
    case 'switchGo': { const t = el.dataset.t; forgetSave(); try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '-ver'); } catch (err) { /* storage unavailable */ } cloudClear(); dropSlot('main'); if (GZ.view) gzShow(null); startGame(t); closeModal(); persist(); render(); toTop(); setTimeout(() => hiredSheet(false), 200); return; }
    case 'gmPhoto': { const i = $('#gmPhotoIn'); if (i) i.click(); return; }
    case 'gmCam': camSheet(); return;
    case 'camSnap': camSnap(); return;
    case 'camClose': camStop(); if (UI.camBack) hiredSheet(UI.hiredGuide); else closeModal(); return;
    case 'gmSuit': PH.set('suit', suitOn() ? '0' : '1'); recomposePhoto(true).then(() => { if ($('#hiredImg')) hiredSheet(UI.hiredGuide); else render(); }); return;
    case 'gmPhotoClear': GM_PHOTO = null; try { localStorage.removeItem(PHOTO_KEY); } catch (err) { /* storage unavailable */ } ['base', 'geo', 'cut', 'look'].forEach(k => PH.set(k, null)); toast('Photo removed.'); if ($('#hiredImg')) { hiredSheet(UI.hiredGuide); return; } break;
    case 'hiredGo': { const g = UI.hiredGuide; UI.hiredGuide = false; closeModal(); if (g) setTimeout(() => showGuide(0), 300); return; }
    case 'hiredCard': hiredSheet(false); return;
    case 'shareSize': openShare(UI.shareKind, el.dataset.k); return;
    case 'saveCard': saveCard(); return;
    case 'shareCard': shareCard(); return;
    case 'onbAgain': helpSheet('run'); return;
    case 'askReset': modal(`<div class="sheeth"><h3>Start over?</h3><button class="x" data-act="closeModal" aria-label="Close">×</button></div><p class="muted">This erases your current game. Your résumé keeps every finished season.</p><div class="row end"><button class="btn" data-act="closeModal">Cancel</button><button class="btn danger" data-act="newgame">Start over</button></div>`); return;
    case 'newgame': forgetSave(); try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '-ver'); } catch (err) { /* storage unavailable */ } cloudClear(); G = null; closeModal(); UI.tab = 'home'; render(); toTop(); return;
  }
  if (G) persist();
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'gmPhotoIn') { const f = t.files && t.files[0]; t.value = ''; pickGmPhoto(f); return; }
  if (t.id === 'gmNameH') { C.gmName = (t.value || '').trim().slice(0, 40); saveLocalCareer(); if (C.db) cloudWrite(`data/users/${C.uid}/profile`, {gmName: C.gmName, updatedAt: Date.now()}); drawHiredPreview(); return; }
  if (t.id === 'partner') { UI.partner = t.value; UI.get = []; UI.tq = ''; render(); }
  else if (t.id === 'faPos') { UI.faPos = t.value; render(); }
  else if (t.id === 'statKey') { UI.statKey = t.value; render(); }
  else if (t.dataset && t.dataset.ryrs) { UI.rYrs[t.dataset.ryrs] = +t.value; render(); }
  else if (t.dataset && t.dataset.yrs) { UI.faYrs[t.dataset.yrs] = +t.value; render(); }
  else if (t.dataset && t.dataset.cut) { const cid = t.dataset.cut; UI.cutMine = true; UI.cutSel = t.checked ? UI.cutSel.concat(cid) : UI.cutSel.filter(x => x !== cid); render(); }
});
document.addEventListener('keydown', e => {
  const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable);
  if (!typing && G && !$('#layer .modal:not(.closing)') && !$('.reel') && !$('.cast') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.key === 'n' || e.key === 'N') { const b = document.querySelector('#bnav .bnext'); if (b) { e.preventDefault(); b.click(); } return; }
    const tabs = {1: 'home', 2: 'roster', 3: 'trade', 4: 'league', 5: 'resume'};
    if (tabs[e.key]) { e.preventDefault(); go(tabs[e.key]); return; }
  }
  if (e.key === 'Escape' && $('.cast')) { const b = $('.cast [data-cast=end]') || $('.cast [data-cast=close]'); if (b) b.click(); return; }
  if (e.key === 'Escape' && UI.ddOpen) { UI.ddOpen = null; render(); return; }
  if (GZ.view) { if (e.key === 'Escape' && $('#layer').innerHTML) closeModal(); return; }
  if (e.key === 'Escape' && $('#layer').innerHTML) { closeModal(); UI.found = null; }
  if (e.key === 'Enter' && e.target.id === 'tq') { UI.tq = e.target.value; render(); const i = $('#tq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('asset')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'tsq2') { UI.tsq = e.target.value; const l = $('#findlist'); if (l) l.innerHTML = finderList(); return; }
  if (e.target.id === 'tsq') { UI.tsq = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#tsq'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (err) { /* search inputs may not support it */ } } return; }
  if (e.target.id === 'faQ') { UI.faQ = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#faQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (err) { /* search inputs may not support it */ } } return; } if (e.target.id && e.target.id.startsWith('apy-')) { const pid = e.target.id.slice(4); UI.faApy[pid] = +e.target.value; const p = G && G.players[pid], b = document.querySelector(`[data-act=faSubmit][data-id="${pid}"]`); if (p && b && G.fa) { const yrs = UI.faYrs[pid] || E.yearsFor(p); b.textContent = +e.target.value + .001 >= E.faPrice(p, yrs) ? 'Sign him now' : 'Make offer'; b.disabled = +e.target.value > E.capSpace(G.user) + .001; const o = document.getElementById('faodds-' + pid); if (o) { const od = +e.target.value > E.capSpace(G.user) ? 'Over your cap' : E.faOdds(p, +e.target.value, yrs); o.textContent = od; o.className = 'small ' + (od === 'Long shot' || od === 'Over your cap' ? 'bad' : od === 'He may counter' ? 'warn' : 'good'); } const m = document.getElementById('negm-' + pid); if (m) { const lo = +m.dataset.lo, hi = +m.dataset.hi, mk = m.querySelector('i'); if (mk) mk.style.left = Math.max(0, Math.min(100, (+e.target.value - lo) / (hi - lo) * 100)) + '%'; } } } if (e.target.id === 'tq' && !e.target.value && UI.tq) { UI.tq = ''; render(); } });

loadLocalCareer(); document.body.classList.toggle('calm', !FX.on);
{ const pi = document.createElement('input'); pi.type = 'file'; pi.accept = 'image/*'; pi.id = 'gmPhotoIn'; pi.hidden = true; document.body.appendChild(pi); }
// a photo dropped or pasted while the photo spot is on screen
{ const zone = () => $('.photodrop'), img = L => [...(L || [])].find(f => /^image\//.test(f.type));
  document.addEventListener('dragover', e => { const z = zone(); if (!z) return; e.preventDefault(); z.classList.add('over'); });
  document.addEventListener('dragleave', e => { const z = zone(); if (z && !e.relatedTarget) z.classList.remove('over'); });
  document.addEventListener('drop', e => { const z = zone(); if (!z) return; e.preventDefault(); z.classList.remove('over'); const f = img(e.dataTransfer && e.dataTransfer.files); if (f) pickGmPhoto(f); else toast('Drop a photo file.'); });
  document.addEventListener('paste', e => { if (!zone()) return; const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(i => /^image\//.test(i.type)); if (it) { e.preventDefault(); pickGmPhoto(it.getAsFile()); } }); }
// ---------- start ----------
// Only the rosters are needed; photos join whenever they arrive. Both are asked for again until they are here: after a short
// wait if the file was cut off, after 5 seconds if it stalled.
const getJson = u => new Promise((ok, no) => {
  let tries = 0, here = false;
  const ask = () => { if (here) return; fetch(tries++ ? `${u}?again=${tries}` : u).then(r => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); })
    .then(d => { here = true; ok(d); }, () => { if (tries < 7) setTimeout(ask, 300 * tries * tries); else no(new Error(`a file did not arrive (${u})`)); }); };
  ask(); setTimeout(ask, 5000);
});
// open the saved game; if it breaks or takes too long, the start page opens instead and the save stays where it is
async function openSaved() {
  let late; const str = await Promise.race([readSave(), new Promise((ok, no) => { late = setTimeout(() => no(new Error('the saved game took too long to open')), 5000); })]).finally(() => clearTimeout(late));
  if (!str) throw new Error('the saved game is empty');
  loadGame(str); render(); toTop();
}
function saveBroke(e) { console.error(e); SAVE.dirty = false; clearTimeout(SAVE.t); G = null; resetUI(); render(); toast('Your saved game did not open: ' + (e.message || e) + '. It is still on this device.'); }
getJson('heads.json').then(h => { HEADS = h; }).catch(() => { /* play without photos */ });
window.AT = 'the rosters have not arrived';
getJson('data.json').then(async d => {
  DATA = d; window.AT = 'the start page did not finish';
  DAILY_RANK = CH.rankTeams(E, DATA); getPeople().catch(() => { /* asked for again when the daily is opened */ });
  // needs the rosters: players from before levels are paid for their old seasons, and that looks their teams up
  try { xpLoad(); } catch (e) { console.error(e); }
  readVsLink();
  if (hasSave()) {
    try { await openSaved(); } catch (e) { saveBroke(e); }
  } else render();
  // the main menu goes on top of whatever opened, unless a friend's challenge is waiting
  if (!UI.vsIn) try { gzShow('menu'); } catch (e) { console.error(e); gzShow(null); }
  // extras: none of them may stop the game
  for (const f of [() => { if (UI.vsIn) setTimeout(vsInvite, 400); }, connectCareer, () => setInterval(tickClock, 1000), () => setInterval(bkTick, 250)]) try { f(); } catch (e) { console.error(e); }
}).catch(e => { console.error(e); window.STUCK(e.message || String(e)); });
})();
