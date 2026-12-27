/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, the second half): a name that is there already, on everything that is not a move or a copy within the
   account's own files: a drive, a share, a phone, a cloud, the Games folder (from and to the account's files, and between two of them), and
   Upload. The question is xsame165.js's (rpAsk); this is what it is asked about and how an old file is replaced there.
   - rrAsk (xfer61.js's xfRun calls it before anything is written): what is there already, as rudolfd lists it. A name that differs only in its
     case is asked about where the drive sees no difference (FAT, NTFS: rudolfd is asked whether the other spelling is there too). A folder
     that is the same folder by another way to it (a link, "Home" among the places) is not copied onto itself.
   - PEOPLE'S FILES (rrDo; the plan's item 7 g). The new file is written beside the old one under a name nothing has, "NAME (new xxxx).ext", and
     its SHA-256 compared with the source's (not known: not replaced); the folder is read once more, and both must be what the question showed;
     the old one goes to the Trash of its place (fs/trash: rudolfd says which places have one), or, where there is none, is renamed to
     "NAME (old xxxx).ext"; the new one is renamed to the name; if it cannot be, the old one goes back. Only then is an old one without a
     Trash deleted, and only when it is still the file the question showed. A move takes its original away last; on one drive the file itself is
     renamed to the name, and nothing is copied. No request of these goes over a file: rudolfd refuses a rename onto a name that is taken.
     Stopped anywhere, by whatever: the old file is at its name, in the Trash, or beside it under a name that says what it is.
   - Into the account's files: the new one is put beside, saved and checked on the disk, and then takes the old one's place as within the home
     (rpDisk, rpMem).
   - Undo (rrUndo) puts the new one into the Trash, or back where it came from (a move on one drive; a folder that was taken away because the
     merge had emptied it is made again first), then the old one out of the Trash.
   Names of files are other people's words: each goes into a request encoded, and into the page as text. */
const RR_ROWS=`There is no Trash here: the old file is gone for good.|Aquí no hay Papelera: el archivo antiguo se pierde para siempre.|Aqui não há Lixeira: o arquivo antigo se perde para sempre.|Pas de Corbeille ici : l’ancien fichier est perdu pour de bon.|Hier gibt es keinen Papierkorb: Die alte Datei ist endgültig weg.|Здесь нет Корзины: старый файл исчезнет навсегда.|此处没有回收站：旧文件将永久消失。|ここにゴミ箱はありません。古いファイルは完全に消えます。|여기에는 휴지통이 없습니다. 이전 파일은 영구히 사라집니다.
{n} replaced, the old ones are gone|{n} reemplazados; los antiguos ya no existen|{n} substituídos; os antigos não existem mais|{n} remplacés, les anciens ont disparu|{n} ersetzt, die alten sind weg|Заменено: {n}, старых больше нет|已替换 {n} 个，旧文件已不存在|{n} 個を置き換え、古いものはもうありません|{n}개 바뀜, 이전 항목은 더 이상 없음
it could not be checked|no se pudo comprobar|não foi possível verificar|il n’a pas pu être vérifié|sie konnte nicht geprüft werden|его не удалось проверить|无法核对|確認できませんでした|확인할 수 없음
the original could not be removed|no se pudo quitar el original|não foi possível remover o original|l’original n’a pas pu être retiré|das Original konnte nicht entfernt werden|оригинал не удалось удалить|无法移除原文件|元のファイルを削除できませんでした|원본을 제거할 수 없음
The old file is still there, beside the new one: {w}|El archivo antiguo sigue ahí, junto al nuevo: {w}|O arquivo antigo ainda está lá, ao lado do novo: {w}|L’ancien fichier est toujours là, à côté du nouveau : {w}|Die alte Datei ist noch da, neben der neuen: {w}|Старый файл остался рядом с новым: {w}|旧文件仍在新文件旁边：{w}|古いファイルは新しいものの隣に残っています: {w}|이전 파일이 새 파일 옆에 남아 있습니다: {w}
the old file is beside it: {n}|el archivo antiguo está al lado: {n}|o arquivo antigo está ao lado: {n}|l’ancien fichier est à côté : {n}|die alte Datei liegt daneben: {n}|старый файл рядом: {n}|旧文件在旁边：{n}|古いファイルは隣にあります: {n}|이전 파일은 옆에 있음: {n}
Undone. The old files are back, the new ones are in the Trash.|Deshecho. Los archivos antiguos han vuelto; los nuevos están en la Papelera.|Desfeito. Os arquivos antigos voltaram; os novos estão na Lixeira.|Annulé. Les anciens fichiers sont de retour, les nouveaux sont dans la Corbeille.|Rückgängig gemacht. Die alten Dateien sind wieder da, die neuen im Papierkorb.|Отменено. Старые файлы возвращены, новые в Корзине.|已撤销。旧文件已恢复，新文件在回收站中。|元に戻しました。古いファイルが戻り、新しいものはゴミ箱にあります。|실행을 취소했습니다. 이전 파일이 돌아왔고 새 파일은 휴지통에 있습니다.`;
RR_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
/* ---------- rudolfd's answers, never guessed ---------- */
const rrE=encodeURIComponent,rrUp=p=>p.replace(/\/[^/]*$/,'')||'/',rrNo=()=>({why:'the system did not answer'});
/* is P there (a file, a folder, a link itself; fs/trash's GET only looks): true, false, null when it is not known */
async function rrThere(p,tries){for(let k=0;k<(tries||3);k++){const r=await trdReq('fs/trash?path='+rrE(p));if(r.status==404)return false;if(r.j.ok&&typeof r.j.trash=='boolean')return true;if(r.status)return null;if(k+1<(tries||3))await new Promise(w=>setTimeout(w,500))}return null}
const rrWhy=t=>trdSay(t).replace(/\.$/,'');
/* A renamed to B: null once it is so, also when only the answer was lost; else {why, unsure} */
async function rrMv(a,b){const r=await trdReq('fs/move?from='+rrE(a)+'&to='+rrE(b),1);if(r.j.ok)return null;if(r.status)return{why:rrWhy(r.j.error)};
 const x=await rrThere(a),y=await rrThere(b);return x===false&&y===true?null:Object.assign(rrNo(),{unsure:x===null||y===null})}
