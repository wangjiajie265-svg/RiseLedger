"use strict";
const $ = (id) => document.getElementById(id);
let dataset,
  doc,
  profile,
  segment = 0,
  windowStart = 0,
  picked = null,
  pairs = [],
  page = 0,
  title = "";
const num = (n) => (n / 1000).toFixed(3).replace(/\.?0+$/, "");
const approx = (n) => (n === 0 ? "0" : (Math.floor(n / 100) / 10).toFixed(1));
const meters = (n) => num(n) + " m";
const size = 5;
function cursorAt(start) {
  windowStart = Math.max(0, Math.min(start, profile[segment].savings.length - profile[segment].span - 1));
  $("window").value = windowStart;
  const p = profile[segment],
    s = doc.segments[segment];
  if (!p.span) {
    $("cursor").textContent = "无窗口";
    $("probe").textContent = "当前分段没有可忽略的内部窗口。图中的深绿色是全程下界所采用的取值方案。";
  } else {
    const delta = p.savings[windowStart];
    $("cursor").textContent = "第 " + (windowStart + 1) + "–" + (windowStart + p.span) + " 点";
    $("probe").textContent =
      `假设只忽略此窗口，全程下界为 ${meters(doc.full - delta)}，比保留全部读数少 ${meters(delta)}。深绿线与导出报告始终采用全程最不利情形。`;
  }
  draw();
}
function switchSegment(id) {
  segment = id;
  $("segment").value = String(id);
  picked = null;
  const p = profile[id];
  $("window").disabled = p.span === 0;
  $("window").max = Math.max(1, p.savings.length - p.span - 1);
  cursorAt(p.best >= 1 ? p.best : 1);
}
function worst() {
  const t = doc.segments.findIndex((s) => s.omit);
  switchSegment(t === -1 ? 0 : t);
  page = 0;
  showPairs();
}
function calc() {
  const e = Math.round(+$("e").value * 1000),
    k = +$("k").value;
  if (!$("e").value || !$("k").value) throw Error("请输入误差和窗口长度。");
  const records = dataset.records;
  doc = Rise.report(records, e, k);
  profile = Rise.scan(records, e, k).tracks;
  $("tune").value = Math.min(20, e / 1000);
  $("error").textContent = "";
  $("lower").textContent = approx(doc.lower);
  $("raw").textContent = meters(doc.raw);
  $("full").textContent = meters(doc.full);
  $("delta").textContent = "−" + meters(doc.drop);
  const index = doc.segments.findIndex((s) => s.omit);
  const omit = doc.segments[index]?.omit;
  $("summary").textContent =
    `共检查 ${doc.tested.toLocaleString()} 个窗口。` +
    (omit
      ? `影响最大的是第 ${index + 1} 段的第 ${omit[0] + 1}–${omit[0] + omit[1]} 个读数。`
      : "忽略窗口无法进一步降低下界。");
  const n = records.reduce((a, h) => a + h.length, 0);
  $("source").textContent = title + "　/　" + n.toLocaleString() + " 点　·　" + records.length + " 段";
  $("segment").replaceChildren(
    ...records.map((h, i) => new Option(`第 ${i + 1} 段 · ${h.length} 点`, String(i))),
  );
  pairs = doc.segments
    .flatMap((s, t) => s.pairs.map(([a, b, c]) => ({ a, b, c, t, d: s.heights[b] - s.heights[a] })))
    .sort((a, b) => b.c - a.c);
  $("detail").textContent =
    `${pairs.length.toLocaleString()} 个区间的可确认爬升合计 ${meters(doc.lower)}。每段扣除 ${meters(2 * e)} 端点误差。点击一行可定位到图中。`;
  $("privacy").textContent =
    `跳过 ${dataset.missing} 个缺少海拔的轨迹点、${dataset.empty} 个空段。主数值向下保留 0.1 米。这里是在指定假设下成立的下界，无法判断某段记录是否真的失真。`;
  const settings = [...new Set([0, 1000, 3000, 5000, 10000, 20000, e])].sort((a, b) => a - b);
  $("curve").innerHTML = settings
    .map((v) => {
      const value = v === doc.error ? doc.lower : Rise.scan(records, v, k).lower;
      return `<button class="${v === e ? "on" : ""}" data-e="${v}">${num(v)} m<b style="width:${doc.raw ? (100 * value) / doc.raw : 0}%"></b><span>${approx(value)} m</span></button>`;
    })
    .join("");
  worst();
}
function showPairs() {
  const rows = pairs.slice(page * size, page * size + size);
  $("pairs").innerHTML =
    rows
      .map(
        (p, i) =>
          `<button data-key="${page * size + i}" class="pair ${p === picked ? "on" : ""}"><span>${p.t + 1}</span><span>${p.a + 1} → ${p.b + 1}</span><span>${meters(p.d)}</span><span>${meters(p.c)}</span></button>`,
      )
      .join("") || "<p>在当前假设下，可以构造一条没有上升的曲线。</p>";
  $("page").textContent = `${page + 1} / ${Math.max(1, Math.ceil(pairs.length / size))}`;
  $("back").disabled = page === 0;
  $("next").disabled = (page + 1) * size >= pairs.length;
}
function draw() {
  const c = $("plot"),
    g = c.getContext("2d"),
    w = c.clientWidth,
    h = c.clientHeight;
  if (!w || !doc) return;
  const factor = Math.min(3, Math.max(2, devicePixelRatio || 1));
  c.width = Math.round(w * factor);
  c.height = Math.round(h * factor);
  g.scale(factor, factor);
  const s = doc.segments[segment],
    p = profile[segment],
    n = s.heights.length;
  const x0 = 44,
    x1 = w - 10,
    y0 = 23,
    y1 = h - 106,
    W = x1 - x0,
    H = y1 - y0;
  const x = (i) => (n === 1 ? x0 + W * 0.5 : x0 + (W * i) / (n - 1));
  let lo = Infinity,
    hi = -Infinity;
  for (const v of s.heights) {
    lo = Math.min(lo, v - doc.error);
    hi = Math.max(hi, v + doc.error);
  }
  const padding = Math.max((hi - lo) * 0.09, 500);
  lo -= padding;
  hi += padding;
  const y = (v) => y1 - (H * (v - lo)) / (hi - lo);
  g.font = "11px Consolas,monospace";
  g.textBaseline = "middle";
  function line(xa, ya, xb, yb, color, weight = 1) {
    g.beginPath();
    g.moveTo(xa, ya);
    g.lineTo(xb, yb);
    g.strokeStyle = color;
    g.lineWidth = weight;
    g.stroke();
  }
  function tag(label, X, Y, fill, align = "left") {
    g.textAlign = align;
    g.fillStyle = fill;
    g.fillText(label, X, Y);
  }
  tag("m", 1, 7, "#647871");
  for (let i = 0; i <= 4; i++) {
    const Y = y0 + (H * i) / 4;
    line(x0, Y, x1, Y, "#dbe3dd");
    tag(
      ((hi - ((hi - lo) * i) / 4) / 1000).toFixed(hi - lo < 10000 ? 1 : 0),
      x0 - 6,
      Y,
      "#687b6e",
      "right",
    );
  }
  const steps = w < 400 ? 3 : 6;
  for (let j = 0; j <= steps; j++) {
    const X = x0 + (W * j) / steps;
    line(X, y0, X, y1, "#edf1ea");
    tag(
      Math.round(1 + ((n - 1) * j) / steps),
      X,
      y1 + 14,
      "#687b6e",
      j === steps ? "right" : j ? "center" : "left",
    );
  }
  const path = (arr, fill, stroke, width) => {
    g.beginPath();
    g.moveTo(x(0), y(arr[0]));
    if (n === 1) g.lineTo(x(0) + 1, y(arr[0]));
    const step = Math.max(1, Math.floor(n / (W * 2)));
    for (let a = 0; a < n; a += step) {
      let left = -1,
        right = -1;
      for (let j = a; j < Math.min(n, a + step); j++) {
        if (arr[j] === null) continue;
        if (left === -1 || arr[j] < arr[left]) left = j;
        if (right === -1 || arr[j] > arr[right]) right = j;
      }
      if (left < 0) continue;
      if (left > right) [left, right] = [right, left];
      g.lineTo(x(left), y(arr[left]));
      if (left !== right) g.lineTo(x(right), y(arr[right]));
    }
    g.lineTo(x(n - 1), y(arr[n - 1]));
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.lineJoin = "round";
    g.stroke();
    if (fill) {
      g.lineTo(x(n - 1), y1);
      g.lineTo(x(0), y1);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }
  };
  const gradient = g.createLinearGradient(0, y0, 0, y1);
  gradient.addColorStop(0, "#80b688dc");
  gradient.addColorStop(0.65, "#b3d5acbb");
  gradient.addColorStop(1, "#dfedc855");
  path(s.heights, "#93aaa32e", "#829b90", 1);
  path(s.z, gradient, "#165d46", 2);
  if (s.omit) {
    const a = s.omit[0] - 1,
      b = a + s.omit[1] + 1;
    line(x(a), y(s.z[a]), x(b), y(s.z[b]), "#fff", 3);
    g.setLineDash([3, 2]);
    line(x(a), y(s.z[a]), x(b), y(s.z[b]), "#145840", 2);
    g.setLineDash([]);
  }
  if (picked && picked.t === segment) {
    const { a, b, c } = picked;
    line(x(a), y(s.z[a]), x(b), y(s.z[b]), "#294a36", 1.6);
    for (const j of [a, b]) {
      g.fillStyle = "#144e39";
      g.beginPath();
      g.arc(x(j), y(s.z[j]), 5, 0, 2 * Math.PI);
      g.fill();
      g.strokeStyle = "white";
      g.stroke();
    }
    tag("+" + meters(c), Math.min(x1 - 38, Math.max(x0 + 38, (x(a) + x(b)) / 2)), 10, "#164635", "center");
  }
  const base = h - 8,
    high = h - 56;
  line(x0, base, x1, base, "#bcc7bb");
  tag("忽略窗口后可减少的爬升", x0, h - 72, "#647469");
  if (p.span) {
    g.fillStyle = "#c15524";
    for (let i = 1; i < n - p.span; i++) {
      const dy = ((base - high) * p.savings[i]) / Math.max(1, p.drop);
      if (dy) g.fillRect(x(i), base - dy, Math.max(0.85, W / n), dy);
    }
    const a = x(windowStart),
      b = x(windowStart + p.span);
    g.fillStyle = "#e881392a";
    g.fillRect(a, y0, Math.max(b - a, 2), H);
    line(a, y0, a, y1, "#c15524", 1);
    line(a, high, a, base, "#903811", 1.5);
    tag("−" + approx(p.savings[windowStart]) + " m", x1, h - 72, "#af4919", "right");
  }
}
function update() {
  try {
    calc();
    $("proof").disabled = false;
  } catch (e) {
    $("error").textContent = e.message + " 已保留上次有效结果。";
    $("proof").disabled = true;
  }
}
function init(data, name) {
  dataset = data;
  title = name;
  $("e").value = 3;
  $("k").value = 7;
  update();
}
$("tune").oninput = (e) => {
  $("e").value = e.target.value;
  update();
};
$("e").onchange = $("k").onchange = update;
$("segment").onchange = (e) => {
  switchSegment(+e.target.value);
  showPairs();
};
$("window").oninput = (e) => cursorAt(+e.target.value);
$("plot").onclick = (e) => {
  const p = profile[segment];
  if (p.span)
    cursorAt(
      Math.max(1, Math.round(((e.offsetX - 44) / ($("plot").clientWidth - 54)) * (p.savings.length - 1))),
    );
};
$("reset").onclick = worst;
$("curve").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) {
    $("e").value = +b.dataset.e / 1000;
    update();
  }
};
$("pairs").onclick = (e) => {
  const b = e.target.closest("[data-key]");
  if (!b) return;
  const q = pairs[+b.dataset.key];
  if (q.t !== segment) switchSegment(q.t);
  picked = q;
  showPairs();
  draw();
};
$("back").onclick = () => {
  page--;
  showPairs();
};
$("next").onclick = () => {
  page++;
  showPairs();
};
$("proof").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: "application/json" }));
  a.download = "RiseLedger-proof.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$("open").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 32 * 1024 * 1024) throw Error("文件超过 32 MiB。");
    init(GPX.parse(await f.text()), f.name);
  } catch (err) {
    $("error").textContent = err.message + " 已保留原轨迹。";
  } finally {
    e.target.value = "";
  }
};
$("help").onclick = () => $("guide").showModal();
$("close").onclick = () => $("guide").close();
$("demo").onclick = () => init(GPX.sample(), "合成示例 · 松岭环线");
$("demo").click();
new ResizeObserver(draw).observe($("plot"));
