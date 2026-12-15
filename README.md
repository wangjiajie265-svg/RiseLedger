# RiseLedger · 累计爬升复核

[下载离线网页](https://github.com/wangjiajie265-svg/RiseLedger/releases/download/v0.1.0/RiseLedger.html) · [手机界面](docs/mobile.png)

手表导出的爬升记录里有一个尖峰。如果每个海拔读数允许偏差 ±3 米，再允许有一小段高程完全失真，剩下的记录至少能确认多少爬升？

RiseLedger 计算这个条件下的**严格下界**，给出影响最大的连续窗口、一条达到下界的取值曲线和一组独立的爬升区间。报告可用 Python 标准库复算。

![上方为原始海拔和最低爬升方案，下方为不同窗口对结果的影响](docs/preview.png)

## 试一试

- 打开网页。合成示例的原始累计爬升为 892.737 m。允许 ±3 m 读数误差时，下界为 641.761 m。再允许 7 个连续内部读数失真时，下界为 522.475 m，定位到第 203–209 点。
- 在图上点击或拖动下方滑块，查看只忽略所选窗口时的数值。右侧主结果和报告一直采用全程最不利的情形。误差敏感度图可以切换误差假设。
- 导入本机 GPX。读取每个 trkseg 内带 ele 的 trkpt，独立汇总各段。忽略缺少海拔的点和空段，拒绝非法数字。界面中的段号和读数从 1 开始，跳过的条目不参与编号。横轴是有效读数顺序。
- 原始文件保留在设备上。导出的 JSON 包含毫米高度序列、忽略区间、取值曲线和爬升依据，不含经纬度、文件名或时间。海拔形状仍可能暴露路线特征。

最多 32 MiB、200,000 个有效读数、2,000 个非空轨迹段。支持常见 UTF-8 GPX 轨迹，参见 [GPX 1.1 格式](https://www.topografix.com/GPX/1/1/)。没有海拔的航点和路线点无法替代轨迹读数。

## What the bound means

An [elevation threshold filter](https://hillyandkriss.com/tools/gpx-elevation-analyzer/) offers one estimate of ascent. This tool asks a worst-case question under explicit assumptions. It uses the discrete analogue of [upward truncated variation](https://arxiv.org/pdf/1503.01746#page=4). The result concerns the retained readings. True continuous terrain, sensor bias outside the chosen limits and gaps between segments are unknown. A high-impact window may contain a real climb. The tool cannot tell whether a sensor malfunctioned.

Every retained reading hᵢ represents a closed interval [hᵢ − e, hᵢ + e]. Minimize the sum of positive successive changes over all compatible elevations. A single optional gap can remove up to K **interior** readings within one segment of the entire file. Original segment endpoints stay constrained. The two surviving neighbors remain connected. Omitting additional interior constraints cannot increase the minimum, so checking maximal allowed width in each segment suffices.

### Linear scan and certificate

1. Start at the highest permitted first reading. Clamp the current value to each next interval. The resulting positive changes give the minimum. More precisely, the minimum prefix cost ending at a permitted height z equals C + max(0, z − x), with x the current clamped level. Applying the next interval preserves this form by direct minimization.
2. The reverse sweep has suffix cost D + max(0, y − z). Joining a prefix and suffix across a gap costs C + D + max(0, y − x). This gives every candidate in one pass. Independent segments add, and only the single largest reduction is taken.
3. A disjoint family of uphill intervals [a,b] gives a second bound. Each contributes at least hᵦ − hₐ − 2e in the chosen height units. A running best opening and closing decision reconstructs a family attaining the clamped curve's value. The report includes both witnesses.
4. The standalone verifier checks the curve, interval order and sums. It independently repacks intervals around every candidate gap. At most one interval in an ordered disjoint family can cross a gap. Compare the best crossing choice with the best two separate families. The result must match the reported global optimum.

Each fixed-parameter solve takes linear time and storage. The UI evaluates additional sensitivity settings and sorts the displayed rises by contribution. Reports use integer millimeters. An omission is encoded as zero-based start and length. Each witness is a zero-based start, end and gain.

## Checks

```sh
python build.py
node --test tests/core.test.js
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
# Pick a downloaded JSON record to check separately
python tools/verify.py RiseLedger-proof.json
```

- On 2,400 seeded short profiles, a separate integer-height DP checked every allowable deletion length and position, totaling 33,127 nonempty omissions. The suite also exercises a 200,000-reading alternating profile.
- The [public gpxpy fixture](https://github.com/tkrajina/gpxpy/blob/120b03988024816a789458383eb9e2fea3b4b3b1/test_files/korita-zbevnica.gpx) has one empty segment and 871 readings in three nonempty segments. The raw sum was 901.231 m. At ±3 m the bound was 673.534 m, or 607.668 m with up to seven interior readings omitted. The independent verifier confirmed that value. This is a file compatibility and arithmetic check. The actual terrain elevation is unknown.

MIT
