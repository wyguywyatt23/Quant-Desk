/* HEALTH: one score for how healthy the US economy looks, built from every scored MACRO (FRED) and MKT (valuation, sentiment, leverage, earnings) series.
   Each indicator is turned into a 0-100 score = where today's reading sits in its own history (percentile), flipped when lower is better.
   Indicators are averaged into pillars, pillars into an Economy score and a Market score, and those into the headline. All in the browser; no extra downloads. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='health.css'; document.head.appendChild(css);
const F=Object.assign({base:'240',yrs:'10',spy:true,pillar:'',sel:'',sort:'pillar'},LS.get('health.f',{}));
const save=()=>LS.set('health.f',F);
const DAY=864e5, dms=s=>Date.parse(s+'T00:00:00Z');
const TL_START=[1985,1];          // first month of the score timeline
const ECON_W=0.75;                // headline = 75% Economy + 25% Market

/* ---------- pillars ---------- */
const PILLARS=[
 {k:'labor', n:'Jobs & labor', g:'E', w:18},
 {k:'growth',n:'Growth & spending', g:'E', w:20},
 {k:'infl',  n:'Inflation (near 2% is best)', g:'E', w:14},
 {k:'house', n:'Housing', g:'E', w:9},
 {k:'credit',n:'Household & bank credit', g:'E', w:11},
 {k:'fin',   n:'Financial conditions', g:'E', w:14},
 {k:'earn',  n:'Corporate profits', g:'E', w:7},
 {k:'val',   n:'Stock valuation (high = reasonably priced)', g:'M', w:60},
 {k:'sent',  n:'Sentiment & leverage', g:'M', w:40}
];
/* [id, source M=macro K=mkt, pillar, direction (+ higher is healthier, - lower is healthier), transform, weight, fallback id]
   transforms: lvl = the reading itself, yoy = % change from a year ago, d2yoy = distance of the yearly % change from 2%, d2lvl = distance of the level from 2 */
const IND=[
 ['UNRATE','M','labor',-1,'lvl',1.5],['U6RATE','M','labor',-1,'lvl',1],['CIVPART','M','labor',1,'lvl',.6],['LNS12300060','M','labor',1,'lvl',1],
 ['PAYEMS','M','labor',1,'yoy',1],['ICSA','M','labor',-1,'lvl',1.2],['CCSA','M','labor',-1,'lvl',1],['JTSJOL','M','labor',1,'lvl',.8],['JTSQUR','M','labor',1,'lvl',.6],
 ['SAHMREALTIME','M','labor',-1,'lvl',1.2],['TEMPHELPS','M','labor',1,'yoy',.6],['AWHAETP','M','labor',1,'lvl',.5],
 ['GDPC1','M','growth',1,'yoy',1],['A191RL1Q225SBEA','M','growth',1,'lvl',.8],['RSAFS','M','growth',1,'yoy',1],['INDPRO','M','growth',1,'yoy',1],['TCU','M','growth',1,'lvl',.7],
 ['DGORDER','M','growth',1,'yoy',.6],['PSAVERT','M','growth',1,'lvl',.4],['UMCSENT','M','growth',1,'lvl',.8],['CFNAI','M','growth',1,'lvl',1],['RECPROUSM156N','M','growth',-1,'lvl',1.2],
 ['PCEC96','M','growth',1,'yoy',1],['DSPIC96','M','growth',1,'yoy',1],['TSIFRGHT','M','growth',1,'yoy',.5],
 ['CPIAUCSL','M','infl',-1,'d2yoy',1.5],['CPILFESL','M','infl',-1,'d2yoy',1],['PCEPILFE','M','infl',-1,'d2yoy',1.5],['CUSR0000SAH1','M','infl',-1,'d2yoy',.6],
 ['T5YIE','M','infl',-1,'d2lvl',.8],['T10YIE','M','infl',-1,'d2lvl',.6],['MICH','M','infl',-1,'d2lvl',.8],
 ['HOUST','M','house',1,'lvl',1],['PERMIT','M','house',1,'lvl',1],['HSN1F','M','house',1,'lvl',.8],['EXHOSLUSM495S','M','house',1,'lvl',.8],
 ['MORTGAGE30US','M','house',-1,'lvl',1],['MSACSR','M','house',-1,'lvl',.6],['DRSFRMACBS','M','house',-1,'lvl',.8],
 ['TDSP','M','credit',-1,'lvl',1],['DRCCLACBS','M','credit',-1,'lvl',1],['DRALACBS','M','credit',-1,'lvl',1],['HDTGPDUSQ163N','M','credit',-1,'lvl',.6],['DRTSCILM','M','credit',-1,'lvl',1],
 ['T10Y2Y','M','fin',1,'lvl',.8],['T10Y3M','M','fin',1,'lvl',1],['BAMLH0A0HYM2','M','fin',-1,'lvl',1.3],['NFCI','M','fin',-1,'lvl',1],['STLFSI4','M','fin',-1,'lvl',1],
 ['VIXCLS','M','fin',-1,'lvl',.8],['DFII10','M','fin',-1,'lvl',.5],['FYFSGDA188S','M','fin',1,'lvl',.4],['GFDEGDQ188S','M','fin',-1,'lvl',.4],
 ['A446RC1Q027SBEA','M','earn',1,'yoy',1,'CP'],['EPSG','K','earn',1,'lvl',1],['NPM','K','earn',1,'lvl',.7],['CPM','K','earn',1,'lvl',.7],
 ['CAPE','K','val',-1,'lvl',1.2],['PE','K','val',-1,'lvl',1],['PS','K','val',-1,'lvl',.8],['PB','K','val',-1,'lvl',.6],['ERP','K','val',1,'lvl',1],['PEG5','K','val',-1,'lvl',1],
 ['FNG','K','sent',1,'lvl',1],['FNG_PC','K','sent',-1,'lvl',.6],['FNG_VIX','K','sent',-1,'lvl',.8],['MARGINYOY','K','sent',-1,'lvl',1]
].map(a=>({id:a[0],src:a[1],pil:a[2],dir:a[3],tf:a[4],w:a[5],alt:a[6]||null}));

