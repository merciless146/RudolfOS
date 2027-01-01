# The native desktop's own compositor: its design

From `docs/plan-1.6.5.md`, Part 11 (the owner, 2026-12-20: "Go, in 1.6.5"); the items, measures and tests in full are 1.6.4's Part 15. This file says
how it is built. Written 2026-12-26, before anything was built, from `iso/sys/rudolf-native.c` at 82ea6a0e; every function
named here is in that file unless another is given. X11's only: Wayland is WendigOS's.

**Changed 2026-12-27, with the core (pull request 2):** the owner's answer of that day: the compositor is **a process of its own**, not a thread in the desktop's: a crash of it, or of the
graphics driver in it, ends only the drawing. Sections 2, 9, 12, 13, 16 and 18 say it as it is built; where another section says "thread", read the process.

**Changed 2026-12-28, with full-screen windows (pull request 3):** section 8 says them as they are built, section 22 what was measured. `COMP_CORE` is 1 from here on: every build has the compositor, off until an account turns it on in Settings › Display.

**Changed 2026-12-29, with the desktop's pop-ups (pull request 5, its first part):** sections 13, 14 and 17 say what is built, section 23 how, and what was measured.

**Changed 2026-12-29, with the windows' shadows (pull request 5, its second part):** sections 3, 14 and 17 say what is built, section 24 how, and what was measured.

**Changed 2026-12-30, with the overview and a workspace's preview (pull request 5, its third part):** sections 3, 14 and 17 say what is built, section 25 how, and what was measured.

**Changed 2026-12-30, with the magnifier (pull request 5, its last part):** sections 2, 3, 8, 9, 12, 14, 17 and 18 say what is built, section 26 how, and what was measured.

**Changed 2026-12-31, with frames of 32 bits (pull request 6):** programs are **not** told that a compositor is here, which is the other way than was planned: measured, it would make full-screen video dearer (11, 18 and 27). Sections 3, 7, 11, 17 and 18 say what is built, section 27 how, and what was measured.

**Changed 2026-12-31, with Fade and Zoom (pull request 7, its first part):** sections 14, 15, 17 and 18 say what is built, section 28 how, and what was measured.

**Changed 2027-01-01, with LitePoint and Reveal (pull request 7, its second part):** sections 14, 15, 17 and 21 say what is built, section 29 how, and what was measured.

**Changed 2027-01-01, with what stays until the next is there, and the alerts' ring (pull request 7, its third part, the last):** sections 3, 8, 9, 14, 17, 18, 23 and 29 say what is built, section 30 how, and what was measured.

