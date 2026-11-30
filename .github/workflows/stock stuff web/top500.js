/* TOP: top 2500 companies by market cap with a long-term investing score. Data: top500-data.js (window.TOP500), top500-fund.js (window.TOP500F). */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='top500.css'; document.head.appendChild(css);
const fmt=m=>m>=1e6?'$'+(m/1e6).toFixed(2)+'T':m>=1e3?'$'+(m/1e3).toFixed(1)+'B':'$'+m+'M';
const DW={q:30,g:20,v:20,s:15,t:15};
const W=Object.assign({},DW,LS.get('top.w',{}));
const FI={roe:0,opm:1,npm:2,gm:3,ltd:4,quick:5,revg:6,epsg:7,peg:8,fpe:9,pfcf:10,pe:11,beta:12,dy:13,payout:14,rsi:15,d200:16,pos:17};
const NOLEV=new Set(['Financials','Real Estate']);   // debt ratios are not comparable for these
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mean=a=>{ a=a.filter(x=>x!=null&&isFinite(x)); return a.length?a.reduce((s,x)=>s+x,0)/a.length:null; };
const interp=(x,pts)=>{ if(x<=pts[0][0]) return pts[0][1]; for(let i=1;i<pts.length;i++){ if(x<=pts[i][0]){ const [x0,y0]=pts[i-1],[x1,y1]=pts[i]; return y0+(y1-y0)*(x-x0)/(x1-x0); } } return pts[pts.length-1][1]; };
// percentile (0-100) of value v within sorted ascending array; higher=better unless inv
function pct(sorted,v,inv){ if(v==null||!sorted.length) return null; let lo=0,hi=sorted.length; while(lo<hi){ const m=(lo+hi)>>1; if(sorted[m]<v) lo=m+1; else hi=m; } let hi2=lo; while(hi2<sorted.length&&sorted[hi2]===v) hi2++; const p=((lo+hi2)/2)/sorted.length*100; return inv?100-p:p; }
let SC=null;
function compute(){
  const D=window.TOP500, F=(window.TOP500F||{}).d; if(!D||!F){ SC=null; return; }
  const rows=D.rows;
  // metric preparation (invalid / non-meaningful values become null)
  const M={}, REJ={}, FR=(window.TOP500F||{}).rej||{};
  const RANGE={roe:[-5,5],opm:[null,1],npm:[null,1],gm:[null,1],ltd:[0,1],revg:[-1,20],beta:[-0.5,4],payout:[null,10],peg:[null,100],fpe:[null,1000],pfcf:[null,5000],pe:[null,5000]};
  rows.forEach(r=>{ const f=F[r[1]]||[], rej=(FR[r[1]]||[]).slice(); REJ[r[1]]=rej;
    const g=k=>{ const v=f[FI[k]]; if(v==null) return null; const rg=RANGE[k]; if(rg&&((rg[0]!=null&&v<rg[0])||(rg[1]!=null&&v>rg[1]))){ if(rej.indexOf(k)<0) rej.push(k); return null; } return v; };
    const pos=v=>v!=null&&v>0?v:null;
    M[r[1]]={roe:g('roe'),opm:g('opm'),npm:g('npm'),gm:g('gm'),ltd:g('ltd'),revg:g('revg'),epsg:g('epsg')==null?null:clamp(g('epsg'),-1,3),peg:pos(g('peg')),fpe:pos(g('fpe')),pfcf:pos(g('pfcf')),pe:pos(g('pe')),beta:g('beta'),dy:g('dy'),payout:g('payout'),rsi:g('rsi'),d200:g('d200'),pos:g('pos'),mc:r[3]}; });
  // reference distributions: the company's own sector, blended with all 2,500 when the sector has few values for that input
  const secOf={}; rows.forEach(r=>{ (secOf[r[5]]=secOf[r[5]]||[]).push(r[1]); });
  const allS=rows.map(r=>r[1]); const mcSorted=allS.map(s=>M[s].mc).sort((a,b)=>a-b);
  const secS={}, allD={};
  const sec=(sector,k)=>{ const id=sector+'|'+k; return secS[id]||(secS[id]=(secOf[sector]||[]).map(x=>M[x][k]).filter(v=>v!=null).sort((a,b)=>a-b)); };
  const alk=k=>allD[k]||(allD[k]=allS.map(x=>M[x][k]).filter(v=>v!=null).sort((a,b)=>a-b));
  const BL=n=>clamp((n-15)/45,0,1);   // weight on the sector ranking: 0 below 15 values, 1 from 60 values
  const out={};
  rows.forEach(r=>{ const s=r[1], m=M[s], sector=r[5];
    const pm={}, pw={}; const P=(k,inv)=>{ if(m[k]==null){ pm[k]=null; return null; } const a=sec(sector,k), w=BL(a.length), pa=pct(alk(k),m[k],inv), ps=w>0?pct(a,m[k],inv):null, p=ps==null?pa:w*ps+(1-w)*pa; pm[k]=p; pw[k]=w; return p; };
    // QUALITY: profitability and balance sheet strength
    const qParts=[P('roe'),P('opm'),P('npm'),P('gm')]; if(!NOLEV.has(sector)) qParts.push(P('ltd',true));
    const q=mean(qParts);
    // GROWTH
    const g=mean([P('revg'),P('epsg')]);
    // VALUE: cheaper than sector peers on growth-adjusted and cash-flow bases; unprofitable names score low
    let v=mean([P('peg',true),P('fpe',true),P('pfcf',true)]), vrule='';
    const fcnt=['roe','opm','npm','gm','ltd','revg','epsg','peg','fpe','pfcf','beta','payout'].filter(k=>m[k]!=null).length, covered=fcnt>=6;
    if(m.pe==null&&m.fpe==null){ if((m.npm!=null&&m.npm<0)||covered){ v=15; vrule='noearn'; } else { v=null; vrule='unknown'; } }
    else if(v==null){ if(covered){ v=40; vrule='nodata'; } else { v=null; vrule='unknown'; } }
    // STABILITY: low-ish beta, large size, sustainable payout
    const betaS=m.beta==null?null:100-clamp(Math.abs(m.beta-0.9)*55,0,100);
    const sizeS=pct(mcSorted,m.mc);
    const payS=m.payout==null?null:(m.payout<0?30:m.payout===0?60:m.payout<=0.7?100:30);
    const st=mean([betaS,sizeS,payS]);
    // TECHNICAL (entry timing / trend, deliberately a minor factor)
    const rsiS=m.rsi==null?null:interp(m.rsi,[[15,45],[25,55],[35,78],[50,92],[60,85],[70,60],[80,30],[95,15]]);
    const dS=m.d200==null?null:interp(m.d200,[[-0.4,8],[-0.15,35],[0,62],[0.1,88],[0.25,85],[0.45,55],[0.8,25]]);
    const pS=m.pos==null?null:interp(m.pos,[[0,30],[0.2,45],[0.5,70],[0.85,90],[1,72]]);
    const t=mean([rsiS,dS,pS]);
    const comp={q,g,v,s:st,t};
    let tw=0,sum=0; for(const k in comp){ if(comp[k]!=null){ tw+=W[k]; sum+=W[k]*comp[k]; } }
    const cov=['roe','opm','npm','gm','ltd','revg','epsg','peg','fpe','pfcf','beta','payout','rsi','d200','pos'].filter(k=>m[k]!=null).length;
    let score=tw?sum/tw:null;
    if(score!=null&&cov<9) score=50+(score-50)*(cov/9);   // thin data: pull toward neutral
    const thin=score!=null&&cov<9;
    out[s]={score,comp,cov,m,pm,sector,peers:(()=>{ const w=Object.values(pw); if(!w.length) return sector; return w.every(x=>x>=0.99)?sector:w.every(x=>x<=0.01)?'all 2,500 companies':sector+' blended with all 2,500 companies'; })(),pw,rej:REJ[s],thin,vrule,det:{betaS,sizeS,payS,rsiS,dS,pS}};
  });
  // spread to a 0-100 scale: show the raw weighted average (no forced curve)
  SC=out;
}
const SECNOTE={
 'Technology':'Judged against other tech companies, so a high P/E is compared with tech peers, not the whole market. Growth and margins usually separate the leaders.',
 'Financials':'Debt ratio is skipped (banks and insurers run on leverage by design). ROE, margins and valuation are compared with banks, insurers, exchanges and payment firms.',
 'Real Estate':'Debt ratio is skipped. Reported earnings understate REIT cash flow (heavy depreciation), so the Value score is rough for this group.',
 'Energy':'Cyclical: earnings and growth swing with oil and gas prices, so one strong or weak quarter can mislead both Growth and Value.',
 'Utilities':'Slow growth, steady payouts and high debt are normal here. Compared only with other utilities, so Growth and Stability reflect that, not the whole market.',
 'Healthcare':'Mixes profitable drug and device makers with cash-burning biotech. Companies with no profits score low on Value and Quality.',
 'Consumer Defensive':'Staples and grocers: low beta and steady margins. Growth is modest, so the leaders stand out on Quality and Value.',
 'Consumer Cyclical':'Sensitive to the economy (retail, autos, travel). Margins and growth swing more, so Technical and Value timing matter more.',
 'Industrials':'Capital-heavy businesses (aerospace, machinery, transport). Debt and margins are compared with industrial peers.',
 'Materials':'Cyclical commodity producers (miners, chemicals). Results follow commodity prices, so treat single-quarter growth with care.',
 'Communication':'Media, telecom and internet platforms. Telecoms carry more debt and slower growth than internet platforms, but are compared together.',
 'Other':'Too few names to form a peer group, so these are ranked against all 2500 companies.'};
