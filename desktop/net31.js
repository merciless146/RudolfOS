/* ===== 1.4.4 (net31): the taskbar's network icon on installed Rudolf OS shows the real network (rudolfd's net): the
   interface with the default route decides, Wi-Fi with its network name and signal, wired with its speed. Before,
   it showed the browser version's simulated "Ethernet" connection, also on a laptop on Wi-Fi without an Ethernet port.
   The browser version keeps the simulation. ===== */
let N31={ifs:[],cur:null,tools:false};   // the real adapters (no virtual ones), the one carrying the default route (or the first one with an address)
/* (1.6.0 Parts 3 and 5: a cellular modem's connection counts as real, also IPv6-only, where the CLAT carries the default route) */
function net31Pick(n){const all=n.interfaces||[],ifs=all.filter(i=>!i.virtual||i.cellular);let cur=ifs.find(i=>i.default&&i.ip)||(all.some(i=>i.default&&i.name=='clat')?ifs.find(i=>i.cellular):null)||ifs.find(i=>i.ip&&i.state=='up')||null;return{ifs,cur}}
const net31Cell=i=>[i.carrier,i.tech].filter(Boolean).join(' · ');
const net31CellBars=s=>s==null?4:s>75?4:s>50?3:s>25?2:s>0?1:0;
function net31Desc(i){if(!i)return'';if(i.cellular)return'Mobile data — connected'+(net31Cell(i)?' ('+net31Cell(i)+')':'');if(i.wireless)return'Wi-Fi — connected'+(i.ssid?' ('+(typeof wfDecode=='function'?wfDecode(i.ssid):i.ssid)+')':'');
 return'Ethernet — connected ('+i.name+(i.speed>0?', '+(i.speed>=1000?i.speed/1000+' Gb/s':i.speed+' Mb/s'):'')+')'}
const net31Bars=r=>r==null?3:r>=-60?3:r>=-70?2:1;
async function net31Poll(){if(!RD)return;let n;try{n=await rd('net')}catch(e){return}const was=window.__net31&&window.__net31.up,o=net31Pick(n);o.tools=!!n.wifiTools;N31=o;
 window.__net31={up:!!o.cur};netUpd();if(o.cur&&!was)netProbe();else if(!o.cur)NETST.inet=null}
/* the icon (netUpd hands over to this once the real network is known) */
function net31Upd(){const B=$('#net');if(!B)return;const i=N31.cur,type=i?(i.cellular?'cell':i.wireless?'wifi':'wired'):N31.ifs.some(x=>x.wireless)||!N31.ifs.length?'wifi':'wired';
 let st='off',txt='Not connected';
 if(i&&navigator.onLine!==false){if(typeof np64No=='function'&&np64No()){st='limited';txt=np64Tip(i)}else if(NETST.inet===false){st='limited';txt=net31Desc(i).replace(' — connected',' — connected, no internet access detected')}else{st='on';txt=net31Desc(i)}}
 else if(i){txt='The device is offline'}
 const col=st=='on'?'#34d399':st=='limited'?'#fbbf24':'#9ca3af',dim='#4b5563';
 let svg;
 if(type=='wifi'){const b=st=='off'?3:net31Bars(i&&i.rssi),arc=['M8.5 16a5 5 0 0 1 7 0','M5 12.5a10 10 0 0 1 14 0','M2 9a15 15 0 0 1 20 0'];
  svg=ttUi`${arc.map((d,k)=>ttUi`<path d='${d}' stroke='${k<b?col:dim}' stroke-width='2' stroke-linecap='round' fill='none'/>`)}<circle cx='12' cy='19.5' r='1.7' fill='${col}'/>`}
 /* (1.6.0 Part 5) mobile data: four bars from the modem's signal (rudolf-native.c draws the same) */
 else if(type=='cell'){const b=st=='off'?0:net31CellBars(i&&i.signal);svg=[0,1,2,3].map(k=>ttUi`<rect x='${2+5*k}' y='${17-4*k}' width='4' height='${4+4*k}' rx='1' fill='${k<b?col:dim}'/>`)}
 else svg=ttUi`<rect x='6' y='3' width='12' height='9' rx='1.5' stroke='${col}' stroke-width='2' fill='none'/><path d='M9 12v3h6v-3M12 15v5M9 7v2M12 7v2M15 7v2' stroke='${col}' stroke-width='2' stroke-linecap='round' fill='none'/>`;   /* (NETIC.wired's drawing: through ttDoc its self-closing SVG tags would be read as HTML and nest) */
 B.innerHTML=ttUi`<svg width='22' height='22' viewBox='0 0 24 24'>${svg}${st=='off'?ttUi`<path d='M3 3l18 18' stroke='#ef4444' stroke-width='2.4' stroke-linecap='round'/>`:''}${st=='limited'?ttUi`<circle cx='19' cy='5' r='4.2' fill='#f59e0b'/><path d='M19 3v2.6' stroke='#111' stroke-width='1.6' stroke-linecap='round'/><circle cx='19' cy='7.2' r='.9' fill='#111'/>`:''}</svg>`;
 B.title=txt+(i&&i.wireless&&i.rssi!=null?' · signal '+['weak','fair','good'][net31Bars(i.rssi)-1]:'')+(i&&i.cellular&&i.signal!=null?' · signal '+i.signal+' %':'')+(i&&i.ip?' · '+i.ip.replace(/\/\d+$/,''):'');B.setAttribute('aria-label',B.title);B.dataset.st=st;B.dataset.type=type;
 const p=document.querySelector('.np31');if(p)net31Fill(p)}
