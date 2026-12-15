
var TS=256,$=function(i){return document.getElementById(i)},mp=$('map'),box=$('tl'),mk=$('mk');
var LAY={std:['Standard',['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],19,'© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'],
 hot:['Humanitarian',['https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png','https://b.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png','https://c.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png'],19,'© OpenStreetMap contributors, tiles by HOT'],
 topo:['Topographic',['https://a.tile.opentopomap.org/{z}/{x}/{y}.png','https://b.tile.opentopomap.org/{z}/{x}/{y}.png','https://c.tile.opentopomap.org/{z}/{x}/{y}.png'],17,'© OpenStreetMap contributors, © OpenTopoMap (CC-BY-SA)'],
 cyc:['Cycling',['https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png','https://b.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png'],19,'© OpenStreetMap contributors, © CyclOSM']};
var layer='std',z=INIT.z||2,cx=0,cy=0,W=1,H=1,tiles={},loaded=0,failed=0,pin=null;
/* (1.6.4 Part 1, item 4: the page built as nodes, what a map service answers as text) */
function el(t,x,c){var e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e}
function put(b){b.textContent='';for(var i=1;i<arguments.length;i++)b.appendChild(arguments[i])}
function btn(i,x){var b=el('button',x);b.id=i;return b}
function credit(){var L=LAY[layer],at=$('at');if(at.dataset.l==layer)return;at.dataset.l=layer;at.textContent=L[3];
 if(L[4]){var a=el('a','OpenStreetMap');a.href='#';a.dataset.act='ext';a.dataset.arg=JSON.stringify(L[4]);put(at,document.createTextNode('© '),a,document.createTextNode(' contributors'))}}
function px(lon,zz){return (lon+180)/360*TS*Math.pow(2,zz)}
function py(lat,zz){var s=Math.sin(lat*Math.PI/180);s=Math.max(-.9999,Math.min(.9999,s));return (.5-Math.log((1+s)/(1-s))/(4*Math.PI))*TS*Math.pow(2,zz)}
function ln(x,zz){return x/(TS*Math.pow(2,zz))*360-180}
function lt(y,zz){var n=Math.PI-2*Math.PI*y/(TS*Math.pow(2,zz));return 180/Math.PI*Math.atan(.5*(Math.exp(n)-Math.exp(-n)))}
function wrapLon(l){return ((l+180)%360+360)%360-180}
function center(){return{lat:lt(cy,z),lon:wrapLon(ln(cx,z))}}
function clampY(){var m=TS*Math.pow(2,z);cy=Math.max(H/2>m/2?m/2:H/2,Math.min(m-(H/2>m/2?m/2:H/2),cy))}
function setView(lat,lon,zz){z=Math.max(1,Math.min(LAY[layer][2],zz==null?z:zz));cx=px(lon,z);cy=py(lat,z);render()}
function tileUrl(x,y){var L=LAY[layer],u=L[1][(x+y)%L[1].length];return u.replace('{z}',z).replace('{x}',x).replace('{y}',y)}
function render(){W=mp.clientWidth||1;H=mp.clientHeight||1;clampY();var n=Math.pow(2,z),x0=Math.floor((cx-W/2)/TS),x1=Math.floor((cx+W/2)/TS),y0=Math.max(0,Math.floor((cy-H/2)/TS)),y1=Math.min(n-1,Math.floor((cy+H/2)/TS)),need={};
 for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++){var tx=((x%n)+n)%n,k=layer+'/'+z+'/'+x+'/'+y;need[k]=1;var im=tiles[k];if(!im){im=new Image();im.alt='';im.onload=function(){loaded++;$('er').style.display='none'};im.onerror=function(){failed++;if(failed>=4&&loaded==0){$('er').style.display='block'}};im.src=tileUrl(tx,y);tiles[k]=im;box.appendChild(im)}
  im.style.left=Math.round(x*TS-(cx-W/2))+'px';im.style.top=Math.round(y*TS-(cy-H/2))+'px'}
 for(var k2 in tiles)if(!need[k2]){tiles[k2].remove();delete tiles[k2]}
 if(pin){var mx=px(pin.lon,z),my=py(pin.lat,z),best=mx,m=TS*n;[mx-m,mx,mx+m].forEach(function(c){if(Math.abs(c-cx)<Math.abs(best-cx))best=c});mk.style.display='block';mk.style.left=Math.round(best-(cx-W/2))+'px';mk.style.top=Math.round(my-(cy-H/2))+'px'}else mk.style.display='none';
 var c=center();$('co').textContent=c.lat.toFixed(5)+', '+c.lon.toFixed(5)+'  ·  zoom '+z;credit();
 var mpp=156543.03392*Math.cos(c.lat*Math.PI/180)/Math.pow(2,z),tg=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000,50000,100000,200000,500000,1000000,2000000,5000000],d=tg[0];for(var i=0;i<tg.length;i++){if(tg[i]/mpp<=130)d=tg[i]}
 $('sc').style.width=Math.max(20,Math.round(d/mpp))+'px';$('sc').textContent=d>=1000?(d/1000)+' km':d+' m';
 var h='map='+z+'/'+c.lat.toFixed(4)+'/'+c.lon.toFixed(4);window.__view=h}
