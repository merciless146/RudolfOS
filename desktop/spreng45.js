/* ===== 1.4.5 (spreng45): SpreadsheetPro's formula engine. No eval or Function: formulas are tokenized and parsed
   into a tree, then evaluated. Values: numbers, strings, booleans, errors ({e:'#DIV/0!'}), empty (null); ranges are
   {rg:{s,r0,c0,r1,c1}} until a function reads them. Dates are numbers, as in Excel (days since 1899-12-30).
   The engine knows nothing of the page: SpreadsheetPro gives it a book through SPE.calc(book). ===== */
const SPE=(()=>{
const ERR=e=>({e});const isE=v=>v&&typeof v=='object'&&'e'in v;
const E={div:ERR('#DIV/0!'),val:ERR('#VALUE!'),ref:ERR('#REF!'),name:ERR('#NAME?'),na:ERR('#N/A'),num:ERR('#NUM!'),cyc:ERR('#CIRCULAR!'),nul:ERR('#NULL!'),spill:ERR('#SPILL!'),calc:ERR('#CALC!')};
const MAXC=702,MAXR=100000;
/* thrown when one value is wanted and a list is there: the formula is worked out again as lists (below, "results that fill several cells") */
const AGAIN={again:1};
/* ---- A1 names ---- */
 function colName(c){let s='';c++;while(c>0){const m=(c-1)%26;s=String.fromCharCode(65+m)+s;c=Math.floor((c-1)/26)}return s}
 function colNum(s){let n=0;for(const ch of s.toUpperCase())n=n*26+(ch.charCodeAt(0)-64);return n-1}
const a1=(r,c)=>colName(c)+(r+1);
 function parseA1(s){const m=/^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(s);if(!m)return null;const c=colNum(m[1]),r=+m[2]-1;return c<MAXC&&r>=0&&r<MAXR?{r,c}:null}
/* ---- tokens ---- */
const OPS=['<>','<=','>=','+','-','*','/','^','&','=','<','>','%'];
 function tokenize(src,pos){/* pos: each token says where it stands (p to q) */const t=[];let i=0,at=0,got=0;const n=src.length,mark=()=>{if(t.length>got){t[got].p=at;t[got].q=i;got=t.length}at=i};
 while(i<n){if(pos)mark();const ch=src[i];
  if(/\s/.test(ch)){i++;continue}
  if(ch=='"'){let s='';i++;while(i<n){if(src[i]=='"'){if(src[i+1]=='"'){s+='"';i+=2;continue}break}s+=src[i++]}if(i>=n)throw E.val;i++;t.push({k:'str',v:s});continue}
  if(ch=='#'){const m=/^#(DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!|NULL!|CIRCULAR!|SPILL!|CALC!)/i.exec(src.slice(i));if(m){t.push({k:'err',v:'#'+m[1].toUpperCase()});i+=m[0].length;continue}/* A1#: all of the result that begins in A1 */const l=t.at(-1);if(l&&(l.k=='ref'||l.k=='err')&&!/\s/.test(src[i-1])){t.push({k:'hash'});i++;continue}throw E.name}
  if(ch=='@'){t.push({k:'at'});i++;continue}
  if(ch=="'"){let s='';i++;while(i<n&&!(src[i]=="'"&&src[i+1]!="'")){if(src[i]=="'"){s+="'";i+=2;continue}s+=src[i++]}i++;if(src[i]!='!')throw E.ref;i++;t.push({k:'sheet',v:s});continue}
  if(ch=='['){/* a sheet of another workbook: [1]Prices! (its place in the file's list of links) */const m=/^(\[\d{1,4}\][^\s!'"(),;:+*/&=<>^{}[\]-]+)!/.exec(src.slice(i,i+300));if(!m){/* [x]: a name LAMBDA can do without */const o=/^\[([\p{L}_\\][\p{L}\p{N}_.\\]*)\]/u.exec(src.slice(i,i+260));if(!o)throw E.val;t.push({k:'opt',v:o[1].toUpperCase()});i+=o[0].length;continue}t.push({k:'sheet',v:m[1]});i+=m[0].length;continue}
  const num=/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
  if(num&&!/^\d+:\d+/.test(src.slice(i))){t.push({k:'num',v:+num[0]});i+=num[0].length;continue}
  const w=/^[\p{L}_\\$][\p{L}\p{N}_.$]*/u.exec(src.slice(i))||/^\d+:\d+/.exec(src.slice(i))&&{0:/^\$?\d+:\$?\d+/.exec(src.slice(i))[0]};
  if(w){let s=w[0];i+=s.length;
   if(src[i]=='!'){i++;t.push({k:'sheet',v:s});continue}
   /* A1:B2, A:A, 1:3 */
   const rest=src.slice(i);const m2=/^:(\$?[A-Za-z]{1,3}\$?\d+|\$?[A-Za-z]{1,3}|\$?\d+)/.exec(rest);
   if(m2&&(parseA1(s)||/^\$?[A-Za-z]{1,3}$/.test(s)||/^\$?\d+$/.test(s))){t.push({k:'rng',a:s,b:m2[1]});i+=m2[0].length;continue}
   if(/^\d+:\d+$/.test(s.replace(/\$/g,''))){const [x,y]=s.split(':');t.push({k:'rng',a:x,b:y});continue}
   if(parseA1(s)){t.push({k:'ref',v:s});continue}
   const u=s.toUpperCase();
   if((u=='TRUE'||u=='FALSE')&&src[i]!='('){t.push({k:'bool',v:u=='TRUE'});continue}
   t.push({k:src[i]=='('?'fn':'name',v:u});continue}
  const op=OPS.find(o=>src.startsWith(o,i));if(op){t.push({k:'op',v:op});i+=op.length;continue}
  if(ch=='('||ch==')'||ch==','||ch==';'){t.push(ch==';'?{k:',',row:1}:{k:ch});i++;continue}
  if(ch=='{'||ch=='}'){t.push({k:ch});i++;continue}
  throw E.name}
 if(pos)mark();return t}
/* the functions that take a function as their last argument: MAP(A1:A9,LAMBDA(x,x*2)) */
/* (A1:B2,C5,E1:E9): several areas as one reference. These take them all, as if each were an argument of its own; AREAS counts them */
const UNION=new Set('SUM,PRODUCT,SUMSQ,AVERAGE,AVERAGEA,COUNT,COUNTA,MIN,MAX,MINA,MAXA,MEDIAN,VAR,VAR.S,VARP,VAR.P,STDEV,STDEV.S,STDEVP,STDEV.P'.split(',')),isRef=n=>['ref','rng','spill','name','loc','fn','call','union'].includes(n.t);
const LAMF=new Set(['MAP','REDUCE','SCAN','BYROW','BYCOL','MAKEARRAY']);
/* a formula that cannot be read, with a word for the person */
const why=t=>({e:'#VALUE!',why:t});
/* Excel has columns up to XFD and rows up to 1048576: a name like that is a cell there */
const xlCell=v=>{const m=/^([A-Z]{1,3})(\d{1,7})$/.exec(v);return!!m&&colNum(m[1])<16384&&+m[2]>0&&+m[2]<=1048576};
/* ---- parser (precedence as in Excel: comparison < & < + - < * / < ^ < unary < %) ---- */
const BIN={'=':1,'<>':1,'<':1,'>':1,'<=':1,'>=':1,'&':2,'+':3,'-':3,'*':4,'/':4,'^':5};
 function parse(src,pos){/* pos: each part says where it stands in the text (p to q) */const t=tokenize(src,pos);let p=0,sc=null;const peek=()=>t[p],next=()=>t[p++];/* sc: the names LET and LAMBDA have given so far */const has=v=>{for(let x=sc;x;x=x.up)if(x.n==v)return x;return null};
 function expr(min){let l=unary();for(;;){const o=peek();if(!o||o.k!='op'||!(o.v in BIN)||BIN[o.v]<min)break;next();const r=expr(BIN[o.v]+1);l={t:'bin',o:o.v,l,r}}return l}
 function unary(){const o=peek();if(o&&o.k=='op'&&(o.v=='-'||o.v=='+')){next();return{t:'un',o:o.v,a:unary()}}return postfix(primary())}
 function postfix(a){while(peek()&&peek().k=='op'&&peek().v=='%'){next();a={t:'pct',a}}return a}
 function refNode(sheet,tk){const n=refNode0(sheet,tk);if(p<t.length&&t[p].k=='hash'){p++;return n.t=='ref'?{t:'spill',a:n}:n}return n}
 function refNode0(sheet,tk){if(tk.k=='err')return{t:'err',v:tk.v};if(tk.k=='ref')return{t:'ref',sheet,a:tk.v};if(tk.k=='rng')return{t:'rng',sheet,a:tk.a,b:tk.b};throw E.ref}
 function primary(){const k=t[p];let n=primary0();const at=()=>{if(pos){n.p=k.p;n.q=t[p-1].q}};at();
  /* what gives a function is called by a bracket after it: LAMBDA(x,x+1)(5) */
  if(n.t=='fn'||n.t=='call'||n.t=='loc'||k.k=='(')while(peek()&&peek().k=='('){next();n={t:'call',a:n,args:list()};at()}return n}
 /* the arguments up to the closing bracket */
 function list(){const args=[];if(peek()&&peek().k==')'){next();return args}for(;;){if(peek()&&(peek().k==','||peek().k==')'))args.push({t:'blank'});else args.push(expr(1));const s=next();if(!s)throw E.val;if(s.k==')')break;if(s.k!=',')throw E.val}return args}
 /* LET(name, value, …, result) and LAMBDA(name, …, result): a name is an argument that is a name alone with a comma after it */
 function bind(f,seen){const k=t[p],c=t[p+1];if(!k||!c||c.k!=','||c.row)return null;if(k.k=='opt'&&f=='LAMBDA');else if(k.k!='name'){if(f=='LET'&&seen.size<1&&k.k!='ref'||k.k!='ref'&&k.k!='bool'&&k.k!='num'&&k.k!='str')return null;throw why(k.k=='ref'?k.v.toUpperCase()+' is a cell, so it cannot be a name in '+f+'. Another name would be '+k.v.replace(/\$/g,'')+'_':'A name in '+f+' begins with a letter')}
  if(k.v.includes('.'))throw why('A name in '+f+' has no point in it: '+k.v);if(/^R\d+C\d+$/.test(k.v)||xlCell(k.v))throw why(k.v+' is a cell in Excel, so it cannot be a name in '+f);if(seen.has(k.v))throw why('The name '+k.v+' is given twice in '+f);seen.add(k.v);p+=2;const b={t:'bind',v:k.v};if(k.k=='opt')b.opt=1;if(pos){b.p=k.p;b.q=k.q}return b}
 function letArgs(){const args=[],was=sc,seen=new Set();for(;;){const b=bind('LET',seen);if(!b)break;args.push(b,peek()&&peek().k==','?{t:'blank'}:expr(1));const c=next();if(!c||c.k!=',')throw why('LET ends with what it works out: LET(name, value, result)');const g=args.at(-1);sc={n:b.v,up:sc,lam:g.t=='fn'&&g.f=='LAMBDA'}}
  if(!args.length)throw why('LET begins with a name and its value: LET(name, value, result)');args.push(expr(1));const c=next();if(!c)throw E.val;if(c.k!=')')throw why('Each name in LET has a value after it, and the result comes last');sc=was;return args}
 function lamArgs(){const args=[],was=sc,seen=new Set();for(let b;b=bind('LAMBDA',seen);){args.push(b);sc={n:b.v,up:sc}}if(args.length>253)throw E.val;args.push(expr(1));const c=next();if(!c)throw E.val;if(c.k!=')')throw why('LAMBDA has names first and one formula last: LAMBDA(x, x*2)');sc=was;return args}
 function primary0(){const k=next();if(!k)throw E.val;
  switch(k.k){case'num':return{t:'num',v:k.v};case'str':return{t:'str',v:k.v};case'bool':return{t:'bool',v:k.v};case'err':return refNode(null,k);case'at':return{t:'one',a:primary()};
   case'sheet':{const r=next();if(!r)throw E.ref;return refNode(k.v,r)}
   case'ref':case'rng':return refNode(null,k);
   case'name':return{t:has(k.v)?'loc':'name',v:k.v};
   case'fn':{next();if(k.v=='LET')return{t:'fn',f:k.v,args:letArgs(),sp:1};if(k.v=='LAMBDA')return{t:'fn',f:k.v,args:lamArgs(),sp:1};let args=list();if(UNION.has(k.v)&&args.some(x=>x.t=='union'))args=args.flatMap(x=>x.t=='union'?x.args:[x]);
    /* a function of Excel's keeps its name, LET(sum,SUM(A1:A3),SUM(sum,1)), unless LET gives that name to a LAMBDA */const own=has(k.v);if(own&&(own.lam||!F[k.v])){const a={t:'loc',v:k.v};if(pos){a.p=k.p;a.q=k.q}return{t:'call',a,args}}
    const n={t:'fn',f:k.v,args};if(LAMF.has(k.v)){n.sp=1;const l=args.at(-1);if(l&&l.t=='name')l.eta=1}if(k.v=='ISOMITTED'||k.v=='AREAS'||k.v=='ISREF')n.sp=1;return n}
   case'(':{const e=expr(1);let c=next();if(c&&c.k==','&&!c.row){const l=[e];do{l.push(expr(1));c=next()}while(c&&c.k==','&&!c.row);if(!c||c.k!=')'||!l.every(isRef))throw E.val;return{t:'union',args:l.flatMap(x=>x.t=='union'?x.args:[x])}}if(!c||c.k!=')')throw E.val;return e}
   case'{':{const rows=[[]];for(;;){const v=next();if(!v)throw E.val;if(v.k=='}')break;if(v.k==','){if(v.row)rows.push([]);continue}if(v.k=='op'&&v.v=='-'){const n=next();rows.at(-1).push(-n.v);continue}rows.at(-1).push(v.k=='err'?ERR(v.v):v.v)}if(rows.some(r=>!r.length||r.length!=rows[0].length))throw E.val;return{t:'arr',v:rows}}
  }throw E.val}
 const e=expr(1);if(p<t.length)throw E.val;return e}
/* ---- references ---- */
 function rangeOf(n,ctx){const sh=n.sheet!=null?ctx.sheetByName(n.sheet):ctx.sheet;if(!sh)return null;
 if(n._g!==undefined)return n._g&&{s:sh,r0:n._g.r0,c0:n._g.c0,r1:n._g.r1,c1:n._g.c1};const g=rangeOf0(n,sh);n._g=g;return g}
 function rangeOf0(n,sh){
 if(n.t=='ref'){const a=parseA1(n.a);return a&&{s:sh,r0:a.r,c0:a.c,r1:a.r,c1:a.c}}
 const A=n.a.replace(/\$/g,''),B=n.b.replace(/\$/g,'');
 if(/^\d+$/.test(A)&&/^\d+$/.test(B))return{s:sh,r0:Math.min(+A,+B)-1,c0:0,r1:Math.max(+A,+B)-1,c1:MAXC-1};
 if(/^[A-Za-z]+$/.test(A)&&/^[A-Za-z]+$/.test(B))return{s:sh,r0:0,c0:Math.min(colNum(A),colNum(B)),r1:MAXR-1,c1:Math.max(colNum(A),colNum(B))};
 const a=parseA1(A),b=parseA1(B);if(!a||!b)return null;return{s:sh,r0:Math.min(a.r,b.r),c0:Math.min(a.c,b.c),r1:Math.max(a.r,b.r),c1:Math.max(a.c,b.c)}}
/* the cells of a range that hold something (whole columns are not walked cell by cell) */
/* inside LET and LAMBDA, where a range may be walked again and again, nor is any other that is mostly empty */
const sparse=(g,c)=>{const n=(g.r1-g.r0+1)*(g.c1-g.c0+1);return n>200000||!!c.env&&n>g.s.cells.size*4};
 function rangeCells(rg,ctx,fn){const s=rg.s;
 if(!sparse(rg,ctx)){for(let r=rg.r0;r<=rg.r1;r++)for(let c=rg.c0;c<=rg.c1;c++)fn(ctx.value(s,r,c),r,c);return}
 const ks=[...s.cells.keys()].map(k=>[Math.floor(k/MAXC),k%MAXC]).filter(([r,c])=>r>=rg.r0&&r<=rg.r1&&c>=rg.c0&&c<=rg.c1).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);for(const[r,c]of ks)fn(ctx.value(s,r,c),r,c)}
 function rangeMatrix(rg,ctx){if(!ctx.mm)return rangeMatrix0(rg,ctx);const k=rg.s.id+':'+rg.r0+':'+rg.c0+':'+rg.r1+':'+rg.c1;let m=ctx.mm.get(k);if(!m)ctx.mm.set(k,m=rangeMatrix0(rg,ctx));work(ctx,m.length*(m[0]||[]).length);return m}
 function rangeMatrix0(rg,ctx){const s=rg.s;let r1=rg.r1,c1=rg.c1;if(r1-rg.r0>5000||c1-rg.c0>500){let mr=rg.r0,mc=rg.c0;for(const k of s.cells.keys()){const r=Math.floor(k/MAXC),c=k%MAXC;if(r>=rg.r0&&r<=rg.r1&&c>=rg.c0&&c<=rg.c1){mr=Math.max(mr,r);mc=Math.max(mc,c)}}r1=Math.min(r1,mr);c1=Math.min(c1,mc)}if((r1-rg.r0+1)*(c1-rg.c0+1)>2e7)throw E.num;
 const m=[];for(let r=rg.r0;r<=r1;r++){const row=[];for(let c=rg.c0;c<=c1;c++)row.push(ctx.value(s,r,c));m.push(row)}return m}
/* ---- coercion ---- */
 function num(v){if(isE(v))throw v;if(v==null||v==='')return 0;if(typeof v=='number')return v;if(typeof v=='boolean')return v?1:0;if(v.lam)throw E.calc;const s=String(v).trim();if(s==='')return 0;const d=parseWhen(s);if(d!=null)return d;const x=+s.replace(/,/g,'').replace(/%$/,'');if(!isNaN(x))return /%$/.test(s)?x/100:x;throw E.val}
 function str(v){if(isE(v))throw v;if(v==null)return'';if(typeof v=='boolean')return v?'TRUE':'FALSE';if(typeof v=='number')return fmtGeneral(v);if(typeof v=='object'&&v.lam)throw E.calc;return String(v)}
 function bool(v){if(isE(v))throw v;if(typeof v=='boolean')return v;if(typeof v=='number')return v!=0;if(v==null||v==='')return false;if(v.lam)throw E.calc;const u=String(v).toUpperCase();if(u=='TRUE')return true;if(u=='FALSE')return false;throw E.val}
 function fmtGeneral(v){if(!isFinite(v))return'#NUM!';if(Number.isInteger(v)&&Math.abs(v)<1e15)return String(v);const a=Math.abs(v);if(a>=1e11||a<1e-9&&a>0)return v.toExponential(5).replace(/\.?0+e/,'E').replace('e','E');return String(+v.toPrecision(11))}
/* dates: serial numbers from 1899-12-30, as Excel (1900 date system) */
const EPOCH=Date.UTC(1899,11,30);
const toSerial=(y,m,d)=>(Date.UTC(y,m-1,d)-EPOCH)/864e5;
 function fromSerial(n){const d=new Date(EPOCH+Math.floor(n)*864e5);return{y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate(),wd:d.getUTCDay()}}
const MON=['january','february','march','april','may','june','july','august','september','october','november','december'];
 function parseDate(s){let m,y,mo,d;if(m=/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(s)){y=+m[1];mo=+m[2];d=+m[3]}else if(m=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s)){y=+m[3];mo=+m[1];d=+m[2]}
  else if(m=/^(\d{1,2})[- ]([A-Za-z]{3,9})[- ](\d{2}|\d{4})$/.exec(s)||/^([A-Za-z]{3,9}) (\d{1,2}), ?(\d{4})$/.exec(s)){const a=/^\d/.test(m[1]),n=(a?m[2]:m[1]).toLowerCase();mo=MON.findIndex(x=>x==n||x.slice(0,3)==n)+1;d=+(a?m[1]:m[2]);y=+m[3]}else return null;
  if(y<100)y+=y<30?2000:1900;/* 30 February is no date */return mo>=1&&mo<=12&&d>=1&&y>=1900&&d<=new Date(Date.UTC(y,mo,0)).getUTCDate()?toSerial(y,mo,d):null}
 function parseTime(s){const m=/^(\d{1,4})(?::(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?)?\s*(am|pm|a|p)?$/i.exec(s);if(!m||!m[2]&&!m[4])return null;let h=+m[1];const mi=+(m[2]||0),se=+(m[3]||0);if(mi>59||se>=60||m[4]&&h>12)return null;if(m[4])h=h%12+(/^p/i.test(m[4])?12:0);return(h*3600+mi*60+se)/86400}
/* a date, a time, or a date and a time */
 function parseWhen(s){if(!/\d/.test(s)||s.length>40)return null;const d=parseDate(s)??parseTime(s);if(d!=null)return d;for(let i=s.indexOf(' ');i>0;i=s.indexOf(' ',i+1)){const a=parseDate(s.slice(0,i)),b=a==null?null:parseTime(s.slice(i+1).trim());if(b!=null)return a+b}return null}
const day=x=>{x=Math.floor(x);if(!(x>=0&&x<=2958465))throw E.num;return x};   /* 0 to 9999-12-31, as Excel: outside it a date function would walk for ever */
/* ---- values of arguments ---- */
/* what walking a range costs, as rangeCells does it */
const steps=(g,c)=>{const n=(g.r1-g.r0+1)*(g.c1-g.c0+1);return!c.env?Math.min(n,g.s.cells.size):sparse(g,c)?g.s.cells.size*3:n};
 function flat(args,ctx,opt){/* numbers of the arguments (for SUM and the like): in ranges only numbers count, typed values are converted */
 const out=[];for(const a of args){const v=a();if(v&&v.rg){if(ctx.bud)work(ctx,steps(v.rg,ctx));rangeCells(v.rg,ctx,x=>{if(isE(x))throw x;if(typeof x=='number')out.push(x);else if(opt&&opt.a&&x!=null)out.push(typeof x=='boolean'?+x:0)})}else if(v&&v.arr){if(ctx.env)work(ctx,v.arr.length*(v.arr[0]||[]).length);v.arr.flat().forEach(x=>{if(isE(x))throw x;if(typeof x=='number')out.push(x);else if(opt&&opt.a&&x!=null)out.push(typeof x=='boolean'?+x:0)})}else if(v==null&&opt&&opt.skipBlank){}else out.push(num(v))}return out}
 function vals(a,ctx){/* every value of one argument, a range walked cell by cell, empty cells included */
 const v=a();if(v&&v.rg)return rangeMatrix(v.rg,ctx).flat();if(v&&v.arr){if(ctx.env)work(ctx,v.arr.length*(v.arr[0]||[]).length);return v.arr.flat()}return[v]}
 function matrix(a,ctx){const v=a();if(v&&v.rg)return rangeMatrix(v.rg,ctx);if(v&&v.arr){if(ctx.env)work(ctx,v.arr.length*(v.arr[0]||[]).length);return v.arr}return[[v]]}
 function scalar(v,ctx){if(v&&v.rg){const rg=v.rg;if(rg.r0==rg.r1&&rg.c0==rg.c1)return ctx.value(rg.s,rg.r0,rg.c0);if(!ctx.am)throw AGAIN;if(ctx.fl)multi(ctx.fl);throw E.val}
 if(v&&v.arr){if(wide(v)){if(ctx&&!ctx.am)throw AGAIN;if(ctx&&ctx.fl)multi(ctx.fl);throw E.val}return v.arr[0][0]??null}if(typeof v=='object'&&v&&v.lam)throw E.calc;return v}
/* @: the one value of a list in the formula's own row or column, which every formula took before 1.6.5 */
 function own(v,ctx){if(v&&v.arr)return v.arr[0][0]??null;if(!v||!v.rg)return v;const rg=v.rg;if(rg.r0==rg.r1&&rg.c0==rg.c1)return v;
  if(rg.c0==rg.c1&&ctx.r>=rg.r0&&ctx.r<=rg.r1)return ctx.value(rg.s,ctx.r,rg.c0);if(rg.r0==rg.r1&&ctx.c>=rg.c0&&ctx.c<=rg.c1)return ctx.value(rg.s,rg.r0,ctx.c);throw E.val}
/* one value taken where Excel would work with all of them: in an array formula, or inside SUMPRODUCT, AGGREGATE and LOOKUP (see kept values below) */
const multi=fl=>{if(fl.ar||fl.in)fl.imp=1};
/* * and ? in a text, ~ before one that is meant as itself: matched piece by piece from the left, so a text with many
   stars cannot take for ever (a regular expression can) */
const fold=s=>{const l=s.toLowerCase();return l.length==s.length?l:[...s].map(c=>{const d=c.toLowerCase();return d.length==c.length?d:c}).join('')};
 function segs(p){const o=[[]];for(let i=0;i<p.length;i++){const ch=p[i];if(ch=='~'&&/[~*?]/.test(p[i+1]||''))o.at(-1).push(p[++i]);else if(ch=='*')o.push([]);else o.at(-1).push(ch=='?'?null:ch)}return o}
const segAt=(s,g,i)=>{if(i+g.length>s.length)return false;for(let k=0;k<g.length;k++)if(g[k]!==null&&g[k]!==s[i+k])return false;return true};
const segFind=(s,g,i)=>{for(;i+g.length<=s.length;i++)if(segAt(s,g,i))return i;return-1};
const isGlob=s=>typeof s=='string'&&/[*?~]/.test(s);
 function glob(p){if(p.length>255)throw E.val;const o=segs(fold(p)),z=o.at(-1),raw=t=>{/* t: a text already folded */if(typeof t!='string')return false;if(!segAt(t,o[0],0))return false;let i=o[0].length;if(o.length==1)return t.length==i;for(let k=1;k<o.length-1;k++){const j=segFind(t,o[k],i);if(j<0)return false;i=j+o[k].length}return t.length-z.length>=i&&segAt(t,z,t.length-z.length)};const f=t=>typeof t=='string'&&raw(fold(t));f.raw=raw;return f}
/* criteria as in COUNTIF: ">=10", "<>x", "a*", 5 */
/* a number as a condition's text has it: 5, 1,000, $5, 10%, a date, a time or both (">=1/31/2024"); null: a text */
 function critNum(s){if(s.trim()==='')return null;if(!isNaN(+s))return+s;const t=s.trim(),m=/^([+-]?)\$?(\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+\.?\d*|\.\d+)(%?)$/.exec(t);if(m)return(m[1]=='-'?-1:1)*m[2].replace(/,/g,'')/(m[3]?100:1);return/\d[-\/ :,]/.test(t)?parseWhen(t):null}
 function crit(c){if(typeof c=='number'||typeof c=='boolean')return v=>v===c||(typeof v=='string'&&v.toUpperCase()==String(c).toUpperCase()&&typeof c!='boolean');
 const s=String(c??'');const m=/^(<=|>=|<>|=|<|>)?([^]*)$/.exec(s);const op=m[1]||'=',rhs=m[2];const n=critNum(rhs);
 const wild=isGlob(rhs)?glob(rhs):null,RHS=rhs.toUpperCase();
 if(wild&&op=='=')return wild;
 return v=>{if(n!=null&&typeof v=='number'){return{'=':v==n,'<>':v!=n,'<':v<n,'>':v>n,'<=':v<=n,'>=':v>=n}[op]}
  if(n!=null&&op!='='&&op!='<>')return false;const a=v==null?'':String(v);
  if(op=='='){if(rhs==='')return v==null||v==='';return wild?wild(v):a.toUpperCase()==RHS}
  if(op=='<>'){if(rhs==='')return!(v==null||v==='');return wild?!wild(v):a.toUpperCase()!=RHS}
  if(typeof v!='string')return false;const cmp=a.toUpperCase().localeCompare(rhs.toUpperCase());return{'<':cmp<0,'>':cmp>0,'<=':cmp<=0,'>=':cmp>=0}[op]}}
 function cmpVals(a,b){/* Excel order: numbers < text < booleans; text without case */
 const rank=v=>typeof v=='number'?0:typeof v=='string'?1:typeof v=='boolean'?2:v==null?-1:3;const ra=rank(a),rb=rank(b);
 if(a==null&&b==null)return 0;if(a==null)return typeof b=='string'?cmpVals('',b):cmpVals(0,b);if(b==null)return typeof a=='string'?cmpVals(a,''):cmpVals(a,0);
 if(ra!=rb)return ra-rb;if(ra==0)return a-b;if(ra==1){const x=a.toUpperCase(),y=b.toUpperCase();return x<y?-1:x>y?1:0}return(a?1:0)-(b?1:0)}
/* ---- functions: each gets thunks (so IF and IFERROR evaluate only what they need) ---- */
const F={};const D={};   /* D: the one-line description shown while typing */
const def=(names,desc,f)=>names.split(',').forEach(n=>{F[n]=f;D[n]=desc.replace(/^[A-Z][A-Z0-9.]*(?=\()/,n)});   /* (each of a function's names has its help under that name) */
const n1=(f)=>(a,ctx)=>{const v=scalar(a[0](),ctx);return f(num(v),a,ctx)};
const nOpt=(a,i,d,ctx)=>a[i]&&a[i].blank!==true?num(scalar(a[i](),ctx)):d;

const chk=x=>{if(typeof x=='number'&&!isFinite(x))throw E.num;return x};
/* maths */
def('SUM','SUM(number1, …): adds the numbers',(a,c)=>flat(a,c).reduce((s,x)=>s+x,0));
def('PRODUCT','PRODUCT(number1, …): multiplies the numbers',(a,c)=>{const n=flat(a,c);return n.length?n.reduce((s,x)=>s*x,1):0});
def('SUMPRODUCT','SUMPRODUCT(array1, array2, …): the sum of the products of matching cells, such as SUMPRODUCT((A2:A9="east")*B2:B9)',(a,c)=>{const gs=a.map(x=>grid(x(),c)),{R,C}=gs[0];if(gs.some(g=>g.R!=R||g.C!=C))throw E.val;let s=0;const rows=Math.max(...gs.map(g=>g.m.length));for(let i=0;i<rows;i++){const w=Math.max(...gs.map(g=>(g.m[i]||[]).length));for(let j=0;j<w;j++){let p=1;for(const g of gs){const v=(g.m[i]||[])[j];if(isE(v))throw v;p*=typeof v=='number'?v:0}s+=p}}return s});
def('SUMSQ','SUMSQ(number1, …): the sum of the squares',(a,c)=>flat(a,c).reduce((s,x)=>s+x*x,0));
/* whole but for the last digits is whole: 262260.71*100 is 26226071.000000004. The larger the number, the more its last digits are off */
const slack=y=>1e-9+4e-16*y,rnd=(x,d,m)=>{d=Math.max(-308,Math.trunc(d));const f=Math.pow(10,Math.abs(d)),y=d<0?Math.abs(x)/f:Math.abs(x)*f;if(!(y<2**52))return x;const e=slack(y),r=m=='up'?Math.ceil(y-e):m=='down'?Math.floor(y+e):Math.floor(y+.5+e);return Math.sign(x)*(d<0?r*f:r/f)||0};
def('ROUND','ROUND(number, digits): rounds to that many digits',(a,c)=>rnd(num(scalar(a[0](),c)),nOpt(a,1,0,c)));
def('ROUNDUP','ROUNDUP(number, digits): rounds away from zero',(a,c)=>rnd(num(scalar(a[0](),c)),nOpt(a,1,0,c),'up'));
def('ROUNDDOWN','ROUNDDOWN(number, digits): rounds towards zero',(a,c)=>rnd(num(scalar(a[0](),c)),nOpt(a,1,0,c),'down'));
def('MROUND','MROUND(number, multiple): rounds to the nearest multiple',(a,c)=>{const x=num(scalar(a[0](),c)),m=num(scalar(a[1](),c));if(m==0)return 0;if(x*m<0)throw E.num;return Math.round(x/m)*m});
def('INT','INT(number): rounds down to a whole number',n1(x=>Math.floor(x)));
def('TRUNC','TRUNC(number, digits): cuts off the decimals',(a,c)=>rnd(num(scalar(a[0](),c)),nOpt(a,1,0,c),'down'));
def('MOD','MOD(number, divisor): the remainder',(a,c)=>{const x=num(scalar(a[0](),c)),d=num(scalar(a[1](),c));if(d==0)throw E.div;return x-d*Math.floor(x/d)});
def('QUOTIENT','QUOTIENT(numerator, denominator): the whole part of a division',(a,c)=>{const d=num(scalar(a[1](),c));if(d==0)throw E.div;return Math.trunc(num(scalar(a[0](),c))/d)});
def('ABS','ABS(number): without its sign',n1(Math.abs));
def('SIGN','SIGN(number): 1, 0 or -1',n1(Math.sign));
def('SQRT','SQRT(number): the square root',n1(x=>{if(x<0)throw E.num;return Math.sqrt(x)}));
def('POWER','POWER(number, power): the number multiplied by itself that many times (as 2^3)',(a,c)=>chk(Math.pow(num(scalar(a[0](),c)),num(scalar(a[1](),c)))));
def('EXP','EXP(number): e to that power',n1(x=>chk(Math.exp(x))));
def('LN','LN(number): the natural logarithm',n1(x=>{if(x<=0)throw E.num;return Math.log(x)}));
def('LOG','LOG(number, base): the logarithm (base 10 if not given)',(a,c)=>{const x=num(scalar(a[0](),c)),b=nOpt(a,1,10,c);if(x<=0||b<=0||b==1)throw E.num;return Math.log(x)/Math.log(b)});
def('LOG10','LOG10(number): the logarithm with base 10',n1(x=>{if(x<=0)throw E.num;return Math.log10(x)}));
def('PI','PI(): 3.14159…',()=>Math.PI);
def('SIN','SIN(angle in radians): the sine; for degrees, SIN(RADIANS(30))',n1(Math.sin));def('COS','COS(angle in radians): the cosine; for degrees, COS(RADIANS(60))',n1(Math.cos));def('TAN','TAN(angle in radians): the tangent; for degrees, TAN(RADIANS(45))',n1(Math.tan));
def('ASIN','ASIN(number): the angle with that sine, in radians',n1(x=>{if(x<-1||x>1)throw E.num;return Math.asin(x)}));def('ACOS','ACOS(number): the angle with that cosine, in radians',n1(x=>{if(x<-1||x>1)throw E.num;return Math.acos(x)}));def('ATAN','ATAN(number): the angle with that tangent, in radians',n1(Math.atan));
def('ATAN2','ATAN2(x, y): the angle of the line from 0 to that point, in radians',(a,c)=>{const x=num(scalar(a[0](),c)),y=num(scalar(a[1](),c));if(!x&&!y)throw E.div;return Math.atan2(y,x)});
def('RADIANS','RADIANS(degrees): an angle in degrees turned into radians',n1(x=>x*Math.PI/180));def('DEGREES','DEGREES(radians): an angle in radians turned into degrees',n1(x=>x*180/Math.PI));
def('RAND','RAND(): a random number from 0 to 1 (new at each change)',()=>Math.random());
def('RANDBETWEEN','RANDBETWEEN(bottom, top): a random whole number',(a,c)=>{const lo=Math.ceil(num(scalar(a[0](),c))),hi=Math.floor(num(scalar(a[1](),c)));if(lo>hi)throw E.num;return lo+Math.floor(Math.random()*(hi-lo+1))});
def('FACT','FACT(number): 1 × 2 × … × number',n1(x=>{if(x<0||x>=171)throw E.num;let f=1;for(let i=2;i<=Math.floor(x);i++)f*=i;return chk(f)}));
def('GCD','GCD(number1, …): the greatest common divisor',(a,c)=>flat(a,c).map(Math.trunc).reduce((x,y)=>{x=Math.abs(x);y=Math.abs(y);while(y){[x,y]=[y,x%y]}return x}));
def('LCM','LCM(number1, …): the least common multiple',(a,c)=>flat(a,c).map(Math.trunc).reduce((x,y)=>{let g=x,h=y;while(h){[g,h]=[h,g%h]}return g?Math.abs(x*y)/g:0}));
def('EVEN','EVEN(number): rounds up to an even number',n1(x=>{const y=Math.ceil(Math.abs(x)/2)*2;return Math.sign(x)*y||0}));
def('ODD','ODD(number): rounds up to an odd number',n1(x=>{let y=Math.ceil(Math.abs(x));if(y%2==0)y++;return x<0?-y:y}));
/* statistics */
/* a list put in order for each step of a LAMBDA costs more than reading it */
const again=(n,c)=>{if(c.env)work(c,n.length*10);return n};
def('AVERAGE','AVERAGE(number1, …): the mean',(a,c)=>{const n=flat(a,c);if(!n.length)throw E.div;return n.reduce((s,x)=>s+x,0)/n.length});
def('AVERAGEA','AVERAGEA(value1, …): the mean, text counted as 0',(a,c)=>{const n=flat(a,c,{a:1});if(!n.length)throw E.div;return n.reduce((s,x)=>s+x,0)/n.length});
def('MEDIAN','MEDIAN(number1, …): the middle value',(a,c)=>{const n=again(flat(a,c),c).sort((x,y)=>x-y);if(!n.length)throw E.num;const h=n.length>>1;return n.length%2?n[h]:(n[h-1]+n[h])/2});
const least=n=>n.reduce((a,b)=>b<a?b:a),most=n=>n.reduce((a,b)=>b>a?b:a);
def('MIN','MIN(number1, …): the smallest',(a,c)=>{const n=flat(a,c);return n.length?least(n):0});
def('MAX','MAX(number1, …): the largest',(a,c)=>{const n=flat(a,c);return n.length?most(n):0});
def('MINA','MINA(value1, …): the smallest; text and FALSE count as 0, TRUE as 1',(a,c)=>{const n=flat(a,c,{a:1});return n.length?least(n):0});def('MAXA','MAXA(value1, …): the largest; text and FALSE count as 0, TRUE as 1',(a,c)=>{const n=flat(a,c,{a:1});return n.length?most(n):0});
const variance=(n,s)=>{if(n.length<(s?2:1))throw E.div;const m=n.reduce((x,y)=>x+y,0)/n.length;return n.reduce((x,y)=>x+(y-m)*(y-m),0)/(n.length-(s?1:0))};
def('VAR,VAR.S','VAR(number1, …): the variance of a sample',(a,c)=>variance(flat(a,c),1));def('VARP,VAR.P','VARP(number1, …): the variance of a population',(a,c)=>variance(flat(a,c),0));
def('STDEV,STDEV.S','STDEV(number1, …): the standard deviation of a sample',(a,c)=>Math.sqrt(variance(flat(a,c),1)));def('STDEVP,STDEV.P','STDEVP(number1, …): the standard deviation of a population',(a,c)=>Math.sqrt(variance(flat(a,c),0)));
/* the numbers of a range from the smallest, sorted once inside one array formula */
const sorted=(a,c)=>{if(!c.mm)return flat([a],c).sort((x,y)=>x-y);const v=a(),g=v&&v.rg,k=g?'s'+g.s.id+':'+g.r0+':'+g.c0+':'+g.r1+':'+g.c1:v;let n=k&&c.mm.get(k);if(!n){n=flat([()=>v],c).sort((x,y)=>x-y);work(c,n.length*20);if(k&&typeof k!='number')c.mm.set(k,n)}return n};
def('LARGE','LARGE(range, k): the k-th largest',(a,c)=>{const n=sorted(a[0],c),k=Math.ceil(num(scalar(a[1](),c)));if(k<1||k>n.length)throw E.num;return n[n.length-k]});
def('SMALL','SMALL(range, k): the k-th smallest',(a,c)=>{const n=sorted(a[0],c),k=Math.ceil(num(scalar(a[1](),c)));if(k<1||k>n.length)throw E.num;return n[k-1]});
def('RANK,RANK.EQ','RANK(number, range, order): its place in the list (largest first unless order is 1)',(a,c)=>{const x=num(scalar(a[0](),c)),n=flat([a[1]],c),asc=nOpt(a,2,0,c);if(!n.includes(x))throw E.na;return 1+n.filter(y=>asc?y<x:y>x).length});
def('RANK.AVG','RANK.AVG(number, range, order): its place in the list; equal numbers share the average of their places',(a,c)=>{const x=num(scalar(a[0](),c)),n=flat([a[1]],c),asc=nOpt(a,2,0,c),k=n.filter(y=>y==x).length;if(!k)throw E.na;return 1+n.filter(y=>asc?y<x:y>x).length+(k-1)/2});
def('PERCENTILE,PERCENTILE.INC','PERCENTILE(range, k): the value at that fraction (0-1)',(a,c)=>{const n=again(flat([a[0]],c),c).sort((x,y)=>x-y),k=num(scalar(a[1](),c));if(!n.length||k<0||k>1)throw E.num;const p=k*(n.length-1),i=Math.floor(p);return i+1<n.length?n[i]+(p-i)*(n[i+1]-n[i]):n[i]});
def('QUARTILE,QUARTILE.INC','QUARTILE(range, quart): the smallest (0), the value a quarter of the way up (1), the middle (2), three quarters (3) or the largest (4)',(a,c)=>{const q=Math.trunc(num(scalar(a[1](),c)));if(q<0||q>4)throw E.num;return F.PERCENTILE([a[0],()=>q/4],c)});
def('COUNT','COUNT(value1, …): how many numbers',(a,c)=>{let n=0;for(const x of a){const v=x();if(v&&(v.rg||v.arr))vals(()=>v,c).forEach(y=>{if(typeof y=='number')n++});else if(typeof v=='number'||(typeof v=='string'&&v.trim()!==''&&!isNaN(+v))||typeof v=='boolean')n++}return n});
def('COUNTA','COUNTA(value1, …): how many are not empty (a formula that gives an empty text counts)',(a,c)=>{let n=0;for(const x of a){const v=x();if(v&&(v.rg||v.arr))vals(()=>v,c).forEach(y=>{if(y!=null)n++});else if(v!=null)n++}return n});
def('COUNTBLANK','COUNTBLANK(range): how many are empty',(a,c)=>vals(a[0],c).filter(y=>y==null||y==='').length);
const listOf=(rg,c)=>{const m=rangeMatrix(rg,c);return c.mm?m.list||(m.list=m.flat()):m.flat()};
const pairs=(a,c,start)=>{const out=[];for(let i=start;i+1<a.length;i+=2){const rg=a[i]();if(!rg||!rg.rg)throw E.val;const l=listOf(rg.rg,c),f=crit(scalar(a[i+1](),c));/* many texts with * or ? looked for in one list: its texts are folded once */if(c.mm&&f.raw){const m=rangeMatrix(rg.rg,c);out.push([m.fold||(m.fold=l.map(v=>typeof v=='string'?fold(v):v)),f.raw])}else out.push([l,f])}return out};
const condIdx=(ps)=>{const n=ps[0][0].length;if(ps.some(p=>p[0].length!=n))throw E.val;const out=[];for(let i=0;i<n;i++)if(ps.every(([v,f])=>!isE(v[i])&&f(v[i])))out.push(i);return out};
/* COUNTIF(range, each of a list), as in SUMPRODUCT(1/COUNTIF(A2:A9,A2:A9)): the range is counted once, by value */
 function countOf(a,c){const v=a[0]();if(!c.mm||!v||!v.rg)return null;const x=scalar(a[1](),c);if(typeof x!='number'&&(typeof x!='string'||x===''||/^[<>=]/.test(x)||isGlob(x)))return null;const g=v.rg,k='n'+g.s.id+':'+g.r0+':'+g.c0+':'+g.r1+':'+g.c1;let m=c.mm.get(k);
  if(!m){m=new Map();rangeCells(g,c,y=>{if(y==null||isE(y))return;const q=typeof y=='number'?y:String(y).toUpperCase();m.set(q,(m.get(q)||0)+1)});c.mm.set(k,m);work(c,1e5)}const n=typeof x=='number'?x:critNum(x);return(n!=null&&m.get(n)||0)+(m.get(String(x).toUpperCase())||0)}
def('COUNTIF','COUNTIF(range, criteria): how many match, such as ">10" or "a*"',(a,c)=>countOf(a,c)??condIdx(pairs(a,c,0)).length);
def('COUNTIFS','COUNTIFS(range1, criteria1, …): how many rows meet every condition, such as COUNTIFS(A2:A50,"Ann",B2:B50,">10")',(a,c)=>condIdx(pairs(a,c,0)).length);
const sumOver=(vs,idx)=>idx.reduce((s,i)=>s+(typeof vs[i]=='number'?vs[i]:0),0);
def('SUMIF','SUMIF(range, criteria, sum_range): adds up what meets the condition, such as SUMIF(A2:A50,"Rent",B2:B50)',(a,c)=>{const ps=pairs(a.slice(0,2),c,0);const sr=a[2]?listOf(a[2]().rg,c):ps[0][0];return sumOver(sr,condIdx(ps))});
def('SUMIFS','SUMIFS(sum_range, range1, criteria1, …): adds up the rows that meet every condition; what is added comes first',(a,c)=>{const sr=listOf(a[0]().rg,c);return sumOver(sr,condIdx(pairs(a,c,1)))});
def('AVERAGEIF','AVERAGEIF(range, criteria, average_range): the mean of what meets the condition',(a,c)=>{const ps=pairs(a.slice(0,2),c,0);const sr=a[2]?listOf(a[2]().rg,c):ps[0][0];const idx=condIdx(ps).filter(i=>typeof sr[i]=='number');if(!idx.length)throw E.div;return sumOver(sr,idx)/idx.length});
def('AVERAGEIFS','AVERAGEIFS(average_range, range1, criteria1, …): the mean of the rows that meet every condition; what is averaged comes first',(a,c)=>{const sr=listOf(a[0]().rg,c);const idx=condIdx(pairs(a,c,1)).filter(i=>typeof sr[i]=='number');if(!idx.length)throw E.div;return sumOver(sr,idx)/idx.length});
def('MAXIFS','MAXIFS(max_range, range1, criteria1, …): the largest of the rows that meet every condition',(a,c)=>{const sr=listOf(a[0]().rg,c);const v=condIdx(pairs(a,c,1)).map(i=>sr[i]).filter(x=>typeof x=='number');return v.length?most(v):0});
def('MINIFS','MINIFS(min_range, range1, criteria1, …): the smallest of the rows that meet every condition',(a,c)=>{const sr=listOf(a[0]().rg,c);const v=condIdx(pairs(a,c,1)).map(i=>sr[i]).filter(x=>typeof x=='number');return v.length?least(v):0});
/* logic */
def('IF','IF(test, value if true, value if false): one value when the test is true, another when it is not, such as IF(B2>100,"over","ok")',(a,c)=>{const t=bool(scalar(a[0](),c));return t?(a[1]?a[1]():true):(a[2]?a[2]():false)});
def('IFS','IFS(test1, value1, test2, value2, …): the value of the first true test',(a,c)=>{for(let i=0;i+1<a.length;i+=2)if(bool(scalar(a[i](),c)))return a[i+1]();throw E.na});
def('IFERROR','IFERROR(value, value if error): the value, or something else where it is an error, such as IFERROR(A2/B2,"")',(a,c)=>{try{const v=scalar(a[0](),c);if(isE(v))return a[1]();return v}catch(e){if(isE(e))return a[1]();throw e}});
def('IFNA','IFNA(value, value if #N/A): the value, or something else where nothing was found (#N/A)',(a,c)=>{try{const v=scalar(a[0](),c);if(isE(v)&&v.e=='#N/A')return a[1]();return v}catch(e){if(isE(e)&&e.e=='#N/A')return a[1]();throw e}});
def('AND','AND(test1, …): TRUE if all are true',(a,c)=>a.every(x=>{const v=x();return v&&(v.rg||v.arr)?vals(()=>v,c).filter(y=>typeof y=='boolean'||typeof y=='number').every(y=>bool(y)):bool(v)}));
def('OR','OR(test1, …): TRUE if any is true',(a,c)=>a.some(x=>{const v=x();return v&&(v.rg||v.arr)?vals(()=>v,c).filter(y=>typeof y=='boolean'||typeof y=='number').some(y=>bool(y)):bool(v)}));
def('XOR','XOR(test1, …): TRUE if an odd number are true',(a,c)=>a.reduce((s,x)=>{const v=x();return v&&(v.rg||v.arr)?vals(()=>v,c).reduce((t,y)=>{if(isE(y))throw y;return typeof y=='boolean'||typeof y=='number'?t^bool(y):t},s):s^bool(v)},0)==1);
def('NOT','NOT(test): TRUE for FALSE, FALSE for TRUE',(a,c)=>!bool(scalar(a[0](),c)));
def('TRUE','TRUE(): the value TRUE',()=>true);def('FALSE','FALSE(): the value FALSE',()=>false);
def('SWITCH','SWITCH(value, match1, result1, …, default): looks for the value among the matches and gives the result beside it',(a,c)=>{const v=scalar(a[0](),c);let i=1;for(;i+1<a.length;i+=2)if(cmpVals(v,scalar(a[i](),c))==0&&typeof v==typeof scalar(a[i](),c))return a[i+1]();if(i<a.length)return a[i]();throw E.na});
def('CHOOSE','CHOOSE(index, value1, value2, …): the value at that place: 1 the first, 2 the second',(a,c)=>{const i=Math.trunc(num(scalar(a[0](),c)));if(i<1||i>=a.length)throw E.val;return a[i]()});
const peek=(a,c)=>{try{return scalar(a[0](),c)}catch(e){if(isE(e))return e;throw e}};
def('ISNONTEXT','ISNONTEXT(value): TRUE for anything but text, an empty cell included',(a,c)=>typeof peek(a,c)!='string');
def('ISBLANK','ISBLANK(value): TRUE if the cell is empty',(a,c)=>peek(a,c)==null);
def('ISNUMBER','ISNUMBER(value): TRUE if it is a number (a date is one)',(a,c)=>typeof peek(a,c)=='number');def('ISTEXT','ISTEXT(value): TRUE if it is text',(a,c)=>typeof peek(a,c)=='string');
def('ISLOGICAL','ISLOGICAL(value): TRUE if it is TRUE or FALSE',(a,c)=>typeof peek(a,c)=='boolean');
def('ISERROR','ISERROR(value): TRUE if it is an error of any kind',(a,c)=>isE(peek(a,c)));def('ISERR','ISERR(value): an error other than #N/A',(a,c)=>{const v=peek(a,c);return isE(v)&&v.e!='#N/A'});
def('ISNA','ISNA(value): TRUE if it is #N/A (nothing found)',(a,c)=>{const v=peek(a,c);return isE(v)&&v.e=='#N/A'});
def('ISEVEN','ISEVEN(number): TRUE if it is even',n1(x=>Math.trunc(x)%2==0));def('ISODD','ISODD(number): TRUE if it is odd',n1(x=>Math.abs(Math.trunc(x))%2==1));
def('NA','NA(): #N/A',()=>{throw E.na});
/* lookup */
const lookIdx=(x,list,mode)=>{/* mode 0: exact (wildcards in text), 1: largest <= x (sorted), -1: smallest >= x (sorted descending) */
 if(mode==0){const f=isGlob(x)?glob(x):null;for(let i=0;i<list.length;i++){const v=list[i];if(f?f(v):(v!=null&&cmpVals(v,x)==0&&(typeof v==typeof x||typeof v!='boolean'&&typeof x!='boolean'&&(typeof v=='number')==(typeof x=='number'))))return i}return -1}
 /* numbers are looked for among numbers and text among text, as Excel does: empty cells, errors and the other kind are passed over */
 if(x==null)x=0;const t=typeof x;if(mode==1){let lo=0,hi=list.length-1,ans=-1;while(lo<=hi){const m=(lo+hi)>>1;let q=m;while(q<=hi&&typeof list[q]!=t)q++;if(q>hi){hi=m-1;continue}if(cmpVals(list[q],x)<=0){ans=q;lo=q+1}else hi=m-1}return ans}
 let ans=-1;for(let i=0;i<list.length;i++){if(typeof list[i]!=t)continue;if(cmpVals(list[i],x)>=0)ans=i;else break}return ans};
/* XLOOKUP's and XMATCH's search: mm 0 exact, -1 or the next smaller, 1 or the next larger, 2 with * and ?; sm -1 from the end
   (2 and -2, Excel's faster search of a sorted list, find the same in one) */
 function xfind(l,x,mm,sm){if(![0,-1,1,2].includes(mm)||![1,-1,2,-2].includes(sm))throw E.val;const f=mm==2?glob(str(x)):null,n=l.length;let best=-1;
 for(let k=0;k<n;k++){const i=sm<0?n-1-k:k,v=l[i];if(v==null||typeof v!=typeof x)continue;if(f){if(f(v))return i;continue}const d=cmpVals(v,x);if(d==0)return i;if((mm==-1&&d<0||mm==1&&d>0)&&(best<0||cmpVals(v,l[best])*mm<0))best=i}return best}
def('VLOOKUP','VLOOKUP(value, table, column, exact): looks down the first column, gives the value in that column (FALSE: exact match)',(a,c)=>{const x=scalar(a[0](),c),m=matrix(a[1],c),k=Math.trunc(num(scalar(a[2](),c))),appr=a[3]?bool(scalar(a[3](),c)):true;if(k<1)throw E.val;if(m[0]&&k>m[0].length)throw E.ref;const i=lookIdx(x,m.map(r=>r[0]),appr?1:0);if(i<0)throw E.na;return m[i][k-1]??null});
def('HLOOKUP','HLOOKUP(value, table, row, exact): looks along the first row',(a,c)=>{const x=scalar(a[0](),c),m=matrix(a[1],c),k=Math.trunc(num(scalar(a[2](),c))),appr=a[3]?bool(scalar(a[3](),c)):true;if(k<1)throw E.val;if(k>m.length)throw E.ref;const i=lookIdx(x,m[0],appr?1:0);if(i<0)throw E.na;return m[k-1][i]??null});
def('MATCH','MATCH(value, range, type): its position (type 0: exact)',(a,c)=>{const x=scalar(a[0](),c),l=vals(a[1],c),t=a[2]?num(scalar(a[2](),c)):1;const i=lookIdx(x,l,t>0?1:t<0?-1:0);if(i<0)throw E.na;return i+1});
def('XLOOKUP','XLOOKUP(value, lookup_range, return_range, if_not_found, match_mode, search_mode): finds the value in one range and gives what stands beside it in the other (exact unless match_mode says otherwise)',(a,c)=>{const x=scalar(a[0](),c),l=vals(a[1],c),rv=matrix(a[2],c),hit=xfind(l,x,nOpt(a,4,0,c),nOpt(a,5,1,c));
 if(hit<0){if(a[3]&&!a[3].blank)return a[3]();throw E.na}
 const vert=rv.length==l.length;return vert?(rv[hit].length==1?rv[hit][0]:{arr:[rv[hit]]}):(rv.length==1?rv[0][hit]:{arr:rv.map(r=>[r[hit]])})});
def('XMATCH','XMATCH(value, range, match_mode, search_mode): its position (exact unless match_mode is -1 next smaller, 1 next larger, 2 with * and ?)',(a,c)=>{const x=scalar(a[0](),c),g=grid(a[1](),c);if(g.R>1&&g.C>1)throw E.val;const i=xfind(g.m.flat(),x,nOpt(a,2,0,c),nOpt(a,3,1,c));if(i<0)throw E.na;return i+1});
def('LOOKUP','LOOKUP(value, lookup_range, result_range): finds the largest value not above it in a sorted list, gives the one beside it',(a,c)=>{const x=scalar(a[0](),c),g=grid(a[1](),c);if(isE(x))throw x;const across=g.C>g.R,l=across?g.m[0]:g.m.map(r=>r[0]);let rs;if(a[2]){const h=grid(a[2](),c);if(g.R>1&&g.C>1||h.R>1&&h.C>1)throw E.na;rs=h.m.flat()}else rs=across?g.m[g.R-1]||[]:g.m.map(r=>r[g.C-1]);const i=lookIdx(x,l,1);if(i<0)throw E.na;return rs[i]??null});
def('INDEX','INDEX(range, row, column): the value at that place',(a,c)=>{const v=a[0]();const r=Math.trunc(nOpt(a,1,0,c)),k=Math.trunc(nOpt(a,2,0,c));
 if(v&&v.rg){const g=v.rg,h=g.r1-g.r0+1,w=g.c1-g.c0+1;let rr=r,kk=k;if(h==1&&!a[2]){kk=r;rr=1}if(rr<0||kk<0||rr>h||kk>w)throw E.ref;
  if(rr==0&&kk==0)return v;if(rr==0)return{rg:{s:g.s,r0:g.r0,r1:g.r1,c0:g.c0+kk-1,c1:g.c0+kk-1}};if(kk==0)return{rg:{s:g.s,r0:g.r0+rr-1,r1:g.r0+rr-1,c0:g.c0,c1:g.c1}};return{rg:{s:g.s,r0:g.r0+rr-1,r1:g.r0+rr-1,c0:g.c0+kk-1,c1:g.c0+kk-1}}}
 const m=v&&v.arr||matrix(()=>v,c);const rr=m.length==1&&!a[2]?1:r,kk=m.length==1&&!a[2]?r:k;if(rr<0||kk<0)throw E.val;if(rr>m.length||kk>(m[0]||[]).length)throw E.ref;if(!rr&&!kk)return v;if(!rr)return{arr:m.map(w=>[w[kk-1]])};if(!kk)return{arr:[m[rr-1]]};return m[rr-1][kk-1]});
def('OFFSET','OFFSET(reference, rows, columns, height, width): a range moved by that much',(a,c)=>{const v=a[0]();if(!v||!v.rg)throw E.val;const g=v.rg,dr=Math.trunc(num(scalar(a[1](),c))),dc=Math.trunc(num(scalar(a[2](),c)));const h=a[3]?Math.trunc(num(scalar(a[3](),c))):g.r1-g.r0+1,w=a[4]?Math.trunc(num(scalar(a[4](),c))):g.c1-g.c0+1;const r0=g.r0+dr,c0=g.c0+dc;if(r0<0||c0<0||h<1||w<1||r0+h>MAXR||c0+w>MAXC)throw E.ref;return{rg:{s:g.s,r0,c0,r1:r0+h-1,c1:c0+w-1}}});
def('INDIRECT','INDIRECT(text): the cell or range named by the text',(a,c)=>{const s=ownBook(str(scalar(a[0](),c)),c.book);try{const n=parse(s);if(n.t!='ref'&&n.t!='rng')throw E.ref;const g=rangeOf(n,c);if(!g)throw E.ref;return{rg:g}}catch(e){throw isE(e)?E.ref:e}});
def('ROW','ROW(reference): its row number',(a,c)=>{if(!a.length)return c.r+1;const v=a[0]();if(!v||!v.rg)throw E.val;if(v.rg.r1>v.rg.r0&&!c.am)throw AGAIN;if(c.am&&v.rg.r1>v.rg.r0)return{arr:Array.from({length:v.rg.r1-v.rg.r0+1},(_,i)=>[v.rg.r0+i+1])};return v.rg.r0+1});
def('COLUMN','COLUMN(reference): its column number',(a,c)=>{if(!a.length)return c.c+1;const v=a[0]();if(!v||!v.rg)throw E.val;if(v.rg.c1>v.rg.c0&&!c.am)throw AGAIN;if(c.am&&v.rg.c1>v.rg.c0)return{arr:[Array.from({length:v.rg.c1-v.rg.c0+1},(_,i)=>v.rg.c0+i+1)]};return v.rg.c0+1});
def('ROWS','ROWS(range): how many rows',(a,c)=>{const v=a[0]();if(v&&v.rg)return v.rg.r1-v.rg.r0+1;return v&&v.R||matrix(()=>v,c).length});
def('COLUMNS','COLUMNS(range): how many columns',(a,c)=>{const v=a[0]();if(v&&v.rg)return v.rg.c1-v.rg.c0+1;return v&&v.C||matrix(()=>v,c)[0].length});
def('ADDRESS','ADDRESS(row, column, abs): a cell address as text',(a,c)=>{const r=Math.trunc(num(scalar(a[0](),c))),k=Math.trunc(num(scalar(a[1](),c))),t=a[2]?num(scalar(a[2](),c)):1;if(r<1||k<1)throw E.val;const d1=t==1||t==3?'$':'',d2=t==1||t==2?'$':'';return d1+colName(k-1)+d2+r});
/* the cell a formula names, not its value */
const cellOf=(a)=>{const v=a[0]();if(!v||!v.rg)throw E.val;return v.rg.s.cells.get(v.rg.r0*MAXC+v.rg.c0)};
const eachCell=(a,c,fn)=>{const v=a[0]();if(!wide(v)||!v.rg)return fn(cellOf([()=>v]));if(!c.am)throw AGAIN;const g=v.rg,m=[];if((g.r1-g.r0+1)*(g.c1-g.c0+1)>FILLMAX)throw E.num;if(c.env)work(c,(g.r1-g.r0+1)*(g.c1-g.c0+1)*4);for(let r=g.r0;r<=g.r1;r++){const w=[];for(let q=g.c0;q<=g.c1;q++){let x;try{x=fn(g.s.cells.get(r*MAXC+q))}catch(e){if(!isE(e))throw e;x=e}w.push(x)}m.push(w)}return{arr:m}};
def('ISFORMULA','ISFORMULA(reference): TRUE if the cell holds a formula',(a,c)=>eachCell(a,c,x=>!!x&&x.f!=null));
/* the address goes to the cell the formula is in (cell.hl), for the window to open on a click; nothing is opened, or asked for, here.
   Excel: no text given shows the address, an empty one shows 0, an error in either is the cell's */
def('HYPERLINK','HYPERLINK(address, [text to show]): a link that a click opens. A place in this workbook begins with #, for example "#Sheet2!A1"',(a,c)=>{const to=str(scalar(a[0](),c)),v=a[1]?scalar(a[1](),c):to;if(isE(v))throw v;if(c.cell&&(!c.am||c.cell.hl==null))c.cell.hl=to;return v==null?0:v});
def('FORMULATEXT','FORMULATEXT(reference): the formula in that cell, as text',(a,c)=>eachCell(a,c,x=>{if(!x||x.f==null||x.f.length>8192)throw E.na;return x.f}));
/* text */
const s1=f=>(a,c)=>f(str(scalar(a[0](),c)),a,c);
def('LEFT','LEFT(text, count): the first characters',s1((s,a,c)=>{const n=nOpt(a,1,1,c);if(n<0)throw E.val;return s.slice(0,n)}));
def('RIGHT','RIGHT(text, count): the last characters',s1((s,a,c)=>{const n=nOpt(a,1,1,c);if(n<0)throw E.val;return n?s.slice(-n):''}));
def('MID','MID(text, start, count): that many characters from the middle, from the start-th on',s1((s,a,c)=>{const st=num(scalar(a[1](),c)),n=num(scalar(a[2](),c));if(st<1||n<0)throw E.val;return s.substr(st-1,n)}));
def('LEN','LEN(text): how many characters',s1(s=>s.length));
def('LOWER','LOWER(text): in small letters',s1(s=>s.toLowerCase()));def('UPPER','UPPER(text): in capital letters',s1(s=>s.toUpperCase()));
def('PROPER','PROPER(text): Capitals For Each Word',s1(s=>s.toLowerCase().replace(/(^|[^a-z\u00c0-\u024f])([a-z\u00c0-\u024f])/g,(m,p,ch)=>p+ch.toUpperCase())));
def('TRIM','TRIM(text): without extra spaces',s1(s=>s.replace(/ +/g,' ').trim()));
def('CLEAN','CLEAN(text): without control characters',s1(s=>s.replace(/[\x00-\x1f]/g,'')));
def('FIND','FIND(find, within, start): its position (case matters)',(a,c)=>{const f=str(scalar(a[0](),c)),w=str(scalar(a[1](),c)),st=nOpt(a,2,1,c);const i=w.indexOf(f,st-1);if(i<0||st<1)throw E.val;return i+1});
def('SEARCH','SEARCH(find, within, start): its position (case does not matter; * and ? allowed)',(a,c)=>{const f=str(scalar(a[0](),c)),w=str(scalar(a[1](),c)),st=nOpt(a,2,1,c);if(c.bud&&f.length>50)work(c,f.length*w.length/8);const o=segs(fold(f)),t=fold(w),i=st<1?-1:segFind(t,o[0],Math.trunc(st)-1);let e=i<0?-1:i+o[0].length;for(let k=1;k<o.length&&e>=0;k++){const j=segFind(t,o[k],e);e=j<0?-1:j+o[k].length}if(e<0)throw E.val;return i+1});
def('SUBSTITUTE','SUBSTITUTE(text, old, new, which): every old text changed into the new one, or only the which-th',(a,c)=>{const s=str(scalar(a[0](),c)),o=str(scalar(a[1](),c)),n=str(scalar(a[2](),c));if(!o)return s;if(a[3]){const k=num(scalar(a[3](),c));let i=-1;for(let j=0;j<k;j++){i=s.indexOf(o,i+1);if(i<0)return s}return s.slice(0,i)+n+s.slice(i+o.length)}const p=s.split(o);if(c.env){work(c,p.length);if(s.length+(p.length-1)*(n.length-o.length)>TEXTMAX)throw E.val}return p.join(n)});
def('REPLACE','REPLACE(text, start, count, new): that many characters from the start-th on changed into the new text',(a,c)=>{const s=str(scalar(a[0](),c)),st=num(scalar(a[1](),c)),n=num(scalar(a[2](),c)),t=str(scalar(a[3](),c));return s.slice(0,st-1)+t+s.slice(st-1+n)});
/* a cell holds 32,767 characters: inside LET and LAMBDA a longer text is an error, as in Excel, so none can grow without end */
const TEXTMAX=32767,joined=(l,d,c)=>{if(c.env&&l.reduce((n,s)=>n+s.length+d.length,0)>TEXTMAX+d.length)throw E.val;return l.join(d)};
def('CONCAT,CONCATENATE','CONCAT(text1, …): joined together',(a,c)=>a.map(x=>{const v=x();return v&&(v.rg||v.arr)?joined(vals(()=>v,c).map(str),'',c):str(v)}).join(''));
def('TEXTJOIN','TEXTJOIN(delimiter, ignore_empty, text1, …): joined together with the delimiter between them, such as TEXTJOIN(", ",TRUE,A2:A9)',(a,c)=>{const d=str(scalar(a[0](),c)),ig=bool(scalar(a[1](),c));const parts=[];a.slice(2).forEach(x=>{const v=x();(v&&(v.rg||v.arr)?vals(()=>v,c):[v]).forEach(y=>{const s=str(y);if(!(ig&&s===''))parts.push(s)})});return joined(parts,d,c)});
def('REPT','REPT(text, times): the text repeated that many times',(a,c)=>{const n=num(scalar(a[1](),c));if(n<0||n>32767)throw E.val;if(c.env)work(c,n/16);return str(scalar(a[0](),c)).repeat(n)});
def('EXACT','EXACT(text1, text2): TRUE if exactly the same',(a,c)=>str(scalar(a[0](),c))===str(scalar(a[1](),c)));
def('VALUE','VALUE(text): the number in it',(a,c)=>num(scalar(a[0](),c)));
def('T','T(value): the text, or empty',(a,c)=>{const v=scalar(a[0](),c);return typeof v=='string'?v:''});
def('N','N(value): the number, or 0',(a,c)=>{const v=scalar(a[0](),c);return typeof v=='number'?v:typeof v=='boolean'?+v:0});
def('CHAR','CHAR(number): the character',n1(x=>String.fromCharCode(x)));def('CODE','CODE(text): the first character\'s number',s1(s=>{if(!s)throw E.val;return s.charCodeAt(0)}));
def('NUMBERVALUE','NUMBERVALUE(text, decimal_separator, group_separator): the number in a text written another country\'s way, such as NUMBERVALUE("2.500,27",",",".")',(a,c)=>{let s=str(scalar(a[0](),c)).replace(/\s/g,'');const sep=(i,d)=>{if(!a[i]||a[i].blank)return d;const x=str(scalar(a[i](),c));if(!x)throw E.val;return x[0]},d=sep(1,'.'),g=sep(2,d==','?'.':',');if(d==g)throw E.val;if(!s)return 0;let k=0;while(s.endsWith('%')){s=s.slice(0,-1);k++}const p=s.split(d);if(p.length>2||p[1]&&p[1].includes(g))throw E.val;s=p[0].split(g).join('')+(p.length>1?'.'+p[1]:'');if(!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s))throw E.val;return+s/Math.pow(100,k)});
def('UNICHAR','UNICHAR(number): the character with that Unicode number',n1(x=>{x=Math.trunc(x);if(x<1||x>0x10ffff)throw E.val;if(x>=0xd800&&x<=0xdfff||(x&0xfffe)==0xfffe)throw E.na;return String.fromCodePoint(x)}));
def('UNICODE','UNICODE(text): the Unicode number of the first character',s1(s=>{if(!s)throw E.val;return s.codePointAt(0)}));
def('TEXT','TEXT(value, format): as text in a number format, such as "0.00" or "yyyy-mm-dd"',(a,c)=>{const v=scalar(a[0](),c),f=str(scalar(a[1](),c));return fmtValue(typeof v=='string'&&!isNaN(+v)?+v:v,f)});
def('FIXED','FIXED(number, decimals, no_commas): as text with that many decimals',(a,c)=>{const x=num(scalar(a[0](),c)),d=nOpt(a,1,2,c),nc=a[2]?bool(scalar(a[2](),c)):false;return fmtValue(x,(nc?'0':'#,##0')+(d>0?'.'+'0'.repeat(d):''))});
def('DOLLAR','DOLLAR(number, decimals): as text with a dollar sign',(a,c)=>fmtValue(num(scalar(a[0](),c)),'$#,##0'+(nOpt(a,1,2,c)>0?'.'+'0'.repeat(nOpt(a,1,2,c)):'')));
/* date and time */
const nowSerial=()=>{const d=new Date();return(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds())-EPOCH)/864e5};
def('TODAY','TODAY(): today\'s date (changes every day)',()=>Math.floor(nowSerial()));
def('NOW','NOW(): the date and time now',()=>nowSerial());
def('DATE','DATE(year, month, day): the date with that year, month and day',(a,c)=>{let y=Math.trunc(num(scalar(a[0](),c)));const m=Math.trunc(num(scalar(a[1](),c))),d=Math.trunc(num(scalar(a[2](),c)));if(y<1900)y+=1900;return(Date.UTC(y,m-1,d)-EPOCH)/864e5});
def('TIME','TIME(hour, minute, second): the time of day, as a part of a day',(a,c)=>{const h=num(scalar(a[0](),c)),m=num(scalar(a[1](),c)),s=num(scalar(a[2](),c));const t=(h*3600+m*60+s)/86400;return t-Math.floor(t)});
def('YEAR','YEAR(date): its year',n1(x=>fromSerial(day(x)).y));def('MONTH','MONTH(date): its month, 1 to 12',n1(x=>fromSerial(day(x)).m));def('DAY','DAY(date): its day of the month, 1 to 31',n1(x=>fromSerial(day(x)).d));
def('HOUR','HOUR(time): its hour, 0 to 23',n1(x=>Math.floor((x-Math.floor(x))*24+1e-9)));def('MINUTE','MINUTE(time): its minute, 0 to 59',n1(x=>Math.floor((x-Math.floor(x))*1440+1e-7)%60));def('SECOND','SECOND(time): its second, 0 to 59',n1(x=>Math.round((x-Math.floor(x))*86400)%60));
def('WEEKDAY','WEEKDAY(date, type): 1 (Sunday) to 7; type 2: 1 (Monday) to 7; 11 to 17: 1 is Monday to Sunday',(a,c)=>{const w=fromSerial(day(num(scalar(a[0](),c)))).wd,t=Math.trunc(nOpt(a,1,1,c));if(t==1)return w+1;if(t==2)return(w+6)%7+1;if(t==3)return(w+6)%7;if(t<11||t>17)throw E.num;return(w-(t-10)+7)%7+1});
const isoWeek=x=>{const th=x-(x+5)%7+3;return Math.floor((th-toSerial(fromSerial(th).y,1,1))/7)+1};
def('WEEKNUM','WEEKNUM(date, type): the week of the year, which starts on Sunday (2: Monday; 11 to 17: Monday to Sunday; 21: the ISO week)',(a,c)=>{const x=day(num(scalar(a[0](),c))),t=Math.trunc(nOpt(a,1,1,c));if(t==21)return isoWeek(x);if(t!=1&&t!=2&&(t<11||t>17))throw E.num;const s=t==1?0:t==2?1:(t-10)%7,j=toSerial(fromSerial(x).y,1,1);return Math.floor((x-j+(fromSerial(j).wd-s+7)%7)/7)+1});
def('ISOWEEKNUM','ISOWEEKNUM(date): the ISO week of the year (weeks start on Monday, week 1 has the first Thursday)',n1(x=>isoWeek(day(x))));
def('EDATE','EDATE(date, months): the same day that many months later',(a,c)=>{const d=fromSerial(num(scalar(a[0](),c))),m=Math.trunc(num(scalar(a[1](),c)));const last=new Date(Date.UTC(d.y,d.m-1+m+1,0)).getUTCDate();return toSerial(d.y,d.m+m,Math.min(d.d,last))});
def('EOMONTH','EOMONTH(date, months): the last day of the month that many months later',(a,c)=>{const d=fromSerial(num(scalar(a[0](),c))),m=Math.trunc(num(scalar(a[1](),c)));return(Date.UTC(d.y,d.m+m,0)-EPOCH)/864e5});
def('DATEDIF','DATEDIF(start, end, unit): "Y", "M" or "D" between them',(a,c)=>{const s=num(scalar(a[0](),c)),e=num(scalar(a[1](),c)),u=str(scalar(a[2](),c)).toUpperCase();if(e<s)throw E.num;const A=fromSerial(s),B=fromSerial(e);
 let mo=(B.y-A.y)*12+B.m-A.m-(B.d<A.d?1:0);if(u=='Y')return Math.floor(mo/12);if(u=='M')return mo;if(u=='D')return Math.floor(e)-Math.floor(s);if(u=='YM')return mo%12;if(u=='MD'){return B.d>=A.d?B.d-A.d:B.d+new Date(Date.UTC(B.y,B.m-1,0)).getUTCDate()-A.d}throw E.num});
def('DAYS','DAYS(end, start): how many days from the start to the end; the end comes first',(a,c)=>Math.floor(num(scalar(a[0](),c)))-Math.floor(num(scalar(a[1](),c))));
/* working days: off[0..6] is Monday to Sunday. (x+5)%7 is 0 on a Monday */
const OFF=[0,0,0,0,0,1,1],holi=(a,c)=>a?new Set(flat([a],c,{skipBlank:1}).map(Math.floor)):new Set();
 function offDays(a,c){if(!a||a.blank)return OFF;const v=scalar(a(),c);if(typeof v=='string'){if(!/^[01]{7}$/.test(v))throw E.val;return[...v].map(Number)}const n=Math.trunc(num(v)),o=[0,0,0,0,0,0,0];if(n>=1&&n<=7){o[(n+4)%7]=1;o[(n+5)%7]=1}else if(n>=11&&n<=17)o[(n-5)%7]=1;else throw E.num;return o}
 function netDays(s,e,off,hol){const sg=e<s?-1:1;s=day(s);e=day(e);if(e<s)[s,e]=[e,s];const wk=off.reduce((n,x)=>n+1-x,0),full=Math.floor((e-s+1)/7);let n=full*wk;for(let x=s+full*7;x<=e;x++)if(!off[(x+5)%7])n++;for(const h of hol)if(h>=s&&h<=e&&!off[(h+5)%7])n--;return n*sg||0}
 function workDay(x,n,off,hol,c){x=day(x);n=Math.trunc(n);if(c.bud)work(c,Math.min(Math.abs(n),3e6)*4);if(off.every(Boolean))throw E.val;const st=n<0?-1:1;while(n){x=day(x+st);if(!off[(x+5)%7]&&!hol.has(x))n-=st}return x}
def('NETWORKDAYS','NETWORKDAYS(start, end, holidays): working days (Monday to Friday)',(a,c)=>netDays(num(scalar(a[0](),c)),num(scalar(a[1](),c)),OFF,holi(a[2],c)));
def('WORKDAY','WORKDAY(start, days, holidays): the date that many working days later',(a,c)=>workDay(num(scalar(a[0](),c)),num(scalar(a[1](),c)),OFF,holi(a[2],c),c));
def('NETWORKDAYS.INTL','NETWORKDAYS.INTL(start, end, weekend, holidays): working days; weekend 1 is Saturday and Sunday, 7 Friday and Saturday, 11 Sunday only, or "0000011" from Monday',(a,c)=>netDays(num(scalar(a[0](),c)),num(scalar(a[1](),c)),offDays(a[2],c),holi(a[3],c)));
def('WORKDAY.INTL','WORKDAY.INTL(start, days, weekend, holidays): the date that many working days later, with the weekend you say (as in NETWORKDAYS.INTL)',(a,c)=>workDay(num(scalar(a[0](),c)),num(scalar(a[1](),c)),offDays(a[2],c),holi(a[3],c),c));
/* a year of 360 days, twelve months of 30 */
const leap=y=>y%4==0&&(y%100!=0||y%400==0),lastFeb=d=>d.m==2&&d.d==(leap(d.y)?29:28),d360=(A,B,a,b)=>(B.y-A.y)*360+(B.m-A.m)*30+b-a;
def('DAYS360','DAYS360(start, end, european): the days between them in a year of twelve 30-day months, as some accounts are kept',(a,c)=>{const A=fromSerial(day(num(scalar(a[0](),c)))),B=fromSerial(day(num(scalar(a[1](),c))));let p=A.d,q=B.d;if(a[2]&&bool(scalar(a[2](),c)))return d360(A,B,Math.min(p,30),Math.min(q,30));if(p==31||lastFeb(A))p=30;if(q==31&&p==30)q=30;return d360(A,B,p,q)});
def('YEARFRAC','YEARFRAC(start, end, basis): the part of a year between them (basis 0: 30/360, 1: the real days, 2: real/360, 3: real/365, 4: European 30/360)',(a,c)=>{let s=day(num(scalar(a[0](),c))),e=day(num(scalar(a[1](),c)));const b=Math.trunc(nOpt(a,2,0,c));if(b<0||b>4)throw E.num;if(e<s)[s,e]=[e,s];if(s==e)return 0;const A=fromSerial(s),B=fromSerial(e);let p=A.d,q=B.d;
 if(b==0){if(lastFeb(A)&&lastFeb(B))q=30;else if(q==31&&p>=30)q=30;/* from the end of February to a 31st: Excel keeps the 31 */if(lastFeb(A)||p==31)p=30;return d360(A,B,p,q)/360}if(b==4)return d360(A,B,Math.min(p,30),Math.min(q,30))/360;if(b==2)return(e-s)/360;if(b==3)return(e-s)/365;
 /* the real days, over the length of the year they are in; over more than a year, over the average length of the years touched */
 if(A.y==B.y)return(e-s)/(leap(A.y)?366:365);if(B.y==A.y+1&&(A.m>B.m||A.m==B.m&&A.d>=B.d)){const f=y=>leap(y)&&toSerial(y,2,29);return(e-s)/(f(A.y)&&s<=f(A.y)||f(B.y)&&e>=f(B.y)?366:365)}
 return(e-s)/((toSerial(B.y+1,1,1)-toSerial(A.y,1,1))/(B.y-A.y+1))});
def('DATEVALUE','DATEVALUE(text): the date in it',(a,c)=>{const s=str(scalar(a[0](),c)).trim();if(parseTime(s)!=null)throw E.val;const d=parseWhen(s);if(d==null)throw E.val;return Math.floor(d)});
def('TIMEVALUE','TIMEVALUE(text): the time in it, as a part of a day ("6:30 PM" gives 0.7708)',(a,c)=>{const d=parseWhen(str(scalar(a[0](),c)).trim());if(d==null)throw E.val;return d-Math.floor(d)});
/* ---- money (1.6.5: plan-1.6.5 Part 17, item 7) ----
   A rate r makes 1 into q=1+r each period. Worked out by ln(q), so that a small rate over many periods keeps its digits and a long loan does
   not run out of numbers. type: 0 paid at the end of each period, anything else at its beginning (Excel) */
const fin=(n,h,f)=>def(n,h,(a,c)=>chk(f(a,c))),due=(a,i,c)=>nOpt(a,i,0,c)?1:0,ann=(r,n)=>!r?n:r>-1?Math.expm1(n*Math.log1p(r))/r:(Math.pow(1+r,n)-1)/r;
const pmt=(r,n,pv,fv,t)=>{if(!n)throw E.num;if(!r)return-(pv+fv)/n;const f=r>-1&&n*Math.log1p(r)>700?Infinity:Math.pow(1+r,n);return f==Infinity?-r*pv/(1+r*t):-(pv*f+fv)/((1+r*t)*ann(r,n))};
/* what is still owed after k of n equal payments; then the interest in payment k (none in one made on the first day) */
const owed=(r,k,n,pv,fv)=>{let w=1-k/n;if(r){const u=Math.log1p(r);w=u>0?Math.expm1((k-n)*u)/Math.expm1(-n*u):Math.exp(k*u)*Math.expm1((n-k)*u)/Math.expm1(n*u)}return pv*w-fv*(1-w)};
const interest=(r,k,n,pv,fv,t)=>t?k<=1?0:-owed(r,k-1,n,pv,fv)/(1+r)*r:-owed(r,k-1,n,pv,fv)*r;
fin('PMT','PMT(rate, periods, present_value, future_value, type): the payment each period of a loan, or to save up an amount',(a,c)=>pmt(arg(a,0,c),arg(a,1,c),arg(a,2,c),nOpt(a,3,0,c),due(a,4,c)));
 function inPart(a,c){const r=arg(a,0,c),k=arg(a,1,c),n=arg(a,2,c),pv=arg(a,3,c),fv=nOpt(a,4,0,c),t=due(a,5,c);if(!(k>=1&&k<=n)||r<=-1)throw E.num;return[interest(r,k,n,pv,fv,t),pmt(r,n,pv,fv,t)]}
fin('IPMT','IPMT(rate, period, periods, present_value, future_value, type): the part of one payment that is interest',(a,c)=>inPart(a,c)[0]);
fin('PPMT','PPMT(rate, period, periods, present_value, future_value, type): the part of one payment that pays off the loan',(a,c)=>{const[i,p]=inPart(a,c);return p-i});
/* from one payment to another: what is owed before the first less what is owed after the last */
 function cum(a,c){const r=arg(a,0,c),n=whole(a,1,c),pv=arg(a,2,c),s=whole(a,3,c),e=whole(a,4,c),t=arg(a,5,c);if(r<=0||n<=0||pv<=0||s<1||e<s||e>n||t!=0&&t!=1)throw E.num;const left=k=>t&&k?owed(r,k,n,pv,0)/(1+r):owed(r,k,n,pv,0),pr=left(e)-left(s-1);return[(e-s+1)*pmt(r,n,pv,0,t)-pr,pr]}
fin('CUMIPMT','CUMIPMT(rate, periods, present_value, first, last, type): the interest paid from the first to the last of these payments',(a,c)=>cum(a,c)[0]);
fin('CUMPRINC','CUMPRINC(rate, periods, present_value, first, last, type): how much of the loan the first to the last of these payments pay off',(a,c)=>cum(a,c)[1]);
fin('FV','FV(rate, periods, payment, present_value, type): the value at the end',(a,c)=>{const r=arg(a,0,c),n=arg(a,1,c),p=arg(a,2,c),pv=nOpt(a,3,0,c),t=due(a,4,c);return-(pv*Math.pow(1+r,n)+p*(1+r*t)*ann(r,n))});
fin('PV','PV(rate, periods, payment, future_value, type): the value now',(a,c)=>{const r=arg(a,0,c),n=arg(a,1,c),p=arg(a,2,c),fv=nOpt(a,3,0,c),t=due(a,4,c);if(r<=-1)return-(fv+p*(1+r*t)*ann(r,n))/Math.pow(1+r,n);const u=-n*Math.log1p(r);return-(fv*Math.exp(u)+p*(1+r*t)*(r?-Math.expm1(u)/r:n))});
fin('NPER','NPER(rate, payment, present_value, future_value, type): how many periods',(a,c)=>{const r=arg(a,0,c),p=arg(a,1,c),pv=arg(a,2,c),fv=nOpt(a,3,0,c),t=due(a,4,c);if(!r){if(!p)throw E.num;return-(pv+fv)/p}if(r<=-1)throw E.num;const x=-(pv+fv)/(p*(1+r*t)/r+pv);if(!(x>-1))throw E.num;return Math.log1p(x)/Math.log1p(r)});
fin('NPV','NPV(rate, value1, …): the net present value',(a,c)=>{const q=1+arg(a,0,c);if(!q)throw E.div;return flat(a.slice(1),c).reduce((s,v,i)=>s+v/Math.pow(q,i+1),0)});
/* the rate at which f is 0: first by Newton's way from the guess, then, where that leads nowhere or below -100 %, the nearest place where the
   sign changes. f(r, big) gives [value, size of what was added up, slope]; big: divided by its largest power, so that it stays a number */
 function rateOf(f,g){if(!(g>-1))throw E.num;const r=rate0(f,g);return Math.abs(r)<1e-15?0:r}
 function rate0(f,g){let r=g;for(let k=0;k<100;k++){const[y,s,d]=f(r);if(!isFinite(y)||!isFinite(s))break;const z=y/d,ok=Math.abs(y)<=1e-12*s;if(y==0)return r;if(!d||!isFinite(z)){if(ok)return r;break}if(ok&&Math.abs(z)<=1e-10*(1+Math.abs(r)))return r-z;if(ok&&k>90)return r;r-=z;if(!(r>-1))break}
  const h=u=>f(Math.expm1(u),1)[0],u0=Math.log1p(g),y0=h(u0),hunt=(a,b,ya)=>{for(let k=0;k<200;k++){const m=(a+b)/2;if(m==a||m==b)break;const y=h(m);if(y==0)return Math.expm1(m);if(y>0==ya>0)a=m;else b=m}const x=Math.expm1((a+b)/2);if(!(x>-1))throw E.num;return x};
  if(y0==0)return g;for(let s=.02,lo=u0,hi=u0,yl=y0,yh=y0;hi-u0<60;s*=1.08){const p=hi+s,q=lo-s,yp=h(p),yq=h(q);if(yp==0||yp>0!=yh>0)return hunt(hi,p,yh);if(yq==0||yq>0!=yl>0)return hunt(lo,q,yl);hi=p;lo=q;yh=yp;yl=yq}throw E.num}
/* payments v after t periods; those of nothing are left out and the first of the others stands at 0, which moves no rate */
const flows=(v,t,c)=>{t=t.filter((x,i)=>v[i]);v=v.filter(x=>x);const t0=t.reduce((x,y)=>Math.min(x,y),Infinity);t=t.map(x=>x-t0);const T=t.reduce((x,y)=>Math.max(x,y),0);if(!(v.some(x=>x>0)&&v.some(x=>x<0)))throw E.num;return(r,big)=>{work(c,v.length*4);const u=Math.log1p(r),o=big&&u<0?T:0;let y=0,s=0,d=0;for(let i=0;i<v.length;i++){const w=v[i]*Math.exp((o-t[i])*u);y+=w;s+=Math.abs(w);d-=t[i]*w}return[y,s,d/(1+r)]}};
fin('IRR','IRR(values, guess): the internal rate of return',(a,c)=>{const v=flat([a[0]],c);return rateOf(flows(v,v.map((x,i)=>i),c),nOpt(a,1,.1,c))});
fin('RATE','RATE(periods, payment, present_value, future_value, type, guess): the interest rate',(a,c)=>{const n=arg(a,0,c),p=arg(a,1,c),pv=arg(a,2,c),fv=nOpt(a,3,0,c),t=due(a,4,c),g=nOpt(a,5,.1,c);if(n<=0)throw E.num;
 return rateOf((r,big)=>{const u=n*Math.log1p(r),up=big&&u>0,e=up?-Math.expm1(-u):Math.expm1(u),q=up?1:1+e,A=r?e/r:n,l=pv*q,m=p*(1+r*t)*A,o=up?fv*Math.exp(-u):fv;
  /* the slope; near 0 by the first two parts of its row */return[l+m+o,Math.abs(l)+Math.abs(m)+Math.abs(o),big?0:pv*n*q/(1+r)+p*(t?A:0)+p*(1+r*t)*(Math.abs(n*r)<1e-4?n*(n-1)/2+n*(n-1)*(n-2)/3*r:(n*q/(1+r)-A)/r)]},g)});
/* payments on dates, each a part of 365 days after the first. A row with neither payment nor date (the list goes on below) is passed over */
 function dated(a,i,c){const g=grid(a[i](),c),h=grid(a[i+1](),c);if(g.R*g.C!=h.R*h.C)throw E.num;const x=g.m.flat(),y=h.m.flat(),v=[],t=[];work(c,Math.max(x.length,y.length)*16);let d0=null;for(let k=0;k<Math.max(x.length,y.length);k++){const p=x[k]??null,q=y[k]??null;if(p==null&&q==null)continue;if(typeof p=='boolean'||typeof q=='boolean')throw E.val;const n=num(p),d=day(num(q));if(d0==null)d0=d;if(d<d0)throw E.num;v.push(n);t.push((d-d0)/365)}if(!v.length)throw E.num;return[v,t]}
fin('XNPV','XNPV(rate, values, dates): what payments on any dates are worth on the first of them',(a,c)=>{const r=arg(a,0,c),[v,t]=dated(a,1,c);if(r<=-1)throw E.num;return v.reduce((s,x,i)=>s+x*Math.exp(-t[i]*Math.log1p(r)),0)});
fin('XIRR','XIRR(values, dates, guess): the yearly return of payments on any dates; what is paid in is below 0',(a,c)=>{const[v,t]=dated(a,0,c);return rateOf(flows(v,t,c),nOpt(a,2,.1,c))});
fin('MIRR','MIRR(values, finance_rate, reinvest_rate): the return when money borrowed and money put back each have their own rate',(a,c)=>{const v=flat([a[0]],c),f=1+arg(a,1,c),r=1+arg(a,2,c),n=v.length-1;work(c,v.length*16);let p=0,q=0;v.forEach((x,i)=>{if(x>0)p+=x*Math.pow(r,n-i);else if(x<0){const w=Math.pow(f,i);if(!w)throw E.div;q-=x/w}});if(!v.some(x=>x>0)||!v.some(x=>x<0))throw E.div;if(p/q<0)throw E.num;return Math.pow(p/q,1/n)-1});
 function rateN(a,c){const r=arg(a,0,c),n=whole(a,1,c);if(r<=0||n<1)throw E.num;return[r,n]}
fin('EFFECT','EFFECT(nominal_rate, times): what a yearly rate comes to when interest is added so many times a year',(a,c)=>{const[r,n]=rateN(a,c);return Math.expm1(n*Math.log1p(r/n))});
fin('NOMINAL','NOMINAL(effective_rate, times): the yearly rate that comes to this when interest is added so many times a year',(a,c)=>{const[r,n]=rateN(a,c);return n*Math.expm1(Math.log1p(r)/n)});
fin('RRI','RRI(periods, present_value, future_value): the growth each period that makes the one into the other',(a,c)=>{const n=arg(a,0,c),p=arg(a,1,c),f=arg(a,2,c);if(n<=0||!p||f/p<0)throw E.num;return Math.pow(f/p,1/n)-1});
fin('PDURATION','PDURATION(rate, present_value, future_value): how many periods until the one has grown into the other',(a,c)=>{const r=arg(a,0,c),p=arg(a,1,c),f=arg(a,2,c);if(r<=0||p<=0||f<=0)throw E.num;return(Math.log(f)-Math.log(p))/Math.log1p(r)});
fin('SLN','SLN(cost, salvage, life): straight-line depreciation',(a,c)=>{const l=arg(a,2,c);if(!l)throw E.div;return(arg(a,0,c)-arg(a,1,c))/l});
fin('SYD','SYD(cost, salvage, life, period): depreciation by the sum of the years, more in the first than in the last',(a,c)=>{const l=arg(a,2,c),k=arg(a,3,c);if(l<=0||k<=0||k>l)throw E.num;return(arg(a,0,c)-arg(a,1,c))*(l-k+1)*2/l/(l+1)});
fin('DB','DB(cost, salvage, life, period, month): depreciation by a fixed part of what is left; month: how many months the first year has',(a,c)=>{const v=arg(a,0,c),s=arg(a,1,c),l=arg(a,2,c),k=whole(a,3,c),m=Math.trunc(nOpt(a,4,12,c));if(v<0||s<0||s>v||l<=0||k<1||k>l+1||m<1||m>12)throw E.num;if(!v)return 0;
 const r=Math.round((1-Math.pow(s/v,1/l))*1000)/1000;if(k==1)return v*r*m/12;return v*(1-r*m/12)*Math.pow(1-r,k-2)*r*(k>l?(12-m)/12:1)});
/* of what is left, factor/life each period, never below the salvage */
const ddb=(v,s,l,k,f)=>{const q=Math.max(0,1-f/l);return Math.max(0,v*(k==1?1:Math.pow(q,k-1))-Math.max(s,v*Math.pow(q,k)))};
fin('DDB','DDB(cost, salvage, life, period, factor): depreciation by twice the straight-line part of what is left, or by another factor',(a,c)=>{const v=arg(a,0,c),s=arg(a,1,c),l=arg(a,2,c),k=arg(a,3,c),f=nOpt(a,4,2,c);if(v<0||s<0||l<=0||k<1||k>l||f<=0)throw E.num;return ddb(v,s,l,k,f)});
fin('VDB','VDB(cost, salvage, life, start, end, factor, no_switch): depreciation from start to end as DDB, going over to the straight line when that is more',(a,c)=>{const v=arg(a,0,c),s=arg(a,1,c),l=arg(a,2,c),x=arg(a,3,c),y=arg(a,4,c),f=nOpt(a,5,2,c),keep=given(a,6)&&bool(scalar(a[6](),c));if(v<0||s<0||l<=0||x<0||y<x||y>l||f<=0||y>1e6)throw E.num;work(c,y*8);
 let left=v,out=0,line=null;for(let i=0;i<y&&left>s;i++){let d=Math.min(left*f/l,left-s);if(!keep){if(line==null&&(left-s)/(l-i)>d)line=(left-s)/(l-i);if(line!=null)d=line}out+=d*Math.max(0,Math.min(y,i+1)-Math.max(x,i));left-=d}return out});
 function ticks(a,c){const x=arg(a,0,c),f=whole(a,1,c);if(f<0)throw E.num;if(!f)throw E.div;let p=1;while(p<f)p*=10;return[x,Math.trunc(x),f,p]}
fin('DOLLARDE','DOLLARDE(price, fraction): a price written in parts as a decimal number: 1.02 in 16ths, 1 and 2/16, is 1.125',(a,c)=>{const[x,t,f,p]=ticks(a,c);return t+(x*p-t*p)/f});
fin('DOLLARFR','DOLLARFR(price, fraction): a decimal price written in parts: 1.125 in 16ths is 1.02, 1 and 2/16',(a,c)=>{const[x,t,f,p]=ticks(a,c);return t+(x-t)*f/p});
/* information */
def('TYPE','TYPE(value): 1 number, 2 text, 4 logical, 16 error, 64 array, 128 a LAMBDA',(a,c)=>{try{const v=a[0]();if(v&&v.lam)return 128;if(v&&(v.rg&&(v.rg.r0!=v.rg.r1||v.rg.c0!=v.rg.c1)||v.arr))return 64;const s=scalar(v,c);return isE(s)?16:typeof s=='number'||s==null?1:typeof s=='string'?2:4}catch(e){if(e===AGAIN)throw e;return 16}});
def('ERROR.TYPE','ERROR.TYPE(error): its number',(a,c)=>{const v=peek(a,c);if(!isE(v))throw E.na;return{'#NULL!':1,'#DIV/0!':2,'#VALUE!':3,'#REF!':4,'#NAME?':5,'#NUM!':6,'#N/A':7,'#SPILL!':9,'#CALC!':14}[v.e]||8});
/* ---- totals of the rows in view (1.6.5: plan-1.6.5 Part 17, item 2) ----
   A row is out of view when the filter hides it (sheet._fh, kept by the window) or it was hidden by hand (sheet.hid, or a
   height of 0). A cell with SUBTOTAL or AGGREGATE anywhere in its formula is a total itself, so another total skips it. */
const isTotal=x=>{if(!x||x.f==null)return false;if(!x.ast)return/\b(SUBTOTAL|AGGREGATE)\(/i.test(x.f);if(x.ast.tot===undefined){let t=false;const walk=n=>{if(t||!n||typeof n!='object')return;if(n.t=='fn'&&(n.f=='SUBTOTAL'||n.f=='AGGREGATE'))t=true;for(const y of n.args||[])walk(y);walk(n.l);walk(n.r);if(n.a&&typeof n.a=='object')walk(n.a)};walk(x.ast);x.ast.tot=t}return x.ast.tot};
 function inView(args,c,o){/* o: flt, hid: leave out rows hidden by the filter, by hand; tot: totals; err: errors; all: every value counts (COUNT, COUNTA); arr: a worked-out list is allowed */
 const out=[],take=x=>{if(isE(x)){if(o.err)return;if(!o.all)throw x}if(x!=null)out.push(x)};
 for(const a of args){const v=a();if(!v||!v.rg){if(!o.arr)throw E.val;grid(v,c).m.forEach(r=>r.forEach(take));continue}if(c.env)work(c,steps(v.rg,c));const s=v.rg.s,fh=s._fh||{},hd=s.hid||{},rh=s.rh||{};
  rangeCells(v.rg,c,(x,r,q)=>{if((o.flt||o.hid)&&fh[r]||o.hid&&(hd[r]||rh[r]===0)||o.tot&&isTotal(s.cells.get(r*MAXC+q)))return;take(x)})}return out}
const TOTALS=',AVERAGE,COUNT,COUNTA,MAX,MIN,PRODUCT,STDEV.S,STDEV.P,SUM,VAR.S,VAR.P,MEDIAN,MODE.SNGL,LARGE,SMALL,PERCENTILE.INC,QUARTILE.INC,PERCENTILE.EXC,QUARTILE.EXC'.split(',');
const total=(n,list,c,k)=>{const l=()=>({arr:[list]});if(!list.length&&n>13)throw E.num;return n<18?F[TOTALS[n]](k===undefined?[l]:[l,()=>k],c):pexc(list,n==18?k:Math.trunc(k)/4)};
/* PERCENTILE.EXC: the place k*(n+1) in the sorted list, neither end included */
const pexc=(l,k)=>{l=l.filter(x=>typeof x=='number').sort((x,y)=>x-y);const p=k*(l.length+1),i=Math.floor(p);if(!(k>0&&k<1)||p<1||p>l.length)throw E.num;return i<l.length?l[i-1]+(p-i)*(l[i]-l[i-1]):l[i-1]};
def('SUBTOTAL','SUBTOTAL(what, range1, …): a total of the rows a filter leaves in view (9 sum, 1 average, 2 count, 3 count not empty, 4 largest, 5 smallest; 109, 101… also leave out rows hidden by hand)',(a,c)=>{let n=Math.trunc(num(scalar(a[0](),c)));const hid=n>100;if(hid)n-=100;if(!(n>=1&&n<=11)||a.length<2)throw E.val;return total(n,inView(a.slice(1),c,{flt:1,hid,tot:1,all:n==2||n==3}),c)});
def('AGGREGATE','AGGREGATE(what, leave_out, range, k): a total that can leave out hidden rows (5), errors (6) or both (7); what: 9 sum, 1 average, 4 largest, 12 median, 14 k-th largest…',(a,c)=>{const n=Math.trunc(num(scalar(a[0](),c))),o=Math.trunc(nOpt(a,1,0,c));if(!(n>=1&&n<=19)||!(o>=0&&o<=7)||a.length<(n>13?4:3))throw E.val;const l=inView(n>13?[a[2]]:a.slice(2),c,{hid:o&1,err:o&2,tot:o<4,all:n==2||n==3,arr:n>13});if(n<14)return total(n,l,c);const k=a[3]();return wide(k)?each([k],c,x=>total(n,l,c,num(x))):total(n,l,c,num(scalar(k,c)))});
/* ---- functions whose result is a list (1.6.5: plan-1.6.5 Part 17, item 3), by Microsoft's pages for each ----
   An empty cell in a result shows 0, as in Excel. What a list holds is ordered as Excel's Sort does it: numbers, texts
   without regard to capitals, FALSE, TRUE, errors, and empty cells last whichever way it is sorted. */
const rankOf=v=>typeof v=='number'?0:typeof v=='string'?1:typeof v=='boolean'?2:3;
const byKeys=(n,keys,c)=>{/* keys: [[i → value, 1 or -1]]. The places 0…n-1 in their new order; equal ones stay as they were */
 work(c,n*keys.length*20);const ks=keys.map(([f,d])=>[Array.from({length:n},(_,i)=>f(i)??null),d]);
 return Array.from({length:n},(_,i)=>i).sort((i,j)=>{for(const[l,d]of ks){const x=l[i],y=l[j];if(x==null||y==null){if(x==null&&y==null)continue;return x==null?1:-1}const a=rankOf(x),b=rankOf(y),o=a!=b?a-b:a==3?0:cmpVals(x,y);if(o)return o*d}return i-j})};
const listArg=(a,i,d,c)=>{if(!a[i]||a[i].blank)return[d];return grid(a[i](),c).m.flat().map(v=>Math.trunc(num(v)))};
const flip=g=>({m:Array.from({length:(g.m[0]||[]).length},(_,j)=>g.m.map(w=>w[j]??null)),R:g.C,C:g.R});
const asList=g=>({arr:g.m,R:g.R,C:g.C});
const upTo=(v,d,c)=>{const n=Math.trunc(v);if(n<0)throw E.val;if(!n)throw E.calc;return n};
def('SORT','SORT(list, [column], [order], [by column]): the list sorted; order 1 smallest first, -1 largest first; such as SORT(A2:C20,2,-1)',(a,c)=>{let g=grid(a[0](),c);const across=a[3]&&!a[3].blank?bool(scalar(a[3](),c)):false;if(across)g=flip(g);
 const ix=listArg(a,1,1,c),or=listArg(a,2,1,c);if(ix.some(i=>i<1||i>g.C)||or.some(d=>d!=1&&d!=-1)||or.length!=1&&or.length!=ix.length)throw E.val;
 const o={m:byKeys(g.m.length,ix.map((k,i)=>[r=>g.m[r][k-1],or[i]??or[0]]),c).map(i=>g.m[i]),R:g.R,C:g.C};return asList(across?flip(o):o)});
def('SORTBY','SORTBY(list, by, [order], …): the list sorted by another list of the same length, such as SORTBY(A2:A20,B2:B20,-1)',(a,c)=>{let g=grid(a[0](),c);if(a.length<2)throw E.val;const ks=[];let across=null;
 for(let i=1;i<a.length;i+=2){const k=grid(a[i](),c),d=Math.trunc(nOpt(a,i+1,1,c));if(d!=1&&d!=-1)throw E.val;const x=k.C==1&&k.R==g.R?false:k.R==1&&k.C==g.C?true:null;if(x==null||across!=null&&x!=across)throw E.val;across=x;const l=k.m.flat();ks.push([r=>l[r],d])}
 if(across)g=flip(g);const o={m:byKeys(g.m.length,ks,c).map(i=>g.m[i]),R:g.R,C:g.C};return asList(across?flip(o):o)});
def('UNIQUE','UNIQUE(list, [by column], [exactly once]): the list without repeats; exactly once: only what is there one time',(a,c)=>{let g=grid(a[0](),c);const opt=i=>a[i]&&!a[i].blank?bool(scalar(a[i](),c)):false,across=opt(1),once=opt(2);if(across)g=flip(g);
 const m=g.R>g.m.length?[...g.m,g.m[0].map(()=>null)]:g.m,seen=new Map();work(c,m.length*g.C*4);m.forEach((w,i)=>{const k=w.map(v=>v==null?'':isE(v)?'e'+v.e:typeof v=='string'?'s'+v.toUpperCase():typeof v+v).join('\u0001'),x=seen.get(k);if(x)x[1]++;else seen.set(k,[i,1])});
 const o=[...seen.values()].filter(x=>!once||x[1]==1).map(x=>m[x[0]]);if(!o.length)throw E.calc;const r={m:o,R:o.length,C:g.C};return asList(across?flip(r):r)});
def('FILTER','FILTER(list, keep, [if none]): the rows (or columns) where keep is TRUE, such as FILTER(A2:C20,B2:B20>10,"none")',(a,c)=>{const g=grid(a[0](),c),k=grid(a[1](),c),on=v=>{if(isE(v))throw v;if(typeof v=='string')throw E.val;return!!v};let o;
 if(k.C==1&&k.R==g.R){const m=[];k.m.forEach((w,i)=>{if(on(w[0]))m.push(g.m[i]||g.m[0].map(()=>null))});o={arr:m,R:m.length,C:g.C}}
 else if(k.R==1&&k.C==g.C){const l=k.m[0].map(on),keep=l.map((x,i)=>x?i:-1).filter(i=>i>=0);o={arr:keep.length?g.m.map(w=>keep.map(j=>w[j]??null)):[],R:g.R,C:keep.length}}else throw E.val;
 if(o.arr.length)return o;if(a[2]&&!a[2].blank)return a[2]();throw E.calc});
def('SEQUENCE','SEQUENCE(rows, [columns], [start], [step]): numbers that count on, such as SEQUENCE(10) or SEQUENCE(12,1,DATE(2027,1,1),7)',(a,c)=>{const R=upTo(nOpt(a,0,1,c)),C=upTo(nOpt(a,1,1,c)),s=nOpt(a,2,1,c),d=nOpt(a,3,1,c);if(R*C>FILLMAX)throw E.num;work(c,R*C);return{arr:Array.from({length:R},(_,i)=>Array.from({length:C},(_,j)=>s+(i*C+j)*d))}});
def('RANDARRAY','RANDARRAY([rows], [columns], [min], [max], [whole numbers]): random numbers, new at each change',(a,c)=>{const R=upTo(nOpt(a,0,1,c)),C=upTo(nOpt(a,1,1,c)),lo=nOpt(a,2,0,c),hi=nOpt(a,3,1,c),w=a[4]&&!a[4].blank?bool(scalar(a[4](),c)):false;if(lo>hi||w&&(!Number.isInteger(lo)||!Number.isInteger(hi)))throw E.val;if(R*C>FILLMAX)throw E.num;work(c,R*C);
 return{arr:Array.from({length:R},()=>Array.from({length:C},()=>w?lo+Math.floor(Math.random()*(hi-lo+1)):lo+Math.random()*(hi-lo)))}});
def('TRANSPOSE','TRANSPOSE(list): its rows as columns',(a,c)=>asList(flip(grid(a[0](),c))));
/* ---- lists taken apart and put together (1.6.5: plan-1.6.5 Part 17, item 5), by Microsoft's pages for each ---- */
/* a result R by C whose last rows and columns may be left out of m (nothing is there), but never so many that it looks like one value */
const sized2=(m,R,C)=>{if(!m.length)m=[[]];if(R>1&&m.length<2)m=[m[0],[]];if(!m[0].length||C>1&&m[0].length<2)m=m.map(w=>C>1?[w[0]??null,w[1]??null]:[w[0]??null]);return{arr:m,R,C}};
const room=(n,c,max=5e6)=>{if(!(n<=max))throw E.num;work(c,n)};
const given=(a,i)=>!!a[i]&&!a[i].blank;
/* what fills the places left empty: #N/A when nothing is said; an error may be given on purpose */
const padOf=(a,i,c)=>given(a,i)?orErr(()=>scalar(a[i](),c),c):E.na;
/* the rows or columns TAKE and DROP keep, from and to; n: rows given, undefined when left out */
const kept2=(n,N,drop)=>{if(n===undefined)return[0,N];n=Math.trunc(n);const k=drop?N-Math.abs(n):Math.min(Math.abs(n),N);if(k<1)throw E.calc;return(n<0)==drop?[0,k]:[N-k,N]};
/* of a range on a sheet they give a range, so COUNTIF, ROW and SUBTOTAL work on it */
const takeDrop=drop=>(a,c)=>{const v=a[0](),n=i=>given(a,i)?num(scalar(a[i](),c)):undefined,g=v&&v.rg?null:grid(v,c),q=v&&v.rg,R=q?q.r1-q.r0+1:g.R,C=q?q.c1-q.c0+1:g.C,[r0,r1]=kept2(n(1),R,drop),[c0,c1]=kept2(n(2),C,drop);
 if(q)return{rg:{s:q.s,r0:q.r0+r0,c0:q.c0+c0,r1:q.r0+r1-1,c1:q.c0+c1-1}};work(c,g.m.length*(c1-c0));return sized2(g.m.slice(r0,r1).map(w=>w.slice(c0,c1)),r1-r0,c1-c0)};
def('TAKE','TAKE(list, rows, [columns]): the first rows of a list, or the last with a minus; such as TAKE(SORT(A2:B50,2,-1),5)',takeDrop(false));
def('DROP','DROP(list, rows, [columns]): the list without its first rows, or without its last with a minus; such as DROP(A1:C20,1)',takeDrop(true));
const chosen=(a,c,N)=>{if(a.length<2)throw E.val;const l=a.slice(1).flatMap(x=>grid(x(),c).m.flat()).map(v=>{const n=Math.trunc(num(v));if(!n||Math.abs(n)>N)throw E.val;return n<0?N+n:n-1});return l};
def('CHOOSECOLS','CHOOSECOLS(list, column1, …): these columns of a list, in this order; -1 is the last; such as CHOOSECOLS(A2:E20,3,1)',(a,c)=>{const g=grid(a[0](),c),l=chosen(a,c,g.C);room(g.m.length*l.length,c);return sized2(g.m.map(w=>l.map(j=>w[j]??null)),g.R,l.length)});
def('CHOOSEROWS','CHOOSEROWS(list, row1, …): these rows of a list, in this order; -1 is the last; such as CHOOSEROWS(A2:C20,1,-1)',(a,c)=>{const g=grid(a[0](),c),l=chosen(a,c,g.R),w=(g.m[0]||[]).length;room(w*l.length,c);return sized2(l.map(i=>g.m[i]||Array(w).fill(null)),l.length,g.C)});
/* VSTACK; HSTACK is the same with rows and columns changed over. An error among the lists is one value of the result */
const stack=(a,c,turn)=>{if(!a.length)throw E.val;const gs=a.map(x=>{const g=grid(orErr(x,c),c);return turn?flip(g):g}),C=Math.max(...gs.map(g=>g.C)),R=gs.reduce((n,g)=>n+g.R,0),W=Math.max(...gs.map(g=>g.C<C?g.C+1:(g.m[0]||[]).length)),o=[];
 /* rows and columns past the sheet's last value are left out only where nothing comes after them */
 const full=gs.some(g=>g.C<C)?C:W;room(R*full,c);work(c,R/2);gs.forEach((g,k)=>{const n=k<gs.length-1?g.R:g.m.length;for(let i=0;i<n;i++){let w=g.m[i]||[];/* a row that is whole is used as it is */if(w.length!=full){w=w.slice(0,full);while(w.length<full)w.push(w.length<g.C?null:E.na)}o.push(w)}});const r={m:o,R,C};
 if(!turn)return sized2(o,R,C);while(o.length<R&&o.length<2)o.push(Array(full).fill(null));return sized2(flip(r).m,C,R)};
def('VSTACK','VSTACK(list1, list2, …): the lists put below each other, such as VSTACK(A2:C9,Sheet2!A2:C9)',(a,c)=>stack(a,c,false));
def('HSTACK','HSTACK(list1, list2, …): the lists put side by side, such as HSTACK(A2:A9,D2:D9)',(a,c)=>stack(a,c,true));
/* every value of a list in one row, as they are read: row by row, or column by column */
const inLine=(a,c)=>{let g=grid(a[0](),c);const o=Math.trunc(nOpt(a,1,0,c)),by=given(a,2)&&bool(scalar(a[2](),c));if(!(o>=0&&o<=3))throw E.val;const blanks=o&1,errs=o&2;if(by)g=flip(g);
 const h=blanks?g.m.length:g.R,w=blanks?(g.m[0]||[]).length:g.C,l=[];room(h*w,c);for(let i=0;i<h;i++)for(let j=0;j<w;j++){const v=(g.m[i]||[])[j]??null;if(blanks&&v==null||errs&&isE(v))continue;l.push(v)}if(!l.length)throw E.calc;return l};
def('TOCOL','TOCOL(list, [leave out], [by column]): all its values in one column; leave out 1 empty cells, 2 errors, 3 both; such as TOCOL(A2:F20,1)',(a,c)=>({arr:inLine(a,c).map(v=>[v])}));
def('TOROW','TOROW(list, [leave out], [by column]): all its values in one row; leave out 1 empty cells, 2 errors, 3 both',(a,c)=>({arr:[inLine(a,c)]}));
const wrap=(a,c)=>{const g=grid(a[0](),c);if(g.R>1&&g.C>1)throw E.val;const n=g.R*g.C,k=Math.trunc(num(scalar(a[1]?a[1]():null,c)));if(k<1)throw E.num;const pad=padOf(a,2,c),v=g.C==1?g.m.map(w=>w[0]):g.m[0],w=Math.min(k,n),h=Math.ceil(n/w);room(h*w,c);
 return{m:Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>i*w+j<n?v[i*w+j]??null:pad)),R:h,C:w}};
def('WRAPROWS','WRAPROWS(list, how many, [fill]): one row or column of values laid out in rows of that many; fill: what stands in the places left over; such as WRAPROWS(A2:A20,3,"")',(a,c)=>asList(wrap(a,c)));
def('WRAPCOLS','WRAPCOLS(list, how many, [fill]): one row or column of values laid out in columns of that many; fill: what stands in the places left over',(a,c)=>asList(flip(wrap(a,c))));
def('EXPAND','EXPAND(list, rows, [columns], [fill]): the list made larger, with fill (or #N/A) in the new places; such as EXPAND(A2:B5,10,3,0)',(a,c)=>{const g=grid(a[0](),c),n=(i,d)=>given(a,i)?Math.trunc(num(scalar(a[i](),c))):d,R=n(1,g.R),C=n(2,g.C);if(R<g.R||C<g.C)throw E.val;room(R*C,c);const pad=padOf(a,3,c);
 return{arr:Array.from({length:R},(_,i)=>Array.from({length:C},(_,j)=>i<g.R&&j<g.C?(g.m[i]||[])[j]??null:pad))}});
/* where delimiters stand in a text, from the left: [[from, to]], max of them at most. Where two begin at one place the longer is meant: ", " before "," */
 function cuts(s,ds,max){const next=ds.map(()=>-2),o=[];for(let i=0;o.length<max;){let b=-1,l=0;for(let k=0;k<ds.length;k++){if(next[k]!=-1&&next[k]<i)next[k]=s.indexOf(ds[k],i);const p=next[k];if(p>=0&&(b<0||p<b||p==b&&ds[k].length>l)){b=p;l=ds[k].length}}if(b<0)break;o.push([b,b+l]);i=b+l}return o}
const delims=(a,c)=>{const l=[...new Set(vals(a,c).map(str))];if(l.length>999)throw E.num;return l};
const caseOf=(a,i,c)=>{const m=Math.trunc(nOpt(a,i,0,c));if(m!=0&&m!=1)throw E.val;return m?fold:s=>s};
const back=s=>s.split('').reverse().join('');
/* TEXTBEFORE and TEXTAFTER: the place of one delimiter, counted from the end with a minus. With match_end the end of the text is one more
   (counted from the end: its beginning) */
const around=after=>(a,c)=>{const s=str(scalar(a[0](),c)),ds=a[1]?delims(a[1],c):[''],n=Math.trunc(nOpt(a,2,1,c)),cs=caseOf(a,3,c),end=Math.trunc(nOpt(a,4,0,c));if(end!=0&&end!=1)throw E.val;if(!n)throw E.val;if(s==='')return'';if(Math.abs(n)>s.length)throw E.val;work(c,s.length*ds.length/16);
 const N=s.length,k=Math.abs(n);let at;if(ds.includes(''))at=n>0?[0,0]:[N,N];else{const l=n>0?cuts(cs(s),ds.map(cs),k):cuts(back(cs(s)),ds.map(d=>back(cs(d))),k).map(([p,q])=>[N-q,N-p]);at=l[k-1];if(!at&&end&&l.length==k-1)at=n>0?[N,N]:[0,0]}
 if(!at)return given(a,5)?scalar(a[5](),c):E.na;return after?s.slice(at[1]):s.slice(0,at[0])};
def('TEXTBEFORE','TEXTBEFORE(text, mark, [which], [any case], [to the end], [if none]): what stands before a mark; which: 2 the second, -1 the last; such as TEXTBEFORE(A2,"@")',around(false));
def('TEXTAFTER','TEXTAFTER(text, mark, [which], [any case], [to the end], [if none]): what stands after a mark; which: 2 the second, -1 the last; such as TEXTAFTER(A2," ",-1)',around(true));
def('TEXTSPLIT','TEXTSPLIT(text, column mark, [row mark], [leave out empty], [any case], [fill]): a text cut at each mark, side by side or below each other; such as TEXTSPLIT(A2,", ") or TEXTSPLIT(A2,,";")',(a,c)=>{
 const cd=given(a,1)?delims(a[1],c):null,rd=given(a,2)?delims(a[2],c):null;if(!cd&&!rd||cd&&cd.includes('')||rd&&rd.includes(''))throw E.val;const ig=given(a,3)&&bool(scalar(a[3](),c)),cs=caseOf(a,4,c),pad=padOf(a,5,c);
 const split=(s,ds)=>{if(!ds)return[s];work(c,s.length*ds.length/16);const o=[];let i=0;for(const[p,q]of cuts(cs(s),ds.map(cs),Infinity)){o.push(s.slice(i,p));i=q}o.push(s.slice(i));return ig?o.filter(x=>x!==''):o};
 const table=v=>{const o=split(str(v),rd).map(r=>split(r,cd)).filter(r=>r.length);if(!o.length)throw E.calc;return o},t=a[0]();
 /* of a list of texts: the first piece of each, as Excel */if(wide(t)){if(!c.am)throw AGAIN;return each([t],c,x=>table(x)[0][0])}
 const o=table(scalar(t,c)),C=o.reduce((n,r)=>Math.max(n,r.length),0);room(o.length*C,c,FILLMAX);return{arr:o.map(r=>r.length<C?[...r,...Array(C-r.length).fill(pad)]:r)}});
/* ---- trends, statistics, distributions and tests (1.6.5: plan-1.6.5 Part 17, item 6) ---- */
/* the older names give the same: each has the help under its own name. text begins with the bracket */
const both=(names,text,f)=>names.split(',').forEach(n=>def(n,n+text,f));
const arg=(a,i,c)=>num(scalar(a[i](),c)),whole=(a,i,c)=>Math.trunc(arg(a,i,c)),yes=(a,i,d,c)=>given(a,i)?bool(scalar(a[i](),c)):d;
/* the mean, and the sum of the squares of what is left; numbers that are all the same leave 0, whatever rounding says */
const meanOf=l=>{let s=0;for(const x of l)s+=x;const m=s/l.length;let r=0;for(const x of l)r+=x-m;return isFinite(r)?m+r/l.length:m};
const flatLine=l=>{for(let i=1;i<l.length;i++)if(l[i]!==l[0])return false;return true};
const devs=l=>{const m=meanOf(l);if(flatLine(l))return[l[0],0];let s=0;for(const x of l)s+=(x-m)*(x-m);return[m,s]};
/* two lists side by side, read in the same order: the pairs where both are numbers. Another count of cells is #N/A */
const twin=(a,c)=>{const g=grid(a[0](),c),h=grid(a[1](),c),x=[],y=[];if(g.R*g.C!=h.R*h.C)throw E.na;work(c,g.m.length*(g.m[0]||[]).length*20);for(const m of[g.m,h.m])for(const w of m)for(const v of w)if(isE(v))throw v;
 g.m.forEach((w,i)=>w.forEach((v,j)=>{if(typeof v!='number')return;const k=i*g.C+j,u=(h.m[Math.floor(k/h.C)]||[])[k%h.C];if(typeof u=='number'){x.push(v);y.push(u)}}));return[x,y]};
/* a: known y, known x */
const line=(a,c,least=2)=>{const[y,x]=twin(a,c),n=x.length;if(!n)throw E.na;const[my,syy]=devs(y),[mx,sxx]=devs(x);if(n<least)throw E.div;let sxy=0;for(let i=0;i<n;i++)sxy+=(x[i]-mx)*(y[i]-my);return{n,mx,my,sxx,syy,sxy}};
const slopeOf=l=>{if(!l.sxx)throw E.div;return l.sxy/l.sxx};
const correl=(l)=>{if(!l.sxx||!l.syy)throw E.div;return Math.max(-1,Math.min(1,l.sxy/Math.sqrt(l.sxx)/Math.sqrt(l.syy)))};
def('CORREL','CORREL(array1, array2): the correlation',(a,c)=>{const p=twin(a,c);if(p[0].length<2)throw E.div;return correl(line([()=>({arr:[p[0]]}),()=>({arr:[p[1]]})],c))});
def('PEARSON','PEARSON(array1, array2): the correlation, from -1 to 1 (as CORREL)',(a,c)=>correl(line(a,c)));
def('RSQ','RSQ(known_y, known_x): how well a straight line fits, from 0 to 1 (the square of the correlation)',(a,c)=>correl(line(a,c))**2);
def('SLOPE','SLOPE(known_y, known_x): how steep the straight line through the points is',(a,c)=>slopeOf(line(a,c)));
def('INTERCEPT','INTERCEPT(known_y, known_x): where the straight line through the points is at x = 0',(a,c)=>{const l=line(a,c);return l.my-slopeOf(l)*l.mx});
def('STEYX','STEYX(known_y, known_x): how far the points lie from their straight line (its standard error)',(a,c)=>{const l=line(a,c,3),b=slopeOf(l);return Math.sqrt(Math.max(0,l.syy-b*l.sxy)/(l.n-2))});
both('FORECAST.LINEAR,FORECAST','(x, known_y, known_x): what the straight line through the points gives at x, such as next month\'s figure',(a,c)=>{const x=arg(a,0,c),l=line(a.slice(1),c);return l.my+slopeOf(l)*(x-l.mx)});
both('COVARIANCE.P,COVAR','(array1, array2): the covariance of a population',(a,c)=>{const p=twin(a,c);if(!p[0].length)throw E.div;const[x,y]=p,m=meanOf(x),n=meanOf(y);return x.reduce((s,v,i)=>s+(v-m)*(y[i]-n),0)/x.length});
def('COVARIANCE.S','COVARIANCE.S(array1, array2): the covariance of a sample',(a,c)=>{const p=twin(a,c);if(p[0].length<2)throw E.div;const[x,y]=p,m=meanOf(x),n=meanOf(y);return x.reduce((s,v,i)=>s+(v-m)*(y[i]-n),0)/(x.length-1)});
/* a list every cell of which is a number, as LINEST and those with it want: an empty cell or a text is #VALUE! */
const solid=(v,c)=>{const g=grid(v,c);if(g.m.length<g.R||(g.m[0]||[]).length<g.C)throw E.val;for(const w of g.m)for(const x of w){if(isE(x))throw x;if(typeof x!='number')throw E.val}return g};
/* known y and x as columns: xs, one for each variable; way: the variables stand beside each other ('col'), below each other ('row'), or there is one, of y's shape */
const known=(a,c)=>{const g=solid(a[0](),c),y=g.m.flat(),n=y.length;if(!given(a,1))return{g,y,xs:[y.map((_,i)=>i+1)],way:'one'};const h=solid(a[1](),c);
 if(h.R==g.R&&h.C==g.C)return{g,y,xs:[h.m.flat()],way:'one'};if(g.C==1&&h.R==g.R)return{g,y,xs:Array.from({length:h.C},(_,j)=>h.m.map(w=>w[j])),way:'col'};if(g.R==1&&h.C==g.C)return{g,y,xs:h.m,way:'row'};throw E.ref};
/* least squares, by making each column stand at right angles to those before it (twice, which keeps the digits). A column that says nothing the others do not is
   left out: 0, with an error of 0, as Excel does it */
 function fit(y,xs,free,c){const n=y.length,k=xs.length;if(n*(k+1)*(k+1)>2e8)throw E.num;work(c,n*(k+1)*(k+1)*2);
 const dot=(u,v)=>{let s=0;for(let i=0;i<n;i++)s+=u[i]*v[i];return s},len=u=>Math.sqrt(dot(u,u)),mid=u=>{const m=free?meanOf(u):0,v=Float64Array.from(u,x=>x-m);if(free){const r=meanOf(v);for(let i=0;i<n;i++)v[i]-=r}return[m,v]},off=(v,q)=>{const d=dot(v,q);for(let i=0;i<n;i++)v[i]-=d*q[i];return d};
 const[my,yc]=mid(y),mx=[],Q=[],R=[],use=[];for(let j=0;j<k;j++){const[m,v]=mid(xs[j]);mx.push(m);if(free&&flatLine(xs[j]))continue;const was=len(v),r=Q.map(()=>0);for(let t=0;t<2;t++)Q.forEach((q,i)=>{r[i]+=off(v,q)});const d=len(v);if(!isFinite(d))throw E.num;if(!(d>1e-12*was+2.3e-16*len(xs[j])))continue;for(let i=0;i<n;i++)v[i]/=d;r.push(d);Q.push(v);R.push(r);use.push(j)}
 const p=Q.length,tot=len(yc),e=Float64Array.from(yc),d=Q.map(()=>0);for(let t=0;t<2;t++)Q.forEach((q,i)=>{d[i]+=off(e,q)});if(!isFinite(tot))throw E.num;
 const df=n-p-(free?1:0);let rest=len(e);if(df<=0||free&&flatLine(y)||rest<=1e-13*tot+4e-16*len(y))rest=0;
 /* R m = d, and the rows of R's inverse for the errors */const m=Array(p),inv=[];for(let i=p-1;i>=0;i--){let s=d[i];for(let j=i+1;j<p;j++)s-=R[j][i]*m[j];m[i]=s/R[i][i]}
 for(let i=0;i<p;i++){const w=Array(p).fill(0);w[i]=1/R[i][i];for(let j=i+1;j<p;j++){let s=0;for(let t=i;t<j;t++)s-=w[t]*R[j][t];w[j]=s/R[j][j]}inv.push(w)}
 const M=Array(k).fill(0),S=Array(k).fill(0),rss=rest*rest,reg=free&&flatLine(y)?0:d.reduce((s,x)=>s+x*x,0),sey=df>0?Math.sqrt(rss/df):0;use.forEach((j,i)=>{M[j]=m[i];S[j]=sey*Math.sqrt(inv[i].reduce((s,x)=>s+x*x,0))});
 let q=0;for(let t=0;t<p;t++){let s=0;for(let i=0;i<=t;i++)s+=mx[use[i]]*inv[i][t];q+=s*s}
 return{m:M,b:free?my-M.reduce((s,x,j)=>s+x*mx[j],0):0,at:x=>my+M.reduce((s,t,j)=>s+t*(x(j)-mx[j]),0),se:S,seb:free?sey*Math.sqrt(1/n+q):E.na,r2:reg+rss?reg/(reg+rss):1,sey,F:rss&&p?reg/p/(rss/df):E.num,df,reg,rss}}
const logs=y=>y.map(v=>{if(v<=0)throw E.num;return Math.log(v)});
const estimate=log=>(a,c)=>{const{y,xs}=known(a,c),r=fit(log?logs(y):y,xs,yes(a,2,true,c),c),to=x=>log?chk(Math.exp(x)):x,o=[[...r.m.map(to).reverse(),to(r.b)]];
 if(yes(a,3,false,c)){const w=xs.length+1,row=l=>[...l,...Array(w-l.length).fill(E.na)];o.push([...r.se.slice().reverse(),r.seb],row([r.r2,r.sey]),row([r.F,r.df]),row([r.reg,r.rss]))}return{arr:o}};
def('LINEST','LINEST(known_y, [known_x], [constant], [statistics]): the straight line through the points, y = mx + b, as m and b side by side; statistics TRUE: how good it is, in five rows',estimate(false));
def('LOGEST','LOGEST(known_y, [known_x], [constant], [statistics]): the growth curve through the points, y = b*m^x, as m and b side by side',estimate(true));
const follow=log=>(a,c)=>{const{g,y,xs,way}=known(a,c),r=fit(log?logs(y):y,xs,yes(a,3,true,c),c),v=x=>{const t=r.at(x);return chk(log?Math.exp(t):t)};
 if(!given(a,2)){const l=y.map((_,i)=>v(j=>xs[j][i]));return{arr:g.m.map((w,i)=>w.map((_,j)=>l[i*g.C+j]))}}const h=solid(a[2](),c),k=xs.length;work(c,h.R*h.C*4);
 if(way=='one')return{arr:h.m.map(w=>w.map(x=>v(()=>x)))};if((way=='col'?h.C:h.R)!=k)throw E.ref;return{arr:way=='col'?h.m.map(w=>[v(j=>w[j])]):[h.m[0].map((_,i)=>v(j=>h.m[j][i]))]}};
def('TREND','TREND(known_y, [known_x], [new_x], [constant]): the straight line through the points, worked out at each new x; such as TREND(B2:B13,A2:A13,A14:A16)',follow(false));
def('GROWTH','GROWTH(known_y, [known_x], [new_x], [constant]): the growth curve through the points, worked out at each new x',follow(true));
def('FREQUENCY','FREQUENCY(data, limits): how many numbers lie up to each limit, one below the other; the last is how many lie above them all',(a,c)=>{const l=flat([a[0]],c),b=flat([a[1]],c),o=Array(b.length+1).fill(0),ix=b.map((_,i)=>i).sort((i,j)=>b[i]-b[j]||i-j).filter((i,t,s)=>!t||b[s[t-1]]!==b[i]);work(c,(l.length+b.length)*20);
 for(const x of l){let lo=0,hi=ix.length;while(lo<hi){const m=(lo+hi)>>1;if(b[ix[m]]>=x)hi=m;else lo=m+1}o[lo<ix.length?ix[lo]:b.length]++}return{arr:o.map(x=>[x])}});
/* the most common numbers, in the order in which they first stand in the list (Excel's MODE gives the first of them) */
const modes=l=>{const m=new Map();for(const x of l)m.set(x,(m.get(x)||0)+1);let k=1;for(const v of m.values())if(v>k)k=v;if(k<2)throw E.na;return[...m].filter(x=>x[1]==k).map(x=>x[0])};
def('MODE,MODE.SNGL','MODE(number1, …): the most common value',(a,c)=>modes(again(flat(a,c),c))[0]);
def('MODE.MULT','MODE.MULT(number1, …): the most common values, one below the other when several are equally common',(a,c)=>({arr:modes(again(flat(a,c),c)).map(x=>[x])}));
def('GEOMEAN','GEOMEAN(number1, …): the geometric mean, such as the average of growth factors',(a,c)=>{const l=flat(a,c);if(!l.length||l.some(x=>x<=0))throw E.num;return Math.exp(meanOf(l.map(Math.log)))});
def('HARMEAN','HARMEAN(number1, …): the harmonic mean, such as the average speed over equal distances',(a,c)=>{const l=flat(a,c);if(!l.length||l.some(x=>x<=0))throw E.num;return 1/meanOf(l.map(x=>1/x))});
def('TRIMMEAN','TRIMMEAN(range, part): the mean without the largest and smallest values; part 0.2 leaves out a tenth at each end',(a,c)=>{const l=sorted(a[0],c),p=arg(a,1,c);if(!l.length||p<0||p>=1)throw E.num;work(c,l.length*2);const k=Math.floor(l.length*p/2+1e-9);return meanOf(l.slice(k,l.length-k))});
def('AVEDEV','AVEDEV(number1, …): how far the numbers lie from their mean, on average',(a,c)=>{const l=flat(a,c);if(!l.length)throw E.num;const m=devs(l)[0];return l.reduce((s,x)=>s+Math.abs(x-m),0)/l.length});
def('DEVSQ','DEVSQ(number1, …): the sum of the squares of the distances from the mean',(a,c)=>{const l=flat(a,c);if(!l.length)throw E.num;return devs(l)[1]});
const shape=(a,c,least,pop,p)=>{const l=flat(a,c),n=l.length;if(n<least)throw E.div;const[m,s]=devs(l),d=Math.sqrt(s/(pop?n:n-1));if(!d)throw E.div;return[n,l.reduce((t,x)=>t+Math.pow((x-m)/d,p),0)]};
def('SKEW','SKEW(number1, …): how lopsided the numbers are; above 0 there is a long tail of large ones (a sample)',(a,c)=>{const[n,s]=shape(a,c,3,0,3);return n/(n-1)/(n-2)*s});
def('SKEW.P','SKEW.P(number1, …): how lopsided the numbers of a population are',(a,c)=>{const[n,s]=shape(a,c,3,1,3);return s/n});
def('KURT','KURT(number1, …): how much the numbers are gathered in the middle and the tails; 0 is a normal distribution',(a,c)=>{const[n,s]=shape(a,c,4,0,4);return n*(n+1)/((n-1)*(n-2)*(n-3))*s-3*(n-1)*(n-1)/((n-2)*(n-3))});
def('STANDARDIZE','STANDARDIZE(x, mean, standard_dev): how many standard deviations x lies from the mean',(a,c)=>{const x=arg(a,0,c),m=arg(a,1,c),s=arg(a,2,c);if(s<=0)throw E.num;return(x-m)/s});
const spreadA=(s,r)=>(a,c)=>{const v=variance(flat(a,c,{a:1}),s);return r?Math.sqrt(v):v};
def('STDEVA','STDEVA(value1, …): the standard deviation of a sample, text and FALSE counted as 0, TRUE as 1',spreadA(1,1));def('STDEVPA','STDEVPA(value1, …): of a population, text and FALSE counted as 0, TRUE as 1',spreadA(0,1));
def('VARA','VARA(value1, …): the variance of a sample, text and FALSE counted as 0, TRUE as 1',spreadA(1,0));def('VARPA','VARPA(value1, …): the variance of a population, text and FALSE counted as 0, TRUE as 1',spreadA(0,0));
/* the share of the list below x, cut to so many digits (never rounded up); between two values, in proportion */
const share=exc=>(a,c)=>{const l=sorted(a[0],c),x=arg(a,1,c),d=Math.trunc(nOpt(a,2,3,c)),n=l.length;if(!n||d<1)throw E.num;if(x<l[0]||x>l[n-1])throw E.na;let lo=0,hi=n;while(lo<hi){const m=(lo+hi)>>1;if(l[m]>=x)hi=m;else lo=m+1}
 const p=l[lo]===x?lo:lo-1+(x-l[lo-1])/(l[lo]-l[lo-1]),v=exc?(p+1)/(n+1):n>1?p/(n-1):1;if(d>14)return v;const f=Math.pow(10,d);return Math.floor(v*f*(1+4e-16)+1e-12)/f};
both('PERCENTRANK.INC,PERCENTRANK','(range, x, [digits]): where x stands in the list, from 0 (the smallest) to 1 (the largest)',share(false));
def('PERCENTRANK.EXC','PERCENTRANK.EXC(range, x, [digits]): where x stands in the list, between 0 and 1 with neither reached',share(true));
def('PERCENTILE.EXC','PERCENTILE.EXC(range, k): the value at that fraction, between 0 and 1 with neither reached',(a,c)=>pexc(sorted(a[0],c),arg(a,1,c)));
def('QUARTILE.EXC','QUARTILE.EXC(range, quart): 1 to 3, by PERCENTILE.EXC',(a,c)=>pexc(sorted(a[0],c),whole(a,1,c)/4));
/* -- how likely: by C. Loader's way of working out such numbers without losing digits (Fast and Accurate Computation of Binomial Probabilities, 2000), and
      continued fractions for the sums. More than TURNS steps is #NUM! -- */
const TURNS=1e5,LN2PI=Math.log(2*Math.PI),ROOT2PI=Math.sqrt(2*Math.PI);
/* what Stirling's formula for n! leaves over: ln(n!) - ln(√(2πn)(n/e)^n) */
const stir=n=>{let s=0;while(n<16){s+=(n+.5)*Math.log1p(1/n)-1;n++}const q=1/(n*n);return s+(1/12-(1/360-(1/1260-(1/1680-(1/1188-691/360360*q)*q)*q)*q)*q)/n};
/* x ln(x/m) + m - x */
const dev0=(x,m)=>{if(Math.abs(x-m)<.1*(x+m)){const v=(x-m)/(x+m);let s=(x-m)*v,e=2*x*v;for(let j=1;j<1000;j++){e*=v*v;const t=s+e/(2*j+1);if(t==s)return t;s=t}}return x*Math.log(x/m)+m-x};
const pois=(k,m)=>!m?+!k:!k?Math.exp(-m):Math.exp(-stir(k)-dev0(k,m)-.5*(LN2PI+Math.log(k)));
const bin=(k,n,p,q,j=n-k)=>!p?+!k:!q?+(k==n):!k?Math.exp(p<.1?n*Math.log1p(-p):n*Math.log(q)):k==n?Math.exp(q<.1?n*Math.log1p(-q):n*Math.log(p)):Math.exp(stir(n)-stir(k)-stir(j)-dev0(k,n*p)-dev0(j,n*q)-.5*(LN2PI+Math.log(k)+Math.log(j/n)));
/* a continued fraction b0 + a1/(b1 + a2/(b2 + …)) by Lentz's way: part(i) gives [ai, bi] */
const lentz=(b0,part,c)=>{const T=1e-300;let f=b0||T,C=f,D=0;for(let i=1;i<=TURNS;i++){const[a,b]=part(i);D=b+a*D||T;C=b+a/C||T;D=1/D;const d=C*D;f*=d;if(Math.abs(d-1)<2.3e-16){work(c,i);return f}if(i>50&&Math.abs(d-1)<1e-15){work(c,i);return f}}work(c,TURNS);throw E.num};
/* the incomplete gamma function: [below x, above x] */
 function gam(a,x,c){if(x<=0)return[0,1];if(x==Infinity)return[1,0];const d=pois(a,x);if(x<a+1){let s=1,t=1,i=1;for(;t>s*1e-17;i++){if(i>TURNS){work(c,i);throw E.num}t*=x/(a+i);s+=t}work(c,i);const p=d*s;return[p,1-p]}
 const q=d*a/lentz(x+1-a,i=>[-i*(i-a),x+2*i+1-a],c);return[1-q,q]}
/* the incomplete beta function up to x; y is 1-x, given so that no digits are lost (the fraction of Didonato and Morris, 1992, which keeps them for large a too) */
 function beta(a,b,x,y,c){if(x<=0)return 0;if(y<=0)return 1;const l=a*y-b*x;if(l<0)return 1-beta(b,a,y,x,c);const h=bin(a,a+b,x,y,b)*a*b/(a+b);if(!h)return 0;const k=1+1/a;
 return h/lentz((l+1)/k,n=>{const w=n*(b-n)*x,s=a+2*n-1,e=a/s,p=1+(n-1)/a;return[p*(p+b/a)*e*e*w*x,n+w/s+(1+n/a)/(k+2*n/a)*(l+1+n*(1+y))]},c)}
/* the normal distribution: above z (z not below 0), below z, its curve, and the z that has p below it */
const normUp=(z,c)=>gam(.5,z*z/2,c)[1]/2,normLow=(z,c)=>z<0?normUp(-z,c):1-normUp(z,c),bell=z=>Math.exp(-z*z/2)/ROOT2PI;
 function normInv(p,c){if(!(p>0&&p<1))throw E.num;if(p==.5)return 0;if(p>.5)return-normInv(1-p,c);const t=Math.sqrt(-2*Math.log(p));let z=t-(2.515517+t*(.802853+t*.010328))/(1+t*(1.432788+t*(.189269+t*.001308)));for(let i=0;i<8;i++){const f=bell(z);if(!f)break;const u=(normUp(Math.max(0,z),c)-p)/f,d=u/(1-z*u/2);z+=d;if(Math.abs(d)<=1e-15*z)break}return-z}
/* Student's t: beyond t on both sides, its curve, and the t with p beyond it on both sides */
const tCurve=(t,n,by=0)=>{const q=t*t/n,l=q>1e15?Math.log(Math.abs(t))-Math.log(n)/2:Math.log1p(q)/2;return Math.exp(stir((n+1)/2)-stir(n/2)-dev0(n/2,(n+1)/2)-n*l-l+by)/ROOT2PI};
/* far out what is left goes down as a power of t */
const t2=(t,n,c)=>{t=Math.abs(t);const q=t*t/n;return q>1e17?2/n*tCurve(t,n,Math.log(t)):beta(n/2,.5,1/(1+q),q/(1+q),c)};
 function t2Inv(p,n,c){if(!(p>0&&p<=1))throw E.num;if(p==1)return 0;/* begun near the answer: by the normal distribution, by the far tail where that is further out */
 const z=-normInv(p/2,c),far=Math.exp((Math.log(2*tCurve(1,n,0)/n)+(n+1)/2*Math.log1p(1/n)+(n+1)/2*Math.log(n)-Math.log(p))/n);let lo=0,hi=Infinity,t=n>4&&z<n?z+(z*z*z+z)/4/n:Math.max(z,far<1e300?far:0);
 for(let i=0;i<400;i++){const v=t2(t,n,c);if(v>p)lo=t;else hi=t;/* Newton on the scale of ln p, or by halves (doubled while there is no upper bound) where that leaves the bounds; its error is squared at each step */
  let u=t+v*Math.log(v/p)/(2*tCurve(t,n));const newton=u>lo&&u<hi;if(!newton)u=hi==Infinity?t*2:(lo+hi)/2;if(u>1e300)throw E.num;if(newton&&Math.abs(u-t)<=1e-9*t||hi<Infinity&&hi-lo<=1e-15*hi)return u;t=u}return t}
const free1=(a,i,c)=>{const n=whole(a,i,c);if(n<1)throw E.num;return n},sd=(a,i,c)=>{const s=arg(a,i,c);if(s<=0)throw E.num;return s},cumul=(a,i,c)=>bool(scalar(a[i](),c));
both('NORM.DIST,NORMDIST','(x, mean, standard_dev, up_to): the normal distribution; up_to TRUE: the chance of x or less, FALSE: the height of the curve',(a,c)=>{const x=arg(a,0,c),m=arg(a,1,c),s=sd(a,2,c),z=(x-m)/s;return cumul(a,3,c)?normLow(z,c):bell(z)/s});
both('NORM.INV,NORMINV','(probability, mean, standard_dev): the value with that chance of being at or below it',(a,c)=>{const p=arg(a,0,c),m=arg(a,1,c),s=sd(a,2,c);return m+s*normInv(p,c)});
def('NORM.S.DIST','NORM.S.DIST(z, up_to): the normal distribution with mean 0 and standard deviation 1; up_to TRUE: the chance of z or less, FALSE: the height of the curve',(a,c)=>{const z=arg(a,0,c);return cumul(a,1,c)?normLow(z,c):bell(z)});
def('NORMSDIST','NORMSDIST(z): the chance of z or less, with mean 0 and standard deviation 1',(a,c)=>normLow(arg(a,0,c),c));
both('NORM.S.INV,NORMSINV','(probability): the z with that chance of being at or below it',(a,c)=>normInv(arg(a,0,c),c));
def('T.DIST','T.DIST(x, degrees_of_freedom, up_to): Student\'s t; up_to TRUE: the chance of x or less, FALSE: the height of the curve',(a,c)=>{const x=arg(a,0,c),n=free1(a,1,c);if(!cumul(a,2,c))return tCurve(x,n);const p=t2(x,n,c)/2;return x>0?1-p:p});
def('T.DIST.RT','T.DIST.RT(x, degrees_of_freedom): Student\'s t, the chance of more than x',(a,c)=>{const x=arg(a,0,c),p=t2(x,free1(a,1,c),c)/2;return x>0?p:1-p});
def('T.DIST.2T','T.DIST.2T(x, degrees_of_freedom): Student\'s t, the chance of being further from 0 than x on either side',(a,c)=>{const x=arg(a,0,c),n=free1(a,1,c);if(x<0)throw E.num;return t2(x,n,c)});
def('TDIST','TDIST(x, degrees_of_freedom, sides): Student\'s t, the chance of more than x (sides 1), or of being further from 0 than x (sides 2)',(a,c)=>{const x=arg(a,0,c),n=free1(a,1,c),s=whole(a,2,c);if(x<0||s!=1&&s!=2)throw E.num;return t2(x,n,c)*s/2});
def('T.INV','T.INV(probability, degrees_of_freedom): the t with that chance of being at or below it',(a,c)=>{const p=arg(a,0,c),n=free1(a,1,c);if(!(p>0&&p<1))throw E.num;return p<.5?-t2Inv(2*p,n,c):t2Inv(2*(1-p),n,c)});
both('T.INV.2T,TINV','(probability, degrees_of_freedom): the t with that chance of being further from 0, on either side',(a,c)=>t2Inv(arg(a,0,c),free1(a,1,c),c));
both('BINOM.DIST,BINOMDIST','(successes, trials, probability, up_to): the chance of that many successes, or with up_to TRUE of that many or fewer',(a,c)=>{const k=whole(a,0,c),n=whole(a,1,c),p=arg(a,2,c);if(k<0||k>n||p<0||p>1)throw E.num;return!cumul(a,3,c)?bin(k,n,p,1-p):k==n?1:beta(n-k,k+1,1-p,p,c)});
both('POISSON.DIST,POISSON','(count, mean, up_to): the chance of that many events where mean are expected, or with up_to TRUE of that many or fewer',(a,c)=>{const k=whole(a,0,c),m=arg(a,1,c);if(k<0||m<0)throw E.num;return cumul(a,2,c)?gam(k+1,m,c)[1]:pois(k,m)});
both('EXPON.DIST,EXPONDIST','(x, rate, up_to): how long until the next event; up_to TRUE: the chance of x or less, FALSE: the height of the curve',(a,c)=>{const x=arg(a,0,c),l=arg(a,1,c);if(x<0||l<=0)throw E.num;return cumul(a,2,c)?-Math.expm1(-l*x):l*Math.exp(-l*x)});
both('CHISQ.TEST,CHITEST','(actual, expected): how likely it is that counts differ this much from the expected ones by chance alone',(a,c)=>{const g=grid(a[0](),c),h=grid(a[1](),c);if(g.R!=h.R||g.C!=h.C||g.R*g.C<2)throw E.na;let s=0;for(let i=0;i<Math.max(g.m.length,h.m.length);i++)for(let j=0;j<Math.max((g.m[i]||[]).length,(h.m[i]||[]).length);j++){const x=(g.m[i]||[])[j],e=(h.m[i]||[])[j];if(isE(x))throw x;if(isE(e))throw e;if(typeof x!='number'||typeof e!='number')continue;if(!e)throw E.div;if(e<0)throw E.num;s+=(x-e)*(x-e)/e}
 return gam((g.R>1&&g.C>1?(g.R-1)*(g.C-1):g.R*g.C-1)/2,s/2,c)[1]});
both('F.TEST,FTEST','(array1, array2): how likely it is that two lists differ this much in their spread by chance alone',(a,c)=>{const v=[0,1].map(i=>{const l=flat([a[i]],c),n=l.length;if(n<2)throw E.div;const s=devs(l)[1]/(n-1);if(!s)throw E.div;return[s,n-1]}),[[s,m],[t,n]]=v,w=m*s+n*t,p=beta(n/2,m/2,n*t/w,m*s/w,c),q=beta(m/2,n/2,m*s/w,n*t/w,c);return Math.min(1,2*Math.min(p,q))});
both('T.TEST,TTEST','(array1, array2, sides, kind): how likely it is that two lists differ this much in their mean by chance alone; kind 1: pairs, 2: the same spread, 3: another spread',(a,c)=>{const s=whole(a,2,c),k=whole(a,3,c);if(s!=1&&s!=2||k<1||k>3)throw E.num;let t,n;
 if(k==1){const[x,y]=twin(a,c),d=x.map((v,i)=>v-y[i]);n=d.length-1;if(n<1)throw E.div;const[m,q]=devs(d);if(!q)throw E.div;t=m/Math.sqrt(q/n/(n+1))}
 else{const x=flat([a[0]],c),y=flat([a[1]],c),p=x.length,q=y.length;if(p<2||q<2)throw E.div;const[m,u]=devs(x),[o,v]=devs(y);if(!(u+v))throw E.div;if(k==2){n=p+q-2;t=(m-o)/Math.sqrt((u+v)/n*(1/p+1/q))}else{const e=u/(p-1)/p,f=v/(q-1)/q;n=(e+f)*(e+f)/(e*e/(p-1)+f*f/(q-1));t=(m-o)/Math.sqrt(e+f)}}return t2(t,n,c)*s/2});
both('Z.TEST,ZTEST','(range, x, [sigma]): how likely a mean as high as the list\'s is if the true mean is x; sigma: the known standard deviation',(a,c)=>{const l=flat([a[0]],c),x=arg(a,1,c),n=l.length;if(!n)throw E.na;const[m,q]=devs(l);let s;if(given(a,2))s=sd(a,2,c);else{if(n<2||!q)throw E.div;s=Math.sqrt(q/(n-1))}return normLow(-(m-x)/(s/Math.sqrt(n)),c)});
both('CONFIDENCE.NORM,CONFIDENCE','(alpha, standard_dev, size): how far the true mean may lie from the mean of a sample; alpha 0.05 for 95 % certainty',(a,c)=>{const p=arg(a,0,c),s=sd(a,1,c),n=whole(a,2,c);if(!(p>0&&p<1)||n<1)throw E.num;return-normInv(p/2,c)*s/Math.sqrt(n)});
def('CONFIDENCE.T','CONFIDENCE.T(alpha, standard_dev, size): as CONFIDENCE.NORM, by Student\'s t, for a small sample whose spread is only known from itself',(a,c)=>{const p=arg(a,0,c),s=sd(a,1,c),n=whole(a,2,c);if(!(p>0&&p<1)||n<1)throw E.num;if(n==1)throw E.div;return t2Inv(p,n-1,c)*s/Math.sqrt(n)});
/* ---- more of maths, units and number systems (1.6.5: plan-1.6.5 Part 17, item 8, its first half) ---- */
const FAR27=134217728,ang=f=>n1(x=>{if(Math.abs(x)>=FAR27)throw E.num;return chk(f(x))}),over=(f,x)=>{const d=f(x);if(!d)throw E.div;return 1/d},inside=(ok,f)=>n1(x=>{if(!ok(x))throw E.num;return chk(f(x))});
def('SINH','SINH(number): the hyperbolic sine',n1(x=>chk(Math.sinh(x))));def('COSH','COSH(number): the hyperbolic cosine',n1(x=>chk(Math.cosh(x))));def('TANH','TANH(number): the hyperbolic tangent',n1(Math.tanh));
def('ASINH','ASINH(number): the number whose hyperbolic sine this is',n1(Math.asinh));def('ACOSH','ACOSH(number): the number whose hyperbolic cosine this is (1 or more)',inside(x=>x>=1,Math.acosh));def('ATANH','ATANH(number): the number whose hyperbolic tangent this is (between -1 and 1)',inside(x=>x>-1&&x<1,Math.atanh));
def('SEC','SEC(angle in radians): the secant, 1/COS',ang(x=>over(Math.cos,x)));def('CSC','CSC(angle in radians): the cosecant, 1/SIN',ang(x=>over(Math.sin,x)));def('COT','COT(angle in radians): the cotangent, 1/TAN',ang(x=>over(Math.tan,x)));
def('SECH','SECH(number): the hyperbolic secant',ang(x=>1/Math.cosh(x)));def('CSCH','CSCH(number): the hyperbolic cosecant',ang(x=>over(Math.sinh,x)));def('COTH','COTH(number): the hyperbolic cotangent',ang(x=>over(Math.tanh,x)));
def('ACOT','ACOT(number): the angle whose cotangent this is, from 0 to π',n1(x=>!x?Math.PI/2:x>0?Math.atan(1/x):Math.PI+Math.atan(1/x)));def('ACOTH','ACOTH(number): the number whose hyperbolic cotangent this is (above 1 or below -1)',inside(x=>Math.abs(x)>1,x=>Math.atanh(1/x)));
def('SQRTPI','SQRTPI(number): the square root of number times π',inside(x=>x>=0,x=>Math.sqrt(x)*Math.sqrt(Math.PI)));
/* how many ways to choose k of n. Past the largest number after about a thousand steps, however large n is */
const comb=(n,k)=>{k=Math.min(k,n-k);let r=1;for(let i=1;i<=k;i++){r=r<1e290?r*(n-k+i)/i:r/i*(n-k+i);if(r>1.79e308)throw E.num}return r<=9e15?Math.round(r):r};
const two=f=>(a,c)=>{const n=whole(a,0,c),k=whole(a,1,c);if(n<0||k<0)throw E.num;return chk(f(n,k))};
def('COMBIN','COMBIN(number, chosen): in how many ways so many can be chosen from a number of things, whatever their order',two((n,k)=>{if(k>n)throw E.num;return comb(n,k)}));
def('COMBINA','COMBINA(number, chosen): as COMBIN, when each thing may be chosen more than once',two((n,k)=>{if(k>n)throw E.num;return!k?1:comb(n+k-1,k)}));
def('PERMUT','PERMUT(number, chosen): in how many ways so many can be chosen from a number of things and put in order',two((n,k)=>{if(!n||k>n)throw E.num;let r=1;for(let i=0;i<k&&r<Infinity;i++)r*=n-i;return r}));
def('PERMUTATIONA','PERMUTATIONA(number, chosen): as PERMUT, when each thing may be chosen more than once',two((n,k)=>Math.pow(n,k)));
def('FACTDOUBLE','FACTDOUBLE(number): number × (number-2) × (number-4) × …',n1(x=>{x=Math.trunc(x);if(x<0||x>300)throw E.num;let r=1;for(;x>1;x-=2)r*=x;return r}));
def('MULTINOMIAL','MULTINOMIAL(number1, …): in how many ways things can be shared out in groups of these sizes',(a,c)=>{let s=0,r=1;for(let x of flat(a,c)){x=Math.trunc(x);if(x<0)throw E.num;s+=x;if(x)r=chk(r*comb(s,x))}work(c,s?1e3:1);return r});
def('SERIESSUM','SERIESSUM(x, n, m, coefficients): a power series: the first coefficient times x^n, the next times x^(n+m), and so on',(a,c)=>{const x=arg(a,0,c),n=arg(a,1,c),m=arg(a,2,c),l=vals(a[3],c);work(c,l.length*4);let s=0;l.forEach((v,i)=>{if(isE(v))throw v;if(typeof v=='string'||typeof v=='boolean')throw E.val;if(v)s+=v*Math.pow(x,n+i*m)});return chk(s)});
const pairSum=f=>(a,c)=>{const[x,y]=twin(a,c);let s=0;for(let i=0;i<x.length;i++)s+=f(x[i],y[i]);return chk(s)};
def('SUMX2MY2','SUMX2MY2(array_x, array_y): the sum of x² - y² over matching cells',pairSum((x,y)=>x*x-y*y));def('SUMX2PY2','SUMX2PY2(array_x, array_y): the sum of x² + y² over matching cells',pairSum((x,y)=>x*x+y*y));def('SUMXMY2','SUMXMY2(array_x, array_y): the sum of the squares of the differences of matching cells',pairSum((x,y)=>(x-y)*(x-y)));
/* to a multiple of m. A division that comes out whole but for the last digit is whole: 0.3/0.1 */
const toUp=(x,m)=>{const q=x/m,r=Math.round(q);return(Math.abs(q-r)<=1e-12+4e-16*Math.abs(q)?r:Math.ceil(q))*m||0},toDown=(x,m)=>{const q=x/m,r=Math.round(q);return(Math.abs(q-r)<=1e-12+4e-16*Math.abs(q)?r:Math.floor(q))*m||0};
const signs=(x,m)=>{if(x>0&&m<0)throw E.num},multiple=(f,g)=>(a,c)=>{const x=arg(a,0,c),m=Math.abs(nOpt(a,1,1,c));return!m?0:chk((g&&x<0&&nOpt(a,2,0,c)?g:f)(x,m))};
def('CEILING','CEILING(number, significance): rounds up to a multiple',(a,c)=>{const x=arg(a,0,c),m=nOpt(a,1,1,c);signs(x,m);return m?chk(toUp(x,m)):0});
def('FLOOR','FLOOR(number, significance): rounds down to a multiple',(a,c)=>{const x=arg(a,0,c),m=nOpt(a,1,1,c);if(!m)throw E.div;signs(x,m);return chk(toDown(x,m))});
def('CEILING.MATH','CEILING.MATH(number, significance, mode): rounds up to a multiple; mode 1: a number below 0 away from 0',multiple(toUp,toDown));
def('FLOOR.MATH','FLOOR.MATH(number, significance, mode): rounds down to a multiple; mode 1: a number below 0 towards 0',multiple(toDown,toUp));
both('CEILING.PRECISE,ISO.CEILING','(number, [significance]): rounds up to a multiple, whatever the signs',multiple(toUp));def('FLOOR.PRECISE','FLOOR.PRECISE(number, [significance]): rounds down to a multiple, whatever the signs',multiple(toDown));
/* -- matrices: every cell a number. A step that leaves only what rounding made (beside the size of what was added up) leaves 0, so a matrix without an inverse is seen as one -- */
const CUBE=1e8,square=(a,c)=>{const g=solid(a[0](),c);if(g.R!=g.C)throw E.val;if(g.R**3>CUBE)throw E.num;work(c,g.R**3/4);return g.m.map(w=>Float64Array.from(w))};
 function solve(A,B){/* A made a triangle, its rows changed over, B along with it. Gives the determinant */const abs=Math.abs,n=A.length,S=A.map(w=>w.map(abs)),tiny=n*2.3e-16;let d=1;for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(abs(A[i][k])>abs(A[p][k]))p=i;if(!A[p][k])return 0;if(p!=k){for(const M of[A,S,B])if(M)[M[k],M[p]]=[M[p],M[k]];d=-d}const a=A[k],b=B&&B[k];d*=a[k];
  for(let i=k+1;i<n;i++){const w=A[i],s=S[i],f=w[k]/a[k];if(!f)continue;for(let j=k+1;j<n;j++){const t=f*a[j],x=w[j]-t,y=s[j]+=t<0?-t:t;w[j]=x<=tiny*y&&-x<=tiny*y?0:x}w[k]=0;if(B){const o=B[i];for(let j=0;j<n;j++)o[j]-=f*b[j]}}}return d}
def('MMULT','MMULT(array1, array2): the product of two matrices; array1 has as many columns as array2 has rows',(a,c)=>{const g=solid(a[0](),c),h=solid(a[1](),c);if(g.C!=h.R)throw E.val;if(g.R*g.C*h.C>CUBE||g.R*h.C>FILLMAX)throw E.num;work(c,g.R*g.C*h.C/4);return{arr:g.m.map(w=>{const o=Array(h.C).fill(0);for(let k=0;k<g.C;k++){const x=w[k],r=h.m[k];if(x)for(let j=0;j<h.C;j++)o[j]+=x*r[j]}return o.map(chk)})}});
def('MDETERM','MDETERM(array): the determinant of a square matrix',(a,c)=>{const m=square(a,c),all=m.every(w=>w.every(Number.isInteger)),d=chk(solve(m)),r=Math.round(d);/* of whole numbers it is a whole number */return all&&Math.abs(d)<1e12&&Math.abs(d-r)<.01?r||0:d});
def('MINVERSE','MINVERSE(array): the inverse of a square matrix; #NUM! when it has none',(a,c)=>{const A=square(a,c),n=A.length,B=A.map((w,i)=>Float64Array.from(w,(x,j)=>+(i==j)));solve(A,B);for(let k=n-1;k>=0;k--){const w=A[k],o=B[k];if(!w[k])throw E.num;for(let i=k+1;i<n;i++){const f=w[i],r=B[i];if(f)for(let j=0;j<n;j++)o[j]-=f*r[j]}for(let j=0;j<n;j++)o[j]/=w[k]}return{arr:B.map(w=>Array.from(w,x=>chk(x)||0))}});
def('MUNIT','MUNIT(size): the unit matrix, with 1 on its diagonal and 0 elsewhere',(a,c)=>{const n=whole(a,0,c);if(n<1)throw E.val;if(n*n>FILLMAX)throw E.num;work(c,n*n);return{arr:Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i==j)))}});
/* -- number systems. In the ten digits of base 2, 8 and 16 the first half of all numbers are those from 0 up, the second half those below 0 -- */
const digits=(a,i,c)=>{const v=scalar(a[i](),c);if(isE(v))throw v;if(typeof v=='boolean')throw E.val;if(v==null)return'';if(typeof v!='number')return str(v);if(!Number.isInteger(v))throw E.num;return String(v)};
const HALF={2:512,8:2**29,16:2**39},ONLY={2:/^[01]{0,10}$/,8:/^[0-7]{0,10}$/,16:/^[0-9a-f]{0,10}$/i},BASES=[['BIN',2,'binary'],['OCT',8,'octal'],['HEX',16,'hexadecimal']];
const readBase=(a,b,c)=>{const s=digits(a,0,c);if(!ONLY[b].test(s))throw E.num;const n=s?parseInt(s,b):0;return n>=HALF[b]?n-2*HALF[b]:n};
const writeBase=(n,b,a,c)=>{if(n<-HALF[b]||n>=HALF[b])throw E.num;if(n<0)return(n+2*HALF[b]).toString(b).toUpperCase();const s=n.toString(b).toUpperCase();if(!given(a,1))return s;const k=whole(a,1,c);if(k<1||k>10||s.length>k)throw E.num;return s.padStart(k,'0')};
const AN=w=>(w[0]=='o'?'an ':'a ')+w;
for(const[p,b,w]of BASES){def(p+'2DEC',p+'2DEC(number): '+AN(w)+' number as a decimal one',(a,c)=>readBase(a,b,c));def('DEC2'+p,'DEC2'+p+'(number, [places]): a decimal number as '+AN(w)+' one; places: how many digits at least, with zeros in front',(a,c)=>writeBase(whole(a,0,c),b,a,c));
 for(const[q,d,v]of BASES)if(q!=p)def(p+'2'+q,p+'2'+q+'(number, [places]): '+AN(w)+' number as '+AN(v)+' one; places: how many digits at least, with zeros in front',(a,c)=>writeBase(readBase(a,b,c),d,a,c))}
