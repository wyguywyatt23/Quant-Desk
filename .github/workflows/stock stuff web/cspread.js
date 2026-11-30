/* CSPR: credit spread scanner. Reads the Robinhood option-chain snapshot in spreads-data.js (window.SPREADS), builds every bull put and bear call spread
   for SPX/SPY/QQQ and the Mag 7 stocks (AAPL, MSFT, GOOGL, AMZN, NVDA, META, TSLA) across the expirations in the snapshot, throws out outliers and untradeable legs, and ranks what is left.
   Credit = natural fill (sell at the bid, buy at the ask). Chance of profit = lognormal probability of finishing past the breakeven, using the short leg's implied vol.
   Edge = credit minus the expected payout with each leg priced at its own implied vol times the vol haircut (skew-aware), per dollar of max loss.
   The app cannot log in to Robinhood, so the snapshot only changes when it is refreshed (ask Claude to refresh the credit spreads). Nothing here places orders. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='cspread.css'; document.head.appendChild(css);
const F=Object.assign({src:'rh',und:'ALL',side:'both',dmin:3,dmax:45,pop:0,oi:200,vol:100,gap:5,dlo:8,dhi:35,hair:80,sort:'edge',top:25,r:4,sel:''},LS.get('cspr.f',{}));
const save=()=>LS.set('cspr.f',F);
const ncdf=x=>{ const s=x<0?-1:1, z=Math.abs(x)/Math.SQRT2, t=1/(1+0.3275911*z);
  const y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z); return 0.5*(1+s*y); };
const f2=v=>v==null||!isFinite(v)?'–':Number(v).toFixed(2);
const pc=(v,d=0)=>v==null||!isFinite(v)?'–':(v*100).toFixed(d)+'%';
const money=v=>v==null||!isFinite(v)?'–':'$'+Math.round(v).toLocaleString();
const MAG7=['AAPL','MSFT','GOOGL','AMZN','NVDA','META','TSLA'];
/* the 100 biggest US-listed companies by market cap (from the T2500 data, Nov 2026); the 'Top 100' group and the ticker picker use this list */
const TOP100=['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'AMZN', 'TSM', 'SPCX', 'TSLA', 'META', 'AVGO', 'LLY', 'BRK.B', 'MU', 'WMT', 'JPM', 'AMD', 'V', 'XOM', 'SKHY', 'JNJ', 'ASML', 'MA', 'ABBV', 'CVX', 'COST', 'PLTR', 'CSCO', 'KO', 'ORCL', 'PG', 'MRK', 'UNH', 'INTC', 'BAC', 'HD', 'PM', 'GE', 'AMAT', 'NVS', 'SHEL', 'PANW', 'LRCX', 'HSBC', 'AZN', 'MS', 'CAT', 'RY', 'TXN', 'SAP', 'DELL', 'RTX', 'GS', 'NFLX', 'TMO', 'CRWD', 'AMGN', 'WFC', 'BABA', 'MUFG', 'IBM', 'LIN', 'TM', 'GEV', 'ARM', 'AXP', 'ANET', 'GILD', 'KLAC', 'BHP', 'TD', 'C', 'SHOP', 'ADI', 'APH', 'DIS', 'CRM', 'PEP', 'VZ', 'COP', 'ABT', 'MCD', 'DE', 'UNP', 'BLK', 'MRVL', 'QCOM', 'NVO', 'NEE', 'PFE', 'WELL', 'SNDK', 'TMUS', 'DHR', 'BUD', 'ACN', 'TJX', 'SMFG', 'ISRG', 'SCHW', 'SCCO'];
const ETFIDX=['SPX','SPY','QQQ'];
const inGroup=(g,u)=>g==='ALL'||g===u||(g==='MAG7'&&MAG7.includes(u))||(g==='M7SQ'&&(MAG7.includes(u)||u==='SPY'||u==='QQQ'))||(g==='TOP100'&&(TOP100.includes(u)||ETFIDX.includes(u)));
const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(String(a).slice(0,10)+'T00:00:00Z'))/864e5);
/* two data sources: the Robinhood snapshot (spreads-data.js, refreshed by asking Claude) and live Yahoo chains (spreads-live.js, written by the Update prices button) */
const data=()=>{ const L=window.SPREADS_LIVE, R=window.SPREADS; return F.src==='live'&&L?L:F.src==='rh'&&R?R:(L||R||null); };
const loadLive=()=>new Promise(res=>{ const s=document.createElement('script'); s.src='spreads-live.js?t='+Date.now();
  s.onload=()=>{ s.remove(); res(!!window.SPREADS_LIVE); }; s.onerror=()=>{ s.remove(); res(false); }; document.head.appendChild(s); });

