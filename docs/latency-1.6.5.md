# Input delay on the native desktop: the starting point for 1.6.5

From `docs/plan-1.6.5.md`, Part 6, item 1. These numbers say how long a key, a click, a drag and the Start menu take to be on the screen
**before** 1.6.5 changes anything. Every later change of Parts 6 and 11 is measured the same way, and is kept only if it gains.

## What is measured
Each input is timed twice.

- **From outside** (`iso/qt/host/fixtures/latprobe.c`): an input is made with XTest, and a small part of the screen is read over and over
  until it changes. It works on any engine, with a compositor or without, and it is the number that counts.
- **From inside** (`rudolf-native`, `lat_*`): from the X server's own time of the event to the frame painted and the X server done with it.
  It also gives the **wait**: the part before the desktop had the event, which grows when its main loop is held up (item 4). It is off
  unless a test (`RUDOLF_NATIVE_LAT=FILE`) or the native Task Manager asks for it. Keys on the sign-in and lock screens are never timed or
  counted.

| Case | The input | What must change on the screen |
|---|---|---|
| click-icon | a click on a desktop icon | its name turns blue |
| key-app | a letter typed in Notepad | the letter (WebKit's drawing) |
| menu, menu-super | the Start button, the Super key | the first change anywhere in the menu's place |
| key-search | a letter typed in the Start menu's search | the results |
| drag | the pointer moved with a title bar held | the window at its new place |
| drag-behind | the same | the desktop drawn again where the window was |

"On the screen" is the time to the first change; "done" is the time to the last, which for the Start menu is the end of its opening animation.

## Under Xvfb, on GitHub's runner
1920x1080, no graphics card. main at 8f64e88e and this change in turns on the same machine, from outside with the readout off, 60 inputs a
case each time (`lag165-check.yml`, run 51805515818); then this change with the readout on, 100 inputs. Milliseconds, medians.

| Case | main, 1st | this, 1st | main, 2nd | this, 2nd | main's p95 | main, done | with the readout on: outside | inside | wait |
|---|---|---|---|---|---|---|---|---|---|
| click-icon | 5.6 | 5.4 | 5.4 | 5.4 | 7.6, 7.0 | 5.6 | 4.7 | 5.8 | 1.4 |
| key-app | 5.0 | 4.9 | 4.9 | 4.8 | 5.6, 5.6 | 5.0 | 4.8 | 6.1 | 1.5 |
| menu | 36.6 | 36.5 | 36.7 | 36.4 | 37.4, 37.3 | 228.3 | 36.7 | 9.5 | 1.8 |
| menu-super | 35.8 | 36.1 | 36.1 | 36.4 | 36.4, 36.9 | 226.1 | 36.3 | 7.0 | 1.7 |
| key-search | 3.4 | 3.3 | 3.4 | 3.2 | 7.3, 6.5 | 22.1 | 2.8 | 4.9 | 1.5 |
| drag | 0.5 | 0.5 | 0.5 | 0.5 | 0.6, 0.6 | 0.5 | 0.5 | 1.5 | 1.2 |
| drag-behind | 5.0 | 4.7 | 5.0 | 4.8 | 5.2, 5.2 | 5.0 | 4.7 | 1.6 | 1.3 |

The change costs nothing that can be measured: in turns, main and it differ by 0.3 ms at most.

## In QEMU, on the native desktop of 1.6.4
The release 2026122510 (1.6.4 stable) with this change's rudolf-native in place of its own; 1280x800, QEMU's plain graphics card, no GPU,
KVM; 100 inputs a case in five rounds; two runs on two machines (51799305919, 51805515818). Milliseconds.

| Case | p50 | p95 | the rounds' p50 | done | inside | wait |
|---|---|---|---|---|---|---|
| click-icon | 6.8, 8.4 | 8.8, 11.0 | 6.8-6.9, 8.3-8.4 | 6.8, 8.4 | 7.2, 8.7 | 0.9, 1.2 |
| key-app | 16.3, 17.2 | 22.7, 24.0 | 14.5-17.3, 16.7-18.3 | 16.3, 17.2 | 17.2, 17.2 | 1.3, 1.6 |
| menu | 38.0, 38.6 | 39.4, 40.4 | 37.8-38.1, 38.4-39.1 | 240.0, 242.1 | 15.2, 16.9 | 1.8, 2.0 |
| menu-super | 37.2, 37.7 | 38.9, 40.2 | 37.0-37.6, 37.6-38.2 | 236.7, 239.2 | 12.6, 14.5 | 1.6, 1.8 |
| key-search | 3.5, 4.4 | 5.5, 6.2 | 3.3-3.9, 4.0-4.6 | 24.8, 25.5 | 15.8, 17.9 | 1.3, 1.6 |
| drag | 1.1, 1.1 | 2.7, 3.0 | 0.9-1.6, 0.9-1.6 | 1.1, 1.1 | 1.6, 1.8 | 1.2, 1.4 |
| drag-behind | 4.8, 5.0 | 6.4, 6.3 | 4.8-5.0, 5.0-5.0 | 4.8, 5.0 | 1.6, 1.9 | 1.3, 1.4 |

(key-search from inside also has the BackSpace that puts the list back, which draws more; from outside only the letter is timed.)

## How steady they are
- **Two builds in turns on one of GitHub's machines: within 0.3 ms.** So a gain of 1 ms can be seen there, and that is where changes are
  compared.
- The rounds of 20 within one run: within 0.5 ms under Xvfb on GitHub, within 3 ms in QEMU, the letter in Notepad the least steady.
- From one machine to another: up to 1.6 ms in the two QEMU runs. A number is never compared with one from another day or machine.
- On a busier cloud machine with two processors the same comparison in turns moved by up to 2 ms by itself. A gain smaller than that is not
  believed from there.
- The slowest single input can be far off (up to 171 ms in QEMU, on machines shared with others): medians and p95 are compared, not the
  slowest.
- No miss: every input made was seen on the screen, in every run.

## What they say already
- **The Start menu shows nothing for about 38 ms, although its first frame is painted after 7 to 17.** The first frames of its opening
  animation change too little on the screen to be seen by latprobe (8 pixels by more than 24
  of 255). It is all there after about 230 ms; the opening animation itself lasts 200.
- **A letter in Notepad takes 16 to 17 ms in QEMU, against 5 under Xvfb.** Why is not known yet. One difference: the test under Xvfb has
  WebKit draw with the processor only (`--draw=soft`), and the release chooses for itself. To be looked at before item 3.
- **Behind a dragged window the desktop is drawn again about 4 ms after the window has moved.** A compositor (Part 11) should end that, with
  both changing in the same frame.
- **The main loop is free when nothing else goes on** (a wait of 0.5 to 2 ms). These cases do not show what a slow answer from rudolfd does
  to it, because the stand-in answers at once: item 4 measures that by itself (below).
- **The state file was already written only for tests** (`RUDOLF_NATIVE_STATE`), so that half of item 4 is done. With it on, a key in
  Notepad takes about 1 ms longer, so it is not written while anything is timed.

## Item 4, first half: the regular questions to rudolfd, off the drawing thread
Until now the thread that draws asked rudolfd its regular questions itself (settings, network, volume, battery, microphone...: some twenty in
ten seconds) and could do nothing else until each answer came. A thread of its own asks now.

**In QEMU, the beta 2026122518 with the real rudolfd** (run 51885639017): the same source built twice, once with `-DPOLL_HELD` (it asks as before), in
turns on one machine; 240 letters and 240 steps of a drag each turn. Milliseconds.

| Turn | the drawing thread waited for rudolfd | letter p50, p95, slowest | drag p50, p95, slowest |
|---|---|---|---|
| 1, as before | 1958 in 145 s | 15.2, 22.1, 104.7 | 1.4, 2.7, 48.6 |
| 2, this change | 0 in 146 s | 15.6, 22.4, 27.9 | 1.2, 1.4, 6.0 |
| 3, as before | 2090 in 146 s | 15.2, 23.7, 143.2 | 1.4, 2.8, 57.9 |
| 4, this change | 0 in 145 s | 15.4, 22.2, 28.7 | 1.3, 2.7, 3.0 |

So on a computer with nothing else to do the usual letter is no quicker: what goes is the stall now and then. The longest single waits
before were `power/status` (52 ms, every 10 s), `mic` (13 to 91) and `volume` (11 to 13).

**Under Xvfb, with every answer of the stand-in rudolfd made late** (run 51874261249; main at 4a7f20cc and this change in turns, 120 inputs each):

| Every answer late by | | letter p95 | letter slowest | drag p95 | drag slowest | not seen within a second (of 240) |
|---|---|---|---|---|---|---|
| 30 ms | main | 42.9, 35.0 | 763, 754 | 29.4, 16.9 | 299, 345 | 0, 0 |
| | this | 4.8, 5.0 | 5.9, 5.6 | 0.5, 0.4 | 0.9, 0.8 | 0, 0 |
| 250 ms | main | 654.5, 650.8 | 927, 997 | 392.4, 390.5 | 905, 611 | 61, 61 |
| | this | 4.8, 4.5 | 5.4, 4.7 | 0.5, 0.4 | 0.8, 0.8 | 0, 0 |

With rudolfd stopped altogether a letter and a drag are as quick as ever (`poll165_t.sh` 12). With answers at once the seven cases above are within
0.3 ms of main's (medians). It costs 0.2 MB (97.5 MB against 97.3, the sign-in screen) and no more of the processor (0.74 and 0.81 s a
minute against 0.84 and 0.81).

