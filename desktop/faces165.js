/* ===== 1.6.5 (the owner, 2027-01-01, with a photo of the lock screen; docs/plan-1.6.5.md Part 28): an account's picture =====
   "Add the ability for users to change their icons to presets or add custom ones in personalization." Personalize › Account picture: the plain
   figure every account had (👤, and has until it chooses), nineteen pictures of ours (lib/faces/*.png, desktop/faces/make.js) or one of the
   person's own. Shown on the lock screen, its preview, at the head of the Start menu and beside each account's name in User Settings; where there is no
   choice nothing is drawn otherwise than before (the 👤 stays in its place, unseen, so nothing moves when there is one).
   Kept in bd95face:ID (the page's storage, so the native programs have it: settings_face.c, rudolf-native.c face_load): "p:NAME", or a picture as
   data:image/jpeg of 256 x 256 points. It is outside the encrypted home, as it is shown while that is locked: the page says so.
   A guest has none. */
const FACES=[['deer','Rudolf'],['fox','Fox'],['cat','Cat'],['owl','Owl'],['bear','Bear'],['penguin','Penguin'],['mountain','Mountains'],['wave','Wave'],['moon','Moon'],['sun','Sun'],
 ['tree','Tree'],['flower','Flower'],['snow','Snowflake'],['planet','Planet'],['rocket','Rocket'],['robot','Robot'],['music','Music'],['game','Controller'],['cup','Coffee']];
const faceK=id=>'bd95face:'+id,FACE_MAX=300000;
/* (what is kept is looked at, never trusted: a name of ours, or a JPEG, PNG or WebP of a size that fits) */
function faceSrc(id){if(!id||id=='guest')return'';let v='';try{v=ld(faceK(id),'')}catch(e){}if(typeof v!='string'||!v||v.length>FACE_MAX)return'';
 if(v.startsWith('p:'))return FACES.some(f=>f[0]==v.slice(2))?'/lib/faces/'+v.slice(2)+'.png':'';
 return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)?v:''}