const LAB={roe:'Return on equity',opm:'Operating margin',npm:'Net margin',gm:'Gross margin',ltd:'Long-term debt share of capital',revg:'Revenue growth (latest qtr, YoY)',epsg:'EPS growth',peg:'PEG ratio',fpe:'Forward P/E',pfcf:'Price / free cash flow'};
const fv=(k,v)=>v==null?'–':['roe','opm','npm','gm','ltd','revg','epsg','payout'].includes(k)?(v*100).toFixed(0)+'%':k==='beta'?v.toFixed(2):v.toFixed(1)+'×';
const FAC={q:['Quality'],g:['Growth'],v:['Value'],s:['Stability'],t:['Technical']};
const topPct=p=>{ const t=Math.max(1,Math.round(100-p)); return t<=50?`top ${t}%`:`bottom ${Math.max(1,Math.round(p))}%`; };
function reasonHTML(sym,row){
  const o=SC&&SC[sym]; if(!o||o.score==null) return 'No score available.';
  const tw=Object.keys(FAC).reduce((a,k)=>a+(o.comp[k]!=null?W[k]:0),0)||1, wsum=Object.values(W).reduce((a,b)=>a+b,0)||1;
  const bars=Object.keys(FAC).map(k=>{ const v=o.comp[k], pts=v==null?null:W[k]*v/tw;
    return `<div class="tpbarrow" data-f="${k}" data-sym="${esc(sym)}" title="Click for the full reasoning"><span class="tpbl">${FAC[k][0]} <small>(${Math.round(W[k]/wsum*100)}%)</small></span><span class="tpbt"><i style="width:${v==null?0:v}%;background:${col(v)}"></i></span><span class="tpbv" style="color:${col(v)}">${n0(v)}</span><small class="gy">${pts==null?'no data':'adds '+pts.toFixed(1)+' pts'}</small></div>`; }).join('');
  const items=[]; ['roe','opm','npm','gm','ltd','revg','epsg','peg','fpe','pfcf'].forEach(k=>{ const p=o.pm[k]; if(p!=null) items.push({k,p,v:o.m[k]}); });
  const mk=x=>`${LAB[x.k]} ${fv(x.k,x.v)} (${topPct(x.p)} of ${esc(o.peers)})`;
  const st=items.filter(x=>x.p>=70).sort((a,b)=>b.p-a.p).slice(0,3), wk=items.filter(x=>x.p<=30).sort((a,b)=>a.p-b.p).slice(0,3);
  const m=o.m, tech=[];
  if(m.rsi!=null) tech.push(`RSI ${m.rsi.toFixed(0)} (${m.rsi<30?'oversold: a bargain or a falling knife':m.rsi<40?'soft, a reasonable entry zone':m.rsi<=60?'neutral, the best zone for this score':m.rsi<=70?'getting warm':'overbought: chasing risk'})`);
  if(m.d200!=null) tech.push(`${m.d200>=0?(m.d200*100).toFixed(0)+'% above':(-m.d200*100).toFixed(0)+'% below'} its 200-day average`);
  if(m.pos!=null) tech.push(`${(m.pos*100).toFixed(0)}% of the way up its 52-week range`);
  const stab=[]; if(m.beta!=null) stab.push(`beta ${m.beta.toFixed(2)} (${m.beta<0.7?'much calmer than the market':m.beta<=1.15?'about market-like':m.beta<=1.6?'swingier than the market':'very volatile'})`);
  stab.push(`market cap ${fmt(row[3])}`); if(m.payout!=null) stab.push(m.payout<=0?'pays no dividend':m.payout<=0.7?`payout ${Math.round(m.payout*100)}% of earnings, sustainable`:`payout ${Math.round(m.payout*100)}%, stretched`);
  const g=grade(o.score), best=Object.keys(FAC).filter(k=>o.comp[k]!=null).sort((a,b)=>o.comp[b]-o.comp[a]);
  const verdict=`<b>${g} · ${o.score.toFixed(1)}</b> — ${g==='A'?'a standout on this model':g==='B'?'solid, above average':g==='C'?'middle of the pack':g==='D'?'below average':'weak on this model'}`+(best.length>1?`. Strongest: ${FAC[best[0]][0]} (${n0(o.comp[best[0]])}); weakest: ${FAC[best[best.length-1]][0]} (${n0(o.comp[best[best.length-1]])}).`:'.');
  const li=a=>a.length?'<ul>'+a.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'<div class="gy">none stand out</div>';
  const note=[];
  if(o.thin) note.push(`Only ${o.cov} of 15 data points were available, so the score is pulled toward 50.`);
  if(o.comp.v===15) note.push('No positive earnings, so Value is set low (15).');
  if(NOLEV.has(o.sector)) note.push(`Debt ratio is skipped for ${esc(o.sector)}.`);
  note.push(`Fundamentals are ranked against: ${esc(o.peers)}.`);
  return `<div class="tpwhy"><div class="tpv">${verdict}</div><div class="tpcols"><div>${bars}<div class="tpnote">${note.join(' ')}</div></div><div><b class="up">Strengths vs peers</b>${li(st.map(mk))}<b class="dn">Weaknesses vs peers</b>${li(wk.map(mk))}</div><div><b>Timing (Technical)</b>${li(tech)}<b>Risk (Stability)</b>${li(stab)}</div></div></div>`;
}
// ---- click-to-explain: the reasoning behind each part of the score, for one company (click its cell) or in general (the info icon in a header) ----
const FNAME={q:'Quality',g:'Growth',v:'Value',s:'Stability',t:'Technical'};
const DOC={
 q:{what:'How profitable the business is and how much debt it carries.',
  how:['Four profitability inputs: return on equity, operating margin, net margin and gross margin. Higher is better.',
   'One balance-sheet input: long-term debt as a share of capital. Lower is better. It is skipped for Financials and Real Estate, where heavy debt is normal.',
   'Each input is turned into a percentile against the company\'s own sector (if the sector has fewer than 60 companies with a value for that input, its ranking is blended with the ranking across all 2,500, and below 15 values it is all 2,500). 50 means typical for its sector; 90 means better than 90% of its peers.',
   'Quality is the plain average of the inputs that exist. A missing input is skipped, not counted as zero.'],
  high:'High: strong, steady profits and little debt compared with sector peers.',low:'Low: thin margins, weak returns or heavy debt compared with sector peers.'},
 g:{what:'How fast sales and earnings are growing.',
  how:['Two inputs: revenue growth for the latest quarter versus a year earlier, and annual EPS growth. EPS growth is capped between -100% and +300% so one wild quarter cannot dominate.',
   'Each is turned into a percentile against the company\'s own sector (all 2,500 if the sector has under 15 names). Faster growth scores higher.',
   'Growth is the plain average of the inputs that exist.'],
  high:'High: growing sales and earnings faster than sector peers.',low:'Low: shrinking or slow growth compared with sector peers.'},
 v:{what:'How cheap the stock is for what the business earns. Cheaper scores higher.',
  how:['Three price measures: PEG ratio, forward P/E and price / free cash flow. Lower means cheaper.',
   'Zero or negative values are dropped, since a negative P/E is not a bargain.',
   'Each is ranked against the same sector and flipped, so cheaper than 90% of peers scores about 90.',
   'Value is the plain average of the measures that exist. If neither trailing nor forward P/E exists, Value is 15 only when the company has a net loss or enough other data (6+ of 12 fundamentals) to show Yahoo really covers it. With less data than that, Value is left out and the other parts share its weight.',
   'Rule 1: if neither trailing nor forward P/E exists, Value is set to 15 (treated as having no profits).',
   'Rule 2: if earnings exist but PEG, forward P/E and price / free cash flow are all missing, Value is set to 40.'],
  high:'High: cheap compared with sector peers on earnings and cash flow.',low:'Low: expensive compared with sector peers, or no earnings to measure against.'},
 s:{what:'How calm and established the stock is: beta, size and dividend sustainability.',
  how:['Beta: 100 points at a beta of 0.9, minus 55 points for every 1.0 of distance from 0.9 (floor 0). Beta 1.5 scores 67; beta 2.7 scores about 0. Beta is computed the same way for every company: two years of daily price moves against SPY.',
   'Size: the company\'s market-cap percentile among all 2,500 companies. Bigger scores higher.',
   'Dividend payout: no dividend scores 60; a payout up to 70% of earnings scores 100; above 70% or a negative payout scores 30. Not reported means this input is skipped.',
   'Stability is the plain average of the inputs that exist. These are fixed scales, not sector-relative.'],
  high:'High: market-like or calmer beta, large company, sustainable payout.',low:'Low: very volatile or very small, or an unsustainable payout.'},
 t:{what:'Entry timing and trend. Deliberately a small weight: it says nothing about business quality.',
  how:['RSI (14-day), in points: 15 gives 45, 25 gives 55, 35 gives 78, 50 gives 92, 60 gives 85, 70 gives 60, 80 gives 30, 95 gives 15, with straight lines in between. The best zone is 40 to 60; oversold and overbought both score lower.',
   'Distance from the 200-day average: -40% gives 8, -15% gives 35, 0% gives 62, +10% gives 88, +25% gives 85, +45% gives 55, +80% gives 25.',
   'Position in the 52-week range: bottom gives 30, 20% gives 45, 50% gives 70, 85% gives 90, top gives 72.',
   'Technical is the plain average of the three. These are fixed scales, not sector-relative.'],
  high:'High: a trend that is healthy without being stretched.',low:'Low: deeply beaten down, or overheated and far above its averages.'}};
