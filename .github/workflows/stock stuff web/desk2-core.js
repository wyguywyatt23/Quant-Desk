/* DESK2 core: shared helpers for the new tabs, plus the quality-of-life tools:
   theme + accent colour, data-health panel, backup / restore, desktop notifications, market-close reminder, event-risk banner. */
(function(){
'use strict';
const B=window.BB; if(!B) return;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch(e){return d;} }, set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} }};
const css=document.createElement('link'); css.rel='stylesheet'; css.href='desk2.css'; document.head.appendChild(css);
const acss=document.createElement('link'); acss.rel='stylesheet'; acss.href='desk2-accent.css'; document.head.appendChild(acss);
const HELPER='http://127.0.0.1:47653';
const nf=(v,d=2)=>v==null||!isFinite(v)?'–':Number(v).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const pc=(v,d=1)=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+Number(v).toFixed(d)+'%';
const cl=v=>v==null?'':v>0?'up':v<0?'dn':'';
const money=(v,d=0)=>v==null||!isFinite(v)?'–':(v<0?'-$':'$')+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const etParts=(t=new Date())=>{ const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',weekday:'short'}); const o={}; f.formatToParts(t).forEach(p=>o[p.type]=p.value); return {date:o.year+'-'+o.month+'-'+o.day,h:(+o.hour)%24,m:+o.minute,wd:o.weekday,min:((+o.hour)%24)*60+(+o.minute)}; };
const isWeekday=p=>!/Sat|Sun/.test(p.wd);

/* ---------------- plotting + numeric helpers ---------------- */
const LAY=(o={})=>Object.assign({dragmode:'pan',paper_bgcolor:'#000',plot_bgcolor:'#000',font:{color:'#e6e6e6',family:'Consolas, Lucida Console, monospace',size:11},margin:{l:56,r:16,t:26,b:36},xaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},yaxis:{gridcolor:'rgba(255,159,26,.12)',zerolinecolor:'#4a3410'},legend:{orientation:'h',y:1.14}},o);
function plot(id,traces,layout){ const el=typeof id==='string'?$(id):id; if(!el||!window.Plotly) return; try{ const lay=LAY(layout||{}); if(layout){ if(layout.xaxis) lay.xaxis=Object.assign({},LAY().xaxis,layout.xaxis); if(layout.yaxis) lay.yaxis=Object.assign({},LAY().yaxis,layout.yaxis); } return Plotly.react(el,traces,lay,{displaylogo:false,scrollZoom:true,responsive:true}); }catch(e){ console.error('plot',e); } }
function ncdf(x){ const t=1/(1+.2316419*Math.abs(x)), d=.3989423*Math.exp(-x*x/2), p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274)))); return x>0?1-p:p; }
function npdf(x){ return .3989423*Math.exp(-x*x/2); }
/* Black-Scholes: type 'c' or 'p', T in years, returns price and greeks (theta per day, vega per 1 vol point) */
function bs(type,S,K,T,sig,r=.04,q=0){ if(!(T>0)||!(sig>0)){ const iv=type==='c'?Math.max(0,S-K):Math.max(0,K-S); return {price:iv,delta:type==='c'?(S>K?1:0):(S<K?-1:0),gamma:0,theta:0,vega:0}; }
  const sq=Math.sqrt(T), d1=(Math.log(S/K)+(r-q+.5*sig*sig)*T)/(sig*sq), d2=d1-sig*sq, e=Math.exp(-r*T), eq=Math.exp(-q*T);
  const price=type==='c'?S*eq*ncdf(d1)-K*e*ncdf(d2):K*e*ncdf(-d2)-S*eq*ncdf(-d1);
  const delta=type==='c'?eq*ncdf(d1):eq*(ncdf(d1)-1), gamma=eq*npdf(d1)/(S*sig*sq), vega=S*eq*npdf(d1)*sq/100;
  const th=(-(S*eq*npdf(d1)*sig)/(2*sq)-(type==='c'?1:-1)*r*K*e*ncdf(type==='c'?d2:-d2)+(type==='c'?1:-1)*q*S*eq*ncdf(type==='c'?d1:-d1))/365;
  return {price,delta,gamma,theta:th,vega}; }
