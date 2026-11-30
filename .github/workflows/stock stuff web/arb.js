/* ARB: derivatives + arbitrage explainers, option mispricing scanner and calculators. Pure client-side; uses the app's own prices for the pairs scan. */
(function(){
'use strict';
/* ---------- math (exposed for testing) ---------- */
const M={
  parity({S,K,r,T,D,C,P,comm,slip}){ const t=T/365, pvK=K*Math.exp(-r/100*t), fair=S-D-pvK, mkt=C-P, gap=mkt-fair;
    const gross=Math.abs(gap)*100, cost=2*comm+3*slip*100; return {pvK,fair,mkt,gap,gross,cost,net:gross-cost,side:gap>0?'Conversion':'Reversal'}; },
  box({K1,K2,price,r,T,comm,slip}){ const t=T/365, W=K2-K1, pv=W*Math.exp(-r/100*t), implied=Math.log(W/price)/t*100, edge=pv-price;
    const gross=Math.abs(edge)*100, cost=4*comm+4*slip*100; return {W,pv,implied,edge,gross,cost,net:gross-cost,side:edge>0?'Buy the box (lend)':'Sell the box (borrow)'}; },
  basis({S,F,r,q,T,mult,cost}){ const t=T/365, fair=S*Math.exp((r-q)/100*t), diff=F-fair, gross=Math.abs(diff)*mult;
    return {fair,diff,pct:diff/fair*100,gross,net:gross-cost,side:diff>0?'Cash-and-carry: buy the stocks, sell the future':'Reverse: sell the stocks, buy the future'}; },

  scan(rows,spot,o){ /* rows: [exp,'c'|'p',strike,bid,ask,last,iv,vol,oi]. Riskless-style checks use bid/ask you could actually trade. */
    const now=o.now||Date.now(), out=[], soft=[], st={rows:rows.length,valid:0,crossed:0,withBid:0,exps:0};
    const Tof=e=>Math.max((Date.parse(e+'T20:00:00Z')-now)/(365*864e5),1/365), E=Math.exp;
    const med=a=>{ const b=a.slice().sort((x,y)=>x-y), n=b.length; return n%2?b[(n-1)/2]:(b[n/2-1]+b[n/2])/2; };
    const ex={};
    for(const x of rows){ const e=x[0],k=x[1],K=x[2],bid=x[3],ask=x[4],iv=x[6],oi=x[8];
      if(bid>0) st.withBid++; if(bid!=null&&ask!=null&&bid>ask) st.crossed++;
      if(!(bid>0&&ask>0&&ask>=bid&&(oi||0)>=o.minOI)) continue; st.valid++;
      if(!ex[e]) ex[e]={}; if(!ex[e][K]) ex[e][K]={}; ex[e][K][k]={bid,ask,iv}; }
    const exps=Object.keys(ex).sort(); st.exps=exps.length;
    const push=(type,exp,desc,edge,n)=>{ if(edge>0 && edge>=o.minEdge/100){ const gross=edge*100; out.push({type,exp,desc,edge,gross,net:gross-o.comm*n,n}); } };
    const f2=v=>v.toFixed(2);
    for(const e of exps){ const T=Tof(e), m=ex[e], Ks=Object.keys(m).map(Number).sort((a,b)=>a-b), disc=E(-o.r/100*T);
      const Fs=[]; for(const K of Ks){ const q=m[K]; if(q.c&&q.p&&Math.abs(K/spot-1)<=0.05) Fs.push(K+E(o.r/100*T)*((q.c.bid+q.c.ask)/2-(q.p.bid+q.p.ask)/2)); }
      const F=Fs.length>=3?med(Fs):null;
      for(const K of Ks){ const q=m[K];
        if(F!=null){ const fair=disc*(F-K);
          if(q.c&&q.p){ const conv=(q.c.bid-q.p.ask)-fair, rev=fair-(q.c.ask-q.p.bid);
            if(conv>=rev) push('Parity',e,`${K} conversion: sell call @${f2(q.c.bid)}, buy put @${f2(q.p.ask)}, buy stock`,conv,2); else push('Parity',e,`${K} reversal: buy call @${f2(q.c.ask)}, sell put @${f2(q.p.bid)}, short stock`,rev,2); }
          if(q.c) push('Floor',e,`${K} call offered at ${f2(q.c.ask)}, below its floor ${f2(fair)}`,fair-q.c.ask,1);
          if(q.p) push('Floor',e,`${K} put offered at ${f2(q.p.ask)}, below its floor ${f2(-fair)}`,-fair-q.p.ask,1); } }
      for(const k of ['c','p']){ const A=Ks.filter(K=>m[K][k]);
        for(let i=0;i+1<A.length;i++){ const lo=A[i],hi=A[i+1],a=m[lo][k],b=m[hi][k],w=hi-lo, nm=k==='c'?'call':'put';
          if(k==='c'){ push('Strike order',e,`${hi} ${nm} bid ${f2(b.bid)} is above ${lo} ${nm} ask ${f2(a.ask)}: buy ${lo}, sell ${hi}`,b.bid-a.ask,2);
            push('Spread > width',e,`sell ${lo} ${nm} @${f2(a.bid)}, buy ${hi} @${f2(b.ask)} for more than the ${f2(w)} width`,a.bid-b.ask-w,2); }
          else { push('Strike order',e,`${lo} ${nm} bid ${f2(a.bid)} is above ${hi} ${nm} ask ${f2(b.ask)}: buy ${hi}, sell ${lo}`,a.bid-b.ask,2);
            push('Spread > width',e,`sell ${hi} ${nm} @${f2(b.bid)}, buy ${lo} @${f2(a.ask)} for more than the ${f2(w)} width`,b.bid-a.ask-w,2); } }
        for(let i=0;i+2<A.length;i++){ const k1=A[i],k2=A[i+1],k3=A[i+2]; if(Math.abs((k2-k1)-(k3-k2))>1e-6) continue;
          push('Butterfly',e,`${k1}/${k2}/${k3} ${k==='c'?'call':'put'} fly: buy wings @${f2(m[k1][k].ask)}+${f2(m[k3][k].ask)}, sell 2 body @${f2(m[k2][k].bid)}`,2*m[k2][k].bid-m[k1][k].ask-m[k3][k].ask,4); } } }
    for(let j=0;j+1<exps.length;j++){ const e1=exps[j],e2=exps[j+1]; for(const K of Object.keys(ex[e1])){ if(!ex[e2][K]) continue; for(const k of ['c','p']){ const a=ex[e1][K][k],b=ex[e2][K][k]; if(a&&b) push('Calendar',e1+' → '+e2,`${K} ${k==='c'?'call':'put'}: sell near @${f2(a.bid)}, buy far @${f2(b.ask)}`,a.bid-b.ask,2); } } }
    out.sort((a,b)=>b.net-a.net);
    for(const e of exps){ const m=ex[e]; for(const k of ['c','p']){ const A=Object.keys(m).map(Number).sort((a,b)=>a-b).filter(K=>m[K][k]&&m[K][k].iv>0.01&&m[K][k].iv<3&&(k==='c'?K>=spot:K<=spot));
      for(let i=0;i<A.length;i++){ const nb=[]; for(let d=-2;d<=2;d++){ if(d&&A[i+d]!=null) nb.push(m[A[i+d]][k].iv); } if(nb.length<3) continue; const base=med(nb), dev=(m[A[i]][k].iv-base)*100;
        if(Math.abs(dev)>=o.ivThr) soft.push({exp:e,k,K:A[i],iv:m[A[i]][k].iv*100,base:base*100,dev,bid:m[A[i]][k].bid,ask:m[A[i]][k].ask}); } } }
    soft.sort((a,b)=>Math.abs(b.dev)-Math.abs(a.dev));
    return {found:out,soft,st};
  },
  pair(a,b,n){ const mb=new Map(b.map(r=>[r[0],r[4]])), x=[]; for(const r of a){ const v=mb.get(r[0]); if(v&&r[4]) x.push({d:r[0],a:r[4],b:v,ratio:r[4]/v}); }
    const w=x.slice(-n); if(w.length<Math.min(n,20)) return null; const rs=w.map(p=>p.ratio), mean=rs.reduce((p,q)=>p+q,0)/rs.length,
      sd=Math.sqrt(rs.reduce((p,q)=>p+(q-mean)*(q-mean),0)/(rs.length-1)), last=rs[rs.length-1];
    const ra=[],rb=[]; for(let i=1;i<w.length;i++){ ra.push(Math.log(w[i].a/w[i-1].a)); rb.push(Math.log(w[i].b/w[i-1].b)); }
    const ma=ra.reduce((p,q)=>p+q,0)/ra.length, mb2=rb.reduce((p,q)=>p+q,0)/rb.length; let sab=0,saa=0,sbb=0; for(let i=0;i<ra.length;i++){ sab+=(ra[i]-ma)*(rb[i]-mb2); saa+=(ra[i]-ma)**2; sbb+=(rb[i]-mb2)**2; }
    return {n:w.length,last,mean,sd,z:sd?(last-mean)/sd:0,dev:(last/mean-1)*100,corr:sab/Math.sqrt(saa*sbb),asof:w[w.length-1].d}; }
};
window.ARBMATH=M;
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const css=document.createElement('link'); css.rel='stylesheet'; css.href='arb.css'; document.head.appendChild(css);
const num=id=>{ const e=$(id); return e?parseFloat(e.value):NaN; };
const fm=(v,d=2)=>isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
const usd=v=>isFinite(v)?(v<0?'-':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'–';
const ok=(...v)=>v.every(x=>isFinite(x));
const row=(k,v,c)=>`<tr><td>${k}</td><td class="${c||''}">${v}</td></tr>`;
const field=(id,label,val,extra)=>`<label>${label}<input id="${id}" type="number" step="any" value="${val}" ${extra||''}></label>`;

const LEARN=`<div class="arbgrid">
<div class="arbbox"><h2>Derivatives in one minute</h2><div class="arbbody">
<p>A derivative is a contract whose value depends on something else, such as a stock, an index or a bond.</p>
<p><b>Options</b> give the holder the right, not the obligation, to buy (call) or sell (put) at a set price on or before a set date.<br>
<b>Futures</b> are standardized contracts to trade at a fixed price on a future date, and they trade on an exchange.<br>
<b>Forwards</b> are the private, customized version of a future between two parties.<br>
<b>Swaps</b> are agreements to exchange cash flows or assets, and they are the most complex of the four.</p>
<p>Arbitrage uses the fact that these contracts are linked to the underlying price by exact relationships. When the market price drifts away from the relationship, you buy the cheap side, sell the rich side and hold until they converge.</p>
</div></div>
<div class="arbbox"><h2>The reality check</h2><div class="arbbody">
<p><b>Costs eat the edge.</b> These gaps are usually cents. Commissions, bid-ask spreads and slippage on a 3- or 4-leg trade often exceed the whole opportunity. The calculators here subtract them so you can see it.</p>
<p><b>Execution risk.</b> Each leg fills separately. If the market moves between fills, a "locked-in" profit can become a loss.</p>
<p><b>Early exercise.</b> QQQ and SPY options are American-style and can be exercised any time, which can break a hedge. SPX and NDX options are European-style and cash-settled.</p>
<p><b>Who wins.</b> Market makers and quant funds with fast systems and tiny costs. A 2019 case: a trader lost over $57,000 on a $5,000 account when one leg of an American-style box spread was exercised (Wikipedia, Box spread).</p>
</div></div></div>
<div class="arbbox"><h2>Arbitrage types</h2><div class="arbbody" style="padding:0"><table class="arbtbl">
<tr><th>Strategy</th><th>How it works</th><th>Main catch</th></tr>
<tr><td><b>Put-call parity (conversion / reversal)</b></td><td>For European options, call − put should equal stock − PV(strike) (adjusted for dividends). If it doesn't, trade stock + call + put to lock the gap.</td><td>3 legs, early exercise on American options, dividend and rate assumptions.</td></tr>
<tr><td><b>Box spread</b></td><td>A bull call spread plus a bear put spread on the same strikes pays exactly the strike width. Its price should equal that payoff discounted. Buying is lending, selling is borrowing, at the implied rate.</td><td>4 legs. Use European index options. Early exercise of one leg is the big risk.</td></tr>
<tr><td><b>Strike and calendar arbitrage</b></td><td>A higher-strike call should never cost more than a lower-strike call, and a later expiry should never cost less than an earlier one at the same strike. If it does, buy the cheap one and sell the rich one.</td><td>Rare, tiny, and gone in seconds.</td></tr>
<tr><td><b>Index / cash-futures basis</b></td><td>A future should trade at spot × e^((rate − dividend yield) × time). If it is richer, buy the stocks and sell the future (cash-and-carry). If cheaper, do the reverse.</td><td>Needs the whole basket and large capital. Using an ETF as a proxy adds tracking risk.</td></tr>
<tr><td><b>ETF arbitrage</b></td><td>When an ETF's price drifts from the value of its holdings (NAV), authorized participants create or redeem shares to close the gap.</td><td>Only institutions can create and redeem. Prices can go erratic when markets are stressed (e.g. Aug 24, 2015).</td></tr>
<tr><td><b>Statistical arbitrage / pairs</b></td><td>Two things that usually move together drift apart. Go long the laggard, short the leader, and profit if they converge.</td><td>Not riskless. The relationship can break permanently, and the two legs fill at different times.</td></tr>
<tr><td><b>Volatility arbitrage</b></td><td>Sell options when implied volatility looks higher than the volatility you expect, and delta-hedge with the stock.</td><td>It is a forecast of volatility, not a guaranteed gap, and hedging costs are real.</td></tr>
</table></div></div>
<div class="arbnote">Sources: <a href="https://www.strike.money/options/option-arbitrage" target="_blank" rel="noopener">Strike.money, Options arbitrage</a> · <a href="https://en.wikipedia.org/wiki/Box_spread" target="_blank" rel="noopener">Wikipedia, Box spread</a> · <a href="https://www.supermoney.com/encyclopedia/index-arbitrage" target="_blank" rel="noopener">SuperMoney, Index arbitrage</a> · <a href="https://www.angelone.in/knowledge-center/share-market/statistical-arbitrage" target="_blank" rel="noopener">Angel One, Statistical arbitrage</a> · <a href="https://www.economicsonline.co.uk/managing_the_economy/types-of-financial-derivatives-a-short-guide.html/" target="_blank" rel="noopener">Economics Online, Types of derivatives</a>. Educational only, not a recommendation.</div>`;

const PARITY=`<div class="arbgrid"><div class="arbbox"><h2>Put-call parity <small>conversion / reversal</small></h2>
<div class="arbf">${field('paS','Stock price',100)}${field('paK','Strike',100)}${field('paR','Rate % / yr',4)}${field('paT','Days to expiry',30)}${field('paD','Dividends to expiry ($)',0)}${field('paC','Call price',2.60)}${field('paP','Put price',2.20)}${field('paComm','Commission / contract ($)',0.65)}${field('paSlip','Slippage / leg ($ per share)',0.01)}
<button class="full" id="paLive">Use live QQQ spot for stock and strike</button></div>
<div class="arbout" id="paOut"></div></div>
<div class="arbbox"><h2>How to read it</h2><div class="arbbody"><p>Fair gap: <b>call − put = stock − dividends − strike × e^(−rate × time)</b>. The gap is how far the market is from that.</p>
<p><b>Gap above zero</b> means calls are rich: a <b>conversion</b> (buy stock, buy put, sell call). <b>Gap below zero</b> means puts are rich: a <b>reversal</b> (short stock, sell put, buy call).</p>
<p>The net figure subtracts 2 option commissions and slippage on 3 legs (two options plus the stock). Exact only for European options. For QQQ or SPY, early exercise can change the answer.</p></div></div></div>`;

const BOX=`<div class="arbgrid"><div class="arbbox"><h2>Box spread <small>four legs, fixed payoff</small></h2>
<div class="arbf">${field('bxK1','Lower strike',500)}${field('bxK2','Upper strike',510)}${field('bxP','Box price (net)',9.95)}${field('bxR','Compare to rate % / yr',4)}${field('bxT','Days to expiry',30)}${field('bxComm','Commission / contract ($)',0.65)}${field('bxSlip','Slippage / leg ($ per share)',0.01)}</div>
<div class="arbout" id="bxOut"></div></div>
<div class="arbbox"><h2>How to read it</h2><div class="arbbody"><p>A box pays exactly <b>upper strike − lower strike</b> at expiry, whatever the stock does. Its price should be that payoff discounted at the risk-free rate.</p>
<p>The <b>implied rate</b> is what you earn by buying the box (or pay by selling it). If it is above your comparison rate, buying beats lending at that rate. If it is below, selling it is cheap borrowing.</p>
<p>Use European-style index options (SPX, NDX). With American-style options a single exercised leg can turn a "riskless" box into a large loss.</p></div></div></div>`;

const BASIS=`<div class="arbgrid"><div class="arbbox"><h2>Futures fair value <small>cash-and-carry</small></h2>
<div class="arbf"><label class="full">Contract<select id="fbSel"><option value="SPX|ES|50">S&amp;P 500 index vs ES ($50/pt)</option><option value="NDX|NQ|20">Nasdaq-100 index vs NQ ($20/pt)</option><option value="DJI|YM|5">Dow index vs YM ($5/pt)</option></select></label>
${field('fbS','Index (cash) level',6000)}${field('fbF','Futures price',6016)}${field('fbR','Rate % / yr',4)}${field('fbQ','Dividend yield % / yr',1.3)}${field('fbT','Days to expiry',30)}${field('fbCost','Round-trip cost / contract ($)',10)}
<button class="full" id="fbLive">Fill from the app's live feed (if it has both)</button></div>
<div class="arbout" id="fbOut"></div></div>
<div class="arbbox"><h2>How to read it</h2><div class="arbbody"><p>Fair value: <b>futures = index × e^((rate − dividend yield) × time)</b>. Holding the stocks costs interest but pays dividends, and the future must match that.</p>
<p>A richer future means buy the stocks and sell the future. A cheaper one means the reverse. Real index arbitrage needs the whole basket executed together, which is why institutions with algorithms do it.</p>
<p><b>Caution:</b> if the app builds NQ, ES or YM from QQQ, SPY or DIA with a ratio (as it can when the futures feed is delayed), the "gap" you see is partly the ratio, not a real price difference.</p></div></div></div>`;

const PAIRS=`<div class="arbbox"><h2>Pairs scan <small>how stretched is the ratio of two stocks vs its recent average</small></h2>
<div class="arbf" style="grid-template-columns:repeat(5,minmax(0,1fr))"><label>Lookback<select id="prN"><option value="30">30 days</option><option value="60" selected>60 days</option><option value="120">120 days</option><option value="250">250 days</option></select></label>${'<label>Stock A<input id="prA" placeholder="e.g. NVDA" style="text-transform:uppercase"></label>'}<label>Stock B<input id="prB" placeholder="e.g. AMD" style="text-transform:uppercase"></label><label>&nbsp;<button id="prAdd">Add pair</button></label><label>&nbsp;<button id="prClr">Clear added</button></label></div>
<div class="arbscan" id="prOut"></div></div>
<div class="arbnote">z-score = (today's A÷B ratio − its average over the lookback) ÷ its standard deviation. Beyond about ±2 is stretched, not a signal. Pairs can stay apart or break for good, so size small and use a stop. Uses daily closes from the app's price feed, and only pairs it has data for are shown.</div>`;

const SCAN=`<div class="arbbox"><h2>Option mispricing scanner <small>live bid/ask through the app's data helper</small></h2>
<div class="arbf" style="grid-template-columns:repeat(4,minmax(0,1fr))"><label>Underlying<select id="scSym"><option>QQQ</option><option>SPY</option><option>IWM</option><option value="^SPX">SPX</option></select></label><label>Expirations<select id="scN"><option value="2">2</option><option value="4" selected>4</option><option value="6">6</option></select></label>${field('scR','Rate % / yr',4)}${field('scComm','Commission / contract ($)',0.65)}${field('scMin','Min edge ($ / contract)',1)}${field('scOI','Min open interest',10)}${field('scIV','IV outlier at or above (vol pts)',3)}<label>&nbsp;<button id="scGo">Scan now</button></label></div>
<div class="arbout" id="scStat"><span class="gy">Press Scan now. It downloads the chain, then checks every strike and expiry.</span></div><div class="arbscan" id="scOut"></div></div>
<div class="arbbox"><h2>IV outliers <small>soft flags: a strike priced off its neighbors' volatility, not a riskless gap</small></h2><div class="arbscan" id="scSoft"></div></div>
<div class="arbnote"><b>What it checks</b> (using the bid you could sell at and the ask you could buy at): <b>Parity</b> – call − put at each strike vs the chain's own implied forward, so dividends and borrow cost cancel out. <b>Floor</b> – an option offered below its minimum value. <b>Strike order</b> and <b>Spread &gt; width</b> – a higher-strike call can't cost more than a lower one, and a spread can't be worth more than its width. <b>Butterfly</b> – the middle strike can't be priced above the average of its neighbors. <b>Calendar</b> – a later expiry can't cost less than an earlier one. Net = gross minus your commission on every leg.<br><b>Read results skeptically.</b> Quotes are delayed, so most hits are stale prices or empty bids. A real one has to still be there when all legs fill at once. Parity ignores the stock leg's own spread, and QQQ and SPY options are American-style, so early exercise can explain some gaps. IV outliers are only candidates, and Yahoo's implied volatility can be unreliable far from the money.</div>`;
const SECS=[['learn','Learn',LEARN],['scan','Scanner',SCAN],['parity','Parity',PARITY],['box','Box',BOX],['basis','Basis',BASIS],['pairs','Pairs',PAIRS]];
B.addPage('arb','ARB · Arbitrage','Derivatives and arbitrage explained, with calculators that subtract trading costs so you can see whether a mispricing is real.',
`<div class="aw"><div class="arbbar"><div class="seg" id="arbSeg">${SECS.map((s,i)=>`<button data-v="${s[0]}"${i?'':' class="on"'}>${s[1]}</button>`).join('')}</div><span class="hint">Educational tools, not trade recommendations</span></div>${SECS.map((s,i)=>`<div id="arbS-${s[0]}" style="${i?'display:none':''}">${s[2]}</div>`).join('')}</div>`);

function verdict(net,gross,what){ if(!isFinite(net)) return ''; const c=net>0?'up':'dn';
  return `<div class="arbverdict"><b class="${c}">${net>0?'Positive after costs':'Not worth it after costs'}</b> – ${what} The gap is worth ${usd(gross)} per contract before costs and ${usd(net)} after. Treat anything this thin as noise until you have checked real bid/ask prices, exercise style and fills.</div>`; }
function renderParity(){ const v={S:num('paS'),K:num('paK'),r:num('paR'),T:num('paT'),D:num('paD'),C:num('paC'),P:num('paP'),comm:num('paComm')||0,slip:num('paSlip')||0};
  if(!ok(v.S,v.K,v.r,v.T,v.D,v.C,v.P)||v.T<=0){ $('paOut').innerHTML='<div class="gy">Fill in every box.</div>'; return; } const o=M.parity(v);
  $('paOut').innerHTML=`<table>${row('PV of strike',usd(o.pvK))}${row('Fair call − put',usd(o.fair))}${row('Market call − put',usd(o.mkt))}${row('Gap (market − fair)',usd(o.gap),o.gap>0?'up':'dn')}${row('Trade',o.side,'big')}${row('Gross per contract',usd(o.gross))}${row('Costs (2 option commissions + 3 legs slippage)',usd(o.cost))}${row('Net per contract',usd(o.net),o.net>0?'up big':'dn big')}</table>`+verdict(o.net,o.gross,o.side+' parity trade.'); }
function renderBox(){ const v={K1:num('bxK1'),K2:num('bxK2'),price:num('bxP'),r:num('bxR'),T:num('bxT'),comm:num('bxComm')||0,slip:num('bxSlip')||0};
  if(!ok(v.K1,v.K2,v.price,v.r,v.T)||v.T<=0||v.K2<=v.K1||v.price<=0){ $('bxOut').innerHTML='<div class="gy">Upper strike must be above lower, and price and days must be positive.</div>'; return; } const o=M.box(v);
  $('bxOut').innerHTML=`<table>${row('Payoff at expiry (strike width)',usd(o.W))}${row('Payoff discounted at your rate',usd(o.pv))}${row('Implied annual rate',fm(o.implied,2)+'%','big')}${row('Edge per share vs your rate',usd(o.edge),o.edge>0?'up':'dn')}${row('Trade',o.side,'big')}${row('Gross per contract',usd(o.gross))}${row('Costs (4 commissions + 4 legs slippage)',usd(o.cost))}${row('Net per contract',usd(o.net),o.net>0?'up big':'dn big')}</table>`+verdict(o.net,o.gross,o.side+'.'); }
function renderBasis(){ const mult=parseFloat(($('fbSel').value.split('|')[2])); const v={S:num('fbS'),F:num('fbF'),r:num('fbR'),q:num('fbQ'),T:num('fbT'),mult,cost:num('fbCost')||0};
  if(!ok(v.S,v.F,v.r,v.q,v.T)||v.T<=0){ $('fbOut').innerHTML='<div class="gy">Fill in every box.</div>'; return; } const o=M.basis(v);
  $('fbOut').innerHTML=`<table>${row('Fair futures price',fm(o.fair))}${row('Market futures price',fm(v.F))}${row('Difference (points)',fm(o.diff),o.diff>0?'up':'dn')}${row('Difference (%)',fm(o.pct,3)+'%')}${row('Trade',o.side,'big')}${row('Gross per contract',usd(o.gross))}${row('Round-trip cost',usd(v.cost))}${row('Net per contract',usd(o.net),o.net>0?'up big':'dn big')}</table>`+verdict(o.net,o.gross,'Index-futures basis.'); }
const PRE=[['SPY','QQQ'],['QQQ','DIA'],['SPY','DIA'],['NVDA','AMD'],['AAPL','MSFT'],['GOOGL','META'],['MU','NVDA'],['AVGO','QCOM'],['TSM','ASML'],['RTX','LMT'],['BA','RTX'],['UPS','FDX'],['ETN','EMR'],['AMZN','MSFT']];
let added=[]; try{ added=JSON.parse(localStorage.getItem('arb.pairs')||'[]'); }catch(e){}
const saveAdded=()=>{ try{ localStorage.setItem('arb.pairs',JSON.stringify(added)); }catch(e){} };
function renderPairs(){ const n=+$('prN').value, rows=[]; const D=B.daily;
  for(const [a,b] of [...PRE,...added]){ const da=D(a), db=D(b); if(!da||!db) continue; const o=M.pair(da,db,n); if(o) rows.push({a,b,o}); }
  rows.sort((x,y)=>Math.abs(y.o.z)-Math.abs(x.o.z));
  $('prOut').innerHTML=rows.length?`<table><thead><tr><th>A</th><th>B</th><th>A÷B now</th><th>Average</th><th>vs avg</th><th>z-score</th><th>Correlation</th><th>Idea if it reverts</th></tr></thead><tbody>${rows.map(r=>{ const o=r.o, hot=Math.abs(o.z)>=2;
    return `<tr class="${hot?'hot':''}"><td>${r.a}</td><td>${r.b}</td><td>${fm(o.last,4)}</td><td>${fm(o.mean,4)}</td><td class="${o.dev>0?'up':'dn'}">${fm(o.dev,1)}%</td><td class="${hot?'up':''}">${fm(o.z,2)}</td><td>${fm(o.corr,2)}</td><td style="text-align:left">${hot?(o.z>0?`short ${r.a} / long ${r.b}`:`long ${r.a} / short ${r.b}`):'<span class="gy">not stretched</span>'}</td></tr>`; }).join('')}</tbody></table>`
    :'<div class="arbnote">No pairs have data in the price feed yet. Add two tickers that are in your universe.</div>'; }

const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const HELPER='http://127.0.0.1:47653';
async function runScan(){
  const sym=$('scSym').value, n=$('scN').value; $('scStat').innerHTML='<span class="gy">Downloading the chain… this can take 10–20 seconds.</span>'; $('scOut').innerHTML=''; $('scSoft').innerHTML='';
  let j; try{ const r=await fetch(`${HELPER}/chain?sym=${encodeURIComponent(sym)}&n=${n}`); j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status)); }
  catch(e){ $('scStat').innerHTML=`<div class="arbverdict"><b class="dn">Could not get the chain</b> – ${esc(e.message)}. The scanner reads quotes through the app's data helper. Restart the updater (restart_auto_update.bat) so it loads the new chain endpoint, then try again.</div>`; return; }
  const res=M.scan(j.rows,j.spot,{r:num('scR'),comm:num('scComm')||0,minEdge:num('scMin')||0,minOI:num('scOI')||0,ivThr:num('scIV')||3}), st=res.st;
  const when=j.fetched?new Date(j.fetched*1000).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'';
  const closed=st.rows&&st.withBid/st.rows<0.3;
  $('scStat').innerHTML=`<table>${row(esc(j.sym)+' spot',fm(j.spot))}${row('Contracts downloaded',st.rows+' across '+st.exps+' expirations')}${row('With a usable two-sided quote',st.valid+' ('+fm(st.rows?st.valid/st.rows*100:0,0)+'%)')}${row('Crossed quotes (bid above ask)',st.crossed,st.crossed?'dn':'')}${row('Fetched',when)}</table>`+
    (closed?'<div class="arbverdict"><b class="dn">Most contracts have no bid right now</b> – the market is probably closed, so anything below is not meaningful. Run it during market hours.</div>':'')+
    `<div class="arbverdict"><b>${res.found.length?res.found.length+' possible violation'+(res.found.length>1?'s':''):'Nothing found'}</b> – ${res.found.length?'check each against live prices before trusting it.':'that is the normal result for a liquid chain once spreads are counted.'}</div>`;
  $('scOut').innerHTML=res.found.length?`<table><thead><tr><th>Check</th><th>Expiry</th><th>What the quotes say</th><th>Gross / contract</th><th>Legs</th><th>Net after commission</th></tr></thead><tbody>${res.found.slice(0,60).map(t=>`<tr class="${t.net>0?'hot':''}"><td>${t.type}</td><td>${esc(t.exp)}</td><td style="text-align:left">${esc(t.desc)}</td><td>${usd(t.gross)}</td><td>${t.n}</td><td class="${t.net>0?'up':'dn'}">${usd(t.net)}</td></tr>`).join('')}</tbody></table>`:'';
  $('scSoft').innerHTML=res.soft.length?`<table><thead><tr><th>Expiry</th><th>Side</th><th>Strike</th><th>Bid / Ask</th><th>IV</th><th>Neighbors</th><th>Difference</th></tr></thead><tbody>${res.soft.slice(0,40).map(t=>`<tr><td>${esc(t.exp)}</td><td>${t.k==='c'?'call':'put'}</td><td>${t.K}</td><td>${fm(t.bid)} / ${fm(t.ask)}</td><td>${fm(t.iv,1)}%</td><td>${fm(t.base,1)}%</td><td class="${t.dev>0?'up':'dn'}">${t.dev>0?'+':''}${fm(t.dev,1)} pts ${t.dev>0?'(rich)':'(cheap)'}</td></tr>`).join('')}</tbody></table>`:'<div class="arbnote">No strikes stand out from their neighbors at this threshold.</div>';
}
function show(v){ SECS.forEach(s=>{ const e=$('arbS-'+s[0]); if(e) e.style.display=s[0]===v?'':'none'; }); document.querySelectorAll('#arbSeg button').forEach(b=>b.classList.toggle('on',b.dataset.v===v)); if(v==='pairs') renderPairs(); }
function wire(){
  $('arbSeg').onclick=e=>{ const b=e.target.closest('button'); if(b) show(b.dataset.v); };
  ['paS','paK','paR','paT','paD','paC','paP','paComm','paSlip'].forEach(i=>$(i).oninput=renderParity);
  ['bxK1','bxK2','bxP','bxR','bxT','bxComm','bxSlip'].forEach(i=>$(i).oninput=renderBox);
  ['fbS','fbF','fbR','fbQ','fbT','fbCost'].forEach(i=>$(i).oninput=renderBasis); $('fbSel').onchange=renderBasis;
  $('prN').onchange=renderPairs; $('scGo').onclick=runScan;
  $('paLive').onclick=()=>{ const q=B.liveQ&&B.liveQ('QQQ'); if(!q){ $('paOut').innerHTML='<div class="gy">No live QQQ price yet.</div>'; return; } $('paS').value=q.last.toFixed(2); $('paK').value=Math.round(q.last); renderParity(); };
  $('fbLive').onclick=()=>{ const [i,f]=$('fbSel').value.split('|'), a=B.liveQ&&B.liveQ(i), b=B.liveQ&&B.liveQ(f);
    if(!a||!b){ $('fbOut').innerHTML=`<div class="gy">The live feed has no ${!a?i:f} price. Type the levels in by hand from your broker.</div>`; return; } $('fbS').value=a.last.toFixed(2); $('fbF').value=b.last.toFixed(2); renderBasis(); };
  $('prAdd').onclick=()=>{ const a=$('prA').value.trim().toUpperCase(), b=$('prB').value.trim().toUpperCase(); if(!a||!b||a===b) return; if(!B.daily(a)||!B.daily(b)){ $('prOut').insertAdjacentHTML('afterbegin',`<div class="arbnote">No price data for ${B.daily(a)?b:a} in the app's feed.</div>`); return; } added.push([a,b]); saveAdded(); $('prA').value=''; $('prB').value=''; renderPairs(); };
  $('prClr').onclick=()=>{ added=[]; saveAdded(); renderPairs(); };
}
wire();
function render(){ renderParity(); renderBox(); renderBasis(); const s=document.querySelector('#arbSeg button.on'); if(s&&s.dataset.v==='pairs') renderPairs(); }
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 5h9M8 2l3 3-3 3M14 11H5M8 8l-3 3 3 3"/></svg>';
B.TABMAP.ARB='arb'; B.TABMAP.ARBITRAGE='arb'; B.SUG.push(['ARB','arbitrage + derivatives']);
B.addTab('arb','ARB · Arbitrage','[data-tab="journal"]',IC);
if(B.SFK&&!B.SFK.includes('arb')) B.SFK.push('arb');
B.PAGE_RENDER.arb=render;
})();
