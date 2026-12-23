# 数码天梯 · SoC Ladder

> 原 `apple-silicon-ladder` 升级为 **数码天梯（计划更名为 `soc-ladder`）**：收录多个独立的纯静态硬件性能天梯工具，统一从导航首页进入，数据与界面完全分离。

| 天梯工具 | 本地入口 | 在线入口（GitHub Pages） | 数据格式 |
| --- | --- | --- | --- |
| 导航首页 | [`index.html`](index.html) | [数码天梯首页](https://muinocriz.github.io/soc-ladder/) | — |
| 01 · Apple Silicon 笔记本芯片天梯 | [`apple-silicon/index.html`](apple-silicon/index.html) | [Apple M1 → M6 天梯](https://muinocriz.github.io/soc-ladder/apple-silicon/) | `apple-silicon/data.csv` |
| 02 · 手机芯片 DVFS 全频段综合天梯 | [`mobile-soc/index.html`](mobile-soc/index.html) | [手机芯片 DVFS 天梯](https://muinocriz.github.io/soc-ladder/mobile-soc/) | `mobile-soc/data/`（双层 JSON） |

> 注：所有页面与静态资源均采用 `./` 相对路径；仓库后续改名为 `soc-ladder` 时，无须修改任何代码路径，GitHub Pages 即可无缝切换至 `https://muinocriz.github.io/soc-ladder/`。

### 扩展新天梯约定

参考 [`logo-workbench`](https://github.com/muinocriz/logo-workbench) 的多工具工作台模式：新增天梯（如桌面 CPU、独显 GPU、平板 SoC、SSD 等）时，在根目录创建独立的英文连字符命名子目录（如 `desktop-gpu/`），将入口命名为 `index.html`，数据与样式独立存放在该子目录内，再在根目录 `index.html` 的 `.grid` 中添加入口卡片并更新本表，避免不同天梯之间相互耦合。

---

## 01 · Apple M1 → M6 笔记本芯片天梯 (`apple-silicon/`)

把 MacBook Air / Pro 搭载过的 Apple M 系列芯片（M1 到 M6，共 32 档 CPU / GPU 核数组合）按 **Geekbench 6** 成绩排成天梯，并内置两档制 **换机判定**。

### 核心功能

- **三项同屏与排序切换**：每行同时显示单核、多核、GPU（Metal）三条进度条，可按任意指标排序，同分并列。
- **任意芯片设基准（= 100）**：默认基准为 **M1（8 核 CPU / 7 核 GPU）**，支持点击任意行「设基准」并持久化到 `localStorage`。
- **世代与档位筛选**：按 M1–M6 世代、基础款 / Pro / Max 筛选；推算值前置 `≈` 标注。
- **换机判定（两档版）**：按加权几何平均综合分 $P = S^{0.40} \times M^{0.35} \times G^{0.25}$（`60% / 45%` 两档）与单核（`65% / 50%`）、多核（`55% / 40%`）、GPU（`50% / 35%`）单项触发线综合判定（单项最多提高一档）。

<p align="center">
  <img src="screenshots/换机判定.png" alt="换机判定">
  <br>
  <sub>换机判定模块，提供斩杀线功能，单一条件提升过高直接判定明显值得</sub>
</p>

<p align="center">
  <img src="screenshots/性能天梯.png" alt="性能天梯">
  <br>
  <sub>性能天梯功能，提供三种性能指标的快速基准对齐展示</sub>
</p>

### 更新数据

仅需编辑 [`apple-silicon/data.csv`](apple-silicon/data.csv)（UTF-8 编码，每行一档芯片配置：`chip, gen, tier, cpu_cores, gpu_cores, models, single, multi, metal, estimated`）。CPU 数据主要来自 [EveryMac](https://everymac.com/mac-benchmarks/index-mac-benchmarks.html)，Metal GPU 来自 Notebookcheck / MacRumors / gpu-monkey 公开测试（截至 2026 年 10 月，不与 Geekbench 7 混比）。

---

## 02 · 手机芯片 DVFS 全频段综合天梯 (`mobile-soc/`)

基于 **主板功耗（W）– 性能分数（S）DVFS 能效包络曲线** 构建的手机处理器综合性能评估与可视化系统。覆盖 38 款手机 SoC（极客湾 `socpk.com` 200 条原始实测曲线 + 近两年 12 颗缺项芯片的 68 条基于第三方跑分参考与母本曲线生成的估算曲线）。

### 核心特性

- **四层 DVFS 评分引擎**（[`mobile-soc/js/engine.js`](mobile-soc/js/engine.js)）：
  1. **多核丛集上包络**：合并大/中/小核曲线，自动识别核心接力点、能效甜点 $P_{\text{sweet}}$、电压墙拐点 $P_{\text{wall}}$（$\kappa = 3$）及末端边际功耗代价 $\kappa$。
  2. **三频段 CMOS 物理加权积分**：区分 **低频近阈值能效区**、**中频机身持续甜点区**、**高频冲刺区**，默认在手机脉冲热上限（`6 / 12 / 9.5 W`）截断，滤除实验室 20W+ 灰烬刷分。
  3. **全量程同代锚点消偏**：对缺少低功率段芯片做锚点对数消偏，定标 **骁龙 8 Gen2 = 100**。
  4. **基准无关三维合成**：支持几何平均（推荐）、调和平均（木桶短板敏感）与算术平均，输出 16 套场景 × 散热组合稳健名次区间。
- **原始实测来源与模型估算严格隔离**：
  - 顶部支持一键切换 **「仅极客湾原始实测（默认，默认权重下 18 颗完整入榜）」** ↔ **「第三方实测锚点标定（含估算，默认权重下 30 颗完整入榜）」**。
  - 全量程锚点与基准仅使用原始曲线，切换补齐开关时原 18 颗完整芯片分数 **零漂移（0.00 变动）**。
  - 内置 **「第三方跑分参考与估算溯源表」**，外部跑分是参考锚点，68 条补齐曲线由母本曲线缩放及截断生成，并非目标芯片逐点测量。每条估算记录公开母本、实际生成系数及参考链接；尚未独立验证拟合误差，16 态名次范围仅是权重与散热选择的敏感性。

### 双层 JSON 数据结构（GitHub 协作 + 静态托管）

```text
mobile-soc/
├── index.html                        # 静态入口（纯 ES Modules，零构建依赖）
├── css/style.css                     # 独立样式表
├── js/
│   ├── config.js                     # 频段、负载预设、散热形态与锚点配置
│   ├── engine.js                     # 纯数学 DVFS 引擎（无 DOM 依赖，可独立单测）
│   └── app.js                        # 异步 fetch 加载、SVG 图表、详情弹窗与导出
├── data/
│   ├── versions.json                 # 上游极客湾三张图表版本哈希
│   ├── manifest.json                 # 38 颗芯片索引清单
│   ├── raw/chips/<slug>.json         # 【源码层】38 个极客湾原始实测文件（PR Diff 清晰）
│   ├── supplement/chips/<slug>.json  # 【源码层】12 个模型估算文件（含 provenance 与 calibration）
│   └── bundle/                       # 【运行时层】由脚本打包，浏览器 3 次并行 fetch 加载
│       ├── raw-curves.json
│       └── supplement.json
├── schemas/                          # JSON Schema 校验规范
└── scripts/
    ├── split_data.py                 # 单文件拆分为按芯片 JSON
    ├── make_supplement.py            # 可复现生成 12 颗近两年补齐芯片
    ├── build_bundle.py               # 编译 data/bundle/*.json 并刷新 manifest
    └── validate.py                   # Schema、隔离红线与 bundle 一致性校验
```

### 更新手机芯片数据

```bash
cd mobile-soc
# 修改原始曲线或估算生成器后，先编译母本、再生成估算曲线：
python3 scripts/build_bundle.py
python3 scripts/make_supplement.py
python3 scripts/build_bundle.py
python3 scripts/validate.py
```

---

## 本地运行与 GitHub Pages 部署

无需安装 Node 依赖或前端打包工具：

```bash
git clone https://github.com/muinocriz/apple-silicon-ladder.git
cd apple-silicon-ladder
python3 -m http.server 8080
# 浏览器打开 http://localhost:8080
```

- **GitHub Pages**：在仓库 **Settings → Pages** 中选择 **Deploy from a branch → `main` / `/ (root)`** 即可直接托管首页及全部子天梯。

---

## 数据来源与特别鸣谢

- **Apple Silicon 天梯**：数据参考 EveryMac、Notebookcheck、MacRumors、gpu-monkey。
- **手机芯片 DVFS 天梯**：原始实测曲线来自 [极客湾 Geekerwan (`socpk.com`)](https://socpk.com/)；估算用的外部跑分参考来自 [Notebookcheck Mobile SoC Database](https://www.notebookcheck.net/Mobile-Processors-Benchmark-List.2436.0.html)、[UL 3DMark](https://www.3dmark.com/) 与 [Primate Labs Geekbench Browser](https://browser.geekbench.com/)。
- 特别感谢 [@zhoulin12138](https://github.com/zhoulin12138) 为本项目提供的思路、辅导与支持。

## License

MIT

### 手机芯片历史跑分与设备成绩

从手机天梯页顶部或芯片详情进入[历史跑分](mobile-soc/benchmarks.html)。2026-12-23 快照关联 245 个芯片条目，其中 92 个有双来源记录。包含手机、平板及极客湾历史榜的其他设备，不计入 DVFS 名次。

- 同测试同版本优先采用[极客湾](https://socpk.com/)历史榜，缺少多核成绩时取该版本极客湾原始曲线的最高分。GB7 仍缺项时，取 [Android](https://browser.geekbench.com/android-benchmarks) 和 [iOS](https://browser.geekbench.com/ios-benchmarks) 设备榜条目中位数。GB7 单核不替代 SPEC。曲线最高点与设备榜汇总值的测试条件不同，详情与 CSV 标出来源。
- 数据目录为 `mobile-soc/data/benchmarks/`。八份历史图表按官网 slug 命名，保留版本、列名与成绩。GB 和 WLE 取整数，其余保留至两位小数。缺失列与 GFX 1440p 的零值均按缺测处理。Browser 快照每行依次为设备、芯片原名、GB7 单核和多核，按同一设备条目标识或设备与芯片组合配对。437 条 Android、67 条 iOS，同名配置保留各自记录，不按用户提交数量加权。
- 本页为静态快照。更新时分别替换对应数据文件，核对图表版本和设备榜 Geekbench 版本，再执行 `node mobile-soc/scripts/test_benchmarks.mjs`。芯片别名与优先级在 `mobile-soc/js/benchmarks.js`，不将不同版本的分数相互换算。
