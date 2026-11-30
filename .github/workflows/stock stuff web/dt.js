/* DT BT: day-trading backtest on NQ, ES and YM from your 1-minute history, as 1m / 5m / 15m / 30m / 1h bars.
   Same rule builder as the BT tab (conditions, exit rules, legs, presets), but stop, target and costs are in POINTS quoted at a
   reference price level and scaled to the price at the time: 100 points at 30,000 is 0.333%, which is 33 points at 10,000.
   Bars are served by the local data helper (update_live.py) from the dt-data folder. Prices are ratio back-adjusted across contract rolls. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
if(!document.getElementById('entryCss')){ const css=document.createElement('link'); css.id='entryCss'; css.rel='stylesheet'; css.href='entry.css'; document.head.appendChild(css); }
const HELPER='http://127.0.0.1:47653';
const fx=v=>v==null||!isFinite(v)?'–':(Math.abs(v)>=1000?v.toFixed(0):v.toFixed(2));
const pcx=v=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+v.toFixed(1)+'%';
const pc=(v,d=2)=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+v.toFixed(d)+'%';
const cls=v=>v==null||!isFinite(v)||v===0?'':(v>0?'up':'dn');
const NaNs=n=>new Float64Array(n).fill(NaN);
const hhmm=n=>{ n=Math.round(+n)||0; const h=Math.floor(n/100), m=n%100; return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'); };
const MKT={NQ:{name:'Nasdaq 100 (NQ)',pv:20},ES:{name:'S&P 500 (ES)',pv:50},YM:{name:'Dow (YM)',pv:5}};
const TFS={'1':'1 minute','5':'5 minutes','15':'15 minutes','30':'30 minutes','60':'1 hour'};
const YRS={'0':'All 16 years','10':'Last 10 years','5':'Last 5 years','3':'Last 3 years','2':'Last 2 years','1':'Last 1 year','0.5':'Last 6 months','0.25':'Last 3 months'};
/* ================= indicators ================= */
function smaA(a,n){ const N=a.length, o=NaNs(N); let t=0,bad=0; for(let i=0;i<N;i++){ const v=a[i]; if(v!==v) bad++; else t+=v; if(i>=n){ const u=a[i-n]; if(u!==u) bad--; else t-=u; } if(i>=n-1&&bad===0) o[i]=t/n; } return o; }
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
function sdA(c,n){ const N=c.length, m=NaNs(N), o=NaNs(N); let mean=0,M2=0,cnt=0; for(let i=0;i<N;i++){ const x=c[i]; if(x!==x){ cnt=0; mean=0; M2=0; continue; } if(cnt<n){ cnt++; const d=x-mean; mean+=d/cnt; M2+=d*(x-mean); } else { const y=c[i-n], mo=mean; mean=mo+(x-y)/n; M2+=(x-y)*((x-mean)+(y-mo)); if(M2<0) M2=0; } if(cnt===n){ m[i]=mean; o[i]=Math.sqrt(M2/n); } } return {m,sd:o}; }
function rollMax(a,n,off){ const o=NaNs(a.length); for(let i=n+off-1;i<a.length;i++){ let t=-Infinity; for(let j=i-n+1-off;j<=i-off;j++) t=Math.max(t,a[j]); o[i]=t; } return o; }
function rollMin(a,n,off){ const o=NaNs(a.length); for(let i=n+off-1;i<a.length;i++){ let t=Infinity; for(let j=i-n+1-off;j<=i-off;j++) t=Math.min(t,a[j]); o[i]=t; } return o; }
function atrA(h,l,c,n){ const N=c.length, o=NaNs(N); let a=0; for(let i=1;i<N;i++){ const tr=Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])); if(i<=n){ a+=tr; if(i===n){ a/=n; o[i]=a; } } else { a=(a*(n-1)+tr)/n; o[i]=a; } } return o; }
function maOf(c,type,n){ return type==='ema'?emaA(c,n):smaA(c,n); }

