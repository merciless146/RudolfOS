/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 10): "New…" in the right-click menu of an empty place in File Explorer, under New file: a menu of its own with
   - a text file, and an empty one of each kind the apps make (WordPro, SpreadsheetPro, PresentPro, Paint, a Lua script), by the app's own code: what the app
     writes when a new document of its is saved with nothing in it (wpFile and ptBlank in base_v24.html, spToJSON, ppToJSON);
   - the files in the home's Templates folder, copied under their name, NT_PAGE at a time (the folders in it are not offered);
   - Open the Templates folder, which makes it if there is none. No example files are shipped.
   What is made gets a name of its own (uniq: nothing is ever written over), is chosen and has its name ready to be typed, as New file does; Undo puts it in
   the Trash. A template is the account's own file, so it is copied as Copy copies it: the rules on which types may come in are for what comes from outside.
   Its name is data: put in as text, cut in the middle when it is long, what would turn its letters round taken out.
   ntKit(W, A) -> what files25.js calls. Tests: iso/qt/shell2/newtpl165_t.js, iso/qt/webkit/newtpl165_ci.py, iso/qt/native/newtpl165_t.js. */
const NT_ROWS=`New…|Nuevo…|Novo…|Nouveau…|Neu…|Создать…|新建…|新規作成…|새로 만들기…
New|Nuevo|Novo|Nouveau|Neu|Создать|新建|新規|새로 만들기
Text file|Archivo de texto|Arquivo de texto|Fichier texte|Textdatei|Текстовый файл|文本文件|テキスト ファイル|텍스트 파일
Document ({a})|Documento ({a})|Documento ({a})|Document ({a})|Dokument ({a})|Документ ({a})|文档 ({a})|文書 ({a})|문서 ({a})
Spreadsheet ({a})|Hoja de cálculo ({a})|Planilha ({a})|Feuille de calcul ({a})|Tabelle ({a})|Таблица ({a})|电子表格 ({a})|表計算シート ({a})|스프레드시트 ({a})
Presentation ({a})|Presentación ({a})|Apresentação ({a})|Présentation ({a})|Präsentation ({a})|Презентация ({a})|演示文稿 ({a})|プレゼンテーション ({a})|프레젠테이션 ({a})
Picture ({a})|Imagen ({a})|Imagem ({a})|Image ({a})|Bild ({a})|Рисунок ({a})|图片 ({a})|画像 ({a})|그림 ({a})
Script ({a})|Script ({a})|Script ({a})|Script ({a})|Skript ({a})|Скрипт ({a})|脚本 ({a})|スクリプト ({a})|스크립트 ({a})
More templates ({n})…|Más plantillas ({n})…|Mais modelos ({n})…|Plus de modèles ({n})…|Weitere Vorlagen ({n})…|Ещё шаблоны ({n})…|更多模板 ({n})…|その他のテンプレート ({n})…|템플릿 더 보기 ({n})…
Open the Templates folder|Abrir la carpeta Plantillas|Abrir a pasta Modelos|Ouvrir le dossier Modèles|Vorlagenordner öffnen|Открыть папку шаблонов|打开模板文件夹|テンプレート フォルダーを開く|템플릿 폴더 열기
The Templates folder could not be read.|No se pudo leer la carpeta Plantillas.|Não foi possível ler a pasta Modelos.|Le dossier Modèles n’a pas pu être lu.|Der Vorlagenordner konnte nicht gelesen werden.|Не удалось прочитать папку шаблонов.|无法读取模板文件夹。|テンプレート フォルダーを読み込めませんでした。|템플릿 폴더를 읽을 수 없습니다.
A file put here is offered under New… in the right-click menu.|Un archivo puesto aquí aparece en Nuevo… del menú contextual.|Um arquivo colocado aqui aparece em Novo… no menu do botão direito.|Un fichier placé ici est proposé sous Nouveau… dans le menu contextuel.|Eine Datei in diesem Ordner erscheint im Kontextmenü unter Neu….|Файл из этой папки появится в контекстном меню в разделе «Создать…».|放在此处的文件会出现在右键菜单的“新建…”中。|ここに置いたファイルは、右クリック メニューの「新規作成…」に表示されます。|여기에 둔 파일은 마우스 오른쪽 단추 메뉴의 ‘새로 만들기…’에 나타납니다.
A file called Templates is in your home, so the folder cannot be made.|En su carpeta personal hay un archivo llamado Templates, así que no se puede crear la carpeta.|Há um arquivo chamado Templates na sua pasta pessoal, por isso a pasta não pode ser criada.|Un fichier nommé Templates se trouve dans votre dossier personnel : le dossier ne peut pas être créé.|In Ihrem persönlichen Ordner liegt eine Datei namens Templates, daher kann der Ordner nicht erstellt werden.|В вашей домашней папке есть файл с именем Templates, поэтому папку создать нельзя.|您的主文件夹中已有名为 Templates 的文件，因此无法创建该文件夹。|ホームに Templates という名前のファイルがあるため、フォルダーを作成できません。|홈에 Templates라는 파일이 있어 폴더를 만들 수 없습니다.
“{a}” could not be made: {b}|No se pudo crear «{a}»: {b}|Não foi possível criar “{a}”: {b}|Impossible de créer « {a} » : {b}|„{a}“ konnte nicht erstellt werden: {b}|Не удалось создать «{a}»: {b}|无法创建“{a}”：{b}|「{a}」を作成できませんでした：{b}|‘{a}’을(를) 만들 수 없습니다: {b}
It is not there any more.|Ya no está ahí.|Não está mais lá.|Il n’est plus là.|Sie ist nicht mehr da.|Его там больше нет.|它已不在那里。|もうそこにありません。|더 이상 없습니다.
“{a}” was made in {b}.|Se creó «{a}» en {b}.|“{a}” foi criado em {b}.|« {a} » a été créé dans {b}.|„{a}“ wurde in {b} erstellt.|«{a}» создан в {b}.|已在 {b} 中创建“{a}”。|「{a}」を {b} に作成しました。|{b}에 ‘{a}’을(를) 만들었습니다.`;
NT_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const NT_PAGE=12;
/* [the app, its row, the app's name, icon, the new file's name, what is in it] */
const NT_KINDS=[['wordpro','Document ({a})','WordPro','📝','New document.rdoc',()=>{const m=Object.assign(wpMeta0(),{cols:''});return wpFile(m,'<p><br></p>',(typeof wpWmCss=='function'?wpWmCss(m):'')+WP_CSS_DOC)}],
 ['sheet','Spreadsheet ({a})','SpreadsheetPro','📊','New spreadsheet.rsheet',async()=>{await lazyApp('sheet');return spToJSON(spBookNew())}],
 ['deck','Presentation ({a})','PresentPro','📽️','New presentation.rdeck',async()=>{await lazyApp('deck');return ppToJSON(ppDeckNew('office'))}],
 ['paint','Picture ({a})','Paint','🎨','New picture.png',()=>{const c=document.createElement('canvas');c.width=640;c.height=400;ptBlank(c);return c.toDataURL('image/png')}],
 ['code','Script ({a})','Lua','🌙','New script.lua',()=>'']];
