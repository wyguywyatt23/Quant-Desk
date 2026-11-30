/* GEM · Global Econ hub (part 1): workbench (ECOW), charting library (CHRT), world stats (WECO), global matrix (GMX), map (GEO), forecasts (ECFC).
   Part 2 (econ2.js) adds curves (YCRV), central banks / rate odds (CBRP / WIRP), surprise monitor (ECSU), models (MODL), trade flows (FLOW).
   Data: econ-core.js reads econ-*.js, which update_econ.py keeps fresh from free sources (FRED, World Bank, IMF, ECB, Bank of Canada, Japan MOF, UN Comtrade). */
(function(){
'use strict';
const B=window.BB, EC=window.EC; if(!B||!EC) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const HELPER='http://127.0.0.1:47653';
const css=document.createElement('link'); css.rel='stylesheet'; css.href='econ.css'; document.head.appendChild(css);
const U=EC.ui={$,esc,LS};
U.plot=(id,traces,layout,cfg)=>{ const el=$(id); if(!el) return; if(!window.Plotly){ el.textContent='Plotly is not loaded.'; return; } Plotly.react(id,traces,layout,Object.assign({},EC.CFG,cfg||{})); };
U.purge=id=>{ const el=$(id); if(el&&window.Plotly) try{ Plotly.purge(el); }catch(e){} };
U.opts=(list,sel)=>list.map(x=>{ const v=Array.isArray(x)?x[0]:x, l=Array.isArray(x)?x[1]:x; return `<option value="${esc(v)}"${String(v)===String(sel)?' selected':''}>${esc(l)}</option>`; }).join('');
U.seg=(id,list,sel)=>`<div class="seg" id="${id}">${list.map(x=>{ const v=Array.isArray(x)?x[0]:x, l=Array.isArray(x)?x[1]:x; return `<button data-v="${esc(v)}" class="${String(v)===String(sel)?'on':''}">${esc(l)}</button>`; }).join('')}</div>`;
U.wireSeg=(id,fn)=>{ const el=$(id); if(!el) return; el.querySelectorAll('button').forEach(b=>b.onclick=()=>{ el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); fn(b.dataset.v); }); };
U.dl=(name,text,type)=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:type||'text/csv'})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500); };
U.note=(t)=>`<div class="ecnote">${t}</div>`;
U.none=(what)=>`<div class="ecempty">${what||'No data for this view yet.'} Press <b>Update data</b> (top right) to download it; the first full download takes a few minutes.</div>`;
U.col=i=>EC.PAL[i%EC.PAL.length];
const NOW=new Date().getFullYear();

/* ---------------- hub ---------------- */
const views=EC.views=[]; const byId={};
EC.register=function(v){ views.push(v); byId[v.id]=v; };
const H=Object.assign({view:'ecow'},LS.get('econ.hub',{}));
const ICON='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2.5 2 2.5 10 0 12M8 2c-2.5 2-2.5 10 0 12"/></svg>';
B.addPage('econ','GEM · Global economics','Free global economics terminal: workbench, world stats, country matrix, map, forecasts, surprise monitor, trade flows, yield curves, central banks and rate odds, models and a charting library. Data from FRED, World Bank, IMF, ECB, Bank of Canada, Japan MOF and UN Comtrade; the updater keeps it fresh.',
`<div class="pw ecw"><div class="mcbar ecbar"><div class="seg" id="ecNav"></div><span class="sp"></span><span class="mchint" id="ecAsof"></span></div><div id="ecViews"></div></div>`);

function paintNav(){
  const nav=$('ecNav'); if(!nav) return;
  nav.innerHTML=views.map(v=>`<button data-v="${v.id}" class="${H.view===v.id?'on':''}" title="${esc(v.title||'')}">${esc(v.code)} · ${esc(v.label)}</button>`).join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>setView(b.dataset.v));
}
function asof(){
  const h=EC.have(), F=EC.data.fred(), W=EC.data.wb(), I=EC.data.imf(), C=EC.data.curves(), T=EC.data.trade();
  const d=x=>x&&x.updated?x.updated.slice(0,10):'–';
  $('ecAsof').innerHTML=h.fred||h.wb?`FRED ${h.fred} series (${d(F)}) · World Bank ${h.wb} ind. (${d(W)}) · IMF ${h.imf} (${d(I)}) · curves ${h.curves} (${d(C)}) · trade ${h.trade} tables (${d(T)})`:'no data downloaded yet';
}
function setView(id,noRender){
  if(!byId[id]) id='ecow'; H.view=id; LS.set('econ.hub',H); paintNav();
  views.forEach(v=>{ const el=$('ecv-'+v.id); if(el) el.style.display=v.id===id?'':'none'; });
  if(!noRender) renderView();
}
function renderView(){
  asof(); const v=byId[H.view]; if(!v) return; const el=$('ecv-'+v.id);
  try{ if(!v._built){ el.innerHTML=v.html(); v._built=true; if(v.wire) v.wire(); } v.render(); }catch(e){ console.error('GEM',v.id,e); el.insertAdjacentHTML('afterbegin','<div class="ecempty">This view hit an error: '+esc(e.message)+'</div>'); }
}
EC.refresh=renderView;
EC.mount=function(){
  const box=$('ecViews'); if(!box||box.dataset.m) return; box.dataset.m='1';
  box.innerHTML=views.map(v=>`<div class="ecv" id="ecv-${v.id}" style="display:none"></div>`).join('');
  makeUpdate(); setView(H.view,true);
};
/* Update button: asks the background updater to download everything now */
function makeUpdate(){
  const bar=document.querySelector('#page-econ .ecbar'); if(!bar||$('ecUpd')) return;
  const w=document.createElement('span'); w.innerHTML='<button class="mcupd" id="ecUpd" title="Download the latest data now (also runs by itself every few hours while the updater is running; the first run takes several minutes)">Update data</button><span class="mcmsg" id="ecMsg"></span>';
  bar.appendChild(w);
  const msg=$('ecMsg'), btn=$('ecUpd'), say=t=>{ msg.textContent=t||''; }, getJ=u=>fetch(HELPER+u).then(r=>r.json());
  let busy=false;
  async function poll(){
    for(;;){
      let st; try{ st=await getJ('/econ/status'); }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
      if(st.running){ say((st.message||'working')+'…'); await new Promise(r=>setTimeout(r,3000)); continue; }
      if(st.state==='done'){ await reload(); say('Updated · '+(st.message||'')+(st.error?' · '+st.error:'')); }
      else if(st.state==='error'){ say('Update failed: '+(st.error||'unknown error')); } else say('');
      return;
    }
  }
  btn.onclick=async()=>{ if(busy) return; busy=true; btn.disabled=true; say('Starting…');
    try{ const r=await getJ('/econ/refresh'); if(r.error) say('Update unavailable: '+r.error); else await poll(); }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
    busy=false; btn.disabled=false; };
}
const FILES=['econ-fred.js','econ-wb.js','econ-imf.js','econ-curves.js','econ-trade.js'];
function reload(){
  return Promise.all(FILES.map(f=>new Promise(res=>{ const id='bb_'+f; const o=document.getElementById(id); if(o) o.remove(); const x=document.createElement('script'); x.id=id; x.src=f+'?'+Date.now(); x.onload=res; x.onerror=res; document.head.appendChild(x); }))).then(()=>{ EC.reset(); views.forEach(v=>{ if(v.reset) v.reset(); }); const p=$('page-econ'); if(p&&p.classList.contains('active')) renderView(); });
}
setInterval(()=>{ reload(); },15*60000);

