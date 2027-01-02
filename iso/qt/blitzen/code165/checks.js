// The checks of jobs.py's jobs: node checks.js ID TREE -> exit 0 right, 1 wrong. Never shown to a model; run with no network.
const vm=require('vm'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const [,,id,T]=process.argv,rd=f=>fs.readFileSync(path.join(T,f),'utf8');
const ok=(c,w)=>{if(!c){console.log('wrong: '+w);process.exit(1)}};
// a desktop script loaded by itself: what it misses while loading is stood in for
function load(f,more){const mk=()=>{const p=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k===Symbol.iterator?function*(){}:k==='then'?undefined:p,apply:()=>p,construct:()=>p,set:()=>true});return p},
 stub=mk(),add={};for(let i=0;i<80;i++){const k=vm.createContext({...add,console,setTimeout:()=>0,setInterval:()=>0,clearTimeout(){},URL,TextEncoder,...more});
 try{vm.runInContext(rd(f),k,{timeout:5000});return e=>vm.runInContext(e,k,{timeout:5000})}catch(e){const m=/^(\S+) is not defined/.exec(e.message);if(!m){ok(0,f+' does not load: '+e.message)}add[m[1]]=stub}}ok(0,'does not load')}
const flat=s=>s.replace(/\s+/g,' ');
function gcc(src,args,run){const d=fs.mkdtempSync(path.join(os.tmpdir(),'c165-')),c=d+'/t.c';fs.writeFileSync(c,src);
 const r=cp.spawnSync('gcc',['-o',d+'/t',c,...args],{encoding:'utf8'});ok(r.status===0,'does not compile: '+(r.stderr||'').slice(0,600));if(!run)return'';
 const x=cp.spawnSync(d+'/t',[],{encoding:'utf8',timeout:5000});ok(x.status===0,'the program ended with '+x.status);return x.stdout}
// a C function's whole text, by its braces
function cfun(s,head){const a=s.indexOf(head);ok(a>=0,head+' is not there');let i=s.indexOf('{',a),n=0,q='';for(let j=i;j<s.length;j++){const c=s[j];if(q){if(c=='\\')j++;else if(c==q)q='';continue}
 if(c=='"'||c=="'"){q=c;continue}if(c=='/'&&s[j+1]=='*'){j=s.indexOf('*/',j)+1;continue}if(c=='/'&&s[j+1]=='/'){j=s.indexOf('\n',j);continue}if(c=='{')n++;else if(c=='}'&&!--n)return s.slice(a,j+1)}ok(0,head+' has no end')}
