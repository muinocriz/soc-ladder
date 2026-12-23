// Configuration constants for the Mobile SoC DVFS Comprehensive Index.

export const DATA_URLS = {
  rawCurves: './data/bundle/raw-curves.json',
  supplement: './data/bundle/supplement.json',
  versions: './data/versions.json',
};

export const REF_CHIP = '骁龙 8 Gen2';

export const DIMS = [
  {
    label: '单核',
    color: 'var(--accent)',
    bands: [[0.6, 1.5], [1.5, 3.5], [3.5, 6.0]],
    midP: 2.0,
    desc: 'SPEC CPU 2026 单线程',
  },
  {
    label: '多核',
    color: 'var(--blue)',
    bands: [[2.0, 3.5], [3.5, 6.5], [6.5, 12.0]],
    midP: 5.0,
    desc: 'Geekbench 多核',
  },
  {
    label: 'GPU',
    color: 'var(--amber)',
    bands: [[1.5, 3.0], [3.0, 5.5], [5.5, 9.5]],
    midP: 4.5,
    desc: '3DMark Steel Nomad Light',
  },
];

export const PRESETS = [
  ['综合均衡', [40, 25, 35], '日常交互 + 多任务 + 游戏兼顾'],
  ['日常轻载', [55, 25, 20], 'App 冷启动、网页、高频滑动'],
  ['重度手游', [25, 15, 60], '游戏主线程 + 3D 渲染稳帧'],
  ['多核生产力', [25, 55, 20], '视频导出、编译、重度多任务'],
  ['三项均等', [34, 33, 33], '单核 / 多核 / GPU 同权'],
];

export const THERMALS = [
  ['主流直板机', [25, 50, 25], [6, 12, 9.5], '机身被动散热为主，兼顾甜点能效与短时脉冲'],
  ['轻薄机·续航', [50, 40, 10], [4.5, 9, 7], '严控发热与掉电，低频低压与中频甜点占 90%'],
  ['电竞·散热背夹', [10, 40, 50], [8.5, 16, 12.5], '主动散热/平板高热容，释放高频冲刺性能'],
  ['实验室裸峰值', [15, 35, 50], [99, 99, 99], '不设手机热墙，纳入 15W 单核 / 26W 多核灰烬频段'],
];

// Full-range cohort anchors (always evaluated strictly on raw Geekerwan curves).
export const ANCHOR_NAMES = {
  INT: ['骁龙 8 Elite', '骁龙 8 Elite Gen5', '骁龙 8 Elite Extreme Gen 6', '天玑 9500', '天玑 9600 Pro', 'Tensor G6'],
  FP: ['骁龙 8 Elite', '骁龙 8 Elite Gen5', '骁龙 8 Elite Extreme Gen 6', '天玑 9500', '天玑 9600 Pro', 'Tensor G6'],
  GB6: ['骁龙 8 Elite', '骁龙 8 Elite Gen5', '骁龙 8 Elite Extreme Gen 6', '天玑 9500', '天玑 9600 Pro', '玄戒 O1', '玄戒 O3 (LPD6)'],
  GB7: ['骁龙 8 Elite', '骁龙 8 Elite Gen5', '骁龙 8 Elite Extreme Gen 6', '天玑 9500', '天玑 9600 Pro', '玄戒 O1', '玄戒 O3 (LPD6)'],
  SNL: ['A18 Pro', 'A19 Pro', 'A20 Pro', '骁龙 8 Elite', '骁龙 8 Elite Gen5', '骁龙 8 Elite Extreme Gen 6', '玄戒 O3 (LPD6)'],
};

export const BRAND_COLORS = {
  苹果: 'var(--apple)',
  高通: 'var(--danger)',
  联发科: 'var(--amber)',
  小米: 'var(--orange)',
  华为: 'var(--pink)',
  谷歌: 'var(--blue)',
  三星: 'var(--accent)',
};

export const VIEWS = [
  [
    'CPU × GPU 均衡地图',
    '横轴 = 单多核按当前比重合成的 CPU 指数，纵轴 = GPU 指数。虚线十字为骁龙 8 Gen2 (100, 100)，紫圈点含模型估算数据。',
  ],
  [
    '低频甜点能效 × 高频冲刺爆发',
    '横轴 = 低频+中频甜点能效指数（日常清凉与持续稳帧），纵轴 = 高频冲刺指数。1:1 对角虚线右下方偏向“低压高能效”，左上方偏向“高频激进加压”。',
  ],
  [
    '第三方跑分参考与估算溯源表',
    '汇总缺项芯片的外部跑分参考、测试机型及实际母本与生成系数；补齐功耗曲线为模型估算，不是目标芯片逐点实测。',
  ],
  [
    '灰烬频段虚胖度（裸峰值 vs 手机热上限）',
    '对比极客湾实测芯片在实验室跑满最高功率（最高 26W）的裸峰值，与手机脉冲热上限（6 / 12 / 9.5 W）内有效峰值的差距。',
  ],
];