def('BASE','BASE(number, radix, [min_length]): a number written with another base, 2 to 36, such as BASE(255,16)',(a,c)=>{const n=whole(a,0,c),b=whole(a,1,c),k=Math.trunc(nOpt(a,2,0,c));if(!(n>=0&&n<2**53)||b<2||b>36||k<0||k>255)throw E.num;return n.toString(b).toUpperCase().padStart(k,'0')});
def('DECIMAL','DECIMAL(text, radix): the number written with another base, 2 to 36, such as DECIMAL("FF",16)',(a,c)=>{const s=digits(a,0,c),b=whole(a,1,c);if(s.length>255)throw E.val;if(b<2||b>36)throw E.num;let n=0;for(const ch of s){const d=/[0-9a-z]/i.test(ch)?parseInt(ch,36):99;if(d>=b)throw E.num;n=n*b+d}return chk(n)});
const BITS=2**48,LOW=2**24,bits=(a,i,c)=>{const n=arg(a,i,c);if(!Number.isInteger(n)||n<0||n>=BITS)throw E.num;return n},bitwise=f=>(a,c)=>{const x=bits(a,0,c),y=bits(a,1,c);return f(Math.floor(x/LOW),Math.floor(y/LOW))*LOW+f(x%LOW,y%LOW)};
def('BITAND','BITAND(number1, number2): the bits that both numbers have',bitwise((x,y)=>x&y));def('BITOR','BITOR(number1, number2): the bits that either number has',bitwise((x,y)=>x|y));def('BITXOR','BITXOR(number1, number2): the bits that only one of the numbers has',bitwise((x,y)=>x^y));
const shiftBits=d=>(a,c)=>{const n=bits(a,0,c),s=whole(a,1,c)*d;if(Math.abs(s)>53)throw E.num;const r=Math.floor(n*Math.pow(2,s));if(r>=BITS)throw E.num;return r};
def('BITLSHIFT','BITLSHIFT(number, bits): the number moved left by so many bits',shiftBits(1));def('BITRSHIFT','BITRSHIFT(number, bits): the number moved right by so many bits',shiftBits(-1));
/* Roman numerals. form 1 to 4: a smaller sign may stand before one that is further above it, which is shorter: 499 is CDXCIX, LDVLIV, XDIX, VDIV, ID */
const RS='MDCLXVI',RV=[1000,500,100,50,10,5,1];
def('ROMAN','ROMAN(number, [form]): in Roman numerals, up to 3999; form 0 the usual way, 1 to 4 shorter and shorter',(a,c)=>{let n=whole(a,0,c),k=0;if(given(a,1)){const v=scalar(a[1](),c);k=typeof v=='boolean'?v?0:4:Math.trunc(num(v))}if(n<0||n>3999||k<0||k>4)throw E.val;let o='';
 for(let i=0;i<7;i+=2){const d=Math.floor(n/RV[i]);if(d%5!=4){if(d>4)o+=RS[i-1];o+=RS[i].repeat(d%5);n%=RV[i];continue}const b=d==4?i-1:i-2;let s=i;for(let t=0;t<k&&s<6&&RV[b]-RV[s+1]<=n;t++)s++;o+=RS[s]+RS[b];n-=RV[b]-RV[s]}return o});
