"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  R = require("../web/core.js");
test("non-overlapping arguments match the retained path", () => {
  const r = R.report([[0, 4, 23, 28, 7, 8, 9, 15]], 1, 2);
  assert.equal(r.full, 32);
  assert.equal(r.lower, 13);
  assert.deepEqual(r.segments[0].omit, [2, 2]);
  assert.deepEqual(r.segments[0].pairs, [[0, 7, 13]]);
  assert.equal(r.raw, 36);
});
test("never bridges segments, preserves endpoints, one gap globally", () => {
  const r = R.report([[0, 30, 0], [100, 135, 100], [700], [500, 504]], 0, 50);
  assert.equal(r.lower, 34);
  assert.equal(r.full, 69);
  assert.equal(r.tested, 2);
  assert.deepEqual(r.segments[1].omit, [1, 1]);
  assert.equal(r.segments[0].omit, null);
  assert.equal(R.report([[0, 4]], 2, 1).lower, 0);
  assert.equal(R.report([[0, 4]], 2, 1).segments[0].omit, null);
});
// Independent integer-height DP. Each reading enumerates every feasible value.
function oracle(h, e) {
  let states = new Map();
  for (const v of h) {
    let next = new Map();
    for (let z = v - e; z <= v + e; z++) {
      let best = states.size ? Infinity : 0;
      for (const [last, cost] of states) best = Math.min(best, cost + Math.max(0, z - last));
      next.set(z, best);
    }
    states = next;
  }
  return Math.min(...states.values());
}
test("exact against every permitted deletion and elevation for 2400 short tracks", () => {
  let seed = 951,
    windows = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let j = 0; j < 2400; j++) {
    const h = Array.from({ length: 2 + rand(12) }, () => rand(30) - 15);
    const e = rand(4),
      k = rand(8),
      a = R.profile(h, e, k);
    const full = oracle(h, e);
    let expected = full;
    for (let len = 1; len <= k; len++) {
      for (let i = 1; i + len < h.length; i++) {
        windows++;
        const value = oracle(h.slice(0, i).concat(h.slice(i + len)), e);
        if (len === a.span) assert.equal(a.savings[i], full - value);
        expected = Math.min(expected, value);
      }
    }
    const r = R.report([h], e, k);
    assert.equal(r.full, full);
    assert.equal(r.lower, expected);
    const { z, pairs } = r.segments[0];
    let prev = -1,
      total = 0,
      last = null,
      price = 0;
    for (const [start, end, gain] of pairs) {
      assert.ok(prev <= start && start < end && z[start] !== null && z[end] !== null);
      assert.equal(gain, h[end] - h[start] - 2 * e);
      total += gain;
      prev = end;
    }
    for (let i = 0; i < h.length; i++)
      if (z[i] !== null) {
        assert.ok(Math.abs(h[i] - z[i]) <= e);
        if (last !== null) price += Math.max(0, z[i] - last);
        last = z[i];
      }
    assert.equal(price, total);
    assert.equal(total, expected);
  }
  console.log({ windows });
});
test("limits and long, adversarial oscillations", () => {
  assert.throws(() => R.report([[0]], 0, 0));
  assert.throws(() => R.report([[1, 2]], -1, 0));
  const h = Array.from({ length: 200000 }, (_, i) => (i % 2 ? 100000 : 0));
  const r = R.report([h], 1000, 1);
  assert.equal(r.lower, 99999 * 98000);
});
