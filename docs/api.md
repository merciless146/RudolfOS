# rudolfd's API for the parts that draw the desktop

rudolfd (iso/sys/rudolfd.c) serves the desktop page on http://127.0.0.1:8080/ and an API under `/api/`. Every API
request carries the `X-Rudolf-Token` header: a random token made at each start and written only into the page rudolfd
serves (`window.RUDOLFD.token`), so websites cannot use the API. Since 1.5.9 the page and the API answer only the
desktop's own processes (its memory group, /sys/fs/cgroup/desktop) and root: any other program on the computer gets
403, even with the token (iso/sys/rudolfd-peer.inc). Replies are JSON with `"ok": true`, or `"ok": false`
and an `"error"` to show, with an HTTP status (400 a bad request, 403 refused, 404 not there, 409 not possible now,
423 locked, 429 wait, 500 failed).

(1.6.1, docs/plan-1.6.1.md Part 20) With rudolfd's confinement on (/persist/etc/rudolf-confine; off by default), each
window gets only what its own code asks for: the page (Standard's, Lite's and the native desktop's app windows) the
paths in iso/sys/rudolfd-winapi.h's page list, the native shell (rudolf-native) its own; anything else is 403 "this
window does not use that part of the API" and a line in the health log. A request rudolfd could not confine as it
should is 503. A new request the page or the shell asks for needs `python3 iso/systools/winapi.py --update`.

Plan 1.5.9, 11.4: what new features need keeps its logic and state in rudolfd and the services, so that what draws the
desktop (the page today; the native desktop engine being prototyped, plan Part 12) only shows state and sends choices.
Each part's API is written down here with its first use. (Older endpoints are described where they are made, in
rudolfd.c and its .inc files.)

## The native desktop engine (1.5.9, plan Part 12; rudolfd-desktop.inc)
What rudolf-native needs that only the desktop page knew. Settings, pinned apps and accounts are read from the copy of
the page's storage rudolfd keeps (`POST lsync`, /home/rudolf/.rudolf-ls.json: `{"gen":N,"data":{key: string}}`);
rudolf-native never reads that copy itself, and never sees a password hash or a key except the session's.

