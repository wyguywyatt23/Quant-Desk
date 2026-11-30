/* QUOTE: look up a quote for any public company, by ticker or company name, plus a watchlist. Data comes from the local helper (/quote, /quotes, /qsearch). */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const HELPER='http://127.0.0.1:47653';
const css=document.createElement('link'); css.rel='stylesheet'; css.href='quote.css'; document.head.appendChild(css);
let cur=LS.get('qt.cur','AAPL'), recent=LS.get('qt.recent',['AAPL','MSFT','NVDA']), watch=LS.get('qt.watch',['AAPL','MSFT','NVDA','TSLA','SPY']), last=null, qid=0, sugT=null, sugI=-1;
const n=(v,d=2)=>v==null?'—':Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const big=v=>{ if(v==null) return '—'; const a=Math.abs(v); return a>=1e12?(v/1e12).toFixed(2)+'T':a>=1e9?(v/1e9).toFixed(2)+'B':a>=1e6?(v/1e6).toFixed(2)+'M':a>=1e3?(v/1e3).toFixed(1)+'K':String(Math.round(v)); };
const sg=v=>v==null?'':(v>=0?'+':'')+n(v);
const cls=v=>v==null?'':v>=0?'qup':'qdn';
const msg=t=>{ const e=$('qMsg'); if(e) e.textContent=t||''; };
function getJSON(path){ return fetch(HELPER+path).then(r=>r.json().then(j=>{ if(!r.ok||j.error) throw new Error(j.error||('HTTP '+r.status)); return j; })); }

B.addPage('quote','QUOTE · Company quotes','Look up a live quote for any public company: type a ticker or part of the company name. Shows price, day and 52-week range, volume, market cap and valuation, with a watchlist underneath.',
`<div class="qw"><div class="qbar"><input id="qIn" placeholder="ticker or company name (e.g. AAPL, tesla)" spellcheck="false" autocomplete="off"><button class="primary" id="qGo">QUOTE</button><span class="qchips" id="qChips"></span><span class="qmsg" id="qMsg"></span><div class="qsug" id="qSug"></div></div>
<div class="qgrid"><div class="qbox"><h2>Quote <small id="qAsof"></small></h2><div id="qCard"><div class="qhead"><div class="sub">Type a ticker or company name above.</div></div></div></div>
<div class="qbox"><h2>Watchlist <small>click a row to open · refreshes every 20 s</small></h2><div style="padding:6px 8px"><input id="qW" placeholder="add ticker" style="width:110px;background:#000;color:#ffd400;border:1px solid #4a3410;padding:2px 6px;font:inherit;font-size:12px"> <button class="qbtn" id="qWA">Add</button></div><table id="qWT"></table></div></div>
<div class="qnote">Quotes come from Yahoo Finance through your local data helper, so they can be delayed up to 15 minutes depending on the exchange. It needs the updater running.</div></div>`);
B.addTab('quote','QUOTE · Quotes','[data-tab="journal"]','');
B.TABMAP.QUOTE=B.TABMAP.QUOTES=B.TABMAP.Q='quote';

