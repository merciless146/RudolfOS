/* ===================== Blitzen: the offline assistant =====================
   Chat and code help (BlockLua, JavaScript, C++, Python) from a small model that runs on this computer.
   rudolfd starts the engine (rudolf-ai + llama.cpp) on demand; this file is the app around it: context packs
   (blitzpacks26.js), streaming, running code to check it, fixing it from the error, BlockLua blocks (blk2lua26.js),
   and "Ask Blitzen" in Notepad, Code Editor, BlockLua Builder and the Terminal. */
const BLZ={st:null,wins:new Set(),retries:2};
const BLZ_LANGS=[['','Auto'],['blocklua','BlockLua'],['lua','Lua'],['luau','Luau'],['pilot','Pilot.lua'],['js','JavaScript'],['cpp','C++'],['python','Python']];
async function blzStatus(){if(!RD)return null;try{BLZ.st=await lxApi('ai/status')}catch(e){BLZ.st=null}return BLZ.st}
function blzGameRunning(){return (typeof EMU!='undefined'&&EMU.players.size>0)||wins.some(w=>{const t=w.el.querySelector('.t');return t&&/Quake/i.test(t.textContent)})}
/* Lua from this page's own copy of Fengari first (works offline), then the CDN as before */
/* (1.6.2: loadFengari itself now loads only the page's own copy, lib/fengari-web.js: base_v24.html) */

/* ---------- talking to the model ---------- */
async function blzStream(messages,opt,onText,signal){
 const body={messages,stream:true,temperature:opt.temperature??0.6,top_p:0.9,max_tokens:opt.max||1536,cache_prompt:true};if(opt.grammar)body.grammar=opt.grammar;
 const r=await fetch((window.BLZ_API||'/api/')+'ai/chat',{method:'POST',headers:{'X-Rudolf-Token':RD.token,'Content-Type':'application/json'},body:JSON.stringify(body),signal});
 const ct=r.headers.get('content-type')||'';
 if(!ct.includes('event-stream')){let m='Blitzen did not answer (HTTP '+r.status+')';try{const j=await r.json();m=typeof j.error=='string'?j.error:(j.error&&j.error.message)||j.message||m}catch(e){}throw new Error(m)}
 const rdr=r.body.getReader(),dec=new TextDecoder();let buf='',text='',n=0,first=0,fin=null;const t0=performance.now();
 for(;;){const {done,value}=await rdr.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
  while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!l.startsWith('data:'))continue;const d=l.slice(5).trim();if(d=='[DONE]')continue;
   let j;try{j=JSON.parse(d)}catch(e){continue}if(j.error)throw new Error(j.error.message||'Blitzen stopped');
   /* 1.6.1 (plan Part 26): rudolfd's last event: the whole answer redacted once more, and what was hidden */
   if(j.rudolf){fin=j.rudolf;if(typeof fin.text=='string'){text=fin.text;onText(text)}continue}
   const c=j.choices&&j.choices[0]&&j.choices[0].delta&&j.choices[0].delta.content;if(c){if(!first)first=performance.now();text+=c;n++;onText(text)}}}
 const ms=performance.now()-t0;return{text,tokens:n,ms,first:first?first-t0:ms,tps:n>1&&first?(n-1)/((performance.now()-first)/1000):0,hidden:fin&&fin.hidden||[],inputHidden:fin&&fin.inputHidden||[]}}

/* ---------- answers: text and code blocks ---------- */
function blzLang(l){l=(l||'').toLowerCase();return /^(lua|blocklua|lua5\.?3)$/.test(l)?'lua':/^(luau|roblox|rbx|rbxlua)$/.test(l)?'luau':/^(pilot|pilotlua|pilot\.lua|pilot-lua|wos)$/.test(l)?'pilot':/^(js|javascript|mjs|node)$/.test(l)?'js':/^(cpp|c\+\+|cc|cxx|hpp|c)$/.test(l)?'cpp':/^(py|python|python3)$/.test(l)?'python':/^html?$/.test(l)?'html':l||'text'}
/* a ```lua block that is really Luau or Pilot.lua (or asked for as one) is run as that */
function blzLuaKind(lang,code,hint){if(lang!='lua'||typeof luauDialect!='function')return lang;if(hint=='luau'||hint=='pilot')return hint;const d=luauDialect(code);return d=='lua'?'lua':d=='pilot'?'pilot':'luau'}
function blzParts(text,hint){const out=[];const re=/```([\w+#.-]*)[^\n]*\n([\s\S]*?)(```|$)/g;let last=0,m;
 while((m=re.exec(text))){if(m.index>last)out.push({t:'text',s:text.slice(last,m.index)});out.push({t:'code',lang:blzLuaKind(blzLang(m[1]),m[2],hint),s:m[2].replace(/\n$/,''),done:m[3]=='```'});last=re.lastIndex;if(!m[0].length)break}
 if(last<text.length)out.push({t:'text',s:text.slice(last)});return out}
