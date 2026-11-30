/* QUANT DESK: MON home screen, heatmap, spreads, seasonality, risk, backtest, news, command line, sound, status bar. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const LS = {get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const nf = (v,d=2)=> v==null||!isFinite(v)?'–':v.toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const pc = (v,d=2)=> v==null||!isFinite(v)?'–':(v>=0?'+':'')+v.toFixed(d)+'%';
const cls = v => v==null||!isFinite(v)||v===0?'':(v>0?'up':'dn');
const now = () => Math.floor(Date.now()/1000);
const hasPlotly = () => typeof Plotly!=='undefined';
const LAY = (o={}) => Object.assign({dragmode:'pan',paper_bgcolor:'#000',plot_bgcolor:'#000',font:{color:'#e6e6e6',family:'Consolas, Lucida Console, monospace',size:11},margin:{l:56,r:16,t:26,b:34},xaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},yaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},legend:{orientation:'h',y:1.12}},o);
const CFG = {displaylogo:false,responsive:true,scrollZoom:true,doubleClick:'reset'};
/* Equity-curve charts (BT, DT BT, LAB) are linear by default; each gets a "Log scale" checkbox (shared, remembered) */
const EQLOG = window.EQLOG = {
  ids:['btEq','btSetEq','dtEq','wfCh','mcCh','cmCh'],
  on(){ try{ return localStorage.getItem('qd-eq-log')==='1'; }catch(e){ return false; } },
  type(){ return this.on()?'log':'linear'; },
  set(v){ try{ localStorage.setItem('qd-eq-log', v?'1':'0'); }catch(e){}
    for(const id of this.ids){ const el=document.getElementById(id); if(!el) continue; const cb=document.querySelector('#'+id+'LogBox input'); if(cb) cb.checked=v;
      if(el.data&&typeof Plotly!=='undefined'){ try{ Plotly.relayout(el,{'yaxis.type':v?'log':'linear','yaxis.autorange':true}); }catch(e){} } } },
  attach(id){ const el=document.getElementById(id); if(!el||!el.data||document.getElementById(id+'LogBox')) return;
    const l=document.createElement('label'); l.id=id+'LogBox'; l.style.cssText='display:inline-block;margin:2px 0 4px;font-size:12px;opacity:.85;cursor:pointer';
    l.innerHTML='<input type="checkbox"> Log scale'; el.parentNode.insertBefore(l,el); const cb=l.firstChild; cb.checked=this.on(); cb.onchange=()=>EQLOG.set(cb.checked); }
};
setInterval(()=>{ for(const id of EQLOG.ids) EQLOG.attach(id); },1500);
const draw = (id,traces,layout)=>{ const el=$(id); if(!el||!hasPlotly()) return; try{ Plotly.react(el,traces,LAY(layout),CFG); }catch(e){ console.error(id,e); } };


/* ---------- every chart opens in PAN mode (scroll wheel zooms) ---------- */
(function(){
  if(typeof Plotly==='undefined') return;
  const seen=new WeakSet();
  const is3d=(data,layout)=> (layout&&layout.scene) || (data||[]).some(t=>t&&/surface|scatter3d|mesh3d|cone|volume/.test(t.type||''));
  const fix=(fn)=>function(el,data,layout,config){
    try{ const e=typeof el==='string'?document.getElementById(el):el; layout=Object.assign({},layout||{});
      if(e&&!is3d(data,layout)){ if(layout.dragmode===undefined){ const keep=seen.has(e)&&e._fullLayout&&e._fullLayout.dragmode; layout.dragmode=keep||'pan'; } seen.add(e); }
      config=Object.assign({scrollZoom:true,displaylogo:false},config||{}); }catch(x){}
    return fn.call(this,el,data,layout,config); };
  try{ Plotly.react=fix(Plotly.react); Plotly.newPlot=fix(Plotly.newPlot); }catch(e){ console.warn('pan patch',e); }
  window.bbForcePan=function(){ document.querySelectorAll('.js-plotly-plot').forEach(e=>{ try{ if(e._fullLayout&&!e._fullLayout.scene&&e._fullLayout.dragmode!=='pan'&&!seen.has(e)){ Plotly.relayout(e,{dragmode:'pan'}); } if(e._fullLayout) seen.add(e); }catch(x){} }); };
  bbForcePan();
})();
/* ---------- data helpers ---------- */
const SECT = {'Mega-cap tech':['AAPL','MSFT','GOOGL','AMZN','META','TSLA'],'Semis':['NVDA','AVGO','MU','SNDK','TSM','SKHY','AMD','QCOM','ASML'],'AI / software / infra':['PLTR','NBIS','ANET','IBM','CSCO','CRWV'],'China':['BABA','TCEHY'],'Industrials & defense':['RTX','BA','ETN','EMR','UNP','UPS','FDX','HON','WM','CAT','LMT'],'Other / index':['SPY','ET','FRMI','SPCX','SI=F']};
const daily = s => { const F=window.PRICES_FEED; return F ? ((F.prices&&F.prices[s])||(F.extra&&F.extra[s])||null) : null; };
const UNI = () => (typeof UNIVERSE!=='undefined'?UNIVERSE:[]);
const allSyms = () => { const o=[]; for(const g of Object.values(SECT)) for(const s of g) if(daily(s)) o.push(s); return o; };
function quote(s){ const a=daily(s); if(!a||a.length<2) return null; const n=a.length; let last=a[n-1][4], prev=a[n-2][4], src='Y', at=null;
  return {sym:s,a,last,prev,chg:last-prev,pct:(last/prev-1)*100,date:a[n-1][0],src,at}; }
const retN = (a,n)=> a.length>n ? (a[a.length-1][4]/a[a.length-1-n][4]-1)*100 : null;
function retYtd(a){ const y=a[a.length-1][0].slice(0,4); const i=a.findIndex(r=>r[0].slice(0,4)===y); return i>0 ? (a[a.length-1][4]/a[i-1][4]-1)*100 : null; }
const PERIODS = {'1D':a=>retN(a,1),'5D':a=>retN(a,5),'1M':a=>retN(a,21),'3M':a=>retN(a,63),'6M':a=>retN(a,126),'YTD':retYtd,'1Y':a=>retN(a,252)};
function sma(v,n){ const o=new Array(v.length).fill(null); let s=0; for(let i=0;i<v.length;i++){ s+=v[i]; if(i>=n) s-=v[i-n]; if(i>=n-1) o[i]=s/n; } return o; }
function rsi(c,n=14){ const o=new Array(c.length).fill(null); if(c.length<=n) return o; let g=0,l=0; for(let i=1;i<=n;i++){ const d=c[i]-c[i-1]; if(d>=0) g+=d; else l-=d; } g/=n; l/=n; o[n]=l===0?100:100-100/(1+g/l);
  for(let i=n+1;i<c.length;i++){ const d=c[i]-c[i-1]; g=(g*(n-1)+Math.max(d,0))/n; l=(l*(n-1)+Math.max(-d,0))/n; o[i]=l===0?100:100-100/(1+g/l); } return o; }
function atr(a,n=14){ let t=[]; for(let i=1;i<a.length;i++){ const h=a[i][2],l=a[i][3],pc_=a[i-1][4]; t.push(Math.max(h-l,Math.abs(h-pc_),Math.abs(l-pc_))); } if(t.length<n) return null; let x=t.slice(0,n).reduce((p,q)=>p+q,0)/n; for(let i=n;i<t.length;i++) x=(x*(n-1)+t[i])/n; return x; }
const held = () => { const P=window.PORTFOLIO, o=[]; if(P) for(const ac of P.accounts) for(const p of ac.positions) if(p.qty>0 && !o.includes(p.sym)) o.push(p.sym); return o; };
function nextEarn(sym){ const e=window.PORTFOLIO&&PORTFOLIO.calendar&&PORTFOLIO.calendar.earnings&&PORTFOLIO.calendar.earnings[sym]; if(!e) return null; const n=daysTo(e.date); return n<0?null:{date:e.date,n,timing:e.timing,verified:e.verified}; }

/* futures + index quotes from the live feed */
function liveQ(k){ const L=window.LIVE; const b=L&&L.bars&&L.bars[k]; if(!b||!b.length) return null; const last=b[b.length-1], ld=etx(last[0]).date;
  let i0=b.findIndex(r=>etx(r[0]).date===ld); if(i0<0) i0=0; let prev=null; for(let i=i0-1;i>=0;i--){ const v=etx(b[i][0]); if(v.date<ld && v.min<=960){ prev=b[i][4]; break; } }
  let hi=-Infinity,lo=Infinity; for(let i=i0;i<b.length;i++){ hi=Math.max(hi,b[i][2]); lo=Math.min(lo,b[i][3]); }
  const px=last[4]; return {k,last:px,prev,chg:prev?px-prev:null,pct:prev?(px/prev-1)*100:null,hi,lo,t:last[0],spark:b.slice(-90).map(r=>r[4]),bars:b}; }