/* Each indicator: params [key,label,default,options?], mk(series,params) -> {a,b?,scale?}, ops allowed, default threshold per op. */
const VOPS=['lt','gt','xup','xdn'], SOPS=['gtS','ltS','xupS','xdnS'];
const IND={
 rsi:{name:'RSI',panel:true,params:[['n','Length',14]],ops:VOPS,val:{lt:30,gt:70,xup:30,xdn:70},mk:(s,p)=>({a:rsiA(s.c,p.n)})},
 stochrsi:{name:'Stoch RSI (K)',panel:true,bl:'D line',params:[['n','RSI len',14],['m','Stoch len',14],['k','K smooth',3],['d','D smooth',3]],ops:[...VOPS,...SOPS],val:{lt:0.2,gt:0.8,xup:0.2,xdn:0.8},
   mk:(s,p)=>{ const r=rsiA(s.c,p.n), st=r.map((v,i)=>{ if(i<p.m-1) return NaN; let hi=-Infinity,lo=Infinity; for(let j=i-p.m+1;j<=i;j++){ if(r[j]!==r[j]) return NaN; hi=Math.max(hi,r[j]); lo=Math.min(lo,r[j]); } return hi>lo?(v-lo)/(hi-lo):0; });
     const K=smaA(st,p.k); return {a:K,b:smaA(K,p.d)}; }},
 stoch:{name:'Stochastic %K',panel:true,bl:'%D line',params:[['n','Length',14],['k','K smooth',3],['d','D smooth',3]],ops:[...VOPS,...SOPS,'xupD'],val:{lt:20,gt:80,xup:20,xdn:80,xupD:20},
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
 don:{name:'Breakout (Donchian)',bl:'the channel',params:[['n','Bars',20],['side','Channel','high',['high','low']]],ops:SOPS,val:{},
   mk:(s,p)=>({a:s.c,b:p.side==='high'?rollMax(s.h,p.n,1):rollMin(s.l,p.n,1),overlay:true})},
 roc:{name:'Rate of change %',panel:true,params:[['n','Bars',10]],ops:VOPS,val:{lt:-5,gt:5,xup:0,xdn:0},mk:(s,p)=>({a:s.c.map((v,i)=>i>=p.n?(v/s.c[i-p.n]-1)*100:NaN)})},
 vwap:{name:'Price vs session VWAP',bl:'VWAP',params:[['an','Anchored at (ET)','18:00',['18:00','09:30']]],ops:SOPS,val:{},mk:(s,p)=>{ const o=NaNs(s.n), rth=(p&&p.an==='09:30'); let d=-1,pv=0,vv=0; for(let i=0;i<s.n;i++){ if(rth){ const m=s.mod[i]; if(m<570||m>=1080){ continue; } }
    if(s.day[i]!==d){ d=s.day[i]; pv=0; vv=0; } const w=s.v[i]>0?s.v[i]:1, tp=(s.h[i]+s.l[i]+s.c[i])/3; pv+=tp*w; vv+=w; o[i]=pv/vv; } return {a:s.c,b:o,overlay:true}; }},
 pdhl:{name:"Previous trading day's high / low",bl:"the prior-day level",params:[['side','Level','high',['high','low','mid']],['ext','Plus (x prior-day range)',0],['basis','Prior day measured over','full session',['full session','regular hours']]],ops:SOPS,val:{},
   mk:(s,p)=>{ const lv=NaNs(s.n), side=p.side||'high', ext=(+p.ext)||0, rth=(p.basis==='regular hours'); let cur=s.n?s.day[0]:0, hf=-Infinity, lf=Infinity, hr=-Infinity, lr=Infinity, pH=NaN, pL=NaN;
     for(let i=0;i<s.n;i++){ if(s.day[i]!==cur){ cur=s.day[i]; if(rth){ pH=hr>-Infinity?hr:NaN; pL=lr<Infinity?lr:NaN; } else { pH=hf>-Infinity?hf:NaN; pL=lf<Infinity?lf:NaN; } hf=-Infinity; lf=Infinity; hr=-Infinity; lr=Infinity; }
       if(s.h[i]>hf) hf=s.h[i]; if(s.l[i]<lf) lf=s.l[i]; const m=s.mod[i]; if(m>=570&&m<960){ if(s.h[i]>hr) hr=s.h[i]; if(s.l[i]<lr) lr=s.l[i]; }
       { const R=pH-pL; lv[i]=side==='low'?pL-ext*R:side==='mid'?(pH+pL)/2+ext*R:pH+ext*R; } }
     return {a:s.c,b:lv,overlay:true}; }},
 kelt:{name:'Price vs Keltner channel',bl:'the channel',params:[['n','EMA length',20],['r','ATR length',10],['m','Width (x ATR)',2],['side','Band','upper',['upper','lower']]],ops:SOPS,val:{},mk:(s,p)=>{ const e=emaA(s.c,p.n), at=atrA(s.h,s.l,s.c,p.r), b=NaNs(s.n); for(let i=0;i<s.n;i++) b[i]=p.side==='lower'?e[i]-p.m*at[i]:e[i]+p.m*at[i]; return {a:s.c,b,overlay:true}; }},
 weak:{name:'Weak day (prior session)',params:[['ibs','IBS below',0.2],['rsi','Daily RSI(2) below',10],['drop','Drop bigger than (x ATR)',1],['bb','Below 20-day lower band (1 = yes)',1]],ops:['weak','nweak'],val:{},mk:(s,p)=>{
   const days=[]; let cd=-1; for(let i=0;i<s.n;i++){ if(s.day[i]!==cd){ cd=s.day[i]; days.push({d:cd,i0:i,h:s.h[i],l:s.l[i],c:s.c[i]}); } else { const x=days[days.length-1]; if(s.h[i]>x.h) x.h=s.h[i]; if(s.l[i]<x.l) x.l=s.l[i]; x.c=s.c[i]; } }
   const m=days.length, C=Float64Array.from(days,x=>x.c), Hh=Float64Array.from(days,x=>x.h), Ll=Float64Array.from(days,x=>x.l), rs=rsiA(C,2), at=atrA(Hh,Ll,C,14), bq=sdA(C,20), flag=NaNs(m);
   for(let j=1;j<m;j++){ if(rs[j]!==rs[j]||at[j-1]!==at[j-1]||bq.sd[j]!==bq.sd[j]) continue; const rg=Hh[j]-Ll[j], ibs=rg>0?(C[j]-Ll[j])/rg:0.5;
     const w=(ibs<p.ibs)||(rs[j]<p.rsi)||(+p.bb>0&&C[j]<bq.m[j]-2*bq.sd[j])||((C[j]-C[j-1])<-p.drop*at[j-1]); flag[j]=w?1:0; }
   const a=NaNs(s.n); for(let j=0;j<m-1;j++){ const e=days[j+1].i0, t=(j+2<m)?days[j+2].i0:s.n; if(flag[j]===flag[j]) for(let i=e;i<t;i++) a[i]=flag[j]; } return {a}; }},
 dayopen:{name:'% from session open (6pm ET)',panel:true,params:[],ops:VOPS,val:{lt:-0.2,gt:0.2,xup:0.2,xdn:-0.2},mk:(s)=>{ const o=NaNs(s.n); let d=-1,op=0; for(let i=0;i<s.n;i++){ if(s.day[i]!==d){ d=s.day[i]; op=s.o[i]; } o[i]=(s.c[i]/op-1)*100; } return {a:o}; }},
 tod:{name:'Time of day (ET)',params:[['a','From (HHMM)',930],['b','To (HHMM)',1555]],ops:['inwin','outwin'],val:{},mk:()=>({})},
 support:{name:'Bounce off a support level',params:[['k','Swing width (bars each side)',5],['t','Touches needed',3],['tol','Touches grouped within (pts)',5],['near','Bar low within (pts) above level',10],['look','Look back (bars)',500]],ops:['sup'],val:{},mk:(s,p)=>{
   const n=s.n,k=Math.max(1,+p.k|0),T=+p.t,look=+p.look,tolF=p.tol/s.ref,nearF=p.near/s.ref,flag=new Float64Array(n),lv=NaNs(n),SP=[],SC=[]; let wp=0;
   for(let i=0;i<n;i++){ const j=i-k;
     if(j>=k){ const lj=s.l[j]; let ok=true; for(let q=j-k;q<=j+k;q++){ if(q===j) continue; if(q<j?s.l[q]<lj:s.l[q]<=lj){ ok=false; break; } } if(ok){ SP.push(lj); SC.push(j); } }
     while(wp<SP.length&&SC[wp]<i-look) wp++;
     const lo=s.l[i], cl=s.c[i], tA=tolF*lo, nA=nearF*lo;
     for(let a=wp;a<SP.length;a++){ const pa=SP[a]; if(pa<lo-nA-tA||pa>lo+2*tA) continue; let cnt=0,sum=0; for(let m=wp;m<SP.length;m++){ if(Math.abs(SP[m]-pa)<=tA){ cnt++; sum+=SP[m]; } }
       if(cnt>=T){ const L=sum/cnt; if(L>=lo-tA&&L<=lo+nA&&cl>L){ flag[i]=1; lv[i]=L; break; } } } }
   return {a:flag,lv}; }},
 candle:{name:'Candle',params:[],ops:['redo','grno','redp','grnp','hammer','lldoji','lgreen','v18c'],val:{},mk:(s)=>({atr:atrA(s.h,s.l,s.c,14)})}
};
const OPS={lt:['is below',1],gt:['is above',1],xup:['crosses above',1],xdn:['crosses below',1],gtS:['is above',0],ltS:['is below',0],xupS:['crosses above',0],xdnS:['crosses below',0],
  inwin:['is inside the window',0],weak:['follows a weak session',0],sup:['bounces off a support level',0],hammer:['hammer (long lower wick)',0],lldoji:['long-legged doji',0],lgreen:['bull momentum (long green bar)',0],v18c:['hammer, long-legged doji or bull momentum bar',0],nweak:['does not follow a weak session',0],xupD:['crosses above %D while %D is below',1],outwin:['is outside the window',0],redo:['red bar (close below open)',0],grno:['green bar (close above open)',0],redp:['down bar (close below prior close)',0],grnp:['up bar (close above prior close)',0]};
const ROLES=[['must','Must pass'],['A','Trigger A'],['B','Trigger B'],['C','Trigger C'],['D','Trigger D']];

/* common entries offered in the "Add a common entry" menu */
const COMMON=[
 ['Trend / strength',[['ADX(14) above 20 (trending)',{ind:'adx',op:'gt',v:20,role:'must'}],['+DI crosses above −DI',{ind:'di',op:'xupS',role:'A'}],['+DI is above −DI (uptrend)',{ind:'di',op:'gtS',role:'must'}],['−DI is above +DI (downtrend)',{ind:'di',op:'ltS',role:'must'}]]],
 ['Oversold / overbought',[['RSI(14) below 30 (oversold)',{ind:'rsi',op:'lt',v:30,role:'A'}],['RSI(14) crosses above 30 (leaves oversold)',{ind:'rsi',op:'xup',v:30,role:'A'}],['RSI(14) above 70 (overbought)',{ind:'rsi',op:'gt',v:70,role:'A'}],['RSI(14) crosses below 70 (leaves overbought)',{ind:'rsi',op:'xdn',v:70,role:'A'}],
   ['Stoch RSI K crosses above 0.2',{ind:'stochrsi',op:'xup',v:0.2,role:'A'}],['Stoch RSI K crosses below 0.8',{ind:'stochrsi',op:'xdn',v:0.8,role:'A'}],['Stoch RSI K crosses above D',{ind:'stochrsi',op:'xupS',role:'A'}],
   ['Stochastic %K crosses above 20',{ind:'stoch',op:'xup',v:20,role:'A'}],['Stochastic %K crosses below 80',{ind:'stoch',op:'xdn',v:80,role:'A'}],['Bollinger z-score at or below −1',{ind:'bbz',op:'lt',v:-1,role:'A'}],['Bollinger z-score at or above +1',{ind:'bbz',op:'gt',v:1,role:'A'}]]],
 ['Momentum',[['MACD crosses above signal',{ind:'macd',op:'xupS',role:'A'}],['MACD crosses below signal',{ind:'macd',op:'xdnS',role:'A'}],['MACD histogram above 0',{ind:'macdh',op:'gt',v:0,role:'must'}],['MACD histogram below 0',{ind:'macdh',op:'lt',v:0,role:'must'}],['Rate of change(10) above 0',{ind:'roc',op:'gt',v:0,role:'must'}]]],
 ['Trend filters',[['Price above 200-bar average',{ind:'ma',p:{t:'sma',n:200},op:'gtS',role:'must'}],['Price below 200-bar average',{ind:'ma',p:{t:'sma',n:200},op:'ltS',role:'must'}],['Price above 50-bar average',{ind:'ma',p:{t:'sma',n:50},op:'gtS',role:'must'}],
   ['50-bar crosses above 200-bar average',{ind:'macross',p:{t:'sma',f:50,n:200},op:'xupS',role:'A'}],['50-bar crosses below 200-bar average',{ind:'macross',p:{t:'sma',f:50,n:200},op:'xdnS',role:'A'}],
   ['Price closes back above lower Bollinger band',{ind:'bbband',p:{n:20,k:2,band:'lower'},op:'xupS',role:'A'}],['Price closes back below upper Bollinger band',{ind:'bbband',p:{n:20,k:2,band:'upper'},op:'xdnS',role:'A'}]]],
 ['Breakouts and candles',[['Breaks above the 20-bar high',{ind:'don',p:{n:20,side:'high'},op:'gtS',role:'A'}],['Breaks below the 20-bar low',{ind:'don',p:{n:20,side:'low'},op:'ltS',role:'A'}],['Red bar (close below open)',{ind:'candle',op:'redo',role:'A'}],['Green bar (close above open)',{ind:'candle',op:'grno',role:'A'}],['Down bar (close below prior close)',{ind:'candle',op:'redp',role:'A'}],['Up bar (close above prior close)',{ind:'candle',op:'grnp',role:'A'}]]]

,['Time of day (ET)',[['Regular hours 9:30 to 15:55',{ind:'tod',p:{a:930,b:1555},op:'inwin',role:'must'}],['3pm to 10pm ET (your usual order window)',{ind:'tod',p:{a:1500,b:2200},op:'inwin',role:'must'}],['Morning 9:30 to 11:30',{ind:'tod',p:{a:930,b:1130},op:'inwin',role:'must'}],['Afternoon 13:30 to 15:55',{ind:'tod',p:{a:1330,b:1555},op:'inwin',role:'must'}],['Overnight 18:00 to 09:25',{ind:'tod',p:{a:1800,b:925},op:'inwin',role:'must'}]]],
,['Session levels',[['Price above session VWAP',{ind:'vwap',op:'gtS',role:'must'}],['Price below session VWAP',{ind:'vwap',op:'ltS',role:'must'}],['Price crosses above session VWAP',{ind:'vwap',op:'xupS',role:'A'}],['Price crosses below session VWAP',{ind:'vwap',op:'xdnS',role:'A'}],['Up 0.2% or more from the session open',{ind:'dayopen',op:'gt',v:0.2,role:'must'}],['Down 0.2% or more from the session open',{ind:'dayopen',op:'lt',v:-0.2,role:'must'}],
   ["Price crosses above the previous day's high (breakout trigger)",{ind:'pdhl',p:{side:'high'},op:'xupS',role:'A'}],["Price is above the previous day's high (breakout filter)",{ind:'pdhl',p:{side:'high'},op:'gtS',role:'must'}],
   ["Price crosses below the previous day's low (breakdown trigger)",{ind:'pdhl',p:{side:'low'},op:'xdnS',role:'A'}],["Price is below the previous day's low (breakdown filter)",{ind:'pdhl',p:{side:'low'},op:'ltS',role:'must'}],
   ["Price crosses above the previous day's high plus half its range (strong breakout)",{ind:'pdhl',p:{side:'high',ext:0.5},op:'xupS',role:'A'}],["Price is above the previous day's high plus half its range",{ind:'pdhl',p:{side:'high',ext:0.5},op:'gtS',role:'must'}],
   ["Price crosses below the previous day's low minus half its range (strong breakdown)",{ind:'pdhl',p:{side:'low',ext:0.5},op:'xdnS',role:'A'}],["Price is below the previous day's low minus half its range",{ind:'pdhl',p:{side:'low',ext:0.5},op:'ltS',role:'must'}],
   ["Price is above the previous day's midpoint",{ind:'pdhl',p:{side:'mid'},op:'gtS',role:'must'}],["Price is below the previous day's midpoint",{ind:'pdhl',p:{side:'mid'},op:'ltS',role:'must'}],
   ["Price is above the previous day's regular-hours high",{ind:'pdhl',p:{side:'high',basis:'regular hours'},op:'gtS',role:'must'}],["Price is below the previous day's regular-hours low",{ind:'pdhl',p:{side:'low',basis:'regular hours'},op:'ltS',role:'must'}]]],
 ['Support and candles',[['Bounce off a support level (3+ touches)',{ind:'support',op:'sup',role:'must'}],['Hammer, long-legged doji or bull momentum bar',{ind:'candle',op:'v18c',role:'must'}],['Hammer bar',{ind:'candle',op:'hammer',role:'A'}],['Long-legged doji',{ind:'candle',op:'lldoji',role:'A'}],['Bull momentum bar',{ind:'candle',op:'lgreen',role:'A'}]]]
];
function mkCond(o){ const d=IND[o.ind], p={}; d.params.forEach(([k,,def])=>p[k]=(o.p&&o.p[k]!=null)?o.p[k]:def);
  const op=o.op||d.ops[0]; return {on:true,ind:o.ind,p,op,v:o.v!=null?o.v:(d.val[op]!=null?d.val[op]:0),role:o.role||'must'}; }

/* ================= evaluation ================= */
function runtime(s,c,memo){ const key=c.ind+JSON.stringify(c.p); return memo[key]||(memo[key]=IND[c.ind].mk(s,c.p)); }
function condText(c){ const d=IND[c.ind], o=OPS[c.op]; if(c.ind==='tod') return 'Time (ET) '+o[0]+' '+hhmm(c.p.a)+' to '+hhmm(c.p.b); const ps=d.params.map(([k])=>c.p[k]).join(','); const base=d.name+(ps?'('+ps+')':'');
  if(c.ind==='support') return 'Bounce off a support level (swing lows, at least '+c.p.t+' touches within '+c.p.tol+' pts, low within '+c.p.near+' pts above it, close above it)';
  if(c.ind==='weak') return 'Session before follows rule: '+(c.op==='weak'?'weak':'not weak')+' (IBS<'+c.p.ibs+', RSI(2)<'+c.p.rsi+', drop>'+c.p.drop+' ATR'+(+c.p.bb>0?', below lower band':'')+')';
  if(c.ind==='pdhl'){ const e=+c.p.ext||0, sd=c.p.side==='low'?'low':c.p.side==='mid'?'midpoint':'high', ab=Math.abs(e); const off=ab?(c.p.side==='low'?(e>0?' minus ':' plus '):(e>0?' plus ':' minus '))+ab+' x its range':''; return 'Price '+o[0]+" the previous trading day's "+sd+off+' ('+(c.p.basis==='regular hours'?'regular hours 9:30-16:00 ET':'full session, 6pm to 5pm ET')+')'; }
  if(c.ind==='candle') return o[0].replace(/^./,x=>x.toUpperCase());
  return base+' '+o[0]+' '+(o[1]?fx(+c.v):d.bl||''); }
function evalAt(c,R,s,i){
  if(c.ind==='tod'){ const m=s.mod[i], f=Math.floor(c.p.a/100)*60+c.p.a%100, t=Math.floor(c.p.b/100)*60+c.p.b%100, inn=f<=t?(m>=f&&m<=t):(m>=f||m<=t); return {pass:c.op==='inwin'?inn:!inn,now:hhmm(Math.floor(m/60)*100+m%60)}; }
  if(c.ind==='weak'){ const f=R.a[i]; if(f!==f) return {pass:false,now:'–'}; return {pass:(f===1)===(c.op==='weak'),now:f===1?'weak':'normal'}; }
  if(c.ind==='support'){ const f=R.a[i]; return {pass:f===1,now:f===1?'bounce at '+fx(R.lv[i]):'no bounce'}; }
  if(c.ind==='candle'&&(c.op==='hammer'||c.op==='lldoji'||c.op==='lgreen'||c.op==='v18c')){ const A=R.atr[i]; if(A!==A||i<1) return {pass:false,now:'–'}; const o=s.o[i],h=s.h[i],l=s.l[i],cc=s.c[i],rg=h-l,bd=Math.abs(cc-o),up=h-Math.max(o,cc),lo=Math.min(o,cc)-l,big=rg>=0.5*A, dj=bd<=0.1*rg&&rg>0;
    const ham=big&&bd<=0.35*rg&&lo>=2*bd&&lo>=0.55*rg&&up<=0.15*rg, lld=big&&dj&&up>=0.3*rg&&lo>=0.3*rg, lg=cc>o&&bd>=0.6*rg&&bd>=0.8*A;
    const ok=c.op==='hammer'?ham:c.op==='lldoji'?lld:c.op==='lgreen'?lg:(ham||lld||lg); return {pass:ok,now:ham?'hammer':lld?'long-legged doji':lg?'long green':'none'}; }
  if(c.ind==='candle'){ const p=c.op, ok=i<1?false:p==='redo'?s.c[i]<s.o[i]:p==='grno'?s.c[i]>s.o[i]:p==='redp'?s.c[i]<s.c[i-1]:s.c[i]>s.c[i-1]; return {pass:ok,now:(s.c[i]<s.o[i]?'red':s.c[i]>s.o[i]?'green':'flat')+' ('+pcx((s.c[i]/(p.endsWith('p')?s.c[i-1]:s.o[i])-1)*100)+')'}; }
  const a=R.a[i], pa=i>0?R.a[i-1]:NaN, b=R.b?R.b[i]:NaN, pb=(R.b&&i>0)?R.b[i-1]:NaN, v=+c.v; let ok=false;
  if(a!==a) return {pass:false,now:'–'};
  switch(c.op){ case 'lt': ok=a<v; break; case 'gt': ok=a>v; break; case 'xup': ok=pa<=v&&a>v; break; case 'xdn': ok=pa>=v&&a<v; break;
    case 'gtS': ok=a>b; break; case 'ltS': ok=a<b; break; case 'xupS': ok=pa<=pb&&a>b; break; case 'xdnS': ok=pa>=pb&&a<b; break; case 'xupD': ok=pa<=pb&&a>b&&b<v; break; }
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
  const n=s.n, tr=[], L=side==='long', ref=s.ref, stop=(+cfg.stop||0)/ref, tgt=(+cfg.tgt||0)/ref, hasS=stop>0, hasT=tgt>0, mode=cfg.exit||'time';
  const flat=cfg.flat?parseFlat(cfg.flat):-1, pause=+cfg.pause||0, perday=+cfg.perday||0, inFlat=m=>flat>=0&&m>=flat&&m<1080, xa=cfg.exitAt?parseFlat(cfg.exitAt):-1, sess=m=>(m-1080+1440)%1440, xs=xa>=0?sess(xa):-1; let cntDay=-1, cnt=0;
  const sm5=(mode==='sma5')?smaA(s.c,5):null; let lossDay=-1, lossRun=0, i=1;
  while(i<n-1){ if(!fn(i)){ i++; continue; }
    const nx=cfg.entry!=='close', e=nx?i+1:i;
    if(inFlat(s.mod[i])||inFlat(s.mod[e])){ i++; continue; }
    if(pause>0&&s.day[i]===lossDay&&lossRun>=pause){ i++; continue; }
    if(perday>0){ const dk=s.day[e]; if(dk!==cntDay){ cntDay=dk; cnt=0; } if(cnt>=perday){ i++; continue; } cnt++; }
    const entry=nx?s.o[i+1]:s.c[i]; let days=nx?-1:0, out=null, k, pend=false, pendX=false;
    const dEnt=s.day[e], xSame=xs>=0&&sess(s.mod[e])<xs;   // exit-at-time: same session if the entry came before that time, otherwise the next session
    const sp=L?entry*(1-stop):entry*(1+stop), tp=L?entry*(1+tgt):entry*(1-tgt);
    for(k=i+1;k<n;k++){ days++;
      if(pendX){ out=[s.o[k],'your exit rule']; break; }
      if(pend){ out=[s.o[k],mode==='prevhigh'?(L?'close above prior high':'close below prior low'):(L?'close above 5-bar avg':'close below 5-bar avg')]; break; }
      if(inFlat(s.mod[k])) out=[s.o[k],'flat time'];
      else if(xs>=0&&(s.day[k]===dEnt?(xSame&&sess(s.mod[k])>=xs):(xSame||sess(s.mod[k])>=xs))) out=[s.o[k],'exit time'];
      else if(L){ if(hasS&&s.o[k]<=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.l[k]<=sp) out=[sp,'stop']; else if(hasT&&s.o[k]>=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.h[k]>=tp) out=[tp,'target']; }
      else { if(hasS&&s.o[k]>=sp) out=[s.o[k],'stop (gap)']; else if(hasS&&s.h[k]>=sp) out=[sp,'stop']; else if(hasT&&s.o[k]<=tp) out=[s.o[k],'target (gap)']; else if(hasT&&s.l[k]<=tp) out=[tp,'target']; }
      if(!out){
        if(mode==='std'){ if(days>=cfg.days&&(L?s.c[k]>entry:s.c[k]<entry)) out=[s.c[k],'bar '+cfg.days]; }
        else if(days>=1){ if(days+1>=cfg.days) out=[s.c[k],'max hold '+cfg.days+' bars']; else if(mode==='prevhigh'?(L?s.c[k]>s.h[k-1]:s.c[k]<s.l[k-1]):mode==='sma5'?(L?s.c[k]>sm5[k]:s.c[k]<sm5[k]):false) pend=true; } }
      if(!out&&xfn&&days>=1&&xfn(k)) pendX=true;
      if(out) break; }
    const ex=out?out[0]:s.c[n-1], pct=L?(ex/entry-1)*100:(entry/ex-1)*100, kk=out?k:n-1;
    if(pause>0&&out){ const dk=s.day[kk]; if(dk!==lossDay){ lossDay=dk; lossRun=0; } if(pct<=0) lossRun++; else lossRun=0; }
    tr.push({i,e,k:kk,entry,exit:ex,why:out?out[1]:'open',pct,open:!out}); i=out?k:n; }
  return tr; }
function parseFlat(v){ const m=String(v||'').trim().match(/^(\d{1,2})(?::?(\d{2}))?$/); if(!m) return -1; const h=+m[1], mi=+(m[2]||0); return (h<24&&mi<60)?h*60+mi:-1; }

/* ================= rule builder UI ================= */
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
const HELP='Must pass: all of these have to be true. Trigger A, B, C, D: conditions sharing a letter must all be true together, and any one complete letter is enough. Stop, target and cost are in points at the reference price level and scale with the price (100 points at 30,000 = 33.3 points at 10,000). A signal at a bar close is entered at the next bar open (or that close). Exit rules are checked at each close and exit at the next open. Legs run side by side up to the max-open cap. The short side is untested mirror logic.';
/* saved presets: a named copy of one side's conditions and settings (stored in this app's local storage) */
let PRES=LS.get('dt.presets',[]); if(!Array.isArray(PRES)) PRES=[];
const savePres=()=>LS.set('dt.presets',PRES);
const OB=(conds,o)=>Object.assign({conds,stop:0,tgt:0,size:100,days:12,entry:'nextopen',exit:'time',flat:'',exitAt:'',pause:0,perday:0},o||{});
const WK=(r,d)=>mkCond({ind:'weak',p:{ibs:0.2,rsi:r,drop:d,bb:1},op:'weak',role:'must'});
const TW=(a,b)=>mkCond({ind:'tod',p:{a,b},op:'inwin',role:'must'});
const SAB=(thr)=>OB([mkCond({ind:'bbz',p:{n:960},op:'gt',v:thr,role:'must'}),mkCond({ind:'ma',p:{t:'ema',n:28800},op:'gtS',role:'must'})],{stop:122,days:99999,flat:'02:00',exits:[mkCond({ind:'bbz',p:{n:960},op:'lt',v:0,role:'A'})]});
const SABL=()=>{ const l1=SAB(1.5); l1.more=[1.75,2,2.25,2.5,2.75].map(SAB); l1.cap=6; return l1; };
/* [name, side, builder, {mkt,tf,yrs,cost}, note, group] */
 const OBS=[
 ['NQ V18 · support bounce with costs (vault PF 1.31)','long',()=>OB([TW(1500,2155),mkCond({ind:'support',op:'sup',role:'must'}),mkCond({ind:'candle',op:'v18c',role:'must'}),mkCond({ind:'adx',p:{n:14},op:'lt',v:23,role:'must'}),mkCond({ind:'dayopen',op:'gt',v:0.2,role:'must'})],{stop:36,tgt:93.6,days:360,pause:4}),{mkt:'NQ',tf:'5',yrs:'0',cost:2.75,ref:13000},
  'NQ V18 from your notes: 5m support bounce (swing-low level touched 3+ times within 5 points, bar low within 10 points above it, close above it), hammer / long-legged doji / bull momentum bar, ADX(14) below 23, at least 0.2% above the session open, entries 15:00-22:00 ET, stop 36 and target 93.6 points, 30 hour max hold, one position at a time, pause after 4 losses in a day. Points are quoted at a reference level of 13,000 (about the middle of the 2019-2024 test), so they scale with price. Vault result (2019-2024, after costs): 209 trades, PF 1.31, Sharpe 0.79, max drawdown $11.3k. The vault note says V18 was rebuilt from notes and the original support-level script is not saved, so the support definition here is reconstructed and results can differ. On the vault\'s own 2019-2024 window this rebuild gives 143 trades and PF 1.23 (vault: 209 trades, PF 1.31), so it is close but not identical. Over all 16 years it is about breakeven (PF 1.00, 378 trades) and 2022, 2023, 2025 and 2026 were weak, so treat the vault result as a 5-year sample, not a proven edge.','n'],
 ['NQ V17 · support bounce, one position, no costs (vault corrected)','long',()=>OB([TW(1500,2155),mkCond({ind:'support',op:'sup',role:'must'}),mkCond({ind:'candle',op:'v18c',role:'must'}),mkCond({ind:'adx',p:{n:14},op:'lt',v:23,role:'must'}),mkCond({ind:'dayopen',op:'gt',v:0.2,role:'must'})],{stop:36,tgt:93.6,days:99999,pause:4}),{mkt:'NQ',tf:'5',yrs:'0',cost:0,ref:13000},
  'NQ V17 from your notes, the corrected one-position version: the same rules as V18 (5m support bounce, hammer / long-legged doji / bull momentum bar, ADX(14) below 23, at least 0.2% above the session open, entries 15:00-22:00 ET, stop 36 and target 93.6 points, pause after 4 losses in a day) but with no trading costs and no 30 hour time limit. Vault result (Aug 2019 to Aug 2024, excluding 2022): 626 trades, 34.8% win rate, +$114k, max drawdown $11.5k (profit factor not recorded). The original V17 numbers in your notes were inflated by look-ahead and overlapping trades. Cost is set to 0 to match; V18 is the same strategy with costs and is the number to trust. Points are quoted at a reference level of 13,000 so they scale with price.','n'],
 ['ES ENR1 · evening weak-day RSI(2) rebound (vault PF 1.71)','long',()=>OB([WK(10,1),mkCond({ind:'rsi',p:{n:2},op:'lt',v:10,role:'must'}),TW(1800,2130)],{stop:47,days:24,perday:1}),{mkt:'ES',tf:'15',yrs:'0',cost:0.75},
  'ES ENR1 from your notes: after a weak day, 15m RSI(2) below 10 between 18:00 and 21:30 ET, stop about half a daily ATR, out after 6 hours, one trade a day. Vault result (ES 2011-2026, after costs): 637 trades, PF 1.71, Sharpe 0.98, but its development t-stat was only 1.99 and 2020, 2025 and 2026 made most of the profit. The stop here is 47 points at the reference level instead of 0.5 x daily ATR, so expect different numbers.','n'],
 ['ES ONR1 · weak-day overnight reversion (vault PF 1.28)','long',()=>OB([WK(10,1),mkCond({ind:'stoch',p:{n:14,k:3,d:3},op:'xupD',v:20,role:'must'}),TW(1900,155)],{stop:47,tgt:47,days:99999,flat:'09:25',perday:1}),{mkt:'ES',tf:'5',yrs:'0',cost:0.75},
  'ES ONR1 from your notes: after a weak day, 5m stochastic crosses up below 20 between 19:00 and 02:00 ET, stop and target about half a daily ATR, flat at 09:25 ET, one trade a day. Vault result (ES 2011-2026, after costs): 862 trades, PF 1.28, Sharpe 0.64; untouched test PF 1.39. It missed the vault gate in the 2020-2023 validation (PF 1.17). Stop and target are fixed at 47 points at the reference level instead of 0.5 x daily ATR, so expect different numbers.','n'],
 ['ES ONR1.1 · wider weak-day setup (vault PF 1.31)','long',()=>OB([WK(20,1.5),mkCond({ind:'stoch',p:{n:14,k:3,d:3},op:'xupD',v:20,role:'must'}),TW(1900,155)],{stop:47,tgt:47,days:99999,flat:'09:25',perday:1}),{mkt:'ES',tf:'5',yrs:'0',cost:0.75},
  'ES ONR1.1 from your notes: ONR1 with a wider weak-day setup (RSI(2) below 20, drop over 1.5 ATR). Vault result: 1,006 trades, PF 1.31, Sharpe 0.74, test PF 1.41. Weaker in 2010-2019 (PF 1.17, 11 of 16 years positive) and your notes treat it as a branch to paper trade next to ONR1, not a replacement.','n'],
 ['NQ VK1 long · VWAP + Keltner opening breakout (vault PF 1.50 unseen)','long',()=>OB([TW(930,955),mkCond({ind:'vwap',p:{an:'09:30'},op:'gtS',role:'must'}),mkCond({ind:'kelt',p:{n:20,r:10,m:2,side:'upper'},op:'gtS',role:'must'})],{stop:113,days:8,flat:'16:00',perday:1}),{mkt:'NQ',tf:'30',yrs:'0',cost:1.5},
  'NQ VK1 from your notes, long side: the first RTH 30m bar closes above its VWAP and above the Keltner upper band (EMA20 + 2 x ATR10). Stop about 2 x ATR(14), out after 8 bars or at 16:00 ET. Vault result: unseen 2018-2026 PF 1.50 (tuned 2010-2018 PF 1.22), but about 75% of profit came from 2021-2026 and it was flat for years before. The stop is 113 points at the reference level instead of 2 x ATR(14).','n'],
 ['NQ VK1 short · VWAP + Keltner opening breakout','short',()=>OB([TW(930,955),mkCond({ind:'vwap',p:{an:'09:30'},op:'ltS',role:'must'}),mkCond({ind:'kelt',p:{n:20,r:10,m:2,side:'lower'},op:'ltS',role:'must'})],{stop:113,days:8,flat:'16:00',perday:1}),{mkt:'NQ',tf:'30',yrs:'0',cost:1.5},
  'NQ VK1 short side, the mirror of the long preset. Your notes report VK1 as one long-and-short strategy (shorts were also positive per trade), so run both sides to compare with the vault numbers.','n'],
 ['NQ SAB1 long · session z-score breakout pyramid (vault PF 1.39 long, unseen)','long',SABL,{mkt:'NQ',tf:'1',yrs:'5',cost:1},
  'NQ SAB1 from your notes, long side only (the short side was weak, PF 1.07): six legs enter as the 960-minute z-score reaches 1.5 up to 2.75 while price is above its 20-day EMA, exit when z falls below 0, flat at 02:00 ET, stop about 1.5 x stdev. Vault result unseen 2018-2026: long PF 1.39, whole strategy PF 1.22, Sharpe 1.03, max drawdown -$214k on 1 NQ per leg. Differences here: each leg has its own 122-point stop instead of one stop from the average entry, no 15-bar gap between legs and no cooldown after a stop-out. Defaults to the last 5 years for speed.','n'],
 ['Example: SMA cross 20 over 50 (not from your notes)','long',()=>OB([mkCond({ind:'macross',p:{t:'sma',f:20,n:50},op:'gtS',role:'must'})],{exit:'std',days:9999}),null,'','e'],
 ['Example: RSI(14) below 30, exit above 55 (not from your notes)','long',()=>OB([mkCond({ind:'rsi',op:'lt',v:30,role:'A'})],{days:60,exits:[mkCond({ind:'rsi',op:'gt',v:55,role:'A'})]}),null,'','e'],
 ['Example: Donchian 20-bar breakout, exit on 10-bar low (not from your notes)','long',()=>OB([mkCond({ind:'don',p:{n:20,side:'high'},op:'gtS',role:'A'})],{days:200,exits:[mkCond({ind:'don',p:{n:10,side:'low'},op:'ltS',role:'A'})]}),null,'','e']];
function presOptions(sel){ const og=(g,l)=>'<optgroup label="'+l+'">'+OBS.map((q,i)=>q[5]===g?`<option value="o${i}" ${('o'+i)===String(sel)?'selected':''}>${esc(q[0])}</option>`:'').join('')+'</optgroup>'; return '<option value="">Load a saved preset…</option>'+og('n','From your Obsidian notes (day trading)')+og('e','Generic examples')+'<optgroup label="Your saved presets">'+PRES.map((q,i)=>`<option value="${i}" ${String(i)===String(sel)?'selected':''}>${esc(q.name)} (${q.side})</option>`).join('')+'</optgroup>'; }
function refreshPres(sel){ UIS.forEach(u=>{ const el=$(u.p+'PLoad'); if(el){ const keep=sel!=null?sel:el.value; el.innerHTML=presOptions(keep); } }); }
function presMsg(t){ UIS.forEach(u=>{ const el=$(u.p+'PMsg'); if(el) el.textContent=t||''; }); }
function savePreset(name){ name=String(name||'').trim().slice(0,40); if(!name){ presMsg('Type a name first.'); return; }
  const cfg=JSON.parse(JSON.stringify(S.cfg[S.side])), item={name,side:S.side,cfg}, i=PRES.findIndex(q=>q.name.toLowerCase()===name.toLowerCase()&&q.side===S.side);
  if(i>=0) PRES[i]=item; else PRES.push(item); savePres(); const idx=PRES.indexOf(item); refreshPres(idx); presMsg((i>=0?'Updated "':'Saved "')+name+'" ('+S.side+').'); }
function loadPreset(i){ let q; if(String(i)[0]==='o'){ const o=OBS[+String(i).slice(1)]; if(!o) return; q={name:o[0],side:o[1],cfg:o[2](),env:o[3],note:o[4]}; } else q=PRES[+i]; if(!q) return; const cfg=JSON.parse(JSON.stringify(q.cfg));
  cfg.conds=(cfg.conds||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; }); cfg.exits=(cfg.exits||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; });
  const clean=l=>(l||[]).filter(c=>IND[c.ind]&&OPS[c.op]).map(c=>{ const n=mkCond(c); n.on=c.on!==false; return n; }); cfg.more=(cfg.more||[]).map(l=>Object.assign({},l,{conds:clean(l.conds),exits:clean(l.exits)}));
  S.side=q.side==='short'?'short':'long'; LS.set('dt.side',S.side); S.cfg[S.side]=cfg; S.leg=0; renderAll(); if(q.env){ S.mkt=q.env.mkt; S.tf=q.env.tf; S.yrs=q.env.yrs; S.cost=q.env.cost; S.ref=q.env.ref||null; LS.set('dt.ref',S.ref); LS.set('dt.mkt',S.mkt); LS.set('dt.tf',S.tf); LS.set('dt.yrs',S.yrs); LS.set('dt.cost',S.cost); if($('dtMkt')){ $('dtMkt').value=S.mkt; $('dtTf').value=S.tf; $('dtYrs').value=S.yrs; $('dtCost').value=S.cost; $('dtRef').value=S.ref||''; } }
  refreshPres(i); presMsg(q.note?'Loaded "'+q.name+'". Market, bar size, history and cost were set to match. '+q.note:'Loaded "'+q.name+'".'); recompute(); }
