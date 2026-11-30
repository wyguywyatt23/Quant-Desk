/* ANLZ: portfolio analyzer. Groups your holdings by sector and flags what looks good and what looks weak.
   Reads window.PORTFOLIO (holdings + fundamentals snapshot) and window.PRICES_FEED (daily prices). Nothing is sent anywhere. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const css=document.createElement('link'); css.rel='stylesheet'; css.href='analyzer.css'; document.head.appendChild(css);
const m2=v=>(v<0?'-':'')+'$'+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const sg=v=>(v>=0?'+':'-')+'$'+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const pc=(v,d=1)=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+(v*100).toFixed(d)+'%';
const cls=v=>v==null?'gy':v>=0?'up':'dn';
const SECTOR={'Semiconductors':'Semiconductors','Aerospace & Defense':'Aerospace & Defense','Internet retail':'Internet & e-commerce','Consumer electronics':'Consumer tech',
  'Cloud software':'Software & cloud','Space and telecom':'Space & telecom','Oil & gas pipelines':'Energy','Precious metals':'Commodities','Real estate development':'Real estate'};
const AI_SECTORS=['Semiconductors','Software & cloud'];

/* ---- price helpers (same rules as the Portfolio tab: use the daily feed when it is fresh and sane) ---- */
function series(key){ const F=window.PRICES_FEED; const a=F&&((F.prices&&F.prices[key])||(F.extra&&F.extra[key])); return a&&a.length>2?a:null; }
function live(sym,snap){ const F=window.PRICES_FEED, a=series(snap.feed||sym);
  if(a&&F.updated&&Date.now()-new Date(F.updated)<86400000*3){ const l=a[a.length-1], p=a[a.length-2]; if(snap.guard===false||Math.abs(l[4]/snap.px-1)<0.4) return {px:l[4],prev:p[4],live:true}; }
  return {px:snap.px,prev:snap.prev,live:false}; }
const ret=(c,n)=>c.length>n?c[c.length-1]/c[c.length-1-n]-1:null;
function rsi(c,n=14){ if(c.length<n+2) return null; let g=0,l=0; for(let i=1;i<=n;i++){ const d=c[i]-c[i-1]; if(d>=0) g+=d; else l-=d; } g/=n; l/=n;
  for(let i=n+1;i<c.length;i++){ const d=c[i]-c[i-1]; g=(g*(n-1)+Math.max(d,0))/n; l=(l*(n-1)+Math.max(-d,0))/n; } return l===0?100:100-100/(1+g/l); }
function vol(c,n=30){ if(c.length<n+1) return null; const r=[]; for(let i=c.length-n;i<c.length;i++) r.push(Math.log(c[i]/c[i-1])); const m=r.reduce((a,b)=>a+b,0)/n; return Math.sqrt(r.reduce((a,b)=>a+(b-m)*(b-m),0)/(n-1))*Math.sqrt(252); }
function beta(a,spy){ const m=new Map(spy.map(b=>[b[0],b[4]])), x=[], y=[]; let pa=null, ps=null;
  for(const b of a){ const s=m.get(b[0]); if(s==null) continue; if(pa!=null){ x.push(s/ps-1); y.push(b[4]/pa-1); } pa=b[4]; ps=s; }
  const n=Math.min(x.length,250); if(n<40) return null; const xs=x.slice(-n), ys=y.slice(-n), mx=xs.reduce((p,q)=>p+q,0)/n, my=ys.reduce((p,q)=>p+q,0)/n; let cv=0,vr=0;
  for(let i=0;i<n;i++){ cv+=(xs[i]-mx)*(ys[i]-my); vr+=(xs[i]-mx)*(xs[i]-mx); } return vr>0?cv/vr:null; }