async function rrRm(p){const r=await trdReq('fs/delete?path='+rrE(p),1);if(r.j.ok||r.status==404)return true;return!r.status&&await rrThere(p)===false}
/* P into the Trash of its place: {ent}, or {why, unsure}. The answer lost: looked for in the Trash's own list */
async function rrTrash(p){const t0=Date.now(),r=await trdReq('fs/trash?path='+rrE(p),1);if(r.j.ok)return{ent:{trash:r.j.trash,name:r.j.name,path:r.j.path}};if(r.status)return{why:rrWhy(r.j.error)};
 const th=await rrThere(p);if(th===true)return rrNo();if(th===false){const l=await trdReq('fs/trash-list'),n=p.split('/').pop(),e=l.j.ok&&(l.j.items||[]).filter(x=>String(x.path).split('/').pop()==n&&(x.path==p||+x.deleted>=t0-3000)).sort((a,b)=>(+b.deleted||0)-(+a.deleted||0))[0];if(e)return{ent:{trash:e.trash,name:e.name,path:e.path}}}
 return Object.assign(rrNo(),{unsure:true})}
/* out of the Trash again, to TO: '' or why not */
async function rrBack(e,to){const r=await trdReq('fs/trash-restore?trash='+rrE(e.trash)+'&name='+rrE(e.name)+'&to='+rrE(to),1);if(r.j.ok)return'';if(r.status)return rrWhy(r.j.error);return await rrThere(to)===true?'':'the system did not answer'}
/* a name nothing has, that says what it is: "a (new k3f9).txt" */
function rrTmp(n,w){const m=/^(.+?)(\.[^.]{1,20})?$/.exec(n),t=' ('+w+' '+Math.random().toString(36).slice(2,8).padEnd(6,'0')+')'+(m[2]||'');let b=[...m[1]];while(new TextEncoder().encode(b.join('')+t).length>220)b.pop();return b.join('')+t}
/* ---------- what is there already ---------- */
/* a folder's names: {has(name) → what is there, or undefined}; null: it could not be read */
async function rrNames(to,R){if(!R){if(!await rpRead(to))return null;const d=node(to);return{it:n=>rpOwn(d,n)?{n}:undefined,low:()=>[]}}
 const l=await xfRList(to);if(!l)return null;const m=new Map(l.map(x=>[x.name,x]));let lw=null;
 return{it:n=>m.get(n),low:n=>{if(!lw){lw=new Map();for(const x of l){const k=x.name.toLowerCase();(lw.get(k)||lw.set(k,[]).get(k)).push(x)}}return lw.get(n.toLowerCase())||[]}}}
/* the entry of that folder S would meet under its name there: its own name, the name it would be written under, or, where the drive says it is
   the same, one that differs in its case only */
