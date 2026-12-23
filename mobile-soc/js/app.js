// UI controller, SVG analytics renderer, detail modal, and data loader.

import { BRAND_COLORS, DATA_URLS, DIMS, PRESETS, REF_CHIP, THERMALS, VIEWS } from './config.js';
import { createEngine, evalEnv, fmt, norm3, sum } from './engine.js';

const $ = (id) => document.getElementById(id);
const shortName = (n) =>
  n
    .replace('骁龙 ', '骁龙')
    .replace('Elite Extreme Gen 6', 'EE G6')
    .replace(' Gen', 'G')
    .replace(' Bionic', '')
    .replace('Tensor ', 'T-');

function download(name, str) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([str]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function loadDataset() {
  if (window.__EMBEDDED_DATA__) {
    return window.__EMBEDDED_DATA__;
  }
  const [rawRes, suppRes, verRes] = await Promise.all([
    fetch(DATA_URLS.rawCurves),
    fetch(DATA_URLS.supplement),
    fetch(DATA_URLS.versions),
  ]);
  if (!rawRes.ok || !suppRes.ok || !verRes.ok) {
    throw new Error(`数据加载失败 (${rawRes.status}/${suppRes.status}/${verRes.status})`);
  }
  const [rawCurves, supplement, versions] = await Promise.all([
    rawRes.json(),
    suppRes.json(),
    verRes.json(),
  ]);
  return { rawCurves, supplement, versions };
}

function initApp({ rawCurves, supplement }) {
  const engine = createEngine(rawCurves, supplement);

  const state = {
    useSupp: false,
    preset: 0,
    w: [...PRESETS[0][1]],
    thermal: 0,
    pi: [...THERMALS[0][1]],
    caps: [...THERMALS[0][2]],
    view: 0,
  };

  let rows = [];
  let partial = [];
  let all = [];
  let currentKey = null;

  const getTests = () => ({
    specTests: $('spec').value.split(','),
    gbTests: $('gb').value.split(','),
  });
  const testsOf = (i) => (i === 0 ? $('spec').value.split(',') : i === 1 ? $('gb').value.split(',') : ['SNL']);

  // Populate static controls
  $('brand').innerHTML += engine.brands.map((x) => `<option>${x}</option>`).join('');
  $('sliders').innerHTML = DIMS.map(
    (d, i) =>
      `<div class=sl style="--c:${d.color}"><span style="color:${d.color}">${d.label}</span><input type=range min=0 max=100 id=w${i} aria-label="${d.label}权重"><output id=o${i}></output></div>`
  ).join('');

  DIMS.forEach((_, i) => {
    $(`w${i}`).oninput = (e) => {
      state.w[i] = +e.target.value;
      state.preset = -1;
      render();
    };
  });

  [0, 1, 2].forEach((i) => {
    $(`pi${i}`).oninput = () => {
      state.pi = [+$('pi0').value, +$('pi1').value, +$('pi2').value];
      state.thermal = -1;
      render();
    };
    $(`cap${i}`).onchange = () => {
      state.caps = [+$('cap0').value, +$('cap1').value, +$('cap2').value];
      state.thermal = -1;
      render();
    };
  });

  function syncControls() {
    $('counts').textContent =
      `${engine.names.length} 个芯片版本 · 极客湾 ${rawCurves.length} 条实测曲线` +
      (state.useSupp ? ` + ${supplement.curves.length} 条模型估算曲线（第三方跑分参考）` : '（仅原始实测来源；缺项不补齐）');

    $('srcmode').innerHTML = [
      ['仅极客湾原始实测（默认）', false],
      ['第三方实测锚点标定（含估算）', true],
    ]
      .map(([lbl, val]) => `<button class="${state.useSupp === val ? 'on' : ''}" aria-pressed="${state.useSupp === val}" data-supp="${val}">${lbl}</button>`)
      .join('');
    $('srcmode').querySelectorAll('button').forEach((btn) => {
      btn.onclick = () => {
        state.useSupp = btn.dataset.supp === 'true';
        render();
      };
    });

    $('presets').innerHTML =
      PRESETS.map(
        ([n, , tip], i) =>
          `<button title="${tip}" class="${i === state.preset ? 'on' : ''}" data-preset="${i}">${n}</button>`
      ).join('') + (state.preset < 0 ? '<button class=on>自定义</button>' : '');
    $('presets').querySelectorAll('button[data-preset]').forEach((btn) => {
      btn.onclick = () => {
        const i = +btn.dataset.preset;
        state.preset = i;
        state.w = [...PRESETS[i][1]];
        render();
      };
    });

    $('thermals').innerHTML =
      THERMALS.map(
        ([n, , , tip], i) =>
          `<button title="${tip}" class="${i === state.thermal ? 'on' : ''}" data-thermal="${i}">${n}</button>`
      ).join('') + (state.thermal < 0 ? '<button class=on>自定义频段</button>' : '');
    $('thermals').querySelectorAll('button[data-thermal]').forEach((btn) => {
      btn.onclick = () => {
        const i = +btn.dataset.thermal;
        state.thermal = i;
        state.pi = [...THERMALS[i][1]];
        state.caps = [...THERMALS[i][2]];
        render();
      };
    });

    const wn = norm3(state.w);
    const pn = norm3(state.pi);
    DIMS.forEach((_, i) => {
      $(`w${i}`).value = state.w[i];
      $(`o${i}`).textContent = `${Math.round(wn[i] * 100)}%`;
    });
    [0, 1, 2].forEach((i) => {
      $(`pi${i}`).value = state.pi[i];
      $(`cap${i}`).value = state.caps[i];
    });
    $('meter').innerHTML = wn
      .map((v, i) => `<span style="width:${100 * v}%;background:${DIMS[i].color}"></span>`)
      .join('');

    $('mix').innerHTML =
      `<tr><th>维度</th><th>低频能效 (${Math.round(pn[0] * 100)}%)</th><th>中频甜点 (${Math.round(pn[1] * 100)}%)</th><th>高频冲刺 (${Math.round(pn[2] * 100)}%)</th><th>热上限</th></tr>` +
      DIMS.map((d, i) => {
        const [[l0, l1], [m0, m1], [h0]] = d.bands;
        const c = state.caps[i];
        return `<tr><td style="color:${d.color}">${d.label}</td><td>${l0}–${l1} W</td><td>${m0}–${m1} W</td><td>${h0}–${c >= 90 ? '峰值' : `${c} W`}</td><td>${c >= 90 ? '∞ 无上限' : `${c} W`}</td></tr>`;
      }).join('');

    const pAgg = +$('agg').value;
    const aggName = pAgg === 0 ? '几何平均' : pAgg < 0 ? '调和平均(短板敏感)' : '算术平均';
    const expr =
      pAgg === 0
        ? `100 × (单核/100)<sup>${wn[0].toFixed(2)}</sup> × (多核/100)<sup>${wn[1].toFixed(2)}</sup> × (GPU/100)<sup>${wn[2].toFixed(2)}</sup>`
        : `100 × [ ${wn.map((v, i) => `${v.toFixed(2)}·(${DIMS[i].label}/100)<sup>${pAgg}</sup>`).join(' + ')} ]<sup>1/${pAgg}</sup>`;
    $('formula').innerHTML =
      `<b>当前合成公式</b>（${aggName}）：<code>Index = ${expr}</code><br>` +
      `每个维度对数得分 = <code>${Math.round(pn[0] * 100)}% 低频段积分 + ${Math.round(pn[1] * 100)}% 中频甜点积分 + ${Math.round(pn[2] * 100)}% (高频段积分 + 热上限峰值)</code>，经全量程锚点消偏后定标 <b>${REF_CHIP} = 100</b>`;
  }

  function tags(r) {
    const t = [];
    const ps = r.sub.flatMap((d, i) => (state.w[i] > 0 ? d.parts : []));
    if (r.n === REF_CHIP) t.push('<span class="tag t-ref">基准</span>');
    if (r.sub.some((d) => d.hasSupp)) {
      t.push(
        `<span class="tag t-supp" title="以第三方跑分为参考的母本曲线推算，非目标芯片直接实测">含估算</span>`
      );
    }
    if (ps.some((p) => !p.thirdParty && p.e.bridged)) {
      t.push('<span class="tag t-info" title="大小核采样空白区已按线程时间片迁移做占空比线性桥接">跨核桥接</span>');
    }
    if (ps.some((p) => !p.thirdParty && p.e.few)) {
      t.push('<span class="tag t-info" title="部分原始曲线采样点少于 10 个">点少</span>');
    }
    if (ps.some((p) => p.covs[0] < 0.45)) {
      t.push('<span class="tag t-warn" title="缺少低功率段数据，已用全量程锚点曲线消除基准截断偏差">缺低频段</span>');
    }
    if (r.ashMax > 0.06 && state.caps[0] < 90) {
      t.push(
        `<span class="tag t-ash" title="超出手机热上限的灰烬频段裸峰值溢价 +${(r.ashMax * 100).toFixed(0)}%，当前已按热上限截断">灰烬+${(r.ashMax * 100).toFixed(0)}%</span>`
      );
    }
    if (r.sub[1].parts.length === 1 && state.w[1] > 0 && $('gb').value.includes(',')) {
      t.push(`<span class="tag t-info">仅${r.sub[1].parts[0].t}</span>`);
    }
    return t.join('');
  }

  function render() {
    syncControls();
    if (!sum(state.w) || !sum(state.pi)) {
      $('list').innerHTML = '<p>请至少保持一个正权重。</p>';
      return;
    }
    const pAgg = +$('agg').value;
    const { specTests, gbTests } = getTests();
    all = engine.evaluate({
      w: state.w,
      pi: state.pi,
      caps: state.caps,
      pAgg,
      useSupp: state.useSupp,
      specTests,
      gbTests,
    });
    [rows, partial] = engine.rank(all);
    const rb = engine.robust({ pAgg, useSupp: state.useSupp, specTests, gbTests });
    const q = $('query').value.toLowerCase().replaceAll(' ', '');
    const br = $('brand').value;
    const keep = (r) => (!br || r.brand === br) && r.n.toLowerCase().replaceAll(' ', '').includes(q);
    const top = rows[0]?.score || 1;
    const mx = DIMS.map((_, i) => Math.max(...all.map((r) => r.sub[i].s || 0)));

    const line = (r, key) => {
      const R = rb.get(r.n);
      const sm = supplement.meta[r.n];
      const range =
        r.rank && Number.isFinite(R[0])
          ? R[0] === R[1]
            ? `16 态稳健第 ${R[0]}`
            : `16 态区间 ${R[0]}–${R[1]} 名`
          : `覆盖 ${Math.round(r.cov * 100)}% 权重 · 仅供参考`;
      const srcHint = r.hasSupp && sm ? ` · 补${sm.missing.split('（')[0]}` : '';
      const miss = DIMS.filter((_, i) => state.w[i] > 0 && !r.sub[i].s).map((d) => d.label);
      return (
        `<button class="row${r.rank ? '' : ' partial'}" data-key="${key}">` +
        `<span>${r.rank || '—'}</span>` +
        `<span>${r.n}${tags(r)}<small>${r.brand} · ${range}${srcHint}</small></span>` +
        `<span>${
          r.score
            ? `<strong>${fmt(r.score)}</strong>${miss.length ? `<small style="color:var(--amber)">缺 ${miss.join('/')}</small>` : ''}<i class=bar><em style="width:${Math.min(100, (100 * r.score) / top)}%;background:linear-gradient(90deg,var(--accent),var(--blue),var(--amber))"></em></i>`
            : '<small>数据不足</small>'
        }</span>` +
        r.sub
          .map((d, i) => {
            const b = d.bands.map((x) => (x ? Math.round(x) : '—')).join('/');
            const star = d.hasSupp
              ? '<span style="color:var(--purple);font-size:11px" title="含第三方锚点标定估算">*</span>'
              : '';
            return `<span><span class=sub style="color:${state.w[i] > 0 ? 'var(--text)' : 'var(--dim)'}">${fmt(d.s)}${star}</span><span class=tri>${b}</span><i class=bar><em style="width:${d.s ? (100 * d.s) / mx[i] : 0}%;background:${d.hasSupp ? 'var(--purple)' : DIMS[i].color}"></em></i></span>`;
          })
          .join('') +
        '</button>'
      );
    };

    const fr = rows.filter(keep);
    const pr = partial.filter(keep);
    const suppCnt = rows.filter((r) => r.hasSupp).length;
    $('summary').innerHTML =
      `<b>${rows.length}</b> 颗具备所选评分维度、${state.useSupp ? '扩展排名（含估算）' : '原始实测来源排名'}` +
      (suppCnt
        ? `（仅原始实测来源 <b>${rows.length - suppCnt}</b> 颗 + 含估算参与评分 <b style="color:var(--purple)">${suppCnt}</b> 颗，带 <code>*</code> 维含估算）`
        : '') +
      `　·　${partial.length} 颗缺项芯片列于下方`;

    $('list').innerHTML =
      fr.map((r) => line(r, `f${rows.indexOf(r)}`)).join('') +
        (pr.length
          ? '<div class=gap>以下芯片缺少部分维度 · 按全量程锚点归一化估算，不计名次</div>' +
            pr.map((r) => line(r, `p${partial.indexOf(r)}`)).join('')
          : '') || '<p>没有符合条件的结果</p>';

    $('list').querySelectorAll('button.row[data-key]').forEach((btn) => {
      btn.onclick = () => showDetail(btn.dataset.key);
    });

    drawView();
  }

  function drawView() {
    $('vtabs').innerHTML = VIEWS.map(
      ([n], i) => `<button class="${i === state.view ? 'on' : ''}" data-view="${i}">${n}</button>`
    ).join('');
    $('vtabs').querySelectorAll('button').forEach((btn) => {
      btn.onclick = () => {
        state.view = +btn.dataset.view;
        drawView();
      };
    });
    $('vdesc').textContent = VIEWS[state.view][1];

    if (state.view === 2) {
      drawProvenance();
      return;
    }
    if (state.view === 3) {
      drawAsh();
      return;
    }

    const isReg = state.view === 1;
    const pts = all.filter((r) => (isReg ? r.sweet && r.burst && r.full : r.cpu && r.sub[2].s));
    if (!pts.length) {
      $('plot').innerHTML = '<p class=muted>当前筛选下无足够数据绘图。</p>';
      return;
    }

    const W = 920;
    const H = 425;
    const L = 52;
    const B = 36;
    const T = 16;
    const Rr = 20;
    const gx = (r) => (isReg ? r.sweet : r.cpu);
    const gy = (r) => (isReg ? r.burst : r.sub[2].s);
    const xs = pts.map(gx);
    const ys = pts.map(gy);
    const stepX = 20;
    const stepY = isReg ? 25 : 40;
    const x0 = Math.floor(Math.min(...xs, 95) / stepX) * stepX;
    const x1 = Math.ceil(Math.max(...xs, 110) / stepX) * stepX;
    const y0 = Math.floor(Math.min(...ys, 95) / stepY) * stepY;
    const y1 = Math.ceil(Math.max(...ys, 110) / stepY) * stepY;
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - Rr);
    const Y = (v) => H - B - ((v - y0) / (y1 - y0)) * (H - B - T);

    let g = '';
    for (let v = x0; v <= x1; v += stepX) {
      g += `<line x1=${X(v)} x2=${X(v)} y1=${T} y2=${H - B} stroke="var(--track)"/><text x=${X(v)} y=${H - B + 16} fill="var(--dim)" font-size=11 text-anchor=middle>${v}</text>`;
    }
    for (let v = y0; v <= y1; v += stepY) {
      g += `<line x1=${L} x2=${W - Rr} y1=${Y(v)} y2=${Y(v)} stroke="var(--track)"/><text x=${L - 6} y=${Y(v) + 4} fill="var(--dim)" font-size=11 text-anchor=end>${v}</text>`;
    }
    g += `<line x1=${X(100)} x2=${X(100)} y1=${T} y2=${H - B} stroke="#69ebc644" stroke-dasharray="4 4"/><line x1=${L} x2=${W - Rr} y1=${Y(100)} y2=${Y(100)} stroke="#69ebc644" stroke-dasharray="4 4"/>`;
    if (isReg) {
      const d0 = Math.max(x0, y0);
      const d1 = Math.min(x1, y1);
      g += `<line x1=${X(d0)} y1=${Y(d0)} x2=${X(d1)} y2=${Y(d1)} stroke="#81aaff55" stroke-dasharray="6 4"/><text x=${X(d1) - 6} y=${Y(d1) + 14} fill="var(--blue)" font-size=11 text-anchor=end>1:1 频段均衡线</text>`;
    }
    g += `<text x=${W - Rr} y=${H - 4} fill="var(--muted)" font-size=12 text-anchor=end>${isReg ? '低+中频甜点能效指数 →' : 'CPU 综合指数 →'}</text><text x=6 y=13 fill="var(--muted)" font-size=12>↑ ${isReg ? '高频冲刺指数' : 'GPU 指数'}</text>`;

    const placed = [];
    const circles = pts.map((r) => [X(gx(r)), Y(gy(r))]);
    pts
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .forEach((r) => {
        const cx = X(gx(r));
        const cy = Y(gy(r));
        const c = BRAND_COLORS[r.brand] || 'var(--dim)';
        const key = r.rank ? `f${rows.indexOf(r)}` : `p${partial.indexOf(r)}`;
        g += `<g class=pt data-key="${key}"><title>${r.n}${r.sub.some((d) => d.hasSupp) ? ' [含模型估算]' : ''}　${isReg ? `甜点 ${fmt(gx(r))} · 冲刺 ${fmt(gy(r))}` : `CPU ${fmt(gx(r))} · GPU ${fmt(gy(r))}`}</title><circle cx=${cx} cy=${cy} r=5.8 fill="${r.full ? c : 'var(--panel)'}" stroke="${r.sub.some((d) => d.hasSupp) ? 'var(--purple)' : c}" stroke-width=${r.sub.some((d) => d.hasSupp) ? 2.4 : 2} />`;
        const lbl = shortName(r.n);
        const tw = lbl.length * 6.6 + 6;
        const cands = [
          [cx, cy - 10, 'middle', cx],
          [cx, cy + 17, 'middle', cx],
          [cx + 9, cy + 4, 'start', cx + 9 + tw / 2],
          [cx - 9, cy + 4, 'end', cx - 9 - tw / 2],
        ];
        for (const [tx, ty, anc, bx] of cands) {
          if (bx - tw / 2 < L + 2 || bx + tw / 2 > W - Rr - 2) continue;
          const hitLbl = placed.some((p) => Math.abs(p[0] - bx) < (tw + p[2]) / 2 && Math.abs(p[1] - ty) < 13);
          const hitDot = circles.some(([dx, dy]) => Math.abs(dx - bx) < tw / 2 + 5 && Math.abs(dy - (ty - 3.5)) < 8.5);
          if (!hitLbl && !hitDot) {
            placed.push([bx, ty, tw]);
            g += `<text x=${tx} y=${ty} fill="${c}" font-size=11 text-anchor=${anc} opacity=.93>${lbl}</text>`;
            break;
          }
        }
        g += '</g>';
      });

    const legend =
      Object.entries(BRAND_COLORS)
        .map(([b, c]) => `<span style="color:${c};margin-right:12px;font-size:12px">● ${b}</span>`)
        .join('') + '<span style="color:var(--purple);font-size:12px">◯ 紫边 = 含模型估算</span>';
    $('plot').innerHTML = `<svg viewBox="0 0 ${W} ${H}">${g}</svg><div>${legend}</div>`;
    $('plot').querySelectorAll('.pt[data-key]').forEach((el) => {
      el.onclick = () => showDetail(el.dataset.key);
    });
  }

  function drawProvenance() {
    const entries = Object.entries(supplement.meta);
    let h = (state.useSupp ? '<p class=muted>扩展榜含模型估算；名次并非独立实测验证。</p>' : '<p class=muted>当前为仅实测模式，不计算补齐后的指数或名次。下表仅展示估算来源。</p>') +
      '<div class=prov-wrap><table class=prov><tr><th style="min-width:115px">芯片 / 发布</th><th style="min-width:95px">当前估算模式综合指数</th><th style="min-width:120px">补齐的缺失项</th><th>外部跑分参考与测试机型</th><th>实际生成参数与参考来源</th></tr>';
    entries.forEach(([n, m]) => {
      const r = state.useSupp ? all.find((x) => x.n === n) : null;
      const key = r ? (r.rank ? `f${rows.indexOf(r)}` : `p${partial.indexOf(r)}`) : '';
      h += `<tr><td>${key ? `<a href="javascript:void(0)" data-key="${key}"><b>${n}</b></a>` : `<b>${n}</b>`}<br><small>${m.year}</small></td><td><b>${r ? fmt(r.score) : '—'}</b>${r?.rank ? `<br><small>第 ${r.rank} 名</small>` : ''}</td><td><span class="tag t-supp" style="margin:0">${m.missing}</span><br><small>${m.devices}</small></td><td>${m.evidence}</td><td>${m.method}<br><a href="${m.url}" target=_blank rel=noopener>↗ ${m.source}</a></td></tr>`;
    });
    h += '</table></div>';
    $('plot').innerHTML = h;
    $('plot').querySelectorAll('a[data-key]').forEach((a) => {
      a.onclick = () => {
        if (a.dataset.key) showDetail(a.dataset.key);
      };
    });
  }

  function drawAsh() {
    const caps = [6, 12, 9.5];
    const list = engine.names
      .map((n) => {
        const items = [];
        DIMS.forEach((d, i) =>
          testsOf(i).forEach((t) => {
            const e = engine.getEnv(n, t, false);
            if (!e) return;
            const vc = evalEnv(e, caps[i]);
            if (!vc) return;
            const gain = e.smax / vc - 1;
            const dw = Math.max(0, e.pmax - caps[i]);
            if (dw > 0.3) items.push({ label: `${d.label} ${t}`, gain, dw, pmax: e.pmax, cap: caps[i], color: d.color, kend: e.kend });
          })
        );
        if (!items.length) return null;
        items.sort((a, b) => b.gain - a.gain);
        const r = all.find((x) => x.n === n);
        const key = r.rank ? `f${rows.indexOf(r)}` : `p${partial.indexOf(r)}`;
        return { n, brand: engine.brandOf(n), top: items[0], items, key };
      })
      .filter(Boolean)
      .sort((a, b) => b.top.gain - a.top.gain)
      .slice(0, 15);

    $('plot').innerHTML =
      '<div class=ash-grid>' +
      list
        .map(
          (x) =>
            `<button class=ash-item data-key="${x.key}"><div style="display:flex;justify-content:space-between;align-items:baseline"><b>${x.n}</b><span class="tag t-ash">裸峰 +${(x.top.gain * 100).toFixed(1)}%</span></div><small style="display:block;margin:4px 0">${x.top.label}：热上限 ${x.top.cap}W → 峰值 <b>${x.top.pmax.toFixed(1)}W</b>（超 <b>+${x.top.dw.toFixed(1)}W</b>）${x.top.kend ? ` · 末端 κ=${x.top.kend.toFixed(1)}×` : ''}</small><i class=bar><em style="width:${Math.min(100, x.top.gain * 280)}%;background:var(--danger)"></em></i></button>`
        )
        .join('') +
      '</div>';
    $('plot').querySelectorAll('button.ash-item[data-key]').forEach((btn) => {
      btn.onclick = () => showDetail(btn.dataset.key);
    });
  }

  function chart(t, r, cmp, dimIdx) {
    const e = engine.getEnv(r.n, t, state.useSupp);
    const A = engine.curves(r.n, t, state.useSupp);
    const Bc = cmp ? engine.curves(cmp, t, state.useSupp) : [];
    if (!e || !A.length) return '';
    const d = DIMS[dimIdx];
    const [[l0, l1], [m0, m1], [h0]] = d.bands;
    const cap = state.caps[dimIdx];
    const effCap = cap >= 90 ? null : cap;
    const pts = [...A, ...Bc].flatMap((c) => c.pts);
    const mx = Math.max(...pts.map((p) => p[0]), effCap || 0, m1) * 1.05;
    const my = Math.max(...pts.map((p) => p[1])) * 1.1;
    const W = 600;
    const H = 215;
    const L = 48;
    const B = 26;
    const T = 14;
    const Rr = 14;
    const X = (x) => L + (Math.min(mx, Math.max(0, x)) / mx) * (W - L - Rr);
    const Y = (y) => H - B - (y / my) * (H - B - T);

    let g = '';
    const bandRect = (a, b, fill, lbl) => {
      if (a >= mx) return '';
      const x0 = X(a);
      const x1 = X(Math.min(mx, b));
      return `<rect x=${x0} y=${T} width=${Math.max(0, x1 - x0)} height=${H - B - T} fill="${fill}"/><text x=${(x0 + x1) / 2} y=${T + 11} fill="var(--muted)" font-size=9.5 text-anchor=middle>${lbl}</text>`;
    };
    g += bandRect(l0, l1, '#69ebc60d', '低频能效') + bandRect(m0, m1, '#81aaff0f', '中频甜点') + bandRect(h0, effCap || mx, '#f7be710d', '高频冲刺');
    if (effCap && effCap < mx) g += bandRect(effCap, mx, '#ff6b6b12', '超热上限灰烬区');
    const step = mx <= 6 ? 1 : mx <= 14 ? 2 : mx <= 30 ? 5 : 10;
    for (let v = 0; v <= mx; v += step) {
      g += `<line x1=${X(v)} x2=${X(v)} y1=${T} y2=${H - B} stroke="var(--track)"/><text x=${X(v)} y=${H - 7} fill="var(--dim)" font-size=10.5 text-anchor=middle>${v}W</text>`;
    }
    for (let k = 0; k <= 4; k++) {
      const v = (my / 4) * k;
      g += `<line x1=${L} x2=${W - Rr} y1=${Y(v)} y2=${Y(v)} stroke="var(--track)"/><text x=${L - 5} y=${Y(v) + 3.5} fill="var(--dim)" font-size=10 text-anchor=end>${v >= 100 ? Math.round(v) : v.toFixed(1)}</text>`;
    }
    Bc.forEach((c) => {
      const path = 'M' + c.pts.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L');
      g += `<path d="${path}" fill=none stroke="var(--dim)" stroke-width=1.6 stroke-dasharray="5 4" opacity=.82><title>${cmp} ${c.meta.coreName || ''}${c.meta?.thirdParty ? '（模型估算）' : '（原始实测来源）'}</title></path>`;
    });
    const palette = [e.thirdParty ? 'var(--purple)' : d.color, 'var(--cyan)', 'var(--pink)', 'var(--green)'];
    A.forEach((c, ci) => {
      const col = palette[ci % palette.length];
      const path = 'M' + c.pts.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L');
      g += `<path d="${path}" fill=none stroke="${col}" stroke-width=${ci === 0 ? 2.3 : 1.8} ${c.meta?.thirdParty ? 'stroke-dasharray="7 3"' : ''}><title>${c.meta.coreName || c.name}</title></path>`;
      if (c.pts.length < 10) {
        c.pts.forEach((p) => {
          g += `<circle cx=${X(p[0])} cy=${Y(p[1])} r=3.2 fill="${col}"/>`;
        });
      }
      const lp = c.pts[c.pts.length - 1];
      if (c.meta.coreName) {
        g += `<text x=${Math.min(W - Rr - 4, X(lp[0]) + 4)} y=${Y(lp[1]) - 4} fill="${col}" font-size=9.5 text-anchor=${X(lp[0]) > W - 135 ? 'end' : 'start'}>${c.meta.coreName}</text>`;
      }
    });
    e.gaps.forEach(([x0, y0, x1, y1]) => {
      g += `<line x1=${X(x0)} y1=${Y(y0)} x2=${X(x1)} y2=${Y(y1)} stroke="${d.color}" stroke-width=1.6 stroke-dasharray="2 3"/>`;
    });
    e.switches.forEach(([x, y, c0, c1]) => {
      g += `<circle cx=${X(x)} cy=${Y(y)} r=3.8 fill="var(--page)" stroke="var(--text)" stroke-width=1.5><title>核心接力切换 ${x.toFixed(2)}W：${c0} → ${c1}</title></circle>`;
    });
    if (e.pwall && e.pwall > l1 && e.pwall < e.pmax * 0.97) {
      const yw = evalEnv(e, e.pwall);
      g += `<circle cx=${X(e.pwall)} cy=${Y(yw)} r=3.6 fill="var(--amber)" stroke="var(--page)" stroke-width=1.2><title>κ=3 电压墙拐点 ${e.pwall.toFixed(2)}W</title></circle>`;
    }
    if (effCap && effCap < mx) {
      g += `<line x1=${X(effCap)} x2=${X(effCap)} y1=${T} y2=${H - B} stroke="var(--danger)" stroke-dasharray="3 3"/><text x=${X(effCap) - 4} y=${H - B - 6} fill="var(--danger)" font-size=10 text-anchor=end>热上限 ${effCap}W</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
  }

  function showDetail(key, cmp) {
    const r = key[0] === 'f' ? rows[+key.slice(1)] : partial[+key.slice(1)];
    if (!r) return;
    currentKey = key;
    cmp = cmp === undefined ? (r.n === REF_CHIP ? '骁龙 8 Elite Gen5' : REF_CHIP) : cmp;
    const pAgg = +$('agg').value;
    const { specTests, gbTests } = getTests();
    const rb = engine.robust({ pAgg, useSupp: state.useSupp, specTests, gbTests }).get(r.n);
    const wn = norm3(state.w);
    const pn = norm3(state.pi);
    const sm = supplement.meta[r.n];

    let h = `<h2>${r.n}　<b>${fmt(r.score)}</b>${r.sub.some((d) => d.hasSupp) ? ' <span class="tag t-supp">含模型估算</span>' : ''}</h2><p class=muted>${r.brand} · ${
      r.rank
        ? `第 ${r.rank} 名（共 ${rows.length} 颗完整芯片） · 16 套权重/散热情景名次（非估算误差区间） <b>${rb[0]}–${rb[1]}</b>`
        : `数据有缺项，覆盖 ${Math.round(r.cov * 100)}% 权重，仅供参考`
    }</p>`;

    if (state.useSupp && sm) {
      h += `<div class=supp-box><b>第三方跑分参考与模型估算溯源（${sm.missing}）</b> · 代表机型：${sm.devices}<br>${sm.evidence}<br><span style="color:var(--purple-text)">实际生成参数：${sm.method}</span><br>数据来源：<a href="${sm.url}" target=_blank rel=noopener>↗ ${sm.source}（点击查看原始库）</a></div>`;
    }

    h +=
      '<div class=cards>' +
      r.sub
        .map((d, i) => {
          const iso = d.parts.find((p) => p.isoP && p.refIsoP);
          const over = d.parts.find(
            (p) => !p.isoP && p.refIsoP && p.e.smin > evalEnv(engine.getEnv(REF_CHIP, p.t, false), DIMS[i].midP)
          );
          const sav = iso ? (1 - iso.isoP / iso.refIsoP) * 100 : null;
          const isoLine =
            sav !== null
              ? `<br>跑出 8G2 中频同性能功耗：<b>${iso.isoP.toFixed(2)}W</b>（${sav >= 0 ? `省电 ${sav.toFixed(0)}%` : `多耗 ${(-sav).toFixed(0)}%`}）`
              : over
                ? `<br>起点 <b>&lt;${over.pmin.toFixed(2)}W</b> 即超越 8G2 中频性能（省电 &gt;${Math.round((1 - over.pmin / over.refIsoP) * 100)}%）`
                : '';
          return `<div class=card><small style="color:${d.hasSupp ? 'var(--purple)' : DIMS[i].color}">${DIMS[i].label} · 权重 ${Math.round(wn[i] * 100)}%${d.hasSupp ? ' · 模型估算' : ''}</small><strong>${fmt(d.s)}</strong><small>${DIMS[i].desc}${isoLine}</small><div class=band3><div><span>低频 (${Math.round(pn[0] * 100)}%)</span><b>${fmt(d.bands[0])}</b></div><div><span>中频 (${Math.round(pn[1] * 100)}%)</span><b>${fmt(d.bands[1])}</b></div><div><span>高频 (${Math.round(pn[2] * 100)}%)</span><b>${fmt(d.bands[2])}</b></div></div></div>`;
        })
        .join('') +
      '</div>';

    h +=
      '<table><tr><th>测试</th><th>来源</th><th>低频指数</th><th>中频甜点</th><th>高频冲刺</th><th>热上限分 / 裸峰值</th><th>甜点 P<sub>sweet</sub></th><th>电压墙 P<sub>wall</sub></th><th>末端 κ</th></tr>' +
      r.sub
        .flatMap((d, i) =>
          d.parts.map(
            (p) =>
              `<tr><td>${DIMS[i].label} · ${p.t}</td><td>${p.thirdParty ? '<span class="tag t-supp" style="margin:0">模型估算</span>' : '<span class="tag t-ref" style="margin:0">极客湾实测</span>'}</td><td>${fmt(p.bs[0])}</td><td>${fmt(p.bs[1])}</td><td>${fmt(p.bs[2])}</td><td>${fmt(p.vCap, p.smax > 100 ? 0 : 2)} / ${fmt(p.smax, p.smax > 100 ? 0 : 2)} <small>(${p.pmax.toFixed(1)}W)</small></td><td>${p.e.psweet.toFixed(2)}W</td><td>${p.e.pwall ? `${p.e.pwall.toFixed(2)}W` : '—'}</td><td>${p.e.kend ? `${p.e.kend.toFixed(1)}×` : '—'}</td></tr>`
          )
        )
        .join('') +
      '</table>';

    h += `<p><a href="./benchmarks.html?q=${encodeURIComponent(r.n)}">查询该芯片的历史跑分与 GB7 设备成绩 →</a></p>`;
    h += `<div class=flex style="margin-top:10px"><small>叠加对比芯片</small><select id=cmpSel>${[
      '<option value="">（不叠加）</option>',
      ...engine.names.filter((n) => n !== r.n).map((n) => `<option${n === cmp ? ' selected' : ''}>${n}</option>`),
    ].join('')}</select><small>紫色长虚线 = 模型估算包络 · 彩色实线 = 极客湾实测 · 灰色短虚线 = 对比芯片</small></div>`;

    DIMS.forEach((d, i) =>
      testsOf(i).forEach((t) => {
        const c = chart(t, r, cmp, i);
        if (c) {
          h += `<h3 style="color:${d.color}">${d.label} · ${t}${engine.getEnv(r.n, t, state.useSupp)?.thirdParty ? ' <span class="tag t-supp">母本曲线标定估算</span>' : ''}</h3>${c}`;
        }
      })
    );

    $('detail').innerHTML = h;
    $('cmpSel').onchange = (e) => showDetail(currentKey, e.target.value);
    if (!$('pop').open) $('pop').showModal();
  }

  $('raw').onclick = () => download('SOC-curves.json', JSON.stringify(rawCurves));
  $('save').onclick = () => {
    const pAgg = +$('agg').value;
    const { specTests, gbTests } = getTests();
    const rb = engine.robust({ pAgg, useSupp: state.useSupp, specTests, gbTests });
    const sc = state.preset < 0 ? '自定义' : PRESETS[state.preset][0];
    const th = state.thermal < 0 ? '自定义' : THERMALS[state.thermal][0];
    download(
      `SOC-DVFS指数-${state.useSupp ? '含估算' : '仅实测来源'}-${sc}-${th}.csv`,
      '\ufeff名次,芯片,厂商,综合指数,数据来源,参考机构与链接,估算生成参数,单核,单核低频,单核中频,单核高频,多核,多核低频,多核中频,多核高频,GPU,GPU低频,GPU中频,GPU高频,权重覆盖,16态稳健名次\n' +
        [...rows, ...partial]
          .map((r) => {
            const R = rb.get(r.n);
            const sm = r.sub.some((d) => d.hasSupp) ? supplement.meta[r.n] : null;
            return [
              r.rank || '',
              r.n,
              r.brand,
              fmt(r.score),
              sm ? '极客湾实测来源+模型估算（非直接实测）' : '仅极客湾原始实测来源',
              sm ? `${sm.source} ${sm.url}` : '',
              sm ? sm.method : '',
              ...r.sub.flatMap((d) => [fmt(d.s), ...d.bands.map((b) => fmt(b))]),
              `${Math.round(r.cov * 100)}%`,
              r.rank ? `${R[0]}-${R[1]}` : '',
            ].map((value) => {
              const cell = String(value);
              return /[",\r\n]/.test(cell) ? '"' + cell.replaceAll('"', '""') + '"' : cell;
            }).join(',');
          })
          .join('\n')
    );
  };

  for (const id of ['agg', 'spec', 'gb', 'brand', 'query']) {
    $(id).oninput = render;
  }

  // Local sync endpoint support (unchanged from original site)
  const request = async (path) => {
    const response = await fetch(path, { method: 'POST', headers: { 'x-local-token': 'LOCAL_TOKEN' } });
    if (!response.ok) throw Error('请刷新本地页面');
    const d = await response.json();
    if (d.error) throw Error(d.error);
    return d;
  };
  $('update').onclick = async () => {
    const line = $('statusline');
    const apply = $('apply');
    apply.hidden = true;
    $('changes').textContent = '';
    $('syncbox').showModal();
    if (location.origin !== 'http://127.0.0.1:18746') {
      line.textContent =
        '当前为静态托管/分离版网页。若需在线同步极客湾最新曲线，请在仓库运行 scripts/ 脚本或启动本地同步服务。';
      return;
    }
    line.textContent = '正在核对极客湾三张图表的版本…';
    $('update').disabled = true;
    try {
      const d = await request('/check');
      line.textContent = d.message;
      $('changes').textContent = (d.changed || []).join('\n');
      if (d.id) {
        apply.hidden = false;
        apply.onclick = async () => {
          apply.disabled = true;
          try {
            await request(`/apply/${d.id}`);
            location.reload();
          } catch (e) {
            line.textContent = e.message;
          } finally {
            apply.disabled = false;
          }
        };
      }
    } catch (e) {
      line.textContent = `检查失败，已保留本地数据。${e.message}`;
    } finally {
      $('update').disabled = false;
    }
  };

  render();
}

loadDataset()
  .then(initApp)
  .catch((err) => {
    console.error(err);
    $('list').innerHTML =
      `<div class=load-err><b>无法加载外部 JSON 数据：</b>${err.message}<br>` +
      `如果直接双击打开 <code>index.html</code>（<code>file://</code> 协议），浏览器会拦截本地 <code>fetch()</code> 请求。` +
      `请通过本地静态服务器访问：<code>python3 -m http.server 8080</code>，或部署至 GitHub Pages。</div>`;
  });
