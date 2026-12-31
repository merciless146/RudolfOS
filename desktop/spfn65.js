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
