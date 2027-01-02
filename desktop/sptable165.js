/* ===== 1.6.5 (sptable165; docs/plan-1.6.5.md Part 25, item 9): SpreadsheetPro's tables (Ctrl+T). A table is {name,r0,c0,r1,c1,tot,flt,look,
   rs,cs,fc,lc,cr} in sheet.tables: its heading row is r0; tot 1: its last row holds totals; flt 0: no ▾ buttons; look: the name Excel gives the
   style; rs, cs: stripes in rows, in columns; fc, lc: the first, the last column in bold; cr: what its filter lets through, as in sheet.filter.
   The headings are the cells' own text: after every change each is a text and no two are alike, as Excel wants it (spTables' settle). The
   colours are drawn, not put on the cells, so a cell's own colours win and nothing is left behind. A formula that names a table's column is kept
   as cell addresses (spTableRefs, sprof45.js) with its own text beside them (cell.tf), which goes back into an .xlsx while both mean the same.
   The first part needs no window (the files use it); spTables is the window's. A file's text is data: into XML through offX, into the page
   through offEsc. ===== */
const SPT_NAME=/^[\p{L}_\\][\p{L}\p{N}_.\\]{0,254}$/u,SPT_LOOK=/^TableStyle(Light([1-9]|1\d|2[01])|Medium([1-9]|1\d|2[0-8])|Dark([1-9]|1[01]))$/,SPT_DEF='TableStyleMedium2';
const sptNameOk=n=>SPT_NAME.test(n)&&!SPE.parseA1(n)&&!/^(r\d*c\d*|r\d*|c\d*)$/i.test(n)&&!/^(TRUE|FALSE)$/i.test(n);
const spTblAt=(s,r,c)=>(s.tables||[]).find(t=>r>=t.r0&&r<=t.r1&&c>=t.c0&&c<=t.c1)||null,sptEnd=t=>t.r1-(t.tot?1:0),sptHits=(a,b)=>a.r1>=b.r0&&a.r0<=b.r1&&a.c1>=b.c0&&a.c0<=b.c1;
/* everything on a sheet that filters: its own list, and each table with its buttons on */
const spFiltersOf=s=>[...(s.filter?[s.filter]:[]),...(s.tables||[]).filter(t=>t.flt)];
const sptCols=(s,t)=>Array.from({length:t.c1-t.c0+1},(_,i)=>{const c=s.cells.get(spK(t.r0,t.c0+i));return c&&c.f==null&&typeof c.v=='string'?c.v:null});
/* are its headings as Excel wants them: texts, none empty, none twice */
const sptHeads=(s,t)=>{const l=sptCols(s,t);return l.every(x=>x!=null&&x!==''&&x.length<=255)&&new Set(l.map(x=>x.toUpperCase())).size==l.length};
/* what Excel has no place for inside a table: merged cells, and a formula that fills several cells */
function sptOdd(s,t){if(s.merges.some(m=>sptHits(m,t)))return 1;for(const[k,c]of s.cells){if(c.f==null&&!c.of&&!c.sp)continue;const[r,q]=spRC(k);if(r<t.r0||r>t.r1||q<t.c0||q>t.c1)continue;if(c.of||c.f!=null&&(spBig(c.ar)||SPE.areaOf(c))||SPE.filled(s,k,c))return 1}return 0}
/* tables from a file: only what is one. used: the names taken in the workbook, in capitals */
function spTblClean(l,s,used){const o=[],n=(v,m)=>Number.isInteger(v)&&v>=0&&v<m;for(const t of Array.isArray(l)?l.slice(0,1000):[]){if(!t||typeof t!='object'||!n(t.r0,SPR)||!n(t.r1,SPR)||!n(t.c0,SPM)||!n(t.c1,SPM)||t.c1<t.c0)continue;
  const x={name:String(t.name),r0:t.r0,c0:t.c0,r1:t.r1,c1:t.c1,tot:t.tot?1:0,flt:t.flt?1:0,look:t.look===''||SPT_LOOK.test(t.look)?t.look:SPT_DEF,rs:t.rs?1:0,cs:t.cs?1:0,fc:t.fc?1:0,lc:t.lc?1:0,cr:{}};
  if(sptEnd(x)<=x.r0||!sptNameOk(x.name)||used.has(x.name.toUpperCase())||o.some(y=>sptHits(x,y))||!sptHeads(s,x))continue;if(x.flt&&t.cr&&typeof t.cr=='object')for(const[c,a]of Object.entries(t.cr))if(+c>=x.c0&&+c<=x.c1&&Array.isArray(a))x.cr[+c]=a.map(String);used.add(x.name.toUpperCase());o.push(x)}return o}
