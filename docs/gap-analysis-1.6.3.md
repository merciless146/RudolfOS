# What Rudolf OS still lacks beside other operating systems (1.6.3)

**What this is.** A gap analysis of three things a person expects from a desktop operating system: the hardware it
works on, the software it can add (drivers, system parts, other systems' programs), and the files it can manage. It
ranks each gap by how much it blocks Rudolf OS from being as capable as a mainstream one, and names the first pull
request each gap would need — the smallest change that moves it, not the whole gap. Written from the repository's own
record: `CHANGELOG.md` (what shipped, 1.4.9 to 1.6.3) and the plans (`docs/plan-1.6.0.md` to `docs/plan-2.0.md`).

**How to read a rank.** 1 is a hole that can be used against a person today; 2 to 4 are the things that most often
make someone keep another operating system on a second machine; 5 and on are capability gaps with a known route. A gap
that closes keeps its number and says what closed it and what is left of it (gap 1), so the list stays the same list.

| # | Gap | Why it matters | The first pull request it needs |
|---|---|---|---|
| 1 | One account can reach another account's files through the desktop's own API | **Closed in 1.6.3** for every request that names an account and for the Archive Manager's own paths. What is left: a folder that account's key has unlocked is readable by any signed-in account, and an administrator has no way in beside it | 1.6.4 Part 1: the folder's own sign-in (the session and the account's password), with the administrator's one-time answer beside it |
| 2 | No way for anyone but this project to add a driver or a system part | A printer, GPU or device vendor cannot ship support here; it takes a project-built signed extension or a release | Signed system extensions installed from a file (Settings › Update and recovery › System extensions), with the same checks the published ones get |
| 3 | New hardware waits for a kernel release | 6.18 long-term is steady but lags new chipsets; the fix (7.x) is 2.0's and lives on `kryptonite` | The kernel-track switch: a "next" channel built from `main` with the newer kernel, X11 unchanged, 1.6.x untouched |
| 4 | Device firmware cannot be seen or updated | Most firmware is a manual, out-of-band job; a mainstream OS lists versions and updates them | `fwupd` read-only: the devices, their firmware versions and what can be updated, in Settings › Devices and the system report; no flashing |
| 5 | X11: no HDR, no variable refresh, no per-display fractional scaling, no touch/gestures for a phone | These are Wayland's, and every phone shell is Wayland; 2.0 is where it lands | W0 (B): the Wayland test stick, measured against X11 as W0 (A) already measured a nested session |
| 6 | No disk or partition management; no installation beside Windows | Resizing, choosing free space and a start-up menu for both is everyday work elsewhere | Part 6, step 1: the installer's free-space choice in space made in Windows, with its own check |
| 7 | The Archive Manager is only half rebuilt (items 2 to 8 of Part 10) | No destination choice or merging, silent renaming, no per-file extraction from a big ZIP, no install-from-archive, no TAR.GZ/7z, no damaged-ZIP warning | Part 10, item 2: `Extract to…` and "into this folder", with the replace/keep/cancel question and one folder for a second extraction |
| 8 | The big apps are still web pages on the native desktop | File Explorer and the Archive Manager cost about 100 MB a window instead of 15 to 40 MB | 2.0 wave 2: File Explorer as a native program, step 1 (the window, the folders, the drives) |
| 9 | No Android apps, and Windows only as far as Wine goes | A phone's apps do not run here; a program Wine cannot run is out of reach | Waydroid measured on the Vivobook with Lite, before it is offered (the plan's own gate) |

**Where each lands (the owner, 2026-11-28).** Gap **1's remainder** and gaps **2, 4, 6, 7 and 8 are 1.6.4's**, in this order, in
`docs/plan-1.6.4.md` (gap 1 is its Part 1); so is **1.6.3's Part 2, the fingerprint readers**, whose last piece, the owner's checklist with a real reader, is that plan's Part 7 (no gap of the
nine). Gaps **3, 5 and 9 are the 2.0 WendigOS project's** (`docs/plan-2.0.md`: the newest kernel and the
"next" channel; Wayland; Waydroid with the phone build). The two plans' text is what is built; this list is what is
missing, and it is not changed as parts of it ship.

## 1. Another account's files through the desktop's API (closed in 1.6.3; the folder's own check is 1.6.4's)

The vault is good and unchanged: each account's files are real files on the disk, encrypted with its own fscrypt key,
and unreadable while it is signed out. What was wrong was what the API trusted, and 1.6.3 closed it in two parts.

