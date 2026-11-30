/* MULTI (linked charts), SCAN (screener), drawing alerts, start page */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='extras.css'; document.head.appendChild(css);
const fmt=(v,d=2)=>v==null||!isFinite(v)?'–':Number(v).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
function rowsOf(sym,cb){ const go=()=>{ const a=(sym==='NQ'||sym==='ES')?(window.FUTD&&FUTD[sym]):B.daily(sym); cb(a||[]); }; if(sym==='NQ'||sym==='ES') B.needFutd(go); else go(); }
const sma=(v,n)=>{ const o=[]; let s=0; for(let i=0;i<v.length;i++){ s+=v[i]; if(i>=n) s-=v[i-n]; o.push(i>=n-1?s/n:null); } return o; };

/* ------------------------------------------------ MULTI */
const M={sym:LS.get('multi.syms',['NQ','ES','SPY','NVDA','AAPL','MSFT']),lay:LS.get('multi.lay','2x2'),n:LS.get('multi.n',120)};
const cellsFor=()=>({'1x2':2,'2x2':4,'3x2':6}[M.lay]||4);
const pgM=B.addPage('multi','MULTI · Linked charts','Several tickers on one screen. Pan or zoom one chart and the others follow (daily bars).',
`<div class="mw"><div class="spbar"><div class="grp"><span>Layout</span><div class="seg" id="mLay"><button data-v="1x2">2 wide</button><button data-v="2x2">2 × 2</button><button data-v="3x2">3 × 2</button></div></div><div class="grp"><span>Bars</span><div class="seg" id="mN"><button data-v="60">60</button><button data-v="120">120</button><button data-v="250">250</button></div></div><button id="mRef">↻</button><span class="sphint">Type a ticker in any header and press Enter. ↗ opens it in SPOT.</span></div><div class="mgrid" id="mGrid"></div></div>`);
let mSync=false;
function mRender(){
  const N=cellsFor(), cols=M.lay==='1x2'?2:M.lay==='3x2'?3:2, rows=Math.ceil(N/cols);
  const g=$('mGrid'); g.className='mgrid c'+cols; g.style.setProperty('--rows',rows);
  document.querySelectorAll('#mLay button').forEach(b=>b.classList.toggle('on',b.dataset.v===M.lay)); document.querySelectorAll('#mN button').forEach(b=>b.classList.toggle('on',+b.dataset.v===M.n));
  while(M.sym.length<N) M.sym.push(['NQ','ES','SPY','NVDA','AAPL','MSFT'][M.sym.length]||'SPY');
  g.innerHTML=Array.from({length:N},(_,i)=>`<div class="mcell"><header><input data-i="${i}" value="${esc(M.sym[i])}" spellcheck="false"><span class="px" id="mpx${i}"></span><button data-o="${i}" title="Open in SPOT">↗</button></header><div class="mch" id="mch${i}"></div></div>`).join('');
  g.querySelectorAll('input').forEach(inp=>inp.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter'){ M.sym[+inp.dataset.i]=inp.value.trim().toUpperCase(); LS.set('multi.syms',M.sym); mCell(+inp.dataset.i,true); } }));
  g.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>window.bbSpot&&bbSpot(M.sym[+b.dataset.o]));
  for(let i=0;i<N;i++) mCell(i,true);
}
function mCell(i,full){ const sym=M.sym[i], el=$('mch'+i); if(!el||!window.Plotly) return;
  rowsOf(sym,a=>{ if(!a.length){ el.innerHTML='<div class="empty" style="padding:14px;color:#a8690f">No daily data for '+esc(sym)+'.</div>'; return; }
    const x=a.map(r=>r[0]), c=a.map(r=>r[4]), n=M.n, i0=Math.max(0,a.length-n), vis=a.slice(i0), hi=Math.max(...vis.map(r=>r[2])), lo=Math.min(...vis.map(r=>r[3])), pad=(hi-lo)*.06;
    const last=c[c.length-1], prev=c[c.length-2], ch=(last/prev-1)*100; const px=$('mpx'+i); if(px) px.textContent=fmt(last)+'  '+(ch>=0?'+':'')+ch.toFixed(2)+'%';
    const tr=[{type:'candlestick',x,open:a.map(r=>r[1]),high:a.map(r=>r[2]),low:a.map(r=>r[3]),close:c,showlegend:false,increasing:{line:{color:'#3dff7a'},fillcolor:'#0f6b30'},decreasing:{line:{color:'#ff3b30'},fillcolor:'#8a1d16'},whiskerwidth:.4},{type:'scatter',mode:'lines',x,y:sma(c,50),line:{color:'#ffd400',width:1},hoverinfo:'skip',showlegend:false},{type:'scatter',mode:'lines',x,y:sma(c,20),line:{color:'#33a1ff',width:1},hoverinfo:'skip',showlegend:false}];
    const lay={paper_bgcolor:'#000',plot_bgcolor:'#000',font:{color:'#e6e6e6',size:10,family:'Consolas,monospace'},margin:{l:4,r:52,t:6,b:24},xaxis:{type:'date',rangeslider:{visible:false},gridcolor:'#14100a',rangebreaks:[{bounds:['sat','mon']}],range:[x[i0],x[x.length-1]],showspikes:true,spikemode:'across',spikecolor:'#a8690f',spikethickness:1},yaxis:{side:'right',gridcolor:'#14100a',range:[lo-pad,hi+pad],tickformat:',.2f'},hovermode:'x',dragmode:'pan',uirevision:sym+n+(full?Date.now():'')};
    Promise.resolve(Plotly.react(el,tr,lay,{displaylogo:false,scrollZoom:true,responsive:true,modeBarButtonsToRemove:['select2d','lasso2d','autoScale2d']})).then(()=>{ if(!el._mb&&el.on){ el._mb=true; el.on('plotly_relayout',ev=>{ if(mSync||!ev) return; const r0=ev['xaxis.range[0]'], r1=ev['xaxis.range[1]']; if(r0===undefined&&!ev['xaxis.range']) return; const rg=ev['xaxis.range']||[r0,r1]; mSync=true; const ps=[]; document.querySelectorAll('#mGrid .mch').forEach(o=>{ if(o!==el&&o._fullLayout) ps.push(Promise.resolve(Plotly.relayout(o,{'xaxis.range':rg})).then(()=>fit(o))); }); fit(el); Promise.all(ps).then(()=>{ mSync=false; },()=>{ mSync=false; }); }); } }); }); }
