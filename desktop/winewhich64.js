/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 5): which Wine is in use, and Rudolf OS's fixes in it.
   Settings › Apps › Linux gets a row "Which Wine" after "Windows programs": Debian's own Wine, or Rudolf OS's own (the
   Library's rudolf-wine, "Wine with Rudolf OS's game fixes": Debian's Wine rebuilt with Rudolf OS's patches) with its
   fixes listed; while Wine is not installed, which one Install Wine installs (Debian's, unless rudolf-wine is installed
   from the App Store) and where the other one is. Install Wine's window (a Windows program opened without Wine) says the
   same. It comes from debian/status (rudolf-debian status, rudolf-winewhich.h): winever and winefrom (dpkg's own record
   in Debian), rwine, rwver and rwfixes (the installed package's signed image: its source/series). The native Settings
   (iso/sys/apps/settings_apps.c ww_text) writes the same text. */
const WW_TITLE='"Wine with Rudolf OS\'s game fixes"';
/* the row's text ('' for no row): lines, the fixes as "• " lines */
function wwText(st){if(!st||!st.installed)return'';
 const fx=String(st.rwfixes||'').split('\t').map(s=>s.trim()).filter(Boolean),list=fx.length?'\nIts fixes:\n'+fx.map(f=>'• '+f).join('\n'):'';
 const v=st.winever?String(st.winever):'',rv=st.rwver?String(st.rwver):'';
 if(st.wine){if(!v)return'';
  if(st.winefrom=='rudolf')return`Wine ${v}, Rudolf OS's own: Debian's Wine with Rudolf OS's fixes for Windows games, from the App Store's ${WW_TITLE} (removing it there puts Debian's Wine back).`+
   (!st.rwine?' Its package is no longer installed: Debian\'s own Wine comes back at Debian\'s next update.':rv!=v?` The App Store has ${rv}: Debian takes it at its next update.`:list);
  return`Wine ${v}, Debian's own.`+(st.rwine?` Rudolf OS's own (${rv}) is installed from the App Store: Debian takes it at its next update.`:` Rudolf OS's own Wine, with fixes for Windows games, is in the App Store as ${WW_TITLE}.`)}
 if(st.rwine)return`Install Wine installs Rudolf OS's own Wine (${rv}, from the App Store's ${WW_TITLE}), with fixes for Windows games.`+list;
 return`Install Wine installs Debian's own Wine. Rudolf OS's own, with fixes for Windows games, is in the App Store as ${WW_TITLE}: installing it there installs Wine too.`}
if(typeof debWineCell=='function')debWineCell=__after(debWineCell,function(cell,st){if(!cell)return;const tr=cell.closest('tr');if(!tr)return;
 const old=tr.parentNode.querySelector('tr.ww64');if(old)old.remove();
 const t=wwText(st);if(!t)return;
 const r=document.createElement('tr');r.className='ww64';const a=document.createElement('td'),b=document.createElement('td');a.textContent='Which Wine';b.className='wwv';b.style.whiteSpace='pre-line';b.textContent=t;
 r.append(a,b);tr.after(r)},'winewhich64.js');
/* Install Wine's window (install56.js): which Wine it installs, under "Windows programs run with Wine, which is not installed yet" */
if(typeof wzBody=='function')wzBody=__after(wzBody,function(W){try{const p=W&&W.body&&W.body.querySelector('.wzstep');if(!p||p.previousElementSibling&&p.previousElementSibling.classList.contains('ww64p'))return;
 if(!/Windows programs run with Wine, which is not installed yet/.test(W.body.textContent))return;
 const t=wwText(Object.assign({},DEB.st||{},{wine:0}));if(!t)return;const q=document.createElement('p');q.className='ww64p';q.style.whiteSpace='pre-line';q.textContent=t;p.before(q)}catch(e){}},'winewhich64.js');