**The paths (Part 10, item 1; merged 2026-11-28, #754 and #755).** The Archive Manager's path mode let it touch "a ZIP
anywhere the account may read" — and `/home` holds every account's Linux user's home, the Downloads store and the shared
quarantine. A path may now only touch a file inside the folder the extraction just made beside the ZIP (recorded when
`dl/unzipped` says where it is), and the record is the session's: a folder another account unpacked is not this one's to
read, quarantine or delete, and the record lapses after fifteen minutes. A path with a hidden part is refused, and a ZIP
may be opened only from the desktop user's places — `/home/rudolf`, the mounted drives, `/tmp`, `/var/tmp` and `/srv`.

An account's own Linux user is `acct<uid>`, whose home is `/home/acct<uid>`; the account's files themselves are the
folder its key unlocks, under `/persist/accounts/<id>` and bound into `/home/rudolf`. `/home/acct<uid>` is not one of the
path mode's places, nor is any hidden part of a path a root: `Downloads/.accounts/<id>` and the shared quarantine are
refused. What a file's own permissions then allow is the desktop user's business, since the reading is done as that user.
The quarantine keeps its one use: a file the antivirus took out of that extraction.

**The account rule (Part 10, item 1; #776).** While someone is signed in, a request that names an account refuses any
account but the one signed in, read from `/run/rudolf/home-session` rather than from the name's shape (an account is
itself in any case: the page sends the id in lower case, the session's line may not): the archives above and their
Downloads (`dl/home`, `dl/read`, `dl/zip`, `dl/unzip`), the websites' setting, the desktop's catalogue, icons, widgets
and wallpaper, `bring/*` (the files brought in for an account) and `install/images` (its downloaded disc images).

Two carve-outs are worth naming rather than leaving implied:

- **Nobody signed in.** With `/run/rudolf/home-session` empty the check refuses nothing — that is the sign-in screen's
  moment, since it names the account it is about to sign in and unlocks that folder before a session exists. The host
  test asks this case by name ("nothing signed in is the sign-in screen"); what it also means is that before sign-in the
  rule is not what stands in the way, the sign-in screen being the only page then.
- **`guest` and `shared`.** Both pass by name, whoever is signed in, and the comparison here is exact (`strcmp`, lower case only):
  the guest's store is a shared sandbox by design, not an account's.

Three requests stay out of the rule too, because each carries its own secret:

- `/home/*?acct=` is opened only by that account's 256-bit key (`home_unlocked` checks the folder's fscrypt policy and
  its key): the key decides, not the session, and a folder never opened with it answers 423 whatever a page names.
- `fp` asks, in the request, for the account's own password, or an administrator's (`fp/enroll`, `fp/remove`), or waits
  for a finger on the reader (`fp/verify`) — and a finger is only taken for an account that signed in with its password
  since the start (`fp_signed_in`, ended by signing out).
- `keys?acct=` is the list of that account's security keys alone — names and dates, never a secret — and is what an
  administrator's password reset reads before removing the keys the old password sealed (`fido61.js`'s `acReset`); the
  removal itself asks the administrator's password and a touch. Refused there, that reset would skip the removal and
  leave the keys behind.

**What is left is the folder's own sign-in (1.6.4 Part 1).** While an account's folder is unlocked, any signed-in
account can still read it through `home/*`, and an administrator has no one-time way in beside it. Part 1 puts the
session and the account's own password in front of every `/home/*` read, with the administrator's one-time answer
beside it, so the key alone is never the whole answer — the check the vault already asks for itself.

**The tests:** `iso/qt/host/acctiso163_t.sh` (11 cases: every request that names an account, and the three that are
exempt), `iso/qt/host/crxaddr63_t.sh` and `iso/qt/host/extpol63_t.sh`, with the Archive Manager's own host and page
cases for the path guard.

## 2. A way to add a driver or a system part without a new release

This is the biggest structural difference from a mainstream OS, and it is deliberate: the base is one signed,
read-only image, updates are whole and reversible, and a system part arrives as a **signed system extension** (a
read-only layer over the unchanged base) rather than an `apt`-style package that changes it. It is why Rudolf OS is
one image on every computer, why an update cannot fail half-way.

The cost is that only this project can publish one: vendor drivers, a printer filter, a tool one computer needs, all
wait on the release workflow and its key. The Library's chain of trust (a certified developer, a key, revocation) does
this for apps, never for the system.

