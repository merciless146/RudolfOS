/* ===== Rudolf OS 1.6.2: a renamed Library package (Ember Reach became Rifthelm, rudolf-emberreach rudolf-rifthelm, the
   owner 2026-12-05). rpk puts the new package in the old one's place (iso/sys/rpk.c, "replaces"); here, what the
   desktop keeps under the old name follows it:
   - a game's saves, kept by package (games58.js: game:PACKAGE:GAME:ACCOUNT): the first time the new package's game
     loads and finds nothing, the old package's save is moved to it (the game may also give the game ids it had,
     "formerly", for a renamed game id). Only for a package the Rudolf OS Library signed whose own PKGINFO names the old
     package (rpk's status: signed library, replaces), never for a developer's app (devmode59.js) or another package:
     a package still reads only its own saves and those of the package it says it replaces.
   - the taskbar's pins and the desktop's app icons (and where they stood): pkg:OLD becomes pkg:NEW.
   ===== */
window.__pkgren62=1;
const PKGREN_ID=/^[a-z0-9-]{2,40}$/,PKGREN_PKG=/^[a-z0-9][a-z0-9_-]{0,39}$/;
/* the old names a package replaces: only the Library's own package, from rpk's status */
async function pkgRenOld(pkg){let s=null;try{s=typeof pkgStatus=='function'?await pkgStatus():null}catch(e){}
 const p=s&&s.installed&&s.installed.find(x=>x.name==pkg);if(!p||p.signed!='library')return [];
 return String(p.replaces||'').replace(/,/g,' ').split(/\s+/).filter(n=>PKGREN_PKG.test(n)&&n!=pkg).slice(0,4)}
/* games58.js's load found nothing for (AT.pkg, M.game): the save it had under an old package or game id, moved */
async function pkgRenamedFrom(at,m){
 const games=[m.game].concat(Array.isArray(m.formerly)?m.formerly.filter(g=>typeof g=='string'&&PKGREN_ID.test(g)).slice(0,8):[]);
 const pkgs=[at.pkg].concat(at.f&&at.f.dataset&&at.f.dataset.dev=='1'?[]:await pkgRenOld(at.pkg));
 for(const p of pkgs)for(const g of games){if(p==at.pkg&&g==m.game)continue;
  let v;try{v=await kvGet(gameKey(p,g))}catch(e){}if(v===undefined)continue;
  try{await kvSet(gameKey(at.pkg,m.game),v);await kvDel(gameKey(p,g))}catch(e){return v}
  return v}
 return undefined}
/* pins and desktop icons: pkg:OLD -> pkg:NEW, once the old package is gone */
function pkgRenApps(){if(typeof PKGS=='undefined'||!PKGS||!PKGS.installed||typeof USER=='undefined'||!USER)return;
 const map={};PKGS.installed.forEach(p=>{if(p.signed!='library'||p.kind!='webapp'&&p.kind!='app')return;
  String(p.replaces||'').replace(/,/g,' ').split(/\s+/).forEach(o=>{if(PKGREN_PKG.test(o)&&o!=p.name&&!PKGS.installed.some(x=>x.name==o))map['pkg:'+o]='pkg:'+p.name})});
 if(!Object.keys(map).length)return;
 const swap=a=>{let ch=false;const out=[];a.forEach(k=>{const n=map[k]||k;if(n!==k)ch=true;if(!out.includes(n))out.push(n)});return ch?out:null};
 try{const k=pinsK(),l=ld(k,null);const n=Array.isArray(l)&&swap(l);if(n)svj(k,n)}catch(e){}
 try{if(typeof DESKADD=='function'){const k=DESKADD(),l=ld(k,null);const n=Array.isArray(l)&&swap(l);if(n)svj(k,n)}}catch(e){}
 try{if(typeof DESKHIDE=='function'){const k=DESKHIDE(),l=ld(k,null);const n=Array.isArray(l)&&swap(l.map(x=>x.startsWith('app:')?'app:'+(map[x.slice(4)]||x.slice(4)):x));if(n||Array.isArray(l)&&l.some(x=>x.startsWith('app:')&&map[x.slice(4)]))svj(k,n||l.map(x=>x.startsWith('app:')?'app:'+(map[x.slice(4)]||x.slice(4)):x))}}catch(e){}
 try{if(typeof cellKey=='function'){const k=cellKey(),c=ld(k,null);if(c&&typeof c=='object'){let ch=false;for(const o in map)if(c['app:'+o]&&!c['app:'+map[o]]){c['app:'+map[o]]=c['app:'+o];delete c['app:'+o];ch=true}if(ch){svj(k,c);if(typeof cells!='undefined'){Object.assign(cells,c);for(const o in map)delete cells['app:'+o]}}}}}catch(e){}
 try{if(typeof pinDraw=='function')pinDraw()}catch(e){}try{if(typeof deskApply=='function')deskApply()}catch(e){}}
{const _pr=pkgRegister;pkgRegister=function(){_pr();try{pkgRenApps()}catch(e){}}}