const li2=a=>'<ul>'+a.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
function methodHTML(k){ const d=DOC[k], tot=Object.values(W).reduce((a,b)=>a+b,0)||1;
  return `<p>${d.what}</p>${li2(d.how)}<p class="up">${d.high}</p><p class="dn">${d.low}</p><p class="gy">Your weight for ${FNAME[k]} is ${W[k]} (${Math.round(W[k]/tot*100)}% of the total). Change it with the Weights button.</p>`; }
function scoreMethodHTML(){ const keys=Object.keys(FAC), tot=keys.reduce((a,x)=>a+W[x],0)||1;
  return li2([`The five parts are combined with your weights: ${keys.map(x=>FNAME[x]+' '+W[x]+' ('+Math.round(W[x]/tot*100)+'%)').join(', ')}.`,
   'If a part has no data at all it is left out and the remaining weights are rescaled.',
   'If fewer than 9 of the 15 inputs have data, the total is pulled toward 50 by a factor of inputs ÷ 9, so a company with little data cannot score very high or very low.',
   'Grades: A 72+, B 62+, C 52+, D 42+, E below. The score is a screening aid built from a snapshot, not a recommendation.']); }
function distHTML(k){ if(!SC) compute(); const a=Object.values(SC||{}).map(o=>k==='score'?o.score:o.comp[k]).filter(x=>x!=null).sort((x,y)=>x-y); if(!a.length) return '';
  const q=p=>a[Math.min(a.length-1,Math.floor(p*(a.length-1)))];
  return `<p class="gy">Across the ${a.length.toLocaleString()} companies that have a value: bottom 10% below ${q(.1).toFixed(0)}, median ${q(.5).toFixed(0)}, top 10% above ${q(.9).toFixed(0)}.</p>`; }
function srcTag(sym,key){ const F=window.TOP500F||{};
  if(key==='beta'&&F.beta==='spy2y'&&!((F.kept||{})[sym]||{}).beta) return (F.betaY||[]).indexOf(sym)>=0?' · <span class="gy">Yahoo\'s 5-year beta (not enough price history to compute one)</span>':' · <span class="up">computed from 2 years of daily moves vs SPY</span>';
  const kp=(F.kept||{})[sym]; if(kp&&kp[key]) return ' · <span class="dn">last known value from '+esc(kp[key])+' (Yahoo skipped it this time)</span>';
  const l=(F.src||{})[sym]; if(!l||l.indexOf(key)<0) return ''; return ' · <span class="up">from the company\'s SEC filings</span>'; }
function inputRows(sym,k){ const o=SC[sym], m=o.m, pm=o.pm, d=o.det, pe=esc(o.peers), out=[];
  const rk=(key,dir)=>{ const p=pm[key]; out.push({lab:LAB[key],val:fv(key,m[key]),pts:p,how:(p!=null?`${topPct(p)} of ${pe}${o.pw&&o.pw[key]!=null&&o.pw[key]>0.01&&o.pw[key]<0.99?' ('+Math.round(o.pw[key]*100)+'% sector)':''} · ${dir}`:(m[key]==null?'no data':'not scored'))+srcTag(sym,key)}); };
  if(k==='q'){ rk('roe','higher is better'); rk('opm','higher is better'); rk('npm','higher is better'); rk('gm','higher is better');
    if(NOLEV.has(o.sector)) out.push({lab:LAB.ltd,val:fv('ltd',m.ltd),pts:null,how:'skipped for '+esc(o.sector)}); else rk('ltd','less debt is better'); }
  else if(k==='g'){ rk('revg','higher is better'); rk('epsg','higher is better (capped at -100% to +300%)'); }
  else if(k==='v'){ ['peg','fpe','pfcf'].forEach(x=>rk(x,'cheaper is better')); }
  else if(k==='s'){ out.push({lab:'Beta',val:m.beta==null?'–':m.beta.toFixed(2),pts:d.betaS,how:(m.beta==null?'no data':'100 at beta 0.9, minus 55 per 1.0 away')+srcTag(sym,'beta')});
    out.push({lab:'Size (market cap)',val:fmt(m.mc),pts:d.sizeS,how:'size rank among all 2,500'});
    out.push({lab:'Dividend payout',val:m.payout==null?'–':Math.round(m.payout*100)+'%',pts:d.payS,how:(m.payout==null?'no data':m.payout<0?'negative payout: 30':m.payout===0?'no dividend: 60':m.payout<=0.7?'up to 70%: 100':'above 70%: 30')+srcTag(sym,'payout')}); }
  else { out.push({lab:'RSI (14-day)',val:m.rsi==null?'–':m.rsi.toFixed(0),pts:d.rsiS,how:m.rsi==null?'no data':'best zone is 40 to 60'});
    out.push({lab:'Distance from 200-day average',val:pc(m.d200),pts:d.dS,how:m.d200==null?'no data':'best zone is roughly 0% to +25%'});
    out.push({lab:'Position in 52-week range',val:pc(m.pos),pts:d.pS,how:m.pos==null?'no data':'best near 85% of the range'}); }
  return out; }
