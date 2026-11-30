/* QUANT PY: Python terminal (Pyodide) + saved backtest library */
(function(){
'use strict';
const B=window.BB; if(!B){ console.warn('PY: terminal.js hook missing'); return; }
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const PYO='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const css=document.createElement('link'); css.rel='stylesheet'; css.href='pyterm.css'; document.head.appendChild(css);

const BANNER='  ╔═╗  ╦ ╦ ╔═╗ ╔╗╔ ╔╦╗  ╔╦╗ ╔═╗ ╔═╗ ╦╔═  ╔═╗ ╦ ╦\n  ║═╬╗ ║ ║ ╠═╣ ║║║  ║   ║║║ ║╣  ╚═╗ ╠╩╗  ╠═╝ ╚╦╝\n  ╚═╝╚ ╚═╝ ╩ ╩ ╝╚╝  ╩   ═╩╝ ╚═╝ ╚═╝ ╩ ╩  ╩    ╩ ';

const EX=[
 ['SMA cross on NQ',"df = px('NQ')\nr = backtest(df, sig_sma(df, 20, 50), name='NQ sma 20/50')\nprint(r)\nr.plot()"],
 ['Donchian vs buy & hold',"df = px('ES')\nr = backtest(df, sig_donchian(df, 20, 10, 50), name='ES donchian', fill='next_open')\nprint(r)\nr.plot()"],
 ['RSI(2) dip',"df = px('NQ')\nr = backtest(df, sig_rsi_dip(df), name='NQ rsi2 dip')\nprint(r)\nr.plot()"],
 ['Before / after 2019',"df = px('NQ')\nwalk(df, sig_donchian(df))"],
 ['Placebo test',"df = px('NQ')\nplacebo(df, sig_rsi_dip(df), n=200)"],
 ['Parameter sweep',"sweep(px('NQ'), sig_donchian, n=[10,20,40,55], exit_n=[5,10,20], trend=[50,100])"],
 ['Show DZB2.6 code',"code('DZB2.6')"],
 ['Run DZB2.6 (vault rules)',"r = run('DZB2.6')\nprint(r)\nprint(r.by_leg())\nr.plot()"],
 ['DB1 on the chart',"r = run('DB1')\nprint(r)\nr.on_chart()"],
 ['Check DB1 vs vault',"check('DB1')"],
 ['Top vault by Sharpe',"rank('sharpe')"],
 ['Candidates',"saved(status='candidate')"],
 ['help()',"help()"]
];

let py=null, state='idle', queue=[], hist=[], hi=-1, booted=false, selId=null, filt={q:'',st:''};
const g=()=>window.SAVED_BT||[];

/* ---------- bridges used by bt_lib.py ---------- */
window.bbPyData=function(sym){ const rows=(sym==='NQ'||sym==='ES')?(window.FUTD&&FUTD[sym]):B.daily(sym); return rows?JSON.stringify(rows):null; };
window.bbPyUniverse=function(){ const F=window.PRICES_FEED||{}; return JSON.stringify([...new Set(['NQ','ES',...Object.keys(F.prices||{}),...Object.keys(F.extra||{})])].sort()); };
window.bbSavedJson=function(){ return JSON.stringify(g()); };
window.bbPyPlot=function(tr,title,lay,h){
  const out=$('pyOut'); const d=document.createElement('div'); d.className='plot'; d.style.height=(h||360)+'px'; out.appendChild(d);
  const L=JSON.parse(lay||'{}'); const ax=(o)=>Object.assign({gridcolor:'#0e3a1d',zerolinecolor:'#1f6b3a',linecolor:'#1f6b3a',color:'#8dffb0'},o||{});
  const base={paper_bgcolor:'#000',plot_bgcolor:'#010a04',font:{color:'#8dffb0',family:'Consolas,monospace',size:11},margin:{l:56,r:20,t:34,b:30},title:{text:title,font:{color:'#3dff7a',size:13}},legend:{orientation:'h',y:1.08,x:0},xaxis:ax(),yaxis:ax(),hovermode:'x unified',dragmode:'pan'};
  const lay2=Object.assign({},base,L); lay2.xaxis=ax(Object.assign({},L.xaxis)); lay2.yaxis=ax(L.yaxis); if(L.yaxis2) lay2.yaxis2=ax(Object.assign({anchor:'x'},L.yaxis2));
  if(L.yaxis2){ lay2.xaxis=ax(Object.assign({},L.xaxis)); }
  Plotly.newPlot(d,JSON.parse(tr),lay2,{displaylogo:false,scrollZoom:true,responsive:true}); out.scrollTop=out.scrollHeight; };

/* ---------- output ---------- */
function put(txt,cls){ const o=$('pyOut'); const p=document.createElement('pre'); if(cls) p.className=cls; p.textContent=txt; o.appendChild(p); o.scrollTop=o.scrollHeight; }
function sys(t){ put(t,'sys'); }
function setState(s,txt){ state=s; const e=$('pyState'); if(e){ e.textContent=txt||s.toUpperCase(); e.className=s==='ready'?'ok':s==='error'?'bad':s==='busy'?'run':''; } }
function prog(p){ const e=$('pyProg'); if(e) e.firstElementChild.style.width=p+'%'; }

/* ---------- Pyodide boot ---------- */
const LIBFILES=['bt_lib.js','saved-backtests.js'];
function loadScript(src){ return new Promise((res,rej)=>{ if(document.querySelector('script[data-py="'+src+'"]')) return res(); const s=document.createElement('script'); s.src=src; s.dataset.py=src; s.onload=res; s.onerror=()=>rej(new Error('could not load '+src)); document.head.appendChild(s); }); }
const WRAP=`
import sys, ast, traceback, io
import pandas as pd, numpy as np
import matplotlib
matplotlib.use('agg')
import matplotlib.pyplot as plt
plt.style.use('dark_background')
pd.set_option('display.width',150); pd.set_option('display.max_columns',30); pd.set_option('display.max_rows',60); pd.set_option('display.float_format',lambda v:'%.4g'%v if abs(v)<1e-3 else '%.2f'%v)
def clear(): 
    import js; js.bbPyClear()
def _wy_complete(txt):
    import rlcompleter
    c = rlcompleter.Completer(globals())
    out = []
    i = 0
    while i < 300:
        r = c.complete(txt, i)
        if r is None:
            break
        out.append(r)
        i += 1
    return out
def _wy_stmt(src, line):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return [line, line]
    for node in tree.body:
        s = node.lineno
        if getattr(node, 'decorator_list', None):
            s = min([s] + [d.lineno for d in node.decorator_list])
        if s <= line <= node.end_lineno:
            return [s, node.end_lineno]
    return [line, line]
def _wy_figs():
    import io, base64
    out = []
    for n in plt.get_fignums():
        buf = io.BytesIO()
        plt.figure(n).savefig(buf, format='png', dpi=110, bbox_inches='tight')
        out.append(base64.b64encode(buf.getvalue()).decode())
        plt.close(n)
    return out
def _wy_run(src, g):
    try:
        tree = ast.parse(src, mode='exec')
        last = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last = ast.Expression(tree.body.pop().value)
        exec(compile(tree, '<py>', 'exec'), g)
        if last is not None:
            v = eval(compile(last, '<py>', 'eval'), g)
            if v is not None:
                g['_'] = v
                print(repr(v))
    except SystemExit:
        pass
    except BaseException as e:
        tb = e.__traceback__.tb_next if e.__traceback__ else None
        lines = traceback.format_exception(type(e), e, tb)
        sys.stderr.write(''.join(lines[-6:]) if len(lines) > 6 else ''.join(lines))
`;
async function boot(){
  if(booted) return; booted=true; setState('boot','BOOTING'); prog(4);
  try{
    sys('> loading your saved backtests…'); await Promise.all(LIBFILES.map(loadScript)); prog(12);
    sys('> '+g().length+' vault backtests loaded · starting Python (first run downloads ~30 MB, then it is cached)…');
    if(!window.loadPyodide) await loadScript(PYO+'pyodide.js'); prog(25);
    py=await loadPyodide({indexURL:PYO}); prog(55);
    py.setStdout({batched:s=>put(s)}); py.setStderr({batched:s=>put(s,'err')});
    sys('> python '+py.runPython('import sys;sys.version.split()[0]')+' up · loading numpy + pandas + scipy + matplotlib…');
    await py.loadPackage(['numpy','pandas','scipy','matplotlib']); prog(85);
    window.bbPyClear=()=>{ $('pyOut').innerHTML=''; };
    py.FS.writeFile('bt_lib.py',window.BT_LIB);
    py.runPython(WRAP);
    py.runPython('import bt_lib\nfrom bt_lib import *\nimport numpy as np, pandas as pd\nimport matplotlib.pyplot as plt');
    prog(100); setState('ready','READY'); sys('> ready. Type help() for the cheat sheet, or click an example below. Your vault is in saved() / rank() / note().\n'); setTimeout(()=>prog(0),900);
    const q=queue; queue=[]; for(const c of q) await run(c);
  }catch(e){ console.error(e); setState('error','OFFLINE'); put('✗ Python could not start: '+(e&&e.message||e)+'\nThe first launch needs internet to fetch Python from the jsDelivr CDN (your vault list on the right still works). Press RETRY to try again.','err'); booted=false; prog(0); }
}
let chain=Promise.resolve();
function run(src){ chain=chain.then(()=>doRun(src)).catch(()=>{}); return chain; }
async function doRun(src){
  if(!src.trim()) return;
  if(state!=='ready'){ if(state==='boot'){ queue.push(src); sys('(queued until Python is up)'); } return; }
  setState('busy','RUNNING');
  await new Promise(r=>setTimeout(r,15));
  try{ await new Promise(r=>B.needFutd(r)); }catch(e){}
  try{ await py.loadPackagesFromImports(src); }catch(e){ put('could not load a package: '+(e&&e.message||e),'err'); }
  try{ py.globals.set('_src',src); py.runPython('_wy_run(_src, globals())'); }
  catch(e){ put(String(e&&e.message||e),'err'); }
  try{ const figs=py.runPython('_wy_figs()'); const arr=figs.toJs(); figs.destroy(); for(const b of arr){ const im=document.createElement('img'); im.src='data:image/png;base64,'+b; im.style.cssText='max-width:100%;display:block;margin:6px 0;border:1px solid #1a1206'; $('pyOut').appendChild(im); } if(arr.length) $('pyOut').scrollTop=$('pyOut').scrollHeight; }catch(e){}
  setState('ready','READY');
}
let mon=null, monaco=null;
const getCode=()=>mon?mon.getValue():$('pyIn').value;
const setCode=v=>{ if(mon){ mon.setValue(v); mon.setPosition(mon.getModel().getFullModelRange().getEndPosition()); mon.focus(); } else { const t=$('pyIn'); t.value=v; grow(); t.focus(); } };
const focusIn=()=>{ if(mon) mon.focus(); else $('pyIn').focus(); };
function submit(code){
  const t=$('pyIn'); const src=(typeof code==='string')?code:getCode(); if(!src.trim()){ return; }
  const o=$('pyOut'); const p=document.createElement('pre'); p.className='in'; p.dataset.src=src; p.title='Click to load this code back into the input box'; p.innerHTML=src.split('\n').map((l,i)=>'<b>'+(i?'…':'>>>')+'</b>'+esc(l)).join('\n')+'<span class="del" title="Delete this entry and its output">✕</span>'; o.appendChild(p);
  hist.push(src); hi=-1; if(!mon){ t.value=''; grow(); } run(src);
}
function grow(){ const t=$('pyIn'); t.style.height='auto'; t.style.height=Math.min(180,t.scrollHeight)+'px'; }
function runExample(code){ setCode(code); submit(code); }

/* ---------- vault library ---------- */
const sk=s=>/partly/i.test(s)?'partly':String(s||'').toLowerCase().split(/\s/)[0];
const f2=v=>v==null?'–':Number(v).toFixed(2);
function listHtml(){ const q=filt.q.toLowerCase(); return g().filter(r=>(!filt.st||sk(r.status)===filt.st)&&(!q||(r.id+' '+r.name+' '+r.inst+' '+r.style+' '+r.summary).toLowerCase().includes(q))).map(r=>`<div class="pyr${r.id===selId?' sel':''}" data-id="${esc(r.id)}"><span class="id">${esc(r.id)}</span><span>${esc(r.name)}<span class="bdg ${sk(r.status)}">${esc(r.status)}</span>${r.run?'<span class="bdg" style="background:#33a1ff">▶ run</span>':''}<small>${esc(r.inst)} · ${esc(r.style)}</small></span><span class="m">PF ${f2(r.pf)}<small>Sh ${f2(r.sharpe)} · ${r.trades==null?'–':r.trades+'t'}</small></span></div>`).join('')||'<div class="empty" style="padding:12px;color:#a8690f">Nothing matches.</div>'; }
function renderList(){ const l=$('pyList'); if(!l) return; l.innerHTML=listHtml(); l.querySelectorAll('.pyr').forEach(el=>el.onclick=()=>pick(el.dataset.id)); }
function pick(id){ selId=id; renderList(); const r=g().find(x=>x.id===id); if(!r) return;
  $('pyCard').innerHTML=`<h3>${esc(r.id)} · ${esc(r.name)} <span class="bdg ${sk(r.status)}">${esc(r.status)}</span></h3><div class="gy">${esc(r.inst)} · ${esc(r.style)}${r.period?' · '+esc(r.period):''}</div><div class="kv" style="margin:6px 0"><div><small>Profit factor</small><b>${f2(r.pf)}</b></div><div><small>Sharpe</small><b>${f2(r.sharpe)}</b></div><div><small>Trades</small><b>${r.trades==null?'–':r.trades}</b></div><div><small>Max DD</small><b>${r.maxdd==null?'–':(Math.abs(r.maxdd)>100?'$'+Math.round(r.maxdd).toLocaleString():r.maxdd+'%')}</b></div></div><div>${esc(r.summary||'')}</div><div class="gy" style="margin-top:4px">Vault note: ${esc(r.note)}</div><div class="acts"><button class="primary" id="pyCardRun">Show Python code</button><button id="pyCardNote">Summary card</button><button id="pyCardCmp">Compare with similar</button>${r.run?`<button id="pyCardGo" class="primary">▶ Run it</button><button id="pyCardChart">Show on chart</button>`:''}</div>`;
  $('pyCardRun').onclick=()=>runExample("code('"+r.id+"')"); $('pyCardNote').onclick=()=>runExample("note('"+r.id+"')"); if(r.run){ $('pyCardGo').onclick=()=>runExample("r = run('"+r.id+"')\nprint(r)\nprint(r.by_leg())\nr.plot()"); $('pyCardChart').onclick=()=>{ runExample("r = run('"+r.id+"')\nprint(r)\nr.on_chart()"); }; }
  $('pyCardCmp').onclick=()=>runExample("saved(style='"+r.style.split('/')[0]+"')");
  drawMap(); }
const SC={baseline:'#33a1ff',candidate:'#3dff7a',partly:'#ffd60a',rejected:'#ff3b30',superseded:'#8a8a8a',invalid:'#8a8a8a'};
function drawMap(){ const d=$('pyMap'); if(!d||!window.Plotly) return; const rows=g().filter(r=>r.pf!=null&&r.sharpe!=null);
  const tr=Object.keys(SC).map(k=>{ const rr=rows.filter(r=>sk(r.status)===k); if(!rr.length) return null; return {type:'scatter',mode:'markers',name:k,x:rr.map(r=>r.sharpe),y:rr.map(r=>r.pf),text:rr.map(r=>r.id+' · '+r.name+'<br>'+(r.trades==null?'':r.trades+' trades')),hovertemplate:'%{text}<br>Sharpe %{x:.2f} · PF %{y:.2f}<extra></extra>',customdata:rr.map(r=>r.id),marker:{size:rr.map(r=>r.id===selId?16:Math.max(8,Math.min(18,Math.sqrt((r.trades||40))/1.8))),color:SC[k],line:{color:rr.map(r=>r.id===selId?'#fff':'#000'),width:1.5},opacity:.9}}; }).filter(Boolean);
  Plotly.react(d,tr,{paper_bgcolor:'#050505',plot_bgcolor:'#050505',font:{color:'#e6e6e6',size:10,family:'Consolas,monospace'},margin:{l:42,r:10,t:8,b:36},xaxis:{title:'Sharpe',gridcolor:'#1a1206',zeroline:false},yaxis:{title:'Profit factor',gridcolor:'#1a1206',zeroline:false},legend:{orientation:'h',y:-0.22},dragmode:'pan',hovermode:'closest'},{displaylogo:false,scrollZoom:true,responsive:true});
  if(!d._bound){ d._bound=true; d.on('plotly_click',ev=>{ const id=ev&&ev.points&&ev.points[0]&&ev.points[0].customdata; if(id) pick(id); }); } }

/* ---------- page ---------- */
const stBtns=['baseline','candidate','partly','rejected','superseded'];
const pg=B.addPage('py','PY · Python terminal','A real Python session in your browser (numpy, pandas, scipy, matplotlib), wired to your price data and your saved Obsidian backtests.',
`<div class="pyw"><div class="pyt"><div class="pyt-h"><span class="dots"><i></i><i></i><i></i></span><span>quant@desk — python</span><span class="sp"></span><span id="pyState">IDLE</span><button id="pyRun" title="Ctrl+Enter" hidden>▶ RUN</button><button id="pyClr" title="Ctrl+L">CLEAR</button><button id="pyRetry">RETRY</button></div><div id="pyProg"><i></i></div><div id="pyOut"></div><div class="pychips" id="pyChips"></div><div class="pysave" id="pySave"><span class="lbl">SCRIPT</span><input id="pyName" placeholder="name, e.g. black_scholes" spellcheck="false" autocomplete="off"><button id="pySaveBtn" title="Save (Ctrl+S)">💾 SAVE</button><select id="pySel" title="Open a saved script"></select><button id="pyDel" title="Delete the selected saved script">DELETE</button><button id="pyNew" title="Start a blank script">NEW</button><button id="pyExp" title="Download this code as a .py file">EXPORT .py</button><button id="pyImp" title="Load a .py file from your computer">IMPORT .py</button><span id="pySaveMsg"></span><input type="file" id="pyFile" accept=".py,.txt,text/plain" style="display:none"></div><div class="pyi"><b>&gt;&gt;&gt;</b><textarea id="pyIn" rows="1" spellcheck="false" autocomplete="off" placeholder="df = px('NQ')   ·   Enter runs · Shift+Enter new line · ↑↓ history"></textarea><div id="pyEd" class="pyed" hidden></div></div><div class="pyhint" id="pyHint" hidden><b>Ctrl+Enter</b> run all (or selection) · <b>Shift+Enter</b> run current statement &amp; move down · <b>Enter</b> new line · <b>Ctrl+/</b> comment · <b>Ctrl+F</b> find · <b>Ctrl+S</b> save script · <b>Ctrl+Space</b> suggestions · drag the bottom edge to resize</div></div>
<div class="pyl"><div class="box"><h2>Vault · saved backtests <span id="pyCnt" style="float:right"></span></h2><div class="pyfil"><input id="pyQ" placeholder="search id, name, style…">${stBtns.map(s=>`<button class="st" data-s="${s}">${s}</button>`).join('')}</div><div id="pyList"></div></div><div class="box"><h2>Selected</h2><div id="pyCard"><span class="gy">Click a backtest to see its card.</span></div></div><div class="box"><h2>Strategy map · profit factor vs Sharpe</h2><div id="pyMap" style="height:300px"></div></div><div class="note">Numbers are the ones recorded in your vault index. Strategy functions inside PY are generic daily templates, not the exact rules in your notes, so a result here will not match a vault result unless the rules and data are identical.</div></div></div>`);
$('pyChips').innerHTML=EX.map((e,i)=>`<button data-i="${i}">${esc(e[0])}</button>`).join('');
$('pyChips').querySelectorAll('button').forEach(b=>b.onclick=()=>runExample(EX[+b.dataset.i][1]));
$('pyClr').onclick=()=>{ $('pyOut').innerHTML=''; };
$('pyRetry').onclick=()=>{ if(state!=='ready'){ booted=false; boot(); } };
$('pyQ').oninput=e=>{ filt.q=e.target.value; renderList(); };
pg.querySelectorAll('.pyfil .st').forEach(b=>b.onclick=()=>{ filt.st=filt.st===b.dataset.s?'':b.dataset.s; pg.querySelectorAll('.pyfil .st').forEach(x=>x.classList.toggle('on',x.dataset.s===filt.st)); renderList(); });
const inp=$('pyIn');
inp.addEventListener('input',grow);
inp.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey){ const v=inp.value, lines=v.split('\n'), last=lines[lines.length-1];
    if(v.includes('\n')||/:\s*$/.test(last)){ if(/:\s*$/.test(last)||(/^\s+\S/.test(last))){ e.preventDefault(); const ind=(last.match(/^\s*/)[0])+(/:\s*$/.test(last)?'    ':''); inp.setRangeText('\n'+ind,inp.selectionStart,inp.selectionEnd,'end'); grow(); return; } }
    e.preventDefault(); submit(); return; }
  if(e.key==='Tab'){ e.preventDefault(); inp.setRangeText('    ',inp.selectionStart,inp.selectionEnd,'end'); return; }
  if(e.key==='ArrowUp'&&!inp.value.slice(0,inp.selectionStart).includes('\n')&&hist.length){ e.preventDefault(); hi=hi<0?hist.length-1:Math.max(0,hi-1); inp.value=hist[hi]; grow(); return; }
  if(e.key==='ArrowDown'&&hi>=0&&!inp.value.slice(inp.selectionEnd).includes('\n')){ e.preventDefault(); hi++; if(hi>=hist.length){ hi=-1; inp.value=''; } else inp.value=hist[hi]; grow(); return; }
  if(e.key==='l'&&e.ctrlKey){ e.preventDefault(); $('pyOut').innerHTML=''; }
});

