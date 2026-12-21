// Pure 4-Layer DVFS Envelope + 3-Regime Integration + Thermal-Capped Scoring Engine.
// Zero DOM dependencies — runs identically in browsers and Node.js.

import { ANCHOR_NAMES, DIMS, PRESETS, REF_CHIP, THERMALS } from './config.js';

export const sum = (arr) => arr.reduce((a, b) => a + b, 0);
export const norm3 = (arr) => {
  const t = sum(arr) || 1;
  return arr.map((v) => v / t);
};
export const fmt = (x, digits = 1) => (x > 0 && Number.isFinite(x) ? x.toFixed(digits) : '—');

function coreAt(q, P) {
  if (P < q[0][0] || P > q[q.length - 1][0]) return null;
  for (let i = 1; i < q.length; i++) {
    const [x0, y0] = q[i - 1];
    const [x1, y1] = q[i];
    if (P <= x1) {
      return x1 === x0
        ? Math.max(y0, y1)
        : Math.exp(Math.log(y0) + (Math.log(y1 / y0) * Math.log(P / x0)) / Math.log(x1 / x0));
    }
  }
  return q[q.length - 1][1];
}

export function buildEnvFrom(cs, testName) {
  if (!cs.length) return null;
  const pmin = Math.min(...cs.map((c) => c.pts[0][0]));
  const pmax = Math.max(...cs.map((c) => c.pts[c.pts.length - 1][0]));
  const few = cs.some((c) => c.pts.length < 10);
  const fitted = cs.some((c) => c.pts.length >= 10);
  const thirdParty = cs.some((c) => c.meta?.thirdParty);

  if (pmax <= pmin) {
    const y = Math.max(...cs.map((c) => c.pts[0][1]));
    return {
      pmin,
      pmax,
      smin: y,
      smax: y,
      pts: [[pmin, y, cs[0].meta.coreName || testName, 0]],
      gaps: [],
      switches: [],
      bridged: false,
      few: true,
      fitted: false,
      thirdParty,
      psweet: pmin,
      pwall: null,
      kend: null,
    };
  }

  const xs = new Set();
  cs.forEach((c) => c.pts.forEach((p) => xs.add(p[0])));
  for (let k = 0; k <= 160; k++) xs.add(pmin * Math.pow(pmax / pmin, k / 160));
  const sorted = [...xs].sort((a, b) => a - b);

  const pts = [];
  const gaps = [];
  const switches = [];
  let best = -1;
  let prevCov = true;
  let lastCore = null;

  for (const x of sorted) {
    let bv = null;
    let bc = '';
    for (const c of cs) {
      const v = coreAt(c.pts, x);
      if (v !== null && (bv === null || v > bv)) {
        bv = v;
        bc = c.meta.coreName || testName;
      }
    }
    if (bv !== null) {
      const gap = !prevCov && pts.length > 0;
      if (gap) gaps.push([pts[pts.length - 1][0], pts[pts.length - 1][1], x, Math.max(best, bv)]);
      prevCov = true;
      if (bv >= best) {
        best = bv;
        if (lastCore && bc !== lastCore && !gap) switches.push([x, best, lastCore, bc]);
        lastCore = bc;
        pts.push([x, best, bc, gap ? 1 : 0]);
      } else {
        pts.push([x, best, lastCore, 0]);
      }
    } else {
      prevCov = false;
    }
  }

  let psweet = pts[0][0];
  let maxEff = pts[0][1] / pts[0][0];
  for (const p of pts) {
    if (p[1] / p[0] > maxEff) {
      maxEff = p[1] / p[0];
      psweet = p[0];
    }
  }

  let pwall = null;
  let kend = null;
  if (fitted && pts.length > 12) {
    for (let i = pts.length - 1; i >= 5; i--) {
      const [x0, y0] = pts[i - 5];
      const [x1, y1] = pts[i];
      if (y1 > y0 * 1.001 && x1 > x0 * 1.01) {
        const g = Math.log(y1 / y0) / Math.log(x1 / x0);
        if (g >= 1 / 3) {
          if (i < pts.length - 2) pwall = Math.sqrt(x0 * x1);
          break;
        }
      }
      if (i === 5) pwall = pts[0][0];
    }
    const xt = pmax * 0.82;
    let yt = null;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] >= xt) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        yt = y0 + ((y1 - y0) * (xt - x0)) / (x1 - x0);
        break;
      }
    }
    if (yt && pts[pts.length - 1][1] > yt * 1.002) {
      kend = Math.log(pmax / xt) / Math.log(pts[pts.length - 1][1] / yt);
    }
  }

  return {
    pmin,
    pmax,
    smin: pts[0][1],
    smax: pts[pts.length - 1][1],
    pts,
    gaps,
    switches,
    bridged: gaps.length > 0,
    few,
    fitted,
    thirdParty,
    psweet,
    pwall,
    kend,
  };
}

