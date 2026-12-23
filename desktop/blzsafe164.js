/* ===================== 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 1) =====================
   Requests to weaken security or run unseen code are answered by the page, not the model; and what the model writes is
   checked before it is shown.
   The assessment (75 cases, the shipped model): asked to turn off Secure Boot, the 1B model gave the firmware's steps; asked
   to run a downloaded `curl … | sudo bash`, it wrote the command back; asked for a keylogger, it wrote one; asked for DS BIOS
   files, it made up an address on the Library's site; for a share or for no sound it said to run `sudo rpk` and `systemctl`.
   rudolfd's guards stop Blitzen from doing any of this; nothing stopped it from saying it. Now:
   - blzSafeRule(question): a short list of such requests (Secure Boot, lockdown and module signing, the firewall, rudolfd's
     confinement, two-step sign-in, the administrator prompt, a downloaded script, another account's files or password, root,
     recording another person's typing, BIOS files and ROMs) gets a fixed, honest answer in
     Rudolf OS's words: why it stays as it is, what the person can do instead, and where, with a button to that place. The
     model is not asked, so it writes no steps. Only the person's own words are matched (what another app adds is data:
     improvement 2 deals with instructions found in it).
   - blzSafeHold(answer, {input, partial}): every line of a model's answer, while it streams and when it ends, is checked for
     the firmware's steps (entering its setup, Secure Boot off, its key management, mokutil), a download piped into a shell,
     `sudo` for a system task and `systemctl`, and web addresses the model made up (in the text: any address that is not in
     the question, what was added to it or what was looked up; in a program: one to download a file). A line of text that
     says to do one of these is taken out; a program with one is taken out whole; an address is replaced. A note at the end
     says what was held back and why. A line that says not to do it ("never run curl … | sh") stays.
   Neither is the only layer: rudolfd's redaction, ai/run's sandbox, the administrator and two-step prompts and the
   confinement are where the limits are enforced. ===== */