function chips(){ $('qChips').innerHTML=recent.map(s=>`<button data-s="${esc(s)}">${esc(s)}</button>`).join(''); $('qChips').querySelectorAll('button').forEach(b=>b.onclick=()=>open(b.dataset.s)); }
function card(q){
  const p=q.price, rng=(a,b)=>a!=null&&b!=null&&b>a&&p!=null?Math.max(0,Math.min(100,(p-a)/(b-a)*100)):null;
  const dr=rng(q.lo,q.hi), yr=rng(q.y_lo,q.y_hi), cr=q.cur&&q.cur!=='USD'?' '+esc(q.cur):'';
  const ext=(q.state&&/PRE/.test(q.state)&&q.pre!=null)?`Pre-market ${n(q.pre)}`:(q.state&&/POST|CLOSED/.test(q.state)&&q.post!=null)?`After hours ${n(q.post)}`:'';
  const bar=(lbl,a,b,pos)=>pos==null?'':`<div class="qrng">${lbl}<div class="bar"><i style="left:calc(${pos}% - 1px)"></i></div><div class="ends"><span>${n(a)}</span><span>${n(b)}</span></div></div>`;
  const row=(k,v)=>`<div><span>${k}</span><b>${v}</b></div>`;
  const vr=q.vol!=null&&q.avgVol?(q.vol/q.avgVol).toFixed(2)+'× avg':'';
  return `<div class="qhead"><div class="nm">${esc(q.name)} <span style="color:#a8690f;font-weight:400">${esc(q.sym)}</span></div><div class="sub">${esc([q.exch,q.type,q.sector,q.industry].filter(Boolean).join(' · '))}</div>
<div class="px">${n(q.price)}${cr}<span class="ch ${cls(q.chg)}">${sg(q.chg)} (${q.pct==null?'—':(q.pct>=0?'+':'')+n(q.pct)+'%'})</span></div>${ext?`<div class="ext">${ext}</div>`:''}
<div class="act"><button class="qbtn" id="qChart">Open chart</button><button class="qbtn" id="qAdd">+ Watchlist</button><a class="qbtn" style="text-decoration:none" target="_blank" rel="noopener" href="https://finance.yahoo.com/quote/${encodeURIComponent(q.sym)}">Yahoo page</a></div></div>
${bar('Day range',q.lo,q.hi,dr)}${bar('52-week range',q.y_lo,q.y_hi,yr)}
<div class="qstats">${row('Open',n(q.open))}${row('Prev close',n(q.prev))}${row('Bid / Ask',(q.bid||q.ask)?n(q.bid)+' / '+n(q.ask):'—')}${row('Volume',big(q.vol)+(vr?' · '+vr:''))}${row('Market cap',big(q.cap))}${row('P/E (ttm)',q.pe==null?'—':n(q.pe,1))}${row('Forward P/E',q.fpe==null?'—':n(q.fpe,1))}${row('EPS (ttm)',n(q.eps))}${row('Dividend',q.div?n(q.div)+(q.dyield?' · '+n(q.dyield)+'%':''):'—')}${row('Beta',n(q.beta))}${row('50-day avg',n(q.ma50))}${row('200-day avg',n(q.ma200))}${row('Analyst target',q.target?n(q.target):'—')}${row('Consensus',esc(q.rec||'—'))}</div>`;
}
function open(sym){
  sym=String(sym||'').trim(); if(!sym) return; const id=++qid; $('qIn').value=sym; hideSug(); msg('Looking up '+sym+'…');
  const looksTicker=/^[A-Za-z0-9.\-^=]{1,10}$/.test(sym);
  const byName=()=>getJSON('/qsearch?q='+encodeURIComponent(sym)).then(r=>{ const h=(r.results||[])[0]; if(!h) throw new Error('nothing found for “'+sym+'”'); return getJSON('/quote?sym='+encodeURIComponent(h.sym)); });
  (looksTicker?getJSON('/quote?sym='+encodeURIComponent(sym.toUpperCase())).catch(()=>byName()):byName()).then(q=>{
    if(id!==qid) return; last=q; cur=q.sym; LS.set('qt.cur',cur); recent=[cur].concat(recent.filter(x=>x!==cur)).slice(0,8); LS.set('qt.recent',recent); chips();
    $('qIn').value=''; $('qCard').innerHTML=card(q); $('qAsof').textContent='as of '+q.asof; msg('');
    $('qChart').onclick=()=>window.bbSpot&&window.bbSpot(q.sym); $('qAdd').onclick=()=>addW(q.sym);
  }).catch(e=>{ if(id!==qid) return; msg(/Failed to fetch|NetworkError/.test(e.message)?'Can’t reach the data helper. Is the updater running?':e.message); });
}
function addW(s){ s=String(s||'').trim().toUpperCase(); if(!/^[A-Z0-9.\-^=]{1,10}$/.test(s)||watch.includes(s)) return; watch.push(s); LS.set('qt.watch',watch); loadW(); }
function loadW(){
  if(!watch.length){ $('qWT').innerHTML='<tr><td>Empty. Add a ticker above.</td></tr>'; return; }
  getJSON('/quotes?syms='+encodeURIComponent(watch.join(','))).then(r=>{
    $('qWT').innerHTML='<tr><th>Symbol</th><th class="num">Last</th><th class="num">Chg</th><th class="num">%</th><th class="num">Volume</th><th class="num">Mkt cap</th><th></th></tr>'+(r.quotes||[]).map(q=>q.error?`<tr data-s="${esc(q.sym)}"><td>${esc(q.sym)}</td><td colspan="5" style="color:#8a6a2a">${esc(q.error)}</td><td class="x" data-x="${esc(q.sym)}">✕</td></tr>`:`<tr data-s="${esc(q.sym)}"><td><b>${esc(q.sym)}</b></td><td class="num">${n(q.price)}</td><td class="num ${cls(q.chg)}">${sg(q.chg)}</td><td class="num ${cls(q.pct)}">${q.pct==null?'—':(q.pct>=0?'+':'')+n(q.pct)+'%'}</td><td class="num">${big(q.vol)}</td><td class="num">${big(q.cap)}</td><td class="x" data-x="${esc(q.sym)}">✕</td></tr>`).join('');
    $('qWT').querySelectorAll('tr[data-s]').forEach(tr=>tr.onclick=e=>{ const x=e.target.closest('[data-x]'); if(x){ watch=watch.filter(s=>s!==x.dataset.x); LS.set('qt.watch',watch); loadW(); return; } open(tr.dataset.s); });
  }).catch(()=>{ $('qWT').innerHTML='<tr><td>Can’t reach the data helper. Is the updater running?</td></tr>'; });
}
function hideSug(){ $('qSug').style.display='none'; sugI=-1; }
function suggest(){
  const v=$('qIn').value.trim(); if(v.length<2){ hideSug(); return; }
  clearTimeout(sugT); sugT=setTimeout(()=>getJSON('/qsearch?q='+encodeURIComponent(v)).then(r=>{
    const a=(r.results||[]); if(!a.length||$('qIn').value.trim()!==v){ hideSug(); return; }
    $('qSug').innerHTML=a.map(x=>`<div data-s="${esc(x.sym)}"><b>${esc(x.sym)}</b> ${esc(x.name)}<small>${esc([x.exch,x.type].filter(Boolean).join(' · '))}</small></div>`).join(''); $('qSug').style.display='block'; sugI=-1;
    $('qSug').querySelectorAll('div').forEach(d=>d.onmousedown=e=>{ e.preventDefault(); open(d.dataset.s); });
  }).catch(hideSug),220);
}
function init(){
  if(!$('qIn')||$('qIn').dataset.b) return; $('qIn').dataset.b=1; chips(); loadW(); if(cur) open(cur);
  $('qIn').addEventListener('input',suggest);
  $('qIn').addEventListener('blur',()=>setTimeout(hideSug,120));
  $('qIn').addEventListener('keydown',e=>{ e.stopPropagation(); const items=[...$('qSug').querySelectorAll('div')];
    if(e.key==='ArrowDown'&&items.length){ e.preventDefault(); sugI=(sugI+1)%items.length; items.forEach((d,i)=>d.classList.toggle('on',i===sugI)); }
    else if(e.key==='ArrowUp'&&items.length){ e.preventDefault(); sugI=(sugI+items.length-1)%items.length; items.forEach((d,i)=>d.classList.toggle('on',i===sugI)); }
    else if(e.key==='Enter'){ e.preventDefault(); open(sugI>=0&&items[sugI]?items[sugI].dataset.s:$('qIn').value); }
    else if(e.key==='Escape') hideSug(); });
  $('qGo').onclick=()=>open($('qIn').value||cur);
  $('qWA').onclick=()=>{ addW($('qW').value); $('qW').value=''; };
  $('qW').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter'){ addW($('qW').value); $('qW').value=''; } });
  setInterval(()=>{ const pg=$('qWT'); if(!pg||!pg.offsetParent) return; loadW(); if(last&&!$('qIn').value){ getJSON('/quote?sym='+encodeURIComponent(last.sym)).then(q=>{ if(q.sym!==cur) return; last=q; $('qCard').innerHTML=card(q); $('qAsof').textContent='as of '+q.asof; $('qChart').onclick=()=>window.bbSpot&&window.bbSpot(q.sym); $('qAdd').onclick=()=>addW(q.sym); }).catch(()=>{}); } },20000);
}
B.PAGE_RENDER=B.PAGE_RENDER||{}; B.PAGE_RENDER.quote=init;
window.bbQuote=function(sym){ window.showTab('quote'); setTimeout(()=>{ init(); if(sym) open(sym); },0); };

/* The sidebar's top-left search box: Enter on text that is not a tab name opens a quote for it (a ticker or part of a company name).
   A leading $ or Shift+Enter always means a quote, so tickers that look like tab names (GE, MS...) still work. */
(function(){
  let tries=0;
  (function hook(){
    const box=document.getElementById('navFind');
    if(!box){ if(++tries<40) setTimeout(hook,250); return; }
    if(box.dataset.qt) return; box.dataset.qt=1;
    box.placeholder='Find a tab or ticker  (Ctrl+K)';
    box.addEventListener('keydown',e=>{
      if(e.key!=='Enter') return;
      let v=box.value.trim(); if(!v) return;
      const force=e.shiftKey||v[0]==='$'; v=v.replace(/^\$/,'').trim(); if(!v) return;
      const tabs=[...document.querySelectorAll('nav.side .tab')].filter(t=>!t.classList.contains('nv-hide'));
      if(!force&&tabs.length) return;                     /* a tab matches: let the normal tab search handle it */
      e.preventDefault(); e.stopImmediatePropagation();
      box.value=''; box.dispatchEvent(new Event('input')); box.blur();
      window.bbQuote(v);
    },true);
  })();
})();
})();
