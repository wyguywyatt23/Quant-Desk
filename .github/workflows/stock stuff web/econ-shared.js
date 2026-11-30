/* Shared helpers for the MACRO, MKT and HEALTH tabs:
   - QD.spy()          SPY price history (real SPY closes from the price feed, earlier years scaled from the S&P 500 index)
   - QD.spyTrace(...)  a ready Plotly line for the SPY reference on a right-hand axis
   - QD.explain(id)    the plain-English "what is this / how to read it / why it matters" box for a metric */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const QD=window.QD=window.QD||{};
QD.SPY_COLOR='#6aa0d8';
let cache=null, cacheKey='';

function ser(obj,id){ const s=obj&&obj.series&&obj.series[id]; return s&&s[0]&&s[0].length?{d:s[0],v:s[1]}:null; }
function bsearch(arr,x){ let lo=0,hi=arr.length-1,ans=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(arr[m]<=x){ ans=m; lo=m+1; } else hi=m-1; } return ans; }

/* S&P 500 index history: monthly (multpl, back to 1871) before the daily FRED series starts */
QD.spx=function(){
  const mk=ser(window.MKT,'SPXM'), mc=ser(window.MACRO,'SP500');
  const d=[],v=[];
  const cut=mc?mc.d[0]:'9999';
  if(mk) for(let i=0;i<mk.d.length;i++){ if(mk.d[i]<cut){ d.push(mk.d[i]); v.push(mk.v[i]); } }
  if(mc) for(let i=0;i<mc.d.length;i++){ d.push(mc.d[i]); v.push(mc.v[i]); }
  return d.length?{d,v}:null;
};
QD.spy=function(){
  const f=window.PRICES_FEED&&window.PRICES_FEED.prices&&window.PRICES_FEED.prices.SPY;
  const x=QD.spx();
  const key=(x?x.d.length+x.d[x.d.length-1]:'0')+'|'+(f?f.length+f[f.length-1][0]:'0');
  if(cache&&key===cacheKey) return cache;
  let out=null;
  if(f&&f.length>20){
    const d=f.map(r=>r[0]), v=f.map(r=>r[4]);
    if(x){
      const i=bsearch(x.d,d[0]); let ratio=10;
      if(i>=0) ratio=x.v[i]/v[0];
      const dd=[],vv=[];
      for(let k=0;k<x.d.length;k++){ if(x.d[k]<d[0]){ dd.push(x.d[k]); vv.push(x.v[k]/ratio); } }
      out={d:dd.concat(d),v:vv.concat(v),realFrom:d[0]};
    } else out={d,v,realFrom:d[0]};
  } else if(x){ out={d:x.d,v:x.v.map(a=>a/10),realFrom:null}; }
  cache=out; cacheKey=key; return out;
};
/* trace + layout bits for the reference line, limited to the dates the main chart shows */
QD.spyTrace=function(from,to,name){
  const s=QD.spy(); if(!s||!from) return null;
  let i=bsearch(s.d,from); if(i<0) i=0; let j=bsearch(s.d,to||'9999'); if(j<i) return null;
  return {x:s.d.slice(i,j+1),y:s.v.slice(i,j+1),yaxis:'y2',type:'scatter',mode:'lines',name:name||'SPY',line:{color:QD.SPY_COLOR,width:1.2},opacity:.85,
    hovertemplate:'SPY $%{y:,.2f}<extra></extra>'};
};
QD.spyLog=false; try{ QD.spyLog=localStorage.getItem('qd-spy-log')==='1'; }catch(e){}
QD.setSpyLog=function(on){ QD.spyLog=!!on; try{ localStorage.setItem('qd-spy-log', on?'1':'0'); }catch(e){} };
QD.spyAxis=function(){ return {overlaying:'y',side:'right',type:QD.spyLog?'log':'linear',showgrid:false,color:QD.SPY_COLOR,tickprefix:'$',linecolor:'#4a3410',tickfont:{size:10}}; };
QD.spyNote=function(){
  const s=QD.spy(); if(!s) return 'SPY reference not available yet.';
  return s.realFrom?('Blue line = SPY (right axis, '+(QD.spyLog?'log':'linear')+' scale). Real SPY closes from '+s.realFrom+'; earlier years are the S&P 500 index divided to SPY scale. Price only, no dividends.')
    :'Blue line = S&P 500 index at SPY scale (right axis, '+(QD.spyLog?'log':'linear')+' scale).';
};

/* explanation box */
QD.explain=function(id,meta){
  const e=(window.EXPLAIN||{})[id];
  let h='<div class="qdx">';
  if(e){
    h+='<div><b>What it is</b>'+esc(e.w)+'</div><div><b>How to read it</b>'+esc(e.r)+'</div><div><b>Why it matters</b>'+esc(e.y)+'</div>';
  } else h+='<div><b>What it is</b>'+esc(meta&&meta.name||id)+'. No written explanation yet. Add one for '+esc(id)+' in explain-data.js.</div>';
  if(meta&&meta.note) h+='<div class="qdn"><b>Note</b>'+esc(meta.note)+'</div>';
  return h+'</div>';
};
QD.explainCss=function(){
  if(document.getElementById('qdCss')) return;
  const s=document.createElement('style'); s.id='qdCss';
  s.textContent='.qdx{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;padding:8px 12px 10px;border-top:1px solid #2a1d08;background:#0a0702}'+
  '.qdx div{font-size:12.5px;line-height:1.5;color:#e6c27a}.qdx b{display:block;color:#ff9f1a;text-transform:uppercase;letter-spacing:.05em;font-size:10.5px;margin-bottom:2px}'+
  '.qdx .qdn{color:#8a6a2a}.qdspy{font-size:11px;color:#8a6a2a;padding:2px 12px 6px}.qdspy label{color:#6aa0d8;cursor:pointer}.qdspy input{vertical-align:middle;margin-right:4px}';
  document.head.appendChild(s);
};
QD.explainCss();
})();