/* ---- scoring: simple, transparent rules (see the note at the bottom of the page) ---- */
function score(r){
  let s=50; const good=[], bad=[];
  if(r.ma200!=null){ if(r.px>r.ma200){ s+=12; good.push('above its 200-day average'); } else { s-=12; bad.push('below its 200-day average'); } }
  if(r.r3!=null){ if(r.r3>=0.10){ s+=10; good.push('up '+pc(r.r3,0).replace('+','')+' in 3 months'); } else if(r.r3<=-0.10){ s-=10; bad.push('down '+pc(r.r3,0).replace('-','')+' in 3 months'); } }
  if(r.r1!=null){ if(r.r1>=0.05){ s+=4; good.push('up '+pc(r.r1,0).replace('+','')+' this month'); } else if(r.r1<=-0.07){ s-=6; bad.push('down '+pc(r.r1,0).replace('-','')+' this month'); } }
  if(r.dd!=null){ if(r.dd>=-0.05){ s+=6; good.push('near its 52-week high'); } else if(r.dd<=-0.30){ s-=12; bad.push(pc(-r.dd,0).replace('+','')+' below its 52-week high'); } else if(r.dd<=-0.15){ s-=6; bad.push(pc(-r.dd,0).replace('+','')+' below its 52-week high'); } }
  if(r.rsi!=null&&r.rsi>75){ s-=4; bad.push('overbought (RSI '+r.rsi.toFixed(0)+')'); }
  if(r.rsi!=null&&r.rsi<30){ bad.push('oversold (RSI '+r.rsi.toFixed(0)+'), weak but could bounce'); }
  if(r.pl!=null){ if(r.pl<=-0.20){ s-=6; bad.push(pc(-r.pl,0).replace('+','')+' below your cost'); } else if(r.pl>=0.25){ s+=4; good.push('up '+pc(r.pl,0).replace('+','')+' on your cost'); } }
  if(r.vol!=null&&r.vol>0.7){ s-=4; bad.push('very volatile ('+(r.vol*100).toFixed(0)+'% a year)'); }
  s=Math.max(0,Math.min(100,s)); return {s,good,bad,grade:s>=65?'Good':s<=40?'Weak':'Mixed'};
}
const badge=g=>`<span class="azb ${g==='Good'?'g':g==='Weak'?'w':'m'}">${g}</span>`;

function build(){
  const P=window.PORTFOLIO; if(!P) return null;
  const FU=(P.fundamentals&&P.fundamentals.data)||{}, spy=series('SPY'), by={};
  for(const ac of P.accounts) for(const p of ac.positions){
    const o=by[p.sym]||(by[p.sym]={sym:p.sym,name:p.name,qty:0,cost:0,snap:p}); o.qty+=p.qty; o.cost+=p.qty*p.avg; }
  const rows=[];
  for(const k in by){
    const o=by[k], f=FU[k]||{}, l=live(k,o.snap), ser=series(o.snap.feed||k), c=ser?ser.map(b=>b[4]):null;
    const v=o.qty*l.px, hi=f.hi?Math.max(f.hi,l.px):null;
    const r={sym:k,name:o.name||k,sector:SECTOR[f.ind]||f.ind||'Other',ind:f.ind||'–',v,cost:o.cost,px:l.px,day:o.qty*(l.px-l.prev),live:l.live,
      pl:o.cost>0?v/o.cost-1:null,r1:c?ret(c,21):null,r3:c?ret(c,63):null,rsi:c?rsi(c):null,vol:c?vol(c):null,beta:(ser&&spy)?beta(ser,spy):null,
      ma200:c&&c.length>=200?c.slice(-200).reduce((a,b)=>a+b,0)/200:null,dd:hi?l.px/hi-1:null,dy:f.dy,hasHist:!!c};
    r.sc=score(r); rows.push(r);
  }
  for(const ac of P.accounts) for(const o of ac.options){
    const v=o.qty*o.mark*o.mult, cost=o.qty*o.avg, day=o.qty*(o.mark-o.prev)*o.mult;
    rows.push({sym:`${o.sym} $${o.strike} ${o.type}`,name:`${o.sym} $${o.strike} ${o.type} ${o.exp}`,sector:'Options',ind:'option',v,cost,day,px:o.mark,pl:cost>0?v/cost-1:null,isOpt:true,
      sc:{s:null,good:[],bad:[],grade:'n/a'}});
  }
  const total=rows.reduce((a,r)=>a+r.v,0); rows.forEach(r=>r.w=total>0?r.v/total:0);
  const secs={};
  for(const r of rows){ const s=secs[r.sector]||(secs[r.sector]={name:r.sector,v:0,cost:0,day:0,rows:[],w1:0,v1:0,w3:0,v3:0,sw:0,sv:0});
    s.v+=r.v; s.cost+=r.cost; s.day+=r.day; s.rows.push(r);
    if(r.r1!=null){ s.w1+=r.r1*r.v; s.v1+=r.v; } if(r.r3!=null){ s.w3+=r.r3*r.v; s.v3+=r.v; } if(r.sc.s!=null){ s.sw+=r.sc.s*r.v; s.sv+=r.v; } }
  const S=Object.values(secs).map(s=>({...s,w:total>0?s.v/total:0,pl:s.cost>0?s.v/s.cost-1:null,pnl:s.v-s.cost,dayPct:(s.v-s.day)>0?s.day/(s.v-s.day):null,
    r1:s.v1>0?s.w1/s.v1:null,r3:s.v3>0?s.w3/s.v3:null,score:s.sv>0?s.sw/s.sv:null})).sort((a,b)=>b.v-a.v);
  S.forEach(s=>{ s.grade=s.score==null?'n/a':s.score>=65?'Good':s.score<=40?'Weak':'Mixed'; });
  let wb=0,wv=0; rows.forEach(r=>{ if(r.beta!=null){ wb+=r.beta*r.v; wv+=r.v; } });
  return {rows:rows.sort((a,b)=>b.v-a.v),S,total,beta:wv>0?wb/wv:null,P};
}

