import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { charts, joinBenchmarks, labels } from '../js/benchmarks.js';

const read = file => JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
const devices = read('benchmarks/browser');
const history = charts.map(s=>read('benchmarks/'+s));
const raw = read('bundle/raw-curves');
const rows = joinBenchmarks(history, devices, raw);
assert.equal(rows.reduce((n,r)=>n+r.devices.length,0),devices.length);
for (const r of rows) {
  assert.equal(r.scores.length,labels.length);
  assert(r.scores.every(n=>n===null || (Number.isFinite(n)&&n>0)));
  if (r.browser && r.sources[12]==='极客湾曲线最高点') {
    const curve = raw.find(d=>d.test==='GB7' && r.aliases.has(d.name));
    assert.equal(r.scores[12],Math.round(Math.max(...curve.points.map(p=>p[1]))));
  }
}
const g99=rows.find(r=>r.name==='曦力 G99');
assert.deepEqual(g99.scores.slice(4,6),[732,1984]);
assert(g99.devices.every(d=>!d[1].includes('Ultra')));
const extra=[['Test','Mediatek Helio G99',99999,99999]];
const mock=[{test:'GB6',meta:{},name:g99.name,points:[[1,9999]]},
            {test:'GB7',meta:{},name:g99.name,points:[[1,500],[2,2000]]}];
const check=joinBenchmarks(history,extra,mock).find(r=>r.name===g99.name);
assert.equal(check.scores[5],1984);
assert.equal(check.scores[12],2000);
assert.equal(check.scores[11],99999);
console.log('OK',rows.length,'chips',devices.length,'device entries');