def('ARABIC','ARABIC(text): the number a Roman numeral stands for',(a,c)=>{const v=scalar(a[0](),c);if(isE(v))throw v;if(v!=null&&typeof v!='string')throw E.val;let s=(v||'').trim().toUpperCase(),g=1;if(s.length>255)throw E.val;if(s[0]=='-'){g=-1;s=s.slice(1);if(!s)throw E.val}const l=[...s].map(ch=>{const i=RS.indexOf(ch);if(i<0)throw E.val;return RV[i]});return g*l.reduce((t,x,i)=>t+(x<l[i+1]?-x:x),0)||0});
/* the error function: twice the normal distribution's, by the incomplete gamma function */
const erf0=(x,c)=>x<1e-8?2*x/Math.sqrt(Math.PI):gam(.5,x*x,c)[0],erfc0=(x,c)=>x<1e-8?1-erf0(x,c):gam(.5,x*x,c)[1],erf1=(x,c)=>x<0?-erf0(-x,c):erf0(x,c),erfcOf=(a,c)=>{const x=arg(a,0,c);return x<0?1+erf0(-x,c):erfc0(x,c)};
 function erfPart(x,y,c){if(x<0&&y<0)return erfPart(-y,-x,c);return x>.5&&y>.5?erfc0(x,c)-erfc0(y,c):erf1(y,c)-erf1(x,c)}