function verdicts(D){
  const good=[], bad=[], st=D.rows.filter(r=>!r.isOpt);
  for(const s of D.S) if(s.grade==='Good'&&s.w>=0.08) good.push(`<b>${esc(s.name)}</b> (${(s.w*100).toFixed(0)}% of the portfolio) is trending well: ${s.r3!=null?pc(s.r3,0)+' over 3 months, ':''}score ${s.score.toFixed(0)}/100.`);
  for(const s of D.S) if(s.grade==='Weak'&&s.w>=0.05) bad.push(`<b>${esc(s.name)}</b> (${(s.w*100).toFixed(0)}%) is weak: ${s.r3!=null?pc(s.r3,0)+' over 3 months, ':''}score ${s.score.toFixed(0)}/100.`);
  const top=st[0]; if(top&&top.w>=0.25) bad.push(`<b>${esc(top.name)}</b> is ${(top.w*100).toFixed(0)}% of the portfolio. One bad day there moves the whole account.`);
  const ts=D.S[0]; if(ts&&ts.w>=0.40) bad.push(`<b>${esc(ts.name)}</b> is ${(ts.w*100).toFixed(0)}% of the portfolio, a heavy single-sector bet.`);
  const ai=D.S.filter(s=>AI_SECTORS.includes(s.name)).reduce((a,s)=>a+s.w,0);
  if(ai>=0.30) bad.push(`Semiconductors plus software &amp; cloud are ${(ai*100).toFixed(0)}% combined. They tend to fall together, so this is really one AI-spending bet.`);
  const under=st.filter(r=>r.pl!=null&&r.pl<=-0.20).sort((a,b)=>a.pl-b.pl);
  if(under.length) bad.push(`Deep losses versus your cost: ${under.slice(0,5).map(r=>`<b>${esc(r.name)}</b> ${pc(r.pl,0)}`).join(', ')}.`);
  const weakBig=st.filter(r=>r.sc.grade==='Weak'&&r.w>=0.05);
  if(weakBig.length) bad.push(`Weak charts with a meaningful size: ${weakBig.slice(0,5).map(r=>`<b>${esc(r.name)}</b> (${(r.w*100).toFixed(0)}%)`).join(', ')}.`);
  if(D.beta!=null&&D.beta>=1.3) bad.push(`Weighted beta is ${D.beta.toFixed(2)}, so the portfolio moves about ${D.beta.toFixed(1)}x the S&amp;P 500 and falls harder in a selloff.`);
  const tiny=st.filter(r=>r.w<0.02); if(tiny.length>=3) bad.push(`${tiny.length} positions are under 2% each (${tiny.slice(0,6).map(r=>esc(r.name)).join(', ')}). They add clutter but little impact either way.`);
  const nohist=st.filter(r=>!r.hasHist); if(nohist.length) bad.push(`No price history in the feed for ${nohist.map(r=>esc(r.name)).join(', ')}, so their trend is not scored.`);
  const lead=st.filter(r=>r.sc.grade==='Good').sort((a,b)=>b.sc.s-a.sc.s).slice(0,4);
  if(lead.length) good.push(`Strongest holdings: ${lead.map(r=>`<b>${esc(r.name)}</b> (${r.sc.good.slice(0,2).join(', ')||'trend positive'})`).join('; ')}.`);
  const winners=st.filter(r=>r.pl!=null&&r.pl>=0.25).sort((a,b)=>b.pl-a.pl);
  if(winners.length) good.push(`Big winners on your cost: ${winners.slice(0,4).map(r=>`<b>${esc(r.name)}</b> ${pc(r.pl,0)}`).join(', ')}.`);
  const real=D.S.filter(s=>s.name!=='Options').length;
  if(real>=5&&(!ts||ts.w<0.35)) good.push(`Spread across ${real} sectors with no single sector above ${((ts?ts.w:0)*100).toFixed(0)}%, which limits the damage from any one theme.`);
  const inc=st.filter(r=>r.dy>=2); if(inc.length) good.push(`Pays you to wait: ${inc.map(r=>`<b>${esc(r.name)}</b> ${r.dy.toFixed(1)}%`).join(', ')} dividend yield.`);
  if(D.beta!=null&&D.beta<1.0) good.push(`Weighted beta is ${D.beta.toFixed(2)}, calmer than the S&amp;P 500.`);
  return {good,bad};
}