/* ---- a column's name in a formula ---- */
const spTblList=b=>b.sheets.flatMap(s=>(s.tables||[]).map(t=>({name:t.name,sheet:s.name,r0:t.r0,c0:t.c0,r1:t.r1,c1:t.c1,head:1,tot:t.tot?1:0,cols:sptCols(s,t).map(x=>x??'')})));
/* in a table's own cells a formula may leave its name out: SUBTOTAL(109,[Qty]), as Excel's older files do. Put in; [1]Prices!A1, another workbook, is not one */
function sptOwn(f,tl,at){if(at.c==null||!/\[/.test(f))return f;const t=tl.find(t=>t.sheet===at.sheet&&at.r>=t.r0&&at.r<=t.r1&&at.c>=t.c0&&at.c<=t.c1);if(!t)return f;let o='',d=0;for(let i=0;i<f.length;i++){const ch=f[i];
  if(ch=='"'||ch=="'"&&!d){const j=f.indexOf(ch,i+1),e=j<0?f.length:j+1;o+=f.slice(i,e);i=e-1;continue}if(ch=="'"){o+=ch+(f[++i]??'');continue}if(ch=='['){if(!d&&!/[\p{L}\p{N}_.\\\]'!]$/u.test(o)&&!/^\[\d+\]/.test(f.slice(i,i+9)))o+=t.name;d++}else if(ch==']')d--;o+=ch}return o}
/* the cell addresses a text with table names means now; null: it names no table. at: {sheet,r,c} */
function sptMeans(raw,tl,at){const a=sptOwn(spXIn(raw),tl,at),b=spTableRefs(a,tl,at);return a===b?null:'='+SPE.fromFile(b)}
/* what goes into an .xlsx for a cell's formula: its own text, while that still means its addresses; the total of a column, by the column's name */
function spTblF(b,tl,s,r,c,cell){if(!tl.length)return null;const T=sptTotOf(s,r,c,cell);if(T)return`SUBTOTAL(${T.n},${T.t.name}[${T.col.replace(/['[\]#@]/g,"'$&")}])`;if(!cell.tf)return null;
 try{const m=sptMeans(cell.tf,tl,{sheet:s.name,r,c});return m&&(m===cell.f||!cell.ar&&SPE.single(m,b.names)===cell.f)?cell.tf:null}catch(e){return null}}
const SPT_TOTALS={101:'average',102:'countNums',103:'count',104:'max',105:'min',107:'stdDev',109:'sum',110:'var'};
/* is this cell the total of its own table's column, and which */
function sptTotOf(s,r,c,cell){const t=cell&&cell.f!=null&&spTblAt(s,r,c);if(!t||!t.tot||r!=t.r1)return null;const m=/^=SUBTOTAL\((\d+),([^,()!]+)\)$/.exec(cell.f),g=m&&SPT_TOTALS[m[1]]&&spParseRange(m[2]);return g&&g.r0==t.r0+1&&g.r1==sptEnd(t)&&g.c0==c&&g.c1==c?{t,n:+m[1],col:sptCols(s,t)[c-t.c0]||''}:null}
/* ---- .xlsx ---- */
/* one table of a file. C: {rd, p, L, saved, free (rows to show again once every filter is read)}. true: kept */
function spXTblIn(te,s,rec,C,used){const L=C.L,si=offKids(te,'tableStyleInfo')[0],af=offKids(te,'autoFilter')[0],look=si&&si.getAttribute('name')||'';
 if(!rec.head)return false;const[t]=spTblClean([{...rec,flt:af?1:0,look:SPT_LOOK.test(look)?look:look?SPT_DEF:'',rs:spOn(si,'showRowStripes'),cs:spOn(si,'showColumnStripes'),fc:spOn(si,'showFirstColumn'),lc:spOn(si,'showLastColumn')}],s,used);if(!t)return false;
 if(s.tables.some(x=>sptHits(x,t))||s.merges.some(m=>sptHits(m,t))){used.delete(t.name.toUpperCase());return false}
 if(look&&!SPT_LOOK.test(look)||['headerRowDxfId','dataDxfId','totalsRowDxfId'].some(a=>te.hasAttribute(a))||offEls(te,'tableColumn').some(c=>['headerRowDxfId','dataDxfId','totalsRowDxfId'].some(a=>c.hasAttribute(a))))L.looks=1;
 if(offEls(te,'calculatedColumnFormula').some(f=>!/\[/.test(f.textContent)))L.tcalc=1;
 const F=af&&spXFilterIn(af,s,C);if(F)t.cr=F.cr;s.tables.push(t);return true}
/* the tables of a sheet, as parts of their own; n: how many there are already. What Excel would refuse stays out (spOwnLost says so) */
function spXTblsOut(b,tl,s,n){return(s.tables||[]).filter(t=>sptHeads(s,t)&&!sptOdd(s,t)).map((t,i)=>{const X=x=>offX(x).replace(/_x(?=[0-9A-Fa-f]{4}_)/g,'_x005F_x').replace(/[\r\n\t]/g,c=>'_x000'+c.charCodeAt(0).toString(16)+'_'),id=n+i+1,cell=(r,c)=>s.cells.get(spK(r,c)),cols=sptCols(s,t);
  const col=(name,j)=>{const c=t.c0+j,a=`<tableColumn id="${j+1}" name="${X(name)}"`;let more='',kids='';const d=cell(t.r0+1,c),w=d&&d.tf;if(w){let all=true;for(let r=t.r0+1;all&&r<=sptEnd(t);r++){const y=cell(r,c);all=!!y&&y.tf===w&&spTblF(b,tl,s,r,c,y)===w}if(all)kids+=`<calculatedColumnFormula>${offX(w)}</calculatedColumnFormula>`}
   if(t.tot){const x=cell(t.r1,c),T=sptTotOf(s,t.r1,c,x);if(T)more=` totalsRowFunction="${SPT_TOTALS[T.n]}"`;else if(x&&x.f!=null){more=' totalsRowFunction="custom"';kids+=`<totalsRowFormula>${offX(spTblF(b,tl,s,t.r1,c,x)??spXOut(x.f.slice(1)))}</totalsRowFormula>`}else if(x&&typeof x.v=='string'&&x.v)more=` totalsRowLabel="${X(x.v)}"`;else if(x&&typeof x.v=='number'){more=' totalsRowFunction="custom"';kids+=`<totalsRowFormula>${x.v}</totalsRowFormula>`}}
   return a+more+(kids?`>${kids}</tableColumn>`:'/>')};
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${X(t.name)}" displayName="${X(t.name)}" ref="${spRangeStr(t)}"${t.tot?' totalsRowCount="1"':' totalsRowShown="0"'}>${t.flt?spXFilterXml({...t,r1:sptEnd(t)}):''}<tableColumns count="${cols.length}">${cols.map(col).join('')}</tableColumns><tableStyleInfo${t.look?` name="${t.look}"`:''} showFirstColumn="${t.fc?1:0}" showLastColumn="${t.lc?1:0}" showRowStripes="${t.rs?1:0}" showColumnStripes="${t.cs?1:0}"/></table>`})}
/* ---- the look ---- */
const sptMix=(a,b,t)=>'#'+[1,3,5].map(i=>{const x=parseInt(a.slice(i,i+2),16),y=parseInt(b.slice(i,i+2),16);return Math.round(x+(y-x)*t).toString(16).padStart(2,'0')}).join('');
/* an Excel style by its name: hb, hf the headings' ground and letters, bb, bd the ground and the stripe, tx the letters, ln lines between rows,
   gr a grid, ed the edge. Near Excel's, not to the last shade */
const sptLooks=new Map();
function spTblLook(name){if(sptLooks.has(name))return sptLooks.get(name);const m=/^TableStyle(Light|Medium|Dark)(\d+)$/.exec(name||'');let o={};if(m){const n=+m[2]-1,q=Math.floor(n/7),a=n%7,c=a?SP_THEME[3+a]:'#000000',L=a?sptMix(c,'#ffffff',.8):'#d9d9d9',M=a?sptMix(c,'#ffffff',.6):'#a6a6a6',H=a?sptMix(c,'#ffffff',.4):'#7f7f7f';
  o=m[1]=='Light'?[{hf:a?sptMix(c,'#000000',.25):'#000000',bd:L,ed:c,hl:c},{hb:c,hf:'#ffffff',ln:c,ed:c,box:1},{hf:'#000000',bd:L,gr:c,ed:c,hl:c}][q]:m[1]=='Medium'?[{hb:c,hf:'#ffffff',bd:L,ln:H,ed:H,box:1},{hb:c,hf:'#ffffff',bb:L,bd:M,gr:'#ffffff'},{hb:c,hf:'#ffffff',bd:'#d9d9d9',ed:'#000000',hl:'#000000'},{hb:L,hf:'#000000',bb:L,bd:M,gr:H}][q]
   :n<7?{hb:'#000000',hf:'#ffffff',tx:'#ffffff',bb:a?sptMix(c,'#000000',.25):'#737373',bd:a?sptMix(c,'#000000',.5):'#404040'}:{hb:n==7?'#000000':SP_THEME[3+(n-7)*2],hf:'#ffffff',bb:n==7?'#d9d9d9':sptMix(SP_THEME[2+(n-7)*2],'#ffffff',.8),bd:n==7?'#a6a6a6':sptMix(SP_THEME[2+(n-7)*2],'#ffffff',.6)}}
 sptLooks.set(name,o);return o}
/* for drawing the cells r0..r1, c0..c1: {at(r,c): {bg,fc,b} or null, lines(G,X,Y)}, or null where there is no table */
function spTblPaint(s,r0,r1,c0,c1){const l=(s.tables||[]).filter(t=>sptHits(t,{r0,r1,c0,c1}));if(!l.length)return null;const fh=s._fh||{},hid=r=>s.hid[r]||fh[r],any=Object.keys(s.hid).length||Object.keys(fh).length;
 /* the stripes go by the rows in view */const P=l.map(t=>{const odd=new Map();if(t.rs&&any){let n=0;for(let r=t.r0+1;r<=Math.min(r1,sptEnd(t));r++){if(hid(r))continue;if(r>=r0)odd.set(r,n%2);n++}}return{t,L:spTblLook(t.look),stripe:r=>t.rs&&!(any?odd.get(r):(r-t.r0-1)%2)}});
 const at=(r,c)=>{for(const{t,L,stripe}of P)if(r>=t.r0&&r<=t.r1&&c>=t.c0&&c<=t.c1){const end=t.fc&&c==t.c0||t.lc&&c==t.c1;if(r==t.r0)return{bg:L.hb,fc:L.hf,b:t.look?1:0};if(t.tot&&r==t.r1)return{bg:L.bb,fc:L.tx,b:t.look?1:0};return{bg:stripe(r)||t.cs&&!((c-t.c0)%2)?L.bd||L.bb:L.bb,fc:L.tx,b:end?1:0}}return null};
 const lines=(G,X,Y)=>{for(const{t,L}of P){const a=Math.max(r0,t.r0),z=Math.min(r1,t.r1),x0=X(Math.max(c0,t.c0)),x1=X(Math.min(c1,t.c1)+1);G.lineWidth=1;const h=(y,c)=>{G.strokeStyle=c;G.beginPath();G.moveTo(x0,Math.round(y)+.5);G.lineTo(x1,Math.round(y)+.5);G.stroke()},v=(x,c)=>{G.strokeStyle=c;G.beginPath();G.moveTo(Math.round(x)+.5,Y(a));G.lineTo(Math.round(x)+.5,Y(z+1));G.stroke()};
   if(L.ln||L.gr)for(let r=a;r<=z;r++)if(Y(r+1)>Y(r))h(Y(r+1)-1,L.ln||L.gr);if(L.gr)for(let c=Math.max(c0,t.c0);c<=Math.min(c1,t.c1);c++)v(X(c+1)-1,L.gr);
   if(L.ed){if(t.r0>=r0)h(Y(t.r0),L.ed);if(t.r1<=r1)h(Y(t.r1+1)-1,L.ed);if(L.box||L.gr){if(t.c0>=c0)v(X(t.c0),L.ed);if(t.c1<=c1)v(X(t.c1+1)-1,L.ed)}}if(L.hl&&t.r0>=r0&&t.r0<=r1)h(Y(t.r0+1)-1,L.hl);
   if(t.tot&&t.look&&t.r1>=r0&&t.r1<=r1){const c=L.ed||L.hb||'#000000';h(Y(t.r1),c);h(Y(t.r1)-2,c)}}};return{at,lines}}
/* ===================== the window's part ===================== */
/* K: what spro45.js lends: book, sheet, sel, tx, and its own begin, snap, snapBook, setCell, commit, shiftAll, select, scrollInto, region, looksHeader, say, sortRange, focus */
function spTables(X,K){
 const cellAt=(s,r,c)=>s.cells.get(spK(r,c)),has=c=>!!c&&(c.f!=null||c.v!=null&&c.v!==''),here=()=>spTblAt(K.sheet,K.sel.r,K.sel.c),esc=offEsc;
 const names=()=>new Set(K.book.sheets.flatMap(s=>(s.tables||[]).map(t=>t.name.toUpperCase())));
 const free=(base)=>{const u=names(),m=/^(.*?)(\d*)$/.exec(base);let i=+m[2]||1,n=base;while(u.has(n.toUpperCase())||K.book.names[n.toUpperCase()])n=m[1]+(++i);return n};
 const inside=(g,t)=>g.r0>=t.r0&&g.r1<=t.r1&&g.c0>=t.c0&&g.c1<=t.c1;
 /* ---- what points at a whole column of a table goes on doing so when the table's last row moves from a to b ---- */
 function follow(s,t,a,b){if(a==b)return;const mg=(g,own)=>g.r1==a&&(g.r0==t.r0||g.r0==t.r0+1)&&g.c0>=t.c0&&g.c1<=t.c1&&!(own&&g.r0==g.r1&&g.c0!=g.c1)?{...g,r1:b}:g,on=(n,h)=>(n?K.book.sheets.find(x=>x.name.toUpperCase()==n.toUpperCase()):h)===s;
  /* in the last row itself a range that ends in that row is a running total (SUM(B$2:B9)) or a sum along the row: it stays */
  const fix=(f,h,r)=>SPE.shiftFormula(f,(r,c)=>[r,c],{rg:(g,n,ab)=>!on(n,h)||r===a&&h===s&&ab&&!ab[1]?g:mg(g,1)});
  for(const h of K.book.sheets){for(const[k,cl]of[...h.cells])if(cl.f!=null){const[r,c]=spRC(k),f=fix(cl.f,h,c>=t.c0&&c<=t.c1?r:-1);if(f!==cl.f)K.setCell(h,r,c,{...cl,f,ast:undefined})}
   const own=h===s&&h.charts.some(c=>{const g=c.rg&&spParseRange(c.rg);return g&&mg(g)!==g}),far=h.charts.some(c=>c.xf&&c.xf.some(f=>spRefParts(f).some(p=>p.g&&on(p.s,h)&&mg(p.g)!==p.g))),dv=h.dv.some(d=>d.t=='list'&&String(d.list)[0]=='='&&fix(d.list,h,-1)!==d.list);
   if(own||far||dv)K.snap(h);if(own)for(const c of h.charts){const g=c.rg&&spParseRange(c.rg);if(g)c.rg=spRangeStr(mg(g))}if(far)for(const c of h.charts)spChartMap(c,p=>on(p.s,h)?{s:p.s,g:mg(p.g)}:p);if(dv)for(const d of h.dv)if(d.t=='list'&&String(d.list)[0]=='=')d.list=fix(d.list,h,-1)}
  const N=Object.values(K.book.names).map(v=>{const h=K.book.sheets.find(x=>x.name==v.sheet)||K.book.sheets[0],f=fix('='+v.ref,h,-1).slice(1);return f!==v.ref?[v,f]:null}).filter(Boolean);if(N.length){K.snapBook();for(const[v,f]of N){v.ref=f;v.ast=undefined}}
  if(b>a)for(const R of[...s.cf,...s.dv])if(R.r1==a&&R.r0>=t.r0&&R.c0>=t.c0&&R.c1<=t.c1)R.r1=b}
 /* new rows from..to get the formula their column has in every row beside them, and its look; what was typed stays */
 function fill(s,t,from,to){const end=sptEnd(t);for(let c=t.c0;c<=t.c1;c++){const r_=from-1>t.r0?from-1:to+1;if(r_>end)return;const a=cellAt(s,r_,c);if(!a)continue;const r2=r_<from?(r_-1>t.r0?r_-1:to+1):to+2,b=r2<=end?cellAt(s,r2,c):null;
   const f=a.f!=null&&!a.ar&&!a.of&&!SPE.areaOf(a)&&(r2>end||!!b&&b.f!=null&&SPE.copyFormula(b.f,r_-r2,0)===a.f);
   for(let r=from;r<=to;r++){const x=cellAt(s,r,c);if(has(x)){if(!x.st||!x.st.nf&&a.st)K.setCell(s,r,c,{...x,ast:undefined,st:a.st?{...a.st,...(x.st||{})}:x.st})}else if(f)K.setCell(s,r,c,{f:SPE.copyFormula(a.f,r-r_,0),st:x&&x.st||a.st,...(a.tf?{tf:a.tf}:{})});else if(a.st&&!(x&&x.st))K.setCell(s,r,c,{...(x||{v:null}),st:a.st})}}}
 function longer(s,t,end){const a=sptEnd(t);K.snap(s);follow(s,t,a,end);t.r1=end+(t.tot?1:0);fill(s,t,a+1,end);for(const[c,l]of Object.entries(t.cr))for(let r=a+1;r<=end;r++){const x=spText(cellAt(s,r,+c));if(!l.includes(x))l.push(x)}}
 /* ---- every change, before it is one step: a table grows with what was put right under or beside it, and its headings are put right ---- */
 const GROW=/^(Typing|Paste|Paste values|Choose|Insert date|Insert time)$/;let told='';
 function settle(){const tx=K.tx,bk=K.book;told='';if(!tx||!bk.sheets.some(s=>(s.tables||[]).length))return;
  const s=tx.sheet,was=new Map();for(const[x,k,old]of tx.cells.values())if(x===s)was.set(k,old);
  if(GROW.test(tx.label)&&was.size)for(const t of[...s.tables||[]]){const free=(r,c)=>!s.merges.some(m=>r>=m.r0&&r<=m.r1&&c>=m.c0&&c<=m.c1)&&!s.tables.some(x=>x!==t&&spTblAt({tables:[x]},r,c)),
    line=l=>{let n=0;for(const[r,c]of l){const k=spK(r,c),x=s.cells.get(k);if(!free(r,c))return 0;if(!has(x))continue;if(!was.has(k)||has(was.get(k)))return 0;n+=tx.label=='Typing'&&r>t.r1&&x.f!=null?0:1}return n};
    const row=r=>Array.from({length:t.c1-t.c0+1},(_,i)=>[r,t.c0+i]),col=c=>Array.from({length:t.r1-t.r0+1},(_,i)=>[t.r0+i,c]);let e=t.r1,w=t.c1;
    if(!t.tot){while(e+1<SPR&&line(row(e+1)))e++;if(e>t.r1){longer(s,t,e);told=`${t.name} now reaches row ${e+1}`}}
    while(w+1<SPM&&line(col(w+1)))w++;if(w>t.c1){K.snap(s);t.c1=w;told=`${t.name} now reaches column ${SPE.colName(w)}`}
    /* a formula typed into an empty column is every row's */
    if(tx.label=='Typing'&&was.size)for(const k of was.keys()){const[r,c]=spRC(k),x=s.cells.get(k);if(!x||x.f==null||x.ar||r<=t.r0||r>sptEnd(t)||c<t.c0||c>t.c1||has(was.get(k))||sptEnd(t)==t.r0+1)continue;let empty=true;for(let y=t.r0+1;empty&&y<=sptEnd(t);y++)if(y!=r&&has(cellAt(s,y,c)))empty=false;
      if(!empty||SP_SPILL.test(x.f)||SPE.isMany(x,bk.names))continue;for(let y=t.r0+1;y<=sptEnd(t);y++)if(y!=r)K.setCell(s,y,c,{f:SPE.copyFormula(x.f,y-r,0),st:(cellAt(s,y,c)||{}).st||x.st,...(x.tf?{tf:x.tf}:{})});told='The formula fills its column of '+t.name}}
  /* headings and names */
  const seen=new Set();for(const h of bk.sheets)for(const t of h.tables||[]){if(seen.has(t.name.toUpperCase())||bk.names[t.name.toUpperCase()]){K.snap(h);const o=t.name;t.name='';t.name=free(o);told=`The table ${o} is called ${t.name} now`}seen.add(t.name.toUpperCase());
   if(!tx.snaps.has(h)&&h!==s&&!tx.book||sptHeads(h,t))continue;const before=k=>{const x=tx.cells.get(h.id+':'+k);return x?x[2]:tx.snaps.has(h)?tx.snaps.get(h).cells.get(k):h.cells.get(k)};
   const cs=Array.from({length:t.c1-t.c0+1},(_,i)=>t.c0+i),new_=c=>{const k=spK(t.r0,c);return spText(before(k))===spText(h.cells.get(k))&&(h.cells.get(k)||{}).f==null?0:1};cs.sort((a,b)=>new_(a)-new_(b)||a-b);const got=new Set();
   for(const c of cs){const k=spK(t.r0,c),x=h.cells.get(k);let w=x&&x.f==null?spText(x):'';if(x&&x.f!=null){const o=before(k);w=o&&o.f==null&&typeof o.v=='string'?o.v:x.val!=null?spText(x):'';told='A heading of a table is a text, not a formula'}w=w.slice(0,250);
    if(w.trim()===''){w='Column'+(c-t.c0+1);let i=c-t.c0+1;while(got.has(w.toUpperCase())||cs.some(q=>q!=c&&spText(cellAt(h,t.r0,q)).toUpperCase()==w.toUpperCase()))w='Column'+(++i)}else if(got.has(w.toUpperCase())){let i=2;while(got.has((w+i).toUpperCase())||cs.some(q=>q!=c&&spText(cellAt(h,t.r0,q)).toUpperCase()==(w+i).toUpperCase()))i++;w+=i;told='No two headings of a table are the same: this one is '+w}
    got.add(w.toUpperCase());if(!x||x.f!=null||x.v!==w)K.setCell(h,t.r0,c,{v:w,st:x&&x.st,ln:x&&x.ln})}}}
 /* ---- rows and columns put in and taken out (spro45.js's shiftAll): what would tear a table is refused, with the reason ---- */
 const rowsOf=(axis,t)=>axis=='r'?[t.c0,t.c1,t.r0,t.r1]:[t.r0,t.r1,t.c0,t.c1];
 /* the columns (rows) a shift of cells is to take in, or null. g: the selection */
 function band(axis,at,n,lo,hi,g){const s=K.sheet,l=s.tables||[],own=g&&l.find(t=>inside(g,t));if(own)[lo,hi]=rowsOf(axis,own);
  for(const t of l){const[a,b,,z]=rowsOf(axis,t);if(z<at||b<lo||a>hi)continue;if(a<lo||b>hi){X.info(n>0?'Insert cells':'Delete cells',`This would move a part of the table <b>${esc(t.name)}</b> and leave the rest. Insert or delete whole ${axis=='r'?'rows':'columns'}, or make plain cells of the table first (Data › Table to plain cells).`);return null}
   if(n<0&&axis=='r'&&at<=t.r0&&at-n>t.r0&&at-n<=t.r1){X.info('Delete rows',`This would take away the headings of the table <b>${esc(t.name)}</b> and leave its rows. Delete the whole table, or make plain cells of it first (Data › Table to plain cells).`);return null}}return[lo,hi]}
 /* called by shiftAll once the cells have moved. mv, mvRange: where a cell, a range is now */
 function shifted(s,axis,at,n,lo,hi,mv,mvRange){if(!(s.tables||[]).length)return;const more=[];s.tables=s.tables.filter(t=>{const[a,b]=rowsOf(axis,t);if(a<lo||b>hi)return true;const e=sptEnd(t),q=mvRange({r0:t.r0,r1:t.r1,c0:t.c0,c1:t.c1});if(!q)return false;
   if(axis=='r'){if(n<0&&t.tot&&t.r1>=at&&t.r1<at-n)t.tot=0;Object.assign(t,q);if(n>0&&at>t.r0&&at<=e+(t.tot?1:0))more.push([t,at,at+n-1,at==e+1?e:null]);
    if(sptEnd(t)<=t.r0){const r=t.r0+1;let ok=!t.tot&&r<SPR;for(let c=t.c0;ok&&c<=t.c1;c++)if(has(cellAt(s,r,c)))ok=false;if(!ok)return false;t.r1=r}}
   else{const cr={};for(const[c,l]of Object.entries(t.cr)){const p=mv(t.r0,+c);if(p)cr[p[1]]=l}Object.assign(t,q);t.cr=cr}return true});
  return more}
 const after=(s,more)=>{for(const[t,from,to,e]of more||[]){if(e!=null)follow(s,t,e,to);fill(s,t,from,to)}};
 /* ---- a row more: Tab in the last cell, or the menu ---- */
 const blank=(s,t,r)=>{if(r>=SPR)return false;for(let c=t.c0;c<=t.c1;c++)if(has(cellAt(s,r,c)))return false;return!s.merges.some(m=>sptHits(m,{r0:r,r1:r,c0:t.c0,c1:t.c1}))&&!s.tables.some(x=>x!==t&&sptHits(x,{r0:r,r1:r,c0:t.c0,c1:t.c1}))};
 function push(s,t,at){const b=band('r',at,1,t.c0,t.c1);if(!b)return null;K.snapBook();K.snap(s);return K.shiftAll(s,'r',at,1,t.c0,t.c1)||[]}
 function addRow(t,at){const s=K.sheet,e=sptEnd(t);at=Math.max(t.r0+1,Math.min(e+1,at??K.sel.r+1));K.begin('Table row');if(at==e+1&&!t.tot){if(!blank(s,t,at)){const p=push(s,t,at);if(!p){K.drop();return false}}longer(s,t,at)}else{const p=push(s,t,at);if(!p){K.drop();return false}after(s,p)}
  K.commit();K.select(at,t.c0);K.scrollInto(at,t.c0);K.say('A new row in '+t.name);return true}
 const last=()=>{const t=here(),g=K.sel.rs;return t&&g.length==1&&g[0].r0==g[0].r1&&g[0].c0==g[0].c1&&K.sel.c==t.c1&&K.sel.r==sptEnd(t)?t:null};
 /* ---- the row of totals ---- */
 const sumF=(t,c,n)=>`=SUBTOTAL(${n},${spRangeStr({r0:t.r0+1,r1:sptEnd(t),c0:c,c1:c})})`,isNum=(s,t,c)=>{let n=0;for(let r=t.r0+1;r<=sptEnd(t);r++){const x=cellAt(s,r,c),v=spVal(x);if(typeof v=='number'&&!(x.st&&spIsDate(x.st.nf)))n++;else if(typeof v=='string'&&v!=='')return false}return n>0};
 const putTot=(s,t,c,n)=>K.setCell(s,t.r1,c,n?{f:sumF(t,c,n),st:{...((cellAt(s,sptEnd(t),c)||{}).st||{}),...(n==102||n==103?{nf:undefined}:{})}}:{v:null,st:(cellAt(s,t.r1,c)||{}).st});
 function totOn(s,t,cols){if(!blank(s,t,t.r1+1)){if(t.r1+1>=SPR||!push(s,t,t.r1+1))return false}else K.snap(s);t.tot=1;t.r1++;const l=cols||[t.c1];if(t.c1>t.c0&&!l.includes(t.c0))K.setCell(s,t.r1,t.c0,{v:'Total'});for(const c of l)putTot(s,t,c,cols||isNum(s,t,c)?109:103);return true}
 function totals(){const s=K.sheet,t=here();if(!t)return;K.begin('Total row');if(t.tot){K.snap(s);for(let c=t.c0;c<=t.c1;c++)K.setCell(s,t.r1,c,null);t.tot=0;t.r1--;if(K.sel.r>t.r1)K.select(t.r1,K.sel.c)}else if(!totOn(s,t)){K.drop();return}K.commit();K.say(t.name+(t.tot?' has a row of totals':' has no row of totals now'))}
 const SUMS=[[0,'(none)'],[109,'Sum'],[101,'Average'],[103,'Count'],[102,'Count of numbers'],[104,'Largest'],[105,'Smallest'],[107,'Standard deviation'],[110,'Variance']];
 function totDlg(){const s=K.sheet,t=here(),c=K.sel.c;if(!t||!t.tot||K.sel.r!=t.r1)return false;const T=sptTotOf(s,t.r1,c,cellAt(s,t.r1,c)),nm=sptCols(s,t)[c-t.c0];
  named(X.dialog('Total of '+nm,`<label>Show <select class='fn'>${SUMS.map(([n,w])=>`<option value='${n}'${(T?T.n:0)==n?' selected':''}>${w}</option>`).join('')}</select></label>`,[['Cancel'],['OK',d=>{const n=+d.querySelector('.fn').value;K.begin('Total');putTot(s,t,c,n);K.commit()},1]]),'Total of '+nm);return true}
 /* Σ right under a table, or on its row of totals, or on cells of its last rows */
 function sum(){const s=K.sheet,g=K.sel.rs[0];if(K.sel.rs.length>1)return false;const t=(s.tables||[]).find(t=>g.c0>=t.c0&&g.c1<=t.c1&&(g.r0==g.r1?g.r0==(t.tot?t.r1:t.r1+1):g.r0>t.r0&&g.r1==sptEnd(t)));if(!t)return false;const cols=[];for(let c=g.c0;c<=g.c1;c++)if(isNum(s,t,c))cols.push(c);if(!cols.length&&(t.tot||g.r0<=t.r1))return false;
  K.begin('AutoSum');if(t.tot){K.snap(s);for(const c of cols)putTot(s,t,c,109)}else if(!totOn(s,t,cols.length?cols:null)){K.drop();return true}K.commit();K.say('The total is in the last row of '+t.name);return true}
 /* ---- the window: Ctrl+T ---- */
 const COL=['Black','Blue','Orange','Grey','Gold','Light blue','Green'],KIND=[['Light',0,'lines'],['Medium',0,'striped'],['Medium',7,'filled']];
 const swatch=(n,on,say)=>{const L=spTblLook(n),row=(bg,fc)=>`<i style='background:${bg||'#ffffff'};color:${fc||'#000000'}'></i>`;return`<label class='spt-s' title='${say}'><input type='radio' name='sptl' value='${n}' aria-label='${say}'${on?' checked':''}><span style='border-color:${L.ed||L.hb||'#9ca3af'}'>${row(L.hb||'#ffffff').replace("'>",`;border-bottom:2px solid ${L.hf=='#ffffff'?L.hb:L.hl||L.ed||L.hf||'#000000'}'>`)}${row(L.bd||L.bb)}${row(L.bb)}${row(L.bd||L.bb)}</span></label>`};
 const looks=l=>{const all=KIND.flatMap(([k,o,w])=>COL.map((c,i)=>['TableStyle'+k+(o+i+1),c+', '+w]));return`<div class='spt-l' role='radiogroup' aria-label='Style'>${l===''||all.some(x=>x[0]==l)?'':swatch(l,1,'As in the file')}${all.map(([n,w])=>swatch(n,n==l,w)).join('')}<label class='spt-s' title='No colours'><input type='radio' name='sptl' value='' aria-label='No colours'${l===''?' checked':''}><span class='spt-0'>none</span></label></div>`};
 const box=(c,t,on,more='')=>`<label><input type='checkbox' class='${c}'${on?' checked':''}${more}> ${t}</label>`,bad=(d,m)=>{const e=d.querySelector('.er');e.textContent=m;return false},named=(d,t)=>{d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',t);return d};
 /* why a range cannot be a table ('' when it can). t: the table it is already */
 function why(s,R,t){if(!R)return'This is not a range. Example: A1:D20';if(R.r1>=SPR||R.r1-R.r0>=SPR-1&&!t)return'This is too long for a table.';const o=(s.tables||[]).find(x=>x!==t&&sptHits(x,R));if(o)return`The table ${o.name} is in this range.`;const m=s.merges.find(m=>sptHits(m,R));if(m)return`A table cannot hold merged cells (${spRangeStr(m)}). Unmerge them first.`;if(sptOdd(s,R))return'A formula in this range fills several cells, which a table cannot hold.';return''}
 function make(R,o){const s=K.sheet;K.begin('Table');K.snap(s);if(R.r1==R.r0&&o.head)R={...R,r1:R.r0+1};
  if(!o.head){const b=band('r',R.r0,1,R.c0,R.c1);if(!b){K.drop();return null}K.snapBook();K.shiftAll(s,'r',R.r0,1,R.c0,R.c1);R={...R,r1:R.r1+1}}
  const t={name:free('Table1'),r0:R.r0,c0:R.c0,r1:R.r1,c1:R.c1,tot:0,flt:1,look:SPT_DEF,rs:1,cs:0,fc:0,lc:0,cr:{},...o.as};
  /* a formula in the headings becomes what it shows; a filter on the same rows becomes the table's */for(let c=t.c0;c<=t.c1;c++){const x=cellAt(s,t.r0,c);if(x&&has(x))K.setCell(s,t.r0,c,{v:spText(x),st:x.st,ln:x.ln})}
  if(s.filter&&sptHits(s.filter,t)){if(s.filter.r0==t.r0)for(const[c,l]of Object.entries(s.filter.cr||{}))if(+c>=t.c0&&+c<=t.c1)t.cr[c]=[...l];s.filter=null}
  (s.tables=s.tables||[]).push(t);K.commit();K.pick({r0:t.r0,c0:t.c0,r1:t.r1,c1:t.c1});K.say(`${t.name}: ${t.r1-t.r0} row${t.r1-t.r0>1?'s':''}, ${t.c1-t.c0+1} column${t.c1>t.c0?'s':''}`);return t}
 function dlg(){const s=K.sheet,t=here();if(t)return change(t);let R=K.region();const g=K.sel.rs[0];if(g.r0==g.r1&&g.c0==g.c1&&R.r0==R.r1&&R.c0==R.c1)R={...R,r1:R.r0};const hd=R.r1==R.r0||K.looksHeader(R);
  const range=d=>{const r=spParseRange(d.querySelector('.rg').value);if(r&&r.r1==SPR-1){r.r1=Math.max(r.r0+1,Math.min(r.r1,spUsed(s).r1))}if(r&&r.c1==SPM-1)r.c1=Math.max(r.c0,spUsed(s).c1);return r};
  named(X.dialog('Make a table',`<div class='spt-d'><label><span class='spt-w'>Cells</span><input class='rg' value='${spRangeStr(R)}' spellcheck='false'></label>${box('hd','The first row holds the headings',hd)}${looks(SPT_DEF)}<div class='er' role='alert'></div></div>`,[['Cancel'],['Make the table',d=>{const r=range(d),head=d.querySelector('.hd').checked,w=why(s,r)||(head&&r.r0==r.r1&&!blank({...s,tables:s.tables||[]},{...r},r.r1+1)?'A table needs a row under its headings.':'');if(w)return bad(d,w);make(r,{head,as:{look:(d.querySelector('[name=sptl]:checked')||{value:SPT_DEF}).value}})},1]]),'Make a table')}
 function change(t){const s=K.sheet;const d=X.dialog('Table',`<div class='spt-d'><label><span class='spt-w'>Name</span><input class='nm' value='${esc(t.name)}' spellcheck='false'></label><label><span class='spt-w'>Cells</span><input class='rg' value='${spRangeStr(t)}' spellcheck='false'></label><div class='spt-b'>${box('tt','Row of totals',t.tot)}${box('fl','▾ buttons: sort and filter',t.flt)}${box('rs','Stripes in rows',t.rs)}${box('cs','Stripes in columns',t.cs)}${box('fc','First column in bold',t.fc)}${box('lc','Last column in bold',t.lc)}</div>${looks(t.look)}<div class='er' role='alert'></div></div>`,
   [['Make plain cells',()=>plain(t)],['Cancel'],['OK',d=>{const v=c=>d.querySelector('.'+c),on=c=>v(c).checked?1:0,n=v('nm').value.trim(),r=spParseRange(v('rg').value);if(n.toUpperCase()!=t.name.toUpperCase()){if(!sptNameOk(n))return bad(d,'A name begins with a letter and holds letters, digits, _ and . only, and is not like a cell’s (A1).');if(names().has(n.toUpperCase())||K.book.names[n.toUpperCase()])return bad(d,'This name is taken in the workbook.')}
     const w=why(s,r,t)||(r.r0!=t.r0?'The headings stay in their row ('+(t.r0+1)+').':r.r1<=r.r0+(t.tot?1:0)?'A table has at least one row under its headings.':t.tot&&r.r1!=t.r1?'The row of totals is the last one. Take it off to change the rows.':!sptHits(r,t)?'The cells must be some of those the table has now.':'');if(w)return bad(d,w);
     if(on('tt')!=t.tot&&spRangeStr(r)!=spRangeStr(t))return bad(d,'Change the cells first, then the row of totals.');if(on('tt')&&!t.tot&&!blank(s,t,t.r1+1)&&!band('r',t.r1+1,1,t.c0,t.c1))return false;
     K.begin('Table');K.snap(s);if(r.r1!=t.r1)follow(s,t,sptEnd(t),r.r1);Object.assign(t,r);for(const c of Object.keys(t.cr))if(+c<t.c0||+c>t.c1)delete t.cr[c];if(n!=t.name)rename(t,n);Object.assign(t,{flt:on('fl'),rs:on('rs'),cs:on('cs'),fc:on('fc'),lc:on('lc'),look:(d.querySelector('[name=sptl]:checked')||{value:t.look}).value});if(!t.flt)t.cr={};
     if(on('tt')&&!t.tot)totOn(s,t);else if(!on('tt')&&t.tot){for(let c=t.c0;c<=t.c1;c++)K.setCell(s,t.r1,c,null);t.tot=0;t.r1--}K.commit()},1]]);named(d,'Table '+t.name)}
 /* the formulas that name the table name it by its new name */
 function rename(t,n){const old=t.name.toUpperCase();t.name=n;for(const h of K.book.sheets)for(const[k,x]of[...h.cells])if(x.tf&&x.tf.toUpperCase().includes(old+'[')){const tf=spOutside(x.tf,p=>p.replace(/[\p{L}_\\][\p{L}\p{N}_.\\]*(?=\[)/gu,w=>w.toUpperCase()==old?n:w));const[r,c]=spRC(k);K.setCell(h,r,c,{...x,ast:undefined,tf})}}
 /* plain cells again, which keep the look, as Excel does it */
 function plain(t){const s=K.sheet;t=t||here();if(!t)return;K.begin('Table to plain cells');K.snap(s);const P=(t.r1-t.r0+1)*(t.c1-t.c0+1)<=200000&&t.look&&spTblPaint({...s,tables:[t],hid:{},_fh:{}},t.r0,t.r1,t.c0,t.c1);if(P)for(let r=t.r0;r<=t.r1;r++)for(let c=t.c0;c<=t.c1;c++){const a=P.at(r,c),x=cellAt(s,r,c),st={...(x&&x.st||{})};for(const k of['bg','fc','b'])if(a[k]&&a[k]!='#000000'&&!(k in st))st[k]=a[k];if(a.bg=='#000000'&&!st.bg)st.bg=a.bg;if(Object.keys(st).length)K.setCell(s,r,c,{...(x||{v:null}),ast:undefined,st})}
  s.tables=s.tables.filter(x=>x!==t);K.commit();K.say(t.name+' is plain cells now')}
 /* ---- the rest ---- */
 function buttons(t){K.begin('AutoFilter');K.snap(K.sheet);t.flt=t.flt?0:1;t.cr={};K.commit()}
 /* cells cut and put elsewhere take a whole table with them */
 function moved(from,g,dr,dc,turned){const l=(from.tables||[]).filter(t=>inside(t,g));if(!l.length)return;K.snap(from);K.snap(K.sheet);from.tables=from.tables.filter(t=>!l.includes(t));if(turned)return;const s=K.sheet;s.tables=s.tables||[];for(const t of l){const m={...t,r0:t.r0+dr,r1:t.r1+dr,c0:t.c0+dc,c1:t.c1+dc,cr:Object.fromEntries(Object.entries(t.cr).map(([c,a])=>[+c+dc,a]))};if(m.r1<SPR&&m.c1<SPM&&!s.tables.some(x=>sptHits(x,m))&&!s.merges.some(x=>sptHits(x,m)))s.tables.push(m)}}
 const clear=g=>{const s=K.sheet;if((s.tables||[]).some(t=>inside(t,g))){K.snap(s);s.tables=s.tables.filter(t=>!inside(t,g))}};
 const tip=()=>{const t=here();return!t?'':K.sel.r==t.r0?`Heading of ${t.name}${t.flt?'. Alt+↓: sort and filter':''}`:t.tot&&K.sel.r==t.r1?`Totals of ${t.name}. Alt+↓: choose which`:''};
 const find=n=>{for(const s of K.book.sheets)for(const t of s.tables||[])if(t.name.toUpperCase()==n.toUpperCase())return{s,g:{r0:t.r0+1,r1:sptEnd(t),c0:t.c0,c1:t.c1}};return null};
 /* a formula typed with a table's name: {f: with addresses, tf: as typed}, or null */
 const typed=(f,r,c)=>{const tl=spTblList(K.book);if(!tl.length||!/\[/.test(f))return null;let g=spOutside(sptOwn(f,tl,{sheet:K.sheet.name,r,c}),p=>p.replace(/\[@\[?([^\[\]]+)\]?\]/g,'[[#THIS ROW],[$1]]'));
  /* the names as the table writes them (a formula is kept in capitals) */g=g.replace(/([\p{L}_\\][\p{L}\p{N}_.\\]*)(\[(?:[^\[\]]|\[[^\[\]]*\])*\])/gu,(a,n,b)=>{const t=tl.find(t=>t.name.toUpperCase()==n.toUpperCase());return t?t.name+b.replace(/\[([^\[\]]+)\]/g,(a,w)=>{const k=w.replace(/'(.)/g,'$1').toUpperCase(),q=t.cols.find(x=>x.toUpperCase()==k);return q!=null?'['+q.replace(/['[\]#@]/g,"'$&")+']':/^#/.test(w)?'['+w.toLowerCase().replace(/\b[a-z]/g,x=>x.toUpperCase())+']':a}):a});
  const m=spTableRefs(g,tl,{sheet:K.sheet.name,r});return m===g?null:{f:spNormF(m),tf:spXOut(g.slice(1))}};
 return{here,dlg,settle,get told(){const t=told;told='';return t},band,shifted,after,addRow,last,totals,totDlg,sum,plain,buttons,moved,clear,tip,find,typed,make,why}}