function deletePreset(i){ if(String(i)[0]==='o'){ presMsg('That one is built in; only your own saved presets can be deleted.'); return; } const q=PRES[+i]; if(!q){ presMsg('Pick a preset to delete.'); return; } PRES.splice(+i,1); savePres(); refreshPres(''); presMsg('Deleted "'+q.name+'".'); }
const builderHtml=p=>`<div class="enrb"><div class="enseg" id="${p}Side"><button type="button" data-s="long">LONG</button><button type="button" data-s="short">SHORT</button></div>
  <select id="${p}Add"></select><button type="button" id="${p}Custom">+ Custom condition</button><button type="button" id="${p}Clear">Clear</button></div>
  <div class="enpre"><input id="${p}PName" placeholder="preset name" maxlength="40"><button type="button" id="${p}PSave" title="Saves the current side's conditions and settings">Save preset</button>
    <select id="${p}PLoad"></select><button type="button" id="${p}PDel">Delete</button><span class="gy" id="${p}PMsg"></span></div>
  <div class="enrb" id="${p}Legs"></div>
  <div id="${p}Conds"></div>
  <div class="enrb" style="margin-top:8px"><b style="color:#ffd400">EXIT RULES</b> <select id="${p}XAdd"></select><button type="button" id="${p}XCustom">+ Custom exit condition</button><button type="button" id="${p}XClear">Clear exits</button> <span class="gy">Close the trade when these are true at a close (sells or covers at the next open). Same Must pass / Trigger logic. Your stop, target and exit rule below still apply.</span></div>
  <div id="${p}XConds"></div>
  <div class="enset"><label>Stop (pts) <input id="${p}Stop" type="number" step="1" min="0"></label><label>Target (pts) <input id="${p}Tgt" type="number" step="1" min="0"></label><label>Size % <input id="${p}Size" type="number" step="1"></label><label>Max hold (bars) <input id="${p}Days" type="number" step="1"></label>
    <label>Entry <select id="${p}Entry"><option value="nextopen">next bar open</option><option value="close">signal bar close</option></select></label>
    <label>Exit rule <select id="${p}Exit"><option value="time">stop / target / exit rules, or max hold</option><option value="std">stop / target, or bar N if in profit</option><option value="prevhigh">first close beyond prior bar high (long) or low (short)</option><option value="sma5">first close beyond the 5-bar average</option></select></label>
    <label>Flat by (ET) <input id="${p}Flat" placeholder="15:55" style="width:64px"></label><label>Exit at time (ET) <input id="${p}ExitAt" placeholder="21:30" style="width:64px" title="Closes any open trade at the first bar at or after this time (24-hour ET). If you enter after that time, it closes at that time the next session. Works for evening times too, and does not block new entries."></label><label>Pause day after N losses in a row <input id="${p}Pause" type="number" step="1" min="0" style="width:50px"></label><label>Max trades per day <input id="${p}Perday" type="number" step="1" min="0" style="width:50px" title="0 = no limit"></label></div>
  <div class="enrule" id="${p}Scale"></div>
  <div class="enrule">${HELP}</div>`;
