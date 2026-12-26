/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 4b; docs/plan-1.6.4.md, track A2 items 19 and 18): true dates, and a small file drawn as a file.
   19: "Modified" was when the page first saw a file (core25.js metaScan, Date.now()), and a folder had none. For an account whose files are
   on the disk the disk's own date is known: rudolfd gives every entry of home/tree and home/list its "m", and a file's version ("v", kept in
   the snapshot as ver, and given back by every home/write) is "seconds.nanoseconds-size" of its last change. So:
   - a file of the home whose value in the page is the one the snapshot holds (written to, or read from, the disk as it is) is dated by
     that version: the disk's mtime, the same Linux apps and `ls -l` show. A change of the page's own not yet written keeps metaScan's
     date (the moment of the change), as before;
   - a folder of the home is dated by its "m" from the listing that brought it (kept per folder object, so a rename or a move keeps it,
     as the disk does), brought up to date by each re-read of it (home56.js hdRefresh);
   - Guest, an account kept in the browser's storage and the browser-only version keep metaScan's dates: they are all there is.
   18: a small file of the home kept as a reference until it is opened (past the first 400 read at sign-in, and in every folder read when
   it is opened) was drawn as 💽 "… · on the disk", how the page keeps it and nothing about the file. It is drawn by its name and type, as
   a file read; 💽 "on the disk" stays for what opens read-only (over 1.5 MB, and Games' files over 64 KB: home56.js hdLarge).
   Nothing here reads or writes a file. */
const DSK_DM=new WeakMap();   /* (a folder of the page -> its "m" on the disk, ms) */
/* a folder object's date from a listing's entry i (home56.js calls it wherever a folder comes from the disk) */
function hdDm(o,i){if(o&&typeof o=='object'&&i&&+i.m>0)DSK_DM.set(o,+i.m);return o}
/* a version "1766750000.123456789-512" -> its time in ms (null when it is not one) */
function dskVerM(ver){if(typeof ver!='string')return null;const k=ver.indexOf('-');const t=Number(k<0?ver:ver.slice(0,k));return t>0&&Number.isFinite(t)?Math.floor(t*1000):null}
/* the disk's own date of a path of the page, or null when the page cannot know it (then metaScan's stands) */
function dskM(path){try{if(!Array.isArray(path)||path[0]!=='C:'||path[1]!=='USERS'||path.length<3)return null;
  let v=fs,h=null;const own=Object.prototype.hasOwnProperty;
  for(let i=0;i<path.length;i++){if(!isDir(v)||!own.call(v,path[i]))return null;v=v[path[i]];if(i==2)h=v}
  if(isDir(v)){const m=DSK_DM.get(v);return m>0?m:null}
  if(typeof v!='string'||path.length<4||h!==HOME||typeof hdOn!='function'||!hdOn())return null;   /* (a file: the signed-in account's home alone has a snapshot) */
  const s=HD.snap.get(hdRel(path.slice(3)));return s&&!s.d&&s.v===v?dskVerM(s.ver):null}catch(e){return null}}
/* fileMeta's answer with the disk's date in it (core25.js) */
function dskMeta(path,e){const d=dskM(path);if(d==null)return e;return e?Object.assign({},e,{m:d}):{m:d}}
/* a reference File Explorer draws as a file: a small file of the home (opened in place, as any file read) */
function fRefSmall(v){try{return typeof hdSmallRef=='function'&&hdSmallRef(v)!=null}catch(e){return false}}
