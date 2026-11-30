/* DESK2 options: OPT (IV rank, term structure, skew, unusual activity, OI change, payoff builder) and GEXPLUS (flip history, 0DTE panel, dealer positioning). */
(function(){
'use strict';
const D=window.D2, B=window.BB; if(!D||!B) return;
const {$,esc,LS,nf,pc,cl,money,plot,bs,chain,etParts,isWeekday}=D;
const GRN='#3dff7a', RED='#ff3b30', AMB='#ff9f1a', YEL='#ffd400', BLU='#33a1ff', PUR='#c77dff', DIM='#a8690f';

/* ============================================================ OPT */
const O={sym:LS.get('d2.op.sym','QQQ'),n:LS.get('d2.op.n',6),view:LS.get('d2.op.view','iv'),data:null,hv:null,skewExp:null,uMinVol:LS.get('d2.op.uvol',300),uMinRatio:LS.get('d2.op.urat',0.5),uMinPrem:LS.get('d2.op.uprem',25000),uSort:'prem',oiSide:'tot'};
const P={legs:LS.get('d2.legs',[]),pexp:null,preset:''};
const today=()=>etParts().date;
const iso=d=>d.toISOString().slice(0,10);

function parse(j){ const spot=j.spot, now=Date.now(), by={};
  j.rows.forEach(r=>{ const t=r[1], bid=r[3], ask=r[4], last=r[5], iv=r[6], vol=r[7], oi=r[8]; const e=by[r[0]]||(by[r[0]]={exp:r[0],dte:Math.max(.3,(new Date(r[0]+'T21:00:00Z')-now)/864e5),c:[],p:[]});
    const mid=(bid>0&&ask>0)?(bid+ask)/2:(last>0?last:null); (t==='c'?e.c:e.p).push({exp:r[0],t,k:r[2],bid,ask,last,iv:(iv>0.01?iv:null),vol:vol||0,oi:oi||0,mid}); });
  const exps=Object.values(by).sort((a,b)=>a.exp<b.exp?-1:1);
  exps.forEach(e=>{ e.c.sort((a,b)=>a.k-b.k); e.p.sort((a,b)=>a.k-b.k); e.T=e.dte/365;
    const ks=e.c.map(x=>x.k).filter(k=>e.p.some(p=>p.k===k)); let best=null; ks.forEach(k=>{ if(best==null||Math.abs(k-spot)<Math.abs(best-spot)) best=k; });
    e.atmK=best; const c=e.c.find(x=>x.k===best), p=e.p.find(x=>x.k===best); e.atmC=c; e.atmP=p;
    const ivs=[c&&c.iv,p&&p.iv].filter(v=>v>0); e.iv=ivs.length?ivs.reduce((a,b)=>a+b,0)/ivs.length:null;
    e.straddle=(c&&c.mid!=null&&p&&p.mid!=null)?c.mid+p.mid:null; e.move=e.straddle!=null?e.straddle/spot*100:null; e.sig=e.iv!=null?e.iv*Math.sqrt(e.T)*100:null;
    e.coi=e.c.reduce((a,x)=>a+x.oi,0); e.poi=e.p.reduce((a,x)=>a+x.oi,0); e.cvol=e.c.reduce((a,x)=>a+x.vol,0); e.pvol=e.p.reduce((a,x)=>a+x.vol,0); });
  return {sym:j.sym,spot,fetched:j.fetched,exps}; }
function iv30(d){ const E=d.exps.filter(e=>e.iv!=null); if(!E.length) return null; let a=null,b=null; for(const e of E){ if(e.dte<=30) a=e; if(e.dte>=30&&!b) b=e; } if(a&&b&&a!==b){ const w1=a.iv*a.iv*a.T, w2=b.iv*b.iv*b.T, f=(30-a.dte)/(b.dte-a.dte); return Math.sqrt((w1+(w2-w1)*f)/(30/365)); } return (a||b).iv; }
function ivAtDelta(list,target){ list=list.filter(x=>x.iv>0).sort((x,y)=>x.ad-y.ad); for(let i=1;i<list.length;i++){ const p=list[i-1], q=list[i]; if(p.ad<=target&&q.ad>=target){ const f=(target-p.ad)/((q.ad-p.ad)||1); return p.iv+(q.iv-p.iv)*f; } } return null; }
function skewStats(e,spot){ const mk=arr=>arr.filter(x=>x.iv>0).map(x=>({k:x.k,iv:x.iv,ad:Math.abs(bs(x.t,spot,x.k,e.T,x.iv).delta)})); const c=mk(e.c), p=mk(e.p), c25=ivAtDelta(c,.25), p25=ivAtDelta(p,.25);
  return {c25,p25,rr:(c25!=null&&p25!=null)?(c25-p25)*100:null,fly:(c25!=null&&p25!=null&&e.iv!=null)?((c25+p25)/2-e.iv)*100:null,atm:e.iv}; }
function pickExp(d,days){ let b=null; d.exps.forEach(e=>{ if(e.iv!=null&&(b==null||Math.abs(e.dte-days)<Math.abs(b.dte-days))) b=e; }); return b; }
function store(d){ const sym=d.sym, t=today();
  const h=LS.get('d2.iv.'+sym,{}), v=iv30(d); if(v!=null){ h[t]=Math.round(v*10000)/100; const ks=Object.keys(h).sort(); while(ks.length>450) delete h[ks.shift()]; LS.set('d2.iv.'+sym,h); }
  const sk=LS.get('d2.skew.'+sym,{}), e=pickExp(d,30); if(e){ const s=skewStats(e,d.spot); if(s.rr!=null){ sk[t]={rr:Math.round(s.rr*100)/100,fly:s.fly==null?null:Math.round(s.fly*100)/100}; LS.set('d2.skew.'+sym,sk); } }
  const oiS=LS.get('d2.oi.'+sym,{snaps:{}}); const snap={spot:d.spot,oi:{}}; d.exps.forEach(e=>{ [['c',e.c],['p',e.p]].forEach(([t2,arr])=>arr.forEach(x=>{ if(x.oi>0&&Math.abs(x.k/d.spot-1)<=.15) snap.oi[e.exp+'|'+t2+'|'+x.k]=x.oi; })); });
  oiS.snaps[t]=snap; const ks=Object.keys(oiS.snaps).sort(); while(ks.length>6) delete oiS.snaps[ks.shift()]; LS.set('d2.oi.'+sym,oiS); }
function hvOf(rows,n){ if(!rows||rows.length<n+2) return null; const c=rows.map(r=>r[4]).slice(-(n+1)), r=[]; for(let i=1;i<c.length;i++) r.push(Math.log(c[i]/c[i-1])); const m=r.reduce((a,b)=>a+b,0)/r.length, v=r.reduce((a,b)=>a+(b-m)*(b-m),0)/(r.length-1); return Math.sqrt(v*252); }
function rankOf(arr,v){ const a=arr.filter(x=>x!=null); if(a.length<2||v==null) return null; const lo=Math.min(...a), hi=Math.max(...a); return {rank:hi>lo?(v-lo)/(hi-lo)*100:null,pct:a.filter(x=>x<v).length/a.length*100,lo,hi,n:a.length}; }

const opHtml=`<div class="d2w"><div class="d2bar"><b>SYMBOL</b><input id="opSym" spellcheck="false" maxlength="10"><label>Expiries <select id="opN"><option>3</option><option>4</option><option>6</option><option>8</option></select></label><button class="primary" id="opGo">Load chain</button>
<div class="d2seg" id="opView"><button data-v="iv">IV · Term</button><button data-v="skew">Skew</button><button data-v="unusual">Unusual</button><button data-v="oi">OI change</button><button data-v="payoff">Payoff</button></div><span class="d2stat" id="opStat"></span></div>
<div id="opBody"><div class="d2box"><div class="d2note">Type a ticker and press Load chain. Quotes come from Yahoo through the local data helper, so they are delayed and some contracts have no price.</div></div></div></div>`;
D.addPageTab('optlab','OPT','OPT · Options lab','IV rank, term structure, skew, unusual activity, open-interest change and a multi-leg payoff builder for any optionable ticker.',opHtml,'[data-tab="swing"]',()=>{ if(!O.data&&!O.loading) optLoad(); else optRender(); });
function stat(msg,err){ const e=$('opStat'); if(e){ e.textContent=msg||''; e.className='d2stat'+(err?' err':''); } }
$('opSym').value=O.sym; $('opN').value=String(O.n);
$('opGo').onclick=()=>{ O.sym=($('opSym').value||'QQQ').trim().toUpperCase(); O.n=+$('opN').value; LS.set('d2.op.sym',O.sym); LS.set('d2.op.n',O.n); optLoad(); };
$('opSym').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') $('opGo').click(); });
$('opView').querySelectorAll('button').forEach(b=>b.onclick=()=>{ O.view=b.dataset.v; LS.set('d2.op.view',O.view); optRender(); });
function optLoad(){ O.loading=true; stat('Loading '+O.sym+' option chain …');
  chain(O.sym,O.n).then(j=>{ O.data=parse(j); O.loading=false; O.hv=null; try{ store(O.data); }catch(e){ console.error(e); } stat(O.sym+' · '+O.data.exps.length+' expiries · spot '+nf(O.data.spot)+' · quotes '+new Date(O.data.fetched*1000).toLocaleTimeString()+' (delayed)'); if(!O.skewExp||!O.data.exps.some(e=>e.exp===O.skewExp)){ const e=pickExp(O.data,30); O.skewExp=e?e.exp:O.data.exps[0].exp; } P.pexp=null; optRender();
    if(window.BBRows) BBRows(O.sym).then(rows=>{ O.hv={rows}; if(O.view==='iv') optRender(); }).catch(()=>{}); })
   .catch(e=>{ O.loading=false; stat(e.message,true); }); }
function optRender(){ if($('opView')) $('opView').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===O.view)); const body=$('opBody'); if(!body) return; if(!O.data){ return; } ({iv:vIV,skew:vSkew,unusual:vUnusual,oi:vOI,payoff:vPayoff})[O.view](body); }

