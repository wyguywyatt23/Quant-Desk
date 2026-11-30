/* HF: hedge funds ranked by AUM, with the Schedule 13D and 13D/A filings they have made, straight from the SEC.
   Data lives in hf-data.js (window.HF), refreshed by update_hf.py inside the background updater. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const HELPER='http://127.0.0.1:47653';
const css=document.createElement('link'); css.rel='stylesheet'; css.href='hf.css'; document.head.appendChild(css);
const day=s=>Date.parse(s+'T00:00:00Z')/864e5;
const F=Object.assign({q:'',fund:'',form:'',win:'0',dir:'asc',only:false},LS.get('hf.f',{}));
const save=()=>LS.set('hf.f',F);
const sd=s=>s.slice(2).replace(/-/g,'/');
const bn=v=>v==null?'—':'$'+(v>=1e3?(v/1e3).toFixed(v>=1e4?0:1)+'B':Math.round(v)+'M');
B.addPage('hf','HF · Hedge funds','Hedge funds ranked by assets under management, with every Schedule 13D and 13D/A they file with the SEC. A 13D means the fund holds over 5% of a company and may try to influence it; a 13D/A is an update to an earlier one.',
`<div class="pw"><div class="hfbar"><input id="hfQ" placeholder="fund, stock or ticker" spellcheck="false"><div class="seg" id="hfForm"><button data-v="">All forms</button><button data-v="13D">13D</button><button data-v="13D/A">13D/A</button></div><div class="seg" id="hfWin"><button data-v="30">30d</button><button data-v="90">90d</button><button data-v="180">180d</button><button data-v="0">All</button></div><button class="hfdir" id="hfDir"></button><label class="hfchk"><input type="checkbox" id="hfOnly"> only funds with filings</label><span class="hfchip" id="hfChip"></span><span class="hfhint" id="hfAsof"></span></div>
<div class="hfgrid"><div class="hfbox"><h2>Top hedge funds by AUM <small>click to filter</small></h2><div class="hfscroll" style="max-height:640px"><table id="hfFunds"></table></div></div><div class="hfbox"><h2>13D / 13D/A filings <span id="hfCount"></span></h2><div class="hfscroll" style="max-height:640px"><table id="hfTbl"></table></div></div></div>
<div class="hfnote">Source: SEC EDGAR daily filing index, read for Schedule 13D and 13D/A filings whose filer name matches a fund in the list (the stake and share count are the fund's own figures from the filing's cover page, and click a ticker to open its chart; a fund often files through its funds or its manager, such as "Elliott Associates", so those count for the fund). Fund list and AUM are from hedgelists.com (2026); AUM figures from public lists are rough and not always comparable (some include leverage or non-hedge-fund assets). The list holds <span id="hfNf"></span> funds. To track more, add them to hf-funds-extra.json. Filings are history, not a signal and not a recommendation.</div></div>`);

function data(){ return window.HF||{funds:[],rows:[],updated:null,scanned:null}; }
function inWin(r,now){ return !+F.win || now-day(r[0])<=+F.win; }
function qmatch(r){ const q=F.q.trim().toUpperCase(); if(!q) return true; return r[2].toUpperCase().includes(q)||r[3].toUpperCase().includes(q)||r[4].toUpperCase().includes(q)||r[5]===q; }
function rowsFor(ignoreFund){
  const D=data(), now=Date.now()/864e5;
  return D.rows.filter(r=>(!F.form||r[1]===F.form)&&inWin(r,now)&&qmatch(r)&&(ignoreFund||!F.fund||r[2]===F.fund));
}
function render(){
  const D=data(), M=(()=>{ try{ const a=B.allSyms&&B.allSyms(); return new Set(Array.isArray(a)?a:Object.keys(a||{})); }catch(e){ return new Set(); } })();
  $('hfQ').value=F.q; $('hfOnly').checked=F.only;
  document.querySelectorAll('#hfForm button').forEach(b=>b.classList.toggle('on',b.dataset.v===F.form));
  document.querySelectorAll('#hfWin button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(F.win)));
  $('hfDir').textContent=F.dir==='asc'?'Oldest first ↑':'Newest first ↓';
  $('hfChip').innerHTML=F.fund?`<button id="hfClr">${esc(F.fund)} ✕</button>`:'';
  if(F.fund) $('hfClr').onclick=()=>{ F.fund=''; save(); render(); };
  $('hfNf').textContent=D.funds.length;
  $('hfAsof').textContent=D.updated?('data pulled '+D.updated.slice(0,10)+' · filings read through '+(D.scanned||'?')+' · '+D.rows.length+' filings'):'no filings loaded yet';
  // funds
  const base=rowsFor(true), cnt={};
  base.forEach(r=>{ cnt[r[2]]=(cnt[r[2]]||0)+1; });
  const fl=D.funds.filter(f=>!F.only||cnt[f[1]]);
  $('hfFunds').innerHTML='<tr><th>#</th><th>Fund</th><th></th><th>AUM</th><th>Filings</th></tr>'+(fl.map(f=>`<tr data-f="${esc(f[1])}" class="${F.fund===f[1]?'sel':''}"><td class="gy">${f[0]}</td><td>${esc(f[1])}</td><td class="gy">${esc(f[2])}</td><td>${bn(f[3])}</td><td class="${cnt[f[1]]?'up':'gy'}">${cnt[f[1]]||0}</td></tr>`).join('')||'<tr><td colspan="5">No matches</td></tr>');
  $('hfFunds').querySelectorAll('tr[data-f]').forEach(tr=>tr.onclick=()=>{ F.fund=F.fund===tr.dataset.f?'':tr.dataset.f; save(); render(); });
  // filings, earliest to latest by default
  const rank={}; D.funds.forEach(f=>{ rank[f[1]]=f[0]; });
  const s=F.dir==='asc'?1:-1;
  const rows=rowsFor(false).slice().sort((a,b)=>s*a[0].localeCompare(b[0])||(rank[a[2]]||1e9)-(rank[b[2]]||1e9)||a[3].localeCompare(b[3]));
  $('hfCount').textContent='· '+rows.length;
  const empty=D.rows.length?'No filings match these filters.':'No filings yet. Press Update filings: the first run reads the last 180 days from the SEC and can take several minutes.';
  const pc=v=>v==null?'<span class="gy">—</span>':v.toFixed(v>=10?1:2).replace(/\.?0+$/,'')+'%', sh=v=>v==null?'<span class="gy">—</span>':Math.round(v).toLocaleString('en-US');
  $('hfTbl').innerHTML='<tr><th>#</th><th>Filed</th><th>Form</th><th>Fund</th><th>AUM #</th><th>Filed by</th><th>Stock</th><th>Ticker</th><th>Stake</th><th>Shares</th><th>SEC</th></tr>'+(rows.slice(0,1500).map((r,i)=>`<tr><td class="gy">${i+1}</td><td>${sd(r[0])}</td><td class="${r[1]==='13D'?'up':'am'}">${r[1]}</td><td>${esc(r[2])}</td><td class="gy">${rank[r[2]]||''}</td><td class="gy">${esc(r[3])}</td><td>${esc(r[4])||'?'}${r[10]?`<div class="gy sm">${esc(r[10])}${r[11]?' · '+esc(r[11]):''}</div>`:''}</td><td class="tk" data-s="${esc(r[5])}">${r[5]?'<b>'+esc(r[5])+'</b>'+(M.has(r[5])?' <span class="mine">★</span>':''):''}</td><td class="num">${pc(r[8])}</td><td class="num">${sh(r[9])}</td><td><a href="${esc(r[6])}" target="_blank" rel="noopener">filing</a></td></tr>`).join('')||`<tr><td colspan="11">${empty}</td></tr>`);
  $('hfTbl').querySelectorAll('td.tk').forEach(td=>td.onclick=()=>{ if(td.dataset.s&&window.bbSpot) bbSpot(td.dataset.s); });
}
// Update button: asks the background updater to read new filings from the SEC now
function makeUpdate(){
  const bar=document.querySelector('#page-hf .hfbar'); if(!bar||$('hfUpd')) return;
  const w=document.createElement('span'); w.innerHTML='<button class="hfupd" id="hfUpd" title="Read new 13D filings from the SEC now (this also runs by itself every few hours while the updater is running)">Update filings</button><span class="hfmsg" id="hfMsg"></span>';
  bar.appendChild(w);
  const msg=$('hfMsg'), btn=$('hfUpd'), say=t=>{ msg.textContent=t||''; }, getJ=u=>fetch(HELPER+u).then(r=>r.json());
  let busy=false;
  async function poll(){
    for(;;){
      let st; try{ st=await getJ('/hf/status'); }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
      if(st.running){ say('Reading SEC filings…'); await new Promise(r=>setTimeout(r,3000)); continue; }
      if(st.state==='done'){ await reload(); say('Updated · '+(st.message||'')); }
      else if(st.state==='error'){ say('Update failed: '+(st.error||'unknown error')); }
      else say('');
      return;
    }
  }
  btn.onclick=async()=>{
    if(busy) return; busy=true; btn.disabled=true; say('Starting…');
    try{ const r=await getJ('/hf/refresh'); if(r.error){ say('Update unavailable: '+r.error); } else await poll(); }
    catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
    busy=false; btn.disabled=false;
  };
}
function reload(){ return new Promise(res=>{ try{ const o=document.getElementById('bbHF'); if(o) o.remove(); const x=document.createElement('script'); x.id='bbHF'; x.src='hf-data.js?'+Date.now(); x.onload=()=>{ const p=document.getElementById('page-hf'); if(p&&p.classList.contains('active')) render(); res(); }; x.onerror=res; document.head.appendChild(x); }catch(e){ res(); } }); }
function wire(){
  $('hfQ').addEventListener('keydown',e=>e.stopPropagation()); $('hfQ').addEventListener('input',e=>{ F.q=e.target.value; save(); render(); });
  const seg=(id,key)=>document.querySelectorAll(id+' button').forEach(b=>b.onclick=()=>{ F[key]=b.dataset.v; save(); render(); });
  seg('#hfForm','form'); seg('#hfWin','win');
  $('hfDir').onclick=()=>{ F.dir=F.dir==='asc'?'desc':'asc'; save(); render(); };
  $('hfOnly').onchange=e=>{ F.only=e.target.checked; save(); render(); };
  makeUpdate();
}
wire();
setInterval(()=>{ reload(); },60000);
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 13.5h12M3.5 13.5V8M7 13.5V4M10.5 13.5V6.5M14 13.5V2.5"/></svg>';
B.TABMAP.HF='hf'; B.TABMAP.FUNDS='hf'; B.TABMAP['13D']='hf'; B.SUG.push(['HF','hedge fund 13Ds']);
B.addTab('hf','HF · Hedge funds','[data-tab="journal"]',IC);
if(!B.SFK.includes('hf')) B.SFK.push('hf');
B.PAGE_RENDER.hf=render;
})();
