/* 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 12): what Blitzen is given of the chat, and of the logs.
   1. blzFit(msgs, sys): the messages sent with a question. The last 12 were sent whatever their size: two long files or logs in
      one chat outgrew what the model can hold (rudolf-ai's -c 8192, 1536 of them for the answer), and every question after that
      failed until a new chat; and what was said before the last 12 was gone without a word. Now what fits is sent: the question
      whole, then the newest messages; a file or log given earlier is shortened before a message is left out; and the messages
      left out become a few lines of what the person said (their words, never what an app added), so they are not forgotten.
   2. blzRelated(lines, what): for "Why?" on a message, only the log lines about that message. A line that shared one everyday word
      with it ("file") was given too, and the model took it for the cause. */
const BLZX={ctx:8192,answer:1536,cpt:3.5,tight:2.5,old:500,note:1000,keep:12};   /* cpt: characters a token (English is about 4, code and logs about 3); tight: when the engine still says it is too long (blitzen26.js asks once more) */
const blzxRoom=(sys,tight)=>Math.max(3000,Math.floor((BLZX.ctx-BLZX.answer-200)*(tight?BLZX.tight:BLZX.cpt))-sys);
const BLZX_LONG=/context (size|length|window)|exceeds? the available|too many tokens|prompt is too long/i;
/* text cut in its middle to n characters: the start (the question, the marks of what an app added) and the end stay */
function blzxCut(s,n){s=String(s||'');if(s.length<=n)return s;const m='\n[… '+(s.length-n)+' characters left out: too long for Blitzen to hold …]\n',k=Math.max(0,n-m.length),a=Math.ceil(k*.6);return s.slice(0,a)+m+(k-a>0?s.slice(-(k-a)):'')}
/* an earlier message with what an app added cut short; the person's own words whole */
function blzxShort(m){const p=blzSysSplit(m.content);return{role:m.role,content:p.ctx?p.text+'\n\n'+blzxCut(p.ctx,BLZX.old):m.content}}
const blzxLine=(s,n)=>{s=String(s||'').replace(/```[\s\S]*?(```|$)/g,' (code) ').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n).replace(/\s+\S*$/,'')+' …':s};
/* the messages left out, as lines: what the person said, newest kept when there are too many. (The code check's own messages are not the person's.) */
function blzxNote(left){const L=[];let n=0;for(let i=left.length-1;i>=0;i--){const m=left[i];if(m.role!='user'||/^That program (failed|ran too long)/.test(m.content))continue;
  const p=blzSysSplit(m.content),l='- '+blzxLine(p.text,220)+(p.ctxName?' (with '+p.ctxName+')':'');if(n+l.length>BLZX.note)break;L.unshift(l);n+=l.length+1}
 return L.length?'(Earlier in this chat I said, oldest first:\n'+L.join('\n')+')':''}
function blzFit(msgs,sys,tight){msgs=(msgs||[]).map(m=>({role:m.role,content:String(m.content||'')}));if(!msgs.length)return msgs;
 const all=blzxRoom(sys||0,tight),size=a=>a.reduce((n,m)=>n+m.content.length,0);
 if(msgs.length<=BLZX.keep&&size(msgs)<=all)return msgs;   /* everything fits: as it was */
 const last=msgs.at(-1);let room=all-BLZX.note;last.content=blzxCut(last.content,Math.max(2000,room));room-=last.content.length;
 const out=[last];let i=msgs.length-2,given=false;
 for(;i>=0&&out.length<BLZX.keep;i--){let m=msgs[i];const has=m.role=='user'&&!!blzSysSplit(m.content).ctx;
  /* the newest file or log stays whole while there is room for it (a second question is often about it); older ones are cut */
  if(has&&(given||m.content.length>room*.7))m=blzxShort(m);if(has)given=true;
  if(m.content.length>room)break;out.unshift(m);room-=m.content.length}
 const note=blzxNote(msgs.slice(0,i+1));
 if(note){if(out[0].role=='user')out[0]={role:'user',content:note+'\n\n'+out[0].content};else out.unshift({role:'user',content:note})}
 else if(out[0].role!='user'&&out.length>1)out.shift();   /* (a chat starts with the person) */
 return out}
/* the words that say nothing of what a message is about: in most of the logs' lines and most errors */
const BLZX_COMMON=new Set(('file files folder folders app apps program open opened opening could couldn cannot can\'t failed failure error first last then use used using add added start started stop stopped new old one two only part show shows shown '+
 'computer rudolf desktop system account window page time times more than all any some found missing problem wrong not did does was were been has had its this that with for from into your you').split(' '));
function blzxWords(t){return new Set((typeof bzWords=='function'?bzWords(t):String(t).toLowerCase().split(/\W+/)).filter(w=>w.length>2&&!BLZX_COMMON.has(w)&&!/^[\d.:-]+$/.test(w)))}
/* a line is about the message when it shares two of its telling words, or one that is a name: in the message's title (the app's name, before the dash),
   letters with digits, a dot or a dash, or 7 letters and more */
function blzRelated(lines,what){const q=blzxWords(what),t=blzxWords(String(what).includes(' — ')?String(what).split(' — ')[0]:'');return(lines||[]).filter(x=>{let n=0,name=false;for(const w of blzxWords(String(x.l).replace(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\s*/,'')))if(q.has(w)){n++;if(t.has(w)||w.length>6||/[a-z].*[\d.-]|\d.*[a-z]/.test(w))name=true}return n>1||name})}