/* ---- IV + term ---- */
function vIV(body){ const d=O.data, ex=d.exps, v30=iv30(d), hist=LS.get('d2.iv.'+d.sym,{}), hk=Object.keys(hist).sort(), hv=O.hv&&O.hv.rows;
  const hv20=hv?hvOf(hv.rows||hv,20):null, hv60=hv?hvOf(hv.rows||hv,60):null; const rows=hv?(hv.rows||hv):null;
  let hvSeries=[]; if(rows&&rows.length>300){ for(let i=rows.length-252;i<rows.length;i++){ hvSeries.push(hvOf(rows.slice(0,i+1),20)); } }
  const ownR=rankOf(hk.map(k=>hist[k]/100),v30), hvR=rankOf(hvSeries,v30);
  body.innerHTML=`<div class="d2grid"><div class="d2box"><h2>Volatility snapshot · ${esc(d.sym)}</h2><div class="d2kv" id="opKv"></div><div class="d2note" id="opIvNote"></div></div>
   <div class="d2box"><h2>Term structure (at-the-money IV)</h2><div id="opTerm" style="height:300px"></div></div>
   <div class="d2box"><h2>Expected move by expiry</h2><div class="d2scroll"><table id="opMove"></table></div><div class="d2note">Straddle move = at-the-money call + put price as a % of the stock price (the market's own estimate of the typical move). 1σ range uses the implied volatility; about 68% of outcomes should land inside it.</div></div>
   <div class="d2box"><h2>30-day IV history (saved every time you load this ticker)</h2><div id="opHist" style="height:260px"></div></div></div>`;
  const kv=[['Spot',nf(d.spot)],['30-day IV',v30!=null?nf(v30*100,1)+'%':'–'],['Front-expiry IV',ex[0]&&ex[0].iv!=null?nf(ex[0].iv*100,1)+'%':'–'],['Realized vol 20d',hv20!=null?nf(hv20*100,1)+'%':'–'],['Realized vol 60d',hv60!=null?nf(hv60*100,1)+'%':'–'],
   ['IV − realized (20d)',(v30!=null&&hv20!=null)?pc((v30-hv20)*100,1).replace('%',' pts'):'–'],['IV rank (own history)',ownR&&ownR.n>=20&&ownR.rank!=null?nf(ownR.rank,0)+' / 100':'building ('+hk.length+' day'+(hk.length===1?'':'s')+')'],['IV percentile (own)',ownR&&ownR.n>=20?nf(ownR.pct,0)+'%':'building'],
   ['IV vs 1-yr realized range',hvR&&hvR.rank!=null?nf(Math.max(0,Math.min(100,hvR.rank)),0)+' / 100':'–']];
  $('opKv').innerHTML=kv.map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
  $('opIvNote').innerHTML='IV rank needs a few weeks of your own saved snapshots, so open this tab once a day. Until then, <b>IV vs 1-yr realized range</b> shows where today\'s 30-day IV sits between the lowest and highest 20-day realized volatility of the past year (0 = calm, 100 = wildest).'+(hvR&&v30!=null&&hvR.hi<v30?' Today\'s IV is above anything realized this year.':'');
  plot('opTerm',[{x:ex.filter(e=>e.iv!=null).map(e=>e.dte),y:ex.filter(e=>e.iv!=null).map(e=>e.iv*100),text:ex.filter(e=>e.iv!=null).map(e=>e.exp),type:'scatter',mode:'lines+markers',line:{color:AMB,width:2},marker:{size:8,color:YEL},hovertemplate:'%{text} (%{x:.0f} days): %{y:.1f}%<extra></extra>',name:'ATM IV'}].concat(hv20!=null?[{x:[0,Math.max(...ex.map(e=>e.dte))],y:[hv20*100,hv20*100],type:'scatter',mode:'lines',line:{color:BLU,dash:'dot',width:1},name:'Realized 20d',hoverinfo:'skip'}]:[]),{xaxis:{title:'Days to expiry'},yaxis:{title:'Implied volatility %'}});
  $('opMove').innerHTML='<thead><tr><th>Expiry</th><th class="num">Days</th><th class="num">ATM IV</th><th class="num">Straddle</th><th class="num">Move %</th><th class="num">1σ low</th><th class="num">1σ high</th><th class="num">Put/call OI</th></tr></thead><tbody>'+ex.map(e=>`<tr><td>${e.exp}</td><td class="num">${nf(e.dte,0)}</td><td class="num">${e.iv!=null?nf(e.iv*100,1)+'%':'–'}</td><td class="num">${e.straddle!=null?nf(e.straddle):'–'}</td><td class="num">${e.move!=null?'±'+nf(e.move,2)+'%':'–'}</td><td class="num dn">${e.sig!=null?nf(d.spot*(1-e.sig/100)):'–'}</td><td class="num up">${e.sig!=null?nf(d.spot*(1+e.sig/100)):'–'}</td><td class="num">${e.coi?nf(e.poi/e.coi,2):'–'}</td></tr>`).join('')+'</tbody>';
  if(hk.length>=2) plot('opHist',[{x:hk,y:hk.map(k=>hist[k]),type:'scatter',mode:'lines+markers',line:{color:AMB,width:1.6},marker:{size:5,color:YEL},name:'30-day IV %'}],{yaxis:{title:'IV %'}});
  else $('opHist').innerHTML='<div class="d2note" style="padding:20px">Only '+hk.length+' snapshot saved so far. Load this ticker on other days to build the history.</div>'; }