function zoomAt(dz,sx,sy){var nz=Math.max(1,Math.min(LAY[layer][2],z+dz));if(nz==z)return;var ox=sx-W/2,oy=sy-H/2,lat=lt(cy+oy,z),lon=ln(cx+ox,z);z=nz;cx=px(lon,z)-ox;cy=py(lat,z)-oy;render()}
var dr=null,moved=0;
mp.addEventListener('pointerdown',function(e){if(e.target.closest&&e.target.closest('#zc,#ly'))return;dr={x:e.clientX,y:e.clientY,cx:cx,cy:cy};moved=0;mp.setPointerCapture(e.pointerId);mp.classList.add('dr')});
mp.addEventListener('pointermove',function(e){if(!dr)return;var dx=e.clientX-dr.x,dy=e.clientY-dr.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=1;if(moved){cx=dr.cx-dx;cy=dr.cy-dy;render()}});
function endDrag(e){if(!dr)return;var wasClick=!moved;dr=null;mp.classList.remove('dr');if(wasClick&&e.type=='pointerup'){var r=mp.getBoundingClientRect();drop(e.clientX-r.left,e.clientY-r.top)}}
mp.addEventListener('pointerup',endDrag);mp.addEventListener('pointercancel',endDrag);
mp.addEventListener('dblclick',function(e){var r=mp.getBoundingClientRect();zoomAt(1,e.clientX-r.left,e.clientY-r.top)});
var wt=0;mp.addEventListener('wheel',function(e){e.preventDefault();var t=Date.now();if(t-wt<160)return;wt=t;var r=mp.getBoundingClientRect();zoomAt(e.deltaY<0?1:-1,e.clientX-r.left,e.clientY-r.top)},{passive:false});
document.addEventListener('keydown',function(e){if(/INPUT|SELECT/.test(e.target.tagName))return;var s=80;if(e.key=='ArrowLeft')cx-=s;else if(e.key=='ArrowRight')cx+=s;else if(e.key=='ArrowUp')cy-=s;else if(e.key=='ArrowDown')cy+=s;else if(e.key=='+'||e.key=='=')zoomAt(1,W/2,H/2);else if(e.key=='-')zoomAt(-1,W/2,H/2);else return;e.preventDefault();render()});
$('zi').onclick=function(){zoomAt(1,W/2,H/2)};$('zo').onclick=function(){zoomAt(-1,W/2,H/2)};
var ls=$('ly');for(var k in LAY){var o=document.createElement('option');o.value=k;o.textContent=LAY[k][0];ls.appendChild(o)}
ls.onchange=function(){layer=this.value;for(var t in tiles){tiles[t].remove()}tiles={};loaded=0;failed=0;if(z>LAY[layer][2])z=LAY[layer][2];render()};
function J(u){return fetch(u,{headers:{'Accept':'application/json'}}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}
function fmtc(p){return p.lat.toFixed(5)+', '+p.lon.toFixed(5)}
function info(p,label){pin=p;var u='https://www.openstreetmap.org/?mlat='+p.lat.toFixed(5)+'&mlon='+p.lon.toFixed(5)+'#map='+z+'/'+p.lat.toFixed(5)+'/'+p.lon.toFixed(5);
 var bt=el('div',null,'bt');put(bt,btn('b1','Open on openstreetmap.org ↗'),btn('b2','Directions ↗'),btn('b3','Copy coordinates'));
 put($('in'),el('b',label||'Dropped pin'),el('br'),document.createTextNode(fmtc(p)),bt);
 $('b1').onclick=function(){act('ext',u)};$('b2').onclick=function(){act('ext','https://www.openstreetmap.org/directions?to='+p.lat.toFixed(5)+'%2C'+p.lon.toFixed(5))};
 $('b3').onclick=function(){var t=fmtc(p);try{navigator.clipboard.writeText(t).then(function(){$('b3').textContent='Copied'},function(){$('b3').textContent=t})}catch(e){$('b3').textContent=t}};render()}
function drop(sx,sy){var p={lat:lt(cy+sy-H/2,z),lon:wrapLon(ln(cx+sx-W/2,z))};info(p,'Looking up address…');
 J('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat='+p.lat+'&lon='+p.lon).then(function(d){info(p,d&&d.display_name?d.display_name:'Dropped pin')}).catch(function(){info(p,'Dropped pin')})}
function search(v){v=(v||'').trim();if(!v)return;put($('rs'),el('div','Searching…','r'));
 var m=v.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);if(m&&Math.abs(+m[1])<=90&&Math.abs(+m[2])<=180){put($('rs'));var p={lat:+m[1],lon:+m[2]};setView(p.lat,p.lon,15);info(p,'Coordinates');return}
 J('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=0&q='+encodeURIComponent(v)).then(function(L){
  if(!L.length){put($('rs'),el('div','No results found.','r'));return}
  put($('rs'));L.forEach(function(x,i){var d=document.createElement('div');d.className='r';var nm=x.name||x.display_name.split(',')[0];put(d,el('b',nm),el('small',x.display_name));d.onclick=function(){show(x)};$('rs').appendChild(d);if(i==0)show(x)})
 }).catch(function(e){put($('rs'),el('div','Search failed ('+(e.message||e)+'). The search service may be unreachable.','r'))})}
