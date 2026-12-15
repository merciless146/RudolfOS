/* Oracle's web search page (1.6.3 Part 20, item 3b): its query from <script type="application/json" id="ora-nw"> */
(function netWsPage(q){var box=document.getElementById('wr');function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
 parent.postMessage({act:'wsearch',v:q},'*');
 addEventListener('message',function(e){var d=e.data;if(!d||!d.wsres)return;var r=d.wsres;box.textContent='';
  if(!r.ok){var p=document.createElement('p');p.style.color='#b91c1c';p.textContent=r.msg;box.appendChild(p);return}
  var h=document.createElement('div');h.style.cssText='color:#6b7280;font-size:12px;margin-bottom:6px';h.textContent=r.items.length+' result(s) from '+r.src+(r.via=='relay'?' (via relay)':'');box.appendChild(h);
  if(!r.items.length){var n=document.createElement('p');n.textContent='No web results.';box.appendChild(n)}
  r.items.forEach(function(it){var dv=document.createElement('div');dv.style.cssText='margin:0 0 12px';var a=document.createElement('a');a.href='#';a.textContent=it.t;a.style.cssText='font-size:15px;color:#1d4ed8;text-decoration:none;font-weight:600';a.onclick=function(ev){ev.preventDefault();go(it.u)};dv.appendChild(a);
   var u=document.createElement('div');u.style.cssText='color:#15803d;font-size:12px;word-break:break-all';u.textContent=it.u;dv.appendChild(u);if(it.s){var s=document.createElement('div');s.style.cssText='font-size:13px;color:#374151';s.textContent=it.s;dv.appendChild(s)}box.appendChild(dv)})})})(JSON.parse(document.getElementById('ora-nw').textContent));