/* ---- skew ---- */
function vSkew(body){ const d=O.data, e=d.exps.find(x=>x.exp===O.skewExp)||d.exps[0], sk=LS.get('d2.skew.'+d.sym,{}), sk2=Object.keys(sk).sort();
  body.innerHTML=`<div class="d2bar"><label>Expiry <select id="skE">${d.exps.map(x=>`<option value="${x.exp}" ${x.exp===e.exp?'selected':''}>${x.exp} (${nf(x.dte,0)}d)</option>`).join('')}</select></label></div>
   <div class="d2grid"><div class="d2box"><h2>Volatility smile · ${esc(e.exp)}</h2><div id="skCh" style="height:340px"></div><div class="d2note">Puts shown below the stock price and calls above it (the liquid side). Equity indexes normally show higher IV on downside puts: that is the skew.</div></div>
   <div class="d2box"><h2>Skew numbers</h2><div class="d2kv" id="skKv"></div><div class="d2note" id="skNote"></div><h3>25-delta risk reversal over time (30-day)</h3><div id="skHist" style="height:200px"></div></div></div>`;
  $('skE').onchange=ev=>{ O.skewExp=ev.target.value; vSkew(body); };
  const s=skewStats(e,d.spot), spot=d.spot, pts=[...e.p.filter(x=>x.k<=spot&&x.iv).map(x=>({k:x.k,iv:x.iv,t:'p'})),...e.c.filter(x=>x.k>spot&&x.iv).map(x=>({k:x.k,iv:x.iv,t:'c'}))].filter(x=>Math.abs(x.k/spot-1)<=.2).sort((a,b)=>a.k-b.k);
  plot('skCh',[{x:pts.map(x=>x.k),y:pts.map(x=>x.iv*100),type:'scatter',mode:'lines+markers',line:{color:AMB,width:1.8},marker:{size:5,color:pts.map(x=>x.t==='p'?RED:GRN)},hovertemplate:'%{x}: %{y:.1f}%<extra></extra>',name:'IV'},{x:[spot,spot],y:[Math.min(...pts.map(x=>x.iv*100))||0,Math.max(...pts.map(x=>x.iv*100))||1],type:'scatter',mode:'lines',line:{color:YEL,dash:'dot',width:1},name:'Spot',hoverinfo:'skip'}],{xaxis:{title:'Strike'},yaxis:{title:'Implied volatility %'}});
  const f=v=>v==null?'–':nf(v*100,1)+'%';
  $('skKv').innerHTML=[['ATM IV',f(s.atm)],['25Δ put IV',f(s.p25)],['25Δ call IV',f(s.c25)],['Risk reversal (call − put)',s.rr!=null?nf(s.rr,1)+' pts':'–'],['Butterfly (wings − ATM)',s.fly!=null?nf(s.fly,1)+' pts':'–'],['Put IV premium',(s.p25!=null&&s.atm)?nf((s.p25/s.atm-1)*100,0)+'% over ATM':'–']].map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
  $('skNote').textContent=s.rr==null?'Not enough priced options to compute the 25-delta points for this expiry.':(s.rr<-3?'Strongly negative risk reversal: the market is paying up for downside protection.':s.rr<-1?'Normal equity-style skew: puts cost more than equally far calls.':s.rr>1?'Unusual: calls are priced richer than puts (upside chasing).':'Fairly flat skew.');
  if(sk2.length>=2) plot('skHist',[{x:sk2,y:sk2.map(k=>sk[k].rr),type:'scatter',mode:'lines+markers',line:{color:AMB},marker:{size:4,color:YEL},name:'25Δ risk reversal'}],{yaxis:{title:'pts'},margin:{l:50,r:10,t:10,b:30}});
  else $('skHist').innerHTML='<div class="d2note" style="padding:14px">History starts with today\'s reading; load this ticker on other days to see it move.</div>'; }

