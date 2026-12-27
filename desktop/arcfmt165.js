/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 9): archives other than ZIP open in Archive Manager.
   A .TAR opened in Notepad as its bytes, though Archive Manager's Open… listed it (files25.js openPath sent only ZIP, and RAR and 7-Zip
   where rudolfd is, to it); .TAR.GZ, .TGZ, .GZ, .TAR.XZ, .BZ2, .ZST opened in Notepad too, and so did .RAR and .7Z in the browser-only
   version. Now every archive goes to Archive Manager (openPath, Open with, a file kept on the disk: dl27.js dlOpen, Archive Manager's
   own Open…):
   - TAR, TAR.GZ, TGZ and GZ are read in the page: a gzip by the browser's own DecompressionStream('gzip') (no new software), counting what
     comes out and stopping, nothing kept, past what the page may unpack (files25.js ZIP_UNPACK_MAX, as a ZIP: track A2 item 2); then a TAR
     by tarEntries (apps25a.js: `..`, absolute names and links refused or left out, track A2 item 3). A .GZ that holds a TAR (its ustar
     mark) is listed as the TAR; any other .GZ is one file, named as the archive without its .gz, and Extract puts it beside the archive.
     One kept on the disk is read through its link, up to the same limit (as a TAR was);
   - TAR.XZ, XZ, BZ2, ZST, LZMA and LZ, which the page has no reader for: a plain sentence, and a Linux app that opens the type offered
     when one is installed (Open with's own entry). RAR and 7-Zip go to Archive Manager everywhere now: rudolfd reads them on the disk
     (dlzip61.js), and without it Archive Manager says where they open (DLZ_NO).
   The archive's names are untrusted: a TAR's go through tarEntries and arcPlace as before; a lone .gz's name is the archive's own. */
window.__arcfmt165=1;
const ARC_GZ=/\.(TAR\.GZ|TGZ|GZ)$/i;
/* the types the page has no reader for, and what each is called in the sentence */
const ARC_NO=[[/\.(TAR\.XZ|TXZ)$/i,'.tar.xz'],[/\.XZ$/i,'.xz'],[/\.(TAR\.BZ2|TBZ2?|TB2)$/i,'.tar.bz2'],[/\.BZ2$/i,'.bz2'],
 [/\.(TAR\.ZST|TZST)$/i,'.tar.zst'],[/\.ZST$/i,'.zst'],[/\.(TAR\.LZMA|TLZ)$/i,'.tar.lzma'],[/\.LZMA$/i,'.lzma'],[/\.(TAR\.LZ)$/i,'.tar.lz'],[/\.LZ$/i,'.lz']];
/* an extension (base_v24.html ext: the last one, in capitals) that is an archive Archive Manager now takes, besides ZIP */
const arcExt=e=>/^(TAR|TGZ|GZ|TXZ|XZ|TBZ2?|TB2|BZ2|TZST|ZST|TLZ|LZMA|LZ|RAR|7Z)$/.test(String(e||''));
/* a name -> 'zip', 'tar', 'tgz', 'gz', 'disk' (RAR and 7-Zip: dlzip61.js's archiveApp reads them on the disk, or says, without rudolfd,
   where they open: DLZ_NO), {no:'.xz'} (said, not read), or null */
function arcKindOf(name){const n=String(name||'');
 if(/\.ZIP$/i.test(n))return 'zip';if(/\.(RAR|7Z)$/i.test(n))return 'disk';
 if(/\.TAR$/i.test(n))return 'tar';if(/\.(TAR\.GZ|TGZ)$/i.test(n))return 'tgz';if(/\.GZ$/i.test(n))return 'gz';
 for(const[re,w]of ARC_NO)if(re.test(n))return {no:w};return null}
/* the name an archive's files are extracted under: the archive's, without its archive extension ("notes.tar.gz" -> "notes") */
const arcBase=name=>String(name||'').replace(/\.(ZIP|TAR|TAR\.GZ|TGZ|GZ|RAR|7Z)$/i,'')||String(name||'');
/* the sentence for a type the page does not read, and the Linux app that opens it, when one is installed (openersFor: its entry in
   Open with, which for a file kept on the disk runs it on the file where it is, dl27.js dlLxOpen) */
function arcNoErr(k,p){const lx=(()=>{try{return openersFor(p).find(o=>String(o[0]).startsWith('lx:'))||null}catch(e){return null}})();
 const e=tarErr(`Rudolf OS cannot open ${k.no} archives yet. `+(lx?`${lx[1]}, a Linux app, can open it:`:'A Linux app that opens them can: App Store › Linux apps.'));
 e.lx=lx;return e}
/* the button that opens it in that Linux app, after the sentence */
function arcOffer(W,stat,lx,p){if(!lx||!stat)return;const b=document.createElement('button');b.className='arclx';b.textContent='Open with '+lx[1];b.style.marginLeft='8px';
 b.onclick=()=>{try{W&&W.close()}catch(e){}lx[4]?lx[4](p):openPathDefault(p)};stat.appendChild(b)}
/* a gzip's bytes unpacked, never more than ZIP_UNPACK_MAX of them. A gzip may be several members one after another (`cat a.gz b.gz`, as
   gunzip reads them), and may have zeros after its end (as some tools pad it); DecompressionStream reads one member and stops with an
   error at anything after it (Chromium after giving the member's bytes, WebKit before), saying not where the member ended. So when the
   whole does not read, each place a member could end is tried, in order: before the next gzip mark (1f 8b 08), or where only zeros are
   left; a part that reads whole (the browser checks its CRC-32) and whose last 4 bytes are its own size (the trailer's ISIZE) is a member.
   None: damaged, nothing read. (At most 16 places a member, and 4 times ZIP_UNPACK_MAX unpacked in all the tries: an archive made to be
   tried at a thousand places must not hold the desktop.) */
const arcU32=(u,k)=>(u[k]|u[k+1]<<8|u[k+2]<<16|u[k+3]<<24)>>>0;
async function arcGunzip(u,nm){
 if(u.length<18||u[0]!=0x1f||u[1]!=0x8b)throw tarErr(nm+' is not a gzip archive, or it is damaged, so it is not opened.');
 if(typeof DecompressionStream!='function')throw tarErr('This browser cannot unpack '+nm+'. A Linux app that opens .gz archives can: App Store › Linux apps.');
 const dmg=()=>tarErr(nm+' is damaged, so it is not opened.'),all=[];let total=0,at=0,work=0;
 /* one try: {parts,n} when m reads whole as one member, null when it does not */
 const one=async m=>{const rd=new Blob([m]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let n=0;
  try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.length;work+=value.length;
    if(work>4*ZIP_UNPACK_MAX){try{rd.cancel()}catch(e){}throw dmg()}
    if(total+n>ZIP_UNPACK_MAX){try{rd.cancel()}catch(e){}const t=tarErr(`${nm} unpacks to more than ${fmtB(ZIP_UNPACK_MAX)}, more than Archive Manager can open here. Nothing was read.`);t.bomb=true;throw t}parts.push(value)}}
  catch(e){if(e.bomb||e.tar)throw e;return null}return m.length>=18&&arcU32(m,m.length-4)===n%4294967296?{parts,n}:null};
 while(at<u.length){const m=u.subarray(at);if(m.length<18||m[0]!=0x1f||m[1]!=0x8b||m[2]!=8)throw dmg();
  let r=await one(m),end=m.length;
  if(!r){let z=m.length;while(z>0&&!m[z-1])z--;const ends=[];
   for(let k=18;k<m.length-2;k++)if(m[k]==0x1f&&m[k+1]==0x8b&&m[k+2]==8)ends.push(k);
   for(let k=Math.max(18,z);k<=Math.min(z+4,m.length-1);k++)ends.push(k);
   ends.sort((a,b)=>a-b);for(const k of ends.slice(0,16)){r=await one(m.subarray(0,k));if(r){end=k;break}}
   if(!r)throw dmg();
   if(end>=z){all.push(...r.parts);total+=r.n;break}}   /* (only zeros after it: the end, as gunzip ignores them) */
  all.push(...r.parts);total+=r.n;at+=end}
 const out=new Uint8Array(total);let o=0;for(const x of all){out.set(x,o);o+=x.length}return out}