**In one paragraph.** `iso/sys/native-comp.inc`, included by rudolf-native, runs **in a process of its own with a connection of its own to the X
server** (forked by `compguard.h`, task CS's). It has the X server keep every top-level window's picture off the screen, and puts the screen together from them on Composite's overlay
window: only where something changed that can be seen, at most once a refresh, and nothing at all when nothing changes. A full-screen window is left
out of it and drawn straight. While the computer is locked it paints only windows on a list the shell gives it. If it fails, hangs or is refused,
its connection is closed and the X server puts every window back on the screen by itself, as it is drawn today. Off, none of it runs.

Contents: [1 What was measured](#1-what-was-measured-for-this) · [2 The parts](#2-the-parts) · [3 Which windows, in which order](#3-which-windows-in-which-order) ·
[4 What is painted, when](#4-what-is-painted-when) · [5 The pointer](#5-the-pointer-and-clicks) · [6 Monitors](#6-monitors-sizes-scaling) · [7 Memory](#7-memory) ·
[8 Full screen](#8-full-screen-windows-and-game-mode) · [9 The lock screen](#9-the-lock-screen-the-screen-saver-sleep) · [10 Pictures of the screen](#10-pictures-of-the-screen) ·
[11 See-through windows](#11-see-through-windows-and-saying-that-a-compositor-is-here) · [12 The display's authorization](#12-the-displays-authorization) · [13 When it fails](#13-when-it-fails) ·
[14 Today's copies](#14-what-each-of-todays-copies-becomes) · [15 Fade, Zoom, shadows](#15-what-fade-zoom-and-shadows-need) · [16 Threats](#16-threats-and-the-answer-to-each) ·
[17 The pull requests](#17-the-pull-requests-in-order) · [18 For the owner to overrule](#18-choices-for-the-owner-to-overrule) · [19 Found on main](#19-found-on-main-on-the-way) · [20 Not known](#20-what-is-not-known-yet) · [21 The core as built](#21-the-core-as-it-was-built-2026-12-27) · [22 Full screen as built](#22-full-screen-windows-as-they-were-built-2026-12-28) · [23 The pop-ups as built](#23-the-pop-ups-as-they-were-built-2026-12-29) · [24 The shadows as built](#24-the-shadows-and-round-corners-as-they-were-built-2026-12-29) · [25 The overview as built](#25-the-overview-and-a-workspaces-preview-as-they-were-built-2026-12-30) · [26 The magnifier as built](#26-the-magnifier-as-it-was-built-2026-12-30) · [27 Windows of 32 bits as built](#27-windows-of-32-bits-as-they-were-built-2026-12-31) · [28 Fade and Zoom as built](#28-fade-and-zoom-as-they-were-built-2026-12-31) · [29 LitePoint and Reveal as built](#29-litepoint-and-reveal-as-they-were-built-2027-01-01) · [30 What stays until the next is there](#30-what-stays-until-the-next-is-there-and-the-alerts-ring-2027-01-01)

## 1. What was measured for this
On a cloud machine with two processors, under Xvfb (no graphics card), 2026-12-26. The bench is on the branch `comp165-measure` (`iso/qt/host/compways/`; never to
be merged): `compways.c`, a compositor written each of the ways weighed here, run by itself and over the real rudolf-native. Its core comes with the first pull request.

| Question | Measured | Chosen |
|---|---|---|
| Painting on the shell's own thread, or on another? | The shell's thread is away from its loop **503 and 506 ms** each time an app's window opens, 25 to 43 ms at every picture of the overview, 34 to 45 ms at sign-in. With a loop held 500 ms, painting on it left the screen still for **515 ms**; on its own thread the longest gap was **19 ms** (one refresh is 16.7) | not the shell's: a thread then, a process now (2) |
| Every window painted, or only what can be seen? | Scrolling 800x500 over five maximized windows: one paint 1.7 to 2.0 ms and 12.6 to 14.3 % of a processor for the X server; only what can be seen: **0.4 ms, 4.7 to 5.0 %**. A video: 6.1 to 6.3 % against 2.8 to 3.2 % | only what can be seen |
| X's Render requests written out, or through cairo? | the same: 0.40 and 0.41 ms against 0.39 and 0.44 a paint, 4.7 and 5.0 % against 4.3 and 5.0 % | cairo, as the plan says |
| Is the screen the same with it? | the native desktop with three windows, before and after: **0 pixels** differ; again after the overview had come and gone: 0; with the magnifier on: 0 | |
| Do the shell's own tests pass with it running? | yes, the same as without: `same_t.sh` 18 of 18 (sign-in, desktop, start menu, lock, toast, volume, quick settings, calendar, Alt+Tab, overview), `titlebeh` 16 of 16, `wsbeh` 11 of 11, `trans163` 5 of 5 | |
| A small window over a full-screen one | the full-screen window taken back and let go each time: 11 switches in five; left alone, the overlay cut to the small window: **1 switch, once**. No wrong picture in either (138,000 and 186,000 looks at the screen) | left alone |
| Does saying "a compositor is here" change programs? | yes: GTK's windows get margins of 23 to 29 px for a shadow, and GTK's and Chromium's windows turn 32 bits deep; inside our 24-bit frames the X server then keeps **a second picture of each: 36 MB more** for five maximized ones (82.8 MB in all, over the budget of 60). In frames of 32 bits: 46.5 MB | not said until the frames are ready (11) |
| Can the lock be kept by the painter? | a program's window put over the lock screen, whichever kind, was not seen once in 144,000 looks at the screen | yes (9) |
| The painting stuck | cut off from another thread (its socket shut down), every window is on the screen again | (13) |

## 2. The parts
- **`iso/sys/native-comp.inc`**: all of it, in two halves: `comp_body()`, the compositor, which runs in its own process; and the few functions the desktop calls: `comp_lock`, `comp_drawn`, `comp_unlock`,
  `comp_listed`, `comp_hid`. rudolf-native.c gains those single calls and nothing else (task CS's `native-compsw.inc` includes the file), so LC's work and this stay apart. With `COMP_CORE` 0 they are nothing: the program is main's, byte for byte.
- **The process** is task CS's (`compguard.h`): a keeper forked at the top of `main()`, while there is no thread, GTK or X there, forks the compositor when the desktop asks. The desktop is never its parent and never waits for it, but at the lock (9).
- **`iso/sys/compswitch.h`** (task CS): `comp_wanted()` is asked at the start and when the setting changes; `comp_started()` just before the compositor is started; `comp_ok()` when the picture has been looked at (3 s) and after 10 minutes;
  `comp_failed(why)` when it ends by itself, with one word of its list ("slow" is new here: `CG_X_SLOW`).
- **The connection:** libxcb. It gives each error to who asked, and lets many questions be asked in one go and one answer be waited for. cairo draws through it (`cairo-xcb`, in the libcairo the image has).
  **libxcb itself is looked up when the compositor starts** (`dlopen`: it is loaded already, Xlib's own), **and the 14 requests it needs of Composite, Damage, Fixes, Shape and Present are written out in the file.** So there is no library more in the image or in the process,
  no package more to build with, and every script that builds rudolf-native does it as before. (The design had three small libraries linked in.)
- **What the two processes share** is one page of memory made before the first fork, and two eventfds: whether it is locked, the windows that may be seen then, and what the screen shows by now. The desktop writes it, the compositor reads it before every paint.
  Later the shell's knowledge of corners, shadows and transitions comes beside it. The compositor calls no GTK, GDK, Pango or WebKit and never asks rudolfd anything. It takes no message from any program.

## 3. Which windows, in which order
**All children of the root window are redirected** (`RedirectSubwindows`, manual: the X server no longer draws them on the screen, whoever they belong to). That takes in everything there is without a list of kinds:

| What | What it is to X | How it is painted |
|---|---|---|
| Rudolf's apps, Linux, Flatpak and Wine programs | the frame `wm_manage` makes (`c->frame`); the program's window is inside it | the frame's picture has all of it: title bar, edge, `c->clip`, `c->w`. Nothing inside a frame is redirected by itself |
| Oracle | the same, its window cut by `c->clip` (`oracle_cut`) | the same: the cut is X's, so it is in the picture |
| The strips a window is held by (#1523: `c->out`, `c->rz[]`) | windows that only take the pointer | have no picture: passed over. They keep working, as they are X's |
| The programs' own menus and tooltips (GTK, Wine, Chromium: override-redirect) | children of the root of their own | as they are, at their place in the order, within their shape |
| The desktop: wallpaper, icons, widgets (`DESK`: `desk_area_draw`, `di_draw`, `wg_paint`) | one window at the bottom | one picture. The icons and widgets are drawn into it by the shell, as now |
| The taskbar, start menu, menus, pop-ups, toasts, dialogs, indicator, Alt+Tab, on-screen keyboard, workspace preview | the shell's windows (`BAR`, `MENU`, `CMWIN`, `FLWIN`, `TWIN`, `DGWIN`, `PWR`, `OWIN`, `AWIN`, `VKW`, `WSP.win`) | as they are; what they copy today goes in step 5 (14) |
| The overview, the magnifier (`OVWIN`, `MAGW`) | a window drawn from the others' pictures (`ov_draw`, `mag_draw`, over `comp_ref`) | unchanged at first: X lets a window be redirected twice, and the overview was right on top of the bench. The overview's pictures, and those of a workspace's preview, are the painter's now (25), and so is the magnifier, which is no window then (26) |
| Transitions' lines and points (`lp_win`), the visual alert's ring (`VFW`) | small windows of the shell | drawn by the painter while it has the screen (29, 30); the ring over a game is the shell's windows still |

**The order is X's own**, kept from its events (`ConfigureNotify`'s sibling, `MapNotify`, `UnmapNotify`, `CreateNotify`, `ReparentNotify`, `DestroyNotify`, `CirculateNotify`, `ShapeNotify`), after
one look at the tree with the server held. **An event that a program sent is passed over** (X marks those it did not make itself): otherwise any program could say that a window, the lock screen's too, had gone. `wm_restack` and `wm_focus` stay what decides it. A window raised after the overlay is there still lies under it (measured), and the overlay is not in the tree's
list, so `top_client`, `x_on_top` and `comp_behind` see what they saw. A window whose size or shape changed gets its new picture at its event.

A window opaque to its edge covers what is under it. Frames count as opaque but for the squares their rounded corners lie in (24); a window of 32 bits is never taken for opaque, unless it is a frame (27).

## 4. What is painted, when
1. XDamage tells the thread that a window has changed, once, until it has looked. The thread sleeps in `poll` otherwise: **no timer, no wake-up while nothing changes** (the native desktop left alone for 20 s: 3 paints, no processor time that could be counted).
2. When a frame is due, it takes what changed in each such window (all asked in one go, one answer waited for) and drops what lies wholly behind opaque windows. **If nothing is left there is no paint**: a video behind a maximized window costs its own drawing and no more.
3. It goes from the top window down, giving each the part of the changed area it is the first to cover; then paints those parts, the opaque ones in any order, the see-through ones after them from the bottom up. Where no window is: black.
4. The back buffer (one, the screen's size) goes to the overlay with X's **Present**, at the next refresh, only the changed part. Present's answer allows the next frame. So: at most one paint a refresh, changes in between together in it.
   Present is told to **copy** (`PresentOptionCopy`): it may otherwise put the buffer itself on the screen and scan it out, and the next paint would be drawn into the picture being shown. The prototype did not say so; under Xvfb and QEMU nothing is ever flipped, so it could not be seen there.
5. No answer from Present within 500 ms (a driver without it), no Present, or one whose refresh is made up: put on the screen at once, 60 times a second at most, and nothing woken while nothing is due.

**What a slow program or page does:** nothing to the others. Its window keeps its last picture; the rest goes on. When the shell's own thread is held up (measured in 1), its taskbar and menus stand still and everything else moves. **The X server itself held up** holds everything up, as today.

Delay: a change waits for the next refresh, half of one on average (8.9 ms in the prototype's measure). **In the real desktop it is more, 12 to 25 ms (21):** what a key or a click changes comes in several steps, the first is painted at once, and what comes just after it waits one refresh longer. Painting as late as is safe before the refresh is Part 6, item 2's: **built 2026-12-30** (task LC; `nc_when`, `late165_t.sh`): shortly before the refresh, and at once where the X server only makes a refresh up, as Xvfb does. How and what it brought: docs/latency-1.6.5.md, "Item 2".

## 5. The pointer and clicks
The pointer stays X's: on the graphics card's own cursor plane, or drawn by the X server above everything (Xorg), or by rudolf-display (the software display: `Xvfb -nocursor`). The painter never draws it. **Clicks and keys are not touched:** X
sends them by its own tree of windows, and the overlay lets the pointer through everywhere (an empty input shape; `getmouselocation` over a composited window gives that window). A window drawn smaller or moved during a transition takes clicks where it is, as the page's do.

## 6. Monitors, sizes, scaling
- **Several monitors** (`MON[]`, `mon_make`) are one X screen: one overlay, one back buffer, one order. Present paces by the monitor that has most of the overlay; the other, at another rate, can tear, as both do today. One buffer for each monitor is a later choice, if the owner sees it.
- **Another size, a monitor plugged in or out** (`rudolf-display --arrange`, `mon_changed`): the X server makes the overlay as large as the screen by itself (seen under Xorg's dummy driver, 1920x1080 to 3200x1080). The compositor sees the root window's new size and makes its back buffer anew
  before it paints again; until then the old picture stands where it was and the new part is black. It does not wait for the 400 ms `mon_changed` waits. Where the monitors are it needs to know for full-screen windows alone, and is told with each (8).
- **Another resolution from Settings** starts the X server again (the session's `display_restart`), and with it everything here.
- **Scaling** (`Z`) is the shell's: windows are painted one pixel for one.
- **Night light and High contrast** (`gamma_apply`) are the graphics card's ramps, or rudolf-display's as it copies: after the painter, unchanged.

## 7. Memory
A window's picture is width x height x 4 bytes, in the X server. Budget: 60 MB more with five windows open, at 1920x1080.

| | pictures | back buffer | together |
|---|---|---|---|
| five windows of apps' sizes, 1920x1080 | 17 MB | 7.9 | 25 MB |
| five maximized, 1920x1080 | 38 to 40 | 7.9 | **46 to 48** (the X server grew by 46) |
| the same, 2560x1440 | 68 | 14 | 82 |
| the same, 3840x2160 (reckoned, as the row above) | 155 | 32 | 187 |

- **Let go at once, by X itself:** minimized windows, other workspaces' windows and those hidden by the lock: the shell unmaps their frames (`wm_minimise`, `ws_apply`, `wm_hide_all`), and a window not mapped has no picture. A full-screen window (8) has none either.
  X's process does not grow smaller for it, but uses the room again: five maximized windows, four unmapped and mapped again, came to 7 MB more, not to 32.
- **A program's window of 32 bits** is in one picture with its frame, which is of 32 bits then too (27). In a frame of 24 bits it would have a second one: 51 to 66 MB more in the X server for five as large as the screen, most of the budget or over it, instead of 22 to 30.
- **Covered windows keep theirs.** Letting one go means drawing it straight again under the overlay, where it has no pixels at all; uncovered, it would show rubbish until its program had drawn. Weighed and not done: the budget holds without it.
- **A larger screen goes over the budget**, which was set for 1920x1080. On a computer with less than 6 GB (`mem_small`) and pictures of more than 120 MB, the compositor does not start and `comp_failed` says why. (Choice, 18.)

## 8. Full-screen windows and game mode
**A window that fills a monitor, with nothing over it there, is drawn straight:** given back to the X server (unredirected), and the overlay cut open over it (its shape). So a game, Emu, Wine, a full-screen video are as without a compositor: nothing between them and the
screen, no picture kept, and the driver may flip their frames. With several monitors the others go on being painted.

- **Which one** the desktop says, never a program: the frames of the windows it has made full screen (`c->full`, as `gm61_full` has them for game mode), each with its monitor (`comp_full`, asked in `wm_restack` and `place`). The compositor checks it against what it knows from X: shown, covering the whole monitor, 24 bits. The screen saver is
  not said (9). A program that asks not to be left out (`_NET_WM_BYPASS_COMPOSITOR` 2) is painted; one that asks for it (1) gets it only when full screen, as every other. A program that covers the screen with a window outside the desktop's hands (override-redirect, as very old games do) is painted like any window: game mode does not know it either.
- **A small window of the desktop's own over it** does not end it: a notification, the volume's or the brightness's indicator, the visual alert and its caption, remote access's marker, the development link's banner; together a quarter of the monitor at most. The overlay stays over those alone, and the game never notices.
  Anything else (a menu, the Start menu, Alt+Tab, the overview, the magnifier, a question, another program's window or tooltip, one of 32 bits) takes the full-screen window back until it has gone.
- **Not while locked or signed out:** the overlay is whole again before the lock's first picture.
- **The switch** is made with the X server held (`GrabServer`). *In:* everything painted once more, the overlay opened, then the window given back: X copies its picture to the screen last of all, so what the X server puts under an opening first (the window's background) does not stay. (The design had it the other way round.)
  *Out:* the window redirected (X copies the screen's points into its picture and asks the program to draw what small windows had covered), all of it painted, the overlay whole. Nobody who looks at the screen sees a moment in between.
- **When it closes, leaves full screen, or its workspace is left,** the compositor hears of it from X, a moment after. X puts nothing on the screen where such a window was, so its last picture stays until the desktop is painted (tried with the compositor held for 80 ms and for 600 ms). So the desktop never waits for the compositor there. Since pull request 7's third part it does when a window leaves full screen or goes into it and its program says when it has drawn: 5 to 7 ms, 60 at most (30).
- **An edge over the next monitor:** the frame of a full-screen window reaches over its monitor by its border, there as on main. The opening has the frame's own form, so the same points are seen.

In game mode there is nothing else: "off for its whole time" is this rule. Its process sleeps, a game's drawing does not wake it (its Damage is let go too), and what remains is the pictures of the windows behind (they stay redirected, so coming back is one paint).

## 9. The lock screen, the screen saver, sleep
**The rule: from the moment `LOCKED` is set, only windows on the shell's list are painted, and everything else is black.** Today the lock is the order of windows: `signin_show` hides the frames (`wm_hide_all`) and puts `SIGN` on top. The painter does not go by the order: it goes by the list, whatever lies where.

- **The list** (`comp_list`) is made by the shell from its own variables, never from a title or a property, which any program can set: `SIGN`, the other monitors' covers (`MON[k].cov`), and what is over them today: the power dialog (`PWR`), the shutting-down screen (`SHWIN`), the development link's banner and question (`DLBAN`, `DLASK`),
  remote access's marker and question (`RMBAR`, `RMASK`), the indicator (`OWIN`), the visual alert and its caption (`VFW`, `VCWIN`: who cannot hear the lock screen's sounds sees them) and the desktop's own magnifier for as long as the compositor has not taken it over (`MAGW`, which then draws only what is on the list itself: `comp_hid` in `mag_draw`). The compositor's magnifier (26) needs no place on it: it draws the finished picture, which was painted by the list, larger.
  Not the questions about Bluetooth, a file and a new keyboard (`BTQW`, `BFQW`, `USBQW`), which lie under the lock screen today too. A window made anew during the lock is added when it is made, before it is shown (GTK's "realize", looked at only while the compositor is on).
- **Going in:** `signin_show` calls `comp_lock()` as soon as `LOCKED` is set, before it hides or asks anything, and waits for the compositor's answer: the first locked picture is on the screen, **put there at once and not at the next refresh**. It is black until `SIGN` has been drawn (21 ms here; while rudolfd is slow to say who has an account, as long as that), then `SIGN`.
  A picture still waiting for a refresh is taken from the same buffer, and so is the locked one too. One made for another size of the screen, just changed, has a buffer of its own: that is made black before it is let go (`nc_back`; `late165_t.sh` 12), as the magnifier's is (`nc_mag_gone`). **No answer within 500 ms: the compositor is ended** (13) and the lock goes on as on main. So a stuck compositor cannot leave the desktop standing on the screen. (The design said 100 ms. Under heavy load that would have ended a good one; what is waited for is the same.)
- **The back buffer is made black before each locked picture.** Were the X server to refuse a window's picture, what the buffer held from before the lock would stay there otherwise.
- **While locked** nothing is drawn straight (8), no transition runs (`lp_off` says so already), and the pictures held for transitions (15) are let go.
- **What stays on the screen as it is for a moment** (30) does not at the lock: `nc_said` and `nc_freeze` let it go, and the locked picture is the whole screen. The visual alert's ring is drawn while locked too, over everything: it is one colour and shows nothing of what lies there.
- **A window that appears** is not on the list, so it is never painted. It is not even dirt on the picture.
- **Coming out:** `comp_unlock()` comes only from `signin_done`'s accepted sign-in, where `LOCKED = 0` is, and after `SIGN` has been hidden. Nothing in the painter can unlock.
- **The sign-in screen** is the same with nobody signed in: the same list, from `signin_show(0)`.
- **The compositor starting** while locked or signed out (the shell started again): it reads the state before it takes the screen, and its first picture is already kept to the list. **Ending** while locked: X puts back what is mapped, in its order. The frames are unmapped and `SIGN` is on top, so it is main's lock screen, no less and no more. What main's
  lock screen should do better by itself is pull request 1 below, for everyone, with or without the compositor.
- **Sleep:** the computer must not sleep with the desktop's picture on the screen, for that is what it shows first when it wakes. `lock_drawn` draws the lock screen, and `comp_drawn()` after it waits until it is on the screen. After waking (the compositor compares the two clocks, with and without sleep, at its next turn) it paints everything again, still by the list.
- **The screen saver** (`sav_start`: a page of its own in a full-screen window kept on top) is painted, not drawn straight, so that the change from it to the lock is one picture to the next: `sav_stop` closes it and calls `power("lock")` afterwards, which asks rudolfd first, so the desktop might be seen between. **Tried when built, it is not:** the saver's window goes only as X is told the rest, which is after the lock, also when rudolfd takes 0.3 s to answer (45,000 looks). So nothing was made for it (the design had a `comp_hold()`), and `comp165_t.sh`'s check 22 watches it.

## 10. Pictures of the screen
**Whoever reads the root window gets what is on the screen:** the overlay's pixels are the screen's. Seen with `XGetImage` and ImageMagick's `import`; nothing changes for rudolfd's `screenshot` (`rudolf-display --shot`; the framebuffer on the software display), remote access (`rudolf-remote`, `XShmGetImage` of the root), the development link's screenshot, or a call in a Linux app that shares the whole screen.
Locked, all of them get the locked picture.

- **A window shared by itself** (a call in Chromium or Discord): those programs already redirect the window and read its own picture. The two do not disturb each other. Also what is covered is then right.
- **The portal** (`rudolf-portal.c`) offers no ScreenCast or Screenshot today, so there is nothing to keep; were it to, it would read the root.
- **`screen_copy`**, the shell's own, reads the root too, and so can be one refresh behind: a pop-up just closed may still be in it. `pop_gone`'s copies put that right as they do today (0.8 s). It goes in step 5.
- Damage on the root is reported for the overlay's part, so a program that waits for changes sees them once a refresh.

**No picture of a window ever leaves the X server.** The thread asks for no image: it names pixmaps and has the server draw. Nothing is written to a file, the state file for tests has numbers only, and no other program is given a pixmap's name. (Any program allowed on the display could read every window already: that is X, and is not changed.)

## 11. See-through windows, and saying that a compositor is here
A top-level window of 32 bits (an app's menu with a shadow, a notification of a Flatpak app) is painted over what is behind it by its own alpha, as such programs expect. The client inside a frame of ours keeps today's look: its alpha is left out there, as X does.

By custom a compositor owns the selection `_NET_WM_CM_S0`, and programs look at it to choose. **Ours does not own it, and stays so** (decided with pull request 6; the plan had been to own it once the frames were ready). Both ways were built and measured (27):

| | said | not said (chosen) |
|---|---|---|
| Chromium's and Electron's windows (Oracle, Discord) | 32 bits deep | 24, as today |
| one of them full screen, drawing 60 times a second: the X server | **11.6 to 12.7 % of a processor**, and never handed to the screen as it is: the X server copies each picture, as the window is of another kind than the screen | **6.3 to 7.0 %**, nothing in between |
| Chromium's own menus | round, with a shadow | square, as today **and as in Chromium mode** |
| GTK 3's windows with a bar of their own | as today, if GTK's margins (`_GTK_FRAME_EXTENTS`) are not offered; else margins of 23 to 29 points and 32 bits | as today |
| GTK 4's | round corners of their own inside our frame, which have to be filled | as today, with their thick edge, as in Chromium mode |

The plan's item 3 decides it: games and full screen never pay for the compositor, and Oracle's video is what most people have full screen. The look decides the same way: without it everything is as in Chromium mode. No switch of Chromium's was found that keeps its windows at 24 bits (`--window-depth`, `--x11-visual-id` tried).
What is lost: programs that draw round, shadowed pop-ups only when told, and the few that want a compositor to run at all, behave as they do in Chromium mode. The other way is whole and tested on the branch `comp165-announce` (choice 18).

**The frames are of 32 bits where the program's window is** (27): GTK 4 makes such windows whether it is told or not, and so do terminals with a see-through background.

**Somebody else owning the selection when we start:** we do not start, `comp_failed("another compositor is running")`. X refuses the second redirection anyway (`BadAccess`), whichever comes first. **Taken later:** we go on; the other cannot redirect while we do. A program cannot switch our lock's painter off by taking a name.

## 12. The display's authorization
Unchanged. The second connection is made by the same program in its second process, as the same user (`rudolf`), let in by the same `localuser` rule (`rudolf-display --xallow`, #1575's fence beside it). No new program gets the display, no cookie is read, nothing listens. While the magnifier is on, and only then, the compositor has the X server tell it that the pointer has moved or been touched (XInput 2's raw events, 26); it never asks for keys or buttons. The compositor gives no program a power it had not: it answers no message, and reads no property but the size hints of being full screen.

## 13. When it fails
| What | What happens |
|---|---|
| Composite, Damage, Fixes or Shape missing or too old; another compositor, by its name or by what it has redirected; no room for the back buffer | it does not start; nothing was changed; "refused", which counts as no failure |
| No Present | by the clock, 60 a second at most, only while something is due |
| An error on its connection for one window (gone meanwhile) | usual: that window is let go |
| An error for the back buffer or the overlay, or its connection broken | it ends: "error" |
| It hangs (a driver, the X server not answering it) | the kernel's own timer (`cg_woke`, `cg_sleep`) ends it after 5 s; the lock after 500 ms, by the keeper. **Ending needs no help from the process that hangs**, and no other one is touched |
| It is slow: the middle of 15 paints, one in eight looked at (120 in all), over 25 ms | "slow", once. The count begins anew after a lock, a sleep and another size of the screen |
| It crashes, or the graphics driver in it | **it alone.** The desktop, its windows and unsaved work stay; the keeper says so, and CS's switch leaves it off |
| It takes more than 200 MB for itself | "memory" (the windows' pictures are the X server's) |

**The X server undoes everything itself** when the connection ends: the windows are drawn on the screen again, from their pictures, in the same moment for anyone who reads it. Not a black screen: `kill -9` gave every window back. The shell then closes its menus and pop-ups, has its dialogs and notifications made again as today's kind (23), asks the windows to draw (`comp_expose`), and goes on. Off by itself lasts until the setting is
chosen again (CS).

## 14. What each of today's copies becomes
Each stays as it is while the compositor is off or gone. `comp_pop()` chooses, each time before a pop-up is shown. **Built: the first two rows (23), the windows' shadows (24), the overview and the preview's pictures (25), the magnifier (26)**, **LitePoint's lights and Reveal (29)**, and beside them Fade and Zoom, which no copy did (28), **and the alert's four strips (30)**. None is left.

| Today | With the compositor |
|---|---|
| `screen_copy` under the start menu (`MBG`), menus (`CMBG`), pop-ups (`FLBG`), dialogs (`DGBG`, `PWRBG`), Alt+Tab (`ABG`), indicator (`OBG`), preview (`WSP.bg`) | the window is of 32 bits and draws only itself; what is behind is behind, and moves. `pop_gone` and `STALE` have nothing to do |
| `toast_live` 20 times a second, `comp_behind`, `comp_behind_or_above`, `comp_release` for toasts | none; no timer; a toast is painted when it changes |
| `ov_grab`, `ov_live` 25 times a second on the shell's thread (25 to 43 ms each) | the painter draws the windows small, from their pictures, at the places `ov_layout` gives; the shell draws the shade and rings once. The same for the workspace preview |
| `mag_draw`, `mag_tick` 20 times a second | the painter draws the finished picture larger round the pointer, each refresh while it moves |
| `frames_shadow`: every window's shadow drawn into the wallpaper's window, the desktop drawn again for each move (`desk_shadows`) | the painter, under each window, from one blurred corner and edge kept for each size of blur. Shadows fall on other windows too, as the page's do. A dragged window no longer draws the desktop. The corners are cut there too (24) |
| `frame_shape` during a transition, `lp_expose` after it | a clip in the painter; X's shape is not touched, so no program misses its drawing |
| The lines and points of light, their dark mixing (`lp_line_put`, `lp_point_put`), the alert's four strips | drawn by the painter with their real brightness, as `litepoint60.js` does; no windows |
| `comp_ref`, `xc_ok`'s automatic redirection | for the compositor being off only |

## 15. What Fade, Zoom and shadows need
**Built for Fade and Zoom (28), and for LitePoint and Reveal (29), as this section says**, but for one thing: a window that is maximized or restored is given its new size when the transition begins, not in its middle.

- **A window drawn other than it is:** each has, for the painter, a part to show, a size and point to grow from, an opacity. `tr_scene` (`litepoint.h`) gives them from the same numbers as `fadeSceneRaw` and `zoomSceneRaw` in `litepoint60.js` (opacity `op`, scale `zoom`, point `at`), asked by the painter at each frame's own time. So a transition is no longer drawn by a 16 ms timer on the shell's thread (`lp_tick`) and does not stop when a page loads.
- **A window that has gone** (closing, minimizing) or changed size (maximizing cross-fades the old and the new): its last picture held until the transition ends. `lp_gone` and `lp_min` already come before the frame is unmapped or destroyed: the painter names the picture there. **Held at most the transition's length and 500 ms in any case, let go at once by a lock,** in the X server only.
- **Shadows:** the page's (`0 10px 28px rgba(0,0,0,.28)` for windows, the menus' and pop-ups' own), blurred once with `a8_blur` and stretched in nine parts.
- **The measure is Chromium's pictures** (Freebuff's recordings, `fb165-comp-pictures`): each moment under the 2 % of `same_t.js`; Native's side is changed until it is, never the limit or the reference.
- `S.rmotion` (Reduce motion) and None draw nothing, as now.

## 16. Threats and the answer to each
| Threat | Answer |
|---|---|
| A program covers the lock screen, or shows through it, by a window of its own | only the shell's list is painted (9); tested with override-redirect, ordinary, full-screen, 32-bit and shaped windows, before, during and after the lock |
| A program names its window as the shell's | the list is of window numbers from the shell's own variables; a number cannot be taken over while the shell's window lives, and one that is destroyed leaves the list at that event |
| The desktop seen for a moment at the lock, at waking, or when the compositor starts, ends or changes to a game | the lock waits for the finished picture; the switches are made with the server held (8); each is tested by a client reading the screen without a pause, over 10,000 times |
| The compositor is made to fail in order to show what is locked | its end leaves main's lock screen, with every frame unmapped, as pull request 1 makes it |
| A program floods it (thousands of windows, damage, endless resizing) | at most one paint a refresh; what is wholly covered is not painted; however many windows there are, what is seen of the desktop's own lock screen does not depend on them. It takes a processor at worst, as such a program can today |
| A window of absurd size | X limits a window's picture to 32767 a side and refuses what it has no room for: that window is black, the rest goes on |
| Pictures of windows leaked | never read, never written, never named to another program (10) |
| A wider way to the display | none (12) |
| A bug in it writes over memory | its own, in its own process; what it shares with the desktop is one page the desktop only reads a number of. One file, no text or file parsed: only X's answers, each counted. Built without a warning; its tests run once with AddressSanitizer |
| A program makes up the X server's events (the lock screen's window has gone, is elsewhere) | passed over (3) |
| The driver (OpenGL) fails | in the compositor's process alone; only drivers checked on real hardware (`gfx-checked`), and CS's switch turns it off after one such start |

## 17. The pull requests, in order
Each fit for a release with the compositor off, and **with it off measured to be the same as main**: X's requests counted by a proxy, threads, wake-ups and memory. Each asks for a fresh Claude session's review, the lock and the authorization first.

1. **The lock screen by itself** (19), without a compositor. **Built** (`comp165-lock`, `lock165_t.sh`). *Tests:* each thing it mends, shown to fail before it; the lock's and the saver's present tests.
2. **The core:** the process, the order, the painting, the lock's list, ending by itself. Full-screen windows painted like any other. **Built** (`comp165-core`, `comp165_t.sh`, 27 checks; the numbers are in 21). `COMP_CORE` stayed 0 with it:
   no build had it. It became 1 (there, off, with the row in Settings) with pull request 3, so that nobody could turn it on before games are left alone by it.
   *Tests* (`comp165_t.sh`, in a workflow): the screen the same with and without, pixel for pixel, with menus, toasts, overview, magnifier, Wine-like and 32-bit pop-ups; every threat of 16 that names the lock; stuck, killed, refused, another compositor, no Present; nothing painted in 10 s of nothing; a covered window's changes not painted; the shell held 500 ms while a window scrolls; memory with five windows;
   with it off: nothing. `same_t.sh` whole, `wsbeh`, `titlebeh`, `csd161`, `native59`, `oracle_native`, `monbeh`, `trans163`, `savbeh`, with it on and off.
3. **Full screen, game mode, monitors, sizes.** **Built** (`comp165-full`, `comp165full_t.sh`, 19 checks, `comp165_q.py` in QEMU; the numbers are in 22). `COMP_CORE` is 1 with it. *Tests:* X's own answer that the window is not redirected; the switch without another picture; a toast over it without a switch; two monitors under Xorg's dummy driver, one full screen; plugged in, out, resized while painting; the lock from a full-screen game. In QEMU with the newest beta: `comp164_q.py`'s measures with this instead of the prototype.
4. **OpenGL** (EGL on this thread, the windows' pictures as textures), for the drivers on a list, else and under `RUDOLF_NO_GL` as in 2. Only if it gains on the owner's computers: with two or three buffers of its own, 8 to 16 MB more, it is near the budget. *Tests:* 2's and 3's with Mesa's software driver; a lost context; a driver not on the list.
5. **The copies replaced** (14), one kind a pull request: pop-ups and toasts (**built**, `comp165-popups`, `comp165pop_t.sh`, 14 checks; 23); shadows (**built**, `comp165-shadows`, `comp165shadow_t.sh`, 16 checks; 24); the overview and preview (**built**, `comp165-overview`, `comp165ov_t.sh`, 18 checks; 25); the magnifier (**built**, `comp165-magnifier`, `comp165mag_t.sh`, 17 checks; 26). *Tests:* `same_t.sh`'s cases for each; what is behind moving under an open menu; two menus one after the other without a wrong picture between.
6. **Frames of 32 bits, and whether to say that a compositor is here** (11). **Built** (`comp165-deep`, `comp165deep_t.sh`, 14 checks; 27): the frames; it is not said. *Tests:* one picture and not two, the same screen as without, full screen, the lock, memory with five such windows, GTK 3, GTK 4 and Chromium themselves; `csd161`, `oracle_native`.
7. **Fade, Zoom, the lights** (15). **The first part built** (`comp165-fade`, `comp165tr_t.sh`, 16 checks; 28): Fade and Zoom of windows and menus. **The second part built** (`comp165-lights`, `comp165lp_t.sh`, 16 checks; 29): LitePoint's lights and Reveal, against Chromium's pictures; `trans163_t.js` N2 and N3 count again in `comp165-check.yml` (21). **The third part built** (`comp165-hold`, `comp165hold_t.sh`, 17 checks; 30): a monitor whose window goes into or out of full screen stays as it is until the program has drawn, a pop-up until the late next one is there, and the alert's ring. With it pull request 7 is done. What Settings says of Fade and Zoom is "with the desktop's compositor" since the first part.
8. **On by default:** a pull request of its own, last, for the owner after trying it.

Task CS's switch and its row in Settings go beside 2 and 3; Part 6 item 2 (LC) after 3.

## 18. Choices for the owner to overrule
1. **A process of its own** rather than the shell's thread (1): the owner's answer, 2026-12-27.
2. **Compositing does not follow the X order while locked**, so nothing but the shell's list is seen, whatever a program does. It is stricter than main and than X's habit.
3. **It is not announced to programs** (11). Custom says it should be. Until pull request 6 the reason was memory and the look of Linux apps; since then it is choice 18.
4. **A small window of ours over a game** leaves the game drawn straight, without a shadow round the small window there.
5. **A computer with less than 6 GB and a screen that needs more than 120 MB** of pictures goes without. The other way: allow it and let the budget go.
6. **Covered windows keep their pictures** (7).
7. **Too slow** (25 ms in the middle) turns it off by itself. The other way: say so and leave it on.
8. **Pull request 1 first**, before any compositor, since it mends main.
9. **`COMP_CORE` 1 with pull request 3** (17): from then on the row "Use the desktop's compositor" is in Settings › Display on Native, off. The other way: 0 until the compositor draws what people would turn it on for (Fade, Zoom, shadows: pull requests 5 and 7).
10. **A notification over a game leaves the game drawn straight** with up to a quarter of the monitor covered so (8); the other way: painted while anything at all is over it.
11. **Locked, the screen is black until the lock screen is drawn** (9), rather than the windows staying until then as on main: 21 ms here.
12. **When the compositor ends, an open menu or pop-up closes** (23), as if one had pressed beside it; dialogs and notifications come again. The other way: all of them made again, which for a menu means a moment without it and then the same menu.
13. **One pop-up for another: the whole screen waits for both** (23), at most 150 ms and 17 on average here, so that there is no picture with neither; after that only the two places wait, a second at most (30). The other way: everything else goes on, and a gap of a refresh or two is seen in about half of the changes.
14. **A shadow stays on its own monitor** (24), as without the compositor. The other way: it falls over the edge onto the next one, which for a maximized window is a dark strip there.
15. **A workspace's preview shows its windows as they are now** (25), a video in one goes on; without the compositor, and in Chromium mode, it is a picture that is made anew every 1.5 s or stays as it was when it opened. The other way: painted every 1.5 s, for a few points of it.
16. **The magnifier stays on the first monitor** (26), as without the compositor; with the pointer on another one it shows the side that is next to it. The other way: each monitor is magnified round the pointer's place nearest to it.
17. **While magnified, a paint that takes long does not count as too slow** (13, 26): without a graphics card the larger picture takes the X server several times as long, and the desktop's own magnifier would take longer still. The other way: the compositor turns itself off there.
18. **Programs are not told that a compositor is here** (11, 27), so that full-screen video in Oracle and in Electron apps costs nothing more, and everything looks as in Chromium mode. The other way: Chromium programs' own menus get round corners and a shadow, and their full-screen windows cost the X server nearly twice as much; whole and tested on the branch `comp165-announce`.
19. **Nothing is seen through a program's own window** (27), a terminal's with a see-through background neither: as without the compositor, and as in Chromium mode, it is dark there. The other way: the desktop shows through it, at the cost of painting what is behind.
20. **Zoom's letters are the picture's, made smaller** (28), not drawn anew at each size as Chromium does: for some moments of a menu's 160 ms, 2 to 4.6 % of its points differ from Chromium's by more than the comparison allows. The other way: the desktop draws its menus again for each picture, 10 times in 160 ms, and a page held up holds them up.
21. **From the start menu, Zoom grows a window out of the desktop's top left corner** (28), as Chromium mode does: there the menu is hidden before the page asks where the item is. It looks like a fault of the page's; were it mended there, one line here follows (`menu_click`).
22. **LitePoint's light ends at the taskbar** (29), as in Chromium mode, where its layer is the desktop beside the taskbar: the point of a window that is minimized is not seen on the taskbar any more, and the button lights up. Without the compositor it goes on into the button. The other way: one line (`lp_desk`).
23. **Into and out of full screen the old picture stays until the program has drawn** (30), 300 ms at most, as in Chromium mode, where the page changes in one. The other way: the desktop is back at once, with a piece of the full-screen picture in the window for 3 to 9 refreshes, and on the way in the screen is white and then black.
24. **The alert's ring fades for 0.7 s over the lock screen too, and over a game is solid for 0.35 s as before** (30), so that the game goes on being drawn straight. The other way: the same fade there, and the game painted for so long.

## 19. Found on main on the way
Reading and measuring the lock screen for this showed a few things to mend on the native desktop as it is, with no compositor in it. **Mended by pull request 1** (`comp165-lock`), in `rudolf-native.c` alone; the numbers are from Xvfb, Xorg's dummy driver and the stand-in rudolfd:

| On main | Now |
|---|---|
| A window that opened while locked was given the keyboard (`wm_manage`, `wm_focus`): the password typed at the lock screen went to it, every letter. Seen for 22 to 63 ms. The sign-in screen the same | `lock_on()`: made out of sight, as `wm_hide_all` leaves the others, never seen (200,000 looks); no keyboard; in front once unlocked |
| A menu's kind of window (override-redirect) lay over the lock screen as long as it was there, and could take the keyboard | under it 3 to 4 ms after it comes (`lock_under`), each time it raises itself; the keyboard taken back (`lock_focus_now`). That it is not seen for even one frame needs the compositor (9) |
| A page's dialog went full screen while locked, and took the keyboard | waits for the unlock (`mlate`) |
| Asleep with the desktop's picture (or the power dialog's) on the screen | `lock_drawn`: the lock screen drawn before sleep is asked for |
| Another monitor covered by `mon_cover_tick`, up to half a second late (362 and 393 ms) | with the lock screen (0 ms) |
| The lock screen had the keyboard 1 to 8 ms after it was on the screen: a letter typed at once could be lost | in the same moment (`XSetInputFocus` before it is drawn) |
| The desktop started again showed the windows until its sign-in screen was there | none until the session is known (`LOCK_WAIT`). If the desktop ends by a fault while locked, X still shows the windows until it is back: only a program of its own could cover that |

Once a compositor is there: `lock_on()` is what `comp_lock` asks, and `lock_own()` has the start of its list (9).

## 20. What is not known yet
Everything above is from Xvfb, Xorg's dummy driver and QEMU: **no graphics card has been part of it**. Open until the owner's computers (the ThinkPad, the Dell, the HP desktop):
- tearing, the real delay, and whether the driver goes on flipping a full-screen game's frames;
- the processor and the battery with a video, and scrolling, on the card (glamor does Render's work there, not the processor);
- waking from sleep: whether every driver keeps the pictures (NVIDIA's own is known for not always keeping them), and what the first moment shows;
- the pace with two monitors of different rates;
- Oracle in Rudolf's Chromium and Wine's programs over it, beyond what the tests' stand-ins show.

## 21. The core as it was built (2026-12-27)
Xvfb, 1920x1080, two processors, no graphics card; `comp165_t.sh` unless said otherwise.

| | without it (main) | with it |
|---|---|---|
| idle, five maximized windows, 8 s five times | X server 0 to 0.1 % of a processor | 0 to 0.1 %, its own 0; at most one paint; woken 3 or 4 times in 10 s (the clock) |
| a scroll of 800x500 over them, 60 a second | X server 1.0 to 1.5 % | X server 3.5 to 4.5 %, its own 0.5 to 0.75 % |
| a video of 640x360, 30 a second | X server 0.5 to 0.6 % | X server 1.6 to 1.9 %, its own 0.25 to 0.4 % |
| memory, five maximized windows (five times) | | the X server 45 to 53 MB more (budget 60); its own 0.3 MB, its keeper 0.2 |
| a click on an icon, seen after (the middle of 60) | 8.3 ms | 26.8 ms |
| a letter in Notepad | 5.1 | 21.8 |
| the Start menu | 36.9 | 62.0 |
| the desktop behind a dragged window | 3.9 | 16.5 |
| the lock: from the last look at the desktop to the lock screen | | black for 21 to 29 ms |

- **The delay is the core's price today**, and is not paid by anybody while it is off. Painting shortly before the refresh, with all that came by then in one paint, takes the second refresh away: Part 6 item 2 (LC), after pull request 3. It should be in before the compositor is on by default.
- **With `COMP_CORE` 0** rudolf-native is byte for byte the program main builds (compared). With 1 and the account's setting off: the keeper alone, 0.2 MB of its own, asleep; no request to the X server, no thread, nothing woken.
- **The same screen:** 0 points differ with windows, a menu, a pop-up, the overview and the magnifier.
- **The desktop's own tests with it on**, the same as without: titlebeh 16/16, wsbeh 11/11, savbeh 7/7, toastbeh 9/9, flybeh 23/23, qsbeh 22/22, keybeh 21/21, tbbeh 22/22, wgbeh 19/19, csd161 56/56, oracle_native 60/60, monbeh 31/31 (two monitors), native59 80 of 81 (70 fails without it too).
  `same_t`: a quarter of it whole (85 of 89) and 35 cases picked from the rest; each that failed fails without it too, or passed when run again: `toast-btn` is a race in the test itself (both desktops ask for the one event; without the compositor it failed 3 times of 3), and spoils the cases after it.
  Freebuff's `comppics165_t.js` (a2, a3, c): shadows and see-through at rest, Print Screen and the lock screen pass; what is to follow behind an open menu, and two pop-ups one after the other, still fail as they do today: they wait for pull request 5. Full screen was not reached here (no video codec).
- **Transitions are a little less even with it, now and then** (`trans163_t.js`: 5/5 here every time, but N3 failed once on GitHub). The desktop's timer steps a transition every 16 ms and the compositor paints every 16.7, so sometimes two steps come in one picture: the biggest change in one picture was
  0.51 of the window's box at most in four runs here (0.44 without it) and 0.67 on GitHub, where the test allows 0.6. Since pull request 7's second part the compositor draws them at each picture's own time, and N2 and N3 count in `comp165-check.yml` as everywhere (until then it only reported them). The limit is not changed, and the program as it ships is held to it as before (`trans163-check.yml`).
- **The lock:** `lock165_t.sh` 21/21 with no window seen for even one look (without a compositor a menu's kind of window is there for 3 to 4 ms).
- **AddressSanitizer:** `comp165_t.sh` through a build with it: nothing reported.
- **Not done here:** QEMU with a release's own X server (pull request 3), a graphics card (20).

## 22. Full-screen windows as they were built (2026-12-28)
Xvfb, 1920x1080, two processors, no graphics card, `comp165full_t.sh` unless said otherwise. QEMU: the newest beta (r2026122815) with an emulated processor, 1280x800, `comp165_q.py`; there everything takes many times as long, so its shares of a processor say only how the two ways compare.

| A window that fills the screen and draws itself 60 times a second | the X server's share of a processor (8 s, three times) | the compositor's |
|---|---|---|
| no compositor | 4.6 to 6.6 % | |
| **with it, drawn straight** | **5.9 to 7.1 %** | **0; woken twice in 5 s, no paint** |
| with it, painted (as without this pull request) | 15.8 to 21.5 % | 0.6 % |

- **The same screen:** 0 points differ between with and without, with the full-screen window there, with one on the first of two monitors, and after it has gone.
- **The switches:** a menu's kind of window six times over a full-screen one: twelve switches and nothing seen but the window's own picture, in 50,000 to 74,000 looks at the screen, although what X puts there first is another colour. Closing: the desktop is there as soon as without the compositor.
- **Two monitors** (Xorg's dummy driver): one full screen while the other is painted 60 times a second; both full screen, no paint; the second taken away and brought back; the screen made larger: the full-screen window drawn straight all along.
- **The compositor in the build and off** (`COMP_CORE` 1, as it ships), against main, three starts each: 36 requests to the X server in 20 idle seconds (main 36 to 54) and 258 to 264 for a full-screen window in, out, in and gone (main 259 to 263), 17 threads both, woken as often. The keeper alone is there besides: 0.2 MB of its own, woken not once.
- **rudolf-settings with the row** is 1,150,536 bytes of the 1,153,433 the release allows it, 2,897 left (1,134,216 without): it grows by 4 KB at a time, so the next thing added to Settings may not fit.
- **In QEMU**, on the release's own X server (modesetting): started, looked at and right; five apps; the same screen with it as after it was ended (0.00 % of the points); a full-screen window drawn straight, no paint in 8 s; the Start menu over it; the lock from it (7,000 looks) and back.
  With it and without it: scrolling 33 and 23 % of the emulated processor for the X server, the compositor 6; a video 29 and 16, and 11; a letter on the screen after 5.5 and 1.7 ms (the middle one). GitHub's runs of `comp165-check.yml` have a real processor's numbers.
- **OpenGL:** `glxgears` in a window and full screen (Mesa's software driver): it goes on moving in both, full screen drawn straight.
- **The desktop's own tests with it on:** titlebeh 16/16, wsbeh 11/11, trans163 5/5, savbeh 7/7, toastbeh 9/9, monbeh whole (two monitors), csd161 56/56, same_t (23 comparisons of nine parts), native59 81/81, lock165 21/21, comp165 27/27; `comppics165_t.js` part c passes but for full screen, which was not reached here (no video codec), as without it.
- **AddressSanitizer:** `comp165full_t.sh` through a build with it: nothing reported.
- **Not known** (20): whether a graphics driver flips a game's frames again after a switch, and how a switch looks on a real screen.

## 23. The pop-ups as they were built (2026-12-29)
The start menu, right-click menus, the taskbar's pop-ups, notifications, the dialogs (a name, Open with, Power), the indicator, Alt+Tab and a workspace's preview: `MENU`, `CMWIN`, `FLWIN`, `TWIN`, `DGWIN`, `PWR`, `OWIN`, `AWIN`, `WSP.win`.

- **Which kind a pop-up is** is asked each time before it is shown (`pop_bg` in rudolf-native.c, `comp_pop` in native-comp.inc). With the compositor: a window of 32 bits, no copy of the screen, and its drawing is the same code as before, which leaves out the copy when there is none. Without: as on main.
  GTK makes the X window anew when the kind changes. For notifications the 20 looks a second at what is behind are gone, and the windows behind are no longer redirected a second time.
- **One for another** (`comp_swap`, `nc_held`): when a pop-up goes or is about to come, the desktop says so on the shared page, and takes it back once its turn has ended and what is there now has drawn itself. Until then the compositor paints nothing, for at most 150 ms, and never while locked.
  On a busy computer the next click may come within that time: it begins the wait anew, twice as long in all at most (with 100 ms and one wait a gap was seen in about one test in two while a recorder started). It costs no wake-up at other times.
  Once told, it asks the X server for everything said so far before it paints: that the new one has drawn may still be on its way. For the tests its state counts the changes that took too long (`late`) and the paints made while a window shown had not drawn (`empty`).
- **A see-through window shown again is not painted until it has drawn** (`blank`), a program's too: the X server begins its picture with what the screen shows there, which was the menu before it.
- **Over a game** a notification and the indicator stay as they were: the game is drawn straight there (8), so there is nothing to mix them with.
- **A menu's shadow takes no press** when it is see-through: a right click just beside a menu opens the next one there, as on the page. Without the compositor it closes the menu, as on main.
- **When the compositor ends or is turned off** (`comp_pops_end`): a see-through window drawn by the X server would be black around itself. Menus, pop-ups, Alt+Tab, the preview and the indicator close; a dialog, with what was typed in it, and the notifications come again after 150 ms over a copy, once the windows under them have drawn.
- **The lock's list and rule are not changed** (9). `PWR` may be see-through over the lock screen; what shows through is the lock screen, painted by the same list.

Xvfb, 1920x1080, two processors, no graphics card; medians, `latprobe.c`, twice 80:

| | without the compositor | with it, before | with it now |
|---|---|---|---|
| the Start menu on the screen after its key | 11.3 ms | 39.1 and 40.1 ms | **26.5 and 28.0** |
| the volume's pop-up after its click | 10.4 | 38.7 and 40.1 | **26.4 and 27.0** |
| a notification that stays: the desktop's own process, the X server | 4 %, 2.5 % of a processor | 4.5 %, 3.5 % | **0.5 %, 0** |

- **One for another:** the volume's pop-up for the calendar and back 40 times, and a menu for one beside it 40 times: never both or neither (74,000 to 148,000 looks at the screen); another window that draws itself 60 times a second stood still for 34 ms at the longest. Without the waiting: a gap in about half of 240 changes.
- **The same look:** no point differs by more than 3 of 255 between the two ways in any of the eight kinds tried; a dialog's shadow by up to 4, since it is laid in eight faint layers over a dimmed screen, all rounded the same way (the shadows are drawn anew in the next part).
- **Against Chromium** (`comppics165_t.js`, COMP165=1, 1920x1080): what is behind a menu, the Start menu, a pop-up and a notification after it was moved: 0.03, 0.75, 0.33 and 0.89 % (a menu 31 % and a pop-up 12 % before); volume, network, calendar one after the other, and two menus: every frame right. The limit is 2 %.
- **With `COMP_CORE` 1 and off,** against main: the same requests to the X server for each kind of pop-up opened and closed (a menu 350, the Start menu 462, Power 351, a dialog 486 and 232), 184 or 185 in 20 idle seconds, as many threads, woken as often.
- **Was open until pull request 7's third part (30):** when a video left full screen, the desktop was back at once and the window showed its old picture for 6 to 9 refreshes, until its page had drawn. `comppics165_t.js` c/fullscreen is demanded with it on now.
- **Found on main on the way, not mended here:** with a right-click menu or a pop-up of the taskbar open, Super+L does not lock the native desktop: the menu closes, the pop-up stays, and the screen is not locked.

## 24. The shadows and round corners as they were built (2026-12-29)
Without the compositor the desktop draws the windows' shadows into its own picture (`frames_shadow`), so they fall on the wallpaper and never on another window, the desktop is drawn again for every step of a drag, and the frames are square, with white points at each corner. (With the compositor as it was before this, a dragged window's shadow stayed where it had been until it was let go.) With it all of that is the compositor's now:

- **Which windows:** the desktop says it (`comp_shades`, asked in `desk_shadows` and `frames_redraw`): the frames of all its windows but a full-screen one's, a dialog of another window without a shadow, as today; each with its monitor; and how they look: the corner's radius, the blur, the edge's width and colour.
  It is said again only when it differs. Whether such a window is there, where, and whole or only in part, the compositor knows from X: one that shows only a part of itself (a transition, `frame_shape`) has neither shadow nor round corners, as in Chromium mode.
- **The shadow** is made with the desktop's own code (`a8_blur`; `0 10px 28px rgba(0,0,0,.28)`), once and small: the four corners and one line of each side, which is drawn as long as the window needs. A window smaller than that gets one of its own size. At most four such pictures are kept, 64 KB each at 100 %.
  It is painted right under its window, over all that lies lower, and only where something changed.
- **The corners:** the window's picture within a circle, then the window's edge round it, since a program's own window is square and lies over the edge at the bottom. X's shape is not used, so the grips at the corners are where they were.
  What is behind a corner counts as seen: a window there that draws itself is painted, a few points of it.
- **The desktop** leaves its shadows out from the start of the compositor on and draws them again when it ends. In the moment between, at a start or an end, there may be none.
- **The magnifier** shows both, since it is this picture made larger (26).
- **While locked** nothing of it is painted: the lock's rule and list are not changed (9), and the frames are not on the list.
- **On the edge of a monitor** a shadow ends, as without the compositor.

Xvfb, 1920x1080, two processors, no graphics card:

| | with the compositor, before | with it now |
|---|---|---|
| against Chromium (`comppics165_t.js`): a window's shadow on another window | 1.92 % | **0.70 %** |
| the same on the wallpaper | 0.74 | 0.73 |
| two windows left alone, 8 s three times: the X server, the desktop, the compositor | 0 to 0.1 % of a processor, 0.2 to 0.4, 0 | 0, 0.2 to 0.4, 0 |
| a window dragged over another, 70 steps a second, three times (without the compositor: 5 and 78 %) | 6.3 to 7.0 %, 1.0 to 1.2, 0.7 to 0.9 | 9.3 to 11.0, 0.9 to 1.1, 1.0 to 1.4 |
| a window of 640x360 that draws itself 60 times a second | 3.1 to 3.5, 0.2 to 0.4, 0.75 | 3.4 to 3.8, 0.2 to 0.5, 0.6 to 0.9 |

- **The same screen** (`comp165_t.sh`, `comp165pop_t.sh`): with the compositor and without it no point differs but the corners' and those where a shadow falls on another window; where shadows lie on the desktop a colour is 1 of 255 off at most. `fixtures/compsame.py` leaves out just those points, and `comp165shadow_t.sh` looks at them.
- **Off** (`COMP_CORE` 1, as it ships), against main, four and five starts: the same requests to the X server (184 in 20 idle seconds, 276 or 277 with the clock's minute in them; 199 for a window that opens, 44 moved), 17 threads both, 72 to 74 MB both. With `COMP_CORE` 0 rudolf-native is byte for byte main's.
- **The desktop's own tests with it on:** titlebeh 16/16, wsbeh 11/11, trans163 5/5, savbeh 7/7, toastbeh 9/9, flybeh 23/23, qsbeh 22/22, keybeh 21/21, tbbeh 22/22, monbeh whole (two monitors), oracle_native 60/60, native59 81/81, csd161 56/56 (its check 8 looked at a corner's point, which now shows what is behind),
  lock165 22/22, comp165 27/27, comp165full 19/19, comp165pop 14/14, same_t 29 of 29 comparisons; `comp165shadow_t.sh` through AddressSanitizer: nothing reported.
- **Not known** (20): how it looks and what it costs on a graphics card.

## 25. The overview and a workspace's preview as they were built (2026-12-30)
Without the compositor the desktop draws Super+Tab's overview itself, 25 times a second for as long as it is open, whether anything changes or not, and a workspace's preview every 1.5 s, each window from its picture (`ov_grab`, `ov_live`, `ws_prev_pic`). With it:

- **Drawn once, with a hole for each window.** `OVWIN` and `WSP.win` are 32-bit windows (`pop_live`, over `comp_pop`). The desktop draws all but the windows' pictures: its own copy of the desktop, the shade, the shadows and rings; in the preview the box, the wallpaper, the title bars. Where a window's picture belongs it leaves a hole with the window's round corners.
  It says which window is behind which hole, where and how small (`comp_thumbs`, on the shared page). No timer runs. The overview is drawn again only where the desktop under it is (`ov_desk_drawn`: a clock on it, another background).
- **The compositor paints the pictures right behind that window** (`nc_paint_thumbs`): from the same pictures of the windows it has anyway, so nothing is redirected a second time. What changes in a window is painted in its small picture at the next refresh, that part alone (`nc_dirt_thumbs`), also when the window itself is hidden.
  The round corners are the hole's, so nothing is cut twice; only in the preview, where one window lies over another, is its corner cut there too.
- **Made small well:** under a half of its size a picture is halved until it is not, and up to three quarters it is mixed from four looks. The X server's own way takes at most four points of the window for one of the picture and leaves the others out. All of it is XRender's plain mixing, which a graphics card does; the halves are kept only while one of the two is open.
- **The overview hides what is under it** (`solid`): the windows there are not painted, only their small pictures.
- **A window that closes meanwhile** leaves a white place, as without the compositor. One brought to the front meanwhile (the next one, when the one in front closes) stays under the overview: on main it came over it, with and without the compositor (`ov_raise`; found with the test).
- **The compositor ends or is turned off** (`ov_plain`; until 26 also when the magnifier came): the desktop draws the overview itself from then on, as without it, and the overview stays open. A preview closes when the compositor ends, as the menus do.
- **While locked** neither is on the list, `nc_thumbs` has nothing to say, and both close as it locks, as before. The lock's rule and list are not changed (9).

Xvfb, 1920x1080, two processors, no graphics card; in thousandths of one processor, 8 s, three times each:

| | without the compositor | with it, before | with it now |
|---|---|---|---|
| the overview of three windows, nothing changes: the desktop; the X server; the compositor | 682 to 706; 107 to 132; - | 668 to 691; 140 to 163; 2 | **1 to 3; 0 to 1; 0** |
| the same with a fourth of 640x360 that draws itself 60 times a second | 797 to 815; 95 to 106; - | 826 to 832; 177 to 188; 5 | **2; 7 to 10; 5 to 6** |
| the preview with that window in it (before: every 1.5 s; now: every refresh) | 12 to 15; 3 to 5; - | 15 to 17; 12; 5 to 7 | 10 to 11; 25; 6 to 8 |
| the windows' pictures in the overview, after it is there (16 times) | 216 to 233 ms, white until then | 251 to 284 ms | **with it, in the same picture** |

- **Memory:** while the overview is open 8 MB more in the X server and in the desktop each (most likely one copy that they share), given back with the next pop-up; before, 19 MB each (21 without the compositor).
- **The same look:** against Chromium the overview differs by 0.22 %, as on main and as without the compositor (`same_t.js`); `ws163_t.js` 66 of 66. The three windows' overview differs from the one without the compositor by 0.6 of 255 on average on a pattern of thin lines, and is the same every time; what is painted bit by bit is what painting all of it gives (3 of 255 at most).
- **Off** (`COMP_CORE` 1, as it ships), against main: the same requests to the X server in 15 idle seconds (254 and 255; 255 and 255), for a window that opens (205; 205 and 211), the preview (619 and 627; 622 and 614), the overview opened and closed (192; 198), a menu (146 and 148; 140), 17 threads (one start of main's 20), woken as often.
  In one start of three with this and none of three with main 347 to 352 requests were counted in those 15 s, from its beginning to its end; not seen again and not explained.
- **The desktop's own tests with it on:** wsbeh 11/11, keybeh 21/21 (it opens the overview and picks a window), titlebeh 16/16, toastbeh 9/9, ws163 66/66, monbeh 31 (two monitors) as on main, same_t 15 of 15 comparisons, comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, lock165 without a failure;
  `comp165ov_t.sh` through AddressSanitizer 18/18, nothing reported. `same_t.js` overview-live does not hold on the machine this was written on, on main neither (its video does not play there): it is in `comp165-check.yml`.
- **Not known** (20): how it looks and what it costs on a graphics card.

## 26. The magnifier as it was built (2026-12-30)
Without the compositor the desktop draws the whole screen again 20 times a second for as long as the magnifier is on, each window from its picture, in a window over all the others (`mag_draw`, `mag_tick`, `MAGW`), whether anything changes or not. With it:

- **The finished picture, made larger.** The desktop says how many times and on which part of the screen (`comp_magnify`, on the shared page), and that is all it does: no window, no timer. The compositor paints the screen as ever, into its back buffer, and draws that larger into a second picture (`MPIX`), which is what goes to the screen (`nc_mag_paint`).
  What is under the pointer stays under it, so a click goes where it went. Everything is in it by itself: shadows, round corners, menus, the overview, a preview, windows that are not square and see-through ones (the desktop's own magnifier shows those black beside their shape). They are no longer drawn by the desktop while it is on (`ov_plain` is only for the compositor's end now).
- **Only what is seen.** Magnified twice, a quarter of the screen is seen. What changes elsewhere is remembered and not painted (`NLEFT`, `nc_mag_split`) until the pointer brings it into view. What changes in view is painted, and made larger, at its place alone.
- **The pointer** is followed at each refresh in which it has moved, not 20 times a second. The X server says so wherever the pointer is (XInput 2's raw events: that it moved or was touched, never a key or a button). A mouse says it up to a thousand times a second: the compositor asks once, is told once, and asks again when it has painted (`nc_follow`), so it is woken once a refresh at most.
  Where the pointer is it asks before each paint. A program that sets the pointer elsewhere by itself (`XWarpPointer`) is not told of by X: the magnifier follows at the next paint or movement.
- **A full-screen window** is painted while the magnifier is on, and drawn straight again after it (`nc_fits`). A notification over a game is see-through then.
- **It comes and goes with the compositor.** If that ends or is turned off, the desktop's own magnifier is there at once (`mag_self`, from `comp_pops_end`); when it has the screen, the desktop's own hands over at its next look, in one picture (`mag_tick`).
- **While locked** the rule is the same (9): the picture that is made larger was painted by the list alone. At the lock both pictures are painted whole, at once. Should the magnifier have been turned off in that same moment, its last picture may still be waiting for a refresh: it is given the locked screen too (`nc_whole`), and it is black before it is let go (`nc_mag_gone`).
- **Without the compositor** (mended after it): the desktop's own magnifier lies over the lock screen, and came there with its last picture of the desktop, for up to 50 ms. `lock_drawn` draws it too now (`comp165mag_t.sh` 18).
- **Mended with it, also without the compositor:** another zoom chosen in Settings while the magnifier is on was taken only after turning it off and on (`a11y_apply`). In Chromium mode it counts at once.

Xvfb, 1920x1080, two processors, no graphics card, magnified twice, three windows; in thousandths of one processor, three times each:

| | without the compositor | with it, before | with it now |
|---|---|---|---|
| nothing changes, 8 s: the X server; the desktop; the compositor | 577 to 594; 29 to 32; - | 922 to 935; 38 to 42; 3 to 4 | **0 to 1; 4; 0** |
| the pointer moves about 460 times a second | 682 to 692; 42 to 44; - | 949 to 951; 36 to 43; 3 | 405 to 422; 33 to 36; 14 to 16 |
| ...and is followed so many times a second | 20 at most | 18 | **60** |
| a window of 640x360 that draws itself 60 times a second | 644 to 735; 28 to 31; - | 945 to 953; 33 to 34; 7 to 9 | **19 to 21; 3 to 4; 14 to 16** |

- **Memory:** 8 MB more in the X server while it is on (`MPIX`); used again the second time, so nothing grows with turning it on and off.
- **The same look:** at one and a half, two and four times no point differs by more than 4 of 255 from the plain screen made larger (reckoned in the test), and none by more than that from the desktop's own magnifier but for shadows and corners (24).
- **Off** (`COMP_CORE` 1, as it ships), against main, three starts each: the same requests to the X server in 20 idle seconds (184; 276 in the one start that had the clock's minute in them), for a menu (355 to 449; 355 to 449), the overview (3500 to 3561; 3502 to 3561) and the desktop's own magnifier turned on for some 3 s (9881 to 10088; 9986 to 10037), 17 threads (one start of this 20), 70 to 72 MB both, woken as often.
- **The desktop's own tests with it on:** qsbeh 22/22, keybeh 21/21, wsbeh 11/11, titlebeh 16/16, toastbeh 9/9, same_t 16 of 16 (seven cases), comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, comp165ov 18/18, lock165 22/22, late165 11/11, native_compsw165 24/24.
  `comp165mag_t.sh` 17/17, also with every picture handed to Present as on a graphics card (`NC_AT_ONCE`), and through AddressSanitizer: nothing reported. With four guards taken out (`comp165_out.sh 7`) six of its checks fail.
- **`comp165_t.sh` 7** compares the two magnifiers without the round window in it: the desktop's own leaves out windows' shapes.
- **Not known** (20): how it looks and what it costs on a graphics card, where making it larger is the card's work.

## 27. Windows of 32 bits as they were built (2026-12-31)
A program's window may be of 32 bits: 24 of colour and 8 that say how see-through each point is. GTK 4's always are, and a terminal's with a see-through background. In a frame of 24 bits the X server cannot draw such a window into the frame's picture and keeps a second one of it. Now:

- **The frame is of the program's own kind** (`comp_deep`, asked in `wm_manage`; `c->vis`): so is the window that cuts it (`c->clip`), and the X server keeps one picture. Only while the compositor has the screen: without it the frame is as on main.
- **It is painted as any other frame.** The desktop says of every frame that it is one (the 16 in `NcShades`' `f`), by its number, from its own list and before it is first shown; for such a window the compositor reads the picture without what it says of see-through (`nc_kind`; `NSOLID`, Render's own format of 32 bits without it).
  So it hides what is behind it, has a shadow and round corners, may be drawn straight full screen, and in the overview is as it is on the desktop. A window that is not a frame of the desktop's is see-through as before; no program can make its window count as one.
- **While locked** nothing changes: frames are not on the list, and what a window is has no part in the rule (9).
- **The compositor ends or is turned off:** the frames that are there stay as they are; the X server draws them, without what they say of see-through. Those opened before it started keep their two pictures until they are opened again.
- **It is not said to programs that a compositor is here:** 11 has why.

Xvfb, 1920x1080, two processors, no graphics card:

| | main's compositor | with this |
|---|---|---|
| five windows of 32 bits as large as the screen: the X server grows by | 51 to 66 MB (six times) | **22 to 30** (six times) |
| the pictures kept of GTK 4's window (gtk4-widget-factory) | two | **one** |

| A full-screen window that draws itself 60 times a second, 8 s three times: the X server's share of a processor | of 24 bits | of 32 bits (what Chromium would have, were it told) |
|---|---|---|
| no compositor (main) | 7.0 to 7.1 % | 11.1 to 12.3 % |
| drawn straight | 6.3 to 7.0 | 11.6 to 12.7 |
| painted (it asked not to be left out) | | 19.1 to 20.6, and the compositor 0.7 to 1.0 |

- **The same screen:** with a half see-through window there no point differs by more than 1 of 255 between with and without the compositor, but for the frame's round corners.
- **Off** (`COMP_CORE` 1, as it ships), against main, three starts each: the same requests to the X server (184 in 20 idle seconds; 197 to 199 for a window that opens, and 188 to 189 for one of 32 bits, both ways), 17 threads both, 203 to 205 MB with its page (main 203), woken 314 to 327 times (main 331 to 344).
- **The desktop's own tests with it on:** comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, comp165ov 18/18, comp165mag 17/17, lock165 22/22, late165 11/11, native_compsw165 24/24, csd161 64/64 (with GTK 3, GTK 4 and Chromium themselves), oracle_native 60/60, native59 81/81, monbeh 30 (two monitors), titlebeh 16/16, wsbeh 11/11, trans163 5/5, same_t 23/23 (nine cases).
  `comp165deep_t.sh` 14/14, also through AddressSanitizer: nothing reported. On main's program six of its checks fail; with three guards taken out (`comp165_out.sh 8`) those that must.
- **`COMP_CORE` 0:** still byte for byte the program it is without the switch (`native_compsw165_t.sh` 1).
- **Not known** (20): how a graphics card does with it; whether one hands a full-screen window of 24 bits to the screen as it is, which is what the choice of 11 keeps possible.

## 28. Fade and Zoom as they were built (2026-12-31)
Display Properties' Fade and Zoom, for windows and for menus, which the native desktop drew as LitePoint until now, and does still without the compositor. With it:

- **The page's own numbers in C** (`lp_fade_scene`, `lp_zoom_scene` in `litepoint.h`, from `fadeSceneRaw` and `zoomSceneRaw`): how much of the window is seen, how large it is and about which point. `litepoint60_t.js` 60b compares the two at 15,138 moments.
- **The desktop says what is running** (`comp_runs`, on the shared page): the X window, the kind, since when, how long, where. It says so before it changes anything of the window. **The compositor draws it** at each picture's own time (`nc_step`), so it goes on when the desktop's thread is held up. No timer of the desktop's draws anything.
- **A window with its shadow and round corners is one picture** (`nc_group`), made once and again only where the window has changed, and that is drawn see-through or smaller (`nc_paint_moved`). Under a half of its size it is taken from pictures half as large each time. It hides nothing that is behind it for so long.
- **What has gone stays as its last picture** (`nc_keep`): a window that closes, a menu, and the old size of one that is maximized or restored, at its place in the order. It is let go when its run is over, by the compositor itself, and **at once when the computer is locked**: such a picture is on no list (9, `nc_may`). It takes no clicks: X has nothing there.
- **A window that is maximized or restored gets its new size when it begins**, so its program has half of the time (100 ms) to draw it, while the old one goes. In Chromium mode the size changes in the middle.
- **A program that ends by itself** takes its own window away before anybody can keep a picture. The X server would fill its place in the frame with black, so frames have no background colour while the compositor is on (`comp_back`): what the program drew last stays in the frame, and that fades away.
- **Not seen before it begins** (`LP_PRE`, `wopen_pre`), and a minimized one not once more after it has ended: the X server is told first, then the compositor.
- **Where Zoom grows a window from:** the pin or the desktop's icon that was clicked, a button in another app's window (that app's page says where, `oaFrom`), else its own middle.
- **The compositor ends or is turned off in the middle:** the transitions end at once, each window where it has to be. None and Reduce motion: nothing, as before.

| Against Chromium's pictures (`comppics165_t.js`, 1920x1080), 140 moments of the ten kinds; the limit is 2 % | light | dark |
|---|---|---|
| Fade, and Zoom of windows: largest difference | 1.39 % | 1.40 % |
| Zoom of menus and pop-ups | 4.57 %, 8 of 28 moments over the limit | 3.71 %, 7 of 28 |

What is over it is the letters: Chromium draws them anew at each size, the compositor makes the picture smaller (choice 20). In the pop-up's case (4.57 and 4.55 %) also that Chromium's box grew by a line while the test held it still, so its middle lies elsewhere. `comp165-check.yml` (`moves`) names these moments
and fails for every other. For the test the desktop and the compositor are given the same held moment (each stopped its clock when it next looked at it before), and closing is held too.

Xvfb, two processors, no graphics card, a window of 1700x900 minimized and brought back ten times, for each of the 20 movements, twice:

| | LitePoint, with the compositor | Fade | Zoom |
|---|---|---|---|
| the X server | 32 and 33 ms of a processor | 83 and 85 | 75 and 76 |
| the desktop | 30 | 16 and 17 | 18 |
| the compositor | 5 | 3 | 3 |
| pictures | 17 | 17 | 17 |

- **Memory:** while it moves, the window once more with its shadow and a third of that for the smaller ones: 11 MB in the X server for the largest one here, let go when it is over. Twenty windows of that size opened and closed: no more in the X server after than before.
- **Even:** opening goes in 12 pictures with no step over 19 % of the way, and is never whole first (a program's own window was, for 3 ms, before `wm_manage` said so too).
- **The desktop held up** (stopped by a signal) in the middle: an opening goes on to its end, a minimized window goes and is not seen again.
- **Locked in the middle**, five times: from the lock's first picture on nothing of the window.
- **Off** (`COMP_CORE` 1, as it ships), against main, three starts each: 184 requests to the X server in 20 idle seconds both; a window that opens 992 to 1004 (main) and 993 to 1006, closes 796 to 812 and 800 to 804, a right-click menu 1073 to 1085 and 1080 to 1084; the Start menu 1882 to 2157 and 1870 to 2062, minimizing and back 1822 to 2162 and 1778 to 2191
  (LitePoint's, as many as its timer comes to); 17 threads (one start of main's 19), 70 to 71 MB and 69 to 71, woken 646 to 721 and 636 to 721 times.
- **The desktop's own tests with it on:** titlebeh 16/16, wsbeh 11/11, trans163 5/5, savbeh 7/7, toastbeh 9/9, flybeh 23/23, keybeh 21/21, same_t 24/24 (and off 24/24, as main), oracle_native 60/60, csd161 64/64, native59 81/81 (once 80: its check 24, the lock, did not hold in the first run and held in the two after it, on main in its one),
  comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, comp165ov 18/18, comp165mag 18/18, comp165deep 14/14, lock165 23/23, late165 12/12, native_compsw165 24/24. `comp165tr_t.sh` 16/16, also through AddressSanitizer: nothing reported. With seven guards taken out (`comp165_out.sh 9`) those of its checks fail that must.
- **Two monitors:** a window on the second one closes into its own middle, and comes back from maximized to where it was. (Without the compositor too, LitePoint's frame is drawn there now and no more on the first one.)
- **Mended with it, also without the compositor:** eight numbers in `rudolf-native.c` that the renaming of WendigOS from 2.0 to 3.0 had changed from 2.0 to 3.0 on 2026-12-05: the middle of a taskbar button, of LitePoint's points of light and of a radial background, and the blur of text shadows.
- **Not known** (20): how it looks and what it costs on a graphics card.

## 29. LitePoint and Reveal as they were built (2027-01-01)
Until now the desktop drew both itself, with the compositor too: the lines and points as up to 72 small windows of its own, moved and shaped every 16 ms, and the part of a window or menu that is seen as X's shape of a program's window, or by drawing the menu again. With the compositor it does none of that now:

- **All four transitions go the same way** (`lp_by`, `comp_runs`): the desktop says what runs and since when, the compositor draws it at each picture's own time. What is new beside 28: the two colours and the brightness, and where the light is seen.
- **A part of a window or menu** (`cut` in `nc_step`): its picture and its shadow are left out outside of that part, and only what came or went since the last picture is painted. No picture of it is made, so it costs less than Fade and Zoom. X's shape is not touched: no program misses its drawing, and none has to be asked to draw itself again after it (`lp_expose`).
- **The light** (`nc_paint_lights`) is drawn over everything, as `lpPaint` in `litepoint60.js` does: a line of 4 points at a third of its brightness with one of 1.4 in it, a point's glow fading to its edge, a white middle. With a lower brightness it is see-through as in Chromium mode, and no longer mixed with a dark colour. The colour vision's setting is applied to it.
  A window's light ends at the taskbar, as the page's layer does (choice 22).
- **What closes:** with Reveal the last picture, as 28 says; with LitePoint the window or menu is gone at once and only its frame of light folds, as on the page.
- **Maximizing and restoring:** the program gets its new size at the beginning, as in 28.
- **Locked:** no light and no part of a window (`nc_step`, `nc_paint_lights`), and nothing of either is kept.
- **The start menu's light over a full-screen window:** that one is painted for so long, and drawn straight again after it (`nc_lit`).
- **While the lines stand still** there is nothing to paint for a picture or two, so no picture's event comes either: it is looked at again a refresh later.

| Against Chromium's pictures (`comppics165_t.js`, `COMP165_SUITES=lp,reveal`, 1920x1080), 140 moments; the limit is 2 % | light | dark |
|---|---|---|
| over the limit | 1: the pop-up's light at 75 %, 2.01 % | the same one, 2.00 % |
| largest of the others | 1.56 % | 1.45 % |

That one is the test's own: Chromium's pop-up grows by a line while the test holds it still, so its light lies a line lower than its edge (28 says it of Zoom). `comp165-check.yml` names it and fails for every other.

Xvfb, two processors, no graphics card, a window of 1700x900 minimized and brought back ten times, for each of the 20 movements, three to six times, in ms of a processor:

| | the X server | the desktop | the compositor |
|---|---|---|---|
| LitePoint with the compositor, before | 28 to 29 | 21 to 22 | 4 to 5 |
| **now** | **23 to 24** | **13 to 15** | **4** |
| Reveal with the compositor, before | 33 to 34 | 23 to 25 | 2 to 3 |
| **now** | **19 to 20** | **12 to 13** | **2 to 3** |
| LitePoint without the compositor | 22 | 28 to 29 | |

- **Even:** `trans163_t.js`, three runs: the biggest change in one picture 0.45 of the window's box at most (0.48 before), 14 to 16 pictures a movement; the desktop's own time in drawing them 0 ms instead of 1 to 20.
- **Off** (`COMP_CORE` 1, as it ships), against main, two starts each with the X server's requests counted: 184 in 20 idle seconds both; a window opened 958 to 1049 (main) and 947 to 1037, minimized and back 1614 to 1835 and 1621 to 1839 (as many as LitePoint's timer comes to), closed 790 to 832 and 789 to 849, the start menu 1748 to 2116 and 1746 to 1963; 17 threads and as much memory both.
- **The desktop's own tests with it on:** titlebeh 16/16, wsbeh 11/11, trans163 5/5 (in one run of four its check 4 did not hold: the recording had four pictures alike one after the other, three are allowed), savbeh 7/7, toastbeh 9/9, flybeh 23/23, keybeh 21/21, csd161 64/64, native59 81/81 (its 36b and 36c expect the new size from the beginning while the compositor draws), same_t 24/25
  (the 25th, a moving video, fails on main too where this was tried: no video plays there), comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, comp165ov 18/18, comp165mag 18/18, comp165deep 13/13 (Chromium itself not tried), comp165tr 16/16, lock165 23/23, late165 12/12, native_compsw165 24/24. `comp165lp_t.sh` 16/16, also through AddressSanitizer: nothing reported. With six guards taken out (`comp165_out.sh` 10) those of its checks fail that must.
- **The gap between two pop-ups on a busy computer** (23; mended in the third part, 30) was on main too (GitHub's runner, 30 and 31 December; once more on 2027-01-01 with this: `late 1`, `a3/menus-two`). Not seen here in 16 tries on main and 16 with this, both processors kept busy, nor in 6 with four busy programs. Measured in those 6, from the press to the new menu drawn: mostly under 120 ms, now and then 175 to 232, where 150 are waited for (twice that while presses follow one another).
  No one thing holds the desktop: its own work and each answer of the X server take their turn of a busy processor. So a longer wait would only move the limit. So the third part lets only the places of the two wait, and everything else goes on.
- **Two checks that were red on GitHub since 28, both the tests' own:** a guard that `comp165_out.sh` 1 takes out had moved; and 12 of `comp165tr_t.sh`, the lock in the middle of a transition, did not notice what it guards against: it began to look only when the window's own place had been black, and what was taken out together with the guard left a black window. It looks at a place beside the window first now, locks at more moments, and the guard is taken out by itself (19). Shown so: without the guard the window's last picture is there for 15 ms after the lock; with it never.
- **Not known** (20): how it looks and what it costs on a graphics card.

## 30. What stays until the next is there, and the alerts' ring (2027-01-01)
Some changes take the desktop or a program more than one step: one pop-up goes and the next has to be drawn; a window gets another size and its program draws itself some pictures later. What must not be seen in between is kept off the screen in one way for both: **that part of the screen stays as it is until it is done, and the rest goes on** (`nc_freeze`). No picture of anything is made or kept for it: that part of the back buffer is not painted for so long, and what changes there is remembered as a place and painted in one.

- **Into and out of full screen** (`comp_size`, asked in `wm_fullscreen` before anything is changed): the window's monitor stays as it is until the program has drawn itself at the new size, **300 ms at most**. Who says that it has:
  - an app of the desktop's own: its page, two pictures after its size is the window's, as it says already when it first opens (`page_fits`, "sized");
  - another program: the number it sets once it has drawn, when the window manager has asked for it with the new size. This is the window managers' usual way (`_NET_WM_SYNC_REQUEST`; GTK, Qt and Chromium know it), which the native desktop did not use. It is read 125 times a second, for so long only;
  - a program that knows neither is not waited for: as before.
- **A window that was drawn straight** (8) is taken back first, and the desktop waits for that: 4.9 to 7.1 ms in eleven tries, 60 at most; then nothing is kept and all is as before. Without it the X server would show the window at its new place by itself.
- **Not** for a window that goes back to maximized by a transition of its own, a dialog of the portal, the screen saver, or a window that has just been made.
- **One pop-up for another, the desktop held up:** for 150 ms the whole screen waits, as before (23). After that the places where pop-ups were and come, as the X server tells of them, until the desktop says that it is done or a second has passed from its beginning. So there is never neither and never half of one, and a video beside them goes on.
- **Locked,** all of it is let go and the locked picture is the whole screen (9). Another size of the screen: likewise.
- **The ring of the visual sound alerts** (`comp_ring`, `nc_paint_ring`) fades for 0.7 s as the page's `#vflash` does (CSS's ease-out); the desktop's own four windows were solid for half of that. In the colour vision's setting, as LitePoint's light. Over a game it is those four windows still, which the compositor is told of before they are shown now (the first alert over a game could take it back for a moment).
  The caption is a small window of the desktop's as before.

Xvfb, 1920x1080, two processors, no graphics card:

| | main's compositor | with this |
|---|---|---|
| a video (Media Player) leaves full screen, 60 pictures a second: pictures that are neither | 3 and 4 | **0, 0, 0** |
| ...goes into full screen: pictures of white, black and the small window in a corner | 5 and 5 | **0, 0, 0** |
| a program that takes 120 ms to draw itself leaves full screen: a piece of its old picture in its window | 116 to 124 ms | **never**, in 110,000 to 528,000 looks; the new one 138 to 140 ms after it asked |
| a page in Chromium itself goes into full screen: white beside it | 11 to 20 ms | **never** |
| a program that never says so, nor draws | | all goes on after 308 to 310 ms |
| a menu for another, the desktop held up for 400 ms in the middle, 8 times: neither there | 268 to 285 ms, each time | **never** |
| ...the other windows stand still | 159 ms | 158 to 170 |
| the lock in the middle of it, 20 to 80 ms after the program asked: gone after | | 36 to 108 ms, with the lock |
| the ring: seen in the middle of its time, its length, steps | 100 %, 350 ms, 1 | **31 to 34 % (CSS: 32), 650 ms, 40** |

- **Against Chromium** (`comppics165_t.js`, COMP165=1, parts a2, a3 and c, light and dark): 17 of 17 both, with a video into and out of full screen demanded for the first time.
- **Off** (`COMP_CORE` 1, as it ships), against main, two calm starts each: the same requests to the X server, to the number: 184 in 20 idle seconds, a window opened 192, into full screen 135 and 137 (main) and 137 and 137, out of it 254 to 256 and 254, an alert 141 and 124; 17 threads, 136 and 137 MB both, woken 636 and 701 times and 657 and 678.
- **The desktop's own tests with it on:** comp165 27/27, comp165full 19/19, comp165pop 14/14, comp165shadow 16/16, comp165ov 18/18, comp165mag 18/18, comp165deep 12/12 (without GTK's examples), comp165tr 16/16, comp165lp 16/16, lock165 23/23, late165 12/12, native_compsw165 24/24, titlebeh 16/16, wsbeh 11/11, trans163 5/5, savbeh 7/7, toastbeh 9/9, flybeh 23/23, keybeh 21/21, native59 81/81, csd161 64/64, oracle_native 75/75, monbeh 31/31 (two monitors), same_t 26/26 (twelve cases, a video full screen among them).
  `comp165hold_t.sh` 17/17, also through AddressSanitizer: nothing reported; on main's program eight of its checks fail
- **With guards taken out** (`comp165_out.sh` 11) those of its checks fail that must: without the one for the lock the full-screen picture stays 311 to 322 ms.
- **`COMP_CORE` 0:** still byte for byte the program it is without the switch.
- **Not tried:** a window that goes into or out of full screen on a second monitor; a graphics card (20), where a program may take longer to draw than here.
