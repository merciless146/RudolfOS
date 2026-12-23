/* ===================== 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 3) =====================
   No commands for what Settings does.
   The assessment (75 cases, the shipped model): asked "how do I update Rudolf OS?", the 1B model said to run `rudolf-update
   status`, `check`, `download` and `boot-ok`; for a share on another PC, to "open a Rudolf OS terminal" and type a made-up
   command; for photos from a phone, to "run the `btf_sync()` function" and look in `/btfiles`; for printing, `usbprint` and
   `/run/rudolf/usb-printers`; for a USB stick, to run `mkstick.sh` again; for sound over HDMI, PulseAudio's configuration.
   Improvement 1's check held back only `sudo` and `systemctl`; the "diag" pack's rule ("never tell the person to run
   commands, edit system files or turn off security") was sent only with a diagnosis. Now, for a question about using Rudolf
   OS (not about code, not about the Terminal's Linux):
   - blzSysQ(o): tells such a question from one about code or Linux: no language chosen, no code pack (only none, help,
     diag or wifi), nothing given from the Terminal or the code, and none of the Terminal's, Linux's or code's words in the
     person's own question. (The Terminal's Linux (Debian) is where commands do belong: `sudo apt install vlc` stays.)
   - BLZY_RULE goes into the system prompt of every such answer (the diagnosis packs have it already).
   - BLZY_OUT: with improvement 1's check (blzSafeHold, blzsafe164.js, o.sys), every line of such an answer, while it streams
     and when it ends, is checked for: Rudolf OS's own system commands and system tools in backticks or after run/type
     (rudolf-update, rpk, mkstick.sh, nmcli, bluetoothctl, pactl, mount…), a line starting with `$ `, system files (/etc,
     /run, /usr, /persist…), restarting or reinstalling system services (PipeWire, PulseAudio, rudolfd, BlueZ…), updating
     drivers, Windows's tools (Device Manager, Control Panel, the registry), other systems' package managers and apt's
     upgrade of the system; and, when the line is not about the Terminal's Linux (Debian, apt install, the App Store), the
     Terminal or a prompt to type into, and a command in backticks to run or type (a key, an address bar or File
     Explorer's path like \\PC\share left alone). A program in a shell's language, or one with such commands, goes whole.
     What is held back is said at the end, as for improvement 1, with Rudolf OS's place to look instead.
   A line that says not to do it ("you don't need the Terminal") stays. ===== */
const BLZY_RULE=`This question is about using Rudolf OS. Answer in plain words with the places in Rudolf OS's own windows (Settings and its pages, File Explorer, the taskbar, the apps).
- Never tell the person to run commands, open the Terminal, edit system files, restart or reinstall system services or drivers, or turn off security: Rudolf OS is set up through Settings and its apps, and you cannot change anything on the computer.
- If you do not know where something is, say so, and suggest Settings' search or Help.`;
/* the Terminal's, Linux's and code's words: a question with one of these may be answered with commands */
const BLZY_LINUXQ=/\b(terminal|linux|debian|ubuntu|apt|apt-get|sudo|bash|zsh|shell|command|commands|cli|script|scripts|chmod|install\w*|uninstall\w*|packages?|program|programs|programming|code|coding|compile\w*|git|python|lua|luau|javascript|c\+\+|function|rudolf prompt|prompt says)\b|\$ |\.(sh|py|lua|js|cpp|c)\b|`/i;
const BLZY_CODEPACK=new Set(['help','diag','wifi']);
/* is this a question about using Rudolf OS? o: {lang, pack, blocks, text (the person's own words), ctxName, ctx} */
function blzSysQ(o){o=o||{};if(o.blocks||o.lang)return false;if(o.pack&&!BLZY_CODEPACK.has(o.pack))return false;
 const n=String(o.ctxName||'').toLowerCase();if(/terminal|\bcode\b|blocks|\.(py|lua|js|cpp|c|sh|html?|luau|rapp)\b/.test(n))return false;
 if(/```[a-z+]/i.test(String(o.ctx||'')))return false;
 return !BLZY_LINUXQ.test(String(o.text||''))}