/* flash-on-change */
const LASTV={};
function fl(key,val,html){ const p=LASTV[key]; LASTV[key]=val; const c=(p!=null&&val!=null&&val!==p)?(val>p?'fu':'fd'):''; return `<span class="${c}">${html}</span>`; }
function spark(v,w=70,h=18,col){ if(!v||v.length<2) return ''; const mn=Math.min(...v), mx=Math.max(...v), r=mx-mn||1; const c=col||(v[v.length-1]>=v[0]?'#3dff7a':'#ff3b30');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${c}" stroke-width="1.3" points="${v.map((x,i)=>(i/(v.length-1)*(w-2)+1).toFixed(1)+','+(h-1-(x-mn)/r*(h-2)).toFixed(1)).join(' ')}"/></svg>`; }
function heatCol(p,scale){ if(p==null) return '#1a1206'; const x=Math.max(-1,Math.min(1,p/scale)); const a=Math.abs(x); if(x>=0) return `rgb(${Math.round(8+10*(1-a))},${Math.round(40+150*a)},${Math.round(20+45*a)})`; return `rgb(${Math.round(50+190*a)},${Math.round(18+20*(1-a))},${Math.round(20+25*(1-a))})`; }

/* lazy loaders */
function ld(id,src,cb){ if(document.getElementById(id)){ cb&&cb(true); return; } loadScript(id,src,ok=>cb&&cb(ok)); }
let FQ=null; const needFutd = cb => { if(window.FUTD){ cb(); return; } if(FQ){ FQ.push(cb); return; } FQ=[cb]; const sc=document.createElement('script'); sc.src='futures-daily.js'; sc.onload=()=>{ const q=FQ; FQ=null; q.forEach(f=>{ try{f();}catch(e){console.error(e);} }); }; sc.onerror=()=>{ const q=FQ; FQ=null; window.FUTD=window.FUTD||null; console.warn('futures-daily.js not found'); }; document.head.appendChild(sc); };

/* ---------- pages scaffold ---------- */
const content = document.querySelector('.content');
const NAV = document.querySelector('.side');
function addPage(id,title,sub,html){ const s=document.createElement('section'); s.className='page'; s.id='page-'+id; s.innerHTML=`<div class="page-head"><h1>${title}</h1><p>${sub}</p></div>${html}`; content.appendChild(s); return s; }
function addTab(id,label,before,svg){ const b=document.createElement('button'); b.className='tab'; b.dataset.tab=id; b.innerHTML=`${svg||''}${label}`; b.onclick=()=>showTab(id); const ref=before?NAV.querySelector(before):null; if(ref) NAV.insertBefore(b,ref); else NAV.insertBefore(b,NAV.querySelector('.grow')); return b; }
const IC='<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4zM4 10h16M10 4v16"/></svg>';

/* ================= MON ================= */
const MON = [
 {id:'fut', t:'Futures · NQ ES YM MCL', w:4, h:210, r:rFut},
 {id:'gex', t:'GEX levels (futures terms)', w:8, h:210, r:rGex},
 {id:'chart', t:'NQ 5m + GEX levels', w:8, h:340, r:null, chart:true},
 {id:'wl', t:'Watchlist · holdings first', w:4, h:340, r:rWl},
 {id:'heat', t:'Heatmap · 1D', w:6, h:250, r:rHeatMini},
 {id:'mov', t:'Top movers · 1D', w:3, h:250, r:rMovers},
 {id:'alr', t:'Alerts', w:3, h:250, r:rAlr},
 {id:'cal', t:'Calendar · next 3 weeks', w:6, h:240, r:rCal},
 {id:'news', t:'Headlines', w:6, h:240, r:rNewsMini}
];
let LAYOUT = LS.get('bb-layout',{order:MON.map(p=>p.id),w:{},h:{}});
if(!Array.isArray(LAYOUT.order)||MON.some(p=>!LAYOUT.order.includes(p.id))) LAYOUT={order:MON.map(p=>p.id),w:{},h:{}};
const monPage = addPage('mon','MON · Monitor','Your whole desk on one screen. Drag a panel header to move it, ◂ ▸ to resize the width, pull the bottom edge to change the height.','<div id="monGrid"></div>');
function buildMon(){ const g=$('monGrid'); g.innerHTML='';
  for(const id of LAYOUT.order){ const p=MON.find(x=>x.id===id); if(!p) continue; const d=document.createElement('div'); d.className='mp'; d.dataset.id=id; d.style.gridColumn='span '+(LAYOUT.w[id]||p.w);
    d.innerHTML=`<header draggable="true"><span class="t">${p.t}</span><button data-a="n" title="narrower">◂</button><button data-a="w" title="wider">▸</button></header><div class="b ${p.chart?'chart':''}" id="mp-${id}" style="height:${LAYOUT.h[id]||p.h}px"></div>`;
    g.appendChild(d); }
  g.onclick=e=>{ const b=e.target.closest('button[data-a]'); if(!b) return; const m=b.closest('.mp'), id=m.dataset.id, p=MON.find(x=>x.id===id); let w=LAYOUT.w[id]||p.w; w=Math.max(3,Math.min(12,w+(b.dataset.a==='w'?1:-1))); LAYOUT.w[id]=w; m.style.gridColumn='span '+w; LS.set('bb-layout',LAYOUT); resizeCharts(); };
  let dragId=null;
  g.ondragstart=e=>{ const m=e.target.closest('.mp'); if(!m) return; dragId=m.dataset.id; m.classList.add('drag'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain',dragId);}catch(_){} };
  g.ondragend=()=>{ g.querySelectorAll('.mp').forEach(x=>x.classList.remove('drag','over')); };
  g.ondragover=e=>{ e.preventDefault(); const m=e.target.closest('.mp'); g.querySelectorAll('.mp').forEach(x=>x.classList.toggle('over',x===m&&m.dataset.id!==dragId)); };
  g.ondrop=e=>{ e.preventDefault(); const m=e.target.closest('.mp'); if(!m||!dragId||m.dataset.id===dragId) return; const o=LAYOUT.order.filter(x=>x!==dragId); o.splice(o.indexOf(m.dataset.id),0,dragId); LAYOUT.order=o; LS.set('bb-layout',LAYOUT); buildMon(); renderMon(true); };
  if(window.ResizeObserver){ const ro=new ResizeObserver(es=>{ let ch=false; for(const en of es){ const id=en.target.id.replace('mp-',''); const h=Math.round(en.contentRect.height); if(h>60 && LAYOUT.h[id]!==h && Math.abs((LAYOUT.h[id]||MON.find(x=>x.id===id).h)-h)>3){ LAYOUT.h[id]=h; ch=true; } } if(ch){ LS.set('bb-layout',LAYOUT); resizeCharts(); } }); g.querySelectorAll('.b').forEach(b=>ro.observe(b)); }
}
function resizeCharts(){ if(!hasPlotly()) return; ['mpChart'].concat(['spBasis','spRatio','seW','seM','seD','seHeat','btEq','qChart']).forEach(id=>{ const el=$(id); if(el&&el.data&&el.offsetParent) try{Plotly.Plots.resize(el);}catch(e){} }); }
function monResetLayout(){ LAYOUT={order:MON.map(p=>p.id),w:{},h:{}}; LS.set('bb-layout',LAYOUT); buildMon(); renderMon(true); }

function rFut(){ return `<table><thead><tr><th>Contract</th><th class="num">Last</th><th class="num">Chg</th><th class="num">%</th><th class="num">High</th><th class="num">Low</th><th>Intraday</th></tr></thead><tbody>${['NQ','ES','YM','MCL'].map(k=>{ const q=liveQ(k); if(!q) return `<tr><td class="sym">${k}</td><td colspan="6" class="gy">no data</td></tr>`;
  return `<tr><td class="sym" data-go="${k}">${k}</td><td class="num">${fl('f'+k,q.last,nf(q.last))}</td><td class="num ${cls(q.chg)}">${q.chg==null?'–':(q.chg>=0?'+':'')+nf(q.chg)}</td><td class="num ${cls(q.pct)}">${pc(q.pct)}</td><td class="num">${nf(q.hi)}</td><td class="num">${nf(q.lo)}</td><td>${spark(q.spark,80,18)}</td></tr>`; }).join('')}</tbody></table>`; }
function rGex(){ const L=window.LIVE; if(!L||!L.gex) return '<div class="empty">No GEX data yet.</div>'; let h='<table><thead><tr><th>Feed</th><th>Fut</th><th class="num">Spot</th><th class="num">Flip</th><th class="num">Call wall</th><th class="num">Put wall</th><th>Regime</th><th class="num">→ Call</th><th class="num">→ Put</th></tr></thead><tbody>';
  for(const [sym] of BRIEF){ const x=levelsFor(sym); if(!x){ continue; } const g=x.g, r=x.r, pos=g.flip&&g.spot>g.flip; const toC=(g.callWall/g.spot-1)*100, toP=(g.putWall/g.spot-1)*100;
    h+=`<tr><td class="sym" data-go="${sym} GEX">${sym}</td><td>${x.fut}</td><td class="num">${fl('g'+sym,g.spot,nf(g.spot*r,0))}</td><td class="num yl">${g.flip?nf(g.flip*r,0):'–'}</td><td class="num up">${nf(g.callWall*r,0)}</td><td class="num dn">${nf(g.putWall*r,0)}</td><td class="${g.flip?(pos?'up':'dn'):''}">${g.flip?(pos?'+γ dampening':'−γ amplifying'):'no flip'}</td><td class="num ${Math.abs(toC)<0.3?'yl':''}">${pc(toC)}</td><td class="num ${Math.abs(toP)<0.3?'yl':''}">${pc(toP)}</td></tr>`; }
  return h+'</tbody></table>'; }
function rWl(){ const hs=held(), syms=[...hs,...UNI().filter(s=>!hs.includes(s)&&daily(s)),'SPY'].filter((s,i,a)=>daily(s)&&a.indexOf(s)===i);
  if(!syms.length) return '<div class="empty">No price feed yet.</div>';
  return `<table><thead><tr><th>Sym</th><th class="num">Last</th><th class="num">%</th><th>20d</th><th class="num">RSI</th><th class="num">Earn</th></tr></thead><tbody>${syms.map(s=>{ const q=quote(s); const c=q.a.map(r=>r[4]); const r=rsi(c).pop(); const e=nextEarn(s);
    return `<tr><td class="sym" data-go="${s}">${hs.includes(s)?'● ':''}${s}</td><td class="num">${fl('w'+s,q.last,nf(q.last))}</td><td class="num ${cls(q.pct)}">${pc(q.pct)}</td><td>${spark(c.slice(-20),54,14)}</td><td class="num ${r>70?'dn':r<30?'up':''}">${r==null?'–':r.toFixed(0)}</td><td class="num ${e&&e.n<=7?'yl':'gy'}">${e?(e.n===0?'today':e.n+'d'):''}</td></tr>`; }).join('')}</tbody></table>`; }
function tilesHtml(per,small){ const f=PERIODS[per], rows=allSyms().map(s=>{ const a=daily(s); return {s,p:f(a),last:a[a.length-1][4]}; }).filter(x=>x.p!=null); const sc={'1D':3,'5D':6,'1M':12,'3M':20,'6M':30,'YTD':40,'1Y':50}[per];
  return rows.sort((a,b)=>b.p-a.p).map(x=>`<div class="tile ${small?'sm':''}" data-go="${x.s}" style="background:${heatCol(x.p,sc)}" title="${x.s} ${nf(x.last)}"><b>${x.s}</b><span>${pc(x.p,small?1:2)}</span></div>`).join(''); }
function rHeatMini(){ return `<div class="hm">${tilesHtml('1D',true)}</div>`; }
function rMovers(){ const rows=allSyms().map(s=>quote(s)).filter(Boolean).sort((a,b)=>b.pct-a.pct); const f=x=>`<tr><td class="sym" data-go="${x.sym}">${x.sym}</td><td class="num">${nf(x.last)}</td><td class="num ${cls(x.pct)}">${pc(x.pct)}</td></tr>`;
  return `<table><tbody>${rows.slice(0,6).map(f).join('')}<tr><td colspan="3" style="background:#2a1c06"></td></tr>${rows.slice(-6).reverse().map(f).join('')}</tbody></table>`; }
function rAlr(){ const ev=((window.ALERTS&&ALERTS.events)||[]).slice().sort((a,b)=>b.t-a.t).slice(0,10); if(!ev.length) return '<div class="empty">No alerts yet.</div>';
  return ev.map(e=>`<div class="nl"><span class="am">${fmtEt(e.t)}</span> <b class="${/call/.test(e.kind)?'up':/put/.test(e.kind)?'dn':'yl'}">${esc(e.sym||'')}</b> ${esc((typeof KIND_LABEL!=='undefined'&&KIND_LABEL[e.kind])||e.kind)}<small>${esc(e.msg)}</small></div>`).join(''); }
/* calendar: portfolio calendar plus built-in macro list */
const MACRO_EXTRA = [['2026-10-28','2:00 PM','FOMC rate decision'],['2026-10-29','8:30 AM','PCE inflation (Sept)'],['2026-11-03','10:00 AM','JOLTS job openings'],['2026-11-06','8:30 AM','Jobs report (Oct)'],['2026-11-10','8:30 AM','CPI (Oct)'],['2026-11-13','8:30 AM','PPI (Oct)'],['2026-11-17','8:30 AM','Retail sales (Oct)'],['2026-11-18','2:00 PM','FOMC minutes'],['2026-11-25','8:30 AM','GDP 2nd est. + PCE (Oct)'],['2026-12-04','8:30 AM','Jobs report (Nov)'],['2026-12-09','2:00 PM','FOMC rate decision'],['2026-12-10','8:30 AM','CPI (Nov)'],['2026-12-15','8:30 AM','PPI (Nov)'],['2026-12-23','8:30 AM','PCE inflation (Nov)']];
const evKey = n => (/fomc|fed/i.test(n)?(/minutes/i.test(n)?'min':'fomc'):/cpi/i.test(n)?'cpi':/ppi/i.test(n)?'ppi':/job|employ|payroll/i.test(n)?'jobs':/pce/i.test(n)?'pce':/gdp/i.test(n)?'gdp':/retail/i.test(n)?'ret':/jolts/i.test(n)?'jolts':n);
function calItems(maxDays){ const items=[], seen=new Set(); const add=(date,time,name,kind,exp)=>{ const n=daysTo(date); if(n<0||n>maxDays) return; const k=date+evKey(name); if(kind!=='earn'&&seen.has(k)) return; seen.add(k); items.push({n,date,time,name,kind,exp}); };
  const C=window.PORTFOLIO&&PORTFOLIO.calendar; if(C) for(const m of (C.macro||[])) add(m.date,m.time+' ET',m.name,'macro','market');
  for(const [d,t,n] of MACRO_EXTRA) add(d,t+' ET',n,'macro','market');
  if(C) for(const [sym,e] of Object.entries(C.earnings||{})) add(e.date,e.timing==='am'?'before open':'after close',sym+' earnings'+(e.verified?'':' (tentative)'),'earn',sym);
  return items.sort((a,b)=>a.n-b.n||(a.kind==='earn')-(b.kind==='earn')); }
function rCal(){ const it=calItems(21); if(!it.length) return '<div class="empty">Nothing in the next 3 weeks.</div>'; return `<table><tbody>${it.map(i=>`<tr><td class="${i.n<=3?'yl':'am'}">${dShort(i.date)}</td><td class="gy">${i.time}</td><td class="${i.kind==='earn'?'bl':''}"><b>${esc(i.name)}</b></td><td class="num ${i.n<=3?'yl':'gy'}">${i.n===0?'today':i.n+'d'}</td></tr>`).join('')}</tbody></table>`; }
const newsItems = () => (window.NEWS&&NEWS.items)||[];
const NEWS_EMPTY = '<div class="empty">No headlines yet. Run restart_auto_update.bat once. The updater now pulls Google News every 15 minutes into news-data.js.</div>';
function agoStr(t){ const m=Math.round((now()-t)/60); return m<1?'now':m<60?m+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'; }
function rNewsMini(){ const n=newsItems(); if(!n.length) return NEWS_EMPTY; return n.slice(0,14).map(i=>`<div class="nl"><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><small><span class="am">${agoStr(i.t)}</span> · ${esc(i.src||'')}${i.sym?' · <b class="yl">'+esc(i.sym)+'</b>':''}</small></div>`).join(''); }

/* MON chart: NQ 5m with GEX levels */
function monChart(){ const el=$('mp-chart'); if(!el||!hasPlotly()) return; if(!el.firstChild){ el.innerHTML='<div id="mpChart" style="height:100%"></div>'; }
  const q=liveQ('NQ'); if(!q){ return; } const b=q.bars.slice(-230); const x=b.map(r=>new Date(r[0]*1000));
  const tr=[{type:'candlestick',x,open:b.map(r=>r[1]),high:b.map(r=>r[2]),low:b.map(r=>r[3]),close:b.map(r=>r[4]),increasing:{line:{color:'#3dff7a'}},decreasing:{line:{color:'#ff3b30'}},name:'NQ'}];
  const sh=[], ann=[]; const lv=levelsFor('QQQ'); if(lv) for(const [n,v] of lv.lv){ const col=/Call/.test(n)?'#3dff7a':/Put/.test(n)?'#ff3b30':'#ffd400'; sh.push({type:'line',xref:'paper',x0:0,x1:1,y0:v,y1:v,line:{color:col,width:1,dash:'dot'}}); ann.push({xref:'paper',x:1,y:v,text:n+' '+nf(v,0),showarrow:false,xanchor:'right',yanchor:'bottom',font:{color:col,size:10}}); }
  { const g=lv&&lv.g; if(g&&g.flip){ const pos=g.spot>g.flip, rc=pos?'#3dff7a':'#ff3b30'; sh.push({type:'rect',xref:'paper',yref:'paper',x0:0,x1:1,y0:0,y1:1,fillcolor:pos?'rgba(61,255,122,.10)':'rgba(255,59,48,.13)',line:{width:0},layer:'below'});
      ann.push({xref:'paper',yref:'paper',x:0.5,y:0.99,xanchor:'center',yanchor:'top',showarrow:false,text:pos?'▲ POSITIVE GAMMA · dampening':'▼ NEGATIVE GAMMA · amplifying',font:{color:rc,size:11},bgcolor:'rgba(0,0,0,.7)',bordercolor:rc,borderwidth:1,borderpad:3}); } }
  draw('mpChart',tr,{shapes:sh,annotations:ann,xaxis:{rangeslider:{visible:false},gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:10,t:8,b:28},showlegend:false}); }

let monStamp='';
function renderMon(force){ if(!monPage.classList.contains('active')) return; const st=(window.LIVE&&LIVE.updated||'')+'|'+(window.PRICES_FEED&&PRICES_FEED.updated||'')+'|'+((window.ALERTS&&ALERTS.updated)||'')+'|'+((window.NEWS&&NEWS.updated)||''); if(!force&&st===monStamp) return; monStamp=st;
  for(const p of MON){ if(p.r){ const el=$('mp-'+p.id); if(el) el.innerHTML=p.r(); } } monChart(); }

/* ================= HEAT ================= */
let HPER=LS.get('bb-hper','1D');
addPage('heat','HEAT · Heatmap & movers','Every ticker in your swing universe and holdings, colored by return. Click a tile for the quote screen.',`<div class="toolbar" style="padding:8px 16px 0"><div class="tgroup"><span>Period</span><div class="seg" id="hmSeg">${Object.keys(PERIODS).map(k=>`<button data-v="${k}">${k}</button>`).join('')}</div></div></div><div class="pg"><div class="box"><h2>Heatmap</h2><div id="hmBody"></div><div class="legend"><span>−</span>${[-1,-.6,-.3,0,.3,.6,1].map(v=>`<i style="background:${heatCol(v,1)}"></i>`).join('')}<span>+</span></div></div><div class="box"><h2>Ranked</h2><div class="in" style="padding:0"><table id="hmTbl"></table></div></div></div>`);
function renderHeat(){ $('hmSeg').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===HPER)); const f=PERIODS[HPER], sc={'1D':3,'5D':6,'1M':12,'3M':20,'6M':30,'YTD':40,'1Y':50}[HPER]; let h='';
  for(const [g,list] of Object.entries(SECT)){ const t=list.filter(s=>daily(s)).map(s=>{ const a=daily(s); return {s,p:f(a),last:a[a.length-1][4]}; }).filter(x=>x.p!=null).sort((a,b)=>b.p-a.p); if(!t.length) continue; h+=`<div class="hmg"><h3>${g}</h3><div class="hm" style="padding:0">${t.map(x=>`<div class="tile" data-go="${x.s}" style="background:${heatCol(x.p,sc)}"><b>${x.s}</b><span>${pc(x.p)}</span></div>`).join('')}</div></div>`; }
  $('hmBody').innerHTML=h||'<div class="empty">No price feed yet.</div>';
  const rows=allSyms().map(s=>{ const a=daily(s),c=a.map(r=>r[4]); const hi=Math.max(...c.slice(-252)), lo=Math.min(...c.slice(-252)); return {s,last:c[c.length-1],p:f(a),r:rsi(c).pop(),pos:(c[c.length-1]-lo)/(hi-lo||1)*100,m50:c[c.length-1]/(sma(c,50).pop()||NaN)*100-100}; }).filter(x=>x.p!=null).sort((a,b)=>b.p-a.p);
  $('hmTbl').innerHTML=`<thead><tr><th>Sym</th><th class="num">Last</th><th class="num">${HPER}</th><th class="num">RSI14</th><th class="num">vs SMA50</th><th class="num">52w range</th></tr></thead><tbody>${rows.map(x=>`<tr><td class="sym" data-go="${x.s}">${x.s}</td><td class="num">${nf(x.last)}</td><td class="num ${cls(x.p)}">${pc(x.p)}</td><td class="num ${x.r>70?'dn':x.r<30?'up':''}">${x.r==null?'–':x.r.toFixed(0)}</td><td class="num ${cls(x.m50)}">${pc(x.m50,1)}</td><td class="num">${x.pos.toFixed(0)}%</td></tr>`).join('')}</tbody>`; }
document.addEventListener('click',e=>{ const b=e.target.closest('#hmSeg button'); if(b){ HPER=b.dataset.v; LS.set('bb-hper',HPER); renderHeat(); } });

/* ================= SPRD: basis, ratios ================= */
addPage('sprd','SPRD · Futures spreads & ratios','Futures vs their cash index (basis), cross-index ratios, and the long NQ/ES ratio history. Uses front-month continuous data, so there is no term structure.',`<div class="pg"><div class="box"><h2>Basis: futures minus cash index</h2><table id="spTbl"></table></div><div class="row2"><div class="box"><h2>Intraday basis (last 2 sessions, 5m)</h2><div id="spBasis" style="height:320px"></div></div><div class="box"><h2>NQ / ES close ratio (history) with 50-day average</h2><div id="spRatio" style="height:320px"></div></div></div><div class="box"><h2>Cross ratios</h2><div class="kv" id="spKv"></div></div><div class="note">Basis moves toward zero into expiry and widens with interest rates minus dividends. A basis that jumps well away from its recent range often means the quote is stale or the feed rolled to the next contract.</div></div>`);
function renderSprd(){ const pairs=[['NQ','NDX'],['ES','SPX'],['YM','DJI']]; let h='<thead><tr><th>Future</th><th class="num">Future</th><th>Cash</th><th class="num">Cash</th><th class="num">Basis pts</th><th class="num">Basis %</th><th class="num">QQQ/SPY/DIA ratio</th></tr></thead><tbody>'; const cal=(window.LIVE&&LIVE.calib)||{}; const rk={NQ:'nq',ES:'esSpy',YM:'ym'};
  for(const [f,c] of pairs){ const a=liveQ(f), b=liveQ(c); if(!a||!b){ h+=`<tr><td>${f}</td><td colspan="6" class="gy">no data</td></tr>`; continue; } const d=a.last-b.last; h+=`<tr><td class="sym">${f}</td><td class="num">${nf(a.last)}</td><td>${c}</td><td class="num">${nf(b.last)}</td><td class="num ${cls(d)}">${d>=0?'+':''}${nf(d)}</td><td class="num ${cls(d)}">${pc(d/b.last*100,3)}</td><td class="num">${cal[rk[f]]?nf(cal[rk[f]].ratio,3):'–'}</td></tr>`; }
  $('spTbl').innerHTML=h+'</tbody>';
  const nq=liveQ('NQ'), es=liveQ('ES'), ym=liveQ('YM'); const kv=[]; if(nq&&es) kv.push(['NQ ÷ ES',nq.last/es.last,3]); if(es&&ym) kv.push(['ES ÷ YM',es.last/ym.last,4]); if(nq&&ym) kv.push(['NQ ÷ YM',nq.last/ym.last,3]);
  if(nq&&es&&nq.pct!=null&&es.pct!=null) kv.push(['NQ vs ES today (% pts)',nq.pct-es.pct,2]); if(es&&ym&&es.pct!=null&&ym.pct!=null) kv.push(['ES vs YM today (% pts)',es.pct-ym.pct,2]);
  $('spKv').innerHTML=kv.map(([k,v,d])=>`<div><small>${k}</small><b>${nf(v,d)}</b></div>`).join('')||'<div><small>No data</small></div>';
  const a=liveQ('NQ'), b=liveQ('NDX'); if(a&&b){ const m=new Map(b.bars.map(r=>[r[0],r[4]])); const pts=a.bars.filter(r=>m.has(r[0])).slice(-160); draw('spBasis',[{x:pts.map(r=>new Date(r[0]*1000)),y:pts.map(r=>r[4]-m.get(r[0])),type:'scatter',mode:'lines',name:'NQ − NDX',line:{color:'#ff9f1a',width:1.5}}],{showlegend:false}); }
  needFutd(()=>{ const N=FUTD.NQ,E=FUTD.ES,m=new Map(E.map(r=>[r[0],r[4]])); const x=[],y=[]; for(const r of N){ const e=m.get(r[0]); if(e){ x.push(r[0]); y.push(r[4]/e); } } const s=sma(y,50);
    draw('spRatio',[{x,y,type:'scatter',mode:'lines',name:'NQ/ES',line:{color:'#ff9f1a',width:1}},{x,y:s,type:'scatter',mode:'lines',name:'50d avg',line:{color:'#33a1ff',width:1.3}}],{}); }); }

/* ================= SEAS: seasonality ================= */
addPage('seas','SEAS · Seasonality','Average daily return by weekday, month and calendar day, from your NQ and ES daily history (2000 to now).',`<div class="toolbar" style="padding:8px 16px 0"><div class="tgroup"><span>Market</span><div class="seg" id="seMk"><button data-v="NQ" class="on">NQ</button><button data-v="ES">ES</button></div></div><div class="tgroup"><span>Lookback</span><div class="seg" id="seLb"><button data-v="0" class="on">All</button><button data-v="20">20y</button><button data-v="10">10y</button><button data-v="5">5y</button></div></div></div><div class="pg"><div class="box"><h2>Today in context</h2><div class="kv" id="seNow"></div></div><div class="row2"><div class="box"><h2>By weekday (avg % / win rate)</h2><div id="seW" style="height:260px"></div></div><div class="box"><h2>By month</h2><div id="seM" style="height:260px"></div></div></div><div class="box"><h2>By calendar day of month</h2><div id="seD" style="height:260px"></div></div><div class="box"><h2>Year × month return heatmap (%)</h2><div id="seHeat" style="height:520px"></div></div><div class="note">Close-to-close returns on the continuous contract, so roll days can add small jumps. Past averages are context, not a forecast.</div></div>`);
let SE={mk:'NQ',lb:0};
document.addEventListener('click',e=>{ const a=e.target.closest('#seMk button'), b=e.target.closest('#seLb button'); if(a){ SE.mk=a.dataset.v; $('seMk').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===a)); renderSeas(); } if(b){ SE.lb=+b.dataset.v; $('seLb').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); renderSeas(); } });
function renderSeas(){ needFutd(()=>{ let rows=FUTD[SE.mk]; if(!rows) return; if(SE.lb){ const cut=new Date(); cut.setFullYear(cut.getFullYear()-SE.lb); const cs=cut.toISOString().slice(0,10); rows=rows.filter(r=>r[0]>=cs); }
  const R=[]; for(let i=1;i<rows.length;i++){ const d=new Date(rows[i][0]+'T12:00:00'); R.push({y:d.getFullYear(),m:d.getMonth(),dm:d.getDate(),w:d.getDay(),r:(rows[i][4]/rows[i-1][4]-1)*100}); }
  const agg=(key,n,off)=>{ const s=new Array(n).fill(0),c=new Array(n).fill(0),wn=new Array(n).fill(0); for(const x of R){ const k=key(x)-off; if(k<0||k>=n) continue; s[k]+=x.r; c[k]++; if(x.r>0) wn[k]++; } return s.map((v,i)=>({avg:c[i]?v/c[i]:null,win:c[i]?wn[i]/c[i]*100:null,n:c[i]})); };
  const W=agg(x=>x.w,5,1), M=agg(x=>x.m,12,0), D=agg(x=>x.dm,31,1); const col=a=>a.map(v=>v.avg>=0?'#3dff7a':'#ff3b30'); const tx=a=>a.map(v=>v.win==null?'':`${v.win.toFixed(0)}% win · n=${v.n}`);
  const bar=(id,labels,a)=>draw(id,[{type:'bar',x:labels,y:a.map(v=>v.avg),marker:{color:col(a)},text:tx(a),hovertemplate:'%{x}: %{y:.3f}%<br>%{text}<extra></extra>'}],{showlegend:false,yaxis:{ticksuffix:'%',gridcolor:'rgba(255,159,26,.12)'}});
  bar('seW',['Mon','Tue','Wed','Thu','Fri'],W); bar('seM',['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],M); bar('seD',D.map((_,i)=>i+1),D);
  const yrs=[...new Set(R.map(x=>x.y))], z=yrs.map(y=>{ const row=new Array(12).fill(null); const byM={}; for(const x of R) if(x.y===y){ byM[x.m]=(byM[x.m]||1)*(1+x.r/100); } for(const k in byM) row[k]=(byM[k]-1)*100; return row; });
  draw('seHeat',[{type:'heatmap',x:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],y:yrs,z,zmid:0,colorscale:[[0,'#ff3b30'],[.5,'#000'],[1,'#3dff7a']],hovertemplate:'%{y} %{x}: %{z:.1f}%<extra></extra>',colorbar:{ticksuffix:'%'}}],{yaxis:{autorange:'reversed',dtick:2},margin:{l:50,r:20,t:10,b:30}});
  const t=new Date(), wd=t.getDay(), nowK=[]; if(wd>=1&&wd<=5) nowK.push([['Weekday: '+['','Mon','Tue','Wed','Thu','Fri'][wd]],W[wd-1]]); nowK.push([['Month: '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][t.getMonth()]],M[t.getMonth()]]); nowK.push([['Day of month: '+t.getDate()],D[t.getDate()-1]]);
  $('seNow').innerHTML=nowK.map(([k,v])=>`<div><small>${k}</small><b class="${cls(v.avg)}">${pc(v.avg,3)}</b><small>${v.win==null?'':v.win.toFixed(0)+'% win · n='+v.n}</small></div>`).join(''); }); }

