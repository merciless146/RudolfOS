/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 20, item 3b): the scripts of the frames the page draws itself
   A srcdoc frame (Oracle's own pages, the app previews, Memory's, the reader's…) has the page's policy, which runs no inline
   script but those it lists by hash. So the frames' scripts are fixed texts, one file each in desktop/frames63/ (build19.py
   puts them into FRAMEJS below and their SHA-256s into the page's list, csphash.py), never built from data: what a frame needs
   to know comes as data beside it (frameData: <script type="application/json">, which never runs), and its links and buttons
   carry data-go and data-act instead of on…= attributes (frames63/go.js listens for them).
   frameJs(name): the <script> element of one of them, exactly as hashed. frameData(id, value): the data element. */
const FRAMEJS = null;
function frameJs(n){if(!FRAMEJS||typeof FRAMEJS[n]!='string')throw new Error('no frame script '+n);return '<scr'+'ipt>'+FRAMEJS[n]+'</scr'+'ipt>'}
function frameData(id,v){return '<scr'+'ipt type="application/json" id="'+String(id).replace(/[^\w-]/g,'')+'">'+JSON.stringify(v===undefined?null:v).replace(/</g,'\\u003c')+'</scr'+'ipt>'}