async function rrFind(L,to,own,as,R){const a=L.it(own)||L.it(as);if(a||!R)return a;const c=L.low(own);if(!c.length)c.push(...L.low(as));if(!c.length)return undefined;
 return await rrThere(xfRJoin(to,own))===true||as!==own&&await rrThere(xfRJoin(to,as))===true?c[0]:undefined}
/* a folder of the account's files as rudolfd's fs requests name it, or null */
function rrFs(p){const h=typeof hdOn=='function'&&hdOn()?hdHomeParts(rpC(p)):null;return h?HD_ROOT+HD.acct+(h.length?'/'+hdRel(h):''):null}
/* A and B the same folder, by two ways to it: a folder made in B for a moment is seen in A */
async function rrSame(a,b){if(!a||!b)return false;if(a===b)return true;const n='rudolf-check-'+Math.random().toString(36).slice(2,10),m=await trdReq('fs/mkdir?path='+rrE(xfRJoin(b,n)),1);if(!m.j.ok)return false;
 const t=await rrThere(xfRJoin(a,n));if(!await rrRm(xfRJoin(b,n)))await rrRm(xfRJoin(b,n));return t===true}
const rrLabel=(x,p)=>x.dest.remote&&p==x.dest.remote.root&&x.dest.remote.label||p.split('/').pop()||p;
/* one side of the question, of a drive's entry i in the folder DIR, or a file from outside */
const rrInfo=(i,dir,inn)=>({n:i.name,show:dir?xfRJoin(dir,i.name):i.name,in:inn||'',dir:!!i.dir,size:+i.size||0,m:+i.mtime||0,count:null});
/* the pair of source S (xfRun's) and what is there, E, in the folder TO. X: {dest, R, move} of this transfer */
async function rrPair(X,s,to,e){const R=X.R,x={src:s,to,no:'',fin:false},C=s.s=='C';if(C)x.s=s.p;else x.S=rrInfo(s,s.base,'');
 if(R)x.D=rrInfo({name:e.name,dir:e.dir,size:e.size,mtime:e.mtime},to,rrLabel(X,to));else x.d=[...to,e.n];
 const a=rpSide(x,'s'),b=rpSide(x,'d');x.k=a.dir&&b.dir?'dir':!a.dir&&!b.dir?'file':'mix';x.way=R?'R':rpWay(x.d,x.d);
 if(x.k=='mix')x.no='A file cannot replace a folder, nor a folder a file.';else if(e.bad||!x.way)x.no='What is there cannot be replaced from this account.';
 else if(x.k=='dir'){const f=C?rrFs(s.p):xfRJoin(s.base,s.name),t=R?xfRJoin(to,e.name):rrFs(x.d);
  if(f&&t&&((f+'/').startsWith(t+'/')||(t+'/').startsWith(f+'/')))x.no='One of these folders is inside the other.';else if(C&&rpPart(s.p)||!R&&rpPart(x.d))x.no='This folder is too large to be merged here.'}
 else if(R){if(!X.tr)X.tr=await trdAsk(xfRJoin(to,e.name));   /* (does this place have a Trash: rudolfd's to say, once a transfer) */
  if(X.tr.err||X.tr.ro)x.no='What is there cannot be replaced from this account.';else x.fin=!X.tr.trash}
 x.g=x.k+(x.no?'!':'')+(x.fin?'-':'');if(x.k=='file'){if(C)x.sw=rpLook(s.p);if(!R)x.dw=rpLook(x.d)}return x}
/* what is in a folder of the source, as xfRun's sources; what cannot be read: left */
async function rrKids(X,s){if(s.s=='C'){if(!await rpRead(s.p))throw new Error(pName(s.p)+': '+T_('it could not be read from the disk'));return Object.keys(node(s.p)).map(k=>({s:'C',p:[...s.p,k]}))}
 const b=xfRJoin(s.base,s.name),l=await xfRList(b);if(!l)throw new Error(s.name+': '+T_('it could not be read from the disk'));
 return l.filter(i=>{if(i.bad)X.left.push(s.name+'/'+i.name);return!i.bad}).map(i=>({s:'R',base:b,name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0}))}