const UIS=[];   // mounted builders: {p,onChange}
function renderLegs(p){ const el=$(p+'Legs'); if(!el) return; const legs=legsOf(S.side), cap=+S.cfg[S.side].cap||3; if(S.leg>=legs.length) S.leg=0;
  el.innerHTML='<b style="color:#ffd400">LEGS</b> '+legs.map((_,k)=>`<button type="button" data-l="${k}" class="${k===S.leg?'on':''}">Leg ${k+1}</button>`).join('')+'<button type="button" data-l="add" title="Adds a second, independent entry and exit set that trades alongside this one">+ Add leg</button>'+(legs.length>1?`<button type="button" data-l="del">Remove this leg</button> <label class="gy">Max open at once <input id="${p}Cap" type="number" min="1" step="1" value="${cap}" style="width:50px"></label>`:'<span class="gy"> Each leg has its own entry rules, exit rules and settings. Legs trade together, one position per leg, up to a cap you set.</span>'); }
function renderConds(p){ renderLegs(p); const cfg=C(); if(!$(p+'Conds')) return; $(p+'Conds').innerHTML=cfg.conds.map(condRow).join('')||'<div class="gy" style="padding:8px">No conditions yet. Add a common entry above, or load a starter strategy.</div>';
  if(!cfg.exits) cfg.exits=[]; if($(p+'XConds')) $(p+'XConds').innerHTML=cfg.exits.map(condRow).join('')||'<div class="gy" style="padding:6px 8px">No exit rules. Add one above, for example RSI crosses above 70, or price crosses below the 20-bar average.</div>';
  $(p+'Stop').value=cfg.stop; $(p+'Tgt').value=cfg.tgt; $(p+'Size').value=cfg.size; $(p+'Days').value=cfg.days; $(p+'Entry').value=cfg.entry; $(p+'Exit').value=cfg.exit||'time'; $(p+'Flat').value=cfg.flat||''; $(p+'ExitAt').value=cfg.exitAt||''; $(p+'Pause').value=cfg.pause||0; $(p+'Perday').value=cfg.perday||0; scaleNote(p);
  document.querySelectorAll('#'+p+'Side button').forEach(b=>b.classList.toggle('on',b.dataset.s===S.side)); }