/* ================= RISK ================= */
const INSTR = {STOCK:{n:'Stock / ETF (shares)',mult:1,tick:0.01},NQ:{n:'NQ ($20/pt)',mult:20,tick:0.25},MNQ:{n:'MNQ ($2/pt)',mult:2,tick:0.25},ES:{n:'ES ($50/pt)',mult:50,tick:0.25},MES:{n:'MES ($5/pt)',mult:5,tick:0.25},YM:{n:'YM ($5/pt)',mult:5,tick:1},MCL:{n:'MCL ($100/pt, $0.01 = $1)',mult:100,tick:0.01},MYM:{n:'MYM ($0.50/pt)',mult:0.5,tick:1}};
addPage('risk','RISK · Position size calculator','Size a trade from the dollars you are willing to lose. Works for shares and for index futures.',`<div class="pg"><div class="box"><h2>Inputs</h2><div class="in"><div class="form">
<label>Symbol<input id="rkSym" placeholder="AAPL, NQ..." value=""></label><label>Instrument<select id="rkIns">${Object.entries(INSTR).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('')}</select></label>
<label>Account size ($)<input id="rkAcct" type="number" step="100"></label><label>Risk per trade (%)<input id="rkPct" type="number" step="0.1" value="1"></label>
<label>Direction<select id="rkDir"><option value="1">Long</option><option value="-1">Short</option></select></label><label>Entry price<input id="rkEntry" type="number" step="any"></label>
<label>Stop price<input id="rkStop" type="number" step="any"></label><label>ATR stop multiple<input id="rkMult" type="number" step="0.25" value="2"></label>
<label>Commission per unit ($)<input id="rkFee" type="number" step="0.01" value="0"></label></div><div class="acts" style="display:flex;gap:6px;margin-top:10px"><button id="rkAtr">Set stop from ATR</button><button id="rkLoad">Load price for symbol</button></div></div></div><div class="box"><h2>Result</h2><div class="kv" id="rkOut"></div></div><div class="box"><h2>Targets</h2><table id="rkTbl"></table></div><div class="note" id="rkNote"></div></div>`);
function rkSym(){ const s=$('rkSym').value.trim().toUpperCase(); if(INSTR[s]){ $('rkIns').value=s; } else if(daily(s)) $('rkIns').value='STOCK'; return s; }
function rkAtr(){ const s=rkSym(); const a=daily(s); if(a){ return atr(a,14); } const base=INSTR[s]?s.replace(/^M/,''):null; if(base&&window.FUTD&&FUTD[base]) return atr(FUTD[base].slice(-80),14); return null; }
function rkLoad(){ const s=rkSym(); const q=quote(s)||(INSTR[s]&&liveQ(s.replace(/^M/,''))); if(q) $('rkEntry').value=(+q.last).toFixed(2); const a=rkAtr(); $('rkNote').textContent=a?`ATR(14) for ${s}: ${nf(a)}`:`No ATR for ${s||'(blank)'}.`; renderRisk(); }
function renderRisk(){ const P=pfSizing(); if(!$('rkAcct').value&&P) $('rkAcct').value=Math.round(P.total); const ins=INSTR[$('rkIns').value], acct=+$('rkAcct').value, pct=+$('rkPct').value, dir=+$('rkDir').value, en=+$('rkEntry').value, st=+$('rkStop').value, fee=+$('rkFee').value||0;
  if(!acct||!en||!st||!pct){ $('rkOut').innerHTML='<div><small>Fill in entry and stop</small></div>'; $('rkTbl').innerHTML=''; return; }
  const per=(en-st)*dir; if(per<=0){ $('rkOut').innerHTML='<div><small>Stop is on the wrong side of entry for this direction</small></div>'; $('rkTbl').innerHTML=''; return; }
  const riskD=acct*pct/100, perUnit=per*ins.mult+fee*2, units=Math.floor(riskD/perUnit), val=units*en*ins.mult, actual=units*perUnit;
  $('rkOut').innerHTML=[['Dollar risk allowed','$'+nf(riskD)],['Risk per unit','$'+nf(perUnit)],['Size (units)',units.toLocaleString()],['Position value','$'+nf(val,0)],['% of account',nf(val/acct*100,1)+'%'],['Actual $ at risk','$'+nf(actual)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
  $('rkTbl').innerHTML=`<thead><tr><th>Target</th><th class="num">Price</th><th class="num">Profit</th><th class="num">Account %</th></tr></thead><tbody>${[1,1.5,2,3].map(r=>{ const px=en+dir*per*r; const pr=units*(per*r*ins.mult)-units*fee*2; return `<tr><td>${r}R</td><td class="num">${nf(px)}</td><td class="num up">$${nf(pr)}</td><td class="num up">${pc(pr/acct*100)}</td></tr>`; }).join('')}<tr><td class="dn">Stop</td><td class="num">${nf(st)}</td><td class="num dn">−$${nf(actual)}</td><td class="num dn">${pc(-actual/acct*100)}</td></tr></tbody>`; }
document.addEventListener('input',e=>{ if(e.target.closest('#page-risk')) renderRisk(); }); document.addEventListener('click',e=>{ if(e.target.id==='rkLoad') rkLoad(); if(e.target.id==='rkAtr'){ const a=rkAtr(), en=+$('rkEntry').value, dir=+$('rkDir').value, m=+$('rkMult').value||2; if(a&&en){ $('rkStop').value=(en-dir*a*m).toFixed(2); renderRisk(); } else $('rkNote').textContent='Need a symbol with price history and an entry price.'; } });

/* ================= BT: backtest ================= */
const STRATS = {smax:{n:'SMA cross (long when fast > slow)',a:['Fast',20],b:['Slow',50]},rsi:{n:'RSI dip buy (enter RSI < A, exit RSI > B)',a:['Buy below',30],b:['Sell above',55]},don:{n:'Donchian breakout (enter A-day high, exit B-day low)',a:['Entry days',20],b:['Exit days',10]},pull:{n:'Trend pullback (above 200d, RSI(2) < A, exit above B-day avg)',a:['RSI2 below',10],b:['Exit avg days',5]},custom:{n:'Custom rules (your indicator builder, long or short)',a:['–',0],b:['–',0]}};
addPage('bt','BT · Strategy backtest','Build your own long or short rules from your indicators (with saved presets), or pick a built-in strategy, and test it on any ticker in your feed, or on NQ and ES back to 2000. Signals use the close and are filled at that close.',`<div class="pg"><div class="box"><h2>Setup</h2><div class="in"><div class="form"><label>Market<select id="btSym"></select></label><label>Strategy<select id="btStr">${Object.entries(STRATS).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('')}</select></label><label><span id="btAl">Fast</span><input id="btA" type="number" value="20"></label><label><span id="btBl">Slow</span><input id="btB" type="number" value="50"></label><label>History<select id="btRange"><option value="0">All available</option><option value="10">10 years</option><option value="5">5 years</option><option value="3">3 years</option></select></label><label>Cost per trade (bps)<input id="btFee" type="number" value="2"></label></div><div id="btRules" style="display:none;margin-top:10px;border-top:1px solid #4a3410"></div><div id="btSet" style="margin-top:10px;border-top:1px solid #4a3410;padding-top:8px"><div class="form"><label>Ticker set (saved lists)<select id="btSetSel"></select></label><label>Tickers in the set (comma separated)<input id="btSetTk" placeholder="e.g. NVDA, AMD, IREN, CRWD" style="min-width:260px"></label><label>Set name<input id="btSetName" maxlength="40" placeholder="name to save"></label></div><div style="margin-top:6px"><button type="button" id="btSetSave">Save set</button> <button type="button" id="btSetDel">Delete set</button> <button class="primary" type="button" id="btSetRun">Run on set</button> <small id="btSetMsg" class="gy"></small></div></div><div style="margin-top:10px"><button class="primary" id="btRun">Run backtest</button></div></div></div><div id="btSetBox" style="display:none"><div class="box"><h2>Ticker set results</h2><div class="kv" id="btSetKv"></div></div><div class="box"><h2>Set equity curve vs buy &amp; hold</h2><div id="btSetEq" style="height:380px"></div></div><div class="box"><h2>By ticker</h2><div class="scroll" style="max-height:480px"><table id="btSetTb"></table></div></div></div><div class="box"><h2>Results</h2><div class="kv" id="btKv"></div></div><div class="box"><h2>Equity curve vs buy &amp; hold</h2><div id="btEq" style="height:360px"></div></div><div class="box"><h2>Recent trades</h2><div class="scroll" style="max-height:300px"><table id="btTr"></table></div></div><div class="note">The built-in strategies are long-only. Custom rules can be long or short and use your own stop, target, day-N exit and size per trade. All strategies: one position, no leverage, no slippage beyond the cost you enter, and dividends only where the feed adjusts for them. It tells you how a rule behaved in the past, not how it will behave.</div></div>`);
function btSyms(){ const s=[...allSyms()]; return ['NQ','ES',...s]; }
function btRows(sym,years){ let rows; if(sym==='NQ'||sym==='ES'){ if(!window.FUTD) return null; rows=FUTD[sym]; } else rows=daily(sym); if(!rows) return null; if(years){ const cut=new Date(); cut.setFullYear(cut.getFullYear()-years); const cs=cut.toISOString().slice(0,10); rows=rows.filter(r=>r[0]>=cs); } return rows; }
function btSignal(rows,st,A,B){ const n=rows.length, c=rows.map(r=>r[4]), pos=new Array(n).fill(0); let p=0;
  if(st==='smax'){ const f=sma(c,A), s=sma(c,B); for(let i=0;i<n;i++) pos[i]=(f[i]!=null&&s[i]!=null&&f[i]>s[i])?1:0; }
  else if(st==='rsi'){ const r=rsi(c,14); for(let i=0;i<n;i++){ if(r[i]!=null){ if(!p&&r[i]<A) p=1; else if(p&&r[i]>B) p=0; } pos[i]=p; } }
  else if(st==='don'){ for(let i=0;i<n;i++){ if(i>=Math.max(A,B)){ let hi=-Infinity,lo=Infinity; for(let j=i-A;j<i;j++) hi=Math.max(hi,rows[j][2]); for(let j=i-B;j<i;j++) lo=Math.min(lo,rows[j][3]); if(!p&&c[i]>hi) p=1; else if(p&&c[i]<lo) p=0; } pos[i]=p; } }
  else if(st==='pull'){ const r2=rsi(c,2), s2=sma(c,200), sx=sma(c,B); for(let i=0;i<n;i++){ if(s2[i]!=null&&r2[i]!=null){ if(!p&&c[i]>s2[i]&&r2[i]<A) p=1; else if(p&&c[i]>sx[i]) p=0; } pos[i]=p; } }
  return pos; }
function runBT(){ const sym=$('btSym').value, st=$('btStr').value, A=+$('btA').value, B=+$('btB').value, fee=(+$('btFee').value||0)/10000, yrs=+$('btRange').value;
  const go=()=>{ const rows=btRows(sym,yrs); if(!rows||rows.length<60){ $('btKv').innerHTML='<div><small>Not enough history for '+esc(sym)+'</small></div>'; return; }
    const n=rows.length; let eq=1,bh=1,peak=1,mdd=0,bpeak=1,bmdd=0; const E=[1],H=[1],rets=[]; const trades=[]; let open=null,inPos=0;
    const CB=st==='custom'?(window.BBCustomBT?window.BBCustomBT(rows,fee):null):null; if(st==='custom'&&!CB){ $('btKv').innerHTML='<div><small>The custom rule builder did not load (entry.js)</small></div>'; return; }
    const pos=CB?null:btSignal(rows,st,A,B);
    if(CB){ for(let i=1;i<n;i++){ const r=rows[i][4]/rows[i-1][4]-1; bh*=1+r; H.push(bh); bpeak=Math.max(bpeak,bh); bmdd=Math.min(bmdd,bh/bpeak-1); eq=CB.E[i]; E.push(eq); rets.push(CB.rets[i-1]); peak=Math.max(peak,eq); mdd=Math.min(mdd,eq/peak-1); } trades.push(...CB.trades); inPos=CB.inPos; }
    if(!CB){
    for(let i=1;i<n;i++){ const r=rows[i][4]/rows[i-1][4]-1, p=pos[i-1], turn=Math.abs(p-(i>=2?pos[i-2]:0)); const sr=p*r-turn*fee; eq*=1+sr; bh*=1+r; rets.push(sr); inPos+=p; E.push(eq); H.push(bh); peak=Math.max(peak,eq); mdd=Math.min(mdd,eq/peak-1); bpeak=Math.max(bpeak,bh); bmdd=Math.min(bmdd,bh/bpeak-1); }
    for(let i=0;i<n;i++){ if(pos[i]&&!open) open={d0:rows[i][0],p0:rows[i][4]}; else if(!pos[i]&&open){ trades.push({d0:open.d0,d1:rows[i][0],ret:(rows[i][4]/open.p0-1)*100-2*fee*100,open:false}); open=null; } }
    if(open) trades.push({d0:open.d0,d1:rows[n-1][0],ret:(rows[n-1][4]/open.p0-1)*100-fee*100,open:true});
    }
    const yrsN=n/252, cagr=(Math.pow(eq,1/yrsN)-1)*100, bcagr=(Math.pow(bh,1/yrsN)-1)*100; const m=rets.reduce((a,b)=>a+b,0)/rets.length, sd=Math.sqrt(rets.reduce((a,b)=>a+(b-m)*(b-m),0)/rets.length), sharpe=sd?m/sd*Math.sqrt(252):0; const wins=trades.filter(t=>t.ret>0).length;
    const kv=[['Total return',pc((eq-1)*100,1)],['Buy & hold',pc((bh-1)*100,1)],['CAGR',pc(cagr,1)+' vs '+pc(bcagr,1)],['Max drawdown',pc(mdd*100,1)+' vs '+pc(bmdd*100,1)],['Sharpe (rf=0)',sharpe.toFixed(2)],['Trades',trades.length],['Win rate',trades.length?(wins/trades.length*100).toFixed(0)+'%':'–'],['Avg trade',trades.length?pc(trades.reduce((a,b)=>a+b.ret,0)/trades.length):'–'],['Profit factor',btPFt(btPF(trades))],['Time in market',(inPos/(n-1)*100).toFixed(0)+'%'],['Period',rows[0][0]+' → '+rows[n-1][0]]].concat(CB?[['Rules',CB.label]]:[]);
    { const w=[], done=trades.filter(t=>!t.open).length; if(done<30) w.push('only '+done+' closed trades (under 30 is mostly luck)'); if(yrsN<5) w.push(yrsN.toFixed(1)+' years of history, so one kind of market'); if(sym!=='NQ'&&sym!=='ES') w.push('ticker chosen with hindsight'); if(fee<=0) w.push('no trading costs'); kv.push(['How much to trust this',w.length?w.join('; '):'reasonable sample']); }
    $('btKv').innerHTML=kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join(''); const x=rows.map(r=>r[0]);
    window.BBLastRun={src:'BT',sym,label:(STRATS[st]?STRATS[st].n:st),rets:trades.map(t=>t.ret),dates:x,E:E.slice(),H:H.slice()};
    draw('btEq',[{x,y:E,type:'scatter',mode:'lines',name:'Strategy',line:{color:'#ff9f1a',width:1.6}},{x,y:H,type:'scatter',mode:'lines',name:'Buy & hold',line:{color:'#33a1ff',width:1.2}}],{yaxis:{type:EQLOG.type(),gridcolor:'rgba(255,159,26,.12)'}});
    $('btTr').innerHTML=`<thead><tr><th>Entry</th><th>Exit</th><th class="num">Return</th></tr></thead><tbody>${trades.slice(-40).reverse().map(t=>`<tr><td>${t.d0}</td><td>${t.open?'open':t.d1}</td><td class="num ${cls(t.ret)}">${pc(t.ret)}</td></tr>`).join('')||'<tr><td colspan="3" class="gy">'+esc(CB&&CB.diag?CB.diag:'No trades in this period.')+'</td></tr>'}</tbody>`; };
  if(sym==='NQ'||sym==='ES') needFutd(go); else go(); }
let btFirst=true;
function btInit(){ if(btFirst&&$('btStr')){ btFirst=false; $('btStr').value='custom'; btSetRefresh(''); } const sel=$('btSym'); const want=btSyms(); if(sel&&sel.options.length!==want.length){ const keep=sel.value; sel.innerHTML=want.map(s=>`<option>${s}</option>`).join(''); if(keep&&want.includes(keep)) sel.value=keep; } const s=STRATS[$('btStr').value]; $('btAl').textContent=s.a[0]; $('btBl').textContent=s.b[0]; const cu=$('btStr').value==='custom'; $('btRules').style.display=cu?'':'none'; $('btA').parentElement.style.display=cu?'none':''; $('btB').parentElement.style.display=cu?'none':''; }
document.addEventListener('change',e=>{ if(e.target.id==='btStr'){ const s=STRATS[e.target.value]; if(e.target.value!=='custom'){ $('btA').value=s.a[1]; $('btB').value=s.b[1]; } btInit(); } });
document.addEventListener('click',e=>{ if(e.target.id==='btRun') runBT(); });
/* ---- ticker sets for the BT tab ---- */
let BTSETS=LS.get('bt.sets',[]); if(!Array.isArray(BTSETS)) BTSETS=[];
if(!LS.get('bt.sets.seeded',false)){ BTSETS.unshift({name:'Swing v4 universe',t:['AAPL','MSFT','GOOGL','AMZN','NVDA','META','TSLA','PLTR','NBIS','MU','SNDK','AVGO','TSM','SKHY','AMD','ANET','QCOM','IBM','BABA','TCEHY','CSCO','ASML','RTX','BA','ETN','EMR','UNP','UPS','FDX','HON','WM','CAT']}); LS.set('bt.sets',BTSETS); LS.set('bt.sets.seeded',true); }
const btSetMsg=m=>{ const e=$('btSetMsg'); if(e) e.textContent=m||''; };
const btParse=v=>[...new Set(String(v||'').toUpperCase().split(/[\s,;]+/).map(x=>x.replace(/[^A-Z0-9.\-=^]/g,'')).filter(Boolean))];
function btSetRefresh(sel){ const e=$('btSetSel'); if(!e) return; e.innerHTML='<option value="">Load a saved set…</option>'+BTSETS.map((q,i)=>`<option value="${i}">${esc(q.name)} (${q.t.length})</option>`).join(''); if(sel!==undefined) e.value=String(sel); }
function btRowsFor(sym,yrs){ return new Promise((res,rej)=>{ const cut=r=>{ if(!r) return r; if(yrs){ const d=new Date(); d.setFullYear(d.getFullYear()-yrs); const cs=d.toISOString().slice(0,10); r=r.filter(x=>x[0]>=cs); } return r; };
  if(sym==='NQ'||sym==='ES'){ needFutd(()=>res(cut(window.FUTD&&FUTD[sym]))); return; }
  const f=daily(sym); if(f) return res(cut(f));
  if(!window.BBRows) return rej(new Error('no data'));
  window.BBRows(sym).then(r=>res(cut(r)),rej); }); }
const btPF=tr=>{ const gw=tr.filter(x=>x.ret>0).reduce((a,x)=>a+x.ret,0), gl=-tr.filter(x=>x.ret<=0).reduce((a,x)=>a+x.ret,0); return gl>0?gw/gl:(gw>0?Infinity:null); };
const btPFt=v=>v==null?'–':(v===Infinity?'∞':v.toFixed(2));
function btCurve(E,rows){ const n=E.length, rets=[]; for(let i=1;i<n;i++) rets.push(E[i]/E[i-1]-1); let peak=1,mdd=0; for(const v of E){ peak=Math.max(peak,v); mdd=Math.min(mdd,v/peak-1); }
  const m=rets.reduce((a,b)=>a+b,0)/(rets.length||1), sd=Math.sqrt(rets.reduce((a,b)=>a+(b-m)*(b-m),0)/(rets.length||1)), yrs=n/252, last=E[n-1];
  return {ret:(last-1)*100,cagr:last>0&&yrs>0?(Math.pow(last,1/yrs)-1)*100:null,mdd:mdd*100,sharpe:sd?m/sd*Math.sqrt(252):0}; }
function btStats(rows,st,A,B,fee){ if(!rows||rows.length<60) return null; const n=rows.length; let E=[1],H=[1],trades=[],inPos=0;
  if(st==='custom'){ const CB=window.BBCustomBT(rows,fee); E=CB.E.slice(); trades=CB.trades; inPos=CB.inPos; let bh=1; for(let i=1;i<n;i++){ bh*=rows[i][4]/rows[i-1][4]; H.push(bh); } }
  else { const pos=btSignal(rows,st,A,B); let eq=1,bh=1,open=null; for(let i=1;i<n;i++){ const r=rows[i][4]/rows[i-1][4]-1, p=pos[i-1], turn=Math.abs(p-(i>=2?pos[i-2]:0)); eq*=1+p*r-turn*fee; bh*=1+r; E.push(eq); H.push(bh); inPos+=p; }
    for(let i=0;i<n;i++){ if(pos[i]&&!open) open={p0:rows[i][4]}; else if(!pos[i]&&open){ trades.push({ret:(rows[i][4]/open.p0-1)*100-2*fee*100}); open=null; } } if(open) trades.push({ret:(rows[n-1][4]/open.p0-1)*100-fee*100}); }
  const c=btCurve(E), b=btCurve(H), w=trades.filter(x=>x.ret>0).length, rs=trades.map(x=>x.ret);
  return {n:trades.length,win:trades.length?w/trades.length*100:null,avg:trades.length?rs.reduce((a,x)=>a+x,0)/trades.length:null,best:trades.length?Math.max(...rs):null,worst:trades.length?Math.min(...rs):null,pf:btPF(trades),trades,
    ret:c.ret,cagr:c.cagr,sharpe:c.sharpe,mdd:c.mdd,bh:b.ret,bcagr:b.cagr,bmdd:b.mdd,tim:inPos/(n-1)*100,E,H,d:rows.map(r=>r[0])}; }
function btCombine(list,key){ const dates=[...new Set(list.flatMap(o=>o.s.d))].sort(), out=[]; const idx=list.map(()=>0), last=list.map(()=>1);
  for(const d of dates){ let sum=0; list.forEach((o,k)=>{ const D=o.s.d; while(idx[k]<D.length&&D[idx[k]]<=d){ last[k]=o.s[key][idx[k]]; idx[k]++; } sum+=last[k]; }); out.push(sum/list.length); } return {dates,E:out}; }
function runSet(){ const tk=btParse($('btSetTk').value); if(!tk.length){ btSetMsg('Type or load some tickers first.'); return; }
  const st=$('btStr').value, A=+$('btA').value, B=+$('btB').value, fee=(+$('btFee').value||0)/10000, yrs=+$('btRange').value;
  if(st==='custom'&&!window.BBCustomBT){ btSetMsg('The custom rule builder did not load (entry.js).'); return; }
  $('btSetBox').style.display=''; const out=[], tb=$('btSetTb'); btSetMsg('Running '+tk.length+' tickers…');
  const head='<thead><tr><th>Ticker</th><th class="num">Trades</th><th class="num">Win rate</th><th class="num">Avg trade</th><th class="num">Best</th><th class="num">Worst</th><th class="num">Profit factor</th><th class="num">Total return</th><th class="num">CAGR</th><th class="num">Buy &amp; hold</th><th class="num">B&amp;H CAGR</th><th class="num">Max DD</th><th class="num">B&amp;H DD</th><th class="num">Sharpe</th><th class="num">Time in mkt</th><th>Period</th></tr></thead>';
  const draw1=(final)=>{ const ok=out.filter(o=>o.s);
    tb.innerHTML=head+'<tbody>'+out.map(o=>o.s?`<tr><td>${esc(o.t)}</td><td class="num">${o.s.n}</td><td class="num">${o.s.win==null?'–':o.s.win.toFixed(0)+'%'}</td><td class="num ${cls(o.s.avg)}">${pc(o.s.avg)}</td><td class="num">${pc(o.s.best,1)}</td><td class="num">${pc(o.s.worst,1)}</td><td class="num">${btPFt(o.s.pf)}</td><td class="num ${cls(o.s.ret)}">${pc(o.s.ret,1)}</td><td class="num">${pc(o.s.cagr,1)}</td><td class="num">${pc(o.s.bh,1)}</td><td class="num">${pc(o.s.bcagr,1)}</td><td class="num">${pc(o.s.mdd,1)}</td><td class="num">${pc(o.s.bmdd,1)}</td><td class="num">${o.s.sharpe.toFixed(2)}</td><td class="num">${o.s.tim.toFixed(0)}%</td><td class="gy">${o.s.d[0]} → ${o.s.d[o.s.d.length-1]}</td></tr>`:`<tr><td>${esc(o.t)}</td><td colspan="15" class="gy">${esc(o.err||'not enough data')}</td></tr>`).join('')+'</tbody>';
    if(!ok.length) return;
    const all=ok.flatMap(o=>o.s.trades), CS=btCombine(ok,'E'), CH=btCombine(ok,'H'), c=btCurve(CS.E), b=btCurve(CH.E), w=all.filter(x=>x.ret>0).length, avg=all.length?all.reduce((a,x)=>a+x.ret,0)/all.length:null;
    const kv=[['Tickers run',ok.length+' of '+out.length],['Total trades',all.length],['Win rate',all.length?(w/all.length*100).toFixed(0)+'%':'–'],['Avg trade',pc(avg)],['Profit factor',btPFt(btPF(all))],['Best / worst trade',all.length?pc(Math.max(...all.map(x=>x.ret)),1)+' / '+pc(Math.min(...all.map(x=>x.ret)),1):'–'],
      ['Total return (equal weight)',pc(c.ret,1)],['Buy & hold (equal weight)',pc(b.ret,1)],['CAGR',pc(c.cagr,1)+' vs '+pc(b.cagr,1)],['Max drawdown',pc(c.mdd,1)+' vs '+pc(b.mdd,1)],['Sharpe (rf=0)',c.sharpe.toFixed(2)],['Avg time in market',(ok.reduce((a,o)=>a+o.s.tim,0)/ok.length).toFixed(0)+'%']];
    $('btSetKv').innerHTML=kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
    const tr=[{x:CS.dates,y:CS.E,type:'scatter',mode:'lines',name:'Set (equal weight)',line:{color:'#ff9f1a',width:2.2}},{x:CH.dates,y:CH.E,type:'scatter',mode:'lines',name:'Buy & hold (equal weight)',line:{color:'#33a1ff',width:1.6}}];
    ok.forEach(o=>tr.push({x:o.s.d,y:o.s.E,type:'scatter',mode:'lines',name:o.t,line:{width:.8},opacity:.45,visible:'legendonly'}));
    draw('btSetEq',tr,{yaxis:{type:EQLOG.type(),gridcolor:'rgba(255,159,26,.12)'}}); };
  (async()=>{ for(const t of tk){ try{ const rows=await btRowsFor(t,yrs); out.push({t,s:btStats(rows,st,A,B,fee)}); }catch(e){ out.push({t,err:/forbidden|fetch|Failed|NetworkError/i.test(String(e&&e.message))?'not in your feed and the data helper is not reachable (restart the updater)':String(e&&e.message||e)}); } draw1(); }
    btSetMsg('Done. The set curve gives each ticker an equal share of the money. Click a ticker in the chart legend to show its own curve.'); })(); }
function btSetSave(){ const name=($('btSetName').value||'').trim(), t=btParse($('btSetTk').value); if(!name){ btSetMsg('Give the set a name first.'); return; } if(!t.length){ btSetMsg('Add some tickers first.'); return; }
  const i=BTSETS.findIndex(q=>q.name.toLowerCase()===name.toLowerCase()); const it={name,t}; if(i>=0) BTSETS[i]=it; else BTSETS.push(it); LS.set('bt.sets',BTSETS); btSetRefresh(BTSETS.indexOf(it)); btSetMsg((i>=0?'Updated "':'Saved "')+name+'".'); }
document.addEventListener('click',e=>{ const id=e.target.id; if(id==='btSetRun') runSet(); else if(id==='btSetSave') btSetSave(); else if(id==='btSetDel'){ const v=$('btSetSel').value; if(v===''){ btSetMsg('Pick a set to delete.'); return; } const q=BTSETS.splice(+v,1)[0]; LS.set('bt.sets',BTSETS); btSetRefresh(''); btSetMsg('Deleted "'+q.name+'".'); } });
document.addEventListener('change',e=>{ if(e.target.id==='btSetSel'&&e.target.value!==''){ const q=BTSETS[+e.target.value]; if(q){ $('btSetTk').value=q.t.join(', '); $('btSetName').value=q.name; btSetMsg('Loaded "'+q.name+'".'); } } });
document.addEventListener('keydown',e=>{ if(e.target&&(e.target.id==='btSetTk'||e.target.id==='btSetName')) e.stopPropagation(); },true);


/* ================= NEWS & CALENDAR ================= */
addPage('news','NEWS · Calendar & headlines','Upcoming macro releases and earnings for your holdings, plus a rolling headline feed.',`<div class="pg"><div class="row3"><div class="box"><h2>Next macro event</h2><div class="in"><div class="cd" id="nwCd">–</div><div id="nwWhat" class="gy"></div></div></div><div class="box"><h2>Next earnings (holdings)</h2><div class="in"><div class="cd" id="nwEc">–</div><div id="nwEw" class="gy"></div></div></div><div class="box"><h2>Feed</h2><div class="in" id="nwFeed" class="gy"></div></div></div><div class="row2"><div class="box"><h2>Calendar · next 60 days</h2><div class="scroll" style="max-height:560px"><table id="nwCal"></table></div></div><div class="box"><h2>Headlines</h2><div style="padding:6px 8px;display:flex;gap:8px"><input id="nwQ" placeholder="filter: ticker or word" style="flex:1"><label><input type="checkbox" id="nwHeld"> holdings only</label></div><div class="scroll" style="max-height:520px" id="nwList"></div></div></div></div>`);
function renderNews(){ const it=calItems(60); const mac=it.filter(i=>i.kind!=='earn'), ea=it.filter(i=>i.kind==='earn'&&held().includes(i.exp));
  const m=mac[0]; if(m){ $('nwCd').textContent=m.n===0?'TODAY':m.n+' DAYS'; $('nwWhat').textContent=`${m.name} · ${dShort(m.date)} ${m.time}`; } const e=ea[0]; if(e){ $('nwEc').textContent=e.n===0?'TODAY':e.n+' DAYS'; $('nwEw').textContent=`${e.name} · ${dShort(e.date)} ${e.time}`; }
  $('nwCal').innerHTML=`<thead><tr><th>Date</th><th>Time</th><th>Event</th><th class="num">In</th></tr></thead><tbody>${it.map(i=>`<tr><td class="${i.n<=3?'yl':''}">${dShort(i.date)}</td><td class="gy">${i.time}</td><td class="${i.kind==='earn'?'bl':''}"><b>${esc(i.name)}</b></td><td class="num">${i.n===0?'today':i.n+'d'}</td></tr>`).join('')}</tbody>`;
  const q=$('nwQ').value.trim().toLowerCase(), ho=$('nwHeld').checked, hs=held(); let n=newsItems(); if(q) n=n.filter(i=>(i.title+' '+(i.sym||'')+' '+(i.src||'')).toLowerCase().includes(q)); if(ho) n=n.filter(i=>hs.includes(i.sym)||hs.some(s=>new RegExp('\\b'+s+'\\b').test(i.title)));
  $('nwList').innerHTML=n.length?n.map(i=>`<div class="nl"><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><small><span class="am">${agoStr(i.t)} ago</span> · ${esc(i.src||'')}${i.sym?' · <b class="yl">'+esc(i.sym)+'</b>':''}</small></div>`).join(''):(newsItems().length?'<div class="empty">No headlines match.</div>':NEWS_EMPTY);
  const N=window.NEWS; $('nwFeed').innerHTML=N&&N.updated?`${newsItems().length} headlines<br><span class="gy">updated ${new Date(N.updated).toLocaleTimeString()}</span>`:'<span class="gy">news-data.js not found yet</span>'; }
document.addEventListener('input',e=>{ if(e.target.id==='nwQ') renderNews(); }); document.addEventListener('change',e=>{ if(e.target.id==='nwHeld') renderNews(); });

/* ================= QUOTE screen (DES) ================= */
const dlg=document.createElement('dialog'); dlg.id='bbQ'; dlg.tabIndex=-1; document.body.appendChild(dlg);
dlg.addEventListener('click',e=>{ if(e.target===dlg||e.target.classList.contains('x')) dlg.close(); const b=e.target.closest('[data-q]'); if(b){ const s=dlg.dataset.sym; dlg.close(); if(b.dataset.q==='risk'){ showTab('risk'); $('rkSym').value=s; rkLoad(); } if(b.dataset.q==='bt'){ showTab('bt'); btInit(); $('btSym').value=s; runBT(); } if(b.dataset.q==='news'){ showTab('news'); $('nwQ').value=s; renderNews(); } } });
function openQuote(sym){ const q=quote(sym); if(!q) return false; const c=q.a.map(r=>r[4]), a=q.a, n=c.length; const s20=sma(c,20),s50=sma(c,50),s200=sma(c,200), r14=rsi(c).pop(), at=atr(a,14); const hi=Math.max(...c.slice(-252)), lo=Math.min(...c.slice(-252));
  const lr=[]; for(let i=Math.max(1,n-20);i<n;i++) lr.push(Math.log(c[i]/c[i-1])); const m=lr.reduce((x,y)=>x+y,0)/lr.length, vol=Math.sqrt(lr.reduce((x,y)=>x+(y-m)*(y-m),0)/lr.length)*Math.sqrt(252)*100;
  const h=held().includes(sym)?pfHeld(sym):null, e=nextEarn(sym); const dist=(v)=>v?pc((c[n-1]/v-1)*100,1):'–';
  const kv=[['Last',nf(q.last)],['1D',pc(q.pct)],['5D',pc(retN(a,5))],['1M',pc(retN(a,21))],['3M',pc(retN(a,63))],['YTD',pc(retYtd(a))],['1Y',pc(retN(a,252))],['52w high',nf(hi)+' ('+pc((q.last/hi-1)*100,1)+')'],['52w low',nf(lo)+' ('+pc((q.last/lo-1)*100,1)+')'],['RSI 14',r14==null?'–':r14.toFixed(0)],['ATR 14',at?nf(at)+' ('+nf(at/q.last*100,1)+'%)':'–'],['20d volatility',nf(vol,0)+'% ann.'],['vs SMA 20',dist(s20[n-1])],['vs SMA 50',dist(s50[n-1])],['vs SMA 200',dist(s200[n-1])],['Next earnings',e?dShort(e.date)+' ('+e.n+'d)':'–']];
  if(h) kv.push(['You hold',nf(h.qty,2)+' @ '+nf(h.cost/h.qty)],['Open P/L',(q.last*h.qty-h.cost>=0?'+':'')+'$'+nf(q.last*h.qty-h.cost)]);
  dlg.dataset.sym=sym; dlg.innerHTML=`<div class="hd"><span style="font-size:18px">${esc(sym)}</span><span>${nf(q.last)}</span><span>${pc(q.pct)}</span><span>${q.date}</span><button class="x">ESC ✕</button></div><div class="bd"><div class="acts"><button data-q="risk">RISK calc</button><button data-q="bt">BACKTEST</button><button data-q="news">NEWS</button></div><div id="qChart" style="height:340px"></div><div class="kv">${kv.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div></div>`;
  if(!dlg.open) dlg.showModal(); dlg.focus();
  const k=Math.min(n,260), x=a.slice(-k).map(r=>r[0]);
  draw('qChart',[{type:'candlestick',x,open:a.slice(-k).map(r=>r[1]),high:a.slice(-k).map(r=>r[2]),low:a.slice(-k).map(r=>r[3]),close:a.slice(-k).map(r=>r[4]),increasing:{line:{color:'#3dff7a'}},decreasing:{line:{color:'#ff3b30'}},name:sym},{x,y:s50.slice(-k),type:'scatter',mode:'lines',name:'SMA 50',line:{color:'#ff9f1a',width:1.2}},{x,y:s200.slice(-k),type:'scatter',mode:'lines',name:'SMA 200',line:{color:'#33a1ff',width:1.2}}],{xaxis:{rangeslider:{visible:false},gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:12,t:10,b:28}}); return true; }

/* ================= command line ================= */
const TABMAP={MON:'mon',HOME:'mon',BRIEF:'brief',GEX:'gex',FUT:'futures',FUTURES:'futures',IND:'indicators',ALR:'alerts',ALERTS:'alerts',PORT:'portfolio',SWING:'swing',JRNL:'journal',JOURNAL:'journal',LEARN:'learn',LIB:'library',LIBRARY:'library',HEAT:'heat',MAP:'heat',SPRD:'sprd',SPREAD:'sprd',BASIS:'sprd',SEAS:'seas',RISK:'risk',SIZE:'risk',BT:'bt',BACKTEST:'bt',NEWS:'news',CAL:'news',N:'news'};
const FEEDOF={NQ:'QQQ',ES:'SPY',YM:'DIA',MCL:'USO',QQQ:'QQQ',SPY:'SPY',SPX:'SPX',DIA:'DIA',USO:'USO'};
let T25=null; function top25(s){ const D=window.TOP500; if(!D||!D.rows) return null; if(!T25||T25.n!==D.rows.length){ T25={n:D.rows.length,m:new Map()}; D.rows.forEach(r=>{ T25.m.set(r[1],r); (r[6]||[]).forEach(x=>T25.m.set(x,r)); }); } return T25.m.get(s)||null; }
function runCmd(raw){ const t=raw.trim().replace(/^\/+/,'').toUpperCase().replace(/<GO>/g,'').split(/\s+/).filter(Boolean); if(!t.length) return true; const a=t[0], b=t[1]||'';
  if(a==='HELP'||a==='?'){ toggleHelp(true); return true; }
  if(a==='MUTE'){ setMute(true); return true; } if(a==='UNMUTE'){ setMute(false); return true; } if(a==='RESET'){ monResetLayout(); return true; }
  if((a==='RISK'||a==='SIZE')&&b){ showTab('risk'); $('rkSym').value=b; rkLoad(); return true; }
  if((a==='BT'||a==='BACKTEST')&&b){ showTab('bt'); btInit(); const o=[...$('btSym').options].find(x=>x.value===b); if(o) $('btSym').value=b; const sm={SMA:'smax',RSI:'rsi',DON:'don',PULL:'pull'}[t[2]]; if(sm){ $('btStr').value=sm; $('btStr').dispatchEvent(new Event('change',{bubbles:true})); } runBT(); return true; }
  if(a==='NEWS'&&b){ showTab('news'); $('nwQ').value=b; renderNews(); return true; }
  if(a==='START'&&window.bbSetStart){ bbSetStart(b?(TABMAP[b]||b.toLowerCase()):null); return true; }
  if((a==='CH'||a==='CHART'||a==='SPOT')&&b&&window.bbSpot){ bbSpot(b); return true; }
  if(TABMAP[a]&&!b){ showTab(TABMAP[a]); return true; }
  if(a==='MCL'&&b!=='GEX'&&window.bbSpot){ bbSpot('MCL'); return true; }
  if(FEEDOF[a]||['NQ','ES','YM'].includes(a)){ const fn=b; if(fn==='GEX'||fn===''&&FEEDOF[a]&&!['NQ','ES','YM'].includes(a)){ showTab('gex'); const bt=[...document.querySelectorAll('#gxSeg button')].find(x=>x.dataset.v===FEEDOF[a]); if(bt) bt.click(); return true; }
    if(['NQ','ES','YM'].includes(a)){ showTab('futures'); return true; } if(fn==='CHART'||fn==='GP'){ showTab('futures'); return true; } }
  if(daily(a)){ openQuote(a); if(b==='RISK'){ dlg.close(); showTab('risk'); $('rkSym').value=a; rkLoad(); } if(b==='BT'){ dlg.close(); showTab('bt'); btInit(); $('btSym').value=a; runBT(); } if(b==='NEWS'){ dlg.close(); showTab('news'); $('nwQ').value=a; renderNews(); } return true; }
  if(window.bbSpot&&top25(a)){ bbSpot(a); return true; }   /* any ticker in the Top 2500 list opens its chart */
  return false; }
const SUG=[...Object.keys(TABMAP).filter(k=>!['HOME','MAP','SIZE','SPREAD','BASIS','CAL','N','FUTURES','JOURNAL','ALERTS','LIBRARY','BACKTEST'].includes(k)).map(k=>[k,'screen']),['HELP','commands'],['MUTE','sound off'],['UNMUTE','sound on'],['RESET','reset MON layout']];
const cmd=$('bbCmd'), sug=document.createElement('div'); sug.id='bbSug'; document.body.appendChild(sug); let sel=-1, cur=[];
function suggest(){ const v=cmd.value.trim().toUpperCase().split(/\s+/)[0]||''; if(!v){ sug.style.display='none'; return; } const syms=allSyms().concat(['NQ','ES','YM','MCL','QQQ','SPY','SPX','DIA','USO']); const all=[...SUG,...[...new Set(syms)].map(s=>[s,daily(s)?'quote':'screen'])]; cur=all.filter(x=>x[0].startsWith(v)); { const seen=new Set(cur.map(x=>x[0])); const D=window.TOP500; if(D&&D.rows) for(const r of D.rows){ if(cur.length>=10) break; if(!seen.has(r[1])&&(r[1].startsWith(v)||r[2].toUpperCase().startsWith(v))){ cur.push([r[1],r[2].slice(0,24)+' · top 2500']); seen.add(r[1]); } } } cur=cur.slice(0,10); sel=-1; sug.innerHTML=cur.map((x,i)=>`<div data-i="${i}">${x[0]}<small>${x[1]}</small></div>`).join(''); sug.style.display=cur.length?'block':'none'; }
if(cmd){ cmd.addEventListener('input',suggest); cmd.addEventListener('keydown',e=>{ if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(!cur.length) return; sel=(sel+(e.key==='ArrowDown'?1:-1)+cur.length)%cur.length; [...sug.children].forEach((c,i)=>c.classList.toggle('sel',i===sel)); } else if(e.key==='Tab'&&cur.length){ e.preventDefault(); cmd.value=cur[Math.max(sel,0)][0]+' '; suggest(); } else if(e.key==='Enter'){ if(sel>=0&&cur[sel]&&cmd.value.trim().split(/\s+/).length===1) cmd.value=cur[sel][0]; const ok=runCmd(cmd.value); if(ok){ cmd.value=''; cmd.blur(); sug.style.display='none'; } else { cmd.style.color='#ff3b30'; setTimeout(()=>cmd.style.color='',700); } } else if(e.key==='Escape'){ cmd.blur(); sug.style.display='none'; } });
  cmd.addEventListener('blur',()=>setTimeout(()=>sug.style.display='none',150)); sug.addEventListener('mousedown',e=>{ const d=e.target.closest('[data-i]'); if(d){ cmd.value=cur[+d.dataset.i][0]+' '; cmd.focus(); suggest(); } });
  cmd.placeholder='type a ticker or screen: AAPL, QQQ GEX, HEAT, RISK NVDA, BT SPY, HELP'; }
document.addEventListener('click',e=>{ const g=e.target.closest('[data-go]'); if(g&&!e.target.closest('#bbQ')){ runCmd(g.dataset.go); } });

/* help overlay */
const help=document.createElement('div'); help.id='bbHelp'; help.innerHTML=`<h3>QUANT DESK · HELP (Esc to close)</h3>
<p><b class="am">Command line</b> (press <code>/</code> to focus): <code>AAPL</code> quote screen · <code>QQQ GEX</code> GEX levels for that feed · <code>NQ</code> futures charts · <code>HEAT</code> · <code>SPRD</code> · <code>SEAS</code> · <code>NEWS</code> · <code>RISK NVDA</code> · <code>BT SPY RSI</code> (strategies: SMA, RSI, DON, PULL) · <code>MUTE</code>/<code>UNMUTE</code> · <code>RESET</code> (MON layout) · plus the old screens: GEX, FUT, IND, ALR, PORT, SWING, JRNL, LEARN, LIB, BRIEF</p>
<p><b class="am">Function keys</b>: F1 MON · F2 GEX · F3 FUT · F4 HEAT · F5 NEWS · F6 ALR · F7 PORT · F8 SWING · F9 RISK · F10 BT &nbsp;|&nbsp; Shift+F1 BRIEF · F2 SPRD · F3 SEAS · F4 IND · F5 JRNL · F6 LEARN · F7 LIB · F8 PY</p>
<p><b class="am">On the futures screen</b> (when not typing): <code>G</code> my GEX levels · <code>S</code> per-strike bars · <code>P</code> past days' levels · <code>R</code> real futures candles · <code>F</code> fill gaps · <code>1</code>–<code>9</code> toggle the quick indicators (MA, VWAP...) in order · <code>A</code> auto-refresh</p>
<p><b class="am">MON</b>: drag a panel header to reorder, ◂ ▸ for width, drag the bottom edge for height. RESET puts it back.</p>
<p><b class="am">Getting around</b>: <b>Ctrl+K</b> finds a tab by name (Enter opens the first match), <b>&#96;</b> (the key under Esc) flips back to the tab you were just on, <b>[</b> and <b>]</b> step to the previous and next tab. Click a sidebar heading to fold that group away.</p>
<p><b class="am">Sound</b>: a tone plays when a new GEX alert arrives (call wall high tone, put wall low tone, flip double beep). Browsers only allow sound after you click or press a key once on the page.</p>`;
document.body.appendChild(help); function toggleHelp(v){ help.style.display=v?'block':'none'; }

/* ================= sound alerts ================= */
let MUTED=LS.get('bb-mute',false), AC=null, lastSnd=LS.get('bb-snd',0);
const audioOk=()=>{ try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); if(AC.state==='suspended') AC.resume(); return true; }catch(e){ return false; } };
['click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{ if(!AC) audioOk(); },{once:false,passive:true}));
function beep(freq,dur,when=0,vol=.18){ if(!AC||AC.state!=='running') return; const o=AC.createOscillator(), g=AC.createGain(); o.type='square'; o.frequency.value=freq; g.gain.value=vol; o.connect(g); g.connect(AC.destination); const t=AC.currentTime+when; g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+dur); o.start(t); o.stop(t+dur+.02); }
function tone(kind){ if(MUTED) return; audioOk(); if(/call/.test(kind)){ beep(880,.15); beep(1175,.2,.17); } else if(/put/.test(kind)){ beep(330,.2); beep(247,.25,.22); } else { beep(660,.1); beep(660,.1,.16); beep(880,.15,.32); } }
function setMute(v){ MUTED=v; LS.set('bb-mute',v); const b=$('bbMute'); if(b) b.textContent=v?'🔇 MUTED':'🔊 SOUND'; }
function checkSound(){ const ev=((window.ALERTS&&ALERTS.events)||[]).filter(e=>e.kind!=='info'); if(!ev.length) return; const mx=Math.max(...ev.map(e=>e.t)); if(!lastSnd){ lastSnd=mx; LS.set('bb-snd',mx); return; } const fresh=ev.filter(e=>e.t>lastSnd&&now()-e.t<1800); if(fresh.length){ lastSnd=mx; LS.set('bb-snd',mx); tone(fresh[fresh.length-1].kind); const s=$('bbStat'); if(s){ s.style.background='#400'; setTimeout(()=>s.style.background='#000',1500); } } }

