/* DESK2 put/call tab (PCR): Barchart put/call ratios for SPY, QQQ, IWM, DIA and USO (barchart-pcr.js), the updater's daily open-interest snapshots (pcr-history.js)
   and a live read from the option chains already loaded for the GEX tab. Manual readings entered here are kept in this browser only. */
(function(){
'use strict';
const D=window.D2, B=window.BB; if(!D||!B) return;
const {$,esc,LS,nf,plot,etParts}=D;
const AMB='#ff9f1a', BLU='#33a1ff', GRN='#3dff7a', RED='#ff3b30';
const S={sym:LS.get('d2.pcr.sym','SPY')};
const SYMS=['SPY','QQQ','IWM','DIA','USO'];
const r2=v=>v==null||!isFinite(v)?'–':Number(v).toFixed(2);
const int=v=>v==null||!isFinite(v)?'–':Math.round(v).toLocaleString();
const ratio=(p,c)=>(c>0&&p!=null)?Math.round(p/c*1000)/1000:null;

function barchartDays(sym){ /* date -> reading, file data first then manual entries on top */
  const out={}, F=(window.BARCHARTPCR&&window.BARCHARTPCR.days)||{}, M=LS.get('d2.pcr.manual',{});
  Object.keys(F).forEach(d=>{ if(F[d][sym]) out[d]=Object.assign({src:'file'},F[d][sym]); });
  Object.keys(M).forEach(d=>{ if(M[d][sym]) out[d]=Object.assign({src:'manual'},M[d][sym]); });
  return out; }
function chainDays(sym){ const H=(window.PCRHIST&&window.PCRHIST.days)||{}, out={}; Object.keys(H).forEach(d=>{ const o=H[d][sym]; if(o&&o.last) out[d]=o.last; }); return out; }
function liveChain(){ const L=window.LIVE, G=L&&L.gexRows; if(!G) return []; return Object.keys(G).map(n=>{ const g=G[n], rows=(g&&g.rows)||[]; if(!rows.length) return null;
  let c=0,p=0; const byE={}; rows.forEach(r=>{ const k=String(r[1]).toUpperCase(), oi=+r[3]||0; if(k==='C') c+=oi; else p+=oi; const e=byE[r[0]]||(byE[r[0]]={c:0,p:0}); if(k==='C') e.c+=oi; else e.p+=oi; });
  const near=Object.keys(byE).sort()[0], ne=byE[near]||{c:0,p:0}; return {sym:n,spot:g.spot,c,p,pcr:ratio(p,c),near,npcr:ratio(ne.p,ne.c),fetched:g.fetched}; }).filter(Boolean); }
const tone=v=>v==null?'':v<0.7?`<span style="color:${GRN}">below 0.7</span>`:v>1?`<span style="color:${RED}">above 1.0</span>`:'between 0.7 and 1.0';

const html=`<div class="d2w"><div class="d2bar"><b>SYMBOL</b><div class="d2seg" id="pcSym"></div><span class="d2stat" id="pcStat"></span></div>
<div class="d2grid" style="margin-top:10px">
 <div class="d2box"><h2 id="pcH1">Barchart put/call</h2><div class="d2kv" id="pcKv"></div><div class="d2note" id="pcNote"></div></div>
 <div class="d2box"><h2>Live option chains (open interest)</h2><div class="d2scroll"><table id="pcLive"></table></div><div class="d2note">Computed from the chains the GEX tab already loads, so only strikes near the stock price are counted and the numbers differ from Barchart's full-chain totals. Use it for direction over time, not to match Barchart.</div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>History</h2><div id="pcPlot" style="height:300px"></div><div class="d2note" id="pcHNote"></div></div>
 <div class="d2box"><h2>Saved readings</h2><div class="d2scroll" style="max-height:300px"><table id="pcTbl"></table></div></div>
 <div class="d2box"><h2>Add a Barchart reading</h2><div class="d2bar" style="flex-wrap:wrap"><label>Date <input type="date" id="pcDate" style="text-transform:none;width:130px"></label><label>Put vol <input type="number" id="pcPV"></label><label>Call vol <input type="number" id="pcCV"></label><label>Put OI <input type="number" id="pcPO"></label><label>Call OI <input type="number" id="pcCO"></label><button class="primary" id="pcAdd">Save for <span id="pcAddSym"></span></button></div>
 <div class="d2note">Copy the four totals from the symbol's Barchart put/call page. Readings added here stay in this app window's storage; the ones in barchart-pcr.js come from Claude's daily captures.</div></div>
</div></div>`;
D.addPageTab('pcr','PCR','PCR · Put/call ratios','Put/call ratios by volume and open interest for SPY, QQQ, IWM, DIA and USO from Barchart, the daily open-interest snapshots from your option chains, and a live read of every loaded chain.',html,'[data-tab="swing"]',render);

function render(){ if(!$('pcSym')) return; $('pcSym').innerHTML=SYMS.map(s=>`<button data-v="${s}" class="${s===S.sym?'on':''}">${s}</button>`).join('');
  $('pcSym').querySelectorAll('button').forEach(b=>b.onclick=()=>{ S.sym=b.dataset.v; LS.set('d2.pcr.sym',S.sym); render(); });
  $('pcAddSym').textContent=S.sym; if(!$('pcDate').value) $('pcDate').value=etParts().date;
  const bd=barchartDays(S.sym), ks=Object.keys(bd).sort(), last=ks[ks.length-1], cur=last?bd[last]:null, prev=ks.length>1?bd[ks[ks.length-2]]:null;
  $('pcH1').textContent='Barchart put/call · '+S.sym;
  if(cur){ const dv=prev&&cur.pcVolume!=null&&prev.pcVolume!=null?cur.pcVolume-prev.pcVolume:null, dO=prev&&cur.pcOI!=null&&prev.pcOI!=null?cur.pcOI-prev.pcOI:null; const dl=v=>v==null?'':` <small style="display:inline;text-transform:none">${v>=0?'+':''}${v.toFixed(2)} vs prior reading</small>`;
    $('pcKv').innerHTML=[['Reading date',last],['Put/call volume',r2(cur.pcVolume)+dl(dv)],['Put/call open interest',r2(cur.pcOI)+dl(dO)],['Put volume',int(cur.putVolume)],['Call volume',int(cur.callVolume)],['Put open interest',int(cur.putOI)],['Call open interest',int(cur.callOI)]].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('');
    $('pcNote').innerHTML=`Volume ratio is ${tone(cur.pcVolume)}. Barchart's rule of thumb: below 0.7 reads bullish and above 1.0 reads bearish. On index ETFs the ratio runs high much of the time because funds buy puts as hedges, so compare today with this symbol's own history rather than the fixed lines.`;
  } else { $('pcKv').innerHTML=''; $('pcNote').textContent='No readings saved for '+S.sym+' yet.'; }
  const lc=liveChain(); $('pcLive').innerHTML='<tr><th>Symbol</th><th>Spot</th><th>Call OI</th><th>Put OI</th><th>Put/call OI</th><th>Nearest exp.</th><th>Near P/C</th></tr>'+(lc.length?lc.map(x=>`<tr><td>${esc(x.sym)}</td><td>${nf(x.spot)}</td><td>${int(x.c)}</td><td>${int(x.p)}</td><td>${r2(x.pcr)}</td><td>${esc(x.near||'–')}</td><td>${r2(x.npcr)}</td></tr>`).join(''):'<tr><td colspan="7">Waiting for live option data (open the GEX tab or wait for the next update).</td></tr>');
  const cd=chainDays(S.sym), all=[...new Set([...Object.keys(bd),...Object.keys(cd)])].sort();
  if(all.length){ plot('pcPlot',[
     {x:all,y:all.map(d=>bd[d]?bd[d].pcVolume:null),name:'Barchart volume',mode:'lines+markers',line:{color:AMB},connectgaps:true},
     {x:all,y:all.map(d=>bd[d]?bd[d].pcOI:null),name:'Barchart open interest',mode:'lines+markers',line:{color:BLU},connectgaps:true},
     {x:all,y:all.map(d=>cd[d]?cd[d].pcrOI:null),name:'Chain open interest (4 nearest exp.)',mode:'lines+markers',line:{color:GRN,dash:'dot'},connectgaps:true}],
     {yaxis:{title:'put / call'},shapes:[{type:'line',xref:'paper',x0:0,x1:1,y0:1,y1:1,line:{color:'#a8690f',dash:'dash',width:1}}],legend:{orientation:'h',y:1.12}});
    $('pcHNote').textContent=all.length<3?'History builds one point per day. Add a reading each day (or let the daily capture run) and the lines fill in.':'Dashed line marks 1.0 (as many puts as calls).'; }
  else { if($('pcPlot')){ $('pcPlot').innerHTML='<div class="d2note" style="padding:20px">No history yet.</div>'; } }
  const rows=all.slice().reverse().map(d=>{ const b=bd[d], c=cd[d]; return `<tr><td>${d}</td><td>${b?r2(b.pcVolume):'–'}</td><td>${b?r2(b.pcOI):'–'}</td><td>${c?r2(c.pcrOI):'–'}</td><td>${b?b.src:'chain'}</td></tr>`; }).join('');
  $('pcTbl').innerHTML='<tr><th>Date</th><th>Barchart vol</th><th>Barchart OI</th><th>Chain OI</th><th>Source</th></tr>'+(rows||'<tr><td colspan="5">Nothing saved yet.</td></tr>');
  $('pcStat').textContent=S.sym+' · '+(ks.length?ks.length+' Barchart reading'+(ks.length>1?'s':''):'no Barchart readings')+' · '+Object.keys(cd).length+' chain snapshot'+(Object.keys(cd).length===1?'':'s'); }

$('pcAdd').onclick=()=>{ const d=$('pcDate').value, pv=+$('pcPV').value, cv=+$('pcCV').value, po=+$('pcPO').value, co=+$('pcCO').value;
  if(!d||!(pv>0)||!(cv>0)||!(po>0)||!(co>0)){ $('pcStat').textContent='Fill in the date and all four totals.'; $('pcStat').className='d2stat err'; return; }
  const M=LS.get('d2.pcr.manual',{}); (M[d]=M[d]||{})[S.sym]={capturedUtc:new Date().toISOString(),putVolume:pv,callVolume:cv,pcVolume:ratio(pv,cv),putOI:po,callOI:co,pcOI:ratio(po,co)}; LS.set('d2.pcr.manual',M);
  ['pcPV','pcCV','pcPO','pcCO'].forEach(i=>$(i).value=''); $('pcStat').className='d2stat'; render(); };
['pcDate','pcPV','pcCV','pcPO','pcCO'].forEach(i=>$(i).addEventListener('keydown',e=>e.stopPropagation()));
})();