function fit(o){ try{ const d=o.data[0], r=o._fullLayout.xaxis.range, a=new Date(r[0]).getTime(), b=new Date(r[1]).getTime(); let hi=-1e18,lo=1e18; d.x.forEach((xx,k)=>{ const t=new Date(xx).getTime(); if(t>=a&&t<=b){ hi=Math.max(hi,d.high[k]); lo=Math.min(lo,d.low[k]); } }); if(hi>lo){ const p=(hi-lo)*.06; Plotly.relayout(o,{'yaxis.range':[lo-p,hi+p]}); } }catch(e){} }
$('mLay').querySelectorAll('button').forEach(b=>b.onclick=()=>{ M.lay=b.dataset.v; LS.set('multi.lay',M.lay); mRender(); });
$('mN').querySelectorAll('button').forEach(b=>b.onclick=()=>{ M.n=+b.dataset.v; LS.set('multi.n',M.n); mRender(); });
$('mRef').onclick=()=>{ for(let i=0;i<cellsFor();i++) mCell(i,false); };

/* ------------------------------------------------ SCAN */
const PRE=[
 ['Oversold in an uptrend','rsi2<10 && c>sma200'],
 ['20-day breakout above 50d','don20 && c>sma50'],
 ['IBS dip above 50d','ibs<0.1 && c>sma50'],
 ['Sharp drop (-1.5 sd)','ret1<-1.5*sd20'],
 ['Near 52-week high','fromHi>-3'],
 ['Stretched below 20d (z<-1.75)','z20<-1.75'],
 ['Strong 3-month momentum','ret60>15 && c>sma50']
];
const SC={expr:LS.get('scan.expr',PRE[0][1]),sort:'ret1',dir:-1};
const pgS=B.addPage('scan','SCAN · Screener','Filter your whole ticker list with a rule. Click a row to open it on the SPOT chart.',
`<div class="sw"><div class="scbar"><b style="color:#ffd400">RULE</b><input id="scExpr" spellcheck="false"><button class="primary" id="scGo">Scan</button><span class="pre" id="scPre"></span></div><div class="note" id="scVars"></div><div class="box"><h2 id="scH">Results</h2><div class="scroll" style="max-height:calc(100vh - 330px);overflow:auto"><table id="scTbl"></table></div></div></div>`);
const VARS=['c','o','h','l','ret1','ret5','ret20','ret60','rsi2','rsi14','sma20','sma50','sma200','sd20','z20','ibs','atrPct','fromHi','fromLo','don20','gap','n'];
$('scVars').textContent='Variables: '+VARS.join(', ')+'.  Use && || ! < > and numbers, e.g.  rsi2<10 && c>sma200 && ret5<-3';
function indic(a){ const n=a.length; if(n<60) return null; const c=a.map(r=>r[4]), l=n-1; const last=a[l], prev=a[l-1];
  const smaL=k=>{ if(n<k) return null; let s=0; for(let i=n-k;i<n;i++) s+=c[i]; return s/k; };
  const rsiN=k=>{ let u=0,d=0; for(let i=1;i<=k;i++){ const x=c[i]-c[i-1]; if(x>0) u+=x; else d-=x; } u/=k; d/=k; for(let i=k+1;i<n;i++){ const x=c[i]-c[i-1]; u=(u*(k-1)+Math.max(x,0))/k; d=(d*(k-1)+Math.max(-x,0))/k; } return d===0?100:100-100/(1+u/d); };
  const ret=k=>n>k?(c[l]/c[l-k]-1)*100:null; const rr=[]; for(let i=l-20;i<l;i++) rr.push(c[i]/c[i-1]-1); const mu=rr.reduce((s,v)=>s+v,0)/rr.length, sd=Math.sqrt(rr.reduce((s,v)=>s+(v-mu)*(v-mu),0)/(rr.length-1));
  const z=(()=>{ const w=c.slice(-20), m=w.reduce((s,v)=>s+v,0)/20, s=Math.sqrt(w.reduce((q,v)=>q+(v-m)*(v-m),0)/19); return s?(c[l]-m)/s:0; })();
  let tr=0; for(let i=l-13;i<=l;i++){ tr+=Math.max(a[i][2]-a[i][3],Math.abs(a[i][2]-a[i-1][4]),Math.abs(a[i][3]-a[i-1][4])); } tr/=14;
  const y=a.slice(-252), hi=Math.max(...y.map(r=>r[2])), lo=Math.min(...y.map(r=>r[3])); const h20=Math.max(...a.slice(-21,-1).map(r=>r[2]));
  return {c:c[l],o:last[1],h:last[2],l:last[3],ret1:ret(1),ret5:ret(5),ret20:ret(20),ret60:ret(60),rsi2:rsiN(2),rsi14:rsiN(14),sma20:smaL(20),sma50:smaL(50),sma200:smaL(200),sd20:sd*100,z20:z,ibs:last[2]>last[3]?(c[l]-last[3])/(last[2]-last[3]):0.5,atrPct:tr/c[l]*100,fromHi:(c[l]/hi-1)*100,fromLo:(c[l]/lo-1)*100,don20:c[l]>h20,gap:(last[1]/prev[4]-1)*100,n};}
