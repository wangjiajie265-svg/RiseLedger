"use strict";
const Rise = (() => {
  // Heights, lower bounds and path costs are all integer millimetres.
  function validate(records, e, k) {
    if (!Number.isSafeInteger(e) || e < 0 || e > 1000000) throw Error("误差半径应在 0 到 1000 米之间。");
    if (!Number.isInteger(k) || k < 0 || k > 100000)
      throw Error("忽略窗口必须是非负整数，最多 100000 个点。");
    if (!Array.isArray(records) || !records.length || records.length > 2000)
      throw Error("请使用 1 到 2000 个轨迹分段。");
    let total = 0;
    for (const h of records) {
      if (!Array.isArray(h) || !h.length || h.some((v) => !Number.isInteger(v) || Math.abs(v) > 1e8))
        throw Error("海拔值无效。");
      total += h.length;
    }
    if (total < 2 || total > 200000) throw Error("需要 2–200000 个有效海拔读数。");
  }
  const step = (x, g, e) => Math.max(g - e, Math.min(g + e, x));
  function minimum(h, e) {
    let x = h[0] + e,
      sum = 0;
    for (let i = 1; i < h.length; i++) {
      const y = step(x, h[i], e);
      sum += Math.max(0, y - x);
      x = y;
    }
    return sum;
  }
  // Evaluate every candidate omission by joining two one-sided cost functions.
  // prefix[i](z) = cost[i] + max(0,z-level[i]); suffix has the opposite sign.
  function profile(h, e, k) {
    const n = h.length,
      span = Math.max(0, Math.min(k, n - 2));
    const cost = new Float64Array(n),
      level = new Float64Array(n);
    let raw = 0;
    level[0] = h[0] + e;
    for (let i = 1; i < n; i++) {
      level[i] = step(level[i - 1], h[i], e);
      cost[i] = cost[i - 1] + Math.max(0, level[i] - level[i - 1]);
      raw += Math.max(0, h[i] - h[i - 1]);
    }
    const full = cost[n - 1],
      savings = new Float64Array(n);
    let best = -1,
      drop = 0,
      tail = 0,
      y = h[n - 1] - e,
      tested = 0;
    if (span)
      for (let j = n - 1; j >= span + 1; j--) {
        const i = j - span - 1;
        const joined = cost[i] + tail + Math.max(0, y - level[i]);
        const delta = full - joined;
        savings[i + 1] = delta;
        if (delta >= drop) {
          best = i + 1;
          drop = delta;
        }
        const next = step(y, h[j - 1], e);
        tail += Math.max(0, y - next);
        y = next;
        tested++;
      }
    return { raw, full, savings, span, best, drop, tested };
  }
  // Primal feasible profile and matching dual set of disjoint climb intervals.
  function proof(h, e, from = -1, span = 0) {
    const z = Array(h.length).fill(null),
      pairs = [];
    let x = h[0] + e,
      cost = 0,
      opt = 0,
      buy = h[0] + e,
      opening = 0,
      history = null,
      prefix = null;
    z[0] = x;
    for (let i = 1; i < h.length; i++) {
      if (i >= from && i < from + span) continue;
      const y = step(x, h[i], e);
      cost += Math.max(0, y - x);
      x = y;
      z[i] = x;
      if (h[i] - e - buy > opt) {
        opt = h[i] - e - buy;
        history = { start: opening, end: i, prev: prefix };
      }
      if (h[i] + e - opt < buy) {
        buy = h[i] + e - opt;
        opening = i;
        prefix = history;
      }
    }
    if (opt !== cost) throw Error("上下界不一致。");
    for (let p = history; p; p = p.prev) pairs.push([p.start, p.end, h[p.end] - h[p.start] - 2 * e]);
    pairs.reverse();
    return { z, cost, pairs };
  }
  function scan(records, e, k) {
    validate(records, e, k);
    const tracks = records.map((h) => profile(h, e, k));
    let target = -1,
      raw = 0,
      full = 0,
      drop = 0,
      tested = 0;
    tracks.forEach((p, t) => {
      raw += p.raw;
      full += p.full;
      tested += p.tested;
      if (p.best >= 0 && p.drop > drop) {
        drop = p.drop;
        target = t;
      }
    });
    return { tracks, raw, full, drop, tested, target, lower: full - drop };
  }
  function report(records, e, k) {
    const { tracks, raw, full, lower, drop, target, tested } = scan(records, e, k);
    const segments = records.map((h, t) => {
      const p = tracks[t],
        omit = t === target ? [p.best, p.span] : null;
      const witness = proof(h, e, ...(omit || []));
      return { heights: h, omit, full: p.full, ...witness };
    });
    if (segments.reduce((v, s) => v + s.cost, 0) !== lower) throw Error("分段求和校验失败。");
    return { version: 1, units: "mm", error: e, maxOmitted: k, raw, full, lower, drop, tested, segments };
  }
  return { scan, proof, minimum, profile, report, validate };
})();
if (typeof module !== "undefined") module.exports = Rise;