const renderAll=()=>UIS.forEach(u=>renderConds(u.p));
function recompute(){ saveCfg(); UIS.forEach(u=>scaleNote(u.p)); }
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
    if(l==='add'){ c.more=c.more||[]; c.more.push({conds:[],exits:[],stop:c.stop,tgt:c.tgt,size:c.size,days:c.days,entry:c.entry,exit:c.exit||'time',flat:c.flat||'',exitAt:c.exitAt||'',pause:c.pause||0,perday:c.perday||0}); if(!c.cap) c.cap=3; S.leg=c.more.length; }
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
  $(p+'Clear').onclick=()=>{ C().conds=[]; renderAll(); recompute(); };
  document.querySelectorAll('#'+p+'Side button').forEach(b=>b.onclick=()=>{ S.side=b.dataset.s; S.leg=0; LS.set('dt.side',S.side); renderAll(); });
  [['Stop','stop'],['Tgt','tgt'],['Size','size'],['Days','days'],['Pause','pause'],['Perday','perday']].forEach(([id,k])=>{ const el=$(p+id); el.addEventListener('input',e=>{ const v=+e.target.value, z=(k==='stop'||k==='tgt'||k==='pause'||k==='perday'); if(e.target.value!==''&&(v>0||(z&&v===0))){ C()[k]=v; later(); } }); el.addEventListener('keydown',e=>e.stopPropagation()); });
  $(p+'ExitAt').addEventListener('input',e=>{ C().exitAt=e.target.value.trim(); later(); }); $(p+'ExitAt').addEventListener('keydown',e=>e.stopPropagation()); $(p+'Flat').addEventListener('input',e=>{ C().flat=e.target.value.trim(); later(); }); $(p+'Flat').addEventListener('keydown',e=>e.stopPropagation());
  $(p+'Entry').onchange=e=>{ C().entry=e.target.value; recompute(); };
  $(p+'Exit').onchange=e=>{ C().exit=e.target.value; recompute(); };
  $(p+'PName').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') savePreset($(p+'PName').value); });
  $(p+'PSave').onclick=()=>savePreset($(p+'PName').value);
  $(p+'PLoad').onchange=e=>{ if(e.target.value!=='') loadPreset(e.target.value); };
  $(p+'PDel').onclick=()=>deletePreset($(p+'PLoad').value);
  refreshPres(''); renderConds(p);
}
/* ================= state ================= */
function defCfg(){ return {conds:[],exits:[],stop:0,tgt:0,size:100,days:12,entry:'nextopen',exit:'time',flat:'',exitAt:'',pause:0,perday:0}; }
function loadCfg(){ const c=LS.get('dt.cfg1',null); if(c&&c.long&&c.short) return c; return {long:defCfg(),short:defCfg()}; }
const S={cfg:loadCfg(),side:LS.get('dt.side','long'),leg:0,mkt:LS.get('dt.mkt','NQ'),tf:LS.get('dt.tf','5'),yrs:LS.get('dt.yrs','3'),cost:LS.get('dt.cost',null),costMode:LS.get('dt.costMode','fixed'),ref:LS.get('dt.ref',null)};
const COSTDEF={NQ:1,ES:0.75,YM:3};   // about one tick of slippage each way plus commission, in points
if(S.cost==null) S.cost=COSTDEF[S.mkt]||1;
const saveCfg=()=>LS.set('dt.cfg1',S.cfg);
const legsOf=side=>{ const c=S.cfg[side]; return [c,...(c.more||[])]; };
const legCfg=(side,k)=>legsOf(side)[k]||S.cfg[side];
const C=()=>legCfg(S.side,S.leg);
const DEFREF={NQ:30000,ES:7500,YM:50000};
const DATA={};   // market -> {n,t,o,h,l,c,v,last}
const refNow=()=>(+S.ref>0)?+S.ref:((DATA[S.mkt]&&DATA[S.mkt].last)||DEFREF[S.mkt]||20000);
function scaleNote(p){ const el=$(p+'Scale'); if(!el) return; const cfg=C(), r=refNow(), pr=DATA[S.mkt]?DATA[S.mkt].last:r;
  const f=v=>{ const x=+v||0; if(!x) return 'none'; return x+' pts = '+(x/r*100).toFixed(3)+'% ('+(x*pr/r).toFixed(1)+' pts at '+Math.round(pr).toLocaleString()+', '+(x*10000/r).toFixed(1)+' pts at 10,000)'; };
  el.innerHTML='Points are quoted at a reference level of <b>'+Math.round(r).toLocaleString()+'</b> and scale with price. Stop: '+f(cfg.stop)+'. Target: '+f(cfg.tgt)+'.'; }
