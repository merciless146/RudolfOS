/* ===== 1.4.5 (sprof45): SpreadsheetPro's book and its files, without the page: a new book, typed input, .RSHEET
   (version 2, and version 1 from the old Spreadsheet), CSV, Excel .xlsx (read and written through JSZip), templates.
   A book: {sheets:[sheet],names:{NAME:{ref,sheet}},active}. A sheet: {id,name,color,cells:Map(r*702+c → cell),
   cw:{c:px},rh:{r:px},hid:{r:1},hc:{c:1},freeze:{r,c},merges:[{r0,c0,r1,c1}],cf:[rule],dv:[rule],cm:{k:text},
   charts:[chart],filter,grid,print}. A cell: {v} or {f:'=…'} (its result in .val; sp: filled by another cell's formula, spreng45.js), and st, a style object that is
   never changed in place (a change makes a new one), and ln, its link (spxh65.js). ===== */
const SPM=SPE.MAXC,SPR=SPE.MAXR;
function spSheet(name,id){return{id,name,color:'',cells:new Map(),cw:{},rh:{},hid:{},hc:{},freeze:{r:0,c:0},merges:[],cf:[],dv:[],cm:{},charts:[],filter:null,grid:true,print:{}}}
function spBookNew(){return{sheets:[spSheet('Sheet1',1)],names:{},nid:2,active:0}}
const spK=(r,c)=>r*SPM+c,spRC=k=>[Math.floor(k/SPM),k%SPM];
const spVal=cell=>cell?(cell.f!=null?cell.val:cell.of&&cell.of.bad||cell.v):null;
const spText=cell=>cell?SPE.fmtValue(spVal(cell),cell.st&&cell.st.nf):'';
function spUsed(s){let r1=-1,c1=-1;for(const k of s.cells.keys()){const r=Math.floor(k/SPM),c=k%SPM;if(r>r1)r1=r;if(c>c1)c1=c}return{r1,c1}}
function spRangeStr(g){return SPE.a1(g.r0,g.c0)+(g.r0==g.r1&&g.c0==g.c1?'':':'+SPE.a1(g.r1,g.c1))}
function spParseRange(t){t=String(t||'').replace(/\$/g,'').trim().toUpperCase();let m=/^([A-Z]{1,3}\d+)(?::([A-Z]{1,3}\d+))?$/.exec(t);
 if(m){const a=SPE.parseA1(m[1]),b=SPE.parseA1(m[2]||m[1]);if(!a||!b)return null;return{r0:Math.min(a.r,b.r),c0:Math.min(a.c,b.c),r1:Math.max(a.r,b.r),c1:Math.max(a.c,b.c)}}
 if((m=/^([A-Z]{1,3}):([A-Z]{1,3})$/.exec(t))){const a=SPE.colNum(m[1]),b=SPE.colNum(m[2]);return{r0:0,r1:SPR-1,c0:Math.min(a,b),c1:Math.max(a,b)}}
 if((m=/^(\d+):(\d+)$/.exec(t)))return{r0:Math.min(+m[1],+m[2])-1,r1:Math.max(+m[1],+m[2])-1,c0:0,c1:SPM-1};return null}
/* formulas are kept with their names and references in capitals (text in quotes as typed) */
function spNormF(f){let out='',i=0;while(i<f.length){const ch=f[i];if(ch=='"'||ch=="'"){const j=f.indexOf(ch,i+1);const e=j<0?f.length:j+1;out+=f.slice(i,e);i=e;continue}out+=ch.toUpperCase();i++}return out}
/* what a typed text means: {v} (number, text, TRUE/FALSE) or {f}, and the number format it implies */
function spParse(t){if(t==null)return null;t=String(t);if(t==='')return null;
 if(t[0]=="'")return{v:t.slice(1)};
 if(t[0]=='='&&t.length>1)return{f:spNormF(t)};
 const s=t.trim();let m;
 if((m=/^([+-]?)\$\s?((\d{1,3}(,\d{3})+|\d+)(\.\d+)?)$/.exec(s)))return{v:(m[1]=='-'?-1:1)*+m[2].replace(/,/g,''),nf:'$#,##0'+(m[5]?'.00':'')};
 if((m=/^([+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?)%$/.exec(s))&&m[1]&&/\d/.test(m[1]))return{v:+m[1].replace(/,/g,'')/100,nf:m[4]?'0.'+'0'.repeat(Math.min(4,m[4].length-1))+'%':'0%'};
 if(/^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][+-]?\d+)?$/.test(s)&&/\d/.test(s)){const v=+s.replace(/,/g,'');return /,/.test(s)?{v,nf:/\./.test(s)?'#,##0.00':'#,##0'}:{v}}
 if((m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))&&+m[2]>=1&&+m[2]<=12&&+m[3]>=1&&+m[3]<=31)return{v:SPE.toSerial(+m[1],+m[2],+m[3]),nf:'yyyy-mm-dd'};
 if((m=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s))&&+m[1]>=1&&+m[1]<=12&&+m[2]>=1&&+m[2]<=31){let y=+m[3];if(y<100)y+=y<30?2000:1900;return{v:SPE.toSerial(y,+m[1],+m[2]),nf:'m/d/yyyy'}}
 if((m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(s))&&+m[2]<60){let h=+m[1];if(m[4]){if(h>12)return{v:t};h=h%12+(/pm/i.test(m[4])?12:0)}return{v:(h*3600+ +m[2]*60+ +(m[3]||0))/86400,nf:(m[4]?'h:mm':'h:mm')+(m[3]?':ss':'')+(m[4]?' AM/PM':'')}}
 const u=s.toUpperCase();if(u=='TRUE'||u=='FALSE')return{v:u=='TRUE'};
 return{v:t}}
