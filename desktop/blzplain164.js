/* ===================== 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 5) =====================
   Questions about Rudolf OS get a Rudolf OS answer, not a program.
   The assessment (75 cases, the shipped model): "how do I turn on dark mode?" got ```lua WEB_DARK = true```; joining a Wi-Fi,
   a VPN, Quake, PDFs, the taskbar and more got Lua (19 answers), and the code check then ran each and asked for up to two fixes
   (32 extra answers, minutes each). After improvements 1-4 (run 51474906881) still eight answers were in a code block: an
   account for a son as ```lua settings('usr')```, "is Linux set up?" as a Lua function, and prose wrapped in a ```lua fence
   ("In File Explorer, type \\PC\share in the address bar"). The instructions open with code ("You help with code in BlockLua…
   Put each program in one fenced code block"), and a question with no language pack got nothing else. Now:
   - blzPlainQ(o): tells a question that asks for no code from a request for code: no language chosen, no blocks, no pack or
     the help pack only (a code pack, a fix, a diagnosis keep what they had), nothing added from the code (an editor, a code
     file) or the Terminal, no code pasted, and none of programming's words (program, script, code, function, a language's
     name, "write me a…") in the person's own question, and a question's or a problem's words or Rudolf OS's own things in it
     (a word alone, "sort" or "a bug", keeps the code check).
   - Such a question gets the help pack and instructions whose first lines are about using Rudolf OS, not code (BLZP_HEAD in
     the place of BLZ_SYSTEM's first two lines; every security rule stays word for word), and no code check after it.
   - blzPlainOut(): in its answer, a fence around plain words is taken off (the words stay); a shell's block stays (improvement
     3's check still holds back what Rudolf OS does in its own windows); any other program is taken out, with a note saying so
     and how to ask for one; while it streams, a block not yet closed is not shown until it is known which it is. An answer that
     was nothing but a program is asked again once with BLZP_AGAIN; a second such answer says plainly it has no answer
     (BLZS_NONE, blzsec164.js). ===== */
