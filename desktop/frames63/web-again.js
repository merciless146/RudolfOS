document.getElementById('again').onclick=()=>parent.postMessage({act:'ext',v:JSON.parse(document.getElementById('again-u').textContent)},'*')