const rrOwn=s=>s.s=='C'?s.p.at(-1):s.name;
const rrAs=(X,s,to)=>X.R?(s.s=='C'?xfRName(s.p.at(-1)):s.name):s.s=='C'?s.p.at(-1):xfCName(s.name,caseKept(to));
/* L of sources into the folder TO: what no name stands in the way of into X.plain, the pairs given back */
async function rrLook(X,L,to){const N=await rrNames(to,X.R),out=[],seen=new Set();if(!N)return null;
 for(const s of L){const e=await rrFind(N,to,rrOwn(s),rrAs(X,s,to),X.R),k=e&&(e.name||e.n);
  if(!e||seen.has(k)||!X.R&&(s.size||0)>XF_C_MAX){X.plain.push({s,to});continue}   /* (over 256 MB: left out by xfRun, which says so) */
  seen.add(k);out.push(await rrPair(X,s,to,e))}
 return out}
async function rrWalk(X,x){const to=X.R?xfRJoin(x.to,x.D.n):x.d,L=await rrLook(X,await rrKids(X,x.src),to);if(!L)throw new Error((X.R?x.D.n:pName(x.d))+': '+T_('it could not be read from the disk'));
 X.dirs.push({src:x.src,to});for(const y of L)if(y.k=='dir'&&!y.no)await rrWalk(X,y);else X.ask.push(y)}
/* before a transfer (xfRun): null: no name is there already, or it is not to be asked; {cancel}; else {plain, reps, dirs, skipped, left} */
async function rrAsk(srcs,dest,move,cx){const say=cx.say||(()=>{});
 if(typeof ONEAPP!='undefined'&&ONEAPP&&!OA.main)return null;   /* (Native's hidden page: a question in it would never be seen; both kept) */
 if(cx.open)return null;   /* (a drive's file opened by a double click: its copy in Downloads gets a name of its own, as ever) */
 if(cx.srcR&&cx.srcR.hid)return null;   /* (hidden files of the home, hid165.js, under names of their own: rudolfd gives no SHA-256 of one, so nothing is replaced by it) */
 const R=dest.s=='R',top=R?dest.path:dest.p,X={dest,R,move,plain:[],ask:[],dirs:[],left:[],tr:null},none=()=>{say(T_('Nothing was copied or moved.'));return{cancel:true}},who=USER;
 if(!R&&!await rpRead(top)){say(pName(top)+': '+T_('it could not be read from the disk'),true);return{cancel:true}}
 const P=await rrLook(X,srcs,top);if(!P||!P.length)return null;   /* (a folder that could not be read: xfRun says so) */
 /* the same folder by another way to it: nothing to do */
 const S=new Map(),tf=R?top:rrFs(top),pairs=[];
 for(const x of P){const f=x.src.s=='C'?rrFs(x.src.p.slice(0,-1)):x.src.s=='R'?x.src.base:null;
  if(f){if(!S.has(f))S.set(f,await rrSame(f,tf));if(S.get(f))continue}pairs.push(x)}
 if(!pairs.length&&!X.plain.length)return none();
 const D=pairs.filter(x=>x.k=='dir'),o={move,W:cx.W,undo:!!cx.undo};X.ask.push(...pairs.filter(x=>x.k!='dir'));
 if(D.length&&!await rpAsk(D,o))return none();
 try{const m=D.filter(x=>x.a=='rep');if(m.length)say(T_('Reading the folders…'));for(const x of m)await rrWalk(X,x)}catch(e){say(e.message,true);return{cancel:true}}
 if(X.ask.length&&!await rpAsk(X.ask,o))return none();
 if(USER!==who)return{cancel:true};
 const q={plain:X.plain,reps:[],dirs:X.dirs,skipped:0,left:X.left};
 for(const x of[...D,...X.ask]){if(x.a=='skip')q.skipped++;else if(x.a=='both')q.plain.push({s:x.src,to:x.to});else if(x.k=='file'){const s=x.src,a=rpSide(x,'s');
  x.f=s.s=='C'?{v:node(s.p),rel:a.n,parts:[],size:a.size,mtime:a.m}:s.s=='F'?{file:s.file,rel:s.name,parts:[],size:s.file.size,mtime:s.file.lastModified||0}:{src:xfRJoin(s.base,s.name),rel:s.name,parts:[],size:a.size,mtime:a.m};q.reps.push(x)}}
 return q}
/* the same byte for byte: by their SHA-256; up to 1 GB on a drive, 64 MB where every byte comes over a cable or a network */
async function rrAlike(x){const a=rpSide(x,'s'),b=rpSide(x,'d');if(a.size!==b.size||a.size>(x.fin?64*1048576:1073741824))return false;
 const h=async(w,o)=>{if(w=='s'&&x.src.s=='F')return a.size<=64*1048576?await xfSha(await x.src.file.arrayBuffer()):null;if(x[w=='s'?'S':'D'])return await xfRHash(o.show);const v=node(x[w]);if(typeof v!='string')return null;if(!isDlRef(v))return await xfSha(await xfCBytes(v));const r=hdRefRel(v);return r!=null?await rpHash(r):null};
 const[p,q]=await Promise.all([h('s',a),h('d',b)]);return!!p&&p===q}
