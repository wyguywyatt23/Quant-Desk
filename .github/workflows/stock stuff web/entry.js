/* ENTRY: type any ticker, build your own entry rules (long and short), and see ENTER / WAIT / NO TRADE with a chart.
   Rules are a list of conditions. "Must pass" conditions all have to be true. Trigger letters (A, B, C, D) group conditions:
   everything in one letter has to be true together, and ENTER needs at least one complete trigger group.
   Tickers outside the app's price feed are downloaded by the local data helper that update_live.py runs on 127.0.0.1:47653. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='entry.css'; document.head.appendChild(css);
const HELPER='http://127.0.0.1:47653';
const m2=v=>(v<0?'-':'')+'$'+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const fx=v=>v==null||!isFinite(v)?'–':(Math.abs(v)>=1000?v.toFixed(0):v.toFixed(2));
const pcx=v=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+v.toFixed(1)+'%';
const BARS={'3M':63,'6M':126,'1Y':252,'All':1e9};
const COLORS=['#ff9f1a','#33a1ff','#ffd400','#e06cff','#3dff7a'];
const NaNs=n=>new Array(n).fill(NaN);

/* ================= indicators ================= */
function smaA(a,n){ const o=NaNs(a.length); for(let i=n-1;i<a.length;i++){ let t=0,ok=true; for(let j=i-n+1;j<=i;j++){ if(a[j]!==a[j]){ ok=false; break; } t+=a[j]; } if(ok) o[i]=t/n; } return o; }
function emaA(a,n){ const o=NaNs(a.length), al=2/(n+1); let f=a.findIndex(v=>v===v); if(f<0||a.length<f+n) return o;
  let t=0; for(let j=f;j<f+n;j++) t+=a[j]; let e=t/n; o[f+n-1]=e; for(let i=f+n;i<a.length;i++){ e=al*a[i]+(1-al)*e; o[i]=e; } return o; }
function rsiA(c,n){ const o=NaNs(c.length); let ag=0,al=0;
  for(let i=1;i<c.length;i++){ const ch=c[i]-c[i-1], g=Math.max(ch,0), l=Math.max(-ch,0);
    if(i<=n){ ag+=g; al+=l; if(i===n){ ag/=n; al/=n; o[i]=al===0?100:100-100/(1+ag/al); } } else { ag=(ag*(n-1)+g)/n; al=(al*(n-1)+l)/n; o[i]=al===0?100:100-100/(1+ag/al); } }
  return o; }
function adxA(h,l,c,n){ const N=c.length, adx=NaNs(N), pdi=NaNs(N), mdi=NaNs(N); let trS=0,pS=0,mS=0,dxN=0,dxSum=0,av=0;
  for(let i=1;i<N;i++){ const up=h[i]-h[i-1], dn=l[i-1]-l[i], pdm=(up>dn&&up>0)?up:0, mdm=(dn>up&&dn>0)?dn:0;
    const tr=Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1]));
    if(i<=n){ trS+=tr; pS+=pdm; mS+=mdm; } else { trS=trS-trS/n+tr; pS=pS-pS/n+pdm; mS=mS-mS/n+mdm; }
    if(i>=n){ const p=100*pS/trS, m=100*mS/trS, dx=100*Math.abs(p-m)/((p+m)||1); pdi[i]=p; mdi[i]=m; dxN++;
      if(dxN<=n){ dxSum+=dx; if(dxN===n){ av=dxSum/n; adx[i]=av; } } else { av=(av*(n-1)+dx)/n; adx[i]=av; } } }
  return {adx,pdi,mdi}; }
function sdA(c,n){ const m=smaA(c,n), o=NaNs(c.length); for(let i=n-1;i<c.length;i++){ let v=0; for(let k=i-n+1;k<=i;k++) v+=(c[k]-m[i])**2; o[i]=Math.sqrt(v/n); } return {m,sd:o}; }
function rollMax(a,n,off){ const o=NaNs(a.length); for(let i=n+off-1;i<a.length;i++){ let t=-Infinity; for(let j=i-n+1-off;j<=i-off;j++) t=Math.max(t,a[j]); o[i]=t; } return o; }
function rollMin(a,n,off){ const o=NaNs(a.length); for(let i=n+off-1;i<a.length;i++){ let t=Infinity; for(let j=i-n+1-off;j<=i-off;j++) t=Math.min(t,a[j]); o[i]=t; } return o; }
function maOf(c,type,n){ return type==='ema'?emaA(c,n):smaA(c,n); }

/* Each indicator: params [key,label,default,options?], mk(series,params) -> {a,b?,scale?}, ops allowed, default threshold per op. */
const VOPS=['lt','gt','xup','xdn'], SOPS=['gtS','ltS','xupS','xdnS'];
const IND={
 rsi:{name:'RSI',panel:true,params:[['n','Length',14]],ops:VOPS,val:{lt:30,gt:70,xup:30,xdn:70},mk:(s,p)=>({a:rsiA(s.c,p.n)})},
 stochrsi:{name:'Stoch RSI (K)',panel:true,bl:'D line',params:[['n','RSI len',14],['m','Stoch len',14],['k','K smooth',3],['d','D smooth',3]],ops:[...VOPS,...SOPS],val:{lt:0.2,gt:0.8,xup:0.2,xdn:0.8},
   mk:(s,p)=>{ const r=rsiA(s.c,p.n), st=r.map((v,i)=>{ if(i<p.m-1) return NaN; let hi=-Infinity,lo=Infinity; for(let j=i-p.m+1;j<=i;j++){ if(r[j]!==r[j]) return NaN; hi=Math.max(hi,r[j]); lo=Math.min(lo,r[j]); } return hi>lo?(v-lo)/(hi-lo):0; });
     const K=smaA(st,p.k); return {a:K,b:smaA(K,p.d)}; }},
 stoch:{name:'Stochastic %K',panel:true,bl:'%D line',params:[['n','Length',14],['k','K smooth',3],['d','D smooth',3]],ops:[...VOPS,...SOPS],val:{lt:20,gt:80,xup:20,xdn:80},
   mk:(s,p)=>{ const hh=rollMax(s.h,p.n,0), ll=rollMin(s.l,p.n,0), raw=s.c.map((v,i)=>hh[i]>ll[i]?(v-ll[i])/(hh[i]-ll[i])*100:NaN); const K=smaA(raw,p.k); return {a:K,b:smaA(K,p.d)}; }},
 macd:{name:'MACD line',panel:true,bl:'signal line',params:[['f','Fast',12],['s','Slow',26],['g','Signal',9]],ops:[...VOPS,...SOPS],val:{lt:0,gt:0,xup:0,xdn:0},
   mk:(s,p)=>{ const f=emaA(s.c,p.f), sl=emaA(s.c,p.s), m=f.map((v,i)=>v-sl[i]); return {a:m,b:emaA(m,p.g)}; }},
 macdh:{name:'MACD histogram',panel:true,params:[['f','Fast',12],['s','Slow',26],['g','Signal',9]],ops:VOPS,val:{lt:0,gt:0,xup:0,xdn:0},
   mk:(s,p)=>{ const f=emaA(s.c,p.f), sl=emaA(s.c,p.s), m=f.map((v,i)=>v-sl[i]), sg=emaA(m,p.g); return {a:m.map((v,i)=>v-sg[i])}; }},
 adx:{name:'ADX',panel:true,params:[['n','Length',14]],ops:VOPS,val:{lt:20,gt:20,xup:20,xdn:20},mk:(s,p)=>({a:adxA(s.h,s.l,s.c,p.n).adx})},
 di:{name:'+DI vs −DI',panel:true,bl:'−DI',params:[['n','Length',14]],ops:SOPS,val:{},mk:(s,p)=>{ const d=adxA(s.h,s.l,s.c,p.n); return {a:d.pdi,b:d.mdi}; }},
 bbz:{name:'Bollinger z-score',panel:true,params:[['n','Length',20]],ops:VOPS,val:{lt:-1,gt:1,xup:-1,xdn:1},mk:(s,p)=>{ const q=sdA(s.c,p.n); return {a:s.c.map((v,i)=>q.sd[i]>0?(v-q.m[i])/q.sd[i]:NaN)}; }},
 bbband:{name:'Price vs Bollinger band',bl:'the band',params:[['n','Length',20],['k','Std devs',2],['band','Band',"lower",['lower','middle','upper']]],ops:SOPS,val:{},
   mk:(s,p)=>{ const q=sdA(s.c,p.n); const b=q.m.map((m,i)=>p.band==='lower'?m-p.k*q.sd[i]:p.band==='upper'?m+p.k*q.sd[i]:m); return {a:s.c,b,overlay:true}; }},
 ma:{name:'Price vs moving average',bl:'the average',params:[['t','Type','sma',['sma','ema']],['n','Length',200]],ops:SOPS,val:{},mk:(s,p)=>({a:s.c,b:maOf(s.c,p.t,p.n),overlay:true})},
 macross:{name:'Fast MA vs slow MA',bl:'the slow MA',params:[['t','Type','sma',['sma','ema']],['f','Fast',50],['n','Slow',200]],ops:SOPS,val:{},mk:(s,p)=>({a:maOf(s.c,p.t,p.f),b:maOf(s.c,p.t,p.n),overlay:true})},
 don:{name:'Breakout (Donchian)',bl:'the channel',params:[['n','Days',20],['side','Channel','high',['high','low']]],ops:SOPS,val:{},
   mk:(s,p)=>({a:s.c,b:p.side==='high'?rollMax(s.h,p.n,1):rollMin(s.l,p.n,1),overlay:true})},
 roc:{name:'Rate of change %',panel:true,params:[['n','Days',10]],ops:VOPS,val:{lt:-5,gt:5,xup:0,xdn:0},mk:(s,p)=>({a:s.c.map((v,i)=>i>=p.n?(v/s.c[i-p.n]-1)*100:NaN)})},
 candle:{name:'Candle',params:[],ops:['redo','grno','redp','grnp'],val:{},mk:()=>({})}
};
const OPS={lt:['is below',1],gt:['is above',1],xup:['crosses above',1],xdn:['crosses below',1],gtS:['is above',0],ltS:['is below',0],xupS:['crosses above',0],xdnS:['crosses below',0],
  redo:['red day (close below open)',0],grno:['green day (close above open)',0],redp:['down day (close below prior close)',0],grnp:['up day (close above prior close)',0]};
