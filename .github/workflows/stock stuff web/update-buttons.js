/* Update buttons for the data that does not refresh by itself: Portfolio (prices, option marks, fundamentals, earnings dates) and Politics (new congressional trades).
   They call the local data helper in update_live.py. Top 500 has its own Refresh button. */
(function(){
'use strict';
const HELPER='http://127.0.0.1:47653';
const $=id=>document.getElementById(id);
const getJ=u=>fetch(HELPER+u).then(r=>r.json());
const css=document.createElement('style');
css.textContent='.updbtn{background:#140d02;color:#ff9f1a;border:1px solid #4a3410;padding:3px 12px;cursor:pointer;border-radius:4px;font:inherit;font-size:12px}.updbtn:disabled{opacity:.5;cursor:wait}.updmsg{margin-left:10px;font-size:12px;opacity:.85}.updwrap{margin-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:4px}';
document.head.appendChild(css);
function makeBtn(host,id,label,title,cfg){
  if(!host||$(id)) return null;
  const w=document.createElement('span'); w.className=host.classList.contains('polbar')?'':'updwrap';
  w.innerHTML=`<button class="updbtn" id="${id}" title="${title}">${label}</button><span class="updmsg" id="${id}Msg"></span>`;
  host.appendChild(w);
  const btn=$(id), msg=$(id+'Msg'); let busy=false;
  const say=t=>{ msg.textContent=t||''; };
  async function poll(){
    for(;;){
      let st; try{ st=await getJ(cfg.status); }catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); return; }
      if(st.running||st.state==='running'&&st.running){ say(cfg.running(st)); await new Promise(r=>setTimeout(r,2500)); continue; }
      if(st.state==='done'){ await cfg.done(st); say('Updated · '+(st.message||'')); }
      else if(st.state==='error'){ say('Update failed: '+(st.error||'unknown error')); }
      else say(st.state==='interrupted'?'The last update was interrupted. Press Update again.':'');
      return;
    }
  }
  btn.onclick=async()=>{
    if(busy) return; busy=true; btn.disabled=true; say('Starting…');
    try{ const r=await getJ(cfg.start); if(r.error){ say('Update unavailable: '+r.error); } else await poll(); }
    catch(e){ say('Could not reach the updater. Run restart_auto_update.bat, then try again.'); }
    busy=false; btn.disabled=false;
  };
  return {say};
}
function reload(src,id){ return new Promise(res=>{ const o=document.getElementById(id); if(o) o.remove(); const x=document.createElement('script'); x.id=id; x.src=src+'?'+Date.now(); x.onload=res; x.onerror=res; document.head.appendChild(x); }); }
function setup(){
  const head=document.querySelector('#page-portfolio .page-head');
  if(head){
    const b=makeBtn(head,'pfUpd','Update prices &amp; data','Refresh stock prices, option marks, fundamentals and earnings dates from Yahoo. Positions, cash and realized P&amp;L come from Robinhood and are not changed.',{
      start:'/portfolio/refresh', status:'/portfolio/status', running:st=>'Updating '+(st.message||'')+'…',
      done:async()=>{ await reload('portfolio-data.js','pfScript'); if(typeof renderPortfolio==='function') renderPortfolio(); stamp(); } });
    const note=document.createElement('div'); note.className='note'; note.id='pfUpdNote'; note.style.cssText='margin-top:4px;font-size:12px;opacity:.75';
    note.textContent='Positions, cash, buying power and realized P&L only change when your Robinhood trades are synced. Ask Claude to update your portfolio.'; head.appendChild(note);
    stamp();
  }
  const bar=document.querySelector('#page-pol .polbar');
  if(bar){ makeBtn(bar,'polUpd','Update trades','Check for newly filed congressional trades now (normally this runs by itself about once a day).',{
      start:'/politics/refresh', status:'/politics/status', running:()=>'Checking for new trades…',
      done:async()=>{ await reload('politics-data.js','bbPOL'); const p=$('page-pol'); if(p&&p.classList.contains('active')&&window.BB&&BB.PAGE_RENDER.pol) BB.PAGE_RENDER.pol(); } }); }
}
function stamp(){ const P=window.PORTFOLIO, m=$('pfUpdMsg'); if(m&&P&&P.pricesUpdated&&!m.textContent) m.textContent='Prices, option marks and fundamentals refreshed '+new Date(P.pricesUpdated).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',setup); else setup();
})();