/* the text shown in the formula bar and the cell editor for a cell */
function spInput(cell){if(!cell)return'';if(cell.f!=null)return cell.f;const v=cell.v,nf=cell.st&&cell.st.nf||'';if(v==null)return'';if(typeof v=='boolean')return v?'TRUE':'FALSE';if(SPE.isE(v))return v.e;
 if(typeof v=='number'){if(/[yd]/i.test(nf.replace(/"[^"]*"/g,''))){const t=v-Math.floor(v);return SPE.fmtValue(v,'yyyy-mm-dd')+(t>1e-9?' '+SPE.fmtValue(v,'h:mm:ss'):'')}
  if(/h|s/i.test(nf.replace(/"[^"]*"/g,''))&&v<1)return SPE.fmtValue(v,'h:mm:ss');if(/%/.test(nf))return+(v*100).toPrecision(15)+'%';return String(+v.toPrecision(15))}
 return(typeof v=='string'&&(spParse(v)||{}).v!==v)?"'"+v:String(v)}
/* ---- .RSHEET ---- */
function spToJSON(b){const st=[],sti=new Map();const si=o=>{if(!o)return undefined;const j=JSON.stringify(o);if(!sti.has(j)){sti.set(j,st.length);st.push(o)}return sti.get(j)},[xl,xm]=spXchUsed(b);spChartsPlace(b);
 return JSON.stringify({v:2,app:'SpreadsheetPro',lists:1,active:b.active||0,names:Object.fromEntries(Object.entries(b.names||{}).map(([n,v])=>[n,{...v,ast:undefined}])),styles:st,sheets:b.sheets.map(s=>({name:s.name,color:s.color||'',
  cells:[...s.cells].sort((a,c)=>a[0]-c[0]).filter(([,c])=>!c.sp||c.f!=null||c.st||c.ln).map(([k,c])=>{const a=[k,c.f!=null||c.sp?null:c.v??null];const x=si(c.st),kp=spKeep(c),ln=c.ln;if(c.f!=null||x!=null||kp||ln)a.push(c.f??null);if(x!=null||kp||ln)a.push(x??null);if(kp||ln)a.push(kp);if(ln)a.push(ln);return a}),
  cw:s.cw,rh:s.rh,hid:s.hid,hc:s.hc,freeze:s.freeze,merges:s.merges,cf:s.cf,dv:s.dv,cm:s.cm,charts:s.charts.map(c=>c.xl==null?c:{...c,xl:xm.get(c.xl)}),filter:s.filter?{r0:s.filter.r0,c0:s.filter.c0,r1:s.filter.r1,c1:s.filter.c1,cr:s.filter.cr||{}}:null,grid:s.grid!==false,print:s.print||{},...(s.hidden?{hidden:s.hidden}:{})})),...(b.ext?{ext:b.ext}:{}),...(xl.length?{xch:xl,...(b.theme?{theme:b.theme}:{})}:{})})}
/* what a cell keeps from an Excel file besides its formula (spreng45.js, "values kept from a file") */
const spOkV=v=>typeof v=='number'||typeof v=='boolean'||typeof v=='string'?v:v&&typeof v=='object'&&/^#[A-Z0-9/!?_]{2,20}$/.test(v.e)?{e:v.e}:null;
const spAr=(h,w,dy)=>({h:Math.max(1,Math.min(SPR,Math.trunc(+h)||1)),w:Math.max(1,Math.min(SPM,Math.trunc(+w)||1)),dy:dy?1:0});
const spBig=ar=>ar&&(ar.h>1||ar.w>1);
function spKeep(c){if(c.f==null)return null;const o={};if(c.kp&&c.hd)o.k=c.hd==1?[c.kp.v]:[];if(c.ar)o.a={h:c.ar.h,w:c.ar.w,dy:c.ar.dy};return o.k||o.a?o:null}
/* the cells an array formula filled are marked as its own; one that would run over another formula, or is absurdly large, is taken as one cell */
function spMembers(s){for(const[k,c]of[...s.cells]){const ar=c.ar;if(c.f==null||!spBig(ar))continue;const[r,q]=spRC(k);let ok=ar.h*ar.w<=200000&&r+ar.h<=SPR&&q+ar.w<=SPM;
  const each=fn=>{for(let i=0;i<ar.h;i++)for(let j=0;j<ar.w;j++)if(i||j)fn(k+i*SPM+j)};if(ok)each(m=>{const x=s.cells.get(m);if(x&&(x.f!=null||x.of))ok=false});if(!ok){ar.h=ar.w=1;continue}
  each(m=>{const x=s.cells.get(m);if(x)x.of=ar;else s.cells.set(m,{v:null,of:ar})})}}
/* formulas from a file, now that they work through lists. one: it was written when a formula took one value of a list (every .RSHEET before 1.6.5,
   and what Excel does not mark otherwise), so @ is put where it did. An array formula of the kind that fills by itself is a plain formula here, and
   the cells it had filled are filled again when it is worked out; while a function in it is not here yet, it stays as the file has it */
function spLists(b,one){const nm=b.names;for(const s of b.sheets)for(const[k,c]of[...s.cells]){if(c.f==null||!c.ar&&!one||c.ar&&!c.ar.dy)continue;if(c.ar||c.kp){if(!c.ast)try{c.ast=SPE.parse(c.f.slice(1))}catch(e){}if(SPE.lacks(c.ast,nm))continue}
  if(!c.ar){const f=SPE.single(c.f,nm,c);if(f!==c.f){c.f=f;c.ast=undefined}continue}
  const{h,w}=c.ar;delete c.ar;delete c.kp;if(h*w>500000)continue;const go=q=>{const x=s.cells.get(q);if(!x||x.f!=null||q==k)return;if(x.st||x.ln)x.v=null;else s.cells.delete(q)};
  if(h*w<=s.cells.size+99){for(let i=0;i<h;i++)for(let j=0;j<w;j++)go(k+i*SPM+j)}else{const[r,q]=spRC(k);for(const m of[...s.cells.keys()]){const[y,x]=spRC(m);if(y>=r&&y<r+h&&x>=q&&x<q+w)go(m)}}}}
/* why a cell shows a value kept from its file, or an error in its place, in plain words ('' for every other cell) */
function spKeptMsg(cell,names){if(!cell)return'';const pt=cell.of||cell.f==null&&cell.sp;if(pt)return'Part of the result of the formula in '+SPE.a1(pt.r||0,pt.c||0)+'.';if(cell.f!=null&&cell.sw&&SPE.isE(cell.val)&&cell.val.e=='#SPILL!')return spRoomMsg(cell.sw);if(cell.f==null||!cell.hd)return'';
 const w=SPE.lacks(cell.ast,names)||{ar:1};const and=l=>l.length>1?l.slice(0,-1).join(', ')+' and '+l.at(-1):l[0];
 const t=w.fn?'SpreadsheetPro does not have '+and(w.fn.map(n=>n.replace(/^_XLFN\.|^_xlfn\./,'')))+' yet':w.nm?'SpreadsheetPro cannot work out the name '+and(w.nm)+' yet':w.ext?'This formula reads another workbook, which SpreadsheetPro does not open':w.syn?'SpreadsheetPro cannot work out this formula yet':'SpreadsheetPro cannot work out array formulas yet';
 return t+(cell.hd==1?': this is the value the file came with.':', and the value the file came with no longer applies. The formula is kept: Excel works it out when it opens the file.')}
/* why a result has no room */
function spRoomMsg(o){const n=(k,w)=>k.toLocaleString('en-US')+' '+w+(k>1?'s':''),y=o.why,at=()=>SPE.a1(y.r,y.c);return`The result needs ${n(o.H,'row')} and ${n(o.W,'column')}, `+(y.k=='edge'?'more than there are from here to the edge of the sheet.':y.k=='big'?'more than SpreadsheetPro fills with one formula.':y.k=='merge'?`and the merged cells at ${at()} are in the way.`:`and ${at()} is in the way. Empty it, or move the formula.`)}
function spFromJSON(text){const o=JSON.parse(text);if(!o||typeof o!='object')throw new Error('not a spreadsheet');
 const b=spBookNew();
 if(o.v==2&&Array.isArray(o.sheets)){b.sheets=[];const st=Array.isArray(o.styles)?o.styles:[],xch=Array.isArray(o.xch)?o.xch.slice(0,2000).map(spXchOk):[];if(xch.length)b.xch=xch;if(xch.length&&typeof o.theme=='string'&&o.theme.length<=SP_THEMEMAX){const t=spXThemeKept(offXml(o.theme));if(t)b.theme=t}
  o.sheets.forEach((x,i)=>{const s=spSheet(String(x.name||'Sheet'+(i+1)).slice(0,31),i+1);s.color=typeof x.color=='string'&&/^#[0-9a-f]{3,8}$/i.test(x.color)?x.color:'';
   for(const a of x.cells||[]){if(!Array.isArray(a))continue;const k=+a[0];if(!(k>=0&&k<SPM*SPR))continue;const c={};if(a[2]!=null)c.f=String(a[2]);else{const v=a[1];c.v=spOkV(v)}if(a[3]!=null&&st[a[3]])c.st=st[a[3]];const x=a[4];if(x&&typeof x=='object'&&c.f!=null){if(x.k)c.kp=Array.isArray(x.k)&&x.k.length?{v:spOkV(x.k[0])}:{};if(x.a)c.ar=spAr(x.a.h,x.a.w,x.a.dy)}const ln=spLinkOk(a[5]);if(ln)c.ln=ln;s.cells.set(k,c)}
   const obj=v=>v&&typeof v=='object'&&!Array.isArray(v)?v:{};const arr=v=>Array.isArray(v)?v:[];
   s.cw=obj(x.cw);s.rh=obj(x.rh);s.hid=obj(x.hid);s.hc=obj(x.hc);s.freeze=x.freeze&&typeof x.freeze=='object'?{r:+x.freeze.r||0,c:+x.freeze.c||0}:{r:0,c:0};
   s.merges=arr(x.merges).filter(m=>m&&m.r1>=m.r0&&m.c1>=m.c0);s.cf=arr(x.cf);s.dv=arr(x.dv);s.cm=obj(x.cm);s.charts=spChartsClean(arr(x.charts),xch.length);for(const c of s.charts)if(c.xl!=null&&!xch[c.xl])delete c.xl;s.charts=s.charts.filter(c=>c.type!='other'||c.xl!=null);s.filter=x.filter&&typeof x.filter=='object'?x.filter:null;s.grid=x.grid!==false;s.print=obj(x.print);if(x.hidden)s.hidden=x.hidden==2?2:1;
   b.sheets.push(s)});if(!b.sheets.length)b.sheets.push(spSheet('Sheet1',1));b.nid=b.sheets.length+1;b.names=o.names&&typeof o.names=='object'?o.names:{};spLists(b,o.lists!==1);b.sheets.forEach(spMembers);b.active=Math.max(0,Math.min(Math.trunc(+o.active)||0,b.sheets.length-1));spSeen(b);
  if(Array.isArray(o.ext)){const e=o.ext.filter(e=>e&&typeof e.x=='string'&&Array.isArray(e.r)&&offEl(offXml(e.x),'externalLink'));if(e.length)b.ext=e}return b}
 /* version 1, the old Spreadsheet: {v:1,cells:{A1:{v,b}}} */
 const s=b.sheets[0];for(const[a,c]of Object.entries(o.cells||{})){const p=SPE.parseA1(a);if(!p||!c)continue;const x=spParse(c.v==null?'':String(c.v));if(!x&&!c.b)continue;const cell=x?(x.f?{f:x.f}:{v:x.v}):{v:null};if(x&&x.nf||c.b)cell.st=Object.assign({},x&&x.nf?{nf:x.nf}:{},c.b?{b:1}:{});s.cells.set(spK(p.r,p.c),cell)}
 return b}
/* ---- CSV ---- */
function spToCSV(s,delim){delim=delim||',';const{r1,c1}=spUsed(s);let o='';for(let r=0;r<=r1;r++){const row=[];for(let c=0;c<=c1;c++){const t=spText(s.cells.get(spK(r,c)));row.push(/[",\n\r]/.test(t)||t.includes(delim)?'"'+t.replace(/"/g,'""')+'"':t)}o+=row.join(delim)+'\r\n'}return o}
function spCSVRows(text,delim){if(!delim){const l=text.split('\n')[0]||'';const n=d=>l.split(d).length;delim=n('\t')>n(',')&&n('\t')>n(';')?'\t':n(';')>n(',')?';':','}
 const rows=[];let row=[],f='',qd=false,i=0;text=text.replace(/^﻿/,'');for(;i<text.length;i++){const c=text[i];if(qd){if(c=='"'&&text[i+1]=='"'){f+='"';i++}else if(c=='"')qd=false;else f+=c}else if(c=='"')qd=true;else if(c==delim){row.push(f);f=''}else if(c=='\n'){row.push(f);rows.push(row);row=[];f=''}else if(c!='\r')f+=c}
 if(f!==''||row.length){row.push(f);rows.push(row)}return rows}
function spFromCSV(text,name,delim){const b=spBookNew();const s=b.sheets[0];if(name)s.name=String(name).replace(/\.[^.]*$/,'').slice(0,31)||'Sheet1';
 spCSVRows(text,delim).slice(0,SPR).forEach((r,ri)=>r.slice(0,SPM).forEach((v,ci)=>{const x=spParse(v);if(!x)return;const c=x.f?{f:x.f}:{v:x.v};if(x.nf)c.st={nf:x.nf};s.cells.set(spK(ri,ci),c)}));return b}
/* ---- Excel .xlsx ---- */
/* Excel marks the functions that came after its 2007 file format: _xlfn.XLOOKUP( in the file, XLOOKUP( on the screen (and
   _xlfn._xlws. for three of them, _xlpm. for the names inside LET and LAMBDA). Without its mark a function is unknown to
   Excel, which then shows #NAME?. The list: XlsxWriter's FUTURE_FUNCTIONS, checked against what LibreOffice reads and
   writes, and the ones newer than both. A marked function that is on neither list keeps its mark, on the screen too. */
const SP_XLFN=new Set(('ACOT ACOTH AGGREGATE ANCHORARRAY ARABIC ARRAYTOTEXT BASE BETA.DIST BETA.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR BYCOL BYROW CEILING.MATH '
 +'CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST CHOOSECOLS CHOOSEROWS COMBINA CONCAT CONFIDENCE.NORM CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC CSCH DAYS '
 +'DECIMAL DETECTLANGUAGE DROP ENCODEURL ERF.PRECISE ERFC.PRECISE EXPAND EXPON.DIST F.DIST F.DIST.RT F.INV F.INV.RT F.TEST FIELDVALUE FILTERXML FLOOR.MATH FLOOR.PRECISE FORECAST.ETS '
 +'FORECAST.ETS.CONFINT FORECAST.ETS.SEASONALITY FORECAST.ETS.STAT FORECAST.LINEAR FORMULATEXT GAMMA GAMMA.DIST GAMMA.INV GAMMALN.PRECISE GAUSS GROUPBY HSTACK HYPGEOM.DIST IFNA IFS IMAGE IMCOSH '
 +'IMCOT IMCSC IMCSCH IMSEC IMSECH IMSINH IMTAN ISFORMULA ISOMITTED ISOWEEKNUM LAMBDA LET LOGNORM.DIST LOGNORM.INV MAKEARRAY MAP MAXIFS MINIFS MODE.MULT MODE.SNGL MUNIT NEGBINOM.DIST NORM.DIST '
 +'NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PDURATION PERCENTILE.EXC PERCENTILE.INC PERCENTOF PERCENTRANK.EXC PERCENTRANK.INC PERMUTATIONA PHI PIVOTBY POISSON.DIST QUARTILE.EXC QUARTILE.INC '
 +'RANDARRAY RANK.AVG RANK.EQ REDUCE REGEXEXTRACT REGEXREPLACE REGEXTEST RRI SCAN SEC SECH SEQUENCE SHEET SHEETS SINGLE SKEW.P SORTBY STDEV.P STDEV.S STOCKHISTORY SWITCH T.DIST T.DIST.2T '
 +'T.DIST.RT T.INV T.INV.2T T.TEST TAKE TEXTAFTER TEXTBEFORE TEXTJOIN TEXTSPLIT TOCOL TOROW TRANSLATE TRIMRANGE UNICHAR UNICODE UNIQUE VALUETOTEXT VAR.P VAR.S VSTACK WEBSERVICE WEIBULL.DIST '
 +'WRAPCOLS WRAPROWS XLOOKUP XMATCH XOR Z.TEST').split(' ')),SP_XLWS=new Set(['FILTER','SORT','PY']);
/* the ones whose result can fill several cells: Excel wants them stored as its array formulas (and any other formula that works through a list: SPE.isMany) */
const SP_SPILL=/(^|[^A-Z0-9_.])(FILTER|SORT|SORTBY|UNIQUE|SEQUENCE|RANDARRAY|TEXTSPLIT|VSTACK|HSTACK|TAKE|DROP|CHOOSECOLS|CHOOSEROWS|TOCOL|TOROW|WRAPROWS|WRAPCOLS|EXPAND|MAP|SCAN|BYROW|BYCOL|MAKEARRAY|GROUPBY|PIVOTBY|TRIMRANGE)\(/i;
/* a formula with fn done to it outside its texts ("…") and quoted sheet names ('…') */
const spOutside=(f,fn)=>String(f).split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/).map((t,i)=>i%2?t:fn(t)).join('');
const spXIn=f=>SPE.fromFile(spOutside(f,t=>t.replace(/_xlfn\.(?:_xlws\.)?([A-Za-z0-9_.]+)(?=\()/gi,(a,n)=>{const u=n.toUpperCase();return SP_XLFN.has(u)||SP_XLWS.has(u)||SPE.F[u]?n:a}).replace(/_xlpm\./gi,'').replace(/_xlop\.([\p{L}_\\][\p{L}\p{N}_.\\]*)/giu,'[$1]').replace(/_xleta\.([A-Za-z0-9.]+)/gi,(a,n)=>SPE.F[n.toUpperCase()]?n:a)));
/* many: the formula is stored as one that works through lists (else @ needs no mark) */
function spXOut(f,many=true){let o=spOutside(SPE.toFile(f,many),t=>t.replace(/(^|[^A-Za-z0-9_.\\!])([A-Za-z][A-Za-z0-9.]*)(?=\()/g,(a,p,n)=>{const u=n.toUpperCase();return p+(SP_XLWS.has(u)?'_xlfn._xlws.':SP_XLFN.has(u)?'_xlfn.':'')+n}).replace(/_XLFN\./g,'_xlfn.').replace(/_XLWS\./g,'_xlws.').replace(/_XLOP\./g,'_xlop.'));
 /* toFile has marked the names of LET and LAMBDA in a formula SpreadsheetPro can read; in any other they are looked for here */
 if(!/_xlfn\.(LET|LAMBDA)\(/i.test(o)||/_xlpm\./.test(o))return o;
 /* the names LET and LAMBDA give: an argument that is a name alone, followed by a comma */
 const ps=new Set(),st=[];let i=0,from=0;while(i<o.length){const ch=o[i];if(ch=='"'||ch=="'"){const j=o.indexOf(ch,i+1);i=j<0?o.length:j+1;continue}
  if(ch=='('||ch=='{'){const m=/([A-Za-z0-9_.]+)$/.exec(o.slice(Math.max(0,i-60),i));st.push({n:ch=='('&&m?m[1].replace(/^_xlfn\./i,'').toUpperCase():'',k:0});from=i+1}
  else if(ch==','&&st.length){const top=st.at(-1),a=o.slice(from,i).trim();if((top.n=='LAMBDA'||top.n=='LET'&&top.k%2==0)&&/^(_xlop\.)?[A-Za-z_\\][A-Za-z0-9_.\\]*$/.test(a))ps.add(a.replace(/^_xlop\./,'').toUpperCase());top.k++;from=i+1}
  else if(ch==')'||ch=='}')st.pop();i++}
 return ps.size?spOutside(o,t=>t.replace(/(^|[^A-Za-z0-9_.\\!$])([A-Za-z_\\][A-Za-z0-9_.\\]*)(?![A-Za-z0-9_.\\!])/g,(a,p,n)=>ps.has(n.toUpperCase())?p+'_xlpm.'+n:a)):o}
/* Table1[Amount], Table1[[#This Row],[Qty]]… as plain references: SpreadsheetPro has no tables, and a file it saves has none
   either, so a formula naming one would point at nothing. at={sheet,r}: where the formula is */
function spTableRefs(f,tables,at){if(!tables.length)return f;let out='',i=0;const abs=(r,c)=>'$'+SPE.colName(c)+'$'+(r+1);
 while(i<f.length){const ch=f[i];if(ch=='"'||ch=="'"){const j=f.indexOf(ch,i+1),e=j<0?f.length:j+1;out+=f.slice(i,e);i=e;continue}
  const m=/^[A-Za-z_\\\u0080-\uffff][A-Za-z0-9_.\\\u0080-\uffff]*/.exec(f.slice(i,i+260));if(!m){out+=ch;i++;continue}
  const w=m[0],t=tables.find(x=>x.name.toUpperCase()==w.toUpperCase()),nx=f[i+w.length];if(!t||nx=='('||nx=='!'||/[!\]]/.test(out.at(-1)||'')){out+=w;i+=w.length;continue}
  let e=i+w.length,items=[],cols=[],range=false,bad=false;
  if(nx=='['){let d=0,cur='',j=e;for(;j<f.length;j++){const c=f[j];if(c=="'"&&j+1<f.length){cur+=f[++j];continue}if(c=='['){d++;cur='';continue}
     if(c==']'){d--;if(cur!==''){if(/^#/.test(cur)&&f[j-cur.length-1]!="'")items.push(cur.toUpperCase());else cols.push(cur);cur=''}if(!d)break;continue}
     if(d==1&&/[\s,:]/.test(c)&&(cur===''||f[j-1]==']')){if(c==':')range=true;cur='';continue}cur+=c}if(d)bad=true;e=j+1}
  const ci=cols.map(n=>t.cols.findIndex(x=>x.toUpperCase()==n.toUpperCase()));if(ci.some(x=>x<0)||cols.length>2||cols.length==2&&!range)bad=true;
  let r0=t.r0+t.head,r1=t.r1-t.tot;const has=x=>items.includes(x);
  if(items.length==1&&has('#THIS ROW')){if(at.sheet!==t.sheet||at.r<r0||at.r>r1)bad=true;r0=r1=at.r}
  else if(items.length==1&&has('#TOTALS')){if(!t.tot)bad=true;r0=r1=t.r1}else if(items.length==1&&has('#HEADERS')){if(!t.head)bad=true;r0=r1=t.r0}
  else if(has('#ALL')){r0=t.r0;r1=t.r1}else if(items.length){if(!items.every(x=>/^#(DATA|HEADERS|TOTALS)$/.test(x))||!has('#DATA'))bad=true;if(has('#HEADERS'))r0=t.r0;if(has('#TOTALS'))r1=t.r1}
  if(bad){out+=f.slice(i,e);i=e;continue}
  const c0=t.c0+(ci.length?Math.min(...ci):0),c1=ci.length?t.c0+Math.max(...ci):t.c1;
  out+=(at.sheet===t.sheet?'':"'"+t.sheet.replace(/'/g,"''")+"'!")+(has('#THIS ROW')?'$'+SPE.colName(c0)+(r0+1)+(c1>c0?':$'+SPE.colName(c1)+(r0+1):''):abs(r0,c0)+(r1>r0||c1>c0?':'+abs(r1,c1):''));i=e}
 return out}
const SP_BUILTIN_NF={0:'General',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',5:'$#,##0;($#,##0)',6:'$#,##0;[Red]($#,##0)',7:'$#,##0.00;($#,##0.00)',8:'$#,##0.00;[Red]($#,##0.00)',9:'0%',10:'0.00%',11:'0.00E+00',12:'# ?/?',13:'# ??/??',14:'m/d/yyyy',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:'m/d/yyyy h:mm',37:'#,##0;(#,##0)',38:'#,##0;[Red](#,##0)',39:'#,##0.00;(#,##0.00)',40:'#,##0.00;[Red](#,##0.00)',44:'_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',45:'mm:ss',46:'[h]:mm:ss',47:'mm:ss.0',48:'##0.0E+0',49:'@'};
const SP_THEME=['#ffffff','#000000','#e7e6e6','#44546a','#4472c4','#ed7d31','#a5a5a5','#ffc000','#5b9bd5','#70ad47','#0563c1','#954f72'];
function spXColor(n,theme){if(!n)return'';const rgb=n.getAttribute('rgb');let c='';if(rgb&&/^[0-9a-f]{6,8}$/i.test(rgb))c='#'+rgb.slice(-6).toLowerCase();else if(n.getAttribute('theme')!=null)c=(theme||SP_THEME)[+n.getAttribute('theme')]||'';else if(n.getAttribute('indexed')!=null){const ix=+n.getAttribute('indexed');c=SP_INDEXED[ix<8?ix:ix-8]||''}
 const t=+(n.getAttribute('tint')||0);if(c&&t){const h=c.slice(1).match(/../g).map(x=>parseInt(x,16)).map(v=>Math.round(t<0?v*(1+t):v+(255-v)*t));c='#'+h.map(v=>v.toString(16).padStart(2,'0')).join('')}return c}
async function spFromXlsx(bytes){const z=await JSZip.loadAsync(bytes);const rd=async p=>{const f=z.file(p);return f?offXml(await f.async('string')):null};
 const wb=await rd('xl/workbook.xml');if(!wb)throw new Error('This is not an Excel workbook.');const rels=await rd('xl/_rels/workbook.xml.rels');const target={};offEls(rels,'Relationship').forEach(r=>{let t=r.getAttribute('Target')||'';t=t.startsWith('/')?t.slice(1):'xl/'+t.replace(/^\.\//,'');target[r.getAttribute('Id')]=t});
 const ss=[];const sx=await rd('xl/sharedStrings.xml');offEls(sx,'si').forEach(si=>ss.push(offKids(si,'t').length?offKids(si,'t').map(t=>t.textContent).join(''):offEls(si,'t').filter(t=>!t.closest||!offEls(si,'rPh').some(p=>p.contains(t))).map(t=>t.textContent).join('')));
 /* styles */
 const L={},theme=spXTheme(await rd('xl/theme/theme1.xml')),rich=new Set();offEls(sx,'si').forEach((si,i)=>{if(offKids(si,'r').filter(r=>offKids(r,'rPr')[0]).length>1)rich.add(i)});await spXBookLost(z,rd,wb,L);
 const sty=await rd('xl/styles.xml');const nfs=Object.assign({},SP_BUILTIN_NF);offEls(sty,'numFmt').forEach(n=>{nfs[n.getAttribute('numFmtId')]=n.getAttribute('formatCode')});
 const fonts=offEls(offEl(sty,'fonts'),'font').map(f=>{const o={};const has=n=>{const e=offKids(f,n)[0];return e&&e.getAttribute('val')!=='0'&&e.getAttribute('val')!=='false'};if(has('b'))o.b=1;if(has('i'))o.i=1;if(offKids(f,'u')[0]&&offKids(f,'u')[0].getAttribute('val')!='none')o.u=1;if(has('strike'))o.s=1;
  const sz=offKids(f,'sz')[0];if(sz){const v=+sz.getAttribute('val');if(v&&v!=11)o.sz=v}const nm=offKids(f,'name')[0];if(nm&&nm.getAttribute('val')!='Calibri')o.font=nm.getAttribute('val');const cl=spXColor(offKids(f,'color')[0],theme);if(cl&&cl!='#000000')o.fc=cl;return o});
 const fills=offEls(offEl(sty,'fills'),'fill').map(f=>{const p=offEl(f,'patternFill');if(!p||!p.getAttribute('patternType')||p.getAttribute('patternType')=='none')return'';return spXColor(offEl(p,'fgColor'),theme)||''});
 const borders=offEls(offEl(sty,'borders'),'border').map(b=>{const o={};[['left','l'],['right','r'],['top','t'],['bottom','b']].forEach(([n,k])=>{const e=offKids(b,n)[0];const st=e&&e.getAttribute('style');if(st&&st!='none')o[k]=/thick/.test(st)?'thick':/medium/.test(st)?'medium':st=='double'?'double':'thin'});return Object.keys(o).length?o:null});
 /* what a cell's look has here no place for: only said, never shown wrong */
 const oddFill=offEls(offEl(sty,'fills'),'fill').map(f=>{const p=offKids(f,'patternFill')[0],t=p&&p.getAttribute('patternType');return!p||!!t&&!/^(none|solid|gray125)$/.test(t)}),oddBorder=offEls(offEl(sty,'borders'),'border').map(b=>[...b.children].some(e=>{const t=e.getAttribute('style');if(!t||t=='none')return false;const c=spXColor(offKids(e,'color')[0],theme);return e.localName=='diagonal'||!/^(thin|medium|thick|double)$/.test(t)||!!c&&c!='#000000'})),oddFont=offEls(offEl(sty,'fonts'),'font').map(f=>offKids(f,'vertAlign').length>0||/double|Accounting/.test((offKids(f,'u')[0]||f).getAttribute('val')||''));
 const odd=offEls(offEl(sty,'cellXfs'),'xf').map(x=>{const a=offKids(x,'alignment')[0];return!!(oddFill[+x.getAttribute('fillId')]&&+x.getAttribute('fillId')>1||oddBorder[+x.getAttribute('borderId')]||oddFont[+x.getAttribute('fontId')]||a&&(['textRotation','indent'].some(k=>+a.getAttribute(k))||spOn(a,'shrinkToFit')||/fill|justify|distributed|centerContinuous/.test(a.getAttribute('horizontal')||'')))});
 const dxfs=offKids(offEl(sty,'dxfs'),'dxf').map(d=>spXDxf(d,theme));
 /* a workbook from an older Mac counts its days from 1904: its dates are moved to the days counted here */
 const off=spOn(offEl(wb,'workbookPr'),'date1904')?1462:0,dated=(v,st)=>off&&typeof v=='number'&&st&&spIsDate(st.nf)?v+off:v;
 const people=[];for(const f of z.file(/^xl\/persons\/[^/]+\.xml$/i))people.push(...offEls(await rd(f.name),'person'));
 const xfs=offEls(offEl(sty,'cellXfs'),'xf').map(x=>{const o={};const nf=nfs[x.getAttribute('numFmtId')||'0'];if(nf&&nf!='General')o.nf=nf;Object.assign(o,fonts[+x.getAttribute('fontId')||0]||{});const fl=fills[+x.getAttribute('fillId')||0];if(fl)o.bg=fl;const bd=borders[+x.getAttribute('borderId')||0];if(bd)o.bd=bd;
  const al=offEl(x,'alignment');if(al){const h=al.getAttribute('horizontal'),v=al.getAttribute('vertical');if(h&&/left|center|right/.test(h))o.ha=h.replace('centerContinuous','center');if(v&&v!='bottom')o.va=v=='center'?'middle':v;if(al.getAttribute('wrapText')=='1'||al.getAttribute('wrapText')=='true')o.wrap=1}return Object.keys(o).length?o:null});
 const b=spBookNew();b.sheets=[];let id=1;const tables=[],todo=[],B={x12:/^\s*12\./.test(offEl(await rd('docProps/app.xml'),'AppVersion')?.textContent||''),chid:0,chleft:2e7,chgot:0};const meta=await rd('xl/metadata.xml'),dynX=!!offEls(meta,'metadataType').find(m=>m.getAttribute('name')=='XLDAPR');
 for(const sh of offEls(offEl(wb,'sheets'),'sheet')){const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');const p=target[rid];const x=p&&await rd(p);const s=spSheet(String(sh.getAttribute('name')||'Sheet'+id).slice(0,31),id++);b.sheets.push(s);const hs=/^(hidden|veryHidden)$/.exec(sh.getAttribute('state')||'');if(hs)s.hidden=hs[1]=='hidden'?1:2;if(!x)continue;
  if(x.documentElement.localName!='worksheet'){L.sheet=(L.sheet||0)+1;continue}const srels=await spXRels(rd,p);let tableFilter=null;
  if(offEl(x,'tablePart'))for(const r of srels){if(r.type!='table')continue;const te=offEl(await rd(spXPath(p,r.to)),'table'),g=te&&spParseRange(te.getAttribute('ref'));
    if(g){L.table=(L.table||0)+1;tableFilter=tableFilter||offKids(te,'autoFilter')[0];tables.push({name:te.getAttribute('displayName')||te.getAttribute('name')||'',sheet:s.name,...g,head:te.getAttribute('headerRowCount')=='0'?0:1,tot:+te.getAttribute('totalsRowCount')?1:0,cols:offEls(te,'tableColumn').map(c=>(c.getAttribute('name')||'').replace(/_x000a_/gi,'\n'))})}}
  const tc=offEl(x,'tabColor');if(tc)s.color=spXColor(tc,theme);
  const pane=offEl(x,'pane');if(pane&&/frozen/.test(pane.getAttribute('state')||'')){s.freeze={r:+pane.getAttribute('ySplit')||0,c:+pane.getAttribute('xSplit')||0}}
  const sv=offEl(x,'sheetView');if(sv&&sv.getAttribute('showGridLines')=='0')s.grid=false;
  offEls(offEl(x,'cols'),'col').forEach(c=>{const a=+c.getAttribute('min')-1,z=Math.min(+c.getAttribute('max')-1,SPM-1),w=+c.getAttribute('width');for(let i=a;i<=z&&i-a<SPM;i++){if(w&&c.getAttribute('customWidth')!='0')s.cw[i]=Math.round(w*7+5);if(c.getAttribute('hidden')=='1')s.hc[i]=1}if(+c.getAttribute('outlineLevel'))L.group=1;if(xfs[+c.getAttribute('style')])L.looks=1});
  const shared={},saved=new Map(),filled=c=>offKids(c,'v').length||offKids(c,'f').length||offKids(c,'is').length;let cut=0;
  for(const row of offEls(offEl(x,'sheetData'),'row')){const r=+row.getAttribute('r')-1;if(r>=SPR){cut+=offKids(row,'c').filter(filled).length;continue}if(+row.getAttribute('outlineLevel'))L.group=1;if(spOn(row,'customFormat')&&xfs[+row.getAttribute('s')])L.looks=1;const ht=row.getAttribute('ht');if(ht&&row.getAttribute('customHeight')=='1')s.rh[r]=Math.round(+ht*4/3);if(row.getAttribute('hidden')=='1')s.hid[r]=1;
   let ci=0;for(const c of offKids(row,'c')){const ref=c.getAttribute('r');const p=ref?SPE.parseA1(ref):{r,c:ci};ci=(p?p.c:ci)+1;if(!p||p.c>=SPM){if(filled(c))cut++;continue}
    const t=c.getAttribute('t')||'n',vEl=offKids(c,'v')[0],fEl=offKids(c,'f')[0],st=xfs[+c.getAttribute('s')||0];let cell=null;if(odd[+c.getAttribute('s')||0]||t=='s'&&rich.has(+vEl?.textContent))L.looks=1;
    if(fEl){let f=fEl.textContent;const si=fEl.getAttribute('si');if(fEl.getAttribute('t')=='shared'){if(f)shared[si]={f,r:p.r,c:p.c};else if(shared[si])f=SPE.copyFormula('='+shared[si].f,p.r-shared[si].r,p.c-shared[si].c).slice(1)}if(f){cell={f:'='+spXIn(f)};let sv;const tx=vEl?vEl.textContent:'';if(t=='str')sv=tx;else if(vEl)sv=t=='s'?ss[+tx]??'':t=='b'?tx=='1':t=='e'?{e:tx}:dated(+tx,st);
      if(fEl.getAttribute('t')=='array'){const g=spParseRange(fEl.getAttribute('ref'));cell.ar=g&&g.r0==p.r&&g.c0==p.c?spAr(g.r1-g.r0+1,g.c1-g.c0+1,dynX&&c.getAttribute('cm')):spAr(1,1,dynX&&c.getAttribute('cm'))}
      todo.push([s,p.r,cell,sv]);saved.set(cell,sv)}}
    if(!cell){let v=null;const tx=vEl?vEl.textContent:'';if(t=='s')v=ss[+tx]??'';else if(t=='inlineStr')v=offEls(c,'t').map(e=>e.textContent).join('');else if(t=='str')v=tx;else if(t=='b')v=tx=='1';else if(t=='e')v=spOkV({e:tx})||tx;else if(vEl)v=dated(+tx,st);if(v==null&&!st)continue;cell={v}}
    if(st)cell.st=st;s.cells.set(spK(p.r,p.c),cell)}}
  offEls(offEl(x,'mergeCells'),'mergeCell').forEach(m=>{const g=spParseRange(m.getAttribute('ref'));if(g)s.merges.push(g)});
  if(cut)L.cut=(L.cut||0)+cut;await spXSheetIn(x,s,{rd,p,rels:srels,theme,dxfs,L,off,people,tableFilter,saved:c=>saved.get(c)});await spXChartsIn(x,s,{rd,p,rels:srels,theme,L,book:B});
 }
 offEls(offEl(wb,'definedNames'),'definedName').forEach(d=>{const n=String(d.getAttribute('name')||'').toUpperCase();const at=d.getAttribute('localSheetId'),own=at==null?null:b.sheets[+at];if(!n||n.startsWith('_XLNM')){const k=/^_xlnm\.(Print_Area|Print_Titles)$/i.exec(d.getAttribute('name')||'');if(k&&own)spXPrintName(own,/area/i.test(k[1])?'Print_Area':'Print_Titles',d.textContent,L);return}
  /* a name can belong to one sheet; here every name is the workbook's, and that one wins */if(b.names[n]&&(own||b.names[n].own)){L.name=1;if(own)return}const tx=spTableRefs(spXIn(d.textContent),tables,{sheet:null,r:-1}),m=/^(?:'((?:[^']|'')+)'|([^'!()\[\]{},:;+*/&=<>^" -]+))!(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d+:\$?\d+)$/.exec(tx);
  /* a name may also be a number, a text or a formula: kept as it is, with raw so that saving puts no sheet before it */
  b.names[n]=m?{ref:m[3],sheet:(m[1]||m[2]).replace(/''/g,"'")}:{ref:tx,sheet:b.sheets[0]&&b.sheets[0].name,raw:1};if(own)b.names[n].own=1});for(const v of Object.values(b.names))delete v.own;
 /* what cannot be worked out here keeps the value the file has for it. SUMPRODUCT is among them: it may be given whole ranges to compare */
 for(const[s,r,cell,sv]of todo){cell.f='='+SPE.fromFile(spTableRefs(cell.f,tables,{sheet:s.name,r}).slice(1));if(sv===undefined)continue;if(!cell.ar&&!/SUMPRODUCT\(/i.test(cell.f)){try{cell.ast=SPE.parse(cell.f.slice(1))}catch(e){}if(!SPE.lacks(cell.ast,b.names))continue}
  cell.kp=SPE.isE(sv)&&sv.e=='#NAME?'?{}:{v:sv}}
 spLists(b,1);b.sheets.forEach(spMembers);if(B.xch){b.xch=B.xch;const t=spXThemeKept(await rd('xl/theme/theme1.xml'));if(t)b.theme=t}L.chart=Math.max(0,(L.chart||0)-B.chgot);spChartsKnown(b);const ext=await spXExternal(z,rd,wb,target,L);if(ext.length)b.ext=ext;
 if(!b.sheets.length)b.sheets.push(spSheet('Sheet1',1));b.nid=id;const at=Math.trunc(+(offEl(wb,'workbookView')?.getAttribute('activeTab')||0));b.active=b.sheets[at]?at:0;spSeen(b);b.lost=spLostWords(L);return b}
/* the sheet in front is one that shows, and at least one does */
function spSeen(b){if(b.sheets.every(s=>s.hidden))delete b.sheets[0].hidden;if(b.sheets[b.active]&&!b.sheets[b.active].hidden)return;b.active=b.sheets.findIndex(s=>!s.hidden)}
/* what tells Excel that an array formula is its own kind that fills by itself (cm="1" on the cell points here) */
const SP_META='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<metadata xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>';
async function spToXlsx(b){const z=new JSZip();const X=offX;let dyn=false;spChartsPlace(b);const draws=b.sheets.map(s=>spXChartsOut(s,b));
 /* styles: each different style object once */
 const nfIds={},nfList=[],fonts=['<font><sz val="11"/><name val="Calibri"/></font>'],fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>'],borders=['<border><left/><right/><top/><bottom/><diagonal/></border>'],xfs=['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
 const idx=(list,s)=>{let i=list.indexOf(s);if(i<0){i=list.length;list.push(s)}return i};const xfMap=new Map();const rgb=c=>'FF'+String(c||'#000000').replace('#','').toUpperCase().padEnd(6,'0').slice(0,6);
 const builtin=Object.fromEntries(Object.entries(SP_BUILTIN_NF).map(([k,v])=>[v,+k]));
 const xfOf=st=>{if(!st)return 0;const key=JSON.stringify(st);if(xfMap.has(key))return xfMap.get(key);let nf=0;if(st.nf&&st.nf!='General'){nf=builtin[st.nf]??nfIds[st.nf];if(nf==null){nf=164+nfList.length;nfIds[st.nf]=nf;nfList.push(st.nf)}}
  const fo=idx(fonts,`<font>${st.b?'<b/>':''}${st.i?'<i/>':''}${st.s?'<strike/>':''}${st.u?'<u/>':''}<sz val="${+st.sz||11}"/>${st.fc?`<color rgb="${rgb(st.fc)}"/>`:''}<name val="${X(st.font||'Calibri')}"/></font>`);
  const fi=st.bg?idx(fills,`<fill><patternFill patternType="solid"><fgColor rgb="${rgb(st.bg)}"/><bgColor indexed="64"/></patternFill></fill>`):0;
  const bd=st.bd?idx(borders,`<border>${['l','r','t','b'].map((k,i)=>{const n=['left','right','top','bottom'][i];return st.bd[k]?`<${n} style="${st.bd[k]}"><color rgb="FF000000"/></${n}>`:`<${n}/>`}).join('')}<diagonal/></border>`):0;
  const al=st.ha||st.va||st.wrap?`<alignment${st.ha?` horizontal="${st.ha}"`:''}${st.va?` vertical="${st.va=='middle'?'center':st.va}"`:''}${st.wrap?' wrapText="1"':''}/>`:'';
  const i=xfs.length;xfs.push(`<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bd}" xfId="0"${nf?' applyNumberFormat="1"':''}${fo?' applyFont="1"':''}${fi?' applyFill="1"':''}${bd?' applyBorder="1"':''}${al?' applyAlignment="1">'+al+'</xf>':'/>'}`);xfMap.set(key,i);return i};
 const dxfs=[],dxf=x=>idx(dxfs,x),notes=[],lrels=[];const sheetsXml=b.sheets.map((s,si)=>{const fh=spFilterHides(s),note=spXCommentsOut(s);notes.push(note);const{r1,c1}=spUsed(s);const rows=new Map();for(const[k,c]of s.cells){const r=Math.floor(k/SPM);if(!rows.has(r))rows.set(r,[]);rows.get(r).push([k%SPM,c])}
  let o=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`;
  const fits=spFits(s.print||{});if(s.color||fits)o+=`<sheetPr>${s.color?`<tabColor rgb="${rgb(s.color)}"/>`:''}${fits?'<pageSetUpPr fitToPage="1"/>':''}</sheetPr>`;o+=`<dimension ref="A1${r1>=0?':'+SPE.a1(Math.max(0,r1),Math.max(0,c1)):''}"/>`;
  o+=`<sheetViews><sheetView workbookViewId="0"${si==(b.active||0)?' tabSelected="1"':''}${s.grid===false?' showGridLines="0"':''}>`;if(s.freeze&&(s.freeze.r||s.freeze.c))o+=`<pane${s.freeze.c?` xSplit="${s.freeze.c}"`:''}${s.freeze.r?` ySplit="${s.freeze.r}"`:''} topLeftCell="${SPE.a1(s.freeze.r,s.freeze.c)}" activePane="${s.freeze.r&&s.freeze.c?'bottomRight':s.freeze.r?'bottomLeft':'topRight'}" state="frozen"/>`;o+=`</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
  const cws=Object.keys(s.cw).map(Number).concat(Object.keys(s.hc).map(Number)).filter((v,i,a)=>a.indexOf(v)==i).sort((a,c)=>a-c);if(cws.length)o+='<cols>'+cws.map(c=>`<col min="${c+1}" max="${c+1}" width="${(((s.cw[c]??80)-5)/7).toFixed(2)}" customWidth="1"${s.hc[c]?' hidden="1"':''}/>`).join('')+'</cols>';
  o+='<sheetData>';const rk=[...new Set([...rows.keys(),...Object.keys(s.rh).map(Number),...Object.keys(s.hid).map(Number),...Object.keys(fh).map(Number)])].filter(r=>r>=0&&r<SPR).sort((a,c)=>a-c);
  for(const r of rk){const cs=(rows.get(r)||[]).sort((a,c)=>a[0]-c[0]);o+=`<row r="${r+1}"${s.rh[r]!=null?` ht="${(s.rh[r]*.75).toFixed(2)}" customHeight="1"`:''}${s.hid[r]||fh[r]?' hidden="1"':''}>`;
   for(const[c,cell]of cs){const a=SPE.a1(r,c),xs=xfOf(cell.st),sa=xs?` s="${xs}"`:'';let v=spVal(cell);if(SPE.isE(v)&&/^#(SPILL|CALC|CIRCULAR)!$/.test(v.e))v={e:'#VALUE!'};/* as Excel writes them */
    if(cell.f!=null){const res=v==null?'':SPE.isE(v)?`<v>${X(v.e)}</v>`:`<v>${X(typeof v=='boolean'?(v?1:0):v)}</v>`;const t=SPE.isE(v)?' t="e"':typeof v=='string'?' t="str"':typeof v=='boolean'?' t="b"':'';const g=SPE.areaOf(cell),many=!cell.ar&&(!!g||SP_SPILL.test(cell.f.replace(/"[^"]*"/g,''))||!cell.kp&&SPE.isMany(cell,b.names)),f=spXOut(cell.f.slice(1),many||!!cell.ar),ar=cell.ar||(many?{h:g?g.r1-g.r0+1:1,w:g?g.c1-g.c0+1:1,dy:1}:null);if(ar&&ar.dy)dyn=true;o+=`<c r="${a}"${sa}${t}${ar&&ar.dy?' cm="1"':''}><f${ar?` t="array" ref="${spRangeStr({r0:r,c0:c,r1:r+ar.h-1,c1:c+ar.w-1})}"`:''}>${X(f)}</f>${res}</c>`}
    else if(v==null)o+=`<c r="${a}"${sa}/>`;else if(SPE.isE(v))o+=`<c r="${a}"${sa} t="e"><v>${X(v.e)}</v></c>`;else if(typeof v=='number')o+=`<c r="${a}"${sa}><v>${v}</v></c>`;else if(typeof v=='boolean')o+=`<c r="${a}"${sa} t="b"><v>${v?1:0}</v></c>`;else o+=`<c r="${a}"${sa} t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`}
   o+='</row>'}
  o+='</sheetData>'+spXFilterOut(s);if(s.merges.length)o+=`<mergeCells count="${s.merges.length}">`+s.merges.map(m=>`<mergeCell ref="${spRangeStr(m)}"/>`).join('')+'</mergeCells>';
  const lr=[],lm=new Map();lrels.push(lr);const links=spXLinksOut(s,u=>{let id=lm.get(u);if(!id){lm.set(u,id='rIdh'+(lm.size+1));lr.push([id,SP_NSR+'/hyperlink',u,1])}return id});
  return o+spXCfOut(s,dxf)+spXDvOut(s)+links+spXPageOut(s)+(draws[si]?'<drawing r:id="rId3"/>':'')+(note?'<legacyDrawing r:id="rId1"/>':'')+'</worksheet>'});
 const nfXml=nfList.length?`<numFmts count="${nfList.length}">${nfList.map((f,i)=>`<numFmt numFmtId="${164+i}" formatCode="${X(f)}"/>`).join('')}</numFmts>`:'';
 z.file('xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${nfXml}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${dxfs.length?`<dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>`:''}</styleSheet>`);
 sheetsXml.forEach((x,i)=>z.file(`xl/worksheets/sheet${i+1}.xml`,x));
 const RELS=l=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id,t,to,ext])=>`<Relationship Id="${X(id)}" Type="${X(t)}" Target="${X(to)}"${ext?' TargetMode="External"':''}/>`).join('')}</Relationships>`,ext=b.ext||[];
 const parts=[],themed=b.theme&&spXchUsed(b)[0].length;if(themed){z.file('xl/theme/theme1.xml',b.theme);parts.push(['theme/theme1','openxmlformats-officedocument.theme'])}const MSC='http://schemas.microsoft.com/office/2011/relationships/';notes.forEach((n,i)=>{const d=draws[i],r=[...lrels[i]];if(n){z.file(`xl/comments${i+1}.xml`,n.x);z.file(`xl/drawings/vmlDrawing${i+1}.vml`,n.v);r.push(['rId1',SP_NSR+'/vmlDrawing',`../drawings/vmlDrawing${i+1}.vml`],['rId2',SP_NSR+'/comments',`../comments${i+1}.xml`])}
  if(d){z.file(`xl/drawings/drawing${i+1}.xml`,d.x);r.push(['rId3',SP_NSR+'/drawing',`../drawings/drawing${i+1}.xml`]);parts.push([`drawings/drawing${i+1}`,'openxmlformats-officedocument.drawing']);let k=parts.filter(p=>p[0].startsWith('charts/chart')).length;
   z.file(`xl/drawings/_rels/drawing${i+1}.xml.rels`,RELS(d.parts.map((c,j)=>['rId'+(j+1),SP_NSR+'/chart',`../charts/chart${k+j+1}.xml`])));for(const c of d.parts){k++;z.file(`xl/charts/chart${k}.xml`,c.x);parts.push([`charts/chart${k}`,'openxmlformats-officedocument.drawingml.chart']);const l=[];if(c.s){z.file(`xl/charts/style${k}.xml`,c.s);l.push(['rId1',MSC+'chartStyle',`style${k}.xml`]);parts.push([`charts/style${k}`,'ms-office.chartstyle'])}if(c.c){z.file(`xl/charts/colors${k}.xml`,c.c);l.push(['rId2',MSC+'chartColorStyle',`colors${k}.xml`]);parts.push([`charts/colors${k}`,'ms-office.chartcolorstyle'])}if(l.length)z.file(`xl/charts/_rels/chart${k}.xml.rels`,RELS(l))}}
  if(r.length)z.file(`xl/worksheets/_rels/sheet${i+1}.xml.rels`,RELS(r))});
 ext.forEach((e,i)=>{z.file(`xl/externalLinks/externalLink${i+1}.xml`,e.x);z.file(`xl/externalLinks/_rels/externalLink${i+1}.xml.rels`,RELS(e.r))});
 const dn=Object.entries(b.names||{}).map(([n,v])=>`<definedName name="${X(n)}">${X((v.sheet&&!v.raw?`'${String(v.sheet).replace(/'/g,"''")}'!`:'')+spXOut(v.ref))}</definedName>`).join('')+b.sheets.map(spXSheetNames).join('');
 z.file('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="${b.active||0}"/></bookViews><sheets>${b.sheets.map((s,i)=>`<sheet name="${X(s.name)}" sheetId="${i+1}"${s.hidden?` state="${s.hidden==2?'veryHidden':'hidden'}"`:''} r:id="rId${i+1}"/>`).join('')}</sheets>${ext.length?`<externalReferences>${ext.map((e,i)=>`<externalReference r:id="rIdx${i+1}"/>`).join('')}</externalReferences>`:''}${dn?'<definedNames>'+dn+'</definedNames>':''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
 z.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${b.sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${b.sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${themed?`<Relationship Id="rIdt" Type="${SP_NSR}/theme" Target="theme/theme1.xml"/>`:''}${dyn?`<Relationship Id="rId${b.sheets.length+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sheetMetadata" Target="metadata.xml"/>`:''}${ext.map((e,i)=>`<Relationship Id="rIdx${i+1}" Type="${SP_NSR}/externalLink" Target="externalLinks/externalLink${i+1}.xml"/>`).join('')}</Relationships>`);
 if(dyn)z.file('xl/metadata.xml',SP_META);
 z.file('_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
 z.file('docProps/app.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>SpreadsheetPro (Rudolf OS)</Application></Properties>`);
 z.file('docProps/core.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>SpreadsheetPro</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z/,'Z')}</dcterms:created></cp:coreProperties>`);
 z.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${notes.some(Boolean)?'<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>':''}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${b.sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${dyn?'<Override PartName="/xl/metadata.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml"/>':''}${notes.map((n,i)=>n?`<Override PartName="/xl/comments${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>`:'').join('')}${parts.map(([n,k])=>`<Override PartName="/xl/${n}.xml" ContentType="application/vnd.${k}+xml"/>`).join('')}${ext.map((e,i)=>`<Override PartName="/xl/externalLinks/externalLink${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
 return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
/* ---- templates ---- */
function spTemplate(name){const b=spBookNew(),s=b.sheets[0];const H={b:1,fc:'#ffffff',bg:'#1f4e79'},T={b:1,sz:18,fc:'#1f4e79'},TOT={b:1,bd:{t:'thin',b:'double'}},M='$#,##0.00';
 const put=(a,v,st)=>{const p=SPE.parseA1(a);const x=typeof v=='string'?spParse(v):{v};if(!x)return;const c=x.f?{f:x.f}:{v:x.v};const so=Object.assign({},x.nf?{nf:x.nf}:{},st||{});if(Object.keys(so).length)c.st=so;s.cells.set(spK(p.r,p.c),c)};
 const row=(r,vals,st)=>vals.forEach((v,i)=>{if(v!==''&&v!=null)put(SPE.colName(i)+r,v,st)});
 if(name=='budget'){s.name='Budget';put('A1','Monthly budget',T);row(3,['Category','Planned','Actual','Difference'],H);
  ['Rent','Groceries','Utilities','Transport','Phone and internet','Insurance','Eating out','Savings','Other'].forEach((c,i)=>{const r=i+4;put('A'+r,c);put('B'+r,[1200,450,180,160,90,120,150,300,100][i],{nf:M});put('C'+r,[1200,482,171,140,90,120,205,300,64][i],{nf:M});put('D'+r,'=B'+r+'-C'+r,{nf:M})});
  put('A13','Total',TOT);['B','C','D'].forEach(c=>put(c+'13',`=SUM(${c}4:${c}12)`,{...TOT,nf:M}));put('A15','Income');put('B15',3200,{nf:M});put('A16','Left over',{b:1});put('B16','=B15-C13',{b:1,nf:M});
  s.cw={0:150,1:100,2:100,3:100};s.cf.push({r0:3,c0:3,r1:11,c1:3,t:'lt',a:0,st:{fc:'#9c0006',bg:'#ffc7ce'}});s.charts.push({id:1,type:'column',rg:'A3:C12',x:480,y:66,w:440,h:280,title:'Planned and actual',legend:true});s.freeze={r:3,c:0}}
 else if(name=='invoice'){s.name='Invoice';put('A1','INVOICE',{b:1,sz:24,fc:'#1f4e79'});put('A3','Your company');put('A4','Street, town');put('D3','Invoice no.',{b:1});put('E3','1001');put('D4','Date',{b:1});put('E4','=TODAY()',{nf:'yyyy-mm-dd'});put('A6','Bill to',{b:1});put('A7','Customer name');
  row(9,['Description','','Quantity','Unit price','Amount'],H);for(let r=10;r<=17;r++){put('E'+r,`=IF(C${r}="","",C${r}*D${r})`,{nf:M});s.cells.set(spK(r-1,3),{v:null,st:{nf:M}})}put('A10','Design work');put('C10',10);put('D10',45,{nf:M});put('A11','Printing');put('C11',250);put('D11',0.4,{nf:M});
  put('D19','Subtotal',{b:1});put('E19','=SUM(E10:E17)',{nf:M});put('D20','Tax rate',{b:1});put('E20','8%');put('D21','Tax',{b:1});put('E21','=E19*E20',{nf:M});put('D22','Total',TOT);put('E22','=E19+E21',{...TOT,nf:M});
  s.merges.push({r0:8,c0:0,r1:8,c1:1});s.cw={0:180,1:60,2:80,3:100,4:110}}
 else if(name=='timetable'){s.name='Timetable';put('A1','Weekly timetable',T);row(3,['Time','Monday','Tuesday','Wednesday','Thursday','Friday'],H);
  for(let i=0;i<9;i++){put('A'+(4+i),SPE.fmtValue((8+i)/24,'h:mm'),{b:1});s.cells.get(spK(3+i,0)).st={b:1,nf:'h:mm'}}row(4,['','Maths','English','Maths','Science','Art']);row(5,['','Science','History','Music','Maths','English']);row(7,['','Lunch','Lunch','Lunch','Lunch','Lunch'],{fc:'#7f7f7f',i:1});
  s.cw={0:70,1:110,2:110,3:110,4:110,5:110};s.freeze={r:3,c:1}}
 else if(name=='grades'){s.name='Grade book';put('A1','Grade book',T);row(3,['Student','Test 1','Test 2','Project','Final','Average','Grade'],H);
  const st=[['Avery',88,92,95,90],['Blake',72,65,80,70],['Casey',95,98,92,97],['Devon',58,62,70,64],['Emery',81,77,85,80],['Finley',90,85,88,93]];
  st.forEach((x,i)=>{const r=4+i;row(r,x);put('F'+r,`=ROUND(AVERAGE(B${r}:E${r}),1)`);put('G'+r,`=IFS(F${r}>=90,"A",F${r}>=80,"B",F${r}>=70,"C",F${r}>=60,"D",TRUE,"F")`,{ha:'center'})});
  put('A11','Class average',{b:1});['B','C','D','E','F'].forEach(c=>put(c+'11',`=ROUND(AVERAGE(${c}4:${c}9),1)`,{b:1}));s.cf.push({r0:3,c0:5,r1:8,c1:5,t:'scale',cs:['#f8696b','#ffeb84','#63be7b']});s.cf.push({r0:3,c0:6,r1:8,c1:6,t:'eq',a:'F',st:{fc:'#9c0006',bg:'#ffc7ce'}});
  s.cw={0:120};s.filter={r0:2,c0:0,r1:8,c1:6,cr:{}};s.freeze={r:3,c:1}}
 else if(name=='loan'){s.name='Loan';put('A1','Loan calculator',T);put('A3','Loan amount');put('B3',250000,{nf:M});put('A4','Interest rate (yearly)');put('B4','6.5%');put('A5','Years');put('B5',30);put('A6','Monthly payment',{b:1});put('B6','=-PMT(B4/12,B5*12,B3)',{b:1,nf:M});put('A7','Total paid');put('B7','=B6*B5*12',{nf:M});put('A8','Total interest');put('B8','=B7-B3',{nf:M});
  row(10,['Month','Payment','Interest','Principal','Balance'],H);put('A11',1);put('B11','=$B$6',{nf:M});put('C11','=B3*$B$4/12',{nf:M});put('D11','=B11-C11',{nf:M});put('E11','=B3-D11',{nf:M});
  for(let r=12;r<=370;r++){put('A'+r,'=A'+(r-1)+'+1');put('B'+r,'=$B$6',{nf:M});put('C'+r,`=E${r-1}*$B$4/12`,{nf:M});put('D'+r,`=B${r}-C${r}`,{nf:M});put('E'+r,`=MAX(0,E${r-1}-D${r})`,{nf:M})}
  s.cw={0:160,1:110,2:100,3:100,4:120};s.freeze={r:10,c:0}}
 return b}
