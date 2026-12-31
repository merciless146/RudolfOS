/* ===================== 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 6) =====================
   The help pack as a map of today's Rudolf OS.
   The help pack (blitzpacks26.js) described Rudolf OS as of 1.2: "Files", "Rudolf Prompt", Settings with three pages. Since
   improvement 5 every question that asks for no code gets it, and the model invented the rest: dark mode under "Appearance",
   "Previous Version" under "System", a background picture in Display Properties, a "Forgot Password" e-mail form (the
   evaluation's run 51474906881: set-dark, update-rollback, set-wallpaper, acct-forgot, acct-forgot-admin, game-quake).
   Now BLZ_PACKS.help is made when it is read, from what this page has:
   - Settings' pages by their own names (BLZH_SET; blzhelp164_t.js checks it against the Settings window's own list) and each
     page's sections as Settings' search knows them (SETIDX, the build's desktop/settings-index.json, made by
     setsearch59_t.js --write), Personalize's pages from PS_SEC() (personalize64.js), the apps from APPS by their names;
   - and the places and answers no list holds (BLZH_TASKS), each written from the module that makes the place, so a page or
     an app that is gone drops out of the map, and one added comes in with its name.
   Kept under 800 words (blzhelp164_t.js counts them). The first line stays, so a test or an older module can find the pack.
   - blzHelpPick(msgs, rest): the map takes about 1,600 of the model's 8,192 tokens; when the chat would not fit beside it (long
     files or logs earlier in the chat, blzctx164.js), its HOW TO part alone is sent, and if even that does not fit, only its
     first lines, so the newest file still reaches the model whole. ===== */
const BLZH_SET={disp:'Display Properties',vol:'Volume Controls',mm:'Multimedia Settings',net:'Network Settings',mob:'Mobile network',bt:'Bluetooth',web:'Oracle',sys:'System Settings',kbd:'Keyboard',mouse:'Mouse and touchpad',devs:'Devices',acc:'Accessibility',priv:'Privacy',sec:'Security Settings',health:'System health',usr:'User Settings',remote:'Remote access',stor:'Storage and backup',apps:'Apps',notif:'Notifications',upd:'Update and recovery',dev:'Developer',about:'About'};
/* the sections the map leaves out (page:section): a developer's, a test's, or a part of a section already named, not a place a person looks for */
const BLZH_SKIP=new Set(['sys:Idle windows','sec:Refused by the page\'s HTML check','sec:Confirm','sec:Quarantine','sec:Activity log','sec:System changes','web:Real browser tabs','web:Memory','mm:Plugins','mm:Folders and players',
 'sys:Clock','sys:Date','sys:Language','upd:System extensions','upd:Start-up of this drive','dev:The desktop page','dev:Development link','dev:Developer tools','dev:Blitzen › Developer','dev:Your publisher key','dev:Trusted package keys']);
/* what the main apps open (only those this page has are named) */
const BLZH_APPS={explorer:'files, drives, phones, shares, Trash',browser:'the web',wordpro:'.docx, .doc, .odt',sheet:'.xlsx, .csv, formulas',deck:'.pptx',pdf:'PDFs',viewer:'pictures',media:'music and videos',archive:'ZIP: Extract',
 gameboy:'NES, SNES, Game Boy, GBA, DS, N64, Dreamcast, Genesis, PlayStation games',store:'apps, Linux apps too',terminal:'Debian 13 Linux, sudo apt install',taskmgr:'End task',report:'sends a fault to Rudolf OS\'s makers',help:'the guide',quake:'Quake'};