| Request | What it does |
|---|---|
| `GET desktop/accounts` | The sign-in screen's accounts: `{"setup", "guest", "last", "accounts":[{"id","n","r","key","old","keys"}]}`. `r` admin or user; `key`: signs in with an old page-only security key (only Standard can, until it is set up again under Security keys); `keys` (1.6.1): how many security keys rudolfd reads for it (then `desktop/login` asks for one); `old`: a password hash from before 1.4 (sign in once with Standard); `last`: the account used last; `guest`: the guest may sign in; `setup`: Rudolf OS has been set up. |
| `POST desktop/login` | Body `{"n":NAME,"p":PASSWORD}` or `{"guest":true}`. Checks the password as the page does (`p2$SALT$HASH`: PBKDF2-HMAC-SHA-256, 210 000 rounds), makes the password's key (PBKDF2 with the account's salt `ks`), opens the file key (`fk`, AES-256-GCM), and for an account whose files are on the disk opens its encrypted folder with the home folder's key (HKDF-SHA-512 of the file key, salt "rudolf-os home folder", info the account's id) and the session's binds, as `home/unlock?session=1`. Replies `{"id","n","r"}`. A wrong password: 403 and the health log ("signin"); five in a row: 429 for 15 s. (1.6.1) An account with security keys (rudolfd-fido.inc): after a right password, 401 `{"need":"key"}` before anything is opened; again with `"k":true`, a touch of one of its keys (30 s), and the file key is the keys' copy (an account that requires a key has no other). No code is asked then. |
| `POST desktop/logout` | Locks the account's folder (as `home/lock`) and ends the session. |
| `POST desktop/lock` | The lock screen is up: `desktop/session` answers 423 until unlocked. |
| `POST desktop/unlock` | Body `{"p":PASSWORD}`: the session's account's password (the guest: none). (1.6.1) An account with security keys: then 401 `{"need":"key"}`, and with `"k":true` the touch, as `desktop/login`. |
| `POST desktop/admin` | (1.6.2, plan-1.6.2 Part 39) Body `{"n":NAME,"p":PASSWORD}`: an administrator's permission for a native app (librudolf-ui's administrator prompt, as the page's `elevate`, which checks the hash in the page: a native app is given none). Only while an account is signed in on the native desktop (404 otherwise); 403 for a wrong password or an account that is not an administrator, counted with the lock screen's (five: 429 for 15 s). |
| `GET desktop/keys?acct=ID` | (1.6.1, rudolfd-fido.inc; docs/security-keys.md) The account's security keys: `{"keys":[{"i","name","added","last"}],"req","lib","devs","bad"}`: `req` a key is required (the files need one), `lib` libfido2 is there, `devs` FIDO keys plugged in now, `bad` the record is damaged. No secrets. |
| `POST desktop/keys/signin` | (1.6.1) Body `{"n","p"}`: the password checked (wrong ones counted per account as the codes are: 5, then 30 s doubling), then 401 `{"need":"key"}`; again with `"k":true`: waits up to 30 s for a touch of one of the account's keys (its signature over a new challenge checked with the key's public key, its counter, user presence), then `{"pk","fk","pv"?,"req","fks"?}`: the password's key and the file key as hex (as `desktop/session`), an administrator's private key (PKCS#8, base64); `fks`: a new box the page keeps when its own was lost while keys were not required. A key that is not the account's: 403. |
| `POST desktop/keys/add` | (1.6.1) Body `{"n","p","name","pin"?,"k"?}`: a new key (up to 5), touched twice (its credential, then its hmac-secret); a key with a PIN: 401 `{"need":"pin"}` (the PIN is used once, never kept); while keys are required, first `{"need":"key"}` and a touch of one of the account's keys. The first key's answer has `fks`, the box the page keeps in the account. Keys without hmac-secret (U2F only): 409. |
| `POST desktop/keys/remove` | (1.6.1) Body `{"n","p","i"}`. Not below two while a key is required (409). |
| `POST desktop/keys/require` | (1.6.1) Body `{"n","p","on","k"}`: on needs two keys and a touch, and checks the whole way (the key, the page's box, the file key) before the password's copy of the key secret is deleted; the page then deletes its own copies (`fk`, `priv`). Off: a touch, then the page makes them again. |
| `GET fp/status[?acct=ID]` | (1.6.3, rudolfd-fprint.inc; the fprint root helper, rudolf-fprint.c, with libfprint) The fingerprint reader: `{"helper","readers":[{"name","driver","id","scan","stages","identify","storage"}],"unsupported":[{"usb","name"}]}` (`unsupported`: a USB reader on libfprint's own list of readers it does not support); with `acct`: `"disk"` (its files are on this disk), `"open"` (open now), `"fingers"`, `"signed"` (signed in with its password since the start), `"fails"`, `"ready"` (a finger is taken now) and `"why"` not: `helper`, `noreader`, `nofingers`, `restart`, `tries`. |
| `POST fp/enroll` | (1.6.3) Body `{"acct","finger","n","p"}`: the account's own password, or an administrator's (another account's). The account's files must be on the disk and open (409 `disk` or `locked`). Waits for the reader's scans (progress in `GET fp/progress`: `{"stage","of","msg"}`): `{"ok":true,"finger"}`. FINGER: `left-thumb` … `right-little`. The prints are kept encrypted under the account's file key. |
| `POST fp/remove` | (1.6.3) Body `{"acct","finger"|"all":true,"n","p"}` (as enroll). |
| `POST fp/verify` | (1.6.3) Body `{"acct","for":"unlock"|"admin"}`: waits up to 30 s for a finger, compared with that account's prints only. 200 `{"ok":true,"acct","n","finger"}`; 403 `{"left"}` not recognised; 423 `{"need":"password","why"}`: `restart` (the account has not signed in with its password since the start, or signed out), `tries` (five fingers not recognised in a row), `guest`; 404 no reader or no fingers; 408 no finger in time; 409 cancelled. `"for":"admin"`: an administrator's finger only, and the answer has `"t"`, a one-time answer (60 s, once) that rudolfd's own administrator checks (desktop/admin, and the requests checked by desk_admin_check) take as the password when sent as `"fp:"+t`. |
| `POST desktop/unlock` with a finger | (1.6.3) Native's lock screen: `{"f":true}` waits up to 20 s for the session account's finger (the gates of `fp/verify`); an account with an authenticator app: 401 `{"need":"code","ft"}`, then `{"ft","c"}` (a wrong code: a new `ft`; an answer is taken once). An account with security keys: 423 `"why":"key"` (the password). |
| `POST fp/cancel` | (1.6.3) A waiting enroll or verify ends (409 `cancelled`). |
| `POST fp/password` | (1.6.3) Body `{"n","p"}`: the password was used (the page's lock screen and prompts): checked here, and the account's count of fingers not recognised starts again. |
| `POST desktop/keys/reset` | (1.6.1) Body `{"n","p","acct","k"?}`: an administrator removes another account's keys (before resetting its password with the administrator's copy of its file key); the administrator's own key is touched when it has keys. |
| `GET desktop/session` | For the one-app pages (desktop/oneapp59.js): `{"id","n","r","pk","fk"}`, the account and its two keys as hex (the password's key and the file key: what the page itself derives at sign-in), so `index.html#app=NAME` signs in without the password. 404 without a session, 423 while locked. Kept root-only in /run/rudolf/native-session. |
| `GET events/wait?shell=1` | (1.6.0) On the native desktop (/run/rudolf/wm-native) rudolfd's events (the power key, the keys' indicator `osd …`, `taskmgr`, the charger, drives, Wi-Fi, the memory guard) are the native shell's: only a request with `shell=1` takes them; any other gets none (`{"events":"","native":true}`, after 20 s for `events/wait`), and the page stops asking. The shell shows the power dialog, the indicator and Task Manager itself and gives the page of one app window (the one in front) the rest. |
| `GET desktop/settings` | What the shell draws, for the session's account (`bd95set:ID`), before sign-in the last settings (`bd95set`): `{"gen","acct","s":{…},"pins":[…],"notes":N,"wallpaper":bool,"wpacct"}`. `s` has, as the page keeps them: bs, b1, b2, dyn, dm, lat, wpimg, wpfit (background); tb, tbstyle, tbac, tbacm, tbbstyle, tbbac, tbbacm (taskbar); twstyle, twacm (title bars); accent, darkui, ck, h24, df, tz, doff, ff, fs, lang, scale, icons, icstyle. `wallpaper`: a picture of your own is there for the shell, `wpacct` the account to ask `desktop/wallpaper` for (before sign-in the last account, when the last settings show its picture). `pins`: the pinned apps (`bd95pins:ID`); `notes`: how many notifications the page keeps (`bd95notif:ID`); `gen` changes whenever the page's storage does. |
| `GET desktop/apps[?acct=ID]` | (1.6.0: with `acct`, that account's last catalogue, else the last one) `{"apps":[{"k","name","icon","kw","ic"}],"bg":{KEY:{"n","d","l"}},"hide":[…],"icons":{IC:"data:image/png;base64,…"},"desk":[{"n","k","kind","ic","icon"}],"cells":{NAME:[C,R]},"is","ver","acct"}`: the start menu's list (`ic`: the app's picture in `icons`, drawn by the page in its icon style, 48 px; `desk`: the desktop's icons the account sees, `cells` their places on the page's grid and `is` the icon size, 1.6.0), the drawn backgrounds' dark and light pictures (files beside the page, www/a/) and the account's hidden apps, as the page wrote them. |
| `POST desktop/apps` | The page, after each sign-in (any engine): that JSON, at most 1 MB. Kept in /home/rudolf/.rudolf-apps.json, and (1.6.0) as its account's (`acct`) in /home/rudolf/.rudolf-apps/ID.json. |
| `GET desktop/cells?acct=ID` | (1.6.0) Where the native shell put the desktop's icons: `{"NAME":[COLUMN,ROW]}`; `{}` until it moved one (the page's own places come in `desktop/apps` `cells`). |
| `POST desktop/cells?acct=ID` | The shell, when an icon is moved or arranged: that JSON, at most 64 KB. Kept in /home/rudolf/.rudolf-cells/ID.json. |
| `POST desktop/widgets?acct=ID` | (1.6.0) The native shell's desktop widgets: the page's list (`[{"t","x","y","txt"}]`), at most 256 KB, kept in /home/rudolf/.rudolf-widgets/ID.json with the page's own value (bd95widgets:ID) it replaced; `GET` gives that file. `desktop/settings` answers `widgets` (this list while the page's own is still the one it replaced, `wgown`: true; else the page's), `wloc` and `wunit` (the weather's place and unit, bd95wloc and bd95wunit). (1.6.0, item 3) and `cal`: the Calendar's events (bd95cal:ID, `[{"d","t","title"}]`) for the calendar under the clock, and `notif`: the notifications' list (bd95notif:ID) for their centre; `s` also has quick settings' switches nl, dnd, sr, mag, cb, vk, touch, (1.6.0) and Night light's strength and hours and the magnifier's zoom (nlv, nlsched, magz), which the native shell applies to the whole screen. |
| `GET desktop/wallpaper?acct=ID` | A picture of your own (JPEG), as the page gave it; when the page has not given it yet (no page has loaded it, as at the first start of Native) or gave another picture than the settings show, rudolfd makes it from the page's database mirror (idbm: the record `wp:PICTURE`); 404 when there is none. |
| `POST desktop/wallpaper?acct=ID[&img=PICTURE]` | The page, when it loads or changes a picture of your own (it lives in the page's IndexedDB): the JPEG it made of it, at most 16 MB; an empty body removes it. Kept in /home/rudolf/.rudolf-wallpaper/ID.jpg (and which picture it is in ID.img). |
| `GET desktop/dropped?path=PATH` | (1.6.1, plan-1.6.1 Part 13) A file dropped from a Linux app onto the native desktop, for the page that keeps it (oneapp59.js `oaXdrop`): the file itself (at most 64 MB), read by the signed-in account's own Linux user, every step of the path opened without following a link. Only the account's own folder (under /home/acctUID, /persist/accounts/ID or Debian's /home/rudolf) and the drives (/media); Flatpak's document portal (/run/user/UID/doc/…, /run/flatpak/doc/… in a sandbox) is mapped to the real file it names (its `user.document-portal.host-path`), which must be one of those. Else `{"ok":false,"error":WHY}`: `nobody` (409; also the guest), `path` (400: not absolute, `.` or `..`, or too long to be whole), `outside`, `link`, `folder`, `unreadable` (403), `gone` (404), `too-large` (413). rudolfd-drop.inc. |

`desktop/engine` and `desktop/priority` are older (1.5.7: Settings' desktop engine; Task Manager's priority).

## The website data's key (1.6.1, docs/plan-1.6.1.md Part 20; rudolfd-webkey.inc)
| Request | What it does |
|---|---|
| `GET webkey` | What keeps the shared browser profile's website data at this start (written by the session's webkey_start): `{"state","why","t"}`, state `tpm` (a key sealed in this computer's TPM; `why`: why it is a new one, if it is), `none` (no TPM 2.0: Chromium's built-in key), `failed` (the TPM would not give it at this start; `why`), `off` (not started: an older session, or Lite). Never the key. docs/website-data-key.md. |

## ZIP files kept on the disk (1.6.1; rudolfd-dlzip.inc, dlzip.sh)
A download larger than 1.5 MB stays in the account's folder (/home/rudolf/Downloads/.accounts/ACCT/NAME) and Downloads holds
a reference to it (dl27.js). For such a ZIP (dlzip61.js): `name` is its name on the disk (no `/`, not hidden, no control
characters), `acct` the account's folder (`dl_acct_ok`); the file must be a plain file there, its real path the account's
folder's (no link on the way).

| Request | What it does |
|---|---|
| `GET dl/zip?name=&acct=` | What is inside, read with `unzip -l` as the desktop user (never as root): `{"ok","items":[{"name","size","dir"}],"more","total","bytes"}`, at most 20,000 items (`more`: there are others; `total` and `bytes` count them all). Not a ZIP: 422. |
| `POST dl/unzip?name=&acct=` | Extract here: the job `dl-unzip` (`GET job`), dlzip.sh with the paths in a root-only file. It checks the free space for the unpacked size, unpacks as the desktop user into a hidden folder in the account's folder, refuses entries with `..` or an absolute path, removes links, then moves each file flat into the account's folder under a free name ("name (2).ext"). Its log: `total N BYTES`, `progress I N PATH`, `dir PATH`, `file PATH<tab>NAME<tab>SIZE`, then `done N BYTES`, `stopped N BYTES` or `error MESSAGE`. 409 while another job runs. |
| `GET dl/zip?path=` | What is inside a ZIP at an absolute path the account may read — `/home/rudolf`, where drives are mounted, `/tmp`, `/var/tmp` and `/srv` (`DLZIP_ROOTS`, a colon list, adds others); no other `/home/<user>` is one of them, an account's Linux user being `acct<uid>` and its folder reached through `/home/rudolf`'s binds. Read as the desktop user: the same answer as above. No part of the path may be a hidden folder: the accounts' unencrypted downloads store and the shared quarantine live in ones. Not absolute, or a control character: 400; outside those places, or in a hidden folder: 403; not there, a link, or a folder: 404; not a ZIP: 422. |
| `POST dl/unzip?path=` | Extract beside it: the same job and the same listing, which unpacks as the desktop user into a hidden folder in the ZIP's own folder and then moves the whole unpacked folder into a free folder named after the ZIP (`game`, `game (2)`) — the ZIP's own names and folders as they are, nothing moved into any account's folder, so `dl/home`'s `unzip` is not changed. Its log has `dest FOLDER` before the `dir` and `file` lines, whose paths are relative to it. |
| `POST dl/unzip?stop=1` | Cancel: the job stops before the next file (what was moved stays, and is in its result). |
| `GET dl/unzipped` | The last extraction's whole result (the job's log is only its end): `{"ok","running","acct","dest","dirs":[PATH],"files":[{"path","disk","size"}],"end"}`; `dest` is the folder beside a ZIP (`""` when the files went flat into an account's folder). |
| `POST dl/unzipped` | The page has saved its references: the result is forgotten. |
| `POST dl/put?acct=&name=` | 1.6.3 (plan Part 10, item 1): the body, a ZIP in the account's own files, written as a **new** file into the signed-in account's Downloads folder (a free name beside one of the same name), so it is listed and extracted on the disk: `{"ok","path","name","size"}`. Refused: not POST (400), another account or `shared` (403/400), a name not ending `.zip` (400), bytes that do not start as a ZIP's (422), a drive that would keep less than 64 MB free (507). Made by descriptor, never over a file, never through a link. |
| `GET dl/read?path=` | Bytes of a file **inside the folder an extraction just made beside a ZIP** (its result's `dest`, recorded while the page still has that result, 15 minutes), for the antivirus over that folder: `off` (negative = from the end) and `len` (at most 8 MB) as `dl/read` has them. Any other file, another account's included: 403. |
| `POST dl/file?path=&to=` | A file inside that folder found bad: `to=quar` moves it into Downloads' quarantine (`dl/home`'s `quarantine`) and answers with its `path`, `name` and `size`; `to=del` deletes it. Any other file: 403, and nothing is moved or removed. |

While an extraction runs, or its result has not been taken (at most 15 minutes), `GET dl/home?acct=` for that account says
`"unzip":true`, and the page takes no file of that folder in as a download of its own (dl27.js `dlAdopt`, in every page).

## Game mode (1.6.1; rudolfd-game.inc, /usr/lib/rudolf/gamemode)
Root keeps game mode (docs/plan-1.6.1.md Part 19): the processor's energy preference raised (the power settings' `game=1`)
while any source is on, and the desktop's group slowed (`cpu.weight` 20) behind a Linux game; all put back when none is.

| Request | What it does |
|---|---|
| `POST game/on?src=page\|native&kind=page\|linux\|oracle[&pid=N]` | A full screen the desktop sees (Standard's page; the native desktop's window manager, with the window's `_NET_WM_PID`), said again every 2 s while it lasts: it counts 6 s at most, and not once its process (`pid`) is gone. The answer is `game/status`'s. |
| `POST game/off?src=page\|native` | That source's full screen is over. |
| `GET game/status` | `{"ok","enabled","on","throttled","sources":[{"src","kind","pid"}],"games":[{"pid","name"}],"cpu"}`: `games` asked through GameMode's D-Bus API (rudolf-portal's request files in /run/rudolf/game-req), `throttled` the desktop slowed. |
| `POST game/set?enabled=0\|1` | Settings › System health › Memory › Game mode (kept in /persist/etc/gamemode). |
| `POST game/set?reclaim=0\|1` | 1.6.3: "In game mode, free memory for the game": the desktop's memory compressed into zram while a full screen is in front (Chromium and Lite; same file). `game/status` says `reclaim`, `freed` (bytes this game) and `notFreeing` (why not now). |

## Graphics driver (1.6.1; rudolfd-gpu.inc, /usr/lib/rudolf/gpudriver)
Settings › Display › Graphics driver (docs/plan-1.6.1.md Part 19): the open driver (nouveau, NVK) or NVIDIA's, from the system
extension `nvidia-driver`.

| Request | What it does |
|---|---|
| `GET gpu/driver` | `{"ok","card":"10de:ID"\|null,"name","offered","why","extension":{"installed","version","state"},"choice":"open"\|"nvidia","inUse","version","fellBack":{"at","why"}}`: `fellBack` while the note of a switch back by itself has not been shown. |
| `POST gpu/driver/set?to=open\|nvidia` | The choice for the next start; the body `{"n":ADMIN,"p":PASSWORD}` (rudolfd checks it). `nvidia` is refused (`{"ok":false,"error"}`) for a card that is not offered. |
| `POST gpu/driver/ack` | The switch back was shown (the desktop's notification): its note is forgotten. |
| `GET gpu/driver/licence` | NVIDIA's licence (text), from the installed extension; 404 without it. |

## Oracle's Chromium window, where extensions run (1.6.3, docs/plan-1.6.3.md Part 7 step 3; rudolfd-extwin.inc)
| Request | What it does |
|---|---|
| `GET oracle/ext?acct=ID` | The extensions a Chromium window opened from Oracle allows: `{"ok","guest","any","running","keepassxc","encrypted","vetted":[{"id","name","kind","mb","what","installed"}]}` (the vetted list from the system, `/usr/share/rudolf/ext-vetted.txt`; `installed`: in this account's window). The account signed in now only (403 otherwise; Guest gets the list, nothing installed). |
| `POST oracle/ext?acct=ID&any=0\|1` | The administrator's switch, any extension from the Chrome Web Store; the body `{"n":ADMIN,"p":PASSWORD}`. Said in System health. |
| `POST oracle/extwin?acct=ID&url=U[&private=1]` | The account's Chromium window (or a new tab in it) at U: http(s) (never .onion), `chrome://extensions/` or `chrome://extensions/?id=ID`. The account signed in now only, never Guest; 409 while another account's window is open. Started as root (the drives helper's `ext-window`): its policy mounted for it alone, Chromium as the desktop's user. `private=1`: incognito. Closed at sign-out. |

## Format a USB stick (1.6.3, docs/plan-1.6.3.md Part 16; rudolfd-format.inc, rudolf-fmtcheck.h, the drives helper's format, format.sh)

Any account signed in, standard or administrator, with no administrator's password (the owner, 2026-12-02); never the Guest
session (403). Only a removable whole drive (USB, SD and other memory cards): never an internal drive, the drive Rudolf OS runs
from, the one holding this computer's RUDOLFDATA, the EFI system partition it started from, nor a drive with a partition the
system uses (mounted outside /media, swap, an opened encrypted partition): checked by rudolfd and again by the drives helper.

| Request | What it does |
|---|---|
| `GET drives/format-info?dev=DISK` | `{"ok":true,"can","why","guest","busy","stick"}`: `can` false with `why` (a sentence to show) when it may not be formatted; `busy` the job running now, in words ("" when none: Format waits for it); `stick` the drives helper's look at it: `{"dev","bytes","model","can","why","table":"dos"\|"gpt"\|"none","rudolf","image","parts":[{"dev","bytes","fs","label","mounted"}],"kinds":["fat32","exfat","ntfs","ext4"],"suggest","labelMax":{"fat32":11,"exfat":11,"ntfs":32,"ext4":16}}` (`rudolf`: a Rudolf OS stick, its question first; `image`: a disc image another program wrote; `kinds`: what this Rudolf OS can make; `suggest`: FAT32 up to 32 GiB, else exFAT). |
| `POST drives/format?dev=DISK&fs=fat32\|exfat\|ntfs\|ext4&label=NAME&mode=quick\|zero[&confirm=rescue]` | The job `format` (`GET job`): its log has `Step N/3` lines, with `mode=zero` first `PROGRESS DONE TOTAL SECONDS` lines (bytes), and at the end `READY PART` and `"NAME" is ready: KIND, SIZE.`; status 0 made, 4 in use (a file still open), 7 a tool missing, 9 a Rudolf OS stick, 10 the table, 11 the file system, 12 the read-back, 13 the zeros (from 10 on the stick is left without a file system: format it again). `label` (default `USB STICK`): 1 to `labelMax` characters, A–Z, 0–9, space and `- _ ! # $ % & ' ( ) @ ^ { } ~` (and `.` for NTFS and ext4), no space at either end, not starting with `-`; FAT32's in capitals. 400 a bad argument; 403 Guest, or a drive that may not be formatted (`error` says why); 405 GET; 409 another job running (which), or a Rudolf OS stick without `confirm=rescue`: `{"ok":false,"need":"rescue","error":QUESTION}`. |

## Ask again before system changes (1.6.4, docs/plan-1.6.4.md Part 12; rudolfd-fresh.inc)

The requests that reach the system are answered only with an administrator's answer to the prompt for that request, given within
the last 2 minutes, which rudolfd checks itself, whatever the token says. On by default; Settings › Security › Ask again before
system changes turns it off (with the administrator's prompt). Off, the requests behave as in 1.6.3.

The list (any method but GET; each acts only on POST): `install`, `install/beside`, `install/beside-remove`, `install/grow`, `install/shrink`, `install/shrink-cancel`, `mkstick`,
`keepfiles`, `bootfiles`, `factory-reset`; `desktop/keys/add`, `desktop/keys/remove`, `desktop/keys/require`, `desktop/keys/reset`,
`home/rekey`, `secureboot/prepare`, `secureboot/cancel`, `pkg/key`, `sys/developer` (unless `on=0`); `devlink/on`, `devlink/allow`
and `devlink/change` (with `on=1`); `sys/beta` (with `on=1`), `sys/set`, `sys/rollback`, `sys/tostable`, `sys/return`,
`sys/startup-check`, `sys/startup-files`, `bootmenu/set`, `update`, `rollback`; `fresh/switch` (unless `on=1`).

Such a request counts as confirmed when it carries one of:
- the header `X-Rudolf-Fresh: GRANT`, a one-time permission rudolfd gave for that request's name within 2 minutes (taken by the
  request whatever it was for: a permission given for another request, or an ended one, is used up and refused);
- an administrator's `{"n","p"}` in its JSON body (the requests that have always carried them), checked as the request checks them;
- for `desktop/keys/add`, `remove`, `require` and `home/rekey`: the account's own `{"n","p"}`, which the request itself checks.

Without one: `403 {"ok":false,"error":SENTENCE,"fresh":NAME,"why":WHAT}` (WHAT: what the request does, for the prompt), nothing done.

| Request | What it does |
|---|---|
| `GET fresh/switch` | `{"ok":true,"on":true\|false,"pwmin":8}` (`pwmin`, 1.6.5: the least length of a new password, below) |
| `POST fresh/switch?on=1` | On again: needs nothing. |
| `POST fresh/switch?on=0` | Off: on the list itself (a permission for `fresh/switch`). Said in the health log with who. |
| `POST fresh/grant?for=NAME` | Body `{"n","p"}`: an administrator's name and password (or `fp:` and a finger's one-time answer). `{"ok":true,"grant":64 hex,"for":NAME,"ttl":120}`; 400 NAME not on the list; 403 not an administrator, a wrong password (counted as the sign-in counts); 429 while waiting after failures; 500 more than 16 waiting. |
| `POST desktop/admin` with `"for":NAME` | (the native apps' prompt) as before, and the answer has `"grant"` for NAME. |

The switch is `/persist/etc/rudolf-fresh` (`off`; missing or anything else: on), root's. The permissions are root-only files in
`/run/rudolf/fresh`, named by the SHA-256 of the permission (which is written nowhere), with the request's name, when it ends
(CLOCK_BOOTTIME) and who gave it. Not on the list: Format a USB stick (any account, the owner's decision of 2026-12-02); the
confinement's switch (a file only). The accounts' record (made, removed, a password or an administrator changed) is Part 12's
next step.

### Files from Windows beside Rudolf OS (1.6.5, docs/plan-1.6.5.md Part 9, item 10)

Both requests are a job, done as the account's own Linux user, only for the account signed in and only on a partition that is open for it.

| Request | What it does |
|---|---|
| `POST mount?dev=P&ro=1` | As `mount?dev=P` for a drive inside this computer (the same administrator's name and password), opened to read only. One that is open already stays as it is. |
| `POST bring/look?acct=A&part=P` | The people on P and their folders, sized: the job's last line is `RESULT {"os","state","people":[{"name","bytes","folders":[{"k","files","bytes"}]}]}`. |
| `POST bring/take?acct=A&part=P&person=N&what=Documents,Pictures` | Those folders of N copied into the account's. `RESULT {"files","bytes","same","bad","online"}`; status 0, 3 (some could not be read), 28 (not enough room, nothing copied) or 130 (`bring/cancel`). |

### A new password is at least 8 characters (1.6.5, docs/plan-1.6.5.md Part 9, item 1)

The page makes the accounts' record and rudolfd keeps a copy of it (`lsync`). The record holds hashes only, so rudolfd is shown each new
password beside its hash first, and keeps no other. Characters are counted as a person counts them (iso/sys/rudolf-pwlen.h). A password
an account has already is never measured: not at a sign-in, an unlock or a prompt.

| Request | What it does |
|---|---|
| `POST accounts/newpw` | Body `{"h":HASH,"p":PASSWORD}`: 200 when PASSWORD has at least 8 characters and HASH (`p2$SALT$HASH`) is its hash; the hash's SHA-256 is then written in `/run/rudolf/newpw` (root's; the password nowhere). 400 otherwise, with the sentence to show. With `"own":NAME`: the password NAME has by the copy, moved from the page's older hash, of any length; 403 when it is not NAME's (counted as a sign-in), 429 while waiting. |
| `POST lsync` | A record that gives an account a password not measured so is held, whatever permission it carries and also while Ask again is off: the answer has `"held":true,"short":true`. Not held: the first accounts of a computer, and a backup's accounts sent with a permission for `accounts/restore` (`fresh/grant?for=accounts/restore`, an administrator's). |
| `POST debian/setup`, `debian/passwd` | The Linux password: the same least length. |

### Make Rudolf OS smaller (1.6.4, docs/plan-1.6.4.md Part 5, item 2)
- `GET install/shrink-plan`: `{"ok":true,"can":BOOL,"recovery":BOOL,"plan":TEXT}`, shrink.sh's plan (lines `part N FIRST LAST MIB`,
  `used MIB`, `min GB`, `max GB`, `recovery 0|1`, `pending GB`, `result WORDS`, then its words). Writes nothing.
- `POST install/shrink?size=GB` with `{"n","p"}` (an administrator, always; on the fresh list): Recovery mode only (403 otherwise).
  The request for the next start, which must be in Recovery mode, whose start-up makes RUDOLFDATA GB smaller before anything of
  the system runs (iso/initramfs/init); nothing is made smaller by the request itself. `{"ok":true,"words"}`, or `{"ok":false,
  "error","words"}` with shrink.sh's reason (outside 16 GB, what the files use plus 2 GB, or not smaller).
- `POST install/shrink-cancel` with `{"n","p"}` (an administrator; any mode): the request taken away.