/* ================= status bar ================= */
const bar=document.createElement('div'); bar.id='bbStat'; bar.innerHTML=`<div><span class="sess" id="stSess">–</span><span id="stET"></span></div><div><span class="dot" id="dLive"></span>LIVE <span id="stLive">–</span></div><div><span class="dot" id="dPx"></span>PRICES <span id="stPx">–</span></div><div><span class="dot" id="dNews"></span>NEWS <span id="stNews">–</span></div><div><span class="dot" id="dAlr"></span>ALERTS <span id="stAlr">–</span></div><div>NEXT REFRESH <span id="stNext">–</span>s</div><div class="sp"></div><button id="bbMute"></button><button id="bbHelpB">? HELP</button><button id="bbReset">RESET MON</button>`;
document.body.appendChild(bar);
$('bbMute').onclick=()=>{ audioOk(); setMute(!MUTED); if(!MUTED) tone('flip'); }; $('bbHelpB').onclick=()=>toggleHelp(help.style.display!=='block'); $('bbReset').onclick=monResetLayout; setMute(MUTED);
function age(iso){ if(!iso) return null; return Math.round((Date.now()-new Date(iso))/1000); }
function setDot(id,a,ok,warn){ const d=$(id); d.className='dot '+(a==null?'bad':a<=ok?'ok':a<=warn?'warn':'bad'); }
const fa = a => a==null?'n/a':a<90?a+'s':a<5400?Math.round(a/60)+'m':Math.round(a/3600)+'h';
function tickStatus(){ const t=now(), v=etx(t); const d=new Date(), wd=new Date(v.date+'T12:00:00').getDay(); let s='CLOSED'; if(wd>=1&&wd<=5){ if(v.min>=240&&v.min<570) s='PRE'; else if(v.min>=570&&v.min<960) s='OPEN'; else if(v.min>=960&&v.min<1200) s='POST'; }
  $('stSess').textContent=s; $('stSess').className='sess '+s; $('stET').textContent=`${v.h}:${v.mi} ET`;
  const L=window.LIVE, a=L&&!L.demo?age(L.updated):null; $('stLive').textContent=fa(a); setDot('dLive',a,s==='CLOSED'?900:60,s==='CLOSED'?3600:300);
  const pa=age(window.PRICES_FEED&&PRICES_FEED.updated); $('stPx').textContent=fa(pa); setDot('dPx',pa,s==='CLOSED'?900:420,s==='CLOSED'?7200:1800);
  const na=age(window.NEWS&&NEWS.updated); $('stNews').textContent=fa(na); setDot('dNews',na,1500,7200);
  const al=window.ALERTS&&ALERTS.updated?age(ALERTS.updated):null; const nEv=((window.ALERTS&&ALERTS.events)||[]).filter(e=>e.kind!=='info'&&now()-e.t<3600).length; $('stAlr').textContent=nEv?nEv+' in last hr':'quiet'; setDot('dAlr',al,3600*12,3600*48);
  try{ $('stNext').textContent=Math.max(0,Math.round((nextRefresh-Date.now())/1000)); }catch(e){ $('stNext').textContent='–'; } }