/* ================= time helpers ================= */
const DSTc={}; let _y=-1,_a=0,_b=0,_ya=0,_yb=0;
function dstRange(y){ if(DSTc[y]) return DSTc[y]; const nth=(m,n)=>{ const d=new Date(Date.UTC(y,m,1)); const first=(7-d.getUTCDay())%7; return 1+first+7*(n-1); };
  return DSTc[y]=[Date.UTC(y,2,nth(2,2),7)/1000,Date.UTC(y,10,nth(10,1),6)/1000]; }
function etOff(t){ if(t<_ya||t>=_yb){ const y=new Date(t*1000).getUTCFullYear(); const r=dstRange(y); _y=y; _a=r[0]; _b=r[1]; _ya=Date.UTC(y,0,1)/1000; _yb=Date.UTC(y+1,0,1)/1000; } return (t>=_a&&t<_b)?-14400:-18000; }
const etStr=t=>new Date((t+etOff(t))*1000).toISOString().slice(0,16).replace('T',' ');
/* ================= data ================= */
function decodeDTB(buf){ const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  if(String.fromCharCode(buf[0],buf[1],buf[2],buf[3])!=='DTB1') throw new Error('not a DT data file');
  const n=dv.getUint32(4,true), m=dv.getUint32(8,true), tick=dv.getFloat64(12,true), t0=dv.getUint32(20,true), segS=[], segF=[];
  for(let j=0;j<m;j++){ segS.push(dv.getUint32(24+j*12,true)); segF.push(dv.getFloat64(28+j*12,true)); }
  let p=24+m*12; const T=new Float64Array(n),O=new Float64Array(n),H=new Float64Array(n),L=new Float64Array(n),Cc=new Float64Array(n),V=new Float64Array(n);
  const rd=()=>{ let b=buf[p++], x=b&127, mul=128; while(b&128){ b=buf[p++]; x+=(b&127)*mul; mul*=128; } return x; };
  let pt=t0, pc=0, seg=0, f=segF[0]*tick;
  for(let i=0;i<n;i++){ const dm=rd(); const t=i===0?t0:pt+dm*60; pt=t; const zz=rd(), od=(zz%2===1)?-(zz+1)/2:zz/2, o=pc+od, hh=rd(), ll=rd(), cc=rd(), v=rd(); const h=o+hh, l=o-ll, c=l+cc; pc=c;
    while(seg+1<m&&i>=segS[seg+1]){ seg++; f=segF[seg]*tick; }
    T[i]=t; O[i]=o*f; H[i]=h*f; L[i]=l*f; Cc[i]=c*f; V[i]=v; }
  return {n,t:T,o:O,h:H,l:L,c:Cc,v:V,last:Cc[n-1],segS,segF}; }
async function loadMkt(sym,say){
  if(DATA[sym]) return DATA[sym];
  say('Loading '+sym+' 1-minute history from the data helper …');
  let r; try{ r=await fetch(HELPER+'/dt/'+sym+'.dtb.gz'); }catch(e){ throw new Error('The data helper is not running. Restart the updater (restart_auto_update.bat) so it can serve your intraday files.'); }
  if(!r.ok) throw new Error(r.status===404?'The data helper that is running right now does not serve the intraday files yet (it started before they were added). Run restart_auto_update.bat in your stock stuff folder, wait a few seconds, then click Run again.':'The data helper returned '+r.status+'. Restart the updater.');
  say('Unpacking '+sym+' …'); const ab=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const t0=performance.now(); const D=decodeDTB(new Uint8Array(ab)); DATA[sym]=D; return D; }
function lowerBound(a,v){ let lo=0,hi=a.length; while(lo<hi){ const m=(lo+hi)>>1; if(a[m]<v) lo=m+1; else hi=m; } return lo; }
function makeSeries(M,tf,yrs){
  const lastT=M.t[M.n-1], t0=(+yrs>0)?lastT-Math.round(+yrs*365.25*86400):0, i0=lowerBound(M.t,t0), cap=M.n-i0, P=tf*60;
  const T=new Float64Array(cap),O=new Float64Array(cap),H=new Float64Array(cap),L=new Float64Array(cap),Cc=new Float64Array(cap),V=new Float64Array(cap),AF=new Float64Array(cap); let n=0, cur=-1;
  const sS=M.segS||[0], sF=M.segF||[1], nS=sS.length; let sg=0; while(sg+1<nS&&i0>=sS[sg+1]) sg++;
  for(let i=i0;i<M.n;i++){ const g=tf===1?M.t[i]:Math.floor(M.t[i]/P)*P; while(sg+1<nS&&i>=sS[sg+1]) sg++;
    if(g!==cur){ cur=g; T[n]=g; AF[n]=sF[sg]||1; O[n]=M.o[i]; H[n]=M.h[i]; L[n]=M.l[i]; Cc[n]=M.c[i]; V[n]=M.v[i]; n++; }
    else { const x=n-1; if(M.h[i]>H[x]) H[x]=M.h[i]; if(M.l[i]<L[x]) L[x]=M.l[i]; Cc[x]=M.c[i]; V[x]+=M.v[i]; } }
  const mod=new Uint16Array(n), day=new Int32Array(n);
  for(let i=0;i<n;i++){ const t=T[i], loc=t+etOff(t); mod[i]=Math.floor((loc%86400)/60); day[i]=Math.floor((loc+21600)/86400); }
  return {n,t:T.subarray(0,n),o:O.subarray(0,n),h:H.subarray(0,n),l:L.subarray(0,n),c:Cc.subarray(0,n),v:V.subarray(0,n),af:AF.subarray(0,n),mod,day,tf}; }
/* ================= backtest ================= */
function btPF(tr){ const gw=tr.filter(x=>x>0).reduce((a,x)=>a+x,0), gl=-tr.filter(x=>x<=0).reduce((a,x)=>a+x,0); return gl>0?gw/gl:(gw>0?Infinity:null); }
const pfT=v=>v==null?'–':(v===Infinity?'∞':v.toFixed(2));
/* Cost per side as a fraction of price. 'fixed' (default): the points you enter are real points at the time of the trade,
   because tick size and commissions never shrank when the index was lower (1 pt was 0.05% of NQ in 2010, 0.003% now).
   'scaled': the old behaviour, where cost shrinks with the index level like the stop and target do. */
function feeAt(s,t){ const c=+S.cost||0; if(S.costMode==='scaled') return c/s.ref/2; const real=t.entry/((s.af&&s.af[t.e])||1); return real>0?c/real/2:0; }
function simulate(s){
  const side=S.side, L=side==='long', n=s.n, memo={};
  const legs=legsOf(side).map(cfg=>{ const sg=signalFn(s,cfg,memo); return {cfg,sg,tr:history(s,side,cfg,sg.fn,exitFn(s,cfg,memo))}; });
  const multi=legs.length>1, cap=multi?Math.max(1,Math.round(+S.cfg[side].cap||3)):Infinity;
  const all=[]; legs.forEach((g,li)=>g.tr.forEach(t=>all.push({t,li,cfg:g.cfg}))); all.sort((a,b)=>a.t.e-b.t.e||a.li-b.li);
  const acc=[]; let openK=[]; for(const x of all){ openK=openK.filter(k=>k>x.t.e); if(openK.length<cap){ acc.push(x); openK.push(x.t.k); } }
  const byE=new Map(); acc.forEach(x=>{ if(!byE.has(x.t.e)) byE.set(x.t.e,[]); byE.get(x.t.e).push(x); });
  const E=new Float64Array(n).fill(1); let live=[], inPos=0, peak=1, mdd=0;
  for(let x=1;x<n;x++){ const prev=E[x-1]; let d=0; const ent=byE.get(x);
    if(ent) for(const a of ent){ a.ent=prev; a.sz=a.cfg.size/100; a.pm=0; a.fee=feeAt(s,a.t); live.push(a); d-=a.sz*a.ent*a.fee; }
    if(live.length) inPos++;
    if(live.length) live=live.filter(a=>{ const t=a.t, exitBar=(x===t.k&&!t.open), px=exitBar?t.exit:s.c[x], mv=L?px/t.entry-1:t.entry/px-1; d+=a.sz*a.ent*(mv-a.pm); a.pm=mv; if(exitBar) d-=a.sz*a.ent*a.fee; return x<t.k; });
    const v=prev+d; E[x]=v; if(v>peak) peak=v; const dd=v/peak-1; if(dd<mdd) mdd=dd; }
  return {legs,multi,cap,acc,E,inPos,mdd}; }