/* ---------- data access ---------- */
const mac=()=>window.MACRO||{meta:[],series:{}}, mkt=()=>window.MKT||{meta:[],series:{}};
function rawSeries(id,src){ const D=src==='K'?mkt():mac(); const s=D.series&&D.series[id]; return s&&s[0]&&s[0].length>1?{d:s[0],v:s[1]}:null; }
function metaOf(id,src){ const D=src==='K'?mkt():mac(); return (D.meta||[]).find(m=>m.id===id)||{id,name:id,unit:'',dp:1,m:1,cat:''}; }
function yoyOf(p){
  const d=[],v=[]; let j=0;
  for(let i=0;i<p.d.length;i++){
    const t=dms(p.d[i])-365*DAY;
    while(j+1<i&&dms(p.d[j+1])<=t) j++;
    if(dms(p.d[j])<=t+8*DAY&&p.v[j]){ d.push(p.d[i]); v.push((p.v[i]/p.v[j]-1)*100); }
  }
  return {d,v};
}
function freqOf(p){
  const n=p.d.length, k=Math.min(12,n-1), g=[];
  for(let i=n-k;i<n;i++) g.push((dms(p.d[i])-dms(p.d[i-1]))/DAY);
  g.sort((a,b)=>a-b); const m=g[g.length>>1];
  return m<=4?{f:'D',age:30}:m<=10?{f:'W',age:35}:m<=45?{f:'M',age:130}:m<=120?{f:'Q',age:270}:{f:'A',age:420};
}
/* transformed series for one indicator: {d,v, disp:{d,v} what to show as the reading} */
function transformed(ind){
  let id=ind.id, src=ind.src, p=rawSeries(id,src);
  if(!p&&ind.alt){ id=ind.alt; p=rawSeries(id,src); }
  if(!p) return null;
  const m=metaOf(id,src);
  let disp=p, t=p;
  if(ind.tf==='yoy'||ind.tf==='d2yoy'){ disp=yoyOf(p); if(disp.d.length<2) return null; t=disp; }
  if(ind.tf==='d2yoy'||ind.tf==='d2lvl') t={d:t.d,v:t.v.map(x=>Math.abs(x-2))};
  return {id,src,m,t,disp,raw:p,fr:freqOf(t)};
}

/* ---------- monthly timeline + scoring ---------- */
function monthsList(){
  const out=[]; const now=new Date(); const ey=now.getUTCFullYear(), em=now.getUTCMonth()+1;
  for(let y=TL_START[0],m=TL_START[1]; y<ey||(y===ey&&m<=em); ){ out.push(y+'-'+String(m).padStart(2,'0')); if(++m>12){ m=1; y++; } }
  return out;
}
function monthly(tr,months){
  const {d,v}=tr.t, out=new Array(months.length).fill(null), maxAge=tr.fr.age; let j=-1;
  for(let k=0;k<months.length;k++){
    const end=months[k]+'-31';
    while(j+1<d.length&&d[j+1]<=end) j++;
    if(j>=0){ const e=Math.min(dms(months[k]+'-28')+3*DAY,Date.now()); if((e-dms(d[j]))/DAY<=maxAge&&v[j]!=null&&isFinite(v[j])) out[k]=v[j]; }
  }
  return out;
}
function pctScore(arr,k,W,dir){
  const x=arr[k]; if(x==null) return null;
  let less=0,eq=0,n=0; for(let i=Math.max(0,k-W+1);i<=k;i++){ const y=arr[i]; if(y==null) continue; n++; if(y<x) less++; else if(y===x) eq++; }
  if(n<36) return null;
  const r=(less+0.5*eq)/n; return (dir>0?r:1-r)*100;
}
let CACHE=null;
function build(){
  const key=(mac().updated||'')+'|'+(mkt().updated||'')+'|'+F.base+'|'+Object.keys(mac().series||{}).length+'|'+Object.keys(mkt().series||{}).length;
  if(CACHE&&CACHE.key===key) return CACHE;
  const months=monthsList(), N=months.length, W=F.base==='all'?N:+F.base;
  const inds=[], missing=[], stale=[];
  IND.forEach(ind=>{
    const tr=transformed(ind);
    if(!tr){ missing.push(ind); return; }
    const mv=monthly(tr,months);
    if(mv[N-1]==null){ stale.push({ind,tr}); return; }
    const sc=new Array(N).fill(null); for(let k=0;k<N;k++) sc[k]=pctScore(mv,k,W,ind.dir);
    if(sc[N-1]==null){ stale.push({ind,tr}); return; }
    inds.push(Object.assign({},ind,{tr,mv,sc}));
  });
  const P={}; PILLARS.forEach(p=>P[p.k]=new Array(N).fill(null));
  for(let k=0;k<N;k++) PILLARS.forEach(p=>{
    let s=0,w=0,c=0; inds.forEach(i=>{ if(i.pil===p.k&&i.sc[k]!=null){ s+=i.sc[k]*i.w; w+=i.w; c++; } });
    if(c>=2) P[p.k][k]=s/w;
  });
  const grp=(g,minP)=>{ const a=new Array(N).fill(null); for(let k=0;k<N;k++){ let s=0,w=0,c=0; PILLARS.forEach(p=>{ if(p.g===g&&P[p.k][k]!=null){ s+=P[p.k][k]*p.w; w+=p.w; c++; } }); if(c>=minP) a[k]=s/w; } return a; };
  const E=grp('E',4), M=grp('M',1), O=new Array(N).fill(null);
  for(let k=0;k<N;k++){ if(E[k]!=null) O[k]=M[k]!=null?ECON_W*E[k]+(1-ECON_W)*M[k]:E[k]; }
  CACHE={key,months,N,W,inds,missing,stale,P,E,M,O};
  return CACHE;
}

