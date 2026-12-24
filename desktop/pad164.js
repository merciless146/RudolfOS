/* 1.6.4 (docs/plan-1.6.4.md Part 28, item 1c; track C2): one list of the connected game controllers for every page, the same on
   each engine. Chromium mode names a pad "Name (STANDARD GAMEPAD Vendor: 045e Product: 028e)" (or without STANDARD GAMEPAD when
   it does not know the pad), WebKitGTK (Native and Lite, through libmanette) gives the bare name: padId reads both, so a pad has
   the same name and kind everywhere. padList() gives each connected pad with its kind (Xbox-style, PlayStation-style,
   Switch-style, or another controller: from its maker's number where the engine gives it, else from its name), its player
   number and whether the engine maps it to the standard layout; padRead(pad) gives its buttons and sticks in the standard layout
   always (W3C's 17 buttons: 0 bottom, 1 right, 2 left, 3 top, 4/5 shoulders, 6/7 triggers, 8 Select, 9 Start, 10/11 the sticks'
   clicks, 12-15 the d-pad, 16 Home; axes 0/1 the left stick, 2/3 the right). A pad no engine maps (Chromium gives an unknown
   HID pad mapping "") is mapped by PAD_OWN, Rudolf OS's own table, or else by a guess (its first twelve buttons in the standard
   order, its first four axes as the sticks, its last two axes as the d-pad where it has six or more), which Settings' remapping
   (item 2) puts right.
   Players: numbered from 1 in the order the pads are first seen; a pad that goes leaves a gap (the others keep their numbers);
   one that comes back (the same id) gets its number back if it is still free, and a new pad takes the lowest free number not
   kept for one that went (or the lowest free one, past four). (Item 4a, the decision item 1c left to it:) a pad that comes when no
   other is connected is player 1 (or the number its lights show), not a number kept for one that went: one person who swaps
   their only pad for another stays player 1. */
const PAD_KIND={xbox:'Xbox-style controller',playstation:'PlayStation-style controller',switch:'Switch-style controller',other:'Game controller'};
/* makers whose pads are one kind (vendor numbers as the engines give them): Microsoft, and the makers of licensed Xbox-style pads
   (PDP, PowerA, Hori's Xbox ones go by name); Sony; Nintendo */
const PAD_VEND={'045e':'xbox','0e6f':'xbox','24c6':'xbox','054c':'playstation','057e':'switch'};
/* Rudolf OS's own mappings, 'vvvv:pppp' -> {b: the raw button for each standard button (null: none), a: the raw axes of the two
   sticks, hat: the raw axes of the d-pad}, for pads no engine maps. None yet: a pad is added once one is found whose guess is
   wrong (Settings' remap fixes it for its owner meanwhile). */
const PAD_OWN={};
const PAD_GUESS={b:[0,1,2,3,4,5,6,7,8,9,10,11,null,null,null,null,12],a:[0,1,2,3]};
/* (the review of #1442) six or seven axes may also be two sticks and two analogue triggers, with no d-pad among them: a trigger rests
   at -1, so a guessed "d-pad" that is fully up and left when the pad is first seen is the triggers', and is not read as a d-pad (it
   held Up and Left down for good) */
let PAD_PLAYERS={},PAD_LAST={},PAD_TRIG={};
const padTrig=p=>{const a=p.axes||[],n=a.length;return p.mapping!='standard'&&(n==6||n==7)&&a[n-2]<-.9&&a[n-1]<-.9};
function padId(id){id=String(id||'');let m=id.match(/^(.*?)\s*\((?:STANDARD GAMEPAD )?Vendor: ([0-9a-f]{4}) Product: ([0-9a-f]{4})\)$/i);
 if(m)return{name:m[1].trim()||'Game controller',vp:(m[2]+':'+m[3]).toLowerCase()};
 m=id.match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-(.+)$/i);   /* (the other common form, vendor-product-name) */
 if(m)return{name:m[3].trim(),vp:(m[1].padStart(4,'0')+':'+m[2].padStart(4,'0')).toLowerCase()};
 return{name:id.trim()||'Game controller',vp:''}}