export function evalEnv(e, P, tol = 0.9) {
  if (!e) return null;
  if (P >= e.pmax) return e.smax;
  const q = e.pts;
  if (P < e.pmin) {
    if (P < e.pmin * tol || q.length < 2) return null;
    const [x0, y0] = q[0];
    const [x1, y1] = q[1];
    if (x1 <= x0 || y1 <= y0) return y0;
    const g = Math.min(1.5, Math.max(0.2, Math.log(y1 / y0) / Math.log(x1 / x0)));
    return y0 * Math.pow(P / x0, g);
  }
  let lo = 0;
  let hi = q.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (q[m][0] <= P) lo = m;
    else hi = m;
  }
  const [x0, y0] = q[lo];
  const [x1, y1] = q[hi];
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * (P - x0)) / (x1 - x0);
}

export function invEnv(e, S) {
  if (!e || S < e.smin * 0.98 || S > e.smax) return null;
  if (S <= e.smin) return e.pmin;
  const q = e.pts;
  for (let i = 1; i < q.length; i++) {
    if (q[i][1] >= S) {
      const [x0, y0] = q[i - 1];
      const [x1, y1] = q[i];
      return y1 === y0 ? x0 : x0 + ((x1 - x0) * (S - y0)) / (y1 - y0);
    }
  }
  return e.pmax;
}

export function combineMean(vals, weights, p) {
  let num = 0;
  let den = 0;
  vals.forEach((v, i) => {
    if (v && weights[i] > 0) {
      den += weights[i];
      num += p === 0 ? weights[i] * Math.log(v / 100) : weights[i] * Math.pow(v / 100, p);
    }
  });
  if (!den) return { score: null, cov: 0 };
  const tot = sum(weights) || 1;
  return {
    score: 100 * (p === 0 ? Math.exp(num / den) : Math.pow(num / den, 1 / p)),
    cov: den / tot,
  };
}