const ROLES=[['must','Must pass'],['A','Trigger A'],['B','Trigger B'],['C','Trigger C'],['D','Trigger D']];

/* common entries offered in the "Add a common entry" menu */
const COMMON=[
 ['Trend / strength',[['ADX(14) above 20 (trending)',{ind:'adx',op:'gt',v:20,role:'must'}],['+DI crosses above −DI',{ind:'di',op:'xupS',role:'A'}],['+DI is above −DI (uptrend)',{ind:'di',op:'gtS',role:'must'}],['−DI is above +DI (downtrend)',{ind:'di',op:'ltS',role:'must'}]]],
 ['Oversold / overbought',[['RSI(14) below 30 (oversold)',{ind:'rsi',op:'lt',v:30,role:'A'}],['RSI(14) crosses above 30 (leaves oversold)',{ind:'rsi',op:'xup',v:30,role:'A'}],['RSI(14) above 70 (overbought)',{ind:'rsi',op:'gt',v:70,role:'A'}],['RSI(14) crosses below 70 (leaves overbought)',{ind:'rsi',op:'xdn',v:70,role:'A'}],
   ['Stoch RSI K crosses above 0.2',{ind:'stochrsi',op:'xup',v:0.2,role:'A'}],['Stoch RSI K crosses below 0.8',{ind:'stochrsi',op:'xdn',v:0.8,role:'A'}],['Stoch RSI K crosses above D',{ind:'stochrsi',op:'xupS',role:'A'}],
   ['Stochastic %K crosses above 20',{ind:'stoch',op:'xup',v:20,role:'A'}],['Stochastic %K crosses below 80',{ind:'stoch',op:'xdn',v:80,role:'A'}],['Bollinger z-score at or below −1',{ind:'bbz',op:'lt',v:-1,role:'A'}],['Bollinger z-score at or above +1',{ind:'bbz',op:'gt',v:1,role:'A'}]]],
 ['Momentum',[['MACD crosses above signal',{ind:'macd',op:'xupS',role:'A'}],['MACD crosses below signal',{ind:'macd',op:'xdnS',role:'A'}],['MACD histogram above 0',{ind:'macdh',op:'gt',v:0,role:'must'}],['MACD histogram below 0',{ind:'macdh',op:'lt',v:0,role:'must'}],['Rate of change(10) above 0',{ind:'roc',op:'gt',v:0,role:'must'}]]],
 ['Trend filters',[['Price above 200-day average',{ind:'ma',p:{t:'sma',n:200},op:'gtS',role:'must'}],['Price below 200-day average',{ind:'ma',p:{t:'sma',n:200},op:'ltS',role:'must'}],['Price above 50-day average',{ind:'ma',p:{t:'sma',n:50},op:'gtS',role:'must'}],
   ['50-day crosses above 200-day (golden cross)',{ind:'macross',p:{t:'sma',f:50,n:200},op:'xupS',role:'A'}],['50-day crosses below 200-day (death cross)',{ind:'macross',p:{t:'sma',f:50,n:200},op:'xdnS',role:'A'}],
   ['Price closes back above lower Bollinger band',{ind:'bbband',p:{n:20,k:2,band:'lower'},op:'xupS',role:'A'}],['Price closes back below upper Bollinger band',{ind:'bbband',p:{n:20,k:2,band:'upper'},op:'xdnS',role:'A'}]]],
 ['Breakouts and candles',[['Breaks above the 20-day high',{ind:'don',p:{n:20,side:'high'},op:'gtS',role:'A'}],['Breaks below the 20-day low',{ind:'don',p:{n:20,side:'low'},op:'ltS',role:'A'}],['Red day (close below open)',{ind:'candle',op:'redo',role:'A'}],['Green day (close above open)',{ind:'candle',op:'grno',role:'A'}],['Down day (close below prior close)',{ind:'candle',op:'redp',role:'A'}],['Up day (close above prior close)',{ind:'candle',op:'grnp',role:'A'}]]]
];
function mkCond(o){ const d=IND[o.ind], p={}; d.params.forEach(([k,,def])=>p[k]=(o.p&&o.p[k]!=null)?o.p[k]:def);
  const op=o.op||d.ops[0]; return {on:true,ind:o.ind,p,op,v:o.v!=null?o.v:(d.val[op]!=null?d.val[op]:0),role:o.role||'must'}; }

/* ================= settings ================= */
function swingBoxes(){ try{ if(typeof getParams==='function') return getParams(); }catch(e){} return {stop:0.05,tgt:0.10,size:0.10,days:5,adx:20,rsi:50,z:-1,red:'open',entry:'close'}; }
function swingPreset(side){ const P=swingBoxes(), L=side==='long';
  const conds=[mkCond({ind:'adx',op:'gt',v:P.adx,role:'must'}),
    mkCond({ind:'candle',op:L?(P.red==='open'?'redo':'redp'):(P.red==='open'?'grno':'grnp'),role:'A'}),
    mkCond({ind:'rsi',op:L?'lt':'gt',v:L?P.rsi:100-P.rsi,role:'A'}),
    mkCond({ind:'bbz',op:L?'lt':'gt',v:L?P.z:-P.z,role:'B'})];
  return {conds,stop:+(P.stop*100).toFixed(2),tgt:+(P.tgt*100).toFixed(2),size:+(P.size*100).toFixed(2),days:P.days,entry:P.entry}; }
const legsOf=side=>{ const c=S.cfg[side]; return [c,...(c.more||[])]; };
function loadCfg(){ const c=LS.get('entry.cfg3',null); if(c&&c.long&&c.short) return c; return {long:swingPreset('long'),short:swingPreset('short')}; }
const S={sym:LS.get('entry.sym','NVDA'),range:LS.get('entry.range','6M'),eq:LS.get('entry.eq',null),side:LS.get('entry.side','long'),cfg:loadCfg(),leg:0};
const legCfg=(side,k)=>legsOf(side)[k]||S.cfg[side];
const C=()=>legCfg(S.side,S.leg);
const saveCfg=()=>LS.set('entry.cfg3',S.cfg);
let cache={}, gd=null, busy=false, cur=null;

/* ================= data ================= */
function toSeries(rows){ const s={d:[],o:[],h:[],l:[],c:[]}; for(const r of rows){ if(!r||r.length<5||!(r[4]>0)) continue; s.d.push(r[0]); s.o.push(+r[1]); s.h.push(+r[2]); s.l.push(+r[3]); s.c.push(+r[4]); } return s; }
function fromFeed(sym){ const F=window.PRICES_FEED; const a=F&&((F.prices&&F.prices[sym])||(F.extra&&F.extra[sym])); return a&&a.length>=60?toSeries(a):null; }
function fromHelper(sym){
  const hit=cache[sym]; if(hit&&Date.now()-hit.t<600000) return Promise.resolve(hit.s);
  return fetch(HELPER+'/bars?sym='+encodeURIComponent(sym)).then(r=>r.json().then(j=>{ if(!r.ok) throw new Error(j.error||('helper error '+r.status)); return j; }))
    .then(j=>{ const s=toSeries(j.bars||[]); if(s.c.length<60) throw new Error('not enough daily history for '+sym+' ('+s.c.length+' bars)'); cache[sym]={t:Date.now(),s}; return s; });
}
function getSeries(sym){ const f=fromFeed(sym); return f?Promise.resolve({s:f,src:'your price feed'}):fromHelper(sym).then(s=>({s,src:'live download (Yahoo)'})); }

