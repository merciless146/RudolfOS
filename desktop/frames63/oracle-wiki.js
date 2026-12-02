
var H=INIT.h,T=INIT.t,Q=INIT.q,MODE=INIT.m,FR=INIT.f;
var api='https://'+H+'/w/api.php?format=json&formatversion=2&origin=*&';
var $=function(i){return document.getElementById(i)};
function J(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function msg(h,c){$('c').innerHTML='<div class="msg '+(c||'')+'">'+h+'</div>'}
function fail(e){msg('Could not reach '+esc(H)+' ('+esc(e&&e.message||e)+').<br>Check your internet connection. <a href="#" data-act="ext" data-arg="'+esc(JSON.stringify(INIT.u)).replace(/"/g,'&quot;')+'">Open this page in a real browser tab ↗</a>','err')}
function search(v){v=(v||'').trim();if(v)go('https://'+H+'/w/index.php?search='+encodeURIComponent(v))}
$('q').value=Q||'';$('q').onkeydown=function(e){if(e.key=='Enter')search(this.value)};$('sb').onclick=function(){search($('q').value)};
$('rn').onclick=function(){J(api+'action=query&list=random&rnnamespace=0&rnlimit=1').then(function(d){go('https://'+H+'/wiki/'+encodeURIComponent(d.query.random[0].title.split(' ').join('_')))}).catch(fail)};
if(FR){var s=$('lg');s.onchange=function(){go('https://'+this.value+'.wikipedia.org/')}}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;var h=a.getAttribute('href');if(!h||h.charAt(0)=='#'){return}
 e.preventDefault();if(a.classList.contains('new'))return;if(h.indexOf('//')==0)h='https:'+h;else if(h.charAt(0)=='/')h='https://'+H+h;
 if(/^https?:/.test(h))go(h)});
function fixHtml(h){h=h.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/(["'\s,])\/\/(upload\.wikimedia\.org|[a-z.]*wikimedia\.org|[a-z.]*wikipedia\.org)/g,'$1https://$2').replace(/ on[a-z]+="[^"]*"/gi,'');return h}
function showArticle(t){msg('Loading…');
 J(api+'action=parse&redirects=1&prop=text|displaytitle&disableeditsection=1&disablelimitreport=1&page='+encodeURIComponent(t)).then(function(d){
  if(d.error){return J(api+'action=query&list=search&srlimit=8&srsearch='+encodeURIComponent(t)).then(function(r){var L=(r.query&&r.query.search)||[];$('c').innerHTML='<h1 class="t">'+esc(t)+'</h1><p>There is no page with this exact title.'+(L.length?' Did you mean:':'')+'</p>'+L.map(function(x){return '<p><a href="/wiki/'+encodeURIComponent(x.title.split(' ').join('_'))+'">'+esc(x.title)+'</a></p>'}).join('')})}
  var p=d.parse;document.title=p.title+' - '+INIT.p;
  $('c').innerHTML='<h1 class="t">'+p.displaytitle+'</h1><div class="mw-body">'+fixHtml(p.text)+'</div>';
  if(INIT.fr){var el=document.getElementById(INIT.fr);if(el)el.scrollIntoView()}
  var els=document.querySelectorAll('img');for(var i=0;i<els.length;i++){els[i].loading='lazy'}
 }).catch(fail)}
function showSearch(v){msg('Searching…');
 J(api+'action=query&list=search&srlimit=25&srprop=snippet|wordcount&srsearch='+encodeURIComponent(v)).then(function(d){var L=(d.query&&d.query.search)||[];
  if(L.length&&L[0].title.toLowerCase()==v.toLowerCase()){go('https://'+H+'/wiki/'+encodeURIComponent(L[0].title.split(' ').join('_')));return}
  if(!L.length){msg('No results for “'+esc(v)+'”.');return}
  $('c').innerHTML='<h1 class="t">Search results for “'+esc(v)+'”</h1>'+L.map(function(x){var sn=x.snippet.replace(/<span class="searchmatch">/g,'<span class="m">').replace(/<(?!\/?span)[^>]*>/g,'');return '<div class="sr"><a href="/wiki/'+encodeURIComponent(x.title.split(' ').join('_'))+'"><b>'+esc(x.title)+'</b></a><div>'+sn+'</div><small>'+x.wordcount+' words</small></div>'}).join('')}).catch(fail)}
if(MODE=='home'){$('c').innerHTML='<h1 class="t">'+INIT.p+'</h1><p>The free encyclopedia. Search above, open a random article, or start with a topic:</p><div class="topics"></div>';
 var tp=INIT.topics,o='';for(var i=0;i<tp.length;i++)o+='<a href="/wiki/'+tp[i]+'">'+tp[i].split('_').join(' ')+'</a>';document.querySelector('.topics').innerHTML=o}
else if(MODE=='search')showSearch(Q);else showArticle(T);
if(INIT.random)$("rn").click();
