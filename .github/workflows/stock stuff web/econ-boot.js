/* GEM boot: registers the tab, command-line names and the view switcher once econ.js and econ2.js have loaded. */
(function(){
'use strict';
const B=window.BB, EC=window.EC; if(!B||!EC||!EC.views) return;
const order=['ecow','weco','gmx','geo','ecfc','ecsu','flow','ycrv','cbrp','modl','chrt'];
EC.views.sort((a,b)=>(order.indexOf(a.id)<0?99:order.indexOf(a.id))-(order.indexOf(b.id)<0?99:order.indexOf(b.id)));
const IC='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2.5 2 2.5 10 0 12M8 2c-2.5 2-2.5 10 0 12"/></svg>';
B.TABMAP.GEM='econ'; B.TABMAP.GLOBAL='econ'; B.SUG.push(['GEM','Global economics terminal']);
const AL={ECOW:'ecow',WORKBENCH:'ecow',WECO:'weco',WORLD:'weco',GMX:'gmx',MATRIX:'gmx',GEO:'geo',MAP:null,ECFC:'ecfc',FORECAST:'ecfc',ECSU:'ecsu',SURPRISE:'ecsu',FLOW:'flow',TRADE:'flow',YCRV:'ycrv',CURVE:'ycrv',CURVES:'ycrv',WIRP:'cbrp',CBRP:'cbrp',CB:'cbrp',MODL:'modl',MODELS:'modl',CHRT:'chrt',CHART:'chrt'};
Object.keys(AL).forEach(k=>{ if(!AL[k]) return; B.TABMAP[k]='econ:'+AL[k]; B.SUG.push([k,'GEM · '+AL[k]]); });
const orig=window.showTab;
window.showTab=function(name){
  if(typeof name==='string'&&name.indexOf('econ:')===0){ orig('econ'); EC.setView(name.slice(5)); return; }
  return orig.apply(this,arguments);
};
B.addTab('econ','GEM · Global econ','[data-tab="journal"]',IC);
if(B.SFK&&!B.SFK.includes('econ')&&B.SFK.length<10) B.SFK.push('econ');
if(EC.guide){ EC.views.forEach(v=>{ const r=v.render; v.render=function(){ const o=r.apply(this,arguments); try{ EC.guide.paint(v.id); }catch(e){ console.error('guide',e); } return o; };
  const el=document.getElementById('ecv-'+v.id); });
  const pg=document.getElementById('page-econ'); let tm=0;
  if(pg){ const re=e=>{ if(e.target.closest&&e.target.closest('.ecg')) return; clearTimeout(tm); tm=setTimeout(()=>{ const vw=(JSON.parse(localStorage.getItem('econ.hub')||'{}')||{}).view; if(vw) try{ EC.guide.paint(vw); }catch(x){} },250); };
    pg.addEventListener('change',re); pg.addEventListener('click',re); } }
B.PAGE_RENDER.econ=function(){ EC.mount(); EC.refresh(); };
})();
