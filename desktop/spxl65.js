/* ===== 1.6.5 (spxl65, plan-1.6.5 Part 17 item 1b): what an Excel file holds besides its cells. Read and written: filters,
   comments, data validation, conditional formatting, page setup, headers and footers, links to other workbooks (as they
   are), hidden sheets; charts are in spxc65.js, links in cells in spxh65.js. What SpreadsheetPro has no place for is counted while the file is read (spLostWords), so that
   saving over the file can say first what it would lose. Used by sprof45.js; a file's text is data: it goes back into
   XML through offX and never becomes markup of the page. ===== */
const SP_NSR='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/* Excel's old numbered colours (8 to 63), for files that name a colour by its number */
const SP_INDEXED=('000000ffffffff000000ff000000ffffff00ff00ff00ffff'+'800000008000000080808000800080008080c0c0c08080809999ff993366ffffccccffff660066ff80800066ccccccff'
 +'000080ff00ffffff0000ffff8000808000000080800000ff00ccffccffffccffccffff9999ccffff99cccc99ffffcc99'+'3366ff33cccc99cc00ffcc00ff9900ff6600666699969696003366339966003300333300993300993366333399333333').match(/.{6}/g).map(x=>'#'+x);
/* the file's own theme colours, in the order cells number them (light 1, dark 1, light 2, dark 2, accents, links) */
function spXTheme(x){const t=offEl(x,'clrScheme');if(!t)return null;const c=n=>{const e=offKids(t,n)[0],k=e&&e.children[0];const v=k&&(k.getAttribute('lastClr')||k.getAttribute('val'));return/^[0-9a-f]{6}$/i.test(v||'')?'#'+v.toLowerCase():''};
 const l=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'].map(c);return l.every(Boolean)?l:null}
const spIsDate=nf=>{const t=String(nf||'').replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'');return/[yd]|mmm/i.test(t)};
const spOn=(n,a)=>/^(1|true)$/.test(n&&n.getAttribute(a)||'');
const spAbs=g=>spRangeStr(g).replace(/([A-Z]+)(\d+)/g,'$$$1$$$2');
const spQuoted=n=>"'"+String(n).replace(/'/g,"''")+"'!";
/* where a relationship points, as a path in the zip */
function spXPath(from,t){if(t.startsWith('/'))return t.slice(1);const a=from.split('/').slice(0,-1);for(const x of t.split('/'))if(x=='..')a.pop();else if(x!='.')a.push(x);return a.join('/')}
async function spXRels(rd,p){return offEls(await rd(p.replace(/([^/]+)$/,'_rels/$1.rels')),'Relationship').map(r=>({id:r.getAttribute('Id')||'',type:(r.getAttribute('Type')||'').split('/').pop(),full:r.getAttribute('Type')||'',to:r.getAttribute('Target')||'',ext:r.getAttribute('TargetMode')=='External'}))}
/* ---- what is lost ---- */
/* L counts by kind. The first group is what a person would miss; "looks" alone does not stop a save */
const SP_LOST=[['cut',n=>`${n.toLocaleString('en-US')} cell${n>1?'s':''} after row 100,000 or column ZZ`],['chart',n=>n>1?n+' charts':'a chart'],['chlook',n=>(n>1?'part of the look of '+n+' charts':'part of the look of a chart')],['pivot',n=>(n>1?n+' pivot tables':'a pivot table')+' (the figures stay, as plain cells)'],['table',n=>(n>1?n+' tables':'a table')+' (the cells stay, as plain cells)'],
 ['picture',()=>'pictures and shapes'],['macro',()=>'macros'],['slicer',()=>'slicers'],['spark',()=>'small charts inside cells (sparklines)'],['control',()=>'buttons and other controls'],['embed',()=>'documents inside the workbook'],['data',()=>'connections to other data'],
 ['sheet',n=>n>1?n+' chart sheets':'a chart sheet'],['cdraw',l=>'in charts, '+[...l].join(', ')+' (the file keeps this)'],['cf',n=>n>1?n+' conditional formatting rules, or part of them':'a conditional formatting rule, or part of it'],['dv',n=>n>1?n+' data validation rules':'a data validation rule'],['filter',()=>'the condition of a filter (it becomes a list of values)'],['link',n=>n>1?'part of '+n+' links that cover many cells, or lead nowhere':'part of a link that covers many cells, or leads nowhere'],
 ['ext',()=>'links to other workbooks'],['lock',()=>'the protection against changes'],['group',()=>'groups of rows or columns that fold'],['thread',()=>'answers to comments as a conversation (they stay as one comment)'],['brk',()=>'page breaks set by hand'],['area',()=>'part of the print areas or repeated headings'],['scen',()=>'scenarios'],['name',()=>'names that mean something else on another sheet'],['tcalc',()=>'the formula a table gives its new rows (the rows it has keep theirs, and a new row here gets it)'],
 ['looks',()=>'some formatting (such as turned text, coloured borders, or colours inside a cell\'s text)']];
function spLostWords(L){return SP_LOST.filter(([k])=>L[k]).map(([k,f])=>({k,t:f(L[k])}))}
/* what SpreadsheetPro itself has and an .xlsx written here does not hold yet */
function spOwnLost(b){const o=[],d=b.sheets.reduce((a,s)=>a+s.dv.filter(spLongList).length,0);if(d)o.push('a list of allowed values longer than Excel takes (255 characters)');if(b.sheets.some(s=>spXLinksOut(s)>SP_LNMAX))o.push('more links on one sheet than Excel takes (65,530)');if(b.sheets.some(s=>(s.tables||[]).some(t=>!sptHeads(s,t)||sptOdd(s,t))))o.push('a table with merged cells, or with a formula in it that fills several cells (its cells stay, as plain cells)');return o}
const spLongList=d=>d.t=='list'&&!String(d.list).startsWith('=')&&String(d.list).replace(/"/g,'""').length>255;
/* the parts of the package that belong to no single sheet */
async function spXBookLost(z,rd,wb,L){const n=re=>z.file(re).length;const add=(k,v)=>{if(v)L[k]=(L[k]||0)+v};
 add('chart',n(/^xl\/(charts\/chart|charts\/chartEx|chartex\/chart)[^/]*\.xml$/i));add('pivot',n(/^xl\/pivotTables\/[^/]+\.xml$/i));add('macro',n(/^xl\/(vbaProject\.bin|macrosheets\/.+)$/i));add('slicer',n(/^xl\/(slicers|timelines)\/[^/]+\.xml$/i));
 add('control',n(/^xl\/(ctrlProps|activeX)\/[^/]+\.xml$/i));add('embed',n(/^xl\/embeddings\/[^/]+$/i));add('data',n(/^xl\/(connections\.xml|queryTables\/[^/]+\.xml|model\/.+)$/i));let pic=n(/^xl\/media\/[^/]+$/i);
 if(!pic)for(const f of z.file(/^xl\/drawings\/drawing[^/]*\.xml$/i).slice(0,200)){const x=await rd(f.name);if(['pic','sp','cxnSp'].some(k=>offEl(x,k))){pic=1;break}}add('picture',pic);
 if(offEl(wb,'workbookProtection'))L.lock=1}
/* links to other workbooks: the parts Excel keeps for them, whole. A formula names them by their place in the list ([1]) */
async function spXExternal(z,rd,wb,target,L){const out=[];for(const e of offEls(offEl(wb,'externalReferences'),'externalReference')){const p=target[e.getAttributeNS(SP_NSR,'id')],f=p&&z.file(p);if(!f)return L.ext=1,[];const x=await f.async('string');if(x.length>8e6||!offEl(offXml(x),'externalLink'))return L.ext=1,[];
  out.push({x,r:(await spXRels(rd,p)).map(r=>[r.id,r.full,r.to,r.ext?1:0])})}return out}
/* a filter read: {r0,c0,r1,c1,cr}, or null. C.free: the rows it hid, which are the filter's own from here on */
function spXFilterIn(af,s,C){const g=af&&spParseRange(af.getAttribute('ref'));if(!g||g.r1>=SPR)return null;const cr={};const text=(r,c)=>{const k=s.cells.get(spK(r,c));if(!k)return'';const v=k.f!=null?C.saved(k):k.v;return v==null?'':SPE.fmtValue(v,k.st&&k.st.nf)};
  for(const fc of offKids(af,'filterColumn')){const c=g.c0+(+fc.getAttribute('colId')||0);if(c>g.c1||!fc.children.length)continue;const fl=offKids(fc,'filters')[0];const vals=new Set(offKids(fl,'filter').map(e=>e.getAttribute('val')||''));if(spOn(fl,'blank'))vals.add('');if(!fl||offKids(fl,'dateGroupItem').length)C.L.filter=1;
   /* the rows the file shows are the truth: what they hold is let through, however Excel wrote it */
   for(let r=g.r0+1;r<=g.r1;r++)if(!s.hid[r])vals.add(text(r,c));cr[c]=[...vals]}
  if(Object.keys(cr).length)for(let r=g.r0+1;r<=g.r1;r++)C.free.push(r);return{...g,cr}}
/* ---- one sheet read: x its XML, s the sheet, C = {rd, p (its path), rels, theme, dxfs, L, off (days to add to dates), saved (cell → value in the file)} ---- */
async function spXSheetIn(x,s,C){const root=x.documentElement,L=C.L,kid=n=>offKids(root,n)[0],add=(k,v)=>{L[k]=(L[k]||0)+(v||1)};
 if(kid('sheetProtection'))L.lock=1;if(offKids(kid('rowBreaks'),'brk').length||offKids(kid('colBreaks'),'brk').length)L.brk=1;if(kid('scenarios'))L.scen=1;spXLinksIn(offKids(kid('hyperlinks'),'hyperlink'),s,C.rels,L);if(offEl(kid('extLst'),'sparklineGroup'))L.spark=1;if(kid('picture'))L.picture=1;
 const ref=t=>String(t||'').trim().split(/\s+/).slice(0,2000).map(spParseRange).filter(Boolean);
 /* comments. Excel's newer ones (conversations) are in a part of their own, with a copy for older versions that says so */
 let th=null;for(const r of C.rels.filter(r=>r.type=='threadedComment')){const people={};for(const q of C.people||[])people[q.getAttribute('id')]=q.getAttribute('displayName')||'';th=th||{};for(const c of offEls(await C.rd(spXPath(C.p,r.to)),'threadedComment')){const a=c.getAttribute('ref'),n=people[c.getAttribute('personId')];const t=(n?n+': ':'')+offKids(c,'text').map(e=>e.textContent).join('');if(c.getAttribute('parentId'))L.thread=1;th[a]=th[a]?th[a]+'\n'+t:t}}
 for(const r of C.rels.filter(r=>r.type=='comments'))for(const c of offEls(await C.rd(spXPath(C.p,r.to)),'comment')){const a=c.getAttribute('ref'),p=SPE.parseA1(a||'');if(!p||p.r>=SPR||p.c>=SPM)continue;const t=th&&th[a]||offEls(c,'t').filter(e=>e.parentNode.localName!='rPh').map(e=>e.textContent).join('');if(t)s.cm[spK(p.r,p.c)]=t.slice(0,32767)}
 /* data validation, Excel 2010's kind (a list on another sheet) included */
 for(const d of[...offKids(kid('dataValidations'),'dataValidation'),...offEls(kid('extLst'),'dataValidation')]){const gs=ref(d.getAttribute('sqref')||offKids(d,'sqref').map(e=>e.textContent).join(' ')),R=spXDvIn(d,C.off);if(!gs.length)continue;if(!R||s.dv.length+gs.length>5000){add('dv');continue}for(const g of gs)s.dv.push({...g,...R,...(R.x?{x:{...R.x}}:{})})}
 /* conditional formatting: the rule that wins comes last here, first in Excel */
 const rules=[],known=new Set();for(const f of offKids(root,'conditionalFormatting')){const gs=ref(f.getAttribute('sqref'));for(const e of offKids(f,'cfRule')){offEls(offKids(e,'extLst')[0],'id').forEach(i=>known.add(i.textContent.trim()));const R=spXCfIn(e,C);if(!R||!gs.length||rules.length+gs.length>2000){add('cf');continue}if(R.odd||gs.length>1&&/top|bottom|dup|scale|bar/.test(R.r.t))add('cf');for(const g of gs)rules.push([+e.getAttribute('priority')||0,{...g,...R.r}])}}
 for(const e of offEls(kid('extLst'),'cfRule'))if(!known.has(e.getAttribute('id')||''))add('cf');
 s.cf=rules.map((r,i)=>[r,i]).sort((a,b)=>b[0][0]-a[0][0]||b[1]-a[1]).map(r=>r[0][1]);
 /* the filter: the sheet's own, or its first table's */
 s.filter=spXFilterIn(kid('autoFilter')||C.tableFilter,s,C);
 /* the page */
 const ps=kid('pageSetup'),po=kid('printOptions'),pm=kid('pageMargins'),hf=kid('headerFooter'),X={},P={},num=(n,a,lo,hi)=>{const v=n&&n.getAttribute(a);return v!=null&&v!==''&&+v>=lo&&+v<=hi?+v:undefined};
 const fit=spOn(offEl(kid('sheetPr'),'pageSetUpPr'),'fitToPage');
 if(ps||fit){P.land=!!ps&&ps.getAttribute('orientation')=='landscape';P.fit=fit;const pz=num(ps,'paperSize',1,200);P.size={1:'Letter',5:'Legal',9:'A4'}[pz];if(!P.size){delete P.size;if(pz)X.paper=pz}X.scale=num(ps,'scale',10,400);X.fw=num(ps,'fitToWidth',0,32767);X.fh=num(ps,'fitToHeight',0,32767);if(fit&&X.fh==null)X.fh=1}
 if(spOn(po,'gridLines'))P.grid=true;if(spOn(po,'headings'))X.head=1;if(spOn(po,'horizontalCentered'))X.hc=1;if(spOn(po,'verticalCentered'))X.vc=1;
 if(pm){const m=SP_MARGINS.map(([n,d])=>num(pm,n,0,50)??d);if(m.some((v,i)=>v!=SP_MARGINS[i][1]))X.m=m}
 if(hf){const h={};for(const a of SP_HFA)if(hf.getAttribute(a)!=null)h[a]=spOn(hf,a)?1:0;for(const n of SP_HF){const e=offKids(hf,n)[0];if(e)h[n]=e.textContent.replace(/&G/g,'').slice(0,255)}X.hf=h}
 for(const k of Object.keys(X))if(X[k]===undefined)delete X[k];if(Object.keys(X).length)P.x=X;if(Object.keys(P).length)s.print=P}
const SP_MARGINS=[['left',.7],['right',.7],['top',.75],['bottom',.75],['header',.3],['footer',.3]],SP_HF=['oddHeader','oddFooter','evenHeader','evenFooter','firstHeader','firstFooter'],SP_HFA=['differentOddEven','differentFirst','scaleWithDoc','alignWithMargins'];
/* print areas and repeated rows are names in the workbook. t: the name's text, i: 'Print_Area' or 'Print_Titles' */
function spXPrintName(s,kind,t,L){const ps=String(t).split(/,(?=(?:[^']|'[^']*')*$)/).map(a=>spParseRange(a.replace(/^.*!/,'')));const P=s.print=s.print||{};
 if(kind=='Print_Area'){if(ps.length==1&&ps[0])P.area=spRangeStr(ps[0]);else L.area=1}else{const rows=ps.find(g=>g&&g.c0==0&&g.c1==SPM-1);if(rows)P.rep=(rows.r0+1)+':'+(rows.r1+1);if(!rows||ps.length>1)L.area=1}if(P.fit==null)P.fit=false}
/* ---- data validation, one rule ---- */
function spXDvIn(d,off){const at=n=>d.getAttribute(n)||'',f=n=>{const e=offKids(d,n)[0];return e?e.textContent.trim():''},a=f('formula1'),b=f('formula2'),t=at('type')||'none',op=at('operator')||'between',R={t:'any',msg:at('error').slice(0,255)};
 const x={};for(const[k,n]of[['pt','promptTitle'],['p','prompt'],['et','errorTitle']])if(at(n))x[k]=at(n).slice(0,255);if(/^(warning|information)$/.test(at('errorStyle')))x.es=at('errorStyle');if(!spOn(d,'showErrorMessage'))x.free=1;if(!spOn(d,'showInputMessage')&&x.p)x.np=1;if(!spOn(d,'allowBlank'))x.nb=1;if(spOn(d,'showDropDown'))x.na=1;if(Object.keys(x).length)R.x=x;
 if(t=='none')return R;
 if(t=='list'){if(!a)return null;R.t='list';R.list=/^".*"$/s.test(a)?a.slice(1,-1).replace(/""/g,'"'):'='+spXIn(a);return R}
 const k={whole:'whole',decimal:'num',date:'date',textLength:'len'}[t],isN=v=>/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v);if(!k||!isN(a)||/etween/.test(op)&&!isN(b))return null;R.t=k;let lo=null,hi=null;const step=k=='num'?0:1;
 if(op=='between'){lo=Math.min(+a,+b);hi=Math.max(+a,+b)}else if(op=='equal')lo=hi=+a;else if(op=='greaterThanOrEqual')lo=+a;else if(op=='lessThanOrEqual')hi=+a;else if(op=='greaterThan'&&step)lo=Math.floor(+a)+1;else if(op=='lessThan'&&step)hi=Math.ceil(+a)-1;else return null;
 if(k=='len'){if(hi==null||lo>0)return null;R.max=String(hi);return R}
 const w=v=>v==null?'':k=='date'?SPE.fmtValue(v+off,'yyyy-mm-dd'):String(v);if(k=='date'&&[lo,hi].some(v=>v!=null&&(!Number.isInteger(v)||v+off<1||v+off>2958465)))return null;R.min=w(lo);R.max=w(hi);return R}
function spXDvOut(s){const o=[];for(const d of s.dv){const x=d.x||{},at=(n,v)=>v?` ${n}="${offX(String(v).slice(0,255))}"`:'',v=t=>t===''||t==null?null:d.t=='date'?SPE.parseDate(String(t)):isNaN(+t)?null:+t;let ty='',f1='',f2='',op='';
  if(d.t=='list'){if(spLongList(d))continue;const l=String(d.list||'');ty='list';f1=l.startsWith('=')?spXOut(l.slice(1)):'"'+l.replace(/"/g,'""')+'"'}
  else if(d.t=='len'){if(v(d.max)==null)continue;ty='textLength';op='lessThanOrEqual';f1=v(d.max)}
  else if(/^(whole|num|date)$/.test(d.t)){ty={whole:'whole',num:'decimal',date:'date'}[d.t];const a=v(d.min),b=v(d.max);if(a!=null&&b!=null){f1=a;f2=b}else if(a!=null){op='greaterThanOrEqual';f1=a}else if(b!=null){op='lessThanOrEqual';f1=b}else if(d.t=='date'){f1=0;f2=2958465}else{f1=-1e15;f2=1e15}}
  else if(!x.p&&!x.pt)continue;
  o.push(`<dataValidation${ty?` type="${ty}"`:''}${/^(warning|information)$/.test(x.es)?` errorStyle="${x.es}"`:''}${op?` operator="${op}"`:''}${x.nb?'':' allowBlank="1"'}${x.na?' showDropDown="1"':''}${(x.p||x.pt)&&!x.np?' showInputMessage="1"':''}${x.free?'':' showErrorMessage="1"'}${at('errorTitle',x.et)}${at('error',d.msg)}${at('promptTitle',x.pt)}${at('prompt',x.p)} sqref="${spRangeStr(d)}">${f1!==''?`<formula1>${offX(f1)}</formula1>`:''}${f2!==''?`<formula2>${offX(f2)}</formula2>`:''}</dataValidation>`)}
 return o.length?`<dataValidations count="${o.length}">${o.join('')}</dataValidations>`:''}
/* ---- conditional formatting, one rule. odd: only part of it is kept ---- */
const SP_CFOP={greaterThan:'gt',lessThan:'lt',greaterThanOrEqual:'ge',lessThanOrEqual:'le',equal:'eq',notEqual:'ne',between:'between'};
function spXDxf(d,theme){const st={};let odd=false;const f=offKids(d,'font')[0],fl=offKids(d,'fill')[0];if(f){const b=offKids(f,'b')[0];if(b&&b.getAttribute('val')!='0')st.b=1;const c=spXColor(offKids(f,'color')[0],theme);if(c)st.fc=c;if(['i','u','strike'].some(n=>offKids(f,n)[0]))odd=true}
 if(fl){const p=offKids(fl,'patternFill')[0],c=p&&(spXColor(offKids(p,'bgColor')[0],theme)||spXColor(offKids(p,'fgColor')[0],theme));if(c)st.bg=c;if(!p||p.getAttribute('patternType')&&!/solid|none/.test(p.getAttribute('patternType')))odd=true}if(offKids(d,'numFmt')[0]||offEls(offKids(d,'border')[0],'color').length)odd=true;return{st,odd}}
function spXCfIn(e,C){const t=e.getAttribute('type'),fs=offKids(e,'formula').map(f=>f.textContent.trim()),dx=C.dxfs[+(e.getAttribute('dxfId')||-1)]||{st:{}},r={a:'',b:'',st:dx.st};let odd=dx.odd||spOn(e,'stopIfTrue');
 const k=f=>/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(f||'')?String(+f):null,tx=f=>/^"([^"]|"")*"$/.test(f||'')?f.slice(1,-1).replace(/""/g,'"'):null;
 if(t=='cellIs'){const o=SP_CFOP[e.getAttribute('operator')];if(!o)return null;r.t=o;const w=tx(fs[0]);if(/^(eq|ne)$/.test(o)&&w!=null){if(w!==''&&!isNaN(+w))return null;r.a=w}else{if(k(fs[0])==null)return null;r.a=k(fs[0]);if(o=='between'){if(k(fs[1])==null)return null;r.b=k(fs[1])}}}
 else if(t=='containsText'){r.t='text';r.a=e.getAttribute('text')||'';if(!r.a||/[*?~]/.test(r.a))return null}
 else if(t=='top10'){if(spOn(e,'percent'))return null;r.t=spOn(e,'bottom')?'bottom':'top';r.a=String(+e.getAttribute('rank')||10)}
 else if(t=='duplicateValues')r.t='dup';
 else if(t=='colorScale'){const q=offKids(e,'colorScale')[0],v=offKids(q,'cfvo').map(c=>c.getAttribute('type')+(c.getAttribute('val')||'')),cs=offKids(q,'color').map(c=>spXColor(c,C.theme));if(cs.length!=v.length||!cs.every(Boolean)||v[0]!='min0'&&v[0]!='min'||!/^max0?$/.test(v.at(-1))||v.length>3||v.length==3&&!/^percent(ile)?50$/.test(v[1]))return null;r.t='scale';r.cs=cs;if(v[1]=='percentile50')r.mid=1}
 else if(t=='dataBar'){const q=offKids(e,'dataBar')[0];if(offKids(q,'cfvo').some(c=>!/^(min|max|autoMin|autoMax)$/.test(c.getAttribute('type'))))return null;r.t='bar';r.color=spXColor(offKids(q,'color')[0],C.theme)||undefined;if(q&&q.getAttribute('showValue')=='0')odd=true}
 else return null;return{r,odd}}
/* dxf(xml) gives the number of a format in styles.xml */
function spXCfOut(s,dxf){const n=s.cf.length,q=t=>offX('"'+String(t).replace(/"/g,'""')+'"'),op=Object.fromEntries(Object.entries(SP_CFOP).map(([k,v])=>[v,k]));let o='';
 s.cf.forEach((R,i)=>{const st=R.st||{bg:'#ffc7ce',fc:'#9c0006'},num=v=>v!==''&&v!=null&&!isNaN(+v),rgb=c=>'FF'+spHex(c),head=(t,more='')=>`<cfRule type="${t}"${/^(colorScale|dataBar)$/.test(t)?'':` dxfId="${dxf(`<dxf>${st.b||st.fc?`<font>${st.b?'<b/>':''}${st.fc?`<color rgb="${rgb(st.fc)}"/>`:''}</font>`:''}${st.bg?`<fill><patternFill patternType="solid"><fgColor rgb="${rgb(st.bg)}"/><bgColor rgb="${rgb(st.bg)}"/></patternFill></fill>`:''}</dxf>`)}"`} priority="${n-i}"${more}`;let x='';
  if(op[R.t]){let a=R.a,b=R.b;if(R.t=='between'){if(!num(a)||!num(b))return;[a,b]=[+a,+b].sort((x,y)=>x-y)}x=head('cellIs',` operator="${op[R.t]}">`)+[a,...(R.t=='between'?[b]:[])].map(v=>`<formula>${v===''||v==null?(/^(eq|ne)$/.test(R.t)?q(''):0):num(v)?+v:q(v)}</formula>`).join('')+'</cfRule>'}
  else if(R.t=='text')x=head('containsText',` operator="containsText" text="${offX(R.a)}">`)+`<formula>NOT(ISERROR(SEARCH(${q(R.a)},${SPE.a1(R.r0,R.c0)})))</formula></cfRule>`;
  else if(R.t=='top'||R.t=='bottom')x=head('top10',`${R.t=='bottom'?' bottom="1"':''} rank="${Math.min(1000,Math.max(1,Math.trunc(+R.a)||10))}"/>`);
  else if(R.t=='dup')x=head('duplicateValues','/>');
  else if(R.t=='scale'){const cs=Array.isArray(R.cs)&&/^[23]$/.test(R.cs.length)?R.cs:SP_SCALE;x=head('colorScale','>')+`<colorScale><cfvo type="min"/>${cs.length==3?`<cfvo type="percent${R.mid?'ile':''}" val="50"/>`:''}<cfvo type="max"/>${cs.map(c=>`<color rgb="${rgb(c)}"/>`).join('')}</colorScale></cfRule>`}
  else if(R.t=='bar')x=head('dataBar','>')+`<dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${rgb(R.color||'#638ec6')}"/></dataBar></cfRule>`;
  if(x)o+=`<conditionalFormatting sqref="${spRangeStr(R)}">${x}</conditionalFormatting>`});return o}
const SP_SCALE=['#f8696b','#ffeb84','#63be7b'],spHex=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c.slice(1).toUpperCase():'000000';
/* ---- filter, page, comments: written ---- */
/* the rows a filter hides: {row: 1} */
/* the last row a filter decides on: a row of totals right under the list (SUBTOTAL) is in the list's block but is never hidden, as in Excel */
function spFilterEnd(s,F=s.filter){if(F.name)return F.r1-(F.tot?1:0);/* (a table says itself whether it has totals) */if(F.r1>F.r0+1)for(let c=F.c0;c<=F.c1;c++)if(SPE.isTotal(s.cells.get(spK(F.r1,c))))return F.r1-1;return F.r1}
/* every change worked out, then the rows each filter hides looked at again: when they differ, the totals of the rows in view follow */
function spRecalc(b,changed){SPE.recalc(b,changed);let d=false;for(const s of b.sheets){const h=spFilterHides(s),o=s._fh||{},k=Object.keys(h);if(k.length!=Object.keys(o).length||k.some(r=>!o[r]))d=true;s._fh=h}if(d)SPE.recalc(b,[],true)}
function spFilterHides(s){const h={};for(const F of spFiltersOf(s)){const cs=Object.entries(F.cr||{}).filter(([,a])=>Array.isArray(a)).map(([c,a])=>[+c,new Set(a)]);if(cs.length)for(let r=F.r0+1,z=spFilterEnd(s,F);r<=z;r++)if(cs.some(([c,a])=>!a.has(spText(s.cells.get(spK(r,c))))))h[r]=1}return h}
const spXFilterOut=s=>s.filter?spXFilterXml(s.filter):'';
function spXFilterXml(F){const cs=Object.entries(F.cr||{}).filter(([c,a])=>Array.isArray(a)&&+c>=F.c0&&+c<=F.c1).sort((a,b)=>a[0]-b[0]);
 return`<autoFilter ref="${spRangeStr(F)}">${cs.map(([c,a])=>`<filterColumn colId="${c-F.c0}"><filters${a.includes('')?' blank="1"':''}>${a.filter(v=>v!=='').map(v=>`<filter val="${offX(v)}"/>`).join('')}</filters></filterColumn>`).join('')}</autoFilter>`}
const spFits=P=>!!(P.size||P.land||P.area||P.rep||P.fit)&&P.fit!==false;
function spXPageOut(s){const P=s.print||{},X=P.x&&typeof P.x=='object'?P.x:{},n=(v,lo,hi)=>typeof v=='number'&&v>=lo&&v<=hi?v:null,fit=spFits(P);const m=SP_MARGINS.map(([k,d],i)=>`${k}="${n(Array.isArray(X.m)?X.m[i]:null,0,50)??d}"`).join(' ');
 const po=(P.grid?' gridLines="1"':'')+(X.head?' headings="1"':'')+(X.hc?' horizontalCentered="1"':'')+(X.vc?' verticalCentered="1"':''),pz={Letter:1,Legal:5,A4:9}[P.size]||n(X.paper,1,200),sc=!fit&&n(X.scale,10,400);
 const ps=(pz?` paperSize="${pz}"`:'')+(sc?` scale="${sc}"`:'')+(fit?` fitToWidth="${n(X.fw,0,32767)??1}" fitToHeight="${n(X.fh,0,32767)??0}"`:'')+(P.land?' orientation="landscape"':'');const h=X.hf&&typeof X.hf=='object'?X.hf:null;
 return(po?`<printOptions${po}/>`:'')+`<pageMargins ${m}/>`+(ps?`<pageSetup${ps}/>`:'')+(h?`<headerFooter${SP_HFA.map(a=>h[a]!=null?` ${a}="${h[a]?1:0}"`:'').join('')}>${SP_HF.map(k=>h[k]?`<${k}>${offX(h[k])}</${k}>`:'').join('')}</headerFooter>`:'')}
/* the names Excel keeps for a sheet's filter, print area and repeated rows; i: the sheet's place */
function spXSheetNames(s,i){const P=s.print||{},q=spQuoted(s.name),o=[],nm=(n,t,h)=>o.push(`<definedName name="_xlnm.${n}" localSheetId="${i}"${h?' hidden="1"':''}>${offX(t)}</definedName>`);if(s.filter)nm('_FilterDatabase',q+spAbs(s.filter),1);const a=P.area&&spParseRange(P.area);if(a)nm('Print_Area',q+spAbs(a));
 const r=/^(\d{1,6})(?::(\d{1,6}))?$/.exec(P.rep||'');if(r&&+r[1]&&+(r[2]||1))nm('Print_Titles',`${q}$${r[1]}:$${r[2]||r[1]}`);return o.join('')}
/* comments: their part, and the drawing Excel wants for each one's box */
function spXCommentsOut(s){const l=Object.entries(s.cm).map(([k,t])=>[...spRC(+k),String(t)]).filter(([r,c,t])=>r>=0&&r<SPR&&c>=0&&c<SPM&&t).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(!l.length)return null;const who=[''],by=t=>{const m=/^([^:\n]{1,60}):/.exec(t);if(!m)return 0;let i=who.indexOf(m[1]);if(i<0)i=who.push(m[1])-1;return i};
 const list=l.map(([r,c,t])=>`<comment ref="${SPE.a1(r,c)}" authorId="${by(t)}"><text><r><rPr><sz val="9"/><color indexed="81"/><rFont val="Tahoma"/><family val="2"/></rPr><t xml:space="preserve">${offX(t)}</t></r></text></comment>`).join('');
 return{x:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors>${who.map(w=>`<author>${offX(w)}</author>`).join('')}</authors><commentList>${list}</commentList></comments>`,
  v:`<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>`
   +l.map(([r,c,t],i)=>{const h=Math.min(12,Math.max(4,Math.ceil(t.length/22)+t.split('\n').length));return`<v:shape id="_x0000_s${1025+i}" type="#_x0000_t202" style="position:absolute;margin-left:60pt;margin-top:2pt;width:108pt;height:${h*15}pt;z-index:${i+1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${c+1}, 15, ${Math.max(0,r-1)}, 10, ${c+3}, 15, ${Math.max(0,r-1)+h}, 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${r}</x:Row><x:Column>${c}</x:Column></x:ClientData></v:shape>`}).join('')+'</xml>'}}