function render(){
  const root=$('azRoot'); if(!root) return;
  const D=build();
  if(!D){ root.innerHTML='<div class="azbox"><div class="azp">No portfolio data found (portfolio-data.js).</div></div>'; return; }
  const V=verdicts(D), st=D.rows.filter(r=>!r.isOpt);
  const unreal=D.rows.reduce((a,r)=>a+(r.v-r.cost),0), costAll=D.rows.reduce((a,r)=>a+r.cost,0), day=D.rows.reduce((a,r)=>a+r.day,0);
  const cardH=(t,v,s,c)=>`<div class="azcard"><div class="t">${t}</div><div class="v ${c||''}">${v}</div><div class="s">${s||''}</div></div>`;
  const scored=st.filter(r=>r.sc.s!=null), avg=scored.length?scored.reduce((a,r)=>a+r.sc.s*r.v,0)/scored.reduce((a,r)=>a+r.v,0):null;
  let h='<div class="azcards">'+cardH('Holdings value',m2(D.total),`${st.length} stocks${D.rows.length>st.length?' + options':''}, cash not counted`)
    +cardH('Today',sg(day),pc(D.total-day>0?day/(D.total-day):null,2),cls(day))
    +cardH('Unrealized P&amp;L',sg(unreal),pc(costAll>0?unreal/costAll:null,1)+' on cost',cls(unreal))
    +cardH('Sectors',String(D.S.filter(s=>s.name!=='Options').length),D.S[0]?`largest: ${esc(D.S[0].name)} ${(D.S[0].w*100).toFixed(0)}%`:'')
    +cardH('Weighted beta',D.beta!=null?D.beta.toFixed(2):'–','1.0 moves with the S&amp;P 500')
    +cardH('Health score',avg!=null?avg.toFixed(0)+'/100':'–','value-weighted trend score of your stocks')+'</div>';
  h+=`<div class="azgrid2"><div class="azbox"><h2 class="gh">What looks good</h2><ul class="azl">${V.good.map(x=>'<li>'+x+'</li>').join('')||'<li class="gy">Nothing stands out yet.</li>'}</ul></div>
      <div class="azbox"><h2 class="bh">What looks bad or risky</h2><ul class="azl">${V.bad.map(x=>'<li>'+x+'</li>').join('')||'<li class="gy">Nothing flagged.</li>'}</ul></div></div>`;
  h+='<div class="azbox"><h2>Sectors</h2><div class="azscroll"><table><tr><th>Sector</th><th>Holdings</th><th>Value</th><th>Weight</th><th>Today</th><th>Unrealized P&amp;L</th><th>1M</th><th>3M</th><th>Trend</th></tr>'
    +D.S.map(s=>`<tr><td><b>${esc(s.name)}</b></td><td class="gy">${s.rows.map(r=>esc(r.isOpt?r.sym:r.name)).join(', ')}</td><td>${m2(s.v)}</td>
      <td><div class="azbar"><i style="width:${Math.min(100,s.w*100).toFixed(0)}%"></i></div> ${(s.w*100).toFixed(1)}%</td><td class="${cls(s.day)}">${sg(s.day)} <span class="gy">${pc(s.dayPct,2)}</span></td>
      <td class="${cls(s.pnl)}">${sg(s.pnl)} <span class="gy">${pc(s.pl,0)}</span></td><td class="${cls(s.r1)}">${pc(s.r1)}</td><td class="${cls(s.r3)}">${pc(s.r3)}</td>
      <td>${s.score!=null?badge(s.grade)+' <span class="gy">'+s.score.toFixed(0)+'</span>':'<span class="gy">n/a</span>'}</td></tr>`).join('')+'</table></div></div>';
  h+='<div class="azbox"><h2>Positions</h2><div class="azscroll"><table><tr><th>Holding</th><th>Sector</th><th>Weight</th><th>Value</th><th>vs your cost</th><th>1M</th><th>3M</th><th>vs 52w high</th><th>RSI</th><th>Vol</th><th>Grade</th><th>Why</th></tr>'
    +D.rows.map(r=>`<tr><td><b>${esc(r.name.length>22?r.sym:r.name)}</b>${r.live?' <span class="gy" title="live price">●</span>':''}</td><td class="gy">${esc(r.sector)}</td><td>${(r.w*100).toFixed(1)}%</td><td>${m2(r.v)}</td>
      <td class="${cls(r.pl)}">${pc(r.pl,0)}</td><td class="${cls(r.r1)}">${pc(r.r1)}</td><td class="${cls(r.r3)}">${pc(r.r3)}</td><td class="${cls(r.dd)}">${pc(r.dd,0)}</td>
      <td class="${r.rsi>70?'dn':r.rsi<30?'up':''}">${r.rsi!=null?r.rsi.toFixed(0):'–'}</td><td>${r.vol!=null?(r.vol*100).toFixed(0)+'%':'–'}</td>
      <td>${r.sc.s!=null?badge(r.sc.grade)+' <span class="gy">'+r.sc.s.toFixed(0)+'</span>':'<span class="gy">n/a</span>'}</td>
      <td class="azwhy">${r.sc.good.map(x=>'<span class="up">+ '+esc(x)+'</span>').concat(r.sc.bad.map(x=>'<span class="dn">− '+esc(x)+'</span>')).join('<br>')||'<span class="gy">'+(r.isOpt?'long-dated option, tracked by P&amp;L only':'not enough history')+'</span>'}</td></tr>`).join('')+'</table></div></div>';
  h+=`<div class="aznote">How this is scored: each stock starts at 50 and moves with price vs its 200-day average, 3-month and 1-month return, distance from the 52-week high, RSI extremes, volatility and your gain or loss versus cost. 65 or more is Good, 40 or less is Weak. A sector's score is the value-weighted average of its holdings. Sectors come from the industry labels in the Robinhood snapshot, grouped by this tab. Cash is left out of the weights. These are simple rules on past prices, not predictions or financial advice. Snapshot: ${esc(((D.P.updated)||'').slice(0,10))}; prices marked ● come from the live daily feed.</div>`;
  root.innerHTML=h;
}

const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 8V2M8 8l4.2 3"/></svg>';
B.addPage('anlz','ANLZ · Portfolio analyzer','Your holdings grouped by sector, with what looks good and what looks risky. Scores come from simple trend, risk and concentration rules.','<div id="azRoot" class="azw"></div>');
B.addTab('anlz','ANLZ · Analyzer','[data-tab="journal"]',IC);
B.TABMAP.ANLZ='anlz'; B.TABMAP.ANALYZER='anlz'; B.SUG.push(['ANLZ','portfolio analyzer']);
if(!B.SFK.includes('anlz')) B.SFK.push('anlz');
B.PAGE_RENDER.anlz=render;
setInterval(()=>{ const p=$('page-anlz'); if(p&&p.classList.contains('active')) render(); },30000);
})();
