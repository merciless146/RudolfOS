/* ===== 1.6.5 (spxh65, plan-1.6.5 Part 17 item 2b): SpreadsheetPro's links. A cell's own link is cell.ln={u,l,t}: u the
   address as an Excel file keeps it ('' for a place in this workbook), l the place (Sheet2!A1), t the ScreenTip. A link
   that a formula makes, HYPERLINK, is cell.hl, set by the engine each time the formula is worked out. Here: what an address is
   (spLinkKind), and the links of an .xlsx read and written. Following one is the window's (spro45.js): only on a click, never
   by itself. An address comes from a file: it is data, shown as text, and only the kinds below are ever opened. ===== */
const SP_LNMAX=65530,SP_LNLONG=8192;   /* Excel's own limit for one sheet; longer addresses are not taken in */
/* a link's parts as one text, the way HYPERLINK takes it */
const spLinkText=n=>n?(n.u||'')+(n.l?'#'+n.l:''):'';
/* a link from a file (.xlsx, .RSHEET) made safe to keep: texts only, none absurdly long; null: no link */
function spLinkOk(n){if(!n||typeof n!='object')return null;const o={};for(const k of['u','l','t']){const v=n[k];if(v==null||v==='')continue;if(typeof v!='string'||v.length>SP_LNLONG)return null;o[k]=v}if(!o.u&&!o.l)return null;if(o.t)o.t=o.t.slice(0,255);return o}
/* what an address is, and whether it can be opened from here: {k:'web',u,site,odd} {k:'mail',to,su} {k:'place',at} {k:'file',p:[…],up,abs}
   or {k:'no',why}. Characters that do not show, or that turn the reading direction, could make an address look like another one: refused */