function curveStats(E,s){ const n=E.length; const dayEnd=[]; for(let x=0;x<n;x++){ if(x===n-1||s.day[x+1]!==s.day[x]) dayEnd.push(E[x]); }
  const r=[]; for(let i=1;i<dayEnd.length;i++) r.push(dayEnd[i]/dayEnd[i-1]-1); const m=r.reduce((a,b)=>a+b,0)/(r.length||1), sd=Math.sqrt(r.reduce((a,b)=>a+(b-m)*(b-m),0)/(r.length||1));
  const yrs=(s.t[n-1]-s.t[0])/(365.25*86400), last=E[n-1]; return {ret:(last-1)*100,cagr:(last>0&&yrs>0.05)?(Math.pow(last,1/yrs)-1)*100:null,sharpe:sd?m/sd*Math.sqrt(252):0}; }
function diagFor(g,li,s,multi){ const sg=g.sg, n=s.n, pre=multi?'Leg '+(li+1)+': ':''; if(!sg.act.length) return pre+'No entry conditions are switched on, so nothing can trigger.';
  const cnt=c=>{ let k=0; for(let i=1;i<n;i++) if(evalAt(c,sg.R.get(c),s,i).pass) k++; return k; };
  let allm=0, any=0; for(let i=1;i<n;i++){ let m=true; for(const c of sg.must) if(!evalAt(c,sg.R.get(c),s,i).pass){ m=false; break; } if(m){ allm++; if(sg.fn(i)) any++; } }
  return pre+'Bars each condition passed: '+sg.act.map(c=>condText(c)+' ['+(c.role==='must'?'must':'trigger '+c.role)+'] = '+cnt(c)).join('; ')+'. Bars where all must-pass conditions held: '+allm+'. Bars where the full rule fired: '+any+'. '+(allm===0?'A must-pass condition never holds here, so loosen it.':'The triggers never completed on the same bar, so loosen them or give them different letters (A, B…) so any one is enough.'); }