/* ================= WORKBENCH (ECOW) + CHARTING LIBRARY (CHRT) ================= */
const W=Object.assign({items:[],yrs:'10',rec:true,x:0,y:1,cmode:'scatter',chg:true},LS.get('econ.wb',{}));
const saveW=()=>LS.set('econ.wb',W);
EC.W=W; EC.addItem=(key,tf,axis)=>{ if(W.items.length>=12||W.items.some(i=>i.key===key&&i.tf===(tf||'lvl'))) return; W.items.push({key,tf:tf||'lvl',n:12,axis:axis||'L',type:'line'}); saveW(); };
const PRESETS=[
 ['US curve slope: 10Y-2Y and 10Y-3M (recession shading on)',[['F:T10Y2Y','lvl','L'],['F:T10Y3M','lvl','L']]],
 ['Inflation: CPI, core CPI (YoY) and 10Y breakeven',[['F:CPIAUCSL','yoy','L'],['F:CPILFESL','yoy','L'],['F:T10YIE','lvl','L']]],
 ['Fed funds vs 2Y and 10Y Treasury',[['F:DFF','lvl','L'],['F:DGS2','lvl','L'],['F:DGS10','lvl','L']]],
 ['Global 10Y yields: US, Germany, UK, Japan, Italy',[['F:IRLTLT01USM156N','lvl','L'],['F:IRLTLT01DEM156N','lvl','L'],['F:IRLTLT01GBM156N','lvl','L'],['F:IRLTLT01JPM156N','lvl','L'],['F:IRLTLT01ITM156N','lvl','L']]],
 ['Global inflation (YoY): US, Euro-core, UK, Japan, India',[['F:CPALTT01USM659N','lvl','L'],['F:CPALTT01DEM659N','lvl','L'],['F:CPALTT01GBM659N','lvl','L'],['F:CPALTT01JPM659N','lvl','L'],['F:CPALTT01INM659N','lvl','L']]],
 ['Central bank balance sheets, indexed to 100',[['F:WALCL','idx','L'],['F:ECBASSETSW','idx','L'],['F:JPNASSETS','idx','L']]],
 ['Credit spreads: IG, BBB, high yield',[['F:BAMLC0A0CM','lvl','L'],['F:BAMLC0A4CBBB','lvl','L'],['F:BAMLH0A0HYM2','lvl','L']]],
 ['Fed balance sheet (left) vs S&P 500 (right)',[['F:WALCL','lvl','L'],['F:SP500','lvl','R']]],
 ['Oil and inflation expectations',[['F:DCOILBRENTEU','lvl','L'],['F:T5YIE','lvl','R']]],
 ['Dollar vs commodities (indexed)',[['F:DTWEXBGS','idx','L'],['F:PCOPPUSDM','idx','L'],['F:DCOILWTICO','idx','L']]],
 ['Mortgage rate (left) vs existing home sales (right)',[['F:MORTGAGE30US','lvl','L'],['F:EXHOSLUSM495S','lvl','R']]],
 ['Unemployment rate vs job openings',[['F:UNRATE','lvl','L'],['F:JTSJOL','lvl','R']]],
 ['Real yield (10Y TIPS) vs 10Y term premium',[['F:DFII10','lvl','L'],['F:THREEFYTP10','lvl','L']]],
 ['Dollar index vs emerging-market credit spread',[['F:DTWEXBGS','lvl','L'],['F:BAMLEMCBPIOAS','lvl','R']]],
 ['Policy rates: Fed, ECB, BoE',[['F:DFF','lvl','L'],['F:ECBDFR','lvl','L'],['F:BOERUKM','lvl','L']]],
 ['US GDP growth: actual vs GDPNow vs FOMC projection',[['F:A191RL1Q225SBEA','lvl','L'],['F:GDPNOW','lvl','L'],['F:GDPC1MD','lvl','L']]]
];
function loadPreset(i){ W.items=PRESETS[i][1].map(p=>({key:p[0],tf:p[1],n:12,axis:p[2],type:'line'})); saveW(); }
function resolve(it){
  let s,meta;
  if(it.calc){ const a=EC.get(it.calc.a), b=EC.get(it.calc.b); s=EC.calc(a,b,it.calc.op); meta={name:(a?a.name:it.calc.a)+' '+it.calc.op+' '+(b?b.name:it.calc.b),unit:a?a.unit:'',f:a?a.f:'M'}; }
  else { const g=EC.get(it.key); if(!g) return null; s={d:g.d,v:g.v}; meta=g; }
  if(!s) return null;
  const t=EC.tf(s,it.tf,it.n,meta.f); if(!t||!t.v.length) return null;
  const tfName=(EC.TF.find(x=>x[0]===it.tf)||[0,''])[1];
  return {d:t.d,v:t.v,name:meta.name+(it.tf!=='lvl'?' ['+tfName+(it.tf==='ma'?' '+it.n:'')+']':''),raw:meta,unit:it.tf==='lvl'?meta.unit:(['yoy','pch','ann'].includes(it.tf)?'%':'')};
}
function range(ser){ if(!ser.length) return {from:'',to:''}; const to=ser.reduce((a,s)=>s.d[s.d.length-1]>a?s.d[s.d.length-1]:a,''); const fromD=+W.yrs?EC.iso(Math.floor((EC.dms(to)-(+W.yrs)*365.25*EC.DAY)/EC.DAY)):''; return {from:fromD,to}; }
function pickerHtml(p){
  return `<div class="ecpick"><div class="ecrow"><input id="${p}Q" placeholder="search any series: cpi germany, 10y japan, copper, hy spread, mortgage…" spellcheck="false"><span class="ecmini" id="${p}Hit"></span></div><div class="ecres" id="${p}Res"></div>
  <div class="ecitems" id="${p}Items"></div></div>`;
}
function wirePicker(p,after){
  const q=$(p+'Q'); q.addEventListener('keydown',e=>e.stopPropagation());
  q.addEventListener('input',()=>{ const r=EC.search(q.value,50); $(p+'Hit').textContent=q.value?r.length+(r.length>=50?'+':'')+' matches':''; $(p+'Res').innerHTML=r.map(x=>`<div class="ecr" data-k="${esc(x.key)}"><b>${esc(x.name)}</b><span>${esc(x.cat)} · ${esc(x.src)}</span></div>`).join('');
    $(p+'Res').querySelectorAll('.ecr').forEach(el=>el.onclick=()=>{ if(W.items.length>=12) return; W.items.push({key:el.dataset.k,tf:'lvl',n:12,axis:W.items.length&&W.items.length%2===1&&false?'R':'L',type:'line'}); saveW(); after(); }); });
}
function paintItems(p,after){
  const box=$(p+'Items'); if(!box) return;
  if(!W.items.length){ box.innerHTML='<div class="ecmini">Nothing selected. Search above, or pick a ready-made chart from the gallery below.</div>'; return; }
  box.innerHTML=W.items.map((it,i)=>{ const s=resolve(it); const nm=it.calc?('calc: '+it.calc.a+' '+it.calc.op+' '+it.calc.b):(EC.get(it.key)||{name:it.key}).name;
    return `<div class="ecit" data-i="${i}"><span class="dot" style="background:${U.col(i)}"></span><span class="nm" title="${esc(nm)}">${esc(nm)}${s?'':' <i>(no data)</i>'}</span>
    <select data-f="tf">${U.opts(EC.TF,it.tf)}</select><input data-f="n" type="number" min="2" max="500" value="${it.n}" title="window for moving average" style="${it.tf==='ma'?'':'visibility:hidden'}">
    <select data-f="axis"><option value="L"${it.axis==='L'?' selected':''}>left</option><option value="R"${it.axis==='R'?' selected':''}>right</option></select>
    <select data-f="type"><option value="line"${it.type==='line'?' selected':''}>line</option><option value="bar"${it.type==='bar'?' selected':''}>bars</option><option value="area"${it.type==='area'?' selected':''}>area</option></select><button data-x="1" title="remove">✕</button></div>`; }).join('');
  box.querySelectorAll('.ecit').forEach(row=>{ const i=+row.dataset.i;
    row.querySelectorAll('select,input').forEach(c=>c.onchange=()=>{ const f=c.dataset.f; W.items[i][f]=f==='n'?+c.value:c.value; saveW(); after(true); });
    row.querySelector('[data-x]').onclick=()=>{ W.items.splice(i,1); saveW(); after(); }; });
}
function wbHtml(){
  return pickerHtml('wb')+`<div class="ecctl"><span class="gy">Range</span>${U.seg('wbYrs',[['1','1Y'],['5','5Y'],['10','10Y'],['20','20Y'],['0','Max']],W.yrs)}
  <label><input type="checkbox" id="wbRec"> recession bands</label>
  <button id="wbCalc" title="Combine the first two selected series: A − B (spread), A / B (ratio)">Spread A−B</button><button id="wbRatio">Ratio A/B</button><button id="wbCsv">Export CSV</button><button id="wbPng">Save PNG</button>
  <input id="wbWsN" placeholder="workspace name" style="width:130px"><button id="wbSave">Save</button><select id="wbLoad"></select><button id="wbClr">Clear</button></div>
  <div class="mcdetail"><div class="ecplot" id="wbPlot"></div><div class="ecstats" id="wbStats"></div></div>`;
}
function wbRender(){
  const redo=(light)=>{ if(!light) paintItems('wb',redo); wbChart(); };
  paintItems('wb',redo); wbChart(); paintWs();
}
function paintWs(){ const ws=LS.get('econ.ws',{}); $('wbLoad').innerHTML='<option value="">load workspace…</option>'+Object.keys(ws).map(k=>`<option>${esc(k)}</option>`).join(''); }
function wbChart(){
  const ser=W.items.map(resolve), ok=ser.filter(Boolean); $('wbRec').checked=!!W.rec;
  if(!ok.length){ U.purge('wbPlot'); $('wbPlot').innerHTML=EC.have().fred?'<div class="ecempty">Pick one or more series to chart.</div>':U.none(); $('wbStats').innerHTML=''; return; }
  const r=range(ok), traces=[]; let anyR=false; const sl=[];
  W.items.forEach((it,i)=>{ const s=ser[i]; if(!s) return; const c=EC.slice(s,r.from,r.to); if(!c.d.length) return; sl.push({name:s.name,d:c.d,v:c.v,unit:s.unit});
    const col=U.col(i), isR=it.axis==='R'; if(isR) anyR=true;
    const t={x:c.d,y:c.v,name:s.name,yaxis:isR?'y2':'y',hovertemplate:'%{y:,.3f}<extra>'+esc(s.name).slice(0,28)+'</extra>'};
    if(it.type==='bar'){ t.type='bar'; t.marker={color:col}; } else { t.type='scatter'; t.mode='lines'; t.line={color:col,width:1.6}; if(it.type==='area'){ t.fill='tozeroy'; t.fillcolor=col+'33'; } }
    traces.push(t); });
  const lay=EC.layout({margin:{l:60,r:anyR?60:20,t:14,b:34},showlegend:true,shapes:W.rec?EC.recShapes(r.from||ok[0].d[0],r.to):[]});
  if(anyR) lay.yaxis2={overlaying:'y',side:'right',showgrid:false,linecolor:'#4a3410',zerolinecolor:'#4a3410'};
  U.plot('wbPlot',traces,lay);
  /* stats strip */
  const st=sl.map((s,i)=>{ const n=s.v.length,l=s.v[n-1],p=EC.pct(s.v,l); const hi=Math.max(...s.v),lo=Math.min(...s.v); return `<div><b style="color:${U.col(i)}">${esc(s.name.slice(0,44))}</b><span>last ${EC.fmt(l,s.unit)} (${s.d[n-1]}) · range ${EC.fmt(lo,s.unit)} to ${EC.fmt(hi,s.unit)} · ${Math.round(p*100)}th pct of window</span></div>`; });
  if(sl.length>=2){ const a=EC.alignMonthly([sl[0],sl[1]].map(s=>({d:s.d,v:s.v}))); st.push(`<div><b>Correlation, first two (monthly)</b><span>levels ${EC.corr(a.cols[0],a.cols[1]).toFixed(2)}</span></div>`); }
  $('wbStats').innerHTML=st.join('');
}
function wbWire(){
  const redo=(light)=>{ if(!light) paintItems('wb',redo); wbChart(); };
  wirePicker('wb',()=>{ wbRender(); });
  U.wireSeg('wbYrs',v=>{ W.yrs=v; saveW(); wbChart(); });
  $('wbRec').onchange=e=>{ W.rec=e.target.checked; saveW(); wbChart(); };
  const mk=op=>()=>{ if(W.items.length<2) return; const a=W.items[0].key,b=W.items[1].key; W.items=[{key:'calc',calc:{a,b,op},tf:'lvl',n:12,axis:'L',type:'line'}].concat(W.items.slice(0)); saveW(); wbRender(); };
  $('wbCalc').onclick=mk('-'); $('wbRatio').onclick=mk('/');
  $('wbCsv').onclick=()=>{ const cols=W.items.map(resolve).filter(Boolean); if(cols.length) U.dl('gem-series.csv',EC.csv(cols)); };
  $('wbPng').onclick=()=>{ if(window.Plotly) Plotly.downloadImage('wbPlot',{format:'png',filename:'gem-chart',width:1400,height:700}); };
  $('wbSave').onclick=()=>{ const n=$('wbWsN').value.trim(); if(!n) return; const ws=LS.get('econ.ws',{}); ws[n]={items:W.items,yrs:W.yrs}; LS.set('econ.ws',ws); paintWs(); };
  $('wbLoad').onchange=e=>{ const ws=LS.get('econ.ws',{}); const w=ws[e.target.value]; if(w){ W.items=w.items; W.yrs=w.yrs; saveW(); $('wbYrs').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(W.yrs))); wbRender(); } };
  $('wbClr').onclick=()=>{ W.items=[]; saveW(); wbRender(); };
}
EC.register({id:'ecow',code:'ECOW',label:'Workbench',title:'Chart and compare any series',html:wbHtml,wire:wbWire,render:wbRender});