def('ERF','ERF(lower, [upper]): the error function from lower to upper, or from 0 to lower',(a,c)=>{const x=arg(a,0,c);return given(a,1)?erfPart(x,arg(a,1,c),c):erf1(x,c)});def('ERF.PRECISE','ERF.PRECISE(x): the error function from 0 to x',(a,c)=>erf1(arg(a,0,c),c));
both('ERFC,ERFC.PRECISE','(x): what the error function leaves from x on: 1 - ERF(x)',erfcOf);
/* nothing is sent anywhere: it only writes a text so that it can stand in a web address (RFC 3986: letters, digits and - _ . ~ stay) */
def('ENCODEURL','ENCODEURL(text): a text written so that it can stand in a web address, such as "a b" as "a%20b"',(a,c)=>{const s=str(scalar(a[0](),c));work(c,s.length/8);let o;try{o=encodeURIComponent(s).replace(/[!'()*]/g,x=>'%'+x.charCodeAt(0).toString(16).toUpperCase())}catch(e){throw E.val}if(o.length>TEXTMAX)throw E.val;return o});
/* -- units: unit → [kind, how many of the kind's first unit, the power a prefix counts with (0: takes none)] -- */
const UNIT=new Map(),PREF={Y:1e24,Z:1e21,E:1e18,P:1e15,T:1e12,G:1e9,M:1e6,k:1e3,h:100,da:10,e:10,d:.1,c:.01,m:1e-3,u:1e-6,n:1e-9,p:1e-12,f:1e-15,a:1e-18,z:1e-21,y:1e-24},PREF2={ki:2**10,Mi:2**20,Gi:2**30,Ti:2**40,Pi:2**50,Ei:2**60,Zi:2**70,Yi:2**80};
 {const LB=453.59237,LBF=4.4482216152605,GAL=3.785411784,set=(kind,l)=>{for(const[n,f,p]of l)for(const u of n.split(' '))UNIT.set(u,[kind,f,p||0])};
 set('mass',[['g',1,1],['sg',LBF/.3048*1000],['lbm',LB],['u',1.66053906892e-24,1],['ozm',LB/16],['grain',LB/7000],['cwt shweight',LB*100],['uk_cwt lcwt hweight',LB*112],['stone',LB*14],['ton',LB*2000],['uk_ton LTON brton',LB*2240]]);
 const L=[['m',1,1],['mi',1609.344],['Nmi',1852],['in',.0254],['ft',.3048],['yd',.9144],['ang',1e-10,1],['ly',9460730472580800,1],['Picapt Pica',.0254/72]];
 set('length',[...L,['ell',1.143],['parsec pc',648000/Math.PI*149597870700,1],['pica',.0254/6],['survey_mi',6336000/3937]]);
 for(const[n,f,p]of L)for(const u of n.split(' ')){const q=p&&u!='ly';set('area',[[u+'2 '+u+'^2',f*f,q?2:0]]);set('volume',[[u+'3 '+u+'^3',f*f*f*1000,q?3:0]])}
 set('time',[['yr',31557600],['day d',86400],['hr',3600],['mn min',60],['sec s',1,1]]);set('pressure',[['Pa p',1,1],['atm at',101325,1],['mmHg',133.322387415,1],['psi',LBF/.0254/.0254],['Torr',101325/760]]);set('force',[['N',1,1],['dyn dy',1e-5,1],['lbf',LBF],['pond',.00980665,1]]);
 set('energy',[['J',1,1],['e',1e-7,1],['c',4.184,1],['cal',4.1868,1],['eV ev',1.602176634e-19,1],['HPh hh',LBF*.3048*550*3600],['Wh wh',3600,1],['flb',LBF*.3048],['BTU btu',1055.05585262]]);set('power',[['W w',1,1],['HP h',LBF*.3048*550],['PS',735.49875]]);set('magnetism',[['T',1,1],['ga',1e-4,1]]);
 set('temperature',[['C cel',1],['F fah',5/9],['K kel',1,1],['Rank',5/9],['Reau',1.25]]);
 set('volume',[['tsp',GAL/768],['tspm',.005],['tbs',GAL/256],['oz',GAL/128],['cup',GAL/16],['pt us_pt',GAL/8],['uk_pt',.56826125],['qt',GAL/4],['uk_qt',1.1365225],['gal',GAL],['uk_gal',4.54609],['l L lt',1,1],['barrel',GAL*42],['bushel',35.23907016688],['GRT regton',2831.6846592],['MTON',1132.67386368]]);
 set('area',[['uk_acre',4046.8564224],['us_acre',4840*(3600/3937)**2],['ar',100,1],['ha',1e4],['Morgen',2500]]);set('information',[['bit',1,1],['byte',8,1]]);set('speed',[['m/s m/sec',1,1],['m/h m/hr',1/3600,1],['mph',.44704],['kn',1852/3600],['admkn',6080*.3048/3600]])}
 function unitOf(s){let u=UNIT.get(s);if(u)return{k:u[0],f:u[1],u:s};for(const n of[2,1]){const p=s.slice(0,n),b=s.slice(n);u=UNIT.get(b);if(!u||!u[2])continue;if(n==2&&u[0]=='information'&&Object.hasOwn(PREF2,p))return{k:u[0],f:u[1]*PREF2[p],u:b};if(Object.hasOwn(PREF,p))return{k:u[0],f:u[1]*Math.pow(PREF[p],u[2]),u:b,p:PREF[p]}}throw E.na}
/* where each scale has the freezing point of water */
const ZERO={C:0,cel:0,F:32,fah:32,K:273.15,kel:273.15,Rank:491.67,Reau:0},neat=x=>+chk(x).toPrecision(15);
def('CONVERT','CONVERT(number, from, to): from one unit to another, such as CONVERT(5,"mi","km"), CONVERT(68,"F","C"), CONVERT(2,"cup","ml")',(a,c)=>{const x=arg(a,0,c),t=[1,2].map(i=>{const v=scalar(a[i](),c);if(isE(v))throw v;if(typeof v!='string')throw E.val;return v}),[f,g]=t.map(unitOf);if(f.k!=g.k)throw E.na;if(t[0]==t[1])return x;
 if(f.k!='temperature')return neat(x*(f.f/g.f)||0);const y=x*(f.p||1),a0=ZERO[f.u],b0=ZERO[g.u],r=UNIT.get(f.u)[1]/UNIT.get(g.u)[1],abs=n=>n>200;return neat((abs(a0)&&abs(b0)?y*r:(y-a0)*r+b0)/(g.p||1))});
/* ---- a list with headings asked like a database: DSUM(A5:E11,"Profit",A1:F3) (1.6.5: plan-1.6.5 Part 17, item 8b) ----
   Microsoft's pages on DSUM, DGET, DAVERAGE and "Filter by using advanced criteria". The conditions are a small table: conditions in one row
   are all met, one of the rows is enough, a row without any lets every record through. A text is met by what begins with it ("Dav": Davolio),
   ="=Dav" by that text alone. A formula under a heading the list does not have is worked out for each record: it is written for the first one,
   and its references without $ move down with the records. Any other condition under such a heading is a slip of the pen: #VALUE!, not 0. */
const DBF=new Set('DSUM,DAVERAGE,DCOUNT,DCOUNTA,DGET,DMAX,DMIN,DPRODUCT,DSTDEV,DSTDEVP,DVAR,DVARP'.split(','));
/* the formula n for the record i rows down. What no reference without $ is in stays as it is, worked out once (memo) */
const POSF=new Set(['ROW','COLUMN','CELL','SHEET','RAND','RANDBETWEEN','RANDARRAY','OFFSET','INDIRECT','INFO','NOW','TODAY']);
const dbFixed=n=>{if(!n||typeof n!='object')return true;if(n.fix!==undefined)return n.fix;let k=!(n.t=='loc'||n.t=='bind'||n.t=='call'||n.t=='name'||n.t=='spill'||n.t=='fn'&&(n.sp||POSF.has(n.f)||!F[n.f]));
 if(n.t=='ref')k=/\$\d/.test(n.a);if(n.t=='rng')k=[n.a,n.b].every(x=>!/\d/.test(x)||/\$\d/.test(x));for(const x of n.args||[])k=dbFixed(x)&&k;k=dbFixed(n.l)&&k;k=dbFixed(n.r)&&k;if(n.a&&typeof n.a=='object')k=dbFixed(n.a)&&k;return n.fix=k};
 function dbShift(n,i,c){if(!n||typeof n!='object')return n;if(dbFixed(n)){if(n.t!='fn'&&n.t!='bin')return n;let m=c.memo.get(n);if(!m)c.memo.set(n,m={t:'memo',a:n});return m}
 if(n.t=='ref'||n.t=='rng'){const g=rangeOf(n,c);if(!g)return n;let r0=g.r0,r1=g.r1;if(n.t=='ref')r0=r1=r0+i;else{const m=x=>{const q=/(\$?)(\d+)$/.exec(x);return+q[2]-1+(q[1]?0:i)},x=m(n.a),y=m(n.b);r0=Math.min(x,y);r1=Math.max(x,y)}return{...n,_g:r1<MAXR?{r0,c0:g.c0,r1,c1:g.c1}:null}}
 const o={...n,z:0};if(n.args)o.args=n.args.map(x=>dbShift(x,i,c));if(n.l)o.l=dbShift(n.l,i,c);if(n.r&&typeof n.r=='object')o.r=dbShift(n.r,i,c);if(n.a&&typeof n.a=='object')o.a=dbShift(n.a,i,c);return o}
/* a condition that is a value */
 function dbCrit(v){if(isE(v))throw v;if(typeof v!='string'||/^[<>=]/.test(v)||critNum(v)!=null)return crit(v);return glob(v+'*')}
/* does it hold a formula among its conditions? That may read cells the call itself does not name */
 function dbOpen(n,s,byName){const q=n.args[2];if(!q||q.t!='ref'&&q.t!='rng')return true;const g=rangeOf(q,{sheetByName:byName,sheet:s});if(!g)return false;const any=x=>!!x&&x.f!=null;if((g.r1-g.r0+1)*(g.c1-g.c0+1)>g.s.cells.size){for(const[k,x]of g.s.cells)if(any(x)){const r=Math.floor(k/MAXC),c=k%MAXC;if(r>g.r0&&r<=g.r1&&c>=g.c0&&c<=g.c1)return true}return false}
 for(let r=g.r0+1;r<=g.r1;r++)for(let c=g.c0;c<=g.c1;c++)if(any(g.s.cells.get(r*MAXC+c)))return true;return false}
/* what the records that meet the conditions hold in the field: {v: their values}, or with no field asked for {n: how many they are} */
 function dbRead(a,c0,all){if(a.length!=3)throw E.val;const c=c0.bud?c0:{...c0,am:1,bud:{n:0},mm:new Map()},d=a[0](),q=a[2]();if(!d||!d.rg||!q||!q.rg)throw E.val;
 const D=grid(d,c),Q=grid(q,c),key=v=>v==null||isE(v)?null:fold(str(v)),heads=D.m[0].map(key),find=t=>t==null||t===''?-1:heads.indexOf(t);if(D.R<2||Q.R<2)throw E.val;
 const f=scalar(a[1](),c0);let at=-1;if(isE(f))throw f;if(f==null){if(!all)throw E.val}else if(typeof f=='string'){at=find(fold(f));if(at<0)throw E.val}else{at=Math.trunc(num(f))-1;if(!(at>=0&&at<D.C))throw E.val}
 const g=q.rg,heads2=Q.m[0].map(v=>find(key(v))),rows=[];
 for(let i=1;i<Q.m.length;i++){const l=[];for(let j=0;j<Q.m[i].length;j++){const v=Q.m[i][j];/* nothing, or a formula that gives an empty text: no condition */if(v==null||v==='')continue;const h=heads2[j];if(h>=0){l.push({h,f:dbCrit(v)});continue}
   const x=g.s.cells.get((g.r0+i)*MAXC+g.c0+j);if(x&&x.f!=null&&typeof v!='string'){const n=x.ast||parse(x.f.slice(1)),cx={...c,sheet:g.s,r:g.r0+i,c:g.c0+j,env:null,fl:null,cell:null,memo:new Map()},z=sizeOf(n);l.push({t:k=>{work(c,20+z*8);let y;try{y=scalar(ev(dbShift(n,k,cx),cx),cx)}catch(e){if(!isE(e)||c.bud.n>WORK)throw e;return false}return y===true||typeof y=='number'&&y!=0}});continue}
   if(typeof v=='boolean'||typeof v=='number'){l.push({t:()=>!!v});continue}throw isE(v)?v:E.val}
  rows.push(l)}
 /* a row of the conditions below all that is used is an empty one */if(Q.m.length<Q.R)rows.push([]);
 const meets=(r,i)=>rows.some(l=>l.every(p=>{if(p.t)return p.t(i);const v=r[p.h];return!isE(v)&&p.f(v??null)}));work(c,D.m.length*rows.reduce((s,l)=>s+1+l.length,0)*4);
 const o=[];let n=0;for(let i=1;i<D.m.length;i++)if(meets(D.m[i],i-1)){n++;if(at>=0)o.push(D.m[i][at]??null)}
 /* empty records below all that is used are records too, where they are counted */if(at<0&&D.R>D.m.length&&rows.some(l=>l.every(p=>!p.t&&p.f(null))))n+=D.R-D.m.length;return at<0?{n}:{v:o,n}}
const dbNums=(a,c)=>dbRead(a,c).v.filter(v=>{if(isE(v))throw v;return typeof v=='number'});
{const T='(list, field, conditions): ',H='. The list has headings in its first row; field is a heading in quotes or a column\'s number; the conditions are a heading with what is wanted below it, such as >10';
def('DSUM','DSUM'+T+'the sum of a column for the records that meet the conditions'+H,(a,c)=>dbNums(a,c).reduce((s,x)=>s+x,0));
def('DAVERAGE','DAVERAGE'+T+'the mean of a column for the records that meet the conditions'+H,(a,c)=>{const n=dbNums(a,c);if(!n.length)throw E.div;return n.reduce((s,x)=>s+x,0)/n.length});
def('DCOUNT','DCOUNT(list, [field], conditions): how many of the records that meet the conditions have a number in that column, or how many records there are'+H,(a,c)=>{const r=dbRead(a,c,1);return r.v?r.v.filter(v=>typeof v=='number').length:r.n});
def('DCOUNTA','DCOUNTA(list, [field], conditions): how many of the records that meet the conditions have anything in that column, or how many records there are'+H,(a,c)=>{const r=dbRead(a,c,1);return r.v?r.v.filter(v=>v!=null).length:r.n});
def('DGET','DGET'+T+'the one value of a column for the record that meets the conditions; #VALUE! if there is none, #NUM! if there are several'+H,(a,c)=>{const{v}=dbRead(a,c);if(!v.length)throw E.val;if(v.length>1)throw E.num;return v[0]});
def('DMAX','DMAX'+T+'the largest of a column for the records that meet the conditions'+H,(a,c)=>{const n=dbNums(a,c);return n.length?most(n):0});
def('DMIN','DMIN'+T+'the smallest of a column for the records that meet the conditions'+H,(a,c)=>{const n=dbNums(a,c);return n.length?least(n):0});
def('DPRODUCT','DPRODUCT'+T+'the numbers of a column multiplied, for the records that meet the conditions'+H,(a,c)=>{const n=dbNums(a,c);return n.length?chk(n.reduce((s,x)=>s*x,1)):0});
def('DSTDEV','DSTDEV'+T+'the standard deviation of a column, the records that meet the conditions being a sample'+H,(a,c)=>Math.sqrt(variance(dbNums(a,c),1)));
def('DSTDEVP','DSTDEVP'+T+'the standard deviation of a column, the records that meet the conditions being all there are'+H,(a,c)=>Math.sqrt(variance(dbNums(a,c),0)));
def('DVAR','DVAR'+T+'the variance of a column, the records that meet the conditions being a sample'+H,(a,c)=>variance(dbNums(a,c),1));
def('DVARP','DVARP'+T+'the variance of a column, the records that meet the conditions being all there are'+H,(a,c)=>variance(dbNums(a,c),0))}
/* ---- what a cell, a sheet and the workbook are ----
   What only the window knows comes from book.host, if there is one: path() gives {dir: the folder with its last separator, name} or null, origin() the first cell in view, os a text */
const host=(c,k)=>{const h=c.book.host,f=h&&h[k];return typeof f=='function'?f():f};
/* [Book.xlsx]Sheet2!A1, as CELL("address") writes it: without the name when it is this workbook's own */
 function ownBook(t,book){const p=book&&book.host&&book.host.path&&book.host.path(),b=p&&'['+p.name+']',i=t[0]=="'"?1:0;return b&&t.slice(i,i+b.length).toUpperCase()==b.toUpperCase()?t.slice(0,i)+t.slice(i+b.length):t}
/* Excel's short codes for number formats (the table on Microsoft's page for CELL) */
 function fmtCode(f){const p=String(f||'').replace(/"[^"]*"|\\.|_.|\*./g,'').split(';'),pos=p[0],red=/\[(black|blue|cyan|green|magenta|red|white|yellow|colou?r ?\d+)\]/i.test(p[1]||''),par=pos.includes('('),money=/\[\$[^\]-]|[$€£¥₹₩₽]/.test(pos),t=pos.replace(/\[([hms]+)\]/gi,'$1').replace(/\[[^\]]*\]/g,''),low=t.toLowerCase();let o='G';
 if(/general|@/.test(low)||!/[0#?ymdhs]/.test(low));
 else if(/e[+-]0/.test(low)||!/[ymdhs]/.test(low)){const d=(/\.([0#?]+)/.exec(t)||['',''])[1].length;if(!/\?.*\/|\/.*\?/.test(t))o=(/e[+-]0/.test(low)?'S':t.includes('%')?'P':money?'C':/[0#],[0#]/.test(t)?',':'F')+d}
 else{const y=low.includes('y'),d=low.includes('d'),w=/mmm/.test(low),ap=/am\/pm|a\/p/.test(low),h=/h/.test(low),x=low.replace(/am\/pm|a\/p/,''),mo=/m/.test(x.replace(/h+:?m+|m+:?s+/g,''));if(y||d||mo)o=y&&d?w?'D1':'D4':d?w?'D2':'D5':y&&mo?'D3':'G';else if(h)o=x.includes('s')?ap?'D6':'D8':ap?'D7':'D9'}
 return{o:o+(red?'-':'')+(par?'()':''),red,par}}
const CELLI={address:(g,s,c)=>{const t='$'+colName(g.c0)+'$'+(g.r0+1);if(s===c.sheet)return t;const p=host(c,'path'),n=(p?'['+p.name+']':'')+s.name;return(/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(s.name)&&(!p||/^[\p{L}\p{N}_.]+$/u.test(p.name))&&!parseA1(s.name)?n:"'"+n.replace(/'/g,"''")+"'")+'!'+t},
 col:g=>g.c0+1,row:g=>g.r0+1,color:(g,s,c,x)=>+fmtCode(x.nf).red,parentheses:(g,s,c,x)=>+fmtCode(x.nf).par,format:(g,s,c,x)=>fmtCode(x.nf).o,
 contents:(g,s,c)=>c.value(s,g.r0,g.c0)??0,type:(g,s,c)=>{const v=c.value(s,g.r0,g.c0);return v==null?'b':typeof v=='string'?'l':'v'},
 prefix:(g,s,c,x)=>typeof c.value(s,g.r0,g.c0)!='string'?'':({right:'"',center:'^',fill:'\\'})[x.ha]||"'",protect:()=>1,
 filename:(g,s,c)=>{const p=host(c,'path');return p?p.dir+'['+p.name+']'+s.name:''},
 width:(g,s)=>{const w=s.hc&&s.hc[g.c0]?0:(s.cw||{})[g.c0];return{arr:[[Math.max(0,Math.round(((w??80)-5)/7)),w==null]]}}};
def('CELL','CELL(what, [cell]): something about a cell: "address", "row", "col", "contents", "type" (b empty, l a text, v anything else), "format", "color", "parentheses", "prefix", "protect", "width" (and whether it is the usual one), or "filename", the file and its sheet',(a,c)=>{const k=str(scalar(a[0](),c)).toLowerCase(),f=Object.hasOwn(CELLI,k)&&CELLI[k];if(!f||a.length>2)throw E.val;let g={s:c.sheet,r0:c.r,c0:c.c};if(a[1]&&!a[1].blank){const v=a[1]();if(!v||!v.rg)throw E.val;g=v.rg}
 const v=f(g,g.s,c,(g.s.cells.get(g.r0*MAXC+g.c0)||{}).st||{});if(isE(v))throw v;return v});
def('INFO','INFO(what): something about where the workbook is open: "directory", its folder; "numfile", how many sheets; "origin", the first cell in view; "osversion", "system", "release", "recalc"',(a,c)=>{switch(str(scalar(a[0](),c)).toLowerCase()){
 case'directory':{const p=host(c,'path');return p?p.dir:''}case'numfile':return c.book.sheets.length;case'origin':{const p=host(c,'origin')||[0,0];return'$A:$'+colName(p[1])+'$'+(p[0]+1)}case'osversion':return host(c,'os')||'Rudolf OS';case'recalc':return'Automatic';
 /* the Excel whose functions these are, so that a workbook that asks "is this at least 12?" goes on */case'release':return'16.0';case'system':return'LINUX';case'memavail':case'memused':case'totmem':throw E.na}throw E.val});
def('SHEET','SHEET([name or cell]): the number of a sheet, hidden ones counted: the formula\'s own, or that of a name in quotes or of a cell',(a,c)=>{if(a.length>1)throw E.val;const l=c.book.sheets;let s=c.sheet;if(a.length&&!a[0].blank){const v=a[0]();if(v&&v.rg)s=v.rg.s;else{s=c.sheetByName(str(scalar(v,c)));if(!s)throw E.na}}return l.indexOf(s)+1});
def('SHEETS','SHEETS([reference]): how many sheets the workbook has, hidden ones counted, or a reference reaches',(a,c)=>{if(a.length>1)throw E.val;if(!a.length||a[0].blank)return c.book.sheets.length;const v=a[0]();if(!v||!v.rg)throw E.val;return 1});
def('AREAS','AREAS(reference): how many ranges it is made of, such as AREAS((A1:B2,D4)), with a bracket of its own around them',()=>{throw E.val});
def('ISREF','ISREF(value): TRUE if it is a cell or a range',()=>{throw E.val});
/* ---- lists worked through value by value: SUMPRODUCT((A2:A9="east")*B2:B9), LOOKUP(2,1/(A2:A9<>""),A2:A9) ----
   An operator, or a function where LIFT says it wants one value, given a range works on each of its cells and gives as many
   results: always inside the functions of AM, and in any formula that needs it (1.6.5, Part 17 item 3). */
const AM=new Set(['SUMPRODUCT','AGGREGATE','LOOKUP']);
const LIFT={};'ABS,SIGN,SQRT,INT,TRUNC,ROUND,ROUNDUP,ROUNDDOWN,MROUND,CEILING,CEILING.MATH,FLOOR,FLOOR.MATH,MOD,QUOTIENT,POWER,EXP,LN,LOG,LOG10,SIN,COS,TAN,ASIN,ACOS,ATAN,ATAN2,RADIANS,DEGREES,EVEN,ODD,FACT,NOT,ISBLANK,ISNUMBER,ISTEXT,ISNONTEXT,ISLOGICAL,ISERROR,ISERR,ISNA,ISEVEN,ISODD,LEFT,RIGHT,MID,LEN,LOWER,UPPER,PROPER,TRIM,CLEAN,FIND,SEARCH,SUBSTITUTE,REPLACE,REPT,EXACT,VALUE,CHAR,CODE,UNICHAR,UNICODE,NUMBERVALUE,TEXT,FIXED,DATE,TIME,YEAR,MONTH,DAY,HOUR,MINUTE,SECOND,WEEKDAY,WEEKNUM,ISOWEEKNUM,EDATE,EOMONTH,DATEDIF,DAYS,DAYS360,YEARFRAC,DATEVALUE,TIMEVALUE'.split(',').forEach(n=>LIFT[n]=()=>true);
'DOLLAR,ADDRESS,RANDBETWEEN,HYPERLINK,PMT,IPMT,PPMT,CUMIPMT,CUMPRINC,FV,PV,NPER,RATE,EFFECT,NOMINAL,RRI,PDURATION,SLN,SYD,DB,DDB,VDB,DOLLARDE,DOLLARFR,ERROR.TYPE,SINH,COSH,TANH,ASINH,ACOSH,ATANH,SEC,CSC,COT,SECH,CSCH,COTH,ACOT,ACOTH,SQRTPI,COMBIN,COMBINA,PERMUT,PERMUTATIONA,FACTDOUBLE,CEILING.PRECISE,ISO.CEILING,FLOOR.PRECISE,MUNIT,BIN2DEC,BIN2OCT,BIN2HEX,OCT2DEC,OCT2BIN,OCT2HEX,HEX2DEC,HEX2BIN,HEX2OCT,DEC2BIN,DEC2OCT,DEC2HEX,BASE,DECIMAL,BITAND,BITOR,BITXOR,BITLSHIFT,BITRSHIFT,ROMAN,ARABIC,ERF,ERF.PRECISE,ERFC,ERFC.PRECISE,ENCODEURL,CONVERT,STANDARDIZE,NORM.DIST,NORMDIST,NORM.INV,NORMINV,NORM.S.DIST,NORMSDIST,NORM.S.INV,NORMSINV,T.DIST,T.DIST.RT,T.DIST.2T,TDIST,T.INV,T.INV.2T,TINV,BINOM.DIST,BINOMDIST,POISSON.DIST,POISSON,EXPON.DIST,EXPONDIST,CONFIDENCE.NORM,CONFIDENCE,CONFIDENCE.T'.split(',').forEach(n=>LIFT[n]=()=>true);'NETWORKDAYS,WORKDAY,NETWORKDAYS.INTL,WORKDAY.INTL'.split(',').forEach(n=>LIFT[n]=i=>i<2);LIFT.VLOOKUP=LIFT.HLOOKUP=i=>i==0||i==2;LIFT.INDEX=i=>i==1||i==2;LIFT.TEXTBEFORE=LIFT.TEXTAFTER=i=>i!=1;LIFT.AGGREGATE=i=>i<2;LIFT.SERIESSUM=i=>i<3;
'MATCH,XMATCH,XLOOKUP,LOOKUP,RANK,RANK.EQ,RANK.AVG,NPV,XNPV,SUBTOTAL,FORECAST,FORECAST.LINEAR'.split(',').forEach(n=>LIFT[n]=i=>i==0);'COUNTIF,SUMIF,AVERAGEIF,LARGE,SMALL,PERCENTILE,PERCENTILE.INC,QUARTILE,QUARTILE.INC,IRR,PERCENTILE.EXC,QUARTILE.EXC,TRIMMEAN'.split(',').forEach(n=>LIFT[n]=i=>i==1);'PERCENTRANK,PERCENTRANK.INC,PERCENTRANK.EXC,Z.TEST,ZTEST'.split(',').forEach(n=>LIFT[n]=i=>i>0);LIFT['T.TEST']=LIFT.TTEST=i=>i>1;LIFT.XIRR=i=>i==2;LIFT.MIRR=i=>i>0;LIFT.COUNTIFS=i=>i%2==1;'SUMIFS,AVERAGEIFS,MAXIFS,MINIFS'.split(',').forEach(n=>LIFT[n]=i=>i>0&&i%2==0);
DBF.forEach(n=>LIFT[n]=i=>i==1);LIFT.CELL=LIFT.INFO=i=>i==0;
/* these choose: only what is chosen is worked out, unless what they go by is a list */
const PICK={IFS:i=>i%2==0,SWITCH:i=>i==0||i%2==1,CHOOSE:i=>i==0};
const wide=v=>!!v&&(v.rg?v.rg.r1>v.rg.r0||v.rg.c1>v.rg.c0:v.arr?v.arr.length>1||(v.arr[0]||[]).length>1:false);
/* no formula may hang the window: what one array formula walks is counted, and past the limit it is #NUM! */
const WORK=2.5e7,work=(c,n)=>{if(c.bud&&(c.bud.n+=n)>WORK)throw E.num};
/* a value as rows: m, with its real size R by C (rows and columns below and right of everything on the sheet are not in m) */
 function grid(v,c){if(v&&v.arr)return{m:v.arr,R:v.R||v.arr.length,C:v.C||(v.arr[0]||[]).length};if(!v||!v.rg){if(v&&v.lam)throw E.calc;return{m:[[v]],R:1,C:1}}const g=v.rg,s=g.s,R=g.r1-g.r0+1,C=g.c1-g.c0+1;let r1=g.r1,c1=g.c1;
 if(R>5000||C>500){let x=c.mm&&c.mm.get(s);if(!x){x={r:0,c:0};for(const k of s.cells.keys()){x.r=Math.max(x.r,Math.floor(k/MAXC));x.c=Math.max(x.c,k%MAXC)}if(c.mm)c.mm.set(s,x)}r1=Math.min(r1,Math.max(g.r0,x.r));c1=Math.min(c1,Math.max(g.c0,x.c))}
 if((r1-g.r0+1)*(c1-g.c0+1)>5e6)throw E.num;work(c,(r1-g.r0+1)*(c1-g.c0+1));const m=[];for(let r=g.r0;r<=r1;r++){const w=[];for(let q=g.c0;q<=c1;q++)w.push(c.value(s,r,q));m.push(w)}return{m,R,C}}
/* fn on the matching values of several lists; one row or one column goes with every row or column of the others */
 function each(vs,c,fn){const gs=vs.map(v=>grid(v,c)),size=(k,l)=>[Math.max(...gs.map(g=>g[k])),Math.max(...gs.map(g=>g[k]>1?l(g):1))],[R,rows]=size('R',g=>g.m.length),[C,cols]=size('C',g=>(g.m[0]||[]).length);if(rows*cols>5e6)throw E.num;work(c,rows*cols*8);
 const at=(g,i,j)=>{if(g.R==1)i=0;if(g.C==1)j=0;return i>=g.R||j>=g.C?E.na:(g.m[i]||[])[j]??null},m=[];for(let i=0;i<rows;i++){const w=[];for(let j=0;j<cols;j++){let v;try{v=fn(...gs.map(g=>at(g,i,j)));if(v&&v.lam)v=E.calc}catch(e){if(!isE(e)||c.bud&&c.bud.n>WORK)throw e;v=e}w.push(v)}m.push(w)}return{arr:m,R,C}}
 function lifted(n,f,args,c){const val=a=>{try{return a()}catch(e){if(isE(e))return e;throw e}},give=v=>()=>{if(isE(v))throw v;return v};
 if(n.f=='IF'||n.f=='IFERROR'||n.f=='IFNA'){const t=val(args[0]);if(!wide(t))return f([give(t),...args.slice(1)],c);const o=args.slice(1).map(val);
  return n.f=='IF'?each([t,o.length?o[0]:true,o.length>1?o[1]:false],c,(t,x,y)=>bool(t)?x:y):each([t,o[0]??null],c,(t,x)=>isE(t)&&(n.f=='IFERROR'||t.e=='#N/A')?x:t)}
 if(PICK[n.f]){const k=args.map((a,i)=>PICK[n.f](i)?val(a):null);if(!k.some(wide))return f(args,c);return each(args.map(val),c,(...x)=>scalar(f(x.map(give),c),c))}
  const L=LIFT[n.f],vs=args.map((a,i)=>L(i)&&!a.blank?val(a):undefined),at=vs.map((v,i)=>wide(v)?i:-1).filter(i=>i>=0),once=a=>{let v,done=false;const f=()=>{if(!done){v=val(a);done=true}if(isE(v))throw v;return v};f.blank=a.blank;return f};
 const as=args.map((a,i)=>vs[i]===undefined?once(a):give(vs[i]));if(!at.length)return f(as,c);return each(at.map(i=>vs[i]),c,(...x)=>{const z=as.slice();at.forEach((i,k)=>{z[i]=give(x[k])});const o=f(z,c);/* XLOOKUP of a list: the first column of each row found, as Excel */return n.f=='XLOOKUP'&&o&&o.arr?o.arr[0][0]:scalar(o,c)})}
 function binOp(o,l,r){if(isE(l))throw l;if(isE(r))throw r;
  switch(o){case'+':return chk(num(l)+num(r));case'-':return chk(num(l)-num(r));case'*':return chk(num(l)*num(r));case'/':{const d=num(r);if(d==0)throw E.div;return chk(num(l)/d)}case'^':return chk(Math.pow(num(l),num(r)));case'&':return str(l)+str(r);
   default:{const d=cmpVals(l,r);return{'=':d==0,'<>':d!=0,'<':d<0,'>':d>0,'<=':d<=0,'>=':d>=0}[o]}}}
/* ---- evaluation ---- */
 function ev(n,ctx){switch(n.t){
 case'num':return n.v;case'str':return n.v;case'bool':return n.v;case'err':return ERR(n.v);case'blank':return null;case'loc':return local(n,ctx);case'call':return callOf(n,ctx);
 case'arr':return{arr:n.v};
 /* a part of a condition's formula that is the same for every record (dbShift) */case'memo':{if(!n.has){n.v=orErr(()=>ev(n.a,ctx),ctx);n.has=1}return n.v}
 case'ref':case'rng':{const g=rangeOf(n,ctx);if(!g)throw E.ref;return{rg:g}}
 case'one':return own(ev(n.a,ctx),ctx);
 case'spill':{const g=rangeOf(n.a,ctx);if(!g)throw E.ref;const k=g.r0*MAXC+g.c0,v=ctx.value(g.s,g.r0,g.c0),x=g.s.cells.get(k);if(!x||x.f==null)throw E.ref;const b=areaOf(x);if(b)return{rg:{s:g.s,...b}};if(big(x.ar)){return{rg:{s:g.s,r0:g.r0,c0:g.c0,r1:g.r0+x.ar.h-1,c1:g.c0+x.ar.w-1}}}if(isE(v))throw v;if(x.dyn)return{rg:g};throw E.ref}
 case'name':{const nm=ctx.names&&ctx.names[n.v];if(!nm)throw E.name;return ev(nm.ast||(nm.ast=parse(nm.ref)),Object.assign({},ctx,{sheet:ctx.sheetByName(nm.sheet)||ctx.sheet,env:null}))}
 case'un':{if(ctx.am){const v=ev(n.a,ctx);if(wide(v))return each([v],ctx,x=>n.o=='-'?-num(x):num(x))||0}const v=num(scalar(ev(n.a,ctx),ctx));return n.o=='-'?-v:v}
 case'pct':if(ctx.am){const v=ev(n.a,ctx);if(wide(v))return each([v],ctx,x=>num(x)/100)}return num(scalar(ev(n.a,ctx),ctx))/100;
 case'fn':{if(n.sp)return special(n,ctx);const f=F[n.f];if(!f)return callOf(n,ctx);if(!ctx.am&&AM.has(n.f))ctx={...ctx,am:1,bud:{n:0},mm:new Map()};const args=n.args.map(x=>{const th=()=>{const v=ev(x,ctx);if(isE(v))throw v;return v};th.blank=x.t=='blank';return th});if(ctx.fl)return kfn(n,f,args,ctx);return ctx.am?call(n,f,args,ctx):f(args,ctx)}
 case'bin':{const x=ev(n.l,ctx),y=ev(n.r,ctx);if(ctx.am&&(wide(x)||wide(y)))return each([x,y],ctx,(l,r)=>binOp(n.o,l,r));return binOp(n.o,scalar(x,ctx),scalar(y,ctx))}}
 throw E.val}
const call=(n,f,args,ctx)=>ctx.am&&args.length&&(LIFT[n.f]||PICK[n.f]||n.f=='IF'||n.f=='IFERROR'||n.f=='IFNA')?lifted(n,f,args,ctx):f(args,ctx);
/* ---- LET, LAMBDA and the functions that take one (1.6.5: plan-1.6.5 Part 17, item 4) ----
   The parser has told the names apart: {t:'loc'} is one that LET or LAMBDA around it gives, {t:'bind'} the place where it is
   given, {t:'call'} a function's value called. ctx.env is the chain of names in reach: {n: name, v: value, up}. A value is
   anything ev gives (a range stays one, so ROWS, COUNTIF and SUBTOTAL work on it), an error too, which is one only where it
   is used. A function's value is {lam:{ps, body, env, cx}}, or {lam:{eta: a function of the engine}}; alone in a cell it is #CALC!.
   Nothing runs for ever: a call costs what its formula is long (work), calls go DEEP deep, a text has TEXTMAX characters. */
const DEEP=400,ROOT={n:''},OMIT={omit:1};
const checked=v=>{if(typeof v=='string'&&v.length>TEXTMAX)throw E.val;return v};
/* a value, or the error met on the way to it; what stops the whole formula goes on */
const orErr=(f,c)=>{try{return f()}catch(e){if(!isE(e)||c.bud&&c.bud.n>WORK)throw e;return e}};
const findName=(n,c)=>{for(let e=c.env;e;e=e.up)if(e.n===n.v)return e;throw E.name};
 function local(n,c){const e=findName(n,c);if(e.x){/* LET's value: worked out when it is first wanted */const v=orErr(()=>checked(ev(e.x,e.cx)),c);e.v=v;e.x=e.cx=null}if(typeof e.v=='string'&&e.v.length>99)work(c,e.v.length/16);return e.v}
const sizeOf=n=>{if(!n||typeof n!='object')return 0;if(n.z)return n.z;let k=1;for(const x of n.args||[])k+=sizeOf(x);k+=sizeOf(n.l)+sizeOf(n.r);if(n.a&&typeof n.a=='object')k+=sizeOf(n.a);return n.z=k};
 function special(n,c){const a=n.args;
 if(n.f=='LET'){let env=c.env||ROOT;for(let i=0;i+1<a.length;i+=2)env={n:a[i].v,x:a[i+1],cx:{...c,env},v:null,up:env};return ev(a.at(-1),{...c,env})}
 if(n.f=='LAMBDA')return{lam:{ps:a.slice(0,-1),body:a.at(-1),env:c.env||ROOT,cx:c}};
 if(n.f=='ISOMITTED'){if(a.length!=1)throw E.val;return a[0].t=='loc'&&!!findName(a[0],c).om}
 if(n.f=='AREAS'||n.f=='ISREF'){if(a.length!=1)throw E.val;const l=a[0].t=='union'?a[0].args:a,rg=l.map(x=>orErr(()=>ev(x,c),c));if(n.f=='ISREF')return rg.every(v=>!!v&&!!v.rg);for(const v of rg){if(isE(v))throw v;if(!v||!v.rg)throw E.val}return l.length}
 if(!c.am)throw AGAIN;return HOF[n.f](n,c)}
/* a function's value called with these values */
 function apply(f,vs,c){const l=f.lam,dep=(c.dep||0)+1;if(dep>DEEP)throw E.num;
 if(l.eta){work(c,20);const n={f:l.eta};return checked(call(n,F[l.eta],vs.map(v=>()=>{if(isE(v))throw v;return v}),{...c,dep,env:c.env||ROOT}))}
 if(vs.length>l.ps.length)throw E.val;work(c,20+4*sizeOf(l.body));let env=l.env;for(let i=0;i<l.ps.length;i++){const p=l.ps[i],om=i>=vs.length||vs[i]===OMIT;if(i>=vs.length&&!p.opt)throw E.val;env={n:p.v,v:om?null:checked(vs[i]),om,up:env}}
 return checked(ev(l.body,{...l.cx,am:1,bud:c.bud,mm:c.mm,fl:c.fl,dep,env}))}
/* f(2) where f is a name LET or LAMBDA gave, MINE(2) where MINE is a name of the workbook, LAMBDA(…)(2) */
 function callOf(n,c){if(n.t=='fn'&&!(c.names&&c.names[n.f]))throw E.name;if(!c.am)throw AGAIN;const f=ev(n.t=='fn'?{t:'name',v:n.f}:n.a,c);if(isE(f))throw f;if(!f||!f.lam)throw E.val;return apply(f,n.args.map(x=>x.t=='blank'?OMIT:orErr(()=>ev(x,c),c)),c)}
/* one value for one cell: more of them, or a function, is #CALC! */
const single1=(v,c)=>{if(v&&v.rg){if(wide(v))return E.calc;return c.value(v.rg.s,v.rg.r0,v.rg.c0)}if(v&&v.arr)return wide(v)?E.calc:v.arr[0][0]??null;return v&&v.lam?E.calc:v};
/* a list to be walked: h rows and w columns (of a whole column: the rows that are used), at(i,j) one cell as a range where the list is one */
 function walked(v,c){const g=grid(v,c),h=g.m.length,w=(g.m[0]||[]).length,rg=v&&v.rg;return{h,w,g,rg,at:rg?(i,j)=>({rg:{s:rg.s,r0:rg.r0+i,c0:rg.c0+j,r1:rg.r0+i,c1:rg.c0+j}}):(i,j)=>g.m[i][j]??null}}
/* the last argument, which is the function: for k values */
 function lamOf(n,k,c,none){const x=n.args.at(-1);if(!x||x.t=='blank')throw none||E.val;if(x.eta&&F[x.v]&&!(c.names&&c.names[x.v]))return{lam:{eta:x.v}};const f=ev(x,c);if(isE(f))throw f;if(!f||!f.lam)throw none||E.val;const l=f.lam;if(!l.eta&&(k>l.ps.length||l.ps.some((p,i)=>i>=k&&!p.opt)))throw E.val;return f}
const valOf=(x,c)=>{const v=ev(x,c);if(isE(v))throw v;return v};
/* fn(i,j) for every cell of h by w */
const made=(h,w,c,fn)=>{const m=[];for(let i=0;i<h;i++){const r=[];for(let j=0;j<w;j++)r.push(orErr(()=>single1(fn(i,j),c),c));m.push(r)}return{arr:m,R:h,C:w}};
/* REDUCE and SCAN: the first value is where they start when none is given (Microsoft's page on REDUCE) */
 function run(n,c,each1){if(n.args.length!=3)throw E.val;const first=n.args[0].t=='blank',l=walked(valOf(n.args[1],c),c),f=lamOf(n,2,c);let acc=first?null:orErr(()=>checked(ev(n.args[0],c)),c),go=!first;for(let i=0;i<l.h;i++)for(let j=0;j<l.w;j++){const x=l.at(i,j);if(go)acc=orErr(()=>apply(f,[acc,x],c),c);else{acc=x;go=true}each1(acc,i,j)}return{acc,l}}
const HOF={
 MAP(n,c){const k=n.args.length-1;if(k<1)throw E.val;const f=lamOf(n,k,c),ls=n.args.slice(0,-1).map(x=>walked(valOf(x,c),c)),h=Math.max(...ls.map(l=>l.h)),w=Math.max(...ls.map(l=>l.w));if(h*w>5e6)throw E.num;return made(h,w,c,(i,j)=>ls.some(l=>i>=l.h||j>=l.w)?E.na:apply(f,ls.map(l=>l.at(i,j)),c))},
 REDUCE(n,c){return run(n,c,()=>{}).acc},
 SCAN(n,c){const m=[],{l}=run(n,c,(v,i,j)=>{(m[i]||(m[i]=[])).push(single1(v,c))});return{arr:m,R:l.h,C:l.w}},
 BYROW(n,c){if(n.args.length!=2)throw E.calc;const f=lamOf(n,1,c,E.calc),v=valOf(n.args[0],c),l=walked(v,c),g=l.rg;return made(l.h,1,c,i=>apply(f,[g?{rg:{...g,r0:g.r0+i,r1:g.r0+i}}:{arr:[l.g.m[i]]}],c))},
 BYCOL(n,c){if(n.args.length!=2)throw E.calc;const f=lamOf(n,1,c,E.calc),v=valOf(n.args[0],c),l=walked(v,c),g=l.rg;if(!g)work(c,l.h*l.w);return made(1,l.w,c,(i,j)=>apply(f,[g?{rg:{...g,c0:g.c0+j,c1:g.c0+j}}:{arr:l.g.m.map(r=>[r[j]??null])}],c))},
 MAKEARRAY(n,c){if(n.args.length!=3)throw E.val;const[h,w]=[0,1].map(i=>{const v=scalar(valOf(n.args[i],c),c),k=Math.trunc(num(v));if(!(k>=1))throw E.val;return k}),f=lamOf(n,2,c);if(h*w>FILLMAX)throw E.num;return made(h,w,c,(i,j)=>apply(f,[i+1,j+1],c))}};
/* the names LET and LAMBDA give in a formula that is being typed, the newest first */
 function localsIn(src){let t;try{t=tokenize(src.replace(/"(?:[^"]|"")*"?/g,'""'))}catch(e){return[]}const st=[],o=[];t.forEach((k,i)=>{if(k.k=='('){const f=t[i-1];st.push({f:f&&f.k=='fn'?f.v:'',n:0,own:[]})}else if(k.k==')')st.pop();else if(k.k==','&&st.length)st.at(-1).n++;
  if((k.k=='name'||k.k=='opt')&&st.length&&t[i+1]&&t[i+1].k==','&&/^[(,]$/.test(t[i-1].k)){const s=st.at(-1);if(s.f=='LAMBDA'||s.f=='LET'&&s.n%2==0)s.own.push(k.v)}});for(const s of st)o.unshift(...s.own.reverse());return[...new Set(o)]}
def('LET','LET(name, value, [name2, value2, …], result): gives a value a name and uses it in the result, such as LET(tax,B2*0.2,B2+tax)',()=>{throw E.val});
def('LAMBDA','LAMBDA([name, …], formula): a function of your own, such as LAMBDA(x,x*1.2)(B2). Kept under Tools, Names, it is used by its name',()=>{throw E.val});
def('MAP','MAP(list, [list2, …], LAMBDA(x, …)): the function done to each value, such as MAP(A2:A9,LAMBDA(x,x*2))',()=>{throw E.val});
def('REDUCE','REDUCE([start], list, LAMBDA(total, x, …)): goes through the list and keeps one result, such as REDUCE(0,A2:A9,LAMBDA(t,x,t+x^2))',()=>{throw E.val});
def('SCAN','SCAN([start], list, LAMBDA(total, x, …)): as REDUCE, with every step shown, such as the running total SCAN(0,A2:A9,LAMBDA(t,x,t+x))',()=>{throw E.val});
def('BYROW','BYROW(range, LAMBDA(row, …)): one result for each row, such as BYROW(B2:D9,LAMBDA(r,MAX(r))) or BYROW(B2:D9,SUM)',()=>{throw E.val});
def('BYCOL','BYCOL(range, LAMBDA(column, …)): one result for each column, such as BYCOL(B2:D9,LAMBDA(c,AVERAGE(c)))',()=>{throw E.val});
def('MAKEARRAY','MAKEARRAY(rows, columns, LAMBDA(row, column, …)): a table worked out from its row and column numbers, such as MAKEARRAY(9,9,LAMBDA(r,c,r*c))',()=>{throw E.val});
def('ISOMITTED','ISOMITTED(name): TRUE if a LAMBDA was called without that value; [name] in LAMBDA may be left out',()=>{throw E.val});
/* ---- values kept from a file (1.6.5: plan-1.6.5 Part 17, item 1) ----
   A cell of an Excel file whose formula cannot be worked out here carries kp={v: the value the file came with}. That value
   is shown until something the formula reads changes; the formula itself is never touched. kp without a v: there is no
   value to show (any more). cell.hd says which: 1 the file's value, 2 none, so an error. An array formula entered in Excel with
   Ctrl+Shift+Enter is cell.ar={h,w}: it always fills that many cells, and the other ones are plain values with cell.of=that
   ar. One of Excel's own kind that fills by itself (ar.dy) is kept so only while SpreadsheetPro lacks a function in it. */
 function kfn(n,f,args,ctx){const fl=ctx.fl;if(!ctx.am&&(n.f=='ROW'||n.f=='COLUMN')&&n.args.some(x=>x.t=='rng'))multi(fl);if(!AM.has(n.f))return call(n,f,args,ctx);fl.in=(fl.in||0)+1;try{return call(n,f,args,ctx)}finally{fl.in--}}
/* what a formula needs that is not here: {fn:[names]}, {nm:[names]}, {ext:1} another workbook, {syn:1}, or null */
 function lacks(ast,names,seen=new Set()){if(!ast)return{syn:1};const fn=new Set(),nm=new Set();let ext=0,syn=0;
 const walk=n=>{if(!n||typeof n!='object')return;if(n.t=='union')syn=1;if(n.sp&&n.args.length==1&&n.args[0].t=='union'){n.args[0].args.forEach(walk);return}const own=n.t=='fn'&&!F[n.f]?n.f:n.t=='name'&&!(n.eta&&F[n.v])?n.v:null;if((n.t=='ref'||n.t=='rng')&&/^\[\d/.test(n.sheet||''))ext=1;
  if(own!=null){const d=names&&names[own];if(!d)(n.t=='fn'?fn:nm).add(own);else if(!seen.has(own)){seen.add(own);let a=null;try{a=d.ast||(d.ast=parse(d.ref))}catch(e){}const l=lacks(a,names,seen);if(l){if(l.fn)l.fn.forEach(x=>fn.add(x));else nm.add(own)}}}
  for(const x of n.args||[])walk(x);walk(n.l);walk(n.r);if(n.a&&typeof n.a=='object')walk(n.a)};walk(ast);
 return fn.size?{fn:[...fn]}:nm.size?{nm:[...nm]}:ext?{ext}:syn?{syn}:null}
/* a number for what a formula reads: when it differs, something changed. A formula that cannot be read, and one with
   OFFSET or INDIRECT, may read anything: then it is the whole book's */
 const mix=(h,t)=>{let a=h|0;for(let i=0;i<t.length;i++)a=Math.imul(a^t.charCodeAt(i),16777619);return a};
 const hashV=(h,v)=>mix(h,v==null?'':isE(v)?'e'+v.e:typeof v=='number'?'n'+v:typeof v=='boolean'?'b'+v:'s'+v);
 function bookSig(book,g){if(g.book==null){let t=0;for(const s of book.sheets)for(const[k,c]of s.cells)if(c.f!=null||c.v!=null)t=(t+hashV(mix(s.id*31+k,c.f||''),c.f!=null?null:c.v))|0;g.book='B'+t}return g.book}
 function readSig(ast,ctx,book,g){if(!ast)return bookSig(book,g);let all=false,h=7;const seen=new Set();
 const walk=(n,cx,d)=>{if(!n||typeof n!='object'||all)return;if(n.t=='fn'&&(n.f=='OFFSET'||n.f=='INDIRECT')||n.t=='spill')all=true;
  if(n.t=='name'||n.t=='fn'&&!F[n.f]){const w=n.v||n.f,nm=cx.names&&cx.names[w];h=mix(h,nm?nm.ref:'?');if(nm&&nm.ast&&d<8&&!seen.has(w)&&seen.add(w))walk(nm.ast,{...cx,sheet:cx.sheetByName(nm.sheet)||cx.sheet},d+1)}
  if(n.t=='ref'||n.t=='rng'){const r=rangeOf(n,cx);if(!r)h=mix(h,'#');else{const key=r.s.id+':'+r.r0+':'+r.c0+':'+r.r1+':'+r.c1;let x=g.rg.get(key);
   if(x==null){g.left-=Math.min((r.r1-r.r0+1)*(r.c1-r.c0+1),r.s.cells.size+1);if(g.left<0){all=true;return}const own=r.s===ctx.sheet&&ctx.r>=r.r0&&ctx.r<=r.r1&&ctx.c>=r.c0&&ctx.c<=r.c1;x=11;rangeCells(r,own?{value:(s,a,b)=>s===ctx.sheet&&a==ctx.r&&b==ctx.c?null:ctx.value(s,a,b)}:cx,(v,a,b)=>{if(v!=null)x=hashV(mix(x,(a-r.r0)+','+(b-r.c0)),v)});if(!own)g.rg.set(key,x)}h=mix(h,String(x))}}
  for(const x of n.args||[])walk(x,cx,d);walk(n.l,cx,d);walk(n.r,cx,d);if(n.a&&typeof n.a=='object')walk(n.a,cx,d)};walk(ast,ctx,0);
 return all?bookSig(book,g):'R'+h}
 const big=ar=>ar&&(ar.h>1||ar.w>1);
 function keep(cell,v,cx,book,g){const kp=cell.kp,why=lacks(cell.ast,cx.names)||(cx.fl.imp?{ar:1}:null);let out=v,hd=0;
 if(why){if(kp&&kp.v!==undefined){const now=readSig(cell.ast,cx,book,g);if(kp.s===undefined)kp.s=now;hd=kp.s===now?1:2}else if(kp)hd=2;
  if(hd==1)out=kp.v;else if(hd==2||big(cell.ar))out=why.syn?E.name:why.ar?E.val:why.ext?E.ref:E.name}
 cell.hd=hd;if(big(cell.ar))cell.ar.bad=why&&hd!=1?out:null;return why?{kept:out}:out}
/* ---- the book: every formula cell is worked out once per change, in order, with the values remembered ---- */
/* ---- results that fill several cells (1.6.5: plan-1.6.5 Part 17, item 3) ----
   A formula is first worked out as before, one value at a time. Where one value is wanted and a list is there, AGAIN is
   thrown, the formula is marked (ast.am) and worked out as lists from then on: so a formula without lists costs what it did.
   A result of several cells is laid out from the formula's cell on. The other cells hold {v, sp: the record of the layout}
   and, like any cell, their own look (st) and link (ln); they are made and taken away here and nowhere else, are never
   saved, and count only while the record is the formula's own (live) and they lie in it. The record is cell.sa={s,k,r,c,h,w,
   cell}; a result with no room has cell.sw instead, the same with why, and shows #SPILL!. book._sp holds all records: a
   change inside one has its formula worked out again. */
const FILLMAX=500000;
const live=(a,t)=>a.cell[t||'sa']===a&&a.s.cells.get(a.k)===a.cell;
const within=(a,k)=>{const r=Math.floor(k/MAXC),c=k%MAXC;return r>=a.r&&r<a.r+a.h&&c>=a.c&&c<a.c+a.w};
/* is this cell (at k on s) filled by a formula? */
const filled=(s,k,x)=>!!x&&!!x.sp&&x.f==null&&x.sp.s===s&&live(x.sp)&&within(x.sp,k);
/* a cell's own record, not one it was copied with */
const mine=(x,t)=>{const a=x[t||'sa'];return a&&a.cell===x&&live(a,t)?a:null};
/* where the result of a formula's cell lies: {r0,c0,r1,c1}, or null when it is the cell alone */
const areaOf=x=>{const a=x&&x.f!=null&&x.sa?mine(x):null;return a?{r0:a.r,c0:a.c,r1:a.r+a.h-1,c1:a.c+a.w-1}:null};
const reachOf=x=>x.sa&&mine(x)||(big(x.ar)?x.ar:null);
 function letGo(s,k,a){const x=s.cells.get(k);if(!x||x.sp!==a||x.f!=null)return;if(x.st||x.ln){const o={v:null};if(x.st)o.st=x.st;if(x.ln)o.ln=x.ln;s.cells.set(k,o)}else s.cells.delete(k)}
const sized=(s,fn)=>{const n=s.cells.size;fn();if(s.fk&&s.fkn===n)s.fkn=s.cells.size};
 function gather(book,cell,mv){/* the cells a formula filled are given back */
 for(const t of['sa','sw']){const a=mine(cell,t);if(!a){cell[t]=null;continue}if(t=='sa'){sized(a.s,()=>{for(let i=0;i<a.h;i++)for(let j=0;j<a.w;j++)if(i||j)letGo(a.s,a.k+i*MAXC+j,a)});mv.push({s:a.s,r0:a.r,c0:a.c,r1:a.r+a.h-1,c1:a.c+a.w-1,by:cell})}book._sp&&book._sp.delete(a);cell[t]=null}}
 function layOut(book,cell,s,r,c,g,mv){/* g: grid() of the result. Gives the value of the formula's own cell */
 const h=g.m.length,w=(g.m[0]||[]).length,k=r*MAXC+c,at=(i,j)=>(g.m[i]||[])[j]??0,old=cell.sa?mine(cell):null;let why=null;
 if(r+g.R>MAXR||c+g.C>MAXC)why={k:'edge'};else if(h*w>FILLMAX)why={k:'big'};else{const m=s.merges&&s.merges.find(m=>m.r1>=r&&m.r0<r+h&&m.c1>=c&&m.c0<c+w);if(m)why={k:'merge',r:m.r0,c:m.c0}}
 for(let i=0;!why&&i<h;i++)for(let j=0;j<w;j++){if(!i&&!j)continue;const q=k+i*MAXC+j,x=s.cells.get(q);if(!x||old&&x.sp===old)continue;if(x.f!=null||x.of||(x.sp?filled(s,q,x):x.v!=null)){why={k:'cell',r:r+i,c:c+j};break}}
 if(!book._sp)book._sp=new Set();
 if(why){gather(book,cell,mv);const big=why.k!='cell'&&why.k!='merge';cell.sw={s,k,r,c,h:big?1:h,w:big?1:w,H:g.R,W:g.C,why,cell};book._sp.add(cell.sw);return E.spill}
 if(cell.sw){if(cell.sw.cell===cell)book._sp.delete(cell.sw);cell.sw=null}
 const same=old&&old.h==h&&old.w==w,a=same?old:{s,k,r,c,h,w,cell};let made=!same||!!cell.re;a.run=mv.run;cell.re=0;
 sized(s,()=>{if(old&&!same){for(let i=0;i<old.h;i++)for(let j=0;j<old.w;j++)if((i||j)&&(i>=h||j>=w))letGo(s,k+i*MAXC+j,old);book._sp.delete(old)}
  for(let i=0;i<h;i++)for(let j=0;j<w;j++){if(!i&&!j)continue;const q=k+i*MAXC+j,x=s.cells.get(q);if(x&&old&&x.sp===old){x.sp=a;x.v=at(i,j);continue}made=true;const o={v:at(i,j),sp:a};if(x&&x.st)o.st=x.st;if(x&&x.ln)o.ln=x.ln;s.cells.set(q,o)}});
 cell.sa=a;book._sp.add(a);if(made)mv.push({s,r0:r,c0:c,r1:r+Math.max(h,old?old.h:0)-1,c1:c+Math.max(w,old?old.w:0)-1,by:cell});return at(0,0)}
/* an array formula from Excel fills the cells it was entered in: one row or column is repeated, what is missing is #N/A */
 function fillAr(cell,s,r,c,v){const ar=cell.ar,g=v&&v.m?v:{m:[[v]],R:1,C:1},at=(i,j)=>{if(g.R==1)i=0;if(g.C==1)j=0;return i>=g.R||j>=g.C?E.na:(g.m[i]||[])[j]??0};
 for(let i=0;i<ar.h;i++)for(let j=0;j<ar.w;j++)if(i||j){const x=s.cells.get((r+i)*MAXC+c+j);if(x&&x.of===ar)x.v=at(i,j)}return at(0,0)}
/* ---- the book: every formula cell is worked out once per change, in order, with the values remembered ---- */
let GEN=0,RUN=0;
/* only: the formulas a change reaches (reach). When a result covers other cells than before, the formulas that read those
   are worked out again, until nothing moves. One whose result depends on where it lies is #CIRCULAR! */
 function calc(book,only,D){const run=++RUN;if(!only&&book._sp){for(const s of book.sheets)sized(s,()=>{for(const[k,x]of s.cells)if(x.sp&&!filled(s,k,x))letGo(s,k,x.sp)});book._sp=new Set()}
 let mv=pass(book,only,run),n=0;while(mv.length&&n++<60){D=D||deps(book);const d=new Map();if(n>40)for(const g of mv)if(g.by){g.by.cy=run;d.set(g.by,[g.s,g.r0,g.c0])}mv=pass(book,reach(book,D,mv,d),run)}return book}
 function pass(book,only,run){const gen=++GEN,mv=[];mv.run=run;
 const byName=nm=>book.sheets.find(s=>s.name.toUpperCase()==String(nm).toUpperCase());
 const names=book.names||{},sg={rg:new Map(),left:4e6,book:null};
 /* a filled cell: its formula first, which may then fill it no more */
 function part(s,r,c,x){const k=r*MAXC+c;if(!filled(s,k,x))return null;const a=x.sp;if(a.cell._b===gen){/* the formula reads its own result: circular, unless that is where it lay before this change */if(a.run===run){a.cell.cy=run;return E.cyc}a.cell.re=1;return null}value(a.s,a.r,a.c);const y=s.cells.get(k);return!y?null:y.sp||y.f==null?y.v??null:value(s,r,c)}
 /* A column where each row reads the one below it is as deep as it is long, and a LAMBDA can go deep as well: when the browser has no room
    left for one more cell (a RangeError), that cell is asked for on its own (need) and the first is begun again after it. So is one FAR cells deep, long before that:
    running out of room takes a browser half a second. The first time it happens the sheet is worked out from its last row up (turn), which such a column wants */
 const FAR=300;let level=0,turned=!!only;const full=e=>!!e&&e.name=='RangeError';
 function top(s,r,c){const st=[[s,r,c]],at=()=>{const x=st.at(-1);return x[0].cells.get(x[1]*MAXC+x[2])};while(st.length){const w=at();if(w)w._w=0;level=0;try{value(...st.at(-1));st.pop()}catch(e){if(!e||!e.need)throw e;if(!turned){turned=true;turn();return}/* read while it waits: circular */w._w=gen;st.push(e.need)}}}
 function turn(){for(const s of book.sheets)for(let i=s.fk.length-1;i>=0;i--)top(s,Math.floor(s.fk[i]/MAXC),s.fk[i]%MAXC)}
 function value(s,r,c){const cell=s.cells.get(r*MAXC+c);if(!cell)return null;if(cell.f==null){if(cell.sp)return part(s,r,c,cell);if(cell.of&&cell.of.s){value(cell.of.s,cell.of.r,cell.of.c);if(cell.of.bad)return cell.of.bad}return cell.v}
  if(cell._g===gen||only&&!only.has(cell))return cell.val;const l=level;if(l>FAR&&cell._b!==gen&&cell._w!==gen)throw{need:[s,r,c]};level=l+1;let v;try{v=work1(cell,s,r,c)}catch(e){/* first, and without a call: there may be no room for one */cell._b=0;level=l;if(l&&full(e))throw{need:[s,r,c]};throw e}level=l;return v}
 function work1(cell,s,r,c){
  if(cell._b===gen||cell._w===gen){cell._g=gen;cell.val=E.cyc;return E.cyc}cell._b=gen;
  let v;const kx=cell.kp||cell.ar,cx={sheetByName:byName,names,sheet:s,r,c,value,cell,book};if(cell.hl!=null)cell.hl=null;if(kx)cx.fl={ar:!!cell.ar};
  try{if(!cell.ast)cell.ast=parse(cell.f.slice(1));if(cell.cy===run)v=E.cyc;else if(cell.ar||cell.ast.am)v=lists(cell,cx);else{const x=ev(cell.ast,cx);if(x&&(x.arr||cell.ast.t=='fn'&&LISTF.has(cell.ast.f)))cell.dyn=1;v=scalar(x,cx)}}
  catch(e){if(e===AGAIN){cell.ast.am=1;try{v=lists(cell,cx)}catch(e){v=stopped(e)}}else v=stopped(e)}
  if(cell._g===gen&&cell.val===E.cyc||cell.cy===run)v=E.cyc;
  if(kx){v=keep(cell,v,cx,book,sg);if(v&&v.kept!==undefined)v=v.kept;else if(cell.ar)v=fillAr(cell,s,r,c,v)}
  let laid=false;if(v&&v.m){if(cell.fr){cell.rows=v.m.map(w=>w.map(x=>x??0));v=cell.rows[0][0]}else if(v.R==1&&v.C==1)v=v.m[0][0]??0;else{v=layOut(book,cell,s,r,c,v,mv);laid=true}}
  if(!laid&&(cell.sa||cell.sw))gather(book,cell,mv);
  cell._b=0;cell._g=gen;cell.val=v===undefined?null:v;return cell.val}
  /* too deep by itself is #NUM!, as a LAMBDA that never ends */
 function stopped(e){if(isE(e))return e;if(e&&e.need||full(e)&&level>1)throw e;return full(e)&&/stack/i.test(e.message)?E.num:E.val}
 /* row by row: references usually point up or left, so chains are short. The list of formula cells is kept on the
    sheet until a cell changes (the app sets sheet.fk=null when it changes cells) */
 for(const s of book.sheets){if(!s.fk||s.fkn!==s.cells.size){s.fk=[];for(const[k,cl]of s.cells)if(cl.f!=null){s.fk.push(k);if(big(cl.ar)){cl.ar.s=s;cl.ar.r=Math.floor(k/MAXC);cl.ar.c=k%MAXC}}s.fk.sort((a,b)=>a-b);s.fkn=s.cells.size}}
 for(const s of book.sheets){if(!only)for(const k of s.fk)top(s,Math.floor(k/MAXC),k%MAXC)}
 if(only)for(const[,[s,r,c]]of only)top(s,r,c);
 return mv}
/* a formula worked out as lists: a value, or grid() of its result */
 function lists(cell,cx){const c={...cx,am:1,bud:{n:0},mm:new Map()},v=ev(cell.ast,c);cell.dyn=1;if(!v||!v.rg&&!v.arr)return scalar(v,c);if(v.rg&&!wide(v))return c.value(v.rg.s,v.rg.r0,v.rg.c0);return grid(v,c)}
/* ---- what a change reaches ---- */
const push1=(q,dirty,s,k,cl)=>{if(dirty.has(cl))return;const r=Math.floor(k/MAXC),c=k%MAXC,a=reachOf(cl);dirty.set(cl,[s,r,c]);q.push({s,r0:r,c0:c,r1:r+(a?a.h:1)-1,c1:c+(a?a.w:1)-1,by:cl})};
 function reach(book,D,q,dirty){/* q: blocks of changed cells {s,r0,c0,r1,c1, by: the formula that filled it}. Gives dirty: formula cell → [s,r,c] */
 while(q.length){const g=q.pop(),n=(g.r1-g.r0+1)*(g.c1-g.c0+1),one=l=>{if(l)for(const[t,k,cl]of l)push1(q,dirty,t,k,cl)};
  if(n<=D.one.size+9){for(let r=g.r0;r<=g.r1;r++)for(let c=g.c0;c<=g.c1;c++)one(D.one.get(g.s.id+':'+(r*MAXC+c)))}
  else for(const[key,l]of D.one){const i=key.indexOf(':'),k=+key.slice(i+1),r=Math.floor(k/MAXC),c=k%MAXC;if(key.slice(0,i)==g.s.id&&r>=g.r0&&r<=g.r1&&c>=g.c0&&c<=g.c1)one(l)}
  for(const[x,t,k,cl]of D.rngs)if(x.s===g.s&&x.r0<=g.r1&&x.r1>=g.r0&&x.c0<=g.c1&&x.c1>=g.c0)push1(q,dirty,t,k,cl);
  if(book._sp)for(const a of book._sp){if(live(a,a.why?'sw':'sa')&&a.cell!==g.by&&a.s===g.s&&a.r<=g.r1&&a.r+a.h>g.r0&&a.c<=g.c1&&a.c+a.w>g.c0)push1(q,dirty,a.s,a.k,a.cell)}}
 return dirty}
/* ---- @ and # in a formula's text, and the formulas from before lists filled cells ---- */
/* the functions whose result is a list whatever they are given, and the places where one value is wanted though the function does not work through a list there */
const LISTF=new Set([...LAMF,'FILTER','SORT','SORTBY','UNIQUE','SEQUENCE','RANDARRAY','TRANSPOSE','TAKE','DROP','CHOOSECOLS','CHOOSEROWS','VSTACK','HSTACK','TOCOL','TOROW','WRAPROWS','WRAPCOLS','EXPAND','TEXTSPLIT','LINEST','LOGEST','TREND','GROWTH','FREQUENCY','MODE.MULT','MMULT','MINVERSE','MUNIT']),/* those Excel always had: a file from before need not mark them */OLDL=new Set(['TRANSPOSE','LINEST','LOGEST','TREND','GROWTH','FREQUENCY','MODE.MULT','MMULT','MINVERSE','MUNIT']),RANGEF=new Set(['OFFSET','INDIRECT']),ONE={N:()=>true,T:()=>true,OFFSET:i=>i>0,INDIRECT:()=>true,TEXTJOIN:i=>i<2,MATCH:i=>i!=1,XMATCH:i=>i!=1,XLOOKUP:i=>i!=1&&i!=2,VLOOKUP:i=>i!=1,HLOOKUP:i=>i!=1};
/* {many: lists are worked through, top: the result is a list}. hit(part): called where a list stands and one value is wanted, which then is one value (@) */
const kth=i=>i==3;
let LK=null;   /* the look going on: {names, hit, many} */
 function look(ast,names,hit){const was=LK;LK={names,hit,many:false};try{const top=lookAt(ast,true,false);return{many:LK.many||top,top}}finally{LK=was}}
const listName=n=>{for(let e=LK.env;e;e=e.up)if(e.n==n.v)return e.m;return false};
const isRange=n=>n.t=='rng'||n.t=='loc'&&listName(n)||n.t=='spill'||n.t=='name'&&!!LK.names&&!!LK.names[n.v]&&/^\$?[A-Za-z]{0,3}\$?\d*:\$?[A-Za-z]{0,3}\$?\d*$/.test(LK.names[n.v].ref);
const listAt=(n,want,am)=>{if(want&&!am){if(LK.hit){LK.hit(n);return false}LK.many=true}return true};
/* INDEX that gives a whole row or column */
 function wholeLine(n){if(n.args.length<2)return false;for(let i=1;i<n.args.length;i++){const x=n.args[i];if(x.t=='blank'||x.t=='num'&&!x.v)return true}const g=n.args.length==2&&n.args[0].t=='rng'&&rangeOf0(n.args[0],null);return!!g&&g.r1>g.r0&&g.c1>g.c0}
 function lookAt(n,want,am){/* may the value here be a list? want: one value is wanted */
 switch(n.t){case'ref':case'num':case'str':return false;case'rng':case'name':case'spill':case'loc':return isRange(n)&&listAt(n,want,am);case'arr':return n.v.length>1||n.v[0].length>1;
  case'one':lookAt(n.a,false,am);return false;case'un':case'pct':return lookAt(n.a,true,am);case'bin':{const x=lookAt(n.l,true,am),y=lookAt(n.r,true,am);return x||y}
  /* LET passes on what its values are; what a call gives is not known here, so it counts as a list */case'call':LK.many=true;return true;
  case'fn':{const f=n.f;if(f=='LET'){const was=LK.env,a=n.args;for(let i=0;i+1<a.length;i+=2)LK.env={n:a[i].v,m:lookAt(a[i+1],false,am),up:LK.env};const x=lookAt(a.at(-1),want,am);LK.env=was;return x}if(f=='LAMBDA'||f=='ISOMITTED')return false;if(LAMF.has(f)||!F[f]&&LK.names&&LK.names[f]){LK.many=true;return true}
   const ifs=f=='IF'||f=='IFERROR'||f=='IFNA',pass=ifs||!!PICK[f],L=ifs?PICK.CHOOSE:f=='AGGREGATE'&&n.args[0].t=='num'&&n.args[0].v>13?kth:ONE[f]||PICK[f]||LIFT[f],A=am||AM.has(f);let up=false,lift=false;
   for(let i=0;i<n.args.length;i++){const w=!!L&&L(i),m=lookAt(n.args[i],pass&&!w?want:w,A);if(m){if(w)lift=true;if(pass)up=true}}if(lift&&!A)LK.many=true;
   if(OLDL.has(f)||f=='CELL'&&n.args[0]&&n.args[0].t=='str'&&/^width$/i.test(n.args[0].v))return listAt(n,want,am);if(LISTF.has(f)){LK.many=true;return true}if(RANGEF.has(f))return LK.hit?listAt(n,want,am):false;if(f=='INDEX'&&wholeLine(n)||(f=='ROW'||f=='COLUMN')&&n.args[0]&&isRange(n.args[0]))return listAt(n,want,am);return lift||up}}return false}
/* a formula from before 1.6.5, or one in an Excel file that is not marked as working through lists: @ where it took one value of a list, so that it goes on
   doing so (Excel shows its older files the same way) */
const LAMX='LET|LAMBDA|MAP|REDUCE|SCAN|BYROW|BYCOL|MAKEARRAY',NEWF=new RegExp('(^|[^A-Z0-9_.])(FILTER|SORT|SORTBY|UNIQUE|SEQUENCE|RANDARRAY|TAKE|DROP|CHOOSECOLS|CHOOSEROWS|VSTACK|HSTACK|TOCOL|TOROW|WRAPROWS|WRAPCOLS|EXPAND|TEXTSPLIT|'+LAMX+')\\(','i'),LAMR=new RegExp('(^|[^A-Z0-9_.])('+LAMX+')\\(','i');
 function single(f,names,cell){/* cell: its tree is used, or kept for later */
 let a=cell&&cell.ast,n=0;if(NEWF.test(f))return f;try{a=a||parse(f.slice(1))}catch(e){return f}
 if(!look(a,names,()=>n++).top&&!n){if(cell)cell.ast=a;return f}
 a=parse(f.slice(1),1);const at=[],r=look(a,names,n=>at.push(n.p));let o=f;for(const p of[...new Set(at)].sort((x,y)=>y-x))o=o.slice(0,p+1)+'@'+o.slice(p+1);return!r.top?o:a.t=='fn'?'=@'+o.slice(1):'=@('+o.slice(1)+')'}
/* does this cell's formula work through lists? (such a one is an array formula in an Excel file) */
const isMany=(x,names)=>{if(!x||x.f==null)return false;if(x.sa||x.sw)return true;if(!x.ast)try{x.ast=parse(x.f.slice(1))}catch(e){return false}return!!x.ast.am||look(x.ast,names).many};
/* every part of a formula, and the text with some of it written another way: ed = [[from, to, text]] */
 function parts(a,fn){const w=n=>{if(!n||typeof n!='object')return;fn(n);(n.args||[]).forEach(w);w(n.l);w(n.r);if(n.a&&typeof n.a=='object')w(n.a)};w(a)}
const rewrite=(f,ed)=>{for(const[p,q,t]of ed.sort((x,y)=>y[0]-x[0]||y[1]-x[1]))f=f.slice(0,p)+t+f.slice(q);return f};
/* f without its =. In a file @x is SINGLE(x), or nothing where the formula gives one value anyway; A1# is ANCHORARRAY(A1) */
 function toFile(f,many){let a;if(!/[@#]/.test(f)&&!LAMR.test(f))return f;try{a=parse(f,1)}catch(e){return f}const ed=[];parts(a,n=>{/* the marks of LET's and LAMBDA's names, and of a function named without brackets: BYROW(A1:C3,SUM) */if(n.t=='bind'&&n.opt)ed.push([n.p,n.q,'_xlop.'+f.slice(n.p+1,n.q-1)]);else if(n.t=='loc'||n.t=='bind')ed.push([n.p,n.p,'_xlpm.']);if(n.t=='name'&&n.eta&&F[n.v])ed.push([n.p,n.p,'_xleta.']);if(n.t=='one')many?ed.push([n.p,n.p+1,'SINGLE('],[n.q,n.q,')']):ed.push([n.p,n.p+1,'']);if(n.t=='spill')ed.push([n.p,n.p,'ANCHORARRAY('],[n.q-1,n.q,')'])});return rewrite(f,ed)}
 function fromFile(f){let a;if(!/\b(SINGLE|ANCHORARRAY)\(/i.test(f))return f;try{a=parse(f,1)}catch(e){return f}const ed=[];parts(a,n=>{if(n.t!='fn'||n.args.length!=1)return;const x=n.args[0];if(n.f=='ANCHORARRAY'&&x.t=='ref')ed.push([n.p,x.p,''],[x.q,n.q,'#']);if(n.f=='SINGLE'){const s=x.p!=null;ed.push([n.p,n.p+(s?7:6),'@']);if(s)ed.push([n.q-1,n.q,''])}});return rewrite(f,ed)}
/* what depends on what: the references in each formula, so a change recalculates only the cells it reaches.
   Formulas with OFFSET, INDIRECT, RAND, NOW, TODAY or names are worked out at every change */
const VOL=new Set(['OFFSET','INDIRECT','RAND','RANDBETWEEN','RANDARRAY','NOW','TODAY','INDEX','CELL','INFO']);
 function deps(book){const one=new Map(),rngs=[],vol=[],tot=[];const byName=nm=>book.sheets.find(s=>s.name.toUpperCase()==String(nm).toUpperCase());
 for(const s of book.sheets){for(const[k,cl]of s.cells){if(cl.f==null)continue;try{if(!cl.ast)cl.ast=parse(cl.f.slice(1))}catch(e){if(cl.kp)vol.push([s,k,cl]);continue}
  let v=false;const walk=n=>{if(!n||typeof n!='object')return;if(n.t=='fn'&&(VOL.has(n.f)||!F[n.f]||DBF.has(n.f)&&dbOpen(n,s,byName)))v=true;if(n.t=='name'&&!(n.eta&&F[n.v]))v=true;
   if(n.t=='ref'||n.t=='rng'){const g=rangeOf(n,{sheetByName:byName,sheet:s});if(g){if(g.r0==g.r1&&g.c0==g.c1){const key=g.s.id+':'+(g.r0*MAXC+g.c0);let l=one.get(key);if(!l)one.set(key,l=[]);l.push([s,k,cl])}else rngs.push([g,s,k,cl])}}
   for(const x of n.args||[])walk(x);walk(n.l);walk(n.r);walk(n.a&&typeof n.a=='object'?n.a:null)};walk(cl.ast);if(v)vol.push([s,k,cl]);if(isTotal(cl))tot.push([s,k,cl])}}
 return{one,rngs,vol,tot}}
 function recalc(book,changed,view){/* changed: [[sheet,r,c],…]; null: everything. view: the rows in view changed, so SUBTOTAL and AGGREGATE too */
 if(!changed||!book._dep){book._dep=deps(book);return calc(book,null,book._dep)}
 const D=book._dep,dirty=new Map(),q=[];
 /* a formula that filled cells and is gone gives them back */if(book._sp)for(const a of book._sp)if(!live(a,a.why?'sw':'sa')){book._sp.delete(a);if(a.why)continue;for(let i=0;i<a.h;i++)for(let j=0;j<a.w;j++)letGo(a.s,a.k+i*MAXC+j,a);q.push({s:a.s,r0:a.r,c0:a.c,r1:a.r+a.h-1,c1:a.c+a.w-1})}
 for(const[s,r,c]of changed){const k=r*MAXC+c,cl=s.cells.get(k);if(cl&&cl.sp&&!filled(s,k,cl))letGo(s,k,cl.sp);if(cl&&cl.f!=null)dirty.set(cl,[s,r,c]);const b=cl&&cl.f!=null&&reachOf(cl);q.push(b?{s,r0:r,c0:c,r1:r+b.h-1,c1:c+b.w-1,by:cl}:{s,r0:r,c0:c,r1:r,c1:c})}
 for(const[s,k,cl]of D.vol)push1(q,dirty,s,k,cl);if(view)for(const[s,k,cl]of D.tot)push1(q,dirty,s,k,cl);
 return calc(book,reach(book,D,q,dirty),D)}
 function evalIn(book,sheet,src,all){/* all: a result of several cells as rows; else its first value */
 /* a formula worked out once, for the formula bar's preview and for tests */
 const s=book.sheets[sheet]||book.sheets[0],tmp={f:'='+src.replace(/^=/,''),fr:1},key=(MAXR-1)*MAXC+(MAXC-1),old=s.cells.get(key);s.cells.set(key,tmp);s.fk=null;calc(book);const v=all?tmp.rows||[[tmp.val]]:tmp.val;if(old)s.cells.set(key,old);else s.cells.delete(key);s.fk=null;return v}
/* ---- number formats (a useful part of Excel's codes) ---- */
 function fmtValue(v,f){if(v==null)return'';if(isE(v))return v.e;if(typeof v=='boolean')return v?'TRUE':'FALSE';if(typeof v=='string'){if(f&&f.includes('@'))return f.replace(/"([^"]*)"/g,'$1').replace('@',v);return v}
 if(!f||f=='General')return fmtGeneral(v);
 const parts=f.split(';');let p=parts[0];if(v<0&&parts[1]!=null){p=parts[1];v=-v}else if(v==0&&parts[2]!=null)p=parts[2];else if(v<0&&!/[ymdhs]/i.test(p.replace(/"[^"]*"/g,'')))return'-'+fmtValue(-v,p);
 const lit=s=>s.replace(/"([^"]*)"/g,'$1').replace(/\\(.)/g,'$1').replace(/_.|\*./g,' ').replace(/\[[^\]]*\]/g,'');
 if(/[ymdhs]/i.test(p.replace(/"[^"]*"/g,''))&&!/^[#0,.%]+$/.test(p))return fmtDate(v,p);
 const pct=/%/.test(p);if(pct)v*=100;
 const m=/([#0,]+)(\.([0#]+))?|()\.([0#]+)/.exec(p.replace(/"[^"]*"/g,'').replace(/\[[^\]]*\]/g,''));
 if(m&&m[5]!=null){m[1]='';m[3]=m[5]}const sci=/E\+?0+/i.test(p);if(sci){const d=(m&&m[3]?m[3].length:0);return lit(p.replace(/[#0,.]+E\+?0+/i,v.toExponential(d).toUpperCase().replace(/E([+-])(\d)$/,'E$10$2')))}
 const dec=m&&m[3]?m[3].length:0,optDec=m&&m[3]?(m[3].match(/#/g)||[]).length:0,comma=/,/.test(m?m[1]:'');
 let s=Math.abs(v).toFixed(dec);if(optDec){s=s.replace(new RegExp('0{1,'+optDec+'}$'),'').replace(/\.$/,'')}
 let [ip,fp]=s.split('.');if(comma)ip=ip.replace(/\B(?=(\d{3})+(?!\d))/g,',');const minInt=m&&m[1]?(m[1].match(/0/g)||[]).length:1;if(ip=='0'&&minInt==0)ip='';
 const numS=ip+(fp!=null?'.'+fp:'');
 const body=p.replace(/"[^"]*"/g,x=>'\u0000'+x+'\u0000');
 return lit(body.replace(/[#0,]*\.[0#]+%?|[#0,]+%?|%/,numS+(pct?'%':'')).replace(/\u0000/g,'')).replace(/%%$/,'%')}
 function fmtDate(v,p){const d=new Date(EPOCH+Math.round(v*864e5));const Y=d.getUTCFullYear(),M=d.getUTCMonth()+1,Dd=d.getUTCDate(),h=d.getUTCHours(),mi=d.getUTCMinutes(),se=d.getUTCSeconds();
 const MN=['January','February','March','April','May','June','July','August','September','October','November','December'],DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 const ampm=/AM\/PM/i.test(p);const p2=x=>String(x).padStart(2,'0');let out='',i=0;const s=p;
 while(i<s.length){const r=s.slice(i);let m;
  if(r[0]=='"'){const j=s.indexOf('"',i+1);out+=s.slice(i+1,j);i=j+1;continue}
  if(m=/^yyyy/i.exec(r)){out+=Y;i+=4;continue}if(m=/^yy/i.exec(r)){out+=p2(Y%100);i+=2;continue}
  if(m=/^mmmm/i.exec(r)){out+=MN[M-1];i+=4;continue}if(m=/^mmm/i.exec(r)){out+=MN[M-1].slice(0,3);i+=3;continue}
  if(m=/^(mm?)/i.exec(r)){const minute=/h[^dmy]*$/i.test(s.slice(0,i))||/^mm?:?s/i.test(r.replace(/^m+/,'').replace(/^:/,'s')&&r)&&/[:]s/i.test(r);const isMin=/h\S*:$/i.test(s.slice(0,i))||/^mm?:ss?/i.test(r);out+=isMin?p2(mi):(m[1].length==2?p2(M):M);i+=m[1].length;continue}
  if(m=/^dddd/i.exec(r)){out+=DN[d.getUTCDay()];i+=4;continue}if(m=/^ddd/i.exec(r)){out+=DN[d.getUTCDay()].slice(0,3);i+=3;continue}if(m=/^(dd?)/i.exec(r)){out+=m[1].length==2?p2(Dd):Dd;i+=m[1].length;continue}
  if(m=/^(hh?)/i.exec(r)){let H=h;if(ampm)H=H%12||12;out+=m[1].length==2?p2(H):H;i+=m[1].length;continue}
  if(m=/^(ss?)/i.exec(r)){out+=m[1].length==2?p2(se):se;i+=m[1].length;continue}
  if(m=/^AM\/PM/i.exec(r)){out+=h<12?'AM':'PM';i+=5;continue}
  out+=r[0]=='\\'?r[1]:r[0];i+=r[0]=='\\'?2:1}
 return out}
/* references moved when rows or columns are inserted or deleted (and when cells are copied) */
 function shiftFormula(f,fn,o){/* fn(r,c,absR,absC,sheet) -> [r,c] or null (#REF!). o.rg({r0,c0,r1,c1},sheet,[is its first row fixed ($), its last]) -> the same or null: a range as one thing, so
   one that loses its first or last row is shorter, not #REF!, and A:B and 1:3 move too. o.whole: fn is asked for A:B and 1:3 as well (copying) */
 /* a text in quotes is left alone, and the end of a range is on the sheet its start names: Sheet2!A1:A9 */
 const name=(dc,c,dr,r)=>(c==null?'':dc+colName(c))+(r==null?'':dr+(r+1)),rf=(o||{}).rg;let end=-1,on=null;
 return f.replace(/"(?:[^"]|"")*"|(^|[^\p{L}\p{N}_."'!])((?:'(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_]*)!)?(?:(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?|(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})|(\$?)(\d+):(\$?)(\d+))(?![\p{L}\p{N}_(])/gu,(all,pre,sh,d1,c1,d2,r1,d3,c2,d4,r2,e1,k1,e2,k2,w1,q1,w2,q2,at)=>{if(all[0]=='"')return all;
  const own=sh?(pre==']'?pre:'')+sh.slice(0,-1).replace(/^'|'$/g,'').replace(/''/g,"'"):pre==':'&&at==end?on:null;end=at+all.length;on=own;const head=pre+(sh||'');
  const two=r2!=null||k1!=null||q1!=null,ab=r1!=null?[d1,d2,d3,d4]:k1!=null?[e1,'$',e2,'$']:['$',w1,'$',w2],A=r1!=null?[+r1-1,colNum(c1)]:k1!=null?[null,colNum(k1)]:[+q1-1,null],B=!two?null:r1!=null?[+r2-1,colNum(c2)]:k1!=null?[null,colNum(k2)]:[+q2-1,null];
  if(A[1]>=MAXC||B&&B[1]>=MAXC||A[0]>=MAXR&&A[0]!=null&&r1==null)return all;
  if(two&&rf){const p=[A[0]??0,B[0]??MAXR-1],q=[A[1]??0,B[1]??MAXC-1],vr=p[0]>p[1],vq=q[0]>q[1];if(vr)p.reverse();if(vq)q.reverse();const g=rf({r0:p[0],r1:p[1],c0:q[0],c1:q[1]},own,[!!ab[vr?3:1],!!ab[vr?1:3]]);if(!g)return head+'#REF!';const R=[g.r0,g.r1],C=[g.c0,g.c1];if(vr)R.reverse();if(vq)C.reverse();
   return head+name(ab[0],k1!=null||r1!=null?C[0]:null,ab[1],k1!=null?null:R[0])+':'+name(ab[2],k1!=null||r1!=null?C[1]:null,ab[3],k1!=null?null:R[1])}
  if(r1==null&&!(o&&o.whole))return all;
  const mv=(P,dc,dr)=>{const x=fn(P[0]??0,P[1]??0,P[0]==null||!!dr,P[1]==null||!!dc,own);return x&&name(dc,P[1]==null?null:x[1],dr,P[0]==null?null:x[0])},x=mv(A,ab[0],ab[1]),y=two?mv(B,ab[2],ab[3]):'';
  return x==null||y==null?head+'#REF!':head+x+(two?':'+y:'')})}
 function copyFormula(f,dr,dc){return shiftFormula(f,(r,c,ar,ac)=>{const nr=ar?r:r+dr,nc=ac?c:c+dc;return nr<0||nc<0||nr>=MAXR||nc>=MAXC?null:[nr,nc]},{whole:1})}
return{parse,tokenize,calc,recalc,deps,evalIn,fmtValue,fmtGeneral,colName,colNum,a1,parseA1,F,D,E,isE,MAXC,MAXR,toSerial,fromSerial,parseDate,copyFormula,shiftFormula,cmpVals,lacks,isTotal,areaOf,filled,single,isMany,toFile,fromFile,localsIn,xlCell,ownBook}})();
