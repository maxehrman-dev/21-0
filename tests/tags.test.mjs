// Player style tags: they fit the player, come with proof, and never touch the simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const T = require('../tags.js');
const DATA = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const P = DATA.players.map(a => ({n: a[1], pos: a[2], ovr: a[5], st25: a[8], st26: a[9], why: a[18], at: a[18] && a[18].t}));

test('nearly every regular has a style tag, and each comes with a reason', () => {
  const reg = P.filter(p => p.ovr >= 70), none = reg.filter(p => !T.styles(p).length);
  assert.ok(none.length / reg.length < .06, `${none.length} of ${reg.length} have none`);
  for (const p of P) for (const s of T.styles(p)) { assert.ok(s.k.length <= 20, s.k); assert.ok(s.d.length > 10 && !/NaN|undefined|Infinity/.test(s.d), `${p.n}: ${s.d}`); }
});
test('no tag swallows a position', () => {
  for (const pos of new Set(P.map(p => p.pos))) {
    const c = {}, L = P.filter(p => p.pos === pos && p.ovr >= 70).map(p => T.styles(p)[0]).filter(Boolean);
    for (const s of L) c[s.k] = (c[s.k] || 0) + 1;
    assert.ok(Object.keys(c).length >= 3, pos); assert.ok(Math.max(...Object.values(c)) / L.length <= .55, `${pos} ${JSON.stringify(c)}`);
  }
});
test('the tag follows what he does in your seasons', () => {
  const p = {pos: 'EDGE', ovr: 80, st25: '17 G, 40 tkl, 1 sk, 0 INT, 0 PD', st26: '', at: {}, why: {s: [], w: []}};
  assert.notEqual((T.styles(p)[0] || {}).k, 'Sack artist');
  assert.equal(T.styles(p, [{gp: 17, tkl: 45, sk: 17}])[0].k, 'Sack artist');
});
test('every draft trait has a tag', () => {
  const src = readFileSync(new URL('../engine.js', import.meta.url), 'utf8'), body = src.slice(src.indexOf('const TRAITS ='), src.indexOf('function eggOf'));
  for (const m of body.matchAll(/(\w+): \[([^\]]+)\]/g)) for (const t of m[2].match(/'([^']+)'/g).map(x => x.slice(1, -1))) assert.ok(T.styles({pos: m[1], ovr: 70, draft: 5, tr: [t]}).length, `${m[1]} ${t}`);
});
