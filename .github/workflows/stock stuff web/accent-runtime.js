/* accent-runtime.js: makes the whole app follow the theme accent colour.
   The app was built with Bloomberg-orange hex codes written into charts, inline styles and injected HTML.
   This file (loaded first) works out the palette for the accent chosen in THEME, sets the CSS variables, and rewrites
   the old orange palette to the chosen one wherever colours are handed to Plotly, the DOM or a canvas.
   Static CSS files already use var(--accent) etc. directly. Changing the accent in THEME reloads the page so charts redraw. */
(function(){
'use strict';
const AMBER={accent:'#ff9f1a',dim:'#a8690f',line:'#2a1c06',line2:'#4a3410',flip:'#ffd400',accent2:'#ffb84d'};
const NAMED={
  amber:AMBER,
  green:{accent:'#00d68f',dim:'#0a7a55',line:'#1a1a1a',line2:'#0a7a55',flip:'#7dffd0'},
  blue:{accent:'#33a1ff',dim:'#1d5f99',line:'#1a1a1a',line2:'#1d5f99',flip:'#9dd2ff'},
  purple:{accent:'#b388ff',dim:'#6a4fa0',line:'#1a1a1a',line2:'#6a4fa0',flip:'#dcc8ff'},
  white:{accent:'#e6e6e6',dim:'#8a8a8a',line:'#1a1a1a',line2:'#8a8a8a',flip:'#ffffff'}};
const h2=n=>('0'+Math.max(0,Math.min(255,Math.round(n))).toString(16)).slice(-2);
const rgb=h=>{ h=String(h).replace('#',''); if(h.length===3) h=h.replace(/./g,'$&$&'); return [0,2,4].map(i=>parseInt(h.substr(i,2),16)||0); };
const mix=(a,b,t)=>{ const A=rgb(a),B=rgb(b); return '#'+A.map((v,i)=>h2(v+(B[i]-v)*t)).join(''); };   /* t = how much of b */
function readLS(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }
function derive(hex){ if(!/^#[0-9a-f]{6}$/i.test(hex||'')) hex=AMBER.accent; hex=hex.toLowerCase();
  return {accent:hex,dim:mix(hex,'#000000',.34),line:'#1a1a1a',line2:mix(hex,'#000000',.71),flip:mix(hex,'#ffffff',.5),accent2:mix(hex,'#ffffff',.25)}; }
function palette(){ const name=readLS('d2.accent','amber'); let p=name==='custom'?derive(readLS('d2.accentHex',AMBER.accent)):(NAMED[name]||AMBER);
  p=Object.assign({},p); if(!p.accent2) p.accent2=mix(p.accent,'#ffffff',.25);
  p.tint=mix(p.accent,'#000000',.89);   /* very dark wash of the accent: grid lines, table stripes */
  p.mute=mix(p.accent,'#000000',.45);   /* muted text */
  return p; }
const P=palette();
function applyVars(){ const p=palette(), s=document.documentElement.style;
  s.setProperty('--accent',p.accent); s.setProperty('--muted',p.accent); s.setProperty('--dim',p.dim); s.setProperty('--line',p.line); s.setProperty('--line2',p.line2);
  s.setProperty('--flip',p.flip); s.setProperty('--accent2',p.accent2); s.setProperty('--tint',p.tint); s.setProperty('--mute',p.mute); }
window.D2ACC={palette,applyVars,derive,NAMED};
if(document.documentElement) applyVars();

/* old palette -> role */
const ROLE={'#ff9f1a':'accent','#a8690f':'dim','#4a3410':'line2','#2a1c06':'line','#ffd400':'flip','#ffb84d':'accent2','#8a6a2a':'mute',
  '#1d1405':'tint','#140d02':'tint','#1a1204':'tint','#1a1206':'tint','#2a1c04':'tint','#1a1000':'tint','#14100a':'tint','#2a1a04':'tint','#120c02':'tint','#2a1c05':'tint','#2a1d08':'tint'};
const isAmber=P.accent===AMBER.accent&&P.dim===AMBER.dim&&P.flip===AMBER.flip&&P.line2===AMBER.line2&&P.line===AMBER.line;
if(isAmber) return;   /* default look: nothing to rewrite */

const RE=/#[0-9a-fA-F]{6}\b|rgba\(\s*255\s*,\s*159\s*,\s*26\s*,\s*([\d.]+)\s*\)/g;
function mapStr(s){ if(typeof s!=='string'||(s.indexOf('#')<0&&s.indexOf('rgba(')<0)) return s;
  return s.replace(RE,(m,a)=>{ if(a!==undefined){ const c=rgb(P.accent); return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; } const r=ROLE[m.toLowerCase()]; return r?P[r]:m; }); }
const isPlain=o=>o&&typeof o==='object'&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
function deep(x,d){ if(typeof x==='string') return mapStr(x); if(!x||typeof x!=='object'||d>14) return x;
  if(Array.isArray(x)){ if(!x.length||typeof x[0]==='number') return x; if(typeof x[0]==='string'&&x.length>500&&x[0].charAt(0)!=='#'&&x[0].indexOf('rgba')!==0) return x;
    let out=null; for(let i=0;i<x.length;i++){ const v=deep(x[i],d+1); if(v!==x[i]){ if(!out) out=x.slice(); out[i]=v; } } return out||x; }
  if(!isPlain(x)) return x;
  let out=null; for(const k in x){ if(!Object.prototype.hasOwnProperty.call(x,k)) continue; const v=deep(x[k],d+1); if(v!==x[k]){ if(!out) out=Object.assign({},x); out[k]=v; } } return out||x; }

/* Plotly (every chart) */
function patchPlotly(){ const Pl=window.Plotly; if(!Pl||Pl.__accent) return; Pl.__accent=true;
  ['newPlot','react','plot','relayout','restyle','update','addTraces','extendTraces','prependTraces'].forEach(fn=>{ const f=Pl[fn]; if(typeof f!=='function') return;
    Pl[fn]=function(){ const a=Array.prototype.slice.call(arguments); for(let i=1;i<a.length;i++) a[i]=deep(a[i],0); return f.apply(this,a); }; }); }
patchPlotly(); document.addEventListener('DOMContentLoaded',patchPlotly); window.addEventListener('load',patchPlotly);

/* DOM: injected HTML, inline styles, SVG attributes, <style> text */
function wrapSetter(proto,prop,filter){ const d=Object.getOwnPropertyDescriptor(proto,prop); if(!d||!d.set) return;
  Object.defineProperty(proto,prop,{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){ d.set.call(this,filter?filter.call(this,v):mapStr(v)); }}); }
wrapSetter(Element.prototype,'innerHTML'); wrapSetter(Element.prototype,'outerHTML');
wrapSetter(Node.prototype,'textContent',function(v){ return this.nodeName==='STYLE'?mapStr(v):v; });
const iah=Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML=function(pos,h){ return iah.call(this,pos,mapStr(h)); };
const sa=Element.prototype.setAttribute; Element.prototype.setAttribute=function(n,v){ return sa.call(this,n,/^(style|fill|stroke|stop-color|flood-color|color|bgcolor)$/i.test(n)?mapStr(v):v); };
if(window.CSSStyleDeclaration){ const sp=CSSStyleDeclaration.prototype.setProperty; CSSStyleDeclaration.prototype.setProperty=function(n,v,p){ return sp.call(this,n,mapStr(v),p); };
  wrapSetter(CSSStyleDeclaration.prototype,'cssText');
  ['color','background','backgroundColor','borderColor','border','borderTop','borderRight','borderBottom','borderLeft','outline','outlineColor','boxShadow','fill','stroke','textShadow','caretColor','accentColor'].forEach(p=>wrapSetter(CSSStyleDeclaration.prototype,p)); }
/* canvas */
if(window.CanvasRenderingContext2D){ const C=CanvasRenderingContext2D.prototype; wrapSetter(C,'fillStyle',function(v){ return typeof v==='string'?mapStr(v):v; }); wrapSetter(C,'strokeStyle',function(v){ return typeof v==='string'?mapStr(v):v; });
  wrapSetter(C,'shadowColor'); const acs=CanvasGradient.prototype.addColorStop; CanvasGradient.prototype.addColorStop=function(o,c){ return acs.call(this,o,mapStr(c)); }; }
})();
