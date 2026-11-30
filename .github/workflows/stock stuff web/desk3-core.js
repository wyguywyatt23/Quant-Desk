/* DESK3 core: shared helpers for the OPX (options), MAC (macro) and RGM (regime backtest) tabs.
   Data comes from update_desk3.py (desk3-*.js), plus the MACRO / MKT files that already exist. */
(function(){
'use strict';
const D=window.D2, B=window.BB; if(!D||!B) return;
const {$,esc,LS,helperGet,plot}=D;
const U={AMB:'#ff9f1a',BLU:'#33a1ff',GRN:'#3dff7a',RED:'#ff3b30',PUR:'#b388ff',YEL:'#ffd400',GRY:'#8a8a8a'};
window.D3U=U;

/* ---------------- series access: {d:[dates], v:[values]} ---------------- */
U.ser=function(id){
  const srcs=[window.D3FRED&&D3FRED.series, window.MACRO&&MACRO.series, window.MKT&&MKT.series];
  for(const s of srcs){ const x=s&&s[id]; if(x&&x[0]&&x[0].length&&x[0].length===x[1].length) return {d:x[0],v:x[1]}; }
  return null; };
U.asset=function(sym){ const p=window.D3ASSETS&&D3ASSETS.prices&&D3ASSETS.prices[sym]; if(!p||!p.length) return null; return {d:p.map(x=>x[0]),v:p.map(x=>x[1])}; };
/* any daily price history: the cross-asset file first, then the swing prices (daily [date,o,h,l,c]) */
U.px=function(sym){ const a=U.asset(sym); if(a) return a; const P=window.PRICES_FEED&&PRICES_FEED.prices&&PRICES_FEED.prices[sym]; if(P&&P.length) return {d:P.map(x=>x[0]),v:P.map(x=>x[4])}; return null; };
/* index of the last date <= t (-1 if none) */
U.idx=function(d,t){ let lo=0,hi=d.length-1,r=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(d[m]<=t){ r=m; lo=m+1; } else hi=m-1; } return r; };
U.asof=function(s,t){ if(!s) return null; const i=U.idx(s.d,t); return i<0?null:s.v[i]; };
U.last=function(s){ return s&&s.v.length?s.v[s.v.length-1]:null; };
U.lastDate=function(s){ return s&&s.d.length?s.d[s.d.length-1]:null; };
U.slice=function(s,from){ if(!s) return null; const i=U.idx(s.d,from); const k=i<0?0:(s.d[i]===from?i:i+1); return {d:s.d.slice(k),v:s.v.slice(k)}; };
U.ago=function(days,from){ const t=from?new Date(from+'T12:00:00Z'):new Date(); t.setUTCDate(t.getUTCDate()-days); return t.toISOString().slice(0,10); };
U.valAgo=function(s,days){ return s?U.asof(s,U.ago(days,U.lastDate(s))):null; };
U.pctile=function(arr,x){ const a=arr.filter(v=>v!=null&&isFinite(v)); if(!a.length||x==null) return null; let n=0; for(const v of a) if(v<=x) n++; return n/a.length*100; };
U.rank=function(arr,x){ const a=arr.filter(v=>v!=null&&isFinite(v)); if(a.length<2||x==null) return null; const lo=Math.min(...a), hi=Math.max(...a); return hi===lo?null:(x-lo)/(hi-lo)*100; };
U.mean=a=>{ a=a.filter(v=>v!=null&&isFinite(v)); return a.length?a.reduce((x,y)=>x+y,0)/a.length:null; };
U.sd=a=>{ a=a.filter(v=>v!=null&&isFinite(v)); if(a.length<2) return null; const m=U.mean(a); return Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/(a.length-1)); };
U.median=a=>{ a=a.filter(v=>v!=null&&isFinite(v)).sort((x,y)=>x-y); if(!a.length) return null; const m=a.length>>1; return a.length%2?a[m]:(a[m-1]+a[m])/2; };
U.corr=function(a,b){ const n=Math.min(a.length,b.length); let sa=0,sb=0,k=0; for(let i=0;i<n;i++) if(a[i]!=null&&b[i]!=null&&isFinite(a[i])&&isFinite(b[i])){ sa+=a[i]; sb+=b[i]; k++; } if(k<8) return null; const ma=sa/k, mb=sb/k; let sab=0,saa=0,sbb=0; for(let i=0;i<n;i++) if(a[i]!=null&&b[i]!=null&&isFinite(a[i])&&isFinite(b[i])){ const x=a[i]-ma,y=b[i]-mb; sab+=x*y; saa+=x*x; sbb+=y*y; } return saa>0&&sbb>0?sab/Math.sqrt(saa*sbb):null; };
/* daily simple returns aligned on the dates two series share: {d:[date], a:[], b:[]} */
U.alignRets=function(sa,sb){ const mb=new Map(sb.d.map((d,i)=>[d,sb.v[i]])); const d=[],a=[],b=[]; let pa=null,pb=null; for(let i=0;i<sa.d.length;i++){ const y=mb.get(sa.d[i]); if(y==null) continue; if(pa!=null&&pa>0&&pb>0){ d.push(sa.d[i]); a.push(sa.v[i]/pa-1); b.push(y/pb-1); } pa=sa.v[i]; pb=y; } return {d,a,b}; };
U.rets=function(s){ const d=[],r=[]; for(let i=1;i<s.v.length;i++){ if(s.v[i-1]>0){ d.push(s.d[i]); r.push(s.v[i]/s.v[i-1]-1); } } return {d,r}; };
/* annualised realised vol (%) of the last n daily returns ending at index i */
U.rv=function(s,n,i){ i=i==null?s.v.length-1:i; if(i<n) return null; const r=[]; for(let k=i-n+1;k<=i;k++) if(s.v[k-1]>0) r.push(Math.log(s.v[k]/s.v[k-1])); const sd=U.sd(r); return sd==null?null:sd*Math.sqrt(252)*100; };
U.rvSeries=function(s,n){ const d=[],v=[]; for(let i=n;i<s.v.length;i++){ d.push(s.d[i]); v.push(U.rv(s,n,i)); } return {d,v}; };
U.yoy=function(s,lagDays){ lagDays=lagDays||365; const d=[],v=[]; for(let i=0;i<s.v.length;i++){ const j=U.idx(s.d,U.ago(lagDays,s.d[i])); if(j>=0&&s.d[i]>s.d[0]&&U.ago(lagDays,s.d[i])>=s.d[0]&&s.v[j]>0){ d.push(s.d[i]); v.push((s.v[i]/s.v[j]-1)*100); } } return {d,v}; };
U.sma=function(v,n){ const o=[]; let s=0; for(let i=0;i<v.length;i++){ s+=v[i]; if(i>=n) s-=v[i-n]; o.push(i>=n-1?s/n:null); } return o; };
/* put a series on another series' dates (last known value carried forward) */
U.onto=function(s,dates){ return dates.map(t=>U.asof(s,t)); };
U.trailing=function(s,days){ if(!s) return null; const i=U.idx(s.d,U.ago(days,U.lastDate(s))); return {d:s.d.slice(i<0?0:i),v:s.v.slice(i<0?0:i)}; };