/* ================= clock + tape + F-keys ================= */
const FK=['mon','gex','futures','heat','news','alerts','portfolio','swing','risk','bt']; const SFK=['brief','sprd','seas','indicators','journal','learn','library'];
const KEYN={mon:'F1',gex:'F2',futures:'F3',heat:'F4',news:'F5',alerts:'F6',portfolio:'F7',swing:'F8',risk:'F9',bt:'F10',brief:'⇧F1',sprd:'⇧F2',seas:'⇧F3',indicators:'⇧F4',journal:'⇧F5',learn:'⇧F6',library:'⇧F7'};
/* build nav: new tabs */
const nav1=NAV.querySelector('[data-tab="brief"]');
addTab('mon','MON · Monitor','[data-tab="brief"]',IC); addTab('heat','HEAT · Heatmap','[data-tab="indicators"]',IC); addTab('sprd','SPRD · Spreads','[data-tab="indicators"]',IC); addTab('seas','SEAS · Seasonality','[data-tab="indicators"]',IC); addTab('news','NEWS · Calendar','[data-tab="alerts"]',IC);
addTab('risk','RISK · Sizing','[data-tab="journal"]',IC); addTab('bt','BT · Backtest','[data-tab="journal"]',IC);
NAV.querySelectorAll('.tab .fk').forEach(x=>x.remove());
NAV.querySelectorAll('.tab').forEach(t=>{ const k=KEYN[t.dataset.tab]; if(k){ const s=document.createElement('span'); s.className='fk'; s.textContent=k; t.appendChild(s); } });
document.querySelector('#bbBar .hint').textContent='F1 MON · F2 GEX · F3 FUT · F4 HEAT · F5 NEWS · F6 ALR · F7 PORT · F8 SWING · F9 RISK · F10 BT · / command · HELP';
const clk=$('bbClk'); const tick=()=>{ const d=new Date(); clk.textContent=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'2-digit',year:'numeric'}).toUpperCase()+'  '+d.toLocaleTimeString('en-US',{hour12:false}); }; tick(); setInterval(tick,1000);
function tape(){ const parts=[]; for(const k of ['NQ','ES','YM','MCL']){ const q=liveQ(k); if(q) parts.push(`<span><b>${k}</b>${nf(q.last)} <i class="${q.pct>=0?'u':'d'}" style="font-style:normal">${pc(q.pct)}</i></span>`); }
  for(const [sym] of BRIEF){ const x=levelsFor(sym); if(x){ const g=x.g,r=x.r; parts.push(`<span><b>${x.fut} GEX</b>flip ${g.flip?nf(g.flip*r,0):'–'} · CW <i class="u" style="font-style:normal">${nf(g.callWall*r,0)}</i> · PW <i class="d" style="font-style:normal">${nf(g.putWall*r,0)}</i></span>`); } }
  const qs=allSyms().map(quote).filter(Boolean).sort((a,b)=>Math.abs(b.pct)-Math.abs(a.pct)).slice(0,10); for(const q of qs) parts.push(`<span><b>${q.sym}</b>${nf(q.last)} <i class="${q.pct>=0?'u':'d'}" style="font-style:normal">${pc(q.pct)}</i></span>`);
  const n=newsItems()[0]; if(n) parts.push(`<span><b>NEWS</b>${esc(n.title)}</span>`);
  if(parts.length){ const h=parts.join(''); const trk=$('bbTrk'); if(trk.dataset.h!==h){ trk.dataset.h=h; trk.innerHTML=h+h; } } }