/* undiscounted expected payoff of a call/put under lognormal with drift r (same model as the offline scan) */
function bsU(S,K,sig,T,r,kind){ const F0=S*Math.exp(r*T), v=sig*Math.sqrt(T), d1=(Math.log(F0/K)+0.5*v*v)/v, d2=d1-v;
  return kind==='C'?F0*ncdf(d1)-K*ncdf(d2):K*ncdf(-d2)-F0*ncdf(-d1); }

/* quadratic fit of IV on ln(strike) so a contract whose IV sits far off the smile can be flagged as a bad quote */
function smileResid(rows){ if(rows.length<4) return {}; const xs=rows.map(r=>Math.log(r[0])), ys=rows.map(r=>r[4]);
  const m=xs.reduce((a,b)=>a+b,0)/xs.length, X=xs.map(x=>x-m); let s=[0,0,0,0,0], t=[0,0,0];
  X.forEach((x,i)=>{ let p=1; for(let k=0;k<5;k++){ s[k]+=p; p*=x; } t[0]+=ys[i]; t[1]+=ys[i]*x; t[2]+=ys[i]*x*x; });
  const A=[[s[0],s[1],s[2],t[0]],[s[1],s[2],s[3],t[1]],[s[2],s[3],s[4],t[2]]];
  for(let i=0;i<3;i++){ let p=i; for(let j=i+1;j<3;j++) if(Math.abs(A[j][i])>Math.abs(A[p][i])) p=j; [A[i],A[p]]=[A[p],A[i]];
    for(let j=i+1;j<3;j++){ const q=A[j][i]/A[i][i]; for(let k=i;k<4;k++) A[j][k]-=q*A[i][k]; } }
  const c=[0,0,0]; for(let i=2;i>=0;i--){ let v=A[i][3]; for(let j=i+1;j<3;j++) v-=A[i][j]*c[j]; c[i]=v/A[i][i]; }
  const out={}; rows.forEach((r,i)=>{ const x=X[i]; out[r[0]]=r[4]-(c[0]+c[1]*x+c[2]*x*x); }); return out; }

function scan(){
  const D=data(); if(!D) return {all:[],kept:[],drops:{},n:0};
  const asofDay=D.asof.slice(0,10), out=[], drops={};
  const hair=F.hair/100, r=F.r/100;
  Object.keys(D.chains).forEach(u=>{
    if(!inGroup(F.und,u)) return;
    const C=D.chains[u], S=C.spot, mult=C.mult||100, gapTol=Math.max(F.gap,ETFIDX.includes(u)?0:10)/100;
    (C.exps||[]).forEach(E=>{
      const dte=days(C.asof||D.asof,E.exp); if(dte<F.dmin||dte>F.dmax) return;
      const T=Math.max(dte,0.5)/365;
      [['P',E.puts],['C',E.calls]].forEach(([kind,rows])=>{
        if((F.side==='put'&&kind==='C')||(F.side==='call'&&kind==='P')) return;
        const by={}; rows.forEach(x=>by[x[0]]=x); const res=smileResid(rows);
        (C.widths||[]).forEach(w=>rows.forEach(s=>{
          const lk=kind==='P'?s[0]-w:s[0]+w, l=by[lk]; if(!l) return;
          const why=[];
          [['short',s],['long',l]].forEach(([nm,g])=>{ const mid=(g[1]+g[2])/2;
            if(!(g[1]>0)) why.push(nm+' leg has no bid');
            else if((g[2]-g[1])/mid>gapTol) why.push(nm+' leg quote too wide');
            if(g[5]<F.oi||g[6]<F.vol) why.push(nm+' leg thin (open interest/volume)');
            if(Math.abs(res[g[0]]||0)>0.025) why.push(nm+' leg IV off the smile (bad quote)'); });
          const ad=Math.abs(s[3]); if(ad<F.dlo/100||ad>F.dhi/100) why.push('short strike outside delta range');
          if(kind==='P'&&s[0]>=S) why.push('short put is in the money'); if(kind==='C'&&s[0]<=S) why.push('short call is in the money');
          const credit=s[1]-l[2], maxLoss=w-credit;
          if(!(credit>0)||credit/w<0.05||credit/w>0.55) why.push('credit not plausible');
          const be=kind==='P'?s[0]-credit:s[0]+credit, vS=s[4]*Math.sqrt(T), mu=(r-0.5*s[4]*s[4])*T, z=(Math.log(be/S)-mu)/vS;
          const pop=kind==='P'?1-ncdf(z):ncdf(z);
          const pay=bsU(S,s[0],s[4]*hair,T,r,kind)-bsU(S,lk,l[4]*hair,T,r,kind), edge=credit-pay;
          out.push({u,kind,exp:E.exp,dte,short:s[0],long:lk,w,credit,maxLoss,rr:maxLoss/credit,need:maxLoss/w,pop,pmax:1-ad,be,bePct:be/S-1,edge,edgeR:edge/maxLoss,ror:credit/maxLoss,
            dS:s[3],oi:Math.min(s[5],l[5]),vol:Math.min(s[6],l[6]),iv:s[4],mult,S,why});
        }));
      });
    });
  });
  const kept=out.filter(o=>!o.why.length&&o.pop>=F.pop/100);
  out.filter(o=>o.why.length).forEach(o=>o.why.forEach(w=>{ const k=w.replace(/^(short|long) leg/,'a leg'); drops[k]=(drops[k]||0)+1; }));
  const key={edge:o=>-o.edgeR,ror:o=>-o.ror,pop:o=>-o.pop,credit:o=>-o.credit*o.mult}[F.sort]||(o=>-o.edgeR);
  kept.sort((a,b)=>key(a)-key(b));
  return {all:out,kept,drops,n:out.length};
}