/* ---------- replaced ---------- */
const rrStop=(x,j,e)=>{x.why=j.cancel||e&&e.name=='AbortError'?'stopped':e.message};
/* is the source's folder on the drive of the folder TO (a move there is a rename): tried with an empty folder, never with a file */
async function rrOne(C,x){const k=x.src.base+'\u0000'+x.to;if(!C.has(k))C.set(k,(async()=>{const n='rudolf-check-'+Math.random().toString(36).slice(2,10),a=xfRJoin(x.src.base,n),b=xfRJoin(x.to,n),m=await trdReq('fs/mkdir?path='+rrE(a),1);if(!m.j.ok)return false;
 const w=await rrMv(a,b);await rrRm(w?a:b);return!w})());return C.get(k)}
const rrIs=(i,o)=>!!i&&!i.dir&&!i.bad&&(+i.size||0)===o.size&&(+i.mtime||0)===o.m;
/* the folders L of a drive, read again: folder → (name → entry); a folder that cannot be read: null */
async function rrRead(L){const m=new Map();for(const d of new Set(L)){const l=await xfRList(d);m.set(d,l?new Map(l.map(i=>[i.name,i])):null)}return m}
const rrAt=(M,d,n)=>{const f=M.get(d);return f?f.get(n):undefined};
/* a batch replaced on a drive. Each gets .ok, or .why; .ent the Trash's entry, .w the new file as it is then */
async function rrPutR(B,move,j,C){const n=B.some(x=>x.fin)?1:4;
 /* 1, 2: the new file whole beside the old one, and checked */
 await rpEach(B,n,async x=>{await j.gate();if(j.cancel){x.why='stopped';return}x.o=xfRJoin(x.to,x.D.n);j.set(x.D.n);
  if(move&&x.f.src&&await rrOne(C,x)){x.direct=true;return}
  let got=0;x.tmp=xfRJoin(x.to,rrTmp(x.D.n,'new'));try{await xfToR(x.f,x.tmp,j,b=>{got+=b;j.bytes+=b;j.set()},2)}catch(e){rrStop(x,j,e);j.bytes+=Math.max(0,x.f.size-got)}});
 /* 3: looked at again */
 const M=await rrRead([...B.filter(x=>!x.why).map(x=>x.to),...B.filter(x=>!x.why&&x.f.src).map(x=>x.src.base)]);
 for(const x of B){if(x.why)continue;if(!M.get(x.to))x.why='the system did not answer';
  else if(!rrIs(rrAt(M,x.to,x.D.n),x.D)||(x.f.src?!rrIs(rrAt(M,x.src.base,x.src.name),x.S):x.src.s=='C'&&!rpStill(x.s,x.sw)))x.why='one of the two changed meanwhile'}
 await rpEach(B.filter(x=>!x.why),n,async x=>{if(j.cancel){x.why='stopped';return}
  /* 4: the old one away: into the Trash, or, without one, to a name of its own */
  if(x.fin){x.old=xfRJoin(x.to,rrTmp(x.D.n,'old'));const w=await rrMv(x.o,x.old);if(w){Object.assign(x,w);if(!w.unsure)x.old=null;return}}
  else{const t=await rrTrash(x.o);if(!t.ent){Object.assign(x,t);return}x.ent=t.ent}
  /* 5: the new one to its name; else the old one back */
  const w=await rrMv(x.direct?x.f.src:x.tmp,x.o);if(w){x.why=w.why;const b=x.fin?await rrMv(x.old,x.o):await rrBack(x.ent,x.o);if(b)x.away=true;else x.ent=x.old=null;return}
  x.ok=true;if(x.direct)j.bytes+=x.f.size;j.i++;j.set(x.D.n)});
 /* 6: read once more; an old one without a Trash goes now, when it is still the one the question showed */
 const Z=await rrRead(B.filter(x=>x.ok).map(x=>x.to));
 for(const x of B){if(!x.ok){if(x.tmp)await rrRm(x.tmp);continue}const i=rrAt(Z,x.to,x.D.n);x.w=i?{size:+i.size||0,m:+i.mtime||0}:null;
  if(x.fin&&!(rrIs(rrAt(Z,x.to,x.old.split('/').pop()),x.D)&&await rrRm(x.old)))x.stay=true}}