/* ---- charting library ---- */
const CM=[['scatter','Scatter + regression'],['corr','Correlation matrix'],['dist','Distribution'],['season','Seasonality'],['roll','Rolling correlation'],['ts','Normalized overlay']];
function chrtHtml(){
  return `<div class="ecgal"><b>Ready-made charts</b> <span class="gy">(click to load into the workbench and the analysis below)</span><div class="ecgrid" id="chGal">${PRESETS.map((p,i)=>`<button data-i="${i}">${esc(p[0])}</button>`).join('')}</div></div>`+pickerHtml('ch')+
  `<div class="ecctl">${U.seg('chMode',CM,W.cmode)}<span class="gy">X</span><select id="chX"></select><span class="gy">Y</span><select id="chY"></select><label><input type="checkbox" id="chChg"> use changes (avoids false correlation between trending series)</label><select id="chWin"><option value="36">rolling 36 mo</option><option value="12">rolling 12 mo</option><option value="60">rolling 60 mo</option></select></div>
  <div class="mcdetail"><div class="ecplot" id="chPlot"></div><div class="ecstats" id="chStats"></div></div>`;
}
function chrtWire(){
  wirePicker('ch',()=>chrtRender());
  $('chGal').querySelectorAll('button').forEach(b=>b.onclick=()=>{ loadPreset(+b.dataset.i); chrtRender(); });
  U.wireSeg('chMode',v=>{ W.cmode=v; saveW(); chrtChart(); });
  $('chX').onchange=e=>{ W.x=+e.target.value; saveW(); chrtChart(); }; $('chY').onchange=e=>{ W.y=+e.target.value; saveW(); chrtChart(); };
  $('chChg').onchange=e=>{ W.chg=e.target.checked; saveW(); chrtChart(); };
}
function chrtRender(){
  paintItems('ch',(light)=>{ if(!light) chrtRender(); else chrtChart(); });
  const o=W.items.map((it,i)=>[i,(it.calc?'calc':(EC.get(it.key)||{name:it.key}).name).slice(0,50)]);
  if(W.x>=o.length) W.x=0; if(W.y>=o.length) W.y=Math.min(1,o.length-1);
  $('chX').innerHTML=U.opts(o,W.x); $('chY').innerHTML=U.opts(o,W.y); $('chChg').checked=!!W.chg; chrtChart();
}
function mseries(){ /* monthly aligned transformed series in range */
  const ser=W.items.map(resolve); const ok=ser.map(s=>s?EC.monthly(s):null); const r=range(ser.filter(Boolean));
  const A=EC.alignMonthly(ok); let i0=0; if(r.from){ const fk=r.from.slice(0,7); while(i0<A.keys.length&&A.keys[i0]<fk) i0++; }
  return {keys:A.keys.slice(i0),cols:A.cols.map(c=>c.slice(i0)),ser};
}
const dchg=c=>c.map((v,i)=>(i>0&&v!=null&&c[i-1]!=null)?v-c[i-1]:null);
function chrtChart(){
  const M=mseries(), n=W.items.length, plot='chPlot';
  if(!n||!M.keys.length){ U.purge(plot); $(plot).innerHTML='<div class="ecempty">Choose a ready-made chart or search for series above.</div>'; $('chStats').innerHTML=''; return; }
  const nm=i=>(M.ser[i]?M.ser[i].name:'series '+(i+1)); let tr=[],lay=EC.layout(),stats='';
  const cols=M.cols.map(c=>W.chg&&W.cmode!=='ts'&&W.cmode!=='dist'&&W.cmode!=='season'?dchg(c):c);
  if(W.cmode==='scatter'){
    if(n<2){ $(plot).innerHTML='<div class="ecempty">Scatter needs two series.</div>'; return; }
    const x=cols[W.x],y=cols[W.y],fit=EC.ols(x,y); const ks=M.keys.filter((_,i)=>x[i]!=null&&y[i]!=null);
    tr=[{x:fit?fit.x:[],y:fit?fit.y:[],text:ks,mode:'markers',type:'scatter',marker:{size:5,color:ks.map(k=>+k.slice(0,4)),colorscale:'YlOrRd',showscale:true,colorbar:{title:'year',thickness:8}},hovertemplate:'%{text}<br>x %{x:.3f}<br>y %{y:.3f}<extra></extra>'}];
    if(fit){ const xs=[Math.min(...fit.x),Math.max(...fit.x)]; tr.push({x:xs,y:xs.map(v=>fit.ic+fit.slope*v),mode:'lines',line:{color:'#33dd66',width:2},name:'fit',hoverinfo:'skip'}); stats=`<div><b>Regression</b><span>y = ${fit.ic.toFixed(3)} + ${fit.slope.toFixed(3)}·x · R² ${fit.r2.toFixed(3)} · r ${Math.sign(fit.slope)*Math.sqrt(fit.r2)>=0?'':'-'}${Math.sqrt(fit.r2).toFixed(2)} · n ${fit.n} months</span></div>`; }
    lay=EC.layout({hovermode:'closest',dragmode:'zoom',xaxis:{title:nm(W.x)+(W.chg?' (monthly change)':'')},yaxis:{title:nm(W.y)+(W.chg?' (monthly change)':'')},showlegend:false});
  } else if(W.cmode==='corr'){
    if(n<2){ $(plot).innerHTML='<div class="ecempty">Correlation matrix needs two or more series.</div>'; return; }
    const z=cols.map(a=>cols.map(b=>EC.corr(a,b))), lab=cols.map((_,i)=>nm(i).slice(0,32));
    tr=[{type:'heatmap',z,x:lab,y:lab,zmin:-1,zmax:1,colorscale:[[0,'#ff5544'],[.5,'#0a0a0a'],[1,'#33dd66']],text:z.map(r=>r.map(v=>isFinite(v)?v.toFixed(2):'')),texttemplate:'%{text}',hovertemplate:'%{x}<br>%{y}<br>r = %{z:.2f}<extra></extra>'}];
    lay=EC.layout({hovermode:'closest',dragmode:'zoom',margin:{l:200,r:20,t:10,b:150},yaxis:{autorange:'reversed'}});
  } else if(W.cmode==='dist'){
    const s=M.ser[W.x]; if(!s){ return; } const r=range(M.ser.filter(Boolean)), c=EC.slice(s,r.from,r.to), last=c.v[c.v.length-1];
    tr=[{x:c.v,type:'histogram',nbinsx:40,marker:{color:EC.accent()+'aa'},name:'history'}];
    lay=EC.layout({hovermode:'closest',dragmode:'zoom',shapes:[{type:'line',x0:last,x1:last,y0:0,y1:1,yref:'paper',line:{color:'#33dd66',width:2}}],xaxis:{title:nm(W.x)},yaxis:{title:'count'},showlegend:false,annotations:[{x:last,y:1,yref:'paper',text:'now '+EC.fmt(last,s.unit),showarrow:false,font:{color:'#33dd66'},yanchor:'bottom'}]});
    stats=`<div><b>Distribution</b><span>now ${EC.fmt(last,s.unit)} is at the ${Math.round(EC.pct(c.v,last)*100)}th percentile · median ${EC.fmt(EC.quantile(c.v,.5),s.unit)} · 10th ${EC.fmt(EC.quantile(c.v,.1),s.unit)} · 90th ${EC.fmt(EC.quantile(c.v,.9),s.unit)} · n ${c.v.length}</span></div>`;
  } else if(W.cmode==='season'){
    const c=W.items[W.x]&&M.cols[W.x]; if(!c) return; const ch=W.items[W.x].tf==='lvl'?dchg(c):c; const by=Array.from({length:12},()=>[]);
    M.keys.forEach((k,i)=>{ if(ch[i]!=null) by[+k.slice(5,7)-1].push(ch[i]); }); const mn=by.map(a=>EC.mean(a)), sdv=by.map(a=>EC.sd(a)), mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    tr=[{x:mo,y:mn,type:'bar',marker:{color:mn.map(v=>v>=0?'#33dd66':'#ff5544')},error_y:{type:'data',array:sdv.map(v=>v/Math.sqrt(Math.max(1,by[0].length))),color:'#8a6a2a'},name:'average'}];
    lay=EC.layout({hovermode:'closest',dragmode:'zoom',yaxis:{title:'average '+(W.items[W.x].tf==='lvl'?'monthly change':'value')},showlegend:false}); stats=`<div><b>Seasonality</b><span>${esc(nm(W.x))}: average month-over-month move by calendar month, error bars = standard error. Series with seasonal adjustment will look flat.</span></div>`;
  } else if(W.cmode==='roll'){
    if(n<2){ $(plot).innerHTML='<div class="ecempty">Rolling correlation needs two series.</div>'; return; }
    const w=+$('chWin').value, x=cols[W.x], y=cols[W.y], d=[],v=[]; for(let i=w;i<x.length;i++){ const c=EC.corr(x.slice(i-w,i),y.slice(i-w,i)); if(isFinite(c)){ d.push(M.keys[i]+'-01'); v.push(c); } }
    tr=[{x:d,y:v,type:'scatter',mode:'lines',line:{color:EC.accent(),width:1.6},name:'rolling r'}]; lay=EC.layout({yaxis:{range:[-1,1],title:'correlation'},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:0,y1:0,line:{color:'#4a3410'}}]});
    stats=`<div><b>Rolling ${w}-month correlation</b><span>${esc(nm(W.x))} vs ${esc(nm(W.y))}${W.chg?' (changes)':''}; latest ${v.length?v[v.length-1].toFixed(2):'–'}</span></div>`;
  } else { /* normalized overlay (z-score over window) */
    tr=cols.map((c,i)=>{ const f=c.filter(x=>x!=null), m=EC.mean(f), s=EC.sd(f); return {x:M.keys.map(k=>k+'-01'),y:c.map(v=>v==null?null:(v-m)/s),type:'scatter',mode:'lines',name:nm(i),connectgaps:true,line:{color:U.col(i),width:1.5}}; });
    lay=EC.layout({yaxis:{title:'z-score over window'},showlegend:true}); stats=`<div><b>Normalized overlay</b><span>Every series scaled to its own mean and spread so very different units can share one axis.</span></div>`;
  }
  U.plot(plot,tr,lay); $('chStats').innerHTML=stats;
}
EC.register({id:'chrt',code:'CHRT',label:'Charting library',title:'Ready-made charts and analysis tools',html:chrtHtml,wire:chrtWire,render:chrtRender});

