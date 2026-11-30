/* GEXF: gamma by expiry, roll-off projection to a future date, and levels-by-expiry chart.
   Reads the helper's option chain (same /chain feed the OPT tab uses): open interest and implied vol for the 8 nearest expiries.
   Maths matches update_live.py: GEX = gamma x OI x 100 x spot^2 x 1% (calls +, puts -), strikes within +/-10% of spot. */
(function(){
'use strict';
const D=window.D2; if(!D) return;
const {$,esc,LS,nf,plot,chain,etParts,ncdf,npdf}=D;
const GRN='#3dff7a', RED='#ff3b30', AMB='#ff9f1a', YEL='#ffd400', BLU='#33a1ff', PUR='#c77dff';
const SYMS={QQQ:['QQQ',0.006],SPY:['SPY',0.012],SPX:['^SPX',0.012],DIA:['DIA',0.017],USO:['USO',0.0]};
const RATE=0.04, WIN=0.10;
const X={sym:LS.get('d2.gf.sym','QQQ'),sel:'ALL',data:null,projDate:LS.get('d2.gf.date',''),projSpot:''};

const html=`<div class="d2w"><div class="d2bar"><b>FEED</b><div class="d2seg" id="gfSym"></div><span class="d2stat" id="gfStat"></span></div>
 <div class="d2grid">
 <div class="d2box" style="grid-column:1/-1"><h2>1 · Gamma by expiry</h2><div class="d2seg" id="gfExp" style="margin-bottom:8px;flex-wrap:wrap"></div><div class="d2kv" id="gfKv"></div><div id="gfStrk" style="height:340px"></div><div class="d2note" id="gfNote1"></div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>2 · Roll-off projection (what the levels look like on a future date)</h2>
  <div class="d2bar" style="margin-bottom:8px"><b>DATE</b><input type="date" id="gfDate" style="background:#000;color:#ff9f1a;border:1px solid #a8690f;padding:3px 6px"><b>SPOT</b><input type="number" id="gfSpot" step="0.01" placeholder="current" style="width:110px;background:#000;color:#ff9f1a;border:1px solid #a8690f;padding:3px 6px"><button id="gfGo">Project</button><button id="gfReset">Reset</button></div>
  <div class="d2kv" id="gfPKv"></div><div id="gfProj" style="height:340px"></div><div class="d2note" id="gfNote2"></div></div>
 <div class="d2box" style="grid-column:1/-1"><h2>3 · Flip and walls by expiry</h2><div id="gfLvl" style="height:340px"></div><div id="gfTbl"></div><div class="d2note" id="gfNote3"></div></div>
 </div></div>`;
D.addPageTab('gexf','GEXF','GEXF · Gamma by expiry and future days','Gamma split by expiry, a roll-off projection of the levels onto a future date, and the flip and walls of each upcoming expiry.',html,'[data-tab="swing"]',render);

/* ---- maths ---- */
function closeMs(exp){ for(const h of [20,21]){ const t=new Date(exp+'T'+h+':00:00Z'); if(etParts(t).min===960) return t.getTime(); } return new Date(exp+'T21:00:00Z').getTime(); }
function gam(S,K,T,sg,q){ const sq=Math.sqrt(T), d1=(Math.log(S/K)+(RATE-q+.5*sg*sg)*T)/(sg*sq); return Math.exp(-q*T)*npdf(d1)/(S*sg*sq); }
function build(j,sym){ const q=SYMS[sym][1], spot=j.spot, lo=spot*(1-WIN), hi=spot*(1+WIN), cs=[];
  j.rows.forEach(r=>{ const iv=r[6], oi=r[8], k=r[2]; if(!(oi>0)||!(iv>0.01)||k<lo||k>hi) return; cs.push({exp:r[0],c:r[1]==='c',k,oi,iv,close:closeMs(r[0])}); });
  const exps=[...new Set(cs.map(c=>c.exp))].sort(); return {sym,spot,q,cs,exps,fetched:Date.now()}; }
/* net GEX ($M per 1%) at price s, as of time t0, for contracts passing filter */
function netAt(d,s,t0,filt){ let tot=0; for(const c of d.cs){ if(c.close<=t0||(filt&&!filt(c))) continue; const T=Math.max((c.close-t0)/1000,1800)/(365*86400); tot+=(c.c?1:-1)*gam(s,c.k,T,c.iv,d.q)*c.oi*100*s*s*.01/1e6; } return tot; }
function byStrike(d,s,t0,filt){ const m={}; for(const c of d.cs){ if(c.close<=t0||(filt&&!filt(c))) continue; const T=Math.max((c.close-t0)/1000,1800)/(365*86400), g=gam(s,c.k,T,c.iv,d.q)*c.oi*100*s*s*.01/1e6, o=m[c.k]||(m[c.k]={k:c.k,cg:0,pg:0,coi:0,poi:0}); if(c.c){ o.cg+=g; o.coi+=c.oi; } else { o.pg-=g; o.poi+=c.oi; } }
  return Object.values(m).sort((a,b)=>a.k-b.k); }
function levels(d,s,t0,filt){ const A=byStrike(d,s,t0,filt); if(!A.length) return null; let cw=null,pw=null,cm=0,pm=0,net=0,coi=0,poi=0,gross=0;
  A.forEach(o=>{ net+=o.cg+o.pg; coi+=o.coi; poi+=o.poi; gross+=o.cg-o.pg; if(o.cg>cm){ cm=o.cg; cw=o.k; } if(o.pg<pm){ pm=o.pg; pw=o.k; } });
  /* flip: where net GEX crosses zero as price moves; crossing nearest to s */
  let flip=null, best=Infinity, prev=null; for(let i=0;i<=120;i++){ const p=s*(0.9+0.2*i/120), v=netAt(d,p,t0,filt); if(prev&&((prev.v<0&&v>=0)||(prev.v>=0&&v<0))){ const x=prev.p+(p-prev.p)*(0-prev.v)/(v-prev.v); if(Math.abs(x-s)<best){ best=Math.abs(x-s); flip=x; } } prev={p,v}; }
  return {A,net,flip,cw,pw,coi,poi,gross,pcr:coi?poi/coi:null}; }

/* ---- data ---- */
function load(){ const [tk]=SYMS[X.sym]; $('gfStat').textContent='Loading '+X.sym+' chain…';
  return chain(tk,8).then(j=>{ X.data=build(j,X.sym); $('gfStat').textContent=X.sym+' '+nf(X.data.spot,2)+' · '+X.data.exps.length+' expiries ('+X.data.exps[0]+' to '+X.data.exps[X.data.exps.length-1]+') · loaded '+new Date().toLocaleTimeString(); })
   .catch(e=>{ X.data=null; $('gfStat').textContent=''; ['gfKv','gfPKv','gfTbl'].forEach(i=>$(i).innerHTML=''); $('gfNote1').innerHTML='<span style="color:#ff3b30">'+esc(e.message||String(e))+'</span>'; }); }

/* ---- rendering ---- */
function filtFor(sel,d){ const t=etParts().date; if(sel==='ALL') return null; if(sel==='0DTE'){ const e=d.exps.find(x=>x>=t); return c=>c.exp===e; }
  if(sel==='WEEK'){ const dt=new Date(t+'T12:00:00Z'); const add=(5-dt.getUTCDay()+7)%7; dt.setUTCDate(dt.getUTCDate()+add); const fri=dt.toISOString().slice(0,10); return c=>c.exp<=fri; }
  if(sel==='NEXTWEEK'){ const dt=new Date(t+'T12:00:00Z'); const add=(5-dt.getUTCDay()+7)%7; dt.setUTCDate(dt.getUTCDate()+add); const f1=dt.toISOString().slice(0,10); dt.setUTCDate(dt.getUTCDate()+7); const f2=dt.toISOString().slice(0,10); return c=>c.exp>f1&&c.exp<=f2; }
  return c=>c.exp===sel; }
const f2=v=>v==null?'–':nf(v,v%1?2:0);
function kv(L,S){ return L?[['Net GEX ($M/1%)',(L.net>0?'+':'')+nf(L.net,0)],['Gamma flip',f2(L.flip)],['Call wall',f2(L.cw)],['Put wall',f2(L.pw)],['Put/call OI',L.pcr!=null?nf(L.pcr,2):'–'],['Gross gamma ($M)',nf(L.gross,0)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join(''):'<div><small>Status</small><b>No contracts</b></div>'; }
function strikeChart(id,A,S,extra){ const x=A.map(o=>o.k); plot(id,[{x,y:A.map(o=>o.cg),type:'bar',name:'Call gamma',marker:{color:GRN}},{x,y:A.map(o=>o.pg),type:'bar',name:'Put gamma',marker:{color:RED}},{x,y:A.map(o=>o.cg+o.pg),type:'scatter',mode:'lines+markers',name:'Net',line:{color:YEL,width:2},marker:{size:4}}].concat(extra||[]),{barmode:'relative',xaxis:{title:'Strike'},yaxis:{title:'$M per 1% move'},shapes:[{type:'line',x0:S,x1:S,yref:'paper',y0:0,y1:1,line:{color:'#fff',dash:'dot',width:1}}]}); }

function renderExp(){ const d=X.data; if(!d) return; const now=Date.now(), t=etParts().date;
  const opts=[['ALL','All 8'],['0DTE','Nearest'],['WEEK','This week'],['NEXTWEEK','Next week']].concat(d.exps.map(e=>[e,e.slice(5)]));
  $('gfExp').innerHTML=opts.map(([v,l])=>`<button data-v="${v}" class="${v===X.sel?'on':''}">${l}</button>`).join(''); $('gfExp').querySelectorAll('button').forEach(b=>b.onclick=()=>{ X.sel=b.dataset.v; renderExp(); });
  const L=levels(d,d.spot,now,filtFor(X.sel,d)); $('gfKv').innerHTML=kv(L,d.spot);
  if(L) strikeChart('gfStrk',L.A,d.spot); else $('gfStrk').innerHTML='<div class="d2note" style="padding:20px">No contracts for this selection.</div>';
  $('gfNote1').textContent='Computed from today\'s open interest and implied vol at the current price. A single-expiry flip can be missing when that expiry never changes sign near spot.'; }

function renderProj(){ const d=X.data; if(!d) return; const dEl=$('gfDate'); const today=etParts().date;
  if(!X.projDate||X.projDate<=today){ const dt=new Date(today+'T12:00:00Z'); do{ dt.setUTCDate(dt.getUTCDate()+1); }while([0,6].includes(dt.getUTCDay())); X.projDate=dt.toISOString().slice(0,10); }
  dEl.value=X.projDate; dEl.min=today; $('gfSpot').value=X.projSpot||'';
  const t1=closeMs(X.projDate)-6.5*3600*1000, S1=parseFloat(X.projSpot)>0?parseFloat(X.projSpot):d.spot;  /* evaluate at the open (09:30 ET) of that date */
  const now=Date.now(), cur=levels(d,d.spot,now,null), pro=levels(d,S1,t1,null);
  const dropped=d.exps.filter(e=>closeMs(e)<=t1), kept=d.exps.filter(e=>closeMs(e)>t1);
  if(!pro){ $('gfPKv').innerHTML='<div><small>Status</small><b>Every loaded expiry has expired by then. Pick an earlier date.</b></div>'; $('gfProj').innerHTML=''; $('gfNote2').textContent=''; return; }
  const diff=(a,b,dp)=>a==null||b==null?'–':(b-a>0?'+':'')+nf(b-a,dp);
  $('gfPKv').innerHTML=[['Date',X.projDate+' open'],['Projected spot',nf(S1,2)],['Net GEX now → then',(cur.net>0?'+':'')+nf(cur.net,0)+' → '+(pro.net>0?'+':'')+nf(pro.net,0)],['Flip now → then',f2(cur.flip)+' → '+f2(pro.flip)+' ('+diff(cur.flip,pro.flip,2)+')'],['Call wall now → then',f2(cur.cw)+' → '+f2(pro.cw)],['Put wall now → then',f2(cur.pw)+' → '+f2(pro.pw)],['Expiries dropped',dropped.length?dropped.map(e=>e.slice(5)).join(', '):'none']].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
  const x=pro.A.map(o=>o.k), xc=cur.A.map(o=>o.k);
  plot('gfProj',[{x:xc,y:cur.A.map(o=>o.cg+o.pg),type:'scatter',mode:'lines',name:'Net now',line:{color:'#a8a8a8',width:2,dash:'dot'}},{x,y:pro.A.map(o=>o.cg),type:'bar',name:'Call gamma (then)',marker:{color:GRN}},{x,y:pro.A.map(o=>o.pg),type:'bar',name:'Put gamma (then)',marker:{color:RED}},{x,y:pro.A.map(o=>o.cg+o.pg),type:'scatter',mode:'lines+markers',name:'Net (then)',line:{color:YEL,width:2},marker:{size:4}}],{barmode:'relative',xaxis:{title:'Strike'},yaxis:{title:'$M per 1% move'},shapes:[{type:'line',x0:d.spot,x1:d.spot,yref:'paper',y0:0,y1:1,line:{color:'#fff',dash:'dot',width:1}}].concat(S1!==d.spot?[{type:'line',x0:S1,x1:S1,yref:'paper',y0:0,y1:1,line:{color:BLU,dash:'dash',width:1}}]:[])});
  $('gfNote2').textContent='A scenario, not a forecast: it keeps today\'s open interest and implied vol, removes contracts that expire before the chosen date, and ages the rest to that morning. New positions, OI changes and vol moves will shift the real levels. Only the 8 nearest expiries are loaded, so dates beyond the 8th expiry are missing the later ones.'; }

function renderLvl(){ const d=X.data; if(!d) return; const now=Date.now(), rows=d.exps.map(e=>({e,L:levels(d,d.spot,now,c=>c.exp===e)})).filter(r=>r.L), x=rows.map(r=>r.e.slice(5));
  const ln=(k,nm,c,dash)=>({x,y:rows.map(r=>r.L[k]),type:'scatter',mode:'lines+markers',name:nm,line:{color:c,width:1.8,dash},marker:{size:6},connectgaps:false});
  plot('gfLvl',[ln('flip','Gamma flip',AMB,'solid'),ln('cw','Call wall',GRN,'dot'),ln('pw','Put wall',RED,'dot'),{x,y:x.map(()=>d.spot),type:'scatter',mode:'lines',name:'Spot',line:{color:'#fff',width:1,dash:'dash'}}],{xaxis:{type:'category',title:'Expiry'},yaxis:{title:X.sym+' price'}});
  $('gfTbl').innerHTML='<table class="d2tbl" style="width:100%;margin-top:8px"><tr><th>Expiry</th><th>Net GEX</th><th>Flip</th><th>Call wall</th><th>Put wall</th><th>Put/call OI</th></tr>'+rows.map(r=>`<tr><td>${r.e}</td><td style="color:${r.L.net>=0?GRN:RED}">${(r.L.net>0?'+':'')+nf(r.L.net,0)}</td><td>${f2(r.L.flip)}</td><td>${f2(r.L.cw)}</td><td>${f2(r.L.pw)}</td><td>${r.L.pcr!=null?nf(r.L.pcr,2):'–'}</td></tr>`).join('')+'</table>';
  $('gfNote3').textContent='Each point uses only that expiry\'s contracts, so it shows where positioning on that date sits. It is not the combined level.'; }

function draw(){ renderExp(); renderProj(); renderLvl(); }
function render(){ if(!$('gfSym')) return;
  $('gfSym').innerHTML=Object.keys(SYMS).map(s=>`<button data-v="${s}" class="${s===X.sym?'on':''}">${s}</button>`).join(''); $('gfSym').querySelectorAll('button').forEach(b=>b.onclick=()=>{ X.sym=b.dataset.v; X.sel='ALL'; LS.set('d2.gf.sym',X.sym); render(); });
  $('gfGo').onclick=()=>{ X.projDate=$('gfDate').value; X.projSpot=$('gfSpot').value; LS.set('d2.gf.date',X.projDate); renderProj(); };
  $('gfReset').onclick=()=>{ X.projDate=''; X.projSpot=''; renderProj(); };
  load().then(draw); }
})();