/* the 👤 that el begins with becomes the account's picture, PX points wide, in its very place */
function faceIn(el,id,px){const s=el&&faceSrc(id),t=s&&el.firstChild;if(!t||t.nodeType!=3||!t.data.startsWith('👤'))return;
 const b=document.createElement('span');b.className='fac';const i=document.createElement('span');i.textContent='👤';i.style.visibility='hidden';const m=document.createElement('img');m.alt='';m.src=s;m.draggable=false;m.style.width=m.style.height=px+'px';
 m.style.marginLeft=m.style.marginTop=-px/2+'px';m.onerror=()=>{m.remove();i.style.visibility=''};b.append(i,m);t.data=t.data.slice(2);el.insertBefore(b,t)}
{const st=document.createElement('style');st.textContent=`.fac{position:relative;display:inline-block}.fac>img{position:absolute;left:50%;top:50%;border-radius:50%;object-fit:cover;max-width:none}
.fcnow{display:flex;align-items:center;gap:16px;margin:4px 0 14px}.fcbig{width:96px;height:96px;flex:0 0 96px;border-radius:50%;object-fit:cover;background:#64748b;display:flex;align-items:center;justify-content:center;font-size:54px}
.fcn{font-size:18px;font-weight:600}.fcnow .fcw{margin:0;padding:0;min-height:18px}.fcg{display:grid;grid-template-columns:repeat(10,44px);gap:10px;margin:8px 0 12px}
.sc .fcg button.fcb{width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#64748b;color:#fff;font-size:24px;line-height:44px;cursor:pointer;overflow:visible;box-shadow:none}
.fcb>img{display:block;width:44px;height:44px;border-radius:50%}.sc .fcg button.fcb.on{outline:3px solid var(--ac);outline-offset:2px}.sc .fcg button.fcb:focus-visible{outline:3px solid var(--ac);outline-offset:2px}`;document.head.appendChild(st)}
/* everywhere it is shown already */
function faceDraw(){try{if(USER)userUI()}catch(e){}}
function faceSet(v){if(!USER||USER.r=='guest')return false;if(v){if(!svj(faceK(uid()),v))return false}else try{localStorage.removeItem(faceK(uid()))}catch(e){}faceDraw();return true}
{const u=userUI;userUI=function(){const r=u.apply(this,arguments);try{faceIn(document.querySelector('#menu .mh'),USER&&uid(),18)}catch(e){}return r}}
addEventListener('storage',e=>{if(USER&&e.key==faceK(uid()))faceDraw()});
/* a picture of one's own: its middle, a square, 256 points, turned as the camera says; a clear ground becomes the plain figure's grey */
async function faceOwn(p){let v=node(p);if(typeof hdSmallRef=='function'&&hdSmallRef(v)!=null){await hdFill(p);v=node(p)}
 const b=typeof isDlRef=='function'&&isDlRef(v)?await(await fetch(await dlLink(v))).blob():xpickFileOf(p);if(!b||b.size>64*1048576)throw 0;
 const u=URL.createObjectURL(new Blob([b],{type:MIMEX[ext(p.at(-1))]||b.type})),im=new Image();
 try{await new Promise((y,n)=>{im.onload=y;im.onerror=n;im.src=u});const w=im.naturalWidth,h=im.naturalHeight,s=Math.min(w,h);if(!s)throw 0;
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#64748b';g.fillRect(0,0,256,256);g.imageSmoothingQuality='high';g.drawImage(im,(w-s)/2,(h-s)/2,s,s,0,0,256,256);return c.toDataURL('image/jpeg',.9)}finally{URL.revokeObjectURL(u)}}
const FACE_BAD='This file is not a picture Rudolf OS can show.';
function psFace(c,W){const off=!USER||USER.r=='guest';
 c.innerHTML=ttUi`<h3>Account picture</h3><div class='fcnow'><span class='fcp'></span><div><div class='fcn'></div><div class='msg fcw'></div></div></div><h4 class='sh4'>Choose a picture</h4><div class='fcg' role='group' aria-label='Choose a picture'></div><h4 class='sh4'>Your own</h4><div class='rmrow' style='justify-content:flex-start'><button class='fco'>Choose from your files…</button></div><p class='msg fcm'></p><p class='msg'>It is shown on the lock screen, in the Start menu and in User Settings. Anyone at this computer can see it while your account is locked, so it is kept outside your encrypted files.</p>`;
 const q=s=>c.querySelector(s),say=t=>{q('.fcm').textContent=t||''};
 const draw=()=>{const s=off?'':faceSrc(uid()),v=off?'':ld(faceK(uid()),''),cur=!s?'':v.startsWith('p:')?v.slice(2):'own';const b=q('.fcp');b.replaceChildren();
  const m=document.createElement(s?'img':'span');m.className='fcbig';if(s){m.alt='';m.src=s}else m.textContent='👤';b.appendChild(m);
  q('.fcn').textContent=USER?USER.n:'';q('.fcw').textContent=off?'A guest has no picture.':cur=='own'?'Your own picture':cur?FACES.find(f=>f[0]==cur)[1]:'The plain picture';
  c.querySelectorAll('.fcb').forEach(x=>{const on=x.dataset.f==cur;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})};
 [['','Plain'],...FACES].forEach(([k,n])=>{const b=document.createElement('button');b.type='button';b.className='fcb';b.dataset.f=k;b.title=n;b.setAttribute('aria-label',n);b.disabled=off;
  if(k){const m=document.createElement('img');m.alt='';m.src='/lib/faces/'+k+'.png';b.appendChild(m)}else b.textContent='👤';b.onclick=()=>{say(faceSet(k&&'p:'+k)?'':'The picture could not be kept.');draw()};q('.fcg').appendChild(b)});
 q('.fco').disabled=off;q('.fco').onclick=async()=>{say('');const r=await explorerPick({mode:'open',types:[['Pictures',['PNG','JPG','JPEG','GIF','WEBP','BMP']]],who:'Personalize',title:'Choose a picture'});if(!r||!r[0])return;
  let v='';try{v=await faceOwn(r[0])}catch(e){return say(FACE_BAD)}say(faceSet(v)?'':'The picture could not be kept.');draw()};
 draw()}
