/* Sidebar tools: find-a-tab box, collapsible groups, and keys to hop between tabs. Self-contained; safe to remove. */
(function(){
const nav=document.querySelector('nav.side'); if(!nav||document.getElementById('navFind')) return;
const LS={get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }};
const st=document.createElement('style');
st.textContent='#navFind{width:calc(100% - 16px);margin:6px 8px 4px;padding:5px 8px;background:transparent;color:inherit;border:1px solid currentColor;border-radius:0;font:inherit;font-size:12px;opacity:.85;box-sizing:border-box}#navFind:focus{outline:none;opacity:1}nav.side{overflow-y:auto}nav.side .navlbl{cursor:pointer;user-select:none}nav.side .navlbl::after{content:" \\25BE";float:right}nav.side .navlbl.shut::after{content:" \\25B8"}nav.side .tab.nv-hide,nav.side .navlbl.nv-hide{display:none!important}';
document.head.appendChild(st);
const box=document.createElement('input'); box.id='navFind'; box.type='search'; box.placeholder='Find a tab  (Ctrl+K)'; box.autocomplete='off'; box.spellcheck=false; box.setAttribute('aria-label','Find a tab');
const brand=nav.querySelector('.brand'); if(brand) brand.insertAdjacentElement('afterend',box); else nav.prepend(box);
let shut=LS.get('nav.shut',[]); if(!Array.isArray(shut)) shut=[];
const items=()=>[...nav.children].filter(e=>e.classList.contains('tab')||e.classList.contains('navlbl'));
function apply(){
  const q=box.value.trim().toLowerCase(); let grp=null, any=false; const lbls=[];
  for(const e of items()){
    if(e.classList.contains('navlbl')){ grp={el:e,name:e.textContent.trim(),n:0}; lbls.push(grp); e.classList.toggle('shut',!q&&shut.includes(grp.name)); continue; }
    const txt=(e.textContent+' '+(e.dataset.tab||'')).toLowerCase(), hit=!q||txt.includes(q), closed=!q&&grp&&shut.includes(grp.name)&&!e.classList.contains('active');
    e.classList.toggle('nv-hide',!hit||closed); if(hit){ any=true; if(grp) grp.n++; } }
  lbls.forEach(g=>g.el.classList.toggle('nv-hide',!!q&&!g.n)); return any; }
const visible=()=>items().filter(e=>e.classList.contains('tab')&&!e.classList.contains('nv-hide'));
box.addEventListener('input',apply);
box.addEventListener('keydown',e=>{ e.stopPropagation();
  if(e.key==='Enter'){ const v=visible()[0]; if(v&&box.value.trim()){ window.showTab(v.dataset.tab); box.value=''; apply(); box.blur(); } }
  else if(e.key==='Escape'){ box.value=''; apply(); box.blur(); } });
nav.addEventListener('click',e=>{ const l=e.target.closest('.navlbl'); if(!l||l.parentElement!==nav) return; const name=l.textContent.trim(); shut=shut.includes(name)?shut.filter(x=>x!==name):shut.concat(name); LS.set('nav.shut',shut); apply(); });
/* remember the previous tab so one key flips between two pages */
let cur=(document.querySelector('nav.side .tab.active')||{dataset:{}}).dataset.tab||null, prev=null; const inner=window.showTab;
if(typeof inner==='function') window.showTab=function(name){ if(name&&name!==cur){ prev=cur; cur=name; } const r=inner.apply(this,arguments); try{ apply(); const a=nav.querySelector('.tab.active'); if(a&&a.scrollIntoView) a.scrollIntoView({block:'nearest'}); }catch(e){} return r; };
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){ e.preventDefault(); box.focus(); box.select(); return; }
  const tg=(document.activeElement||{}).tagName||''; if(/INPUT|TEXTAREA|SELECT/.test(tg)||(document.activeElement||{}).isContentEditable||e.ctrlKey||e.metaKey||e.altKey) return;
  if(e.key==='`'&&prev){ e.preventDefault(); window.showTab(prev); return; }
  if(e.key==='['||e.key===']'){ const all=items().filter(x=>x.classList.contains('tab')), i=all.findIndex(x=>x.classList.contains('active')); if(i<0||!all.length) return; e.preventDefault(); window.showTab(all[(i+(e.key===']'?1:all.length-1))%all.length].dataset.tab); } });
new MutationObserver(()=>{ clearTimeout(apply.t); apply.t=setTimeout(apply,50); }).observe(nav,{childList:true});
apply();
})();
