(function(){var P=JSON.parse(document.getElementById('rd-p').textContent),R=document.documentElement,$=function(i){return document.getElementById(i)},say=function(m){parent.postMessage(m,'*')};
function ap(){R.dataset.th=P.th;R.dataset.ff=P.ff;R.style.setProperty('--sz',P.sz+'px');R.style.setProperty('--w',{n:'560px',m:'680px',w:'880px'}[P.w]||'680px');$('th').value=P.th;$('ff').value=P.ff;$('w').value=P.w}
function set(k,v){P[k]=v;ap();say({rdr:'prefs',p:P})}ap();
$('sm').onclick=function(){set('sz',Math.max(14,P.sz-2))};$('lg').onclick=function(){set('sz',Math.min(32,P.sz+2))};
$('th').onchange=function(){set('th',this.value)};$('ff').onchange=function(){set('ff',this.value)};$('w').onchange=function(){set('w',this.value)};
$('x').onclick=function(){say({rdr:'exit'})};$('pr').onclick=function(){say({rdr:'print'})};
var S=[],B=[].slice.call(document.querySelectorAll('main h1,main h2,main h3,main h4,main h5,main h6,main p,main li,main blockquote,main figcaption,main pre'));
B=B.filter(function(b){return !B.some(function(o){return o!==b&&o.contains(b)})});
B.forEach(function(b,bi){var t=b.textContent||'',re=/[^.!?\u3002]+[.!?\u3002]*\s*/g,m;while((m=re.exec(t))){if(!m[0].trim())continue;S.push([bi,m.index,m.index+m[0].length,m[0].trim()])}});
function rng(s){var b=B[s[0]],w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),n,o=0,r=document.createRange(),st=0;while((n=w.nextNode())){var l=n.data.length;if(!st&&o+l>=s[1]){r.setStart(n,s[1]-o);st=1}if(st&&o+l>=s[2]){r.setEnd(n,s[2]-o);return r}o+=l}return null}
$('rd').onclick=function(){say(this.getAttribute('aria-pressed')=='true'?{rdr:'stop'}:{rdr:'read',s:S.map(function(x){return x[3]})})};
addEventListener('message',function(e){var d=e.data;if(e.source!==parent||!d)return;
 if(typeof d.rdhl=='number'){try{if(CSS.highlights){CSS.highlights.delete('rd-say');var s=S[d.rdhl],r=s&&rng(s);if(r){CSS.highlights.set('rd-say',new Highlight(r));var q=r.getBoundingClientRect();if(q.top<50||q.bottom>innerHeight)B[s[0]].scrollIntoView({block:'center'})}}}catch(x){}}
 if(typeof d.rdreading=='boolean'){$('rd').setAttribute('aria-pressed',String(d.rdreading));$('rd').textContent=d.rdreading?'⏹ Stop reading':'🔊 Read aloud'}});
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('main a[href]');if(!a)return;e.preventDefault();var h=a.href;if(/^https?:/i.test(h))say({go:h})});
addEventListener('keydown',function(e){if(e.key=='F9'){e.preventDefault();say({rdr:'exit'})}else if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.code=='KeyF'){e.preventDefault();say({rfkey:'cf'})}})})()
