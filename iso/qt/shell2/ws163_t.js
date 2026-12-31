// 1.6.3 (docs/plan-1.6.3.md Part 29, items 1, 3, 6, 4 and 7; the owner, 2026-12-05): the taskbar's workspace buttons.
// The menu (right-click, Shift+F10; Set workspace priority…, Set workspace to… with the monitors, Suspend/Restore (item 5),
// Open/Close), + and − (four to six workspaces; at least three buttons and one open; a closed workspace's windows closed and the
// monitor back to the one shown before), the preview instead of the tooltip (by the taskbar's side, centred on the button, its
// memory tooltip, a click shows it, a right-click gives the menu), priority (three at most, bright red, Display Properties'
// colour), and dragging a window, a minimised window's button and an icon into another workspace (Esc cancels).
// Item 5: Suspend and Restore (45-58): the menu's reasons, the faded button, the monitor's view back to the one before, Oracle's tabs
// asleep (the shown one too, a busy one awake and named first), rudolfd's apps/hold with the workspace's windows from outside the
// page (stand-ins for rudolfd), priority gone and setting it restoring, Restore putting each window back and showing it.
//   node ws163_t.js [CHROME]  (build iso/www first; WWWDIR=another page to run the same checks against, e.g. main's)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const PORT = 8641;
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 760}}); let p = await ctx.newPage();
  const errs = []; const hook = pg => pg.on('pageerror', e => errs.push(e.message));
  const start = async () => {
    hook(p); await p.goto('http://127.0.0.1:' + PORT + '/');
    await p.waitForFunction(() => typeof wswDraw == 'function' && typeof tbRefresh == 'function' && typeof ACCTS != 'undefined' && ACCTS.length, null, {timeout: 30000});
    await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; tbRefresh(); return 1 });
    await p.waitForTimeout(300) };
  await start();
  const q = s => p.evaluate(s);
  const btns = () => q("[...document.querySelectorAll('#wsw > button')].map(b=>(b.className.includes('wsplus')?'+':b.className.includes('wsminus')?'-':b.textContent)+(b.disabled?'!':'')+(b.classList.contains('on')?'*':'')+(b.classList.contains('wsc')?'c':'')+(b.classList.contains('wspri')?'p':''))");
  const menu = () => q("(()=>{const m=document.querySelector('.ctx');if(!m)return null;return {title:(m.querySelector('.cmh')||{}).textContent,rows:[...m.querySelectorAll('.cmi')].map(r=>(r.classList.contains('dis')?'~':'')+(r.getAttribute('aria-checked')=='true'?'✓':'')+r.querySelector('span').textContent),focus:m.contains(document.activeElement)}})()");
  const pick = async label => { await q(`(()=>{const r=[...document.querySelectorAll('.ctx .cmi')].find(r=>r.querySelector('span').textContent==${JSON.stringify(label)});r&&r.click();return !!r})()`); await p.waitForTimeout(150) };
  const box = async sel => q(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2,r:r.right,b:r.bottom}})()`);
  const closeMenu = () => q("(()=>{cmenuClose();document.querySelectorAll('.ctx').forEach(c=>c.remove());return 1})()");

  // 1. three buttons and a +; no − yet; no plain tooltip on a workspace's button (the preview is)
  let B = await btns();
  ok('1. three workspace buttons, then a small + (no − with three)', JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['1*', '2', '3', '+']), B);
  ok('2. a workspace button has no tooltip of its own (the preview takes its place)', await q("![...document.querySelectorAll('#wsw > button[data-ws]')].some(b=>b.title)"));

  if (!(await box('#wsw > button.wsplus'))) { ok('3. the + button is there (the rest need it)', false); await b.close(); srv.close(); process.exit(1) }
  // 3-6. + opens 4, 5, 6 (each rightmost, shown); the − comes first; at six the + is greyed
  await p.click('#wsw > button.wsplus'); await p.waitForTimeout(200);
  B = await btns();
  ok('3. + opens workspace 4, shown, its button after the third; a − first', JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['-', '1', '2', '3', '4*', '+']) && await q('WS') == 4, B);
  await p.click('#wsw > button.wsplus'); await p.click('#wsw > button.wsplus'); await p.waitForTimeout(200);
  B = await btns();
  ok('4. six at most: at six the + is greyed', JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['-', '1', '2', '3', '4', '5', '6*', '+!']) && await q('NWS') == 6, B);
  // a window in workspace 6; the − closes the highest-numbered workspace and its windows; the view goes back to 5 (shown before)
  await q("(()=>{notepad();return 1})()"); await p.waitForTimeout(300);
  const n6 = await q('wins.filter(o=>o.ws==6).length');
  await p.click('#wsw > button.wsminus'); await p.waitForTimeout(300);
  B = await btns();
  ok("5. − closes workspace 6: its button goes, its window is closed, the view goes back to 5 (the one shown before)", n6 == 1 && JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['-', '1', '2', '3', '4', '5*', '+']) && await q('wins.filter(o=>o.ws==6).length') == 0, {B, n6});
  // the −'s right-click: the workspaces to choose which to close
  await p.click('#wsw > button.wsminus', {button: 'right'}); await p.waitForTimeout(200);
  let M = await menu();
  ok("6. the −'s right-click lists the open workspaces to close", M && M.title == 'Close a workspace' && JSON.stringify(M.rows) == JSON.stringify(['Close workspace 1', 'Close workspace 2', 'Close workspace 3', 'Close workspace 4', 'Close workspace 5']), M);
  await pick('Close workspace 4'); await pick(''); await p.waitForTimeout(200);
  B = await btns();
  ok('7. closing 4 from that list: 4 is faded (closed), 5 stays (shown)', JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['-', '1', '2', '3', '4c', '5*', '+']), B);
  await p.click('#wsw > button.wsminus'); await p.waitForTimeout(200);
  B = await btns();
  ok('8. − again closes 5: the closed 4 goes with it (three buttons left, no −), the view back to 1', JSON.stringify(B.filter(x => x != '▦')) == JSON.stringify(['1*', '2', '3', '+']) && await q('NWS') == 3, B);

  // 9-12. the menu
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await p.waitForTimeout(200);
  M = await menu();
  ok('9. the menu: priority, Set workspace to…, Suspend, Close', M && M.title == 'Workspace 2' && JSON.stringify(M.rows) == JSON.stringify(['Set workspace priority…', 'Set workspace to…', 'Suspend workspace', 'Close workspace']), M);
  await pick('Set workspace to…'); M = await menu();
  ok('10. Set workspace to…: the monitors (one here), the one showing it ticked (2 is not shown: none)', M && M.title == 'Set workspace 2 to' && JSON.stringify(M.rows) == JSON.stringify(['Monitor 1']), M);
  await pick('Monitor 1');
  ok('11. ...Monitor 1 shows workspace 2', await q('WS') == 2);
  await p.focus('#wsw > button[data-ws="1"]'); await p.keyboard.press('Shift+F10'); await p.waitForTimeout(200);
  M = await menu();
  ok('12. Shift+F10 on a workspace button opens its menu, keyboard focused', M && M.title == 'Workspace 1' && M.focus, M);
  await p.keyboard.press('Escape');
  // closing: the view goes back to the one shown before; the last one cannot be closed
  await q("(()=>{wsGo(1);wsGo(3);wsGo(2);return 1})()");
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await pick('Close workspace'); await p.waitForTimeout(200);
  ok('13. closing the workspace shown goes back to the one shown before it (3), its button faded', await q('WS') == 3 && (await btns()).includes('2c'), await btns());
  await p.click('#wsw > button[data-ws="1"]', {button: 'right'}); await pick('Close workspace'); await p.waitForTimeout(200);
  await p.click('#wsw > button[data-ws="3"]', {button: 'right'}); M = await menu();
  ok('14. the last open workspace cannot be closed', M && M.rows.includes('~Close workspace'), M);
  await closeMenu();
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); M = await menu();
  ok('15. a closed workspace: Open workspace; opening it shows it', M && M.rows.includes('Open workspace'), M);
  await pick('Open workspace'); await p.waitForTimeout(150);
  ok('16. ...shown, its button no longer faded', await q('WS') == 2 && !(await btns()).includes('2c'), await btns());
  await p.click('#wsw > button[data-ws="1"]'); await p.waitForTimeout(150);
  ok('17. a click on a closed workspace\'s button opens and shows it', await q('WS') == 1 && JSON.stringify((await btns()).filter(x => x != '▦')) == JSON.stringify(['1*', '2', '3', '+']), await btns());

  // 18-22. priority
  for (const n of [1, 2, 3]) { await p.click(`#wsw > button[data-ws="${n}"]`, {button: 'right'}); await pick('Set workspace priority…') }
  B = await btns();
  const red = await q("getComputedStyle(document.querySelector('#wsw > button[data-ws=\"2\"]')).backgroundColor");
  ok('18. three workspaces with priority: their buttons bright red', B.filter(x => /p$/.test(x)).length == 3 && red == 'rgb(255, 32, 32)', {B, red});
  await p.click('#wsw > button.wsplus'); await p.waitForTimeout(150);
  await p.click('#wsw > button[data-ws="4"]', {button: 'right'}); await pick('Set workspace priority…'); M = await menu();
  ok('19. a fourth: says three have it, offers to take it from one', M && M.title == 'Three workspaces have priority already' && M.rows.includes('Take priority from workspace 2'), M);
  await pick('Take priority from workspace 2'); B = await btns();
  ok('20. ...taken from 2, given to 4', B.includes('2') && B.some(x => /^4\*?p$/.test(x)), B);
  await p.click('#wsw > button[data-ws="1"]', {button: 'right'}); M = await menu();
  ok("21. a priority workspace's menu: Remove workspace priority", M && M.rows[0] == 'Remove workspace priority', M);
  await closeMenu();
  await q("(()=>{settings&&0;S.wspri='#2563eb';applySet();tbRefresh();return 1})()"); await p.waitForTimeout(100);
  const blue = await q("getComputedStyle(document.querySelector('#wsw > button[data-ws=\"1\"]')).backgroundColor");
  const dp = await q("(async()=>{const W=win('Display Properties','🖥️',600,500);const c=document.createElement('div');c.innerHTML=ttUi`<div class='r2 tbgrp'></div>`;W.body.appendChild(c);psTb.__hooks.filter(h=>h[1]=='ws163.js').forEach(h=>h[0](c,W));const i=c.querySelector('#dwspri');const r={has:!!i,v:i&&i.value,lab:(c.querySelector('label[for=dwspri]')||{}).textContent};W.close();return r})()");
  ok("22. the colour is Personalize's (Taskbar › Priority workspaces, a picker), shown at once", blue == 'rgb(37, 99, 235)' && dp.has && dp.v == '#2563eb' && dp.lab == 'Priority workspaces', {blue, dp});
  await q("(()=>{S.wspri='#ff2020';applySet();tbRefresh();return 1})()");

  // 23-28. the preview
  await q("(()=>{wsGo(2);notepad();wsGo(1);return 1})()"); await p.waitForTimeout(300);
  let bb = await box('#wsw > button[data-ws="2"]'); await p.mouse.move(bb.cx, bb.cy); await p.waitForTimeout(500);
  let pv = await box('.wsprev'), bar = await box('#bar');
  ok('23. hovering a button shows its preview above the taskbar (at the bottom), centred on the button', pv && pv.b <= bar.y + 1 && Math.abs(pv.cx - bb.cx) < 2, {pv, bar, bb});
  ok("24. ...with the workspace's window in it, as it is (a copy of it, scaled)", await q("(()=>{const p=document.querySelector('.wsprev');return !!p&&p.querySelectorAll('.win').length==1&&/scale\\(/.test(p.querySelector('.wspvi').style.transform)})()"));
  await p.waitForTimeout(300);
  const tip = await q("document.querySelector('.wsprev').title");
  ok('25. inside the preview, the tooltip: the memory the workspace uses ("Workspace 2 · …")', /^Workspace 2 · [\d.]+ (B|KB|MB|GB)$/.test(tip), tip);
  await p.mouse.move(pv.cx, pv.cy); await p.waitForTimeout(400);
  ok('26. the preview stays while the pointer is inside it', !!(await box('.wsprev')));
  await p.mouse.click(pv.cx, pv.cy); await p.waitForTimeout(200);
  ok('27. a click on the preview shows that workspace', await q('WS') == 2 && !(await box('.wsprev')));
  bb = await box('#wsw > button[data-ws="1"]'); await p.mouse.move(bb.cx, bb.cy); await p.waitForTimeout(500); pv = await box('.wsprev');
  await p.mouse.move(pv.cx, pv.cy); await p.mouse.click(pv.cx, pv.cy, {button: 'right'}); await p.waitForTimeout(200); M = await menu();
  ok("28. a right-click on the preview gives the workspace's menu", M && M.title == 'Workspace 1', M);
  await closeMenu(); await p.mouse.move(600, 300); await p.waitForTimeout(400);
  ok('29. the preview goes when the pointer leaves the button and the preview', !(await box('.wsprev')));
  // by the taskbar's side
  const side = async s => { await q(`(()=>{S.tb='${s}';applySet();tbRefresh();return 1})()`); await p.waitForTimeout(300); const b2 = await box('#wsw > button[data-ws="2"]'); await p.mouse.move(b2.cx, b2.cy); await p.waitForTimeout(500); const r = {pv: await box('.wsprev'), bar: await box('#bar'), b: b2}; await p.mouse.move(640, 380); await p.waitForTimeout(400); return r };
  const T = await side('top'), L = await side('left'), Rt = await side('right'); await side('bottom');
  ok('30. a taskbar at the top: the preview below it, centred on the button', T.pv && T.pv.y >= T.bar.b - 1 && Math.abs(T.pv.cx - T.b.cx) < 2, T);
  ok('31. at the left: beside it, at the right of the taskbar, level with the button', L.pv && L.pv.x >= L.bar.r - 1 && Math.abs(L.pv.cy - L.b.cy) < 2, L);
  ok('32. at the right: at the left of the taskbar, level with the button', Rt.pv && Rt.pv.r <= Rt.bar.x + 1 && Math.abs(Rt.pv.cy - Rt.b.cy) < 2, Rt);

  // 33-38. dragging into another workspace
  await q("(()=>{wsGo(1);wins.slice().forEach(o=>o.close());return 1})()"); await p.waitForTimeout(200);
  await q("(()=>{const W=notepad();W.el.style.left='100px';W.el.style.top='80px';window.__W=W;return 1})()"); await p.waitForTimeout(300);
  let tb = await box('.win:not([style*="display: none"]) > .tb'); const b3 = await box('#wsw > button[data-ws="3"]');
  await p.mouse.move(tb.x + 60, tb.cy); await p.mouse.down(); await p.mouse.move(tb.x + 200, tb.cy - 40, {steps: 5}); await p.mouse.move(b3.cx, b3.cy, {steps: 10}); await p.waitForTimeout(300);
  pv = await box('.wsprev');
  ok('33. dragging a window over a workspace button shows its preview', !!pv && await q("WSP&&WSP.n") == 3, pv);
  await p.mouse.move(pv.cx, pv.cy, {steps: 4}); await p.mouse.up(); await p.waitForTimeout(300);
  const wd = await q("(()=>{const W=__W,D=document.getElementById('desk');const d0=W.el.style.display;W.el.style.display='flex';const r={l:W.el.offsetLeft,t:W.el.offsetTop,w:W.el.offsetWidth,h:W.el.offsetHeight};W.el.style.display=d0;return {...r,ws:W.ws,WS,dw:D.clientWidth,dh:D.clientHeight,max:W.el.classList.contains('max'),shown:W.el.style.display!='none'}})()");
  ok('34. let go inside the preview: the window is in workspace 3, centred there at its normal size; workspace 1 stays shown', wd.ws == 3 && wd.WS == 1 && !wd.max && !wd.shown && Math.abs(wd.l - Math.round((wd.dw - wd.w) / 2)) <= 1 && Math.abs(wd.t - Math.round((wd.dh - wd.h) / 2)) <= 1, wd);
  // Esc cancels
  await q("(()=>{const W=notepad();W.el.style.left='120px';W.el.style.top='90px';window.__W2=W;return 1})()"); await p.waitForTimeout(300);
  tb = await box('.win:not([style*="display: none"]) > .tb');
  await p.mouse.move(tb.x + 60, tb.cy); await p.mouse.down(); await p.mouse.move(b3.cx, b3.cy, {steps: 10}); await p.waitForTimeout(300); pv = await box('.wsprev');
  await p.keyboard.press('Escape'); await p.mouse.move(pv ? pv.cx : b3.cx, pv ? pv.cy : b3.cy - 60, {steps: 3}); await p.mouse.up(); await p.waitForTimeout(300);
  const wc = await q("(()=>({ws:__W2.ws,l:__W2.el.style.left,t:__W2.el.style.top}))()");
  ok('35. Esc during the drag cancels it: the window stays in workspace 1, where it was', wc.ws == 1 && wc.l == '120px' && wc.t == '90px', wc);
  // a minimised window's taskbar button onto a workspace button
  await q("(()=>{launch('calc');window.__W3=wins[wins.length-1];return 1})()"); await p.waitForTimeout(300);
  await q("(()=>{__W3.el.querySelector('.mn').click();return 1})()"); await p.waitForTimeout(300);
  const tbb = await q("(()=>{const r=__W3.tb.getBoundingClientRect();return {cx:r.left+r.width/2,cy:r.top+r.height/2}})()"); const b2 = await box('#wsw > button[data-ws="2"]');
  await p.mouse.move(tbb.cx, tbb.cy); await p.mouse.down(); await p.mouse.move(b2.cx, b2.cy, {steps: 12}); await p.waitForTimeout(300); await p.mouse.up(); await p.waitForTimeout(300);
  const mm = await q("(()=>({ws:__W3.ws,min:!!__W3.min,last:__W3.tb.parentNode.lastElementChild===__W3.tb,WS}))()");
  ok("36. a minimised window's taskbar button dropped on a workspace button: moved there, still minimised, its button last", mm.ws == 2 && mm.min && mm.last && mm.WS == 1, mm);
  // an icon onto a workspace's preview
  const icn = await q("(()=>{const d=[...document.querySelectorAll('#desk > .ic')].find(x=>x.dataset.n&&!x.classList.contains('tr')&&x.offsetWidth);if(!d)return null;d.id='__ic';return d.dataset.n})()");
  const ib = await box('#__ic');
  await p.mouse.move(ib.cx, ib.cy); await p.mouse.down(); await p.mouse.move(ib.cx + 40, ib.cy + 40, {steps: 4}); await p.mouse.move(b2.cx, b2.cy, {steps: 12}); await p.waitForTimeout(300); pv = await box('.wsprev');
  if (pv) await p.mouse.move(pv.cx, pv.cy, {steps: 4}); await p.mouse.up(); await p.waitForTimeout(400);
  const ic1 = await q("(()=>{const d=document.getElementById('__ic');return {ws:WSX.ic[d.dataset.n],shown:getComputedStyle(d).display!='none'}})()");
  await q("(()=>{wsGo(2);return 1})()"); await p.waitForTimeout(300);
  const ic2 = await q("(()=>{const d=document.getElementById('__ic');const r=d.getBoundingClientRect();const others=[...document.querySelectorAll('#desk > .ic')].filter(x=>x!==d&&getComputedStyle(x).display!='none').map(x=>x.getBoundingClientRect());return {shown:getComputedStyle(d).display!='none',free:!others.some(o=>Math.abs(o.left-r.left)<4&&Math.abs(o.top-r.top)<4)}})()");
  ok("37. an icon let go in workspace 2's preview: it is that workspace's (not shown in 1)", !!icn && !!pv && ic1.ws == 2 && !ic1.shown, {icn, pv: !!pv, ic1});
  ok('38. ...shown in workspace 2, in a free place', ic2.shown && ic2.free, ic2);

  // 39-41. several monitors: Set workspace to… lists each; choosing one shows it there; closing goes back on that monitor
  await q("(()=>{wsGo(1);monSet([{name:'A',x:0,y:0,w:1280,h:760,main:1,ws:1},{name:'B',x:1280,y:0,w:1280,h:760,ws:2}],'A+B');return 1})()"); await p.waitForTimeout(400);
  await p.click('#wsw > button[data-ws="3"]', {button: 'right'}); await pick('Set workspace to…'); M = await menu();
  ok('39. with two monitors, Set workspace to… lists Monitor 1 (main) and Monitor 2', M && JSON.stringify(M.rows) == JSON.stringify(['Monitor 1 (main)', 'Monitor 2']), M);
  await pick('Monitor 2'); await p.waitForTimeout(200);
  ok('40. ...Monitor 2 shows workspace 3 (Monitor 1 keeps 1)', await q('JSON.stringify(MONS.map(m=>m.ws))') == '[1,3]', await q('JSON.stringify(MONS.map(m=>m.ws))'));
  await q("(()=>{wins.filter(o=>o.ws==3).forEach(o=>o.close());return 1})()");
  await p.click('#wsw > button[data-ws="3"]', {button: 'right'}); await pick('Close workspace'); await p.waitForTimeout(200);
  ok('41. closing it: Monitor 2 goes back to the workspace it showed before (2)', await q('JSON.stringify(MONS.map(m=>m.ws))') == '[1,2]', await q('JSON.stringify(MONS.map(m=>m.ws))'));
  ok("42. the other monitor's taskbar has the same buttons (+, the priority colour)", await q("(()=>{const m=document.querySelector('#mwsw1');return !!m&&!!m.querySelector('button.wsplus')&&!!m.querySelector('button.wspri')})()"));
  await q("(()=>{monSet([{name:'A',x:0,y:0,w:1280,h:760,main:1}],'A');return 1})()");


  // 45-58. item 5: suspend and restore
  await closeMenu(); await q("(()=>{monSet&&MON_ON&&monSet([{name:'A',x:0,y:0,w:1280,h:760,main:1}],'A');wsGo(1);WSX.pri=[];wsSave();tbRefresh();return 1})()"); await p.waitForTimeout(200);
  // stand-ins: rudolfd's apps/hold and apps/release, a Linux app's window framed in workspace 2 and one in 3, Oracle's tabs in 2
  await q(`(()=>{window.__wsreq=[];wsRd=()=>true;wsApi=async(p,b)=>{__wsreq.push([p,b||'']);if(p.startsWith('apps/hold'))return {ok:true,held:[{id:'flatpak:org.ex.Painter',name:'Painter',kind:'flatpak',processes:2,before:300<<20}],kept:[{id:'flatpak:org.ex.Chat',name:'Chat',why:'it has windows in another workspace'}],before:300<<20,after:8<<20,swap:290<<20,pagedOut:true,frozen:true};return {ok:true,processes:2}};
    rd=async p=>{if(p=='media')return {ok:true,mic:0,playing:0};throw new Error('no rudolfd')};
    wsGo(2);const a=notepad();const W2=win('Painter','🐧',500,300);W2.xf={id:'1c00003'};XF.map.set('1c00003',{id:'1c00003',W:W2});
    wsGo(3);const W3=win('Chat','🐧',400,300);W3.xf={id:'1e00005'};XF.map.set('1e00005',{id:'1e00005',W:W3});
    LX.wins=[{win:'1c00003',class:'Painter',instance:'painter',web:false},{win:'1e00005',class:'Chat',instance:'chat',web:false},{win:'1e00009',class:'Unframed',instance:'u',web:false}];
    wsGo(2);const OW=win('Oracle','🌐',600,400);window.__tabs=[];['a','b','busy'].forEach((k,i)=>{const t={k,asleep:0,woke:0};__tabs.push(t);RT.set('t'+k,{W:OW,el:OW.body,title:()=>'Tab '+k,url:()=>'https://'+k+'.example/',shown:()=>i==0,z:()=>1,
      sleep:(y,all)=>{if(i==0&&!all)return false;t.asleep=1;return true},wake:()=>{if(i==0&&t.asleep){t.asleep=0;t.woke=1}}})});
    rtBusy=async tid=>tid=='tbusy'?{m:true}:{};wsPri=1;WSX.pri=[2];wsSave();
    window.__geo=[...wins.filter(o=>o.ws==2)].map(o=>[o.el.style.left,o.el.style.top,o.el.style.width,o.el.style.height]);wsGo(1);wsGo(2);tbRefresh();return wins.filter(o=>o.ws==2).length})()`);
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await p.waitForTimeout(200); M = await menu();
  ok('45. the menu of a workspace in use (with another to go back to): Suspend workspace, not greyed', M && M.rows.includes('Suspend workspace'), M);
  await pick('Suspend workspace'); await p.waitForTimeout(400);
  const ask = await menu();
  ok('46. what keeps running is named first (a tab playing sound stays awake); the person chooses: Suspend or Cancel', ask && /^Suspend workspace 2\?/.test(ask.title) && ask.rows.includes('~Tab busy (sound or video) stays awake') && ask.rows.slice(-2).join() == 'Suspend,Cancel', ask);
  await pick('Suspend'); await p.waitForTimeout(3200);
  B = await btns();
  const st = await q("(()=>({s:!!wsSusp[2],WS,pri:WSX.pri,tabs:__tabs.map(t=>t.asleep),req:__wsreq,b:document.querySelector('#wsw > button[data-ws=\"2\"]').className}))()");
  ok('47. suspended: its button faded (wss), not shown any more: the view goes back to the one shown before (1)', st.s && /\bwss\b/.test(st.b) && st.WS == 1, st);
  ok('48. ...its priority removed', JSON.stringify(st.pri) == '[]', st.pri);
  ok("49. ...Oracle's tabs there asleep, the shown one too; the busy one awake", JSON.stringify(st.tabs) == '[1,1,0]', st.tabs);
  const hr = st.req.find(r => r[0].startsWith('apps/hold'));
  ok("50. ...rudolfd's apps/hold for workspace 2 with its framed window as I, the others (another workspace's, one with no frame) as O", hr && hr[0] == 'apps/hold?ws=2' && hr[1] == 'I\t1c00003\tPainter\tpainter\nO\t1e00005\tChat\tchat\nO\t1e00009\tUnframed\tu', hr);
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await p.waitForTimeout(200); M = await menu();
  ok('51. its menu: Restore workspace instead of Suspend', M && M.rows.includes('Restore workspace') && !M.rows.some(r => /Suspend/.test(r)), M);
  await closeMenu(); await p.mouse.move(5, 5); await p.waitForTimeout(300);
  await p.hover('#wsw > button[data-ws="2"]'); await p.waitForTimeout(700);
  const pv2 = await q("(()=>{const e=document.querySelector('.wsprev');return e?{s:e.classList.contains('wss'),z:!!e.querySelector('.wspvz'),m:e.dataset.mem||e.title}:null})()");
  ok("52. its preview darkened with ⏸ (1.6.5 Part 24, the owner's notes: no longer faded), the tooltip says suspended, before and now", pv2 && pv2.s && pv2.z && /^Workspace 2 · suspended · .+ before, .+ now$/.test(pv2.m), pv2);
  await p.mouse.move(5, 5); await p.waitForTimeout(400);
  // the last one in use cannot be suspended; nor while another is
  await q("(()=>{for(const i of [3,4,5,6])if(wsIsOpen(i)&&i!=1)wsClose(i);return 1})()"); await p.waitForTimeout(300);
  await p.click('#wsw > button[data-ws="1"]', {button: 'right'}); await p.waitForTimeout(200); M = await menu();
  ok('53. the only workspace in use: Suspend greyed, saying why', M && M.rows.includes('~Suspend workspace (the only one in use)'), M);
  await closeMenu();
  // Restore from its menu: its programs let go, the shown tab awake, its windows where they were, shown
  await q("(()=>{wsOpenWs(3,0);wsGo(1);return 1})()");
  await q("(()=>{const o=wins.filter(o=>o.ws==2)[0];o.el.style.left='3px';return 1})()");
  await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await pick('Restore workspace'); await p.waitForTimeout(400);
  const rs = await q("(()=>({s:!!wsSusp[2],WS,req:__wsreq.map(r=>r[0]),tabs:__tabs.map(t=>[t.asleep,t.woke]),geo:JSON.stringify(wins.filter(o=>o.ws==2).map(o=>[o.el.style.left,o.el.style.top,o.el.style.width,o.el.style.height]))==JSON.stringify(__geo)}))()");
  ok('54. Restore: not suspended, shown (workspace 2)', !rs.s && rs.WS == 2, rs);
  ok("55. ...rudolfd's apps/release for workspace 2", rs.req.includes('apps/release?ws=2'), rs.req);
  ok("56. ...each Oracle window's shown tab awake (the others wake when chosen), each window where it was", JSON.stringify(rs.tabs[0]) == '[0,1]' && rs.tabs[1][0] == 1 && rs.geo, rs);
  // priority on a suspended workspace restores it; showing one restores it
  await q("(()=>{wsGo(1);return 1})()"); await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await pick('Suspend workspace'); await p.waitForTimeout(300);
  await pick('Suspend'); await p.waitForTimeout(3000);
  const s2 = await q('!!wsSusp[2]'); await q("(()=>{wsPriSet(2,true);return 1})()"); await p.waitForTimeout(300);
  ok('57. setting priority on a suspended workspace restores it (and shows it)', s2 && await q('!wsSusp[2]&&WSX.pri.includes(2)&&WS==2'), {s2, now: await q('({s:!!wsSusp[2],pri:WSX.pri,WS})')});
  await q("(()=>{wsGo(1);WSX.pri=[];return 1})()"); await p.click('#wsw > button[data-ws="2"]', {button: 'right'}); await pick('Suspend workspace'); await p.waitForTimeout(300);
  await pick('Suspend'); await p.waitForTimeout(3000);
  const s3 = await q('!!wsSusp[2]'); await p.click('#wsw > button[data-ws="2"]'); await p.waitForTimeout(300);
  ok("58. a click on a suspended workspace's button restores it and shows it", s3 && await q('!wsSusp[2]&&WS==2'), {s3});
  // 43. kept per account
  const before = await q("JSON.stringify({n:NWS,closed:WSX.closed,pri:WSX.pri})");
  await q("(()=>{WSX.u=undefined;NWS=3;WSX.pri=[];wsLoad();return 1})()");
  ok('43. kept per account (the number of buttons, the closed ones, the priority ones)', await q("JSON.stringify({n:NWS,closed:WSX.closed,pri:WSX.pri})") == before, {before, after: await q("JSON.stringify({n:NWS,closed:WSX.closed,pri:WSX.pri})")});
  ok('44. no page errors', !errs.length, errs);
  const n = R.filter(x => x).length; console.log(`${n}/${R.length} passed`);
  await b.close(); srv.close(); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
