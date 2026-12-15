# The weight benchmark: Rudolf OS and its Linux near-peers in QEMU

*Measured 2026-12-06. Nothing in this page is estimated: every number is one a run produced, and a system that could
not be measured says so.*

What it asks: how much memory and disk does each system's live desktop actually occupy when it is doing nothing? The
same QEMU machine boots each one, waits for the desktop, leaves it alone for five minutes and then reads the guest's
own memory figures from QEMU, so the numbers are one machine's view of each system rather than each system's idea of
itself.

## The machine

Every system boots on exactly this, from `iso/qt/bench/weight_q.py`:

| | |
|---|---|
| Machine | QEMU `q35`, UEFI (OVMF, Secure Boot off) |
| CPU | 2 vCPU |
| Memory | 4096 MB |
| Disk | none: the image boots live, nothing is installed |
| Display | virtio-gpu at 1280x800 (see "The display" below) |
| Balloon | `virtio-balloon,id=balloon0`, its statistics asked every 2 s (set on the running device: see below) |
| Network | virtio-net on QEMU's user network (no traffic in the measurement) |
| Accelerator | KVM when `/dev/kvm` exists, else `tcg,thread=multi`. Each result's JSON says which |

**The display.** The brief asks for virtio-gpu at 1280x800, and that is what the machine defines. QEMU 10.0.13 cannot,
however, screendump a virtio-gpu whose guest drives it through KMS: with the desktop plainly up (`chromium` and `Xorg`
running, the DRM connector `connected`, `virtio_gpudrmfb` bound), every dump came back a single colour — with
`-display none`, with a VNC display, with `virtio-gpu-pci` and with `virtio-vga` alike. The desktop cannot be said to
be up without a picture, so a run that needs the picture uses `-vga std` at 1280x800, the display the repository's own
QEMU tests screenshot with (`iso/qt/sb/sbvm.py`). `weight_q.py --display vga` is that run; `--display virtio-gpu` is
the machine as specified. Each result's JSON records which was used. Because of it, a system whose own mark says its
desktop is up does not need a picture: Rudolf OS is waited for by `/run/rudolf/bootok` over its serial console, the
file `rudolfd` writes at the session's first heartbeat, which its own QEMU tests wait for too (`iso/qt/sb/kt161_t.py`).
The clock, the disk numbers and the memory figures are the same either way; only the way the desktop is known to be up
differs, and the JSON says which was used (`desktop_settled`, `boot_seconds`).

**The balloon's statistics.** QEMU 8.2 — the runner's — stores `guest-stats-polling-interval` given on the command
line but never starts the timer that asks the guest for its figures, so every counter came back zero in the 2026-12-09
runs and each system read "not measurable this way". `weight_q.py` now sets the interval on the running device through
QMP's `qom-set` before the first read, which starts that timer, and reads a counter of 0 or of `0xFF..FF` (QEMU 10's
"this counter has no value") as no statistics rather than as a figure of zero.

## The timings

1. Boot with the image's own default entry. No typing: a menu that waits is passed by pressing Enter on its default
   entry, nothing is chosen or typed.
2. Wait for the desktop: a screenshot every 10 s, compared pixel by pixel; a minute (six samples) in which fewer than
   0.05 % of the pixels change counts as the desktop being up, so a clock or a CPU graph ticking does not hold it off.
   A screen of one colour is never the desktop. Rudolf OS's desktop is its guest's own `/run/rudolf/bootok` instead
   (its dump stays one colour on virtio-gpu), so its run waits for the end of the start-up, not for a picture and not
   for a longer limit.
3. Five minutes idle.
4. Twelve samples 10 s apart of `qom-get /machine/peripheral/balloon0 guest-stats`.
5. The machine's own CPU over those twelve samples: the QEMU process's `utime + stime` from `/proc/PID/stat`, as a
   percent of one vCPU. It is the machine's, not the guest's, and the samples' two minutes are its window. It is taken
   for **every** system, whatever the memory method — the same window, the same two `/proc` readings — so a system
   whose memory comes from its own `/proc/meminfo` has its CPU like the others, and a peer whose balloon never answers
   keeps its CPU when its memory says it has none.
6. Where the guest's console answers — Rudolf OS's does, a live ISO has none — the guest's **own** `/proc/stat` at
   both ends of that same window, as a percent of one vCPU on the same scale as item 5. Read with item 5 it separates
   the two: a guest whose own counters show the work is a machine that is busy, and a guest whose counters are near
   still while QEMU's time is high is QEMU doing the work (the redraw of a desktop that never stops asking for one).

