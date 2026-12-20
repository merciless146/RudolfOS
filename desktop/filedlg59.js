/* ===== 2026-11-14: the Save and Open dialogs of Notepad, WordLite and WordPro =====
   Asked for: saving opens a dialog like the File Explorer: browse the folders, type a name, and choose the file type
   from a list; opening works the same way. fileDlg({mode:'save'|'open', title, name, types:[[label,[EXT,...]],...],
   start}) answers the chosen path (['C:',...]) or null. Folders open with a click (or Enter); a file's click puts its
   name in the box; the type list filters what is shown, and in a save puts its extension on the name (the first of the
   type's), replacing another type's; a name typed with an extension of its own keeps it; an existing file is replaced only after asking. Names are checked as the File
   Explorer checks them. Everything is drawn as text (never HTML from a file's name). */
window.__filedlg59=1;
function fileDlgStart(start){let c=Array.isArray(start)&&start.length?start.slice():(USER&&typeof homePath=='function'?homePath('DOCUMENTS'):['C:']);
 while(c.length>1&&!isDir(node(c)))c=c.slice(0,-1);return isDir(node(c))?c:['C:']}
/* 1.6.3 (docs/plan-1.6.3.md Part 22, item 2): the desktop's apps' Save and Open is File Explorer itself (xpick63.js
   explorerPick): the same signature and the same answer -- the chosen path (['C:',...]) or null -- now with File Explorer's
   sidebar, folders, views, search and preview in a window of its own. Notepad, WordPro, WordLite, the Paint apps, Scan and
   WordPro's Link to a file… all ask it through this, unchanged. */
function fileDlg(o){o=o||{};const save=o.mode=='save';
 const types=(o.types||[]).filter(t=>!(t[1]&&t[1].length==1&&t[1][0]=='*'));
 return explorerPick({mode:save?'save':'open',types,name:o.name,start:o.start,who:o.who||'Rudolf OS',title:o.title||(save?'Save as':'Open'),note:o.note}).then(r=>r&&r.length?r[0]:null)}
/* the types each editor offers */
const FD_TEXT=[['Text',['TXT']],['Markdown',['MD']],['Web page',['HTM','HTML']],['Lua program',['LUA']],['CSV table',['CSV']],['JSON',['JSON']],['Batch file',['BAT']]];
/* 1.6.3 Part 1 (Files: Word compatibility, item 1): WordPro's Save types, in this order; WordLite writes HTML alone, so it keeps
   its own three; WordPro's Open shows every document it reads (a .DOC it saved before among them) first, then the four */
const FD_DOC=[['WordPro document',['RDOC']],['Word document',['DOCX']],['Web page',['HTM','HTML']],['Text',['TXT']]];
const FD_DOC_OPEN=[['Documents',['RDOC','DOCX','DOC','ODT','HTM','HTML','TXT']]].concat(FD_DOC);
const FD_LITE=[['Rich document',['DOC']],['Web page',['HTM','HTML']],['Text (no formatting)',['TXT']]];