/* ---------- display helpers ---------- */
const col=s=>s==null?'#8a6a2a':s>=70?'#33dd66':s>=55?'#9bd94a':s>=45?'#ffd60a':s>=30?'#ff9500':'#ff5544';
const lab=s=>s==null?'no data':s>=70?'Strong':s>=55?'Healthy':s>=45?'Mixed':s>=30?'Weakening':'Stressed';
function scaled(x,dp){ const a=Math.abs(x); const u=[[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']]; for(const [d,s] of u) if(a>=d){ const v=x/d; return v.toFixed(Math.abs(v)>=100?0:Math.min(dp,Math.abs(v)>=10?1:2))+s; } return x.toFixed(a>=100?0:dp); }
function fmtV(v,m,yoy){
  if(v==null||!isFinite(v)) return '—';
  if(yoy) return (v>0?'+':'')+v.toFixed(1)+'%';
  const x=v*(m.m||1), neg=x<0, ax=Math.abs(x);
  switch(m.unit){
    case '%': return x.toFixed(m.dp)+'%';
    case '$': return (neg?'-':'')+'$'+scaled(ax,m.dp);
    case '#': return (neg?'-':'')+scaled(ax,m.dp);
    case '$p': return (neg?'-':'')+'$'+ax.toFixed(2);
    default: return (+x.toFixed(m.dp)).toLocaleString('en-US',{minimumFractionDigits:m.dp>0&&ax<1e4?m.dp:0,maximumFractionDigits:m.dp});
  }
}
const last=a=>a[a.length-1];
function delta(arr,N,back){ const a=arr[N-1], b=arr[N-1-back]; return a==null||b==null?null:a-b; }
const dtxt=d=>d==null?'':(d>0?'+':'')+d.toFixed(1);
const dcls=d=>d==null?'fl':d>1?'up':d<-1?'dn':'fl';

function gauge(score,size){
  const w=size||260, cx=w/2, cy=w/2+6, r=w/2-14, ang=s=>Math.PI*(1-s/100);
  const pt=(s,rr)=>[cx+rr*Math.cos(ang(s)),cy-rr*Math.sin(ang(s))];
  const seg=(a,b,c)=>{ const p1=pt(a,r),p2=pt(b,r); return `<path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} A${r} ${r} 0 0 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" stroke="${c}" stroke-width="13" fill="none"/>`; };
  let svg=`<svg viewBox="0 0 ${w} ${w/2+30}" class="hlg">`+seg(0,30,'#ff5544')+seg(30,45,'#ff9500')+seg(45,55,'#ffd60a')+seg(55,70,'#9bd94a')+seg(70,100,'#33dd66');
  if(score!=null){ const p=pt(score,r-22); svg+=`<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="6" fill="#fff"/>`; }
  svg+=`<text x="${cx}" y="${cy-r*0.38}" text-anchor="middle" class="hlgv" fill="${col(score)}">${score==null?'—':score.toFixed(0)}</text><text x="${cx}" y="${cy+22}" text-anchor="middle" class="hlgl" fill="${col(score)}">${lab(score)}</text></svg>`;
  return svg;
}
function spark(arr,from,to){
  const xs=[],ys=[]; for(let k=from;k<=to;k++) if(arr[k]!=null){ xs.push(k-from); ys.push(arr[k]); }
  if(ys.length<2) return '';
  const n=to-from||1, pts=xs.map((x,i)=>(x/n*200).toFixed(1)+','+(44-ys[i]/100*40).toFixed(1));
  const l=pts[pts.length-1].split(',');
  return `<svg viewBox="0 0 200 48" preserveAspectRatio="none"><line x1="0" x2="200" y1="${44-0.55*40}" y2="${44-0.55*40}" stroke="#2a1d08" stroke-dasharray="3 3"/><polyline fill="none" stroke="${col(last(ys))}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${pts.join(' ')}"/><circle cx="${l[0]}" cy="${l[1]}" r="2.2" fill="#fff"/></svg>`;
}

/* ---------- warning lights (plain rules on the raw readings, not part of the score) ---------- */
function latestRaw(id,src){ const p=rawSeries(id,src||'M'); if(!p) return null; const n=p.d.length; return {v:p.v[n-1],d:p.d[n-1],p}; }
function ago(p,days){ const t=dms(last(p.d))-days*DAY; let k=p.d.length-1; while(k>0&&dms(p.d[k])>t) k--; return dms(p.d[k])<t-100*DAY?null:p.v[k]; }
function lights(){
  const L=[], add=(name,test)=>{ try{ const r=test(); L.push(Object.assign({name},r||{state:'na',txt:'no data'})); }catch(e){ L.push({name,state:'na',txt:'no data'}); } };
  const num=(id,src,fn)=>{ const x=latestRaw(id,src); if(!x) return null; return fn(x); };
  add('Sahm rule at 0.5 or more (recession signal)',()=>num('SAHMREALTIME','M',x=>({state:x.v>=0.5?'on':'ok',txt:x.v.toFixed(2)})));
  add('Unemployment up 0.5+ points in a year',()=>num('UNRATE','M',x=>{ const a=ago(x.p,365); return a==null?null:{state:x.v-a>=0.5?'on':'ok',txt:(x.v-a>=0?'+':'')+(x.v-a).toFixed(1)+' pts'}; }));
  add('Yield curve inverted (10y minus 3m below 0)',()=>num('T10Y3M','M',x=>({state:x.v<0?'on':'ok',txt:x.v.toFixed(2)+'%'})));
  add('High-yield credit spread above 5%',()=>num('BAMLH0A0HYM2','M',x=>({state:x.v>5?'on':'ok',txt:x.v.toFixed(2)+'%'})));
  add('Financial conditions tighter than average (NFCI above 0)',()=>num('NFCI','M',x=>({state:x.v>0?'on':'ok',txt:x.v.toFixed(2)})));
  add('VIX above 30 (market fear)',()=>num('VIXCLS','M',x=>({state:x.v>30?'on':'ok',txt:x.v.toFixed(1)})));
  add('Real GDP shrinking (latest quarter negative)',()=>num('A191RL1Q225SBEA','M',x=>({state:x.v<0?'on':'ok',txt:x.v.toFixed(1)+'%'})));
  add('Recession probability above 20%',()=>num('RECPROUSM156N','M',x=>({state:x.v>20?'on':'ok',txt:x.v.toFixed(1)+'%'})));
  add('Initial jobless claims above 300K',()=>num('ICSA','M',x=>({state:x.v>300000?'on':'ok',txt:scaled(x.v,0)})));
  add('Inflation above 4% (CPI, year over year)',()=>num('CPIAUCSL','M',x=>{ const y=yoyOf(x.p); return y.d.length?{state:last(y.v)>4?'on':'ok',txt:last(y.v).toFixed(1)+'%'}:null; }));
  add('Shiller CAPE above 30 (expensive stocks)',()=>num('CAPE','K',x=>({state:x.v>30?'on':'ok',txt:x.v.toFixed(1)})));
  add('Margin debt up 30%+ in a year (leverage)',()=>num('MARGINYOY','K',x=>({state:x.v>30?'on':'ok',txt:(x.v>0?'+':'')+x.v.toFixed(0)+'%'})));
  add('Fear & Greed at an extreme (under 25 or over 75)',()=>num('FNG','K',x=>({state:x.v<25||x.v>75?'on':'ok',txt:x.v.toFixed(0)})));
  return L;
}

/* ---------- recessions for shading + the "how did the score look" table ---------- */
function recPairs(){
  const r=rawSeries('USREC','M')||rawSeries('USREC','K'); if(!r) return [];
  const out=[]; let s=null;
  for(let i=0;i<r.d.length;i++){ if(r.v[i]>=1&&s==null) s=r.d[i]; if((r.v[i]<1||i===r.d.length-1)&&s!=null){ out.push([s,r.v[i]<1?r.d[i]:last(r.d)]); s=null; } }
  return out;
}
const recShapes=(from,to)=>recPairs().filter(p=>p[1]>=from&&p[0]<=to).map(p=>({type:'rect',xref:'x',yref:'paper',x0:p[0]<from?from:p[0],x1:p[1],y0:0,y1:1,fillcolor:'rgba(255,159,26,0.13)',line:{width:0},layer:'below'}));

/* ---------- page ---------- */
B.addPage('health','HEALTH · US economy','One score for how healthy the US economy looks, built from every MACRO and MKT series. Click a pillar or an indicator for the plain-English explanation.',
`<div class="pw"><div class="hlbar"><span class="hlk">Compare each reading with its last</span><div class="seg" id="hlBase"><button data-v="120">10 yrs</button><button data-v="240">20 yrs</button><button data-v="all">all history</button></div><span class="hlk">Chart</span><div class="seg" id="hlYrs"><button data-v="5">5Y</button><button data-v="10">10Y</button><button data-v="20">20Y</button><button data-v="0">Max</button></div><label class="hlspy"><input type="checkbox" id="hlSpy"> SPY</label><label class="hlspy"><input type="checkbox" id="hlSpyLog"> log</label><span class="hlhint" id="hlAsof"></span><button class="hlupd" id="hlUpd" title="Download the latest MACRO and MKT data now (this also runs by itself every few hours while the updater is running)">Update prices</button><span class="hlmsg" id="hlMsg"></span></div>
<div class="hlhero" id="hlHero"></div>
<div class="hlpanel"><h2>Health score over time</h2><div class="hlplot" id="hlPlot"></div><div class="qdspy" id="hlSpyNote"></div></div>
<div class="hlcols"><div class="hlpanel"><h2>Warning lights</h2><div id="hlLights"></div></div><div class="hlpanel"><h2>Biggest supports and drags right now</h2><div id="hlTop"></div></div></div>
<div class="hlcat">Pillars</div><div class="hlpil" id="hlPil"></div>
<div class="hldetail" id="hlDetail" style="display:none"><h2><span id="hlDT"></span><span class="sp"></span><button id="hlX">✕</button></h2><div class="hlbig"><b id="hlBig"></b><span id="hlSc"></span><span class="gy" id="hlDD"></span></div><div class="hlplot2" id="hlPlot2"></div><div id="hlExplain"></div></div>
<div class="hlcat" id="hlTblHead">Every indicator in the score</div><div class="hlpanel" style="overflow-x:auto"><table class="hltbl" id="hlTbl"></table></div>
<div class="hlpanel" id="hlRecs"></div>
<div class="hlnote" id="hlMethod"></div></div>`);

function sel(){ return F.sel; }
function render(){
  const D=build(), N=D.N, O=D.O, E=D.E, M=D.M;
  document.querySelectorAll('#hlBase button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(F.base)));
  document.querySelectorAll('#hlYrs button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(F.yrs)));
  $('hlSpy').checked=!!F.spy; $('hlSpyLog').checked=!!(window.QD&&QD.spyLog);
  $('hlAsof').textContent=(mac().updated?'macro pulled '+mac().updated.slice(0,16).replace('T',' '):'macro: no data')+' · '+(mkt().updated?'market pulled '+mkt().updated.slice(0,16).replace('T',' '):'market: no data');
  if(O[N-1]==null){
    $('hlHero').innerHTML='<div class="hlnote">Not enough data loaded yet. Open MACRO and MKT and press Update data (or run restart_auto_update.bat), then come back.</div>';
    ['hlLights','hlTop','hlPil','hlTbl','hlRecs'].forEach(i=>{ $(i).innerHTML=''; }); return;
  }
  /* hero */
  const d1=delta(O,N,1), d3=delta(O,N,3), d12=delta(O,N,12);
  const chg=(t,d)=>`<span class="hlc ${dcls(d)}">${t} ${d==null?'—':dtxt(d)}</span>`;
  const hist=O.filter(x=>x!=null), rank=hist.filter(x=>x<O[N-1]).length/hist.length*100;
  $('hlHero').innerHTML=`<div class="hlmain">${gauge(O[N-1],300)}<div class="hltitle">US ECONOMY HEALTH</div><div class="hlchg">${chg('1 month',d1)} ${chg('3 months',d3)} ${chg('1 year',d12)}</div><div class="hlsub">Higher than ${rank.toFixed(0)}% of months since ${D.months[hist.length?O.findIndex(x=>x!=null):0].slice(0,4)}</div></div>
  <div class="hlside">${[['Economy score','jobs, growth, prices, housing, credit, financial conditions, profits',E],['Market score','stock valuation, sentiment and leverage',M]].map(([t,s,a])=>`<div class="hlmini"><div class="hlmt">${t}</div>${gauge(a[N-1],170)}<div class="hlms">${s}</div><div class="hlchg">${chg('3 mo',delta(a,N,3))} ${chg('1 yr',delta(a,N,12))}</div></div>`).join('')}</div>`;
  drawChart(D);
  /* lights */
  const L=lights(), on=L.filter(l=>l.state==='on').length, known=L.filter(l=>l.state!=='na').length;
  $('hlLights').innerHTML=`<div class="hlcount ${on>=4?'dn':on>=2?'am':'up'}">${on} of ${known} triggered</div>`+L.map(l=>`<div class="hllight ${l.state}"><i></i><span>${esc(l.name)}</span><b>${esc(l.txt)}</b></div>`).join('');
  /* top supports and drags */
  const ranked=D.inds.map(i=>({i,s:i.sc[N-1]})).sort((a,b)=>a.s-b.s);
  const line=r=>{ const m=r.i.tr.m, disp=r.i.tr.disp, yoy=r.i.tf==='yoy'||r.i.tf==='d2yoy';
    return `<div class="hlrow" data-id="${esc(r.i.id)}" data-src="${r.i.src}"><span class="hln">${esc(m.name)}</span><span class="hlv">${fmtV(last(disp.v),m,yoy)}</span><span class="hlbar2"><u style="width:${r.s.toFixed(0)}%;background:${col(r.s)}"></u></span><span class="hls" style="color:${col(r.s)}">${r.s.toFixed(0)}</span></div>`; };
  $('hlTop').innerHTML='<div class="hlsubh">Biggest drags</div>'+ranked.slice(0,6).map(line).join('')+'<div class="hlsubh" style="margin-top:8px">Biggest supports</div>'+ranked.slice(-6).reverse().map(line).join('');
  $('hlTop').querySelectorAll('.hlrow').forEach(r=>r.onclick=()=>pick(r.dataset.id));
  /* pillars */
  const from=Math.max(0,N-121);
  $('hlPil').innerHTML=PILLARS.map(p=>{ const a=D.P[p.k], s=a[N-1], d3=delta(a,N,3), cnt=D.inds.filter(i=>i.pil===p.k).length;
    return `<div class="hlpc${F.pillar===p.k?' sel':''}" data-k="${p.k}"><div class="nm">${esc(p.n)}<small>${p.g==='E'?'economy':'market'}</small></div><div class="vl"><b style="color:${col(s)}">${s==null?'—':s.toFixed(0)}</b><span class="ch ${dcls(d3)}">${d3==null?'':dtxt(d3)+' vs 3 mo ago'}</span></div>${spark(a,from,N-1)}<div class="dt">${lab(s)} · ${cnt} indicators</div></div>`; }).join('');
  $('hlPil').querySelectorAll('.hlpc').forEach(c=>c.onclick=()=>{ F.pillar=F.pillar===c.dataset.k?'':c.dataset.k; save(); render(); $('hlTblHead').scrollIntoView({block:'start'}); });
  drawDetail(D);
  drawTable(D);
  drawRecs(D);
  const sk=D.missing.length+D.stale.length;
  $('hlMethod').innerHTML=`<b>How the score works.</b> Each of the ${D.inds.length} indicators in use is scored 0 to 100 by where today's reading ranks against its own readings over the last ${F.base==='all'?'full history (since 1985)':(+F.base/12)+' years'}, flipped when lower is healthier (unemployment, delinquencies, credit spreads, VIX, stock valuation). Inflation measures score by how close they are to 2%. Indicators are averaged into pillars with the weights shown in the table, pillars into the Economy score (jobs 18, growth 20, inflation 14, housing 9, credit 11, financial conditions 14, profits 7) and the Market score (valuation 60, sentiment and leverage 40), and the headline is ${(ECON_W*100).toFixed(0)}% Economy plus ${(100-ECON_W*100).toFixed(0)}% Market. A reading is skipped when its latest release is too old.${sk?` ${sk} indicators are not in the score right now (${D.missing.length} have no data yet, which usually means the updater has not pulled them: press Update data on MACRO and MKT or run restart_auto_update.bat${D.stale.length?'; '+D.stale.length+' have too little or too old data: '+D.stale.map(x=>esc(x.tr.m.name)).join(', '):''}).`:''} This shows where conditions sit versus history, it is not a forecast, and a "strong" score can still come before a downturn. Not financial advice.`;
}
function drawChart(D){
  if(!window.Plotly){ $('hlPlot').textContent='Plotly is not loaded.'; return; }
  const N=D.N, yrs=+F.yrs, from=yrs?Math.max(0,N-yrs*12-1):0;
  let k0=from; while(k0<N&&D.O[k0]==null) k0++;
  const x=[],o=[],e=[],m=[];
  for(let k=k0;k<N;k++){ x.push(D.months[k]+'-01'); o.push(D.O[k]); e.push(D.E[k]); m.push(D.M[k]); }
  const lay={paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:'#ff9f1a',size:11},margin:{l:42,r:F.spy?54:16,t:8,b:28},dragmode:'pan',hovermode:'x unified',legend:{orientation:'h',y:1.1,x:0,font:{size:10}},
    xaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',showspikes:true,spikecolor:'#8a6a2a',spikethickness:1},yaxis:{range:[0,100],gridcolor:'#1d1405',linecolor:'#4a3410',dtick:10},
    shapes:recShapes(x[0],last(x)).concat([
      {type:'rect',xref:'paper',yref:'y',x0:0,x1:1,y0:0,y1:30,fillcolor:'rgba(255,85,68,0.07)',line:{width:0},layer:'below'},
      {type:'rect',xref:'paper',yref:'y',x0:0,x1:1,y0:70,y1:100,fillcolor:'rgba(51,221,102,0.06)',line:{width:0},layer:'below'},
      {type:'line',xref:'paper',yref:'y',x0:0,x1:1,y0:50,y1:50,line:{color:'#4a3410',width:1,dash:'dot'}}])};
  const tr=[{x,y:o,name:'Overall',type:'scatter',mode:'lines',line:{color:'#ffd400',width:2.4},hovertemplate:'Overall %{y:.0f}<extra></extra>'},
            {x,y:e,name:'Economy',type:'scatter',mode:'lines',line:{color:'#ff9f1a',width:1.2,dash:'dot'},hovertemplate:'Economy %{y:.0f}<extra></extra>'},
            {x,y:m,name:'Market',type:'scatter',mode:'lines',line:{color:'#c06bff',width:1.2,dash:'dot'},connectgaps:false,hovertemplate:'Market %{y:.0f}<extra></extra>'}];
  const sp=F.spy&&window.QD?QD.spyTrace(x[0],last(x),'SPY'):null;
  if(sp){ tr.push(sp); lay.yaxis2=QD.spyAxis(); }
  $('hlSpyNote').textContent=sp?QD.spyNote()+' Shaded amber bands are US recessions.':'Shaded amber bands are US recessions.';
  Plotly.react('hlPlot',tr,lay,{responsive:true,scrollZoom:true,displaylogo:false});
}
function pick(id){ F.sel=F.sel===id?'':id; save(); const D=build(); drawDetail(D); drawTable(D); if(F.sel) $('hlDetail').scrollIntoView({block:'nearest'}); }
function drawDetail(D){
  const box=$('hlDetail'), N=D.N, i=D.inds.find(x=>x.id===F.sel)||D.stale.map(s=>({id:s.tr.id,src:s.ind.src,tr:s.tr,tf:s.ind.tf,dir:s.ind.dir,sc:[],w:s.ind.w,pil:s.ind.pil})).find(x=>x.id===F.sel);
  if(!i){ box.style.display='none'; return; }
  box.style.display='';
  const m=i.tr.m, yoy=i.tf==='yoy'||i.tf==='d2yoy', disp=i.tr.disp, n=disp.v.length, s=i.sc[N-1];
  $('hlDT').textContent=(PILLARS.find(p=>p.k===i.pil)||{}).n+' · '+m.name;
  $('hlBig').textContent=fmtV(disp.v[n-1],m,yoy)+(yoy?' YoY':'');
  $('hlSc').innerHTML=s==null?'':`<span style="color:${col(s)}">health score ${s.toFixed(0)} · ${lab(s)}</span><span class="gy"> (${i.dir>0?'higher is healthier':'lower is healthier'}${i.tf.startsWith('d2')?', best near 2%':''})</span>`;
  $('hlDD').textContent='as of '+disp.d[n-1]+' · '+(m.src||('FRED '+m.id));
  $('hlX').onclick=()=>{ F.sel=''; save(); drawDetail(D); drawTable(D); };
  $('hlExplain').innerHTML=QD.explain(i.id,m);
  if(!window.Plotly) return;
  const yrs=+F.yrs, cut=yrs?dms(disp.d[n-1])-yrs*365.25*DAY:0; let a=0; while(a<n-2&&dms(disp.d[a])<cut) a++;
  const x=disp.d.slice(a), y=disp.v.slice(a).map(v=>v*(yoy||m.unit==='%'||m.unit===''||m.unit==='$p'?1:(m.m||1)));
  const lay={paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:'#ff9f1a',size:11},margin:{l:56,r:F.spy?54:16,t:8,b:28},dragmode:'pan',hovermode:'x unified',showlegend:false,
    xaxis:{gridcolor:'#1d1405',linecolor:'#4a3410'},yaxis:{gridcolor:'#1d1405',linecolor:'#4a3410',zeroline:true,zerolinecolor:'#4a3410',ticksuffix:yoy||m.unit==='%'?'%':''},shapes:recShapes(x[0],last(x))};
  const tr=[{x,y,type:'scatter',mode:'lines',line:{color:'#ffd400',width:1.6},hovertemplate:'%{y:,.2f}<extra></extra>'}];
  const sp=F.spy&&window.QD?QD.spyTrace(x[0],last(x),'SPY'):null;
  if(sp){ tr.push(sp); lay.yaxis2=QD.spyAxis(); }
  Plotly.react('hlPlot2',tr,lay,{responsive:true,scrollZoom:true,displaylogo:false});
}
function drawTable(D){
  const N=D.N; let rows=D.inds.slice();
  if(F.pillar) rows=rows.filter(i=>i.pil===F.pillar);
  const po=k=>PILLARS.findIndex(p=>p.k===k);
  if(F.sort==='score') rows.sort((a,b)=>a.sc[N-1]-b.sc[N-1]); else rows.sort((a,b)=>po(a.pil)-po(b.pil)||b.w-a.w);
  const pw=k=>D.inds.filter(i=>i.pil===k).reduce((s,i)=>s+i.w,0);
  let html='<thead><tr><th>Pillar</th><th>Indicator</th><th>Latest</th><th>As of</th><th id="hlSortS" title="click to sort worst first" style="cursor:pointer">Health score ▾</th><th>3 mo</th><th>Weight in pillar</th></tr></thead><tbody>';
  rows.forEach(i=>{
    const m=i.tr.m, yoy=i.tf==='yoy'||i.tf==='d2yoy', disp=i.tr.disp, s=i.sc[N-1], d3=delta(i.sc,N,3);
    html+=`<tr class="${F.sel===i.id?'sel':''}" data-id="${esc(i.id)}"><td class="pl">${esc((PILLARS.find(p=>p.k===i.pil)||{}).n||'')}</td><td>${esc(m.name)}${i.tf.startsWith('d2')?' <small>(distance from 2%)</small>':''}${i.tr.id!==i.id?' <small>(using '+esc(i.tr.id)+')</small>':''}</td><td class="num">${fmtV(last(disp.v),m,yoy)}</td><td class="dt">${last(disp.d)}</td><td><span class="hlbar2"><u style="width:${s.toFixed(0)}%;background:${col(s)}"></u></span> <b style="color:${col(s)}">${s.toFixed(0)}</b></td><td class="num ${dcls(d3)}">${d3==null?'':dtxt(d3)}</td><td class="num">${(i.w/pw(i.pil)*100).toFixed(0)}%</td></tr>`;
  });
  if(F.pillar) $('hlTblHead').innerHTML='Indicators in "'+esc((PILLARS.find(p=>p.k===F.pillar)||{}).n)+'" <button class="hlclr" id="hlClr">show all</button>'; else $('hlTblHead').textContent='Every indicator in the score';
  $('hlTbl').innerHTML=html+'</tbody>';
  $('hlTbl').querySelectorAll('tbody tr').forEach(r=>r.onclick=()=>pick(r.dataset.id));
  const ss=$('hlSortS'); if(ss) ss.onclick=()=>{ F.sort=F.sort==='score'?'pillar':'score'; save(); drawTable(D); };
  const c=$('hlClr'); if(c) c.onclick=()=>{ F.pillar=''; save(); render(); };
}
function drawRecs(D){
  const N=D.N, O=D.O, rp=recPairs().filter(p=>p[0]>='1990-01-01');
  const ymIdx=ym=>D.months.indexOf(ym.slice(0,7));
  let html='<h2>How the score looked around past recessions</h2>';
  if(!rp.length){ $('hlRecs').innerHTML=html+'<div class="hlnote">Recession dates are not loaded yet.</div>'; return; }
  const inRec=new Array(N).fill(false); rp.forEach(p=>{ for(let k=ymIdx(p[0]);k<=ymIdx(p[1]);k++) if(k>=0&&k<N) inRec[k]=true; });
  const rec=[],exp=[]; for(let k=0;k<N;k++) if(O[k]!=null) (inRec[k]?rec:exp).push(O[k]);
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  html+=`<table class="hltbl"><thead><tr><th>Recession began</th><th>Score 12 months before</th><th>6 months before</th><th>At the start</th><th>Lowest during it</th></tr></thead><tbody>`;
  rp.forEach(p=>{ const k=ymIdx(p[0]); if(k<0) return; const e=ymIdx(p[1]); let lo=null; for(let j=k;j<=Math.min(e,N-1);j++) if(O[j]!=null&&(lo==null||O[j]<lo)) lo=O[j];
    const c=v=>v==null?'—':`<b style="color:${col(v)}">${v.toFixed(0)}</b>`; html+=`<tr><td>${p[0].slice(0,7)}</td><td class="num">${c(O[k-12])}</td><td class="num">${c(O[k-6])}</td><td class="num">${c(O[k])}</td><td class="num">${c(lo)}</td></tr>`; });
  html+=`</tbody></table><div class="hlnote">Average score during recessions: <b>${avg(rec)==null?'—':avg(rec).toFixed(0)}</b> · during expansions: <b>${avg(exp)==null?'—':avg(exp).toFixed(0)}</b>. Many series are only released after the fact, so the score tends to confirm a slowdown rather than call it early. The scores before each recession are worth a look to judge how much warning it gave.</div>`;
  $('hlRecs').innerHTML=html;
}
function wire(){
  document.querySelectorAll('#hlBase button').forEach(b=>b.onclick=()=>{ F.base=b.dataset.v; save(); render(); });
  document.querySelectorAll('#hlYrs button').forEach(b=>b.onclick=()=>{ F.yrs=b.dataset.v; save(); render(); });
  $('hlSpy').onchange=e=>{ F.spy=e.target.checked; save(); render(); };
  $('hlSpyLog').onchange=e=>{ if(window.QD) QD.setSpyLog(e.target.checked); render(); };
}
wire();
/* Update prices: pulls the MACRO (FRED) and MKT (valuation, margin debt, sentiment, prices) data through the local helper, reloads both data files and redraws */
(function(){
  const HELPER='http://127.0.0.1:47653', btn=$('hlUpd'), msg=$('hlMsg'); if(!btn) return;
  const say=t=>{ msg.textContent=t||''; }, getJ=u=>fetch(HELPER+u).then(r=>r.json()), wait=ms=>new Promise(r=>setTimeout(r,ms));
  const reloadJs=(src,id)=>new Promise(res=>{ const o=document.getElementById(id); if(o) o.remove(); const x=document.createElement('script'); x.id=id; x.src=src+'?'+Date.now(); x.onload=res; x.onerror=res; document.head.appendChild(x); });
  let busy=false;
  async function run(name,path){
    const r=await getJ('/'+path+'/refresh'); if(r.error) return {err:name+': '+r.error};
    for(let i=0;i<720;i++){
      let st; try{ st=await getJ('/'+path+'/status'); }catch(e){ return {err:'Could not reach the updater. Run restart_auto_update.bat, then try again.'}; }
      if(st.running){ say('Updating '+name+(st.message?' · '+st.message:'')+'…'); await wait(2500); continue; }
      if(st.state==='error') return {err:name+' failed: '+(st.error||'unknown error')};
      return {ok:1};
    }
    return {err:name+' is still running, check back in a few minutes'};
  }
  btn.onclick=async()=>{
    if(busy) return; busy=true; btn.disabled=true; say('Starting…');
    try{
      const a=await run('MACRO','macro'); if(a.err){ say(a.err); return; }
      const b=await run('MKT','mkt'); if(b.err){ say(b.err); await reloadJs('macro-data.js','bbMACRO'); render(); return; }
      await reloadJs('macro-data.js','bbMACRO'); await reloadJs('mkt-data.js','bbMKT'); render();
      say('Updated · '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));
    }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
    finally{ busy=false; btn.disabled=false; }
  };
})();
setInterval(()=>{ const p=document.getElementById('page-health'); if(p&&p.classList.contains('active')) render(); },10*60000);
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1.5 8.5h3l1.8-5 3 9 1.9-4H14.5"/></svg>';
B.TABMAP.HEALTH='health'; B.TABMAP.ECONHEALTH='health'; B.TABMAP.SCORE='health'; B.SUG.push(['HEALTH','US economy health score']);
B.addTab('health','HEALTH · US economy','[data-tab="journal"]',IC);
if(!B.SFK.includes('health')) B.SFK.push('health');
B.PAGE_RENDER.health=render;
})();
