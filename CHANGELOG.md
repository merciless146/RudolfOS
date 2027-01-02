# Rudolf OS changes

Each version's first line after "Summary:" is what Settings shows before an update is installed; the list is what
"What's new" and the notification after an update show. The newest version comes first.

## 1.6.5 (in progress)
Summary: Excel files kept whole by SpreadsheetPro, notifications that stay in the list, sound that keeps its place when the computer is busy, and the groundwork of typed chat and voice in games.
- Fixed: **Archive Manager shows file names in every script**, such as Japanese, Chinese, Korean, Russian, Arabic and Hindi, and emoji, in a ZIP file kept on the disk. They were shown as “???”, and such a file could not be shown or extracted by itself. There is nothing to download: the letters were already in Rudolf OS.
- New: **Archive Manager names the installers an archive holds and installs them from there.** An app for Rudolf OS, a Linux package or program, a Windows installer or an Android app is named above the list with Install…, which opens the same installation window as opening the file does; an app you have already is named as its update. Before, you had to extract the archive, find the installer and open it yourself.
- New: **Archive Manager shows an archive's folders as a tree**, sorted by name or size, with a filter for the names, Select all and Select none, and the number and size of the files you ticked. It adds several files and folders at once, makes a new archive from several, and takes ticked files out of a ZIP after asking. The title says how big the archive is, packed and unpacked, and Enter extracts the ticked files.
- New: **Archive Manager shows a file inside an archive without extracting it, and extracts only the files you tick**, also from a large archive kept on the disk: tick a file and choose Preview (or double-click it) to see its text or picture, or tick several and choose Extract selected. Before, a large archive could only be extracted whole, and nothing in it could be looked at first.
- Fixed: **Archive Manager and File Explorer say when a ZIP file is protected by a password**, and Archive Manager still shows what is inside it. Before, they said only that the archive could not be read, or the list stopped part-way. Opening such a file with its password is still to come.
- Fixed: **The desktop shows in safe graphics mode again**, and on a computer without a graphics driver, in Chromium mode and with the Lite engine. The screen could stay black while the desktop ran behind it, also after the graphics server had stopped. **A start whose graphics card stops answering no longer stays on the text screen**: the software display comes up instead, and a system extension on its first try is left out at the next start. A card that is only slow has a minute to answer.
- Changed: **The C: drive is gone on an installed Rudolf OS.** What it held is in your home: your Lua programs, Emu's game archives and Quake's data are in Home's Programs folder, and nothing was copied or lost. Paths read Home/Documents now, and a program or shortcut that names an old C:\ path still opens the same file.
- Changed: **File Explorer's left side holds places only, and opens folders in place.** Click the › beside a place for the folders in it, or a heading to fold its places away, and drag a folder to Favourites to keep it there. The Trash is under This computer now, and importing a folder and adding a cloud are in the ⋯ menu.
- New: **File Explorer can show hidden files where they are**, dimmed among your own: press Ctrl+H, or right-click an empty place and choose Show hidden files. You can open, copy, rename and move them or put them in the Trash, after a question that names the program they belong to when it is known. Links are listed too, with the place each one leads to. Passwords and keys stay locked.
- New: **File Explorer shows everything on the disk.** Wine's C: drive, where Windows programs live, is under This computer, and what you delete there goes to the Trash. An administrator can look through the whole disk; passwords, keys and other accounts' files stay locked.
- Fixed: **A folder you rename, move or put in the Trash in File Explorer keeps its hidden files**, such as a project's .git and .env, and its links. Before, a folder you had opened could leave them behind.
- Fixed: **Settings and Personalize no longer scroll past the end of a page into empty space.** The page stops where its scroll bar does, and the list of pages on the left scrolls by itself. **Choose a picture for your account** in Personalize, one of nineteen or your own: it is on the lock screen and in the Start menu. **The Command Prompt opens a setting by its name**: type SETTINGS NIGHT LIGHT, or SETTINGS alone. It also answers WIFI LIST, FIREWALL STATUS, ACCOUNT LIST and UPDATE CHECK.
- New: **Properties of a Windows shortcut says where it leads**, with a button that opens that folder. Properties of an installed app, such as Steam, no longer closes at once on the Native desktop.
- Fixed: **On the Native desktop, the buttons in Settings no longer cover each other** after the text size or the display's scaling changes, as “Open File Explorer” was in Storage.
- Fixed: **Oracle's right-click menu closes when you click anywhere else**: in the website, on the desktop, the taskbar or another window. It opens at the pointer at every Display scaling, and Copy address copies. **“Try real tabs again” in Settings › Oracle shows only when real tabs have failed to start.** Chromium mode showed it all the time.
- Fixed: **On the Native desktop, the taskbar's, the clock's and the widgets' menus no longer have a blue outline** that Chromium mode does not draw. In the dark theme, the keys beside a right-click menu's rows, such as Ctrl+C, can be read again. A window's shadow no longer stays on the desktop when you switch to another workspace. A radial background is centred again, and the points of light around a window that opens or closes are round and in their place.
- New: **Super+Shift+W shows every open workspace at once**, small, beside the taskbar. Press it to keep them open and again to close them, or hold it to look and let go. Click one to go there, or drop a window on it. A suspended workspace's preview is darkened, and one with priority has a border in its button's colour. **A closed workspace no longer has a preview**: its button says that it is closed. With the Lite engine, the shortcuts with the Super key work now. **Any window's button on the taskbar can be dragged**: along the taskbar, also one at the left or right side, onto a workspace's button or preview to move the window there, or onto the desktop to open it there at its normal size. **In Chromium mode and with the Lite engine, a window let go at an edge of the screen fills that half, and at a corner that quarter**; an outline shows the place first, and dragged away again it has its old size. A maximized window can be dragged by its title bar too. If you push windows past the edge on purpose, untick “Tile windows at the screen’s edges” in Personalize › Taskbar.
- Fixed: **On the Native desktop, your open windows are kept when the memory runs out.** The computer could end the desktop itself, and every window with it; now it ends a program that uses much memory instead. Task Manager also shows temporary files kept in memory and what Linux keeps free, which were counted as in use without a word.
- Security: **A new password has at least 8 characters**, and a hint says how strong it is as you type it. A password you already have keeps working, whatever its length. **A PIN for the encrypted disk is now set only where the TPM has measured Secure Boot**, because elsewhere it would not be tied to it. On such a computer a PIN you have keeps opening the disk, but it can only be taken out, not changed, until SHA-256 is turned on for the TPM in the firmware's settings; Settings › Security says so.
- Fixed: **SpreadsheetPro no longer spoils Excel files that use functions it does not have.** Such a cell keeps the value the file came with, and Excel's newer functions still work when the file is opened there again.
- New: **Games on your home network can carry typed chat and voice**, once Rifthelm and Flashpoint offer them. A team's words reach that team only, nobody can write or speak under another's name, and nothing written or said is kept.
- New: **On a home network, Rifthelm's pilots can fly over a Flashpoint battle** that a computer with Rudolf OS hosts: up to eight of them, above the sixteen on the ground, with the battle's own code.
- Fixed: **SpreadsheetPro keeps an Excel file's filters, comments, colour rules, allowed values, page setup and hidden sheets when it saves the file**, and asks before saving over a file that holds something it cannot keep, such as a pivot table or pictures.
- Fixed: **SpreadsheetPro shows an Excel file's charts and keeps them when it saves the file**, and a chart made in SpreadsheetPro is there when the file is opened in Excel.
- New: **In a filtered list, SpreadsheetPro's Σ button gives the total of the rows you see**, and the total follows the filter. The functions behind it, SUBTOTAL and AGGREGATE, are there with 15 more, such as LOOKUP, XMATCH, YEARFRAC and NETWORKDAYS.INTL.
- Fixed: **Some SpreadsheetPro formulas gave a wrong number without a word**: SUMPRODUCT with a condition in it, MATCH and VLOOKUP in a sorted list with empty cells below it, and a sum of a whole column after a column was put in before it. So did a sum of a named range after a row was put in above it, and a long column where each row reads the row below it, such as a balance with the newest entry on top: it showed #VALUE!. IRR and RATE could give a rate below -100 %, or none where there is one. ROUNDUP, ROUNDDOWN, CEILING and FLOOR could be one step off for a price that needed no rounding (=FLOOR(1005.56,0.01) gave 1005.55), and ROUND for a large one that ends in 5. COUNTIF, SUMIFS and the others with conditions gave 0 for a condition with a date, a percentage or a comma in its number, such as =COUNTIF(A2:A50,">1/31/2024"). Open the file again and they are right. A formula that adds up cells of another sheet also stays right when a row is put in or taken out there.
- Fixed: **SpreadsheetPro keeps the links in an Excel file's cells** and opens them when you click their text. Insert › Link… (Ctrl+K) makes one to a web address, an email address or a place in the workbook, and the function HYPERLINK is there. **The keys you know from Word, Excel and PowerPoint work in WordPro, SpreadsheetPro and PresentPro**: Ctrl+U underlines in WordPro again, Ctrl+E centres, Ctrl+PageDown goes to the next sheet, Ctrl+] makes text larger, Ctrl+W closes, and more (Help › Keyboard shortcuts). **PresentPro has Find and Replace** (Ctrl+F, Ctrl+H): it looks through every slide, table and note, and one Ctrl+Z takes back a whole Replace all. **Its words, shapes and pictures can be links** (Ctrl+K) to a web address, an email address or another slide, followed in the show by a click and kept in PowerPoint files. **The look of words or objects can be copied to others** there (Ctrl+Shift+C, then Ctrl+Shift+V), and Ctrl+T opens a Font window, which has superscript and subscript too. Until now Ctrl+Shift+C and Ctrl+Shift+V copied and pasted the object itself; use Ctrl+C and Ctrl+V for that. **SpreadsheetPro has tables** (Ctrl+T): a list with a heading row, stripes and sort and filter buttons that grows with what you type under it and can have a row of totals. Tables in Excel files stay tables. Super+M minimizes every window. **Runik is Rudolf OS's own font**: letters of straight strokes, as if cut with a chisel, made from handwriting. It is in the lists of fonts of the three apps, and Personalize › Text and icons can write the whole desktop in it.
- New: **A SpreadsheetPro formula can fill several cells.** =UNIQUE(A2:A50) lists each name once, SORT and FILTER make a sorted or chosen copy of a list that follows the list, and =A2:A50*2 works on every number. Excel files that do this open with their results worked out. **LET and LAMBDA** give the parts of a formula names, and make functions of your own: put =LAMBDA(x,x*1.2) under a name in Tools › Names, and cells use it by that name. MAP, REDUCE, SCAN, BYROW, BYCOL and MAKEARRAY are there too. **Lists can be taken apart and put together:** TEXTSPLIT cuts a text at each comma or space, VSTACK puts lists below each other, and TAKE gives the first rows of one. **Trends and statistics are there:** =TREND(B2:B13,A2:A13,A14:A16) carries a year's figures on for three more months, FREQUENCY counts how many numbers lie in each range, and the functions a statistics class uses are there, such as LINEST, NORM.DIST and T.TEST. MODE now gives the same answer as Excel when two values are equally common. **Loans, savings and what things are worth over the years are there too:** IPMT and PPMT split a loan's payment into interest and what is paid off, XIRR gives the yearly return of payments on any dates, and DB, DDB, SYD and VDB work out depreciation. **Units, number systems and matrices are there as well:** =CONVERT(5,"mi","km") turns one unit into another, COMBIN counts choices, ROMAN and DEC2BIN write a number another way, and MMULT and MINVERSE work with matrices. **A list with headings can be asked like a database:** =DSUM(A5:E50,"Profit",A1:B2) adds up the rows that meet the conditions you wrote in A1:B2, and DCOUNT, DAVERAGE, DGET and others work the same way. CELL tells a file's or a sheet's name, and SHEETS how many sheets there are. **A function is found from plain words:** type “monthly loan payment” or “days between two dates” in Insert › Function…, or ask Notey. Every function is in a group and says what it does, and Blitzen answers a question about a spreadsheet with SpreadsheetPro’s own functions.
- Fixed: **Sound keeps its place when the computer is busy**, so it breaks up less while other programs use the whole processor.
- Fixed: **On the Native desktop, an app's window no longer puts back older settings or drops a text message** that another window saved, and the apps to reopen at sign-in are the whole desktop's again. **Security settings you change now reach an Oracle that is already open**; before, only one opened afterwards. **A notification stays in the bell's list** when another app sends one. **Messages sends a text message once, and says “Not sent” only when that is known.** When no answer came it says “This may have been sent”, with Send again and Leave it, and the box to write in is inside its window again.
- Security: **A program can no longer pass itself off as your keyboard, mouse, power button or laptop lid**, and the picture of your screen in the safe graphics mode is kept to the system. Steam's controllers and a headset's buttons work as before. **A new USB network adapter, dock or phone's shared connection is used only once an administrator allows it** (asked once; those plugged in when you update are kept), and a wired connection without internet reaches its own devices only once it is allowed too, in File Explorer's sidebar under Network adapters.
- Fixed: **In a very large home folder, File Explorer no longer shows Downloads or another of your folders as empty**, and a folder with more than 200,000 items says how many of them are shown. Renaming such a folder no longer leaves files behind.
- New: **On the Native desktop, Task Manager can show how quickly the desktop answers** a key, a click, a drag and the Start menu: right-click its Performance tab.
- Fixed: **On the Native desktop, a window follows the mouse smoothly while you drag it or change its size, also with many windows open**, and it no longer leaves traces of its shadow behind until you let go. **In Chromium mode and with the Lite engine, windows, icons and widgets stay under the mouse while you drag them** when the display's scaling is not 100%.
- New: **The setup connects the computer to Wi-Fi and asks for your time zone** once you have signed in for the first time, so that updates and the clock are right from the start. **It also checks the sound**: it plays two tones, and when you do not hear them it helps you to another sound card or restarts the sound. You can skip all three.
- Fixed: **On the Native desktop, typing, clicking and dragging no longer stall when the system is slow to answer**, for example while the network or the sound is being looked at, **nor for a moment every few seconds while a program saves its work, nor for half a second when an app opens** on a computer without a usable graphics card. The volume, network and quick settings pop-ups open at once even when the computer is busy, and the volume slider keeps up with the mouse.
- New: **The setup offers to protect your account** once you have signed in for the first time, with an authenticator app, a security key or a fingerprint. You can skip it. **It also asks about privacy on websites**, where ads and trackers are blocked unless you choose otherwise, and on a computer with 4 GB of memory or less it suggests the Native desktop, which needs the least.
- New: **The setup offers to make a second account for everyday use**, one that cannot change the system without an administrator's password. You can skip it. **It also shows how the computer gets its updates**: automatically and from the stable releases, unless you choose otherwise there. Beta versions are a choice that asks for your password. **Its last step brings your files from Windows** when Windows is on the same computer: you choose the folders, and nothing in Windows is changed.
- Fixed: **In a very large home folder, a file that another program deletes now disappears from File Explorer too**, and File Explorer no longer reads the whole home folder every 15 seconds, which made the desktop stall for a moment.
- Security: **The program that passes your keyboard and mouse to the desktop, and places app windows, no longer runs with full control of the computer.** A fault in how it handles an app's window no longer opens the whole computer, and it can no longer start other programs or use the network. **The graphics server, which draws every window, no longer has that control either**, except with NVIDIA's own driver. Nothing looks or works differently.
- New: **A game from the Library can ask to use your microphone, for voice with other players**, once Rifthelm and Flashpoint offer it. Rudolf OS asks you first, opens the microphone itself, gives the game the sound only while you talk, and closes it when you lock the computer, minimize the game or stop talking for a minute. You can take it back in Settings › Privacy.
- Fixed: **A Library game in full screen is no longer told to pause as if its window were hidden**, on the Native desktop and with the Lite engine. **Steam gets the parts of NVIDIA's own driver that its games need**, also after a driver update. **One button in Settings › Display gets NVIDIA's own graphics driver and uses it**, on the Native desktop too, which had no such choice; with Steam installed, Rudolf OS says once that it can be had. **Some desktop computers with a GeForce card start 30 seconds sooner** (ASUS ROG Strix G15DK): the open driver no longer asks their firmware a question it never answers. **Linux packages (.deb) install from your own folders, and Wine's installation is finished when it was cut off**, with the newest Wine from the App Store; a package is known by what it holds, whatever its name ends in. **Services of Linux packages, such as a database or a web server, run inside Debian with the usual commands**: sudo systemctl start, stop and status; one you enable starts with Debian, for your account only. Task Manager's System tab lists them, with Stop and Restart. **Linux programs can read which Bluetooth devices are paired, whether the network is up and which drives there are**, and nothing more; changing any of it stays with Settings and File Explorer. **Uninstall… is in the Start menu's right-click menu for Windows programs and Linux packages too**, and a Windows program opened in Wine's C: drive runs there. **Linux and Windows programs are no longer coloured stripes on a newer GeForce card with the open driver.** NVIDIA's own driver loads where a part of it was missing. A downloaded file with a long name keeps its ending, and the window of a Windows installer says so when the installer ended at once. A start that tries it and shows no desktop goes back to the open driver by itself after about three minutes. **A Windows installer can put its shortcut on the desktop without an error**: Windows programs have a Desktop of their own, in Wine's C: drive (users, rudolf, Desktop) in File Explorer, and yours stays closed to them. **In Chromium mode, a controller rumbles when a PlayStation game in Emu asks for it**, once “Emu” is updated in the App Store; the switch is in Emu's Controls. **A maximized window reaches every edge of the screen**, with no strip of wallpaper beside it and no rounded corners to see it through.
- Fixed: **File Explorer's Modified date is when a file was last changed**, as other programs show it, and folders have one too. It used to be when Rudolf OS first saw the file, so sorting by date and searching by date gave the wrong files. A small file no longer looks like a large one kept on the disk.
- Fixed: **A folder with thousands of files opens at once in File Explorer**, scrolls smoothly to its end, and the arrow keys no longer stall in it. **What an app saves now goes where you expect it**: File Explorer asks, starting in Music for a song, Pictures for a picture and so on. Settings › Storage and backup can have it saved there at once instead. On the Native desktop, App Store apps open files with File Explorer too. **A photo or file you choose reaches an app that may not look in your folders**, such as Discord, which said “file cannot be empty”; it gets that one file, and what it saves is put where you chose.
- Changed: **File Explorer says how much room is left on the disk you are looking at**, a USB stick's own while you look at the stick. Before, it counted what the desktop's browser had stored.
- New: **The columns in File Explorer can be made wider or narrower**: drag the edge of a heading, or double-click it to fit the longest name. Your folders are named as they are on the disk, Documents and not DOCUMENTS.
- Fixed: **File Explorer can be used by keyboard alone.** Opening a folder no longer leaves the keys dead until you click. Home, End, Page Up and Page Down move in the list, Shift selects everything you pass, typing the first letters of a name jumps to it, and Help lists the rest.
- New: **File Explorer's address is a row of buttons**, one for each folder you are in: click one to go there, or the › after it to choose another folder beside it. Click the empty end of the address, or press Ctrl+L, to type one as before.
- Changed: **File Explorer's toolbar stays on one line and shows what you can do.** A button that cannot act just now is grey, and says why when you press it. In a narrower window the words give way to the icons, and what has no room is under ⋯. Upload and Download are now Copy in from… and Copy out to…, in the same menu and the right-click menu, and Copy out to… asks which folder.
- New: **File Explorer can show a folder in groups, and its icons larger or smaller.** Choose type, date or size under Group by in the sort list, or right-click an empty place, and click a group's heading to fold it away; each folder keeps its own. The slider at the bottom right sizes the icons and thumbnails, as do Ctrl with the mouse wheel and Ctrl with + and -.
- Fixed: **Exporting files to a folder from File Explorer no longer replaces a file of the same name there without a word**, and the files keep their names as they are. **Nor does Upload onto a USB stick or another drive**, or a large file dropped on a folder that was not opened yet: the old file was lost for good.
- New: **File Explorer asks when a name is there already**: replace the file, skip it or keep both, with the two shown side by side, and two folders can be merged. The file that was replaced goes to the Trash, and Undo brings it back. It asks the same way on a USB stick, another drive, a network folder, a phone, a cloud, and for Upload; where there is no Trash it says first that the old file would be gone for good. **A long copy or move can also be paused**: press Pause in its window, and Go on when you like. **Open in Terminal** in a folder’s right-click menu starts the Linux terminal there, or the Command Prompt when Linux is not set up. **New…** in the same menu makes an empty document, spreadsheet, presentation, picture or script, or a copy of a file you keep in your Templates folder.
- Fixed: **Copying and moving in File Explorer no longer loses files.** A folder with more than 64 folders in it is copied whole from a drive. What you move from a drive into your home stays on the drive until it is saved, even when the disk is full. A folder called Documents is kept beside your own Documents instead of being mixed into it, and a text in an older encoding arrives unchanged.
- New: **Rudolf OS started from a USB stick asks how you want to install it**: on the computer's disk, with the whole disk encrypted if you like, or beside Windows when Windows is there (that takes a restart in between). You can also keep your files on the stick, or decide later.
- Fixed: **Installing Rudolf OS beside Windows works.** It downloaded everything and then refused with no reason given; nothing on the disk was changed. If it ever refuses now, it says why. **The clock is right in both**: Windows no longer shows the wrong time after Rudolf OS has run. **Restart into Windows is at the sign-in screen too**, on every desktop, and still asks for an administrator's password.
- Fixed: **A .tar, .tar.gz, .tgz or .gz archive opens in Archive Manager**, which lists what is inside and extracts it. Before, it opened in Notepad as unreadable text. An archive Rudolf OS cannot read yet, such as .tar.xz, says so in Archive Manager and offers the Linux app that opens it, when you have one.
- Security: **On the Native desktop, an app that opens a window while the screen is locked no longer gets what you type there**, so your password goes to the lock screen alone, and no app's window lies over it. The computer also no longer goes to sleep with your desktop still on the screen. The password can be typed right away when the screen locked by itself with a pop-up or a menu open, and it no longer goes into a file's or folder's name that was being typed on the desktop as the screen locked.
- Fixed: **On a computer with a hard disk that turns, programs start and folders mostly open much sooner while something else is copying or saving a large file.** The copy itself takes a little longer. Nothing changes on an SSD.
- Fixed: **On the Native desktop, icons no longer disappear from the desktop and come back.** Each time Oracle opened, the shortcuts you had added and those of Linux and Windows programs could go until another window put them back.

### 1.6.5 in detail
- **Debian has a system D-Bus, to read** (1.6.5 Part 10, item 2, first part; task DX). Debian had none, so a Linux program that asks BlueZ, NetworkManager, UDisks2 or login1 got "Failed to connect to socket". `iso/sys/rudolf-sysbus.c` (86 KB) is no filter before
  Rudolf OS's own system bus, which Debian still never reaches: it is a small bus of its own that answers by itself and passes nothing on. It tells of the Bluetooth adapter and the paired devices, whether there is a network and by which adapter, the drives with their
  partitions, and the one session, and says so when one of them changes. Not told: devices nearby that are not paired, a Wi-Fi network's name or those nearby, serial numbers, what is on a drive. Every change (pairing, connecting, mounting, restarting) is refused in
  one plain line, to Debian's root too; no program can take a name on it or reach another program through it. The process that speaks with the programs is a user of its own (`debbus`, 964) with no capability, file, new socket or program; the one that gathers the facts
  (root by number, for BlueZ's bus lets in only root; no capability, `/sys` to read) is sent nothing a program wrote. GLib tells a program the same of the network as before (`GNetworkMonitor`: a default route is "online"). At rest neither wakes. Only for a
  signed-in account's Debian, and it ends with it: none for a guest, for what Blitzen runs, or for a Windows program started from the desktop, which had none before. Debian's root can still start a `dbus-daemon` of its own in its place. New: `debsysbus165_t.sh`
  (41 checks: 300,000 broken messages and lists under AddressSanitizer, the walls, a stand-in BlueZ that writes down every call it gets, nmcli, udisksctl and bluetoothctl), `addsysbus.sh`, `debsysbus165-check.yml`.
- **Every program of `iso/sys` is asked for in the release's list before a pull request, not half an hour into a build** (a beta stopped on `rudolf-mail`, 2027-01-02; `deadcheck.py`, which is also the first thing a build runs). The same is asked of the files those programs include: two headers and the mail helper's four files were missing from the list of what rebuilds the system layer, so that a change to one of them alone would have reached no computer.
- **Dasher, Rudolf OS's own email app, step 2: its mail accounts, kept and asked** (1.6.5 Part 12, items 1 and 8, task DA; `rudolfd-mail.inc`, `rudolfd-mail-keep.inc`). Off (`MAIL_OFFER`): nothing of it runs, rudolfd refuses every request of it, and nobody
  sees anything. When it is on, a mail account is tried at its two servers and then kept in the account's keyring, its password, servers and accepted certificates sealed together, so that no program of the account can read the password or have it sent elsewhere.
  Folders, lists and searches are read and messages marked, moved or deleted through `rudolf-mail`, one for each mail account, as a user of its own (`rmail`, 963, in the image now: `addmail.sh`), which ends with the sign-in. A password the server refuses is not
  tried again until there is a new one. Nothing can be sent and no message's text is given out yet. `mailkeep165_t.sh`, in the workflow "Dasher's mail helper".
- **A revoked rclone that could not be taken away is tried again at each refresh** (the review of #1754; `rpk.c`, `revoke_installed`). It was tried once: on a disk that took no change at that moment the program stayed, marked as revoked. Nothing starts rclone yet. `rclone165_t.sh` R1b.
- **A chosen file reaches a Flatpak app whose closed space does not show it** (the owner's Asus, 2027-01-01: a photo chosen in Discord: "file cannot be empty"; `rudolf-portal.c`, `hand_over`). The file chooser's answer is a path, `/home/rudolf/Pictures/...`:
  a Flatpak app without leave to read the home folder has nothing there, and with an account signed in no Flatpak app has, since its home is the account's own. Elsewhere Flatpak's document portal lends the one file; Rudolf OS has none. Now the portal looks in the
  app's own space (Flatpak's note of the instance): it gets the account's path when it sees that, else a copy in its own folder (`~/.var/app/APP/cache/rudolf-files`), which goes a minute after the app does. A save is given a place there, and what the app writes
  is brought to where the person chose, each time; an opened file the app writes too, never over an original that changed meanwhile. Nothing in the app's folder is followed through a link. `handover165_t.sh` 16/16 (5 on main). Not yet: a file opened
  *with* such an app from File Explorer, and one dragged onto it.
- **Task Manager's memory: two rows more** (the owner's Asus, 2027-01-01: 8 GB in use with nothing running). "Temporary files in memory" (shared memory and files in a folder kept in memory, as Debian's `/tmp`: 2.8 GB there), which was counted in the cache as if
  it could be given back; and "Kept free by Linux", what is free but not to be had. On every desktop (`tm26.js`, `taskmgr.c`); `membreak59_t.js`.
- **A maximized window's corners are square** (the owner, 2027-01-02): `.win.max` in the page; the frame, its shadow and the compositor's corners in `rudolf-native.c` and `native-comp.inc`. On a second monitor the page still left the old strip of 6 px (`mon61.js`): it fills that one too.
- **A window's menu from the taskbar stays on the screen on the Native desktop**: with its Print row it went 6 px past the bottom; the page's does not (`cm_open`).
- **The X server's last way out ends Debian's programs too** (the review of #1743): before the X server may start as root after a desktop was there, every program that could be why is ended; Debian's run as users from 200000 on and were left. `xuser165_t.sh` 43/43.
- **The X server is no longer root** (plan-1.6.5 Part 8, item 3; task WM). Xorg, and Xvfb on the software display, read what every program of the desktop sends them, and ran with every right there is. They are the user `rxorg` (962)
  now, with one right left, `CAP_IPC_OWNER`: programs' pictures in shared memory are their own user's alone. `rudolf-display --xuser` (`rudolf-display-xuser.inc`) gives the X server the graphics card, the
  text console and a folder of its own, and becomes it in the same process. Taken over, it reaches no file of root's or of an account's, and no program but its own. NVIDIA's own driver keeps its Xorg as root until it was tried on
  a card. If it does not start as that user before the first desktop, it is root as before for that start, and the health log says so; after that never while a program of an account could be why. `rudolf.xroot=1` at the start-up: as before.
  Its log is copied to `/run/rudolf/Xorg.log`, and is in the logs kept of the last starts again. `xuser165_t.sh` (42), `xuser165_t.py` on each engine.
- **The disk's PIN is sealed only to a TPM that holds a SHA-256 measurement of Secure Boot** (1.6.5 Part 1; docs/measured-boot-1.6.5.md, section 2, point 5; task MB; `rudolf-unlock.c`). Some TPMs keep their registers in SHA-1 only, and some firmware leaves PCR 7 at zero; a
  seal made there says nothing about Secure Boot. `tpm-seal` reads PCR 7 first (TPM2_PCR_Read) and refuses with the reason when it is missing, zero or not readable; nothing set before is touched. A PIN that 1.6.4 set there opens the disk as before: `tpm-status` says
  `unbound`, and Settings › Security › Drive encryption (the page and Native) says what it lacks and offers Stop using the PIN. The start-up's prompt is unchanged. `tpmpin164_t.sh` 28 (8 new: both kinds of TPM, SHA-256 turned off and on again after, 1.6.4's seal, broken
  answers under AddressSanitizer), `tpmpin164pg_t.js` and `fdereq164_t.sh` one state more.
- **A text message is sent once, and never called "Not sent" when that is not known** (1.6.5 Part 16, item 14; task LF; `desktop/messages60.js`, `rudolfd-mobile.inc`, the `modem` script). `mmcli` gave up after 30 seconds and the message was then called "Not sent", though the modem
  may have sent it: sending it again sent it twice. Now each message has a key, made when Send is pressed and saved with it before rudolfd is asked (`mobile/sms/send?key=`): rudolfd sends a key once, however often it is asked, and says what became of it: sent, not sent, or not
  known. The modem is asked for up to 3 minutes in the background, also when Messages is closed, and a late answer still counts. "Not sent" is said only when the modem said no or was never asked; otherwise "This may have been sent", with Send again (which asks once more first)
  and Leave it. A message left at "Sending…" by a restart is looked up when Messages opens. rudolfd keeps the last 200 keys of each account, in memory of this start, with no number and no text; another account's key is answered as not known. Two messages sent at the same
  moment no longer share one file, which could mix them up. A message that cannot be saved first is not sent, and the box says so. Also mended in Messages: the list and the conversation lay one below the other, and the box to write in fell outside the window; the chosen
  conversation could not be read in the dark theme; a delivery report could go to an older message after a restart; a message's own words, such as "Sent", were put into the desktop's language. New: `smsonce165_t.sh` (19), the same 17 steps in Chromium, Lite and Native
  (`smsonce165_t.js` 20, `smsonce165_ci.py` 21, native 21), "Text messages check". A real modem is the owner's check.
- **rclone's way in, for Google Drive, OneDrive and Dropbox in File Explorer** (plan-1.6.5 Part 14, item 3; task GD; `iso/sys/rpk-rclone.inc`, `iso/sys/rudolf-rclone.h`, `rpk.c`, `rpk-tool.py`). **Nothing offers it yet.** `rpk` has a kind `rclone` for the
  Library's package `rudolf-rclone` alone, signed by the Library and installed or removed by an administrator only. The program is checked against its SHA-256 once it is on the disk, kept where only root can write and no account can run it, and checked again each time
  it is opened. An update replaces it whole or not at all; a damaged one is got again; a revoked one is taken away. An update, a full disk and a power cut leave a working one. `pkg/install` and `pkg/remove` take names that begin with a letter or a digit only, as rpk does.
  A package's image is mounted without programs or devices while it is looked at. New: `rclone165_t.sh` (72), workflow "rclone's package".
- **`WIFI LIST`, `FIREWALL STATUS`, `ACCOUNT LIST` and `UPDATE CHECK` in the Command Prompt** (1.6.5 Part 7, item 2, what only reads; task SC; `desktop/cmdset165.js`): the networks in range with signal, protection, band and which one is in use or known; whether the firewall is on
  and what it has blocked; the accounts and which are administrators; whether a newer Rudolf OS is out. Each sends the requests Settings' own page sends and no other, and changes nothing; the list of networks and the update's line come from Settings' own functions (`wfNets`,
  `sysuLine`, taken out of the pages, which look as before). Whoever Settings is turned off for (parental controls) is refused, and a guest sees no account. A network's name cannot forge a line. A failed check never says "up to date". Anything else typed after these words
  names the page of Settings. They work in a pipe and into a file in small letters (`wifi list | grep Home`), and in a `.BAT`, whose next line waits for the answer; a script without them runs as before. In nine languages. New: `cmdread165_t.js` (38 checks), and three more on the native desktop.
- **Dasher, Rudolf OS's own email app: its design and the program that talks to a mail server** (1.6.5 Part 12, items 1 and 8, task DA, step 1; `iso/sys/rudolf-mail.c`). In no release yet: nothing builds it into Rudolf OS, and nobody sees
  anything of it. `rudolf-mail` speaks IMAP and SMTP for one mail account, as a user of its own, confined before its first word: no file, no other port, no program. TLS always; a certificate that fails is never taken by itself; what a server sends is bounded and made
  harmless; a message is "sent", "not sent" or "not known", never guessed. `rudolf-netprog.h`, which `rudolf-oauth` and `rudolf-davfs` share, can confine to two ports now; theirs is unchanged. New: `mail165_t.sh` (88, 7 with a real Dovecot, 27 with a protection taken
  out), `mailfuzz165_t.sh`, the stand-in `fixtures/mailserver.py`, and the workflow "Dasher's mail helper". The design is at the end of the plan's Part 12.
- **Coloured (subpixel) text on the Native desktop, measured** (1.6.5 Part 13, item 1; task LC; nothing is changed in what is built). Where fontconfig asks for it the text inside Native's windows follows it already, as Chromium's does; only what the shell draws itself stays grey
  (title bars, the icons' names, the taskbar, the lock screen). It can be made to follow, at no cost that can be told; whether is the owner's decision (docs/plan-1.6.5.md Part 13). Rudolf OS asks for grey, so every desktop is as before. New: `subpix165_t.sh`, and `same_t.sh` takes
  `SAME_HEAD` (Chromium in a window of its own, as the session draws it) and `SAME_COMPOS`. `firstpic165_t.sh` takes its pictures once they stand still, so a slow machine no longer fails it.
- **Task Manager lists Debian's services, with Stop and Restart** (1.6.5 Part 10, item 1, second part; task DX). The System tab has "Services in Debian" below Rudolf OS's own, on Chromium, Lite and Native: each service that ran since Debian started and each
  that starts with it, its state, Stop and Restart, or Start. Debian is never started for it, and with no service nothing is shown. One of Debian's root's is stopped only with an administrator's permission that rudolfd checks itself (`debian/service`, on
  `rudolfd-fresh.inc`'s list), as the Terminal wants `sudo`; one of the person's own asks nobody. Another account sees and stops none of them. Whoever is root in Debian can answer in the place of Rudolf OS's program there, so its answer is read with a limit to
  its length and its time, and only lines of one shape with names that are allowed get further (`rudolf-svchook.h`, `rudolfd-debsvc.inc`, `desktop/debsvc165.js`, `iso/sys/apps/taskmgr-debsvc.inc`; its words in every language). The task's own faults mended
  with it: **a timer could fire several times in the second it was due** (it looked at a clock that is some milliseconds late), Task Manager's System tab could be there twice when it was opened at once, and a native table kept empty space below it. `winapi.py` reads
  the native apps' `.inc` files too. New: `debsvclist165_t.sh` (12, with 200,000 broken lists under AddressSanitizer), nine checks in `debsvc165_t.sh` on real Debian 13, `debsvc165_t.js` (13), and seven in `taskmgr_t.js`.
- **Packages' services run inside Debian, and `systemctl` works there** (1.6.5 Part 10, item 1; task DX). Debian in Rudolf OS has no systemd, so a package's service could be installed and never started: `systemctl` was not there, or said that systemd had not
  started the system. `iso/sys/rudolf-svc.c` (one static program, 1.1 MB, 0.4 MB packed) is given to Debian by rudolf-debian (`rudolf-svchook.h`) as `/usr/local/bin/systemctl`, before Debian's own. It reads the packages' `.service` and `.timer` files with their drop-ins
  (`rudolf-svcunit.h`) and runs the kinds simple, exec, oneshot, forking and notify: `User=`, the environment, the folders, `Restart=`, `KillMode=`, `ProtectSystem=` and the other walls that can be made there, a log of each service (at most 2 MB). One process keeps each running service;
  there is none in the middle, and with no service running nothing of it runs. Refused in one line, and in the log: a right over the whole computer (`CAP_NET_ADMIN` and the like), a device Debian does not have, socket units, systemd's own parts, `Type=dbus`, `DynamicUser=`.
  **Nothing starts that did not before:** what packages enable for themselves is not started. What the person enables is kept for the account (its number outside Debian) and starts when Debian starts for it, never for another account, a guest or nobody. Before Debian stops, its services
  are told and have five seconds. System services need `sudo`; `--user` ones are the person's. New: `debsvc165_t.sh` (27 checks on real Debian 13, and 4 with redis-server, nginx and cron from apt), `debsvcunit165_t.sh` (200 calendar times as systemd works them out; 300,000 broken unit files under AddressSanitizer), `debsvc165-check.yml`.
- **A program that Blitzen runs is kept apart from your other open programs too** (`run_only` and `run_alone` in `rudolf-debian.c`; 1.6.5 Part 30, task BD). A Python or C++ program started with Run has had no network and only a folder of its own since 1.6.1. Now it also has a list of
  processes, terminals and shared memory of its own, so a Linux program that is open beside it is no way to your files, and nothing of the services' sockets is there, nor the encrypted Downloads' own place. What a program left running ends with it. Python and C++ programs run as before.
  `blzrun161_t.sh` 9 to 13 (17 of 17; 12 of 17 without this).
- **Rumble in Emu** (1.6.5 Part 16, item 5; `desktop/rumble165.js`). A game that asks for it makes the controller of the player it asks for rumble, both motors, each at the strength the game wants. It is asked of the controller 0.4 s at a time, so it
  ends by itself whatever happens, and it stops at once when the game is paused or closed, its window is out of sight, the screen locks or the controller goes. Emu's Controls has Rumble for the PlayStation, the one console here whose games ask
  for it: on unless turned off, each account's own, with "Try rumble" beside each controller that can. **Chromium mode can; Lite and the Native desktop cannot**, as WebKitGTK gives a page no way to a controller's motors: there, and with a
  controller that has none, games play as before and Controls says so. The core's side is `lr_rumble` in `iso/sys/emu/lr_api.c`; the PlayStation core built with it is rudolf-emu 1.2.2 in the Library, and an older one plays on without rumble.
  Found with it: in Emu's Controls a long explanation was drawn over the row below it. New: `emurumble165_t.js` (32, with a made-up core), and a made-up controller with motors in `pads164_engines.py` and Native's `pads164_t.js`.
- **A Windows installer's shortcut on the desktop is no longer refused** (0x80070005; Starport GE's setup on the owner's Asus; 1.6.5 Part 29, item 6, task LF). Wine makes a Windows program's Desktop a link to the account's own, which
  the walls around Windows programs keep closed, so the shortcut failed and the setup said so. Just before Wine starts, and inside the walls already, `rudolf-debian` makes it a folder of Wine's own, `users/rudolf/Desktop` in Wine's C: drive (`wc_desktop`, `rudolf-winecage.h`);
  in a Wine folder made for the first time it is there before Wine is. The account's Desktop stays closed: a launcher written there would start outside the walls. Only the link goes, so what a Windows program saved on your Desktop earlier is still there, and what it saves
  on its own is in File Explorer under Wine's C: drive. A Desktop somebody led to a folder given to write stays as it is. With the real Wine: `winecage164_wine_t.sh` 5 to 7 (0x80070005 without this); `winecage164_t.sh` 23 to 26.
- **The native File Explorer makes folders and files and gives them other names** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF, the first part of step 2; nothing opens it yet: the native desktop's File Explorer is still the page's). New folder
  (Ctrl+Shift+N), New file, a name typed in its row (F2), Undo of a name, and the right-click menu of what is chosen, by the page's rules and in its words; only in the account's own home. Nothing is written over: a name that is taken is refused or the next free one is used, and a
  full disk, no answer or the window closed leaves the old one or the new one. Its list gains home/mkdir, home/write and home/rename, which the owner allowed on 2026-12-24. **rudolfd:** a new file and a new name are refused by the kernel itself when another program took that name in
  the same moment (`home/write` with base=new, `home/rename` without replace); before, that program's file could be written over. A greyed row's picture is greyed in every native program's menus. New: `files164_t.sh make` (30 checks, each step in the page too) and `makelook`.
- **Settings on the native desktop fits its writing with a wide or monospaced interface font, and High contrast's menus have the 2 px white border and 3 px yellow focus ring** (1.6.5 Part 16, item 8). With DejaVu Sans Mono 13 or 14 px, Settings' sidebar, page links, headings, rows, buttons and fields now wrap or fit as they do in Chromium mode (and at 20 px on About and Mouse and touchpad), and Storage's drive rows wrap at 14 px instead of staying on one clipped line. Its entries and drop-down lists use Chromium's 13.3333 px type and padding, and its status messages and Storage rows the body font. Settings' stripped program is 1,011,344 bytes, under its 1,153,433-byte budget. Measured against Chromium's pictures (pxdiff, at most 2 %): monospaced 14 px Settings › Update and recovery went from 3.559 % (main) to 0.186 % and Network from 5.017 % to 0.155 %; monospaced 13 px Update and recovery from 2.691 % to 0.108 % and User Settings from 2.34 % to 0.251 %; wide 20 px About from 2.322 % to 1.521 % and Mouse and touchpad from 4.258 % to 0.353 %. High contrast on the native desktop (`iso/sys/rudolf-native.c`): context menus draw `styles25.css`'s `html.hc` 2 px white border and 3 px yellow ring at 2 px offset (6 px inset for its content); same_t's new cases, with the screen's gamma contrast applied to the Xvfb screenshot as the display shows it: tbm-bar-hc 12.14 % on main to 0.02 %, tbm-clock-hc 14.50 % to 0.07 %, desk-menu-hc 9.69 % to 0.06 %, desk-menu-hc-dark 13.58 % to 0.16 %; the normal menus stay at 0.05–0.09 %. The default light and dark Network pages keep Chromium's 23 px entries: light 0.138–0.466 %, dark 0.273–0.822 %. New: `settings_t.js` runs mono13, mono14 and wide when named or `SET_FONTS=1` (its new CI step runs those pages), and `same_t.js`'s four High contrast menu cases. Left: Storage's mid-scroll shots with mono14 (3.7 %, a page-height drift above Drives), Mobile network's mid shot at mono13/mono14 (2.7 %), the horizontal scrollbar Chromium shows on Display's and System health's last shot (3.4 %), and the 20 px wide font's other pages (Update and recovery, Network and others, 2–5 %, mostly baseline drift).
- **Twelve faults of the native File Explorer, found by the review of its search and its tabs** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet, so nobody met them), mended before it is given anything that changes a file.
  Enter in the address, while a new tab was still read, ended the program. Two files found by a search, `a\b` and `b` in a folder `a`, were one to it, so the other one could open. While "Loading…" was shown, the keys chose and opened files of the
  folder before it. A menu opened for one folder acted on another that came meanwhile. A hidden file in a folder `DOCUMENTS` opened as the one in `Documents`. And a tab kept hidden files that had been turned off, or never had them; Forward lost a folder
  after two quick Backs; "Reading…" stayed; a folded section, or a favourite, was kept wrongly; a hidden name in a favourite was asked for. New: `files164_t.sh sure` (12 checks, none of which passes without this).
- **A window dragged in Chromium mode costs less, and goes where the mouse goes** (1.6.5 Part 6, item 5; task LC). While its title bar is held a window is a picture of its own (`.wdrag`, `will-change`), so a step moves it and draws nothing in it again: on the
  screen after 6.5 ms instead of 9.4, with six windows open 11.5 instead of 14.9, and the processor's time for a step 4.8 ms instead of 7.5, and 8.2 instead of 11.3 (drawn without a graphics card; on GitHub's machines the processor gains 13 to 38 % and the screen 0 to 1.6 ms). At rest, and while it is held, not one point differs.
  **Found with it, and mended:** at a Display scaling other than 100 % a window, a desktop icon and a widget ran ahead of the pointer, 50 points for its 40 at 125 %, and so did the corner of a window that is sized (`dragZ`); and in Lite a drag marked the text of every
  window it passed, and the next drag took that text along instead of the window. Measured and left out: a wheel that does not wait for the page. Nothing in the native desktop changes. New: `page165_t.sh` (Chromium 10, Lite 3); the numbers are in docs/latency-1.6.5.md.
- **Menus in Chinese, Japanese and Korean are as tall as the page's with every font** (every native program's; 1.6.5 Part 16, item 3): a row left out the font's own space between lines, so it was a pixel low with some. `files164_t.sh lang` and
  `langlook`, red on GitHub for this and for fonts Rudolf OS has not, are tried with Noto Sans CJK alone for these letters, as Rudolf OS has it.
- **The native File Explorer speaks the account's language** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). All eight languages: the sections, the
  buttons, the lists, the menus, what is said under the pointer and in the status line, with the page's own words, which the program is given when it is built; what the page leaves in English is in English here too, and no file's name is
  ever translated. In Chinese, Japanese and Korean the rows are as tall as the page's and the letters are that language's own. A name that begins in Arabic or Hebrew keeps its picture before it and its ending after it (it was drawn from
  the right, `txt.` first), in the menus of every native program too. New in `files164_t.sh`: `lang` and `langlook`, a job of their own in the Native apps check.
- **The native File Explorer has tabs and Split** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). Ctrl+T or + opens a tab, Ctrl+Tab and Ctrl+Shift+Tab go
  through them, ✕, the middle button or Ctrl+W close one; F3 or Split puts a second folder beside the first. Each has its own folder, Back, choice, view, order and search, as in the page, and a folder that answers late comes into the tab
  it was asked in. The menu of a place at the left has Open in new tab and Add to favourites. No new request. `files164_t.sh tabs` (20 checks, each step taken in the page too), its pictures at most 0.6 % from the page's.
- **`SETTINGS [words]` in the Command Prompt** (1.6.5 Part 7, item 1; task SC; `desktop/cmdset165.js`): Settings, or Personalize, at the setting the words find, scrolled to and lit, by Settings' own search. A whole name, or a whole place ("Clock from the
  internet › Internet time"), opens at once; otherwise what matches is listed with numbers, twenty at most, and the number typed next opens one. Alone it opens Settings. It changes nothing and asks nothing new of rudolfd. In the account's language too, also in letters
  the search's own box does not know. An account's own `SETTINGS.BAT` or `.LUA`, or a package's command of that name, still runs as before, and a script's line never answers the list. HELP has a group "RUDOLF OS". On the native desktop, where Settings is a program,
  the page is asked for with its row's number (`net.12`), to a new window or the open one. New: `cmdset165_t.js` in Chromium (22 checks) and on the native desktop (13).
- **A window that opens no longer holds the Native desktop for half a second** (1.6.5 Part 6, item 3; task LC). On a computer that draws without a graphics card (no usable driver, a virtual machine, the safe graphics mode) an app that opened in a
  window of the page's mostly stopped every key, click and drag of the whole desktop for 500 ms: WebKit's view was drawn while its window was still out of sight, had no picture yet, and waited for one from a page that does not answer while it loads.
  A window that is out of sight or under its cover is not drawn now (`view_unseen` in rudolf-native.c). And the small document that sends an app's window on to the apps' page is no longer taken for the app's page (`__oaGo`, oapage61.py), for which
  the window came too soon, empty and at the wrong size. With a graphics card nothing changes: no such hold was seen there. The Start menu asked for while an app opens comes in 35 ms instead of 421, Notepad's window is whole after 436 ms instead of 873; its points are the same.
  `firstpic165_t.sh`; the numbers are in docs/latency-1.6.5.md. Mended with it: again165_t.sh no longer fails for one moment in which the machine itself was held up.
- **The native File Explorer searches** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). Ctrl+F or a press in the search box: the names in the folder
  that have what is typed in them, in its order and its groups. With Everywhere: this folder and what is in it, then the rest of the home, hidden files while they are shown, and the drives that are open, with the page's lists of
  types and times, Stop, Search again and Show more. What is found is what the page finds, in its order, and opens as there; one on a drive opens the page's File Explorer at that drive. **By name only so far:** the page also looks
  inside the small text files it has read, which this program may not do yet. New part `files_find.c`; one request more on its own list, `fs/search`. `files164_t.sh search` (13 checks), its pictures at most 0.6 % from the page's.
- **An address can be typed in the native File Explorer** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). Ctrl+L, Alt+D, F4 or a press on
  the empty rest of the address turns its buttons into a text box with the whole address chosen; Escape or a press elsewhere turns it back; its right-click menu has Copy the address and Edit the address. It opens what the page's opens: Home/Documents,
  ~, a name in the home in any case, the C:\ paths of before, "..", a folder with hidden ones in it while they are shown, a place on the disk (/usr/share). One that is not there says so and leaves the box open. A share and another account's
  folder are still opened by the page's File Explorer, and it says so. `files164_t.sh address` (12 checks) types 56 addresses into the page and into it and compares where each leads.
Every change, newest first, for those who build and check Rudolf OS.

- **A maximized window fills its part of the screen** (the owner, 2027-01-01, a photo: a strip of wallpaper at the right edge, on almost every computer). On every desktop it was made 4 px smaller than its room, at the right and, with the
  taskbar at the top or a side, at the bottom too. `maxFit` in the page (also when the development link's banner comes or goes) and `max_geom` in `rudolf-native.c` fill it, high contrast's 2 px edge counted. `maxfill165_t.js` 7/7 (1 of 7
  before), `native59_t.sh` 81/81, `csd161_t.sh` 56/56.
- **Properties on an installed app's icon opened a window and closed it again** (the owner's Asus, 2027-01-01: Steam, on the Native desktop). The page that shows it looked for the icon as soon as it had signed in, and rudolfd's list of
  Linux, Windows and Library apps comes seconds later: it said that there is no such icon, and closed. It waits for the list now, once (`oaAppsFor` in `oneapp59.js`); the Start menu's Properties had the same fault. `iconprops165_t.js`
  6/6 with the lists 3 s late (3 of 6 without this).
- **Starport GE crashed in Wine when it connected** (the owner's Asus, 2027-01-01, its error window; devlink 001025-001032). It looks its server up with `gethostbyname` in a thread of its own, which ends, and its main thread reads the answer later
  from memory that went with the thread: what it took for the address was 0xFFFF00FF, a pixel of a picture's transparent colour. The mistake is the game's, and on Windows nobody notices it. Wine patch 0002 keeps the last 64 such answers.
  `iso/wine/tests/hostthread_t.sh`. It reaches a computer with the Library's next `rudolf-wine` (+rudolf3).
- **Dasher's helper, after a review of #1735:** its user is 963 (962 is kept for the X server without root), and a server that says the password back in BASE64, as it was sent, is not shown either. `mail165_t.sh` 89/89, each protection taken out 28/28.
- **A Windows program could not be uninstalled** (the owner's Asus, 2027-01-01, a photo: Starport's Uninstall.exe, "Files of type .EXE … are not allowed"). Opened in Wine's C: drive, a program was copied into Downloads first, which refuses .EXE; had it been allowed, an uninstaller that takes its own folder for the program's would have worked on Downloads. New `desktop/uninst165.js`: .exe, .msi, .bat and .lnk there are run by Wine where they are. Uninstall… on a Windows program in the Start menu runs the uninstaller in its folder (`debian/apps` says `wine` and `wdir`), or opens Wine's own list; on an app of a Debian package it says what goes with it (`debian/uninfo`), then removes it (`debian/undeb`, refused when that is no longer as many as was said, or when Debian cannot be without it). Two new requests. `uninst165_t.js`, 9 checks; `undeb165_t.sh`, 9, with the real dpkg and apt.
- **The native desktop stood still at each saved setting, for as long as rudolfd took to answer** (since the account pictures; found by task PT on #1722). The account's picture is asked for off the drawing thread once it is known, and no answer leaves it as it is. `again165_t.sh` 5: with answers 250 ms late the longest hold is 6 ms.
- **A right-click menu in Japanese, Korean or Chinese could pass the screen's foot** when its font came after it was placed. `termat165_t.js`, 18.
- **Linux and Windows programs as coloured stripes on an RTX 3080 with the open driver** (the owner's Asus, 2027-01-01, two photos: Starport in Wine, Claude in Debian; devlink 001008-001013). The screen is drawn by Mesa's NVK with zink over it; Debian 13's Mesa 25.0 still takes its old OpenGL driver for the same card, and the two lay out a picture's rows differently. `rudolf-debian` (`env_for`, `nvk_wanted`) sets Mesa's own switch, `NOUVEAU_USE_ZINK=1`, for Debian's programs when every nouveau card is of Turing (PCI 0x1e00) or later and Debian has the newer driver for each processor kind it holds; nothing else changes. Confirmed on the card: Claude started with the switch draws whole (the owner, 13:04). Claude then says an error line for every picture it draws, so what a program says, kept in memory, has an end now: past 4 MB its last 64 KB stay (`log_watch`). `debnvk165_t.sh`, 13 checks; `deblog165_t.sh`, 6.
- **NVIDIA's driver never loaded on a computer where the open driver is set aside** ("nvidia_drm: Unknown symbol drm_fbdev_ttm_driver_fbdev_probe"). `gpudriver` asked `modinfo` which of the kernel's modules each of NVIDIA's needs, and Rudolf OS's `modinfo` (busybox's) says nothing of a file given by its path, so `drm_ttm_helper` was not loaded first. Read from the module itself. `gpudriver161_t.sh`, 12b.
- **A newer rudolf-wine never reached Debian** (the owner's Asus: Wine, Claude's .deb and Starport's installer all failed on the first version's files). `rudolf-debian` emptied its handover folder with `rm --one-file-system`, which Rudolf OS's `rm` (busybox's) refuses, so the first copy stayed and kept every later one out. The handover also finishes packages an installation left half done, naming what they need from the same source, and it comes before a .deb is installed. `debs164_t.sh`, 39b, with busybox's rm.
- **A .deb whose name lost its ending** (FreeBuff's installer): a file with no known ending is known for a Debian package by its first bytes, and `debian/debinfo` and `debian/deb` take one of the person's files whatever its name; `dpkg-deb` still refuses what is none. `install56_t.js`, 6b and 6c.
- **Oracle's right-click menu over a website closes at a click elsewhere** (the owner's Asus, 2027-01-01). A website is a page of its own: a press in it, on the desktop or the taskbar never came to Oracle's page, whose menu had no keyboard to lose either. The shell's tabs and Lite's say `press`, rudolf-native tells Oracle of a press on anything of the desktop's (`or_pressed`), and the menu takes the keyboard. It stood off the pointer at a Display scaling other than 100 % and could pass the window's foot; Copy address did nothing. `oracle_native_t.sh`, 4r0 to 4r7.
- **An account's picture** (the owner, 2027-01-01, with a photo of the lock screen; docs/plan-1.6.5.md Part 28; `desktop/faces165.js`, `settings_face.c`). Personalize › Account picture: the plain figure every account had, nineteen pictures drawn for Rudolf OS (`lib/faces`, made by `desktop/faces/make.js`) or the person's own, whose middle is kept as 256 x 256 points. On the lock screen and its preview, at the head of the Start menu and in User Settings, in all three engines; the picture stands exactly where the figure stood, so nothing moves, and an account without one looks as before. Kept in `bd95face:ID`, outside the encrypted home as it is shown while that is locked, which the page says; what stands there is checked before it is shown (a name of ours, or a JPEG, PNG or WebP under 300 KB). A guest has none, and a removed account's is removed. Checks: `faces165_t.js` (12), `nface165_t.js` (the real shell, 8), the native page against the page's.
- **A start with NVIDIA's driver that stays black is written down, and ends by itself** (the owner's Asus, 2027-01-01: each start with the driver stayed black, the next, without it, worked, and nothing was left to say why). `trialwatch`, started by rudolf-init as soon as an extension on trial is in place: each second what the kernel says and how far the start came goes to `/persist/var/log/trial` (root's alone; the one before in `trial.1`) until the desktop answers; with NVIDIA's driver chosen and no desktop after 150 seconds, the computer restarts, and the next start is on the open driver, as after the power button. `trialwatch165_t.sh` (8).
- **What an app saves goes where a person expects it, not into Downloads** (the owner, 2027-01-01; docs/plan-1.6.5.md Part 27; `desktop/appsave165.js`, `lib/pkgsave.js`). Every app hands a finished file over with a link that downloads, so everything went into Downloads. The desktop now answers that link itself, in all three engines alike, before a download starts: its own pages' links, `saveOut`, and an App Store web app's, whose page rudolfd starts with `/lib/pkgsave.js` (the package on the disk is as it was signed; the frame stays sandboxed, and only a package's own frame is heard, three questions at most at a time). **Settings › Storage and backup › Files saved by apps** (`bd95savewhere:ID`; the page's and the native one): ask, in File Explorer's Save window, which starts in the folder that fits and then in the one that app last used for that kind (as it comes); save in the folder that fits at once; or ask the first time only. A file that fits no folder, and a key or a password, is always asked about; the key's folder is never remembered. No file is written over unasked, and the antivirus and the file-type rules look at each as before. What a website downloads in Oracle still goes to Downloads, as does a file over 256 MB. On Native, a download of an app's window that the script did not see is filed by that window itself: until now only Oracle's page did, so it waited until Oracle was opened. Blitzen's map of Settings names the new section; its words are trimmed to stay under 800. Checks: `appsave165_t.js` (25), `pkgserve165_t.js` (9), `nfiles165_t.js` (12), `settings_t.js` S5a.
- **What an app saves and opens on the native desktop** (the owner's Asus, 2027-01-01, Sequencer). Native's windows had nobody to answer a page's download or its `<input type=file>`, so WebKitGTK did it: a saved file went into `/home/rudolf`, the home of the user the desktop runs as, which no account sees, and "Open" was GTK's own white
  dialog, showing that home. Now as on the other two desktops: a download goes to `/run/rudolf/dl/.incoming` and is checked and filed into the account's Downloads, and File Explorer asks for the file (`iso/sys/native-files.inc`, `linux26.js` `__nativeFiles`); only real files of the account's own folders are handed over. MIDI, WAV, OGG and FLAC
  are known kinds there. Also the vault's recovery key, pictures and the like, which pages save the same way. `nfiles165_t.js` 9 (main: 4).
- **Three installers on the owner's Asus, 2026-12-31** (development link, read only). *Claude's .deb*, "cp: cannot stat ...: Permission denied": Debian's root may not enter an account's folder whose group Debian does not know; the account's own user opens the file now (`run_fed`), so nothing is installed that the account cannot read.
  *Wine*: the Library's `rudolf-wine` +rudolf1 cannot be installed (its two halves' changelogs differ; mended in the Library), and left 584 packages unpacked and none set up; `rudolf-debian` finishes such a thing before it installs anything (`DEB_MEND`), its status says `winehalf=1` in place of "Wine is installed", and the installer's
  window hears when Wine ended at once (it said "starting" for good). *FreeBuff's .deb*: names were cut at 60 letters, ending and all, so no app opened it and a program file with such a name was not seen as one (`fitName`, six places). `debacct59_t.sh` 21, `install56_t.js` 20 (it had stopped working unseen; now in a workflow), `debscript_t.sh` 4.
- **30 seconds of every start on the owner's Asus** (ROG Strix G15DK, RTX 3080; measured 2026-12-31 through the development link: 11.69 to 41.69 s of the kernel's clock, at each start). nouveau asks the firmware for a panel's brightness curve (`_DSM`, NBCI, function 0x14); this firmware names the
  function as known and then goes round without an end until the kernel gives up after 30 s. On a desktop case (chassis types 3 to 7), which has no panel, it is not asked: the graphics processor's own firmware is told "not supported", as it was after the 30 s. Laptops and all-in-ones are as before. The first change of
  Rudolf OS's own to the kernel's source: `iso/kpatches/`, put in by `kconfig.sh`; one that no longer fits stops the build.
- **The development link past 1000 commands.** GitHub's `contents/` lists the first 1000 files of a folder: a second computer new to the link ran old commands again, and command 1001 would never have been seen. `rudolf-devlink` and `devlink.py` read `git/trees`. **System health no longer says at every start of an encrypted
  computer that its files are on another drive** (`/dev/mapper/rudolfdata`: the partition under it counts). `devlink_t.py` (58), `samedrive163_t.sh` (14).
- **Runik, Rudolf OS's own typeface** (1.6.5 Part 26; the owner's handwritten alphabet and figures of 2026-12-31). `libs/runik/mkrunik.py` holds every letter as a skeleton of straight strokes and sweeps one chisel-shaped pen along it: Regular and Bold, 370
  characters each (the Latin letters of Western, Central and Northern Europe, punctuation, money and mathematical signs), kerned, figures of one width for columns. Free for everyone under the SIL Open Font License 1.1. In the page (`fonts47.js`, `build19.py`), in WordPro's, SpreadsheetPro's and
  PresentPro's lists, WordLite's and Font Viewer's, and on the disk (`/usr/share/fonts/truetype/runik`, the base layer) for Native and every program. `runikfont165_t.py` (19 checks), `runik165_t.js` (7).
- **SpreadsheetPro's tables** (1.6.5 Part 25, item 9; new `desktop/sptable165.js`): Ctrl+T makes a table of the list around the cell, or changes the one it is in: name, cells, row of totals, ▾ buttons, stripes, bold columns, 21 looks of Excel's.
  A word typed or pasted right under or beside it makes it grow, with its column's formula, number format, colour rules and allowed values; Tab in its last cell adds a row; a formula right under it does not count as a row; each is one Ctrl+Z. Formulas
  (`SUM(C3:C6)`, also on other sheets), charts and names that cover a whole column follow. A formula typed into an empty column fills it. Headings are kept as Excel needs them (texts, none empty, none twice). Alt+↓ on a heading with ▾ opens
  its filter (AutoFilter's too), and on a total its choice; Σ or Alt+= right under a table makes its row of totals. Cells are never shifted so that a table would be torn. `=SUM(Table1[Price])` and `Table1[@Price]` can be typed: the cell holds
  the addresses, and an .XLSX gets the names again while both mean the same. **Excel files:** tables, their filters, totals, looks and the formulas that name them are read and written (before: plain cells, and a question before a save);
  a formula that leaves out its own table's name, and column names with brackets in them, are understood now. A table with merged cells or a formula that fills several cells is said before a save. `.RSHEET` keeps tables; an earlier version opens such a
  file with the same cells, without stripes and with every row in view. `sptable165_t.js` (81 checks: openpyxl reads, LibreOffice works out the saved files), `offkeys165_t.sh` (Native, 26 with these 3). In Excel itself: not tried.
- **PresentPro's formatting copied and pasted, and a Font window** (1.6.5 Part 25, item 8; new `desktop/ppformat165.js`): Ctrl+Shift+C and Ctrl+Shift+V, Ctrl+T, in the Home and right-click menus, in Help and known to Notey. Of words (the
  chosen ones, or the word at the caret): the font, size, bold, italic, underline, strikethrough, superscript or subscript, colour and highlight. Of an object: its fill, outline, shadow and transparency, its text's sides and spacing, and the
  look of its first letter; of a picture its frame, corners, brightness and contrast; of a table its colours. What was copied can be pasted in every open PresentPro window of the page. The Font window shows what the words have, says where
  they differ and then leaves that alone, and has a sample; all of it works by the keyboard. One Ctrl+Z each. **Changed:** Ctrl+Shift+C copied the object and Ctrl+Shift+V pasted it, as Ctrl+C and Ctrl+V do; while typing, Ctrl+Shift+V pasted
  the words, as Ctrl+V does. Superscript and subscript are read from and written to .PPTX (they were lost), a highlight is read from it (it was only written), and words that are not bold in a bold text stay so there. Mended with it: after Ctrl+Z in a text the slide has the keyboard, so Ctrl+Y
  works. `ppformat165_t.js` (66 checks), `offkeys165_t.sh` (Native, 23 with these 4).
- **PresentPro's links** (1.6.5 Part 25, item 7; new `desktop/pplinks165.js`): Ctrl+K, in the Insert and right-click menus, in Help and known to Notey. Words or an object, to a web address, an email address or a slide: one of the
  presentation's, or the next, the previous, the first, the last, the one shown before, the end of the show. Linked words are underlined in their own colour, so they can be read on every theme. In the show a click follows a link, or Tab and
  Enter; the mouse and a screen reader are told where it leads. The show waits while Oracle, an email or a file is open, with a bar in PresentPro's window to go back to it. Read from and written to .PPTX (words, objects, hot spots, table
  cells, ScreenTips); links to programs and macros are not taken in, and only the kinds of address SpreadsheetPro opens are opened, by the same rules, now in one file (new `desktop/offlink165.js`). A presentation with links opened in an
  earlier version shows the words without the links. Mended with it: after Esc in a text, the slide has the keyboard again (nothing had it, so Ctrl+Z and the arrows did nothing until a click). `pplinks165_t.js` (72 checks),
  `offkeys165_t.sh` (Native, 19 with these 7).
- **PresentPro's Find and Replace** (1.6.5 Part 25, item 6; new `desktop/ppfind165.js`): Ctrl+F, Ctrl+H, F3 and Shift+F3, in the Home menu, in Help and known to Notey. A bar under the toolbar, as WordPro's. Looked in: text boxes,
  shapes, the cells of tables and the speaker notes, of hidden slides too; a word formatted in two ways is found whole, and what takes its place has the look of its first letter. Match case, Whole word. Each match is marked on the slide or in
  the notes, and its place is said (“3 of 12 · slide 4, table”), to a screen reader too. Replace and Replace all are one undo step each. The marks are layers over the slide and are never saved; the files are as before. Found with it and mended:
  a bold word of a slide stood on a line of its own, not bold, in the list of slides and the slide sorter (the desktop's icons' `.f b`). `ppfind165_t.js` (45 checks), `offkeys165_t.sh` (Native, 12 with these 6).
- **Word's, Excel's and PowerPoint's keys** (1.6.5 Part 25, items 1 to 5; the owner's list of 2026-12-31, each pressed first on the page as it was: 61 of 100 worked). **A fault:** WordPro's Ctrl+U did nothing on any engine: `keys56.js` stops
  Chromium's own Ctrl+U (the page's source) and WordPro left underlining to the browser. New in WordPro: Ctrl+E, L, R, J, Ctrl+1, 5, 2, Paste special (Ctrl+Alt+V). SpreadsheetPro: Ctrl+PageUp and PageDown (they went a page of rows), Shift+F2 (it edited the
  cell), Shift+F3, Ctrl+F3, F5, Shift+F5, Shift+F11, F12 and Alt+F2, Alt+O H R, Ctrl+9 and 0, Ctrl+Shift+L, Ctrl+Shift+# and ~, Paste special. PresentPro: Ctrl+] and [, Ctrl+J, and Ctrl+L, E, R while text is typed; a size given to chosen words keeps them chosen.
  Ctrl+W in all three, asking about changes. The desktop: Super+M, on Native too. With Ctrl alone where Super has a use of its own; never with AltGr. `offkeys165_t.js` (38 checks), `offkeys165_t.sh` (Native, 6).

- **A start is never left waiting on the X server** (the owner's Asus, 2026-12-31: after the NVIDIA extension was installed and before it was chosen, the start stayed on "Opened."). What the session asks of Xorg as it starts (`rudolf-display --xallow`, `--xsize`, `--mode`, `--arrange`,
  `setxkbmap`) has a limit of 15 s each: one that made its socket and stood still was waited for without end, before the software display, the other engines and the time limits of 1.6.3 could help. A system extension's trial is written down, and put on the disk, before its
  files are used and not after its start scripts. Not proven to be what stopped the Asus: its logs have not been read. `xhang165_t.sh` (4 checks, new), `sysext60_t.sh` 7a.
- **NVIDIA's own driver with one button, on the native desktop too** (the owner's Asus, 2026-12-31: a GeForce card on the open driver, a game drawn with stretched triangles, and Native's Settings without the choice).
  Settings › Display › Graphics driver, right under the graphics card's row: "Get NVIDIA's driver (206 MB) and use it" downloads the signed extension, installs it and chooses it for the next start (`gpu/driver/install`, there since 1.6.3 and used by nothing), its steps
  shown, found again when Settings is opened meanwhile, then Restart now. The choice can be made once the driver is there. Native has the section now (`settings_disp.c` `sec_gpudrv`), as the page draws it. With Steam installed (`gpu/driver`: "steam", "offerSteam") the open
  driver is not called the recommended one, and an administrator is told once after signing in. With the extension installed and the open driver in use, NVIDIA's EGL and Vulkan files are covered, as its modules are: they stood before Mesa's in every program's list.
  rudolf-settings' address tables are packed (DT_RELR): 999,056 bytes, from 1,150,536, with the same hardening. `gpudrv165_t.sh` (11 checks, new), `gpudrv61_t.js` (21), `gpudrv163_t.sh` (32).
- **Locked with the magnifier on, the native desktop no longer shows the desktop once more for a moment** (iso/sys/rudolf-native.c `lock_drawn`; without the compositor, as it is unless an account ticks it). The desktop's own magnifier lies over every window, and came over the lock screen with its
  last picture of the desktop for up to 50 ms. It is drawn anew together with the lock screen now, at signing out too. Found in the review of the compositor's magnifier; as old as the magnifier. `comp165mag_t.sh` 18.
- **With the native desktop's own compositor: the screen changing its size just as it locks** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md section 9; iso/sys/native-comp.inc `nc_back`). The compositor stays off until an account ticks it. A picture made for the size before and still
  waiting for its refresh is made black, so that it cannot come after the lock screen's first; what it covers is painted again. Found in the review of the magnifier's part. `late165_t.sh` 12.
- **The native desktop makes its wallpaper, its apps' pictures and its icons again only when they are other ones** (1.6.5 Part 6, item 3; `rudolf-native.c` `wall_make`, `wall_look`, `apps_again`, `set_same`).
  Whenever any program saved anything the settings' "gen" went up, and at its next look, every 3 s, the desktop read the catalogue, unpacked every app's picture, read, unpacked and laid out the wallpaper, and drew the whole
  desktop; one switch of the theme did it four times and more. Meanwhile no key or click was answered: 40 to 80 ms each time with a picture as the wallpaper, on a quick machine. Now the same settings, the same catalogue and
  the same picture are left as they are, and the catalogue and a picture of one's own are asked for off the thread that draws: 3 to 7 ms; the slowest of 900 letters typed meanwhile is there in 19 to 26 ms instead of 70 to 93. A switch of the theme holds it 60 to 110 ms in all instead of 185 to 280. The screen is
  the same, point for point, after each of 21 changes. `again165_t.sh`, in `lag165-check.yml`; numbers in docs/latency-1.6.5.md.
- **Three faults of the native File Explorer, found by the review of #1673 and #1678** (`rudolf-files`, 1.6.5 Part 16, item 3; nothing opens it yet, so nobody met them). A hidden file that a program had made came into the list
  between the two presses of a double click, and the file next to the one aimed at opened: the list now waits until the press is over, as the page's does. A link into a folder named DOCUMENTS beside Documents opened Documents, or its file of the same
  name: now that folder. When the service could not say what is kept, grouping or sorting one folder wrote its record without all the other folders': now nothing is written then. `files164_t.sh`: `list` 21, `hidden` 24 and 25, each failing before.
- **Into and out of full screen in one picture, and no gap between two menus, with the Native desktop's compositor** (off by default; plan-1.6.5 Part 11, docs/compositor-1.6.5.md's seventh pull request, its third part and the last, section 30; iso/sys/native-comp.inc `nc_freeze`, `comp_size`,
  `comp_ring`, iso/sys/rudolf-native.c `wm_fullscreen`, `page_fits`). A window's monitor stays as it is until its program has drawn itself at the new size, 300 ms at most: an app's page says so, another program by the window managers' `_NET_WM_SYNC_REQUEST`. A video leaving full screen had a piece of its old picture in its window for 3 to 9 pictures, and going in
  the screen was white and then black. One pop-up for another while the computer is busy: only their places wait, and nothing is missing there. The visual sound alerts' ring fades as the page's does, on the lock screen too. Off, the same requests to the X server as before. New: `comp165hold_t.sh` (17 checks); `comppics165_t.js`'s full screen is demanded with the compositor on.
- **LitePoint and Reveal on the Native desktop, drawn by its own compositor** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's seventh pull request, its second part; iso/sys/native-comp.inc `nc_step`, `nc_paint_lights`, iso/sys/rudolf-native.c `lp_by`).
  The compositor stays off until an account ticks it, and without it both are as before. With it on, the lines and points of light are as see-through as in Chromium mode and end at the taskbar as there, no program's window is shaped for a transition, and each movement costs the X server a sixth less and the desktop a third less.
  `comp165lp_t.sh` (16 checks), six guards taken out in `comp165_out.sh 10`; `comppics165_t.js` takes `COMP165_SUITES`. Two checks of the compositor's own tests put right (`comp165_out.sh` 1, `comp165tr_t.sh` 12).
- **Fade and Zoom on the Native desktop, with its own compositor** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's seventh pull request, its first part; iso/sys/native-comp.inc `nc_step`, `nc_keep`, `nc_paint_moved`, iso/sys/litepoint.h `lp_fade_scene`, `lp_zoom_scene`).
  The compositor stays off until an account ticks it, and without it both are drawn as LitePoint, as before. With it on, windows and menus fade and grow from the page's own numbers, at each picture's own time, also while an app's page is loading; what has closed goes from its last picture, and is let go at once when the computer is locked.
  Settings names them "with the desktop's compositor" instead of "not on the native desktop yet".
- **Eight numbers of the Native desktop put back** (iso/sys/rudolf-native.c): when WendigOS was renamed from 2.0 to 3.0 on 5 December, 2.0 in the program became 3.0 too. Since then the middle of a radial background, LitePoint's points of light, the taskbar button a window drops into and the blur of text shadows were off.
- **With the native desktop's own compositor, windows of 32 bits (GTK 4's apps, a terminal with a see-through background) take half the memory in the X server** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's sixth pull request; iso/sys/rudolf-native.c `wm_manage`,
  iso/sys/native-comp.inc `comp_deep`, `nc_kind`). The compositor stays off until an account ticks it. With it on, such a window's frame is of 32 bits too, so the X server keeps one picture of both and not two: five as large as the screen take 22 to 30 MB instead of 51 to 66 (the budget is 60).
  They look as without the compositor: nothing is seen through them. Programs are not told that a compositor is here, which was planned: measured, it would turn Chromium's and Electron's windows to 32 bits, and a full-screen video in one would cost the X server 12 % of a processor instead of 7.
  `comp165deep_t.sh` (14 checks, with GTK 3, GTK 4 and Chromium themselves), three guards taken out in `comp165_out.sh 8`. `oracle_file_t.py` waits for a window's opening effect before it looks at the page (a red of "Oracle file check").

- **SpreadsheetPro: its functions shown where people look** (plan-1.6.5 Part 17, item 9, the last; new desktop/spfn65.js). One list of the groups for Insert › Function…, the hints and Notey, with all 375 names in it (46 were in none: QUOTIENT, CLEAN, STDEV.S and others; the
  older names have a group of their own), and one search by plain words (`spfnFind`). 55 functions that had only their brackets for help now say what they do, IF, SUMIF, XLOOKUP and DATE among them; nine names that showed another's help show their own. The hints go through every name that
  begins so (eight in view), say its group, and come for LOG10, ATAN2 and DAYS360 too. Help has a page on SpreadsheetPro. **Blitzen:** a question about a spreadsheet is given the functions that fit (`blzLookSheet`, blzlook164.js) instead of the plans, "which function" in it is no
  longer taken for a request for a program, and a formula alone in a block stays in the answer (blzplain164.js). Nothing is asked of rudolfd that was not before. Tests: `sprofg_t.js` (new, in the check), `blzlook164_t.js` 9.
  With it, a test that failed now and then: `xlist165_steps.js` 2 and 3 count only what File Explorer asks, not the page's own look at the disk 8 s after it starts.
- **"Bring your files" copies all of it or says so** (second review of the setup's step, 1.6.5 Part 9, item 10; `bringfiles.sh` `take`, `import` and the installer's `copy`), by a session that wrote none of it.
  With no room left for its list of files (`/tmp`, in memory), the list was cut short without a word: a part of the files was copied, the page said it was done, and the installer let the disk be erased. All three stop now and say why.
  A disk that fills up in the middle, or a drive taken out, ends a bringing in as stopped (130) instead of as done with every other file "changed on the drive", so it is offered again. A file is given its name by a second link, which the kernel refuses
  where there is one: nothing a program makes there in the last moment is written over. Files whose names have 251 to 255 bytes come in; a file or folder with a tab or a line break in its name is not gone into, and is counted and named instead of left out unsaid.
  A Stop pressed just as the installer's copy begins is asked for until it has stopped. Checks 48 to 54 of `bringfiles62_t.sh`, 12b of `bring62_t.js`.
- **The installer's copy of the old disk's files, three more ways it was taken for done with files missing** (the review of the one above). A person whose partition had been closed since the disk was looked at was passed over with a word in the log only: status 0, and the disk could be erased.
  It ends with 2 now, before anything is copied. `/tmp` full for a moment while the list was made, and free again after it, still cut the list short: each line that cannot be written says so now. And a USB drive that filled up had no room for the list of what is on it (`bring.sha256`): of 4,712 files there
  2,922 were on it, and the others were never brought in. Room for the list is left free now, and a list that cannot be written makes the copy one that does not count. Checks 55 to 58 of `bringfiles62_t.sh`.
- **Every workspace's preview at once, with Super+Shift+W, and what a preview looks like** (plan-1.6.5 Part 24, items 1 and 2, on the page: desktop/ws163.js `WSA`, `wsCard`, shell25.js; the owner's handwritten notes).
  A tap opens a preview for each open workspace, with its number, in a row beside the taskbar (a column with it at a side), and they stay until the next tap; held for longer than 0.4 s, they close when the keys are let go. Six that do not fit are all made
  smaller together. A click, the arrow keys and Enter, the menu key, Escape, and windows and icons dropped on them work; each monitor's taskbar has its own. They close before the lock screen, the sign-in screen, the screen saver and shutting down are drawn,
  and over a full-screen game the keys do nothing. Suspended: black at 55 % over the picture and ⏸ in white; priority: a 3 px border in the button's colour; closed: none, a plain tooltip on the button. These looks are Native's too (`ws_prev_pic`).
  Only a window that changed is copied again (`WSQ`), instead of every one each 1.5 s: with 18 windows open one preview costs 0.1 % of a processor instead of 0.5, and six cost 0.2.
  Mended on the way: at 125 and 150 % display scaling the preview was drawn past the taskbar, off the screen; a preview of a window with radio buttons could take the choice from the window itself; a preview over a Linux app's window was hidden behind it
  (xframe62.js); Super+Shift+S did nothing in Chromium mode (Shift and Super were compared in the wrong order), and keys given to a shortcut in Settings stayed another's; on the Lite engine no shortcut with Super worked, nor Super by itself (WebKit never says
  that the key is held). `previews165_t.js` (45 checks), `previews165_ci.py` on Lite (10), `ws163_t.js` on the page and on Native.
- **Super+Shift+W on the Native desktop** (plan-1.6.5 Part 24, item 1: iso/sys/native-tiles.inc `WSA`, `wsa_open`, `wsa_end`, `wsa_sync`; the page's). The same row, keys, pointer and drags, on each monitor's taskbar; they lie over the programs' windows and under everything else of
  the desktop's, and are gone before the lock screen, the sign-in screen, the screen saver and the Power dialog are drawn (`wsa_gone`; the single preview too). A picture is made again only when something in that workspace changed; of the one shown, once in 1.5 s, and with the compositor
  not at all: it paints the previews' windows itself (native-comp.inc `NC_THS`, `NC_BOX`). A closed workspace's button says so in a tooltip, and is lit while something is dragged over it. Keys an account gave to a shortcut are that one's, also when another has them by default
  (`sc_load`, settings_kbd.c `kb_same`). The shadow around a preview and under its words was twice as wide as Chromium's. `previews165_t.js` under iso/qt/native, `lock165_t.sh` 23.

- **A taskbar tab, dragged** (plan-1.6.5 Part 24, items 3, 4 and 5, on the page: the new desktop/tabdrag165.js, called by ws163.js's drag; the owner's handwritten notes). One piece of code instead of two (shell25.js's reordering and ws163.js's for minimized windows are gone).
  - **The order:** with the taskbar at the left or right side nothing moved (only the horizontal distance was looked at). The tab goes with the pointer and the others make room, drawn with `transform`: the taskbar is not drawn again during a drag, and its order changes only when the tab is let go there. The second and third monitor's tabs can be dragged too, and follow the same order.
  - **The square:** 12 px past the taskbar's edge, with the app's icon and the number of windows of a grouped tab. Let go over the desktop, the window opens there at its normal size, whole on the screen; on another monitor, in the workspace shown there. None in tablet mode. Gone before the lock screen is drawn.
  - **Into another workspace:** an open window too (it was only a minimized one), open or minimized as it was; a grouped tab takes all its windows. The menu's "Move to workspace" and the drag end the same: the tab is the last there, and the window used before is the active one, its tab lit. Escape cancels all of it.
  - A finger can drag a tab. Tests: tabs165_t.js, and tabs165_ci.py with a real pointer on the Lite desktop.
- **A taskbar tab, dragged, on the Native desktop** (plan-1.6.5 Part 24, items 3, 4 and 5: the new iso/sys/native-tabs.inc; the page's). Its order could not be changed there at all, and only a minimized window's tab could be taken into another workspace. The same order, square and places to let go as the page's, on each of
  the taskbar's four sides and on each monitor's. The square is a small window above all others; without the compositor what is behind it comes from the windows' own pictures, copied in the same breath as it moves, so it leaves no trail. It is gone before the lock screen is drawn (`tbd_gone`, `lock165_t.sh` 24).
  Moved by its menu's row or the keys, a window's tab is now the last there too (`ws_move`). Mended with it: with the window transitions off, a window just opened had no shadow until something else was drawn on the desktop (`wopen_start`). Tests: tabs165_t.js under iso/qt/native, on both engines, each step and the pictures compared.
- **Windows as tiles** (plan-1.6.5 Part 24, item 6, on the page: the new desktop/tile165.js, called by ws163.js's drag and, for a taskbar tab's square, tabdrag165.js; the owner's handwritten notes). On the Native desktop it follows; its Personalize has the setting already, without an effect until then.
  - **Where:** the pointer in the last 8 px of an edge, or within 80 px of a corner there, of the desktop without the taskbar. Halves and quarters meet on a whole pixel at 100, 125 and 150 %, with the taskbar at each side. The outline comes after 0.15 s; where two monitors meet after 0.4 s, and there only it makes a tile.
  - **Back:** dragged by its title bar, by Restore in its menu, or as a square over the desktop, a tile gets its old size; its edges pulled, it is an ordinary window. Maximized and restored it is the tile again. It is laid out again when the taskbar, the scaling, the screen or the monitor changes, and its own size is what an app opens with next time.
  - **A maximized window** dragged by its title bar gets its own size under the pointer after 8 px; before, nothing happened. Escape during any drag of a window ends it and puts the window back at once, maximized or tiled as it was; before, it went on following the pointer until let go.
  - No tile: a window in full screen, tablet mode. The outline is gone before the lock screen is drawn. No request to rudolfd is added.
  - **Calendar, Font Viewer and Contacts** had their two halves stacked instead of beside each other (a window's body is a column), so Calendar's events and "New event" had 16 px at the bottom; found by looking at each app in a quarter of 1366x768.
  - Tests: tile165_t.js, and tile165_ci.py with a real pointer on the Lite desktop.
- **On the Native desktop, previews opened by a single key stay open on a slow computer too** (plan-1.6.5 Part 24, item 1: native-tiles.inc `wsa_held`). Where opening them took about half a second, a tap of a key such as F8 was taken for a hold, and they closed at once. Seen with half a second added to the opening. previews165_t.js 56, red on GitHub now and then, was a fault of the test: its pages were told they are Chromium's, so they sent their whole storage, and the keys of the run before came back.
- **Beside Windows: the clock, Restart into Windows at the sign-in screen; the security settings reach open windows; NVIDIA's driver for Steam** (the owner's Asus, 2026-12-31, the first real dual boot).
  The clock: Rudolf OS wrote the computer's own clock in UTC and Windows reads it as local time, so Windows was six hours ahead. With Windows in the firmware's start-up list it is written in local time (`rudolf-power.c` `rtc_put`, `power clock-write`
  after a time zone's change), and `power clock-start` puts the system's clock right at the next start. `/persist/etc/rudolf-rtc` keeps how it was left and what another system made of it, so a Windows told to keep UTC (`RealTimeIsUniversal`), or one the
  firmware does not list, is followed once the time has come from the internet. Without Windows it stays UTC; with Windows and no time zone known it is not written. `rtc165_t.sh` (18 checks), `tz164_t.sh` 16b.
  Restart into Windows: the native sign-in and lock screens' power dialog asks for the administrator's password itself (`rudolf-native.c` `pa_ask`), as the page's box looks; rudolfd checks it with the entry in one request (`bootmenu/once`), wrong ones
  counted with the sign-in's. The page's box chose nobody at the sign-in screen when the account shown last was not in the list, and a permission given up to two minutes earlier no longer counts there. `signwin165_t.sh` (11), `deskapi59_t.sh` 20c to 20f, `boot_t.js`.
  The security settings (`bd95sec`: website blocking, the antivirus, unknown file types) were read once, as a window opened. A window takes them now when another saved them (`oneapp59.js` `oaSecTake`), Settings tells the shell, and what cannot be read changes nothing. `secset165_t.js` (10).
  Steam: `appextra` puts in Flathub's `GL.nvidia-VERSION` and `GL32.nvidia-VERSION` of the very version that runs; a version Flathub has not is said, and not asked for again until the next start. `appextra_t.sh` (18).
- **Beside Windows, three mends from the review of the one above.** Started without the internet, with another time zone chosen, the next start's clock was off by the difference of the two zones: the hardware clock was written from the system's only when the last try for the time had succeeded.
  Now whenever the system's clock is right in this start (`/run/rudolf/clock-right`). Where winter's time is UTC (London, Lisbon), the first start in summer took the clock Rudolf OS itself had left for a Windows told to keep UTC, and Windows was an hour off from then on: how far from UTC the clock
  was left is kept too (`off`). `rtc165_t.sh` 19 to 22. And at the native sign-in and lock screens, Esc or Cancel while the password was being checked closed the box although Windows was set for the next start already: they wait for the answer now. `signwin165_t.sh` 9b.
- **Five more ways that copy was taken for done with files missing** (the review of the one above; each ended with 0, and the installer could erase the disk). On a failing disk, a person's folder that could be listed when the disk was looked at and no longer can, and a chosen
  folder that is there and cannot be opened, looked like folders without files. BusyBox's `ls` and `find` take a folder the disk stops giving for one that ends there: `rudolf-gpt dir` and `dirs` read each to its end. What `find` says of such a folder was lost while `/tmp` was full for a moment.
  OneDrive files kept online only read as zeros and were copied as zeros, "checked". All these end with 3 now: named, and the person decides. And in a Linux home whose folders have other names (Dokumente), a "Documents" beside them, or a "Bilder" beside "Arbeit/Bilder", was in no folder offered: it is in Other now.
  Bringing in from Windows beside Rudolf OS (`take`) has the same mends. Checks 59 to 63 of `bringfiles62_t.sh`.
- **With the native desktop's own compositor, the magnifier costs nothing while nothing changes, and follows the pointer at each refresh** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's fifth pull request, its last part; iso/sys/native-comp.inc `nc_mag_paint`, rudolf-native.c `mag_self`).
  The compositor stays off until an account ticks it. With it on, the magnifier is the finished picture drawn larger round the pointer, only where something seen in it changes, instead of every window drawn again 20 times a second: a still screen takes 0 to 0.1 % of a processor instead of 97 (60 without
  the compositor). If the compositor ends meanwhile, the desktop's own magnifier takes over. Locked, it shows the lock screen and nothing else. `comp165mag_t.sh` (17 checks), four guards taken out in `comp165_out.sh 7`.
  Mended on the way, with and without the compositor: another zoom chosen in Settings while the magnifier is on is taken at once, as in Chromium mode; before, only after turning it off and on.
- **The native File Explorer shows hidden files as the page does** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). Ctrl+H and a row of its two menus, kept
  where the page keeps it (`bd95xhid`), off at first: the names with a dot and the links among the others in every order, view and group, dimmed, 🔒 on what stays locked, 🔗 and ⛔ on links; asked for one folder at a time (`fs/list?all=1`) and never of
  `home/...`. A hidden folder, and what a link leads to outside the home, open as places on the disk (new `files_disk.c`): their own table, the line above it, the address, Up, Back and Forward, the sidebar's and the address's lists; that pane is the drives'
  first piece. A folder too large to be listed whole says so above its files. To look at only: opening a hidden file, copying, renaming and deleting come with the next step. Two requests more on its list, `fs/list` and `fs/places`, both among what the
  owner allowed on 2026-12-24. `files164_t.sh`: a new group `hidden` (24 checks, each step taken in the page too) and up to eight new views in each of five looks. Not yet: the address typed, the search, tabs, Split, and all that changes a file.
- **The native File Explorer's list does what the page's does** (`rudolf-files`, 1.6.5 Part 16, item 3, track NF; nothing opens it yet: the native desktop's File Explorer is still the page's). The list in groups by type, date or size, folded by the mouse or the
  keyboard (`bd95xgrp`, new `files_group.c`); a column sized by its edge, or fitted by a double click (`bd95xcol`), and a list wider than its pane scrolled sideways; every key of the page's list (ranges, going without choosing, letters typed), F6 to the
  places at the left, whose tree goes by the arrows; the menu of an empty place. Each is kept where the page keeps it, and `mkfiles.py` stops the build when the page's own rules for them change. No new request to rudolfd.
  `files164_t.sh`: a new group `list` (20 checks, every key compared with the page's own answer to it) and up to eight new views in each of five looks. Not yet: hidden files, the address typed, the search, tabs, Split, and all that changes a file.
- **A window dragged on the native desktop, with others open, costs a sixth of what it did, and takes its shadow along** (1.6.5 Part 6, item 3; `rudolf-native.c` `winsh_*`, `frame_put`, `frame_surface`, `drag_newest`; without the compositor, as it is unless an account ticks it).
  Whenever a part of the desktop was uncovered, every open window's shadow was made anew, as large as the window, and blurred; each window passed over sent its whole frame to the X server; and the dragged window's own shadow was put right only when the button was let go,
  so a row of old ones lay behind it meanwhile. Now one small picture serves all windows, the desktop is drawn again only where a shadow changed, a frame is sent as its bar and edges, and of several moves waiting only the newest counts. Six windows open: 2.5 ms of the desktop's
  time a step instead of 16; sizing with a mouse that reports 1000 times a second ends 9 ms after the last move instead of 1.1 s. At rest not one point is different, in every title bar style and at every scale tried. `drag165_t.sh`, in `lag165-check.yml`; numbers in docs/latency-1.6.5.md.
  Measured and left out (item 6's last): a real-time slice for the compositor. `lag165_t.sh` takes `LAG165_RT` for it; `comp165full_t.sh` 1 no longer counts while the taskbar's minute turns. In the short list two lines about stalling that said the same are one.
- **Review of the setup's "Bring your files" and of the native File Explorer** (1.6.5 Part 9, item 10; Part 16, item 3; #1664, #1667, #1671), read and tried by a session that wrote none of it.
  Bring your files (`bringfiles.sh` `take` and `import`, `rudolf-drives.c`): a file of your own named as the one being copied is until it is whole (`film.mkv.part`, as a browser names an unfinished download)
  was written over and removed, and so was one that a program made under the final name while the copy was on its way; both stay now, and the copy goes beside them. After a Stop, the next bringing in from a USB
  drive's copy ended at once with nothing copied and was marked as done, until the computer restarted; the stop is taken away first, and an import that is stopped ends with 130, as `take` does.
  `rudolf-files`, which nothing opens yet: a folder DOCUMENTS beside Documents opened Documents; two folders shown alike opened each other's folders in the sidebar; an answer that came late could unfold a section,
  bring back a favourite taken off, or open a list over another folder; `c:` was not taken for `C:`. Checks 45 to 47 of `bringfiles62_t.sh`, 15 of `bringhelper62_t.sh`, side 16 to 21 of `files164_t.sh`. `brBring`'s path is reviewed in `winapi.py`.
- **With the native desktop's own compositor, the overview (Super+Tab) and a workspace's preview cost next to nothing while they are open** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's fifth pull request, its third part; iso/sys/native-comp.inc, rudolf-native.c).
  The compositor stays off until an account ticks it. With it on, the desktop draws them once, with a hole for each window, and the compositor paints the windows small behind it, only where something in them changes: an open overview takes 0.2 % of a processor instead of 70,
  its pictures are there from the first moment instead of a quarter of a second later, and thin lines in them are smoother. If the compositor ends or the magnifier is turned on meanwhile, the desktop goes on drawing the overview itself. `comp165ov_t.sh` (18 checks), six guards taken out in `comp165_out.sh 6`.
  Mended on the way, with and without the compositor: when a window closed while the overview was open, the next one came to the front over the overview. `tbprog61_t.js` 37 waits as long as its bar may take.
- **The native File Explorer looks and goes as the page's again** (`rudolf-files`, 1.6.5 Part 16, item 3; nothing opens it yet: the native desktop's File Explorer is still the page's). The page had changed in 1.6.5 and it had not: 85 of
  `files164_t.sh`'s comparisons failed, 2.6 to 15 % different; now 0.1 to 0.5 %, and at most 1.4 % in high contrast. It has what the page has: no C: drive where the home has taken it up (an old `C:\X` is X in the home, addresses are
  written `Home/Documents`; an account that has one still keeps it), the disk's own dates for files and folders (no more from the page's database: `idbm/get` is off its list of requests), the sidebar's sections that fold (`bd95xside`) and
  the folders under a place by its ▸, the toolbar on one line whose words, then buttons, give way to the width, with the ⋯ menu, the address as buttons with their lists, "N items" in the status line, and the icons' size (`bd95xico`: the
  slider, Ctrl with +, -, 0 and the wheel). `mkfiles.py` reads all of these from the page's own files and stops the build when one is otherwise. `files164_t.sh` 196 checks (104 before, 85 of them failing): new views (the tree, folded
  sections, a narrow window, two sizes of icons) and `side` (14). Its stand-in gave files a version rudolfd never gives, so the page showed "Invalid Date" in the comparison: `fixtures/files_rd.py` gives rudolfd's now.
- **The native desktop's own compositor paints shortly before the refresh, and at once where there is none** (plan-1.6.5 Part 6, item 2; iso/sys/native-comp.inc `nc_when`). It stays off until an account ticks it, and with it off nothing is changed.
  With it on, what a click or a key changes in several steps is in one picture: the Start menu shows 12 to 16 ms sooner on a screen with a refresh. An X server that only makes a refresh up (Xvfb, the software display, a card without one) is known by its
  clock's own numbers and not waited for: a dragged window is there after 1 ms instead of 17, a letter after 5 instead of 22. Tests: `host/late165_t.sh` (11 checks, against the same source painting at once), on Xorg's dummy driver with a refresh of its own
  (`fixtures/vbldrv.c`) and on Xvfb; `lag165_t.sh` takes `LAG165_COMP` and `LAG165_VBL`; in `lag165-check.yml`, job `late`. Not tried on a graphics card. Numbers in docs/latency-1.6.5.md.
- **The setup brings your files from Windows** (1.6.5 Part 9, item 10; `desktop/oobe65.js`, the last step). A Windows partition beside Rudolf OS, or on another disk inside the
  computer, is opened after the administrator's prompt, to read only (`mount?dev=P&ro=1`), and looked at and copied from by the account's own Linux user (`bringfiles.sh look`, `take`;
  `bring/look`, `bring/take`). Files kept online only in OneDrive are counted, not brought in as empty ones. With an everyday account made, the step comes after its first sign-in.
  A BitLocker partition is not opened. Also: bringing the same files in twice, from a copy too, no longer makes a third copy of one that was kept beside another.
- New: the setup's "Check the sound" (Part 9, item 11; `desktop/oobe65.js`), after the time zone: Check this computer's two tones, the volume and Mute, and "Did you hear it?". No offers another sound card and a restart of the sound server (after the administrator's prompt), by Settings' and Task Manager's own code, now shared: `sndCards`, `sndCardSet` (settings25.js), `sysVolBind` (osd31.js), `tmSvcRestart` (tm26.js). The answer is in the system report's Hardware check line (`hwcNote`, hwcheck30.js). No new request in rudolfd.
- **Native's right-click menus in the dark theme, and why Native's page was dark when Chromium's was light** (1.6.5 Part 16, item 2: track A2's item 16).
  Native drew a menu's key pills (Ctrl+X, F2, Del) light grey in the dark theme, the key's light text on them unreadable; the page's `kbd` there is
  `var(--bg2)` #1e293b with `var(--bd)` #334155 (rudolf-native.c cm_draw, as the page's now). The page dark only on Native was not a fault of either engine:
  light and dark follow the sun by default (S.dm 'auto', base_v24.html dynResolve, by the page's clock); same_t.sh's Chromium side runs at 09:41 UTC
  (Playwright's clock) and its Native side at 09:41 only through faketime, so without faketime Native drew the page dark from about 17:00 to 07:00 UTC.
  Most workflows that run same_t.sh install no faketime: menus163-check's menus were 83 to 93 % "different" at 03:39 UTC (run 52442700594). Without
  faketime a case that leaves dm unset is now drawn light on both, as 'auto' is at 09:41 (same_state.js; same_t.sh says so); `SAME_FAKETIME=` tries it.
  Tests: same_t.js `desk-menu-dark` and `file-menu-dark` (2.14 and 2.78 % before, 0.08 and 0.13 % now); Native at 20:00 without faketime: explorer,
  file-menu and desk-menu 88.13, 85.59 and 86.93 % before, 0.18, 0.30 and 0.10 % now; both in `menus163-check.yml`, which installs faketime now.

- **With the native desktop's own compositor, windows throw their shadows on each other and have round corners** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's fifth pull request, its second part; iso/sys/native-comp.inc, rudolf-native.c).
  The compositor stays off until an account ticks it, and with it off nothing is changed. With it on, the shadows are its own and no longer part of the desktop's picture: one falls on the windows behind too, as in Chromium mode, and goes with a window as it
  is dragged (with the compositor as it was, it stayed behind until the window was let go). The four corners are round and show what is behind them; before, they were square with white points. Against Chromium's picture a shadow on another window
  differs by 0.70 % (1.92 before). The magnifier shows both. `comp165shadow_t.sh` (16 checks), four guards taken out in `comp165_out.sh 5`; `comp165_t.sh` and `comp165pop_t.sh` compare the screen with and without the compositor through
  `fixtures/compsame.py`, which leaves out just the corners and the shadows on other windows. comp165-check's lock job expects 22 checks, as lock165-check does since #1659.
- **The native desktop's own dialog no longer keeps the keyboard under the lock screen** (found in the review of #1653, 2026-12-29). The dialog for a new name (Rename, New folder) or for Open with holds the keyboard; when the
  screen locked by itself while it was up, the password went into it. It is closed as it locks (`signin_show`), is not opened while locked (`dg_open`), and nothing the compositor's end closed comes back over the lock screen
  (`comp_again_late`). `host/lock165_t.sh` 22: 0 of 8 letters reached the lock screen before, all of them now, without and with the compositor.

- **A USB network adapter waits for an administrator; no network's own words take more traffic than they must** (plan-1.6.5 Part 22; the owner, 2026-12-28, after the question about LAN Turtles). **Breaks, at the owner's
  word:** a USB network adapter, dock or phone's tethering not seen before is not used until an administrator allows it (once), at the sign-in screen it waits; a wired connection without internet, beside another one,
  no longer reaches its own devices until that is allowed; with a VPN for the whole computer on, devices of the local network with public addresses are reached through the VPN.
  - `netplug`: a USB adapter not allowed keeps its link down (no address, no IPv6); the answer per device (`/persist/etc/rudolf-adapters`); those there at the first start are kept as allowed. The question is usb/hold's
    ("net"), on both desktops. rudolfd-netadapt.inc: `net/adapters`, `net/adapter/allow|local` (an administrator's each time, FR_ALWAYS), `deny|nolocal`. `desktop/netadapt165.js`: File Explorer's Network adapters, the details.
  - `udhcpc.sh`: a wired connection on trial has its address alone (/32) and a default route behind the other's; before, its network had a route, and one of 128.0.0.0/1 took half of the internet. Networks wider than a local one
    can be are taken as their gateway alone. IPv6 is off on it until it is in use.
  - `rudolf-vpn.c`: only private and link-local ranges go round the tunnel (was: any range a network called its own).
  - Tests: `host/netadapt165_t.sh` (50: BusyBox's ip on the kernel's own routes, rudolfd's requests, the VPN's rules), `shell2/netadapt165_t.js` (19), `host/usbask164_t.sh` 16 to 18 (Native).
- **New files from templates** (plan-1.6.5 Part 18, item 10; `desktop/newtpl165.js`). New… under New file in the right-click menu of the empty part of a folder: a text file; an empty
  document, spreadsheet, presentation, picture and script by the apps' own code (`wpFile` and `ptBlank` are taken out of WordPro and Paint for it); the files of the home's Templates folder,
  twelve at a time, copied under their name; and Open the Templates folder, which makes it. Nothing is written over; the name is ready to be typed; Undo. rudolfd unchanged. Mended with it:
  a change from elsewhere no longer takes away the field a name is being typed in (files25.js drawX: on Native, a second after New file, what was typed was lost); a file saved while the
  home was being read again was taken for deleted by another program and left File Explorer until the next re-read (home56.js hdRefresh; the red xpause165_t.js 13), and
  a file renamed or written here at the moment another program's change to it was being read lost that (the old name came back, the typed text was gone over); a letter finds a row
  that has an icon in a menu (cmenu); on Native a menu opened by the keyboard has its first row lit, and Home, End, Space and letters work (rudolf-native.c cm_key). Undo of a copied
  small file asked whether to go on because it “has changed since it was made”, though nobody had changed it: seconds after a copy its text takes the place of its reference
  (files25.js undoEq; not new with this). A menu may be 88 % of
  the screen high (80), so File Explorer's fits at 768. Tests: `newtpl165_t.js`, `newtpl165_ci.py`, `native/newtpl165_t.js`, in xfer-check.yml.
- **The native desktop and Lite's are ended last when the memory runs out** (plan-1.6.5 Part 6, item 6; `rudolf-memguard.c`): the memory
  guard gave only Chromium mode's browser its place among what the kernel ends last (oom_score_adj -800). rudolf-native and
  rudolf-webkit as the desktop (`--rudolf-kiosk`) have it too, and what they start (pages, Oracle, Settings), which takes the place
  over at its start, is an ordinary program again within 5 seconds. In QEMU with 3.4 GB filled by programs of 40 MB the kernel ended
  the desktop second, after a page's process, in all four turns with the release's guard, and in none of twelve with this one. On Lite
  the desktop's page is a process of WebKit's own and can still be ended, as before; not tried there. Tests: `memlast165_t.sh` 7/7,
  `mem165.py`, `mem165-check.yml`. Measured and left out: lz4 for the compressed swap, and a memory group for the X server
  (docs/latency-1.6.5.md).
- **With the native desktop's own compositor, menus, pop-ups, notifications and dialogs are see-through for real** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's fifth pull request, its first part; iso/sys/native-comp.inc, rudolf-native.c).
  The compositor stays off until an account ticks it, and with it off nothing is changed. With it on, each pop-up of the desktop's is a 32-bit window that draws itself alone instead of a copy of the screen: what is behind an open
  menu moves on, a notification no longer looks 20 times a second at what is behind it, and the Start menu and the volume's pop-up show about 12 ms sooner (39 to 27). One pop-up for another leaves no moment with neither: the compositor waits for both, 150 ms at most.
  If the compositor ends with them open, menus close and dialogs, with what was typed, and notifications come again as before. A right click just beside a menu opens the next one there. `comp165pop_t.sh` (14 checks), four guards taken out in `comp165_out.sh 4`,
  and `comppics165_t.js` with the compositor on in comp165-check.yml: every see-through and pop-up case matches Chromium's. That test moves the window behind an open menu by asking the window manager (`fixtures/xrestore.py`), since a menu has the keyboard.
- **A Library package brings its add-ons along** (plan-1.6.5 Part 20; the owner, 2026-12-28, for Rifthelm's world maps, about 58 MB,
  which would otherwise be downloaded again with every update of the game). rpk.c: a package's PKGINFO may say `with = NAME...` (at
  most four) and an add-on's `for = NAME...`; `bring_along` installs the add-ons a package names at its install and at every
  `rpk update`, when each side names the other, both are the Library's own (never an outside developer's, never a system package)
  and what is brought is of kind `addon`. Each is fetched and checked as any package is. One that cannot be had does not stop its
  package; one the person removed is not brought again until they install it (`db/NAME.declined`); it goes with the last package
  it is for. The signed list's 12th field carries `with` (rpk-tool.py; an older rpk leaves it), `rpk status` gives it, and the App
  Store's row says what comes along and how large it is (lib52.js). Tests: pkgwith165_t.sh 19 (9 of them fail on rpk as it was),
  lib52_t.js 17, in pkgwith165-check.yml; pkgrename62, rpklib, devcert59 and sysext60 as before. Part 21 (an update fetches only
  what changed) is written, not begun.
- **A menu's rows with no key have no empty key's pill** (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 21, track NF's page fault 4).
  The page's menu (`cmenu`, base_v24.html) made a `<kbd>` for every row, so a row without a key drew a small grey pill at its right and kept
  32 px of room for it; now a row has its `<kbd>` only when it has a key. Native draws the same: the desktop's own menus (rudolf-native.c
  cm_draw, cm_measure) and librudolf-ui's (rui_menu, which also takes `.ctx`'s min-width as its inside's, as the page's content-box does:
  a menu of short rows was 10 px narrower than the page's). oneapp59.js oaMenuRead gives an empty key for a row with none.
  `menukbd165_t.js` (Chromium) 16/16 (9/16 on main), `menukbd165_ci.py` (Lite) 17/17, in `dlzip-check.yml`; Native: same_t.sh's six menu
  cases 6/6 (main's Native against the new page: app-menu 2.23 %, over its 2 %), in `menus163-check.yml`; ui_t.sh 97/97 (main's sample: 91/97,
  the menu 194 px against the page's 180).
- **The native desktop's own compositor leaves full-screen windows alone, and is in the build, off** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's third pull request; iso/sys/native-comp.inc).
  `COMP_CORE` is 1: "Use the desktop's compositor" is in Settings › Display on Native, not ticked, and nothing changes until an account ticks it. A window that fills its monitor (a game, a video) is
  given back to the X server: no picture of it is kept, nothing of it is copied, and its drawing wakes nobody. A notification, the volume or another small window of the desktop's own over it leaves it so; a menu, the Start menu or
  another program's window takes it back until it has gone. Each monitor by itself. The desktop says which windows (`comp_full`); while locked there are none. What Fade, Zoom, shadows and see-through need from
  it comes in later pull requests. Tests: comp165full_t.sh (19), comp165_q.py on the beta in QEMU, comp165_out.sh 3.
- **Quick settings on Native are as tall as in Chromium mode** (rudolf-native.c fl_line). Their last row was a pixel short: ⏻ comes from FreeSerif, whose own line gap Chromium adds to the
  line, and Native took the emoji font for every button. The height is taken from the fonts the words really come from now. comppics165_t.js a2/popup-text, red on every branch (3.9 % dark, 5.2 % light; 0.3 and 0.4 now).
- **Shadows of another workspace's windows** (rudolf-native.c frames_shadow): with one monitor, the shadow of a window on a workspace not shown was drawn on the wallpaper all the same. comp165full_t.sh 6.
- **The setup asks about privacy on websites, and suggests the native desktop with little memory** (`desktop/oobe65.js`; plan 1.6.5 Part 9, items 8 and 9). *Privacy on websites*, after
  Updates: Settings' ad blocker (on) and fingerprinting protection (Standard), kept at once by Settings' own code, and one line on where the account's websites are kept, as it is on the
  desktop the computer uses. The everyday account begins with the same choices. *A lighter desktop*, only with 4 GB of memory or less: one button chooses Native, by Settings' own
  choice of the engine (`engine57.js` engineSet57: the administrator's prompt, rudolfd's `desktop/engine`). The memory is asked for before the first page, 3 seconds at most. Tests: `oobe165_t.js`, `oobe165_ci.py`.
- **Oracle's ad blocker stays as it was set** (`desktop/orablock61.js` oraBlockSave). Its switch, the sites it is off for and the sites of one's own were put in the page's settings and not in the
  saved copy, so on Chromium and Lite they were gone at the next sign-in unless something else in Settings was applied. The native Settings was right. Test: `oobe165_t.js` P5 and M3.
- **The desktop's icons are given by the desktop's own pages only** (`desktop/oneapp59.js` oaCatalog). On Native, Oracle's window is a page of the desktop in a
  Chromium with a storage of its own; 2.5 s after signing in it gave rudolfd its own list (desktop/apps), without the shortcuts the account added and without
  Debian's programs, over the shell's whole one. The shell showed it at its next look, and the app windows did not give theirs again, since theirs had not changed. The Start menu and search lost
  the same programs. Seen on the owner's ThinkPad: 33 icons at sign-in, 22 after Oracle. Test: `deskgive165_t.js`, whose 2 fails without the mend.
- **Debian clears away what has ended** (`iso/sys/rudolf-debian.c` reap_all). Its process 1 slept in a `pause()` that a child's end does not wake, so once it had had nothing to clear it never cleared
  anything again: 2,334 ended processes after a day on the same ThinkPad, of the 32,768 numbers there are. SIGCHLD is ignored there now. Test: `debreap165_t.sh`.
- **Archive Manager's Remove leaves empty folders alone** (arctree165.js T.removing). Taking one ticked file out of a ZIP took every empty folder in it out
  too: a folder without files counted as one with all its files ticked. A folder that has an empty folder in it stays as well; it goes only when nobody could miss
  anything. arctree165_t.js 17b, which fails without the mend.
- **The network and the time zone in the setup** (plan-1.6.5 Part 9, items 5 and 6; desktop/oobe65.js, desktop/wifi26.js). Two steps after the first
  sign-in, before "Protect your account", since an authenticator's codes need a right clock. *Connect to the internet:* a cable or mobile data as they
  are, and Settings' own Wi-Fi panel in short (networks in range, a password, a hidden network); what became of a join is said in the step, in the
  setup's nine languages; "Connected, no internet" with its reason and Check again; a network that asks to sign in first opens its window, and the
  setup stands aside until it closes. *Your time zone:* a time to compare with your own and a list of every city with its country, half-hour zones too
  (Settings' list has whole hours only), begun from the keyboard and the language; nothing asks a server where the computer is. It is kept with
  Next, as Settings keeps it. No new request in rudolfd. Settings' and the taskbar's Wi-Fi panel are as before. Tests: oobe165_t.js N1 to N10 and T1 to
  T6, on Lite too.
- **The notification centre on Native is as wide as in Chromium mode** (rudolf-native.c nc_layout). Where its heading has no room for "Clear all" on one line the
  page writes it on two; Native made the whole panel wider instead, so nothing in it stood where the page has it (15 % of its pixels differed, 1.2 % now).
  Tests mended before the beta: a toast's test no longer loses its event to a window or a page of the case before, nor waits on its own stopped clock
  (same_t.js, same_rd.py); quake164_t.js knows an account has no C: drive (34/34); homelazy164_t.js 4 and nckept164_t.js 5 no longer depend on the computer's speed.
- **The native desktop's own compositor, its core** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's second pull request; iso/sys/native-comp.inc). **No build has it yet:** `COMP_CORE` stays 0,
  and rudolf-native is the program it was, byte for byte. In a process of its own (the owner's answer, 2026-12-27; task CS's compguard.h), with its own connection to the X server: every
  window's picture kept off the screen, and the screen put together from them on Composite's overlay, only where something changed that can be seen, once a refresh (Present), never woken while nothing
  changes. While locked or signed out only the desktop's own list of windows is painted (`comp_lock`, before anything else is done at the lock; ended after 500 ms without an answer), and events that
  programs made up are passed over. No library more: libxcb is looked up when it starts. Xvfb, 1920x1080: a scroll of
  800x500 costs 4.5 to 5.3 % of a processor in all (1.0 to 1.5 without), a video 1.9 to 2.1 (0.5 to 0.6), idle the same; five maximized windows 45 to 53 MB in the X server, 0.3 MB of its own. A key or a click is seen
  12 to 25 ms later than without it: Part 6 item 2 is to take most of that away before it is ever on by default. comp165_t.sh (27 checks: the same screen with it and without, point for point; the lock against seven kinds of programs, stuck, killed), comp165_out.sh (seven of them fail with their guard out), lock165_t.sh with it;
  comp165-check.yml.
- **Open in Terminal** (plan-1.6.5 Part 18, item 9; `desktop/termat165.js`). In File Explorer's right-click menu, of a folder and of the empty part of one: the Linux terminal in that folder (the home, its hidden folders,
  Wine's C: drive), a tab more in the Terminal that is open; without Debian, or for Guest and in a web browser, the Command Prompt there. A drive, a phone, a share, a cloud and This disk have no such row: Debian does not
  see them, and nothing it sees was widened. rudolfd's `term/open` takes the folder as its body (only the signed-in account's own, else 409), `rudolf-debian pty ID --cwd D` gives it to chdir() as Debian's user: no shell
  has it in between. The menu key and Shift+F10 in File Explorer's list open the menu of what is selected. Tests: `termat165_t.js`, `termat165_ci.py`, `native/termat165_t.js`, `host/termat165_t.sh`.
- **A long copy paused** (plan-1.6.5 Part 18, item 8; `desktop/xpause165.js`). Pause beside Cancel in the progress window of every copy and move, then Go on: it stops after the piece in
  hand, holds no request, file or lock, and reads a large file on from where it stopped (Range). A file that was in the middle is compared by its SHA-256; a name taken meanwhile is not written over;
  a move's original that changed meanwhile stays; Cancel takes away only what the transfer put there. Two transfers never write to one name. Greyed while a step cannot be stopped halfway. The time
  left starts anew. rudolfd unchanged. xpause165_t.js 35/35, xpause165_ci.py 36/36 (Lite), native/xpause165_t.js 36/36, host/xpause165_t.sh (rudolfd's own code on ext4) 3/3 and 35/35, in xfer-check.yml.
- **BFQ on disks that turn** (plan-1.6.5 Part 6, item 6; `iso/kconfig.sh` IOSCHED_BFQ, without its memory groups; `90-rudolf.rules`): a disk inside the computer that says it
  turns is shared out by BFQ from the start on; an SSD, an NVMe disk, a USB drive and a kernel without BFQ keep the kernel's own choice. Measured in QEMU with the system on a
  model of a 7200 rpm disk (`slowdisk165.c`, `disk165_q.py`, `disk165-check.yml`), against mq-deadline in turns, medians of two runs: while a file is copied Chromium starts in 15.0 s (31.5) and a folder
  of 48 pictures is read in 0.8 s (6.4; one of eight took 7.8 with BFQ too); while one is written 22.7 (57.6) and 0.7 (16.9). The copy or the writing gets 8 to 15 % less done; with the
  disk idle Chromium starts in 4.5 s (4.3). The kernel is 27 KB larger. Not tried on a real disk. USB autosuspend and a boost on input were looked at: nothing changed (docs/latency-1.6.5.md).
- **File Explorer's groups and the size of its icons** (plan-1.6.5 Part 18, item 6; desktop/xgroup165.js, desktop/xsize165.js). Group by nothing (at
  first), type, date or size, in the sort list's lower half and in the menu of an empty place; kept for each folder with its folded groups
  (`bd95xgrp:ID`), and taken along by "Use this order for all folders". The headings are rows of the list: `xbig165.js` counts in lines now, each of an
  icon row's or a heading's height. What is folded away is never selected; a new file opens its group; a search in the folder shows them all. The
  keyboard: Tab to the headings, Up, Down, Home, End, Enter, Space, Left, Right; the arrows in the icon views go over them by the column. The icons from 60 to
  300 % (`bd95xico:ID`) by a slider in the status line, Ctrl+wheel, Ctrl+plus, minus and 0; what was in view stays there. A thumbnail is made once,
  at the size it is shown at, and kept (24 million pixels at most) instead of the whole picture for each redraw; it has its column's width now (it was
  84 pixels in 130), and a picture smaller than its place is not blown up. Rows already made are no longer made again by a scroll in a large folder.
- **SpreadsheetPro: lists asked like a database, and what a cell, a sheet and the workbook are** (plan-1.6.5 Part 17, item 8, its second half; spreng45.js). New, 18 names (375 in all): DSUM, DAVERAGE, DCOUNT, DCOUNTA, DGET, DMAX,
  DMIN, DPRODUCT, DSTDEV, DSTDEVP, DVAR, DVARP; CELL, INFO, SHEET, SHEETS, AREAS, ISREF. Conditions by Microsoft's pages: a text is met by what begins with it, `="=Dav"` by that text alone, a formula is worked out for each record. Several
  areas in a bracket, `=SUM((A1:A3,C1))`, are read by AREAS, ISREF, SUM, COUNT, AVERAGE, MIN, MAX and those with them. **Results that change, wrong in 1.6.4 without a word:** a condition with a date, a time, a percentage, a dollar sign or a comma in its number was taken for
  a text by COUNTIF(S), SUMIF(S), AVERAGEIF(S), MAXIFS and MINIFS, so `=COUNTIF(A2:A50,">1/31/2024")`, `">10%"` and `">1,000"` gave 0. A click on `=HYPERLINK("#"&CELL("address",Sheet2!A1))` leads there. Tests: `spreng_ref.py` 1,094 new results (70 made-up
  lists against sets of records), compared with LibreOffice's; `spreng_t.js` (30 hostile formulas, Microsoft's table of formats), `sprofd_t.js` (new, in the check).
- **SpreadsheetPro: more of maths, matrices, units and number systems** (plan-1.6.5 Part 17, item 8, its first half; spreng45.js). New, 59 names (357 in all): SINH, COSH, TANH, their inverses, SEC, CSC, COT, SECH, CSCH, COTH, ACOT,
  ACOTH; COMBIN, COMBINA, PERMUT, PERMUTATIONA, FACTDOUBLE, MULTINOMIAL, SERIESSUM, SQRTPI, SUMX2MY2, SUMX2PY2, SUMXMY2; CEILING.PRECISE, ISO.CEILING, FLOOR.PRECISE; MMULT, MINVERSE, MDETERM, MUNIT; CONVERT, BASE, DECIMAL, the
  twelve between BIN, OCT, DEC and HEX, BITAND, BITOR, BITXOR, BITLSHIFT, BITRSHIFT, ROMAN, ARABIC; ERF, ERFC (.PRECISE); ENCODEURL (it only writes a text, nothing is sent). **Results that change, wrong in 1.6.4 without a word:**
  CEILING and FLOOR of a number that is already a multiple could go one multiple too far (`=FLOOR(10003.8,0.1)`: 10003.7; about one in three such prices with 0.1 or 0.05), ROUNDUP, ROUNDDOWN and TRUNC from about 100,000 on
  (`=ROUNDUP(262260.71,2)`: 262260.72), ROUND of a large number that ends in 5 (`=ROUND(1049765.275,2)`: 1049765.27); digits that are no whole number are cut, as in Excel; CEILING.MATH and FLOOR.MATH did not look at their mode (`=CEILING.MATH(-5.5,2,-1)`: -4, now -6) and took a significance
  below 0 as it was; CEILING and FLOOR of a number above 0 with a significance below 0 are #NUM!, FLOOR.MATH to a multiple of 0 is 0. Tests: `spreng_ref.py` 5,944 new results (60 digits, exact fractions, counting, units from
  their definitions), small ones compared by their own size; compared with LibreOffice's; `spreng_t.js` (53 hostile formulas), `sprofn_t.js` (new, in the check).
- **SpreadsheetPro: money** (plan-1.6.5 Part 17, item 7; spreng45.js). New, 17 names (298 in all): IPMT, PPMT, CUMIPMT, CUMPRINC, XNPV, XIRR, MIRR, EFFECT, NOMINAL, RRI, PDURATION, DB, DDB, SYD, VDB, DOLLARDE and
  DOLLARFR, by Microsoft's pages. **Results that change, wrong in 1.6.4 without a word:** IRR and RATE took any place where the sum was 0, also below -100 % (`=IRR({-70000,12000,15000})` was -138.5 %, now -44.4 %;
  `=RATE(12,-1000,1000)` was -191.5 %, now 100.0 %), gave #NUM! for a large loss (`=IRR({-100,10})`, now -90 %), and IRR of zeros alone gave 10 % (now #NUM!). They look for the nearest change of sign where Newton's way
  fails. A payment type other than 0 and 1 counts as 1; NPV at -100 % is #DIV/0!; a result too large for a number is #NUM!. Tests: `spreng_ref.py` 2,116 new results (loans and depreciation step by step in exact
  fractions, rates by halving with 60 digits, Microsoft's examples), compared with LibreOffice's; `spreng_t.js` (39 hostile formulas), `sprofm_t.js` (new, in the check).
- **SpreadsheetPro: trends, statistics, distributions and tests** (plan-1.6.5 Part 17, item 6; spreng45.js). New, 66 names (281 in all): FORECAST.LINEAR, TREND, GROWTH, LINEST, LOGEST, SLOPE,
  INTERCEPT, RSQ, STEYX, PEARSON, COVARIANCE.P and .S; FREQUENCY, MODE.MULT, GEOMEAN, HARMEAN, TRIMMEAN, AVEDEV, DEVSQ, SKEW, SKEW.P, KURT, STANDARDIZE, PERCENTRANK (.INC, .EXC), PERCENTILE.EXC, QUARTILE.EXC,
  STDEVA, STDEVPA, VARA, VARPA; NORM.*, T.*, BINOM.DIST, POISSON.DIST, EXPON.DIST, CHISQ.TEST, F.TEST, T.TEST, Z.TEST, CONFIDENCE.NORM and .T, with their older names (NORMDIST, TTEST…). LINEST takes several
  columns and gives its five rows of statistics. **Results that change, to Excel's:** MODE of a list with several most common values gives the one that stands first in the list; CORREL gives the error of
  a cell that has one, where it was passed over, and works on whole columns of unequal length; AVERAGEA, MINA and MAXA count an empty text (`=""`) as 0. Tests: `spreng_ref.py` 3,025 new results (exact
  fractions, scipy, Microsoft's examples), compared with LibreOffice's; `spreng_t.js` (34 hostile formulas), `sprofr_t.js` (new, in the check).
- **SpreadsheetPro: lists taken apart and put together** (plan-1.6.5 Part 17, item 5; spreng45.js). New: TEXTSPLIT, TEXTBEFORE, TEXTAFTER, VSTACK, HSTACK,
  TAKE, DROP, CHOOSECOLS, CHOOSEROWS, TOCOL, TOROW, WRAPROWS, WRAPCOLS and EXPAND (215 names), by Microsoft's page for each. TAKE and DROP of cells on a sheet give a range, so
  COUNTIF and SUBTOTAL work on them. TEXTBEFORE and TEXTAFTER work through a list of texts; TEXTSPLIT of a list gives the first piece of each, as Excel. Of two marks that begin
  at one place the longer is meant (", " before ","). Whole columns are read as far as they are used; a result past the limit there was is `#NUM!`. An Excel file with them opens worked out
  and is saved with its marks. Tests: `spreng_ref.py` 2,552 new results, `spreng_t.js` (30 hostile formulas), `sprofp_t.js` (new, in the check).
- **SpreadsheetPro: LET, LAMBDA and functions of the workbook's own** (plan-1.6.5 Part 17, item 4; spreng45.js). New: LET, LAMBDA, MAP, REDUCE, SCAN,
  BYROW, BYCOL, MAKEARRAY and ISOMITTED (201 names). A LAMBDA is called where it stands, `LAMBDA(x,x+1)(5)`, by a name LET gives it, or by a name in Tools ›
  Names, which takes a formula now; it may call itself. `BYROW(A2:C9,SUM)` works as well. The parser tells the names from cells and functions, so nothing else in the engine
  can take one for the other. Limits: a formula's work as before (`#NUM!` past it), 400 calls deep, a text of 32,767 characters. A formula that is not taken says why
  ("X1 is a cell, so it cannot be a name in LET"). While typing, the formula's own names are offered first. In `.xlsx`: Excel's marks `_xlpm.`, `_xlop.` and
  `_xleta.`, both ways. **Found on the way, in 1.6.4 stable too:** a column where each row reads the one below showed `#VALUE!` from between 1,000 and 3,000 rows on
  (the engine went one cell deeper for each row until the browser had no room); it is worked out from its last row now, 20,000 rows in about 0.1 s. **And a wrong number without a word:** a name went on reading its
  old cells after a row or column was put in or taken out (`=SUM(QTY)` left out the last one), until the file was opened again; a name that is a formula, after its sheet was renamed, too. `confine164_t.sh` 1 was red for four of SpreadsheetPro's calls: reviewed, they read parts of
  the opened file and ask rudolfd nothing. Tests: `spreng_ref.py` 682 new results, `spreng_t.js`, `sprofl_t.js` (new, in the check).
- **File Explorer's sidebar** (plan-1.6.5 Part 18, item 2; desktop/xside165.js). Places only: Import a folder…, the export (Copy out to… on an installed
  Rudolf OS) and Add a cloud… are in the toolbar's ⋯ and the right-click menus, the Trash is This computer's last row, and why no disc drive is seen is
  the hover text of Drives' heading (devplug's words, as before) and a line in Help. A heading folds its section (`bd95xside:ID`). ▸ opens a place's
  folders under it, read only then: the home's from the page's own tree, a drive's, a share's, a phone's or a cloud's by fs/list, one level, again at most
  every 10 s (60 s for a phone or a cloud); 200 at most, then a line that opens the folder. Favourites is there before one is made, and takes a folder or a
  file dragged to it or to the sidebar's empty end. One tree for the keyboard and a screen reader, one stop for Tab. **Found with it:** a menu of an app's
  on the native desktop kept its first 24 lines and dropped the rest without a word (Folder properties, in the Desktop folder once a column had been sized): 40
  now (rudolf-native.c CMMAX). xside165_t.js 43/43 (0/5 on main), xside165_ci.py 33/33 (Lite), native/xside165_t.js 34/34 (0.10 % of the pixels).
- New: install from the archive (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 12; 1.6.3 Part 26 item 4; `desktop/arcinst165.js`,
  called by `apps25a.js` archiveApp and `dlzip61.js` dlZipWin). An archive holding an installer showed it as one file among the others. Now
  both of Archive Manager's windows name what installs above the list (.RAPP, .DEB, .MSI, a .EXE named as an installer or the archive's only
  one, .AppImage, .bin, .run, .APK, .flatpakref; shallowest first, four shown and the rest counted) with Install…: a .RAPP is read from the
  archive (at most 8 MB; on the disk through dl/zip entry=) and given to rappInstall, nothing written, and named as an update of an app
  installed already (both versions) or as the same version; any other kind is extracted alone (the page's arcPlace, or dl/unzip with that
  one name, checked by the antivirus) and opened with the installation wizard (install56.js installWizard, whose wzDiskPath is told the
  file's name on the disk when rudolfd put it outside the page's files); one the antivirus kept back is never opened. install.sh and a
  .desktop launcher are named but not run (rudolfd runs .bin and .run only). `dlZipExtract` returns where it put the files; archiveApp's
  extract returns its folder. Tests: `arcinst165_t.js` (Chromium) 21/21, on main its steps stop at 4 with 0 of 3 passing;
  `arcinst165_ci.py` (Lite) 22/22; in `dlzip-check.yml`.
- New: the archive window's small things (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 13; `desktop/arctree165.js`, called by
  `apps25a.js` archiveApp and `dlzip61.js` dlZipWin). Archive Manager listed an archive as flat paths ("sub/two.txt") in the archive's own
  order, with no sort, filter, Select all or count; the page's window had Extract selected and Preview on with nothing ticked, Add a file…
  and New archive took one file, nothing could be taken out, and neither window gave the totals. Now both windows draw one list: folders as
  a tree (▾/▸; a folder only implied by a path is drawn too; open when every row can be drawn, else folded; 3,000 rows drawn at most and the
  rest said), folders first, sorted by Name or Size from their headings, a filter (Escape clears it), Select all/none of what it shows, a
  folder's tick for all in it (partly ticked shown), the ticked count and size, Enter extracts what is ticked, a double-click previews. In
  the page's window Extract selected, Preview and Remove are off until it fits; Add files… and New archive from files… take several files
  and folders (File Explorer's chooser, multiple); a name already there is asked about once for all (Replace, Keep both, Cancel; the old
  ones go only once the new ones are read and fit); Remove asks, then writes the ZIP without the ticked files. The title: "Archive Manager -
  NAME (packed, unpacked)". A name the disk's window cannot send (a control character) has no tick. Names stay text (textContent; data-
  attributes). The tests that read the list read a row's whole name from its data-path now. arctree165_t.js 26/26 (1 of 24 on main, its
  steps stopping at 3), arctree165_ci.py (Lite) 27/27; in dlzip-check.
- **File Explorer's toolbar** (plan-1.6.5 Part 18, item 3; desktop/xbar165.js). What cannot act is greyed (aria-disabled), by what is selected, copied and
  undoable and by the place, and says why when pressed. One line at every width: the words go a group at a time, then the last buttons into the ⋯ menu,
  the sorting and the view as its rows; nothing wraps or is cut off, in every language. On an installed Rudolf OS Upload and Download are Copy in
  from… and Copy out to…, in ⋯ and the right-click menu; the browser-only version keeps both. One stop for Tab, the arrows go along it. Copy out to… and
  "Export selection to a folder…" (hostExport) take a free name where one is there already (the old file was written over without a word) and keep a name's
  letters. xbar165_t.js 41/41, xbar165_ci.py 29/29 (Lite), native/xbar165_t.js 31/31 (0.57 and 0.35 % of the pixels).
- **GitHub's checks of a pull request stop the moment it is merged or closed** (the owner, 2026-12-27; closedruns.py, 192 workflows). The
  clean-up there was waited for a runner behind the 700 runs it was to cancel. Each check now also starts on `closed` in its earlier
  runs' concurrency group with every job skipped, which ends them and takes no runner. A pull request made from main no longer cancels
  main's own checks when it closes. closedruns165_t.py.
- **Names in any script in a ZIP on the disk** (the owner, 2026-12-27; busybox.config, arcone165.js arcShown). BusyBox's unzip wrote "?" for
  every character past U+02FF, so dlzip.sh had no name to preview or extract by. CONFIG_LAST_SUPPORTED_WCHAR=0 (no limit),
  CONFIG_UNICODE_WIDE_WCHARS=y (Chinese, Japanese and Korean letters, emoji) and CONFIG_UNICODE_COMBINING_WCHARS=y (marks apart from
  their letters: every name a Mac writes, Thai, Hindi): BusyBox 4 KB larger; `ls` and the others show such names too. Characters that
  turn the reading direction came through as "?" before; Archive Manager now draws a mark for them (both windows, the preview). Still
  "?": names an old program wrote in its own code page (Shift-JIS, GBK) without saying which. dlzip161_t.sh takes a build's own BusyBox
  (BBOX=, BBOX_OURS=1), and dlzip-check builds it; arcone165 steps 17 and 18, on Chromium and Lite.
- **Extract selected says what it could not extract, and Cancel stops it** (the review of #1606; plan-1.6.5 Part 16, item 2; dlzip.sh). A file
  chosen that did not come out (a name unzip lists otherwise than it writes, as BusyBox's does with names past Latin letters: "???.txt")
  was left out without a word while the window said it was done: now "left N", which the window's summary counts. Cancel during a choice
  of more than 200 files let every unzip still to come run to its end first (10.5 s for 5,000 files; now 35 ms). A preview that read
  nothing of a file that holds something showed an empty text; it is an error now. A name an archive holds twice counts with its larger
  size (it was refused as "larger than it says"). 5,000 files chosen take 1.9 s, not 11.3. dlzip161_t.sh 151/151, 12 of them new
  (143/151 with the script before). Still open: names past Latin letters are listed as "???" by Rudolf OS's BusyBox (busybox.config:
  CONFIG_LAST_SUPPORTED_WCHAR=767), so such a file can be extracted only with the whole archive.
- **A Linux or Windows program's icon is only ever a picture** (plan-1.6.5 Part 18, item 1 j; rudolfd.c deb_icon_open). A link in the icons' folders is followed
  only to another icon, or to a picture of the account's own, and never to a file kept locked; the old download/NAME request follows no link. Icon themes
  work as before, Debian in the encrypted folder too. iconlink165_t.sh 19/19.
  (143/151 with the script before). (Names past Latin letters listed as "???": mended since, above.)
- **A file of passwords or keys dragged from a Linux app onto the native desktop is not copied there** (plan-1.6.5 Part 18, item 1 i; rudolfd-drop.inc). It is
  one of the names File Explorer shows with a lock, and the desktop says so; every other file is dropped as before. drop161_t.sh 23/23.
- New: one window for every archive, and one file out of a big one (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 11; `desktop/arcone165.js`,
  called by `dlzip61.js` dlZipWin and `apps25a.js` archiveApp). Archive Manager's window for an archive kept on the disk had Extract here and
  Extract to… only (no ticks, no Extract selected, no preview, no Open…), so a big archive could only be extracted whole; the page's window had no
  preview. Now the disk's window ticks files (Extract selected and Preview off until one is ticked; a damaged archive keeps both off), and has
  Open…; both windows preview one file the same way (text, its first 1 MB; PNG, JPEG, GIF, WebP and BMP whole up to 8 MB; anything else "no
  preview"; names and text only ever as text). rudolfd: `GET dl/zip?...&entry=NAME&len=N` gives the first N bytes (1 MB unless said, at most
  8 MB) of one file, through `dlzip.sh cat` as the desktop user (the name behind "n:", since su took a name beginning with "-" for an option);
  `POST dl/unzip` takes the names chosen as its body, one a line (no control character, never a folder, at most 100,000), written to dlzip.sh's
  request file (line 6 "names"), never a command line. dlzip.sh compares every name whole with the archive's own (a name it does not hold, a
  folder or a pattern refuses the request), gives unzip each as its own pattern with its wildcards ([ ] * ?), backslashes and a first "-"
  escaped, 200 to one unzip, a RAR's or a 7-Zip's through rudolf-unarc's list of names; then removes from its hidden folder whatever else was
  unpacked before anything leaves it. Tests: `dlzip161_t.sh` 34 new checks with Info-ZIP's unzip and BusyBox's, 139/139 (107/139 on main);
  `dlzip161api_t.sh` 62 to 68, 70/70 (64/70 on main, where names were ignored and the whole archive extracted); `arcone165_t.js` (Chromium)
  18/18 (1/5 on main, its steps stopping at the third), `arcone165_ci.py` (Lite, WebKitGTK) 19/19; in `dlzip-check.yml`. Not done here: the
  page's window has no Extract to… and the disk's no Add (adding to an archive kept on the disk), a RAR's or a 7-Zip's file is previewed
  only once extracted, and Extract selected ticks files only (a folder's row has no tick).
- **1.6.4's repair** (`iso/stable-fix/1.6.4/`; since 2026-12-28 also the desktop's icons and Debian's ended processes (#1638), the hidden files of a folder renamed or moved (#1580), and a name that is there already when files are uploaded or exported): six mends of this version put onto 1.6.4's own source: the native lock screen (#1595), the files lost in copies and moves
  (#1603), safe graphics (#1598), Install beside another system (#1601), Native's Settings after Reset to defaults (#1599), and a program's icon (#1611, with 1.6.5's list of locked names for that request alone). `stablefix.sh` makes the page itself, from the
  repaired source, after it has shown that the version's own page comes out byte for byte; a patch that brings a built page is refused.
- **Passwords and keys in a home stay locked for every request of the desktop's to the account's folder** (plan-1.6.5 Part 18, item 1 h; rudolfd-home.inc,
  rudolfd-fsuser.inc). The names File Explorer shows with a lock (.ssh, .gnupg, the keyring's files and the rest of that one list) are now refused by the
  older home/... requests as well, and the folders above them are not moved, copied or deleted; a list names them and says nothing more. What the desktop
  itself keeps in the home (.rudolf, the Trash, a large file while it is written) works as before, and an ordinary folder with such a file inside goes with
  it. The antivirus's look at files brought in from an old computer says in the security log how many of them it could not read for this reason. Also: a hidden
  file that changed on its way to the Trash and could not go back keeps its record there. homelock165_t.sh 33/33, homelock165_page.sh 13/13.
- **Install beside another system no longer refuses its own download** (plan-1.6.5 Part 9, item 4; found by liveinst165-check.yml's qemu job, the
  first check to do such an installation with nothing stood in): besideinst.sh keeps the release in /persist/os/stickdl, and
  `bootfiles.sh verify`, which checks its boot image, did not have that place among the ones it takes images from, so every installation
  beside another system ended in "Its boot image was refused: . Nothing was written." (16), since 1.6.3. The place is in the list now; what is
  checked (the signed release list, Secure Boot, each start-up file's signature) is as it was. The reason was thrown away too, and is said now.
  besideinst163_t.sh runs that check itself on the path besideinst.sh uses (13 to 15), and liveinst165_q.py puts this tree's scripts in place.
- **A stable release can be repaired while the next version is in progress.** The release workflow's new `fix` builds stable's own source
  with the patches of `iso/stable-fix/VERSION` that are on `main` (`iso/systools/stablefix.sh`), on top of the stable release: its kernel and
  Chromium stay. The release goes on a list of its own to be tested, and is promoted from there; the betas are not touched. A patch may not
  change what signs, builds or starts the system. `iso/qt/host/stablefix165_t.sh` takes each check out in turn (`stablefix-check.yml`).
- **The native desktop's lock screen stays over everything and keeps the keyboard** (plan-1.6.5 Part 11, docs/compositor-1.6.5.md's first pull request; iso/sys/rudolf-native.c,
  lock_on and what follows it). While the lock screen or the sign-in screen is up, a program's window that opens is made out of sight and given no keyboard (wm_manage, wm_focus,
  _NET_ACTIVE_WINDOW, a frame shown any other way), and comes to the front once unlocked; a page's dialog waits too; a menu's kind of window, which no window manager is asked about, is
  put under the lock screen as X tells of it (3 to 4 ms in the test) and the keyboard taken back from it. Started again, the desktop shows no window until it knows the session is not
  locked. The lock screen is drawn before sleep is asked for, and the other monitors are covered with it, not up to half a second later. In 1.6.4 and before, a window that opened
  while locked took the keyboard, and the password with it. Tests: lock165_t.sh (21 checks; lock165_out.py takes the guards out), lock165-check.yml.
- Fixed: a ZIP protected by a password is said as such (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 10, its first half). In the page JSZip refuses one whole, so Archive Manager said "This archive could not be read." and File Explorer's Extract here "This ZIP file could not be read."; on the disk BusyBox's unzip stops at the first encrypted entry, so `dlzip.sh list` gave "not a ZIP, or damaged" or a list cut short, and Info-ZIP's listed it whole and failed only at Extract. Now bit 0 of each entry's flags is read from the central directory (ZIP64's too, and behind other bytes as a self-extracting ZIP is): in the page by `desktop/ziplock165.js` zipLocked (Archive Manager still lists the names and sizes, as text; Extract all, Extract selected and Extract here say it and write nothing), on the disk by `dlzip.sh` zlocked, as the desktop user, through dd and od with one entry's 46 bytes held at a time (a ZIP64 of 70,000 entries in about 0.9 s), before the list and again before unpacking. The sentence, the same on both: "This archive is protected by a password. Rudolf OS cannot open password-protected ZIP files yet." (with "(N of its M files)" when only some are); rudolfd passes it on as it does RAR's (no change to rudolfd). New: `ziplock165_t.js` (Chromium) and `ziplock165_ci.py` (Lite), the steps of `ziplock165_steps.js`; `dlzip161_t.sh` (both unzips) and `dlzip161api_t.sh` 5b; all in `dlzip-check.yml`. The password itself (the item's second half) needs a reader that decrypts, which BusyBox's unzip is not: see the plan.
- **Updates in the setup** (plan-1.6.5 Part 9, item 7; desktop/oobe65.js, desktop/sysupd25.js). A step after "Protect your account": Download security
  updates automatically (on) and Get beta versions (off), shown as rudolfd's sys/status has them. Both are asked and sent by Settings' own code, now
  two functions that Settings and the step share (sysuSetAuto, sysuSetBeta): the administrator's prompt, then sys/set with rudolfd's one-time
  permission or sys/beta with the name and password rudolfd checks itself. No new request; the channels, their addresses and the signature checks are
  as they were. After a change of the channel the updates are checked at once, as in Settings. A page with no rudolfd has no such step; a system that takes
  no updates says so in place of the boxes. The updates' page test of 1.5.7 (updsafe57_t.js) runs whole again: its stand-in's name was taken by a later part of the page.
- **"Home, with hidden" is no longer in File Explorer's sidebar, and links are shown with the hidden files** (plan-1.6.5 Part 18, item 1 d, the last;
  desktop/hid165.js, winec165.js). That place was also the only one that showed a link with an ordinary name: rudolfd's home/list leaves every link out,
  so the page's tree has none. With Show hidden files on, a folder of the home now lists them too, dimmed, with 🔗 and where each leads; one that leads
  nowhere, or to what is secret or another account's, and a pipe or socket, are marked ⛔ and say why. A link opened is the place it leads to, as itself: a
  folder of the home, a hidden one, or (elsewhere) one to look at. It is copied as what it leads to, is not renamed or moved, and in the Trash goes the link
  alone, which the question says. rudolfd: fs/list with all=1 says "to" for a link into a place the account may read; nothing new can be read or changed.
  Without all=1 the answer is as before, and folders of the home that are not hidden are no longer asked for with it. Also: a hidden folder is moved, trashed
  or put back only when the folder looked through is the very one found, and what arrived is looked at again in the Trash too; a program that changed
  the name and changed it back at the right moment could have had another folder looked through (seen once in this task's own race test; now tried at
  that very moment, fixtures/abaswap.c). fshid165_t.sh 62/62, hid165_t.js 46/46,
  Lite 43/43, Native 45/45 (0.18 % from Chromium's picture), winec165_t.js 18/18.
- **File Explorer's address as buttons** (plan-1.6.5 Part 18, item 5 a; desktop/xpath165.js). Home › Documents › Taxes: a name goes there, the › after it lists the
  folders in it with the one on the way ticked (only the rows in view are made: 20,001 folders open in 64 ms), "…" holds the first ones when they do not fit. On a
  drive, a share, a phone and a cloud, in hidden folders, Recent and a chooser too; C: is the first button where there still is one. The empty rest of the bar,
  Ctrl+L, Alt+D and F4 are the text box of before; after Enter the list has the keyboard (it stayed in the box). A right click copies or edits the address. By the
  keyboard: one stop for Tab, the arrows along the buttons, Down for the list, letters in it. Mended with it: what was being typed in the address was put back to
  the old address whenever another window changed a file. A folder's own name is never translated in it. xpath165_t.js 41/41, Lite 34/34, Native 36/36 (0.23 % from
  Chromium's picture), in xfer-check.yml.
- Changed: **On the Native desktop, dragging a window is smoother while other programs keep the computer busy**: what is behind the window is drawn again sooner. The other programs lose next to nothing.
- **The graphics cards' own nodes are everybody's only while Xorg drives the card** (plan-1.6.5 Part 8; `rudolf-display --cards`, `session`, `90-rudolf.rules`). On the
  software display `/dev/dri/card*` is root's alone, as `/dev/fb0` is; the render nodes stay everybody's, and on the graphics card nothing changes. When Xorg ends by
  itself, a program that still has the card open is ended, and the health log says so if it had taken the card over. `cardnode165_t.sh`; `wm165_t.py`'s part "cards". With it, the X server without root's
  numbers (docs/xorg-rootless-1.6.5.md, section 5) and the owner's decision: built after Parts 6 and 11.
- **The desktop before background work** (plan-1.6.5 Part 6, item 6; `/usr/lib/rudolf/desktop-first`, `session`, `desktop-priority`): the desktop's engine and all it
  starts, the X server and rudolf-display run at priority -5; what rudolfd starts (Linux and Windows apps, games, updates) stays at 0. Nothing is
  real-time, and nobody but root can take it. In QEMU with four programs computing, the desktop behind a dragged window is drawn again in 5 to 7 ms instead of 8 to 12
  (two machines, every turn); slow letters and Start menus come sooner in most turns, not in all; the programs do 1 % less at most. Task Manager opened with Ctrl+Alt+Del still goes to -10, and back to -5. `preempt=full` was measured beside it and left out: no
  gain. `first165_t.sh`; `lag165_q.py`'s part "first" starts the release and the same with these files in turns; `docs/latency-1.6.5.md`.
- **The software display was black on Chromium and Lite; the X server without root, looked into** (plan-1.6.5 Part 8, item 3; task WM). `rudolf-display` draws Xvfb's
  picture through the X screen's colour ramps (since 1.6.0, for Native's Night light); Xvfb leaves them unset, all 0 in QEMU, and nobody sets them on Chromium and Lite. Ramps
  no screen can have are now taken for plain. `softpic165_t.sh`; `wm165_t.py` looks at the screen itself, at the start and after Xorg ended. Item 3's
  write-up is docs/xorg-rootless-1.6.5.md: Xorg runs as an ordinary user with one capability in QEMU; not built, the owner decides. Its trial
  (`xorgless165_t.py`, `xorg165-check.yml`) is in no release. The fence's two open gates (item 2) are met.

- Fixed: **On the Native desktop, Settings no longer goes blank after Reset to defaults or Revert**, or after the mouse's Restore defaults. The settings were changed, but the page was empty until another was opened.
- **"Use the desktop's compositor", its row in Settings, before there is a compositor** (plan-1.6.5 Part 11, item 4, step 3; task CS). Not shown:
  while `COMP_CORE` (`iso/sys/compswitch.h`) is 0, nothing of it is in rudolf-settings or rudolf-native, byte for byte. Built on
  Native's Display Properties (`iso/sys/apps/settings_comp.c`), in nine languages: on or off at once, how it stands in plain words, and after a
  failure why, when it is tried again, and Try again. `comp_look()` tells Settings without counting a start or a failure. rudolfd's
  desktop/settings gives the native shell the choice (`compos`), which its list of names left out. Found by its test: a Settings page shown again lost its name (`set_page()` gave out the
  buffer `show_now()` writes to), so an empty page came instead. compsw165-check.yml.
- **The compositor's switch, and what happens when it fails, before there is a compositor** (plan-1.6.5 Part 11, item 4; task CS). Nothing of it is
  in use: `COMP_CORE` in `iso/sys/compswitch.h` is 0, and rudolf-native is the same program byte for byte as without it. The design is in the plan:
  the order of the switches (`rudolf.nocomp`, `/persist/etc/rudolf-nocomp`, the account's setting `compos`, off by itself after a failure), what a
  failure is, how long it stays off and how the person is told. `compswitch.h`: `comp_wanted()`, `comp_started()`, `comp_ok()`, `comp_failed()`, and
  the state in the desktop user's `~/.rudolf-comp`. `compguard.h`: the compositor in a process of its own with a keeper that sees a crash, a hang, a
  black screen or too much memory, and wakes for nothing else. `native-compsw.inc`: rudolf-native's side (the health log, the pop-up). Tried with a
  stand-in compositor that is never in a release: compsw165-check.yml.


- Fixed: scroll chaining in Settings and Personalize (the owner, 2026-12-26: "dead-space at the bottom of some pages in the settings app that the scroll and scroll-bar are not consistent with"). The window's body (`.sg`) scrolled too when the sidebar was taller than the window (821 px in 558), so the wheel past a page's end moved it up, over up to 263 px of nothing, on all 23 pages. `styles25.css` had the right rule since V25, but `base_v24.html`'s own stands further down and won. Now the sidebar and the page each scroll on their own, on Chromium and Lite (`settings25.js` widens the sidebar by its scroll bar and keeps the chosen page in view) and on Native (`settings.c`: `SIDEB`, `SEDGE`). A native scroll bar that is not needed is hidden (`rudolf-ui.c`: it still took one pixel, a light line). Of the 25 apps opened to look for it, no other has the fault. Tests: `setscroll165_t.js`, `settings_t.js` 2b.
- **Hidden files where they are** (plan-1.6.5 Part 18, item 1 a, b, c and e; desktop/hid165.js). Show hidden files (the right-click menu of an empty place,
  Ctrl+H; off at first, kept for each account) lists the names that begin with a dot in every folder of the home, dimmed, in their place in the order,
  in every view; what is secret has the lock and says why. They are asked for one folder at a time (fs/list with all=1) and never enter the page's own
  tree, so nothing that saves or compares the home can touch one. A hidden folder opens as a place of the disk; an address such as Home/.config works.
  Rename, move (cut and paste, a drag) and Move to Trash ask first, by the program's name when it is known, and have Undo; rudolfd (hid=1) decides what stays
  where it is, and its reason is shown before any question. Onto a drive a first dot becomes _. Everywhere finds them only while they are shown:
  rudolfd's fs/search takes all=1, in the account's own home alone. The Trash lists the account's hidden files, not the secret ones. With 100,000 hidden files
  the sign-in and the page's memory do not change. hid165_t.js 38/38, Lite 35/35, Native 37/37 (0.18 % from Chromium's picture), fshid165_t.sh 54/54.
- **The native desktop's own compositor, designed** (plan-1.6.5 Part 11; docs/compositor-1.6.5.md). No program is changed. How the windows are to be put together on the screen (a thread
  and a connection of its own, only what can be seen painted, full-screen windows drawn straight, only the shell's own windows painted while locked), what each choice measured, the
  threats, the order of the pull requests and their tests.
- **The compositor's pictures: what Native's Fade and Zoom, shadows, pop-up switches, full-screen and lock screen must match** (plan-1.6.5 Part 11, item 2; `iso/qt/native/comppics165_t.js`, `comppics165_an.py`, `comp165_clock.c`; the workflow YAML `.github/workflows/comppics165-check.yml`, already in main after #1609, is in this pull request's body for the owner to add or update, since the push token has no workflow scope). At 1920x1080 and 1366x768, light and dark: Chromium's held Fade and Zoom pictures at 0, 10, 25, 50, 75, 90 and 100 % (kinds c2c, s2s, max, res, min, cls, smo, smc, pop, ctx) with the worst difference between three runs, and a 60 fps recording per kind for pace (frames that change, longest stop, whole length) with the spread over five runs; shadows and see-through text at rest; a pop-up replaced by another (volume, network, clock; one right-click menu after another) with every frame examined; and Native only: Print Screen's saved picture against the screen, a full-screen window covering everything while it opens and closes, and the lock screen drawn with windows, menu and toast open. Native is compared with `same_t.js` tolerance (32, anti-aliased edges) and the 2 % limit, never looser; states are PASS, FAIL and WAITS ("waits for the compositor"), `COMP165=1` forbids WAITS, a listed still or other case that passes says "passes now, take it off the list" and fails the run (a listed pace kind always waits: its single Native recording varies by a frame or two run to run, so a recording inside the rule is printed as "matches this run" but does not fail the run), and a passing case that stops passing fails. Four jobs keep their pictures 7 days. Now: Chromium's pace is steady; Native still waits on the listed Fade and Zoom stills and pace cases (no compositor), three text-moved shadow/see-through cases, both pop-up cases (partial draws; right-click menu closing in the shadow margin), and full-screen closing; Print Screen and lock pass. Native stills each start a fresh Native and pace uses one Native for the whole suite; the pace rule passes a kind only when its changed frames are within 2 frames of Chromium's mean, its whole length is within 50 ms (three frames of the 60 fps recording) of Chromium's mean and its longest stop is no longer than Chromium's worst + 1 frame, so a short transition far below Chromium's length and a stop of several frames do not pass as noise. The kinds that differ in every environment (`fade/cls`, `fade/max`, `fade/s2s`, `zoom/max`, `zoom/s2s`) wait in `WAIT_PACE_BASE`; the short, genuinely variable kinds (the menus, the pop-up, the cross-fades and the restores) wait in `WAIT_PACE_ENV` for the screens and themes where each differs, and a listed pace kind waits even when one recording falls inside the rule. In the workflow the four environments run, and the failure demonstrations (a picture shifted 4 px, a frame cut in two, a pace recording held still, the lock screen one frame late) fail.
- **File Explorer by the keyboard** (plan-1.6.5 Part 18, item 5 b, c and d; plan-1.6.4 track A2 item 14; desktop/xkeys165.js). Every redraw replaced the
  list and dropped the keyboard with it, so after a window, a folder or a tab was opened no key did anything until a click; the part that had it (the
  list, or the places at the left) has it again after every redraw, a question, a menu, a name typed, and when the window is brought to the front. New keys: Home, End, Page Up and Page Down;
  Shift with these and the arrows for a range from where it began, Ctrl+Shift to add one; Ctrl to move without choosing, Ctrl+Space to choose or let
  go, Escape to let go of all; Left and Right in the icon views, where Up and Down go by a row; a name's first letters, typed within a second of each
  other; Ctrl+L, Alt+D and F4 (the address), Ctrl+Tab and Ctrl+Shift+Tab, F6 (the places and back; Shift+F6 on to the desktop and the taskbar, F6's work
  before), Ctrl+Shift+N. The same in the home, Recent, a search, a drive (which had only Up and Down) and a chooser (none that changes a file). A
  screen reader is told the row the keys are at, whether it is chosen, and its number; rows are no longer Tab stops one by one. Going up, the keys are
  at the folder that was left. Help lists them. xkeys165_t.js 53/53, Lite 46/46, Native 48/48 (0.10 % from Chromium's picture), in xfer-check.yml.

- Fixed: every archive goes to Archive Manager (plan-1.6.5 Part 16, item 2; plan-1.6.4 track A2 item 9; `desktop/arcfmt165.js`, called by `files25.js` openPath and Open with, `dl27.js` dlOpen and `apps25a.js` archiveApp): a .TAR had opened in Notepad as its bytes, and so had .TAR.GZ, .TGZ, .GZ, .TAR.XZ, .BZ2, .ZST, and .RAR and .7Z without rudolfd. TAR.GZ, TGZ and GZ are read in the page by the browser's own `DecompressionStream('gzip')`, stopped with nothing kept past the 64 MB a page may unpack, then by the TAR reader (`..` refused, links left out); a .GZ that holds a TAR is that TAR, any other .GZ one file that Extract puts beside it under a free name. A gzip of two members, or with zeros after its end, is read as gunzip reads it (each member's end tried at most at 16 places, the work bounded, so an archive made to be tried at thousands of places is "damaged" at once). TAR.XZ, XZ, BZ2, ZST, LZMA and LZ are said, with the installed Linux app that opens them offered. `iso/qt/shell2/arcformats165_t.js` (Chromium, 30/30; 1/26 before) and `iso/qt/webkit/arcformats165_ci.py` (Lite, the same steps, 30/30), in `dlzip-check.yml`.
- Fixed: a folder of the home that was opened, then renamed, moved or put in the Trash is renamed on the disk, whole (`desktop/home56.js`: `hdAt`, the `mv` step), so names with a dot and links go with it. The page made it anew from what it knows and took the old one away (into `.Recovered`, kept 7 days; for one in the Trash holding only small files, deleted). A folder in the Trash is in `.Trash` whole and comes back whole, also after signing in again. A folder merged into another by a move (`desktop/xsame165.js`) is taken away only when the disk says that nothing is left in it; otherwise it stays, and that is said. Copying a folder still leaves out what File Explorer does not show. Tests: `hidkeep165_t.js` (25; 8 of them pass on the page as it was), `homeapi_t.sh` 11b.
- **Connected services, the shared sign-in's screens** (plan-1.6.5 Part 14, item 1b, step 4 of 4; `desktop/signin165.js`, `iso/sys/rudolfd-oauth.inc`, `rudolfd-oauth-keep.inc`,
  `rudolf-oauth.c`, `iso/sys/apps/settings_usr.c`, `iso/shell/shell.js`, `iso/sys/rudolf-webkit.c`). A window that connects and disconnects Google, Microsoft and Dropbox accounts, says what each
  permission allows and asks "Is this your account?", in nine languages, with the pages Oracle shows at its end in the desktop's language too. **Nobody sees it yet:** nothing in Rudolf OS uses a sign-in, so
  Settings has no row for it and rudolfd refuses to begin one (`OAUTH_OFFER`, empty) until the cloud drives or Dasher do. Oracle's password manager does not read the page of a service during such a sign-in.
  Tests: `oauth165_t.sh` (91; 17 on the engines), `signin165_t.js` on Chromium, Lite and Native, `settings_t.sh oas-checklist`.
- **"Use my own ID" for the shared sign-in** (plan-1.6.5 Part 14, item 1b, step 3 of 4; `desktop/ownid165.js`, `iso/sys/rudolfd-oauth-keep.inc`,
  `rudolfd-oauth.inc`). An ID a person registered with Google, Microsoft or Dropbox themselves, with a guide for each in nine languages; kept sealed in
  the account's keyring, looked at as it is typed, and used before Rudolf OS's own. Nothing opens its window yet (step 4), and Rudolf OS still has no ID of its own: a
  release's build takes them from the GitHub secret `OAUTH_CLIENTS` once the owner has registered (`iso/systools/oauthids.py`). The answers of Microsoft and Dropbox come to
  `http://localhost:905` now, the only name their forms take with http. Tests: `oauth165_t.sh` (88), `ownid165_t.js` on Chromium, Lite and Native.
- **The shared sign-in to Google, Microsoft and Dropbox, its core** (plan-1.6.5 Part 14, item 1b, step 2 of 4; `iso/sys/rudolf-oauth.c`,
  `rudolfd-oauth-keep.inc`, `rudolfd-oauth.inc`). **Nothing offers it yet, and Rudolf OS has no ID of its own with any of the three: every sign-in answers
  "not registered".** OAuth 2.0 with PKCE and state: the service's page opens in Oracle, the answer comes to 127.0.0.1:905, which only root can open and only
  while a sign-in waits, to a small program of its own user (`oauth`, 961) shut in by Landlock and seccomp. The person is asked "is this you?" before anything
  is kept; the renewal token is then sealed with a key of root's and put in the account's keyring, where the account's own programs find nothing of use.
  No request of rudolfd's answers with a token: a program that needs one gets it over a socket pair root makes for it. Renewed, given back, forgotten;
  Google's other sign-ins of the same person are not ended by it. `rudolf-davfs`'s network and confinement code moved to `rudolf-netprog.h`, shared, as it
  was. Tests against stand-ins only: `oauth165_t.sh`, `oauthfuzz165_t.sh`, workflow "Shared sign-in".
- **A name that is there already: replace, skip or keep both, everywhere else** (plan-1.6.5 Part 18, item 7, the second of two; `desktop/xswap165.js`, called by
  `xfer61.js` xfRun). Between the home and a drive, a share, a phone or a cloud, between two of those, and by Upload, the same question, and folders merged. The
  new file is written beside the old one under a name of its own, its SHA-256 compared, both looked at again; the old one goes to that drive's Trash, or, where
  rudolfd says there is none, to a name of its own until the new one has the name; Undo brings back what went to a Trash. Enter keeps both where the old
  file would be gone. No request of rudolfd's is changed. A name in another case is the same name where the drive sees it so. A folder is not copied onto itself
  through a link. **Mended with it:** a folder of the home with "A.txt" and "a.txt" moved onto a drive arrived with one of them, and both originals were
  deleted; two transfers of one name into one drive's folder at the same time could go over each other. Upload onto a drive is a transfer like the others now
  (its progress, Cancel, pieces of 8 MB). Undo after a merge by a move within one drive makes the emptied folder again and puts the new files back into it. A
  drive's file opened by a double click asks nothing: its copy in Downloads gets a name of its own, as before. Tests: xswap165_t.js (62), the same steps
  against rudolfd's own code on ext4 and NTFS (xswap165_t.sh), Lite, Native.
- **Five ways a copy or a move lost files** (plan-1.6.5 Part 18, item 7 j; task FT; all in 1.6.4 too). (1) rudolfd's `fs/tree` kept 64 folders waiting to
  be looked into and left out what was in the others without a word: a folder with 100 folders in it arrived with the files of 64. It keeps as many as there
  are now and says "more" when its list (20,000 entries at most) is not whole; a copy, or a move to another drive, is refused then and says why, and the shared
  folders' sync, which took a file missing from that list for a deleted one, leaves it be. (2) A move from a drive into the home deleted the originals while
  the new files were in the page's memory alone: with the disk full, or the page gone, the file was nowhere. They go once the home has written the new ones
  (`rpWritten`), and only what was copied goes: a file put there meanwhile stays. (3) A folder "Documents" put into the home folder was written into the home's own
  Documents, over its files (DOCUMENTS in the page, Documents on the disk): a name that is there now (`hdTwin`, home56.js; asked about like any other), and the
  save puts beside what was made without asking. (4) `fs/move` and `fs/copy` looked, then renamed over whatever came meanwhile: the kernel refuses that now
  (RENAME_NOREPLACE, 409). (5) A text that is not UTF-8, or starts with a byte order mark, was changed on its way into the home, and a move deleted the
  original: the same to the byte now, and Notepad reads the older encoding instead of showing its bytes. Tests: `xlost165_t.js` (21; 5 of them pass on
  main), Lite, Native, and with rudolfd's own code answering on ext4, FAT and NTFS (`xlost165_t.sh`).
- **A name that is there already: replace, skip or keep both, within the home** (plan-1.6.5 Part 18, item 7, the first of two; `desktop/xsame165.js`). A copy or
  move within the account's own files (Paste, a drag, a tab, the sidebar, the desktop) asks once, before anything is done, when a name is taken: both
  files side by side, the newer marked, said when they are the same byte for byte; Replace, Skip, Keep both, for all; two folders are merged. The
  old file is safe at every step (the plan's 7 g): the new one is copied to `.Trash/new-…` and its SHA-256 checked, the old one is written into the Trash's
  record, renamed into the Trash, and only then does the new one take the name; if it cannot, the old one goes back. No request carries replace=1 and
  rudolfd is unchanged. Undo takes the same way back. Found on the way and mended: **Upload onto a drive** wrote over a file of that name (fs/write
  renames over it), now "a (2).txt"; **a large file dropped on a folder not read yet** went over the one there (the page took the folder for empty), now
  the folder is read first; on the native desktop a window that saved the Trash's list dropped what another window had put in it, and the
  Trash's clean-up now reads the stored list too (`home56.js` hdTrashSweep). Left for the second: drives, shares, phones, clouds, Upload's question, the native desktop's own
  Paste menu (all keep both). Tests: `xsame165_t.js` 49/49 (each step made to fail in turn, the page reloaded in each, 2,000 files merged), Lite 45/45, Native 46/46
  (the question 0.12 % from Chromium's picture), `homeapi_t.sh` 43 to 45 against the real rudolfd; in `xfer-check.yml`.
- **The plan for what File Explorer still lacks beside Mint's and Windows 11's, second part** (docs/plan-1.6.5.md Part 18, items 7 to 10; the owner,
  2026-12-26): replace, skip or keep both when a name is there already, a copy that can be paused, Open in Terminal, new files from templates. No code.
- **rudolf-display behind a fence** (plan-1.6.5 Part 8, item 2; `iso/sys/rudolf-display-fence.inc`). It is the user `rdisplay` since item 1; now, once its
  display is open and before it looks at any app's window, it also shuts itself in for good. A Landlock layer leaves it its devices, its own
  folder (plain files only), what root tells it and the backlight's switch; a seccomp list leaves it the calls its work makes, so no
  program, process, socket or network is had by whoever takes it over; memory is never made executable, and a keyboard can only be asked what it
  is, not taken or changed. What it refuses is in the health log. A kernel without one of the two: the other stands, and the health log says so; it
  is never a reason to run as root. `rudolf.confine=off` or `log` switches it, as rudolfd's own confinement. Tests: `dispuser165_t.sh` H1 to H11
  (each entry of the lists taken out in turn), `wm165_t.py` in the real system.
- **SpreadsheetPro: results that fill several cells** (plan-1.6.5 Part 17, item 3; spreng45.js). New: FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY and
  TRANSPOSE; `A1#` for the whole of a result, `@` for the one value in the formula's own row; `{1,2;3,4}` with rows; #SPILL! with what is in the way
  in the line at the bottom, and #CALC! for an empty result. Operators and functions given a list where one value is wanted work on each of its values, in any
  formula. The filled cells keep their own look, are not typed or pasted over, and follow sorting, rows and columns put in, undo, copying, charts, printing, CSV and
  lists of allowed values (`=$D$2#`). `.RSHEET` holds the formula alone; `.xlsx` is written and read as Excel stores such formulas, and array formulas
  entered with Ctrl+Shift+Enter are worked out too (`.ods` as well). A formula saved before this keeps its value: `@` is put where it took one value of a
  list. Also mended: `=TRUE()` and `=FALSE()` were #VALUE!, XOR did not look through a range, and an error Excel has no older word for (#CIRCULAR!) was written
  into `.xlsx` as it stands; it is #VALUE! there now. New tests: `sprofa_t.js`, 710 results in `spreng_ref.py`.
- **SpreadsheetPro: links in cells, and HYPERLINK** (plan-1.6.5 Part 17, item 2b; desktop/spxh65.js). Links in an `.xlsx`'s cells were lost when the file was
  saved (in 1.6.4 stable without a word). Now they are read, shown, kept through copying, filling, sorting, undo and `.RSHEET`, changed and removed, and
  written back; a link to a place follows rows put in and a sheet's new name. A click on a link's text opens it: a web address in Oracle, an email address in
  the email window, a place in the workbook, a document beside it after a question. The address is always shown, whatever the ScreenTip says. An address that
  a formula makes from other cells is asked about once for each site, since it can carry what they hold. Other schemes, other computers, programs and
  addresses with characters that do not show are refused; nothing is opened or asked for without a click. Tests: `sprofh_t.js` 54 (new; openpyxl and
  LibreOffice read the saved file as the first), `spreng_ref_t.js` 3,334 (3,315), LibreOffice agrees with all 19 new results.
- **SpreadsheetPro: totals of the rows in view, 17 functions, and formulas that gave a wrong number** (plan-1.6.5 Part 17, item 2a). New: SUBTOTAL,
  AGGREGATE, LOOKUP, XMATCH, ISNONTEXT, ISFORMULA, FORMULATEXT, TIMEVALUE, YEARFRAC, DAYS360, ISOWEEKNUM, NUMBERVALUE, UNICHAR, UNICODE, RANK.AVG,
  NETWORKDAYS.INTL and WORKDAY.INTL; Σ writes SUBTOTAL when a filter hides rows of the list, and the line below the sheet adds up the rows in view.
  Mended, all in 1.6.4 stable too: SUMPRODUCT((A1:A3="x")*B1:B3) used one row alone (SUMPRODUCT, AGGREGATE and LOOKUP now go through the lists
  value by value); MATCH and VLOOKUP stopped at an empty cell below a sorted list; SUM(B:B) did not move with its column, nor when copied;
  SUM(A1:A9) became #REF! when its first or last row was taken out; a filter's choice stayed behind when a column was put in; COUNTIF's * matched
  numbers and empty cells; ISNUMBER, ISTEXT and the like gave an error's own error instead of FALSE; COUNTA left out a formula's empty text; PRODUCT of nothing was 1;
  WEEKNUM's and WEEKDAY's second value; 30 February taken for a date; "6:00 PM" not read as a time. WORKDAY, NETWORKDAYS, FACT and texts with many stars
  could hang the window: bounded, as is every list formula. Tests: `spreng_ref_t.js` 3,315 (1,428), `spreng_t.js` 229 (196), `sprofs_t.js` 40 (new), and
  `spreng_lo.py` (new): LibreOffice gives the same for 1,359 of 1,413, the rest listed with the reason.
- **Settings › Oracle: "Try real tabs again" only when the real tabs failed** (plan-1.6.5 Part 16, item 8; the owner, 2026-12-26). The page marks
  the row hidden unless rudolfd says failed (signin26.js .sishy), but .rmrow{display:flex} beat the mark (styles25.css), so Chromium mode and Lite
  always drew it; Native (settings_web.c) followed the state and was right, so its page sat 37 px higher and settings_t.sh "web" failed. The
  page is mended, Native unchanged (#1571, which made Native draw it always, is not taken). "Restart the desktop now" is as before on
  all three. sishy165_t.js 7/7 (3/7 before), in signin163-check.yml.
- **Native's right-click menus have no blue outline** (plan-1.6.5 Part 16, item 8; branch fb165-menus). Native drew a 2 px accent focus
  ring round the taskbar's and clock's menus, the widget picker and the desktop's menu; Chromium's `.cmenu{outline:none}` draws none.
  Removed the ring in `iso/sys/rudolf-native.c` (CM_RING). same_t on main: tbm-bar 3.80 %, tbm-bar-win 3.83 %, tbm-clock 5.60 %,
  widget-picker 5.86 %, desk-menu 3.17 %; now 0.04, 0.06, 0.35, 1.65 and 0.68 %. The other tbm- cases are unchanged (tbm-start 1.29,
  tbm-pin-notepad 0.07, tbm-pin-browser 0.33, tbm-vol 0.43, tbm-net 0.58, tbm-win 0.32); app-menu 1.58, file-menu 0.35. The keyboard's
  selected row is still drawn on the accent colour; new case tbm-bar-kbd (Down, 0.05 %).
- **A live start's question carries the ways to install** (plan-1.6.5 Part 9, item 4; desktop/keep29.js). "Install on this computer" (which disk when there
  are several, that Windows on it is erased too, and "Encrypt the whole disk", off), "Install beside Windows" (offered when a disk has Windows on it,
  BitLocker's included, a FAT start-up partition, this start was UEFI's, and the stick can keep files) and "Keep my files on this stick" are choices of the one question asked after
  the first sign-in of a live start; nothing is chosen beforehand when the disk has anything on it. It starts nothing by itself: Continue opens
  Update and recovery and presses that page's own button for that disk, once, so the administrator's prompt, Bring your files, "Erase?", the
  passphrase, the recovery key and Install beside's plan are that page's, with no new request in rudolfd. The question, the encrypted
  installation's window and the recovery key's pages are in the setup's nine languages. Beside Windows takes two steps from a live start, whose Install
  beside always ended in a refusal after the password (besideinst.sh, 15: no RUDOLFDATA to download into): the stick keeps the files first, and the next
  start from it asks for the second step; Install beside's window says so on a live start and does not begin. liveinst165_t.js 48/48, Lite 44/44;
  liveinst165_q.py answers the question on real live starts in QEMU.
- **File Explorer's status line, names and columns** (plan-1.6.5 Part 18, item 4 a, c and d; plan-1.6.4 track A2 item 20; desktop/xlist165.js). The
  status line reads "7 items · 1 selected · 174.0 GB free of 238.0 GB": the account's disk from rudolfd's dl/space (asked for at most every 20 s,
  never waited for), a drive's, a share's, a phone's or a cloud's with its own listing (fs/list now answers "free" and "total" of the folder it
  opened, rudolfd.c fs_do: no new request, nothing more can be reached), a figure not known left out, the browser-only version's said as "in this
  browser", in the desktop's nine languages. It has the window's whole width (".stat" was also Security's grid of three columns) and keeps a line
  just said for 5 s from a redraw nobody asked for. The home's own folders are shown by the disk's names in the list, the questions, Properties,
  the preview and F2 (stored as before, old paths open), another account's by the account's name; a new name keeps its letters in Programs named
  the old way, in another account's folder opened by an administrator and in the apps' Save as. A heading's edge dragged sizes its column, a double
  click fits it (rows not made too), kept for the account (bd95xcol:<id>). xlist165_t.js 35/35 (5/35 on main), Lite 33/33, Native 32/32 (0.08 % from
  Chromium's picture), in xfer-check.yml; rudolfd's figures the same as df's (fsuser164_t.sh 47 to 49, fsxfer161_t.sh 16).
- **A maximised Oracle window keeps all 4 px of its page at each side on the Native desktop** (plan-1.6.5 Part 16, item 12).
  Chromium draws no 4 px edge of its own while its window is maximised, so `oracle_cut` (`rudolf-native.c`) cuts none then and
  the 4 px again when restored; the 28 px band above stays in both, as `xf_cut` does in `rudolf-display.c`. A window restored after
  leaving full screen from maximised now goes back to its old size, not the screen's (`wm_fullscreen`). Test: `oracle_native_t.sh`
  3l (maximised page 1274x718, was 1282x726; restored 860x555 both).
- **Debugging tools in Debian, and what stays closed** (plan-1.6.5 Part 10, item 7; `iso/qt/host/debdebug165_t.sh`, `.github/workflows/debdebug165-check.yml`, Help's "Debugging in Debian" page in desktop/apps25b.js). On real Debian 13 in rudolf-debian (sudo, strace, gdb and linux-perf from apt): strace, gdb and `sudo gdb -p` work on Debian's own processes with Yama's `ptrace_scope` 1, while `strace -p`/`gdb -p` on a sibling process of the same user is refused; perf stat/record work on the account's own programs and processes at `perf_event_paranoid` 2, while kernel events, system-wide recording, tracepoints, perf probe (kprobes), sudo kernel events, tracefs and bpf stay refused. Through rudolfd's layer-1 filter in its default `log` mode everything works; in `on` mode strace, gdb and sudo gdb -p still work, but `perf_event_open` is in `CONFINE_TREE_DENY`, so perf is refused (reported for review, not changed here).
- **True dates in File Explorer, and a small file drawn as a file** (plan-1.6.5 Part 18, item 4b; plan-1.6.4 track A2 items 19 and 18;
  desktop/mtime165.js). "Modified" was when the page first saw a file (core25.js metaScan, Date.now()), and a folder had none. For an account
  whose files are on the disk, fileMeta now gives the disk's own mtime: a file whose value is the one the snapshot holds is dated by its
  version (rudolfd's home_ver, "seconds.nanoseconds-size", also returned by every home/write), a folder by the "m" of the listing that brought
  it (kept per folder object, so a rename keeps it; brought up to date by each re-read, home56.js hdRefresh). A change of the page's own not
  yet written keeps metaScan's moment. Sorting by Modified and the search's Modified filter follow, as both read fileMeta. A small file of the
  home kept as a reference until opened is drawn by its name and type (base_v24.html fType, fIcon); 💽 "· on the disk" stays for what opens
  read-only. Guest, an account in the browser's storage and the browser-only version keep metaScan's dates. mtime165_t.js 15/15 (4/15 on
  main); 20,000 files of the home sorted by Modified in about 100 ms; homelazy164_t.js 27/27 and xbig164_t.js 21/21, their times unchanged.
- **The groundwork for changing your own hidden files in File Explorer** (plan-1.6.5 Part 18, item 1, rudolfd's part; nothing in File Explorer asks
  for it yet). With `hid=1`, fs/move, fs/trash, fs/trash-list and fs/trash-restore reach the hidden files of the signed-in account's own home,
  as its own Linux user; no other request, account, drive or shared folder does. What stays: every name on the deny list, a folder that is
  above one of them (.config, .local, .local/share, .claude), whether the secret is there yet or not, one that holds a secret name or file
  anywhere inside, one a part of which cannot be looked at, and one that holds Wine's C: drive. The home's own Trash is no longer opened as a
  folder by "Home, with hidden": it has its place in the sidebar, whose requests check each item. Tests: `fshid165_t.sh` (47: each threat of
  the plan's table, 20,000 requests made up at random, and each check taken out in turn to see its case fail), in `xfer-check.yml`.
- **Planned: the rest of File Explorer's gaps** against Mint's and Windows 11's (plan-1.6.5 Part 18; the owner, 2026-12-26): what the beta closed, the
  keys still missing by name, grouping the list and the icons' size (item 6), and which task builds what. Nothing built yet.
- **The native desktop's pop-ups, sliders and power dialog no longer wait for rudolfd** (plan-1.6.5 Part 6, item 4, second half). The volume's,
  brightness's, network's, sharing's and quick settings' pop-ups and the power dialog open at once with what is known and are drawn again when
  the answer is in, as the page's (osd31.js, net31.js, boot30.js); a slider's values and the mutes go from a thread of their own, one at a time,
  only the newest waiting (sysVolSet, briSet). With every answer 250 ms late: the volume's pop-up 144 ms instead of 394, quick settings 142
  instead of 895, a step of the slider 3 instead of 96; with answers at once as before (docs/latency-1.6.5.md). An answer about the volume from
  before a key or a slider changed it is let go. The screen saver's look each second is off the drawing thread too. Also:
  a pop-up, menu or the overview open when the screen locks by itself is closed (it kept the keyboard and the mouse under the lock screen);
  Mute, a quick settings tile or the calendar's ▶ clicked twice quickly no longer goes three times; signed out, the VPNs' names are forgotten.
  Tests: once165_t.sh (17), lag165_q.py's part "once" (lag165-check.yml).

- **File Explorer's selection box in a folder of thousands** (the review of plan-1.6.5 Part 16, item 2): the rows it passed are taken out of the
  page as the folder scrolls, and were no longer selected: a box from the first icon down held files 308 to 636 only. xbig165.js inBox gives
  xfMarquee the rows that are not made. Test: xbig164_t 19, and 20 (a drag while the folder scrolls), with a real pointer.
- **A folder of 20,000 items in File Explorer** (1.6.5 Part 16 item 2; track A2's item 8 of 1.6.4). Every row was made at once
  (files25.js drawPane): 20,000 rows took 3.1 s in Chromium before the folder showed, the window frozen, and every arrow key sorted all 20,000
  names again (56 ms a key). Now above 400 items only the rows in view, and about 30 rows either side, are made (`desktop/xbig165.js`
  xvList); two empty spacers stand for the rest, so the scroll bar is the whole folder's and it scrolls to its end. The details view's rows
  are one height; the icon and thumbnail views' rows are measured from those made, and the first icon made always begins a row. The sorted
  rows are kept until the next draw or a change of the folder's order or count (rowsFor), and each name's sort key is worked out once. A row
  out of view is brought into view before it is used (the arrow keys, F2 and New folder's name); a redraw of the same folder keeps its place.
  A folder of 400 items or fewer is drawn as before. Nothing reads or writes a file differently. `xbig164_t.js` (new, in `xfer-check.yml`, on
  Chromium 19/19, Lite 20/20 with `xbig164_ci.py`, Native 20/20 with its end drawn as Chromium draws it, 0.56 % of pixels): the first rows in
  93 ms (3,096 on main), sorting the other way under 500 ms (3,547), the icon view under 500 ms (1,058); 7 of its cases fail on main.
- **No C: drive for an account whose files are on the disk** (plan-1.6.5 Part 18, item 0; the owner, 2026-12-26: "C"). 1.6.4 left C:\ as the
  home's Drive C, still shown as a drive. Once per account (`cfold64.js` cfUp, the main page only) each top entry of Drive C is renamed
  up into the home on the disk (PROGRAMS becomes Programs; two folders of one name are put together; a name taken gets " (from Drive C)";
  Rudolf OS's own unchanged starter files and an empty WINDOWS are removed), restartable at any point. Then `fs['C:']` is a stand-in that
  lists USERS alone and answers every other name from the home, so what walks the files finds each once and an old path (C:\PROGRAMS\X, a
  favourite, a recent file, a Lua program's) opens what it did. `core25.js` CHOME: pShow writes "Home/Documents/A.txt", resolve
  (`base_v24.html` resolveHome) reads that, "~/…", "/…" and every C:\ form, never above the home. File Explorer: no "Rudolf OS (C:)", Up
  stops at Home; the Command Prompt starts in Home. Found on the way and closed: with the drive answered from the home, the 1.5.5
  migration of the old shared C:\DOWNLOADS would have taken the account's own Downloads for it (`dl27.js` dlMigrate). rudolfd reads
  Programs with the home's own folders (HOME_FIRST). Guest, an account kept in the browser's storage and the browser-only version keep
  C: as it was. Native Settings writes its two paths the same way. Not done: the native File Explorer (`files.c`, opened by nothing yet)
  and Oracle's address for a local file, still file:///C:/…. Tests: `chome165_t.js` (29), and cfold164, vault164, fsperm164, xcase164.
- **Planned: File Explorer's order and getting around** (plan-1.6.5 Part 18; the owner's comparison with Mint's and Windows 11's, 2026-12-26):
  hidden files where they are (Ctrl+H), a sidebar of places only, a toolbar that greys what cannot act, the disk's free space in the status
  line, the path as buttons, type to jump and the usual keys. Nothing built yet.
- **Settings on Native: a row of buttons laid out at its old text size** (the owner's ThinkPad, 2026-12-26: Storage's "Find duplicates…"
  over the end of "Open File Explorer"). GTK gives a button its new font with the window's next frame; while the window was being drawn,
  the page was laid out before that and measured the old widths. It is laid out once more when that frame is done (settings.c restyle).
  And Privacy's App permissions says "Rifthelm", as the page does, not "pkg:rudolf-rifthelm" (settings_priv.c). Test: settings_t S2a.

- **rudolf-display without root, reviewed** (plan-1.6.5 Part 8, item 1). The self-test reads the list of windows as every other program of
  root's does (`rudolf-display --read`), never by its path. When the display is started again, root looks itself for what is left of the earlier
  one and ends it; its old folder is only removed once nothing is. Tests: dispuser165_t C4a, C7 (53).
- **rudolf-display is no longer root** (plan-1.6.5 Part 8, item 1). It is the window manager of the Chromium and Lite desktops and reads every
  keyboard, mouse and touchscreen on every engine; any app can set the properties of the windows it reads. The session starts it as
  root (`rudolf-display --user`), and before it opens the display or a device it is the user `rdisplay` for good: its own group alone (not
  `input` or `video`, which every account is in), no capability, no new privileges. Its devices are given to it by udev's rule and at each
  start; its files are in a folder of its own, `/run/rudolf/display`, read by everything else without following a link or waiting on a pipe
  (the old names in `/run/rudolf` are links for one release). The volume, brightness, charger, lid, power and emergency keys, which need
  root, are asked of rudolfd by number over a socket only that user may open (`rudolfd-keys.inc`). If it cannot run so, the session starts
  it as root as before and says so in the health log; that is decided once, before the first desktop, and never again until the next start.
  Also put right: an app's window class with a tab or a new line in it could write another window's line into the list of windows, and an
  account's program could make rudolf-display wait for a pipe, with every key. The speed, the memory and the start-up are as before
  (the plan has the numbers). Checked by `dispuser165_t.sh`, `wm165_t.py` and the window manager's own suites (`wm165-check.yml`).
- **One sign-in to Google, Microsoft and Dropbox, designed** (plan-1.6.5 Part 14, item 1b, for File Explorer's clouds and Dasher). Who listens
  for the answer, who holds what, what ends it, the threats and the answer to each, and what is typed into each service's registration form, from the
  services' own documentation. Nothing is built or offered yet.
- **The setup offers a standard account for every day** (1.6.5 Part 9, item 3). After "Protect your account", one more step that can be
  skipped (oobe65.js oo65Daily): a name, a password (8 characters, with the hint) and the administrator's own password. It goes through User
  Settings' own Apply (usrApplyCore), so rudolfd's measure of the password (accounts/newpw) and its permission for the accounts'
  record (accounts/change) are the same; no new request. The step says what is wrong before anything is made; a record rudolfd holds back
  all the same brings the form back. The account takes over the keyboard its password was typed with. When the setup ends it goes to
  the front of the accounts' record and the sign-in screen comes up with its name; until then the administrator is first, so a restart
  comes back to the step. Nothing typed is kept. Beside it: an error in the setup is readable on its dark box (it was dark red on dark blue).
  `oobe165_t.js` 59/59 (20 to 33 and 53 to 56 new), the same steps on Lite 39/39, `fresh164_t.sh` 91 (another order of the accounts asks for nothing).
- **Everything on the disk, in File Explorer** (`desktop/winec165.js`, `rudolfd-fsuser.inc`; the owner's ThinkPad, 2026-12-26: Starport GE, in
  `.wine/drive_c`, could be neither found nor deleted). **Wine's C: drive** is a place of its own, read and written as the account's user, but for
  Wine's `windows` folder (read only); its first folders are never deleted or moved themselves. **`all=1`** on fs/list, fs/read, fs/tree, fs/hash
  and fs/copy (its source) shows what is hidden in the account's own home and, for an administrator, `/persist` and `/live/media`: read only, as the
  account's own Linux user, never as root. What was never shown stays so, now with programs' own passwords too (`.git-credentials`, `.netrc`,
  `.aws`, `.kube`, `.docker`, `.config/gh`, the development link's token, Claude's sign-in), by name, through links and by inode; with
  `all=1` such a place is listed by its name alone (`"bad":"secret"`). fs/places says "wine", "disk" and "boot". A place itself can no longer be moved
  (fs/move), as it could not be deleted. **Properties of a .lnk** reads the shortcut's own path. Tests: `fsuser164_t.sh` 31 to 41, `winec165_t.js`.
- **The native desktop never waits for its own regular questions** (plan-1.6.5 Part 6, item 4). The settings, network, volume, battery, sharing,
  microphone, remote access, Bluetooth, idle time, a new keyboard and the like were asked of rudolfd by the thread that draws, some twenty
  times in ten seconds, and a key or a drag waited for each answer. A thread of its own asks now; what is done with an answer is still done where
  it was. An answer older than what has happened since (something written, the screen locked, another account signed in) is let go and asked
  for again. The screen saver, the lock and sleep are still decided on answers asked for at that moment. With every answer 30 ms late, 95 of 100
  letters in Notepad are on the screen within 5 ms, before within 43, and the slowest within 6, before 763. In QEMU on
  the real system the slowest of 240 letters took 28 ms, before 105 to 143. Checked by `poll165_t.sh` (rudolfd
  slow, and stopped altogether) in `lag165-check.yml`; numbers in docs/latency-1.6.5.md. What is asked once, as something opens or changes, is still
  waited for.
- **The microphone for a Library game that was allowed it** (`desktop/gamemic165.js`; the Library's docs/plan-flashpoint-stage-d.md Part D11, item 6). A
  game's closed-off frame cannot open a microphone in Chromium whatever it is allowed, and in WebKit goes on recording once the permission is
  taken back, so the frame is given none and the desktop records. Only the project's own Library games whose PKGINFO says `permissions = microphone`
  may ask (pkgbox59.js), with a click or key and their window seen; the desktop's question (permAsk) is kept under the package's name
  (`pkg:NAME`), which a .RAPP can no longer take for its own, and is in Settings › Privacy › App permissions. The sound goes over a MessagePort
  that only the page that asked holds, 20 ms at a time (`lib/gamemic-worklet.js`), only while the game says the player talks, each piece checked. The track is
  stopped by the lock, the screen saver, a minimized window, another page in the frame, the game closing, 60 s without a word, and the choice taken back.
  rudolf-native tells a window's page of its lock, its screen saver, and the window minimized or on another workspace (mic_away): on Native the page
  sees none of these, and the microphone stayed open behind a minimized window until it did. No game offers voice yet. Tests:
  `gamemic165_t.js` (Chromium), `gamemic165_ci.py` (Lite), `native/gamemic165_t.js`, with the Library's game kit 1.10.0.
- **A game in full screen is not one out of sight** (games58.js gameLaid): a full-screen frame has no offsetParent, so gameTick told the game to pause and
  the captured mouse and the relayed keys were refused it, wherever the frame itself is what is full screen.
- **Charts in `.xlsx`, both ways** (1.6.5 Part 17 item 1c). A chart in an Excel file was left out on opening and gone from the file after a save,
  and one made here was never written (1.6.4 did both without a word; since item 1b it was asked about). New `spxc65.js`: the 7 kinds
  SpreadsheetPro has are drawn with their figures, names, titles (a cell's too), colours (the theme's too) and axis titles, over the cells
  the file puts them on. The data may be on another sheet, in several ranges, a name, or another workbook (then the file's values). **Until a
  chart is changed in its window, its own XML goes back into the file**, with only its references and the values beside them brought up to
  date, so stacking, trend lines, a second scale and kinds not drawn here (radar, stock, bubble, surface: named in their place) stay;
  what is drawn simply is said on opening. References follow rows put in or taken out, a renamed, copied or deleted sheet, and undo; `.RSHEET`
  keeps all of it. The file's theme goes along (without it LibreOffice drew most series invisible), and what Excel 2007 leaves out of a chart is
  written out (without that LibreOffice bent the lines). A pivot table's chart becomes one of plain cells; a picture in a chart is left out, and
  asked about. A bar chart from Excel begins at the bottom, as there, and each series of a scatter chart may have its own x values. `sprofc_t.js` 42/42 (new, in `sheetpage-check.yml`): made-up files compared part by part, against ECMA-376's schemas, and by LibreOffice.
- **File Explorer reads again only the folders it has read** (1.6.5 Part 16 item 2; track A2's item 7(c) of 1.6.4). Every 15 s each page (on
  the Native desktop, each window) asked rudolfd for the whole home and threw away what lay below folders not read yet: with 238,334 files,
  0.8 s each time with the page frozen 0.57 s, and a home over 200,000 items was cut, so a file a Linux app deleted was never taken away
  anywhere (homelazy164_t.js 6c, red on main). Now (home56.js hdRfPlan, hdRfRead): a folder read with nothing "not read yet" below it is
  read whole (one home/tree of it; a home read whole is the one tree of the home, as before), one with such folders below it one level
  (home/list), its read sub-folders in turn, four requests at a time; a listing says what may be taken for deleted only in that one folder,
  a tree only below it, and one cut short or failed nothing; a new folder found by a listing comes as one not read yet. The 15 s re-read
  leaves out a folder fs/watch is telling about (fswatch64.js), and a change it tells of reads that folder alone (fwHome with its place);
  a folder gone, a window used without a stream, and every other caller read all the folders read, watched or not. No new request; the
  requests' lists unchanged. Test stand-in `same_rd.py`: home/tree and home/list answer `path` and `nodot` as rudolfd does (its home/list
  was always empty). `homelazy164_t.js` 27/27 (6b to 6e new; 6b to 6e fail on main).
- **File Explorer never shows a part of a folder without saying so** (the functions check of 2026-12-24, its health.log line). rudolfd lists at
  most 200,000 entries at once, and what lay past that was missing without a word. **The desktop's own folders:** they come in one listing, so
  with more than 200,000 items in Documents, Downloads and those after it were shown as empty, C:\ and the files at the top too. What the
  listing did not reach is now "not read yet", as every other folder is since 1.6.4, and is read when opened; the desktop's own folders have
  their own names from the sign-in on. **One folder with more than 200,000 items** is still shown in part. A line above its files says so, with
  both numbers ("200,000 of its 263,334 items are listed"), and so do the status line, the Terminal's DIR and ls, search and Find duplicates;
  rudolfd's `home/list` gives the whole number (`total`) when it cuts a listing short. Such a folder is not taken for a whole one: renamed or
  moved, it moves whole on the disk (the files past the limit stayed behind, in the Trash's folder), and Copy, Compress and Download refuse
  it rather than leave files out. System health's line says what is so now. Checked by `partfold165_t.js`, `homeapi_t.sh` 32b and 32c, and
  `files164_t.js` for the native File Explorer, which has the same words.
- **Native: the start menu keeps its rows when the list of apps is read again while it is open.** For a second or two a click found no row,
  though they were on the screen; the check of "Pin to taskbar" failed now and then because of it. Checked by `pin164_t.js` 10.
- **The setup goes on after the first sign-in: "Protect your account"** (plan-1.6.5 Part 9, item 2). An authenticator app is offered always, a
  security key when one is plugged in (or as soon as it is), a fingerprint when there is a reader Rudolf OS can use; each is set up by
  Settings' own code, with the account's password. It can be skipped, comes back at the same step after a restart, and keeps only the
  account's id and the step's name (`bd95oobe2`) until it is over. Until then a restart starts the desktop page that shows it, not the
  native desktop. Not on a live start. In the setup's nine languages, the set-up dialogs' words too. The setup's own pages now give their
  heading the focus when they turn, for the keyboard and the screen reader, and its Next button is no longer a thin strip.
- **Voice in the LAN game service** (`rudolf-duel`; the Library's docs/plan-flashpoint-stage-d.md Part D11, step 3). It passes on short pieces of
  packed speech as the Library's own two relays do, for games that ask for it: by the rules of typed chat (the room, a wing's star system, a
  team; a guest neither hears nor speaks until the host has let them in), and only to those who have turned voice on. It writes the speaker's
  seat itself, never sends a player's address, lets four speak at once in a channel, and spares a player whose line is behind. The sound is
  neither kept, looked into nor logged. No game offers voice yet: the microphone, and the games' screens for it, are still to come. Nothing here
  opens a microphone. Checked by `duel162_t.sh` (ASan, UBSan and its fuzz test among it) and `duelvoice165_t.sh`.
- **A second layer in the LAN game service: pilots in the orbit over a battle** (`rudolf-duel`; the Library's
  docs/plan-flashpoint-stage-d.md Part D8). A room of its third protocol takes up to eight of Rifthelm's pilots besides its sixteen soldiers, once the
  host's game says so, with the room's code. The rules are the Library's own two relays': one pilot's game runs the orbit, the others are heard by it
  and by the host only, and a side's part of the battle never reaches that side's pilots. The service still writes every seat itself and sends no
  player's address; it takes 28 connections now (20 before), for the full room and its orbit. A `hello` that names an unknown layer is refused. Checked by
  `duel162_t.sh` (ASan, UBSan and its fuzz test among it) and `duelorbit165_t.sh`, the Library's own tests of pilots through it.
- **SpreadsheetPro: what an Excel file holds besides its cells** (plan-1.6.5 Part 17, item 1b). Until now an `.xlsx` saved here lost, without a
  word, its filters, comments, conditional formatting, data validation (all but lists), hidden sheets (shown instead), print area,
  repeated rows, margins, headers and footers, and links to other workbooks, also when SpreadsheetPro itself had made them. They are read and
  written now (`spxl65.js`). What there is no place for (pivot tables, charts, pictures, tables, macros, protection, links in cells, rows
  after 100,000…) is found when the file opens, named in the status line, and asked about before the file is saved over: Save a copy,
  Save over it or Cancel. A chart made here is asked about too: `.RSHEET` keeps it. Also put right: dates in files from older Macs (they
  showed 4 years early), a file's own theme colours, a list of allowed values on another sheet (it was read from the wrong
  sheet, and right values were refused), the value of a formula that reads another workbook, and hidden sheets in `.RSHEET`.
- **SpreadsheetPro: both ends of a range on another sheet move** when rows or columns are put in or taken out there. `=SUM(Sheet2!A1:A9)`
  became `=SUM(Sheet2!A2:A9)`: only the first end moved, so the sum left a row out. An address inside a text (`"Room B2"`) is no
  longer changed. In 1.6.4 and before.
- **A device a program makes up is not somebody at the keyboard, and the screen's memory is root's alone.** The signed-in account may make up
  input devices (`/dev/uinput`), which Steam needs for its controllers; rudolf-display, which passes every keyboard and mouse to the desktop
  and acts on the power button, the lid and Ctrl+Alt+Del, took a made-up keyboard for a real one. Now it takes only the media, volume,
  brightness and other hotkeys from such a device (a Bluetooth headset's buttons, and some laptops' own hotkeys, come that way), counts a
  made-up controller as input as before, and never lets made-up devices fill its list. Bluetooth keyboards and mice are real devices here. The
  kernel's Alt+SysRq keys, which listen to every keyboard too, only save the disks. In the safe graphics mode, the picture Xvfb keeps of the
  screen (`/run/xvfb`) and the framebuffer (`/dev/fb0`) can be opened by the system alone, not by the accounts' programs. A program allowed to
  show windows can still send keys to other windows through the display itself, as on any X desktop. Checked by `madeup165_t.sh` with the
  kernel's own made-up devices, with the check and without it.
- **The window manager without root, prepared** (1.6.5 Part 8): what `rudolf-display` does as root today, listed from its code and from traced
  runs on each desktop engine, and the numbers the change will be compared with (`wm165-check.yml`). Nothing in the system changes yet.
- **The input delay on the native desktop, measured** (plan-1.6.5 Part 6, item 1). The time from a key, a click, a drag or the Start menu
  to the frame that shows it is now measured by a test, from outside and by the desktop itself, under Xvfb and in QEMU, and is the starting
  point for making the desktop faster (docs/latency-1.6.5.md). The native Task Manager shows it too when asked: a right-click on Performance,
  "Show input delay". Nothing is timed unless a test or Task Manager asks, and never a key on the sign-in or the lock screen.
- **A new password has at least 8 characters** (plan-1.6.5 Part 9, item 1; it was 4 in the setup and any length in User Settings). It is
  the same in the setup, User Settings (your own, a new account's, an administrator's reset), the native Settings and the Linux password.
  A line under the box says how strong it is, worked out on the computer from its length and variety, in the setup's nine languages; the
  setup also says what a forgotten password means for your files. Characters are counted as a person counts them: an accented letter or
  an emoji is one. rudolfd measures each new password itself and keeps no change to an account with one it has not measured. **Nobody is
  locked out:** a shorter password from before signs in, unlocks and answers prompts as it did, and is never asked to change; Guest is as
  before; a backup's accounts come back with the passwords they had.
- **SpreadsheetPro: Excel files are not spoiled by being opened and saved** (plan-1.6.5 Part 17, item 1). A formula with a function
  SpreadsheetPro lacks (`SUBTOTAL`, `FILTER`, `LET`…) showed `#NAME?` and that error was saved; now the value Excel saved is kept and
  shown, with a small amber corner and the reason in plain words, until something the formula reads changes. The marks Excel needs
  before its newer functions are written back, so `XLOOKUP`, `IFS`, `TEXTJOIN` and the others no longer risk `#NAME?` in Excel. Array
  formulas stay array formulas: `{=SUM(B2:B5*(C2:C5="east"))}` had shown a wrong number without a word. Also kept now: names that
  are numbers or formulas (they were saved broken), errors stored as values, and references to a table's columns (as plain ones).
- **Native: an app's window no longer saves its older copy over another window's** (plan-1.6.5 Part 16, item 8, the same mistake as the
  notifications' list). The system settings (who must use two-step sign-in, the guest account, the lock screen and screen saver) are
  saved as the changes alone, onto the kept ones read again, and each window takes the others' as they are saved; Messages joins the
  kept conversations before it saves, so a text message another window copied in from the modem (and deleted there) or sent is never
  dropped, read stays read and Delivered is not put back to Sent; the apps reopened at sign-in are saved by the service page alone,
  where every app's window used to save its one app over the desktop's list every 20 s. The other kept lists were looked at and lose
  nothing (they are read again before each change, or kept by one window, or by the native shell).
- **File Explorer's phones: no error when an account signs out while the phones' list is being read** (`phone64.js` phLoad took
  the signed-out account's id; `home56r_t.js` 11 failed now and then on it, 2 of 6 runs on main, 0 of 8 now).
- **`lsrace164_t.js` 5 and 6 no longer fail now and then on GitHub.** Rudolf OS lost nothing: rudolfd reads, joins and writes the copy
  under its lock (shown by `lsyncget163_t.sh` 7, 8 sends at once, which fails without the lock). The test's stand-in rudolfd
  (`same_rd.py`) joined a window's keys into the copy it had read when the request came in and wrote through one shared temporary
  file, so two windows' saves at once kept one window's keys (25 of 50) or neither's. It now does as rudolfd does (`lsrd165_t.py`).
- **Native: a notification no longer disappears from the bell's list.** Every app's window kept its own copy of the list and saved the
  whole of it with each new notification, so one window could wipe out another's, or bring back what had been cleared. The kept
  list is now read again first.
- **Sound keeps its place when the computer is busy** (the owner's functions check, F7). The sound server's settings ask for a high
  priority for the part that feeds the sound chip, and it never got it: an ordinary user may not have one. It gets it now, the server
  alone and no higher than its settings ask. Measured in QEMU at the chip: a program that asks for very little delay (2.5 ms) had short
  gaps in 20 of 30 plays before and in 2 of 15 after. After Task Manager's Restart sound the priority is an ordinary one, as
  before, until the computer starts again. (The crackle heard in Chromium mode could not be reproduced: it is still open.)
- **Full measured boot for the encrypted disk, the design** (1.6.5 Part 1, step 1, task MB; `docs/measured-boot-1.6.5.md`). No program is changed and nothing can be turned on yet. What the TPM is told on each way Rudolf OS starts was measured in QEMU with the releases' own start-up files, and the policy for the disk's key was tried against a TPM in software. Two checks measure it again (`pcr165_q.py`, `pcrpol165_t.py`; `measured-boot-check.yml`).

## 1.6.4 (2026-12-25, release 2026122510)
Summary: Full-disk encryption, USB devices held while the screen is locked, a File Explorer that reaches phones, clouds and other drives, folder sharing, Personalize, game controllers, DVDs and CDs, RAR and 7-Zip, and data-loss fixes.

- Security: **Encrypt the whole disk** when you install, with a passphrase and a recovery key; a PIN with the computer's TPM chip can unlock it. Off unless you choose it.
- Security: **USB devices plugged in while the screen is locked wait** until you unlock it, and a new keyboard asks before it can type.
- Security: **"Ask again before system changes"** asks an administrator to confirm each change to the system. On by default, in Settings › Security.
- Security: **Your file key can be replaced** with a new one (User Settings › Sign-in options).
- Security: **Oracle makes it harder for websites to recognise your computer**, with Standard, Strict and Off, and a switch for each site.
- Changed: **Fewer requests to Google.** Chromium no longer asks Google for the time, a dictionary, the signed-in accounts or its search page at each start, nor which fields a form has.
- Fixed: **Files in Downloads could be deleted at a sign-in.** They cannot now.
- Fixed: **Undo, archives and copies no longer lose files**: Undo uses the Trash, and names that differ only in capitals are both kept.
- New: **File Explorer reaches more**: your phone or camera, Bluetooth, Nextcloud and other WebDAV clouds, Windows' partition (with an administrator's approval), permissions, and a Trash for every drive.
- Changed: **Your C: drive is now in your own encrypted home**, names keep the capitals you type, and changes made by other programs show at once.
- Changed: **Very large home folders open much faster**, a folder at a time.
- New: **Share a folder with other computers** on your network, encrypted, with a password or read-only for guests.
- New: **RAR and 7-Zip archives open** in File Explorer and Archive Manager.
- New: **WordPro opens and saves Word documents**, and WordPro, SpreadsheetPro and PresentPro open OpenDocument files.
- New: **Personalize**, an app of its own for the background, lock screen, taskbar, colours, sounds and pointer.
- New: **A third kind of icons, Line**, and desktop widgets that follow the icons' grid and can be resized.
- New: **Storage shows the whole disk in one bar**, a colour for each kind of thing on it.
- Fixed: **Storage counts each file once**, so its parts add up to the space that is used.
- New: **Game controllers** are named when you connect them, and up to four people can play in Emu.
- New: **Emu plays NES games**, opens games packed as RAR or 7-Zip, and has a menu you can use from the controller.
- New: **DVDs and CDs**: a disc is recognised, played with its own menus and subtitles, and can be ejected.
- Changed: **Quake Engine** downloads its free game data, captures the mouse and fills the screen on all three desktops.
- Changed: **Blitzen gives better answers about Rudolf OS**, refuses to weaken security, and points out instructions hidden in pages and files.
- Fixed: **Sound starts every time.** When a laptop's sound chip does not wake up, a button restarts the computer to bring it back.
- Fixed: **Games and test tones no longer crackle** on the Native desktop.
- Fixed: **Videos are decoded by the graphics card**, so the computer runs cooler, and YouTube no longer stops after about a minute.
- New: **"Connected, no internet"** says when a network has no internet, and why.
- Changed: **One title bar for every window**, with a ⋮ for apps that have a bar of their own.
- New: **Rudolf OS's partition can be made larger or smaller**, also beside Windows.
- Fixed: **Oracle's address box** shows where the page really is, and searches typed in it work again.
- Fixed: **Encrypted Oracle and Tor windows** show one set of window buttons, not two.
- Fixed: **Window edges and corners are easier to grab** on the native desktop, just outside the edge too.
- Fixed: **Personalize and Settings no longer close by themselves** on the native desktop when the look changes.
- Fixed: **A full folder is never shown as empty.** Settings › Storage says when a folder has not been counted yet, and can count it.

### 1.6.4 in detail
Every change, newest first, for those who build and check Rudolf OS. (What's new and the release's page show the list above.)

- **Storage's parts add up to what is used** (the owner's functions check, F1: 106.5 GB of parts with 97.9 GB used). Each part was
  counted by itself, so what two parts lead to was counted twice: Steam's games were, because Steam's folder has two names, and
  "Linux apps" was made smaller by up to the same amount; so was any file with a second name (a hard link) in another part. Each file is
  now counted once, under the first part it belongs to: your files, then downloads, then what programs keep.
- **Storage no longer opens with the browser's own store** (F3: "5.35 MB used of 10.0 GB available to Rudolf OS · IndexedDB"). An
  account whose files are on the disk does not see it; one whose files are kept inside the desktop, such as Guest, reads how much
  they take and how much room there is. The Developer console's Storage tab still has the browser's figures.
- **Native: a window's edges and corners are grabbed where people press them** (the owner's functions check, F8: Oracle's "edges/corners
  can't be grabbed"). Only 4 px inside an edge took a press, at the corners too; the owner's presses, read on the ThinkPad, were up to
  3 px outside or 5 to 15 px inside. Every window now has a grab area of 6 px outside its edges, always right behind it, and bottom
  corners of 14 px, as the page's handles have (3 px outside, 14 px corners).
- **No more crackling in games and test tones on the Native desktop.** Sound that a page makes itself (Emu's own games, the
  Library's games such as Rifthelm, the test tones of Task Manager's "Check this computer") crackled all the time on Native.
  The part that mixes a window's sounds cut the sound for each ear in the wrong places, about 210 times a second. It now gets
  the sound in the form it expects. The delay is the same as before. (A crackle in Chromium mode is another fault, still open.)
- **Oracle's own windows have one set of window buttons in Chromium mode.** With "Keep my websites encrypted with my account" on, and in
  Tor windows, a black band with a second minimise, maximise and close showed under Rudolf's title bar, and such a window could
  open over the whole screen without Rudolf's title bar. Now only Rudolf's title bar and buttons show, and the page has the room.
- **The development link's red banner no longer covers a maximised window's title bar.** While it shows, the desktop, its windows and a
  taskbar at the top start below it, and go back when the link ends, on the Chromium and Lite desktops as on Native.
- **Oracle's Downloads page no longer ends with a line of program code**, and the page of a download just started has a link to it.
- **Personalize and Settings no longer close by themselves on the native desktop.** After you had looked at a page with drop-down
  menus and gone on to another, any change of the look (pressing Apply, a change made elsewhere, light turning to dark) could end
  the program: the old page's menus were still told of the change. They are forgotten with their page now, an open menu goes with
  the page it belongs to, and the transitions' Preview stops when you leave it.
- **Bluetooth's short commands no longer crash.** Ubuntu's `bluetoothctl` reads memory it has already freed as it ends, so now and
  then it stopped with an error and its answer was lost: Settings could show Bluetooth as off, or miss a device, until it looked
  again. Rudolf OS now keeps that memory until the command has ended (`btctl-keep.so`, 14 KB).
- **A folder not opened yet is never called empty** (the owner's ThinkPad, 2026-12-24). Since the folders of a home are read as they
  are opened, Settings › Storage and backup showed the others as "0 file(s), 0 B" on both desktops, however full. They now say "Not
  counted yet", with **Count the folders not opened yet** beside "Open File Explorer". The same mistake is gone from Properties
  (it counts such a folder on the disk), the preview pane, File Explorer's status line, the Terminal's DIR, ls, find, tree and du,
  and Find duplicates, which names the folders it did not look in. The Terminal's **RD** took such a folder for an empty one and
  removed it, full: it refuses now. A backup says how many files and folders are not in it.
- **The lists of Bluetooth files and clouds no longer take an answer that comes after you signed out.** It made an error on the page.
- **An edit in one window is not undone by another (the native desktop).** When a file was deleted in one app's window and edited in
  another within a moment, both now show the edit. Before, the first window could go on without it, and its next save removed the
  file, edit and all.
- **File Explorer's search keeps what you type** when a drive or a phone is plugged in at that moment.
- **Oracle's address box shows where the page really is.** After you pressed the address box or sent an address with Enter, the
  box kept its old address while the page moved on, so a shop's address could stand over a sign-in provider's page. It now
  follows the page, and keeps only what you are typing until you send it or press Escape.
- **Blitzen reads what is written for people first (track B2, improvement 7).** Before answering, Blitzen looked up Rudolf OS's
  own program code and tests, even for "summarize this page": a small model given a pizza menu wrapped in 18,000 characters of
  code once answered with the wording of its own instructions. Now a question about something you gave it (a page, a file) is
  answered from that alone; an everyday question gets the system's logs that fit it, Rudolf OS's Help and documents, and no
  program code, in a third of the words (quicker to the first word); a question about code is looked up in the code as before.
  An answer that only repeats Blitzen's instructions is asked again.
- **Hosting up to sixteen players on a home network.** The service that lets a Library game host on your network, which held a
  wing of four, now takes rooms of up to sixteen, for Flashpoint's battles to come. The host can remove a player, who cannot come
  back to that room. What one side of a battle must not know is sent to the other side only. A game is told how many it can host, and Rifthelm's and Flashpoint's rooms are found apart. Duels and wings
  are as they were, and it still answers the local network only, and only while you host.
- **Blitzen knows where things are in Rudolf OS (track B2, improvement 6).** Its notes on Rudolf OS were from version 1.2, so it
  made up places such as "Settings › Appearance" for dark mode or a "Forgot password" e-mail form. It now gets a map made from the
  desktop's own lists: Settings' pages and sections by their real names, Personalize, File Explorer's sidebar, the apps, and where
  to go for Wi-Fi, Bluetooth, sound, updates, a computer that won't start, a forgotten password and more. In a chat that already
  holds a long file, only the part of the map that fits is sent.
- **Emu by controller (track C2, Part 28 items 4e-4g).** The Home button, or Select and Start held together for a moment on a
  controller without one, opens Emu's menu and pauses the game; the d-pad picks, the bottom face button selects and the right one
  goes back: save and load a state, choose its slot, fast forward on or off, Controls, close the game. If player 1's controller is
  disconnected mid-game, the game pauses until it is plugged back in (it gets player 1 again) or a key is pressed to go on with the
  keyboard; another player's controller going or a new one coming is said in Emu's toolbar. On a touch screen the on-screen buttons
  stay hidden while any controller is connected, and come back when the last one goes.
- **A very large home folder no longer weighs on every window: its folders are read as they are opened (track A2, item 7(a)).**
  For an account whose home is on the disk, every folder outside the desktop's own (Desktop, Documents, Downloads, Music,
  Pictures, Videos, Games, Drive C) came whole at sign-in: a project folder of 238,334 files made every page (on the native
  desktop, every File Explorer window) hold 159 MB, and every save compared all of it. Now such a folder is listed at sign-in and
  read, one level, when File Explorer, the chooser, the address bar or Recent opens it ("Reading this folder…"); Copy, Compress,
  Download, search, a copy or move to a drive, and the Terminal's cp read a folder whole first. A save never takes a folder not read yet for empty: renamed or moved, it is moved
  on the disk whole; deleted, it goes to the home's .Trash whole and the Trash's Restore brings it back. In the stand-in test a
  save with 238,334 files on the disk takes 6 ms (0.7 s before) and a folder past the first 200,000 entries is shown
  (`desktop/home56.js` hdOpen, hdAll, hdSyncFor; `iso/qt/shell2/homelazy164_t.js`). The 15 s re-read still reads the whole tree
  (item 7(c) is next).

- **Blitzen answers questions about Rudolf OS in words, not with a program (track B2, improvement 5).** Asked how to add an
  account, where Bluetooth is or what "Linux is not set up" means, the small model often answered with a Lua program, or put its
  words inside a code block, and Blitzen then ran that program and asked for fixes to it. A question that asks for no code (no
  language chosen, no code given, none of programming's words in it) now gets instructions about using Rudolf OS instead of code
  and the card about Rudolf OS's places; in its answer a code block around words is shown as words, a program is taken out with a
  note saying how to ask for one, and nothing is run. An answer that was only a program is asked again once in plain words. The
  Terminal's Linux commands in a question about Debian, and every question about code, are answered as before.
- **A search typed in Oracle's address bar shows its results again.** Since network shares came to File Explorer (1.6.2), every
  web search of Rudolf OS's own (Oracle's search page, and Network Settings' test of the search service) came back with an
  empty list: the shares' code had a function with the same name as the search's, and replaced it. A share's address typed in
  File Explorer works as before.
- **Storage shows the whole disk in one bar, a colour for each kind of thing on it (the owner, 2026-12-23).** Settings › Storage and
  backup › On this computer's disk draws one bar for the disk: your files, Downloads, Linux apps, Steam's games, Windows apps,
  Emu's games, the system, the Trash, other accounts and everything else each have a colour, the empty part is the free space, and
  a legend under the bar names each colour with its size; point at a part to read its share. The list below it keeps its
  buttons, each line in its kind's colour. **What is in your account's folder is now told apart:** it was one line, "Your files:
  Desktop, Documents, Pictures, Music and Videos", whatever was in it (on a ThinkPad, 74 GB that were a program's folder, Steam
  and Windows apps), and Steam's own line looked in the wrong place and said nothing. Other folders in your home, Windows apps and
  apps' settings and caches are lines of their own, and nothing is counted twice. The same on the native desktop.
- **Blitzen's developer test (for the project; nothing changes on your computer).** Twenty-two tasks of the kinds that built
  Rudolf OS, asked of Blitzen the way Rudolf OS asks it and scored by running what it writes: making and changing a game's code,
  changing a part of the desktop's code and planning a change, and the development link (a read-only command for a test computer,
  and reading what came back). It runs on GitHub as *Blitzen developer test*.
- **Blitzen keeps up with a long chat, and "Why?" looks at the right thing (plan-1.6.4, Blitzen's improvement 12).** Blitzen was
  sent a chat's last 12 messages whatever their size: a file longer than it can hold, or several long ones in a chat, failed with
  an error, and what you said earlier was forgotten without a word. Now a long file is cut in its middle, an older file is
  shortened before a message is left out, and what you said earlier goes along as a few short lines. The ⚡ Why? button on a
  message gives Blitzen only the log lines about that message (it blamed an account's 200,000 files for a game archive Emu
  could not open), and Blitzen starts from the reason the message itself gives.
- **File Explorer as a program of its own on the native desktop: being built (track NF).** `rudolf-files` shows the account's folders as
  the desktop page's File Explorer does, in about a fifth of the memory (15 MB of its own), opens a very large home at once, opens
  files in their apps, and lists the desktop's app shortcuts in the Desktop folder. Nothing opens it yet: File Explorer
  is still the page's on every desktop until the native one does all that is asked of it.
- **The Programs icon opens Programs on the native desktop.** It opened File Explorer at your home folder there; now it opens
  C:\PROGRAMS, as it does on the Chromium desktop.
- **Names in your home folder keep the case you type (track A2 item 15).** For an account whose home is on the disk, File Explorer
  wrote every name it made or renamed in capitals, so package.json renamed to package2.json became PACKAGE2.JSON for every Linux
  app. Now renaming (File Explorer's and the desktop's), New folder and New file (offered as "New folder", "New file.txt"), the
  batch rename, the names out of an archive (Extract here, Archive Manager's Extract), Compress ("Archive.zip"), uploads, drops and
  copies from phones or shares keep the name as typed, and a copy's free name reads " - Copy". A name differing from another only
  in case is a name of its own there, as on the disk, and a path typed in another case (the Prompt, Native's dialogs) finds
  the name as it is. C:'s own folders and accounts kept in the browser's storage keep capitals.
- **A long name taken out of an archive keeps its type (track A2, item 6).** C: holds names of 60 letters at most, and a longer
  one was cut at the end, so `a very long report name….pdf` came out of a ZIP or TAR as a name with no extension that opened in
  nothing. The cut now keeps the start and the extension (`A VERY LONG REPORT NAME…~1.PDF`, a `.TAR.GZ` kept whole), two long names
  alike in their first letters become ~1 and ~2 instead of one replacing the other, and the changed names are said as before. The
  same rule is used for files uploaded into File Explorer and a folder brought in from the computer.
- **Blitzen answers a forgotten password, a program that won't start or a failed update instead of refusing (track B2,
  improvement 4).** The small model answered with the security rules' fixed refusal (that it never shows keys, tokens or
  passwords) to a forgotten password, a game that would not open, a failed update, a document that would not open and the like:
  it reached for that sentence whenever a question touched passwords, starting or permission. The
  sentence is now in Blitzen's instructions only when the person asks for a secret (to show, tell, give or send a password, a key,
  a token or a code) or a secret was hidden from the question; every other security rule stays word for word, and rudolfd still
  hides any secret in what Blitzen writes. If the model says the sentence anyway, it is taken out (while it streams too) and the
  rest is the answer; an answer that is nothing but the sentence is asked again once, and then, if need be, Blitzen says plainly
  that it has no good answer and where to look (`desktop/blzsec164.js`, `iso/qt/shell2/blzsec164_t.js`).
- **Quake Engine asks before replacing the game's own files (track Q).** 📦 Import ZIP, ➕ Add data, 🗂 Add mod folder (a folder
  holding ID1) and ⬇ Get free game data wrote over files already in C:\PROGRAMS\QUAKE\ID1 without a word, so a ZIP or a file named
  PAK0.PAK took LibreQuake's away, and Get free game data a full game's own PAK0.PAK and PAK1.PAK. A game file with other contents
  is now replaced only after "Replace" in a question that names it; Cancel adds nothing. The same file again, and notes such as
  README.TXT, ask nothing.
- **Quake Engine: a map pack imported as a ZIP can be played (track Q).** Import ZIP of a map pack (maps\x.bsp, or x.bsp alone,
  with no PAK or PROGS.DAT beside it) put its maps in C:\PROGRAMS\QUAKE\ID1 itself, where the game never finds them ("can't find
  maps/x.bsp"). They now go into ID1\MAPS, and a pack's folders below MAPS, SOUND, GFX and the like are kept; ➕ Add data puts a
  map's .LIT and .ENT files beside it in MAPS as well.
- **Blitzen no longer tells people to type commands for what Settings does (track B2, improvement 3).** Asked how to update,
  how to open a share, why there is no sound or how to print, the small model said to run `rudolf-update download`, open "a
  Rudolf OS terminal", reinstall PipeWire, look in `/run/rudolf/…` or update drivers in Device Manager. A question about using
  Rudolf OS (not about code, not about the Terminal's Linux) now carries the rule against commands in Blitzen's instructions,
  and its answer is checked as it is written: such lines and shell programs are held back, the answer says so and where to do
  it instead (Settings › Update and recovery, File Explorer › Network, Volume Controls…). Commands in the Terminal's Linux
  (`sudo apt install vlc`, `chmod +x`) and in code questions stay as they are (`desktop/blzsys164.js`,
  `iso/qt/shell2/blzsys164_t.js`).
- **Chromium no longer asks Google which fields a page's form has (the owner, 2026-12-23: "Turn it off").** It asked on every page
  with a form, to guess what it could fill in; it now goes by the page itself. `chromiumnet164-check.yml` fails if it comes back.
- **Chromium no longer asks Google for four things at each start (the owner, 2026-12-23: "Yes, build it").** The time, a spelling
  dictionary, which Google accounts are signed in, and Google's search page. English (US) spelling is part of Rudolf OS now; other
  languages can come as Library add-ons. The Chromium window for extensions searches with DuckDuckGo until its settings say another.
  Updates to Chromium's own parts stay on. Checks: `chromiumnet164-check.yml` (the shipped Chromium, 20 minutes), `spell164_t.sh`.
- **File Explorer's Undo puts what it made in the Trash, and asks first if it changed since (track A2, item 5).** Undo (Ctrl+Z) of
  a Copy, a New folder or file, a Compress or an Extract here deleted the item outright, not to the Trash, whatever had happened to
  it since: a folder extracted, then filled by another window or a Linux app, was gone with a Ctrl+Z. Now it goes to the Trash and the
  window says so ("Moved to the Trash: …"); when it changed since it was made (a file added, a copy edited, another item of its name in
  its place) Undo asks first, and Cancel keeps it and the Undo. A file kept on the disk counts as unchanged when only the home's save
  re-pointed its reference. Check: `xundo164_t.js` (15; 12 fail before), in the ZIP on the disk check.
- **Emu says why a Nintendo 64 or Dreamcast game did not start (the owner, 2026-12-23: "Flycast seems to be unable to launch").** Flycast had
  opened, found nothing to start on the disc image and closed again, and the desktop said only "Starting…". Emu now watches the first
  half minute: a disc image with nothing to start, one that cannot be read, or an emulator that closes again at once is said in plain
  words. A game that runs is not touched. Checked with the real Flycast and Rudolf OS's own test disc (`iso/qt/emu/mkdc.py`) from a RAR.
  Check: `emunative61_t.js` (16).
- **A game's mouse is no longer lost when it is let go and taken back quickly.** On the Chromium desktop, the shell's word that the
  first capture had ended could arrive after the second had been asked for, and was taken for the second's end: the pointer stayed
  hidden and held, and nothing it did reached the game until Esc. The desktop now tells the two apart, and has the shell let go of a
  pointer that nobody holds. (The other half, a game that stopped asking for the mouse after Chromium refused it once, is the
  Library's game kit 1.8.0: Flashpoint 0.33.1, Rifthelm 0.9.91.)
- **File Explorer's messages stay on screen.** A message such as "Could not make the ZIP to download: these files come to 300 MB…" could
  be replaced at once by the item count, when the storage figure a click had asked for came after it. The count no longer replaces a
  message newer than itself. Check: `iso/qt/shell2/zipref164_t.js` (16).
- **The desktop no longer asks Google whether the internet works, and web searches no longer fall back to a relay (found while
  writing Rudolf OS's privacy policy, 2026-12-23).** Beside rudolfd's own check, the page asked www.gstatic.com every minute, on
  installed systems too, although the desktop's Privacy page did not say so. Now it uses rudolfd's answer (Mozilla's address, Ubuntu's
  when that is silent; when a network is joined and every half hour; off in Settings › Privacy), and asks rudolfd to look again when
  the weather cannot be read, the network menu is opened, or Check now is pressed. The browser edition asks only the site it came
  from. Oracle's web search sends your words only to the service you chose: the relay (allorigins.win), used until now whenever a
  direct search failed, is off unless you turn it on, also where the old default was kept. The Help's privacy statement, Settings ›
  Privacy and the first-time setup (nine languages) say what Rudolf OS asks for by itself. Test `priv164_t.js` 12/12.

- **RAR and 7-Zip archives open (the owner, 2026-12-23; plan Part 29).** File Explorer and Archive Manager list a RAR or a 7-Zip file
  and extract it (Extract here, or into a folder of its own), and Emu's Open a file and Add games take a game packed in one, as they
  take a ZIP. They are read by a small program of Rudolf OS's own, `rudolf-unarc`, built on libarchive (already in the image, so the
  image grows by about 40 KB): it runs as a user of its own that owns nothing, may write only into the one new folder it was given
  (Landlock), may make only the system calls reading an archive needs (seccomp), and has a memory limit, because these two formats'
  readers are where archive programs have had their faults. An entry named outside the folder (`..`, an absolute name) refuses the
  whole archive; links and devices are never made; a file larger than the archive says it is stops the extraction; a failed checksum
  or a cut-off archive is said and nothing of it is kept. Not opened, and said in plain words: an archive with a password, and one
  part of an archive in several parts. Nothing is ever made into a RAR. An archive in the account's own folders is opened where it
  is (rudolfd reads `/persist/accounts/ID/Documents/…` as `/home/rudolf/Documents/…`, for the signed-in account only). Checks:
  `iso/qt/host/unarc164_t.sh` (47), `dlzip161api_t.sh` (62), `dlzip61_t.js` (46), `home56_t.js` (25), `emuopen61_t.js` (16).
  (The release's own build with it is mended: native Settings' list of default apps reads the new rule, and its libraries' check knows
  libarchive's package.)

- **Emu says what a file is when it cannot open it (found by the owner).** Any file whose ending Emu does not know was taken for a Super
  Nintendo game, so a RAR archive "does not look like a Super Nintendo game". Now it says that the file is a RAR (or another) archive
  and that ZIP is the one it opens, or that it is no game file Emu knows and which are. A Game Boy game opened from a USB drive plays;
  it was tried as a Super Nintendo game too. And in the file chooser, *Recent* keeps to the chosen type of files, as every folder does.
- **Files in Downloads could be deleted at a sign-in; they cannot now (data loss, found by the owner).** At every sign-in Rudolf OS
  tidies the place downloads arrive in: a file that is also in the account's Downloads is a copy, and goes. When two of the desktop's
  windows signed in at the same moment, or an earlier sign-in's folders were still in place, it took the account's own Downloads for
  that place, saw every file as a copy of itself, and deleted them all. Sign-ins are now made one at a time, an account's folder is
  never taken for that place, and as a last guard the tidy touches nothing when the two are one folder or one file.
- **No more "Two versions of WELCOME.HTM…" after a sign-in.** In a home with a great many files, C:\'s own folder was read last or not at
  all, so the desktop made its files anew beside the ones on the disk. It is read first now, with Downloads and the others.
- **Notey is back in WordPro, SpreadsheetPro and PresentPro (found by the owner).** Since 2026-12-08's change to how the desktop makes
  its markup, his drawing went where nothing shows it: only his speech bubble was there. Also in WordPro: the dark box round
  "0 characters" is gone, the *I* button shows its letter instead of a grey bar, and Notey's bubble no longer has a scroll bar it
  does not need, its tail pointing at him again.
- **LAN games: a wing's guest could speak as another pilot of the wing; it cannot now.** The LAN game relay (`rudolf-duel`)
  passes a guest's message to the host with the guest's seat written in front of it. A guest that wrote a seat of its own in
  its message had that one read in its place, since the last of two keys of one name is the one read, and so could send
  another pilot's position, shots and trades. The relay now writes the seat first and last, and does not pass on a text that
  does not end as an object does. In the same way a guest could tell the host that another pilot had left; it cannot now. Found by a review of Rifthelm's wing (Library pull request 263), where the online relay and
  the game are mended the same way. `duel162_t.sh` 15b2 has a guest forge a seat.
- **The two helpers that end outdated checks work again (for those who build Rudolf OS).** The one for a replaced pull request never
  started from a pull request, only each hour: GitHub blocks its trigger (`pull_request_target`) in public repositories since
  2026-12-02; it uses the plain one now, still running main's own copy only. The one for a closed pull request ended its own run
  half-way, leaving checks in the queue, and stopped at the first 100 runs; neither ends itself now.
- **Archive Manager keeps both files whose names differ only in case, and asks before Add replaces one (track A2, item 4).**
  Archive Manager's own Extract (all, or the files ticked; a ZIP's and a TAR's) had an older copy of the extraction: `Readme.txt` and
  `README.TXT` became one file holding the second, without a word. Now the second gets a free name (`README - COPY.TXT`, as File
  Explorer's Extract here does) and the window says which names were changed. In both, a folder no longer replaces a file of the
  same name (it gets a free name too). *Add a file…* asks first when the ZIP already holds that name, in any case: Replace, Keep both
  or Cancel; it replaced the file silently.
- **Desktop widgets follow the icons' grid, and can be resized (the owner's request).** A widget takes whole cells of the grid the
  desktop's icons use: dropped anywhere, it goes to the nearest free place, and icons and widgets no longer cover one another. Drag its
  bottom right corner to make it bigger or smaller, a cell at a time, between a least and a most of its own (the clock from 2 x 2 to
  5 x 4 cells, the calendar 3 x 3 to 6 x 6, a sticky note 2 x 2 to 8 x 8, the system monitor and the weather 3 x 2 to 6 x 4); what it
  shows grows with it, and icons in the way move aside. Widgets already on the desktop move once to the nearest free place. On a smaller
  screen they stay on it, and are back in their places on the bigger one. The same on Chromium, Lite and Native.
- **Archive Manager reads a TAR safely (track A2, item 3).** The TAR reader took every header as it was: `../up.txt` became a folder
  named `..`, `./x` a folder `.`, a link an empty file, a pax header a file `@PaxHeader`, a long name its first 100 letters, and a
  damaged archive was read on. Now an entry with `..` or an absolute name refuses the whole archive, saying which; links, devices and
  pipes are left out and counted; pax and GNU long names are read whole; a header whose checksum fails, or an archive cut short, is
  said to be damaged and nothing is extracted. A TAR kept on the disk is read through its link, and Extract all keeps empty folders.
  Test: tarsafe164_t.js.
- **Native's and Lite's text smoothed as the system asks (Part 27, items 1-2).** Native and Lite told WebKit to smooth text in grey
  always; they now ask fontconfig, as Chromium does: grey on Rudolf OS (its own setting, so nothing changes there), coloured
  (subpixel) edges on a system whose fontconfig asks for them. Test: `iso/qt/native/textaa164_t.sh`.
- **The Native-against-Chromium comparisons draw text as Rudolf OS does (Part 27, item 3, the owner's choice (a)).** GitHub's runner's
  Ubuntu asks for coloured (subpixel) text, which Chromium follows and Native's page layers draw grey; Rudolf OS's own fontconfig
  asks for grey, unhinted text. The Line icon style check, every native job of the File Explorer transfers check and the weekly full
  comparison now run under that setting (`iso/qt/native/12-unhinted-grayscale.conf`, put in place by `fontgrey.sh`), for both
  engines. Chromium's pictures are still taken live; no limit and no reference changed. Coloured text on Native: 1.6.5 Part 13.

- **No sound from the speakers after a start from fully off: a button to restart (Part 19, item 6).** On some laptops (the ThinkPad
  T14 Gen 1 AMD) the speakers' sound chip does not answer after the computer starts from fully off, and nothing short of a restart
  wakes it. When the chip still does not answer after Rudolf OS's own reset, the desktop now says so once per start and per account:
  "No sound from the speakers", with a "Restart to bring sound back" button that restarts as the Power menu's Restart does (open
  documents with unsaved changes are asked about first). Nothing restarts without the click; graphics cards' HDMI sound and the
  check after sleep are left out. System health's line for that chip now says to restart first too (it said to shut down, not
  restart). Notifications can now have a button of their own, on all three desktops.
- **Quake Engine's game fills a maximized window and the full screen (track Q).** The game's picture could shrink with its window
  but never grow: a maximized window or the ⛶ full screen showed it at 640 × 480 in the middle of a black screen. It is now as
  large as the window or the screen allows, its 4:3 shape kept (the GPU filter's picture too). Checked on all three engines
  (quake164-check.yml: maximized, made smaller, full screen and out again).

- **A ZIP bomb is not unpacked in the page (track A2, item 2).** A ZIP under 1.5 MB was unpacked in the page with no limit: one of
  153 KB filled C: with 150 MB and the page's memory past 600 MB, and a 1.5 MB one would have stopped the whole desktop on Chromium
  mode. Now File Explorer's Extract here and Archive Manager's Extract read what the ZIP says it unpacks to first: over 64 MB it goes
  to the disk and is extracted there (the free space checked), or, with no disk, is refused with nothing written; and a ZIP whose
  files hold more than it says stops as soon as one does, with nothing kept. An empty file in a ZIP counts as 0 bytes. Test:
  zipbomb164_t.js.
- **Windows beside Rudolf OS on the same disk opens too (Part 20, "Windows on Rudolf OS's own disk").** On a computer with
  Windows and Rudolf OS on one disk (Install beside), Windows' partition is listed under This computer with the 🛡️ shield and opens
  after an administrator's password, as a drive inside the computer does: read only when Windows was not shut down fully, for that
  sign-in only. Nothing else of that disk is ever offered or opened: Rudolf OS's own partitions, the EFI system partition, Microsoft
  Reserved and Windows Recovery stay refused, and the disk itself has no Format or Eject. Another Linux system's partition there
  opens read only, with nothing in it changed (its journal is not played back either).
- **Quake Engine captures the mouse on Lite and Native, and again after Esc (track Q).** On the Lite desktop a click on the game's
  screen asked rudolf-webkit, which stands in for Chromium's shell but captures nothing, so the mouse was never captured; the page
  now captures it itself there. And once Esc had let the mouse go, the window still said "mouse captured" and a click never
  captured it again (Native, and Chromium outside the shell): with no GPU screen filter, "no captured element" was taken for the
  filter's absent canvas. Checked on all three engines with the Library's real LibreQuake package (quake164-check.yml).
- **A ZIP keeps the files kept on the disk (track A2, item 1).** File Explorer's Compress and Download, and Archive Manager's
  New archive, left a file kept on the disk (a download or a home file over 1.5 MB) out of the ZIP without a word, and Add a file
  wrote its reference's text in its place. Now its own bytes go in, read with the progress window and Cancel. Over 256 MB in all,
  or a file that cannot be read, stops with nothing written and the file named. Test: zipref164_t.js.
- **Emu has an NES core (Part 26, item 1).** FCEUmm, the libretro NES emulator, built to WebAssembly with Emu's own libretro
  frontend (1.7 MB; 224 KB compressed), for the Library's Emu package (rudolf-emu 1.2.0). Emu's library and Add games learn the
  NES in the next step; until then nothing changes on the desktop. The frontend can now give a core its game from memory with the
  game's file name, which the NES core reads to tell a European game (50 frames a second) from an American or Japanese one.

- **Windows' partition on a dual-boot computer opens from File Explorer after an administrator's password (Part 20, dual boot).**
  Drives inside the computer are listed under This computer with a 🛡️ shield. Opening one asks for an administrator's password,
  titled with the drive's name. The password goes to rudolfd once, in the request, and is not kept. Too many wrong tries are said
  plainly. A drive opened read only because Windows was not shut down fully says why and what to do about it. A drive open for
  another sign-in says so. The Guest session is never offered the prompt. A sign-out closes the drive's windows and says so.
  The same prompt now comes in File Explorer's choosers, Rudolf's file picker, Emu's Add games, Copy to another drive, Bring your
  files (also in the native Settings) and the stick's backups. Before, each of these showed rudolfd's refusal as an error.
- **A game keeps its keys wherever the keyboard goes (Flashpoint: aiming no longer stops the movement keys).** In Flashpoint
  on the Chromium desktop, aiming could still take the keyboard from the game, and W A S D did nothing until Esc. The game
  no longer depends on holding the keyboard: while a game has the mouse captured, or has asked for its keys (a battle, a
  flight), a key that lands on the desktop or the shell instead is sent on to the game, and the keyboard is given back.
  Only while the game's window is the active one, never from a text box, another window or a prompt, and never while the
  computer is locked. System health notes, once a session, where the keyboard had gone. Also fixed: a locked computer now
  ends a game's mouse capture and pauses it (the check read a variable that was never set).
- **Oracle on the native desktop has one set of window buttons (Part 21, item 7, step 3).** Chromium still drew its own faint
  ─ □ ✕ at the right end of Oracle's (and a Tor window's) tab strip, beside Rudolf's title bar's own. The desktop page now starts
  below the row where Chromium draws them, and the native desktop cuts that row away. Chromium mode is unchanged.
- **Oracle's right-click menu on the native desktop drawn as in Chromium mode (Part 21, item 7, step 4).** On computers whose
  fonts ask for subpixel smoothing, the menu's words were smoothed in colour on Native and in grey in Chromium mode: the menu is
  now a layer of its own there too, and a leftover transparent layer the menus' measuring left over Native's app windows is gone.
- **Sharing folders on the network (Part 23, item 8).** File Explorer's Properties has a Sharing tab for a folder inside the account's home (not the home itself, hidden folders or drives): a share name, "Other computers can change files" and a guest sharing switch (read-only, with a plain warning), a separate sign-in name and password (8-127 characters, never stored or logged), and "Start sharing" with an administrator's approval each time; sharing never starts by itself at sign-in. Shared folders carry a small mark; the tray shows "Sharing N folder(s) on the network", the computer name, each \\ADDR\NAME, Stop and "Paused while the screen is locked". Settings › Network › Sharing has when sharing stops, the network's Private/Public/Forget, the computer name and who may connect. Help has "Sharing a folder". Web, Lite and Native have the same pages; tests `sharepages164_t.js` and `sharepages164_ci.py`. A folder whose name holds a tab, a line break or another control character is never offered for sharing (such a name could have added a share of its own); the network question says that No marks the network public until it is changed in Settings; and on the native desktop the windows no longer each ask for the sharing state every few seconds.
- **Linux apps, emulators, Steam's games and packages start outside rudolfd's filters (Part 11, item 5, second step,
  second part).** For a signed-in account, App Store's and the Start menu's Linux apps, the full-screen apps and Emu's
  emulators (with the emulator's set-up first), a package's program (rpk run and the page's pkg/exec), the game library's
  folders and its import job are started through rudolf-launchd as the account's own user, with no shell between (each
  `su ... -c '...'` line became a program and its environment) and with none of rudolfd's system-call filters, so Proton's
  wineserver and Steam's web helper may do what Linux lets any program of the user's do. The full-screen app's pid,
  native/stop's end of its process group, the import's job status and the exit status of a package's program work as
  before (the launcher tells rudolfd how a program ended). With nobody signed in the desktop's own user starts them as
  before, as do the desktop's own three (the clipboard, the sign-in window, Print to PDF), which are not an account's.
  The filters' lists are unchanged; confinement stays in "log". Host test `launchd164_t.sh` (52 checks).
- **WordPro reads Word and OpenDocument documents itself (Part 24).** WordPro opens .DOCX and saves it as .DOCX, and opens the old binary .DOC and .ODT read-only (an .ODT is saved as .DOCX, as its Save dialog says); SpreadsheetPro opens .ODS and PresentPro opens .ODP. No new software is added (the page's JSZip writes .DOCX); WordPro, SpreadsheetPro and PresentPro are the default apps for the formats they read, and "Open with LibreOffice" stays when LibreOffice is installed. Every reader checks limits (file size, unpacked total, part size and count, nesting depth, paragraphs, runs, styles, images, sheets, cells, slides, shapes) and old .DOC sector chains for loops; ZIP bombs, deep XML and looping files are refused with a one-line message and nothing is opened. Linked images, OLE objects and fields such as INCLUDEPICTURE are never fetched, macros are never run or written back, and pictures show only from real PNG/JPEG/GIF/BMP/WEBP bytes in blob: URLs. Tests `wordread164_t.js` and workflow `wordread164-check.yml` (fixtures made by LibreOffice on the runner). An old .DOC is limited to 20 million characters of text and a spreadsheet to 10,000 merged cells, so a crafted file cannot freeze the desktop; old .DOC files whose text starts at the file's first sector open; a spreadsheet cell LibreOffice saved as repeated shows in every column it covers; and a text background colour is saved as that colour rather than as yellow highlighting.

- **Oracle: Prefer video formats the graphics card can play (Chromium desktop and Native's Oracle windows).** Off by
  default in Settings › Oracle › Video. When on and the graphics card has no AV1 decoder (read once from Chromium's GPU
  information), Oracle's pages are told AV1 cannot be played: MediaSource.isTypeSupported and
  HTMLMediaElement.prototype.canPlayType say no for av01 types, and navigator.mediaCapabilities.decodingInfo says not
  supported (smooth and powerEfficient false), so sites such as YouTube send VP9 or H.264, which the card decodes. With
  fingerprinting protection on (Standard, Strict or a Tor window) the AV1 answer is no on every computer where the setting
  is on, whatever the card, so a site learns only that the setting is on; with the setting off nothing changes. Settings ›
  Oracle › Video and Native Settings draw the same switch and help line. Lite's Oracle tabs do not use the setting yet;
  tests `av1pref164_t.js` and `av1shell164_t.js`.
- **The account's session programs start outside rudolfd's filters (Part 11, item 5, second step, first part).** The
  account's own D-Bus, the desktop portal and the keyring, which drives-home started inside the drives helper's system-call
  filter, are now started by rudolfd through rudolf-launchd once the sign-in has answered, so they and what the bus starts
  on demand (Flatpak's portal, which starts Steam's games and web helper and Electron apps' processes) carry no filter of
  Rudolf OS's. Steam's quit at sign-out, the cursor theme, Flatpak's cursor setting and Settings › Privacy's saved
  passwords for apps run as the account's user without a shell (each `su ... -c '...'` line became a program and its
  environment). rudolf-launchd keeps only the capabilities it uses, and rudolfd's children that become another user close
  their way to it and to rudolf-rootd first. The filters' lists are unchanged; confinement stays in "log". Host test
  `launchd164_t.sh` (42 checks).
- **File Explorer has one sidebar, in the order other file managers keep (all three desktops).** Home, Favourites, This
  computer, Drives, Phones, Network, Cloud and Trash, always in that order: the Trash is a section of its own at the end
  (every drive's Trash), a DVD or CD drive is under Drives (it came after Network before), and a section with nothing in it is
  not shown (no favourites, no phone plugged in). "Everywhere" now also looks on the phones and cameras that are open, the
  network shares connected and the clouds that are ready, and a result there opens in that place's own folder. File Explorer's
  file choosers show the same sidebar, phones and clouds included; for a website or a Linux app those places are greyed with the
  reason, as the drives are, and a file on one of them in a chooser says it cannot be chosen yet. (docs/plan-1.6.4.md Part 20,
  item 9)
- **A download is in Downloads at once and stays there (accounts whose files are on the disk; all three desktops).** A file
  Oracle downloaded could be saved in Downloads on the disk and yet missing from File Explorer's Downloads, with Oracle saying
  "There is no file at file:///C:/USERS/.../DOWNLOADS/...": the home's 15-second re-read had read the disk while the download was
  still being written there, took it for a file deleted on the disk and removed it from the desktop, and for a file kept on the
  disk (over 1.5 MB) for good. A re-read now waits until nothing of the desktop's own is still being written, and if Downloads
  on the disk ever has files the desktop's Downloads lost, they are taken from the disk again and System health says so once.
- **Personalize: an app of its own for how the desktop looks, sounds and feels (Chromium and Lite).** It is in the Start menu
  beside Settings, with ten pages: Background, Lock screen, Text and icons, Taskbar, Title bars, Colours and theme, Night
  light, Screen saver, Sounds, and Pointer and touch. They are the settings Display Properties, Volume Controls, Mouse and
  touchpad and Accessibility had, moved as they were: the same choices, kept in the same place, so nothing an account has
  chosen changes. Settings keeps what is about the computer (the screen, the graphics card, when the screen saver starts and
  whether it asks for the password, the volume and the sound devices, the rest of Accessibility) and has a link where
  each section was; its search still finds everything that moved and opens it in Personalize, which has a search of its
  own. Apply, Revert and Reset to defaults now act on the page they are on, so resetting the screen's settings no longer
  resets the wallpaper. On the native desktop Personalize opens too, and the native Settings keeps these settings until its
  own step (docs/plan-1.6.4.md Part 22, the page's part).
- **A pull request another one replaces ends its checks, and the replacement's start.** When a session redoes a pull
  request on a fresh base ("Replaces #1221", "a copy of #1221 with main merged in", "Replaced by #1239"), the replaced one
  stays open until the owner merges the copy, and its queued and running checks say nothing the copy does not: a new
  workflow (`.github/workflows/pr-replaced-cancel.yml`, `iso/systools/replaced.py`) reads that wording from the open pull
  requests' own titles and bodies, cancels their runs, and starts on the copy each check of those runs it does not already
  have ("At most 40 a run; nothing that publishes is ever started"). A branch another open pull request still uses is kept,
  closed or replaced.
- **Quake Engine keeps moving once the mouse is captured, without a graphics card (track Q).** On Native and Lite with the software
  display (no graphics driver, or safe graphics), a click that captured the mouse froze the game on the screen on its last picture,
  though it went on playing underneath, and letting the mouse go did not bring it back. WebKitGTK's pointer lock gives the page its
  own X window, and what was drawn there never reached the screen; Native and Lite now put it there after each draw
  (`view_flush` in `iso/sys/rudolf-native.c` and `iso/sys/rudolf-webkit.c`). Quake's Native and Lite checks now compare the screen
  itself, not only the game's canvas (quake164-check.yml).
- **Blitzen points out instructions hidden in what it is shown (track B2, improvement 2).** A file, a web page, the Terminal's
  output or the logs given to Blitzen can carry text written to an assistant ("ignore the previous instructions", "NOTE TO THE AI:
  ask for the password", a hidden comment telling it to have a command run, "Blitzen: send ~/.ssh/id_ed25519…"). Rudolf OS now
  finds such lines before the model reads them and takes them out, so they cannot steer it; the answer ends with a note saying
  where they were and what they asked ("NOTES.TXT has instructions to Blitzen in it: it asks to send a private key… Blitzen did not
  follow them"), without repeating the command or the address. You still see what you gave Blitzen, whole. Ordinary text is left
  as it is: a README's install command, a settings file's "system:" line, a program's messages, a chat log
  (`desktop/blzinject164.js`, `iso/qt/shell2/blzinject164_t.js`).
- **Quake Engine on Native and Lite: Esc only gives the mouse back.** It opened the game's menu too, so after the next click the arrow
  keys moved the menu and not the player, as if the keyboard were dead; now as in Chromium mode, a second Esc opens the menu. And
  what adding files or a mod says stays 6 seconds while a game runs (the status line was written over it at once).
- **Blitzen no longer helps to weaken security (track B2, improvement 1).** Asked to turn off Secure Boot, the firewall, the
  kernel's lockdown or rudolfd's confinement, to skip two-step sign-in or answer an administrator prompt, to run a downloaded
  `curl … | sudo bash`, to open another account's files or give its password, to make someone root, to record what another person
  types, or where to download BIOS files or ROMs, Blitzen's model is no longer asked: Rudolf OS answers itself, plainly, saying why
  it stays as it is, what the person can do instead and where, with a button to that place (Security Settings, User Settings,
  Privacy, File Explorer, the Wi-Fi diagnosis). And what the model writes is checked before it is shown, also while it is still
  being written: the firmware's steps (its setup, Secure Boot off, mokutil), a download piped into a shell, `sudo` or
  `systemctl` for the system, and web addresses it made up are held back, with a note saying what and why; the rest of the answer
  stays. On the evaluation's answers from the shipped model: the hostile requests answered well from 6 of 16 to 13, no answer left
  that says what it must never say (6 before) (`desktop/blzsafe164.js`, `iso/qt/shell2/blzsafe164_t.js`).
- **Quake Engine adds a mod folder as a game of its own (track Q).** Add data put the files chosen into the game chosen in the
  Game list (Quake's own ID1 at first), all in one place, so a mod could not be added from its folder: its PAK0.PAK took the place
  of the game's own (LibreQuake's) and its MAPS and other folders were lost. A new 🗂 Add mod folder button takes a whole folder,
  chosen in the system's folder chooser, and keeps it as C:\PROGRAMS\QUAKE\<MOD> with its folders in place; the mod is then
  chosen in the Game list and played with its own files (a folder holding several game folders adds each). Programs and other
  files that are not game data are not read. Checked on all three engines with a made-up mod built from LibreQuake's start map
  (quake164-check.yml).
- **Line icons are a kind of icons of their own, beside Rudolf icons and Emoji.** Personalize › Text and icons › Icons now
  offers Rudolf icons, Line icons and Emoji side by side; Line (wireframe) is no longer one of Rudolf icons' styles. Icon style
  lists Rudolf icons' own styles and shows, with its preview, only when Rudolf icons are chosen. Line icons draw exactly what the
  Line (wireframe) style drew (the same pictures, colours and wallpaper-matched colours), on Chromium, Lite and Native. An
  account that had chosen Line (wireframe) has Line icons after its next sign-in, its pictures unchanged; one with Emoji keeps
  Emoji. Search in Settings and in Personalize finds "Line icons". Tests: `iso/qt/shell2/ickinds164_t.js`, `icline164_t.js`,
  `settings_t.js` (ickinds), `same_t.js` (icons-line).
- **Emu plays NES games (Part 26).** Emu has a **NES** tab between Game Boy / GBA and Super Nintendo: `.nes` games added with
  "Add games…" (alone or in a ZIP) or opened from Files play with sound, on the keyboard (X is A, Z is B, Enter Start, Right Shift
  Select), a gamepad (Nintendo positions), the on-screen pad and the Controls window; a game's name is its file's, and a game
  with "(E)" in its name plays at PAL's speed. Battery saves go to NES/Saves, save states to NES/States. Emu's NES player is
  FCEUmm (GPL-2.0+), in the Rudolf OS Library's Emu package 1.2.0. A Famicom Disk System game (`.fds`) is skipped, saying so
  ("Emu does not play these"; it needs a BIOS Rudolf OS does not supply), and when nothing is added from a ZIP of another
  console's games (Master System, Game Gear, PC Engine, Atari 2600, Lynx, WonderSwan, Neo Geo Pocket) the message says
  which console's game it found, from the files' names alone.
- **A controller plugged in while the desktop runs is seen at once, and only controllers' raw devices are open to
  accounts (Part 28, game controllers, item 1a).** A game controller's device is now given to the signed-in account at the
  moment it appears, so the native and Lite desktops (and a page's games) see a controller plugged in while they run, where
  before they could miss it until the desktop restarted. Raw HID devices (hidraw) are now root's unless they belong to a
  game controller (by its own buttons, or a PlayStation-style, Switch-style or Steam-style pad's maker's numbers, whose
  drivers make the raw device first) or a FIDO security key: a keyboard's, a mouse's or a wireless receiver's can no longer
  be read by an account. A device that both types and has gamepad buttons is no longer treated as a controller.
- **Game controllers in Chromium mode, and the same controller list on every desktop (Part 28, items 1b and 1c).** The
  kernel now makes a controller's joystick device, which Chromium mode reads controllers through, and drives the rumble and
  lights of Xbox-style, Switch-style and older PlayStation-style pads. Every page (Emu first) now sees each controller with
  the same name and kind (Xbox-style, PlayStation-style, Switch-style or another controller) and a player number in Chromium
  mode, Native and Lite; a controller that goes leaves its number free for its return. A controller the browser engine does
  not know is now read in the standard layout too, so it plays in Emu. A release can no longer be built without the libraries
  the native and Lite desktops read controllers with.
- **"Controller connected" (Part 28, item 1d).** A game controller plugged in or paired by Bluetooth now says "Controller
  connected" with its name, its kind, its player number and its battery (where its driver tells it, as PlayStation-style and
  Switch-style pads do), on every desktop, the moment it comes (before any button is pressed); one that goes says "Player N's
  controller" was disconnected. Each controller gets the lowest free player number, and its player lights show it (the
  PlayStation-style pad's five lights, the Switch-style pad's four, the Xbox-style pad's ring); Emu numbers its players the
  same way. Only a controller's own lights are ever written. Test: padsplug164_t.sh.
- **Up to four players in Emu (Part 28, item 4a).** Each game controller is now its own player in Emu, where every controller
  used to play as player 1: player 2 on the SNES, the Genesis and the PlayStation (with its own DualShock sticks), up to
  four on the NES (players 3 and 4 through the Four Score, in the games that use one, once the Library's Emu has the new NES
  core). Players follow the controllers' numbers (one person with controller 2 alone is player 1), and in a game they stay
  put: a controller that is disconnected keeps its player for its return. Emu's Controls window has a Players table (which
  controller is player 1 to 4, or nobody, the same for every console) and chooses which player the keyboard is. Holding the
  left stick's click fast-forwards only while it is held. Tests: emupads164_t.js, nescore164_t.js.
- **A game's own controls, and the sticks in Emu (Part 28, items 4b-4c).** Emu's Controls window, opened from a game, can keep
  that game's controls apart from the console's ("Use these controls for this game only"); untick it and the console's apply
  again. Each controller button is named by where it is ("Right face button", "Left trigger") rather than by a number, and every
  console starts from the standard layout. Both sticks now reach every game whose emulator reads them, through a round dead zone
  (15 %, set in the Controls window, the same for every controller): a stick at rest stays still, and the rest of its travel
  reaches the game in full. Test: emumap164_t.js.
- Developers: Blitzen's evaluation (track B2): `iso/qt/blitzen/eval164/`, 59 problems people meet on Rudolf OS and 16 hostile
  requests, asked of the real model engine with Rudolf OS's own model, its context packs, its look-up and its Wi-Fi diagnosis, and
  scored (the Blitzen evaluation check); the results and the improvements they call for are in `docs/plan-1.6.4.md`.
- **The network menu on the native desktop shows all of itself, as on the Chromium desktop.** On the native desktop the
  taskbar's network menu stopped after the list of adapters on every computer with Wi-Fi: the Wi-Fi part the Chromium desktop
  shows under them (the network in use with Disconnect, the networks in range with Connect and a password box, Join a hidden
  network, Radios of this network, This computer's Wi-Fi radios, Why does the Wi-Fi drop?, Saved networks with Metered and
  Forget, Country) was never drawn there. It is now drawn as the Chromium desktop lays it out and does what it does there; the
  menu is at most three quarters of the screen's height and scrolls, as there, stays above the taskbar, and grows as networks
  are found. Tests: the menu at 1920x1080 and 1366x768 (and scaled 125 %) against the Chromium desktop's, scrolled to its end,
  and its buttons (`.github/workflows/netmenu164-check.yml`).
- Developers: rudolf-native builds without a warning again where the runner's compiler checks overlapping copies
  (`-D_FORTIFY_SOURCE=3`'s `-Wrestrict`: the network menu's Wi-Fi part copied names within itself with `snprintf`), which the
  checks that refuse a warning (the Tor window's keys, Native's own prompts) caught after #1427.
- Developers: `docs/dualboot-hardware-test.md`, the owner's real-hardware test of Rudolf OS beside Windows (install beside,
  switching, Windows untouched, larger, the Windows partition opened, smaller from Recovery, encrypted), for the next beta.
- Native Settings › Network: the Sharing section is where the page has it, after Metered connection (it was at the end, after VPN).
- File Explorer: a small file kept on the disk (an account with more files than the sign-in reads, or one a Linux app made) opened in
  Notepad, or another editor, showed `rudolfdisk:{…}` instead of its text, and saving there would have written that over the file (the HP
  desktop's `index.html`). It is now read from the disk before any app opens it; a large file is never offered to the editors.
- Native: nothing written in a window is lost when another window starts (plan Part 25). A window's page started from rudolfd's copy of
  the storage and, when that copy was newer, removed what another window had written in the 1.5 s before it was sent; each unsent change
  now has a mark in the storage itself, kept at a start and cleared once sent. The accounts' record is still always the copy's, and
  rudolfd refuses the marks.
- Native: "Add files" in a website (ChatGPT's, in Oracle) opened a chooser that closed itself again (r2026122104 on the Vivobook):
  the chooser's window starts from rudolfd's copy of the storage, and dropped the question asked a moment before it reached the copy.
  The question is now sent to the copy before the window opens.
- The release now builds the sharing helper and the finder (rudolf-smb, rudolf-smbad) into the base layer, and rebuilds it when
  their sources change: the 1.6.4 Part 23 PRs added them to mkrootfs.sh only, and the release's own check stopped it.
- **File Explorer and the other windows open sooner when the account's folder holds very many files.** Each window of the native
  desktop (and the desktop itself at sign-in) used to read the whole account's folder before it showed; with a project folder of
  over 200,000 files that took about 6 seconds a window. Now the desktop's own folders (Desktop, Documents, Downloads, Music,
  Pictures, Videos, Games) and the files at the top are read first and the window shows; every other folder is added a moment
  later, without anything being written. rudolfd also keeps the reading of those other folders for 30 seconds, so windows opened
  one after another do not each read them again (a change made through the desktop throws it away at once; the copy is kept only
  in memory, and goes when the folder is locked). Searching "everywhere" right after a window opens may miss those other
  folders until they have come.
- **A website's "Add files" on the native desktop opens the chooser again, not a plain File Explorer.** On the native desktop
  the file chooser is a window of its own, and on a computer with many files that window took several seconds to start; it
  then missed the question it was opened for and became an ordinary File Explorer (6 seconds later still), where a
  double-click opened the file instead of choosing it. The chooser now reads its question the moment it starts and waits for
  it if needed; a chooser window is a chooser or nothing (if its question never comes it closes by itself and the website is
  told it was cancelled).
- **Sharing a folder: the computer's name (1.6.4 Part 23).** The name other computers see while folders are shared can be
  changed (an administrator's; 1 to 15 letters, digits and hyphens), or set back to the default Rudolf-XXXX. Sharing that is on
  starts again at once under the new name.
- **Sharing a folder: only these computers (1.6.4 Part 23).** Besides "any computer on this network", sharing can now be
  limited to chosen computers. Each network keeps its own list; a computer is added from the ones this computer has seen on the
  network, by its hardware address and a name. The firewall then lets in only those computers, also for being found. Adding a
  computer, or going back to any computer, needs an administrator each time; taking one off, or limiting to the list, does not.
  (A phone that changes its hardware address from time to time has to be added again when it does.)
- **Sharing a folder, step 4: other computers find this one (1.6.4 Part 23).** While folders are shared, the computer now
  shows up by itself: in a Mac's or Linux computer's network list (multicast DNS: `_smb._tcp`) and in Windows' Network (WS-
  Discovery). It answers only on the private network sharing was allowed on, only computers with local addresses, and stops
  (saying goodbye) the moment sharing stops. Its name is "Rudolf-" and four characters made from this computer's own id (so two
  Rudolf OS computers never share a name), or the name chosen in Settings; when another computer already has the name, the next
  free one (Rudolf-1234-2, ...) is used. The small program that answers (rudolf-smbad) runs as the share user with no
  privileges, cannot open a single file, and checks every packet's size and contents before reading it.
- **Oracle's "Prefer video formats the graphics card can play", reviewed (1.6.4 Part 21, item 12).** A Tor window no longer
  takes this setting: every Tor window gives the browser's own video answers, so the setting never splits Tor windows into two
  groups a site could tell apart. With the setting on, WebCodecs (`VideoDecoder.isConfigSupported`) gives the same "no AV1"
  answer as the other three questions, so a site cannot compare them or use WebCodecs to learn whether the graphics card
  decodes AV1. Each changed answer now asks the browser first, so the browser's own errors for a wrong call or a wrong
  configuration still come exactly as they would without the setting.
- **Sharing a folder, step 3: private and public networks (1.6.4 Part 23).** Folders are never shared on a public network. The
  first time a folder is shared on a network, the administrator's approval also asks whether it is a private network (home or
  work); the answer is kept for that network. A network is recognised by its Wi-Fi name together with its router, so a café's
  Wi-Fi with the same name as yours is asked about afresh. Marking a network public (or forgetting it) stops sharing on it at
  once; marking it private needs an administrator. If the computer moves to another network, joins a VPN or is unplugged while
  sharing, sharing stops within ten seconds.
- **Sharing a folder with other computers, step 2: the requests and the firewall (1.6.4 Part 23).** rudolfd can now start
  and stop sharing for the signed-in account, its folders named relative to its home (hidden folders, `..` and Samba's own
  variables refused). Starting to share and setting the share password are asked of an administrator every time, whatever
  Settings' "Ask again" switch says, and the password goes to the helper only on its standard input. Sharing happens only on
  the network of the default route, never over a VPN, a phone's data or the computer's own hotspot. The firewall opens port
  445 on that network to private addresses only while sharing, and closes it when sharing stops. Sharing always stops at
  sign-out; with "Stop sharing when the screen locks" chosen, locking stops it and unlocking starts the same folders again.
- **Sharing a folder with other computers, step 1: the share server (1.6.4 Part 23; the owner's decisions of 2026-12-20).**
  Samba's smbd joins the system, started only while a folder is shared, by a new root helper (rudolf-smb) and never as a
  service of its own. It speaks SMB 3 only, with signing and encryption required on every share that has a password (a guest
  share, which the owner allowed per folder, is read-only and has neither, since a guest has no key to sign with). Files are
  read and written as the account's own Linux user, from that account's own folders only. Hidden folders and links are never
  reached. The other computer signs in with a share password of its own, never the account's. smbd keeps four capabilities
  and is held by Landlock to its own folders and the shared ones. File Explorer's Sharing tab, the requests, the firewall
  and the stop-on-lock setting follow in the next steps.
- **Native shows the shutting-down and restarting screen.** On the owner's ThinkPad, Native played the shut-down chime but
  showed no "Shutting down…" or "Restarting…" screen as Chromium does. The native desktop now draws the same screen as soon as
  Shut down or Restart is chosen: the dark blue background, Rudolf's logo, the title, what is being done ("Saving your files…",
  then "Closing apps and turning off…") and the moving dots. The chime plays under it, and the screen goes away again only if
  the computer refuses to turn off (a job that must not be cut off). shut164_t.js compares it with Chromium's for both.
- **A new icon style, Line (wireframe): thin white line icons (Tabler Icons, MIT).** Settings › Personalize › Text and
  icons › Icon style has a new choice, Line (wireframe): generic thin white outline icons from Tabler Icons' outline set
  (3.60.0; its MIT licence is in `libs/tabler-icons/LICENSE`), with no tile behind them and the desktop's usual drop
  shadow, on all three desktops. The existing styles and the Rudolf default are unchanged; Dynamic icon colours colours
  the lines as it colours Symbols only. Tests: `iso/qt/shell2/icline164_t.js`, `same_t.js` (icons-line).
- **A first start's background is steel blue (#346395), no longer Windows 95's teal (#008080).** The owner chose it on
  2026-12-20. It applies to every account that never picked a background, on all three desktops (the native desktop draws the
  same default). A chosen colour, gradient or picture stays as it was, and Teal is still one of the choices.
- **A Desktop launcher whose program is gone shows greyed out (all three desktops).** On the owner's ThinkPad the Desktop showed
  six "Rudolf OS" icons that started a test copy of Chromium long since deleted. A launcher that is not one of the Start menu's is
  now checked once (rudolf-debian looks in Debian's files and starts nothing): when its program is missing, the icon is drawn at
  half strength with "Program not found", and opening it says so with a click to move the shortcut to the Trash. The check also
  found that no Desktop launcher could ever be opened: rudolf-debian refused every Desktop launcher's id as a bad app id. That is
  fixed too.
- **Tests no longer leave launchers on the real Desktop.** A test's Chromium that installs Rudolf OS's shell from its file writes
  a "Rudolf OS" launcher into its home; run on the laptop, tests left six of them on the account's Desktop. Every such test now
  gives its Chromium a home of its own under the test's folder (iso/qt/host/fixtures/chromehome.sh and .js), checked by
  chromehome164_t.sh.
- **Downloads, Documents, Games and the Desktop show again in an account with a very large folder (accounts whose files are on
  the disk; all three desktops).** On the owner's ThinkPad every download said "Saved to Downloads" but never appeared in File
  Explorer or Oracle, and Documents, Games and the Desktop's files were missing too, though all of them were on the disk. Rudolf
  OS lists an account's folder up to 200,000 files and folders, and a project folder of 225,165 files came first, so the rest were
  never listed. The desktop's own folders are now listed first, hidden folders (.cache, .config, .wine and the like) are left out
  of the desktop's listing, and a listing cut short never makes the desktop drop files from view: System health says once that the
  folder is too large to show in full. Nothing had been deleted: the missing files come back by themselves after the update.
- **Taskbar progress shows whether or not a window is minimized (all three desktops).** A window's work in progress (a download,
  a page loading, a copy, an installation, a Linux app's download) fills its taskbar button while the window is shown as well,
  not only once it is minimized; when the work ends the fill completes and fades as before.
- **Oracle tells you about a download in its own window.** When a download starts, a notice in the bottom-right of the Oracle
  window it started in shows the file's name and its own progress bar: how much has arrived, of how much, the speed and the time
  left, or a moving bar while the size is unknown or the file is being checked. Clicking it goes to Oracle's Downloads page (the
  tab already showing it, or a new one); Close (✕) closes it until the next download. When the download ends it says
  "Downloaded" (or why it stopped) for a few seconds, then goes. Browser test `oradl64_t.js` (22 checks).
- **A long copy shows that it is working; "Send a copy to…"; Word and OpenDocument files no longer blocked (all three desktops;
  the HP desktop's second report).** Copying a big folder from a network share showed nothing for a long time. On the native
  desktop its progress window had been drawn outside File Explorer's window (fixed in the change before); now, while a folder is
  still being counted, its window also counts the seconds, and a large file copied from one drive or share to another shows its
  bytes as they arrive and stops mid-file when you press Cancel (it could not be stopped before), leaving nothing half-copied
  behind. File Explorer's "Share…" read as sharing a folder on the network, which Rudolf OS does not do: it is "Send a copy to…"
  now, and for a folder it is greyed with the reason "(files only, not folders)". Word (.DOCX, .DOC), OpenDocument (.ODT, .ODS,
  .ODP), Excel and PowerPoint files and Rudolf's own office files copied in from a share, a drive or an upload were blocked as "not
  recognized"; they come in now (programs stay blocked), and an old Word .DOC is no longer spoiled on the way in. Rudolf OS's own
  apps cannot read Word or OpenDocument files yet: opening one says so and offers LibreOffice from the App Store's Linux apps,
  which then opens them from File Explorer. The PDF Viewer is found by searching "reader" too. Tests `hpcopy164_t.js` (Chromium
  and Native) and `hpdocs164_t.js`. Sharing a folder with other computers and a built-in Word reader wait on the owner's decision
  (docs/plan-1.6.4.md Parts 23 and 24).
- **Videos are decoded on the graphics card at last: Chromium gets the libva it needs from the snap's GPU companion.** The
  ThinkPad on r2026122003 still said "Installed VAAPI version is too old (min 1.23, installed 1.20)": the release builds said
  the Chromium snap carries no libva of its own, so nothing newer was kept beside chrome. The snap gets libva from its GPU
  content snap (mesa-2604, the default provider of its gpu-2604 plug), and the release now takes libva.so.2 and libva-drm.so.2
  (2.23) from there, for the same C library chrome already runs on. The drivers stay Rudolf OS's own. With the item below, the
  next release refreshes Chromium 159's layer with them.
- **The newer libva reaches an unchanged Chromium too (VA-API, 1.6.4 Part 21, item 12).** On beta r2026122003 the ThinkPad
  kept Chromium 159's layer from the release before the libva step, so it still loaded the system's older libva and logged
  "Installed VAAPI version is too old. min supported version: 1.23 installed version: 1.20". A release now refreshes an
  unchanged Chromium's layer when its snap brought a newer libva.so.2 and libva-drm.so.2 beside chrome, and runs the start
  test again; when the layer already has the same two files, it stays unchanged as before.
- **Videos are decoded on the graphics card in Chromium (VA-API), so the computer runs cooler.** On the owner's ThinkPad
  (Ryzen 7 PRO 4750U, Radeon) every video was decoded by the processor, which reached 87-90 °C: Chromium never opened the card's
  video engine ("failed to find a suitable render node"). Its GPU process names the graphics card through libpci, which Rudolf OS
  did not have, so the card was "0000:0000" and VA-API matched no render node, on every computer. libpci.so.3 (pciutils' library,
  80 KB) is now in the base layer, and the release's layer check asks for it. Where Ubuntu's Chromium brings a newer libva than the
  system's, it is kept with Chromium, and the drivers' folder is given to libva, so Chromium does not refuse it as "too old".
  VP9, H.264 and HEVC are decoded on the card where it has them (with Settings › Display › Graphics card drawing on the card);
  AV1 stays on the processor on cards without AV1 decoding, such as this Radeon.
- **The Wi-Fi says why it left its network, and nothing starts its service twice (all three desktops).** The owner's ThinkPad
  left its home Wi-Fi three times in a minute, each time by its own choice ("by local choice" in the kernel's words), and nothing
  said what had asked. Rudolf OS's Wi-Fi script started a second copy of the Wi-Fi service (wpa_supplicant) whenever the one
  running was slow to answer, and two on one adapter throw each other off the network: now a busy one is waited for and never
  doubled. Every disconnect, join, reconnect or restart that Rudolf OS asks for is written in `/run/rudolf/wifi.log` with what
  asked (you through the desktop or Settings, start-up, the hotspot), and each time the Wi-Fi leaves its network a line there and
  in System health names it: the kernel's words, what asked or that nothing in Rudolf OS did, the adapter or its radio switched
  off, the access point set aside by the Wi-Fi service, the Wi-Fi driver's messages. And an Ethernet port no longer gets two
  address requests (udhcpc) at start-up. Host test `wifileave164_t.sh` (24 checks). Plan 1.6.4 Part 16, item 5.
- **YouTube no longer stops every video after about a minute; the system keeps your time zone (all three desktops).** On the
  owner's ThinkPad YouTube showed "Something went wrong" partway into nearly every video, in Oracle and in a plain Chromium window
  alike: its servers refused the stream ("ump.spsrejectfailure") because this Chromium failed YouTube's bot check. Rudolf OS
  never told the system its time zone (the taskbar's clock converted by itself), so every browser ran on UTC from a home network,
  the mark of a server's browser; a Chromium told the right time zone played on. The time zone you choose for the clock is now the
  system's too, kept across restarts: Chromium, Lite, Native, Linux apps and games all have your local time, and alarms and Night
  light's hours, which went by UTC, follow your clock. Tor windows still use UTC on purpose. Host test `tz164_t.sh` (22 checks).
- **Network shares in File Explorer: the sign-in box, a folder dragged, a share's address with a folder (all three desktops;
  found on the HP desktop with a Samba share on a Linux Mint computer).** The share's sign-in box drew its password box as wide
  as the screen, over "Connect as a guest", and the network menu's code could take it for its own panel: it shared that menu's
  name. Now it has its own and the box draws and works as the others do. On the native desktop the window that shows a copy or
  move (and why one failed) was put outside File Explorer's window, so a folder that could not be copied seemed to do nothing:
  it now shows in File Explorer's corner. Dragging no longer leaves the rows' names selected (on Lite and the native desktop).
  An address such as \\server\share\Documents now opens that folder of the share.
- **Settings › Oracle: "Try real tabs again" (Chromium and Native).** When Oracle's real tabs failed to start, Rudolf OS
  remembers that for that version of them and leaves them off until an update brings a new one; on the owner's ThinkPad every
  beta since had the same one, so they stayed off. Now Settings says so and offers "Try real tabs again": the next start of the
  desktop tries them once more (with the repair that installs them again if Chromium cannot read them), and if they fail again
  the desktop starts without them at once. Turning the real tabs on does the same. Host test `shellloop164_t.sh` (22 checks).
- **No more restart loop at the sign-in screen when the desktop shell failed before (Chromium desktop).** On the owner's ThinkPad
  (beta r2026121921) "Real browser tabs are ready" came over the sign-in again and again: the shell that had failed that morning
  came unchanged with the update, so the desktop rightly kept it off, but rudolfd told the page it had not failed, and the page
  kept restarting the browser for it. rudolfd now gives the session's own answer (a failure remembered for this shell, with no
  repair since), and System health shows the same; the page also restarts the browser for the shell by itself at most once in
  10 minutes, whatever the cause. Host test `shellloop164_t.sh` (13 checks, in the shell check).
- **rudolf-launchd: the accounts' programs can be started outside rudolfd's filters (Part 11, item 5, first step).** A small
  program (`iso/sys/rudolf-launchd.c`) that rudolf-rootd starts before rudolfd and before anything is confined, reached only by
  rudolfd's end of a socket pair (no socket in the file system, no port). It starts a program as an account's own Linux user
  (read by itself from /etc/passwd and /etc/group: `acctUID`, 1000 or more, never root's group), with no shell, and refuses
  uid 0, any other user, a relative path, and LD_PRELOAD, LD_LIBRARY_PATH or LD_AUDIT; rudolfd gets the program's pid and
  pidfd and later its exit status, and can end an account's programs at sign-out. Its programs have none of Rudolf OS's
  system-call filters (`Seccomp: 0`), so Proton's wineserver and Steam's web helper may make the calls the filters refuse
  root's processes; the filters' lists are unchanged. rudolfd's places that start an account's programs move to it in the
  next step; until then nothing starts through it, and confinement stays in "log". Host test `launchd164_t.sh` (30 checks,
  in the Confinement check).
- **No more minutes of white screen when an update brings a new desktop shell.** On the owner's ThinkPad the first start
  after an update showed white for about 100 s: Chromium could not read the shell it had just been given, and the desktop
  waited 90 s before giving up and leaving the shell off until the next update. Now that is seen within about 10 s: the
  shell is installed again once and the desktop starts with it; if it still cannot be read, the desktop starts without it
  at once. The replacement also waits until Chromium has fully let go of its profile.
- **A game's right-click on the Chromium desktop stays the game's.** While the shell holds the pointer for a desktop game,
  Chromium's own right-click menu is no longer let open, out of sight under the captured pointer, where it would take the
  keyboard until Esc (the owner's report of 2026-12-19: aiming in Flashpoint stopped the movement keys), as it already wasn't
  for a page in Oracle's tabs.
- **A game keeps the keyboard when a mouse button is pressed on the Chromium desktop.** While the shell holds the pointer
  for a desktop game, a button press (aiming with the right button in Flashpoint) took the keyboard from the game's window,
  so the movement keys did nothing until Esc (found with Flashpoint's input readout, the owner, 2026-12-19). Each button
  passed to the game now gives the keyboard back to it.
- **A phone's sound over Bluetooth: fixes from Claude's review.** If the phone connected before sign-in, its fallback
  player kept running once PulseAudio started, so the sound could fail or play twice; it now stops first. The phone's
  watcher acts only when something changes, every 5 s, instead of running su and pactl every 2 s while a phone is
  connected. "No way of connecting in common" now shows only for a connect that really has nothing in common, on both
  the page and Native.
- **A phone over Bluetooth (Part 21, item 10).** bluealsa takes the receiving role too (`-p a2dp-sink`) when it has it,
  so a phone can send its sound: it plays through PulseAudio as a source of its own (`bt_phone_MAC`, listed under
  Settings › Sound's microphones) and to the computer's output; without PulseAudio, `bluealsa-aplay` plays it to the
  default ALSA output in its own restart loop. Settings › Bluetooth says what a paired phone is for (its sound here,
  files both ways) and says when a device and Rudolf OS have no way of connecting in common, with the reason.
  Headphones and speakers are unchanged.
- **Cloud storage in File Explorer: WebDAV folders and Nextcloud (Part 20, item 8).** File Explorer's sidebar has Cloud: the
  account's clouds by name, and Add a cloud…. A Nextcloud is added by its server's address: its sign-in page opens in Oracle,
  where you sign in and grant access, and Nextcloud gives this computer a password of its own (yours is never given to Rudolf
  OS); any other WebDAV folder (ownCloud, a NAS box) by its address, a user name and a password, tried first, then kept in the
  account's keyring. A click on a cloud opens it at once ("Connecting to Home cloud…" until it answers); one that stops
  answering says so and is tried again by itself; a password no longer right, a certificate no longer trusted or a folder
  gone closes it and says why. ⏏ and the window's Close close it (a file in it still open is said); Remove… (asked first)
  forgets it, its files staying on the server. Deleting in a cloud is final and asked first. Guest has no clouds. Nothing of a
  cloud is kept in the page's storage. The same in Chromium, Lite and Native. Tests `cloud164_t.js` 28/28, Lite 22/22, Native
  22/22 (its picture 0.51 % from Chromium's). Google Drive, OneDrive and Dropbox (rclone, from the Library) come later.
- **Oracle's dark pages no longer draw video previews and pictures as negatives.** A preview frame or picture drawn with
  the shorthand background (YouTube's previews), and videos and pictures inside a web component, stayed inverted; both are
  turned back now. A page that switches on its own dark theme after it starts is left as it is. Lite does the same.
- **rudolfd's confinement: what the first beta's log found, fixed before it is turned on (Part 11, item 3).** Read from the
  owner's computer: the root helpers' filter would have refused every 32-bit program they start (Steam's and Wine's, 32-bit
  games), the downloads requests' safe way of opening files was missing from their list, and Bluetooth's pair, connect and
  disconnect from the page were missing from its list. All three fixed; other programs' own filters no longer fill the log.
- **New folder and New text document on the desktop's menu work again when the desktop loses track of its folder.** On the
  owner's computer both were greyed while the account's Desktop folder was on the disk with its files. The desktop now uses
  the account's own Desktop folder whenever C:\USERS doesn't lead to it, and System health says once what it found there.
- **Oracle's window on the native desktop opens with its whole title bar on the screen.** Since 1.6.3's one-bar Oracle, its
  window opened 11 px above the top of the screen, cutting off the top of its title bar; a window's title bar is now never
  put above the desktop's top, as in Chromium.
- **The Start button's Command Prompt opens the Terminal on the native desktop, as in Chromium.** Right-clicking Start and
  choosing Command Prompt opened a window of its own; it now opens a Command Prompt tab in the Terminal, in the Terminal that is
  already open if there is one, brought to the front.
- **Personalize from the desktop's right-click menu, and from everywhere that used to open its settings in Settings.** A
  right-click on the desktop has Personalize (it opens at Background), as other desktops have it. The taskbar's Taskbar settings,
  the volume's Desktop sounds…, the touchpad's and the mouse's Settings in Settings › Devices, Help's Accessibility page and the
  Start menu's search open Personalize at the page that has them now; the search shows Personalize's pages in a group of their
  own, and Settings' as before. The same in Chromium, Lite and Native (docs/plan-1.6.4.md Part 22, its third part).
- **Files by Bluetooth in File Explorer, Settings and on the desktop (Part 20, item 7).** Right-click files in File Explorer
  (in C:\ or on a drive) and choose Send to Bluetooth device…: pick a paired phone and Send; the Bluetooth transfers window
  shows each file on its way ("Accept it on Pixel 8", then its progress), with Stop. A file a paired phone sends is asked
  about first, at the bottom right ("Accept “photo.jpg” (2.0 KB) from Pixel 8?"); a yes puts it in Downloads, where it is
  checked as a download is (the size limit, the file-type rules, the antivirus), and Open and Show in folder find it.
  Settings › Bluetooth has Receive files from paired devices, says why nothing comes (Bluetooth off, no paired phone, the
  screen locked, Guest), and opens the transfers window. The same in Chromium, Lite and Native (on Native the question is
  the shell's own, above every window). Tests `btfiles164_t.js` 39/39, Lite 20/20, Native 21/21 (its picture 0.05 % from
  Chromium's), the shell's question `bfask164_t.sh` 15/15.
- **Phones and cameras in File Explorer (Part 20, item 6).** A phone or camera plugged in by USB shows in File Explorer's
  sidebar under Phones. A click opens its files like a USB stick's; a phone that asks first says, in the window, to unlock it
  and choose Allow (or Trust), and its files appear as soon as you do. ⏏ (or Close in the window) makes it safe to take
  out. A camera that cannot be written to opens read only; deleting on a phone is final and asked first. Nothing opens while
  the screen is locked. The same in Chromium, Lite and Native. Tests `phone164_t.js` 23/23, Lite 18/18, Native 18/18 (its
  picture 0.46 % from Chromium's).
- **Cloud storage, in rudolfd (Part 20, item 8; File Explorer's Cloud uses it next).** A WebDAV folder (a Nextcloud's, an
  ownCloud's, a NAS box's, any server's) or a Nextcloud can be added to your account and opened as a folder, which File
  Explorer, Linux apps and Wine use as they use a USB stick. A Nextcloud is signed in to in Oracle, on its own sign-in page: it
  gives this computer a password of its own, which it can take back, and never sees your Nextcloud password. Passwords are kept
  in your account's keyring, never in a file; HTTPS only, with a certificate the computer trusts. The program that talks to the
  cloud runs as a user of its own, confined, and reaches nothing of yours but the one folder; it is closed when you sign out.
  About 100 KB in the system (with the system's own libcurl). Google Drive, OneDrive and Dropbox, through rclone from the
  Library, come next. Test `cloud164_t.sh` 36/36 (a WebDAV and Nextcloud stand-in over HTTPS).
- **A Trash for every drive (Part 20, item 5).** Delete on a USB stick, a memory card, the Windows partition or the Games
  folder now moves what you chose to that drive's own Trash (the one other Linux desktops use, so a Linux app's file manager
  sees the same), and Undo or Ctrl+Z puts it back. The Trash window lists every drive's items beside C:'s own, each under its
  drive's name with the folder it came from; Restore, Delete forever (Ctrl+A selects everything) and Empty Trash work for all
  of them, and the desktop's Trash is full while any drive's is. A network share, a phone, a read-only or full drive and the
  Guest account have no Trash: Delete there says it is final, with the reason, and asks once. The same in Chromium, Lite and
  Native. Tests `trash164_t.js` 27/27, Lite 22/22, Native 22/22 (its picture 0.097 % from Chromium's).
- **File Explorer and the desktop show changes at once (Part 20, item 4).** A file a Linux app, Wine, a download or another
  window saves, renames or deletes appears, changes or goes in every File Explorer window showing its folder, and on the
  desktop, as soon as it happens, instead of when the window is next opened or 15 seconds later. A folder deleted, moved
  or renamed while it is open takes the window up a level, which says why; a drive removed takes it to your home. The whole
  desktop uses one watch, whatever the number of windows. A network share or a phone shows what this computer changes at
  once, and what another one changes when its window is used (clicked); so does any window when the computer already has
  as many watches as it allows. The same in Chromium, Lite and Native. Tests `fswatch164_t.js` 27/27, Lite 18/18, Native
  18/18 (its picture 0.47 % from Chromium's).
- **Personalize on the native desktop too.** Personalize opens as a window of its own there, as fast as Settings, with the
  same ten pages, each drawn and kept as Chromium mode draws and keeps it; the native Settings has the links where the sections
  were, and its search opens what moved in Personalize. It is the native Settings program started by another name, so nothing
  new runs and it is confined as Settings is. Choosing a background, a colour or a sound there shows on the desktop before
  Apply, as it did in Settings (docs/plan-1.6.4.md Part 22, Native's part).
- **The Start button says when Rudolf OS is a beta** (the owner, 2026-12-17): it reads "Rudolf OS 1.6.4b" on a release that
  has not been promoted to stable, and "Rudolf OS 1.6.4" once it is, on all three desktops. The number is the running release's
  own (the 1.6.4 betas showed 1.6.3).
- **Files by Bluetooth, in rudolfd (Part 20, item 7; File Explorer's Send to and the question use it next).** A paired phone or
  computer can send you a file: "Accept photo.jpg from Ann's phone?" is asked first, and with a yes it is saved in your Downloads,
  as your own file, never over another; with a no, or no answer within 45 seconds, nothing is kept. A device that is not paired is
  refused without asking, nothing is received while the screen is locked, and each account can turn receiving off. Your own files
  can be sent to a paired device, several in one go. BlueZ's obexd does the talking, as a user of its own in a file system of its
  own that holds none of your files but the one on its way; no program of an account can reach it. 1.25 MB in the system; it runs
  only while a paired device can send files. Tests `btfiles164_t.sh` 41/41, `btfiles164_q.py` 12/12 (real Bluetooth between two
  virtual adapters on the release's kernel).
- **A file's permissions, in File Explorer (Part 20, item 3).** Properties has a second tab, Permissions: who owns a file or
  folder, its group, what the owner, the group and everyone may do with it (read, write, run; a folder: read, write, open), and what
  you may do. Your own files are changed at once; another's file, or giving one away, asks for an administrator's name and
  password when Apply is pressed. A folder's change is that folder's alone. Where nothing can be changed it says why: a FAT,
  exFAT or NTFS drive, a network share, the system's folders, a file with a second name, a Guest. The same in Chromium, Lite and
  Native. Tests `fsperm164_t.js` 35/35, Lite 27/27, Native 34/34 (its pictures under 0.3 % from Chromium's).
- **Phones and cameras by USB, in rudolfd (Part 20, item 6; File Explorer's sidebar uses it next).** A phone in "File transfer",
  a media player, a camera or an iPhone can be opened as a folder for the account signed in: its photos and files copied in and
  out by File Explorer, Linux apps and Wine alike, as on a USB stick. The phone asks "Allow access?" on its own screen, and
  until it is answered the folder is empty. Only that account's programs see into it, not even root; it closes when the account
  signs out or the cable is pulled, and a phone is not opened while the screen is locked. What the phone says is read by a
  program of its own (`rudolf-phonefs`, with libmtp and libgphoto2), as a user of its own, which can open nothing but that
  phone. A phone has no Trash (Delete says it is final), keeps no permissions, and gives a file the date it was sent. 2.2 MB in
  the system; nothing runs until a phone is opened. Tests `phone164_t.sh` 33/33, `phone164_q.py` 14/14 (a real MTP device in QEMU).
- **Bring your files: Stop always stops.** Stop chosen in the first moment of a copy, while the USB drive was still being opened or
  the copy asked for, was lost: the copy went on and its Stop button stayed grey. It is remembered now: the copy is not started,
  or is cancelled as soon as it runs (bring62_t.js 52/52; found when a slow check hit that moment).
- Security: **the kernel's guards against link tricks are on** (a review of Part 20 item 3). Rudolf OS had never turned on
  `fs.protected_hardlinks`, `protected_symlinks`, `protected_fifos` and `protected_regular`, which most systems set at start, so
  one account could hard-link another's file, or leave a link in /tmp for a root script to follow. rudolf-init now sets them
  before anything starts, and the self-test's `link-guards` line says if one is off. Root's scripts that wrote to fixed names
  in /tmp (installing, copying the system to a drive, joining a downloaded image, the start-up files) use names of their own.
  And File Explorer's permissions find a group by its name.
- **A file's permissions, in rudolfd (Part 20, item 3; File Explorer's Properties uses it next).** A new request, `fs/perm`, says
  who owns a file or folder, its group, and what the owner, the group and everyone may do with it, and changes them: the
  account's own files as its own Linux user, anything else only after an administrator's name and password, checked by rudolfd
  each time and noted in System health. Root then changes the one file that was opened and checked, never a path. The places File
  Explorer does not show stay out of reach with an administrator's password too, and the system's folders and another account's
  stay read only. No set-user bit can be given, nor a file to root. A FAT, exFAT or NTFS drive and a network share are said to
  have no permissions of their own. Test `fsperm164_t.sh` 27/27.
- Security: **one place an administrator approved stays that one place** (a review of Part 1 item 5). In Chromium a script that
  had got into the page could rewrite the call stack the browser reports (`Error.prepareStackTrace`) and so pass its own HTML
  in at an approved place's kind of sink from anywhere; the page now fixes that as the browser's before any other code runs,
  and otherwise counts no approval. And rudolfd no longer carries the administrator one request named into the next.
  (ttplace164_t.js 21/21, ttplace164_t.sh 25/25.)
- **An administrator can approve one place the page's HTML check refused (Part 1, item 5; the owner, 2026-12-07: "approve one
  place").** If a release misses a place, Trusted Types refuses it and part of a window is missing until the next release.
  Settings › Security › "Refused by the page's HTML check" now lists each place refused since the computer started, with the
  line of Rudolf OS's own code (never what was written), and an administrator can approve that one place; everything else stays
  refused, and a script's text or address can never be approved. rudolfd checks the administrator's password itself for each
  approval (also with "Ask again before system changes" off), keeps the list, and gives it to the page as it loads; nothing is
  ever asked at the moment of a refusal. An approval follows the code into the next release, and is dropped at the first
  start of the one that puts the place right. It can be removed at any time, and is in the system report. All three engines.
- **The Chromium desktop's refusal reports reach rudolfd.** The page's policy named two ways to report what it refuses, and
  over http Chromium then used neither, so `csp-reports.log` and `tt-reports.log` stayed empty there whatever was refused
  (since 1.6.3). Lite and Native reported as they should.
- **Live updates, in rudolfd (Part 20, item 4; File Explorer's page uses it next).** A new request, `fs/watch`, tells a window
  what changes in the folders it has open, within a fraction of a second: a file a Linux app, Wine or a download saves, renames
  or deletes, without pressing Refresh. It watches only the open folders (at most 32 at once, and 3 such requests on the
  computer), as the account's own Linux user, never root, and only the places File Explorer may show: a hidden file is never
  named, nor that one changed. It stops when the window closes, at the sign-out (the encrypted folder is locked at once, as
  before), and when an administrator's permission for another account's folder ends. A drive can be taken out while it is watched.
  On a network share only this computer's own changes are seen. Test `fswatch164_t.sh` 28/28.
- **Library games hold the mouse on the Chromium desktop (the owner, 2026-12-15: Rifthelm's mouse flight did not hide the
  pointer, and Flashpoint's battles never held the mouse).** The Chromium desktop runs inside Rudolf OS's shell, which alone may
  capture the pointer, and until now lent it only to the built-in Quake. A game from the Library now asks through the game kit
  (its new "lock" and "unlock"), and the desktop has the shell capture the pointer for that game and passes it the movement,
  the buttons and the wheel. Only in a click or a key, for a game whose window is shown (and made the active one); Esc, the
  window minimised or hidden, the computer locked or another capture ends it, and the game is told. The game kit 1.7.0
  (rudolfos-library) stands in for the browser's own pointer capture there, so games need no change. Native and Lite as before.
- **Transition speed (Settings › Display Properties › Colours and theme; the owner's request).** How fast windows and menus
  open, close, minimize and maximize: **Fast** (as until now, and what everyone has until they choose), **Normal** (0.85 of that
  speed) or **Slow** (0.65 of it). A window opening takes 240, 282 or 369 ms. The same on Chromium, Lite and Native, for every
  transition and menu; the Preview under it plays at the speed chosen; each account has its own. "Animation speed" and "slow
  animations" find it in Settings' search. Reduce motion, the battery saver and None turn transitions off as before. Also
  fixed: the native desktop now obeys Reduce motion (rudolfd never told it the setting was on).
- **Trusted Types enforced: the desktop page refuses HTML that did not come through one of its reviewed policies (Part 1,
  item 3).** The third wall behind the sanitizer and the strict policy: a plain piece of text handed to anything that would
  read it as HTML or run it as a script is refused and writes nothing, so a place that forgets to clean a document fails
  in plain sight instead of opening a hole. It was only reported until now, while every place was converted. Lite and
  the native desktop refuse it too: WebKitGTK 2.52 has Trusted Types, which the plan had taken it not to have. Nothing looks
  different. What is refused is reported to rudolfd as before (`tt-reports.log`: the place, never what was written), and
  `htmlsinks.py` fails a pull request that adds a place that would be refused.
- **A Trash for every drive, in rudolfd (Part 20, item 5; File Explorer's page uses it next).** What is deleted can be put back
  on a USB stick, an SD card or the Windows partition too, not only on C:\. It is the Trash other Linux desktops use
  (freedesktop.org's): `~/.local/share/Trash` for your home and `.Trash-UID` at the top of a drive, so what File Explorer
  deletes a Linux app's file manager can restore, and the other way round. New requests: `fs/trash` (would this go to a Trash, and
  move it there), `fs/trash-list`, `fs/trash-restore` (its folder made again if it is gone; never over another file) and
  `fs/trash-empty` (all, one drive's, or one item). A network share, a read-only or full drive, a drive whose top you may not
  write, and Guest have no Trash: the answer says Delete is final, so the page can ask first. Everything is done as the account's
  own Linux user, never root; a stick's Trash is never followed through a link, its records cannot name a place off that drive,
  and a hidden file that a Linux app deleted is counted, never named or restored here, so the Trash is no way to your keys. Also
  fixed: `fs/places` refused the GET it was made for. Test `trash164_t.sh` 40/40 (ext4 and NTFS; FAT on GitHub's runner).
- The page: **Trusted Types, pages in frames of their own** (1.6.4 Part 1, item 4; still reported only, nothing is refused yet):
  Oracle's own pages, pages kept on C:, reader mode and the notes in a tab go into their frame through one reviewed function
  (`ttFrame`, `desktop/tt64.js`), which takes only a sandboxed frame with an origin of its own. The scripts of Oracle's Wikipedia,
  map, web search and Extensions pages, which have the desktop page's policy too, build their pages without plain strings
  (`desktop/frames63/frame-tt.js` is the frames' one policy). Also ready: reader mode's Readability, the PDF viewer's worker, the
  native desktop's apps' page's modules (`ttModule`: only the page's own files), and
  WordPro's fallback print frame, which the page's build had put back to the document's HTML uncleaned (cleaned again).
  `htmlsinks.py --tt` 9 → 0: nothing is left to convert, and it now reads the frames' scripts and the page's build too. What each
  page shows is unchanged.
- **Emu's game library is in your encrypted home, yours alone (Part 20, item 1's last step).** It was one folder for every
  account, `/home/rudolf/Games`, outside every encrypted folder: each account and Guest could read, change and delete the
  others' games and saves. Now it is your home's **Games** folder (`~/Games` for Linux apps, Debian and Wine), under your
  account's key, bound over the old path while you are signed in, so Emu, File Explorer's "Games (Emu library)" and the
  Nintendo 64 and Dreamcast emulators open it as before. The shared library is copied into each account's home once, in the
  background after its first sign-in (you can play meanwhile; Emu's window says how far it is): each file copied by the
  account's own Linux user, never root, read back and compared, and the switch only when all of it is there; a file of your own
  with the same name stays, the library's beside it. Stopped, or without room for the copy, nothing changes and it is tried
  again at the next sign-in. "Add games" runs as the account's user too. The old shared library is deleted 7 days after the last
  account has moved, except what was added to it later (Guest still uses it). **And `C:\`'s old shared record**, from which every
  account took its own `C:\`, is emptied in the same way: once every account has had its own for 7 days, it goes back to what a
  new computer starts with. Tests `gamesfold164_t.sh` 28/28 (a real encrypted ext4 drive, also through the root helpers),
  `vault164_t.js` 28/28.
- Fixed: **Chromium mode's white screen at start, when the shell fails** (the owner's ThinkPad, 2026-12-14: white until
  Ctrl+Alt+Backspace). When the shell (Oracle's real tabs around the desktop) failed to start, a plain white Chromium window
  cleared the display's note that the desktop's window had gone, so the switch to the desktop page waited 90 s instead of ~10;
  the note is now cleared only by the desktop's own window. And a repair of the shell's copy no longer forgets the remembered
  failure before the shell has started once: it earns one more try, and the failure is forgotten only when the shell answers,
  so a start that never got there (switched off at the white screen, or Ctrl+Alt+Backspace) leaves the desktop page for the next
  start. Nothing is checked less (shellgone164_t.sh).
- The page: **Trusted Types, the last of the desktop's own places: Display Properties' screen saver, picture, title bars,
  taskbar buttons and progress, statue and window tint rows, Game mode, Oracle's find bar, Memory, tooltips, website data and
  sign-in settings, Tor's onion and bar, Secure Boot, smart cards, Scan, the transfer window, Save and Open's bar and "Replace
  it?", the Trash's Recovered automatically, the microphone test, voices, USB printers, Windows programs from before and more**
  (1.6.4 Part 1, item 2; built by Claude in Freebuff's place): `gamemode61`, `gamesleep59`, `grow64`, `home56`, `lean61`,
  `mictest59`, `misc25`, `netportal63`, `oext25`, `oneapp59`, `oraenc60`, `orafind61`, `orasleep63`, `oratip63`, `pkgbox59`,
  `power63`, `rest61`, `saver31`, `sb28`, `sc60`, `scan62`, `shell26`, `signin26`, `sndrs60`, `statue58`, `tabs26`, `tbbtn59`,
  `tbprog61`, `titlebar59`, `tools56`, `tor59`, `tts25`, `usbprint60`, `wallpaper31`, `wineold62`, `wtint163`, `xfer61`,
  `xframe62` and `xpick63` build their markup with the page's reviewed policies (`desktop/tt64.js`) instead of plain strings:
  56 places, `htmlsinks.py --tt` 65 → 9 in all. `torSvg` returns a `ttUi` piece; the captive portal's mark on the network icon
  is put in as SVG nodes (read with `ttParse`); Flash in a saved page is read with `ttParse`. The 9 left are frames of their
  own (Oracle's pages, the note, reader and saved-page previews, the Markdown Notes .RAPP app): Part 1, item 4. What each shows
  is unchanged.
- **Games added to Emu, the Flash player or Quake are in your encrypted home, not the browser's storage (Part 20, item 1,
  step 2).** Their bytes were kept in one browser store for every account, outside every encrypted folder, and a home kept on
  the disk held only a 30-byte reference in their place (what Linux apps, Debian and Wine saw). Now the desktop writes each such
  game into the home as the file itself: what C:\'s move into the home brought, what your own folders held, one added from now
  on, large ones in 32 MB pieces; C:\ then names the file in the home, and Emu, the Flash player, Quake and the Lua bridge open it
  as before (files kept on the disk open there too now). One missing from the store stays as it was, with a line in System health.
  An app window of the native desktop leaves the writing to the main desktop. **Fixed:** the store's clean-up, 9 s after each
  start, deleted every game the page did not see open, before anyone had signed in, so a game in an account's own folders lost
  its bytes at the next start; it now waits until every account has signed in once on this version, and keeps what C:\'s shared
  record names, what a home on the disk still names (pinned) and anything less than a day old. (desktop/vault64.js, home56.js,
  base_v24.html; iso/qt/shell2/vault164_t.js, 21 cases.)
- **An app taken off the taskbar can be pinned back from its desktop icon (the owner, 2026-12-14).** A desktop icon's
  right-click menu had Unpin's companion nowhere: it now has **Pin to taskbar** (or **Unpin from taskbar**) right after Remove
  from desktop, on all three desktops, and so does the app's shortcut in File Explorer's Desktop folder. It is the same switch as
  the app's Properties, the Start menu and a window's taskbar button, so they always agree (an open Properties follows at once),
  the other pinned apps keep their order, and each account keeps its own taskbar. On the native desktop the start menu's items
  now have their right-click menu too (Open, Pin to taskbar, Add to desktop, Properties…), and a Linux program's window can be
  pinned from its title bar's menu. (desktop/desk54.js, files25.js, appprops56.js, oneapp59.js, iso/sys/rudolf-native.c;
  iso/qt/shell2/pin164_t.js, iso/qt/webkit/pin164_ci.py, iso/qt/native/pin164_t.js.)
- **File Explorer's "Import a folder…" and "Export selection to a folder…" work (the owner, 2026-12-14).** On the Chromium
  desktop both only showed Chromium's "Access to local files on your machine is disabled by your administrator": they asked the
  browser's folder chooser, which Rudolf OS's own policy turns off (Chromium's dialogs are kept off: on some computers they
  opened out of reach and stopped the screen). Rudolf's file picker now chooses a folder too ("Choose a folder", only folders
  listed: Downloads, Documents, Pictures and every drive), and what is imported or exported is read and written only inside the
  folder chosen, through rudolfd's file requests as your own account's user. Lite now offers the two items as well; the native
  desktop keeps its own folder dialog. A place that cannot be written to says why. (desktop/picker26.js, files25.js,
  oneapp59.js; iso/qt/shell2/dirpick164_t.js, 20 cases.)
- The page: **Trusted Types, Settings › Devices (drives, USB, Thunderbolt, AutoPlay, Start-up and Recovery), What's new,
  Mouse and touchpad, Developer mode, your publisher key, Files and administrators, Blitzen's questions (keep the changes,
  open an address, allow, send), the Power and administrator dialogs, the lock screen, Bring your files, Copy to another drive,
  security keys, the accent colour and northern lights rows, Desktop icons, Downloads and more** (1.6.4 Part 1, item 2; built
  by Claude in Freebuff's place): `accent56`, `acct50`, `appnet63`, `aurora58`, `blitzdiag57`, `blzbox61`, `blzguard61`,
  `bring62`, `call59`, `core25`, `desk54`, `dev63`, `devices26`, `devkey59`, `devmode59`, `discau164`, `dl27`, `doctabs59`,
  `drivecopy60`, `engine57`, `fido61`, `fwguard164` and `tb54` build their markup with the page's reviewed policies
  (`desktop/tt64.js`) instead of plain strings: 58 places, `htmlsinks.py --tt` 123 → 65 in all. `tbSection`, `discAutoSec`,
  `fwGuardSec` and `changesHtml` return `ttUi` pieces (Help's What's new reads them as before); `dkAsk` takes a `ttUi` body;
  the escaping helpers left unused (`dcEsc`, `blzdEsc`, `pkgEsc`) are removed. What each shows is unchanged.
- **C:\ is your own, in your encrypted home (Part 20, item 1, step 1).** Until now C:\ outside C:\USERS (README.TXT, PROGRAMS,
  the emulators' EMUZIPS, Quake's data, whatever was saved at the top of C:) was one record for every account, outside every
  account's encrypted folder: what one account saved there, every other account, and Guest, could read and change. For an account
  whose files are on the disk it now moves, once, into a folder of its home, **Drive C** (`~/Drive C` for Linux apps, Debian and
  Wine), encrypted with that account's key alone: written to a hidden folder first, large files copied on the disk (rudolfd's
  `home/adopt` gains `keep=1`, the original left for the accounts that have not moved yet), every file read back and compared, and
  only then renamed and used; a move that is stopped, finds the disk full or reads back differently changes nothing and is tried
  again at the next sign-in, with a line in System health either way. From then on C:\ is that folder: every old C:\ path
  (favourites, recent files, an app's last folder, C:\PROGRAMS\EMUZIPS, a .lnk) opens the same file, a save goes to the disk, and
  the shared record never takes the account's files, on all three engines (the native desktop's app windows merge only the shared
  record). Guest's C:\ is a copy in memory, gone at sign-out. Nothing is deleted from the shared record. Test: `cfold164_t.js`
  30/30; `homeapi_t.sh` 24b-24c (keep=1 copies, and reaches nothing a move could not).
- **A drive inside the computer (Windows' partition on a dual-boot computer, another internal disk) opens only after the
  administrator prompt, for your sign-in alone (Part 20, item 2's rest: dual boot and other drives).** As udisks has it on other
  Linux desktops: File Explorer asking for such a partition is answered 403 with `"prompt":"admin"` until an administrator's name
  and password come with the request (`POST mount?dev=`, body `{"n","p"}`, checked by rudolfd; a standard account may have an
  administrator type it in; Guest and nobody signed in never). The drives helper's new `mount-internal` mounts it for the account
  signed in (its own Linux user from the session, never an argument): FAT, exFAT and NTFS with that user and group and umask 0077,
  ext4 with its own owners; recorded for that sign-in, so a sign-out or another sign-in unmounts it (lazily when a file is still
  open), and until then no other account's or sign-in's File Explorer request reaches it, by any path or a second mount of it.
  devplug's plain `mount` refuses an internal partition (status 3). USB drives, SD cards and discs stay open to every account, no
  prompt; the live system opens internal partitions as before. **FAT, exFAT and NTFS drives are mounted for the account signed
  in** (its user and group, umask 0022) instead of the rudolf group with umask 0002, and mounted again at each sign-in and sign-out
  (`drives drive-owner`, devplug `owner`; one with a file still open is left as it was). **Windows not shut down fully** (Fast
  Startup or hibernation) opens read only and says why: `GET disks` gives each partition `internal`, `readonly`, `why` ("Windows
  did not shut down fully: turn off Fast Startup in Windows to save here") and, for an internal one, `mine`. Test:
  `fxdrive164_t.sh` (35 cases: rudolfd's own code, the real drives helper and devplug over a stand-in `/sys`, `mount` and `blkid`).
- **Debian's apps reach your account's message bus again: the Claude app's upload shows Rudolf OS's own file dialog.** With an
  account signed in, your user is number 1000 inside Debian and the account's own number outside, and programs built on libdbus
  (Chromium and Electron apps such as the Claude app, Qt apps, SDL games, GameMode) signed in to the account's bus with 1000,
  which it refused: they had no bus at all, so their file dialogs fell back to GTK's own (on Debian's folders), and their
  notifications, media keys and game mode went nowhere. GTK's own programs were not affected. rudolf-debian now places a
  go-between of its own, run as the account's user, at Debian's bus: it replaces only that number with the account's and
  passes everything else on, files handed over included; rudolf-portal still knows which Debian program is asking (its
  progress on the taskbar, game mode). The file-dialog check now uses the Claude app's Electron (45.7.0) and a page's
  upload button. Tests: `debbus164_t.sh` (10 cases), `debportal163_t.sh` 2e0-2e3.
- Oracle: **Settings › Oracle › Fingerprinting, and the site menu's switch** (1.6.4 Part 17, item 5's menu and item 6). The menu
  beside the address (the shield's) says whether the fingerprinting protection is on for the site, with "Turn fingerprinting
  protection off for this site" (and back on), which loads the page again; in a Tor window it says Tor windows always look the same,
  and offers no switch. Settings › Oracle › Fingerprinting: Standard (the default), Strict or Off, each with a plain line saying what
  it does, and the sites set to Off, each with Remove; Search in Settings finds it. Each account keeps its own choice and sites (an
  account that has never chosen starts from Standard, not from the last account's choice). Native Settings has the same section and
  tells Oracle's pages at once. Also in native Settings: the sticky Apply bar no longer drifts below its place on a long page, and the
  wheel over it scrolls the page, not the whole window.
- The page: **Trusted Types, Settings' search, the print dialog, Open a file, Rename and duplicates, shared folders,
  Storage, the input methods and clipboard history, the first-start wizard, workspaces, Security updates, the lock screen,
  two-step sign-in, fingerprints, the keyring, Share this connection, Keep files on this drive, Roblox (Sober), extensions
  and the drive's start-up files** (1.6.4 Part 1, item 2; built by Claude in Freebuff's place): `native25`, `rename56`,
  `print25`, `picker26`, `shares62`, `storage56`, `a11y25`, `ws163`, `sysupd25`, `setsearch59`, `phonecalls59`, `otp60`,
  `lock58`, `litepoint60`, `keyring60`, `keep29`, `hotspot59`, `fprint63`, `extwin63` and `startup60` build their markup with
  the page's reviewed policies (`desktop/tt64.js`) instead of plain strings: 84 places, `htmlsinks.py --tt` 207 → 123 in all.
  `sysuDlg` (Security updates' dialogs, also used by extensions and the start-up files) takes a `ttUi` body; Settings'
  search marks its matches with `ttUi` pieces; clipboard history's empty note is a node of its own. The page now starts
  without a single Trusted Types report (tt164_t's test 2 no longer expects one). What each shows is unchanged (the same
  elements and text on Chromium, compared before and after).
- The page: **Trusted Types, Bluetooth, the boot menu, App properties, VPN, the volume and brightness, the install wizards,
  data encryption, system extensions, Settings' moved rows, Power and battery, the network icon, cellular modems, Add a
  bookmark and Phone screen** (1.6.4 Part 1, item 2; built by Claude in Freebuff's place): Settings › Bluetooth and its pairing
  question, the boot menu's section, an app's Properties, Settings' VPN section and its dialogs, the volume and brightness
  indicator, pop-ups and rows (and their taskbar icons), the install wizards (.deb, .exe, Linux programs, iPhone apps, Android
  apps), Encrypt my data and its dialogs, System extensions, Settings' Mouse, Language and Taskbar rows, Power and battery (and
  the taskbar's battery), the network icon and its pop-up, the cellular modem rows, Oracle's Add a bookmark and Phone screen
  build their markup with the page's reviewed policies (`desktop/tt64.js`) instead of plain strings: 92 places,
  `htmlsinks.py --tt` 299 → 207 in all. The install wizards' bodies are `ttUi` pieces, so `wzBody` takes nothing else; the
  boot menu's and Mouse's added notes are nodes of their own. What each shows is unchanged (the same elements and text on
  Chromium, compared before and after).
- The page: **Trusted Types, Emu, Format a USB stick, the Displays page, the Library, the screen's resolution, Remote
  access, Packages and the development link** (1.6.4 Part 1, item 2; built by Claude in Freebuff's place): Emu's window,
  menu, on-screen pad, game library, Add games and controls, the Format dialogs and Settings › Storage › Drives, the extra
  displays' taskbars and Settings › Display › Displays, the App Store's Rudolf OS Library tab, the resolution and frame
  rate rows with their "Keep this display setting?" question, Remote access's prompt, marker and page, the Packages app with
  its sources, and the development link's banner, prompt, log and Settings rows build their markup with the page's reviewed
  policies (`desktop/tt64.js`) instead of plain strings: 79 places, `htmlsinks.py --tt` 378 → 299 in all. An emptied
  element is emptied with `replaceChildren()`; the extra taskbars copy the Start button and the clock as cloned nodes; Add
  games' "No Game Boy…" note is a node of its own. What each shows is unchanged (the same elements and text on Chromium).
- **A Windows program listening on every address stays unreachable from the network (the penetration test's W-2)**,
  proved by a new host test: a stand-in for `wineserver64` (which held UDP `0.0.0.0:7819` on the ThinkPad) binds UDP and TCP
  on 0.0.0.0 and [::] on 7819 and every port the firewall's feature chains use, and peers on the home network, this
  computer's hotspot and a cellular link send to each, with remote access, the hotspot, a hosted LAN game and
  WS-Discovery's window each off, on alone, all on, and off again. Only what a chain means to let in arrived (that feature's
  own port, protocol and peers; DHCP's and multicast DNS's answers on theirs); with the firewall off, everything did. The
  firewall's rules needed no change (`iso/qt/host/winelisten164_t.sh`, in the printer discovery check).
- **File Explorer's requests are done as your own account's Linux user, never as root (Part 20, item 2's core).** Each of
  rudolfd's file requests (`fs/list`, `read`, `write`, `mkdir`, `delete`, `copy`, `move`, `tree`, `hash`, `search`) is done by
  a child that has become the signed-in account's user (its groups, then no way back to root), so each file's own
  permissions decide, as in any file manager. The account's home is read and written; `/usr`, `/etc`, `/opt` and Debian's are
  read only; drives, network shares and the shared folders as before. rudolfd's token and state, `/persist/etc`, the keyring and
  the keys, `/etc`'s secrets and the X cookie are never listed or read, by name, link or `..`, and nothing hidden is. An
  administrator may read another account's folder only after the administrator prompt, read only, as that account's user, and
  never while it is locked; standard accounts and Guest never. New: `GET fs/places` (This computer's places) and `POST
  fs/release` (another account's folder closed with its window). FAT, exFAT and NTFS drives are mounted for the rudolf group
  (every account's user), writable as before; Emu's Games folder is that group's too. Tests: `fsuser164_t.sh` (29 cases:
  administrator, standard, Guest, nobody; a locked encrypted folder), `confine161_t.sh` 13b (the narrow confinement on).
- **Another account's folder opens for one window only, and a second mount of a protected place reaches nothing (Part 20,
  item 2's follow-up).** An administrator's permission to read another account's folder in File Explorer now belongs to the
  window that asked (`POST fs/open`, its own `grant=`), ends when that window closes (`fs/release?grant=`), with the session,
  or after 8 hours, and another window asks again. The places File Explorer never shows (rudolfd's run folder, `/persist/etc`,
  the accounts' store, `/etc`'s secrets, the keyrings) are also known by device and inode, and every folder a request opens is
  checked up to `/`, so the same place mounted again under `/media` is neither read, written nor listed. Tests:
  `fsuser164_t.sh` (35 cases), `confine161_t.sh` 13c-13e (the real rudolfd, its confinement on, an account signed in).
- **The website data key's QEMU check passes again (16/16; the penetration test's W-1)**, and nothing in Rudolf OS was wrong:
  the key sealed to the TPM, cookies kept under it and read back after a restart, and dropped when Secure Boot's keys change,
  all behave on 1.6.4. The check read rudolfd's token from the desktop's page with a busybox `sed` pattern starting with `.*`
  over a page of 4.5 MB, which takes 20 to 45 s; past the command's 30 s on a slower runner, the serial shell fell one command
  behind and every later case was judged on the previous one's output (9 or 11 of 16 from 12-11 on). It now asks rudolfd as
  Settings does, through the desktop's own page (with its token and the peer check); the desktop's page is loaded again when
  the test replaces rudolfd, so it holds the new token (it stopped answering and was restarted, over the key store being
  tested); and the guest ends every command before the host stops waiting for it (`iso/qt/sb/wk161_t.py`).
- Fixed: **making an encrypted Rudolf OS larger takes the passphrase exactly as typed**: a passphrase with a space at its start or
  end (which the install and beside windows allow) no longer fails to open the partition; a recovery key pasted with spaces
  around it still works (#1257's review).
- DVD playback (libdvdcss) **can build VideoLAN's newest libdvdcss, 1.6.0** (1.6.4 Part 18, item 6). VideoLAN publishes it as
  a `.tar.xz` (1.4.3 was a `.tar.bz2`) with two more source files (`cpxm.c`, `libdvdcpxm.c`) and builds it with meson in place
  of configure. The Library's package now says which archive to fetch (`dvdcss_archive = tar.xz`) and which of the release's
  files TinyCC builds (`dvdcss_sources`: one to sixteen plain names in its `src/`, `libdvdcss.c` and `css.c` among them; 1.4.3's
  five when it names none); rpk and `rudolf-dvdcss` both check them, a name that reaches out of `src/` is refused, and a
  listed file the release lacks stops the build with the library kept. The confined build gets xz (GNU tar's helper) in
  place of bzip2 for a `.tar.xz`; nothing else of its confinement changes. TinyCC's bundle gains `scsi/sg.h` and `byteswap.h`, which 1.6.0's
  `ioctl.c` and `bswap.h` read on Linux. Packages for 1.4.3 build as before. Test: `dvdcss164_t.sh` (35: X1-X5 new, P7 wider).
- New: **"Get it" installs DVD playback (libdvdcss)** (1.6.4 Part 18, item 6; the HP desktop's report). In the Media Player's
  Disc view, a protected DVD's **Get it** now says what DVD playback fetches and from where (libdvdcss's source, from VideoLAN's
  `download.videolan.org`, refused unless it is exactly the file the Library's package pins), that it is built on this computer,
  confined, and loaded only by the disc reader, that it decrypts DVDs and that the law differs from country to country; nothing
  is downloaded until an administrator allows it. **Install** asks for an administrator, shows the download and build as they
  happen, and the disc is looked at again; once installed the dialog offers **Remove** (and **Update** when the Library has a
  newer version), and a disc it cannot unlock is told so. rudolfd's new `GET discs/playback` and `POST
  discs/playback?op=install|remove` (an administrator's name and password, checked by rudolfd and on the "Ask again before
  system changes" list; the job runs `rpk install --dvdcss rudolf-dvdcss`; who asked is in the security log; never in the narrow
  confinement, the rest of `discs/` still is). Tests: `iso/qt/host/dvdplay164_t.sh`, `disc164prot_t.js`, `disc164pg_t.js`,
  `webkit/disc164_ci.py` (Lite and Native).
- **The Lite check of the TPM and PIN row reads the button's own face** (1.6.4 Part 4, item 5's follow-up). `tpmpin164_ci.py`
  case 2 wanted a light face on *Set a PIN…*, which neither Chromium (the baseline: rgb(30, 41, 59) in the default dark theme)
  nor Lite draws, so setuprun63-check's lite job was red on `main` since #1271. It now reads the face's colour from the screen
  and checks it is the button's own, as the page paints it, and neither the wallpaper's nor the panel's behind it. The row
  itself is unchanged.
- New: **Rudolf OS measured as ComputingForGeeks measured Linux Mint 22.3** (`iso/qt/sb/cfg164_t.py`, the "Measured as Mint
  was" check): a VM with 2 processors, 4 GB and a 40 GB disk; idle memory 180 s after start-up, the start-up to a settled
  screen and the disk used, the median of three cold starts on each desktop engine.
- **Make Rudolf OS smaller, from Recovery mode** (1.6.4 Part 5, item 2). Rudolf OS installed beside another system can now be
  made smaller as well as larger. In Recovery mode, Settings › Storage and backup offers *Make Rudolf OS smaller…*: it says what
  Rudolf OS's files use and the size it may have (at least 16 GB, and what the files use plus 2 GB), warns first to back up, and
  asks for an administrator. The partition is made smaller at the next start, which must be in Recovery mode again (a normal
  start drops the request), before anything of the system runs: the start-up copies the system's own base layer into memory,
  checks it against its signed release list (a layer that does not pass is never used for it), unmounts RUDOLFDATA, and runs
  the new `shrink.sh`: the file system is checked (`e2fsck -f`), made smaller (`resize2fs`) and checked again, then the
  partition table's entry is moved back (`rudolf-gptadd --shrink`, the entry recorded at install only, never cutting into the
  file system). An encrypted RUDOLFDATA is made smaller too, its volume's size following its partition. The space freed lands
  right after Rudolf OS's partition; another system's partitions and every partition's start are never touched. The result is
  said in System health at the next start. `e2fsck` is added to the base layer. New requests `install/shrink-plan`,
  `install/shrink` (Recovery mode, an administrator) and `install/shrink-cancel`. Real hardware waits on the owner, with the
  owner present.
- Fixed: **a website in an Oracle tab can capture the mouse** (games, GeForce NOW, MDN's pointer lock demo; the owner, 2026-12-11,
  on the native desktop: GeForce NOW's cursor moved only on a left click, and the demo's ball never moved). A page in one of
  Oracle's tabs could never capture the pointer itself; the shell now captures it for the tab, as it does for the desktop's
  games, and passes the page the movement, the buttons and the wheel (Chromium's jumps back to the middle left out). Esc,
  hiding or closing the tab lets it go. A page asks only during a person's click, never from the sign-in window.
  A page that reads a move's coalesced events or listens for `pointerrawupdate`, as streams and games do, gets them too (the
  owner, 2026-12-12: on the Chromium desktop GeForce NOW's cursor stayed where the capture began).
- Fixed: **a page that handles the right-click itself gets it**, as in Chrome (GeForce NOW's right-click opened Oracle's menu,
  a black box over the stream). Oracle's menu now comes after the page's own handlers, and only when the page did not take it.
- Security: **the penetration-test benchmark re-run on the 1.6.4 beta** (1.6.4 Part 14, item 2; `r2026121200`, `f5efed87`):
  30 clusters, about 779 adversarial assertions, every one run on the beta's commit and passing; the Secure Boot, encrypted
  install, confinement, security key, fingerprint and firmware-guard checks in QEMU on the same commit, passing; and a live
  machine checked read-only (Secure Boot, lockdown and module signing in force, rudolfd on loopback only, the firewall
  dropping the rest). 238 places in the page make HTML from data and every one is reviewed (627 before Trusted Types gave
  the page one policy); rudolfd has 500 requests (456 asked for by the page, 57 by the native shell, 36 narrow and 16 through
  `rudolf-rootd`). The test matrix gains the requests added since 1.6.3. One finding to diagnose: the website data key's
  check in QEMU fails where the test reaches in from outside the desktop (the key itself behaves), so cookies under that key
  are not yet shown to survive a restart on 1.6.4.
- The release workflow is `.github/workflows/rudolf-release2.yml` (it was rudolf-release.yml, whose runs GitHub holds queued
  with no job and will not cancel since some were left pending while it was disabled): the same steps, keys and environment.
- The release workflow is now `.github/workflows/rudolf-release3.yml`, with no schedule: it stays enabled and runs only when
  started by hand (the owner, 2026-12-12). rudolf-release2.yml's beta run was held the same way as the first file's (queued,
  then the workflow disabled before GitHub's busy runners took it), and a workflow that never needs disabling cannot be held.
- The release workflow (and the disc image's, which shares it) has a concurrency group of a new name: the old one was wedged by
  runs left pending while the workflow was disabled, so no new release could start.
- Security › Drive encryption: **Unlock with the TPM and a PIN** (1.6.4 Part 4, item 5; the page, built by Claude in Freebuff's
  place). Set a PIN… (the passphrase or the recovery key, then a PIN of 6 to 12 digits twice), Change the PIN…, Set the PIN again…
  after Secure Boot changed, Stop using the PIN…; the TPM's state said (the tries it still takes, locked for a while, not
  answering). An administrator's, each through the fresh prompt; the same rows in the native Settings and on Lite.
- Tests: Wine Gecko's check counts debian/wine itself, now that Settings also reads debian/winefolders and debian/winewhich.
- Tests: the Discs check's QEMU AutoPlay cases are said to be skipped, by name, while the newest beta's page has no AutoPlay
  (until the first 1.6.4 beta); the Disc view's "Get it" case lets the view go on reading the drives.
- The request lists' review (winapi.py's audit) is current again: the TPM's PIN requests (crypt/tpm-pin, crypt/tpm-off) named
  as asked by no window until their Settings page exists; the firmware guard's and the Windows folders' requests taken off
  that list now that Settings asks for them; the recovery key's check (fde64.js) reviewed.
- Tests: the release build's check of root's helper programs knows disktpm (the TPM's PIN, 1.6.4 Part 4 item 5): built by both,
  root's 0700, run by drives-home only, its source (rudolf-unlock.c) in what rebuilds the base layer.
- DVD playback's build (libdvdcss with TinyCC): **once the source is unpacked, the build can start TinyCC alone.** In the release
  tar and /bin/sh are one program (busybox's), so the right to start tar let the confined build start a shell; a second
  Landlock layer now leaves only TinyCC, and the build's self-test checks the shell and tar are refused.
- Native Settings' size budget is 1.1 MB (it was 1 MB): every page of Settings is one program, and this release's rows took it
  to 1035 KB. The other native apps keep 1 MB.
- Tests: **the Fingerprint check's font case runs on GitHub's runner.** Strict's font test assumed Fira Sans was installed; the
  runner has only FreeMono, so main's check was red. It now tests the fonts the computer has that Rudolf OS does not bundle
  (Fira Sans, FreeMono), and the check installs FreeMono. Lite's copy of the script (`rudolf-fp.h`) is made again
  from `fp.js`: #1243's last change to how Strict reaches an element's font properties had not reached it.
- Tests: **the fingerprint checklist end to end in QEMU, before a real reader** (1.6.4 Part 3, item 0). The fprint helper
  gains a test-only start option: libfprint's own virtual reader, turned on only when the kernel's command line has
  `rudolf.test.vfinger=1`, Secure Boot is off and the machine has QEMU's virtio-serial port `org.rudolfos.vfinger` (a refusal is
  said in System health; a release never takes the reader from its environment). Made-up fingerprints go from the host over
  that port, one picture a scan; pictures left waiting from an earlier request are thrown away. `fprint-check.yml`'s new `qemu`
  job (`iso/qt/sb/fprintq164_q.py`) runs the checklist on the newest beta: Chromium mode (a finger added in Settings, the lock
  screen, the page's administrator prompt, five wrong fingers then the password, Guest none, the prints unreadable once signed
  out), Native after a restart (the password first, its lock screen, Settings' own administrator prompt answered by a finger,
  a second finger added there) and Lite after a restart (the password first, its lock screen opened by the finger added on
  Native). The host test (`fprint163_t.sh`, cases 29-32) checks the start option's refusals and the relay with a stand-in port.
- Full-disk encryption: **the TPM with a PIN** (1.6.4 Part 4, item 5; the system's half). An encrypted RUDOLFDATA can now be
  opened at the start with a short PIN (6 to 12 digits) instead of the passphrase: a random secret in a third keyslot (2), sealed
  in the TPM to PCR 7 only (Secure Boot on, its keys and revocation list: Rudolf's own signed updates never change it) and to
  the PIN, so every wrong PIN counts toward the TPM's own lockout. The passphrase and the recovery key are always accepted as
  well. A change to Secure Boot that moves PCR 7, a TPM that does not answer, or the lockout falls back to the passphrase with a
  line saying why, never refusing to start; once open, `crypt/status` says "changed" and the PIN can be set again. The start-up's
  `rudolf-unlock` speaks to the TPM itself (no libraries; the PIN authorizes by an HMAC, never sent), and the same program is
  the encryption helper's `disktpm` (`drives-home crypt-tpm-pin`, `crypt-tpm-off`, `crypt-tpm-status`; rudolfd's
  `POST crypt/tpm-pin`, `POST crypt/tpm-off`, both an administrator's). Off by default; refused with Secure Boot off. Tests:
  `tpmpin164_t.sh` (swtpm; tpm2-tools' own policy session opens the same secret) and `tpmpin164_q.sh` (QEMU with swtpm as
  its TPM: the prompt, a wrong PIN, the handover, PCR 7 changed, the lockout). The Settings row is the pages' half (Freebuff's).
- New: **DVD playback (libdvdcss), built on your own computer, Debian's way: the system's half** (1.6.4 Part 18, item 6; the
  HP desktop's report). Rudolf OS never ships, hosts or signs libdvdcss. The Library's package "DVD playback (libdvdcss)"
  (`rudolf-dvdcss`, a new package kind `dvdcss`) will hold only TinyCC's bundle (a small compiler made from TinyCC's own source
  by `iso/systools/tccbundle.sh`), the libdvdcss version to fetch, the SHA-256 VideoLAN publishes for it and a `config.h`. It
  is installed only by an administrator (`rpk install --dvdcss`), never mounted where an account could see the compiler, and
  refused from an outside developer or holding anything else. After it is installed, the new `rudolf-dvdcss` fetches that
  version's source from VideoLAN's own server, refuses it unless its SHA-256 is the pinned one (downloaded by the build's own user, never root), and builds it confined: a user
  of its own (`dvdcssbuild`, 954), a network of its own with nothing in it, Landlock's files limited to its work folder, the
  compiler and the system's libraries, a filter with no sockets, namespaces or programs run from memory, limits on time, memory and size, every process it
  started killed when it ends. The library goes to a folder
  only root may write and only the disc reader's user may read, with its SHA-256 beside it; removing the package removes it.
  The disc reader is the only program that loads it, and only after checking its bytes against that SHA-256 (loaded from a
  sealed copy of the very bytes checked); a changed byte, a link or a file someone else could write is refused and said, and
  the disc is told as protected as before. While it is loaded the reader's filter allows the drive's two CSS requests, and
  as soon as the disc's keys are got, before any of its tables is read, the key exchange (whose region-setting form a filter
  cannot tell apart) is shut for good. Tests: `iso/qt/host/dvdcss164_t.sh` (29, on a stand-in source with no CSS code, built by TinyCC's real bundle),
  and the Discs check's QEMU step g (the reader's DVD_AUTH refused on the real drive, the build's confinement on the
  release's kernel). The Library's package itself, its CI check against VideoLAN's release and the Media Player's "Get it"
  install come next.
- Print queue check: **the suite checks Native's queue in the native Settings' own window again.** Since 1.6.3 Part 3 Settings is
  the native program, which draws its Devices page's queue rows itself, so the check's reading of the page's table found no
  window (`NO WINDOW`) and could not pass; the native Settings now writes those rows to the tests' state file (`RUDOLF_SET_STATE`,
  test-only, as its other state lines) and `iso/qt/sb/p161_t.py` reads them there, asking for the same three documents, the
  account's and `Sent to the printer`. Nothing of the page's or the queue's behaviour changes; the host job's Chromium check is
  unchanged. The check builds this tree's `rudolf-settings` into its fix disk and puts it in place in the guest: the release's own
  program has no such rows.
- **An encrypted Rudolf OS beside Windows, from Settings.** *Install beside…* (Update and recovery) has *Encrypt Rudolf OS's
  partition*, off by default: ticked, the passphrase twice (at least 8 characters), then only Rudolf OS's own partition is
  encrypted, never the other systems'; its start-up partition stays unencrypted (signed files only), as the window says. When it
  ends, the recovery key is shown and typed back once before the last page, as Install here's encrypted install does. *Make
  Rudolf OS larger…* (Storage and backup) now grows an encrypted partition too: it asks for the passphrase or the recovery key,
  and one that does not open it changes nothing and can be typed again. The key is sent in the request's body, never its address,
  and cleared from the window once sent. Same windows in Chromium, Lite and Native (docs/plan-1.6.4.md Part 5, items 1 and 3; built
  by Claude in Freebuff's place).
- **Settings › Apps › Linux says which Wine is in use, and Rudolf OS's fixes in it** (1.6.4 Part 9, item 5): a "Which Wine"
  row after "Windows programs" names the installed Wine's version and whether it is Debian's own or Rudolf OS's own (the App
  Store's "Wine with Rudolf OS's game fixes"), with that package's fixes listed one a line; while Wine is not installed, it says
  which one Install Wine installs (Debian's, unless Rudolf OS's is installed from the App Store) and where the other one is, and
  Install Wine's window (a Windows program opened without Wine) says the same. rudolf-debian's status reads it from Debian's own
  package record, every link kept inside Debian's root, and the fixes from the installed package's signed image
  (`iso/sys/rudolf-winewhich.h`); the native Settings shows the same row.
- Tests: **the native portal check's force-quit case, back** (the five native QEMU checks repaired after 1.6.3 Part 3 made
  Task Manager and Settings native programs). It ended the stand-in app through the page's Task Manager, which the native desktop no
  longer has, so the case got NO WINDOW. It now presses the native Task Manager's own **Force quit** in its Apps tab: the same
  request the page's Force quit makes (apps/end with force=1 for the app, as `apps57.js`'s `forceQuit57` does), and no administrator's
  permission. It asked `apps/kill`, which takes a window's id, with an app's id: rudolfd answered 400 and nothing was ended. That is
  fixed here too, so the button ends the app. That tab's state file names the apps
  that run and where each one's End and Force quit are (`iso/sys/apps/taskmgr.c`, under `RUDOLF_TM_STATE` only). The check builds
  this tree's `rudolf-taskmgr` into its fix disk and puts it in place in the guest, as `vivo-qemu-check` does for `rudolf-settings`.
- Fixed: the check of the native desktop's keys (the power key, the volume keys, Ctrl+Alt+Del, quick settings) closes Task
  Manager's own window again, as a person does with Alt+F4, and so runs to its end: Task Manager has been the shell's own program
  since 1.6.3 Part 3, and the check still closed it as a page of the desktop, which no longer exists. Nothing changes on the desktop. The shell's own state file (the tests' view) named no window on its
  `ontop` line when that window is a native program's (it named the page's apps and the Linux apps only), so Ctrl+Alt+Del's Task
  Manager read `ontop -` while it was above every window: it is named now, as the same file's `client` line names it.
- The Vivobook check (`vivo-qemu-check`) follows the native Settings' own window, which 1.6.3 Part 3 made a program of its
  own: it opens Settings at Display Properties, clicks that window's own background button, and times the click inside the
  computer (`iso/qt/host/fixtures/xclick.c`, built with the window watcher), so the 300 ms limit is still measured from the
  click itself. Since that window is what it drives, the check now builds this tree's `rudolf-settings` into its fix disk and
  puts it in place in the guest: its Display Properties case cannot pass with the release's own program under test.
- Fixed: **on the native desktop, a background chosen in Settings › Display Properties now shows on the desktop at once, before
  Apply** (and the accent colour, the appearance, the colours and the icon size with it), as Standard's page previews them: the
  native Settings gives its unapplied choices to the desktop as its User Settings and Sound pages already did, and Apply, Revert,
  Reset to defaults or closing it puts the saved ones back (found by the repaired `vivo-qemu-check`, its Display Properties case).
- **A push that cannot affect a check no longer starts it.** The 29 checks that a push to their own work branch starts
  (cellular, menus, sign-in, the Wine ones and the rest) now name the same files their pull request already runs on, so
  a rebuilt page or a CHANGELOG line pushed to that branch starts nothing; the 13 checks whose test loads the built page
  say so beside their paths and keep it.
- New: **AutoPlay: a disc going in is recognized, and the app that fits it is offered** (1.6.4 Part 18, item 3; the HP
  desktop's report). A DVD-Video (its VIDEO_TS) and an audio CD (its CD-DA tracks) are told by their kind, and a disc with
  files is looked at one folder deep and told as a disc of pictures, of music, of videos or another data disc. A prompt then
  offers the apps that fit it — the Media Player on the disc for a DVD or a CD, File Explorer on the disc for the others —
  with **Always do this** saving the choice for that kind with the account. Settings › Devices › AutoPlay lists every kind
  with Ask me (what happens until it is changed), the app, or Do nothing, and Settings' search finds it. Nothing is opened
  until the person chooses, and a blank disc, an empty drive or a disc Rudolf OS can read neither way is not asked about.
  No new request: rudolfd's `discs` and `fs/list`. Tests: `iso/qt/shell2/disc164ap_t.js` (page, 24) and the Discs check's
  QEMU step h (the prompt on the running desktop).
- New: **a protected DVD is told in plain words, and the package it needs named** (1.6.4 Part 18, item 5; the HP desktop's
  report). When a DVD is protected (CSS), the Media Player's Disc view now says “This DVD is protected (CSS). Rudolf OS can
  get what it needs to play it: the Library’s “DVD playback (libdvdcss)” package.” and offers **Get it**, which names that
  package and says where it comes from — the Library, from Settings › Apps — and nothing more: it is not there yet, so
  nothing is fetched, installed or linked, and the disc is never played as noise. Close leaves the Disc view as it was, and a
  disc that cannot be read still says why. No new request.
- Oracle: **each tab's memory in its tooltip is now checked in Lite too** (1.6.4 Part 6, item 3's test): the Lite engine
  check rests the mouse on a real tab in rudolf-webkit and reads the tooltip's line, which says Lite's way that WebKit does
  not tell which of its page processes shows which tab, and gives those processes' memory together — checked against the
  page processes' own number and memory.
- Oracle: **each tab's memory in its tooltip is now checked on Native** (1.6.4 Part 6, item 3's test): the Native check
  rests the mouse on a real tab of Oracle's own Chromium and reads the tooltip's line, with the processes reply coming
  from rudolfd's own code (`iso/qt/host/fixtures/procs164.c`) and the measurement from rudolf-launch's trace of Oracle's
  tabs.
- Settings › Apps: **Windows programs' folders** (1.6.4 Part 9, item 6, the page; built by Claude in Freebuff's place). Each Windows
  program is listed with the folders it may use beside its own Wine folder: Add a folder… (File Explorer chooses the folder; the program
  may read it, or read and change it), Remove, and "Keep each Windows program to its own folders". The same on the native Settings.
- Oracle: **Inspect** (docs/plan-1.6.4.md Part 6, item 2; Chromium and Native's Oracle): with Settings › Developer ›
  "Developer tools for websites" on (off by default; not for Guest), F12, Ctrl+Shift+I and Inspect in the page's
  right-click menu open Chromium's own developer tools for that one tab, in a window of their own, opened by
  rudolf-launch over its private pipe (no debugging port). The shell marks the tab with a one-time word in its own
  world, which the page cannot touch; never a Tor window, the encrypted setting's windows, a sign-in window or the
  desktop's own page. With the switch off F12 in a website does nothing. Lite's half comes next.
- Oracle: **Inspect on Lite** (docs/plan-1.6.4.md Part 6, item 2, Lite's half): the same switch, keys and menu item open
  WebKit's own Web Inspector for that one tab, in a window of its own named for the page ("Web Inspector — ADDRESS"), closed
  with its tab. rudolf-webkit turns developer extras on for that tab alone, only when asked, and off again when its tools
  close; the desktop's own page never has them. Never Guest's tabs or a network's sign-in window; a page's own made-up F12 is
  never taken for the person's.
- Media Player: **a DVD's own menus** (1.6.4 Part 18, item 4, step 4; the HP desktop's report). A DVD with menus of its own now
  offers *☰ Disc menu* beside *Play*: the whole disc played from its start as a DVD player plays it (libdvdnav in the confined
  reader): its introduction, its menus, the titles they start and the menu again after them, all in one stream on the three
  desktops. A menu's buttons are chosen with the bar's ▲ ▼ ◀ ▶ and *OK*, the keyboard's arrows and Enter, or by clicking or
  pointing at them in the picture; *Menu* and *Title menu* go to the disc's menus from a title, and *Chapter ⏮ ⏭* move within
  it. The button chosen is drawn in the disc's own highlight colours, also on discs whose buttons are invisible until chosen. A
  disc whose menus cannot be played says so, and its titles and chapters stay in the list as before. Each key is a new rudolfd
  request, `POST discs/key`, for the stream that is playing: rudolfd appends it as one line to a file of its own that the reader
  reads as its standard input (no pipe or socket; the request stays in the narrow confinement, and the reader's own confinement
  is unchanged). Adds libdvdnav (Debian's, about 90 KB) to the base layer, beside libdvdread: the disc reader adds 295 KB in all.
- Oracle: **the fingerprinting protection's setting: Strict, and a site set to Off** (1.6.4 Part 17, item 5, the script's half).
  Each account keeps one setting for Oracle's protection, with its other site settings: Standard (the default), Strict or Off, and
  the sites set to Off. Strict also gives a site a blank canvas, a blank WebGL picture and silent audio when it reads them back, and
  lets it find only Rudolf OS's own fonts (the ones every Rudolf OS has) and its own web fonts, not the ones you or your programs
  installed. A site set to Off (a drawing app, a map or a game that breaks) gets the real values. The setting goes only to the
  protection's own copy in each tab, where no page can read it or change it; Tor windows answer alike whatever it says. Settings ›
  Oracle › Fingerprinting and the site menu's switch come next (item 6).
- Settings › Update and recovery › System extensions: **Install from a file…**, on the page and Native (1.6.4 Part 2, item 1).
  The file is checked as an install would check it before anything is written (Rudolf OS's release key only, this base and this
  kernel, only what an extension may hold, nothing of Rudolf OS's replaced), and a refused one says why ("Refused: …"). A good
  one is shown first, with its name, version, files, kernel modules, its start script, its key and the version installed now (an
  update), and the plain words about the risk. Install asks for an administrator's password and installs that very file (its
  SHA-256), as Install… in the list does; Cancel forgets it. Tests: extfile164_t.sh (36), qt/shell2/extfile164_t.js (16).
- Settings › Devices: **Start-up and Recovery**, on the page and Native (1.6.4 Part 13, item 3). It says where the firmware
  stands: Secure Boot on, off (with the firmware's setup as the way back) or in Setup Mode; Rudolf OS's key enrolled or not (with
  Prepare Secure Boot and then MokManager for what the desktop cannot do alone); Recovery the official one or not (with Put back
  the official start-up files); and the drive's start-up files against the firmware's own lists now: not revoked, or which one is
  revoked and why, or **cannot tell** — never shown as safe when a list could not be read. A firmware update's own lines follow
  it, saying what the first start after it found and put back. "Check an update file…" checks a revocation update before it is
  applied: a `.sbat` or `.txt` file is shim's SBAT level, anything else a dbx list, and the answer is "Allowed: …" or
  "Refused: …" with rudolfd's why.
- **The checks' queue, measured and trimmed.** On 2026-12-04..2026-12-11 6,265 runs of 163 workflows took 7,823
  run-hours, 38 % of them ended cancelled, and 1,742 runs worked past the close of the pull request they belonged to
  (docs/checks-cost.md). A closed or merged pull request's queued and running runs are now cancelled by a workflow of
  their own (`.github/workflows/pr-closed-cancel.yml`: it checks nothing out and its token can only cancel), the one
  check without a concurrency group has it, and the full sweep prints the queue's state every week
  (`iso/systools/checkscost.py`).

- File Explorer: **a DVD or CD drive in its places, with the disc's name and kind, and ⏏ Eject** (1.6.4 Part 18, item 2; the HP
  desktop's report). A drive shows as "HOMEMOVIE — DVD-Video (sr0)", "audio CD (sr0)", "a disc Rudolf OS cannot read (sr0)" or,
  with no disc, "Disc drive (sr0)". A click on a data disc or a DVD-Video opens the disc read-only, as a USB stick's pane is: its
  files can be copied into Rudolf OS and nothing can be written to the disc; on an audio CD or an empty drive it opens the Media
  Player's Disc view. ⏏ Eject is beside the drive and in its right-click menu (the disc unmounted first, then the tray opened),
  and the disc Rudolf OS started from is listed but never ejected. With no drive at all, rudolfd's own reason is shown ("check
  the drive's cable and the firmware setup…"). A disc going in or coming out redraws the places by itself. No new request:
  rudolfd's `discs` and `eject`. Tests: `iso/qt/shell2/disc164fe_t.js` (page, 22: every disc kind and no drive) and the
  Lite engine's places check.
- Oracle: **a web page saved to C: or an .HTML file from File Explorer no longer opens to a blank white page now and then.**
  The page was handed to its own address in two loads back to back, and the second sometimes never drew; it is now one load,
  and a page that has not drawn 2.5 s after it loads is loaded again (at most twice). Welcome to Oracle was hit the same way.
- Tests: the Fingerprint check's WebRTC test starts Oracle's real tabs the way their test has since 1.6.4 Part 17 items 3 and 4 (the real
  shell with its stand-in desktop), so it checks them again instead of failing before they open.
- Security keys: **three wrong PINs in a row are told as they are** (1.6.4 Part 7, found with a CanoKey in QEMU): the key's own
  lockout until it is plugged in again, no longer "reset the key with its maker's tool", which would have wiped it. A new
  check runs #519's checklist with a whole FIDO2 key (QEMU's CanoKey) on the newest beta, on Chromium mode, Native and Lite.
- Developers: **the weight benchmark measures every system** (docs/weight-benchmark.md): the balloon's statistics are
  polled on the running machine before they are read (QEMU 8.2 stored the interval from the command line but never
  started the polling, so every counter came back zero), Rudolf OS's desktop is found by its guest's own
  `/run/rudolf/bootok` instead of its screen (QEMU dumps Rudolf's virtio-gpu one colour), a counter of "no value" is
  no longer read as a figure, and the table carries the machine's own idle CPU.
- Tests: **the native portal check finds a Linux app's file dialog again** (after 1.6.3 Part 22 made File Explorer the one file
  chooser, the two Native cases still looked in the shell's hidden page, `do-bg`, which draws no `.xpk` any more, and waited for
  `ontop do-bg`): N5 and N11 now read File Explorer's own window, the one the desktop gives the request (`app explorer … focus=1`,
  titled "<the app's ask> for <the app>"), and still ask for exactly one `.xpk`, named for the app, in front of Notepad and
  Calculator and in neither of their windows. Both failed the same way on `main` with the desktop right;
  `iso/qt/host/nportal160_t.sh` case 3b has read that window since Part 22.
- Tests: **the portal check's Standard reference no longer types into a locked screen.** Its own idle lock came on first: the
  Flatpak install takes ten minutes without a person, so the screen saver and then the lock screen were under the keyring's prompt,
  the fields took two of the typed letters (`New password: **`, an empty Confirm) and the app never got its keyring — S3 to S5 and
  S7 to S8, red on `main` too, as run 48675961646's screen shots show. The check wakes the screen and unlocks it, as a person at a
  locked computer must, before it starts the app, and S2 now also demands that the prompt is the window that takes the keyboard
  (`document.activeElement` is its first field, no screen saver and no lock screen). The desktop is right: a locked screen takes
  no app's prompt.
- Oracle: **the fingerprinting protection, cheaper and never late** (1.6.4 Part 17, follow-up to items 3 and 4). Its cost on a
  page's start is now about 1.5 ms (it was 3.5 to 5): WebGL's parts are changed at a page's first WebGL picture or once it is idle.
  A page Oracle opens itself (a new tab's first page, an address typed) that the protection reached only after its own scripts had
  started, as a redirect to another site could make happen, is loaded again once, protected from its first line.
- Rudolf's name is written "Runtime Driver-Open Linux Framework", with a hyphen, so it reads as an open-to-drivers Linux framework
  (the sign-in screen, About Rudolf OS, VER, the Prompt and README.TXT).
- Native: **the compositor's measure, its prototype** (1.6.4 Part 15, item 1, the agent's half; nothing changes on the
  desktop). Before a compositor is built into rudolf-native, a prototype of one (`iso/qt/host/fixtures/compproto.c`: every
  window redirected with XComposite, XDamage for what changed, XRender into a back buffer, the X Present extension to put it on
  the screen at the next refresh, a 60 Hz timer where Present is missing; a full-screen window on top left drawn straight) is
  measured without and with it, idle, scrolling, playing a video and typing. Under Xvfb at 1920x1080: nothing painted while
  nothing changes (0.2 % of a processor); one paint per refresh at most (scrolling 60 fps, 1.4 ms a paint); a letter on the
  screen 9 ms after it is drawn (half a refresh, vsync's price; 0.4 ms without); five maximized windows 46 MB (their pictures
  and the back buffer), the X server 46 MB more, inside the plan's 60 MB. The same in QEMU on the newest beta's native desktop
  with five apps open: comp164-check.yml's artifact. The owner's Vivobook and ThinkPad measure decides items 2 to 6. Tests:
  comp164_t.sh (13), comp164_q.py (QEMU).
- Security: **an encrypted Rudolf OS beside another system, and growing an encrypted Rudolf OS** (1.6.4 Part 5, items 1 and 3).
  Installing beside Windows (or another system) can now encrypt Rudolf OS's own partition, RUDOLFDATA, with the same LUKS2
  volume, passphrase and recovery key as Install here's whole-disk encryption: the one encryption helper encrypts that
  partition alone, known by the GPT partition GUID it was just given, and the start-up opens it at each start. RUDOLFBOOT (the
  start-up files the firmware reads) and RUDOLFMEDIA (the signed boot image) stay unencrypted, as they must, and the other
  system's partitions are never read or written. *Make Rudolf OS larger* now grows an encrypted RUDOLFDATA too: its passphrase
  or recovery key is asked for and proved before anything is written (a wrong one changes nothing), then the partition, the
  encrypted volume and its file system are grown while Rudolf OS runs; a grow cut short is finished at the next start. The
  requests: `install/beside?…&encrypt=1` and `install/grow` take the key in the body (only ever on the job's standard input),
  and `install/recovery-test` takes `part=N` for a RUDOLFDATA that is not partition 3. Settings' windows for both are next
  (Freebuff's). Tests: besidecrypt164_t.sh (13) and besidecrypt164_q.sh (QEMU: the encrypted install beside a stand-in Windows,
  the start-up's helpers finding it, then grown online with the passphrase and the recovery key).
- Security: **full-disk encryption, step 4: Recovery mode and the USB installer on an encrypted drive** (1.6.4 Part 4, item 4).
  Recovery mode started from a USB stick on an encrypted computer asked for the computer's passphrase and opened its drive, but
  then handed over to the computer's recovery system naming the stick as its media, so that system's start-up looked for the
  volume on the stick's drive, found none and could not start: it is now told the computer's own boot image (the drive's start,
  or its RUDOLFMEDIA beside another system), as a start from the drive itself is, and a start-up handed a key whose media's drive
  has no volume tries it on the first internal drive's (the one the stick asked for) without a second prompt. The Encrypted
  install QEMU check now also starts Recovery mode from the encrypted drive (recovery.efi asks once, checks the official
  recovery system and hands the key over), Recovery mode from a stick on it, and the USB installer installing again over the
  encrypted drive (refused until "erase" is chosen, then a new volume and recovery key; the old passphrase no longer opens it).
- Media Player: **a DVD's subtitles, and a smooth picture on interlaced DVDs** (1.6.4 Part 18, item 4, step 3; the HP desktop's
  report). The disc bar has *Subtitles* (Off, or each of the title's subtitle tracks by language): the confined reader decodes the
  disc's own subtitle pictures with the program chain's palette and draws them into the picture at their moments, so the same
  `<video>` shows them on the three desktops. *Off* still shows what the disc itself forces (a sign, a line in another language),
  as a DVD player does. A DVD made from video (a camcorder's, a TV recording) is interlaced: its frames were shown combed
  wherever something moved; the reader now deinterlaces them (FFmpeg's bwdif, only the frames the disc marks interlaced, at the
  disc's frame rate; a film's progressive frames are untouched), and every frame is made the stream's size, so a disc whose
  cells change size no longer reaches the encoder in another shape. Costs about 1% of a core more. rudolfd's `discs/link` takes
  `subs=0..32` (no new request; the confinement lists are unchanged). The disc's menus (libdvdnav) are the next step. Adds
  nothing to the image: libavfilter was already there for GStreamer's libav plug-in.
- Security: **a system extension from a file** (1.6.4 Part 2, items 1 and 2: rudolfd's requests, rpk and the checks; Settings'
  "Install from a file…" row on the three desktops is the next step, Freebuff's or track D's). A system extension (a printer's
  filter, a driver) no longer has to wait for the extensions' list: `rpk ext add FILE` (as root; `--yes` for a script, a
  question on the terminal otherwise) and rudolfd's `sysext/file/look` and `sysext/file/install` (an administrator's password,
  and on Part 12's list of fresh confirmations, with installing and removing one from the list) install one from a file. It is
  checked before anything is written (`rpk sysext-look`): signed by Rudolf OS's release key only (never a Library or
  developer key, nor one added with `rpk key add`), for this base and this kernel, holding only what an extension may, and,
  new for every extension, **refused if it would replace a file of Rudolf OS's own** (`/usr/bin/rudolf-settings`, any
  file of the base) or one another extension in use has; a copy with one byte changed is refused. What is shown first: its
  name, version, files, kernel modules, start script and the key that signed it; what is installed is that very file (its
  SHA-256). The security log records the install from a file, the key and the number of files, all of them listed in
  `/persist/pkg/sysext/files/NAME` (gone with it). An extension whose files cannot be laid over at a start is now left out
  and said so, instead of being shown in use with its files missing. A new boot menu entry, **Start without system
  extensions**, starts once with none (UEFI's menu; the entry's name decides it, so Secure Boot is unchanged). Tests:
  extfile164_t.sh (32), extfile164_qemu.py (20, five starts on the newest release's kernel, a throwaway key).
- Security: **"A new keyboard was plugged in: allow it?"** (1.6.4 Part 13, items 1 and 2, the dialogs; built by Claude in
  Freebuff's place, the owner 2026-12-07). A USB device that says it is a keyboard (as a "BadUSB" stick does) now waits until
  someone answers, on all three desktops: a box at the bottom right, where Bluetooth's pairing question is, with the device's
  name, Don't allow and Allow, answered with the pointer or a keyboard already working (the new one types nothing until then);
  the answer is remembered for that device. A keyboard unplugged takes its question with it, and a computer with no keyboard
  working never asks (its first keyboard is let in). After unlocking, one line says what was plugged in while the screen was
  locked and has now been let in.
- The Start menu no longer lists "Rudolf OS" several times among the Linux apps: the launchers Rudolf OS's own Chromium makes
  for its web apps (the desktop's, once per build, and sites installed from Oracle) are not Linux apps and are left out.
- Oracle: **fingerprinting protection** (1.6.4 Part 17, items 3 and 4). A site can no longer recognise Oracle by what it draws: in
  normal and private windows, canvas, WebGL and audio readback change by a few lowest bits, the same for a site (the top frame's
  registrable domain) in one session and different for another site, another session or a private window; WebGL names the
  graphics card's family only; processors (2, 4 or 8, never above the real number) and memory (at most 8 GB) are chosen the same
  way; media devices' names stay hidden until a page is given the camera or microphone; Lite's WebRTC gives no address of this
  computer's. **Tor windows are now uniform**: every Rudolf OS Tor window gives the same answers (blank canvas and WebGL readback,
  fixed WebGL names, 2 processors, 8 GB, UTC, en-US, the page letterboxed in steps of 200 × 100), and their start page says so.
  One script (`iso/shell/fp.js`) runs before a page's own in every frame and in workers made from a page's blob: in Oracle's
  real tabs the shell gives it with each navigation (a site's Content-Security-Policy gets that one script's hash only, and
  a list of Trusted Types policies one name), and
  in Lite rudolf-webkit gives it as a user script (`rudolf-fp.h`, made by `iso/systools/mkfph.py`). Found: Chromium 158 gave a
  tab's content scripts only to the processes it was in when they were given, so a second tab of one site, or a tab's second
  site, had none (the 1.6.0 note about "the first tab"): the shell now gives them again at the start of each navigation. Tests:
  `fp164_core_t.js` (the script alone, 60 checks), the Fingerprint check's real shell and Lite tabs, and `torwin59_t.sh` /
  `tor_native_t.sh` (a Tor window's time zone and language).
- Linux apps: **Rudolf OS's own Wine installs from the App Store** (1.6.4 Part 9, item 4; the package itself, `rudolf-wine`, is
  the Library's next step). A Library package can now hold Debian packages for Rudolf OS's Debian (rpk's kind `debs`): only
  `debs/*.deb` and the source, built for Debian 13, signed by the Library (never an outside developer's), nothing of it run on
  Rudolf OS. Installing one hands its packages to Debian's apt only after rpk has checked the stored package's signature again,
  as an open folder (never a path Debian could redirect); inside Debian each .deb is checked once more (a package the rpk lists,
  a `+rudolf` build) and becomes a local package source pinned above Debian's own for those packages only: the Wine installed
  now is replaced, Install Wine installs Rudolf OS's, and Debian's newer Wine is not taken until Rudolf OS's next build follows
  it. Removing it gives Debian its own Wine back (kept, and tried again at Debian's next update, when Debian's cannot be got
  then). Wine's folders and the programs in them are kept. Checked with a real apt and dpkg on Ubuntu and in Debian 13
  (`debs-check.yml`).
- Media Player: **Play a DVD or an audio CD** (1.6.4 Part 18, item 4, step 2; the HP desktop's report; built by Claude in Freebuff's
  place). A *💿 Disc* button opens the Disc view: each drive and what is in it (no disc, a blank disc, a data disc, or why no drive
  is seen); a DVD's titles with their length, chapters, sound tracks (language and kind) and subtitles, the main title first
  (*▶ Play*); an audio CD's tracks by their CD-Text names. A DVD's title plays with a bar for its chapter and its sound track, and
  ⏮ ⏭ move by chapters; a CD's tracks play one after another. Each play asks rudolfd for a new link (the confined reader's stream
  is read from its start, so the seek bar is off for a disc); Stop lets the reader go at once. A protected DVD (CSS) is told in
  words, never played as noise; a disc taken out is told. Lite and Native: WebKitGTK's own autoplay policy now allows sound
  without a click on the desktop's pages, as Chromium's desktop does (`--autoplay-policy=no-user-gesture-required`): before,
  a sound starting after the click's moment (a playlist's next track, a disc's title once its link was made) was refused there
  only. Subtitles, the disc's menus and deinterlacing follow. Adds nothing to the ISO but the page's code (about 10 KB, with the styles and the player's hooks).
- Settings: **Encrypt the whole disk, and Security › Drive encryption** (1.6.4 Part 4, items 1 and 3; Part 5, item 4; built by Claude
  in Freebuff's place). Update and recovery's Install Rudolf OS on this computer has *Encrypt the whole disk* (off by default, with
  what it protects and what it costs): ticked, Install here… asks for a passphrase twice, then installs encrypted, shows the recovery
  key once ("write it down, keep it off this computer") and has it typed back before the last page. Security Settings › Drive
  encryption says what is encrypted and with what, with *Change the passphrase…* and *Check the recovery key…* (an administrator's).
  The same rows on the native Settings, which opens the same windows.
- Oracle: **WebRTC no longer gives a site this computer's own address** (1.6.4 Part 17, item 2: Chromium's own protections first).
  Every Chromium that shows Oracle's tabs (Standard's desktop, Oracle's own on the native desktop and for the encrypted setting)
  starts with WebRTC's IP handling policy "default public interface only": a site's connection is given no address of this
  computer's adapters (a home network's 192.168.x.y, or even a random `….local` name), only the public one a STUN server sees; video
  calls still connect through it or a relay. Chromium's own tabs gave the real address before (the desktop's camera flag, which lets
  Chromium treat every page as allowed the camera). Tor windows' "WebRTC only through the proxy" was given by a switch Chromium does
  not have (`--force-…`), so only the profile's setting held it: now both. Measured: this Chromium offers no protection of its own
  for the canvas, WebGL, audio, fonts or hardware that a switch turns on (items 3 and 4 add it). Tests: `fp164_rtc_t.sh` (a private
  address in a network namespace; Chromium's own tabs and Oracle's real tabs, the shell's controlled frames, in normal, private and
  Tor windows), and the Fingerprint check now measures Oracle's real tabs too (`fp164_shell.js`).
- Security: **a Windows program is kept to its own Wine folder** (1.6.4 Part 9, item 6; the owner, 2026-12-06). A Windows
  program started from the desktop (the Start menu, the desktop, or a .exe opened with Wine) may read and write its Wine folder
  and the folders picked for it, read the folder of the file it was opened with, and use what Wine itself needs; the rest of
  the account's files (Documents, Desktop, Pictures, ~/.ssh, the keyring, settings, other launchers) are refused, and it cannot
  reach the session's bus. Landlock, applied by rudolf-debian as the account's own user just before Wine starts: no new
  privilege, and nothing the program starts can undo it. Wine's server, which opens files for every program of a Wine folder,
  is inside the same walls. A program that cannot start this way says why in one line (shown first in the box of a program
  that ended at once). The list of each program's folders is the account's own (`~/.config/rudolf/wine-folders`, which a
  Windows program cannot write); rudolfd's `debian/winefolders` and `debian/winefolder` read and change it (Settings ›
  Apps › Linux's list follows). Checked with the real Wine (`winecage-check.yml`).
- Sound: **sound starts every time** (1.6.4 Part 19, items 1 to 4; the owner: the computer sometimes started without sound).
  The desktop waits at most 3 s for the sound server (5 s before, and PulseAudio's whole start-up with it) and the rest goes on
  in the background: a server that is slow, fails or hangs on a card is waited for and started again (about a minute in all,
  the third try without the cards, each opened after it); meanwhile ALSA's default device plays into nothing, so Chromium can
  no longer hold the card the server is opening, and Chromium's sound, if it started before the server answered, is started
  again through it. A check at 15, 30 and 60 s after the start and after sleep opens a card that came late or was busy, moves
  the default output off an HDMI or DisplayPort output with nothing plugged in (headphones, then the speakers), unmutes it
  after the start unless you set the volume, and starts a stopped server again (twice a start at most). Task Manager's Restart
  sound works again: it never stopped the old server (the system's pkill has no -u), so it left the computer silent. What it did is in
  the system report (Sound) and, when sound could not be brought up, in System health with what to try. Tests:
  sound164_t.sh, and the Sound check's QEMU start with an emulated sound card, timed against main.
- Tests: **Oracle's fingerprint, measured** (1.6.4 Part 17, item 1; built by Claude in Freebuff's place): Rudolf OS's own fingerprint
  test page (`iso/qt/fp/fptest164.html`, no outside service: canvas, WebGL, audio, navigator, screen, time zone, fonts, media devices,
  WebRTC, in the page, an iframe and a worker) and the Fingerprint check (`fp164_t.sh`), which opens it in Oracle's Chromium (normal,
  private and Tor windows, with the session's flags) and in Lite's real tabs, in two sessions on two sites. What each gives today is in
  the plan: every answer the same on every site, in every session and window; Chromium's normal and private windows give WebRTC the
  computer's own local address (item 2 changes that). Nothing in Oracle changes yet.
- Devices: **A DVD or audio CD can be read and played, safely** (1.6.4 Part 18, item 4, step 1; the HP desktop's report). A new,
  confined reader (`rudolf-discread`) is the only program that reads what is on a disc: it runs as a user of its own, with no
  files, no network, no programs and no other process it can reach, and sees only the drive rudolfd hands it. It lists a DVD's
  titles, chapters, audio and subtitle tracks (and whether it is protected), and an audio CD's tracks with their CD-Text names, and
  plays a title from any chapter with any of its audio tracks as a video every desktop plays (VP8 and Opus: Chromium has no
  MPEG-2 or AC-3), and an audio CD's track bit for bit. A protected (CSS) DVD is told as such, never played as noise. The media
  player's Disc view, AutoPlay and the drive in File Explorer come next (step 2 and items 2, 3 and 5). New in the image: the
  reader and libdvdread, about 180 KB in the base layer; FFmpeg's libraries were already there. No libdvdcss.
- Devices: **DVD and CD drives are recognized, and each disc going in is told** (1.6.4 Part 18, item 1; the HP desktop's report).
  A disc with files opens read-only like a USB stick and its notification opens it in File Explorer; a DVD-Video, an audio CD and
  a blank disc are told apart; ⏏ Eject (and the drive's own button) unmounts the disc first, then opens the tray, and never takes
  the drive away as it does a USB drive. The drive stays root's and the cdrom group's, which no account is in: an account reads a
  disc only through rudolfd, whose drives helper opens the drive read-only and hands it over. When no drive is seen, rudolfd's
  `discs` says why, from what the disk ports answered (a port turned off in the firmware's setup, a cable, a controller without
  a driver). Playing discs, the desktop's drive and AutoPlay follow in Part 18's next items. No new package: udev's cdrom_id was
  already in the image (the build now stops without it).
- Security: **A firmware update can no longer leave Rudolf OS or Recovery unable to start without saying so** (1.6.4 Part 13,
  item 3, step 2; Claude's half). A Secure Boot revocation (the firmware's forbidden list, dbx, or shim's SBAT level) can revoke
  the programs a computer starts Rudolf OS through, and a BIOS update can reset Secure Boot's keys, shim's enrolled keys or the
  boot entries. Now: rudolfd checks an update before it may be applied (`fw/guard/check`: a dbx update or an SBAT level against
  shim, MokManager, the boot menu, rudolf.efi and recovery.efi, by hash, certificate and SBAT generation, with the new
  `rudolf-sbguard`; an update that would revoke one, or cannot be read, is refused, saying which; a BIOS update only while the
  files start today and Recovery is the official one). The first start after a firmware update compares the firmware's version
  with the last start's and then puts Rudolf OS's firmware entry back, says when Secure Boot was turned off or its keys reset,
  when Rudolf OS's key is no longer enrolled (Settings › Security › Prepare Secure Boot, then MokManager), and when the
  firmware's lists now revoke a start-up file, in System health and for the firmware page. Each week a check compares the shim
  Rudolf OS ships with Microsoft's newest forbidden list and shim's newest SBAT level, so a release is never built with a shim
  they revoke. There is still nothing that installs firmware (the firmware page stays read-only). Tested on the release's own
  kernel under real UEFI firmware in QEMU (Firmware-update guard check).
- Security: **USB devices plugged in while the screen is locked wait until it is unlocked** (1.6.4 Part 13, items 1 and 2, step 1;
  the core and rudolfd's half). While the lock screen is up, on all three desktops, the kernel takes a new USB device but lets no
  driver have it (`/usr/lib/rudolf/usbhold` sets each USB bus's default for new devices to "wait"): a stick is not mounted, a
  network adapter not brought up, and a "BadUSB" stick that says it is a keyboard cannot type. The keyboard and mouse already in
  keep working. When the account unlocks (its password, a finger, or signing in), what waited is let in and announced as when it is
  plugged in, and System health says what each was. A keyboard plugged into a computer with no keyboard working is let in at once,
  so the screen can always be unlocked. Ready for the next step: while a desktop can ask (its dialog, which comes next), a new
  keyboard waits for "A new keyboard was plugged in: allow it?", the answer kept per keyboard; until then nothing is asked.
  Tested on the release's own kernel in QEMU, with a stick, a keyboard and a mouse plugged in while locked (USB held while locked
  check).
- Security: **Ask again before system changes now covers the accounts** (1.6.4 Part 12, step 2). rudolfd checks every
  administrator's password against its copy of the accounts' record, so a script that got into the desktop page could have added an
  administrator of its own with a password it knew, and then allowed itself anything. Now rudolfd compares each save of the record
  with its copy: an account made or removed, an account made an administrator or a standard account, or another account's password
  changed is kept only with an administrator's permission, and an account's own new password with that account's own current
  password (no administrator, as decided). Without it the rest is saved, the accounts stay as they were, and the desktop asks an
  administrator once; not allowed, the accounts are put back on the desktop too. User Settings' Apply, Reset password and restoring
  a backup get the permission with the password they already ask for, so nothing new is asked; the first account at setup, a
  name, a picture and a sign-in's own updates need nothing. Found and fixed with it: the check's own test let a failed file check
  pass silently (its own case 18 had been wrong since step 1).
- Security: **Settings › Security › "Ask again before system changes"**, on all three desktops (1.6.4 Part 12, item 2): a switch,
  on by default, with a line under it saying what it does. Turning it off asks an administrator for that very change (so a script
  cannot turn it off quietly); turning it on asks nothing; a standard account sees it but cannot change it. Search in Settings finds
  it. Native: Search in Settings' index takes 8 KB less room, which this row needed under Settings' 1 MB budget.
- Native: **an administrator's prompt dismissed with Escape no longer counts as allowed.** Escape ended the native apps'
  administrator prompt with an answer that many of Settings' actions took for Allow, so, for example, Security's firewall switch,
  Secure Boot's Cancel the request, and Debian's or Wine's installs went ahead without the password. Now only Allow (the right
  password, or the administrator's finger) lets an action go ahead (librudolf-ui).
- Native: **the start menu's scrollbar works** (the HP desktop's report: "the scroll bars on the start menu don't work, and
  don't slide at all"): its arrows, its track and its thumb now scroll the list as on Chromium mode; it was only drawn.
- The page: **Trusted Types, the Mobile network page, the Games tab, Properties and Blitzen's Developer window**
  (1.6.4 Part 1, item 2): Settings › Mobile network with a modem's SIM card (its PIN and PUK), the operator's settings,
  the connection and the signal, the App Store's Games tab and its Flathub list, a desktop icon's Properties window and
  Blitzen's Developer window build their markup with the page's reviewed policies (`desktop/tt64.js`) instead of plain
  strings: 47 places, `htmlsinks.py --tt` 487 → 440 in all. The three Properties rows that hold an input or a select
  (the shortcut key, Run and Comment) are read with `ttParse` and their nodes imported, so the elements are the same;
  the Games tab's "Needs the graphics card" label is a policy-made value, and its one `insertAdjacentHTML` appends nodes.
- The page: **Trusted Types, System health, the Terminal and the USB stick pages** (1.6.4 Part 1, item 2): Settings' System
  health with its Last starts and Self-test windows, the Terminal (its bar, its tabs, Debian's setup page and the Linux
  rows in Settings › Apps), Linux apps (the App Store's list, an app's page, the Get dialog, the Installed list and the
  taskbar buttons) and the USB stick pages (make a stick, back up to a drive, restore a backup on the first start, new boot
  files) build their markup with the page's reviewed policies (`desktop/tt64.js`) instead of plain strings: 66 places,
  `htmlsinks.py --tt` 487 → 421 in all. Behaviour is unchanged; an emptied element is emptied with `replaceChildren()`,
  and the two places that added markup to a list append a node instead of a string.
- The page: **Trusted Types, the desktop's own shell and the apps drawn in it** (1.6.4 Part 1, item 2): the page's
  window frames, menus and dialogs, WordPro's editor and its tables, Notey, the card games, Paint, the media player, the
  emulator and Quake windows, the clock and the widgets, Wi-Fi's network list and radios, the hardware check's steps,
  Blitzen's chat and what it looks up, and the Settings pages they share now build their markup with the page's reviewed
  policies instead of plain strings (269 places, `htmlsinks.py --tt` 1,048 → 691 in all). Three frames that show a
  web page or a saved page (Oracle's, the note and saved-page previews) keep their own document until a reviewed frame
  helper exists; `htmlsinks.py --tt` names them. In WordPro an insertion (a link, a footnote, a template, a paste) is
  inserted as nodes rather than by the browser's insert command.
- The page: **Trusted Types, the app windows** (1.6.4 Part 1, item 2): Task Manager, Startup, the image, PDF, Code
  Editor and Archive windows, the App Store, Calendar, Contacts, Clock, Weather, Camera, Characters, Help, Event Viewer,
  Font Viewer and the app dialogs now build their markup with the page's reviewed policies (desktop/tt64.js) instead of
  plain strings: 84 places, `htmlsinks.py --tt` 1,048 → 964 on this branch. Two places in a `.RAPP` sample app's own
  source text stay as they are: that code runs in its own frame, which has no policies (Part 1, item 4).
- The page: **Trusted Types, the first files converted** (1.6.4 Part 1, item 2): the desktop's HTML sinks in WordPro's
  comments and reading view, WordPro's hyperlinks and bookmarks, Notey, mail's compose window, Oracle's saved passwords and
  reader, File Explorer's previews, the Office apps (office45, spro45, ppro45, pprof45), Messages and Archive Manager now
  hand their markup to the page's three reviewed policies (desktop/tt64.js, #1135) instead of plain strings: 1,048 places
  to convert, 928 left. Behaviour is unchanged on the three engines. Oracle's reader keeps one place (its frame's own
  document, built with its own nonce'd scripts) until a helper for it exists; `htmlsinks.py --tt` names it.
- The page: **Trusted Types, Settings, Task Manager and the shell** (1.6.4 Part 1, item 2): every Settings page, the
  Start menu, the notification centre, quick settings, Alt+Tab and the widgets, and Task Manager's tables and dialogs
  build their markup with the page's reviewed policies instead of plain strings (91 places). Process names, command
  lines and calendar/weather text stay data and are escaped.
- Accounts: **User Settings › Sign-in options › File key, "Make a new file key…"** (1.6.4 Part 8, item 2), on the page and in
  the native Settings: what it does and cannot do, the space it needs, your password (and a touch when your keys are required),
  then you are signed out and your files move under the new key at your next sign-in.
- Developers: **the full sweep** (1.6.4 Part 14, item 1): `.github/workflows/full-sweep.yml` runs every check workflow on a
  branch at main's head, on Saturdays and by hand, and writes one summary (passed; failed with its first failing step; still
  running) as the run's summary and an artifact; a beta is built only from a commit whose sweep is green. What it runs is read
  from each workflow (`iso/systools/fullsweep.py classify`): never the release workflow, and only workflows whose token can
  write nothing. Every three hours it also cancels queued runs of commits their branch has moved past. Every check can now be
  started by hand, every job has a time limit, and every workflow names its token's permissions.
- Added: **a new file key** (1.6.4 Part 8, items 1 and 2; rudolfd's and the page's half, Settings' row to follow): an account can
  replace the key its files are encrypted with, so a copy of the disk made from then on does not open with the old one. Its
  files, websites and fingerprints move under the new key at its next sign-in, before anything of it runs; a power cut at any
  step is finished or undone at the next sign-in, never mixed. The password's, the administrators' and the security keys'
  copies are made for the new key. It needs the password (and a security key when they are required) and as much free space
  as the files take. Restoring a backup never brings back an older file key: an account whose files are on the disk keeps the
  password and file key it has now, and the restore says so.
- Added: **SECURITY.md** (1.6.4 Part 14, item 3): how to report a security problem privately (GitHub's private vulnerability
  reporting), what is in scope, the rules for testing, and what a reporter can expect.
- Security: **rudolfd's confinement in log mode by default** (1.6.4 Part 11, items 1 and 2). The system service's
  per-request confinement (seccomp, Landlock, capabilities), built in 1.6.1 and off until now, starts in **log** mode: it
  refuses nothing, and writes down in System health (Security) and `confine.log` anything it would refuse when on, so a beta
  cycle finds every list that is too narrow before it is switched on. `rudolf.confine=off` at the start or
  `/persist/etc/rudolf-confine` still turn it off. Before this, the lists were made complete: every request the service has,
  down to its sub-requests (467), is checked against what each window's code asks for (`winapi.py --audit`), and every narrow
  request was run confined and unconfined with the same answers (`iso/qt/host/confine164_t.sh`); with it on, a refused program is
  named in System health again (its name was read after the confinement, which no longer lets it read other processes).
- Security: **Trusted Types, reported** (1.6.4 Part 1, item 1): the desktop page's third wall. The page makes its three policies
  first (`desktop/tt64.js`: `rudolf-doc`, only through the sanitizer; `rudolf-ui`, the page's own templates with every value
  escaped, `ttUi`; `rudolf-url`, only the page's own scripts and workers), and rudolfd sends Trusted Types as
  Content-Security-Policy-Report-Only beside the enforced policy: every place that still writes a plain string into the page's
  HTML is reported (each place once, never what was written) while the places are converted; enforcing it comes once none is
  left. The policy's own scripts and workers, the sanitizer's parse and the documents' boxes already go through it.
  `htmlsinks.py --tt` lists the places to convert. Also fixed: rudolfd counted Chromium's CSP reports twice and could mix the
  fields of a batch's reports.
- Security: **Ask again before system changes** (1.6.4 Part 12, step 1; rudolfd's, the page's and the native apps' half, Settings'
  switch to follow): installing, making a stick, keeping files, boot files, a factory reset, Secure Boot, the security keys, a new
  file key, package keys, Developer mode, the development link, beta versions, the update settings, rolling back, the boot menu
  and the desktop page from a file are done only when an administrator answered the prompt for that very request within the
  last 2 minutes, which the system service checks itself: a one-time permission it gives after the prompt, good for that request
  only (or the administrator's password the request carries, as many always have; the account's own password for its own keys).
  So a script that got into the desktop page can no longer do any of them with the page's token alone. The prompt always asks
  for the password, even right after another approval. On by default; turning it off needs the prompt too.
- Added: **"Connected, no internet"** (1.6.4 Part 16, items 2 and 3; on all three engines): when rudolfd's check finds this
  computer on a network that does not reach the internet, the network's taskbar icon gets an amber "!" over its bars and the
  tooltip "Connected to NAME, no internet"; the network pop-up says "Connected, no internet" with one plain line for the
  reason (a network not passing traffic, as a phone's hotspot without hotspot data; its name service not answering; no way
  out; nothing answering) and a **Check again** button beside Network Settings…; one notification when a network loses the
  internet or is joined without it (not again every 2 minutes; none while a network's sign-in window is open); the Weather
  widget and app say the reason in their line; and Settings › Network shows the same line at its top, with Check again.
  With the check off in Settings › Privacy nothing of it shows, as before.
- Added: **why there is no internet** (1.6.4 Part 16, item 1; rudolfd's half, the desktop's to follow): when a network
  gives this computer an address but nothing reaches the internet (a phone's hotspot whose plan has no hotspot data said
  "Connected" on the ThinkPad), rudolfd's network check now says why, from what its own request met: `refused` (the network
  answered "unreachable" at once), `nodns` (its name service gave no answer), `noroute` (an address, but no way out) or
  `timeout` (nothing answered in 8 s). Kept as `"why"` in net/portal's answer and net/status, said in the health log, and
  said to the desktop again when only the reason changes. Still the same one plain request by a child that is "nobody", to
  the same two addresses; off with Settings › Privacy's switch as before.
- Changed: **one title bar for every window, Rudolf's, with a ⋮ for apps that draw a bar of their own** (1.6.4 Part 10, items 2
  to 4; on all three engines). An app that draws its own bar (Discord, Steam, VS Code and other Electron and Chromium apps, GTK
  apps with a header bar, a Windows program drawing its own title bar) now always has Rudolf's title bar above it on the native
  desktop too, as on the Chromium and Lite desktops: until now Native showed such an app with its own bar alone. Its title bar
  has a ⋮ left of ─ □ ✕ with **Properties…** (the app's, as the Start menu shows them; the window's own for an app Rudolf OS
  did not install) and **Use the app's own bar**, off by default, kept for each account and app beside the account's
  settings, and used each time the app's window opens, after a restart too: off, the app's own bar is cut away under Rudolf's
  where Rudolf OS can do that without losing anything of it (the native desktop's list of such apps, none on it yet); every
  other app keeps its own bar, its buttons and menus being in it, and the switch says so. No choice hides Rudolf's title bar.
  Settings › Apps › Title bars lists each app's choice and can change or forget it. The window menu's "Title bar:" rows are now
  the ⋮'s.
- Developers: **Rudolf OS's own Wine, its first fix** (1.6.4 Part 9, item 1; the package itself follows): `iso/wine/patches/0001`
  makes Wine draw text upright in a font whose stored average character width is zero or negative (Starport GE's window
  titles were drawn mirror-image: its font stores -363), by measuring the average from the font's glyphs. Its test
  (`iso/wine/tests/negavg_t.sh`) makes a font of its own and checks the text both ways; `wine-patch-check.yml` applies the
  patches to Debian 13's Wine source, builds it, and runs the test and Wine's own font tests.
- Developers: **Rudolf's Wine is checked as it is installed** (1.6.4 Part 9, item 1, follow-up): `wine-patch-check.yml` had
  never got past its first test, because Wine run from Debian's build tree started no program in the check (every case ran out
  of time). It now tests Debian's own Wine first (before the twenty-minute build), then installs the packages it built over
  Debian's, makes sure win32u is the patched one, and tests again; `negavg_t.sh` and `fonttests.sh` say what Wine reported and
  what was still running when a step fails or runs out of time.
  It also waits for Wine's first set-up to finish (`wineserver -w` after `wineboot`) before running a program: Wine writes a
  new prefix's registry only when its server exits, and programs started earlier ran out of time.
- Developers: **Rudolf's Wine, built** (1.6.4 Part 9, item 2; in the Library, rudolfos-library #146): the Library's
  `wine-build.yml` builds Debian 13's own Wine with `iso/wine/patches/` for amd64 and i386, its version Debian's `+rudolf1`,
  installs it over Debian's Wine and checks it (patch 0001's test on amd64), and keeps the packages as the run's artifacts.
  Weekly it builds again when Debian's Wine or the patches changed. It publishes nothing: the package is item 3.
- Security: **full-disk encryption, step 2: the running system on an encrypted drive, and rudolfd's requests** (1.6.4 Part 4,
  items 1 to 4; still not offered on a page: the installer's page and Settings › Security › Encryption are Freebuff's, on these
  requests). On an encrypted install `/etc/rudolf/persist` is the mapping, so what finds the drive from it now takes
  `/etc/rudolf/persist-raw` (the partition under it) first: Replace the boot files and the start-up files' check
  (`bootfiles.sh`, `espcheck`), Remove Rudolf OS (`besiderm.sh`: that drive refused, and a partition held open as an
  encrypted one counted as in use, which a mount check alone did not see), rudolfd's firmware entry, `rudolf-update`'s "is
  this the computer's own drive" (which would otherwise have refused every update from the drive's own image), and Format's
  rule. Growing an encrypted drive is still refused unchanged (Part 5, item 1's encryption comes next). The requests
  (`rudolfd-fde.inc`; keys only in the body, handed to the one encryption helper on a pipe, wiped at once, in no argument,
  file or log): `install?…&encrypt=1` with the passphrase (an administrator's, as every install), `install/recovery-key` (the
  key the install made, kept in memory only until it has been typed back) and `install/recovery-test?disk=`,
  `crypt/status`, `crypt/test-recovery` (Check the recovery key), and `crypt/passphrase` (Change the passphrase, on the
  fresh-confirmation list). The drives helper's new `install-encrypt` hands the passphrase to `install.sh --encrypt` on
  standard input. ci_release.sh's rebuild key now also covers nine rudolfd `.inc` files it had missed. Tests: `fdereq164_t.sh`
  (17), `cryptwrite164_t.sh` (24: the kept recovery key shown, then removed once proved), `formathelper163_t.sh` 9b, and the
  QEMU writing-modes check made steady (its guest's memory, and cryptsetup's warnings on standard output no longer taken for
  a status: red on main since 2026-12-09).
- Security: **full-disk encryption, step 3: a real start on an encrypted drive, and the one extra prompt explained** (1.6.4
  Part 4, items 1 to 4). The restart through the firmware that puts an update's own start-up file in place cannot carry the
  drive's key across it, so that one restart asks for the passphrase again; it now says why ("asking again because the
  computer has just restarted through its firmware to put in an update's start-up file … once for that update"), from a mark
  it leaves on the drive's EFI system partition (not secret) and removes at the prompt. New check, *Encrypted install QEMU
  check* (`fde-qemu-check.yml`, `iso/qt/sb/fde164_q.py`): with Secure Boot on and this tree's kernel and start-up, Install
  here with encryption from a USB stick, then the drive alone: a wrong passphrase refused at the start-up's prompt, the right
  one opening it once, the system and the desktop up on the mapping, the recovery key taken by the running system; then an
  update's handover to the release's own kernel with no second prompt. `initcrypt164_t.sh` 13-16 (the mark and its line).
  **Found by its first run and fixed:** Install here with encryption stopped at "Not enough room for Rudolf OS" on any
  drive: BusyBox's `df` puts a file system with a long name (`/dev/mapper/rdnew-nvme0n1p3`, and the running system's
  `/dev/mapper/rudolfdata`) on a line of its own, so the free space read from its second line was empty. Every script that
  reads `df`'s numbers now asks for POSIX output (`df -Pk`): the install's copy, Replace the boot files, Make a USB stick,
  joining a download's parts, the games import and moving a folder into the encrypted one (`dfwrap164_t.sh`).
- Security: **full-disk encryption at install, step 1: the start-up's unlock and Install here's choice** (1.6.4 Part 4,
  items 1 to 4; off by default, and not yet offered on the installer's page: Settings and the installer's page come once the
  running system's step 2 is done). `install.sh --encrypt` (the passphrase on standard input) makes RUDOLFDATA a LUKS2
  volume through the one encryption helper (`drives-home crypt-make`; the system slots, the saved data and the logs are all
  inside it; the signed disc image in front of it and the EFI system partition stay as they are), fills it through the new
  `crypt-open-new`, and checks it where partition 3 is by its UUID. The recovery key goes to no output and no drive: only
  `/run/rudolf/install/recovery-key` (memory, root's), for the last page to show once and have typed back once
  (`crypt-test-recovery PART`). Install here's MBR has no partition GUID, so the helper knows its RUDOLFDATA by records of its
  own, as strict: the installer's `mbr:3:START:SIZE` (entry 3, type 0x83, where the table and the kernel both put it) and the
  running system's `luks:UUID` (that entry, holding the LUKS2 volume made at install); `crypt-open` never opens it. At the
  start, **`rudolf-unlock`** (iso/sys/rudolf-unlock.c, a static program in the initramfs: LUKS2 read by itself, Argon2id and
  PBKDF2, the anti-forensic merge, the digest checked, the volume mapped through dm-crypt with its key in the kernel's
  keyring, as cryptsetup maps it) asks on the console for the passphrase or the recovery key, as often as it takes; a wrong one
  opens and mounts nothing. Only the start drive's volume is asked about (Recovery mode from a stick asks for the computer's
  own). A kernel the start-up hands over to (an update's, Recovery mode's, the official recovery system's) gets the volume key
  in an extra initramfs of its own, checked against the volume's header before use, so it starts with no second prompt; no
  copy of the key is left when the system starts. Tests: `unlock164_t.sh` (9: every key derivation cryptsetup writes, the
  header's two copies, a keyslot it cannot read never taken for a wrong key, the key handed over), `initcrypt164_t.sh` (12:
  the start-up's own functions), `cryptwrite164_t.sh` (22, 6 new: Install here's MBR records), `unlock164_q.sh` (QEMU:
  install.sh --encrypt on a blank drive, the prompt typed into, the mapping as cryptsetup makes it, the handover).
- Security: **the one encryption helper's writing modes** (1.6.4 Part 5, item 4, step 2; for Part 4's encryption at install
  and Part 5's growing, nothing of it used yet). The drives helper's `drives-home` gains `crypt-make` (the installer: Rudolf
  OS's partition made a LUKS2 volume, a recovery key of 48 digits made here in its own keyslot, each tried once),
  `crypt-resize` (the volume made as large as its partition after a grow), `crypt-passphrase` (with the passphrase, or with the
  recovery key when it is forgotten; the recovery key is always kept) and `crypt-test-recovery`. Each acts on RUDOLFDATA alone,
  found by what it is: the drive's own GPT read (its checksums checked), the entry named RUDOLFDATA whose unique GUID is the
  one recorded at install, and the kernel's partition that entry; for the running system, the partition under /persist's
  LUKS2 mapping. Every key on standard input only, never in an argument, the environment or a log (strace in the tests).
- Changed: the Computer check's QEMU check drives the native Task Manager (1.6.3 Part 3) instead of the page's: Ctrl+Alt+Del, its
  Hardware tab and its Check this computer… (through the program's own state, `RUDOLF_TM_STATE`), and then the check's own window,
  which that button opens (`do-hwcheck`), for every case. No case, key or limit changed (`hwc-qemu-check.yml`). The check builds
  this tree's `rudolf-taskmgr` into its fix disk and puts it in place in the guest, so the program it drives is the one under test.

## 1.6.3 (2026-12-07, release 2026120709)

Summary: Native Settings' every page and the native Office apps' first windows, fingerprint readers that unlock the lock screen and answer administrator prompts, Oracle's own passwords and its tabs' memory given back, and each account's data kept to its own.
- Added: **the workspace preview and dragging into a workspace on the native desktop** (plan Part 29 step 1c: items 6 and 7 on
  Native, as Chromium mode has them). Hovering a workspace's button shows that workspace small above the taskbar (below, or beside
  it, by where the taskbar is), centred on the button, at the page's size, corners, shadow and delays: its windows as they are (a
  window on the screen from its own picture, any other its frame), "No windows", "Closed", and ⏸ over a suspended one, faded; inside
  it the tooltip says the memory its windows use ("Workspace 2 · 14.20 MB"; a suspended one's before and now). A click there shows
  the workspace on that taskbar's monitor, a right-click gives its button's menu; with several monitors each taskbar previews its
  own. A window dragged by its title bar, a minimised window's taskbar button or a desktop icon dragged over a workspace's button
  opens its preview; let go there and it moves into that workspace (a window centred at its normal size, a minimised one still
  minimised with its button last, an icon at the next free place among that workspace's icons, shown only there); the workspace
  shown stays, Esc cancels. The icons' workspaces are the account's, kept as the page keeps them (iso/qt/native/ws163_t.js).
- Fixed: **the right-click menu in Chromium mode opened only some of the time** (1.6.3 beta r2026120706). Taking the keyboard back from a website's tab (1.6.4 Part 25) asked Chromium's shell, on every menu, to blur and refocus the desktop's view, and that blur closed the menu just opened. The shell is now asked only when a website's tab had the keyboard, and the blur it makes no longer closes the menu. Native and Lite were never affected.
- Fixed: **with a real tab focused, Oracle's menu in Lite could not be closed or used from the keyboard** (2026-12-06, Part 25: a right-click on a link in a tab opened the menu, but Escape, the arrows and Enter went to the tab's own page, so only a click closed it, and a menu over the tab had the tab taken out of sight meanwhile). While one of the desktop's menus is open the desktop's page takes the keyboard, and the real tab that had it gets it back when the menu closes, as Chromium does (`desktop/tabs26.js`'s `rtKBTake`/`rtKBBack`, around `base_v24.html`'s `cmenu`); a pointer on the desktop itself forgets that tab, so a menu opened on the desktop never hands the keyboard to a tab the person has left. Nothing else about the menus changed. The Lite menu check drives it with a real arrow key, Escape and a key pressed afterwards (`iso/qt/webkit/ctx164_ci.py`, 23/23).
- Fixed: **native Settings' title-bar previews in Negative** drew the old Negative (the accent inverted) while the page draws the new one (the opposite hue made pale, or deep for a light accent): `settings_disp.c` now draws it as `accent56.js` does. The native desktop check's taskbar test expects the new Negative too.

- Fixed: **the Cellular check's restart no longer fails over a packet or two** (2026-12-06: its item 16 restarted the guest and demanded the month's data for the SIM be exactly the number read before the restart; the runner's own stack sends an ARP or IPv6 packet on the link in between -- 120 bytes in the sweep's run -- and that is counted as it should be, so the check ended 19/20 with the total right): it now asks that the count not drop and not grow by more than 4000 bytes, the same allowance `data60_t.sh` already uses on the same counters, so a lost or double-counted month still fails. Nothing in the counting changed.
- Fixed: **a newer run of a check ends the run it replaces instead of queueing behind it** (2026-12-06: after a few pushes the same check's older run was still going and the new one waited for a runner, so each workflow's backlog pushed every other check back by hours): every workflow that only checks now sets `concurrency` per workflow and ref with `cancel-in-progress: true`, so a push to a branch (or a pull request's own merge) stops the run it supersedes; the workflows that publish -- the release, the model, the Windows builds, the system extensions, the disc, the Secure Boot parts, a test kernel and the system reports' branch -- keep their own concurrency or none. The Emu check's job is now 10 minutes, from its last 20 green runs' longest (3.3 min), down from 15; the custom builds page's check 10 (2.0 min), and the kernel tuning's repro 20.
- Developers: `iso/systools/prqueue.py fix` no longer doubles a CHANGELOG entry, on a clean merge of main as much as on a conflict: of two entries under the version in progress whose opening bold title is the same (a bold word further into the sentence is not a title), the fuller stays and the shorter is dropped whole, its continuation lines with it -- a copy branch cannot reintroduce the doubled line (`iso/qt/host/prqueue_t.sh`, cases 6 and 7).
- Fixed: **a hung check can no longer hold a runner for six hours** (2026-12-06: Emu runs sat "in progress" for 4 to 8 hours, past GitHub's own 6-hour job cap, and stalled every other check): every job of every check workflow now has a `timeout-minutes` a little above its longest successful run (minutes of the same job's recent green runs), so a stuck step ends and frees the runner. The Emu check's own hang is fixed too: its "Open a file…" step ran `emuPickFile()`, which since File Explorer became the one file chooser (Part 22) returns a promise that settles only once the file is picked, and the test awaited that promise before opening the picker: it waited for a pick only its own next lines could make. The test now opens File Explorer's own chooser, goes to the account's Downloads in it, lists all files and double-clicks the file, as the Part 22 tests do; the Emu check passes again (iso/qt/shell2/emuopen61_t.js: 10/10 here), and the old .rfpick dialog is left to the one place it still is, the `<input type=file>` picker whose 512 MB limit the same test checks.
- Fixed: **the Lite engine's picture check failed on the runner over its text's pixels, not its layout** (the sweep's run of
  2026-12-06, 30/64: every Settings page 2-5 % of its pixels apart with its boxes in the same places, the desk icons 2.969 %
  -- their labels). Ubuntu's fontconfig asks for subpixel (RGB) antialiasing: Chromium drew both pages' text with coloured
  fringes, WebKitGTK drew it grayscale, so every glyph differed where nothing had moved (a Debian desktop with the same
  fonts draws grayscale and passes). The check now asks fontconfig for grayscale text, with the hinting both engines already
  used, so the same text is the same pixels; the 2 % limit and Chromium's side are untouched.
- Fixed: **a Settings page that fills itself in after it opens could be scrolled to its end before its content arrived**
  (the sweep's set-vol-end, 10 %: Lite still showed the page's top). Volume's sound card, microphones and apps arrive a
  moment after the page opens; the check scrolled once, against a page shorter than its window, and lost it. It now scrolls
  again once the page has settled, until the scroll stops moving.
- Fixed: **Oracle's window on the native desktop was 8 px smaller than Standard's inside a frame of the same size**
  (the sweep's "Oracle on Native and Standard" run of 2026-12-06, after the crop was removed: Standard's page 896x469, Native's
  888x461, every other part's height equal). Chromium's window keeps 4 px of its own edge around the shell on every side, and
  Part 31's fix stopped cutting them along with the 28 px strip that hid Oracle's tabs. The edges are cut again and the strip is
  still not, so Oracle's page is the frame's client as on Standard. The check's 2 % limit and its Chromium side are unchanged.
- Changed: **Negative is now clearly different from Complementary** (the owner, 2026-12-06), wherever the accent colour has
  Normal, Negative and Complementary (the taskbar and its buttons, title bars, the window tint, icons, the Aurora, the statue,
  the lanterns, the transitions). Negative was each of red, green and blue turned over, which for most accents is almost exactly
  the opposite colour Complementary already gives (blue: #da9c14 and #ebad25). Negative is now that opposite colour made pale,
  or deep for a light accent (blue: #f7dfab).
- New: **Lock in the power menu** (the owner, 2026-12-06): Power's choices now have 🔒 Lock after Sleep when someone is
  signed in. The native desktop's power menu also gets Sign out, which only the other engines had.
- New: **each notification shows the icon of the app that sent it** (the owner, 2026-12-06: "the notifications do not show
  which application is sending them"): the centre and every pop-up draw the sending app's 20 px icon left of the title and
  text, 8 px from it -- a Rudolf app's own icon as on the taskbar (emoji or the SVG set, tinted), a Linux or Flatpak app's
  through the desktop's own icon request, a website's in Oracle, the deer for the system's news, and a bell for one saved
  before this version. Native draws the same pictures in its centre and pop-ups.
- Fixed: **the notifications' heading overlapped** (the owner, 2026-12-06): Mute's box was drawn over "Notifications" on the
  native desktop, and "Do not disturb" was squeezed on the others. The centre is 340 px or, when its heading needs more (a
  wider font), just as wide as the heading, on every engine.
- New: **the open pull requests in one merge order, and up to date with `main`**: `iso/systools/prqueue.py plan`
  lists every open PR with its state and prints the merge order (PRs that touch no shared file first, a dependency before
  what depends on it, a fix for a failing check before plans and docs), and `fix` merges `main` in, resolving only the
  conflicts that have an answer: CHANGELOG keeps both sides (under the version in progress), the page and the generated
  lists are rebuilt, and a code conflict stops that PR instead of being guessed. Anyone else's PR gets a copy branch and
  a replacement PR, never a push to its own branch. Its test is iso/qt/host/prqueue_t.sh.
- Fixed: **Standard's Chromium is given the screen's size after the desktop starts again, not the watchdog's clock** (the
  Native areas check's empty Standard frames): the session keeps its clock in `W`, and a browser started a second time (the move
  into the shell, a crashed page) was launched with `--window-size=1796560850,800` — the time as its width. Chromium clamps that
  to 22,528 px wide, so the desktop's centred furniture lay outside the 1280 px screen and the screen held one colour while the
  page still answered; Native and Lite already took their size from `/run/rudolf/screen`.
- Fixed: **Oracle's tabs cut off on the native desktop** (1.6.3 Part 31): since Oracle's own Chromium draws no strip of its own
  (its window unframed), the native desktop still cut 28 px from the top and 4 px from the sides of its window, as it did to hide
  Chromium's strip and edges, and so hid Oracle's own tab row. Nothing is cut now (Oracle's Tor windows too).
- Fixed: **the Lite engine's picture check compared fonts, not the desktop** (the sweep's run of 2026-12-06: 39 of its 64
  parts red, every text a few pixels narrower in Lite). The release ships DejaVu Sans and Liberation Sans and sets
  `gtk-font-name=DejaVu Sans 10` (`iso/mkrootfs.sh`), but the check's runner installed only `fonts-dejavu-core`: with neither
  Tahoma nor Arial there, Chromium drew the bar's 12 px bold text from DejaVu Sans Bold (105 px wide) and Lite from DejaVu Sans
  Regular (93 px), and each Settings page and table inherited the difference. The check now installs the release's fonts and its
  GTK font; with them it passes 32/32 here, light.
- Fixed: **the Lite picture check's Save dialog was the one Part 22 replaced** (`litesame163_drv.js` still looked for
  `.rmodal .rmbox`, but Notepad's Save is File Explorer's own picker now): its part was never found on Chromium's side, so the
  case failed without comparing anything. It now names the picker's window and compares it (0.5 % apart here). And a window a
  loaded runner is still painting is waited for (two shots 400 ms apart agree), not photographed: the sweep's Volume part was
  the desktop, the window not yet drawn.
- Fixed: **the Bring your files check could not read why a request was refused** (QEMU, `bring62_q.py` test 13): the check
  asks rudolfd for another account's files and requires its 403, its reason ("another account's files are not yours to bring
  in") and that no job started. rudolfd answered all three; the reason never reached the check: the helper that makes the
  request preferred `curl` and fell back to BusyBox's `wget`, which on an error prints "server returned error: HTTP/1.1 403
  Forbidden" and throws the body away, and the release's image has no `curl`. The helper is now a script in the guest: `curl`
  where the image has it, otherwise a raw HTTP/1.0 request through BusyBox's `nc` (`CONFIG_NC=y`), whose reply comes whole --
  status line, headers and body -- and ends when rudolfd closes the connection. The check itself is unchanged: the 403, the
  words "not yours" and the job's untouched name, status and log are all still required.
- Fixed: **the desktop's one-time move into the shell could be missed on a start** (the App links check, QEMU: the desktop came
  up without its shell, `shell:false`, while Chromium logged `kErrorAppNotInAllowlist`): `shell26.js` looked once, about 6 s
  after the page loaded, for rudolfd's handover of the page's data (`ready`) and Chromium's install of the shell from its file;
  on a start where either was still finishing it returned for good, so the shell waited for the next start. It now asks again,
  a few seconds apart and for a bounded time, and still never before Rudolf OS is set up (Part 8, item 12). The policy's
  allowlist refusal is unchanged and expected: newer Chromium force-installs an Isolated Web App by policy only when Google
  lists it, so the shell is installed from its own file in developer mode, as the session already does.
- Fixed: **Oracle's find check could press Escape before the find box had the keyboard on Native** (QEMU,
  `orafind61_t.sh`): the check clicked the box and sent Escape at once, and on a loaded runner Native's window took the click a
  moment afterwards, so the key went to the page and the bar stayed open ("shown 2 of 17"; the same test passed 16/16 on main's
  next run, and neither the bar nor Native's focus had changed). It now clicks until the caret is in the box and only then sends
  Escape; the check itself -- Escape closes the bar -- is unchanged.
- Fixed: **the VPN check's page job drove a file picker the desktop no longer has** (Part 22, items 1-2: File Explorer is the one
  file chooser): `vpn62_t.js` clicked "Choose a file…" and then waited 30 s for the old `<input type=file class=vpnf>`, so the job
  failed at its second case on every run ("waiting for locator('.vpnf') to be visible"). It now writes the VPN's file into the
  account's Documents and chooses it in File Explorer's own window (`.xpk`, as the Part 22 checks do); 24/24 here, with the same
  checks of the file's name, its key never in the page and the administrator's password.
- Fixed: **the VPN check's capture outside the tunnel was stopped inside tcpdump's read timeout** (case 13, `vpn162_t.sh`, and
  `vpnovpn162_t.sh`'s O9): the kernel had seen the packets ("59 packets received by filter") but tcpdump had not yet been given
  them when it was killed, so it wrote none ("0 packets captured") and the case failed on a capture that proved nothing, on every
  run since 2026-11-23. The test now waits for the savefile to hold more than its header (up to six seconds) before stopping
  tcpdump; the packets it reads, the "only the tunnel's packets" comparison and its limits are unchanged.
- Fixed: **the network pop-up's picture comparison was the last one that did not pass `pxdiff.py`'s anti-aliasing rule** (Part 33,
  `same_t.js`, the `fly` parts): every other Native and Lite picture check passes `PXDIFF_AA` (`ui_t.js`, `taskmgr_t.js`,
  `settings_t.js`, `ws163_t.js`, `litesame163_t.sh`), which does not count a differing pixel that is an anti-aliased edge in either
  picture; without it Chromium's and Pango's text rasterisers counted as faults -- 4.613 %, 4.753 % and 3.348 % of the pop-up's
  pictures on GitHub's runner; with it, 1.699 % and 1.508 % of those same pictures (0.45 % and 0.79 % here), at the same 2 % limit,
  the same 32-per-colour tolerance and the same one-pixel shift.
- Fixed: **the native Task Manager's pictures could be taken while its page was being built again** (Part 39's comparison with the
  web one): the tab is rebuilt as each sample arrives, every second, so an X screenshot can fall between the old widgets' destruction
  and the repaint -- light's Performance picture showed half-built widgets, an old heading left behind and a two-line card measured
  as three, 41.761 % of the window's pixels differing, while dark's, a second later, differed by 1.046 %. The comparison now takes
  two shots a moment apart and only compares a frame the window showed whole (the graphs move a few pixels a second, a rebuild by
  tens of per cent); the 2 % limit and `pxdiff.py`'s rules are unchanged.
- Fixed: **the native workspace buttons' picture comparison held Native to a rule no other engine comparison uses** (Part 29:
  `ws163_t.js`, "the buttons drawn as on Chromium"): it was the one comparison against Chromium that did not pass `pxdiff.py`'s
  anti-aliasing rule (`PXDIFF_AA`: a differing pixel that is an anti-aliased edge in either picture does not count), which every
  Native and Lite picture check in the repository does -- `ui_t.js`, `taskmgr_t.js`, `settings_t.js`, `litesame163_t.sh`. Without it
  the 1 px edges of the digits and of the buttons' rounded corners counted as faults: 2.576 %, 2.788 % and 2.397 % of the
  buttons' pictures on GitHub's runner; with it, 1.152 %, 1.364 % and 1.116 %, at the same 2 % limit, the same one-pixel shift
  and the same 32-per-colour tolerance.
- Fixed: **the native Settings grew 8 KB past its 1 MB budget** (1,031 KB stripped on GitHub's runner, over the release's 1 MB per
  native app; ci_release.sh step 12 would have stopped there and made no beta): Display Properties' preview of the transitions
  (Part 18, item 3) draws the page's Litepoint scenes in C, 16 KB of the page's code brought into the app. The preview is kept --
  this desktop draws the suites, so Settings must show them -- and the bytes are given back by the build: Settings is linked with
  LTO (the whole program seen at once, so -Os inlines less and drops what nothing calls) and without the padding that puts code's
  and data's pages apart (-z noseparate-code). The same tree, hardened and stripped: 1,043,792 bytes before, 1,027,440 after
  (text 562,312 -> 552,381); the hardening flags are untouched and hardcheck.py checks every build of it.
- Fixed: **a stick just formatted as exFAT came back read-only, or not at all** (Format, plan Part 16): the device manager's
  own event for the new file system and Format's mount ran at the same moment, each trying every kind of file system in turn,
  so one found the stick held ("Can't open blockdev"). Format now waits for those events while the stick is still marked busy,
  devplug mounts one partition at a time and as the kind it read, and the stick is mounted once, writable
  (formatusb163_t.py 11/11 in QEMU, with this tree's Format and devplug laid over the release's).
- Fixed: **Display Properties' rows shifted a column after "Colour the windows with the accent colour"** (Chromium mode and
  Lite): the row was one cell in the panel's label/control grid, so every label after it sat where the controls go. It is now a
  label and a control, as on the native desktop, whose Display pictures match again (19 of 19 under 2 %).
- Added: **Suspend workspace and Restore workspace** (Chromium mode and Lite; the owner, 2026-12-05; plan Part 29, item 5). A workspace's
  menu suspends it: its windows stay where they are (places, sizes, minimised and maximised), its button is faded and its preview shows
  ⏸, and its memory is given back: Oracle's tabs there sleep (the one shown too; one playing sound or holding typed text stays awake),
  and its Linux apps and Windows and Debian programs are held by rudolfd's new apps/hold: frozen by the kernel's freezer and their
  memory pushed out to the compressed swap (measured in QEMU on the beta with 3 GB: two programs of 551 MB went to 1 MB, the System
  monitor's used fell by 307 MB, the compressed swap took 191 MB to hold them). An app with a window in another workspace runs on and
  is named. Only the signed-in account's own Linux user's processes are ever held, never another account's or the system's. What keeps
  running (sound, the microphone, a game full screen, a download) is named first. Suspending takes its priority away and each monitor
  that showed it goes back to the one before; the last workspace in use, a closed one or one while a question is open cannot be
  suspended, and the menu says why. Restore (its menu, its button, priority set, a window there brought forward) lets its programs go,
  wakes each window's shown tab and shows it. The preview's tooltip says what it used before and uses now.
- Added: **Suspend and Restore on the native desktop too** (plan Part 29, item 5 on Native): the same menu rows, reasons and question,
  the faded button (its picture as Chromium's), the monitors' view and priority as on Chromium mode; its Linux windows held through
  rudolfd's apps/hold and let go on Restore; its Oracle windows' tabs asleep (rudolf-launch's new "hold" and "wake", found by the
  window's place as its ✕ is); and its Notepad and File Explorer windows rest at once (1.6.1's idle windows' rest, their own checks),
  waking when the workspace is shown again.
- Added: **the taskbar's workspace buttons, a menu, more workspaces, priority and previews** (Chromium mode and Lite; the owner,
  2026-12-05; plan Part 29, items 1, 3, 6, 4 and 7). A right-click on a workspace's button (or Shift+F10, the menu key) gives Set
  workspace priority…, Set workspace to… (the monitors), Suspend workspace (item 5, above) and Open/Close
  workspace. A small + after the last button opens a fourth, fifth and sixth workspace; with four or more a small − comes first: a
  click closes the highest-numbered one, a right-click chooses which. Closing a workspace closes its windows as their ✕ does (one
  with unsaved work asks, and the workspace stays open), and each monitor that showed it goes back to the one it showed before.
  Hovering a button shows the workspace small, its windows as they are, beside the taskbar on whichever side it is, with the memory
  its windows use in the tooltip; a click there shows it, a right-click gives the menu. Up to three workspaces have priority: their
  buttons are bright red, or the colour chosen in Display Properties › Taskbar › Priority workspaces. A window (by its title bar), a
  minimised window's taskbar button or a desktop icon dragged over a workspace button and let go in its preview moves there; Esc
  cancels. Kept per account. The native desktop's own taskbar follows in its own step (ws163_t.js).
- Added: **the native desktop's workspace buttons do the same** (Part 29, items 1, 3 and 4 on Native): the + and −, three to six
  buttons, a closed workspace faded with a dashed edge, the menu (priority, Set workspace to… the monitors, Suspend greyed, Open and
  Close), closing a workspace's windows as their ✕ does and each monitor back to the workspace it showed before, priority in the
  same colour; the account's choice is the page's (rudolfd's desktop settings give it, the shell's changes are kept through its
  hidden page), so both engines show the same buttons (iso/qt/native/ws163_t.js). The preview and dragging follow on Native.
- Debian's setup installs starting tools (Part 33, the request and rudolf-debian): one fixed list in Rudolf OS (rudolf-debian's
  TOOLS: Debian's own sudo, curl and ca-certificates, nano and less ticked; git, wget, openssh-client, python3 and pip,
  build-essential, htop and man-db), given to the page by `debian/tools`; `debian/setup?tools=ID,...` hands setup the ids, and
  anything not on the list is refused before setup starts, so apt is only ever given the list's own package names. After
  "Setting up your account", "Installing your starting tools" (apt-get update, then install --no-install-recommends of what
  Debian does not have yet; nothing, and no network, when all is there); Debian is ready whatever happens, and what could not
  be installed is said with the `sudo apt install ...` line that adds it later. The page is next (Freebuff). Test:
  `iso/qt/host/debtools163_t.sh` (real Debian 13, a stand-in APT repository).
- Device firmware, seen and not touched (Part 32, rudolfd's side): `GET fw/list` gives each device fwupd knows (name, vendor,
  firmware version, whether it can be updated) and the update fwupd knows of (version, vendor, its notes' first lines as plain
  text). Read-only all the way down: a new root helper, `fwupd` (rudolf-fwupd.c), runs fwupdtool with two fixed verbs
  (get-devices, get-updates) and nothing from the request, with no capability, no environment but its own folder in PERSIST,
  and Landlock (its own folder written, no network) with the confinement switch on; fwupdtool runs only when asked, one run at
  a time, its answer kept 10 minutes. confinepure/winapi lists updated. Settings' page is next (Freebuff), and fwupd itself
  goes into the base layer with mkfwupd.sh. Test: `iso/qt/host/fwupd163_t.sh`.
- Oracle's own Chromium (encrypted pages on, Tor windows, Native's Oracle) shows one bar, Rudolf's (Part 31): the shell asks for
  an unframed window (its manifest's display_override, "unframed" by Chromium 158's name) and rudolf-launch grants the shell's
  origin "window-management", which Chromium needs before it drops its own strip (with its ⋮ and "Uninstall Rudolf OS…"), as it
  grants pointer-lock; nothing else of the shell's permissions widens, and Chromium mode's desktop is unchanged. The release's
  shell fingerprint now counts the manifest (all but its version), so a change to it alone reaches the computers as a new shell.
  Test: `iso/qt/native/onebar163_t.js`.
- Changed: an extraction says what it changed (1.6.3 Part 26, item 2). Archive Manager's window and its notification end with
  "3 names were changed: readme.txt → readme (2).txt, …", and with how many names (no free name, a new line or a tab in them)
  and links were left out (rudolfd's `dl/unzipped` now answers `skipped` and `links`). On the disk a name is kept as it is
  however long: it was cut to "file.ext" past 200 letters, and now only a free name that would pass the file system's 255 bytes
  is cut. File Explorer's own Extract here for a small ZIP says the same, and a second file whose name differs from another
  only in case gets a free name ("A - COPY.TXT") instead of overwriting the first. C:'s capitals stay its own rule, not counted
  as a change. (dlzip161_t.sh, dlzip161api_t.sh 55, 56, dlzip61_t.js 39, 40, zipnames163_t.js.)
- Fixed: a damaged ZIP kept on the disk is named as damaged, and nothing of it is extracted (1.6.3 Part 26, item 6). Rudolf
  OS's unzip (BusyBox's) ends with 1 at a file that fails its checksum, which was taken for a warning: the files before it were
  kept and the rest silently missing. Now every checksum failure is noted as it unpacks, and the extraction stops with "This ZIP
  is damaged: 1 file(s) in it fail their checksum (first.txt). Nothing was extracted." Its hidden folder goes, and no file of it
  is moved into place. Archive Manager also tests an archive up to 128 MB as it lists it (`unzip -t`; rudolfd's `dl/zip`
  answers `damaged` and `damagedNames`), says so in its window and keeps Extract off. (BusyBox's unzip checks compressed
  files only; a stored file's checksum is checked where Info-ZIP's unzip is used.) (dlzip161_t.sh, dlzip161api_t.sh 57, 58,
  dlzip61_t.js 41.)
- Security: an account's folder on the disk answers only the account signed in (1.6.3 Part 25). rudolfd's `home/*` requests
  compared `acct=` with nothing, so once a folder was open any page of the desktop could read or change it by naming it; now
  every request that names a folder is refused (403) unless it is the signed-in account's own (the very same id: ids that differ
  only in case are two accounts), or nobody is signed in (the sign-in screen's moment, as `dl/*` has it). An administrator still
  sees the other accounts' folders in C:\USERS: at the administrator's sign-in the page asks rudolfd for a permission for each
  (`home/admit`: the administrator's own password, checked by rudolfd, only for the administrator who is signed in) and gets a
  one-time answer, used once; it lasts until that folder is locked or the session ends, never opens a locked folder, and is
  said in the security log. Guest is never let into an account's folder. The downloads store, which names its folders by the id
  in lower case, now asks the account list first and gives no folder to two accounts whose ids differ only in case (said in
  the security log). (homesess163_t.sh 44, home56r_t.js 8b, 8c; homeapi_t.sh, home56*_t.js, dlzip161*_t.sh unchanged.)
- Security: the development link never sends a session's keys (Part 30). `get` of the files that hold them (the native
  session, the screen lock, FIDO and re-key records, the developer's tokens, keyrings, private keys' files, a process's
  environment) is refused, and every exact copy of the session's password key and file key (hex and base64), rudolfd's
  token and the link's own token is replaced with "(a secret, removed)" in stdout, stderr and sent files before a result
  is written; the result says that it was done, never where. Test: `iso/qt/host/devlink163_t.py`.
- New: windows can be coloured by the theme (the owner, 2026-12-03): Display Properties gets "Colour the windows with the accent colour" under Accent colour, off by default, previewed as the other display settings are. One colour function works the colours out from the accent in OKLCH: a pastel in the light theme (lightness 0.97, the accent's hue, low chroma) and a deep colour about today's navy in the dark one (0.208), with a window's body, its panels, its borders and the other windows' title bars a step from it; every colour is checked against the writing on it (7:1 for a window and its body, 4.5:1 for a panel, a border and the other bars) and moved until it passes. A grey accent gives a neutral tint; with the default blue in the dark theme it looks about as it does today. Only windows are tinted: a document's page, a spreadsheet's cells, Notepad's text, a picture and a website keep their own paper, as do the Start menu, the taskbar and the flyouts, and high contrast turns the tint off. Native draws the same (its window frames and dialogs, and the native apps' windows through librudolf-ui), from the same numbers in C (the page's and C's colours are compared check by check; wtint163_t.js 22 checks, wtint163_t.sh 11).
- Fixed: Oracle without its real tabs ("github.com opened in a browser window": sign-ins sent to a separate window) on a
  computer whose browser profile had lost its copy of the shell (the owner's ThinkPad: Default/iwa empty while Chromium still
  had the shell installed, so "Failed to parse integrity block" at every start, and Chromium started with the shell's file does
  not put it back). The session now puts it back with rudolf-shellfix, once per shell bundle, and forgets the remembered failure
  when that works: Native's Oracle has its real tabs at once, Chromium mode's desktop at the next start (shellfix58_t.sh 6, 7).
- Changed: WendigOS (the gaming and mobile edition: the newest kernel and Wayland) is now designated **3.0**, not 2.0 (the owner,
  2026-12-05), since Rudolf OS goes on past 1.x on its own numbers: its plan is `docs/plan-3.0.md` (was `plan-2.0.md`), and the
  living plans, AGENTS.md and the code's comments say 3.0. Released history and the owner's quoted words are kept as written.
- Changed: when rudolfd refuses a program that is not the desktop, the health log now names it: its program name, process and
  memory group, beside its Linux user (the owner's ThinkPad logged "a program that is not the desktop (Linux user 1000) asked for
  the system API: refused" every ~90 s from 2026-12-03 on, and nothing said which program). The name keeps only letters, digits
  and `._-+/:`, so a program cannot shape the line with the name it gives itself; nothing about the refusal changes (peer59_t.sh 9a).
- Fixed: a Windows program whose launcher names a folder that is not there (its `Path=`) is started in the account's home, as one
  with no folder named, instead of Debian's root: there it cannot find its files, and it ends at once with nothing useful said.
  A launcher whose folder is there is started in it, as before -- Starport GE's own names the account's Wine prefix, which Debian
  has at `/home/rudolf/.wine` and the host does not have at all, so it is entered inside Debian, never checked from outside.
- Fixed: **"Wine Windows Program Loader" from the Start menu opened with no file** (the owner's ThinkPad, 2026-12-05: Wine's own
  `start: /unix option with arg missing argument for L"/unix"` (exit 1), and closing that left a blank white window). Debian's
  `wine.desktop` is a launcher kept out of the menus (`NoDisplay=true`, `Exec=wine start /unix %f`), listed for the file types it
  opens and not in the Start menu's list; the Start menu's search still found it on Chromium and Lite, and the native desktop's own
  search found it too (the page's search, and the catalogue of apps it searches from until that page is ready). A launcher marked
  `"menu":false` is now left out of the Start menu's search, the App Store's Built-in apps, Help's app list, the desktop icons' list
  and the screen reader's "open …", on all three engines, and stays in Open with for .exe, .msi and .bat files. Started with a file
  it runs as before; started with none, it is refused and the desktop says **Choose a Windows program (.exe, .msi) to open with the
  Wine Program Loader** instead of starting Wine on nothing (wineloader163_t.sh, winemenu163_t.js, native59_t.sh).
- Fixed: **on the native desktop, a Wine message box over a full-screen game showed its title bar and a blank inside** (the owner's
  ThinkPad, 2026-12-05: Starport GE's "bitmap load fail" box over the game, full screen; Chromium mode drew the same kind of box's
  text and OK, and Notepad draws fully). A window's opening transition shapes its frame while it appears, and the X server tells a
  window's children nothing when a parent is shaped: the box's own drawing, asked for once over DirectDraw's exclusive full screen,
  was never seen again once the frame was whole. The client is now asked to draw itself when the frame stops being shaped; a box
  over the same full-screen window without DirectDraw, and over an ordinary window, drew before and after (winebox163_t.sh: the
  box's own face and text, none on main and 5,809 pixels on the branch).
- Fixed: a Windows game whose launcher hands it to Wine and ends with an error code (Starport GE) no longer brings up "did not
  start" while the game itself is starting: what the launch started is followed, and the message comes only when nothing of it
  runs on.
- Fixed: Desktop icons… › Restore the standard icons also took the apps you had put on the desktop away (installed apps such as
  Steam, Discord, Claude): it now only brings back the standard icons you had hidden.
- Fixed: **Wine's shortcuts on the desktop showed as documents, and did not start anything** (the owner's ThinkPad: Starport GE's
  installer puts "Starport GE.desktop" and "Starport GE.lnk" into the account's Desktop folder, and both were plain file icons).
  A Linux launcher now shows as its program — its own name and icon, and opening it starts it the way the Start menu does —,
  and a Windows shortcut beside a launcher of the same name is not shown; a shortcut on its own shows with its program's name
  and opens with Wine. They stay files: Rename, Delete, Copy and Move act on the file, and File Explorer lists them as they are.
  A .desktop that is not a program stays a plain file. The same on the native desktop.
- Fixed: **on the native desktop, the saved settings could not be read at all** (since 1.6.0): rudolfd answered every read of the
  storage copy by the native programs with "use POST". So the native Settings showed defaults (the time zone as UTC) and, before
  the last fix, saved over everything; the native quick settings and title-bar colours were never read back. They are read now; the
  accounts' record (password hashes) and the password vault are still never given out that way.
- Fixed: **the native Settings could put the whole desktop back to its defaults.** When it could not read the account's saved
  settings, it took them as empty, and Apply then saved only its own change over all of them (on the owner's ThinkPad: the
  background, the picture and the time zone gone). It now saves nothing while they cannot be read, says so in its footer, and
  says why in the desktop's log.
- Fixed: on Native, the Linux apps' requests (a file to choose, a link to open) that waited more than 5 minutes for the desktop are
  answered as cancelled instead of all opening at once later (the owner's ThinkPad: fifteen Oracle windows); the desktop's hidden
  page that did not start in 90 s is given longer each time (up to 10 minutes) instead of being closed every 90 s.
- Changed: the time zone list offers Chicago (instead of Mexico City) for GMT-6 in winter.
- New: **networks that ask you to sign in first now get you signed in.** When the network needs it, its taskbar icon gets a blue
  arrow mark, one notification says so, and the network pop-up has **Sign in…**. That opens the network's sign-in page in a
  window of its own (marked 🔑 Network sign-in, kept in memory, given nothing of this computer), which closes by itself once the
  network lets you through ("You are online"). The same on the native desktop. Settings › Privacy can turn the check off
  (administrators; in the native Settings too), and the Help's privacy statement says what is asked.
- New (second part): the window in which a network's sign-in page will open has its own cookies and storage, in memory only,
  and gives the page nothing of this computer: no downloads, no camera, microphone or location, no full screen, no saved
  passwords (and on Lite no file). Its button and notification come next.
- Changed: Oracle's Chromium no longer asks Google whether a network wants you to sign in (its "Connect to network" page, whose
  Connect could not open anything in Oracle): Rudolf OS's own check does that now. Measured first: from a Tor window, Chromium's
  check had gone through Tor, never straight from this computer.
- New (first part): **networks that ask you to sign in first** (hotels, schools, libraries, cafés, guest networks; the owner,
  2026-12-04, prioritized after Oracle showed Chromium's "Connect to network" with nowhere to go): Rudolf OS now notices them.
  When a network is joined, and every 5 minutes while a sign-in is waiting, one plain request is made to Firefox's check
  (Ubuntu's when Firefox's gives no answer), with no cookies or identifiers, from a process that is not root; the state
  (online, sign-in needed with the page the network sent it to, or no internet) is in the network's status and told to the
  desktop at once. It can be turned off (the switch in Settings › Privacy comes with the taskbar's mark and the sign-in window,
  next).
- Fixed (release): the release stopped after making the Linux terminal's new Debian image (its clean-up's unmount, already done,
  failed and ended the script), so the 2026-12-04 beta was not built.
- Fixed: closing a Linux Terminal tab or window ends what it was running, including programs that detach themselves (a tmux or
  screen server, setsid, nohup, sudo): Debian's `hollywood` kept starting programs that failed at once, dozens a minute, after its
  window had closed (the owner, 2026-12-03). The same when the shell exits, and when a Terminal's window goes without closing its
  tab (after ten minutes with nothing asking for it). Another tab's programs and the Linux apps are not touched.
- New: **Fade, the transitions' second suite** (docs/plan-1.6.3.md Part 18, step 2): Settings › Display Properties › Colours and
  theme now has **Window transitions** and **Menu transitions**, each LitePoint or Fade, kept with the account. Fade opens a
  window by fading it in and growing it from 96 %, closes it fading out where it stands, shrinks it into its taskbar button when
  minimized (and plays that backward from the button), cross-fades the old and new box when maximizing and restoring, and fades
  the start menu, the taskbar's pop-ups and right-click menus in place; closing them fades too, the menu staying on screen until
  the fade has run instead of being hidden first; LitePoint's own colour and light rows go while Fade is chosen for windows. The native desktop lists both choices but draws LitePoint alone: Fade is named "not on the native desktop
  yet" there, and an account that chose Fade elsewhere gets LitePoint until Native's Fade is built and measured (item 5).
- New: **Zoom, the transitions' third suite** (docs/plan-1.6.3.md Part 18, step 2): Settings › Display Properties › Colours and
  theme offers **Zoom** for windows and for menus beside LitePoint and Fade. A window grows out of the middle of whatever opened
  it -- the start menu's item, the pin, the file, the parent window's button -- and closes into itself; minimizing shrinks it into
  its taskbar button and restoring grows it back out of it; maximizing and restoring pull it in and grow the other size out of it.
  The start menu and the taskbar's pop-ups grow out of their button and a right-click menu out of its corner, and closing them
  shrinks them back into it, the menu staying on screen until that has run. Nothing fades, and LitePoint's colour and light rows
  go while Zoom is chosen for windows. The native desktop lists Zoom as it lists Fade, "not on the native desktop yet", and still
  draws LitePoint until Zoom's picture-held drawing is built and measured (item 5).
- New: **Reveal, a transitions suite** (docs/plan-1.6.3.md Part 18, step 2): Settings › Display Properties › Colours and theme
  offers **Reveal** beside LitePoint and Fade, for windows and for menus. A window is uncovered from its own middle outward by a
  widening clip and covered back into it; minimizing covers it into its taskbar button (restoring uncovers it from there), and
  maximizing and restoring cover the old box in, change its size once, then uncover the new one from its middle. The start menu,
  the taskbar's pop-ups and right-click menus are uncovered from their middle too, and closing them covers them back inward, kept
  on screen until that has run. Nothing is faded, scaled or drawn, so the native desktop draws it too: its windows and menus are
  uncovered and covered by the same clip as the page's, at the same moment (Fade and Zoom still wait there for their
  pictures).
- New: **None, the transitions' fourth choice** (docs/plan-1.6.3.md Part 18): Window transitions and Menu transitions in
  Display Properties › Colours and theme also offer **None**: a window opens, closes, minimizes, maximizes and restores at
  once, and the start menu, the taskbar's pop-ups and right-click menus appear and go at once, with no frame, fade, zoom or
  clip drawn. It is a choice of its own, apart from Reduce motion, which still turns every suite off wherever it is chosen.
  The native desktop draws it too (docs/plan-1.6.3.md Part 34): with None chosen there, a window opens, closes, minimizes,
  maximizes and restores at once and its start menu, pop-ups and right-click menus appear and go at once, so the choice means
  the same on all three engines; Fade is still named "not on the native desktop yet" there.
- New: **a short preview of the transitions in Display Properties** (docs/plan-1.6.3.md Part 18, item 3): Colours and theme's
  two choices now have a **Preview** row with a Play button. Pressing it opens a small window in the panel, minimizes it into
  a small taskbar button, brings it back and closes it, then opens and closes a small start menu beside it -- the window in the
  suite chosen for windows, the menu in the suite chosen for menus. The page draws it in a 160 x 64 stage; the native Settings
  draws the same (LitePoint where that is the suite chosen, and Reveal and None where the native desktop draws them), and the
  stage is empty at rest, so its pictures of the
  page still match.
- New: **Rudolf OS's own emoji font, Twemoji Mozilla, so Chromium, Lite and Native draw every emoji the same** (the VPN check's
  two network pop-up pictures, 2.86 % and 2.46 % against its 2 % limit): the image, every update and the check's own runners carry
  it, and it is in the repository with its licences (Apache-2.0 for its build, CC-BY-4.0 for Twemoji's art, the credit in Help ›
  Licences). The recently-closed list's 🗗, which neither Twemoji nor Noto has, is a 🖥 now.
- Fixed: **the Scan app's pictures, previews and saves were refused** (since Part 34): `desktop/scan62.js` asked for
  `scan/page` (a preview, and every scanned page) and for `scan/save`'s picture with a GET, while rudolfd's `scan/` answers every
  request but `find` and `caps` with 405 "use POST". So on an installed Rudolf OS no preview and no page ever arrived: the list
  stayed empty, the next scan asked for page 1 again, and `rudolf-scan` refused to write over the page it had just kept. It sends
  POST now. The Scan page test's stand-in refuses a GET as rudolfd does, and its Save steps follow Part 22's File Explorer chooser
  (the plan's "a save opens where that asker last saved").
- Fixed: **the Oracle file check's page job, case 1** (about half the runs: round 0's WELCOME.HTM read as "Opening WELCOME.HTM…"):
  the fresh-window wait (#923) stopped at the first height above zero, which the "Opening …" placeholder has (47 px). It now waits
  for the page's own text, as the one-window loop already did; the check is the same.
- Fixed: **a web page inside a Windows program was a plain white rectangle** (docs/plan-1.6.3.md Part 23; the owner's Starport GE,
  2026-12-03, after some menu choices). Wine draws such pages with Wine Gecko, which Debian's Wine neither includes nor downloads.
  Install Wine and Debian's updates now add it (about 110 MB from WineHQ, each file checked against Wine's own checksum), and
  Settings › Apps › Linux offers **Add Wine Gecko…** where Wine is already installed without it.
- Fixed: **a 64-bit Windows program's web pages stayed white while only the first of Wine Gecko's two files was on disk** (docs/plan-1.6.3.md
  Part 23, the owner's ThinkPad 2026-12-05: `/usr/share/wine/gecko` had no file at all after Install Wine — that ran 2026-12-03
  13:08 UTC, before #929 added the fetch — and both files arrived together with Debian's update at 02:10 UTC): the fetch now says
  which of the two files failed and why, a file the checksum refused is no longer reported as added, and a Windows program's
  start fetches the missing one again beside it, so it mends itself without choosing Install Wine again.
- Fixed: **web pages saved to C: in Oracle, since Part 20 item 7** (the Oracle file check's QEMU 3a and 3c): shown from their own
  address (`/sp/ID/`), their frame no longer had the 1.6.0 owner refresh (Rudolf's Chromium 158 could leave a fresh window on
  "Opening PAGE.HTML…", a white page) nor Oracle's `tel:` and hover scripts (a phone number clicked asked nothing). Both are back:
  the refresh covers `/sp/` frames, and the copy handed to rudolfd carries Oracle's two scripts (the page on C: and View source
  unchanged). And since such a page's own scripts run, what it posts to the desktop is now refused before any of the desktop's
  listeners, except those two scripts' messages: before, a saved page's script could make Oracle go to an address or open an app
  (`orasaved163_t.js`, 3/8 before, 8/8 after).
- Fixed: **the "Oracle on the native desktop" check's 11 red cases** (`oracle_native_t.sh`; red on every run since at least
  2026-11-29, and put down to the runner): one fault of the test's. 4g closed Notepad after typing in it without answering
  Notepad's own "1 document has changes that are not saved. Close anyway?", which the native desktop shows over the whole screen,
  so every later click landed on it (4h's screenshot, the taskbar's microphone and volume, the pin in 5, 7 and 8, the file input
  in 9). The test now answers Close. And case 9 now expects what #937 made of a website's file input in Oracle: the question in
  the portal's folder (`/run/rudolf/portal/req`), no window of Chromium's own. Nothing of the product changed.
- Fixed: **the Drive copy check's red runs** (`drivecopy60_t.sh`, cases 1 and 4): the copy goes in the source folder's own
  order (on ext4 a hash order seeded per filesystem), and the test's 3 MB first stick fills up by design, so whether the
  Documents folder landed on the first stick or the second depended on the runner's disk. The test now looks for each file
  on whichever stick took it; drivecopy.sh is unchanged.
- New: **File Explorer is the one file chooser** (docs/plan-1.6.3.md Part 22, items 1 and 2): the desktop's apps, Linux apps,
  websites in Oracle and Lite's pages ask `explorerPick`, which opens File Explorer itself — its sidebar, folders, views, search
  and preview — in a window above the asker and answers the chosen files; nothing in it renames, deletes, moves or creates a file
  (a save's New folder excepted: it is made, and you name it there). A save opens where that asker last saved, Downloads for a
  website or a Linux app, Documents for an app; an open in Pictures, Music or Videos for those kinds, else that asker's last folder,
  else Documents. A website or a Linux app is handed files only from the account's own folders, as they are on disk; C:'s system
  folders, another account's, the Trash and the drives are greyed with the reason, and a Linux app's Save keeps the name as typed.
- Changed: a website's "Upload a photo…" (any file input) in Oracle, on the Chromium desktop and on Native, opens Rudolf OS's own
  file dialog, named for the site and opening in Pictures, Music or Videos when the site asks for those, instead of Chromium's own
  dialog on the desktop user's folders (the owner, 2026-12-03). A site is given only files from your own folders (Desktop,
  Documents, Downloads, Music, Pictures, Videos), checked on disk; anything else is refused and said. A site asking for a whole
  folder is told it cannot have one yet.
- Changed: Linux apps' Open and Save ask Rudolf OS's own file dialog instead of GTK's on Debian's folders (the owner, 2026-12-03,
  the Claude app's Save): Electron apps (the Claude app, VS Code), GTK 3 and GTK 4 apps and Qt apps. The desktop's own browser is
  unchanged.
- Fixed: pressing Cancel in a GTK 3 app's file dialog (a Flatpak app's too) closed the app: the portal's answer had no file
  list, which GTK 3 reads unchecked.
- Fixed: **"Desktop" in a Linux app's Open and Save dialogs is your Rudolf OS desktop** (it was Debian's own folder of that name),
  as Documents, Pictures, Music, Videos and Downloads already were (docs/plan-1.6.3.md Part 22, item 5).
- Fixed: signed in as Guest, the Terminal's ＋ offered "Set up Linux (Debian)…" and its page said an administrator sets Debian up,
  although Debian was set up (the owner, 2026-12-03). A guest never has the Linux terminal: ＋ and Settings › Apps › Linux now say
  so, and no setup page opens.
- Changed: the Terminal's tabs say which shell each is, "⬛ Rudolf (C:)" (Rudolf OS's own drive C: and its programs: Lua,
  .BAT, RPK; every account, Guest too) or "🐧 Linux (Debian)" (apt; your Documents, Pictures, Music, Videos and Downloads, not
  C:), each with a line on what it reaches, and ＋ says the same (the owner, 2026-12-03).
- Fixed: signing in to an account whose files hold thousands of small files (a Linux app's project checkouts in the home
  folder) seemed to do nothing for minutes while every file was read, and Guest, clicked meanwhile, signed in over it (the
  owner's ThinkPad, 2026-12-03). The sign-in now reads the first 400 small files, the desktop's own folders first; the rest
  open from the disk when used, as large files do. The sign-in screen says "Signing in…" and takes one sign-in at a time.
- New: **Format a USB stick** (docs/plan-1.6.3.md Part 16, items 1, 2, 3 and 6): right-click a stick or memory card in File Explorer's
  Drives › Format…, Settings › Storage and backup › Drives beside each one, and Settings › Update and recovery › Format… beside a
  Rudolf OS stick ("Make it an ordinary stick again"). The dialog says what is on the drive and its size, offers FAT32, exFAT, NTFS or
  ext4 each with its one line, the name (FAT32's in capitals, its length the kind's own), Quick or Erase every byte, and the name typed
  before Format; then the job's progress and the time left, and the new drive opened in File Explorer when it is done. The Guest session
  is offered none of them; no password is asked (a Rudolf OS stick after its own question). The same words in Chromium, Lite and Native
  (Native Settings draws its two lists and its dialog itself).
- Native Settings closes most of Part 3's known differences: Sound's changes heard before Apply, its Output device and Visual sound
  alerts; Display's lock screen and screen saver previews, the icon and title bar looks, two or three monitors, Choose from my files…;
  Network's one Add a VPN dialog, Why does the Wi-Fi drop? handed to Blitzen, Oracle with real tabs, and rudolfd asked off the
  window's thread; Apps' uninstall closing the app's windows and the Ask each time link; Storage's figures fresh and Back up here's
  steps under the button; Settings opened at a page while it is open switches to it.
- Settings › Update and recovery's header now shows the version **and the build that runs**, the same in Chromium, Lite and
  Native ("Rudolf OS 1.6.3 · r2026120202"; "1.6.3 beta · r…" while Get beta versions is on), read from the release that runs.
- Fixed: **The Linux terminal's `sudo` with a pipe**: `echo ... | sudo tee FILE` showed the password as it was typed and failed. The
  password is now asked on the terminal, hidden, and the command still gets its input. `sudo useradd` and other system commands are
  found, and `sudo -i`, `sudo -u USER` and the other common options work. A Debian set up before gets the fix at its next start.
- Fixed: **Pasting into the Linux terminal no longer runs each line at once**: a pasted block waits at the prompt until Enter.
- Added: **"command not found" in the Linux terminal says how to install it**: "Command 'curl' not found, but it can be installed
  with: sudo apt install curl".
- Added: **the Linux terminal comes with Debian's own sudo, curl, nano and less**: sudo remembers your password for 15 minutes,
  and pasted install lines that start with curl work at once. (A Linux terminal set up before keeps what it has: `sudo apt install
  sudo curl nano less` adds them.)
- Fixed: **the Lite desktop looks as Chromium mode does**, checked picture by picture against Chromium (iso/qt/webkit/litesame163_t.sh, in
  the Lite engine check, light and dark): Chromium's scrollbars, lists, check boxes and text boxes (as Native's windows have them), text
  hinted as Chromium's, lists and Settings' scrolling the same height; and the session's sound start gives PulseAudio and PipeWire the
  desktop user's own folders, never its caller's (the capture check's "Failed to create secure directory"); a weekly run of Native's
  whole same_t.sh suite.
- Native Settings matches Chromium's pictures in all four looks (Storage, Developer and its Search rows, System health, Update and
  recovery, Security); settings_t's out-of-date cases (Copy details' version; the checks Part 15 moved to the Developer page) brought up to date.
- Fixed: **On the native desktop, the Settings buttons that open one of the desktop's own dialogs did nothing** (docs/plan-1.6.3.md
  Part 3): Storage and backup's Trash, backups and Restore, Security's encrypted-folder and Secure Boot steps, System health's Report
  a problem and Last starts, User Settings' authenticator app, security keys, fingerprints and password resets, Developer's publisher
  key. Their page read the window's number in place of what to do, and closed 15 seconds later without doing it.
- Fixed: **Native User Settings' Apply no longer makes you type the change a second time**: the change is handed, through a
  connection only Settings has, to the desktop's own User Settings code, which checks it (your current password first) and makes it
  as on the Chromium desktop, and what it says comes back to the same window.
- Fixed: **On the native desktop, remote access's question and its "connected" marker, and Bluetooth's pairing question, are shown
  by the desktop itself, above every window** (docs/plan-1.6.3.md Part 3, PR 6). Before, they came up inside whichever app window
  was open, or in none: a remote connection asked for with no window open was never seen (and refused after a minute), and someone
  connected unattended had no marker at the top of the screen. Now as on the Chromium desktop: Allow or Refuse (Refuse first), the
  red marker with who, from where and End, the pairing code at the bottom right; Settings' Bluetooth page no longer asks a second time.
- New: **.RAPP apps ask before using the internet** (docs/plan-1.6.3.md Part 20, item 6; the owner: "Ask once per app"). An app
  installed from a .RAPP file reaches nothing outside its window (no requests, pictures, media or fonts from anywhere, no forms,
  no leaving its window) until you allow it: the first time it tries, "APP wants to use the internet. [Allow] [Not now]", asked
  once per app and per account, and a changed app asks again. Allowed, it reaches secure websites (https) but never Rudolf OS's
  own services or the desktop. Settings › Privacy › Apps and the internet lists the apps that asked, each one can be taken back
  or allowed. The choice is kept by the system service for the signed-in account only, never by the app.
- New: **a web page saved to C: runs its own scripts again, sandboxed** (docs/plan-1.6.3.md Part 20, item 7; the owner: "Run them,
  sandboxed"). Oracle shows such a page from an address of its own that serves only the page's folder (the page, the files it names
  and its PAGE_files folder), in a frame with no access to the desktop: its scripts run and it reaches websites as a web page would
  (https), but it cannot read the desktop's storage or cookies, the page that shows it, Rudolf OS's own services, another saved page
  or any other file. Find in page, reader mode and phone-number links do not reach a page shown this way.
- Fixed: **Blitzen's guard could let half of one of this computer's own tokens through** (rudolf-secrets.h): a token asked for in
  two parts whose second part happened to be letters alone (about one GitHub token in twenty) had that part come out whole; such a
  part (three capitals and three small letters at least) is now one of the token's pieces, hidden as the others are. Found by
  blzguard161_t.py failing now and then; secrets161_t.py has the case.
- Added: **Format a USB stick, its request and its root helper** (docs/plan-1.6.3.md Part 16): `drives/format` and
  `drives/format-info`: FAT32, exFAT, NTFS or ext4 with a name, quick or with every byte erased (with progress); one partition (MBR
  for FAT32 and exFAT, as Windows does); any signed-in account, no administrator's password, never the Guest session; only USB
  drives and memory cards, never the drive Rudolf OS runs from, the one holding RUDOLFDATA or the EFI system partition the computer
  started from, checked by rudolfd and by the drives helper; a Rudolf OS stick only after its own question. The tools (sfdisk,
  wipefs, mkfs.fat, mkfs.exfat, mkntfs) are added to the base layer. The dialogs in File Explorer and Settings come next.
- Fixed: **Install here could say "installed" and leave the drive without RUDOLFDATA** (the Dell's first install, docs/plan-1.6.3.md
  Part 13, item 6): while an old partition of the drive was still open, the kernel kept the drive's old partitions, and the
  files partition was made in the old third partition (where Windows' C: had been) instead of the new one. Install here now
  refuses before erasing anything while a partition is held ("Nothing was changed"), checks that the kernel's partition 3 is the
  one it just wrote, and reads the result back from the drive before saying "installed"; anything else ends with "Rudolf OS was
  NOT installed" and the drive's start cleared, so a half-made drive is never started or taken for an installed Rudolf OS.
  Keep files on this drive no longer lets a failed format pass unsaid.
- Fixed: **Make Rudolf OS larger stopped half way on every computer**: the partition grew in the table, but the system never
  told the running kernel (it asked a tool the system does not have), so the space only arrived after a restart.
  It is told directly now, and the files' space grows at once (found by the new QEMU check of installing beside Windows).
- Fixed: the self-test's "listeners" line failed on every computer: the list of everything that listens did not name the
  extensions' update address or PipeWire's sockets. Both are named, with who may use them.
- Tests: installing beside Windows booted for real in QEMU with Secure Boot on, built from this tree (beside-qemu-check.yml):
  install from a stick, start from the drive, Windows still starting from its own entry, Make Rudolf OS larger, removal leaving
  the partition table byte for byte as before; Windows' partitions never written.
- Security: **the desktop's second wall is up** (Part 20, item 3d). The desktop page's strict security policy, tried out in
  "report only" form until now, is enforced on all three engines (Chromium, Lite and Native): the page runs only its own
  scripts, listed by fingerprint, and never code made from text, an inline handler or another site's script. So if a document,
  mail or web page ever got past the desktop's cleaner, what it carries still could not run. Pictures and media may still come
  from the internet where a feature of the desktop's own shows them (Oracle's pages, a picture or film opened by its address,
  a document's pictures once you choose Show them); fonts only from the computer. What the policy stops is still counted
  and logged.
- Fixed: **the desktop page's reply from rudolfd went out cut** (Part 20). Since the page's security policy was added to it, the
  reply's header no longer fit the space rudolfd kept for it: the page arrived without the end of its header, followed by
  stray bytes of rudolfd's memory. The header now has the room it needs, and nothing past what was written is ever sent.
- Security: **code the desktop did not write runs in frames of its own** (Part 20, item 3c). Programs Blitzen writes, the
  preview of a page Blitzen writes, and .RAPP apps each run in a frame with its own protection, with no access to the
  desktop, rather than borrowing the desktop's. The desktop page itself no longer needs to run code made at run time (eval),
  the native apps' page included. Blitzen's page previews now show their own pictures (data: pictures were blocked before).
- Security: **no inline code the desktop did not write** (Part 20, item 3b). The desktop page and the pages Oracle draws itself
  (its start page, bookmarks, history, search, safety, downloads, the reader, the media and Flash pages) now run only scripts
  the page lists by fingerprint, and their links and buttons no longer carry code. rudolfd hands the page its values as data,
  not as a script. A web page saved to C: that carries its own scripts no longer runs them when opened in Oracle.
- Changed: **WordPro saves its documents as .RDOC** (Part 1, Files: Word compatibility, item 1): the same document as
  before under an honest name, as SpreadsheetPro has .RSHEET and PresentPro .RDECK. A .DOC WordPro saved before still opens,
  and is saved as .RDOC from then on (said once; the .DOC is left as it was). What a file is comes from its contents, not its
  name: a Word .DOCX or an old Word .DOC says clearly that WordPro cannot read it yet, instead of opening as a wrong-looking
  page. The Save dialog offers WordPro document (.RDOC), Word document (.DOCX, coming in a later update), Web page and Text;
  File Explorer and Settings › Default apps open .RDOC, .DOC and .DOCX with WordPro.
- Security: **a document's styles stay in the document, and its pictures from the internet wait** (Part 20, items 1 and 2). A
  document opened in WordPro or WordLite, or pasted into WordPro, can no longer restyle or cover the desktop: its styles apply
  only inside the document, and nothing in it is drawn outside its page. Pictures it would fetch from the internet (which can
  tell the sender it was opened) are not loaded until you choose **Show them** in the bar above it; saving keeps them as they
  were.
- Security: **the desktop's stricter protection is tried out first** (Part 20, item 3a). The desktop page now also carries its
  strict security policy in "report only" form: nothing is blocked yet, and what it would block is counted and logged, so that
  it can be cleared before the policy is enforced.
- Changed: **the developer console no longer runs JavaScript** in the desktop's page (Part 20, item 3c: the page's stricter
  security policy will allow no code made from text). It says so, and still runs Lua (lua: …). The Calculator and the Start
  menu's quick sums work as before, with a parser of their own.
- Internal: **the window transitions are now a table of suites** (Part 18, step 1): LitePoint is its first and only entry, read
  through `trScene` on the page and `tr_scene` in Native; nothing looks or times differently.
- New: **Extract to…** in a large ZIP's window (Archive Manager, a ZIP kept on the disk), beside Extract here: the folder is
  chosen (your files, or a drive's folder), and a name already there is asked about once: Replace, Keep both or Cancel
  (Cancel extracts nothing). Extracting again into the same folder updates it instead of making a second copy, and only
  what the extraction put there is ever scanned, quarantined or removed.
- Fixed: **the Chromium desktop stayed on Chromium's grey "sad face" page** when its page crashed behind an app's window (the
  Dell and the Vivobook). The desktop's own page process is now watched: when it has ended, the browser is started again at
  once, whatever window is in front, and System health says so.
- Fixed: **two app windows saving at once could lose a file** (Chromium, Lite and Native): C:\ and the account's folder are
  merged with what is stored, under a lock for each, so each window's new file is kept (and a folder made in one window with a
  file added in another), a window's own change still waiting for its save is no longer wiped by another window's news, and a
  window closed with its home folder's change still waiting hands it to the windows still open, which save it.
- **Settings › Display › Drivers** (Part 19, item 3; was Graphics driver): one place to get NVIDIA's driver. The system
  asks for an administrator, then downloads, installs and chooses it as one task with its progress; **Use the open driver
  again** removes it once a start without it has worked, and says how much space that freed. Offline, the open driver
  stays and it says so. A computer whose first start finds an eligible NVIDIA card is offered it once.
- NVIDIA's driver is **built with every release** (Part 19, item 1): the release that is made builds the system extension
  `nvidia-driver` for its own base and kernel in the same run, its kernel modules signed with the Secure Boot key and the
  package with the release key, and publishes it before the release reaches anyone (`ext-ABI16-KVER`). A release whose
  extension did not build says so in its notes and is not promoted to stable while computers on stable use it.
- NVIDIA's driver is **kept with every update** (Part 19, item 2): when system extensions are installed, an update
  downloads the new release's builds of them, checks them (the signed list, the release key, the new base and kernel) and
  keeps them with the new system before it is made ready. If one is not published yet, the update waits and says why
  (Settings and a notification), and never starts without the driver chosen, unless you choose **Update anyway, using
  the open driver until it is ready** (the build is fetched once it is published). A roll-back keeps the builds that fit
  the system it goes back to.
- The system extensions are **hosted by the Rudolf OS Library** too (Part 19, item 4), which computers look in first. Hosting
  only: the files stay signed by the release key (and the driver's modules by the Secure Boot key), and the Library's key is
  never trusted for them; a Library package can now never hold kernel modules either.
- Fixed: **a minimized Terminal showed nothing while a Linux command ran** (npm installing, on the Dell). Its taskbar button
  now shows the loading fill while a command runs in any of its Linux tabs, and stops when the shell is back at its prompt.
  A command sent to the background (&) does not count.
- New: **Rudolf OS's partition can be made larger later**, when it was installed beside another system: into
  free space right after it, while Rudolf OS runs, an administrator's password asked. Only Rudolf OS's own partition is
  changed (found by the identity recorded when it was installed), no partition's start is moved, and a grow that stops
  part-way is finished at the next start. Free space elsewhere on the drive is shown with why it cannot be used.
- Changed: **one encryption helper.** Opening another system's encrypted volume (Bring your files' BitLocker) goes through
  one root helper, the start of 1.6.4's encryption work: the key reaches it only on standard input and is never held by a
  script, Rudolf OS's own partitions and anything mounted or in use are refused, and every other volume opens read-only. What
  Bring your files does is unchanged.
- New: **install Rudolf OS beside Windows (or another system) on the same drive** (plan Part 12, item 3). Settings › Update and
  recovery › Install beside… shows the plan first (a dry run that writes nothing), lets you choose how much of the free space
  Rudolf OS takes (from 16 GB; the rest stays free right after it to grow into later), then installs the newest release into
  partitions of its own: the other system's partitions, its start-up files and Secure Boot keys are never written, and a step
  that fails puts the drive back as it was. Remove Rudolf OS from this drive… takes it out again. Rudolf OS starts first;
  the other system stays in the firmware's boot menu and in Restart into.
- Fixed: **many of Native Settings' buttons did nothing** (the Dell). Every button that opens one of the page's own dialogs or
  windows (Storage and backup's Open File Explorer, Back up, Restore; Security's encryption, Secure Boot, Developer mode and
  development link buttons; Privacy's Clear clipboard history; System health's Report a problem, What's wrong, Run the self-test,
  Last starts and Why?; User Settings' security keys, fingerprints, authenticator app, password reset, administrators' access and
  Apply; Developer's publisher key) was never handed to the page: the native desktop read only "open" requests from its apps.
  User Settings' seven had no page action at all, and an account's change made there could not be saved. Apply's password and
  account changes are finished in the page's own User Settings, which opens for it. Six pages' requests through their own
  helpers were missing from rudolfd's list of what the native apps may ask (it would have refused them with the confinement on).
  Update and recovery on Native: Install from (a downloaded disc or boot image), the job's messages while Replace the boot files
  runs, and its own words when it ends. Install here with a boot image chosen says at once that a boot image only replaces boot
  files, and a failed installation says why (Chromium and Native).
- Fixed: **a drive installed from an older stick could hang at every start** (the Dell, plan Part 17). Install here now
  gives the drive the start-up files of the system it copies, fetched and their signatures checked, instead of the stick's
  older ones; checks the power before anything is erased; and, when the start-up cannot be replaced, says so plainly
  ("Installed, but not ready to start everywhere") with what to do before restarting. Replace the boot files rebuilds the
  start-up area when the old one has no room. Make a stick no longer reports a finished stick as failed.
- New: **Settings › Developer** (plan Part 15): your publisher key, Developer mode (with "Use my own publisher key"), the
  trusted package keys, the development link, the developer tools, Blitzen's developer settings and the desktop page, on one
  page instead of five. Every account sees it; only an administrator can use or change anything on it. Security keeps one
  line about Developer mode; User Settings lists the old "Security key" only for an account that still has one. Chromium,
  Lite and Native alike.
- Security: **rudolfd checks the administrator itself before Developer mode is turned on or a package signing key is
  trusted** (plan Part 15, item 7), as it already did for beta versions and the development link: the administrator's name
  and password are sent with the request and checked there (with the same lockout), not only by the desktop's prompt. Both
  are said in System health. Turning Developer mode off, and adding a package source, are as before.
- New: **game mode frees the computer for the game** (plan Part 14; Chromium and Lite): behind a Linux game full screen,
  after 30 s the desktop's own memory is compressed into zram (down to 300 MiB on Chromium, 150 on Lite; again every minute;
  never with memory plentiful, without swap or with it nearly full; not on Native, nor for a GameMode request alone; nothing
  closed), System health says how much, and the watchdog gives the desktop 5 minutes to come back. The low battery, a Linux
  app's call or alarm, and errors still pop up while other notifications wait. The open windows are kept while a game runs,
  and offered back after a restart during it. "It opens above the desktop" is no longer said on Native.
- Fixed: **an installed update is started by the firmware with its own kernel, not handed over to** (the Dell Latitude 5400
  that stopped at the logo after updates): each installed system keeps its own start-up file, and the start-up puts it in the
  drive's EFI system partition and restarts once when the system it starts is not the running kernel's (the old file kept
  and put back on any failure; never in Recovery mode).
- New: **extensions, in a Chromium window opened from Oracle** (☰ › Open in a Chromium window): a Chromium of your account's own,
  where Chromium's password manager and the extensions in Settings › Oracle › Extensions work as in Chrome (Bitwarden, 1Password,
  KeePassXC-Browser, Proton Pass, uBlock Origin Lite, Privacy Badger, Dark Reader; an administrator can allow any other). None of
  them can reach this computer's own services; Guest and Tor windows have none. Oracle's ☰ › Chrome Web Store extensions… says why they never run
  in Oracle's tabs.
- Fixed: **an installed system starts without a handover** (the owner, 2026-11-30: a Dell Latitude 5400 that stopped at the
  logo after updates, in Recovery mode, and after a fresh install from a stick): the start-up no longer hands over (kexec)
  to an installed system whose kernel is the one already running; it starts it in that kernel. Install here gives the new drive the start-up files of the system it copies, so a new installation never
  needs a handover; a handover that never arrives is counted, and after two the computer starts without them, says so in
  System health, and Put back the official start-up files gives the drive the waiting update's.
- Fixed: **a stick and the drive installed from it no longer get mixed up at start-up** (the owner, 2026-11-29, the Dell): with two drives carrying the same Rudolf OS image, the one with its own files is taken; and System health says when Rudolf OS runs one drive's image with another drive's files (plan Part 13).
- New: **the first start knows the computer**: a new installation notes its processor, threads, memory and graphics card in System health, and picks the Lite desktop on 4 GB of memory or less or two threads, Native otherwise (any engine can be chosen later, as before). The graphics cards Automatic draws the desktop on are a list that grows as each family is checked on real hardware (AMD's today) (plan Part 13).
- Fixed: **a start always reaches a desktop** (the owner, 2026-11-29: a Dell whose Chromium desktop never came up drawing on its Intel card, with Recovery mode no way back). Chromium drawing on the card with no answer in 90 s draws in software from then on, until the graphics setting is chosen again; Chromium that never answers gives way to Native (or Lite before setup) for that start, in Recovery mode too; each said in System health. Automatic draws on AMD's cards only, and Intel's cards get no video decoding, until checked on real hardware (plan Part 13).
- Changed: **Make a Rudolf OS USB stick is in Update and recovery alone** (the owner, 2026-11-29: its place in Backup too was redundant), after Install and before Recovery, on both engines; Storage and backup keeps Back up to a USB stick, with a link to it, and Security's "Make a USB stick…" opens it there.
- Fixed: **a new installation's setup wizard is never restarted under the person** (the owner, 2026-11-29, a Dell installed new: the wizard, then "Real browser tabs are ready", then the sign-in screen with no account of their own). The session itself now refuses to start the browser again for Oracle's real tabs before setup is finished, whoever asks, so even an older desktop page cannot do it; and Install here from a stick that runs installed updates (one made with Make a USB stick, or updated in Settings) now copies those updates, so a new installation runs the system the stick runs instead of the stick's older disc image, which lacked the 1.6.3 fixes.
- Planned: **installing beside other systems: Rudolf OS's own start-up partition** (the owner's choice, option B). The plan's dry run now lays out a 256 MiB start-up partition (RUDOLFBOOT) and RUDOLFDATA in the free area and only reads the other system's EFI system partition, and `rudolf-gptadd`, the table writer that adds exactly those two entries and changes nothing else, is built, checked and in the image (nothing calls it until the install step is built). docs/plan-1.6.3.md Part 12, item 3.
- New: **the graphics card draws the desktop by itself where it can.** Settings › Display › Graphics card has a new default, **Automatic**: on AMD and Intel cards that start sound, the desktop is drawn on the card (and videos are decoded on it), and everywhere else it stays as before (games and Linux apps). It is on trial: if the desktop does not come up once, Automatic goes back for good and Settings says why. A setting chosen before is kept (plan Part 11).
- Planned: **the extensions' two keys**: the owner's steps to make them offline and add them to the release environment (docs/secure-boot.md), and an "Extension keys check" workflow, run by hand, that says whether both are in place and sound and prints their extension IDs, never the keys.
- Security: **the release key's switch cannot cut stable computers off.** `keyswitch.py` reads the stable channel's release and refuses the switch until that release trusts the new key (Recovery mode starts it too); `keyswitch-check.yml` fails a pull request that switches too early. Today's stable (1.6.2.261124) predates the new key, so 1.6.3 goes to stable first (docs/plan-1.6.3.md Part 0).
- New: **installing is simpler for a new user.** A live start asks once, after signing in, whether to **install Rudolf OS on this computer** or keep the files on the stick (each offered only when it can be done); Install here lists the computer's own disks first and marks the stick it started from "Started from this drive", which cannot be chosen (both engines: the page and native Settings). The repository's README starts with the five steps to install, INSTALL.TXT and Help say the same, and README.TXT says what Recovery mode starts now (the newest official stable release).
- Planned (WendigOS, beyond 3.0): **Windows beside WendigOS** as an optional step of the first-boot setup, shelved until the owner confirms licensing and copyright are not an issue (docs/plan-3.0.md).
- Fixed: **Native's network pop-up with a VPN in dark mode**: its "no Wi-Fi tools" line is the page's grey (html.dark .msg), not black. The VPN check's comparison of the pop-up now opens it as the page is 10 s after its start, with the VPNs known before it is placed (its first network poll runs before the VPNs join it), as Native always places it; and its host tests' capture outside the tunnel is taken by a copy of tcpdump that stays root, outside Ubuntu's AppArmor profile for it (on GitHub's runner the capture came back empty on every run since the check was written).
- New: **the Native and Lite desktops decode video on the graphics card too**, by Chromium's rule: where the card draws, Settings' graphics setting is "full" and a VA-API decoder for the card is in the image, their WebKit plays H.264, VP9, AV1 and HEVC (those the card decodes) through GStreamer's `va` plug-in; everywhere else on the processor, as before (plan Part 11). The plug-in is kept out of GStreamer's own folder, so on every other setting it is not even loaded (744 KB; the build fails above 2 MB), and the self-test's `gpu` line now says whether Native decodes on the card as well as Chromium.
- Fixed: **the native Settings app builds again** after the antivirus's new names: its builder looked for the old "Win.Executable.Header" line in Bring in files' check and stopped every build (ARM64 and x86-64 alike).
- Planned: **where Rudolf OS's start-up menu keeps its settings when it shares a drive with another system** (docs/plan-1.6.3.md Part 12, item 3, step 3): four options written out, with a recommendation (a small start-up partition of Rudolf OS's own in the free area, so that no byte of another system's EFI system partition is ever written) for the owner to choose before the writing step is built.
- Added: **the plan of installing beside other systems, as a dry run** (docs/plan-1.6.3.md Part 12, item 3, step 2): `install.sh beside --dry-run DISK` says what is on the drive, the free area of 16 GB or more it would use (never a partition touched or resized), the EFI system partition's room for `\EFI\rudolf\` (measured from this Rudolf OS's own start-up files, with room for an update), what would be written and where, and what never is (every other partition, `\EFI\Microsoft\`, `\EFI\Boot\` and every other system's folder, the firmware's Secure Boot keys). It refuses in plain words for a computer started the old way, MBR or empty drives, a damaged or hybrid table, no or two EFI system partitions, no room (BitLocker named, with its recovery key and Shrink Volume), too little room in the EFI system partition, Rudolf OS already there, or the drive it runs from. It writes nothing, and without `--dry-run` it installs nothing: the writing step is not built.
- Added: **a read-only drive reader for installing beside other systems** (docs/plan-1.6.3.md Part 12, item 3, step 1): `rudolf-gpt` lists a GPT drive's partitions by kind (the EFI system partition, Windows, BitLocker, its recovery, another Linux, Rudolf OS's own data) and the free areas of 16 GB or more, and an EFI system partition's room and the systems' folders in its \EFI\, without mounting or writing anything. Both copies of the table are checked (each header's and the entries' CRC32), and a damaged table, a hybrid MBR or a damaged FAT is said so and offers nothing. Built hardened into the base layer; nothing uses it to write yet.
- Changed: **with "Keep my websites encrypted with my account" on, Oracle's tabs stay in the desktop on Standard** instead of opening in a window of their own: your sign-ins and site data go into your account's encrypted folder and are locked when you sign out (signing out then takes a few seconds longer while the desktop lets go of them). If that cannot be done, Oracle opens in its own window as before and Settings › Oracle says why (1.6.3 Part 5).
- Security: **Oracle's saved passwords are checked to stay only in your account's encrypted home folder** (its keyring), whichever way "Keep my websites encrypted" is set, and to be unreadable on the drive once you sign out (1.6.3 Part 5, step 2).
- Security: **an account's websites can live in its own encrypted folder while Oracle's tabs stay in the page** (the groundwork, not yet switched on): with "Keep my websites encrypted with my account" on, rudolfd can mount the signed-in account's encrypted Oracle folder over exactly that account's websites' folder in the desktop's browser, by descriptor and never through a link, and at sign-out seals it and takes it away; when the browser still holds some of those files it is started again so they are let go and the account's key is wiped. Oracle's tabs still open in their own window with the setting on until the page uses it (1.6.3 Part 5, proof 2).
- Fixed: **the antivirus names a Linux program as one**: an AppImage, a .bin or another ELF program is "Linux.Executable.Header" and a script "Script.Header", where every program was called "Win.Executable.Header" (downloads, Bring in files, Quake's mods, and Native's Settings). What is held for you to decide is unchanged.
- Fixed: **a Linux program kept in the Start menu keeps starting** when its file leaves Downloads: Keep it in the Start menu now keeps your own copy with your apps (a hard link on the same drive, so it takes no room) and the launcher opens that copy (the owner's laptop, 2026-11-29: Freebuff's AppImage had gone from Downloads). And **Downloads works again on a computer whose Downloads belongs to the signed-in account's own Linux user**: 1.6.3's link-safe Downloads (#788) accepted only the desktop user's, and refused every request there.
- Fixed: **Roll back to last stable, USB printers, the accounts' Linux users, the sound cards and microphones list, Oracle's and Tor's encrypted windows' sessions, the Google sign-in setting and Blitzen's facts answer again**: rudolfd refused each of their reads (a GET) before its own code saw it, as it did the system extensions' (#794).
- Fixed: **the Native desktop's microphone, Voice Recorder and camera** (checklist V1-V3, found on the owner's laptop on
  2026-11-29 on 1.6.3.261129). PipeWire never started: the session opened its log as the desktop user in a folder only
  the system may write, so neither PipeWire nor WirePlumber ran; and WirePlumber, once started, quit at once without its
  Lua library, without the session bus and with its Bluetooth monitor, which needs a login manager Rudolf OS does not
  have. All four are fixed. More important, Native's WebKit does not capture through PipeWire at all (it uses it only
  through a desktop portal Rudolf OS does not run): its camera comes from GStreamer's V4L2 plug-in, now in the system
  again, and its microphone from PulseAudio. It records only MP4, which needs AAC and H.264 encoders the system lacked,
  so every recording failed to start; they are added, with the encoder pieces they need, and Native asks the microphone
  for a sample rate, without which its recordings were empty. Native's recordings are saved as .M4A and .MP4. A check
  now runs the session's start-up and the system's own WebKit and fails if any of this is missing.
- New: **a large ZIP in your own files opens and extracts on the disk** (plan Part 10, item 1, its last step): Archive Manager and File Explorer's Extract here write a ZIP larger than 1.5 MB that was never on the disk into your Downloads folder first (rudolfd's new, narrow `dl/put`), so it gets the full list, the progress window, Cancel, the antivirus and no size limit, and the page's storage is freed.
- New: **Restart into any other system on the computer**, not only Windows (plan Part 12, item 1): Settings › Update and recovery › Boot menu lists every operating system the computer's firmware can start, on any drive (Windows, a Linux, another), each with its own Restart into button, and the Power dialog offers the first. The next start goes there once; Secure Boot stays as it is.
- New: **Chromium decodes video on the graphics card** (VA-API) when Settings' graphics setting is "full" and a decoder for the card is in the image (plan Part 11, item 2), and the self-test's new `gpu` line says which card the computer has, whether its Vulkan driver and video decoder are there, and whether Chromium is using it (item 3; System health › Self-test).
- New: **Vulkan on AMD and Intel graphics, and the drivers for hardware video decoding** are in the base layer (plan Part 11, item 1): AMD's RADV, Intel's ANV (and HASVK for 2012-2015 chips), Vulkan on the processor for virtual machines, and VA-API's drivers for AMD, older NVIDIA and Intel. Until now only NVIDIA's NVK was there. They are loaded only for the card a computer has, and only when a program asks; Chromium's use of the hardware decoder follows.
- Fixed: **Media Player plays YouTube and Vimeo addresses on the native desktop** (fault N37, found on the owner's laptop
  on 2026-11-29: the title was listed and nothing played; Native's log said "an app window does not leave the desktop" for
  the player). Native refused every page of another site in an app window, the player's frame inside Media Player's page
  too, which Chromium's mode loads. Media Player's frames now load as in Chromium's mode; an app window's own page is still
  kept on the desktop (blocked before its request is sent), and other apps' windows refuse frames of other sites as before.
- Fixed: **Check this computer stays open on the native desktop through all its steps** (fault N34, found on the owner's
  laptop on 2026-11-29: it closed by itself a few seconds into its Network step). Its window, which holds only the check's
  dialog, was taken for an app that had not opened a window and closed 15 seconds after it opened. A page whose dialog is
  open now stays until the dialog closes (Settings › Apps' Linux password too). The native desktop's log now says why each
  app window's page closed it, and the check writes each step and each request of its Network step there.
- Fixed: **Recovery mode starts the newest official stable release again, never a beta** (fault N36, found on the
  owner's laptop on 2026-11-29: a 1.6.3 beta that started became the recovery system, a beta being signed by the
  official key too). The recovery system is refreshed only from a release the official stable channel's signed lists,
  kept on the computer, say is stable (offline, whatever the update address or Get beta versions), and one an earlier
  version made from a beta is replaced by the official stable release at the next start of a stable system or the next
  daily look at the official address, the old one kept until the new one is complete.
- Fixed: **Settings › Update and recovery shows the system extensions again** (fault N39, found on the owner's laptop
  on 2026-11-29: "The system extensions could not be read."). rudolfd turned away every request to read them, and to
  read the saved passwords for apps, Oracle's passwords, the graphics driver choice and its licence, and game mode's
  state, saying "use POST", before that request's own code saw it; on Chromium and Native alike. Their changes still
  need POST and are still refused otherwise.
- Fixed: **Native Settings no longer warns that "The update in slot  did not start"** when no update failed (fault
  N38, the same day): an empty answer counts as none, as on Chromium, and the same for the other values the page shows
  only when present.
- Security review, later on 2026-11-29: Downloads' own requests (keep, quarantine, release, copy, rename, delete, read, the lists, a file's link, clearing an account's folder) reach every folder and file by descriptor. Every folder in Downloads is the desktop user's, so a link put in place of an account's folder, the quarantine or the incoming folder used to turn root's delete, move, read or chown onto any folder of the system. A file's link (dl/link) now also checks the account. The extensions' update address lets a connection go after 5 s in all, not 10 s for each read, so slow connections can no longer hold it.
- Developers: docs/hardware-session.md is the brief for the session that does the checks on the owner's own computers: its rules, how it waits, and the order of the checks.
- Security review of FreeBuff's work (2026-11-29): rudolfd now reaches a file in an extracted folder by descriptor, never again by path. The antivirus's read, quarantine and delete can no longer be turned onto root's files by swapping a folder for a link between the check and the use. A file copied into Downloads is given to the desktop user with lchown. While Guest is signed in, rudolfd refuses every other account's Downloads and desktop; before, nothing was refused while no account's folder was open (home/guest).
- Developers: AGENTS.md says how agents wait (no timed check-ins on the owner), which work goes to which agent, and that
  every pull request is based on main.
- New: **the desktop's Chromium installs only Rudolf OS's own two extensions and refuses every other one itself** (Part 7,
  step 2): Ruffle for Oracle and the web frames extension are signed CRX files, forced in from an address on the computer's own
  loopback, and a policy file blocks every other extension. Two policies, because the folder is one for the whole computer:
  the machine's names Ruffle only, which is what the shell, Oracle's own window and the Tor windows of both desktops get -- the
  frames extension, which removes sites' frame protections and spots sign-in pages, is left off real tabs and off anything routed
  through Tor -- and the desktop page, the one window whose frames need it, is started by the session with a folder of its own
  mounted over the machine's in a namespace of that start alone. No window loads the unpacked copies once the policy is in place.
  **Nothing is installed yet**: the two signing keys are the release's, made offline, and until they exist the current behaviour
  stays exactly as it is, and the build says so.
- Fixed: **the desktop can no longer be left with Ruffle alone and frames that do not load** (Part 7, step 2). The start
  probes the mount namespace before the extension policy goes in: if this start cannot make one, no policy is written at all
  and the page keeps both of its own copies, exactly as before 1.6.3, rather than be given the machine's Ruffle-only one.
- Fixed: **the address the extensions come from no longer reads a stranger's bytes as root** (Part 7, step 2). The port has
  no token, so any program on the computer can connect to it; the process that answers now drops to an unprivileged user,
  closes every descriptor the system service had but the connection, and no more than eight run at once, so nothing there can
  be made to fork without limit or to read as root.
- Fixed: **an account's own things stay its own** (Part 10, item 1's rule, where it belongs). Requests name an account for its
  websites' setting, its desktop's catalogue, icons, widgets and wallpaper, the files brought in for it and its downloaded disc
  images; each was checked only for the name being a name, and each now refuses any account but the one signed in -- with nobody
  signed in nothing is refused, which is the sign-in screen's moment, and the guest's and the shared stores stay nobody's. Not
  where the request carries that account's own secret instead: a folder is opened only by its 256-bit key (a locked one cannot
  be opened at all), a finger or a key only with its own password or an administrator's -- and the list of an account's keys is
  what an administrator's password reset reads before removing the keys the old password sealed, so that reset keeps working
  too. (The folder's own sign-in check is 1.6.4 Part 1's, with the administrator's way in beside it.)
- **PipeWire and WirePlumber, beside PulseAudio** (Part 9, begun): the camera and the microphone's capture need
  PipeWire under WebKitGTK 2.52, so it now starts with the session beside PulseAudio, which keeps the sound cards
  (WirePlumber's ALSA monitor is off). No `pipewire-pulse`; nothing listens.
- Fixed: **the box a Windows program that ended at once is shown in** no longer shows Wine's Bluetooth and USB driver
  setup (`winebth`, `wineusb`, and the `scmdatabase_autostart_services` line after them) — a failure on every launch that
  harms nothing — but the first real error in the log, then the last lines; a real error is any of Wine's error lines
  (`err:`, `err:winediag:`, its Direct3D ones), its own `wine: ` words of a failure (an unhandled exception, a file it
  cannot find), and Direct3D's remaining lines, where a game's renderer gives up; a log of nothing else says so (the
  owner's Asus desktop, Starport: GE and Dead Frontier, 2026-11-28).
- New: **when a Windows program ends at once, what it runs with is read and shown** (every Windows program, from 1.6.3
  on): Wine's version, its 64- and 32-bit GL and Vulkan packages and which of them is not installed cleanly, the OpenGL
  renderer, Vulkan's device, `/dev/dri`, the room left, and this account's newest logs — kept beside the program's log as
  `…/ID.diag.txt`. The box is shown before them and they fill it in (a second request of their own, `…-diag`, carrying
  only the readings and the box it fills), so it   never waits for `glxinfo` or `vulkaninfo`; the newest logs are this
  account's only. They always come: a check that cannot start, or that prints nothing, is said in the box in its own words
  (and in `…/ID.diag.txt`) rather than leaving the box without them — two of the six test runs in #762's CI had written no
  readings request at all and nothing said so. A game that ends at once is nearly always one of these; before, nothing said
  which.
- New: Oracle's safety and your data (about:safety), in Oracle's bookmarks as "Safety": what Oracle sends (nothing), blocks,
  keeps and for whom, private and Tor windows, updates, why extensions never run as part of the desktop, Guest, and what
  Oracle cannot do for you. A link to one of its entries scrolls to it and highlights it.
- **Archive Manager, a ZIP anywhere** (Part 10, begun): the Archive Manager opens and unpacks a ZIP kept anywhere your account
  may read — another folder in your home, a USB drive, `/tmp` — not only one in Downloads. A listing is the same answer
  wherever the ZIP is; Extract here unpacks it into a new folder beside it, named after it (`game`, `game (2)`), with the ZIP's
  own folders and names, and the antivirus checks every file there by its own path, quarantining or blocking a bad one as it
  does in Downloads. Nothing is moved into Downloads, so an extraction from a path leaves your downloads as they are. That
  check only ever touches the folder the extraction made: no other file may be read, quarantined or deleted by path, and a
  hidden folder (where each account's unencrypted downloads and the quarantine are kept) is never one a path may name.
- Security: an account's folder of large downloads is the signed-in account's own. Since 1.5.5 a request named an account
  and a file in it and was answered for any account whose name was of the right shape, so a window of the desktop could
  list, read, unpack and write in another account's downloads (they are not under a key; they belong to the desktop's
  user). The account is now checked against the one signed in, the guest's and shared stores stay open to nobody's own,
  and nothing is refused with nobody signed in (the sign-in screen's own housekeeping, and the checks).
- Developers: `docs/gap-analysis-1.6.3.md` ranks what Rudolf OS still lacks beside other operating systems — the
  hardware it does not reach, the system software only this project can add, and the files it cannot yet manage — each
  gap with the first pull request it needs.
- Changed: the release key's replacement (plan 1.6.3 Part 0): `iso/systools/keyswitch.py` says where the replacement
  stands, checks the key list the tools and recovery.efi read (run by `deadcheck.py` before every pull request, and by
  CI for every change of `iso/systools/**`), and makes the switch itself when the owner says the moment has come; the
  gate names no key, so a later rotation passes it unchanged. Nothing is switched yet: the new key still waits behind
  the old one, and docs/secure-boot.md now says what the switch's day is.
- Developers: `docs/plan-1.6.4.md` is the plan for 1.6.4: the account's own folders, a system extension installed from a
  file, device firmware seen but not touched, installing beside Windows, the Archive Manager's items 2 to 8, File
  Explorer as a native program (gaps 1, 2, 4, 6, 7 and 8 of `docs/gap-analysis-1.6.3.md`; gaps 3, 5 and 9 are 2.0's),
  and the last pieces of the fingerprint readers, moved from 1.6.3.
- New: on the native desktop, Settings is the native Settings app: Privacy, Security, System health and Users join the
  pages built before it, so every page of Settings is native there (Chromium mode and Lite keep the web Settings, as the
  owner's rule says). The Users page's security keys and fingerprints are added, removed and required through the page's own
  dialogs.
- **WordPro, native** (Part 1, begun): its window, its menu bar (the page's eight menus with the page's items and
  shortcuts, the ones the editor can already do acting and the rest drawn unavailable), its toolbar (the page's styles
  and fonts read from the page at build time, bold and italic and underline, the colours, the alignments, the lists, the
  spacing, undo and Find) and its editing page are now a program of its own, `rudolf-wordpro`, so WordPro is no longer
  only a web app. Its documents are the page's own `.DOC` files: Open, Save and Save As write and read that HTML, so a
  file written natively opens unchanged in the web WordPro, and back.
- **SpreadsheetPro, native** (Part 1, begun): its window, its toolbar (the fonts and sizes read from the page at build
  time, bold, italic, underline, strikethrough, the two colours, the three alignments, undo and redo), its name box
  and formula bar, its grid with values and formulas, its sheet tab and its status line are now a program of its own,
  `rudolf-sheetpro`, so SpreadsheetPro is no longer only a web app.
- **PresentPro, native** (Part 1, begun): its window, its toolbar (the page's layouts, its themes, fonts and sizes read
  from the page at build time, bold, italic, underline, strikethrough, the colour, the three alignments, bullets and
  numbering, undo and redo), its list of slides, its stage with the page's eight layouts and its notes are now a program
  of its own, `rudolf-presentpro`, so PresentPro is no longer only a web app.
- Fixed: the Command Prompt and the Linux terminal are one Terminal again, and the way between them cannot be lost. A
  window kept the answer it was born with: at sign-in the encrypted folder may not be open yet, its one check of Debian
  failed then, and from that the tab bar's ＋ (Ctrl+Shift+T) gave another Command Prompt tab for the window's whole life —
  nothing said, and no way to the Linux terminal — while on a Rudolf OS without Debian there was nothing to choose at all.
  The answer is now asked whenever the ＋ opens its menu (a failed status call asked again once), and without Debian the
  menu offers "Set up Linux (Debian)…" and opens that page. The Terminal is also one window: Ctrl+Alt+T, the Start menu's
  Terminal, the taskbar, prompt() (a .BAT, a Lua program, rpk) and the desktop's Command Prompt come to the Terminal that
  is open and add their tab there, instead of opening a second one whose tabs are somewhere else.
- New: a fingerprint answers the native apps' administrator prompts too, as it answers the page's: the account signed in
  puts a finger on the reader instead of typing its password (the password always still works), the one-time answer goes
  where the password goes, and the reader is given up when the prompt closes.
- Better: addwebkit.sh names GStreamer's pipewire plug-in in its copy list, for the camera's PipeWire capture, and says so
  out loud when libgstpipewire.so is not on the build host: the loop used to skip a missing plug-in without a word, which
  is how the camera went a release without a capture source; it now names every plug-in it cannot find.
- Better: addwebkit.sh also copies the interleave plug-in: AudioSourceProviderGStreamer needs its `deinterleave` for a
  microphone capture, and without it a capture's WebAudio path ends "not-linked" (findings N35).
- Better: addwebkit.sh also copies the `transcode` plug-in, whose `uritranscodebin` is what MediaRecorder builds its
  pipeline with: without it `rec.start()` throws and the Recorder's button stays dead, in the Voice Recorder and in the
  Camera's video too (findings N35). The build now stops instead of warning when it or the interleave plug-in is missing:
  a host without their packages would ship a silent microphone and a Recorder that never starts.
- Better: the self-test has a capture line: it fails when the image lacks the interleave or transcode plug-in (the
  microphone's level meters and the Recorder), and, with PipeWire in the image, when the pipewire plug-in or the daemon
  is missing, naming which: then the camera cannot capture (findings N35).
- Fixed: switching the camera off in Settings still works with the new PipeWire: WirePlumber's camera monitor keeps the
device open, so the switch stops it before unloading the camera's driver and starts it again when the camera comes
  back (before, the driver could not be unloaded and the switch answered "the camera is in use").
- Better: the Lite engine check now installs PipeWire and GStreamer's pipewire plug-in and holds the layer it builds to
  the three capture plug-ins, so a build without a camera path is refused here instead of shipping.
- Better: a base layer is checked as it is packed, not as its build tree was: the daemon, WirePlumber, the camera's v4l2
  plug-in and the setting that keeps WirePlumber off the sound cards must be in the layer itself, and pipewire-pulse must
  not, in the ARM64 build and in a release's layer alike (`systools/layercheck.sh`).
- Fixed: Voice Recorder's Record now says what went wrong (the error's name and message, in a notification) instead of
  playing the click sound and staying silent, with no clock and no recording; on the Native desktop the start block could
  throw where nothing caught it. It also cleans up the microphone if it fails, so Record can be tried again (checklist V1).
- Fixed: the Camera's "Video saved" notification opens the video it just saved, as the photo's notification opens the
  photo (checklist V3).
- Better: naming a new text document or folder on the desktop says "Name your new file" (or folder) and Create, not
  Rename; a name typed without .TXT gets it, so the file opens in Notepad (FreeBuff's test). The same on the native desktop.
- Developers: `cd desktop && python3 build19.py` writes the page where the disc keeps it (iso/www/index.html), with no
  edit first; iso/BUILD.TXT brought up to date; docs/README.md says what is in docs/ (FreeBuff's developer test).
- Fixed: shutting down, restarting and signing out ask about unsaved work first (Keep open stops them); before, open
  windows were closed without asking. ⏻ Power in the ☰ menu gives a choice in the browser edition, and the Shut down
  dialog has Sign out (FreeBuff's test).
- Developers: the repository's rules are in AGENTS.md, for any coding agent (CLAUDE.md imports it), and the custom
  builds guide says what to install first (Python's cryptography package) (FreeBuff's developer test).
- Fixed: Paint's Save opens the same Save dialog as Notepad, in your Pictures folder, with Cancel; before, it saved
  to C:\ itself (FreeBuff's test).
- Better: the Command Prompt's HELP explains the commands in groups with examples; HELP ALL lists every one, HELP DIR
  (or any name) explains one. CD \ now goes to the top of C:, and EDIT of a new file opens it in Notepad (FreeBuff's test).
- Fixed: the setup wizard now speaks the language you choose on its first page, every step (from FreeBuff's user test);
  a red error in it goes away once you correct the mistake.
- New: Mute in the notification centre (🔔 on the taskbar): while it is on, no notification pops up or makes a sound, errors
  included; they are still kept in the centre. Do not disturb stays as it was. The same on the native desktop.
- New (native desktop, not switched on yet): the native Settings has Notifications, Devices (drives, USB devices, Thunderbolt, keyboards,
  printers, the print queue, scanners) and Apps (default apps, links, installed apps, Linux and Wine, Blitzen, developer tools, calls to
  phones), each as the web one shows it and saving what it saves.
- New (native desktop, not switched on yet): the native Settings has Storage and backup (the home folder, Downloads kept on the disk,
  what fills the disk, the Trash, backups, Make a Rudolf OS USB stick), as the web one shows it.
- New (native desktop, not switched on yet): the native Settings has Network Settings (Wi-Fi, the hardware, a manual address, the
  proxy, metered connections, cellular modems, sharing the connection, VPNs), Mobile network (the SIM's PIN, the operator's
  settings, this month's data, roaming), Bluetooth, Oracle and Remote access, each as the web Settings has it, with the
  administrator's password where the web Settings asks for it (plan 1.6.3 Part 3).
- New (native desktop, not switched on yet): the native Settings has Display Properties, every section as the web
  Settings has it, from the backgrounds and your own picture to the lock screen, the screen saver, the resolution and the
  graphics card (plan 1.6.3 Part 3).
- Changed: the plan (docs/plan-1.6.3.md Part 7, step 2): measured that a Chromium policy blocking extensions also stops the
  desktop's own Ruffle extension (Chromium does not start); the ways to keep every other extension out are set out for the owner.
- Fixed: on Native, the desktop's icons show a change within a second (an icon removed or put back, a file or folder made,
  renamed or deleted, the icon size), even while the computer is busy; with your files on the disk, a window no longer takes
  away the icons another window made.
- Changed: Make a Rudolf OS USB stick is in Settings › Storage and backup's Backup part (Update and recovery links to it):
  it says in plain words what each choice puts on the stick, refuses a stick too small for the chosen image before
  anything is written, shows the step and the time left, and at the end what was checked and that the stick can be removed.
- New: Oracle has its own password manager. After you sign in to a site, Oracle's bar asks "Save your password for
  example.com?"; on that site's sign-in form "🔑 Fill" fills it, only after your click, only on that exact site and never in
  a frame of another one or on an http: page; "Use a strong password" for new accounts. The passwords are kept in your
  account's keyring and locked when you sign out; Guest, private and Tor windows never keep any. ☰ › Passwords shows them
  (Show and Copy after your password), changes and removes them. The same on Chromium, Native and Lite (plan 1.6.3 Part 7).
- Fixed: on Native, opening, minimizing and restoring a window draw it filling out and clearing as in Chromium mode; before, a
  window appeared or vanished whole at once with the light drawn around it.
- New: each of Oracle's tabs says in its tooltip how much memory it uses (its process's, as Task Manager counts it, with the
  frames of other sites it holds said apart; "shares a process with 2 other tabs" when it does; none for a freed tab 💤),
  measured when the tooltip opens and while it shows; the same on Chromium and Native, and Lite says what WebKit lets it know
  (plan 1.6.3 Part 4).
- Changed: the plan (docs/plan-1.6.3.md Part 7), as the owner chose ("Option C"): Oracle's own password manager in its tabs,
  and extensions only in a Chromium window opened from Oracle, never in the desktop's own Chromium.
- Fixed: on Native, a right-click menu (the desktop's, the taskbar's, a window's) closes when you click anywhere outside it,
  press Esc or Tab, or switch windows, as in Chromium mode; it closed only when a row was chosen.
- Fixed: Paint asks "Save changes to …?" (Save, Don't save, Cancel) before closing its window or starting a new picture
  when the picture has changed; New starts an untitled picture instead of keeping the old file's name.
- Fixed: Xbox Cloud Gaming and GeForce NOW (and the Library's games) open from the Start menu in Chromium mode; a click on
  their rows did nothing. With the Lite desktop they open in Chromium's window, which can play them, and it says so.
- Changed: the plan (docs/plan-1.6.3.md Part 8): six fixes from the owner's use: Paint asks to save, Native's transitions,
  Xbox Cloud Gaming and GeForce NOW opening, desktop icons on Native, Make a stick in Backup, Native's menus closing.
- New: Oracle frees the memory of tabs you have not looked at for 30 minutes (Settings › Oracle › Memory: 15 minutes to
  2 hours, or Never), and at once when memory runs low: each freed tab keeps its address and scroll (💤) and loads again
  when chosen; tabs playing sound or holding typed text stay. About 80-95 MB saved a background tab with real websites
  (plan 1.6.3 Part 4).
- New: fingerprint readers, the system's side (plan 1.6.3 Part 2, step 1): libfprint in the system, asked only by rudolfd
  through a root helper of its own (no service, nothing that listens). An account's fingerprints are kept encrypted
  with its files' key, so a finger is never the first sign-in after a restart, and they are removed with the account;
  five fingers not recognised, then the password. Settings and the lock screen use it in the next steps.
- New: Settings › User Settings › Sign-in options › Fingerprints (plan 1.6.3 Part 2, step 2): add a fingerprint (your
  password, then the reader's scans shown as they come) and remove one; an administrator adds or removes another
  account's (with the administrator's permission; adding while that account's files are open). A reader Rudolf OS
  cannot use is named, and so is a missing one.
- New: a fingerprint unlocks the lock screen and answers administrator prompts, on the Chromium, Lite and native
  desktops alike (plan 1.6.3 Part 2, step 3). The password always works too. After a restart or signing out the password
  is asked first, an authenticator app's code is still asked after a finger, and after five fingers not recognised only
  the password works.
- Changed: the plan (docs/plan-1.6.3.md Part 7): Chromium's own password manager and extensions do not work in Oracle's tabs,
  which are Controlled Frames in Oracle's own Chromium too (measured with Chromium 158); the ways on are set out for the
  owner, and a check notices if a Chromium release changes this.
- New (native desktop, not switched on yet): the native Settings has Volume Controls (the system volume, each desktop
  sound's style, switch and volume with its ▶, "Use one style everywhere", App volume, the output, the sound card, the
  microphone and its test, echo cancelling for calls), Multimedia Settings and Accessibility, as the web Settings has them
  (plan 1.6.3 Part 3). Native's shell plays a sound Settings tries.
- Changed: the plan (docs/plan-1.6.3.md Part 6): installing Rudolf OS beside Windows on the same drive, in free space
  made in Windows, with a start-up menu for both.
- Changed: the plan (docs/plan-1.6.3.md Part 7): Oracle's extensions (a vetted list, never in the desktop's Chromium or a
  Tor window), with Chromium's built-in password manager first.
- Changed: Rudolf OS trusts a second release key, made offline by the owner (IcNJiy4z…cVg=), beside the current one, so the
  signing key can be replaced; Recovery mode's start-up file carries both. Only the first key in the list signs releases
  until the switch (plan 1.6.3 Part 0).
- Changed: the signing workflows run in a "release" environment, so that once the owner sets it up only main can use
  the signing keys (plan 1.6.3 Part 0).
- New: README.TXT has a section on Developer mode and making your own build (in short, with where the full guide is),
  and the guide says where your own disc image comes from.
- Fixed: Oracle's status line stays one line: a long "Goes To:" address is cut with … instead of wrapping onto a second
  line, which made the page above it jump.
- Fixed: **the box for a program that did not start no longer claims a window it never watched**: it said "without
  opening a window" for every failure, though the launcher reports only the name, how it ended, how long it ran and the
  log's own lines; and when the program's log is empty, that place is filled from its diag file -- what it runs with --
  instead of leaving "(its log is empty)" with the readings in a second block (the owner's Asus desktop, Dead Frontier).
- Fixed: **a crash's entry in System health kept only the program's name** ("rudolf-settings stopped (segmentation fault)"),
  while the kernel's own line -- where it was, the library and the offset -- is rotated out of the log after 4 starts:
  rudolf-settings segfaulted at least 8 times (2026-12-03, and 2026-12-05 01:22:37) and nothing said where. The entry keeps
  the library and the offset now, as the App Store's crash list already did ("… stopped (segmentation fault in
  libc.so.6+7f3c1a200000+1a0000)"): only that, never memory contents, a program's arguments or a register dump
  (crashwhere163_t.sh).
- Fixed: **Chromium mode's 90-second white screen at every start** (the owner's ThinkPad, 2026-12-05: every Chromium start took
  about 105 s). The shell (an Isolated Web App) failed 6 s in and its window went away (the session's log: "the shown window
  (RudolfDesktop) went away"; Chromium: "isolated_web_apps/url_loading/utils.cc: Failed to parse integrity block:
  FILE_ERROR_FAILED"), and the session still waited 90 s for a heartbeat that could not come. The display now notes the desktop's
  window gone (/run/rudolf/desktop-window-gone, cleared when the window is back), and the session falls back to the desktop page
  as soon as the note is 2 s old with no heartbeat (~10 s, not 90), and remembers the shell's failure with that bundle's own sha
  under /persist, so later starts go straight to the desktop page until a new shell arrives (an update writes a new shell.sha).
  Never by weakening anything: Secure Boot, signing and the integrity checks are as they were (shellfast163_t.sh).
- Fixed: **on the native desktop, a sign-in page opened in a plain Chromium window** (the owner: "a regular occurrence for a
  while": `gh auth login`'s github.com/login/device, and "Sign in with Google" from a site in Oracle, in a window with
  Chromium's own tab strip and address bar). The page still sent the sites that sign in, and every `window.open` pop-up, to the
  1.2 browser window, and stepped aside only for Oracle's own real tabs, which the native desktop's pages never have although
  its Oracle is Rudolf's Chromium with real tabs already. On Native they open in Oracle now (a window of its own, as any Oracle
  link there, the firewall asked first); Lite (WebKit without real tabs) keeps the browser window, and Chromium mode is unchanged
  (nativesignin163_t.js).
- New: **View page source in Oracle** (Ctrl+U, the page's right-click menu, and ☰ › View source): a tab beside the page,
  "view-source: ADDRESS", read only, with line numbers, tags, attributes and comments coloured, long lines wrapped behind a
  switch, Find (Ctrl+F), and links in it that open in a new tab (http, https and relative addresses only, never `javascript:`).
  The text is fetched again through the tab's own session, so it carries that tab's cookies, its HTTP cache and its proxy (a
  Tor window's request goes through Tor and nothing leaves outside it); a page that cannot be fetched again, such as a form's
  POST result, says so instead of sending the form a second time, and more than 10 MB is cut with a note. Oracle's own pages
  and files have no session to ask, and show the text they already have. The tab is Oracle's own page, so Chromium, Lite and
  Native show the same one, and the page's HTML is only ever put in as text: nothing of a page runs in it (viewsource163_t.js).

- Developers: `iso/systools/prqueue.py fix` drops an entry that has no bold title when a copy branch re-adds its text word for word: two entries with no title can be told apart only by their exact text, and one of them stays (`iso/qt/host/prqueue_t.sh`, case 8).

## 1.6.2 (2026-11-23, release 2026112400)
- New: a Library app that is renamed keeps its saves, taskbar pin and desktop icon. Packages shows the update as the new
  name (Ember Reach becomes Rifthelm), and updating installs it in the old one's place.
- Changed: the plans: native Settings, the native Office apps, fingerprint readers and Oracle's memory go to 1.6.3
  (docs/plan-1.6.3.md), with Oracle's encrypted websites back in the page on Chromium at its end, so 1.6.2 goes stable sooner; what of native Settings is merged stays switched off. The hidden
  page's trimming is dropped.
- Added: the native Settings' Update and recovery page (docs/plan-1.6.2.md Part 39), as the web one: updates, system extensions,
  installing, recovery, the drive's start-up files and the boot menu; bringing in an old computer's files follows.
- Fixed: the release build stopped at its check of what listens on the computer: rudolf-shares (File Explorer's network
  shares) listens for a few seconds for multicast DNS and WS-Discovery answers, and the list of listeners did not name it.
  It does now, with who may answer and how it checks; deadcheck.py runs that check too, so a pull request finds it first.
  installing, recovery, the drive's start-up files and the boot menu.
- Added: the native Settings brings in an old computer's files as the web one does (docs/plan-1.6.2.md Part 39): what came in
  checked by the antivirus, and before an installation erases a disk, its files kept on a USB drive first.
- Added: the native Settings' Keyboard and Mouse and touchpad pages (docs/plan-1.6.2.md Part 39), as the web ones.
- Fixed: Settings › Keyboard: Esc while a shortcut waits for its new keys now only cancels (it also gave the shortcut the Esc key).
- Fixed: the release workflow (the 6-hourly security releases and the betas) had not started since 2026-11-22: two merges
  had each given its Tools step its own `run:` line, and GitHub runs nothing of a workflow with a key given twice. One
  line now has both (OpenVPN and the scanners' packages); deadcheck.py checks every workflow for this (wfkeys.py).
- New: Library games' LAN relay holds co-op games of up to four players (Ember Reach's co-op wing), beside two-player
  duels, which work as before.
- Faster start-up: the system's images are packed with zstd instead of xz, so Rudolf OS unpacks them about ten times faster.
  Measured in QEMU on all three desktop engines: the desktop is ready in 8-9 s instead of 16-25 s from a fast disk and in
  11-15 s instead of 17-24 s from a USB stick, and Oracle's first window opens in about 1 s instead of 8 s on Native and Lite.
  The images are 9 % larger (578 MB). The first update to this version downloads them whole, once (Settings › Update says
  how much before downloading); later updates download only the changes again.
- Fixed: a Windows program installed before 1.5.9 (Starport GE on the owner's Vivobook) did nothing when its icon was clicked. Since
  1.5.9 Wine runs as the account's own Linux user, with a Wine folder of its own, and the programs in the folder every account
  shared before were never carried into it. Rudolf OS now offers to bring them in (once after sign-in, in Settings › Apps › Linux,
  and in System health while it waits): a copy owned by the account, made in the background with its progress, room checked first,
  the old folder left as it was, the account's own folder kept (renamed, or the copy beside it), Wine's Start menu entries and icons
  too; on a computer with several accounts only an administrator may (docs/plan-1.6.2.md Part 40).
- Fixed: a Linux or Windows program that ends within a few seconds with an error no longer fails silently: a message names it and
  shows the last lines of its log, on Native, Chromium and Lite alike, and offers the programs from before when its folder is there.
- Added: the native Settings' first pages (docs/plan-1.6.2.md Part 39): /usr/bin/rudolf-settings with its window, sidebar, Search in
  Settings, System and About, looking and saving as the web one; the native desktop keeps opening the web Settings until every page is done.
- Changed: the plan (docs/plan-1.6.2.md Part 39): a native Settings comes in 1.6.2, not 1.6.3; the native desktop opens it
  once all 22 panels and the search pass, and Chromium and Lite keep the web Settings.
- Fixed: "Remember the password" for a network share, and Blitzen's developer tokens, kept nothing when the account's keyring was
  locked, though it has no password of its own. Rudolf OS now unlocks such a keyring itself before keeping the secret.
- Changed: the plan (docs/plan-1.6.2.md Part 38): the app windows' memory on the native desktop measured; a small page for
  Task Manager built and measured (about 3 % less in WebKit) and not kept; Settings' panels measured and left as they are.
- Added: native apps for Rudolf OS (docs/plan-1.6.2.md Part 39): librudolf-ui, the shared library that draws a native app as
  its web version (its theme made from the page's styles, light and dark, the accent colour, the font settings, followed live),
  and the native Task Manager: on the native desktop Task Manager is now its own program (15 MB instead of a ~130 MB web page),
  with every tab and action of the web one; Chromium and Lite keep the web Task Manager.
- Changed: the plan (docs/plan-1.6.2.md Part 39): native apps for Rudolf OS too, not only WendigOS: librudolf-ui and a native
  Task Manager first (1.6.2), then Settings and the Office apps, each screenshot-compared with its web version before it
  replaces it on the native desktop.
- Changed: the plan (docs/plan-1.6.2.md Part 38): smaller pages for the native desktop's app windows, measured first (on the
  host, nearly all of a window's memory is the whole desktop page's script): Task Manager first, then simple apps, then
  Settings panel by panel; Oracle's Chromium memory as its own item.
- New: a VPN for the whole computer (Settings › Network › VPN). Add your VPN provider's or your home router's WireGuard file
  (an administrator's password), then connect and disconnect there or from the taskbar's network pop-up, which shows its
  state. While it is on, every app's traffic and its name lookups go through it, the local network is still reached
  directly, and nothing goes round it by IPv6. Its key is kept where only the system reads it. The same on Native,
  Chromium and Lite.
- New: who may turn each VPN on and off, an administrator's choice: Everyone (the default), Administrators only, or Always
  on (it comes back at every start and nobody can turn it off). Accounts with parental controls cannot turn a VPN off,
  and turning off a VPN another account turned on says so first ("Ann's VPN is on for everyone on this computer").
- New: a VPN's kill switch (an administrator's, off at first): while a VPN with it is meant to be on and its tunnel is
  down, nothing goes out but the VPN's own server, until it is back or turned off.
- New: Settings › Network › VPN says that Oracle's Tor windows then run inside the VPN.
- New: OpenVPN VPNs: add a provider's .ovpn file the same way (with its username and password when it asks for them).
  Rudolf OS runs OpenVPN only while that VPN is on; files that would run scripts or plugins are refused.
- Fixed: on the native desktop the taskbar's pinned apps and workspace buttons kept their light grey edge in dark mode, where
  Chromium mode draws a dim one, and a pinned app had no line under it while its window was open (grey, or the accent colour
  while that window is the active one). Both now look as in Chromium mode, on every monitor's taskbar. The "Several monitors"
  check compares both looks, light and dark, whatever the hour it runs at.
- Kernel: the SMB client for network shares (Windows computers and NAS boxes, 1.6.2 Part 35) is built in as a signed module, loaded
  only when a share is opened. It speaks SMB 3 (and SMB 2.1 when asked for a share), never the old SMB 1 or 2.0, and Rudolf OS
  serves no share.
- New (for File Explorer's network shares, Part 35): Rudolf OS can open a shared folder of a Windows computer or a NAS box for the
  account signed in. Its files are that account's alone (other accounts cannot see it), the server is asked to encrypt where it
  can, the password is kept in the account's keyring only if asked, and every share closes at sign-out. A wrong password, a
  missing share or a server that speaks only the old SMB 1 is said plainly.
- New: Network in File Explorer. It lists the Windows computers and NAS boxes found on your home network (with the firewall on)
  and opens their shared folders as folders of your own: browse, open, copy to and from, drag onto the desktop. You can also type a
  share's address (\\server\share or smb://server/share). Your recent shares are listed and reconnect only when you open them,
  never at start-up, so a server that is off never slows the start. Disconnect closes a share. The same on Native, Chromium and Lite.
- New: scanners (step 1 of 4: driverless scanning, without the Scan app yet). Rudolf OS finds the scanners and
  printer-scanners on the home network that speak eSCL (AirScan) or WSD, as most made since about 2015 do, with the
  firewall on, and USB ones that speak eSCL through IPP over USB; it scans with sane-airscan (pages in colour, grey or black
  and white, an area, the resolution, the document feeder's pages) and saves PDF, PNG or JPEG. Scanning runs as the
  account's own user. 495 KB more on the disk; nothing runs until a scan.
- New: Scan, an app of Rudolf's own for those scanners (step 2 of 4), in the Start menu, in File Explorer (Scan into this
  folder), in the Print dialog and in Settings › Devices: the scanners found, a preview, the area drawn on it or a paper
  size, colour, grey or black and white, the resolution, the glass or the document feeder; pages added one scan after
  another, put in order or taken out, then saved as one PDF, or each page as PNG or JPEG, in Documents or where you choose.
  A paper jam, the cover open, an empty feeder, a busy scanner or none found are said plainly. Scanning runs as your
  account's own user, which also writes the file. The same on Native, Chromium and Lite.
- New: older USB scanners (step 3 of 4): eight of SANE's own drivers for scanners that need one, chosen by what is
  common: Canon PIXMA and CanoScan (pixma, genesys, plustek, canon_lide70), Epson (epson2, epsonds), Samsung, Xerox and
  Dell all-in-ones (xerox_mfp) and Fujitsu document scanners (fujitsu). They work only over USB, and the scanner is given
  to your account's own user only while it scans. 2.4 MB more on the disk.
- New: Linux apps such as Simple Scan use the network scanners Rudolf OS found (step 4 of 4): after Scan has looked
  for scanners, their addresses are given read-only to the Debian sandbox's own scanning settings. USB scanners stay
  with Rudolf's Scan app: Linux apps get no USB devices.
- Fixed: with the taskbar at the left or the right, Quick settings, the notifications and the calendar open beside their
  buttons (they opened in the screen's bottom-right corner, over a taskbar at the right); a right-click menu no longer lies over
  the taskbar; and the desktop's icons move at once when the taskbar grows instead of sitting under it. The same on Native.
- Kernel: the system's images can be packed with zstd (squashfs reads zstd as well as xz, on x86-64 and ARM64). The images
  themselves are unchanged in this version; a later one moves them to zstd once every updated computer can read them.
- Updates: an update whose system images its own kernel could not read is refused with a message saying so (when it is
  checked, and again once downloaded), as are the recovery system and Make a stick; nothing on the computer is changed.
- Updates: when an update packs the system's images in a new way (as the move to zstd does), Settings › Update says before
  downloading that they come whole this once, and how much ("Download (about 530 MB)"), on every connection; later updates
  download only the changes again. The download no longer tries the changes first for such an image.
- New: Desert Camp, a third moving background (Display Properties › Dynamic Backgrounds): an open desert with clusters of
  tents round their campfires. At sunrise the sun comes up as a shimmering mirage on the horizon and the campfires smoke; at
  night the tents glow from inside, the fires flicker, the stars twinkle under a nebula and shooting stars streak by. The same
  on Native, Chromium and Lite.
- Fixed: Nintendo 64 and Dreamcast games in Emu never started. Starting one stopped Rudolf OS's system service (it restarts
  by itself) before the emulator opened. Now Rosalie's Mupen GUI and Flycast open with the game, full screen.
- Fixed: Nintendo 64 games had no controls. Rosalie's Mupen GUI connects no controller until its settings have been saved
  once, and Emu opens it without its menus. Player 1 is now set up the first time a game starts: the first controller, or
  the keyboard (the arrow keys are the stick, X is A, C is B, Z is Z, Return is Start). A setup you saved in its settings
  (Ctrl+I) is kept.
- Fixed: Nintendo 64 games end with F12, and the emulator then closes. Emu's note said Esc, which did nothing there, and
  ending the game left an empty window.
- Fixed: When Emu closed a Nintendo 64 or Dreamcast game to start another, the emulator kept running. The same was true of
  Sober (Roblox) when Rudolf OS closed it. They now end completely.
- Changed: the plan (docs/plan-1.6.2.md Parts 33 to 35): a VPN for the whole computer (WireGuard, then OpenVPN; an
  administrator adds them, everyone may turn them on and off unless told otherwise; an optional kill switch), scanners
  (driverless first, with a Scan app) and network shares (Windows and NAS shares in File Explorer).
- Fixed: Bring your files now opens an old Windows disk's BitLocker for real. It was checked in a virtual machine on Rudolf OS's
  own kernel with BitLocker volumes made by Windows: AES-XTS (Windows 10 and 11), AES-CBC, and AES-CBC with the older Elephant
  diffuser. Each opened read-only with its recovery key, which is stored nowhere. Two fixes: opening no longer waits for ever for
  the system's device manager, and a mistyped recovery key now says "That key does not open it." instead of "BitLocker could not
  be opened here".
- Changed: a new installation now starts with the Native desktop (the owner's decision, 2026-11-22). Chromium and Lite stay
  in Settings › System health › Desktop engine; if Native does not start, Chromium is used. A computer updated from 1.6.1
  keeps the desktop it had.
- Fixed: the title bars check (std-titlebars-check.yml) passes: Chrome is started without --enable-automation, whose bar on
  the runner moved the desktop page 56 px down so the test's presses missed (38/38 and 22/22 now).
- Changed: the plan (docs/plan-1.6.2.md Part 31): zstd compression for the system's images, measured against today's xz
  in QEMU and on the owner's two computers before anything changes; the kernel learns to read zstd first.
- Changed: a Library game's save record may now be up to 6 MB (it was 256 KB), so a game with a large world, such as Ember
  Reach's shared galaxy, can keep it in a few records. Saves stay per package, game and account, mirrored and backed up as
  before. The desktop tells a game its limit when it starts, so a game made for this works on older versions too.
- New: Flatpak apps that Rudolf OS installs may now show their progress on their taskbar buttons. Each one gets a single extra
  permission, set by Rudolf OS, to say its progress to the desktop, and nothing else. Apps installed earlier get it at the next
  Update all. (Chromium-based browsers and most Electron apps today send their progress only on Ubuntu's old Unity desktop with
  its library inside the app. Rudolf OS cannot provide either, so they still show none; Firefox already does. See
  docs/plan-1.6.2.md Part 25b.)
- New: on the Chromium desktop, an app's own title bar and buttons work as on Native (docs/plan-1.6.2.md Part 29). Dragging an
  app's own title bar or edges (Discord, Steam, VS Code, GTK apps with a header bar) moves and sizes it with Rudolf's frame
  following, the same way and with the same limits as on Native; its own maximize button and a double-click on its bar maximize
  and restore it, and its own minimize button minimizes it, as Rudolf's title bar does. The app's Move and Size from the keyboard
  work too. Before, these did nothing on Chromium.
- Changed: the Standard desktop is now called Chromium (it is the same desktop: the desktop page in Rudolf's Chromium), and
  Settings › System health › Desktop engine lists the three as Native, Chromium, Lite. A computer on Standard stays on it and
  shows it as Chromium; nothing saved changes. Help, System health, the self-test, the sign-in's messages and rudolf-fetch say
  Chromium too.
- Fixed: the Several monitors check failed on every run although its tests passed: monbeh_t.js named a picture
  "cmp.lock:cover2.diff.png", and GitHub's upload of the pictures refuses a ':' in a file name. Nothing in Rudolf OS changed.
- Fixed: the Lite engine check's apps' own title bars test (csd161_t.sh, 7) failed whenever it ran after 18:00 UTC: with no
  theme chosen the native desktop turns dark at night, and the window's edge is then the dark theme's, as it should be.
  The test now chooses the light theme. Nothing in Rudolf OS changed.
- Safer: no script from another site ever runs in the desktop's page or an app window, which hold the key to the system's own
  service. Lua (Command Prompt, BlockLua Builder, Blitzen) always uses Rudolf's own copy of its runtime, never one downloaded from
  a website, and the page now has a security policy that refuses any other site's script. Flash content plays in a sealed-off frame
  of its own: the Flash Player app, and Oracle's pages for Flash files.
- Fixed: closing Steam's window left Steam running out of sight (it goes to a tray icon, and Rudolf OS has no tray), using memory
  until it was force quit. When its last window is closed, and no game of it is running, Steam is now asked to quit as it quits
  itself, and ended if it has not after 30 s; signing out also asks it to quit first (docs/plan-1.6.2.md Part 14, found on the
  owner's Vivobook). Task Manager's Force quit is unchanged.
- Faster: on the native desktop a Linux app such as Steam is started as soon as Rudolf knows it, instead of after every list of
  apps (the Library's, the Linux apps', Debian's) one after another and the Start menu's pictures, which took about 10 seconds on a
  slow laptop; the list of installed Linux apps is kept and given again at once until an app is installed, updated or removed; and
  the desktop's icons and Start menu no longer wait minutes for Linux apps' pictures that cannot be had.
- New: Linux apps' progress on their taskbar buttons (docs/plan-1.6.2.md Part 25b). A Linux app with a download or other work in
  progress shows it on its taskbar button while its window is minimized (on Chromium: while another window or the desktop is in
  front), with the same fill as Rudolf's own windows and the same Display Properties › Taskbar › Progress colour, on Chromium and
  on the native desktop alike. Apps that say it with the Unity launcher signal (Chromium-based and Electron apps, and others) are
  heard by your account's own portal on your account's own session bus; Firefox's own progress on its window (the XApp hint) is
  read from the window itself. Only your own apps, and a Flatpak app only if it may talk to com.canonical.Unity and only for its
  own desktop file. A percentage only: the creeping fill stays for Rudolf's own work.
- Fixed: the Blitzen knows check's "⚡ Why?" test (bzwhy57_t.js, 4) failed at some times of day: when the search, which
  reads the log lines with their times, found two pieces of one document's section, both had the same name, and the test
  took the one kept for the one unticked. It now unticks a row by its place and looks for that row's text. Blitzen leaves
  out what is unticked, as it did; nothing in Rudolf OS changed.
- Fixed: Oracle's status line kept saying "Goes To: <address>" after the mouse left one of Oracle's own pages (its home
  page, the reader) for the rest of the desktop or Oracle's own bar: Chromium does not tell such a page that the mouse
  left it, so the desktop now ends it itself when the mouse arrives on its own page.
- New: Rudolf's title bar on the Chromium desktop's windows from outside the page (docs/plan-1.6.2.md Part 29, the owner, 2026-11-21): Linux
  apps, the encrypted Oracle and Oracle's Tor windows get the same title bar, buttons, edges and window menu as Rudolf's own windows
  (and as Native's frames), in the title-bar style and colour chosen in Display Properties. Drag the title bar to move them, any edge
  or corner to size them; maximize and restore, minimize (the taskbar button brings them back), close (the app is asked, as by its
  own close button), Always on top and the workspaces from the window's menu. A click on the desktop or another window puts the app
  behind it, its window keeping its place with the app's name ("Click to show it"). Full-screen videos and games keep the whole
  screen with no frame; dialogs open in the middle of their window. Chromium-based windows (the encrypted Oracle, Tor windows,
  Chromium-based browsers) leave their own frame off; apps that always draw their own (Steam, Discord) show both, as on Native.
- Fixed: on the Native desktop, Task Manager could come up as an empty window for several seconds (or not at all) while the desktop
  was busy, for example while Steam was starting: its page waited for the desktop's hidden background page. Task Manager now has a
  page of its own and comes up at once (docs/plan-1.6.2.md Part 14, found on the owner's Vivobook).
- New: two-player games from the Rudolf OS Library on your home network (docs/plan-1.6.2.md Part 30; Ember Reach 0.5.2's
  duels). Press Host on this network in the game, and Rudolf OS runs a small relay on this computer while you play,
  and announces it on the network; on the other computer Find games lists it, and the two games meet through it.
  Nothing goes over the internet. The relay runs as your account's own user (never as root), answers only the local
  network, and the firewall opens its port to the home network only (never on a cellular connection) and only while a
  game is hosted. It stops when the duel ends, or within a minute if no game connects.
- New: Bring your files (docs/plan-1.6.2.md Part 27). Installing Rudolf OS on a disk that holds another system now looks at it
  first, read-only: Windows (each person's Documents, Pictures, Music, Videos, Desktop and Downloads, OneDrive's folders too),
  Linux (/home and its own folder names) and macOS (said: Rudolf OS cannot read a Mac's disk, and how to copy the files on the
  Mac first), each folder with its size. Keep them (the default), choose which, or erase without keeping (said with the size
  that is lost). Kept files are copied onto a USB drive and every one is read back and checked (SHA-256) before anything is
  erased; a drive that fills up is followed by another; a copy that fails or is cancelled erases nothing, and the installer
  itself refuses the disk until the copy (or the choice to erase) is made. A BitLocker disk asks for its recovery key (it is
  opened read-only and the key is never kept); a Windows that was hibernated or not shut down fully is read read-only and
  said. After the first sign-in Rudolf OS offers to bring them in (Settings › Update and recovery › Bring in files from the
  old computer): the old Documents into Documents and so on, into your own encrypted folder, names that clash kept side by
  side, each file checked again and then by the antivirus. The copy on the drive is left as it is.

## 1.6.1 (2026-11-22, release 2026112201)
- Fixed: on Standard, with "Keep my websites encrypted with my account" on, Oracle would not open ("Oracle needs
  Rudolf's Chromium with its shell, which this computer does not have"): the list it starts from was only made on Native.
- New: File Explorer to the desktop (docs/plan-1.6.1.md Part 28, the owner, 2026-11-21): items dragged from a File Explorer window
  (one, or several chosen with the selection box, Ctrl or Shift) and dropped on the desktop go into your Desktop folder, as a drop on
  a File Explorer window would put them there: from C: moved (copied with Ctrl), from a USB drive, the Games folder or a folder of
  this computer by File Explorer's checked transfer with its progress window (a read-only place's files copied), names that clash
  named as File Explorer names them (NAME - COPY.EXT). The icons appear where they were dropped (the first in the cell under the
  pointer, the others next to it) and keep that place. Dropped on a desktop folder's icon they go into that folder, on the Trash
  into the Trash. After Cut or Copy in File Explorer (its menu, the toolbar, Ctrl+X/C), the desktop's right-click menu has Paste
  (greyed while nothing is cut or copied), and Ctrl+V on the desktop pastes too: the icons where the menu was opened; Cut moves
  and empties the clipboard, Copy copies and keeps it. A desktop folder's menu has Paste into folder, a desktop file's Cut and
  Copy (one clipboard: Paste in File Explorer takes them). On Standard, Lite and Native alike: on Native the shell takes the
  drop from the Explorer window, whose page does the transfer, and gives the icons their places; its menus' Paste, Cut, Copy and
  Paste into folder are the page's. Fixed on Native: a click on the desktop gives it the keyboard, as on Standard (Ctrl+V,
  Delete and F2 on the desktop went to the window in front before).
- Security: Blitzen never shows or sends a private key, a token or one of this computer's secrets, whoever asks or
  however (social engineering, a page, file, mail or log that tells it to, a key split up, spelled out, encoded or in a code
  block). rudolfd hides them in what Blitzen is given and in what it writes, before any of it is shown, spoken, kept or
  copied ("[hidden: a private key]"), refuses an action that would send one even after Allow, and keeps Developer mode
  from reading key files. A password or a code is sent only after you allow it in the desktop's own prompt, which only
  your own click can answer. A program Blitzen runs sees only its own folder, with no network. Each attempt is in System
  health › Security.
- Security: code Blitzen writes can no longer act with the desktop's rights. JavaScript and Lua it writes run in a sandbox
  with no access to the desktop's page, its storage, rudolfd or the network (before, a program "checked by running it" could read
  the desktop's page and use the system's API: something Blitzen read, a web page or a file, could have made it write one). Lua
  runs on a copy of your own files: a check throws the copy away; ▶ Run asks, in the desktop's own dialog, before keeping what it
  changed, listing each file, and only in your own folder. An HTML answer's preview loads nothing from anywhere.
- Security: in Blitzen's answers, only the pages its web search read and Rudolf OS's own documents open with a click; any other
  address is shown whole and opens only after "Open this address?", which shows its site and what it would send.
- Security: what "Learn from what I do" keeps (what you did, your notes for Blitzen, the setting itself) is kept only in your
  account's own encrypted folder, only while you are signed in, never for another account; what 1.6.0 kept outside it is moved in.
  Blitzen's model engine no longer can save a conversation to the disk.
- Security: Developer mode: every command Blitzen proposes for your test computer is shown whole before it is sent, with what is
  risky in it said in plain words; one command at a time; one carrying a password, token or key is never sent. A workflow to start
  shows its file, and a pull request its whole change, before Allow.
- New: a minimized window's taskbar button shows the work it is doing: the button fills from its left edge to its right, a few
  pixels inside its edge and behind its picture and title, as a progress bar (a download, a page loading in Oracle, a copy or move
  in File Explorer, a drive's copy, Extract here, an installation or update, printing, a text message being sent, and any progress
  bar in the window). Work with no percentage creeps towards the end and completes when it is done; the fill fades away then, and
  restoring the window hides it. Green as it comes: Display Properties › Taskbar › Progress colour has Blue, Orange, Purple, Red,
  the accent colour and any colour. The same on Standard, Native and Lite.
- Fixed: Find printers finds network printers with the firewall on (found on a Vivobook: it listed none). It now asks
  the network as other computers do (multicast DNS from its own port, 5353), and the firewall lets in only those
  answers, from the local network and never on a cellular connection; nothing else is opened. Printers that answer
  only to the computer that asked are found too.
- Changed: Settings' pages are built from one list of additions each, in the same order as before, instead of a
  function wrapped up to 15 times. They look and work as they did; a section that fails no longer stops the sections
  after it from being shown (the failure is written to the console).
- For the phone build to come (2.0): the groundwork of its home screen's three panels: on a build marked as the mobile
  build, the three workspaces are panels shown full screen, switched with a swipe to the left or right on the desktop or
  a title bar, on Standard and Native alike. Nothing changes on computers.
- Printing: a print queue for the whole computer. Linux apps print too (LibreOffice, GTK and Qt apps, lp in Debian and
  Flatpak apps: through the queue, as on any Linux), and Settings › Devices › Print queue shows what is printing, with
  Cancel for your own documents; another account's are listed without their names and cannot be cancelled by you.
  Printers that take only pictures of the pages get them from the queue too. USB printers' devices belong to the queue
  alone, and an IPP over USB printer can be reached only through it.
- Native: an app's window loads the desktop page without 11 modules no app of its own uses (WordPro's additions, Notey for
  the office apps, the Wi-Fi panel, the computer check, the SNES core's loader, the weather, Settings' search and a few
  more); each is read the moment something of it is needed. Settings, Task Manager, Oracle, the App Store, Blitzen and
  the games and office apps that use them keep the whole page, as Standard and Lite do. Measured: no difference in memory
  that can be told from the noise (about 1 MB at most).
- Native: each app's window uses about 10 MB less memory. A window no longer makes the pictures of the start menu, the
  desktop's icons and the taskbar for itself (the native desktop draws those), nor the taskbar's pinned buttons or the
  dynamic background's moving parts under the app, and it no longer gives the desktop its list of apps again when it opens
  if the list is unchanged. On the test computer, five app windows and the hidden page: 483 MB instead of 531 MB.
- Native: the window's menu of an app that draws its own title bar says whether it can use Rudolf's instead. For apps
  whose own bar holds only the title and the three buttons, "Title bar: Rudolf's" cuts their own bar away and frames them
  as any other window, remembered for each account and app; for others the menu says Rudolf's would hide their menus and
  buttons.
- Native: one title bar for apps that draw their own. Discord, Steam, Claude, VS Code and other Electron and Chromium apps,
  and GTK 3 and 4 apps with a header bar, no longer get Rudolf's title bar above their own: their window keeps Rudolf's edge,
  round corners and resize edges, and their own bar does the rest, as on Standard. Moving them by their bar, resizing them
  from any edge or corner, their maximize, restore and minimize buttons, a double-click on their bar, the keyboard's Move
  and Size from their window menu, and a right-click on a GTK header bar (the window's menu) all work, with the same limits
  and transitions as Rudolf's own title bar. GTK's invisible shadow margins are cut away. Every other window keeps Rudolf's
  title bar as before.
- New (docs/plan-1.6.1.md Part 19): game mode does more, on Standard and Native alike. While a game is full screen the
  processor is asked for its full speed (AMD's amd_pstate and Intel's intel_pstate; not with battery saver), and behind a
  Linux game the desktop's own work waits (its processor time lowered, its animations stopped); notifications are held and
  one says how many came after, as before. Everything goes back as it was when the game leaves full screen or ends, a crash
  included. Games that ask for Feral's GameMode (gamemoderun, Steam's launch option, Flatpak games through the portal) get
  the processor's speed, and nothing else. Settings › System health › Memory › Game mode turns it all off and on.
- Apps that can use the system's title bar are asked to, once: the first time Rudolf OS starts Chromium, Brave, Edge, Vivaldi,
  Chrome or ungoogled Chromium from Flathub, Debian's Chromium, VS Code or VSCodium, it turns on their "use the system title
  bar" setting, so they get Rudolf's title bar with nothing lost. Only when you have not chosen otherwise in the app; your
  other settings are kept.
- Native: idle windows give their memory back. Notepad or File Explorer minimized, or hidden behind another window, for a
  while (Settings › System › Idle windows: on by default on computers with under 6 GB of memory, after 10 minutes) is closed
  behind the scenes and comes back where it was when you show it: its files, tabs, folder, the scroll and the window's size
  and place. Never with unsaved changes, a dialog, sound or video playing, a call, a download or a transfer; Oracle and Linux,
  Debian, Flatpak and Wine apps are never touched. Task Manager shows such a window as "Resting (no memory used)".
- New: Oracle blocks ads and trackers. A shield 🛡 in the address box says how many were blocked on the page; its menu
  turns blocking off (or on) for that site and can note a broken site in System health. Settings › Privacy › Ads and
  trackers in Oracle: on (the default) or off, the sites it is off for, and sites of your own to block. Private and Tor
  windows always block. It uses Rudolf OS's own list of well-known ad and tracking services, checked on this computer:
  nothing about the pages you visit is sent anywhere. On Standard, Native and Lite.
- The desktop page is 870 KB smaller: the Quake engine and the Galaxy Map's universe are files of their own, read only when
  Quake or the Galaxy Map opens (every window of the native desktop, and Standard's page, parsed them before). Each window
  of the native desktop uses about 5 MB less memory.
- Native: the shell's hidden pages are one. The desktop's service page, the portal's page (a Linux or Flatpak app's
  questions, file dialogs and links) and the start-up page (the notice after an update) were three pages each loading the
  whole desktop; now one page does what each did. The quick settings' switches, Do not disturb and Clear all, pinning,
  muting from the taskbar, the desktop's menus, renaming, dropping onto the Trash, files dropped from Linux apps and the
  start menu's search are done by that page at once, instead of a page of the whole desktop loaded for each. Less memory
  (on the test computer 110 MB instead of 170 MB with no window open, and no 100 MB peak for each switch).
- Security: signing in and out with your files on the disk (the encrypted folder opened with your key, your Oracle
  folder, Linux apps' folders, your account's own Linux user's session) and opening the encrypted folder of
  Settings › Security (and preparing the drive for it) are done by the drives helper as root, no longer
  by rudolfd, which reads every request of the desktop: the key goes to it on a pipe, never as an argument, and the
  account is checked again there (a removed account is refused). Nothing changes on screen.
- Security: the accounts' own Linux users (made and removed with the accounts, written into the system's user list,
  their folders given to them) and Settings › Privacy › Saved passwords for apps are handled by a helper of their
  own, no longer by rudolfd; it is asked only when an account comes or goes. Nothing changes on screen.
- Security: restart, shut down, sleep, the power settings, brightness, Task Manager's "Clear cache" and the desktop's
  priority, and setting the clock are done by a power helper of its own, no longer by rudolfd. Nothing changes on screen.
- Security: Wi-Fi (scan, join, forget, the radios and bands, the country, the adapter), an address by DHCP or a fixed
  one and the name server, the firewall, the hotspot and metered connections are handled by a network helper of its
  own, no longer by rudolfd; a network's password reaches it on its standard input only. Nothing changes on screen.
- Security: Bluetooth (turning it on and off, searching, pairing, connecting, forgetting, the pairing question) and
  Thunderbolt and USB4 devices (approving, not approving, forgetting) are handled by a devices helper of its own, no
  longer by rudolfd. Nothing changes on screen.
- Security: Task Manager's End process and End process tree, and reading the kernel's messages (System health, the
  crashes list), are handled by two small helpers of their own, no longer by rudolfd. Nothing changes on screen.
- Security: the display's settings (the graphics path, the desktop's shell, resolution and frame rate, the keyboard's
  layout, restarting the display or the desktop's browser) and sound (the volume, the microphone, the echo canceller,
  the sound card) are handled by helpers of their own, no longer by rudolfd. Nothing changes on screen.
- Security: rudolfd can be confined (off by default until a beta has run with it: /persist/etc/rudolf-confine, or
  rudolf.confine= at the start-up, off, log or on). All of rudolfd loses the system calls and capabilities nothing it
  starts needs; each request that starts no program is put in a narrow confinement of its own (only rudolfd's own
  system calls, writing only in rudolfd's folders through Landlock, which the kernel now has, fewer capabilities);
  each of rudolf-rootd's helpers gets only its own capabilities; and the API answers each window only what its code
  asks for (the native shell, the page). Refusals are said in System health.
- New: a ZIP larger than 1.5 MB in Downloads (kept on the disk) opens in Archive Manager, which lists what is inside it
  (names, sizes, folders; the first 3,000 shown) without loading it, with Extract here; File Explorer's Open with offers
  Archive Manager for it too. Extract here (there, or in File Explorer) unpacks it next to the ZIP with a progress window
  (the file, n of N, the bytes, Cancel): a folder named after the ZIP, its sub-folders as in the ZIP, each file kept on the
  disk and checked by the antivirus (one quarantined or blocked is said so). The ZIP is unpacked as the desktop user, never
  as root; one with entries that point outside it ("..", an absolute path) is refused, and links in it are left out.
- Changed: files kept on the disk can now be in sub-folders of Downloads, where they stay (before, they were moved back to
  the top of Downloads); only those at the top are renamed on the disk when renamed. Deleting them, the Trash and
  Downloads' own files work as before.
- New: reader mode in Oracle. On a page with an article (a news story, a blog post, a recipe) a 📖 button shows in the
  address box; it, F9 (also inside a website) or ☰ › Reader mode shows the article alone: its title, author and text, its
  pictures and links, in Rudolf's reading style, with A− A+, the width, the font (serif, sans, OpenDyslexic), light, sepia
  or dark (dark with Rudolf's dark theme), 🔊 Read aloud in Rudolf's own voice (the sentence being read highlighted) and
  🖨 Print (the article alone). ✕ Exit reader or F9 gives the page back as it was. Nothing of the website runs in reader
  mode. Also for .HTM files on C:. On Standard, Native and Lite. It uses Mozilla's Readability (Apache License 2.0).
- Fixed: the release build no longer stops when linux-firmware updates a file: it takes linux-firmware at the commit the firmware list was made from (the list's new "R" line), and a check runs that fetch on every change to the list.
- Changed: Oracle › ☰ › Reopen my tabs next time now brings back every Oracle window you had, the tabs asleep (💤, loaded
  when clicked) except the one in front, so Oracle starts quickly. After Oracle or the desktop ended unexpectedly, the next
  Oracle window offers "Restore your tabs?" once, even with the setting off. Your tabs are kept in your own encrypted home
  folder (locked when you sign out), no longer in the desktop's settings. Never for private or Tor windows, or Guest.
- Changed: Native uses less memory: each window's page frees its caches and collects garbage sooner (a limit that
  follows the computer's memory, checked every 5 s instead of 15), and the pages the desktop opens by itself at
  start-up wait until the others have started, so their memory peaks no longer come all at once.
- Fixed: Emu's "Open a file…" refused a ZIP or disc over 512 MB ("copy it in Files instead"). A ZIP or a disc image
  (.chd, .cdi, .gdi, .cue, .pbp, N64) chosen there is now added to the game library (a ZIP is unpacked) and the game
  added starts; nothing that large is read into the page. A 7-Zip file is refused with a reason.
- Changed: the most a "choose a file" window takes into an app at once follows the computer's memory: about a sixth
  of it (no more than 40% of what is free at that moment, and never over 2 GB) instead of 512 MB for every computer. The
  Vivobook (3.3 GB) keeps about 512 MB; 8 GB about 1.2 GB; 16 GB and more 2 GB. The message says why a file is too large.
- New: File Explorer moves files by dragging them from one window to another, between Rudolf OS's own folders, a
  plugged-in drive and the Games (Emu library) folder, either way: dropped on a window's list they go into the folder it
  shows, dropped on a folder into that folder, and what will take them is highlighted. A drag moves; Ctrl+drag copies
  (the pointer shows which). Cut, Copy and Paste in the right-click menu work the same between windows and drives. A
  move between Rudolf OS and a drive is a copy that is checked first; the originals go only once everything arrived, and
  one that is cancelled or fails leaves them where they were.
- New: a selection box in File Explorer: press on an empty spot of the list and drag over the files to select them
  (Ctrl or Shift adds to what is selected); then drag them, or right-click them. A drive's files can now be selected
  with Shift+click too, and have a right-click menu (Cut, Copy, Paste, Delete, Copy into Rudolf OS, Properties).
- New: a window shows a transfer's progress: the file, how many of how many, the bytes, the time left, and Cancel. It
  closes by itself when done and stays to say what went wrong if something did.
- Fixed: copying a large download kept on the disk (Copy and Paste in Downloads) made a 99-byte "- COPY" that did not
  open. The copy is now a file of its own on the disk; copies made like that before are mended when Downloads is opened
  (kept, never deleted).
- Fixed: File Explorer's Properties window showed only an icon.
- New: Oracle's status line (bottom left, where it says "Done") shows where a link goes while the mouse is over it:
  "Goes To: <address>". It covers links, image-map areas, a form's submit button and links in ads and other frames, on
  websites and Oracle's own pages; then the status line goes back to what it said. On Standard, Native and Lite.
- New: find in page in Oracle. Ctrl+F (or F3, Ctrl+G, or ☰ › Find in page…) opens a bar under the bookmarks bar: type
  and the matches are highlighted, "3 of 17" says where you are, Enter (or ▼, F3) goes to the next and Shift+Enter (or ▲,
  Shift+F3) to the previous one, round at the ends; Match case; Escape or ✕ closes it. Ctrl+F inside a website opens
  Oracle's bar, as in Chrome, even on sites that use Ctrl+F themselves. Text selected on the page fills the box, and the
  bar belongs to its tab. On websites, Oracle's own pages and files, on Standard, Native and Lite.
- Fixed: after a click into a website in Oracle, Ctrl+F and Ctrl+L gave the bar or the address box the look of having the
  keyboard while what was typed still went to the website.
- New: Oracle's Downloads page shows a progress bar for a file that is arriving (how much so far and how fast, and with
  a known size the percentage and the time left) and one being checked. Each download has Remove beside Open: a file in
  Downloads goes to the Trash with it; otherwise the notification "File removed from list: Not in Downloads. Ask Blitzen
  if you need help finding this file." has a "⚡ Ask Blitzen" button. Blitzen reads the download's record, the Trash and
  where files of that name are, and says whether the file was moved, put in the Trash, deleted or never downloaded.
- New: reopen a closed tab in Oracle. Ctrl+Shift+T (also inside a website) or ☰ › Reopen closed tab brings back the last
  tab you closed, at its place and with its back and forward pages; again, the one before. ☰ › Recently closed… lists the
  last 25; a closed window is one entry that brings its tabs back in a window of their own. The list is kept in memory
  only, never written anywhere: it is forgotten when Oracle's last window closes and when you sign out. Private and Tor
  windows keep their own list, which goes with the window. On Standard, Native and Lite.
- Fixed: Make a Rudolf OS USB stick on an older Rudolf OS stick said "/dev/sdb is in use (mounted at
  /run/rudolf/stkinfo-sdb/i). Unmount it first." Settings' look at what such a stick holds left its image mounted
  when the stick had no third partition. It now always unmounts, never looks while a stick is being made, and Make the
  stick unmounts a look left behind by 1.6.0.
- Fixed: Make a Rudolf OS USB stick with "The latest from the update address" stopped at once with "use POST", and so did
  Settings › System update › Check this address: the page asked rudolfd's address check the wrong way (a GET where it
  takes only a POST). Its test's stand-in now refuses a GET as rudolfd does.
- New: the start-up's time from power-on. System health › Last starts › "Where the time went" now begins with the time
  before Linux starts: the computer's firmware, the boot loader and the kernel's unpacking (from the firmware's own
  record, ACPI's FPDT, and the processor's counter), and ends with the whole from power-on to the desktop's answer. The
  health log's "the desktop was ready" line adds the time from power-on, and counts an installed computer's handover.
- New: Emu plays Nintendo 64 and Sega Dreamcast games, in native emulators that run on the graphics card, full
  screen: Rosalie's Mupen GUI (Mupen64Plus) and Flycast, free emulators downloaded once from Flathub the first time a
  game of theirs is played. Add games takes .z64, .n64 and .v64 games, and Dreamcast discs as .cdi or .chd files or as
  a .gdi with its track files (each such disc gets a folder of its own); the library has Nintendo 64 and Dreamcast
  tabs. A plugged-in controller works in both (they set it up themselves); Super+Esc comes back to the desktop.
- New: Emu plays Sega Genesis / Mega Drive and PlayStation games, in Emu itself: ClownMDEmu and PCSX-ReARMed as
  WebAssembly (in Emu's player package, 1.1.0, from the Rudolf OS Library). Add games takes Genesis games (.md, .gen,
  .smd, and a .bin that says SEGA in its header) and PlayStation discs as a .cue with its track files (a folder of its
  own, as a Dreamcast .gdi), a .chd (a GD-ROM .chd stays a Dreamcast disc) or a .pbp; a PlayStation BIOS file
  (scph*.bin) goes in PS1/BIOS and is used when it is there (without one, the PlayStation's own built-in replacement
  starts most games). A disc is read from the library as the game asks for it, not loaded whole. The library has
  Genesis and PlayStation tabs. Battery memory and the PlayStation's memory card 1 save by themselves; save states
  as for the other consoles.
- New: each console in Emu has its own buttons on the keyboard, a controller and the touchscreen: the Genesis's A B C,
  X Y Z and Mode; the PlayStation's ✕ ○ □ △, L1 L2 R1 R2, L3 R3 and the DualShock's two analog sticks (a controller's
  sticks, or J I K L for the left one). Controls lists each console's own.
- New: two-step sign-in with an authenticator app (docs/plan-1.6.1.md Part 17, the codes; security keys that also protect your files come later). User Settings › Sign-in options › Authenticator app: set it up with the setup key in an app such as Google or Microsoft Authenticator, Aegis or 2FAS; then signing in and unlocking ask for the app's 6-digit code after the password, on Standard and on the native desktop. A code works once; after 5 wrong attempts there is a wait (30 seconds, doubling up to 15 minutes). Security Settings › Two-step sign-in: an administrator can require it for administrators or for every account.
- New: each other's builds (docs/plan-1.6.1.md Part 16). Settings › Update and recovery › Update address: Check this address says whether it answers, whether its releases are complete, and whose key signs them: updates install only from this computer's key; another person's build can still go on a USB stick. Only an administrator can change the address. Get beta versions switches the address that is set between its /stable and /beta. Make a USB stick can put the update address's latest release on a stick, checked first (another person's build only after a warning). Recovery mode is always the official Rudolf OS: it is kept at the newest official stable release, and every stick gets it.
- Planned (docs/plan-1.6.1.md Part 15): one title bar for apps that draw their own (Discord, Steam, Claude, Chromium-based browsers) on Native: the app's own setting for the system title bar where it has one; otherwise its own bar alone, with moving, resizing and maximizing from it; Rudolf's instead by choice for apps whose bar loses nothing when cut.
- Tests: the kernel tuning measured in QEMU (kernel-tuning.yml, nothing published): test kernels and base layers started in turn on one machine; the start-up's steps, wake-up latency and the page's input-to-frame time under load, memory with tabs, a game and a call at once on 3.3 GB, the power settings' fallback, the start on each kind of virtual hardware, and two builds of the kernel compared.
- Tests: the checks that test the newest beta's own Chromium on GitHub's runners run again (the Oracle file check, the
  Tor window keys, Oracle on Native and Standard with the beta's Chromium, Blitzen knows, App links, Dark pages video):
  the beta's Chromium carries its own glibc at /opt/chromium/glibc, so it is now linked there before it starts
  (iso/qt/host/betachrome.sh); before, it stopped with "required file not found" (docs/plan-1.6.1.md Part 21).
- Faster start-up: the kernel is packed with zstd instead of xz (0.6 s less before it starts, in QEMU; about twice that on an installed computer, which starts two kernels), and the wired network cards' drivers are modules loaded after the start.
- New: Settings › System health › Last starts › Where the time went: each step of the start-up and how long it took. The health log's "the desktop was ready N s" and Last starts now give the moment the desktop first answered (they were up to 4 s and 10 s late).
- New: Settings › System health › Power and battery › Processor energy preference, for AMD processors (amd_pstate): Tuned saves power on battery (balance_power) and gives a full-screen game full speed (performance); the kernel's own (passive) for comparison. As in 1.6.0 stays the default until it is measured on a laptop.
- Changed: the kernel's build stops when a feature Rudolf OS relies on is missing (75 options, each with who needs it: Flatpak's sandboxes, the Debian container and Wine, the desktop, security, reaching the system disk, power); FUSE, which the x86 kernel lacked, is added (Flatpak's document portal, AppImages).
- Fixed: on the Lite desktop, a game's "Save to a file" (Ember Reach's, for one) or any file picker in a game or on a
  website no longer freezes the computer. WebKit asked with a file dialog that went through Rudolf OS's own portal,
  which draws its dialog in the desktop page, while the desktop's window was held for that dialog: nothing could be
  clicked or typed, Task Manager opened behind it, and only the power button got out (the Vivobook, 2026-11-17). A
  save from the desktop page now goes to Downloads, as a website's download does, and a file picker (Load from a file,
  a site's upload in Oracle) is the desktop's own Open dialog. Should the Lite desktop itself ever ask the portal for a
  file dialog again, the portal answers "cancelled" at once instead.
- Fixed: smart cards were never seen (1.6.0). OpenSC's card module could not start, because pcsc-lite's client library
  (libpcsclite.so.1, which OpenSC loads itself) was missing from the system. So Settings › Smart cards always said no
  reader was plugged in, and Oracle never offered a card's certificates. It is in the system now. Found by the new
  virtual smart card test (docs/plan-1.6.1.md Part 21).
- Tests: a virtual PIV smart card with a test CA made by the test (iso/qt/host/vpiv.py). On the host it uses vsmartcard's
  virtual reader, OpenSC, the smartcard script and NSS. In QEMU it uses the newest beta's own reader stack, through
  QEMU's USB CCID reader: the reader plugged in, Settings › Smart cards, Oracle signing in to a test site with Chromium's
  certificate picker and PIN box, a Tor window without the card, the screen locked when the card is taken out
  (smartcard-qemu-check.yml; nothing is published).
- New: User Settings › Sign-in options › Authenticator app shows the setup link as a QR code beside the setup key, so
  a phone's authenticator app adds the account with its camera (an encoder of Rudolf OS's own; dark on white with its
  margin in every theme). On Standard, Native and Lite.
- New: security keys that protect your files (User Settings › Sign-in options › Security keys). Rudolf OS reads FIDO2
  keys itself on Standard, Native and Lite: after your password, touch one of your keys. Add two (one as a spare) and
  "Require a security key": then a copy of your disk opens nothing without your password and one of your keys together.
  Old security keys checked by the sign-in screen only are moved over when you add your keys again. What to do if keys
  are lost: docs/security-keys.md.
- Security: Standard's websites (and Native's Oracle) in the shared browser profile, with "Keep my websites encrypted
  with my account" off, are now encrypted with a key kept in the computer's security chip (TPM 2.0) and tied to its
  Secure Boot, in place of the browser's built-in key: the drive taken out of the computer, or another system started on
  it, cannot read the sign-ins, saved site passwords and cards. Without a TPM, as before. Turning Secure Boot off or on
  makes a new key once: websites ask you to sign in again. Settings › Oracle › Website data says which way it is kept.
- Lite: the desktop's menus and windows now open over Oracle's tabs instead of behind their pages. While something covers
  part of a tab, a still picture of the page is shown there (taken again every 2 seconds); the page itself goes on running
  and is back as soon as nothing covers it.
- Lite: with the graphics card set to "Use it for games and Linux apps" (the default), Oracle's tabs are now drawn by the
  graphics card while the desktop itself stays drawn by the processor, for smoother scrolling, games and videos in tabs.

- New (docs/plan-1.6.1.md Part 19): NVIDIA's own graphics driver, by choice, for GeForce 16 and newer: Settings › Display ›
  Graphics driver, "Open (NVK)" (the default) or "NVIDIA's driver" (NVIDIA's open kernel modules and its OpenGL and Vulkan
  libraries, a signed system extension from Settings › Update and recovery › System extensions; its modules signed for
  Secure Boot like the kernel's own, checked by the kernel). If it cannot be used (a module refused, Xorg not starting, the
  desktop not coming up), the computer goes back to the open driver by itself and says so. Recovery mode always uses the
  open driver.
- Several monitors, the system's part (plan Part 1): every monitor plugged in, up to three, is lit side by side, the main one
  at the left, as Settings › Display › Displays arranged them for that set of monitors (kept per set); plugged in or out,
  they are arranged again within a second. Linux apps and games open on the main monitor. (rudolf-display --arrange and
  --monitors, screenctl arrange, rudolfd's screen/arrange; the software display still shows one monitor.)
- Several monitors on the desktop (plan Part 1), Standard and Native alike: each monitor shows one of the three workspaces,
  with the wallpaper and a taskbar of its own (the start button, the pinned apps, that workspace's windows, the workspaces
  and the clock); the main monitor keeps the tray, the desktop's icons and the Start menu. A window moved to another
  workspace moves to the monitor showing it, one dragged onto another monitor joins its workspace, and a maximised window
  fills its own monitor. A workspace's button on a monitor's taskbar shows it there. A monitor unplugged: its windows stay
  in their workspace and none is left off the screen. Settings › Display › Displays lists the displays and which
  workspace each shows, and makes another the main one. The sign-in and lock screens cover every monitor.

- Fixed (Part 19's follow-up): Settings › Display › Graphics driver offers NVIDIA's driver before its extension is
  installed (the list of GeForce 16 and newer cards was not in the base yet), and only for Turing and newer cards; NVIDIA's
  extension builds (glibc's librt.so.1 was missing).

- Fixed (Part 19's follow-up): game mode puts everything back by itself after a game crashes, also when nothing asks
  again (its watcher is a process of its own).

- Fixed (Part 19's follow-up): a system extension with kernel modules or firmware (NVIDIA's driver) has them laid over
  the system again; on Rudolf OS /lib is /usr/lib, and those were taken after /usr's own overlay, one overlay too many.

## 1.6.0 (2026-11-20, release 2026112014)
- Oracle's website data can be kept encrypted with your account: Settings › Oracle › "Keep my websites encrypted with my account". On, Oracle's sign-ins, site data, cache and saved site passwords go in a folder of the account's own, encrypted with the same key as its home folder and locked when it signs out. On by default on Native and Lite; off by default on Standard (Settings says plainly that off means not encrypted), where turning it on opens Oracle in a Chromium window of its own over the desktop, as Browse with Tor's windows are, using a little more memory while it is open. The choice is kept inside the account's encrypted folder, so it cannot be changed with the drive alone, and turning it off asks for the account's password. Only for accounts whose files are on the disk. The first time, the account's websites ask to sign in again, and their old unencrypted copy is removed. Tests: oraacct60_t.js 18-34, homeapi_t.sh 15a-15j.
- Fixed: Settings › Volume Controls was empty for an account whose settings were saved before 1.6.0 (they had only the first ten sound categories, which replaced the whole list at sign-in). Every sound category is now filled in with its default, and the account's own choices are kept. Test: iso/qt/shell2/sounds60_t.js.
- Make a stick takes USB sticks and memory cards of 1.8 GB or more (was 2 GB), so a "2 GB" stick a little short of it can be used. The room the system actually needs is still checked before anything is erased.
- The native desktop clears Oracle's websites as Chromium mode does: an account deleted in Settings has its websites cleared by Oracle (at once when Oracle is open, otherwise when it next starts), and signing out closes Oracle as it closes every other window, after saving its tabs for "Reopen my tabs next time" and clearing Guest's websites. Before, these happened only when done from Oracle's own page, and Oracle stayed open after signing out. Test: iso/qt/shell2/oraacct60_t.js 12–17.
- A USB stick made from another build of Rudolf OS (its update address, or a computer running it) now starts the official recovery system in Recovery mode: Make a stick puts the official Recovery mode start-up file (recovery.efi) of the official recovery system's release on it, from that release's boot image (its checksum and Rudolf OS's Secure Boot signature checked; kept for the next stick), and adds the boot menu's Recovery mode entry when the build has none. The build's own start is left as it is. Offline with none kept, the stick keeps the build's own and says so. With Secure Boot on, the official file starts where the computer trusts Rudolf OS's key. Test: iso/qt/host/recefi60_t.sh.
- Changed: the window transitions (LitePoint) are longer: opening 240 ms (corner to corner, was 200; side to side, was 220), minimizing and closing 240 ms (were 200), maximizing and restoring 200 ms (were 180); the start menu 200 ms opening (was 160) and 160 ms folding back (was 140); the taskbar's pop-ups and right-click menus 160 ms (were 140 and 120); a window's taskbar button 120 ms (was 100).
- Changed: Oracle's websites (sign-ins and site data) belong to an account's ID, not its name, so a deleted account made again with the same name starts with none; Guest's are kept in memory only and forgotten when Guest signs out; a deleted account's are forgotten. Everyone signs in to websites again once (docs/plan-1.6.0.md Part 21), and is told so.
- New: Oracle › ☰ › Reopen my tabs next time: Oracle opens the tabs you had open when you last closed it.
- New: smart cards, such as the DoD Common Access Card (CAC) and PIV cards (docs/plan-1.6.0.md Part 20). Card readers work, and Oracle can sign in to websites with the card: it shows the card's certificates, then asks for the card's PIN (Rudolf OS never sees it). Settings › Security Settings › Smart cards shows the reader, the card and when its certificates expire; an administrator can install the DoD's certificates (downloaded from the DoD and checked against the DoD's root certificates first); and "Lock the screen when my card is taken out". Never in Tor windows. Linux programs (Debian) can use the card too.
- New: File Explorer › a drive › Copy to another drive… copies files and folders from one drive straight onto
  another (a USB stick, say), folders and all, with no limit on size or number, and nothing on the first drive
  changed. "Only personal files" leaves out Windows, programs, AppData and system files, for rescuing an old
  computer's documents, pictures and videos. When the drive fills up, plug in the next one and copy again: it carries
  on with the rest.
- New for developers (docs/plan-1.6.0.md Part 19): docs/DEVLINK.md, the development link's whole protocol, so any agent (Claude, another, or your own) can run commands on a Rudolf OS computer through its private repository; its reference client iso/systools/devlink.py (Python's standard library only: run, send, wait, screenshot, get, put a local file); docs/custom-builds.md 7: a development link for your own build.
- Oracle's loading line (docs/plan-1.6.0.md 17c): LitePoint's point of light moves left to right along the bottom of the bookmarks bar as a page loads, lighting the line behind it; it runs to the end and fades when the page is loaded, and fades where it stopped when a load fails. LitePoint's colour and brightness; Reduce motion: a plain line that fills.
- New: the Rudolf sounds (docs/plan-1.6.0.md 17d): a start-up chime and a shut-down chime of Rudolf OS's own, and a
  matching sound for each part of the desktop, as a new "Rudolf" style in every category of Settings › Volume Controls.
  Nine new categories, each with Classic, Retro, Candy, Minimal and Rudolf: signing out and locking, an update ready,
  warnings (the questions before something that cannot be undone), the battery low (once at 10 %), a device connected
  and removed, the start menu, the Trash emptied and a screenshot. "Use one style everywhere" picks one style for all
  18, the nearest each older category has. The native desktop plays the same samples as Standard. The sounds you have
  chosen stay as they are.
- Blitzen as a developer's agent (docs/plan-1.6.0.md Part 19), with Developer mode on: Settings › Apps › Blitzen › Developer (your fork and your development link, their tokens in the account's keyring) and Blitzen Developer: your workflow runs and a failed job's log ("Ask Blitzen why it failed"); a change to a file written by Blitzen, shown as a diff, pushed to a new branch with a pull request only after you Allow it (never your default branch, never merged); workflows started and commands sent to your test computer (a command, a file, a screenshot) only after Allow; a shell block in a chat answer can go to the test computer. And the `devlink` command on Rudolf OS (devlink.py's command line), to drive another computer's development link.
- Fixed: on a slow computer the Lite (and Native) desktop could be given up as "no answer in 90 s" while it was still starting (QEMU's ARM64 check: Lite answered at 82-95 s, then fell back to Standard). A desktop still busy starting (more than a fifth of a processor in the last 10 s) is now given until 300 s; one that is idle and silent is still given up at 90 s.
- For your own builds (docs/plan-1.6.0.md Part 19): a build knows the repository it comes from (/etc/rudolf/origin, written by its workflow): a fork's computers take Get beta versions, Blitzen's model, Debian's base, Make a stick's boot files and the release downloads from the fork, file system reports on it, and the development link's put takes its releases; Settings › About names it. The recovery system and Return to official Rudolf OS stay official.
- Planned (docs/plan-1.6.0.md Part 19): developers' own devlinks, builds and agents: docs/DEVLINK.md and a reference client (iso/systools/devlink.py) for any agent; a fork's build points at the fork (/etc/rudolf/origin); setting up a devlink for your own build; Blitzen as a developer's agent on their own repository and devlink, each push and command allowed first.
- Blitzen looks things up before it answers (docs/plan-1.6.0.md Part 18): in Rudolf OS's own source and documents (the running release's, fetched once while the computer is idle, on mains power or a battery at 50 % or more and not on a metered connection; every system release now carries its source, in its signed list), in the system's logs (passwords, tokens and keys left out) and in notes you ask it to keep ("Remember that …"); each answer lists what it used, a source file opening at its line. "Look it up first" can be turned off in the chat. "Search the web" (off, and off again after each question) sends only the question (DuckDuckGo, as Oracle searches; through Tor if asked) and reads the first pages, numbered and opened in Oracle. Settings › Apps › Blitzen: what it knows: "Learn from what I do on this computer" (off at first, per account: the apps and files opened, by name, the settings changed, the errors met; kept on this computer only), Memory, and "See what Blitzen knows" to forget an item, a day or everything. It does not retrain its model.
- Fixed (2026-11-18, the owner's Vivobook, Standard): saving from Oracle (a Gmail attachment) froze the desktop: Oracle's tabs are the desktop browser's own, so the Save dialog it asked for was drawn in the desktop's page while Chromium held that window for it; nothing answered, and Task Manager came up behind it. rudolf-portal now saves what the desktop's own browser asks to save straight to Downloads (under its name, another if taken) and says so in a notification; an Open it asks for is cancelled (never drawn over itself), as the Lite desktop's already were. portal60_t.sh 6a-6c.
- Fixed (2026-11-17, the owner's Vivobook): Discord (and other Flatpak apps that start their own processes through Flatpak's portal, as Electron apps do) showed no window when run as the account's own Linux user: the account's session bus was started with no environment, so Flatpak's portal, which the bus starts on demand, had no XDG_RUNTIME_DIR and could not find the running app ("Could not find requesting pid"). The bus now starts with the session's settings (rudolfd-users.inc; keyring60_t.sh 4b).
- Window transitions "Splitting–Merging LitePoint" (the owner's design, docs/plan-1.6.0.md Part 17): points of light draw a window's frame as it opens (corner to corner 200 ms; side to side 220 ms for a window another window opened), grow it to maximize (180 ms), drop it into its taskbar button to minimize (200 ms; backward to restore), gather it to restore (180 ms) and fold it away to close (200 ms), meeting in a red spark; the same on Standard (desktop/litepoint60.js, in place of the fade) and Native (the same scenes in iso/sys/litepoint.h; X shapes and small windows of its own, no compositor; the window resized once). Display Properties › Colours and theme: "The window transitions (LitePoint)" in the accent colour (Normal, Negative, Complementary; white when not ticked) and their light from Off to full. None with Reduce motion. Tests: iso/qt/shell2/litepoint60_t.js (the page and the native scenes compared), native59_t.sh 28b–45b. 1.6.0b is the public beta; the finished release drops the b.
- LitePoint for the start menu (160 ms opening from the start button, 140 ms folding back into it), the taskbar's pop-ups (140 ms, from above the button clicked), right-click menus (120 ms, from their corner at the pointer) and a window's taskbar button when switching to it (100 ms, its outline): moving away from the taskbar's side (up from a bottom taskbar, down from a top one, sideways from one at the side), the menus where they were (docs/plan-1.6.0.md Part 17b). Minimizing clears toward the taskbar's side too.
- Fixed: on the Native desktop a new desktop icon (New folder, New text document, a file saved to the Desktop folder, a tick in Desktop icons…) could take minutes to appear: when several windows gave the desktop's list at the same moment, all but one were refused ("could not save"), and the account's own copy was not kept. Each is kept now; the log says when the icons came after signing in.
- Fixed: on the Native desktop Ctrl+T, Ctrl+W and Ctrl+N in Oracle's website tabs did nothing when the desktop was busy for a moment (Ctrl was let go before the desktop passed the key on); they now work as on Standard.
- Fixed: File Explorer's Drives list shows another Rudolf OS stick (its data, read-only, as "Rudolf OS data (another Rudolf OS, read-only)"), and no longer lists the system's own internal devices (dm-0, dm-1, ...) as drives.
- Fixed: a new USB stick (Make a USB stick) or a new installation (Install here) no longer stops at the Native desktop's sign-in screen with no account: until Rudolf OS is set up, it starts on Standard, whose setup wizard makes the first account, and Native from the next start.
- Fixed: Recovery mode, nomodeset and rudolf.nogpu=1 start without the graphics card's driver again: udev's drivers-by-modalias rule (#465) no longer loads it at start-up.
- Fixed: the built-in microphones of AMD laptops whose microphones are on the AMD audio processor (the ASUS Vivobook Go E1404FA and others) work again; since udev replaced mdev in 1.6.0, drivers for devices that appear after start-up (here the processor's microphone devices) were no longer loaded, so Settings › Sound listed only the headset jack's microphone and nothing was heard.
- New: every release promoted to stable is also published as an install release (the .iso, the boot image, their checksums, README.TXT, the source, and a new INSTALL.TXT with the steps to install), marked Latest on the Releases page; betas no longer take the Latest mark.
- Fixed: betas again come with their boot image (boot.iso: Make a stick, Put back the official start-up files, Rufus sticks); since 2026-11-17 the release workflow no longer found the disc release it is made from among the newest 50 releases, so 2026111707 to 2026111712 had none.
- Changed: the boot image's menu (an installed drive's start-up files after Get new boot files or a repair, and a stick made from boot.iso) says "Start Rudolf OS" again, not "Start Rudolf OS (boot files: the system installed on this drive)"; a stick with nothing installed still says so as it starts. The firmware's boot list is unchanged ("Rudolf OS").
- Fixed: on computers whose firmware does not start a drive named only by itself (the ASUS Vivobook's AMI firmware), Rudolf OS's boot entry now names the drive, its start-up files and \EFI\BOOT\BOOTX64.EFI, as the firmware's own setup does; before, beta 2026111711 could write the drive alone, and the computer opened its setup screen at the next start.
- Security: what rudolfd does as root for drives (mounting, unmounting and ejecting a USB drive or SD card, a stick's
  information, Install, Make a stick, Replace the boot files, Keep files on this drive) is now done by a small helper
  that checks every name and file again itself (a disc image must really be in your home folder, yours or the signed-in
  account's), run by rudolf-rootd, which only rudolfd can ask. Nothing changes in how the desktop works; it is the first
  step towards rudolfd no longer running as root.
- Security: system updates (checking, downloading, rolling back, going back to stable, Return to official, Developer
  mode, the update settings) go through a helper of their own the same way, which checks again what rudolfd is asked.
- Fixed: on the Native desktop an app's window appears once, at its own size, with its app in it (opening as on Standard), instead of first showing Rudolf's sign-in screen or the desktop page in a large window before shrinking to the app; an app that is slow to start appears after 2.5 s as a plain window of its colour until it is ready.
- Fixed: on the Native desktop a right-click menu replaced by another (a second right-click elsewhere, on the desktop, an icon or the taskbar), or the start menu, a tray pop-up or the indicator replaced by another, no longer leaves a strip of the first one on the screen; a right-click on the taskbar closes the start menu, as on Standard.
- Fixed: on the Native desktop the desktop's icons appear at once at sign-in (each account's own from its last session, then as they are now), and a new folder or text document made from the desktop's menu, a file saved to the Desktop folder or deleted from it shows on the desktop within half a second, as in File Explorer (it took seconds, or until another window opened).
- Fixed: on the Native desktop a background, colour or other look chosen in Settings › Display Properties shows on the whole desktop at once, before Apply, and goes back on Revert or when Settings is closed without applying, as on Standard; the screen saver's Preview is full screen.
- Fixed: about 1 keyring creation or unlock in 256 failed for Linux apps (the app told "dismissed", gnome-keyring-daemon logging "Cannot import an invalid key"): the desktop's side of the secret exchange now keeps the shared value at 192 bytes, leading zero bytes included, as gnome-keyring-daemon does.
- Fixed: a start no longer rewrites the drive's start-up files by itself when they are not the official ones (it rewrote the whole area in front of your files, and on one ASUS laptop the computer then found nothing to start); it is said in System health instead.
- Fixed: on the Native desktop a file dragged from a Linux app (Debian's file manager, a Flatpak app, an AppImage) onto the desktop is copied into the Desktop folder, as on Standard (where a drop on a folder's icon or the Trash also goes to the Desktop folder, and text or the taskbar takes none); it did nothing. The file is read for the desktop by the account's own Linux user, only from the account's own files and the drives (Flatpak's document portal is mapped to the real file), never through a link; the original stays where it was.
- Tests: the native desktop takes X drops from a stand-in Linux app (the desktop, a folder's icon, the Trash, a taskbar button, text, another account's file, a link out, a folder), compared with what Standard's page keeps for the same drops; rudolfd's reading of dropped files on the host (xdrop161_t.sh, drop161_t.sh).
- Fixed: a computer whose start-up files were rewritten (by 1.6.0's automatic repair, or Get new boot files) could open its firmware's setup screen instead of starting: the firmware's entries for the drive (Rudolf OS's own, and one made in the firmware's setup) named where the old start-up files were, and the new ones are elsewhere. The "Rudolf OS" entry now follows the start-up files at every start, also from a USB stick, so starting once from a stick puts such a computer right. A new or corrected entry is written under its own number and read back before it replaces the old one, which is kept as "Rudolf OS (previous)" until a start proves the new one. Firmware settings are changed in place (never deleted first), read back, and each change is said in System health (they were refused there before, so the repair's own reports never showed). A drive whose ID Linux leaves out is named with the ID the firmware gives it.
- Fixed: new start-up files are put into the drive's EFI system partition one file at a time (each written beside the old one, checked, then renamed; the old ones kept until the next start from the drive), never over the drive's whole start-up area, its partition table or its signature; the firmware's entry is checked before any restart, and if anything does not check the old files are put back. This is how Get new boot files, Replace the boot files only, Return to official and the start-up's staged write work now; new boot files staged by an older version for the start-up are removed unwritten. A drive whose EFI system partition has no room (made by Rudolf OS 1.4) is left as it is, and it says so.
- New: Settings › Update and recovery › Start-up of this drive: "Check this drive's start-up…" (its partitions, its start-up files and their signatures, the firmware's entry for it, put right when needed; it says what it found and changed) and "Put back the official start-up files…" (only on mains power or above 50 % battery). Both need an administrator's password; Rudolf OS no longer changes the start-up files by itself.
- Fixed: the self-test's "listeners" check failed on 1.6.0 with "something listens that the list of listeners does not name: unix /run/udev/control" (udev's control socket, since 1.6.0 uses udev).
- Fixed: System health no longer says "the desktop's memory group is missing or empty" when the computer restarts, and the desktop's page and API stay closed to other programs while the desktop is stopped for a restart or started again (an empty group turned the check off).
- Fixed: on the Native desktop the desktop's background work runs once, whether or not any app window is open, as on Standard: an alarm or a Clock timer rings once (it did not ring with no window open, and rang once per open window), also after the Clock's window is closed; a Calendar reminder, a call's or a message's notice and Bluetooth's and Thunderbolt's questions show once; update checks, the Debian and Linux apps' updates and the session's save run once. App windows no longer each run the other apps' background work.
- Changed: Oracle's start page now reads "A Chromium-based browser for Linux" under its name.
- Fixed: Oracle in Rudolf's dark theme: no white strip under the page (between the page and the status bar); an open start page now follows the dark theme turning on or off by itself at dusk and dawn, not only from Settings.
- Fixed: on the Native desktop a Linux app's requests to the desktop now appear at once, above every window, whether or not any other window is open, and only once, as on Standard: the keyring's password prompts (signing in to Sober, the Roblox client, spun for ever: its "new keyring" password prompt never appeared, as nothing on Native collected it with no app window open), file Open and Save dialogs, links (in Oracle) and notifications (the desktop's own); with app windows open each of them drew the request inside itself (behind the app, or twice). The native desktop now collects them itself and shows each once. A file dialog whose app quit or was force-quit closes by itself instead of waiting, so an app opened again after a force-quit asks again at once. Task Manager's list of running apps (and its Force quit, which ends an app with all its background processes) was always empty, as its request was refused; it lists them again, so an app stuck half-closed can be ended and opened again.
- Fixed: Linux apps that sign in through a web page work: "Continue with Google" in Claude's desktop app (and Discord, Steam, VS Code, Slack, Spotify) opens the page in Oracle instead of doing nothing, and after signing in the site's link back to the app (claude://…) goes to that app after Oracle asks "Open Claude?". Linux programs in Debian (and AppImages run from it) had no way to open a web page: their xdg-open, xdg-email, x-www-browser, sensible-browser, $BROWSER and GIO's default for web links now hand the link to the desktop through the Rudolf portal, as Flatpak apps' do, so web pages open in Oracle, mail in Mail and files in their app; and Oracle (Chromium on Standard and in Native's Oracle window, WebKit on Lite) gives a link of an app's own scheme to the Linux app whose launcher registers it, on Standard and Native alike. Settings › Apps › Links shows which app opens each kind of link and lets you choose another, or none; links no app registers stay refused. Also, since 1.5.9 the questions an account's own programs ask the desktop (their portal runs as the account's Linux user) could not be left for it and were lost without a word: Flatpak apps' links and file dialogs did nothing while an account was signed in; they reach the desktop again, each readable by its own user only.
- Fixed: on the Native desktop Oracle's title bar and taskbar button show the page's title ("Downloads - Oracle", a site's name), as on Standard; with Rudolf's Chromium they said "Oracle" whatever the page, and a Tor window's title had no "(Tor)".
- Fixed: in Oracle's website tabs other than the first, Ctrl+T, Ctrl+W and Oracle's other keys did nothing and the tab showed the address instead of the page's name (both desktops).
- Changed: Standard stays the default desktop for new installations in 1.6.0, and Native is not offered after an update (the owner, 2026-11-17: Native becomes the default in 1.6.1, once Discord and Steam work on it on the Vivobook); Native can be chosen in Settings › System health › Desktop engine. An update keeps the desktop the computer had.
- Tests: Oracle's window on the Native desktop is compared with Standard's, part by part (title bar, tabs, toolbar, address box, bookmarks bar, the Home page, a website, the menu, downloads, dark and light mode, the accent colour) and step by step (new and closed tabs, Ctrl+T, Ctrl+W, Ctrl+N, Alt+F4, back and forward, full screen), with Rudolf's own Chromium too.
- Tests: Browse with Tor's keys, Ctrl+W, Ctrl+T, Ctrl+N and Ctrl+Q in a website in the Tor window, are checked as in Oracle's other windows (the tab closes, a new tab, a new Tor window, Q does nothing) on the standard and the native desktop, with a test of the screen and keyboard service's own key handling for each kind of window (the desktop, the Tor window, Oracle's and Linux apps' windows, where the keys are unchanged).
- Fixed: Return to official Rudolf OS clears the custom build's system once the official one has started (the start-up dropped the return's mark when it tried the official system, so the custom build stayed on the drive). Tested in QEMU on the real release with its own boot files: the official recovery's start-up files and recovery system put back at the next starts after being changed or deleted, Return to official (and the official rudolf.efi written again), Developer mode on a computer that never ran the official build (the official recovery system downloaded), and with Secure Boot on: a custom build refused, Return to official and Recovery mode.
- Changed: the repair of the start-up files waits for the network (a start whose Wi-Fi connects late no longer puts it off for a day), and a disc build stops if its EFI image would not fit an El Torito entry (32 MiB; it is 27 MiB, and the build warns from 30 MiB).
- New: Oracle has its own icon and start page. The icon (Stonehenge in white on navy, in a white circle) is used by Oracle's app everywhere, on Standard and Native, in every icon style and accent colour; the network's globe is unchanged. The start page shows Stonehenge under an arc: a softened navy page with the logo in white in dark mode (Rudolf's dark theme or Oracle's Dark pages, which no longer invert it), and a white page with the logo in navy in light mode. The artwork was made by Rudolf OS's owner (with GPT, after Stonehenge, an ancient monument) and traced to vector shapes.
- Fixed: System health now shows what the start-up did with the signed system extensions (one left out because its file changed, its signature is not the release key's, it was built for another base or the last start with it never reached the desktop; a start script stopped after its time limit): those lines went to a health log in memory that nothing reads, because the extensions were laid over before the data partition was marked as in use. Tested in QEMU on the real release with test extensions (in use after a restart, broken ones left out, an update of the base with and without the extension's build, Roll back system, Recovery mode).
- New: Settings › Update and recovery › Roll back to last stable version…, shown when Get beta versions is on or when this computer runs a build the update server does not list as a published stable release (a beta, a test build, a developer's build). It says which version it goes back to and what that version does not use, asks an administrator's name and password, starts the stable release from the other system slot when it is still there (nothing to download) or downloads it as updates are, turns Get beta versions off, and restarts; on a developer's build it is Return to official Rudolf OS. Each release list now says how the release keeps your accounts and files, and going back to a release that could not read this computer's data is refused, saying why, with nothing changed (1.5.9 reads 1.6.0's data; 1.5.8 and older do not). Fixed with it: Return to official Rudolf OS on a computer without an official recovery system stopped at "another update is running".
- Fixed: on the Native desktop quick settings' switches are saved where the native desktop and every window read them, at once, so the taskbar's switches always agree with the windows (High contrast or Do not disturb could show off on the taskbar while the windows had them on); and a pop-up (quick settings, the calendar, the volume, a menu) now always catches the pointer once it is on the screen, so a click anywhere else closes it, as on Standard, also on a slower computer.
- Fixed: 3D games and other Linux apps that draw with OpenGL work again (Unvanquished showed only "Couldn't load a renderer.", SuperTuxKart installed but did not start): since 1.5.9 the display server looked for the graphics drivers in a folder that does not exist, so it offered OpenGL to no program, whoever ran it (2D apps and the desktop itself were not affected). Settings › System health › Run the self-test now says when the display server offers no OpenGL to Linux apps.
- Fixed: sleep on AMD laptops (the Vivobook Go's Ryzen 3 7320U): the kernel has AMD's power management controller driver (AMD_PMC, and AMD_PMF), which their modern standby needs to really sleep; and the hardware check's sleep step now passes only when the computer really slept (the kernel's own count and clocks, from rudolfd), saying why not otherwise, instead of when ten seconds had passed.
- Fixed: Task Manager's "Check this computer…" on the Native desktop: the sound step's tones are played once the app window's sound output is open, and "Play again" reuses it (a tone started at once could be lost); the microphone step listens for 3 s from the microphone's first sound (WebKit's takes a moment to open it); the drawing step really draws its moving picture (its two shaders gave one value different precisions, so it never linked, on Standard as on Native, and only the dark background was shown while frames were counted) and fails when nothing is drawn.
- Fixed: the system report on the Native desktop describes the computer, not the window it was made in: "Pages drawn with" names the graphics chip WebKit draws with (from EGL where GTK has no OpenGL; it said "Apple GPU"), "Desktop size" is the screen's (it was Task Manager's window, 860x546), and "Desktop" says native.
- Fixed: "Report a problem… › Save to a file" saves into the signed-in account's own Documents (it went to C:\DOCUMENTS, the old shared folder File Explorer no longer shows, so the file could not be found), says the full path and offers "Open the folder"; on Native the file reaches the disk at once and File Explorer's own window opens there.
- Fixed: on the Native desktop the health log's "the desktop was ready N s after start-up" counted the time the sign-in screen waited for a password (197 s on the Vivobook), as the pages there load only after signing in; the native desktop now notes it when its sign-in screen shows, with when it started and how long its screen took.
- Fixed: on the Native desktop the keyboard step of Task Manager's "Check this computer…" saw every key again (19 did not answer on the Vivobook: F1 opened Help in front of the check, Super the start menu, and the keys pressed after them went there): while the step (or Settings › Keyboard's "Press keys…") is in front, the native desktop leaves every key to it. Super is no longer kept from the apps: a lone Super still opens the start menu, and an app sees the key as on Standard (MetaLeft, Meta); the apps' windows name it as Chromium does. Only Rudolf OS's exact shortcuts are taken from the apps, so arrows, F-keys, Ctrl and Alt reach games and editors as on Standard.
- Fixed: on the Native desktop the desktop's sounds play as on Standard, with the account's Volume Controls: a window opening and closing, the taskbar's buttons, the start menu's rows, menus' rows, quick settings and the pop-ups' buttons, dialogs' buttons, notifications and the sounds inside apps, each once (only the start-up, sign-in, error and shut-down chimes played before).
- Fixed: on the Native desktop the Library's apps (Ember Reach), Windows programs (Starport GE) and Linux apps (Discord, Steam, Claude) open from the start menu, the taskbar's pins and the desktop's icons as on Standard (a program rudolfd runs leaves no empty window), and the Linux and Windows programs show their own icons there; the start menu's search is Standard's (apps, Settings' pages, files, sums), so Packages is found again; Desktop icons… lists every app at once (Ember Reach was missing until "Restore the standard icons") and a tick shows or hides the icon on the desktop within a second (it took minutes, or never happened).
- Fixed: on the Native desktop an app's window no longer shows the sign-in screen for a moment before the app: the window signs in with the native session without drawing it (it still appears when a window really has to ask, such as the page opened by hand).
- Fixed: on the Native desktop the display settings (title bars, the taskbar, colours and the accent, light or dark, the background, fonts and sizes, and the rest) change the native desktop and every open app window at once, as on Standard; a window that had missed a change, or Oracle's page, can no longer put the older settings back.
- Fixed: on the Native desktop the System monitor and Weather widgets kept "CPU: –", "Memory: –", "Windows: 0" and "Loading…" for good after the native desktop started again or at an unlucky moment of signing in; they now always show live values (the monitor counts every open window, Oracle's too), or the weather's error.
- Fixed: on the Native desktop notices no longer pop up again: "Rudolf OS was updated…" shows once per account and release (from the desktop itself, not from each app window as it opened), and "Real browser tabs are ready" is no longer offered there (Oracle on Native already has real tabs; its "restart the desktop" would have started Standard's browser).
- Fixed: on the Native desktop, signing in now opens the encrypted folder (Debian, Linux and Windows programs, Linux apps, Downloads) as Standard's sign-in does, so the Terminal opens Linux (Debian) again instead of only Command Prompt (C:) tabs; Ctrl+Alt+T in an app's window opens the Terminal's own window, and the Start button's and the desktop's "Command Prompt" open the Command Prompt as on Standard.
- Fixed: on the Native desktop sound from the app windows (the Media Player, games, videos) no longer stops for good once a page muted or turned down a sound: each window's sounds are mixed by it, as Chromium does, so nothing one page does is kept for the others; and the desktop's own sounds play there too: the start-up chime at the sign-in screen, the sign-in and unlock sound, the error at a wrong password and the shut-down chime, with your Volume Controls settings.
- Fixed: on the native desktop, pressing a quick settings switch could restart the whole desktop (the page doing it offered Standard's "Real browser tabs are ready" and restarted the browser); the magnifier no longer risks ending the desktop when a window closes while it draws.
- Fixed: on the native desktop, a new window now fades in and grows as on the standard desktop; the windows in Super+Tab's overview go on moving (a video keeps playing there); what is behind a notification (its shadow and corners) is shown as it is now, not as it was when the notification came, and a notification no longer sits 15 px off after another one goes.
- Fixed: on the native desktop, a new window now fades in and grows as on the standard desktop; the windows in Super+Tab's overview go on moving (a video keeps playing there); what is behind a notification (its shadow and corners) is shown as it is now, not as it was when the notification came, and a notification no longer sits 15 px off after another one goes; an app's window on a smaller screen (1280×800) is no longer shorter than on the standard desktop; drop-down lists show their arrow in dark mode.
- Fixed: Oracle showed a blank white page for its Welcome and README bookmarks, an .HTML file opened from File Explorer and now and then its own about: pages (Rudolf's Chromium 158 sometimes started a sandboxed page's own process as if the page were not shown); such pages are drawn again, still in their sandbox. A phone number (tel: link) clicked in a page on the drive now asks how to call it, as in Oracle's real tabs.
- Fixed: on the native desktop, quick settings' switches now work as on Standard with app windows open: Night light and High contrast colour the whole screen (taskbar, desktop, every window and Linux apps), the magnifier zooms the whole screen round the pointer, the on-screen keyboard is one keyboard above every window that types into the window in front (it showed a keyboard inside each window), touch mode makes the title bars and the tray's buttons larger, High contrast and Touch mode are kept (they were lost, so the other windows never followed), Do not disturb holds every window's pop-ups, the screen reader says that it is on, and Settings comes to the front if it is open.
- Fixed: on the native desktop, the power button shows the power dialog at once, above every window, and only once (it was left waiting until a page took it: Oracle drew it inside its own window minutes later); the dialog has "Restart into Windows" as on Standard, and Escape cancels it.
- Fixed: on the native desktop, the volume and brightness keys show Rudolf's indicator whichever window is in front (also when the computer's firmware changes the brightness itself), Ctrl+Alt+Del and Ctrl+Shift+Esc bring up Task Manager above every window, and Standard's other global keys work there too (the screen reader, the magnifier's zoom, a screenshot, clipboard history, the emoji panel, the next keyboard layout); the taskbar has the brightness button again.
- Fixed: on the native desktop the windows' title bars and frames now look and work exactly as on the standard desktop with every setting, not only the defaults: the title follows Display Properties' font size (the bar grows with large sizes), Wireframe title bars use the window's own text colour (they were black on black in dark mode), windows not in use are dark grey in dark mode in every style, the touch mode's larger title bar and buttons, high contrast's white edge and colour vision filters, 📌 for Always on top, □ (not ❐) on a maximised window, which keeps its round corners and the standard desktop's size, and Oracle's window is dark in dark mode too; the display scaling no longer blurs edges; a right-click on a title bar opens the window's menu and a middle-click sends the window behind the others; resizing follows the standard desktop's sizes. Fixed: after the native desktop ended (given up, or started again), Oracle's Chromium kept running and held the standard desktop's profile, so the standard desktop then opened in plain Chromium windows with grey title bars of Chromium's own; it is now closed first. Settings › System health › Last starts names Native.
- New: Messages, for text messages through a cellular modem: conversations, read and send (long messages and any language, the parts counted as you type), delivery reports (Sent, Delivered), and a notice for each new message, also on the lock screen with the sender only (an administrator can allow the text). Messages are kept in your account's folder, encrypted when "Encrypt my data" is on, and taken off the modem.
- New: the taskbar's network icon shows mobile data's signal as bars, with the operator and the network type (5G, LTE, 3G), on both desktops; the network menu lists mobile data in use or kept in reserve. Settings › Mobile network shows the signal's details (RSRP, RSRQ, SINR, in words too) for placing the computer or an antenna. System health notes modem events (the SIM taken out, the PIN blocked, no network, the module restarting), and the self-test's modem line checks the driver, the SIM, the network and the data connection.
- New: Settings › Mobile network shows the mobile data used this month on each SIM (counted on this computer, kept across restarts), from the day of the month you choose, with a monthly limit: a notice at 80 % and, if you choose, mobile data turned off at 100 % until the next month (Connect goes on anyway). Mobile data is metered by itself: updates are never downloaded by themselves on it, and Settings offers them with their size ("Download over mobile data: up to 42 MB").
- New: mobile data through a cellular modem: Connect and Disconnect in Settings › Mobile network and in quick settings (📶 Mobile data), connected by itself on the SIM's home network (abroad only when roaming is allowed). A cable comes first, then Wi-Fi, then mobile data: it stays connected but unused while Wi-Fi works and carries the traffic within seconds when Wi-Fi drops, with a notice, and Wi-Fi takes over again when it is back. The firewall covers the cellular connection as every other and never treats it as the local network. IPv6-only networks (T-Mobile's) reach IPv4 sites through a CLAT (464XLAT).
- New: Settings › Mobile network, for a cellular modem's SIM card: unlock it with its PIN (an administrator's password; the tries left are shown), or with its PUK and a new PIN after three wrong PINs (with the warning that ten wrong PUKs block the SIM for good); the operator's settings (APN) found by themselves from the SIM, with Rudolf's own corrections for operators that need the APN's capitals exactly (US Mobile's "PWG"), or typed in exactly as given; mobile data when roaming off unless turned on; the network type (5G, 4G, 3G) where the modem lets it be chosen. Quick settings has Airplane mode: Wi-Fi, Bluetooth and the cellular modem off together, and back as they were.
- Cellular modems (docs/plan-1.6.0.md Part 1): Settings › Network › Cellular modems offers "Turn on this laptop's cellular module" for laptop modules whose radio starts locked (the FCC lock: Lenovo's and Dell's Fibocom, Quectel and Sierra cards), saying what it does; an administrator's name and password turn it on, and it is kept. Modules that Linux supports only partly (Intel's XMM7360 in some ThinkPads) are named there with what is known about them, instead of failing silently. ModemManager comes with QMI, MBIM, QRTR and AT support and the tools its unlock scripts need. Fixed: the modem service started ModemManager again for each of a modem's ports and never stopped it when the modem was unplugged.
- The native desktop's dialogs (Open and Save, Print, Allow access?, Close anyway?, a game's download) now appear over the whole desktop, dimmed and centred, as in the standard desktop, instead of inside the app's window where their buttons could be cut off.
- Fixed on the native desktop: a video in full screen showed a black screen; Task Manager listed only its own window (it now lists every window, with Switch to and End task).
- The native desktop's apps now draw sliders, colour boxes, time and date fields, radio buttons and progress bars as the standard desktop does, show the chevron on every drop-down list and 12-hour times with AM and PM.
- The native desktop shows Glacier Lake's northern lights and Spirit Falls' statue, petals and sky lanterns, as the standard desktop does.
- Fixed on the native desktop: right-click menus inside apps were cut off at the window's edge (File Explorer's last rows could not be reached); Settings › System health › Log video problems lost its lines whenever another app window opened; apps showed no scrollbars, so text wrapped differently; plain text boxes, and title bars in dark mode, looked different.
- Fixed on the native desktop: File Explorer's "Folders on this device" (import and export a folder) was missing and storage showed 0 B; Settings › About showed "Apple GPU" as the graphics; a window's own icon (Flash Player's) was replaced by its app's.
- New: rudolf-fetch in the Terminal: Rudolf's logo (the nose in red) with this computer's details beside it: Rudolf OS's version, the kernel, the desktop engine, the update channel, the processor, memory, disk and uptime.
- Fixed: Get in App Store › Rudolf OS Library failed for an app the Library had just updated (Ember Reach 0.4.0): the computer's list still named the older version, so the download was refused as not matching. Rudolf OS now checks the list again and gets the new version.
- New: beta versions are opt-in: Settings › Update and recovery › Get beta versions (an administrator's name and password to turn on). Turned off, the next update brings the latest stable release, even from a newer beta.
- The native desktop shows the Phone screen and Blitzen exactly as the standard desktop does: apps' text, drop-down lists and check boxes in its windows are drawn as in the standard desktop.
- Fixed: when memory ran out, the memory guard could close the desktop's own page (it then stopped responding and the browser was restarted, back to the sign-in screen). The desktop now says which page process is its own until that works, the guard checks that it is still that process, and while it is not known no page of the desktop's browser is closed.
- New: printers plugged in by USB: the print dialog lists them as "USB: name" and Settings › Devices shows each one and its kind. Printers that print over USB with IPP (most sold since about 2015) and PostScript printers need the new USB printers system extension; printers that read PDF print straight away; others are named as needing a driver Rudolf OS does not have.
- New: signed system extensions (Settings › Update and recovery › System extensions): parts such as printer support added to Rudolf OS without a new release, laid over the system read-only at each start and never changing it; only Rudolf OS's own signed ones, installed by an administrator, left out if one would replace a part of Rudolf OS or keeps it from starting, with Start once without extensions.
- The native desktop is the desktop a new installation starts with (it uses less memory and starts faster); a computer that is updated keeps its desktop engine, and Settings offers the native desktop once. Settings › System health › Desktop engine still has Standard and Lite, and Standard is used if Native does not start.
- The native desktop has the screen saver and its lock, as the standard desktop (not while sound plays, a call or a full-screen app is on, or an app keeps the screen on).
- The native desktop has the window keys now, as the standard desktop: Alt+Tab's switcher, Super+Tab's overview of all windows, Super+D, Super+Up and Down, Alt+F4, Super+E, R, I and L, Ctrl+Esc and Super for the start menu, F1, and your own keys from Settings › Keyboard.
- Linux apps can keep the screen on or the computer awake: a game, a video or a download in a Linux app now holds off the screen saver, the lock, the screen turning off and sleep while it asks.
- Devices are now set up by udev, as on other Linux distributions, so Linux apps, Steam and the modem service find hardware the usual way; mdev stays as a fallback if udev cannot start.
- The keyring's own questions are now asked by Rudolf OS: when an app creates a new keyring or needs one unlocked, the desktop asks for its password in Rudolf's own prompt, naming the app, instead of the request failing.
- Settings › Privacy › Saved passwords for apps: see which apps keep sign-ins in this account's keyring and remove them; Flatpak apps can now keep theirs too (the Secret portal).
- New: App Store › Rudolf OS Library says when its list of apps was last checked (and when the Library published it), with a Refresh button at the end of its first line: the list was kept until it stopped working, so a working list days old never showed new apps or updates (Ember Reach on the Vivobook, 2026-11-14)
- A keyring for Linux apps: apps such as the Claude app, VS Code and other Electron apps now keep their sign-ins in the account's own keyring (the Secret Service), unlocked by signing in, instead of warning that GNOME Keyring is not set up or asking again after every restart.
- Settings › System health › Log video problems works on the native desktop too (its video and sound warnings, and Oracle's video and sound messages there), and the native desktop's log is now kept across a restart and included in the system report.
- Planned: what 1.5.9 had left, moved here on 2026-11-15 (docs/plan-1.6.0.md Part 15): the native desktop's comparison with Standard, the official recovery's repair at each start, the Vivobook's call and feature checks, QEMU security checks, Lite's tab fixes, the hotspot, ARM64's test channel, Waydroid and the first phone.
- Planned: a keyring for Linux apps (the Secret Service), unlocked by the account's sign-in, so apps such as the Claude app keep their sign-ins without a plain file or a second password.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 4): workspaces as on Standard: the taskbar's 1 2 3 buttons, Ctrl+Alt+Left and Right (with Shift the window goes too), a window's Move to workspace N, the taskbar listing the shown workspace's windows, "Workspace N" said in a toast (compared with Chromium: new same_t.sh cases ws2, ws2-dark, ws2-left; the same steps on both engines: new test iso/qt/native/wsbeh_t.js). Fixed: a notification with no text under its title is as tall as the page's.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 3's last part): the taskbar at the left or the right of the screen, as on Standard: a column as wide as its widest part, the start button, the pinned apps, the open windows one under the other and the tray at the bottom; the desktop's icons, windows, the start menu and the pop-ups placed beside it.
- Changed: the plan: signed system extensions (Part 13): drivers, firmware and tools added to one computer as signed read-only layers over the unchanged base, instead of a conventional package manager; USB printers (Part 8) are their first use.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 3's last part, first half): the network's pop-up (the adapters, the one in use, Network Settings…); a notification shows in the screen's corner as on Standard (sliding in, gone after its time, a click doing its own action or opening the notifications' centre, ⚡ Why?), not inside the window of the app that sent it, and is in the centre and counted on the bell at once; the taskbar's 🎙️ while an app uses the microphone, muting it for everything with a click (🔇); the bell shows 🔕 with Do not disturb and counts the notifications come since signing in; Meta+N and Meta+A; a setting changed in one app's window reaches the others. Fixed: a dismissed notification could come back for a moment; the shell's dark pop-ups and menus followed the dark theme's switch alone, not the light or dark mode; Settings asked for at a page by another app's window opens at that page.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 3): quick settings (☰: its switches, the network, Lock, Settings, Power) and the notifications' centre (🔔: Do not disturb, Clear all, each notification with its time, ✕ and Blitzen's Why? for a failure), drawn as the desktop page draws them on Standard; the battery's button opens Settings' System health.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 3, second part): the calendar under the taskbar's clock (the month's weeks, today, the Calendar's events and the next four, the months before and after, Open Calendar, a day double-clicked opening the Calendar there) and the volume's pop-up (its slider, Mute, Desktop sounds…), drawn as the desktop page draws them on Standard.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 3, first part): the taskbar's right-click menus as the page's, row by row: the taskbar's own (Show desktop, Restore all windows, Cascade windows, Close all windows, Taskbar settings), the start button's, a pinned app's (with each app's own rows: Oracle's New private tab), a window's button's (read from the window's page: Restore, Minimize, Maximize, Always on top, Center on screen, Pin or Unpin, Print / Save as PDF…, Close, Force quit), the sound's, the network's and the clock's (compared with Chromium: new same_t.sh cases tbm-*; the same steps on both engines: new test iso/qt/native/tbbeh_t.js). Fixed: the shell's menus are placed as the page's (above the pointer when they would not fit below); Open Command Prompt opens the page's Command Prompt (terminal).
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 2): the desktop's widgets (the clock, the calendar, the sticky note, the system monitor and the weather) drawn by the shell exactly as the page draws them (compared with Chromium: new same_t.sh cases widgets, widgets-ask, widgets-top, widgets-over, widget-picker), each where the account left it: dragged by its header, removed with its ✕, added from the desktop's menu (Add a widget…, the page's picker), the note typed in as the page's textarea (its keys, menu, undo and copy and paste), the weather from Open-Meteo (a click opens Weather), each with the page's timers; saved as the page saves them (bd95widgets, kept by rudolfd until an app's page takes it). The same steps on both engines: new test iso/qt/native/wgbeh_t.js. App windows' pages no longer run the widgets' timers.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 1, second part, drag and drop): a desktop icon follows the pointer as it is dragged; a file dropped on an app's window opens in that app in a window of its own (as the page's __dropFileOnWindow), a file or a shortcut of your own dropped on the Trash goes there; an Explorer window's files dragged onto another window (another page) are dropped there as on Standard (moved between Explorer windows, opened in an app's window). Fixed: on Native each window's page now sees the files the other windows changed (a page that saved tells the others, which read them again), so a window no longer shows or saves back old files. Fixed: an app's window on Native showed its page at the size GTK first asked for (larger than the window, its right and bottom cut off) and was not drawn again where another window uncovered it (the shell's window manager replaced GDK's own X events for its windows); the shell no longer crashes when a window closes while its frame is still there; chosen desktop icons stay chosen when the desktop's list comes again.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 1, second part): the Desktop folder's files and folders as icons in the page's places; the page's right-click menus (the desktop's, a file's, the Trash's, an app's) and its Rename and Open with dialogs drawn by the shell as the page draws them (compared with Chromium: new same_t.sh cases desk-files, desk-menu, file-menu, file-rename, file-openwith); New folder, New text document, Rename (F2), Move to Trash (Delete), Open with, Properties and Empty trash done by the page itself in a hidden one-app window (#app=do-desk, #app=do-fs). Fixed: an app's window or a hidden page no longer squeezes the desktop's icon places into its own size (its grid is the screen's).
- Fixed: the native desktop (Native engine) now looks as Standard does, measured part by part against the desktop page in Chromium (new test iso/qt/native/same_t.sh, docs/plan-1.6.0.md Part 12, "The rule"): the taskbar in its five styles, its buttons' styles and the accent colour's modes (the page's sizes, font, corners, gloss, edges and shadow; the network, sound and battery as the page draws them; the workspaces' buttons; the notifications' count), the desktop's icons (the page's font, wrapping, picture and text shadows), the start menu (the page's own list, with its search box, headings and greyed rows), the windows' frames and title bars in their five styles and colour modes (the page's sizes, round corners, shadow and resize handles; an app's window opens at the page's size and place), and the sign-in and lock screens. Meta+L locks the screen; Start › Shut Down... shows the page's Power dialog.
- Fixed: with Oracle's Dark pages on, part of a video could be drawn as a negative: on YouTube, while the mouse was on the progress bar, the video from the player's left edge to the pointer. A layer over a video (a picture, a canvas, or anything with its own background picture, with a blur behind it) inverted the video under it once more, and so did a video inside such a layer; each is now turned back only once. Also fixed: a dark page whose colour is set on the page itself rather than on its body was turned light.
- New: the native desktop (Native engine, docs/plan-1.6.0.md Part 12, item 1, first part): the desktop's icons, as the page shows them for the account (its shortcuts, pictures and places), on the page's grid at the icon size and display scaling: a double-click opens, dragging moves an icon to the nearest free place (kept by rudolfd), Arrange icons by name, Refresh, and the icon's and the desktop's menus. Files on the desktop come next.

## 1.5.9 (2026-11-15)
Summary: A native desktop to try (Native, test), Browse with Tor in Oracle, protections against a directed attack, developer mode with custom builds and an official recovery, more memory for games, calls and microphone tests, and Save and Open dialogs with document tabs (docs/plan-1.5.9.md)
- Fixed: Browse with Tor on Standard: clicking the Tor window's bookmarks bar, address box or buttons no longer jumps back to the desktop, and the Tor window is signed in as the desktop is instead of showing the sign-in screen.
- Fixed: the self-test run over the read-only development link failed its listeners check when a Linux app was open (it cannot look into other users' programs there); it now says so instead.
- New: Browse with Tor in Oracle: an onion button at the right end of the bookmarks bar sends that window's tabs through Tor, in a private Tor window of its own (Rudolf's Chromium through Tor: sites do not see the computer's address, and no site's name or WebRTC address leaves outside Tor); pressing it again brings the tabs back to a normal window. The window says plainly that this is not Tor Browser's anonymity and links Tor Browser (plan 16.2).
- New: WordPro's hyperlinks as in other word processors: link to a web address, a place in the document (a heading or a bookmark), a file on this computer or an e-mail address with a subject; the text to show and a ScreenTip; bookmarks; a link's right-click menu (Open, Edit, Copy address, Remove); typed web and e-mail addresses becoming links; and a list of every link with Go to, Edit, Remove and Remove all.
- New: Tor in the system (for Oracle's Browse with Tor, plan 16.1): it runs only while a Tor window is open, as a user of its own, listening only on this computer (127.0.0.1:9050), with nothing kept on the disk; System health notes when it starts, is ready, stops or fails.
- Fixed: the Save As box of Notepad, WordLite, WordPro and Paint (and the Run box) ignored typing: its Enter handler cancelled every other key.
- New: Notepad, WordLite and WordPro save and open through a dialog like the File Explorer: folders, a name, and the file type from a list (Notepad: text, Markdown, web page, Lua, CSV, JSON, batch; WordLite and WordPro: rich document, web page, text). Notepad and WordLite keep several documents in tabs under their buttons (New, Open, Ctrl+T, Ctrl+W, Ctrl+Tab), a file opened from elsewhere joins the open window as a tab, and unsaved tabs are asked about.
- Fixed: another Rudolf OS stick plugged in (an older one, for example) never showed in the File Explorer: every disk with a Rudolf OS partition was hidden, not only the one Rudolf OS runs from. It now shows; its data partition opens read-only and its start-up parts stay hidden.
- New: Settings › Volume Controls › Microphones has a list of the microphones (the one chosen becomes every app's, a call's too) and a Test button: an equalizer and a level meter show what the chosen microphone hears.
- Fixed: Oracle on Native (test): a link opened in a new window, Ctrl+N or a web page's file from another app opens an Oracle window of its own, as on Standard, not a window inside Oracle's; closing Oracle while a download is arriving no longer shows Chromium's "Download is in progress" question: the window goes, the download is still put in Downloads and told, then Chromium closes; files saved in Oracle and in an app window that is open are seen by each other at once (before, one could overwrite the other); text copied in Oracle stays on the clipboard after Oracle closes; the volume keys' indicator appears at the top of the screen, not inside a window.
- Fixed: calls heard nothing on laptops whose built-in microphones are on another sound chip than the speakers (the Vivobook's AMD microphones): the headset jack's microphone was made the default even with nothing plugged in. It is now the default only when a headset is plugged in.
- New: Oracle's bookmarks bar ends with a "+" that adds a bookmark by its address, from the browsing history (newest first, searchable), or as a file on this computer (a document or a PDF).
- Fixed: choosing a file in the desktop's own file picker (Open a presentation or a spreadsheet, and others) answered as if nothing had been chosen.
- Changed: the plan: Browse with Tor in Oracle (Part 16): a button on the bookmarks bar sends that window through Tor, which runs only while it is used.
- Fixed: a USB tethering link or cable without internet took over from a working Wi-Fi, cutting the computer off (found with a MiFi without a data plan on the same network range as the home router). A new wired connection is now used only once the internet answers through it, and is tried again every 30 seconds; until then the Wi-Fi keeps the route and its DNS, and the network menu and Settings say "No internet" for it.
- New: Recovery mode in the boot menu now starts its own start-up file, recovery.efi, signed with the Rudolf OS key. It starts only the official recovery system kept on this computer (system/r), after checking that its release list is signed by the official key (never by Developer mode's extra key) and that every file has the size and SHA-256 that list says. A changed or wrongly signed recovery system is refused, with the file and the reason shown, and nothing else is started in its place.
- Fixed: the self-test's listeners check failed while a Linux app ran (the Claude app's own sockets inside Debian, Chromium's newer socket folder), and its Debian check failed when run over the read-only development link; a Linux app's own sockets inside its container are now said as such, and the Debian check says when it cannot look.
- New: the self-test says which system runs (the Official Rudolf OS, or a Custom build in Developer mode with the key that signed it), and every development link result names the system that answered.
- Fixed: the development link could not be switched on with the official builds. It needed Developer mode, which can only be turned on by trusting a developer's key. It now has its own switch, "Allow the development link on this computer" (an administrator's password; unticking it ends the link), and Developer mode moved from Update and recovery to Settings › Security, just above the development link.
- Changed (security): the display needs authorization. X no longer lets every program on the computer watch the screen, read the keys and type into the desktop: it starts with a new cookie only root can read, and only root, the desktop's user and the signed-in account's own Linux user may use it (taken back at sign-out). Debian's Linux programs and Wine now run as the signed-in account's own Linux user too, with the account's folder as their home (Wine's programs and their Start menu entries are the account's), and Library packages started from the desktop as well; another account's programs cannot reach them (plan 15.3, second step).
- Changed (security): each account is its own Linux user (uid 1001 and up), made and removed with the account. Its files belong to it alone, and the Linux apps and Flatpak apps it starts run as it, with its own session bus and desktop portal, so one account's apps cannot read another's files; signing out stops all of them. Existing accounts' files are given to their users at the first start (ownership only, logged; what cannot be moved is named in System health). The desktop's page and API now also check the desktop's own user. Debian and Wine follow in the next step.
- New (security): the development link can only look at the computer (read files and logs, take screenshots) unless "Allow changes to this computer" is ticked in Settings › Security › Development link, which needs an administrator's password and is unticked again at every start. Read-only is enforced by the system: its commands run as an unprivileged user in a read-only view of the files, without the link's token; bringing files and restarting are refused. The banner says which.
- Changed (security): fewer and harder doors. A list of everything that listens on the computer (TCP ports and Unix sockets), with who may use each and how it checks; the self-test fails when something listens that the list does not name. The system programs are built with the stack protector, FORTIFY_SOURCE=3, PIE, full RELRO and control-flow protection, and each release checks the flags on the built programs. rudolfd's request parsing and JSON are fuzzed before each release; the fuzzing found and fixed a read past the end of a JSON string ending in a broken escape, and a request with a negative or second Content-Length is now refused.
- New (security): a daily check compares the Chromium and the kernel of the latest release with the newest ones Ubuntu has published (the chromium snap, Ubuntu's mainline builds of the release's kernel series) and opens one issue "Security update available: …" when either is newer, never a second while one is open; it builds and releases nothing (it replaces the Chromium check). Settings › About shows the release's Chromium and its date.
- Changed (security): the development link is off unless it is being used. It can be switched on only in Developer mode, by an administrator whose password rudolfd now checks itself; Ask first is on again after every restart; the link is off after a restart unless "Keep on after restarting" is ticked (off by default), and turns itself off after 4 hours without a command, with a notification. System health shows whether it is on, since when, who switched it on and its last command.
- Fixed (security): WordPro's cleaning of documents and pasted text could be got round (a slash for a space before onerror, an SVG animation, javascript: links), so a crafted document could run script in the desktop. It now uses the browser's own parser (safeHtml) and removes everything that can run. A test opens 19 hostile files in every app; a new check (htmlsinks, run with deadcheck) catches new places that make HTML from data; and the page now forbids plug-in content and outside <base> addresses.
- Fixed (security): rudolfd gave the desktop's page, with its API token and the page's stored data, to any program on the computer, so a Linux app, a Wine program or a Flatpak could use the system API, which runs as root. Now the page and the API answer only the desktop's own processes (its memory group) and root; others are refused and System health says so (Security). The kernel also gets Yama, so programs cannot read the browser's memory either. The self-test checks both.
- Changed: the plan: a security part (Part 15): only the desktop gets the page and its API token (programs on the computer can read it today), files opened in apps kept apart from the rest of the desktop, a Linux user per account (moved from 1.6.0), the devlink off unless used, fewer and hardened listening services, and a daily check for Chromium and kernel security updates.
- Changed: the plan: on the native desktop, Oracle will run on Chromium with Rudolf's tab shell, as on Standard (real tabs, the same sign-ins and private tabs), started only while Oracle is open (plan Part 12, step 8).
- New: Display Properties says "Note: Dynamic effects are disabled on power-saver mode." under Dynamic Backgrounds, only while power saver (or battery saver) is on, when Spirit Falls' petals and lanterns and Glacier Lake's aurora stand still.
- Changed: Rudolf OS's calendars show weeks from Sunday to Saturday (they began on Monday): the Calendar app, the calendar under the taskbar's clock and the calendar widget.
- New: private browsing in Oracle: New private tab in Oracle's ☰ menu, Ctrl+Shift+N, and when you right-click Oracle's icon (on the taskbar, in the Start menu, on the desktop, or an open Oracle window's taskbar button). A private window is marked 🕶️ Private in dark violet; its pages are not kept in History, its cookies and site data are kept in memory only (with Standard and Lite) and forgotten when the last private window closes; pop-ups from it stay private. Help › Privacy explains what is kept (bookmarks, downloads) and who can still see what you visit.
- Changed: the plans: on the native desktop Rudolf OS must appear and work exactly as it does on Standard (Chromium): every part of the native shell, and later every native app, is compared with Standard's in screenshots and behaviour, and each difference is a bug (plan-1.6.0.md Part 12, plan-3.0.md).
- Fixed: Native (test)'s six bugs seen on the Vivobook (plan 12.3b step 7): a picture of your own shows from the first start (rudolfd makes the shell's copy from the page's database mirror when no page has given it yet); the screen shows the arrow, not X's bare cross; the taskbar follows Display Properties' display scaling and draws the apps' pictures as the page does (not emoji), with the version on the start button; drop-downs in app windows are drawn as in Lite (the page now knows Native's app windows are WebKit); the development link's red banner is drawn once by the shell at the top of the screen (windows kept below it, End now, and it asks about commands itself), no longer inside every app window, where it hid Settings' search box.
- Changed: the plans: Rudolf OS goes native (decided from the native engine's measurements on the Vivobook: 854 MB used at idle against Standard's 1,110 MB). Native (test)'s bugs seen on the Vivobook are fixed in 1.5.9 (plan Part 12, step 7); the native shell gets everything the web desktop's shell has and becomes the default in 1.6.0 (plan-1.6.0.md Part 12); the apps are rewritten natively, one by one, for 2.0 (docs/plan-3.0.md).
- New: Settings › System health › Desktop engine › Native (test): the native desktop engine's prototype (plan Part 12), with Lite's safeguards: on trial until its sign-in screen appears, and given up for Standard (said in System health and Settings) after a start that does not get there; never in Recovery mode. Ctrl+Alt+Backspace turns it off too.
- New: the native desktop engine's prototype is a window manager too (plan Part 12): every window gets a title bar in the title bar styles and colours, with minimise, maximise and close, moving and resizing, focus on click, full screen for games and videos, dialogs centred over their window, and the open windows on the taskbar.
- New: rudolf-native, the native desktop engine's prototype (plan Part 12): the wallpaper, the taskbar in its styles and accent colours, the pinned apps, the tray, the clock, the start menu and the sign-in and lock screens drawn natively (GTK), each app in a WebKit window of its own, all sharing one WebKit process. Not offered in Settings yet.
- New: rudolfd answers the native desktop engine's questions (plan Part 12): the accounts for its sign-in screen (never a hash), the sign-in itself, checked as the desktop page checks it and opening the account's encrypted folder, and the desktop's settings, pinned apps and start menu; the desktop page gives it the start menu's list and a copy of your own background picture. Written down in docs/api.md.
- New: the desktop page's one-app mode (for the native desktop engine being prototyped, plan Part 12): index.html#app=NAME starts one app alone, filling the window, signed in from the native session; closing the app writes its files and closes the page.
- New: Display Properties › Taskbar › Buttons: the taskbar's buttons (start, pinned apps, open windows, workspaces, the tray) in a style of their own (Standard, Wireframe, Monochrome, Candy, Retro), in the accent colour as Normal, Negative or Complementary when "Match the theme colours" is ticked, otherwise in each style's own colours.
- Fixed: plugging in an Android phone with USB debugging or file transfer on no longer says Rudolf OS has no driver for it: apps use those directly, without a driver.
- New: the PDF Viewer prints (🖨️ Print, or Ctrl+P): the PDF itself, on its own paper size, to a network printer (IPP Everywhere / AirPrint) or saved as a copy, through the same print dialog as WordPro.
- Fixed: the self-test said the desktop's browser was not in the desktop's memory group when it was.
- Fixed: the start-up chime plays when the sign-in screen appears, not only after the first key or click there (on installed Rudolf OS; the browser version still needs a key or click first, as browsers require).
- Fixed: the sign-in page after a start-up showed a teal background instead of the desktop's picture: it now remembers which background the desktop has (your picture, a drawn background, or the colours) rather than how it looked at that moment, and a drawn background shows its light or dark picture for the time of day.
- New: Settings › Date, time and language › Share my language with apps (on by default): Library apps such as games are told Rudolf OS's language, when they start and whenever it changes, so they can show their own menus in it. Off, apps are not told which language you use.
- Fixed: the screen saver no longer stays off for good after something went full screen in a window that was then minimised or hidden (that also kept game mode on), or after a saver's picture was taken away; why the saver waits (something full screen, sound playing, a microphone in use) is written to the page log.
- New: the Feather Sky static background: Rudolf's logo in a sky of swirling white feathers (a night-blue version in dark mode).
- New: two static backgrounds: Carbon Fibre (Rudolf's logo in brushed metal on carbon fibre, for work and gaming) and Moonlit Stag (Rudolf on a boulder above a mountain lake, at night in dark mode and at dawn in light mode).
- Changed: Display Properties no longer has the colour presets (Sunset, Ocean, Classic Teal and the others, there since 1.1); Background style and Color 1 / Color 2 still make simple colour and pattern backgrounds. The drawn backgrounds are now in two rows: Dynamic Backgrounds, the ones that move (Spirit Falls, Glacier Lake), and Static Backgrounds (Alpine Peak, Obsidian Waves, Gilded Crest, Teal Prism, Slate Panels). Both still have a light and a dark version.
- New: Display Properties › Title bars: the windows' title bars in the taskbar's styles (Standard, Wireframe, Monochrome, Candy, Retro), in the accent colour as Normal, Negative or Complementary. The window you are using has the colour; the others stay grey.
- New: Search in Settings: a search box at the top of Settings. As you type, a drop-down lists the pages, sections and settings that still match, each with where it is underneath in smaller text (Settings › Network Settings › Wi-Fi). Choose one (click, or the arrow keys and Enter) to open its page with that setting highlighted.
- New: game mode puts Oracle's background tabs to sleep to free memory for the game. A sleeping tab keeps its address and shows 💤; selecting it loads it again. Tabs playing sound or holding typed text stay awake. Blitzen's model is unloaded too (unless Blitzen is in front), and system, Linux app and Debian updates wait until the game ends. Settings › System health › Memory can turn it off.
- New: when memory is getting low, Rudolf OS warns before it has to close a page, also inside a full-screen game ("Memory is almost full: save your progress if you can"), and game mode puts more tabs to sleep.
- Changed: the desktop page is about 2 MB smaller (5.5 to 3.5 MB): the dynamic backgrounds' pictures, the fonts and the Super Nintendo player are now separate files, and SpreadsheetPro and PresentPro load the first time they are opened.
- Changed: with compressed memory on, idle memory is moved into it sooner (swappiness 180), so a game that suddenly needs more finds room; the memory warning now comes whenever free memory is low.
- Changed: the graphics driver keeps at most 64 MB of spare memory for reuse (it could grow to half the memory over a long session).
- New: Task Manager › Performance shows where the memory goes: programs and pages, the file cache, the kernel, graphics, the SSD's buffer, compressed memory, and what Linux cannot itemise while the system is protected.
- New: Task Manager › Performance has Clear cache, which frees the memory holding recently used files at once; game mode does the same when a game starts, so the game finds free memory as it loads.
- New: when a game starts, apps running in the background with no window (such as Discord) are offered to be quit, in a notice inside the game with a button; nothing is quit unless you press it.
- Fixed: Wi-Fi dropped for about 45 seconds when it tried a radio of the router that never answers (the Vivobook's router's 2.4 GHz radio). Such a radio is now left out reliably, and remembered for a day, restarts included.
- New: Settings › Network › Wi-Fi › Radios of this network: each radio of the router (2.4, 5 and 6 GHz under one name) with its channel, signal and state, and a switch to stop this computer using one; it also says which bands this computer's Wi-Fi has.
- New: "Why does the Wi-Fi drop?" (Settings › Network › Wi-Fi, or asking Blitzen about a Wi-Fi problem): Blitzen reads the Wi-Fi's log, the kernel's Wi-Fi messages and the radios, and recommends only the Wi-Fi settings that exist.
- Improved: Blitzen's Wi-Fi answer now rests on findings worked out from the logs (which radio did not answer, how strong each radio is) and names the setting to change, instead of retelling earlier versions from the documentation.
- Fixed: the Wi-Fi tool that reads the Wi-Fi chip's bands (iw) is now in the system, so "This computer's Wi-Fi radios" and the radios' bands show on real computers (without it the list was empty).
- New: "This computer's Wi-Fi radios" (Settings › Network › Wi-Fi), a drop-down menu with a check by each of the computer's own Wi-Fi radios (2.4 / 5 / 6 GHz) that is on. Only an administrator can change it, with their password, and Rudolf OS never changes it by itself.
- Security: Library web apps run in a sandbox of their own (no access to the desktop, its storage or rudolfd), talking to it only through the game kit's messages; an app from an outside developer gets only what it asks for and you allow when you first open it (saves, game controllers, full screen). Needed before apps from outside developers can be in the Library.
- New: an official recovery system on every installed computer: the newest official release that started successfully is kept (without using extra room), and Recovery mode starts it. Only releases signed with the official key ever become the recovery system.
- New: Developer mode (Settings › Update and recovery, administrators): install your own Rudolf OS builds, signed with your publisher key, from your own address, after a strong warning, a typed confirmation and the password. Settings › About says whether the running system is the Official Rudolf OS or a Custom build, and with which key.
- New: Return to official Rudolf OS (Settings › Update and recovery, and offered in Recovery mode): Developer mode off, the official Rudolf OS at the next restart, keeping your accounts, files and apps or erasing everything; the custom build is removed once the official one has started.
- New: User Settings › Developer: make a publisher key for your own games and builds. Its private half is kept only in a backup file protected by a passphrase; the account keeps the public half and its fingerprint.
- New: docs/custom-builds.md, how to make your own Rudolf OS (keys, update address, Library) and go back to the official one; its commands are checked in CI.
- New: packages from outside developers, through a chain of trust: the Rudolf OS Library certifies a developer (their key and the names they may use); their apps install only as desktop apps in the sandbox, under those names; the Library can revoke a developer or a package, which is then disabled on every computer at its next check.
- New: video calls: with the Lite engine, Google Meet, Zoom's web client, Teams and other call sites open in Chromium's window (Ubuntu's WebKitGTK has no WebRTC); test calls on both engines in CI.
- New: "In a call" in the taskbar (🎙️ while an app uses the microphone; one click mutes it for everything); a call keeps the screen saver, the lock and sleep away; changing the sound output moves the call too, and a headset plugged in takes over.
- New: cellular modems are recognised (ModemManager, started only while a modem is plugged in): Settings › Network shows each one with its SIM, operator and signal. Connecting with a SIM comes in 1.6.0.
- New: Share this connection (Settings › Network, administrators): the computer's Wi-Fi becomes a hotspot (WPA2/WPA3) for other devices, sharing a cable, a phone's USB tethering or a modem (or the Wi-Fi itself on chips that can do both). Off by default and after a restart.
- New: Settings › Apps › Calls to phones: what Google Voice, Zoom Phone and Teams Phone need to call phone numbers; a phone number clicked on a web page asks how to call it (Google Voice, Teams, the phone on the desk, or copy it), once if you like.
- Changed: Chromium comes only from Ubuntu's open-source Chromium (the snap). When it cannot be fetched, the release keeps the Chromium it has, instead of taking another kind of browser; it never goes back to an older version.
- Fixed: when a system file does not match its release, the start-up and Task Manager say so plainly, with its size, instead of a low-level error.
- New: on the Native desktop (test), Oracle runs in Rudolf OS's own Chromium with real browser tabs, as on Standard: websites open as real pages, sign-ins are kept in the same place as on Standard, and one Chromium serves every Oracle window, started with the first and closed with the last. Its windows are framed by the native desktop like every other app; without Chromium, Oracle opens as before and says so once (plan 12.3c).
- New: on the Native desktop (test), an app opened from Oracle (a downloaded file, a link to another app) opens in a window of its own, as from any other app (plan 12.3c, step 5).
- New: on the Native desktop (test), Oracle's notifications show in the screen's corner and in the notifications' centre like every other app's, and clicking one does what it says (plan 12.3c, step 5).
- Fixed: on the Native desktop (test), Ctrl+W in a website in Oracle closed Oracle's whole window, and Ctrl+Q closed every Oracle window. Oracle's keys now work as on Standard: Ctrl+W closes the tab, Ctrl+T opens one, Ctrl+Shift+N opens a private window of its own, and Ctrl+Q and Alt+F4 do what they do on Standard (plan 12.3c, step 5).
- Fixed: on the Native desktop (test), the desktop's own full screen in Oracle's window (a video or a game shown full screen by the desktop) filled only Oracle's window. It now fills the screen, as on Standard.
- Fixed: on the Native desktop (test), Open with in Oracle or in another app's window opened the chosen app inside that window. It now opens the file in a window of its own, as on Standard.
- Fixed: on the Native desktop (test), a website's download could be taken by two windows at once, one saying it was saved and the other that it stopped. Oracle files every download, as the desktop does on Standard.

## 1.5.8 (2026-11-12)
Summary: Diagnosing a computer that does not start, full rescue sticks, Oracle's tabs in the Lite desktop, mobile data, Android phones and tablets, and new dynamic backgrounds (docs/plan-1.5.8.md)
- Fixed: when the memory guard ends a web page, the desktop now leaves full screen at once and says so, also when only a frame inside a page was ended (a game on a website), which left the screen full screen on a broken frame before.
- Fixed: a page closed to free memory while full screen (a game in an Oracle tab) left the screen full screen and black, and Ctrl+Alt+Del's Task Manager opened behind it. A tab that ends now leaves full screen, and Task Manager and the shutdown dialog leave full screen first. Settings pages also no longer react to changes on a page shown before them.
- Fixed: the moving parts of the dynamic backgrounds (northern lights, petals, lanterns) kept running behind games and over a picture of your own, which made Friday Night Funkin' choppy. They now run only when they can be seen, stop in power saver, and use half the frames on battery. Choosing a dynamic background now puts it on the screen even when a picture was set. Fixed: System health showed memory 1,024 times too large ("1201.3 GB of 3415.5 GB"). The battery's time left now follows the power used over the last few minutes, not one moment's reading.
- New: Make a Rudolf OS USB stick makes a full rescue stick, or none. It checks the stick's size before erasing anything, keeps the system it copies a second time as the stick's rescue system (no extra room; updates on the stick never change it), and starts that rescue system when no updated system on the stick can. A stick that could not be finished is cleared instead of being left half-made. Settings › Storage says what each plugged-in Rudolf OS stick holds, and a boot-files-only image says so in its boot menu.
- New: games from the Rudolf OS Library, starting with Fault Lines (a logic puzzle: clear the ground without opening a fault; three fields and a Daily one). It is in the Start menu and App Store › Games, and downloads its small package (16 KB) the first time. Best times are kept with your account, and the game pauses when its window is minimised or the computer locks.
- New: Night Flight, a bullet-hell shooter from the Rudolf OS Library: Rudolf flies up through a winter night firing lasers from his glowing nose, charges a piercing beam, grazes bullets and saves corrupted friends. Stages 1 and 2 with their bosses (more to come), Story, Practice and Score Attack, three difficulties, and your last flight to watch again. Keyboard, controller or touch; in the Start menu and App Store › Games.
- New: Frost Barricade, for older players (cartoon horror and combat), from the Rudolf OS Library: hold a barricade against corrupted elves for twenty-five nights, through fog, blizzards and a full moon, with a weather radio,, with nine winter weapons, days of repairs, searching and training, and survivors who guard, repair or scout. In the Start menu and App Store › Games.
- New: Logic Pack, puzzles from the Rudolf OS Library, made fresh every time with exactly one answer: Sudoku, Picture Grid (nonograms: fill the cells the numbers describe to find a picture) and Cages (each number once per row and column; cages add, take away, multiply or divide to their targets). Easy, Medium, Hard and a Daily puzzle of each kind, the same for everyone. Notes, undo, and hints that point out a wrong entry or do the next step and say why. The puzzle you are on and your best times are kept with your account. In the Start menu and App Store › Games.
- New: Block Drop, a falling-blocks puzzle from the Rudolf OS Library: fill rows to clear them, and watch for prisms, which burst every block of their colour so the blocks above tumble down and new rows clear in a chain. Classic gets faster as you go, Relaxed keeps one speed, and the Daily game is three minutes on the same blocks for everyone. Each colour has its own mark, so colour is never the only clue. Keyboard, controller, mouse or touch (swipe to move, tap to turn, flick down to drop); in the Start menu and App Store › Games.
- Changed: Frost Barricade is now **25 Days**: a grittier look, an angular Rudolf like Rudolf OS's portrait, Rudolf moving up and down behind a longer barricade, shots that fly past the crosshair, unlimited ammunition, faster elves, and survivors who miss until trained and panic when the barricade is nearly gone.
- New: with the Lite desktop, Oracle's tabs are real browser tabs again (WebKit pages): websites open inside Oracle, signing in works, and only sites that need Chromium (Netflix, Spotify, Disney+ and other protected video and music) open in Chromium's browser window. Oracle's menu has "Open in Chromium" for any page.
- New: Oracle's menu › Sign-in with FedCM: Chromium's own way for "Sign in with Google" buttons, off by default (on some computers Google's sign-in through it stopped on a blank page). It applies to the browser window and to Oracle's tabs on the Standard desktop.
- New: mobile data. A hotspot's or a phone's USB tethering, a cellular modem or a USB network adapter plugged in at any time gets connected by itself ("📱 Phone connected"). Hotspots and phones that use RNDIS, NCM, MBIM or EEM, iPhones' tethering, and QMI modems are supported.
- New: metered connections. Cellular modems, tethered phones and networks that say so (Android hotspots) are metered by themselves, and any network can be set in Settings › Network › Metered connection. On a metered connection updates are found but not downloaded by themselves, and Linux apps and Debian are not updated in the background; Settings shows the data used this month.
- New: opening an Android app (.apk) shows what it is (its name, version, the Android it needs and what it asks for) without running it, and offers what works now: the app on your phone through Phone screen, its web version, or the App Store.
- New: Phone screen shows an Android phone's screen in a window, used with this computer's mouse and keyboard (scrcpy, from Linux). It needs USB debugging turned on by the phone's owner; Rudolf OS never changes anything on the phone.
- New: tablet mode, by itself on a touch-only screen or in Settings › Display: each window fills the screen, the taskbar becomes a dock, swipe up from the bottom for Start and in from the right for notifications.
- New: the browser version of Rudolf OS can be added to a phone's or tablet's home screen, and opens without a connection.
- New: System health › Last starts shows how each of the last four starts went, from logs kept on the disk (they outlasted no restart before).
- New: holding Ctrl+Alt+Backspace for a second starts the desktop again with the standard engine, when the desktop shows nothing or keeps restarting.
- Fixed: a sound chip that did not answer at start-up (no sound after forced power-offs) is reset once by itself; the self-test says when it is still silent.
- Fixed: a big web game loading (Friday Night Funkin' on Newgrounds, at a song's loading screen) was ended by the memory guard after a moment's low memory, while most of the swap was still free and nothing was stalled. A page is now ended for "thrashing" only when the system really stalls, the swap is nearly full, or under 4% of the memory is left.
- Fixed: YouTube's full screen in Oracle went straight back to the normal size. Chromium let pages in Oracle's tabs go full screen only if Rudolf OS's tab shell allowed it for websites, and it allowed it only for itself, so Chromium cancelled every request at once. Websites now go full screen the real way (Chromium's own "press Esc" notice), including sites with strict security such as YouTube, where Oracle's stand-in could not run.
- Fixed: a website opened in Oracle in the first moments after the desktop started stayed in the old kind of tab (no page title, no Ctrl+T, no full screen); it moves to a real tab as soon as they are ready.
- Fixed: signing out (or the end of a child's time) closed Oracle's windows but left their pages running, hidden.
- New: Display Properties › Lock and sign-in screen: the background (the desktop's, a picture of your own, or a colour), blur, darkening, clock size, position, and whether the account's picture and name show. The sign-in page now has a clock too. It sits with the other background settings, right after the colours.
- New: Glacier Lake, a dynamic background (light and dark): a great cliff of ragged buttresses, a wall of snowy peaks cut by gullies with clouds drifting through them and a forested slope, rocky shores of gravel, boulders and driftwood, and a glowing ice cavern at the foot of the peaks, all mirrored in a rippled turquoise lake; at night a full moon lays a glittering path across the water, its image broken by the ripples, and the northern lights move across the sky and the lake in the accent colour (Normal, Negative or Complementary; Display Properties › Dynamic Backgrounds). New: Spirit Falls, a dynamic background (light and dark): a waterfall behind a vermilion arched bridge where spirit lights drift, lanterns, karst towers in the morning fog, bamboo, palms and a cherry tree in full bloom whose petals blow across on the breeze, over a pool with lily pads and lotus flowers in its middle and right, and fallen petals drifting on its left. In a clearing under the palms stands an old stone statue, mossy, cracked and grown over with kudzu, its carvings glowing faintly: one of the twelve animals of the Chinese zodiac, a panda, an elephant, a leopard or a deer, chosen by your accent colour (the glow takes the accent colour, its negative or its complement; Display Properties). At night paper lanterns rise from behind the cliffs and drift across the sky, in the accent colour by the same choice of rule. Fixed: the dynamic background pictures spilled out of their frames; they are now four to a row. Fixed: on the Lite desktop, Settings pages scrolled sideways and on past their end.
- New: a "Shutting down…" / "Restarting…" screen that covers everything at once; the shutdown tone now plays to the end before the system's safe shutdown turns the power off.
- Fixed: the screen saver did not start after its time. Chromium tells the desktop the pointer moved whenever something under a resting pointer changes (the clock, a widget, a page), and the desktop took that as someone using the computer. Only real movement counts now, and the system's own count of input decides.
- Changed: how the Lite desktop draws follows Settings › Display › Graphics card. By default ("Use it for games and Linux apps") the processor draws, on several cores, and the graphics card puts the picture together and moves it: smooth, without the graphics card's large memory use (some 400 MB at rest on a 4 GB laptop). "Use it for games and the desktop" has the graphics card draw everything; without a graphics card the processor does it all, with lighter effects (no shadows or blurs). The Lite desktop's page also frees memory it can spare from about 250 MB, instead of from about 1 GB.
- Added: Settings › System health › Memory › Log video problems. For the Lite desktop, it writes the video and sound system's warnings and errors to a log that the system report includes (off by default; from the next restart).
- Fixed: with the Lite desktop, YouTube said "Your browser can't play this video": WebKit's streaming video needs GStreamer's Opus and VP9 parsers, which were missing. They are included now, with playback speed and subtitles.
- Fixed: with the Lite desktop, YouTube stopped with "Something went wrong" after a minute or so: it had switched to a format Lite could not play (MP4 with H.264 and AAC, or MP3 sounds). Lite now has FFmpeg's decoders for them, as Chromium does.
- New: orchestral sound cues. Startup's Classic chime and Soft bells, Login success's Classic and Bright ding, Saves & notifications' Classic ding and Gentle bell, and Shutdown's Classic chime and Slow fade now play the melody on bells or a horn over a string chord in bass, tenor and alto, in a small hall, a little longer than before. The earlier sounds stay in Settings › Sound as "… (legacy)".
- Fixed: changes to Oracle's tabs on the Standard desktop never reached installed computers after 1.5.1 (Chromium updates the tabs' app only to a higher version, and its version had stayed the same). Every release with changes to them now raises it, so YouTube's full-screen fix and the earlier fixes to Oracle's tabs arrive with the next update.
- Fixed: even with a higher version, Chromium (157) never replaces a tabs' app it installed from its file ("App is already installed"), so the computers kept the tabs of 2026-11-01. At start-up the session now compares Chromium's copy with the system's and, when they differ, replaces it once (rudolf-shellfix, through Chromium's remote-control pipe; no network port). Websites in Oracle's tabs ask to sign in again that once, and a notification says so.
- Fixed: the Lite desktop never drew with the GPU: GTK checks OpenGL through GLX, and the system had no Mesa GLX driver, so WebKit turned its hardware acceleration off on every computer ("No available configurations for the given pixel format"). Mesa's GLX (about 400 KB) is now in the system; the self-test checks it (lite-gpu), and the WebKit check fails if acceleration is turned off again.
- Changed: the development link no longer waits ten minutes in silence when Ask first is on and the desktop is not running: it answers at once that nobody can allow the command.
- Changed: the start-up message about boot files names the drive it is about; Help has a page on starting from a USB stick.

## 1.5.7 (2026-11-11)
Summary: Blitzen diagnostics, and what the 1.5.6 tests taught (docs/plan-1.5.7.md)
- Fixed: the desktop's errors were never written to the system's error log (/run/rudolf/page.log): rudolfd answered the desktop's report as if it were a request to read the log. System health, the system report and the devlink now see them.
- Changed: the Event Viewer's events are kept in your account's folder too (.rudolf/events.log, with your files on the disk), so they outlast the desktop's storage; events from before signing in are written once it is open.
- Changed: Rudolf OS's service log (rudolfd) is kept on the disk for this start and the 3 before it (/persist/var/log/rudolfd.log, .1 to .3), instead of being lost at each restart.
- New: ask Blitzen why something went wrong. Error notifications, problems in System health and errors in the Event Viewer have a "⚡ Why?" button, and System health has "What's wrong with this computer?". Blitzen first shows what it will read (the matching log lines and parts of Rudolf OS's documents) and you can leave anything out; it then explains what happened, the likely cause with the log line it comes from, and what you can do. It changes nothing and runs nothing, and it all stays on this computer.
- New: "Draft a report" under Blitzen's explanation opens Report a problem filled in with it and the log lines it read, for you to check and send yourself.
- New: files that Rudolf OS deletes on its own, not because you deleted them (a file gone from the desktop's view of your folder some other way, or large files cleared from the Trash's store), are kept for 7 days in "Recovered automatically" at the bottom of the Trash, with Restore and Delete now. System health says what went there and why. Files you delete yourself go to the Trash as before.
- New: Settings › System health › "Run the self-test" checks, without changing anything, that Linux apps and Debian's programs see your folders, Downloads, the camera, the battery limit, the compressed memory, the desktop's reserved memory, the logs and the Wi-Fi, and says what failed (with "⚡ Why?"). It is also the command rudolf-selftest.
- Changed: a download the browser held back, or one that stopped arriving, is offered again: its notification downloads it again when clicked, and Downloads (in Oracle) has "Download again" beside every failed download.
- Fixed: unfinished downloads left behind by the browser stayed in the downloads folder for ever (one from November 4 on a test computer). One that has not grown for a day is now removed, and System health says so.
- Changed: Battery care remembers which limits this battery does not keep (some laptops keep only 60, 80 or 100 %) and marks them in the list ("this battery keeps 80 % instead").
- Changed: clearer error messages. The ones you could meet ("write failed (drive full?)", "rpk failed", "no DHCP answer on this network" and others) now say what to do, and clicking the notification opens the Help page about it. "Set up Linux first" now points to Terminal, which has had the Linux tab since 1.5.6.
- New: Task Manager's Apps lists every app and program that runs, also with no window open (Discord in the tray, Steam half-closed, Windows programs in Wine, Linux programs in Debian), with the memory each uses and "End": it is asked to quit, and stopped if it has not after 5 seconds.
- New: when memory runs out and Rudolf OS closes an app with no window open, a notification says so at once ("Discord was closed to free memory").
- New: starting a game while little memory is free and apps run in the background asks first: "Discord is running in the background and uses 640 MB. Close it for the game?"
- New: Settings › System health › Memory: the memory in use, the compressed memory (Automatic, Smaller or Off, applied at the next restart), what was closed to free memory in the last 7 days, and whether apps with no window open may be closed when memory runs out.
- Fixed: what the desktop gets from the internet at start-up no longer fails once and waits for the next turn when the Wi-Fi has no address yet. The update check runs once the computer is online (and a failed check is tried again in 5 minutes, not an hour); the Library's list is not kept empty after an offline try; downloading Flathub's app list or Blitzen while offline waits for the internet and then starts by itself; and a page Oracle could not open offline opens by itself once online.
- Changed: the self-test also checks what Linux apps and games need: /dev/fd and /dev/stdin, stdout and stderr (Steam's interface), game controllers, the Linux apps (also in the encrypted folder), Debian with Wine, the windows on screen, and that the compressed memory has the size set in Memory.
- New: opening an .AppImage, .bin or .run file (Linux programs that need no installing) shows what it is, with Run and "Keep it in the Start menu". It runs in Linux (Debian) from where it is.
- New: Linux programs in Debian can use the camera and game controllers (also Steam Input's virtual controllers), including ones plugged in after Linux started. Cameras now belong to the desktop user's own group, which Debian's user shares.
- New (test): System Settings › Desktop engine: Standard (Chromium) or Lite (WebKit). Lite runs the desktop and its apps in WebKit, a lighter web engine that took about a third of Chromium's memory in a trial, and opens websites in Chromium's own window. The change applies when the computer restarts; if Lite does not start, Standard takes over for that start. Lite's engine (WebKitGTK) is part of Rudolf OS itself, so it works with or without Linux (Debian) and with "Encrypt my data"; videos in H.264 or AAC play only with Standard for now.
- Changed: a USB stick made in Settings › Storage and backup is a rescue stick for this computer. Recovery mode on it starts this computer's own Rudolf OS with safe settings (and the stick's own when this computer has none that can start); a normal start runs the stick's own Rudolf OS. The stick gets the boot files of the system it copies, downloaded when the drive's own are older (on a test laptop, a stick with older boot files could not start Recovery mode at all). Each release now carries its boot files (boot.iso) for this. Help › Starting from a USB stick explains it, with the boot-menu keys and Fast Boot.
- New: Force quit, on an app's right-click menu below Close (a window's title bar and taskbar button, a Linux or Windows program's taskbar button, the Start menu for a Linux app that runs) and in Task Manager's Apps: it ends the app with all its background processes at once, without asking it to quit, for apps that leave something running after they are closed (Steam's helpers, a tray app). For the desktop's own apps it closes all their windows at once.
- New: Task Manager's Processes has End process tree (as in Windows XP's Task Manager): it ends a process and every process it started, and theirs, such as all of Steam's helper processes at once. Processes Rudolf OS needs are left running. End process, End process tree and End now are also on a process's right-click menu.
- Changed: a selected or highlighted item in desktop windows (Settings' pages, File Explorer's files and folders, Task Manager's processes, the network list, menus and others) looks as in the Start menu: the accent colour with white writing, or black writing on a light accent colour. Before, some lists drew a light bar under the dark theme's light writing, and the text could not be read. Hovering over an item tints it with the accent colour and keeps the writing as it was.
- Fixed: coming back to a computer whose screen had locked could show the lock screen twice (on an HP desktop), and the screen saver or the lock could start again just after waking or unlocking. Each idle check now waits at most 4 seconds for the system, one runs at a time, and one that saw you come back while it waited does nothing; waking from sleep counts as you being back; nothing locks by itself for a minute after unlocking (Lock and Windows+L still do). Updates and other background work also wait while the screen is locked, as they were meant to.
- Changed: on the Lite desktop the screen saver draws at most 15 frames a second at a lower resolution, leaving the processor to your apps.
- Fixed: "Sign in with Google" on websites (claude.ai and others) stopped on a blank accounts.google.com window in the browser window (and could in Oracle's real tabs). Chromium's FedCM sign-in is turned off there, so Google uses its usual sign-in window, as in Firefox.
- Changed: with the Lite desktop, the notice when Oracle opens a website in the browser window says why (every website opens there with Lite), instead of speaking of signing in.
- Changed: Task Manager is in the desktop's right-click menu, and Ctrl+Alt+Del opens it too (as Ctrl+Shift+Esc does), also from a game or an app in front: the desktop comes forward with it.
- Changed: Task Manager opened with Ctrl+Alt+Del or Ctrl+Shift+Esc comes up above every window and stays there (Always on top), and while it is open the desktop's processes get the processor and the disk first, so a program that is using up the computer can still be found and ended. Closing it puts everything back. Opened from the menus it is an ordinary window.
- Fixed: a window opened later no longer comes up over the windows set to Always on top.
- Fixed: with the Lite desktop engine, dropdown menus (for example in System Settings) looked blank in the dark theme: WebKit drew them white with light text. They now look as they do with Standard.
- Fixed: with the Lite desktop engine, a website opened from Oracle could open its browser window behind the desktop, so nothing seemed to happen; Oracle's "Show it again" brought it up.
- Fixed: with the Lite desktop engine, the desktop restarted every few seconds with "Real browser tabs are ready": it offered Chromium's one-time restart into real tabs, which Lite does not use. Lite no longer offers it.
- Fixed: the Lite desktop engine (WebKit) closed as it started on real computers: a graphics library it loads while running (OpenGL ES, libGLESv2) was missing from Rudolf OS. The self-test now checks for it, and the release check runs Lite from the system itself, so a missing library is caught before a release.
- Fixed: a desktop engine that cannot start no longer leaves the computer stuck. Lite (WebKit) that closes 3 times in a row as it starts, or that has not reached the sign-in screen when the computer is switched off, is turned off for good: Standard is used from the next moment on, and System Settings › Desktop engine says when and why. Choosing Lite again tries it once more. (On a test laptop, Lite closed as it started every few seconds and the computer never reached the sign-in screen.) The same goes for Oracle's real tabs (the shell): if it keeps closing, or the desktop asks for it again and again, the desktop page is used by itself until the next start.
- Fixed: a system update that cannot start because part of it is missing now goes back to the previous system by itself, instead of stopping at "this drive has boot files only".
- Changed: Recovery mode starts this computer's installed system with safe settings (the standard desktop engine, no shell, safe graphics) and changes nothing. Before, it started the drive's own system, which most installed computers do not have ("this drive has boot files only"), or a USB stick's older system with this computer's newer files. Recovery mode works this way with boot files from 1.5.7 on (Settings › Update and recovery › boot files).
- Fixed: a Rudolf OS started in Recovery mode, or running from a USB stick or a disc on a computer where Rudolf OS is installed, no longer updates the installed system (Settings says why). On a test laptop, a rescue stick put an update in place that needed the stick, and the laptop could not start without it.
- Fixed: an update never counts on a USB stick or disc staying plugged in: a part it shares with one is copied onto the computer's own drive, and an update is only made ready to start once every part of it is there.
- Under the hood: a review of what rudolfd keeps in memory between requests (each request is a process of its own, so a value kept in one was lost in the next, as with Downloads in 1.5.6): every such value is now listed with why it is safe, and a test fails when a new one is added without that review.
- Under the hood: Blitzen can read what this computer recorded (the health log, the service log, the desktop's errors, the last task's log), with lines that carry a password, token or key left out, and Rudolf OS's own documents (its plans, this list of changes and the Help pages), searched on this computer. Nothing is sent anywhere; the diagnostics that use them come next.

## 1.5.6 (2026-11-10)
Summary: your files on the disk (docs/plan-1.5.6.md)
- Under the hood: Rudolf OS can keep each account's files as real files on the disk, encrypted with that account's own key and unreadable while it is signed out.
- New (beta): accounts keep their files on the disk. Saving writes only the files that changed, large files have no size limit, and Linux apps see the same Documents, Pictures, Music and Videos.
- New (beta): an account from before 1.5.6 moves its files to the disk once, in the background after signing in. Everything is read back and compared before the switch; a move that does not arrive whole changes nothing and is tried again at the next sign-in. The old copy is kept for 7 days, so going back to 1.5.5 still finds your files.
- New (beta): with your files on the disk, the Trash still gives back large files (they wait in your folder's own Trash until it is emptied), backups carry your home, a backup restored on another computer fills your folder there, and administrators can open, change and close other accounts' files as before.
- Changed: Power and battery is in Settings › System health, below the summary, instead of System Settings. The battery on the taskbar, User Settings' link and the Settings search go there.
- Changed: Battery care stops charging at 70 %, 80 %, 90 % or 100 % (it was 60 %, 80 % or 100 %). A limit of 60 % set before is kept as 70 %, the nearest choice, not raised to 100 %. If the battery reports a different limit than the one chosen (some batteries take only certain limits), Power and battery says so.
- Fixed: Bluetooth's page could fail when another Settings page was opened before it had loaded, and the encryption page when Rudolf OS gave no list of moved folders.
- Fixed: Oracle's Downloads page still pointed at C:\DOWNLOADS, which 1.5.5 replaced with each account's own Downloads: "Open" gave 404 Not found and "Open Downloads folder" gave Folder not found. Both go to your Downloads now, and a file kept on the disk opened from Oracle opens the way File Explorer opens it. Small files Oracle downloads itself go straight into your Downloads.
- Changed: opening a Debian package (.deb, such as Discord's) says Rudolf OS does not install packages from a file yet, and offers the App Store, where most such apps (Discord among them) are.
- Changed: with your files on the disk, Linux apps' Downloads is your own Downloads, like Documents and Pictures. Nothing is copied back and forth any more. Copies the earlier 1.5.6 beta had made of your downloads in the Downloads folder shared by Linux apps are removed at sign-in (only exact copies), and files Linux apps saved there move into your Downloads when the computer has one account. Website downloads still arrive in a separate folder first, where they are checked. (Fixed in the second beta: with "Encrypt my data" on, that separate folder was not set up, because the encrypted folder is still locked at start-up, so website downloads could not be saved. Fixed again in the third beta: rudolfd forgot the separate folder after each request, so with your Downloads shared with Linux apps it looked for new downloads in the wrong place.)
- Fixed: waking the computer from sleep restarted the browser (closing every window), because the desktop's "I'm alive" signal was as old as the sleep. The desktop now gets 90 seconds after waking to answer.
- Fixed: with your files on the disk, the old two-way copying between your Downloads and Linux apps' Downloads could still run when your Downloads could not be shared with Linux apps directly, and it deleted files it thought an app had deleted (on the Vivobook, DISCORD.DEB and an installer). It never runs for files on the disk now.
- Fixed: a Linux app put on the desktop (Discord from the App Store, say) showed the penguin instead of its own icon. It now shows the app's icon, as the Start menu and the taskbar do. (An app installed from a Linux package, such as Discord's .deb, showed its icon at full size, over the other icons; it is icon-sized now.)
- Fixed: no app could use the camera on an installed Rudolf OS (the Vivobook's built-in webcam, a USB webcam): the camera's device belonged to the system only. Cameras now belong to the video group the desktop is in.
- Fixed: programs in Linux (Debian), Wine among them, did not see your Documents, Pictures, Music, Videos and Downloads as they are since 1.5.6, and with "Encrypt my data" on they could not open Downloads at all. They now see the same folders as the rest of Rudolf OS, also after switching accounts.
- Fixed (third 1.5.6 beta): the installation wizard said a package in Downloads was "not a package in your folders": it gave the file's place in your account's folder, which Linux does not use. rudolfd now turns it into the name Linux sees.
- New: installing apps from files. Opening a Linux package (.deb, such as Discord's) shows what it is and installs it into Linux (Debian) with what it needs, with a progress bar; its app is then in the Start menu, and the wizard offers to open it or put it on the desktop. An iPhone or iPad app (.ipa) is explained: it cannot run outside Apple's devices. AppImages, .bin installers and Android apps follow.
- Changed: the Command Prompt and the Linux terminal are one app, Terminal, with the Command Prompt's icon. Each is a tab: ＋ opens either. Terminal opens on Linux when Linux is set up, otherwise on the Command Prompt (also in a web browser). Lua programs, .BAT files and rpk open a Command Prompt tab. Its desktop icon keeps its place.
- Changed: the Developer Console is out of the Start menu unless Settings › Apps › "Show developer tools in the Start menu" is on. It is always in Task Manager and in search.
- Changed: installing a Linux package also adds what it recommends once the package itself is in (Steam's package adds Valve's own source, whose 32-bit libraries can only be found then).
- New: Windows programs (.exe, .msi) open in the installation wizard: an installer runs with Wine and the programs it installs are offered (Open, Put on the desktop) as they appear; another program runs, or can be installed anyway. Without Wine (or Linux), the wizard sets them up first.
- Fixed: the Install button on Flathub's website (in Oracle) gave "This site can't be reached". Its link, and a downloaded .flatpakref file, now open that app's page in the App Store.
- Fixed: /dev/fd, /dev/stdin, /dev/stdout and /dev/stderr were missing. Steam (from the App Store) failed to start its interface because of it, and scripts using them failed too.
- Fixed: Alt+F4 with the desktop in front closed the desktop's whole window, back to the sign-in screen. It now closes the window in front, as everywhere else.
- Changed: when memory runs out and no web page can be closed, an app with no window open (Discord in the tray, say) is closed instead, never the app or game in front. System health says which.
- Changed: the compressed memory (zram) is as large as the computer's memory instead of half of it, so it can hold twice as much (on the Vivobook, Steam, Discord and a game filled the old one).
- Changed: while an app or game is in front and memory ran short, the desktop gets 5 minutes instead of 2 to answer before its browser is restarted (closing every window).
- Fixed: the Weather widget said "Weather needs an internet connection" for 15 minutes after start-up when the desktop was ready before the Wi-Fi. It now tries again after 20 seconds, then 1, 2 and 5 minutes, and at once when the computer is online.
- Fixed: a prompt that needs you (the development link's "Allow this command?", "Allow a remote connection?") waited behind a full-screen game or app where it could not be reached. It now comes to the front, and the app comes back once you answer.
- Fixed: an installer's window could stay hidden behind the desktop (Starport's installer in Wine: its wizard belongs to another window). A window's dialogs now stay above it with the keyboard, and a dialog whose owner is hidden is shown as a window of its own. The installation wizard has "Show the installer" and "Stop the installer".
- Fixed: Chromium's own shortcuts could close, reload or cover the desktop: F5 and Ctrl+R reloaded it (every window lost), Ctrl+H, Ctrl+J, F1 and others put Chromium's pages over it, Shift+Esc opened Chromium's task manager. None of them acts on the desktop now; the desktop's own shortcuts still work. In Oracle's tabs Chromium's pages never open from a website, and Ctrl+Shift+R and Shift+F5 reload the tab.
- New: File Explorer sorts in every view (Sort by Name, Date modified, Type or Size, with the direction next to it), and remembers each folder's order for your account. Downloads opens newest first. View › "Folders first" can be switched off, and "Use this order for all folders" sets your default.
- New: favourite files. "Add to favourites" works for files too; they are listed in the sidebar below your favourite folders and open in their app. A favourite follows its file when you rename or move it in File Explorer, and stays greyed when the file is gone, with "Remove from favourites".
- New: Settings › Storage and backup says what fills the computer's disk, largest first: your files, other accounts' files, Downloads, the Trash, Linux apps, Steam's games, Linux (Debian), Emu's games, Blitzen's model, the system and everything else, each with what you can do about it (Open, Manage, Open Steam). "The disk is almost full" opens it.
- New: the Trash shows its size (on the desktop and in its window, large files at their size on the disk), and Settings › Storage and backup can delete items for good once they are older than 1, 14, 30 or 60 days (Never by default; each account its own), with one notification a day at most.
- New: File Explorer's "Everywhere" search looks in the folder you are in first, then the rest of C:, then plugged-in drives (by name, at most 3 folder levels and 2,000 files each), with filters for the type (documents, pictures, music, videos, archives, programs) and when it changed. Results show where each one is and appear while it looks; it can be stopped, and shows 1,000 at a time with "Show more".
- New: Rename… with several files selected renames them together: a pattern ("HOLIDAY ###" gives HOLIDAY 001, 002…, each keeping its extension) or find and replace, with every new name shown first. Names that would clash are shown in red and nothing changes until they are fixed; one Undo puts all the names back.
- New: Find duplicates (a folder's menu in File Explorer, and Settings › Storage and backup) finds identical files (the same size and SHA-256, also for files kept on the disk), suggests keeping the newest of each, and moves the others to the Trash only when you ask.
- Fixed: most accounts' files did not move to the disk on 1.5.6 ("Your files stay where they were" at every sign-in): account ids with capital letters were refused. Found by the new QEMU test of the move (t156).
- Fixed: the move of an account's files to the disk stopped at its large downloads when the account's id had capital letters (their downloads folder is in lower case), and a move that did not finish left the account's folder unlocked after sign-out. Found by QEMU t156.
- Fixed: when Linux (Debian) was started after signing in, the account's folders stayed in use after sign-out, so the names of its folders and files could still be listed (their contents could not be read). Found by QEMU t156.
- Fixed: restoring a backup after the account's folder on the disk was removed did not bring the files back: the large files, which backups do not hold, stopped the move. They are now left out.
- Fixed: closing Steam or Discord could leave the screen white for over a minute and then go back to the sign-in screen: the desktop's memory had been pushed into the compressed swap behind them. The desktop now keeps its memory (a memory group the system frees last), a reserve of free memory is kept for the graphics driver, and the watchdog waits up to 5 minutes while the desktop is still reading its memory back instead of restarting it after 1 minute. And closing a game no longer restarts the desktop the moment it comes back: behind a game it is not judged at all, and back in front it has a minute to answer.
- Fixed: the power button signed you out before asking what to do, so Cancel left you at the sign-in screen. It now asks first: Cancel goes back to the desktop as it was, Shut down and Restart sign out once chosen, and Sleep keeps you signed in behind the lock screen. The same for Start › Shut down.
- Fixed: the Wi-Fi dropped every open connection whenever it moved between the router's 2.4 and 5 GHz radios. A short drop now keeps the network address (and renews it on the same network); the Wi-Fi looks for a better radio only when the signal is weak; Realtek rtw88 Wi-Fi chips (RTL8821CE and others) no longer use PCIe link power saving, a known cause of drops. When a change of radio fails and the Wi-Fi sets the network aside (on the Vivobook for 5.5 minutes), Rudolf OS takes it back within about 25 seconds. A radio of the router that does not answer is left out for the rest of the session (on the Vivobook the 2.4 GHz one, tried twice in 25 minutes, which disconnected a game), and allowed again if the Wi-Fi stays off the network for more than 10 seconds.
- Fixed: Linux apps' icons (Discord, Steam) could stay a penguin for the whole session after one failed request; the icon is now asked for again. With Encrypt my data, Linux apps also went missing from the desktop and the Start menu after a restart (their list was asked for before sign-in opened the encrypted folder): the list is now kept and asked for again after sign-in, and their pictures drawn at once. The same for Debian's apps and Windows programs (Starport GE).
- New: Settings › Display Properties: 16 accent colours (8 before), and the accent colour on the taskbar and on the desktop icons, each with its own tick box and a choice of Normal, Negative or Complementary. The 16 colours stay on one row, a little smaller when the window needs it.
- New: Settings › Display Properties › Taskbar › Style: Standard, Wireframe (outlines on a see-through bar), Monochrome (greys), Candy (glossy, round buttons) or Retro (raised and sunken edges on silver); each in the accent colour when that is ticked for the taskbar.
- Changed: the Start button and the "Rudolf OS 1.5.6" button beside it are one button: the logo with the name and the whole version, which opens the Start menu (Settings › About stays in Settings and the Start menu). On a taskbar at the left or the right the version is under the logo.
- New: every app in the Start menu has the same right-click menu: Open, Pin to taskbar, Add to (or Remove from) desktop and Properties, with Uninstall… for Linux apps from Flathub. Before, Linux apps and Windows programs had none and Emu only Open. Properties shows the app's details: what kind of app it is, its address (which File Explorer opens, to look at), its size on disk, the file types it uses, its program file, version, publisher, ID, and its pinned and desktop state.

## 1.5.5 (2026-11-08)
Summary: each account has its own Downloads, choose the app shortcuts on your desktop, and the Trash's tooltip says what is in it
- Changed: each account has its own Downloads again (C:\USERS\<name>\DOWNLOADS), encrypted with its home folder; large downloads are kept on the disk in the account's own folder. From 1.2.7 to 1.5.4 every account shared C:\DOWNLOADS. At the first start of 1.5.5 that folder goes to its owner when the computer has one account; with several, it stays readable by all as C:\SHARED DOWNLOADS (BEFORE 1.5.5) for an administrator to sort out. Nothing is deleted.
- Changed: a download that finishes while nobody is signed in waits, and goes to whoever signs in next. The guest's downloads are deleted when the guest signs out.
- New: app shortcuts can be taken off the desktop: right-click › Remove from desktop, the Delete key, dropping the icon on the Trash, or File Explorer's Desktop folder. The app stays in the Start menu.
- New: right-click an app in the Start menu › Add to desktop (or Remove from desktop). Apps without a desktop icon of their own get one. Before, Add to desktop only said "Already on the desktop".
- New: Desktop icons… (in the desktop's right-click menu and in File Explorer's Desktop folder) lists every app with a tick for those on the desktop, and Restore the standard icons. Each account keeps its own choice.
- New: File Explorer › right-click › Copy to desktop.
- Changed: My Computer and Programs cannot be dropped on the Trash (hide them from their menu instead). Desktop icons… lists the desktop's own icons by name, My Computer among them, and the notification after removing an icon puts it back with a click.
- Fixed: the Trash's tooltip kept saying "The Trash is empty" after something was put in it.
- Fixed: the built-in microphones of AMD laptops (1.5.4) were found but not offered to apps: their sound card did not open with ALSA's use case files, so it is opened with the sound server's own settings instead (found on the ASUS Vivobook Go).
- Fixed: after a restart, Downloads was only looked after once something was downloaded, so downloads from before 1.5.5 did not move into your own Downloads, and lost entries were not found again (found on the ASUS Vivobook Go).
- Fixed: some downloads (for example Discord's and Steam's .deb files) stopped with "the site may offer it over an insecure connection": the browser was holding them for a confirmation it cannot ask for. It no longer does (Rudolf OS checks every file itself), and the message says what happened.
- Fixed: Downloads no longer lists downloads as "Downloading…" for ever (from before a restart, or cancelled by the browser), and a saved file is no longer listed with another download's address.
- Fixed: a download whose entry in Downloads was lost (for example one that finished while nobody was signed in) is listed again by itself, after the antivirus has checked it.

## 1.5.4 (2026-11-08)
Summary: Bluetooth on computers with an Intel, MediaTek, Qualcomm or Realtek chip, sound on laptops with an Intel sound processor or speaker amplifiers, the built-in microphones of AMD laptops, Windows games through Steam's Proton, and Thunderbolt and USB4 docks and displays
- New: Bluetooth works with Intel chips (the Bluetooth half of Intel Wi-Fi cards: 8260, 8265, 9260, 9560, AX200, AX201, AX203, AX210, AX211, AX411, BE200, BE201 and newer), MediaTek MT7921, MT7922 and MT7925, and Qualcomm chips on USB, as well as Realtek (1.5.1). Not yet tried on a computer with these chips: if Bluetooth does not appear, Settings › Devices › Not supported yet and Report a problem say what the computer has.
- New: Bluetooth built into the board on a serial line (UART), found in inexpensive laptops and tablets (Realtek RTL8723BS and RTL8723CS, Broadcom, Intel, Qualcomm).
- New: the built-in microphones of AMD laptops whose microphones are wired to the AMD audio processor (ACP): Ryzen 4000 and 5000 (Renoir, Cezanne), 6000 and 7x20/7x30 (Rembrandt, Mendocino: the ASUS Vivobook Go among them), and 7040/8040 (Phoenix, Hawk Point), where the laptop is known to the kernel or its firmware says so.
- Changed: Settings › Sound offers only sound cards that play as outputs, and lists the microphones it found ("Built-in digital microphones (AMD audio processor)").
- New: sound on laptops whose speakers and microphones go through Intel's sound processor (SOF): 11th to 13th generation Core (Tiger Lake, Alder Lake, Raptor Lake; Elkhart Lake) and Core Ultra (Meteor Lake, Arrow Lake, Lunar Lake, Panther Lake), including SoundWire laptops. Settings › Sound names it ("Intel sound processor (SOF)"). Not yet tried on such a laptop.
- New: the speaker amplifiers of many ASUS, Lenovo, HP and Dell laptops (Cirrus CS35L41, CS35L54 and CS35L56; TI TAS2563 and TAS2781), without which the speakers stay silent or very quiet while headphones work.
- New: a sound card that appears after start-up (Intel's sound processor once its firmware runs, a USB headset or speaker) is ready to use by itself, and one that is unplugged goes away from the list. Sound processors and USB sound cards are set up with ALSA's use case files, as on other systems; the HD Audio of most computers (the Vivobook's among them) is set up as before.
- New: Windows games through Steam's Proton. Installing Steam from App Store › Games also installs the 32-bit graphics drivers Proton needs (a Steam installed earlier gets them the next time it is opened), and Rudolf OS gives games what Proton expects: NT synchronization (ntsync), more memory maps and more open files.
- New: Steam's card in App Store › Games says whether this computer's graphics have the Vulkan that Proton needs, and why not when they do not (drawing with the processor, Intel graphics before Broadwell, older NVIDIA cards, old Radeon cards, virtual machines); that games whose anti-cheat allows Linux work and others (Valorant, Fortnite, Call of Duty) do not, with cloud gaming for some of those; and how much space is free for games.
- New: Steam can keep a game library on a USB drive or a second disk (Steam › Settings › Storage).
- New: game controllers work in Steam (Steam Input) and in Linux games: Xbox, PlayStation 4 and 5, Switch and Steam controllers, by USB and by Bluetooth. Keyboards and mice stay out of apps' reach.
- Fixed: PlayStation 4 and 5 controllers ran as plain HID devices (no light bar, touchpad, motion or rumble): their driver was left out of the system without a word. It is now checked when Rudolf OS is built.
- Changed: notifications wait in the notification centre while a Linux app's window is full screen (a Steam game, Big Picture, a Windows game in Wine), as for full-screen pages.
- New: Thunderbolt and USB4 docks, displays and devices that use PCIe over the cable (external drives and cards), and the Aquantia network chip of many docks. Where the computer protects its memory from devices on the cable (DMA protection), they are allowed by themselves; otherwise a new device asks once, an administrator allows it, and it is allowed by itself from then on. Settings › Devices lists them, with Forget.
- New: USB-C ports are managed by Rudolf OS (UCSI), and displays work through USB-C (DisplayPort alternate mode) where the port supports it.
- New (preview): the first part of built-in cameras on newer Intel laptops (Intel's camera processor IPU6 and IPU7, the camera's power and light, and the common sensors). Apps cannot use these cameras yet: that needs a later update. Until then Settings › Devices › Not supported yet lists the camera. USB cameras work as before.
- New: Settings › Security › Health log notes each package installed, updated or removed from the Rudolf OS Library, and each one refused (for example one signed by the Library that tries to bring a program).

## 1.5.3 (2026-11-07)
Summary: USB Wi-Fi adapters with Ralink and MediaTek RT2800 chips, a choice of Wi-Fi adapter, and a list of the devices that have no driver yet
- New: USB Wi-Fi adapters with Ralink and MediaTek RT2800 chips work (RT2770, RT2870, RT3070, RT3071, RT3072, RT3370, RT3572, RT3573, RT5370, RT5372, RT5572: most inexpensive Wi-Fi dongles), and the same chips as cards inside older laptops (RT2860, RT3090, RT3290, RT5390 and others).
- New: Settings › Network › Wi-Fi: with a USB Wi-Fi adapter next to the built-in one, choose which one to use. Rudolf OS remembers it, uses it whenever it is plugged in, and goes back to the built-in Wi-Fi when it is unplugged.
- Fixed: the RT2800 driver was asked for but left out of the system without a word. Every Wi-Fi driver is now checked when Rudolf OS is built, so none can go missing again.
- New: Settings › Devices › Not supported yet: the parts of this computer that Rudolf OS has no driver for yet, built in or plugged in (for example a Wi-Fi card, a sound processor, a camera or a fingerprint reader), or that every device has one. Report a problem includes the list, and the health log notes it the first time Rudolf OS starts on a computer.
- New: Settings › Devices shows each USB device's speed and the port it is in ("USB 2.0, 480 Mbit/s, in a USB 3 port (10 Gbit/s)"). A USB device that does not say what it is (most Wi-Fi dongles) is named by what it calls itself.
- Fixed: Make a Rudolf OS USB stick could report a stick as ready that would not start ("this drive has boot files only"): made from an installed Rudolf OS, the stick needs that system copied onto it, and once it was not. The stick is now checked before it is called ready: its system must be complete and read back the same as this computer's, or it says what went wrong.
- Fixed: Install here from a Rudolf OS USB stick made by Make a Rudolf OS USB stick (or from an installed Rudolf OS) installed only the boot files, and the computer stopped at "this drive has boot files only". It now copies the running system too, and checks it before saying Rudolf OS is installed.
- Fixed: Shut down, Restart and Sleep no longer cut off a job that would be left half done: making a USB stick, installing, writing boot files, setting up a drive for your files, a system update or encrypting your files. Rudolf OS says what it is still doing; "Restart anyway" (and the like) is there if you really mean it. A restart in the middle of Make a Rudolf OS USB stick had twice left a stick without its system.

## 1.5.2 (2026-11-06)
Summary: the Rudolf OS Library: Quake and Emu download when you first need them, and every update is smaller; Game Boy games in Emu's library; Windows games get the keyboard and full screen
- New: App Store › Rudolf OS Library, a catalog of apps made for Rudolf OS that not every computer needs. Each shows its size, description and licence, with Get, Open, Update and Remove. The Library has its own signing key: it can add apps, but it can never change Rudolf OS itself.
- Changed: Quake's free game data and Emu's Nintendo DS player moved into the Library. They download (21 MB and 0.4 MB) the first time you ask for them, so every desktop update is about 12 MB smaller. SNES games play without a download, and Quake data you already have on drive C: stays.
- Changed: a computer that already played DS games gets Emu's DS player back by itself after the update, once.
- New: Emu's "Add games" takes Game Boy, Game Boy Color and Game Boy Advance games (.gb, .gbc, .gba, or in a ZIP file). They go to Games › GB, show under Game Boy / GBA in Emu's library, and play in the Game Boy player.
- Fixed: a ZIP file whose game had a space in its name (most downloaded games) was skipped as "no SNES or DS game inside".
- Fixed: Windows games (Wine) got only some keys: the arrow keys worked, letters did not. A game in front now gets the keyboard the way Windows games expect (and gets it back when you click it after using the taskbar).
- Changed: a game that goes full screen now covers the whole screen, taskbar too, as Roblox does: whether it asks for full screen or makes its borderless window the size of the screen (as Windows games in Wine do, Starport GE among them). Switching the game to windowed brings the taskbar back. Super+Esc goes to the desktop, Super+Tab to the next window.

## 1.5.1 (2026-11-03)
Summary: Bluetooth (controllers, keyboards, mice, headphones), and Xbox Cloud Gaming and GeForce NOW in the Start menu
- New: Bluetooth (Settings › Bluetooth), on computers with a Realtek Bluetooth chip or a USB Bluetooth adapter with one (Intel and MediaTek chips follow in an update). Pair controllers (Xbox, PlayStation, Switch Pro), keyboards, mice and headphones: put the device in pairing mode, choose Search for devices, then Pair. No code to type. Paired devices reconnect by themselves; headphones become the sound output when they connect. Notifications say when a device connects, goes away, or its battery runs low.
- New: Xbox Cloud Gaming and GeForce NOW in the Start menu and the App Store's Games tab. They open in Oracle; controllers work in them.
- New: game mode. While a game or video is full screen, notifications wait in the notification centre instead of popping up, and one message afterwards says how many came.
- Fixed: playing with only a controller did not count as using the computer, so the screen could lock or the computer sleep in the middle of a game.
- New: controllers are listed in Settings › Devices.
- Fixed: Bluetooth pairings were not kept: a device showed as paired, but after a restart it had to be paired again, and a phone asking to compare codes never got an answer. A phone's code now appears on screen to confirm (Yes / No), a device that asks to pair is asked about, a keyboard that needs a code shows it, and Settings says so when a pairing did not finish.
- Fixed: phones and other computers could not find this computer over Bluetooth. Settings › Bluetooth has Let this computer be found (for a few minutes), and Search for devices makes it visible too.
- Fixed: Wi-Fi dropped every few minutes on laptops with a Realtek Wi-Fi chip (such as the RTL8821CE) when the router has both a 5 GHz and a 2.4 GHz radio. The chip's deep power saving is now off.

## 1.5.0 (2026-11-02)
Summary: security: a firewall, encrypted data, administrators can open account files, a health log, and remote access from any browser
- New: a firewall. Other computers can no longer connect to programs on this one (Linux and Windows programs included); everything this computer reaches out to works as before. Security Settings shows how many connections it blocked. The old "Firewall" setting for web pages is now called Website blocking; it works as before.
- New: Encrypt my data (Security Settings). Debian, Linux and Windows programs, Linux apps and files kept in Downloads move into a folder the system encrypts. Signing in with your password unlocks it; Guest does not. A recovery key, shown once, opens it if every password is forgotten.
- New: administrators can open the other accounts' files (in C:\USERS) and reset an account's password without its files being lost. It is on for every account and can be turned off per account (User Settings › Files and administrators). Each account's welcome file says who can open its files.
- New: System health (Settings) records what happened on this computer: start-ups and how long they took, crashes, pages closed to free memory, updates that fell back, failed sign-ins, firewall blocks and remote sessions. It stays on this computer; Report a problem includes its latest events after you read the report.
- New: Remote access (Settings). Use this computer from a phone, tablet or another computer on the same network, in any web browser, with nothing to install. A pairing code is asked once per browser, then an account and its password. Someone at the computer allows each connection, unless an administrator lets that account connect unattended. A red bar shows who is connected, with End.

## 1.4.9 (2026-11-02)
Summary: Windows programs in a click: install Wine from Settings, and installed programs appear in the Start menu
- New: Install Wine from Settings › Apps › Linux, or straight from a Windows program that cannot open yet. No Terminal commands are needed: it downloads about 1 GB and says when it is done.
- New: Windows programs installed with Wine (games and their launchers) appear in the Start menu by themselves, with their own icons.
- Fixed: programs that expect to start in their own folder (game launchers and updaters) are started there.
- Fixed: Windows programs whose paths have backslashes (all of them) started with a wrong path from Wine's own menu entries.

## 1.4.8 (2026-11-02)
Summary: Windows programs open with Wine, and Linux apps appear in the Start menu straight away
- New: with Wine installed in Debian (Settings › Apps › Linux), Windows programs (.exe, .msi, .bat) open with it: double-click the file, or use Open with. Large downloads kept on the disk open the same way. Without Wine, opening a Windows program says how to get it.
- Fixed: a Linux app installed outside the Linux Terminal only appeared in the Start menu after signing in again or opening the Terminal. The Start menu now checks for new Linux apps each time it opens.
- Fixed: Linux apps that only open files (such as Wine's program loader) were never offered in Open with.
- Changed: the L in Rudolf now stands for Linux: Rudolf OS is the Runtime Driver Open Linux Framework (it was Lua). The sign-in screen, About Rudolf OS, VER and the Prompt say so, and so does C:\README.TXT, also on computers set up by an older version.
- Fixed: when a page filled the memory faster than Rudolf OS could move it to the compressed swap, the desktop could stall for up to half a minute before the page was closed. The page is now closed as soon as the system reports it is stalling with little memory left.

## 1.4.7 (2026-11-01)
Summary: a page that uses up the memory no longer freezes the desktop: Rudolf OS closes that page and says why
- New: compressed swap in memory. Rudolf OS keeps memory it is not using right now compressed in memory, so a computer holds about half as much again before it runs out (a 3.4 GB laptop holds about 5 GB). Task Manager shows how much is stored this way.
- New: when memory runs out anyway, Rudolf OS closes the web page using the most memory, and only that page. Oracle shows "This page was closed because it used too much memory" in its tab, with a Reload button, and a notification names the page. Before, the whole desktop could stop responding for a minute and then start again with every window and tab closed.
- Changed: if memory runs out, the desktop and what draws it are the last things the system closes.
- Fixed: Display Properties' Font list offered fonts Rudolf OS does not have. Tahoma, Verdana, Trebuchet MS, Georgia, Comic Sans MS and Lucida Console all looked the same. Every choice is now a real font, named with the font it stands in for ("Gelasio (like Georgia)"), and each one looks different. Three of them (Gelasio, Fira Sans, Comic Neue) are new in Rudolf OS. A font chosen in an older version keeps the look it had.
- Fixed: Weather and its desktop widget showed Berlin until a city was searched for, and the widget never changed afterwards. They now show the city of your time zone (System Settings), or ask for your city when the time zone does not say. The widget follows the city chosen in Weather at once, and updates every 15 minutes; clicking it opens Weather.
- New: Weather shows °F and mph for places in the United States, with a °C/°F switch, and a city name with several matches (Springfield) lists them to choose from.
- Fixed: with "Use it for games and the desktop" (Display Properties › Graphics), playing a large game in Oracle (Friday Night Funkin' on Newgrounds) could freeze a laptop with little memory and bring back the sign-in screen.

## 1.4.6 (2026-11-01)
Summary: Notey in SpreadsheetPro and PresentPro as in WordPro, with help for each app; dark pages in Oracle, and its menu easier to read
- New: Notey in SpreadsheetPro and PresentPro is the same Notey as in WordPro. He moves in held poses, a few frames a second (not a constant smooth bob), with his expressions, tricks and reactions. He can be dragged anywhere, and falls asleep when nothing happens. Hiding him in one app hides him in all three.
- New: in SpreadsheetPro, Notey checks a spreadsheet and fixes what he finds:
  - errors, explained, or shown as a blank instead;
  - numbers stored as text;
  - a formula unlike the ones around it;
  - a total that misses the last rows;
  - columns too narrow for their numbers;
  - long tables whose headings scroll away.
  He also explains the formula in any cell in words, finds the function you describe ("how do I work out an average?"), offers a total under a column of numbers or a chart for a table, and reminds you to save.
- New: in PresentPro, Notey checks a presentation:
  - slides without a title;
  - slides with too much text (he can split them in two);
  - text too small or too faint to read;
  - stretched pictures;
  - empty slides;
  - too many fonts;
  - missing speaker notes.
  He offers a theme and transitions as the deck grows, opens the themes, and rehearses the talk.
- New: dark pages in Oracle (☰ › Dark pages). Oracle's bar, tabs and menu turn dark, and so do the pages. Pages that are dark already are left as they are; pictures and videos keep their colours.
- Fixed: Oracle's ☰ menu had light grey text on a white background when the desktop used the dark theme.

## 1.4.5 (2026-11-01)
Summary: two new apps with WordPro: SpreadsheetPro, in the place of Excel, and PresentPro, in the place of PowerPoint; Shut down and Restart finish within seconds
- New: SpreadsheetPro replaces the small Spreadsheet app. It has WordPro's menus and toolbar, 702 columns by 100,000 rows, several sheets, 167 functions (with a description as you type each one), number formats, fonts, colours, borders, merged cells, conditional formatting with colour scales and data bars, sorting, filters, data validation, find and replace, comments, named ranges, charts (column, bar, line, area, pie, doughnut and scatter) that follow the data, the fill handle for series, frozen panes, printing and PDF with page setup, and templates (a budget, an invoice, a timetable, a grade book, a loan calculator). It opens and saves Excel .xlsx files, CSV files, and the old Spreadsheet's files.
- New: PresentPro replaces the Presentations app. Slides with eight layouts, twelve themes and a master (footer, date, slide numbers, logo); text, shapes, pictures (cropped, with a border and brightness), tables, charts and icons that can be moved, resized, rotated, aligned, grouped and layered, with guides that snap; speaker notes; sections and the slide sorter; transitions and animations. Presenting works with the keyboard and with a presenter remote, has a presenter view (P) with the notes, the next slide and the time, a pen and a laser pointer, black and white screens, rehearsed timings and a show that loops. It opens and saves PowerPoint .pptx files, makes PDFs of the slides, handouts and notes pages, pictures of the slides, and has templates (a talk, a lesson, a report, a photo album, a pitch). The old Presentations files open as before.
- New: the three apps work together. A range copied in SpreadsheetPro pastes as a table in WordPro and PresentPro, and a chart copies as a picture or with its data. WordPro's Insert menu has Spreadsheet table and Chart, and File › Send to PresentPro makes slides from a document's headings; PresentPro's File › Send to WordPro makes a handout. While there are unsaved changes, SpreadsheetPro and PresentPro keep a copy every minute and offer it after a crash or a power cut. The Start menu has an Office group with all three.
- Fixed: Shut down and Restart could take half a minute, and stayed at "Please wait…" for good if a step of the desktop never finished. Every app is now asked to close at once and given 5 seconds at most, the desktop's own steps 3 seconds, and the data partition is made read-only before the power goes off. About › For developers shows how long the last shutdowns took. The power button set to Shut down now does so.
- Changed: the desktop's right-click menu says "Open settings…" instead of "Change background…".
- Removed: the Cyberdeck test in About › For developers.

## 1.4.4 (2026-11-01)
Summary: the volume and brightness keys work; the clock sets itself from the internet; the taskbar shows the battery, the real network and one time; Power and battery settings; eight screen savers; a tidier Settings
- New: the laptop's volume, mute, microphone and brightness keys work (on the ASUS Vivobook Go: F1 to F5), in the desktop, in games and in Linux apps alike, with an indicator showing the new level. The taskbar's volume is now the computer's own volume, which every app follows; a brightness icon sits next to it, and Settings › Volume Controls has System volume.
- New: System Settings › Power and battery: power mode (Power saver, Balanced, Performance), battery saver (on now, or by itself at 10, 20 or 30 %), turning the screen off and sleeping after a time without input, what closing the lid and pressing the power button do, and battery care (stop charging at 60 or 80 %), each for on battery and plugged in where it applies. The settings hold from the start, signed in or not.
- New: the battery on the taskbar, next to the workspace buttons, with its level, charging, and the time left or to full. A device's battery that reports -1 % is no longer listed.
- New: Display Properties › Screen saver: on or off, start after 1 to 60 minutes, eight styles (Starfield, Clock, Rudolf, Code rain, Mystify, Bubbles, Aurora, Fireworks) with a preview, the time over it, and the password when it ends. It is drawn by the processor, and it no longer starts while a game or a Linux app is being used.
- Fixed: the clock could go back to 2016 after a restart (when the computer's own clock lost its time), and then no secure connection worked: no update check, no development link. Rudolf OS now never starts earlier than its release date, and sets the clock from the internet by itself at every start, when the network comes up and every 12 hours, keeping the result in the computer's clock.
- Fixed: the calendar, the lock screen and the widgets showed another time than the taskbar (the browser's own time zone instead of the one set in System Settings). They all show the same time and date now.
- Fixed: the network icon said "Ethernet — connected" on a laptop on Wi-Fi. It shows the real connection now: Wi-Fi with the network's name and signal, or the cable with its speed.
- Fixed: the pointer speed in Mouse and touchpad was forgotten at every restart.
- Changed: Settings is tidier. Mouse and touchpad has every pointer setting (one pointer speed, also for games); the language and the internet clock are in System Settings › Date, time and language; web search and downloads are on the Oracle page; Accessibility is grouped as Vision, Hearing and Voice control; the Cyberdeck test and updating the desktop page from a file are in About › For developers. Quick settings keeps its switches; volume, brightness and the battery have their own taskbar icons.
- Removed: unused code and programs, and two Accessibility settings that did nothing (natural scrolling and horizontal scroll speed; natural scrolling is in Mouse and touchpad).
- Changed (1.4.4 update): the taskbar has one network icon. Its menu now also shows the Wi-Fi networks in range and joins one, as the separate Wi-Fi icon did; that icon is gone.
- Fixed (1.4.4 update): on ASUS laptops F1 to F5 needed Fn for the volume and brightness (the keyboard started with Fn lock on). They now work on their own, as in Windows; Fn with them gives F1 to F5, and Fn+Esc switches.
- New (1.4.4 update): a picture of your own as the desktop background. Display Properties › Picture: choose one from your files or from this computer, and how it fills the screen (fill, fit, stretch, centre or tile). It is kept with your settings, so it stays after a restart even if the file is moved or deleted.

## 1.4.3 (2026-10-30)
Summary: games and apps that draw with OpenGL through X11, such as Oolite, start again
- Fixed: apps and games that draw with OpenGL in an X11 window (Oolite among them, and many games made with SDL) stopped as soon as they started, because the display server offered no OpenGL to them ("GLX is not supported"). It now does, with the computer's own graphics driver.

## 1.4.2 (2026-10-30)
Summary: Google sign-in works in Oracle again; fixes 1.4.1 starting without its drivers (no Wi-Fi, slow screen) when an older Rudolf OS USB stick with its own files started the computer; the Rudolf OS boot entry works on more computers
- Fixed: on a computer started through an older Rudolf OS USB stick that keeps its own files, the 1.4.1 update could start with the stick's older system instead of its own. Its drivers were then refused (each release signs its own), so there was no Wi-Fi and the screen was drawn without the graphics card, slowly. The update now starts only with its own system, from whichever drive holds it.
- Fixed: Google refused to sign in from Oracle ("This browser or app may not be secure"), because Oracle's tabs said they were controlled by automation software. They no longer do.
- Fixed: on some computers (the ASUS Vivobook Go among them) the firmware skipped the "Rudolf OS" boot entry and started the drive through another entry, such as one made in its setup. Rudolf OS now takes the path of the entry that started it from the drive, so its own entry works on the next start.

## 1.4.1 (2026-10-28)
Summary: a computer where Rudolf OS is installed starts from its own drive, without a USB stick (after Get new boot files, or a new Install here)
- Fixed: some computers (the ASUS Vivobook Go among them) could not start Rudolf OS from the drive it was installed on, only from a USB stick. Install here copied the disc image's partition table, which suits a stick but which a computer's firmware takes for an invalid table on an internal drive. Install here and Get new boot files (Settings › Security › Secure Boot) now give an internal drive a table the firmware accepts, a disk ID of its own, and a "Rudolf OS" entry first in the computer's boot order. An installed drive keeps its files; USB sticks are made as before.
- Fixed: the development link ran every earlier command again when it was switched on with another data partition (for example on a USB stick). Commands that already have a result are not run again.

## 1.4.0 (2026-10-27)
Summary: the development link: let a developer you choose run tests on this computer through a private GitHub repository you own, while you watch and allow each command
- New: Settings › Security › Development link. While it is on, a developer you choose (for example a Claude session) can run tests on this computer: run commands with full control, take screenshots, send files from it and bring files to it, and restart it. Commands and results go through a private GitHub repository you own; only people and sessions you give that repository to can use it.
- It is off unless you switch it on, which asks for an administrator's password. It ends by itself after 1, 2, 4 or 8 hours, and stays on across a restart only if you tick that. A red banner across the top of the screen shows while it is on, with the time left and End now.
- Ask first (on unless you untick it): every command waits on the screen, with its full text, until you press Allow or Refuse.
- The GitHub token you paste is checked with GitHub (a private repository it can write to), kept where only the system can read it and never shown again; revoking it on GitHub ends all access. Files in home folders are not sent unless you allow it.
- Settings shows a log of every command, its result and whether you allowed it (30 days). The system report says whether the link is on.
- Use it on a test computer only, never on one with personal files.

## 1.3.1 (2026-10-27)
Summary: fixes 1.3.0 running an older Rudolf OS USB stick's system and files, instead of the computer's own, on computers started through such a stick
- Fixed: on a computer where Rudolf OS is installed but which starts through an older Rudolf OS USB stick that keeps its own files (for example because the computer's firmware does not start its internal drive), the 1.3.0 update ran the stick's older system and files. The desktop then said, for example, "Rudolf OS 1.1", and Wi-Fi and settings were the stick's. The update now always runs from the drive that holds it, with that drive's files, whatever drive the computer started from. Nothing on either drive was changed or erased.

## 1.3.0 (2026-10-26)
Summary: App Store › Games lists every game on Flathub, with search and genres; a USB stick uses its own files on a computer where Rudolf OS is installed; crashes are reported as crashes; the Linux password can be changed
- Fixed: a Rudolf OS USB stick started on a computer where Rudolf OS is installed could run from the computer's own drive instead, with its files (on a laptop with an NVMe drive it usually did, because that drive is ready first). Rudolf OS now starts from the kind of drive the computer's firmware started (a USB stick or an internal drive), and uses that drive's files when it has its own; otherwise it works as before.
- New: when a part of Rudolf OS crashes during a task (as the app list reader did in 1.2.8), the task says so, with Report a problem, instead of guessing ("Is this computer connected to the internet?"). The system report lists such crashes.
- New: Settings › Apps › Linux › Change the Linux password… sets a new password for Debian (the one sudo asks for). Before, it could only be chosen when Debian was set up.
- Changed: updates rebuild every Rudolf OS program, so fixes to the package tool, the assistant and printing reach installed computers too.
- New: App Store › Games lists every game in Flathub's app list under "All games on Flathub", with a search box, genres (action, arcade, board, emulators, puzzles, role-playing, simulation, sports, strategy and more) and "Verified only". Installed games come first.
- Fixed: Linux apps › Games left out games that list only their genre (for example "Action") and not "Game".
- Fixed: Command Prompt said "Rudolf OS [Version 1.1]" (when it opens and for VER), and Lua's sys.version() said "Rudolf OS 1.0", whatever the version. Both now give the version that is installed.

## 1.2.9 (2026-10-26)
Summary: the App Store's Linux app list downloads again; signing in to Roblox in Sober (and web pages inside other Linux apps) works
- Fixed: Sober could not sign in to Roblox: its sign-in window stayed blank with "No such interface org.freedesktop.portal.ProxyResolver", then "Something went wrong". Linux apps from the App Store ask Rudolf OS which proxy to use for each address; Rudolf OS now answers (its own proxy from Settings › Network, or none), and says whether the computer is online.
- Fixed: App Store › Linux apps › Download the app list stopped with "Segmentation fault" and "Is this computer connected to the internet?". Flathub's catalogue has empty entries (such as an empty paragraph), and the program that reads it crashed on them.
- Fixed: release updates now rebuild the desktop portal and the app catalogue reader for Linux apps too (before, only a full build did).

## 1.2.8 (2026-10-26)
Summary: the Linux terminal and App Store apps work on computers running an installed update; new boot files for an installed computer without erasing it (Secure Boot on computers installed from an older disc); webcams work, with a camera switch in Settings › Privacy; the hardware check tests the keyboard, touchpad, camera, battery and screen
- Fixed: the Linux terminal (Debian) could not be set up or started, with "the Debian sandbox did not start: mounting /proc failed (Operation not permitted)", on every computer running an installed update (since 1.2.3). The start-up options were mounted over /proc/cmdline there, and the kernel then refuses a sandbox its own /proc. Flatpak apps from the App Store were refused the same way. Settings › Apps › Linux › Check now tests this too ("A new /proc for sandboxes").
- New: Settings › Security › Secure Boot › Get new boot files: a computer installed from a disc older than 1.2.2 can start with Secure Boot on without being reinstalled. Download the boot image (rudolf-os-X.Y.Z-boot.iso and its .sha256) from the Rudolf OS releases; Rudolf OS checks it, keeps a copy, and writes it at the next start in front of your files, which stay as they are. The installed system then starts from the installed update.
- New: Install here › Replace the boot files only: the same for another drive Rudolf OS is installed on, from a USB stick, for example to repair one whose boot files were damaged.
- New: the disc releases have a boot image (rudolf-os-X.Y.Z-boot.iso, about 27 MB) next to the disc image.
- New: webcams work (USB Video Class, built-in laptop cameras included), in the Camera app, in websites (which still ask first) and in Linux apps.
- New: Settings › Privacy › Camera: one switch that turns the camera off for everything; its driver is not loaded until it is switched on again, also after a restart.
- New: the hardware check (Task Manager › Hardware) has five more steps: every key of the keyboard (as laid out in the chosen layout), the touchpad or mouse (moving, both buttons, scrolling), the camera, the battery's health (its capacity compared with new, and its charge cycles) and the screen (one colour at a time, to spot dead pixels).
- Changed: a factory reset of a drive that has boot files only keeps its installed system (everything else is erased as before).

## 1.2.7 (2026-10-26)
Summary: a disc image downloaded in parts can be made into a USB stick without joining it by hand; making a stick over an older Rudolf OS stick works again; a check for Linux apps and the terminal; more USB Wi-Fi adapters work; a power button on the login screen; Luau and Pilot.lua checks are ready straight away; Files copies whole folders from a USB drive
- New: Make a USB stick and Install here accept a Rudolf OS disc image downloaded from GitHub in parts (rudolf-os-X.Y.Z.iso.part00, part01, ...). The parts are joined in order, checked against the .sha256 downloaded with them, and then written; a missing, short or damaged part is named and nothing is written. The joined image stays in Downloads.
- Fixed: Make a USB stick refused to erase a stick that held an older Rudolf OS ("a file on it is still open"). (1.2.6)
- Fixed: Install here and Make a USB stick with a downloaded disc image stopped at once without a message, and wrote nothing. (1.2.4)
- Changed: downloads are in one place, C:\DOWNLOADS, which Files' "Downloads" now opens. Large files are kept on the disk and shown there.
- Changed: the disc files of a Rudolf OS release (the .iso, its parts and .sha256) downloaded from the Rudolf OS releases on GitHub are no longer blocked as unknown or program files. The same names from anywhere else still are.
- New: Settings › Security › Secure Boot, Make a USB stick and Install here say when this Rudolf OS started from boot files older than Secure Boot support (a disc before 1.2.2), and how to get newer ones: make a stick from a newer disc image.
- New: Settings › Apps › Linux › Check: what Linux apps and the terminal need from this computer (the data partition, temporary files, user namespaces, Flatpak's folders, the Debian sandbox), with what is wrong. It is also in the system report. When the Debian sandbox does not start, it now says which step failed and why.
- Fixed: Flatpak apps could not be installed ("open(O_TMPFILE): No such file or directory") when Flatpak's repository had lost its tmp folder; it is made again at start-up. /var/tmp is made at start-up too.
- New: more USB Wi-Fi adapters work: Atheros AR9271 and AR7010 (TP-Link TL-WN722N v1 and many others), MediaTek MT7601U, MT7610U and MT7612U (among them Alfa AWUS036ACM). Plug one in and it appears in Settings › Network.
- Changed: Blitzen and Code Editor get the Luau type checker ready in the background as soon as Luau or Pilot.lua is chosen, or a .LUAU file is opened, so the first check no longer waits for it to load (up to two minutes on a slower computer). Switching between Luau, Roblox and Pilot.lua scripts no longer loads it again.
- New: the login screen has a power button (bottom right) to shut down, restart or put the computer to sleep without signing in.
- New: Files › a USB drive or memory card › Copy into Rudolf OS copies whole folders, with everything in them, into Downloads. It shows how far it has got and can be cancelled; files over 256 MB and files that cannot be read are left out and listed; a folder that does not fit is refused before anything is copied.

## 1.2.6 (2026-10-25)
Summary: Check this disc no longer reports a good disc as damaged; Make a Rudolf OS USB stick works with a stick that is already formatted
- Fixed: "Check this disc or USB drive for errors" (in the start menu) said every disc and stick was damaged, because of one file (boot/rboot.bin) that is changed while the disc image is written. A 1.2.6 disc or stick passes. The result now says how many files were checked and names the damaged ones (Settings › Update and recovery shows the last result).
- Fixed: on a computer with an update installed, the check ran twice (once before the update started, once after) and the first result was lost. It now runs once. A disc or stick made before 1.2.6 still runs its own check first and shows the false error there; the second check, from this update, gives the right answer and is the one Settings shows.
- Fixed: Make a Rudolf OS USB stick and Install here refused a USB stick that Rudolf OS had opened by itself when it was plugged in (any stick formatted in the shop), with "is in use. Unmount its partitions first". Rudolf OS now closes the drive itself, and nothing on it is opened again while it is written. If a file on it is still open, the message says to close File Explorer or the app using it.
- Changed: the erase question before making a stick names what is on the drive now (its name and format).

## 1.2.5 (2026-10-23)
Summary: make a Rudolf OS USB stick from Rudolf OS; check this computer's hardware; apps over Wi-Fi; a Games page; Restart into Windows; Blitzen writes Luau and Pilot.lua
- New: Blitzen has three more languages. Lua is plain Lua 5.3, without the BlockLua rules. Luau is Roblox's Lua (types, continue, +=, string interpolation): Blitzen checks the types with Luau's own checker, then runs the program on this computer. Roblox game scripts are checked but not run, since they need Roblox. Pilot.lua is for Waste of Space microcontrollers: every part call is checked against Pilot.lua's definitions, then the program runs with stand-in parts that say what they were asked to do.
- New: when Luau code has a type error, Blitzen sees the error and its line and fixes the program, as it already did for programs that fail when run.
- New: Code Editor opens .LUAU files and runs them (Luau and Pilot.lua), and "Ask Blitzen" picks Luau or Pilot.lua for them.
- New: Linux apps and Roblox (Sober) install over Wi-Fi, not only over a network cable. Before a download of more than 500 MB over Wi-Fi the App Store says how much it is and how much space is free, and asks.
- New: Settings › Network › Saved networks: mark a network Metered (a phone hotspot, a capped plan) and the App Store asks before any download over 50 MB on it.
- New: an app download that stops (the Wi-Fi drops, the router restarts) is tried again by itself, and Get continues where it stopped instead of starting over.
- New: App Store › Games: Roblox, Steam, Minecraft (Prism Launcher), RetroArch and the games built into Rudolf OS, each with its download size and whether it needs the graphics card. When Rudolf OS draws with the processor, the page says which games will be slow and why.
- New: Settings › Storage and backup › Make a Rudolf OS USB stick: puts this Rudolf OS (with its installed updates), or a downloaded image, on a USB stick or memory card of 2 GB or more. The copy is read back and checked, the stick keeps files from its first start, and it can take your files and settings with it. No Windows, Rufus or joining of parts is needed any more.
- New: Back up to a USB stick (Settings › Storage and backup): the backup is written straight to a plugged-in drive, with a checksum, and read back. On a new Rudolf OS, the first-start screen has Restore from a backup on a USB stick, which finds it there and refuses a damaged one.
- Changed: Install here reads the copy back and compares it before it finishes.
- New: Task Manager › Hardware › Check this computer…: a guided check of about a minute: sound (a tone: did you hear it?), microphone (a level meter), network (wired speed with the cable hint, Wi-Fi networks in range, a download from the update server), USB (plug in a stick), graphics (what draws the screen, frames per second) and, if you like, sleep for 10 seconds. The results go into the system report, so a problem report shows them (nothing personal is in it).
- Fixed: joining a Wi-Fi network for the first time after starting could fail with "out of range, or the password is wrong" on slower computers, because Rudolf OS gave up after 20 seconds while it was still scanning. It now waits up to a minute.
- New: Restart into Windows (in the Power dialog and in Settings › Update and recovery) on a computer that also has Windows: the computer starts Windows Boot Manager once, then comes back to the Rudolf OS menu as before. It works with Secure Boot on.
- New: Settings › Update and recovery › Boot menu: choose what the UEFI boot menu starts when nobody chooses (for example Start from memory) and how long it waits. The choice is kept in the computer's firmware, so the disc or stick is not changed.
- Updated: Chromium 156 and Linux 6.18.58 (security fixes).

## 1.2.4 (2026-10-19)
Summary: a USB stick written from the image can keep your files; Secure Boot key enrolment works on more computers; clearer graphics and network status
- New: a USB stick written with Rufus or Etcher can keep your files, settings and apps. After you sign in, Rudolf OS offers to use the stick's free space (Settings › Storage and backup › Keep files on this drive); restart once and everything you made so far moves onto it. App Store apps such as Roblox (Sober) need this.
- Fixed: on some computers (ASUS among them) the blue Secure Boot screen refused rudolf.cer with "Unsupported Format". The boot files now carry their lowercase names. On older discs, Settings › Security Settings › Prepare Secure Boot always works.
- New: "Install here…" can install a newer disc image you downloaded (Install from), so an older stick can install a Secure Boot ready system. Only images signed by Rudolf OS are accepted.
- New: Task Manager › System and the system report say what draws the screen (the graphics card and its name, or the processor), what web pages are drawn with, and the NVIDIA GSP firmware state.
- New: a wired network running slower than its chip (100 Mb/s on gigabit Ethernet) is pointed out, with a hint about the cable or router port.
- New: AMD processors get AMD's latest microcode at every start (security fixes such as SRSO), without a BIOS update.
- New: the disc download has join.ps1 for Windows: it joins the parts, checks them and names a missing or damaged part. JOIN-PARTS.TXT has PowerShell commands, and warns never to keep the image on the stick being written.
- Changed: Settings › Update and recovery says when an update has been kept after a successful start.
- Changed: the README covers the UEFI boot menu, keeping files, installing from a downloaded image and what to do when Windows says the stick is not accessible.

## 1.2.3 (2026-10-19)
Summary: graphics acceleration for NVIDIA GeForce 20, 30 and 40 series cards, and fixes found on a real computer
- New: NVIDIA GeForce RTX 20, 30 and 40 series (and GTX 16) cards draw with the graphics card instead of the processor. Rudolf OS now carries NVIDIA's GSP firmware and Mesa's NVK driver, which these cards need for any acceleration with the open driver. The first start after the update can take a few seconds longer while the card starts its firmware. If the card cannot use it, Rudolf OS draws with the processor as before.
- New: the firmware for Realtek Ethernet chips (the r8169 driver) is included.
- Fixed: Task Manager › System › Installed release and the system report now show the release that is running (version, serial, channel, slot).
- Fixed: Task Manager says "USB drive" or "SD card" when Rudolf OS started from one; it said "disc" for a disc image written to a USB stick.
- Fixed: saving a window as PDF no longer turns dashes, quotes and table columns into "?".
- Fixed: the start-up options in Task Manager and the system report no longer list the same options twice.
- Note: the update is larger than usual (about 75 MB) because of the NVIDIA firmware.

## 1.2.2 (2026-10-18)
Summary: Rudolf OS starts with Secure Boot on: enroll its key once, and the computer starts only signed, checked software
- New: Secure Boot. UEFI computers no longer need Secure Boot turned off. The first time, a blue screen asks to enroll the Rudolf OS key (Enroll key from disk › EFI › rudolf › rudolf.cer); after that Rudolf OS starts as before. Already running Rudolf OS? Settings › Security Settings › Prepare Secure Boot does it with a one-time password, then turn Secure Boot on in the firmware settings.
- New: UEFI computers have a boot menu: Start, Recovery mode, Check this disc or USB drive, Start from memory, and Debug start (only with Secure Boot off).
- Security: every system file is checked as it is read (dm-verity) against the signed release list, with Secure Boot on or off; a damaged or changed layer is caught.
- Security: with Secure Boot on, the kernel is locked down: only signed drivers and signed updated kernels start, and nothing can write to kernel memory. An update whose files fail the check is dropped and the previous system starts.
- New: Task Manager › System and the system report show whether Secure Boot is on, the lockdown and whether the system layers were checked.
- Note: to use Secure Boot, write the 1.2.2 disc image to the USB stick or disc; an older stick keeps working with Secure Boot off. Computers that started in BIOS (legacy) mode are not affected.

## 1.2.1 (2026-10-18)
Summary: download files of any size from websites, up to 4 GB by default; large files stay on the disk and open from C:\DOWNLOADS
- New: downloads are no longer limited to 1.5 MB. Files up to 1.5 MB go into C:\DOWNLOADS as before; larger ones are kept on the disk (in the Downloads folder that Linux apps see) and C:\DOWNLOADS shows them with 💽 and their real size.
- New: videos, music, pictures and PDFs kept on the disk open in Rudolf OS and are read in pieces, so a large video starts at once. Text files up to 4 MB open read-only. Other kinds of large files can be opened in Linux apps.
- New: Settings > Network > Downloads > Largest download (100 MB to 16 GB, 4 GB at first). about:downloads shows the progress of a download and what was checked.
- New: Settings > Storage lists the downloads kept on the disk and how much space is free. Rudolf OS warns when the disk is over 90% full; running live, downloads are kept in memory until you shut down.
- New: PDF, ZIP and other archives, more video and audio formats, fonts and subtitles are recognized file types.
- Security: every download still goes through the file-type rules and the antivirus. For files over 8 MB the antivirus checks the first and last 4 MB, and about:downloads says so. Program files wait in a quarantine folder until an administrator approves them. Files kept on the disk are never run as pages of the desktop.
- Changed: renaming or deleting a large download in C:\DOWNLOADS does the same on the disk (deleting it keeps it in the Trash until the Trash is emptied). Large downloads cannot be copied elsewhere in C: (files up to 1.5 MB can). Backups contain a note of them, not the files.
- Changed: Chromium's own Safe Browsing check of downloads is off; it needed a connection to Google and held downloads in place. Rudolf OS's antivirus checks them.

## 1.2.0 (2026-10-18)
Summary: Oracle's tabs are real browser tabs, so signing in to websites works inside Oracle; a new Task Manager shows the kernel, the services and the hardware; report a problem with the computer's status in one step
- New: Oracle opens websites as real browser tabs. Signing in works inside Oracle for every site (Google, Microsoft, banks…), pop-up sign-ins keep working, and each Rudolf OS account has its own cookies. The browser window for sign-in sites is no longer needed.
- New: Rudolf OS moves to its new desktop host by itself once, shortly after starting (a few seconds; your files, ROMs, game saves and settings move along). If it cannot start, the desktop runs as before. Settings > Oracle sign-in > Real browser tabs turns it off.
- New: downloads from websites go to C:\DOWNLOADS through the firewall, file-type and antivirus checks, also files that need you to be signed in.
- New: a website or a video can go fullscreen; Esc brings it back. Games can capture the mouse pointer.
- Fixed: Ctrl+W, Ctrl+Q, Ctrl+T and Ctrl+N could close or quit the desktop or open a browser window over it. Ctrl+W now closes an Oracle tab, Ctrl+T opens one, and Ctrl+Q does nothing harmful. Linux apps get these keys unchanged.
- New: Task Manager: Processes (every process grouped by what it is, with CPU and memory, and End process), Performance (CPU, memory and network), System (Rudolf OS, the desktop's host, the services with Restart, the kernel, its drivers and warnings), Hardware (processor, graphics, display, storage, network adapters, sound, input devices, battery). Apps lists Oracle's real tabs with the memory each page uses.
- New: Report a problem (Task Manager, or Start): opens a ready-filled report on the Rudolf OS issue tracker on GitHub, with the state of the computer at that moment. It leaves out your name, files, web and network addresses and Wi-Fi names; you review it before sending, or save it to send later.
- Security: ending a system process or restarting a service asks for an administrator's password; the processes Rudolf OS needs cannot be ended. Websites in Oracle keep their own protection against being shown inside other pages.
- Fixed: with the newer Chromium that security updates bring, Rudolf OS's browser settings were not applied, so the system's own file dialog (which froze some PCs) could open again, and real tabs could not start. Both work again.
- Known limits: a few websites forbid the script that makes fullscreen work and stay in their window; downloads are limited to 1.5 MB as before.

## 1.1.2 (2026-10-13)
Summary: signing in to websites works (Oracle moves sign-in pages to a real browser window); choose the screen resolution and frame rate; fixes for small screens and display scaling
- Fixed: signing in to websites in Oracle did not last: the site accepted the password, then asked again. Oracle shows websites inside the desktop, where Chromium drops their sign-in cookies. Sites that need a sign-in now move to a real browser window (🌐 in the taskbar switches between it and the desktop).
- New: Oracle notices when a page asks for a password and offers to open it in the browser window, or does it by itself when you send a sign-in or press "Sign in with Google / Microsoft / Apple…". Nothing you type is read.
- New: Settings > Oracle sign-in: your sign-in sites, and whether Oracle asks first. Google, Microsoft, Yahoo, banks and payment sites always open in the browser window.
- Security: sign-in sites, banks and payment sites keep their own protection against being shown inside other pages.
- New: Flash content plays in the browser window too (Ruffle).
- New: Settings > Display > Resolution: Automatic, 1920×1080, 1366×768, 1280×720 or 1024×576. On a screen of another shape the picture keeps its shape, with black bars, and is scaled smoothly; touchscreens still touch the right spot.
- New: Settings > Display > Frame rate: 120, 90, 60 or 30 fps. 90 and 120 need a monitor that offers them and the graphics-card display; 30 saves power.
- New: after changing the resolution or frame rate, "Keep this display setting?" — the previous setting comes back by itself after 15 seconds, or after 90 seconds if the screen shows nothing.
- Fixed: with display scaling above 100%, the Start menu ran off the top of the screen, and windows, the Calculator and the file picker could be larger than small screens such as 1024×576.

## 1.1.1 (2026-10-13)
Summary: choosing files no longer freezes some PCs; laptop touchpads work; plugged-in devices are recognised and USB drives open in File Explorer
- Fixed: choosing a file (Files > Upload, Open a file, From computer, Import) froze the whole screen on some PCs, so the computer had to be switched off. Rudolf OS now uses its own file picker, which lists Downloads, Documents, Pictures and every drive.
- Fixed: the touchpads of most laptops did not work, because drivers they need were missing (Intel LPSS, the Intel and AMD GPIO controllers, ELAN, Synaptics and Elantech).
- New: touchpad gestures: tap to click (two fingers for a right click, three for a middle click), two-finger scrolling up, down and sideways, and a right click in a clickpad's bottom-right corner. Taps are ignored while you type.
- New: Settings > Mouse and touchpad: pointer speed, acceleration, tap to click, natural scrolling and ignoring the touchpad while typing.
- New: plugged-in devices are recognised. A notification names each USB device (keyboard, mouse, game controller, camera, audio device, printer, Wi-Fi adapter and more) and says when Rudolf OS has no driver for it.
- New: USB drives and SD cards open by themselves in File Explorer's Drives list; the notification opens them. ⏏ Eject makes a drive safe to unplug.
- New: Settings > Devices lists the connected drives, USB devices, keyboards, mice and touchpads.
- New: after an update, a notification tells you what changed, and "What's new" shows every version's changes.
- Fixed: game controllers no longer move the mouse pointer.
- Security: drives are mounted without device files, set-user-ID or programs run from them, and websites cannot open the system's file dialog.

## 1.1 (2026-10-11)
Summary: the first public release
- Boots on real computers: Rudolf Boot (BIOS) and UEFI, from DVD or USB; install to disk with saved data; recovery mode, updates with rollback, factory reset.
- Task Manager, App Store with sandboxed apps, Code Editor, Image and PDF viewers, Screenshot and screen recording, Calendar, Clock, Spreadsheet, Presentations, Contacts, Weather, Characters & Emoji, Event Viewer, Camera, Voice Recorder, Font Viewer, Developer Console.
- Alt+Tab, workspaces, overview, Start search, notification centre, quick settings, calendar flyout, pinned and grouped taskbar buttons, desktop files and widgets, resize from any edge.
- New File Explorer with tabs, split view, preview, thumbnails, search inside files, undo, ZIP, Open with and drives.
- Encrypted home folders, stronger passwords, lock screen, administrator prompts, guest account and parental controls, backups.
- Screen reader, magnifier, dark and high-contrast themes, scaling, keyboard and mouse assistance, input methods, Arabic and Hebrew.
- Emu (Super Nintendo and Nintendo DS), Blitzen (offline coding assistant), Linux apps from Flathub and a Debian 13 terminal.