**The first PR:** a signed extension **from a file** — Settings › Update and recovery › System extensions › Install
from a file…, with everything the published ones get (the release key only, this base and kernel, nothing of Rudolf
OS's replaced, left out if it would keep the system from starting, Start once without extensions). It gives a vendor a
path that does not need this repository, without letting an extension change the base.

## 3. New hardware waits for a kernel release

1.6.x is on the 6.18 long-term kernel with a checked list of 75 features the system relies on, and the driver coverage
built up over 1.5.3 to 1.6.2 (Realtek/Intel/MediaTek Bluetooth, the RT2800 and AR9271 families of USB Wi-Fi, ELAN and
Synaptics touchpads, NVIDIA's driver as an extension) is real but bounded by that kernel. A chipset released after it
has no driver until the kernel moves, which is 2.0's newest-kernel track on `kryptonite`.

**The first PR:** the kernel-track switch, so a newer kernel can be built from `main` into a channel of its own
("next"), with 1.6.x's stable channel and recovery untouched. The kernel work itself already exists on `kryptonite`;
what is missing is the switch and the manifests that keep two editions apart.

## 4. Device firmware

Nothing here lists or updates firmware. Mainstream systems do (fwupd on Linux, OEM tools elsewhere), and the machines
this is tested on — the Vivobook, the Asus desktop — have firmware that occasionally needs it.

**The first PR:** read-only. `fwupd`'s device and version list in Settings › Devices, and in the system report, with
"what can be updated" named and nothing written. Flashing is a later PR, with the owner's hardware in its checklist.

## 5. Wayland, and what it brings

X11 has served the native desktop well, and 1.6.1's several monitors, 1.6.2's title bar and the whole native shell are
built on it. But HDR, variable refresh, per-display fractional scaling, tear-free drawing, and the touch and gesture
handling a phone needs are Wayland's. W0 (A) measured a nested Weston session on the Vivobook (2026-11-22) and every
app ran, Chromium and WebKitGTK and Wine included; the fair numbers — memory, battery, start-up — need a real session
from a stick.

**The first PR:** W0 (B), the test stick described in `docs/plan-2.0.md`: a WendigOS image with Cage and Xwayland, the
Chromium desktop on `--ozone-platform=wayland`, the measurements on both sessions, and the go or no-go for W1.

## 6. Disks, partitions, and installing beside Windows

Rudolf OS installs to a disk or a stick and can replace an installation, and 1.6.2 keeps an old computer's files
before an installation erases a disk. What is missing is everything a person does with a disk before that: choosing
free space made in Windows, shrinking and growing, a start-up menu for two systems. Part 6 of 1.6.3 is the plan and
nothing of it is built.

**The first PR:** Part 6, step 1 — the installer offers the free space Windows left (found, checked, never guessed),
writes Rudolf OS there and adds its start-up entry beside Windows', with the check that Windows still starts.

## 7. The Archive Manager, items 2 to 8

Item 1 (one path for every archive, on the disk) merged on 2026-11-28 (#754, #755). What is left is everything a person notices
next: no `Extract to…` and no merging (a second extraction makes "Game (2)"), names silently upper-cased and cut at 60
characters, no per-file extraction or preview from a 200 MB ZIP, no `Install…` for an archive holding a `.RAPP` or a
`setup.exe`, no TAR.GZ or 7z, no password for an encrypted ZIP, a damaged ZIP answered with one flat sentence after it
has started writing, and a window with no sort, filter or sizes.

**The first PR:** item 2 — the destination choice and the question when a name is there (Replace, Keep both, Cancel),
so a second extraction into one folder updates instead of duplicating.

## 8. The big apps are still web pages

The native desktop's File Explorer and Archive Manager are pages of the whole desktop in a WebKit window, about
100 MB each; a native program of the same kind is 15 to 40 MB. 2.0's wave 2 has both (and wave 3 has the App Store and
Packages). Until then the memory cost of the two most-used tools is the web page's.

**The first PR:** File Explorer as a native program, step 1: the window, the folders, the drives, and the checklist
made from the web version, as the native Settings and Office apps were built.

## 9. Other systems' programs

Linux apps run well (a Debian 13 sandbox, Flatpak from Flathub through the App Store, `.deb`/AppImage handling, a
keyring, portals, printing, cameras and controllers), and Windows programs run as far as Wine and Proton take them.
Android apps do not run at all: an `.apk` is inspected and the person is offered the phone, the web version, or the
App Store.

**The first PR:** Waydroid measured on the Vivobook with Lite, which the plan requires before it is offered anywhere
(`docs/plan-1.6.0.md`, Waydroid), and the list of what works and what refuses.

## Not gaps: choices

Worth saying, so they are not "fixed" by mistake: no conventional package manager (2); no vendor kernel, ever, on a
phone (2.0's phone build); no sharing of one account's files with another without that account's password (1); Chromium
and Lite kept beside the native desktop (2.0 decides their future); and the App Store's Linux apps sandboxed rather
than installed into the system (2).
