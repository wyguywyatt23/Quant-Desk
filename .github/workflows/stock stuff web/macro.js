/* MACRO: real-world US economy charts (housing, jobs, prices, growth, household debt, rates, markets, trade) from FRED.
   Data lives in macro-data.js (window.MACRO), refreshed by update_macro.py inside the background updater. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const HELPER='http://127.0.0.1:47653';
const css=document.createElement('link'); css.rel='stylesheet'; css.href='macro.css'; document.head.appendChild(css);
const F=Object.assign({cat:'All',yrs:'10',q:'',sel:'',view:'',spy:true},LS.get('macro.f',{}));
const save=()=>LS.set('macro.f',F);
const DAY=864e5, dms=s=>Date.parse(s+'T00:00:00Z');
/* The market-earnings cards (PEG, margins, EPS) are kept by the MKT updater; they are shown here too, under "Market earnings". */
const FROM_MKT=['PEG5','PEG_CAP','PEG_MED','OPM_CAP','OPM_MED','NPM','CPM','EPS','EPSG'];
let _dm=null,_dk=null,_dv=null;
const data=()=>{
  const M=window.MACRO||{updated:null,meta:[],series:{},errors:{}}, K=window.MKT;
  if(!K||!K.meta) return M;
  const key=(M.updated||'')+'|'+(K.updated||'')+'|'+Object.keys(K.series||{}).length+'|'+(M.meta||[]).length;
  if(_dv&&_dk===key) return _dv;
  const meta=(M.meta||[]).concat(K.meta.filter(m=>FROM_MKT.includes(m.id)&&K.series[m.id]).map(m=>Object.assign({},m,{cat:'Market earnings'})));
  const series=Object.assign({},M.series||{});
  FROM_MKT.forEach(id=>{ if(K.series[id]&&!series[id]) series[id]=K.series[id]; });
  _dk=key; _dv=Object.assign({},M,{meta,series}); return _dv;
};