document.addEventListener('keydown',e=>{ const tg=(document.activeElement||{}).tagName||'', typing=/INPUT|TEXTAREA|SELECT/.test(tg);
  const m=/^F(\d+)$/.exec(e.key); if(m){ const n=+m[1]; const list=e.shiftKey?SFK:FK; if(n>=1&&n<=list.length&&n<=10){ e.preventDefault(); showTab(list[n-1]); return; } }
  if(e.key==='Escape'){ toggleHelp(false); return; }
  if(typing||e.ctrlKey||e.metaKey||e.altKey) return;
  if(e.key==='/'){ e.preventDefault(); cmd.focus(); return; } if(e.key==='?'){ toggleHelp(true); return; }
  const fp=$('page-futures'); if(fp&&fp.classList.contains('active')){ const map={g:'fGex',s:'fStrikes',p:'fPast',r:'fReal',f:'fFill',a:'fAuto'}; const id=map[e.key.toLowerCase()]; if(id&&$(id)){ $(id).checked=!$(id).checked; $(id).dispatchEvent(new Event('change',{bubbles:true})); if(id==='fAuto'&&$(id).checked) reloadLive(true); return; }
    if(/^[1-9]$/.test(e.key)){ const b=document.querySelectorAll('#indSeg button')[+e.key-1]; if(b){ b.click(); return; } } } });