/* the Templates folder: its path, or null. "Templates" as it is written first, then in any case */
function ntDir(){const H=USER?homePath():null,h=H&&node(H);if(!isDir(h))return null;const is=k=>Object.prototype.hasOwnProperty.call(h,k)&&isDir(h[k]),k=is('Templates')?'Templates':Object.keys(h).find(k=>k.toUpperCase()=='TEMPLATES'&&is(k));return k==null?null:[...H,k]}
/* the templates: {l: their paths by name, bad: the folder could not be read (or not within 5 s: a menu does not wait for ever)} */
async function ntList(){const p=ntDir();if(!p)return{l:[]};
 if(!await Promise.race([rpRead(p).catch(()=>false),new Promise(r=>setTimeout(()=>r(false),5000))]))return{l:[],bad:true};const d=node(p);if(!isDir(d))return{l:[]};
 return{l:Object.keys(d).filter(k=>k[0]!='.'&&!isDir(d[k])).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'})).map(k=>[...p,k])}}
/* a file's name as a row of a menu (at most 120 bytes: the native desktop's rows hold 127) */
function ntLabel(s){const a=Array.from(String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g,' '));const by=t=>new TextEncoder().encode(t).length,all=a.join('');if(a.length<=46&&by(all)<=120)return all;
 let n=30,t;do t=a.slice(0,n).join('')+'…'+a.slice(-Math.min(14,n)).join('');while(by(t)>120&&--n);return t}
function ntKit(W,A){let turn=0;
 async function make(pn,dir,name,val){if(!await A.needWrite(dir))return;const kc=caseKept(dir),nm=kc?caseSafe(name):name.toUpperCase();
  const fail=m=>A.say(xlT('“{a}” could not be made: {b}',{a:nm,b:m}),true);let v;try{v=await val(nm)}catch(e){return fail(e&&e.message||String(e))}
  if(!await rpRead(dir)||!isDir(node(dir)))return fail(T_('That folder is not there any more.'));A.made(pn,dir,uniq(node(dir),nm),v)}
 const copy=(pn,dir,p)=>make(pn,dir,p.at(-1),async nm=>{const v=node(p);if(typeof v!='string')throw new Error(T_('It is not there any more.'));return A.copy(v,nm)});
 async function folder(pn){let p=ntDir();if(!p){const H=homePath(),h=node(H);if(!isDir(h)||!await A.needWrite(H))return;if(Object.keys(h).some(k=>k.toUpperCase()=='TEMPLATES'))return A.say(T_('A file called Templates is in your home, so the folder cannot be made.'),true);
   p=[...H,caseKept(H)?'Templates':'TEMPLATES'];h[p.at(-1)]={};fsSave();EXPL.forEach(f=>f())}
  A.go(pn,p);A.say(T_('A file put here is offered under New… in the right-click menu.'))}
 /* FROM: the first template shown */
 async function menu(x,y,pn,from){const t=++turn,dir=pn.path.slice(),r=await ntList();if(t!=turn||!W.el.isConnected||CMENU)return;
  const L=r.l.slice(from,from+NT_PAGE),more=r.l.length-from-L.length,tpl=L.map(p=>[ntLabel(pName(p)),()=>copy(pn,dir,p),true,{icon:fIcon(p.at(-1),node(p))}]);if(more>0)tpl.push([xlT('More templates ({n})…',{n:more}),()=>menu(x,y,pn,from+NT_PAGE)]);
  cmenu(x,y,[...(from?[]:[[T_('Text file'),()=>A.create(0),true,{icon:'📄'}],...NT_KINDS.filter(k=>APPS[k[0]]).map(k=>[xlT(k[1],{a:k[2]}),()=>make(pn,dir,k[4],k[5]),true,{icon:k[3]}]),'-']),...tpl,r.bad?[T_('The Templates folder could not be read.'),null,false]:null,
   ...(USER?['-',[T_('Open the Templates folder'),()=>folder(pn),true,{icon:'📁'}]]:[])],{title:T_('New'),kbd:true})}
 /* the row of the right-click menu that opens it */
 return{item(x,y){const pn=A.P();return[T_('New…'),()=>menu(x,y,pn,0),!pn.special&&!pn.remote,{icon:'➕'}]}}}