/* ---------- VS Code style editor (Monaco, loaded from jsDelivr; falls back to the plain box if offline) ---------- */
const MONB='https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/', MONO=MONB+'vs';
function monSel(){ const sl=mon.getSelection(); return (sl&&!sl.isEmpty())?mon.getModel().getValueInRange(sl):''; }
function runBuffer(){ const sel=monSel(); submit(sel||mon.getValue()); }
function runStmt(){
  const sel=monSel(); if(sel){ submit(sel); return; }
  const m=mon.getModel(), pos=mon.getPosition(); let a=pos.lineNumber, b=pos.lineNumber;
  if(state==='ready'&&py){ try{ const f=py.globals.get('_wy_stmt'); const r=f(m.getValue(),pos.lineNumber); const ab=r.toJs(); r.destroy(); f.destroy(); a=ab[0]; b=ab[1]; }catch(e){} }
  const code=m.getValueInRange(new monaco.Range(a,1,b,m.getLineMaxColumn(b)));
  if(code.trim()) submit(code);
  if(b>=m.getLineCount()){ mon.executeEdits('py-run',[{range:new monaco.Range(b,m.getLineMaxColumn(b),b,m.getLineMaxColumn(b)),text:'\n'}]); }
  const nx=Math.min(b+1,m.getLineCount()); mon.setPosition({lineNumber:nx,column:1}); mon.revealLine(nx); mon.focus();
}
async function initEditor(){
  if(mon||window.__pyMonTried) return; window.__pyMonTried=true;
  try{
    if(!window.loadPyodide) await loadScript(PYO+'pyodide.js');   /* UMD scripts first, so the AMD loader cannot capture them */
    await loadScript(MONO+'/loader.js');
    window.require.config({paths:{vs:MONO}});
    window.MonacoEnvironment={getWorkerUrl:()=>'data:text/javascript;charset=utf-8,'+encodeURIComponent("self.MonacoEnvironment={baseUrl:'"+MONB+"'};importScripts('"+MONO+"/base/worker/workerMain.js');")};
    monaco=await new Promise((res,rej)=>window.require(['vs/editor/editor.main'],()=>res(window.monaco),rej));
    monaco.editor.defineTheme('quantdesk',{base:'vs-dark',inherit:true,
      rules:[{token:'comment',foreground:'3b8f57',fontStyle:'italic'},{token:'keyword',foreground:'ff9f1a'},{token:'string',foreground:'ffd400'},{token:'number',foreground:'33a1ff'},{token:'identifier',foreground:'e6e6e6'},{token:'type.identifier',foreground:'3dff7a'},{token:'delimiter',foreground:'9aa0a6'},{token:'operator',foreground:'9aa0a6'}],
      colors:{'editor.background':'#000a03','editor.foreground':'#e6e6e6','editor.lineHighlightBackground':'#0b1a10','editorLineNumber.foreground':'#3b6b4a','editorLineNumber.activeForeground':'#ff9f1a','editorCursor.foreground':'#3dff7a','editor.selectionBackground':'#1f6b3a99','editorIndentGuide.background1':'#12301c','editorIndentGuide.activeBackground1':'#1f6b3a','editorSuggestWidget.background':'#050f08','editorSuggestWidget.border':'#1f6b3a','editorSuggestWidget.selectedBackground':'#0b3d1d','editorWidget.background':'#050f08'}});
    mon=monaco.editor.create($('pyEd'),{value:'',language:'python',theme:'quantdesk',fontFamily:'"Cascadia Mono",Consolas,"Courier New",monospace',fontSize:13,lineHeight:19,minimap:{enabled:false},lineNumbers:'on',lineNumbersMinChars:3,glyphMargin:false,folding:true,scrollBeyondLastLine:false,automaticLayout:true,tabSize:4,insertSpaces:true,detectIndentation:false,autoIndent:'full',autoClosingBrackets:'always',autoClosingQuotes:'always',autoSurround:'languageDefined',formatOnPaste:false,bracketPairColorization:{enabled:true},guides:{indentation:true,bracketPairs:true},renderLineHighlight:'all',smoothScrolling:true,cursorBlinking:'smooth',fixedOverflowWidgets:true,quickSuggestions:{other:true,comments:false,strings:false},suggestOnTriggerCharacters:true,wordBasedSuggestions:'currentDocument',padding:{top:4,bottom:4},overviewRulerLanes:0,hideCursorInOverviewRuler:true,scrollbar:{verticalScrollbarSize:8,horizontalScrollbarSize:8}});
    mon.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.Enter,()=>runBuffer());
    mon.addCommand(monaco.KeyMod.Shift|monaco.KeyCode.Enter,()=>runStmt());
    mon.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyL,()=>{ $('pyOut').innerHTML=''; });
    mon.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,()=>saveScript());
    mon.onDidChangeModelContent(()=>draftSoon());
    monaco.languages.registerCompletionItemProvider('python',{triggerCharacters:['.'],provideCompletionItems:(model,pos)=>{
      if(state!=='ready'||!py) return {suggestions:[]};
      const line=model.getValueInRange({startLineNumber:pos.lineNumber,startColumn:1,endLineNumber:pos.lineNumber,endColumn:pos.column});
      const mt=line.match(/[A-Za-z_][\w.]*$/); if(!mt) return {suggestions:[]};
      const w=model.getWordUntilPosition(pos); const range={startLineNumber:pos.lineNumber,endLineNumber:pos.lineNumber,startColumn:w.startColumn,endColumn:w.endColumn};
      let res=[]; try{ const f=py.globals.get('_wy_complete'); const r=f(mt[0]); res=r.toJs(); r.destroy(); f.destroy(); }catch(e){}
      const seen=new Set(), out=[];
      for(const full of res){ const isFn=/\($/.test(full); const label=full.replace(/[(\s.]+$/,'').split('.').pop(); if(!label||seen.has(label)) continue; seen.add(label); out.push({label,kind:isFn?monaco.languages.CompletionItemKind.Function:monaco.languages.CompletionItemKind.Variable,insertText:label,range}); }
      return {suggestions:out}; }});
    $('pyIn').hidden=true; $('pyEd').hidden=false; $('pyHint').hidden=false; $('pyRun').hidden=false;
    $('pyEd').parentNode.classList.add('mon'); $('pyRun').onclick=()=>runBuffer();
    try{ delete window.define.amd; }catch(e){}   /* stop later UMD scripts registering as AMD modules */
    mon.focus();
  }catch(e){ console.error('PY editor',e); mon=null; sys('(VS Code style editor could not load — using the plain input box. Needs internet once; RETRY or reopen the tab to try again.)'); window.__pyMonTried=false; }
}
$('pyOut').addEventListener('click',e=>{ const dl=e.target.closest&&e.target.closest('.del'); if(dl){ const b=dl.closest('pre.in'); if(b){ let n=b.nextSibling; while(n&&!(n.classList&&n.classList.contains('in'))){ const nx=n.nextSibling; n.remove(); n=nx; } b.remove(); } return; } if(String(getSelection())) return; const b=e.target.closest&&e.target.closest('pre.in'); if(b&&b.dataset.src!=null){ setCode(b.dataset.src); return; } focusIn(); });