/* ================= page rendering hooks ================= */
const _show=window.showTab; // wrap showTab (function declaration in the main script)
const PAGE_RENDER={mon:()=>renderMon(true),heat:renderHeat,sprd:renderSprd,seas:renderSeas,risk:renderRisk,bt:btInit,news:renderNews};
window.BB={tone:(typeof tone!=='undefined'?tone:null),liveQ:(typeof liveQ!=='undefined'?liveQ:null),quote:(typeof quote!=='undefined'?quote:null),allSyms:(typeof allSyms!=='undefined'?allSyms:null),UNI:(typeof UNI!=='undefined'?UNI:null),openQuote:(typeof openQuote!=='undefined'?openQuote:null),levelsFor:(typeof levelsFor!=='undefined'?levelsFor:null),addPage,addTab,PAGE_RENDER,TABMAP,SFK,KEYN,SUG,daily,needFutd,esc:(typeof esc!=='undefined'?esc:null),btStats:(typeof btStats!=='undefined'?btStats:null),btRowsFor:(typeof btRowsFor!=='undefined'?btRowsFor:null),btSyms:(typeof btSyms!=='undefined'?btSyms:null),btSignal:(typeof btSignal!=='undefined'?btSignal:null),STRATS:(typeof STRATS!=='undefined'?STRATS:null),MACRO_EXTRA:(typeof MACRO_EXTRA!=='undefined'?MACRO_EXTRA:[]),ALR_MUTED:()=>(typeof MUTED!=='undefined'?MUTED:false),beep:(typeof beep!=='undefined'?beep:null)};
window.showTab=function(name){ _show(name); if(PAGE_RENDER[name]) try{ PAGE_RENDER[name](); }catch(e){ console.error(name,e); } if(name==='mon') setTimeout(()=>{ monChart(); resizeCharts(); },60); if(name==='news'||name==='mon') loadNews(); setTimeout(()=>{ try{ bbForcePan(); }catch(e){} },300); setTimeout(()=>{ try{ bbForcePan(); }catch(e){} },1500); };
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>window.showTab(b.dataset.tab));
function loadNews(force){ if(!force&&Date.now()-(loadNews.t||0)<240000) return; loadNews.t=Date.now(); loadScript('newsScript','news-data.js',ok=>{ if(ok){ renderMon(true); if($('page-news').classList.contains('active')) renderNews(); } }); }
function pageActive(id){ const p=$('page-'+id); return p&&p.classList.contains('active'); }
function pulse(){ try{ renderMon(); if(pageActive('heat')) renderHeat(); if(pageActive('sprd')){ const k=(window.LIVE&&LIVE.updated)||''; if(pulse.k!==k){ pulse.k=k; renderSprd(); } } tape(); checkSound(); }catch(e){ console.error(e); } tickStatus(); }
setInterval(pulse,2000); setInterval(()=>loadNews(),300000);