/* the popup: the real adapters */
function net31Fill(p){const i=N31.cur;p.querySelector('.nps').textContent=i?(typeof np64No=='function'&&np64No()?'Connected, no internet':NETST.inet===false?'Connected — no internet access detected':'Connected'):'Not connected';
 const L=p.querySelector('.npl');L.replaceChildren();
 N31.ifs.forEach(a=>{const r=document.createElement('div');r.className='npr'+(a===i?' on':'');r.style.cursor='default';r.innerHTML=ttUi`<span></span><b></b><i></i>`;
  r.children[0].textContent=a.wireless||a.cellular?'📶':'🔌';r.children[1].textContent=a.cellular?'Mobile data'+(net31Cell(a)?' · '+net31Cell(a):''):a.wireless?'Wi-Fi'+(a.ssid&&a.ip?' · '+(typeof wfDecode=='function'?wfDecode(a.ssid):a.ssid):''):'Ethernet ('+a.name+')';
  r.children[2].textContent=a.cellular&&a!==i?'In reserve':a.cellular?'Connected':a.ip?(a.internet===false?'No internet':'Connected'):a.state=='up'?'No address':a.wireless?'Not connected':'No cable';if(a.internet===false)r.title='Connected, but the internet does not answer through it: the other connection is used until it does';L.appendChild(r)});
 if(!N31.ifs.length)L.innerHTML=ttUi`<div style='color:#6b7280'>No network adapter was found.</div>`}
/* (1.4.4) the popup also holds the Wi-Fi: the network now, the networks in range, joining one (the old Wi-Fi icon's) */
function net31Pop(){const old=document.querySelector('.np');if(old){old.remove();return}const B=$('#net'),p=document.createElement('div');p.className='np np31';p.style.cssText='width:330px;max-height:75vh;overflow:auto';
 p.innerHTML=ttUi`<div style='font-weight:700;margin-bottom:2px'>Network</div><div class='nps' style='color:#4b5563;margin-bottom:6px'></div><div class='npl'></div><div class='npwf' style='margin-top:8px'></div><div style='margin-top:8px;display:flex;gap:6px;justify-content:flex-end'><button class='npo'>Network Settings…</button></div>`;
 if(typeof np63Failed=='function')np63Failed();   /* (opened to look: rudolfd checks again, once a minute at most) */
 document.body.appendChild(p);net31Fill(p);flyPlace(p,B);p.querySelector('.npo').onclick=()=>{p.remove();settings('net')};
 const wl=N31.ifs.find(a=>a.wireless),wf=p.querySelector('.npwf');
 if(wl&&N31.tools&&typeof wifiPanel=='function'){wifiPanel(wf,wl.name);
  /* the list fills in after a scan: keep the popup next to the taskbar as it grows */
  const place=()=>{if(!p.isConnected)return ro.disconnect();const r=($('#bar')||B).getBoundingClientRect(),y=/top/.test(document.body.className)?r.bottom+6:r.top-p.offsetHeight-6;p.style.top=Math.max(4,Math.min(innerHeight-p.offsetHeight-4,y))+'px'};const ro=new ResizeObserver(place);ro.observe(p)}
 else if(wl)wf.innerHTML=ttUi`<div class='msg'>This system has no Wi-Fi tools; update Rudolf OS or use a network cable.</div>`;
 net31Poll()}
if(RD){net31Poll();setInterval(()=>{if(!document.hidden)net31Poll()},10000);
 evOn(t=>{if(/^wifi (dis)?connected/m.test(t))net31Poll()});addEventListener('online',net31Poll);addEventListener('offline',net31Poll)}
