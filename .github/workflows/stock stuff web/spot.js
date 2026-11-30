/* SPOT: single-chart spotlight with drawing tools */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='spot.css'; document.head.appendChild(css);
const COLORS=['#ffd400','#ff9f1a','#3dff7a','#ff3b30','#33a1ff','#ffffff'];
let S={jr:LS.get('spot.jr',false),marks:null,mi:-1,showM:true,sym:LS.get('spot.sym','NQ'),tf:LS.get('spot.tf','D'),n:LS.get('spot.n',120),type:LS.get('spot.type','candle'),ma:LS.get('spot.ma',[20,50]),log:false,lv:true,vw:LS.get('spot.vw',false),vp:LS.get('spot.vp',false),col:LS.get('spot.col','#ffd400'),tool:'pan'};
let gd=null, rows=[], timer=null, fibPts=[], busy=false;
const key=()=>'spot.draw.'+S.sym+'.'+S.tf;

/* daily bars for any ticker via the local data helper (/bars, Yahoo). Also used by the BT tab for tickers without a feed file. */
const HELPER_URL='http://127.0.0.1:47653', BAR_DONE={}, BAR_PEND={};
window.BBRows=function(sym){ sym=String(sym||'').toUpperCase(); const d=BAR_DONE[sym]; if(d&&Date.now()-d.t<60000) return Promise.resolve(d.rows); if(BAR_PEND[sym]) return BAR_PEND[sym];
  const p=fetch(HELPER_URL+'/bars?sym='+encodeURIComponent(sym)).then(r=>r.json().then(j=>{ if(!r.ok) throw new Error(j.error||('helper error '+r.status)); return j; })).then(j=>{ const rows=(j.bars||[]).map(b=>b.slice(0,5)); if(!rows.length) throw new Error('no price data found for '+sym); BAR_DONE[sym]={t:Date.now(),rows}; delete BAR_PEND[sym]; return rows; }).catch(e=>{ delete BAR_PEND[sym]; throw (e instanceof TypeError?new Error('data helper not reachable'):e); });
  BAR_PEND[sym]=p; return p; };
