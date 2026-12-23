import { charts, labels, chip, joinBenchmarks } from './benchmarks.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const normalize = s => s.toLowerCase().replace(/\s+/g,'');
const link = (url,title) => '<a target="_blank" rel="noopener" href="'+url+'">'+esc(title)+'</a>';
const sources = ['android','ios'].map(os=>link('https://browser.geekbench.com/'+os+'-benchmarks',os==='ios'?'iOS':'Android')).join(' · ');
const historical = r => r.scores.slice(0,11).some(x=>x!==null) || !!r.sources[12]?.startsWith("极客湾");
async function load(name) {
  const res = await fetch('./data/benchmarks/'+name+'.json');
  if (!res.ok) throw Error(name+' HTTP '+res.status);
  return res.json();
}
async function init() {
  const history = await Promise.all(charts.map(load));
  const devices = await load('browser');
  const raw = await fetch('./data/bundle/raw-curves.json').then(res=>res.json());
  const all = joinBenchmarks(history, devices, raw);
  const both = r => historical(r) && r.devices.length;
  $('counts').textContent = all.length+' 个芯片条目 · '+all.filter(both).length+' 个双来源条目 · '+devices.length+' 条 GB7 设备成绩';
  const links = history.map(h=>link('https://socpk.com/chart/'+h.slug,h.title_zh));
  $('links').innerHTML = link('https://socpk.com/chart/mobile-soc-efficiency-gb7','极客湾多核曲线')+' · '+links.join(' · ')+' · '+sources;
  labels.forEach((label,i)=>$('metric').add(new Option((i<11?'极客湾 ':'优先极客湾 · ')+label,i)));
  $('query').value = chip(new URLSearchParams(location.search).get('q')||'');
  function detail(r) {
    const scores = r.scores.map((v,i)=>'<div><small>'+labels[i]+'</small><b>'+(v??'—')+'</b><small>'+(r.sources[i]||'')+'</small></div>');
    $('content').innerHTML = '<h2>'+esc(r.name)+'</h2><p class="muted">'+[...r.aliases].map(esc).join(' · ')+
      '</p><h3>各项成绩 · 极客湾优先</h3><div class="stats">'+scores.join('')+
      '</div><h3>Geekbench Browser · GB7 设备条目中位数</h3><div class="stats">'+(r.browser||[]).map((v,i)=>'<div>'+labels[11+i]+'<b>'+v+'</b></div>').join('')+
      '</div><p class="muted">数据来源　'+sources+'</p>'+
      (r.devices.length?'<div class="device">设备<span>单核</span><span>多核</span></div>'+
      r.devices.map(([model,soc,s,m])=>'<div class="device"><div>'+esc(model)+'<br><small>'+esc(soc)+'</small></div><span>'+s+'</span><span>'+m+'</span></div>').join(''):'当前设备榜未匹配此芯片。');
    $('popup').showModal();
    $('popup').scrollTop=0;
  }
  let rows;
  function render() {
    const i=+$('metric').value, q=normalize($('query').value);
    const columns=[i,...(i>=11?[11,12,4,5]:[4,5,11,12]).filter(j=>j!==i).slice(0,3)];
    const order=[...all].sort((a,b)=>(b.scores[i]||0)-(a.scores[i]||0));
    let rank=0;
    order.forEach((r,j)=>{
      if (!j || r.scores[i]!==order[j-1].scores[i]) rank=j+1;
      r.rank=r.scores[i]===null?'—':rank;
    });
    rows=order.filter(r=>[true,both(r),historical(r),r.devices.length][$('scope').selectedIndex] &&
      [r.name,...r.aliases,...r.devices.map(d=>d[0])].some(n=>normalize(n).includes(q)));
    $('hint').textContent=rows.length+' 项 · 按 '+labels[i]+' 排序，保留总名次。点击芯片查看各版本与设备明细。';
    $('columns').innerHTML=['#','芯片 / 设备条目',...columns.map(j=>labels[j])].map(t=>'<span>'+t+'</span>').join('');
    $('results').innerHTML=rows.map((r,k)=>'<button class="bench" data-id="'+k+'"><span>'+r.rank+'</span><span>'+esc(r.name)+
      '<br><small>'+r.devices.length+' 条 · '+(r.scores[i]===null?'缺项':r.sources[i]||'极客湾')+'</small></span><b>'+(r.scores[i]??'—')+
      (r.scores[i]?'<i style="width:'+100*r.scores[i]/order[0].scores[i]+'%"></i>':'')+'</b>'+
      columns.slice(1).map(j=>'<span>'+(r.scores[j]??'—')+'</span>').join('')+'</button>').join('')||'<p>未匹配到条目，请尝试简化名称或切换来源。</p>';
  }
  $('results').onclick=e=>{
    const button=e.target.closest('button');
    if (button) detail(rows[button.dataset.id]);
  };
  $('export').onclick=()=>{
    const csv=[['芯片',...labels,'GB6多核来源','GB7单核来源','GB7多核来源','GB7设备条目数'],...rows.map(r=>[r.name,...r.scores,r.sources[5]||(r.scores[5]?'极客湾历史榜':''),r.sources[11],r.sources[12],r.devices.length])];
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));
    a.download='SOC-history-GB7.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  ['query','scope','metric'].forEach(id=>$(id).oninput=render);
  render();
}
init().catch(error=>{ $('counts').textContent='加载失败，请刷新重试。'+error.message; });