/* ---- unusual activity ---- */
function vUnusual(body){ const d=O.data, all=[]; d.exps.forEach(e=>[...e.c,...e.p].forEach(x=>{ if(x.vol>0&&x.mid!=null) all.push(Object.assign({},x,{dte:e.dte,prem:x.vol*x.mid*100,ratio:x.oi?x.vol/x.oi:null})); }));
  body.innerHTML=`<div class="d2bar"><label>Min volume <input type="number" id="uV" value="${O.uMinVol}" min="0" step="50"></label><label>Min volume ÷ open interest <input type="number" id="uR" value="${O.uMinRatio}" min="0" step="0.25"></label><label>Min premium $ <input type="number" id="uP" value="${O.uMinPrem}" min="0" step="5000"></label><label>Sort <select id="uS"><option value="prem">Premium traded</option><option value="ratio">Volume ÷ OI</option><option value="vol">Volume</option></select></label></div>
   <div class="d2box"><h2>Unusual options activity · ${esc(d.sym)}</h2><div class="d2kv" id="uKv"></div><div class="d2scroll" style="max-height:520px"><table id="uTbl"></table></div><div class="d2note">Volume is today's contracts traded (delayed). Premium = volume × price × 100. "Bought at ask" or "sold at bid" is a guess from where the last trade printed, not a certain read of who traded. Large volume relative to open interest means new positions, not closing old ones. Hedging and spreads look unusual too, so treat this as a lead to investigate.</div></div>`;
  $('uS').value=O.uSort; const draw=()=>{ O.uMinVol=+$('uV').value||0; O.uMinRatio=+$('uR').value||0; O.uMinPrem=+$('uP').value||0; O.uSort=$('uS').value; LS.set('d2.op.uvol',O.uMinVol); LS.set('d2.op.urat',O.uMinRatio); LS.set('d2.op.uprem',O.uMinPrem);
    let rows=all.filter(x=>x.vol>=O.uMinVol&&(x.ratio==null?true:x.ratio>=O.uMinRatio)&&x.prem>=O.uMinPrem); rows.sort((a,b)=>O.uSort==='ratio'?((b.ratio||1e9)-(a.ratio||1e9)):O.uSort==='vol'?b.vol-a.vol:b.prem-a.prem);
    const cP=rows.filter(x=>x.t==='c').reduce((a,x)=>a+x.prem,0), pP=rows.filter(x=>x.t==='p').reduce((a,x)=>a+x.prem,0);
    $('uKv').innerHTML=[['Contracts flagged',rows.length],['Call premium',money(cP)],['Put premium',money(pP)],['Call share',cP+pP?nf(cP/(cP+pP)*100,0)+'%':'–']].map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
    $('uTbl').innerHTML='<thead><tr><th>Contract</th><th class="num">Strike</th><th class="num">From spot</th><th class="num">Days</th><th class="num">Volume</th><th class="num">Open int.</th><th class="num">Vol ÷ OI</th><th class="num">Price</th><th class="num">Premium</th><th class="num">IV</th><th>Print</th></tr></thead><tbody>'+(rows.slice(0,80).map(x=>{ const side=x.last==null?'':(x.ask>0&&x.last>=x.ask-.005)?'bought at ask':(x.bid>0&&x.last<=x.bid+.005)?'sold at bid':'near mid'; return `<tr><td><b class="${x.t==='c'?'up':'dn'}">${x.t==='c'?'CALL':'PUT'}</b> ${x.exp}</td><td class="num">${nf(x.k,x.k%1?2:0)}</td><td class="num ${cl(x.k-d.spot)}">${pc((x.k/d.spot-1)*100,1)}</td><td class="num">${nf(x.dte,0)}</td><td class="num">${x.vol.toLocaleString()}</td><td class="num">${x.oi.toLocaleString()}</td><td class="num">${x.ratio==null?'new':nf(x.ratio,1)+'×'}</td><td class="num">${nf(x.mid)}</td><td class="num"><b>${money(x.prem)}</b></td><td class="num">${x.iv?nf(x.iv*100,0)+'%':'–'}</td><td class="gy">${side}</td></tr>`; }).join('')||'<tr><td colspan="11" class="gy">Nothing passes these filters. Lower the minimums.</td></tr>')+'</tbody>'; };
  ['uV','uR','uP','uS'].forEach(id=>{ $(id).addEventListener('input',draw); $(id).addEventListener('keydown',e=>e.stopPropagation()); }); draw(); }

/* ---- OI change ---- */
function vOI(body){ const d=O.data, st=LS.get('d2.oi.'+d.sym,{snaps:{}}), days=Object.keys(st.snaps).sort(), t=today(), prevK=days.filter(k=>k<t).pop();
  body.innerHTML=`<div class="d2bar"><div class="d2seg" id="oiSide"><button data-v="tot">Calls + puts</button><button data-v="c">Calls</button><button data-v="p">Puts</button></div><span class="d2stat" id="oiInfo"></span></div><div class="d2grid"><div class="d2box" style="grid-column:1/-1"><h2>Open-interest change by strike and expiry</h2><div id="oiHm" style="height:420px"></div></div>
   <div class="d2box"><h2>Biggest increases</h2><div class="d2scroll"><table id="oiUp"></table></div></div><div class="d2box"><h2>Biggest decreases</h2><div class="d2scroll"><table id="oiDn"></table></div></div></div><div class="d2note">Open interest updates once a day (overnight), so this compares today's chain with the last day you loaded this ticker (${prevK||'none yet'}). Rising OI at a strike means new positions opened there. Strikes within 15% of the stock price are tracked.</div>`;
  if(!prevK){ $('oiHm').innerHTML='<div class="d2note" style="padding:24px">Today\'s open interest is saved as the baseline. Come back on another trading day and load '+esc(d.sym)+' again to see what changed.</div>'; return; }
  const prev=st.snaps[prevK], now=st.snaps[t]; $('oiInfo').textContent='Comparing '+t+' with '+prevK;
  const draw=()=>{ document.querySelectorAll('#oiSide button').forEach(b=>b.classList.toggle('on',b.dataset.v===O.oiSide)); const keys=new Set([...Object.keys(prev.oi),...Object.keys(now.oi)]), ch=[]; keys.forEach(k=>{ const [exp,tp,ks]=k.split('|'); if(O.oiSide!=='tot'&&tp!==O.oiSide) return; ch.push({exp,tp,k:+ks,d:(now.oi[k]||0)-(prev.oi[k]||0),now:now.oi[k]||0}); });
    const agg={}; ch.forEach(c=>{ const kk=c.exp+'|'+c.k; agg[kk]=(agg[kk]||0)+c.d; }); const exps=[...new Set(ch.map(c=>c.exp))].sort(), strikes=[...new Set(ch.map(c=>c.k))].sort((a,b)=>a-b);
    const z=exps.map(e=>strikes.map(k=>agg[e+'|'+k]==null?null:agg[e+'|'+k])); const m=Math.max(1,...ch.map(c=>Math.abs(c.d)));
    plot('oiHm',[{type:'heatmap',x:strikes,y:exps,z,zmin:-m,zmax:m,colorscale:[[0,'#ff3b30'],[.5,'#000'],[1,'#3dff7a']],hovertemplate:'Strike %{x}<br>%{y}<br>OI change %{z:,}<extra></extra>',colorbar:{thickness:10}}],{xaxis:{title:'Strike',type:'linear'},yaxis:{type:'category'}});
    const row=c=>`<tr><td>${c.exp}</td><td><b class="${c.tp==='c'?'up':'dn'}">${c.tp==='c'?'CALL':'PUT'}</b></td><td class="num">${nf(c.k,c.k%1?2:0)}</td><td class="num">${c.now.toLocaleString()}</td><td class="num ${cl(c.d)}">${c.d>0?'+':''}${c.d.toLocaleString()}</td></tr>`, head='<thead><tr><th>Expiry</th><th></th><th class="num">Strike</th><th class="num">OI now</th><th class="num">Change</th></tr></thead>';
    $('oiUp').innerHTML=head+'<tbody>'+ch.slice().sort((a,b)=>b.d-a.d).slice(0,12).map(row).join('')+'</tbody>'; $('oiDn').innerHTML=head+'<tbody>'+ch.slice().sort((a,b)=>a.d-b.d).slice(0,12).map(row).join('')+'</tbody>'; };
  document.querySelectorAll('#oiSide button').forEach(b=>b.onclick=()=>{ O.oiSide=b.dataset.v; draw(); }); draw(); }