**used** = `stat-total-memory` − `stat-available-memory`: what the system holds, cache included (it is what Task
Manager and GNOME System Monitor call "used"). **used without cache** = `stat-total-memory` − `stat-free-memory` −
`stat-disk-caches`: what it holds with the page cache taken out. Both are the **median of the twelve samples**. The
figure the table shows is used, in MB (1 MB = 1,000,000 bytes).

**When a kernel brings no `virtio_balloon` driver**, QEMU has no statistics and the run records "not measurable this
way" after three minutes — it does not estimate the figure from the image's size or from another system. Rudolf OS's
kernel is one such case: it has no virtio-balloon statistics, so its figure comes from its own `/proc/meminfo`, read the
way its QEMU tests read it, over the serial console (`MemTotal` − `MemAvailable`, and `MemTotal` − `MemFree` −
`Cached` − `SReclaimable`). That is a different method and the table marks it.

## The numbers

The workflow's run 48657837726 on 2026-12-10 (branch `fb-weight164`), every system measured on the runner's KVM at
the machine above: eleven jobs and the table, no gaps in the method.

| System | ISO MB | System image, compressed MB | unpacked MB | Idle used MB | Idle used without cache MB | Idle CPU % | Guest CPU % |
|---|---|---|---|---|---|---|---|
| antiX 26.1 (full) | 2453 | — | — | 418 | 207 | 3 | — |
| Lubuntu 26.04.1 LTS | 3928 | 1691 | 4311 | 618 | 375 | 0 | — |
| Linux Mint 22.3 Xfce | 3034 | 2575 | 7070 | 750 | 506 | 0 | — |
| Linux Mint 22.3 Cinnamon | 3092 | 2633 | 7322 | 958 | 699 | 0 | — |
| Xubuntu 26.04.1 LTS | 5186 | 2080 | 5234 | 1029 | 777 | 1 | — |
| Zorin OS 18.1 Lite | 3981 | 3059 | 6864 | 1210 | 499 | 8 | — |
| Ubuntu Desktop 26.04.1 LTS | 6482 | — | — | 1487 | 1176 | 1 | — |
| Zorin OS 18.1 Core | 3909 | 2989 | 6903 | 1572 | 854 | 183 | — |
| Rudolf OS 1.6.3, Lite | — (no ISO) | 655 | 2007 | 805 * | 483 * | 197 | 124 |
| Rudolf OS 1.6.3, Native | — (no ISO) | 655 | 2007 | 802 * | 480 * | 197 | 125 |
| Rudolf OS 1.6.3, Chromium (Standard) | — (no ISO) | 655 | 2007 | 804 * | 482 * | 195 | 127 |

\* Rudolf OS's memory figure is `/proc/meminfo` over the serial console, not the balloon (its kernel has no
virtio-balloon statistics); the other systems' are the balloon's.

**Idle CPU %** is the QEMU process's own time over the samples' two minutes (item 5), percent of one vCPU.
**Guest CPU %** is the guest's own `/proc/stat` over the same window (item 6), all its vCPUs, on the same scale. Only
Rudolf OS's rows have it: its console is the one this harness can type into, and a live ISO has none — so Zorin OS
18.1 Core's 183 % cannot be split the same way.

**What the two columns say about Rudolf OS's three rows.** The guest's own counters read 124 to 127 % of one vCPU,
against 195 to 197 % for the QEMU process over the same 127.5 s window. So the machine is **not** idle and QEMU alone
is not the cause: about two thirds of the figure is the guest's own work (its desktop, repainting after the start-up
it never stops), and about 0.7 of a vCPU on top is QEMU's own time — the devices and the frames it is asked to put on
a display nobody looks at. Both parts are real; a figure of about two cores is what this machine costs here.

**What the table cannot say.** antiX's ISO holds no squashfs image (its system is a compression of another kind), so
its two image figures are absent rather than guessed. Ubuntu Desktop's row is the one wrong figure: `weight_q.py`
takes the largest squashfs it finds in an ISO by its own size table, and Ubuntu's ISO holds eighteen, the largest
reported 16.9 MB — not its system. That is the tool's limit, written here rather than hidden.