/* ================= evaluation ================= */
function runtime(s,c,memo){ const key=c.ind+JSON.stringify(c.p); return memo[key]||(memo[key]=IND[c.ind].mk(s,c.p)); }
function condText(c){ const d=IND[c.ind], o=OPS[c.op]; const ps=d.params.map(([k])=>c.p[k]).join(','); const base=d.name+(ps?'('+ps+')':'');
  if(c.ind==='candle') return o[0].replace(/^./,x=>x.toUpperCase());
  return base+' '+o[0]+' '+(o[1]?fx(+c.v):d.bl||''); }
function evalAt(c,R,s,i){
  if(c.ind==='candle'){ const p=c.op, ok=i<1?false:p==='redo'?s.c[i]<s.o[i]:p==='grno'?s.c[i]>s.o[i]:p==='redp'?s.c[i]<s.c[i-1]:s.c[i]>s.c[i-1]; return {pass:ok,now:(s.c[i]<s.o[i]?'red':s.c[i]>s.o[i]?'green':'flat')+' ('+pcx((s.c[i]/(p.endsWith('p')?s.c[i-1]:s.o[i])-1)*100)+')'}; }
  const a=R.a[i], pa=i>0?R.a[i-1]:NaN, b=R.b?R.b[i]:NaN, pb=(R.b&&i>0)?R.b[i-1]:NaN, v=+c.v; let ok=false;
  if(a!==a) return {pass:false,now:'–'};
  switch(c.op){ case 'lt': ok=a<v; break; case 'gt': ok=a>v; break; case 'xup': ok=pa<=v&&a>v; break; case 'xdn': ok=pa>=v&&a<v; break;
    case 'gtS': ok=a>b; break; case 'ltS': ok=a<b; break; case 'xupS': ok=pa<=pb&&a>b; break; case 'xdnS': ok=pa>=pb&&a<b; break; }
  const now=OPS[c.op][1]?(c.op[0]==='x'?fx(pa)+' → '+fx(a):fx(a)):fx(a)+' vs '+fx(b)+(c.op[0]==='x'?' (prev '+fx(pa)+' vs '+fx(pb)+')':'');
  return {pass:ok,now}; }
function signalFn(s,cfg,memo){
  const act=cfg.conds.filter(c=>c.on), must=act.filter(c=>c.role==='must'), trig={};
  act.filter(c=>c.role!=='must').forEach(c=>(trig[c.role]=trig[c.role]||[]).push(c));
  const R=new Map(act.map(c=>[c,runtime(s,c,memo)])), groups=Object.values(trig);
  return {act,must,trig,R,fn:i=>{ if(!act.length||i<1) return false; for(const c of must) if(!evalAt(c,R.get(c),s,i).pass) return false;
    if(!groups.length) return true; return groups.some(g=>g.every(c=>evalAt(c,R.get(c),s,i).pass)); }}; }
function exitFn(s,cfg,memo){ const ex=(cfg.exits||[]).filter(c=>c.on); if(!ex.length) return null; return signalFn(s,{conds:ex},memo).fn; }
function history(s,side,cfg,fn,xfn){
  const n=s.c.length, tr=[], L=side==='long', stop=cfg.stop/100, tgt=cfg.tgt/100; let i=1; const sm5=(cfg.exit==='sma5')?smaA(s.c,5):null;
  while(i<n-1){ if(!fn(i)){ i++; continue; }
    const entry=cfg.entry==='close'?s.c[i]:s.o[i+1]; let days=cfg.entry==='close'?0:-1, out=null, k;
    const sp=L?entry*(1-stop):entry*(1+stop), tp=L?entry*(1+tgt):entry*(1-tgt), hasS=stop>0, hasT=tgt>0, mode=cfg.exit||'std'; let pend=false, pendX=false;
    for(k=i+1;k<n;k++){ days++;
      if(pendX){ out=[s.o[k],'your exit rule']; break; }
      if(mode!=='std'){
        if(pend){ out=[s.o[k],mode==='prevhigh'?(L?'close above prior high':'close below prior low'):(L?'close above 5-day avg':'close below 5-day avg')]; break; }
        if(L){ if(hasS&&s.o[k]<=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.l[k]<=sp) out=[sp,'stop']; else if(hasT&&s.o[k]>=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.h[k]>=tp) out=[tp,'target']; }
        else { if(hasS&&s.o[k]>=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.h[k]>=sp) out=[sp,'stop']; else if(hasT&&s.o[k]<=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.l[k]<=tp) out=[tp,'target']; }
        if(!out&&days>=1){ if(days+1>=cfg.days) out=[s.c[k],'session '+cfg.days+' close']; else if(mode==='prevhigh'?(L?s.c[k]>s.h[k-1]:s.c[k]<s.l[k-1]):(L?s.c[k]>sm5[k]:s.c[k]<sm5[k])) pend=true; }
        if(!out&&xfn&&days>=1&&xfn(k)) pendX=true;
        if(out) break; continue; }
      if(L){ if(hasS&&s.o[k]<=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.l[k]<=sp) out=[sp,'stop']; else if(hasT&&s.o[k]>=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.h[k]>=tp) out=[tp,'target']; else if(days>=cfg.days&&s.c[k]>entry) out=[s.c[k],'day-'+cfg.days]; }
      else { if(hasS&&s.o[k]>=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.h[k]>=sp) out=[sp,'stop']; else if(hasT&&s.o[k]<=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.l[k]<=tp) out=[tp,'target']; else if(days>=cfg.days&&s.c[k]<entry) out=[s.c[k],'day-'+cfg.days]; }
      if(!out&&xfn&&days>=1&&xfn(k)) pendX=true;
      if(out) break; }
    const ex=out?out[0]:s.c[n-1], pct=L?(ex/entry-1)*100:(entry/ex-1)*100;
    tr.push({d:s.d[i],i,e:cfg.entry==='close'?i:i+1,k:out?k:n-1,entry,exit:ex,why:out?out[1]:'open',pct,held:(out?k:n-1)-i,open:!out}); i=out?k:n; }
  return tr; }
function stat(tr){ const c=tr.filter(t=>!t.open); if(!c.length) return null; const w=c.filter(t=>t.pct>0), gw=w.reduce((a,t)=>a+t.pct,0), gl=-c.filter(t=>t.pct<=0).reduce((a,t)=>a+t.pct,0);
  return {n:c.length,win:w.length/c.length*100,avg:c.reduce((a,t)=>a+t.pct,0)/c.length,held:c.reduce((a,t)=>a+t.held,0)/c.length,pf:gl>0?gw/gl:(gw>0?Infinity:0),best:Math.max(...c.map(t=>t.pct)),worst:Math.min(...c.map(t=>t.pct))}; }
function runSide(s,side,memo,k){
  const cfg=legCfg(side,k||0), sg=signalFn(s,cfg,memo), i=s.c.length-1;
  const rows=sg.act.map(c=>({c,...evalAt(c,sg.R.get(c),s,i)}));
  const mustFail=rows.filter(r=>r.c.role==='must'&&!r.pass);
  const groups=Object.entries(sg.trig).map(([k,list])=>({k,rows:rows.filter(r=>r.c.role===k),done:rows.filter(r=>r.c.role===k).every(r=>r.pass)}));
  let state, why='';
  if(!sg.act.length){ state='none'; why='Add at least one condition to build your entry rule.'; }
  else if(mustFail.length){ state='no'; why='These must-pass conditions are not met: '+mustFail.map(r=>condText(r.c)+' (now '+r.now+')').join('; ')+'.'; }
  else if(!groups.length||groups.some(g=>g.done)){ state='go'; const g=groups.find(g=>g.done); why='All your conditions line up'+(g?' (trigger '+g.k+' is complete: '+g.rows.map(r=>condText(r.c)).join(' and ')+')':'')+'.'; }
  else { state='wait'; const best=groups.map(g=>({g,met:g.rows.filter(r=>r.pass).length})).sort((a,b)=>b.met/b.g.rows.length-a.met/a.g.rows.length)[0];
    why='Your must-pass conditions hold, but no trigger is complete yet. Closest is trigger '+best.g.k+' ('+best.met+' of '+best.g.rows.length+' met; missing: '+best.g.rows.filter(r=>!r.pass).map(r=>condText(r.c)+' (now '+r.now+')').join('; ')+').'; }
  const hist=history(s,side,cfg,sg.fn,exitFn(s,cfg,memo));
  return {side,cfg,sg,rows,groups,state,why,hist,st:stat(hist)}; }
function analyze(sym,s,src){ const memo={}, o={sym,s,src,memo}; ['long','short'].forEach(sd=>{ const arr=legsOf(sd).map((_,k)=>runSide(s,sd,memo,k)); const r=arr[sd===S.side?Math.min(S.leg,arr.length-1):0]; r.legs=arr.map(x=>x.state); o[sd]=r; }); return o; }