let running=false;
function say(m,err){ const e=$('dtStat'); if(e){ e.textContent=m||''; e.className='enstat'+(err?' err':''); } }
async function runBT(){
  if(running) return; running=true; $('dtRun').disabled=true;
  try{
    const M=await loadMkt(S.mkt,say); scaleNoteAll();
    say('Building '+TFS[S.tf]+' bars …'); await new Promise(r=>setTimeout(r,20));
    const s=makeSeries(M,+S.tf,S.yrs); s.ref=refNow();
    if(s.n<200){ say('Not enough bars in that range.',true); return; }
    say('Running the rules on '+s.n.toLocaleString()+' bars …'); await new Promise(r=>setTimeout(r,20));
    const t0=performance.now(), sim=simulate(s), {legs,multi,cap,acc,E}=sim, n=s.n, L=S.side==='long';
    const trades=acc.map(x=>({e:x.t.e,k:x.t.k,ret:x.t.pct-2*(x.fee!=null?x.fee:feeAt(s,x.t))*100,open:x.t.open,why:x.t.why,leg:x.li+1,held:(x.t.k-x.t.e+1)}));
    const H=new Float64Array(n); for(let i=0;i<n;i++) H[i]=s.c[i]/s.c[0];
    const cs=curveStats(E,s), bs=curveStats(H,s); let hpeak=1, hmdd=0; for(let i=0;i<n;i++){ if(H[i]>hpeak) hpeak=H[i]; const d=H[i]/hpeak-1; if(d<hmdd) hmdd=d; }
    const rets=trades.map(t=>t.ret), wins=rets.filter(x=>x>0).length, avg=rets.length?rets.reduce((a,b)=>a+b,0)/rets.length:null, ref=s.ref, pv=MKT[S.mkt].pv;
    const pts=rets.map(r=>r/100*ref), netPts=pts.reduce((a,b)=>a+b,0), avgHold=trades.length?trades.reduce((a,t)=>a+t.held,0)/trades.length*(+S.tf):null;
    const fm=m=>m==null?'–':(m<90?m.toFixed(0)+' min':m<2880?(m/60).toFixed(1)+' h':(m/1440).toFixed(1)+' d');
    const g0=legs[0].cfg, nc=legs.reduce((a,g)=>a+g.sg.act.length,0);
    const label=(L?'Long':'Short')+' · '+(multi?legs.length+' legs, max '+cap+' open, ':'')+nc+' entry condition'+(nc===1?'':'s')+(multi?'':' · '+g0.size+'% size, stop '+(g0.stop||'none')+(g0.stop?' pts':'')+', target '+(g0.tgt||'none')+(g0.tgt?' pts':''));
    let nDays=0, cd=-1; for(let i=0;i<n;i++) if(s.day[i]!==cd){ cd=s.day[i]; nDays++; }
    const perDay=new Map(), perMon=new Map(); trades.forEach(t=>{ const dk=s.day[t.e]; perDay.set(dk,(perDay.get(dk)||0)+1); const mk=etStr(s.t[t.e]).slice(0,7); perMon.set(mk,(perMon.get(mk)||0)+1); });
    const maxDay=perDay.size?Math.max(...perDay.values()):0, yrsSpan=Math.max((s.t[n-1]-s.t[0])/(365.25*86400),1/365);
    const hist=[0,0,0,0,0,0]; hist[0]=Math.max(0,nDays-perDay.size); perDay.forEach(v=>{ hist[Math.min(v,5)]++; });
    const kv=[['Trades per day',trades.length?(trades.length/nDays).toFixed(2)+' ('+nDays.toLocaleString()+' trading days)':'–'],['Days with a trade',trades.length?(perDay.size/nDays*100).toFixed(0)+'% ('+perDay.size.toLocaleString()+' days)':'–'],['Busiest day',trades.length?maxDay+' trade'+(maxDay===1?'':'s'):'–'],['Trades per month / year',trades.length?(trades.length/(yrsSpan*12)).toFixed(1)+' / '+(trades.length/yrsSpan).toFixed(0):'–'],['Market · bars',MKT[S.mkt].name+' · '+TFS[S.tf]+' · '+n.toLocaleString()+' bars'],['Period (ET)',etStr(s.t[0]).slice(0,10)+' → '+etStr(s.t[n-1]).slice(0,10)],['Trades',trades.length],['Win rate',trades.length?(wins/trades.length*100).toFixed(0)+'%':'–'],['Profit factor',pfT(btPF(rets))],
      ['Avg trade',pc(avg)+(avg==null?'':' ('+(avg/100*ref).toFixed(1)+' pts)')],['Best / worst',trades.length?pc(Math.max(...rets),2)+' / '+pc(Math.min(...rets),2):'–'],['Net points at '+Math.round(ref).toLocaleString(),trades.length?(netPts>=0?'+':'')+netPts.toFixed(0):'–'],['Net $ per contract at that level',trades.length?(netPts*pv>=0?'+$':'-$')+Math.abs(netPts*pv).toLocaleString(undefined,{maximumFractionDigits:0}):'–'],
      ['Total return',pc(cs.ret,1)],['Buy & hold',pc(bs.ret,1)],['CAGR',pc(cs.cagr,1)+' vs '+pc(bs.cagr,1)],['Max drawdown',pc(sim.mdd*100,1)+' vs '+pc(hmdd*100,1)],['Sharpe (daily, rf=0)',cs.sharpe.toFixed(2)],['Time in market',(sim.inPos/(n-1)*100).toFixed(0)+'%'],['Avg hold',fm(avgHold)],['Rules',label],['Cost per round trip',(+S.cost||0)+(S.costMode==='scaled'?' pts at '+Math.round(ref).toLocaleString()+' (shrinks with price)':' real pts on every trade')]];
    $('dtKv').innerHTML=kv.map(([k,v])=>`<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
    try{ const by=new Map(); trades.forEach(t=>{ const y=etStr(s.t[t.e]).slice(0,4); let o=by.get(y); if(!o) by.set(y,o={n:0,w:0,gw:0,gl:0,p:0}); o.n++; if(t.ret>0){ o.w++; o.gw+=t.ret; } else o.gl-=t.ret; o.p+=t.ret/100*ref; });
      const ys=[...by.keys()].sort(), neg=ys.filter(y=>by.get(y).p<0).length, half=Math.floor(ys.length/2);
      const sumP=a=>a.reduce((q,y)=>q+by.get(y).p,0), first=sumP(ys.slice(0,half)), second=sumP(ys.slice(half));
      const warn=[]; if(trades.length&&trades.length<100) warn.push('Only '+trades.length+' trades: too few to trust the averages.'); if(ys.length>=4&&neg) warn.push(neg+' of '+ys.length+' years lost money.'); if(ys.length>=4&&(first<=0)!==(second<=0)) warn.push('The first and second half of the test disagree ('+(first>=0?'+':'')+first.toFixed(0)+' vs '+(second>=0?'+':'')+second.toFixed(0)+' pts), which often means the rules fit one period.'); if(ys.length>=4&&!neg&&trades.length>=100) warn.push('Profitable in every year tested.');
      const el=$('dtYr'); if(el) el.innerHTML=ys.length?`<div class="gy" style="margin:0 0 6px">${esc(warn.join(' '))}</div><table><thead><tr><th>Year</th><th class="num">Trades</th><th class="num">Win rate</th><th class="num">Profit factor</th><th class="num">Net points</th></tr></thead><tbody>${ys.map(y=>{ const o=by.get(y); return `<tr><td>${y}</td><td class="num">${o.n}</td><td class="num">${(o.w/o.n*100).toFixed(0)}%</td><td class="num">${o.gl>0?(o.gw/o.gl).toFixed(2):(o.gw>0?'∞':'–')}</td><td class="num ${cls(o.p)}">${(o.p>=0?'+':'')+o.p.toFixed(0)}</td></tr>`; }).join('')}</tbody></table>`:'<div class="gy">No trades.</div>'; }catch(err){ console.error('by-year table',err); }
    const step=Math.max(1,Math.ceil(n/3500)), xs=[], ey=[], hy=[]; for(let i=0;i<n;i+=step){ xs.push(etStr(s.t[i])); ey.push(E[i]); hy.push(H[i]); } if((n-1)%step){ xs.push(etStr(s.t[n-1])); ey.push(E[n-1]); hy.push(H[n-1]); }
    draw('dtEq',[{x:xs,y:ey,type:'scatter',mode:'lines',name:'Strategy',line:{color:'#ff9f1a',width:1.6}},{x:xs,y:hy,type:'scatter',mode:'lines',name:'Buy & hold',line:{color:'#33a1ff',width:1.2}}],{yaxis:{type:(window.EQLOG?EQLOG.type():'linear'),gridcolor:'rgba(255,159,26,.12)'}});
    const rowsT=trades.slice(-60).reverse().map(t=>`<tr><td>${etStr(s.t[t.e])}</td><td>${t.open?'open':etStr(s.t[t.k])}</td>${multi?'<td>'+t.leg+'</td>':''}<td class="gy">${esc(t.why)}</td><td class="num ${cls(t.ret)}">${pc(t.ret)}</td><td class="num ${cls(t.ret)}">${(t.ret/100*ref>=0?'+':'')+(t.ret/100*ref).toFixed(1)}</td></tr>`).join('');
    const mKeys=[...perMon.keys()].sort(); draw('dtFreq',[{x:['0','1','2','3','4','5+'],y:hist,type:'bar',marker:{color:'#ff9f1a'},hovertemplate:'%{x} trades: %{y} days<extra></extra>'}],{xaxis:{title:'Trades opened in one trading day',type:'category'},yaxis:{title:'Number of days',gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:16,t:16,b:44}});
    window.BBLastRun={src:'DT BT',sym:S.mkt+' '+TFS[S.tf],label:label,rets:rets.slice(),dates:null,E:Array.from(E)};
    try{ const hrP=new Array(24).fill(0), hrN=new Array(24).fill(0), dwP=new Array(5).fill(0), dwN=new Array(5).fill(0);
      trades.forEach(t=>{ const q=etStr(s.t[t.e]), h=+q.slice(11,13), wd=new Date(q.slice(0,10)+'T00:00:00Z').getUTCDay(); const pt=t.ret/100*ref; hrP[h]+=pt; hrN[h]++; if(wd>=1&&wd<=5){ dwP[wd-1]+=pt; dwN[wd-1]++; } });
      const hx=[],hy=[],hc=[],ht=[]; for(let h=0;h<24;h++) if(hrN[h]){ hx.push(String(h).padStart(2,'0')+':00'); hy.push(hrP[h]); hc.push(hrP[h]>=0?'#3dff7a':'#ff3b30'); ht.push(hrN[h]+' trades, avg '+(hrP[h]/hrN[h]).toFixed(1)+' pts'); }
      draw('dtHr',[{x:hx,y:hy,type:'bar',marker:{color:hc},text:ht,hovertemplate:'%{x} ET: %{y:.0f} pts<br>%{text}<extra></extra>'}],{xaxis:{type:'category',title:'Entry hour (ET)'},yaxis:{title:'Net points',gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:16,t:16,b:44}});
      const dn=['Mon','Tue','Wed','Thu','Fri']; draw('dtDw',[{x:dn,y:dwP,type:'bar',marker:{color:dwP.map(v=>v>=0?'#3dff7a':'#ff3b30')},text:dwN.map((c,i)=>c+' trades, avg '+(c?(dwP[i]/c).toFixed(1):'0')+' pts'),hovertemplate:'%{x}: %{y:.0f} pts<br>%{text}<extra></extra>'}],{xaxis:{type:'category',title:'Entry weekday'},yaxis:{title:'Net points',gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:16,t:16,b:44}});
    }catch(err){ console.error('hour/weekday split',err); }
    draw('dtFreqM',[{x:mKeys,y:mKeys.map(k=>perMon.get(k)),type:'bar',marker:{color:'#33a1ff'},hovertemplate:'%{x}: %{y} trades<extra></extra>'}],{yaxis:{title:'Trades per month',gridcolor:'rgba(255,159,26,.12)'},margin:{l:56,r:16,t:16,b:44}});
    let diag=''; if(!trades.length) diag='No entries in '+n.toLocaleString()+' bars ('+S.side+' side). '+legs.map((g,li)=>diagFor(g,li,s,multi)).join(' ');
    $('dtTr').innerHTML=`<thead><tr><th>Entry (ET)</th><th>Exit (ET)</th>${multi?'<th>Leg</th>':''}<th>Exit reason</th><th class="num">Return</th><th class="num">Points</th></tr></thead><tbody>${rowsT||'<tr><td colspan="6" class="gy">'+esc(diag||'No trades in this period.')+'</td></tr>'}</tbody>`;
    say('Done in '+((performance.now()-t0)/1000).toFixed(1)+' s. '+trades.length.toLocaleString()+' trades on '+n.toLocaleString()+' '+TFS[S.tf]+' bars.');
  }catch(e){ console.error(e); say((e&&e.message)||String(e),true); }
  finally{ running=false; $('dtRun').disabled=false; } }
/* ================= chart helper ================= */
const LAY=(o={})=>Object.assign({dragmode:'pan',paper_bgcolor:'#000',plot_bgcolor:'#000',font:{color:'#e6e6e6',family:'Consolas, Lucida Console, monospace',size:11},margin:{l:56,r:16,t:26,b:34},xaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},yaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},legend:{orientation:'h',y:1.12}},o);
function draw(id,traces,layout){ const el=$(id); if(!el||!window.Plotly) return; try{ Plotly.react(el,traces,LAY(layout),{displaylogo:false,scrollZoom:true,responsive:true}); }catch(e){ console.error(id,e); } }
const scaleNoteAll=()=>UIS.forEach(u=>scaleNote(u.p));
/* ================= page ================= */
B.addPage('dtbt','DT BT · Day-trade backtest','Back-test day-trading rules on NQ, ES or YM from your 1-minute history, on 1m, 5m, 15m, 30m or 1h bars. Stops and targets are in points at a reference level and scale with the price.',
`<div class="pg"><div class="box"><h2>Setup</h2><div class="in"><div class="form">
  <label>Market<select id="dtMkt">${Object.keys(MKT).map(k=>`<option value="${k}">${MKT[k].name}</option>`).join('')}</select></label>
  <label>Bar size<select id="dtTf">${Object.entries(TFS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>History<select id="dtYrs">${Object.entries(YRS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>Cost per round trip (pts)<input id="dtCost" type="number" step="0.25" min="0"></label>
  <label>Cost model<select id="dtCostMode"><option value="fixed">Real points (realistic)</option><option value="scaled">Shrinks with price (old)</option></select></label>
  <label>Reference level (blank = latest price)<input id="dtRef" type="number" step="100" min="0" placeholder="auto"></label></div>
  <div id="dtRules" style="margin-top:10px;border-top:1px solid #4a3410"></div>
  <div style="margin-top:10px"><button class="primary" id="dtRun">Run backtest</button> <span class="enstat" id="dtStat" style="margin-left:8px"></span></div></div></div>
 <div class="box"><h2>Results</h2><div class="kv" id="dtKv"></div></div>
 <div class="box"><h2>Equity curve vs buy &amp; hold</h2><div id="dtEq" style="height:360px"></div></div>
 <div class="box"><h2>Year by year</h2><div class="scroll" style="max-height:360px" id="dtYr"><div class="gy">Run a backtest to see whether the edge holds up in each year or only in a few.</div></div></div>
 <div class="box"><h2>Trade frequency</h2><div class="in" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px"><div><div class="gy" style="margin-bottom:4px">How many days had 0, 1, 2 … trades</div><div id="dtFreq" style="height:260px"></div></div><div><div class="gy" style="margin-bottom:4px">Trades per month</div><div id="dtFreqM" style="height:260px"></div></div></div></div>
 <div class="box"><h2>When it makes money</h2><div class="in" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px"><div><div class="gy" style="margin-bottom:4px">Net points by entry hour (ET)</div><div id="dtHr" style="height:260px"></div></div><div><div class="gy" style="margin-bottom:4px">Net points by weekday</div><div id="dtDw" style="height:260px"></div></div></div></div>
 <div class="box"><h2>Recent trades</h2><div class="scroll" style="max-height:340px"><table id="dtTr"></table></div></div>
 <div class="note">Data: your 1-minute Globex history (Jun 2010 on), joined into one continuous contract per market (the most active contract each session, ratio back-adjusted at each roll so percentage moves are preserved). Signals use the bar close; the default entry is the next bar's open. Stops and targets are checked on bar highs and lows, and gaps fill at the open. If a bar could hit both, the stop is taken first. With 1h bars the "Flat by" time can only act on hour boundaries. Points are scaled by price: 100 points at 30,000 is 0.333%, which is 33 points at 10,000. Past results do not predict future ones.</div></div>`);
mountBuilder('dt',$('dtRules'));
$('dtMkt').value=S.mkt; $('dtTf').value=S.tf; $('dtYrs').value=S.yrs; $('dtCost').value=S.cost; $('dtRef').value=S.ref||'';
$('dtCostMode').value=S.costMode; $('dtCostMode').onchange=e=>{ S.costMode=e.target.value; LS.set('dt.costMode',S.costMode); };
$('dtMkt').onchange=e=>{ S.mkt=e.target.value; LS.set('dt.mkt',S.mkt); if(LS.get('dt.cost',null)==null){ S.cost=COSTDEF[S.mkt]||1; $('dtCost').value=S.cost; } scaleNoteAll(); };
$('dtTf').onchange=e=>{ S.tf=e.target.value; LS.set('dt.tf',S.tf); };
$('dtYrs').onchange=e=>{ S.yrs=e.target.value; LS.set('dt.yrs',S.yrs); };
$('dtCost').addEventListener('input',e=>{ S.cost=+e.target.value||0; LS.set('dt.cost',S.cost); }); $('dtCost').addEventListener('keydown',e=>e.stopPropagation());
$('dtRef').addEventListener('input',e=>{ const v=+e.target.value; S.ref=v>0?v:null; LS.set('dt.ref',S.ref); scaleNoteAll(); }); $('dtRef').addEventListener('keydown',e=>e.stopPropagation());
$('dtRun').onclick=runBT;
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 12l3-4 3 2 3-5 3 3M2 14h12"/></svg>';
B.addTab('dtbt','DT BT · Day-trade backtest','[data-tab="journal"]',IC);
B.TABMAP.DTBT='dtbt'; B.TABMAP.DT='dtbt'; B.SUG.push(['DTBT','day-trade backtest']);
if(!B.SFK.includes('dtbt')) B.SFK.push('dtbt');
B.PAGE_RENDER.dtbt=()=>{ renderAll(); scaleNoteAll(); };
window.__dtTest={S,IND,mkCond,decodeDTB,makeSeries,simulate,history,signalFn,DATA,runBT,loadPreset,OBS};
})();