/* ================= WORLD STATS (WECO) ================= */
const WS=Object.assign({c:'USA',peers:['USA','CHN','DEU','JPN','IND'],ind:'NY.GDP.MKTP.KD.ZG'},LS.get('econ.ws2',{}));
const saveWS=()=>LS.set('econ.ws2',WS); EC.WS=WS;
const IMF_OF={'NY.GDP.MKTP.KD.ZG':['NGDP_RPCH',1],'FP.CPI.TOTL.ZG':['PCPIPCH',1],'SL.UEM.TOTL.ZS':['LUR',1],'BN.CAB.XOKA.GD.ZS':['BCA_NGDPD',1],'GC.DOD.TOTL.GD.ZS':['GGXWDG_NGDP',1],'NY.GDP.MKTP.CD':['NGDPD',1e9],'NY.GDP.PCAP.CD':['NGDPDPC',1],'NY.GDP.PCAP.PP.CD':['PPPPC',1],'GC.REV.XGRT.GD.ZS':['GGR_NGDP',1],'GC.XPN.TOTL.GD.ZS':['GGX_NGDP',1],'NE.GDI.TOTL.ZS':['NID_NGDP',1],'NY.GNS.ICTR.ZS':['NGSD_NGDP',1],'SP.POP.TOTL':['LP',1e6]};
const CC2={USA:'US',JPN:'JP',DEU:'DE',GBR:'GB',FRA:'FR',ITA:'IT',CAN:'CA',AUS:'AU',KOR:'KR',MEX:'MX',BRA:'BR',IND:'IN',CHN:'CN',RUS:'RU',TUR:'TR',ZAF:'ZA',ESP:'ES',NLD:'NL',CHE:'CH',SWE:'SE',NOR:'NO',DNK:'DK',POL:'PL',IDN:'ID',NZL:'NZ',CHL:'CL',COL:'CO',ISR:'IL',CZE:'CZ',HUN:'HU',SAU:'SA',BEL:'BE',AUT:'AT',PRT:'PT',FIN:'FI',IRL:'IE',GRC:'GR'};
EC.CC2=CC2;
const monthlyIds=cc=>[['Inflation (YoY)','CPALTT01'+cc+'M659N','%'],['Unemployment','LRHUTTTT'+cc+'M156S','%'],['10Y yield','IRLTLT01'+cc+'M156N','%'],['3M rate','IR3TIB01'+cc+'M156N','%'],['Short / policy-type rate','IRSTCI01'+cc+'M156N','%'],['Consumer confidence','CSCICP03'+cc+'M665S','']];
function fredAny(id){ return EC.fred(id)||EC.fred(id.replace(/M156S$/,'M156N')); }
function wsHtml(){
  return `<div class="ecctl"><span class="gy">Country</span><input id="wsFind" placeholder="find…" style="width:110px"><select id="wsC" style="min-width:210px"></select><span class="gy">Compare with</span><span id="wsPeers"></span><select id="wsAdd"></select></div>
  <div id="wsHead" class="ecstats"></div><div class="mcdetail" id="wsDetail" style="display:none"><h2><span id="wsDT"></span><span class="sp"></span><button id="wsDX">✕</button></h2><div class="ecplot" id="wsPlot" style="height:300px"></div></div>
  <div class="ectabs"><div class="ectw" id="wsTab"></div><div id="wsHF"></div></div>`;
}
function cOpts(filter){ const cs=EC.countries(); let k=Object.keys(cs).sort((a,b)=>cs[a].n.localeCompare(cs[b].n)); if(filter) k=k.filter(x=>cs[x].n.toLowerCase().includes(filter.toLowerCase())); return k.map(x=>[x,cs[x].n]); }
function wsWire(){
  $('wsFind').addEventListener('keydown',e=>e.stopPropagation());
  $('wsFind').oninput=e=>{ $('wsC').innerHTML=U.opts(cOpts(e.target.value),WS.c); const o=$('wsC').options; if(o.length&&e.target.value){ WS.c=o[0].value; saveWS(); wsRender(true); } };
  $('wsC').onchange=e=>{ WS.c=e.target.value; saveWS(); wsRender(true); };
  $('wsAdd').onchange=e=>{ const v=e.target.value; if(v&&!WS.peers.includes(v)){ WS.peers.push(v); if(WS.peers.length>8) WS.peers.shift(); saveWS(); wsRender(true); } };
  $('wsDX').onclick=()=>{ WS.ind=''; saveWS(); wsRender(true); };
}
EC.openCountry=function(i3){ WS.c=i3; saveWS(); setView('weco'); const p=document.querySelector('[data-tab="econ"]'); if(window.showTab) window.showTab('econ'); };
function wsRender(light){
  const cs=EC.countries(); if(!Object.keys(cs).length){ $('wsHead').innerHTML=U.none('No World Bank data yet.'); $('wsTab').innerHTML=''; return; }
  if(!light||!$('wsC').options.length) $('wsC').innerHTML=U.opts(cOpts(''),WS.c);
  $('wsC').value=WS.c; $('wsAdd').innerHTML='<option value="">+ add</option>'+U.opts(cOpts(''),'');
  $('wsPeers').innerHTML=WS.peers.map(p=>`<span class="chip" data-p="${p}">${esc(EC.cname(p))} ✕</span>`).join('');
  $('wsPeers').querySelectorAll('.chip').forEach(c=>c.onclick=()=>{ WS.peers=WS.peers.filter(x=>x!==c.dataset.p); saveWS(); wsRender(true); });
  const c=cs[WS.c]||{n:EC.cname(WS.c),r:'',i:'',c:''}, pop=EC.wb('SP.POP.TOTL',WS.c), gdp=EC.wb('NY.GDP.MKTP.CD',WS.c), pc=EC.wb('NY.GDP.PCAP.CD',WS.c);
  const L=s=>s?s.v[s.v.length-1]:null;
  $('wsHead').innerHTML=`<div><b style="font-size:16px;color:var(--flip)">${esc(c.n)}</b><span>${esc(c.r)} · ${esc(c.i)} · capital ${esc(c.c)}</span></div><div><b>Population</b><span>${EC.fmt(L(pop),'#')} (${pop?pop.y[pop.y.length-1]:'–'})</span></div><div><b>GDP</b><span>${EC.fmt(L(gdp),'$')} (${gdp?gdp.y[gdp.y.length-1]:'–'})</span></div><div><b>GDP per person</b><span>${EC.fmt(L(pc),'$')}</span></div>`;
  /* indicator table */
  const inds=EC.wbInd(), codes=Object.keys(inds); const fc=EC.imfFirstFc(); const rows=[];
  codes.forEach(code=>{ const s=EC.wb(code,WS.c); if(!s) return; const n=s.v.length, last=s.v[n-1], ly=s.y[n-1], all=EC.wbAll(code); const vals=Object.keys(all).filter(k=>all[k].y>=ly-3).map(k=>all[k].v); const sorted=vals.slice().sort((a,b)=>b-a);
    const rank=sorted.findIndex(v=>v<=last)+1; const pct=EC.pct(vals,last); let prev=null; for(let i=n-2;i>=0;i--){ if(s.y[i]<ly){ prev=s.v[i]; break; } }
    const m=IMF_OF[code]; let f1=null,f2=null; if(m){ const im=EC.imf(m[0],WS.c); if(im){ const g=y=>{ const i=im.y.indexOf(y); return i>=0?im.v[i]*m[1]:null; }; f1=g(fc); f2=g(fc+1); } }
    rows.push({code,name:inds[code].n,u:inds[code].u,p:inds[code].p,last,ly,prev,rank,tot:vals.length,pct,f1,f2,fc}); });
  const pol=r=>r.p>0?1:r.p<0?-1:0;
  $('wsTab').innerHTML=`<table class="ect"><thead><tr><th>Indicator</th><th>Latest</th><th>Year</th><th>Prior</th><th>World rank</th><th>Percentile</th><th>IMF ${fc}</th><th>IMF ${fc+1}</th></tr></thead><tbody>`+rows.map(r=>{ const g=pol(r)*(r.pct-.5); const col=pol(r)?(g>0.15?'#33dd66':g<-0.15?'#ff5544':'#e6c27a'):'#e6c27a';
    return `<tr data-c="${r.code}" class="${WS.ind===r.code?'sel':''}"><td>${esc(r.name)}</td><td class="n">${EC.fmt(r.last,r.u,r.u==='%'?1:2)}</td><td>${r.ly}</td><td class="n">${r.prev==null?'–':EC.fmt(r.prev,r.u,r.u==='%'?1:2)}</td><td class="n">${r.rank}/${r.tot}</td><td><div class="pbar"><i style="width:${Math.round(r.pct*100)}%;background:${col}"></i></div></td><td class="n">${r.f1==null?'–':EC.fmt(r.f1,r.u,r.u==='%'?1:2)}</td><td class="n">${r.f2==null?'–':EC.fmt(r.f2,r.u,r.u==='%'?1:2)}</td></tr>`; }).join('')+'</tbody></table>';
  $('wsTab').querySelectorAll('tbody tr').forEach(tr=>tr.onclick=()=>{ WS.ind=tr.dataset.c; saveWS(); wsRender(true); });
  /* detail chart */
  const det=$('wsDetail'); const meta=inds[WS.ind];
  if(WS.ind&&meta){ det.style.display=''; $('wsDT').textContent=meta.n+' · '+c.n+' vs peers'; const ids=[WS.c].concat(WS.peers.filter(p=>p!==WS.c)); const im=IMF_OF[WS.ind];
    const tr=[]; ids.forEach((id,i)=>{ const s=EC.wb(WS.ind,id); if(s) tr.push({x:s.y,y:s.v,type:'scatter',mode:'lines',name:EC.cname(id),line:{color:U.col(i),width:id===WS.c?2.6:1.4}}); });
    if(im){ const s=EC.imf(im[0],WS.c); if(s){ const i0=s.y.indexOf(fc); if(i0>=0) tr.push({x:s.y.slice(i0),y:s.v.slice(i0).map(v=>v*im[1]),type:'scatter',mode:'lines',name:EC.cname(WS.c)+' IMF forecast',line:{color:U.col(0),width:2,dash:'dot'}}); } }
    U.plot('wsPlot',tr,EC.layout({hovermode:'x unified',xaxis:{type:'linear'},showlegend:true,margin:{l:60,r:20,t:10,b:30}}));
  } else det.style.display='none';
  /* monthly (FRED) */
  const cc=CC2[WS.c]; let hf='';
  if(cc){ hf='<h3 class="ech">Monthly data (FRED / OECD)</h3><table class="ect"><tbody>'+monthlyIds(cc).map(m=>{ const s=fredAny(m[1]); if(!s) return ''; const n=s.v.length; const ya=EC.at(s,EC.iso(EC.dms(s.d[n-1])/EC.DAY-365),20); return `<tr data-f="${esc(m[1])}"><td>${m[0]}</td><td class="n">${EC.fmt(s.v[n-1],m[2])}</td><td>${s.d[n-1].slice(0,7)}</td><td class="n gy">${ya==null?'':'yr ago '+EC.fmt(ya,m[2])}</td></tr>`; }).join('')+'</tbody></table><div class="ecmini">Click a row to chart it in the workbench.</div>'; }
  $('wsHF').innerHTML=hf;
  $('wsHF').querySelectorAll('tr[data-f]').forEach(tr=>tr.onclick=()=>{ W.items=[{key:'F:'+tr.dataset.f,tf:'lvl',n:12,axis:'L',type:'line'}]; saveW(); setView('ecow'); });
}
EC.register({id:'weco',code:'WECO',label:'World stats',title:'Country dashboards from the World Bank and IMF',html:wsHtml,wire:wsWire,render:()=>wsRender(false),reset:()=>{ }});

