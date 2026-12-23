# AGENTS.md

Guidelines for AI coding agents working on **数码天梯 / SoC Ladder** (`muinocriz/soc-ladder`).

## 1. Repository Architecture

This repository follows a **zero-bundler, pure static multi-ladder hub** architecture (inspired by `logo-workbench`), hosted directly on GitHub Pages from `main` root:

```text
.
├── index.html                  # Root navigation hub (light/dark adaptive, links to each ladder)
├── apple-silicon/              # 01: Apple M1–M6 Laptop Chip Ladder (Geekbench 6 + Upgrade Judge)
│   ├── index.html              # Self-contained UI with theme toggle & back-to-hub link
│   └── data.csv                # Source of truth for Apple Silicon data
├── mobile-soc/                 # 02: Mobile SoC DVFS Comprehensive Index
│   ├── index.html              # Separated static entry (vanilla ES Modules)
│   ├── css/style.css           # Responsive styles and light/dark themes
│   ├── js/theme.js             # Shared mobile header, theme preference and GitHub link
│   ├── js/config.js            # Regimes, presets, thermal caps, raw anchors, data URLs
│   ├── js/engine.js            # Pure DOM-free 4-layer DVFS scoring engine (testable in Node.js)
│   ├── js/app.js               # Async fetch loader, SVG analytics, detail modal, CSV/JSON export
│   ├── data/
│   │   ├── versions.json       # Upstream Geekerwan chart hashes
│   │   ├── manifest.json       # 38-chip index manifest
│   │   ├── raw/chips/*.json    # Source of truth: 38 raw Geekerwan per-chip JSON files
│   │   ├── supplement/chips/*.json # Source of truth: 12 third-party calibrated per-chip JSON files
│   │   └── bundle/             # Generated runtime bundles (raw-curves.json, supplement.json)
│   ├── schemas/                # JSON Schemas for raw and supplement chip files
│   └── scripts/                # split_data.py, make_supplement.py, build_bundle.py, validate.py
├── screenshots/                # README screenshots
├── README.md
└── AGENTS.md
```

### Adding a New Ladder

When adding a new hardware category (e.g., `desktop-cpu/`, `desktop-gpu/`, `tablet-soc/`):
1. Create an independent kebab-case subdirectory at repo root with its own `index.html` and data files.
2. Include a `← 数码天梯` link back to `../index.html`.
3. Add a matching card to `.grid` in root `index.html` and update the count (`02 / LADDERS` → `03 / LADDERS`) and `README.md` table.
4. Keep every ladder decoupled — avoid tight cross-directory runtime coupling and keep all paths relative (`./` or `../`) for deployment under `/soc-ladder/` on GitHub Pages.

## 2. Hard Data Integrity Invariants (DO NOT VIOLATE)

### Apple Silicon notebook rankings (`apple-silicon/`)
1. **Never mix Geekbench 7 scores into `apple-silicon/data.csv`** — all entries MUST remain Geekbench 6 CPU & Metal.
2. Preserve UTF-8 CSV structure (`chip,gen,tier,cpu_cores,gpu_cores,models,single,multi,metal,estimated`) and flag estimated metrics using `s` / `m` / `g` in `estimated`.

### Mobile SoC DVFS Ladder (`mobile-soc/`)
1. **Strict Raw vs. Third-Party Isolation**:
   - `mobile-soc/data/raw/chips/*.json` MUST contain only raw measured Geekerwan curves (`meta.thirdParty` MUST NOT be `true`).
   - `mobile-soc/data/supplement/chips/*.json` MUST only fill tests missing from that chip's `raw/chips/<slug>.json`, and every curve MUST set `meta.thirdParty = true`.
2. **Mandatory Provenance**:
   - Every file in `mobile-soc/data/supplement/chips/*.json` MUST contain all 7 `provenance` keys (`year`, `devices`, `missing`, `source`, `url`, `evidence`, `method`) with a real `https://` source URL.
   - Never fabricate benchmark results or unverified URLs. All generated curves are explicitly estimated, not direct target-chip measurements. Store donor curve IDs and actual coefficients in each curve, derive the displayed method from those coefficients, and validate reconstruction. Default to raw-only mode; never represent scenario ranks as estimation-error intervals.
3. **Zero-Drift Anchor Guarantee**:
   - `ANCHOR_NAMES` and `REF_CHIP` (`骁龙 8 Gen2`) in `mobile-soc/js/engine.js` MUST always evaluate strictly on raw curves (`useSupp = false`), guaranteeing **0.00 score drift** on all 18 original full-data Geekerwan chips when toggling third-party data ON vs. OFF.
4. **No Cross-Generation SPEC Mixing**:
   - Never mix `SPEC CPU 2017` scores directly into `SPEC CPU 2026` (`INT` / `FP`) curves.
5. **Single Source of Truth**:
   - Edit `mobile-soc/data/raw/chips/*.json`, `mobile-soc/data/supplement/chips/*.json`, or `mobile-soc/scripts/make_supplement.py` — never hand-edit `mobile-soc/data/bundle/*.json`.
   - Always recompile and validate after data changes.

## 3. Verification Commands

Run from the repository root:

```bash
# 1. Rebuild & validate Mobile SoC data bundles and schemas
python3 mobile-soc/scripts/build_bundle.py
python3 mobile-soc/scripts/make_supplement.py
python3 mobile-soc/scripts/build_bundle.py
python3 mobile-soc/scripts/validate.py

# 2. Syntax-check Mobile SoC ES modules
node --check mobile-soc/js/config.js mobile-soc/js/engine.js mobile-soc/js/app.js

# 3. Verify zero-drift invariant in Node.js (DOM-free engine test)
node --input-type=module -e "
import fs from 'fs';
import { createEngine } from './mobile-soc/js/engine.js';
import { PRESETS, THERMALS } from './mobile-soc/js/config.js';
const raw = JSON.parse(fs.readFileSync('./mobile-soc/data/bundle/raw-curves.json', 'utf8'));
const supp = JSON.parse(fs.readFileSync('./mobile-soc/data/bundle/supplement.json', 'utf8'));
const eng = createEngine(raw, supp);
const opts = { w: PRESETS[0][1], pi: THERMALS[0][1], caps: THERMALS[0][2], pAgg: 0, specTests: ['INT','FP'], gbTests: ['GB6','GB7'] };
const [rOff] = eng.rank(eng.evaluate({ ...opts, useSupp: false }));
const [rOn] = eng.rank(eng.evaluate({ ...opts, useSupp: true }));
const mapOn = new Map(rOn.map(r => [r.n, r.score]));
const maxDrift = Math.max(...rOff.map(r => Math.abs(r.score - mapOn.get(r.n))));
console.log({ rawRanked: rOff.length, suppRanked: rOn.length, maxDrift });
if (maxDrift > 1e-9) process.exit(1);
"
```

For UI changes, serve the repo root (`python3 -m http.server 8080`) and verify:
- `/` hub page loads cleanly and links to `./apple-silicon/index.html` and `./mobile-soc/index.html`.
- `/apple-silicon/` loads `data.csv`, renders all 32 configs, baseline switching, theme toggle, upgrade judge, and back-link.
- `/mobile-soc/` loads `data/bundle/*.json`, renders 30 chips (ON) / 18 chips (OFF), all 4 tabs, detail modal, and back-link with zero console errors.