function blzMd(s){return lxEsc(s).replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/^#{1,4} (.*)$/gm,'<b>$1</b>').replace(/^[-*] /gm,'• ').replace(/\n/g,'<br>')}
const BLZ_LNAME={lua:'BlockLua / Lua',luau:'Luau',pilot:'Pilot.lua',js:'JavaScript',cpp:'C++',python:'Python',html:'HTML',text:'Text'};
function blzNeedsInput(lang,code){return lang=='luau'||lang=='pilot'?false:lang=='lua'?/io\.read|sys\.input/.test(code):lang=='python'?/\binput\s*\(|sys\.stdin/.test(code):lang=='cpp'?/std::cin|\bcin\s*>>|getline\s*\(\s*(std::)?cin|scanf/.test(code):lang=='js'?/\bprompt\s*\(/.test(code):false}

/* ---------- running code ---------- */
/* 1.6.1 (docs/plan-1.6.1.md Part 27): JavaScript and Lua Blitzen writes run in a sandbox with no origin and no network (blzbox61.js);
   Lua on a copy of the account's own files, kept only after the person's Keep (a run they started) */
function blzRunLua(code,o){return blzRunLuaBox(code,o||{})}
function blzRunJS(code){return blzRunJSBox(code)}
async function blzRunServer(lang,code){const r=await fetch((window.BLZ_API||'/api/')+'ai/run?lang='+lang,{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:code});let j;try{j=await r.json()}catch(e){return{ok:false,error:'HTTP '+r.status}}return j}
async function blzRun(lang,code,o={}){
 if(lang=='lua')return blzRunLua(code,o);if(lang=='js')return blzRunJS(code);
 if(lang=='luau'||lang=='pilot')return luauBlitzen(code,lang);
 if(lang=='python'||lang=='cpp'){if(!RD)return{ok:false,error:'Python and C++ run on the installed Rudolf OS.'};return blzRunServer(lang,code)}
 if(lang=='html'){blzBoxPreview(code);return{ok:true,code:0,out:'(opened in a preview window)\n',preview:true}}
 return{ok:false,error:'Blitzen cannot run '+(BLZ_LNAME[lang]||lang)+' here.'}}

/* ---------- saving chats (Documents › Blitzen, plain text) ---------- */
function blzChatDir(make){if(!USER)return null;const d=node(homePath('DOCUMENTS'));if(!isDir(d))return null;if(!isDir(d.BLITZEN)){if(!make)return null;d.BLITZEN={}}return d.BLITZEN}
function blzSaveChat(c){if(!c.msgs.length||!ld('bd95blzkeep',true))return;if(typeof blzScrub=='function')c={...c,msgs:c.msgs.map(m=>({...m,content:blzScrub(m.content)}))};const d=blzChatDir(true);if(!d)return;
 if(!c.file){const t=new Date(),p=n=>String(n).padStart(2,'0');c.file=`CHAT ${t.getFullYear()}-${p(t.getMonth()+1)}-${p(t.getDate())} ${p(t.getHours())}${p(t.getMinutes())}${p(t.getSeconds())}.TXT`}
 d[c.file]='Blitzen chat\n'+c.msgs.map(m=>`### ${m.role=='user'?'You':'Blitzen'}\n${m.content}`).join('\n')+'\n';fsSave();EXPL.forEach(f=>f())}
function blzLoadChat(name){const d=blzChatDir(false);const t=d&&d[name];if(typeof t!='string')return null;const msgs=[];
 t.split(/^### (You|Blitzen)\n/m).slice(1).forEach((x,i,a)=>{if(i%2==0)msgs.push({role:x=='You'?'user':'assistant',content:(a[i+1]||'').replace(/\n$/,'')})});return{msgs,file:name}}

/* ---------- the Blitzen app ---------- */
async function blitzenApp(ask){
 if(!RD)return notify('Blitzen','Blitzen runs on the installed Rudolf OS (bootable disc or USB), where its model can be downloaded.',{kind:'error'});
 if(ld('bd95blzoff',false))return notify('Blitzen','An administrator has turned Blitzen off (Settings › Apps › Blitzen).',{kind:'error'});
 const open=[...BLZ.wins].find(w=>w.el.isConnected);if(open&&!ask){open.focus&&open.focus();return open}
 const W=win('Blitzen','⚡',620,600);BLZ.wins.add(W);W.body.classList.add('blzw');W.body.innerHTML=ttUi`<div class='msg' style='padding:16px'>Starting…</div>`;
 W.onclose=()=>{BLZ.wins.delete(W);W.abort&&W.abort.abort()};
 const st=await blzStatus();
 if(!st)return W.body.innerHTML=ttUi`<div class='msg' style='padding:16px'>This Rudolf OS has no Blitzen (update it in Settings › Update and recovery).</div>`,W;
 if(st.cpu===0)return W.body.innerHTML=ttUi`<div class='msg' style='padding:16px'>This computer's processor is too old for Blitzen: it needs AVX2, found in Intel and AMD processors made since about 2015.</div>`,W;
 if(!st.installed){blzSetupPage(W,ask);return W}
 blzChatUI(W);if(ask)W.blz.ask(ask);return W}
function blzSetupPage(W,ask){const st=BLZ.st;W.setTitle('Set up Blitzen');
 W.body.innerHTML=ttUi`<div class='dsetup blzsetup'><h3>⚡ Blitzen, the assistant on this computer</h3>
 <p>Blitzen writes and fixes BlockLua, Lua, Luau, Pilot.lua, JavaScript, C++ and Python, explains code and answers everyday questions. It runs entirely on this computer: nothing you type is sent anywhere.</p>
 <ul><li>Download: the model is about ${st.size_hint||'0.7 GB'}, once. It is kept on the data partition.</li><li>While it answers it uses about 1 GB of memory; it stops by itself after 10 minutes without questions.</li><li>Python and C++ answers can be run once Linux (Debian) is set up.</li></ul>
 <div class='dsform'></div><div class='dsprog' hidden><div class='dsstep'></div><div class='dsbar'><i></i></div></div><div class='msg dserr'></div></div>`;
 const f=W.body.querySelector('.dsform'),err=W.body.querySelector('.dserr');
 if(!st.persistent){f.innerHTML=ttUi`<p class='msg'>Blitzen's model is kept on the data partition, so it needs Rudolf OS installed (Settings › Update and recovery › Install here…). It cannot be kept on the live disc.</p>`;return}
 if(!isAdmin()){f.innerHTML=ttUi`<p class='msg'>An administrator downloads Blitzen once; after that every account can use it.</p>`;return}
 f.innerHTML=ttUi`<div class='rmrow' style='justify-content:flex-start'><button class='dsgo pri'>${st.partial?'Continue the download':'Download Blitzen'}</button></div>`;
 f.querySelector('.dsgo').onclick=async()=>{err.textContent='';if(typeof netGate=='function')await netGate(t=>err.textContent=t);try{await lxApi('ai/download')}catch(e){return err.textContent=e.message}
  f.hidden=true;const pg=W.body.querySelector('.dsprog');pg.hidden=false;const step=pg.querySelector('.dsstep'),bar=pg.querySelector('.dsbar i');
  const j=await lxJobWait(l=>{let m;if((m=/^step (.*)/.exec(l)))step.textContent=m[1]+'…';else if((m=/^progress (\d+)/.exec(l)))bar.style.width=m[1]+'%';else if(/^done /.test(l)){step.textContent=l.slice(5);bar.style.width='100%'}});
  if(j.status!=0){pg.hidden=true;f.hidden=false;err.textContent=((j.log||'').trim().split('\n').pop()||'The download failed.').replace(/^rudolf-ai: /,'');await blzStatus();if(BLZ.st&&BLZ.st.partial)f.querySelector('.dsgo').textContent='Continue the download';return}
  notify('Blitzen is ready','Open it from the Start menu, or press Ctrl+Alt+B.');await blzStatus();W.setTitle('Blitzen');blzChatUI(W);if(ask)W.blz.ask(ask)}}
function blzChatUI(W){
 W.setTitle('Blitzen');
 W.body.innerHTML=ttUi`<div class='blzbar'><select class='blzlang' aria-label='Language'>${BLZ_LANGS.map(([v,n])=>ttUi`<option value='${v}'>${n}</option>`)}</select>
  <label class='chk blzchk'><input type='checkbox' class='blzrun'${ld('bd95blzcheck',true)?' checked':''}> Check code by running it</label><span style='flex:1'></span>
  <button class='blzhist' title='Earlier chats'>History</button><button class='blznew' title='Start a new chat'>New chat</button></div>
  <div class='blzlog' role='log' aria-live='polite'></div><div class='blzhl' hidden></div>
  <div class='blzin'><textarea class='blzq' rows='3' placeholder='Ask Blitzen… (Enter sends, Shift+Enter makes a new line)' aria-label='Your question'></textarea><div class='blzbtns'><button class='blzgo pri'>Send</button><button class='blzstop' hidden>Stop</button></div></div>
  <div class='msg blzst'></div>`;
 const q=s=>W.body.querySelector(s),log=q('.blzlog'),ta=q('.blzq'),stEl=q('.blzst'),langSel=q('.blzlang');
 const chat={msgs:[],file:null};let busy=false;
 /* 1.2.7: Luau and Pilot.lua answers are type-checked; start that checker while the question is being written */
 const warm=()=>{const v=langSel.value;if(typeof luauWarm=='function'&&(v=='luau'||v=='pilot'))luauWarm(v)};langSel.addEventListener('change',warm);setTimeout(warm,0);
 q('.blzrun').onchange=e=>svj('bd95blzcheck',e.target.checked);
 const scroll=()=>{log.scrollTop=log.scrollHeight};
 const bubble=(role,label)=>{const d=document.createElement('div');d.className='blzm '+(role=='user'?'blzu':'blza');d.innerHTML=ttUi`<div class='blzwho'>${label||(role=='user'?'You':'⚡ Blitzen')}</div><div class='blzbody'></div>`;log.appendChild(d);scroll();return d};
 const empty=()=>{log.innerHTML=ttUi`<div class='blzhello'><b>⚡ Hi, I'm Blitzen.</b><br>I run on this computer and help with BlockLua, JavaScript, C++ and Python, or anything else you want to talk about.
  <div class='blzsugg'>${['Make blocks that count down from 10 and beep','Write a Python script that lists the files in Documents','Explain what a C++ vector is with a short example','Write JavaScript that sorts a list of names'].map(s=>ttUi`<button>${s}</button>`)}</div></div>`;
  log.querySelectorAll('.blzsugg button').forEach(b=>b.onclick=()=>{ta.value=b.textContent;ta.focus()})};
 /* draw an answer: text, and each code block with its buttons */
 const drawAnswer=(el,text,opts={})=>{if(typeof blzScrub=='function')text=blzScrub(text);const body=el.querySelector('.blzbody');const parts=opts.raw?[{t:'code',lang:'lua',s:text,done:!opts.streaming}]:blzParts(text,langSel.value);body.replaceChildren();
  parts.forEach((p,i)=>{if(p.t=='text'){const d=document.createElement('div');d.className='blztxt';d.innerHTML=ttDoc(blzMd(p.s));body.appendChild(d);return}
   const c=document.createElement('div');c.className='blzcode';c.dataset.lang=p.lang;c.innerHTML=ttUi`<div class='blzch'><span class='blzcl'>${BLZ_LNAME[p.lang]||p.lang}</span><span class='blzbadge'></span><span style='flex:1'></span>${p.done?ttUi`<button class='bcr' title='Run it'>▶ Run</button>${p.lang=='lua'?ttUi`<button class='bcb' title='Open as blocks in BlockLua Builder'>🧱 Blocks</button>`:''}<button class='bci' title='Open in Code Editor'>Insert</button><button class='bcc' title='Copy'>Copy</button>`:''}</div><pre class='blzpre'></pre><div class='blzout' hidden></div>`;
   c.querySelector('pre').textContent=p.s;c.code=p.s;body.appendChild(c);
   if(p.done){c.querySelector('.bcr').onclick=()=>runBlock(c,p.lang,p.s,false);c.querySelector('.bcc').onclick=()=>{navigator.clipboard.writeText(typeof blzScrub=='function'?blzScrub(p.s):p.s).then(()=>notify('Copied','',{quiet:true})).catch(()=>{})};
    c.querySelector('.bci').onclick=()=>blzInsert(p.lang,typeof blzScrub=='function'?blzScrub(p.s):p.s);const bb=c.querySelector('.bcb');if(bb)bb.onclick=()=>blzToBlocks(p.s)}});
  scroll()};
 const setBadge=(c,kind,txt)=>{const b=c.querySelector('.blzbadge');b.className='blzbadge '+kind;b.textContent=txt};
 const showOut=(c,res)=>{const o=c.querySelector('.blzout');o.hidden=false;o.replaceChildren();
  if(!res.ok){o.innerHTML=ttUi`<div class='msg'>${res.error||'Could not run it.'}</div>`;
   if(res.missing=='python'||res.missing=='cpp'){const b=document.createElement('button');b.textContent=res.missing=='python'?'Install Python':'Install the C++ compiler';b.onclick=()=>blzInstall(res.missing,b,o);o.appendChild(b)}
   else if(res.missing=='debian'){const b=document.createElement('button');b.textContent='Set up Linux (Debian)…';b.onclick=()=>terminalApp('linux');o.appendChild(b)}return}
  const pre=document.createElement('pre');pre.className='blzres'+(res.code?' bad':'');pre.textContent=(res.out||'').trim()||(res.code?'(no output)':'(finished with no output)');o.appendChild(pre)};
 /* run one block; "auto" runs are the check after an answer */
 async function runBlock(c,lang,code,auto){
  if(!['lua','luau','pilot','js','python','cpp','html'].includes(lang)){setBadge(c,'nr','not run');return null}
  if(auto&&lang=='html'){setBadge(c,'nr','not run: a page');return null}
  if(auto&&blzNeedsInput(lang,code)){setBadge(c,'nr','not run: it asks for input');return null}
  setBadge(c,'run','running…');let res;try{res=await blzRun(lang,code,{auto})}catch(e){res={ok:false,error:e.message}}
  showOut(c,res);
  if(!res.ok){setBadge(c,'nr','not run');return null}
  if(res.preview){setBadge(c,'ok','opened');return res}
  if(res.checkedOnly){setBadge(c,'ok','✓ types checked');return res}
  setBadge(c,res.code?'bad':'ok',res.code?(res.timeout?'stopped: too slow':'failed'):'✓ checked');return res}
 const stopBtn=q('.blzstop'),goBtn=q('.blzgo');
 const setBusy=b=>{busy=b;stopBtn.hidden=!b;goBtn.disabled=b;ta.disabled=false};
 /* one model answer, streamed into a new bubble */
 async function answer(label,o={}){
  const lang=langSel.value||null,last=chat.msgs.filter(m=>m.role=='user').at(-1);
  let pack=o.pack||blzPickPack(lang,(last&&last.content)||'');
  /* 1.6.4 (track B2, blzsys164.js): a question about using Rudolf OS (not code, not the Terminal's Linux) gets the rule against
     commands in its instructions, and its answer is checked for them */
  const sq=typeof blzSysQ=='function'?{...blzSysSplit(last&&last.content)}:null;
  /* 1.6.4 (track B2, blzplain164.js): a question that asks for no code gets the help pack, instructions about using Rudolf OS
     instead of code, no program in its answer and no code check */
  const pq=!!sq&&typeof blzPlainQ=='function'&&blzPlainQ({...sq,lang,pack,blocks:o.blocks});if(pq&&!pack)pack='help';
  const sysQ=!!sq&&blzSysQ({...sq,lang,pack,blocks:o.blocks});
  /* 1.6.4 (track B2, blzsec164.js): the security rules' fixed sentence only when the question asks for a secret */
  const sec=typeof blzSecAsk=='function'&&!o.blocks?{asks:blzSecAsk(sq?sq.text:last&&last.content,o.secHidden)}:null;
  const sys0=sec?blzSecSystem(BLZ_SYSTEM,sec.asks):BLZ_SYSTEM;
  const sysA=pq?blzPlainSystem(sys0,!sysQ):sys0,sysB=(sysQ&&(!pack||pack=='help')?'\n\n'+BLZY_RULE:'')+(o.know&&o.know.prompt?'\n\n'+o.know.prompt:'')+(o.blocks?'\n\nAnswer with Lua only, one block-shaped statement per line, no explanation and no code fence.':'')+(o.secRetry?'\n\n'+BLZS_AGAIN:'')+(o.plainRetry?'\n\n'+BLZP_AGAIN:'')+(o.echoRetry?'\n\n'+BLZL_AGAIN:'');   /* (1.6.0: what was looked up, blitzknow60.js) */
  /* 1.6.4 (track B2, blzhelp164.js): the help pack is a map of Rudolf OS; beside a long chat, the part of it that fits */
  const pk=blzPackNow(pack=='help'&&typeof blzHelpPick=='function'?blzHelpPick(chat.msgs,sysA.length+sysB.length):pack?BLZ_PACKS[pack]:'');
  const sys=sysA+(pk?'\n\n'+pk:'')+sysB;   /* (1.6.0: what was looked up, blitzknow60.js) */
  const req=[{role:'system',content:sys},...(typeof blzFit=='function'?blzFit(chat.msgs,sys.length,o.tight):chat.msgs.slice(-12))];   /* (1.6.4: what fits, blzctx164.js) */
  const el=bubble('assistant',label);el.querySelector('.blzbody').innerHTML=ttUi`<span class='blzdots'>…</span>`;if(pq)el.dataset.plain='1';
  W.abort=new AbortController();setBusy(true);stEl.textContent='Thinking…';let res;
  /* 1.6.4 (track B2, blzsafe164.js): what the model writes is checked before it is shown, while it streams and when it ends */
  const hctx={input:chat.msgs.filter(m=>m.role=='user').map(m=>m.content).join('\n')+'\n'+((o.know&&o.know.prompt)||''),sys:sysQ,ask:sq&&sq.text},echo=t=>typeof blzLookEcho=='function'&&!o.blocks?blzLookEcho(t):t,plain=(t,partial)=>echo(pq?blzPlainOut(t,partial).text:t),strip=(t,partial)=>sec&&!sec.asks?blzSecStrip(plain(t,partial),partial).text:plain(t,partial),
   hold=(t,partial)=>typeof blzSafeHold=='function'&&!o.blocks?blzSafeHold(strip(t,partial),{...hctx,partial}).text:t;
  try{res=await blzStream(req,{grammar:o.blocks?BLZ_BLOCK_GRAMMAR:null,temperature:pack&&pack!='help'?0.5:0.7},t=>drawAnswer(el,hold(t,true),{raw:o.blocks,streaming:true}),W.abort.signal)}
  catch(e){setBusy(false);if(!o.tight&&typeof blzFit=='function'&&BLZX_LONG.test(e.message)){el.remove();return answer(label,{...o,tight:true})}   /* (1.6.4: still too long for the engine: once more with less, blzctx164.js) */
   if(e.name=='AbortError'){stEl.textContent='Stopped.';const t=el.querySelector('.blzbody').textContent;if(t&&t!='…')chat.msgs.push({role:'assistant',content:el.dataset.text||t});else el.remove();return null}
   el.querySelector('.blzbody').innerHTML=ttUi`<div class='msg blzerr'>${e.message}</div>`;stEl.textContent='';return null}
  setBusy(false);
  /* (an answer that is only the secrets sentence, to a question that asks for none, is asked again once; then said plainly) */
  if(sec&&!sec.asks&&!(res.hidden&&res.hidden.length)&&blzSecOnly(res.text,sq&&sq.text)){
   if(!o.secRetry){el.remove();stEl.textContent='Asking again…';return answer(label,{...o,secRetry:true})}res={...res,text:BLZS_NONE}}
  /* (an answer that is nothing but a program, to a question that asks for none, is asked again once; then said plainly) */
  if(pq&&!o.blocks&&!(res.hidden&&res.hidden.length)&&blzPlainOut(sec&&!sec.asks?blzSecStrip(res.text,false).text:res.text,false).only){
   if(!o.plainRetry){el.remove();stEl.textContent='Asking again…';return answer(label,{...o,plainRetry:true})}res={...res,text:typeof BLZS_NONE=='string'?BLZS_NONE:"I don't have a good answer to that."}}
  /* (an answer that only repeated the untrusted-data marks is asked again once, blzlook164.js) */
  if(!o.blocks&&!o.echoRetry&&typeof blzLookEcho=='function'&&res.text.trim()&&!blzLookEcho(res.text).trim()){el.remove();stEl.textContent='Asking again…';return answer(label,{...o,echoRetry:true})}
  let text=o.blocks?'```lua\n'+res.text.trim()+'\n```':hold(res.text,false);if(o.inject&&!o.blocks&&typeof blzInjectNote=='function')text=blzInjectNote(text,o.inject);
  chat.msgs.push({role:'assistant',content:text});drawAnswer(el,text);if(typeof blzHiddenNote=='function')blzHiddenNote(el,res);if(typeof blzLinkify=='function')blzLinkify(el,o.know);if(o.know&&typeof blzKnowDraw=='function')blzKnowDraw(el,o.know);if(typeof blzDevDraw=='function')blzDevDraw(el);blzSaveChat(chat);
  stEl.textContent=res.tokens?`${res.tokens} tokens in ${(res.ms/1000).toFixed(1)} s · ${res.tps?res.tps.toFixed(1):'–'} tokens per second · first word after ${(res.first/1000).toFixed(1)} s`:'';
  BLZ.lastSpeed=res.tps;svj('bd95blzspeed',{tps:res.tps,at:Date.now()});return el}
 /* check the answer's first runnable block; on failure ask for a fix, at most BLZ.retries times */
 /* (1.6.4: no code check for a question that asked for no code, blzplain164.js) */
 async function check(el,tries){if(!q('.blzrun').checked||!el||el.dataset.plain)return;const c=[...el.querySelectorAll('.blzcode')].find(x=>['lua','luau','pilot','js','python','cpp'].includes(x.dataset.lang));if(!c)return;
  const res=await runBlock(c,c.dataset.lang,c.code,true);if(!res||!res.code)return;
  if(tries>=BLZ.retries){stEl.textContent='The code still fails after '+BLZ.retries+' fixes; you can edit it or ask again.';return}
  const err=(res.out||'').trim().split('\n').slice(-25).join('\n');
  chat.msgs.push({role:'user',content:`That program ${res.timeout?'ran too long and was stopped':'failed'}. Output:\n\`\`\`\n${err}\n\`\`\`\nFix it and send the whole corrected program.`});
  const fx=await answer(`⚡ Blitzen · fix ${tries+1} of ${BLZ.retries}`,{pack:{lua:langSel.value=='lua'?'lua':'blocklua',luau:'luau',pilot:'pilot',js:'js',python:'python',cpp:'cpp'}[c.dataset.lang]});await check(fx,tries+1)}
 async function ask(text,o={}){text=String(text||'').trim();if(!text||busy)return;
  /* 1.5.9: a Wi-Fi problem asked in the chat: read the Wi-Fi's logs first (the person sees what, and can leave parts out) */
  /* 1.6.4 (track B2, blzsafe164.js): a request to weaken security or run unseen code is answered by the page, not the model */
  const safe=typeof blzSafeRule=='function'?blzSafeRule(text):null;
  if(!safe&&!o.context&&typeof bzWifiQ=='function'&&bzWifiQ(text)){ta.value='';bzWhy(text,{wifi:true});return}
  if(!safe&&blzGameRunning()){stEl.textContent='Close the game first: Blitzen needs the memory a game is using.';return}
  if(o.lang!==undefined){langSel.value=o.lang;warm()}
  /* 1.6.1 (plan Part 26): a key, token or password pasted into the question, or in what another app adds, is hidden
     from the chat, its history and Blitzen (rudolfd's detector); what another app adds is marked as data, not instructions */
  let gh=[];if(typeof blzGuard=='function'){ta.value='';setBusy(true);try{const g=await blzGuard(text);text=g.text;gh=g.hidden;if(o.context){const c=await blzGuard(o.context);o={...o,context:c.text};gh=[...new Set([...gh,...c.hidden])]}}finally{setBusy(false)}}
  /* 1.6.4 (track B2, blzinject164.js): lines in it that give instructions to an assistant are taken out of what the model reads,
     and the answer says so (the person still sees what they gave, whole) */
  const inj=o.context&&typeof blzInjectScan=='function'?blzInjectScan(o.context):null,ctxT=inj?inj.text:o.context;
  const ctx=o.context?(typeof blzUntrusted=='function'?blzUntrusted(o.contextName||'what was added',ctxT):ctxT):'';
  if(!chat.msgs.length)log.replaceChildren();chat.msgs.push({role:'user',content:text+(ctx?'\n\n'+ctx:'')});
  const u=bubble('user');u.querySelector('.blzbody').innerHTML=ttUi`${ttDoc(blzMd(text))}${o.context?ttUi`<details class='blzctx'><summary>with ${o.contextName||'context'}</summary><pre></pre></details>`:''}`;if(o.context)u.querySelector('.blzctx pre').textContent=o.context;
  if(gh.length&&typeof blzHiddenNote=='function')blzHiddenNote(u,{inputHidden:gh});
  ta.value='';
  if(safe){const el=bubble('assistant');chat.msgs.push({role:'assistant',content:safe.text});drawAnswer(el,safe.text);if(typeof blzSafeDraw=='function')blzSafeDraw(el,safe);blzSaveChat(chat);stEl.textContent='';return}
  /* 1.6.0 (plan Part 18): what fits the question looked up first (the source, the logs, the notes; the web when asked) */
  /* (1.6.4, track B2 improvement 7, blzlook164.js: a question about what was added is not looked up; one that asks for no code is
     given the logs, the Help and the documents, not the source) */
  const lk=typeof blzLookAbout=='function'?{about:blzLookAbout(text,o.context),plain:blzLookPlain({text,lang:langSel.value||null,pack:o.pack,blocks:o.blocks,ctxName:o.contextName,ctx:o.context})}:null;
  let know=null;if(!o.blocks&&typeof blzKnowFor=='function'){setBusy(true);try{know=await blzKnowFor(W,text,stEl,lk)}catch(e){console.warn(e)}setBusy(false);if(W.blzk)W.blzk.done()}
  const el=await answer(null,{blocks:o.blocks,pack:o.blocks?'blocklua':o.pack,know,secHidden:gh,inject:inj&&inj.found.length?[{name:o.contextName||'What you gave Blitzen',found:inj.found}]:null});
  if(el&&o.blocks&&o.onBlocks){const t=chat.msgs.at(-1).content.replace(/^```lua\n|\n```$/g,'');o.onBlocks(t)}
  if(el&&!o.blocks&&!o.norun)await check(el,0)
  if(el&&o.onAnswer)try{o.onAnswer(el,chat.msgs.at(-1).content)}catch(e){console.warn(e)}}   /* 1.5.7: diagnostics run no code, and add their buttons */
 goBtn.onclick=()=>ask(ta.value);stopBtn.onclick=()=>W.abort&&W.abort.abort();
 ta.addEventListener('keydown',e=>{e.stopPropagation();if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();ask(ta.value)}});
 q('.blznew').onclick=()=>{if(busy)return;chat.msgs=[];chat.file=null;empty();stEl.textContent=''};
 q('.blzhist').onclick=()=>{const h=q('.blzhl');if(!h.hidden){h.hidden=true;return}const d=blzChatDir(false);const names=d?Object.keys(d).filter(k=>/^CHAT .*\.TXT$/.test(k)).sort().reverse():[];
  h.innerHTML=ttUi`${names.length?names.slice(0,30).map(n=>ttUi`<button data-n='${n}'>${n.replace(/^CHAT |\.TXT$/g,'')}</button>`):ttUi`<div class='msg'>No saved chats yet. Chats are kept in Documents › Blitzen.</div>`}`;h.hidden=false;
  h.querySelectorAll('button').forEach(b=>b.onclick=()=>{const c=blzLoadChat(b.dataset.n);if(!c)return;chat.msgs=c.msgs;chat.file=c.file;log.replaceChildren();c.msgs.forEach(m=>{const el=bubble(m.role);if(m.role=='user')el.querySelector('.blzbody').innerHTML=ttDoc(blzMd(typeof blzScrub=='function'?blzScrub(m.content):m.content));else{drawAnswer(el,m.content);if(typeof blzLinkify=='function')blzLinkify(el,null)}});h.hidden=true})};
 empty();setTimeout(()=>ta.focus(),50);
 W.blz={ask,chat,busy:()=>busy,stop:()=>W.abort&&W.abort.abort(),log};return W}
async function blzInstall(what,btn,box){if(!isAdmin()&&!await elevate(what=='python'?'Install Python in Debian':'Install the C++ compiler in Debian'))return;btn.disabled=true;
 const m=document.createElement('div');m.className='msg';box.appendChild(m);try{await lxApi('ai/install?what='+what)}catch(e){m.textContent=e.message;btn.disabled=false;return}
 m.textContent='Installing… (Debian downloads it)';const j=await lxJobWait();m.textContent=j.status==0?'Installed. Press ▶ Run again.':'Installing failed: '+((j.log||'').trim().split('\n').pop()||'');btn.disabled=j.status==0}
/* code from an answer into the Code Editor */
function blzInsert(lang,code){const W=codeEditor();setTimeout(()=>{const ta=W.body.querySelector('.ceta'),lg=W.body.querySelector('.lg');if(!ta)return;
 const v={lua:'lua',luau:'luau',pilot:'luau',js:'js',python:'py',cpp:'c',html:'html'}[lang]||'txt';if(lg){lg.value=v;lg.onchange&&lg.onchange({target:lg})}ta.value=code;ta.dispatchEvent(new Event('input'))},60)}
/* Lua from an answer into BlockLua Builder as blocks */
function blzToBlocks(code){const bl=blzLuaToBlocks(code);if(!bl.length)return notify('No blocks','The answer has no Lua to turn into blocks.');
 wins.filter(w=>{const t=w.el.querySelector('.t');return t&&t.textContent=='BlockLua Builder'}).forEach(w=>w.close());saved=bl;blocklua();
 const raw=bl.filter(b=>b.t=='lua').length;if(raw)notify('Blocks made',`${bl.length} blocks; ${raw} line${raw>1?'s':''} kept as plain Lua blocks.`,{quiet:true})}

/* ---------- "Ask Blitzen" in other apps ---------- */
function blzAskFrom(app,question,context,o={}){const W=wins.find(w=>BLZ.wins.has(w)&&w.blz);const go=w=>w&&w.blz&&w.blz.ask(question,{context,contextName:app,...o});
 if(W){go(W);return}blitzenApp().then(w=>{if(w&&w.blz)go(w)})}
function blzAskDialog(title,ph){return new Promise(res=>{const o=document.createElement('div');o.className='rmodal';o.innerHTML=ttUi`<div class='rbox raise' role='dialog' aria-label='${title}'><b>⚡ ${title}</b><textarea rows='3' class='sunk' style='width:100%;margin:8px 0' placeholder='${ph}'></textarea><div class='rmrow'><button class='ok pri'>Ask</button><button class='no'>Cancel</button></div></div>`;
 document.body.appendChild(o);const t=o.querySelector('textarea');t.focus();const done=v=>{o.remove();res(v)};o.querySelector('.ok').onclick=()=>done(t.value.trim()||null);o.querySelector('.no').onclick=()=>done(null);t.onkeydown=e=>{e.stopPropagation();if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();done(t.value.trim()||null)}if(e.key=='Escape')done(null)}})}
function blzAskButton(label){const b=document.createElement('button');b.className='blzask';b.textContent=label||'⚡ Ask Blitzen';b.title='Ask Blitzen about this';return b}
function blzHook(W,title){if(!RD||!W||!W.body||BLZ.wins.has(W))return;
 if(title=='Notepad'){const bar=W.body.querySelector('.menubar');if(!bar||bar.querySelector('.blzask'))return;const b=blzAskButton();bar.appendChild(b);
  b.onclick=async()=>{const ta=W.body.querySelector('textarea');const sel=ta.value.slice(ta.selectionStart,ta.selectionEnd)||ta.value;const n=(W.el.querySelector('.t').textContent||'').replace(/ - Notepad$/,'');
   const qn=await blzAskDialog('Ask Blitzen about '+(sel==ta.value?'this file':'the selection'),'For example: explain this, or find the mistake');if(!qn)return;
   blzAskFrom(n,qn,'```'+({PY:'python',LUA:'lua',JS:'js',CPP:'cpp',C:'cpp',HTML:'html'}[(n.split('.').pop()||'').toUpperCase()]||'')+'\n'+sel.slice(0,12000)+'\n```')}}
 else if(title=='Code Editor'){const bar=W.body.querySelector('.ceb');if(!bar||bar.querySelector('.blzask'))return;const b=blzAskButton();bar.appendChild(b);
  b.onclick=async()=>{const ta=W.body.querySelector('.ceta'),lg=(W.body.querySelector('.lg')||{}).value;const sel=ta.value.slice(ta.selectionStart,ta.selectionEnd)||ta.value;
   const qn=await blzAskDialog('Ask Blitzen about '+(sel==ta.value?'this file':'the selection'),'For example: explain this, add comments, or find the mistake');if(!qn)return;
   const lang=lg=='luau'?(luauDialect(sel)=='pilot'?'pilot':'luau'):{lua:'blocklua',js:'js',py:'python',c:'cpp'}[lg]||'';blzAskFrom('the code',qn,'```'+({lua:'lua',luau:lang=='pilot'?'pilot':'luau',js:'js',py:'python',c:'cpp',html:'html'}[lg]||'')+'\n'+sel.slice(0,12000)+'\n```',{lang})}}
 else if(title=='BlockLua Builder'){const row=W.body.querySelector('.r')&&W.body.querySelector('.r').parentElement;if(!row||row.querySelector('.blzask'))return;
  const b=blzAskButton('⚡ Make blocks…');row.appendChild(b);
  b.onclick=async()=>{const qn=await blzAskDialog('What should the blocks do?','For example: ask for a name and greet it three times');if(!qn)return;
   blzAskFrom('blocks',qn,null,{lang:'blocklua',blocks:true,onBlocks:t=>blzToBlocks(t)})}}}
{const _w3=win;win=function(...a){const W=_w3.apply(this,a);try{const t=String(a[0]);if(/^(Notepad|Code Editor|BlockLua Builder)$/.test(t))queueMicrotask(()=>blzHook(W,t))}catch(e){}return W}}
/* the Terminal: "Ask Blitzen" sends the last screenful (a command and its error) */
{const _dt=termUI;termUI=function(W){const r=_dt(W);try{const bar=W.body.querySelector('.dtbar');if(RD&&bar&&!bar.querySelector('.blzask')){const b=blzAskButton('⚡ Ask');b.title='Ask Blitzen about what the terminal shows';bar.insertBefore(b,bar.querySelector('.dtfm'));
  b.onclick=async()=>{const t=W.term&&W.term.cur();if(!t)return;let lines=[];if(t.kind=='cmd')lines=t.box.innerText.split('\n').filter(x=>x.trim());else{const buf=t.s.t.buffer.active;for(let i=Math.max(0,buf.length-60);i<buf.length;i++){const l=buf.getLine(i);if(l){const s=l.translateToString(true);if(s.trim())lines.push(s)}}}
   const qn=await blzAskDialog('Ask Blitzen about the terminal','For example: why did this fail?');if(!qn)return;blzAskFrom('the terminal',qn,'```\n'+lines.slice(-40).join('\n')+'\n```')}}}catch(e){}return r}}

/* ---------- Start menu, keyboard, Settings › Apps › Blitzen ---------- */
regApp('blitzen',{name:'Blitzen',icon:'⚡',kw:'blitzen assistant ai chat code help lua blocklua javascript python c++ offline',open:()=>blitzenApp(),re:/^(Blitzen|Set up Blitzen)/});
{const _sma=startMenuApps;startMenuApps=function(){_sma();const ul=$('#menu ul');if(!ul||!RD)return;ul.querySelectorAll('li.blzv').forEach(x=>x.remove());if(!USER||ld('bd95blzoff',false))return;
 const before=ul.querySelector('li[data-a=settings]')||ul.querySelector('li[data-a=run]');const li=document.createElement('li');li.className='rapp blzv';li.dataset.v25='blitzen';li.tabIndex=0;li.textContent='⚡ Blitzen';
 li.onclick=e=>{e.stopPropagation();$('#menu').style.display='none';blitzenApp()};li.onkeydown=e=>{if(e.key=='Enter')li.click()};ul.insertBefore(li,before)}}
addEventListener('keydown',e=>{if(RD&&e.ctrlKey&&e.altKey&&(e.key=='b'||e.key=='B')&&USER){e.preventDefault();blitzenApp()}});
{appsPanel=__after(appsPanel,function(c,W){if(!RD)return;
 const d=sp(c,`<h4 class='sh4'>Blitzen (assistant)</h4><div class='bset'><div class='msg'>Checking…</div></div>`);const b=d.querySelector('.bset');
 const draw=async()=>{const st=await blzStatus();if(!st){b.innerHTML=ttUi`<div class='msg'>This Rudolf OS has no Blitzen.</div>`;return}
  const off=ld('bd95blzoff',false),keep=ld('bd95blzkeep',true),sp2=ld('bd95blzspeed',null);
  b.innerHTML=ttUi`<table class='tmt'><tbody><tr><td>Model</td><td>${st.installed?st.model||'Blitzen':'not downloaded'}</td></tr>${st.installed?ttUi`<tr><td>Size</td><td>${fmtB(st.size||0)}</td></tr><tr><td>Licence</td><td>${st.licence||''}</td></tr>`:''}
   <tr><td>Running now</td><td>${st.loaded?'yes':'no (starts when you ask)'}</td></tr><tr><td>Free memory</td><td>${fmtB(st.mem||0)} (needs ${fmtB(st.need||0)})</td></tr>
   <tr><td>Last answer</td><td>${sp2&&sp2.tps?sp2.tps.toFixed(1)+' tokens per second':'–'}</td></tr><tr><td>Python in Debian</td><td>${st.python?'installed':st.debian?'not installed':'Debian not set up'}</td></tr><tr><td>C++ compiler in Debian</td><td>${st.cpp?'installed':st.debian?'not installed':'Debian not set up'}</td></tr></tbody></table>
   <label class='chk'><input type='checkbox' class='bkp'${keep?' checked':''}> Keep chats in Documents › Blitzen</label>
   <label class='chk'><input type='checkbox' class='bof'${off?' checked':''}> Turn Blitzen off for all accounts</label>
   <div class='rmrow' style='justify-content:flex-start'><button class='bop'>${st.installed?'Open Blitzen':'Download…'}</button>${st.loaded?ttUi`<button class='bun'>Unload now</button>`:''}${st.installed?ttUi`<button class='brm'>Remove the model…</button>`:''}</div><div class='msg bmsg'></div>`;
  const msg=b.querySelector('.bmsg');b.querySelector('.bkp').onchange=e=>svj('bd95blzkeep',e.target.checked);
  b.querySelector('.bof').onchange=async e=>{if(!isAdmin()&&!await elevate('Turn Blitzen on or off')){e.target.checked=!e.target.checked;return}svj('bd95blzoff',e.target.checked);startMenuApps()};
  b.querySelector('.bop').onclick=()=>blitzenApp();
  const un=b.querySelector('.bun');if(un)un.onclick=async()=>{try{await lxApi('ai/unload')}catch(e){return msg.textContent=e.message}draw()};
  const rm=b.querySelector('.brm');if(rm)rm.onclick=async()=>{if(!await elevate('Remove Blitzen\'s model (your saved chats stay)'))return;try{await lxApi('ai/remove')}catch(e){return msg.textContent=e.message}msg.textContent='Removed.';setTimeout(draw,600)}};
 draw()},"blitzen26.js");}