/* ---- payoff builder ---- */
const saveLegs=()=>LS.set('d2.legs',P.legs);
function findC(exp,t,k){ const e=O.data&&O.data.exps.find(x=>x.exp===exp); if(!e) return null; return (t==='c'?e.c:e.p).find(x=>x.k===k)||null; }
function nearK(e,t,target){ const arr=t==='c'?e.c:e.p; let b=null; arr.forEach(x=>{ if(b==null||Math.abs(x.k-target)<Math.abs(b.k-target)) b=x; }); return b?b.k:target; }
function mkLeg(side,q,t,exp,k){ const c=t==='s'?null:findC(exp,t,k), e=O.data.exps.find(x=>x.exp===exp), dv=(e&&e.iv)||.25; return {side,q,t,exp:t==='s'?'':exp,k:t==='s'?0:k,px:t==='s'?O.data.spot:(c&&c.mid!=null?Math.round(c.mid*100)/100:0),iv:t==='s'?0:(c&&c.iv)||dv}; }
const PRESETS={'Long call':e=>[['+','c',0],],'Long put':e=>[['+','p',0]],'Bull call spread':e=>[['+','c',0],['-','c',.05]],'Bear put spread':e=>[['+','p',0],['-','p',-.05]],'Long straddle':e=>[['+','c',0],['+','p',0]],'Long strangle':e=>[['+','c',.05],['+','p',-.05]],'Iron condor':e=>[['-','p',-.05],['+','p',-.10],['-','c',.05],['+','c',.10]],'Butterfly (calls)':e=>[['+','c',-.03],['-2','c',0],['+','c',.03]],'Covered call':e=>[['+','s',0],['-','c',.05]],'Cash-secured put':e=>[['-','p',-.05]],'Protective put':e=>[['+','s',0],['+','p',-.05]]};
function loadPreset(name){ const e=O.data.exps.find(x=>x.exp===P.pexp)||pickExp(O.data,30)||O.data.exps[0], S=O.data.spot; P.pexp=e.exp; const spec=PRESETS[name]; if(!spec) return;
  P.legs=spec(e).map(([sg,t,off])=>{ const side=String(sg).startsWith('-')?-1:1, q=Math.abs(parseInt(sg,10))||1; return mkLeg(side,q,t,e.exp,t==='s'?0:nearK(e,t,S*(1+off))); }); saveLegs(); }
function calc(){ const legs=P.legs.filter(l=>l.q>0); if(!legs.length||!O.data) return null; const S0=O.data.spot, dteOf=e=>Math.max(0,(new Date(e+'T21:00:00Z')-Date.now())/864e5), opts=legs.filter(l=>l.t!=='s'), exps=opts.map(l=>l.exp).sort();
  const dT=exps.length?dteOf(exps[0]):30, ivs=opts.map(l=>l.iv).filter(v=>v>0), avgIv=ivs.length?ivs.reduce((a,b)=>a+b,0)/ivs.length:.25, sig1=avgIv*Math.sqrt(Math.max(dT,1)/365), span=Math.max(.12,Math.min(.6,4*sig1)), lo=S0*(1-span), hi=S0*(1+span), N=260;
  const val=(l,S,days)=>{ if(l.t==='s') return S; const rem=(dteOf(l.exp)-days)/365; if(rem<=1e-6) return l.t==='c'?Math.max(0,S-l.k):Math.max(0,l.k-S); return bs(l.t,S,l.k,rem,l.iv||avgIv).price; };
  const pl=(S,days)=>legs.reduce((a,l)=>a+l.side*l.q*100*(val(l,S,days)-l.px),0);
  const xs=[],yE=[],yN=[],yM=[]; for(let i=0;i<=N;i++){ const S=lo+(hi-lo)*i/N; xs.push(S); yE.push(pl(S,dT)); yN.push(pl(S,0)); yM.push(pl(S,dT/2)); }
  const cost=legs.reduce((a,l)=>a+l.side*l.q*100*l.px,0), mx=Math.max(...yE), mn=Math.min(...yE), sl=(yE[N]-yE[N-1])/((hi-lo)/N), sr=(yE[1]-yE[0])/((hi-lo)/N);
  const unlimUp=(yE[N]===mx&&sl>5)||(yE[0]===mx&&sr<-5), unlimDn=(yE[N]===mn&&sl<-5)||(yE[0]===mn&&sr>5);
  const be=[]; for(let i=1;i<=N;i++){ if((yE[i-1]<0&&yE[i]>=0)||(yE[i-1]>=0&&yE[i]<0)){ const f=-yE[i-1]/((yE[i]-yE[i-1])||1); be.push(xs[i-1]+(xs[i]-xs[i-1])*f); } }
  const T=Math.max(dT,.5)/365, s=avgIv*Math.sqrt(T), m=Math.log(S0)+(.04-.5*avgIv*avgIv)*T, cdf=x=>D.ncdf((Math.log(x)-m)/s); let pop=0;
  for(let i=0;i<N;i++){ const a=xs[i], b=xs[i+1], mid=(yE[i]+yE[i+1])/2; if(mid>0) pop+=cdf(b)-cdf(a); } if(yE[0]>0) pop+=cdf(lo); if(yE[N]>0) pop+=1-cdf(hi);
  const g={delta:0,gamma:0,theta:0,vega:0}; legs.forEach(l=>{ if(l.t==='s'){ g.delta+=l.side*l.q*100; return; } const r=bs(l.t,S0,l.k,Math.max(dteOf(l.exp),.3)/365,l.iv||avgIv), k=l.side*l.q*100; g.delta+=k*r.delta; g.gamma+=k*r.gamma; g.theta+=k*r.theta; g.vega+=k*r.vega; });
  return {xs,yE,yN,yM,cost,mx,mn,unlimUp,unlimDn,be,pop,g,dT,tExp:exps[0]||null,avgIv,S0,sig1}; }