/* ---------------- formatting ---------------- */
U.f=(v,d=2)=>v==null||!isFinite(v)?'–':Number(v).toFixed(d);
U.f0=v=>v==null||!isFinite(v)?'–':Math.round(v).toLocaleString();
U.p=(v,d=1)=>v==null||!isFinite(v)?'–':Number(v).toFixed(d)+'%';
U.sp=(v,d=1)=>v==null||!isFinite(v)?'–':(v>=0?'+':'')+Number(v).toFixed(d)+'%';
U.usd=(v,d=0)=>v==null||!isFinite(v)?'–':(v<0?'-$':'$')+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
U.big=function(v,u){ if(v==null||!isFinite(v)) return '–'; const a=Math.abs(v), s=v<0?'-':''; u=u||''; if(a>=1e12) return s+(a/1e12).toFixed(2)+'T'+u; if(a>=1e9) return s+(a/1e9).toFixed(2)+'B'+u; if(a>=1e6) return s+(a/1e6).toFixed(2)+'M'+u; if(a>=1e3) return s+(a/1e3).toFixed(1)+'K'+u; return s+a.toFixed(0)+u; };
U.col=v=>v==null?'':v>0?'up':v<0?'dn':'';
U.tag=(t,c)=>`<span class="d2tag ${c||''}">${esc(t)}</span>`;
U.table=function(head,rows,opts){ opts=opts||{}; return `<div class="d2scroll" ${opts.max?`style="max-height:${opts.max}px"`:''}><table><thead><tr>${head.map(h=>`<th ${/^#/.test(h)?'':''} class="${opts.num&&opts.num.includes(head.indexOf(h))?'num':''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${opts.num&&opts.num.includes(i)?'num':''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; };
U.empty=function(msg){ return `<div class="d2box"><div class="d2note">${msg}</div></div>`; };
/* recession shading rectangles for a chart whose x range starts at x0 */
U.recShapes=function(x0){ const r=U.ser('USREC'); if(!r) return []; const out=[]; let st=null; for(let i=0;i<r.d.length;i++){ if(r.v[i]>=0.5&&st==null) st=r.d[i]; if((r.v[i]<0.5||i===r.d.length-1)&&st!=null){ const en=r.v[i]<0.5?r.d[i]:r.d[i]; if(!x0||en>=x0) out.push({type:'rect',xref:'x',yref:'paper',x0:(x0&&st<x0)?x0:st,x1:en,y0:0,y1:1,fillcolor:'rgba(140,140,140,.18)',line:{width:0},layer:'below'}); st=null; } } return out; };
U.line=(s,name,color,extra)=>Object.assign({x:s.d,y:s.v,type:'scatter',mode:'lines',name,line:{color,width:1.6}},extra||{});

/* ---------------- data files: reload + the Update data button ---------------- */
U.reload=function(keys){ keys=keys||['fred','cot','assets','iv','cbt']; return Promise.all(keys.map(k=>new Promise(res=>{ const id='bbD3_'+k, o=document.getElementById(id); if(o) o.remove(); const x=document.createElement('script'); x.id=id; x.src='desk3-'+k+'.js?'+Date.now(); x.onload=()=>res(true); x.onerror=()=>res(false); document.head.appendChild(x); }))); };
U.stamp=function(){ const t=['fred','cot','assets','iv','cbt'].map(k=>({k,v:window['D3'+({fred:'FRED',cot:'COT',assets:'ASSETS',iv:'IV',cbt:'CBT'})[k]]})).filter(x=>x.v&&x.v.updated); if(!t.length) return 'No saved data yet. Press Update data (or wait for the updater).'; return t.map(x=>x.k+' '+x.v.updated.slice(0,16).replace('T',' ')).join(' · '); };
U.updateBtn=function(id,rerender){ const el=$(id); if(!el) return; el.onclick=async()=>{ el.disabled=true; const st=el.parentNode.querySelector('.d3msg'); const say=m=>{ if(st) st.textContent=m; };
    try{ say('Asking the updater …'); await helperGet('/desk3/refresh'); for(let i=0;i<90;i++){ await D.sleep(2000); const s=await helperGet('/desk3/status'); if(!s.running){ say(s.error?('Problem: '+s.error):'Done. '+(s.message||'')); break; } say('Downloading … '+(i*2)+'s'); } await U.reload(); rerender(); }
    catch(e){ say(e.message||String(e)); } el.disabled=false; }; };
U.bar=(id)=>`<button class="primary" id="${id}" title="Download the latest saved data now (runs the same jobs the updater runs on its own)">Update data</button><span class="d2stat d3msg"></span>`;

/* ---------------- tab with a view switcher ---------------- */
U.makeTab=function(id,code,title,sub,views,before){
  const S={view:LS.get('d3.'+id+'.view',views[0].id)}; if(!views.some(v=>v.id===S.view)) S.view=views[0].id;
  const html=`<div class="d2w"><div class="d2bar"><b>VIEW</b><div class="d2seg" id="${id}Seg"></div><span class="grow"></span><span class="d2stat" id="${id}Stat"></span></div><div id="${id}Body"></div></div>`;
  function render(){ const seg=$(id+'Seg'); if(!seg) return; seg.innerHTML=views.map(v=>`<button data-v="${v.id}" class="${v.id===S.view?'on':''}" title="${esc(v.tip||'')}">${esc(v.label)}</button>`).join('');
    seg.querySelectorAll('button').forEach(b=>b.onclick=()=>{ S.view=b.dataset.v; LS.set('d3.'+id+'.view',S.view); render(); });
    const v=views.find(x=>x.id===S.view); $(id+'Stat').textContent=v.tip||''; const body=$(id+'Body'); body.innerHTML='';
    try{ v.render(body); }catch(e){ console.error(id,v.id,e); body.innerHTML=U.empty('This view hit a problem: '+esc(e.message)); } }
  D.addPageTab(id,code,title,sub,html,before||'[data-tab="journal"]',render);
  views.forEach(v=>{ const c=(v.code||'').toUpperCase(); if(!c) return; B.TABMAP[c]=id+':'+v.id; B.SUG.push([c,title.split(' · ')[1]+' · '+v.label]); });
  const orig=window.showTab; if(typeof orig==='function') window.showTab=function(name){ if(typeof name==='string'&&name.indexOf(id+':')===0){ S.view=name.slice(id.length+1); LS.set('d3.'+id+'.view',S.view); orig(id); render(); return; } return orig.apply(this,arguments); };
  return {render,state:S}; };
})();