function factorHTML(sym,k){ const o=SC&&SC[sym]; if(!o) return '<p class="gy">No score data for this ticker.</p>';
  const rows=inputRows(sym,k), have=rows.filter(r=>r.pts!=null), c=o.comp[k];
  const tab='<table class="tpexpt"><tr><th>Input</th><th class="n">Value</th><th class="n">Points</th><th>How it ranks</th></tr>'+rows.map(r=>`<tr><td>${r.lab}</td><td class="n">${r.val}</td><td class="n" style="color:${col(r.pts)}">${r.pts==null?'–':r.pts.toFixed(1)}</td><td class="gy">${r.how}</td></tr>`).join('')+'</table>';
  let calc;
  if(c==null) calc=(k==='v'&&o.vrule==='unknown')?'Neither P/E has data and too few other inputs came back (under 6 of 12) to tell whether this company has no earnings or Yahoo just returned little, so Value is left out and the other parts share its weight.':'None of the inputs have data, so this part is left out and the other parts share its weight.';
  else if(k==='v'&&o.vrule==='noearn') calc=`<b>Rule applied:</b> neither trailing nor forward P/E has data, so Value is set to <b style="color:${col(c)}">15</b> and the inputs above are not used. This rule applies when the company has a net loss, or when enough other data exists (6+ of 12 fundamentals) to show Yahoo really covers it.`;
  else if(k==='v'&&o.vrule==='nodata') calc=`<b>Rule applied:</b> earnings exist and the company has data, but PEG, forward P/E and price / free cash flow are all missing, so Value is set to <b style="color:${col(c)}">40</b>.`;
  else calc=`Average of ${have.length} input${have.length>1?'s':''}: (${have.map(r=>r.pts.toFixed(1)).join(' + ')}) ÷ ${have.length} = <b style="color:${col(c)}">${c.toFixed(1)}</b>`;
  const tw=Object.keys(FAC).reduce((a,x)=>a+(o.comp[x]!=null?W[x]:0),0)||1;
  const notes=[];
  if(c!=null) notes.push(`${FNAME[k]} has weight ${W[k]} of ${tw}, so it adds <b>${(W[k]*c/tw).toFixed(1)}</b> points to the overall ${o.score==null?'':o.score.toFixed(1)}.`);
  if(k==='q'||k==='g'||k==='v') notes.push(`These inputs are ranked against: ${esc(o.peers)}.`);
  { const sk=((window.TOP500F||{}).src||{})[sym]||[]; if(sk.length) notes.push(`Yahoo left ${sk.length} input${sk.length>1?'s':''} empty for this company (${sk.join(', ')}). They were filled from the company's own SEC filings (trailing twelve months; growth compares the latest year-to-date with the same period a year earlier) or, for beta, computed from price history. Forward P/E and PEG cannot come from filings and stay empty.`); }
  { const FK={q:['roe','opm','npm','gm','ltd'],g:['revg','epsg'],v:['peg','fpe','pfcf','pe'],s:['beta','payout'],t:[]}[k]||[];
    const rj=(o.rej||[]).filter(x=>FK.indexOf(x)>=0); if(rj.length) notes.push(`<span class="dn">Dropped as implausible and treated as missing: ${rj.map(x=>LAB[x]||x).join(', ')}. A value that far outside the possible range is a bad data point.</span>`);
    const kp=((window.TOP500F||{}).kept||{})[sym]||{}, kk=Object.keys(kp).filter(x=>FK.indexOf(x)>=0); if(kk.length) notes.push(`Yahoo returned almost nothing for this company last time, so the last known value is used for ${kk.map(x=>(LAB[x]||x)+' (from '+kp[x]+')').join(', ')}. Values older than 120 days are not kept.`); }
  if(o.cov<9) notes.push(`<span class="dn">Only ${o.cov} of 15 inputs have data for this company. Missing inputs usually mean Yahoo returned nothing, not that the figures are bad. Fill missing retries them.</span>`);
  return tab+`<p>${calc}</p>`+notes.map(n=>`<p class="gy">${n}</p>`).join(''); }
function scoreHTML(sym){ const o=SC&&SC[sym]; if(!o||o.score==null) return '<p class="gy">No score available.</p>';
  const keys=Object.keys(FAC), tw=keys.reduce((a,x)=>a+(o.comp[x]!=null?W[x]:0),0)||1;
  const raw=keys.reduce((a,x)=>a+(o.comp[x]!=null?W[x]*o.comp[x]:0),0)/tw;
  const rows=keys.map(x=>{ const c=o.comp[x]; return `<tr><td>${FNAME[x]}</td><td class="n" style="color:${col(c)}">${c==null?'–':c.toFixed(1)}</td><td class="n">${c==null?'left out':W[x]}</td><td class="n">${c==null?'–':(W[x]*c/tw).toFixed(1)}</td></tr>`; }).join('');
  const all=Object.values(SC).filter(z=>z.score!=null), rank=all.filter(z=>z.score>o.score).length+1;
  let s=`<table class="tpexpt"><tr><th>Part</th><th class="n">Score</th><th class="n">Weight</th><th class="n">Adds</th></tr>${rows}<tr><td><b>Weighted total</b></td><td></td><td class="n">${tw}</td><td class="n"><b>${raw.toFixed(1)}</b></td></tr></table>`;
  s+=o.thin?`<p>Only ${o.cov} of 15 inputs have data (fewer than 9), so the total is pulled toward 50: 50 + (${raw.toFixed(1)} − 50) × ${o.cov}/9 = <b style="color:${col(o.score)}">${o.score.toFixed(1)}</b>.</p>`:`<p>${o.cov} of 15 inputs have data, so no adjustment is made. Final score <b style="color:${col(o.score)}">${o.score.toFixed(1)}</b>.</p>`;
  s+=`<p>Grade <b style="color:${col(o.score)}">${grade(o.score)}</b> (A 72+, B 62+, C 52+, D 42+, E below). Ranks ${rank} of ${all.length.toLocaleString()} on score.</p>`;
  if(o.cov<9) s+='<p class="dn">Many inputs are missing. That usually means Yahoo returned nothing for this company, not that its figures are bad. Fill missing retries them.</p>';
  return s; }
function showExp(sym,k){ const box=$('tpExp'); if(!box||!DOC[k]&&k!=='score') return; if(!SC) compute();
  const o=sym&&SC&&SC[sym], row=sym?data().rows.find(x=>x[1]===sym):null, nm=k==='score'?'Overall score':FNAME[k];
  const title=sym?`${esc(sym)}${row?' · '+esc(row[2]):''} — ${nm}${o&&k!=='score'&&o.comp[k]!=null?' '+o.comp[k].toFixed(1):''}${o&&k==='score'&&o.score!=null?' '+o.score.toFixed(1):''}`:`${nm} — how it is scored`;
  let body=''; if(sym) body+=k==='score'?scoreHTML(sym):factorHTML(sym,k);
  body+=`<h3>${sym?'How '+nm+' works for every company':'How it is calculated'}</h3>`+(k==='score'?scoreMethodHTML():methodHTML(k))+distHTML(k);
  box.innerHTML=`<div class="tpexph"><b>${title}</b><button id="tpExpX" title="Close (Esc)">✕</button></div><div class="tpexpb">${body}</div>`;
  box.style.display='block'; box.scrollTop=0; $('tpExpX').onclick=()=>{ box.style.display='none'; }; }
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ const b=$('tpExp'); if(b) b.style.display='none'; } });
function wireExp(root){ root.querySelectorAll('.tpi').forEach(i=>i.onclick=e=>{ e.stopPropagation(); showExp(null,i.dataset.i); });
  root.querySelectorAll('td[data-f]').forEach(td=>td.onclick=e=>{ e.stopPropagation(); showExp(td.parentNode.dataset.r,td.dataset.f); });
  root.querySelectorAll('.tpbarrow[data-f]').forEach(el=>el.onclick=e=>{ e.stopPropagation(); showExp(el.dataset.sym,el.dataset.f); }); }