function scan(){ const ex=$('scExpr').value.trim(); SC.expr=ex; LS.set('scan.expr',ex); let fn; try{ fn=new Function(...VARS,'return ('+ex+')'); }catch(e){ $('scH').textContent='Rule error: '+e.message; return; }
  const syms=[...new Set([...(B.UNI?B.UNI():[]),...(B.allSyms?B.allSyms():[]),'NQ','ES'])]; let pending=syms.length; const out=[];
  const done=()=>{ out.sort((a,b)=>((b.x[SC.sort]??-1e9)-(a.x[SC.sort]??-1e9))*(-SC.dir)); $('scH').textContent=`Results · ${out.length} of ${syms.length} match`; const cols=[['ret1','1d %'],['ret5','5d %'],['ret20','20d %'],['rsi2','RSI2'],['rsi14','RSI14'],['z20','z20'],['fromHi','vs 52w hi %'],['atrPct','ATR %']];
    $('scTbl').innerHTML='<thead><tr><th>Symbol</th><th class="num">Price</th>'+cols.map(c=>`<th class="num" data-s="${c[0]}" style="cursor:pointer">${c[1]}</th>`).join('')+'</tr></thead><tbody>'+(out.map(o=>`<tr><td class="sym" data-s="${esc(o.s)}">${esc(o.s)}</td><td class="num">${fmt(o.x.c)}</td>`+cols.map(c=>`<td class="num ${/ret|fromHi/.test(c[0])?(o.x[c[0]]>=0?'up':'dn'):''}">${fmt(o.x[c[0]],c[0].startsWith('r')&&c[0].startsWith('rsi')?1:2)}</td>`).join('')+'</tr>').join('')||'<tr><td colspan="10" class="empty">No matches.</td></tr>')+'</tbody>';
    $('scTbl').querySelectorAll('td.sym').forEach(td=>td.onclick=()=>window.bbSpot&&bbSpot(td.dataset.s)); $('scTbl').querySelectorAll('th[data-s]').forEach(th=>th.onclick=()=>{ if(SC.sort===th.dataset.s) SC.dir*=-1; else{ SC.sort=th.dataset.s; SC.dir=-1; } done(); }); };
  for(const s of syms) rowsOf(s,a=>{ try{ const x=indic(a); if(x&&fn(...VARS.map(k=>x[k]))) out.push({s,x}); }catch(e){} if(--pending===0) done(); }); }