/* ================= results ================= */
function sizingEq(){ if(S.eq>0) return S.eq; const P=window.PORTFOLIO; let t=0; if(P) for(const a of P.accounts) if(!a.manual) t+=a.total||0; return t>0?Math.round(t):10000; }
function partialBar(a){ const d=a.s.d[a.s.d.length-1], now=new Date(), et=new Date(now.toLocaleString('en-US',{timeZone:'America/New_York'}));
  return d===now.toLocaleDateString('en-CA',{timeZone:'America/New_York'})&&et.getDay()>0&&et.getDay()<6&&et.getHours()*60+et.getMinutes()<16*60+5; }
const HEAD={go:['ENTER','go'],wait:['WAIT','wait'],no:['NO TRADE','no'],none:['NO RULES','no']};
function plan(a,R){
  const cfg=R.cfg, L=R.side==='long', px=a.s.c[a.s.c.length-1], eq=sizingEq(), dollars=eq*cfg.size/100, stop=L?px*(1-cfg.stop/100):px*(1+cfg.stop/100), tgt=L?px*(1+cfg.tgt/100):px*(1-cfg.tgt/100), sh=dollars/px;
  return `<div class="enplan"><h3>${L?'Long':'Short'} trade plan from your settings</h3><table>
    <tr><td>Entry</td><td>${cfg.entry==='close'?'signal-day close, about '+m2(px):'next-day open (signal close '+m2(px)+')'}</td></tr>
    <tr><td>Size</td><td>${cfg.size}% of ${m2(eq)} = <b>${m2(dollars)}</b> (about ${sh.toFixed(sh<10?3:1)} shares)</td></tr>
    <tr><td>Stop</td><td class="dn">${cfg.stop>0?m2(stop)+' ('+(L?'−':'+')+cfg.stop+'%), risking about '+m2(dollars*cfg.stop/100):'none'}</td></tr>
    <tr><td>Target</td><td class="up">${cfg.tgt>0?m2(tgt)+' ('+(L?'+':'−')+cfg.tgt+'%), reward about '+m2(dollars*cfg.tgt/100):'none'}</td></tr>
    <tr><td>${cfg.exit&&cfg.exit!=='std'?'Exit rule':'Time exit'}</td><td>${cfg.exit==='prevhigh'?(L?'Sell':'Cover')+' at the next open after the first close '+(L?'above the prior day\'s high':'below the prior day\'s low')+', or at the close of session '+cfg.days:cfg.exit==='sma5'?(L?'Sell':'Cover')+' at the next open after the first close '+(L?'above':'below')+' the 5-day average, or at the close of session '+cfg.days:'Day '+cfg.days+': '+(L?'sell':'cover')+' at the close if it is '+(L?'above':'below')+' your entry'}</td></tr>${(cfg.exits||[]).filter(c=>c.on).length?'<tr><td>Your exit rules</td><td>'+esc((cfg.exits||[]).filter(c=>c.on).map(c=>condText(c)+(c.role==='must'?' (must)':' (trigger '+c.role+')')).join('; '))+' — checked at each close, exit at the next open</td></tr>':''}</table></div>`; }
function render(){
  const a=cur, el=$('enOut'); if(!a) return; const R=a[S.side], O=a[S.side==='long'?'short':'long'], last=a.s.d[a.s.d.length-1], px=a.s.c[a.s.c.length-1];
  const [head,cls]=HEAD[R.state], notes=[];
  if(partialBar(a)) notes.push("The last bar is today's unfinished candle, so this can change before the close.");
  if(typeof UNIVERSE!=='undefined'&&!UNIVERSE.includes(a.sym)) notes.push(esc(a.sym)+' is not in your 32-ticker swing universe, which is the list your Swing v4 rules were built on.');
  if(Date.now()-new Date(last+'T00:00:00Z')>6*864e5) notes.push('The latest bar is more than 6 days old; the data may be stale.');
  const st=R.st, side=S.side==='long'?'Long':'Short';
  const rowsH=R.rows.map(r=>`<tr><td class="gy">${r.c.role==='must'?'Must pass':'Trigger '+r.c.role}</td><td>${esc(condText(r.c))}</td><td>${esc(r.now)}</td><td class="${r.pass?'up':'dn'}">${r.pass?'✓ pass':'✗ fail'}</td></tr>`).join('')||'<tr><td colspan="4" class="gy">No active conditions.</td></tr>';
  el.innerHTML=`<div class="envd ${cls}"><div class="enhead">${head}<small>${side}</small></div><div class="enwhy"><b>${esc(a.sym)}</b> at ${m2(px)} (${esc(last)}): ${esc(R.why)}
      ${R.legs&&R.legs.length>1?'<div class="enother">All '+side.toLowerCase()+' legs: '+R.legs.map((st,k)=>'<span class="'+HEAD[st][1]+'">Leg '+(k+1)+' '+HEAD[st][0]+'</span>').join(' · ')+' (showing leg '+(Math.min(S.leg,R.legs.length-1)+1)+')</div>':''}<div class="enother">${S.side==='long'?'Short':'Long'} side right now: <b class="${HEAD[O.state][1]}">${HEAD[O.state][0]}</b></div></div></div>
    <div class="engrid"><div class="enbox"><h2>${side} rules, right now</h2><table class="engate"><tr><th>Role</th><th>Condition</th><th>Now</th><th></th></tr>${rowsH}</table>
      <div class="enrule">ENTER = every must-pass condition is true AND (if you set triggers) at least one trigger letter has all its conditions true. WAIT = must-pass hold but no trigger is complete. NO TRADE = a must-pass condition fails.</div>
      ${notes.map(n=>'<div class="ennote">'+n+'</div>').join('')}</div>
    <div class="enbox"><h2>How these ${side.toLowerCase()} rules did on ${esc(a.sym)}</h2>${st?`<table class="engate"><tr><td>Past signals</td><td>${st.n} closed trades${R.hist.some(t=>t.open)?' (+1 open)':''}</td></tr>
      <tr><td>Win rate</td><td>${st.win.toFixed(0)}%</td></tr><tr><td>Average trade</td><td class="${st.avg>=0?'up':'dn'}">${pcx(st.avg)} in ${st.held.toFixed(1)} days</td></tr>
      <tr><td>Profit factor</td><td>${isFinite(st.pf)?st.pf.toFixed(2):'∞'}</td></tr><tr><td>Best / worst</td><td><span class="up">${pcx(st.best)}</span> / <span class="dn">${pcx(st.worst)}</span></td></tr></table>
      ${st.n<8?'<div class="ennote">Only '+st.n+' past trades, which is too few to trust.</div>':''}
      <div class="enrule">Your stop, target and day-${R.cfg.days} exit, one trade at a time, over ${a.s.c.length} daily bars (${esc(a.s.d[0])} to ${esc(last)}). Past results do not predict future ones.</div>`:'<div class="enrule">These rules have not triggered on this ticker in the data available.</div>'}
      ${R.state==='go'?plan(a,R):''}</div></div>`;
  live(); chart();
}
function live(){ if(!cur) return; const R=cur[S.side]; document.querySelectorAll('#enConds .encr').forEach(row=>{ const c=C().conds[+row.dataset.i], r=R.rows.find(x=>x.c===c), el=row.querySelector('.live');
  if(!el) return; el.className='live '+(!c.on?'gy':r?(r.pass?'up':'dn'):'gy'); el.textContent=!c.on?'off':r?((r.pass?'✓ ':'✗ ')+r.now):''; }); }

/* ================= chart ================= */
function yfitRange(s,xr){ const a=new Date(xr[0]).getTime(), b=new Date(xr[1]).getTime(); let hi=-Infinity, lo=Infinity;
  for(let i=0;i<s.d.length;i++){ const t=new Date(s.d[i]).getTime(); if(t>=a&&t<=b){ if(s.h[i]>hi) hi=s.h[i]; if(s.l[i]<lo) lo=s.l[i]; } }
  if(!isFinite(hi)) return undefined; const p=(hi-lo)*0.06||hi*0.02; return [lo-p,hi+p]; }
