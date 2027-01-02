# The X server without root: what it takes and what it costs

From `docs/plan-1.6.5.md`, Part 8, item 3: the investigation, kept as it was written. **It is built since 2027-01-02** for the open drivers and the software display, as section 6
says: the plan's "Item 3 as it was built". The owner decided so on 2026-12-27 (section 7), NVIDIA's own driver staying as it is. Written 2026-12-27 from Xorg's source (21.1.12, Ubuntu's copy; Rudolf OS builds NetBSD's copy of the same
series), NVIDIA's open kernel modules 595.112.07 (the version Rudolf OS offers), and trial starts of beta 2026122623 in QEMU
(`xorgless165_t.py` and `xorg165-check.yml`, in the history until 2027-01-02; what is built is tried by `iso/qt/sb/xuser165_t.py`, `xuser165-check.yml`).

**In one paragraph.** Yes: on Rudolf OS's kernel Xorg runs as an ordinary user, with no new daemon, no helper that stays, no change to Xorg and no
time added to a frame. The kernel lets whoever opens the graphics card first drive it, and Xorg is the first. Root has to do one small thing before (give it
the text console as its own terminal), and Xorg has to keep **one** right, `CAP_IPC_OWNER`, or programs' pictures through shared memory are refused and
drawing them takes several times longer. It is proposed for the open drivers (AMD, Intel, nouveau, virtual machines), with the way back that item 1 has.
**NVIDIA's own driver stays as it is** until somebody has tried it on a card: its source leaves the answer open. Not tried by anybody yet: a real graphics
card of any make.

## 1. Why it is worth doing
Xorg reads what every program of the desktop sends it, in 25 to 35 year old code in which faults are still found every year. Today it is root with every
capability (`CapEff 000001ffffffffff`, measured). A program that takes it over has the computer: in the trial it read `/etc/shadow` and the raw drive, wrote in
`/persist/etc` and could signal rudolfd. Items 1 and 2 took the same away from `rudolf-display`; Xorg is the last program of the picture that has it.

## 2. What Xorg uses root for today
From its source and a trace of its start, a changed resolution and the text console and back:

| What | Without root |
|---|---|
| Driving the graphics card ("DRM master") | **allowed.** The first to open the card gets it without asking. To take it back after the text console or sleep needed root until the kernel let "a client drop/set master, iff it is/was master" ([the kernel's change](https://lists.freedesktop.org/archives/dri-devel/2020-March/259760.html), 2020): the process that opened the card may. Seen here on 6.18: `SET_MASTER` answered 0 to a user without a capability, at the start and again after the console |
| The text console: made its own, switched to graphics, keys off | **refused**, unless the console is the process's own terminal; then the kernel asks for no right. Xorg tries to arrange that itself and fails in Rudolf OS's session, as root too (its log: "setsid failed"; the session is process group 0). So root does it before: a session of its own, `/dev/tty1` as its terminal and in its name, `-keeptty` |
| **Programs' shared memory pictures** (MIT-SHM, System V) | **refused**: programs make them for their own user alone (0600), and Rudolf OS's programs are several users (the desktop, each account). Root passes. With `CAP_IPC_OWNER` alone it passes too, and Xorg still checks for itself that the program asking may use that memory (`shm_access`, `Xext/shm.c`) |
| Its log, the authorization file, its socket | needs a folder of its own, a copy of the cookie file it may read, `/tmp/.X11-unix` there |
| `/dev/vga_arbiter`, `/proc/mtrr`, `/var/lib/xkb`, a cache in `/root` | refused, and nothing is lost: old cards' memory ranges and VGA sharing, the first of no use to the kernel's drivers; the keyboard's map goes to `/tmp` instead. The cache is Mesa's compiled programs: it needs a folder, or each start compiles them again |
| Keyboards, mice | not opened: `rudolf-display` passes them in |

## 3. The ways, tried
Each is the same beta, whose session starts Xorg through a stand-in (`xas.c`, never in a release). QEMU's own processor here (no KVM), so **times say only
"the same" or "not the same"**. One start each; pictures of 1024 x 768, 60 of each kind.

| | as today | **user + `CAP_IPC_OWNER`** | user, no right at all | card opened by root and passed on (`-masterfd`) | uid 0 without capabilities |
|---|---|---|---|---|---|
| The desktop on the graphics card | yes | yes | yes | yes | yes |
| ...with a second card in the computer | yes | yes, the same card as today | not tried | **the wrong card**: both are given the one that was passed | not tried |
| Xorg's memory (PSS) | 96.2 MB | 96.2 MB | 96.3 MB | 95.3 MB | 95.9 MB |
| "X server answers" | 27.8 s | 29.7 s | 30.3 s | 28.4 s | 30.5 s |
| A program's picture through shared memory | 25 ms | 13 ms | **refused**; through the socket 143 ms | 29 ms | 46 ms |
| ...memory handed over as a file (MIT-SHM 1.2) | 68 ms | 33 ms | 55 ms | 69 ms | 70 ms |
| Resolution changed and back; the text console and back | yes | yes | yes | yes | yes |
| Xorg killed: the software display takes over | 4 s | 5 s | 4 s | 4 s | 5 s |
| Taken over, it reads `/etc/shadow`, the cookie file, the raw drive | yes | **no** | no | no | **yes** (files that are root's; not the drive's) |
| ...writes in `/persist/etc`; signals rudolfd | yes | **no** | no | no | yes |

(The differences in time are the machine's: the same probe on the same way gave 25 and 53 ms in two starts. The one that is not is 143 against 13 to 29.)

- **`-masterfd` is Xorg's own option for being given the card, and is no use here:** it gains nothing over opening the card, and with two cards
  (many laptops) it is wrong, since the modesetting driver takes the passed card for each one it looks at.
- **elogind** (a daemon that hands devices to a session, what Fedora and Gentoo use): not needed since the kernel's change, one more root program to
  trust and keep up to date, not in Ubuntu 24.04, and Rudolf OS's Xorg is built without it. Not measured: it could only cost more than nothing.
- **A small root helper that stays** has nothing left to do.
- **uid 0 without capabilities** still owns every file of root's, so it is worth little without a fence like item 2's. It is kept in mind for NVIDIA.

## 4. The cards
- **AMD, Intel, nouveau, virtual machines** (Mesa and Xorg's modesetting driver): the way above is all in Xorg and the kernel's common part, the same for each.
  **What QEMU cannot show:** Xorg's acceleration (glamor; it refuses QEMU's software OpenGL, as root too), 3D programs asking the X server for the card (DRI3),
  video decoding, several real monitors, a laptop's sleep.
- **NVIDIA's own driver** (chosen in Settings, GeForce 16 and newer): **not known, so not proposed.**
  - For it: NVIDIA said in 2015 that it "does not require that the X server run as root, but it does require access to the /dev/nvidia* device nodes"
    ([its forum](https://forums.developer.nvidia.com/t/non-root-xorg-with-nvidia-driver/38253)), and Rudolf OS makes those open to all. `nvidia-modeset`'s part
    that is source asks for no capability.
  - Against it: Rudolf OS loads `nvidia-drm` with `fbdev=1`, and then the kernel module itself owns the screen and hands the right on through the card's
    DRM file; the X driver that asks for it is a closed binary. People who tried report "Failed to acquire modesetting permission"
    ([2025](https://bbs.archlinux.org/viewtopic.php?id=305022)) and desktops that do not start ([Ubuntu](https://launchpad.net/bugs/1672033)). Its
    clock and power controls ask for `CAP_SYS_ADMIN` in places (`nvidia/os-interface.c`).
  - It takes one evening with a GeForce card to know.
- **The software display** (Xvfb, also root today): needs no card and no console, so it could be the same user more easily still. Not tried.

## 5. The gates
| Gate (Part 8, item 5) | Where it stands |
|---|---|
| Idle memory within 5 MiB | **met.** Xorg's own: the same. The computer's: below |
| Start-up within 0.3 s | Chromium and Native **met**; Lite's settled desktop 0.6 s later by the middle of nine, one look and a bit (it is looked at every 0.5 s), its other times 0.1 s apart either way: to be measured again on what is built |
| Key, click, drag, frames | nothing is added: the same one process, the same calls. To be measured on what is built |
| The pictures | the same program draws them. To be compared on what is built |
| AMD, Intel, NVIDIA and the software display | **open: needs the cards** |

The computer, as today -> Xorg as the user with `CAP_IPC_OWNER`, nine starts of each in turns in one virtual machine with KVM (`xorg165-check.yml`, run 52084834976,
2026-12-27, beta 2026122623; the middle of the nine):

| | Chromium | Lite | Native |
|---|---|---|---|
| Idle memory at 180 s | 676 -> 675 MiB | 687 -> 687 MiB | 490 -> 493 MiB |
| Settled desktop | 10.3 -> 10.3 s | 9.9 -> 10.5 s | 9.3 -> 9.4 s |
| ...the session's marks: the display up | 6.68 -> 6.67 s | 6.52 -> 6.43 s | 6.99 -> 6.95 s |
| ...the desktop started | 6.88 -> 6.87 s | 6.76 -> 6.90 s | 7.27 -> 7.23 s |

**Sleep and waking**, in the same workflow with KVM: the picture, Xorg and programs' shared memory pictures are there again after it, on this way as with Xorg as root.

(2026-12-27) So by the plan's own rule ("built only if one passes every gate on AMD, Intel, NVIDIA and the software display") it is not built now.

## 6. If the owner says yes: what is built, in one pull request
1. A system user of its own (962), in no group and with nobody else in its group; not `rdisplay`, so that neither has what the other has.
2. The session starts Xorg through a small program of ours (in the same process, as `rudolf-display --user` does): the console, the folder
   `/run/rudolf/xorg` with the cookie's copy and the log, then the user, `CAP_IPC_OWNER` alone, no new privileges.
3. `Xorg.log` moves into that folder, where a taken-over Xorg could put a link: its readers (the session, rudolfd's Settings › Display, `selftest`, the kept logs of
   the last starts) read it as `rudolf-display`'s files are read (`rudolf-dispfile.h`).
4. **Never without a picture:** if Xorg does not come up so, it is started as root as today, decided once before the first desktop and said in the health log; if that
   fails too, the software display, as today. NVIDIA's own driver: as root, until it was tried.
5. Then a fence like item 2's, whose list is longer (Mesa opens more, and makes threads): a step of its own.
6. Tests: `xorgless165_t.py`'s checks on the real thing, each right taken away in turn, the window manager's suites, and the owner's checklist on the ThinkPad, the
   Dell and the Vivobook: the picture and its speed, a film, a 3D game, a second monitor plugged in and out, sleep and waking, the lid, Xorg's crash.

**What stays with somebody who takes Xorg over even then:** the screen and the keyboard, as in every X desktop, every program's shared memory pictures, and the kernel's
graphics driver to try its luck on. Not the computer's files, the accounts' files or root.

## 7. For the owner to decide
**Decided on 2026-12-27: the first of these**, in its turn (after Parts 6 and 11).
- **Whether to build it in 1.6.5** for the open drivers, NVIDIA's own staying root. Proposed: yes, after 1.6.5's other work on the display (Parts 6 and 11) is in, since it
  touches the session's start as they do.
- Or first a trial on one of the computers: a beta in which it is off, and on with a word at the start-up.
- Or leave Xorg root, and take this up again with WendigOS (Wayland has no such program).

## 8. Not known
Real cards; whether anything of Rudolf OS's reads the console after Xorg changed its owner; sleep and waking on a real laptop; how Lite and Native do (their start is measured there; the trial's own checks ran on Chromium).