/* ================= GLOBAL ECONOMIC MATRIX (GMX) ================= */
const MX=Object.assign({set:'ovw',rows:'top40',sort:'',dir:-1},LS.get('econ.mx',{}));
const saveMX=()=>LS.set('econ.mx',MX); EC.MX=MX;
const wbC=(code,lab,u,p,mult)=>({id:'w'+code,label:lab,u,p,fn:i=>{ const s=EC.wb(code,i); if(!s) return null; return {v:s.v[s.v.length-1]*(mult||1),y:s.y[s.y.length-1]}; }});
const imfC=(code,lab,u,p,off,mult)=>({id:'i'+code+off,label:lab,u,p,fn:i=>{ const s=EC.imf(code,i); if(!s) return null; const y=EC.imfFirstFc()+off, k=s.y.indexOf(y); return k<0?null:{v:s.v[k]*(mult||1),y}; }});
const frC=(pat,lab,u,p)=>({id:'f'+pat,label:lab,u,p,fn:i=>{ const cc=CC2[i]; if(!cc) return null; const s=fredAny(pat.replace('{c}',cc)); if(!s) return null; return {v:s.v[s.v.length-1],y:s.d[s.d.length-1].slice(0,7)}; }});
function colSets(){ return {
 ovw:['Overview',[wbC('NY.GDP.MKTP.CD','GDP','$',0),wbC('NY.GDP.PCAP.CD','GDP / person','$',1),wbC('NY.GDP.MKTP.KD.ZG','Real growth','%',1),wbC('FP.CPI.TOTL.ZG','Inflation','%',-1),wbC('SL.UEM.TOTL.ZS','Unemployment','%',-1),wbC('BN.CAB.XOKA.GD.ZS','Current acct % GDP','%',1),wbC('GC.DOD.TOTL.GD.ZS','Gov debt % GDP','%',-1),wbC('SP.POP.TOTL','Population','#',0)]],
 fc:['IMF forecasts',[imfC('NGDP_RPCH','Growth '+EC.imfFirstFc(),'%',1,0),imfC('NGDP_RPCH','Growth '+(EC.imfFirstFc()+1),'%',1,1),imfC('PCPIPCH','Inflation '+EC.imfFirstFc(),'%',-1,0),imfC('PCPIPCH','Inflation '+(EC.imfFirstFc()+1),'%',-1,1),imfC('LUR','Unemployment '+(EC.imfFirstFc()+1),'%',-1,1),imfC('BCA_NGDPD','Current acct '+(EC.imfFirstFc()+1),'%',1,1),imfC('GGXWDG_NGDP','Gov debt '+(EC.imfFirstFc()+1),'%',-1,1),imfC('GGXCNL_NGDP','Fiscal balance '+(EC.imfFirstFc()+1),'%',1,1)]],
 mo:['Monthly (FRED)',[frC('CPALTT01{c}M659N','CPI YoY','%',-1),frC('LRHUTTTT{c}M156S','Unemployment','%',-1),frC('IRLTLT01{c}M156N','10Y yield','%',0),frC('IR3TIB01{c}M156N','3M rate','%',0),frC('IRSTCI01{c}M156N','Policy-type rate','%',0),{id:'real',label:'Real short rate (3M - CPI)','u':'%',p:1,fn:i=>{ const cc=CC2[i]; if(!cc) return null; const r=fredAny('IR3TIB01'+cc+'M156N'), c=fredAny('CPALTT01'+cc+'M659N'); if(!r||!c) return null; return {v:r.v[r.v.length-1]-c.v[c.v.length-1],y:r.d[r.d.length-1].slice(0,7)}; }},{id:'slope',label:'Curve slope (10Y - 3M)','u':'%',p:1,fn:i=>{ const cc=CC2[i]; if(!cc) return null; const r=fredAny('IR3TIB01'+cc+'M156N'), c=fredAny('IRLTLT01'+cc+'M156N'); if(!r||!c) return null; return {v:c.v[c.v.length-1]-r.v[r.v.length-1],y:c.d[c.d.length-1].slice(0,7)}; }},frC('CSCICP03{c}M665S','Consumer confidence','',1)]],
 ext:['External and fiscal',[wbC('NE.TRD.GNFS.ZS','Trade % GDP','%',0),wbC('NE.EXP.GNFS.ZS','Exports % GDP','%',0),wbC('BN.CAB.XOKA.GD.ZS','Current acct % GDP','%',1),wbC('FI.RES.TOTL.CD','Reserves','$',1),wbC('BX.KLT.DINV.WD.GD.ZS','FDI inflow % GDP','%',1),wbC('DT.DOD.DECT.GN.ZS','External debt % GNI','%',-1),wbC('GC.BAL.CASH.GD.ZS','Gov balance % GDP','%',1),wbC('GC.REV.XGRT.GD.ZS','Gov revenue % GDP','%',0),wbC('FR.INR.RINR','Real interest rate','%',0)]]
}; }
function mxHtml(){ return `<div class="ecctl">${U.seg('mxSet',[['ovw','Overview'],['fc','IMF forecasts'],['mo','Monthly (FRED)'],['ext','External & fiscal']],MX.set)}<span class="gy">Countries</span><select id="mxRows"><option value="top25">Top 25 by GDP</option><option value="top40">Top 40 by GDP</option><option value="top80">Top 80 by GDP</option><option value="g20">G20</option><option value="all">All</option><option value="monthly">With monthly data</option></select>
  <span class="gy">Region</span><select id="mxReg"></select><input id="mxQ" placeholder="filter" style="width:90px"></div><div id="mxT" class="mxwrap"></div>${U.note('Colors rank each country against the others shown: green = better, red = worse (for indicators where that is clear); neutral indicators are shaded amber by size. Click a header to sort, a country to open its dashboard. Growth, inflation and fiscal numbers are the latest values published (World Bank is annual with a lag; IMF columns are WEO estimates and forecasts).')}`; }