function chart(){
  if(!window.Plotly||!cur) return; const a=cur, s=a.s, R=a[S.side], n=s.c.length, L=S.side==='long';
  const TH0=(typeof TH!=='undefined')?TH:{panel:'#000',grid:'rgba(255,159,26,0.12)',text:'#e6e6e6',muted:'#ff9f1a',font:'Consolas, monospace'};
  const tr=[{type:'candlestick',x:s.d,open:s.o,high:s.h,low:s.l,close:s.c,name:a.sym,increasing:{line:{color:'#3dff7a'},fillcolor:'#0f6b30'},decreasing:{line:{color:'#ff3b30'},fillcolor:'#8a1d16'},whiskerwidth:.4}];
  const shapes=[], panels=[], seen={}; let col=0;
  for(const c of R.sg.act){ const d=IND[c.ind]; if(c.ind==='candle') continue; const Rt=R.sg.R.get(c), key=c.ind+JSON.stringify(c.p);
    if(!d.panel){ if(seen[key]) continue; seen[key]=1; const nm=d.name.replace('Price vs ','')+'('+d.params.map(([k])=>c.p[k]).join(',')+')';
      if(c.ind==='macross') tr.push({x:s.d,y:Rt.a,type:'scatter',mode:'lines',name:'fast '+nm,line:{color:COLORS[col++%5],width:1.2},hoverinfo:'skip'});
      tr.push({x:s.d,y:Rt.b,type:'scatter',mode:'lines',name:nm,line:{color:COLORS[col++%5],width:1.2,dash:c.ind==='bbband'?'solid':'dot'},hoverinfo:'skip'}); }
    else { let pn=panels.find(q=>q.key===key); if(!pn){ if(panels.length>=4) continue; pn={key,c,Rt,name:d.name+'('+d.params.map(([k])=>c.p[k]).join(',')+')',vals:[]}; panels.push(pn); }
      if(OPS[c.op][1]&&!pn.vals.includes(+c.v)) pn.vals.push(+c.v); } }
  const m=panels.length, ph=0.15, gap=0.03, pdom=m?[m*(ph+gap)+0.02,1]:[0,1];
  panels.forEach((pn,j)=>{ const ax='y'+(j+2), bottom=(m-1-j)*(ph+gap); pn.dom=[bottom,bottom+ph]; pn.ax=ax;
    tr.push({x:s.d,y:pn.Rt.a,type:'scatter',mode:'lines',name:pn.name,yaxis:ax,line:{color:COLORS[(j+col)%5],width:1.4}});
    if(pn.Rt.b) tr.push({x:s.d,y:pn.Rt.b,type:'scatter',mode:'lines',name:(IND[pn.c.ind].bl||'signal'),yaxis:ax,line:{color:'#8a6a2a',width:1.1,dash:'dot'}});
    pn.vals.forEach(v=>shapes.push({type:'line',xref:'paper',x0:0,x1:1,yref:ax,y0:v,y1:v,line:{color:'rgba(255,159,26,.55)',dash:'dash',width:1}})); });
  const sigs=[]; for(let i=1;i<n;i++) if(R.sg.fn(i)) sigs.push(i);
  tr.push({x:sigs.map(i=>s.d[i]),y:sigs.map(i=>L?s.l[i]*0.985:s.h[i]*1.015),type:'scatter',mode:'markers',name:'Past '+S.side+' signals',marker:{symbol:L?'triangle-up':'triangle-down',size:11,color:L?'#3dff7a':'#ff3b30',line:{color:'#000',width:1}},text:sigs.map(i=>'signal '+s.d[i]),hoverinfo:'text'});
  const ann=[];
  if(R.state==='go'){ const e=s.c[n-1], cf=R.cfg, x0=s.d[Math.max(0,n-13)];
    [[L?e*(1-cf.stop/100):e*(1+cf.stop/100),'#ff3b30','stop'],[L?e*(1+cf.tgt/100):e*(1-cf.tgt/100),'#3dff7a','target'],[e,'#ffd400','entry']].forEach(([y,c,t])=>{
      shapes.push({type:'line',xref:'x',x0,x1:s.d[n-1],yref:'y',y0:y,y1:y,line:{color:c,dash:'dash',width:1.2}}); ann.push({x:x0,y,xref:'x',yref:'y',text:t+' '+y.toFixed(2),showarrow:false,xanchor:'right',font:{color:c,size:11}}); }); }
  const nb=Math.min(n,BARS[S.range]||126), pad=Math.max(2,Math.round(nb*0.04)), xr=[s.d[Math.max(0,n-nb)],new Date(new Date(s.d[n-1]).getTime()+pad*864e5).toISOString().slice(0,10)];
  const lay={paper_bgcolor:TH0.panel,plot_bgcolor:TH0.panel,font:{color:TH0.text,family:TH0.font,size:12},margin:{l:56,r:56,t:28,b:36},
    title:{text:a.sym+' · daily · triangles = days your '+S.side+' rules fired',font:{size:13,color:TH0.muted},x:0.01},
    xaxis:{type:'date',range:xr,rangeslider:{visible:false},gridcolor:TH0.grid,rangebreaks:[{bounds:['sat','mon']}],anchor:m?'y'+(m+1):'y'},
    yaxis:{domain:pdom,gridcolor:TH0.grid,side:'right',range:yfitRange(s,xr)},
    legend:{orientation:'h',x:0,y:1.0,yanchor:'bottom',font:{size:11,color:TH0.muted},bgcolor:'rgba(0,0,0,0)'},shapes,annotations:ann,dragmode:'pan',hovermode:'x',uirevision:a.sym+S.range+S.side+m};
  panels.forEach(pn=>{ lay['yaxis'+pn.ax.slice(1)]={domain:pn.dom,gridcolor:TH0.grid,side:'right',anchor:'x',title:{text:pn.name,font:{size:9}}}; });
  $('enChart').style.height=(560+110*m)+'px'; busy=true;
  Plotly.react('enChart',tr,lay,{displaylogo:false,scrollZoom:true,responsive:true,doubleClick:'reset',modeBarButtonsToRemove:['select2d','lasso2d','autoScale2d']}).then(()=>{
    gd=$('enChart'); busy=false;
    if(!gd.__enBound){ gd.__enBound=true; gd.on('plotly_relayout',e=>{ if(busy||!cur) return; const rr=e['xaxis.range']||(e['xaxis.range[0]']!==undefined?[e['xaxis.range[0]'],e['xaxis.range[1]']]:null); if(!rr) return;
      busy=true; Plotly.relayout(gd,{'yaxis.range':yfitRange(cur.s,rr)}).then(()=>{ busy=false; },()=>{ busy=false; }); }); }
  },()=>{ busy=false; });
}

/* ================= rule builder UI (shared by the ENTRY and BT tabs) ================= */
function paramHtml(c){ return IND[c.ind].params.map(([k,lab,def,opts])=> opts?`<label class="enp">${lab}<select data-p="${k}">${opts.map(o=>`<option ${c.p[k]===o?'selected':''}>${o}</option>`).join('')}</select></label>`
  :`<label class="enp">${lab}<input data-p="${k}" type="number" step="any" value="${c.p[k]}"></label>`).join(''); }
function condRow(c,i){ const d=IND[c.ind];
  return `<div class="encr${c.on?'':' off'}" data-i="${i}"><input type="checkbox" class="on" ${c.on?'checked':''} title="turn this condition on or off">
   <select class="ind">${Object.keys(IND).map(k=>`<option value="${k}" ${k===c.ind?'selected':''}>${IND[k].name}</option>`).join('')}</select>
   <span class="ps">${paramHtml(c)}</span>
   <select class="op">${d.ops.map(o=>`<option value="${o}" ${o===c.op?'selected':''}>${OPS[o][0]}${OPS[o][1]?'':(d.bl&&c.ind!=='candle'?' '+d.bl:'')}</option>`).join('')}</select>
   ${OPS[c.op][1]?`<input class="val" type="number" step="any" value="${c.v}">`:''}
   <select class="role">${ROLES.map(([k,l])=>`<option value="${k}" ${k===c.role?'selected':''}>${l}</option>`).join('')}</select>
   <button class="x" type="button" title="remove">✕</button><span class="live"></span></div>`; }
const HELP='Must pass: all of these have to be true. Trigger A, B, C, D: conditions sharing a letter must all be true together, and any one complete letter is enough (Swing v4 is: ADX must pass, and trigger A = red day AND RSI, or trigger B = Bollinger z). Long and short keep separate rules and settings, shared by the ENTRY and BT tabs. The short preset is the mirror image of Swing v4 and has not been backtested.';
/* saved presets: a named copy of one side's conditions and settings (stored in this app's local storage, shared by ENTRY and BT) */
let PRES=LS.get('entry.presets',[]); if(!Array.isArray(PRES)) PRES=[];
const savePres=()=>LS.set('entry.presets',PRES);
const OBS=[
 ['Swing v4 (daily, locked)','long',()=>swingPreset('long')],
 ['SW1 – trend dip + ADX breakout (SPY/QQQ)','long',()=>({conds:[mkCond({ind:'ma',p:{t:'sma',n:50},op:'gtS',role:'must'}),mkCond({ind:'macross',p:{t:'sma',f:50,n:200},op:'gtS',role:'A'}),mkCond({ind:'bbz',p:{n:20},op:'lt',v:-1.25,role:'A'}),mkCond({ind:'don',p:{n:20,side:'high'},op:'gtS',role:'B'}),mkCond({ind:'adx',op:'gt',v:20,role:'B'})],stop:0,tgt:0,size:100,days:10,entry:'nextopen',exit:'prevhigh'})],
 ['DB1 – Donchian breakout + 50-day trend','long',()=>({conds:[mkCond({ind:'ma',p:{t:'sma',n:50},op:'gtS',role:'must'}),mkCond({ind:'don',p:{n:20,side:'high'},op:'gtS',role:'A'})],stop:0,tgt:0,size:100,days:10,entry:'nextopen',exit:'prevhigh'})],
 ['DB1.1 – Donchian breakout + ADX above 20','long',()=>({conds:[mkCond({ind:'adx',op:'gt',v:20,role:'must'}),mkCond({ind:'don',p:{n:20,side:'high'},op:'gtS',role:'A'})],stop:0,tgt:0,size:100,days:10,entry:'nextopen',exit:'prevhigh'})],
 ['DZ1 – dip-to-mean rebound','long',()=>({conds:[mkCond({ind:'bbz',p:{n:20},op:'lt',v:-1.75,role:'A'})],stop:0,tgt:0,size:100,days:10,entry:'nextopen',exit:'sma5'})]];
