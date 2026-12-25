/* ===== Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): a new password is at least 8 characters =====
   The account's file key is sealed with a key made from its password, so a short one is the weakest part of a stolen disk. Every
   place that sets a password asks here: the setup (a11y25.js), User Settings' new password and new account (base_v24.html
   usrApplyCore, also for the native Settings), an administrator's reset (acct50.js) and Debian's (term26.js).
   - pwChars counts as a person counts: an accented letter, a Korean syllable, a flag or an emoji made of several parts is one.
   - pwNew(pw) makes the hash AND shows both to rudolfd (accounts/newpw), which measures the password itself and keeps no change to
     an account's password it has not measured (rudolfd-fresh.inc). {h} or {e: why not}, nothing changed.
   - pwHintUI(input, mask, name): a plain word on its strength under the box as it is typed, from its length and variety only:
     worked out here, nothing looked up or sent.
   Only for a NEW password: signing in, unlocking and the administrator's prompt never measure one (pwCheck), so an account whose
   password is shorter goes on as before and is never made to change it.
   The same rules in C for rudolfd and the native Settings: iso/sys/rudolf-pwlen.h. Tests: iso/qt/host/pwlen165_t.sh (both, the same
   list), iso/qt/shell2/pwlen165_t.js, iso/qt/host/fresh164_t.sh. ===== */
window.__pwlen65=1;
const PW_MIN=8,PW_SHORT='Use a password of at least 8 characters.';
const PW_SAY=['Too short: at least 8 characters.','Weak: easy to guess. Longer is better: try three or four words.','Fair. Another word or a few more letters would make it stronger.','Good.','Strong.'];
function pwSplit(s){const a=[];let flag=false,was=0;
 for(const ch of String(s==null?'':s)){const c=ch.codePointAt(0);
  let joined=a.length>0&&(/\p{M}/u.test(ch)||c==0x200c||c==0x200d||(c>=0x1f3fb&&c<=0x1f3ff)||(c>=0xe0020&&c<=0xe007f)||(c>=0x1160&&c<=0x11ff)||(c>=0xd7b0&&c<=0xd7fb)||(was==0x200d&&c>=0x2190));
  if(c>=0x1f1e6&&c<=0x1f1ff){flag=!flag;if(!flag&&a.length)joined=true}else flag=false;
  if(!joined)a.push(ch);was=c}
 return a}   /* (each character's own code point, its parts left out) */
const pwChars=s=>pwSplit(s).length;
const pwLong=s=>pwChars(s)>=PW_MIN;
/* 0 too short, 1 weak, 2 fair, 3 good, 4 strong (rudolf-pwlen.h pw_hint, the same steps) */
const PW_WORDS=['password','passwort','passord','contrasena','senha','motdepasse','rudolf','admin','welcome','letmein','iloveyou','dragon','monkey','secret','login'],PW_KEYS=['qwertyuiop','asdfghjkl','zxcvbnm','qwertz','azerty'];
function pwHint(s,name){if(!pwLong(s))return 0;
 const low=c=>c.replace(/[A-Z]/,x=>x.toLowerCase()),a=pwSplit(s).slice(0,256),l=a.map(low),kinds=new Set(a.map(c=>/[a-z]/.test(c)?1:/[A-Z]/.test(c)?2:/[0-9]/.test(c)?4:c.codePointAt(0)<128?8:16));
 const ws=PW_WORDS.concat(/^[\x20-\x7e]{3,}$/.test(name||'')?[[...name].map(low).join('')]:[]),at=(i,w)=>[...w].every((x,k)=>l[i+k]===x);
 let len=0,row=false;
 for(let i=0;i<a.length;){const w=ws.find(w=>at(i,w));if(w){len++;i+=w.length;row=false;continue}
  let on=false,same=false;
  if(i){const c=l[i].codePointAt(0),b=l[i-1].codePointAt(0);same=c==b;on=c==b+1||c+1==b||PW_KEYS.some(k=>{const x=k.indexOf(l[i-1]);return x>=0&&(k[x+1]===l[i]||(x>0&&k[x-1]===l[i]))})}
  if(!same&&!(on&&row))len++;row=on;i++}
 const p=len+2*(kinds.size-1);return len<6||new Set(a).size<5||p<10?1:p<14?2:p<18?3:4}
/* a new password's hash, measured by rudolfd too. own: the account's name, when it is not a new password but the one it has moved from
   the page's older hash (core25.js pwCheck): any length. A rudolfd from before this rule (404) has nothing to say. */
async function pwNew(pw,own){if(own==null&&!pwLong(pw))return{e:PW_SHORT};
 const h=await pwMake(pw);if(!RD)return{h};
 try{await rd('accounts/newpw',{method:'POST',body:JSON.stringify(own==null?{h,p:pw}:{h,p:pw,own}),noFresh:1})}
 catch(e){if(!(e&&e.status==404))return{e:(e&&e.message)||'The new password could not be checked.',refused:!!(e&&e.status==400)}}
 return{h}}
function pwHintUI(inp,mask,name){let to=0;const d=document.createElement('div');d.className='pwhint';d.id=(inp.id||'pw'+Math.random().toString(36).slice(2,8))+'-h';d.setAttribute('role','status');d.hidden=true;inp.after(d);
 const say=()=>{const v=mask.get();d.hidden=!v;if(!v){d.textContent='';delete d.dataset.h;inp.removeAttribute('aria-describedby');return}const h=pwHint(v,typeof name=='function'?name():name);if(d.dataset.h!==String(h)){d.dataset.h=h;d.textContent=PW_SAY[h];if(S.sr){clearTimeout(to);to=setTimeout(()=>{if(d.isConnected&&!d.hidden)srSpeak(d.textContent)},900)}}   /* (Rudolf's screen reader: said once typing rests) */
  inp.setAttribute('aria-describedby',d.id)};
 inp.addEventListener('input',say);const c=mask.clear;mask.clear=()=>{c();say()};return d}