const G20=['USA','CHN','JPN','DEU','IND','GBR','FRA','ITA','BRA','CAN','RUS','KOR','AUS','MEX','IDN','TUR','SAU','ARG','ZAF'];
function mxWire(){ U.wireSeg('mxSet',v=>{ MX.set=v; MX.sort=''; saveMX(); mxRender(); }); $('mxRows').onchange=e=>{ MX.rows=e.target.value; saveMX(); mxRender(); }; $('mxReg').onchange=e=>{ MX.reg=e.target.value; saveMX(); mxRender(); }; $('mxQ').addEventListener('keydown',e=>e.stopPropagation()); $('mxQ').oninput=e=>{ MX.q=e.target.value; mxRender(); }; }
function mxRender(){
  const cs=EC.countries(); if(!Object.keys(cs).length){ $('mxT').innerHTML=U.none(); return; }
  const regs=['All regions'].concat([...new Set(Object.values(cs).map(c=>c.r))].sort()); $('mxReg').innerHTML=U.opts(regs,MX.reg||'All regions'); $('mxRows').value=MX.rows; $('mxQ').value=MX.q||'';
  const gdp=EC.wbAll('NY.GDP.MKTP.CD'); let ids=Object.keys(cs);
  if(MX.rows==='g20') ids=ids.filter(i=>G20.includes(i)); else if(MX.rows==='monthly') ids=ids.filter(i=>CC2[i]);
  ids=ids.filter(i=>(!MX.reg||MX.reg==='All regions'||cs[i].r===MX.reg)&&(!MX.q||cs[i].n.toLowerCase().includes(MX.q.toLowerCase())));
  if(/^top/.test(MX.rows)){ const k=+MX.rows.slice(3); ids=ids.filter(i=>gdp[i]).sort((a,b)=>gdp[b].v-gdp[a].v).slice(0,k); }
  const set=colSets()[MX.set], cols=set[1]; const cells={}; ids.forEach(i=>{ cells[i]=cols.map(c=>c.fn(i)); });
  const rank=cols.map((c,j)=>{ const vals=ids.map(i=>cells[i][j]&&cells[i][j].v).filter(v=>v!=null&&isFinite(v)); return v=>EC.pct(vals,v); });
  const sc={}; ids.forEach(i=>{ let s=0,n=0; cols.forEach((c,j)=>{ if(c.p===0) return; const x=cells[i][j]; if(!x||x.v==null||!isFinite(x.v)) return; const q=rank[j](x.v); s+=c.p>0?q:1-q; n++; }); sc[i]=n>=2?s/n*100:null; });
  const scv=ids.map(i=>sc[i]).filter(x=>x!=null); cols.push({id:'score',label:'Macro score (0-100)',u:'',p:1}); rank.push(v=>EC.pct(scv,v)); ids.forEach(i=>cells[i].push(sc[i]==null?null:{v:sc[i],y:'average percentile across the green/red columns; higher = better on balance'}));
  EC.mxLast={set:MX.set,rows:ids.filter(i=>sc[i]!=null).sort((a,b)=>sc[b]-sc[a]).map(i=>({i,s:sc[i]}))};
  let order=ids.slice(); const sj=cols.findIndex(c=>c.id===MX.sort);
  if(sj>=0) order.sort((a,b)=>{ const x=cells[a][sj]?cells[a][sj].v:-Infinity*MX.dir, y=cells[b][sj]?cells[b][sj].v:-Infinity*MX.dir; return (y-x)*(-MX.dir); }); else order.sort((a,b)=>(gdp[b]?gdp[b].v:0)-(gdp[a]?gdp[a].v:0));
  const colr=(p,pct)=>{ if(pct==null||!isFinite(pct)) return ''; if(p===0){ return `background:rgba(255,159,26,${(0.06+pct*0.28).toFixed(2)})`; } const g=p>0?pct:1-pct; return g>.5?`background:rgba(51,221,102,${((g-.5)*.7).toFixed(2)})`:`background:rgba(255,85,68,${((.5-g)*.7).toFixed(2)})`; };
  $('mxT').innerHTML=`<table class="ect mx"><thead><tr><th>Country</th>${cols.map(c=>`<th data-c="${c.id}" class="${MX.sort===c.id?'srt':''}">${esc(c.label)}${MX.sort===c.id?(MX.dir<0?' ▼':' ▲'):''}</th>`).join('')}</tr></thead><tbody>`+order.map(i=>`<tr data-i="${i}"><td class="cn">${esc(cs[i].n)}</td>${cols.map((c,j)=>{ const x=cells[i][j]; if(!x||x.v==null) return '<td class="n gy">–</td>'; return `<td class="n" style="${colr(c.p,rank[j](x.v))}" title="${esc(String(x.y))}">${EC.fmt(x.v,c.u,c.u==='%'?1:2)}</td>`; }).join('')}</tr>`).join('')+'</tbody></table>';
  $('mxT').querySelectorAll('th[data-c]').forEach(th=>th.onclick=()=>{ if(MX.sort===th.dataset.c) MX.dir=-MX.dir; else { MX.sort=th.dataset.c; MX.dir=-1; } saveMX(); mxRender(); });
  $('mxT').querySelectorAll('tbody tr').forEach(tr=>tr.onclick=()=>EC.openCountry(tr.dataset.i));
}
EC.register({id:'gmx',code:'GMX',label:'Global matrix',title:'Heat-mapped country comparison table',html:mxHtml,wire:mxWire,render:mxRender});

/* ================= MAP (GEO) ================= */
const GM=Object.assign({src:'wb',ind:'NY.GDP.MKTP.KD.ZG',year:0,proj:'natural earth',rep:'USA',flow:'X'},LS.get('econ.geo',{}));
const saveGM=()=>LS.set('econ.geo',GM); EC.GM=GM; let geoTimer=null;
function geoHtml(){ return `<div class="ecctl"><span class="gy">Show</span><select id="gmSrc"><option value="wb">World Bank indicator</option><option value="imf">IMF WEO indicator (with forecasts)</option><option value="trade">Trade partners of a country</option></select><select id="gmInd" style="max-width:280px"></select><select id="gmRep"></select><select id="gmFlow"><option value="X">exports to</option><option value="M">imports from</option></select>
  <span class="gy">Year</span><select id="gmYear"></select><button id="gmPlay">▶ Play</button><span class="gy">Projection</span><select id="gmProj">${U.opts(['natural earth','equirectangular','orthographic','robinson','mercator','kavrayskiy7'],GM.proj)}</select></div><div class="mcdetail"><div class="ecplot" id="gmPlot" style="height:520px"></div></div>${U.note('Click a country to open its dashboard. The map shapes load from the Plotly CDN, so it needs an internet connection. Colors are clipped to the 2nd to 98th percentile so outliers do not wash everything out; forecast years are shown in italics in the year list.')}`; }
