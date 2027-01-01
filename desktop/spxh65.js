/* ===== 1.6.5 (spxh65, plan-1.6.5 Part 17 item 2b): SpreadsheetPro's links. A cell's own link is cell.ln={u,l,t}: u the
   address as an Excel file keeps it ('' for a place in this workbook), l the place (Sheet2!A1), t the ScreenTip. A link
   that a formula makes, HYPERLINK, is cell.hl, set by the engine each time the formula is worked out. Here: the links of
   an .xlsx read and written. What an address is and which are opened: offlink165.js. Following one is the window's (spro45.js): only
   on a click, never by itself. ===== */
const SP_LNMAX=65530;   /* Excel's own limit for one sheet */
/* a link's parts as one text, the way HYPERLINK takes it */
const spLinkText=n=>n?(n.u||'')+(n.l?'#'+n.l:''):'';
/* what an address is, and a link made safe to keep: the rules SpreadsheetPro and PresentPro share (offlink165.js) */
const spLinkKind=t=>offLinkKind(t,'SpreadsheetPro'),spLinkOk=offLinkOk;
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
