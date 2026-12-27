/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 10): a ZIP protected by a password, said as such.
   In the page JSZip refuses one whole ("Encrypted zip are not supported"), so Archive Manager said "This archive could not be read."
   and File Explorer's Extract here "This ZIP file could not be read."; on the disk BusyBox's unzip stopped at its first encrypted file
   (dlzip.sh now reads the same flag first: zlocked). Now the flag is read from the ZIP's own central directory (bit 0 of each entry's
   flags; ZIP64's too) and said at once, in dlzip.sh's words: "This archive is protected by a password. Rudolf OS cannot open
   password-protected ZIP files yet." Archive Manager still lists what it holds (the names and sizes are not encrypted), with nothing
   offered for extraction. Opening one with its password is the item's second half (the password to dlzip.sh in its request file).
   The names are untrusted text: they are only ever shown as text (Archive Manager's draw sets textContent). Nothing here writes. */
window.__ziplock165=1;
const ZIP_LOCK_DIR_MAX=64*1048576;   /* (at most this much central directory is read, as dlzip.sh) */
/* the sentence: every file, or how many of them */
const zipLockSay=(l,f)=>`This archive is protected by a password${l<f?` (${l.toLocaleString()} of its ${f.toLocaleString()} files)`:''}. Rudolf OS cannot open password-protected ZIP files yet.`;
/* a Blob (or what dataToBlob takes) -> null when it is not a ZIP or none of it is encrypted; else its entries, as Archive Manager
   lists them ({name, size, csize, dir}), with .locked (how many are encrypted), .files and .say */
async function zipLocked(v){try{const b=v instanceof Blob?v:dataToBlob(v);if(!b||b.size<22)return null;
  const u8=async(a,n)=>new Uint8Array(await b.slice(a,a+n).arrayBuffer());
  const t=Math.min(b.size,65557),base=b.size-t,e=await u8(base,t),dv=x=>new DataView(x.buffer,x.byteOffset,x.byteLength);
  let p=e.length-22;for(;p>=0;p--)if(e[p]==80&&e[p+1]==75&&e[p+2]==5&&e[p+3]==6)break;if(p<0)return null;
  const E=dv(e);let cs=E.getUint32(p+12,true),co=E.getUint32(p+16,true);
  if(cs!=0xFFFFFFFF&&co!=0xFFFFFFFF&&E.getUint16(p+10,true)!=0xFFFF)co=base+p-cs;
  else{/* ZIP64: its locator just before the end record, then its own end record (just before the locator, or where it says) */
   if(p<20||!(e[p-20]==80&&e[p-19]==75&&e[p-18]==6&&e[p-17]==7))return null;const loc=base+p-20,said=Number(E.getBigUint64(p-12,true));let got=null;
   for(const at of [loc-56,said]){if(at<0)continue;const r=await u8(at,56);if(r.length==56&&r[0]==80&&r[1]==75&&r[2]==6&&r[3]==6){got=[at,dv(r)];break}}
   if(!got)return null;cs=Number(got[1].getBigUint64(40,true));co=got[0]==loc-56?got[0]-cs:Number(got[1].getBigUint64(48,true))}
  if(co<0||cs<=0)return null;const d=await u8(co,Math.min(cs,ZIP_LOCK_DIR_MAX)),D=dv(d),out=[];let l=0,f=0;
  for(let i=0;i+46<=d.length;){if(D.getUint32(i,true)!=0x02014b50)break;const fl=D.getUint16(i+8,true),nl=D.getUint16(i+28,true),el=D.getUint16(i+30,true),cl=D.getUint16(i+32,true);
   if(i+46+nl>d.length)break;const nb=d.subarray(i+46,i+46+nl);let name;
   /* (bit 11: the name is UTF-8; else it is the DOS code page, read as UTF-8 when it is valid UTF-8, as JSZip and unzip mostly do) */
   try{name=new TextDecoder('utf-8',{fatal:!(fl&0x800)}).decode(nb)}catch(x){name=new TextDecoder('windows-1252').decode(nb)}
   const dir=/\/$/.test(name);if(fl&1)l++;if(!dir)f++;
   if(out.length<20000){const sz=D.getUint32(i+24,true),cz=D.getUint32(i+20,true);out.push({name,size:dir||sz==0xFFFFFFFF?0:sz,csize:dir||cz==0xFFFFFFFF?0:cz,dir})};i+=46+nl+el+cl}
  if(!l)return null;out.locked=l;out.files=f;out.say=zipLockSay(l,f);return out}catch(x){return null}}