function geoWire(){ $('gmSrc').onchange=e=>{ GM.src=e.target.value; GM.ind=''; GM.year=0; saveGM(); geoRender(); }; $('gmInd').onchange=e=>{ GM.ind=e.target.value; GM.year=0; saveGM(); geoRender(); }; $('gmYear').onchange=e=>{ GM.year=+e.target.value; saveGM(); geoDraw(); }; $('gmProj').onchange=e=>{ GM.proj=e.target.value; saveGM(); geoDraw(); }; $('gmRep').onchange=e=>{ GM.rep=e.target.value; GM.year=0; saveGM(); geoRender(); }; $('gmFlow').onchange=e=>{ GM.flow=e.target.value; saveGM(); geoRender(); };
  $('gmPlay').onclick=()=>{ if(geoTimer){ clearInterval(geoTimer); geoTimer=null; $('gmPlay').textContent='▶ Play'; return; } $('gmPlay').textContent='■ Stop'; geoTimer=setInterval(()=>{ const o=[...$('gmYear').options]; let i=o.findIndex(x=>+x.value===GM.year); i=i<0||i>=o.length-1?Math.max(0,o.length-22):i+1; GM.year=+o[i].value; $('gmYear').value=GM.year; geoDraw(); },700); }; }
function geoValues(){ /* -> {vals:{ISO:v}, label, unit, years:[...]} */
  if(GM.src==='trade'){ const T=EC.data.trade().data||{}; const ys=[...new Set(Object.keys(T).filter(k=>k.startsWith(GM.rep+'|')&&k.endsWith('|'+GM.flow)).map(k=>+k.split('|')[1]))].sort(); if(!ys.length) return {vals:{},years:[],label:'',unit:'$'}; if(!GM.year||!ys.includes(GM.year)) GM.year=ys[ys.length-1]; const t=T[GM.rep+'|'+GM.year+'|'+GM.flow]; const vals={}; if(t) for(const k in t.p){ if(k!=='WLD'&&!/^c\d/.test(k)) vals[k]=t.p[k]*1e6; } return {vals,years:ys,label:EC.cname(GM.rep)+(GM.flow==='X'?' exports to ':' imports from ')+'each country, '+GM.year,unit:'$',log:true}; }
  const isW=GM.src==='wb', metaAll=isW?EC.wbInd():EC.imfInd(), D=(isW?EC.data.wb():EC.data.imf()).data||{}; if(!GM.ind||!metaAll[GM.ind]) GM.ind=Object.keys(metaAll)[0]; const d=D[GM.ind]||{}; const meta=metaAll[GM.ind]||{n:GM.ind,u:''};
  let y0=1e9,y1=-1e9; Object.values(d).forEach(a=>{ y0=Math.min(y0,a[0]); y1=Math.max(y1,a[0]+a[1].length-1); }); const years=[]; for(let y=Math.max(y0,1980);y<=y1;y++) years.push(y);
  if(!GM.year||GM.year<y0||GM.year>y1){ GM.year=isW?(()=>{ const all=EC.wbAll(GM.ind); const c={}; Object.values(all).forEach(v=>c[v.y]=(c[v.y]||0)+1); const ys=Object.keys(c).map(Number).sort((a,b)=>b-a); return ys.find(y=>c[y]>=40)||ys[0]; })():EC.imfFirstFc(); }
  const vals={}; for(const k in d){ const a=d[k],i=GM.year-a[0]; if(i>=0&&i<a[1].length&&a[1][i]!=null&&(isW?!!EC.countries()[k]:/^[A-Z]{3}$/.test(k)&&!/^(WEO|ADV|OEM|EUQ|EU|EME|EMD|LIC|MEQ|MAE|SSQ|WHQ|APQ|CCQ|EDE|LAC|OAE|NMQ|CIS)/.test(k))) vals[k]=a[1][i]; }
  return {vals,years,label:meta.n+' · '+GM.year,unit:meta.u,fcYear:isW?9999:EC.imfFirstFc()};
}
function geoRender(){
  const wbI=EC.wbInd(), imI=EC.imfInd(); const src=GM.src; $('gmSrc').value=src; $('gmInd').style.display=src==='trade'?'none':''; $('gmRep').style.display=$('gmFlow').style.display=src==='trade'?'':'none';
  if(src!=='trade'){ const ind=src==='wb'?wbI:imI; if(!GM.ind||!ind[GM.ind]) GM.ind=Object.keys(ind)[0]; $('gmInd').innerHTML=U.opts(Object.keys(ind).map(k=>[k,ind[k].n]),GM.ind); }
  else { const reps=Object.keys(EC.data.trade().reporters||{}); $('gmRep').innerHTML=U.opts(reps.map(r=>[r,EC.cname(r)]),GM.rep); $('gmFlow').value=GM.flow; }
  if(!Object.keys(EC.countries()).length&&src==='wb'){ U.purge('gmPlot'); $('gmPlot').innerHTML=U.none(); return; }
  geoDraw(true);
}
function geoDraw(rebuildYears){
  const G=geoValues(); const ids=Object.keys(G.vals); if(rebuildYears||!$('gmYear').options.length) $('gmYear').innerHTML=G.years.map(y=>`<option value="${y}">${y}${G.fcYear&&y>=G.fcYear?' (forecast)':''}</option>`).join(''); $('gmYear').value=GM.year;
  if(!ids.length){ U.purge('gmPlot'); $('gmPlot').innerHTML='<div class="ecempty">No values for this selection.</div>'; return; }
  let v=ids.map(k=>G.vals[k]); const raw=v.slice(); if(G.log) v=v.map(x=>x>0?Math.log10(x):null);
  const lo=EC.quantile(v,.02), hi=EC.quantile(v,.98), div=lo<0&&hi>0&&!G.log;
  const tt=raw.map((x,i)=>EC.cname(ids[i])+'<br>'+EC.fmt(x,G.unit,G.unit==='%'?2:2));
  const tr=[{type:'choropleth',locations:ids,locationmode:'ISO-3',z:v,text:tt,hovertemplate:'%{text}<extra></extra>',zmin:div?-Math.max(Math.abs(lo),Math.abs(hi)):lo,zmax:div?Math.max(Math.abs(lo),Math.abs(hi)):hi,zmid:div?0:undefined,
    colorscale:div?[[0,'#ff5544'],[.5,'#1a1a1a'],[1,'#33dd66']]:[[0,'#1a0f00'],[.35,'#7a4a08'],[.7,'#ff9f1a'],[1,'#ffe680']],marker:{line:{color:'#3a2a10',width:.4}},colorbar:{thickness:10,len:.6,title:G.log?'log10 US$':'',tickfont:{color:'#e6c27a'}}}];
  const lay={paper_bgcolor:'#050505',margin:{l:0,r:0,t:30,b:0},font:{color:EC.accent()},title:{text:G.label,font:{size:13,color:EC.accent()},x:.02},
    geo:{projection:{type:GM.proj},bgcolor:'#050505',showframe:false,showcoastlines:false,showland:true,landcolor:'#111',showocean:true,oceancolor:'#050505',showcountries:true,countrycolor:'#2a1d08',lakecolor:'#050505'}};
  U.plot('gmPlot',tr,lay,{scrollZoom:false});
  const el=$('gmPlot'); if(el&&el.on&&!el._gmc){ el._gmc=true; el.on('plotly_click',d=>{ const p=d.points&&d.points[0]; if(p&&p.location) EC.openCountry(p.location); }); }
}
EC.register({id:'geo',code:'GEO',label:'Map',title:'World map of any indicator, with year animation',html:geoHtml,wire:geoWire,render:geoRender});

/* ================= FORECASTS (ECFC) ================= */
const FC=Object.assign({ind:'NGDP_RPCH',c:'USA',peers:['CHN','DEU','JPN','IND','GBR']},LS.get('econ.fc',{}));
const saveFC=()=>LS.set('econ.fc',FC); EC.FC=FC;
function fcHtml(){ return `<div class="ecctl"><span class="gy">IMF indicator</span><select id="fcInd"></select><span class="gy">Country</span><select id="fcC" style="min-width:180px"></select></div>
  <div class="mcdetail"><div class="ecplot" id="fcPlot" style="height:300px"></div></div><div class="ecrow2"><div id="fcTab"></div><div id="fcTop"></div></div><h3 class="ech">United States: official and market forecasts</h3><div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="fcSep" style="height:280px"></div></div><div class="mcdetail"><div class="ecplot" id="fcNow" style="height:280px"></div></div></div><div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="fcInf" style="height:260px"></div></div><div class="mcdetail"><div class="ecplot" id="fcBe" style="height:260px"></div></div></div>
  ${U.note('Country forecasts are the IMF World Economic Outlook (free DataMapper API), refreshed weekly; "revision" compares with the previous WEO vintage the updater saved. US panels: FOMC median projections (Summary of Economic Projections, via FRED), the Atlanta Fed GDPNow estimate for the current quarter, the Cleveland Fed model of inflation expectations and market breakevens. Private-sector consensus forecasts (Bloomberg, Reuters polls) are paid data and are not included.')}`; }