/* the new file that did not take the name taken away again, on the disk too (left to the save it would be kept in .Recovered for a week) */
async function rrPutBack(x,P){const k=x.t.at(-1),go=()=>{if(isDir(P)&&rpOwn(P,k))delete P[k]};if(x.way!='disk'||typeof hdOn!='function'||!hdOn())return go();
 const r=hdRel(hdHomeParts(rpC(x.t))),a=HD.acct;await rpChain(async()=>{if(HD.snap.has(r)){await rpRm(a,r);HD.snap.delete(r)}go()})}
/* a batch replaced in the account's files, from a drive or from outside */
async function rrPutC(B,j){for(const x of B){await j.gate();if(j.cancel){x.why='stopped';continue}const P=dirOf(x.d),n=x.d.at(-1);let got=0;j.set(pName(x.d));
  try{if(!isDir(P))throw new Error('its folder is not there any more');const v=await xfToVal(x.f,n,j,b=>{got+=b;j.bytes+=b;j.set()},2),h=x.way=='disk'?await xfSha(hdBytes(v)):1;if(!h)throw new Error('it could not be checked');
   const t=uniq(P,rrTmp(n,'new'));P[t]=v;x.t=[...x.d.slice(0,-1),t];x.sum=h;if(x.f.mtime>0&&typeof META=='object')META[pkey(['',...x.t])]={c:Date.now(),m:x.f.mtime,o:typeof uname=='function'?uname():''}}
  catch(e){rrStop(x,j,e);j.bytes+=Math.max(0,x.f.size-got)}}
 const L=B.filter(x=>!x.why),dk=L.filter(x=>x.way=='disk');
 if(dk.length){fsSave();await rpSettle();await rpEach(dk,4,async x=>{x.tw=rpLook(x.t);let h=null;try{h=await rpHash(hdRel(hdHomeParts(rpC(x.t))))}catch(e){x.why=e.status==404?'it is not saved on the disk yet':'it could not be checked'}if(!x.why&&h!==x.sum)x.why='it arrived changed'});
  const G=dk.filter(x=>!x.why).map(x=>({x,s:x.t,d:x.d,sw:x.tw,dw:x.dw}));
  if(G.length){const J={get cancel(){return j.cancel},set:n=>j.set(n),bytes:0,i:0};let er='';try{await rpDisk(G,true,J)}catch(e){er=e.message||String(e)}
   for(const g of G){const x=g.x;x.ok=!!g.ok;x.ent=g.ent;if(!g.ok){x.why=g.why||er||'the system did not answer';x.unsure=g.unsure;x.away=g.inTrash}}}}
 for(const x of L)if(x.way=='mem'){if(j.cancel){x.why='stopped';continue}const g={s:x.t,d:x.d,sw:rpLook(x.t),dw:x.dw};await rpMem(g,true);x.ok=!!g.ok;x.ent=g.ent;if(!g.ok)x.why=g.why}
 for(const x of B){if(x.t){const P=dirOf(x.t),k=pkey(['',...x.t]);if(typeof META=='object'&&META[k]){if(x.ok)META[pkey(['',...x.d])]=META[k];delete META[k]}if(!x.ok)await rrPutBack(x,P)}if(x.ok)j.i++}
 fsSave();await rpSettle();if(B.some(x=>x.away||x.unsure)&&typeof hdRefresh=='function')try{await hdRefresh()}catch(e){}}
/* what the question answered with Replace, after xfRun put the others where they go: q (rrAsk's), stop: that was stopped or failed, so nothing here
   is begun; did: how many files it was. → {msg, details, ok, stopped, n} */