const FKEYS=['roe','opm','npm','gm','ltd','revg','epsg','peg','fpe','pfcf','beta','payout'];
function secCount(){ const s=(window.TOP500F||{}).src; return s?Object.keys(s).length:0; }
function fundCov(){ const F=(window.TOP500F||{}).d, D=data(); if(!F||!D.rows.length) return null; let ok=0; D.rows.forEach(r=>{ const f=F[r[1]]||[]; if(FKEYS.filter(k=>f[FI[k]]!=null).length>=6) ok++; }); return {ok,n:D.rows.length}; }
const OPEN=new Set();
const CO={};   // company overviews already fetched this session
function coHTML(sym){ const c=CO[sym]; if(!c) return '<span class="gy">Loading company overview…</span>'; if(c.error) return '<span class="gy">Company overview unavailable ('+esc(c.error)+'). The background updater must be running.</span>';
  const loc=[c.city,c.state,c.country].filter(Boolean).join(', '); const bits=[c.industry&&('<b>'+esc(c.industry)+'</b>'),loc&&esc(loc),c.employees&&(Number(c.employees).toLocaleString()+' employees'),c.ceo&&('CEO '+esc(c.ceo)),c.website&&('<a href="'+esc(c.website)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+esc(c.website.replace(/^https?:\/\/(www\.)?/,''))+'</a>')].filter(Boolean);
  let er=''; if(c.earn!==undefined){ if(c.earn){ const d=new Date(c.earn+'T12:00:00'), n=Math.round((d-new Date(new Date().toDateString()+' 12:00'))/864e5), f=x=>new Date(x+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
      er='<div class="coe">Next earnings: <b>'+(c.earn_end?f(c.earn)+' – '+f(c.earn_end):f(c.earn))+'</b> <small>'+(n===0?'today':n===1?'tomorrow':n>1?'in '+n+' days':Math.abs(n)+' days ago')+(c.earn_est?' · estimated, not confirmed':'')+'</small></div>'; }
    else er='<div class="coe">Next earnings: <span class="gy">no date announced yet</span></div>'; }
  return '<div class="coh">'+esc(c.name||sym)+(bits.length?' <small>'+bits.join(' · ')+'</small>':'')+'</div>'+er+'<div class="cos">'+(c.summary?esc(c.summary):'No description available for this ticker.')+'</div>'; }
function loadCo(sym){ if(CO[sym]&&!CO[sym].error) return; CO[sym]=CO[sym]||null;
  fetch(HELPER+'/company?sym='+encodeURIComponent(sym)).then(r=>r.json()).then(j=>{ CO[sym]=j.error?{error:j.error}:j; }).catch(()=>{ CO[sym]={error:'no connection'}; }).then(()=>{ document.querySelectorAll('.tpco').forEach(el=>{ if(el.dataset.co===sym) el.innerHTML=coHTML(sym); }); }); }
// Base for the sector table: SPY or QQQ. Their trend figures come from the dashboard's own daily history (window.HIST.d1) with the same formulas as update_top500.py,
// cut to the date of the company data so both sides are measured on the same close. Only the sector table changes; company scores do not.
const BASES=['SPY','QQQ'];
let base=LS.get('top.base',''); if(!BASES.includes(base)) base='';
let secSort='avg';
const BENCH={};
function benchStats(sym){
  const D=window.TOP500||{}, H=window.HIST, a=H&&H.d1&&H.d1[sym]; if(!a||a.length<60) return null;
  const last=a[a.length-1], key=sym+'|'+(D.updated||'')+'|'+a.length+'|'+last[0]+'|'+last[4];
  if(BENCH[sym]&&BENCH[sym].key===key) return BENCH[sym].v;
  const day=x=>new Date(x[0]*1000).toISOString().slice(0,10);
  let bars=a.filter(x=>x[4]!=null&&isFinite(x[4]));
  if(D.updated){ const cut=bars.filter(x=>day(x)<=D.updated); if(cut.length>=60) bars=cut; }
  const c=bars.map(x=>x[4]).slice(-504), n=c.length;
  let rsi=null,d200=null,pos=null;
  if(n>=15){ const g=[],l=[]; for(let i=1;i<n;i++){ const d=c[i]-c[i-1]; g.push(Math.max(d,0)); l.push(Math.max(-d,0)); }
    let ag=g.slice(0,14).reduce((s,x)=>s+x,0)/14, al=l.slice(0,14).reduce((s,x)=>s+x,0)/14;
    for(let i=14;i<g.length;i++){ ag=(ag*13+g[i])/14; al=(al*13+l[i])/14; }
    rsi=al===0?100:100-100/(1+ag/al); }
  if(n>=200) d200=c[n-1]/(c.slice(-200).reduce((s,x)=>s+x,0)/200)-1;
  if(n>=30){ const w=c.slice(-252), lo=Math.min(...w), hi=Math.max(...w); pos=hi>lo?(c[n-1]-lo)/(hi-lo):null; }
  const ret=k=>n>k?c[n-1]/c[n-1-k]-1:null;
  const v={px:c[n-1],asof:day(bars[bars.length-1]),rsi,d200,pos,r1:ret(21),r3:ret(63),r12:ret(252)};
  BENCH[sym]={key,v}; return v;
}
const med=a=>{ a=a.filter(x=>x!=null&&isFinite(x)).sort((x,y)=>x-y); if(!a.length) return null; const m=a.length>>1; return a.length%2?a[m]:(a[m-1]+a[m])/2; };
const effSort=()=>secSort==='rel'&&base&&benchStats(base)?'rel':'avg';
function sectorStats(){ const D=data(), by={}; D.rows.forEach(r=>{ const o=SC&&SC[r[1]]; if(!o||o.score==null) return; const b=by[r[5]]||(by[r[5]]={n:0,sc:0,c:{q:[],g:[],v:[],s:[],t:[]},names:[],tt:{d200:[],pos:[],rsi:[]}}); b.n++; b.sc+=o.score; Object.keys(b.c).forEach(k=>{ if(o.comp[k]!=null) b.c[k].push(o.comp[k]); }); b.tt.d200.push(o.m.d200); b.tt.pos.push(o.m.pos); b.tt.rsi.push(o.m.rsi); b.names.push([r[1],o.score]); });
  const B=base?benchStats(base):null, dl=(x,y,pts)=>x==null||y==null?null:(pts?x-y:(x-y)*100);
  const out=Object.entries(by).map(([k,b])=>{ const t={d200:med(b.tt.d200),pos:med(b.tt.pos),rsi:med(b.tt.rsi)};
    const r=B?{d200:dl(t.d200,B.d200),pos:dl(t.pos,B.pos),rsi:dl(t.rsi,B.rsi,true)}:null;
    return {k,n:b.n,avg:b.sc/b.n,c:Object.fromEntries(Object.entries(b.c).map(([x,a])=>[x,a.length?a.reduce((s,y)=>s+y,0)/a.length:null])),top:b.names.sort((x,y)=>y[1]-x[1]).slice(0,3),t,r,ahead:r?[r.d200,r.pos,r.rsi].filter(v=>v!=null&&v>0).length:null}; });
  const rk=x=>effSort()==='rel'?(x.r&&x.r.d200!=null?x.r.d200:-1e9):x.avg;
  return out.sort((a,b)=>(a.k==='Other')-(b.k==='Other')||rk(b)-rk(a)); }
function sectorBox(){ const el=$('tpSecBox'); if(!el) return; const st=sectorStats(), B=base?benchStats(base):null, es=effSort();
  const cell=v=>`<td class="n" style="color:${col(v)}">${n0(v)}</td>`;
  const dc=(v,r)=>v==null?'<td class="n gy">–</td>':`<td class="n" style="color:${v>=0?'#33dd66':'#ff4d4d'}">${v>=0?'+':'-'}${Math.abs(v).toFixed(r?0:1)}</td>`;
  const ahc=['#ff4d4d','#ff9500','#a8dd33','#33dd66'];
  const ps=x=>x==null?'–':(x>=0?'+':'')+(x*100).toFixed(1)+'%';
  const bar='<div class="tpbasebar"><b>Compare sectors to</b>'+['',...BASES].map(x=>`<button data-b="${x}" class="${base===x?'on':''}">${x||'Off'}</button>`).join('')
   +(base?(B?`<span>${base} ${B.px.toFixed(2)} (close of ${esc(B.asof)}) · RSI ${B.rsi==null?'–':B.rsi.toFixed(0)} · ${ps(B.d200)} vs 200-day · ${B.pos==null?'–':(B.pos*100).toFixed(0)+'%'} of 52-week range · 1m ${ps(B.r1)} · 3m ${ps(B.r3)} · 12m ${ps(B.r12)}</span>`:`<span class="gy">No daily history for ${base} yet. The background updater fills it in (restart_auto_update.bat if it is not running).</span>`):'<span class="gy">Pick SPY or QQQ to measure each sector against that index.</span>')+'</div>';
  const relH=B?`<th class="n" data-ss="rel" title="Median company's distance from its 200-day average minus ${base}'s, in percentage points. Click to sort.">Trend vs ${base}${es==='rel'?' ▼':''}</th><th class="n" title="Median position in the 52-week range minus ${base}'s, in percentage points">52w vs ${base}</th><th class="n" title="Median RSI minus ${base}'s RSI, in points">RSI vs ${base}</th><th class="n" title="How many of the three measures beat ${base}">Ahead</th>`:'';
  el.innerHTML='<h2>How each sector is scored <small>click a sector to filter</small></h2>'+bar+'<div class="tpscroll" style="max-height:340px"><table><tr><th>Sector</th><th class="n">Companies</th><th class="n" data-ss="avg" title="Click to sort by average score">Avg score'+(es==='avg'?' ▼':'')+'</th><th class="n">Qual <span class="tpi" data-i="q" title="How Qual is scored">ⓘ</span></th><th class="n">Grow <span class="tpi" data-i="g" title="How Grow is scored">ⓘ</span></th><th class="n">Value <span class="tpi" data-i="v" title="How Value is scored">ⓘ</span></th><th class="n">Stab <span class="tpi" data-i="s" title="How Stab is scored">ⓘ</span></th><th class="n">Tech <span class="tpi" data-i="t" title="How Tech is scored">ⓘ</span></th>'+relH+'<th>Top names</th><th>How it is judged</th></tr>'
   +st.map(x=>`<tr data-sec="${esc(x.k)}" class="${sec===x.k?'sel':''}"><td><b>${esc(x.k)}</b></td><td class="n">${x.n}</td><td class="n" style="color:${col(x.avg)}"><b>${x.avg.toFixed(1)}</b></td>${cell(x.c.q)}${cell(x.c.g)}${cell(x.c.v)}${cell(x.c.s)}${cell(x.c.t)}${B?dc(x.r.d200)+dc(x.r.pos)+dc(x.r.rsi,true)+`<td class="n" style="color:${ahc[x.ahead]}"><b>${x.ahead}/3</b></td>`:''}<td>${x.top.map(t=>esc(t[0])).join(', ')}</td><td class="gy" style="white-space:normal;min-width:320px">${esc(SECNOTE[x.k]||'')}</td></tr>`).join('')+'</table></div>'
   +`<div class="tpnote"><b>The method, same for every sector.</b> Each fundamental is turned into a percentile against the company's own sector (a sector needs 15+ names here, otherwise it is ranked against all 2500). Percentiles are averaged into Quality, Growth and Value; Stability and Technical use fixed scales and are not sector-relative. The five parts are combined with your weights (${Object.keys(FAC).map(k=>FAC[k][0]+' '+W[k]).join(', ')}). Sectors do not get their own weights or a bonus, so a high sector average means its companies rank well on these measures, not that the sector is a better place to invest. Industry-level groups (for example chip makers vs software) are not in the data yet.</div>`
   +(B?`<div class="tpnote"><b>Compared with ${base}.</b> Each sector's median company is measured against ${base} on three trend measures: distance from the 200-day average, position in the 52-week range, and RSI (differences are in percentage points, RSI in points). "Ahead" counts how many of the three beat ${base}. The index figures use the same close as the company data. This is a trend comparison only: company scores above do not change with the base, and an equal-weighted median company is not the same as a cap-weighted sector fund.</div>`:'');
  el.querySelectorAll('tr[data-sec]').forEach(tr=>tr.onclick=()=>{ sec=sec===tr.dataset.sec?'':tr.dataset.sec; $('tpSec').value=sec; render(); });
  el.querySelectorAll('.tpbasebar button').forEach(bt=>bt.onclick=e=>{ e.stopPropagation(); base=bt.dataset.b; LS.set('top.base',base); sectorBox(); });
  wireExp(el);
  el.querySelectorAll('th[data-ss]').forEach(th=>th.onclick=()=>{ secSort=th.dataset.ss; sectorBox(); });
}
const grade=x=>x==null?'–':x>=72?'A':x>=62?'B':x>=52?'C':x>=42?'D':'E';
const col=x=>x==null?'#8a6a2a':x>=72?'#33dd66':x>=62?'#a8dd33':x>=52?'#ffd60a':x>=42?'#ff9500':'#ff4d4d';
let sortK='score', sortD=-1, sec='', q='';
let MC=LS.get('top.mc',{min:null,max:null}); if(!MC||typeof MC!=='object') MC={min:null,max:null};
B.addPage('top','T500 · Top 2500','The 2,500 largest companies by market cap, each with a long-term investing score from fundamentals, sector-relative valuation, risk and technical indicators.',
`<div class="pw"><div class="tpbar"><input id="tpQ" placeholder="ticker or name" spellcheck="false"><select id="tpSec"><option value="">All sectors</option></select><select id="tpGr"><option value="">All grades</option><option value="A">A only</option><option value="B">B or better</option><option value="C">C or better</option></select><select id="tpUnk" title="Companies with missing data are scored from fewer inputs, so their grade is less reliable"><option value="">Show all data</option><option value="1">Hide thin data</option><option value="2">Only complete data</option></select><span id="tpUnkN" class="gy" style="font-size:12px"></span><label title="Only show companies whose market cap is between these two values, in billions of dollars. Leave a box empty for no limit.">Mkt cap $B <input type="number" id="tpMin" placeholder="min" min="0" step="any" style="width:72px"> – <input type="number" id="tpMax" placeholder="max" min="0" step="any" style="width:72px"></label><button id="tpMcR" title="Clear the market cap limits">Clear cap</button><button id="tpRef" title="Re-download fundamentals, prices and RSI for all 2,500 companies from Yahoo Finance (takes a long time, roughly 15–30 minutes)">Refresh data</button><button id="tpFill" title="Only re-download the companies whose fundamentals are missing. Much faster than a full refresh; Yahoo sometimes refuses part of a big batch and this retries just those.">Fill missing</button><button id="tpW">Weights</button><button id="tpCsv">Download CSV</button><button id="tpCopy">Copy tickers</button><span id="tpMsg" class="tpmsg"></span><span class="tphint" id="tpAsof"></span></div>
<div class="tpbar" id="tpWbox" style="display:none">Weights: <label>Quality <input type="number" id="w_q" min="0" max="100"></label><label>Growth <input type="number" id="w_g" min="0" max="100"></label><label>Value <input type="number" id="w_v" min="0" max="100"></label><label>Stability <input type="number" id="w_s" min="0" max="100"></label><label>Technical <input type="number" id="w_t" min="0" max="100"></label><button id="tpWr">Reset</button><span class="tphint">Weights are relative; they are normalized when scoring.</span></div>
<div class="tpexp" id="tpExp" style="display:none"></div>
<div class="tpbox" id="tpTrk"></div>
<div class="tpbox" id="tpSecBox"></div>
<div class="tpbox"><h2>Top 2500 by market cap <span id="tpCount"></span></h2><div class="tpscroll"><table id="tpTbl"></table></div></div>
<div class="tpnote"><b>How the score works (0–100).</b> Quality: ROE, operating, net and gross margin, and long-term debt (debt skipped for banks and REITs). Growth: latest-quarter revenue growth and annual EPS growth. Value: PEG, forward P/E and price/free-cash-flow, ranked against the company's own sector, and companies with no earnings score low (a company Yahoo simply gave no data for is left out of Value instead). Stability: beta near the market, larger size and a sustainable payout. Technical (a small weight): RSI(14) with a sweet spot of 40–60, distance from the 200-day average, and position in the 52-week range. Fundamentals are ranked against sector peers, so a bank is judged against banks. Companies with little reported data are pulled toward 50. Grades: A 72+, B 62+, C 52+, D 42+, else E. Click any row to see why it got its score (strengths, weaknesses, timing and risk). Click a number in the Score, Qual, Grow, Value, Stab or Tech column for the exact reasoning behind that number, or the ⓘ in a column header for how that part is calculated. The sector table above shows how each sector is judged. This is a screening aid built from a snapshot, not investment advice, and it can't see things like moats, management, or the news. Fundamentals use the latest reported figures and may be stale. Companies with two share classes appear once. <b>Refresh data</b> re-downloads the same 2,500 companies from Yahoo Finance (new entrants to the top 2,500 are not added automatically; the list itself comes from a Robinhood scanner pull) and saves the day's scores for the track record above. Yahoo defines a few fields slightly differently from the first pull (for example growth is year-over-year quarterly), so scores can shift a little after the first refresh.</div></div>`);
const data=()=>window.TOP500||{rows:[],updated:null};
// "Hide thin data": fewer than 9 of 15 inputs, or a whole score part (Quality, Growth, Value, Stability, Technical) is left out.
// "Only complete data": every fundamental the score uses has a value (long-term debt is not needed for banks and REITs).
const NEEDED=['roe','opm','npm','gm','ltd','revg','epsg','peg','fpe','pfcf','beta','payout'];
function hasUnknown(o,level){ if(!o||o.score==null) return true;
  if(level==='1') return o.cov<9||Object.values(o.comp).some(x=>x==null);
  return NEEDED.some(k=>o.m[k]==null&&!(k==='ltd'&&NOLEV.has(o.sector)))||Object.values(o.comp).some(x=>x==null); }
function rowsView(){ const D=data(); if(!SC) compute(); const Q=q.trim().toUpperCase(), gr=$('tpGr').value;
  const minG={A:72,B:62,C:52}[gr]||-1;
  const mcLo=MC.min!=null?MC.min*1000:-Infinity, mcHi=MC.max!=null?MC.max*1000:Infinity;
  let r=D.rows.filter(x=>x[3]>=mcLo&&x[3]<=mcHi&&(!sec||x[5]===sec)&&(!Q||x[1].includes(Q)||x[2].toUpperCase().includes(Q))&&(minG<0||((SC&&SC[x[1]]&&SC[x[1]].score)||0)>=minG));
  const ul=$('tpUnk').value; if(ul){ const n0=r.length; r=r.filter(x=>!hasUnknown(SC&&SC[x[1]],ul)); const h=n0-r.length; $('tpUnkN').textContent=h?h.toLocaleString()+' hidden':''; } else $('tpUnkN').textContent='';
  const val=x=>{ const o=SC&&SC[x[1]]; switch(sortK){ case 'rank':return x[0]; case 'sym':return x[1]; case 'name':return x[2]; case 'mc':return x[3]; case 'sector':return x[5]; case 'score':return o&&o.score!=null?o.score:-1; case 'rsi':return o&&o.m.rsi!=null?o.m.rsi:-1; case 'px':return x[4]; default:return o&&o.comp[sortK]!=null?o.comp[sortK]:-1; } };
  return r.slice().sort((a,b)=>{ const x=val(a),y=val(b); return (typeof x==='number'?x-y:String(x).localeCompare(String(y)))*sortD; }); }
const n0=x=>x==null?'–':Math.round(x);
const pc=(x,d)=>x==null?'–':(x*100).toFixed(d==null?0:d)+'%';
function tip(o){ const m=o.m; return `ROE ${pc(m.roe)} · Op margin ${pc(m.opm)} · Net margin ${pc(m.npm)} · Rev growth ${pc(m.revg)} · EPS growth ${pc(m.epsg)} · PEG ${m.peg?m.peg.toFixed(1):'–'} · Fwd P/E ${m.fpe?m.fpe.toFixed(1):'–'} · P/FCF ${m.pfcf?m.pfcf.toFixed(1):'–'} · Beta ${m.beta!=null?m.beta.toFixed(2):'–'} · RSI ${n0(m.rsi)} · vs 200d ${pc(m.d200)} · 52w pos ${pc(m.pos)} · data ${o.cov}/15`; }
function render(){
  SC=null; compute();
  const D=data(), M=(()=>{ try{ const a=B.allSyms&&B.allSyms(); return new Set(Array.isArray(a)?a:Object.keys(a||{})); }catch(e){ return new Set(); } })();
  const s=$('tpSec'); if(s.options.length<2){ [...new Set(D.rows.map(x=>x[5]))].sort().forEach(v=>s.add(new Option(v,v))); }
  ['q','g','v','s','t'].forEach(k=>{ if(document.activeElement!==$('w_'+k)) $('w_'+k).value=W[k]; });
  { const fc=fundCov(), low=fc&&fc.ok<fc.n*0.9; $('tpAsof').innerHTML=D.updated?(esc('data pulled '+D.updated+' · '+D.rows.length+' companies')+(fc?` · <span style="color:${low?'#ff9500':'#33dd66'}">fundamentals for ${fc.ok.toLocaleString()} of ${fc.n.toLocaleString()}${low?' (press Fill missing)':''}${secCount()?' · '+secCount().toLocaleString()+' with inputs filled from SEC filings':''}</span>`:'')):'no data yet'; }
  const r=rowsView(); $('tpCount').textContent='· '+r.length;
  const H=[['#','rank',1],['Ticker','sym'],['Name','name'],['Mkt cap','mc',1],['Sector','sector'],['Score','score',1,1],['','gr'],['Qual','q',1,1],['Grow','g',1,1],['Value','v',1,1],['Stab','s',1,1],['Tech','t',1,1],['RSI','rsi',1],['Price','px',1]];
  const cellF=(k,v)=>`<td class="n" data-f="${k}" title="Click for the reasoning behind this number" style="color:${col(v)}">${n0(v)}</td>`;
  $('tpTbl').innerHTML='<tr>'+H.map(h=>`<th class="${h[2]?'n':''}" data-k="${h[1]}">${h[0]}${sortK===h[1]?(sortD>0?' ▲':' ▼'):''}${h[3]?` <span class="tpi" data-i="${h[1]}" title="How ${h[0]} is scored">ⓘ</span>`:''}</th>`).join('')+'</tr>'+r.map(x=>{ const o=SC&&SC[x[1]]; const sc=o?o.score:null;
    const isO=OPEN.has(x[1]);
    return `<tr data-r="${esc(x[1])}" class="tprow${isO?' open':''}"><td class="n gy">${x[0]}</td><td class="tk" data-s="${esc(x[1])}"><b>${esc(x[1])}</b>${M.has(x[1])?' <span class="mine">★</span>':''}</td><td>${esc(x[2])}${x[6]&&x[6].length?` <small class="gy">+${esc(x[6].join(','))}</small>`:''}</td><td class="n">${fmt(x[3])}</td><td>${esc(x[5])}</td><td class="n sc" data-f="score" title="${o?esc(tip(o))+' · click for the reasoning':''}" style="color:${col(sc)}"><b>${sc==null?'–':sc.toFixed(1)}</b></td><td data-f="score" style="color:${col(sc)}"><b>${grade(sc)}</b></td>${o?cellF('q',o.comp.q)+cellF('g',o.comp.g)+cellF('v',o.comp.v)+cellF('s',o.comp.s)+cellF('t',o.comp.t):'<td></td>'.repeat(5)}<td class="n">${o&&o.m.rsi!=null?o.m.rsi.toFixed(0):'–'}</td><td class="n">${x[4].toFixed(2)}</td></tr>`+(isO?`<tr class="tpdet"><td colspan="14"><div class="tpco" data-co="${esc(x[1])}">${coHTML(x[1])}</div>${reasonHTML(x[1],x)}</td></tr>`:''); }).join('');
  trackRecord(); sectorBox();
  $('tpTbl').querySelectorAll('th').forEach(th=>th.onclick=()=>{ const k=th.dataset.k; if(k==='gr') return; if(sortK===k) sortD=-sortD; else { sortK=k; sortD=(['rank','sym','name','sector'].includes(k))?1:-1; } render(); });
  wireExp($('tpTbl'));
  $('tpTbl').querySelectorAll('td.tk').forEach(td=>td.onclick=e=>{ e.stopPropagation(); if(window.bbSpot) bbSpot(td.dataset.s); });
  $('tpTbl').querySelectorAll('tr.tprow').forEach(tr=>tr.onclick=()=>{ const k=tr.dataset.r; if(OPEN.has(k)) OPEN.delete(k); else OPEN.add(k); render(); });
  OPEN.forEach(k=>{ if(!CO[k]) loadCo(k); });
}
$('tpQ').addEventListener('keydown',e=>e.stopPropagation()); $('tpQ').addEventListener('input',e=>{ q=e.target.value; render(); });
['tpMin','tpMax'].forEach(id=>{ const el=$(id); el.value=MC[id==='tpMin'?'min':'max']==null?'':MC[id==='tpMin'?'min':'max']; el.addEventListener('keydown',e=>e.stopPropagation()); el.addEventListener('input',e=>{ const v=e.target.value.trim()===''?null:+e.target.value; MC[id==='tpMin'?'min':'max']=(v!=null&&isFinite(v)&&v>=0)?v:null; LS.set('top.mc',MC); render(); }); });
$('tpMcR').onclick=()=>{ MC={min:null,max:null}; LS.set('top.mc',MC); $('tpMin').value=''; $('tpMax').value=''; render(); };
$('tpSec').onchange=e=>{ sec=e.target.value; render(); }; $('tpGr').onchange=render; $('tpUnk').onchange=render;
$('tpW').onclick=()=>{ const b=$('tpWbox'); b.style.display=b.style.display==='none'?'flex':'none'; };
['q','g','v','s','t'].forEach(k=>{ $('w_'+k).addEventListener('keydown',e=>e.stopPropagation()); $('w_'+k).addEventListener('input',e=>{ const v=+e.target.value; W[k]=isFinite(v)&&v>=0?v:0; LS.set('top.w',W); render(); }); });
$('tpWr').onclick=()=>{ Object.assign(W,DW); LS.set('top.w',W); render(); };
$('tpCopy').onclick=()=>{ const t=rowsView().map(x=>x[1]).join(','); try{ navigator.clipboard.writeText(t); $('tpCopy').textContent='Copied'; setTimeout(()=>$('tpCopy').textContent='Copy tickers',1200);}catch(e){} };
$('tpCsv').onclick=()=>{ const rows=[['rank','symbol','name','sector','market_cap_usd_m','price','score','grade','quality','growth','value','stability','technical','rsi14','data_points','other_classes']].concat(rowsView().map(x=>{ const o=SC&&SC[x[1]]; return [x[0],x[1],x[2],x[5],x[3],x[4],o&&o.score!=null?o.score.toFixed(1):'',grade(o&&o.score),...['q','g','v','s','t'].map(k=>o&&o.comp[k]!=null?o.comp[k].toFixed(0):''),o&&o.m.rsi!=null?o.m.rsi.toFixed(0):'',o?o.cov:'',(x[6]||[]).join(' ')]; }));
  const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n'); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='top500-scores.csv'; a.click(); };

const HELPER='http://127.0.0.1:47653';
const hist=()=>Array.isArray(window.TOP500H)?window.TOP500H:[];
const todayStr=()=>{ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const ageDays=d=>Math.round((Date.parse(todayStr()+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/864e5);
// Track record: each saved snapshot holds that day's scores and prices. Compare what the top-scored fifth did afterwards with the average company.
function trackRecord(){
  const el=$('tpTrk'); if(!el) return; const H=hist(), D=data();
  const now={}; D.rows.forEach(r=>now[r[1]]=r[4]);
  const rowsOut=[]; let agg={top:[],bot:[],all:[]};
  H.forEach(h=>{ const age=ageDays(h.d); const items=Object.entries(h.r).filter(([k,v])=>now[k]&&v[1]>0).map(([k,v])=>({k,sc:v[0],ret:now[k]/v[1]-1}));
    if(age<1||items.length<50) return; items.sort((a,b)=>b.sc-a.sc); const n=Math.floor(items.length/5);
    const av=a=>a.reduce((s,x)=>s+x.ret,0)/a.length; const top=av(items.slice(0,n)), bot=av(items.slice(-n)), all=av(items);
    const hit=items.slice(0,n).filter(x=>x.ret>all).length/n;
    rowsOut.push({d:h.d,age,top,bot,all,hit,n:items.length}); if(age>=7){ agg.top.push(top-all); agg.bot.push(bot-all); } });
  const p=x=>(x>=0?'+':'')+(x*100).toFixed(1)+'%', c=x=>x>=0?'up':'dn';
  let body;
  if(!H.length) body='No snapshots saved yet. Press <b>Refresh data</b> to save the first one.';
  else if(!rowsOut.length) body=`Baseline saved (${esc(H[H.length-1].d)}, ${Object.keys(H[H.length-1].r).length} scores). Results appear once a snapshot is at least a day old and you have refreshed prices since: press <b>Refresh data</b> again in a few days or weeks.`;
  else body='<table><tr><th>Snapshot</th><th class="n">Days ago</th><th class="n">Top 20% by score</th><th class="n">Bottom 20%</th><th class="n">All 2500</th><th class="n">Top beat all</th><th class="n">% of top that beat avg</th></tr>'+rowsOut.slice().reverse().map(r=>`<tr><td>${esc(r.d)}</td><td class="n">${r.age}</td><td class="n ${c(r.top)}">${p(r.top)}</td><td class="n ${c(r.bot)}">${p(r.bot)}</td><td class="n ${c(r.all)}">${p(r.all)}</td><td class="n ${c(r.top-r.all)}"><b>${p(r.top-r.all)}</b></td><td class="n">${Math.round(r.hit*100)}%</td></tr>`).join('')+'</table>'
    +(agg.top.length?`<div class="tpnote">Across ${agg.top.length} snapshot${agg.top.length>1?'s':''} at least a week old, the top-scored fifth averaged ${p(agg.top.reduce((s,x)=>s+x,0)/agg.top.length)} versus the average company, and the bottom fifth ${p(agg.bot.reduce((s,x)=>s+x,0)/agg.bot.length)}. Price change only (dividends excluded). Snapshots overlap, so they are not independent evidence, and a few weeks says very little about a long-term score.</div>`:'<div class="tpnote">Snapshots under a week old are shown but not averaged. A long-term score needs months of snapshots before this means anything.</div>');
  el.innerHTML='<h2>Real-world track record <small>how each day\'s scores did afterwards</small></h2><div class="tpscroll" style="max-height:220px">'+body+'</div>';
}
function snapshot(){ // save today's scores + prices through the data helper (one per day)
  if(!SC) compute(); const D=data(); const r={}; D.rows.forEach(x=>{ const o=SC&&SC[x[1]]; if(o&&o.score!=null) r[x[1]]=[+o.score.toFixed(1),x[4]]; });
  return fetch(HELPER+'/top500/snapshot',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({d:D.updated||todayStr(),r})}).then(x=>x.json());
}
function reload(src,id){ return new Promise(res=>{ const o=document.getElementById(id); if(o) o.remove(); const x=document.createElement('script'); x.id=id; x.src=src+'?'+Date.now(); x.onload=res; x.onerror=res; document.head.appendChild(x); }); }
let polling=false;
function setMsg(t){ $('tpMsg').textContent=t||''; }
async function pollRefresh(){
  if(polling) return; polling=true; $('tpRef').disabled=true; $('tpFill').disabled=true;
  try{
    for(;;){
      const st=await (await fetch(HELPER+'/top500/status')).json();
      if(st.error&&st.state==='error'){ setMsg('Refresh failed: '+st.error); break; }
      if(st.state==='running'&&st.running){ setMsg(`Refreshing… ${st.done||0}/${st.total||2500}${st.message?' · '+st.message:''}`); await new Promise(r=>setTimeout(r,3000)); continue; }
      if(st.state==='done'){
        await reload('top500-data.js','bbT5D'); await reload('top500-fund.js','bbT5F'); render();
        try{ const r=await snapshot(); await reload('top500-history.js','bbT5H'); setMsg('Updated · '+(st.message||'')+' · '+r.snapshots+' snapshot'+(r.snapshots>1?'s':'')+' saved'); }catch(e){ setMsg('Updated · '+(st.message||'')+' (snapshot not saved)'); }
        render(); break; }
      setMsg(st.state==='interrupted'?'Last refresh was interrupted. Press Refresh data.':''); break;
    }
  }catch(e){ setMsg('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
  polling=false; $('tpRef').disabled=false; $('tpFill').disabled=false;
}
$('tpRef').onclick=async()=>{
  setMsg('Starting…');
  try{ const st=await (await fetch(HELPER+'/top500/refresh')).json(); if(st.error){ setMsg('Refresh unavailable: '+st.error); return; } }
  catch(e){ setMsg('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
  pollRefresh();
};
$('tpFill').onclick=async()=>{
  setMsg('Starting…');
  try{ const st=await (await fetch(HELPER+'/top500/refresh?missing=1')).json(); if(st.error){ setMsg('Fill unavailable: '+st.error); return; } }
  catch(e){ setMsg('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
  pollRefresh();
};
if(!hist().length) setTimeout(()=>{ snapshot().then(()=>reload('top500-history.js','bbT5H')).then(render).catch(()=>{}); },4000);   /* first run: save today's scores as the track-record baseline */
window.TOP500SCORE=()=>{ if(!SC) compute(); return SC; };
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 14V8M6 14V4M10 14V6M14 14V2"/></svg>';
B.TABMAP.TOP500='top'; B.TABMAP.T500='top'; B.SUG.push(['TOP500','top 2500 by market cap']);
B.addTab('top','T500 · Top 2500','[data-tab="journal"]',IC);
if(!B.SFK.includes('top')) B.SFK.push('top');
B.PAGE_RENDER.top=render;
})();