function spLinkKind(t){const no=why=>({k:'no',why}),s=String(t??'').trim(),dec=x=>{try{return decodeURIComponent(x)}catch(e){return x}};
 if(!s)return no('This link has no address.');if(s.length>SP_LNLONG)return no('This address is too long.');if(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(s))return no('This address holds characters that do not show, so it is not opened.');
 if(s[0]=='#')return s.length>1?{k:'place',at:s.slice(1)}:no('This link has no address.');
 const web=/^https?:\/\//i.test(s)?s:/^www\.[^\s/]+\.[^\s/]/i.test(s)?'https://'+s:'';
 if(web){let x;try{x=new URL(web)}catch(e){return no('This is not a web address.')}if(!x.hostname||!safeUrl(x.href))return no('This is not a web address.');/* odd: a name before the site (https://bank.example@other.site) */return{k:'web',u:x.href,site:x.host,odd:!!(x.username||x.password)}}
 if(/^mailto:/i.test(s)){const m=/^mailto:([^?#]*)(?:\?([^#]*))?/i.exec(s),q=new URLSearchParams(m[2]||'');return{k:'mail',to:dec(m[1]).slice(0,500),su:(q.get('subject')||'').slice(0,500)}}
 if(/^\\\\|^\/\/|^file:\/\/(?!\/|localhost\/)/i.test(s))return no('This link leads to another computer, which SpreadsheetPro does not open.');
 const f=/^file:\/\/(?:localhost)?\/(.*)$/i.exec(s),sch=/^([a-z][a-z0-9+.-]+):/i.exec(s);if(sch&&!f)return no('SpreadsheetPro does not open '+sch[1].toLowerCase()+': links.');
 /* a file: beside the workbook, or on C:. Rudolf's names have no backslash */
 const bk=/^\[([^\]]+)\]/.exec(s),p=(bk?bk[1]:dec((f?f[1]:s).replace(/#.*$/,''))).split(/[\\/]+/),abs=/^[a-z]:$/i.test(p[0]);if(!f&&!abs&&p[0]==='')return no('This link leads to a file that is not on this computer.');
 const out=[];let up=0;for(const x of p){if(x===''||x=='.')continue;if(x=='..'){if(out.length)out.pop();else up++;continue}out.push(x)}return out.length?{k:'file',p:out,up,abs}:no('This link leads to a file that is not on this computer.')}
/* only what is read or looked at opens from a link; a program is started from File Explorer, never by a click in a table */
const SP_LNDOC=/^(RSHEET|XLSX|XLSM|XLS|ODS|CSV|TSV|RDOC|DOCX?|ODT|RTF|TXT|MD|PDF|PPTX?|ODP|RDECK|PNG|JPE?G|GIF|BMP|WEBP|SVG|MP3|WAV|OGG|FLAC|M4A|MP4|WEBM|MOV|MKV|EPUB|ZIP)$/;
/* ---- .xlsx ---- the links of one sheet: hs its <hyperlink> elements, rels the sheet's relationships, L what is lost */
function spXLinksIn(hs,s,rels,L){let left=20000;const by=new Map(rels.map(r=>[r.id,r]));for(const h of hs){const g=spParseRange(h.getAttribute('ref')),id=h.getAttributeNS(SP_NSR,'id'),r=id?by.get(id):null;
  const n=g&&(!id||r)&&spLinkOk({u:r?r.to:'',l:h.getAttribute('location')||'',t:h.getAttribute('tooltip')||''});if(!n){L.link=(L.link||0)+1;continue}
  /* a merged cell is one cell; a link over a small area is on each of its cells, over a large one on those that hold something */
  const m=s.merges.find(m=>m.r0==g.r0&&m.c0==g.c0&&m.r1>=g.r1&&m.c1>=g.c1);if(m){g.r1=g.r0;g.c1=g.c0}g.r1=Math.min(g.r1,SPR-1);g.c1=Math.min(g.c1,SPM-1);
  const put=k=>{const c=s.cells.get(k);if(c)c.ln=n;else s.cells.set(k,{v:null,ln:n})},size=(g.r1-g.r0+1)*(g.c1-g.c0+1);
  if(size==1||size<=left){if(size>1)left-=size;for(let i=g.r0;i<=g.r1;i++)for(let j=g.c0;j<=g.c1;j++)put(spK(i,j))}
  else{L.link=(L.link||0)+1;for(const k of s.cells.keys()){const[i,j]=spRC(k);if(i>=g.r0&&i<=g.r1&&j>=g.c0&&j<=g.c1)put(k)}}}}
/* the same link on cells side by side (it came as one, or was filled down) is written as one. rel(address) gives a relationship's id */
function spXLinksOut(s,rel){const by=new Map(),mg=new Map(s.merges.map(m=>[spK(m.r0,m.c0),m]));for(const[k,c]of s.cells)if(c.ln){let l=by.get(c.ln);if(!l)by.set(c.ln,l=new Set());l.add(k)}if(!by.size)return'';
 const out=[];for(const[n,ks]of by){const on=(r,c)=>c<SPM&&ks.has(spK(r,c))&&!mg.has(spK(r,c));for(const k of[...ks].sort((a,b)=>a-b)){if(!ks.has(k))continue;const[r,c]=spRC(k),m=mg.get(k);let r1=r,c1=c;
   if(!m){while(on(r,c1+1))c1++;const row=i=>{for(let j=c;j<=c1;j++)if(!on(i,j))return false;return true};while(r1+1<SPR&&row(r1+1))r1++}for(let i=r;i<=r1;i++)for(let j=c;j<=c1;j++)ks.delete(spK(i,j));out.push([k,n,m||{r0:r,c0:c,r1,c1}])}}
 const at=t=>offX(t).replace(/\r?\n/g,'&#10;');if(!rel)return out.length;return`<hyperlinks>${out.sort((a,b)=>a[0]-b[0]).slice(0,SP_LNMAX).map(([k,n,g])=>`<hyperlink ref="${spRangeStr(g)}"${n.u?` r:id="${rel(n.u)}"`:''}${n.l?` location="${at(n.l)}"`:''}${n.t?` tooltip="${at(n.t)}"`:''}/>`).join('')}</hyperlinks>`}