/* ================= boot splash ================= */
function splash(){ if(sessionStorage.getItem('bb-splash')) return; try{ sessionStorage.setItem('bb-splash','1'); }catch(e){}
  const el=document.createElement('div'); el.id='bbSplash'; const L=window.LIVE, P=window.PRICES_FEED;
  const lines=[['LOADING MARKET DATA','OK'],['LIVE FEED  (NQ ES YM MCL QQQ SPY SPX DIA USO)',L?(L.demo?'DEMO':'OK'):'MISSING'],['DAILY PRICES  ('+(P?Object.keys(P.prices).length:0)+' TICKERS)',P?'OK':'MISSING'],['GEX LEVELS',L&&L.gex?'OK':'MISSING'],['PORTFOLIO SNAPSHOT',window.PORTFOLIO?'OK':'MISSING'],['ALERT ENGINE',window.ALERTS?'OK':'IDLE'],['FUTURES HISTORY (2000 TO NOW)','ON DEMAND'],['QUANT DESK READY','']];
  el.innerHTML=`<div class="big">QUANT DESK</div>${lines.map((l,i)=>`<div class="l" style="animation:bbfade .2s ${0.25+i*0.22}s forwards">&gt; ${l[0]} ${l[1]?`<span class="${/OK|ON DEMAND/.test(l[1])?'ok':/MISSING|DEMO/.test(l[1])?'bad':''}">[${l[1]}]</span>`:''}</div>`).join('')}<div class="skip">press any key or click to skip</div>`;
  const st=document.createElement('style'); st.textContent='@keyframes bbfade{to{opacity:1}}'; document.head.appendChild(st); document.body.appendChild(el);
  const done=()=>{ el.remove(); document.removeEventListener('keydown',done,true); }; el.addEventListener('click',done); document.addEventListener('keydown',done,true); setTimeout(done,2400); }

/* ================= init ================= */
buildMon(); try{ btInit(); }catch(e){} loadNews(true); splash();
const start=LS.get('bb-start','mon'); window.showTab('mon');
// the older tick (every 10s data reload) already calls bumpData/renderFut; re-render MON when those land
setTimeout(()=>{ renderMon(true); tape(); tickStatus(); },800);
})();