async function rrDo(q,{dest,move,j,cx,stop,did}){const R=dest.s=='R',L=q.reps.filter(x=>!x.f.skip),kept=[],unw=[],m=[],det=[],C=new Map(),nm=x=>R?x.D.n:pName(x.d);
 if(stop)return{msg:'',details:[],ok:false,stopped:false,n:0};j.i=did;if(!R&&!j.before)j.before=async()=>{fsSave();await rpSettle()};   /* (item 8) */
 for(let a=0;a<L.length&&!j.cancel;){const B=[];let z=0;while(a<L.length&&B.length<32&&(!B.length||z+L[a].f.size<=64*1048576)){z+=L[a].f.size;B.push(L[a++])}
  if(R)await rrPutR(B,move,j,C);else await rrPutC(B,j);
  /* a move: the original goes last, and only where its copy has the name */
  if(move){let c=false;/* (into an account kept in the browser's storage: only once that is written, as xfRun does it) */const mem=R?[]:B.filter(x=>x.ok&&x.way=='mem'),wr=mem.length?await rpWritten(mem.map(x=>x.d)):null;
   for(const x of B){if(!x.ok||x.direct)continue;if(wr&&x.way=='mem'&&!wr(x.d)){unw.push(x);continue}if(x.src.s=='C'){const d=dirOf(x.s),k=x.s.at(-1);if(rpStill(x.s,x.sw)){delete d[k];c=true}else kept.push(x)}else if(!await rrRm(x.f.src))kept.push(x)}if(c)fsSave()}}
 /* a folder merged by a move: taken away when nothing is left in it (rudolfd deletes an empty folder only) */
 const hid=[],gone=[];if(move&&!j.cancel){for(const y of q.dirs.slice().reverse()){const s=y.src;
  if(s.s=='R'){const p=xfRJoin(s.base,s.name);if(await rrRm(p))gone.unshift(p);else{const l=await xfRList(p);if(l&&!l.length)hid.push(s.name)}continue}
  fsSave();await rpSettle();const v=node(s.p),P=dirOf(s.p);if(!isDir(v)||Object.keys(v).length||!isDir(P)||typeof hdUnread=='function'&&hdUnread(v))continue;
  if(!await rpBare(s.p)){hid.push(pName(s.p));continue}delete P[s.p.at(-1)];fsSave()}}
 const ok=L.filter(x=>x.ok),no=L.filter(x=>!x.ok&&x.why&&x.why!='stopped'),lost=no.filter(x=>x.away||x.unsure),safe=no.filter(x=>!x.away&&!x.unsure),W=x=>nm(x)+': '+T_(x.why),fin=ok.some(x=>x.fin),stay=ok.filter(x=>x.stay),cut=(l,s)=>l.slice(0,3).join(s||'; ')+(l.length>3?'…':'');
 const where=x=>x.away?(x.old?xlT('the old file is beside it: {n}',{n:x.old.split('/').pop()}):T_('the old file is in the Trash')):x.old?xlT('the old file is beside it: {n}',{n:x.old.split('/').pop()}):T_('the old file is where it was, or in the Trash');
 if(ok.length)m.push(xlT(fin?'{n} replaced, the old ones are gone':'{n} replaced, the old ones are in the Trash',{n:ok.length}));if(q.skipped)m.push(xlT('{n} skipped',{n:q.skipped}));
 let msg=m.length?m.join(' · ')+'.':'';const plus=t=>{msg+=(msg?' ':'')+t};
 if(j.cancel)plus(T_('Stopped. What was not reached is as it was.'));if(safe.length)plus(xlT('Not replaced, the old file is as it was: {w}',{w:cut(safe.map(W))}));
 const nd=[...lost.map(x=>W(x)+' ('+where(x)+')'),...kept.map(x=>nm(x)+': '+T_('the original could not be removed')),...unw.map(x=>xlT('The new files could not be saved yet, so the originals were kept: {w}',{w:nm(x)})),...q.left.map(n=>n+': '+T_('it could not be read from the disk'))];if(nd.length)plus(xlT('Not done: {w}',{w:cut(nd)}));
 if(stay.length)plus(xlT('The old file is still there, beside the new one: {w}',{w:cut(stay.map(x=>x.old.split('/').pop()),', ')}));
 if(hid.length)plus(xlT('Hidden files were not moved. They are still in the old folder: {w}',{w:cut(hid,', ')}));
 det.push(...no.map(W),...nd.slice(lost.length));
 const un=ok.filter(x=>x.ent);if(un.length&&cx.undo)cx.undo(R?{t:'rr',gone,L:un.map(x=>({o:x.o,n:x.D.n,ent:x.ent,from:x.direct?x.f.src:null,w:x.w}))}:{t:'rp',move:false,plain:[],dirs:[],rep:un.map(x=>({from:x.t,to:x.d,ent:x.ent,way:x.way,w:rpLook(x.d)}))});
 if(R&&L.some(x=>x.ent))trdChanged();
 return{msg,details:det,ok:!j.cancel&&!no.length&&!nd.length&&!stay.length&&!hid.length,stopped:!!j.cancel,n:ok.length}}