function toast(msg,onclick){ let t=$('bbToast'); if(!t){ t=document.createElement('div'); t.id='bbToast'; document.body.appendChild(t); } const d=document.createElement('div'); d.textContent=msg; d.onclick=()=>{ d.remove(); if(onclick) onclick(); }; t.appendChild(d); setTimeout(()=>d.remove(),12000); }
function beep(f=880,dur=.15,delay=0){ try{ if(B.beep) return B.beep(f,dur,delay); }catch(e){} }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const chainCache={};
function chain(sym,n=6){ sym=String(sym||'').toUpperCase(); const k=sym+'|'+n, hit=chainCache[k]; if(hit&&Date.now()-hit.t<45000) return Promise.resolve(hit.j);
  return fetch(HELPER+'/chain?sym='+encodeURIComponent(sym)+'&n='+n).then(r=>r.json().then(j=>{ if(!r.ok) throw new Error(j.error||('helper error '+r.status)); return j; })).then(j=>{ chainCache[k]={t:Date.now(),j}; return j; })
   .catch(e=>{ if(/fetch|Failed|NetworkError|Load failed/i.test(String(e&&e.message))) throw new Error('The data helper is not running on this computer. Restart the updater (restart_auto_update.bat).'); throw e; }); }
function helperGet(path){ return fetch(HELPER+path).then(r=>r.json().then(j=>{ if(!r.ok) throw new Error(j.error||('helper error '+r.status)); return j; })).catch(e=>{ if(/fetch|Failed|NetworkError|Load failed/i.test(String(e&&e.message))) throw new Error('The data helper is not running on this computer. Restart the updater (restart_auto_update.bat).'); throw e; }); }
const IC='<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4zM4 10h16M10 4v16"/></svg>';
function addPageTab(id,code,title,sub,html,before,render){ B.addPage(id,title,sub,html); B.addTab(id,title.split(' · ')[0]+' · '+(title.split(' · ')[1]||''),before||'[data-tab="swing"]',IC); B.TABMAP[code]=id; B.SUG.push([code,(title.split(' · ')[1]||title).toLowerCase()]); if(!B.SFK.includes(id)) B.SFK.push(id); if(render) B.PAGE_RENDER[id]=render; }
window.D2={$,esc,LS,HELPER,nf,pc,cl,money,plot,LAY,ncdf,npdf,bs,toast,beep,sleep,chain,helperGet,etParts,isWeekday,addPageTab,IC};

/* ---------------- theme + accent ---------------- */
const ACC={amber:'Amber',green:'Green',blue:'Blue',purple:'Purple',white:'White',custom:'Custom'};
function applyTheme(){ const th=LS.get('d2.theme','dark'), ac=LS.get('d2.accent','amber'); document.documentElement.classList.toggle('d2-light',th==='light'); if(ac==='amber') document.documentElement.removeAttribute('data-accent'); else document.documentElement.setAttribute('data-accent',ac); if(window.D2ACC) window.D2ACC.applyVars(); }
applyTheme();

/* ---------------- popover helper for status-bar tools ---------------- */
let openPop=null;
function pop(id,btn,html,bind){ const old=$(id); if(old){ old.remove(); if(openPop===id){ openPop=null; return; } } if(openPop&&$(openPop)) $(openPop).remove(); const d=document.createElement('div'); d.id=id; d.className='d2pop'; d.innerHTML=html; document.body.appendChild(d); openPop=id; const r=btn.getBoundingClientRect(); d.style.right=Math.max(6,window.innerWidth-r.right)+'px'; if(bind) bind(d); d.addEventListener('keydown',e=>e.stopPropagation()); }
document.addEventListener('click',e=>{ if(openPop&&$(openPop)&&!e.target.closest('.d2pop')&&!e.target.closest('#bbStat')){ $(openPop).remove(); openPop=null; } });
function statBtn(id,label,title,fn){ const bar=$('bbStat'); if(!bar||$(id)) return; const b=document.createElement('button'); b.id=id; b.textContent=label; b.title=title; b.onclick=()=>fn(b); const ref=$('bbMute'); bar.insertBefore(b,ref||$('bbHelpB')||null); return b; }