/* a TAR's mark (ustar, GNU's and pax's alike) in the first header */
const arcIsTar=u=>u.length>=512&&u[257]==0x75&&u[258]==0x73&&u[259]==0x74&&u[260]==0x61&&u[261]==0x72;
/* the entries of a TAR, TAR.GZ, TGZ or GZ (as tarEntries gives them: name, size, dir, data; .skipped; .one for a lone .gz), or an error
   with .tar (its message is said as it is) */
async function arcRead(p,v,k){const nm=p.at(-1);if(k&&k.no)throw arcNoErr(k,p);
 if(zipIsRef(v)&&zipSizeOf(v)>ZIP_UNPACK_MAX)throw tarErr(nm+' is '+fmtB(zipSizeOf(v))+', more than the '+fmtB(ZIP_UNPACK_MAX)+' Archive Manager can open here.');
 let u=new Uint8Array(await new Blob([await zipBytesOf(v,nm)]).arrayBuffer());
 if(k=='tgz'||k=='gz')u=await arcGunzip(u,nm);
 if(k=='gz'&&!arcIsTar(u)){const one=String(nm).replace(/\.gz$/i,'').replace(/[\/\\]/g,'_')||'FILE',l=[{name:one,size:u.length,dir:false,data:u}];l.skipped=0;l.one=true;return l}
 return tarEntries(u)}
