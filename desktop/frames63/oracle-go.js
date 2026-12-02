/* Oracle's own pages (1.6.3 Part 20, item 3b): go(address) and act(name, value) ask Oracle, outside the frame; links and buttons
   say what they do in data-u (an address) or data-act and data-arg (JSON), never in an on…= attribute */
function go(u){parent.postMessage({go:u},'*')}function act(a,v){parent.postMessage({act:a,v:v},'*')}
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('[data-act],a[data-u]');if(!a)return;e.preventDefault();
if(a.hasAttribute('data-act')){var v=a.getAttribute('data-arg');if(v!=null){try{v=JSON.parse(v)}catch(x){v=undefined}}else v=undefined;act(a.getAttribute('data-act'),v)}else go(a.getAttribute('data-u'))});
