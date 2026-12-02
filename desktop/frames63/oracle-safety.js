function show(id){document.querySelectorAll('.os-e.hl').forEach(e=>e.classList.remove('hl'));const e=document.getElementById(id);if(!e)return;e.classList.add('hl');e.scrollIntoView({block:e.offsetHeight>innerHeight*.8?'start':'center'})}
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[data-show]');if(!a)return;e.preventDefault();show(a.getAttribute('data-show'))});
{const w=JSON.parse(document.getElementById('os-want').textContent);if(w)addEventListener('load',()=>setTimeout(()=>show(w),60))}
