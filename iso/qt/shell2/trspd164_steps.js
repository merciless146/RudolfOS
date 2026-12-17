// 1.6.4 Part 21 (track V): the steps of Transition speed's check on the desktop page, run in Chromium by trspd164_t.js (the baseline)
// and on Lite by iso/qt/webkit/trspd164_ci.py: __trspd164(ACCT, PW, ACCT2, PW2) -> {checks: [[name, passed, detail]], lens: {SPEED: {KIND: ms}}}.
// A transition's length is measured from the frames themselves: it had not ended at the last frame drawn and had at the next, so the
// length lies between the two (one frame's tolerance, on a fast computer or a slow one; a pair further apart than 35 ms is taken again).
const STEPS = String.raw`
window.__trspd164=async function(n1,p1,n2,p2){
 const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,600)]),W=ms=>new Promise(r=>setTimeout(r,ms));
 const KINDS=['c2c','s2s','max','min','res','cls','smo','smc','pop','ctx','tbb'],F={fast:1,normal:.85,slow:.65},SPD=['fast','normal','slow'];
 const WAS={c2c:240,s2s:240,max:200,min:240,res:200,cls:240,smo:200,smc:160,pop:160,ctx:160,tbb:120};
 const login=async(n,p)=>{const a=ACCTS.find(x=>x.n==n);await userLogin(a,p);wins.slice().forEach(w=>w.close());await W(700)};
 const calm=async()=>{for(let i=0;i<80&&LPT.runs.size;i++)await W(25)};
 const L=[];{const f0=lpFrame,e0=lpEnd;
  lpFrame=function(now){for(const R of LPT.runs){R.__a=R.__b||0;R.__b=now-R.t0}return f0(now)};
  lpEnd=function(R){if(LPT.runs.has(R))L.push({k:R.kind,back:R.back?1:0,a:R.__a||0,b:R.__b||0});return e0(R)}}
 /* 1. the default */
 await login(n1,p1);S.rmotion=false;S.trs='lp';S.trm='lp';applySet();
 ok('1. the default is Fast: an account that never chose has it, and every length is the one it was (LP_MS)',S.trspd=='fast'&&DEFS.disp.trspd=='fast'&&DKEYS.includes('trspd')&&KINDS.every(k=>LP_MS[k]===WAS[k]&&lpMs(k)===LP_MS[k]),[S.trspd,KINDS.map(lpMs)]);
 /* 2. the row */
 personalize('colors');await W(900);
 const row=()=>{const s=document.querySelector('#dtrspd');if(!s)return null;const r=s.closest('.r2'),rows=[...r.parentElement.querySelectorAll('.r2')],i=rows.indexOf(r),lab=x=>x&&x.querySelector('label')?x.querySelector('label').textContent:'';
  return{lab:lab(r),before:lab(rows[i-1]),after:lab(rows[i+1]),o:[...s.options].map(o=>[o.value,o.textContent]),v:s.value,msg:document.getElementById(s.getAttribute('aria-describedby')).textContent,h:r.getBoundingClientRect().height,seen:r.getClientRects().length}};
 const r0=row();
 ok('2. Display Properties: Transition speed after Menu transitions and before Preview; Fast, Normal, Slow, Fast chosen; each said in words',r0&&r0.lab=='Transition speed'&&r0.before=='Menu transitions'&&r0.after=='Preview'&&JSON.stringify(r0.o)==JSON.stringify([['fast','Fast'],['normal','Normal'],['slow','Slow']])&&r0.v=='fast'&&/Fast/.test(r0.msg)&&/Normal/.test(r0.msg)&&/Slow/.test(r0.msg)&&r0.seen,r0);
 /* 3. every kind at every speed, from the helper */
 const lens={};for(const s of SPD){S.trspd=s;lens[s]={};for(const k of KINDS)lens[s][k]=lpMs(k)}
 ok('3. every one of the eleven kinds: LP_MS at Fast, LP_MS / 0.85 at Normal, LP_MS / 0.65 at Slow (a window opening: 240, 282, 369 ms)',SPD.every(s=>KINDS.every(k=>Math.abs(lens[s][k]-WAS[k]/F[s])<1e-9))&&SPD.map(s=>Math.round(lens[s].c2c)).join()=='240,282,369',lens);
 {const g=[undefined,null,'','quick','constructor',3].map(v=>{S.trspd=v;return lpMs('c2c')});S.trspd='fast';ok('4. anything else kept there is Fast',g.every(x=>x===240),g)}
 PSW.close();await W(400);await calm();
 /* 5. real windows and menus, measured */
 const one=async(kind,back,go,undo)=>{for(let t=0;t<6;t++){await calm();L.length=0;await go();await W(30);await calm();const m=L.find(x=>x.k==kind&&x.back==back);if(undo){await undo();await calm()}await W(30);if(m&&m.b-m.a<=35)return m;if(t==5)return m||null}};
 const win=()=>wins.find(w=>w.app=='notepad');
 for(const s of SPD){S.trspd=s;const M={};
  M.c2c=await one('c2c',0,()=>launch('notepad'),async()=>{win().close()});
  launch('notepad');await W(60);await calm();const w=win();const mn=()=>w.el.querySelector('.tb .mn').click(),mx=()=>w.el.querySelector('.tb .mx').click();
  M.min=await one('min',0,mn,async()=>{w.focus()});
  M['min back']=await one('min',1,async()=>{mn();await W(30);await calm();L.length=0;w.focus()});
  M.max=await one('max',0,mx,async()=>{mx()});
  M.res=await one('res',0,async()=>{mx();await W(30);await calm();L.length=0;mx()});
  M.cls=await one('cls',0,async()=>{if(!win()){launch('notepad');await W(60);await calm();L.length=0}win().close()});
  M.smo=await one('smo',0,()=>$('#start').click(),async()=>{$('#start').click()});
  M.smc=await one('smc',0,async()=>{$('#start').click();await W(30);await calm();L.length=0;$('#start').click()});
  M.ctx=await one('ctx',0,()=>cmenu(300,200,[['One',()=>0],['Two',()=>0]]),async()=>{cmenuClose()});
  const bad=Object.keys(M).filter(k=>{const m=M[k],x=WAS[k.split(' ')[0]]/F[s];return!(m&&m.a<x&&m.b>=x&&m.b-m.a<=60)});
  ok((5+SPD.indexOf(s))+'. '+s+': a window opened, minimized, brought back, maximized, restored and closed, the start menu and a right-click menu each take their length, to the frame ('+Object.keys(M).map(k=>k+' '+Math.round(WAS[k.split(' ')[0]]/F[s])).join(', ')+' ms)',!bad.length,{bad,M})}
 /* 8. the preview's sequence, frame by frame */
 personalize('colors');await W(900);await calm();
 for(const s of SPD){const sel=document.querySelector('#dtrspd');sel.value=s;sel.onchange({target:sel});
  const T=[];const t0=trpvTick;trpvTick=function(){const r=t0();T.push([TRPV.on?TRPV.i:TRPV_SEQ.length,TRPV.el]);return r};
  document.getElementById('dtrpv').click();for(let i=0;i<400&&(!T.length||TRPV.on);i++)await W(25);trpvTick=t0;
  let sum=0;const ends=TRPV_SEQ.map(x=>sum+=x[0]=='wait'?x[1]:WAS[x[0]]/F[s]),bad=[];
  ends.forEach((e,i)=>{const a=T.filter(x=>x[0]<=i).pop(),b=T.find(x=>x[0]>i);if(!(a&&b&&a[1]<=e+1e-6&&b[1]>e))bad.push([i,e,a,b])});
  ok((8+SPD.indexOf(s))+'. the preview at '+s+': each of its '+TRPV_SEQ.length+' steps ends when the chosen lengths say ('+Math.round(sum)+' ms in all; the pauses between as they were)',S.trspd==s&&!bad.length&&T.length>20,bad.slice(0,3))}
 PSW._ok=1;PSW.close();await W(400);await calm();
 /* 11. nothing is drawn when transitions are off, at any speed */
 const quiet=async()=>{const o=[];for(const s of SPD){S.trspd=s;await calm();const n=LPT.n;L.length=0;let most=0;const see=()=>{most=Math.max(most,LPT.runs.size)};
   launch('notepad');see();await W(40);see();const w=win(),cp=w.el.style.clipPath;w.el.querySelector('.tb .mn').click();see();w.focus();see();w.close();see();$('#start').click();await W(30);see();const mc=$('#menu').style.clipPath;$('#start').click();await W(30);see();
   cmenu(300,200,[['One',()=>0]]);await W(30);see();cmenuClose();await W(30);see();o.push([s,most,LPT.n-n,L.length,cp,mc])}return o};
 const none=o=>o.every(x=>x[1]==0&&x[2]==0&&x[3]==0&&!x[4]&&!x[5]);
 S.rmotion=true;applySet();const q1=await quiet();S.rmotion=false;applySet();ok('11. Reduce motion: no transition at any of the three speeds',none(q1),q1);
 S.trs='none';S.trm='none';applySet();const q2=await quiet();S.trs='lp';S.trm='lp';applySet();ok('12. None: no transition at any of the three speeds',none(q2),q2);
 const pa=pwrSaverApply;pa(true);pwrSaverApply=()=>{};const q3=await quiet();pwrSaverApply=pa;pa(false);   /* (held: the page's own look at the stand-in's power, which says no saver, would end it part-way) */
 ok('13. the battery saver: no transition at any of the three speeds',none(q3)&&!document.documentElement.classList.contains('rmotion'),q3);
 S.trspd='fast';SC=cln(S);persistS();
 /* 14. each account its own: chosen in Settings and applied */
 personalize('colors');await W(900);{const sel=document.querySelector('#dtrspd');sel.value='slow';sel.dispatchEvent(new Event('change',{bubbles:true}));await W(400)}
 const ap=[...PSW.el.querySelectorAll('.sfoot button')].find(b=>b.textContent.trim()=='Apply');ap&&ap.click();await W(900);{const y=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()=='Confirm'&&b.getClientRects().length);y&&y.click();await W(500)}
 const k1=ld('bd95set:'+uid(),{}).trspd;PSW._ok=1;PSW.close();await W(300);userLogout();
 {const b=ACCTS.find(x=>x.n==n2),o=Object.assign({},S);delete o.trspd;if(!b.id){b.id='uBea00001';saveUser()}localStorage.setItem('bd95set:'+b.id,JSON.stringify(o))}   /* (an account from before 1.6.4: its settings have no speed) */
 await login(n2,p2);const s2=S.trspd;userLogout();await login(n1,p1);const s1=S.trspd;
 ok('14. Slow chosen and applied is kept with the account; another account, its settings from before 1.6.4, has Fast; the first has Slow again',k1=='slow'&&s2=='fast'&&s1=='slow',[k1,s2,s1]);
 return{checks:C,lens}};
`;
module.exports = {STEPS};
