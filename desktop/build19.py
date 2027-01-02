import base64,json,os,re,sys
# Where the page goes: the first argument, else the page on the disc (iso/www/index.html, beside this folder), so
# "cd desktop && python3 build19.py" is the whole of it. A path given is taken from where you are.
here=os.path.dirname(os.path.abspath(__file__))
B=os.path.join(here,'base_v24.html')
O=os.path.normpath(os.path.join(os.getcwd(),os.path.expanduser(sys.argv[1]))) if len(sys.argv)>1 else os.path.normpath(os.path.join(here,'../iso/www/index.html'))
if not os.path.isdir(os.path.dirname(O)):sys.exit('cannot write '+O+': '+os.path.dirname(O)+' is not there')
s=open(B).read()
def rep(a,b,n=1):
    global s
    c=s.count(a);assert c==n,(a[:90],c,n);s=s.replace(a,b)
L=lambda f:open(os.path.join(here,f)).read()
pinyin=open(os.path.join(here,'../libs/pinyin.min.json')).read()
od=base64.b64encode(open(os.path.join(here,'../libs/od/compiled/OpenDyslexic-Regular.woff2'),'rb').read()).decode()
odb=base64.b64encode(open(os.path.join(here,'../libs/od/compiled/OpenDyslexic-Bold.woff2'),'rb').read()).decode()
mods=['hooks61.js', 'frames63.js', 'core25.js', 'origin60.js', 'clock31.js', 'shell25.js', 'files25.js', 'apps25a.js', 'apps25b.js', 'icline64.js', 'a11y25.js', 'settings25.js', 'notey25.js', 'wp25.js', 'misc25.js', 'native25.js', 'props25.js', 'oext25.js', 'pkg25.js', 'sysupd25.js', 'tts25.js', 'print25.js', 'mail25.js', 'web25.js', 'linux26.js', 'wifi26.js', 'term26.js', 'emusnes26.js', 'emu26.js', 'blk2lua26.js', 'blitzpacks26.js', 'blitzen26.js', 'picker26.js', 'devices26.js', 'signin26.js', 'display26.js', 'shell26.js', 'tabs26.js', 'tm26.js', 'dl27.js', 'dlzip61.js', 'dlrm61.js', 'sb28.js', 'keep29.js', 'luau30.js', 'apps30.js', 'games30.js', 'boot30.js', 'stick30.js', 'drivecopy60.js', 'xfer61.js', 'bring62.js', 'shares62.js', 'hwcheck30.js', 'devlink40.js', 'osd31.js', 'net31.js', 'settings31.js', 'saver31.js', 'power31.js', 'wallpaper31.js', 'office45.js', 'notey45.js', 'web46.js', 'mem47.js', 'fonts47.js', 'weather47.js', 'name48.js', 'sec50.js', 'acct50.js', 'vault50.js', 'remote50.js', 'game51.js', 'bt51.js', 'lib52.js', 'tb54.js', 'desk54.js', 'home56.js', 'install56.js', 'tools56.js', 'storage56.js', 'rename56.js', 'keys56.js', 'accent56.js', 'appprops56.js', 'blitzdiag57.js', 'blitzknow60.js', 'blzdev60.js', 'errors57.js', 'apps57.js', 'net57.js', 'engine57.js', 'mobile58.js', 'apk58.js', 'tablet58.js', 'oracle58.js', 'private59.js', 'bmadd59.js', 'filedlg59.js', 'doctabs59.js', 'wplinks59.js', 'mictest59.js', 'keyring60.js', 'appnet63.js', 'sysext60.js', 'startup60.js', 'usbprint60.js', 'printq61.js', 'gpudrv61.js', 'fwguard164.js', 'sound58.js', 'sndrs60.js', 'games58.js', 'duel62.js', 'pkgren62.js', 'lock58.js', 'aurora58.js', 'statue58.js', 'desert62.js', 'gamesleep59.js', 'gamemode61.js', 'pkgbox59.js', 'gamemic165.js', 'devmode59.js', 'sc60.js', 'qr61.js', 'otp60.js', 'fido61.js', 'fprint63.js', 'rekey64.js', 'oraenc60.js', 'call59.js', 'inhibit60.js', 'links60.js', 'phonecalls59.js', 'modem59.js', 'mobile60.js', 'messages60.js', 'hotspot59.js', 'devkey59.js', 'setsearch59.js', 'titlebar59.js', 'tbbtn59.js', 'mon61.js', 'litepoint60.js', 'oneapp59.js', 'panels61.js', 'rest61.js', 'lean61.js', 'deskquick63.js', 'tbprog61.js', 'oradl64.js', 'tbside62.js', 'lxprog62.js', 'wineold62.js', 'tor59.js', 'xframe62.js', 'savedpage63.js', 'oracleart60.js', 'tmtop57.js', 'spreng45.js','spfn65.js', 'sprof45.js', 'spxl65.js', 'spxc65.js', 'spxh65.js', 'sptable165.js', 'spro45.js', 'pprof45.js', 'ppfind165.js', 'pplinks165.js', 'ppformat165.js', 'ppro45.js', 'oload60.js']
mods.insert(mods.index('office45.js')+1,'offlink165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 25, item 7): the rules for links that SpreadsheetPro and PresentPro share
mods.insert(mods.index('office45.js')+1,'wpdocx64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 24): WordPro's own .DOCX/.DOC/.ODT readers and .DOCX writer, SpreadsheetPro's .ODS and PresentPro's .ODP readers (after office45.js; before the apps that call them)
mods.insert(mods.index('emusnes26.js'),'pad164.js')   # 1.6.4 (docs/plan-1.6.4.md Part 28, item 1c): one list of the game controllers for every page (padList, padRead; Emu's pads)
mods.insert(mods.index('emusnes26.js'),'rumble165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 5): rumble in Emu (after pad164.js, whose padList it reads; emu26.js's game and Controls window call it)
mods.insert(mods.index('blzdev60.js')+1,'blzguard61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 26): Blitzen's guards in the page (after Blitzen's modules)
mods.insert(mods.index('blzguard61.js')+1,'blzsafe164.js')   # 1.6.4 (plan-1.6.4, track B2): requests to weaken security answered by the page; the model's answers checked
mods.insert(mods.index('blzsafe164.js')+1,'blzinject164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 2): instructions to Blitzen in what it is shown, taken out and pointed out
mods.insert(mods.index('blzinject164.js')+1,'blzsys164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 3): no commands for what Settings does
mods.insert(mods.index('blzsys164.js')+1,'blzsec164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 4): the secrets sentence only when a secret is asked for
mods.insert(mods.index('blzsec164.js')+1,'blzplain164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 5): a Rudolf OS answer, not a program, for a question that asks for no code
mods.insert(mods.index('blzplain164.js')+1,'blzhelp164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 6): the help pack as a map of today's Rudolf OS (Settings' pages and sections, Personalize, File Explorer, the apps)
mods.insert(mods.index('blzhelp164.js')+1,'blzlook164.js')   # 1.6.4 (plan-1.6.4, track B2, improvement 7): look up what is written for people first (no look-up for a question about what was added; the logs, the Help and the documents, not the source, for one that asks for no code)
mods.insert(mods.index('blzsec164.js')+1,'blzctx164.js')   # 1.6.4 (plan-1.6.4, Blitzen, improvement 12): what fits of a long chat, and only the log lines about a message
mods.insert(mods.index('settings25.js'),'personalize64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 22): Personalize, its window and pages (before settings25.js and the other modules that add rows to its pages)
mods.insert(mods.index('home56.js')+1,'mtime165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 4b; plan-1.6.4 track A2 items 19 and 18): the disk's own Modified for files and folders of a home on the disk, a small reference drawn as a file (after home56.js, whose HD, hdRel and hdSmallRef it uses; core25.js's fileMeta, home56.js and base_v24.html's fType and fIcon call it when they run)
mods.insert(mods.index('files25.js'),'xbig165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 8): a folder of thousands in File Explorer, only the rows in view made (xvList, before files25.js, which calls it)
mods.insert(mods.index('apps25a.js')+1,'ziplock165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 10): a ZIP protected by a password said as such, in Archive Manager and File Explorer's Extract here (after apps25a.js, whose archiveApp calls it, as files25.js's doUnzip does)
mods.insert(mods.index('apps25a.js')+1,'arcfmt165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 9): archives other than ZIP in Archive Manager (TAR.GZ, TGZ, GZ read in the page; the others said), after apps25a.js, whose archiveApp calls it
mods.insert(mods.index('dlzip61.js')+1,'arcone165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 11): one window for every archive -- ticks, Extract selected and Preview for one kept on the disk (dlzip61.js dlZipWin calls it), Preview in the page's (apps25a.js archiveApp)
mods.insert(mods.index('arcone165.js')+1,'arctree165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 13): the archive window's small things -- a tree, sort, filter, Select all/none, the ticked count, Enter, Add and New of several, Remove, the totals in the title (apps25a.js archiveApp and dlzip61.js dlZipWin call it)
mods.insert(mods.index('files25.js'),'xlist165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 4): File Explorer's status line (the disk's free space) and its columns' widths (before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xkeys165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 5): File Explorer's keyboard (before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xpath165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 a): File Explorer's address as buttons (after xlist165.js and xkeys165.js, whose xlT, xkLow and xkBare it uses; before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xbar165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 3): File Explorer's toolbar: what cannot act greyed, the words and then the buttons giving way to the width, the ⋯ menu (before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xside165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 2): File Explorer's sidebar: sections that fold, folders opened under a place, favourites by a drag (after xlist165.js and xkeys165.js, whose xlT, xkLetter and xkBare it uses; before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xgroup165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 6 a): File Explorer's list in groups (after xlist165.js, whose xlT it uses; before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'xsize165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 6 b): the size of File Explorer's icons and thumbnails (before files25.js, which calls it)
mods.insert(mods.index('files25.js'),'hid165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): hidden files shown where they are (before files25.js, which calls it; xfer61.js, winec165.js, fswatch64.js and trash64.js call it when it runs)
mods.insert(mods.index('files25.js'),'xsame165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a name that is there already, replace, skip or keep both (rpXfer, before files25.js and deskxfer61.js, which call it; its trSave before home56.js wraps it)
mods.insert(mods.index('files25.js'),'termat165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal (taRow, taItem, before files25.js and hid165.js's menus, which call them when they run)
mods.insert(mods.index('files25.js'),'newtpl165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 10): New… in File Explorer's right-click menu, empty files by the apps' own code and the home's Templates folder (ntKit, after xlist165.js and xsame165.js, whose xlT and rpRead it uses; before files25.js, which calls it)
mods.insert(mods.index('xfer61.js'),'xpause165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 8): a long copy paused (xpJob and xpDraw, which xfer61.js's xfJob calls; xsame165.js and xswap165.js wait at its gate)
mods.insert(mods.index('xfer61.js')+1,'xswap165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): the same for a drive, a share, a phone, a cloud and Upload (rrAsk and rrDo, which xfer61.js's xfRun calls; it uses xsame165.js's question)
mods.insert(mods.index('desk54.js')+1,'deskxfer61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 28): File Explorer to the desktop, dragging and Paste
mods.insert(mods.index('hotspot59.js')+1,'vpn62.js')   # 1.6.2 (docs/plan-1.6.2.md Part 33): the VPN (Settings › Network, after Share this connection; the network pop-up)
mods.insert(mods.index('vpn62.js')+1,'netportal63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 24): networks that ask you to sign in first (the icon's mark, the pop-up, the sign-in window, Settings › Privacy)
mods.insert(mods.index('netportal63.js')+1,'noinet64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 16, items 2 and 3): "Connected, no internet" (the icon's mark and tooltip, the pop-up's line and Check again, one notification, Weather, Settings › Network)
mods.insert(mods.index('printq61.js')+1,'scan62.js')   # 1.6.2 (docs/plan-1.6.2.md Part 34): Scan (after print25.js, files25.js, devices26.js, filedlg59.js and printq61.js, which it adds to)
mods.insert(mods.index('tbside62.js')+1,'ws163.js')   # 1.6.3 (docs/plan-1.6.3.md Part 29): the taskbar's workspace buttons (after shell25.js, mon61.js and panels61.js, whose wsGo, monShow and monBars it adds to)
mods.insert(mods.index('ws163.js')+1,'tabdrag165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 24, items 3 to 5): a taskbar tab, dragged (ws163.js's drag calls it)
mods.insert(mods.index('tabdrag165.js')+1,'tile165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 24, item 6): windows as tiles at the screen's edges and corners (ws163.js's and tabdrag165.js's drags call it)
mods.insert(mods.index('xframe62.js')+1,'onebar64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 10, items 2 to 4): the ⋮ on Rudolf's title bar for apps that draw a bar of their own (after xframe62.js, appprops56.js, settings25.js, oneapp59.js)
mods.insert(mods.index('sb28.js')+1,'fresh64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 12, item 2): Settings › Security › Ask again before system changes (its row after Secure Boot's, sb28.js)
mods.insert(mods.index('core25.js')+1,'pwlen65.js')   # 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): a new password's length and its hint (used by core25.js, a11y25.js, acct50.js, term26.js and base_v24.html's User Settings, all when they run)
mods.insert(mods.index('fprint63.js')+1,'oobe65.js')   # 1.6.5 (docs/plan-1.6.5.md Part 9): the setup's steps after the first sign-in (after otp60.js, fido61.js and fprint63.js, whose own set-up it opens, and a11y25.js's wizard, which counts its steps)
mods.insert(mods.index('fresh64.js')+1,'ttplace64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): Settings › Security › Refused by the page's HTML check (its rows after fresh64.js's)
mods.insert(mods.index('rekey64.js')+1,'usbhold64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): USB devices held while the screen is locked (after saver31.js's and lock58.js's lock hooks)
mods.insert(mods.index('oneapp59.js')+1,'cfold64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 1): C:\ folded into the account's home (after home56.js and oneapp59.js, whose homeLoad, homeSave and homeUnload it wraps)
mods.insert(mods.index('cfold64.js')+1,'vault64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 1, step 2): the games kept in the browser's storage written into the home (after cfold64.js, whose homeLoad and homeSave it wraps)
mods.append('oraclosed61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 10): Oracle's closed tabs (after oracle58.js: it adds to __oracleMenu)
if os.path.exists(os.path.join(here,'i18n25.js')):mods.append('i18n25.js')
mods.append('orafind61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 10): Oracle's find in page (after oracle58.js: it adds to __oracleMenu)
# 1.4.0: a top-level function defined in two modules replaces the earlier one without a word (the development
# link's dlPoll replaced the downloads' dlPoll, so downloads from real tabs never finished): stop the build instead
import re as _re
mods.append('orasafe63.js')   # 1.6.3: Oracle's safety and your data (about:safety; base_v24.html's page1 asks oraSafetyPage)
mods.append('orareader61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 10): Oracle's reader mode (after oracle58.js: it adds to __oracleMenu; Readability beside the page, below)
_seen={}
for _m in mods:
    for _n in set(_re.findall(r'^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)',L(_m),_re.M)):
        assert _n not in _seen,f'{_n} is defined in both {_seen.get(_n)} and {_m}: give one of them another name'
        _seen[_n]=_m
# 1.6.4: the same for a module against the page's own code (base_v24.html): shares62.js's netParse replaced the web search's,
# and every search typed in Oracle's address bar came back with no results. The nine below are replaced on purpose (the
# modules' own versions, since 1.2.5); any other name stops the build.
_base=set(_re.findall(r'^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)',open(B).read(),_re.M))
_MEANT={'fsSave','trSave','persistS','explorer','iconProps','settings','winMenu','deskMenu','addResize'}
for _n,_m in _seen.items():
    assert _n not in _base or _n in _MEANT,f'{_n} in {_m} replaces the function of that name in base_v24.html: give it another name'
# 1.5.9 (plan 10.1-10.2): self-contained apps are not in the page: each group is a file beside it (www/a/, named by
# its contents), loaded the first time the app is opened. The app's registration (its regApp line) stays in the page,
# and a stub of the same name loads the file, then calls the real one (which the file defines anew). A file that
# cannot load says so, with Try again. lazyApp(group) loads one by hand (WordPro's "Insert a spreadsheet table" and
# "Make a presentation" need SpreadsheetPro's and PresentPro's code).
mods.append('debsvc165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): Debian's services in Task Manager (tm26.js's System tab calls dsvBox when it is drawn)
mods.append('uninst165.js')   # 1.6.5: Windows programs run from where they are, and Uninstall for them and for Debian's apps
mods.append('orasession61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 10): Oracle's session in the account's folder
LAZY={'sheet':(['spreng45.js','spfn65.js','sprof45.js','spxl65.js','spxc65.js','spxh65.js','sptable165.js','spro45.js'],'sheetApp','SpreadsheetPro'),'deck':(['pprof45.js','ppfind165.js','pplinks165.js','ppformat165.js','ppro45.js'],'deckApp','PresentPro')}
LAZY_CODE={};LAZY_REG={}
for _g,(_fs,_fn,_nm) in LAZY.items():
    _c=''
    for _f in _fs:
        mods.remove(_f);_t=L(_f)
        _r=re.search(r"^regApp\('"+_g+r"',.*$",_t,re.M)
        if _r:LAZY_REG[_g]=_r.group(0);_t=_t[:_r.start()]+'/* (its regApp line is in the page) */'+_t[_r.end():]
        _c+=_t+'\n'
    LAZY_CODE[_g]=_c+'LAZY_DONE.'+_g+'=1;\n'
_lz='const LAZY_DONE={},LAZY_P={};let LAZY={};\n'
_lz+="""function lazyApp(g){if(LAZY_DONE[g])return Promise.resolve();return LAZY_P[g]||(LAZY_P[g]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=ttUrl(LAZY[g]);s.async=false;
 s.onload=()=>LAZY_DONE[g]?res():(delete LAZY_P[g],rej(new Error('incomplete')));s.onerror=()=>{delete LAZY_P[g];s.remove();rej(new Error('not found'))};document.head.appendChild(s)}))}
function aBytes(u){const x=new XMLHttpRequest();x.open('GET',u,false);x.overrideMimeType('text/plain; charset=x-user-defined');x.send();if(x.status!=200)throw new Error(u+': '+(x.status||'not found'));
 const t=x.responseText,b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i)&255;return b}
async function aFetch(u){const r=await fetch(u);if(!r.ok)throw new Error(u+': '+r.status);return r}
function lazyFail(name,g,retry){try{notify(name+' could not be loaded','Its files could not be read ('+LAZY[g]+'). Try again, or restart if it keeps happening.',{kind:'error',action:retry})}catch(e){}}
"""
for _g,(_fs,_fn,_nm) in LAZY.items():
    _lz+=f"async function {_fn}(...a){{const me={_fn};try{{await lazyApp('{_g}')}}catch(e){{lazyFail('{_nm}','{_g}',()=>{_fn}(...a));return null}}if({_fn}===me)throw new Error('{_nm}: not loaded');return {_fn}(...a)}}\n"
    _lz+=LAZY_REG[_g]+'\n'
mods.append('orablock61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 10): Oracle's ad and tracker blocking; its list (desktop/orablock61.json, iso/systools/blocklist.py) put in below
mods.append('orafp64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 17, item 5): the fingerprinting protection's setting (S.ofp), sent to Oracle's tabs as op fp (after orablock61.js, which wraps rtOpen the same way)
mods.append('orafpui64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 17, item 5's site menu and item 6): its switch in the shield's menu and Settings › Oracle › Fingerprinting (after oraenc60.js's Website data, before orasleep63.js's Memory)
mods.append('oravideo164.js')   # 1.6.4 (docs/plan-1.6.4.md Part 21, item 12): Prefer video formats the graphics card can play (S.oav1), sent to Oracle's tabs as op av1 (after orafp64.js/orafpui64.js's Fingerprinting, before orasleep63.js's Memory)
mods.append('orasleep63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 4): Oracle frees tabs not looked at for a while (after gamesleep59.js, oraenc60.js: Settings › Oracle)
mods.append('oratip63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 4): each of Oracle's tabs says its memory in its tooltip (after orasleep63.js: 💤)
mods.append('viewsource63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 35): View page source (after oracle58.js and tabs26.js: the tab's session; page1() asks vsPage, browser() vsSource)
mods.append('linkmenu64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 25): Oracle's right-click menu on a link, an image or a selection (after viewsource63.js: its menu asks oraCtxMenu first)
mods.append('inspect64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect in Oracle, Settings › Developer's switch (after linkmenu64.js and tools56.js)
mods.append('orapw63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 7, step 1): Oracle's own password manager (after oracle58.js and the other __oracleMenu ones)
mods.append('extwin63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 7, steps 3 to 6): the Chromium window opened from Oracle, where extensions run (after oracle58.js, oraclosed61.js and orapw63.js: it adds to __oracleMenu and takes Lite's "Open in Chromium"; Settings › Oracle › Extensions)
mods.append('wtint163.js')   # 1.6.3 (docs/plan-1.6.3.md Part 36): windows coloured by the theme (after accent56.js, whose Display Properties panel it adds to, and after a11y25.js's themeApply)
mods.append('cmdset165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 7): the Command Prompt's SETTINGS (after promptMount's wrappers, setsearch59.js, settings25.js and personalize64.js)
mods.append('termhelp63.js')   # 1.6.3: the Command Prompt's HELP, HELP ALL and HELP <name> (FreeBuff's user test)
mods.append('power63.js')   # 1.6.3: Shut down, Restart and Sign out ask about unsaved work; ⏻ Power gives a choice in the browser edition (after core25.js)
mods.append('gamemode63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 14): game mode frees the computer for the game (after game51.js, gamesleep59.js, gamemode61.js, office45.js)
mods.append('blzbox61.js')   # 1.6.1 (docs/plan-1.6.1.md Part 27): Blitzen's code runs, links and actions sandboxed (after blitzen26.js, blitzknow60.js, blzdev60.js)
mods.append('winec165.js')   # 1.6.5: Wine's own C: drive in File Explorer, and where a Windows shortcut leads (after files25.js and keep29's Properties)
mods.append('dev63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 15): Settings › Developer: its order, the administrator's rule, the trusted package keys, the pointers from the old places (after every module that adds to devPanel, secPanelS, usrPanelS, appsPanel, aboutPanel)
mods.append('beside63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Install beside… and Remove Rudolf OS from this drive, in Update and recovery (after settings25.js and oneapp59.js)
mods.append('grow64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): Rudolf OS's partition and Make Rudolf OS larger…, in Storage and backup (after storage56.js and oneapp59.js)
mods.append('shrink64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Make Rudolf OS smaller…, in Storage and backup, Recovery mode only (after grow64.js)
mods.append('fde64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 and 3; Part 5, item 4): Encrypt the whole disk in Update and recovery, Security › Drive encryption (after settings25.js, vault50.js, bring62.js, stick30.js and oneapp59.js)
mods.append('winefold64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): Settings › Apps › Windows programs' folders (after term26.js, wineold62.js, xpick63.js's explorerPick at its call and oneapp59.js)
mods.append('winewhich64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 9, item 5): Settings › Apps › Linux's "Which Wine" row and Install Wine's window say which Wine is in use and Rudolf OS's fixes (after term26.js's debWineCell and install56.js's wzBody)
mods.append('disc64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 18, item 4): the Media Player's Disc view (after a11y25.js's wrapper of media(), so its Disc button and bar are in every Media Player)
mods.append('discau164.js')   # 1.6.4 (docs/plan-1.6.4.md Part 18, item 3): a disc going in recognized, its AutoPlay prompt and Settings › Devices › AutoPlay (after disc64.js's mediaDisc and devices26.js's devPanel, which it adds to)
mods.append('format163.js')   # 1.6.3 (docs/plan-1.6.3.md Part 16): Format a USB stick, in File Explorer's Drives and in Storage and backup (after files25.js, stick30.js, storage56.js and linux26.js, which it adds to)
mods.append('fsperm64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): Properties › Permissions (called by files25.js's two Properties windows; uses home56.js's and cfold64.js's paths, core25.js's elevate)
mods.append('drvmount64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, track DP): a drive inside this computer opened after the administrator prompt, for every caller of mount?dev= (files25.js, picker26.js, emu26.js, drivecopy60.js, bring62.js, stick30.js; uses core25.js's elevate and rd)
mods.append('fswatch64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates, the folders open in File Explorer and on the desktop watched (after files25.js, home56.js and fsperm64.js's permOfC, which it uses)
mods.append('trash64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive: Delete on a drive to its Trash, the Trash window with every drive's (base_v24.html's trash() and files25.js's rDelete call it; after storage56.js and home56.js, which wrap trash())
mods.insert(mods.index('usbhold64.js'),'netadapt165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 22): a USB network adapter waits for an administrator (before usbhold64.js, whose box asks about it; files25.js's drawSide calls naSide)
mods.append('phone64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras in File Explorer: the sidebar's Phones, opening, Close (files25.js's drawSide and drawRemote call it)
mods.append('btfiles64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth: File Explorer's Send to Bluetooth device…, the question about a file offered, the transfers' window, Settings › Bluetooth's Receive files (files25.js's ctx and rCtx call it; after bt51.js, whose btPanel it adds to)
mods.append('cloud64.js')   # 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer, WebDAV and Nextcloud: the sidebar's Cloud, Add a cloud…, opening, Close, Remove (files25.js's drawSide and drawRemote call it)
mods.append('ownid165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): "Use my own ID", the window with each service's guide (after cloud64.js, whose clReq and clSay it uses); opened from signin165.js's window
mods.append('signin165.js')   # 1.6.5 (the same, step 4): Connected services, the sign-in's own window, and Settings' row for it when something uses one (after ownid165.js, cloud64.js and rekey64.js, whose row it follows)
mods.append('xpick63.js')   # 1.6.3 (docs/plan-1.6.3.md Part 22, items 1-2): File Explorer as the one file chooser (after files25.js, filedlg59.js and linux26.js, which it answers for)
mods.append('share164.js')   # 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): share a folder: Properties › Sharing, the mark, tray note, Settings › Network › Sharing, Help (after files25.js, fsperm64.js, settings25.js and apps25b.js)
mods.insert(mods.index('shell25.js')+1,'widgrid64.js')   # 1.6.4 (the owner, 2026-12-22): the desktop's widgets on the icons' grid, resized by whole cells (used by shell25.js's wgDraw and base_v24.html's layIcons)
mods.append('sndchip164.js')   # 1.6.4 (docs/plan-1.6.4.md Part 19, item 6): the sound chip that did not start: "No sound from the speakers" with "Restart to bring sound back" (after shell25.js's NCBTN, core25.js's evOn and shutdownDlg, power63.js and oneapp59.js's oaPost and OA_SVC)
mods.append('faces165.js')   # 1.6.5 (the owner, 2027-01-01; docs/plan-1.6.5.md Part 28): an account's picture, Personalize › Account picture (after personalize64.js, xpick63.js and base_v24.html's userUI)
mods.append('appsave165.js')   # 1.6.5 (the owner, 2027-01-01; docs/plan-1.6.5.md Part 27): what an app saves goes where a person expects it (after core25.js, xpick63.js, xfer61.js, dl27.js and storage56.js, which it uses)
mods.append('arcinst165.js')   # 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; plan-1.6.4 track A2 item 12): install from the archive -- the installers an archive holds named above Archive Manager's list, with Install… (apps25a.js archiveApp and dlzip61.js dlZipWin call it; after install56.js, whose wzDiskPath it wraps)
changes=open(os.path.join(here,'../CHANGELOG.md')).read()   # "What's new" and the notice after an update
# 1.5.9: Search in Settings: the pages' sections and settings (made by iso/qt/shell2/setsearch59_t.js --write)
_six=os.path.join(here,'settings-index.json');setidx=open(_six).read() if os.path.exists(_six) else '{}'
code='const SETIDX='+json.dumps(json.loads(setidx),ensure_ascii=False).replace('</','<\\/')+';\nconst PINYIN_JSON='+json.dumps(pinyin)+';\nconst RCHANGES='+json.dumps(changes).replace('</','<\\/')+';\n'+'\n'.join('__svcMod('+json.dumps(m)+');\n'+L(m) for m in mods)
code=code+'\n'+_lz+"\n__svcMod('base');"
_n=code.count('const ORA_BLOCK_LIST = null;');assert _n==1,_n
code=code.replace('const ORA_BLOCK_LIST = null;','const ORA_BLOCK_LIST = '+json.dumps(json.load(open(os.path.join(here,'orablock61.json'))),separators=(',',':')).replace('</','<\\/')+';')
anchor="(function(){const d=document.createElement('div');d.className='ic tr';"
rep(anchor,code+'\n'+anchor)
# 1.6.0 (plan Part 12, item 12): svc60.js before the page's own code (it holds back the timers a native app window's page starts while it
# loads; nothing on Standard), and the page's code's end marked
rep('<script>\nconst $=s=>document.querySelector(s);','<script>\n'+L('svc60.js')+'\n'+L('tt64.js')+'\n'+L('sanitize59.js')+'\nconst $=s=>document.querySelector(s);')
# 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): tt64.js, the page's Trusted Types policies, right after svc60.js: made before any other code of the page runs
# and, right after them, sanitize59.js (safeHtml, which ttDoc calls), not later among the modules: the page's startup already hands ttDoc its first HTML
rep("(async()=>{await loadUser();showLogin()})();\n</script></body>","(async()=>{await loadUser();showLogin()})();\n__svcEnd();\n</script></body>")
css=L('styles25.css')+"\n@font-face{font-family:'OpenDyslexic';src:url(data:font/woff2;base64,"+od+") format('woff2');font-weight:400}@font-face{font-family:'OpenDyslexic';src:url(data:font/woff2;base64,"+odb+") format('woff2');font-weight:700}\n"
# 1.4.7: the desktop's own fonts for Display Properties (fonts47.js): Gelasio, Fira Sans, Comic Neue (SIL OFL 1.1)
for fam,fn in (('Gelasio','Gelasio'),('Fira Sans','FiraSans'),('Comic Neue','ComicNeue')):
    for w,st in ((400,'Regular'),(700,'Bold')):
        b64=base64.b64encode(open(os.path.join(here,f'../libs/uifonts/{fn}-{st}.woff'),'rb').read()).decode()
        css+="@font-face{font-family:'%s';src:url(data:font/woff;base64,%s) format('woff');font-weight:%d}\n"%(fam,b64,w)
for w,st in ((400,'Regular'),(700,'Bold')):   # 1.6.5: Runik, Rudolf OS's own typeface (libs/runik/mkrunik.py makes it)
    b64=base64.b64encode(open(os.path.join(here,f'../libs/runik/Runik-{st}.woff'),'rb').read()).decode()
    css+="@font-face{font-family:'Runik';src:url(data:font/woff;base64,%s) format('woff');font-weight:%d}\n"%(b64,w)
i=s.index('</style>');s=s[:i]+css+s[i:]
# storage now lives in IndexedDB
rep("const save=()=>{try{localStorage.setItem('blockdos95',JSON.stringify(fs))}catch(e){}};","const save=()=>fsSave();")
# passwords: PBKDF2 with a per-user salt, encrypted homes, security keys
# (1.6.1, fido61.js: a security key read by rudolfd is the second step, and its keys open the files: then no old page-only key
# or code is asked; an account that needs its key and has none touched does not sign in)
rep("const h=await hsh(p),a=ACCTS.find(x=>x.n.toLowerCase()==n.toLowerCase()&&x.h==h);","let a=await pwFind(n,p),fkeys=null;if(a&&typeof fidoSignin=='function'){const g=await fidoSignin(a,p);if(g===false)a=null;else fkeys=g}if(a&&!fkeys&&a.pk&&!(await passkeyCheck(a))){a=null}if(a&&!fkeys&&a.otp&&typeof otpCheck=='function'&&!(await otpCheck(a,p))){a=null}")
rep("if(a){USER=a;loginFails=0;","if(a){USER=a;try{await userLogin(a,p,fkeys||undefined)}catch(err){console.warn(err)}loginFails=0;")
# 1.5.0: a failed sign-in goes into the health log (sec50.js; the account's name only when such an account exists)
rep("else{loginFails++;","else{loginFails++;try{hlNote('signin','wrong password for '+(ACCTS.some(x=>x.n.toLowerCase()==n.toLowerCase())?'the account '+n:'an account that does not exist'))}catch(e){}")
rep("if(await hsh(OP.get())!=USER.h)","if(!(await pwCheck(USER,OP.get())))",1)
rep("if(await hsh(o.op)!=USER.h)","if(!(await pwCheck(USER,o.op)))")   # (1.6.3: User Settings' Apply, usrApplyCore: the form's and the native Settings' handed over)
rep("USER.h=await hsh(p1)","USER.h=await pwMake(p1);await homeRekey(p1)",1)   # (1.6.5: usrApplyCore makes its own, with rudolfd's measure: pwlen65.js; this one is the 1.0 panel's, which nothing opens)
rep("if(pdel.size){ACCTS=ACCTS.filter(a=>!pdel.has(a));","if(pdel.size){pdel.forEach(a=>{a.id&&kvDel('home:'+a.id);try{rtForget(a)}catch(e){}try{localStorage.removeItem('bd95face:'+a.id)}catch(e){}});ACCTS=ACCTS.filter(a=>!pdel.has(a));")
rep("if(await hsh(SP.get())!=USER.h)","if(!(await pwCheck(USER,SP.get())))",2)
rep(".map(a=>({n:String(a.n),h:a.h,r:a.r==='admin'?'admin':'user'}))",".map(a=>({...a,n:String(a.n),h:a.h,r:a.r==='admin'?'admin':'user'}))")
rep("localStorage.setItem('bd95cells',","localStorage.setItem(cellKey(),",2)
# pen pressure in Paint
rep("x.lineWidth=sz;x.lineCap=x.lineJoin='round';x.beginPath();x.moveTo(lx,ly)","x.lineWidth=e.pointerType=='pen'&&e.pressure?Math.max(1,sz*e.pressure*2):sz;x.lineCap=x.lineJoin='round';x.beginPath();x.moveTo(lx,ly)")
# Notepad gets its own icon (spiral notepad and pencil)
rep("win('Notepad','📝'","win('Notepad','🗒️'")
rep("['📝','Notepad',notepad]","['🗒️','Notepad',notepad]")
rep('data-a="notepad">📝 Notepad','data-a="notepad">🗒️ Notepad')
# calculator: Standard / Scientific modes
rep("relabel();W.el.focus({preventScroll:true})}","relabel();try{calcModes(W,cg)}catch(e){}W.el.focus({preventScroll:true})}")
# WordPro additions and print/export CSS for watermarks and checklists
rep("const mb=q('.wp-mb');Object.keys(MENUS)","try{wpExtend(W,MENUS,W.__K={get ed(){return ed},get root(){return root},get sheet(){return sheet},q,touch,sched,rs,insertHTML,dialog,say,blocks,textNodes,docText,words,layout,get meta(){return meta},get path(){return p},get dirty(){return dirty},doSave:()=>doSave()});if(typeof offWordPro=='function')offWordPro(W,MENUS,W.__K);W.printDoc=printDoc}catch(e){console.warn('WordPro additions',e)}\n const mb=q('.wp-mb');Object.keys(MENUS)")
rep("  try{const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';f.srcdoc=ttDoc(html);","  if(typeof wpPrint=='function'&&wpPrint(W,html,{size:meta.size,land:meta.land,title:p?p.at(-1):'Untitled'}))return;\n  try{const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';f.srcdoc=ttDoc(html);")
rep("function loadTab(t){if(rtLoad(t))return;const u=t.h[t.i],r=page(u);","function loadTab(t){if(rtLoad(t))return;const u=t.h[t.i];let r=PV&&u=='about:home'&&typeof privHome=='function'?privHome(doc,esc):page(u);if(r.ext&&!r.frame&&typeof webWants=='function'&&webWants(u)){webOpen(u);r={title:webHost(u)+' (browser window)',html:webNote(u)}}")
rep("const metaCss=()=>","const metaCss=()=>(typeof wpWmCss=='function'?wpWmCss(meta):'')+")
# 1.4.4: the taskbar's volume is the system volume on installed Rudolf OS (osd31.js); Settings gets System volume and brightness
rep("function volUpd(){const v=volLevel(),","function volUpd(){if(RD&&sysVolUpd())return;const v=volLevel(),")
rep("$('#vol').onclick=volPop;","$('#vol').onclick=()=>RD?sysVolPop():volPop();")
rep("$('#vol').addEventListener('wheel',e=>{e.preventDefault();const m=S.snd.master;","$('#vol').addEventListener('wheel',e=>{e.preventDefault();if(RD&&SV.v!=null){sysVolStep(e.deltaY<0?1:-1);return}const m=S.snd.master;")
rep("const m=S.snd&&S.snd.master;cmenu(e.clientX,e.clientY,[[m&&m.on?'Mute':'Unmute',","if(RD&&SV.v!=null){cmenu(e.clientX,e.clientY,[[SV.m?'Unmute':'Mute',()=>sysVolSet({muted:SV.m?0:1})],['Volume controls…',()=>settings('vol')]],{title:'Sound'});return}const m=S.snd&&S.snd.master;cmenu(e.clientX,e.clientY,[[m&&m.on?'Mute':'Unmute',")
rep("The master volume scales all of them.","${RD?'“All desktop sounds” scales all of them, inside the system volume.':'The master volume scales all of them.'}",2)
rep("<div class='vr2 vm'><label><input type='checkbox' data-k='master' data-t='on'${m.on?' checked':''}> <b>Master volume</b>","<div class='vr2 vm'><label><input type='checkbox' data-k='master' data-t='on'${m.on?' checked':''}> <b>${RD?'All desktop sounds':'Master volume'}</b>")
# 1.4.4: the network icon, its popup and "connected" follow the real network on installed Rudolf OS (net31.js)
rep("const netUp=()=>!!(NETC.active&&","const netUp=()=>window.__net31?window.__net31.up&&navigator.onLine!==false:!!(NETC.active&&")
rep("function netUpd(){const B=$('#net');if(!B)return;","function netUpd(){if(window.__net31)return net31Upd();const B=$('#net');if(!B)return;")
rep("function netPop(){const old=document.querySelector('.np');","function netPop(){if(window.__net31)return net31Pop();const old=document.querySelector('.np');")
# 1.4.4: Network Settings drawn again into the same box (or Web search on the Oracle page): the old dirty check looked for fields no longer there
rep("CUST.net={dirty:()=>c.isConnected&&dirty()","CUST.net={dirty:()=>c.isConnected&&!!c.querySelector('#fn')&&dirty()")
# 1.4.4: Settings draws every page into the same box: an earlier page's footer stops updating itself once it is gone
rep("['input','change','click'].forEach(ev=>c.addEventListener(ev,()=>setTimeout(upd,0)));upd();f.upd=upd;return f}","['input','change','click'].forEach(ev=>c.addEventListener(ev,()=>setTimeout(()=>{if(f.isConnected)upd()},0)));upd();f.upd=upd;return f}")
# 1.4.4: the taskbar clock's time from the one formatter (clock31.js) the calendar, lock screen and screen saver use
rep("const p2=x=>String(x).padStart(2,'0'),dig=S.h24?p2(h)+':'+p2(m):((h%12)||12)+':'+p2(m)+' '+(h<12?'AM':'PM');","const dig=clockParts(n).time;")
# 1.4.7: Display Properties' fonts are fonts Rudolf OS has (fonts47.js); a font saved by an older version is read as its stand-in
rep("b.style.fontFamily=`'${S.ff}',Tahoma,Arial,sans-serif`","b.style.fontFamily=uiFontStack(S.ff)")
rep("<select id='ff'>${op(['Tahoma','Arial','Verdana','Trebuchet MS','Georgia','Times New Roman','Courier New','Comic Sans MS','Lucida Console'],S.ff)}</select>","<select id='ff'>${uiFontOptions(S.ff)}</select>")
rep("<select id='ff'>${opt(['Tahoma','Arial','Verdana','Trebuchet MS','Georgia','Times New Roman','Courier New','Comic Sans MS','Lucida Console'],S.ff)}</select>","<select id='ff'>${uiFontOptions(S.ff)}</select>")
rep("ff:'Tahoma'","ff:'DejaVu Sans'",2)
# 1.4.7: a tab the memory guard closed (mem47.js) shows Oracle's own page and a notification
rep("gone:why=>{if(t===T())st.textContent='This page stopped working'","gone:why=>{memGone(t,why,{T,sync,reload:()=>loadTab(t),st});if(t===T())st.textContent='This page stopped working'")
# 1.4.6: Oracle's dark pages (web46.js): the window knows it is Oracle, its menu has "Dark pages", its pages follow
rep("W.body.style.background='#fff';W.el.tabIndex=-1;","W.body.style.background='#fff';W.el.tabIndex=-1;W.el.classList.add('oracle');if(typeof webDarkWin=='function')setTimeout(()=>webDarkWin(W),0);",2)
rep("['Extensions',()=>nav('about:extensions')],['About Oracle',()=>nav('about:oracle')]];","['Extensions',()=>nav('about:extensions')],[()=>(WEB_DARK?'✓ ':'')+'Dark pages',()=>webDarkSet(!WEB_DARK)],['About Oracle',()=>nav('about:oracle')]];")
rep("MENU.forEach(([n,f])=>{const r=document.createElement('div');r.textContent=n;","MENU.concat(typeof window.__oracleMenu=='function'?window.__oracleMenu({url:cur(),tab:T()}):[]).forEach(([n,f])=>{const r=document.createElement('div');r.textContent=typeof n=='function'?n():n;")   # (1.5.8: oracle58.js adds Open in Chromium and FedCM)
rep("fr.src=r.frame||u;if(navigator.onLine===false)","fr._html=null;fr.src=r.frame||u;webDarkFrame(fr,true);if(navigator.onLine===false)")
rep("t.src=r.html;ttFrame(fr,r.html)}","t.src=r.html;fr._html=r.html+frameJs('oracle-tel')+frameJs('oracle-hover');webDarkFrame(fr,false);ttFrame(fr,webDarkHtml(fr._html))}")   # (1.6.0: tel: links in Oracle's pages, base_v24.html)
rep("+frameJs('oracle-hover');","+frameJs('oracle-hover')+frameJs('oracle-find');")   # (1.6.1: find in Oracle's own pages, orafind61.js)
# 1.4.4: a picture of your own as the background (wallpaper31.js) comes before a dynamic background and the colours
rep("const _u=window.__dyn?dynBg():'';","const _u=(typeof wpCss=='function'&&wpCss())||(window.__dyn?dynBg():'');")
# 1.4.5: the desktop's right-click item opens Settings (it said "Change background…")
rep("['Change background…',()=>settings('disp')]","['Open settings…',()=>settings()]")
s=s.replace('Rudolf Prompt','Command Prompt')
s=s.replace("<title>Rudolf OS</title>","<title>Rudolf OS</title>",1)
# 1.5.9 (plan 10.1): the dynamic backgrounds' pictures and the fonts become files beside the page (www/a/), named by
# their contents, so the browser fetches and decodes one only when it is shown or used, and the page is about a
# megabyte smaller. Only these: DYN's pictures (used as url()s and <img> sources) and @font-face sources.
import hashlib
_A=os.path.join(os.path.dirname(os.path.abspath(O)),'a');os.makedirs(_A,exist_ok=True);_keep=set()
_EXT={'image/webp':'webp','image/jpeg':'jpg','image/png':'png','font/woff2':'woff2','font/woff':'woff'}
def _out(uri):
    m=re.match(r'data:([a-z0-9/+.-]+);base64,(.*)$',uri,re.S)
    if not m or m.group(1) not in _EXT:return uri
    b=base64.b64decode(m.group(2));n=hashlib.sha256(b).hexdigest()[:16]+'.'+_EXT[m.group(1)]
    f=os.path.join(_A,n);_keep.add(n)
    if not os.path.exists(f):open(f,'wb').write(b)
    return 'a/'+n
_i=s.find('const DYN=');_j=s.find('\n',_i)
_m=re.match(r'const DYN=(\{.*\});?$',s[_i:_j])
assert _m,'DYN not found'
_D=json.loads(_m.group(1))
for _k,_v in _D.items():
    for _f in list(_v):
        if isinstance(_v[_f],str) and _v[_f].startswith('data:'):_v[_f]=_out(_v[_f])
s=s[:_i]+'const DYN='+json.dumps(_D,ensure_ascii=False,separators=(',',':'))+';'+s[_j:]
s=re.sub(r"(@font-face\{[^}]*?src:url\()(data:font/[a-z0-9]+;base64,[A-Za-z0-9+/=]+)(\))",lambda m:m.group(1)+_out(m.group(2))+m.group(3),s)
# ...and the SNES core (163 KB of WebAssembly as base64): fetched when a SNES game is first played
_EXT['application/wasm']='wasm'
s=re.sub(r"const EMU_SNES_WASM='([A-Za-z0-9+/=]+)';",lambda m:"const EMU_SNES_URL='"+_out('data:application/wasm;base64,'+m.group(1))+"';",s)
assert 'EMU_SNES_URL' in s
# 1.6.1 (docs/plan-1.6.1.md Part 23 B, stage 1): the Quake engine (632 KB of WebAssembly as base64) and the Galaxy Map's universe (261 KB of
# gzip as base64), the page's last big payloads: files beside it, read only when that app uses them (every window parsed them before).
# aBytes reads one at once (a synchronous request: the Quake engine's checks are synchronous), aFetch when the caller waits anyway;
# a file that is not there throws (the app says it could not be loaded), never an empty engine
_EXT['application/gzip']='gz'
_n=len(re.findall(r"const QWASM_B64='[A-Za-z0-9+/=]+';",s));assert _n==1,_n
s=re.sub(r"const QWASM_B64='([A-Za-z0-9+/=]+)';",lambda m:"const QWASM_URL='"+_out('data:application/wasm;base64,'+m.group(1))+"';",s)
rep("QWASM=Uint8Array.from(atob(QWASM_B64),c=>c.charCodeAt(0))","QWASM=aBytes(QWASM_URL)")
_n=len(re.findall(r"const GM_UNI='[A-Za-z0-9+/=]+',",s));assert _n==1,_n
s=re.sub(r"const GM_UNI='([A-Za-z0-9+/=]+)',",lambda m:"const GM_UNI_URL='"+_out('data:application/gzip;base64,'+m.group(1))+"',",s)
rep("const bin=Uint8Array.from(atob(GM_UNI),c=>c.charCodeAt(0));","let bin;try{bin=new Uint8Array(await (await aFetch(GM_UNI_URL)).arrayBuffer())}catch(e){try{notify('Galaxy Map could not be loaded','Its files could not be read ('+GM_UNI_URL+'). Try again, or restart if it keeps happening.',{kind:'error'})}catch(x){}throw e}")
assert 'QWASM_B64' not in s and 'GM_UNI\'' not in s and 'atob(GM_UNI)' not in s
# the lazy groups' files (named by their contents, like the pictures)
_EXT['text/javascript']='js'
_LZ={_g:_out('data:text/javascript;base64,'+base64.b64encode(_c.encode()).decode()) for _g,_c in LAZY_CODE.items()}
s=s.replace("const LAZY_DONE={},LAZY_P={};let LAZY={};","const LAZY_DONE={},LAZY_P={};let LAZY="+json.dumps(_LZ)+";",1)
# 1.6.1 (Part 10): Mozilla's Readability (libs/readability, Apache-2.0) for Oracle's reader mode, a file beside the page read the first time it is used
_n=s.count("const ORA_RDB_URL = '';");assert _n==1,_n
# 1.6.4 (docs/plan-1.6.4.md Part 1, item 4): its two writes into the parsed copy of the page (an inert document) through ttInert (tt64.js):
# Trusted Types refuses a plain string there too
_rd=open(os.path.join(here,'../libs/readability/Readability.js'),encoding='utf8').read()
for _a,_b in (('page.innerHTML = pageCacheHtml;','ttInert(page, pageCacheHtml);'),('tmp.innerHTML = noscript.innerHTML;','ttInert(tmp, noscript.innerHTML);')):
    assert _rd.count(_a)==1,_a;_rd=_rd.replace(_a,_b)
_rd='/* Changed by Rudolf OS 1.6.4 (desktop/build19.py): two innerHTML writes go through ttInert */\n'+_rd
s=s.replace("const ORA_RDB_URL = '';","const ORA_RDB_URL = '"+_out('data:text/javascript;base64,'+base64.b64encode(_rd.encode()).decode())+"';")
# 1.6.1 (docs/plan-1.6.1.md Part 23 B, stage 2): the native desktop's apps' page, without the modules no app of it uses (oapage61.py)
# 1.6.3 (docs/plan-1.6.3.md Part 20, item 3b): the frames' scripts (desktop/frames63/*.js) as FRAMEJS, and every inline script of a
# page listed by hash in the page itself (csphash.py), for the policy: the apps' page's list made before it is named
import csphash;_FR=csphash.frames(here)
_n=s.count('const FRAMEJS = null;');assert _n==1,_n
s=s.replace('const FRAMEJS = null;','const FRAMEJS = '+json.dumps(_FR,ensure_ascii=False).replace('</','<\\/')+';')
import oapage61;_EXT['text/html']='html';oapage61.CSPMETA=lambda pg,ex=():csphash.meta(pg,list(_FR.values())+list(ex));s,_oah=oapage61.build(s,L,_out)
s=csphash.meta(s,_FR.values())
for _n in os.listdir(_A):
    if _n not in _keep:os.remove(os.path.join(_A,_n))
open(O,'w').write(s);print(len(s),len(_keep),'files in a/, page',O)
# 1.5.7: Blitzen's reference material (docsindex.py), beside the desktop
import docsindex;_j=docsindex.build();open(os.path.join(os.path.dirname(os.path.abspath(O)),'blitzen-docs.json'),'w').write(json.dumps(_j,ensure_ascii=False,separators=(',',':')))
