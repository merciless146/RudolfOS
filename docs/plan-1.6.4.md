# Rudolf OS 1.6.4: the account's own folders, an extension from a file, firmware seen, installing beside Windows, the Archive Manager's rest, File Explorer made native, and optional full-disk encryption

1.6.4 follows 1.6.3. The owner, 2026-11-28: **"Add gaps 1, 2, 4, 6, 7, and 8 from the list above to the plan for 1.6.4.
Gap numbers 3, 5, and 9 will be addressed as part of the 2.0 WendigOS project."** (WendigOS has been 3.0 since 2026-12-05.) The list is
`docs/gap-analysis-1.6.3.md`'s nine ranked gaps; this plan takes six of them, in its order, and the other three are
3.0's (`docs/plan-3.0.md`: the newest kernel and the "next" channel, Wayland, and Waydroid in the phone build).

**Where the six come from.** Three are new work (gap 1, gap 2, gap 4), two are parts already written for 1.6.3 that
nothing of was built (gap 6 is 1.6.3's Part 6, gap 7 is 1.6.3's Part 10, items 2 to 8), and one is a piece of 3.0's
wave 2 pulled forward because it is the desktop's most-used window (gap 8, File Explorer, step 1). **A seventh part has
no gap of its own:** the fingerprint readers (1.6.3's Part 2) are built, its last code step (#750) merged the day the
owner moved them here; what is left is the owner's checklist with a real reader, and it is Part 7 so that whatever that
checklist finds is fixed in one place. **An eighth part has no gap either:** optional full-disk encryption -- the owner's
question of 2026-11-29, answered in 1.6.3's PR #776 -- is a choice at install time, off by default, and it is Part 8 so
that the boot, the update, Recovery Mode and the installer's half of it are decided and tested together rather than one at
a time.
This plan is the
whole of them: the parts below are their items, and 1.6.3's plan keeps what was written there with a line saying where
it went, as `plan-1.6.3.md` does for the parts it took from 1.6.2.

## Parts
A part's numbered bullet points are its **items**: a reference reads "Part 5, item 2" (AGENTS.md, Terms).

### Part 0. Trusted Types: every place that writes HTML into the desktop page goes through a reviewed policy (1.6.3 Part 20, item 3e, moved here; the owner, 2026-12-02: "Move it to the start of 1.6.4")
The desktop page's strict Content-Security-Policy is enforced since 1.6.3 (Part 20, item 3d, #895): a document's script cannot run
even if the sanitizer missed it. **Trusted Types** is the third wall: Chromium refuses any string written into an HTML sink
(`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `srcdoc`, `DOMParser.parseFromString`, a script's `src`, a
worker's URL) unless it comes from a named policy, so a new place that forgets to sanitize fails loudly instead of opening a hole.
1.6.3 measured it (`CSP_TT=1`, Trusted Types reported only): one test alone (office_t) hands 57 distinct places' plain strings
to sinks; the page has about 1,000 `innerHTML` assignments (912 `innerHTML=`), 18 `insertAdjacentHTML`, 11 `parseFromString`,
9 `srcdoc`. A default policy that lets everything through would only rename the hole, so each place is converted.

**Items:**
1. **Two policies, no default:** `rudolf-doc` (HTML from data: files, messages, pages, anything a person or a site wrote; its only
   path is `safeHtml`, document mode where it is a document) and `rudolf-ui` (the page's own templates; it accepts only what the
   page builds, with every interpolated value escaped by `offEsc`/`esc`, checked by a test that feeds it data and expects the data
   to come out as text). Script URLs and worker URLs through a third, `rudolf-url` (only the page's own `/a/`, `/lib/` and `blob:`
   it made). No other policy may be created (`trusted-types rudolf-doc rudolf-ui rudolf-url`), none named `default`.
2. **Converted file by file**, with `iso/systools/htmlsinks.json` as the list (125 files, 609 places reviewed in 1.6.3): each
   sink rewritten to take a policy's output (or to build nodes with `textContent`/`createElement` where that is simpler), the
   file's entries in `htmlsinks.json` marked converted, its tests passing with Trusted Types **reported** (`CSP_TT=1`) and
   reporting nothing for that file. The files touching documents and the network first (WordPro, mail, Oracle's reader,
   Notepad, File Explorer's previews, the Office apps), then the rest.
3. **Enforced** in Chromium (`require-trusted-types-for 'script'` in the page's policy) once every file is converted and the whole
   page-test suite reports nothing; a test that an `innerHTML` with a plain string is refused. Lite and Native (WebKit) have no
   Trusted Types: `htmlsinks.py` stays their check, and a new unconverted sink fails `deadcheck.py` on every engine.
4. **Frames of their own** (Ruffle, Blitzen, `.RAPP`, saved pages) keep their own policies; Trusted Types is the desktop page's.
- **Who builds it:** the policies, `htmlsinks.py`'s check and the enforcement are Claude's (the page's security). The file-by-file
  conversions are well-defined and long: Freebuff's, a file or a few per PR, each reviewed by Claude before the owner merges.
- **For the owner:** nothing to see when it works; the desktop, the Office apps, mail and Oracle on Chromium as before.

### Part 1. The account's own folders (gap 1; the first part of 1.6.4 after Part 0)
`dl/*`'s `acct=` was compared with the signed-in account in the Archive Manager's PRs (#754, #755, #757): the list, the
bytes, the ZIP, the extraction, the quarantine and the clear all belong to the account that signed in (with nobody signed
in nothing is refused, the sign-in screen's moment), with the guest's and the shared store open to nobody's own. `home/*` was not, and there is no administrator's way to open another
account's folder on purpose.
- **1. `home/*`'s account is the session's.** `home/list`, `home/read`, `home/tree`, `home/write`, `home/delete`,
  `home/copy` and every other request that takes `acct=` compare it with the session (`/run/rudolf/home-session`), as
  `dl/*` does: the account signed in, or nothing is answered (`{ok:false}` 403, `"another account's folder"`). `home` —
  the list the sign-in screen's own pages and the session need before anyone has signed in — stays as it is, and so does
  every request while nobody is signed in, which is what keeps the sign-in housekeeping and the host checks working.
- **2. One administrator's way in, and only that.** An administrator opening an account's folder deliberately (the
  Storage page's "Open another account's files", the system report's collection) goes through the one-time answer
  `desk_admin_check` already gives the native apps: `home/*` also accepts `t=<the one-time answer>` in place of the
  session, and the answer names the account it was given for. A standard user has no such answer, and no answer is
  accepted for the vault: the folder is still locked until its account signs in.
- **3. The downloads store's account ids are the account's own.** `dlAcct()` lower-cases the id and `dl_acct_ok` takes
  lower case only, so two accounts whose ids differ in case would share one folder under
  `/home/rudolf/Downloads/.accounts/`. Accounts are made with lower-case ids already (`au_add`), and a request keeps
  refusing anything else; this item makes the store ask the account list when it makes a folder rather than trusting its
  own lower-casing, and says so in the security log when it finds a collision (an older computer's store).
- **4. `home/list` says what it is for.** It names every account and which folders are open, which any page of the
  desktop can read. It is the sign-in screen's and the session's list; it gains the caller's own session in its answer
  and Settings › Users stops asking it for anything but its own account. (Narrowing it to the sign-in window is the
  item after it, if the owner wants it: the desktop's own pages read it today.)
- **The tests:** `iso/qt/host/home164_t.sh` (new): `home/read?acct=`, `home/write?acct=`, `home/tree?acct=`,
  `home/delete?acct=` and `home/copy?acct=` for another account refused while one is signed in; the same allowed for the
  account signed in; `home/list` unchanged for the sign-in screen and for nobody signed in; the one-time answer from an
  administrator letting one account's folder through once and not twice; a standard user's answer refused; a store with
  two ids differing in case made once and named in the log. The existing `home*` cases of `rudolfd_t.sh` and of the
  desktop's own checks stay green (they run with nobody signed in).
- **Never weakened:** each account's files stay under its own fscrypt key, unreadable while it is signed out, root
  included; the guest's files stay in memory only; nothing here widens what a page can name without the session.

- **From 1.6.3 Part 19, item 4 (the owner, 2026-12-02):** the Library as the host of the signed system extensions, switched on
  here: the owner creates `LIBRARY_RELEASE_TOKEN` (fine-grained, `rudolfos-library` only, Contents read and write) as a secret
  of the "release" environment; the next release then publishes the extensions there too and `sysext-source` names the Library
  first. The code is in 1.6.3 (`iso/systools/libhost.sh`); 1.6.3's releases host them with the release only.

### Part 2. An extension from a file (gap 2)
The base is one signed, read-only image and a system part arrives as a signed system extension — which only this
project can publish, because the extension's signature is checked against the release key in `iso/trusted-keys.txt` and
the workflow that builds one runs in this repository. A printer's filter, a vendor's driver, a tool one computer needs
therefore waits for a release.
- **1. Install from a file…** Settings › Update and recovery › System extensions gains it: a file picker, the
  extension's name, version, what it covers (its files, its kernel modules, the services it starts) and its signature,
  then Install. The same row in the native Settings' Update and recovery page, and `rpk` learns `rpk ext add FILE`
  (`--yes` for scripts; the same prompt otherwise).
- **2. Everything a published extension gets, and nothing more.** Its signature is checked against the trusted release
  key only (never a key of its own, never a developer's key: that is the Library's chain, for apps); its `base=` and
  `kernel=` must be this base and this kernel; it may not replace or remove anything of Rudolf OS's (`/usr/bin/rudolf-*`,
  the base's own files, the kernel, the start-up files); it is **left out** rather than stopping the start-up if it
  fails to apply, and the computer starts without it and says so once; **Start once without extensions** stays a boot
  entry, so a person is never locked out by one; the security log records the install, the signature's key and the
  files it added, and removal takes them away again.
- **3. What the settings page says about the risk,** in plain words: an extension runs inside Rudolf OS's own read-only
  base, it is signed by this project's key, and a file from anywhere else is refused — with the check that a tampered
  copy (one byte changed) is refused before anything is written.
- **The tests:** `iso/qt/host/extfile164_t.sh` (new), with the checks' own signing key: a good extension installed from a
  file, applied at the next start, seen in its list, removed; one signed by another key refused; one for another base or
  kernel refused; one that replaces `/usr/bin/rudolf-settings` refused; one whose apply fails left out and the computer
  started; the boot entry without extensions; `rpk ext add` from a script; and the native page's rows against the web
  one. The screenshots under 2 % as every native page is measured.
- **The owner's checklist:** a real signed extension installed from a file, removed, and the computer's next start: on the
  Vivobook `usbprint` (the one extension published today, in `ext-ABI16`); on a computer with an NVIDIA card,
  `nvidia-driver` from the first release built with 1.6.3 Part 19 item 1 (it has never been published before that, and
  neither the Vivobook nor the Dell has an NVIDIA card).

### Part 3. Device firmware, seen and not touched (gap 4)
Nothing here lists or updates firmware; a mainstream system does. The machines this is tested on — the Vivobook, the
Asus desktop — have firmware that occasionally needs it, and today it is a manual job on another computer.
- **1. `fwupd`, read-only, in the base layer.** `fwupd` with what it needs (libxmlb, libjcat, gusb, glib, libarchive,
  libcurl's own copy already there), built by `iso/systools/mkfwupd.sh` the way `mkfprint.sh` builds libfprint: dpkg/ldd
  discovery, named failures, its own budget, `ci_release.sh` failing over it. Two ways to run it, both narrow: the
  daemon as a root helper asked by rudolfd (as `fprint` is), or `fwupdtool` run per request with its cache in
  PERSIST — chosen by the size and by whether the daemon's D-Bus is worth it, with the answer written here when the
  first PR is made. Either way: **CAP_DAC_READ_SEARCH and no more**, dropped before it reads a device, Landlock with
  the confinement switch on, and nothing listens.
- **2. Settings › Devices shows them.** Each device `fwupd` knows: its name, its vendor, its current firmware version,
  and "Update available: VERSION" where there is one, with the update's vendor and its own notes' first lines. Nothing
  is downloaded or written; the row says plainly what updating needs ("Update it on another computer with the vendor's
  tool", or the vendor's own instructions) — and the flashing itself is not this part.
- **3. The system report says them too,** so a report from a computer in trouble carries what its firmware is.
- **4. Off unless asked.** The daemon (or the tool) is started only when the page is opened or the report is made;
  nothing polls the firmware at idle or at start-up.
- **The tests:** `iso/qt/host/fwupd164_t.sh` (new), with a stand-in `fwupdtool`'s own JSON (a laptop with three devices,
  one having an update, one not supported): the page's rows, the report's section, the request refused for a standard
  user when the daemon is the route, and the tool not started at idle (the process list before and after a session).
  The screenshots against the web Settings under 2 %, light and dark.

- **Where (2026-12-01):** beside 1.6.3 Part 19's Drivers page in Settings › Display, so a computer's drivers and its
  firmware are found in one place; the same administrator check and the same way of saying what each would download.

### Part 4. Installing beside Windows on the same drive (gap 6; moved back to 1.6.3 as its Part 12 on 2026-11-29: not 1.6.4's, kept here only as written)
**Moved back to 1.6.3 on 2026-11-29, widened to every other system** (the owner: "made to cover dual/multi-boot for
whatever other operating systems are on the computer"): `docs/plan-1.6.3.md` Part 12. What follows is kept as written.
Nothing of it was built. Written in `docs/plan-1.6.3.md` under "Part 6", kept there as written; the substance, with its
own numbering here:
- **1. Room, made in Windows first.** The person shrinks Windows' partition in Windows' own Disk Management, which knows
  NTFS, BitLocker, the page file and hibernation; Rudolf OS uses only unallocated space and never resizes or writes to a
  Windows partition. The installer shows the disk's partitions by name, size and kind (EFI system, Microsoft reserved,
  Windows, recovery, free) and offers only a free area of at least 16 GB; Rudolf OS's guide and Settings' text say how,
  with the BitLocker recovery key and Windows' Fast Startup named.
- **2. What Rudolf OS writes, and nothing else.** One new partition in that free space, RUDOLFDATA, and Rudolf OS's
  start-up files in the disk's existing EFI system partition in their own folder only (`\EFI\rudolf\`), never touching
  `\EFI\Microsoft\` or `\EFI\Boot\`; if the EFI system partition is too small for them, it stops and says so.
- **3. Choosing at start-up.** A UEFI boot entry "Rudolf OS" (shim), put first; Rudolf's start-up menu gets a "Windows"
  entry that starts Windows Boot Manager from the same EFI system partition, so the person picks each time, with a short
  wait and Rudolf OS as the default (changeable in Settings › Update and recovery). A Windows update that puts Windows
  Boot Manager first again: Rudolf OS puts its entry back at its next start, and System health says so.
- **4. Secure Boot stays on for both,** Rudolf OS through Microsoft-signed shim as now, nothing enrolled on Windows'
  behalf.
- **The checks:** the installer's own host tests against a made-up GPT (partitions found, the free area chosen, the
  files written where they belong, a Windows partition never opened for writing); QEMU with Windows and Rudolf OS on one
  disk (both start, the menu, the entry put back); the owner's checklist on the Asus desktop, with Windows still
  starting afterwards.
- **Not in this part:** resizing or shrinking anything from Rudolf OS, a BIOS/MBR disk (whole-disk only), repairing an
  unbootable Windows, and Windows' own files' access from Rudolf OS (the partition is not mounted).

### Part 5. The Archive Manager, items 2 to 8 (gap 7; 1.6.3's Part 10, items 2 to 8, moved here)
Item 1 is the PRs of 2026-11-28 (#754, #757; #755 merged into it): one path for every archive on the disk, whatever its
size, with the antivirus by path and the guard that only ever touches the folder the extraction made. What is left is
what a person notices next; each item its own PR, as `docs/plan-1.6.3.md` writes them (kept there as written).
- **1. Choose where it goes, and merge when asked.** `Extract here`, `Extract to…` (a folder picker over the account's
  files and the drives) and "Extract into this folder" with the question when a name is already there (Replace, Keep
  both, Cancel for all); `dlzip.sh` takes the destination as a line of its request file.

  **Done, step 1 (2026-12-02), Freebuff's:** the disk ZIP's window has *Extract to…* beside *Extract here*. The folder is
  chosen in the account's own files (for a ZIP of its Downloads) or on a drive (the drives from `disks`, their folders through
  `fs/list`, as File Explorer reads them); when a name is already there the window asks once — *Replace*, *Keep both* or
  *Cancel*, which extracts nothing. `dl/unzip` takes `dest=` and `same=replace|keep`, and rudolfd allows a destination only
  where a ZIP may be read from (the desktop user's own places, a drive, /tmp; no hidden part of a path, never a link).
  `dlzip.sh extract`'s request has the destination on line 4 and the answer on line 5: the script moves each of the ZIP's own
  top-level names into it, one rename each, so a second extraction into the same folder updates it instead of making
  "Game (2)", and says what it put there with `top NAME` — the page's antivirus may read, quarantine or delete only inside
  one of those names, never another file of a folder the person chose. A folder of the account's own files takes the ZIP's
  folder there, updated in place. Tests: `iso/qt/shell2/dlzip61_t.js` 40/40 (cases 31–38: the picker, the drive, the
  question's three answers, and a second extraction into one folder), and the new `into` cases of `dlzip161_t.sh` (the
  names, the keep and replace answers, a folder that is not there) on Info-ZIP's unzip and on BusyBox's.
  **Next:** File Explorer's own *Extract here* still makes a new folder in the account's own files (the in-memory path), and
  item 2's summary should name these extractions' changed names too.
- **2. Say what was changed.** A summary line after extraction ("12 names were changed"), names kept as they are
  otherwise (no upper-casing, no 60-character cut), cut only what the filesystem refuses.
- **3. One file, and the ones you ticked, from a big archive.** `dl/zip` gains entry contents (one entry, a range of
  bytes for a preview) and `dl/unzip` a list of names, so `Extract selected` and a preview work on the disk path as they
  do in memory.
- **4. Install from the archive.** When an archive holds an installer (`.RAPP`, `.DEB`, `.EXE`, `.MSI`, `.AppImage`,
  `.bin`, `.run`, an `install.sh`, a folder with a `.desktop` file) the window names them above the list and offers
  `Install…`, which hands the file to what already exists (`rappInstall`, `installWizard`, with the administrator prompt
  they use from Explorer); an app's own update is named as one.
- **5. Read more, and say what is not read.** TAR.GZ, and whatever Info-ZIP already does (a password field for an
  encrypted ZIP, through the request file so it never appears in a command line); `7z` through a Linux app if one is
  there, or a plain sentence for the formats it cannot read; the TAR reader learns GNU long names and pax and drops
  links rather than following them.
- **6. A damaged archive is named as damaged, before anything is written.** `unzip -t` in the list step, the count of
  files that fail their checksum in the window, and an extraction into a new folder that is all-or-nothing (its hidden
  folder removed when it stops).
- **7. The window's small things.** Sort and a filter box, Select all/Select none, the ticked files' count and size in
  the status line, `Extract selected` disabled until something is ticked, Enter extracting, `Add a folder…` and
  `Remove` inside the ZIP, and the archive's own packed and unpacked totals in its title.
- **The tests, item by item:** `iso/qt/host/dlzip164_t.sh` (new) for rudolfd's half (a destination from the request
  file, a name that is there with each answer, an entry's bytes and a range, a list of names to extract, a TAR.GZ with
  long names, an encrypted ZIP's password never in a command line, a ZIP with one byte flipped) and
  `iso/qt/shell2/dlzip164_t.js` (new) for the page's half (one folder from a second extraction, the changed names said,
  tick two of 5,000 and extract exactly those, the installers named, the filter and the disabled button). The
  antivirus, the sandbox and the administrator prompts stay exactly as they are and are used, never widened; item 1's
  guard (`dlz_in_dest`, the `acct=` check) is what every item here builds on.

#### Decision (2026-11-29): the path mode does not reach an account's Linux home

An account's Linux user is `acct<uid>`, and `/home/acct<uid>` is its home; the path mode's roots are the desktop user's
places (`docs/api.md`'s `dl/zip?path=`, and the gap analysis). The open question was whether a signed-in account should be
able to open a ZIP kept in its own Linux home through `dl/zip?path=`. **It should not, and it cannot without undoing the
split:**

- **That home is its user's own, and only its user's.** `accounts` makes it with `mkdir`, `chown <uid>`, `chmod 0700`
  (`iso/sys/rudolfd-users.inc`), and `dl/zip?path=` reads as the desktop user: the request would stop at `EACCES` before
  the root list mattered. Making it readable would mean loosening the mode on every account's home — the one thing the
  per-account Linux user exists to prevent.
- **The person's files are not there.** Each account's folders are `/persist/accounts/<id>`, and `Documents`, `Pictures`,
  `Music`, `Videos` and `Downloads` are bound from there into `/home/rudolf` (`HOME_BIND`, `iso/sys/rudolfd-home.inc`). A
  ZIP the Archive Manager shows is under a root already, and a file a Linux app saves lands in the bound `Downloads`.
- **What is left there is the Linux user's own**: dot-files, caches, the keyring. Every path with a hidden part is refused
  anyway, so the reachable part of that home is empty by the same rule.
- **A root cannot depend on who signed in.** `DLZIP_ROOTS` is the process's environment, set by root at start and by the
  checks in their own runs; it is not something a page can widen. A per-account root would make the answer depend on the
  session as well as the path, which is the shape 1.6.3 took out of the API.

**If an account ever needs a file only its Linux user can see**, that file belongs in one of the bound folders, or in a bind
of its own: the path mode keeps its rule — the desktop user's places, nothing hidden — and does not learn a second one.

**The test it needs:** `iso/qt/host/dlzip164_t.sh` (new; root, on `fixtures/dlzipapi.c` as `dlzip161api_t.sh` uses it), with
the account's home made and 0700 in the fixture: `dl/zip?path=/home/acct1001/x.zip`, and a path under a second made-up
account's home, are 403; a link under a root pointing into `/home/acct1001` is 403 (the `realpath()` is what is tested); the
same ZIP under `/home/rudolf/Documents` is 200; with `DLZIP_ROOTS` naming a temporary folder a ZIP there is 200 and one
outside it is 403; and `/home/acct1001` is asserted 0700 owned by its uid, so a change to the account helper's mode fails
this case too.

### Part 6. File Explorer as a native program, step 1 (gap 8; taken from 3.0's wave 2)
On the native desktop File Explorer is a page of the whole desktop in a WebKit window: about 100 MB for a window that
should cost 15 to 40 MB — it is the desktop's most-used window, which is why this one step comes forward out of 3.0's
wave 2 (`docs/plan-3.0.md`, "The order"), and 3.0 keeps the rest of the wave.
- **1. The window and the folders.** `/usr/bin/rudolf-files` on librudolf-ui, as the native Settings and the Office
  apps are built: the page's window (its sizes and its two panes), the sidebar (Quick access, This PC, the drives and
  what is plugged in), the folder view (icons and details, the columns the page shows, sort by column, the tick and the
  status line), the address bar with its own places, back/forward/up, New folder and the context menu's own rows.
- **2. The same requests the page makes, and no new ones.** `home/*` and `file/*` through rudolfd exactly as
  `files25.js` asks them (so Part 1's session check is what the native app meets too), the drives from `disk/*`, the
  trash as the page has it. The checklist is the page's own, made from its code and its tests.
- **3. What it does not do yet, said as such:** copy, move, rename and delete in bulk (the page's own drag), the
  preview pane's viewers, search inside files, ZIP and extraction (Archive Manager's, and Part 5's when it lands),
  Wine's and Linux apps' own folders beyond what the page shows, and the drive tools. Each is drawn as the page draws a
  row it cannot choose, or left out of the native window's menu, and the page stays the way to them.
- **4. The switch.** Native opens `rudolf-files` for File Explorer (the Start menu, the taskbar, the desktop's `This
  PC`, `open explorer` asked of the shell, an app's "Show in folder") only once the whole step passes its checklist;
  Chromium and Lite keep the page.
- **The tests:** `iso/qt/native/files164_t.sh` (new) as `settings_t.sh` is: built with `RUI_WERROR=1`, checked
  hardened, used under Xvfb with a stand-in rudolfd (a home with folders, files, a drive, an empty folder, a file it
  cannot read): the window and its title, the sidebar's places, opening a folder and going back, the details' columns
  and a sort, the address bar, New folder, the context menu's rows, and a folder of 5,000 entries drawn and scrolled;
  every view compared with the web File Explorer **under 2 %** (light and dark, two accent colours); the memory at idle
  with a folder open against the page's (expected 15-40 MB against ~100 MB), recorded in the PR.
- **The owner's checklist:** File Explorer on the Vivobook against Chromium mode's — the folders he uses, a USB drive,
  a folder of photos, and Task Manager's memory for both.

### Part 7. Fingerprint readers, finished (no gap of the nine; 1.6.3's Part 2, moved here)
**All of 1.6.3's Part 2 is built and in main**, including its last code step: #750 (merged 2026-11-28) gave the
native apps' administrator prompt a finger (`librudolf-ui`'s `rui_elevate`, so every native app that asks for an
administrator has it at once: the reader's line, the finger's one-time answer in place of the password, never for a
standard user, the password always still working; `iso/qt/host/fpuiprompt63_t.sh` and `fprint-check.yml`'s `prompt`
job). The rest is the same three steps as before: the root helper `fprint` (libfprint, no daemon, no service to ask,
CAP_DAC_READ_SEARCH only, Landlock), each account's prints in PERSIST/fprint/ACCOUNT **encrypted under the account's own
file key** so that signing out locks them, rudolfd's `fp/*`, Settings › Users' Sign-in options, the page's lock screen
and prompts, and Native's lock screen, unlock and authenticator step. Its 972 KB in the base layer is already in the
images. What is left is the owner's own hardware, and it is this part's one item:
- **1. The owner's checklist with a real reader.** The Vivobook has no fingerprint reader (checked read-only,
  2026-11-23: its USB and I2C devices are a hub, the Bluetooth radio, the webcam, the touchpad and the system's buses;
  nothing on SPI), so this needs a supported USB reader from libfprint's list. On the Vivobook, Native and Chromium
  mode both: enrol a finger in Settings › Users; unlock the lock screen with it; answer an administrator's prompt with
  it (a native app's own prompt too, which is #750's); five wrong fingers and then the password; after a restart the
  password is asked; a reader libfprint does not support named plainly; Guest offered none.
- **If the checklist finds anything,** it is fixed here rather than in 1.6.3: that is what the part is for now, and the
  tests it would start from are `iso/qt/host/fprint163_t.sh` (50/50, libfprint's virtual reader with made-up
  fingerprints), `iso/qt/shell2/fprint63_t.js`, `iso/qt/native/nativefp163_t.sh` and `iso/qt/host/fpuiprompt63_t.sh`.
- **Not here:** a fingerprint as the first sign-in after a restart (it would need the file key kept where a finger
  opens it: the TPM, a part of its own if ever), a finger instead of two-step sign-in's code, and Android's own
  fingerprint use.

### Part 8. Full-disk encryption, optional (no gap of the nine; the owner's question, 2026-11-29)
1.6.3 encrypts what matters most per account -- each home is fscrypt, opened only by its key, and a locked one cannot be read
at all -- and leaves the rest of the disk as it is: `/persist`, the logs, the caches, swap, temporary files, and the metadata
of who used the computer and when. Whole-disk encryption closes that, and it costs an unlock at every start and a key that
the installer, the update and Recovery Mode all have to know about -- the most fragile part of the product, where a bug bricks
a computer. **The decision (2026-11-29): worth having as a choice at install time, off by default, and only with its own
tests; a part of 1.6.4, not a step of 1.6.3.**
- **1. The choice, in the installer, off by default.** *Encrypt the whole disk* in the installer's list of what it will do,
  beside the language and the disk, with what it protects and what it costs written under it: a passphrase at every start,
  and a lost passphrase and recovery key mean the data is gone. A computer that does not choose it keeps exactly today's
  layout, so no existing machine changes and nothing of this part runs on one.
- **2. LUKS2 under the base layer, unlocked once, before the image set is mounted.** The installer makes the volume and the
  image set lives inside it; the boot's own step asks once, before the base layer is mounted, so the session, the update and
  Recovery Mode find an ordinary disk. Each account's fscrypt home stays exactly as it is inside it (two layers, neither
  weakened), `/persist` is inside the volume, and so are swap and the temporary folders.
- **3. A recovery key, printed once and tried once.** A long key made at install, shown once and told to be kept off the
  computer, in a second LUKS keyslot, accepted by the same prompt as the passphrase; the installer's last page asks for it
  once to prove it works. A passphrase change keeps it, so a forgotten passphrase is not a lost computer.
- **4. The update, the installer and Recovery Mode.** An update reboots into the new layer with the volume already unlocked
  (no second prompt, and an interrupted update leaves a volume that still opens); the USB installer can install to an
  encrypted disk; `recovery.efi` asks for the passphrase before its own tools start and boots the official build's most
  recent stable version from the encrypted volume as it does now from a plain one.
- **5. The TPM, only if the owner wants the passphrase skipped.** Bound to Secure Boot's measurements after the machine is
  set up, with the passphrase always accepted as well, and a firmware or Secure Boot update that changes the measurements
  falling back to the passphrase with a line saying why rather than refusing to boot. Not in this part's first step.
- **The tests:** a host test of the installer's plan (the choice off makes today's layout; on makes the volume, the image
  set inside it, and the recovery key's keyslot, with the key opening it); the update's handover and Recovery Mode's prompt;
  a QEMU boot with a passphrase typed at the boot prompt and the desktop coming up, and with a wrong one refused and nothing
  mounted; and a measurement on the Vivobook of the first install and the first boot (AES-NI makes the day-to-day cost
  small; the first write of the image set is what an encrypted install pays).
- **Never weakened:** each account's files stay under its own fscrypt key and are unreadable while it is signed out, root
  included; the guest's files stay in memory only; Secure Boot, lockdown, module signing and the signature checks are
  untouched; and a computer that does not choose encryption is exactly the computer of today.
- **Not here:** a passphrase step on 3.0's Wayland path before that path exists, a TPM-sealed key per account (today each
  account's key comes from its password; that is a part of its own if ever), and encrypting the ISO or the update files
  themselves -- they are signed, not secret.

### Part 9. Rudolf OS's own partition: grown, shrunk, and encrypted beside another system (the owner, 2026-12-01 16:19 CST)
"Is it possible to set it up so that the user can select the amount of disk space they want to partition and encrypt for
Rudolf? If so, can this value be changed later?", then "Write them in with your recommendations from above", and "be sure
to take account of Rudolf's existing disk encryption tools and if it simplifies things to just integrate them as one function
without creating any potential security concerns, do so." The size is chosen when Rudolf OS is installed beside another system
(1.6.3 Part 12, item 3). This part changes it later and adds the encryption. **Rudolf OS changes only its own partition:**
never another system's, never Windows' recovery partition, and it never moves a partition's start.
- **1. Grow, from Settings, while Rudolf OS runs.** Settings › Storage shows Rudolf OS's partition and any free space
  **directly after it**. *Make Rudolf OS larger…* (an administrator) grows it into some or all of that space:
  - the GPT entry's end in both copies, as `rudolf-gptadd` writes (the table checked against what was read, the backup
    first);
  - with encryption, the volume (`cryptsetup resize`);
  - then the file system, online (`resize2fs`);
  - each step checked.

  An interruption leaves a partition larger than its file system, which the next start finishes. Free space anywhere else
  on the drive (space freed later in Windows lands before Rudolf OS's partition) is shown with why it cannot be used:
  moving a partition's start is not done.

  **Done, step 2 (2026-12-01), its requests:**
  - **The table:** `rudolf-gptadd --grow N:LAST --guid GUID` moves only the end of the entry named RUDOLFDATA whose
    unique GUID is the one recorded at install. It grows only into free space right after the partition. It is used
    alone, and opens the drive without O_EXCL, because RUDOLFDATA is mounted.
  - **The record:** besideinst.sh writes RUDOLFDATA's GUID to `/persist/etc/rudolfdata.guid`. Install here uses MBR and
    already fills its drive, so it has nothing to grow and needs no record.
  - **The script:** `grow.sh plan | apply GB|max | finish`. It checks the file system's size after `resize2fs` and does not
    trust the exit status alone. `finish` runs at each start, from espcheck's boot step.
  - **The requests:** the drives helper's `grow-plan` and `grow-apply` (no drive is named: the one Rudolf OS runs from),
    and rudolfd's `install/grow-plan` (GET) and `install/grow?size=GB|max` (POST, an administrator always).
  - **The base layer:** `resize2fs` is added.
  - **An encrypted RUDOLFDATA** is refused, unchanged, until Part 8 brings `crypt-resize`.
  - **Tests:** `grow164_t.sh`. Its online cases need a kernel that grows a mounted ext4: GitHub's runner does, and CI
    requires it. Also `admincheck163_t.sh` 20–23, and besideinst's 10b on CI.
  - **Done, the page (2026-12-02), Freebuff's:** Settings › Storage and backup shows "Rudolf OS's partition: X GB"
    with *Make Rudolf OS larger…*, allowed only where the plan can be done (where it cannot be done, the reason and a button
    that is not allowed; where there is no partition to grow, the reason and no button at all). The window shows grow.sh's
    words without its lines for the page, a whole number of GB from 1 to all the free space right after it (all of it by
    default, sent as `size=max`), the note about space freed in Windows later, and then the job's messages: the new size at
    its end, and for exit 8 or 9 that the next start finishes it, never "failed". Native's page has the same row and opens
    the page's own window (`storgo grow`); that window's job is followed too, so the row behind it shows the partition's new
    size when the grow ends, and Native's own prompt in front of the buttons is gone, so the administrator is asked once, at
    the window's own question, as in Chromium — the same removal for Install beside… and Remove Rudolf OS from this drive…,
    which #862's review left (#861, #863). Tests: `iso/qt/shell2/grow64_t.js` (12/12, the row read again after a grow being
    case 11), `beside63_t.js` 10/10 and `storgo163_t.js` 11/11 on the same tree.
  - **Next:** the encryption's `crypt-resize`, with Part 8: 1.6.3 Part 12's install-beside PRs are merged (2026-12-02), so
    nothing waits on it now. Item 2, shrinking (Recovery's), follows once growing and encryption have had a release, as its
    own item says.
- **2. Shrink, later, from Recovery or the USB stick only.** ext4 cannot shrink while it is in use, so *Make Rudolf OS
  smaller* is offered in Recovery's tools, never in the running system. A backup warning comes first. Then:
  1. the file system is checked (`e2fsck -f`) and shrunk to the size asked: at least 16 GB, and at least what the files
     need plus 2 GB, refused otherwise;
  2. with encryption, the volume after it;
  3. then the GPT entry's end.

  The space freed lands after Rudolf OS's partition. As in 1.6.3 Part 12, Windows' Extend Volume reaches it only when
  nothing lies between, which is rarely so. **Not this part's first step:** growing and encryption come first, and shrinking
  follows once they have had a release.
- **3. Encryption when installed beside another system** (Part 8's choice, extended). Part 8 is written for a whole-disk
  install. Beside another system, *Encrypt Rudolf OS's partition* encrypts RUDOLFDATA only, with LUKS2 and the same
  passphrase prompt and recovery key as Part 8. RUDOLFBOOT (the 256 MiB start-up partition) stays unencrypted, as it must:
  the firmware reads it before anything is unlocked. It holds only signed files and the public certificate, never a key.
  Each account's fscrypt folder stays inside, two layers. The other system's partitions are never read to do it.
- **4. Rudolf OS's existing encryption tools, made one where it is safe** (the owner's 16:20 message). What exists:
  - **fscrypt v2**, for each account's folder, Oracle's websites and 1.5.0's encrypted folder (`rudolfd-home.inc`, run as
    root by `drives-home`), each key the account's own, from its password;
  - **cryptsetup with dm-crypt**, today only for opening an old disk's BitLocker partition **read-only** (Bring your files,
    `bringfiles.sh unlock`): the key on standard input, checked by cryptsetup before any mapping is made, the udev wait
    avoided, a wrong password and a wrong recovery key told apart.

  **Made one (it simplifies, and it is safer):** every operation on a volume goes through **one** root helper, a new mode
  set of `drives-home` (`crypt-open`, `crypt-make`, `crypt-resize`, `crypt-passphrase`, `crypt-test-recovery`), built from
  Bring your files' unlock code rather than a second copy. Its own rules, enforced in the helper and not in the page:
  - a key only on standard input: never in arguments, the environment, a file or a log;
  - **only RUDOLFDATA may be made, resized or have its passphrase changed**, matched by the GPT partition GUID recorded at
    install, never by a name or a number;
  - **any other volume (BitLocker, another LUKS, another system's) opens read-only and nothing else**, as Bring your files
    does today, and its mapping and mount are removed when it is done;
  - one audited code path, one host test suite, one entry in rudolfd's confinement lists.

  Bring your files moves onto it with no change to what it does.
  **Done, step 1 (2026-12-01):** `drives-home crypt-open PART` and `crypt-close PART` (`iso/sys/rudolfd-crypt.inc`, included
  by drives-home only). Bring your files' unlock and close go through them: `bringfiles.sh unlock` checks the partition as
  before, then `exec`s the helper, so the script never reads the key. The helper refuses, before cryptsetup starts: a name
  that is not a partition's, a partition named RUDOLFBOOT, RUDOLFMEDIA or RUDOLFDATA, one that is mounted, and one something
  else holds. LUKS volumes open read-only like BitLocker, and their passphrases are never rewritten as recovery keys.
  cryptsetup gets the key through a pipe, with PATH, DM_DISABLE_UDEV and LC_ALL as its only environment. Tests:
  `iso/qt/host/crypthelper164_t.sh` (strace: the key in no execve), and `bringfiles62_t.sh` unchanged on the new helper.
  **Next:** the writing modes, each for RUDOLFDATA alone by the GPT partition GUID recorded at install. `crypt-resize` comes
  with growing (item 1) and is unblocked now: 1.6.3 Part 12's install-beside PRs are merged (2026-12-02). That step also adds
  the GUID's record to both installs (beside, and Install here). `crypt-make`, `crypt-passphrase` and `crypt-test-recovery` come with Part 8. The page gets one place, **Settings › Security ›
  Encryption**, saying what is encrypted and with what: each account's folder (always, its own key); Rudolf OS's partition
  (on or off, *Change the passphrase*, *Check the recovery key*); 1.5.0's encrypted folder. The passphrase prompt at start
  and Bring your files' BitLocker dialog share one way of asking (a password or a recovery key, the same wording for
  wrong ones).

  **Kept apart, because joining them would weaken something:**
  - **The partition's key and the accounts' keys stay separate.** Deriving the accounts' fscrypt keys from the partition's
    passphrase, or opening the partition with an account's password, would let one secret open every account. It would also
    lose "a locked account cannot be read, root included", the thing fscrypt gives that LUKS does not. The partition opens
    before anyone signs in, for every account at once. Each account's folder opens only with its own password.
  - **fscrypt does not replace LUKS2.** It cannot cover swap, the logs and caches before sign-in, or the names, sizes and
    times of files (metadata): the reason Part 8 exists.
  - **The boot-time unlock is its own small static program in the initramfs** (it runs before rudolfd and the base layer
    exist). It shares the helper's rules and the prompt's wording, not its code.
  - **The recovery key is never kept on the computer:** not in the security-key list (which is on the encrypted disk), not
    in an account's folder.
- **5. The tests:**
  - **the table:** a host test of the entry's end moved in both copies and nothing else changed (every other byte,
    checksummed);
  - **grow:** online on a loop device, plain and LUKS2, with an interruption between the steps;
  - **shrink:** offline, with files that fit and files that do not (refused, nothing changed);
  - **the dry run:** its size choice and its refusals;
  - **the helper's rules:** RUDOLFDATA by GUID only; read-only for every other volume; a key never in arguments or logs
    (strace); Bring your files' suite unchanged on the new helper;
  - **QEMU:** 1.6.3 Part 12's check repeated with a chosen size, a grow, and an encrypted install beside a stand-in Windows
    layout.
- **6. Who builds it:** Claude (disks, start-up and encryption are security-critical: AGENTS.md). Settings' pages, once
  the requests exist, can be Freebuff's.
- **For the owner (hardware), on the Asus desktop or the Dell with Windows:**
  1. install beside at a chosen size, leaving some free space after it;
  2. grow into it from Settings;
  3. with encryption: the passphrase at start, and the recovery key checked once;
  4. Bring your files still opening a BitLocker disk;
  5. Windows still starting throughout.

### Part 10. Oracle for web developers: View source, Inspect, and each tab's memory (the owner, 2026-12-03 04:37 CST; both editions)
The owner: "Does Oracle have the ability to 'inspect' or 'view source' on pages like Chrome does?" It does not: on the Chromium
desktop, Settings › Developer › "Show developer tools in the Start menu" lets F12 and Ctrl+Shift+I through to Chromium's own developer
tools, but those inspect Rudolf OS's desktop page (Oracle's tabs are frames inside it, Controlled Frames); Lite's WebKit has its
inspector off (rudolf-webkit.c: enable-developer-extras FALSE); nothing shows a page's source. Then: "Add it to the 1.6.4 plan, along
with the ability to see memory use by individual pages in the tooltip by mousing over their browser tab at the top." Oracle runs in
Chromium on the Chromium desktop and on Native (its own Chromium, 1.6.3 Part 4), and in WebKit on Lite.
1. **View page source** (Freebuff: a page and its tests, with a model to follow). Ctrl+U, the page's right-click menu ("View page
   source") and Oracle's menu open a new tab beside it, "view-source: ADDRESS", read only: the page's HTML as the server sent it,
   with line numbers, colours for tags, attributes and comments, long lines wrapped (a switch), Find (Ctrl+F), and links in it
   that open in a new tab (only http, https and relative addresses; never javascript:). The text is fetched again through the
   tab's own session (its cookies, its proxy: Tor's in a Tor window, so nothing leaves outside Tor), from the cache when it is
   there, as Chrome does; a page reached by a form's POST says it cannot be fetched again rather than sending the form a second
   time. Shown only as text (textContent, never as HTML: Part 0's Trusted Types and htmlsinks.py stay clean); more than 10 MB is
   cut, and says so. The same on the three engines (Chromium's baseline): the tab is Oracle's own page, not the engine's
   view-source: (which a Controlled Frame may not navigate to, and which Lite's WebKit draws its own way). Tests: a stand-in site
   (a page with a script, a comment, a link, a 12 MB page, a POST result), each case on Chromium and on Lite's WebKit.
2. **Inspect** (Claude: it turns on each engine's inspector, a security setting). Off unless Settings › Developer › "Developer
   tools for websites" is on (a new switch, off by default, beside the Developer Console's); never for Guest; never in a Tor
   window or the encrypted setting's windows (an inspector fetches source maps and the like outside the page's own rules).
   With it on: F12, Ctrl+Shift+I and the right-click menu's "Inspect" open the engine's own tools **for that tab only**:
   - **Chromium (the Chromium desktop and Native):** DevTools for the tab's own target (its Controlled Frame, found as 1.6.3 Part 4's
     tooltip finds it), opened by rudolf-launch over Chromium's private pipe in a window of its own, never by a debugging port on
     the network, and never for the desktop's own page (that stays with the Developer Console and the existing setting).
     First step: confirm how DevTools' front end can be opened for a guest's target over the pipe (Target.attachToTarget and
     DevTools' bundled front end in a window rudolf-launch makes), on GitHub's runner before anything is built.
   - **Lite (WebKit):** enable-developer-extras only on Oracle's site views (rudolf-webkit.c keeps it off for the desktop's page and
     every other view), and webkit_web_inspector_show for the tab, in its own window.
   - Tests: with the switch off, F12 and Ctrl+Shift+I do nothing on a website and the menu has no Inspect; on, the tools open for
     that tab and show its page, not the desktop's; never in Tor, Guest or the encrypted setting; Lite's desktop page never gets
     developer extras.
3. **Each tab's memory in its tooltip: built in 1.6.3** (Part 4, "Each tab's memory in its tooltip"; desktop/oratip63.js, rudolf-launch's
   trace of each window's frames): resting the mouse on a tab for 0.6 s shows its title, address and memory ("Memory: 180 MB", the
   frames of other sites said apart, a tab sharing its process with others said so, a freed tab "none until you choose it"; Lite:
   WebKit does not say which process shows which tab, so the page processes together). **The owner, 2026-12-03 05:32 CST: "It
   shows the memory correctly on Chromium. I am not sure if it does on Native yet."** So it works where it was checked; this item is
   to confirm it on Native (Oracle's own Chromium: rudolf-launch --oracle writes rudolf-tabmem-o*.json, rudolfd's processes reply
   passes it on as "oframes") and on Lite (the page processes together), and to fix whatever differs there. Its tests
   (oratip63_t.js 24/24) use a stand-in rudolfd; this item adds one with Oracle's own Chromium, real tabs and rudolfd's real
   reply, end to end, so a break between them on Native is caught. (Small; Freebuff may take the test, Claude any fix in
   rudolf-launch or rudolfd.)
- **Weight:** 0 MB (Chromium's DevTools front end and WebKit's inspector are in the engines already; View source is a page);
  nothing at idle, nothing until it is used.
- **The owner's checklist:** Ctrl+U on a page (and a Tor window's page, which still loads through Tor); with "Developer tools for
  websites" on, F12 on a website (its tools, not the desktop's) and nothing in a Tor window; off, nothing; the mouse on a tab: its
  memory on the Dell (Native) and on Lite (Chromium: confirmed by the owner, 2026-12-03).

### Part 11. Debian's setup: starting tools chosen on its page (the owner, 2026-12-03 05:37 CST; both editions)
The owner, after 1.6.3 Part 21 (the Linux terminal's sudo stand-in, and "command not found" saying what to install): "Is there a way to
make it and other choices as selectable options during the first-time setup wizard?" Then: "1.6.4 is fine." Debian's minimal image
has no sudo of its own (Rudolf OS's stand-in asks for the password every time; Debian's remembers it 15 minutes), no curl, no
ca-certificates, no editor, no less; the setup page (term26.js debSetupPage) asks only for the Linux password.
1. **The page** (Freebuff: a page and its tests): under the password, "Starting tools", each a checkbox with one line of what it is
   and about what it adds (download, space), the total updated as they are ticked:
   - ticked: **Debian's own sudo** (remembers your password for 15 minutes), **curl and ca-certificates** (downloads, HTTPS), **nano**
     (a simple text editor), **less** (long output a page at a time; man and git use it);
   - not ticked: git, wget, openssh-client (ssh), python3 and python3-pip, build-essential (gcc, make), htop, man-db (manual pages).
   Shown only where Debian is being set up (an administrator, the installed system), as the password is.
2. **Setup installs them** (Claude: the setup request and rudolf-debian, which run apt as root inside Debian). debian/setup takes the
   choices beside the password, as names from **one fixed list in Rudolf OS** (rudolf-debian.c, the page's list made from the same
   one): anything not on it refused, never passed to apt, so a page cannot have setup install something else as root. After "Setting
   up your account", a step "Installing your starting tools" (apt-get update, then apt-get install -y of the chosen ones, its
   progress in the page's bar as apt's own lines), inside Debian as root (run_in), with the network Debian already has.
   **Never a half-set-up Debian:** if there is no network, or a package fails, Debian is still set up and ready; the last step says
   what was not installed and the one line that adds it later (`sudo apt install ...`; 1.6.3's command-not-found says so too), and
   the page shows it. Debian's sudo installed this way replaces the stand-in in use at once (it runs /usr/bin/sudo first).
3. **A Debian already set up** is not changed: it was set up without these; the terminal's command-not-found already says what to
   install. (Settings › Apps › Linux may offer the same list later, for an installed Debian: not in this part.)
4. **Tests:** the page (each box, the total, the list as sent, an administrator only); rudolf-debian with real Debian 13 as 1.6.3's
   debterm163_t.sh makes it (a name not on the list refused before apt; the chosen ones installed from a stand-in APT repository on
   the runner, so the test does not need Debian's mirrors; no network: Debian ready, the message and the line; Debian's sudo then
   remembering the password: a second sudo within the minute asks nothing).
- **Weight:** 0 in the images; the chosen tools are downloaded at setup (the defaults about 6 MB, about 20 MB on disk).
- **The owner's checklist:** set Debian up on the Dell with the defaults: `sudo` twice in a row asks once; `curl https://example.com`
  works; `nano` opens. And once with the network off: Debian is ready and says what to install later.
- **The same idea in Rudolf OS's own first-start wizard** (its own choices, such as the desktop engine) is a separate piece of work,
  not in this part.

### Part 12. File Explorer reaches everything the computer can, with each account's permissions (the owner, 2026-12-03; both editions)
The owner: "The file explorer is intended to be the default method that Rudolf's desktop environment uses to see whatever is stored on
the computer that it can reach - disk, USB, cloud, bluetooth devices, everything. It should work the same way that a file manager on any
other desktop works and the view permissions for user/admin should be appropriately set as well." Split by the owner: File Explorer as
the one chooser is 1.6.3's Part 22; the reach is this part. **Today** File Explorer shows the account's folders and C:\ (the desktop's own
storage, mirrored to disk), the drives under /media (USB sticks, cards, other partitions, Emu's library) and network shares (1.6.2 Part
35); rudolfd's fs requests refuse everything else (rudolfd.c safe_media_path). Claude's (rudolfd's reach, the accounts' Linux users and
encrypted homes, administrator prompts), with File Explorer's pages to Freebuff once each request is there.
1. **The computer's own files, as the account may see them.** A "This computer" view of the real file system: the account's home (its
   own files, read and write), the system's folders read only (/usr, /etc and the like: what a file manager on another desktop shows),
   Debian's files (read only, and its home), the apps' folders; **another account's folders never** for a standard account, and for
   an administrator only after an administrator prompt, read only, and never an account's encrypted folder (fscrypt, Oracle's) while it
   is locked; the places that hold secrets never (rudolfd's token, the keyring, the keys, /persist/etc's records), whoever asks. The
   permissions are the files' own (each account is a Linux user since 1.5.9): rudolfd reads as the signed-in account's user, never as
   root, so what is shown is what that user may read, and a change needs that user's right or an administrator prompt (as a file
   manager's "Open as administrator"). What C:\ is then (the desktop's storage as one place among the others, or folded into the
   account's home) is the first decision of this part, the owner's.
2. **Phones and cameras by USB** (MTP and PTP: libmtp, gphoto2's library, or gvfs's backends): a drive in the sidebar while plugged in,
   its photos and files copied in and out; the phone's "allow access" asked on the phone, as on any desktop.
3. **Bluetooth file transfer** (OBEX: bluez's obexd): "Send to › Bluetooth device…" from File Explorer, and a file sent to the computer
   asked first ("Accept a file from Phone?"), then in Downloads.
4. **Cloud storage**: WebDAV and Nextcloud first (open standards), then Google Drive, OneDrive and Dropbox where they can be reached
   without a client of their own (rclone's backends, mounted as the account's user, signed in through Oracle); in the sidebar as drives,
   their sign-ins in the account's keyring, never in a file.
5. **One way to see it all:** the sidebar as other file managers have it (Home, Favourites, This computer, Drives, Phones, Network, Cloud,
   Trash), search across what is reachable, and every chooser (1.6.3 Part 22) offering the same places.
- **Tests:** each account's view (standard, administrator, Guest) of the real file system with rudolfd reading as that user: what is
  shown, refused and prompted; secrets never listed; a phone (a stand-in MTP device), Bluetooth's transfer (obexd with a stand-in peer),
  a WebDAV server on the runner.
- **Weight:** to be measured per item (libmtp and obexd are small; rclone about 60 MB, if chosen).

### Part 13. Security keys, checked with a real key (the owner, 2026-12-04; all three engines)
The owner plugged a YubiKey into the ThinkPad and chose this check for 1.6.4. Security keys were built in 1.6.1, in
plan-1.6.1 Part 18 (#519): `iso/sys/rudolfd-fido.inc`, `desktop/fido61.js` and `iso/sys/rudolf-native.c`. They are
described in `docs/security-keys.md`. Only simulated keys have ever tested them: `iso/qt/host/vfido.py`, on the host
and in QEMU as uhid devices (`fido-check.yml`). #519's checklist for the owner, with a real key, was never run.

**The key:** a YubiKey 5 series, read on the ThinkPad (20UD) on 2026-12-04:
- USB ID 1050:0407 ("YubiKey OTP+FIDO+CCID"), firmware 5.4.3;
- FIDO2 with hmac-secret, which is what Rudolf OS's keys need.

Firmware before 5.7 has Yubico's published ECDSA side channel (YSA-2024-03). Using it needs the key in an attacker's
hands and laboratory equipment. It doesn't change this check, and the firmware can't be updated.

**What the simulation can't prove:**
- that a real key's hmac-secret gives the same value when the key is added and at every sign-in afterwards, so the
  file key opens;
- that a PIN set on the key changes nothing at sign-in: the PIN is used only to make the credential, and every
  assertion is made without it, so the key's "without UV" secret is the one used each time;
- the real touch timings: two touches to add, and a timeout while the key blinks;
- the key being unplugged and plugged in again in the middle;
- that libfido2 finds the key through `/dev/hidraw*` on the release's own kernel.

1. **The owner's checklist, on the ThinkPad, on a test account made for it, never the owner's own.** Keep
   "Administrators can open my files" on: a mistake can then be undone by an administrator's password reset
   (`docs/security-keys.md`, "When keys are lost").
   - a. Settings › User Settings › Sign-in options › Security keys › Add a security key…: type the password, then touch
     the key twice. If the key has a FIDO2 PIN, it is asked for once.
   - b. Sign out, then sign in on Chromium: after the password, "Touch your security key". The desktop opens and the
     account's files are there.
   - c. On Native, then on Lite: sign in with the key, lock (Meta+L), and unlock with the key.
   - d. With the key unplugged, sign in: refused, with the reason shown. Plug it in again and sign in.
   - e. **Only with a second key:** turn on "Require a security key", sign out, then sign in with the other key. Without
     a second key, e waits for one: requiring needs two, one of them the spare.
   - f. Remove the key in Settings, then sign in with the password alone.
2. **What Claude reads, in a conversation with the owner, read only.** Claude reads it through the development link
   (`docs/DEVLINK.md`) after each step:
   - `GET desktop/keys?acct=ID`'s `lib`, `devs` and `bad`;
   - System health's lines for the key;
   - the account's record in `/persist/etc/fido/` (its fields only: it holds no secret in the clear).
   Claude never asks for the PIN, never reads the key's secrets, and runs no command that changes the account.
3. **If the check finds anything,** it is fixed here, as Part 7 does for the fingerprint readers. Any fault the
   simulation missed is then added to `vfido.py`, so `fido-check.yml` catches it from then on. rudolfd's side is Claude's,
   because it holds the account's file key; the page's side may go to Freebuff.
- **Not here:** #519's "Not covered" stays as it was:
  - a recovery code;
  - the administrator prompts with a key;
  - "Encrypt my data"'s copy of its key opened by a key;
  - Native showing the message under the password field instead of the page's dialog.

  Also not here:
  - the publisher key on a hardware key (plan-1.5.9);
  - release signing with a hardware key (1.6.3 Part 0, "Later");
  - two-step sign-in on GitHub with the key (1.6.3 Part 0, item 4), which the owner sets up on github.com with no code.

### Part 14. Windows coloured by the theme (the owner, 2026-12-03 21:51 CST; both editions)
The owner: "color theme selection in display properties should be able to change the color of the window's base-layer as
well ... a checkbox should be enabled for that part of the desktop's windows to have theme-based colors instead of the
defaults. Light-mode colors would be more pastel versions of the selected colors, where dark-mode colors would be fittingly
dark similar to how the blue default window background currently is."

Today a window's base layer is fixed: white in light mode (`--wbg:#fff`), dark navy in dark mode (`--wbg:#0f172a`, with
`#111827` under the window's body and `#1e293b`/`#334155` for its panels and borders: desktop/styles25.css). Display
Properties' Accent colour (`S.accent`: the picker and its swatches) colours buttons, selections and title bars, never the
base layer.

1. **The setting.** Under Accent colour, a checkbox: **"Colour the windows with the accent colour"** (`S.wtint`, off by
   default, so nothing changes for anyone who does not choose it). Previewed at once like the other Display settings;
   Apply and Revert as they are. Settings' search finds it ("window colour", "tint", "theme").
2. **The colours, worked out from the accent, one function used everywhere** (`themeTint(accent, dark)`, in the page and
   the same numbers in C for Native's shell and apps):
   - **Light mode: a pastel of the accent.** The base layer the accent mixed far towards white (in OKLCH: lightness about
     0.97, the accent's hue, chroma kept low, about 0.02-0.03); the body and panels a step deeper; borders a step deeper
     again. Text stays the light theme's.
   - **Dark mode: dark, like today's navy.** Lightness about 0.20 (today's `#0f172a` is about 0.21), the accent's hue,
     chroma kept low (about 0.03-0.05, as the navy's), with the body, panels and borders in the same steps as today's
     `#111827`/`#1e293b`/`#334155`.
   - **Readable always:** each colour is checked against the text drawn on it (at least 4.5:1, 7:1 for body text in dark
     mode), and moved in lightness until it passes. A grey or near-black accent gives a neutral tint; a very light or very
     dark one is handled the same way.
   - The default accent (`#2563eb`) in dark mode gives about today's navy, so switching it on with the default looks
     almost the same.
3. **What is tinted:** every window's frame and body, the dialogs (`.rmbox`), and the inactive title bar. What is **not**:
   what a person writes or looks at (a document's page in WordPro, a spreadsheet's cells, Notepad's text area, a picture,
   a website in Oracle), the Start menu, the taskbar and the flyouts (they keep theirs; if the owner wants them too, a
   step of its own). High contrast always wins: with it on, the tint is off.
4. **The three engines alike** (Chromium is the baseline): the page's CSS variables on Chromium and Lite; on Native,
   rudolf-native's windows and the native apps through librudolf-ui (its colours from the same settings), drawn the same.
5. **Tests:**
   - the function: the five swatches and a set of hard accents (pure yellow, white, black, grey, a dark red), in light and
     dark: the hue kept, the lightness in range, every contrast passing;
   - Playwright pictures of Display Properties, File Explorer and a dialog with it off (unchanged from today's references)
     and on, light and dark, two accents, on Chromium; Lite's and Native's against Chromium's;
   - off by default: a fresh account's windows are exactly today's.
6. **Who:** Freebuff (page and native drawing, with the page's own as the model); Claude reviews the colour function's
   contrast checks.

### Part 15. A new file key, and the development link never sends a session's keys (the owner, 2026-12-04; all three engines)
**Why.** On 2026-12-03, a read-only development-link command (`res/000700.json` in the owner's private devlink repository) printed
`/run/rudolf/native-session`. That file holds the signed-in account's **password key** and **file key**, one per line. The
command's redaction matched lines by a word they don't contain, so both values for the owner's account were committed to the
repository. The branch's history was rewritten on 2026-12-04.

A new password replaces the password key, because the file key is sealed again under a new salt. It does **not** replace the
file key: `acRekey` (acct50.js) and rudolfd only seal the same file key again. The account's home folder key is made from the
file key (HKDF-SHA-512, rudolfd-home.inc, fscrypt v2), so a copy of the disk still opens with the leaked value. Rudolf OS has
no way to make a new file key. This part adds one, and closes the hole the value left through.

Claude's: rudolfd, the keys and the account's files. Settings' page and rows may go to Freebuff once the request is there.

1. **What the file key seals, listed from the code first.** Before any code changes, list every place the file key is used or
   made into another key. Known today:
   - the home folder's fscrypt key (rudolfd-home.inc);
   - the page's records sealed with it (core25.js, home56.js; C:\'s files and each account's Downloads since 1.5.5);
   - Oracle's and Tor's stored data (oraenc60.js, tor59.js);
   - the one-app records (oneapp59.js);
   - the fingerprints (PERSIST/fprint/ACCOUNT, Part 7);
   - the security keys' copies (fido61.js, rudolfd-fido.inc);
   - the administrators' copies (acct50.js).

   The list goes into this part before item 2 starts. Anything left off the list would stay sealed under the old key and be
   lost.
2. **Make a new file key: User Settings › Sign-in options › "Make a new file key…"**, for the signed-in account only.
   - **Asked for:** the password, and one of the account's security keys when keys are required.
   - **Said first:**
     - what it does: copies of the disk made from now on need the new key;
     - what it can't do: copies already made still open with the old key, and on an SSD the old encrypted blocks can stay
       until they are overwritten;
     - how much free space it needs: as much as the home folder holds, because fscrypt can't change a folder's key in
       place.
   - **What rudolfd then does, as root:**
     - a. makes a new random file key;
     - b. makes a new home folder beside the old one with the new key's policy, and copies the files in as the account's
       user, keeping owners, modes, times and links;
     - c. seals again everything item 1 lists, under the new key;
     - d. makes new copies for the password, each security key, and the administrators;
     - e. swaps the folders, then removes the old key from the kernel and deletes the old folder.
   - **A journal (`/persist/etc/rekey/ID`) makes it safe against power loss:**
     - until step e, the old key and folder are untouched and the account opens as before;
     - after a stop, the next sign-in finishes the change or rolls it back, and never mixes the two;
     - System health records it, with no value in it.
   - **Never offered:** on Guest; to an administrator for another account (that needs the account's own files open); while
     a Linux, Windows or Debian program of the account is running (it is asked to close them first).
3. **The development link never sends a session's keys.** A devlink `sh` command runs as root and its output becomes a git
   commit. Redacting by words in the script is not enough, as `res/000700.json` showed. rudolf-devlink therefore does three
   things itself:
   - it refuses `get` of the files that hold secrets: `/run/rudolf/native-session`, `native-locked`, rudolfd's token, the
     keyring, `/persist/etc/fido/` and `/persist/etc/rekey/`, the devlink's own token, and the release keys' files;
   - before writing a result, it replaces any exact copy of the values those files hold (the session's password key and
     file key, in hex and base64, and rudolfd's token) in `stdout`, `stderr` and sent files with "(a secret, removed)";
   - it notes in the result that it did, without saying where.

   This is a last check, not permission to read those files: `docs/DEVLINK.md` says not to, for people and agents alike.
- **Tests:**
  - a host test of item 2's request on a loop-mounted ext4 with fscrypt: files, modes, links and a 1 GB file kept; the old
    key and its folder gone; the old value opening nothing in the new folder;
  - power cut at each step, with the next sign-in finishing or rolling back;
  - too little free space refused before anything changes;
  - the page's records and the copies (password, two simulated keys via `vfido.py`, an administrator) all opening with the
    new key;
  - for item 3: `cat /run/rudolf/native-session` and `get` of it, run through the link against a stand-in, give no value in
    the result.
- **Not here:**
  - "Encrypt my data"'s own key (each account's copy opens with its password, docs/security-keys.md);
  - the release and Secure Boot keys (1.6.3 Part 0);
  - making a disk copy taken before the change unreadable, which no software can do.

### Part 16. The taskbar's workspace buttons: a menu, more workspaces, priority, suspending, previews (the owner, 2026-12-05; all three engines)
The owner: "Right-click menu for the three workspace buttons on the taskbar, showing "set workspace priority...", "set
workspace to... (Monitor 1/2/3/etc, Phone 1/2/3/etc, TV 1/2/3/etc)", "suspend/restore workspace (halts all memory-intensive
processes and soft-closes the workspace, keeping a memory of the workspace's status at time of suspension)", and "open/close
workspace". Suspending or closing a workspace changes the user's desktop for the assigned monitor to whatever workspace that
monitor was previously displaying that is still open. Restoring or opening a workspace changes the user's desktop/monitor view
to that workspace instead. Setting a workspace to an available monitor/phone/tv automatically opens it there or moves it from
where it previously was. A small workspace button with a "+" instead of a number shows next to the third button, which opens a
fourth/fifth/sixth workspace in succession. Each workspace opened creates its button rightmost on the workspace list, with the
others being moved to the left. A workspace button with a "-" appears leftmost on the workspace button list when four or more
workspaces are created/opened, which removes the highest numbered workspace when left-clicked and when right-clicked lets the
user select which workspace to close. Three workspace windows is the minimum for the workspace list on the taskbar, with one
workspace being open the bare minimum. Workspaces with priority (up to 3 workspaces) will show in the workspace list as colored
bright red by default (different colors can be set for priority workspace buttons in the display properties), with suspended
workspace buttons showing as faded. Setting a workspace as a priority workspace restores it automatically if it's suspended, and
suspending a workspace removes priority status. Instead of a tooltip, hovering the mouse over a workspace button shows a small
preview window above/below/next to the taskbar and centered above/below/next to the workspace button (above/below/next being
dependent on which taskbar orientation the user has selected for the desktop). Moving the mouse inside of the workspace preview
shows the tooltip with the calculated memory being used within that workspace, and clicking it selects and changes the monitor's
view to the workspace. Right-clicking the preview gives the same right-click menu as right-clicking the workspace's button
directly."

Today: three workspaces, fixed (`NWS=3`, desktop/shell25.js); the taskbar's buttons are drawn by `wswDraw` with a plain
`title` tooltip ("Workspace N", "(empty)"); `wsGo(n)` shows a workspace; each monitor shows one workspace (desktop/mon61.js:
`MONS[k].ws`, `monShow`, Display Properties › Displays); Ctrl+Alt+←/→ and the touch swipe step between them. The native
shell keeps its own workspaces (iso/sys/rudolf-native.c). Chromium is the baseline: each item is built in the page first,
then the same in Native's shell and checked against Chromium's pictures (Lite runs the page).

1. **The menu** (right-click on a workspace button, and on its preview, item 6): **Set workspace priority…**, **Set workspace
   to…** (a submenu: Monitor 1, 2, 3…; Phone 1, 2, 3…; TV 1, 2, 3…, each only when it is there; the one it is on ticked),
   **Suspend workspace** / **Restore workspace** (one or the other, as it is), **Open workspace** / **Close workspace**. Keyboard
   reachable (the menu key, Shift+F10), as the taskbar's other menus are.
2. **Where a monitor's view goes.**
   - Suspending or closing a workspace: each monitor that showed it goes back to the workspace it showed before that is still
     open (a per-monitor history of workspaces shown; when none is left, the lowest-numbered open one).
   - Restoring or opening a workspace: the monitor it is assigned to (or the one the menu was opened on) shows it.
   - Set workspace to…: opens it on that monitor, phone or TV if it is closed, or moves it there from where it was (the
     monitor it left goes back as above). **Phones and TVs (the owner, 2026-12-05): "Any connected device via Bluetooth or USB
     that Rudolf recognizes is compatible for desktop viewing."** The submenu lists the monitors, and each phone or TV Rudolf OS
     recognises over Bluetooth or USB (rudolfd's bt and devices lists), by its kind and number. Showing a workspace on a phone or
     TV is new: how its picture gets there (a display it offers over USB, a Bluetooth link's own) is this item's first step,
     measured on the owner's devices, and a device that offers no way to show a picture is listed but greyed, saying why.
3. **More workspaces: + and -.**
   - A small **+** button after the last numbered one opens the next workspace (4, then 5, then 6). **Six at most** (the owner,
     2026-12-05: "until decided otherwise in future updates with user feedback"); at six the + is greyed. Its button appears
     rightmost; the others move left.
   - With four or more open, a small **-** button appears leftmost: left-click closes the highest-numbered workspace; right-click
     lists the workspaces to choose which to close.
   - The list always shows at least three buttons; at least one workspace is always open (the last one cannot be closed or
     suspended). **Closing a workspace closes its windows and ends its processes** (the owner, 2026-12-05). Each window is closed
     as its own ✕ would close it, so a window with unsaved work asks as it does today; its Linux apps, games and Emu are ended
     (asked to end, then ended after a few seconds).
   - `NWS` becomes the number open; Ctrl+Alt+←/→, the swipe, panels61.js and mon61.js follow it; the choice is kept per
     account, as the monitors' workspaces are.
4. **Priority.**
   - Up to three workspaces may have priority (Set workspace priority… on a fourth says so and offers to take it from one).
   - A priority workspace's button is bright red by default; Display Properties gets the colour (one colour for the priority
     buttons, a swatch and a picker, previewed at once like the other Display settings).
   - Setting priority on a suspended workspace restores it first; suspending a workspace removes its priority.
5. **Suspend and restore.**
   - Suspending halts the workspace's memory-intensive processes and soft-closes the workspace, keeping what it was at that
     moment (its windows, their places and sizes, each app's state where the app can keep it), so Restore brings it back as it
     was. Its button is drawn faded while suspended.
   - Memory-intensive: to be measured, not guessed. The pages of the workspace's windows (Oracle's tabs given back as 1.6.3 does),
     Linux apps (SIGSTOP and their memory pushed to swap/zram where there is some, SIGCONT on Restore), games and Emu paused. A
     window that cannot be held (a call, a recording, a download) is named before suspending and the person chooses.
   - The memory freed is shown in the preview's tooltip (item 6) before and after.
6. **The preview instead of the tooltip.**
   - Hovering a workspace button shows a small live preview of that workspace (its windows as they are, scaled) above the
     taskbar, below it or beside it, by the taskbar's position, centred on the button; it goes when the pointer leaves both.
   - Inside the preview, the tooltip: the memory the workspace uses, worked out from its windows' processes (rudolfd's per-process
     figures, the tabs' memory from Part 10, item 3), e.g. "Workspace 2 · 1.4 GB".
   - Clicking the preview shows that workspace on the monitor; right-clicking it gives item 1's menu.
   - A suspended workspace's preview is its picture at suspension, faded.
7. **Dragging into another workspace (the owner, 2026-12-05).**
   - The previews still show while the mouse is dragging an icon or a window: dragging over a workspace button shows its preview.
   - Releasing the left button with the item inside a preview moves it to that workspace:
     - an icon lands in that workspace's icon map, in the next free grid space;
     - a window appears there centred on the desktop, normal size (not maximised).
   - A minimised window's taskbar button dragged onto a workspace button and released there moves it to that workspace. It stays
     minimised, and its button goes rightmost in the taskbar's window list.
   - The workspace the drag started in stays shown; Esc during the drag cancels it.
8. **Tests:** a page test (the menu, +/-, priority colours, suspend/restore and the monitor's view, the preview by taskbar
   position) and Native's against Chromium's pictures (same_t.sh); the memory figures against rudolfd's in a QEMU check; the
   owner's checklist with two monitors on the Dell and a phone or TV over USB or Bluetooth; the drags of item 7 (an icon, a
   window, a minimised window's button) in the page test and on Native.

The owner's answers (2026-12-05): any phone or TV Rudolf OS recognises over Bluetooth or USB (item 2); six workspaces at most
for now (item 3); a closed workspace's windows close and its processes end (item 3).

### Part 17. The transition suites held from 1.6.3 (1.6.3 Part 18; the owner, 2026-12-04 04:05 UTC: "wait for 1.6.4")
1.6.3's Part 18 (`docs/plan-1.6.3.md`) gave the transitions a choice of suites. Its first steps are in 1.6.3: the suite
chooser (#879), Fade (#948) and menus closing with a Fade (#949). The owner stopped the rest on 2026-12-04 and held four built
PRs for 1.6.4, each carrying a comment that says so:
1. **#955 Zoom**, the third suite (the page, its tests and Settings' rows).
2. **#956 Reveal**, the clip suite (the page, its tests and Settings' rows).
3. **#961 None**, the fourth choice: no animation at all.
4. **#964 The previews:** the panel's short preview of each suite.
- **What is left:** merge `main` into each (they have stood since 2026-12-04, so expect conflicts in CHANGELOG and the built
  page; CHANGELOG lines move under 1.6.4's heading), rerun their checks against Chromium's pictures, and the native side of each
  suite where its PR left it to a later step (`iso/sys/litepoint.h`'s tables, as Fade's was). Freebuff (page and native drawing);
  no security part.
- **The owner's checklist:** each suite on all three engines, opening, closing, minimizing and maximizing a window and a menu,
  with None leaving nothing animated.

### Part 18. Rudolf OS's own Wine, with game fixes, from the Library (the owner, 2026-12-05)
**The owner, 2026-12-05 (13:57 UTC):** "If possible, add the patched version of Wine to Rudolf's own library", after: "It might
be more worthwhile to run the proprietary fix only for Rudolf. Wine working properly with Rudolf where it fails on other
operating systems gives the OS an edge over its competitors."

**Why:** Starport GE's window titles ("Galaxy Map", "Player Rankings") were drawn mirror-image on the ThinkPad (devlink
000785-000791). The game draws them as text in its own font, Venacti Bold (hidden in `data\ship5.dat`), asking for a set
width (lfWidth 5). That font's OS/2 table stores its average character width as **-363** (0xfe95): Wine works out the
width's scale from it and the negative number flips the text; Windows does not. No mirror flags, transforms or right-to-left
layout were involved. Fixing one game's file fixes one game; fixing Wine fixes every program with such a font.

**What it is:** Debian's own Wine (the version Debian 13 ships), rebuilt with Rudolf OS's patches, offered in the Library as
`rudolf-wine` ("Wine with Rudolf OS's game fixes"). It is optional: Debian's Wine stays the default, and removing the package
puts Debian's back. Wine is LGPL-2.1-or-later, so the patches and the full source are published with it (the Library's
`source/`), and each patch is also sent upstream to WineHQ: Rudolf OS has the fixes first, but they cannot be kept secret.

1. **The patches** (`iso/wine/patches/`, one file per fix, each with its reason and the game that showed it):
   - **0001, the negative average width:** in win32u's font code, a font whose OS/2 `xAvgCharWidth` is zero or negative has
     its average width measured from its glyphs (as when the table has none), so a width asked for scales and never flips.
   - Each patch has a test: a font made for the test (generated with fontTools in the test itself, never a game's font) with
     a negative average width, drawn with a set width under Xvfb: Debian's Wine draws it mirrored (the test fails), Rudolf's
     draws it upright; and Wine's own font tests (`dlls/gdi32/tests/font.c`) still pass.
   - Later fixes join the same list when a game turns one up; the list is shown in the package's description.
2. **The build** (`.github/workflows/wine-build.yml`): Debian 13's Wine source package (`apt-get source wine`), the patches
   applied, built for amd64 and i386 (the 32-bit part old games need) on GitHub's runners, the version marked `+rudolf1`. A
   weekly check rebuilds it when Debian's Wine changes (security updates included), so Rudolf's never falls behind Debian's;
   a patch that no longer applies fails the build and says which, and nothing is published.
3. **The package** (rudolfos-library, `apps/rudolf-wine/`): the built .debs in a signed rpk like every Library package (the
   Library's key; its index holds the rpk's SHA-256, so where it is hosted does not matter). About 150-250 MB: if it would take
   the Library's GitHub Pages site past its limit, the rpk is a release asset of rudolfos-library instead, found through the
   same signed index. Its `source/` holds Debian's source package and the patches.
4. **Installing it** (rudolf-debian): installing `rudolf-wine` from the App Store hands its .debs, only once rpk has checked
   the package's signature, to Debian's apt as a local source pinned above Debian's Wine for the same version; Debian's newer
   Wine is not taken until the next `+rudolf` build follows it. Removing the package unpins and reinstalls Debian's. Nothing
   else in Debian changes; Wine's prefixes and the programs in them are kept. Install Wine offers both, Debian's by default.
5. **Settings > Apps > Linux** and Install Wine say which Wine is in use and list Rudolf's fixes.
- **Who:** Claude writes patch 0001 and its test and does item 4 (a signed package installing system software); Freebuff
  builds item 2's workflow (Claude reviews it); the Library package and its page, Freebuff with Claude's review.
- **The owner's checklist:** with `ship5.dat` restored from `ship5.dat.orig`, Starport GE's titles upright with Rudolf's Wine
  and mirrored again after removing it; another Windows program or two unchanged; `rudolf-wine` installed and removed on the
  Dell.

### Part 19. One title bar: the app's own bar and its ⋮ menu folded into Rudolf's (the owner, 2026-12-05)
**The owner, 2026-12-05 (16:45 UTC), with a photo of Oracle on the ThinkPad:** "In 1.6.4, This options button and menu needs
to be merged with the regular Oracle taskbar on all three engines by default. The same needs to be done for other
applications. Add a button with the same three-vertical-dot format on applications that need it which allow you to either
see the applications properties or toggle the application's own proprietary taskbar. Whenever this option is toggled on or
off its session state persists so that if the user closes the application's window and re-opens it later, it uses either the
Rudolf taskbar or the application's own. Rudolf's own taskbar still always appears, though."

**Words:** the owner's "taskbar" here is a window's **bar along its top**: Rudolf's own (the window's title, ─ □ ✕, which
every window keeps, always) and an app's own (the extra bar an app draws itself, as Chromium does for an installed web app:
its ⋮ with App info, Copy URL, Uninstall…, Zoom, Print, Find and edit). Rudolf OS's taskbar along the bottom of the screen
is not changed by this part.

**What the photo shows:** Oracle's window on Native carries **two bars**: Rudolf's, and under it Chromium's own bar for the
shell (an Isolated Web App), with Chromium's ⋮ menu. That menu repeats what Oracle's ≡ menu already has and adds
**"Uninstall Rudolf OS…"**, which removes the desktop's own shell from Chromium: it must not be one click away.

1. **Oracle, on all three engines, by default:** Chromium's own bar is gone (the shell's web app asks for no frame of its
   own: its manifest's display mode, where the shell's bundle is built, so Chromium draws only the page), and what its ⋮
   menu had moves into Oracle's ≡ menu: App info (as "About Oracle"), Copy address, Zoom (− 100 % + and full screen), Print…,
   Find and edit. **Uninstall… is not carried over** (the shell is part of the system and is updated with it). Lite and
   Chromium mode show the same single bar and the same menu (Chromium is the baseline: Native and Lite are compared with it).
2. **A ⋮ on Rudolf's bar, for apps that need it:** an app that draws a bar of its own (Chromium's and Electron's own frames,
   GTK's header bars, a Windows program's own title bar through Wine, Qt's) gets a ⋮ on Rudolf's bar, left of ─ □ ✕, in the
   same style as Oracle's, with:
   - **Properties…**: the app's properties, as the desktop already shows them (its name, kind, where it comes from, its
     version, its permissions where Rudolf OS keeps any);
   - **Use the app's own bar** (a switch): off, the app's own bar is hidden wherever the app allows it (Chromium and
     Electron: no frame of their own; GTK: its header bar kept from drawing as a title bar; Wine: Rudolf's frame only; Qt:
     no client-side frame), and the app's own menu, if it has one Rudolf OS can reach, is listed under ⋮; on, the app draws
     its own bar under Rudolf's as it does today. An app that cannot hide its own bar shows the switch greyed, saying why.
   - Apps that draw no bar of their own (Rudolf's own apps) get no ⋮.
3. **Remembered:** the switch is kept per app and per account, beside the account's other settings (not in the browser's
   storage), and used the next time the app's window opens, after a restart too. Default: **off** (one bar), as the owner
   asked for Oracle. Settings › Apps lists each app's choice and can change it.
4. **Rudolf's own bar always stays:** no choice hides it, on any engine, for any app (the window's title, ─ □ ✕ and the ⋮).
- **Tests:** per engine, Oracle's window has one bar and its ≡ menu has the moved items and no Uninstall (compared with
  Chromium's pictures under the usual limit); an app fixture of each kind (a Chromium app, a GTK app with a header bar, a Wine
  program) gets the ⋮, Properties opens, the switch hides and shows its own bar, and is remembered after the window is
  closed and opened again and after a restart; Rudolf's bar is there in every case.
- **Who:** Freebuff (the page, Native and Lite, with the page's own as the model); Claude reviews the shell's manifest change
  (the shell's web app is part of the system's trust: its permissions must not widen) and where the choice is stored.
- **The owner's checklist:** Oracle on all three engines with one bar and its menu; Claude, Freebuff and a Wine program with
  the ⋮, its switch both ways, and the choice kept after closing the window and after a restart.

## The order
**The owner, 2026-12-05 (05:37 UTC): "Set all of the agent-only work first in this planned list by priority, depending on what
needs to be done first and what can wait. Set all human-involved tasks of this plan at later stages if possible, graduated by
priority in the same fashion."** So the plan runs in two stages. **Stage A** is everything an agent can build and test alone, in
QEMU and on GitHub's runners: it starts at once and never waits on the owner. **Stage B** is everything that needs the owner (a
decision, a real device, a look at the screen), gathered after it. In each stage the order is by priority: security first, then
what other items build on, then what a person feels every day, then the rest. A Stage A item that ends in a hardware check is
built, tested and merged in Stage A; its check waits in Stage B, so it never holds up the next item. Who builds what follows
AGENTS.md: Claude for the security-critical parts (keys, start-up, disks and encryption, rudolfd's requests and confinement,
accounts and their files), Freebuff for the rest, and Claude reviews any Freebuff PR that touches the security-critical parts.
(Renumbered the same day: the second "Part 14", the new file key, is **Part 15**, and the workspace buttons are **Part 16**.
Part 4 moved back to 1.6.3 as its Part 12 on 2026-11-29, so it is in neither stage.)

### Stage A: agent-only, by priority
1. **Part 15, item 3** -- the development link never sends a session's keys (Claude). It is small and stops the next leak like
   2026-12-03's, so it comes before everything else.
2. **Part 1** -- the account's own folders (Claude): a hole, and small.
3. **Part 15, items 1 and 2** -- what the file key seals, listed from the code first; then "Make a new file key…" built and
   tested on test accounts (Claude). It comes before Parts 8 and 9 change how an account's folder is encrypted. Using it on
   the owner's own account is Stage B, item 2.
4. **Part 0** -- Trusted Types (Claude writes and reviews the one policy; Freebuff converts the places, file by file, as
   `htmlsinks.json` lists them). The conversions run beside the items below.
5. **Part 9, item 4, then Part 8, items 1 to 4, with Part 9, items 1 and 3** -- the one encryption helper first, then
   full-disk encryption at install (off by default), growing Rudolf OS's partition from Settings, and encryption beside
   another system, all built and tested in QEMU (Claude). Settings' pages for them go to Freebuff once the helper's requests
   exist. Shrinking (Part 9, item 2) waits until growing and encryption have had a release: Stage B, item 5.
6. **Part 2** -- an extension from a file, checked against the release key, tested in QEMU with a test-signed extension (Claude:
   it is signing).
7. **Part 5** -- the Archive Manager's items 2 to 8 (Freebuff; Claude reviews anything that touches the extraction's guard).
8. **Part 6** -- File Explorer as a native program, step 1 (Freebuff, the page's own as the model), compared with Chromium's
   pictures under the usual limit.
9. **Part 18** -- Rudolf OS's own Wine with game fixes, in the Library: patch 0001 and its test, the build workflow, the
   package and its install path (Claude for the patch and the signed install; Freebuff for the build, with Claude's review).
10. **Part 12, items 2 to 5** -- phones and cameras by USB, Bluetooth file transfer, cloud storage and the one sidebar, built
   with emulated devices and test servers (Freebuff; Claude reviews the permissions). Item 1 waits on the owner's decision:
   Stage B, item 1.
11. **Part 16, items 1, 3, 6, 4 and 7** -- the workspace buttons' menu, + and -, the preview, priority and dragging (Freebuff).
    Item 5 (suspend and restore) is built once it is measured in QEMU; item 2 (phones and TVs) waits on Stage B, item 1.
12. **Part 19** -- one title bar: Oracle's own bar and Chromium's ⋮ folded into Oracle's ≡ on all three engines (no
   Uninstall there), then the ⋮ on Rudolf's bar for apps with a bar of their own, its switch remembered per app (Freebuff;
   Claude reviews the shell's manifest and where the choice is kept).
13. **Part 10** -- Oracle for web developers: item 3 (the tab's memory) first, then item 1 (View source, Freebuff), then item 2
    (Inspect) once its first step shows how Chromium's DevTools opens for a tab.
14. **Part 11** -- Debian's setup, starting tools: the page to Freebuff, the setup request and its fixed list Claude's.
15. **Part 14** -- windows coloured by the theme (Freebuff; Claude reviews the colour function's contrast).
16. **Part 3** -- device firmware, seen and not touched: `fwupd` read-only, its page (Freebuff; Claude reviews that nothing
    can write firmware).
17. **Part 17** -- the four transition suites held from 1.6.3: `main` merged into #955, #956, #961 and #964, their checks rerun
    (Freebuff). Last, as nothing waits on them.

### Stage B: with the owner, by priority
1. **The owner's decisions, asked together as soon as Stage A starts** (a few answers, which unblock items later in both
   stages): Part 12, item 1 (what "This computer" and C:\ become); Part 8, item 5 (whether the TPM may skip the passphrase:
   built only if yes); Part 16, item 2 (which phones and TVs to show a workspace on).
2. **Part 15, item 2 on the owner's own account** -- a new file key for the account whose keys leaked on 2026-12-03, once Stage
   A, item 3 is in a beta (in a conversation with the owner, the owner at the keyboard).
3. **Part 13** -- security keys with the owner's real YubiKey, on the ThinkPad, on a test account made for it. A fault it finds
   is fixed before anything else in rudolfd's key code.
4. **Part 1 and Part 0 on hardware** -- a look on the Vivobook or the Dell that nothing an account uses was refused, and no page
   refused to draw, once both are in a beta.
5. **Parts 8 and 9 on hardware** -- the first install and first boot measured on the Vivobook; the owner's checklist on the Asus
   desktop or the Dell with Windows (installed beside, grown, encrypted beside); then Part 9, item 2 (shrinking, from Recovery,
   with the owner present, as AGENTS.md has Recovery tested).
6. **Part 6** -- File Explorer on the Vivobook against Chromium mode's (the folders the owner uses, a USB drive).
7. **Part 12** -- item 1, built after the owner's decision (Claude: accounts' permissions), then the owner's phone, a Bluetooth
   device and a cloud account.
8. **Part 2** -- a real signed extension installed from a file, removed, and the next start.
9. **Part 16** -- two monitors on the Dell, a phone or TV over USB or Bluetooth, and item 5's suspend and restore measured on the
   owner's devices.
10. **Parts 10, 11, 14, 17, 18, 19 and 3** -- their checklists (Part 18: Starport GE's titles with Rudolf's Wine; Part 19: one
    bar for Oracle, the ⋮ and its switch kept): Ctrl+U and Inspect; Debian set up on the Dell with the defaults; the theme's
    colours and the transition suites on all three engines; the firmware page listing the ThinkPad's and the Vivobook's devices.
11. **Part 7** -- fingerprints with a real reader, whenever one is at hand. Nothing else waits on it.

## What 1.6.4 weighs
Measured in the repository: the images at release 2026112219 are base 297 MB, Chromium 131 MB, modules 97 MB and
desktop 7 MB (532 MB unpacked, **578 MB** packed with zstd, 1.6.2's figure), and idle memory on the Vivobook (3,416 MB)
is 854 MB (Native, 1.5.9) with the X11 baseline at 1,008 MB (1.6.1). What the six parts add is an estimate, from the
per-part figures the plans already record:

| Part | Disk | At idle |
|---|---|---|
| 1. The account's own folders | 0 | 0 |
| 2. An extension from a file | 0–2 MB (`rpk` and the settings' rows) | 0 |
| 3. Firmware, seen | +8–15 MB (`fwupd`, libxmlb, libjcat, gusb, libarchive) | 0 (nothing runs until the page is opened); +15–25 MB while it is |
| 4. Installing beside Windows | 0–2 MB (the installer's own code; `sfdisk` and `blkid` are in the base) | 0 |
| 5. The Archive Manager, items 2 to 8 | 0–2 MB (7z only if a Linux app is there; TAR.GZ uses what ships) | 0 |
| 6. File Explorer, native | +1–3 MB (one program; native Settings is 587 KB stripped) | 0 at idle; **about −80 MB** with a window open (15–40 MB instead of ~100 MB) |
| 7. Fingerprints, finished | 0 (the 972 KB layer shipped in 1.6.3) | 0 |
| 8. Full-disk encryption, optional | +1.5–3 MB packed (corrected 2026-12-01: cryptsetup is in the base, but the unlock is "before the base layer is mounted", so a static unlock program goes into the initramfs, which is built into both start-up programs, `rudolf.efi` and `recovery.efi`); a LUKS2 header is 16 MiB of the volume, only when chosen | 0 (dm-crypt with AES-NI: a few MB of kernel memory) |
| 9. Rudolf OS's partition grown, shrunk, encrypted beside; one encryption helper | +0.3–0.5 MB (`resize2fs` 72 KB, `e2fsck` 368 KB; `libext2fs` and `cryptsetup` are in the base already; the helper's new modes a few KB) | 0 |
| 10. Oracle: View source, Inspect, the tab's memory | 0 (the engines' own tools; a page) | 0 |
| 11. Debian's setup, starting tools | 0 (chosen tools downloaded at setup: about 6 MB, about 20 MB on disk with the defaults) | 0 |
| 12. File Explorer's reach | to be measured (libmtp, obexd small; rclone ~60 MB if chosen) | 0 (nothing runs until a device or a cloud is opened) |
| 13. Security keys, a real key | 0 (libfido2 is in the base since 1.6.1) | 0 |
| 14. Windows coloured by the theme | 0 (the page's CSS and one function; Native's drawing) | 0 |
| 15. A new file key; the link's check | 0 (rudolfd and rudolf-devlink code) | 0 (free space equal to the home folder, only while the change runs) |
| 16. The workspace buttons | 0–1 MB (the page and Native's menu and previews) | 0 at idle; a suspended workspace gives its memory back (to be measured, item 5) |
| 17. The transition suites | 0 (the page's CSS and Native's tables) | 0 |
| 18. Rudolf OS's own Wine (Library) | 0 in the system image; a ~150-250 MB download, only if installed | 0 (it replaces Debian's Wine, not beside it) |
| 19. One title bar, the app's ⋮ | 0 (the page, Native's frame, a setting per app) | 0; Oracle's window a bar shorter |

1.6.3's Part 19 (NVIDIA's driver built with every release and kept with every update) adds nothing to the images: it is a
signed system extension (~205 MB) downloaded only on a computer with an NVIDIA card whose owner chooses it.

So **1.6.4 lands the images at roughly 590–605 MB** (from 578), and an update still wants about 1 GB free while the new
image set downloads. Idle memory does not move: nothing in these parts runs at idle, and the one saving is a window
that is open (Part 6). 3.0's under-700 MB target stays 3.0's, with its trimming work.

## Not in 1.6.4
- **Gaps 3, 5 and 9 are 3.0's** (the owner, 2026-11-28): the newest kernel and the "next" channel on `kryptonite`
  (`docs/plan-3.0.md`), Wayland with W0 (B)'s stick before W1, and Waydroid with the phone build — Waydroid alone is
  1.5–2.5 GB on the disk and 1–1.5 GB while Android runs, against the Vivobook's 3.3 GB of memory, which is why it is
  measured before it is offered and never part of a 1.6.x image.
- **1.6.3's own unfinished parts stay in 1.6.3:** the Office apps' remaining steps (Part 1), the native Settings' pages
  and its switch (Part 3), Oracle's encrypted websites in the page (Part 5, which waits on its proof), Oracle's extensions
  and password manager (Part 7, step 2 waiting on the owner's decision), PipeWire's capture (Part 9), and Part 8's own
  list. (Part 2, the fingerprint readers, is here now: Part 7.)
- **Anything of 3.0's waves beyond File Explorer's step 1:** the App Store, Packages, the archive window's own native
  version, and the rest of wave 2.
