export const charts = ['chip-overall','chip-cpu','chip-gpu','chip-cpu-efficiency','geekbench-6','geekbench-5','gfxbench-5','3dmark-wle'];
export const labels = ['综合','CPU','GPU','CPU 能效','GB6 单核','GB6 多核','GB5 单核','GB5 多核','GFX 1080p','GFX 1440p','WLE','GB7 单核','GB7 多核'];

export function chip(name) {
  return name.replace(/^Qualcomm Snapdragon /,'骁龙 ').replace(/^Mediatek Dimensity /i,'天玑 ')
    .replace(/^Mediatek Helio /i,'曦力 ').replace(/^HiSilicon Kirin /,'麒麟 ')
    .replace(/^Unisoc Tiger /,'展锐 ').replace(/^(Google |Samsung |Apple )/,'')
    .replace(/ Bionic$/,'').replace(/Gen (\d)/g,'Gen$1').replace(/(\d) Ultra$/,'$1Ultra')
    .replace(/^麒麟 9000s$/,'麒麟 9000S').replace(/^(骁龙 (870|888|778G)|麒麟 9000E) 5G$/,'$1')
    .replace(/^天玑 (700|810|1200)\(\d+\)$/,'天玑 $1');
}

function median(numbers) {
  numbers.sort((a,b)=>a-b);
  const mid = Math.floor(numbers.length/2);
  return (numbers[mid]+numbers[Math.floor((numbers.length-1)/2)])/2;
}

export function joinBenchmarks(history, devices, raw) {
  const chips = new Map();
  function row(name) {
    const key = chip(name).replace(/\s/g,"").toLowerCase();
    if (!chips.has(key)) chips.set(key,{name:chip(name).trim(), sources:{}, scores:Array(labels.length).fill(null), devices:[], aliases:new Set()});
    const item = chips.get(key);
    item.aliases.add(name);
    return item;
  }
  let offset = 0;
  for (const slug of charts) {
    const chart = history.find(h=>h.slug===slug);
    for (const [name,...values] of chart.rows) {
      const r = row(name);
      if (r.scores[offset]!==null) throw Error('芯片名重复 '+name);
      values.forEach((value,j)=>r.scores[offset+j]=value);
    }
    offset += chart.columns.length;
  }
  // Same-suite precedence: published chart, highest available board-curve score, device median.
  for (const d of raw) {
    if (!['GB6','GB7'].includes(d.test) || d.meta.thirdParty || !d.points.length) continue;
    const r = row(d.name);
    const index = d.test==='GB6' ? 5 : 12;
    if (r.scores[index] !== null) continue;
    r.scores[index] = Math.round(Math.max(...d.points.map(point=>point[1])));
    r.sources[index] = '极客湾曲线最高点';
  }
  for (const device of devices) row(device[1]).devices.push(device);
  for (const r of chips.values()) {
    if (r.devices.length) {
      r.browser=[0,1].map(i=>median(r.devices.map(d=>d[i+2])));
      for (const i of [0,1]) {
        if (r.scores[offset+i] !== null) continue;
        r.scores[offset+i]=r.browser[i];
        r.sources[offset+i]='Browser 设备中位数';
      }
    }
  }
  return [...chips.values()];
}