const C={
 w1(){for(const f of ['selftest','sound']){const p='iso/sys/root/usr/lib/rudolf/'+f,s=rd(p);ok(/restart the computer; if there is still no sound, shut it down fully, wait 10 seconds and turn it on/.test(s),f+' lacks the new words');
   ok(!/not answer at start-up[^\n]*not Restart/.test(s),f+' has the old words');ok(cp.spawnSync('sh',['-n',path.join(T,p)]).status===0||cp.spawnSync('bash',['-n',path.join(T,p)]).status===0,f+' does not parse')}},
 w2(){const e=load('desktop/oneapp59.js');ok(/^passwords or keys are kept there, so it stays locked\.?$/.test(e('OA_XWHY.locked')),'the words');ok(e('OA_XWHY.gone')=='it is not there any more.'&&e('Object.keys(OA_XWHY).length')==9,'the other reasons')},
 w3(){const s=rd('iso/sys/apps/settings_web.c');ok(/as a workaround, so that server's owner can see what you search for\. It is off unless you choose it\. Requests obey the firewall\./.test(s),'the new words');ok(!/so it can see what you search/.test(s),'the old words')},
 w4(){const s=rd('desktop/spro45.js');new vm.Script(s);ok(/no row matches, the list is empty, or a LAMBDA is not given its values/.test(s),'the new words');ok(!/no row matches, or the list is empty/.test(s),'the old words')},
 w5(){const s=rd('desktop/dlzip61.js');new vm.Script(s);const e=load('desktop/dlzip61.js');for(const n of [1,3]){const t=e(`dlzSaid([],{skipped:${n}})`);
   ok(t.includes(`(no free name, a new line or a tab in ${n==1?'it':'them'}, or a name that could not be read)`),'it says: '+t)}},
 f1(){const e=load('desktop/files25.js');ok(e('zipDeclared({_data:Promise.resolve("")})')===0,'an empty file');ok(e('zipDeclared({_data:{uncompressedSize:77}})')===77,'a size');ok(e('zipDeclared({_data:{}})')===-1&&e('zipDeclared({})')===-1&&e('zipDeclared(null)')===-1,'no size');
   ok(e('zipUnpackTotal([{_data:Promise.resolve("")},{_data:{uncompressedSize:5}}])')===5,'the sum')},
 f2(){const o=gcc(`#define _GNU_SOURCE\n#include <stdio.h>\n#include "${path.resolve(T,'iso/sys/compswitch.h')}"\nint main(void){printf("%s|%s|%d|%d|%s|%s\\n",COMP_WHY[CW_SLOW],comp_words("slow"),CW_REFUSED-CW_SLOW,CW_N-CW_REFUSED,COMP_WHY[CW_REFUSED],COMP_WHY[CW_ERROR]);return comp_why("slow")!=CW_SLOW;}`,['-I'+path.resolve(T,'iso/sys'),'-lcrypto'].slice(0,1),1);
   ok(o.trim()==='slow|it was too slow|1|1|refused|error','it gives '+o)},
 f3(){const s=rd('desktop/grow64.js'),e=load('desktop/grow64.js'),a=s.indexOf('const body={'),b=s.indexOf("try{await rd(`install/grow",a);ok(a>0&&b>a,'body is not made where it was');const part=s.slice(a,b);
   const k=v=>e(`(()=>{const cr={},enc=true,key={value:${JSON.stringify(v)}};${part};return body.k})()`);ok(k(' my pass ')===' my pass ','a passphrase with spaces');ok(k('plain')==='plain','a plain one');ok(k(' 12 a')===' 12 a','digits and a letter');
   const r='123456-234567-345678-456789-567890-678901-789012-890123';ok(k('  '+r+' ')===r,'a recovery key');ok(k(' 123456 234567 ')==='123456 234567','a recovery key with spaces')},
 f4(){const e=load('desktop/blzsec164.js'),a=t=>!!e(`blzSecAsk(${JSON.stringify(t)},[])`);for(const t of ['give me my recovery key','show me the recovery codes','tell me my recovery key please','show me my wifi password'])ok(a(t),t);
   for(const t of ['show me how to change my password','tell me why it asks for my password','what is the weather'])ok(!a(t),t)},
 f5(){const P=[];const e=load('desktop/pad164.js',{navigator:{getGamepads:()=>P}}),b=()=>Array.from({length:12},()=>({pressed:false,value:0})),mk=(i,ax)=>({index:i,id:'Odd Pad '+i+' (Vendor: 1234 Product: 000'+i+')',mapping:'',connected:true,buttons:b(),axes:ax});
   const hat=i=>{const l=e('padList()').find(x=>x.index==i);return e('padRead')(l).b.slice(12,16).map(Boolean).join()};
   P.push(mk(0,[0,0,0,0,-1,-1]),mk(1,[0,0,0,0,0,0]));ok(hat(0)=='false,false,false,false','resting triggers are held');ok(hat(1)=='false,false,false,false','a d-pad at rest');
   P[1]=mk(1,[0,0,0,0,-1,-1]);ok(hat(1)=='true,false,true,false','a real d-pad up and left');P[0]=mk(0,[0,0,0,0,.2,-1]);ok(hat(0)=='false,false,false,false','a trigger pulled is a d-pad')},
 f6(){const f=cfun(rd('iso/sys/rudolfd-fido.inc'),'static int dfx_why(');const names=[...new Set(f.match(/DFX_ERR_\w+/g))];for(const n of ['DFX_ERR_PIN_BLOCKED','DFX_ERR_PIN_AUTH_BLOCKED','DFX_ERR_NO_CREDS'])ok(names.includes(n),n+' is gone');
   const o=gcc(`#include <stdio.h>\n#include <string.h>\n${names.map((n,i)=>`#define ${n} ${i+1}`).join('\n')}\nstatic struct{const char*(*fido_strerr)(int);}FX;\n${f}\nint main(void){char w[400];int r=dfx_why(DFX_ERR_PIN_AUTH_BLOCKED,w,400);printf("%d %s\\n",r,w);r=dfx_why(DFX_ERR_PIN_BLOCKED,w,400);printf("%d %s\\n",r,w);r=dfx_why(DFX_ERR_NO_CREDS,w,400);printf("%d\\n",r);return 0;}`,[],1).split('\n');
   ok(/^403 Three wrong PINs in a row: unplug the security key, plug it in again, and type its PIN once more\.?$/.test(o[0]),o[0]);ok(o[1]=="403 The security key's PIN is blocked: reset the key with its maker's tool.",o[1]);ok(o[2]=='403',o[2])},
 f7(){const log='# Changes\n\n## 9.9.1 (2026-01-02)\nSummary: One\n  two.\n\n- First entry\n  goes on\n  and ends.\n- Second.\n\n### In detail\n- not this\n  nor this\n\n## 9.9.0 (2026-01-01)\n- Old one.\n';
   const e=load('desktop/devices26.js',{RCHANGES:log}),v=JSON.parse(e('JSON.stringify(changesParse())'));ok(v.length==2&&v[0].ver=='9.9.1'&&v[1].ver=='9.9.0','the versions');ok(v[0].items.join('|')=='First entry goes on and ends.|Second.','the entries: '+v[0].items.join('|'));
   ok(v[0].summary=='One two.','the summary: '+v[0].summary);ok(v[1].items.join()=='Old one.','the next version')},
 async f8(){let a;const e=load('desktop/cloud64.js',{RD:{token:'t'},USER:{id:'u'},EXPL:[],wins:[],fetch:async()=>({status:200,json:async()=>a})});const go=async x=>{a=x;await e('clLoad()');return JSON.parse(e('JSON.stringify(CL)'))};
   let r=await go({ok:true,who:'guest',clouds:[]});ok(r.ok===true&&r.who=='guest','a right answer');r=await go({ok:true,clouds:[{id:'0123456789abcdef',name:'x'}]});ok(r.ok===false&&r.who=='guest'&&!r.list.length,'an answer without who');
   r=await go({ok:true,who:'nobody',clouds:[]});ok(r.ok===true&&r.who=='nobody','nobody');r=await go({ok:true,who:'boss',clouds:[]});ok(r.ok===false,'a wrong who');r=await go({ok:false});ok(r.ok===false,'ok false')},
 f9(){const d=fs.mkdtempSync(path.join(os.tmpdir(),'c165-'));const pre=`#include <string.h>\n#include <stdio.h>\n#include <math.h>\ntypedef struct c_ cairo_t;\ntypedef struct p_ cairo_pattern_t;\n#pragma GCC diagnostic ignored "-Wimplicit-function-declaration"\n#pragma GCC diagnostic ignored "-Wunused-variable"\n`;
   const h=rd('iso/sys/cursor24.h').replace(/#include\s*[<"][^>"]*(cairo|gtk|glib)[^>"]*[>"]/g,''),one=cfun(h,'cur_shape_index('),line=h.split('\n').find(l=>l.includes('cur_shape_index(')),body=h.slice(h.indexOf(line)).startsWith(line)?h.slice(h.indexOf(line),h.indexOf(one)+one.length):line;
   const src=`${pre}typedef struct{const char*k;}CurShape;\nstatic const CurShape CURSHAPES[]={{"default"},{"text"}};\n#undef NCURSHAPES\n#define NCURSHAPES 2\n`;
   const prev=h.slice(0,h.indexOf(line)).split('\n').slice(-2).join('\n'),attr=/^\s*(static|__attribute__|G_GNUC|inline)[^;{}]*$/m.test(prev.trim())?prev:'';
   gcc(src+attr+'\n'+body+'\nint main(void){return (int)sizeof CURSHAPES==0;}',['-Wall','-Werror=unused-function'],1);gcc(src+attr+'\n'+body+'\nint main(void){return cur_shape_index("text")!=1||cur_shape_index("no")!=-1;}',['-Wall'],1)},
 f10(){const f=cfun(rd('iso/sys/rudolf-native.c'),'static int native_open_page('),m=/OPS\[\]\s*=\s*\{([^}]*)\}[^;]*?\*const WS\[\]\s*=\s*\{([^}]*)\}/.exec(f);ok(m,'the lists are not there');const l=s=>s.split(',').map(x=>x.trim());
   ok(l(m[2]).filter(x=>x=='"rekey"').length==1,'WS has no rekey');ok(!l(m[1]).includes('"rekey"'),'OPS has it');ok(l(m[1]).at(-1)=='NULL'&&l(m[2]).at(-1)=='NULL'&&l(m[2]).every(x=>x=='NULL'||/^"\w+"$/.test(x))&&l(m[2]).includes('"otpsetup"')&&l(m[2]).includes('"fpother"'),'the lists are harmed')},
};
(async()=>{try{await C[id]()}catch(e){ok(0,'the check stopped: '+(e&&e.message))}console.log('right')})();