function padKind(d){const v=PAD_VEND[(d.vp||'').slice(0,4)];if(v)return v;const n=d.name||'';
 if(/x-?box|xinput/i.test(n))return'xbox';
 if(/playstation|dualsense|dualshock|^(sony( interactive entertainment| computer entertainment)? )?wireless controller$/i.test(n))return'playstation';
 if(/nintendo|switch|joy-?con|pro controller/i.test(n))return'switch';
 return'other'}
function padList(){const raw=[...(navigator.getGamepads?navigator.getGamepads():[])].filter(p=>p&&p.connected!==false),key=p=>p.index+'|'+p.id,now=new Set(raw.map(key));
 for(const k in PAD_PLAYERS)if(!now.has(k)){delete PAD_PLAYERS[k];delete PAD_TRIG[k]}   /* (a gap: the others keep theirs) */
 const used=new Set(Object.values(PAD_PLAYERS)),kept=new Set(Object.entries(PAD_LAST).filter(([id,n])=>!raw.some(p=>p.id==id)).map(e=>e[1]));
 const alone=raw.length==1&&!Object.keys(PAD_PLAYERS).length;
 raw.forEach(p=>{const k=key(p);if(PAD_PLAYERS[k])return;let n=alone?padSysPlayer(padId(p.id),used)||1:PAD_LAST[p.id];
  if(!n||used.has(n))n=padSysPlayer(padId(p.id),used);   /* (item 1d: the number its lights show, when the system gave one) */
  if(!n||used.has(n)){n=1;while(used.has(n)||kept.has(n))n++;if(n>4){n=1;while(used.has(n))n++}}
  PAD_PLAYERS[k]=n;PAD_LAST[p.id]=n;PAD_TRIG[k]=padTrig(p);used.add(n)});
 return raw.map(p=>{const d=padId(p.id),kind=padKind(d);return{index:p.index,id:p.id,name:d.name,vp:d.vp,kind,label:PAD_KIND[kind],player:PAD_PLAYERS[key(p)],standard:p.mapping=='standard',pad:p}}).sort((a,b)=>a.player-b.player)}
function padRead(e){const p=e&&e.pad||e||{},B=[...(p.buttons||[])],A=[...(p.axes||[])],bv=x=>x?{p:!!x.pressed,v:+x.value||(x.pressed?1:0)}:{p:false,v:0};
 if(p.mapping=='standard'){const r={b:[],v:[],ax:[0,1,2,3].map(i=>+A[i]||0)};for(let i=0;i<Math.max(17,B.length);i++){const x=bv(B[i]);r.b.push(x.p);r.v.push(x.v)}return r}
 const m=PAD_OWN[e&&e.vp||padId(p.id).vp]||PAD_GUESS,r={b:[],v:[],ax:m.a.map(i=>+A[i]||0)};
 for(let i=0;i<17;i++){const x=m.b[i]==null?bv(null):bv(B[m.b[i]]);r.b.push(x.p);r.v.push(x.v)}
 const hat=m.hat||(m==PAD_GUESS&&A.length>=6&&!PAD_TRIG[p.index+'|'+p.id]?[A.length-2,A.length-1]:null);
 if(hat){const hx=+A[hat[0]]||0,hy=+A[hat[1]]||0;[[12,hy<-.5],[13,hy>.5],[14,hx<-.5],[15,hx>.5]].forEach(([i,on])=>{if(on){r.b[i]=true;r.v[i]=1}})}
 return r}
/* 1.6.4 (Part 28, items 4b-4c): the standard layout's buttons by name, for the pages that map them (Emu's consoles are written with
   these, so every console's default is the standard layout: A/B/X/Y in their positions, the shoulders, the triggers, Select and Start,
   the d-pad), and each button's name in words for the Controls windows (positions, not a maker's letters, which differ between kinds).
   The sticks: padDz() is the account's dead zone (bd95paddz, per cent, 15 by default; Settings › Devices › Controllers will set it,
   item 2, and Emu's Controls window does now), padStick(x, y, dz) a round dead zone: a stick nearer its centre than dz reads 0, and
   past it the rest of the way is stretched back to the full -1..1 (each axis held to -1..1, so a stick pushed into its corner still
   reaches both edges), so a game sees small movements without the stick drifting. */
