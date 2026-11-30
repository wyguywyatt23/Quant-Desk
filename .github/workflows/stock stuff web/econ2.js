/* GEM part 2: yield curves (YCRV), central banks and rate odds (CBRP), surprise monitor (ECSU), proprietary models (MODL), trade flows (FLOW). */
(function(){
'use strict';
const EC=window.EC; if(!EC||!EC.ui) return;
const {$,esc,LS,U}=Object.assign({},EC.ui,{U:EC.ui});
const col=U.col, DAY=EC.DAY, dms=EC.dms, iso=EC.iso;
const lastOf=s=>s&&s.v.length?s.v[s.v.length-1]:null;
const lastD=s=>s&&s.d.length?s.d[s.d.length-1]:null;
const addDays=(d,n)=>iso(Math.round(dms(d)/DAY)+n);
const bp=(x)=>x==null?'–':(x>0?'+':'')+Math.round(x*100);
const sgnCol=x=>x==null?'':x>0?'#33dd66':x<0?'#ff5544':'#8a6a2a';

/* ================= YIELD & RATE CURVES (YCRV) ================= */
const Y=Object.assign({reg:'US',cmp:['1M','1Y'],custom:'',a:'2Y',b:'10Y',hist:'10',surf:false},LS.get('econ.yc',{}));
const saveY=()=>LS.set('econ.yc',Y); EC.Ys=Y;
const CMPS=[['1D','yesterday',1],['1W','1 week ago',7],['1M','1 month ago',30],['3M','3 months ago',91],['6M','6 months ago',182],['1Y','1 year ago',365],['2Y','2 years ago',730]];
function ycHtml(){
  return `<div class="ecctl">${U.seg('ycReg',Object.keys(EC.REGS).map(k=>[k,EC.REGS[k].name]),Y.reg)}<span class="gy">Compare with</span><span id="ycCmp"></span><input id="ycDate" type="date" title="any past date"></div>
  <div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="ycCurve" style="height:330px"></div></div><div id="ycTab"></div></div>
  <h3 class="ech">Spread history <span id="ycSpr"></span></h3><div class="ecctl"><select id="ycA"></select><span class="gy">to</span><select id="ycB"></select>${U.seg('ycHist',[['2','2Y'],['5','5Y'],['10','10Y'],['30','30Y'],['0','Max']],Y.hist)}<span id="ycInv" class="gy"></span></div>
  <div class="mcdetail"><div class="ecplot" id="ycSpread" style="height:260px"></div></div>
  <h3 class="ech">Curve history</h3><div class="ecctl">${U.seg('ycView',[['heat','Heatmap'],['surf','3D surface']],Y.surf?'surf':'heat')}</div><div class="mcdetail"><div class="ecplot" id="ycHeat" style="height:340px"></div></div>
  <div id="ycUS"><h3 class="ech">US real yields, breakevens and forwards</h3><div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="ycReal" style="height:290px"></div></div><div id="ycFwd"></div></div></div>
  <h3 class="ech">Global 10-year government yields (monthly, FRED / OECD)</h3><div class="mcdetail"><div class="ecplot" id="ycGlob" style="height:340px"></div></div>
  ${U.note('US data: US Treasury constant-maturity yields via FRED (1962 onward). Euro area: ECB AAA-rated government spot curve; Canada: Bank of Canada benchmark yields; Japan: Ministry of Finance JGB yields. UK and other markets are free only as the 10-year and 3-month points (see the global panel and the workbench). Forward rates are computed from the curve, so they include term premium.')}`;
}
function ycWire(){
  U.wireSeg('ycReg',v=>{ Y.reg=v; Y.a=''; Y.b=''; saveY(); ycRender(); });
  U.wireSeg('ycHist',v=>{ Y.hist=v; saveY(); ycSpread(); });
  U.wireSeg('ycView',v=>{ Y.surf=v==='surf'; saveY(); ycHeat(); });
  $('ycA').onchange=e=>{ Y.a=e.target.value; saveY(); ycSpread(); }; $('ycB').onchange=e=>{ Y.b=e.target.value; saveY(); ycSpread(); };
  $('ycDate').onchange=e=>{ Y.custom=e.target.value; saveY(); ycCurve(); };
}
function ycRender(){
  const R=EC.REGS[Y.reg]; const tens=R.ten.filter(t=>R.get(t)); if(!tens.length){ ['ycCurve','ycSpread','ycHeat'].forEach(id=>{ U.purge(id); $(id).innerHTML=U.none('No '+R.name+' curve data yet.'); }); $('ycTab').innerHTML=''; return; }
  $('ycCmp').innerHTML=CMPS.map(c=>`<label><input type="checkbox" data-c="${c[0]}"${Y.cmp.includes(c[0])?' checked':''}> ${c[1]}</label>`).join(' ');
  $('ycCmp').querySelectorAll('input').forEach(i=>i.onchange=()=>{ Y.cmp=[...$('ycCmp').querySelectorAll('input')].filter(x=>x.checked).map(x=>x.dataset.c); saveY(); ycCurve(); });
  if(!tens.includes(Y.a)) Y.a=tens.includes('2Y')?'2Y':tens[0]; if(!tens.includes(Y.b)) Y.b=tens.includes('10Y')?'10Y':tens[tens.length-1];
  $('ycA').innerHTML=U.opts(tens,Y.a); $('ycB').innerHTML=U.opts(tens,Y.b); $('ycDate').value=Y.custom||'';
  ycCurve(); ycSpread(); ycHeat(); ycUSBits(); ycGlobal();
}
function ycCurve(){
  const R=EC.REGS[Y.reg], tens=R.ten.filter(t=>R.get(t)); const end=EC.curveLastDate(R.get,tens); if(!end) return;
  const cur=EC.curveOn(R.get,tens,end), traces=[]; const ticks=cur.map(p=>p.t), tl=cur.map(p=>p.lab);
  const addC=(pts,name,color,w,dash)=>{ if(pts.length) traces.push({x:pts.map(p=>p.t),y:pts.map(p=>p.y),text:pts.map(p=>p.lab),name,type:'scatter',mode:'lines+markers',line:{color,width:w,dash},marker:{size:5},hovertemplate:'%{text}: %{y:.3f}%<extra>'+esc(name)+'</extra>'}); };
  const cmps=CMPS.filter(c=>Y.cmp.includes(c[0])); cmps.forEach((c,i)=>{ const d=addDays(end,-c[2]); addC(EC.curveOn(R.get,tens,d),c[1]+' ('+d+')',['#6aa0d8','#8a6a2a','#c78cff','#00d1c1','#f5a3c7','#a0a0a0','#e6e600'][i%7],1.4,'dot'); });
  if(Y.custom) addC(EC.curveOn(R.get,tens,Y.custom),Y.custom,'#ff5544',1.6,'dash');
  addC(cur,'Latest ('+end+')',EC.accent(),3);
  U.plot('ycCurve',traces,EC.layout({hovermode:'closest',xaxis:{type:'log',tickvals:ticks,ticktext:tl,title:R.name+' yield curve'},yaxis:{ticksuffix:'%'},showlegend:true}));
  /* change table */
  const rows=cur.map(p=>{ const s=R.get(p.lab); const ch=n=>{ const v=EC.at(s,addDays(end,-n),12); return v==null?null:p.y-v; }; return {l:p.lab,y:p.y,d1:ch(1),w1:ch(7),m1:ch(30),m3:ch(91),y1:ch(365)}; });
  $('ycTab').innerHTML=`<table class="ect"><thead><tr><th>${esc(Y.reg)}</th><th>Yield</th><th>1d</th><th>1w</th><th>1m</th><th>3m</th><th>1y</th></tr></thead><tbody>`+rows.map(r=>`<tr><td>${r.l}</td><td class="n">${r.y.toFixed(2)}%</td>${['d1','w1','m1','m3','y1'].map(k=>`<td class="n" style="color:${sgnCol(r[k])}">${bp(r[k])}</td>`).join('')}</tr>`).join('')+`</tbody></table><div class="ecmini">Changes in basis points. Data to ${end}.</div>`;
}
function spreadSeries(){ const R=EC.REGS[Y.reg], a=R.get(Y.a), b=R.get(Y.b); if(!a||!b) return null; const s=EC.calc(b,a,'-'); return s; }
function ycSpread(){
  const s0=spreadSeries(); if(!s0){ U.purge('ycSpread'); return; } const yrs=+Y.hist; const from=yrs?iso(Math.floor(dms(lastD(s0))/DAY-yrs*365.25)):''; const s=EC.slice(s0,from);
  const pos={x:s.d,y:s.v.map(v=>v>=0?v:0),type:'scatter',mode:'lines',fill:'tozeroy',fillcolor:'rgba(51,221,102,.25)',line:{color:'#33dd66',width:1},name:'positive',hoverinfo:'skip'};
  const neg={x:s.d,y:s.v.map(v=>v<0?v:0),type:'scatter',mode:'lines',fill:'tozeroy',fillcolor:'rgba(255,85,68,.35)',line:{color:'#ff5544',width:1},name:'inverted',hoverinfo:'skip'};
  const ln={x:s.d,y:s.v,type:'scatter',mode:'lines',line:{color:EC.accent(),width:1.6},name:Y.b+' - '+Y.a,hovertemplate:'%{y:.2f}%<extra></extra>'};
  U.plot('ycSpread',[pos,neg,ln],EC.layout({showlegend:false,yaxis:{ticksuffix:'%',zeroline:true,zerolinecolor:'#8a6a2a'},shapes:Y.reg==='US'?EC.recShapes(s.d[0],s.d[s.d.length-1]):[]}));
  const inv=s.v.filter(v=>v<0).length; let streak=0; for(let i=s.v.length-1;i>=0&&s.v[i]<0;i--) streak++;
  $('ycInv').textContent=`${Y.b} - ${Y.a}: now ${s.v[s.v.length-1].toFixed(2)}% · inverted ${Math.round(inv/s.v.length*100)}% of days in this window${streak?' · inverted for the last '+streak+' trading days':''}`;
  $('ycSpr').textContent='';
}
function ycHeat(){
  const yrs=Y.surf?5:10, M=EC.curveMatrix(Y.reg,yrs,Y.surf?14:5); if(!M||!M.dates.length){ U.purge('ycHeat'); $('ycHeat').innerHTML=U.none(); return; }
  if(Y.surf) U.plot('ycHeat',[{type:'surface',x:M.tens,y:M.dates,z:M.dates.map((_,i)=>M.z.map(c=>c[i])),colorscale:[[0,'#1a0f00'],[.5,'#ff9f1a'],[1,'#ffe680']],contours:{z:{show:false}}}],{paper_bgcolor:'#050505',margin:{l:0,r:0,t:0,b:0},font:{color:EC.accent()},scene:{bgcolor:'#050505',xaxis:{title:'maturity',gridcolor:'#2a1d08'},yaxis:{title:'date',gridcolor:'#2a1d08'},zaxis:{title:'yield %',gridcolor:'#2a1d08'}}},{scrollZoom:false});
  else U.plot('ycHeat',[{type:'heatmap',x:M.dates,y:M.tens,z:M.z,colorscale:[[0,'#1a0f00'],[.35,'#7a4a08'],[.7,'#ff9f1a'],[1,'#ffe680']],colorbar:{thickness:8,title:'%'},hovertemplate:'%{x}<br>%{y}: %{z:.2f}%<extra></extra>'}],EC.layout({hovermode:'closest',dragmode:'zoom',yaxis:{type:'category'},margin:{l:48,r:10,t:8,b:30},xaxis:{title:'Yield by maturity, last '+yrs+' years'}}));
}
function ycUSBits(){
  $('ycUS').style.display=Y.reg==='US'?'':'none'; if(Y.reg!=='US') return;
  const nom=EC.curveOn(EC.REGS.US.get,EC.REGS.US.ten,EC.curveLastDate(EC.REGS.US.get,EC.REGS.US.ten)||''), end=EC.curveLastDate(EC.REAL.get,EC.REAL.ten);
  if(!end||!nom.length){ U.purge('ycReal'); $('ycReal').innerHTML=U.none('TIPS data not downloaded yet.'); $('ycFwd').innerHTML=''; return; }
  const real=EC.curveOn(EC.REAL.get,EC.REAL.ten,end); const n5=['5Y','7Y','10Y','20Y','30Y'].map(l=>nom.find(p=>p.lab===l)).filter(Boolean); const be=real.map(r=>{ const n=nom.find(p=>p.lab===r.lab); return n?{lab:r.lab,t:r.t,y:n.y-r.y}:null; }).filter(Boolean);
  U.plot('ycReal',[{x:n5.map(p=>p.t),y:n5.map(p=>p.y),text:n5.map(p=>p.lab),name:'Nominal',type:'scatter',mode:'lines+markers',line:{color:EC.accent(),width:2.4}},{x:real.map(p=>p.t),y:real.map(p=>p.y),text:real.map(p=>p.lab),name:'Real (TIPS)',type:'scatter',mode:'lines+markers',line:{color:'#6aa0d8',width:2}},{x:be.map(p=>p.t),y:be.map(p=>p.y),text:be.map(p=>p.lab),name:'Breakeven inflation',type:'scatter',mode:'lines+markers',line:{color:'#33dd66',width:2,dash:'dot'}}],EC.layout({hovermode:'closest',xaxis:{type:'log',tickvals:real.map(p=>p.t),ticktext:real.map(p=>p.lab),title:'Nominal vs real yields, '+end},yaxis:{ticksuffix:'%'},showlegend:true}));
  const f=(a,b)=>{ const A=nom.find(p=>p.lab===a), Bn=nom.find(p=>p.lab===b); if(!A||!Bn) return null; return (Bn.y*Bn.t-A.y*A.t)/(Bn.t-A.t); };
  const fw=[['1Y1Y (1-year rate, 1 year ahead)','1Y','2Y'],['2Y3Y (3-year rate, 2 years ahead)','2Y','5Y'],['3Y2Y (2-year rate, 3 years ahead)','3Y','5Y'],['5Y5Y (5-year rate, 5 years ahead)','5Y','10Y'],['10Y10Y (10-year rate, 10 years ahead)','10Y','20Y'],['20Y10Y (10-year rate, 20 years ahead)','20Y','30Y']];
  $('ycFwd').innerHTML='<table class="ect"><thead><tr><th>Implied forward rate</th><th>Now</th></tr></thead><tbody>'+fw.map(r=>{ const v=f(r[1],r[2]); return v==null?'':`<tr><td>${esc(r[0])}</td><td class="n">${v.toFixed(2)}%</td></tr>`; }).join('')+'</tbody></table><div class="ecmini">Forward = (y₂·t₂ − y₁·t₁) / (t₂ − t₁) from today\'s Treasury curve.</div>';
}
function ycGlobal(){
  const rows=[]; Object.keys(EC.CC2).forEach(i3=>{ const cc=EC.CC2[i3], s=EC.fred('IRLTLT01'+cc+'M156N'); if(s&&s.d[s.d.length-1]>=addDays(lastD(EC.fred('IRLTLT01USM156N')||s),-200)) rows.push({i3,y:lastD(s)&&lastOf(s),d:lastD(s),prev:EC.at(s,addDays(lastD(s),-365),20)}); });
  if(!rows.length){ U.purge('ycGlob'); $('ycGlob').innerHTML=U.none('Global 10-year yields not downloaded yet.'); return; }
  rows.sort((a,b)=>b.y-a.y);
  U.plot('ycGlob',[{x:rows.map(r=>EC.cname(r.i3)),y:rows.map(r=>r.y),type:'bar',name:'now',marker:{color:rows.map(r=>r.i3==='USA'?EC.accent():'#7a4a08')},hovertemplate:'%{x}: %{y:.2f}%<extra></extra>'},{x:rows.map(r=>EC.cname(r.i3)),y:rows.map(r=>r.prev),type:'scatter',mode:'markers',name:'1 year ago',marker:{color:'#6aa0d8',size:7,symbol:'diamond'}}],EC.layout({hovermode:'closest',yaxis:{ticksuffix:'%'},xaxis:{tickangle:-45},margin:{l:50,r:10,t:10,b:90},showlegend:true}));
}
EC.register({id:'ycrv',code:'YCRV',label:'Yield curves',title:'Yield and rate curves, spreads, forwards',html:ycHtml,wire:ycWire,render:ycRender});

/* ================= CENTRAL BANKS & RATE PROBABILITIES (CBRP / WIRP) ================= */
const CB=Object.assign({sel:'Fed',tab:'rates'},LS.get('econ.cb',{}));
const saveCB=()=>LS.set('econ.cb',CB); EC.CBs=CB;
const BANKS=[['Fed','United States','USA',['DFEDTARU','DFF','FEDFUNDS'],'US'],['ECB','Euro area','EUR',['ECBDFR','IRSTCI01DEM156N'],'DE'],['BoE','United Kingdom','GBR',['BOERUKM','IUDSOIA','IRSTCI01GBM156N'],'GB'],['BoJ','Japan','JPN',['IRSTCI01JPM156N'],'JP'],
 ['BoC','Canada','CAN',['IRSTCI01CAM156N'],'CA'],['SNB','Switzerland','CHE',['IRSTCI01CHM156N'],'CH'],['RBA','Australia','AUS',['IRSTCI01AUM156N'],'AU'],['RBNZ','New Zealand','NZL',['IRSTCI01NZM156N'],'NZ'],['Riksbank','Sweden','SWE',['IRSTCI01SEM156N'],'SE'],['Norges Bank','Norway','NOR',['IRSTCI01NOM156N'],'NO'],['Danmarks NB','Denmark','DNK',['IRSTCI01DKM156N'],'DK'],['NBP','Poland','POL',['IRSTCI01PLM156N'],'PL'],['CNB','Czechia','CZE',['IRSTCI01CZM156N'],'CZ'],['MNB','Hungary','HUN',['IRSTCI01HUM156N'],'HU'],
 ['BoK','South Korea','KOR',['IRSTCI01KRM156N'],'KR'],['Banxico','Mexico','MEX',['IRSTCI01MXM156N'],'MX'],['BCB','Brazil','BRA',['IRSTCI01BRM156N'],'BR'],['RBI','India','IND',['IRSTCI01INM156N'],'IN'],['TCMB','Turkey','TUR',['IRSTCI01TRM156N'],'TR'],['SARB','South Africa','ZAF',['IRSTCI01ZAM156N'],'ZA'],['BCCh','Chile','CHL',['IRSTCI01CLM156N'],'CL'],['BanRep','Colombia','COL',['IRSTCI01COM156N'],'CO'],['BI','Indonesia','IDN',['IRSTCI01IDM156N'],'ID'],['BoI','Israel','ISR',['IRSTCI01ILM156N'],'IL'],['PBoC','China','CHN',['IRSTCI01CNM156N'],'CN'],['CBR','Russia','RUS',['IRSTCI01RUM156N'],'RU']];
function bankRate(b){
  if(b[0]==='Fed'){ const u=EC.fred('DFEDTARU'), l=EC.fred('DFEDTARL'); if(u&&l){ const m=EC.calc(u,l,'+'); if(m) return {d:m.d,v:m.v.map(x=>x/2),id:'DFEDTARU/L',range:[lastOf(l),lastOf(u)]}; } }
  for(const id of b[3]){ const s=EC.fred(id); if(s) return {d:s.d,v:s.v,id}; } return null;
}
EC.bankRate=bankRate; EC.BANKS=BANKS;
function cbHtml(){
  return `<div class="ecctl">${U.seg('cbTab',[['rates','Policy rates'],['wirp','Fed rate odds (WIRP)'],['bs','Balance sheets']],CB.tab)}</div><div id="cbBody"></div>`;
}
function cbWire(){ U.wireSeg('cbTab',v=>{ CB.tab=v; saveCB(); cbRender(); }); }
const FOMC=['2026-12-09','2027-01-27','2027-03-17','2027-04-28','2027-06-16','2027-07-28','2027-09-22','2027-11-03','2027-12-15'];
function impliedPath(){
  const g=id=>{ const s=EC.fred(id); return s?{v:lastOf(s),d:lastD(s)}:null; };
  const eff=g('DFF'), n=[['DGS1MO',1/12],['DGS3MO',.25],['DGS6MO',.5],['DGS1',1],['DGS2',2]].map(x=>{ const p=g(x[0]); return p?{t:x[1],y:p.v,d:p.d}:null; });
  if(!eff||n.some(x=>!x)) return null; const today=n[0].d; const A=[{t:0,a:0}].concat(n.map(p=>({t:p.t,a:p.t*p.y})));
  const At=t=>{ if(t<=0) return 0; for(let i=1;i<A.length;i++){ if(t<=A[i].t){ const f=(t-A[i-1].t)/(A[i].t-A[i-1].t); return A[i-1].a+f*(A[i].a-A[i-1].a); } } const l=A[A.length-1], p=A[A.length-2], sl=(l.a-p.a)/(l.t-p.t); return l.a+sl*(t-l.t); };
  const fwd=(t)=>(At(t+1/12)-At(t))/(1/12); const base=n[0].y;
  const upper=g('DFEDTARU'), lower=g('DFEDTARL');
  const meet=FOMC.filter(d=>d>today).slice(0,8).map(d=>{ const t=Math.max(0,(dms(d)-dms(today))/DAY/365); const delta=(fwd(t+0.01)-base)*100; const lo=Math.floor(delta/25), fr=delta/25-lo; const probs={}; probs[lo*25]=1-fr; probs[(lo+1)*25]=fr; return {d,t,delta,exp:eff.v+delta/100,probs,days:Math.round(t*365)}; });
  const curve=[]; for(let m=0;m<=24;m++){ const t=m/12; curve.push({d:addDays(today,Math.round(t*365)),v:eff.v+(fwd(t)-base)}); }
  return {eff:eff.v,today,upper:upper&&upper.v,lower:lower&&lower.v,meet,curve,base};
}
EC.impliedPath=impliedPath;
function cbRender(){
  const body=$('cbBody');
  if(CB.tab==='wirp') return wirp(body); if(CB.tab==='bs') return cbBs(body);
  const rows=BANKS.map(b=>{ const s=bankRate(b); if(!s) return null; const n=s.v.length, last=s.v[n-1], d=s.d[n-1]; const at=k=>EC.at(s,addDays(d,-k),40); const cpi=EC.fred('CPALTT01'+b[4]+'M659N')||(b[0]==='Fed'?null:null); let inf=cpi?lastOf(cpi):null; if(b[0]==='Fed'){ const c=EC.fred('CPIAUCSL'); if(c){ const y=EC.tf(c,'yoy'); inf=lastOf(y); } } if(b[0]==='ECB') inf=(EC.fred('CPALTT01DEM659N')&&lastOf(EC.fred('CPALTT01DEM659N')));
    return {b,s,last,d,c3:at(91)==null?null:last-at(91),c12:at(365)==null?null:last-at(365),inf,range:s.range}; }).filter(Boolean);
  if(!rows.length){ body.innerHTML=U.none('No policy-rate data yet.'); return; }
  rows.sort((a,b)=>b.last-a.last);
  body.innerHTML=`<div class="ecrow2"><div><table class="ect"><thead><tr><th>Central bank</th><th>Country</th><th>Rate</th><th>3m</th><th>12m</th><th>Inflation</th><th>Real rate</th><th>As of</th></tr></thead><tbody>`+rows.map(r=>`<tr data-b="${r.b[0]}" class="${CB.sel===r.b[0]?'sel':''}"><td>${r.b[0]}</td><td>${r.b[1]}</td><td class="n">${r.range?r.range[0].toFixed(2)+'–'+r.range[1].toFixed(2):r.last.toFixed(2)}%</td><td class="n" style="color:${sgnCol(r.c3)}">${bp(r.c3)}</td><td class="n" style="color:${sgnCol(r.c12)}">${bp(r.c12)}</td><td class="n">${r.inf==null?'–':r.inf.toFixed(1)+'%'}</td><td class="n" style="color:${r.inf==null?'':sgnCol(r.last-r.inf)}">${r.inf==null?'–':(r.last-r.inf).toFixed(1)+'%'}</td><td class="gy">${r.d.slice(0,7)}</td></tr>`).join('')+`</tbody></table><div class="ecmini">Rate = policy rate where FRED carries it (Fed target range, ECB deposit rate, BoE rate), otherwise the OECD short-term/call-money rate, which tracks the policy rate closely but is not identical. Changes in basis points. Real rate = policy rate minus latest CPI inflation (Fed: CPI YoY; ECB: Germany CPI as a proxy). Click a row to chart it.</div></div>
  <div class="mcdetail"><div class="ecplot" id="cbPlot" style="height:380px"></div></div></div>`;
  body.querySelectorAll('tr[data-b]').forEach(tr=>tr.onclick=()=>{ CB.sel=tr.dataset.b; saveCB(); cbRender(); });
  const sel=rows.find(r=>r.b[0]===CB.sel)||rows[0]; const from=addDays(sel.d,-365*15); const s=EC.slice(sel.s,from); const tr=[{x:s.d,y:s.v,type:'scatter',mode:'lines',line:{color:EC.accent(),width:2,shape:'hv'},name:sel.b[0]+' policy rate'}];
  const cpi=sel.b[0]==='Fed'?EC.tf(EC.fred('CPIAUCSL'),'yoy'):EC.fred('CPALTT01'+sel.b[4]+'M659N'); if(cpi){ const c=EC.slice(cpi,from); tr.push({x:c.d,y:c.v,type:'scatter',mode:'lines',line:{color:'#6aa0d8',width:1.4},name:'CPI inflation YoY'}); }
  U.plot('cbPlot',tr,EC.layout({yaxis:{ticksuffix:'%'},showlegend:true,xaxis:{title:sel.b[0]+' ('+sel.s.id+')'}}));
}
function wirp(body){
  const P=impliedPath(); if(!P){ body.innerHTML=U.none('Treasury bill data not downloaded yet.'); return; }
  const stp=[-75,-50,-25,0,25,50,75];
  body.innerHTML=`<div class="ecstats"><div><b>Effective fed funds</b><span>${P.eff.toFixed(2)}%${P.lower!=null?' · target range '+P.lower.toFixed(2)+'–'+P.upper.toFixed(2)+'%':''}</span></div><div><b>Curve date</b><span>${P.today}</span></div><div><b>Method</b><span>Policy path implied by 1M/3M/6M/1Y/2Y Treasury yields</span></div></div>
  <div class="ecrow2"><div><table class="ect"><thead><tr><th>FOMC decision</th><th>Days</th><th>Implied rate after</th><th>Cum. change</th>${stp.map(x=>`<th>${x>0?'+':''}${x}</th>`).join('')}</tr></thead><tbody>`+P.meet.map(m=>`<tr><td>${m.d}</td><td class="n">${m.days}</td><td class="n">${m.exp.toFixed(2)}%</td><td class="n" style="color:${sgnCol(m.delta)}">${m.delta>0?'+':''}${m.delta.toFixed(0)} bp</td>${stp.map(x=>{ const p=m.probs[x]||0; return `<td class="n" style="${p>0.02?`background:rgba(255,159,26,${(p*.6).toFixed(2)})`:''}">${p>0.02?Math.round(p*100)+'%':''}</td>`; }).join('')}</tr>`).join('')+`</tbody></table>
  <div class="ecmini">Probability columns = cumulative change in the policy rate (basis points) versus today by the end of that meeting, spread between the two nearest 25 bp steps. <b>This is an approximation from the Treasury curve, not CME FedWatch</b> (which uses fed funds futures, a paid feed): bill yields carry term premium and supply effects, so treat the odds as a rough read and compare with FedWatch before trading on them. Meeting dates are the Fed's published schedule (verify at federalreserve.gov); the list needs a refresh each year.</div></div>
  <div class="mcdetail"><div class="ecplot" id="cbPath" style="height:340px"></div></div></div>`;
  const tr=[{x:P.curve.map(c=>c.d),y:P.curve.map(c=>c.v),type:'scatter',mode:'lines',line:{color:EC.accent(),width:3},name:'Curve-implied policy rate'}];
  const dots=EC.fred('FEDTARMD'); if(dots) tr.push({x:dots.d.map(d=>d.slice(0,4)+'-12-31').filter(d=>d>=P.today),y:dots.v.filter((_,i)=>dots.d[i].slice(0,4)+'-12-31'>=P.today),type:'scatter',mode:'markers',marker:{color:'#6aa0d8',size:11,symbol:'diamond'},name:'FOMC median dot (year-end)'});
  const lr=EC.fred('FEDTARMDLR'); if(lr) tr.push({x:[P.today,addDays(P.today,730)],y:[lastOf(lr),lastOf(lr)],type:'scatter',mode:'lines',line:{color:'#8a6a2a',dash:'dot'},name:'FOMC longer-run median'});
  U.plot('cbPath',tr,EC.layout({yaxis:{ticksuffix:'%',title:'Policy rate'},showlegend:true,hovermode:'x unified'}));
}
function cbBs(body){
  body.innerHTML='<div class="mcdetail"><div class="ecplot" id="cbBsP" style="height:360px"></div></div><div class="ecnote">Total assets of the Fed, ECB and Bank of Japan, each indexed to 100 on the first common date (Jan 2007). Source: FRED.</div>';
  const defs=[['WALCL','Fed',EC.accent()],['ECBASSETSW','ECB','#6aa0d8'],['JPNASSETS','BoJ','#33dd66']]; const tr=[];
  defs.forEach(d=>{ const s=EC.fred(d[0]); if(!s) return; const c=EC.slice(s,'2007-01-01'); const b=c.v[0]; tr.push({x:c.d,y:c.v.map(v=>v/b*100),type:'scatter',mode:'lines',name:d[1],line:{color:d[2],width:2}}); });
  if(!tr.length){ $('cbBsP').innerHTML=U.none(); return; } U.plot('cbBsP',tr,EC.layout({showlegend:true,yaxis:{title:'index, Jan 2007 = 100'}}));
}
EC.register({id:'cbrp',code:'CBRP',label:'Central banks & rate odds',title:'Policy rates worldwide and curve-implied Fed path',html:cbHtml,wire:cbWire,render:cbRender});

/* ================= SURPRISE MONITOR (ECSU) ================= */
const SU=Object.assign({grp:'growth'},LS.get('econ.su',{}));
const SURP=[ // id, label, transform, polarity, release lag in days after the observation date, group
 ['PAYEMS','Nonfarm payrolls (change)','d',1,36,'growth'],['UNRATE','Unemployment rate (change)','d',-1,36,'growth'],['ICSA','Initial jobless claims (change)','d',-1,5,'growth'],['RSAFS','Retail sales (% m/m)','p',1,45,'growth'],['INDPRO','Industrial production (% m/m)','p',1,47,'growth'],
 ['TCU','Capacity utilization (change)','d',1,47,'growth'],['HOUST','Housing starts (% m/m)','p',1,48,'growth'],['PERMIT','Building permits (% m/m)','p',1,48,'growth'],['HSN1F','New home sales (% m/m)','p',1,57,'growth'],['EXHOSLUSM495S','Existing home sales (% m/m)','p',1,53,'growth'],
 ['DGORDER','Durable goods orders (% m/m)','p',1,56,'growth'],['UMCSENT','Consumer sentiment (change)','d',1,14,'growth'],['PCEC96','Real consumer spending (% m/m)','p',1,58,'growth'],['CFNAI','Chicago Fed activity index (level)','l',1,58,'growth'],['JTSJOL','Job openings (% m/m)','p',1,65,'growth'],
 ['CPIAUCSL','CPI (% m/m)','p',1,44,'inflation'],['CPILFESL','Core CPI (% m/m)','p',1,44,'inflation'],['PCEPILFE','Core PCE (% m/m)','p',1,58,'inflation'],['PPIACO','Producer prices (% m/m)','p',1,42,'inflation'],['CES0500000003','Average hourly earnings (% m/m)','p',1,36,'inflation']];
let suCache=null; function suReset(){ suCache=null; }
function suCompute(){
  if(suCache) return suCache; const per={}; const WIN=36;
  SURP.forEach(r=>{ const s=EC.fred(r[0]); if(!s||s.v.length<WIN+6) return; let x=[],d=[];
    if(r[2]==='p'){ for(let i=1;i<s.v.length;i++){ if(s.v[i-1]){ x.push((s.v[i]/s.v[i-1]-1)*100); d.push(s.d[i]); } } } else if(r[2]==='d'){ for(let i=1;i<s.v.length;i++){ x.push(s.v[i]-s.v[i-1]); d.push(s.d[i]); } } else { x=s.v.slice(); d=s.d.slice(); }
    const obs=[]; for(let t=WIN+1;t<x.length;t++){ const xs=x.slice(t-WIN,t), prev=x.slice(t-WIN-1,t-1); const fit=EC.ols(prev,xs); if(!fit) continue; const exp=fit.ic+fit.slope*x[t-1]; const res=xs.map((v,i)=>v-(fit.ic+fit.slope*prev[i])); const sdv=EC.sd(res); if(!(sdv>0)) continue; const z=Math.max(-3,Math.min(3,(x[t]-exp)/sdv)); obs.push({obs:d[t],rel:addDays(d[t],r[4]),act:x[t],exp,z}); }
    if(obs.length) per[r[0]]={r,obs}; });
  const idx={}; ['growth','inflation'].forEach(g=>{ const ids=Object.keys(per).filter(k=>per[k].r[5]===g); const from=Date.UTC(2000,0,3)/DAY, to=Math.floor(Date.now()/DAY); const d=[],v=[]; for(let day=from;day<=to;day+=7){ const dd=iso(day), lo=iso(day-120); let sum=0,cnt=0; ids.forEach(k=>{ const o=per[k].obs; let num=0,den=0; for(let i=o.length-1;i>=0;i--){ if(o[i].rel>dd) continue; if(o[i].rel<lo) break; const w=Math.pow(.5,(dms(dd)-dms(o[i].rel))/DAY/45); num+=o[i].z*per[k].r[3]*w; den+=w; } if(den>0){ sum+=num/den; cnt++; } }); if(cnt>=Math.max(2,ids.length/3)){ d.push(dd); v.push(sum/cnt); } } idx[g]={d,v}; });
  return suCache={per,idx};
}
function suHtml(){ return `<div class="ecctl">${U.seg('suGrp',[['growth','Growth surprises'],['inflation','Inflation surprises']],SU.grp)}</div><div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="suPlot" style="height:340px"></div></div><div id="suTab"></div></div>
  ${U.note('<b>How this is built.</b> Bloomberg and Citi surprise indexes compare each release with the median forecast of economists, which is paid survey data. This monitor instead compares each release with a statistical expectation: an AR(1) model fitted on the previous 36 observations of that series. The surprise is the gap in standard deviations (z-score, capped at ±3), signed so positive always means "stronger growth" or "hotter inflation", then averaged over the last four months with a 45-day half-life. Release dates are the observation date plus the typical publication lag, and revised history is used, so past readings are approximate. Use it as a measure of momentum vs trend, not as a replica of consensus-based indexes.')}`; }
function suWire(){ U.wireSeg('suGrp',v=>{ SU.grp=v; LS.set('econ.su',SU); suRender(); }); }
EC.suData=suCompute;
function suRender(){
  const C=suCompute(), ix=C.idx[SU.grp]; if(!ix||!ix.d.length){ U.purge('suPlot'); $('suPlot').innerHTML=U.none('Not enough US release data yet.'); $('suTab').innerHTML=''; return; }
  const name=SU.grp==='growth'?'US growth surprise index':'US inflation surprise index';
  U.plot('suPlot',[{x:ix.d,y:ix.v.map(v=>v>0?v:0),type:'scatter',mode:'lines',fill:'tozeroy',fillcolor:'rgba(51,221,102,.25)',line:{width:0},hoverinfo:'skip'},{x:ix.d,y:ix.v.map(v=>v<0?v:0),type:'scatter',mode:'lines',fill:'tozeroy',fillcolor:'rgba(255,85,68,.3)',line:{width:0},hoverinfo:'skip'},{x:ix.d,y:ix.v,type:'scatter',mode:'lines',line:{color:EC.accent(),width:1.6},name,hovertemplate:'%{y:.2f}<extra></extra>'}],EC.layout({showlegend:false,yaxis:{title:'avg z-score (+ = stronger / hotter than trend)'},shapes:EC.recShapes(ix.d[0],ix.d[ix.d.length-1])}));
  const rows=Object.keys(C.per).filter(k=>C.per[k].r[5]===SU.grp).map(k=>{ const p=C.per[k], o=p.obs[p.obs.length-1]; return {k,l:p.r[1],o}; }).sort((a,b)=>b.o.rel.localeCompare(a.o.rel));
  const cur=ix.v[ix.v.length-1];
  $('suTab').innerHTML=`<div class="ecstats"><div><b>${esc(name)}</b><span>${cur.toFixed(2)} (${cur>0.5?'running well above trend':cur<-0.5?'running well below trend':'near trend'}) · ${ix.d[ix.d.length-1]}</span></div></div><table class="ect"><thead><tr><th>Latest release</th><th>Period</th><th>Actual</th><th>Expected</th><th>Surprise</th></tr></thead><tbody>`+rows.map(r=>`<tr><td>${esc(r.l)}</td><td>${r.o.obs.slice(0,7)}</td><td class="n">${r.o.act.toFixed(2)}</td><td class="n gy">${r.o.exp.toFixed(2)}</td><td class="n" style="color:${sgnCol(r.o.z*(SURP.find(x=>x[0]===r.k)[3]))}">${r.o.z>0?'+':''}${r.o.z.toFixed(1)}σ</td></tr>`).join('')+'</tbody></table>';
}
EC.register({id:'ecsu',code:'ECSU',label:'Surprise monitor',title:'Data releases vs statistical expectation',html:suHtml,wire:suWire,render:suRender,reset:suReset});

/* ================= PROPRIETARY MODELS (MODL) ================= */
const MD=Object.assign({sel:'recprob',rstar:1.0,pistar:2.0,ap:0.5,ag:0.5,okun:2.0},LS.get('econ.md',{}));
const saveMD=()=>LS.set('econ.md',MD); EC.MDs=MD;
const mon=s=>EC.monthly(s);
function movavg(s,n){ return EC.tf(s,'ma',n); }
function expz(vals,min){ const out=[]; let n=0,m=0,m2=0; for(let i=0;i<vals.length;i++){ const x=vals[i]; if(x==null){ out.push(null); continue; } n++; const dl=x-m; m+=dl/n; m2+=dl*(x-m); out.push(n>=(min||36)&&m2>0?(x-m)/Math.sqrt(m2/(n-1)):null); } return out; }
const MODELS={
 recprob:{name:'Recession probability (yield-curve probit)',unit:'%',
  info:'Probit on the 10-year minus 3-month Treasury spread, in the spirit of the New York Fed model (Estrella-Mishkin): P = Φ(−0.5333 − 0.6330 × spread). Each point is the model\'s probability that a recession starts in the 12 months AFTER that date. Coefficients are the published NY Fed values as I recall them; treat the output as indicative. The curve has preceded every US recession since the 1960s but gives false alarms and long lags.',
  build(){ const s=EC.fred('T10Y3M'); if(!s) return null; const m=mon({d:s.d,v:s.v}), v=m.v.map(x=>EC.normCdf(-0.5333-0.6330*x)*100); const l=v[v.length-1]; return {d:m.d,v,cur:l,fmt:x=>x.toFixed(1)+'%',read:l>40?'elevated':l>20?'moderate':'low',rec:true,lines:[{y:30,t:'30%'}]}; }},
 sahm:{name:'Sahm rule (real-time)',unit:'pp',
  info:'3-month average of the unemployment rate minus its lowest 3-month average over the prior 12 months. A reading of 0.50 or more has marked the start of every US recession since 1970. Computed here from UNRATE.',
  build(){ const u=EC.fred('UNRATE'); if(!u) return null; const a=movavg(u,3), v=[],d=[]; for(let i=12;i<a.v.length;i++){ let mn=1e9; for(let j=i-12;j<i;j++) mn=Math.min(mn,a.v[j]); d.push(a.d[i]); v.push(a.v[i]-mn); } const l=v[v.length-1]; return {d,v,cur:l,fmt:x=>x.toFixed(2),read:l>=.5?'TRIGGERED (recession signal)':l>=.3?'warning zone':'not triggered',rec:true,lines:[{y:.5,t:'0.50 trigger'}]}; }},
 taylor:{name:'Taylor rule vs fed funds',unit:'%',
  info:'Taylor-type rule: i = r* + π + a·(π − π*) + b·gap, with π = core PCE inflation (YoY), gap = Okun coefficient × (natural unemployment − unemployment). Natural rate from the CBO series (NROU). All parameters are adjustable below; r* is the biggest judgment call (estimates range from about 0.5% to 1.5% real).',
  inputs:[['rstar','Neutral real rate r*'],['pistar','Inflation target π*'],['ap','Weight on inflation gap'],['ag','Weight on output gap'],['okun','Okun coefficient']],
  build(){ const pce=EC.fred('PCEPILFE'), u=EC.fred('UNRATE'), n=EC.fred('NROU'), ff=EC.fred('FEDFUNDS'); if(!pce||!u||!n||!ff) return null; const pi=mon(EC.tf(pce,'yoy')), um=mon(u), nm=mon(n), fm=mon(ff); const A=EC.alignMonthly([pi,um,nm,fm]); const d=[],v=[],a=[]; let nlast=null;
    for(let i=0;i<A.keys.length;i++){ const [p,uu,nn,f]=[A.cols[0][i],A.cols[1][i],A.cols[2][i],A.cols[3][i]]; if(nn!=null) nlast=nn; if(p==null||uu==null||nlast==null) continue; const gap=MD.okun*(nlast-uu); const rule=MD.rstar+p+MD.ap*(p-MD.pistar)+MD.ag*gap; d.push(A.keys[i]+'-01'); v.push(rule); a.push(f); }
    const l=v[v.length-1], f=a[a.length-1]; return {d,v,extra:[{d,v:a,name:'Actual fed funds',color:'#6aa0d8'}],cur:l,fmt:x=>x.toFixed(2)+'%',read:f==null?'':(f>l?'policy is TIGHTER than the rule by ':'policy is LOOSER than the rule by ')+Math.abs(f-l).toFixed(2)+' pts'}; }},
 netliq:{name:'Fed net liquidity',unit:'$',
  info:'Fed balance sheet minus the Treasury General Account (TGA) minus the overnight reverse repo facility (RRP): a rough gauge of reserves-like liquidity available to the financial system. Often charted against equities; correlation is real but unstable, and it is not a timing signal.',
  build(){ const w=EC.fred('WALCL'), t=EC.fred('WTREGEN'), r=EC.fred('RRPONTSYD'); if(!w||!t) return null; const d=[],v=[]; for(let i=0;i<w.d.length;i++){ if(w.d[i]<'2003-01-01') continue; const tg=EC.at(t,w.d[i],8); if(tg==null) continue; const rr=r?(EC.at(r,w.d[i],8)||0)*1000:0; d.push(w.d[i]); v.push((w.v[i]-tg-rr)/1e6); } const l=v[v.length-1]; const sp=EC.fred('SP500'); return {d,v,cur:l,fmt:x=>'$'+x.toFixed(2)+'T',read:'4-week change '+(v.length>5?(l-v[v.length-5]>=0?'+':'')+((l-v[v.length-5])*1000).toFixed(0)+'B':''),right:sp?{d:sp.d,v:sp.v,name:'S&P 500 (right)',color:'#6aa0d8'}:null,from:'2010-01-01'}; }},
 realrate:{name:'Real policy rate (fed funds − core PCE)',unit:'%',
  info:'The fed funds rate minus core PCE inflation (YoY). Above about 1% real policy is usually restrictive; near or below zero it is stimulative. The 10-year TIPS yield is shown for the market view of long real rates.',
  build(){ const ff=EC.fred('FEDFUNDS'), p=EC.fred('PCEPILFE'); if(!ff||!p) return null; const A=EC.alignMonthly([mon(ff),mon(EC.tf(p,'yoy'))]); const d=[],v=[]; A.keys.forEach((k,i)=>{ if(A.cols[0][i]!=null&&A.cols[1][i]!=null){ d.push(k+'-01'); v.push(A.cols[0][i]-A.cols[1][i]); } }); const tp=EC.fred('DFII10'); const l=v[v.length-1]; return {d,v,cur:l,fmt:x=>x.toFixed(2)+'%',read:l>1?'restrictive':l>0?'mildly restrictive':'stimulative',rec:true,extra:tp?[{d:mon(tp).d,v:mon(tp).v,name:'10Y TIPS yield',color:'#6aa0d8'}]:[]}; }},
 misery:{name:'Misery index (unemployment + inflation)',unit:'',
  info:'Unemployment rate plus CPI inflation (YoY). Historic highs near 20 in 1980; below 7 is benign.',
  build(){ const u=EC.fred('UNRATE'), c=EC.fred('CPIAUCSL'); if(!u||!c) return null; const A=EC.alignMonthly([mon(u),mon(EC.tf(c,'yoy'))]); const d=[],v=[]; A.keys.forEach((k,i)=>{ if(A.cols[0][i]!=null&&A.cols[1][i]!=null){ d.push(k+'-01'); v.push(A.cols[0][i]+A.cols[1][i]); } }); const l=v[v.length-1]; return {d,v,cur:l,fmt:x=>x.toFixed(1),read:l>12?'high':l>8?'elevated':'benign',rec:true}; }},
 infmom:{name:'Inflation momentum (core CPI, 3m annualized vs 12m)',unit:'%',
  info:'Core CPI growth over the last 3 months annualized, against the 12-month rate. When the 3-month line is above the 12-month line, inflation is accelerating.',
  build(){ const c=EC.fred('CPILFESL'); if(!c) return null; const m=mon(c), a3=EC.tf(m,'ann'), y=EC.tf(m,'yoy'); const l=lastOf(a3); return {d:a3.d,v:a3.v,cur:l,fmt:x=>x.toFixed(1)+'%',read:l>lastOf(y)+0.3?'accelerating':l<lastOf(y)-0.3?'decelerating':'steady',extra:[{d:y.d,v:y.v,name:'12-month rate',color:'#6aa0d8'}],from:'1990-01-01'}; }},
 pulse:{name:'Quant Desk Macro Pulse (composite)',unit:'z',
  info:'Average of expanding-window z-scores (no look-ahead) of nine US indicators, signed so higher = healthier: Chicago Fed activity (3m avg), unemployment 12-month change, jobless claims, 10Y-3M curve, high-yield spread, financial conditions (NFCI), consumer sentiment, industrial production YoY, payrolls YoY. Above 0 = better than the long-run average. Original construction for this app; not an official index.',
  build(){ const comps=[['CFNAIMA3','Chicago Fed activity (3m)',1,m=>m],['UNRATE','Unemployment 12m change',-1,m=>EC.tf(m,'diff12','','M')],['ICSA','Jobless claims',-1,m=>m],['T10Y3M','Yield curve 10Y-3M',1,m=>m],['BAMLH0A0HYM2','High-yield spread',-1,m=>m],['NFCI','Financial conditions',-1,m=>m],['UMCSENT','Consumer sentiment',1,m=>m],['INDPRO','Industrial production YoY',1,m=>EC.tf(m,'yoy')],['PAYEMS','Payrolls YoY',1,m=>EC.tf(m,'yoy')]];
    const ser=comps.map(c=>{ const s=EC.fred(c[0]); if(!s) return null; const t=c[3](mon(s)); return t&&t.v.length?t:null; }); if(ser.filter(Boolean).length<4) return null; const A=EC.alignMonthly(ser.map(s=>s)); const Z=A.cols.map((c,j)=>expz(c.map(x=>x).map(x=>x),36).map(z=>z==null?null:z*(comps[j][2]))); const d=[],v=[]; const parts=[];
    A.keys.forEach((k,i)=>{ let s=0,n=0; Z.forEach(z=>{ if(z[i]!=null){ s+=z[i]; n++; } }); if(n>=4){ d.push(k+'-01'); v.push(s/n); } }); const li=A.keys.length-1; comps.forEach((c,j)=>{ let z=null; for(let i=li;i>=Math.max(0,li-3);i--){ if(Z[j][i]!=null){ z=Z[j][i]; break; } } parts.push([c[1],z]); }); const l=v[v.length-1];
    return {d,v,cur:l,fmt:x=>(x>0?'+':'')+x.toFixed(2),read:l>0.5?'healthy':l>-0.5?'average':l>-1?'soft':'weak',rec:true,from:'1990-01-01',parts,lines:[{y:0,t:''}]}; }},
 stress:{name:'Financial stress composite',unit:'z',
  info:'Average expanding-window z-score of the Chicago Fed financial conditions index, St. Louis Fed stress index, high-yield credit spread and VIX. Above 0 = tighter / more stressed than average; above +1 historically accompanies market turmoil.',
  build(){ const comps=[['NFCI'],['STLFSI4'],['BAMLH0A0HYM2'],['VIXCLS']]; const ser=comps.map(c=>{ const s=EC.fred(c[0]); return s?mon(s):null; }); if(ser.filter(Boolean).length<2) return null; const A=EC.alignMonthly(ser); const Z=A.cols.map(c=>expz(c,36)); const d=[],v=[]; A.keys.forEach((k,i)=>{ let s=0,n=0; Z.forEach(z=>{ if(z[i]!=null){ s+=z[i]; n++; } }); if(n>=2){ d.push(k+'-01'); v.push(s/n); } }); const l=v[v.length-1]; return {d,v,cur:l,fmt:x=>(x>0?'+':'')+x.toFixed(2),read:l>1?'high stress':l>0?'above average':'calm',rec:true,from:'1995-01-01',lines:[{y:0,t:''}]}; }},
 regime:{name:'Growth / inflation regime',unit:'',
  info:'Classifies the US economy into four regimes: growth above or below trend (Chicago Fed activity index, 3-month average, above 0 = above trend) and core PCE inflation rising or falling versus six months ago. Goldilocks = growth up, inflation down; Reflation = both up; Stagflation = growth down, inflation up; Slowdown = both down. The chart plots the last 36 months.',
  build(){ const g=EC.fred('CFNAIMA3'), p=EC.fred('PCEPILFE'); if(!g||!p) return null; const A=EC.alignMonthly([mon(g),mon(EC.tf(p,'yoy'))]); const pts=[]; for(let i=6;i<A.keys.length;i++){ const gg=A.cols[0][i], pi=A.cols[1][i], p6=A.cols[1][i-6]; if(gg!=null&&pi!=null&&p6!=null) pts.push({k:A.keys[i],g:gg,dp:pi-p6,pi}); } const l=pts[pts.length-1]; const name=l.g>=0?(l.dp>=0?'Reflation (growth up, inflation up)':'Goldilocks (growth up, inflation down)'):(l.dp>=0?'Stagflation (growth down, inflation up)':'Slowdown (growth down, inflation down)'); let mo=0; for(let i=pts.length-1;i>=0;i--){ if((pts[i].g>=0)===(l.g>=0)&&(pts[i].dp>=0)===(l.dp>=0)) mo++; else break; } return {regime:true,pts:pts.slice(-36),cur:0,fmt:()=>name.split(' (')[0],read:name+' for '+mo+' month'+(mo>1?'s':'')}; }}
};
const MORDER=['recprob','sahm','pulse','stress','regime','taylor','netliq','realrate','infmom','misery'];
let mdCache={}; function mdReset(){ mdCache={}; }
function mdBuild(id){ const key=id+JSON.stringify([MD.rstar,MD.pistar,MD.ap,MD.ag,MD.okun]); if(mdCache[key]!==undefined) return mdCache[key]; let r=null; try{ r=MODELS[id].build(); }catch(e){ console.error('model',id,e); } return mdCache[key]=r; }
function mdHtml(){ return `<div class="ecgrid2" id="mdCards"></div><div class="mcdetail" id="mdDet" style="display:none"><h2><span id="mdT"></span><span class="sp"></span><span id="mdV"></span></h2><div class="ecplot" id="mdPlot" style="height:340px"></div><div id="mdIn" class="ecctl"></div><div class="qdx"><div id="mdInfo"></div><div id="mdParts"></div></div></div>
  ${U.note('These are transparent, rules-based models computed in your browser from the downloaded free data (FRED). They are descriptive tools, not trading signals or advice; the method is spelled out for each so you can judge it.')}`; }
function spark(d,v){ const n=v.length; if(n<2) return ''; const k=Math.max(1,Math.ceil(n/120)), xs=[],ys=[]; for(let i=0;i<n;i+=k){ xs.push(i); ys.push(v[i]); } if(xs[xs.length-1]!==n-1){ xs.push(n-1); ys.push(v[n-1]); } const lo=Math.min(...ys),hi=Math.max(...ys),sp=(hi-lo)||1; return `<svg viewBox="0 0 200 40" preserveAspectRatio="none"><polyline fill="none" stroke="${EC.accent()}" stroke-width="1.4" vector-effect="non-scaling-stroke" points="${xs.map((x,i)=>(x/(n-1)*200).toFixed(1)+','+(37-(ys[i]-lo)/sp*34).toFixed(1)).join(' ')}"/></svg>`; }
function mdRender(){
  if(!EC.fred('UNRATE')&&!EC.fred('T10Y3M')){ $('mdCards').innerHTML=U.none('Models need the FRED data first.'); $('mdDet').style.display='none'; return; }
  $('mdCards').innerHTML=MORDER.map(id=>{ const m=MODELS[id], r=mdBuild(id); if(!r) return `<div class="mccard none"><div class="nm">${esc(m.name)}</div><div class="dt">needs data not downloaded yet</div></div>`; const tail=r.regime?'':spark(r.d,r.v.slice(-240)&&r.d.length>240?r.v.slice(-240):r.v);
    return `<div class="mccard${MD.sel===id?' sel':''}" data-m="${id}"><div class="nm">${esc(m.name)}</div><div class="vl"><b>${r.fmt(r.cur)}</b></div>${tail}<div class="dt">${esc(r.read||'')}</div></div>`; }).join('');
  $('mdCards').querySelectorAll('.mccard[data-m]').forEach(c=>c.onclick=()=>{ MD.sel=c.dataset.m; saveMD(); mdRender(); });
  mdDetail();
}
EC.mdBuild=mdBuild;
function mdDetail(){
  const id=MD.sel, m=MODELS[id], r=m&&mdBuild(id); const box=$('mdDet'); if(!r){ box.style.display='none'; return; } box.style.display='';
  $('mdT').textContent=m.name; $('mdV').textContent=r.fmt(r.cur)+(r.read?' · '+r.read:''); $('mdInfo').innerHTML='<b>Method</b>'+esc(m.info);
  $('mdIn').innerHTML=(m.inputs||[]).map(i=>`<label>${esc(i[1])} <input type="number" step="0.1" data-k="${i[0]}" value="${MD[i[0]]}" style="width:60px"></label>`).join(''); $('mdIn').style.display=m.inputs?'':'none';
  $('mdIn').querySelectorAll('input').forEach(inp=>inp.onchange=()=>{ MD[inp.dataset.k]=+inp.value; saveMD(); mdRender(); });
  if(r.regime){ const p=r.pts, mx=Math.max(1,...p.map(q=>Math.abs(q.g))), my=Math.max(.5,...p.map(q=>Math.abs(q.dp)));
    U.plot('mdPlot',[{x:p.map(q=>q.g),y:p.map(q=>q.dp),text:p.map(q=>q.k),mode:'lines+markers',type:'scatter',line:{color:'#8a6a2a',width:1},marker:{size:p.map((_,i)=>4+i/p.length*8),color:p.map((_,i)=>i),colorscale:'YlOrRd'},hovertemplate:'%{text}<br>activity %{x:.2f}<br>Δ core PCE 6m %{y:.2f}<extra></extra>'}],EC.layout({hovermode:'closest',dragmode:'zoom',xaxis:{title:'Growth: Chicago Fed activity index (3m avg)',range:[-mx*1.2,mx*1.2],zeroline:true},yaxis:{title:'Core PCE inflation, change over 6 months (pts)',range:[-my*1.3,my*1.3],zeroline:true},showlegend:false,
      annotations:[{x:.98,y:.97,xref:'paper',yref:'paper',text:'Reflation',showarrow:false,font:{color:'#ff9f1a'}},{x:.02,y:.97,xref:'paper',yref:'paper',text:'Stagflation',showarrow:false,font:{color:'#ff5544'}},{x:.98,y:.03,xref:'paper',yref:'paper',text:'Goldilocks',showarrow:false,font:{color:'#33dd66'}},{x:.02,y:.03,xref:'paper',yref:'paper',text:'Slowdown',showarrow:false,font:{color:'#6aa0d8'}}]})); $('mdParts').innerHTML=''; return; }
  const from=r.from||''; const c=EC.slice({d:r.d,v:r.v},from); const tr=[{x:c.d,y:c.v,type:'scatter',mode:'lines',name:m.name,line:{color:EC.accent(),width:2}}];
  (r.extra||[]).forEach(e=>{ const s=EC.slice({d:e.d,v:e.v},from||c.d[0]); tr.push({x:s.d,y:s.v,type:'scatter',mode:'lines',name:e.name,line:{color:e.color,width:1.5}}); });
  const lay=EC.layout({showlegend:true,shapes:(r.rec?EC.recShapes(c.d[0],c.d[c.d.length-1]):[]).concat((r.lines||[]).filter(l=>l.t||l.y===0).map(l=>({type:'line',xref:'paper',x0:0,x1:1,y0:l.y,y1:l.y,line:{color:'#8a6a2a',dash:'dot',width:1}})))});
  if(r.right){ const s=EC.slice({d:r.right.d,v:r.right.v},from||c.d[0]); tr.push({x:s.d,y:s.v,type:'scatter',mode:'lines',name:r.right.name,yaxis:'y2',line:{color:r.right.color,width:1.2},opacity:.85}); lay.yaxis2={overlaying:'y',side:'right',showgrid:false,type:(window.QD&&QD.spyLog?'log':'linear')}; lay.margin.r=56; }
  U.plot('mdPlot',tr,lay);
  $('mdParts').innerHTML=r.parts?'<b>Components now (z-score, healthy = positive)</b>'+r.parts.map(p=>`${esc(p[0])}: <span style="color:${sgnCol(p[1])}">${p[1]==null?'–':(p[1]>0?'+':'')+p[1].toFixed(2)}</span>`).join('<br>'):'';
}
EC.register({id:'modl',code:'MODL',label:'Models',title:'Rules-based economic models: recession odds, Taylor rule, liquidity, composites',html:mdHtml,wire:()=>{},render:mdRender,reset:mdReset});

/* ================= TRADE FLOWS (FLOW) ================= */
const TF=Object.assign({rep:'USA',year:0,flow:'B',top:15,partner:''},LS.get('econ.tf',{}));
const saveTF=()=>LS.set('econ.tf',TF); EC.TFs=TF;
const TRADE=()=>EC.data.trade().data||{};
function pname(c){ if(c==='WLD') return 'World'; if(/^c\d+$/.test(c)) return 'Other / unlisted ('+c.slice(1)+')'; return EC.cname(c); }
function flHtml(){ return `<div class="ecctl"><span class="gy">Country</span><select id="flRep"></select><span class="gy">Year</span><select id="flYear"></select>${U.seg('flFlow',[['X','Exports'],['M','Imports'],['B','Balance']],TF.flow)}<span class="gy">Top</span><select id="flTop">${U.opts([10,15,25,40],TF.top)}</select><span id="flPend" class="gy"></span></div>
  <div class="ecrow2"><div class="mcdetail"><div class="ecplot" id="flBar" style="height:420px"></div></div><div class="mcdetail"><div class="ecplot" id="flSank" style="height:420px"></div></div></div>
  <div class="ecrow2"><div id="flTab"></div><div class="mcdetail"><div class="ecplot" id="flTrend" style="height:360px"></div></div></div><h3 class="ech">Largest traders (total goods exports, latest year)</h3><div class="mcdetail"><div class="ecplot" id="flRank" style="height:300px"></div></div>
  ${U.note('Source: UN Comtrade (free public preview API), annual merchandise trade totals reported by each country, in US$. Exports are valued at FOB, imports at CIF, so a country\'s reported exports to a partner will not match that partner\'s reported imports (mirror-data gaps are normal). The updater fills this in gradually, newest years first, for 30 large economies; "Other / unlisted" are partner codes not in the reference list.')}`; }
function flWire(){ $('flRep').onchange=e=>{ TF.rep=e.target.value; TF.year=0; TF.partner=''; saveTF(); flRender(); }; $('flYear').onchange=e=>{ TF.year=+e.target.value; saveTF(); flRender(); }; U.wireSeg('flFlow',v=>{ TF.flow=v; saveTF(); flRender(); }); $('flTop').onchange=e=>{ TF.top=+e.target.value; saveTF(); flRender(); }; }
function flRender(){
  const T=TRADE(), keys=Object.keys(T); if(!keys.length){ ['flBar','flSank','flTrend','flRank'].forEach(id=>{ U.purge(id); $(id).innerHTML=U.none('No trade data yet.'); }); $('flTab').innerHTML=''; return; }
  const reps=[...new Set(keys.map(k=>k.split('|')[0]))].sort((a,b)=>EC.cname(a).localeCompare(EC.cname(b))); if(!reps.includes(TF.rep)) TF.rep=reps[0]; $('flRep').innerHTML=U.opts(reps.map(r=>[r,EC.cname(r)]),TF.rep);
  const ys=[...new Set(keys.filter(k=>k.startsWith(TF.rep+'|')).map(k=>+k.split('|')[1]))].sort((a,b)=>b-a); if(!ys.includes(TF.year)) TF.year=ys.find(y=>T[TF.rep+'|'+y+'|X']&&T[TF.rep+'|'+y+'|M'])||ys[0]; $('flYear').innerHTML=U.opts(ys,TF.year);
  const pend=EC.data.trade().pending; $('flPend').textContent=pend?pend+' tables still to download':'';
  const X=(T[TF.rep+'|'+TF.year+'|X']||{p:{}}).p, M=(T[TF.rep+'|'+TF.year+'|M']||{p:{}}).p;
  const partners=[...new Set(Object.keys(X).concat(Object.keys(M)))].filter(p=>p!=='WLD'&&p!==TF.rep);
  const rows=partners.map(p=>({p,x:X[p]||0,m:M[p]||0,b:(X[p]||0)-(M[p]||0)})); const totX=X.WLD||rows.reduce((a,r)=>a+r.x,0), totM=M.WLD||rows.reduce((a,r)=>a+r.m,0);
  const key=TF.flow==='X'?'x':TF.flow==='M'?'m':'b'; const sorted=rows.slice().sort((a,b)=>TF.flow==='B'?Math.abs(b.b)-Math.abs(a.b):b[key]-a[key]).slice(0,TF.top);
  const fmtM=v=>EC.fmt(v*1e6,'$');
  U.plot('flBar',[{y:sorted.map(r=>pname(r.p)).reverse(),x:sorted.map(r=>r[key]).reverse(),type:'bar',orientation:'h',marker:{color:sorted.map(r=>TF.flow==='B'?(r.b>=0?'#33dd66':'#ff5544'):EC.accent()).reverse()},hovertemplate:'%{y}: US$ %{x:,.0f}M<extra></extra>'}],EC.layout({hovermode:'closest',dragmode:'zoom',margin:{l:150,r:20,t:30,b:34},xaxis:{title:'US$ million'},title:{text:EC.cname(TF.rep)+' '+TF.year+': '+(TF.flow==='X'?'exports to':TF.flow==='M'?'imports from':'trade balance with')+' top partners',font:{size:12,color:EC.accent()},x:.02}}));
  /* sankey */
  const sk=rows.slice().sort((a,b)=>(TF.flow==='M'?b.m-a.m:b.x-a.x)).slice(0,12).filter(r=>(TF.flow==='M'?r.m:r.x)>0); const lab=[EC.cname(TF.rep)].concat(sk.map(r=>pname(r.p)));
  U.plot('flSank',[{type:'sankey',orientation:'h',node:{label:lab,pad:12,thickness:14,color:lab.map((_,i)=>i?'#7a4a08':EC.accent()),line:{color:'#000',width:.5}},link:{source:sk.map((_,i)=>TF.flow==='M'?i+1:0),target:sk.map((_,i)=>TF.flow==='M'?0:i+1),value:sk.map(r=>TF.flow==='M'?r.m:r.x),color:'rgba(255,159,26,.25)'}}],{paper_bgcolor:'#050505',font:{color:EC.accent(),size:11},margin:{l:6,r:6,t:30,b:6},title:{text:'Flow map, '+(TF.flow==='M'?'imports':'exports')+' ('+TF.year+')',font:{size:12,color:EC.accent()},x:.02}});
  /* table */
  const tab=rows.slice().sort((a,b)=>(b.x+b.m)-(a.x+a.m)).slice(0,TF.top+10); $('flTab').innerHTML=`<table class="ect"><thead><tr><th>Partner</th><th>Exports</th><th>Imports</th><th>Balance</th><th>Share of trade</th></tr></thead><tbody><tr class="tot"><td>World total</td><td class="n">${fmtM(totX)}</td><td class="n">${fmtM(totM)}</td><td class="n" style="color:${sgnCol(totX-totM)}">${fmtM(totX-totM)}</td><td></td></tr>`+tab.map(r=>`<tr data-p="${r.p}" class="${TF.partner===r.p?'sel':''}"><td>${esc(pname(r.p))}</td><td class="n">${fmtM(r.x)}</td><td class="n">${fmtM(r.m)}</td><td class="n" style="color:${sgnCol(r.b)}">${fmtM(r.b)}</td><td class="n">${((r.x+r.m)/(totX+totM||1)*100).toFixed(1)}%</td></tr>`).join('')+'</tbody></table>';
  $('flTab').querySelectorAll('tr[data-p]').forEach(tr=>tr.onclick=()=>{ TF.partner=tr.dataset.p; saveTF(); flRender(); });
  /* trend for selected partner (default world) */
  const pp=TF.partner||'WLD'; const yrs=ys.slice().sort(); const xs=yrs.map(y=>(T[TF.rep+'|'+y+'|X']||{p:{}}).p[pp]), ms=yrs.map(y=>(T[TF.rep+'|'+y+'|M']||{p:{}}).p[pp]);
  U.plot('flTrend',[{x:yrs,y:xs,type:'bar',name:'Exports',marker:{color:EC.accent()}},{x:yrs,y:ms,type:'bar',name:'Imports',marker:{color:'#6aa0d8'}},{x:yrs,y:xs.map((v,i)=>v!=null&&ms[i]!=null?v-ms[i]:null),type:'scatter',mode:'lines+markers',name:'Balance',line:{color:'#33dd66',width:2}}],EC.layout({barmode:'group',xaxis:{type:'category',title:EC.cname(TF.rep)+' trade with '+pname(pp)+' (click a partner row to change)'},yaxis:{title:'US$ million'},showlegend:true}));
  /* rank */
  const rk=reps.map(r=>{ const yy=[...new Set(keys.filter(k=>k.startsWith(r+'|')&&k.endsWith('|X')&&T[k].p.WLD).map(k=>+k.split('|')[1]))].sort((a,b)=>b-a)[0]; return yy?{r,y:yy,v:T[r+'|'+yy+'|X'].p.WLD}:null; }).filter(Boolean).sort((a,b)=>b.v-a.v);
  U.plot('flRank',[{x:rk.map(q=>EC.cname(q.r)+' ('+q.y+')'),y:rk.map(q=>q.v),type:'bar',marker:{color:rk.map(q=>q.r===TF.rep?EC.accent():'#7a4a08')},hovertemplate:'%{x}: US$ %{y:,.0f}M<extra></extra>'}],EC.layout({hovermode:'closest',xaxis:{tickangle:-45},yaxis:{title:'US$ million'},margin:{l:70,r:10,t:10,b:100}}));
}
EC.register({id:'flow',code:'FLOW',label:'Trade flows',title:'Bilateral trade between countries',html:flHtml,wire:flWire,render:flRender});
window.__econ2=true;
})();