/* ---------- save / open scripts (kept in the app's own storage; EXPORT/IMPORT use .py files) ---------- */
const SK='qd_py_scripts', DK='qd_py_draft';
const lsGet=(k,d)=>{ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } };
const lsSet=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); return true; }catch(e){ return false; } };
const scripts=()=>{ const s=lsGet(SK,{}); return (s&&typeof s==='object')?s:{}; };
function flash(t){ const e=$('pySaveMsg'); if(!e) return; e.textContent=t; clearTimeout(flash.t); flash.t=setTimeout(()=>{ e.textContent=''; },4000); }
function fillSel(pick){ const s=$('pySel'); const names=Object.keys(scripts()).sort((a,b)=>a.localeCompare(b)); s.innerHTML='<option value="">saved scripts ('+names.length+')</option>'+names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join(''); s.value=pick&&names.includes(pick)?pick:''; }
function saveScript(){
  const name=$('pyName').value.trim().replace(/\.py$/i,''); const code=getCode();
  if(!code.trim()){ flash('nothing to save'); return; }
  if(!name){ $('pyName').focus(); flash('type a name first'); return; }
  const sc=scripts(); const over=Object.prototype.hasOwnProperty.call(sc,name);
  if(over&&!confirm('Overwrite saved script "'+name+'"?')) return;
  sc[name]=code;
  if(lsSet(SK,sc)){ fillSel(name); flash((over?'updated ':'saved ')+name); } else flash('could not save (storage blocked)');
}
function openScript(name){ const sc=scripts(); if(!name||!(name in sc)) return; $('pyName').value=name; setCode(sc[name]); flash('opened '+name); }
function deleteScript(){ const name=$('pySel').value||$('pyName').value.trim(); const sc=scripts(); if(!name||!(name in sc)){ flash('pick a saved script to delete'); return; } if(!confirm('Delete saved script "'+name+'"? This cannot be undone.')) return; delete sc[name]; lsSet(SK,sc); fillSel(); flash('deleted '+name); }
function exportScript(){ const code=getCode(); if(!code.trim()){ flash('nothing to export'); return; } const name=($('pyName').value.trim().replace(/\.py$/i,'')||'script')+'.py';
  try{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([code],{type:'text/plain'})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500); flash('exported '+name+' (check Downloads)'); }catch(e){ flash('export failed'); }
  try{ navigator.clipboard&&navigator.clipboard.writeText(code); }catch(e){} }