function show(x){var p={lat:+x.lat,lon:+x.lon},zz=15;if(x.boundingbox){var b=x.boundingbox.map(Number),w=Math.abs(b[3]-b[2]),h=Math.abs(b[1]-b[0]),s=Math.max(w,h*1.5);zz=s>60?3:s>20?5:s>8?6:s>3?8:s>1?9:s>.4?11:s>.1?12:s>.03?14:16}z=Math.min(zz,LAY[layer][2]);setView(p.lat,p.lon,z);info(p,x.display_name)}
$('sb').onclick=function(){search($('q').value)};$('q').onkeydown=function(e){if(e.key=='Enter')search(this.value)};
$('gp').onclick=function(){if(!navigator.geolocation){$('in').textContent='Location is not available in this browser.';return}$('in').textContent='Finding your location…';navigator.geolocation.getCurrentPosition(function(r){var p={lat:r.coords.latitude,lon:r.coords.longitude};setView(p.lat,p.lon,15);info(p,'Your location')},function(){$('in').textContent='Could not get your location (permission denied or unavailable). Search for a place instead.'},{timeout:8000})};
new ResizeObserver(function(){render()}).observe(mp);
if(INIT.lat!=null){setView(INIT.lat,INIT.lon,INIT.z||12);if(INIT.pin)info({lat:INIT.lat,lon:INIT.lon},'Marked location')}else setView(20,10,2);
if(INIT.q){$('q').value=INIT.q;search(INIT.q)}
