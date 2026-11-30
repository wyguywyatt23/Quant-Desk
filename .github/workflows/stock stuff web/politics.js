/* POL: congressional trade disclosures (STOCK Act). Data lives in politics-data.js (window.POL), refreshed on demand. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='politics.css'; document.head.appendChild(css);
const MID=[0,8000,32500,75000,175000,375000,750000,3000000];
const LO=[0,1001,15001,50001,100001,250001,500001,1000001], HI=[0,15000,50000,100000,250000,500000,1000000,5000000];
const money=v=>{ const a=Math.abs(v), s=v<0?'-':''; return a>=1e6?s+'$'+(a/1e6).toFixed(a>=1e7?0:1)+'M':a>=1e3?s+'$'+Math.round(a/1e3)+'K':s+'$'+Math.round(a); };
const range=b=>money(LO[b]).replace('$1K','$1K')+' – '+money(HI[b]);
const day=s=>Date.parse(s+'T00:00:00Z')/864e5;
const F=Object.assign({q:'',pol:'',party:'',side:'',win:'0',opt:true},LS.get('pol.f',{}));
const save=()=>LS.set('pol.f',F);
B.addPage('pol','POL · Politics','Disclosed stock trades by members of Congress, from STOCK Act filings. Amounts are ranges, and filings arrive up to 45 days after the trade.',
`<div class="pw"><div class="polbar"><input id="polQ" placeholder="ticker or name" spellcheck="false"><div class="seg" id="polParty"><button data-v="">All</button><button data-v="D">Dem</button><button data-v="R">Rep</button></div><div class="seg" id="polSide"><button data-v="">All</button><button data-v="B">Buys</button><button data-v="S">Sells</button></div><div class="seg" id="polWin"><button data-v="30">30d</button><button data-v="90">90d</button><button data-v="365">1y</button><button data-v="0">All</button></div><label class="polchk"><input type="checkbox" id="polOpt"> include options</label><span class="polchip" id="polChip"></span><span class="pohint" id="polAsof"></span></div>
<div class="polgrid"><div class="polbox"><h2>Politicians <small>click to filter</small></h2><div class="polscroll" style="max-height:330px"><table id="polPeople"></table></div></div><div class="polbox"><h2>Most traded tickers <small>click to filter</small></h2><div class="polscroll" style="max-height:330px"><table id="polTick"></table></div></div></div>
<div class="polbox"><h2>Disclosed trades <span id="polCount"></span></h2><div class="polscroll" style="max-height:520px"><table id="polTbl"></table></div></div>
<div class="polnote">Source: public STOCK Act disclosures, from TipRanks (pulled through Robinhood) and, for newer trades, the free Bargo Congress Trades API (bargo.ai), which updates automatically whenever the updater is running. Dollar amounts are the disclosed ranges (shown as estimates when summed), and each filing is a look back at a trade made up to 45 days earlier, so this is history, not a live signal and not a recommendation. Not shown: the President, Vice President and cabinet file annual reports in a different system, and the feed has no entries for them. Tracked so far: <span id="polWho"></span>.</div></div>`);

function data(){ return window.POL||{rows:[],people:{},updated:null}; }
function mine(){ try{ const a=B.allSyms&&B.allSyms(); return new Set(Array.isArray(a)?a:Object.keys(a||{})); }catch(e){ return new Set(); } }
function filtered(ignore){
  const D=data(), now=Date.now()/864e5, q=F.q.trim().toUpperCase();
  return D.rows.filter(r=>{
    const p=D.people[r[0]]; if(!p) return false;
    if(!F.opt && r[3]==='O') return false;
    if(F.party && p.party!==F.party) return false;
    if(F.side && r[2]!==F.side) return false;
    if(+F.win && now-day(r[6])>+F.win) return false;
    if(ignore!=='pol' && F.pol && r[0]!==F.pol) return false;
    if(ignore!=='tick' && q){ if(!(r[1]===q || p.name.toUpperCase().includes(q))) return false; }
    return true;
  });
}
const nm=k=>{ const p=data().people[k]; return p?p.name:k; };
const sd=s=>s.slice(2).replace(/-/g,'/');
function render(){
  const D=data(), M=mine();
  $('polQ').value=F.q; $('polOpt').checked=F.opt;
  document.querySelectorAll('#polParty button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.party));
  document.querySelectorAll('#polSide button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.side));
  document.querySelectorAll('#polWin button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(F.win)));
  $('polChip').innerHTML=F.pol?`<button id="polClr">${esc(nm(F.pol))} ✕</button>`:'';
  if(F.pol) $('polClr').onclick=()=>{ F.pol=''; save(); render(); };
  $('polWho').textContent=Object.values(D.people||{}).map(p=>p.name).join(', ')||'none';
  $('polAsof').innerHTML=D.updated?('data pulled '+D.updated.slice(0,10)+' · '+D.rows.length+' filings'+(/Bargo/.test(D.source||'')?' · newer trades via <a href="https://www.bargo.ai/free-apis/congress" target="_blank" rel="noopener" style="color:#ff9f1a">Bargo Congress Trades API</a>':'')):'no data yet';
  // people
  const rowsP=filtered('pol'), by={};
  rowsP.forEach(r=>{ const o=by[r[0]]||(by[r[0]]={n:0,b:0,s:0,flow:0,last:''}); o.n++; const m=MID[r[4]]; if(r[2]==='B'){o.b++;o.flow+=m;} else if(r[2]==='S'){o.s++;o.flow-=m;} if(r[6]>o.last) o.last=r[6]; });
  const pe=Object.entries(by).sort((a,b)=>b[1].n-a[1].n);
  $('polPeople').innerHTML='<tr><th>Name</th><th></th><th>Trades</th><th>Buys</th><th>Sells</th><th>Est. net</th><th>Last filed</th></tr>'+pe.map(([k,o])=>{ const p=D.people[k]; return `<tr class="${F.pol===k?'sel':''}" data-k="${k}"><td>${esc(p.name)}${p.status?` <small class="gy">(${p.status.toLowerCase()})</small>`:''}</td><td class="pty ${p.party}">${p.party}</td><td>${o.n}</td><td class="up">${o.b}</td><td class="dn">${o.s}</td><td class="${o.flow>=0?'up':'dn'}">${money(o.flow)}</td><td>${sd(o.last)}</td></tr>`; }).join('')||'<tr><td>No matches</td></tr>';
  $('polPeople').querySelectorAll('tr[data-k]').forEach(tr=>tr.onclick=()=>{ F.pol=F.pol===tr.dataset.k?'':tr.dataset.k; save(); render(); });
  // tickers
  const rowsT=filtered('tick').filter(r=>r[1]), bt={};
  rowsT.forEach(r=>{ const o=bt[r[1]]||(bt[r[1]]={b:0,s:0,p:new Set(),flow:0}); if(r[2]==='B'){o.b++;o.flow+=MID[r[4]];} else if(r[2]==='S'){o.s++;o.flow-=MID[r[4]];} o.p.add(r[0]); });
  const te=Object.entries(bt).sort((a,b)=>(b[1].b+b[1].s)-(a[1].b+a[1].s)||b[1].p.size-a[1].p.size).slice(0,60);
  $('polTick').innerHTML='<tr><th>Ticker</th><th>Buys</th><th>Sells</th><th>People</th><th>Est. net</th></tr>'+te.map(([s,o])=>`<tr data-s="${esc(s)}" class="${F.q.toUpperCase()===s?'sel':''}"><td><b>${esc(s)}</b>${M.has(s)?' <span class="mine" title="in your lists">★</span>':''}</td><td class="up">${o.b}</td><td class="dn">${o.s}</td><td>${o.p.size}</td><td class="${o.flow>=0?'up':'dn'}">${money(o.flow)}</td></tr>`).join('')||'<tr><td>No matches</td></tr>';
  $('polTick').querySelectorAll('tr[data-s]').forEach(tr=>tr.onclick=()=>{ F.q=F.q.toUpperCase()===tr.dataset.s?'':tr.dataset.s; save(); render(); });
  // trades
  const rows=filtered().slice().sort((a,b)=>b[6].localeCompare(a[6])||b[5].localeCompare(a[5]));
  $('polCount').textContent='· '+rows.length;
  $('polTbl').innerHTML='<tr><th>Filed</th><th>Traded</th><th>Lag</th><th>Who</th><th></th><th>Ticker</th><th>Side</th><th>Type</th><th>Amount (range)</th></tr>'+rows.slice(0,400).map(r=>{ const p=D.people[r[0]], lag=Math.round(day(r[6])-day(r[5])); const side=r[2]==='B'?'<td class="up">BUY</td>':r[2]==='S'?'<td class="dn">SELL</td>':'<td class="gy">—</td>';
    return `<tr><td>${sd(r[6])}</td><td>${sd(r[5])}</td><td class="gy">${lag}d</td><td>${esc(p.name)}</td><td class="pty ${p.party}">${p.party}</td><td class="tk" data-s="${esc(r[1])}"><b>${esc(r[1])||'?'}</b>${M.has(r[1])?' <span class="mine">★</span>':''}</td>${side}<td>${r[3]==='O'?'OPTION':'STOCK'}</td><td>${range(r[4])}</td></tr>`; }).join('');
  $('polTbl').querySelectorAll('td.tk').forEach(td=>td.onclick=()=>{ if(td.dataset.s&&window.bbSpot) bbSpot(td.dataset.s); });
}
function wire(){
  $('polQ').addEventListener('keydown',e=>e.stopPropagation()); $('polQ').addEventListener('input',e=>{ F.q=e.target.value; save(); render(); });
  const seg=(id,key)=>document.querySelectorAll(id+' button').forEach(b=>b.onclick=()=>{ F[key]=b.dataset.v; save(); render(); });
  seg('#polParty','party'); seg('#polSide','side'); seg('#polWin','win');
  $('polOpt').onchange=e=>{ F.opt=e.target.checked; save(); render(); };
}
wire();
(function(){ const ld=()=>{ try{ const o=document.getElementById('bbPOL'); if(o) o.remove(); const x=document.createElement('script'); x.id='bbPOL'; x.src='politics-data.js?'+Date.now(); x.onload=()=>{ const p=document.getElementById('page-pol'); if(p&&p.classList.contains('active')) render(); }; document.head.appendChild(x); }catch(e){} }; setInterval(ld,60000); })();
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 14h12M3 14V7M13 14V7M6 14V7M10 14V7M1.5 6.5 8 2l6.5 4.5"/></svg>';
B.TABMAP.POL='pol'; B.TABMAP.POLITICS='pol'; B.TABMAP.CONGRESS='pol'; B.SUG.push(['POL','congress trades']);
B.addTab('pol','POL · Politics','[data-tab="journal"]',IC);
if(!B.SFK.includes('pol')) B.SFK.push('pol');
B.PAGE_RENDER.pol=render;
})();