const BLZH_TASKS=`HOW TO:
- Wi-Fi: the taskbar's network icon (choose a network, type its password). VPN: Settings › Network Settings › VPN (a WireGuard .conf or OpenVPN .ovpn file).
- Bluetooth: the device in pairing mode, Settings › Bluetooth › Other devices › pair. No Bluetooth page: no adapter (a USB one adds it).
- Sound: the volume icon on the taskbar; Settings › Volume Controls › Output (speakers, or HDMI for a TV).
- Pin an app: right-click its icon › Pin to taskbar.
- Updates: Settings › Update and recovery: Download, Restart now; Roll back system… for the previous version.
- Won't start: the boot menu's Recovery mode (safe settings), or a Rudolf OS USB stick (Settings › Update and recovery › Make a Rudolf OS USB stick, on another Rudolf OS computer).
- A forgotten password: an administrator resets it in User Settings › Files and administrators › Reset password… (the files open only if shared with administrators). The only administrator's password has no reset and no back door: the files are encrypted with it. A locked home folder opens when its account signs in; another account's files only with its owner's leave.
- A file that won't open: right-click it › Open with, or an app from the App Store. A deleted file: File Explorer › Trash › Restore. A USB stick: File Explorer › Drives (or another USB port). A phone's photos: plug it in by USB, File Explorer › Phones.
- A shared folder on another computer: File Explorer › Network, or \\\\PC\\share in its address bar. Sharing a folder: right-click it › Properties › Sharing.
- Games: Emu's Add games… (it unpacks a ZIP), or File Explorer › Games (Emu library).
- Slow: Task Manager; Settings › System health. Linux not set up: Settings › Apps › Linux (Debian 13).
- "Browser not supported": Settings › Oracle › Fingerprinting.
- A fault, a crash, a white screen: Report a problem.`;
function blzHelpPack(part){
 const idx=typeof SETIDX=='object'&&SETIDX?SETIDX:{},L=['RUDOLF OS (for questions about the system itself)',
  'Name places exactly as here ("Settings › page › section"); if it is not here, say you are not sure and point to Settings\' search box or Help. Rudolf OS is not Windows or macOS (no Control Panel, Device Manager, registry).',
  'SETTINGS (Start menu › Settings), its pages and their sections:'];
 if(part=='head')return L.slice(0,2).join('\n');if(part=='how')return [L[0],L[1],BLZH_TASKS].join('\n');
 const secs=k=>(idx[k]||[]).filter(e=>e[2]&&!BLZH_SKIP.has(k+':'+e[0])&&e[0]!=BLZH_SET[k]).map(e=>e[0]);
 for(const k in BLZH_SET){const s=secs(k);L.push('- '+BLZH_SET[k]+(s.length?': '+s.join('; '):''))}
 try{if(typeof PS_SEC=='function'){const P=PS_SEC();L.push('PERSONALIZE (right-click the desktop › Personalize): '+Object.keys(P).map(k=>P[k][1]+(k=='colors'?' (dark mode, accent colour)':'')).join('; ')+'.')}}catch(e){}
 L.push("FILE EXPLORER's sidebar: Home (Documents, Pictures, Downloads, Music, Videos), Recent, This computer (Rudolf OS (C:), Programs), Drives (USB sticks, discs), Phones, Network, Trash.");
 try{if(typeof APPS=='object'&&APPS){const named=[];
  for(const k in APPS){const a=APPS[k];if(!a||!a.name||a.rapp||a.menu===false||/^game games /.test(a.kw||'')||k=='trash'||k=='settings'||k=='personalize')continue;
   if(BLZH_APPS[k])named.push(a.name+' ('+BLZH_APPS[k]+')')}
  L.push('APPS (Start menu): '+named.join('; ')+'.')}}catch(e){}
 L.push(BLZH_TASKS,'Blitzen runs offline; nothing typed leaves this computer.');
 return L.join('\n')}
if(typeof BLZ_PACKS=='object'&&BLZ_PACKS)Object.defineProperty(BLZ_PACKS,'help',{get:blzHelpPack,enumerable:true,configurable:true});
/* the map, or its HOW TO, or its first lines: what fits beside the chat (rest: the length of the rest of the instructions) */
function blzHelpPick(msgs,rest){const full=blzHelpPack();if(typeof BLZX!='object'||!BLZX)return full;
 const room=(BLZX.ctx-BLZX.answer)*BLZX.cpt,chat=(msgs||[]).slice(-BLZX.keep).reduce((a,m)=>a+String(m&&m.content||'').length,0)+(rest||0);
 if(chat+full.length<=room)return full;const how=blzHelpPack('how');return chat+how.length<=room?how:blzHelpPack('head')}
