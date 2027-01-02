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

/* ===== 1.6.5 (docs/plan-1.6.5.md Part 17, item 9): SpreadsheetPro's functions by group, and found by plain words. One list for
   every place that shows them: Insert › Function…, the hints while typing, Notey, and Blitzen (blzlook164.js loads SpreadsheetPro's
   file for a question about a spreadsheet and gets the functions that fit from spfnSay). What each function does is said once, in
   the engine (SPE.D, spreng45.js). sprofg_t.js holds that every function is in a group. ===== */
const SP_GROUPS={'Maths':'SUM,SUMPRODUCT,PRODUCT,QUOTIENT,ROUND,ROUNDUP,ROUNDDOWN,INT,TRUNC,MOD,ABS,SQRT,POWER,EXP,LN,LOG,LOG10,PI,RAND,RANDBETWEEN,SUBTOTAL,AGGREGATE,CEILING,FLOOR,MROUND,GCD,LCM,FACT,SIGN,EVEN,ODD,CEILING.MATH,CEILING.PRECISE,ISO.CEILING,FLOOR.MATH,FLOOR.PRECISE,COMBIN,COMBINA,PERMUT,PERMUTATIONA,FACTDOUBLE,MULTINOMIAL,SERIESSUM,SQRTPI,SUMSQ,SUMX2MY2,SUMX2PY2,SUMXMY2,ERF,ERF.PRECISE,ERFC,ERFC.PRECISE',
 'Angles':'SIN,COS,TAN,ASIN,ACOS,ATAN,ATAN2,SEC,CSC,COT,ACOT,SINH,COSH,TANH,ASINH,ACOSH,ATANH,SECH,CSCH,COTH,ACOTH,RADIANS,DEGREES',
 'Matrices':'MMULT,MINVERSE,MDETERM,MUNIT,TRANSPOSE',
 'Units and number systems':'CONVERT,BASE,DECIMAL,BIN2DEC,BIN2OCT,BIN2HEX,OCT2DEC,OCT2BIN,OCT2HEX,HEX2DEC,HEX2BIN,HEX2OCT,DEC2BIN,DEC2OCT,DEC2HEX,BITAND,BITOR,BITXOR,BITLSHIFT,BITRSHIFT,ROMAN,ARABIC',
 'Statistics':'AVERAGE,AVERAGEA,AVERAGEIF,AVERAGEIFS,MEDIAN,MODE,MODE.SNGL,MODE.MULT,GEOMEAN,HARMEAN,TRIMMEAN,MIN,MAX,MINA,MAXA,MINIFS,MAXIFS,COUNT,COUNTA,COUNTBLANK,COUNTIF,COUNTIFS,SUMIF,SUMIFS,LARGE,SMALL,RANK,RANK.EQ,RANK.AVG,STDEV,STDEV.S,STDEVP,STDEV.P,STDEVA,STDEVPA,VAR,VAR.S,VARP,VAR.P,VARA,VARPA,AVEDEV,DEVSQ,SKEW,SKEW.P,KURT,STANDARDIZE,PERCENTILE,PERCENTILE.INC,PERCENTILE.EXC,PERCENTRANK,PERCENTRANK.INC,PERCENTRANK.EXC,QUARTILE,QUARTILE.INC,QUARTILE.EXC,FREQUENCY',
 'Trends':'FORECAST.LINEAR,TREND,GROWTH,LINEST,LOGEST,SLOPE,INTERCEPT,RSQ,STEYX,CORREL,PEARSON,COVARIANCE.P,COVARIANCE.S',
 'Chance and tests':'NORM.DIST,NORM.INV,NORM.S.DIST,NORM.S.INV,T.DIST,T.DIST.RT,T.DIST.2T,T.INV,T.INV.2T,BINOM.DIST,POISSON.DIST,EXPON.DIST,CHISQ.TEST,F.TEST,T.TEST,Z.TEST,CONFIDENCE.NORM,CONFIDENCE.T',
 'Logic':'IF,IFS,IFERROR,IFNA,AND,OR,NOT,XOR,SWITCH,CHOOSE,TRUE,FALSE',
 'What a cell holds':'ISBLANK,ISNUMBER,ISTEXT,ISNONTEXT,ISLOGICAL,ISERROR,ISERR,ISNA,ISEVEN,ISODD,ISFORMULA,ISREF,TYPE,ERROR.TYPE,NA,N,T',
 'Database (a table with headings)':'DSUM,DAVERAGE,DCOUNT,DCOUNTA,DGET,DMAX,DMIN,DPRODUCT,DSTDEV,DSTDEVP,DVAR,DVARP',
 'Lists (fill several cells)':'FILTER,SORT,SORTBY,UNIQUE,SEQUENCE,RANDARRAY,TRANSPOSE,TAKE,DROP,CHOOSECOLS,CHOOSEROWS,VSTACK,HSTACK,TOCOL,TOROW,WRAPROWS,WRAPCOLS,EXPAND,TEXTSPLIT',
 'Names and functions of your own':'LET,LAMBDA,MAP,REDUCE,SCAN,BYROW,BYCOL,MAKEARRAY,ISOMITTED',
 'Lookup':'XLOOKUP,VLOOKUP,HLOOKUP,LOOKUP,INDEX,MATCH,XMATCH,OFFSET,INDIRECT,ROW,COLUMN,ROWS,COLUMNS,ADDRESS,FORMULATEXT,HYPERLINK,AREAS',
 'Cells, sheets and the workbook':'CELL,INFO,SHEET,SHEETS,AREAS,ISREF,ISFORMULA,FORMULATEXT',
 'Text':'LEFT,RIGHT,MID,LEN,FIND,SEARCH,SUBSTITUTE,REPLACE,UPPER,LOWER,PROPER,TRIM,CLEAN,TEXT,VALUE,FIXED,DOLLAR,CONCAT,TEXTJOIN,TEXTBEFORE,TEXTAFTER,TEXTSPLIT,REPT,EXACT,CHAR,CODE,UNICHAR,UNICODE,NUMBERVALUE,ENCODEURL',
 'Date':'TODAY,NOW,DATE,TIME,YEAR,MONTH,DAY,HOUR,MINUTE,SECOND,WEEKDAY,WEEKNUM,ISOWEEKNUM,EDATE,EOMONTH,DATEDIF,DAYS,DAYS360,YEARFRAC,NETWORKDAYS,NETWORKDAYS.INTL,WORKDAY,WORKDAY.INTL,DATEVALUE,TIMEVALUE',
 'Finance':'PMT,IPMT,PPMT,CUMIPMT,CUMPRINC,FV,PV,NPER,RATE,EFFECT,NOMINAL,RRI,PDURATION,NPV,XNPV,IRR,XIRR,MIRR,SLN,SYD,DB,DDB,VDB,DOLLARDE,DOLLARFR',
 'Older names (for files from before)':'CONCATENATE,FORECAST,COVAR,NORMDIST,NORMINV,NORMSDIST,NORMSINV,TDIST,TINV,BINOMDIST,POISSON,EXPONDIST,CHITEST,FTEST,TTEST,ZTEST,CONFIDENCE'};
for(const g in SP_GROUPS)SP_GROUPS[g]=SP_GROUPS[g].split(',');
const SPFN_OLD='Older names (for files from before)',SPFN_G=new Map();for(const g in SP_GROUPS)for(const n of SP_GROUPS[g])if(!SPFN_G.has(n))SPFN_G.set(n,g);
/* a function's group (its first), and whether its name is an older one */
const spfnGroup=n=>SPFN_G.get(n)||'',spfnOld=n=>SPFN_G.get(n)==SPFN_OLD;
/* what people say for what a function does, where its own help has other words: the words, then the functions, the likeliest first */
const SPFN_SAY=`add plus sum total tally:SUM,SUMIF,SUBTOTAL,SUMIFS
minus subtract difference:SUM
average mean typical:AVERAGE,AVERAGEIF,MEDIAN
count:COUNTA,COUNT,COUNTIF
condition conditions criteria only where matching meets:SUMIFS,COUNTIFS,FILTER,AVERAGEIFS
highest biggest largest most top best maximum:MAX,LARGE,MAXIFS,XLOOKUP
lowest smallest least cheapest minimum:MIN,SMALL,MINIFS
loan mortgage instalment installment repay repayment payment payments borrow debt:PMT,IPMT,PPMT,CUMIPMT,NPER
saving savings save invest investment deposit:FV,PMT,RRI,XIRR
interest:RATE,IPMT,CUMIPMT,EFFECT
return yield:IRR,XIRR,RRI
depreciation wear:SLN,DB,DDB,SYD
duplicate duplicates repeated twice distinct unique once:UNIQUE,COUNTIF
age old birthday birthdate anniversary:DATEDIF,YEARFRAC,TODAY
between elapsed until since:DAYS,DATEDIF,NETWORKDAYS
deadline due later:WORKDAY,EDATE,EOMONTH
workday workdays working business weekend holiday holidays:NETWORKDAYS,WORKDAY,NETWORKDAYS.INTL
join combine merge together glue:TEXTJOIN,CONCAT,VSTACK
split separate cut apart divide:TEXTSPLIT,TEXTBEFORE,TEXTAFTER
unit units miles kilometres kilometers pounds kilograms celsius fahrenheit inches metres meters gallons litres liters cups ounces:CONVERT
look lookup find search fetch match price:XLOOKUP,VLOOKUP,INDEX,MATCH
if else otherwise depending depends:IF,IFS,SWITCH
error errors hide blank #n/a #div/0! #value! #ref!:IFERROR,IFNA,ISERROR
capital capitals uppercase:UPPER,PROPER
lowercase:LOWER
space spaces clean tidy:TRIM,CLEAN
random dice shuffle lottery draw:RANDBETWEEN,RAND,RANDARRAY,SORTBY
round rounding cents decimals nearest:ROUND,ROUNDUP,ROUNDDOWN,MROUND
forecast predict prediction future expect trend next:FORECAST.LINEAR,TREND,GROWTH
rank ranking place position:RANK,XMATCH,PERCENTRANK
sort order alphabetical ascending descending:SORT,SORTBY
filter:FILTER,SUBTOTAL
visible hidden filtered:SUBTOTAL,AGGREGATE
running cumulative balance:SCAN,SUM
spread deviation variation:STDEV,VAR,AVEDEV
grade grades marks:IFS,XLOOKUP,AVERAGE
word words characters letters length:LEN,LEFT,RIGHT,MID
link website url web:HYPERLINK,ENCODEURL
week:ISOWEEKNUM,WEEKNUM,WEEKDAY
today now current:TODAY,NOW
odds probability chance:BINOM.DIST,NORM.DIST,COMBIN
own custom define:LAMBDA,LET`.split('\n').map(l=>{const[w,f]=l.split(/:(?=[A-Z])/);return[new Set(w.split(' ')),f.split(',')]});
const SPFN_STOP=new Set('up name names a an the and or of to in on at is it its be do does did how can could i my me you your we what which who why when for from by with as that this these those there then so want need would like get got give gives make makes put use using show tell please should will not no all any each every some into one two spreadsheet spreadsheets spreadsheetpro excel formula formulas function functions sheet cell cells column columns row rows table value values work working works calculate calculates'.split(' '));
/* functions whose names are everyday words: written small in a sentence, seldom the function */
const SPFN_PLAIN=new Set('days rows columns row column find search match right left time date day month year second minute hour large small base type rate index info choose exact drop take expand even odd map mode test code char sign text value true false trend growth filter address'.split(' '));
const spfnStem=w=>w.length<5?w:w.replace(/ies$/,'y').replace(/(ings?|ed|es|s)$/,'').replace(/(.)\1$/,'$1');
/* what is said of a function in a few words: its help without the long part the database functions share */
const spfnHelp=n=>String(SPE.D[n]||'').split('. The list has headings')[0],spfnWhat=n=>spfnHelp(n).replace(/^[^)]*\): */,'');
let SPFN_IX=null;const spfnIndex=()=>SPFN_IX||(SPFN_IX=Object.keys(SPE.F).map(n=>[n,new Set((spfnWhat(n).toLowerCase().match(/[a-z]{2,}/g)||[]).filter(w=>!SPFN_STOP.has(w)).map(spfnStem))]));
/* the functions that fit some words, the best first: a name, what people say for it, the words of its help. max: at most so many, and none that fits far worse than the best (0: all) */
function spfnFind(text,max){const all=[...new Set(String(text||'').toLowerCase().match(/#[a-z/0!?]+|[a-z][a-z0-9]*(\.[a-z0-9]+)*/g)||[])].slice(0,40),ws=all.filter(w=>w.length>1&&!SPFN_STOP.has(w)),score=new Map(),add=(n,s)=>score.set(n,(score.get(n)||0)+s);
 for(const w of all){const N=w.toUpperCase();if(!SPE.F[N])continue;const said=new RegExp('(^|[^A-Za-z])'+N.replace(/\./g,'\\.')+'(?![A-Za-z])').test(String(text));if(said||all.length==1)add(N,20);else if(!SPFN_STOP.has(w))add(N,SPFN_PLAIN.has(w)||w.length<4?3:20)}
 const hit=new Map();for(const w of ws){const s=spfnStem(w),W=w.toUpperCase();for(const[set,fs]of SPFN_SAY)if(set.has(w)||[...set].some(x=>x.length>3&&spfnStem(x)==s))fs.forEach((n,i)=>{add(n,5-i*.6);hit.set(n,(hit.get(n)||0)+1)});
  for(const[n,D]of spfnIndex()){let k=0;if(w.length>2&&n!=W&&n.includes(W))k=n.startsWith(W)?3:1.5;if(D.has(s))k+=2;else if(s.length>3&&[...D].some(d=>d.length>3&&(d.startsWith(s)||s.startsWith(d))))k+=1;if(k){add(n,k);hit.set(n,(hit.get(n)||0)+1)}}}
 const o=[...score].map(([n,s])=>[n,(s+(hit.get(n)>1?hit.get(n)*1.5:0))*(spfnOld(n)&&s<20?.4:1)]).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1));return(max?o.filter(x=>x[1]>=o[0][1]*.35).slice(0,max):o).map(x=>x[0])}
/* what Blitzen is given for a question about a spreadsheet: under 200 words, facts alone */
function spfnSay(text){const L=['SpreadsheetPro is Rudolf OS\'s spreadsheet (.xlsx, .csv, .RSHEET). A formula is typed in a cell and begins with =, such as `=SUM(B2:B10)`; values are separated by commas. It has '+Object.keys(SPE.F).length+' functions, as in Excel; Insert › Function… lists them by group and finds them by plain words.'];
 const f=spfnFind(text,6);if(f.length){L.push('Functions that fit the question:');let n=L.join(' ').split(/\s+/).length;for(const x of f){const l='- '+spfnHelp(x)+' (group: '+spfnGroup(x)+')';n+=l.split(/\s+/).length;if(n>190)break;L.push(l)}}
 else L.push('Its groups: '+Object.keys(SP_GROUPS).join('; ')+'.');return L.join('\n')}

/* ===== 1.4.5 (sprof45): SpreadsheetPro's book and its files, without the page: a new book, typed input, .RSHEET
   (version 2, and version 1 from the old Spreadsheet), CSV, Excel .xlsx (read and written through JSZip), templates.
   A book: {sheets:[sheet],names:{NAME:{ref,sheet}},active}. A sheet: {id,name,color,cells:Map(r*702+c → cell),
   cw:{c:px},rh:{r:px},hid:{r:1},hc:{c:1},freeze:{r,c},merges:[{r0,c0,r1,c1}],cf:[rule],dv:[rule],cm:{k:text},
   charts:[chart],filter,tables:[table] (sptable165.js),grid,print}. A cell: {v} or {f:'=…'} (its result in .val; sp: filled by another cell's formula, spreng45.js), and st, a style object that is
   never changed in place (a change makes a new one), and ln, its link (spxh65.js). ===== */
const SPM=SPE.MAXC,SPR=SPE.MAXR;
function spSheet(name,id){return{id,name,color:'',cells:new Map(),cw:{},rh:{},hid:{},hc:{},freeze:{r:0,c:0},merges:[],cf:[],dv:[],cm:{},charts:[],filter:null,tables:[],grid:true,print:{}}}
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
  cw:s.cw,rh:s.rh,hid:s.hid,hc:s.hc,freeze:s.freeze,merges:s.merges,cf:s.cf,dv:s.dv,cm:s.cm,charts:s.charts.map(c=>c.xl==null?c:{...c,xl:xm.get(c.xl)}),filter:s.filter?{r0:s.filter.r0,c0:s.filter.c0,r1:s.filter.r1,c1:s.filter.c1,cr:s.filter.cr||{}}:null,...(s.tables&&s.tables.length?{tables:s.tables}:{}),grid:s.grid!==false,print:s.print||{},...(s.hidden?{hidden:s.hidden}:{})})),...(b.ext?{ext:b.ext}:{}),...(xl.length?{xch:xl,...(b.theme?{theme:b.theme}:{})}:{})})}
/* what a cell keeps from an Excel file besides its formula (spreng45.js, "values kept from a file") */
const spOkV=v=>typeof v=='number'||typeof v=='boolean'||typeof v=='string'?v:v&&typeof v=='object'&&/^#[A-Z0-9/!?_]{2,20}$/.test(v.e)?{e:v.e}:null;
const spAr=(h,w,dy)=>({h:Math.max(1,Math.min(SPR,Math.trunc(+h)||1)),w:Math.max(1,Math.min(SPM,Math.trunc(+w)||1)),dy:dy?1:0});
const spBig=ar=>ar&&(ar.h>1||ar.w>1);
function spKeep(c){if(c.f==null)return null;const o={};if(c.kp&&c.hd)o.k=c.hd==1?[c.kp.v]:[];if(c.ar)o.a={h:c.ar.h,w:c.ar.w,dy:c.ar.dy};if(c.tf)o.t=c.tf;return o.k||o.a||o.t?o:null}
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
  const used=new Set();o.sheets.forEach((x,i)=>{const s=spSheet(String(x.name||'Sheet'+(i+1)).slice(0,31),i+1);s.color=typeof x.color=='string'&&/^#[0-9a-f]{3,8}$/i.test(x.color)?x.color:'';
   for(const a of x.cells||[]){if(!Array.isArray(a))continue;const k=+a[0];if(!(k>=0&&k<SPM*SPR))continue;const c={};if(a[2]!=null)c.f=String(a[2]);else{const v=a[1];c.v=spOkV(v)}if(a[3]!=null&&st[a[3]])c.st=st[a[3]];const x=a[4];if(x&&typeof x=='object'&&c.f!=null){if(x.k)c.kp=Array.isArray(x.k)&&x.k.length?{v:spOkV(x.k[0])}:{};if(x.a)c.ar=spAr(x.a.h,x.a.w,x.a.dy);if(typeof x.t=='string')c.tf=x.t.slice(0,8192)}const ln=spLinkOk(a[5]);if(ln)c.ln=ln;s.cells.set(k,c)}
   const obj=v=>v&&typeof v=='object'&&!Array.isArray(v)?v:{};const arr=v=>Array.isArray(v)?v:[];
   s.cw=obj(x.cw);s.rh=obj(x.rh);s.hid=obj(x.hid);s.hc=obj(x.hc);s.freeze=x.freeze&&typeof x.freeze=='object'?{r:+x.freeze.r||0,c:+x.freeze.c||0}:{r:0,c:0};
   s.merges=arr(x.merges).filter(m=>m&&m.r1>=m.r0&&m.c1>=m.c0);s.cf=arr(x.cf);s.dv=arr(x.dv);s.cm=obj(x.cm);s.charts=spChartsClean(arr(x.charts),xch.length);for(const c of s.charts)if(c.xl!=null&&!xch[c.xl])delete c.xl;s.charts=s.charts.filter(c=>c.type!='other'||c.xl!=null);s.filter=x.filter&&typeof x.filter=='object'?x.filter:null;s.tables=spTblClean(x.tables,s,used);s.grid=x.grid!==false;s.print=obj(x.print);if(x.hidden)s.hidden=x.hidden==2?2:1;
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
/* Table1[Amount], Table1[[#This Row],[Qty]]… as plain references: formulas here hold cell addresses. tables: as spTblList
   (sptable165.js) gives them. at={sheet,r}: where the formula is */
function spTableRefs(f,tables,at){if(!tables.length)return f;let out='',i=0;const abs=(r,c)=>'$'+SPE.colName(c)+'$'+(r+1);
 while(i<f.length){const ch=f[i];if(ch=='"'||ch=="'"){const j=f.indexOf(ch,i+1),e=j<0?f.length:j+1;out+=f.slice(i,e);i=e;continue}
  const m=/^[A-Za-z_\\\u0080-\uffff][A-Za-z0-9_.\\\u0080-\uffff]*/.exec(f.slice(i,i+260));if(!m){out+=ch;i++;continue}
  const w=m[0],t=tables.find(x=>x.name.toUpperCase()==w.toUpperCase()),nx=f[i+w.length];if(!t||nx=='('||nx=='!'||/[!\]]/.test(out.at(-1)||'')){out+=w;i+=w.length;continue}
  let e=i+w.length,items=[],cols=[],range=false,bad=false;
  if(nx=='['){let d=0,cur='',j=e,q=-1;for(;j<f.length;j++){const c=f[j];if(c=="'"&&j+1<f.length){cur+=f[q=++j];continue}if(c=='['){d++;cur='';continue}
     if(c==']'){d--;if(cur!==''){if(/^#/.test(cur)&&f[j-cur.length-1]!="'")items.push(cur.toUpperCase());else cols.push(cur);cur=''}if(!d)break;continue}
     if(d==1&&/[\s,:]/.test(c)&&(cur===''||f[j-1]==']'&&j-1!=q)){if(c==':')range=true;cur='';continue}cur+=c}if(d)bad=true;e=j+1}
  const ci=cols.map(n=>t.cols.findIndex(x=>x.toUpperCase()==n.toUpperCase()));if(ci.some(x=>x<0)||cols.length>2||cols.length==2&&!range)bad=true;
  let r0=t.r0+t.head,r1=t.r1-t.tot;const has=x=>items.includes(x);
  if(items.length==1&&has('#THIS ROW')){if(at.sheet!==t.sheet||at.r<r0||at.r>r1)bad=true;r0=r1=at.r}
  else if(items.length==1&&has('#TOTALS')){if(!t.tot)bad=true;r0=r1=t.r1}else if(items.length==1&&has('#HEADERS')){if(!t.head)bad=true;r0=r1=t.r0}
  else if(has('#ALL')){r0=t.r0;r1=t.r1}else if(items.length){if(!items.every(x=>/^#(DATA|HEADERS|TOTALS)$/.test(x))||!has('#DATA'))bad=true;if(has('#HEADERS'))r0=t.r0;if(has('#TOTALS'))r1=t.r1}
  if(bad){out+=f.slice(i,e);i=e;continue}
  const c0=t.c0+(ci.length?Math.min(...ci):0),c1=ci.length?t.c0+Math.max(...ci):t.c1;
  out+=(at.sheet===t.sheet?'':"'"+t.sheet.replace(/'/g,"''")+"'!")+(has('#THIS ROW')?'$'+SPE.colName(c0)+(r0+1)+(c1>c0?':$'+SPE.colName(c1)+(r0+1):''):abs(r0,c0)+(r1>r0||c1>c0||!items.length?':'+abs(r1,c1):''));i=e}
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
 const b=spBookNew();b.sheets=[];let id=1;const tables=[],todo=[],used=new Set(),B={x12:/^\s*12\./.test(offEl(await rd('docProps/app.xml'),'AppVersion')?.textContent||''),chid:0,chleft:2e7,chgot:0};const meta=await rd('xl/metadata.xml'),dynX=!!offEls(meta,'metadataType').find(m=>m.getAttribute('name')=='XLDAPR');
 for(const sh of offEls(offEl(wb,'sheets'),'sheet')){const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');const p=target[rid];const x=p&&await rd(p);const s=spSheet(String(sh.getAttribute('name')||'Sheet'+id).slice(0,31),id++);b.sheets.push(s);const hs=/^(hidden|veryHidden)$/.exec(sh.getAttribute('state')||'');if(hs)s.hidden=hs[1]=='hidden'?1:2;if(!x)continue;
  if(x.documentElement.localName!='worksheet'){L.sheet=(L.sheet||0)+1;continue}const srels=await spXRels(rd,p),tbs=[],free=[];let tableFilter=null;
  if(offEl(x,'tablePart'))for(const r of srels){if(r.type!='table')continue;const te=offEl(await rd(spXPath(p,r.to)),'table'),g=te&&spParseRange(te.getAttribute('ref'));
    if(g){const rec={name:te.getAttribute('displayName')||te.getAttribute('name')||'',sheet:s.name,...g,head:te.getAttribute('headerRowCount')=='0'?0:1,tot:+te.getAttribute('totalsRowCount')?1:0,cols:offEls(te,'tableColumn').map(c=>(c.getAttribute('name')||'').replace(/_x000([ad9])_/gi,(a,h)=>String.fromCharCode(parseInt(h,16))).replace(/_x005F_/gi,'_'))};tables.push(rec);tbs.push([te,rec])}}
  const tc=offEl(x,'tabColor');if(tc)s.color=spXColor(tc,theme);
  const pane=offEl(x,'pane');if(pane&&/frozen/.test(pane.getAttribute('state')||'')){s.freeze={r:+pane.getAttribute('ySplit')||0,c:+pane.getAttribute('xSplit')||0}}
  const sv=offEl(x,'sheetView');if(sv&&sv.getAttribute('showGridLines')=='0')s.grid=false;
  offEls(offEl(x,'cols'),'col').forEach(c=>{const a=+c.getAttribute('min')-1,z=Math.min(+c.getAttribute('max')-1,SPM-1),w=+c.getAttribute('width');for(let i=a;i<=z&&i-a<SPM;i++){if(w&&c.getAttribute('customWidth')!='0')s.cw[i]=Math.round(w*7+5);if(c.getAttribute('hidden')=='1')s.hc[i]=1}if(+c.getAttribute('outlineLevel'))L.group=1;if(xfs[+c.getAttribute('style')])L.looks=1});
  const shared={},saved=new Map(),filled=c=>offKids(c,'v').length||offKids(c,'f').length||offKids(c,'is').length;let cut=0;
  for(const row of offEls(offEl(x,'sheetData'),'row')){const r=+row.getAttribute('r')-1;if(r>=SPR){cut+=offKids(row,'c').filter(filled).length;continue}if(+row.getAttribute('outlineLevel'))L.group=1;if(spOn(row,'customFormat')&&xfs[+row.getAttribute('s')])L.looks=1;const ht=row.getAttribute('ht');if(ht&&row.getAttribute('customHeight')=='1')s.rh[r]=Math.round(+ht*4/3);if(row.getAttribute('hidden')=='1')s.hid[r]=1;
   let ci=0;for(const c of offKids(row,'c')){const ref=c.getAttribute('r');const p=ref?SPE.parseA1(ref):{r,c:ci};ci=(p?p.c:ci)+1;if(!p||p.c>=SPM){if(filled(c))cut++;continue}
    const t=c.getAttribute('t')||'n',vEl=offKids(c,'v')[0],fEl=offKids(c,'f')[0],st=xfs[+c.getAttribute('s')||0];let cell=null;if(odd[+c.getAttribute('s')||0]||t=='s'&&rich.has(+vEl?.textContent))L.looks=1;
    if(fEl){let f=fEl.textContent;const si=fEl.getAttribute('si');if(fEl.getAttribute('t')=='shared'){if(f)shared[si]={f,r:p.r,c:p.c};else if(shared[si])f=SPE.copyFormula('='+shared[si].f,p.r-shared[si].r,p.c-shared[si].c).slice(1)}if(f){cell={f:'='+spXIn(f)};if(tables.length||/\[/.test(f))cell.tf=f;let sv;const tx=vEl?vEl.textContent:'';if(t=='str')sv=tx;else if(vEl)sv=t=='s'?ss[+tx]??'':t=='b'?tx=='1':t=='e'?{e:tx}:dated(+tx,st);
      if(fEl.getAttribute('t')=='array'){const g=spParseRange(fEl.getAttribute('ref'));cell.ar=g&&g.r0==p.r&&g.c0==p.c?spAr(g.r1-g.r0+1,g.c1-g.c0+1,dynX&&c.getAttribute('cm')):spAr(1,1,dynX&&c.getAttribute('cm'))}
      todo.push([s,p.r,cell,sv,p.c]);saved.set(cell,sv)}}
    if(!cell){let v=null;const tx=vEl?vEl.textContent:'';if(t=='s')v=ss[+tx]??'';else if(t=='inlineStr')v=offEls(c,'t').map(e=>e.textContent).join('');else if(t=='str')v=tx;else if(t=='b')v=tx=='1';else if(t=='e')v=spOkV({e:tx})||tx;else if(vEl)v=dated(+tx,st);if(v==null&&!st)continue;cell={v}}
    if(st)cell.st=st;s.cells.set(spK(p.r,p.c),cell)}}
  offEls(offEl(x,'mergeCells'),'mergeCell').forEach(m=>{const g=spParseRange(m.getAttribute('ref'));if(g)s.merges.push(g)});
  if(cut)L.cut=(L.cut||0)+cut;const C={rd,p,rels:srels,theme,dxfs,L,off,people,free,saved:c=>saved.get(c)};for(const[te,rec]of tbs)if(!spXTblIn(te,s,rec,C,used)){L.table=(L.table||0)+1;tableFilter=tableFilter||offKids(te,'autoFilter')[0]}C.tableFilter=tableFilter;await spXSheetIn(x,s,C);for(const r of free)delete s.hid[r];await spXChartsIn(x,s,{rd,p,rels:srels,theme,L,book:B});
 }
 offEls(offEl(wb,'definedNames'),'definedName').forEach(d=>{const n=String(d.getAttribute('name')||'').toUpperCase();const at=d.getAttribute('localSheetId'),own=at==null?null:b.sheets[+at];if(!n||n.startsWith('_XLNM')){const k=/^_xlnm\.(Print_Area|Print_Titles)$/i.exec(d.getAttribute('name')||'');if(k&&own)spXPrintName(own,/area/i.test(k[1])?'Print_Area':'Print_Titles',d.textContent,L);return}
  /* a name can belong to one sheet; here every name is the workbook's, and that one wins */if(b.names[n]&&(own||b.names[n].own)){L.name=1;if(own)return}const tx=spTableRefs(spXIn(d.textContent),tables,{sheet:null,r:-1}),m=/^(?:'((?:[^']|'')+)'|([^'!()\[\]{},:;+*/&=<>^" -]+))!(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d+:\$?\d+)$/.exec(tx);
  /* a name may also be a number, a text or a formula: kept as it is, with raw so that saving puts no sheet before it */
  b.names[n]=m?{ref:m[3],sheet:(m[1]||m[2]).replace(/''/g,"'")}:{ref:tx,sheet:b.sheets[0]&&b.sheets[0].name,raw:1};if(own)b.names[n].own=1;if(tx!==spXIn(d.textContent))b.names[n].tf=d.textContent});for(const v of Object.values(b.names))delete v.own;
 /* what cannot be worked out here keeps the value the file has for it. SUMPRODUCT is among them: it may be given whole ranges to compare */
 for(const[s,r,cell,sv,c]of todo){const tf=cell.tf,at={sheet:s.name,r,c};delete cell.tf;const f=spTableRefs(sptOwn(cell.f,tables,at),tables,at);if(tf!=null&&f!==cell.f)cell.tf=tf;cell.f='='+SPE.fromFile(f.slice(1));if(sv===undefined)continue;if(!cell.ar&&!/SUMPRODUCT\(/i.test(cell.f)){try{cell.ast=SPE.parse(cell.f.slice(1))}catch(e){}if(!SPE.lacks(cell.ast,b.names))continue}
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
 const dxfs=[],dxf=x=>idx(dxfs,x),notes=[],lrels=[],tl=spTblList(b),tbls=[];let tbn=0;const sheetsXml=b.sheets.map((s,si)=>{const fh=spFilterHides(s),note=spXCommentsOut(s);notes.push(note);const{r1,c1}=spUsed(s);const rows=new Map();for(const[k,c]of s.cells){const r=Math.floor(k/SPM);if(!rows.has(r))rows.set(r,[]);rows.get(r).push([k%SPM,c])}
  let o=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`;
  const fits=spFits(s.print||{});if(s.color||fits)o+=`<sheetPr>${s.color?`<tabColor rgb="${rgb(s.color)}"/>`:''}${fits?'<pageSetUpPr fitToPage="1"/>':''}</sheetPr>`;o+=`<dimension ref="A1${r1>=0?':'+SPE.a1(Math.max(0,r1),Math.max(0,c1)):''}"/>`;
  o+=`<sheetViews><sheetView workbookViewId="0"${si==(b.active||0)?' tabSelected="1"':''}${s.grid===false?' showGridLines="0"':''}>`;if(s.freeze&&(s.freeze.r||s.freeze.c))o+=`<pane${s.freeze.c?` xSplit="${s.freeze.c}"`:''}${s.freeze.r?` ySplit="${s.freeze.r}"`:''} topLeftCell="${SPE.a1(s.freeze.r,s.freeze.c)}" activePane="${s.freeze.r&&s.freeze.c?'bottomRight':s.freeze.r?'bottomLeft':'topRight'}" state="frozen"/>`;o+=`</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
  const cws=Object.keys(s.cw).map(Number).concat(Object.keys(s.hc).map(Number)).filter((v,i,a)=>a.indexOf(v)==i).sort((a,c)=>a-c);if(cws.length)o+='<cols>'+cws.map(c=>`<col min="${c+1}" max="${c+1}" width="${(((s.cw[c]??80)-5)/7).toFixed(2)}" customWidth="1"${s.hc[c]?' hidden="1"':''}/>`).join('')+'</cols>';
  o+='<sheetData>';const rk=[...new Set([...rows.keys(),...Object.keys(s.rh).map(Number),...Object.keys(s.hid).map(Number),...Object.keys(fh).map(Number)])].filter(r=>r>=0&&r<SPR).sort((a,c)=>a-c);
  for(const r of rk){const cs=(rows.get(r)||[]).sort((a,c)=>a[0]-c[0]);o+=`<row r="${r+1}"${s.rh[r]!=null?` ht="${(s.rh[r]*.75).toFixed(2)}" customHeight="1"`:''}${s.hid[r]||fh[r]?' hidden="1"':''}>`;
   for(const[c,cell]of cs){const a=SPE.a1(r,c),xs=xfOf(cell.st),sa=xs?` s="${xs}"`:'';let v=spVal(cell);if(SPE.isE(v)&&/^#(SPILL|CALC|CIRCULAR)!$/.test(v.e))v={e:'#VALUE!'};/* as Excel writes them */
    if(cell.f!=null){const res=v==null?'':SPE.isE(v)?`<v>${X(v.e)}</v>`:`<v>${X(typeof v=='boolean'?(v?1:0):v)}</v>`;const t=SPE.isE(v)?' t="e"':typeof v=='string'?' t="str"':typeof v=='boolean'?' t="b"':'';const g=SPE.areaOf(cell),many=!cell.ar&&(!!g||SP_SPILL.test(cell.f.replace(/"[^"]*"/g,''))||!cell.kp&&SPE.isMany(cell,b.names)),f=spTblF(b,tl,s,r,c,cell)??spXOut(cell.f.slice(1),many||!!cell.ar),ar=cell.ar||(many?{h:g?g.r1-g.r0+1:1,w:g?g.c1-g.c0+1:1,dy:1}:null);if(ar&&ar.dy)dyn=true;o+=`<c r="${a}"${sa}${t}${ar&&ar.dy?' cm="1"':''}><f${ar?` t="array" ref="${spRangeStr({r0:r,c0:c,r1:r+ar.h-1,c1:c+ar.w-1})}"`:''}>${X(f)}</f>${res}</c>`}
    else if(v==null)o+=`<c r="${a}"${sa}/>`;else if(SPE.isE(v))o+=`<c r="${a}"${sa} t="e"><v>${X(v.e)}</v></c>`;else if(typeof v=='number')o+=`<c r="${a}"${sa}><v>${v}</v></c>`;else if(typeof v=='boolean')o+=`<c r="${a}"${sa} t="b"><v>${v?1:0}</v></c>`;else o+=`<c r="${a}"${sa} t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`}
   o+='</row>'}
  o+='</sheetData>'+spXFilterOut(s);if(s.merges.length)o+=`<mergeCells count="${s.merges.length}">`+s.merges.map(m=>`<mergeCell ref="${spRangeStr(m)}"/>`).join('')+'</mergeCells>';
  const lr=[],lm=new Map();lrels.push(lr);const links=spXLinksOut(s,u=>{let id=lm.get(u);if(!id){lm.set(u,id='rIdh'+(lm.size+1));lr.push([id,SP_NSR+'/hyperlink',u,1])}return id});
  const tx=spXTblsOut(b,tl,s,tbn),tparts=tx.length?`<tableParts count="${tx.length}">${tx.map((x,i)=>{lr.push(['rIdt'+(i+1),SP_NSR+'/table',`../tables/table${tbn+i+1}.xml`]);return`<tablePart r:id="rIdt${i+1}"/>`}).join('')}</tableParts>`:'';tbn+=tx.length;tbls.push(...tx);
  return o+spXCfOut(s,dxf)+spXDvOut(s)+links+spXPageOut(s)+(draws[si]?'<drawing r:id="rId3"/>':'')+(note?'<legacyDrawing r:id="rId1"/>':'')+tparts+'</worksheet>'});
 const nfXml=nfList.length?`<numFmts count="${nfList.length}">${nfList.map((f,i)=>`<numFmt numFmtId="${164+i}" formatCode="${X(f)}"/>`).join('')}</numFmts>`:'';
 z.file('xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${nfXml}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${dxfs.length?`<dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>`:''}</styleSheet>`);
 sheetsXml.forEach((x,i)=>z.file(`xl/worksheets/sheet${i+1}.xml`,x));
 const RELS=l=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id,t,to,ext])=>`<Relationship Id="${X(id)}" Type="${X(t)}" Target="${X(to)}"${ext?' TargetMode="External"':''}/>`).join('')}</Relationships>`,ext=b.ext||[];
 const parts=tbls.map((x,i)=>{z.file(`xl/tables/table${i+1}.xml`,x);return['tables/table'+(i+1),'openxmlformats-officedocument.spreadsheetml.table']}),themed=b.theme&&spXchUsed(b)[0].length;if(themed){z.file('xl/theme/theme1.xml',b.theme);parts.push(['theme/theme1','openxmlformats-officedocument.theme'])}const MSC='http://schemas.microsoft.com/office/2011/relationships/';notes.forEach((n,i)=>{const d=draws[i],r=[...lrels[i]];if(n){z.file(`xl/comments${i+1}.xml`,n.x);z.file(`xl/drawings/vmlDrawing${i+1}.vml`,n.v);r.push(['rId1',SP_NSR+'/vmlDrawing',`../drawings/vmlDrawing${i+1}.vml`],['rId2',SP_NSR+'/comments',`../comments${i+1}.xml`])}
  if(d){z.file(`xl/drawings/drawing${i+1}.xml`,d.x);r.push(['rId3',SP_NSR+'/drawing',`../drawings/drawing${i+1}.xml`]);parts.push([`drawings/drawing${i+1}`,'openxmlformats-officedocument.drawing']);let k=parts.filter(p=>p[0].startsWith('charts/chart')).length;
   z.file(`xl/drawings/_rels/drawing${i+1}.xml.rels`,RELS(d.parts.map((c,j)=>['rId'+(j+1),SP_NSR+'/chart',`../charts/chart${k+j+1}.xml`])));for(const c of d.parts){k++;z.file(`xl/charts/chart${k}.xml`,c.x);parts.push([`charts/chart${k}`,'openxmlformats-officedocument.drawingml.chart']);const l=[];if(c.s){z.file(`xl/charts/style${k}.xml`,c.s);l.push(['rId1',MSC+'chartStyle',`style${k}.xml`]);parts.push([`charts/style${k}`,'ms-office.chartstyle'])}if(c.c){z.file(`xl/charts/colors${k}.xml`,c.c);l.push(['rId2',MSC+'chartColorStyle',`colors${k}.xml`]);parts.push([`charts/colors${k}`,'ms-office.chartcolorstyle'])}if(l.length)z.file(`xl/charts/_rels/chart${k}.xml.rels`,RELS(l))}}
  if(r.length)z.file(`xl/worksheets/_rels/sheet${i+1}.xml.rels`,RELS(r))});
 ext.forEach((e,i)=>{z.file(`xl/externalLinks/externalLink${i+1}.xml`,e.x);z.file(`xl/externalLinks/_rels/externalLink${i+1}.xml.rels`,RELS(e.r))});
 const dn=Object.entries(b.names||{}).map(([n,v])=>{const at=v.sheet&&!v.raw?`'${String(v.sheet).replace(/'/g,"''")}'!`:'';return`<definedName name="${X(n)}">${X(v.tf&&tl.length&&sptMeans(v.tf,tl,{sheet:null,r:-1})==='='+at+v.ref?v.tf:at+spXOut(v.ref))}</definedName>`}).join('')+b.sheets.map(spXSheetNames).join('');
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

/* ===== 1.6.5 (spxc65, plan-1.6.5 Part 17 item 1c): charts, and charts in Excel files both ways. A chart's data is either one
   range of its own sheet, ch.rg (made here), or, from an Excel file, a list of series: ch.ser=[{n,c,v}] (name, categories or
   x, values), each a number that points into ch.xf (references as Excel writes them), {t:text} or {l:[values]}.
   ch.xl points into the book's xch: the file's own XML of the chart, which goes back into the file with its references kept
   up to date, so that a chart keeps the look SpreadsheetPro does not draw, until it is changed in the chart's own window.
   ch.ca: the file's values for a reference that cannot be followed here (another workbook). A file's text is data: it is
   drawn through offEsc and written through offX, never as markup. ===== */
const SP_DW=80,SP_DH=20,SP_NSC='http://schemas.openxmlformats.org/drawingml/2006/chart',SP_NSA='http://schemas.openxmlformats.org/drawingml/2006/main',SP_NSD='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',SP_EMU=9525;
const spPie=t=>/^(pie|doughnut)$/.test(t);
/* ---- where columns and rows begin, in pixels ---- */
function spGeo(s){const cx=new Float64Array(SPM+1),ry=new Float64Array(SPR+1);for(let c=0;c<SPM;c++)cx[c+1]=cx[c]+(s.hc[c]?0:(s.cw[c]??SP_DW));
 /* rows without a height of their own grow to fit large text */const big={};for(const[k,cl]of s.cells){const z=cl.st&&cl.st.sz;if(z>12){const r=Math.floor(k/SPM);big[r]=Math.max(big[r]||0,Math.round(z*4/3*1.3+3))}}
 const fh=s._fh||(s.filter?spFilterHides(s):{});for(let r=0;r<SPR;r++)ry[r+1]=ry[r]+(s.hid[r]||fh[r]?0:(s.rh[r]??Math.max(SP_DH,big[r]||0)));return{cx,ry}}
const spAtPx=(a,v)=>{let lo=0,hi=a.length-2;v+=1e-6;while(lo<hi){const m=(lo+hi+1)>>1;if(a[m]<=v)lo=m;else hi=m-1}return lo};
/* charts read from a file are placed by cells; their pixels are known once the filters are (after a recalculation) */
function spChartsPlace(b){for(const s of b.sheets){if(!s.charts.some(c=>c.at))continue;const{cx,ry}=spGeo(s);
  for(const ch of s.charts){const a=ch.at;if(!a)continue;delete ch.at;const X=p=>cx[Math.min(SPM,p[0])]+p[1],Y=p=>ry[Math.min(SPR,p[2])]+p[3];ch.x=a.f?X(a.f):a.p[0];ch.y=a.f?Y(a.f):a.p[1];ch.w=a.t?X(a.t)-ch.x:a.z[0];ch.h=a.t?Y(a.t)-ch.y:a.z[1];ch.w=Math.min(20000,Math.max(20,ch.w));ch.h=Math.min(20000,Math.max(20,ch.h))}}}
/* ---- references: Sheet1!$A$1:$A$9, or several in brackets. A part that is no plain range (a name, another workbook) is {raw} ---- */
const spQName=n=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)&&!/^([A-Za-z]{1,3}\d+|[rc]\d*|r\d*c\d*)$/i.test(n)?n+'!':spQuoted(n);
function spRefParts(f){let t=String(f||'').trim();if(/^\(.*\)$/s.test(t))t=t.slice(1,-1);const l=t.length>8000?[t]:t.split(/,(?=(?:[^']|'[^']*')*$)/);
 return l.map(p=>{p=p.trim();const m=/^(?:'((?:[^']|'')+)'|([^'!()\[\]{},:;+*/&=<>^" ]+))!(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d+:\$?\d+)$/.exec(p),n=m&&(m[1]?m[1].replace(/''/g,"'"):m[2]),g=m&&!/[[\]]/.test(n)&&spParseRange(m[3]);return g&&g.r1<SPR&&g.c1<SPM?{s:n,g}:{raw:p}})}
const spRefStr=ps=>{const o=ps.map(p=>p.raw??spQName(p.s)+spAbs(p.g));return o.length>1?'('+o.join(',')+')':o[0]||''};
/* fn({s,g}) gives the part as it is now, or null when its cells are gone. What does not change stays as the file wrote it */
function spRefMap(f,fn){let ch=false;const ps=spRefParts(f).map(p=>{if(p.raw!=null)return p;const q=fn(p);if(!q){ch=true;return{raw:'#REF!'}}if(q.s!==p.s||spRangeStr(q.g)!=spRangeStr(p.g))ch=true;return q});return ch?spRefStr(ps):f}
const spChartMap=(ch,fn)=>{if(ch.xf)ch.xf=ch.xf.map(f=>spRefMap(f,fn))};
/* the ranges a reference means now: [{s: sheet, g}], or null when it cannot be followed */
function spRefFind(f,b){const o=[];for(const p of spRefParts(f)){let q=p;if(p.raw!=null){const m=/^(?:(?:'(?:[^']|'')+'|[^'!]+)!)?([^!'"(),:]+)$/.exec(p.raw),n=m&&!/^#/.test(m[1])&&!/^'?\[[1-9]/.test(p.raw)&&b.names&&b.names[m[1].toUpperCase()];q=n&&!n.raw&&{s:n.sheet,g:spParseRange(n.ref)};if(!q||!q.g)return null}
  const s=b.sheets.find(x=>x.name.toUpperCase()==String(q.s).toUpperCase());if(!s)return null;o.push({s,g:q.g})}return o}
const SP_CHROWS=2000,SP_CHSER=50;
/* the cells of a reference, hidden ones left out: [cell or undefined]. max: how many at most */
function spRefCells(ps,all,max){const o=[];for(const{s,g}of ps){const fh=s._fh||(s.filter?s._fh=spFilterHides(s):{}),r1=g.r1-g.r0>SP_CHROWS?Math.min(g.r1,Math.max(g.r0,spUsed(s).r1)):g.r1;for(let r=g.r0;r<=r1;r++){if(!all&&(s.hid[r]||fh[r]))continue;for(let c=g.c0;c<=g.c1;c++){if(!all&&s.hc[c])continue;if(o.length>=max)return o;o.push(s.cells.get(spK(r,c)))}}}return o}
/* ---- a chart's data ---- */
/* how the one range of a chart made here is read: is the first row headings, the first column categories, the series in columns */
function spChartLay(ch,s){const R=spParseRange(ch.rg);if(!R)return null;const rows=[],at=[],fh=s._fh||{};for(let r=R.r0;r<=Math.min(R.r1,R.r0+SP_CHROWS);r++){if(s.hid[r]||fh[r])continue;const row=[];for(let c=R.c0;c<=Math.min(R.c1,R.c0+SP_CHSER);c++)row.push(spVal(s.cells.get(spK(r,c))));rows.push(row);at.push(r)}
 if(!rows.length)return null;const hdr=rows[0].slice(1).some(v=>typeof v=='string')||rows.length>1&&rows[0].every(v=>typeof v!='number'&&v!=null)&&rows.slice(1).some(r=>r.some(v=>typeof v=='number'));
 const body=hdr?rows.slice(1):rows;const catCol=body.length&&body.every(r=>typeof r[0]!='number'||ch.type=='scatter')&&rows[0].length>1;const byCol=ch.by?ch.by=='c':body.length>=rows[0].length-(catCol?1:0);return{R,rows,at,hdr,body,catCol:!!catCol,byCol}}
const spChNum=v=>typeof v=='number'&&isFinite(v)?v:null;
function spChartData(ch,s,b){if(ch.ser){const S=spChartSeries(ch,s,b),xy=ch.type=='scatter',xs=q=>{const a=q.c?q.c.a:[];return q.v.a.map((v,i)=>a.length&&a.every(x=>typeof x.v=='number'||x.v==null)?spChNum(a[i]?.v)??NaN:i+1)};
  const w=S.find(q=>q.c&&q.c.a.length),n=Math.max(0,...S.map(q=>q.v.a.length));let cats=xy?S[0]?xs(S[0]):[]:w?w.c.a.map(x=>x.t):Array.from({length:n},(_,i)=>String(i+1));if(!xy)while(cats.length<n)cats.push('');
  const series=S.map((q,i)=>({name:q.n?q.n.t:'Series '+(i+1),vals:q.v.a.map(x=>spChNum(x.v)),...(xy?{xs:xs(q)}:{}),...(ch.colors&&ch.colors[i]?{color:ch.colors[i]}:{})}));return{cats,series}}
 const L=spChartLay(ch,s);if(!L)return{cats:[],series:[]};const{R,rows,at,hdr,body,catCol,byCol}=L,cats=[],series=[];
 if(byCol){body.forEach((r,i)=>cats.push(catCol?(r[0]==null?'':typeof r[0]=='number'?SPE.fmtValue(r[0],(s.cells.get(spK(at[i+(hdr?1:0)],R.c0))||{}).st?.nf):String(r[0])):String(i+1)));for(let j=catCol?1:0;j<rows[0].length;j++)series.push({name:hdr?String(rows[0][j]??''):'Series '+(series.length+1),vals:body.map(r=>typeof r[j]=='number'?r[j]:null)})}
 else{const start=catCol?1:0;for(let j=start;j<rows[0].length;j++)cats.push(hdr?String(rows[0][j]??''):String(j));body.forEach((r,i)=>series.push({name:catCol?String(r[0]??''):'Series '+(i+1),vals:r.slice(start).map(v=>typeof v=='number'?v:null)}))}
 if(ch.type=='scatter'&&catCol&&byCol)body.forEach((r,i)=>cats[i]=typeof r[0]=='number'?r[0]:i+1);
 (ch.colors||[]).forEach((c,i)=>{if(series[i]&&c)series[i].color=c});return{cats,series}}
/* each series with its references: [{n:{f,t}, c:{f,a}, v:{f,a}}]; f the reference ('' when the file has the values themselves),
   a the cells as [{v: value, t: text}]. A chart of one range is taken apart the way it is read above */
function spChartSeries(ch,s,b){const one=c=>({v:spVal(c),t:spText(c)}),all=!!ch.hv,lit=l=>l.slice(0,SP_CHROWS+1).map(v=>({v,t:v==null?'':String(v)}));
 const get=(f,deep)=>{const ps=spRefFind(f,b);if(!ps)return null;if(deep){const g=ps[0]&&ps[0].g;if(ps.length==1&&g.r1>g.r0&&g.c1>g.c0)ps[0]={s:ps[0].s,g:deep=='c'?{...g,c0:g.c1}:{...g,r0:g.r1}}}return spRefCells(ps,all,SP_CHROWS+1).map(one)};
 if(ch.ser)return ch.ser.slice(0,SP_CHSER+1).map(q=>{const val=(x,deep)=>x==null?null:typeof x=='object'?{f:'',a:lit(x.l||[])}:{f:ch.xf[x],a:get(ch.xf[x],deep)||lit(ch.ca&&ch.ca[x]||[])};const v=val(q.v)||{f:'',a:[]};
   const g=v.f?spRefParts(v.f)[0].g:null,n=q.n==null?null:typeof q.n=='object'?{f:'',t:String(q.n.t??'')}:(x=>({f:x.f,t:x.a.map(y=>y.t).filter(Boolean).join(' ')}))(val(q.n));return{n,c:val(q.c,g&&g.r1==g.r0&&g.c1>g.c0?'r':'c'),v}});
 const L=spChartLay(ch,s);if(!L)return[];const{R,at,hdr,catCol,byCol}=L,q=spQName(s.name),r1=Math.min(R.r1,Math.max(R.r0,spUsed(s).r1)),ref=(a,c,z,d)=>{const f=q+spAbs({r0:a,c0:c,r1:Math.max(a,z),c1:Math.max(c,d)});return{f,a:get(f)||[]}},nm=(r,c)=>({f:q+spAbs({r0:r,c0:c,r1:r,c1:c}),t:spText(s.cells.get(spK(r,c)))}),o=[];
 const r0=hdr?at[1]??at[0]:at[0],c0=R.c0+(catCol?1:0),c1=Math.min(R.c1,R.c0+SP_CHSER);
 if(byCol)for(let c=c0;c<=c1;c++)o.push({n:hdr?nm(at[0],c):null,c:catCol?ref(r0,R.c0,r1,R.c0):null,v:ref(r0,c,r1,c)});
 else for(const r of hdr?at.slice(1):at){if(o.length>SP_CHSER)break;o.push({n:catCol?nm(r,R.c0):null,c:hdr?ref(at[0],c0,at[0],c1):null,v:ref(r,c0,r,c1)})}
 return o}
/* a chart's title may be a cell's, or the name of its only series (Excel's rule when none is given) */
function spChartTitle(ch,s,b){if(ch.tf!=null&&ch.xf){const ps=spRefFind(ch.xf[ch.tf],b);return ps?spRefCells(ps,true,50).map(spText).filter(Boolean).join(' '):ch.title||''}if(ch.ta&&ch.ser&&ch.ser.length==1)return spChartSeries(ch,s,b)[0].n?.t||'';return ch.title||''}
/* the one range (and the way it is read) that gives exactly this chart's series, or null */
function spChartRange(ch,s,b){if(!ch.ser)return{rg:ch.rg,by:ch.by};let R=null;for(const q of ch.ser)for(const x of[q.n,q.c,q.v]){if(x==null)continue;if(typeof x=='object')return null;const ps=spRefParts(ch.xf[x]);if(ps.length!=1||ps[0].raw!=null||ps[0].s.toUpperCase()!=s.name.toUpperCase())return null;const g=ps[0].g;R=R?{r0:Math.min(R.r0,g.r0),c0:Math.min(R.c0,g.c0),r1:Math.max(R.r1,g.r1),c1:Math.max(R.c1,g.c1)}:{...g}}
 if(!R)return null;const same=l=>JSON.stringify(l.map(q=>[q.n,q.c,q.v].map(x=>x?spRefStr(spRefParts(x.f)):''))),want=same(spChartSeries(ch,s,b));for(const by of[undefined,'c','r']){const t={type:ch.type,rg:spRangeStr(R),by};if(same(spChartSeries(t,s,b))==want)return{rg:t.rg,by}}return null}
const SP_CKINDS={radarChart:'radar',stockChart:'stock',surfaceChart:'surface',surface3DChart:'surface',bubbleChart:'bubble'};
/* a chart as a picture. A kind SpreadsheetPro does not have is named in its place */
function spChartSVG(c){if(c.type!='other')return offChartSVG(c);const W=c.w||480,H=c.h||300,k=SP_CKINDS[c.kind]||'',l=[(k?'A '+k+' chart':'A chart')+' from an Excel file.','SpreadsheetPro does not draw this kind.','It stays in the file.'];
 return`<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}' font-family='Calibri,Arial,sans-serif' font-size='13'><rect width='100%' height='100%' fill='#fff'/>${c.title?`<text x='${W/2}' y='22' text-anchor='middle' font-size='16' font-weight='bold' fill='#333'>${offEsc(c.title)}</text>`:''}${l.map((t,i)=>`<text x='${W/2}' y='${H/2+(i-1)*18+8}' text-anchor='middle' fill='#555'>${offEsc(t)}</text>`).join('')}</svg>`}
/* ---- read ---- */
/* a colour of a drawing: <a:solidFill> with a colour of its own or the theme's, lighter or darker */
function spXFill(sp,theme){const f=offKids(sp,'solidFill')[0],e=f&&f.children[0];if(!e)return'';const at=n=>e.getAttribute(n)||'',TH=theme||SP_THEME;let c='';
 if(e.localName=='srgbClr')c=/^[0-9a-f]{6}$/i.test(at('val'))?'#'+at('val').toLowerCase():'';else if(e.localName=='sysClr')c=/^[0-9a-f]{6}$/i.test(at('lastClr'))?'#'+at('lastClr').toLowerCase():'';
 else if(e.localName=='schemeClr'){const m={lt1:0,bg1:0,dk1:1,tx1:1,lt2:2,bg2:2,dk2:3,tx2:3,hlink:10,folHlink:11},v=at('val'),a=/^accent([1-6])$/.exec(v);c=TH[a?3+ +a[1]:m[v]]||''}
 if(!c)return'';let[r,g,b]=c.slice(1).match(/../g).map(x=>parseInt(x,16));for(const k of e.children){const p=(+k.getAttribute('val')||0)/1e5;if(k.localName=='lumMod'||k.localName=='lumOff'){const mx=Math.max(r,g,b)/255,mn=Math.min(r,g,b)/255,L=(mx+mn)/2,d=mx-mn,S=d?d/(1-Math.abs(2*L-1)):0,N=Math.min(1,Math.max(0,k.localName=='lumMod'?L*p:L+p)),D=(1-Math.abs(2*N-1))*S;[r,g,b]=[r,g,b].map(v=>d?(N+(v/255-L)/d*D)*255:N*255)}else if(k.localName=='shade')[r,g,b]=[r,g,b].map(v=>v*p);else if(k.localName=='tint')[r,g,b]=[r,g,b].map(v=>v*p+255*(1-p))}
 return'#'+[r,g,b].map(v=>Math.min(255,Math.max(0,Math.round(v))).toString(16).padStart(2,'0')).join('')}
const spXRefEls=x=>[...x.getElementsByTagNameNS('*','*')].filter(e=>e.localName=='f'||e.localName=='sqref');
const spOr=(n,a,d)=>{const v=n&&n.getAttribute(a);return v==null?d:/^(1|true)$/.test(v)};
/* what a chart of Excel 2007 leaves out is off; in later files a missing setting may mean on, and a reader goes by the program
   named in the file. So what is left out is written out, in the order the format asks for */
function spX12(x){const put=(p,n,v,...after)=>{if(!p||offKids(p,n).length)return;const e=x.createElementNS(SP_NSC,(p.prefix?p.prefix+':':'')+n);e.setAttribute('val',v);p.insertBefore(e,[...p.children].find(c=>after.includes(c.localName)||c.localName=='extLst')||null)},of=n=>[...x.getElementsByTagNameNS(SP_NSC,n)],AX=['tickLblPos','spPr','txPr','crossAx'],SER=['pictureOptions','dPt','dLbls','trendline','errBars','cat','val','xVal','yVal','bubbleSize','shape'];
 put(x.documentElement,'roundedCorners',0,'AlternateContent','style','clrMapOvr','protection','chart');for(const c of of('chart'))if(c.parentNode===x.documentElement)put(c,'autoTitleDeleted',0,'view3D','floor','sideWall','backWall','plotArea');for(const n of['title','legend'])for(const e of of(n))put(e,'overlay',0,'spPr','txPr');
 for(const n of['catAx','valAx','dateAx','serAx'])for(const e of of(n)){put(e,'delete',0,'axPos');put(e,'majorTickMark','out','minorTickMark',...AX);put(e,'minorTickMark','none',...AX)}
 for(const n of['barChart','bar3DChart','lineChart','line3DChart','areaChart','area3DChart','scatterChart','radarChart','bubbleChart'])for(const g of of(n)){put(g,'varyColors',0,'ser','dLbls','gapWidth','axId');for(const s of offKids(g,'ser')){if(/^(bar|bubble)/.test(n))put(s,'invertIfNegative',0,...SER);if(/^(line|scatter)/.test(n))put(s,'smooth',0)}}
 for(const e of of('trendline')){put(e,'dispRSqr',0,'dispEq','trendlineLbl');put(e,'dispEq',0,'trendlineLbl')}
 const D=['showLegendKey','showVal','showCatName','showSerName','showPercent','showBubbleSize'];for(const e of[...of('dLbls'),...of('dLbl')])if(!offKids(e,'delete').length)D.forEach((n,i)=>put(e,n,0,...D.slice(i+1),'separator','showLeaderLines','leaderLines'))}
/* one chart part. Gives {ch, x}: the chart and its XML without the parts of the file that do not come along, or null */
function spXChartIn(x,C){const root=x&&x.documentElement,ct=root&&root.localName=='chartSpace'&&offKids(root,'chart')[0],pa=ct&&offKids(ct,'plotArea')[0];if(!pa)return null;
 /* a pivot table is not kept, so its chart becomes one of plain cells; what points at another part of the file (pictures, the shapes drawn on a chart) goes */
 for(const e of offEls(x,'*').filter(e=>/^(pivotSource|pivotFmts)$/.test(e.localName)||e.localName=='ext'&&[...e.children].some(k=>/^pivotOptions/.test(k.localName))))e.remove();
 for(const e of offEls(x,'*'))if([...e.attributes].some(a=>a.namespaceURI==SP_NSR)&&x.contains(e)){let t=e.localName=='blip'&&e.parentNode.localName=='blipFill'?e.parentNode:e;if(t.parentNode.localName=='buBlip')t=t.parentNode;if(t!==root)t.remove()}
 if(C.x12)spX12(x);
 const val=(n,k)=>{const e=offKids(n,k)[0];return e?e.getAttribute('val')??'':null},els=spXRefEls(x).slice(0,5000),ix=new Map(els.map((e,i)=>[e,i])),ch={type:'other',xf:els.map(e=>e.textContent.trim().slice(0,8192)),ser:[],colors:[]},odd=C.odd,ca={};
 const gs=[...pa.children].filter(e=>/Chart$/.test(e.localName)),kind=g=>({bar:val(g,'barDir')=='bar'?'bar':'column',line:'line',area:'area',pie:'pie',ofPie:'pie',doughnut:'doughnut',scatter:'scatter'})[g.localName.replace(/(3D)?Chart$/,'')];if(!gs.length)return null;
 const strange=gs.find(g=>!kind(g)),kinds=new Set(gs.map(kind));if(strange){ch.kind=SP_CKINDS[strange.localName]?strange.localName:'';odd.add((SP_CKINDS[ch.kind]||'another kind of')+' chart')}else ch.type=kind(gs[0]);
 const pts=e=>{const o=[];for(const p of offKids(e,'pt').slice(0,SP_CHROWS+1)){const i=+p.getAttribute('idx');if(Number.isInteger(i)&&i>=0&&i<=SP_CHROWS){while(o.length<i)o.push(null);const t=(offKids(p,'v')[0]||p).textContent.slice(0,1000);o[i]=/^num/.test(e.localName)?isNaN(+t)?null:+t:t}}return o};
 const src=(p,text)=>{if(!p)return undefined;const r=[...p.children].find(e=>/^(numRef|strRef|multiLvlStrRef)$/.test(e.localName)),f=offKids(r,'f')[0];if(f&&ix.has(f)){const i=ix.get(f),k=[...r.children].find(e=>/^(num|str)Cache$/.test(e.localName)),l=k&&pts(k);if(l&&l.length)ca[i]=l;return i}
  if(text){const v=offKids(p,'v')[0];return v?{t:v.textContent.slice(0,255)}:undefined}const l=[...p.children].find(e=>/^(num|str)Lit$/.test(e.localName));return l?{l:pts(l)}:undefined};
 const accent=i=>{const a=(C.theme||SP_THEME)[4+i%6];if(i<6)return a;const e=[a.slice(1)];return'#'+e[0].match(/../g).map(h=>Math.round(parseInt(h,16)*.6).toString(16).padStart(2,'0')).join('')};
 {const l=gs.flatMap(g=>offKids(g,'ser').map(e=>[+(val(e,'order')||0),e])).sort((a,b)=>a[0]-b[0]).map(q=>q[1]).slice(0,SP_CHSER+1);
  for(const[i,e]of l.entries()){const q={},xy=ch.type=='scatter'||offKids(e,'yVal').length,n=src(offKids(e,'tx')[0],1),c=src(offKids(e,xy?'xVal':'cat')[0]),v=src(offKids(e,xy?'yVal':'val')[0]);if(n!==undefined)q.n=n;if(c!==undefined)q.c=c;if(v!==undefined)q.v=v;ch.ser.push(q);
   const sp=offKids(e,'spPr')[0],ln=offKids(sp,'ln')[0],mk=offKids(offKids(e,'marker')[0],'spPr')[0],th=C.theme;if(!spPie(ch.type)){const col=(/line|scatter/.test(ch.type)?(ch.type=='scatter'&&spXFill(mk,th))||spXFill(ln,th)||spXFill(mk,th):spXFill(sp,th))||accent(i);if(col!=OFF_CHART_COLORS[i%10])ch.colors[i]=col}
   else if(!i){const d={};offKids(e,'dPt').forEach(p=>{const k=+val(p,'idx'),c=spXFill(offKids(p,'spPr')[0],th);if(c&&k>=0&&k<=SP_CHROWS)d[k]=c});const n=Math.max(6,...Object.keys(d).map(k=>+k+1)),own=spXFill(sp,th);for(let k=0;k<n;k++){const c=d[k]||own||accent(k);if(c!=OFF_CHART_COLORS[k%10])ch.colors[k]=c}}
   if(offKids(e,'trendline').length)odd.add('trend lines');if(offKids(e,'errBars').length)odd.add('error bars');if(ch.type=='scatter'&&!(ln&&offKids(ln,'noFill').length)&&val(gs[0],'scatterStyle')!='marker')odd.add('the lines between points')}
  for(let k=0;k<ch.colors.length;k++)ch.colors[k]=ch.colors[k]||'';
  if(ch.type!='other'){if(kinds.size>1)odd.add('a chart of two kinds in one');if(gs.some(g=>/tacked$/.test(val(g,'grouping')||'')))odd.add('stacking');if(gs.some(g=>/3D/.test(g.localName)))odd.add('depth');if(gs.some(g=>g.localName=='ofPieChart'))odd.add('the second pie');if(spPie(ch.type)&&ch.ser.length>1)odd.add('all but the first ring')}}
 const ax=[...pa.children].filter(e=>/Ax$/.test(e.localName)),shown=ax.filter(e=>!spOr(offKids(e,'delete')[0],'val',!!offKids(e,'delete')[0])),words=t=>{const r=offKids(offKids(t,'tx')[0],'rich')[0];return offKids(r,'p').map(p=>[...p.children].filter(e=>/^(r|fld)$/.test(e.localName)).map(e=>offKids(e,'t').map(k=>k.textContent).join('')).join('')).filter(Boolean).join(' ').slice(0,255)};
 for(const e of shown){const t=offKids(e,'title')[0],k=/^[bt]$/.test(val(e,'axPos'))?'xt':'yt';if(!t||ch[k])continue;const f=offEls(t,'f')[0];ch[k]=words(t)||(f?String((ca[src(offKids(t,'tx')[0])]||[''])[0]??''):'')}
 if(ch.type!='other'){if(shown.filter(e=>e.localName=='valAx').length>(ch.type=='scatter'?2:1))odd.add('a second scale');if(ax.some(e=>e.localName=='valAx'&&['min','max','logBase'].some(k=>offKids(offKids(e,'scaling')[0],k).length)))odd.add('a scale set by hand')}
 /* Excel's bars begin at the bottom unless told otherwise; SpreadsheetPro's at the top */
 if(ch.type=='bar'){const c=ax.find(e=>/^(cat|date)Ax$/.test(e.localName));if(val(offKids(c,'scaling')[0],'orientation')!='maxMin')ch.rv=1}
 const t=offKids(ct,'title')[0],gone=offKids(ct,'autoTitleDeleted')[0];ch.title='';if(t){const f=offKids(offKids(offKids(t,'tx')[0],'strRef')[0],'f')[0];if(f&&ix.has(f)){ch.tf=ix.get(f);ch.title=String((ca[ch.tf]||(src(offKids(t,'tx')[0]),ca[ch.tf])||[''])[0]??'').slice(0,255)}else ch.title=words(t);if(!offKids(t,'tx').length)ch.ta=1}else if(!spOr(gone,'val',!!gone))ch.ta=1;
 ch.legend=!!offKids(ct,'legend').length;const pv=offKids(ct,'plotVisOnly')[0];if(pv&&!spOr(pv,'val',true))ch.hv=1;ch.ca=ca;
 return{ch,x}}
const SP_CHMAX=4e6;
/* the charts of one sheet, from its drawings. C as in spXSheetIn, with C.book, C.budget (characters of XML still kept) */
async function spXChartsIn(x,s,C){if(!offKids(x.documentElement,'drawing').length)return;const L=C.L,num=(n,k)=>{const e=offKids(n,k)[0],v=e?+e.textContent:0;return isFinite(v)?v:0},px=v=>Math.max(0,Math.min(1e6,(isFinite(+v)?+v:0)/SP_EMU));
 for(const r of C.rels.filter(r=>r.type=='drawing')){const p=spXPath(C.p,r.to),d=await C.rd(p);if(!d||d.documentElement.localName!='wsDr')continue;const rels=await spXRels(C.rd,p);
  for(const a of[...d.documentElement.children]){const one=a.localName=='oneCellAnchor',two=a.localName=='twoCellAnchor';if(!one&&!two&&a.localName!='absoluteAnchor')continue;const gf=offKids(a,'graphicFrame')[0],c=offEl(gf,'chart'),t=c&&rels.find(q=>q.id==c.getAttributeNS(SP_NSR,'id')&&q.type=='chart');if(!t||s.charts.length>=500)continue;
   const cp=spXPath(p,t.to),odd=new Set(),got=spXChartIn(await C.rd(cp),{theme:C.theme,odd,x12:C.book.x12});if(!got)continue;const ch={id:++C.book.chid,...got.ch},at=n=>{const e=offKids(a,n)[0];return[Math.max(0,Math.min(SPM,Math.trunc(num(e,'col')))),px(num(e,'colOff')),Math.max(0,Math.min(SPR,Math.trunc(num(e,'row')))),px(num(e,'rowOff'))]},ext=offKids(a,'ext')[0],pos=offKids(a,'pos')[0],z=[px(ext&&ext.getAttribute('cx')),px(ext&&ext.getAttribute('cy'))];
   ch.at=two?{f:at('from'),t:at('to')}:one?{f:at('from'),z}:{p:[px(pos&&pos.getAttribute('x')),px(pos&&pos.getAttribute('y'))],z};if(!two)ch.an=1;else if(/^(oneCell|absolute)$/.test(a.getAttribute('editAs')||''))ch.ed=a.getAttribute('editAs');
   const nv=offEl(gf,'cNvPr');for(const[k,n]of[['nm','name'],['alt','descr']]){const v=nv&&nv.getAttribute(n);if(v)ch[k]=v.slice(0,k=='nm'?255:2000)}
   const X=new XMLSerializer().serializeToString(got.x),keep={x:X};let size=X.length;for(const q of await spXRels(C.rd,cp)){const k={chartStyle:'s',chartColorStyle:'c'}[q.type];if(!k){if(q.type=='themeOverride')L.looks=1;continue}const y=await C.rd(spXPath(cp,q.to));if(y&&/^(chartStyle|colorStyle)$/.test(y.documentElement.localName)){keep[k]=new XMLSerializer().serializeToString(y);size+=keep[k].length}}
   if(X.length<=SP_CHMAX&&size<=C.book.chleft){C.book.chleft-=size;const l=C.book.xch=C.book.xch||[];ch.xl=l.push(keep)-1}else if(ch.type=='other')continue;else if(odd.size)L.chlook=(L.chlook||0)+1;
   if(ch.xl!=null&&odd.size){L.cdraw=L.cdraw||new Set();for(const w of odd)L.cdraw.add(w);ch.odd=[...odd]}s.charts.push(ch);C.book.chgot++}}
 }
/* values the file gave are needed only for references that cannot be followed here */
function spChartsKnown(b){for(const s of b.sheets)for(const ch of s.charts)if(ch.ca){for(const i of Object.keys(ch.ca))if(spRefFind(ch.xf[i],b))delete ch.ca[i];if(!Object.keys(ch.ca).length)delete ch.ca}}
/* charts from a .RSHEET: anyone can write one, so each field is what it should be or is not there */
function spChartsClean(l,n){const str=(v,m)=>typeof v=='string'?v.slice(0,m):'',int=(v,a,z)=>Number.isInteger(v)&&v>=a&&v<z?v:null,o=[];for(const c of l.slice(0,500)){if(!c||typeof c!='object')continue;const ch={...c};
  for(const[k,d]of[['x',0],['y',0],['w',440],['h',280]])ch[k]=typeof c[k]=='number'&&isFinite(c[k])?Math.min(1e7,Math.max(0,c[k])):d;ch.id=typeof c.id=='number'&&isFinite(c.id)?c.id:Math.floor(Math.random()*1e9);if(c.colors!=null)ch.colors=Array.isArray(c.colors)?c.colors.slice(0,SP_CHROWS+1).map(v=>/^#[0-9a-f]{6}$/i.test(v)?v:''):[];
  for(const k of['ser','xf','ca','xl','tf','at','odd','kind'])delete ch[k];
  if(Array.isArray(c.xf)){ch.xf=c.xf.slice(0,5000).map(v=>str(v,8192));const m=ch.xf.length,src=v=>typeof v=='number'?int(v,0,m)??undefined:v&&typeof v=='object'?typeof v.t=='string'?{t:v.t.slice(0,255)}:Array.isArray(v.l)?{l:v.l.slice(0,SP_CHROWS+1).map(w=>typeof w=='number'||typeof w=='string'?w:null)}:undefined:undefined;
   if(Array.isArray(c.ser))ch.ser=c.ser.slice(0,SP_CHSER+1).map(q=>{const r={};for(const k of['n','c','v']){const v=src(q&&q[k]);if(v!==undefined)r[k]=v}return r});if(int(c.tf,0,m)!=null)ch.tf=c.tf;if(c.ca&&typeof c.ca=='object'){ch.ca={};for(const i of Object.keys(c.ca).slice(0,500))if(/^\d+$/.test(i)&&+i<m&&Array.isArray(c.ca[i]))ch.ca[i]=c.ca[i].slice(0,SP_CHROWS+1).map(w=>typeof w=='number'||typeof w=='string'?w:null)}
   if(int(c.xl,0,n)!=null)ch.xl=c.xl;if(Array.isArray(c.odd))ch.odd=c.odd.slice(0,20).map(v=>str(v,80))}
  if(c.type=='other'){if(ch.xl==null)continue;ch.kind=SP_CKINDS[c.kind]?c.kind:''}o.push(ch)}return o}
const spXchOk=e=>e&&typeof e.x=='string'&&e.x.length<=SP_CHMAX&&offXml(e.x)?.documentElement?.localName=='chartSpace'?{x:e.x,...(['s','c'].reduce((o,k)=>{if(typeof e[k]=='string'&&/^(chartStyle|colorStyle)$/.test(offXml(e[k])?.documentElement?.localName))o[k]=e[k];return o},{}))}:null;
/* the file's theme goes with the charts kept from it: what gives a series its colour may be the theme's. A picture in it does not come along */
const SP_THEMEMAX=1e6;
function spXThemeKept(x){if(!x||x.documentElement.localName!='theme')return null;for(const e of offEls(x,'blipFill')){const f=x.createElementNS(SP_NSA,'a:solidFill'),c=x.createElementNS(SP_NSA,'a:schemeClr');c.setAttribute('val','phClr');f.appendChild(c);e.replaceWith(f)}
 if(offEls(x,'*').some(e=>[...e.attributes].some(a=>a.namespaceURI==SP_NSR)))return null;const t=new XMLSerializer().serializeToString(x);return t.length<=SP_THEMEMAX?t:null}
/* only the kept XML that a chart still uses goes into a .RSHEET: [list, old place → new] */
function spXchUsed(b){const m=new Map(),l=[];for(const s of b.sheets)for(const c of s.charts)if(c.xl!=null&&b.xch&&b.xch[c.xl]&&!m.has(c.xl))m.set(c.xl,l.push(b.xch[c.xl])-1);return[l,m]}
/* ---- written ---- */
/* the file's own XML, with the references and the values beside them as they are now. null: it cannot be used */
function spXChartKept(ch,s,b){const k=b.xch&&b.xch[ch.xl];if(!k)return null;const x=offXml(k.x),els=x?spXRefEls(x).slice(0,5000):[];if(!els.length&&ch.xf.length||els.length!=ch.xf.length)return null;
 els.forEach((e,i)=>{const f=ch.xf[i];e.textContent=f;const p=e.parentNode,w=/^(num|str|multiLvlStr)Ref$/.exec(p.localName),q=w&&[...p.children].find(c=>/Cache$/.test(c.localName));if(!q)return;const ps=spRefFind(f,b);if(!ps)return;if(w[1]=='multiLvlStr')return q.remove();
  const a=spRefCells(ps,!!ch.hv,SP_CHROWS+1);if(a.length>SP_CHROWS)return q.remove();for(const c of[...q.children])if(/^(ptCount|pt)$/.test(c.localName))c.remove();const mk=(n,p)=>p.insertBefore(x.createElementNS(SP_NSC,(q.prefix?q.prefix+':':'')+n),n=='pt'||n=='ptCount'?offKids(q,'extLst')[0]||null:null);mk('ptCount',q).setAttribute('val',a.length);
  a.forEach((c,j)=>{const v=w[1]=='num'?spVal(c):spText(c);if(v===''||v==null||w[1]=='num'&&typeof v!='number')return;const t=mk('pt',q);t.setAttribute('idx',j);mk('v',t).textContent=String(v).slice(0,32767)})});
 return new XMLSerializer().serializeToString(x).replace(/^<\?xml[^>]*\?>\s*/,'')}
function spXChartNew(ch,s,b){const S=spChartSeries(ch,s,b),D=spChartData(ch,s,b),T=ch.type,pie=spPie(T),xy=T=='scatter',V=n=>v=>`<c:${n} val="${v}"/>`,fill=(c,a)=>`<a:solidFill><a:srgbClr val="${spHex(c)}"${a?`><a:alpha val="${a}"/></a:srgbClr>`:'/>'}</a:solidFill>`,X=offX;
 const rich=(t,sz,rot)=>`<c:title><c:tx><c:rich><a:bodyPr${rot?' rot="-5400000" vert="horz"':''}/><a:p><a:pPr><a:defRPr sz="${sz}" b="${sz>1200?1:0}"/></a:pPr><a:r><a:rPr lang="en-US" sz="${sz}" b="${sz>1200?1:0}"/><a:t>${X(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
 const pt=(a,num)=>`<c:ptCount val="${a.length}"/>`+a.map((q,i)=>{const v=num?q.v:q.t;return v===''||v==null||num&&typeof v!='number'?'':`<c:pt idx="${i}"><c:v>${X(v)}</c:v></c:pt>`}).join('');
 const data=(q,num)=>q.f?`<c:${num?'num':'str'}Ref><c:f>${X(q.f)}</c:f><c:${num?'num':'str'}Cache>${num?'<c:formatCode>General</c:formatCode>':''}${pt(q.a,num)}</c:${num?'num':'str'}Cache></c:${num?'num':'str'}Ref>`:`<c:${num?'num':'str'}Lit>${num?'<c:formatCode>General</c:formatCode>':''}${pt(q.a,num)}</c:${num?'num':'str'}Lit>`;
 const col=(i)=>/^#[0-9a-f]{6}$/i.test((ch.colors||[])[i]||'')?ch.colors[i]:OFF_CHART_COLORS[i%10];
 const ser=S.map((q,i)=>{const c=col(i),nums=q.c&&q.c.a.length&&q.c.a.every(v=>typeof v.v=='number'||v.v==null),line=(w,no)=>`<a:ln w="${w}" cap="rnd">${no?'<a:noFill/>':fill(c)}<a:round/></a:ln>`,mark=z=>`<c:marker><c:symbol val="circle"/><c:size val="${z}"/><c:spPr>${fill(c)}<a:ln w="9525">${fill(c)}</a:ln></c:spPr></c:marker>`;
  let o=`<c:ser><c:idx val="${i}"/><c:order val="${i}"/>`+(q.n?`<c:tx>${q.n.f?`<c:strRef><c:f>${X(q.n.f)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${X(q.n.t)}</c:v></c:pt></c:strCache></c:strRef>`:`<c:v>${X(q.n.t)}</c:v>`}</c:tx>`:'');
  if(pie)o+=Array.from({length:Math.min(500,q.v.a.length)},(_,k)=>`<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${fill(col(k))}<a:ln w="12700">${fill('#ffffff')}</a:ln></c:spPr></c:dPt>`).join('')+`<c:dLbls>${[['showLegendKey',0],['showVal',0],['showCatName',0],['showSerName',0],['showPercent',1],['showBubbleSize',0],['showLeaderLines',0]].map(([n,v])=>V(n)(v)).join('')}</c:dLbls>`;
  else if(T=='line')o+=`<c:spPr>${line(31750)}</c:spPr>${mark(5)}`;else if(xy)o+=`<c:spPr>${line(19050,1)}</c:spPr>${mark(6)}`;else o+=`<c:spPr>${fill(c,T=='area'?55000:0)}${T=='area'?`<a:ln w="9525">${fill(c)}</a:ln>`:''}</c:spPr>`+(T=='area'?'':'<c:invertIfNegative val="0"/>');
  if(q.c&&(q.c.f||q.c.a.length))o+=xy?`<c:xVal>${data(q.c,nums)}</c:xVal>`:`<c:cat>${data(q.c,nums)}</c:cat>`;o+=xy?`<c:yVal>${data(q.v,1)}</c:yVal>`:`<c:val>${data(q.v,1)}</c:val>`;return o+(T=='line'||xy?'<c:smooth val="0"/>':'')+'</c:ser>'}).join('');
 const ids='<c:axId val="111111111"/><c:axId val="222222222"/>',vc=v=>`<c:varyColors val="${v}"/>`,bar=T=='bar',grid=`<c:majorGridlines><c:spPr><a:ln w="9525">${fill('#d9d9d9')}</a:ln></c:spPr></c:majorGridlines>`;
 const g=pie?(T=='pie'?`<c:pieChart>${vc(1)}${ser}<c:firstSliceAng val="0"/></c:pieChart>`:`<c:doughnutChart>${vc(1)}${ser}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`):xy?`<c:scatterChart><c:scatterStyle val="lineMarker"/>${vc(0)}${ser}${ids}</c:scatterChart>`
  :T=='line'?`<c:lineChart><c:grouping val="standard"/>${vc(0)}${ser}<c:marker val="1"/>${ids}</c:lineChart>`:T=='area'?`<c:areaChart><c:grouping val="standard"/>${vc(0)}${ser}${ids}</c:areaChart>`:`<c:barChart><c:barDir val="${bar?'bar':'col'}"/><c:grouping val="clustered"/>${vc(0)}${ser}<c:gapWidth val="${Math.min(500,Math.round(43*Math.max(1,S.length)))}"/>${ids}</c:barChart>`;
 const flip=bar&&!ch.rv,axis=(n,id,other,pos,title,more)=>`<c:${n}><c:axId val="${id}"/><c:scaling><c:orientation val="${n=='catAx'&&flip?'maxMin':'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${pos}"/>${n=='valAx'&&!(xy&&pos=='b')?grid:''}${title?rich(title,1000,pos=='l'):''}<c:numFmt formatCode="General" sourceLinked="${n=='catAx'?1:0}"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:crossAx val="${other}"/>${more}`;
 const B=ch.xt,U=ch.yt,ax=pie?'':(xy?axis('valAx',111111111,222222222,'b',B,'<c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>'):axis('catAx',111111111,222222222,bar?'l':'b',bar?U:B,'<c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>'))
  +axis('valAx',222222222,111111111,bar?'b':'l',bar?B:U,`<c:crosses val="${flip?'max':'autoZero'}"/><c:crossBetween val="${xy?'midCat':'between'}"/></c:valAx>`);
 const t=spChartTitle(ch,s,b);return`<c:chartSpace xmlns:c="${SP_NSC}" xmlns:a="${SP_NSA}" xmlns:r="${SP_NSR}"><c:roundedCorners val="0"/><c:chart>${t?ch.tf!=null?`<c:title><c:tx><c:strRef><c:f>${X(ch.xf[ch.tf])}</c:f><c:strCache>${pt([{t}])}</c:strCache></c:strRef></c:tx><c:overlay val="0"/></c:title>`:rich(t,1600):''}<c:autoTitleDeleted val="${t?0:1}"/><c:plotArea><c:layout/>${g}${ax}</c:plotArea>${ch.legend!==false&&D.series.length?'<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>':''}<c:plotVisOnly val="${ch.hv?0:1}"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`}
/* the drawing of a sheet's charts: {x: its XML, parts: [{x, s, c}]} */
function spXChartsOut(s,b){if(!s.charts.length)return null;const{cx,ry}=spGeo(s),parts=[],e=v=>Math.max(0,Math.round(v*SP_EMU)),pos=(n,x,y)=>{const c=spAtPx(cx,x),r=spAtPx(ry,y);return`<xdr:${n}><xdr:col>${c}</xdr:col><xdr:colOff>${e(x-cx[c])}</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>${e(y-ry[r])}</xdr:rowOff></xdr:${n}>`};
 const o=s.charts.map(ch=>{const kept=ch.xl!=null?spXChartKept(ch,s,b):null;if(!kept&&ch.type=='other')return'';const k=kept?b.xch[ch.xl]:{};parts.push({x:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+(kept||spXChartNew(ch,s,b)),s:k.s,c:k.c});const i=parts.length,x=+ch.x||0,y=+ch.y||0,w=+ch.w||440,h=+ch.h||280,tag=ch.an?'oneCellAnchor':'twoCellAnchor';
  return`<xdr:${tag}${!ch.an&&/^(oneCell|absolute)$/.test(ch.ed)?` editAs="${ch.ed}"`:''}>${pos('from',x,y)}${ch.an?`<xdr:ext cx="${e(w)}" cy="${e(h)}"/>`:pos('to',x+w,y+h)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i+1}" name="${offX(ch.nm||'Chart '+i)}"${ch.alt?` descr="${offX(ch.alt)}"`:''}/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${SP_NSC}"><c:chart xmlns:c="${SP_NSC}" r:id="rId${i}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:${tag}>`}).join('');
 return parts.length?{x:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="${SP_NSD}" xmlns:a="${SP_NSA}" xmlns:r="${SP_NSR}">${o}</xdr:wsDr>`,parts}:null}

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

/* ===== 1.4.5 (spro45): SpreadsheetPro, in the place of Excel. It replaces the small Spreadsheet of 1.2 (its id `sheet`
   stays, so shortcuts, Open with and settings that name it keep working). The grid is drawn on a canvas, only where it
   is visible; the formula engine is spreng45.js, the files are sprof45.js, and the window's look is WordPro's
   (office45.js). ===== */
/* (its regApp line is in the page) */
const SP_FAQ=[
 ['formula sum add total calculate','Adding up numbers','Type = and a formula, such as <b>=SUM(B2:B10)</b>, or select the numbers and press Σ on the toolbar. Click cells while typing a formula to put in their addresses.'],
 ['chart graph plot','Making a chart','Select the data with its headings, then choose Insert › Chart…. Drag the chart to move it, its corner to resize it, and double-click it to change it.'],
 ['sort order alphabetical','Sorting','Click in the column and choose Data › Sort A to Z (or Z to A). Data › Sort… sorts by several columns.'],
 ['filter hide show only','Filtering','Choose Data › AutoFilter: each heading gets a ▾ button that shows only the rows you pick. Σ under a filtered list writes =SUBTOTAL(9, …), a total of the rows in view that follows the filter.'],
 ['table tables stripes striped rows banded headings range list','Tables','Click in a list and choose Insert › Table… (Ctrl+T). A table has a heading row, stripes and ▾ buttons, grows with what you type under it, and can have a row of totals. In a formula, <b>=SUM(Table1[Price])</b> adds up its column.'],
 ['format number currency percent decimal date money','Number formats','Use the format box on the toolbar, or Format › Cells… for decimals, currency symbols, dates and custom codes such as #,##0.00.'],
 ['colour color fill background highlight conditional','Colours and conditional formatting','The A and paint-bucket buttons colour text and cells. Format › Conditional formatting… colours cells by their values, with colour scales and data bars too.'],
 ['excel file value came with corner amber missing function','A formula from Excel that SpreadsheetPro does not have','The cell keeps the value the file came with and gets a small amber corner; rest the mouse on it to read why. The value stays until something the formula uses changes. The formula itself is kept, and Excel works it out when it opens the file.'],
 ['spill fill several cells list filter sort unique array','Results that fill several cells','A formula can fill more than its own cell: <b>=UNIQUE(A2:A50)</b> lists each name once, <b>=SORT(A2:C50,2)</b> and <b>=FILTER(A2:C50,B2:B50>10)</b> make a new list beside the old one, and <b>=A2:A50*2</b> doubles each number. Change the formula in the first cell; the others follow it. <b>=SUM(E2#)</b> adds up the whole result that begins in E2. #SPILL! means something is in the way: click the cell and the line at the bottom says what.'],
 ['database conditions criteria dsum dget dcount total where','Asking a list with conditions','A list with headings can be asked like a database. Put a heading of the list in an empty place, such as Tree in G1, and what you want below it, such as Apple in G2. <b>=DSUM(A1:E50,"Profit",G1:G2)</b> then adds up the Profit of the apples; DCOUNT, DAVERAGE, DMAX and DGET work the same way. Conditions beside each other must all be met, and each further row is another choice. <b>&gt;10</b> and <b>&gt;=1/31/2024</b> are conditions too. Apple also finds Apple tree: write <b>="=Apple"</b> for that word alone.'],
 ['freeze lock header heading row','Freezing headings','View › Freeze panes keeps the rows above and the columns left of the selected cell in view while you scroll.'],
 ['excel xlsx open save export import','Excel files','File › Open… opens .xlsx files, and Save as… with a name ending .XLSX saves one. Filters, comments, links, conditional formatting, data validation and page setup go with it. When an Excel file holds something SpreadsheetPro cannot keep, such as a pivot table or pictures, it says so before it saves over the file. CSV files open and save too.'],
 ['print pdf page','Printing','File › Page setup… chooses the orientation, fitting to the page width and the rows repeated on each page. Then File › Print… or Save as PDF….'],
 ['fill series drag handle copy down','Filling a series','Drag the small square at the corner of the selection: numbers, dates, weekdays and months continue; formulas are copied with their references moved.'],
 ['functions list which groups kinds','Which functions there are',`Insert › Function… has all ${Object.keys(SPE.F).length} by group: ${Object.keys(SP_GROUPS).filter(g=>g!=SPFN_OLD).join(', ')}. Its search takes plain words, such as “monthly loan payment”. Typing = and the first letters in a cell lists the ones that begin so; ↑ and ↓ go through them.`],
 ['vlookup lookup find match xlookup','Looking things up','=XLOOKUP(value, where, what) or =VLOOKUP(value, table, column, FALSE) finds a value in a table.'],
 ['link hyperlink web address url email click open','Links','Insert › Link… (Ctrl+K) links the cell to a web address, an email address or a place in this workbook. Click the text of a link to open it; click beside the text, or use the arrow keys, to select the cell. Right-click it to change or remove the link. =HYPERLINK(address, text) makes a link from a formula, such as =HYPERLINK("#Sheet2!A1", "Details").'],
 ['insert delete row column','Rows and columns','Right-click a row number or column letter to insert or delete. Formulas that point to the cells are adjusted.'],
 ['undo mistake back','Undoing','Ctrl+Z undoes, Ctrl+Y redoes.'],
 ['merge centre center combine','Merging cells','Select the cells and press the ⇔ button (Merge and centre).'],
 ['sheet tab rename add','Sheets','The + at the bottom adds a sheet. Double-click a tab to rename it, right-click it for more.'],
 ['template budget invoice timetable grade loan','Templates','File › New from template… has a budget, an invoice, a timetable, a grade book and a loan calculator.']];
const SP_NF=[['General',''],['Number','#,##0.00'],['Currency','$#,##0.00'],['Accounting','_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)'],['Percent','0.00%'],['Scientific','0.00E+00'],['Date','yyyy-mm-dd'],['Long date','dddd, mmmm d, yyyy'],['Time','h:mm:ss AM/PM'],['Text','@']];
const SP_STYLES={'Normal':null,'Title':{b:1,sz:18,fc:'#1f4e79'},'Heading 1':{b:1,sz:15,fc:'#1f4e79',bd:{b:'thick'}},'Heading 2':{b:1,sz:13,fc:'#1f4e79',bd:{b:'medium'}},'Total':{b:1,bd:{t:'thin',b:'double'}},'Good':{fc:'#006100',bg:'#c6efce'},'Bad':{fc:'#9c0006',bg:'#ffc7ce'},'Neutral':{fc:'#9c5700',bg:'#ffeb9c'},'Note':{bg:'#ffffcc',bd:{t:'thin',r:'thin',b:'thin',l:'thin'}},'Currency':{nf:'$#,##0.00'},'Percent':{nf:'0%'},'Header row':{b:1,fc:'#ffffff',bg:'#1f4e79'}};
const SP_LNLOOK={u:1,fc:'#0563c1'};   /* Excel's look of a link */
const SP_SERIES=[['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],['January','February','March','April','May','June','July','August','September','October','November','December']];
function sheetApp(path,seedBook){
 const W=appWin('sheet','SpreadsheetPro','📊',1000,660);
 const HW=46,HH=22,DW=80,DH=20;
 let book=seedBook||spBookNew(),sh=book.sheets[book.active||0],file=path||null,dirty=false,zoom=1,showF=false,showBar=true;
 /* what CELL and INFO say of the file and the window (spreng45.js). filing: the file being opened or written, before it is this window's */
 let filing=null;const host={path:()=>{const p=filing||file;if(!p)return null;const t=pShow(p),name=p.at(-1);return{dir:t.slice(0,t.length-name.length),name}},origin:()=>{try{return[rowAtY(HH+1),colAtX(HW+1)]}catch(e){return null}},os:'Rudolf OS '+RVER};book.host=host;
 let sel={rs:[{r0:0,c0:0,r1:0,c1:0}],r:0,c:0,ar:0,ac:0};
 let edit=null;          /* {src:'cell'|'bar',mode:'enter'|'edit',orig} while a cell is being edited */
 let tabStart=null,undoS=[],redoS=[],tx=null,clip=null,painter=null,chSel=null,vers=0;
 const X=offShell(W,{cls:'sp',refocus:()=>setTimeout(()=>{if(!edit)sc.focus({preventScroll:true})},0),menus:()=>MENUS(),
  tb:`<select class='sp-ff' title='Font'>${OFF_FONTS.map(f=>`<option>${f}</option>`).join('')}</select><select class='sp-fs' title='Font size'>${[8,9,10,11,12,14,16,18,20,24,28,36,48,72].map(n=>`<option>${n}</option>`).join('')}</select><i></i>
<button data-a='b' title='Bold (Ctrl+B)'><b>B</b></button><button data-a='i' title='Italic (Ctrl+I)'><i>I</i></button><button data-a='u' title='Underline (Ctrl+U)'><u>U</u></button><button data-a='s' title='Strikethrough'><s>S</s></button>
<button data-a='fc' title='Text colour'>A<b class='sp-sw' style='background:#c00000'></b></button><button data-a='bg' title='Fill colour'>🪣<b class='sp-sw2' style='background:#ffff00'></b></button><button data-a='bd' title='Borders'>▦</button><i></i>
<button data-a='al' title='Align left'>⬅</button><button data-a='ac' title='Centre'>↔</button><button data-a='ar' title='Align right'>➡</button><button data-a='wrap' title='Wrap text'>↵</button><button data-a='merge' title='Merge and centre'>⇔</button><i></i>
<select class='sp-nf' title='Number format'>${SP_NF.map(([n])=>`<option>${n}</option>`).join('')}<option value='*'>More…</option></select><button data-a='cur' title='Currency'>$</button><button data-a='pct' title='Percent'>%</button><button data-a='com' title='Thousands separator'>,</button><button data-a='dp' title='More decimals'>.0←</button><button data-a='dm' title='Fewer decimals'>.0→</button><i></i>
<button data-a='paint' title='Format painter'>🖌</button><button data-a='sum' title='AutoSum (Alt+=)'>Σ</button><button data-a='sa' title='Sort A to Z'>A↓</button><button data-a='sz' title='Sort Z to A'>Z↓</button><button data-a='flt' title='AutoFilter'>⏷</button><button data-a='chart' title='Insert chart'>📊</button><button data-a='undo' title='Undo (Ctrl+Z)'>↶</button><button data-a='redo' title='Redo (Ctrl+Y)'>↷</button>`,
  main:`<div class='sp-fb'><input class='sp-nb' title='Name box' aria-label='Name box'><span class='sp-fxl'>fx</span><input class='sp-fx' aria-label='Formula' spellcheck='false'></div>
<div class='sp-gw'><canvas class='sp-cv'></canvas><div class='sp-sc' tabindex='0' aria-label='Spreadsheet grid'><div class='sp-sp'></div></div><div class='sp-ol'></div><textarea class='sp-ed' spellcheck='false' style='display:none'></textarea><div class='sp-hint' style='display:none'></div><div class='sp-tip' style='display:none'></div></div>
<div class='sp-tabs'><button class='sp-add' title='New sheet'>＋</button><div class='sp-tl'></div></div>`,
  sb:`<span class='sp-st' role='status'>Ready</span><span style='flex:1'></span><span class='sp-agg'></span><span class='sp-sv'></span><input type='range' class='wp-zr sp-zr' min='50' max='200' step='10' value='100' title='Zoom'><span class='sp-zt'>100%</span>`});
 const{q,qa,root,dialog,info}=X;W.X=X;
 const gw=q('.sp-gw'),cv=q('.sp-cv'),sc=q('.sp-sc'),sp=q('.sp-sp'),ol=q('.sp-ol'),ed=q('.sp-ed'),fx=q('.sp-fx'),nb=q('.sp-nb'),hint=q('.sp-hint'),tip=q('.sp-tip');const g=cv.getContext('2d');
 let notey=null,lostAt=null,lostOk='';Object.defineProperties(X,{dirty:{get:()=>dirty},path:{get:()=>file}});
 /* ================= geometry: column left edges and row top edges (zoom 1), rebuilt when sizes change ================= */
 function geom(s){if(s._cx&&s._gv===s._gk)return;const g=spGeo(s);s._cx=g.cx;s._ry=g.ry;s._gv=s._gk}
 const regeom=(s=sh)=>{s._gk=(s._gk||0)+1};
 const bs=(a,v)=>{let lo=0,hi=a.length-2;while(lo<hi){const m=(lo+hi+1)>>1;if(a[m]<=v)lo=m;else hi=m-1}return lo};
 let VW=0,VH=0;   /* the grid's visible size (without scroll bars) */
 const FX=()=>sh._cx[sh.freeze.c]*zoom,FY=()=>sh._ry[sh.freeze.r]*zoom;
 const Xc=c=>c<sh.freeze.c?HW+sh._cx[c]*zoom:HW+FX()+(sh._cx[c]-sh._cx[sh.freeze.c])*zoom-sc.scrollLeft;
 const Yr=r=>r<sh.freeze.r?HH+sh._ry[r]*zoom:HH+FY()+(sh._ry[r]-sh._ry[sh.freeze.r])*zoom-sc.scrollTop;
 function colAtX(x){const f=sh.freeze.c;if(x<HW+FX()&&f)return Math.min(f-1,bs(sh._cx,(x-HW)/zoom));return bs(sh._cx,sh._cx[f]+(x-HW-FX()+sc.scrollLeft)/zoom)}
 function rowAtY(y){const f=sh.freeze.r;if(y<HH+FY()&&f)return Math.min(f-1,bs(sh._ry,(y-HH)/zoom));return bs(sh._ry,sh._ry[f]+(y-HH-FY()+sc.scrollTop)/zoom)}
 function sizeSpacer(){geom(sh);const f=sh.freeze;sp.style.width=Math.ceil(HW+FX()+(sh._cx[SPM]-sh._cx[f.c])*zoom)+'px';
  const used=Math.max(spUsed(sh).r1+200,sel.r+60,1000);sp.style.height=Math.ceil(HH+FY()+(sh._ry[Math.min(SPR,used)]-sh._ry[f.r])*zoom)+'px'}
 /* merged cells */
 const mergeAt=(r,c)=>sh.merges.find(m=>r>=m.r0&&r<=m.r1&&c>=m.c0&&c<=m.c1);
 /* ================= values, styles, conditional formatting ================= */
 const cellAt=(r,c,s=sh)=>s.cells.get(spK(r,c));
 const fontOf=st=>`${st&&st.i?'italic ':''}${st&&st.b?'bold ':''}${((st&&st.sz)||11)*4/3*zoom}px ${st&&st.font?`"${st.font}",`:''}Calibri,Carlito,Arial,sans-serif`;
 let cfCache=null;
 function cfInfo(){if(cfCache&&cfCache.v===vers&&cfCache.s===sh)return cfCache.m;const m=sh.cf.map(rule=>{const o={rule};const vals=[];eachIn(sh,rule,cell=>{const v=spVal(cell);if(typeof v=='number')vals.push(v)});
   if(rule.t=='top'||rule.t=='bottom'){const s=[...vals].sort((a,b)=>rule.t=='top'?b-a:a-b);o.th=s[Math.min(s.length,+rule.a||10)-1]}
   if(rule.t=='scale'||rule.t=='bar'){o.mn=vals.reduce((a,v)=>v<a?v:a,Infinity);o.mx=vals.reduce((a,v)=>v>a?v:a,-Infinity);if(rule.mid&&vals.length){const s=[...vals].sort((a,b)=>a-b),h=s.length>>1;o.md=s.length%2?s[h]:(s[h-1]+s[h])/2}}
   if(rule.t=='dup'){const n=new Map();eachIn(sh,rule,cell=>{const v=spVal(cell);if(v!=null&&v!=='')n.set(String(v).toUpperCase(),(n.get(String(v).toUpperCase())||0)+1)});o.d=n}return o});cfCache={v:vers,s:sh,m};return m}
 const mix=(a,b,t)=>{const p=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));const A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')};
 function cfFor(r,c,v){let out=null;for(const o of cfInfo()){const R=o.rule;if(r<R.r0||r>R.r1||c<R.c0||c>R.c1)continue;let hit=false;const n=typeof v=='number';const a=R.a!==''&&!isNaN(+R.a)?+R.a:R.a,b=R.b!==''&&!isNaN(+R.b)?+R.b:R.b;
   switch(R.t){case'gt':hit=n&&v>a;break;case'lt':hit=n&&v<a;break;case'ge':hit=n&&v>=a;break;case'le':hit=n&&v<=a;break;case'ne':hit=v!=null&&v!==''&&String(v).toUpperCase()!=String(a).toUpperCase();break;case'between':hit=n&&v>=Math.min(a,b)&&v<=Math.max(a,b);break;case'eq':hit=v!=null&&String(v).toUpperCase()==String(a).toUpperCase();break;case'text':hit=v!=null&&String(v).toUpperCase().includes(String(a).toUpperCase());break;
    case'top':hit=n&&v>=o.th;break;case'bottom':hit=n&&v<=o.th;break;case'dup':hit=v!=null&&v!==''&&o.d.get(String(v).toUpperCase())>1;break;
    case'scale':if(n&&isFinite(o.mn)){const t=o.md!=null&&o.mx>o.mn?(v<=o.md?(o.md>o.mn?.5*(v-o.mn)/(o.md-o.mn):.5):.5+.5*(v-o.md)/(o.mx-o.md)):o.mx>o.mn?(v-o.mn)/(o.mx-o.mn):.5,cs=R.cs||['#f8696b','#ffeb84','#63be7b'];out=Object.assign(out||{},{bg:cs.length==3?(t<.5?mix(cs[0],cs[1],t*2):mix(cs[1],cs[2],(t-.5)*2)):mix(cs[0],cs[1],t)})}continue;
    case'bar':if(n&&isFinite(o.mn)){out=Object.assign(out||{},{bar:(v-Math.min(0,o.mn))/((Math.max(0,o.mx)-Math.min(0,o.mn))||1),barc:R.color||'#638ec6'})}continue}
   if(hit)out=Object.assign(out||{},R.st||{bg:'#ffc7ce',fc:'#9c0006'})}return out}
 /* every cell holding something in a range (whole columns are not walked cell by cell) */
 function eachIn(s,g,fn){const n=(g.r1-g.r0+1)*(g.c1-g.c0+1);if(n<=20000){for(let r=g.r0;r<=g.r1;r++)for(let c=g.c0;c<=g.c1;c++){const cl=s.cells.get(spK(r,c));if(cl)fn(cl,r,c)}return}
  for(const[k,cl]of s.cells){const r=Math.floor(k/SPM),c=k%SPM;if(r>=g.r0&&r<=g.r1&&c>=g.c0&&c<=g.c1)fn(cl,r,c)}}
 /* ================= drawing ================= */
 let raf=0;const redraw=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})};
 function resize(){const d=devicePixelRatio||1;VW=sc.clientWidth;VH=sc.clientHeight;cv.width=Math.max(1,VW*d);cv.height=Math.max(1,VH*d);cv.style.width=VW+'px';cv.style.height=VH+'px';sizeSpacer();draw()}
 const BW={thin:1,medium:2,thick:3,double:3};
 /* paint cells r0..r1 × c0..c1 with X(c),Y(r) as left/top edges: used for the screen (each pane) and for printing */
 function paint(G,s,r0,r1,c0,c1,X,Y,z,opt){const grid=opt.grid,items=[],TB=spTblPaint(s,r0,r1,c0,c1);const covered=new Set();const ms=s.merges.filter(m=>m.r1>=r0&&m.r0<=r1&&m.c1>=c0&&m.c0<=c1);
  for(const m of ms)for(let r=Math.max(m.r0,r0);r<=Math.min(m.r1,r1);r++)for(let c=Math.max(m.c0,c0);c<=Math.min(m.c1,c1);c++)if(r!=m.r0||c!=m.c0)covered.add(spK(r,c));
  /* backgrounds */
  for(let r=r0;r<=r1;r++){const y=Y(r),h=Y(r+1)-y;if(h<=0)continue;for(let c=c0;c<=c1;c++){const k=spK(r,c);if(covered.has(k))continue;const cl=s.cells.get(k);const m=ms.find(m=>m.r0==r&&m.c0==c);
    const x=X(c),w=(m?X(m.c1+1):X(c+1))-x,hh=(m?Y(m.r1+1):Y(r+1))-y;if(w<=0)continue;const st=cl&&cl.st,v=spVal(cl),cf=s.cf.length&&s===sh?cfFor(r,c,v):null;const tb=TB&&TB.at(r,c),bg=(cf&&cf.bg)||(st&&st.bg)||(tb&&tb.bg);
    if(bg){G.fillStyle=bg;G.fillRect(x,y,w,hh)}else if(m){G.fillStyle='#fff';G.fillRect(x,y,w,hh)}
    if(cl&&(v!=null&&v!==''||cf&&cf.bar)||m)items.push([r,c,x,y,w,hh,cl,st,v,cf,!!m,tb])}}
  /* grid lines */
  if(grid){G.strokeStyle='#e2e3e3';G.lineWidth=1;G.beginPath();for(let c=c0;c<=c1+1;c++){const x=Math.round(X(c))+.5;G.moveTo(x,Y(r0));G.lineTo(x,Y(r1+1))}for(let r=r0;r<=r1+1;r++){const y=Math.round(Y(r))+.5;G.moveTo(X(c0),y);G.lineTo(X(c1+1),y)}G.stroke();
   for(const m of ms){const x=X(m.c0),y=Y(m.r0),w=X(m.c1+1)-x,h=Y(m.r1+1)-y;const cl=s.cells.get(spK(m.r0,m.c0));G.fillStyle=(cl&&cl.st&&cl.st.bg)||'#fff';G.fillRect(x+1,y+1,w-1,h-1)}}
  if(TB)TB.lines(G,X,Y);
  /* borders */
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){const cl=s.cells.get(spK(r,c));const bd=cl&&cl.st&&cl.st.bd;if(!bd)continue;const m=ms.find(m=>m.r0==r&&m.c0==c);const x0=X(c),y0=Y(r),x1=m?X(m.c1+1):X(c+1),y1=m?Y(m.r1+1):Y(r+1);G.strokeStyle='#000';
   const ln=(k,a,b,cc,d)=>{const t=bd[k];if(!t)return;G.lineWidth=BW[t]||1;G.beginPath();if(t=='double'){G.lineWidth=1;G.moveTo(a[0]-d[0],a[1]-d[1]);G.lineTo(b[0]-d[0],b[1]-d[1]);G.moveTo(a[0]+d[0],a[1]+d[1]);G.lineTo(b[0]+d[0],b[1]+d[1])}else{G.moveTo(a[0],a[1]);G.lineTo(b[0],b[1])}G.stroke()};
   ln('t',[x0,y0+.5],[x1,y0+.5],0,[0,1]);ln('b',[x0,y1-.5],[x1,y1-.5],0,[0,1]);ln('l',[x0+.5,y0],[x0+.5,y1],0,[1,0]);ln('r',[x1-.5,y0],[x1-.5,y1],0,[1,0])}
  /* text */
  G.textBaseline='middle';
  for(const[r,c,x,y,w,h,cl,st,v,cf,merged,tb]of items){if(cf&&cf.bar){G.fillStyle=cf.barc;G.globalAlpha=.75;G.fillRect(x+2,y+3,Math.max(0,(w-4)*Math.min(1,cf.bar)),h-6);G.globalAlpha=1}
   let t=showF&&cl&&cl.f!=null?cl.f:spText(cl);if(t==='')continue;if(s.cm[spK(r,c)]){}
   G.font=fontOf(Object.assign({},st,{b:(st&&st.b)||(cf&&cf.b)||(tb&&tb.b)}));G.fillStyle=(cf&&cf.fc)||(st&&st.fc)||(tb&&tb.fc)||(SPE.isE(v)?'#c00000':'#000');
   const num=typeof v=='number'&&!showF;let ha=(st&&st.ha)||(num?'right':typeof v=='boolean'||SPE.isE(v)?'center':'left');const pad=3*z;
   if(num&&!showF){const tw=G.measureText(t).width;if(tw>w-2*pad&&!(st&&st.nf&&/@/.test(st.nf))){t=w>14*z?'#'.repeat(Math.max(1,Math.floor((w-2*pad)/G.measureText('#').width))):''}}
   const va=(st&&st.va)||'bottom',lh=((st&&st.sz)||11)*4/3*z*1.2;
   let lines=[t];if(st&&st.wrap){lines=[];for(const para of t.split('\n')){let cur='';for(const word of para.split(' ')){const tr=cur?cur+' '+word:word;if(G.measureText(tr).width>w-2*pad&&cur){lines.push(cur);cur=word}else cur=tr}lines.push(cur)}}
   else if(t.includes('\n'))lines=t.split('\n');
   /* text that does not fit runs on over empty cells to the right (or left) */
   let cx0=x,cx1=x+w;if(!(st&&st.wrap)&&!num&&!merged){const tw=G.measureText(t).width;if(tw>w-2*pad){if(ha=='left'){let cc=c+1;while(cx1-x<tw+2*pad&&cc<=c1+20&&cc<SPM){const n=s.cells.get(spK(r,cc));if(n&&spText(n)!==''||mergeIn(s,r,cc))break;cx1=X(cc+1);cc++}}else if(ha=='right'){let cc=c-1;while(x+w-cx0<tw+2*pad&&cc>=0&&cc>=c0-20){const n=s.cells.get(spK(r,cc));if(n&&spText(n)!=='')break;cx0=X(cc);cc--}}}}
   G.save();G.beginPath();G.rect(cx0,y,cx1-cx0,h);G.clip();const tot=lines.length*lh;let ty=va=='top'?y+lh/2+1:va=='middle'?y+h/2-tot/2+lh/2:y+h-tot+lh/2-2*z;
   for(const L of lines){const tx=ha=='center'?x+w/2:ha=='right'?x+w-pad:x+pad;G.textAlign=ha=='center'?'center':ha=='right'?'right':'left';G.fillText(L,tx,ty);
    if(st&&(st.u||st.s)){const lw=G.measureText(L).width,lx=ha=='center'?tx-lw/2:ha=='right'?tx-lw:tx;G.fillRect(lx,st.u?ty+lh*.35:ty,lw,Math.max(1,z))}ty+=lh}G.restore()}
  /* comments: a red corner; data validation lists: an arrow when the cell is selected */
  for(const k of Object.keys(s.cm)){const[r,c]=spRC(+k);if(r<r0||r>r1||c<c0||c>c1)continue;const x=X(c+1),y=Y(r);G.fillStyle='#d00';G.beginPath();G.moveTo(x-6*z,y);G.lineTo(x,y);G.lineTo(x,y+6*z);G.fill()}
  /* a value kept from the file, or none in its place: an amber corner at the top left (its tooltip and the status line say why) */
  for(const[r,c,x,y,w,h,cl]of items)if(cl&&cl.hd){G.fillStyle='#c77700';G.beginPath();G.moveTo(x+1,y+1);G.lineTo(x+1+6*z,y+1);G.lineTo(x+1,y+1+6*z);G.fill()}}
 const mergeIn=(s,r,c)=>s.merges.some(m=>r>=m.r0&&r<=m.r1&&c>=m.c0&&c<=m.c1);
 function draw(){if(!W.el.isConnected)return;geom(sh);const d=devicePixelRatio||1;g.setTransform(d,0,0,d,0,0);g.fillStyle='#fff';g.fillRect(0,0,VW,VH);
  const f=sh.freeze,fx_=FX(),fy_=FY();
  const cMain0=colAtX(HW+fx_+1),cMain1=Math.min(SPM-1,colAtX(VW-1)),rMain0=rowAtY(HH+fy_+1),rMain1=Math.min(SPR-1,rowAtY(VH-1));
  const panes=[[f.r,rMain1,f.c,cMain1,HW+fx_,HH+fy_],[f.r,rMain1,0,f.c-1,HW,HH+fy_],[0,f.r-1,f.c,cMain1,HW+fx_,HH],[0,f.r-1,0,f.c-1,HW,HH]];
  for(const[r0,r1,c0,c1,px,py]of panes){if(r1<r0||c1<c0)continue;const R0=r0==f.r?Math.max(r0,rMain0):r0,C0=c0==f.c?Math.max(c0,cMain0):c0;const pw=(c0==0&&f.c?HW+fx_:VW)-px,ph=(r0==0&&f.r?HH+fy_:VH)-py;if(pw<=0||ph<=0)continue;
   g.save();g.beginPath();g.rect(px,py,pw,ph);g.clip();paint(g,sh,R0,r1,C0,c1,Xc,Yr,zoom,{grid:sh.grid!==false});drawSel({r0,r1,c0,c1,px,py,pw,ph});g.restore()}
  if(f.c){g.fillStyle='#9ca3af';g.fillRect(HW+fx_-1,HH,1.5,VH)}if(f.r){g.fillStyle='#9ca3af';g.fillRect(HW,HH+fy_-1,VW,1.5)}
  drawHeaders(cMain0,cMain1,rMain0,rMain1);placeCharts();placeEditor()}
 function selBounds(){let r0=1e9,r1=-1,c0=1e9,c1=-1;for(const g_ of sel.rs){r0=Math.min(r0,g_.r0);r1=Math.max(r1,g_.r1);c0=Math.min(c0,g_.c0);c1=Math.max(c1,g_.c1)}return{r0,r1,c0,c1}}
 function rectOf(gr,P){/* a range's rectangle on screen within one pane */
  if(gr.r1<P.r0||gr.r0>P.r1||gr.c1<P.c0||gr.c0>P.c1)return null;const x0=gr.c0<P.c0?P.px-3:Xc(gr.c0),x1=gr.c1>P.c1?P.px+P.pw+3:Xc(gr.c1+1),y0=gr.r0<P.r0?P.py-3:Yr(gr.r0),y1=gr.r1>P.r1?P.py+P.ph+3:Yr(gr.r1+1);return[x0,y0,x1-x0,y1-y0]}
 function drawSel(P){const ac='#1a73e8';g.fillStyle='rgba(26,115,232,.12)';
  for(const gr of sel.rs){const R=rectOf(gr,P);if(!R)continue;g.fillRect(...R);g.strokeStyle=ac;g.lineWidth=sel.rs.length>1?1:2;g.strokeRect(R[0]+.5,R[1]+.5,R[2]-1,R[3]-1)}
  const m=mergeAt(sel.r,sel.c)||{r0:sel.r,r1:sel.r,c0:sel.c,c1:sel.c};const A=rectOf(m,P);if(A){g.fillStyle='#fff';const cl=cellAt(m.r0,m.c0);if(cl&&cl.st&&cl.st.bg)g.fillStyle=cl.st.bg;
   g.save();g.beginPath();g.rect(...A);g.clip();g.fillRect(...A);paint(g,sh,m.r0,m.r1,m.c0,m.c1,Xc,Yr,zoom,{grid:false});g.restore();g.strokeStyle=ac;g.lineWidth=2;g.strokeRect(A[0]+1,A[1]+1,A[2]-2,A[3]-2)}
  /* the whole of a result, while one of its cells is chosen */
  const oc=cellAt(sel.r,sel.c),oa=oc&&(oc.f!=null?SPE.areaOf(oc):isFilled(sh,spK(sel.r,sel.c),oc)?SPE.areaOf(oc.sp.cell):null),oR=oa&&rectOf(oa,P);if(oR){g.strokeStyle='#5b8def';g.lineWidth=1;g.strokeRect(oR[0]+.5,oR[1]+.5,oR[2]-1,oR[3]-1)}
  /* the fill handle */
  const last=sel.rs.at(-1);const H=rectOf({r0:last.r1,r1:last.r1,c0:last.c1,c1:last.c1},P);if(H&&!edit){g.fillStyle=ac;g.fillRect(H[0]+H[2]-4,H[1]+H[3]-4,7,7);g.strokeStyle='#fff';g.lineWidth=1;g.strokeRect(H[0]+H[2]-4.5,H[1]+H[3]-4.5,8,8)}
  if(fillDrag&&fillDrag.to){const R=rectOf(fillDrag.to,P);if(R){g.setLineDash([4,3]);g.strokeStyle='#555';g.strokeRect(R[0]+.5,R[1]+.5,R[2]-1,R[3]-1);g.setLineDash([])}}
  if(clip&&clip.sheet===sh&&!clip.done){const R=rectOf(clip.g,P);if(R){g.setLineDash([5,4]);g.lineDashOffset=-(Date.now()/60%9);g.strokeStyle='#1a73e8';g.lineWidth=2;g.strokeRect(R[0]+1,R[1]+1,R[2]-2,R[3]-2);g.setLineDash([])}}
  if(edit&&edit.pt){const R=rectOf(edit.pt.g,P);if(R){g.setLineDash([4,3]);g.strokeStyle='#e8710a';g.lineWidth=2;g.strokeRect(R[0]+1,R[1]+1,R[2]-2,R[3]-2);g.setLineDash([])}}
  /* list validation: a ▾ by the active cell */
  const dv=dvAt(sel.r,sel.c);if(dv&&dv.t=='list'&&A){g.fillStyle='#f3f4f6';g.fillRect(A[0]+A[2]+1,A[1],16,A[3]);g.strokeStyle='#9ca3af';g.strokeRect(A[0]+A[2]+1.5,A[1]+.5,15,A[3]-1);g.fillStyle='#333';g.font='10px sans-serif';g.textAlign='center';g.fillText('▼',A[0]+A[2]+9,A[1]+A[3]/2)}
  /* AutoFilter buttons */
  for(const F of spFiltersOf(sh))if(F.r0>=P.r0&&F.r0<=P.r1)for(let c=Math.max(F.c0,P.c0);c<=Math.min(F.c1,P.c1);c++){const x=Xc(c+1)-17,y=Yr(F.r0)+(Yr(F.r0+1)-Yr(F.r0)-15)/2;g.fillStyle=F.cr&&F.cr[c]?'#dbeafe':'#f3f4f6';g.fillRect(x,y,15,15);g.strokeStyle='#9ca3af';g.lineWidth=1;g.strokeRect(x+.5,y+.5,14,14);g.fillStyle='#333';g.font='9px sans-serif';g.textAlign='center';g.fillText(F.cr&&F.cr[c]?'⧩':'▼',x+7.5,y+8)}}
 function drawHeaders(c0,c1,r0,r1){const f=sh.freeze,b=selBounds(),full=g_=>g_.r0==0&&g_.r1==SPR-1,fullC=g_=>g_.c0==0&&g_.c1==SPM-1;
  g.font=`${Math.max(9,11*zoom)}px Segoe UI,Arial,sans-serif`;g.textBaseline='middle';g.textAlign='center';
  g.fillStyle='#f3f4f6';g.fillRect(0,0,VW,HH);g.fillRect(0,0,HW,VH);
  const cols=[];for(let c=0;c<f.c;c++)cols.push(c);for(let c=Math.max(f.c,c0);c<=c1;c++)cols.push(c);
  for(const c of cols){const x=Xc(c),w=Xc(c+1)-x;if(w<=0||x+w<HW||(c>=f.c&&x+w<HW+FX()))continue;const on=c>=b.c0&&c<=b.c1,all=sel.rs.some(g_=>full(g_)&&c>=g_.c0&&c<=g_.c1);
   if(on){g.fillStyle=all?'#1a73e8':'#d3e3fd';g.fillRect(Math.max(x,c>=f.c?HW+FX():HW),0,w,HH)}g.fillStyle=all?'#fff':on?'#0b57d0':'#444';g.fillText(SPE.colName(c),x+w/2,HH/2);g.fillStyle='#d1d5db';g.fillRect(x+w-1,0,1,HH)}
  const rows=[];for(let r=0;r<f.r;r++)rows.push(r);for(let r=Math.max(f.r,r0);r<=r1;r++)rows.push(r);
  g.save();g.beginPath();g.rect(0,HH,HW,VH);g.clip();
  for(const r of rows){const y=Yr(r),h=Yr(r+1)-y;if(h<=0||(r>=f.r&&y+h<HH+FY()))continue;const on=r>=b.r0&&r<=b.r1,all=sel.rs.some(g_=>fullC(g_)&&r>=g_.r0&&r<=g_.r1);
   if(on){g.fillStyle=all?'#1a73e8':'#d3e3fd';g.fillRect(0,Math.max(y,r>=f.r?HH+FY():HH),HW,h)}g.fillStyle=all?'#fff':on?'#0b57d0':'#444';g.fillText(String(r+1),HW/2,y+h/2);g.fillStyle='#d1d5db';g.fillRect(0,y+h-1,HW,1)}
  g.restore();g.fillStyle='#d1d5db';g.fillRect(HW-1,0,1,VH);g.fillRect(0,HH-1,VW,1);g.fillStyle='#e5e7eb';g.fillRect(0,0,HW-1,HH-1);g.fillStyle='#9ca3af';g.beginPath();g.moveTo(HW-5,HH-14);g.lineTo(HW-5,HH-5);g.lineTo(HW-14,HH-5);g.fill()}
 /* ================= selection ================= */
 const clampR=r=>Math.max(0,Math.min(SPR-1,r)),clampC=c=>Math.max(0,Math.min(SPM-1,c));
 const norm=(a,b,c,d)=>({r0:Math.min(a,c),r1:Math.max(a,c),c0:Math.min(b,d),c1:Math.max(b,d)});
 function grow(g_){/* a range made large enough to hold every merged cell it touches */let ch=true;while(ch){ch=false;for(const m of sh.merges){if(m.r1>=g_.r0&&m.r0<=g_.r1&&m.c1>=g_.c0&&m.c0<=g_.c1&&(m.r0<g_.r0||m.r1>g_.r1||m.c0<g_.c0||m.c1>g_.c1)){g_.r0=Math.min(g_.r0,m.r0);g_.r1=Math.max(g_.r1,m.r1);g_.c0=Math.min(g_.c0,m.c0);g_.c1=Math.max(g_.c1,m.c1);ch=true}}}return g_}
 function select(r,c,ext,add){r=clampR(r);c=clampC(c);if(ext){sel.rs[sel.rs.length-1]=grow(norm(sel.ar,sel.ac,r,c))}else{const m=mergeAt(r,c);if(m){r=m.r0;c=m.c0}const gg=m?{...m}:{r0:r,r1:r,c0:c,c1:c};if(add)sel.rs.push(gg);else sel.rs=[gg];sel.r=r;sel.c=c;sel.ar=r;sel.ac=c}
  afterSel()}
 function afterSel(){if(!edit){fx.value=spInput(cellAt(sel.r,sel.c))}nb.value=nameOfSel();status();updTb();redraw()}
 function nameOfSel(){const g_=sel.rs.at(-1);for(const[n,v]of Object.entries(book.names)){const r=spParseRange(v.ref);if(r&&(v.sheet||sh.name)==sh.name&&r.r0==g_.r0&&r.r1==g_.r1&&r.c0==g_.c0&&r.c1==g_.c1)return n}if(sel.rs.length==1&&g_.r0==g_.r1&&g_.c0==g_.c1)return SPE.a1(sel.r,sel.c);const m=mergeAt(sel.r,sel.c);if(m&&m.r0==g_.r0&&m.c0==g_.c0&&m.r1==g_.r1&&m.c1==g_.c1)return SPE.a1(sel.r,sel.c);return spRangeStr(g_)}
 function scrollInto(r,c){geom(sh);const f=sh.freeze;if(r>=f.r){const top=(sh._ry[r]-sh._ry[f.r])*zoom,bot=(sh._ry[r+1]-sh._ry[f.r])*zoom,vh=VH-HH-FY();if(top<sc.scrollTop)sc.scrollTop=top;else if(bot>sc.scrollTop+vh)sc.scrollTop=bot-vh}
  if(c>=f.c){const l=(sh._cx[c]-sh._cx[f.c])*zoom,rr=(sh._cx[c+1]-sh._cx[f.c])*zoom,vw=VW-HW-FX();if(l<sc.scrollLeft)sc.scrollLeft=l;else if(rr>sc.scrollLeft+vw)sc.scrollLeft=Math.min(l,rr-vw)}
  if(parseFloat(sp.style.height)<HH+FY()+(sh._ry[r+1]-sh._ry[f.r])*zoom+200)sizeSpacer()}
 /* Ctrl+arrow: to the edge of the data */
 function jump(r,c,dr,dc){const has=(r,c)=>{const cl=cellAt(r,c);return cl&&spText(cl)!==''};const ok=(r,c)=>r>=0&&r<SPR&&c>=0&&c<SPM;
  if(!ok(r+dr,c+dc))return[r,c];if(has(r,c)&&has(r+dr,c+dc)){while(ok(r+dr,c+dc)&&has(r+dr,c+dc)){r+=dr;c+=dc}return[r,c]}
  r+=dr;c+=dc;if(dr>0||dc>0){/* the next filled cell, using the stored cells rather than walking 100,000 rows */let best=null;for(const k of sh.cells.keys()){const rr=Math.floor(k/SPM),cc=k%SPM;if(dr&&cc==c&&rr>=r&&(best==null||rr<best)&&has(rr,cc))best=rr;if(dc&&rr==r&&cc>=c&&(best==null||cc<best)&&has(rr,cc))best=cc}
   if(best==null)return dr?[SPR-1,c]:[r,SPM-1];return dr?[best,c]:[r,best]}
  while(ok(r,c)&&!has(r,c)&&ok(r+dr,c+dc)){r+=dr;c+=dc}return[r,c]}
 /* ================= changes, undo and redo ================= */
 const clone=s=>({...s,cells:new Map([...s.cells].map(([k,c])=>[k,{...c,ast:undefined,_g:0}])),cw:{...s.cw},rh:{...s.rh},hid:{...s.hid},hc:{...s.hc},freeze:{...s.freeze},merges:s.merges.map(m=>({...m})),cf:JSON.parse(JSON.stringify(s.cf)),dv:JSON.parse(JSON.stringify(s.dv)),cm:{...s.cm},charts:JSON.parse(JSON.stringify(s.charts)),filter:s.filter?JSON.parse(JSON.stringify(s.filter)):null,tables:JSON.parse(JSON.stringify(s.tables||[])),_cx:null,fk:null});
 function begin(label){if(tx)commit();tx={label,cells:new Map(),snaps:new Map(),book:null,sel:JSON.parse(JSON.stringify(sel)),sheet:sh}}
 function setCell(s,r,c,cell){const k=spK(r,c);if(!tx.snaps.has(s)){const key=s.id+':'+k;if(!tx.cells.has(key))tx.cells.set(key,[s,k,s.cells.get(k)])}if(cell&&!cell.ln)delete cell.ln;if(cell&&(cell.v!=null&&cell.v!==''||cell.f!=null||cell.st||cell.ln))s.cells.set(k,cell);else s.cells.delete(k);s.fk=null}
 function snap(s){if(!tx.snaps.has(s))tx.snaps.set(s,clone(s))}
 /* without the trees the engine keeps beside them */
 const namesCopy=()=>JSON.parse(JSON.stringify(book.names,(k,v)=>k=='ast'?undefined:v));
 function snapBook(){if(!tx.book)tx.book={sheets:[...book.sheets],names:namesCopy(),active:book.active}}
 /* an array formula and the cells it filled change together or not at all (Excel's rule). The ones that fill by themselves
    let go of their cells when the formula goes. Anything else that would break one up is undone, with a word why */
 function arraysOk(){if(!book._ar)return true;const all=new Map();for(const s of book.sheets)for(const[k,cl]of s.cells){const ar=cl.of||(cl.f!=null&&spBig(cl.ar)?cl.ar:null);if(!ar)continue;let x=all.get(ar);if(!x)all.set(ar,x={n:0,of:[]});if(cl.of){x.of.push([s,k,cl])}else{x.n++;x.s=s;x.k=k}}
  for(const[ar,x]of all){if(!x.n&&ar.dy){for(const[s,k,cl]of x.of)setCell(s,...spRC(k),{v:null,st:cl.st});continue}
   if(x.n!=1||x.of.length!=ar.h*ar.w-1||x.of.some(([s,k])=>{const d=k-x.k,i=Math.floor(k/SPM)-Math.floor(x.k/SPM),j=d-i*SPM;return s!==x.s||i<0||j<0||i>=ar.h||j>=ar.w}))return false}return true}
 /* a cell a formula fills (cell.sp) is not typed, pasted or filled over: the first one that would be, or null */
 const isFilled=(s,k,c)=>SPE.filled(s,k,c),holds=c=>!!c&&(c.f!=null||c.v!=null&&c.v!==''&&!c.sp);
 function overResult(){if(!book._sp||!book._sp.size)return null;for(const[s,k,old]of tx.cells.values())if(old&&old.sp&&isFilled(s,k,old)&&holds(s.cells.get(k)))return[k,old.sp];return null}
 const partOf=(k,a)=>`${SPE.a1(...spRC(k))} shows part of the result of the formula in ${SPE.a1(a.r,a.c)}. Change or clear that formula, or put this somewhere else.`;
 function commit(opts){if(!tx)return;tables.settle();const over=overResult();if(over||!arraysOk()){const t=tx,was=dirty;tx=null;apply(t);changed(t,{quiet:1});dirty=was;ttl();info('Part of a result',over?partOf(...over):'These cells belong to one formula, which fills all of them. Change or clear them all together.');return}const t=tx;tx=null;if(!t.cells.size&&!t.snaps.size&&!t.book){redraw();return}undoS.push(t);if(undoS.length>200)undoS.shift();redoS=[];changed(t,opts);const m=tables.told;if(m)setTimeout(()=>say(m),0)/* (after the next cell is chosen) */}
 function changed(t,opts){dirty=true;vers++;cfCache=null;
  const struct=t.snaps.size||t.book||[...t.cells.values()].some(([s,k,old])=>old&&old.f!=null||(s.cells.get(k)||{}).f!=null);
  if(struct||!book._dep){book._dep=null;for(const s of book.sheets)s.fk=null;spRecalc(book,null)}else spRecalc(book,[...t.cells.values()].map(([s,k])=>[s,...spRC(k)]));
  for(const s of t.snaps.keys())regeom(s);for(const[s,k,old]of t.cells.values()){const n=s.cells.get(k);if((old&&old.st&&old.st.sz)||(n&&n.st&&n.st.sz))regeom(s)}if(spFiltersOf(sh).length)applyFilter(false);ttl();afterSel();sizeSpacer();renderTabs();if(!(opts&&opts.quiet))status();
  if(notey){const n=countCells();const d=(n-lastCount)*20;lastCount=n;lastChange={label:t.label,sheet:sh,r:sel.r,c:sel.c,cells:[...t.cells.values()].map(([s_,k])=>[s_,k])};notey.edited(opts&&opts.kind||(t.label=='Paste'?'insertFromPaste':''),d)}}
 let lastCount=0,lastChange=null;const countCells=()=>book.sheets.reduce((a,s_)=>a+s_.cells.size,0);
 function apply(t){/* undo t, giving what redoes it */const inv={label:t.label,cells:new Map(),snaps:new Map(),book:null,sel:JSON.parse(JSON.stringify(sel)),sheet:sh};
  if(t.book){inv.book={sheets:[...book.sheets],names:namesCopy(),active:book.active};book.sheets=t.book.sheets;book.names=t.book.names;book.active=t.book.active}
  for(const[s,old]of t.snaps){inv.snaps.set(s,clone(s));Object.assign(s,old,{_cx:null,fk:null})}
  for(const[key,[s,k,old]]of t.cells){inv.cells.set(key,[s,k,s.cells.get(k)]);if(old)s.cells.set(k,old);else s.cells.delete(k);s.fk=null}
  if(!book.sheets.includes(t.sheet))t.sheet=book.sheets[0];sh=t.sheet;sel=t.sel;sh._sel=sel;return inv}
 function undo(){if(edit)cancelEdit();const t=undoS.pop();if(!t)return say('Nothing to undo');redoS.push(apply(t));changed(t,{kind:'historyUndo'});say('Undone: '+t.label)}
 function redo(){if(edit)cancelEdit();const t=redoS.pop();if(!t)return say('Nothing to redo');undoS.push(apply(t));changed(t);say('Redone: '+t.label)}
 /* style changes: fn(old style object) → new style object, for every cell of the selection */
 function styleSel(label,fn){begin(label);for(const gr of sel.rs){const big=(gr.r1-gr.r0+1)*(gr.c1-gr.c0+1)>200000;
   if(big){/* whole rows or columns: the cells that exist, plus the visible ones */const ks=new Set();eachIn(sh,gr,(cl,r,c)=>ks.add(spK(r,c)));for(let r=Math.max(gr.r0,rowAtY(HH+FY()+1));r<=Math.min(gr.r1,rowAtY(VH-1));r++)for(let c=Math.max(gr.c0,colAtX(HW+FX()+1));c<=Math.min(gr.c1,colAtX(VW-1));c++)ks.add(spK(r,c));
    for(const k of ks){const[r,c]=spRC(k);const cl=sh.cells.get(k);const st=fn(cl&&cl.st?{...cl.st}:{});setCell(sh,r,c,{...(cl||{v:null}),ast:undefined,st:clean(st)})}}
   else for(let r=gr.r0;r<=gr.r1;r++)for(let c=gr.c0;c<=gr.c1;c++){const cl=sh.cells.get(spK(r,c));const st=fn(cl&&cl.st?{...cl.st}:{},r,c);setCell(sh,r,c,{...(cl||{v:null}),ast:undefined,st:clean(st)})}}
  commit({quiet:1})}
 const clean=st=>{if(!st)return undefined;for(const k of Object.keys(st))if(st[k]==null||st[k]===''||st[k]===false||k=='bd'&&!Object.keys(st.bd).length)delete st[k];return Object.keys(st).length?st:undefined};
 const cur=()=>{const cl=cellAt(sel.r,sel.c);return(cl&&cl.st)||{}};
 /* ================= editing ================= */
 function startEdit(text,mode,src){if(edit)return;const cl=cellAt(sel.r,sel.c);edit={mode:mode||'edit',src:src||'cell',orig:spInput(cl),pt:null,home:sh,sheet:sh.name,r:sel.r,c:sel.c};const t=text==null?edit.orig:text;ed.value=t;fx.value=t;
  ed.style.display='block';placeEditor();if(edit.src=='cell'){ed.focus();ed.setSelectionRange(t.length,t.length)}status('Edit');hintUpd();redraw()}
 function placeEditor(){if(!edit){ed.style.display='none';return}const m=mergeAt(sel.r,sel.c)||{r0:sel.r,r1:sel.r,c0:sel.c,c1:sel.c};const x=Xc(m.c0),y=Yr(m.r0),w=Xc(m.c1+1)-x,h=Yr(m.r1+1)-y;const st=cur();
  ed.style.left=Math.max(HW,x)+'px';ed.style.top=Math.max(HH,y)+'px';ed.style.minWidth=Math.max(20,w)+'px';ed.style.height=Math.max(h,DH*zoom)+'px';ed.style.font=fontOf(st);ed.style.color=st.fc||'#000';ed.style.background=st.bg||'#fff';ed.style.textAlign=st.ha||'left';
  ed.style.width='auto';const need=Math.min(gw.clientWidth-x-4,Math.max(w,measure(ed.value,st)+24));ed.style.width=need+'px';ed.style.whiteSpace=st.wrap?'pre-wrap':'pre'}
 const mctx=document.createElement('canvas').getContext('2d');const measure=(t,st)=>{mctx.font=fontOf(st);return Math.max(...String(t).split('\n').map(l=>mctx.measureText(l).width))};
 function commitEdit(dr,dc){if(!edit)return true;const text=edit.src=='bar'?fx.value:ed.value;const home=edit.home;if(home!==sh){const i=book.sheets.indexOf(home);sh=home;book.active=i;sel=sh._sel||sel;renderTabs()}const r=edit.r,c=edit.c;sel.r=r;sel.c=c;
  if(text!==edit.orig){const x=spParse(text);
   let tf=null;if(x&&x.f){const t=tables.typed(x.f,r,c);if(t){x.f=t.f;tf=t.tf}}
   if(x&&x.f){const badF=e=>info('This formula has a problem',offEsc(e&&e.why||'Check the brackets, commas and quotation marks')+'.<br><code>'+offEsc(text)+'</code>');try{SPE.parse(x.f.slice(1))}catch(e){let fix=x.f;const open=(fix.match(/\(/g)||[]).length-(fix.match(/\)/g)||[]).length;if(open>0){fix+=')'.repeat(open);try{SPE.parse(fix.slice(1));x.f=fix}catch(e2){badF(e2);return false}}else{badF(e);return false}}}
   const dv=dvAt(r,c);if(dv&&x&&!dvOk(dv,x)){info('Not allowed here',offEsc(dv.msg||dvMsg(dv)));return false}
   const old=cellAt(r,c);if(clip&&!clip.cut){clip=null}begin('Typing');const st=old&&old.st?{...old.st}:{};if(x&&x.nf&&(!st.nf||st.nf=='General'||(/[yd]/.test(x.nf)&&!/[yd]/.test(st.nf))))st.nf=x.nf;
   const cell=x?(x.f?{f:x.f,...(tf?{tf}:{})}:{v:x.v}):{v:null};if(x&&x.f&&old&&old.ar&&!old.ar.dy&&!spBig(old.ar))cell.ar=spAr(1,1,0);/* another text in a linked cell keeps the link, as in Excel; nothing in it: no link */if(x&&old&&old.ln)cell.ln=old.ln;if(x&&x.f&&/^=HYPERLINK\(/i.test(x.f)&&!st.fc&&!st.u)Object.assign(st,SP_LNLOOK);cell.st=clean(st);setCell(sh,r,c,cell);
   if(st.wrap){const w=Xc(c+1)-Xc(c);mctx.font=fontOf(st);const lines=Math.ceil(measure(text,st)/Math.max(10,w-6)+.01);if(sh.rh[r]==null||sh.rh[r]<lines*DH){snap(sh);sh.rh[r]=Math.min(400,Math.max(DH,lines*18))}}
   endEdit();commit()}else endEdit();
  if(dc&&!dr){if(tabStart==null)tabStart=c}if(dr&&!dc&&tabStart!=null&&sel.rs.length==1&&sel.rs[0].r0==sel.rs[0].r1&&sel.rs[0].c0==sel.rs[0].c1){const sc_=tabStart;tabStart=null;select(r+dr,sc_);scrollInto(sel.r,sel.c);return true}if(dr)tabStart=null;
  if(dr||dc){const g_=sel.rs[0];if(sel.rs.length==1&&(g_.r0!=g_.r1||g_.c0!=g_.c1)&&!(mergeAt(r,c)&&g_.r0==mergeAt(r,c).r0&&g_.r1==mergeAt(r,c).r1)){/* Enter inside a selection moves within it */let nr=r+dr,nc=c+dc;if(nr>g_.r1){nr=g_.r0;nc++}if(nc>g_.c1){nc=g_.c0;if(dc)nr++}if(nr>g_.r1)nr=g_.r0;if(nr<g_.r0)nr=g_.r1;if(nc<g_.c0)nc=g_.c1;sel.r=nr;sel.c=nc;afterSel()}else{const m=mergeAt(r,c);select((dr>0&&m?m.r1:r)+dr,(dc>0&&m?m.c1:c)+dc)}scrollInto(sel.r,sel.c)}
  return true}
 function endEdit(){edit=null;ed.style.display='none';hint.style.display='none';sc.focus({preventScroll:true});status();redraw()}
 function cancelEdit(){if(!edit)return;endEdit();fx.value=spInput(cellAt(sel.r,sel.c))}
 /* while typing a formula: the description of the function being typed, and names to choose from */
 let hintSel=0,hintList=[];
 function hintUpd(){const el=edit&&edit.src=='bar'?fx:ed,t=el.value.slice(0,el.selectionStart||el.value.length);hint.style.display='none';hintList=[];if(!edit||t[0]!='=')return;
  const m=/([A-Z][A-Z0-9.]*)$/i.exec(t);if(m&&!SPE.parseA1(m[1])){const p=m[1].toUpperCase(),own=SPE.localsIn(t.slice(0,-m[1].length)),mine=Object.keys(book.names).filter(n=>/^LAMBDA\(/i.test(book.names[n].ref));/* a name that LET or LAMBDA gives, written whole: nothing to offer */if(own.includes(p))return;
   hintList=[...own.filter(n=>n.startsWith(p)),...[...Object.keys(SPE.F),...mine].filter(n=>n.startsWith(p)).sort((a,b)=>spfnOld(a)-spfnOld(b)||(a<b?-1:1))];if(hintList.length){hintSel=Math.min(hintSel,hintList.length-1);
   /* (eight at a time, the chosen one among them; its group and how many there are, below) */const from=Math.min(Math.max(0,hintSel-6),Math.max(0,hintList.length-8)),hn=hintList[hintSel],hg=own.includes(hn)?'':spfnGroup(hn);
   hint.innerHTML=ttUi`${hintList.slice(from,from+8).map((n,i)=>ttUi`<div class='sp-hi${i+from==hintSel?' on':''}' data-n='${n}'><b>${n}</b> <span>${own.includes(n)?'a name in this formula':SPE.F[n]?(SPE.D[n]||'').split(':').slice(1).join(':'):'a function of this workbook'}</span></div>`)}<div class='sp-hk'>Tab: put in the name${hintList.length>1?` · ${hintSel+1} of ${hintList.length}, ↑ ↓`:''}${hg?' · '+hg:''}</div>`;showHint();hint.querySelectorAll('.sp-hi').forEach(d=>d.onmousedown=e=>{e.preventDefault();takeHint(d.dataset.n)});return}}
  /* inside a function's brackets: its description */let depth=0,fn=null;for(let i=t.length-1;i>=0;i--){const ch=t[i];if(ch==')')depth++;else if(ch=='('){if(depth)depth--;else{const mm=/([A-Z][A-Z0-9.]*)$/i.exec(t.slice(0,i));if(mm){fn=mm[1].toUpperCase();break}}}}
  const nm=fn&&!SPE.F[fn]&&book.names[fn];if(nm&&/^LAMBDA\(/i.test(nm.ref)){hint.innerHTML=ttUi`<div class='sp-hd'>${fn+' = '+nm.ref}</div>`;showHint();return}
  if(fn&&SPE.D[fn]){hint.innerHTML=ttUi`<div class='sp-hd'>${SPE.D[fn]}</div>`;showHint()}}
 function showHint(){hint.style.display='block';const el=edit.src=='bar'?fx:ed;const r=el.getBoundingClientRect(),gr=gw.getBoundingClientRect();hint.style.left=Math.max(0,r.left-gr.left)+'px';hint.style.top=(edit.src=='bar'?2:r.bottom-gr.top+2)+'px'}
 function takeHint(n){const el=edit.src=='bar'?fx:ed;const pos=el.selectionStart,t=el.value;const m=/([A-Z][A-Z0-9.]*)$/i.exec(t.slice(0,pos));const a=pos-(m?m[1].length:0);const b=SPE.F[n]||book.names[n]?'(':'';el.value=t.slice(0,a)+n+b+t.slice(pos);const e=a+n.length+b.length;el.setSelectionRange(e,e);sync(el);hintUpd()}
 function sync(from){if(from===ed)fx.value=ed.value;else ed.value=fx.value;placeEditor()}
 /* clicking cells while typing a formula puts their addresses in */
 function refWanted(){const el=edit.src=='bar'?fx:ed;const t=el.value;if(t[0]!='=')return false;if(edit.pt&&el.selectionStart==edit.pt.b)return true;const before=t.slice(0,el.selectionStart).trimEnd();return /[=(,+\-*/^&<>:;]$/.test(before)}
 function putRef(g_,sheetName){const el=edit.src=='bar'?fx:ed;const ref=(sheetName&&sheetName!=edit.sheet?(/^[A-Za-z_][A-Za-z0-9_]*$/.test(sheetName)?sheetName:"'"+sheetName.replace(/'/g,"''")+"'")+'!':'')+spRangeStr(g_);
  let a=el.selectionStart,b=el.selectionEnd;if(edit.pt&&a==edit.pt.b){a=edit.pt.a}el.value=el.value.slice(0,a)+ref+el.value.slice(b);edit.pt={a,b:a+ref.length,g:g_};el.setSelectionRange(a+ref.length,a+ref.length);sync(el);redraw()}
 ed.addEventListener('input',()=>{edit&&(edit.pt=null);sync(ed);hintSel=0;hintUpd()});fx.addEventListener('input',()=>{if(!edit)startEdit(fx.value,'edit','bar');edit.pt=null;sync(fx);hintSel=0;hintUpd()});
 fx.addEventListener('focus',()=>{if(!edit)startEdit(null,'edit','bar');else edit.src='bar'});
 fx.addEventListener('keydown',e=>{e.stopPropagation();edKey(e,fx)});ed.addEventListener('keydown',e=>{e.stopPropagation();edKey(e,ed)});
 function edKey(e,el){if(hintList.length&&hint.style.display!='none'){if(e.key=='ArrowDown'||e.key=='ArrowUp'){e.preventDefault();hintSel=(hintSel+(e.key=='ArrowDown'?1:hintList.length-1))%hintList.length;hintUpd();return}if(e.key=='Tab'){e.preventDefault();takeHint(hintList[hintSel]);return}}
  const k=e.key;if(k=='Enter'&&!e.altKey){e.preventDefault();if(e.ctrlKey){fillSelWith(el.value);return}commitEdit(e.shiftKey?-1:1,0);return}
  if(k=='Enter'&&e.altKey){e.preventDefault();const p=el.selectionStart;el.value=el.value.slice(0,p)+'\n'+el.value.slice(el.selectionEnd);el.setSelectionRange(p+1,p+1);sync(el);return}
  if(k=='Tab'){e.preventDefault();const t=!e.shiftKey&&edit.home===sh&&tables.last();if(commitEdit(0,e.shiftKey?-1:1)&&t&&spTblAt(sh,sptEnd(t),t.c1)===t)tables.addRow(t,sptEnd(t)+1);return}if(k=='Escape'){e.preventDefault();cancelEdit();return}
  if(k=='F2'){e.preventDefault();edit.mode=edit.mode=='enter'?'edit':'enter';status(edit.mode=='enter'?'Enter':'Edit');return}
  if(k=='F4'){e.preventDefault();cycleAbs(el);return}
  if(edit.mode=='enter'&&/^Arrow/.test(k)&&el===ed){const d={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[k];
   if(refWanted()){e.preventDefault();const base=edit.pt?edit.pt.g:{r0:sel.r,c0:sel.c,r1:sel.r,c1:sel.c};let r=(edit.pt?base.r1:sel.r)+d[0],c=(edit.pt?base.c1:sel.c)+d[1];r=clampR(r);c=clampC(c);putRef(e.shiftKey&&edit.pt?norm(base.r0,base.c0,r,c):{r0:r,r1:r,c0:c,c1:c});return}
   e.preventDefault();commitEdit(d[0],d[1]);return}}
 function cycleAbs(el){const t=el.value,p=el.selectionStart;const re=/\$?[A-Z]{1,3}\$?\d+/gi;let m;while((m=re.exec(t))){if(p>=m.index&&p<=m.index+m[0].length){const s=m[0],a=/^\$/.test(s),b=/[A-Z]\$\d/i.test(s);const base=s.replace(/\$/g,''),cl=/[A-Z]+/i.exec(base)[0],rw=base.slice(cl.length);const nx=!a&&!b?'$'+cl+'$'+rw:a&&b?cl+'$'+rw:!a&&b?'$'+cl+rw:cl+rw;el.value=t.slice(0,m.index)+nx+t.slice(m.index+s.length);el.setSelectionRange(m.index+nx.length,m.index+nx.length);sync(el);return}}}
 function fillSelWith(text){/* Ctrl+Enter: the same entry in every selected cell, formulas adjusted */const x=spParse(text);endEdit();begin('Fill');for(const gr of sel.rs)for(let r=gr.r0;r<=Math.min(gr.r1,gr.r0+50000);r++)for(let c=gr.c0;c<=gr.c1;c++){const old=cellAt(r,c);const cell=!x?{v:null}:x.f?{f:SPE.copyFormula(x.f,r-sel.r,c-sel.c)}:{v:x.v};cell.st=old&&old.st;if(x&&old&&old.ln)cell.ln=old.ln;setCell(sh,r,c,cell)}commit()}
 /* ================= data validation ================= */
 const dvAt=(r,c)=>sh.dv.find(d=>r>=d.r0&&r<=d.r1&&c>=d.c0&&c<=d.c1);
 /* the cells a list of allowed values points at: a range, on this or another sheet, or a name. null: a formula, not worked out here */
 function dvRef(l){const n=book.names[l.slice(1).trim().toUpperCase()],t=n?n.ref:l.slice(1),m=/^(?:'((?:[^']|'')+)'|([^!']+))!(.+)$/.exec(t);const s=m?book.sheets.find(x=>x.name.toUpperCase()==(m[1]!=null?m[1].replace(/''/g,"'"):m[2]).toUpperCase()):n?book.sheets.find(x=>x.name==n.sheet):sh,w=m?m[3]:t,g_=spParseRange(w.replace(/#$/,''));if(s&&g_&&/#$/.test(w)){/* =$E$2#: the whole of a formula's result */const c=s.cells.get(spK(g_.r0,g_.c0));return{s,g:SPE.areaOf(c)||g_}}return s&&g_?{s,g:g_}:null}
 function dvList(d){const l=String(d.list||'');if(l[0]=='='){const R=dvRef(l);if(!R)return null;const g_=R.g,out=[];for(let r=g_.r0;r<=Math.min(g_.r1,g_.r0+500);r++)for(let c=g_.c0;c<=g_.c1;c++){const t=spText(cellAt(r,c,R.s));if(t!=='')out.push(t)}return out}return l.split(',').map(s=>s.trim()).filter(Boolean)}
 function dvOk(d,x){if(x.f)return true;const v=x.v;if(v==null||v===''||d.x&&(d.x.free||d.x.es))return true;if(d.t=='list')return!dvList(d)||dvList(d).some(t=>t.toUpperCase()==String(typeof v=='number'?SPE.fmtValue(v,x.nf):v).toUpperCase());
  if(d.t=='num'||d.t=='whole'||d.t=='date'){if(typeof v!='number')return false;if(d.t=='whole'&&!Number.isInteger(v))return false;const mn=d.t=='date'?SPE.parseDate(String(d.min||''))??-Infinity:d.min===''||d.min==null?-Infinity:+d.min,mx=d.t=='date'?SPE.parseDate(String(d.max||''))??Infinity:d.max===''||d.max==null?Infinity:+d.max;return v>=mn&&v<=mx}
  if(d.t=='len')return String(v).length<=+d.max;return true}
 const dvMsg=d=>d.t=='list'?'Choose one of: '+(dvList(d)||[]).join(', '):d.t=='len'?`At most ${d.max} characters.`:`Enter ${d.t=='whole'?'a whole number':d.t=='date'?'a date':'a number'}${d.min!==''&&d.min!=null?' from '+d.min:''}${d.max!==''&&d.max!=null?' to '+d.max:''}.`;
 function dvPick(){const d=dvAt(sel.r,sel.c);if(!d||d.t!='list')return;const items=(dvList(d)||[]).map(t=>[t,'',()=>{begin('Choose');const x=spParse(t);const old=cellAt(sel.r,sel.c);setCell(sh,sel.r,sel.c,{...(x.f?{f:x.f}:{v:x.v}),st:old&&old.st,ln:old&&old.ln});commit()}]);
  const m=mergeAt(sel.r,sel.c)||{r1:sel.r,c0:sel.c};const gr=gw.getBoundingClientRect();X.popMenu(items.length?items:[[dvList(d)?'(the list is empty)':'(SpreadsheetPro cannot work out this list)','',()=>{}]],gr.left+Xc(m.c0),gr.top+Yr(m.r1+1))}
 /* ================= keyboard on the grid ================= */
 sc.addEventListener('keydown',e=>{if(edit)return;const k=e.key,c=e.ctrlKey||e.metaKey,sft=e.shiftKey;const mv=(dr,dc)=>{e.preventDefault();if(c){const base=sft?[sel.rs.at(-1).r0==sel.ar?sel.rs.at(-1).r1:sel.rs.at(-1).r0,sel.rs.at(-1).c0==sel.ac?sel.rs.at(-1).c1:sel.rs.at(-1).c0]:[sel.r,sel.c];const[r,cc]=jump(base[0],base[1],dr,dc);select(r,cc,sft);scrollInto(r,cc);return}
   if(sft){const gr=sel.rs.at(-1);const er=gr.r0==sel.ar?gr.r1:gr.r0,ec=gr.c0==sel.ac?gr.c1:gr.c0;let r=er+dr,cc=ec+dc;while(r>0&&r<SPR-1&&dr&&(sh.hid[r]||(sh._fh||{})[r]))r+=dr;select(r,cc,true);scrollInto(clampR(r),clampC(cc));return}
   const m=mergeAt(sel.r,sel.c);let r=(dr>0&&m?m.r1:sel.r)+dr,cc=(dc>0&&m?m.c1:sel.c)+dc;while(r>0&&r<SPR-1&&dr&&(sh.hid[r]||(sh._fh||{})[r]))r+=dr;while(cc>0&&cc<SPM-1&&dc&&sh.hc[cc])cc+=dc;select(r,cc);scrollInto(sel.r,sel.c)};
  if(chSel&&(k=='Delete'||k=='Backspace')){e.preventDefault();delChart(chSel);return}
  if(k=='ArrowDown'&&e.altKey&&!c&&!sft){const F=spFiltersOf(sh).find(F=>sel.r==F.r0&&sel.c>=F.c0&&sel.c<=F.c1);if(F){e.preventDefault();filterPop(sel.c,F);return}if(tables.totDlg()){e.preventDefault();return}}
  if(k=='ArrowUp')return mv(-1,0);if(k=='ArrowDown')return mv(1,0);if(k=='ArrowLeft')return mv(0,-1);if(k=='ArrowRight')return mv(0,1);
  if(k=='Enter'){e.preventDefault();if(e.altKey&&dvAt(sel.r,sel.c))return dvPick();return mv(sft?-1:1,0)}if(k=='Tab'){e.preventDefault();const t=!sft&&!c&&tables.last();if(t)return tables.addRow(t,sptEnd(t)+1);return mv(0,sft?-1:1)}
  /* a table (sptable165.js); Alt+↓ on a heading with a ▾, in a list of allowed values, or on a total of a table */
  if(e.ctrlKey&&!sft&&!e.altKey&&!e.metaKey&&k.toLowerCase()=='t'){e.preventDefault();tables.dlg();return}
  /* 1.6.5 (docs/plan-1.6.5.md Part 25): Excel's keys for what SpreadsheetPro has */
  if(menuKeys){const s=menuKeys;menuKeys='';if(!c&&!e.metaKey&&Date.now()-menuKeysT<4000){const kk=k.toLowerCase();if(s=='o'&&kk=='h'){e.preventDefault();menuKeys='oh';menuKeysT=Date.now();say('Alt+O, H: press R to rename the sheet');return}if(s=='oh'&&kk=='r'){e.preventDefault();renameSheet(book.sheets.indexOf(sh));return}}}
  if(e.altKey&&!c&&!sft&&e.code=='KeyO'&&!offAltGr(e)){e.preventDefault();menuKeys='o';menuKeysT=Date.now();say('Alt+O: press H, then R to rename the sheet');return}
  if((k=='PageDown'||k=='PageUp')&&e.ctrlKey&&!e.altKey&&!sft){e.preventDefault();stepSheet(k=='PageDown'?1:-1);return}
  if(k=='F2'&&(sft||e.altKey)&&!c){e.preventDefault();sft?commentDlg():doSave(true);return}
  if(k=='F3'&&(sft||c)){e.preventDefault();sft?funcDlg():nameDlg();return}
  if(k=='F5'&&!c&&!e.altKey){e.preventDefault();sft?findDlg(false):gotoDlg();return}
  if(k=='F11'&&sft&&!c&&!e.altKey){e.preventDefault();addSheet(book.sheets.indexOf(sh)+1);return}
  if(k=='F12'&&!c&&!sft&&!e.altKey&&!(typeof devToolsShown=='function'&&devToolsShown())){e.preventDefault();doSave(true);return}
  if(e.ctrlKey&&e.altKey&&!sft&&!e.metaKey&&e.code=='KeyV'&&!offAltGr(e)){e.preventDefault();pasteSpecial();return}
  if(e.ctrlKey&&!e.altKey&&!e.metaKey){const f=sft?(k.toLowerCase()=='l'?toggleFilter:k=='#'?()=>setSt('Number format',{nf:'yyyy-mm-dd'}):k=='~'||k=='Dead'&&e.code=='Backquote'?()=>setSt('Number format',{nf:undefined}):0):{Digit9:()=>hideRC('r',true),Digit0:()=>hideRC('c',true)}[e.code];if(f){e.preventDefault();f();return}}
  if(k=='PageDown'||k=='PageUp'){e.preventDefault();if(e.altKey){const n=Math.max(1,Math.floor((VW-HW)/(DW*zoom)));select(sel.r,sel.c+(k=='PageDown'?n:-n),sft)}else{const n=Math.max(1,Math.floor((VH-HH)/(DH*zoom))-1);sc.scrollTop+=(k=='PageDown'?1:-1)*n*DH*zoom;select(sel.r+(k=='PageDown'?n:-n),sel.c,sft)}scrollInto(sel.r,sel.c);return}
  if(k=='Home'){e.preventDefault();if(c){select(0,0,sft);scrollInto(0,0)}else{select(sel.r,0,sft);scrollInto(sel.r,0)}return}
  if(k=='End'&&c){e.preventDefault();const u=spUsed(sh);select(Math.max(0,u.r1),Math.max(0,u.c1),sft);scrollInto(Math.max(0,u.r1),Math.max(0,u.c1));return}
  if(k=='F2'){e.preventDefault();startEdit(null,'edit');return}if(k=='F9'){e.preventDefault();book._dep=null;spRecalc(book,null);vers++;redraw();say('Recalculated');return}
  if(k=='Delete'||k=='Backspace'){e.preventDefault();if(k=='Backspace'){startEdit('','enter');return}clearSel('c');return}
  if(k=='Escape'){if(clip){clip=null;redraw()}if(painter){painter=null;updTb()}return}
  if(e.key==' '&&c&&!sft){e.preventDefault();sel.rs=sel.rs.map(gr=>({...gr,r0:0,r1:SPR-1}));afterSel();return}if(e.key==' '&&sft&&!c){e.preventDefault();sel.rs=sel.rs.map(gr=>({...gr,c0:0,c1:SPM-1}));afterSel();return}
  if(c&&!e.altKey){const kk=k.toLowerCase();const map={a:selAll,c:()=>copySel(false),x:()=>copySel(true),z:undo,y:redo,b:()=>tgl('b'),i:()=>tgl('i'),u:()=>tgl('u'),'5':()=>tgl('s'),s:()=>doSave(),o:openDlg,n:()=>sheetApp(),p:printDlg,f:()=>findDlg(false),h:()=>findDlg(true),d:()=>fillDir('down'),r:()=>fillDir('right'),g:gotoDlg,k:linkDlg,';':()=>stamp('date'),':':()=>stamp('time'),'1':fmtDlg,'`':()=>{showF=!showF;redraw()},home:()=>{}};
   if(kk=='v'||(kk=='v'&&sft))return;/* paste comes as an event */
   if(sft&&(kk=='+'||kk=='=')){e.preventDefault();return insDlg()}if(kk=='-'){e.preventDefault();return delDlg()}
   if(map[kk]){e.preventDefault();map[kk]();return}}
  if(e.altKey&&(k=='='||k=='+')){e.preventDefault();autoSum();return}
  if(k.length==1&&!c&&!e.altKey){e.preventDefault();startEdit(k,'enter');hintUpd()}});
 /* copy and paste through the system clipboard: tab-separated text and an HTML table (WordPro and PresentPro make a table of it) */
 function rowsOf(gr){const out=[];for(let r=gr.r0;r<=Math.min(gr.r1,gr.r0+20000);r++){if(sh.hid[r]||(sh._fh||{})[r])continue;const row=[];for(let c=gr.c0;c<=Math.min(gr.c1,gr.c0+300);c++){row.push(cellAt(r,c))}out.push(row)}return out}
 function rangeHTML(gr){const rows=rowsOf(gr);return`<table style='border-collapse:collapse'>${rows.map(row=>`<tr>${row.map(cl=>{const st=(cl&&cl.st)||{},v=spVal(cl);const css=[`border:1px solid #bfbfbf`,`padding:2px 6px`,st.b?'font-weight:bold':'',st.i?'font-style:italic':'',st.fc?`color:${st.fc}`:'',st.bg?`background:${st.bg}`:'',`text-align:${st.ha||(typeof v=='number'?'right':'left')}`].filter(Boolean).join(';');return`<td style='${css}'>${offEsc(spText(cl))}</td>`}).join('')}</tr>`).join('')}</table>`}
 function copySel(cut){if(sel.rs.length>1)return info('Copy','Copying several separate ranges is not possible. Select one range.');const gr=sel.rs[0];clip={sheet:sh,g:{...gr},cut,cells:rowsOf(gr).map(r=>r.map(c=>c&&{...c,ast:undefined})),text:null};
  const tsv=clip.cells.map(r=>r.map(spText).join('\t')).join('\n');clip.text=tsv;OFFCLIP={kind:'range',rows:clip.cells.map(r=>r.map(spText)),html:rangeHTML(gr),from:'SpreadsheetPro'};
  const h=e=>{e.preventDefault();e.clipboardData.setData('text/plain',tsv);e.clipboardData.setData('text/html',OFFCLIP.html)};document.addEventListener('copy',h,{once:true});const ok=document.execCommand('copy');document.removeEventListener('copy',h);
  if(!ok)try{navigator.clipboard.writeText(tsv)}catch(e){}clipAnim();say(cut?'Cut: choose where to paste':'Copied')}
 let clipT=0;function clipAnim(){clearInterval(clipT);clipT=setInterval(()=>{if(!clip||clip.done||!W.el.isConnected){clearInterval(clipT);return}redraw()},120)}
 document.addEventListener('paste',onPaste);const oc0=W.onclose;W.onclose=()=>{if(oc0&&oc0()===false)return false;document.removeEventListener('paste',onPaste);clearInterval(clipT)};
 function onPaste(e){if(!W.el.isConnected||document.activeElement!==sc||edit)return;e.preventDefault();const t=e.clipboardData.getData('text/plain');const html=e.clipboardData.getData('text/html');pasteText(t,html,'all')}
 function pasteText(t,html,what){if(clip&&!clip.done&&t!=null&&t.replace(/\r/g,'').replace(/\n$/,'')==clip.text)return pasteClip(what);
  let rows=null;if(html&&/<table/i.test(html)){try{const d=ttParse(html,'text/html');const tb=d.querySelector('table');if(tb)rows=[...tb.rows].map(r=>[...r.cells].map(c=>c.innerText!=null?c.textContent.trim():''))}catch(e){}}
  if(!rows){if(t==null)return;rows=spCSVRows(t.replace(/\r?\n$/,''),'\t')}if(!rows.length)return;begin('Paste');rows.forEach((row,i)=>row.forEach((v,j)=>{const r=sel.r+i,c=sel.c+j;if(r>=SPR||c>=SPM)return;const x=spParse(v);const old=cellAt(r,c);const st=old&&old.st?{...old.st}:{};if(x&&x.nf&&!st.nf)st.nf=x.nf;setCell(sh,r,c,x?{...(x.f?{f:x.f}:{v:x.v}),st:clean(st),ln:old&&old.ln}:{v:null,st:old&&old.st})}));
  sel.rs=[{r0:sel.r,c0:sel.c,r1:Math.min(SPR-1,sel.r+rows.length-1),c1:Math.min(SPM-1,sel.c+Math.max(...rows.map(r=>r.length))-1)}];commit()}
 /* a cell that is copied or filled from g together with the formula that fills it: the formula fills it again in its new place */
 const srcCell=(cl,s,g_,what)=>cl&&cl.sp&&cl.f==null&&what!='values'&&cl.sp.s===s&&cl.sp.r>=g_.r0&&cl.sp.r<=g_.r1&&cl.sp.c>=g_.c0&&cl.sp.c<=g_.c1?{v:null,st:cl.st,ln:cl.ln}:cl;
 /* (1.6.5 Part 25) the next sheet that is shown, or the one before; Alt+O H R, Excel's old menu keys */
 let menuKeys='',menuKeysT=0;
 function stepSheet(d){let i=book.sheets.indexOf(sh)+d;while(book.sheets[i]&&book.sheets[i].hidden)i+=d;if(book.sheets[i]){showSheet(i);sc.focus({preventScroll:true})}}
 function pasteSpecial(){const own=!!clip&&!clip.done;dialog('Paste special',`<label for='sppk'>Paste</label> <select id='sppk' class='pk'><option value='all'>Everything</option><option value='values'>Values only</option><option value='formulas'>Formulas only</option><option value='formats'>Formats only</option></select><br><label><input type='checkbox' class='tr'${own?'':' disabled'}> Turn rows into columns (transpose)</label>`,
  [['Cancel'],['OK',d=>{const w=d.querySelector('.pk').value,t=d.querySelector('.tr').checked;setTimeout(()=>pasteMenu(w,t),0)},1]])}
 function pasteClip(what,transpose){if(!clip)return;const src=clip,h=src.cells.length,w=src.cells[0].length;begin(what=='values'?'Paste values':what=='formats'?'Paste formats':'Paste');
  const tg=sel.rs[0];const reps=!transpose&&tg.r1-tg.r0+1>=h&&tg.c1-tg.c0+1>=w&&((tg.r1-tg.r0+1)%h==0)&&((tg.c1-tg.c0+1)%w==0)?[(tg.r1-tg.r0+1)/h,(tg.c1-tg.c0+1)/w]:[1,1];
  if(src.cut){for(let i=0;i<h;i++)for(let j=0;j<w;j++)setCell(src.sheet,src.g.r0+i,src.g.c0+j,null);tables.moved(src.sheet,src.g,tg.r0-src.g.r0,tg.c0-src.g.c0,transpose)}
  for(let a=0;a<reps[0];a++)for(let b=0;b<reps[1];b++)for(let i=0;i<h;i++)for(let j=0;j<w;j++){const cl=srcCell(src.cells[i][j],src.sheet,src.g,what);const r=tg.r0+a*h+(transpose?j:i),c=tg.c0+b*w+(transpose?i:j);if(r>=SPR||c>=SPM)continue;const old=cellAt(r,c);
   const dr=r-(src.g.r0+i),dc=c-(src.g.c0+j);let cell;
   if(what=='formats')cell={...(old||{v:null}),ast:undefined,st:cl&&cl.st};
   else if(what=='values')cell={v:cl?spVal(cl):null,st:old&&old.st,ln:old&&old.ln};if(what=='values'&&SPE.isE(cell.v))cell.v=cell.v.e;
   if(!cell){cell=!cl?{v:null}:src.cut&&(cl.kp||cl.ar||cl.of)?{...cl,ast:undefined}:cl.f!=null?{f:src.cut?cl.f:SPE.copyFormula(cl.f,dr,dc)}:{v:cl.v};if(what=='formulas'){cell.st=old&&old.st;cell.ln=old&&old.ln}else{cell.st=cl&&cl.st;cell.ln=cl&&cl.ln}}
   setCell(sh,r,c,cell)}
  if(src.cut){/* formulas elsewhere that pointed to the cut cells now point to where they went */const dr=tg.r0-src.g.r0,dc=tg.c0-src.g.c0;for(const s of book.sheets)for(const[k,cl]of[...s.cells])if(cl.f!=null){const nf=SPE.shiftFormula(cl.f,(r,c,ar,ac,shn)=>{const ts=shn?book.sheets.find(x=>x.name.toUpperCase()==shn.toUpperCase()):s;return ts===src.sheet&&r>=src.g.r0&&r<=src.g.r1&&c>=src.g.c0&&c<=src.g.c1?[r+dr,c+dc]:[r,c]});if(nf!=cl.f){const[r,c]=spRC(k);setCell(s,r,c,{...cl,f:nf,ast:undefined})}}clip.done=true;clip=null}
  sel.rs=[{r0:tg.r0,c0:tg.c0,r1:Math.min(SPR-1,tg.r0+(transpose?w:h)*reps[0]-1),c1:Math.min(SPM-1,tg.c0+(transpose?h:w)*reps[1]-1)}];commit()}
 async function pasteMenu(what,transpose){if(clip&&!clip.done)return pasteClip(what,transpose);try{const t=await navigator.clipboard.readText();pasteText(t,null,what)}catch(e){info('Paste','Use Ctrl+V to paste from another app.')}}
 /* ================= the mouse ================= */
 let drag=null,fillDrag=null,rz=null;
 const pos=e=>{const r=sc.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
 function edgeAt(x,y){/* a column or row border in the headings, for resizing */if(y<HH&&x>HW){for(let d=-4;d<=4;d++){const c=colAtX(x+d);if(Math.abs(Xc(c+1)-x)<=4)return{col:c};if(Math.abs(Xc(c)-x)<=4&&c>0)return{col:c-1}}}if(x<HW&&y>HH){const r=rowAtY(y);if(Math.abs(Yr(r+1)-y)<=3)return{row:r};if(Math.abs(Yr(r)-y)<=3&&r>0)return{row:r-1}}return null}
 function overFill(x,y){const gr=sel.rs.at(-1);const fx_=Xc(gr.c1+1),fy=Yr(gr.r1+1);return Math.abs(x-fx_)<=4&&Math.abs(y-fy)<=4}
 sc.addEventListener('mousemove',e=>{const[x,y]=pos(e);if(drag||fillDrag||rz)return;const ed_=edgeAt(x,y);sc.style.cursor=ed_?(ed_.col!=null?'col-resize':'row-resize'):overFill(x,y)?'crosshair':x>HW&&y>HH?(linkHit(x,y)?'pointer':'cell'):'default';
  /* comments show when the mouse rests on the cell */clearTimeout(tipT);tip.style.display='none';if(x>HW&&y>HH){const r=rowAtY(y),c=colAtX(x),cl=cellAt(r,c),t=[sh.cm[spK(r,c)],linkTip(linkAt(r,c)),cl&&cl.sp?'':spKeptMsg(cl,book.names)].filter(Boolean).join('\n');if(t)tipT=setTimeout(()=>{tip.textContent=t;tip.style.left=Xc(c+1)+4+'px';tip.style.top=Yr(r)+'px';tip.style.display='block'},350)}});
 let tipT=0;sc.addEventListener('mouseleave',()=>{clearTimeout(tipT);tip.style.display='none'});
 sc.addEventListener('mousedown',e=>{const[x,y]=pos(e);if(x>sc.clientWidth||y>sc.clientHeight)return;X.closeMenu();if(chSel){chSel=null;placeCharts()}
  if(e.button==2){if(x>HW&&y>HH&&!inSel(rowAtY(y),colAtX(x)))select(rowAtY(y),colAtX(x));return}
  const E=edgeAt(x,y);if(E){e.preventDefault();rz={...E,x,y,orig:E.col!=null?(sh.cw[E.col]??DW):(sh.rh[E.row]??DH)};return}
  if(edit&&edit.src=='cell'&&refWanted()&&x>HW&&y>HH){e.preventDefault();const r=rowAtY(y),c=colAtX(x);drag={pt:true,r,c};putRef({r0:r,r1:r,c0:c,c1:c},sh.name);return}
  if(edit&&edit.src=='bar'&&refWanted()&&x>HW&&y>HH){e.preventDefault();const r=rowAtY(y),c=colAtX(x);drag={pt:true,r,c};putRef({r0:r,r1:r,c0:c,c1:c},sh.name);return}
  if(edit&&!commitEdit(0,0))return;
  if(overFill(x,y)){e.preventDefault();fillDrag={from:{...sel.rs.at(-1)},to:null};return}
  /* the AutoFilter buttons and list arrows */
  if(y>HH&&x>HW){const r=rowAtY(y),c=colAtX(x),F=x>=Xc(c+1)-18&&spFiltersOf(sh).find(F=>r==F.r0&&c>=F.c0&&c<=F.c1);if(F){e.preventDefault();filterPop(c,F);return}}
  if(x>HW&&y>HH){const d=dvAt(sel.r,sel.c);if(d&&d.t=='list'){const m=mergeAt(sel.r,sel.c)||{r0:sel.r,r1:sel.r,c1:sel.c};if(x>Xc(m.c1+1)&&x<Xc(m.c1+1)+17&&y>Yr(m.r0)&&y<Yr(m.r1+1)){e.preventDefault();dvPick();return}}}
  e.preventDefault();sc.focus({preventScroll:true});
  if(x<HW&&y<HH){selAll();return}
  if(y<HH){const c=colAtX(x);if(e.shiftKey){sel.rs[sel.rs.length-1]={r0:0,r1:SPR-1,c0:Math.min(sel.ac,c),c1:Math.max(sel.ac,c)}}else{const gg={r0:0,r1:SPR-1,c0:c,c1:c};if(e.ctrlKey)sel.rs.push(gg);else sel.rs=[gg];sel.r=Math.max(0,rowAtY(HH+FY()+1));sel.c=c;sel.ar=0;sel.ac=c}drag={col:c};afterSel();return}
  if(x<HW){const r=rowAtY(y);if(e.shiftKey){sel.rs[sel.rs.length-1]={r0:Math.min(sel.ar,r),r1:Math.max(sel.ar,r),c0:0,c1:SPM-1}}else{const gg={r0:r,r1:r,c0:0,c1:SPM-1};if(e.ctrlKey)sel.rs.push(gg);else sel.rs=[gg];sel.r=r;sel.c=Math.max(0,colAtX(HW+FX()+1));sel.ar=r;sel.ac=0}drag={row:r};afterSel();return}
  tabStart=null;const r=rowAtY(y),c=colAtX(x);if(e.shiftKey)select(r,c,true);else select(r,c,false,e.ctrlKey);drag={cell:true};/* the text of a link opens it when the button is let go in the same place; not while something is being copied or painted */if(e.button==0&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!painter&&!(clip&&!clip.done)&&linkHit(x,y))drag.link=[e.clientX,e.clientY];
  if(painter){applyPainter()}});
 const inSel=(r,c)=>sel.rs.some(gr=>r>=gr.r0&&r<=gr.r1&&c>=gr.c0&&c<=gr.c1);
 let autoT=0;
 document.addEventListener('mousemove',mm);document.addEventListener('mouseup',mu);const oc1=W.onclose;W.onclose=()=>{if(oc1&&oc1()===false)return false;document.removeEventListener('mousemove',mm);document.removeEventListener('mouseup',mu)};
 function mm(e){if(!drag&&!fillDrag&&!rz)return;const[x0,y0]=pos(e);const x=Math.max(HW+1,Math.min(VW-1,x0)),y=Math.max(HH+1,Math.min(VH-1,y0));
  /* scroll while dragging past the edge */clearInterval(autoT);if(x0>VW||y0>VH||x0<HW||y0<HH){autoT=setInterval(()=>{sc.scrollLeft+=x0>VW?20:x0<HW?-20:0;sc.scrollTop+=y0>VH?20:y0<HH?-20:0;mm(e)},60)}
  if(rz){if(rz.col!=null){sh.cw[rz.col]=Math.max(0,Math.round(rz.orig+(x0-rz.x)/zoom))}else{sh.rh[rz.row]=Math.max(0,Math.round(rz.orig+(y0-rz.y)/zoom))}regeom();sizeSpacer();redraw();return}
  const r=rowAtY(y),c=colAtX(x);
  if(fillDrag){const f=fillDrag.from;const dr=r>f.r1?r-f.r1:r<f.r0?r-f.r0:0,dc=c>f.c1?c-f.c1:c<f.c0?c-f.c0:0;if(!dr&&!dc){fillDrag.to=null}else if(Math.abs(dr)>=Math.abs(dc)){fillDrag.to=dr>0?{...f,r1:r}:{...f,r0:r};fillDrag.dir=dr>0?'down':'up'}else{fillDrag.to=dc>0?{...f,c1:c}:{...f,c0:c};fillDrag.dir=dc>0?'right':'left'}redraw();return}
  if(drag.pt){putRef(norm(drag.r,drag.c,r,c),sh.name);return}
  if(drag.col!=null){sel.rs[sel.rs.length-1]={r0:0,r1:SPR-1,c0:Math.min(drag.col,c),c1:Math.max(drag.col,c)};afterSel();return}
  if(drag.row!=null){sel.rs[sel.rs.length-1]={r0:Math.min(drag.row,r),r1:Math.max(drag.row,r),c0:0,c1:SPM-1};afterSel();return}
  sel.rs[sel.rs.length-1]=grow(norm(sel.ar,sel.ac,r,c));afterSel()}
 function mu(e){clearInterval(autoT);if(rz){const z=rz;rz=null;const k=z.col!=null?'cw':'rh',i=z.col!=null?z.col:z.row,nv=sh[k][i];sh[k][i]=z.orig;begin('Resize');snap(sh);
   /* every selected column (or row) gets the same size */const tgt=sel.rs.some(gr=>z.col!=null?gr.r0==0&&gr.r1==SPR-1&&i>=gr.c0&&i<=gr.c1:gr.c0==0&&gr.c1==SPM-1&&i>=gr.r0&&i<=gr.r1)?sel.rs.flatMap(gr=>{const a=[];for(let j=z.col!=null?gr.c0:gr.r0;j<=(z.col!=null?gr.c1:gr.r1)&&a.length<1000;j++)a.push(j);return a}):[i];tgt.forEach(j=>{sh[k][j]=nv});commit();return}
  if(fillDrag){const f=fillDrag;fillDrag=null;if(f.to)doFill(f.from,f.to,f.dir);redraw();return}const lk=drag&&drag.link;drag=null;if(lk&&e&&Math.abs(e.clientX-lk[0])<4&&Math.abs(e.clientY-lk[1])<4)linkOpen(sel.r,sel.c)}
 sc.addEventListener('dblclick',e=>{const[x,y]=pos(e);const E=edgeAt(x,y);if(E){autofit(E.col!=null?'c':'r',E.col!=null?E.col:E.row);return}if(overFill(x,y)){autoFillDown();return}if(x>HW&&y>HH){if(sh.cm[spK(sel.r,sel.c)]&&e.altKey)return commentDlg();startEdit(null,'edit')}});
 sc.addEventListener('contextmenu',e=>{e.preventDefault();const[x,y]=pos(e);
  if(y<HH&&x>HW)return X.popMenu([['Cut','Ctrl+X',()=>copySel(true)],['Copy','Ctrl+C',()=>copySel(false)],['Paste','Ctrl+V',()=>pasteMenu('all')],'-',['Insert columns','',()=>insRC('c',1)],['Delete columns','',()=>insRC('c',-1)],['Clear contents','',()=>clearSel('c')],'-',['Column width…','',()=>sizeDlg('c')],['Autofit width','',()=>autofit('c')],['Hide','',()=>hideRC('c',true)],['Unhide','',()=>hideRC('c',false)]],e.clientX,e.clientY);
  if(x<HW&&y>HH)return X.popMenu([['Cut','Ctrl+X',()=>copySel(true)],['Copy','Ctrl+C',()=>copySel(false)],['Paste','Ctrl+V',()=>pasteMenu('all')],'-',['Insert rows','',()=>insRC('r',1)],['Delete rows','',()=>insRC('r',-1)],['Clear contents','',()=>clearSel('c')],'-',['Row height…','',()=>sizeDlg('r')],['Autofit height','',()=>autofit('r')],['Hide','',()=>hideRC('r',true)],['Unhide','',()=>hideRC('r',false)]],e.clientX,e.clientY);
  const k=spK(sel.r,sel.c);X.popMenu([['Cut','Ctrl+X',()=>copySel(true)],['Copy','Ctrl+C',()=>copySel(false)],['Paste','Ctrl+V',()=>pasteMenu('all')],['Paste values','',()=>pasteMenu('values')],['Paste formats','',()=>pasteMenu('formats')],'-',['Insert…','Ctrl+Shift++',insDlg],['Delete…','Ctrl+-',delDlg],['Clear contents','Delete',()=>clearSel('c')],'-',['Sort A to Z','',()=>quickSort(1)],['Sort Z to A','',()=>quickSort(-1)],['Filter by this value','',filterByCell],'-',[sh.cm[k]?'Edit comment…':'Insert comment…','',commentDlg],sh.cm[k]?['Delete comment','',()=>{begin('Comment');snap(sh);delete sh.cm[k];commit()}]:null,'-',...linkMenu(),'-',...(tables.here()?[...tblMenu(),'-']:[]),['Format cells…','Ctrl+1',fmtDlg],['Define name…','',nameDlg],['Insert chart…','',chartDlg]],e.clientX,e.clientY)});
 sc.addEventListener('scroll',()=>{if(sc.scrollTop+sc.clientHeight>sp.offsetHeight-400)sizeSpacer();redraw();if(edit)placeEditor()});
 new ResizeObserver(()=>resize()).observe(gw);
 /* ================= operations ================= */
 function selAll(){sel.rs=[{r0:0,c0:0,r1:SPR-1,c1:SPM-1}];afterSel()}
 function tgl(k){const on=!cur()[k];styleSel(k=='b'?'Bold':k=='i'?'Italic':k=='u'?'Underline':'Strikethrough',st=>({...st,[k]:on?1:undefined}))}
 function setSt(label,o){styleSel(label,st=>({...st,...o}))}
 function clearSel(what){begin(what=='c'?'Clear contents':what=='f'?'Clear formats':'Clear');for(const gr of sel.rs){eachIn(sh,gr,(cl,r,c)=>{if(what=='c'){if(isFilled(sh,spK(r,c),cl))return;if(cl.st)setCell(sh,r,c,{v:null,st:cl.st});else setCell(sh,r,c,null)}else if(what=='f')setCell(sh,r,c,{...cl,ast:undefined,st:undefined});else setCell(sh,r,c,null)});
  if(what!='c'){snap(sh);sh.cf=sh.cf.filter(R=>!(R.r0>=gr.r0&&R.r1<=gr.r1&&R.c0>=gr.c0&&R.c1<=gr.c1));if(what=='a')tables.clear(gr);if(what=='a')for(const k of Object.keys(sh.cm)){const[r,c]=spRC(+k);if(r>=gr.r0&&r<=gr.r1&&c>=gr.c0&&c<=gr.c1)delete sh.cm[k]}}}commit()}
 function stamp(kind){const n=new Date();const v=kind=='date'?SPE.toSerial(n.getFullYear(),n.getMonth()+1,n.getDate()):(n.getHours()*3600+n.getMinutes()*60+n.getSeconds())/86400;begin('Insert '+kind);const old=cellAt(sel.r,sel.c);setCell(sh,sel.r,sel.c,{v,st:clean({...(old&&old.st),nf:kind=='date'?'yyyy-mm-dd':'h:mm AM/PM'}),ln:old&&old.ln});commit()}
 /* in a list with rows filtered out Σ writes SUBTOTAL, whose total follows the filter (as Excel's does) */
 const sumOf=R=>{const F=spFiltersOf(sh).find(F=>Object.keys(F.cr||{}).length&&R.r1>R.r0&&R.r0<=F.r1&&R.r1>F.r0&&R.c0<=F.c1&&R.c1>=F.c0);return(F?'=SUBTOTAL(9,':'=SUM(')+spRangeStr(R)+')'};
 function autoSum(){/* Σ: a SUM below (or right of) the selection, or of the numbers above the active cell; under a table its row of totals */if(tables.sum())return;const gr=sel.rs[0];begin('AutoSum');
  if(gr.r0==gr.r1&&gr.c0==gr.c1){let r=sel.r-1;while(r>=0&&typeof spVal(cellAt(r,sel.c))!='number')r--;let r0=r;while(r0>0&&typeof spVal(cellAt(r0-1,sel.c))=='number')r0--;if(r<0){let c=sel.c-1;while(c>=0&&typeof spVal(cellAt(sel.r,c))!='number')c--;let c0=c;while(c0>0&&typeof spVal(cellAt(sel.r,c0-1))=='number')c0--;tx=null;if(c<0)return startEdit('=SUM()','edit');return startEdit(`=SUM(${spRangeStr({r0:sel.r,r1:sel.r,c0,c1:c})})`,'edit')}tx=null;return startEdit(sumOf({r0,r1:r,c0:sel.c,c1:sel.c}),'edit')}
  const rowsMode=gr.r1>gr.r0||gr.c0==gr.c1;if(rowsMode){for(let c=gr.c0;c<=gr.c1;c++)setCell(sh,gr.r1+1,c,{f:sumOf({r0:gr.r0,r1:gr.r1,c0:c,c1:c}),st:(cellAt(gr.r1,c)||{}).st})}else{for(let r=gr.r0;r<=gr.r1;r++)setCell(sh,r,gr.c1+1,{f:`=SUM(${spRangeStr({r0:r,r1:r,c0:gr.c0,c1:gr.c1})})`,st:(cellAt(r,gr.c1)||{}).st})}commit()}
 /* format painter: one click copies the active cell's format to the next selection */
 function applyPainter(){const p=painter;painter=null;updTb();setTimeout(()=>{styleSel('Format painter',()=>p?{...p}:{})},0)}
 /* ---- fill: continue a series, or copy ---- */
 function seriesOf(vals,n,back){/* vals: the source values in order; n new values after (or before, back) them */
  const nums=vals.every(v=>typeof v=='number');if(nums&&vals.length>=2){const k=vals.length,xs=vals.map((_,i)=>i),mx=(k-1)/2,my=vals.reduce((a,b)=>a+b,0)/k;let sxy=0,sxx=0;xs.forEach((x,i)=>{sxy+=(x-mx)*(vals[i]-my);sxx+=(x-mx)**2});const sl=sxy/sxx,b0=my-sl*mx;
   return Array.from({length:n},(_,i)=>{const x=back?-1-i:k+i;return+(b0+sl*x).toPrecision(14)})}
  const strs=vals.every(v=>typeof v=='string');if(strs){for(const L of SP_SERIES){const idx=vals.map(v=>{const u=v.toLowerCase();let i=L.findIndex(x=>x.toLowerCase()==u);if(i>=0)return[i,'f'];i=L.findIndex(x=>x.slice(0,3).toLowerCase()==u);return i>=0?[i,'s']:null});
    if(idx.every(Boolean)){const step=idx.length>1?((idx[1][0]-idx[0][0])+L.length)%L.length||1:1;const last=back?idx[0][0]:idx.at(-1)[0];const sh_=idx[0][1],cas=vals[0];return Array.from({length:n},(_,i)=>{let t=L[(((last+(back?-1:1)*step*(i+1))%L.length)+L.length)%L.length];if(sh_=='s')t=t.slice(0,3);return cas==cas.toUpperCase()?t.toUpperCase():cas==cas.toLowerCase()?t.toLowerCase():t})}}
   const m=vals.map(v=>/^(.*?)(\d+)(\D*)$/.exec(v));if(m.every(x=>x&&x[1]==m[0][1]&&x[3]==m[0][3])){const ns=m.map(x=>+x[2]);const step=ns.length>1?ns[1]-ns[0]:1;const last=back?ns[0]:ns.at(-1);const pad=m[0][2].length;return Array.from({length:n},(_,i)=>{const v=last+(back?-1:1)*step*(i+1);return m[0][1]+(v<0?'-':'')+String(Math.abs(v)).padStart(m[0][2][0]=='0'?pad:1,'0')+m[0][3]})}}
  return null}
 function doFill(from,to,dir){begin('Fill');const vert=dir=='down'||dir=='up',back=dir=='up'||dir=='left';const len=vert?from.r1-from.r0+1:from.c1-from.c0+1,n=vert?to.r1-to.r0+1-len:to.c1-to.c0+1-len;if(n<=0){tx=null;return}
  const lanes=vert?[from.c0,from.c1]:[from.r0,from.r1];
  for(let L=lanes[0];L<=lanes[1];L++){const src=[];for(let i=0;i<len;i++){const r=vert?from.r0+i:L,c=vert?L:from.c0+i;src.push([r,c,srcCell(cellAt(r,c),sh,from)])}
   const plain=src.filter(x=>x[2]&&x[2].f==null&&x[2].v!=null).map(x=>x[2].v);const allPlain=plain.length==len;
   let ser=null;if(allPlain){const v=plain;const date=v.length==1&&typeof v[0]=='number'&&src[0][2].st&&/[yd]/.test(src[0][2].st.nf||'');ser=date?Array.from({length:n},(_,i)=>v[0]+(back?-1:1)*(i+1)):v.length==1&&typeof v[0]=='number'?null:seriesOf(v,n,back)}
   for(let i=0;i<n;i++){const s_=src[back?(len-1-(i%len)):(i%len)],cl=s_[2];const r=vert?(back?from.r0-1-i:from.r1+1+i):L,c=vert?L:(back?from.c0-1-i:from.c1+1+i);if(r<0||c<0||r>=SPR||c>=SPM)continue;
    let cell;if(ser)cell={v:ser[i],st:cl&&cl.st};else if(!cl)cell=null;else if(cl.f!=null)cell={f:SPE.copyFormula(cl.f,r-s_[0],c-s_[1]),st:cl.st};else cell={v:cl.v,st:cl.st};if(cell&&cl&&cl.ln)cell.ln=cl.ln;setCell(sh,r,c,cell)}}
  sel.rs=[{...to}];commit()}
 function fillDir(d){const gr=sel.rs[0];if(d=='down'){if(gr.r0==gr.r1){if(gr.r0==0)return;doFill({...gr,r0:gr.r0-1,r1:gr.r0-1},{...gr,r0:gr.r0-1},'down')}else{begin('Fill down');for(let r=gr.r0+1;r<=gr.r1;r++)for(let c=gr.c0;c<=gr.c1;c++){const cl=srcCell(cellAt(gr.r0,c),sh,{...gr,r1:gr.r0});setCell(sh,r,c,!cl?null:cl.f!=null?{f:SPE.copyFormula(cl.f,r-gr.r0,0),st:cl.st,ln:cl.ln}:{v:cl.v,st:cl.st,ln:cl.ln})}commit()}}
  else{if(gr.c0==gr.c1){if(gr.c0==0)return;doFill({...gr,c0:gr.c0-1,c1:gr.c0-1},{...gr,c0:gr.c0-1},'right')}else{begin('Fill right');for(let c=gr.c0+1;c<=gr.c1;c++)for(let r=gr.r0;r<=gr.r1;r++){const cl=srcCell(cellAt(r,gr.c0),sh,{...gr,c1:gr.c0});setCell(sh,r,c,!cl?null:cl.f!=null?{f:SPE.copyFormula(cl.f,0,c-gr.c0),st:cl.st,ln:cl.ln}:{v:cl.v,st:cl.st,ln:cl.ln})}commit()}}}
 function autoFillDown(){/* double-clicking the fill handle: down as far as the column to the left has data */const gr=sel.rs.at(-1);const nc=gr.c0>0?gr.c0-1:gr.c1+1;let r=gr.r1;while(r+1<SPR&&cellAt(r+1,nc)&&spText(cellAt(r+1,nc))!=='')r++;if(r>gr.r1)doFill(gr,{...gr,r1:r},'down')}
 /* ---- rows, columns and cells: insert and delete, with formulas adjusted ---- */
 function shiftAll(s,axis,at,n,lo,hi){/* n>0: n new rows (or columns) at `at`; n<0: -n removed from `at`. lo..hi: the columns (rows) affected */
  const inBand=(r,c)=>axis=='r'?c>=lo&&c<=hi:r>=lo&&r<=hi;const MX=axis=='r'?SPR:SPM;
  const mv=(r,c)=>{const p=axis=='r'?r:c;if(!inBand(r,c))return[r,c];if(n>0){if(p>=at){const q=p+n;if(q>=MX)return null;return axis=='r'?[q,c]:[r,q]}return[r,c]}if(p>=at&&p<at-n)return null;if(p>=at-n)return axis=='r'?[p+n,c]:[r,p+n];return[r,c]};
  const nc=new Map();for(const[k,cl]of s.cells){const[r,c]=spRC(k);const p=mv(r,c);if(p)nc.set(spK(p[0],p[1]),cl)}s.cells=nc;
  const whole=lo==0&&hi==(axis=='r'?SPM-1:SPR-1);
  if(whole){const map=axis=='r'?['rh','hid']:['cw','hc'];for(const m of map){const o={};for(const[k,v]of Object.entries(s[m])){const p=+k;if(n>0)o[p>=at?p+n:p]=v;else if(p<at)o[p]=v;else if(p>=at-n)o[p+n]=v}s[m]=o}}
  /* a range as one thing: larger when something is put inside it, shorter when it loses rows, gone when it loses all of them. One only
     partly in the columns (rows) that move stays, as does a whole column when rows change */
  const mvRange=R=>{const[x,y]=axis=='r'?['r0','r1']:['c0','c1'];let p=R[x],q=R[y];if(!inBand(R.r0,R.c0)||!inBand(R.r1,R.c1)||p==0&&q==MX-1)return{...R};
   if(n>0){if(p>=at)p+=n;if(q>=at)q=Math.min(MX-1,q+n);if(p>=MX)return null}else{p=p>=at-n?p+n:p>=at?at:p;q=q>=at-n?q+n:q>=at?at-1:q;if(q<p)return null}return{...R,[x]:p,[y]:q}};
  s.merges=s.merges.map(mvRange).filter(Boolean);s.cf=s.cf.map(mvRange).filter(Boolean);s.dv=s.dv.map(mvRange).filter(Boolean);if(s.filter){const F=mvRange(s.filter);/* what is chosen in a column stays with its column */if(F&&axis=='c'){const cr={};for(const[k,v]of Object.entries(F.cr||{})){const p=mv(F.r0,+k);if(p)cr[p[1]]=v}F.cr=cr}s.filter=F}const grown=tables.shifted(s,axis,at,n,lo,hi,mv,mvRange);
  const cm={};for(const[k,t]of Object.entries(s.cm)){const[r,c]=spRC(+k);const p=mv(r,c);if(p)cm[spK(p[0],p[1])]=t}s.cm=cm;
  for(const ch of s.charts){const R=spParseRange(ch.rg);if(R){const nR=mvRange(R);if(nR)ch.rg=spRangeStr(nR)}}
  for(const t of book.sheets)for(const ch of t.charts)if(ch.xf&&ch.xf.some(f=>spRefParts(f).some(p=>p.g&&p.s.toUpperCase()==s.name.toUpperCase()))){if(t!==s)snap(t);spChartMap(ch,p=>{if(p.s.toUpperCase()!=s.name.toUpperCase())return p;const g=mvRange(p.g);return g&&{s:p.s,g}})}
  /* formulas everywhere that point into the sheet */
  const fixF=(f,home)=>SPE.shiftFormula(f,(r,c,ar,ac,shn)=>{const ts=shn?book.sheets.find(x=>x.name.toUpperCase()==shn.toUpperCase()):home;if(ts!==s)return[r,c];return mv(r,c)},{rg:(g,shn)=>(shn?book.sheets.find(x=>x.name.toUpperCase()==shn.toUpperCase()):home)===s?mvRange(g):g});
  for(const t of book.sheets){if(t!==s)snap(t);for(const[k,cl]of t.cells)if(cl.f!=null){const nf=fixF(cl.f,t);if(nf!=cl.f)t.cells.set(k,{...cl,f:nf,ast:undefined})}lnPlaces(t,l=>fixF(l,t))}
  for(const t of book.sheets)for(const d of t.dv)if(d.t=='list'&&String(d.list)[0]=='=')d.list=fixF(d.list,t);
  for(const v of Object.values(book.names)){const home=book.sheets.find(x=>x.name==v.sheet)||book.sheets[0];v.ref=fixF('='+v.ref,home).slice(1);v.ast=undefined}
  s.fk=null;return grown}
 /* a link to a place in this workbook goes on leading there: fn on its place. The same link on several cells stays the same one */
 function lnPlaces(t,fn){const done=new Map();for(const[k,cl]of t.cells){const n=cl.ln;if(!n||n.u||!n.l)continue;let m=done.get(n);if(!m){const l=fn(n.l);done.set(n,m=l==n.l?n:{...n,l})}if(m!==n)t.cells.set(k,{...cl,ln:m})}}
 function insRC(axis,dir){const b=selBounds();const at=axis=='r'?b.r0:b.c0,cnt=axis=='r'?b.r1-b.r0+1:b.c1-b.c0+1;if(cnt>5000)return info('Too many','Select fewer than 5,000 rows or columns.');const z=axis=='r'?SPM-1:SPR-1;if(!tables.band(axis,at,dir>0?cnt:-cnt,0,z))return;begin(dir>0?'Insert':'Delete');snapBook();snap(sh);tables.after(sh,shiftAll(sh,axis,at,dir>0?cnt:-cnt,0,z));commit()}
 function insCells(down,dir){const b=selBounds(),ax=down?'r':'c',at=down?b.r0:b.c0,n=dir*(down?b.r1-b.r0+1:b.c1-b.c0+1),w=down?tables.band(ax,at,n,b.c0,b.c1,b):tables.band(ax,at,n,b.r0,b.r1,b);if(!w)return;begin(dir>0?'Insert cells':'Delete cells');snapBook();snap(sh);tables.after(sh,shiftAll(sh,ax,at,n,...w));commit()}
 function insDlg(){const b=selBounds();if(b.r0==0&&b.r1==SPR-1)return insRC('c',1);if(b.c0==0&&b.c1==SPM-1)return insRC('r',1);dialog('Insert',`<label><input type='radio' name='i' value='r' checked> Shift cells right</label><br><label><input type='radio' name='i' value='d'> Shift cells down</label><br><label><input type='radio' name='i' value='R'> Entire row</label><br><label><input type='radio' name='i' value='C'> Entire column</label>`,[['Cancel'],['OK',d=>{const v=d.querySelector('input:checked').value;if(v=='R')insRC('r',1);else if(v=='C')insRC('c',1);else insCells(v=='d',1)},1]])}
 function delDlg(){const b=selBounds();if(b.r0==0&&b.r1==SPR-1)return insRC('c',-1);if(b.c0==0&&b.c1==SPM-1)return insRC('r',-1);dialog('Delete',`<label><input type='radio' name='i' value='l' checked> Shift cells left</label><br><label><input type='radio' name='i' value='u'> Shift cells up</label><br><label><input type='radio' name='i' value='R'> Entire row</label><br><label><input type='radio' name='i' value='C'> Entire column</label>`,[['Cancel'],['OK',d=>{const v=d.querySelector('input:checked').value;if(v=='R')insRC('r',-1);else if(v=='C')insRC('c',-1);else insCells(v=='u',-1)},1]])}
 function hideRC(axis,hide){const b=selBounds();begin(hide?'Hide':'Unhide');snap(sh);const m=axis=='r'?sh.hid:sh.hc;const a=axis=='r'?b.r0:b.c0,z=Math.min(axis=='r'?b.r1:b.c1,a+(hide?100000:100000));if(hide)for(let i=a;i<=z;i++)m[i]=1;else for(const k of Object.keys(m))if(+k>=a-1&&+k<=z+1)delete m[k];commit()}
 function autofit(axis,one){const b=selBounds();const list=one!=null?[one]:[];if(one==null){const a=axis=='c'?b.c0:b.r0,z=axis=='c'?b.c1:b.r1;for(let i=a;i<=Math.min(z,a+300);i++)list.push(i)}begin('Autofit');snap(sh);
  for(const i of list){if(axis=='c'){let w=0;for(const[k,cl]of sh.cells)if(k%SPM==i){const t=showF&&cl.f!=null?cl.f:spText(cl);if(t){mctx.font=fontOf(cl.st);w=Math.max(w,mctx.measureText(t).width/zoom)}}sh.cw[i]=w?Math.min(600,Math.ceil(w+10)):DW}
   else{let h=0;for(let c=0;c<SPM;c++){const cl=cellAt(i,c);if(!cl)continue;const sz=((cl.st&&cl.st.sz)||11)*4/3*1.25;let lines=1;if(cl.st&&cl.st.wrap){const w=(sh.cw[c]??DW)-6;mctx.font=fontOf({...cl.st});lines=Math.ceil(mctx.measureText(spText(cl)).width/zoom/Math.max(10,w)+.01)}h=Math.max(h,sz*lines+4)}if(h&&Math.round(h)!=DH)sh.rh[i]=Math.round(Math.max(h,14));else delete sh.rh[i]}}commit()}
 function sizeDlg(axis){const b=selBounds();const cur_=axis=='c'?(sh.cw[b.c0]??DW):(sh.rh[b.r0]??DH);dialog(axis=='c'?'Column width':'Row height',`<label>${axis=='c'?'Width':'Height'} in pixels <input class='v' type='number' min='0' max='1000' value='${cur_}' style='width:80px'></label>`,[['Cancel'],['OK',d=>{const v=Math.max(0,Math.min(1000,+d.querySelector('.v').value||0));begin('Size');snap(sh);const a=axis=='c'?b.c0:b.r0,z=Math.min(axis=='c'?b.c1:b.r1,a+5000);for(let i=a;i<=z;i++)(axis=='c'?sh.cw:sh.rh)[i]=v;commit()},1]])}
 /* ---- merging ---- */
 function mergeSel(center){const gr=sel.rs[0];if((gr.r0!=gr.r1||gr.c0!=gr.c1)&&(sh.tables||[]).some(t=>sptHits(t,gr)))return info('Merge cells','Cells of a table cannot be merged. Data › Table to plain cells makes plain cells of it.');const ex=sh.merges.filter(m=>m.r1>=gr.r0&&m.r0<=gr.r1&&m.c1>=gr.c0&&m.c0<=gr.c1);begin('Merge');snap(sh);
  if(ex.length&&ex.some(m=>m.r0==gr.r0&&m.c0==gr.c0&&m.r1==gr.r1&&m.c1==gr.c1)){sh.merges=sh.merges.filter(m=>!ex.includes(m));commit();return}
  if(gr.r0==gr.r1&&gr.c0==gr.c1){tx=null;return}let lost=0;eachIn(sh,gr,(cl,r,c)=>{if((r!=gr.r0||c!=gr.c0)&&spText(cl)!=='')lost++});
  const go=()=>{sh.merges=sh.merges.filter(m=>!ex.includes(m));sh.merges.push({...gr});eachIn(sh,gr,(cl,r,c)=>{if(r!=gr.r0||c!=gr.c0)sh.cells.delete(spK(r,c))});if(center){const cl=cellAt(gr.r0,gr.c0)||{v:null};sh.cells.set(spK(gr.r0,gr.c0),{...cl,ast:undefined,st:{...(cl.st||{}),ha:'center',va:'middle'}})}sel.r=gr.r0;sel.c=gr.c0;commit()};
  if(lost){const t=tx;tx=null;X.confirm('Merge cells','Merging keeps only the upper-left value. The other values are discarded.','Merge').then(y=>{if(y){tx=t;go()}})}else go()}
 /* ---- tables (sptable165.js) ---- */
 const tables=spTables(X,{get book(){return book},get sheet(){return sh},get sel(){return sel},get tx(){return tx},begin,snap,snapBook,setCell,commit,drop:()=>{tx=null},shiftAll,select,scrollInto,region:()=>region(),looksHeader:R=>looksHeader(R),say:m=>say(m),pick:g_=>{sel.rs=[g_];sel.r=sel.ar=g_.r0;sel.c=sel.ac=g_.c0;afterSel()}});
 /* ---- sorting and filtering ---- */
 function region(){/* the block of filled cells around the active cell (Excel's "current region") */const gr=sel.rs[0];if(gr.r0!=gr.r1||gr.c0!=gr.c1)return{...gr,r1:Math.min(gr.r1,Math.max(gr.r0,spUsed(sh).r1)),c1:Math.min(gr.c1,Math.max(gr.c0,spUsed(sh).c1))};
  /* in a table: its rows, without the totals */const T=spTblAt(sh,sel.r,sel.c);if(T)return{r0:T.r0,r1:sptEnd(T),c0:T.c0,c1:T.c1,tb:1};
  let R={r0:sel.r,r1:sel.r,c0:sel.c,c1:sel.c};const has=(r,c)=>r>=0&&c>=0&&cellAt(r,c)&&spText(cellAt(r,c))!=='';let grew=true;while(grew){grew=false;
   for(const[dr,dc,k]of[[-1,0,'r0'],[1,0,'r1'],[0,-1,'c0'],[0,1,'c1']]){const line=k[0]=='r'?R[k]+dr:R[k]+dc;let any=false;if(k[0]=='r'){for(let c=R.c0-1;c<=R.c1+1;c++)if(has(line,c)){any=true;break}}else{for(let r=R.r0-1;r<=R.r1+1;r++)if(has(r,line)){any=true;break}}if(any&&line>=0){R[k]=line;grew=true}}}return R}
 const looksHeader=R=>{if(R.tb)return true;if(R.r1==R.r0)return false;let txt=0,num=0;for(let c=R.c0;c<=R.c1;c++){const a=spVal(cellAt(R.r0,c)),b=spVal(cellAt(R.r0+1,c));if(typeof a=='string')txt++;if(typeof b=='number')num++}return txt==R.c1-R.c0+1||(txt>0&&num>0)||(cellAt(R.r0,R.c0)||{}).st&&(cellAt(R.r0,R.c0).st.b)};
 /* the columns of R's rows from r0 that one formula fills: they stay where they are when the rest is sorted, and follow what they read. null: a
    column holds other things as well, or there is nothing else */
 function resultCols(R,r0){const o=new Set();if(!book._sp||!book._sp.size)return o;for(let c=R.c0;c<=R.c1;c++){let a=0,b=0;for(let r=r0;r<=R.r1;r++){const cl=cellAt(r,c);if(cl&&(isFilled(sh,spK(r,c),cl)||SPE.areaOf(cl)))a++;else if(holds(cl))b++}if(a&&b)return null;if(a)o.add(c)}return o.size>R.c1-R.c0?null:o}
 function sortRange(R,keys,hdr){const r0=R.r0+(hdr?1:0),stay=resultCols(R,r0);if(!stay){info('Sort','Cells in '+spRangeStr(R)+' are filled by a formula, which puts them in its own order. Sort the list it reads, or use the function SORT.');return false}begin('Sort');snap(sh);const rows=[];for(let r=r0;r<=R.r1;r++){const row=[];for(let c=R.c0;c<=R.c1;c++)row.push(cellAt(r,c));rows.push({r,row})}
  rows.sort((a,b)=>{for(const[c,dir]of keys){const x=spVal(a.row[c-R.c0]),y=spVal(b.row[c-R.c0]);const ex=x==null||x==='',ey=y==null||y==='';if(ex&&ey)continue;if(ex)return 1;if(ey)return-1;const d=SPE.cmpVals(x,y);if(d)return d*dir}return a.r-b.r});
  rows.forEach((o,i)=>{const r=r0+i;o.row.forEach((cl,j)=>{const c=R.c0+j;if(stay.has(c))return;sh.cells.delete(spK(r,c));if(cl)sh.cells.set(spK(r,c),cl.f!=null?{...cl,f:SPE.copyFormula(cl.f,r-o.r,0),ast:undefined}:cl)})});sh.fk=null;commit()}
 function quickSort(dir){const R=region();if(R.r1<=R.r0&&!spText(cellAt(R.r0,R.c0)))return;sortRange(R,[[Math.max(R.c0,Math.min(R.c1,sel.c)),dir]],looksHeader(R))!==false&&say('Sorted '+spRangeStr(R))}
 function sortDlg(){const R=region();const hdr=looksHeader(R);const cols=[];for(let c=R.c0;c<=R.c1;c++)cols.push([c,hdr?spText(cellAt(R.r0,c))||'Column '+SPE.colName(c):'Column '+SPE.colName(c)]);const opt=cols.map(([c,n])=>`<option value='${c}'>${offEsc(n)}</option>`).join('');
  const row=(i,on)=>`<div style='margin:4px 0'>${i?'Then by':'Sort by'} <select class='k${i}'>${i?"<option value=''>(none)</option>":''}${opt}</select> <select class='d${i}'><option value='1'>A to Z, smallest first</option><option value='-1'>Z to A, largest first</option></select></div>`;
  dialog('Sort '+spRangeStr(R),row(0)+row(1)+row(2)+`<label><input type='checkbox' class='hd' ${hdr?'checked':''}> My data has headings</label>`,[['Cancel'],['Sort',d=>{const keys=[];for(let i=0;i<3;i++){const v=d.querySelector('.k'+i).value;if(v!=='')keys.push([+v,+d.querySelector('.d'+i).value])}sortRange(R,keys,d.querySelector('.hd').checked)},1]],d=>{d.querySelector('.k0').value=Math.max(R.c0,Math.min(R.c1,sel.c))})}
 function toggleFilter(){const T=tables.here();if(T)return tables.buttons(T);if(!sh.filter){const R=region(),t=(sh.tables||[]).find(t=>sptHits(t,R));if(t)return info('AutoFilter',`These cells touch the table <b>${offEsc(t.name)}</b>, which has its own ▾ buttons. Select the cells to filter first.`)}begin('AutoFilter');snap(sh);if(sh.filter){sh.filter=null;sh._fh={};regeom()}else{const R=region();sh.filter={...R,cr:{}}}commit()}
 function applyFilter(redo){sh._fh=sh._fh||spFilterHides(sh);regeom();if(redo!==false){sizeSpacer();redraw()}}
 function filterPop(c,F=sh.filter){const vals=new Set();for(let r=F.r0+1,z=spFilterEnd(sh,F);r<=z;r++)vals.add(spText(cellAt(r,c)));const list=[...vals].sort((a,b)=>SPE.cmpVals(isNaN(+a)||a===''?a:+a,isNaN(+b)||b===''?b:+b));const on=F.cr&&F.cr[c];
  dialog('Filter: '+(spText(cellAt(F.r0,c))||SPE.colName(c)),`<p><button class='sa'>Sort A to Z</button> <button class='sz'>Sort Z to A</button></p><input class='fs' placeholder='Search' style='width:100%'><div class='sp-fl'>${list.map((v,i)=>`<label><input type='checkbox' data-i='${i}' ${!on||on.includes(v)?'checked':''}> ${v===''?'(Blanks)':offEsc(v)}</label>`).join('')}</div><p><button class='all'>Select all</button> <button class='none'>Clear</button></p>`,
   [['Cancel'],['Clear filter',()=>{begin('Filter');snap(sh);delete F.cr[c];commit()}],['OK',d=>{const keep=[...d.querySelectorAll('.sp-fl input')].filter(i=>i.checked&&i.parentElement.style.display!='none').map(i=>list[+i.dataset.i]);begin('Filter');snap(sh);if(keep.length==list.length)delete F.cr[c];else F.cr[c]=keep;commit()},1]],d=>{
    d.querySelector('.sa').onclick=()=>{d.close();sortRange({...F,r1:spFilterEnd(sh,F)},[[c,1]],true)};d.querySelector('.sz').onclick=()=>{d.close();sortRange({...F,r1:spFilterEnd(sh,F)},[[c,-1]],true)};
    d.querySelector('.all').onclick=()=>d.querySelectorAll('.sp-fl input').forEach(i=>i.checked=true);d.querySelector('.none').onclick=()=>d.querySelectorAll('.sp-fl input').forEach(i=>i.checked=false);
    d.querySelector('.fs').oninput=e=>{const t=e.target.value.toLowerCase();d.querySelectorAll('.sp-fl label').forEach(l=>{l.style.display=l.textContent.toLowerCase().includes(t)?'':'none'})}})}
 function filterByCell(){const t=spText(cellAt(sel.r,sel.c)),T=tables.here();if(T){if(sel.r==T.r0||sel.r>sptEnd(T))return;begin('Filter');snap(sh);T.flt=1;T.cr[sel.c]=[t];return commit()}if(!sh.filter){const R=region();begin('AutoFilter');snap(sh);sh.filter={...R,cr:{}};commit()}const F=sh.filter;if(sel.c<F.c0||sel.c>F.c1)return;begin('Filter');snap(sh);F.cr[sel.c]=[t];commit()}
 function removeDups(){const R=region();const hdr=looksHeader(R);const f=resultCols(R,R.r0);if(!f||f.size)return info('Remove duplicates','Cells in '+spRangeStr(R)+' are filled by a formula. Use the function UNIQUE, or copy them and paste the values only.');begin('Remove duplicates');snap(sh);const seen=new Set();const keep=[];for(let r=R.r0+(hdr?1:0);r<=R.r1;r++){const key=[];for(let c=R.c0;c<=R.c1;c++)key.push(spText(cellAt(r,c)).toUpperCase());const k=key.join('\u0001');if(seen.has(k))continue;seen.add(k);keep.push(r)}
  const rows=keep.map(r=>{const a=[];for(let c=R.c0;c<=R.c1;c++)a.push(cellAt(r,c));return[r,a]});const start=R.r0+(hdr?1:0);for(let r=start;r<=R.r1;r++)for(let c=R.c0;c<=R.c1;c++)sh.cells.delete(spK(r,c));rows.forEach(([r0,a],i)=>a.forEach((cl,j)=>{if(cl)sh.cells.set(spK(start+i,R.c0+j),cl.f!=null?{...cl,f:SPE.copyFormula(cl.f,start+i-r0,0),ast:undefined}:cl)}));sh.fk=null;const gone=R.r1-start+1-keep.length;/* a table gets shorter with its rows */const T=R.tb&&spTblAt(sh,R.r0,R.c0);if(T&&!T.tot)T.r1=Math.max(T.r0+1,T.r1-gone);commit();info('Remove duplicates',gone?`${gone} duplicate row${gone>1?'s were':' was'} removed; ${keep.length} remain.`:'No duplicates were found.')}
 function textToCols(){const gr=sel.rs[0];if(gr.c0!=gr.c1)return info('Text to columns','Select one column.');dialog('Text to columns',`Split at: <select class='dl'><option value=','>Comma</option><option value='\t'>Tab</option><option value=';'>Semicolon</option><option value=' '>Space</option><option value='other'>Other:</option></select> <input class='ot' size='2' maxlength='1'>`,[['Cancel'],['OK',d=>{let dl=d.querySelector('.dl').value;if(dl=='other')dl=d.querySelector('.ot').value||',';begin('Text to columns');const R=gr.r1-gr.r0>100000?{...gr,r1:spUsed(sh).r1}:gr;for(let r=R.r0;r<=R.r1;r++){const cl=cellAt(r,gr.c0);if(!cl||cl.f!=null||cl.sp)continue;const parts=String(spText(cl)).split(dl);if(parts.length<2)continue;parts.forEach((p,j)=>{const x=spParse(p.trim());setCell(sh,r,gr.c0+j,x?{...(x.f?{f:x.f}:{v:x.v}),st:x.nf?{nf:x.nf}:undefined}:null)})}commit()},1]])}
 /* ---- find and replace ---- */
 let findState={t:'',r:'',mc:false,whole:false,inF:true};
 function findDlg(rep){dialog(rep?'Find and replace':'Find',`<div style='display:grid;grid-template-columns:auto 1fr;gap:6px;align-items:center'><span>Find</span><input class='ft'>${rep?"<span>Replace with</span><input class='rt'>":''}</div><label><input type='checkbox' class='mc'> Match case</label> <label><input type='checkbox' class='wh'> Whole cell</label> <label><input type='checkbox' class='inf' checked> Look in formulas</label><div class='fres' style='margin-top:6px;color:#555;font-size:12px'></div>`,
  [['Close'],rep?['Replace all',d=>{read(d);replaceAll(d);return false}]:null,rep?['Replace',d=>{read(d);replaceOne(d);return false}]:null,['Find next',d=>{read(d);findNext(d);return false},1]].filter(Boolean),d=>{d.querySelector('.ft').value=findState.t;if(rep)d.querySelector('.rt').value=findState.r;d.querySelector('.mc').checked=findState.mc;d.querySelector('.wh').checked=findState.whole})}
 const read=d=>{findState={t:d.querySelector('.ft').value,r:(d.querySelector('.rt')||{}).value||'',mc:d.querySelector('.mc').checked,whole:d.querySelector('.wh').checked,inF:d.querySelector('.inf').checked}};
 function matchCell(cl){if(!cl||!findState.t)return false;const src=findState.inF&&cl.f!=null?cl.f:spText(cl);const a=findState.mc?src:src.toUpperCase(),b=findState.mc?findState.t:findState.t.toUpperCase();return findState.whole?a==b:a.includes(b)}
 function findNext(d){const order=[];for(const s of[sh,...book.sheets.filter(x=>x!==sh)])for(const k of[...s.cells.keys()].sort((a,b)=>a-b))if(matchCell(s.cells.get(k)))order.push([s,k]);if(!order.length){d.querySelector('.fres').textContent='Nothing was found.';return}
  const here=spK(sel.r,sel.c);const nx=order.find(([s,k])=>s===sh&&k>here)||order.find(([s])=>s!==sh)||order[0];if(nx[0]!==sh)showSheet(book.sheets.indexOf(nx[0]));const[r,c]=spRC(nx[1]);select(r,c);scrollInto(r,c);d.querySelector('.fres').textContent=`${order.length} found.`}
 function repIn(t){if(findState.whole)return findState.r;const re=new RegExp(findState.t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),findState.mc?'g':'gi');return t.replace(re,()=>findState.r)}
 function repCell(s,r,c,cl){if(cl.sp&&cl.f==null)return;const src=findState.inF&&cl.f!=null?cl.f:cl.f!=null?null:spInput(cl);if(src==null)return;const x=spParse(repIn(src));setCell(s,r,c,x?{...(x.f?{f:x.f}:{v:x.v}),st:cl.st,ln:cl.ln}:{v:null,st:cl.st})}
 function replaceOne(d){const cl=cellAt(sel.r,sel.c);if(matchCell(cl)){begin('Replace');repCell(sh,sel.r,sel.c,cl);commit()}findNext(d)}
 function replaceAll(d){let n=0;begin('Replace all');for(const s of book.sheets)for(const[k,cl]of[...s.cells])if(matchCell(cl)){const[r,c]=spRC(k);repCell(s,r,c,cl);n++}commit();d.querySelector('.fres').textContent=n?`${n} replaced.`:'Nothing was found.'}
 function gotoDlg(){X.ask('Go to','Cell, range or name (for example B12, A1:C9, Sheet2!A1)',nameOfSel()).then(t=>{if(t)goTo(t)})}
 function goTo(t){t=SPE.ownBook(t.trim(),book);let s=sh;const m=/^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(t);if(m){const nm=(m[1]||m[2]).replace(/''/g,"'");s=book.sheets.find(x=>x.name.toUpperCase()==nm.toUpperCase());t=m[3];if(!s)return say('There is no sheet called '+nm)}
  const tb=!spParseRange(t)&&tables.find(t);if(tb){s=tb.s;t=spRangeStr(tb.g)}const nm=!tb&&book.names[t.toUpperCase()];if(nm){s=book.sheets.find(x=>x.name==nm.sheet)||sh;t=nm.ref}const R=spParseRange(t);if(!R)return say('Not a cell address: '+t);if(s.hidden)return say('The sheet “'+s.name+'” is hidden. Right-click a tab at the bottom and choose Unhide.');if(s!==sh)showSheet(book.sheets.indexOf(s));sel.rs=[R];sel.r=R.r0;sel.c=R.c0;sel.ar=R.r0;sel.ac=R.c0;afterSel();scrollInto(R.r0,R.c0);sc.focus({preventScroll:true})}
 nb.addEventListener('keydown',e=>{e.stopPropagation();if(e.key=='Enter'){e.preventDefault();const t=nb.value.trim();if(!t)return;if(/^[A-Za-z_][A-Za-z0-9_.]*$/.test(t)&&!SPE.parseA1(t)&&!spParseRange(t)&&!book.names[t.toUpperCase()]&&!tables.find(t)&&!/^[A-Z]{1,3}$/i.test(t)){begin('Define name');snapBook();book.names[t.toUpperCase()]={ref:spRangeStr(sel.rs[0]).replace(/([A-Z]+)(\d+)/g,'$$$1$$$2'),sheet:sh.name};commit();say('Named '+t.toUpperCase());return}goTo(t)}if(e.key=='Escape'){nb.value=nameOfSel();sc.focus()}});
 nb.addEventListener('focus',()=>nb.select());
 /* ================= sheets ================= */
 function renderTabs(){const tl=q('.sp-tl');tl.replaceChildren();book.sheets.forEach((s,i)=>{if(s.hidden)return;const b=document.createElement('button');b.className='sp-tab'+(s===sh?' on':'');b.textContent=s.name;if(s.color)b.style.borderBottom='3px solid '+s.color;b.draggable=true;
  b.onclick=()=>{if(edit&&edit.src&&refWanted()){showSheet(i,true);return}if(edit&&!commitEdit(0,0))return;showSheet(i)};b.ondblclick=()=>renameSheet(i);b.oncontextmenu=e=>{e.preventDefault();X.popMenu([['Insert sheet','',()=>addSheet(i+1)],['Duplicate','',()=>dupSheet(i)],['Rename…','',()=>renameSheet(i)],['Delete','',()=>delSheet(i)],'-',['Move left','',()=>moveSheet(i,-1),false,i==0],['Move right','',()=>moveSheet(i,1),false,i==book.sheets.length-1],['Tab colour…','',()=>X.color('Tab colour',s.color||'#4472c4',c=>{begin('Tab colour');snapBook();snap(s);s.color=c;commit()},'No colour')],['Hide','',()=>{if(book.sheets.filter(x=>!x.hidden).length<2)return;begin('Hide sheet');snap(s);s.hidden=1;commit();showSheet(book.sheets.findIndex(x=>!x.hidden))}],book.sheets.some(x=>x.hidden)?['Unhide…','',unhideSheet]:null],e.clientX,e.clientY-200)};
  b.ondragstart=e=>{e.dataTransfer.setData('text/x-sp-sheet',String(i))};b.ondragover=e=>e.preventDefault();b.ondrop=e=>{e.preventDefault();const from=+e.dataTransfer.getData('text/x-sp-sheet');if(isNaN(from)||from==i)return;begin('Move sheet');snapBook();const[m]=book.sheets.splice(from,1);book.sheets.splice(i,0,m);book.active=book.sheets.indexOf(sh);commit()};tl.appendChild(b)})}
 function showSheet(i,keepEdit){const s=book.sheets[i];if(!s)return;if(edit&&!keepEdit)cancelEdit();sh=s;book.active=i;if(!sh._sel)sh._sel={rs:[{r0:0,c0:0,r1:0,c1:0}],r:0,c:0,ar:0,ac:0};const old=sel;old&&book.sheets.forEach(x=>{});sel=sh._sel;geom(sh);if(spFiltersOf(sh).length)applyFilter(false);sc.scrollTop=sh._st||0;sc.scrollLeft=sh._sl||0;sizeSpacer();renderTabs();afterSel();placeCharts()}
 sc.addEventListener('scroll',()=>{sh._st=sc.scrollTop;sh._sl=sc.scrollLeft});
 function uniqueName(base){let n=1,nm=base;while(book.sheets.some(s=>s.name.toUpperCase()==nm.toUpperCase()))nm=base.replace(/\d*$/,'')+(++n);return nm}
 function addSheet(at){begin('New sheet');snapBook();const s=spSheet(uniqueName('Sheet'+(book.sheets.length+1)),book.nid++);book.sheets.splice(at??book.sheets.length,0,s);commit();showSheet(book.sheets.indexOf(s))}
 function dupSheet(i){begin('Duplicate sheet');snapBook();const s=clone(book.sheets[i]);s.id=book.nid++;s.name=uniqueName(book.sheets[i].name.slice(0,26)+' (2)');/* a copy's charts show the copy */for(const ch of s.charts)spChartMap(ch,p=>p.s.toUpperCase()==book.sheets[i].name.toUpperCase()?{s:s.name,g:p.g}:p);s._sel=null;const ars=new Map();for(const c of s.cells.values())for(const w of['ar','of'])if(c[w]){if(!ars.has(c[w]))ars.set(c[w],spAr(c[w].h,c[w].w,c[w].dy));c[w]=ars.get(c[w])}book.sheets.splice(i+1,0,s);commit();showSheet(i+1)}
 function renameSheet(i,given){const s=book.sheets[i];(given!=null?Promise.resolve(given):X.ask('Rename sheet','Name',s.name)).then(n=>{n=(n||'').trim().slice(0,31);if(!n||n==s.name)return;if(/[\\/?*[\]:]/.test(n))return info('Rename sheet','A sheet name cannot have \\ / ? * [ ] or :');if(book.sheets.some(x=>x!==s&&x.name.toUpperCase()==n.toUpperCase()))return info('Rename sheet','There is already a sheet with that name.');
  begin('Rename sheet');snapBook();const old=s.name;for(const t of book.sheets){snap(t);for(const[k,cl]of t.cells)if(cl.f!=null&&cl.f.toUpperCase().includes(old.toUpperCase()))t.cells.set(k,{...cl,f:renameRefs(cl.f,old,n),ast:undefined});lnPlaces(t,l=>renameRefs(l,old,n))}for(const t of book.sheets)for(const d of t.dv)if(d.t=='list'&&String(d.list)[0]=='=')d.list=renameRefs(d.list,old,n);for(const v of Object.values(book.names)){if(v.sheet==old)v.sheet=n;if(v.raw){v.ref=renameRefs('='+v.ref,old,n).slice(1);v.ast=undefined}}for(const t of book.sheets)for(const ch of t.charts)spChartMap(ch,p=>p.s.toUpperCase()==old.toUpperCase()?{s:n,g:p.g}:p);s.name=n;commit()})}
 function renameRefs(f,old,nw){const q_=x=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(x)?x:"'"+x.replace(/'/g,"''")+"'";let out='',i=0;while(i<f.length){if(f[i]=='"'){const j=f.indexOf('"',i+1);out+=f.slice(i,j<0?f.length:j+1);i=j<0?f.length:j+1;continue}
  const m=/^('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!/.exec(f.slice(i));if(m&&(i==0||!/[A-Za-z0-9_]/.test(f[i-1]))){const nm=m[1][0]=="'"?m[1].slice(1,-1).replace(/''/g,"'"):m[1];out+=(nm.toUpperCase()==old.toUpperCase()?q_(nw):m[1])+'!';i+=m[0].length;continue}out+=f[i++]}return out}
 function delSheet(i){if(book.sheets.length<2)return info('Delete sheet','A workbook needs at least one sheet.');const s=book.sheets[i];X.confirm('Delete sheet',`Delete <b>${offEsc(s.name)}</b>? Formulas that point to it will show #REF!.`,'Delete').then(y=>{if(!y)return;begin('Delete sheet');snapBook();for(const t of book.sheets){if(t===s)continue;snap(t);for(const[k,cl]of t.cells)if(cl.f!=null)t.cells.set(k,{...cl,f:SPE.shiftFormula(cl.f,(r,c,a,b,shn)=>shn&&shn.toUpperCase()==s.name.toUpperCase()?null:[r,c]),ast:undefined})}for(const t of book.sheets)if(t!==s)for(const ch of t.charts)spChartMap(ch,p=>p.s.toUpperCase()==s.name.toUpperCase()?null:p);book.sheets.splice(i,1);commit();showSheet(Math.max(0,i-1))})}
 function moveSheet(i,d){begin('Move sheet');snapBook();const[s]=book.sheets.splice(i,1);book.sheets.splice(i+d,0,s);book.active=book.sheets.indexOf(sh);commit()}
 function unhideSheet(){const hs=book.sheets.filter(s=>s.hidden);dialog('Unhide sheet',`<select class='u'>${hs.map((s,i)=>`<option value='${i}'>${offEsc(s.name)}</option>`).join('')}</select>`,[['Cancel'],['OK',d=>{const s=hs[+d.querySelector('.u').value];begin('Unhide sheet');snap(s);delete s.hidden;commit();showSheet(book.sheets.indexOf(s))},1]])}
 q('.sp-add').onclick=()=>addSheet();
 /* ================= dialogs: format cells, conditional formatting, validation, names, comments ================= */
 function fmtDlg(){const st=cur(),v=spVal(cellAt(sel.r,sel.c));const nf=st.nf||'';const cat=(SP_NF.find(x=>x[1]==nf)||[nf?'Custom':'General'])[0];const dec=(/\.(0+)/.exec(nf)||['',''])[1].length;
  dialog('Format cells',`<div class='sp-tabsel'><button data-t='n' class='on'>Number</button><button data-t='a'>Alignment</button><button data-t='f'>Font</button><button data-t='b'>Border</button><button data-t='p'>Fill</button></div>
<div class='sp-pg' data-p='n'><select class='cat' size='9' style='width:150px;float:left;margin-right:10px'>${[...SP_NF.map(x=>x[0]),'Custom'].map(n=>`<option ${n==cat?'selected':''}>${n}</option>`).join('')}</select><div><label>Decimals <input type='number' class='dec' min='0' max='10' value='${dec||(cat=='General'?2:dec)}' style='width:50px'></label><br><label><input type='checkbox' class='th' ${/,/.test(nf)?'checked':''}> Thousands separator</label><br><label>Symbol <select class='sym'>${['$','€','£','¥','₹',''].map(s=>`<option ${nf.includes(s)&&s?'selected':''}>${s}</option>`).join('')}</select></label><br><label>Code <input class='code' value='${offEsc(nf)}' style='width:200px'></label><div class='prev' style='margin-top:8px;padding:6px;background:#f3f4f6'></div></div></div>
<div class='sp-pg' data-p='a' style='display:none'><label>Horizontal <select class='ha'><option value=''>General</option><option value='left'>Left</option><option value='center'>Centre</option><option value='right'>Right</option></select></label><br><label>Vertical <select class='va'><option value='bottom'>Bottom</option><option value='middle'>Middle</option><option value='top'>Top</option></select></label><br><label><input type='checkbox' class='wr'> Wrap text</label><br><label><input type='checkbox' class='mg'> Merge cells</label></div>
<div class='sp-pg' data-p='f' style='display:none'><label>Font <select class='ff'>${OFF_FONTS.map(f=>`<option>${f}</option>`).join('')}</select></label> <label>Size <input type='number' class='fz' min='6' max='96' style='width:56px'></label><br><label><input type='checkbox' class='fb'> Bold</label> <label><input type='checkbox' class='fi'> Italic</label> <label><input type='checkbox' class='fu'> Underline</label> <label><input type='checkbox' class='fs'> Strikethrough</label><br><label>Colour <input type='color' class='fcl'></label></div>
<div class='sp-pg' data-p='b' style='display:none'>${['none','all','outside','bottom','top','thick outside','double bottom'].map(p=>`<button class='bp' data-b='${p}'>${p[0].toUpperCase()+p.slice(1)}</button> `).join('')}<p style='font-size:12px;color:#555'>Borders apply to the whole selection.</p></div>
<div class='sp-pg' data-p='p' style='display:none'><label><input type='checkbox' class='nofill'> No fill</label><br><label>Colour <input type='color' class='bgc'></label></div>`,
   [['Cancel'],['OK',d=>{const code=d.querySelector('.code').value;const ff=d.querySelector('.ff').value,fz=+d.querySelector('.fz').value,ha=d.querySelector('.ha').value,va=d.querySelector('.va').value;const o={nf:code||undefined,ha:ha||undefined,va:va=='bottom'?undefined:va,wrap:d.querySelector('.wr').checked?1:undefined,font:ff=='Calibri'?undefined:ff,sz:fz&&fz!=11?fz:undefined,b:d.querySelector('.fb').checked?1:undefined,i:d.querySelector('.fi').checked?1:undefined,u:d.querySelector('.fu').checked?1:undefined,s:d.querySelector('.fs').checked?1:undefined};
     const fc=d.querySelector('.fcl').value;o.fc=fc=='#000000'?undefined:fc;o.bg=d.querySelector('.nofill').checked?undefined:d.querySelector('.bgc').dataset.set?d.querySelector('.bgc').value:st.bg;
     styleSel('Format cells',s=>({...s,...o}));if(d.querySelector('.bdp'))borders(d.querySelector('.bdp').value);if(d.querySelector('.mg').checked!=!!mergeAt(sel.r,sel.c))mergeSel(false)},1]],d=>{
    d.querySelectorAll('.sp-tabsel button').forEach(b=>b.onclick=()=>{d.querySelectorAll('.sp-tabsel button').forEach(x=>x.classList.toggle('on',x===b));d.querySelectorAll('.sp-pg').forEach(p=>p.style.display=p.dataset.p==b.dataset.t?'':'none')});
    const upd=()=>{const c=d.querySelector('.cat').value,dc=+d.querySelector('.dec').value||0,th=d.querySelector('.th').checked,sym=d.querySelector('.sym').value;const dd=dc?'.'+'0'.repeat(dc):'';let code=d.querySelector('.code').value;
     if(c=='General')code='';else if(c=='Number')code=(th?'#,##0':'0')+dd;else if(c=='Currency')code=sym+'#,##0'+dd;else if(c=='Accounting')code=`_(${sym}* #,##0${dd}_);_(${sym}* (#,##0${dd});_(${sym}* "-"??_);_(@_)`;else if(c=='Percent')code='0'+dd+'%';else if(c=='Scientific')code='0'+dd+'E+00';else if(c!='Custom')code=(SP_NF.find(x=>x[0]==c)||[,''])[1];
     d.querySelector('.code').value=code;d.querySelector('.prev').textContent='Sample: '+SPE.fmtValue(v==null?1234.5678:v,code)};
    ['.cat','.dec','.th','.sym'].forEach(s=>d.querySelector(s).addEventListener('change',upd));d.querySelector('.code').addEventListener('input',()=>{d.querySelector('.cat').value='Custom';d.querySelector('.prev').textContent='Sample: '+SPE.fmtValue(v==null?1234.5678:v,d.querySelector('.code').value)});d.querySelector('.prev').textContent='Sample: '+SPE.fmtValue(v==null?1234.5678:v,nf);
    d.querySelector('.ha').value=st.ha||'';d.querySelector('.va').value=st.va||'bottom';d.querySelector('.wr').checked=!!st.wrap;d.querySelector('.mg').checked=!!mergeAt(sel.r,sel.c);d.querySelector('.ff').value=st.font||'Calibri';d.querySelector('.fz').value=st.sz||11;['b','i','u','s'].forEach(k=>d.querySelector('.f'+k).checked=!!st[k]);d.querySelector('.fcl').value=st.fc||'#000000';d.querySelector('.bgc').value=st.bg||'#ffffff';d.querySelector('.nofill').checked=!st.bg;
    d.querySelector('.bgc').oninput=e=>{e.target.dataset.set=1;d.querySelector('.nofill').checked=false};
    d.querySelectorAll('.bp').forEach(b=>b.onclick=()=>{let h=d.querySelector('.bdp');if(!h){h=document.createElement('input');h.type='hidden';h.className='bdp';d.appendChild(h)}h.value=b.dataset.b;d.querySelectorAll('.bp').forEach(x=>x.classList.toggle('on',x===b))})})}
 function borders(kind){const gr=sel.rs[0];begin('Borders');for(let r=gr.r0;r<=gr.r1&&r<=gr.r0+5000;r++)for(let c=gr.c0;c<=gr.c1&&c<=gr.c0+300;c++){const cl=cellAt(r,c);const st={...(cl&&cl.st||{})};let bd={...(st.bd||{})};
   const top=r==gr.r0,bot=r==gr.r1,lef=c==gr.c0,rig=c==gr.c1;
   if(kind=='none')bd={};else if(kind=='all')bd={t:'thin',b:'thin',l:'thin',r:'thin'};else if(kind=='outside'||kind=='thick outside'){const w=kind=='outside'?'thin':'thick';if(top)bd.t=w;if(bot)bd.b=w;if(lef)bd.l=w;if(rig)bd.r=w}else if(kind=='bottom'){if(bot)bd.b='thin'}else if(kind=='top'){if(top)bd.t='thin'}else if(kind=='double bottom'){if(bot)bd.b='double'}
   st.bd=Object.keys(bd).length?bd:undefined;setCell(sh,r,c,{...(cl||{v:null}),ast:undefined,st:clean(st)})}commit()}
 function cfDlg(){const gr=sel.rs[0];dialog('Conditional formatting: '+spRangeStr(gr),`<label>Colour cells when <select class='t'><option value='gt'>greater than</option><option value='lt'>less than</option><option value='ge'>equal to or greater than</option><option value='le'>equal to or less than</option><option value='between'>between</option><option value='eq'>equal to</option><option value='ne'>not equal to</option><option value='text'>text contains</option><option value='top'>in the top</option><option value='bottom'>in the bottom</option><option value='dup'>duplicate values</option><option value='scale'>colour scale (red, yellow, green)</option><option value='scale2'>colour scale (white to green)</option><option value='bar'>data bars</option></select></label>
<div class='ab' style='margin:6px 0'><input class='a' style='width:90px'> <span class='and'>and <input class='b' style='width:90px'></span></div><label class='stl'>Style <select class='st'><option value='0'>Light red fill, dark red text</option><option value='1'>Yellow fill, dark yellow text</option><option value='2'>Green fill, dark green text</option><option value='3'>Light red fill</option><option value='4'>Red text</option><option value='5'>Bold</option></select></label>
<h4 style='margin:10px 0 4px'>Rules on this sheet</h4><div class='rl' style='max-height:120px;overflow:auto;font-size:12px'></div>`,[['Close'],['Add rule',d=>{let t=d.querySelector('.t').value;const styles=[{bg:'#ffc7ce',fc:'#9c0006'},{bg:'#ffeb9c',fc:'#9c5700'},{bg:'#c6efce',fc:'#006100'},{bg:'#ffc7ce'},{fc:'#c00000'},{b:1}];
   const R={...gr,t:t=='scale2'?'scale':t,a:d.querySelector('.a').value,b:d.querySelector('.b').value,st:styles[+d.querySelector('.st').value]};if(t=='scale2')R.cs=['#ffffff','#63be7b'];if(R.r1-R.r0>100000)R.r1=Math.max(R.r0,spUsed(sh).r1);begin('Conditional formatting');snap(sh);sh.cf.push(R);commit();list(d);return false},1]],d=>{
    const upd=()=>{const t=d.querySelector('.t').value;d.querySelector('.ab').style.display=/dup|scale|bar/.test(t)?'none':'';d.querySelector('.and').style.display=t=='between'?'':'none';d.querySelector('.stl').style.display=/scale|bar/.test(t)?'none':'';if(/top|bottom/.test(t)&&!d.querySelector('.a').value)d.querySelector('.a').value='10'};d.querySelector('.t').onchange=upd;upd();list(d)})
  function list(d){const l=d.querySelector('.rl');l.replaceChildren();sh.cf.forEach((R,i)=>{const row=document.createElement('div');row.style.cssText='display:flex;justify-content:space-between;padding:2px 0';row.innerHTML=ttUi`<span></span><button>Delete</button>`;row.firstChild.textContent=`${spRangeStr(R)}: ${R.t} ${R.a??''}${R.t=='between'?' and '+R.b:''}`;row.querySelector('button').onclick=()=>{begin('Delete rule');snap(sh);sh.cf.splice(i,1);commit();list(d)};l.appendChild(row)});if(!sh.cf.length)l.textContent='None yet.'}}
 function dvDlg(){const gr=sel.rs[0];const ex=dvAt(sel.r,sel.c);dialog('Data validation: '+spRangeStr(gr),`<label>Allow <select class='t'><option value='any'>Any value</option><option value='list'>A list</option><option value='whole'>Whole numbers</option><option value='num'>Numbers</option><option value='date'>Dates</option><option value='len'>Text up to a length</option></select></label>
<div class='li' style='margin:6px 0'><label>Items, separated by commas, or a range such as =$A$1:$A$9<br><input class='ls' style='width:320px'></label></div><div class='mm' style='margin:6px 0'><label>From <input class='mn' style='width:100px'></label> <label>to <input class='mx' style='width:100px'></label></div><label>Message when not allowed<br><input class='ms' style='width:320px'></label>`,
  [['Cancel'],['OK',d=>{const t=d.querySelector('.t').value;begin('Data validation');snap(sh);sh.dv=sh.dv.filter(x=>!(x.r0>=gr.r0&&x.r1<=gr.r1&&x.c0>=gr.c0&&x.c1<=gr.c1));if(t!='any'){const R={...gr,t,list:d.querySelector('.ls').value,min:d.querySelector('.mn').value,max:d.querySelector('.mx').value,msg:d.querySelector('.ms').value};if(R.r1-R.r0>100000)R.r1=R.r0+9999;sh.dv.push(R)}commit()},1]],d=>{
   const upd=()=>{const t=d.querySelector('.t').value;d.querySelector('.li').style.display=t=='list'?'':'none';d.querySelector('.mm').style.display=/whole|num|date|len/.test(t)?'':'none';d.querySelector('.mn').disabled=t=='len'};d.querySelector('.t').onchange=upd;if(ex){d.querySelector('.t').value=ex.t;d.querySelector('.ls').value=ex.list||'';d.querySelector('.mn').value=ex.min||'';d.querySelector('.mx').value=ex.max||'';d.querySelector('.ms').value=ex.msg||''}upd()})}
 function nameDlg(){const rows=()=>Object.entries(book.names).map(([n,v])=>`<tr><td><b>${offEsc(n)}</b></td><td>${offEsc(v.raw?'='+v.ref:(v.sheet?v.sheet+'!':'')+v.ref)}</td><td><button data-n='${offEsc(n)}'>Delete</button></td></tr>`).join('')||'<tr><td colspan=3>No names yet.</td></tr>';
  dialog('Names',`<label>Name <input class='n' style='width:140px'></label> <label>Refers to <input class='r' style='width:140px' title='A range, or a formula: =LAMBDA(x,x*1.2) makes a function that cells call by this name' value='${spRangeStr(sel.rs[0]).replace(/([A-Z]+)(\d+)/g,'$$$1$$$2')}'></label><table class='sp-nt' style='margin-top:8px;width:100%;font-size:12px'>${rows()}</table>`,[['Close'],['Add',d=>{const n=d.querySelector('.n').value.trim().toUpperCase();let r=d.querySelector('.r').value.trim();if(!/^[A-Z_][A-Z0-9_.]*$/.test(n)||SPE.parseA1(n)||SPE.xlCell(n)||SPE.F[n])return info('Names','A name starts with a letter, has no spaces, and is not a cell address or a function.'),false;if(!spParseRange(r.replace(/^=/,'').replace(/^.*!/,''))){/* a formula: =LAMBDA(x,x*1.2) makes a function of the workbook */if(r[0]!='=')return info('Names','“Refers to” is not a range, nor a formula that begins with =, such as =LAMBDA(x,x*1.2).'),false;const f=spNormF(r).slice(1);try{SPE.parse(f)}catch(e){return info('Names',offEsc((e&&e.why||'This formula cannot be read: check the brackets, commas and quotation marks')+'.')),false}
   begin('Define name');snapBook();book.names[n]={ref:f,sheet:sh.name,raw:1};commit();d.querySelector('.sp-nt').innerHTML=ttDoc(rows());wire(d);return false}
  r=r.replace(/^=/,'');begin('Define name');snapBook();book.names[n]={ref:r.replace(/^.*!/,''),sheet:/!/.test(r)?r.split('!')[0].replace(/^'|'$/g,''):sh.name};commit();d.querySelector('.sp-nt').innerHTML=ttDoc(rows());wire(d);return false},1]],wire);
  function wire(d){d.querySelectorAll('.sp-nt button').forEach(b=>b.onclick=()=>{begin('Delete name');snapBook();delete book.names[b.dataset.n];commit();d.querySelector('.sp-nt').innerHTML=ttDoc(rows());wire(d)})}}
 function commentDlg(){const k=spK(sel.r,sel.c);dialog('Comment on '+SPE.a1(sel.r,sel.c),`<textarea class='t' rows='5' style='width:320px'></textarea>`,[['Cancel'],sh.cm[k]?['Delete',()=>{begin('Comment');snap(sh);delete sh.cm[k];commit()}]:null,['OK',d=>{const t=d.querySelector('.t').value.trim();begin('Comment');snap(sh);if(t)sh.cm[k]=((typeof USER!='undefined'&&USER&&!sh.cm[k])?USER.n+': ':'')+t.replace(/^[^:]*: /,m=>sh.cm[k]?m:'');else delete sh.cm[k];commit()},1]].filter(Boolean),d=>{d.querySelector('.t').value=sh.cm[k]||''})}
 function styleDlg(){X.popMenu(Object.keys(SP_STYLES).map(n=>[n,'',()=>styleSel('Cell style',st=>SP_STYLES[n]?{...(st.nf&&!SP_STYLES[n].nf?{nf:st.nf}:{}),...SP_STYLES[n]}:(st.nf?{nf:st.nf}:{}))]),root.getBoundingClientRect().left+300,root.getBoundingClientRect().top+60)}
 function funcDlg(){dialog('Insert function',`<input class='s' placeholder='Say what you want, for example: monthly loan payment' style='width:100%'><select class='g'>${Object.keys(SP_GROUPS).map(g_=>`<option>${g_}</option>`).join('')}<option value='*'>All (${Object.keys(SPE.F).length})</option></select><select class='l' size='10' style='width:100%;margin-top:4px'></select><div class='dd' style='min-height:36px;font-size:12px;margin-top:4px'></div>`,[['Cancel'],['OK',d=>{const n=d.querySelector('.l').value;if(!n)return false;const t=edit?(edit.src=='bar'?fx:ed).value:'';if(edit){const el=edit.src=='bar'?fx:ed;const p=el.selectionStart;el.value=el.value.slice(0,p)+n+'('+el.value.slice(p);sync(el);el.focus();el.setSelectionRange(p+n.length+1,p+n.length+1)}else{startEdit('='+n+'(','edit')}hintUpd()},1]],d=>{
   const fill=()=>{const s=d.querySelector('.s').value.toUpperCase(),gv=d.querySelector('.g').value;/* (what is searched for: by plain words, the best first (spfn65.js); then what has the text itself anywhere) */const names=s.trim()?[...new Set([...spfnFind(d.querySelector('.s').value),...Object.keys(SPE.F).filter(n=>n.includes(s)||(SPE.D[n]||'').toUpperCase().includes(s)).sort()])]:(gv=='*'?Object.keys(SPE.F):[...SP_GROUPS[gv]]).sort();d.querySelector('.l').innerHTML=ttUi`${names.map(n=>ttUi`<option>${n}</option>`)}`;d.querySelector('.l').selectedIndex=0;desc()};
   const desc=()=>{const n=d.querySelector('.l').value;d.querySelector('.dd').textContent=n?SPE.D[n]+' · '+spfnGroup(n):'No function fits these words. Try others, or choose a group.'};d.querySelector('.s').oninput=fill;d.querySelector('.g').onchange=fill;d.querySelector('.l').onchange=desc;d.querySelector('.l').ondblclick=()=>d.querySelector('[data-pri]').click();fill()})}
 /* ================= links (their kinds and their .xlsx: spxh65.js) ================= */
 /* the link of a cell: {t: the address, tip, made: a formula puts it together from other cells}; a merged cell's is its first cell's */
 function linkAt(r,c){const m=mergeAt(r,c),cl=m?cellAt(m.r0,m.c0):cellAt(r,c);if(!cl)return null;if(cl.f!=null&&cl.hl){let made=false;const walk=n=>{if(!n||typeof n!='object')return;if(n.t=='fn'&&n.f=='HYPERLINK'&&!(n.args[0]&&n.args[0].t=='str'))made=true;(n.args||[]).forEach(walk);walk(n.l);walk(n.r);if(n.a&&typeof n.a=='object')walk(n.a)};walk(cl.ast);return{t:cl.hl,tip:'',made}}return cl.ln?{t:spLinkText(cl.ln),tip:cl.ln.t||'',made:false}:null}
 /* where it leads is always said, whatever its ScreenTip says */
 function linkTip(L,line){if(!L)return'';const k=spLinkKind(L.t),cut=t=>t.length>160?t.slice(0,160)+'…':t,to=k.k=='no'?k.why:k.k=='web'?cut(k.u):k.k=='mail'?'Email to '+cut(k.to):k.k=='place'?cut(k.at)+' in this workbook':'The file '+cut(k.p.at(-1));return line?'Link: '+to:(L.tip?L.tip+'\n':'')+to+(k.k=='no'?'':'\nClick to open')}
 /* is the mouse on the text of a link? Beside the text a click only selects the cell */
 function linkHit(x,y){if(showF||x<=HW||y<=HH)return false;const r=rowAtY(y),c=colAtX(x);if(!linkAt(r,c))return false;const m=mergeAt(r,c)||{r0:r,c0:c,c1:c},cl=cellAt(m.r0,m.c0),t=spText(cl),st=cl.st||{},x0=Xc(m.c0),w=Xc(m.c1+1)-x0;if(t===''||st.wrap||t.includes('\n'))return true;
  const tw=measure(t,st)+6*zoom;if(tw>=w)return true;const v=spVal(cl),ha=st.ha||(typeof v=='number'?'right':typeof v=='boolean'||SPE.isE(v)?'center':'left'),a=ha=='left'?x0:ha=='right'?x0+w-tw:x0+(w-tw)/2;return x>=a&&x<=a+tw}
 const lnSites=new Set();   /* the sites said yes to in this window */
 async function linkOpen(r,c){const L=linkAt(r,c);if(!L)return;const k=spLinkKind(L.t);if(k.k=='place')return goTo(k.at);
  return offLinkOpen(X,k,{noun:'workbook',file,sites:lnSites,made:L.made?'A formula in this workbook makes the address from other cells, so it can send what they hold to that site.':''})}
 function linkSet(ln,txt){begin(ln?'Link':'Remove link');const m=mergeAt(sel.r,sel.c),r=m?m.r0:sel.r,c=m?m.c0:sel.c,old=cellAt(r,c)||{v:null},st={...(old.st||{})},cell={...old,ast:undefined};
  if(ln){cell.ln=ln;if(txt!=null){const x=spParse(txt);cell.v=x&&!x.f?x.v:txt;if(x&&x.nf&&!st.nf)st.nf=x.nf}if(!old.ln&&!st.fc&&!st.u)Object.assign(st,SP_LNLOOK)}else{delete cell.ln;if(st.u==SP_LNLOOK.u&&st.fc==SP_LNLOOK.fc){delete st.u;delete st.fc}}
  cell.st=clean(st);setCell(sh,r,c,cell);commit()}
 const linkCopy=t=>offLinkCopy(t,say);
 function linkMenu(){const L=linkAt(sel.r,sel.c),m=mergeAt(sel.r,sel.c),cl=m?cellAt(m.r0,m.c0):cellAt(sel.r,sel.c);if(!L)return[['Insert link…','Ctrl+K',linkDlg]];return[['Open link','',()=>linkOpen(sel.r,sel.c)],['Edit link…','Ctrl+K',linkDlg],['Copy link address','',()=>linkCopy(L.t)],cl.ln?['Remove link','',()=>linkSet(null)]:null]}
 function linkDlg(){const m=mergeAt(sel.r,sel.c),r=m?m.r0:sel.r,c=m?m.c0:sel.c,cl=cellAt(r,c)||{};if(cl.f!=null&&cl.hl&&!cl.ln)return startEdit(null,'edit');/* a link made by a formula is changed in the formula */
  if(cl.of)return info('Link','This cell is part of the result of a formula.');const n=cl.ln||null,raw=spLinkText(n),k0=n?spLinkKind(raw):{k:'web'},txt=spText(cl),fixed=cl.f!=null;
  const NAME={web:['Address','https://example.com'],place:['Cell, range or name','Sheet2!A1'],mail:['Email address','name@example.com'],as:['Address','']},kinds=['web','place','mail'];if(k0.k=='file'||k0.k=='no')kinds.push('as');
  dialog('Link in '+SPE.a1(r,c),`<div style='display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;min-width:360px'><label for='splt'>Text to show</label><input id='splt' class='t' ${fixed?'disabled':''}><label for='splk'>Link to</label><select id='splk' class='k'>${kinds.map(k=>`<option value='${k}'>${{web:'A web address',place:'A place in this workbook',mail:'An email address',as:'As in the file'}[k]}</option>`).join('')}</select><label for='spla' class='al'></label><input id='spla' class='a' spellcheck='false' maxlength='2000'><label for='splp'>ScreenTip</label><input id='splp' class='p' maxlength='255' placeholder='Shown with the address (optional)'></div><p class='er' role='alert' style='color:#b91c1c;min-height:1.2em;margin:8px 0 0'></p>`,
   [['Cancel'],n?['Remove link',()=>linkSet(null)]:null,['OK',d=>{const v=x=>d.querySelector(x).value,k=v('.k'),a=v('.a').trim(),bad=t=>{d.querySelector('.er').textContent=t;d.querySelector('.a').focus();return false},ln={};if(!a)return bad('Fill in where the link leads.');
     if(k=='as'){if(a!==raw){const q=spLinkKind(a);if(q.k=='no')return bad(q.why);if(q.k=='place')ln.l=a.slice(1);else ln.u=a}else Object.assign(ln,{u:n.u,l:n.l})}
     else if(k=='web'){const w=/^[a-z][a-z0-9+.-]*:/i.test(a)&&!/^[^/:]+:\d/.test(a)?a:'https://'+a,q=spLinkKind(w);if(q.k!='web')return bad(q.k=='no'?q.why:'This is not a web address.');ln.u=w}
     else if(k=='mail'){const w=a.replace(/^mailto:/i,'');if(!/^[^\s@<>?]+@[^\s@<>?]+(\?.*)?$/.test(w))return bad('This is not an email address.');ln.u='mailto:'+w}
     else{const w=a.replace(/^#/,''),q=/^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(w),s=q&&(q[1]||q[2]).replace(/''/g,"'");if(q?!book.sheets.some(x=>x.name.toUpperCase()==s.toUpperCase())||!spParseRange(q[3]):!spParseRange(w)&&!book.names[w.toUpperCase()])return bad('There is no such place in this workbook.');
      ln.l=q||!spParseRange(w)?w:(/^[A-Za-z_][A-Za-z0-9_]*$/.test(sh.name)?sh.name:spQuoted(sh.name).slice(0,-1))+'!'+w.toUpperCase()}
     if(v('.p').trim())ln.t=v('.p').trim();const tx=v('.t');linkSet(ln,fixed?null:tx===''?a:tx!==txt?tx:null)},1]].filter(Boolean),d=>{
    const e=x=>d.querySelector(x),lab=()=>{const[l,h]=NAME[e('.k').value];e('.al').textContent=l;e('.a').placeholder=h};e('.t').value=txt;e('.p').value=n&&n.t||'';e('.k').value=kinds.includes(k0.k)?k0.k:'as';e('.a').value=!n?'':k0.k=='place'?k0.at:k0.k=='mail'?raw.replace(/^mailto:/i,''):raw;e('.k').onchange=()=>{lab();e('.a').focus()};lab();setTimeout(()=>e('.a').focus(),0)})}
 /* ================= charts ================= */
 const chartData=(ch,s)=>spChartData(ch,s||sh,book),chartTitle=ch=>spChartTitle(ch,sh,book);
 const chartSpec=(ch,s)=>({...chartData(ch,s),type:ch.type,kind:ch.kind,rev:ch.type=='bar'&&!!ch.rv,title:spChartTitle(ch,s||sh,book),legend:ch.legend!==false,xt:ch.xt,yt:ch.yt,w:ch.w,h:ch.h,colors:spPie(ch.type)?ch.colors:null});
 function placeCharts(){const want=new Set(sh.charts.map(c=>c.id));[...ol.children].forEach(el=>{if(!want.has(+el.dataset.id)||el.dataset.sheet!=sh.id)el.remove()});
  const f=sh.freeze,ox=HW+FX(),oy=HH+FY();ol.style.left=ox+'px';ol.style.top=oy+'px';ol.style.width=Math.max(0,VW-ox)+'px';ol.style.height=Math.max(0,VH-oy)+'px';
  for(const ch of sh.charts){let el=ol.querySelector(`[data-id='${ch.id}'][data-sheet='${sh.id}']`);const key=JSON.stringify([ch,vers,zoom]);if(!el){el=document.createElement('div');el.className='sp-ch';el.dataset.id=ch.id;el.dataset.sheet=sh.id;el.innerHTML=ttUi`<div class='sp-cs'></div><i class='sp-crz'></i>`;ol.appendChild(el);chartEvents(el,ch.id)}
   el.style.left=((ch.x-sh._cx[f.c])*zoom-sc.scrollLeft)+'px';el.style.top=((ch.y-sh._ry[f.r])*zoom-sc.scrollTop)+'px';el.style.width=ch.w*zoom+'px';el.style.height=ch.h*zoom+'px';el.classList.toggle('on',chSel===ch.id);
   if(el.dataset.k!==key){el.dataset.k=key;el.querySelector('.sp-cs').innerHTML=ttDoc(spChartSVG(chartSpec(ch)).replace('<svg ',`<svg style='width:100%;height:100%' preserveAspectRatio='none' `))}}}
 function chartEvents(el,id){const get=()=>sh.charts.find(c=>c.id==id);
  el.addEventListener('mousedown',e=>{if(e.button!=0)return;e.preventDefault();e.stopPropagation();X.closeMenu();chSel=id;placeCharts();sc.focus({preventScroll:true});const ch=get();if(!ch)return;const rzh=e.target.classList.contains('sp-crz');const sx=e.clientX,sy=e.clientY,o={x:ch.x,y:ch.y,w:ch.w,h:ch.h};let moved=false;
   const mv=ev=>{const dx=(ev.clientX-sx)/zoom,dy=(ev.clientY-sy)/zoom;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;if(rzh){ch.w=Math.max(120,o.w+dx);ch.h=Math.max(90,o.h+dy)}else{ch.x=Math.max(0,o.x+dx);ch.y=Math.max(0,o.y+dy)}placeCharts()};
   const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);if(moved){const n={x:ch.x,y:ch.y,w:ch.w,h:ch.h};Object.assign(ch,o);begin(rzh?'Resize chart':'Move chart');snap(sh);Object.assign(sh.charts.find(c=>c.id==id),n);commit({quiet:1})}};
   document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up)});
  el.addEventListener('dblclick',e=>{e.stopPropagation();chartDlg(get())});
  el.addEventListener('wheel',e=>{sc.scrollTop+=e.deltaY;sc.scrollLeft+=e.deltaX},{passive:true});
  el.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();chSel=id;placeCharts();X.popMenu([['Change chart…','',()=>chartDlg(get())],['Copy as a picture','',()=>copyChart(get(),false)],['Copy with its data (for WordPro and PresentPro)','',()=>copyChart(get(),true),false,get().type=='other'],['Save as a picture…','',()=>saveChartPng(get())],'-',['Bring to front','',()=>{begin('Chart order');snap(sh);const i=sh.charts.findIndex(c=>c.id==id);sh.charts.push(...sh.charts.splice(i,1));commit({quiet:1});ol.querySelectorAll('.sp-ch').forEach(x=>x.remove());placeCharts()}],['Delete','Delete',()=>delChart(id)]],e.clientX,e.clientY)})}
 function delChart(id){begin('Delete chart');snap(sh);sh.charts=sh.charts.filter(c=>c.id!=id);chSel=null;commit()}
 async function copyChart(ch,live){const spec=chartSpec(ch);const svg=spChartSVG(spec);const png=await offSvgPng(svg,ch.w,ch.h);OFFCLIP={kind:'chart',spec,png,live:live?{rg:(spChartRange(ch,sh,book)||{}).rg,sheet:sh.name}:null,from:'SpreadsheetPro'};
  try{const b=await (await fetch(png)).blob();await navigator.clipboard.write([new ClipboardItem({'image/png':b})])}catch(e){}say(live?'Chart copied with its data: paste it in WordPro or PresentPro':'Chart copied as a picture')}
 async function saveChartPng(ch){const png=await offSvgPng(spChartSVG(chartSpec(ch)),ch.w,ch.h);const p=await saveVfsDlg(((chartTitle(ch)||'CHART').toUpperCase().replace(/[^A-Z0-9]+/g,'-')||'CHART')+'.PNG','PICTURES');if(p){vfsWrite(p,png);say('Saved '+pShow(p))}}
 function chartDlg(ch){const isNew=!ch;const R=isNew?(()=>{const g_=sel.rs[0];return g_.r0==g_.r1&&g_.c0==g_.c1?region():{...g_,r1:Math.min(g_.r1,Math.max(g_.r0,spUsed(sh).r1)),c1:Math.min(g_.c1,Math.max(g_.c0,spUsed(sh).c1))}})():null;
  const c=ch?JSON.parse(JSON.stringify(ch)):{id:Date.now()%1e9,type:'column',rg:spRangeStr(R),x:sh._cx[Math.min(SPM-1,R.c1+2)],y:sh._ry[R.r0]+4,w:440,h:280,title:'',legend:true,xt:'',yt:'',colors:[]};
  /* a chart from a file: its data is a list of series, shown as one range when it is one */const R0=isNew?null:spChartRange(c,sh,book),many=!isNew&&!R0,rg0=R0&&R0.rg||'',by0=R0&&R0.by||'',t0=isNew?'':chartTitle(c),c0=JSON.parse(JSON.stringify(c)),same=o=>JSON.stringify(Object.entries(o).sort((a,b)=>a[0]<b[0]?-1:1));let was='';
  if(isNew&&!c.title){const d0=chartData(c);if(d0.series.length==1)c.title=d0.series[0].name}
  dialog(isNew?'Insert chart':'Change chart',`<div style='display:flex;gap:12px'><div><div class='sp-ctypes'>${[['column','▮▮ Column'],['bar','▬ Bar'],['line','📈 Line'],['area','◭ Area'],['pie','◔ Pie'],['doughnut','◎ Doughnut'],['scatter','⁘ Scatter']].map(([t,n])=>`<button data-t='${t}'>${n}</button>`).join('')}</div>
<label>Data <input class='rg' style='width:120px'></label><br><label>Series in <select class='by'><option value=''>(automatic)</option><option value='c'>Columns</option><option value='r'>Rows</option></select></label><br><label>Title <input class='ti' style='width:180px'></label><br><label><input type='checkbox' class='lg'> Legend</label><br><label>Axis titles <input class='xt' placeholder='across' style='width:80px'> <input class='yt' placeholder='up' style='width:80px'></label><div class='cols' style='margin-top:6px'></div></div><div class='pv' style='width:320px;height:210px;border:1px solid #ddd'></div></div>`,
   [['Cancel'],['OK',d=>{rd(d);if(!isNew&&same(c)==was)return;if(c.type=='other')return info('Chart','Choose a kind of chart first. SpreadsheetPro cannot change this one as it is.'),false;delete c.xl;delete c.odd;delete c.kind;if(!c.ser&&!spParseRange(c.rg))return info('Chart','The data range is not valid.'),false;begin(isNew?'Insert chart':'Change chart');snap(sh);if(isNew)sh.charts.push(c);else sh.charts=sh.charts.map(x=>x.id==c.id?c:x);chSel=c.id;commit()},1]],d=>{
    const pv=()=>{rd(d);d.querySelector('.pv').innerHTML=ttDoc(spChartSVG({...chartSpec(c),w:320,h:210}));d.querySelectorAll('.sp-ctypes button').forEach(b=>b.classList.toggle('on',b.dataset.t==c.type));
     const ss=chartData(c).series;const n=/pie|doughnut/.test(c.type)?chartData(c).cats.length:ss.length;d.querySelector('.cols').innerHTML=ttUi`${Array.from({length:Math.min(n,10)},(_,i)=>ttUi`<input type='color' data-i='${i}' value='${(c.colors||[])[i]||OFF_CHART_COLORS[i%10]}' title='Colour ${i+1}'>`)}`;d.querySelectorAll('.cols input').forEach(x=>x.oninput=()=>{c.colors=c.colors||[];c.colors[+x.dataset.i]=x.value;d.querySelector('.pv').innerHTML=ttDoc(spChartSVG({...chartSpec(c),w:320,h:210}))})};
    d.querySelector('.rg').value=isNew?c.rg:rg0;if(many)d.querySelector('.rg').placeholder='several ranges';d.querySelector('.ti').value=isNew?c.title||'':t0;d.querySelector('.lg').checked=c.legend!==false;d.querySelector('.xt').value=c.xt||'';d.querySelector('.yt').value=c.yt||'';d.querySelector('.by').value=isNew?c.by||'':by0;rd(d);was=same(c);if(c.xl!=null){const n=document.createElement('p');n.className='kept';n.style.cssText='max-width:270px;font-size:12px;opacity:.85';n.textContent='From an Excel file, which keeps its own look for this chart'+(c.odd?' ('+c.odd.join(', ')+')':'')+'. After a change here, the file gets it as it is drawn here.';d.querySelector('.cols').after(n)}
    d.querySelectorAll('.sp-ctypes button').forEach(b=>b.onclick=()=>{c.type=b.dataset.t;pv()});d.querySelectorAll('input:not([type=color]),select').forEach(i=>i.addEventListener('input',pv));pv()});
  function rd(d){const v=k=>d.querySelector('.'+k).value,g=v('rg').trim().toUpperCase().replace(/\$/g,''),by=v('by');
   /* the list of series stays until another range, or another way to read it, is given */
   const keep=c0.ser&&(!g||g==rg0&&by==by0);for(const k of['ser','xf','ca','tf','ta'])if(keep&&c0[k]!=null)c[k]=c0[k];else delete c[k];if(keep){delete c.rg;delete c.by}else{c.rg=g;c.by=by||undefined}
   if(keep&&v('ti')===t0)/* a title taken from a cell stays that */c.title=c0.title;else if(!isNew&&v('ti')===t0&&c0.tf!=null){c.xf=[c0.xf[c0.tf]];c.tf=0;c.title=c0.title;delete c.ta}else{c.title=v('ti');delete c.tf;delete c.ta}c.legend=d.querySelector('.lg').checked;c.xt=v('xt');c.yt=v('yt')}}
 /* ================= files ================= */
 const ttl=()=>{W.setTitle((file?file.at(-1):'Book1')+(dirty?' *':'')+' - SpreadsheetPro');q('.sp-sv').textContent=dirty?'● Unsaved':'Saved'};
 async function loadPath(p){const v=node(p);if(v==null||isDir(v))return info('Open','The file could not be read.');const e=ext(p.at(-1));
  try{let b;if(e=='ODS'||/^data:application\/vnd\.oasis\.opendocument\.spreadsheet/.test(v))b=await wprOdsRead(offBytes(v));else if(e=='XLSX'||e=='XLSM'||/^data:application\/(vnd\.openxml|zip|octet)/.test(v))b=await spFromXlsx(offBytes(v));else if(e=='CSV'||e=='TSV'||e=='TXT')b=spFromCSV(typeof v=='string'&&v.startsWith('data:')?new TextDecoder().decode(offBytes(v)):v,p.at(-1),e=='TSV'?'\t':null);else b=spFromJSON(v);
   filing=p;try{setBook(b)}finally{filing=null}file=p;dirty=false;ttl();try{recentAdd(p)}catch(x){}const l=(b.lost||[]).map(x=>x.t);if(l.length)lostAt=p;say('Opened '+p.at(-1)+(l.length?'. Not shown here: '+l.join('; '):''))}catch(err){console.warn(err);info('Open',`<b>${offEsc(p.at(-1))}</b> could not be opened: ${offEsc(err.message||err)}`)}}
 function setBook(b){lostAt=null;lostOk='';book=b;book.host=host;book._ar=b.sheets.some(s=>[...s.cells.values()].some(c=>c.of));book.sheets.forEach(s=>{s._sel=null;s._cx=null;s.fk=null});undoS=[];redoS=[];clip=null;chSel=null;book._dep=null;spRecalc(book,null);spChartsPlace(book);vers++;cfCache=null;ol.replaceChildren();showSheet(Math.min(book.active||0,book.sheets.length-1));renderTabs();ttl()}
 function confirmDiscard(next){if(!dirty)return next();dialog('SpreadsheetPro',`Save changes to <b>${offEsc(file?file.at(-1):'Book1')}</b>?`,[['Cancel'],["Don't save",()=>{dirty=false;next()}],['Save',()=>{doSave(false,next)},1]])}
 async function openDlg(){const p=await pickVfsFile('Open a spreadsheet',n=>/\.(RSHEET|XLSX|XLSM|ODS|CSV|TSV)$/i.test(n));if(!p)return;if(!dirty&&!file&&book.sheets.length==1&&!sh.cells.size)loadPath(p);else sheetApp(p)}
 /* an .xlsx about to be written: 1 when nothing of value goes missing, or the person says so; 0 cancelled; 'copy' or 'rsheet' */
 async function askLost(p){const own=spOwnLost(book),was=lostAt&&p&&pkey(lostAt)==pkey(p)?(book.lost||[]).filter(x=>x.k!='cdraw').map(x=>x.t):[],big=was.length&&book.lost.some(x=>!/^(looks|cdraw)$/.test(x.k))?was:[];if(!big.length&&(!own.length||lostOk==own.join()))return 1;
  const ul=l=>`<ul style='margin:6px 0 6px 20px'>${l.map(t=>`<li>${offEsc(t)}</li>`).join('')}</ul>`;
  return new Promise(res=>{const done=v=>()=>{if(v==1)lostOk=own.join();res(v)};const d=dialog('Save as an Excel file',`<div style='max-width:460px'>${big.length?`<b>${offEsc(p.at(-1))}</b> holds things SpreadsheetPro cannot keep. Saving over it removes them:${ul(big)}`:''}${own.length?`An Excel file saved here does not hold:${ul(own)}A .RSHEET file keeps ${big.length?'these':'everything'}.`:''}</div>`,
   [['Cancel',done(0)],[big.length?'Save over it':'Save without',done(1)],big.length?['Save a copy…',done('copy'),1]:['Save as .RSHEET…',done('rsheet'),1]]);d.addEventListener('keydown',e=>{if(e.key=='Escape')res(0)})})}
 async function doSave(as,then,name){let p=file;const e=p&&ext(p.at(-1));if(p&&e=='ODS'&&!as){p=await saveVfsDlg(p.at(-1).replace(/\.ODS$/i,'.XLSX'));if(!p)return}else if(!p||as){p=await saveVfsDlg(name||(file?file.at(-1).replace(/\.(CSV|TSV|ODS)$/i,'.XLSX').replace(/\.ODS$/i,'.XLSX'):'BOOK1.RSHEET'));if(!p)return}
  const E=ext(p.at(-1));if(!/^(RSHEET|XLSX|CSV|TSV)$/.test(E))p=[...p.slice(0,-1),p.at(-1)+'.RSHEET'];const E2=ext(p.at(-1));
  if(E2=='XLSX'){const a=await askLost(p),base=p.at(-1).replace(/\.[^.]*$/,'').slice(0,45);if(!a)return;if(a!=1)return doSave(true,then,a=='copy'?base+' - COPY.XLSX':base+'.RSHEET')}
  /* saved under another name: CELL and INFO say that one in the file too */const moved=()=>{if(!file||pkey(p)!=pkey(file)){spRecalc(book,[]);vers++;redraw()}};filing=p;moved();
  try{if(E2=='XLSX'){const blob=await spToXlsx(book);vfsWrite(p,await offDataUrl(blob));if(lostAt&&pkey(lostAt)==pkey(p))lostAt=null}else if(E2=='CSV'||E2=='TSV'){if(book.sheets.length>1&&!as&&e!==E2){}vfsWrite(p,spToCSV(sh,E2=='TSV'?'\t':','));if(book.sheets.length>1)say('Only the sheet “'+sh.name+'” was saved: CSV holds one sheet')}else vfsWrite(p,spToJSON(book))}
  catch(err){filing=null;moved();return info('Save','The file could not be saved: '+offEsc(err.message||err))}
  filing=null;file=p;dirty=false;ttl();autos.clear();try{recentAdd(p)}catch(x){}notify('Saved',pShow(p),{quiet:true});then&&then()}
 async function importCSV(){const p=await pickVfsFile('Import a CSV file into a new sheet',n=>/\.(CSV|TSV|TXT)$/i.test(n));if(!p)return;const b=spFromCSV(String(node(p)),p.at(-1));const s=b.sheets[0];begin('Import');snapBook();s.id=book.nid++;s.name=uniqueName(s.name);book.sheets.push(s);commit();showSheet(book.sheets.length-1)}
 function exportCSV(){saveOut((file?file.at(-1).replace(/\.[^.]*$/,''):'Book1')+(book.sheets.length>1?'-'+sh.name:'')+'.csv',spToCSV(sh),'text/csv')}
 async function exportXlsx(){const a=await askLost(null);if(!a)return;if(a=='rsheet')return doSave(true,null,(file?file.at(-1).replace(/\.[^.]*$/,''):'BOOK1')+'.RSHEET');const blob=await spToXlsx(book);saveOut((file?file.at(-1).replace(/\.[^.]*$/,''):'Book1')+'.xlsx',blob,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
 function newFromTemplate(){dialog('New from template',`<div class='sp-tpl'>${[['budget','💰','Monthly budget'],['invoice','🧾','Invoice'],['timetable','🗓️','Timetable'],['grades','🎓','Grade book'],['loan','🏠','Loan calculator']].map(([k,i,n])=>`<button data-k='${k}'><span>${i}</span>${n}</button>`).join('')}</div>`,[['Cancel']],d=>{d.querySelectorAll('.sp-tpl button').forEach(b=>b.onclick=()=>{d.close();const tb=spTemplate(b.dataset.k);if(!dirty&&!file&&!sh.cells.size&&book.sheets.length==1){setBook(tb);dirty=true;ttl()}else{const w=sheetApp(null,tb);w&&w.sp&&w.sp.markDirty()}})})}
 /* ================= printing and PDF ================= */
 const PAGE={Letter:[816,1056],A4:[794,1123],Legal:[816,1344]};
 function pageSetup(){const P=sh.print||{};dialog('Page setup',`<label>Paper <select class='ps'>${Object.keys(PAGE).map(k=>`<option ${P.size==k?'selected':''}>${k}</option>`).join('')}</select></label> <label><input type='radio' name='o' value='p' ${!P.land?'checked':''}> Portrait</label> <label><input type='radio' name='o' value='l' ${P.land?'checked':''}> Landscape</label><br>
<label><input type='checkbox' class='fit' ${P.fit!==false?'checked':''}> Fit all columns on one page width</label><br><label><input type='checkbox' class='gr' ${P.grid?'checked':''}> Print grid lines</label><br><label>Rows to repeat at the top of each page <input class='rep' placeholder='e.g. 1:2' value='${offEsc(P.rep||'')}' style='width:70px'></label><br><label>Print area <input class='area' placeholder='all the data' value='${offEsc(P.area||'')}' style='width:110px'></label> <button class='usesel'>Use the selection</button>`,
  [['Cancel'],['OK',d=>{begin('Page setup');snap(sh);sh.print={size:d.querySelector('.ps').value,land:d.querySelector('input[name=o]:checked').value=='l',fit:d.querySelector('.fit').checked,grid:d.querySelector('.gr').checked,rep:d.querySelector('.rep').value.trim(),area:d.querySelector('.area').value.trim().toUpperCase(),...(P.x?{x:P.x}:{})};commit({quiet:1})},1]],d=>{d.querySelector('.usesel').onclick=()=>{d.querySelector('.area').value=spRangeStr(sel.rs[0])}})}
 async function pages(){/* the sheet as page images (canvases), 2 pixels for every pixel at 96 dpi */const P=sh.print||{};let R=P.area&&spParseRange(P.area);const u=spUsed(sh);
  if(!R){if(u.r1<0&&!sh.charts.length)return[];R={r0:0,c0:0,r1:Math.max(0,u.r1),c1:Math.max(0,u.c1)};for(const ch of sh.charts){geom(sh);R.c1=Math.max(R.c1,bs(sh._cx,ch.x+ch.w));R.r1=Math.max(R.r1,bs(sh._ry,ch.y+ch.h))}}
  geom(sh);const[pw0,ph0]=PAGE[P.size||'Letter']||PAGE.Letter;const pw=P.land?ph0:pw0,ph=P.land?pw0:ph0,m=48,S=2;const rep=P.rep&&spParseRange(P.rep.includes(':')?P.rep:P.rep+':'+P.rep);
  const cw=c=>sh._cx[c+1]-sh._cx[c],rh=r=>sh._ry[r+1]-sh._ry[r];let totalW=0;for(let c=R.c0;c<=R.c1;c++)totalW+=cw(c);
  const k=P.fit!==false?Math.min(1,(pw-2*m)/Math.max(1,totalW)):1;
  const colPages=[];{let c=R.c0;while(c<=R.c1){let w=0,c1=c;while(c1<=R.c1&&(w+cw(c1))*k<=pw-2*m||c1==c){w+=cw(c1);c1++}colPages.push([c,c1-1]);c=c1}}
  const repRows=rep?Array.from({length:rep.r1-rep.r0+1},(_,i)=>rep.r0+i).filter(r=>r<R.r0||true):[];const repH=repRows.reduce((a,r)=>a+rh(r),0);
  const rowPages=[];{let r=R.r0;while(r<=R.r1){let h=rowPages.length&&repRows.length?repH:0,r1=r;while(r1<=R.r1&&((h+rh(r1))*k<=ph-2*m-20||r1==r)){h+=rh(r1);r1++}rowPages.push([r,r1-1]);r=r1}}
  const out=[];const chartImgs={};for(const ch of sh.charts){chartImgs[ch.id]=await new Promise(res=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>res(null);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(spChartSVG(chartSpec(ch)))})}
  const savedZ=zoom;zoom=1;
  try{rowPages.forEach(([ra,rb],pi)=>colPages.forEach(([ca,cb])=>{const cnv=document.createElement('canvas');cnv.width=pw*S;cnv.height=ph*S;const G=cnv.getContext('2d');G.fillStyle='#fff';G.fillRect(0,0,cnv.width,cnv.height);G.scale(S*k,S*k);
   const ox=m/k,oy=m/k;let y0=oy;const rowsHere=[];if(pi>0&&repRows.length)repRows.forEach(r=>rowsHere.push(r));for(let r=ra;r<=rb;r++)rowsHere.push(r);
   const ys={};let yy=oy;for(const r of rowsHere){ys[r]=ys[r]??yy;yy+=rh(r)}
   const Xp=c=>ox+sh._cx[c]-sh._cx[ca];
   /* draw each run of consecutive rows (repeated rows, then the page's own) */let runs=[];let cur_=null;for(const r of rowsHere){if(cur_&&r==cur_[1]+1)cur_[1]=r;else{cur_=[r,r];runs.push(cur_)}}
   let yAt=oy;for(const[a,b]of runs){const base=yAt;const Yp=r=>base+sh._ry[r]-sh._ry[a];G.save();G.beginPath();G.rect(ox-1,base-1,Xp(cb+1)-ox+2,Yp(b+1)-base+2);G.clip();paint(G,sh,a,b,ca,cb,Xp,Yp,1,{grid:!!P.grid});
    for(const ch of sh.charts){const im=chartImgs[ch.id];if(!im)continue;const cy=Yp(a)+(ch.y-sh._ry[a]);G.drawImage(im,Xp(ca)+(ch.x-sh._cx[ca]),cy,ch.w,ch.h)}G.restore();yAt=Yp(b+1)}
   G.setTransform(S,0,0,S,0,0);G.fillStyle='#666';G.font='10px Arial';G.textAlign='center';G.fillText(`${sh.name} — page ${out.length+1}`,pw/2,ph-20);out.push(cnv)}))}finally{zoom=savedZ}
  return out}
 async function savePDF(){const ps=await pages();if(!ps.length)return info('Save as PDF','There is nothing on this sheet to print.');const P=sh.print||{};const[pw0,ph0]=PAGE[P.size||'Letter']||PAGE.Letter;const pw=P.land?ph0:pw0,ph=P.land?pw0:ph0;
  savePdf((file?file.at(-1).replace(/\.[^.]*$/,''):'BOOK1')+'.PDF',pdfFromCanvases(ps,pw*.75,ph*.75))}
 async function printDlg(){const ps=await pages();if(!ps.length)return info('Print','There is nothing on this sheet to print.');const P=sh.print||{};const html=`<style>@page{size:${P.size=='A4'?'A4':P.size=='Legal'?'legal':'letter'} ${P.land?'landscape':'portrait'};margin:0}body{margin:0}img{width:100%;display:block;page-break-after:always}</style>`+ps.map(c=>`<img src='${c.toDataURL('image/png')}'>`).join('');
  if(typeof wpPrint=='function'&&wpPrint(W,html,{size:P.size||'Letter',land:!!P.land,title:file?file.at(-1):'Book1'}))return;
  try{const fr=document.createElement('iframe');fr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';fr.srcdoc=ttDoc(html);document.body.appendChild(fr);fr.onload=()=>{setTimeout(()=>{try{fr.contentWindow.print()}catch(e){}setTimeout(()=>fr.remove(),60000)},300)}}catch(e){info('Print','Printing is not available.')}}
 /* ================= toolbar, status, menus ================= */
 function status(m){if(m)q('.sp-st').textContent=m;else q('.sp-st').textContent=edit?(edit.mode=='enter'?'Enter':'Edit'):painter?'Format painter: click or select cells':clip&&!clip.done?(clip.cut?'Select where to move to, then press Enter or Ctrl+V':'Select where to paste, then press Ctrl+V'):spKeptMsg(cellAt(sel.r,sel.c),book.names)||linkTip(linkAt(sel.r,sel.c),1)||tables.tip()||'Ready';
  let n=0,cnt=0,sum=0,mn=Infinity,mx=-Infinity;for(const gr of sel.rs){if(gr.r0==gr.r1&&gr.c0==gr.c1&&sel.rs.length==1)break;eachIn(sh,gr,(cl,r)=>{if(sh.hid[r]||(sh._fh||{})[r])return;/* the rows in view, as SUBTOTAL and Excel's own line */const v=spVal(cl);if(v!=null&&v!==''){cnt++}if(typeof v=='number'){n++;sum+=v;mn=Math.min(mn,v);mx=Math.max(mx,v)}})}
  const nf=cur().nf;q('.sp-agg').textContent=n?`Average: ${SPE.fmtValue(sum/n,nf)}   Count: ${cnt}   Sum: ${SPE.fmtValue(sum,nf)}   Min: ${SPE.fmtValue(mn,nf)}   Max: ${SPE.fmtValue(mx,nf)}`:cnt>1?`Count: ${cnt}`:''}
 let sayT=0;function say(m){q('.sp-st').textContent=m;clearTimeout(sayT);sayT=setTimeout(()=>status(),3500)}
 function updTb(){const st=cur();qa('.wp-tb button[data-a]').forEach(b=>{const a=b.dataset.a;b.classList.toggle('on',a=='b'&&!!st.b||a=='i'&&!!st.i||a=='u'&&!!st.u||a=='s'&&!!st.s||a=='al'&&st.ha=='left'||a=='ac'&&st.ha=='center'||a=='ar'&&st.ha=='right'||a=='wrap'&&!!st.wrap||a=='merge'&&!!mergeAt(sel.r,sel.c)||a=='paint'&&!!painter||a=='flt'&&!!sh.filter)});
  const ff=q('.sp-ff');ff.value=st.font||'Calibri';q('.sp-fs').value=String(st.sz||11);const nf=st.nf||'';const o=SP_NF.find(x=>x[1]==nf);q('.sp-nf').value=o?o[0]:nf?'*':'General'}
 const decs=nf=>{const m=/\.([0#]+)/.exec(nf||'');return m?m[1].length:0};
 function chDec(d){const v=spVal(cellAt(sel.r,sel.c));styleSel('Decimals',st=>{let nf=st.nf||'';if(!nf||nf=='General'){const t=typeof v=='number'?String(v):'0';const k=(t.split('.')[1]||'').length;nf='0'+(k?'.'+'0'.repeat(k):'')}const k=Math.max(0,decs(nf)+d);const re=/(\d|#)(\.[0#]+)?(?=[^0#.]*($|;|%|E|_|\)|"))/g;
   nf=nf.split(';').map(part=>part.replace(/0(\.[0#]+)?(?![0#])/, '0'+(k?'.'+'0'.repeat(k):''))).join(';');return{...st,nf}})}
 const act={b:()=>tgl('b'),i:()=>tgl('i'),u:()=>tgl('u'),s:()=>tgl('s'),
  fc:()=>X.color('Text colour',cur().fc||'#c00000',c=>{q('.sp-sw').style.background=c||'#000';setSt('Text colour',{fc:c||undefined})},'Automatic'),
  bg:()=>X.color('Fill colour',cur().bg||'#ffff00',c=>{q('.sp-sw2').style.background=c||'transparent';setSt('Fill colour',{bg:c||undefined})},'No fill'),
  bd:()=>{const b=q('[data-a=bd]').getBoundingClientRect();X.popMenu([['All borders','',()=>borders('all')],['Outside borders','',()=>borders('outside')],['Thick outside borders','',()=>borders('thick outside')],['Bottom border','',()=>borders('bottom')],['Top border','',()=>borders('top')],['Double bottom border','',()=>borders('double bottom')],['No border','',()=>borders('none')]],b.left,b.bottom)},
  al:()=>setSt('Align left',{ha:cur().ha=='left'?undefined:'left'}),ac:()=>setSt('Centre',{ha:cur().ha=='center'?undefined:'center'}),ar:()=>setSt('Align right',{ha:cur().ha=='right'?undefined:'right'}),
  wrap:()=>setSt('Wrap text',{wrap:cur().wrap?undefined:1}),merge:()=>mergeSel(true),
  cur:()=>setSt('Currency',{nf:'$#,##0.00'}),pct:()=>setSt('Percent',{nf:'0%'}),com:()=>setSt('Comma',{nf:'#,##0.00'}),dp:()=>chDec(1),dm:()=>chDec(-1),
  paint:()=>{painter=painter?null:{...cur()};updTb();status()},sum:autoSum,sa:()=>quickSort(1),sz:()=>quickSort(-1),flt:toggleFilter,chart:()=>chartDlg(),undo,redo};
 qa('.wp-tb button[data-a]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(edit&&!commitEdit(0,0))return;act[b.dataset.a]();sc.focus({preventScroll:true})}});
 q('.sp-ff').onchange=e=>{setSt('Font',{font:e.target.value=='Calibri'?undefined:e.target.value});sc.focus()};q('.sp-fs').onchange=e=>{setSt('Font size',{sz:+e.target.value==11?undefined:+e.target.value});sc.focus()};
 q('.sp-nf').onchange=e=>{const v=e.target.value;if(v=='*'){fmtDlg();updTb();return}const o=SP_NF.find(x=>x[0]==v);setSt('Number format',{nf:o[1]||undefined});sc.focus()};
 q('.sp-zr').oninput=e=>setZoom(+e.target.value/100);
 function setZoom(z){const r=sel.r,c=sel.c;zoom=Math.max(.5,Math.min(2,z));q('.sp-zr').value=Math.round(zoom*100);q('.sp-zt').textContent=Math.round(zoom*100)+'%';sizeSpacer();scrollInto(r,c);ol.querySelectorAll('.sp-ch').forEach(x=>x.dataset.k='');redraw()}
 gw.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();setZoom(zoom+(e.deltaY<0?.1:-.1))}},{passive:false});
 function freeze(r,c){begin('Freeze panes');snap(sh);sh.freeze={r,c};sc.scrollTop=0;sc.scrollLeft=0;commit({quiet:1})}
 const tblMenu=all=>{const t=tables.here();return[['Table…','Ctrl+T',tables.dlg],['Total row','',tables.totals,!!t&&!!t.tot,!t],['New table row below','',()=>tables.addRow(t),false,!t],['Table to plain cells','',()=>tables.plain(),false,!t]]};
 const MENUS=()=>({
  File:[['New','Ctrl+N',()=>sheetApp()],['New from template…','',newFromTemplate],['Open…','Ctrl+O',openDlg],['Save','Ctrl+S',()=>doSave()],['Save as… (.RSHEET, .XLSX, .CSV)','F12',()=>doSave(true)],'-',['Import CSV into a new sheet…','',importCSV],['Export this sheet as CSV…','',exportCSV],['Export as Excel workbook (.xlsx)…','',exportXlsx],'-',['Page setup…','',pageSetup],['Print…','Ctrl+P',printDlg],['Save as PDF…','',savePDF],'-',['Close','Ctrl+W',()=>W.close()]],
  Edit:[['Undo'+(undoS.length?' '+undoS.at(-1).label.toLowerCase():''),'Ctrl+Z',undo,false,!undoS.length],['Redo','Ctrl+Y',redo,false,!redoS.length],'-',['Cut','Ctrl+X',()=>copySel(true)],['Copy','Ctrl+C',()=>copySel(false)],['Paste','Ctrl+V',()=>pasteMenu('all')],['Paste values only','',()=>pasteMenu('values')],['Paste formats only','',()=>pasteMenu('formats')],['Paste formulas only','',()=>pasteMenu('formulas')],['Paste transposed','',()=>pasteMenu('all',true),false,!clip],['Paste special…','Ctrl+Alt+V',pasteSpecial],'-',['Fill down','Ctrl+D',()=>fillDir('down')],['Fill right','Ctrl+R',()=>fillDir('right')],['Clear contents','Delete',()=>clearSel('c')],['Clear formats','',()=>clearSel('f')],['Clear all','',()=>clearSel('a')],['Delete cells…','Ctrl+-',delDlg],'-',['Select all','Ctrl+A',selAll],['Find…','Ctrl+F',()=>findDlg(false)],['Replace…','Ctrl+H',()=>findDlg(true)],['Go to…','Ctrl+G',gotoDlg]],
  View:[['Formula bar','',()=>{showBar=!showBar;q('.sp-fb').style.display=showBar?'':'none'},showBar],['Grid lines','',()=>{begin('Grid lines');snap(sh);sh.grid=sh.grid===false;commit({quiet:1})},sh.grid!==false],['Show formulas','Ctrl+`',()=>{showF=!showF;redraw()},showF],'-',['Freeze panes (above and left of the selected cell)','',()=>freeze(sel.r,sel.c)],['Freeze top row','',()=>freeze(1,0)],['Freeze first column','',()=>freeze(0,1)],['Unfreeze panes','',()=>freeze(0,0),false,!sh.freeze.r&&!sh.freeze.c],'-',...[50,75,100,125,150,200].map(z=>['Zoom '+z+'%','',()=>setZoom(z/100),Math.round(zoom*100)==z]),'-',['Show Notey, the assistant','',()=>notey&&notey.show(!notey.visible()),notey&&notey.visible()]],
  Insert:[['Cells…','Ctrl+Shift++',insDlg],['Rows','',()=>insRC('r',1)],['Columns','',()=>insRC('c',1)],['Sheet','Shift+F11',()=>addSheet(book.sheets.indexOf(sh)+1)],'-',['Table…','Ctrl+T',tables.dlg],['Chart…','',()=>chartDlg()],['Function…','Shift+F3',funcDlg],['Comment…','Shift+F2',commentDlg],['Link…','Ctrl+K',linkDlg],linkAt(sel.r,sel.c)?['Open link','',()=>linkOpen(sel.r,sel.c)]:null,['Name…','Ctrl+F3',nameDlg],'-',['Today\'s date','Ctrl+;',()=>stamp('date')],['The time now','Ctrl+Shift+:',()=>stamp('time')]],
  Format:[['Cells…','Ctrl+1',fmtDlg],['Cell styles…','',styleDlg],'-',['Bold','Ctrl+B',()=>tgl('b')],['Italic','Ctrl+I',()=>tgl('i')],['Underline','Ctrl+U',()=>tgl('u')],['Strikethrough','Ctrl+5',()=>tgl('s')],'-',...SP_NF.slice(0,8).map(([n,c])=>[n,'',()=>setSt('Number format',{nf:c||undefined}),(cur().nf||'')==c]),['More decimals','',()=>chDec(1)],['Fewer decimals','',()=>chDec(-1)],'-',['Row height…','',()=>sizeDlg('r')],['Column width…','',()=>sizeDlg('c')],['Autofit column width','',()=>autofit('c')],['Autofit row height','',()=>autofit('r')],['Hide rows','Ctrl+9',()=>hideRC('r',true)],['Unhide rows','',()=>hideRC('r',false)],['Hide columns','Ctrl+0',()=>hideRC('c',true)],['Unhide columns','',()=>hideRC('c',false)],'-',['Merge and centre','',()=>mergeSel(true),!!mergeAt(sel.r,sel.c)],['Wrap text','',act.wrap,!!cur().wrap],'-',['Conditional formatting…','',cfDlg],['Format painter','',act.paint,!!painter]],
  Data:[['Sort A to Z','',()=>quickSort(1)],['Sort Z to A','',()=>quickSort(-1)],['Sort…','',sortDlg],'-',['AutoFilter','Ctrl+Shift+L',toggleFilter,tables.here()?!!tables.here().flt:!!sh.filter],['Clear all filters','',()=>{const l=spFiltersOf(sh);if(!l.length)return;begin('Filter');snap(sh);for(const F of l)F.cr={};commit()},false,!spFiltersOf(sh).length],'-',...tblMenu(1),'-',['Data validation…','',dvDlg],['Remove duplicates','',removeDups],['Text to columns…','',textToCols],'-',['Recalculate now','F9',()=>{book._dep=null;spRecalc(book,null);vers++;cfCache=null;redraw()}]],
  Tools:[['Insert function…','Shift+F3',funcDlg],['Names…','Ctrl+F3',nameDlg],['Check for errors','',errCheck],'-',['Statistics of this workbook…','',statsDlg]],
  Help:[['Ask Notey…','',()=>notey&&notey.ask()],['Functions…','',funcDlg],['Keyboard shortcuts','',()=>info('Keyboard shortcuts',`<table class='wp-stt'>${[['Arrows, Tab, Enter','Move'],['Shift + arrows','Select'],['Ctrl + arrows','To the edge of the data'],['Ctrl+Home / End','To A1 / the last cell'],['F2','Edit the cell'],['Esc','Cancel the edit'],['Alt+Enter','New line in a cell'],['Ctrl+Enter','The entry in every selected cell'],['F4','$ in a reference'],['Ctrl+C / X / V','Copy / cut / paste'],['Ctrl+Z / Y','Undo / redo'],['Ctrl+D / R','Fill down / right'],['Ctrl+B / I / U','Bold / italic / underline'],['Ctrl+1','Format cells'],['Ctrl+; / Ctrl+:','Date / time'],['Alt+=','AutoSum'],['Ctrl+F / H','Find / replace'],['Ctrl+G','Go to'],['Ctrl+K','Link'],['Ctrl+Space / Shift+Space','Select the column / row'],['Ctrl+`','Show formulas'],['F9','Recalculate'],['Ctrl+PageUp / PageDown','The sheet before / the next'],['Shift+F11','New sheet'],['Alt+O, H, R','Rename the sheet'],['Shift+F2','Comment'],['Shift+F3','Insert function'],['Ctrl+F3','Names'],['Ctrl+9 / 0','Hide rows / columns'],['Ctrl+T','Make a table, or change it'],['Tab in a table\'s last cell','A new row'],['Alt+↓','On a heading with ▾: sort and filter. On a table\'s total: choose which'],['Ctrl+Shift+L','Filter'],['Ctrl+Shift+# / ~','Date / general format'],['Ctrl+Alt+V','Paste special'],['F12','Save as'],['Ctrl+W','Close']].map(([a,b])=>`<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`)],['About SpreadsheetPro','',()=>info('SpreadsheetPro 1.0',`The spreadsheet of Rudolf OS ${offEsc(typeof RVER!='undefined'?RVER:'')}, a companion to WordPro and PresentPro. ${Object.keys(SPE.F).length} functions, charts, conditional formatting, and Excel files.`)]]});
 function errCheck(){const errs=[];for(const s of book.sheets)for(const[k,cl]of s.cells){const v=spVal(cl);if(SPE.isE(v))errs.push([s,k,v.e])}if(!errs.length)return info('Check for errors','No cell shows an error.');
  dialog('Check for errors',`<div style='max-height:260px;overflow:auto'>${errs.slice(0,200).map(([s,k,e],i)=>`<div><a href='#' data-i='${i}'>${offEsc(s.name)}!${SPE.a1(...spRC(k))}</a> ${e} <span style='color:#666'>${offEsc({'#DIV/0!':'a division by zero','#REF!':'a reference to a cell that was deleted','#NAME?':'an unknown function or name','#VALUE!':'text where a number is needed','#N/A':'a value that was not found','#NUM!':'a number out of range','#CIRCULAR!':'the formula depends on its own result','#SPILL!':'a result with something in its way','#CALC!':'an empty result'}[e]||'')}</span></div>`).join('')}</div>`,[['Close']],d=>d.querySelectorAll('a').forEach(a=>a.onclick=ev=>{ev.preventDefault();const[s,k]=errs[+a.dataset.i];showSheet(book.sheets.indexOf(s));const[r,c]=spRC(k);select(r,c);scrollInto(r,c)}))}
 function statsDlg(){let cells=0,f=0;for(const s of book.sheets){cells+=s.cells.size;for(const c of s.cells.values())if(c.f!=null)f++}info('Statistics',`Sheets: ${book.sheets.length}<br>Cells with something: ${cells.toLocaleString()}<br>Formulas: ${f.toLocaleString()}<br>Charts: ${book.sheets.reduce((a,s)=>a+s.charts.length,0)}<br>Names: ${Object.keys(book.names).length}`)}
 /* ================= start ================= */
 /* ================= Notey: what he knows about spreadsheets ================= */
 const ERRX={'#DIV/0!':'a number is divided by zero (or by an empty cell)','#REF!':'the formula points to cells that were deleted','#NAME?':'a function or name is misspelled, or text is missing its quotation marks','#VALUE!':'text is used where a number is needed','#N/A':'a lookup did not find the value','#NUM!':'a number is out of range (such as the square root of a negative number)','#CIRCULAR!':'the formula depends on its own result','#NULL!':'two ranges that do not meet','#SPILL!':'the result fills several cells and something is in the way','#CALC!':'there is nothing to show: no row matches, the list is empty, or a LAMBDA is not given its values'};
 const goCell=(s_,r,c)=>{if(s_!==sh)showSheet(book.sheets.indexOf(s_));select(r,c);scrollInto(r,c);sc.focus({preventScroll:true})};
 function explain(){const cl=cellAt(sel.r,sel.c),a=SPE.a1(sel.r,sel.c);if(!cl||(cl.f==null&&(cl.v==null||cl.v===''))){notey.say(`<b>${a}</b> is empty. Type a number, some text, or a formula starting with =.`,[['OK',notey.hide]]);return}
  if(cl.f==null&&(cl.sp||cl.of)){notey.say(`<b>${a}</b> shows <b>${offEsc(spText(cl))}</b>. ${offEsc(spKeptMsg(cl,book.names))}`,[['OK',notey.hide]]);return}
  if(cl.f==null){const v=cl.v,t=typeof v=='number'?(cl.st&&/[yd]/i.test(cl.st.nf||'')?'a date':'a number'):typeof v=='boolean'?'TRUE or FALSE':'text';notey.say(`<b>${a}</b> holds ${t}: <b>${offEsc(spText(cl))}</b>${typeof v=='string'&&/^-?[\d,]+(\.\d+)?$/.test(v.trim())?'<br>It looks like a number but is stored as text, so sums leave it out.':''}`,[['OK',notey.hide]]);return}
  let ast=null;try{ast=SPE.parse(cl.f.slice(1))}catch(e){}const fns=new Set(),refs=[];const walk=n=>{if(!n||typeof n!='object')return;if(n.t=='fn')fns.add(n.f);if(n.t=='ref'||n.t=='rng')refs.push(n);(n.args||[]).forEach(walk);walk(n.l);walk(n.r);if(n.a&&typeof n.a=='object')walk(n.a)};walk(ast);
  const parts=[...fns].map(f=>`<li><b>${f}</b>: ${offEsc((SPE.D[f]||'').split(':').slice(1).join(':').trim()||'a function')}</li>`);
  refs.slice(0,4).forEach(n=>{const g=spParseRange(n.t=='ref'?n.a:n.a+':'+n.b);const s_=n.sheet?book.sheets.find(x=>x.name.toUpperCase()==n.sheet.toUpperCase()):sh;if(!g||!s_)return;let cnt=0,num=0,sum=0;if((g.r1-g.r0+1)*(g.c1-g.c0+1)<=20000)for(let r=g.r0;r<=g.r1;r++)for(let c=g.c0;c<=g.c1;c++){const v=spVal(s_.cells.get(spK(r,c)));if(v!=null&&v!=='')cnt++;if(typeof v=='number'){num++;sum+=v}}
   parts.push(`<li><b>${offEsc((n.sheet?n.sheet+'!':'')+spRangeStr(g))}</b>: ${g.r0==g.r1&&g.c0==g.c1?(cnt?'holds '+offEsc(spText(s_.cells.get(spK(g.r0,g.c0)))):'is empty'):`${(g.r1-g.r0+1)*(g.c1-g.c0+1)} cells, ${num} with numbers${num?', adding up to '+SPE.fmtValue(sum):''}`}</li>`)});
  const v=spVal(cl);const kept=spKeptMsg(cl,book.names);const res=kept?offEsc(kept):SPE.isE(v)?`It shows <b>${v.e}</b> because ${ERRX[v.e]||'of an error'}.`:`The result is <b>${offEsc(spText(cl))}</b>.`;
  notey.say(`<b>${a}</b>: <code>${offEsc(cl.f)}</code><ul style='margin:4px 0;padding-left:18px'>${parts.join('')}</ul>${res}`,[['Insert a function…',()=>{notey.hide();funcDlg()}],['Thanks!',notey.hide]])}
 function spScan(){const F=[];const errs=[],txtNum=[],hashes=new Set(),emptyRefs=[];
  for(const s_ of book.sheets)for(const[k,cl]of s_.cells){const v=spVal(cl);const[r,c]=spRC(k);if(SPE.isE(v))errs.push([s_,r,c,v.e]);else if(cl.f==null&&!cl.sp&&typeof v=='string'&&/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(v.trim())&&!(cl.st&&/@/.test(cl.st.nf||'')))txtNum.push([s_,r,c])}
  if(errs.length){const e=errs[0];const fixable=errs.filter(x=>book.sheets.includes(x[0])&&(x[0].cells.get(spK(x[1],x[2]))||{}).f!=null&&!/^=IFERROR\(/i.test(x[0].cells.get(spK(x[1],x[2])).f));
   F.push({k:'err',msg:`${errs.length==1?'A cell shows':errs.length+' cells show'} an error. <b>${offEsc(e[0].name)}!${SPE.a1(e[1],e[2])}</b> shows <b>${e[3]}</b> because ${ERRX[e[3]]||'of an error'}.`,fix:fixable.length&&/DIV|N\/A/.test(e[3])?'Show a blank instead':null,run:()=>{begin('IFERROR');let n=0;for(const[s_,r,c,ee]of fixable){if(!/DIV|N\/A/.test(ee))continue;const cl=s_.cells.get(spK(r,c));setCell(s_,r,c,{...cl,f:'=IFERROR('+cl.f.slice(1)+',"")',ast:undefined,kp:undefined,val:undefined});n++}commit();return n},show:()=>goCell(e[0],e[1],e[2])})}
  if(txtNum.length){const e=txtNum[0];F.push({k:'textnum',msg:`${txtNum.length==1?'A number is':txtNum.length+' numbers are'} stored as text (such as <b>${SPE.a1(e[1],e[2])}</b>), so sums and charts leave ${txtNum.length==1?'it':'them'} out.`,fix:'Make them numbers',run:()=>{begin('Text to numbers');for(const[s_,r,c]of txtNum){const cl=s_.cells.get(spK(r,c));setCell(s_,r,c,{...cl,v:+String(cl.v).replace(/,/g,'')})}commit();return txtNum.length},show:()=>goCell(e[0],e[1],e[2])})}
  /* a formula unlike the ones above and below it in its column */
  for(const s_ of book.sheets){const rel=new Map();for(const[k,cl]of s_.cells)if(cl.f!=null){const[r,c]=spRC(k);rel.set(k,SPE.copyFormula(cl.f,50000-r,350-c))}
   let found=null;for(const[k,f]of rel){const[r,c]=spRC(k);const up=rel.get(spK(r-1,c)),dn=rel.get(spK(r+1,c));if(up&&dn&&up==dn&&f!=up&&!/#REF/.test(up)){found=[r,c,SPE.copyFormula(up,r-50000,c-350)];break}}
   if(found){const[r,c,nf]=found;F.push({k:'odd',msg:`The formula in <b>${offEsc(s_.name)}!${SPE.a1(r,c)}</b> is different from the ones above and below it. Is that on purpose?`,fix:'Make it match',run:()=>{begin('Fix formula');const cl=s_.cells.get(spK(r,c));setCell(s_,r,c,{...cl,f:nf,ast:undefined});commit();return 1},show:()=>goCell(s_,r,c)});break}}
  /* a SUM that stops before the numbers do */
  for(const s_ of book.sheets){let hit=null;for(const[k,cl]of s_.cells){if(cl.f==null)continue;const m=/^=SUM\(([A-Z]{1,3})(\d+):([A-Z]{1,3})(\d+)\)$/.exec(cl.f);if(!m||m[1]!=m[3])continue;const[r,c]=spRC(k);const col=SPE.colNum(m[1]),end=+m[4]-1;if(col!=c||end>=r-1)continue;let ok=true;for(let rr=end+1;rr<r;rr++)if(typeof spVal(s_.cells.get(spK(rr,c)))!='number'){ok=false;break}if(ok){hit=[r,c,m];break}}
   if(hit){const[r,c,m]=hit;F.push({k:'sumshort',msg:`The total in <b>${SPE.a1(r,c)}</b> adds up to row ${m[4]}, but there are numbers down to row ${r}. They are left out.`,fix:'Include them',run:()=>{begin('Fix total');const cl=s_.cells.get(spK(r,c));setCell(s_,r,c,{...cl,f:`=SUM(${m[1]}${m[2]}:${m[1]}${r})`,ast:undefined});commit();return 1},show:()=>goCell(s_,r,c)});break}}
  /* numbers too wide for their column (#####) */
  geom(sh);mctx.font=fontOf({});for(const[k,cl]of sh.cells){const v=spVal(cl);if(typeof v!='number')continue;const[r,c]=spRC(k);if(r>2000)continue;mctx.font=fontOf(cl.st);const w=(sh._cx[c+1]-sh._cx[c])*zoom;if(w>0&&mctx.measureText(spText(cl)).width>w-6*zoom)hashes.add(c)}
  if(hashes.size){const cs=[...hashes].slice(0,20);F.push({k:'hash',msg:`Some numbers are too wide for their column and show as <b>#####</b> (column${cs.length>1?'s':''} ${cs.map(SPE.colName).join(', ')}).`,fix:'Widen the columns',run:()=>{begin('Autofit');snap(sh);for(const c of cs){let w=0;for(const[k,cl]of sh.cells)if(k%SPM==c){mctx.font=fontOf(cl.st);w=Math.max(w,mctx.measureText(spText(cl)).width/zoom)}sh.cw[c]=Math.min(600,Math.ceil(w+12))}commit();return cs.length}})}
  /* a long table with headings that scroll away */
  const u=spUsed(sh);if(u.r1>=40&&!sh.freeze.r){const R=region();if(R.r1-R.r0>=30&&looksHeader(R)&&R.r0<10)F.push({k:'freeze',tip:true,msg:`This table is ${R.r1-R.r0} rows long. Freezing its headings keeps them in view as you scroll.`,fix:'Freeze the headings',run:()=>{freeze(R.r0+1,0);return 1}})}
  return F}
 function spAuto(ok){const L=lastChange;if(!L||L.sheet!==sh)return null;const r=sel.r,c=sel.c;
  /* the cell just typed shows an error */for(const[s_,k]of L.cells||[]){const cl=s_.cells.get(k);const v=spVal(cl);if(SPE.isE(v)&&ok('err1')){const[rr,cc]=spRC(k);return{k:'err1',msg:`<b>${SPE.a1(rr,cc)}</b> shows <b>${v.e}</b>: ${ERRX[v.e]||'there is an error in the formula'}.`,show:()=>{goCell(s_,rr,cc);explain()},fix:null}}}
  /* a column of numbers with no total under it */const col=[];for(let rr=Math.max(0,r-1);rr>=0;rr--){const v=spVal(cellAt(rr,c));if(typeof v=='number'&&!(cellAt(rr,c)||{}).f)col.push(rr);else break}
  if(col.length>=5&&!cellAt(r,c)&&ok('sum'))return{k:'sum',msg:`That’s ${col.length} numbers in a column. Want a total under them?`,fix:'Add a total',run:()=>{begin('AutoSum');setCell(sh,r,c,{f:`=SUM(${SPE.a1(col.at(-1),c)}:${SPE.a1(col[0],c)})`,st:(cellAt(col[0],c)||{}).st});commit();return 1}};
  /* a table with headings and numbers, and no chart yet */const R=region();if(!sh.charts.length&&R.r1-R.r0>=3&&R.c1>R.c0&&looksHeader(R)&&ok('chart')){let nums=0;for(let rr=R.r0+1;rr<=R.r1;rr++)for(let cc=R.c0;cc<=R.c1;cc++)if(typeof spVal(cellAt(rr,cc))=='number')nums++;
   if(nums>=4)return{k:'chart',msg:'This looks like a table of numbers with headings. A chart could show it at a glance.',fix:'Make a chart',run:()=>{sel.rs=[{...R}];chartDlg();return 0}}}
  return null}
 notey=W.notey=offNotey(W,X,{app:'SpreadsheetPro',check:'✍️ Check my spreadsheet',example:'how do I sort a column?',tryWords:'“chart”, “sort”, “total”, “freeze” or a function such as “average”',
  kb:SP_FAQ.map(([k,t,h])=>[k,`<b>${t}</b><br>${h}`,{chart:()=>chartDlg(),sort:sortDlg,filter:toggleFilter,format:fmtDlg,colour:cfDlg,freeze:()=>freeze(sel.r,sel.c),print:pageSetup,template:newFromTemplate,vlookup:funcDlg,functions:funcDlg,formula:funcDlg,merge:()=>mergeSel(true),sheet:()=>addSheet(),table:()=>tables.dlg()}[Object.keys({table:1,chart:1,sort:1,filter:1,format:1,colour:1,freeze:1,print:1,template:1,vlookup:1,functions:1,formula:1,merge:1,sheet:1}).find(x=>k.split(' ')[0]==x)]||null]),
  find:w=>spfnFind(w.join(' '),3).map(n=>[`<b>${n}</b>: ${offEsc((SPE.D[n]||'').split(':').slice(1).join(':').trim())}`,'Use it',()=>{if(edit)cancelEdit();startEdit('='+n+'(','edit');hintUpd()}]),
  tips:['Type <b>=</b> and click cells to build a formula; <b>F4</b> adds $ signs so the reference stays put when copied.','Double-click the small square at the corner of the selection to fill a formula down as far as the data goes.','<b>Ctrl+;</b> puts in today’s date, <b>Ctrl+Shift+:</b> the time.','Select numbers and look at the status bar: it shows their sum, average, count, smallest and largest.','<b>Alt+=</b> adds up the numbers above the cell.','<b>Ctrl+Arrow</b> jumps to the end of your data; add <b>Shift</b> to select on the way.','Right-click a sheet tab to give it a colour, or drag it to move it.','<b>Data › AutoFilter</b> puts a ▾ on each heading to show only the rows you want.','Copy a range here and paste it in WordPro or PresentPro: it becomes a table there.','Right-click a chart to copy it with its data for PresentPro.','<b>Format › Conditional formatting</b> can colour the highest values, or add data bars.','<b>Ctrl+`</b> shows every formula instead of its result.'],
  scan:spScan,auto:spAuto,empty:()=>!book.sheets.some(s_=>s_.cells.size),templates:newFromTemplate,save:()=>doSave(),nothing:'This spreadsheet is still empty. Type something in, or start from a template!',
  summary:()=>{let c=0,f=0;for(const s_ of book.sheets){c+=s_.cells.size;for(const x of s_.cells.values())if(x.f!=null)f++}return`<b>${c}</b> cells · <b>${f}</b> formulas · <b>${book.sheets.length}</b> sheet${book.sheets.length>1?'s':''}`},
  menu:[['🔍 Explain this cell',explain],['📊 Chart this table',()=>chartDlg()],['📄 Start from a template',newFromTemplate]],
  greet:['Hi! I’m <b>Notey</b>. Starting a new spreadsheet? I can set one up from a template, or explain any formula you write.','Hi! I’m <b>Notey</b>. I’ll keep an eye out for errors and things that could be easier. Click me any time.']});
 lastCount=countCells();
 const autos=offAutosave('SpreadsheetPro',W,()=>({dirty,name:file?file.at(-1):'Book1',data:()=>spToJSON(book)}));
 const oc2=W.onclose;W.onclose=()=>{if(dirty&&!W.__force){confirmDiscard(()=>{W.__force=1;W.close()});return false}return oc2?oc2():undefined};
 offCloseKey(W);
 W.sp={get book(){return book},get sheet(){return sh},get sel(){return sel},select:(a,ext_)=>{const R=spParseRange(a);if(R){sel.rs=[R];sel.r=R.r0;sel.c=R.c0;sel.ar=R.r0;sel.ac=R.c0;afterSel()}},type:(a,t)=>{cancelEdit();goTo(a);startEdit(t,'enter');commitEdit(0,0)},
  value:(a,s)=>{const p=SPE.parseA1(a);const S=s?book.sheets.find(x=>x.name==s):sh;return spVal(S.cells.get(spK(p.r,p.c)))},text:(a)=>{const p=SPE.parseA1(a);return spText(cellAt(p.r,p.c))},cell:a=>{const p=SPE.parseA1(a);return cellAt(p.r,p.c)},
  undo,redo,copy:()=>copySel(false),cut:()=>copySel(true),paste:w=>pasteClip(w||'all'),fill:(a,b,d)=>doFill(spParseRange(a),spParseRange(b),d),insRC,sortRange:(a,keys,h)=>sortRange(spParseRange(a),keys,h),toggleFilter,filter:(c,vals)=>{begin('Filter');snap(sh);sh.filter.cr[c]=vals;commit()},
  chart:o=>{begin('Insert chart');snap(sh);const c={id:Date.now()%1e9,type:'column',x:300,y:20,w:400,h:260,legend:true,...o};sh.charts.push(c);commit();return c},chartSpec:c=>chartSpec(c),addSheet,showSheet,renameSheet:(i,n)=>renameSheet(i,n),setBook,doSave,loadPath,
  style:(o)=>setSt('Style',o),cf:R=>{begin('CF');snap(sh);sh.cf.push(R);commit()},dv:R=>{begin('DV');snap(sh);sh.dv.push(R);commit()},merge:()=>mergeSel(true),freeze,setZoom,pages,draw,markDirty:()=>{dirty=true;ttl()},
  get dirty(){return dirty},get file(){return file},get zoom(){return zoom},key:(k,o)=>sc.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...(o||{})})),
  get editing(){return!!edit},editor:()=>ed,bar:()=>fx,colAtX,rowAtY,Xc,Yr,get clip(){return clip},fmtDlg,cfDlg,dvDlg,sortDlg,findDlg,chartDlg,pageSetup,newFromTemplate,commentDlg,funcDlg,nameDlg,linkDlg,linkOpen,linkAt,savePDF,printDlg,exportXlsx,insCells,hideRC,filterPop,tables};
 ttl();setTimeout(()=>{resize();showSheet(book.active||0);sc.focus({preventScroll:true})},0);
 if(path)setTimeout(()=>loadPath(path),0);else if(!seedBook)setTimeout(()=>offRecover('SpreadsheetPro',X,(data,name)=>{try{setBook(spFromJSON(data));dirty=true;ttl();say('Recovered '+name)}catch(e){}}),400);
 if(seedBook){spRecalc(book,null)}
 return W}

LAZY_DONE.sheet=1;