const PAD_STD={bottom:0,right:1,left:2,top:3,l1:4,r1:5,l2:6,r2:7,select:8,start:9,l3:10,r3:11,up:12,down:13,dleft:14,dright:15,home:16};
const PAD_BNAME=['Bottom face button','Right face button','Left face button','Top face button','Left shoulder','Right shoulder','Left trigger',
 'Right trigger','Left middle button','Right middle button','Left stick click','Right stick click','D-pad up','D-pad down','D-pad left','D-pad right','Home button'];
const padBName=i=>PAD_BNAME[i]||'Button '+i;
function padDz(){const v=typeof ld=='function'?+ld('bd95paddz',15):15;return(isFinite(v)?Math.min(50,Math.max(0,v)):15)/100}
function padStick(x,y,dz){x=+x||0;y=+y||0;const m=Math.hypot(x,y);if(m<=dz||m==0)return[0,0];const k=(m-dz)/(1-dz)/m;
 return[Math.max(-1,Math.min(1,x*k)),Math.max(-1,Math.min(1,y*k))]}
/* 1.6.4 (Part 28, item 1d): a controller connecting. udev tells rudolfd's events (/usr/lib/rudolf/pads: "pad {"a":"add"|"remove",
   "id":"eventN","player","name","kind","vp","bus","battery","charging","lights"}") the moment it comes, before any page has seen a
   press (an engine's Gamepad API shows a pad only after one), with the player number its lights were set to: the desktop says
   "Controller connected" (its name, kind, player, battery where its driver tells it) or "Controller disconnected" ("Player N's
   controller"), on every engine (on the native desktop the shell hands the page these lines: oneapp59.js __oaEv). The first
   answer after the desktop starts is the controllers already there (start-up's own events): kept, not said, as devices26.js does
   with drives. padList gives a pad the number its lights show (PAD_SYS: same maker's number, or same name, and not taken).
   devices26.js's own "Game controller connected" (devplug's USB notice) gives way to this one (padSaid). */
let PAD_SYS=[],PAD_EVSEEN=false,PAD_SAID={};
function padSysPlayer(d,used){const c=PAD_SYS.filter(x=>x&&x.player&&!used.has(x.player)&&(d.vp&&x.vp?x.vp==d.vp:x.name==d.name));   /* (the same name first, where two share a maker's number) */
 c.sort((a,b)=>(b.name==d.name)-(a.name==d.name));return c.length?+c[0].player:0}
const padBat=v=>v.battery==null||v.battery===''?'':' · battery '+(+v.battery)+' %'+(v.charging?', charging':'');
function padSaid(vp){const t=PAD_SAID[String(vp||'').toLowerCase()];return!!t&&Date.now()-t<8000}
function padEv(t){const first=!PAD_EVSEEN;PAD_EVSEEN=true;
 for(const l of String(t||'').split('\n')){if(!l.startsWith('pad '))continue;let v;try{v=JSON.parse(l.slice(4))}catch(e){continue}
  if(!v||!/^event\d{1,4}$/.test(String(v.id||''))||(v.a!='add'&&v.a!='remove'))continue;
  PAD_SYS=PAD_SYS.filter(x=>x.id!=v.id);if(v.a=='add')PAD_SYS.push(v);
  if(v.vp)PAD_SAID[String(v.vp).toLowerCase()]=Date.now();
  if(first||typeof notify!='function')continue;
  const name=String(v.name||'Game controller'),pl=+v.player>0?'Player '+(+v.player):'';
  if(v.a=='add')notify('🎮 Controller connected',[name,PAD_KIND[v.kind]||PAD_KIND.other,pl].filter(Boolean).join(' · ')+padBat(v),{app:'Devices',snd:'usbin'});
  else notify('🎮 Controller disconnected',(pl?pl+"'s controller":'A controller')+' ('+name+')',{app:'Devices',quiet:true,toast:4000,snd:'usbout'});
  try{dispatchEvent(new CustomEvent('rudolf-pad',{detail:v}))}catch(e){}}}
if(typeof evOn=='function')evOn(padEv);
if(typeof RD!='undefined'&&RD&&typeof rd=='function')setTimeout(async()=>{try{const j=await rd('pads/list');if(j&&Array.isArray(j.pads)&&!PAD_SYS.length)PAD_SYS=j.pads.filter(x=>x&&x.id)}catch(e){}},1500);
