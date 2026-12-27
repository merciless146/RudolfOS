# The native desktop's own compositor: its design

From `docs/plan-1.6.5.md`, Part 11 (the owner, 2026-12-20: "Go, in 1.6.5"); the items, measures and tests in full are 1.6.4's Part 15. This file says
how it is built, before anything is built. It changes no program. Written 2026-12-26 from `iso/sys/rudolf-native.c` at 82ea6a0e; every function
named here is in that file unless another is given. X11's only: Wayland is WendigOS's.

**In one paragraph.** `iso/sys/native-comp.inc`, included by rudolf-native, runs **a thread of its own with a connection of its own to the X
server**. It has the X server keep every top-level window's picture off the screen, and puts the screen together from them on Composite's overlay
window: only where something changed that can be seen, at most once a refresh, and nothing at all when nothing changes. A full-screen window is left
out of it and drawn straight. While the computer is locked it paints only windows on a list the shell gives it. If it fails, hangs or is refused,
its connection is closed and the X server puts every window back on the screen by itself, as it is drawn today. Off, none of it runs.

Contents: [1 What was measured](#1-what-was-measured-for-this) · [2 The parts](#2-the-parts) · [3 Which windows, in which order](#3-which-windows-in-which-order) ·
[4 What is painted, when](#4-what-is-painted-when) · [5 The pointer](#5-the-pointer-and-clicks) · [6 Monitors](#6-monitors-sizes-scaling) · [7 Memory](#7-memory) ·
[8 Full screen](#8-full-screen-windows-and-game-mode) · [9 The lock screen](#9-the-lock-screen-the-screen-saver-sleep) · [10 Pictures of the screen](#10-pictures-of-the-screen) ·
[11 See-through windows](#11-see-through-windows-and-saying-that-a-compositor-is-here) · [12 The display's authorization](#12-the-displays-authorization) · [13 When it fails](#13-when-it-fails) ·
[14 Today's copies](#14-what-each-of-todays-copies-becomes) · [15 Fade, Zoom, shadows](#15-what-fade-zoom-and-shadows-need) · [16 Threats](#16-threats-and-the-answer-to-each) ·
[17 The pull requests](#17-the-pull-requests-in-order) · [18 For the owner to overrule](#18-choices-for-the-owner-to-overrule) · [19 Found on main](#19-found-on-main-on-the-way) · [20 Not known](#20-what-is-not-known-yet)

## 1. What was measured for this
On a cloud machine with two processors, under Xvfb (no graphics card), 2026-12-26. The bench is on the branch `comp165-measure` (`iso/qt/host/compways/`; never to
be merged): `compways.c`, a compositor written each of the ways weighed here, run by itself and over the real rudolf-native. Its core comes with the first pull request.

| Question | Measured | Chosen |
|---|---|---|
| Painting on the shell's own thread, or on another? | The shell's thread is away from its loop **503 and 506 ms** each time an app's window opens, 25 to 43 ms at every picture of the overview, 34 to 45 ms at sign-in. With a loop held 500 ms, painting on it left the screen still for **515 ms**; on its own thread the longest gap was **19 ms** (one refresh is 16.7) | its own thread |
| Every window painted, or only what can be seen? | Scrolling 800x500 over five maximized windows: one paint 1.7 to 2.0 ms and 12.6 to 14.3 % of a processor for the X server; only what can be seen: **0.4 ms, 4.7 to 5.0 %**. A video: 6.1 to 6.3 % against 2.8 to 3.2 % | only what can be seen |
| X's Render requests written out, or through cairo? | the same: 0.40 and 0.41 ms against 0.39 and 0.44 a paint, 4.7 and 5.0 % against 4.3 and 5.0 % | cairo, as the plan says |
| Is the screen the same with it? | the native desktop with three windows, before and after: **0 pixels** differ; again after the overview had come and gone: 0; with the magnifier on: 0 | |
| Do the shell's own tests pass with it running? | yes, the same as without: `same_t.sh` 18 of 18 (sign-in, desktop, start menu, lock, toast, volume, quick settings, calendar, Alt+Tab, overview), `titlebeh` 16 of 16, `wsbeh` 11 of 11, `trans163` 5 of 5 | |
| A small window over a full-screen one | the full-screen window taken back and let go each time: 11 switches in five; left alone, the overlay cut to the small window: **1 switch, once**. No wrong picture in either (138,000 and 186,000 looks at the screen) | left alone |
| Does saying "a compositor is here" change programs? | yes: GTK's windows get margins of 23 to 29 px for a shadow, and GTK's and Chromium's windows turn 32 bits deep; inside our 24-bit frames the X server then keeps **a second picture of each: 36 MB more** for five maximized ones (82.8 MB in all, over the budget of 60). In frames of 32 bits: 46.5 MB | not said until the frames are ready (11) |
| Can the lock be kept by the painter? | a program's window put over the lock screen, whichever kind, was not seen once in 144,000 looks at the screen | yes (9) |
| The painting stuck | cut off from another thread (its socket shut down), every window is on the screen again | (13) |

## 2. The parts
- **`iso/sys/native-comp.inc`**: all of it. rudolf-native.c gains one `#include` and single calls at the places named below, so LC's work on the same file and this stay apart.
- **`iso/sys/compswitch.h`** (task CS): `comp_wanted()` is asked once at the start and again when the setting changes; `comp_started()` is called when the first
  picture is on the screen; `comp_ok()` after 10 s of painting without a fault; `comp_failed(why)` when it ends by itself. Until it is in main, `RUDOLF_NATIVE_COMP=1` stands for `comp_wanted()`.
- **The connection:** libxcb, not a second Xlib `Display`. Xlib's error handler is one for the whole program and is GDK's here (with `wm_errh` put in for a moment by `wm_init`): an error on
  another thread's connection would land in GDK's. libxcb gives each error to who asked. cairo draws through it (`cairo-xcb`, in the libcairo the image has).
  `libxcb-xfixes`, `-present` and `-render` are in the image; `-composite`, `-damage` and `-shape` are not on its list (`mkrootfs.sh`), so these are linked in (their `.a`): no new library, nothing loaded while it is off.
- **What the two threads share** is one small structure under a lock: the list of windows that may be seen while locked and whether it is locked; what the shell knows of a window and X does
  not (its corners' radius, its shadow, whether it is full screen, small and the shell's own); the transitions under way; and the time of the last paint. The shell's
  thread never waits for the painter, except at the lock (9), 100 ms at most. The painter never calls GTK, GDK, Pango or WebKit and never asks rudolfd anything.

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
| The overview, the magnifier (`OVWIN`, `MAGW`) | a window drawn from the others' pictures (`ov_draw`, `mag_draw`, over `comp_ref`) | unchanged at first: X lets a window be redirected twice, and the overview was right on top of the bench. Then by the painter (14) |
| Transitions' lines and points (`lp_win`), the visual alert's ring (`VFW`) | small windows of the shell | as they are; later drawn by the painter |

**The order is X's own**, kept from its events (`ConfigureNotify`'s sibling, `MapNotify`, `UnmapNotify`, `CreateNotify`, `ReparentNotify`, `DestroyNotify`, `CirculateNotify`, `ShapeNotify`), after
one look at the tree with the server held. `wm_restack` and `wm_focus` stay what decides it. A window raised after the overlay is there still lies under it (measured), and the overlay is not in the tree's
list, so `top_client`, `x_on_top` and `comp_behind` see what they saw. A window whose size or shape changed gets its new picture at its event.

A window opaque to its edge covers what is under it. Frames count as opaque but for the pixels their rounded corners cut away once the painter cuts them (step 5); a window of 32 bits is never taken for opaque.

## 4. What is painted, when
1. XDamage tells the thread that a window has changed, once, until it has looked. The thread sleeps in `poll` otherwise: **no timer, no wake-up while nothing changes** (the native desktop left alone for 20 s: 3 paints, no processor time that could be counted).
2. When a frame is due, it takes what changed in each such window (all asked in one go, one answer waited for) and drops what lies wholly behind opaque windows. **If nothing is left there is no paint**: a video behind a maximized window costs its own drawing and no more.
3. It goes from the top window down, giving each the part of the changed area it is the first to cover; then paints those parts, the opaque ones in any order, the see-through ones after them from the bottom up. Where no window is: black.
4. The back buffer (one, the screen's size) goes to the overlay with X's **Present**, at the next refresh, only the changed part. Present's answer allows the next frame. So: at most one paint a refresh, changes in between together in it.
   Present is told to **copy** (`PresentOptionCopy`): it may otherwise put the buffer itself on the screen and scan it out, and the next paint would be drawn into the picture being shown. The prototype did not say so; under Xvfb and QEMU nothing is ever flipped, so it could not be seen there.
5. No answer from Present within 500 ms while frames are due (no Present, a driver without it): a 60 Hz timer, only while something is due, as in the prototype. A screen switched off is not that.

**What a slow program or page does:** nothing to the others. Its window keeps its last picture; the rest goes on. When the shell's own thread is held up (measured in 1), its taskbar and menus stand still and everything else moves. **The X server itself held up** holds everything up, as today.

Delay: a change waits for the next refresh, half of one on average (8.9 ms in the prototype's measure). Painting as late as is safe before the refresh is Part 6, item 2's, and is measured with LC's `latprobe.c` before and after.

## 5. The pointer and clicks
The pointer stays X's: on the graphics card's own cursor plane, or drawn by the X server above everything (Xorg), or by rudolf-display (the software display: `Xvfb -nocursor`). The painter never draws it. **Clicks and keys are not touched:** X
sends them by its own tree of windows, and the overlay lets the pointer through everywhere (an empty input shape; `getmouselocation` over a composited window gives that window). A window drawn smaller or moved during a transition takes clicks where it is, as the page's do.

## 6. Monitors, sizes, scaling
- **Several monitors** (`MON[]`, `mon_make`) are one X screen: one overlay, one back buffer, one order. Present paces by the monitor that has most of the overlay; the other, at another rate, can tear, as both do today. One buffer for each monitor is a later choice, if the owner sees it.
- **Another size, a monitor plugged in or out** (`rudolf-display --arrange`, `mon_changed`): the X server makes the overlay as large as the screen by itself (seen under Xorg's dummy driver, 1920x1080 to 3200x1080). The thread asks RandR for the change on its own connection and makes its back buffer anew
  before it paints again; until then the old picture stands where it was and the new part is black. It does not wait for the 400 ms `mon_changed` waits.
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
- **Covered windows keep theirs.** Letting one go means drawing it straight again under the overlay, where it has no pixels at all; uncovered, it would show rubbish until its program had drawn. Weighed and not done: the budget holds without it.
- **A larger screen goes over the budget**, which was set for 1920x1080. On a computer with less than 6 GB (`mem_small`) and pictures of more than 120 MB, the compositor does not start and `comp_failed` says why. (Choice, 18.)

## 8. Full-screen windows and game mode
**A window that fills a monitor and is the topmost ordinary window there is drawn straight:** unredirected, and the overlay cut (its shape) so that it does not lie over that monitor. Which one: the shell's own knowledge (`c->full`, what `gm61_full` finds for game mode), checked against X: mapped, covering
the monitor, 24 bits, unshaped. Not while locked, not the screen saver, not in the overview or the magnifier. With several monitors the others go on being painted. So a game, Emu, Wine, a full-screen video are as on main: nothing between them and the screen, no picture kept, and the
driver may flip their frames. A program that asks for it (`_NET_WM_BYPASS_COMPOSITOR` 1) gets it only when full screen; one that asks not to be (2) is painted.

**The switch** is made with the X server held (`GrabServer`), in this order. In: the window unredirected (X copies its picture to the screen), then the overlay cut. Out: the window redirected (X copies the screen's pixels into its picture), the whole monitor painted, then the overlay made whole. Nobody who looks at the screen
sees a moment in between.

**A small window of the shell's over it** (a toast, the volume, the visual alert, remote access's marker, the development link's banner) does not end it: the overlay is cut to that window alone, painted there opaque, and the game never notices. Anything larger, or anybody else's (a menu, the start menu, Alt+Tab, another
window), takes the full-screen window back until it has gone. In game mode there is nothing else: "off for its whole time" is this rule.

Is it off while a game is full screen? Its thread sleeps, the overlay is empty, and what remains is the pictures of the windows behind (they stay redirected, so coming back is one paint).

## 9. The lock screen, the screen saver, sleep
**The rule: from the moment `LOCKED` is set, only windows on the shell's list are painted, and everything else is black.** Today the lock is the order of windows: `signin_show` hides the frames (`wm_hide_all`) and puts `SIGN` on top. The painter does not go by the order: it goes by the list, whatever lies where.

- **The list** is made by the shell from its own variables, never from a title or a property, which any program can set: `SIGN`, the other monitors' covers (`MON[k].cov`), and what `wm_restack` puts above them today: the power dialog (`PWR`), the shutting-down screen, the development link's banner and question (`DLBAN`, `DLASK`),
  remote access's marker and question (`RMBAR`, `RMASK`), the indicator (`OWIN`). Not the questions about Bluetooth, a file and a new keyboard (`BTQW`, `BFQW`, `USBQW`), which lie under the lock screen today too. A window made anew during the lock is added when it is made, before it is mapped.
- **Going in:** `signin_show(1)` calls `comp_lock(list)` before it does anything else and waits for the painter's answer: the first locked picture is on the screen (Present's completion). It is black until `SIGN` has been drawn, then `SIGN`. A picture under way when it is asked is from before the lock. **No answer within 100 ms: the compositor's connection is
  closed** (13) and the lock goes on as on main. So a stuck painter cannot leave the desktop standing on the screen.
- **While locked** nothing is drawn straight (8), no transition runs (`lp_off` says so already), and the pictures held for transitions (15) are let go.
- **A window that appears** is not on the list, so it is never painted. It is not even dirt on the picture.
- **Coming out:** `comp_unlock()` comes only from `signin_done`'s accepted sign-in, where `LOCKED = 0` is, and after `SIGN` has been hidden. Nothing in the painter can unlock.
- **The sign-in screen** is the same with nobody signed in: the same list, from `signin_show(0)`.
- **The compositor starting** while locked or signed out (the shell started again): it is given the state before its thread starts, and its first picture is already kept to the list. **Ending** while locked: X puts back what is mapped, in its order. The frames are unmapped and `SIGN` is on top, so it is main's lock screen, no less and no more. What main's
  lock screen should do better by itself is pull request 1 below, for everyone, with or without the compositor.
- **Sleep:** the computer must not sleep with the desktop's picture on the screen, for that is what it shows first when it wakes. With the compositor `comp_lock` has waited for the picture itself, so `power("lock")` before sleep is enough. After waking (the thread compares the two clocks, with and without sleep, at its next turn) it paints everything again, still by the list.
- **The screen saver** (`sav_start`: a page of its own in a full-screen window kept on top) is painted, not drawn straight, so that the change from it to the lock is one picture to the next: `sav_stop` closes it and calls `power("lock")` afterwards, which asks rudolfd first, and without a word the desktop could be seen between (read in the code, not measured). So `sav_stop` that will lock calls `comp_hold()` first: the last picture stays until `comp_lock`'s.

## 10. Pictures of the screen
**Whoever reads the root window gets what is on the screen:** the overlay's pixels are the screen's. Seen with `XGetImage` and ImageMagick's `import`; nothing changes for rudolfd's `screenshot` (`rudolf-display --shot`; the framebuffer on the software display), remote access (`rudolf-remote`, `XShmGetImage` of the root), the development link's screenshot, or a call in a Linux app that shares the whole screen.
Locked, all of them get the locked picture.

- **A window shared by itself** (a call in Chromium or Discord): those programs already redirect the window and read its own picture. The two do not disturb each other. Also what is covered is then right.
- **The portal** (`rudolf-portal.c`) offers no ScreenCast or Screenshot today, so there is nothing to keep; were it to, it would read the root.
- **`screen_copy`**, the shell's own, reads the root too, and so can be one refresh behind: a pop-up just closed may still be in it. `pop_gone`'s copies put that right as they do today (0.8 s). It goes in step 5.
- Damage on the root is reported for the overlay's part, so a program that waits for changes sees them once a refresh.

**No picture of a window ever leaves the X server.** The thread asks for no image: it names pixmaps and has the server draw. Nothing is written to a file, the state file for tests has numbers only, and no other program is given a pixmap's name. (Any program allowed on the display could read every window already: that is X, and is not changed.)

## 11. See-through windows, and saying that a compositor is here
A top-level window of 32 bits (an app's menu with a shadow, a notification of a Flatpak app) is painted over what is behind it by its own alpha, as such programs expect. The client inside a frame of ours keeps today's look: X ignores its alpha there.

By custom a compositor owns the selection `_NET_WM_CM_S0`, and programs look at it to choose. Measured in 1: they do choose, at once: GTK adds margins (`csd_extents` and the clip deal with them; Rudolf's title bar then lies over round corners) and both turn to 32 bits, which costs a second picture of each inside a 24-bit frame. So:
- **the core does not own it.** Every program goes on looking and measuring as on main, which is also what the comparisons need;
- it is owned in a pull request of its own (step 6), once `wm_manage` makes a 32-bit frame for a 32-bit window: one picture again, corners truly round, and Oracle's cut (`oracle_cut`, `RUDOLF_ORACLE_INSET`) measured again with Rudolf's Chromium;
- **somebody else owning it when we start:** we do not start, `comp_failed("another compositor is running")`. X refuses the second redirection anyway (`BadAccess`), whichever comes first. **Taken from us later:** we go on; the other cannot redirect while we do. A program cannot switch our lock's painter off by taking a name.

## 12. The display's authorization
Unchanged. The second connection is made by the same program, as the same user (`rudolf`), let in by the same `localuser` rule (`rudolf-display --xallow`, #1575's fence beside it). No new program gets the display, no cookie is read, nothing listens. The compositor gives no program a power it had not: it answers no message, and reads no property but the size hints of being full screen.

## 13. When it fails
| What | What happens |
|---|---|
| Composite, Damage, Fixes, Render or Shape missing or too old; another compositor; no room for the back buffer | it does not start; nothing was changed; `comp_failed(why)` |
| An error on its connection for one window (gone meanwhile) | usual: that window is let go |
| An error for the back buffer or the overlay, or its connection broken | it ends: the connection closed, `comp_failed(why)` |
| It hangs (a driver, the X server not answering it): frames due and none finished for 2 s, looked at by the shell's 5-second clock (`tick_clock`), and by `comp_lock` in 100 ms | the shell's thread shuts its socket down (`shutdown`). The X server takes that as the client's end and frees all it held. **Ending needs no help from the thread that hangs.** (`XKillClient` on the overlay does not do it: the overlay is the server's. Tried.) |
| It is slow: the middle of 120 frames over 25 ms | `comp_failed("too slow")`, once. Not counted while the computer wakes or the lock comes |
| It crashes | the shell with it, being one program; the session starts it again as it does today, and CS's switch, which finds a start without `comp_ok`, leaves it off |

**The X server undoes everything itself** when the connection ends: the windows are drawn on the screen again, from their pictures, in the same moment for anyone who reads it. Not a black screen: `cut` and `kill -9` both gave every window back. The shell then has its pop-ups made again as today's kind (14), asks the windows to draw (`comp_expose`), and goes on. Off by itself lasts until the setting is
chosen again (CS).

## 14. What each of today's copies becomes
Each stays as it is while the compositor is off or gone. `comp_on()` chooses, and what was made one way is made anew when it changes.

| Today | With the compositor |
|---|---|
| `screen_copy` under the start menu (`MBG`), menus (`CMBG`), pop-ups (`FLBG`), dialogs (`DGBG`, `PWRBG`), Alt+Tab (`ABG`), indicator (`OBG`), preview (`WSP.bg`) | the window is of 32 bits and draws only itself; what is behind is behind, and moves. `pop_gone` and `STALE` have nothing to do |
| `toast_live` 20 times a second, `comp_behind`, `comp_behind_or_above`, `comp_release` for toasts | none; no timer; a toast is painted when it changes |
| `ov_grab`, `ov_live` 25 times a second on the shell's thread (25 to 43 ms each) | the painter draws the windows small, from their pictures, at the places `ov_layout` gives; the shell draws the shade and rings once. The same for the workspace preview |
| `mag_draw`, `mag_tick` 20 times a second | the painter draws the finished picture larger round the pointer, each refresh while it moves |
| `frames_shadow`: every window's shadow drawn into the wallpaper's window, the desktop drawn again for each move (`desk_shadows`) | the painter, under each window, from one blurred corner and edge kept for each size of blur. Shadows fall on other windows too, as the page's do. A dragged window no longer draws the desktop |
| `frame_shape` during a transition, `lp_expose` after it | a clip in the painter; X's shape is not touched, so no program misses its drawing |
| The lines and points of light, their dark mixing (`lp_line_put`, `lp_point_put`), the alert's four strips | drawn by the painter with their real brightness, as `litepoint60.js` does; no windows |
| `comp_ref`, `xc_ok`'s automatic redirection | for the compositor being off only |

## 15. What Fade, Zoom and shadows need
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
| A program floods it (thousands of windows, damage, endless resizing) | at most one paint a refresh; what is wholly covered is not painted; at most 512 windows painted, the rest under a rule: the shell's own first. It takes a processor at worst, as such a program can today |
| A window of absurd size | X limits a window's picture to 32767 a side and refuses what it has no room for: that window is black, the rest goes on |
| Pictures of windows leaked | never read, never written, never named to another program (10) |
| A wider way to the display | none (12) |
| A bug in the thread writes over the shell's memory | one file, small, no text or file parsed: only X's fixed-size answers, each counted. Built with `RUI_WERROR=1`; its tests run once with AddressSanitizer |
| The driver (OpenGL) brings the shell down | only drivers checked on real hardware (`gfx-checked`), and CS's switch turns it off after one such start |

## 17. The pull requests, in order
Each fit for a release with the compositor off, and **with it off measured to be the same as main**: X's requests counted by a proxy, threads, wake-ups and memory. Each asks for a fresh Claude session's review, the lock and the authorization first.

1. **The lock screen by itself** (19), without a compositor. **Built** (`comp165-lock`, `lock165_t.sh`). *Tests:* each thing it mends, shown to fail before it; the lock's and the saver's present tests.
2. **The core:** the thread, the order, the painting, the lock's list, ending by itself. Full-screen windows painted like any other.
   *Tests* (`comp165_t.sh`, in a workflow): the screen the same with and without, pixel for pixel, with menus, toasts, overview, magnifier, Wine-like and 32-bit pop-ups; every threat of 16 that names the lock; stuck, killed, refused, another compositor, no Present; nothing painted in 10 s of nothing; a covered window's changes not painted; the shell held 500 ms while a window scrolls; memory with five windows;
   with it off: nothing. `same_t.sh` whole, `wsbeh`, `titlebeh`, `csd161`, `native59`, `oracle_native`, `monbeh`, `trans163`, `savbeh`, with it on and off.
3. **Full screen, game mode, monitors, sizes.** *Tests:* X's own answer that the window is not redirected; the switch without another picture; a toast over it without a switch; two monitors under Xorg's dummy driver, one full screen; plugged in, out, resized while painting; the lock from a full-screen game. In QEMU with the newest beta: `comp164_q.py`'s measures with this instead of the prototype.
4. **OpenGL** (EGL on this thread, the windows' pictures as textures), for the drivers on a list, else and under `RUDOLF_NO_GL` as in 2. Only if it gains on the owner's computers: with two or three buffers of its own, 8 to 16 MB more, it is near the budget. *Tests:* 2's and 3's with Mesa's software driver; a lost context; a driver not on the list.
5. **The copies replaced** (14), one kind a pull request: pop-ups and toasts; shadows; the overview and preview; the magnifier. *Tests:* `same_t.sh`'s cases for each; what is behind moving under an open menu; two menus one after the other without a wrong picture between.
6. **Saying that a compositor is here** (11), with 32-bit frames. *Tests:* `csd161`, `oracle_native`, memory with five such windows.
7. **Fade, Zoom, shadows, the lights** (15), against Chromium's pictures; "not on the native desktop yet" goes from Settings, page and native.
8. **On by default:** a pull request of its own, last, for the owner after trying it.

Task CS's switch and its row in Settings go beside 2 and 3; Part 6 item 2 (LC) after 3.

## 18. Choices for the owner to overrule
1. **A thread of its own** rather than the shell's (1). Costs: a second connection and care between two threads.
2. **Compositing does not follow the X order while locked**, so nothing but the shell's list is seen, whatever a program does. It is stricter than main and than X's habit.
3. **It is not announced to programs** until step 6. Custom says it should be at once; that would cost 36 MB with five such windows and change how Linux apps look.
4. **A small window of ours over a game** leaves the game drawn straight, without a shadow round the small window there.
5. **A computer with less than 6 GB and a screen that needs more than 120 MB** of pictures goes without. The other way: allow it and let the budget go.
6. **Covered windows keep their pictures** (7).
7. **Too slow** (25 ms in the middle) turns it off by itself. The other way: say so and leave it on.
8. **Pull request 1 first**, before any compositor, since it mends main.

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