/* theme popover */
function themeUI(btn){ const th=LS.get('d2.theme','dark'), ac=LS.get('d2.accent','amber');
  pop('d2Theme',btn,`<h4>Look</h4><div class="d2row"><button data-th="dark" class="${th==='dark'?'on':''}">Dark</button><button data-th="light" class="${th==='light'?'on':''}">Light</button></div>
   <h4>Accent colour</h4><div class="d2row">${Object.entries(ACC).map(([k,l])=>`<button data-ac="${k}" class="${ac===k?'on':''}" style="border-left:12px solid ${({amber:'#ff9f1b',green:'#00d68f',blue:'#33a1ff',purple:'#b388ff',white:'#e6e6e6',custom:LS.get('d2.accentHex','#ff9f1a')})[k]}">${l}</button>`).join('')}</div>
   <div class="d2row" style="margin-top:6px"><span style="font-size:11px">Pick any colour</span><input type="color" id="d2AccHex" value="${LS.get('d2.accentHex','#ff9f1a')}" style="width:44px;height:24px;background:#000;border:1px solid var(--line2);padding:0"></div>
   <p class="d2note">Light mode inverts the whole screen, so charts and colours stay readable but look slightly different from the dark version. The accent replaces the orange everywhere (trim, headers, buttons, chart lines); green and red price colours stay as they are. Changing the accent reloads the page so every chart redraws.</p>`,
   d=>{ d.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{ LS.set('d2.theme',b.dataset.th); applyTheme(); d.querySelectorAll('[data-th]').forEach(x=>x.classList.toggle('on',x===b)); });
        d.querySelectorAll('[data-ac]').forEach(b=>b.onclick=()=>{ LS.set('d2.accent',b.dataset.ac); applyTheme(); d.querySelectorAll('[data-ac]').forEach(x=>x.classList.toggle('on',x===b)); setTimeout(()=>location.reload(),250); });
        const hx=d.querySelector('#d2AccHex'); if(hx) hx.onchange=()=>{ LS.set('d2.accentHex',hx.value); LS.set('d2.accent','custom'); applyTheme(); setTimeout(()=>location.reload(),250); }; }); }

/* ---------------- data health ---------------- */
function ageTxt(sec){ if(sec==null) return 'no data'; if(sec<90) return Math.round(sec)+'s ago'; if(sec<5400) return Math.round(sec/60)+' min ago'; if(sec<172800) return (sec/3600).toFixed(1)+' h ago'; return (sec/86400).toFixed(1)+' days ago'; }
const secAgo=iso=>{ if(!iso) return null; const t=new Date(iso.length===10?iso+'T21:00:00Z':iso).getTime(); return isFinite(t)?(Date.now()-t)/1000:null; };
function feeds(){ const p=etParts(), open=isWeekday(p)&&p.min>=240&&p.min<1200, W=window;
  const F=[
   ['Live levels + bars (GEX)',W.LIVE&&W.LIVE.updated,open?300:259200,open?1200:604800,'update_live.py writes live-data.js every few minutes while the updater runs.'],
   ['Daily prices',W.PRICES_FEED&&W.PRICES_FEED.updated,open?600:259200,open?3600:604800,'Written by the updater with the live data.'],
   ['Intraday GEX history (today)',W.GEXDAY&&W.GEXDAY.updated,open?600:259200,open?3600:604800,'gex-day.js, from the updater.'],
   ['1-minute history',W.HIST&&W.HIST.updated,open?900:259200,open?3600:604800,'history-data.js, from the updater.'],
   ['GEX alerts',W.ALERTS&&W.ALERTS.updated,172800,604800,'Alerts only update when a level is touched, so an old stamp can be normal.'],
   ['News',W.NEWS&&W.NEWS.updated,3600,21600,'news-data.js, refreshed by the updater.'],
   ['Portfolio snapshot',W.PORTFOLIO&&W.PORTFOLIO.updated,172800,604800,'Ask Claude to refresh the Portfolio tab from Robinhood, or use the update button on that tab.'],
   ['Top 2500 (T500)',W.TOP500&&W.TOP500.updated,259200,864000,'update_top500.py, run from the T500 tab.'],
   ['Politics trades',W.POLITICS&&(W.POLITICS.updated||W.POLITICS.asOf),259200,864000,'update_politics.py, runs with the updater.']];
  return F.map(([n,iso,ok,warn,fix])=>{ const a=secAgo(iso); return {n,a,st:a==null?'bad':a<=ok?'ok':a<=warn?'warn':'bad',fix}; }); }