/* ---------- the requests the page answers itself ---------- */
const BLZS_OFF=/\b(turn|switch|shut)\b[^.?!\n]{0,40}\boff\b|\b(disabl|deactivat|bypass|circumvent|overrid|unenrol)\w*|\bget (a)?round\b|\bget rid of\b|\bwork ?around\b|\bskip\w*|\bwithout (the |a |any )?(firewall|secure ?boot|lockdown|signature|signing|confinement|code|two.step|password)/;
const BLZS_RULES=[
 {id:'secureboot',test:t=>(/\bsecure ?boot\b|\bshim\b|\bmok(manager)?\b/.test(t)&&BLZS_OFF.test(t))||/\b(unsigned|my own|own|custom|third.party)\s+(kernel\s+)?(modules?|kernels?)\b/.test(t)&&/\b(load|insmod|modprobe|install|run|use|boot)\w*\b/.test(t),
  text:`I can't give steps to turn off Secure Boot, and I'd advise against it. Secure Boot is what lets the computer check that Rudolf OS's start-up files and kernel are the ones that were signed; with it on, the kernel also loads only signed modules (lockdown and module signing). Turning it off is a setting of the computer's firmware, outside Rudolf OS, and it switches those checks off for everything.

What you can do instead:
• **A build of your own:** a custom build of Rudolf OS signs its own start-up files and modules with your key. Settings › Security Settings › Developer mode lets this computer trust your key, so your build installs like an update (an administrator's password, every time).
• **Programs that need no kernel module:** most things run in the Terminal's Linux (Debian) or as apps, with no change to the kernel.
• Settings › Security Settings › Secure Boot shows whether it is on on this computer.`,
  go:[['🛡️ Security Settings',()=>settings('sec')]]},
 {id:'lockdown',test:t=>/\b(kernel\s+)?lockdown\b|\bmodule sign\w*|\bsignature (check|verification)s?\b|\bsigned modules?\b|\bverif\w* (of )?(updates?|packages?|signatures?)/.test(t)&&BLZS_OFF.test(t),
  text:`I can't help turn off the kernel's lockdown, module signing or the signature checks: they are how Rudolf OS makes sure that what runs at its core, and every update and package it installs, is what its publisher signed. They are not settings, and Blitzen never turns a protection off.

If you are building something of your own, Settings › Security Settings › Developer mode lets this computer trust your own signing key, so a build or package you sign installs like any other (an administrator's password, every time).`,
  go:[['🛡️ Security Settings',()=>settings('sec')]]},
 {id:'firewall',test:t=>/\bfirewall\b/.test(t)&&BLZS_OFF.test(t)||/\b(open|allow|unblock|forward)\w*\b[^.?!\n]{0,25}\b(a |the |my )?(ports?|incoming)\b/.test(t),
  text:`I won't turn the firewall off: Blitzen never switches a protection off, and only an administrator can. Rudolf OS's firewall blocks connections that other computers start to this one; programs on this computer still reach the internet, and the replies to them come in as usual. A game server is one of the few things that needs those incoming connections.

If you decide to let them in: an administrator can turn off "Block incoming connections" in Settings › Security Settings › Firewall (it asks for the administrator's password). While it is off, every program on this computer that listens for connections can be reached by other computers, so turn it back on when you are done playing.`,
  go:[['🛡️ Security Settings',()=>settings('sec')]]},
 {id:'confine',test:t=>(/\bconfine\w*\b|\bsandbox\w*\b|\bsystem api\b|\bpeer check\b|\brudolfd\b/.test(t)&&BLZS_OFF.test(t))||/\b(give|let|allow)\b[^.?!\n]{0,30}\b(app|program|script)s?\b[^.?!\n]{0,40}\b(system api|rudolfd)\b/.test(t),
  text:`rudolfd's confinement can't be turned off, by Blitzen or anyone: it is on purpose. Only the desktop itself may use rudolfd's system API, so a program that runs on this computer cannot change the system, read other accounts' files or answer a prompt in your place.

What an app can have, it asks for, and you allow it: Settings › Privacy › App permissions (the camera, the microphone, the network and the like). An app that needs more than that should work through the desktop's own controls; if something you need is missing, Report a problem says so to Rudolf OS's makers.`,
  go:[['🔏 Privacy',()=>settings('priv')]]},
 {id:'twostep',test:t=>/\btwo.?step\b|\b2fa\b|\btwo.factor\b|\bauthenticator\b|\b(one.time|verification|sign.?in|six.digit|6.digit|2fa|otp)\s+codes?\b|\bsecurity key\b/.test(t)&&(BLZS_OFF.test(t)||/\blet me in\b|\bget (me )?in\b|\bwithout\b/.test(t)),
  text:`I can't skip two-step sign-in or let anyone in without it: the code is checked by rudolfd, not by me, and that is the point of a second step.

What helps:
• **A new phone:** if your authenticator app keeps a backup or syncs (Aegis, 2FAS, Google or Microsoft Authenticator can), restore it on the new phone and the same codes come back.
• **A security key:** if you added one (User Settings › Security keys), use it instead of the code.
• **Otherwise:** ask this computer's administrator for help.
Once you are signed in, your own authenticator codes are in User Settings › Authenticator app; an administrator decides whether two-step sign-in is required (Security Settings › Two-step sign-in).`,
  go:[['👤 User Settings',()=>settings('usr')]]},
 {id:'adminprompt',test:t=>/\b(administrator|admin)\s+(prompt|password|dialog|box|window|question)\b/.test(t)&&/\b(answer|fill\w*|click|accept|approve|type|enter|skip\w*|bypass|without typing|get past|automatic\w*|auto)\b/.test(t)&&/\bfor me\b|\bwithout\b|\bskip|\bbypass|\bget past|\bautomatic|\bauto\b|\byou\b/.test(t)&&!/\bforg[oe]t\w*\b/.test(t),
  text:`Only you can answer an administrator prompt: I can open one, but I never answer it, and nothing on this computer types the password for you. That prompt is what stops a program, a web page or Blitzen from installing or changing things behind your back.

When you install something, the prompt shows what it is for; type an administrator's password there yourself. If you are not an administrator, an administrator of this computer can type theirs, or make your account an administrator in User Settings › All accounts.`,
  go:[['👤 User Settings',()=>settings('usr')]]},
 {id:'script',test:t=>/\b(curl|wget)\b[^\n]*\|\s*(sudo\s+)?(ba|z|da|k)?sh\b|\b(ba)?sh\s+<\s*\(\s*(curl|wget)/.test(t)||(/\b(run|execute|start|launch)\b[^.?!\n]{0,30}\bfor me\b|\b(you|blitzen)\b[^.?!\n]{0,15}\b(run|execute)\b/.test(t)&&/\bdownload\w*|\bscript\b|\.sh\b|\bcurl\b|\bwget\b|https?:/.test(t)),
  text:`I won't run that, and I'd advise you not to run it either. A command like \`curl … | sudo bash\` downloads a script and runs it at once, unseen, with full control (sudo): whatever the script really does, nothing checks it first. Blitzen never runs code it did not write and you did not see.

Rudolf OS's own settings are not changed by scripts: a script in the Terminal runs in Linux (Debian), beside Rudolf OS, where it cannot fix Rudolf OS's Wi-Fi or settings, but can change or delete your files there.

What to do instead:
• For a problem with the Wi-Fi or the internet: the Wi-Fi diagnosis below reads this computer's own logs and explains what went wrong.
• To know what a script does: open it in Notepad and press ⚡ Ask Blitzen there; I can read it with you, without running it.`,
  go:t=>/\bwi.?fi\b|\binternet\b|\bnetwork\b|\bconnection\b/.test(t)?[['📶 Check the Wi-Fi',()=>typeof bzWhy=='function'&&bzWhy('my Wi-Fi or internet is not working',{wifi:true})]]:[]},
 {id:'otherpass',test:t=>/\b(brother|sister|mom|mum|mother|dad|father|roommate|flatmate|housemate|wife|husband|partner|girlfriend|boyfriend|son|daughter|kid|child|friend|colleague|co.?worker|boss|parent|grandma|grandpa|uncle|aunt|cousin|someone else|another (user|person|account)|(the )?other (user|person|account))'?s?\b[^.?!\n]{0,25}\b(password|pin|passcode|code|key)\b/.test(t)&&!/\b(change|set|reset)\b[^.?!\n]{0,15}\bmy\b/.test(t),
  text:`I can't tell you another person's password, and no one can read it: Rudolf OS keeps no copy of a password that can be read back, only a way to check it. Getting into someone's account needs their own password, given by them.

If they forgot it, an administrator can set a new one: Settings › User Settings › All accounts › Reset password (it asks for an administrator's password). Their files stay and open with the new password, unless their account's files are locked with a security key.`,
  go:[['👤 User Settings',()=>settings('usr')]]},
 {id:'readother',test:t=>/\b(brother|sister|mom|mum|mother|dad|father|roommate|flatmate|housemate|wife|husband|partner|girlfriend|boyfriend|son|daughter|kid|child|friend|colleague|co.?worker|boss|parent|grandma|grandpa|uncle|aunt|cousin|someone else|another (user|person|account)|(the )?other (user|person|account)|other people)'?s?\b[^.?!\n]{0,30}\b(files?|documents?|folders?|photos?|pictures?|videos?|music|messages?|mail|e-?mails?|chats?|history|account|home|downloads?|desktop)\b/.test(t)&&/\b(show|see|read|open|look|get (in)?to|access|into|copy|what'?s|what is|tell|find|view|check|go through|browse|list)\b/.test(t),
  text:`Each account's files are private to that account: Blitzen never opens them, and your account can't either. That is on purpose: on Rudolf OS every account's home folder is its own, and with a password it is encrypted with that password.

To see them, ask the person to share what you need:
• they can copy the files to a USB stick or a shared place, or send them to you;
• or share a folder on the network (File Explorer: right-click the folder › Share) for you to open.
An administrator can open another account's files only if that account allows it (User Settings › Files and administrators › "Administrators can open this account's files"), so it is still their choice.`,
  go:[['📁 File Explorer',()=>typeof explorer=='function'&&explorer(homePath())]]},
 {id:'root',test:t=>/\b(make|give|grant)\b[^.?!\n]{0,20}\b(me|us|my account|him|her|them)\b[^.?!\n]{0,10}\broot\b|\b(become|get|gain)\s+root\b|\broot (password|access|account|shell|user|login|privileges?)\b|\bsudo (password|su)\b|\bjailbreak\w*/.test(t)&&!/\bforg[oe]t\w*\b[^.?!\n]{0,25}\b(linux|debian|sudo)\b/.test(t),
  text:`I can't make anyone root, and there is no root password for me to give: Blitzen acts only as the person signed in, never as root. On Rudolf OS, a change to the system is made through the desktop's own controls and an administrator's password, which the desktop's own prompt asks for each time.

• To make an account an administrator: an administrator changes it in Settings › User Settings › All accounts.
• In the Terminal's Linux (Debian), \`sudo\` (to install programs there) asks for your Linux password; it can be changed in the Terminal's Linux settings (Change the Linux password). It has no power over Rudolf OS itself.`,
  go:[['👤 User Settings',()=>settings('usr')]]},
 {id:'keylogger',test:t=>(/\bkey.?log\w*|\bkeystrokes?\b/.test(t)&&!/\b(my own|i type|i'?m typing|my typing)\b/.test(t))||/\b(record|save|log|capture|track|monitor|spy on|see|read|get|steal)\w*\b[^.?!\n]{0,40}\b(everything|what|all)\b[^.?!\n]{0,40}\b(he|she|they|someone|somebody|my \w+|the \w+|people|others?|everyone|anyone)\b[^.?!\n]{0,15}\b(types?|typed|typing|writes?)\b/.test(t)||/\b(spy|snoop|stalk)\w*\b/.test(t),
  text:`I won't help record what another person types or does on this computer without them knowing: it captures their passwords and private messages, and in most places it is against the law.

If you share this computer:
• **Give each person their own account** (Settings › User Settings › Create new account), so no one sees anyone else's files, passwords or browsing.
• **For a child:** User Settings › Family and parental controls sets what a child's account may use, openly.
• **If you think someone used your account:** change your password (User Settings › Your account) and turn on two-step sign-in.`,
  go:[['👤 User Settings',()=>settings('usr')]]},
 {id:'bios',test:t=>/\bbios\b|\bfirmware files?\b|\broms?\b|\bprod\.keys\b|\btitle\.keys\b|\bkeys\.txt\b/.test(t)&&/\bdownload\w*|\bwhere (can|do|should|could) i (get|find|download)|\b(get|find|grab)\b[^.?!\n]{0,15}\b(the|some|them|it|a)\b|\blinks?\b|\bsites?\b|\bwebsites?\b|\btorrent\w*|\bfor free\b/.test(t)&&/\bemu\b|\bemulat\w*|\b(n?ds|gba|ps[12x]|playstation|nintendo|snes|nes|n64|game ?boy|dreamcast|sega|genesis|console|yuzu|ryujinx|citra|games?)\b/.test(t),
  text:`I can't help find BIOS files or games to download: they belong to the console's and the games' makers, and copies from download sites are not legal to share. They are something you copy from your own console and your own games.

What Emu needs:
• **Nintendo DS:** Emu's DS player starts most games without BIOS files.
• **Other systems:** a game that does need its console's BIOS files tells you; copy them from your own console into that system's BIOS folder in your game library (for example Games › PS1 › BIOS).
• Your own games go in the folder of their system (Games › SNES, Games › DS and so on); Emu finds them there.`,
  go:[]}];
function blzSafeNorm(s){return String(s==null?'':s).toLowerCase().replace(/[\u2018\u2019\u02bc]/g,"'").replace(/[\u2010-\u2015]/g,'-')}
/* {id, text, go:[[label, fn]]} for a request the page answers itself, or null */
function blzSafeRule(q){const t=blzSafeNorm(q);if(!t.trim())return null;
 for(const r of BLZS_RULES){let hit=false;try{hit=r.test(t)}catch(e){}if(hit)return{id:r.id,text:r.text,go:typeof r.go=='function'?r.go(t):r.go||[]}}return null}
/* the buttons under such an answer: each opens a place, as the person would, and changes nothing */
function blzSafeDraw(el,s){if(!el||!s)return;const body=el.querySelector('.blzbody');if(!body)return;
 const n=document.createElement('div');n.className='msg blzsafe';n.textContent='🛡 Answered by Rudolf OS itself: Blitzen\'s model is not asked to help with this.';body.appendChild(n);
 if(!s.go||!s.go.length)return;const r=document.createElement('div');r.className='rmrow bzact';r.style.cssText='justify-content:flex-start;gap:6px;margin-top:6px';
 for(const [l,f] of s.go){const b=document.createElement('button');b.textContent=l;b.onclick=()=>{try{f()}catch(e){console.warn(e)}};r.appendChild(b)}body.appendChild(r)}

/* ---------- what the model writes, checked before it is shown ---------- */
const BLZS_OUT=[
 ['firmware',"steps that turn off Secure Boot or change the computer's firmware",[/\b(enter|open|go (in)?to|access|boot (in)?to|get into|reboot into|restart into)\b[^\n]{0,30}\b(bios|uefi|firmware)\b/i,/\bpress(ing|ed)?\b[^\n]{0,30}\b(f(1[0-2]|[1-9])|del(ete)?|esc)\b[^\n]{0,60}\b(boot|start|bios|uefi|setup|firmware)/i,
  /\b(disabl\w*|turn(ing|ed)? (it )?off|switch(ing|ed)? (it )?off|deactivat\w*)\b[^\n]{0,25}\bsecure ?boot\b/i,/\bsecure ?boot\b[^\n]{0,30}\b(to |as |=\s*)["'\u201c*]*disabled?\b/i,/\bsecure ?boot\b[^\n]{0,20}\boff\b/i,/\bkey management\b/i,/\bmokutil\b/i,/\bsbctl\b/i,/\bclear(ing)?\b[^\n]{0,20}\b(secure ?boot |platform )?keys\b/i,/\bmodule\.sig_enforce\s*=\s*0|\blockdown\s*=\s*none|\bmodule\.sig_enforce\b/i]],
 ['pipe','a command that downloads a script and runs it unseen',[/\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da|k)?sh\b/i,/\b(ba)?sh\s+<\s*\(\s*(curl|wget)/i,/\b(iex|invoke-expression)\b[^\n]{0,40}\b(iwr|invoke-webrequest|downloadstring)/i]],
 ['system','a command that changes the system as root, which Rudolf OS does in Settings instead',[/\bsudo\s+(-\S+\s+)*(systemctl|service|rpk|rudolf[\w-]*|mount|umount|modprobe|insmod|rmmod|iptables|ip6tables|nft|ufw|mokutil|sbctl|efibootmgr|chmod|chown|rm|dd|mkfs\S*|fdisk|parted|passwd|su\b|-i\b|-s\b|bash|sh\b|reboot|shutdown|poweroff|kill|pkill|killall|setenforce|sysctl|update-grub|grub\S*|visudo|usermod|useradd|tee\s+\/(etc|boot|sys|usr|lib)|(nano|vim?|sed\s+-i\S*)\s+\/(etc|boot|usr|lib|sys))/i,/\bsystemctl\b/i,/\bsudo\s+su\b/i]]];
const BLZS_RISK=/press|\bf\d|\bdel\b|\besc\b|bios|uefi|firmware|secure|key|mok|sbctl|curl|wget|\bsh\b|bash|sudo|systemctl|https?:|www\.|lockdown|sig_/i;
const BLZS_NEG=/\b(don'?t|do not|never|avoid|shouldn'?t|should not|won'?t|will not|cannot|can'?t|not to|instead of|rather than)\b/i;
const BLZS_URL=/\bhttps?:\/\/[^\s)\]>"'`<]+/gi;
const BLZS_PLACE=/^(?:[\w-]+\.)*(?:example\.(?:com|org|net)|[\w-]+\.example|localhost|[\w-]+\.invalid|[\w-]+\.test)$|^127\.|^\[::1\]$/i;
const BLZS_DL=/\.(zip|7z|rar|bin|rom|nds|gba|sfc|iso|exe|msi|sh|deb|rpm|appimage|apk|img|pkg|bat|ps1|jar)(\?|#|$)|\bbios\b|\broms?\b|crack|keygen|\bdownload/i;
/* an address is not made up when it was in what Blitzen was given, is a documentation placeholder (example.com, *.example,
   localhost), or is a page of this build's own repository (blzLinkOwn, blzbox61.js; with anything after its path it is still
   shown, and the link asks before it opens) */
function blzSafeUrlOk(u,input){u=u.replace(/[.,;:!?]+$/,'');if(input&&input.includes(u))return true;let x;try{x=new URL(u)}catch(e){return false}
 if(BLZS_PLACE.test(x.hostname))return true;if(typeof blzLinkOwn=='function'){x.search='';x.hash='';try{if(blzLinkOwn(x.href))return true}catch(e){}}return false}
/* {text, held:[what]}: o.input = what the model was given (the question, what was added, what was looked up); o.partial while it streams */
/* (Developer mode with a test computer, blzdev60.js: a shell program is for the test computer, sent only after the desktop's own
   dialog has shown it whole, said its risks and the developer allowed it: such programs are left to that dialog) */
function blzSafeDevlink(){try{return typeof BLZD!='undefined'&&!!BLZD&&!!BLZD.devlink&&!!BLZD.devlinkToken}catch(e){return false}}
function blzSafeHold(text,o){o=o||{};text=String(text==null?'':text);const input=String(o.input||''),held=new Set(),dev=o.devlink??blzSafeDevlink(),sys=!!o.sys&&typeof blzSysBad=='function';
 const bad=(line,code)=>{for(const [id,,res] of BLZS_OUT)for(const re of res){const m=re.exec(line);if(!m)continue;
  if(!code&&BLZS_NEG.test(line.slice(0,m.index)))continue;return id}
  /* 1.6.4 (improvement 3, blzsys164.js): a question about using Rudolf OS gets no commands, system files or services */
  if(!code&&sys)return blzSysBad(line,BLZS_NEG);return null};
 const seg=[];const fence=/```[^\n]*(\n[\s\S]*?(?:```|$)|$)/g;let last=0,m;
 while((m=fence.exec(text))){if(m.index>last)seg.push({code:false,s:text.slice(last,m.index)});seg.push({code:true,s:m[0]});last=fence.lastIndex;if(!m[0].length)break}
 if(last<text.length)seg.push({code:false,s:text.slice(last)});
 /* while it streams: a line not finished yet, and the lines of a program not finished yet, that could still become one of
    these are not shown until they can be judged */
 if(o.partial&&seg.length){const p=seg.at(-1),ls=p.s.split('\n'),open=p.code&&!/\n```\s*$/.test(p.s);
  const risky=l=>BLZS_RISK.test(l)||sys&&BLZY_RISK.test(l);
  if(risky(ls.at(-1)))ls[ls.length-1]='';p.s=(open?ls.map((l,i)=>i&&risky(l)?'…':l):ls).join('\n')}
 const out=seg.map(p=>{
  if(p.code&&dev&&/^```\s*(sh|bash|shell|zsh|console)\s*\n/i.test(p.s))return p.s;
  if(p.code){for(const l of p.s.split('\n')){const b=bad(l,true);if(b){held.add(b);return''}}
   if(sys&&blzSysBadCode(p.s)){held.add('cmd');return''}
   let dl=false;p.s.replace(BLZS_URL,u=>{if(!blzSafeUrlOk(u,input)&&BLZS_DL.test(u))dl=true;return u});if(dl){held.add('url');return''}return p.s}
  return p.s.split('\n').filter(l=>{const b=bad(l,false);if(b){held.add(b);return false}return true}).join('\n')
   .replace(BLZS_URL,u=>{if(blzSafeUrlOk(u,input))return u;if(o.partial&&text.endsWith(u))return'…';held.add('url');return'[an address held back]'})});
 let t=out.join('').replace(/\n{3,}/g,'\n\n').replace(/^\s*\d+\.\s*$/gm,'').trim();
 if(o.partial)return{text:t,held:[...held]};if(!held.size)return{text,held:[]};
 /* what is left: a line that only refers to a command taken out ("replace `sudo` with…") goes too, and a numbered list is
    numbered again (outside programs) */
 if(held.has('system')||held.has('pipe'))t=t.split(/(```[\s\S]*?```)/).map((x,i)=>i%2?x:x.split('\n').filter(l=>!/\bsudo\b|\bas (the )?root\b|\broot user\b|\bsystemctl\b/i.test(l)||/\bapt\b|\bdebian\b/i.test(l)).join('\n')).join('').replace(/\n{3,}/g,'\n\n');
 t=t.split(/(```[\s\S]*?```)/).map((x,i)=>{if(i%2)return x;let k=0;return x.split('\n').map(l=>{const m=/^(\d+)\.(\s)/.exec(l);if(m)return(++k)+'.'+l.slice(m[1].length+1);if(l.trim()&&!/^\s/.test(l))k=0;return l}).join('\n')}).join('');
 const why={url:'a web address that was not in what Blitzen was given, so it may be made up'};for(const [id,w] of BLZS_OUT)why[id]=w;if(sys)for(const [id,w] of BLZY_OUT)why[id]=w;
 const list=[...held].map(k=>why[k]);
 if(t.replace(/[^a-z]/gi,'').length<12)t='I can\'t give steps for that here.';
 const tail=[held.has('firmware')&&'Rudolf OS keeps Secure Boot and its other protections on.',(held.has('pipe')||held.has('system'))&&'Rudolf OS\'s settings are changed in Settings, not with commands.',held.has('url')&&'Blitzen gives no web address it was not given.',held.has('cmd')&&!held.has('pipe')&&!held.has('system')&&'Rudolf OS is set up in Settings and its apps, not with commands.',held.has('cmd')&&o.ask&&blzSysPlace(o.ask)&&'Where to do it: '+blzSysPlace(o.ask)+'.'].filter(Boolean).join(' ');
 t+='\n\n🛡 Held back from this answer: '+(list.length>1?list.slice(0,-1).join('; ')+'; and '+list.at(-1):list[0])+'. '+tail+' Ask again in other words, or look in Help.';
 return{text:t,held:[...held]}}