function vPayoff(body){ const d=O.data; if(!P.pexp) P.pexp=(pickExp(d,30)||d.exps[0]).exp;
  body.innerHTML=`<div class="d2bar"><label>Start from <select id="pyPre"><option value="">Choose a strategy…</option>${Object.keys(PRESETS).map(n=>`<option>${n}</option>`).join('')}</select></label><label>Expiry <select id="pyExp">${d.exps.map(e=>`<option value="${e.exp}" ${e.exp===P.pexp?'selected':''}>${e.exp} (${nf(e.dte,0)}d)</option>`).join('')}</select></label><button id="pyAdd">+ Add leg</button><button id="pyClr">Clear</button><span class="d2stat" id="pyMsg"></span></div>
   <div class="d2box"><h2>Legs</h2><div class="d2scroll"><table class="d2legs" id="pyLegs"></table></div><div class="d2note">Prices start at the mid of the bid and ask and can be edited (use your real fill). IV is per leg and drives the "today" curve. One lot = 100 shares.</div></div>
   <div class="d2grid"><div class="d2box" style="grid-column:1/-1"><h2>Profit or loss at the first expiry, midway, and today</h2><div id="pyCh" style="height:400px"></div></div><div class="d2box"><h2>Result</h2><div class="d2kv" id="pyKv"></div></div><div class="d2box"><h2>Net Greeks (today)</h2><div class="d2kv" id="pyGk"></div><div class="d2note">Delta in shares of stock, theta in dollars per day, vega in dollars per 1 point of IV.</div></div></div>
   <div class="d2note">Probability of profit uses a lognormal price distribution with the legs' average IV and a 4% rate. It is a model estimate, not a forecast, and ignores early assignment, dividends and commissions.</div>`;
  $('pyPre').onchange=e=>{ if(e.target.value){ loadPreset(e.target.value); legsUI(); } }; $('pyExp').onchange=e=>{ P.pexp=e.target.value; };
  $('pyAdd').onclick=()=>{ const e=d.exps.find(x=>x.exp===P.pexp)||d.exps[0]; P.legs.push(mkLeg(1,1,'c',e.exp,nearK(e,'c',d.spot))); saveLegs(); legsUI(); };
  $('pyClr').onclick=()=>{ P.legs=[]; saveLegs(); legsUI(); };
  legsUI(); }
function legsUI(){ const t=$('pyLegs'); if(!t) return; const d=O.data;
  t.innerHTML='<thead><tr><th>Buy/Sell</th><th>Qty</th><th>Type</th><th>Strike</th><th>Expiry</th><th>Price</th><th>IV %</th><th class="num">Cost</th><th></th></tr></thead><tbody>'+P.legs.map((l,i)=>{ const e=d.exps.find(x=>x.exp===l.exp), arr=e?(l.t==='p'?e.p:e.c):[]; return `<tr data-i="${i}"><td><select data-f="side"><option value="1" ${l.side>0?'selected':''}>Buy</option><option value="-1" ${l.side<0?'selected':''}>Sell</option></select></td><td><input data-f="q" type="number" min="1" step="1" value="${l.q}" style="width:54px"></td>
   <td><select data-f="t"><option value="c" ${l.t==='c'?'selected':''}>Call</option><option value="p" ${l.t==='p'?'selected':''}>Put</option><option value="s" ${l.t==='s'?'selected':''}>Stock (100 sh)</option></select></td>
   <td>${l.t==='s'?'–':`<select data-f="k">${arr.filter(x=>Math.abs(x.k/d.spot-1)<=.3).map(x=>`<option value="${x.k}" ${x.k===l.k?'selected':''}>${nf(x.k,x.k%1?2:0)}</option>`).join('')}</select>`}</td>
   <td>${l.t==='s'?'–':`<select data-f="exp">${d.exps.map(x=>`<option ${x.exp===l.exp?'selected':''}>${x.exp}</option>`).join('')}</select>`}</td><td><input data-f="px" type="number" step="0.01" value="${l.px}"></td><td>${l.t==='s'?'–':`<input data-f="iv" type="number" step="0.5" value="${nf(l.iv*100,1).replace(/,/g,'')}">`}</td>
   <td class="num ${l.side>0?'dn':'up'}">${money(l.side*l.q*100*l.px)}</td><td><button data-x="${i}">✕</button></td></tr>`; }).join('')+'</tbody>';
  t.querySelectorAll('[data-f]').forEach(el=>el.addEventListener('change',ev=>{ const i=+el.closest('tr').dataset.i, l=P.legs[i], f=el.dataset.f; if(f==='side') l.side=+el.value; else if(f==='q') l.q=Math.max(1,Math.round(+el.value)||1); else if(f==='px') l.px=+el.value||0; else if(f==='iv') l.iv=(+el.value||25)/100;
    else { if(f==='t'){ l.t=el.value; if(l.t==='s'){ l.px=d.spot; l.exp=''; l.k=0; } else { if(!l.exp) l.exp=P.pexp; const e=d.exps.find(x=>x.exp===l.exp); l.k=nearK(e,l.t,l.k||d.spot); } } else if(f==='k') l.k=+el.value; else if(f==='exp'){ l.exp=el.value; const e=d.exps.find(x=>x.exp===l.exp); l.k=nearK(e,l.t,l.k); }
      if(l.t!=='s'){ const c=findC(l.exp,l.t,l.k), e=d.exps.find(x=>x.exp===l.exp); l.px=c&&c.mid!=null?Math.round(c.mid*100)/100:l.px; l.iv=(c&&c.iv)||(e&&e.iv)||l.iv; } }
    saveLegs(); legsUI(); }));
  t.querySelectorAll('[data-f]').forEach(el=>el.addEventListener('keydown',e=>e.stopPropagation()));
  t.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{ P.legs.splice(+b.dataset.x,1); saveLegs(); legsUI(); });
  const r=calc(); if(!r){ $('pyKv').innerHTML='<div><small>Add legs</small><b>–</b></div>'; $('pyGk').innerHTML=''; try{ Plotly.purge('pyCh'); }catch(e){} return; }
  const fm=v=>(v<0?'-$':'$')+Math.abs(v).toLocaleString(undefined,{maximumFractionDigits:0});
  $('pyKv').innerHTML=[[r.cost>=0?'Net debit (cost)':'Net credit',fm(Math.abs(r.cost))],['Max profit',r.unlimUp?'Unlimited':fm(r.mx)],['Max loss',r.unlimDn?'Unlimited':fm(r.mn)],['Breakeven'+(r.be.length>1?'s':''),r.be.length?r.be.map(x=>nf(x)).join(' · '):'none in range'],['Chance of profit',nf(r.pop*100,0)+'%'],['Evaluated at',r.tExp?r.tExp+' ('+nf(r.dT,0)+'d)':'30 days']].map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
  $('pyGk').innerHTML=[['Delta',nf(r.g.delta,1)],['Gamma',nf(r.g.gamma,2)],['Theta / day',fm(r.g.theta)],['Vega / IV pt',fm(r.g.vega)]].map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
  const lo=r.S0*(1-r.sig1), hi=r.S0*(1+r.sig1);
  plot('pyCh',[{x:r.xs,y:r.yE,type:'scatter',mode:'lines',name:'At expiry',line:{color:AMB,width:2.4},fill:'tozeroy',fillcolor:'rgba(255,159,26,.06)'},{x:r.xs,y:r.yM,type:'scatter',mode:'lines',name:'Midway',line:{color:BLU,width:1.4,dash:'dash'}},{x:r.xs,y:r.yN,type:'scatter',mode:'lines',name:'Today',line:{color:PUR,width:1.4,dash:'dot'}}],
   {xaxis:{title:'Stock price at the evaluation date'},yaxis:{title:'Profit / loss ($)',zeroline:true,zerolinecolor:'#ff9f1a'},shapes:[{type:'line',x0:r.S0,x1:r.S0,yref:'paper',y0:0,y1:1,line:{color:YEL,dash:'dot',width:1}},{type:'rect',x0:lo,x1:hi,yref:'paper',y0:0,y1:1,fillcolor:'rgba(51,161,255,.07)',line:{width:0}}],annotations:[{x:r.S0,yref:'paper',y:1,text:'spot',showarrow:false,font:{color:YEL,size:10}}]}); }