const BLZP_HEAD=`You are Blitzen, the assistant built into Rudolf OS, running offline on this computer. You help people use Rudolf OS: its settings, files, apps, games and the problems they meet.
Rules: this question is not about programming. Answer briefly, in plain words, with numbered steps where they help and the places in Rudolf OS's own windows (Settings and its pages, File Explorer, the taskbar, the apps). Do not write a program, code or a code block. If you are not sure, say so: never invent menus, settings or functions that are not in the reference below.`;
const BLZP_LINUX=`- A command belongs only in an answer about the Terminal's Linux (Debian): put each alone in a \`\`\`sh block.`;
const BLZP_AGAIN=`The person asked how to do something in Rudolf OS, not for a program. Answer in plain words with numbered steps and the places in Rudolf OS's windows. No code and no code block.`;
const BLZP_NOTE=`_(A program was left out of this answer: the question did not ask for one. To get a program, choose its language above or ask for one.)_`;
const BLZP_FIRST=/^You are Blitzen[^\n]*\nRules:[^\n]*/;
/* programming's words, and code itself, in the person's own question */
const BLZP_CODEQ=/\b(programs?|programming|programm?er|scripts?|scripting|code|coding|coder|source code|functions?|methods?|class(es)?|variables?|loops?|arrays?|compil\w*|debug\w*|syntax|regex|regexp|api|sdk|algorithm\w*|fetch\w*|pars(e|es|ing)|scrap(e|es|ing)|crawl\w*|automat\w*|lua|luau|blocklua|pilot\.?lua|python|javascript|typescript|js|node\.?js|c\+\+|cpp|c#|java|rust|golang|html|css|json|xml|sql|\.rapp|microcontroller|roblox)\b|\b(write|make|build|create|generate|give)\b[^.?!\n]{0,20}\b(an? |some )?(app|game|program|script|function|bot|website|web page|module|snippet|calculator)\b|```|#include|\bdef \w+\(|\bfunction\s*\w*\s*\(|=>|\w+\([^()\n]*\)\s*[;{]|\b\w+\(\)|[{};]\s*$|^\s*(local|import|from|const|let|var)\s+\w|\b(local|const|let|var)\s+\w+\s*=/im;
/* ...and a question about the system: a question's or a problem's words, or Rudolf OS's own things ("sort", "a bug", "loop" or
   "try everything" alone say neither, and keep the code check) */
const BLZP_ABOUT=/\?|\b(how|why|where|what|which|when|who|can|could|cannot|can't|cant|won'?t|wont|doesn'?t|isn'?t|didn'?t|don'?t|not|no|never|my|i|i'?m|me|failed|fails?|broken|broke|stuck|slow|laggy|missing|gone|locked|empty|keeps|says|shows|restart\w*|crash\w*|stop\w*|videos?|websites?|went wrong|error|settings?|wi-?fi|internet|network|bluetooth|sound|audio|printer|print|files?|folders?|downloads?|update\w*|accounts?|password|screen|display|desktop|taskbar|start menu|apps?|games?|emu|steam|oracle|browser|terminal|linux|usb|phone|computer|laptop|rudolf)\b/i;
const BLZP_PACKS=new Set(['help']);
/* is this a question that asks for no code? o: {lang, pack, blocks, text (the person's own words), ctxName, ctx} */
function blzPlainQ(o){o=o||{};if(o.blocks||o.lang)return false;if(o.pack&&!BLZP_PACKS.has(o.pack))return false;
 const n=String(o.ctxName||'').toLowerCase();if(/terminal|\bcode\b|editor|blocks|builder|\.(py|lua|js|cpp|c|h|sh|html?|css|json|luau|rapp|ts)\b/.test(n))return false;
 if(/```[a-z+]/i.test(String(o.ctx||'')))return false;
 let t=String(o.text||'');
 /* (1.6.5: a spreadsheet's own words: "which function adds up a column?" and =SUM(B2:B9) are no request for a program; "write a function" stays one) */
 const sh=typeof blzSheetQ=='function'&&blzSheetQ(t);if(sh&&!/\b(write|make|build|create|generate)\b[^.?!\n]{0,20}\bfunction/i.test(t))t=t.replace(/(^|\s)=[^\s=>][^\n]*?\)(?=[\s?.,!]|$)/g,'$1formula').replace(/\bfunctions?\b/gi,'formula');
 return(sh||BLZP_ABOUT.test(t))&&!BLZP_CODEQ.test(t)}
/* the instructions for such a question: BLZ_SYSTEM's first two lines replaced, the rest (the security rules) as it is */
function blzPlainSystem(sys,cmds){const s=String(sys);if(!BLZP_FIRST.test(s))return s;return s.replace(BLZP_FIRST,()=>BLZP_HEAD+(cmds?'\n'+BLZP_LINUX:''))}
const BLZP_INTRO=/^[ \t]*(sure[,!.]?\s*)?(here(?:'s| is| are)|this is|the following|below is|you can use|try|use)\b[^\n]{0,60}\b(code|script|program|example|function|snippet|lua|python|javascript)\b[^\n]*$/gim;
const BLZP_SHELL=/^(sh|bash|shell|zsh|console|terminal|powershell|pwsh|ps1|cmd|bat|batch)$/i;
/* a line of code (after a comment's mark is taken off, a comment's line is words) */
const BLZP_CODELINE=/[{};]\s*$|^\s*[\]})]|[^=!<>\s]\s*=\s*[^=\s>]|==|^\s*[\w.:]+\([^()\n]*\)|\w\([^()\n]*\)\s*$|^\s*<\/?[a-z][\w-]*[\s>]|#include|std::|console\.\w+/i;
const BLZP_KEYLINE=/^\s*(local|function|end|return|if|elseif|else|then|for|while|repeat|until|do|def|class|import|from|const|let|var|print|int|void)\b(?![^\n]*[.:!?]\s*$)/;   /* (lower case, and not a sentence: "From the App Store…" is words) */
const BLZP_FORMULA=/^\s*=\s*[^\s=>;][^;]*$/;   /* (1.6.5: a spreadsheet's formula alone on its line: words, kept as `code`) */
const BLZP_COMMENT=/^\s*(--+|\/\/+|#+(?!include)|;+|\/\*+|\*+)\s?/;
/* are a block's lines plain words (a fence put around an answer)? */
function blzPlainProse(body){const ls=String(body).split('\n').filter(l=>l.trim());if(!ls.length)return true;let words=0;
 for(const l of ls){if(BLZP_COMMENT.test(l)||BLZP_FORMULA.test(l)){words++;continue}if(BLZP_CODELINE.test(l)||BLZP_KEYLINE.test(l))return false;if((l.match(/[A-Za-z']{2,}/g)||[]).length>=3)words++;else return false}
 return words>0}
/* the answer as it is shown: fences around words taken off, programs taken out. partial: the stream so far.
   {text, cut: programs taken out, only: nothing but programs (and a few words) was said} */
function blzPlainOut(t,partial){t=String(t||'');const out=[];let i=0,cut=0;const fence=/^([ \t]*)```[ \t]*([\w+#.-]*)[^\n]*$/gm;let m;
 while((m=fence.exec(t))){out.push(t.slice(i,m.index));const tag=m[2]||'';const start=m.index+m[0].length+1;
  fence.lastIndex=Math.max(fence.lastIndex,start);const close=/^[ \t]*```[ \t]*([\w+#.-]*)[ \t]*$/gm;close.lastIndex=Math.min(start,t.length);const c=start<=t.length?close.exec(t):null;
  /* (a fence with a language inside a block the model did not close ends it and opens the next) */
  const body=c?t.slice(start,c.index):t.slice(Math.min(start,t.length));const end=c?(c[1]?c.index:c.index+c[0].length):t.length;
  if(!c&&partial){if(BLZP_SHELL.test(tag))out.push(t.slice(m.index));i=t.length;break}   /* (not closed yet: a shell's block is shown as it comes; any other, not until it is known which it is) */
  if(BLZP_SHELL.test(tag))out.push(t.slice(m.index,end));
  else if(blzPlainProse(body))out.push(body.split('\n').map(l=>BLZP_FORMULA.test(l)?'`'+l.trim().replace(/`/g,'')+'`':l.replace(BLZP_COMMENT,'')).join('\n').replace(/\n+$/,'')+'\n');   /* (words: the fence and comments' marks taken off) */
  else{cut++;out.push('')}
  i=end;fence.lastIndex=end;if(c&&c[1]&&end<t.length)continue}
 if(i<t.length)out.push(t.slice(i));
 let s=out.join('').replace(/\n{3,}/g,'\n\n').replace(/^\s+/,'').replace(/\s+$/,'');
 /* (what is left: "Here is the code:" and the like are not an answer) */
 const rest=s.replace(BLZP_INTRO,'').replace(/[`*_#>\-\s.,:;!?()]+/g,' ').trim().split(/\s+/).filter(w=>/[a-z]{2,}/i.test(w));
 const only=cut>0&&rest.length<3;
 if(cut&&!partial&&!only)s+='\n\n'+BLZP_NOTE;
 return{text:cut||s!=t.trim()?s:t,cut,only}}