function presOptions(sel){ return '<option value="">Load a saved preset…</option><optgroup label="From your Obsidian notes">'+OBS.map((q,i)=>`<option value="o${i}" ${('o'+i)===String(sel)?'selected':''}>${esc(q[0])}</option>`).join('')+'</optgroup><optgroup label="Your saved presets">'+PRES.map((q,i)=>`<option value="${i}" ${String(i)===String(sel)?'selected':''}>${esc(q.name)} (${q.side})</option>`).join('')+'</optgroup>'; }
function refreshPres(sel){ UIS.forEach(u=>{ const el=$(u.p+'PLoad'); if(el){ const keep=sel!=null?sel:el.value; el.innerHTML=presOptions(keep); } }); }
function presMsg(t){ UIS.forEach(u=>{ const el=$(u.p+'PMsg'); if(el) el.textContent=t||''; }); }
function savePreset(name){ name=String(name||'').trim().slice(0,40); if(!name){ presMsg('Type a name first.'); return; }
  const cfg=JSON.parse(JSON.stringify(S.cfg[S.side])), item={name,side:S.side,cfg}, i=PRES.findIndex(q=>q.name.toLowerCase()===name.toLowerCase()&&q.side===S.side);
  if(i>=0) PRES[i]=item; else PRES.push(item); savePres(); const idx=PRES.indexOf(item); refreshPres(idx); presMsg((i>=0?'Updated "':'Saved "')+name+'" ('+S.side+').'); }
function loadPreset(i){ let q; if(String(i)[0]==='o'){ const o=OBS[+String(i).slice(1)]; if(!o) return; q={name:o[0],side:o[1],cfg:o[2]()}; } else q=PRES[+i]; if(!q) return; const cfg=JSON.parse(JSON.stringify(q.cfg));
  cfg.conds=(cfg.conds||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; }); cfg.exits=(cfg.exits||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; });
  const clean=l=>(l||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; }); cfg.more=(cfg.more||[]).map(l=>Object.assign({},l,{conds:clean(l.conds),exits:clean(l.exits)}));
  S.side=q.side==='short'?'short':'long'; LS.set('entry.side',S.side); S.cfg[S.side]=cfg; S.leg=0; renderAll(); refreshPres(i); presMsg('Loaded "'+q.name+'".'); recompute(); }
function deletePreset(i){ if(String(i)[0]==='o'){ presMsg('That one is built in; only your own saved presets can be deleted.'); return; } const q=PRES[+i]; if(!q){ presMsg('Pick a preset to delete.'); return; } PRES.splice(+i,1); savePres(); refreshPres(''); presMsg('Deleted "'+q.name+'".'); }
const builderHtml=p=>`<div class="enrb"><div class="enseg" id="${p}Side"><button type="button" data-s="long">LONG</button><button type="button" data-s="short">SHORT</button></div>
  <select id="${p}Add"></select><button type="button" id="${p}Custom">+ Custom condition</button><button type="button" id="${p}Swing" title="Loads your Swing v4 gates and exits from the SWING tab boxes">Load Swing v4</button><button type="button" id="${p}Clear">Clear</button></div>
  <div class="enpre"><input id="${p}PName" placeholder="preset name" maxlength="40"><button type="button" id="${p}PSave" title="Saves the current side's conditions and settings">Save preset</button>
    <select id="${p}PLoad"></select><button type="button" id="${p}PDel">Delete</button><span class="gy" id="${p}PMsg"></span></div>
  <div class="enrb" id="${p}Legs"></div>
  <div id="${p}Conds"></div>
  <div class="enrb" style="margin-top:8px"><b style="color:#ffd400">EXIT RULES</b> <select id="${p}XAdd"></select><button type="button" id="${p}XCustom">+ Custom exit condition</button><button type="button" id="${p}XClear">Clear exits</button> <span class="gy">Close the trade when these are true at a close (sells or covers at the next open). Same Must pass / Trigger logic. Your stop, target and exit rule below still apply.</span></div>
  <div id="${p}XConds"></div>
  <div class="enset"><label>Stop % <input id="${p}Stop" type="number" step="0.5"></label><label>Target % <input id="${p}Tgt" type="number" step="0.5"></label><label>Size % <input id="${p}Size" type="number" step="1"></label><label>Day-N exit <input id="${p}Days" type="number" step="1"></label>
    <label>Entry <select id="${p}Entry"><option value="close">signal-day close</option><option value="nextopen">next-day open</option></select></label>
    <label>Exit rule <select id="${p}Exit"><option value="std">stop / target / day-N if in profit</option><option value="prevhigh">first close beyond prior high (long) or low (short), or session N</option><option value="sma5">first close beyond the 5-day average, or session N</option></select></label></div>
  <div class="enrule">${HELP}</div>`;
const UIS=[];   // mounted builders: {p,onChange}
function renderLegs(p){ const el=$(p+'Legs'); if(!el) return; const legs=legsOf(S.side), cap=+S.cfg[S.side].cap||3; if(S.leg>=legs.length) S.leg=0;
  el.innerHTML='<b style="color:#ffd400">LEGS</b> '+legs.map((_,k)=>`<button type="button" data-l="${k}" class="${k===S.leg?'on':''}">Leg ${k+1}</button>`).join('')+'<button type="button" data-l="add" title="Adds a second, independent entry and exit set that trades alongside this one">+ Add leg</button>'+(legs.length>1?`<button type="button" data-l="del">Remove this leg</button> <label class="gy">Max open at once <input id="${p}Cap" type="number" min="1" step="1" value="${cap}" style="width:50px"></label>`:'<span class="gy"> Each leg has its own entry rules, exit rules and settings. Legs trade together, one position per leg, up to a cap you set.</span>'); }
function renderConds(p){ renderLegs(p); const cfg=C(); if(!$(p+'Conds')) return; $(p+'Conds').innerHTML=cfg.conds.map(condRow).join('')||'<div class="gy" style="padding:8px">No conditions yet. Add a common entry above, or start from Swing v4.</div>';
  if(!cfg.exits) cfg.exits=[]; if($(p+'XConds')) $(p+'XConds').innerHTML=cfg.exits.map(condRow).join('')||'<div class="gy" style="padding:6px 8px">No exit rules. Add one above, for example RSI crosses above 70, or price crosses below the 20-day average.</div>';
  $(p+'Stop').value=cfg.stop; $(p+'Tgt').value=cfg.tgt; $(p+'Size').value=cfg.size; $(p+'Days').value=cfg.days; $(p+'Entry').value=cfg.entry; $(p+'Exit').value=cfg.exit||'std';
  document.querySelectorAll('#'+p+'Side button').forEach(b=>b.classList.toggle('on',b.dataset.s===S.side)); if(p==='en') live(); }
