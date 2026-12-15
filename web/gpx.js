"use strict";
const GPX = (() => {
  function parse(text) {
    if (typeof text !== "string" || text.length > 32 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(text))
      throw Error("请使用 32 MiB 以内、不带文档类型声明的 GPX 文件。");
    const root = new DOMParser().parseFromString(text, "application/xml").documentElement;
    if (root.localName !== "gpx" || root.getElementsByTagName("parsererror").length)
      throw Error("XML 格式无效或缺少 GPX 根节点。");
    const children = (p, key) =>
      Array.from(p.children).filter((v) => v.localName === key && v.namespaceURI === root.namespaceURI);
    const tracks = children(root, "trk").flatMap((t) => children(t, "trkseg"));
    const records = [];
    let missing = 0,
      empty = 0;
    for (const seg of tracks) {
      const h = [];
      for (const p of children(seg, "trkpt")) {
        const v = children(p, "ele")[0]?.textContent?.trim();
        if (!v) {
          missing++;
          continue;
        }
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v) || !Number.isFinite(Number(v)))
          throw Error("发现非十进制海拔值。请检查 GPX 文件。");
        h.push(Math.round(Number(v) * 1000));
      }
      if (h.length) records.push(h);
      else empty++;
    }
    if (!records.length) throw Error("没有找到带海拔的 trk / trkseg / trkpt 轨迹点。");
    Rise.validate(records, 0, 0);
    return { records, missing, empty };
  }
  function sample() {
    let seed = 7237;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const nodes = [
      [0, 315],
      [54, 369],
      [96, 341],
      [148, 443],
      [174, 416],
      [277, 594],
      [304, 566],
      [353, 638],
      [391, 603],
      [458, 701],
      [504, 624],
      [543, 652],
      [622, 485],
      [671, 510],
      [759, 365],
      [800, 390],
    ];
    const h = [];
    let j = 0;
    for (let i = 0; i <= 800; i++) {
      if (i > nodes[j + 1][0]) j++;
      const [x, v] = nodes[j],
        [b, y] = nodes[j + 1];
      const base = v + ((y - v) * (i - x)) / (b - x) + Math.sin(i * 0.154) * 4 + Math.cos(i * 0.4) * 2;
      const glitch = i >= 202 && i <= 208 ? 116 - (i % 3) * 8 : 0;
      h.push(Math.round((base + glitch + 4 * (rnd() - 0.5)) * 1000));
    }
    return { records: [h], missing: 0, empty: 0 };
  }
  return { parse, sample };
})();