function data(cb){
  const s=S.sym, L=window.LIVE||{};
  if(S.tf==='5m'||S.tf==='1m'){ const b=(S.tf==='1m'?(L.bars1||{}):(L.bars||{}))[s]; if(b&&b.length){ rows=b.map(r=>({x:new Date(r[0]*1000),o:r[1],h:r[2],l:r[3],c:r[4],v:r[5]})); return cb(); } rows=[]; return cb(); }
  const go=()=>{ const a=(s==='NQ'||s==='ES')?(window.FUTD&&FUTD[s]):B.daily(s); rows=(a||[]).map(r=>({x:r[0],o:r[1],h:r[2],l:r[3],c:r[4]})); if(!rows.length&&L.bars&&L.bars[s]){ S.tf='5m'; try{ sync(); }catch(e){} return data(cb); }
    /* T2500 tickers have no feed file: pull their daily bars from the local data helper (/bars) on demand */
    if(!rows.length&&s!=='NQ'&&s!=='ES'&&window.BBRows){ S.err=''; try{ Plotly.purge('spChart'); }catch(e){} const ce=$('spChart'); if(ce) ce.innerHTML='<div class="empty" style="padding:20px;color:#a8690f">Loading '+s+' daily data…</div>'; gd=null;
      return window.BBRows(s).then(r=>{ if(S.sym!==s) return; rows=r.map(q=>({x:q[0],o:q[1],h:q[2],l:q[3],c:q[4]})); cb(); }).catch(e=>{ if(S.sym!==s) return; rows=[]; S.err=(e&&e.message)||'download failed'; cb(); }); }
    cb(); };
  if(s==='NQ'||s==='ES') B.needFutd(go); else go();
}
function smaArr(v,n){ const o=[]; let s=0; for(let i=0;i<v.length;i++){ s+=v[i]; if(i>=n) s-=v[i-n]; o.push(i>=n-1?s/n:null); } return o; }
function render(full){
  if(!window.Plotly||!$('spChart')) return;
  if(!rows.length){ try{ Plotly.purge('spChart'); }catch(e){} $('spChart').innerHTML='<div class="empty" style="padding:20px;color:#a8690f">No '+S.tf+' data for '+S.sym+'. '+(S.tf==='D'?(S.err?'Could not download it ('+S.err+'). Check that the data helper is running (status bar) and the ticker is valid.':'Try a ticker from your watchlist, NQ or ES.'):'Intraday only exists for the symbols your live feed carries (NQ, ES, QQQ, SPY…). Switch to D.')+'</div>'; gd=null; return; }
  const x=rows.map(r=>r.x), tr=[];
  if(S.type==='candle') tr.push({type:'candlestick',x,open:rows.map(r=>r.o),high:rows.map(r=>r.h),low:rows.map(r=>r.l),close:rows.map(r=>r.c),name:S.sym,increasing:{line:{color:'#3dff7a'},fillcolor:'#0f6b30'},decreasing:{line:{color:'#ff3b30'},fillcolor:'#8a1d16'},whiskerwidth:.4});
  else tr.push({type:'scatter',mode:'lines',x,y:rows.map(r=>r.c),name:S.sym,line:{color:'#ff9f1a',width:1.8}});
  const cl=rows.map(r=>r.c), MC={20:'#33a1ff',50:'#ffd400',100:'#c77dff',200:'#ffffff'};
  for(const n of S.ma) tr.push({type:'scatter',mode:'lines',x,y:smaArr(cl,n),name:'SMA '+n,line:{color:MC[n]||'#999',width:1.1},hoverinfo:'skip'});
  let vpMax=0;
  if((S.tf==='5m'||S.tf==='1m')&&(S.vw||S.vp)){ try{
    const etd=d=>d.toLocaleDateString('en-CA',{timeZone:'America/New_York'}), glx=/^(NQ|ES|YM)$/.test(S.sym);
    if(S.vw){ const X=[],V=[],U1=[],L1=[],U2=[],L2=[]; let key=null,pv=0,vv=0,p2=0,lastX=null;
      rows.forEach(r=>{ const k=etd(glx?new Date(r.x.getTime()+6*3600e3):r.x); if(k!==key){ if(key!==null){ [X,V,U1,L1,U2,L2].forEach((a,j)=>a.push(j===0?lastX:null)); } key=k; pv=0; vv=0; p2=0; }
        const tp=(r.h+r.l+r.c)/3, v=r.v||0; pv+=tp*v; vv+=v; p2+=tp*tp*v; const vw=vv?pv/vv:tp, sd=vv?Math.sqrt(Math.max(0,p2/vv-vw*vw)):0; lastX=r.x; X.push(r.x); V.push(vw); U1.push(vw+sd); L1.push(vw-sd); U2.push(vw+2*sd); L2.push(vw-2*sd); });
      const ln=(y,nm,c,d,w)=>tr.push({type:'scatter',mode:'lines',x:X,y,name:nm,connectgaps:false,line:{color:c,width:w,dash:d},hovertemplate:nm+' %{y:,.2f}<extra></extra>'});
      ln(V,'VWAP','#c77dff','solid',1.6); ln(U1,'VWAP +1σ','#33a1ff','dash',1); ln(L1,'VWAP −1σ','#33a1ff','dash',1); ln(U2,'VWAP +2σ','#a8690f','dot',1); ln(L2,'VWAP −2σ','#a8690f','dot',1); }
    if(S.vp){ const vis=rows.slice(Math.max(0,rows.length-S.n)); let hi=-Infinity,lo=Infinity; vis.forEach(r=>{ hi=Math.max(hi,r.h); lo=Math.min(lo,r.l); });
      if(hi>lo){ const nb=60, st=(hi-lo)/nb, vol=new Array(nb).fill(0); vis.forEach(r=>{ const a=Math.max(0,Math.min(nb-1,Math.floor((r.l-lo)/st))), b=Math.max(0,Math.min(nb-1,Math.floor((r.h-lo)/st))); const v=(r.v||0)/(b-a+1); for(let k=a;k<=b;k++) vol[k]+=v; });
        const tot=vol.reduce((p,q)=>p+q,0); vpMax=Math.max(...vol); let poc=vol.indexOf(vpMax), a=poc, b=poc, acc=vol[poc]; while(acc<tot*.7&&(a>0||b<nb-1)){ const dn=a>0?vol[a-1]:-1, up=b<nb-1?vol[b+1]:-1; if(up>=dn){ b++; acc+=vol[b]; } else { a--; acc+=vol[a]; } }
        const px=vol.map((_,k)=>lo+st*(k+.5)); tr.push({type:'bar',orientation:'h',x:vol,y:px,xaxis:'x2',yaxis:'y',width:st*.92,name:'Volume profile',marker:{color:vol.map((_,k)=>(k>=a&&k<=b)?'rgba(255,159,26,.38)':'rgba(255,159,26,.16)')},hovertemplate:'%{y:,.2f}: %{x:,.0f}<extra>Volume</extra>'});
        const xs=[vis[0].x,vis[vis.length-1].x], hl=(y,nm,c)=>tr.push({type:'scatter',mode:'lines',x:xs,y:[y,y],name:nm,line:{color:c,width:1,dash:'dash'},hovertemplate:nm+' %{y:,.2f}<extra></extra>'});
        hl(px[poc],'POC','#ffd400'); hl(lo+st*(b+1),'VA high','#a8690f'); hl(lo+st*a,'VA low','#a8690f'); } }
  }catch(e){ console.error('vwap/profile',e); } }
  if(S.lv){ try{ const lv=levels(); const xs=[x[Math.max(0,x.length-S.n)],x[x.length-1]]; for(const [nm,y,c] of lv) if(y) tr.push({type:'scatter',mode:'lines',x:xs,y:[y,y],name:nm,line:{color:c,width:1,dash:'dot'},hovertemplate:nm+' %{y:,.0f}<extra></extra>'}); }catch(e){} }
  if(S.marks&&S.marks.sym===S.sym&&S.tf==='D'&&S.showM){ const T=S.marks.trades; const win=T.filter(t=>t.pnl>0), los=T.filter(t=>t.pnl<=0);
    const lx=[],ly=[]; for(const t of T){ lx.push(t.entry,t.exit,null); ly.push(t.ep,t.xp,null); }
    tr.push({type:'scatter',mode:'lines',x:lx,y:ly,name:'trade paths',line:{color:'rgba(255,159,26,.55)',width:1,dash:'dot'},hoverinfo:'skip',connectgaps:false});
    for(const [arr,c,nm] of [[win,'#3dff7a','entry (win)'],[los,'#ff3b30','entry (loss)']]) if(arr.length) tr.push({type:'scatter',mode:'markers',x:arr.map(t=>t.entry),y:arr.map(t=>t.ep),name:nm,marker:{symbol:'triangle-up',size:11,color:c,line:{color:'#000',width:1}},text:arr.map(t=>t.leg+' '+t.entry+' → '+t.exit+'<br>P&L '+(t.pnl>=0?'+':'')+Math.round(t.pnl).toLocaleString()+' $'),hovertemplate:'%{text}<extra></extra>'});
    tr.push({type:'scatter',mode:'markers',x:T.map(t=>t.exit),y:T.map(t=>t.xp),name:'exit',marker:{symbol:'x',size:9,color:T.map(t=>t.pnl>0?'#3dff7a':'#ff3b30'),line:{width:2,color:T.map(t=>t.pnl>0?'#3dff7a':'#ff3b30')}},hoverinfo:'skip'}); }
  if(S.jr&&S.tf==='D'){ const J=journal(); if(J.length) tr.push({type:'scatter',mode:'markers',x:J.map(j=>j.d),y:J.map(j=>j.entry),name:'journal',marker:{symbol:'diamond',size:12,color:J.map(j=>j.pnl==null?'#33a1ff':(j.pnl>0?'#3dff7a':'#ff3b30')),line:{color:'#fff',width:1.5}},text:J.map(j=>(j.side>0?'Long ':'Short ')+j.size+' @ '+j.entry+(j.exit!=null?' → '+j.exit+' ('+(j.pnl>=0?'+':'')+j.pnl.toFixed(1)+' pts)':' (open)')+(j.note?'<br>'+j.note:'')),hovertemplate:'%{text}<extra>journal</extra>'}); }
  const saved=LS.get(key(),{shapes:[],annotations:[]});
  const i0=Math.max(0,x.length-S.n); const vis=rows.slice(i0); const hi=Math.max(...vis.map(r=>r.h)), lo=Math.min(...vis.map(r=>r.l)), pad=(hi-lo)*.06;
  const lay={paper_bgcolor:'#000',plot_bgcolor:'#000',font:{color:'#e6e6e6',family:'Consolas,monospace',size:11},margin:{l:6,r:64,t:8,b:30},showlegend:true,legend:{orientation:'h',x:0,y:1.04,font:{size:10}},
   xaxis:{type:'date',rangeslider:{visible:false},gridcolor:'#14100a',showspikes:true,spikecolor:'#a8690f',spikethickness:1,spikemode:'across',rangebreaks:[{bounds:['sat','mon']}]},
   yaxis:{side:'right',gridcolor:'#14100a',type:S.log?'log':'linear',showspikes:true,spikecolor:'#a8690f',spikethickness:1,tickformat:',.2f',fixedrange:false},
   hovermode:'x',dragmode:S.tool==='pan'||['hline','fib','text'].includes(S.tool)?'pan':toolMode(S.tool),uirevision:S.sym+S.tf+S.n+S.log,
   shapes:saved.shapes||[],annotations:saved.annotations||[],newshape:{line:{color:S.col,width:1.8},fillcolor:rgba(S.col,.14),opacity:1}};
  if(vpMax) lay.xaxis2={overlaying:'x',side:'top',showgrid:false,zeroline:false,visible:false,range:[vpMax*3.2,0],fixedrange:true};
  if(full||!gd||!gd._fullLayout){ lay.xaxis.range=[x[i0],x[x.length-1]]; lay.yaxis.range=S.log?[Math.log10(lo-pad),Math.log10(hi+pad)]:[lo-pad,hi+pad]; lay.uirevision=S.sym+S.tf+S.n+S.log+Date.now(); }
  const cfg={displaylogo:false,scrollZoom:true,responsive:true,edits:{shapePosition:true,annotationPosition:true,annotationText:true},modeBarButtonsToRemove:['select2d','lasso2d','autoScale2d'],doubleClick:'reset'};
  const p=Plotly.react('spChart',tr,lay,cfg); gd=$('spChart');
  Promise.resolve(p).then(()=>{ bind(); head(); overlay(); mkUI(); });
}
function rgba(h,a){ const n=parseInt(h.slice(1),16); return `rgba(${n>>16},${(n>>8)&255},${n&255},${a})`; }
function journal(){ let a=[]; try{ a=JSON.parse(localStorage.getItem('journal-v1')||'[]'); }catch(e){} const base=x=>({MNQ:'NQ',MES:'ES',MYM:'YM'}[x]||x); return a.filter(t=>base(t.sym)===S.sym).map(t=>{ const d=new Date(t.t*1000); const p=t.exit!=null?t.side*(t.exit-t.entry):null; return {d:d.toISOString().slice(0,10),entry:t.entry,exit:t.exit,side:t.side,size:t.size,note:t.note||'',pnl:p}; }); }
function levels(){ const out=[]; const lf=B.levelsFor; if(!lf) return out; const tries={NQ:['NQ','QQQ'],ES:['ES','SPY'],MCL:['USO'],QQQ:['QQQ'],SPY:['SPY']}[S.sym]||[]; for(const t of tries){ let x=null; try{ x=lf(t); }catch(e){} if(x&&x.g){ const r=x.r||1; out.push(['Call wall',x.g.callWall*r,'#3dff7a'],['Put wall',x.g.putWall*r,'#ff3b30']); if(x.g.flip) out.push(['Gamma flip',x.g.flip*r,'#ffd400']); break; } } return out; }
function toolMode(t){ return {line:'drawline',rect:'drawrect',pen:'drawopenpath',erase:'eraseshape'}[t]||'pan'; }
function head(){ const l=rows[rows.length-1], p=rows[rows.length-2]; if(!l) return; const ch=p?l.c-p.c:0, pc=p?ch/p.c*100:0; $('spQ').innerHTML=`<b>${l.c.toLocaleString(undefined,{maximumFractionDigits:2})}</b><span class="${ch>=0?'up':'dn'}">${ch>=0?'+':''}${ch.toFixed(2)} (${pc>=0?'+':''}${pc.toFixed(2)}%)</span><small>O ${l.o.toFixed(2)} H ${l.h.toFixed(2)} L ${l.l.toFixed(2)}</small>`; }
let hist=[], applying=false;
function snap(){ return JSON.stringify({shapes:(gd.layout.shapes||[]).filter(s=>s&&s.type),annotations:(gd.layout.annotations||[]).filter(a=>a&&a.text!==undefined)}); }
function save(){ if(!gd||!gd.layout) return; const j=snap(); LS.set(key(),JSON.parse(j)); if(!applying&&hist[hist.length-1]!==j) hist.push(j); }
function yfit(){ if(!gd||!gd._fullLayout||busy) return; const r=gd._fullLayout.xaxis.range; if(!r) return; const a=new Date(r[0]).getTime(), b=new Date(r[1]).getTime(); const vis=rows.filter(q=>{ const t=new Date(q.x).getTime(); return t>=a&&t<=b; }); if(!vis.length) return; const hi=Math.max(...vis.map(q=>q.h)), lo=Math.min(...vis.map(q=>q.l)), pad=(hi-lo)*.06||hi*.01; busy=true; Plotly.relayout(gd,{'yaxis.range':S.log?[Math.log10(lo-pad),Math.log10(hi+pad)]:[lo-pad,hi+pad]}).then(()=>{ busy=false; },()=>{ busy=false; }); }
let yt=null, bound=false;
function bind(){ if(bound||!gd||!gd.on) return; bound=true;
  gd.on('plotly_relayout',ev=>{ if(!ev||busy) return; const ks=Object.keys(ev); if(ks.some(k=>/^xaxis\.range/.test(k)||k==='xaxis.autorange')){ clearTimeout(yt); yt=setTimeout(yfit,120); } if(ks.some(k=>/^shapes|^annotations/.test(k))) save(); });
}
function pt(e){ const f=gd._fullLayout, bb=gd.getBoundingClientRect(), px=e.clientX-bb.left-f._size.l, py=e.clientY-bb.top-f._size.t; if(px<0||py<0||px>f._size.w||py>f._size.h) return null; let y=f.yaxis.p2d(py); if(f.yaxis.type==='log') y=Math.pow(10,y); return {x:f.xaxis.p2d(px),y,px:e.clientX-bb.left,py:e.clientY-bb.top}; }
function add(shapes,anns){ const sh=(gd.layout.shapes||[]).concat(shapes||[]), an=(gd.layout.annotations||[]).concat(anns||[]); Plotly.relayout(gd,{shapes:sh,annotations:an}).then(save); }
function place(e){ try{ place2(e); }catch(x){ hint('Error: '+(x&&x.message||x)); console.error(x); } }
function place2(e){ const p=pt(e); if(!p){ hint('click inside the plot area'); return; } const col=S.col;
  if(S.tool==='hline'){ tool('pan'); add([{type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:p.y,y1:p.y,line:{color:col,width:1.4,dash:'dash'}}],[{xref:'paper',x:1,xanchor:'left',yref:'y',y:p.y,text:p.y.toFixed(2),showarrow:false,font:{color:'#000',size:10},bgcolor:col,borderpad:1}]); }
  else if(S.tool==='fib'){ fibPts.push(p); hint(fibPts.length===1?'Fib: now click the second point.':''); if(fibPts.length===2){ const [a,b]=fibPts; fibPts=[]; tool('pan'); const lv=[0,.236,.382,.5,.618,.786,1,1.272,1.618], sh=[],an=[]; for(const f of lv){ const y=a.y+(b.y-a.y)*f; sh.push({type:'line',xref:'x',x0:a.x,x1:b.x,yref:'y',y0:y,y1:y,line:{color:col,width:f===0||f===1?1.4:.9,dash:f===0||f===1?'solid':'dot'}}); an.push({xref:'x',x:b.x,yref:'y',y,text:(f*100).toFixed(1)+'%  '+y.toFixed(2),showarrow:false,xanchor:'left',font:{color:col,size:10}}); } sh.push({type:'line',xref:'x',x0:a.x,x1:b.x,yref:'y',y0:a.y,y1:b.y,line:{color:col,width:.8,dash:'dot'}}); add(sh,an); } }
  else if(S.tool==='text'){ const t=$('spTxt'); t.style.display='block'; t.style.left=p.px+'px'; t.style.top=p.py+'px'; t.value=''; t._p=p; tool('pan'); t.style.display='block'; t.style.left=p.px+'px'; t.style.top=p.py+'px'; setTimeout(()=>t.focus(),0); }
}
function hint(m){ $('spHint').textContent=m||hintFor(S.tool); }
function hintFor(t){ return {pan:'Drag to pan · wheel to zoom · double-click resets.',line:'Drag to draw a trend line. Drag its ends or body to adjust.',rect:'Drag to draw a box.',pen:'Drag to draw freehand.',hline:'Click anywhere for a horizontal price line.',fib:'Click the swing start, then the swing end.',text:'Click to place a label, type, press Enter.',erase:'Drag across a drawing to delete it.'}[t]||''; }
function overlay(){ let o=$('spOv'); const need=['hline','fib','text'].includes(S.tool)&&gd&&gd._fullLayout;
  if(!need){ if(o) o.style.display='none'; return; }
  if(!o){ o=document.createElement('div'); o.id='spOv'; o.style.cssText='position:absolute;z-index:15;cursor:crosshair;background:rgba(255,212,0,.02)'; $('spChart').parentNode.appendChild(o); o.addEventListener('click',e=>{ place(e); }); }
  const f=gd._fullLayout, g=gd.getBoundingClientRect(), w=gd.parentNode.getBoundingClientRect(); o.style.left=(g.left-w.left+f._size.l)+'px'; o.style.top=(g.top-w.top+f._size.t)+'px'; o.style.width=f._size.w+'px'; o.style.height=f._size.h+'px'; o.style.display='block'; }
