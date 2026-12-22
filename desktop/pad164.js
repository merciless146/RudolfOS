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
   kept for one that went (or the lowest free one, past four). */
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
 raw.forEach(p=>{const k=key(p);if(PAD_PLAYERS[k])return;let n=PAD_LAST[p.id];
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