const seg=(id,opts,cur)=>`<span class="cpseg" id="${id}">${opts.map(([v,l])=>`<button data-v="${v}" class="${String(cur)===String(v)?'on':''}">${l}</button>`).join('')}</span>`;
const num=(id,v,w,t)=>`<input id="${id}" type="number" value="${v}" style="width:${w||54}px" title="${t||''}">`;

function shell(){
  return `<div class="pw cpw">
 <div class="cpbar"><b class="cpk">UNDERLYING</b>${seg('cpUnd',[['ALL','All'],['SPX','SPX'],['SPY','SPY'],['QQQ','QQQ'],['MAG7','Mag 7'],['M7SQ','Mag 7 + SPY + QQQ'],['TOP100','Top 100'],['AAPL','AAPL'],['MSFT','MSFT'],['GOOGL','GOOGL'],['AMZN','AMZN'],['NVDA','NVDA'],['META','META'],['TSLA','TSLA']],F.und)}<select id="cpTick" title="any one of the 100 biggest companies by market cap"><option value="">Top 100 ticker…</option>${TOP100.map(t=>`<option value="${t}">${t}</option>`).join('')}</select>
  <b class="cpk">SIDE</b>${seg('cpSide',[['both','Both'],['put','Bull put'],['call','Bear call']],F.side)}
  <b class="cpk">DTE</b>${num('cpDmin',F.dmin,44,'minimum days to expiry')}<span class="cpk">to</span>${num('cpDmax',F.dmax,44,'maximum days to expiry')}
  ${seg('cpPre',[['3-10','3-10'],['3-21','3-21'],['3-45','3-45'],['21-45','21-45']],F.dmin+'-'+F.dmax)}
  <b class="cpk">DATA</b>${seg('cpSrc',[['rh','Robinhood snapshot'],['live','Live (Yahoo)']],F.src)}
  <button id="cpUpd" class="cpupd" title="Pulls fresh Yahoo option chains for every expiration in the DTE range above and switches to them">Update prices</button><button id="cpUpd100" class="cpupd" title="Pulls Yahoo option chains for the Top 100 companies (about 3 expirations each, takes several minutes) and adds them to the live data">Update Top 100</button><span class="cpstat" id="cpUpdMsg"></span>
  <b class="cpk">SORT</b>${seg('cpSort',[['edge','Edge / risk'],['ror','Return on risk'],['pop','Chance of profit'],['credit','Credit $']],F.sort)}
  <span class="cphint" id="cpAsof"></span></div>
 <div class="cpbar"><b class="cpk">MIN CHANCE OF PROFIT %</b>${num('cpPop',F.pop,50)}<b class="cpk">SHORT DELTA %</b>${num('cpDlo',F.dlo,44)}<span class="cpk">to</span>${num('cpDhi',F.dhi,44)}
  <b class="cpk">MIN OPEN INT</b>${num('cpOi',F.oi,60)}<b class="cpk">MIN VOLUME</b>${num('cpVol',F.vol,56)}<b class="cpk">MAX LEG BID/ASK %</b>${num('cpGap',F.gap,44,'bid-ask width as a percent of the mid, per leg')}
  <b class="cpk">VOL HAIRCUT %</b>${num('cpHair',F.hair,48,'realized vol assumed as a percent of implied vol for the edge estimate; 100 = market fair value')}<b class="cpk">SHOW TOP</b>${num('cpTop',F.top,48)}</div>
 <div class="cpcards" id="cpCards"></div>
 <div class="cppanel"><h2>Best credit spreads <span class="sp"></span><button id="cpCsv">copy as CSV</button></h2><div class="cpscroll"><table class="cptbl" id="cpTbl"></table></div></div>
 <div class="cppanel" id="cpDetail"><h2 id="cpDH">Pick a spread for its payoff at expiry</h2><div class="cpdbody"><div id="cpPlot" class="cpplot"></div><div id="cpDInfo" class="cpnote"></div></div></div>
 <div class="cppanel"><h2>What was thrown out</h2><div class="cpnote" id="cpDrops"></div></div>
 <div class="cpnote cpfoot">Two data sources: a read-only Robinhood option-chain snapshot (SPX uses the PM-settled SPXW options; the app cannot log in to Robinhood, so it only changes when you ask Claude to refresh the credit spreads) and Live (Yahoo), which the Update prices button pulls for every expiration in the DTE range you set (Yahoo can be about 15 minutes late, has no bid/ask when the market is closed, and its delta is calculated from implied vol). Credits are natural fills (sell at the bid, buy at the ask), so they are conservative. Chance of profit is the model probability of finishing beyond the breakeven; the share of trades that keep the whole credit is the "max profit" column (1 minus the short delta). Edge is a model estimate, not a backtest, and shrinks to slightly negative at a 100% vol haircut. Quotes can move a lot between the snapshot and your order. The Mag 7 are American-style single-stock options: a short call can be assigned early (mostly just before an ex-dividend date), news or earnings can gap a stock straight through a spread, and the model prices neither, so check the earnings date before selling one. Stock options are quoted wider than SPY or QQQ, so the bid/ask gap limit is at least 10% for them (your setting still applies if it is higher). Nothing here places orders. Informational only, not financial advice.</div>
</div>`; }