## Item 4, second half: the pop-ups, the sliders and the power dialog
A pop-up of the tray waited for rudolfd before it opened, and the volume's slider at every step of the pointer. They open at once now with what
is known and are drawn again when the answer is in; of the slider's values only the newest waits. Both as the page does it.

**Under Xvfb** (one machine, main at cc06345b and this change in turns, two turns each, 30 inputs a turn; 1280x800). Medians, ms:

| Every answer late by | | volume | quick settings | network | a step of the slider |
|---|---|---|---|---|---|
| 0 | main | 144.2, 145.0 | 144.5, 145.2 | 153.3, 149.7 | 5.6, 5.5 |
| | this | 145.3, 145.0 | 142.3, 147.1 | 150.0, 150.1 | 3.2, 3.7 |
| 30 ms | main | 174.4, 175.8 | 237.5, 235.2 | 212.2, 208.8 | 35.3, 35.4 |
| | this | 146.6, 145.5 | 141.4, 145.8 | 146.4, 150.3 | 3.2, 3.1 |
| 250 ms | main | 394.0, 395.5 | 895.1, 897.4 | 657.5, 649.5 | 96.4, 97.7 |
| | this | 143.7, 144.3 | 141.7, 142.0 | 145.6, 145.6 | 2.9, 2.7 |

The two turns of one build agree within 5 ms for the pop-ups and 0.5 ms for the slider. **With answers at once a pop-up is no quicker:** its first
145 ms are its opening effect, which shows nothing just above the taskbar until then (to be looked at with item 3).

**In QEMU, the newest beta with the real rudolfd** (runs 51953456691 and 51953438365, two machines; main at de9bc3ca and this change in turns, two
turns each, 48 inputs a turn). Medians, ms, the two turns of each machine:

| | main | this |
|---|---|---|
| a step of the volume's slider | 17.4, 17.3; 14.4, 14.2 | 2.3, 2.6; 1.9, 2.0 |
| the slider's p95 | 25.2, 19.9; 17.6, 15.9 | 4.0, 3.6; 2.3, 2.8 |
| quick settings | 95.9, 94.8; 71.0, 73.2 | 23.3, 22.2; 20.3, 24.5 |
| the volume's pop-up | 152.0, 152.4; 149.0, 146.8 | 144.7, 143.9; 144.4, 142.5 |
| the network's pop-up | 151.7, 152.6; 146.7, 148.6 | 144.4, 144.8; 142.4, 142.5 |

The drawing thread waited for none of these questions with this change. The quick settings' median is not steady: their first pixels are seen either
at about 20 ms or, with the opening effect, at about 150 (the rounds of one turn differ by up to 124 ms), on both builds; the gain there is
main's wait for the modem's state, about 50 ms each time (38 to 52 by machine).

**What follows a change of the settings, measured and left as it is:** the theme switched four times made the drawing thread wait 99 to 179 ms in
all with this change (the settings, the catalogue, the icons' places and the pages' storage read again), 25 to 45 ms a switch, in pieces
mostly under 6 ms, the longest 28.9. The catalogue is read seven times for one switch: that is for item 3 to look at. A wallpaper of one's own was
not measured. Signing out and locking wait as before.

## Item 6: while other programs keep the computer busy
The cases above are on a computer with nothing else to do. Here other programs take the processors meanwhile (`load165.c`): **cpu**, four that only
compute; **build**, four chains of short programs, as a build is; **game**, one at 60 frames a second, 6 ms of work each; **copy**, a 300 MB file
copied over and over. Four cases: a letter in Notepad, the Super key, a drag, and the desktop drawn again behind it.

**In QEMU, the beta 2026122623, native desktop, two processors** (run 52050114056, one machine): main's start-up files; the same started with
`preempt=full` turned on; and this change (the desktop, its pages, the X server and rudolf-display at priority -5, `desktop-first`). Each system was
started twice, in turns (main, this, this, main), 40 inputs a case each time. Milliseconds, the two turns:

| Load | | letter p50 | letter p95 | Start menu p95 | behind a drag p50 | behind a drag p95 | the other programs, steps a second |
|---|---|---|---|---|---|---|---|
| cpu | main | 23.5, 25.4 | 36.0, 38.6 | 45.1, 54.2 | 11.1, 11.5 | 15.1, 13.6 | 1426, 1419 |
| | full | 25.1, 24.7 | 35.2, 33.9 | 47.1, 48.5 | 11.2, 12.0 | 13.9, 13.9 | 1425, 1424 |
| | **this** | 24.3, 23.3 | **31.3, 30.1** | **41.5, 42.2** | **7.0, 6.6** | **8.8, 8.2** | 1409, 1413 |
| build | main | 26.2, 24.0 | 33.3, 33.4 | 50.7, 55.0 | 11.9, 12.4 | 14.0, 15.0 | 279, 279 |
| | full | 24.4, 24.3 | 34.0, 30.0 | 53.4, 44.2 | 12.3, 12.9 | 15.8, 16.3 | 280, 279 |
| | **this** | 22.6, 22.9 | **29.4, 30.1** | **43.6, 42.6** | **6.9, 7.0** | **8.1, 8.3** | 278, 278 |
| game | main | 18.8, 17.7 | 24.1, 23.7 | 40.3, 40.7 | 5.6, 5.7 | 7.7, 8.2 | 60 frames, none late |
| | **this** | 18.1, 17.7 | 23.8, 24.6 | 40.3, 39.7 | 5.6, 5.5 | 7.1, 6.7 | 60 frames, one late |
| nothing | main | 16.5, 17.1 | 23.6, 21.7 | 40.0, 39.6 | 5.6, 5.6 | 5.9, 7.0 | |
| | **this** | 15.7, 17.0 | 23.5, 23.2 | 39.8, 39.9 | 5.6, 5.6 | 5.8, 5.8 | |

**The same again on another of GitHub's machines** (run 52064232852, about half as fast; without `full` and the copy):

| Load | | letter p50 | letter p95 | Start menu p95 | a drag p95 | behind a drag p50 | behind a drag p95 | the other programs |
|---|---|---|---|---|---|---|---|---|
| cpu | main | 22.2, 20.4 | 32.5, 29.2 | 49.8, 38.8 | 5.0, 4.8 | 9.1, 7.9 | 11.6, 9.3 | 754, 765 |
| | **this** | 20.2, 20.1 | 26.4, 27.2 | 40.3, 42.2 | **3.0, 3.2** | **5.2, 5.5** | **6.6, 7.6** | 759, 758 |
| build | main | 24.1, 18.1 | 33.3, 27.5 | 47.0, 45.1 | 5.4, 5.3 | 9.8, 7.9 | 13.1, 12.2 | 148, 151 |
| | **this** | 19.1, 22.8 | 29.8, 31.0 | 39.2, 40.7 | **3.7, 3.3** | **5.0, 5.0** | **6.7, 6.0** | 150, 150 |

(In the first run a drag's p95 was 4.8 and 5.1 on main and 3.4 and 3.2 with this under cpu; 4.0 and 4.9, then 3.8 and 3.0, under build.)

- **Kept: the desktop before background work.** What holds in every turn of both runs: the desktop behind a dragged window is drawn again in 5 to 7 ms
  instead of 8 to 12, and the slow steps of a drag are 0.2 to 2 ms sooner. **Likely, not certain:** the slow letters (p95)
  and the slow Start menus come sooner, but in the second run one turn of main's was quicker than both of this one's (letters under build, 27.5; Start menu under cpu, 38.8). The usual letter shows no gain that can be told.
  The other programs do about 1 % less at most. With a processor free, with the game and with the copy nothing changes that can be told.
- **The Start menu's median says little here:** its first frame that can be seen comes at about 23 or about 37 ms, and a busy computer only changes which (main's 29.8 in
  one turn of the second run). The whole menu is there no sooner for it.
- **Chromium mode** (a key from QEMU's keyboard to the page's next frame, 199 keys a turn): with cpu 9.2 and 8.9 ms on main, 8.6 and 8.7 with
  this; with build 8.9 and 9.3, then 8.5 and 8.4; the slowest 17.1 to 22.1, then 16.1 to 17.2; with nothing 7.9 and 7.9, then 8.0 and 8.0. Little to gain: Chromium
  sets about two thirds of its threads back to 0 itself. Lite was not timed.
- **Left out: `preempt=full`.** No case is better in both turns by more than its spread, with any load, and Chromium mode's key was 0.3 to 1.6 ms slower
  while the processors were taken (run 52036253778). It agrees with 1.6.1's measurement of the page (docs/plan-1.6.2.md).
- **Under Xvfb**, six turns each on a cloud machine with two processors, the same direction and less steady: behind a drag p95 9.8 ms at 0, 8.2 at -5, 5.3 at -10
  (cpu); 9.8, 6.8, 7.2 (build). -10 stays what Task Manager gets (Ctrl+Alt+Del).
- latprobe itself runs as a real-time program there and looks at the screen once a millisecond (`--nap 1`), so that the measuring is not what waits;
  these figures are not to be set beside the tables above.
- Rudolf OS's kernel has no `autogroup` (sharing among sessions), which other systems have: a priority counts among all programs. The check under
  Xvfb turns it off meanwhile.

## Item 6: a disk that turns, while another program uses it
A spinning disk has one arm. With the kernel's own choice (`mq-deadline`) a program that copies or writes keeps it, and what a person asks for waits behind it.
BFQ gives each program its share of the disk in turn. It is built into the kernel now (27 KB larger) and udev gives it to the disks that turn inside the
computer (`90-rudolf.rules`), never to an SSD, an NVMe disk or a USB drive (a USB stick often says that it turns).

**In QEMU, the beta 2026122623's layers with this tree's kernel and udev rules** (runs 52198174324 and 52256179298, each on two of GitHub's machines; two processors, 4 GB; the
system itself on the disk). A runner has no such disk, so the disk is a model (`slowdisk165.c`): 7200 rpm, the head's way 8.5 ms on average, 120 MB/s, 32 MB of cache, the nearest
of the requests it holds first. Alone it gives 112 MB/s in a row and, tried by itself, 13.6 ms for a small piece somewhere (8.0 with 16 asked for at once). Both schedulers in turns on
one start of the system, there and back, four of each in a run, so eight of each; nothing of what is opened is in memory. Medians of the eight, and the least and the most:

| Meanwhile | | a large program started (Chromium), s | a folder of 48 pictures read, s | a small file saved, ms | the slowest of 15 saves, ms | the other program, MB/s (the two runs) |
|---|---|---|---|---|---|---|
| a file copied over and over | mq-deadline | 31.5 (25.3-34.9) | 6.42 (5.53-9.75) | 384 (331-470) | 2767 (1617-3017) | 42.4, 41.1 |
| | **BFQ** | **15.0** (7.4-23.0) | **0.78** (0.39-**7.80**) | 398 (326-489) | 1854 (1342-2231) | 35.9, 38.0 |
| a large file written | mq-deadline | 57.6 (49.5-66.6) | 16.87 (11.57-19.77) | 2484 (1725-3180) | 5095 (4336-5544) | 90.1, 90.5 |
| | **BFQ** | **22.7** (16.0-46.8) | **0.70** (0.49-1.16) | **1078** (911-1618) | **2895** (2330-3416) | 80.9, 77.8 |
| 6000 files read (a search, a backup) | mq-deadline | 7.1 (6.9-7.4) | 1.63 (1.38-1.96) | 56 (50-59) | 98 (75-144) | 8.2, 8.5 |
| | **BFQ** | 6.8 (5.7-7.7) | **0.50** (0.40-0.74) | 59 (53-67) | 108 (84-204) | 8.7, 8.4 |
| nothing | mq-deadline | 4.3 (4.0-4.6) | 0.50 (0.37-0.89) | 25 (17-25) | 54 (30-75) | |
| | BFQ | 4.5 (3.9-5.2) | 0.47 (0.35-1.46) | 25 (25-34) | 66 (36-99) | |

- **Kept: BFQ, for disks that turn.** While something copies or writes, every start of the program was sooner than every start without BFQ: about half the time beside a copy (11.8 s for
  32.7 in the first run, 17.2 for 26.8 in the second), about two fifths beside a large write. A folder opens in an eighth of the time beside a copy and in a twentieth or so beside a large write (medians).
- **Not every time:** one folder of the eight beside a copy took 7.8 s with BFQ, as long as without it. Why is not known.
- **What it costs:** the program that copies or writes does 8 to 15 % less meanwhile, and with the disk otherwise idle a large program starts 0.2 to 0.3 s later (medians, both runs).
- The save beside a copy gains nothing that can be told (its median), and a program's start beside a search little if anything.
- **A third run agrees** (52276697423): beside a copy the program starts in 16.8 s (28.9 without BFQ) and the folder opens in 0.7 s (7.1; the slowest 3.4); beside a large write 22.4 s (51.0)
  and 1.1 s (15.4); the other program does 12 to 15 % less.
- It is one model of one disk, not a real one: how much a real computer gains is the owner's check below.

## Item 6: while the memory is short
**In QEMU, the beta 2026122815, native desktop, 3.4 GB, two processors** (run 52418983370; `mem165.py`): four programs with memory like a browser's pages, a game (1.2 GB, a quarter of it
touched each second) and a call, together 0.7 or 1.3 GB more than there was. The ways in turns on one start, there and back, four turns each. Two things are timed: the Start menu for one who comes
back after 25 s of leaving the desktop alone (four times a turn), and the Start menu and the desktop behind a dragged window used one after another. Milliseconds; for the stalls (every program
waiting for memory at once, PSI "full", in 412 s) seconds:

| Too much by | | coming back: the 16, median (least-most) | Start menu p50, the turns | behind a drag p50 | stalls, the turns |
|---|---|---|---|---|---|
| 0.7 GB | as it is | 60 (37-179) | 36.7-37.2 | 4.3 | 13.5-14.2 |
| | the X server's own memory kept | 58 (35-133) | 36.4-37.9 | 4.3-4.4 | 13.6-14.6 |
| | lz4 for zstd | 62 (30-146) | 37.1-38.3 | 4.3-4.4 | **9.9-10.4** |
| 1.3 GB | as it is | 71 (38-249) | 36.5-37.6 | 4.3-4.4 | 17.9-19.2 |
| | the X server's own memory kept | 87 (37-181) | 36.6-37.5 | 4.3 | 18.9-19.3 |
| | lz4 for zstd | 83 (32-230) | 36.2-37.4 | 4.3-4.4 | **13.6-15.1** |

- **The memory being short does not freeze the native desktop as it is:** used, it answers as with memory to spare; left alone, its menu is there within a quarter of a second.
- **Left out: a memory group for the X server and rudolf-display** (as the desktop has one, `memory.low`, here 212 MiB). No case is better, and as much of the X server's was read back from the swap (2200 to 4300 pages a turn, 2300 to 5500 without).

**lz4 beside zstd once more, with a letter in Notepad for one who comes back** (run 52471538375, another machine, 1.3 GB too much, five turns each; milliseconds, median and least-most):

| | the letter (15) | the Start menu (20) | Start menu p50 in use, the turns | stalls in 346 s, the turns |
|---|---|---|---|---|
| zstd (as it is) | 361 (62-832) | 130 (31-498) | 38.0-39.7 | 27.4-30.3 |
| lz4 | 198 (30-1197) | 108 (28-411) | 39.0-39.9 | **18.8-20.3** |

(One letter of each, at under 8 ms, is most likely the blinking caret and not counted in the least.)
- **Left out: lz4.** Every program together stalls a quarter to a third less, in every turn of three runs, but what the desktop itself takes cannot be told from zstd's: the spread is larger than
  the difference, and lz4's slowest letter is the slowest of all. And it packs less than zstd (1.6.1's measurement, docs/plan-1.6.2.md), so the memory would run out sooner. For the owner to
  overrule: it would help a game beside many tabs more than the desktop.
- **A letter while in use is not measured:** in QEMU the keys that XTest makes do not reach Notepad once it has opened the Start menu, with memory to spare too. Keys from QEMU's own keyboard do, and
  with the memory short "abc" was on the screen within a second, both times it was tried (run 52467349024).

