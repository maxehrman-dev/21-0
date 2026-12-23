// Opens the whole game the way a phone does, with what a returning player already has stored on it.
// The page is a stand-in (no browser, no dependencies): enough for the real scripts to start and draw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const HTML = read('index.html');
const FILES = ['engine.js', 'challenges.js', 'fun.js', 'tags.js', 'app.js'];
const CODE = Object.fromEntries(FILES.map(f => [f, new vm.Script(read(f), { filename: f })]));
const LOADER = new vm.Script([...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1], { filename: 'index.html' });   // the page's own, run for real

// net(file, nth request) says what the connection does with it: nothing (it arrives), 'cut' or 'stall'. speed shortens every wait.
function fakePage(stored = {}, { net = () => {}, speed = 1 } = {}) {
  const box = new Map(Object.entries(stored)), els = new Map(), stuck = [], errors = [], taps = [], ran = [], held = [], asked = {}, page = { crash: null };
  const signal = u => { const f = String(u).split('?')[0]; asked[f] = (asked[f] || 0) + 1; return [f, net(f, asked[f])]; };
  // a script tag: runs its file when it arrives, then tells the page
  const script = s => { const [f, how] = signal(s.src), arrive = () => { ran.push(f); try { CODE[f].runInContext(win); } catch (e) { page.crash = page.crash || new Error(`${f} crashed on opening: ${e.message}`); } s.onload(); };
    if (how === 'stall') held.push(arrive); else setTimeout(how === 'cut' ? s.onerror : arrive, 1); return s; };
  const classes = () => { const s = new Set(); return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c), toggle: (c, on) => { const v = on === undefined ? !s.has(c) : !!on; if (v) s.add(c); else s.delete(c); return v; } }; };
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: classes(), children: [], childNodes: [], scrollTop: 0, scrollLeft: 0, offsetWidth: 0, offsetHeight: 0,
    setAttribute() {}, getAttribute: () => null, removeAttribute() {}, appendChild: c => c, append() {}, remove() {}, focus() {}, click() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, contains: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }), animate: () => ({ finished: Promise.resolve(), cancel() {} }) });
  const only = /^#(app|hdr|bnav|abar|layer)$/;                    // the parts of the page that are always there
  const document = Object.assign(el(), { body: Object.assign(el(), { appendChild: c => c.src ? script(c) : c }), head: el(), documentElement: el(), title: '', hidden: false, visibilityState: 'visible', readyState: 'complete', fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
    addEventListener: (k, f) => { if (k === 'click') taps.push(f); }, createElement: el, createTextNode: el, createTreeWalker: () => ({ nextNode: () => null }), getElementById: id => document.querySelector('#' + id),
    querySelector: s => { if (!only.test(s)) return null; if (!els.has(s)) els.set(s, el()); return els.get(s); }, querySelectorAll: () => [] });
  const localStorage = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: k => { box.delete(k); }, key: i => [...box.keys()][i] ?? null, get length() { return box.size; } };
  const later = [];
  const win = { document, localStorage, sessionStorage: localStorage, console: { log() {}, warn() {}, info() {}, error: e => errors.push(e) }, navigator: { userAgent: 'test', onLine: true, maxTouchPoints: 5 }, location: { href: 'https://x.test/', origin: 'https://x.test', pathname: '/', search: '', hash: '' }, history: { replaceState() {}, pushState() {}, back() {}, state: null },
    // slow timers (the retry, the ticking clock) must not hold the test open; quick ones run
    setTimeout: (f, ms, ...a) => { const t = setTimeout(f, ms / speed, ...a); if (ms > 50) t.unref(); later.push(t); return t; }, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, queueMicrotask,
    matchMedia: () => ({ matches: true, addEventListener() {}, addListener() {} }), MutationObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, NodeFilter: { SHOW_TEXT: 4 },
    addEventListener() {}, removeEventListener() {}, scrollTo() {}, scrollY: 0, innerWidth: 390, innerHeight: 844, devicePixelRatio: 3, getComputedStyle: () => ({ getPropertyValue: () => '' }), alert() {}, confirm: () => true,
    fetch: async u => { const [f, how] = signal(u); if (how === 'cut') throw new TypeError('Load failed'); if (how === 'stall') await new Promise(() => {}); return { ok: true, status: 200, json: async () => JSON.parse(read(f)) }; }, Image: el, Blob, Response, URL, URLSearchParams, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, atob, btoa, performance: { now: () => performance.now(), timing: { responseStart: Date.now() } }, structuredClone, STUCK: why => stuck.push(why) };
  win.window = win; win.self = win; win.globalThis = win;
  // press a button or a tab: tap({act: 'offseason'}), tap({tab: 'trade'})
  const tap = data => { const b = Object.assign(el(), { dataset: data, disabled: false, closest: q => (data.act && q.includes('[data-act]')) || (data.tab && q.includes('[data-tab]')) ? b : null }); for (const f of taps) f({ target: b, preventDefault() {}, stopPropagation() {} }); };
  return Object.assign(page, { win: vm.createContext(win), stuck, errors, tap, ran, held, asked, stored: box, html: s => document.querySelector(s).innerHTML, done: () => later.forEach(clearTimeout) });
}
async function open(stored, how) {
  const page = fakePage(stored, how); LOADER.runInContext(page.win);
  for (let i = 0; i < 400 && !page.crash && !page.stuck.length && !page.html('#app'); i++) await new Promise(r => setTimeout(r, 10));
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
  for (const lost of [...FILES, 'data.json', 'heads.json']) for (const how of ['cut', 'stall']) {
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