function cards(R){
  const D=data(), best=R.kept[0], nOut=R.n-R.kept.length;
  const c=(t,v,s)=>`<div class="cpcard"><div class="cpct">${t}</div><div class="cpcv">${v}</div><div class="cpcs">${s||''}</div></div>`;
  const avg=(k)=>R.kept.length?R.kept.reduce((a,o)=>a+o[k],0)/R.kept.length:null;
  $('cpCards').innerHTML=c('Spreads scanned',R.n.toLocaleString(),'every width and strike')+c('Kept after clean-up',R.kept.length.toLocaleString(),nOut+' dropped as outliers or untradeable')
   +c('Best edge per $ risked',best?pc(best.edgeR,1):'–',best?`${best.u} ${best.kind==='P'?'bull put':'bear call'} ${best.short}/${best.long}`:'nothing passes the filters')
   +c('Average chance of profit',R.kept.length?pc(avg('pop')):'–','across the kept spreads')
   +c('Average risk : reward',R.kept.length?f2(avg('rr'))+' : 1':'–','max loss for each $1 of credit; breakeven win rate '+(R.kept.length?pc(avg('need'),1):'–'));
}
function table(R){
  const top=R.kept.slice(0,F.top);
  let h='<thead><tr><th>Und.</th><th>Expiry (DTE)</th><th>Spread</th><th>Strikes</th><th>Credit</th><th>Max loss</th><th>Risk : reward</th><th title="The win rate you need just to break even at this risk : reward = max loss / width">Win rate needed</th><th>Chance of profit</th><th title="Modeled chance of profit minus the win rate needed. Positive means the odds beat the payout.">Cushion</th><th>Max profit</th><th>Breakeven</th><th>Edge / risk</th><th>Short Δ</th><th>Open int</th></tr></thead><tbody>';
  top.forEach((o,i)=>{ const id=[o.u,o.exp,o.kind,o.short,o.long].join('|'), e=o.edgeR;
    h+=`<tr data-id="${esc(id)}" class="${F.sel===id?'sel':''}"><td><b>${o.u}</b></td><td>${o.exp.slice(5)} (${o.dte})</td><td>${o.kind==='P'?'Bull put':'Bear call'}</td><td class="num">${o.short} / ${o.long}</td>
      <td class="num">${f2(o.credit)}<small> ${money(o.credit*o.mult)}</small></td><td class="num">${f2(o.maxLoss)}<small> ${money(o.maxLoss*o.mult)}</small></td><td class="num">${f2(o.rr)} : 1</td><td class="num">${pc(o.need,1)}</td>
      <td class="num"><b>${pc(o.pop)}</b></td><td class="num ${o.pop-o.need>0.01?'up':o.pop-o.need<-0.01?'dn':'fl'}">${o.pop>=o.need?'+':''}${((o.pop-o.need)*100).toFixed(1)} pts</td><td class="num">${pc(o.pmax)}</td><td class="num">${f2(o.be)} <small>(${o.bePct>=0?'+':''}${(o.bePct*100).toFixed(1)}%)</small></td>
      <td class="num ${e>0.02?'up':e<-0.02?'dn':'fl'}">${e>=0?'+':''}${(e*100).toFixed(1)}%</td><td class="num">${(Math.abs(o.dS)*100).toFixed(0)}</td><td class="num">${o.oi.toLocaleString()}</td></tr>`; });
  if(!top.length) h+='<tr><td colspan="15" class="cpnote">No spread passes the current filters. Loosen the delta range, open interest or bid/ask limits, or widen the DTE range.</td></tr>';
  $('cpTbl').innerHTML=h+'</tbody>';
  $('cpTbl').querySelectorAll('tbody tr[data-id]').forEach(tr=>tr.onclick=()=>{ F.sel=tr.dataset.id; save(); table(R); detail(R); });
}
function detail(R){
  const o=R.kept.find(x=>[x.u,x.exp,x.kind,x.short,x.long].join('|')===F.sel)||R.kept[0];
  if(!o){ $('cpDH').textContent='Pick a spread for its payoff at expiry'; $('cpDInfo').textContent=''; if(typeof Plotly!=='undefined') try{Plotly.purge('cpPlot');}catch(e){} return; }
  $('cpDH').textContent=`${o.u} ${o.kind==='P'?'bull put':'bear call'} ${o.short}/${o.long}, expiring ${o.exp} (${o.dte} DTE): profit or loss at expiry per contract`;
  const lo=o.S*0.85, hi=o.S*1.15, x=[], y=[]; for(let i=0;i<=240;i++){ const p=lo+(hi-lo)*i/240; x.push(p);
    const loss=o.kind==='P'?Math.min(Math.max(o.short-p,0),o.w):Math.min(Math.max(p-o.short,0),o.w); y.push((o.credit-loss)*o.mult); }
  if(typeof Plotly!=='undefined'){
    const lay={paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:'#e6c27a',size:11},margin:{l:56,r:14,t:8,b:34},xaxis:{gridcolor:'#1d1405',title:'underlying at expiry'},yaxis:{gridcolor:'#1d1405',zerolinecolor:'#8a6a2a',tickprefix:'$'},showlegend:false,
      shapes:[{type:'line',x0:o.S,x1:o.S,yref:'paper',y0:0,y1:1,line:{color:'#33a1ff',width:1,dash:'dot'}},{type:'line',x0:o.be,x1:o.be,yref:'paper',y0:0,y1:1,line:{color:'#ff9f1a',width:1,dash:'dash'}}],
      annotations:[{x:o.S,yref:'paper',y:1,text:'now',showarrow:false,font:{color:'#33a1ff'},yanchor:'bottom'},{x:o.be,yref:'paper',y:0,text:'breakeven',showarrow:false,font:{color:'#ff9f1a'},yanchor:'bottom'}]};
    Plotly.react('cpPlot',[{x,y,type:'scatter',mode:'lines',line:{color:'#ffd400',width:2},fill:'tozeroy',fillcolor:'rgba(255,159,26,.10)',hovertemplate:'%{x:,.2f}: %{y:$,.0f}<extra></extra>'}],lay,{responsive:true,displaylogo:false});
  }
  $('cpDInfo').innerHTML=`Collect <b>${f2(o.credit)}</b> (${money(o.credit*o.mult)} per contract), risk <b>${f2(o.maxLoss)}</b> (${money(o.maxLoss*o.mult)}); that is <b>${f2(o.rr)} : 1</b> risk to reward, a ${pc(o.ror,0)} return on the money at risk, so you need to win <b>${pc(o.need,1)}</b> of the time to break even (the model says ${pc(o.pop,1)}). `
   +`It makes money if ${o.u} finishes ${o.kind==='P'?'above':'below'} <b>${f2(o.be)}</b> (${o.bePct>=0?'+':''}${(o.bePct*100).toFixed(1)}% from ${f2(o.S)}), about <b>${pc(o.pop)}</b> likely, and keeps the full credit about ${pc(o.pmax)} of the time. `
   +`The loss is capped at ${money(o.maxLoss*o.mult)} past ${o.long}. Short-leg implied vol ${(o.iv*100).toFixed(1)}%, thinnest leg has ${o.oi.toLocaleString()} open interest.`;
}
function drops(R){
  const ks=Object.keys(R.drops).sort((a,b)=>R.drops[b]-R.drops[a]);
  $('cpDrops').innerHTML=ks.length?'Spreads removed before ranking (a spread can fail more than one test): '+ks.map(k=>`<b>${R.drops[k]}</b> ${esc(k)}`).join(' · ')+'.':'Nothing was removed.';
}
function render(){
  const p=$('cpTbl'); if(!p) return;
  const D=data();
  if(!D){ $('cpCards').innerHTML='<div class="cpnote">No Robinhood snapshot is loaded (spreads-data.js is missing). Ask Claude to refresh the credit spreads.</div>'; return; }
  const age=(Date.now()-Date.parse(D.asof))/36e5;
  const dts=[]; Object.keys(D.chains).forEach(u=>(D.chains[u].exps||[]).forEach(E=>dts.push(days(D.chains[u].asof||D.asof,E.exp))));
  const lo=dts.length?Math.min(...dts):null, hi=dts.length?Math.max(...dts):null, live=/yahoo/i.test(D.source||'');
  const short=lo!=null&&(F.dmin<lo-1||F.dmax>hi+1);
  const stamps={}; Object.keys(D.chains).forEach(u=>{ const a=D.chains[u].asof||D.asof, g=MAG7.includes(u)?'Mag 7':TOP100.includes(u)&&!ETFIDX.includes(u)?'Top 100':u; (stamps[a]=stamps[a]||[]); if(!stamps[a].includes(g)) stamps[a].push(g); });
  const fmt=a=>new Date(a).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const parts=Object.keys(stamps).sort((a,b)=>Date.parse(b)-Date.parse(a)).map(a=>{ const h=(Date.now()-Date.parse(a))/36e5;
    return `${Object.keys(stamps).length>1?esc(stamps[a].join(', '))+' ':''}${fmt(a)}${h>30?` <span class="cpstale">(${Math.round(h/24*10)/10} days old: ${live?'press Update prices':'ask Claude to refresh'})</span>`:''}`; });
  $('cpAsof').innerHTML=`${esc(live?'Yahoo':'Robinhood')} ${parts.join(' · ')}`
    +(lo!=null?` · data covers ${lo}-${hi} DTE${short?` <span class="cpstale">(your range goes past it: press Update prices)</span>`:''}`:'');
  $('cpTick').value=TOP100.includes(F.und)&&!document.querySelector('#cpUnd button[data-v="'+F.und+'"]')?F.und:'';
  document.querySelectorAll('#cpUnd button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.und));
  document.querySelectorAll('#cpPre button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.dmin+'-'+F.dmax));
  document.querySelectorAll('#cpSrc button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.src));
  const R=scan(); cards(R); table(R); detail(R); drops(R);
}
async function update(scope){
  const D2=window.D2, btn=$(scope==='top100'?'cpUpd100':'cpUpd'), msg=t=>{ $('cpUpdMsg').textContent=t; };
  if(!D2||!D2.helperGet){ msg('The data helper is not loaded; reload the page.'); return; }
  btn.disabled=true; msg('Starting…');
  try{
    let r=await D2.helperGet(`/spreads/refresh?dmin=${F.dmin}&dmax=${F.dmax}&scope=${scope||'core'}`);
    if(!r.started&&!r.running) throw new Error('could not start (another refresh is running?)');
    do{ await D2.sleep(1500); r=await D2.helperGet('/spreads/status'); msg(r.message||'working…'); }while(r.running);
    if(r.state==='error') throw new Error(r.error||'refresh failed');
    if(!(await loadLive())) throw new Error('the new file did not load');
    F.src='live'; save(); msg('Updated: '+r.message); render();
  }catch(e){ msg('Update failed: '+(e&&e.message||e)+' If the helper has not been restarted since this button was added, run restart_auto_update.bat.'); }
  finally{ btn.disabled=false; }
}
function wire(){
  const sg=(id,key)=>document.querySelectorAll('#'+id+' button').forEach(b=>b.onclick=()=>{ F[key]=b.dataset.v; save(); document.querySelectorAll('#'+id+' button').forEach(x=>x.classList.toggle('on',x===b)); render(); });
  sg('cpUnd','und'); sg('cpSide','side'); sg('cpSort','sort'); sg('cpSrc','src');
  document.querySelectorAll('#cpPre button').forEach(b=>b.onclick=()=>{ const [a,c]=b.dataset.v.split('-').map(Number); F.dmin=a; F.dmax=c; $('cpDmin').value=a; $('cpDmax').value=c; save(); render(); });
  $('cpUpd').onclick=()=>update('core'); $('cpUpd100').onclick=()=>update('top100');
  $('cpTick').onchange=e=>{ if(!e.target.value) return; F.und=e.target.value; save(); render(); };
  [['cpDmin','dmin'],['cpDmax','dmax'],['cpPop','pop'],['cpDlo','dlo'],['cpDhi','dhi'],['cpOi','oi'],['cpVol','vol'],['cpGap','gap'],['cpHair','hair'],['cpTop','top']].forEach(([id,k])=>{ const el=$(id); el.onchange=()=>{ const v=parseFloat(el.value); if(isFinite(v)){ F[k]=v; save(); render(); } }; });
  $('cpCsv').onclick=()=>{ const R=scan(), hd=['underlying','expiry','dte','type','short','long','width','credit','max_loss','risk_reward','win_rate_needed','chance_of_profit','max_profit_prob','breakeven','edge_per_risk','short_delta','open_interest'];
    const rows=R.kept.map(o=>[o.u,o.exp,o.dte,o.kind==='P'?'bull put':'bear call',o.short,o.long,o.w,o.credit.toFixed(2),o.maxLoss.toFixed(2),o.rr.toFixed(2),o.need.toFixed(3),o.pop.toFixed(3),o.pmax.toFixed(3),o.be.toFixed(2),o.edgeR.toFixed(4),o.dS,o.oi].join(','));
    const t=[hd.join(',')].concat(rows).join('\n'); const done=()=>{ $('cpCsv').textContent='copied'; setTimeout(()=>$('cpCsv').textContent='copy as CSV',1500); };
    if(navigator.clipboard) navigator.clipboard.writeText(t).then(done,()=>{}); else done(); };
}
B.addPage('cspr','CSPR · Credit spreads','The best SPX, SPY, QQQ, Mag 7 and Top 100 stock credit spreads from a read-only Robinhood option-chain snapshot: risk to reward, chance of profit and edge, with outliers and untradeable quotes removed.',shell());
wire(); render(); loadLive().then(ok=>{ if(ok) render(); });
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 3.5h12M2 12.5h12"/><path d="M5 3.5v9M11 3.5v9" stroke-dasharray="1.5 1.5"/><path d="M5 8h6"/></svg>';
B.TABMAP.CSPR='cspr'; B.TABMAP.CREDIT='cspr'; B.SUG.push(['CSPR','credit spreads: best SPX SPY QQQ and Mag 7 (AAPL MSFT GOOGL AMZN NVDA META TSLA) bull put and bear call spreads']);
B.addTab('cspr','CSPR · Credit spreads','[data-tab="journal"]',IC);
if(!B.SFK.includes('cspr')) B.SFK.push('cspr');
B.PAGE_RENDER.cspr=render;
})();
