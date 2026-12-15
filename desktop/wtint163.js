/* ===== Rudolf OS 1.6.3 Part 36: windows coloured by the theme =====
   The owner: "color theme selection in display properties should be able to change the color of the window's base-layer as
   well ... a checkbox should be enabled for that part of the desktop's windows to have theme-based colors instead of the
   defaults. Light-mode colors would be more pastel versions of the selected colors, where dark-mode colors would be fittingly
   dark similar to how the blue default window background currently is."

   Display Properties › Colours and theme › "Colour the windows with the accent colour" (S.wtint, off by default: nothing
   changes for anyone who does not choose it). One function, themeTint(accent, dark), works the colours out from the accent
   colour in OKLCH, and the same numbers are in iso/sys/ui/wtint.h for Native:
   - light theme: a pastel of the accent. The base layer the accent mixed far towards white (lightness 0.97, the accent's
     hue, chroma 0.02 to 0.03); the body and the panels a step deeper; the borders and the other windows' title bars a step
     deeper again. The writing stays the light theme's (#111827).
   - dark theme: dark, like the navy it replaces. Lightness 0.208 (today's #0f172a is 0.208), the accent's hue, chroma
     0.03 to 0.05 (as the navy's), the body a step deeper and the panels and borders a step lighter, as today's
     #111827/#1e293b/#334155. The writing stays the dark theme's (#e2e8f0).
   - Readable always: every colour is checked against the writing drawn on it (7:1 for the base layer and a window's body,
     4.5:1 for a panel, a border and an inactive title bar) and moved in lightness until it passes.
   A grey or near-black accent gives a neutral tint; a very light or very dark one is handled the same way. The default
   accent (#2563eb) in the dark theme gives about today's navy, so switching it on with the default looks almost the same.
   Tinted: every window's frame and body, the dialogs (.rmbox) and the inactive title bar. Not tinted: what a person writes
   or looks at (a document's page, a spreadsheet's cells, Notepad's text area, a picture, a website in Oracle), the Start
   menu, the taskbar and the flyouts. High contrast always wins: with it on, the tint is off. */
Object.assign(DEFS.disp,{wtint:false});
if(!DKEYS.includes('wtint'))DKEYS.push('wtint');
if(S.wtint===undefined)S.wtint=DEFS.disp.wtint;
if(SC&&SC.wtint===undefined)SC.wtint=cln(S.wtint);

/* ---------- sRGB, linear RGB and OKLCH (Björn Ottosson's OKLab, the same numbers in iso/sys/ui/wtint.h) ---------- */
function wtLin(v){v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)}
function wtUnlin(v){return Math.max(0,Math.min(255,Math.round((v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055)*255)))}
function wtOklch(hex){const c=icHex2rgb(hex)||[37,99,235],r=wtLin(c[0]),g=wtLin(c[1]),b=wtLin(c[2]);
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 const L=.2104542553*l+.793617785*m-.0040720468*s,A=1.9779984951*l-2.428592205*m+.4505937099*s,B=.0259040371*l+.7827717662*m-.808675766*s;
 return {L:L,C:Math.hypot(A,B),H:(Math.atan2(B,A)*180/Math.PI+360)%360}}
/* an OKLCH colour as sRGB: the chroma comes down until every channel is in range (a hard accent keeps its lightness) */
function wtRgb(L,C,H){for(let k=0;k<48;k++){const a=C*Math.cos(H*Math.PI/180),b=C*Math.sin(H*Math.PI/180);
  const l=Math.pow(L+.3963377774*a+.2158037573*b,3),m=Math.pow(L-.1055613458*a-.0638541728*b,3),s=Math.pow(L-.0894841775*a-1.291485548*b,3);
  const r=4.0767416621*l-3.3077115913*m+.2309699292*s,g=-1.2684380046*l+2.6097574011*m-.3413193965*s,bb=-.0041960863*l-.7034186147*m+1.707614701*s;
  if(r>=-.002&&r<=1.002&&g>=-.002&&g<=1.002&&bb>=-.002&&bb<=1.002)return [wtUnlin(r),wtUnlin(g),wtUnlin(bb)];
  C*=.9}
 return [wtUnlin(L),wtUnlin(L),wtUnlin(L)]}
