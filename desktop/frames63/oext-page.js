var N=JSON.parse(document.getElementById('oext-n').textContent);function ask(v){parent.postMessage({act:'oext',v:v,n:N},'*')}
addEventListener('message',function(e){if(e.data&&typeof e.data.oexthtml=='string')document.getElementById('ox').innerHTML=e.data.oexthtml});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button[data-v]');if(b)ask(b.dataset.v)});
document.addEventListener('change',function(e){if(e.target.dataset&&e.target.dataset.v=='click')ask(e.target.checked?'click1':'click0')});ask('state')
