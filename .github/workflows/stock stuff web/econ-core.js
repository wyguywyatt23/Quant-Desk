/* GEM core: data access, transforms and statistics for the Global Econ tab.
   Data files (written by update_econ.py): econ-fred.js, econ-wb.js, econ-imf.js, econ-curves.js, econ-trade.js.
   Series keys used everywhere:  F:<FRED id>   W:<World Bank code>|<ISO3>   I:<IMF code>|<ISO3>   C:<region>|<tenor>   M:<MACRO/MKT id>   P:<price symbol> */
(function(){
'use strict';
const EC=window.EC=window.EC||{};
const DAY=864e5, EPOCH=Date.UTC(1970,0,1);
const iso=n=>new Date(EPOCH+n*DAY).toISOString().slice(0,10);
const dms=s=>Date.parse(s+'T00:00:00Z');
EC.iso=iso; EC.dms=dms; EC.DAY=DAY;
const cache={fred:{},curve:{}};
EC.reset=()=>{ cache.fred={}; cache.curve={}; cache.mat={}; cache.cat=null; };
const D=k=>window[k]||{};
EC.data={fred:()=>D('ECON_FRED'),wb:()=>D('ECON_WB'),imf:()=>D('ECON_IMF'),curves:()=>D('ECON_CURVES'),trade:()=>D('ECON_TRADE')};

function decode(a){ if(!a||!a[2]||!a[2].length) return null; const d=[],v=a[2]; let n=a[0]; d.push(iso(n)); for(let i=0;i<a[1].length;i++){ n+=a[1][i]; d.push(iso(n)); } return {d,v}; }
/* FRED-style series by id: ECON_FRED first, then the MACRO / MKT tabs' own data */
EC.fred=function(id){
  if(cache.fred[id]!==undefined) return cache.fred[id];
  let s=null; const F=D('ECON_FRED');
  if(F.series&&F.series[id]) s=decode(F.series[id]);
  if(!s){ const M=window.MACRO&&MACRO.series&&MACRO.series[id]; if(M&&M[0]&&M[0].length) s={d:M[0],v:M[1]}; }
  if(!s){ const K=window.MKT&&MKT.series&&MKT.series[id]; if(K&&K[0]&&K[0].length) s={d:K[0],v:K[1]}; }
  return cache.fred[id]=s;
};
EC.fmeta=function(id){
  const F=D('ECON_FRED'); if(F.meta&&F.meta[id]) return F.meta[id];
  const M=(window.MACRO&&MACRO.meta||[]).find(m=>m.id===id); if(M) return {name:M.name,cat:'US '+M.cat.toLowerCase(),f:M.f,u:M.unit==='%'?'%':'',dp:M.dp,m:M.m};
  return {name:id,cat:'',f:'M',u:'',dp:2};
};
/* country / indicator catalogs */
EC.countries=()=>D('ECON_WB').countries||{};
EC.cname=i3=>{ const c=EC.countries()[i3]; if(c) return c.n; const n=(D('ECON_IMF').names||{})[i3]; return n||i3; };
EC.wbInd=()=>D('ECON_WB').ind||{};
EC.imfInd=()=>D('ECON_IMF').ind||{};
function yv(a){ if(!a) return null; const y=[],v=[]; for(let i=0;i<a[1].length;i++){ if(a[1][i]!=null){ y.push(a[0]+i); v.push(a[1][i]); } } return y.length?{y,v}:null; }
EC.wb=(ind,i3)=>{ const d=D('ECON_WB').data; return yv(d&&d[ind]&&d[ind][i3]); };
EC.imf=(ind,i3)=>{ const d=D('ECON_IMF').data; return yv(d&&d[ind]&&d[ind][i3]); };
EC.imfFirstFc=()=>D('ECON_IMF').firstForecast||new Date().getFullYear();
EC.last=s=>s&&s.v.length?{x:s.d?s.d[s.d.length-1]:s.y[s.y.length-1],v:s.v[s.v.length-1]}:null;
EC.wbAll=ind=>{ const d=D('ECON_WB').data&&D('ECON_WB').data[ind]; const o={}; if(d) for(const k in d){ const s=yv(d[k]); if(s) o[k]={y:s.y[s.y.length-1],v:s.v[s.v.length-1]}; } return o; };
EC.imfAll=(ind,year)=>{ const d=D('ECON_IMF').data&&D('ECON_IMF').data[ind]; const o={}; if(d) for(const k in d){ const a=d[k], i=year-a[0]; if(i>=0&&i<a[1].length&&a[1][i]!=null) o[k]=a[1][i]; } return o; };

/* year series (WB / IMF) -> date series so every transform works on both */
EC.yearsToDates=s=>s?{d:s.y.map(y=>y+'-12-31'),v:s.v.slice()}:null;

/* curves for non-US regions */
EC.curveSeries=(reg,ten)=>{ const k=reg+'|'+ten; if(cache.curve[k]!==undefined) return cache.curve[k]; const c=D('ECON_CURVES').curves; return cache.curve[k]=(c&&c[reg]&&c[reg][ten])?decode(c[reg][ten]):null; };
EC.TEN={'1M':1/12,'3M':.25,'4M':1/3,'6M':.5,'9M':.75,'1Y':1,'2Y':2,'3Y':3,'4Y':4,'5Y':5,'6Y':6,'7Y':7,'8Y':8,'9Y':9,'10Y':10,'15Y':15,'20Y':20,'25Y':25,'30Y':30,'40Y':40};
EC.REGS={
  US:{name:'US Treasury',src:'FRED / US Treasury',ten:['1M','3M','6M','1Y','2Y','3Y','5Y','7Y','10Y','20Y','30Y'],get:t=>EC.fred('DGS'+({'1M':'1MO','3M':'3MO','6M':'6MO'}[t]||parseInt(t)))},
  EUR:{name:'Euro area (ECB AAA govt)',src:'ECB',ten:['3M','6M','1Y','2Y','3Y','5Y','7Y','10Y','20Y','30Y'],get:t=>EC.curveSeries('EUR',t)},
  CAD:{name:'Canada (Bank of Canada)',src:'Bank of Canada',ten:['2Y','3Y','5Y','7Y','10Y','30Y'],get:t=>EC.curveSeries('CAD',t)},
  JPY:{name:'Japan (MOF JGB)',src:'Japan MOF',ten:['1Y','2Y','3Y','5Y','7Y','10Y','15Y','20Y','30Y','40Y'],get:t=>EC.curveSeries('JPY',t)}
};
EC.REAL={ten:['5Y','7Y','10Y','20Y','30Y'],get:t=>EC.fred('DFII'+parseInt(t))};
function bs(arr,x){ let lo=0,hi=arr.length-1,a=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(arr[m]<=x){ a=m; lo=m+1; } else hi=m-1; } return a; }
EC.bs=bs;
/* value on or just before a date (carry forward, no further than `max` days back) */
EC.at=(s,date,max)=>{ if(!s) return null; const i=bs(s.d,date); if(i<0) return null; if(max&&dms(date)-dms(s.d[i])>max*DAY) return null; return s.v[i]; };
/* curve on a given date -> [{t,label,y}] */
EC.curveOn=(get,tens,date)=>{ const o=[]; tens.forEach(t=>{ const s=get(t); const v=EC.at(s,date,10); if(v!=null) o.push({lab:t,t:EC.TEN[t],y:v}); }); return o; };
EC.curveLastDate=(get,tens)=>{ let best=''; tens.forEach(t=>{ const s=get(t); if(s&&s.d.length){ const x=s.d[s.d.length-1]; if(x>best) best=x; } }); return best||null; };
/* date x tenor matrix, one row per date of the reference tenor, last `years` years; values carried forward */
EC.curveMatrix=(reg,years,stepDays)=>{
  const R=EC.REGS[reg]; if(!R) return null; const key=reg+'|'+years+'|'+(stepDays||1); cache.mat=cache.mat||{}; if(cache.mat[key]) return cache.mat[key];
  const ref=R.get(R.ten.includes('10Y')?'10Y':R.ten[R.ten.length-1]); if(!ref) return null;
  const cut=years?iso(Math.floor((dms(ref.d[ref.d.length-1])-years*365.25*DAY)/DAY)):'0000';
  const dates=[]; let lastN=-1e9; for(let i=0;i<ref.d.length;i++){ if(ref.d[i]<cut) continue; const n=dms(ref.d[i])/DAY; if(n-lastN>=(stepDays||1)||i===ref.d.length-1){ dates.push(ref.d[i]); lastN=n; } }
  const tens=R.ten.filter(t=>R.get(t)), cols=tens.map(t=>{ const s=R.get(t); return dates.map(d=>EC.at(s,d,7)); });
  return cache.mat[key]={dates,tens,years:tens.map(t=>EC.TEN[t]),z:cols};
};

/* ---------- generic series resolver ---------- */
EC.get=function(key){
  const k=key.slice(0,2), r=key.slice(2);
  if(k==='F:'){ const s=EC.fred(r); if(!s) return null; const m=EC.fmeta(r); return {d:s.d,v:s.v,name:m.name,unit:m.u||'',cat:m.cat,f:m.f,src:'FRED '+r,dp:m.dp}; }
  if(k==='W:'){ const [ind,i3]=r.split('|'); const s=EC.wb(ind,i3); if(!s) return null; const m=EC.wbInd()[ind]||{n:ind,u:''}; const o=EC.yearsToDates(s); return Object.assign(o,{name:EC.cname(i3)+': '+m.n,unit:m.u||'',cat:'World Bank',f:'A',src:'World Bank '+ind,dp:2}); }
  if(k==='I:'){ const [ind,i3]=r.split('|'); const s=EC.imf(ind,i3); if(!s) return null; const m=EC.imfInd()[ind]||{n:ind,u:''}; const o=EC.yearsToDates(s); return Object.assign(o,{name:EC.cname(i3)+': '+m.n+' (IMF WEO incl. forecasts)',unit:m.u||'',cat:'IMF WEO',f:'A',src:'IMF WEO '+ind,dp:2,fcFrom:EC.imfFirstFc()+'-12-31'}); }
  if(k==='C:'){ const [reg,ten]=r.split('|'); const R=EC.REGS[reg]; if(!R) return null; const s=R.get(ten); if(!s) return null; return {d:s.d,v:s.v,name:R.name+' '+ten+' yield',unit:'%',cat:'Yield curves',f:'D',src:R.src,dp:2}; }
  if(k==='M:'){ const s=EC.fred(r); if(!s) return null; const m=EC.fmeta(r); return {d:s.d,v:s.v,name:m.name,unit:m.u||'',cat:m.cat,f:m.f,src:r,dp:m.dp}; }
  if(k==='P:'){ const f=window.PRICES_FEED&&PRICES_FEED.prices&&PRICES_FEED.prices[r]; if(!f||f.length<2) return null; return {d:f.map(x=>x[0]),v:f.map(x=>x[4]),name:r+' price (close)',unit:'$',cat:'Your price feed',f:'D',src:'price feed',dp:2}; }
  return null;
};
/* ---------- catalog / search ---------- */
EC.catalog=function(){
  if(cache.cat) return cache.cat; const out=[];
  const F=D('ECON_FRED'); const seen={};
  Object.keys(F.series||{}).forEach(id=>{ const m=F.meta[id]||{}; seen[id]=1; out.push({key:'F:'+id,name:m.name||id,cat:m.cat||'FRED',src:id}); });
  ((window.MACRO&&MACRO.meta)||[]).forEach(m=>{ if(m.cat!=='_'&&!seen[m.id]&&MACRO.series[m.id]){ seen[m.id]=1; out.push({key:'M:'+m.id,name:m.name,cat:'US '+m.cat.toLowerCase(),src:m.id}); } });
  ((window.MKT&&MKT.meta)||[]).forEach(m=>{ if(!seen[m.id]&&MKT.series&&MKT.series[m.id]){ seen[m.id]=1; out.push({key:'M:'+m.id,name:m.name,cat:'Market valuation',src:m.id}); } });
  const W=D('ECON_WB'), cs=W.countries||{};
  Object.keys(W.ind||{}).forEach(ind=>{ Object.keys(cs).forEach(i3=>{ if(W.data[ind]&&W.data[ind][i3]) out.push({key:'W:'+ind+'|'+i3,name:cs[i3].n+': '+W.ind[ind].n,cat:'World Bank',src:ind}); }); });
  const I=D('ECON_IMF'); Object.keys(I.ind||{}).forEach(ind=>{ Object.keys(I.data[ind]||{}).forEach(i3=>{ out.push({key:'I:'+ind+'|'+i3,name:EC.cname(i3)+': '+I.ind[ind].n+' (IMF, forecasts)',cat:'IMF WEO',src:ind}); }); });
  Object.keys(EC.REGS).forEach(reg=>EC.REGS[reg].ten.forEach(t=>{ if(EC.REGS[reg].get(t)) out.push({key:'C:'+reg+'|'+t,name:EC.REGS[reg].name+' '+t+' yield',cat:'Yield curves',src:reg}); }));
  const P=window.PRICES_FEED&&PRICES_FEED.prices; if(P) Object.keys(P).forEach(s=>{ if(P[s]&&P[s].length>20) out.push({key:'P:'+s,name:s+' price (your feed)',cat:'Your price feed',src:s}); });
  return cache.cat=out;
};
EC.search=function(q,max){
  const cat=EC.catalog(); const t=q.toLowerCase().split(/\s+/).filter(Boolean); if(!t.length) return cat.slice(0,0);
  const out=[]; for(let i=0;i<cat.length&&out.length<(max||60);i++){ const h=(cat[i].name+' '+cat[i].src+' '+cat[i].cat).toLowerCase(); if(t.every(x=>h.includes(x))) out.push(cat[i]); }
  return out;
};

/* ---------- transforms ---------- */
const yearsApart=f=>f==='D'?252:f==='W'?52:f==='M'?12:f==='Q'?4:1;
EC.periodsPerYear=yearsApart;
function yoy(s){ const d=[],v=[]; let j=0; for(let i=0;i<s.d.length;i++){ const t=dms(s.d[i])-365*DAY; while(j+1<i&&dms(s.d[j+1])<=t) j++; if(dms(s.d[j])<=t+10*DAY&&dms(s.d[j])>=t-40*DAY&&s.v[j]){ d.push(s.d[i]); v.push((s.v[i]/s.v[j]-1)*100); } } return {d,v}; }
function pchg(s,n){ const d=[],v=[]; for(let i=n;i<s.v.length;i++){ if(s.v[i-n]){ d.push(s.d[i]); v.push((s.v[i]/s.v[i-n]-1)*100); } } return {d,v}; }
function diff(s,n){ const d=[],v=[]; for(let i=n;i<s.v.length;i++){ d.push(s.d[i]); v.push(s.v[i]-s.v[i-n]); } return {d,v}; }
function ma(s,n){ const d=[],v=[]; let sum=0; for(let i=0;i<s.v.length;i++){ sum+=s.v[i]; if(i>=n) sum-=s.v[i-n]; if(i>=n-1){ d.push(s.d[i]); v.push(sum/n); } } return {d,v}; }
function mean(a){ let s=0; for(const x of a) s+=x; return a.length?s/a.length:NaN; }
function sd(a){ const m=mean(a); let s=0; for(const x of a) s+=(x-m)*(x-m); return a.length>1?Math.sqrt(s/(a.length-1)):NaN; }
EC.mean=mean; EC.sd=sd;
EC.TF=[['lvl','Level'],['yoy','% change YoY'],['pch','% change (1 period)'],['diff','Change (1 period)'],['diff12','Change YoY (points)'],['ma','Moving avg (n)'],['idx','Index = 100 at start'],['z','Z-score'],['log','Log'],['rank','Percentile rank'],['ann','Annualized 3-period %']];
EC.tf=function(s,kind,n,f){
  if(!s||!s.v.length) return null; n=Math.max(1,+n||12);
  switch(kind){
    case 'yoy': return yoy(s);
    case 'pch': return pchg(s,1);
    case 'diff': return diff(s,1);
    case 'diff12': { const y=yearsApart(f||'M'); return diff(s,y>=252?252:y); }
    case 'ma': return ma(s,n);
    case 'idx': { let b=0; while(b<s.v.length&&!s.v[b]) b++; return b<s.v.length?{d:s.d.slice(b),v:s.v.slice(b).map(x=>x/s.v[b]*100)}:null; }
    case 'z': { const m=mean(s.v),q=sd(s.v); return {d:s.d,v:s.v.map(x=>(x-m)/q)}; }
    case 'log': return {d:s.d.filter((_,i)=>s.v[i]>0),v:s.v.filter(x=>x>0).map(Math.log)};
    case 'rank': { const sorted=s.v.slice().sort((a,b)=>a-b); return {d:s.d,v:s.v.map(x=>{ let lo=0,hi=sorted.length; while(lo<hi){ const m=(lo+hi)>>1; if(sorted[m]<x) lo=m+1; else hi=m; } return lo/(sorted.length-1)*100; })}; }
    case 'ann': return pchg(s,3).v.length?(()=>{ const p=pchg(s,3); return {d:p.d,v:p.v.map(x=>(Math.pow(1+x/100,4)-1)*100)}; })():null;
    default: return {d:s.d,v:s.v};
  }
};
/* combine two series: op in - / * + ; b is carried forward onto a's dates */
EC.calc=function(a,b,op){
  if(!a||!b) return null; const d=[],v=[];
  for(let i=0;i<a.d.length;i++){ const y=EC.at(b,a.d[i],45); if(y==null) continue; let r; if(op==='-') r=a.v[i]-y; else if(op==='+') r=a.v[i]+y; else if(op==='*') r=a.v[i]*y; else { if(!y) continue; r=a.v[i]/y; } d.push(a.d[i]); v.push(r); }
  return d.length?{d,v}:null;
};
EC.slice=(s,from,to)=>{ if(!s) return s; let i=0,j=s.d.length; if(from){ i=bs(s.d,from); if(i<0) i=0; else if(s.d[i]<from) i++; } if(to){ j=bs(s.d,to)+1; } return i<j?{d:s.d.slice(i,j),v:s.v.slice(i,j)}:{d:[],v:[]}; };
/* resample to month-end values (last obs of each month) so series of different frequency can be compared */
EC.monthly=s=>{ if(!s) return null; const m={}; for(let i=0;i<s.d.length;i++) m[s.d[i].slice(0,7)]=s.v[i]; const k=Object.keys(m).sort(); return {d:k.map(x=>x+'-01'),v:k.map(x=>m[x])}; };
/* align several series onto monthly keys; returns {keys,cols} (nulls where missing) */
EC.alignMonthly=list=>{ const ms=list.map(s=>{ const m={}; if(s) for(let i=0;i<s.d.length;i++) m[s.d[i].slice(0,7)]=s.v[i]; return m; }); const all={}; ms.forEach(m=>Object.keys(m).forEach(k=>all[k]=1)); const keys=Object.keys(all).sort(); return {keys,cols:ms.map(m=>keys.map(k=>m[k]==null?null:m[k]))}; };

/* ---------- statistics ---------- */
EC.corr=(a,b)=>{ const x=[],y=[]; for(let i=0;i<a.length;i++) if(a[i]!=null&&b[i]!=null&&isFinite(a[i])&&isFinite(b[i])){ x.push(a[i]); y.push(b[i]); } if(x.length<3) return NaN; const mx=mean(x),my=mean(y); let sxy=0,sxx=0,syy=0; for(let i=0;i<x.length;i++){ sxy+=(x[i]-mx)*(y[i]-my); sxx+=(x[i]-mx)**2; syy+=(y[i]-my)**2; } return sxy/Math.sqrt(sxx*syy); };
EC.ols=(a,b)=>{ const x=[],y=[]; for(let i=0;i<a.length;i++) if(a[i]!=null&&b[i]!=null){ x.push(a[i]); y.push(b[i]); } const n=x.length; if(n<3) return null; const mx=mean(x),my=mean(y); let sxy=0,sxx=0; for(let i=0;i<n;i++){ sxy+=(x[i]-mx)*(y[i]-my); sxx+=(x[i]-mx)**2; } const slope=sxy/sxx, ic=my-slope*mx; let ssr=0,sst=0; for(let i=0;i<n;i++){ ssr+=(y[i]-ic-slope*x[i])**2; sst+=(y[i]-my)**2; } return {slope,ic,r2:1-ssr/sst,n,x,y}; };
EC.pct=(arr,v)=>{ const s=arr.filter(x=>x!=null&&isFinite(x)).sort((a,b)=>a-b); if(!s.length) return NaN; let lo=0,hi=s.length; while(lo<hi){ const m=(lo+hi)>>1; if(s[m]<v) lo=m+1; else hi=m; } return lo/Math.max(1,s.length-1); };
EC.quantile=(arr,q)=>{ const s=arr.filter(x=>x!=null&&isFinite(x)).sort((a,b)=>a-b); if(!s.length) return NaN; const p=(s.length-1)*q, i=Math.floor(p); return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(p-i); };
EC.normCdf=x=>{ const t=1/(1+0.2316419*Math.abs(x)), d=0.3989423*Math.exp(-x*x/2), p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274)))); return x>0?1-p:p; };