## Item 6: the memory used up
What if there is none left, the swap full too? The kernel then ends a program, and it chooses by size, unless told otherwise. The memory guard told it to end Chromium mode's desktop last, and nobody
the same of the native one, which is a program like any other to it, with every window in it. In QEMU (3.4 GB, Notepad open, runs 52463499014 and 52471538375 for the release's guard), programs of 40 MB were started
one after another until the kernel had ended some (at about 130); the desktop took 100 to 215 MB:

| Memory guard | turns | the desktop | ended |
|---|---|---|---|
| the release's (2026122815) | 4 | **lost in all 4**, always the second to go | a page's process, then rudolf-native |
| **this one** | 12 | **kept in all 12** | pages' processes and the small programs |

(Six of the 12 were meant to be this guard's turns; in the other six the test had failed to put the release's guard back, which was seen by the desktop's place among what is ended last, -800, on
record for all 12. They count for this guard and not against the release's. Run 52443669931 is the third.)
- **Once more, by the check in its final form** (run of #1656, `mem165-check.yml`): lost in 3 turns of 3 with the release's guard, kept in 3 of 3 with this one.
- **Kept.** It costs nothing: one number per process, set by the guard's round of every 5 s. A page's process can still be ended, and then its window is empty until it is opened again.

**USB autosuspend: looked at, nothing to change for keyboards and mice on a cable or a receiver.** Linux leaves them on unless something asks otherwise, no script of Rudolf OS's does, and of
the devices udev's list (`60-autosuspend*.hwdb`, Ubuntu 24.04's) lets sleep, the only ones it names as keyboards or mice are the Surface Pro (2017) Type Cover and
QEMU's own. The list does let many built-in Bluetooth adapters sleep, so a Bluetooth mouse may be a moment late after it has lain still: not measured, it needs real hardware.

**The processor's boost on input: not built.** QEMU has no frequency driver, so no gain can be shown here; it stays out unless a measurement on a real computer asks for it.

## Item 2: when the compositor paints
The native desktop's own compositor (off until an account turns it on in Settings › Display) made everything later: a click on an icon 27 ms instead of 8 (docs/compositor-1.6.5.md, 21). Two causes,
both ended here (`nc_when` in `iso/sys/native-comp.inc`); with the compositor off nothing changes.

1. **Painted too early.** What a click changes comes in several steps some ms apart. Painted at the first, the rest waited for a refresh more. Now it paints shortly before the refresh, with all that came by
   then: 2 ms and one and a half times what a paint takes before it (3 to 4 ms here), sooner for some seconds if a refresh is missed. A small change that comes later than that is still tried for the same refresh.
2. **Waited for a refresh that does not exist.** Where the X server has none to go by (the software display, a virtual machine, a card without), Present makes one up, and a picture handed to it waits half of one to one and a half.
   Such a clock is known by its own numbers now, and the picture is put on the screen at once: twice running after a rest, at least 3 ms apart, then 60 times a second at most.

**Two steps 6 ms apart, how long the second takes to be on the screen** (`late165_t.sh`, a cloud machine with two processors, 1920x1080; 60 times each, three to five runs; medians, ms). The screen with a refresh is Xorg's dummy driver with one of
its own, exact as a graphics card's (`fixtures/vbldrv.c`); "at once" is the same source painting as before (`-DNC_AT_ONCE`):

| | at once, as before | now | pictures painted a round, before and now |
|---|---|---|---|
| a refresh, 59.94 a second | 20.0-20.5 (p95 25.8-26.3) | **9.5-12.2** (17.7-20.1) | 3.1, 2.5 |
| no refresh to go by | 25.7-26.3 (34.2-35.2) | **0.3-0.4** (0.3-0.5) | 3.1, 3.1 |

**The seven cases, main's build and this one in turns on one of GitHub's machines, the compositor on** (run 52673450516, `lag165-check.yml`'s job `late`; 64 inputs a case each time; medians, ms; both turns):

| Case | a refresh: main | this | no refresh: main | this | no compositor at all (two kinds of screen) |
|---|---|---|---|---|---|
| click-icon | 15.2, 15.0 | 15.2, 14.4 | 23.8, 23.9 | **6.9, 7.0** | 5.5, 5.5 |
| key-app | 12.6, 12.8 | 13.4, 13.5 | 22.6, 22.1 | **5.4, 5.5** | 5.1, 4.9 |
| menu | 62.2, 61.3 | **46.3, 47.2** | 61.8, 61.8 | **42.5, 42.4** | 36.7, 36.7 |
| menu-super | 60.4, 59.9 | **46.0, 45.8** | 60.6, 61.4 | **40.0, 40.1** | 36.0, 36.0 |
| key-search | 11.4, 11.8 | 12.4, 11.2 | 19.8, 20.4 | **3.5, 3.5** | 3.3, 3.5 |
| drag | 9.6, 9.9 | 9.8, 10.0 | 16.7, 16.9 | **1.0, 1.0** | 0.5, 0.5 |
| drag-behind | 9.9, 9.6 | 9.6, 9.9 | 17.0, 16.5 | **1.0, 1.0** | 4.7, 4.8 |

The rounds of 16 within a turn differ by up to 4 to 5 ms on a screen with a refresh (when in the refresh the input falls), and by 0.3 to 0.9 without. An earlier run on another machine (52661918869, before the windows' shadows)
says the same: menu 58.3 and 58.9 to 46.3 and 46.5; without a refresh a click 21.0 to 4.4, a letter 21.2 to 4.2, a drag 17.0 to 0.4.

A third run, on the branch as it was merged (job 163087934257): with a refresh a letter 12.9, 13.9 (main) and 13.1, 12.7, the Start menu 59.6, 61.1 and 46.5, 46.0; without one a click 25.6, 24.4 and 8.4, 8.4, a drag 16.2, 17.0 and 1.1, 1.1.

- **Kept.** On a screen with a refresh the Start menu's first visible frame comes 12 to 16 ms sooner, in every turn. What is drawn in one step (a letter, a drag, an icon) gains nothing and loses nothing that can be told: it waits for the refresh as
  before, half of one on average. A single change by itself, 400 times, twice each: 9.2 and 9.3 ms at once, 9.4 and 9.4 now; 40 ms after another, 8.9 and 9.2, then 9.0 and 9.0.
- **Without a refresh** the compositor costs almost nothing any more, and a dragged window and the desktop behind it are both there within 1 ms: without a compositor the desktop behind follows some 3 ms after the window.
- It does not wake when nothing changes, and a video behind another window still costs no paint. With the processors taken it is never put off: what comes too late for its time is painted at once (50 to 60 a second in that test).
- A monitor that is switched off, and an X server that says nothing more: half a second still, once, as before; then by the clock, and by the refresh again when it is back.
- **A mistake on the way:** a change that came just before the refresh was put off for a whole one. It made a letter 2 to 3 ms later at first, and 0.7 ms in the run of the table (key-app); such a change is painted at once now, as before, and
  the single change above was measured after that.
- **Not measured: a graphics card.** What the card itself needs after the X server is done is not in the 2 ms. If it needs more, a picture comes a refresh later, as it did before.
- **The rest of item 2:** *TearFree:* nothing of Rudolf OS's turns it on, so there is nothing to turn off. *Page flips:* left as it is, a copy at the refresh; flips want a second picture of the screen's size (8 MB at 1920x1080), and what they gain can only be seen
  on a graphics card. *A full-screen window* is drawn straight already (docs/compositor-1.6.5.md, 8). *The pointer* is the X server's, on the card's own plane where its driver has one: nothing turns that off; to be looked at on real hardware.

## Item 6: a real-time slice for the compositor
The plan allows the compositor, and only it, a small real-time slice. Would it gain anything? Since item 6's first change it runs at -5, as all of the desktop does. The compositor on, a screen refreshed 59.94 times a second
(`fixtures/vbldrv.c`), a cloud machine with two processors and a 6.18 kernel, four turns there and back; every processor taken three ways: `cpu` (four programs that compute, at 0), `build` (four builds), `pages` (the same four at -5,
as a page of the desktop's own that computes has it). Three ways to run it: as it is; the compositor round robin at 1, the smallest there is; and the X server so too, only to see where the time goes. `LAG165_COMP=1 LAG165_RT="rr rr+x" LAG165_LOADS="cpu build pages" LAG165_TURNS=4
LAG165_VBL=59.94 sh lag165_t.sh`. Milliseconds, the median of the turns' medians and the least and most of them:

| Meanwhile | | a letter | the Start menu | a drag | behind it | a window drawing 400 times a second: pictures a second; a refresh late, of 2400 |
|---|---|---|---|---|---|---|
| cpu | as it is | 15.4 (13.2-16.9) | 50.0 (49.2-51.7) | 11.4 (10.9-13.3) | 11.2 (10.6-11.8) | 59.5-59.9; 4 |
| | real-time | 17.2 (12.9-18.9) | 51.0 (49.9-51.4) | 11.0 (9.9-11.8) | 11.6 (10.5-12.3) | 59.6-59.9; 4 |
| | and the X server | 16.4 (15.5-18.7) | 50.2 (48.9-53.8) | 10.1 (10.0-10.8) | 10.7 (9.8-11.3) | 59.9; 0 |
| build | as it is | 16.9 (14.9-17.5) | 50.2 (48.7-52.1) | 10.1 (8.5-11.1) | 11.1 (8.6-13.1) | 59.6-59.8; 2 |
| | real-time | 15.7 (14.9-19.1) | 52.9 (51.7-54.2) | 9.9 (9.8-12.2) | 11.8 (10.6-13.2) | 59.7-60.0; 6 |
| | and the X server | 16.4 (14.7-16.8) | 49.1 (48.1-52.7) | 9.9 (9.9-12.2) | 10.2 (9.8-10.8) | 59.9-60.0; 0 |
| pages | as it is | 20.9 (19.4-23.6) | 55.0 (53.0-57.4) | 10.4 (9.3-12.6) | 11.2 (10.0-12.9) | 59.7-59.8; 7 |
| | real-time | 19.7 (14.9-26.4) | 56.4 (50.0-59.9) | 10.7 (10.4-13.1) | 11.7 (10.5-13.5) | 59.9-60.0; 1 |
| | and the X server | 19.6 (18.4-24.1) | 51.5 (50.1-56.7) | 10.9 (10.1-12.0) | 9.8 (9.6-10.2) | 59.9-60.0; 0 |

- **Once more on one of GitHub's machines** (run 52778122148, `cpu` and `pages`, four turns): the same. With `pages`, as it is and real-time: a letter 20.6 (18.5-21.9) and 20.1 (19.0-22.4), the Start menu 54.9 (53.5-56.1) and 55.7 (52.6-57.1), a drag 12.6 (9.3-14.1) and 11.2 (10.9-11.9); pictures 59.6 to 60.0 a second and 59.8 to 59.9, 3 and 4 of 2400 late.
- **Left out: the real-time slice.** Nothing a person does is on the screen sooner by more than its spread, with any load. At -5 the compositor already paints 59.5 to 60 of 60 pictures a second with every processor taken; six fewer in 2400 would come late
  beside pages that compute, and none fewer beside other programs. What little there is to gain is the X server's, which the plan does not give it (a fault in it at that priority could hold the whole computer). With this, item 6 is finished.

## Item 3: a window dragged, and its shadow
**Found:** without the compositor, as everybody has it today, the desktop draws the windows' shadows into its own picture. Each time any part of it was uncovered it made every open window's shadow anew, as large as the window, and blurred it; and
each window a dragged one passes over sent its whole frame to the X server, though only its title bar and edges can be seen. The shadow of the dragged window itself was put right only when the button was let go: until then a row of old ones lay behind it.
Now one small picture serves all windows (its edges drawn as long as each needs), the desktop is drawn again only where a shadow has changed, at each step; a frame is sent as its bar and edges; and of several moves waiting only the newest counts.

`drag165_t.sh`, six windows of 1100x650 open, one dragged; Xvfb, a cloud machine with two processors, main's rudolf-native (ed04b00e) and this; four times 80 steps each:

| | main | this |
|---|---|---|
| rudolf-native's processor time for a step of a drag, ms | 16.2-16.3 | **2.3-2.8** |
| for a step of a new size, ms | 8.6-9.0 | **3.1-3.5** |
| 1000 moves, one a millisecond (a gaming mouse), sizing: how long after the last the window has that size, ms | 1087 | **9** |

- **On one of GitHub's machines** (run 52778059642, main and this the same way): a step of a drag 15.8 to 16.0 ms, now 1.2 to 1.3; of a new size 8.0 to 8.3, now 1.7 to 2.0; after 1000 moves 569 ms behind, now 7. With one window open (run 52793047555, two turns each) the desktop behind it 3.8 and 3.8 ms, now 0.9 and 1.2; the other cases the same within their spread.
- 16 ms is a whole refresh: with several windows open the desktop could not keep up with a drag at 60 a second, and now it can.
- **With one window open too:** the seven cases, main and this in turns (Xvfb, 48 inputs a case each time; medians, ms, both turns): the desktop behind a dragged window 5.2 and 4.5, now **1.6 and 1.7**; the drag itself 2.1 and 2.6 (its rounds 0.7 to 3.6 apart), now 1.6 and 1.6 (1.6 to 1.7).
  The others are the same: the Start menu 38.9, 38.1 and 38.5, 38.1; a letter 7.1, 7.2 and 7.8, 7.1; a click on an icon 9.9, 9.7 and 11.7, 9.8 (the 11.7 and 7.8 are of one turn, during which other work ran on that machine).
- **The same points:** at rest, moved, let go, sized, closed, maximised and back, with the desktop shown, at 100, 125, 133 and 150 %; and the title bars in every style, dark, in high contrast, with a colour filter, with large writing, at 90 to 175 %, and under the magnifier: not one point differs from main's.
- **With the compositor** the shadows were never the desktop's; it gains the frames and the moves waiting.
- *Left of item 3:* the Start menu's rows, the taskbar's buttons and the desktop's icons cost 0.2 to 0.6 ms for each move of the pointer over them, a right-click menu's about as much: nothing to gain that anybody would feel. The catalogue
  read seven times for one switch of the theme: below.

## Item 3: what is read and made again at each change
**Found:** the settings' "gen" goes up whenever any program saves anything, whatever it is. At its next look (every 3 s) the desktop then took everything for changed: it read the catalogue, unpacked every app's picture, laid out the icons, read, unpacked
and laid out the wallpaper, twice, and drew the whole desktop, all of it on the thread that answers keys and clicks. One switch of the theme had it done four times with one window open (seven were counted before, with more). Now the same settings, the same
catalogue and the same picture are left as they are; the catalogue and a picture of one's own, which can change at the same address, are asked for off that thread (`apps_look`, `wall_look`).

**How long the drawing thread is away from its events** (`fixtures/loophold.c`, preloaded), 1920x1080 under Xvfb, a cloud machine with two processors, main at 30c23fd8 and this. A program saves something every second, 20 s (`again165_t.sh`, main as `AGAIN165_OLD`; two runs):

| The wallpaper | | the longest, ms | in all, ms |
|---|---|---|---|
| a colour | main | 20, 23 | 219, 203 |
| | this | 7, 7 | 51, 44 |
| a drawn one (WebP) | main | 71, 81 | 522, 610 |
| | this | **5, 5** | 39, 59 |
| a picture of one's own (JPEG) | main | 56, 64 | 499, 536 |
| | this | **3, 5** | 37, 45 |

One switch of the theme from quick settings, with the real page's catalogue (112 KB, some 60 pictures), four switches each:

| The wallpaper | | the longest, ms | in all, ms |
|---|---|---|---|
| a drawn one, whose dark picture is another | main | 52-70 | 210-238 |
| | this | 34-43 | 96-110 |
| a picture of one's own | main | 54-66 | 185-279 |
| | this | 18-24 | 58-70 |

**What a person feels:** letters typed in Notepad and a window dragged while a program saves every second, a picture as the wallpaper, seen from outside (`latprobe.c`), 900 of each in each turn; main, this, this, main; ms. The usual one is the same; what goes is the one that stuck:

| | | p50 | p95 | the slowest |
|---|---|---|---|---|
| a letter | main | 8.8, 7.5 | 12.3, 12.9 | 93.4, 70.3 |
| | this | 8.8, 8.9 | 11.3, 11.3 | **18.7, 25.9** |
| a drag | main | 1.5, 1.3 | 2.1, 1.8 | 46.0, 44.5 |
| | this | 1.6, 1.5 | 2.4, 2.1 | **5.6, 4.1** |

- **On one of GitHub's machines** (run 52900514125) one hold of 23 ms in 20 s was left: which workspace each icon belongs to was still asked on the drawing thread at each save, and it waited as long as rudolfd took. That is asked off it too now: with
  rudolfd's answers 250 ms late the longest hold is 3 ms.
- **The same points:** 21 changes one after another (colours, patterns, drawn backgrounds light, dark and moving, one's own pictures, how they fit, one that comes late or takes another's place at the same address, the accent colour, the scaling, the taskbar at the top,
  an app's new picture, an icon more and one less): not one point differs from main's.

## Item 3: a window that opens
**Found:** WebKit's view, drawn without a graphics card, asks its page for a picture when it has none and waits up to 500 ms for it on the thread that answers keys and clicks. A page that is loading does not answer at all (its layers are held until it has
something to show), so the whole desktop stood still for the full half second, 503 to 512 ms, in 28 of 36 openings. And the document that only sends an app's window on to the apps' page (since 1.6.1) was
taken for the page, at each of 14 openings looked at, with the graphics path as without: the window was shown at once, empty and at the shell's first size, and only then took its own. Now a view is not drawn while its window is out of sight or under its cover (`view_unseen`), and that document is not taken for the page (`__oaGo`).
Both in software drawing only. With WebKit's graphics path (drawn by Mesa's software driver here) no such hold was seen (none over 25 ms in three openings), and the view is drawn as before. Waiting for the page's own size was measured there too and left out:
Notepad is whole after 765 ms on main and 800 with it (16 openings each, 569 to 937), and the first thing seen, an empty window at the wrong size, would go: 125 ms after the click something shows, with it about 740.

**What it gives** (`firstpic165_t.sh`, 1920x1080 under Xvfb, a cloud machine with two processors, the same source with `-DUNSEEN_DRAWN` as before in two runs, main's own build in the third):

| | before | this |
|---|---|---|
| the drawing thread's longest time away, 21 openings of Notepad, the Calculator and Settings, ms | 512, 506, 508 | **14, 11, 13** |
| the Start menu asked for 120 ms after the click that opens Notepad, the middle of five, ms | 421, 425, 429 (4 to 445) | **35, 34, 33** (14 to 61) |
| from that click to Notepad's whole picture, the middle of five, ms | 873, 909, 839 (392 to 953) | **436, 427, 424** (392 to 554) |

- The first of five turns gave 26 to 28 ms for the last line in the second and third run, with both builds: the look ended before the page had come. They are not in the ranges.
- Since 2027-01-02 the pictures are taken once they stand still, and Notepad's page is timed at its buttons (where no caret blinks) until nothing has changed for 1.5 s: on one of GitHub's machines (run 53145666910) the page came after the
  fixed waits, so check 3 compared an empty window, and "whole" said 92 to 180 ms. Here it now says 496 to 569 ms, before 604 to 1063 (the first turn of each ends early still, 22 and 29, and is left out); that machine has not been met again.
- **The same points:** Notepad, the Calculator and Settings just opened, minimised and back, back after WebKit had let their pictures go (it does 10 s after drawing), and a page 3.5 s late under its cover.
- **A window uncovered while another app loads**, its picture let go: 0 to 13 ms in three turns, left as it is.
- **Left:** when a program changes the settings, the desktop asks rudolfd for them on the drawing thread (`settings_changed`; 60 to 70 ms here with slow answers, a few ms otherwise): measured with item 4 and left out there.

## Item 5: the page (Chromium mode, and Lite)
Measured with the page as built, in Chromium with the session's own switches for a desktop drawn by the processor, which is what it does unless the graphics card is one checked on real hardware (`page165_t.sh`; Xvfb, a cloud machine with two processors,
Chrome 159 for testing in place of Rudolf's Chromium; inputs made and seen by `latprobe.c`).

**Where it stood** (main, 1920x1080, one window, 60 of each): a letter in Notepad 5.8 ms (the slowest 9.4), the Start menu 26.5 (41.7), a step of a drag 9.7 (12.4). The processor's time: a step of a drag 7.4 ms, of sizing 8.8, of the pointer moved over a window 1.5.
Only the drag had something in it that need not be done: each step painted the whole window anew, its shadow and every line of its text.

**A dragged window is a picture of its own** while its title bar is held (`.win.wdrag`). Before (the same page with that taken back) and this, in two turns each, the middle and the range; ms, 1600x900:

| a step of a drag | windows open | before | this |
|---|---|---|---|
| Chromium: on the screen | 1 | 9.4 (8.9 to 9.7) | **6.5** (6.2 to 6.8) |
| | 6 | 14.9 (13.6 to 15.6) | **11.5** (10.7 to 12.0) |
| Chromium: the processor | 1 | 7.5 (7.4 to 7.8) | **4.8** (4.5 to 4.9) |
| | 6 | 11.3 (11.0 to 11.7) | **8.2** (7.8 to 8.8) |
| Lite: on the screen | 1 | 8.8 (8.3 to 9.5) | 8.9 (8.4 to 9.9) |
| | 6 | 16.7 (15.3 to 19.8) | 17.4 (15.6 to 18.6) |
| Lite: the processor | 1 | 7.4 (6.3 to 8.2) | 7.3 (6.8 to 7.3) |
| | 6 | 15.2 (9.7 to 15.4) | **10.8** (9.8 to 11.1) |

- A second run of Chromium's two turns agrees: 10.6 to 8.3 and 15.4 to 12.1 ms on the screen, 8.3 to 5.6 and 11.7 to 8.8 ms of the processor.
- **On GitHub's machines** (Chromium; the middle, before and this, ms) the processor's gain holds on each, and what is seen sooner depends on the machine, down to nothing:

| run | on the screen, 1 open | 6 open | the processor, 1 open | 6 open |
|---|---|---|---|---|
| 53141221628 | 6.3, 5.3 | 11.5, 11.1 | 7.2, 4.9 | 12.1, 10.5 |
| 53145666910 | 6.4, 5.1 | 11.3, 9.9 | 5.3, 3.6 | 8.9, 6.8 |
| 53145662067 | 3.5, 3.7 | 7.8, 6.2 | 4.0, 2.5 | 8.5, 5.5 |

  In Lite the processor's gain there is 21 to 38 % with six windows and 13 to 20 % with one; on the screen nothing that can be told.
- **The same points** in Chromium, held and let go, at 100, 125 and 150 %. Rudolf OS smooths text in grey; where fontconfig asks for coloured smoothing, a window's text would be grey while it is held (not tried).
- **`opacity`, not `transform`, in `will-change`:** a transform would take along what an app fixes to the screen. Moving the window with `transform` instead of its place was tried too, and gives nothing more (6.5 to 7.2 ms; 10.8 to 12.4 with six).
- Chromium already merges the pointer's moves into one a frame, so no `requestAnimationFrame` of our own is wanted.

**Found on the way, and mended:** at a Display scaling other than 100 % windows, desktop icons and widgets ran ahead of the pointer while dragged or sized (200 points of the pointer took a window 250 at 125 %): what Chromium and WebKit measure counts the
scaling, and the place given to a window does not. And in Lite a drag marked the text of the windows it passed, since WebKit does not know `user-select: none` by that name; the next drag then took the marked text along instead of the window.

**Measured and left out: a wheel that waits for nobody.** The desktop's own listener for the scroll speed may stop the wheel, so Chromium asks the page before it scrolls. Taken away at the default speed, nothing came sooner: a notch in Notepad's text 10.4 ms with the
listener and 10.8 without (each round's middle differs by 4 to 8), and with the page kept busy for 60 ms of each 100, 18.8 and 20.2. Chromium asks the page where the pointer is in any case, before the first notch.

**Not built:** drawing on the graphics card, zero-copy and `desynchronized` canvases only matter with a graphics card, which neither Xvfb nor QEMU has: they wait for real hardware. Hidden windows are `display: none` already, so `content-visibility` has nothing to save there.

## Part 13, item 1: coloured (subpixel) text, what it costs
main (af9c0d37) with fontconfig asking for grey, as Rudolf OS's does, and for coloured text (the windows' pages follow it), and the same source with the shell's text following it too (`-DSHELL_RGBA`, a trial, in no build); Xvfb, a cloud machine with two processors,
in turns, 48 inputs a case each time, from outside; the medians of the three turns, ms:

| Case | all grey | the windows coloured | the shell too |
|---|---|---|---|
| click-icon | 13.5, 13.3, 13.7 | 13.8, 12.2, 13.5 | 13.6, 13.8, 13.1 |
| key-app | 9.4, 9.2, 9.9 | 9.3, 7.6, 10.4 | 9.4, 9.9, 9.6 |
| menu | 40.4, 40.0, 39.9 | 40.4, 39.8, 40.2 | 40.0, 40.4, 40.2 |
| menu-super | 38.9, 38.7, 38.8 | 39.0, 38.8, 39.2 | 38.5, 39.2, 39.0 |
| key-search | 6.5, 4.7, 6.5 | 6.5, 6.1, 6.9 | 5.8, 6.0, 7.0 |
| drag | 2.3, 2.0, 2.2 | 2.3, 2.3, 2.2 | 2.2, 2.2, 2.1 |
| drag-behind | 2.3, 2.1, 2.4 | 2.3, 2.4, 2.2 | 2.3, 2.3, 2.1 |

No case is later by more than its own spread. Memory with three windows open, MB (the shell's own share, then its pages'): 146, 135, 134 and 280, 272, 276; 137, 137, 136 and 273, 271, 272; 138, 137 and 272, 272. Which text is coloured where: docs/plan-1.6.5.md, Part 13.

## What they do not say
- The screen's own refresh is not in them (up to 17 ms more at 60 Hz), nor is the keyboard's or mouse's own delay.
- Xvfb and QEMU have no graphics card. How it feels is measured on the owner's computers, below.
- From inside, keys and clicks in programs of their own (Settings, Task Manager, Oracle, Linux apps) are not timed; from outside, any can be.
- From inside, a key that draws nothing can be taken for the next drawing within a second (a blinking caret). The median does not feel it;
  the slowest ones can.
- X gives whole milliseconds, so a figure from inside can be up to 1 ms too long.
- Chromium mode and Lite are measured in item 5 only, drawn by the processor; with a graphics card (Settings' "full") they are not.

## On the owner's computers
In a build that has this change, on the native desktop. It only reads, and it stops when Task Manager is closed:
1. Open Task Manager, **Performance**. Right-click an empty part of it and choose **Show input delay**.
2. Open Notepad and type two or three lines. Open and close the Start menu ten times. Click ten desktop icons. Drag Notepad about for ten
   seconds.
3. Write down the four lines Task Manager shows, or take a picture, with the computer's name. Once on power, once on battery.

A computer with a hard disk that turns, if there is one (a build before BFQ and one with it, or `echo mq-deadline > /sys/block/sda/queue/scheduler` as root to go back until the
next start): copy a file of several GB from one folder to another, and meanwhile start a program not opened since the start, and open a folder of pictures. How long does each take?

The compositor (Native, a build with item 2): Settings › Display, tick "Use the desktop's compositor". Type in Notepad, open the Start menu, drag a window over others, play a video in a window. Does anything feel later than with the tick off, stutter,
or show a line across the picture? (Task Manager's "Show input delay" does not see the compositor's part.)

A Bluetooth mouse: leave it still for ten seconds, then move it. Does the pointer come late?