/* ============================================================ GEXPLUS */
const G={sym:LS.get('d2.gx.sym','QQQ')};
const FUT={QQQ:['NQ','nq'],SPY:['ES','esSpy'],SPX:['ES','esSpx'],DIA:['YM','ym'],USO:['MCL','mcl']};
const gxHtml=`<div class="d2w"><div class="d2bar"><b>FEED</b><div class="d2seg" id="gxSym"></div><span class="d2stat" id="gxStat"></span></div>
 <div class="d2grid"><div class="d2box" style="grid-column:1/-1"><h2>Dealer positioning, in plain words</h2><div class="d2say" id="gxSay"></div></div>
 <div class="d2box"><h2>Gamma by strike (all loaded expiries)</h2><div id="gxStrk" style="height:340px"></div></div>
 <div class="d2box"><h2 id="gxZH">0DTE panel</h2><div class="d2kv" id="gxZKv"></div><div id="gxZ" style="height:260px"></div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>Flip, call wall and put wall history</h2><div id="gxHist" style="height:340px"></div><div class="d2kv" id="gxHKv" style="margin-top:8px"></div><div class="d2note" id="gxHNote"></div></div></div></div>`;
D.addPageTab('gexplus','GEX+','GEX+ · Dealer positioning','Plain-language read of where dealers sit, a 0DTE panel with pin strikes and the countdown to the close, and how the flip and walls have moved day by day.',gxHtml,'[data-tab="swing"]',gxRender);
function gxFuture(sym,px){ const f=FUT[sym], L=window.LIVE, r=f&&L&&L.calib&&L.calib[f[1]]&&L.calib[f[1]].ratio; return r&&px!=null?{n:f[0],v:px*r}:null; }
const fx=(sym,px)=>{ const f=gxFuture(sym,px); return f?` (≈ ${f.n} ${Math.round(f.v).toLocaleString()})`:''; };
function gxRender(){ const L=window.LIVE; if(!$('gxSym')) return; const syms=L&&L.gex?Object.keys(L.gex):[];
  $('gxSym').innerHTML=syms.map(s=>`<button data-v="${s}" class="${s===G.sym?'on':''}">${s}</button>`).join(''); $('gxSym').querySelectorAll('button').forEach(b=>b.onclick=()=>{ G.sym=b.dataset.v; LS.set('d2.gx.sym',G.sym); gxRender(); });
  if(!syms.length){ $('gxSay').innerHTML='<p class="gy">No GEX data yet. Start the updater (restart_auto_update.bat).</p>'; return; } if(!syms.includes(G.sym)) G.sym=syms[0];
  const g=L.gex[G.sym]; $('gxStat').textContent='Levels computed '+(L.levelsAt||L.updated||'')+' from the nearest expiries ('+((g.exps||[]).join(', '))+')';
  const S=g.spot, flip=g.flip, cw=g.callWall, pw=g.putWall, net=g.net, st=g.strikes||[], pos=flip!=null?S>flip:net>0, say=[];
  say.push(`<p><b>${pos?'Positive':'Negative'}-gamma regime.</b> ${G.sym} is at ${nf(S)} and the gamma flip is ${flip!=null?nf(flip)+fx(G.sym,flip):'not found'}${flip!=null?`, so price is ${pc(Math.abs(S/flip-1)*100,2).replace('+','')} ${S>flip?'above':'below'} it`:''}. Net dealer gamma is about <b class="${cl(net)}">${net>0?'+':''}${nf(net,0)}</b> (millions of dollars per 1% move).</p>`);
  say.push(pos?'<p><b>What that usually means:</b> dealers hedge by selling rallies and buying dips, which dampens moves. Ranges tend to be tighter and fades toward the walls tend to work better than chasing breakouts.</p>':'<p><b>What that usually means:</b> dealers hedge by selling into declines and buying into rallies, which amplifies moves. Expect wider ranges and faster trends; breakout and trend setups work better, and stops need more room.</p>');
  say.push(`<p><b>Walls:</b> call wall ${cw!=null?nf(cw)+fx(G.sym,cw)+' ('+pc((cw/S-1)*100,2)+' from spot)':'–'} acts as resistance and a magnet above; put wall ${pw!=null?nf(pw)+fx(G.sym,pw)+' ('+pc((pw/S-1)*100,2)+')':'–'} acts as support below. ${(cw!=null&&pw!=null)?(S>=pw&&S<=cw?'Price sits inside the walls, so a range between them is the base case until one gives way.':S>cw?'Price is above the call wall: a breakout, so that level is now the thing to defend.':'Price is below the put wall: dealers may be adding to selling pressure until it is reclaimed.'):''}</p>`);
  if(st.length){ const top=st.slice().sort((a,b)=>Math.abs(b[3])-Math.abs(a[3])).slice(0,3), gross=st.slice().sort((a,b)=>(b[1]+Math.abs(b[2]))-(a[1]+Math.abs(a[2])))[0]; say.push(`<p><b>Biggest net-gamma strikes:</b> ${top.map(r=>nf(r[0],r[0]%1?1:0)+' ('+(r[3]>0?'+':'')+nf(r[3],0)+')').join(', ')}. Largest gross gamma (a likely pin or magnet): <b>${nf(gross[0],gross[0]%1?1:0)}</b>.</p>`); }
  say.push('<p class="d2note">Estimated from public open interest with the standard assumption that customers are long calls and short puts, so treat it as a map, not a prediction.</p>'); $('gxSay').innerHTML=say.join('');
  plot('gxStrk',[{x:st.map(r=>r[0]),y:st.map(r=>r[1]),type:'bar',name:'Call gamma',marker:{color:GRN}},{x:st.map(r=>r[0]),y:st.map(r=>r[2]),type:'bar',name:'Put gamma',marker:{color:RED}},{x:st.map(r=>r[0]),y:st.map(r=>r[3]),type:'scatter',mode:'lines+markers',name:'Net',line:{color:YEL,width:2},marker:{size:4}}],{barmode:'relative',xaxis:{title:'Strike'},yaxis:{title:'$M per 1% move'},shapes:[{type:'line',x0:S,x1:S,yref:'paper',y0:0,y1:1,line:{color:'#fff',dash:'dot',width:1}}].concat(flip!=null?[{type:'line',x0:flip,x1:flip,yref:'paper',y0:0,y1:1,line:{color:AMB,dash:'dash',width:1}}]:[])});
  gxZero(); gxHist(); }
