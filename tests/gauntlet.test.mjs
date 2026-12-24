// The daily challenge: the same for everyone, always playable to the end, and scored the same every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const GT = createRequire(import.meta.url)('../gauntlet.js');
const DATA = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const day = i => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);

// n: which way this player leans. Every step goes through a save, as it does when the page is closed
function playOut(R, n = 0) {
  let k = 0; const pick = m => (n * 7 + k * 3 + (k >> 2)) % m;
  while (R.step !== 'over') {
    assert.ok(k++ < 60, `stuck at ${R.step}`); R = JSON.parse(JSON.stringify(R));
    if (R.step === 'draft') { const L = [0, 1, 2].filter(i => GT.canPay(R, R.shop[R.squad.length][i])); assert.ok(L.length, 'there is always someone you can afford'); assert.ok(GT.draft(R, L[pick(L.length)])); assert.ok(R.left >= 0); }
    else if (R.step === 'ready') assert.ok(GT.begin(R));
    else if (R.step === 'call') { assert.equal(GT.play(R), false, 'no kickoff without both calls'); GT.call(R, 'a', GT.KINDS[pick(3)]); GT.call(R, 'd', GT.KINDS[(pick(3) + n) % 3]); assert.ok(GT.play(R)); }
    else if (R.step === 'clutch') { const b = R.big; assert.ok(GT.clutch(R, pick(2) ? 'go' : 'hold', b > 0)); assert.equal(R.big, Math.max(0, b - 1)); }
    else if (R.step === 'reward') { assert.equal(GT.rewards(R).length, 3); assert.ok(GT.take(R, pick(3))); }
    else assert.ok(GT.carryOn(R));
  }
  return R;
}

test('the daily is the same for everyone and never repeats two days running', () => {
  let last = null; const seen = new Set();
  for (let i = -3; i < 200; i++) {
    const id = GT.twistFor(day(i)).id; assert.notEqual(id, last, day(i)); last = id; seen.add(id);
  }
  assert.equal(seen.size, GT.TWISTS.length);
  assert.deepEqual(GT.forDay(day(3), DATA), GT.forDay(day(3), DATA));
  assert.notDeepEqual(GT.forDay(day(3), DATA).shop, GT.forDay(day(4), DATA).shop);
});

test('every day can be played to the end, whatever you pick, and gives the same result again', () => {
  for (let i = 0; i < 60; i++) for (let n = 0; n < 3; n++) {
    const R = playOut(GT.forDay(day(i), DATA), n), r = GT.result(R);
    assert.deepEqual(GT.result(playOut(GT.forDay(day(i), DATA), n)), r);
    assert.equal(r.score, r.parts.reduce((t, x) => t + x[1], 0)); assert.equal(r.grid.length, R.res.length * 2);
    assert.ok(R.res.every(x => x.win === (x.us > x.them)), 'the score agrees with the result');
    assert.ok(R.lives === 0 || R.res.length === GT.GAMES, 'it ends on your last life or after the last game');
    assert.ok(R.squad.every(p => p && p.ovr > 0));
  }
});

test('calls do what the screen says', () => {
  const R = GT.forDay(day(0), DATA); R.tw = 'rich';
  while (R.step === 'draft') GT.draft(R, [0, 1, 2].find(i => GT.canPay(R, R.shop[R.squad.length][i])));
  GT.begin(R); const o = R.opp[0], other = GT.KINDS.find(k => k !== o.likes);
  assert.ok(GT.worth(R, 'a', o.weak).why.some(([t, v]) => t === 'weak spot' && v > 0));
  assert.ok(GT.worth(R, 'a', o.strong).why.some(([, v]) => v < 0));
  assert.ok(GT.odds(R, o.weak, o.likes) > GT.odds(R, o.strong, other));
  const fresh = GT.worth(R, 'a', o.weak).v; R.last.a = o.weak; assert.ok(GT.worth(R, 'a', o.weak).v < fresh, 'a repeated call is worn');
  R.tw = 'legs'; assert.equal(GT.worth(R, 'a', o.weak).v, fresh, 'unless the day says calls never wear out');
  assert.equal(GT.draft(R, 0), false, 'no picks once it has started');
});

test('picks can be taken back until the first game', () => {
  const R = GT.forDay(day(1), DATA), left = R.left;
  GT.draft(R, 2); GT.draft(R, 2); GT.undraft(R); GT.undraft(R);
  assert.equal(R.left, left); assert.equal(R.squad.length, 0); assert.equal(GT.undraft(R), false);
});