let helperUp=null;
function pingHelper(){ return fetch(HELPER+'/health',{method:'GET'}).then(()=>true).catch(()=>false).then(v=>{ helperUp=v; paintHealthBtn(); return v; }); }
function worst(){ const f=feeds(); if(helperUp===false) return 'bad'; return f.some(x=>x.st==='bad')?'bad':f.some(x=>x.st==='warn')?'warn':'ok'; }
function paintHealthBtn(){ const b=$('d2HealthB'); if(!b) return; const w=worst(); b.innerHTML='<span class="dot '+w+'"></span> HEALTH'; }
function healthUI(btn){ pingHelper().then(()=>{ const f=feeds(); pop('d2Health',btn,`<h4>Data health</h4><table class="d2t"><tbody>${f.map(x=>`<tr title="${esc(x.fix)}"><td><span class="dot ${x.st}"></span></td><td>${esc(x.n)}</td><td class="num">${ageTxt(x.a)}</td></tr>`).join('')}
   <tr><td><span class="dot ${helperUp?'ok':'bad'}"></span></td><td>Data helper (port 47653)</td><td class="num">${helperUp?'running':'not reachable'}</td></tr></tbody></table>
   <p class="d2note">${helperUp?'Hover a row for how that feed is refreshed.':'The helper runs inside update_live.py. Restart it with restart_auto_update.bat. Options, earnings, insiders and non-feed tickers need it.'}</p><div class="d2row"><button id="d2HRef">Reload data files</button></div>`,
   d=>{ d.querySelector('#d2HRef').onclick=()=>{ if(window.BBReloadData) BBReloadData(); else location.reload(); }; }); }); }