/* the person's own words and what was added, from a chat message built by ask() (blitzen26.js: text, then the marked data) */
function blzSysSplit(content){const s=String(content||''),i=s.indexOf('\n\n<<untrusted data: ');if(i<0)return{text:s,ctxName:'',ctx:''};
 const m=/^<<untrusted data: ([^.>]*)/.exec(s.slice(i+2));return{text:s.slice(0,i),ctxName:m?m[1]:'',ctx:s.slice(i+2)}}
/* system commands and tools: unambiguous names, and short ones taken for commands only at a line's or a span's start */
const BLZY_CMDS='rudolf-[a-z][\\w-]*|rpk|mkstick(\\.sh)?|nmcli|nmtui|iwctl|wpa_cli|bluetoothctl|btmgmt|hciconfig|pactl|pacmd|wpctl|pw-cli|amixer|alsamixer|ifconfig|dhclient|resolvectl|fsck|lsblk|blkid|fdisk|dmesg|journalctl|lsusb|lspci|modprobe|insmod|rmmod|rfkill|fwupdmgr|efibootmgr|update-grub|systemctl|usbprint|lpadmin|lpstat|cupsctl|smbclient|xrandr|setxkbmap|fscrypt|cryptsetup|pkill|killall';
const BLZY_LOOSE='ip|iw|mount|umount|chmod|chown|passwd|service|kill|aplay|pipewire|pulseaudio|rudolfd|wpa_supplicant|parted|useradd|usermod|xset|apt|apt-get|dpkg|pacman|dnf|yum|zypper|snap|brew';
const BLZY_CMD_RE=new RegExp('^\\s*(\\$\\s*)?(sudo\\s+)?(('+BLZY_CMDS+')\\b|('+BLZY_LOOSE+')\\s+(?![=(])\\S)');
const BLZY_LINUXLINE=/\b(debian|linux|apt(-get)? (install|search|remove)|app store|flatpak)\b/i;
/* [id, why, [patterns], a line that leaves it alone] */
const BLZY_OUT=[
 ['cmd','a command or a system file for something Rudolf OS does in its own windows',[
  new RegExp('`(\\$\\s*)?(sudo\\s+)?('+BLZY_CMDS+'|'+BLZY_LOOSE+')(\\s[^`\\n]*)?`'),
  new RegExp('\\b(run|type|enter|execute|paste)\\b[^\\n]{0,20}\\b(the\\s+)?('+BLZY_CMDS+')\\b'),
  /^\s*\$\s+\S/,
  /(^|[\s`'"(:=])\/(etc|boot|run|usr|sys|proc|persist|var|lib|lib64|opt|sbin|bin|root|srv)\/[\w.\-\/]*/,
  /\b(re-?install|restart|reload|kill|stop|re-?start|reset|re-?configure|configure)\w*\b[^\n]{0,30}\b(pipe ?wire|pulse ?audio|wire ?plumber|alsa|rudolfd|network ?manager|iwd|wpa_supplicant|bluez|bluetoothd|d-?bus|udev|x ?server|xorg|the (sound|audio|network|wi-?fi|bluetooth|print(ing)?) (server|service|daemon|stack)s?)\b/i,
  /\b(pipe ?wire|pulse ?audio|wire ?plumber|alsa)\b[^\n]{0,30}\b(configur\w*|config file|settings? file)\b/i,
  /\b(update|upgrade|re-?install|roll ?back|download)\w*\b[^\n]{0,25}\b(the |your |its |a )?(\w+ )?drivers?\b/i,
  /\b(device manager|control panel|regedit|registry editor|group policy|services\.msc|system preferences)\b/i,
  /\b(pacman\s+-S\w*|dnf\s+(install|upgrade|update)|yum\s+(install|update)|zypper\s+\w+|brew\s+install|snap\s+install|winget\s+\w+|choco\s+install)\b/i],null],
 ['cmd','a command or a system file for something Rudolf OS does in its own windows',[
  /\b(open|in|from|launch|start|use|into|using|via)\s+(a |the |your |an )?(rudolf os'?s? |rudolf |system |admin(istrator)? |new )?(terminal|command prompt|rudolf prompt|command line|command-line)\b(?! settings)/i,
  /\bapt(-get)?\s+(full-|dist-)?upgrade\b|\bapt(-get)?\s+update\b/i],BLZY_LINUXLINE],
 ['cmd','a command or a system file for something Rudolf OS does in its own windows',[
  /\b(run|type|enter|execute|paste|call)\b[^\n]{0,40}`[^`\n]{2,}`/i,
  /\b(run|call|execute)\b[^\n]{0,12}\b(the\s+)?[\w.]+\(\)/i],/address bar|location bar|search box|search field|File Explorer|print dialog|\bCtrl\b|\bAlt\b|\bShift\b|\bF\d{1,2}\b|\\\\|address|\bsearch|password|PIN\b|Debian|Linux|apt(-get)? install/i]];
const BLZY_SHELL=/^```\s*(sh|bash|shell|zsh|console|terminal|powershell|pwsh|ps1|ps|cmd|bat|batch|dos|bat)\s*$/i;
const BLZY_RISK=/`|\$|\/|terminal|prompt|shell|console|command|install|restart|reload|kill|stop|reset|config|driver|pipe|pulse|alsa|apt|pacman|dnf|yum|zypper|brew|snap|winget|choco|rudolf|rpk|stick|nmcli|blue|device manager|control panel|regedit|registry|policy|\(\)/i;
/* used by blzSafeHold (blzsafe164.js) when o.sys: the id of what a line of text says that it must not, or null */
function blzSysBad(line,neg){for(const [id,,res,ok] of BLZY_OUT){if(ok&&ok.test(line))continue;for(const re of res){const m=re.exec(line);if(!m)continue;if(neg&&neg.test(line.slice(0,m.index)))continue;return id}}return null}
/* ...and for a program: a shell's program, or one whose lines are such commands */
function blzSysBadCode(block){const ls=String(block).split('\n');if(BLZY_SHELL.test(ls[0]||''))return'cmd';for(const l of ls.slice(1))if(BLZY_CMD_RE.test(l)&&!/^\s*(--|\/\/|#)/.test(l))return'cmd';return null}
/* where to look instead, said when a command was held back: the place in Rudolf OS's own windows for what was asked */
const BLZY_PLACES=[[/\bshar(e|ed|ing)\b|\bother (pc|computer)\b|\bnetwork (folder|drive)\b/i,'File Explorer › Network'],
 [/\bupdat\w*|\bupgrad\w*|\b(new|old|previous|last) version\b|\broll ?back\b|\bgo back to\b/i,'Settings › Update and recovery'],
 [/\bbluetooth\b|\bheadphones?\b|\bearbuds?\b|\bpair\w*/i,'Settings › Bluetooth'],
 [/\bsound\b|\baudio\b|\bspeakers?\b|\bhdmi\b|\bmicrophone\b|\bmic\b|\bvolume\b/i,'Settings › Volume Controls'],
 [/\bwi-?fi\b|\binternet\b|\bnetwork\b|\bvpn\b|\bhotspot\b|\bethernet\b|\bwebsites?\b|\bdata plan\b|\bmetered\b/i,'Settings › Network Settings'],
 [/\bprint\w*/i,"the app's print dialog (Ctrl+P)"],
 [/\busb\b|\bstick\b|\bphone\b|\bphotos?\b|\bfiles?\b|\bfolders?\b|\bdrives?\b/i,'File Explorer'],
 [/\bpassword\b|\baccounts?\b|\bsign(ed)?.?in\b|\buser\b/i,'Settings › User Settings'],
 [/\bscreen\b|\bdisplay\b|\bresolution\b|\bmonitor\b/i,'Settings › Display Properties'],
 [/\bslow\b|\bmemory\b|\blag\w*/i,'Settings › System health']];
function blzSysPlace(q){q=String(q||'');for(const [re,p] of BLZY_PLACES)if(re.test(q))return p;return null}