/* ---- number formatting ---- */
function scaled(x,dp){ const a=Math.abs(x); const u=[[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']]; for(const [d,s] of u) if(a>=d){ const v=x/d; return v.toFixed(Math.abs(v)>=100?0:Math.min(dp,Math.abs(v)>=10?1:2))+s; } return x.toFixed(a>=100?0:dp); }
function fmt(v,m,yoy){
  if(v==null||!isFinite(v)) return '—';
  if(yoy) return (v>0?'+':'')+v.toFixed(1)+'%';
  const x=v*m.m, neg=x<0, ax=Math.abs(x);
  switch(m.unit){
    case '%': return x.toFixed(m.dp)+'%';
    case '$': return (neg?'-':'')+'$'+scaled(ax,m.dp);
    case '#': return (neg?'-':'')+scaled(ax,m.dp);
    case '$p': return (neg?'-':'')+'$'+ax.toFixed(2);
    default: return (+x.toFixed(m.dp)).toLocaleString('en-US',{minimumFractionDigits:m.dp>0&&ax<1e4?m.dp:0,maximumFractionDigits:m.dp});
  }
}
/* ---- series maths ---- */
function pair(id){ const s=data().series[id]; return s?{d:s[0],v:s[1]}:null; }
function yoySeries(p){
  const d=[],v=[]; let j=0;
  for(let i=0;i<p.d.length;i++){
    const t=dms(p.d[i])-365*DAY;
    while(j+1<i&&dms(p.d[j+1])<=t) j++;
    if(dms(p.d[j])<=t+8*DAY&&p.v[j]){ d.push(p.d[i]); v.push((p.v[i]/p.v[j]-1)*100); }
  }
  return {d,v};
}
function view(m){ return F.sel===m.id&&F.view?F.view:m.view; }
function shown(m){ const p=pair(m.id); if(!p) return null; return (m.view==='yoy')?yoySeries(p):p; }   // cards use the meta default view
function windowed(p,yrs){
  if(!p||!p.d.length||!+yrs) return p;
  const cut=dms(p.d[p.d.length-1])-(+yrs)*365.25*DAY; let i=0;
  while(i<p.d.length-2&&dms(p.d[i])<cut) i++;
  return {d:p.d.slice(i),v:p.v.slice(i)};
}
function yearAgo(p){
  const n=p.d.length; if(n<2) return null;
  const t=dms(p.d[n-1])-365*DAY; let k=n-1;
  while(k>0&&dms(p.d[k])>t) k--;
  return dms(p.d[k])<t-120*DAY?null:p.v[k];   // not enough history
}
function change(m,p,yoy){
  const n=p.v.length, last=p.v[n-1], ya=yearAgo(p); if(ya==null) return null;
  if(yoy||m.kind==='rate'){ const df=last-ya; return {t:(df>0?'+':df<0?'':'')+df.toFixed(m.dp>2?2:(m.unit==='%'||yoy)?1:Math.max(m.dp,1))+(m.unit==='%'||yoy?'pp':'')+' vs yr ago',s:df}; }
  if(!ya) return null; const pc=(last/ya-1)*100; return {t:(pc>0?'+':'')+pc.toFixed(1)+'% vs yr ago',s:pc};
}
function spark(p){
  const n=p.v.length; if(n<2) return '';
  const step=Math.max(1,Math.ceil(n/120)), xs=[],ys=[];
  for(let i=0;i<n;i+=step){ xs.push(i); ys.push(p.v[i]); }
  if(xs[xs.length-1]!==n-1){ xs.push(n-1); ys.push(p.v[n-1]); }
  const lo=Math.min(...ys), hi=Math.max(...ys), sp=(hi-lo)||1;
  const pts=xs.map((x,i)=>(x/(n-1)*200).toFixed(1)+','+(44-(ys[i]-lo)/sp*40).toFixed(1));
  const l=pts[pts.length-1].split(',');
  return `<svg viewBox="0 0 200 48" preserveAspectRatio="none"><polyline fill="none" stroke="#ff9f1a" stroke-width="1.4" vector-effect="non-scaling-stroke" points="${pts.join(' ')}"/><circle cx="${l[0]}" cy="${l[1]}" r="2.2" fill="#ffd400"/></svg>`;
}
const metas=()=>(data().meta||[]).filter(m=>m.cat!=='_');
const cats=()=>{ const o=[]; metas().forEach(m=>{ if(!o.includes(m.cat)) o.push(m.cat); }); return o; };

B.addPage('macro','MACRO · US economy','Real-world US economy charts from FRED (Federal Reserve Bank of St. Louis): housing, jobs, prices, growth, household debt, rates and credit, markets, trade and government finances. Click a card for the full chart and a plain-English explanation of the metric.',
`<div class="pw"><div class="mcbar"><input id="mcQ" placeholder="search charts" spellcheck="false"><div class="seg" id="mcCat"></div><div class="seg" id="mcYrs"><button data-v="5">5Y</button><button data-v="10">10Y</button><button data-v="20">20Y</button><button data-v="0">Max</button></div><span class="mchint" id="mcAsof"></span></div>
<div class="mcdetail" id="mcDetail" style="display:none"><h2><span id="mcDT"></span><span class="sp"></span><span id="mcDV"></span><a id="mcFred" target="_blank" rel="noopener">FRED ↗</a><button id="mcX">✕</button></h2><div class="mcbig"><b id="mcBig"></b><span id="mcChg"></span><span class="gy" id="mcDate" style="color:#8a6a2a"></span></div><div class="mcplot" id="mcPlot"></div><div class="qdspy"><label><input type="checkbox" id="mcSpy"> Show SPY for reference</label> <label><input type="checkbox" id="mcSpyLog"> Log scale</label> <span id="mcSpyNote"></span></div><div id="mcExplain"></div></div>
<div class="mcgrid" id="mcGrid"></div>
<div class="mcnote">Source: FRED public CSV downloads (fred.stlouisfed.org); each card says which agency publishes the series. Shaded bands on the big chart are US recessions (NBER). "vs yr ago" compares the latest reading with the one a year earlier. Latest readings can be revised and some releases (jobs, CPI, GDP) come out monthly or quarterly, so a flat line just means no new release yet. Data only, not a signal or a recommendation. To add a chart, add a line to SERIES in update_macro.py.</div></div>`);

function paintBar(){
  const D=data(), cs=['All',...cats()];
  $('mcCat').innerHTML=cs.map(c=>`<button data-v="${esc(c)}" class="${F.cat===c?'on':''}">${esc(c)}</button>`).join('');
  $('mcCat').querySelectorAll('button').forEach(b=>b.onclick=()=>{ F.cat=b.dataset.v; save(); render(); });
  document.querySelectorAll('#mcYrs button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(F.yrs)));
  const have=Object.keys(D.series||{}).length, errs=Object.keys(D.errors||{}).length;
  $('mcAsof').textContent=D.updated?('data pulled '+D.updated.slice(0,16).replace('T',' ')+' · '+have+' series'+(errs?' · '+errs+' unavailable':'')):'no data yet';
  $('mcQ').value=F.q;
}
function render(){
  const D=data(); paintBar();
  const q=F.q.trim().toLowerCase(), list=metas().filter(m=>(F.cat==='All'||q||m.cat===F.cat)&&(!q||m.name.toLowerCase().includes(q)||m.id.toLowerCase().includes(q)));
  if(!metas().length){ $('mcGrid').innerHTML='<div class="mcnote" style="grid-column:1/-1">No data loaded yet. The updater downloads it on its next cycle (restart_auto_update.bat starts it now), or press Update data.</div>'; makeUpdate(); drawDetail(); return; }
  let html='', last='';
  list.forEach(m=>{
    if(F.cat==='All'&&m.cat!==last){ last=m.cat; html+=`<div class="mccat">${esc(m.cat)}</div>`; }
    const full=shown(m);
    if(!full||!full.d.length){ html+=`<div class="mccard none"><div class="nm">${esc(m.name)}</div><div class="dt">${esc(m.id)} · not available${D.errors&&D.errors[m.id]?' ('+esc(D.errors[m.id]).slice(0,60)+')':''}</div></div>`; return; }
    const yoy=m.view==='yoy', ch=change(m,full,yoy), w=windowed(full,F.yrs), n=full.v.length;
    html+=`<div class="mccard${F.sel===m.id?' sel':''}" data-id="${esc(m.id)}" title="${esc(m.id)}"><div class="nm">${esc(m.name)}</div><div class="vl"><b>${fmt(full.v[n-1],m,yoy)}${yoy?'<span style="font-size:10px;color:#8a6a2a"> YoY</span>':''}</b><span class="ch ${ch?(ch.s>0?'up':ch.s<0?'dn':'fl'):'fl'}">${ch?esc(ch.t):''}</span></div>${spark(w)}<div class="dt">${esc(m.id)} · ${full.d[n-1]}</div></div>`;
  });
  $('mcGrid').innerHTML=html||'<div class="mcnote" style="grid-column:1/-1">No charts match.</div>';
  $('mcGrid').querySelectorAll('.mccard[data-id]').forEach(c=>c.onclick=()=>{ F.sel=F.sel===c.dataset.id?'':c.dataset.id; F.view=''; save(); render(); if(F.sel) $('mcDetail').scrollIntoView({block:'nearest'}); });
  makeUpdate(); drawDetail();
}
function recShapes(from,to){
  const r=pair('USREC'); if(!r) return [];
  const out=[]; let s=null;
  for(let i=0;i<r.d.length;i++){
    if(r.v[i]>=1&&s==null) s=r.d[i];
    if((r.v[i]<1||i===r.d.length-1)&&s!=null){ const e=r.v[i]<1?r.d[i]:to; if(e>=from) out.push({type:'rect',xref:'x',yref:'paper',x0:s<from?from:s,x1:e,y0:0,y1:1,fillcolor:'rgba(255,159,26,0.13)',line:{width:0},layer:'below'}); s=null; }
  }
  return out;
}
function drawDetail(){
  const box=$('mcDetail'), m=metas().find(x=>x.id===F.sel);
  if(!m||!pair(m.id)){ box.style.display='none'; return; }
  box.style.display='';
  const mode=view(m), raw=pair(m.id), p=mode==='yoy'?yoySeries(raw):raw, w=windowed(p,F.yrs), yoy=mode==='yoy', n=p.v.length;
  $('mcDT').textContent=m.cat+' · '+m.name;
  $('mcFred').href=m.url||('https://fred.stlouisfed.org/series/'+encodeURIComponent(m.id));
  $('mcFred').textContent=m.url?'source ↗':'FRED ↗';
  const canToggle=m.unit!=='%'||m.view==='yoy';
  $('mcDV').innerHTML=canToggle?`<button data-v="lvl" class="${!yoy?'on':''}">Level</button> <button data-v="yoy" class="${yoy?'on':''}">YoY %</button>`:'';
  $('mcDV').querySelectorAll('button').forEach(b=>b.onclick=()=>{ F.view=b.dataset.v; save(); drawDetail(); });
  $('mcBig').textContent=fmt(p.v[n-1],m,yoy);
  const ch=change(m,p,yoy); $('mcChg').textContent=ch?ch.t:''; $('mcChg').style.color=ch?(ch.s>0?'#33dd66':ch.s<0?'#ff5544':'#8a6a2a'):'';
  $('mcDate').textContent='as of '+p.d[n-1]+' · '+(m.src||('FRED '+m.id));
  $('mcX').onclick=()=>{ F.sel=''; save(); render(); };
  $('mcExplain').innerHTML=window.QD?QD.explain(m.id,m):'';
  const sb=$('mcSpy'); sb.checked=!!F.spy; sb.onchange=()=>{ F.spy=sb.checked; save(); drawDetail(); };
  const lb=$('mcSpyLog'); lb.checked=!!(window.QD&&QD.spyLog); lb.onchange=()=>{ if(window.QD) QD.setSpyLog(lb.checked); drawDetail(); };
  const noSpy=m.id==='SP500';
  $('mcSpyNote').textContent=F.spy&&window.QD&&!noSpy?QD.spyNote():'';
  if(!window.Plotly){ $('mcPlot').textContent='Plotly is not loaded.'; return; }
  const sc=yoy||m.unit==='%'||m.unit===''||m.unit==='$p'?1:m.m, ys=w.v.map(v=>v*sc);
  const lay={paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:'#ff9f1a',size:11},margin:{l:56,r:16,t:10,b:30},dragmode:'pan',hovermode:'x unified',
    xaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',showspikes:true,spikecolor:'#8a6a2a',spikethickness:1},yaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',zeroline:true,zerolinecolor:'#4a3410',ticksuffix:yoy||m.unit==='%'?'%':'',tickprefix:!yoy&&(m.unit==='$p')?'$':''},
    shapes:recShapes(w.d[0],w.d[w.d.length-1])};
  const traces=[{x:w.d,y:ys,type:'scatter',mode:'lines',name:m.name,line:{color:'#ffd400',width:1.6},hovertemplate:'%{y:,.2f}<extra></extra>'}];
  const sp=F.spy&&window.QD&&!noSpy?QD.spyTrace(w.d[0],w.d[w.d.length-1],'SPY'):null;
  if(sp){ traces.push(sp); lay.yaxis2=QD.spyAxis(); lay.margin.r=54; lay.showlegend=false; }
  Plotly.react('mcPlot',traces,lay,{responsive:true,scrollZoom:true,displaylogo:false});
}
/* Update button: asks the background updater to download the FRED series now */
function makeUpdate(){
  const bar=document.querySelector('#page-macro .mcbar'); if(!bar||$('mcUpd')) return;
  const w=document.createElement('span'); w.innerHTML='<button class="mcupd" id="mcUpd" title="Download the latest data from FRED now (this also runs by itself every few hours while the updater is running)">Update data</button><span class="mcmsg" id="mcMsg"></span>';
  bar.appendChild(w);
  const msg=$('mcMsg'), btn=$('mcUpd'), say=t=>{ msg.textContent=t||''; }, getJ=u=>fetch(HELPER+u).then(r=>r.json());
  let busy=false;
  async function poll(){
    for(;;){
      let st; try{ st=await getJ('/macro/status'); }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
      if(st.running){ say('Downloading from FRED…'); await new Promise(r=>setTimeout(r,3000)); continue; }
      if(st.state==='done'){ await reload(); say('Updated · '+(st.message||'')); }
      else if(st.state==='error'){ say('Update failed: '+(st.error||'unknown error')); }
      else say('');
      return;
    }
  }
  btn.onclick=async()=>{
    if(busy) return; busy=true; btn.disabled=true; say('Starting…');
    try{ const r=await getJ('/macro/refresh'); if(r.error){ say('Update unavailable: '+r.error); } else await poll(); }
    catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
    busy=false; btn.disabled=false;
  };
}
function reload(){ return new Promise(res=>{ try{ const o=document.getElementById('bbMACRO'); if(o) o.remove(); const x=document.createElement('script'); x.id='bbMACRO'; x.src='macro-data.js?'+Date.now(); x.onload=()=>{ const p=document.getElementById('page-macro'); if(p&&p.classList.contains('active')) render(); res(); }; x.onerror=res; document.head.appendChild(x); }catch(e){ res(); } }); }
function wire(){
  $('mcQ').addEventListener('keydown',e=>e.stopPropagation()); $('mcQ').addEventListener('input',e=>{ F.q=e.target.value; save(); render(); });
  document.querySelectorAll('#mcYrs button').forEach(b=>b.onclick=()=>{ F.yrs=b.dataset.v; save(); render(); });
}
wire();
setInterval(()=>{ reload(); },10*60000);
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 13.5h12M2.5 10l3-3 3 2 5-5.5"/></svg>';
B.TABMAP.MACRO='macro'; B.TABMAP.ECON='macro'; B.TABMAP.FRED='macro'; B.SUG.push(['MACRO','US economy charts']);
B.addTab('macro','MACRO · US economy','[data-tab="journal"]',IC);
if(!B.SFK.includes('macro')) B.SFK.push('macro');
B.PAGE_RENDER.macro=render;
})();