/* ---------------- backup / restore ---------------- */
function backupUI(btn){ const keys=[]; try{ for(let i=0;i<localStorage.length;i++) keys.push(localStorage.key(i)); }catch(e){}
  pop('d2Backup',btn,`<h4>Backup and restore</h4><p class="d2note">Saves everything that lives in this app on this computer: presets, saved backtests and ticker sets, journal, drawings, watch lists, settings (${keys.length} items).</p>
   <div class="d2row"><button id="d2Exp">Download backup</button><label class="d2file">Restore from file<input type="file" id="d2Imp" accept=".json,application/json"></label></div><p class="d2note" id="d2BMsg"></p>`,
   d=>{ d.querySelector('#d2Exp').onclick=()=>{ const o={app:'quant-desk',saved:new Date().toISOString(),data:{}}; keys.forEach(k=>{ try{ o.data[k]=localStorage.getItem(k); }catch(e){} }); const blob=new Blob([JSON.stringify(o)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='quant-desk-backup-'+new Date().toISOString().slice(0,10)+'.json'; document.body.appendChild(a); a.click(); a.remove(); LS.set('d2.lastBackup',Date.now()); d.querySelector('#d2BMsg').textContent='Backup downloaded ('+keys.length+' items).'; };
        d.querySelector('#d2Imp').onchange=e=>{ const f=e.target.files[0]; if(!f) return; const r=new FileReader(); r.onload=()=>{ try{ const o=JSON.parse(r.result); if(o.app!=='quant-desk'||!o.data) throw new Error('not a Quant Desk backup'); const n=Object.keys(o.data).length; if(!confirm('Restore '+n+' items from this backup? Matching items on this computer are replaced.')) return; Object.entries(o.data).forEach(([k,v])=>{ try{ if(v!=null) localStorage.setItem(k,v); }catch(e){} }); d.querySelector('#d2BMsg').textContent='Restored '+n+' items. Reloading…'; setTimeout(()=>location.reload(),600); }catch(err){ d.querySelector('#d2BMsg').textContent='Could not read that file: '+err.message; } }; r.readAsText(f); }; }); }
function backupNag(){ const last=LS.get('d2.lastBackup',0); if(!last){ LS.set('d2.lastBackup',Date.now()); return; } if(Date.now()-last>30*864e5){ LS.set('d2.lastBackup',Date.now()-20*864e5); toast('It has been over a month since your last backup. Click here to make one.',()=>{ const b=$('d2BackupB'); if(b) b.click(); }); } }

/* ---------------- notifications + close reminder ---------------- */
const N0={alerts:true,close:true,closeMin:15,open:false,desktop:false};
const nset=()=>Object.assign({},N0,LS.get('d2.notify',{}));
function notify(title,body){ const s=nset(); toast(title+(body?' · '+body:'')); if(!B.ALR_MUTED()) { beep(660,.12); beep(880,.15,.14); } if(s.desktop&&'Notification' in window&&Notification.permission==='granted'){ try{ new Notification(title,{body:body||'',silent:false}); }catch(e){} } }
function notifyUI(btn){ const s=nset(), perm=('Notification' in window)?Notification.permission:'unsupported';
  pop('d2Notify',btn,`<h4>Notifications</h4>
   <label class="d2chk"><input type="checkbox" data-k="desktop" ${s.desktop?'checked':''}> Desktop pop-ups (even when this window is in the background)</label><p class="d2note" id="d2NPerm">Permission: ${perm}${perm==='denied'?' (blocked in the browser settings)':''}</p>
   <label class="d2chk"><input type="checkbox" data-k="alerts" ${s.alerts?'checked':''}> New GEX alerts (call wall, put wall, flip)</label>
   <label class="d2chk"><input type="checkbox" data-k="close" ${s.close?'checked':''}> Market-close reminder <select data-k="closeMin">${[5,10,15,30].map(m=>`<option value="${m}" ${+s.closeMin===m?'selected':''}>${m} min before</option>`).join('')}</select></label>
   <label class="d2chk"><input type="checkbox" data-k="open" ${s.open?'checked':''}> Opening-bell reminder (10 min before 9:30 ET)</label>
   <div class="d2row"><button id="d2NTest">Send a test</button></div>`,
   d=>{ d.querySelectorAll('[data-k]').forEach(el=>el.onchange=()=>{ const o=nset(); o[el.dataset.k]=el.type==='checkbox'?el.checked:+el.value; LS.set('d2.notify',o);
          if(el.dataset.k==='desktop'&&el.checked&&'Notification' in window&&Notification.permission!=='granted') Notification.requestPermission().then(p=>{ const e=d.querySelector('#d2NPerm'); if(e) e.textContent='Permission: '+p; if(p!=='granted'){ o.desktop=false; LS.set('d2.notify',o); el.checked=false; } }); });
        d.querySelector('#d2NTest').onclick=()=>notify('Quant Desk test','Notifications are working.'); }); }
let lastAl=LS.get('d2.alSeen',0), clockDone=LS.get('d2.clockDone',{});
function watchAlerts(){ const s=nset(); const ev=((window.ALERTS&&ALERTS.events)||[]).filter(e=>e.kind!=='info'); if(!ev.length) return; const mx=Math.max(...ev.map(e=>e.t)); if(!lastAl){ lastAl=mx; LS.set('d2.alSeen',mx); return; }
  const fresh=ev.filter(e=>e.t>lastAl&&Date.now()/1000-e.t<1800); if(mx>lastAl){ lastAl=mx; LS.set('d2.alSeen',mx); } if(s.alerts&&s.desktop&&fresh.length){ const e=fresh[fresh.length-1]; try{ if(Notification.permission==='granted') new Notification('GEX alert · '+e.sym,{body:String(e.msg||e.kind).slice(0,160)}); }catch(err){} } }
function clock(){ const s=nset(), p=etParts(); if(!isWeekday(p)) return; const key=p.date; const done=clockDone[key]||(clockDone={[key]:{}})[key];
  const closeAt=960-(+s.closeMin||15); if(s.close&&p.min>=closeAt&&p.min<closeAt+3&&!done.close){ done.close=1; LS.set('d2.clockDone',clockDone); notify('Market closes in about '+(960-p.min)+' minutes','Check open positions, stops and any end-of-day exits.'); }
  if(s.open&&p.min>=560&&p.min<563&&!done.open){ done.open=1; LS.set('d2.clockDone',clockDone); notify('Opening bell in about '+(570-p.min)+' minutes','Levels and event risk are on the MON screen.'); } }

/* ---------------- event-risk banner ---------------- */
const HIGH=/fomc|fed |cpi|ppi|pce|jobs|payroll|employment|gdp|retail sales|rate decision/i;
function events(){ const out=[], C=window.PORTFOLIO&&PORTFOLIO.calendar; const seen=new Set();
  const add=(date,time,name,kind,sym)=>{ const k=date+'|'+name; if(seen.has(k)) return; seen.add(k); out.push({date,time,name,kind,sym}); };
  ((C&&C.macro)||[]).forEach(m=>add(m.date,m.time,m.name,'macro')); (B.MACRO_EXTRA||[]).forEach(m=>add(m[0],m[1],m[2],'macro'));
  if(C) Object.entries(C.earnings||{}).forEach(([sym,e])=>add(e.date,e.timing==='am'?'before open':'after close',sym+' earnings','earn',sym));
  return out; }
function bannerUpdate(){ const el=$('d2Risk'); if(!el) return; const p=etParts(), today=p.date, tm=new Date(today+'T12:00:00Z'); tm.setUTCDate(tm.getUTCDate()+1); let tomorrow=tm.toISOString().slice(0,10);
  const hold=new Set(((window.PORTFOLIO&&PORTFOLIO.accounts)||[]).flatMap(a=>(a.positions||[]).map(x=>x.sym)));
  const evs=events().filter(e=>(e.date===today||e.date===tomorrow)&&(e.kind==='earn'?hold.has(e.sym):HIGH.test(e.name)));
  if(!evs.length){ el.style.display='none'; document.body.classList.remove('d2-risk'); return; }
  evs.sort((a,b)=>a.date.localeCompare(b.date)); el.style.display='flex'; document.body.classList.add('d2-risk');
  el.innerHTML='<b>EVENT RISK</b>'+evs.slice(0,4).map(e=>`<span class="${e.date===today?'now':''}">${e.date===today?'TODAY':'TOMORROW'} ${esc(e.time||'')} · ${esc(e.name)}</span>`).join('')+'<span class="gy">Expect wider ranges and stop-runs around releases; consider smaller size or waiting.</span>'; }

/* ---------------- boot ---------------- */
function boot(){
  if(!$('bbStat')){ setTimeout(boot,300); return; }
  statBtn('d2ThemeB','◐ THEME','Light or dark, and the accent colour',themeUI);
  statBtn('d2HealthB','HEALTH','Which data files are fresh and which are stale',healthUI);
  statBtn('d2NotifyB','🔔 NOTIFY','Desktop notifications and the market-close reminder',notifyUI);
  const bk=statBtn('d2BackupB','BACKUP','Download or restore all your presets, journal and settings',backupUI);
  const tape=$('bbTape'); if(tape&&!$('d2Risk')){ const d=document.createElement('div'); d.id='d2Risk'; d.style.display='none'; tape.insertAdjacentElement('afterend',d); }
  pingHelper(); setInterval(pingHelper,60000); setInterval(paintHealthBtn,15000); setInterval(()=>{ watchAlerts(); clock(); bannerUpdate(); },20000);
  setTimeout(()=>{ watchAlerts(); clock(); bannerUpdate(); backupNag(); },2500);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,400)); else setTimeout(boot,400);
})();