Rudolf OS publishes no ISO: it is a kernel and four squashfs layers (`vmlinuz`, `base.sfs`, `chromium.sfs`,
`desktop.sfs`, `modules.sfs`), 655 MB compressed and 2007 MB unpacked, and it starts from a small drive holding
them. Its rows are therefore the only ones whose "ISO MB" is empty by nature, and the only ones started from a drive.

**Run it three times.** The rows above come from three runs on 2026-12-10 (48611416142, 48647706063 and 48657837726).
Eight systems differ by less than 10 % across them. **antiX does not**: 413, 457, 418 MB used and 203, 258, 207 MB
without cache, so its row is one run's and the spread is said here rather than averaged away. Zorin OS 18.1 Core is
the steady one that surprises: 186, 183, 183 % of one vCPU in the three runs.

## Why the desktop is busy five minutes after start-up

Rudolf OS's idle CPU is the one figure in the table that needs an explanation: its desktop shows nothing, and the guest
still asks for two thirds of a vCPU. Measured on 2026-12-11 on the machine above but **without KVM** (this computer's
container has no `/dev/kvm`, so QEMU ran with `-accel tcg,thread=multi`), the 1.6.3 Chromium release from its own drive,
60 to 90 s after `/run/rudolf/bootok`, with nothing touched. The guest's `/proc/stat` reads 176 to 200 % of two vCPU
there, more than the runner's KVM because every instruction is translated; the shares below are the same on both.

Two counters are trusted here: the desktop's own cgroup
(`/sys/fs/cgroup/desktop/cpu.stat`, `usage_usec`) as a percentage of two vCPU, and the QEMU process's time as a
percentage of one vCPU. The guest's per-process counters agree with them: in a boot of 2026-12-15, `utime` plus
`stime` of the 14 processes in the desktop cgroup summed to 121.5 and 120.0 points of one vCPU over two 52 s
windows, while the cgroup read 124.4 and 119.1, and with the page emptied 79.4 and 76.3 against 81.6 and 72.3. The
sum over each process's threads equalled its own `/proc/<pid>/stat` value (6293 against 6278 ticks, 3714 against
3714), so one line already holds the whole thread group. An 8 s busy loop inside the page added 14.2 s to its
renderer (about 8 s for the loop and the rest its usual work).

The earlier figures (a 6.4 s loop charged 0.1 s, all processes at 34 % while `/proc/stat` read 176 %) do not show a
limit of the counter. They match a reading two fields late: after the `(comm)` part is removed, `utime` and `stime`
are the line's 12th and 13th numbers, and the next two (`cutime`, `cstime`) are the time of waited-for children,
which is near zero for a loop with no children.

| What was stopped (desktop cgroup frozen, or processes stopped with SIGSTOP) | Desktop cgroup, % of 2 vCPU | QEMU, % of 1 vCPU |
|---|---|---|
| nothing (baseline) | 251.8, 233.7 | 185.6, 193.7 |
| the whole desktop cgroup frozen | 37.0 | 49.9 |
| Chromium's GPU process | 146.9 | 145.9 |
| one renderer | 257.3 | 187.9 |
| all three renderers | 2.3 | 48.6 |
| the browser process and its launcher | 224.4 | 151.9 |
| the other two renderers, the desktop's own left running | 258.8 | 189.6 |
| the other two renderers, either of the spare ones left running | 18.5, 19.1 | 63.5, 63.4 |

So the load is the desktop page's renderer and nothing else: stop it and the machine falls to the 37 % that the rest of
the system costs (kernel, Xvfb, `rudolf-display`), which is also the figure with the whole cgroup frozen.

**The page asks for no animation, but its taskbar's clock is rewritten every second.** Through `cdp-eval`
(`rudolf.debug=1`): `document.getAnimations()` is empty, no canvas draws, the moving wallpaper is off, the screensaver is
10 minutes away (the sample is at 5), no window is open, and **not one `requestAnimationFrame` call** came from the page's
own code in 24 s (a wrapper counted them). The page does change, though, and every change needs a frame. A
`MutationObserver` on the idle desktop counted 122 changes in 12 s — mostly the taskbar's tray, its clock text and date,
and the network button — but an observer cannot say who wrote them. Wrapping the DOM calls and keeping each write's call
stack can, and it names two writers:

