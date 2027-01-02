/* ===== 1.6.5 (docs/plan-1.6.5.md Part 7): the Command Prompt does what Settings does, by the same way =====
   It gains no power of its own: a command calls the very function behind its Settings row. Here so far: SETTINGS [words] (item 1), which opens
   Settings where the words lead and changes nothing. The words are looked up in Settings' own search (setsearch59.js: ssAll, ssMatch).
   A command of this file comes last of all (base_v24.html exec): an account's own SETTINGS.LUA or .BAT, or a package's command, runs as before. */
const CX_ROWS=`Several settings match. Type a number and press Enter to open one:|Coinciden varios ajustes. Escribe un número y pulsa Intro para abrir uno:|Várias configurações correspondem. Digite um número e pressione Enter para abrir uma:|Plusieurs paramètres correspondent. Tapez un numéro et appuyez sur Entrée pour en ouvrir un :|Mehrere Einstellungen passen. Geben Sie eine Nummer ein und drücken Sie die Eingabetaste, um eine zu öffnen:|Найдено несколько параметров. Введите номер и нажмите Enter, чтобы открыть один из них:|有多个设置匹配。输入编号并按回车键打开其中一个：|複数の設定が見つかりました。番号を入力して Enter キーを押すと開きます：|여러 설정이 일치합니다. 번호를 입력하고 Enter 키를 누르면 열립니다:
No settings match. Type SETTINGS alone to open Settings.|Ningún ajuste coincide. Escribe solo SETTINGS para abrir Configuración.|Nenhuma configuração corresponde. Digite apenas SETTINGS para abrir as Configurações.|Aucun paramètre ne correspond. Tapez SETTINGS seul pour ouvrir les Paramètres.|Keine Einstellung passt. Geben Sie nur SETTINGS ein, um die Einstellungen zu öffnen.|Ничего не найдено. Введите только SETTINGS, чтобы открыть Параметры.|没有匹配的设置。只输入 SETTINGS 可打开“设置”。|一致する設定はありません。SETTINGS だけを入力すると設定が開きます。|일치하는 설정이 없습니다. SETTINGS만 입력하면 설정이 열립니다.
There are more: add a word to find fewer.|Hay más: añade una palabra para reducir la lista.|Há mais: adicione uma palavra para reduzir a lista.|Il y en a d’autres : ajoutez un mot pour réduire la liste.|Es gibt noch mehr: Ein weiteres Wort verkürzt die Liste.|Есть и другие: добавьте слово, чтобы сократить список.|还有更多：再加一个词可缩小范围。|ほかにもあります。言葉を足すと絞り込めます。|더 있습니다. 단어를 추가하면 목록이 줄어듭니다.
There is no such number in the list.|Ese número no está en la lista.|Esse número não está na lista.|Ce numéro n’est pas dans la liste.|Diese Nummer steht nicht in der Liste.|Такого номера нет в списке.|列表中没有这个编号。|その番号はリストにありません。|목록에 없는 번호입니다.
Opening|Abriendo|Abrindo|Ouverture de|Wird geöffnet:|Открывается:|正在打开|開いています：|여는 중:`;
CX_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const CX_MAX=20;
const cxPlace=e=>(e.p+' › '+e.t).split(' › ').map(T_).join(' › ');   /* (an entry's place, then its own name, in the account's language) */
const cxFlat=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,'');   /* ("Wi-Fi", "wi fi" and "WIFI" are one name) */
/* what WORDS find: one entry when they are a setting's whole name or its whole place (a page before a setting of that name), else all the search
   finds, by the names in the account's language too */
function cxFind(q){const L=ssAll(setSec()).map(e=>Object.assign({},e,{kw:e.kw+' '+T_(e.t)})),f=cxFlat(q);if(!f)return[];
 const ex=L.filter(e=>[e.t,T_(e.t)].some(t=>cxFlat(t)==f)),pg=ex.filter(e=>e.page),pl=L.filter(e=>[cxPlace(e),e.p+e.t].some(t=>{t=cxFlat(t);return t==f||t==cxFlat(T_('Settings'))+f||t=='settings'+f}));
 if(pl.length==1)return pl;if(pg.length==1)return pg;if(ex.length==1)return ex;
 const R=ssMatch(L,q);return R.length?R:L.filter(e=>cxFlat(T_(e.t)).includes(f))}   /* (letters the search does not know, as Russian or Japanese: part of the name) */
/* Settings (or Personalize) at E; on the native desktop another window does it, which is given the page and the row's number */
function cxOpen(e){const ps=e.app=='personalize';
 if(typeof ONEAPP!='undefined'&&ONEAPP&&(OA.main||OA_SVC)&&oaOut())return(ps?personalize:settings)(ssAt(e));
 (ps?personalize:settings)(e.k);const W=ps?PSW:SW;if(W)ssOpen(W,e,1)}
function cxShow(P,e){P.print(T_('Opening')+' '+cxPlace(e));cxOpen(e)}
const CX={
 SETTINGS(P,a){const q=a.join(' ').trim();if(!q){settings();return}
  const R=cxFind(q);if(!R.length)return P.print(T_('No settings match. Type SETTINGS alone to open Settings.'));if(R.length==1)return cxShow(P,R[0]);
  const L=P.__pick=R.slice(0,CX_MAX);P.print(T_('Several settings match. Type a number and press Enter to open one:'));L.forEach((e,i)=>P.print(String(i+1).padStart(4)+'  '+cxPlace(e)));
  if(R.length>L.length)P.print('      '+T_('There are more: add a word to find fewer.'))}};
/* exec's last resort before "Bad command": true when the command is one of these */
function cmdSet(P,u,a){if(!Object.hasOwn(CX,u))return false;CX[u](P,a);return true}
/* the number typed after a list: only the next line typed at the prompt, never a script's line; anything else typed is a command as ever */
{const _p=promptMount;promptMount=function(...a){const P=_p(...a),i=P.input;if(!i)return P;
 i.addEventListener('keydown',e=>{if(e.key!='Enter'||e.isComposing||!P.__pick)return;const L=P.__pick,v=i.value.trim();if(!/^\d{1,3}$/.test(v)){if(v)P.__pick=null;return}
  e.preventDefault();e.stopImmediatePropagation();P.print(P.term.querySelector('.pr').textContent+i.value);i.value='';const x=L[+v-1];if(!x)return P.print(T_('There is no such number in the list.'));P.__pick=null;cxShow(P,x)},true);return P}}