function gxZero(){ const L=window.LIVE, R=L&&L.gexRows&&L.gexRows[G.sym]; if(!R){ $('gxZKv').innerHTML=''; return; } const t=today(), exps=[...new Set(R.rows.map(r=>r[0]))].sort(), e=exps.find(x=>x>=t); if(!e){ $('gxZH').textContent='0DTE panel'; $('gxZKv').innerHTML='<div><small>Status</small><b>No expiry loaded</b></div>'; return; }
  const S=R.spot, rows=R.rows.filter(r=>r[0]===e), by={}; rows.forEach(r=>{ const k=r[2], o=by[k]||(by[k]={k,c:0,p:0,cg:0,pg:0}); const gx=r[3]*r[4]*100*S*S*.01/1e6; if(r[1]==='C'){ o.c+=r[3]; o.cg+=gx; } else { o.p+=r[3]; o.pg-=gx; } });
  const A=Object.values(by).sort((a,b)=>a.k-b.k), near=A.filter(o=>Math.abs(o.k/S-1)<=.04), is0=e===t; $('gxZH').textContent=(is0?'0DTE panel · expires today ':'Next expiry panel · ')+e;
  let mp=null, mpV=Infinity; A.forEach(o=>{ const pay=A.reduce((a,q)=>a+q.c*Math.max(0,o.k-q.k)+q.p*Math.max(0,q.k-o.k),0); if(pay<mpV){ mpV=pay; mp=o.k; } });
  const gross=A.slice().sort((a,b)=>(b.cg-b.pg)-(a.cg-a.pg))[0], tc=A.reduce((a,o)=>a+o.c,0), tp=A.reduce((a,o)=>a+o.p,0), ep=etParts(), left=(isWeekday(ep)&&ep.min>=570&&ep.min<960)?960-ep.min:null, cd=left==null?'Market closed':(Math.floor(left/60)?Math.floor(left/60)+'h ':'')+(left%60)+'m';
  $('gxZKv').innerHTML=[['Time to close',cd],['Pin / magnet strike',gross?nf(gross.k,gross.k%1?1:0)+fx(G.sym,gross.k):'–'],['Max pain',mp!=null?nf(mp,mp%1?1:0):'–'],['Put/call OI',tc?nf(tp/tc,2):'–'],['Call OI',tc.toLocaleString()],['Put OI',tp.toLocaleString()]].map(([k,x])=>`<div><small>${k}</small><b>${x}</b></div>`).join('');
  plot('gxZ',[{x:near.map(o=>o.k),y:near.map(o=>o.cg),type:'bar',name:'Call gamma',marker:{color:GRN}},{x:near.map(o=>o.k),y:near.map(o=>o.pg),type:'bar',name:'Put gamma',marker:{color:RED}}],{barmode:'relative',xaxis:{title:'Strike (±4% of spot)'},yaxis:{title:'$M per 1% move'},margin:{l:50,r:10,t:20,b:36},shapes:[{type:'line',x0:S,x1:S,yref:'paper',y0:0,y1:1,line:{color:'#fff',dash:'dot',width:1}}]}); }
function gxHist(){ const H=window.GEXHIST&&GEXHIST.days; if(!H){ $('gxHist').innerHTML='<div class="d2note" style="padding:20px">No history yet.</div>'; return; } const days=Object.keys(H).sort(), pts=days.map(d=>({d,o:H[d][G.sym]})).filter(x=>x.o&&x.o.last);
  if(!pts.length){ $('gxHist').innerHTML='<div class="d2note" style="padding:20px">No history for '+esc(G.sym)+'.</div>'; return; }
  const x=pts.map(p=>p.d), ln=(k,nm,c,dash)=>({x,y:pts.map(p=>p.o.last[k]),type:'scatter',mode:'lines+markers',name:nm,line:{color:c,width:1.6,dash},marker:{size:5}});
  plot('gxHist',[{x,y:pts.map(p=>p.o.c),type:'scatter',mode:'lines+markers',name:'Close',line:{color:'#e6e6e6',width:2},marker:{size:5}},ln('flip','Gamma flip',AMB,'solid'),ln('callWall','Call wall',GRN,'dot'),ln('putWall','Put wall',RED,'dot')],{xaxis:{type:'category'},yaxis:{title:G.sym+' price'}});
  let pc1=0,pn=0,rp=0,nc=0,nn=0,rn=0; pts.forEach(p=>{ const f=p.o.first, rg=p.o.o?(p.o.h-p.o.l)/p.o.o*100:null; if(!f||f.flip==null||rg==null) return; if(f.spot>f.flip){ pn++; rp+=rg; } else { nn++; rn+=rg; } });
  const flipMoves=pts.filter(p=>p.o.first&&p.o.first.flip!=null).map(p=>p.o.last.flip-p.o.first.flip), avgFlip=flipMoves.length?flipMoves.reduce((a,b)=>a+Math.abs(b),0)/flipMoves.length:null;
  $('gxHKv').innerHTML=[['Days tracked',pts.length],['Avg range, opened above flip',pn?nf(rp/pn,2)+'% ('+pn+'d)':'–'],['Avg range, opened below flip',nn?nf(rn/nn,2)+'% ('+nn+'d)':'–'],['Avg flip drift in a day',avgFlip!=null?nf(avgFlip,2):'–']].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
  $('gxHNote').textContent='Each day shows the last reading of the flip and walls. A small sample: use it to see whether the levels move a lot from day to day, not as proof of an edge.'; }
setInterval(()=>{ const p=$('page-gexplus'); if(p&&p.classList.contains('active')&&window.LIVE&&LIVE.gexRows) try{ gxZero(); }catch(e){} },30000);
})();