/* ---------- Undo on a drive ---------- */
/* cx: {say, sure(what changed) → promise of true or false, again()} (files25.js doUndo) */
async function rrUndo(op,cx){const L=op.L,left=[],bad=[],T=await trdReq('fs/trash-list'),has=e=>T.j.ok&&(T.j.items||[]).some(x=>x.trash==e.trash&&x.name==e.name);
 if(!T.j.ok){cx.say(rrWhy(T.j.error)+'.',true);return cx.again()}
 const G=L.filter(x=>T.j.truncated||has(x.ent)||!left.push(x.n)),M=await rrRead(G.map(x=>rrUp(x.o))),now=x=>rrAt(M,rrUp(x.o),x.n);
 const ch=G.filter(x=>!x.from&&now(x)&&!(x.w&&rrIs(now(x),x.w)));if(ch.length&&!await cx.sure(ch.map(x=>x.o)))return cx.again();
 /* the folders a merge took away, the outer one first: only those a file goes back into */
 const mk=[];for(const d of op.gone||[])if(G.some(x=>x.from&&x.from.startsWith(d+'/'))&&await rrThere(d)===false){const r=await trdReq('fs/mkdir?path='+rrE(d),1);if(r.j.ok||!r.status&&await rrThere(d)===true)mk.push(d)}
 let n=0,tr=0;for(const x of G){let e=null,back=false;
  if(await rrThere(x.o)!==false){if(x.from){const w=await rrMv(x.o,x.from);if(w){bad.push(x.n+': '+T_(w.why));continue}back=true}else{const t=await rrTrash(x.o);if(!t.ent){bad.push(x.n+': '+T_(t.why));continue}e=t.ent;tr++}}
  const w=await rrBack(x.ent,x.o);if(!w){n++;continue}bad.push(x.n+': '+T_(w));if(back)await rrMv(x.from,x.o);else if(e&&!await rrBack(e,x.o))tr--}
 for(const d of mk.reverse())await rrRm(d);   /* (one that got nothing back; rudolfd deletes an empty folder only) */
 await trdChanged();try{xfChanged()}catch(e){}
 let msg=n?T_(tr?'Undone. The old files are back, the new ones are in the Trash.':'Undone. The old files are back.'):'';if(left.length)msg+=(msg?' ':'')+xlT('Not undone, the old one is not in the Trash any more: {w}',{w:left.slice(0,3).join(', ')});if(bad.length)msg+=(msg?' ':'')+xlT('Not done: {w}',{w:bad.slice(0,3).join('; ')});
 cx.say(msg,!!(left.length||bad.length))}
/* ---------- Upload into the account's files ---------- */
/* files FL from outside into the folder TO: {skip: those uploadFiles leaves alone, reps, skipped}; null: Cancel. Not asked, both kept: what
   uploadFiles leaves out for its size, and games kept in the browser's storage */
async function rrUpAsk(fl,to,cx){const up={skip:new Set(),reps:[],skipped:0,cx};if(typeof ONEAPP!='undefined'&&ONEAPP&&!OA.main)return up;
 if(!await rpRead(to)){cx.say(pName(to)+': '+T_('it could not be read from the disk'),true);return null}
 const d=node(to),X={dest:{s:'C',p:to},R:false},L=[],seen=new Set();
 for(const f of fl){const nm=nameCut(caseName(to,f.name).replace(/[\\\/:*?"<>|]/g,'_'),{});if(f.size>64*1048576||f.size>1048576&&window.__mm&&mmBin(f.name)&&window.__rv||!rpOwn(d,nm)||seen.has(nm))continue;seen.add(nm);
  const x=await rrPair(X,{s:'F',file:f,name:f.name,size:f.size,mtime:f.lastModified||0},to,{n:nm});x.f={file:f,rel:f.name,parts:[],size:f.size,mtime:f.lastModified||0};L.push(x)}
 if(L.length&&!await rpAsk(L,{move:false,W:cx.W,undo:!!cx.undo})){cx.say(T_('Nothing was copied or moved.'));return null}
 for(const x of L){if(x.a=='both')continue;up.skip.add(x.f.file);if(x.a=='skip')up.skipped++;else up.reps.push(x)}return up}
/* ...and the ones to be replaced, after the others: {n, msg, bad} */
async function rrUpDo(up){if(!up.reps.length&&!up.skipped)return{n:0,msg:'',bad:false};const j=xfJob('copy',up.reps.length,{});j.N=up.reps.length;j.total=up.reps.reduce((a,x)=>a+x.f.size,0);
 const r=await rrDo({plain:[],reps:up.reps,dirs:[],skipped:up.skipped,left:[]},{dest:{s:'C'},move:false,j,cx:up.cx,stop:false,did:0});j.finish(r.ok,r.msg,r.details);return{n:r.n,msg:r.msg,bad:!r.ok}}