function wtHex(rgb){return '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')}
/* WCAG 2 relative luminance and contrast ratio, on what is drawn (0..255) */
function wtLum(rgb){const L=rgb.map(v=>wtLin(v));return .2126*L[0]+.7152*L[1]+.0722*L[2]}
function wtContrast(a,b){const x=wtLum(a),y=wtLum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
/* the layers: base (a window's frame), body, panel (a panel or the inactive title bar), border; the lightness of each in
   the two themes, and how much chroma it keeps of the accent's (the accent's own chroma, capped) */
const WT_STEPS={
 light:{base:.97,body:.95,panel:.92,border:.86,tb:.92,cap:[.03,.025,.02,.02,.02],need:[7,7,4.5,4.5,4.5],ink:['#111827','#111827','#4b5563','#4b5563','#4b5563'],tbfg:'#4b5563',down:false},
 dark:{base:.208,body:.21,panel:.28,border:.37,tb:.28,cap:[.04,.035,.035,.03,.035],need:[7,7,4.5,4.5,4.5],ink:['#e2e8f0','#e2e8f0','#cbd5e1','#cbd5e1','#cbd5e1'],tbfg:'#cbd5e1',down:true}};
/* themeTint(accent, dark): {accent, base, body, panel, border, tb, fg, dark, L:{...}, hue, chroma} as hex strings */
function themeTint(accent,dark){
 const o=wtOklch(accent),st=WT_STEPS[dark?'dark':'light'],out={accent:accent,dark:!!dark,fg:st.ink[0],tbfg:st.tbfg,hue:o.H,chroma:o.C,L:{}};
 const mk=(L,cap,need,idx,name)=>{let l=L,c=Math.min(o.C,cap);
  const fg=icHex2rgb(st.ink[idx]);
  for(let k=0;k<60;k++){const rgb=wtRgb(l,c,o.H);if(wtContrast(rgb,fg)>=need){out.L[name]=l;return {hex:wtHex(rgb),rgb:rgb}}
   l+=st.down?-.004:.004;if(l<.04||l>.995)break}
  const rgb=wtRgb(l,c,o.H);out.L[name]=l;return {hex:wtHex(rgb),rgb:rgb}};
 const base=mk(st.base,st.cap[0],st.need[0],0,'base'),body=mk(st.body,st.cap[1],st.need[1],1,'body'),panel=mk(st.panel,st.cap[2],st.need[2],2,'panel'),
  border=mk(st.border,st.cap[3],st.need[3],3,'border'),tb=mk(st.tb,st.cap[4],st.need[4],4,'tb');
 out.base=base.hex;out.body=body.hex;out.panel=panel.hex;out.border=border.hex;out.tb=tb.hex;
 out.contrast={base:wtContrast(base.rgb,icHex2rgb(st.ink[0])),body:wtContrast(body.rgb,icHex2rgb(st.ink[1])),panel:wtContrast(panel.rgb,icHex2rgb(st.ink[2])),border:wtContrast(border.rgb,icHex2rgb(st.ink[3])),tb:wtContrast(tb.rgb,icHex2rgb(st.ink[4]))};
 return out}
window.themeTint=themeTint;

/* ---------- putting them on: the variables and the rules (after the page's own styles, so they win) ---------- */
{const st=document.createElement('style');
 st.textContent=`html.wtint:not(.hc) .win{background:var(--wt-base)!important;border-color:var(--wt-bd)!important}
html.wtint:not(.hc) .win .body{background:var(--wt-body)!important}
html.wtint:not(.hc) .win>.tb{background:var(--wt-tb)!important;color:var(--wt-tbfg)!important}
html.wtint:not(.hc) .win.act>.tb{background:var(--ac)!important;color:var(--acfg)!important}
html.wtint:not(.hc) .rmbox{background:var(--wt-base)!important;border:1px solid var(--wt-bd)!important}
html.wtint:not(.hc) .oobox{background:var(--wt-base)!important;border:1px solid var(--wt-bd)!important}`;
 document.head.appendChild(st)}
function wtApply(){const H=document.documentElement,ac=S.accent||'#2563eb',dark=H.classList.contains('dark');
 const on=!!S.wtint&&S.cb!='contrast';
 H.classList.toggle('wtint',on);
 if(!on)return;
 const t=themeTint(ac,dark);
 H.style.setProperty('--wt-base',t.base);H.style.setProperty('--wt-body',t.body);H.style.setProperty('--wt-panel',t.panel);
 H.style.setProperty('--wt-bd',t.border);H.style.setProperty('--wt-tb',t.tb);H.style.setProperty('--wt-tbfg',t.tbfg);
 H.dataset.wt=JSON.stringify({base:t.base,body:t.body,panel:t.panel,bd:t.border,tb:t.tb});}
window.wtApply=wtApply;
(function(){themeApply=__after(themeApply,function(){try{wtApply()}catch(e){}},"wtint163.js");})();

/* ---------- Display Properties: under Accent colour, a checkbox (previewed at once like the other Display settings) ---------- */
(function(){dispPanelS=__after(dispPanelS,function(c,W){
 const box=c.querySelector('.acsw');if(!box)return;
 const places=c.querySelector('.acplaces');
 /* (a row of the panel's label/control grid: its label, then the tick box with its note under it, as Native's p_r2 row; one cell
    alone shifted every row after it a column over) */
 const lab=document.createElement('label');lab.htmlFor='dwtint';lab.textContent='Colour the windows with the accent colour';
 const r=document.createElement('div');r.className='wtrow';
 r.innerHTML=ttUi`${ckH('dwtint','Colour the windows with the accent colour',!!S.wtint)}<div class='msg wthint'>The window colour is a pastel of the accent colour in the light theme and a deep tint in the dark one; the writing on windows stays as it is. High contrast turns it off. What a document, a spreadsheet, a picture or a website shows is never tinted.</div>`;
 (places||box).after(lab,r);
 const q=r.querySelector('#dwtint');q.onchange=e=>liveSet(c,'wtint',e.target.checked);
},"wtint163.js");})();
try{wtApply()}catch(e){}