const renderAll=()=>UIS.forEach(u=>renderConds(u.p));
function recompute(){ saveCfg(); if(cur&&cur.s){ cur=analyze(cur.sym,cur.s,cur.src); if($('enOut')) render(); } }
function mountBuilder(p,host){
  host.innerHTML=builderHtml(p); const ui={p}; UIS.push(ui); let tmr=null;
  const later=()=>{ clearTimeout(tmr); tmr=setTimeout(recompute,250); };
  const box=$(p+'Conds');
  box.addEventListener('change',e=>{ const row=e.target.closest('.encr'); if(!row) return; const cfg=C(), c=cfg.conds[+row.dataset.i], t=e.target;
    if(t.classList.contains('on')){ c.on=t.checked; row.classList.toggle('off',!c.on); }
    else if(t.classList.contains('ind')){ const n=mkCond({ind:t.value,role:c.role}); n.on=c.on; cfg.conds[+row.dataset.i]=n; row.outerHTML=condRow(n,+row.dataset.i); }
    else if(t.classList.contains('op')){ c.op=t.value; const dv=IND[c.ind].val[c.op]; if(dv!=null) c.v=dv; row.outerHTML=condRow(c,+row.dataset.i); }
    else if(t.classList.contains('role')) c.role=t.value;
    else if(t.classList.contains('val')) c.v=+t.value;
    else if(t.dataset.p){ const k=t.dataset.p, o=IND[c.ind].params.find(q=>q[0]===k); c.p[k]=o[3]?t.value:(+t.value||o[2]); }
    recompute(); });
  box.addEventListener('input',e=>{ const row=e.target.closest('.encr'); if(!row||e.target.tagName!=='INPUT'||e.target.type!=='number') return; const c=C().conds[+row.dataset.i], t=e.target;
    if(t.classList.contains('val')) c.v=+t.value; else if(t.dataset.p){ const o=IND[c.ind].params.find(q=>q[0]===t.dataset.p); c.p[t.dataset.p]=+t.value||o[2]; } later(); });
  box.addEventListener('click',e=>{ if(!e.target.classList.contains('x')) return; const i=+e.target.closest('.encr').dataset.i; C().conds.splice(i,1); renderAll(); recompute(); });
  box.addEventListener('keydown',e=>e.stopPropagation());
  $(p+'Legs').addEventListener('click',e=>{ const l=e.target.dataset&&e.target.dataset.l; if(l==null) return; const c=S.cfg[S.side];
    if(l==='add'){ c.more=c.more||[]; c.more.push({conds:[],exits:[],stop:c.stop,tgt:c.tgt,size:c.size,days:c.days,entry:c.entry,exit:c.exit||'std'}); if(!c.cap) c.cap=3; S.leg=c.more.length; }
    else if(l==='del'){ const legs=legsOf(S.side); if(legs.length<2) return; if(S.leg===0){ const nx=legs[1], rest=legs.slice(2); S.cfg[S.side]=Object.assign({},nx,{more:rest,cap:c.cap}); } else c.more.splice(S.leg-1,1); S.leg=0; }
    else S.leg=+l;
    renderAll(); recompute(); });
  $(p+'Legs').addEventListener('input',e=>{ if(e.target.id===p+'Cap'){ const v=Math.round(+e.target.value); if(v>=1){ S.cfg[S.side].cap=v; later(); } } });
  $(p+'Legs').addEventListener('keydown',e=>e.stopPropagation());
  const xbox=$(p+'XConds'), xl=()=>C().exits||(C().exits=[]);
  xbox.addEventListener('change',e=>{ const row=e.target.closest('.encr'); if(!row) return; const c=xl()[+row.dataset.i], t=e.target;
    if(t.classList.contains('on')){ c.on=t.checked; row.classList.toggle('off',!c.on); }
    else if(t.classList.contains('ind')){ const n=mkCond({ind:t.value,role:c.role}); n.on=c.on; xl()[+row.dataset.i]=n; row.outerHTML=condRow(n,+row.dataset.i); }
    else if(t.classList.contains('op')){ c.op=t.value; const dv=IND[c.ind].val[c.op]; if(dv!=null) c.v=dv; row.outerHTML=condRow(c,+row.dataset.i); }
    else if(t.classList.contains('role')) c.role=t.value;
    else if(t.classList.contains('val')) c.v=+t.value;
    else if(t.dataset.p){ const k=t.dataset.p, o=IND[c.ind].params.find(q=>q[0]===k); c.p[k]=o[3]?t.value:(+t.value||o[2]); }
    recompute(); });
  xbox.addEventListener('input',e=>{ const row=e.target.closest('.encr'); if(!row||e.target.tagName!=='INPUT'||e.target.type!=='number') return; const c=xl()[+row.dataset.i], t=e.target;
    if(t.classList.contains('val')) c.v=+t.value; else if(t.dataset.p){ const o=IND[c.ind].params.find(q=>q[0]===t.dataset.p); c.p[t.dataset.p]=+t.value||o[2]; } later(); });
  xbox.addEventListener('click',e=>{ if(!e.target.classList.contains('x')) return; xl().splice(+e.target.closest('.encr').dataset.i,1); renderAll(); recompute(); });
  xbox.addEventListener('keydown',e=>e.stopPropagation());
  $(p+'XAdd').innerHTML='<option value="">+ Add a common exit…</option>'+COMMON.map(([g,items],gi)=>`<optgroup label="${g}">${items.map(([l],ii)=>`<option value="${gi}.${ii}">${l}</option>`).join('')}</optgroup>`).join('');
  $(p+'XAdd').onchange=e=>{ const v=e.target.value; if(!v) return; const [gi,ii]=v.split('.').map(Number); xl().push(mkCond(Object.assign({},COMMON[gi][1][ii][1],{role:'A'}))); e.target.value=''; renderAll(); recompute(); };
  $(p+'XCustom').onclick=()=>{ xl().push(mkCond({ind:'rsi',op:'xup',v:70,role:'A'})); renderAll(); recompute(); };
  $(p+'XClear').onclick=()=>{ C().exits=[]; renderAll(); recompute(); };
  $(p+'Add').innerHTML='<option value="">+ Add a common entry…</option>'+COMMON.map(([g,items],gi)=>`<optgroup label="${g}">${items.map(([l],ii)=>`<option value="${gi}.${ii}">${l}</option>`).join('')}</optgroup>`).join('');
  $(p+'Add').onchange=e=>{ const v=e.target.value; if(!v) return; const [gi,ii]=v.split('.').map(Number); C().conds.push(mkCond(COMMON[gi][1][ii][1])); e.target.value=''; renderAll(); recompute(); };
  $(p+'Custom').onclick=()=>{ C().conds.push(mkCond({ind:'rsi',op:'lt',role:'A'})); renderAll(); recompute(); };
  $(p+'Swing').onclick=()=>{ S.cfg[S.side]=swingPreset(S.side); S.leg=0; renderAll(); recompute(); };
  $(p+'Clear').onclick=()=>{ C().conds=[]; renderAll(); recompute(); };
  document.querySelectorAll('#'+p+'Side button').forEach(b=>b.onclick=()=>{ S.side=b.dataset.s; S.leg=0; LS.set('entry.side',S.side); renderAll(); if(cur&&$('enOut')) render(); });
  [['Stop','stop'],['Tgt','tgt'],['Size','size'],['Days','days']].forEach(([id,k])=>{ const el=$(p+id); el.addEventListener('input',e=>{ const v=+e.target.value, z=(k==='stop'||k==='tgt'); if(e.target.value!==''&&(v>0||(z&&v===0))){ C()[k]=v; later(); } }); el.addEventListener('keydown',e=>e.stopPropagation()); });
  $(p+'Entry').onchange=e=>{ C().entry=e.target.value; recompute(); };
  $(p+'Exit').onchange=e=>{ C().exit=e.target.value; recompute(); };
  $(p+'PName').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') savePreset($(p+'PName').value); });
  $(p+'PSave').onclick=()=>savePreset($(p+'PName').value);
  $(p+'PLoad').onchange=e=>{ if(e.target.value!=='') loadPreset(e.target.value); };
  $(p+'PDel').onclick=()=>deletePreset($(p+'PLoad').value);
  refreshPres(''); renderConds(p);
}

/* ================= backtest hook for the BT tab ================= */
window.BBRows=function(sym){ return getSeries(sym).then(({s})=>s.d.map((d,i)=>[d,s.o[i],s.h[i],s.l[i],s.c[i]])); };
function presetCfg(id){ let q; if(String(id)[0]==='o'){ const o=OBS[+String(id).slice(1)]; if(!o) return null; q={name:o[0],side:o[1],cfg:o[2]()}; } else q=PRES[+id]; if(!q) return null; const cfg=JSON.parse(JSON.stringify(q.cfg));
  const clean=l=>(l||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; });
  cfg.conds=clean(cfg.conds); cfg.exits=clean(cfg.exits); cfg.more=(cfg.more||[]).map(l=>Object.assign({},l,{conds:clean(l.conds),exits:clean(l.exits)})); return {q,cfg}; }
window.BBPresetList=function(){ return OBS.map((o,i)=>({id:'o'+i,name:o[0],side:o[1],vault:true})).concat(PRES.map((q,i)=>({id:String(i),name:q.name,side:q.side}))); };
window.BBRunPreset=function(id,rows,fee){ const p=presetCfg(id); if(!p) return null; const side=p.q.side==='short'?'short':'long', sS=S.side, sC=S.cfg[side], sL=S.leg; S.side=side; S.cfg[side]=p.cfg; S.leg=0;
  try{ return window.BBCustomBT(rows,fee); } finally{ S.cfg[side]=sC; S.side=sS; S.leg=sL; } };
