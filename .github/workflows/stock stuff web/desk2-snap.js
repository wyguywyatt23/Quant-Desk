/* DESK2 saved-data tab (SNAP): what the updater saves every trading day (update_snapshots.py -> snapshots-data.js).
   Option chains: QQQ and SPY quote quality, implied vol, skew and the bid/ask cost of the 70/50/25-delta calls and the 50/25 call and 30/15 put spreads
   (the numbers the vault's O-DIP and DZB2.2 option models assume). Indices & Mag 7: daily bars, 30-day implied vol, expected move, skew and put/call.
   "Fill data" asks the updater for a year of daily bars plus a chain snapshot and options stats right now. */
(function(){
'use strict';
const D=window.D2, B=window.BB; if(!D||!B) return;
const {$,esc,LS,nf,pc,plot,helperGet,sleep}=D;
const AMB='#ff9f1a', BLU='#33a1ff', GRN='#3dff7a', RED='#ff3b30', PUR='#b388ff';
const S={view:LS.get('d2.snap.view','chain'),sym:LS.get('d2.snap.sym','QQQ'),dte:LS.get('d2.snap.dte','45'),asset:LS.get('d2.snap.asset','SPX')};
const DTES=['21','30','45','60'];
const GROUPS=[['Indices',['SPX','NDX','DJI','RUT','SPY','QQQ','DIA','IWM','USO']],['Mag 7',['AAPL','MSFT','GOOGL','AMZN','NVDA','META','TSLA']]];
const VOLS=['VIX9D','VIX','VIX3M','VXN','OVX','SKEW'];
const SLOT_ORDER={pre:0,manual:1,close:2}, SLOT_NAME={pre:'3:45 pm',manual:'manual',close:'after close'};
const n1=v=>v==null||!isFinite(v)?'–':Number(v).toFixed(1), n2=v=>v==null||!isFinite(v)?'–':Number(v).toFixed(2);
const pct=(v,d=1)=>v==null||!isFinite(v)?'–':Number(v).toFixed(d)+'%';
const ivp=v=>v==null||!isFinite(v)?'–':(v*100).toFixed(1)+'%';
const int=v=>v==null||!isFinite(v)?'–':Math.round(v).toLocaleString();
const etTime=s=>{ if(!s) return '–'; const d=new Date(s); return isNaN(d)?'–':d.toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET'; };

const data=()=>window.SNAPDATA||{};
const daily=()=>(data().daily&&data().daily.days)||{};
function snaps(sym){ const C=data().chains||{}, out=[];
  Object.keys(C).sort().forEach(d=>Object.keys(C[d]).forEach(slot=>{ const s=C[d][slot][sym]; if(s) out.push({date:d,slot,s}); }));
  return out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(SLOT_ORDER[a.slot]||0)-(SLOT_ORDER[b.slot]||0)); }
const pick=(x,dte)=>x&&x.s&&x.s.byDte&&x.s.byDte[dte]||null;
function series(name){ const D2=daily(), out=[]; Object.keys(D2).sort().forEach(d=>{ const r=D2[d][name]; if(r&&(r.bar||r.opt)) out.push({date:d,bar:r.bar||null,opt:r.opt||null}); }); return out; }
const close=r=>r&&r.bar?r.bar[3]:null;
function volOn(date,names){ const D2=daily(); for(const n of names){ const r=D2[date]&&D2[date][n]; if(r&&r.bar) return r.bar[3]; } return null; }
const label=x=>x.date+(x.slot==='close'?'':' '+(SLOT_NAME[x.slot]||x.slot));

const html=`<div class="d2w"><div class="d2bar"><b>VIEW</b><div class="d2seg" id="snView"></div><button id="snFill" class="primary" title="Download a year of daily bars for every symbol, then take a chain snapshot and options stats right now">Fill data</button><span class="d2stat" id="snMsg"></span><span class="grow"></span><span class="d2stat" id="snStat"></span></div>
<div id="snChain"><div class="d2bar" style="margin-top:10px"><b>SYMBOL</b><div class="d2seg" id="snSym"></div><b>EXPIRY</b><div class="d2seg" id="snDte"></div></div>
<div class="d2grid" style="margin-top:10px">
 <div class="d2box" style="grid-column:1/-1"><h2 id="snH1">Latest chain snapshot</h2><div class="d2kv" id="snKv"></div><div class="d2note" id="snNote"></div></div>
 <div class="d2box"><h2>Implied vol and skew</h2><div id="snPlotIV" style="height:260px"></div><div class="d2note">ATM implied vol (left axis) and 25-delta skew, put IV minus call IV in vol points (right axis), at the chosen expiry.</div></div>
 <div class="d2box"><h2>Cost of trading at the bid/ask</h2><div id="snPlotSp" style="height:260px"></div><div class="d2note">Half-spread of the 70-delta call as a percent of its mid, and how much worse than mid the 50/25 call debit spread and 30/15 put credit spread fill when you cross both spreads.</div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>Spread vs the vol index</h2><div id="snPlotSc" style="height:280px"></div><div class="d2note" id="snScNote"></div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>All snapshots</h2><div class="d2scroll" style="max-height:340px"><table id="snTbl"></table></div></div>
</div></div>
<div id="snAssets" style="display:none"><div class="d2grid" style="margin-top:10px">
 <div class="d2box" style="grid-column:1/-1"><h2>Volatility indices</h2><div class="d2kv" id="snVol"></div><div class="d2note" id="snVolNote"></div></div>
 <div class="d2box" style="grid-column:1/-1"><h2 id="snH2">Latest day</h2><div class="d2scroll" style="max-height:420px"><table id="snAsset"></table></div><div class="d2note">Click a row to chart it. Options stats are from the expirations out to just past 30 days: 30-day ATM implied vol, 1-sigma expected move over 30 days, 25-delta skew (put IV minus call IV) and put/call by open interest and volume. They exist only for days the updater ran after the close, or when you pressed Fill data.</div></div>
 <div class="d2box"><h2 id="snH3">History</h2><div id="snPlotA" style="height:280px"></div></div>
 <div class="d2box"><h2 id="snH4">Options history</h2><div id="snPlotB" style="height:280px"></div><div class="d2note" id="snBNote"></div></div>
</div></div></div>`;

D.addPageTab('snap','SNAP','SNAP · Saved data','Daily data the updater saves for you: QQQ and SPY option chains (quote quality, implied vol, skew, bid/ask cost of your option structures) and the indices, volatility indices and Mag 7 with their options stats.',html,'[data-tab="swing"]',render);

let lastLoad=Date.now(), busy=false;
function reloadData(){ return new Promise(res=>{ const o=document.getElementById('snapData'); if(o) o.remove(); const x=document.createElement('script'); x.id='snapData'; x.src='snapshots-data.js?'+Date.now(); x.onload=()=>{ lastLoad=Date.now(); res(true); }; x.onerror=()=>res(false); document.head.appendChild(x); }); }
function say(t,err){ const m=$('snMsg'); if(!m) return; m.textContent=t||''; m.className='d2stat'+(err?' err':''); }

function seg(id,items,cur,fn){ const el=$(id); if(!el) return; el.innerHTML=items.map(([v,l])=>`<button data-v="${v}" class="${v===cur?'on':''}">${l}</button>`).join(''); el.querySelectorAll('button').forEach(b=>b.onclick=()=>fn(b.dataset.v)); }

function renderChain(){
  seg('snSym',[['QQQ','QQQ'],['SPY','SPY'],['USO','USO']],S.sym,v=>{ S.sym=v; LS.set('d2.snap.sym',v); render(); });
  seg('snDte',DTES.map(d=>[d,d+' DTE']),S.dte,v=>{ S.dte=v; LS.set('d2.snap.dte',v); render(); });
  const all=snaps(S.sym), withDte=all.filter(x=>pick(x,S.dte));
  $('snH1').textContent='Latest chain snapshot · '+S.sym+' · about '+S.dte+' days to expiry';
  const last=withDte[withDte.length-1];
  if(!last){
    $('snKv').innerHTML=''; $('snNote').innerHTML=all.length?`No ${S.dte}-day expiry in the ${S.sym} snapshots yet.`:'No chain snapshots saved yet. Press <b>Fill data</b> to take one now (best during market hours), or wait for the automatic ones: about 3:45 pm ET and after 4:20 pm ET on each trading day.';
  } else {
    const p=pick(last,S.dte), q=last.s.quality||{}, c70=p.c70, c50=p.c50, cs=p.callSpread5025, ps=p.putSpread3015;
    $('snKv').innerHTML=[['Snapshot',last.date+' · '+(SLOT_NAME[last.slot]||last.slot)],['Spot',nf(last.s.spot)],['Expiry used',p.exp+' ('+p.dte+' days)'],['Quotes usable',pct(q.quotedPct,0)+' ('+int(q.quoted)+' of '+int(q.contracts)+')'],['Newest trade seen',etTime(last.s.newestTradeUtc)],
      ['ATM implied vol',ivp(p.atmIV)],['25Δ skew (put − call IV)',p.skew25==null?'–':(p.skew25*100).toFixed(1)+' pts'],['70Δ call half-spread',c70?pct(c70.halfPct,2)+' of mid':'–'],['50Δ call half-spread',c50?pct(c50.halfPct,2)+' of mid':'–'],
      ['50/25 call spread: cost vs mid',cs?'+'+pct(cs.slipPct,1)+' ('+n2(cs.mid)+' → '+n2(cs.natural)+')':'–'],['30/15 put spread: credit vs mid',ps?'−'+pct(ps.slipPct,1)+' ('+n2(ps.mid)+' → '+n2(ps.natural)+')':'–']].map(([k,v])=>`<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
    const weak=q.quotedPct!=null&&q.quotedPct<50;
    $('snNote').innerHTML=(last.slot==='close'?'This is the after-close snapshot, the closest to the 4:00–4:15 pm window your O-DIP and DZB2.2-O models fill in. ':'')+(weak?`<span style="color:${RED}">Only ${pct(q.quotedPct,0)} of contracts had a usable bid and ask, so the spread numbers may be unreliable (Yahoo often blanks quotes outside market hours).</span> `:'')+'The 70-delta call is the one structure that survived your corrected DZB2.2 test; the two spreads are the ones that failed when spreads doubled.';
  }
  const ser=withDte.length?withDte:[];
  const xs=ser.map(label);
  if(ser.length){
    plot('snPlotIV',[{x:xs,y:ser.map(x=>{const p=pick(x,S.dte); return p.atmIV==null?null:p.atmIV*100;}),name:'ATM IV %',mode:'lines+markers',line:{color:AMB},connectgaps:true},
                    {x:xs,y:ser.map(x=>{const p=pick(x,S.dte); return p.skew25==null?null:p.skew25*100;}),name:'25Δ skew (pts)',mode:'lines+markers',line:{color:BLU},yaxis:'y2',connectgaps:true}],
         {yaxis:{title:'IV %'},yaxis2:{overlaying:'y',side:'right',title:'skew pts',gridcolor:'rgba(0,0,0,0)'},legend:{orientation:'h',y:1.15}});
    plot('snPlotSp',[{x:xs,y:ser.map(x=>{const p=pick(x,S.dte); return p.c70?p.c70.halfPct:null;}),name:'70Δ call half-spread %',mode:'lines+markers',line:{color:GRN},connectgaps:true},
                    {x:xs,y:ser.map(x=>{const p=pick(x,S.dte); return p.callSpread5025?p.callSpread5025.slipPct:null;}),name:'50/25 call spread cost vs mid %',mode:'lines+markers',line:{color:AMB},connectgaps:true},
                    {x:xs,y:ser.map(x=>{const p=pick(x,S.dte); return p.putSpread3015?p.putSpread3015.slipPct:null;}),name:'30/15 put spread vs mid %',mode:'lines+markers',line:{color:RED},connectgaps:true}],
         {yaxis:{title:'% of mid'},legend:{orientation:'h',y:1.15}});
  } else { ['snPlotIV','snPlotSp'].forEach(i=>{ const e=$(i); if(e) e.innerHTML='<div class="d2note" style="padding:20px">Nothing to chart yet.</div>'; }); }
  const vi=S.sym==='QQQ'?['VXN','VIX']:S.sym==='USO'?['OVX','VIX']:['VIX','VXN'], pts=ser.map(x=>({v:volOn(x.date,vi),y:pick(x,S.dte).c70?pick(x,S.dte).c70.halfPct:null,t:label(x)})).filter(o=>o.v!=null&&o.y!=null);
  if(pts.length>=3){ plot('snPlotSc',[{x:pts.map(o=>o.v),y:pts.map(o=>o.y),text:pts.map(o=>o.t),mode:'markers',marker:{color:AMB,size:9},hovertemplate:'%{text}<br>'+vi[0]+' %{x:.1f}<br>half-spread %{y:.2f}%<extra></extra>'}],{xaxis:{title:vi[0]+' close'},yaxis:{title:'70Δ call half-spread % of mid'},showlegend:false});
    $('snScNote').textContent='Your O-DIP v2 model widens spreads from 1x at a vol index of 21 up to 4x. Once there are a few weeks of points, this shows whether real spreads actually rise with the vol index and by how much.'; }
  else { $('snPlotSc').innerHTML='<div class="d2note" style="padding:20px">Needs at least 3 snapshots that line up with '+vi[0]+' bars. Press Fill data to load the bars.</div>'; $('snScNote').textContent=''; }
  const rows=all.slice().reverse().map(x=>{ const p=pick(x,S.dte), q=x.s.quality||{}; return `<tr><td>${x.date}</td><td>${esc(SLOT_NAME[x.slot]||x.slot)}</td><td>${nf(x.s.spot)}</td><td>${pct(q.quotedPct,0)}</td><td>${p?ivp(p.atmIV):'–'}</td><td>${p&&p.skew25!=null?(p.skew25*100).toFixed(1):'–'}</td><td>${p&&p.c70?pct(p.c70.halfPct,2):'–'}</td><td>${p&&p.c50?pct(p.c50.halfPct,2):'–'}</td><td>${p&&p.callSpread5025?pct(p.callSpread5025.slipPct,1):'–'}</td><td>${p&&p.putSpread3015?pct(p.putSpread3015.slipPct,1):'–'}</td><td>${esc(etTime(x.s.newestTradeUtc))}</td></tr>`; }).join('');
  $('snTbl').innerHTML='<tr><th>Date</th><th>Slot</th><th>Spot</th><th>Quotes usable</th><th>ATM IV ('+S.dte+'d)</th><th>Skew pts</th><th>70Δ call half-spread</th><th>50Δ call half-spread</th><th>Call spread vs mid</th><th>Put spread vs mid</th><th>Newest trade</th></tr>'+(rows||'<tr><td colspan="11">Nothing saved yet.</td></tr>');
  $('snStat').textContent=S.sym+' · '+all.length+' chain snapshot'+(all.length===1?'':'s')+(data().updated?' · file updated '+etTime(data().updated):'');
}

function renderAssets(){
  const D2=daily(), dates=Object.keys(D2).sort(), latest=dates[dates.length-1];
  const names=[].concat(...GROUPS.map(g=>g[1]));
  if(!names.includes(S.asset)) S.asset='SPX';
  const lastBar=n=>{ const s=series(n).filter(r=>r.bar); return s.length?s[s.length-1]:null; };
  const vv=VOLS.map(n=>[n,lastBar(n)]);
  const val=n=>{ const r=vv.find(x=>x[0]===n); return r&&r[1]?r[1].bar[3]:null; };
  if(!latest){ $('snVol').innerHTML=''; $('snVolNote').innerHTML='No daily data saved yet. Press <b>Fill data</b> to load a year of bars, or wait for the first after-close save.'; $('snAsset').innerHTML=''; ['snPlotA','snPlotB'].forEach(i=>{ const e=$(i); if(e) e.innerHTML=''; }); $('snStat').textContent='no daily data yet'; return; }
  const r9=val('VIX9D')!=null&&val('VIX')!=null?val('VIX9D')/val('VIX'):null, r3=val('VIX')!=null&&val('VIX3M')!=null?val('VIX')/val('VIX3M'):null;
  $('snVol').innerHTML=vv.map(([n,r])=>`<div><small>${n}${r?' · '+r.date:''}</small><b>${r?n2(r.bar[3]):'–'}</b></div>`).concat([['VIX9D / VIX',r9],['VIX / VIX3M',r3]].map(([k,v])=>`<div><small>${k}</small><b style="color:${v!=null&&v>1?RED:GRN}">${v==null?'–':v.toFixed(3)}</b></div>`)).join('');
  $('snVolNote').textContent=(r3!=null?(r3>1?'VIX is above VIX3M: the volatility curve is inverted, a stress signal (your tracker lists this as a no-new-longs filter, idea MB3). ':'VIX is below VIX3M: the curve is in its normal shape. '):'')+'Values are daily closes.';
  $('snH2').textContent='Latest day · '+latest;
  const rows=GROUPS.map(([g,list])=>`<tr><td colspan="9" style="color:#ffd400">${g}</td></tr>`+list.map(n=>{ const s=series(n), lr=s.slice().reverse().find(r=>r.opt), bars=s.filter(r=>r.bar), b=bars[bars.length-1], pb=bars[bars.length-2];
      const ch=b&&pb?(b.bar[3]/pb.bar[3]-1)*100:null, o=lr&&lr.opt;
      return `<tr class="${n===S.asset?'hl':''}"><td class="sym" data-n="${n}">${n}</td><td class="num">${b?nf(b.bar[3]):'–'}</td><td class="num ${ch==null?'':ch>=0?'up':'dn'}">${pc(ch,2)}</td><td class="num">${o?ivp(o.iv30):'–'}</td><td class="num">${o&&o.em30Pct!=null?'±'+o.em30Pct.toFixed(1)+'%':'–'}</td><td class="num">${o&&o.skew25!=null?(o.skew25*100).toFixed(1):'–'}</td><td class="num">${o?n2(o.pcOI):'–'}</td><td class="num">${o?n2(o.pcVol):'–'}</td><td>${o?lr.date:'–'}</td></tr>`; }).join('')).join('');
  $('snAsset').innerHTML='<tr><th>Symbol</th><th class="num">Close</th><th class="num">1-day</th><th class="num">IV 30d</th><th class="num">30d move (1σ)</th><th class="num">Skew pts</th><th class="num">P/C OI</th><th class="num">P/C vol</th><th>Options stats from</th></tr>'+rows;
  $('snAsset').querySelectorAll('td.sym').forEach(td=>td.onclick=()=>{ S.asset=td.dataset.n; LS.set('d2.snap.asset',S.asset); render(); });
  const ser=series(S.asset);
  $('snH3').textContent='Close · '+S.asset; $('snH4').textContent='Options stats · '+S.asset;
  const bs=ser.filter(r=>r.bar);
  if(bs.length) plot('snPlotA',[{x:bs.map(r=>r.date),y:bs.map(r=>r.bar[3]),name:S.asset,mode:'lines',line:{color:AMB}}],{showlegend:false,yaxis:{title:'close'}}); else $('snPlotA').innerHTML='<div class="d2note" style="padding:20px">No bars saved for '+S.asset+'.</div>';
  const os=ser.filter(r=>r.opt&&r.opt.iv30!=null);
  if(os.length){ plot('snPlotB',[{x:os.map(r=>r.date),y:os.map(r=>r.opt.iv30*100),name:'IV 30d %',mode:'lines+markers',line:{color:AMB}},
      {x:os.map(r=>r.date),y:os.map(r=>r.opt.pcOI),name:'P/C open interest',mode:'lines+markers',line:{color:BLU},yaxis:'y2',connectgaps:true}],
      {yaxis:{title:'IV %'},yaxis2:{overlaying:'y',side:'right',title:'put/call',gridcolor:'rgba(0,0,0,0)'},legend:{orientation:'h',y:1.15}});
    $('snBNote').textContent=os.length<3?'Options stats build one point per day the updater runs after the close.':''; }
  else { $('snPlotB').innerHTML='<div class="d2note" style="padding:20px">No options stats saved for '+S.asset+' yet.</div>'; $('snBNote').textContent=''; }
  const nOpt=Object.keys(D2).filter(d=>names.some(n=>D2[d][n]&&D2[d][n].opt)).length;
  $('snStat').textContent=dates.length+' day'+(dates.length===1?'':'s')+' of bars ('+dates[0]+' → '+latest+') · options stats on '+nOpt+' day'+(nOpt===1?'':'s')+(data().updated?' · file updated '+etTime(data().updated):'');
}

function render(){ if(!$('snView')) return;
  seg('snView',[['chain','Option chains'],['assets','Indices & Mag 7']],S.view,v=>{ S.view=v; LS.set('d2.snap.view',v); render(); });
  $('snChain').style.display=S.view==='chain'?'':'none'; $('snAssets').style.display=S.view==='assets'?'':'none';
  if(S.view==='chain') renderChain(); else renderAssets();
  if(!busy&&Date.now()-lastLoad>5*60*1000){ lastLoad=Date.now(); reloadData().then(ok=>{ if(ok) render(); }); } }

async function fill(){ if(busy) return; busy=true; const btn=$('snFill'); btn.disabled=true; say('Starting…');
  try{
    const r=await helperGet('/snapshots/fill');
    if(r&&r.error) throw new Error(r.error);
    if(r&&r.started===false&&!r.running) say('A snapshot is already running; waiting for it…');
    for(;;){
      const st=await helperGet('/snapshots/status');
      if(st.running){ say(st.message||'Working…'); await sleep(2500); continue; }
      if(st.state==='done'){ await reloadData(); say('Filled · '+(st.message||'')); render(); }
      else if(st.state==='error') say('Fill failed: '+(st.error||'unknown error'),true);
      else say('');
      break; }
  } catch(e){ const m=String(e&&e.message||e); say(/not found|404/i.test(m)?'The updater does not have this button yet. Run restart_auto_update.bat, then try again.':m,true); }
  busy=false; if($('snFill')) $('snFill').disabled=false; }
$('snFill').onclick=fill;
})();