- **`clk2()` in `desktop/base_v24.html`**, the taskbar's clock: it writes the time as the tray's `textContent`, appends
the date as a `<small>` element and sets the tray's `title`. The one-second interval just above it
  (`const clk=()=>{if(clk2())return; …}; clk(); setInterval(clk,1000)`, line 488 of that file; `clk2` is line 560) calls
  it again every second, whether or not anything else happens. In 21 s of idle it wrote the tray 28 times, and no other
  write reached the tray in that window.
- **`net31Upd()` in `desktop/net31.js`**, the taskbar's network button: it replaces that button's `innerHTML` and its
  `aria-label`. Four writes in those 21 s, which is the five-second period of the desktop's network poll.

`xfBarPx()` in `desktop/xframe62.js` also added to `#desk` twice in the same window; with no window open that is noise,
not the cause. No single loop drives any of this: it is one timer of one second and one poll of five.

**Each frame is what this VM cannot afford.** With the desktop hidden the cgroup reads 236.5 %; with every element of the
page removed it reads 123.1 %, and a loop that asks for a frame every time is then given 55.9 frames a second instead
of 11.4 (see "Who asks the page for frames" below: that is the speed an empty page answers, not a request from it). So
the frames are not
slow to request, they are slow to draw: the desktop draws in software (`--use-gl=angle --use-angle=swiftshader
--disable-gpu-compositing`, the session's software mode), and one 1280×800 frame of wallpaper, icons and taskbar costs
about 90 ms of the emulated CPU. The desktop produces 3.5 to 11 frames a second, and both vCPU are busy paying for them.

The figure in the table is therefore correct and has a cause that is not a runaway loop: **`clk2()`'s once-a-second
rewrite of the taskbar's clock keeps the page changing — it writes the same words again every second, because the clock
shows hours and minutes — and drawing one full screen of it in software is expensive in an emulated machine.**

**How much of it the tray is, measured.** On 2026-12-13, in one boot of the same 1.6.3 drive, four minutes after
`/run/rudolf/bootok`, three windows of about 121 s each: the stock page, the page with `clk2()` and `net31Upd()`
changed to write only when their text changes (the fix below), and the stock page again. The two stock windows bound
the noise.

| The page in the window | Desktop cgroup, % of 2 vCPU | The guest's `/proc/stat`, % of 2 vCPU | QEMU, % of 1 vCPU |
|---|---|---|---|
| the stock page | 240.4 | 167.5 | 174.2 |
| the tray written only when it changes | 208.4 | 157.7 | 165.1 |
| the stock page again | 241.9 | 175.2 | 180.5 |

The two stock windows agree to 1.5 points, so the 33 points between them and the middle window are the tray's: **about
one eighth of the desktop's idle cost** (0.16 of the 1.2 vCPU it spends), with about 14 points of the guest's own busy
time and about 12 points of QEMU's — some 7 % of the table's figure. Stubbing the two writers instead of changing them,
in an earlier boot of the same drive with the same counters, moved the guest's `/proc/stat` from 172.8 % to 156.8 %, the
same size of drop.

The rest of the desktop's cost, about 1.0 vCPU, is not the tray. Measured in another boot of the same drive on
2026-12-14, three windows of about 62 s, with the page as it ships (tray fix included):

| The page in the window | Desktop cgroup, % of 2 vCPU |
|---|---|
| the whole desktop | 239.9 |
| every element of the page removed (`document.body.innerHTML=''`) | 115.9 |
| ...and its three renderers stopped | 17.6 |

So the visible page — wallpaper, icons and taskbar, the tray's 33 points among them — reads as about 124 points, 0.62
of a vCPU, and 116 points are left with nothing on the screen. **That reading does not repeat**: the same emptying, done
again on 2026-12-14 with the cost split by Chromium process, took the desktop's own cgroup from 136.1 and 140.3 points
of one vCPU to 95.2 and 89.3 — about 41 to 51 points for the page's content, not 124 — and almost all of that is the
GPU process's drawing. The table above is the morning's and stays as it was measured; the measurement below is what
this page stands on.

**Who asks the page for frames (measured 2026-12-14).** Two questions: does anything in the page ask Chromium for a
frame, and which of Chromium's processes pays for the frames that are drawn. One boot of the same drive, 200 s after
`/run/rudolf/bootok`, through `cdp-eval`:

- **The page's own code asks for no frame.** `requestAnimationFrame` was wrapped in the desktop page and a
  `MutationObserver` watched its document, for 15 s: the page called `requestAnimationFrame` **0 times**,
  `document.getAnimations()` was empty, and there was no canvas and no video. The document changed 84 times in those
  15 s, 5.6 a second — the tray, the network button and their neighbours. After `document.body.innerHTML=''` it changed
  **0 times in 15 s**, and again the page asked for no frames.
- **The 55.9 frames a second of 2026-12-11 is what a loop gets when it asks for a frame every time.** With the body
  emptied, such a loop was given **49.1 frames a second** in this boot. In an earlier boot of the same drive the same
  loop got 5.1, and that page's `setTimeout(f,0)` came back only once a second: its frames were waiting on a busy main
  thread. Either way it is the speed at which an empty page answers, not a request from the page.
- **Who spends the time**, from `/proc/<pid>/stat` of every process in the desktop cgroup, with `--type=` read from its
  command line. Two windows of 40 s each, percent of **one** vCPU, where 200 is both:

| The page in the window | desktop cgroup | 4 renderers | GPU process | browser and launcher | 2 utilities |
|---|---|---|---|---|---|
| the desktop as it ships | 136.1, 140.3 | 66.5, 67.9 | 41.3, 44.0 | 14.4, 14.5 | 14.4, 13.9 |
| `document.body.innerHTML=''` | 95.2, 89.3 | 58.0, 54.0 | 0.3, 0.0 | 18.6, 17.7 | 16.3, 16.4 |

The GPU process draws the frames, and emptying the body stops it: its 41 to 44 points fall to nothing, and QEMU's own
time falls with it, from 211.7 to 172.1 % of one vCPU. The renderers lose 9 and 14 points and the browser and the
utilities gain 4 and 3, so the desktop's cost falls by 41 and 51. **So the page asks for frames only when it changes
something, and Chromium's GPU process — its software renderer, the session's `--use-angle=swiftshader` — is what pays
for them; with nothing on the page, nothing asks and nothing is drawn.** The 54 to 58 points that stay in the renderers
with an empty body are not frames: most are the page's poll timers and their calls into `rudolfd`, and part is the
renderer's own background cost (see the next paragraph).

**Which timers those are.** In another boot of the same drive, with the body emptied and four 40 s windows, the
page's `window.fetch` was wrapped so that one path, then every `/api/` path, could be refused before it reached
`rudolfd`. Every `rd()` call in `desktop/core25.js` uses `/api/`, so that wrapper is the single entry point, and the
ids of every `setInterval` and `setTimeout` were also kept so they could be cleared:

| What was blocked, empty body | desktop cgroup, % of 1 vCPU | renderers, % of 1 vCPU | QEMU, % of 1 vCPU |
|---|---|---|---|
| nothing | 96.2 | 56.5 | 210.9 |
| only `/api/events/wait` | 94.1 | 56.0 | 211.7 |
| every `/api/` request | 42.9 | 36.5 | 173.8 |
| every timer cleared | 57.8 | not counted (the desktop restarted) | — |

Blocking the long poll alone changes nothing. Blocking every `/api/` request takes the desktop's cgroup down by
53 points, the renderers by 20 and QEMU by 37. The renderers' 56 points are therefore not one timer: in the
unblocked window the page made 204 requests in 40 s, led by `portal/poll` 45, `clientlog` 44 (the error reporter in
`desktop/base_v24.html`, which stops at 200 posts), `apps/windows` 30, `game/status` 15, `devlink` 11,
`dl/incoming` 9, `mic` 9, `mobile/notes` 9, `heartbeat` 6, `net` 5, `vpn` 5, `idle` 3, `media` 3, `events/wait` 2,
`volume` 1 and `power/status` 1. With all `/api/` calls refused the renderers still keep 36.5 points; clearing timers
took the cgroup to 57.8, above the 42.9 of refusing requests, so the calls into `rudolfd` are the larger part and
the timers' own firing is not all of it. What the remaining 36.5 renderer points are is not measured.

Nothing in the benchmark was changed to measure any of this; the idle window and the two CPU counters stay as they were,
and in the windows above the only other readers are `/proc/<pid>/stat` of the guest and QEMU's own time.

**How the fix was measured, and what that does not cover.** The two new functions were not tried from a release that
holds them. This computer has no `mksquashfs`, so no layer can be rebuilt here and no drive with the fix in it can be
made. Instead their code was taken from the worktree and loaded into the running page through `cdp-eval`, which put the
new `clk2()` and `net31Upd()` in the page in place of the old ones. So the 33 points are the new code's, measured in a
boot of the old release's drive; the check that a boot of a built 1.6.4 shows the same drop is still open.

**The fix (1.6.4).** `clk2()` now builds the tray once and keeps its two text nodes: it writes the time node's text only
when the string differs (once a minute), the date element only when the day changes, and its `title` and the `--bw`
setting only when they differ. `net31Upd()` redraws the network button only when its icon or its wording changed. The
timer still runs every second and the clock still shows the hour and the minute. The page changes once a minute instead
of every second, and the idle figure falls by the 33 points above.

**What this does not say yet.** The per-frame cost on the runner's KVM is not measured: the KVM probe was dispatched
(run 48686510508, branch `fb-framesprobe`) and was still queued after 3½ hours in the runner queue. On KVM the same frame
should cost much less, and the idle figure with it; the CI run is the check for that.

## Published minimums, beside what was measured

| System | Published minimum RAM | Published minimum disk | Source |
|---|---|---|---|
| Rudolf OS 1.6.3 | 2 GB (4 GB recommended) | no installed-space figure: the install target must be "more than 4 GB" | `iso/README.TXT`, `iso/INSTALL.TXT` |
| antiX 26.1 (full) | 512 MB "recommended minimum" (256 MB with swap) | 7.0 GB (about page); 10 GB (antiX-26 FAQ) | antixlinux.com/about; the antiX-26 FAQ |
| Linux Mint 22.3 Xfce | 2 GB (4 GB recommended) | 20 GB (100 GB recommended) | the 22.3 release announcement; Mint's FAQ |
| Linux Mint 22.3 Cinnamon | 2 GB (4 GB recommended) | 20 GB (100 GB recommended) | the 22.3 release announcement; Mint's FAQ |
| Zorin OS 18.1 Core | 2 GB | 15 GB (Core) | Zorin Help, System Requirements |
| Zorin OS 18.1 Lite | 2 GB | not published for Lite (Zorin's page names Core, Education and Pro only) | Zorin Help, System Requirements |
| Lubuntu 26.04 | 1024 MiB "to install from this image" | not published | cdimage.ubuntu.com's Lubuntu 26.04 page |
| Xubuntu 26.04 | 1 GB (2 GB recommended) | 8.6 GB (20 GB recommended) | xubuntu.org/download |
| Ubuntu Desktop 26.04 LTS | 6 GB | 25 GB | the 26.04 release notes |
| Windows 11 | 4 GB | 64 GB | Microsoft Learn, Windows 11 requirements |
| ChromeOS Flex | 4 GB | 16 GB | Google's "Prepare for installation" and Flex FAQ |

Windows 11 and ChromeOS Flex are in the table with their published requirements only, marked **not measured**: both
need a licence and an installation, and neither is a live image that can be booted and left idle. They stay here as the
requirements the measured systems are meant to be lighter than.

## Running it

    python3 iso/qt/bench/weight_q.py IMAGE.iso --label "Lubuntu 26.04.1 LTS"      # an ISO, live
    python3 iso/qt/bench/weight_q.py REL-DIR --label "Rudolf OS 1.6.3 Native" --engine native
    python3 iso/qt/bench/weight_table.py results/                                 # the JSON as one table

The workflow is `.github/workflows/weight-bench.yml`: started by hand (`workflow_dispatch`), never on a push or a pull
request, one job per system (45-minute limit each), each uploading its JSON and its screenshot, and a last job gathering
them into one table. Run it twice: the two runs' numbers belong in this page, and where a system's two runs differ by
more than 10 % the page says so rather than picking one.

Images come from each project's own download site and are checked against the project's published SHA256; a mismatch
stops the job, and the same check is in `dl.sh` when the images are fetched for a local run. Downloads are antiX 26.1 full,
`linuxmint-22.3-xfce-64bit.iso`, `linuxmint-22.3-cinnamon-64bit.iso`, `Zorin-OS-18.1-Core-64-bit.iso`,
`Zorin-OS-18.1-Lite-64-bit.iso`, `lubuntu-26.04.1-desktop-amd64.iso`, `xubuntu-26.04.1-desktop-amd64.iso` and
`ubuntu-26.04.1-desktop-amd64.iso`, and for Rudolf OS its newest beta's five files against the release's own signed
list. Nothing else is downloaded, and nothing from a mirror whose checksum cannot be checked.