function tool(t){ S.tool=t; fibPts=[]; document.querySelectorAll('#spTools [data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===t)); if(gd) Plotly.relayout(gd,{dragmode:['hline','fib','text','pan'].includes(t)?'pan':toolMode(t)}); hint(); overlay(); }
function mkUI(){ const m=S.marks, box=$('spMk'); if(!box) return; if(!m){ box.style.display='none'; return; } box.style.display='flex'; const T=m.trades, w=T.filter(t=>t.pnl>0).length, net=T.reduce((a,t)=>a+t.pnl,0); $('spMkT').textContent=m.name+' · '+m.sym; $('spMkN').textContent=(S.mi>=0?(S.mi+1):'–')+' / '+T.length; $('spMkS').textContent=w+' wins of '+T.length+' · net '+(net>=0?'+':'')+Math.round(net).toLocaleString()+' $ per contract'+(S.sym!==m.sym?' · switch to '+m.sym+' to see them':'')+(S.tf!=='D'?' · markers show on the Daily timeframe':''); $('spMkV').classList.toggle('on',S.showM); }
function mkGo(d){ const m=S.marks; if(!m||!gd) return; if(S.sym!==m.sym||S.tf!=='D'){ S.tf='D'; sync(); S.sym=m.sym; return setSym(m.sym); } const T=m.trades; S.mi=S.mi<0?(d>0?0:T.length-1):Math.max(0,Math.min(T.length-1,S.mi+d)); const t=T[S.mi]; const a=new Date(t.entry).getTime()-40*864e5, b=new Date(t.exit).getTime()+40*864e5; Plotly.relayout(gd,{'xaxis.range':[new Date(a).toISOString().slice(0,10),new Date(b).toISOString().slice(0,10)]}); mkUI(); }
window.bbSpotMarks=function(sym,json,name){ S.marks={sym:String(sym).toUpperCase(),name:name||'backtest',trades:JSON.parse(json)}; S.mi=-1; S.showM=true; S.tf='D'; S.sym=S.marks.sym; LS.set('spot.sym',S.sym); window.showTab('spot'); };
function setSym(s){ hist=[]; setTimeout(()=>{ try{ alSync(); }catch(e){} },0); s=String(s||'').trim().toUpperCase(); if(!s) return; S.sym=s; LS.set('spot.sym',s); $('spSym').value=s; rec(s); data(()=>{ if(!rows.length&&S.tf!=='D'){ S.tf='D'; sync(); data(()=>render(true)); } else render(true); }); }
function rec(s){ const r=LS.get('spot.recent',[]).filter(x=>x!==s); r.unshift(s); LS.set('spot.recent',r.slice(0,10)); chips(); }
function chips(){ const r=LS.get('spot.recent',['NQ','ES','QQQ','SPY']); $('spChips').innerHTML=r.map(s=>`<button data-s="${s}">${s}</button>`).join(''); $('spChips').querySelectorAll('button').forEach(b=>b.onclick=()=>setSym(b.dataset.s)); }
function sync(){ document.querySelectorAll('#spTf button').forEach(b=>b.classList.toggle('on',b.dataset.v===S.tf)); document.querySelectorAll('#spN button').forEach(b=>b.classList.toggle('on',+b.dataset.v===S.n)); document.querySelectorAll('#spTy button').forEach(b=>b.classList.toggle('on',b.dataset.v===S.type)); document.querySelectorAll('#spMa button').forEach(b=>b.classList.toggle('on',S.ma.includes(+b.dataset.v))); document.querySelectorAll('#spCol .sw').forEach(b=>b.classList.toggle('on',b.dataset.c===S.col)); $('spLog').classList.toggle('on',S.log); $('spLv').classList.toggle('on',S.lv); if($('spVw')){ $('spVw').classList.toggle('on',S.vw); $('spVp').classList.toggle('on',S.vp); } }
const seg=(id,arr)=>`<div class="seg" id="${id}">${arr.map(a=>`<button data-v="${a[0]}">${a[1]}</button>`).join('')}</div>`;
const pg=B.addPage('spot','SPOT · Chart spotlight','One big chart for any ticker, with drawing tools. Your drawings are saved per ticker and timeframe.',
`<div class="spw"><div class="spbar"><input id="spSym" placeholder="TICKER" spellcheck="false"><button class="primary" id="spGo">GO</button><span id="spChips" class="grp"></span><div class="grp"><span>TF</span>${seg('spTf',[['1m','1m'],['5m','5m'],['D','Daily']])}</div><div class="grp"><span>Bars</span>${seg('spN',[[60,'60'],[120,'120'],[250,'250'],[600,'600'],[3000,'All']])}</div><div class="grp">${seg('spTy',[['candle','Candles'],['line','Line']])}</div><div class="grp"><span>MA</span>${seg('spMa',[[20,'20'],[50,'50'],[100,'100'],[200,'200']])}</div><div class="spq" id="spQ"></div></div>
<div class="sptools" id="spTools"><button data-t="pan" class="on">✥ Pan</button><button data-t="line">╱ Trend line</button><button data-t="hline">― Price line</button><button data-t="rect">▭ Box</button><button data-t="fib">Fib</button><button data-t="pen">✎ Pencil</button><button data-t="text">T Label</button><button data-t="erase">⌫ Erase</button><span class="sep"></span><span id="spCol" style="display:flex;gap:4px">${COLORS.map(c=>`<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</span><span class="sep"></span><button id="spUndo">↶ Undo</button><button id="spClear">Clear all</button><span class="sep"></span><button id="spLog">Log</button><button id="spLv">GEX levels</button><button id="spVw" title="Session VWAP with 1 and 2 standard-deviation bands (5m and 1m charts)">VWAP ±σ</button><button id="spVp" title="Volume profile of the bars on screen, with POC and value area (5m and 1m charts)">Vol profile</button><button id="spRef">↻</button><span class="sep"></span><button id="spAl" title="Sound + banner when price touches a line, box edge or price line you drew">🔔 Alert on lines</button><button id="spJr" title="Show your journal trades for this ticker">Journal</button><button id="spSnap">📷 Snap</button><span class="sphint" id="spHint"></span></div>
<div class="sptools" id="spMk" style="display:none"><b id="spMkT" style="color:#ffd400"></b><button id="spMkP">◀ prev</button><span id="spMkN"></span><button id="spMkX">next ▶</button><button id="spMkV" class="on">Show markers</button><button id="spMkC">✕ Remove</button><span class="sphint" id="spMkS"></span></div>
<div style="position:relative"><div id="spChart"></div><input id="spTxt" placeholder="label, Enter"></div><div id="spSnaps" style="display:flex;gap:8px;flex-wrap:wrap"></div><div class="note">Drawings are stored in this app only (your browser storage), per ticker and timeframe. Click a drawing to select it, drag to move, Delete to remove. GEX levels show for NQ, ES, QQQ and SPY when your live data has them.</div></div>`);
$('spGo').onclick=()=>setSym($('spSym').value);
$('spSym').addEventListener('keydown',e=>{ if(e.key==='Enter'){ setSym($('spSym').value); } e.stopPropagation(); });
$('spTxt').addEventListener('keydown',e=>{ e.stopPropagation(); const t=$('spTxt'); if(e.key==='Enter'&&t.value.trim()){ const p=t._p; t.style.display='none'; add([],[{xref:'x',x:p.x,yref:'y',y:p.y,text:t.value.trim(),showarrow:false,font:{color:S.col,size:13},bgcolor:'rgba(0,0,0,.6)',bordercolor:S.col,borderpad:3}]); } if(e.key==='Escape') t.style.display='none'; });
$('spTools').querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>tool(b.dataset.t));
$('spCol').querySelectorAll('.sw').forEach(b=>b.onclick=()=>{ S.col=b.dataset.c; LS.set('spot.col',S.col); sync(); if(gd) Plotly.relayout(gd,{'newshape.line.color':S.col,'newshape.fillcolor':rgba(S.col,.14)}); });
$('spUndo').onclick=()=>{ if(!gd||hist.length<1) return; hist.pop(); const prev=hist.length?JSON.parse(hist[hist.length-1]):{shapes:[],annotations:[]}; applying=true; Plotly.relayout(gd,{shapes:prev.shapes,annotations:prev.annotations}).then(()=>{ LS.set(key(),prev); applying=false; },()=>{ applying=false; }); };
$('spClear').onclick=()=>{ if(!gd) return; Plotly.relayout(gd,{shapes:[],annotations:[]}).then(save); };
$('spLog').onclick=()=>{ S.log=!S.log; sync(); render(true); };
$('spLv').onclick=()=>{ S.lv=!S.lv; sync(); render(false); };
$('spVw').onclick=()=>{ S.vw=!S.vw; LS.set('spot.vw',S.vw); sync(); render(false); };
$('spVp').onclick=()=>{ S.vp=!S.vp; LS.set('spot.vp',S.vp); sync(); render(false); };
$('spMkP').onclick=()=>mkGo(-1); $('spMkX').onclick=()=>mkGo(1); $('spMkV').onclick=()=>{ S.showM=!S.showM; render(false); }; $('spMkC').onclick=()=>{ S.marks=null; S.mi=-1; render(false); mkUI(); };
function alSync(){ const on=LS.get('spot.alert.'+S.sym,false); $('spAl').classList.toggle('on',on); $('spJr').classList.toggle('on',S.jr); }
$('spAl').onclick=()=>{ const k='spot.alert.'+S.sym; LS.set(k,!LS.get(k,false)); alSync(); hint(LS.get(k,false)?'Alerts on for '+S.sym+': you will get a sound and a banner when price touches a line, box edge or price line you drew.':''); try{ B.tone&&B.tone('flip'); }catch(e){} };
$('spJr').onclick=()=>{ S.jr=!S.jr; LS.set('spot.jr',S.jr); alSync(); render(false); if(S.jr&&!journal().length) hint('No journal trades for '+S.sym+' yet. Add some on the Journal page.'); };
function snapsUI(){ const a=LS.get('spot.snaps',[]); $('spSnaps').innerHTML=a.map((x,i)=>`<div style="border:1px solid #4a3410;background:#050505;padding:4px;width:210px"><img src="${x.img}" style="width:100%;cursor:pointer" data-i="${i}"><div style="font-size:11px;color:#a8690f">${x.sym} ${x.tf} · ${new Date(x.ts).toLocaleString()}</div><div style="display:flex;gap:6px;margin-top:3px"><a href="${x.img}" download="${x.sym}-${x.ts}.png" style="font-size:11px">save</a><a href="#" data-d="${i}" style="font-size:11px;color:#ff3b30">delete</a></div></div>`).join(''); $('spSnaps').querySelectorAll('img').forEach(im=>im.onclick=()=>{ const w=window.open(); if(w){ w.document.write('<body style="margin:0;background:#000"><img src="'+im.src+'" style="max-width:100%">'); } else { const o=document.createElement('div'); o.style.cssText='position:fixed;inset:0;background:#000d;z-index:999;display:flex;align-items:center;justify-content:center'; o.innerHTML='<img src="'+im.src+'" style="max-width:96%;max-height:96%">'; o.onclick=()=>o.remove(); document.body.appendChild(o); } }); $('spSnaps').querySelectorAll('[data-d]').forEach(a2=>a2.onclick=e=>{ e.preventDefault(); const l=LS.get('spot.snaps',[]); l.splice(+a2.dataset.d,1); LS.set('spot.snaps',l); snapsUI(); }); }
$('spSnap').onclick=()=>{ if(!gd||!window.Plotly||!Plotly.toImage) return; Plotly.toImage(gd,{format:'png',width:1500,height:760}).then(img=>{ const l=LS.get('spot.snaps',[]); l.unshift({sym:S.sym,tf:S.tf,ts:Date.now(),img}); while(l.length>6) l.pop(); LS.set('spot.snaps',l); snapsUI(); hint('Snapshot saved below the chart.'); }); };
$('spRef').onclick=()=>{ data(()=>render(false)); };
$('spTf').querySelectorAll('button').forEach(b=>b.onclick=()=>{ hist=[]; S.tf=b.dataset.v; LS.set('spot.tf',S.tf); sync(); data(()=>render(true)); });
$('spN').querySelectorAll('button').forEach(b=>b.onclick=()=>{ S.n=+b.dataset.v; LS.set('spot.n',S.n); sync(); render(true); });
$('spTy').querySelectorAll('button').forEach(b=>b.onclick=()=>{ S.type=b.dataset.v; LS.set('spot.type',S.type); sync(); render(false); });
$('spMa').querySelectorAll('button').forEach(b=>b.onclick=()=>{ const n=+b.dataset.v; S.ma=S.ma.includes(n)?S.ma.filter(x=>x!==n):S.ma.concat(n).sort((a,b)=>a-b); LS.set('spot.ma',S.ma); sync(); render(false); });
B.TABMAP.SPOT='spot'; B.TABMAP.CHART='spot'; B.TABMAP.CH='spot'; B.SUG.push(['SPOT','chart spotlight + drawing']);
if(!B.SFK.includes('spot')) B.SFK.push('spot'); B.KEYN.spot='⇧F9';
const tab=B.addTab('spot','SPOT · Chart','[data-tab="journal"]',''); const kb=document.createElement('span'); kb.className='fk'; kb.textContent='⇧F9'; tab.appendChild(kb);
window.bbSpot=function(sym){ if(sym) S.sym=String(sym).toUpperCase(); window.showTab('spot'); if(sym) setTimeout(()=>setSym(sym),0); };
B.PAGE_RENDER.spot=()=>{ $('spSym').value=S.sym; chips(); sync(); hint(); alSync(); snapsUI(); if(!timer) timer=setInterval(()=>{ const a=$('page-spot'); if(a&&a.classList.contains('active')&&!document.hidden&&gd&&S.tf!=='D'&&S.tool==='pan') data(()=>render(false)); },15000); data(()=>{ render(true); setTimeout(()=>{ try{ Plotly.Plots.resize('spChart'); }catch(e){} },80); }); };
})();
