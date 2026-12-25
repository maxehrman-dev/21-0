// Opens the whole game the way a phone does, with what a returning player already has stored on it.
// The page is a stand-in (no browser, no dependencies): enough for the real scripts to start and draw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const HTML = read('index.html');
const FILES = ['engine.js', 'challenges.js', 'fun.js', 'tags.js', 'gauntlet.js', 'ball.js', 'app.js'];
const CODE = Object.fromEntries(FILES.map(f => [f, new vm.Script(read(f), { filename: f })]));
const OWN = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => new vm.Script(m[1], { filename: 'index.html' }));   // the page's own, run for real. The last one loads the game

// net(file, nth request) says what the connection does with it: nothing (it arrives), 'cut' or 'stall'. speed shortens every wait.
// screen: with the loading screen in front, and the card behind it that says what is wrong
function fakePage(stored = {}, { net = () => {}, speed = 1, screen = false } = {}) {
  const box = new Map(Object.entries(stored)), els = new Map(), stuck = [], errors = [], taps = [], ran = [], held = [], asked = {}, page = { crash: null }, watching = [], told = [];
  const signal = u => { const f = String(u).split('?')[0]; asked[f] = (asked[f] || 0) + 1; return [f, net(f, asked[f])]; };
  // a script tag: runs its file when it arrives, then tells the page
  const script = s => { const [f, how] = signal(s.src), arrive = () => { ran.push(f); try { CODE[f].runInContext(win); } catch (e) { page.crash = page.crash || new Error(`${f} crashed on opening: ${e.message}`); told.forEach(f => f({ message: e.message, filename: s.src, lineno: 1 })); } s.onload(); };
    if (how === 'stall') held.push(arrive); else setTimeout(how === 'cut' ? s.onerror : arrive, 1); return s; };
  const classes = () => { const s = new Set(); return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c), toggle: (c, on) => { const v = on === undefined ? !s.has(c) : !!on; if (v) s.add(c); else s.delete(c); return v; } }; };
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: classes(), children: [], childNodes: [], scrollTop: 0, scrollLeft: 0, offsetWidth: 0, offsetHeight: 0,
    setAttribute() {}, getAttribute: () => null, removeAttribute() {}, appendChild: c => c, append() {}, remove() {}, focus() {}, click() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, contains: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }), animate(...how) { (this.moves ||= []).push(how); return { finished: Promise.resolve(), cancel() {} }; } });
  const only = screen ? /^#(app|hdr|bnav|abar|gz|layer|stuck|boot\w*)$/ : /^#(app|hdr|bnav|abar|gz|layer|bkIn)$/;                    // the parts of the page that are always there
  const document = Object.assign(el(), { body: Object.assign(el(), { appendChild: c => c.src ? script(c) : c }), head: el(), documentElement: el(), title: '', hidden: false, visibilityState: 'visible', readyState: 'complete', fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
    addEventListener: (k, f) => { if (k === 'click') taps.push(f); }, createElement: el, createTextNode: el, createTreeWalker: () => ({ nextNode: () => null }), getElementById: id => document.querySelector('#' + id),
    querySelector: s => { if (!only.test(s)) return null; if (!els.has(s)) els.set(s, el()); return els.get(s); }, querySelectorAll: () => [] });
  const localStorage = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: k => { box.delete(k); }, key: i => [...box.keys()][i] ?? null, get length() { return box.size; } };
  const later = [];
  const win = { document, localStorage, sessionStorage: localStorage, console: { log() {}, warn() {}, info() {}, error: e => errors.push(e) }, navigator: { userAgent: 'test', onLine: true, maxTouchPoints: 5 }, location: { href: 'https://x.test/', origin: 'https://x.test', pathname: '/', search: '', hash: '' }, history: { replaceState() {}, pushState() {}, back() {}, state: null },
    // slow timers (the retry, the ticking clock) must not hold the test open; quick ones run
    setTimeout: (f, ms, ...a) => { const t = setTimeout(f, ms / speed, ...a); if (ms > 50) t.unref(); later.push(t); return t; }, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, queueMicrotask,
    matchMedia: () => ({ matches: true, addEventListener() {}, addListener() {} }), MutationObserver: class { constructor(f) { this.f = f; } observe(e) { watching.push([e, this.f]); } disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, NodeFilter: { SHOW_TEXT: 4 },
    addEventListener: (k, f) => { if (k === 'error') told.push(f); }, removeEventListener() {}, scrollTo() {}, scrollY: 0, innerWidth: 390, innerHeight: 844, devicePixelRatio: 3, getComputedStyle: () => ({ getPropertyValue: () => '' }), alert() {}, confirm: () => true,
    fetch: async u => { const [f, how] = signal(u); if (how === 'cut') throw new TypeError('Load failed'); if (how === 'stall') await new Promise(() => {}); return { ok: true, status: 200, json: async () => JSON.parse(read(f)) }; }, Image: el, Blob, Response, URL, URLSearchParams, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, atob, btoa, performance: { now: () => performance.now(), timing: { responseStart: Date.now() } }, structuredClone, STUCK: why => stuck.push(why) };
  win.window = win; win.self = win; win.globalThis = win;
  if (screen) {                                                  // it can be taken away, and it sees the game draw
    const app = document.querySelector('#app'), boot = document.querySelector('#boot'); let html = '';
    Object.defineProperty(app, 'innerHTML', { get: () => html, set: v => { html = v; watching.forEach(([e, f]) => { if (e === app) queueMicrotask(f); }); } });
    boot.remove = () => { for (const k of els.keys()) if (/^#boot/.test(k)) els.set(k, null); };
    document.querySelector('#stuck').querySelector = el;
  }
  // press a button or a tab: tap({act: 'offseason'}), tap({tab: 'trade'})
  const tap = data => { const b = Object.assign(el(), { dataset: data, disabled: false, closest: q => (data.act && q.includes('[data-act]')) || (data.tab && q.includes('[data-tab]')) ? b : null }); for (const f of taps) f({ target: b, preventDefault() {}, stopPropagation() {} }); };
  return Object.assign(page, { win: vm.createContext(win), stuck, errors, tap, ran, held, asked, stored: box, html: s => document.querySelector(s).innerHTML, done: () => later.forEach(clearTimeout) });
}
async function open(stored, how = {}) {
  const page = fakePage(stored, how); (how.before || (() => {}))(page.win); OWN.slice(how.screen ? 0 : -1).forEach(s => s.runInContext(page.win));
  for (let i = 0; i < 400 && !page.crash && !page.stuck.length && !page.html('#app') && !(how.screen && page.html('#stuck')); i++) await new Promise(r => setTimeout(r, 10));
  for (let i = 0; i < 100 && how.screen && page.win.document.getElementById('boot'); i++) await new Promise(r => setTimeout(r, 10));
  await new Promise(r => setTimeout(r, 30)); page.done();
  return page;
}
const opened = (p, what) => { assert.equal(p.crash, null, `${what}: ${p.crash && p.crash.message}`); assert.deepEqual(p.stuck, [], `${what}: the page said it did not open`); assert.ok(p.html('#app').length > 1000, `${what}: nothing was drawn`); assert.deepEqual(p.errors.map(e => e && e.message || String(e)), [], `${what}: errors on opening`); };

// a game played through its first season with the real engine
const { createRequire } = await import('node:module');
const E = createRequire(import.meta.url)('../engine.js'), DATA = JSON.parse(read('data.json'));
function seasonOver(team, seed) { E.newGame(DATA, team, seed); E.setExpectations(2026); E.simTo(18); E.startPlayoffs(); while (E.simPlayoffRound()); E.G.phase = 'seasondone'; E.G.startedAt = 1; return E.save(); }
const season = (o = {}) => Object.assign({ pts: 300, w: 12, l: 7, rw: 11, rl: 6, label: 'Lost in the Divisional', champ: false, perfect: false, po: true, sb: false, goal: 'Make the playoffs', met: true }, o);
const career = (...runs) => JSON.stringify({ gmName: 'Sam', runs: Object.fromEntries(runs.map((r, i) => ['run-' + (i + 1), Object.assign({ startedAt: i + 1, updatedAt: i + 1, trades: 3, mode: 'standard' }, r)])) });

test('the page loads the scripts the game needs, once each and in order', async () => {
  const p = await open({});
  opened(p, 'good connection'); assert.deepEqual(p.ran, FILES);
  assert.deepEqual(Object.values(p.asked).filter(n => n !== 1), [], 'nothing is downloaded twice');
});

test('a file that is cut off or stalls on the way is asked for again', async () => {
  const save = seasonOver('KC', 5), mine = { '21-0-save-v1': save, '21-0-onboard': '1' };
  for (const lost of [...FILES, 'data.json', 'heads.json', 'people.json']) for (const how of ['cut', 'stall']) {
    const p = await open(mine, { net: (f, n) => f === lost && n <= (how === 'cut' ? 2 : 1) && how, speed: 100 });
    opened(p, `${lost} ${how}`); assert.match(p.win.document.title, /Chiefs/, `${lost} ${how}: the saved game is on screen`);
    assert.deepEqual(p.ran, FILES, `${lost} ${how}: once each and in order`);
  }
  let calls = 0;
  opened(await open(mine, { net: () => calls++ < 4 && 'cut', speed: 100 }), 'no signal at all for a moment');
});

test('a stalled file that turns up late does not start the game twice', async () => {
  const p = await open({ '21-0-save-v1': seasonOver('KC', 5), '21-0-onboard': '1' }, { net: (f, n) => n === 1 && FILES.includes(f) && 'stall', speed: 400 });
  opened(p, 'every file stalled once'); assert.equal(p.held.length, FILES.length);
  const G = p.win.E.G, screen = p.html('#app');
  p.held.forEach(arrive => arrive());
  assert.equal(p.crash, null); assert.ok(p.win.E.G === G, 'the running game is still the one on screen'); assert.ok(p.html('#app') === screen, 'nothing was redrawn');
  p.tap({ act: 'offseason' }); assert.equal(JSON.parse(p.win.E.save()).G.phase, 'offseason'); assert.deepEqual(p.errors, []);
});

test('a file that never arrives is named on the page', async () => {
  for (const lost of ['fun.js', 'data.json']) {
    const p = await open({}, { net: f => f === lost && 'cut', speed: 100 });
    assert.equal(p.crash, null); assert.deepEqual(p.stuck, [`a file did not arrive (${lost})`]);
  }
});

test('a new player gets the start page', async () => {
  const p = await open({});
  opened(p, 'new player');
  assert.match(p.html('#app'), /Go 21-0/);
});

test('a player with finished seasons from before levels can open the game', async () => {
  const save = seasonOver('KC', 5);
  const p = await open({ '21-0-career-v1': career({ team: 'KC', seasons: { 2026: season() } }), '21-0-save-v1': save, '21-0-onboard': '1' });
  opened(p, 'returning player');
  assert.match(p.win.document.title, /Chiefs/, 'the saved game is on screen');
  const xp = JSON.parse(p.stored.get('21-0-xp'));
  assert.equal(xp.xp, 12 * 20 + 25, 'old wins and playoff trips are paid for');
  assert.equal(p.stored.get('21-0-save-v1') != null, true, 'the save is still there');
});

test('finished seasons and no game in progress opens the start page', async () => {
  const p = await open({ '21-0-career-v1': career({ team: 'DET', seasons: { 2026: season({ champ: true, sb: true }), 2027: season() }, done: true, score: 88, grade: 'A' }, { team: 'NYJ', seasons: { 2026: season() } }), '21-0-onboard': '1' });
  opened(p, 'between games');
  assert.match(p.html('#app'), /Go 21-0/);
});

test('odd or damaged leftovers on the device never keep the game from opening', async () => {
  const save = seasonOver('BUF', 6);
  for (const [what, o] of Object.entries({
    'a season with a team that is gone': { '21-0-career-v1': career({ team: 'OAK', seasons: { 2026: season() } }), '21-0-save-v1': save },
    'a run with no team or seasons': { '21-0-career-v1': career({ team: undefined }, { team: 'KC', seasons: null }), '21-0-save-v1': save },
    'a résumé that is not readable': { '21-0-career-v1': '{oops', '21-0-save-v1': save },
    'levels that are not readable': { '21-0-xp': '[]', '21-0-career-v1': career({ team: 'KC', seasons: { 2026: season() } }), '21-0-save-v1': save },
    'a daily log that is not readable': { '21-0-daily': 'null', '21-0-save-v1': save },
  })) opened(await open(o), what);
});

test('a save that will not open leaves the start page up and the save alone', async () => {
  for (const bad of ['{"G":', 'gz1:AAAA', '{"G":{"players":{}},"rs":1}']) {
    const p = await open({ '21-0-save-v1': bad });
    assert.equal(p.crash, null); assert.deepEqual(p.stuck, []);
    assert.match(p.html('#app'), /Go 21-0/, `start page for ${bad.slice(0, 8)}`);
    assert.equal(p.stored.get('21-0-save-v1'), bad, 'the save is untouched');
  }
});

const word = h => (h.match(/.{0,40}(undefined|NaN|\[object).{0,30}/) || [''])[0];
const game = p => vm.runInContext('E.G', p.win);             // the game inside the opened page
const trades = p => { p.tap({ tab: 'trade' }); const h = p.html('#app'); assert.deepEqual(p.errors, []); return /No trades/.test(h) ? 'locked' : /trades are open|Offers/.test(h) ? 'open' : h.slice(0, 200); };

test('a game from December 8 opens with the same coaches', async () => {
  const o = JSON.parse(seasonOver('NYJ', 7));
  for (const t in o.G.staff) o.G.staff[t] = { hc: { n: 'Dan Weller', r: 70, role: 'hc', trait: 'Developer' }, oc: { n: 'Vic Holloway', r: 74, role: 'oc', scheme: 'Wide Zone' }, dc: { n: 'Shane Whitmore', r: 76, role: 'dc', scheme: '3-4' } };
  delete o.G.coachPool; delete o.G.realCo;
  const p = await open({ '21-0-save-v1': JSON.stringify(o), '21-0-onboard': '1' });
  opened(p, 'December 8 game');
  assert.match(p.win.document.title, /Jets/);
  const { HC, OC, DC } = game(p).staff.NYJ;
  assert.equal([HC.n, HC.rat, HC.tr].join(), 'Dan Weller,70,Developer');
  assert.equal([OC.n, OC.rat, OC.sch].join(), 'Vic Holloway,74,Zone Run', 'the same man runs the same system under its new name');
  assert.equal([DC.n, DC.rat, DC.sch].join(), 'Shane Whitmore,76,Gap Control');
  p.tap({ act: 'offseason' });                                // and it plays on
  assert.deepEqual(p.errors, []); assert.equal(game(p).season, 2027);
  // a job that is open in today's version stays open: only the old shape is converted
  const now = JSON.parse(seasonOver('NYJ', 7)); now.G.staff.NYJ.OC = null; E.load(JSON.stringify(now));
  assert.equal(E.G.staff.NYJ.OC, null);
});

test('a daily from December 11 comes back as your own team', async () => {
  const o = JSON.parse(seasonOver('SEA', 8));
  Object.assign(o.G, { mode: 'daily', daily: { day: '2026-12-11', id: 'quiet', n: 'No phone calls', goal: 11, goalT: 'Win 11 games', official: true }, rules: { noTrades: 1 } });
  o.G.news.unshift('Omarr Norman-Lott (questionable, undefined) is active for Week 6.');
  const p = await open({ '21-0-save-v1': JSON.stringify(o), '21-0-onboard': '1' });
  opened(p, 'December 11 daily');
  assert.equal(word(p.html('#app') + p.html('#hdr') + p.html('#bnav')), '', 'no broken words on the screen');
  assert.equal(game(p).news[0], 'Omarr Norman-Lott (questionable) is active for Week 6.');
  p.tap({ act: 'offseason' }); assert.equal(trades(p), 'open');
});

test('a challenge without trades gives them back when it is over', async () => {
  const one = JSON.parse(seasonOver('SEA', 9)), daily = { day: '2026-12-22', no: 1, id: 'quiet', n: 'No phone calls' };
  E.beginOffseason(); E.G.phase = 'offseason'; E.G.step = 'resign'; E.finishResign(); E.finishFA(); E.finishDraft(); E.toCutdown(); E.startSeason2(); E.setExpectations(2027); E.simTo(18); E.startPlayoffs(); while (E.simPlayoffRound()); E.G.phase = 'seasondone';
  const two = JSON.parse(E.save()), side = (o, x) => ({ '21-0-save-v1': JSON.stringify({ rs: o.rs, G: Object.assign({}, o.G, { rules: { noTrades: 1 } }, x) }), '21-0-onboard': '1' });
  // the daily: locked until you keep the team
  let p = await open(side(one, { mode: 'daily', daily: { ...daily, shown: 1, done: { score: 100, stars: 1, met: true, rec: '9-8', label: 'Missed playoffs' } } }));
  opened(p, 'finished daily'); assert.equal(trades(p), 'locked');
  p.tap({ act: 'keepDaily' }); assert.equal(trades(p), 'open', 'your team, your trades');
  // the weekly is two seasons: still locked after one, open after both
  const weekly = { mode: 'weekly', weekly: { wk: '2026-12-21', id: 'quiet', n: 'No phone calls', goal: 11, goalT: 'Win 11 games' } };
  p = await open(side(one, weekly)); opened(p, 'weekly, one season played'); p.tap({ act: 'offseason' }); assert.equal(trades(p), 'locked');
  p = await open(side(two, weekly)); opened(p, 'weekly, both seasons played'); p.tap({ act: 'offseason' }); assert.equal(trades(p), 'open');
  // a team that was kept before this was fixed
  p = await open(side(two, { kept: 1, mode: 'standard', daily })); opened(p, 'kept team'); p.tap({ act: 'offseason' }); assert.equal(trades(p), 'open');
});

test('the menu is not a way around free agency', async () => {
  const p = await open({ '21-0-save-v1': seasonOver('SF', 10), '21-0-onboard': '1' }), list = /Sign a free agent/;
  opened(p, 'season over'); p.tap({ act: 'offseason' }); p.tap({ act: 'toResign' });
  assert.equal(game(p).step, 'resign');
  p.tap({ act: 'faSheet' }); assert.doesNotMatch(p.html('#layer'), list, 'free agency has not opened yet');
  p.tap({ act: 'menu' }); assert.match(p.html('#layer'), /Opens after re-signing/);
  // the best player out there, at every step: only what is left after the market comes cheap
  const cheap = () => { const x = E.faPool().sort((a, b) => a.ovr - b.ovr)[0]; return E.signMidseason(x.id).ok; };
  E.load(seasonOver('SF', 10)); E.attachData(DATA); E.beginOffseason(); E.G.phase = 'offseason'; E.G.step = 'resign'; assert.equal(cheap(), false);
  E.finishResign(); assert.equal(E.G.step, 'fa'); assert.equal(cheap(), false);
  E.finishFA(); for (const id of E.cutPlan()) E.cutPlayer(id); assert.equal(cheap(), true);
});

test('sharing from the 21-0 screen opens the sheet on top of it, not behind it', async () => {
  const p = await open({ '21-0-save-v1': seasonOver('KC', 5), '21-0-onboard': '1' }), make = p.win.document.createElement;
  let show = null, press = null;                                  // the screen, and what it does with a tap
  p.win.document.createElement = tag => Object.assign(make(tag), { querySelector: () => make('b'), addEventListener(k, f) { if (k === 'click' && !press) { show = this; press = f; } } });
  p.tap({ act: 'relivePerfect' });
  assert.equal(show.className, 'pfshow'); assert.equal(show.classList.contains('under'), false, 'it covers everything while it plays');
  press({ target: { closest: () => ({ dataset: { pf: 'share' } }) } });
  assert.equal(show.classList.contains('under'), true, 'it steps back for the share sheet');
  const level = sel => +HTML.match(new RegExp(`^ *${sel} \\{[^}]*z-index: (\\d+)`, 'm'))[1], under = level('\\.pfshow\\.under');
  for (const over of ['\\.modal', '\\.toast']) assert.ok(level(over) > under, `${over} shows above it`);
  for (const bar of ['header', '#bnav', '\\.ddmenu']) assert.ok(level(bar) < under, `${bar} stays under it`);
});

test('an unbeaten team can read how many wins are left, and the words change once it is done', async () => {
  const unbeaten = weeks => {
    E.newGame(DATA, 'SF', 1); E.setExpectations(2026); for (const p of Object.values(E.G.players)) p.ovr = p.tm === 'SF' ? 99 : Math.min(p.ovr, 58);
    E.G.startedAt = 1; E.simTo(weeks || 18); if (weeks) E.G.phase = 'season'; else { E.startPlayoffs(); while (E.simPlayoffRound()); E.G.phase = 'seasondone'; }
    return E.save();
  };
  const card = async save => { const p = await open({ '21-0-save-v1': save, '21-0-onboard': '1' }); opened(p, 'unbeaten'); return p.html('#app').match(/<div class="road ([a-z]*).*?<span>(.*?)<\/span>/).slice(1); };
  assert.deepEqual(await card(unbeaten(5)), ['unbeaten', '16 wins from the first perfect season ever']);
  assert.deepEqual(await card(unbeaten()), ['unbeaten', 'The perfect season. Nobody beat you']);
  // it was called "perfect" once, which is the dark-on-gold tag in the header, and its words turned nearly black
  assert.doesNotMatch(HTML, /(^|[\s,}])\.unbeaten\b/m, 'the name belongs to this card alone');
});

// ---- the loading screen ----
const gone = p => p.win.document.getElementById('boot') === null, mine = () => ({ '21-0-save-v1': seasonOver('KC', 5), '21-0-onboard': '1' });

test('the loading screen leaves once the game is on screen', async () => {
  for (const [what, stored] of Object.entries({ 'a new player': {}, 'a saved game': mine(), 'a greeting that is not readable': { ...mine(), '21-0-last': '{oops' } })) {
    const p = await open(stored, { screen: true });
    opened(p, what); assert.ok(gone(p), `${what}: it is still in front of the game`); assert.equal(p.html('#stuck'), '', what);
  }
  const p = await open({ '21-0-save-v1': '{"G":' }, { screen: true });
  assert.match(p.html('#app'), /Go 21-0/); assert.ok(gone(p), 'a save that will not open: the start page is there');
});

test('the loading screen gets out of the way when the game cannot open', async () => {
  const crash = await open(mine(), { screen: true, before: w => { w.sessionStorage = null; Object.defineProperty(w, 'E', { set() { throw new Error('broken'); }, get() { throw new Error('broken'); } }); } });
  assert.ok(crash.crash, 'this one has to crash'); assert.ok(gone(crash), 'a crash'); assert.match(crash.html('#stuck'), /The game did not open/);
  const lost = await open({}, { screen: true, net: f => f === 'fun.js' && 'cut', speed: 100 });
  assert.ok(gone(lost), 'a file that never arrives'); assert.match(lost.html('#stuck'), /Try again/);
  const slow = await open({}, { screen: true, net: () => 'stall', speed: 100 });
  assert.ok(gone(slow), 'nothing arrives'); assert.match(slow.html('#stuck'), /Still loading/);
});

test('a fault in the loading screen never reaches the game', async () => {
  const p = await open(mine(), { screen: true, before: w => { for (const id of ['bootw', 'bootrec', 'bootfill', 'bootball']) w.document.getElementById(id).animate = () => { throw new Error('not here'); }; } });
  opened(p, 'nothing moves'); assert.ok(gone(p));
  const q = await open(mine(), { screen: true, before: w => { for (const id of ['bootw', 'bootrec', 'bootfill', 'bootball']) w.document.getElementById(id).animate = undefined; } });
  opened(q, 'an old browser'); assert.ok(gone(q));
});

test('the style sheet alone takes the loading screen away after 12 seconds, with Reduce Motion as well', () => {
  assert.match(HTML, /#boot \{[^}]*animation: bootout [\d.]+s 12s forwards;/);
  assert.match(HTML, /@keyframes bootout \{ to \{ opacity: 0; visibility: hidden; \} \}/);
  assert.match(HTML, /<noscript><style>#boot \{ display: none; \}<\/style><\/noscript>\s*<\/head>/, 'without scripts there is nothing to wait for');
  assert.match(HTML, /@media \(prefers-reduced-motion: reduce\) \{ #boot \{ animation: bootout [\d.]+s 12s forwards !important; \} \}/, 'the page turns every animation off for them, but not this one');
});

test('Safari has a reason to show the loading screen before the files are here', () => {
  // it keeps the page white until it has found a picture of more than 32 by 32 whose size the style sheet gives in pixels
  const [, w, h] = HTML.match(/#bootball svg \{[^}]*?[ ;]width: (\d+)px; height: (\d+)px;/);
  assert.ok(w * h > 32 * 32, `${w} by ${h}`);
  assert.match(HTML, /<body>\s*<div id="boot">/, 'nothing comes before it');
});

test('the record climbs without a stop and does not reach 21-0 by itself', async () => {
  let climb; const p = await open({}, { screen: true, net: () => 'stall', speed: 100, before: w => { const e = w.document.getElementById('bootw'), f = e.animate; e.animate = function (...a) { climb ||= a; return f.apply(this, a); }; } });
  const [frames, { duration }] = climb, at = frames.map(f => f.offset * duration), wins = frames.map(f => Math.round(Math.abs(parseFloat(f.transform.slice(11))) / 100 * 22));
  assert.equal(wins[0], 0); assert.equal(wins.at(-1), 21); assert.equal(frames.at(-1).offset, 1);
  at.forEach((ms, i) => assert.ok(!i || (ms > at[i - 1] && wins[i] >= wins[i - 1] && wins[i] - wins[i - 1] <= 1), `step ${i}`));
  assert.ok(at[wins.indexOf(21)] > 12000, 'the last win is for the game itself');
  assert.ok(gone(p));
});

test('the loading screen greets a returning player with their own record', async () => {
  const hello = async stored => { let said; await open(stored, { screen: true, before: w => { const e = w.document.getElementById('booty'); Object.defineProperty(e, 'textContent', { set: v => { said = v; } }); } }); return said; };
  assert.equal(await hello({}), undefined, 'someone new reads what is on the page');
  assert.equal(await hello(mine()), 'Welcome back. Your team is waiting.');
  const p = await open(mine(), { speed: 10 }); p.tap({ act: 'offseason' }); await new Promise(r => setTimeout(r, 400));
  const kept = Object.fromEntries(p.stored), note = JSON.parse(kept['21-0-last']);
  assert.equal(note.v, kept['21-0-save-v1-ver'], 'it carries the stamp of the save it is about'); assert.match(note.t, /^Welcome back\. Your Chiefs are (\d+-\d+|waiting for 2027)\.$/);
  assert.equal(await hello(kept), note.t);
  assert.equal(await hello({ ...kept, '21-0-save-v1-ver': '1' }), 'Welcome back. Your team is waiting.', 'written for another save');
});

test('the main menu is the first screen, and the daily leaves your team alone', async () => {
  const gz = p => p.html('#gz'), save = seasonOver('KC', 5), at = p => p.win.document.querySelector('#gz').hidden;
  let p = await open({}); opened(p, 'new player'); assert.match(gz(p), /Daily challenge[\s\S]*Pick a team/);
  p.tap({ act: 'gz', k: 'close' }); assert.equal(at(p), true); assert.match(p.html('#app'), /Pick your team/);
  p = await open({ '21-0-save-v1': save, '21-0-onboard': '1' }); opened(p, 'returning player');
  assert.match(gz(p), /Chiefs[\s\S]*Continue/); const before = p.win.E.save();
  const go = (k, o = {}) => { p.tap({ act: 'gz', k, ...o }); assert.deepEqual(p.errors, []); assert.equal(word(gz(p)), ''); };
  // the Gauntlet, any time
  go('gaunt'); assert.match(gz(p), /Build your squad/); go('seen');
  const run = k => JSON.parse(p.stored.get(k)), gr = () => run('21-0-gauntlet-p');
  for (let i = 0; gr().step !== 'over'; i++) {
    assert.ok(i < 90, 'it ends'); const R = gr();
    if (R.step === 'draft') go('draft', { i: '2' }); else if (R.step === 'ready') go('begin');
    else if (R.step === 'call') { go('call', { s: 'a', c: R.opp[R.g].weak }); go('call', { s: 'd', c: R.opp[R.g].likes }); go('play'); }
    else if (R.step === 'clutch') { go('big'); go('go'); } else if (R.step === 'reward') go('take', { i: '0' }); else go('on');
  }
  // Sudden Death: its own run, next to the Gauntlet's, and one loss ends it
  go('menu'); go('sudden'); assert.match(gz(p), /One loss ends it/); go('seen'); const sd = () => run('21-0-sudden'); assert.equal(sd().lives, 1); assert.equal(gr().step, 'over', 'the other run is untouched');
  while (sd().step === 'draft') go('draft', { i: '2' }); go('begin'); go('menu'); assert.match(gz(p), /Sudden Death[\s\S]*Keep going/); go('sudden');
  for (let i = 0; sd().step !== 'over'; i++) { assert.ok(i < 90); const R = sd(); if (R.step === 'call') { go('call', { s: 'a', c: R.opp[R.g].strong }); go('call', { s: 'd', c: 'run' }); go('play'); } else if (R.step === 'clutch') go('hold'); else if (R.step === 'reward') go('take', { i: '0' }); else assert.fail(R.step); }
  assert.ok(sd().lives === 0 || sd().g === 7);
  assert.equal(p.stored.get('21-0-daily'), undefined, 'the Gauntlet never counts as the daily');
  // the daily
  go('menu'); go('daily'); assert.match(gz(p), /Seven football questions/); go('start');
  const D = JSON.parse(read('data.json')), P = JSON.parse(read('people.json')), BK = p.win.BK, B = BK.bank(D, P), b = () => run('21-0-ball'), type = t => { p.win.document.querySelector('#bkIn').value = t; go('say'); };
  for (let i = 0; i < 7; i++) { const L = BK.answers(B.all[b().qs[i]]); type((L.find(x => x.r === 5) || L[L.length - 1]).n); assert.equal(b().ans.length, i + 1); assert.match(gz(p), /You could have said/); go(i < 6 ? 'start' : 'finish'); }
  assert.match(gz(p), /Challenge a friend/);
  // sending it: the score, the squares and a link that opens the same day, never an answer
  let sent = null; const nav = p.win.navigator, was = nav.share; nav.share = async d => { sent = d; }; go('share'); await new Promise(r => setTimeout(r, 0)); nav.share = was;
  assert.match(sent.text, /I scored 700[\s\S]*Can you beat 700\?\nhttps:\/\/21-0-rust\.vercel\.app\/beat\?b=/); assert.equal(BK.unpack(sent.text.split('b=')[1]).score, 700); for (const a of b().ans) assert.ok(!sent.text.includes(a.n), a.n);
  assert.match(read('beat.html'), /location\.replace\('\/' \+ location\.search\)/);
  const [day, r] = Object.entries(run('21-0-daily'))[0]; assert.equal(day, b().day); assert.equal(r.score, r.pts.reduce((a, x) => a + x, 0)); assert.equal(r.grid.length, 7); assert.equal(r.score, 700); assert.equal(r.label, 'Legendary day');
  assert.equal(p.win.E.save(), before, 'the season game is exactly as it was');
  // ten a day: the next one is new, and only the first counts
  go('menu'); assert.match(gz(p), /2 of 10[\s\S]*Play the next one/); const first = b(); go('daily'); assert.equal(b().n, 2); assert.notDeepEqual(b().qs, first.qs); assert.match(gz(p), /2 of 10/); go('start'); go('menu'); assert.match(gz(p), /question 1 of 7[\s\S]*Keep going/); go('daily');
  for (let n = 2; n <= 10; n++) {
    if (b().step === 'intro') go('start'); assert.equal(b().n, n);
    for (let i = 0; i < 7; i++) { type(BK.answers(B.all[b().qs[i]])[0].n); assert.equal(b().ans.length, i + 1); go(i < 6 ? 'start' : 'finish'); }
    assert.match(gz(p), n < 10 ? new RegExp(`Play ${n + 1} of 10`) : /Challenge a friend/); if (n < 10) go('daily');
  }
  const L = run('21-0-daily'); assert.equal(Object.keys(L).length, 1); assert.equal(L[day].score, 700, 'the first one stands'); assert.equal(L[day].more.length, 9);
  go('menu'); assert.match(gz(p), /all 10 done[\s\S]*See your answers/); go('show'); assert.match(gz(p), /points out of 700/); assert.equal(b().step, 'over'); assert.equal(b().n, 10, 'no eleventh');
  // closed halfway: it picks up where it was
  const half = { ...first, step: 'shown', i: 1, ans: first.ans.slice(0, 2) };
  p = await open({ '21-0-save-v1': save, '21-0-onboard': '1', '21-0-ball': JSON.stringify(half) }); assert.match(gz(p), /question 3 of 7[\s\S]*Keep going/);
  p = await open({ '21-0-ball': '{oops', '21-0-ball-friend': 'zz', '21-0-daily': JSON.stringify({ [day]: { g: 1, score: 300, stars: 2, rec: '5-2', label: 'x', id: 'snow', n: 'Snow game', grid: 'r1' } }) });
  opened(p, 'an older kind of daily from this morning'); assert.match(gz(p), /mm-go">Play</);
  p = await open({ '21-0-ball-friend': BK.pack(BK.dayNo(day), [100, 60, 60, 60, 60, 10, 100]) }); assert.match(gz(p), /A friend scored <b class="num">450/);
});

test('the main menu can carry on, change team or start over', async () => {
  const save = seasonOver('KC', 5), p = await open({ '21-0-save-v1': save, '21-0-onboard': '1' }), gz = p.win.document.querySelector('#gz');
  assert.match(p.html('#gz'), /Continue[\s\S]*Change team[\s\S]*Start over/);
  p.tap({ act: 'switchTeam' }); assert.match(p.html('#layer'), /Pick a team/); p.tap({ act: 'closeModal' }); assert.equal(gz.hidden, false, 'closing it leaves you on the menu');
  p.tap({ act: 'switchPick', t: 'BUF' }); p.tap({ act: 'switchGo', t: 'BUF' }); assert.deepEqual(p.errors, []);
  assert.equal(gz.hidden, true); assert.match(p.html('#app'), /Bills/);
});
