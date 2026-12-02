(function(){var P=JSON.parse(document.getElementById('ruf-local').textContent),SRC=P.src,CFG=P.cfg,box=[].slice.call(document.querySelectorAll('.rudolf-swf'));
addEventListener('message',function(e){var d=e.data;if(!d||!d.oextswf)return;var b=box.filter(function(x){return x.dataset.p==d.path&&!x.firstChild})[0];if(!b)return;if(d.err){b.textContent=d.err;b.style.color='#fff';return}
 rufMount(b,{src:SRC,cfg:CFG,data:d.oextswf,name:d.path.split('/').pop()},function(m){b.textContent=m||'This Flash file could not be played.';b.style.color='#fff'})});
box.forEach(function(b){parent.postMessage({act:'oextswf',v:b.dataset.p},'*')})})()
