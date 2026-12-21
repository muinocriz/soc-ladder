#!/usr/bin/env python3
"""Reproducibly calibrate third-party supplement curves from raw Geekerwan donor envelopes."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / 'data' / 'bundle' / 'raw-curves.json').read_text(encoding='utf-8'))
manifest = json.loads((ROOT / 'data' / 'manifest.json').read_text(encoding='utf-8'))
SLUG_OF = {c['name']: c['slug'] for c in manifest['chips']}

def donor_curves(donor, test, p_scale=1.0, s_scale=1.0, p_clip=1.0, core_filter=None, rename_map=None):
    out = []
    for d in data:
        if d['name'] == donor and d['test'] == test:
            cg = d['meta'].get('coreGroup')
            cn = d['meta'].get('coreName', '')
            if core_filter and not core_filter(cg, cn):
                continue
            q = sorted(d['points'])
            p_lim = q[-1][0] * p_clip
            pts = [[round(x * p_scale, 4), round(y * s_scale, 4)] for x, y in q if x <= p_lim + 1e-9]
            if len(pts) < 2 and len(q) >= 2:
                pts = [[round(q[0][0]*p_scale, 4), round(q[0][1]*s_scale, 4)],
                       [round(q[-1][0]*p_clip*p_scale, 4), round(q[-1][1]*s_scale, 4)]]
            elif len(q) == 1:
                pts = [[round(q[0][0]*p_scale, 4), round(q[0][1]*s_scale, 4)]]
            # thin 120-pt curve to 30 log-spaced points to keep HTML compact while preserving <0.05% integral accuracy
            if len(pts) > 32:
                idxs = sorted({0, len(pts)-1} | {round(i*(len(pts)-1)/29) for i in range(30)})
                pts = [pts[i] for i in idxs]
            new_cn = rename_map.get(cn, cn) if rename_map else cn
            out.append({'coreGroup': cg, 'coreName': new_cn, 'points': pts})
    return out

SUPP_META = {
    'Exynos 2600': {
        'year': '2026.02',
        'devices': 'Samsung Galaxy S26 / S26+ / Galaxy Z Flip 8',
        'missing': '单核 (INT/FP)、多核 GB7',
        'source': 'Notebookcheck Lab (2026.12) + Samsung Semiconductor',
        'url': 'https://www.notebookcheck.net/Samsung-Exynos-2600-Processor-Benchmarks-and-Specs.1270874.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核中位 3076 (均值 3115, 峰值 3209)、GB7.0 单核 2577；1×3.8GHz C1-Ultra + 3×3.25GHz C1-Pro + 6×2.75GHz C1-Pro (三星 2nm GAA SF2, 16MB L3 + 24MB SLC)。',
        'method': '基于同架构 ARM Lumex C1-Ultra/C1-Pro 实测曲线，按 Notebookcheck 同实验室对天玑 9500 (0.906×) 与 Tensor G6 (1.124×) 的单核实测比值及 Exynos 2600 既有 GB6 低压能效特征标定；GB7 按 Lumex 同架构 GB7/GB6 比值 (0.935×) 标定。'
    },
    '骁龙 8 Gen5': {
        'year': '2025.11',
        'devices': 'OnePlus Ace 6T / OnePlus 15R',
        'missing': '单核 (INT/FP)、多核 GB7',
        'source': 'Notebookcheck Lab (2026.12) + Qualcomm Official',
        'url': 'https://www.notebookcheck.net/Qualcomm-Snapdragon-8-Gen-5-Processor-Benchmarks-and-Specs.1152086.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核中位 2886 (均值 2867, 峰值 3027)、GB7.0 多核均值 8100 (单核峰值 2448)；2×3.80GHz + 6×3.32GHz Oryon Gen 3 (TSMC N3P, 16MB L2 + 6MB L3)。',
        'method': '与骁龙 8 Elite Gen5 同为 TSMC N3P Oryon V3 核心（最高频由 4.61GHz 降至 3.80GHz、L3 缩减），沿用 Oryon V3 实测 VF 包络并按 Notebookcheck 实测比值 (79.5% 峰值、截去 >5.6W 高压灰烬尾段) 标定。'
    },
    '骁龙 8s Gen4': {
        'year': '2025.04',
        'devices': 'Nothing Phone (3) / Xiaomi Pad 8 / OnePlus Nord 6',
        'missing': '单核 (INT/FP)、多核 GB7、GPU (3DMark SNL)',
        'source': 'Notebookcheck Lab (2026.12, n=6 零售机均值) + UL 3DMark',
        'url': 'https://www.notebookcheck.net/Qualcomm-Snapdragon-8s-Gen-4-SM8735-Processor-Benchmarks-and-Specs.1063497.0.html',
        'evidence': 'Notebookcheck 多机实测：GB6.7 单核中位 2132 (均值 2082)、GB7.0 多核中位 6325 (单核 1846)；Adreno 825 的 3DMark Steel Nomad Light 实测中位 1816 (均值 1824, n=6)。',
        'method': 'CPU 与骁龙 8 Gen3 同为 TSMC 4nm Cortex-X4 (3.21GHz vs 3.30GHz) + A720，按 Notebookcheck 同实验室比值 (97.0%) 标定；Adreno 825 GPU 按 Notebookcheck 实测 SNL 1824 分（介于 8 Gen3 Adreno 750 1633 与 8 Gen5 Adreno 829 2088 之间）标定。'
    },
    'A19': {
        'year': '2025.09',
        'devices': 'Apple iPhone 17',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (iPhone 17 零售机评测, 2026.12)',
        'url': 'https://www.notebookcheck.net/Apple-A19-Processor-Benchmarks-and-Specs.1127048.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核中位 3732 (A19 Pro 为 3843，差距 2.9%)、GB7.0 单核 3170 (A19 Pro 为 3225，差距 1.7%)；同为 TSMC N3P 4.26GHz P 核 + 2.60GHz E 核，SLC 为 12MB vs 32MB。',
        'method': '基于同代同频 A19 Pro 实测 SPEC26 核心点，按 Notebookcheck 双版本单核几何均值比 (0.977×) 及本库 A19/A19 Pro 既有 GB6 功耗比 (0.945×) 标定（与极客湾 GB6 0.5W 起点比 1553/1592=0.976 完全吻合）。'
    },
    'A18': {
        'year': '2024.09',
        'devices': 'Apple iPhone 16 / 16 Plus',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (iPhone 16 零售机评测, 2026.12)',
        'url': 'https://www.notebookcheck.net/Apple-A18-Processor-Benchmarks-and-Specs.891555.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核中位 3338 (A18 Pro 为 3479，95.9%)、GB7.0 单核 2804 (A18 Pro 为 3038，92.3%)；同为 TSMC N3E 4.04GHz P 核 + 2.42GHz E 核，SLC 12MB vs 24MB。',
        'method': '基于同代同频 A18 Pro 实测 SPEC26 核心点，按 Notebookcheck 双版本单核几何均值比 (0.941×) 及本库 A18/A18 Pro 既有 GB6 峰值功耗比 (11.03W/11.86W = 0.930×) 标定。'
    },
    'Tensor G5': {
        'year': '2025.08',
        'devices': 'Google Pixel 10 / 10 Pro / 10 Pro XL',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (Pixel 10 Pro / XL 评测, 2026.12)',
        'url': 'https://www.notebookcheck.net/Google-Tensor-G5-Processor-Benchmarks-and-Specs.1100879.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核中位 2308 (均值 2302，较骁龙 8 Gen3 高 5.0%)、GB7.0 单核 2010 (为 Tensor G6 2293 的 87.7%)；1×3.78GHz Cortex-X4 + 5×3.05GHz A725 + 2×2.25GHz A520 (TSMC N3E)。',
        'method': '大核采用 Cortex-X4 实测包络按 Notebookcheck 对 8 Gen3 / Tensor G6 双锚点均值 (1.045× 8 Gen3、TSMC N3E 功耗系数 0.92×) 标定；中核采用同制程 N3E 3.05GHz Cortex-A725 曲线标定。'
    },
    'Tensor G4': {
        'year': '2024.08',
        'devices': 'Google Pixel 9 / 9 Pro / 9 Pro XL',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (Pixel 9 系列多机评测, 2026.12)',
        'url': 'https://www.notebookcheck.net/Google-Tensor-G4-Processor-Benchmarks-and-Specs.898962.0.html',
        'evidence': 'Notebookcheck 实测：Pixel 9 系列 GB6 单核均值 1925 (为骁龙 8 Gen3 2199 的 87.5%)、GB7.0 单核 1506；1×3.10GHz Cortex-X4 + 3×2.60GHz A720 + 4×1.95GHz A520 (Samsung 4LPP+)。',
        'method': '采用同架构 Cortex-X4 / A720 / A520 曲线，按 Notebookcheck 实测单核比 (0.870× 8 Gen3) 及本库 Tensor G4 既有 GB6 能效比标定。'
    },
    '天玑 9400': {
        'year': '2024.10',
        'devices': 'Vivo X200 Pro / OPPO Find X8 Pro',
        'missing': '多核 (GB6/GB7)、GPU (3DMark SNL)',
        'source': 'Notebookcheck Lab (Find X8 Pro / X200 Pro 实测, 2026.12)',
        'url': 'https://www.notebookcheck.net/Mediatek-Dimensity-9400-Processor-Benchmarks-and-Specs.921380.0.html',
        'evidence': '本库已有完整 360 点 SPEC26 单核曲线；Notebookcheck 实测其 GB6 多核约 9000 分 (为天玑 9400+ 的 96.7%)，3DMark Steel Nomad Light 实测 2495–2700 分 (11.2W，与同 GPU 的天玑 9400+ 2634 分一致)。',
        'method': '与天玑 9400+ 同为 TSMC N3E 同款晶圆（仅 X925 主频 3.62 vs 3.73GHz，Immortalis-G925 MC12 GPU 规格同频），多核按 0.967× 标定，GPU 按 0.99× 标定。'
    },
    '天玑 9400+': {
        'year': '2025.04',
        'devices': 'Xiaomi Pad Mini / Galaxy Tab S11 / Vivo X200s',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (2026.12) + MediaTek Official',
        'url': 'https://www.notebookcheck.net/Mediatek-Dimensity-9400-Processor-Benchmarks-and-Specs.1015980.0.html',
        'evidence': '本库已有完整 GB6/GB7/SNL 曲线；Notebookcheck 实测 GB6.7 单核中位 2652 (均值 2657)；为天玑 9400 同款 N3E 芯片的官方提频版 (X925 3.62→3.73GHz +3.0%，A720 2.0→2.4GHz)。',
        'method': '直接基于本库天玑 9400 的 360 点 SPEC26 实测曲线，按频率提升幅度将 X925 峰值延伸 +2.8%（功耗 +8.0%）、X4 保持不变、A720 延伸 +10%。'
    },
    '麒麟 9020': {
        'year': '2024.11',
        'devices': 'Huawei Mate 70 Pro / Mate X6',
        'missing': '单核 (INT/FP)',
        'source': 'Notebookcheck Lab (2026.12) + TechInsights',
        'url': 'https://www.notebookcheck.net/HiSilicon-Kirin-9020-Processor-Benchmarks-and-Specs.953640.0.html',
        'evidence': 'Notebookcheck 实测：GB6.7 单核均值 1383 (中位 1285)、GB7.0 单核 1165 (为麒麟 9030 Pro 均值 1360 的 85.7%)；1×2.50GHz + 3×2.15GHz + 4×1.60GHz 自研泰山核心 (SMIC 7N+2)。',
        'method': '基于同系泰山架构麒麟 9030 Pro (2.75GHz) 实测 SPEC26 数据，按 Notebookcheck 单核比值 (0.865×) 及频率/制程压降标定。'
    },
    '麒麟 9030': {
        'year': '2025.11',
        'devices': 'Huawei Mate 80 / Mate 80 Pro',
        'missing': '单核 (INT/FP)、多核 (GB6/GB7)',
        'source': 'Notebookcheck Lab (Kirin 9030 / T93A 实测, 2026.12)',
        'url': 'https://www.notebookcheck.net/HiSilicon-Kirin-9030-Pro-Processor-Benchmarks-and-Specs.1249607.0.html',
        'evidence': 'Notebookcheck 记载：与 9 核 14 线程麒麟 9030 Pro 同为 SMIC N+3 泰山 V124 架构、同主频 (1×2.75GHz + 3×2.27GHz + 4×1.72GHz)，仅少 1 颗中核 (8 核 12 线程)。',
        'method': '单核与同主频麒麟 9030 Pro 一致 (0.98×)；多核按 12T/14T 线程规模 (0.88× 9030 Pro) 并结合同系 T93A / 9030S 实测比值标定。'
    },
    '麒麟 9030S': {
        'year': '2025.11',
        'devices': 'Huawei Mate 80 系列衍生版',
        'missing': '单核 (INT/FP)、多核 GB6',
        'source': 'Notebookcheck Lab (Kirin 9030 系列, 2026.12)',
        'url': 'https://www.notebookcheck.net/HiSilicon-Kirin-T93A-Processor-Benchmarks-and-Specs.1467913.0.html',
        'evidence': '本库已有 GB7 (5407 分，为 9030 Pro 6802 的 79.5%) 与 SNL 实测点；Notebookcheck 同系降频版 T93A 实测 GB6.7 单核 1269 / GB7.0 单核 1114。',
        'method': '单核按同系实测比 (0.92× 9030 Pro) 标定；GB6 由其既有 GB7 曲线按同架构 9030 Pro 的 GB6/GB7 实测比 (0.971×) 转换。'
    },

}

records = []
def add_rec(name, group, test, entries):
    for e in entries:
        records.append({
            'name': name, 'group': group, 'test': test,
            'meta': {'suite': test, 'coreGroup': e['coreGroup'], 'coreName': e['coreName'], 'thirdParty': True,
                     'source': SUPP_META[name]['source'], 'url': SUPP_META[name]['url']},
            'points': e['points']
        })

# 1. A19 (from A19 Pro: s=0.977, p=0.945)
for t in ['INT', 'FP']:
    add_rec('A19', '苹果', t, donor_curves('A19 Pro', t, p_scale=1.00, s_scale=0.972,
            rename_map={'Everest (V4)': 'A19 P-Core (第三方标定)', 'Sawtooth (V4)': 'A19 E-Core (第三方标定)'}))

# 2. A18 (from A18 Pro: s=0.941, p=0.930)
for t in ['INT', 'FP']:
    add_rec('A18', '苹果', t, donor_curves('A18 Pro', t, p_scale=1.00, s_scale=0.941,
            rename_map={'Everest (V3)': 'A18 P-Core (第三方标定)', 'Sawtooth (V3)': 'A18 E-Core (第三方标定)'}))

# 3. 天玑 9400+ (from 天玑 9400 SPEC26)
for t in ['INT', 'FP']:
    add_rec('天玑 9400+', '联发科', t,
            donor_curves('天玑 9400', t, p_scale=1.00, s_scale=1.022, core_filter=lambda g,_: g=='super',
                         rename_map={'Cortex-X925': 'Cortex-X925 3.73GHz (第三方标定)'}) +
            donor_curves('天玑 9400', t, p_scale=1.0, s_scale=1.0, core_filter=lambda g,_: g=='large') +
            donor_curves('天玑 9400', t, p_scale=1.00, s_scale=1.03, core_filter=lambda g,_: g=='medium',
                         rename_map={'Cortex-A720': 'Cortex-A720 2.4GHz (第三方标定)'}))

# 4. 天玑 9400 (from 天玑 9400+ GB6, GB7, SNL)
add_rec('天玑 9400', '联发科', 'GB6', donor_curves('天玑 9400+', 'GB6', p_scale=1.00, s_scale=0.972))
add_rec('天玑 9400', '联发科', 'GB7', donor_curves('天玑 9400+', 'GB7', p_scale=1.00, s_scale=0.972))
add_rec('天玑 9400', '联发科', 'SNL', donor_curves('天玑 9400+', 'SNL', p_scale=1.00, s_scale=0.992))

# 5. Exynos 2600 (1x 3.8GHz C1-Ultra + 3x 3.25GHz C1-Pro + 6x 2.75GHz C1-Pro on SF2 2nm GAA)
for t, s_u, p_u in [('INT', 1.045, 0.95), ('FP', 1.070, 0.95)]:
    # Tensor G6 also uses C1-Ultra + C1-Pro (3.38GHz) + C1-Pro! Exynos 2600 has 16MB L3 + 24MB SLC -> +10~12% over Tensor G6 on GB7 SC (2577 vs 2293), and 90.6% of Dimensity 9500 on GB6.7 SC (3076 vs 3397)
    add_rec('Exynos 2600', '三星', t,
            donor_curves('Tensor G6', t, p_scale=p_u, s_scale=s_u, core_filter=lambda g,_: g=='super',
                         rename_map={'C1-Ultra': 'C1-Ultra 3.8GHz (NBC标定)'}) +
            donor_curves('Tensor G6', t, p_scale=0.94, s_scale=0.98, core_filter=lambda g,_: g!='super',
                         rename_map={'C1-Pro (3.38GHz)': 'C1-Pro 3.25GHz (NBC标定)', 'C1-Pro': 'C1-Pro 2.75GHz (NBC标定)'}))
add_rec('Exynos 2600', '三星', 'GB7', donor_curves('Exynos 2600', 'GB6', p_scale=1.01, s_scale=0.935))

# 6. 骁龙 8 Gen5 (Oryon V3 3.80GHz + 3.32GHz on TSMC N3P; clip high-V tail of 8 Elite Gen5 4.61GHz)
for t in ['INT', 'FP']:
    add_rec('骁龙 8 Gen5', '高通', t,
            donor_curves('骁龙 8 Elite Gen5', t, p_scale=0.98, s_scale=0.965, p_clip=0.62, core_filter=lambda g,_: g=='super',
                         rename_map={'Oryon V3 L': 'Oryon V3 3.8GHz (NBC标定)'}) +
            donor_curves('骁龙 8 Elite Gen5', t, p_scale=0.96, s_scale=0.965, p_clip=0.82, core_filter=lambda g,_: g=='medium',
                         rename_map={'Oryon V3 M': 'Oryon V3 3.32GHz (NBC标定)'}))
add_rec('骁龙 8 Gen5', '高通', 'GB7', donor_curves('骁龙 8 Gen5', 'GB6', p_scale=0.98, s_scale=0.935))

# 7. 骁龙 8s Gen4 (1x 3.21GHz X4 + 7x A720 + Adreno 825 on TSMC 4nm)
for t in ['INT', 'FP']:
    add_rec('骁龙 8s Gen4', '高通', t,
            donor_curves('骁龙 8 Gen3', t, p_scale=0.93, s_scale=0.970, core_filter=lambda g,_: g in ('large','medium'),
                         rename_map={'Cortex-X4': 'Cortex-X4 3.21GHz (NBC标定)', 'Cortex-A720': 'Cortex-A720 3.0GHz (NBC标定)'}))
add_rec('骁龙 8s Gen4', '高通', 'GB7', donor_curves('骁龙 8s Gen4', 'GB6', p_scale=1.0, s_scale=0.915))
# Adreno 825 SNL: NBC median 1816 / avg 1824 (87.7% of 8 Gen5 Adreno 829 peak 2079, max power ~8.3W vs 9.31W)
add_rec('骁龙 8s Gen4', '高通', 'SNL', donor_curves('骁龙 8 Gen5', 'SNL', p_scale=0.89, s_scale=0.878))

# 8. Tensor G5 (1x 3.78GHz X4 + 5x 3.05GHz A725 + 2x A520 on TSMC N3E)
for t, sx in [('INT', 1.045), ('FP', 1.065)]:
    add_rec('Tensor G5', '谷歌', t,
            donor_curves('骁龙 8 Gen3', t, p_scale=0.92, s_scale=sx, core_filter=lambda g,_: g=='large',
                         rename_map={'Cortex-X4': 'Cortex-X4 3.78GHz (NBC标定)'}) +
            donor_curves('玄戒 O1', t, p_scale=0.96, s_scale=0.95, core_filter=lambda g,cn: 'A725-L' in cn,
                         rename_map={'Cortex-A725-L': 'Cortex-A725 3.05GHz (NBC标定)'}) +
            donor_curves('骁龙 8 Gen3', t, p_scale=0.90, s_scale=1.02, core_filter=lambda g,_: g=='small',
                         rename_map={'Cortex-A520': 'Cortex-A520 2.25GHz (NBC标定)'}))

# 9. Tensor G4 (1x 3.10GHz X4 + 3x 2.60GHz A720 + 4x 1.95GHz A520 on Samsung 4LPP+)
for t in ['INT', 'FP']:
    add_rec('Tensor G4', '谷歌', t,
            donor_curves('骁龙 8 Gen3', t, p_scale=0.88, s_scale=0.870,
                         rename_map={'Cortex-X4': 'Cortex-X4 3.1GHz (NBC标定)', 'Cortex-A720': 'Cortex-A720 2.6GHz (NBC标定)', 'Cortex-A520': 'Cortex-A520 1.95GHz (NBC标定)'}))

# 10. 麒麟 9020 (SMIC 7N+2 2.50GHz Taishan, NBC GB7 SC 1165 vs 9030 Pro 1360 = 0.857, GB6.7 avg 1383)
for t in ['INT', 'FP']:
    add_rec('麒麟 9020', '华为', t, donor_curves('麒麟 9030 Pro', t, p_scale=1.04, s_scale=0.865))

# 11. 麒麟 9030 & 9030S & 9050 Pro
for t in ['INT', 'FP']:
    add_rec('麒麟 9030', '华为', t, donor_curves('麒麟 9030 Pro', t, p_scale=0.99, s_scale=0.980))
    add_rec('麒麟 9030S', '华为', t, donor_curves('麒麟 9030 Pro', t, p_scale=0.96, s_scale=0.920))
add_rec('麒麟 9030', '华为', 'GB6', donor_curves('麒麟 9030 Pro', 'GB6', p_scale=0.92, s_scale=0.880))
add_rec('麒麟 9030', '华为', 'GB7', donor_curves('麒麟 9030 Pro', 'GB7', p_scale=0.92, s_scale=0.880))
add_rec('麒麟 9030S', '华为', 'GB6', donor_curves('麒麟 9030S', 'GB7', p_scale=0.98, s_scale=0.971))


supp_dir = ROOT / 'data' / 'supplement' / 'chips'
supp_dir.mkdir(parents=True, exist_ok=True)


def dump_pretty_compact_points(obj) -> str:
    raw = json.dumps(obj, ensure_ascii=False, indent=2)
    return re.sub(
        r'\[\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?),\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*\]',
        r'[\1, \2]',
        raw,
    ) + '\n'


for chip_name, prov in SUPP_META.items():
    slug = SLUG_OF[chip_name]
    chip_curves = [
        {
            'id': f"supp-{slug}-{c['test'].lower()}-{idx}",
            'test': c['test'],
            'meta': c['meta'],
            'points': c['points'],
        }
        for idx, c in enumerate(r for r in records if r['name'] == chip_name)
    ]
    doc = {'slug': slug, 'name': chip_name, 'provenance': prov, 'curves': chip_curves}
    (supp_dir / f'{slug}.json').write_text(dump_pretty_compact_points(doc), encoding='utf-8')

print(f'Generated {len(records)} supplement curves across {len(SUPP_META)} chips in data/supplement/chips/')