function fcWire(){ $('fcInd').onchange=e=>{ FC.ind=e.target.value; saveFC(); fcRender(); }; $('fcC').onchange=e=>{ FC.c=e.target.value; saveFC(); fcRender(); }; }
function vintVal(ind,iso,yr){ const V=EC.data.imf().vint||{}; const ks=Object.keys(V).sort(); if(!ks.length) return null; const a=V[ks[ks.length-1]][ind]&&V[ks[ks.length-1]][ind][iso]; if(!a) return null; const i=yr-a[0]; return i>=0&&i<a[1].length?{v:a[1][i],date:ks[ks.length-1]}:null; }
function fcRender(){
  const ind=EC.imfInd(); if(!Object.keys(ind).length){ $('fcTab').innerHTML=U.none('No IMF data yet.'); }
  else { $('fcInd').innerHTML=U.opts(Object.keys(ind).map(k=>[k,ind[k].n]),FC.ind); const d=EC.data.imf().data[FC.ind]||{}; const cs=Object.keys(d).filter(k=>EC.countries()[k]).sort((a,b)=>EC.cname(a).localeCompare(EC.cname(b))); $('fcC').innerHTML=U.opts(cs.map(k=>[k,EC.cname(k)]),FC.c);
    const f0=EC.imfFirstFc(), tr=[]; const ids=[FC.c].concat(FC.peers.filter(p=>p!==FC.c)); const mult=ind[FC.ind].u==='$'&&FC.ind==='NGDPD'?1:1;
    ids.forEach((id,i)=>{ const s=EC.imf(FC.ind,id); if(!s) return; const k=s.y.findIndex(y=>y>=f0-1); const split=k<0?s.y.length:k; tr.push({x:s.y.slice(0,split+1),y:s.v.slice(0,split+1),type:'scatter',mode:'lines',name:EC.cname(id),line:{color:U.col(i),width:id===FC.c?2.6:1.3},legendgroup:id}); if(split<s.y.length) tr.push({x:s.y.slice(split),y:s.v.slice(split),type:'scatter',mode:'lines',name:EC.cname(id)+' fcst',line:{color:U.col(i),width:id===FC.c?2.6:1.3,dash:'dot'},legendgroup:id,showlegend:false}); });
    U.plot('fcPlot',tr,EC.layout({hovermode:'x unified',xaxis:{type:'linear'},shapes:[{type:'rect',xref:'x',yref:'paper',x0:f0-.5,x1:f0+8,y0:0,y1:1,fillcolor:'rgba(255,159,26,0.07)',line:{width:0},layer:'below'}],showlegend:true}));
    const s=EC.imf(FC.ind,FC.c); let tab=`<h3 class="ech">${esc(EC.cname(FC.c))}: ${esc(ind[FC.ind].n)}</h3><table class="ect"><thead><tr><th>Year</th><th>Value</th><th></th><th>vs previous WEO</th></tr></thead><tbody>`;
    if(s) for(let y=f0-2;y<=f0+5;y++){ const i=s.y.indexOf(y); if(i<0) continue; const pv=vintVal(FC.ind,FC.c,y); const rev=pv?s.v[i]-pv.v:null; tab+=`<tr><td>${y}</td><td class="n">${EC.fmt(s.v[i],ind[FC.ind].u,2)}</td><td class="gy">${y>=f0?'forecast':'estimate/actual'}</td><td class="n" style="color:${rev==null?'#8a6a2a':rev>0?'#33dd66':rev<0?'#ff5544':'#8a6a2a'}">${rev==null?'–':(rev>0?'+':'')+rev.toFixed(2)}</td></tr>`; }
    $('fcTab').innerHTML=tab+'</tbody></table>';
    /* league table for next year */
    const all=EC.imfAll(FC.ind,f0+1), gdp=EC.imfAll('NGDPD',f0+1); let ranked=Object.keys(all).filter(k=>EC.countries()[k]&&gdp[k]!=null).sort((a,b)=>gdp[b]-gdp[a]).slice(0,25); ranked.sort((a,b)=>all[b]-all[a]);
    $('fcTop').innerHTML=`<h3 class="ech">${f0+1} forecasts, 25 largest economies</h3><table class="ect"><tbody>`+ranked.map(k=>`<tr data-i="${k}"><td>${esc(EC.cname(k))}</td><td class="n">${EC.fmt(all[k],ind[FC.ind].u,2)}</td></tr>`).join('')+'</tbody></table>';
    $('fcTop').querySelectorAll('tr[data-i]').forEach(tr=>tr.onclick=()=>{ FC.c=tr.dataset.i; saveFC(); fcRender(); });
  }
  /* US official / market */
  const sep=(id,name,col)=>{ const s=EC.fred(id); return s?{x:s.d.map(d=>d.slice(0,4)),y:s.v,name,type:'scatter',mode:'lines+markers',line:{color:col,width:2},marker:{size:6}}:null; };
  const t1=[sep('GDPC1MD','GDP growth','#33dd66'),sep('UNRATEMD','Unemployment','#ff5544'),sep('PCECTPIMD','PCE inflation','#6aa0d8'),sep('FEDTARMD','Fed funds rate','#ff9f1a')].filter(Boolean);
  if(t1.length) U.plot('fcSep',t1,EC.layout({xaxis:{type:'category',title:'FOMC median projections (year-end, latest SEP)'},showlegend:true,hovermode:'x unified'})); else { U.purge('fcSep'); $('fcSep').innerHTML='<div class="ecempty">FOMC projections not downloaded yet.</div>'; }
  const gn=EC.fred('GDPNOW'), ga=EC.fred('A191RL1Q225SBEA'); if(gn){ const tr=[{x:gn.d.slice(-24),y:gn.v.slice(-24),type:'bar',name:'GDPNow estimate',marker:{color:'#ff9f1a'}}]; if(ga){ const a=EC.slice(ga,gn.d[Math.max(0,gn.d.length-24)]); tr.push({x:a.d,y:a.v,type:'scatter',mode:'markers',name:'First actual (current vintage)',marker:{color:'#33dd66',size:8,symbol:'diamond'}}); } U.plot('fcNow',tr,EC.layout({xaxis:{title:'Atlanta Fed GDPNow vs reported real GDP growth (annualized %)'},barmode:'group',showlegend:true})); } else { U.purge('fcNow'); $('fcNow').innerHTML='<div class="ecempty">GDPNow not downloaded yet.</div>'; }
  const ex=['EXPINF1YR','EXPINF2YR','EXPINF5YR','EXPINF10YR','EXPINF30YR'].map(id=>EC.fred(id)); if(ex.every(Boolean)){ const lab=['1Y','2Y','5Y','10Y','30Y'], cur=ex.map(s=>s.v[s.v.length-1]), prev=ex.map(s=>s.v[Math.max(0,s.v.length-4)]), yr=ex.map(s=>s.v[Math.max(0,s.v.length-13)]);
    U.plot('fcInf',[{x:lab,y:yr,name:'12 months ago',type:'scatter',mode:'lines+markers',line:{color:'#8a6a2a',dash:'dot'}},{x:lab,y:prev,name:'3 months ago',type:'scatter',mode:'lines+markers',line:{color:'#6aa0d8'}},{x:lab,y:cur,name:'Latest ('+ex[0].d[ex[0].d.length-1].slice(0,7)+')',type:'scatter',mode:'lines+markers',line:{color:'#ff9f1a',width:2.5}}],EC.layout({xaxis:{type:'category',title:'Cleveland Fed expected inflation by horizon'},yaxis:{ticksuffix:'%'},showlegend:true,hovermode:'x unified'})); } else { U.purge('fcInf'); $('fcInf').innerHTML='<div class="ecempty">Cleveland Fed expectations not downloaded yet.</div>'; }
  const be=[['T5YIE','5Y breakeven'],['T10YIE','10Y breakeven'],['T5YIFR','5Y5Y forward']].map(x=>[EC.fred(x[0]),x[1]]).filter(x=>x[0]); if(be.length){ const to=be[0][0].d[be[0][0].d.length-1], from=EC.iso(EC.dms(to)/EC.DAY-365*3); U.plot('fcBe',be.map((x,i)=>{ const c=EC.slice(x[0],from); return {x:c.d,y:c.v,name:x[1],type:'scatter',mode:'lines',line:{color:U.col(i),width:1.6}}; }),EC.layout({xaxis:{title:'Market-implied inflation (3 years)'},yaxis:{ticksuffix:'%'},showlegend:true})); } else { U.purge('fcBe'); $('fcBe').innerHTML='<div class="ecempty">Breakevens not downloaded yet.</div>'; }
}
EC.register({id:'ecfc',code:'ECFC',label:'Forecasts',title:'IMF country forecasts, FOMC projections, nowcasts',html:fcHtml,wire:fcWire,render:fcRender});

EC.setView=setView; EC.showHub=v=>{ if(window.showTab) window.showTab('econ'); setView(v); };
window.__econ1=true;
})();