window.BBEntryScan=function(sym){ return getSeries(sym).then(({s})=>{ const a=analyze(sym,s,'scan'), n=s.c.length; return {sym,px:s.c[n-1],prev:s.c[n-2],last:s.d[n-1],long:a.long.state,short:a.short.state,rows:{long:(a.long.rows||[]).map(r=>({t:condText(r.c),pass:r.pass,now:r.now})),short:(a.short.rows||[]).map(r=>({t:condText(r.c),pass:r.pass,now:r.now}))}}; }); };
window.BBCustomBT=function(rows,fee){
  const s=toSeries(rows), n=s.c.length, side=S.side, L=side==='long', memo={};
  const legs=legsOf(side).map(cfg=>{ const sg=signalFn(s,cfg,memo); return {cfg,sg,tr:history(s,side,cfg,sg.fn,exitFn(s,cfg,memo))}; });
  const multi=legs.length>1, cap=multi?Math.max(1,Math.round(+S.cfg[side].cap||3)):Infinity;
  const all=[]; legs.forEach((g,li)=>g.tr.forEach(t=>all.push({t,li,cfg:g.cfg}))); all.sort((a,b)=>a.t.e-b.t.e||a.li-b.li);
  const acc=[]; for(const x of all){ const open=acc.filter(y=>y.t.e<=x.t.e&&y.t.k>x.t.e).length; if(open<cap) acc.push(x); }
  const byE=new Map(); acc.forEach(x=>{ if(!byE.has(x.t.e)) byE.set(x.t.e,[]); byE.get(x.t.e).push(x); });
  const E=new Array(n).fill(1); let live=[], inPos=0;
  for(let x=1;x<n;x++){ const prev=E[x-1]; let d=0;
    (byE.get(x)||[]).forEach(a=>{ a.ent=prev; a.sz=a.cfg.size/100; a.pm=0; live.push(a); d-=a.sz*a.ent*fee; });
    if(live.length) inPos++;
    live=live.filter(a=>{ const t=a.t, exitBar=(x===t.k&&!t.open), px=exitBar?t.exit:s.c[x], mv=L?px/t.entry-1:t.entry/px-1; d+=a.sz*a.ent*(mv-a.pm); a.pm=mv; if(exitBar) d-=a.sz*a.ent*fee; return x<t.k; });
    E[x]=prev+d; }
  const trades=acc.map(x=>({d0:s.d[x.t.e],d1:s.d[x.t.k],ret:x.t.pct-2*fee*100,open:x.t.open,leg:x.li+1}));
  const rets=[]; for(let x=1;x<n;x++) rets.push(E[x]/E[x-1]-1);
  const diagFor=(g,li)=>{ const sg=g.sg, pre=multi?'Leg '+(li+1)+': ':''; if(!sg.act.length) return pre+'No conditions are switched on, so nothing can trigger.';
    const cnt=c=>{ let k=0; for(let i=1;i<n;i++) if(evalAt(c,sg.R.get(c),s,i).pass) k++; return k; };
    let allm=0, any=0; for(let i=1;i<n;i++){ let m=true; for(const c of sg.must) if(!evalAt(c,sg.R.get(c),s,i).pass){ m=false; break; } if(m){ allm++; if(sg.fn(i)) any++; } }
    return pre+'Days each condition passed: '+sg.act.map(c=>condText(c)+' ['+(c.role==='must'?'must':'trigger '+c.role)+'] = '+cnt(c)).join('; ')+'. Days all must-pass conditions held: '+allm+'. Days the full rule fired: '+any+'. '+(allm===0?'A must-pass condition never holds here, so loosen it.':'The triggers never completed on the same day, so loosen them or change AND/OR by giving them different letters.'); };
  let diag=''; if(!trades.length) diag='No entries in '+n+' days ('+side+' side). '+legs.map(diagFor).join(' ');
  const g0=legs[0].cfg, nc=legs.reduce((a,g)=>a+g.sg.act.length,0);
  return {diag,E,rets,trades,inPos,label:(L?'Long':'Short')+' · '+(multi?legs.length+' legs, max '+cap+' open, ':'')+nc+' condition'+(nc===1?'':'s')+(multi?'':' · '+g0.size+'% size, stop '+g0.stop+'%, target '+g0.tgt+'%, day-'+g0.days)};
};

/* ================= page ================= */
function status(msg,err){ const e=$('enStat'); if(e){ e.textContent=msg||''; e.className='enstat'+(err?' err':''); } }
function go(sym){
  sym=String(sym||'').trim().toUpperCase().replace(/[^A-Z0-9.\-=^]/g,''); if(!sym) return;
  S.sym=sym; LS.set('entry.sym',sym); $('enSym').value=sym; status('Loading '+sym+' …');
  getSeries(sym).then(({s,src})=>{ cur=analyze(sym,s,src); status(sym+' · '+s.c.length+' daily bars from '+src+' · last bar '+s.d[s.d.length-1]); render(); })
    .catch(e=>{ cur=null; $('enOut').innerHTML=''; try{ Plotly.purge('enChart'); }catch(_){}
      const off=/fetch|Failed|NetworkError|Load failed/i.test(String(e&&e.message)), refused=/forbidden/i.test(String(e&&e.message));
      status(refused?`${sym} is not in your price feed and the data helper refused the request. Restart the updater (restart_auto_update.bat) to load the latest helper; if it still says forbidden, the reason is written to update_live.log.`:off?`${sym} is not in your price feed, and the local data helper is not running. Restart the updater (restart_auto_update.bat) so it can download any ticker, or try a ticker from your swing universe.`:(e&&e.message)||'Could not load '+sym, true); });
}
function chips(){ const el=$('enChips'); if(!el) return; const sg=(window.SWING_SIGNALS||[]).map(r=>r.t), base=(typeof UNIVERSE!=='undefined'?UNIVERSE:[]).slice(0,12), list=[...new Set([...sg,...base])].slice(0,16);
  el.innerHTML=(sg.length?'<span class="gy">swing signals today:</span> ':'')+list.map(t=>`<button data-t="${esc(t)}" class="${sg.includes(t)?'sg':''}">${esc(t)}</button>`).join('');
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>go(b.dataset.t)); }
B.addPage('entry','ENTRY · Entry check','Type any ticker, build your own entry rules for longs and shorts, and see ENTER, WAIT or NO TRADE with the chart.',
`<div class="enw"><div class="enbar"><b>TICKER</b><input id="enSym" spellcheck="false" maxlength="12" placeholder="e.g. NVDA, NQ=F, ^GSPC"><button class="primary" id="enGo">Check</button>
  <div class="enseg" id="enRange">${Object.keys(BARS).map(k=>`<button data-r="${k}">${k}</button>`).join('')}</div>
  <label class="engray">Account size $ <input id="enEq" type="number" min="0" step="100" style="width:90px"></label></div>
  <div class="enchips" id="enChips"></div><div class="enstat" id="enStat"></div>
  <div class="enbox"><h2>Entry rules</h2><div id="enBuilder"></div></div>
  <div id="enOut"></div>
  <div class="enbox"><div id="enChart" style="height:560px"></div></div>
  <div class="ennote2">Rules-based check on past daily prices. It is not a prediction or financial advice. Drag to pan, scroll to zoom, double-click to reset.</div></div>`);
mountBuilder('en',$('enBuilder'));
const btHost=$('btRules'); if(btHost) mountBuilder('bc',btHost);
window.BBEntryGo=function(sym){ go(sym); };
$('enGo').onclick=()=>go($('enSym').value);
$('enSym').addEventListener('keydown',e=>{ if(e.key==='Enter') go($('enSym').value); e.stopPropagation(); });
$('enEq').onchange=e=>{ const v=+e.target.value; S.eq=v>0?v:null; LS.set('entry.eq',S.eq); render(); };
document.querySelectorAll('#enRange button').forEach(b=>b.onclick=()=>{ S.range=b.dataset.r; LS.set('entry.range',S.range); syncRange(); chart(); });
function syncRange(){ document.querySelectorAll('#enRange button').forEach(b=>b.classList.toggle('on',b.dataset.r===S.range)); }
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 12l4-5 3 3 5-7M10 3h4v4"/></svg>';
B.addTab('entry','ENTRY · Entry check','[data-tab="journal"]',IC);
B.TABMAP.ENTRY='entry'; B.TABMAP.CHECK='entry'; B.SUG.push(['ENTRY','entry check']);
if(!B.SFK.includes('entry')) B.SFK.push('entry');
B.PAGE_RENDER.entry=()=>{ $('enEq').value=S.eq||''; $('enEq').placeholder=String(sizingEq()); syncRange(); chips(); renderAll(); go(S.sym); };
const _btPR=B.PAGE_RENDER.bt; B.PAGE_RENDER.bt=()=>{ if(_btPR) _btPR(); renderAll(); };
window.__entryTest={savePreset,loadPreset,deletePreset,PRES:()=>PRES,IND,mkCond,swingPreset,analyze,S,evalAt};
})();