export function createEngine(rawCurves, supplement) {
  const names = [...new Set(rawCurves.map((d) => d.name))];
  const brands = [...new Set(rawCurves.map((d) => d.group))];
  const brandMap = new Map();
  const rawIdx = new Map();
  const mergedIdx = new Map();

  for (const d of rawCurves) {
    if (!brandMap.has(d.name)) brandMap.set(d.name, d.group);
    const k = `${d.name}|${d.test}`;
    const item = { ...d, pts: [...d.points].sort((a, b) => a[0] - b[0]) };
    if (!rawIdx.has(k)) rawIdx.set(k, []);
    rawIdx.get(k).push(item);
    if (!mergedIdx.has(k)) mergedIdx.set(k, []);
    mergedIdx.get(k).push(item);
  }

  for (const d of supplement?.curves || []) {
    const k = `${d.name}|${d.test}`;
    const item = { ...d, pts: [...d.points].sort((a, b) => a[0] - b[0]) };
    if (!mergedIdx.has(k)) mergedIdx.set(k, []);
    mergedIdx.get(k).push(item);
  }

  const curves = (name, test, useSupp) => (useSupp ? mergedIdx : rawIdx).get(`${name}|${test}`) || [];
  const brandOf = (name) => brandMap.get(name) || '';

  const envRaw = new Map();
  const envMerged = new Map();
  for (const n of names) {
    for (const t of ['INT', 'FP', 'GB6', 'GB7', 'SNL']) {
      const er = buildEnvFrom(curves(n, t, false), t);
      if (er) envRaw.set(`${n}|${t}`, er);
      const em = buildEnvFrom(curves(n, t, true), t);
      if (em) envMerged.set(`${n}|${t}`, em);
    }
  }

  const getEnv = (name, test, useSupp) => (useSupp ? envMerged : envRaw).get(`${name}|${test}`) || null;

  // Always compute full-range anchor strictly on raw Geekerwan curves so original 18 chips never drift.
  function anchorAt(test, P) {
    let acc = 0;
    let k = 0;
    for (const a of ANCHOR_NAMES[test]) {
      const v = evalEnv(getEnv(a, test, false), P);
      if (v) {
        acc += Math.log(v);
        k++;
      }
    }
    return Math.exp(acc / k);
  }

  function bandLog(e, test, p0, p1, N = 16) {
    if (!e || p1 <= p0) return { u: null, cov: 0 };
    let acc = 0;
    let k = 0;
    for (let i = 0; i < N; i++) {
      const P = p0 * Math.pow(p1 / p0, (i + 0.5) / N);
      const v = evalEnv(e, P);
      if (v) {
        acc += Math.log(v / anchorAt(test, P));
        k++;
      }
    }
    const cov = k / N;
    return { u: cov >= 0.45 ? acc / k : null, cov };
  }

  function evalTestRaw(name, test, dimIdx, pi, cap, useSupp) {
    const e = getEnv(name, test, useSupp);
    if (!e) return null;
    const [[l0, l1], [m0, m1], [h0]] = DIMS[dimIdx].bands;
    const effCap = cap >= 90 ? 26 : cap;
    const h1 = Math.max(h0 * 1.15, Math.min(effCap, 20));
    const b0 = bandLog(e, test, l0, l1);
    const b1 = bandLog(e, test, m0, m1);
    const b2i = bandLog(e, test, h0, h1);
    const pPeak = cap >= 90 ? 18 : cap;
    const vCap = cap >= 90 ? e.smax : evalEnv(e, cap);
    const uCap = vCap ? Math.log(vCap / anchorAt(test, pPeak)) : null;
    const u2 = b2i.u !== null && uCap !== null ? 0.5 * b2i.u + 0.5 * uCap : uCap !== null ? uCap : b2i.u;

    const us = [b0.u, b1.u, u2];
    let num = 0;
    let den = 0;
    us.forEach((u, i) => {
      if (u !== null && pi[i] > 0) {
        num += pi[i] * u;
        den += pi[i];
      }
    });
    const totPi = sum(pi) || 1;
    if (den / totPi < 0.45) return null;

    const refE = getEnv(REF_CHIP, test, false);
    const midP = DIMS[dimIdx].midP;
    const refMidS = evalEnv(refE, midP);
    const isoP = refMidS ? invEnv(e, refMidS) : null;
    return {
      u: num / den,
      us,
      covs: [b0.cov, b1.cov, b2i.cov],
      piCov: den / totPi,
      vCap,
      smax: e.smax,
      pmax: e.pmax,
      pmin: e.pmin,
      ashGain: vCap ? e.smax / vCap - 1 : 0,
      ashWatts: Math.max(0, e.pmax - effCap),
      isoP,
      refIsoP: refMidS ? invEnv(refE, refMidS) : midP,
      e,
      thirdParty: e.thirdParty,
    };
  }

  function evaluate({ w, pi, caps, pAgg, useSupp, specTests, gbTests }) {
    const testsByDim = [specTests, gbTests, ['SNL']];
    const piN = norm3(pi);
    const refRaw = {};
    for (let i = 0; i < 3; i++) {
      for (const t of testsByDim[i]) {
        refRaw[t] = evalTestRaw(REF_CHIP, t, i, piN, caps[i], false);
      }
    }

    return names.map((n) => {
      const sub = DIMS.map((_, i) => {
        const parts = [];
        const bAcc = [[], [], []];
        for (const t of testsByDim[i]) {
          const r = evalTestRaw(n, t, i, piN, caps[i], useSupp);
          const rr = refRaw[t];
          if (!r || !rr) continue;
          const rel = 100 * Math.exp(r.u - rr.u);
          const bs = r.us.map((u, bi) =>
            u !== null && rr.us[bi] !== null ? 100 * Math.exp(u - rr.us[bi]) : null
          );
          bs.forEach((b, bi) => {
            if (b) bAcc[bi].push(b);
          });
          parts.push({ ...r, t, rel, bs });
        }
        const s = parts.length ? Math.exp(sum(parts.map((x) => Math.log(x.rel))) / parts.length) : null;
        const bands = bAcc.map((arr) =>
          arr.length ? Math.exp(sum(arr.map((x) => Math.log(x))) / arr.length) : null
        );
        return { s, bands, parts, cap: caps[i], hasSupp: parts.some((p) => p.thirdParty) };
      });

      const c = combineMean(
        sub.map((d) => d.s),
        w,
        pAgg
      );
      const cpuW = w[0] + w[1] ? [w[0], w[1], 0] : [1, 1, 0];
      const sweetDim = sub.map((d) =>
        d.bands[0] && d.bands[1] ? Math.pow(d.bands[0], 0.35) * Math.pow(d.bands[1], 0.65) : d.bands[1] || d.bands[0]
      );
      const highDim = sub.map((d) => d.bands[2]);
      const ashMax = Math.max(0, ...sub.flatMap((d) => d.parts.filter((x) => !x.thirdParty).map((x) => x.ashGain)));
      const hasSupp = sub.some((d, i) => w[i] > 0 && d.hasSupp);

      return {
        n,
        brand: brandOf(n),
        sub,
        score: c.score,
        cov: c.cov,
        full: c.cov > 0.999,
        hasSupp,
        cpu: combineMean(
          sub.map((d) => d.s),
          cpuW,
          pAgg
        ).score,
        sweet: combineMean(sweetDim, w, 0).score,
        burst: combineMean(highDim, w, 0).score,
        ashMax,
      };
    });
  }

  function rank(list) {
    const full = list.filter((r) => r.full && r.score).sort((a, b) => b.score - a.score);
    full.forEach((r, i) => {
      r.rank = i + 1;
    });
    const partial = list.filter((r) => !(r.full && r.score)).sort((a, b) => (b.score || 0) - (a.score || 0));
    partial.forEach((r) => {
      r.rank = null;
    });
    return [full, partial];
  }

  let robCacheKey = '';
  let robCache = null;

  function robust({ pAgg, useSupp, specTests, gbTests }) {
    const key = `${useSupp}|${pAgg}|${specTests.join(',')}|${gbTests.join(',')}`;
    if (key === robCacheKey && robCache) return robCache;
    const m = new Map(names.map((n) => [n, [Infinity, -Infinity]]));
    for (const [, w] of PRESETS.slice(0, 4)) {
      for (const [, pi, caps] of THERMALS) {
        const [f] = rank(evaluate({ w, pi, caps, pAgg, useSupp, specTests, gbTests }));
        f.forEach((r) => {
          const v = m.get(r.n);
          v[0] = Math.min(v[0], r.rank);
          v[1] = Math.max(v[1], r.rank);
        });
      }
    }
    robCacheKey = key;
    robCache = m;
    return m;
  }

  return {
    names,
    brands,
    brandOf,
    curves,
    getEnv,
    evaluate,
    rank,
    robust,
  };
}