let draftT=null; const draftSoon=()=>{ clearTimeout(draftT); draftT=setTimeout(()=>{ lsSet(DK,getCode()); },600); };
function restoreDraft(){ const d=lsGet(DK,''); if(d&&typeof d==='string'&&!getCode().trim()){ if(mon){ mon.setValue(d); } else { $('pyIn').value=d; grow(); } } }
$('pySaveBtn').onclick=saveScript; $('pyDel').onclick=deleteScript; $('pyExp').onclick=exportScript;
$('pyNew').onclick=()=>{ if(getCode().trim()&&!confirm('Clear the editor? (unsaved code will be lost)')) return; $('pyName').value=''; $('pySel').value=''; setCode(''); lsSet(DK,''); };
$('pySel').onchange=e=>openScript(e.target.value);
$('pyImp').onclick=()=>$('pyFile').click();
$('pyFile').onchange=e=>{ const f=e.target.files&&e.target.files[0]; if(!f) return; const r=new FileReader(); r.onload=()=>{ $('pyName').value=f.name.replace(/\.(py|txt)$/i,''); setCode(String(r.result)); flash('imported '+f.name+' — press SAVE to keep it in the app'); }; r.readAsText(f); e.target.value=''; };
$('pyName').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); saveScript(); } });
$('pyIn').addEventListener('input',draftSoon);
$('pyIn').addEventListener('keydown',e=>{ if(e.key==='s'&&e.ctrlKey){ e.preventDefault(); saveScript(); } });
fillSel();

/* hooks into the terminal */
B.TABMAP.PY='py'; B.TABMAP.PYTHON='py'; B.TABMAP.TERM='py'; B.SUG.push(['PY','python terminal']);
if(!B.SFK.includes('py')) B.SFK.push('py'); B.KEYN.py='⇧F8';
const tab=B.addTab('py','PY · Python','[data-tab="journal"]','');
const kb=document.createElement('span'); kb.className='fk'; kb.textContent='⇧F8'; tab.appendChild(kb);
let first=true;
B.PAGE_RENDER.py=()=>{
  if(first){ first=false; const o=$('pyOut'); const p=document.createElement('pre'); p.className='banner'; p.textContent=BANNER; o.appendChild(p); put('backtesting desk · numpy + pandas + scipy + matplotlib · your data, your vault\n','dim'); loadScript('saved-backtests.js').then(()=>{ $('pyCnt').textContent=g().length; renderList(); drawMap(); }).catch(()=>{ renderList(); }); boot(); initEditor().then(restoreDraft,restoreDraft); }
  else { drawMap(); }
  setTimeout(()=>{ focusIn(); },50);
};
})();