/* ---------- formatting ---------- */
EC.fmt=function(v,unit,dp){
  if(v==null||!isFinite(v)) return '—'; const a=Math.abs(v);
  if(unit==='%') return v.toFixed(dp==null?2:Math.min(dp,2))+'%';
  const big=x=>{ const u=[[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']]; for(const [d,s] of u) if(a>=d) return (v/d).toFixed(Math.abs(v/d)>=100?0:Math.abs(v/d)>=10?1:2)+s; return v.toFixed(a>=100?0:2); };
  if(unit==='$') return (v<0?'-':'')+'$'+(a>=1e3?big().replace('-',''):a.toFixed(a>=100?0:2));
  if(unit==='#') return big();
  return a>=1e6?big():a>=1000?v.toLocaleString('en-US',{maximumFractionDigits:0}):a>=100?v.toFixed(1):a>=1?v.toFixed(2):v.toFixed(3);
};
EC.PAL=['#ff9f1a','#6aa0d8','#33dd66','#ff5544','#c78cff','#00d1c1','#f5a3c7','#e6e600','#a0a0a0','#ff7f50'];
EC.accent=()=>{ try{ const c=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); return c||'#ff9f1a'; }catch(e){ return '#ff9f1a'; } };
EC.layout=function(extra){
  const ac=EC.accent();
  const L={paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:ac,size:11},margin:{l:56,r:20,t:14,b:34},dragmode:'pan',hovermode:'x unified',legend:{orientation:'h',y:1.12,font:{size:10}},
    xaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',showspikes:true,spikecolor:'#8a6a2a',spikethickness:1},yaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',zerolinecolor:'#4a3410'}};
  if(extra) for(const k in extra){ L[k]=(extra[k]&&typeof extra[k]==='object'&&!Array.isArray(extra[k])&&L[k])?Object.assign({},L[k],extra[k]):extra[k]; }
  return L;
};
EC.CFG={responsive:true,scrollZoom:true,displaylogo:false};
EC.recShapes=function(from,to){
  const r=EC.fred('USREC'); if(!r) return []; const out=[]; let s=null;
  for(let i=0;i<r.d.length;i++){ if(r.v[i]>=1&&s==null) s=r.d[i]; if((r.v[i]<1||i===r.d.length-1)&&s!=null){ const e=r.v[i]<1?r.d[i]:to; if(e>=from) out.push({type:'rect',xref:'x',yref:'paper',x0:s<from?from:s,x1:e,y0:0,y1:1,fillcolor:'rgba(255,159,26,0.12)',line:{width:0},layer:'below'}); s=null; } }
  return out;
};
EC.have=()=>{ const F=D('ECON_FRED'); return {fred:Object.keys(F.series||{}).length,wb:Object.keys(D('ECON_WB').data||{}).length,imf:Object.keys(D('ECON_IMF').data||{}).length,curves:Object.keys(D('ECON_CURVES').curves||{}).length,trade:Object.keys(D('ECON_TRADE').data||{}).length}; };
EC.csv=function(cols){  /* cols=[{name,d,v}] -> CSV text (union of dates) */
  const all={}; cols.forEach((c,i)=>{ for(let k=0;k<c.d.length;k++){ (all[c.d[k]]=all[c.d[k]]||{})[i]=c.v[k]; } });
  const ks=Object.keys(all).sort(); const q=s=>'"'+String(s).replace(/"/g,'""')+'"';
  return ['date,'+cols.map(c=>q(c.name)).join(',')].concat(ks.map(k=>k+','+cols.map((c,i)=>all[k][i]==null?'':all[k][i]).join(','))).join('\n');
};
})();