$('scExpr').value=SC.expr; $('scExpr').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') scan(); });
$('scGo').onclick=scan;
$('scPre').innerHTML=PRE.map((p,i)=>`<button data-i="${i}">${esc(p[0])}</button>`).join(''); $('scPre').querySelectorAll('button').forEach(b=>b.onclick=()=>{ $('scExpr').value=PRE[+b.dataset.i][1]; scan(); });

/* ------------------------------------------------ drawing alerts */
function toast(msg,sym){ let t=$('bbToast'); if(!t){ t=document.createElement('div'); t.id='bbToast'; document.body.appendChild(t); } const d=document.createElement('div'); d.textContent='🔔 '+msg; d.onclick=()=>{ d.remove(); if(sym&&window.bbSpot) bbSpot(sym); }; t.appendChild(d); setTimeout(()=>d.remove(),20000); }
const lastPx={}, fired=LS.get('spot.fired',{});
function priceOf(sym){ try{ const q=B.liveQ&&B.liveQ(sym); if(q&&q.last) return q.last; }catch(e){} try{ const q=B.quote&&B.quote(sym); if(q) return q.last; }catch(e){} return null; }
function levelsOfDrawing(sh,now){ const out=[]; for(const s of sh||[]){ if(!s||!s.type) continue; if(s.type==='line'){ if(s.xref==='paper'||s.x0===undefined){ out.push(+s.y0); } else { const t0=new Date(s.x0).getTime(), t1=new Date(s.x1).getTime(); if(t1!==t0&&isFinite(t0)&&isFinite(t1)){ const y=+s.y0+(+s.y1-+s.y0)*(now-t0)/(t1-t0); if(isFinite(y)) out.push(y); } else if(s.y0===s.y1) out.push(+s.y0); } } else if(s.type==='rect'){ out.push(+s.y0,+s.y1); } } return out.filter(isFinite); }
function checkAlerts(){ const now=Date.now(); for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); const m=/^spot\.draw\.([^.]+)\.D$/.exec(k||''); if(!m) continue; const sym=m[1]; if(!LS.get('spot.alert.'+sym,false)) continue; const p=priceOf(sym); if(p==null) continue; const prev=lastPx[sym]; lastPx[sym]=p; if(prev==null) continue; const d=LS.get(k,{shapes:[]});
  for(const y of levelsOfDrawing(d.shapes,now)){ if((prev-y)*(p-y)<=0&&prev!==p){ const id=sym+'|'+Math.round(y*100)+'|'+new Date().toISOString().slice(0,10); if(fired[id]) continue; fired[id]=1; LS.set('spot.fired',fired); toast(sym+' touched your line at '+fmt(y)+' (price '+fmt(p)+')',sym); try{ B.tone&&B.tone(p>=prev?'call':'put'); }catch(e){} } } } }
setInterval(checkAlerts,4000);

/* ------------------------------------------------ nav + commands + start page */
const IC='';
B.TABMAP.MULTI='multi'; B.TABMAP.GRID='multi'; B.TABMAP.SCAN='scan'; B.TABMAP.SCREEN='scan'; B.SUG.push(['MULTI','linked charts'],['SCAN','screener']);
for(const [k,l] of [['multi','MULTI · Charts'],['scan','SCAN · Screener']]) B.addTab(k,l,'[data-tab="journal"]',IC);
if(!B.SFK.includes('multi')) B.SFK.push('multi'); if(!B.SFK.includes('scan')) B.SFK.push('scan');
B.PAGE_RENDER.multi=()=>{ mRender(); };
B.PAGE_RENDER.scan=()=>{ scan(); };
const sp=LS.get('bb.start',null); if(sp&&sp!=='mon') setTimeout(()=>{ try{ window.showTab(sp); }catch(e){} },900);
window.bbSetStart=function(p){ LS.set('bb.start',p||null); toast('Start page set to '+(p||'default')); };
B.TABMAP.START='mon';
})();
