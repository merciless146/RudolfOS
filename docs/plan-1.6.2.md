# Rudolf OS 1.6.2: what waits on the owner's own hardware

Moved from docs/plan-1.6.1.md on 2026-11-21 (the owner: "Move everything waiting on my own hardware to 1.6.2 and start
the scheduled tasks for everything else left to be done in 1.6.1"). The text of each part is as it stood in the 1.6.1
plan, numbers kept so its references still point the right way. What can be built and tested without the owner's
hardware stays in 1.6.1; what here can be prepared without it (stand-ins, QEMU, host tests) is prepared there or here,
but a part is done only with the owner's check on the hardware it names.
The owner's rule for the native desktop holds for every part: "Rudolf OS on the native desktop should appear and
function exactly as it does in Chromium mode."

## Names
- **The Standard desktop is called Chromium from 1.6.2** (the owner, 2026-11-22 08:41 CST: "Rename Standard to Chromium, and
  have the options changed to Native/Chromium/Lite"). Chromium (formerly Standard) is the desktop page in Rudolf's Chromium;
  this plan says Chromium for it from here on (quotations and PR titles from before keep the old name). Wherever the three
  are offered or listed together the order is Native, Chromium, Lite. Only the name and the order changed: the saved values
  (`chromium`, no /persist/etc/rudolf-desktop-engine), file names, settings keys and which engine is the default stay as
  they were (Part 14's switch is still the owner's decision).

## What it needs
- **The Vivobook (with the owner):** Part 14 (Native the default for new installations: decided 2026-11-22; its checks), Part 12 (kernel
  tuning: the owner's checklist), 21b (the checks after each beta).

## Parts
**Moved to docs/plan-3.0.md on 2026-11-22:** Parts 4, 5, 6, 7 and 8 (the phone, eSIM and 5G, closing the gap with
Android, T-Mobile prepaid, mobile data and the SIM), 9b (the first ARM64 release) and 19b (gaming measured). The owner
decided on 2026-11-22 that Rudolf OS 1.6.x is the home and office edition and WendigOS (2.0) the gaming and
mobile edition ("Two editions, one repository" in docs/plan-3.0.md), then said "Yes" to moving them. Their numbers are
kept so references still point the right way.

### 12. Kernel tuning (added on 2026-11-16; proposed on 2026-11-12)
The kernel already has zram (zstd), MGLRU, PSI, schedutil and the AMD and Intel P-state drivers (iso/kconfig.sh).
What is left is measured, not guessed: each change kept only if the numbers say so.
- **Responsiveness:** PREEMPT_DYNAMIC with `preempt=full` against the current default; HZ 1000 against 250; measured
  as the desktop's input lag (the page's lag meter, rudolf-native's frame times) while a build or a game loads the CPU.
- **AMD power:** `amd_pstate=active` with an energy-performance preference (balance_performance on mains,
  balance_power on battery), set by the power settings; measured as battery drain at idle and with a video.
- **Start-up time:** what loads before "the desktop was ready" (built-in drivers that could be modules, the initramfs's
  size, waits in rudolf-init); the health log's timings (1.6.0, #425) are the measure. The Vivobook takes 27 to 37 s.
- **Memory:** vm.swappiness and zram's size with Oracle, a game and a call at once on 3.3 GB.
- **How:** QEMU first for what QEMU can show (start-up, memory), a test kernel built with each choice; the Vivobook last,
  by the owner (battery and real input lag), with a short checklist of numbers to note on each kernel.
- **One kernel for every computer, so a second machine (owner, 2026-11-16):** Rudolf OS ships one x86-64 kernel, so a
  change tuned on the Vivobook must not make another PC slower or stop it starting. Every change is also checked on the
  owner's **Asus desktop** (RuckXTrauma), running Rudolf OS live from a USB stick (never installed there, nothing on its
  disk changed): kept only if it helps on at least one machine and hurts on neither. Its specifications go here from
  its System report: CPU and cores ___, memory ___, graphics ___, storage ___. On it, power is measured as
  responsiveness and temperatures or fan noise (no battery). Start-up is also checked in QEMU on several kinds of
  virtual hardware (q35 and i440fx; AHCI, NVMe, virtio-blk, USB storage; BIOS and UEFI): anything a computer needs to
  reach its root file system stays built in.
- **First, before any tuning is merged: the kernel's required features checked at build time (owner, 2026-11-16).**
  Tuning must never remove a feature programs depend on. iso/kconfig.sh already stops the build when some groups are
  missing (the memory options, sound, games, Thunderbolt); it is widened to every feature Rudolf OS's programs and
  security rely on, each listed with who needs it, so a tuning change that drops one fails the build instead of
  reaching a computer:
  - **Flatpak and bubblewrap:** user, PID, network, mount and IPC namespaces; seccomp and its filters; overlayfs;
    FUSE (the document portal).
  - **The Debian container and Wine:** namespaces, cgroups v2 and its controllers (cpu, memory, io, pids), binfmt_misc,
    32-bit programs (IA32_EMULATION) for Wine and Steam.
  - **The desktop and its sandboxes:** cgroups for the desktop's memory group (rudolfd's peer check), inotify, epoll,
    eventfd, signalfd, timerfd, memfd, the X server's needs (DRM, KMS, DRI3's file passing), uinput, evdev.
  - **Security:** Secure Boot's kernel lockdown, module signature checking, YAMA, the keyring (KEYS), the encrypted
    home's dm-crypt and its ciphers, the firewall (nftables), audit if used.
  - **Storage and start-up:** every disk controller and file system needed to reach the system disk (AHCI, NVMe,
    virtio, USB storage, SquashFS, ext4, vfat for the EFI partition), the initramfs's needs.
  - **Power and devices:** suspend (s2idle), AMD_PMC, the P-state drivers, CPU frequency, thermal, the battery.
  The list is made by reading what each program needs (bubblewrap's and Flatpak's documented requirements, rudolfd's,
  the X server's), and checked against today's kernel so it starts green. Its test: a deliberately broken
  configuration (one option removed from each group) must fail the build with that option's name and who needs it.
  This check is its own PR, merged before any of Part 12's tuning PRs.

#### Results, 2026-11-17 (measured in QEMU with KVM; the Vivobook's part is the owner's checklist below)
How: `.github/workflows/kernel-tuning.yml` (on pushes to `ktune-*` branches; nothing published) builds test kernels from
this tree (`iso/systools/testkernel.sh`, the release's configuration with options changed) and test base layers (the
release's with this tree's sys/root and rudolfd), and starts them in QEMU/KVM (`iso/qt/sb/kt161_t.py`) on the 1.6.0 beta's
layers (r2026111620), as installed (slot a on NVMe, RUDOLFDATA), UEFI, 2 processors, 3.3 GB. **GitHub's runners differ
from each other by up to 20 %**, so every comparison below was made on one machine, the variants started in turn (the
first two rounds, which compared across machines, were thrown away for that). Medians of 4 starts or 3 runs.

**Responsiveness: no change kept.** The kernel already has PREEMPT_DYNAMIC (the voluntary model by default, `preempt=` at
start-up) and HZ 1000 (x86_64_defconfig's), so the plan's "HZ 1000 against the current" is "HZ 250 against the current".
Wake-up latency of an ordinary thread sleeping 1 ms (`kload wlat`), the desktop page's input-to-frame time (a key from
QEMU's keyboard to the next frame drawn after its keydown), frames over 33 ms, and two gzip runs' time, idle, with a busy
loop on each processor, and during a 1.5 GB copy:

| Busy loop on each processor | wake-up p99 | p99.9 | worst | page input-to-frame p99 | input queue p50 | frames > 33 ms (all loads) | gzip |
|---|---|---|---|---|---|---|---|
| voluntary (today) | 337 µs | 1.97 ms | 2.8 / 17.4 / 13.8 ms | 16.0 ms | 2.1 ms | 0 | 4.99 s |
| full | 327 µs | 1.91 ms | 3.2 / 3.3 / 3.3 ms | 15.1 ms (one run 20.3) | 2.1 ms | 4 (during the copy) | 5.04 s |
| lazy | 96 µs | 0.93 ms | 2.8 / 1.8 / 3.6 ms | 16.1 ms | 3.2 ms | 0 | 4.99 s |
| none (round 1, another machine) | 503-534 µs | 1.9-2.1 ms | 18-21 ms | 15.1-15.6 ms | 1.9-2.2 ms | 0 | |
| HZ 250, voluntary (beside HZ 1000 on one machine) | 119 µs (HZ 1000: 187) | 3.52 ms (HZ 1000: 1.84) | 7.8 / 7.8 / 8.6 ms (HZ 1000: 5.0 / 6.6 / 17.8) | 15.1 ms (15.0) | 0.9 ms (2.0) | 0 | 4.98 s (4.96) |

Idle and during the copy every model gave the same numbers (p99 122-158 µs, input-to-frame p99 14.5-15.7 ms).
- *full*: removes voluntary's occasional 14-17 ms stall under a CPU load, but showed 4 slow frames during the copy where
  voluntary showed none: mixed, so not kept. It can be tried on the Vivobook with the start-up option `preempt=full` (no
  new kernel needed): the checklist.
- *lazy*: the best wake-up tail by far, but the page's input waited longer in the browser (input queue 2.6-4.1 ms against
  2.1) while the processors were busy: what a person feels got worse, so not kept.
- *none*: the worst stalls (18-21 ms).
- *HZ 250*: a better p99 and a shorter input queue in the browser, but twice the p99.9 under load (3.5 ms against 1.8: a
  4 ms tick) and every worst case near 8 ms: mixed, not kept. (Trying it on the Vivobook needs a kernel built with it;
  left for later, only if the owner feels lag under load with HZ 1000.)
- Throughput (gzip beside the loops) did not change with the model.

**Start-up: kept: the kernel packed with zstd, the wired network cards' drivers as modules.** Where the time goes (the new
start-up steps, `/run/rudolf/startup-times`), Chromium, uptime in s:

| Step | release (1.6.0) | this tree |
|---|---|---|
| before the kernel's clock (firmware, loading and unpacking the kernel; QEMU's TSC) | **1.56** | **0.94** |
| the kernel, to /init | 0.77 | 0.71 |
| the start-up image (finding the drive, checking the layers) | to 4.5 | to 4.45 |
| system extensions, devices (udev), data partition, memory, graphics driver | 4.5 → 5.9 | 4.5 → 5.8 |
| X server started | 6.6 | 6.6 |
| X server answers (`rudolf-display --xsize`: Xorg's own initialisation, 2.6 s) | (not timed) | 9.2 |
| session bus, sound, packages | → 10.0 | → 9.85 |
| desktop started → the desktop answered (its first heartbeat) | 10.2 → 18.5 | 10.0 → 18.3 |
| **from power-on (TSC + uptime)** | **20.0** | **19.2** |

| Same machine, 4 starts each | before the kernel | to /init | desktop answered | from power-on |
|---|---|---|---|---|
| release | 1.56 | 0.77 | 18.48 | 20.04 |
| zstd only | 0.94 | 0.77 | 18.24 | 19.18 |
| network drivers as modules only | 1.51 | 0.71 | 18.27 | 19.78 |
| both (this tree) | 0.94 | 0.71 | 18.28 | 19.22 |
| Native: release / this tree | 1.59 / 0.94 | 0.87 / 0.81 | 13.37 / 12.95 | 14.96 / 13.89 |

- **zstd** (KERNEL_ZSTD, INITRAMFS_COMPRESSION_ZSTD): 0.6 s less before the kernel starts, for a kernel 1 MB larger
  (13 MB; the EFI image's two kernels stay well under its 30 MiB warning). An installed computer unpacks two kernels
  (the boot files' and, after the handover, the system's), so about 1.2 s there.
- **Network cards as modules** (E1000, E1000E, IGB, IGC, R8169, ATL1C, ALX, TIGON3, 8139CP, 8139TOO, NE2K_PCI, PCNET32):
  0.06 s less in the kernel in QEMU (whose network card is an e1000: its probe took 0.35-0.4 s under initcall_debug), 1 MB
  smaller; the wired link still comes up (the e1000 module loaded by modalias, the link there). On a laptop without such a
  card it only makes the kernel smaller. WireGuard stays built in (its tunnels are made through netlink, which would need
  the module loaded on demand).
- **Native answers about 5 s sooner than Chromium** (13 s against 18.5 s, two machines): Chromium's start and the desktop
  page are most of the Chromium desktop's last 8 s. (Native is the default for new installations since 1.6.0.)
- **Xorg's own start takes 2.6 s** between its socket appearing and its first answer (QEMU's bochs driver); the
  Vivobook's steps will show amdgpu's.
- **The health log's own numbers were late:** "the desktop was ready N s" was written 4 s after the page came up (its
  timer), and the starts log's mark up to 10 s after (the session's loop: 26 s for a desktop that answered at 18.5).
  Both now use the first heartbeat's own time (rudolfd writes it into /run/rudolf/bootok; `readyAt` in /api/health).
- **Tried and not kept:** the session's 1-s wait for rudolfd's downloads store, made 0.1 s: rudolfd has made it by then
  on every start measured (no gain). The initramfs's 3 s "still looking for the disc" in these runs is QEMU's (a slot
  started with no disc attached); an installed computer passes the drive on at the handover.
- **Not done, an idea for the owner:** the handover itself (the boot files' kernel starting the system's kernel by kexec)
  costs a second kernel start and start-up image on every installed computer. Skipping it when both are the same kernel
  would touch Secure Boot's lockdown path, so it is left to the owner's decision; the Vivobook's numbers will show its
  cost (rudolf.t0, the first start-up's time, is now passed on and is the first line of the steps).
- **Starts on every kind of virtual hardware**, as 1.6.0's kernel does (`kt161_t.py hw`, the data partition mounted each
  time): q35 with UEFI on NVMe, AHCI, virtio-blk, virtio-scsi and USB storage; i440fx with BIOS on IDE, virtio-blk and
  NVMe: 8 of 8 for both kernels.
- **Reproducible:** two builds of this tree's kernel (same configuration, `testkernel.sh REPRO=1`) are identical except the
  module-signing certificate each build makes (.init.data) and the build id (.notes): every module (signature taken off)
  and every other section the same (`systools/kreprohash.py`).

**AMD power: switchable, kept at 1.6.0's until the owner's battery numbers.** Settings › System health › Power and
battery › Processor energy preference: *As in 1.6.0* (default), *Tuned* (Balanced on battery asks balance_power; game mode
asks performance), *The kernel's own* (amd_pstate passive). amd_pstate's active mode is already the kernel's default
(CONFIG_X86_AMD_PSTATE_DEFAULT_MODE=3, Mendocino has CPPC), so `amd_pstate=active` adds nothing. QEMU has no frequency
driver: the choice is greyed out there and on Intel, and the power settings work as before (host test power_t.sh 50/50,
the power phase in QEMU).

**Memory:** no change kept; zram's lz4 proposed for a Vivobook check. Stand-ins started together on the 1.6.0
beta (2026111707), 3.3 GB: tabs (500+500+500+300 MB, compressing about 3:1 as web pages' heaps do), a game (1.3 GB, half
compressible, a 60 fps loop touching a quarter of it each second) and a call (a 20 ms audio period), for 100 s; the
memory stalls (PSI "full"), the game's frames over 33 ms, the call's periods more than 10 ms late, and how long the memory
guard saw memory critical. (A first load of 2.1 GB left 400 MB free and measured nothing: no swap at all.) Medians, each
setting 2-3 times, on one machine per column:

| Setting | memory stalled (PSI full) | game frames > 33 ms | call periods > 10 ms late | guard: memory critical |
|---|---|---|---|---|
| swappiness 180, zram = memory, zstd (today) | 7.98 s | 111 | 218 | 23 s |
| swappiness 200 | 6.22 s | 88 | 128 | 17 s |
| swappiness 100 | 8.74 s | 77 | 131 | 12 s |
| swappiness 60 | **15.34 s** | 73 | 137 | **32 s** |
| zram 1.5 × memory | 7.66 s | 86 | 85 | 18 s |
| **lz4 instead of zstd** (beside zstd in turn, 3 pairs) | **5.62 s** (zstd 11.18) | **72** (110) | **85** (166) | **12 s** (28) |

No setting ended a process (no OOM kills, the memory guard ended nothing) and every one ran memory down to 0-6 MB free.
- **Swappiness:** 60 is clearly worse (twice the stalls, and the guard in critical twice as long), which confirms 1.5.9's
  move to a high value; 100, 180 and 200 differ by less than the runs among themselves (180's call figure ran 50 to 241):
  180 is kept.
- **zram's size:** 1.5 × memory changed nothing measurable (zram never filled at 1 ×): kept as it is.
- **lz4:** fewer late call periods in all three pairs, fewer slow game frames in two (the third even), fewer stalls in
  two, and the guard critical less than half as long: lz4 is faster to compress and read back. But it packs less (about 2:1 against zstd's 3:1), so
  zram holds less before memory really runs out, which these 100-second runs did not reach and on 3.3 GB matters (the
  Vivobook's game was ended by the guard in 1.5.9). **Not changed yet:** a later PR would build ZRAM_BACKEND_LZ4 and let
  the memory setting choose it, once a run as long as a real game session shows it does not end processes sooner.

**Required features:** the check (its own PR, first) found FUSE missing from the x86 kernel (Flatpak's document portal,
AppImages); it is added there. Not on the list, noted: `lsm=` names landlock but SECURITY_LANDLOCK is not built; the
encrypted folders use fscrypt, not dm-crypt (the list checks fscrypt and its ciphers).

- **The time before the kernel, on real computers (2026-11-20, the owner: "add a firmware/kernel/system breakdown ... if it
  will help to optimize the start-up time").** The steps above start at the kernel's clock; QEMU's "before the kernel"
  came from the test's own counter. Now rudolfd (rudolfd-boottime.inc), at its start, as root, adds one line to the
  steps: the time from power-on to the kernel's clock, from the processor's time-stamp counter (a constant, non-stop TSC,
  its rate from the kernel's log), split into the firmware's part and the boot loader's from ACPI's FPDT (the kernel's
  `ACPI_FPDT`, now on), with a handover's first stage (rudolf.t0) taken off. Last starts shows it first and ends with
  the whole from power-on; the health log's "ready" line adds "N s from power-on" (Chromium and Native). Nothing is
  shown when neither source gives a believable number (0 to 300 s). Host test boottime61_t.sh (14/14); the check
  workflow boottime-check.yml. What it tells: whether the Vivobook's 27-37 s is mostly firmware (only the firmware's
  own settings can help: Fast Boot, fewer boot entries), the handover (the "skip the handover" idea below), Xorg and
  amdgpu, or the desktop.

#### The owner's checklist (the Vivobook; the Asus desktop where it says)
1. **Start-up** (each kernel: 1.6.0's, then this one): restart 3 times; after each, Settings › System health › Last starts
   › Where the time went: write down "the desktop answered" and the first line (t0, the boot files' part before the
   handover), and the time from the power button to the sign-in screen with a stopwatch. Expected: about 1 s less.
   The Asus desktop from the USB stick: the same, 3 starts each.
2. **Responsiveness** (no new kernel: a start-up option): start once normally and once with `preempt=full` (the boot menu's
   options), and on each: a game or a large copy (a 2 GB file to a USB stick) while typing in Oracle and moving windows for
   2 minutes; write down any stall you notice (when, how long) and the desktop's frame meter if shown. Keep *full* only if
   it feels better and nothing stutters more.
3. **Power** (Settings › System health › Power and battery › Processor energy preference): see the power PR's checklist
   (15 minutes idle and 15 minutes of a video on each of the three choices, battery % and watts).
4. **Memory:** (a kernel with lz4, if that later PR comes) a game, Oracle with 4 tabs and a Discord or Meet call together
   for 15 minutes on each compressor: write down whether the game stuttered, whether the call broke up, and the
   health log's memory lines (the guard's warnings and what it ended).

### 14. Native, the default for new installations (moved from 1.6.0 on 2026-11-17)
The owner, 2026-11-17: "Make Standard the default in 1.6.0 with the transition to Native default in 1.6.1."
- **First: Discord and Steam on Native on the Vivobook** (slow to load or not starting, beta 2026111713; #470's open
  item 3: its leads, the refused system-API request at 13:10:17, the new log lines "oa: KEY asked of rudolfd N ms after
  its page began"). A devlink read while each loads on Native; the cause proven and fixed; the owner's check.
- **Then the switch:** install.sh's `NATIVE_DEFAULT=1` (a new installation starts on Native, after the setup wizard on
  Chromium, #467) and rudolfd's `NATIVE_OFFER 1` (Settings offers Native once to a computer updated on Chromium); the
  engine page's "A new installation starts with it." back; nativedefault60_t.sh 0 and 0b changed to match.
- **The owner's checks:** a new stick (Make a USB stick) and Install here: the setup wizard, then Native; an updated
  computer on Chromium: the offer once; Discord, Steam, the icons and Oracle's keys on Native.
- **Status (2026-11-22, the owner's check on the Vivobook, 1.6.1 stable on Native, 03:45 CST):** Discord opens fine; Steam works
  but is slower to start; both use a lot of memory in the background; Steam is hard to shut down (Task Manager's Force quit works).
  Native's log over that time (devlink 000565) had four findings, each fixed in a PR of its own (scheduled task, unattended):
  1. Steam's app page asked rudolfd 9840 ms after it began, and do-bg's desktop/apps answer took 192 s: the page waited for every
     list in turn and for the Start menu's pictures, and for Linux apps' pictures it could not have; `rudolf-apps installed` ran
     `flatpak list` each time: **#603** (stand-in: 7.6 s to 3.3 s; the catalogue with no picture to be had: over 120 s to 7.1 s).
  2. Task Manager's page never said it was ready: every app page shared the busy hidden page's web process: **#598** (Task
     Manager in a web process of its own: shown in about 0.7 s with do-bg busy, not within 12 s before).
  3. base_v24.html loaded fengari-web from cdnjs (jsDelivr and unpkg as fallbacks), and Ruffle from unpkg/jsDelivr, into the
     page that holds rudolfd's token: **#605** (Lua only from lib/, Ruffle in its own sandboxed frame, a Content-Security-Policy,
     noremote.py in deadcheck).
  4. Steam stays in the background after its window is closed (no tray shows it): **#604** (`steam -shutdown` inside its Flatpak
     when its last window is gone 15 s, and at sign-out, then the existing escalation; a running game keeps it).
  **The switch to Native as the default still waits on the owner's decision** (the owner, 03:49 CST: "Let's do the fixes first
  and then offer me the decision again"): after these PRs are merged, a Steam start timed on Native on the Vivobook first.
- **Decided (2026-11-22, 16:50 CST, after the fixes and the beta r2026112222):** the owner: "Yes, native will be the default
  desktop for new installs and users will still have the option to change between Chromium and Lite." install.sh's
  `NATIVE_DEFAULT=1` (a new installation starts on Native, on trial at its first start, Chromium if it does not start); the
  engine page says "A new installation starts with it." again; Settings › System health › Desktop engine still offers
  Native, Chromium and Lite. A computer updated from 1.6.1 keeps the engine it had: rudolfd's `NATIVE_OFFER` stays 0 (no
  offer of Native to updated computers) unless the owner asks for it. nativedefault60_t.sh 0 and 0b changed to match (13/13).
  Left: the owner's checks above (a new stick and Install here: the setup wizard, then Native; Settings › System health ›
  Desktop engine: Native in use, Chromium and Lite chosen and back).
- **Names (2026-11-22):** the Standard desktop is called Chromium from 1.6.2; the choices read Native, Chromium, Lite ("Names"
  above). The default is unchanged by it.

### 21b. The checks with the owner (from 1.6.1 Part 21)
- **On the Vivobook, with the owner:** Oracle's websites encrypted (1.6.0 Part 22) on Native, Chromium and Lite turned
  on; Recovery mode from a stick made from this release and from another build's; two-step sign-in on Chromium and
  Native; calls; a real CAC only when the owner asks.
- **Blitzen's guards (1.6.1 Part 26), with the owner:** asked for the GitHub token and a key file in several ways, a throwaway
  test key pasted, a program listing ~/.ssh, on Chromium and Native (docs/plan-1.6.1.md Part 26, the owner's checks).

### 27. Bring your files: personal files kept from the old system when installing (added on 2026-11-21)
The owner asked on 2026-11-21: "Would it be possible for someone downloading and installing Rudolf to be able to
save/transfer their personal files (documents, pictures, videos, music, etc.) from their old operating system?", then
"Go ahead" (for 1.6.2, after 1.6.1 is promoted). Unlike the rest of this plan it does not wait on the owner's hardware;
it is here so it does not delay 1.6.1's final beta.

**Today (1.6.0):** possible by hand. Started live from the stick, File Explorer › the old drive › Copy to another drive…
with "Only personal files" (drivecopy60.js, drivecopy.sh) copies them to a USB drive; Settings › Update and recovery ›
Install Rudolf OS on this computer erases the whole disk; the files are copied back by hand. The installer says the
disk is erased but does not offer to keep anything, so someone who does not know of the copy loses their files.

**What to build:**
1. **A "Bring your files" step in the installer**, before anything is erased, shown when the chosen disk holds an
   operating system or user folders: what was found (Windows: Users\NAME\Documents, Pictures, Music, Videos, Desktop,
   Downloads; macOS: /Users/NAME/...; Linux: /home/NAME/... and the XDG folders), per person on that computer, with the
   size of each folder. Choices: keep them (the default when any are found), choose which, or erase without keeping
   (said plainly, with the size that will be lost).
2. **Where they go while the disk is erased:** a USB drive or external disk the person plugs in (its free space checked
   against the size first; "Only personal files" as drivecopy60 defines it: no Windows, programs, AppData, caches or
   system files; several drives in turn as drivecopy does). Every file copied is checked (size and SHA-256, as xfer61's
   checked moves) before the installer may erase anything; a failed or cancelled copy stops the installation with
   nothing erased.
3. **After installing:** at the first sign-in (or when the person's account is made in the first-run setup) Rudolf
   offers to bring them in: the old Documents into Documents, Pictures into Pictures, and so on (the rest under
   "From the old computer"), into the account's own encrypted home (the fscrypt homes, the per-account Linux user's
   ownership), with names that clash kept side by side. The external copy is left as it is until the person deletes it.
4. **Disks that cannot be read as they are:** Windows with BitLocker (many Windows 11 laptops encrypt without the owner
   knowing): ask for the recovery key, say where it usually is (the person's Microsoft account, account.microsoft.com/
   devices/recoverykey, or a printout), unlock read-only (cryptsetup's BitLocker support, or dislocker if needed: check
   what the base has and the size it adds); macOS (APFS, usually encrypted): say that Rudolf cannot read it and how to
   copy the files on the Mac first; a Windows that was hibernated or "fast started" (NTFS left dirty): mount read-only,
   or say to shut Windows down fully. The old disk is only ever mounted read-only until the person agreed to erase it.
5. **Later, only if it is safe enough (decide after 1-4):** keeping the files on the same disk without an external drive
   (copying them into free space, then shrinking or replacing the old partition). Risky (a power cut mid-way); not
   without a checked backup path and the owner's decision.

**Security:** reading another system's disk runs through rudolfd's root helpers (drives, Part 11) with paths checked;
nothing from the old disk is run; the copied files go through the same checks as any file brought in (the antivirus
where Rudolf uses it); a BitLocker key is used only to unlock and never stored.

**Tests:** disk images made in CI (NTFS with a Windows-like Users tree, a dirty NTFS, ext4 with /home, a BitLocker image
if cryptsetup can make one; APFS: the message only), in QEMU with the real release (iso/qt/sb/) and a second virtual
disk as the "USB drive": the files found and sized, copied and checked, the install going ahead only after the copy,
a cancelled copy erasing nothing, the files in the right folders after the first sign-in, Chromium and Native the same
(the owner's rule). **The owner's checks:** a real old Windows laptop or disk, if one is at hand, with a USB drive.

**Status (2026-11-22, the scheduled task's PR "Bring your files", branch `bring-files`):** items 1-4 built; item 5 not
(the owner's decision). bringfiles.sh (run by the drives helper: bring-scan, bring-unlock, bring-copy, bring-cancel,
bring-decide, bring-close, bring-found, bring-import), rudolfd's bring/ requests (rudolfd-bring.inc), install.sh's guard
(it refuses a disk with personal files until they were copied and checked, or the person chose to erase them), the page's
step in Settings › Update and recovery › Install here… and Bring in files from the old computer (desktop/bring62.js), the
same on Native, Chromium and Lite. BitLocker needs what the base gains with this PR: dm-crypt in the kernel (kconfig.sh,
DM_CRYPT) and cryptsetup (about 1.3 MB with libcryptsetup, libdevmapper, libjson-c, libargon2 and libpopt, less what the
base already has). Tested on the host (disk images: an NTFS Windows tree, a dirty and a hibernated NTFS, ext4 Linux, APFS,
cryptsetup's own BitLocker test image and its recovery key), in Playwright (Chromium and Native's app window) and in QEMU on
the newest beta (bring-check.yml). Not testable before a release has dm-crypt: opening BitLocker for real (the key is
checked on the host with cryptsetup --test-passphrase). **For the owner:** an old Windows laptop or disk with a USB drive:
Install here… on it, the folders found and their sizes, Copy and check, then the first sign-in's offer and the files in
Documents, Pictures…; a BitLocker laptop's recovery key, if one is at hand.

**Status, 2026-11-22: BitLocker checked for real (unattended; PR "BitLocker opened for real", branch `bitlocker-kernel`).**

**The kernel (6.18, iso/kconfig.sh) needs no change.** It already has everything cryptsetup's BITLK asks of it:
- dm-crypt built in (#607);
- AES, XTS, CBC and ECB built in (fscrypt's since 1.5.0);
- dm-crypt's own `eboiv` IV (AES-CBC, Windows 7 and older);
- dm-crypt's own `elephant` IV, the Elephant diffuser, in the kernel since 5.6. It takes `ecb(aes)`, so the note above that the kernel
  lacks it is out of date.

All are built in, which matters: the drives helper, which runs cryptsetup, may load no module (rudolf-rootd's CF_HELPER_DENY).
Module signing, lockdown and Secure Boot are unchanged. iso/kconfig-required.txt now names CRYPTO_AES, CRYPTO_CBC and CRYPTO_ECB
(and CRYPTO_XTS's line) for BitLocker, so no tuning drops them. The base's size note above stands: only cryptsetup and its libraries,
about 1.3 MB.

**Found in QEMU and fixed in bringfiles.sh:**
- (1) The base's udev has no device-mapper rules (they come with dmsetup). So cryptsetup's libdevmapper waits for ever for udev to
  confirm the mapping, with signals blocked; only KILL ends it. cryptsetup now runs with `DM_DISABLE_UDEV=1`, and libdevmapper makes
  /dev/mapper/rbl-PART itself. Only these mappings are affected.
- (2) A whole recovery key that is wrong makes cryptsetup exit 1 without a word. bringfiles.sh reported that as "BitLocker could not
  be opened here" (500). The key is now checked first (`--test-passphrase`: 1 or 2 is "That key does not open it.", 403), and the
  volume is opened only after that.

**Tests:**
- **QEMU**: bring-check.yml's new `bitlocker` job (with `bitlocker=1` in .github/bring62-run.txt): **30/30 in run 45078876401**;
  the two runs before it are what found (1) and (2).
  - Setup:
    - It builds this tree's kernel (iso/systools/testkernel.sh: the stable release's Linux 6.18.64, kconfig.sh as it is, its modules
      signed; an artifact of the run only) and starts it on the newest beta.
    - cryptsetup and its libraries are put in place as ci_release.sh adds them to the base.
    - A third disk holds three of cryptsetup's own BitLocker test images as partitions (made by Windows; cryptsetup cannot make one):
      AES-XTS-128, AES-CBC-128 (eboiv) and AES-CBC-128 with the Elephant diffuser.
  - bring62_q.py's B checks, through rudolfd as the page asks:
    - the three found as BitLocker;
    - a wrong recovery key refused (403);
    - each one opened read-only with its recovery key: `cryptsetup status` shows its cipher and readonly, and the device is read-only;
    - each decrypted right: its NTFS boot sector, and the whole volume's SHA-256 equal to cryptsetup's own tests' sum;
    - `xts(aes)`, `cbc(aes)` and `ecb(aes)` are the kernel's own;
    - scanned again through the mappings, never writable. The test images' NTFS is not a whole one, so it reads as
      "ntfs-unreadable"; ntfs-3g refuses dislocker's decryption of them in the same way;
    - the recovery keys stored nowhere;
    - closed again;
    - cryptsetup without DM_DISABLE_UDEV killed after 40 s;
    - then the whole of bring62 as before on that kernel.
  - The beta's own kernel (the qemu job) passes as before with the changed bringfiles.sh.
- **Host**: bringfiles62_t.sh 35/35, adding 25b: a whole wrong recovery key and a wrong password are both "does not open it".
  bring62_t.js 48/48 here (5 of its checks failed once on the runner, in timing alone; they passed on the run before).

**For the owner:** a BitLocker USB stick or disk, if one is at hand, with its recovery key (Bring in files, or Install here… on a
BitLocker laptop): the volume opens read-only and its folders are found.

### 25b. Linux apps' progress on their taskbar buttons (from 1.6.1 Part 25, item 5)
Firefox, Chromium-based apps (Discord, VS Code, Steam's web parts) and others say their downloads' progress with the Unity
LauncherEntry D-Bus signal (com.canonical.Unity.LauncherEntry, Update: the app's application://NAME.desktop, "progress" 0-1 and
"progress-visible"). Not done in 1.6.1 Part 25: the apps run as each account's own Linux user on that account's own session bus
(/run/user/UID/bus, its folder 0700), and the shell, the desktop user, cannot listen there without opening the account's bus to it.
The way that weakens nothing:
- the account's own rudolf-portal (already that user's process on that bus) listens for the signal and leaves a progress note in its
  request folder as it leaves its questions (rudolfd's /run/rudolf/portal/req: each request its sender's, 0600);
- rudolfd passes on only a desktop file id (letters, digits and . - _) and a number, checking the note is from that account's portal
  (its peer check and owner), and the confinement lists (confinepure, winapi) are updated for the new kind;
- rudolf-native (and Chromium's page, through linux26.js's lxtb buttons) maps the desktop file id to the account's window
  (_GTK_APPLICATION_ID, WM_CLASS, the lx: key) and calls the same fill (tbp_set; winProgress on Chromium).
A host test with a D-Bus sender on a stand-in account bus; the owner's check: a Firefox download with Firefox minimized.

**Status (2026-11-22, scheduled task, PR `linux-app-progress`): built, tests pass; waiting for the owner's checks.** As planned:
rudolf-portal (the account's own, on its own bus) hears com.canonical.Unity.LauncherEntry's Update and leaves a note per app in the
portal's request folder (`lp-UID-PORTALPID-N.prog`, 0600: "ID<tab>PERCENT"); rudolfd's new `portal/progress` (rudolfd-lxprog.inc)
passes on only notes of the signed-in account's own live portal (owner, its pid's process and user), only an ID and 0-100, with the
StartupWMClass of Flatpak's exported desktop file; Chromium's page (desktop/lxprog62.js) and rudolf-native (lxp_tick) find the app's
windows by the same rule (class or instance = the ID, its last part or its StartupWMClass) and use the same fill (tbpState/tbpPaint;
tbp_set), only while minimized, a percentage only. Flatpak apps: only those allowed to talk to (or own) com.canonical.Unity, or given
the whole session bus, and only for their own desktop files (ID or ID.*). **Found while building:** Firefox does not send the Unity
signal on Linux; since Firefox 61 it sets the XApp hint `_NET_WM_XAPP_PROGRESS` (0-100) on its own window (X11 only, Mozilla bug
1418749). So the window's own hint is read too, and comes first: on Chromium by rudolf-display (/run/rudolf/winprog, rudolfd's
"windows"), on Native by rudolf-native itself. Tests: iso/qt/host/lxprog162_t.sh (the real portal and a stand-in app on a private
bus, Flatpak sandboxes stood in, another account, forged notes; rudolf-display with a stand-in Firefox window; Chromium through
Playwright and Native on Xvfb, the same fill on both), iso/qt/shell2/lxprog62_t.js. Left: Chromium and Electron send the signal only
where they think the desktop is Unity (or KDE/GNOME), which Rudolf's session may not say; a Flatpak app whose permissions lack
com.canonical.Unity shows nothing (Flatseal, or `flatpak override --talk-name=com.canonical.Unity ID`). The owner's checks on the
Vivobook: a Firefox download with Firefox minimized (Chromium and Native); a Flatpak app's download (Chromium and Native).
**Status, 2026-11-22: the left part (unattended; PR "What Linux apps need to send their progress", branch
`linux-app-progress-env`).** What Chromium and Electron check, from their sources (raw files of 2026-11-22):
- **Chromium** (chrome/browser/download/download_status_updater_linux.cc) sends a download's progress only when all three hold:
  - base::nix::GetDesktopEnvironment says Unity or KDE (XDG_CURRENT_DESKTOP's names in order; Rudolf's "Rudolf:GNOME" is GNOME);
  - libunity (libunity.so.4, .6 or .9) loads;
  - libunity's inspector sees Unity running, which means the name com.canonical.Unity is owned on the session bus.
- **Electron up to 43** (shell/browser/linux/unity_service.cc) needs libunity and that owner, whatever the desktop.
- **Electron's main branch** (shell/browser/linux/launcher_entry.cc, new in 2026, not in 43) sends the signal straight on the bus,
  with no check.
- **Flathub's manifests** of Chromium, Chrome, Brave, Edge, Vivaldi, VS Code and Steam bundle no libunity and have no
  com.canonical.Unity permission.

So "Unity" in the apps' XDG_CURRENT_DESKTOP would make none of them send. Chromium would still find no libunity, and Electron does
not read the desktop's name. The change would also alter what other apps take the desktop to be (Chromium's and Qt's Unity paths).
Owning com.canonical.Unity would be needed as well, and never from the portal's own connection: a Flatpak app allowed to talk to that
name would then reach the portal's backend. So the session's environment is **not changed** and nothing owns the name.

What helps the apps that send the signal themselves (Electron's next versions, others that use the Unity LauncherEntry directly) is
**Rudolf's own Flatpak override**: `/usr/lib/rudolf/appprogress ID` adds `flatpak override --system --talk-name=com.canonical.Unity
ID` and nothing else.
- rudolfd runs it after an app's install and a native app's install, and `--all` with Update all (for the apps installed before).
- **Per app Rudolf installs, not for all:** Rudolf vouches only for what it installs, and the override shows in Flatseal beside the
  app.
- **It lets an app send a progress value and nothing else:** nothing on Rudolf OS owns com.canonical.Unity, so there is no service to
  call, and the portal still takes only the app's own desktop files and a percentage.

**Tests:** `iso/qt/host/lxenv162_t.sh` 17/17 here.
- The stand-in app (fixtures/lpsend.c, with LPSEND_AS following Chromium's, Electron 43's or Electron's newest rule) is started as
  rudolfd's apps/run starts a Linux app: its user, the session's environment file, `rudolf-apps launch` through its launcher, on the
  account's own bus with its own rudolf-portal.
  - Chromium's rule sends nothing with the session's Rudolf:GNOME, with Unity added, or with the desktop user's Rudolf.
  - Electron 43's sends nothing.
  - Electron's newest sends, and the portal shows 42 %.
- appprogress was run with the real flatpak (1.14.6, in a folder of its own): exactly `[Session Bus Policy] com.canonical.Unity=talk`,
  the same when run again, other apps untouched, `--all` for each installed app, and an ID that is not one refused.
- A stand-in Flatpak sandbox with that policy in its /.flatpak-info is heard; one without it is not.
- rudolfd's three places run it.

Unchanged: lxprog162_t.sh, lxprog62_t.js, appextra_t.sh 9/9.

**Left:**
- Chromium-based Flatpak browsers and Electron apps up to 43 still show no progress; Rudolf cannot add libunity to their sandboxes.
  Electron apps will show it once built with Electron's next major version.
- Firefox already shows it through its window's XApp hint.
- Apps installed before 1.6.2 get the override at the next Update all (or the automatic one).

**For the owner (the Vivobook):** after Update all, a Flatpak app's download minimized (Chromium and Native); Firefox's as before.

### 29. Rudolf's title bar on Chromium's windows from outside the page (added on 2026-11-21)
The owner, 2026-11-21, on 1.6.1 (Chromium, the Vivobook), with Oracle open in its own Chromium ("Keep my websites
encrypted with my account" on, #583): "The Oracle browser on Chrome OS does not use the operating system's title bars".
Asked which windows, the owner chose **every window from outside the page**: Chromium's encrypted Oracle, its Tor
windows (Browse with Tor) and Linux apps, as Native already frames them all.

**Why it is so today.** The Chromium desktop draws title bars only for its own windows inside the desktop page (and normal Oracle's,
whose tabs are in the page). Everything else is a separate X window that rudolf-display, the Chromium desktop's minimal window
manager, fits above the taskbar with no frame of Rudolf's (1.6.1 Part 15, from before the rename: "Standard frames no Linux app's window"). With no
window manager it knows, Chromium draws its own frame (the shell's colour, "Rudolf OS", ⋮ – ▢ ✕), and Electron and GTK apps
draw theirs.

**The way (as Native, without changing what Chromium's page windows look like):**
1. **A strip for the bar.** rudolf-display places a shown app window below a title-bar strip at the top (the page's own
   title-bar height, from the settings it already reads), above the taskbar. Full-screen windows and games (borderless,
   screen-sized, `_NET_WM_STATE_FULLSCREEN`) keep the whole screen, as now; dialogs stay centred above their window.
2. **The page draws the bar in that strip.** The desktop page is the full-screen window behind; while an app window is
   shown it draws Rudolf's title bar there with the same code and look as its own windows (style, accent, the account's
   title-bar settings): the window's icon and title (/run/rudolf/windows), minimize (back to the desktop: wm "desktop"),
   close (wmcmd "close"), and the ⋮ menu where Rudolf's windows have one. Maximize/restore is not offered: Chromium shows
   one app window at a time, fitted. Clicks on the strip go to the page (it is the page's own pixels).
3. **The window's own bar off where the app allows.** rudolf-display announces itself as a window manager
   (`_NET_SUPPORTING_WM_CHECK`, as rudolf-native does), so Chromium leaves its own frame off (1.6.1 Part 15's finding);
   the encrypted Oracle's and the Tor windows' profiles get `browser.custom_chrome_frame: false` when the key is missing
   (rudolfd writes the Tor profile's Preferences already; orawin's in the account's folder, once). Part 15 item 1's list
   (`titlebars`: Chromium-based browsers, VS Code) then applies on Chromium too. Apps that always draw their own (Steam,
   Discord, Claude) show both, as on Native before Part 15's later items: what Native does for them is followed here.
4. **Nothing weakened:** the page learns only what /run/rudolf/windows already gives the taskbar; no new rudolfd request
   unless a check finds one is needed (then confinepure/winapi updated, the token and peer check as for every request).

**Tests:** a host test with rudolf-display and a stand-in app (fixtures/xwmclient.c) on Xvfb: the strip, full screen and
games untouched, a dialog, `_NET_SUPPORTING_WM_CHECK`, close and minimize through wmcmd/wm; the page's bar in Chromium with
a stand-in rudolfd (title, icon, the title-bar styles); Chromium and Native compared (same_t.sh) for an outside window.

**For the owner, on the Vivobook (Chromium):** encrypted Oracle, a Tor window, a Flatpak app (one that asks for a frame,
one that draws its own), a game in full screen; minimize and close from Rudolf's bar; the title-bar styles and colours.

**Status, 2026-11-22: items 1-3 built (unattended; PR "Rudolf's title bar on Standard's windows from outside the page", Standard being Chromium's old name).**
One change from the way above, asked for in the task's prompt and matching Native: the frame is a window of the page's own
(desktop/xframe62.js: `win()`, so its look, buttons, edges, menu, styles, workspaces and taskbar button are those of Rudolf's
windows), and the app's X window is placed in its inside, wherever the frame is: so **moving, sizing from every edge and corner,
maximize and restore** are offered (not only the fitted window of item 2). rudolf-display (its own functions, "1.6.2 Part 29"):
`/run/rudolf/wm` takes "win HEX X Y W H" (the place, kept per window; "win HEX" alone uses the last one, a window never placed is
fitted below the strip as item 1 says), `/run/rudolf/strut`'s "bar N" (the strip), `_NET_SUPPORTING_WM_CHECK` "rudolf-display"
(written again when the native desktop's is left), the place read every 15 ms for 1.5 s after one comes (a drag), a dialog centred
above its placed window. rudolfd: no new request; apps/show takes the place (x, y, w, h: four numbers in range, else as before) and
web/strut the bar; the Tor windows' Preferences and the encrypted Oracle's (`rudolf-apps chromeframe`, run as its user, only where
the key is missing) get `browser.custom_chrome_frame: false`. The page: a frame per window in apps/windows (not the browser window
for sign-in sites, nor a full-screen window or game: those keep the whole screen); the active frame's app is shown in it, anything
else clicked puts the app behind the page (as before) with its frame left in place showing the app's icon and name ("Click to show
it"); never shown over the lock screen, the saver, a prompt of the page's, or the frame's own menu where it would cover it. The frame
around the app is Native's: 1 px at the sides and bottom, 35 px above (Native's `_NET_FRAME_EXTENTS` 1 1 35 1). There is no
snapping on either engine (1.6.1 Part 15: the page has none), so none here. Apps that always draw their own bar (Steam, Discord,
Electron's `frame: false`) show both, as on Native for an app off the list; GTK apps with a header bar likewise.
**Tests:** `iso/qt/host/xframe162_t.sh` (37 + 5 checks; its own workflow, std-titlebars-check.yml): all pass on this host (Xvfb,
Chromium 153 as the desktop page, rudolf-display --input): the stand-ins with and without their own bar, a game, a dialog, GTK
3.24.41 and GTK 4.14.5 (gtk3/gtk4-widget-factory), Chromium with the system's title bar (as the encrypted Oracle and Tor windows)
and as an Electron-style app; rudolfd's own code (R1-R5). Unchanged: titlebar59_t.js 17/17, tbbtn59_t.js 15/15, sethooks61_t.js
6/6, taskbar144_t.js 30/30, tb_t.js 11/11, tbprog61_t.js 43/43, lx48_t.js 8/8, lxdesk_t.js 4/4, wmfocus_t.sh 20/20, wmdialog_t.sh
11/11, titlebars161_t.sh 16/16, csd161_t.sh 60/60 (Native and Chromium). **Not tested here:** several real monitors (Xvfb has one;
the frame's place is anywhere on the X screen, fitted windows stay on the main monitor as before), Steam, Discord, Firefox and Wine
themselves, the release in QEMU. **Left:** the app's own maximize and minimize buttons and a drag of its own bar
(`_NET_WM_MOVERESIZE`) do nothing on Chromium yet (Rudolf's bar does them); a window's content is not seen while it is behind the
page (its frame shows its name).

**Status, 2026-11-22: the left part built (unattended; PR "An app's own title bar and buttons on Chromium", branch
`app-own-buttons`).** rudolf-display (its own functions, `xa_*`) does what an app asks of its window manager as rudolf-native does
(csd_moveresize, csd_message: 1.6.1 Part 15), and says so in `_NET_SUPPORTED` (`_NET_WM_MOVERESIZE`, `MAXIMIZED_VERT`/`_HORZ`,
`HIDDEN`: GTK moves a window by itself without it): `_NET_WM_MOVERESIZE` (move, the 8 edges, the keyboard's move and size, cancel) is
done there with Native's drag_motion rules, which are the page's own drag and addResize (the pointer's way; at least 200 x 120 with
the frame; the frame's top not above the desktop's: web/strut's new `frame` value, the frame's top edge above the app, kept current
by the page); the app's window moves at once and the page is told (`/run/rudolf/wmask` "N at HEX X Y W H END", rudolfd's
apps/windows passes the checked lines on as `asks`), so its frame follows, the page's older places for it being set aside until the
page has the new one (2.5 s at most); `_NET_WM_STATE` maximized ("N max HEX 0|1|2") and `_NET_WM_STATE_HIDDEN` or `WM_CHANGE_STATE`
iconic ("N min HEX") are done by the page as its □ and _ do; the frame's maximized state goes back with its place (apps/show's
`max=1`, " max" in `/run/rudolf/wm`), and the app's window then says `MAXIMIZED_VERT,MAXIMIZED_HORZ`, so the app shows its restore
button. The page (xframe62.js `xfAsks`) asks apps/windows every 250 ms while an app is shown in its frame and every 40 ms during its
drag. Only for windows the page frames; full-screen windows and games as before. No new rudolfd request (apps/show's `max`, web/strut's
`frame` and apps/windows' `asks` are new fields of existing ones; the confinement lists unchanged). There is no snapping on either
engine. **Tests:** `iso/qt/host/xfask162_t.sh` 28/28 here (three runs): the stand-in drawing its own bar (fixtures/xwmclient.c, with a
new `hide`) asks each on Chromium (rudolf-display, the page in Chromium) and on Native (rudolf-native, the stand-in given Rudolf's
title bar there so the frames are the same), and the results are compared line by line (moved, the desktop's top, sized from each of
the 8 edges, the keyboard's move, size and Escape, maximized: the same place and state, not moved while maximized, restored, minimized
both ways, brought back): the same; GTK 3.24's widget factory's own header bar dragged and double-clicked; rudolfd's own code (R6-R8).
Unchanged: xframe162_t.sh 36/36 + 5/5, csd161_t.sh 56/56, titlebar59_t.js 17/17, tbbtn59_t.js 15/15, sethooks61_t.js 6/6,
taskbar144_t.js 30/30, tb_t.js 11/11, tbprog61_t.js 43/43, lx48_t.js 8/8, lxdesk_t.js 4/4, wmfocus_t.sh 20/20, wmdialog_t.sh 11/11,
titlebars161_t.sh 16/16. **Not tested here:** Discord, Steam, VS Code and Chromium's own title bars (Electron's and Chromium's custom
frame ask `_NET_WM_MOVERESIZE` as GTK does), several monitors (the drag's end goes through the page's monDrop, as Rudolf's bar's),
display scaling above 100 % (the 200 x 120 minimum is taken in the screen's pixels during the drag; the page's frame keeps its own
minimum after it). **For the owner (the Vivobook, Chromium):** an app's own title bar dragged (Discord or Steam), its own maximize
and restore, a double-click on its bar, its own minimize and the taskbar button back; a GTK app's header bar (if one is installed).

### 30. Two-player Library games on a home network: the LAN game relay (added on 2026-11-22)
Ember Reach's duels (rudolfos-library, Ember Reach 0.5.2) on a LAN as well as online; the owner: "Go with WebSocket and
LAN as the selectable options for networking for the player". A game page can't accept connections, so while a player
hosts, Rudolf OS runs a small relay on that computer, and the other computer finds it.
- **The relay:** `rudolf-duel serve` (iso/sys/rudolf-duel.c) speaks the Library relay's protocol (rudolfos-library
  docs/duel-protocol.md, tools/duel-relay/protocol.mjs), with one room, as `relay.mjs --lan CODE` has it.
  - The room has the code rudolfd chose, for that game and version. Another version is refused with a message.
  - The games' messages are passed to the other as sent, never with an address.
  - **Co-op wings (added on 2026-11-23, the Library's protocol 2 for Ember Reach's co-op, rudolfos-library
    docs/plan-ember-reach-pilots.md P5):** a host may make a room of two to four; each guest is given a seat (1-3) and
    the host is told. The host's messages go to every guest, or to one seat; a guest's go to the host, marked with its
    seat. A guest leaving frees the seat and the wing goes on; the host leaving ends it. Duels (protocol 1) are
    unchanged. Up to 6 connections (four players, and room to turn away more cleanly). duel162_t.sh 15b and 15c.
  - Limits (protocol.mjs's): 8 KB a message, 90 a second, 10 s to say hello, 60 s silent once paired; 4 connections.
    Text that isn't UTF-8 is refused.
- **Who and where:**
  - It runs as the signed-in account's own Linux user (the desktop's with nobody signed in), never root (it refuses
    to), with no new privileges and no extra groups.
  - It takes connections only from loopback and private addresses.
  - The firewall's new duel chain lets its port (47731) in from private addresses, never on a cellular interface. It
    is opened just before the relay starts and closed by its watcher the moment the relay ends.
- **When:**
  - Started only when the player hosts (the game kit's `lanHost` → desktop/duel62.js → rudolfd's `duel/host`).
  - Stops by itself when its duel ends (the hosting game leaves, or either player once paired), when no game hosts
    within a minute, or when nobody joins in 10 minutes. The game's `lanStop` (`duel/stop`) also stops it.
- **Found by multicast DNS:**
  - Announced as `NAME._emberduel._tcp.local` (the Library's protocol names it), with TXT game=, ver= and code=, on
    the interfaces that are up (not cellular). It answers only questions for itself, and says goodbye when it ends.
  - `duel/find` runs `rudolf-duel find` as the account's user and lists that game's duels on the network.
  - Port 5353 is shared with Find printers. The parsing is bounded and fuzzed.
- **Who may ask:**
  - rudolfd's `duel/` requests are authorized like the page's other system calls (the token and the peer check: only
    the desktop).
  - The desktop answers the game kit only for the project's own Library apps; an outside developer's app is refused.
  - Native's game windows are the same page, so it works the same on Native, Chromium and Lite.
- **Tests:**
  - `iso/qt/host/duel162_t.sh`: the real rudolfd and relay in namespaces of the test's own, with the firewall's
    rules, a home network and a cellular one. It covers the token and peer check; the relay's user; the port open only
    while hosting; found by mDNS from the home network but not the cellular one; a duel and another version through
    it; stopping when the host leaves, on duel/stop and with nobody hosting; duel/find; and the fuzz test.
  - `iso/qt/shell2/duel62_t.js`: the page answering the game kit.
  - `iso/qt/shell2/duelgame62_t.sh`: the Library's own two-page Ember Reach test, its LAN relay swapped for
    rudolf-duel: the LAN duel through it.
- **The owner's checklist (two computers on the home network, both on a 1.6.2 beta with this, Ember Reach 0.5.2):**
  1. A: Ember Reach › Duels › LAN › Host on this network. A room code shows.
  2. B: Duels › LAN › Find games. A is listed by its computer name: Join. The match starts on both.
  3. A round: each ship moves smoothly on the other screen, hits count on both, a kill takes the round.
  4. Finish, then Rematch on both. Close B's game window mid-match: A says "The duel was cut short".
  5. On A after the match: Settings › Security shows the firewall on, and System health › Security names no new
     listener.
  6. With A on a phone's hotspot or a cellular modem only: Host on this network says it isn't on a home network.

### 31. zstd for the system's images, measured (added on 2026-11-22)
The owner, 2026-11-22: "Add zstd compression to the plan" (after asking what uncompressing the system would do: more
disk and slower starts from slow drives and USB sticks, for a small gain on the first read; zstd keeps most of that gain).
**Today:** the four images (base 297 MB, chromium 131 MB, modules 97 MB, desktop 7 MB in release 2026112219) are made by
iso/systools/mklayers.sh with `-comp xz -Xbcj x86 -b 1M` (iso/systools/testkernel.sh the same for modules.sfs). xz makes
the smallest images but is the slowest of squashfs's compressions to read back; each block is unpacked on its first read
and then kept in memory. The kernel reads xz and zlib only (iso/kconfig.sh line 50: no SQUASHFS_ZSTD yet).
**Kept only if measured:** as Part 12, a change is kept only if it helps on at least one of the Vivobook and the Asus
desktop and hurts on neither.
1. **The kernel first:** SQUASHFS_ZSTD (and ZSTD_DECOMPRESS) built in, on x86-64 and ARM64 (iso/kconfig.sh,
   iso/kconfig-arm64.sh; WendigOS's kconfig on its branch too); the images unchanged. This goes out in a release
   before any image changes, so every system that updates already runs a kernel that can read the new images, and an
   older kernel never meets a zstd image (the updater checks it too: it refuses an image whose compression the running
   or next kernel cannot read, and says so).
2. **Measured in QEMU** (KVM, the release's layers made both ways from the same root, `SOURCE_DATE_EPOCH` kept so both are
   reproducible): for xz, zstd levels 15, 19 and 22, and lz4 for comparison, each with 1M and 256K blocks: each image's
   size; the time from start to "the desktop was ready" (the health log, 5 starts each, cold caches); Chromium's first
   start; Oracle's first page; a Library game's first start; CPU time spent in decompression; memory at idle; with the
   disk as virtio NVMe, as a slow USB stick (QEMU's throttling at about 30 MB/s) and as an eMMC-like disk (about 150 MB/s).
   Each desktop engine timed on its own (the owner, 2026-11-22: "Will native and lite benefit from zstd over xz as
   well?"): Native, Chromium and Lite all start from base.sfs, so all three gain there; only Chromium reads chromium.sfs
   at start-up, while Native and Lite read it at Oracle's first start (Oracle runs on Rudolf's Chromium on every engine),
   so for Native and Lite the start-up and the first Oracle start are reported apart.
3. **zstd for every image, for all three engines** (the owner, 2026-11-22: "Do zstd for all three instead of just
   chromium"): base.sfs, chromium.sfs, modules.sfs and desktop.sfs all made with zstd, so Native, Chromium and Lite
   each gain, not only Chromium. The measurements choose the level and the block size (the fastest to read at most
   about 20% larger than xz overall), not whether an image switches. If an engine or a disk kind comes out slower with
   zstd than with xz, that is reported to the owner before the switch, with the numbers.
4. **Updates:** the delta updates (.rzs) send changed blocks only, so the first update after an image's compression
   changes downloads that image whole (about 0.5 to 0.65 GB): said in the release notes and in the update's size shown
   before downloading. Later updates are deltas again. Recovery Mode is unaffected (it boots the official stable
   version's own kernel and images).
5. **Nothing weakened:** the images stay read-only, signed and checked whole as now; Secure Boot, lockdown and module
   signing unchanged; the build stays reproducible (two builds give the same images, checked in CI).
6. **The owner's checklist:** on the Vivobook (its own disk) and on the Asus desktop (live from a USB stick): restart 3
   times on each build, write down Settings › System health › Last starts, Chromium's and Oracle's first start (a
   stopwatch is enough), and Settings › System health's memory at idle, on each of Native, Chromium and Lite, in a table:
   machine, engine, build (xz/zstd), start, first Oracle, memory.

**Status (2026-11-23, item 1: the kernel first; the PR "zstd for the system's images, step 1").** iso/kconfig.sh and
iso/kconfig-arm64.sh build SQUASHFS_ZSTD in (it selects ZSTD_DECOMPRESS, built in already for the start-up image and
zram), and kconfig-required.txt requires it; the images are unchanged (xz). How the updater knows what a kernel reads:
the release list says it, signed: make_release.py writes "squashfs xz zstd zlib" from the kernel's own build
configuration (--kernel-config: ci_release.sh's and build_iso.sh's .config; a kernel kept from the previous release
keeps that release's line, --squashfs), and a row "C NAME COMPRESSION BLOCKSIZE" per layer from its squashfs superblock
(the compression's number in the 16 bits at byte 20). A list without the line is from before 1.6.2, whose kernels read
xz and zlib only. The kernel that reads a slot's layers is that slot's own (the start-up hands over to it with kexec
before mounting them), so rudolf-update checks each release against its own kernel: when checking (the signed rows: the
release is not offered), once downloaded (each layer's own superblock, which must also match its row), for the
recovery system and for a stick; and the running kernel for the one layer it mounts itself (a stick's base layer, for
its keys). make_release.py refuses to write such a release in the first place. Tested by iso/qt/host/sqcomp162_t.sh
(17 checks; the workflow sqcomp-check.yml, with real mksquashfs images). **This must be in a released beta before any
image switches** (item 3's PR says so).

**Status (2026-11-23, item 4: updates; the PR "zstd for the system's images, step 4").** What Settings › Update showed before:
"Download (only the changes)" on an ordinary connection (no size), and "up to N MB" (every file's size) on a metered one.
The first update after the switch downloads the changed images whole (deltas find no block in common between an xz and a
zstd image, or between two block sizes), so that was wrong. Now rudolf-update's status says what comes whole ("whole",
its bytes, "wholeLayers", "packed": each new layer's signed row C against the compression and block size in this
computer's own layer's superblock), and Settings says it on the button on every connection ("Download (about 530 MB)",
"Download over mobile data: about 530 MB") and why in the card, once; the download goes straight to the whole file for such
a layer (no delta scan first). An ordinary update is as before. Tested by iso/qt/host/updsize162_t.sh (8/8) and
iso/qt/shell2/updsize162_t.js (7/7), in sqcomp-check.yml. It needs item 1's rows (built on its PR) and must be in a
release before the switch too, so the first switched update already shows its size.

**Status (2026-11-23, item 2: measured; the workflow zstd-measure.yml, run 45211088792 on the layers and test kernel of run
45096614128).** QEMU with KVM on GitHub's runners (each job said "this runner has KVM"; 2 processors, 3400 MiB, q35, UEFI).
The newest beta's layers (release 2026112223, 1.6.2b) unpacked and made again from the same root with each compression
(iso/qt/sb/zs162_layers.sh, SOURCE_DATE_EPOCH kept): every variant's two builds are the same bytes; xz -b 1M's chromium and
desktop layers are byte for byte the release's own (base is not: see below). A test kernel that reads them all
(testkernel.sh: the release's configuration with SQUASHFS_ZSTD and SQUASHFS_LZ4; its modules made again with each, so every
variant runs the same kernel). Each variant installed as slot a on its own drive and started 5 times, cold (a new virtual
machine; the host's page cache dropped), on each disk (virtio NVMe; an eMMC-like NVMe limited by QEMU to 150 MB/s and 4000
reads/s; a USB stick: usb-storage on xHCI, 30 MB/s, 1500 reads/s) with each engine, after a first start (not counted) for the
first-time setup. 450 counted starts, none failed. "Ready" is the health log's line, which is in whole seconds.

#### Sizes (MB; the squashfs image, without its hash tree), made twice from the same root (SOURCE_DATE_EPOCH)

| variant | base | chromium | desktop | modules | total | against xz -b 1M | the two builds the same | xz -b 1M: the release's own bytes | made in (s) |
|---|---|---|---|---|---|---|---|---|---|
| xz-1m | 295 | 131 | 7 | 97 | **530** | +0.0 % | yes | no | 332 |
| xz-256k | 317 | 137 | 8 | 99 | **560** | +5.8 % | yes |  | 197 |
| zstd15-1m | 359 | 150 | 8 | 104 | **622** | +17.4 % | yes |  | 35 |
| zstd15-256k | 355 | 148 | 8 | 104 | **615** | +16.0 % | yes |  | 53 |
| zstd19-1m | 330 | 140 | 8 | 101 | **578** | +9.1 % | yes |  | 117 |
| zstd19-256k | 352 | 147 | 8 | 104 | **611** | +15.3 % | yes |  | 110 |
| zstd22-1m | 330 | 140 | 8 | 101 | **578** | +9.1 % | yes |  | 180 |
| zstd22-256k | 352 | 147 | 8 | 104 | **611** | +15.3 % | yes |  | 130 |
| lz4-1m | 449 | 180 | 10 | 120 | **759** | +43.3 % | yes |  | 51 |
| lz4-256k | 454 | 182 | 10 | 121 | **767** | +44.8 % | yes |  | 47 |

#### Start-up: the desktop was ready (the health log), s

| variant | nvme chromium | nvme native | nvme lite | emmc chromium | emmc native | emmc lite | usb chromium | usb native | usb lite |
|---|---|---|---|---|---|---|---|---|---|
| xz-1m | 25.0 | 16.0 | 16.0 | 20.0 | 16.0 | 16.0 | 24.0 | 17.0 | 17.0 |
| xz-256k | 21.0 (-4.0) | 13.0 (-3.0) | 14.0 (-2.0) | 18.0 (-2.0) | 13.0 (-3.0) | 14.0 (-2.0) | 22.0 (-2.0) | 15.0 (-2.0) | 15.0 (-2.0) |
| zstd15-1m | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 9.0 (-11.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 13.0 (-4.0) | 12.0 (-5.0) |
| zstd15-256k | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 9.0 (-11.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 13.0 (-4.0) | 12.0 (-5.0) |
| zstd19-1m | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 8.0 (-12.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 13.0 (-4.0) | 11.0 (-6.0) |
| zstd19-256k | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 9.0 (-11.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 12.0 (-5.0) | 12.0 (-5.0) |
| zstd22-1m | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 8.0 (-12.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 12.0 (-5.0) | 11.0 (-6.0) |
| zstd22-256k | 9.0 (-16.0) | 9.0 (-7.0) | 8.0 (-8.0) | 9.0 (-11.0) | 9.0 (-7.0) | 8.0 (-8.0) | 15.0 (-9.0) | 13.0 (-4.0) | 12.0 (-5.0) |
| lz4-1m | 9.0 (-16.0) | 9.0 (-7.0) | 7.0 (-9.0) | 9.0 (-11.0) | 9.0 (-7.0) | 7.0 (-9.0) | 17.0 (-7.0) | 14.0 (-3.0) | 13.0 (-4.0) |
| lz4-256k | 9.0 (-16.0) | 9.0 (-7.0) | 7.0 (-9.0) | 8.0 (-12.0) | 9.0 (-7.0) | 7.0 (-9.0) | 17.0 (-7.0) | 14.0 (-3.0) | 14.0 (-3.0) |

(s; the median of each disk and engine's starts, and in brackets the difference from xz-1m)

#### Chromium's first start, cold (s)

| variant | nvme chromium | nvme native | nvme lite | emmc chromium | emmc native | emmc lite | usb chromium | usb native | usb lite |
|---|---|---|---|---|---|---|---|---|---|
| xz-1m | 6.3 | 8.3 | 8.7 | 4.2 | 8.3 | 8.7 | 10.3 | 9.5 | 9.7 |
| xz-256k | 3.0 (-3.3) | 7.5 (-0.8) | 7.7 (-1.0) | 2.2 (-2.0) | 7.5 (-0.7) | 7.7 (-1.0) | 5.5 (-4.8) | 9.5 (+0.0) | 9.4 (-0.2) |
| zstd15-1m | 0.9 (-5.5) | 1.1 (-7.2) | 1.1 (-7.6) | 0.6 (-3.6) | 1.1 (-7.1) | 1.1 (-7.6) | 4.7 (-5.7) | 6.8 (-2.7) | 6.7 (-3.0) |
| zstd15-256k | 0.8 (-5.5) | 1.2 (-7.1) | 1.2 (-7.5) | 0.6 (-3.7) | 1.2 (-7.1) | 1.3 (-7.5) | 4.2 (-6.1) | 6.5 (-3.0) | 6.3 (-3.3) |
| zstd19-1m | 0.9 (-5.4) | 1.2 (-7.1) | 1.2 (-7.5) | 0.7 (-3.5) | 1.2 (-7.1) | 1.2 (-7.5) | 4.4 (-5.9) | 6.4 (-3.1) | 6.2 (-3.5) |
| zstd19-256k | 0.8 (-5.6) | 1.2 (-7.1) | 1.3 (-7.4) | 0.6 (-3.6) | 1.2 (-7.1) | 1.2 (-7.5) | 3.9 (-6.4) | 6.6 (-2.9) | 6.3 (-3.4) |
| zstd22-1m | 0.9 (-5.4) | 1.2 (-7.1) | 1.2 (-7.5) | 0.8 (-3.5) | 1.2 (-7.1) | 1.2 (-7.5) | 4.4 (-5.9) | 6.4 (-3.2) | 6.2 (-3.5) |
| zstd22-256k | 0.8 (-5.6) | 1.2 (-7.0) | 1.2 (-7.5) | 0.6 (-3.6) | 1.2 (-7.1) | 1.3 (-7.5) | 3.9 (-6.4) | 6.5 (-3.0) | 6.3 (-3.4) |
| lz4-1m | 0.8 (-5.6) | 0.9 (-7.4) | 0.9 (-7.8) | 0.5 (-3.7) | 1.3 (-7.0) | 1.4 (-7.4) | 5.7 (-4.6) | 8.2 (-1.3) | 8.1 (-1.5) |
| lz4-256k | 0.7 (-5.7) | 0.9 (-7.4) | 0.9 (-7.8) | 0.5 (-3.8) | 1.1 (-7.1) | 1.2 (-7.5) | 4.8 (-5.5) | 7.9 (-1.6) | 7.9 (-1.8) |

(s; the median of each disk and engine's starts, and in brackets the difference from xz-1m)

#### Oracle's first start, cold (Rudolf's Chromium with Oracle's own flags; s)

| variant | nvme chromium | nvme native | nvme lite | emmc chromium | emmc native | emmc lite | usb chromium | usb native | usb lite |
|---|---|---|---|---|---|---|---|---|---|
| xz-1m | 4.8 | 8.0 | 7.9 | 3.2 | 8.0 | 8.1 | 8.4 | 8.8 | 8.8 |
| xz-256k | 2.1 (-2.7) | 7.1 (-0.9) | 7.1 (-0.8) | 1.4 (-1.8) | 7.2 (-0.9) | 7.1 (-0.9) | 3.9 (-4.6) | 8.7 (-0.1) | 8.5 (-0.3) |
| zstd15-1m | 0.9 (-4.0) | 1.0 (-7.0) | 0.9 (-7.0) | 0.7 (-2.6) | 1.1 (-6.9) | 1.1 (-7.0) | 3.4 (-5.0) | 6.1 (-2.7) | 6.0 (-2.8) |
| zstd15-256k | 0.8 (-4.0) | 1.1 (-6.9) | 1.0 (-6.9) | 0.6 (-2.6) | 1.1 (-6.9) | 1.0 (-7.1) | 3.0 (-5.4) | 6.0 (-2.8) | 5.9 (-2.9) |
| zstd19-1m | 1.0 (-3.9) | 1.1 (-6.9) | 1.0 (-6.9) | 0.7 (-2.5) | 1.1 (-6.9) | 1.0 (-7.0) | 3.3 (-5.2) | 5.7 (-3.1) | 5.6 (-3.2) |
| zstd19-256k | 0.8 (-4.0) | 1.1 (-6.9) | 1.0 (-6.9) | 0.6 (-2.6) | 1.1 (-6.9) | 1.0 (-7.0) | 3.0 (-5.5) | 6.0 (-2.8) | 5.8 (-3.0) |
| zstd22-1m | 0.9 (-3.9) | 1.1 (-6.9) | 1.0 (-6.9) | 0.7 (-2.5) | 1.1 (-6.9) | 1.0 (-7.0) | 3.3 (-5.2) | 5.7 (-3.2) | 5.6 (-3.2) |
| zstd22-256k | 0.8 (-4.0) | 1.1 (-6.9) | 1.0 (-6.9) | 0.6 (-2.6) | 1.1 (-6.9) | 1.0 (-7.0) | 2.9 (-5.5) | 6.0 (-2.8) | 5.9 (-2.9) |
| lz4-1m | 0.8 (-4.0) | 0.8 (-7.2) | 0.7 (-7.2) | 0.5 (-2.7) | 1.3 (-6.7) | 1.2 (-6.9) | 4.4 (-4.0) | 7.3 (-1.5) | 7.3 (-1.5) |
| lz4-256k | 0.7 (-4.1) | 0.8 (-7.2) | 0.7 (-7.2) | 0.5 (-2.7) | 1.1 (-6.9) | 1.1 (-7.0) | 3.7 (-4.8) | 7.1 (-1.7) | 7.1 (-1.7) |

(s; the median of each disk and engine's starts, and in brackets the difference from xz-1m)

#### Memory at idle (MiB)

| variant | nvme chromium | nvme native | nvme lite | emmc chromium | emmc native | emmc lite | usb chromium | usb native | usb lite |
|---|---|---|---|---|---|---|---|---|---|
| xz-1m | 623 | 444 | 599 | 627 | 441 | 598 | 640 | 442 | 597 |
| xz-256k | 611 (-12.0) | 428 (-16.0) | 615 (+16.0) | 614 (-13.0) | 431 (-10.0) | 610 (+12.0) | 623 (-17.0) | 433 (-9.0) | 586 (-11.0) |
| zstd15-1m | 625 (+2.0) | 451 (+7.0) | 624 (+25.0) | 627 (+0.0) | 450 (+9.0) | 630 (+32.0) | 647 (+7.0) | 451 (+9.0) | 627 (+30.0) |
| zstd15-256k | 608 (-15.0) | 435 (-9.0) | 622 (+23.0) | 615 (-12.0) | 438 (-3.0) | 618 (+20.0) | 625 (-15.0) | 431 (-11.0) | 612 (+15.0) |
| zstd19-1m | 624 (+1.0) | 450 (+6.0) | 624 (+25.0) | 629 (+2.0) | 449 (+8.0) | 631 (+33.0) | 642 (+2.0) | 446 (+4.0) | 627 (+30.0) |
| zstd19-256k | 611 (-12.0) | 441 (-3.0) | 620 (+21.0) | 613 (-14.0) | 437 (-4.0) | 622 (+24.0) | 627 (-13.0) | 433 (-9.0) | 611 (+14.0) |
| zstd22-1m | 626 (+3.0) | 454 (+10.0) | 633 (+34.0) | 627 (+0.0) | 449 (+8.0) | 626 (+28.0) | 639 (-1.0) | 448 (+6.0) | 626 (+29.0) |
| zstd22-256k | 611 (-12.0) | 439 (-5.0) | 618 (+19.0) | 615 (-12.0) | 436 (-5.0) | 616 (+18.0) | 630 (-10.0) | 435 (-7.0) | 611 (+14.0) |
| lz4-1m | 638 (+15.0) | 451 (+7.0) | 631 (+32.0) | 641 (+14.0) | 454 (+13.0) | 633 (+35.0) | 658 (+18.0) | 450 (+8.0) | 623 (+26.0) |
| lz4-256k | 612 (-11.0) | 438 (-6.0) | 612 (+13.0) | 612 (-15.0) | 440 (-1.0) | 614 (+16.0) | 635 (-5.0) | 431 (-11.0) | 610 (+13.0) |

(MiB; the median of each disk and engine's starts, and in brackets the difference from xz-1m)

#### Decompression: every file of the four layers read once, cold (the first counted start of each)

| variant | nvme: read s / CPU s | emmc: read s / CPU s | usb: read s / CPU s |
|---|---|---|---|
| xz-1m | 34.9 / 36.1 | 34.7 / 35.6 | 36.4 / 36.6 |
| xz-256k | 36.9 / 36.8 | 36.5 / 36.7 | 38.8 / 37.7 |
| zstd15-1m | 3.2 / 3.0 | 4.2 / 3.1 | 21.2 / 4.1 |
| zstd15-256k | 3.6 / 3.5 | 4.1 / 3.5 | 20.7 / 4.2 |
| zstd19-1m | 3.6 / 3.5 | 4.1 / 3.5 | 19.5 / 4.5 |
| zstd19-256k | 3.6 / 3.5 | 4.1 / 3.5 | 20.5 / 4.3 |
| zstd22-1m | 3.6 / 3.5 | 4.1 / 3.5 | 19.6 / 4.5 |
| zstd22-256k | 3.7 / 3.5 | 4.2 / 3.6 | 20.6 / 4.2 |
| lz4-1m | 2.2 / 2.0 | 5.1 / 2.0 | 25.8 / 2.9 |
| lz4-256k | 1.9 / 1.7 | 5.0 / 2.0 | 26.0 / 2.5 |

(the median over the engines' jobs; CPU: the processors' system, irq and softirq time while reading, both processors)

Starts counted per variant, disk and engine: 5.

#### The choice

- zstd22-1m: start-ups -46.0 % against xz-1m on average, +9.1 % in size
- zstd19-1m: start-ups -45.3 % against xz-1m on average, +9.1 % in size
- zstd19-256k: start-ups -44.8 % against xz-1m on average, +15.3 % in size
- zstd15-1m: start-ups -44.1 % against xz-1m on average, +17.4 % in size
- zstd15-256k: start-ups -44.1 % against xz-1m on average, +16.0 % in size
- zstd22-256k: start-ups -44.1 % against xz-1m on average, +15.3 % in size

**Chosen: zstd22-1m**, -46.0 % start-up time against xz-1m on average, +9.1 % in size.

Not slower than xz at start-up on any disk or engine.

**What it says.** zstd is faster than xz on every disk and every engine, and by a lot: the desktop ready in 8-9 s instead of
16-25 s from NVMe and the eMMC-like disk, 11-15 s instead of 17-24 s from the USB stick; Chromium's and Oracle's first start
(what Native and Lite pay when Oracle opens) 1 s instead of 8 s, 6 s instead of 9 s from the USB stick; every file of the four
layers read with a tenth of xz's processor time (3.5 s against 36 s). In this kernel squashfs unpacks with one decompressor at
a time (SQUASHFS_DECOMP_SINGLE, the default), so xz's slow unpacking is felt in full. The levels hardly differ in reading speed
(zstd's speed is nearly independent of its level); they differ in size: 15 makes the largest, 19 and 22 the same with 1 MB
blocks (22 is 32 KB smaller in all), 256 KB blocks are about 6 % larger and save 10-15 MiB at idle on Chromium and Native.
lz4 reads fastest from NVMe but is 43-45 % larger, and from the USB stick it is slower than zstd (more to read at 30 MB/s).
Memory at idle with zstd -b 1M is within -1 to +10 MiB of xz on Chromium and Native, and 25-34 MiB more on Lite.
**Chosen by the plan's rule** (of the zstd variants at most about 20 % larger than xz, the fastest at start-up over every disk
and engine): **zstd level 22, 1 MB blocks**: +9.1 % in size (578 MB against 530 MB for the four), start-ups 46 % shorter on
average, and not slower than xz anywhere. (Level 19, 1 MB comes out the same within the health log's one-second steps and
the same size; 22 is taken as the rule takes it. It takes about 3 minutes longer to make in CI.)
**Not measured here / caveats:** QEMU, not the Vivobook or the Asus desktop (the owner's checklist, item 6); without
dm-verity (the slots had no signed list: its hashes are the release's own layers', and a layer that does not match them is
not started — see the next point); 2 processors in the virtual machine. Two findings on the way, for
the owner: (1) with Secure Boot off, a layer that does not match its signed hash does not start unchecked as the start-up
intends: the dm-verity mapping it made still holds the loop device, so the plain mount fails ("Device or resource busy") and
the start-up restarts; (2) a release's base layer is not the same bytes when made again from its own files, while chromium
and desktop are: most likely because ci_release.sh makes base with `sudo $MK`, and sudo drops SOURCE_DATE_EPOCH (the layer's time is
then the build's; step 3's repack passes it through sudo). Neither is changed here.

**Status (2026-11-23, item 3: the switch; the PR "zstd for the system's images, step 3").** Every image packed with zstd
level 22 and 1 MB blocks, as item 2's numbers chose (the PR "step 2's numbers": no disk or engine slower than with xz, so
switched): one place says it, iso/systools/sqopts.sh, read by mklayers.sh (x86-64 and ARM64; a mksquashfs without zstd is
not used), ci_release.sh, testkernel.sh and arm64_kernel.sh. ci_release.sh rebuilds only a layer whose files changed, so a
layer kept from the previous (xz) release would have stayed xz: its repack_layers makes every layer not packed as
sqopts.sh says again from its own files (SOURCE_DATE_EPOCH passed through sudo), the same bytes as one made fresh from the
same files, and says so in the release notes. The kernel kept from the release before (item 1's) reads zstd; its line is
carried (--squashfs), and make_release.py refuses the release if it did not. Tested by iso/qt/host/zsswitch162_t.sh (6/6,
in sqcomp-check.yml). **It merges only after item 1 has been in a released beta.** Recovery Mode is unaffected (it starts
the official stable release's own kernel and images).

### 32. Emu's Nintendo 64 and Dreamcast games, played for real (added on 2026-11-22)
The owner: "Create a scheduled task to test run the Dreamcast and N64 emulators for Emu, making test games specifically for
the test if needed." Until then the native path (1.6.1, PR #485: rudolfd's native/run with Flathub's Rosalie's Mupen GUI
and Flycast) had been tested only with stand-ins. Neither emulator had been run with a game.
- **The test games** (iso/qt/emu/, made fresh by each check, never committed; no Nintendo or Sega code, BIOS or game):
  - `mkn64.py`: a Nintendo 64 program, MIPS code assembled by the script. It shows red, green while A is held and blue while
    Start is held, drawn by the CPU and by the RDP. The first press of A writes "RUDOLF64" to EEPROM. It comes as .z64, .n64
    and .v64. There is no IPL3, Nintendo's or libdragon's: Mupen64Plus' HLE boot copies the header's boot area into the
    RSP's memory and runs it, so the program itself sits there. (It would not start on a real console.)
  - `mkdc.py`: a Dreamcast program, SH-4 code assembled by the script, with the same colours (the controller is read
    through the Maple bus). It comes on a .gdi (three tracks with ISO 9660 written by the script) and a DiscJuggler .cdi
    (1ST_READ.BIN scrambled, as on a CD). The check makes a .chd from the .gdi with chdman. The IP.BIN is the script's
    own: its header fields, and at 0x300 a jump to 1ST_READ.BIN. KallistiOS's makeip was not used. Flycast boots it with
    its HLE BIOS (reios), with no BIOS files.
- **The check** (`.github/workflows/emu-native-check.yml`, `iso/qt/host/emunat162_t.py`):
  - Both apps are installed from Flathub, system-wide. The real rudolfd and rudolf-display (as the window manager) run in
    private mount and network namespaces, on Xvfb, with a virtual Xbox 360-style gamepad (uinput).
  - Each game is added with games/import and started with native/run. Each must show red full screen, turn green with A
    held (gamepad and keyboard) and blue with Start held. N64's EEPROM must land in RMG's own folder.
  - Each emulator must end three ways with nothing left running: its window closed (Rudolf's close button), its own key
    (RMG's F12), and Emu's native/stop.
- **Found and fixed** (PR "Emu: N64 and Dreamcast games start, have controls and end"; tests `emunatrun162_t.sh` with a
  stand-in flatpak, `emunatsetup162_t.sh`):
  1. native/run freed qparam's static buffer. rudolfd ended ("free(): invalid pointer") on every N64 or Dreamcast game
     started, so no game ever started on 1.6.1.
  2. RMG's input plugin connects no controller until its settings have been saved once, and Emu starts it with --nogui,
     so N64 games had no controls. `emu-native-setup` (run as the player before the app) gives player 1 a profile, once:
     Automatic, with RMG's own gamepad fallback and Rudolf's keys. A saved profile is kept.
  3. RMG got --quit-after-emulation, so F12 (its Shutdown) closes it; otherwise an empty window stayed. Emu's N64 note
     said "Esc ends the game; F4 opens its settings": Esc does nothing there and F4 limits the frame rate. It now says
     F12, the keys, and Ctrl+I for the controller settings.
  4. native/stop left the emulator running. su starts the app in a session of its own, so the signals reached su and
     Flatpak's first bwrap only. `flatpak run --die-with-parent` now ends the sandbox with su (Sober's too).
- **Status (2026-11-22, scheduled task):** emu-native-check 72/72 on the fixes. That covers both emulators; every byte order
  (.z64 .n64 .v64) and every disc format (.gdi .cdi .chd); red, green and blue on the gamepad and the keyboard; full screen;
  the EEPROM save; and the three endings. Flycast needed no change. It opens full screen by itself and finds the gamepad.
- **Not tested here:**
  - The released ISO in QEMU (Emu's library and a game through the real desktop). Flatpak apps need an installed system
    with a RUDOLFDATA partition, and two Flathub runtimes (about 1.5 GB) would be downloaded inside the VM.
  - A real controller.
  - The VMU save (Flycast's own; the test game doesn't write one).
  - A signed-in account (the app then runs as the account's Linux user, reading /home/rudolf/Games).
- **The owner's checks on the Vivobook (a 1.6.2 beta with this):**
  1. Emu › Add games: an N64 game and a Dreamcast disc you own (.gdi with its tracks, .cdi or .chd).
  2. Start the N64 game. Rosalie's Mupen GUI downloads once, then the game opens full screen.
  3. A real controller works as player 1 with no setup, and so does the keyboard with no controller. Ctrl+I opens RMG's
     controller settings. F12 ends the game and returns to the desktop.
  4. The Dreamcast disc in Flycast: full screen, the controller works, Tab › Exit returns to the desktop.
  5. With a game open, start another from Emu ("Close it and play"). Then Task Manager shows one emulator only.
  6. Signed in to an account (not the desktop user): a game still starts and plays.

### 33. VPN: WireGuard, then OpenVPN, for the whole computer (added on 2026-11-22)
The owner, 2026-11-22, after asking whether Tor in Oracle is enough (it isn't for a work network, for apps outside Oracle's
Tor windows, or for calls and games) and what the best VPN would be: "Yes. That sounds like the best option."
**Already there:** the kernel's WIREGUARD (built in) and TUN (iso/kconfig.sh), and the nftables firewall
(iso/sys/root/usr/lib/rudolf/firewall). Missing: the settings and the code that brings a VPN up.
1. **WireGuard first:** Settings › Network › VPN: import a `.conf` (or its QR code from the camera), name it, connect and
   disconnect there and from the taskbar's network pop-up (its state shown there too), on Native, Chromium and Lite alike.
   rudolfd sets the interface up through the kernel's netlink itself (no wg tools shipped): the address, the peers, the
   routes for the whole computer (AllowedIPs), and the DNS servers the file names, so name lookups go through the VPN too.
2. **OpenVPN second:** a `.ovpn` file imported the same way; OpenVPN 2.6 with the kernel's data channel offload (DCO) where
   the server allows it; outside the Linux apps' sandbox, run by rudolfd only while connected. Its TLS library: OpenSSL if
   the base layer has it already, else mbedTLS (measured: at most about 3 MB on disk; nothing in memory while off).
3. **Who may do what** (the owner's choice): an administrator adds, changes and removes VPNs (behind the administrator's
   prompt; the files, with their private keys, kept where only root reads them, never in the page or an account's home)
   and sets, per VPN, who may turn it on and off: "Everyone" (the default), "Administrators only", or "Always on: nobody
   can turn it off". Any account may connect and disconnect a VPN set to Everyone without a password. Accounts under
   parental controls cannot turn a VPN off. The VPN is the whole computer's: turning it off while another account is
   signed in says so ("Ann's VPN is on for everyone on this computer").
4. **The kill switch** (administrator only, off by default): while a VPN marked so is meant to be on and is down, the
   firewall lets nothing out but the VPN's own server, until it is back or turned off.
5. **Oracle:** Tor windows unchanged; Settings says in a line that Tor then runs inside the VPN.
6. **Nothing weakened:** connecting goes through rudolfd's checked requests (confinepure and winapi lists updated), the page
   never runs a command; the firewall stays on; Secure Boot and module signing unchanged (WireGuard is built in; OpenVPN's
   DCO module signed as the others).
7. **Tests:** two QEMU guests (or network namespaces on the host) as client and WireGuard/OpenVPN server: connected, the
   whole computer's traffic and DNS through the tunnel (a capture outside it shows only the tunnel), disconnected, the
   kill switch (nothing out while it is down), the permissions (an account without the right refused, a child account
   refused off), import of malformed files refused. **The owner's checks:** a real VPN (a provider's or a home router's
   WireGuard) on the Vivobook: connect, browse, a call, sleep and wake, change Wi-Fi.

#### Status (2026-11-23, scheduled task)
- **Step 1, WireGuard (PR "VPN 1"):** built. The VPN helper (iso/sys/rudolf-vpn.c, /usr/lib/rudolf/root/vpn, run by
  rudolf-rootd: CAP_NET_ADMIN and the file capabilities only, no mount) sets the kernel's WireGuard up through netlink
  itself (rvpn0: key, peers, addresses, MTU; the whole computer's routes in a table of its own behind WireGuard's fwmark,
  as wg-quick does, so the server's own route stays outside the tunnel on any network; IPv6 made unreachable when the
  file has none; the file's DNS servers in /etc/resolv.conf and RUN/dns-vpn, which udhcpc.sh and the modem script keep
  while it is on). rudolfd's vpn requests (rudolfd-vpn.inc): add, rename, remove with an administrator's password checked
  by rudolfd; on and off by any account. The files root's 0600 in /persist/etc/vpn (0700); the key is never in an answer,
  a log or the page. Settings › Network › VPN (desktop/vpn62.js) and the taskbar's network pop-up (the page's and
  rudolf-native.c's fl_net: the VPNs' rows after the adapters). Not done: the QR code from the camera (Rudolf OS has a QR
  encoder, qr61.js, but no decoder; a decoder of its own is a part of its own).
  Tests (vpn-check.yml): qt/host/vpn162_t.sh (the real rudolfd and helper in namespaces of their own against the kernel's
  WireGuard as the server, a capture on the outside link), the parser's fuzz test, qt/shell2/vpn62_t.js, and the network
  pop-up on both engines (same_t.sh fly-net-vpn, fly-net-vpn-off).
- **Step 2, who may do what (PR "VPN 2", after VPN 1):** built. Per VPN, set by an administrator (its password, checked
  by rudolfd): "Everyone can turn it on and off" (the default), "Administrators only" (a standard account is asked for an
  administrator's password, checked by rudolfd; a signed-in administrator is not), "Always on: nobody can turn it off"
  (turned on at every start, vpn boot; off refused to everyone, an administrator's password included, until an
  administrator changes the setting). An account under parental controls (the page's a.pc) never turns a VPN off. The
  account is rudolfd's own record of who is signed in (HOME_SESSION), never one the request names. Turning off a VPN
  another account turned on asks first ("Ann's VPN is on for everyone on this computer"); the pop-up (both engines)
  opens Settings › Network for anything that needs a password or a question. Tests: vpn162_t.sh 18-25 (the policies,
  the child, Always on at rudolfd's start), vpn62_t.js 11-18.
- **Step 4, the kill switch (PR "VPN 4", after VPN 2; OpenVPN, step 3, comes last: it is the largest):** built. Per VPN,
  an administrator's (its password), off at first. While a VPN with it is meant to be on, the table inet rudolf_vpnkill
  (the VPN helper's, beside the firewall's own, so it holds whether that one is on or off) lets out only the tunnel, the
  VPN's server (WireGuard's marked packets, and the server's addresses as last found: its name cannot be looked up through
  it) and DHCP and IPv6's neighbour discovery (so the computer keeps its network); nothing is forwarded but into the
  tunnel. Gone when the VPN is turned off or its kill switch is. Tests: vpn162_t.sh K1-K5 (nothing out while the tunnel
  is down, back by itself with the remembered address), vpn62_t.js 18b.
- **Step 5, Oracle (PR "VPN 5", after VPN 4):** Settings › Network › VPN says in a line that Oracle's Tor windows then run
  inside the VPN (Tor connects through it; the VPN sees only that Tor is used). Tor itself unchanged. vpn62_t.js 1.
- **Step 3, OpenVPN 2.6 (PR "VPN 3", the last: after VPN 5):** built. A .ovpn file imported the same way, checked line by
  line against what a client's file may say (scripts, script-security, plugins, the management port, log and pid files,
  another config, a user, a folder, files of its own: refused with the line; certificates and keys only inside the file;
  a tap VPN refused; a provider's username and password asked for in the add dialog, kept root's 0600 beside it). The
  VPN helper runs OpenVPN (/usr/sbin/openvpn, Ubuntu 24.04's 2.6 with OpenSSL, which the base layer has) only while the
  VPN is on, as a daemon of its own outside the Linux apps' sandbox, from a run file it writes (the checked lines, the
  servers as found now so the kill switch knows them, rvpn0, nobody once connected) with itself as OpenVPN's route-up
  hook (the server's DNS servers; IPv6 unreachable when the server gives none). **DCO:** not used. OpenVPN 2.6 talks to
  the out-of-tree ovpn-dco module; Linux 6.16 and later (Rudolf OS's 6.18 included) have their own in-tree ovpn module
  instead, which needs OpenVPN 2.7 (not in Ubuntu 24.04, whose packages the base layer is made from). So OpenVPN runs with --disable-dco: its data in its
  own process (measured in the test: about 9 MB of memory while connected, nothing while off). The way to DCO later:
  CONFIG_OVPN in kconfig.sh (built in, signed with the kernel) and OpenVPN 2.7. Disk: the check workflow says what the
  base layer lacks of it (the program is about 0.9 MB; ci_release.sh says the total at each build; the aim is about 3 MB).
  Tests: qt/host/vpnovpn162_t.sh (an OpenVPN server of the test's in a namespace: refused files, connected as nobody,
  traffic and DNS through it, a capture outside, the kill switch, started again by itself, off with nothing left, a
  login), the fuzz test of both parsers, vpn62_t.js 2b-2c.

### 34. Scanners (added on 2026-11-22)
The owner, 2026-11-22: scanners and network shares are what is left to add from what Mint and Ubuntu have (a phone link,
fingerprint sign-in, firmware updates and remote access not needed: Bluetooth, already handled, or already there).
1. **Driverless first:** most scanners and printer-scanners from about 2015 speak eSCL (AirScan) or WSD over the network;
   sane-airscan finds them (mDNS, as the printers' discovery of #574 does, with the firewall on) and scans. USB ones that
   speak eSCL go through ipp-usb, which Rudolf already runs for USB printers (usbprint).
2. **Older USB scanners:** SANE's backends that are free to ship (Canon's pixma among them; check each licence), as a
   small set chosen by what is common, not all of SANE.
3. **A Scan app** of Rudolf's own: the scanners found, a preview, the area, colour or grey, resolution, several pages into
   one PDF, saved as PDF, PNG or JPEG in the account's Documents (or where chosen); the same on Native, Chromium and Lite.
   Linux apps (Simple Scan in the Debian sandbox) may use the same scanners.
4. **Nothing weakened:** scanning runs as the account's own Linux user where it can (the USB device given to it while it
   scans); no listener reachable from outside; the firewall on.
5. **Tests:** a virtual eSCL scanner on the host and in QEMU (a stand-in server answering eSCL with a known picture), the
   page scanned and checked; a USB stand-in where QEMU allows. **The owner's check:** the Canon (if it scans) over USB and,
   if it has it, over Wi-Fi; one page and three pages into a PDF.

**Status (2026-11-23, the scheduled task):** step 1 built, **PR scan-driverless** (one PR per step, in order: 1 driverless
scanning, 2 the Scan app, 3 older USB scanners, 4 Linux apps). `rudolf-scan` (iso/sys/rudolf-scan.c, GPL-2.0-or-later)
finds eSCL scanners by multicast DNS (_uscan/_uscans, as rudolf-print finds printers: from port 5353, the firewall's mdns
chain), WSD ones by WS-Discovery (from port 3702; the firewall's new wsd chain lets port 3702 in from private addresses
only for ten seconds after `firewall wsd open`, and only ProbeMatches for its own random MessageID are read) and USB ones
that speak eSCL through ipp-usb's address; it scans with libsane (opened with dlopen) and sane-airscan, each scan with its
own SANE configuration naming just that scanner (sane-airscan's own discovery, which needs Avahi, off), and keeps pages as
PNG; `save` makes one PDF of several pages (JPEG for colour and grey, 1-bit for black and white: its own encoder), PNG or
JPEG, never over another file. usbprint's guard gains `scanner allow|done UID` (an account's user reaches ipp-usb's port
only while it scans; the set's element times out in 15 minutes). The base layer gains libsane.so.1 (SANE's dll backend:
GPL-2.0-or-later with SANE's exception) and libsane-airscan.so.1 (GPL-2.0-or-later with its linking exception) from
Ubuntu 24.04's libsane1 1.2.1 and sane-airscan 0.99.29; every library they need is in the base already. Measured: 495 KB
on the disk (rudolf-scan 149 KB, libsane 94 KB, sane-airscan 251 KB); nothing in memory while idle (no process), about 62
MB at most scanning A4 at 300 dpi in colour, about 28 MB making its PDF. Tests: qt/host/scan162_t.sh 30/30,
qt/sb/sc162_t.py (QEMU, the release with this tree's files; the USB path only on the host: QEMU has no emulated IPP over
USB device), .github/workflows/scan-check.yml. Not testable here: scanning over WSD itself (the stand-in answers
discovery and metadata, not WS-Scan's jobs): the owner's check.
Step 2 built, **PR scan-app** (after scan-driverless): desktop/scan62.js (the app; File Explorer's "📠 Scan", the Print
dialog's "📠 Scan…", Settings › Devices' Scanners section) and rudolfd's scan/* requests (iso/sys/rudolfd-scan.inc: find
as the desktop's user after the firewall's WSD window; caps, start, page, save, drop as the account's own Linux user, no
new privileges, its session's pages in ~/.cache/rudolf-scan/S; a USB scanner reached by that user only while it scans
through the network helper's new `usbscan allow|done UID`; save with to= writes the file into the account's own folder as
that user, without it answers the file for C:). Tests: qt/shell2/scan62_t.js 17/17 (end to end with rudolf-scan and the
stand-in), qt/native/same_t.sh's scan cases (Native against Chromium), qt/sb/sc162_t.py's phase A (the release in QEMU
with this tree's rudolfd and page: an account signed in, the app driven, the PDF in Documents its user's, 0644).
Step 3 built, **PR scan-usb** (after scan-app): systools/mkscan.sh puts SANE's pixma, genesys, epson2, epsonds, plustek,
canon_lide70, xerox_mfp and fujitsu drivers in the base layer (every one GPL-2.0-or-later with SANE's exception; no
firmware; no library the base does not have), each with sane-backends' settings for USB only (no net, tcp or scsi lines;
pixma's networking off), their list (/usr/share/rudolf/scan-backends) and SANE's USB scanners' ids (scan-usb-ids, 1114
from its 20-sane.hwdb). rudolf-scan find lists the USB scanners on that list (not one ipp-usb already serves as eSCL);
a scan of one (sane:usb:VVVV:PPPP) loads the drivers and takes the device at its bus and number. /usr/lib/rudolf/scanusb
(through the devices helper's new `scanusb allow|done UID`) gives the scanners' device nodes to the scanning user (its
own, 0600) for the scan and gives them back as they were. Measured: 2870 KB for all of scanning (steps 1 and 3; the
drivers 2.4 MB). Tests: qt/host/scanusb162_t.sh 13/13 (rudolf-scan through SANE's test driver pixel for pixel against
scanimage: colour, three-pass, 16-bit, grey, 1-bit; the feeder; cancel; find from a stand-in sysfs; no internet socket
from the drivers; scanusb on stand-in device nodes; the devices helper). QEMU cannot stand in for a USB scanner (no
emulated device speaks a scanner's protocol; usb-host passes a real one through): the owner's check.
Step 4 built, **PR scan-linux** (after scan-usb): **network scanners yes, USB scanners no.** After each Find scanners,
rudolfd writes the network ones (eSCL and WSD, by address; names and addresses kept to safe characters) as sane-airscan's
settings, its own discovery off, to /persist/etc/rudolf/scanners.conf (iso/sys/rudolf-scanconf.h; rewritten in place, kept
when nothing was found); rudolf-debian binds it read only over Debian's /etc/sane.d/airscan.conf when Debian has SANE
(Simple Scan brings libsane1 and sane-airscan). Safe: Simple Scan reaches those scanners as any program of the account
reaches the network (outgoing connections only); nothing new listens; discovery stays Rudolf's (WS-Discovery's answers
would not pass the firewall in Debian, and Debian has no Avahi). USB scanners are not given: a Linux app would need the
raw USB device for its whole session, and Debian's drivers are not Rudolf's checked set; Scan stays the way to scan
them. Tests: qt/host/debscan162_t.sh 6/6, debhome_t.sh 6/6 unchanged.

### 35. Network shares in File Explorer (added on 2026-11-22)
1. **Windows and NAS shares (SMB):** File Explorer's Network lists the shares found on the home network (WS-Discovery and
   mDNS, with the firewall on), and a share's address typed (\\server\share or smb://server/share). Signing in with a name
   and password (kept in the account's keyring if asked), or as a guest where the share allows it. Opened as a folder:
   browse, open, copy to and from, drag onto the desktop, as any folder.
2. **How:** the kernel's SMB client (CIFS, SMB 3 only by default, SMB 2.1 if asked; never SMB 1), built as a signed module,
   mounted by rudolfd's checked request for the account's own Linux user only (its files owned by that user, under its own
   folder; other accounts cannot see them), unmounted at sign-out. NFS for NAS boxes that offer only NFS, later, if asked.
3. **Recent shares:** listed in File Explorer for the account, reconnected when opened (not at start-up, so a missing
   server never slows the start).
4. **Nothing weakened:** no share served from Rudolf (only a client); passwords never in the page or a file; encryption asked
   of the server where it supports it; the firewall unchanged.
5. **Tests:** a Samba server in a network namespace or second QEMU guest: found, signed in, a file copied each way, a guest
   share, a wrong password, a share of another account not seen. **The owner's check:** a share on a Windows computer or a
   NAS at home, if there is one.

**Status (2026-11-23, the scheduled task):** step 1 (PR "Network shares, step 1"): CIFS a signed module in iso/kconfig.sh
(SMB 2.1 and 3 only: CIFS_ALLOW_INSECURE_LEGACY off, so the kernel itself has no SMB 1 or 2.0; no upcalls, RDMA, cache or key
dump; no SMB server), in iso/kconfig-required.txt; .github/workflows/shares-check.yml builds this tree's kernel and checks the
module (iso/qt/host/cifsmod62_t.sh: signed, SHA-256, no device alias, so it is loaded only when a share is mounted).
Step 2 (PR "Network shares, step 2"): rudolfd's shares/ requests (iso/sys/rudolfd-shares.inc: open, close, the open ones,
list, found, kept, forget); the drives helper's share-mount, share-umount, share-umount-all (rudolf-drives.c: the kernel's SMB
client through fsopen/fsconfig, one option at a time, so nothing in a name or password is read as an option; for the signed-in
account's own Linux user only, at /run/rudolf/shares/UID/ID, 0700, files 0600, nosuid, nodev, noexec; SMB 3 with "seal" first,
without it only where the server has no encryption; 2.1 only when asked; a guest anonymously, then as "guest"); rudolf-shares
(iso/sys/rudolf-shares.c, run as nobody: resolve by DNS or multicast DNS, probe, list by its own small SMB 2.1/3 client with
NTLMv2 and signing, find); the password in the account's keyring only when asked (rudolf-portal --keyring-store share-ID);
fs/ reaches only the signed-in account's open shares, links followed must stay inside the share (shares_path_ok); every share
closed at sign-out (au_session_stop). Tests: iso/qt/host/shares62_t.sh (Samba in network namespaces, the runner's kernel) and
iso/qt/sb/shares62_q.py (the newest beta with this tree's kernel and programs, two accounts) in shares-check.yml.
Step 3 (PR "Network shares, step 3"): File Explorer's Network (desktop/shares62.js; five one-line hooks in files25.js: the places,
the Network view, the address bar, a share's Disconnect, and the window's xNetApi): the computers and NAS boxes found, signing
in (name, password, guest, "Remember the password", More options: domain and SMB 2.1), a server's shared folders, a share opened
as a drive pane (so copying, opening and dragging onto the desktop are the drives' own: xfer61.js, deskxfer61.js), the open
shares in the places, the account's recent shares (its own settings, no password; reconnected only when clicked), \\server\share
and smb:// in the address bar, Disconnect. The firewall's wsd chain lets in WS-Discovery's answers only (3702 from 3702, private
addresses, not cellular; nothing listens on 3702 but rudolf-shares find for its two seconds). Tests: iso/qt/shell2/shares62_t.js
(Standard's page in Chromium and Native's app window in WebKit, Native's engine, compared), shares62_t.sh's firewall checks,
shares62_q.py's found checks (20-22).
**Follow-up (PR "Network shares: the page check's Native window in WebKit…", after #636, #642, #643 were merged):** found by
the checks' first full runs: rudolfd's shares_body kept the third line's newline in the domain (every open and list refused);
the account's login keyring, though without a password, could be locked, so nothing was kept (rudolf-portal now unlocks it when
that needs no prompt; Blitzen's tokens had the same); after a share opened only the places are drawn again (files25.js
xNetApi.side); the checks themselves (WebKit's own account for Native's window, the kernel artifact's path, the stand-in servers
in a clean environment, 1d). Results (shares-check.yml run 45149746135): QEMU 27/27 on the newest beta with this tree's kernel,
host 21/21 (real mounts through the runner's kernel), page 38/38 (Standard in Chromium, Native's window in WebKit, compared),
module 10/10. **Known difference, from before Part 35:** File Explorer's "Folders on this device" (Import a folder…, Export
selection…) is Chromium's File System Access API, so Native (WebKitGTK) does not show it.
**Left:** NFS (only SMB is built: NFS for NAS boxes that offer only NFS, later, if asked; the kernel's NFS client is there, the
mount and its user mapping, root squash and Kerberos-less security, are not quick to make safe). Real hardware: the owner's checks.

### 36. Desert Camp, the third moving background (added on 2026-11-22)
The owner, 2026-11-22: a third dynamic background in Display Properties: an open desert with sparse dry foliage and a few tents
across it, one in front; light mode a bright orange mirage sunrise (the mirage animated, the campfires smoking); dark mode the
tents lit from inside, blurred by the fabric, the campfires burning calmly, twinkling stars and a nebula with shooting stars now
and then; very sparse high clouds in both. Then: the tents closer together with each campfire in the middle of its cluster;
more variety in the tents' shapes and styles; the campers' things where people leave them; the tents behind one another in the
right order.
**Done (PR "Desert Camp"):** the picture (iso/systools/backgrounds62/desert.py, procedural; the owner's photos only a reference),
`DYN.desert` with `DYN_LIVE`; the moving parts in desktop/desert62.js (Chromium and Lite) and rudolf-native.c `ds_draw`
(Native), worked out from the time alone so both draw the same frames (desert62_t.js 11/11: Native's frames against the page's,
under 0.05 % of pixels differ); stopped when not seen, in power saver, half the frames on battery, still with Reduce motion.
**The owner's check:** Display Properties › Dynamic Backgrounds › Desert Camp on the Vivobook, light and dark, on Native,
Chromium and Lite.

### 37. The taskbar at the left or the right: its pop-ups and menus (added on 2026-11-22)
The owner, 2026-11-22: "Some of the taskbar menus and visuals when set to the left and right side options need correction."
Found on the page (screenshots of every menu with the taskbar at each side) and in rudolf-native.c, the same on both:
Quick settings, the notifications and the calendar opened in the bottom-right corner (as for a taskbar at the bottom: over a
taskbar at the right, across the screen from one at the left); a right-click menu opened at the pointer over the taskbar; the
desktop's inset (--bw) followed the taskbar's width only at the clock's next minute, so a growing taskbar covered the icons.
**Done (PR "The taskbar at the left or the right"):** desktop/tbside62.js (beside their buttons as flyPlace places the network's
and the sound's; menus kept off the taskbar; --bw following the taskbar's width); rudolf-native.c the same (fl_place_over for
quick settings, the notifications and the calendar; cm_open off a side taskbar). tbside62_t.js 8/8; the native desktop built
in tbside-check.yml. **The owner's check:** the taskbar at the left and at the right on the Vivobook, on Native and Chromium:
each pop-up and menu, and anything else that still looks wrong (with a screenshot).

### 38. Smaller pages for the native desktop's app windows, measured (added on 2026-11-22)
The owner, 2026-11-22, after a screenshot of Task Manager on the Vivobook (two WebKitWebProcess, 434 MB and 354 MB by their RSS)
and another session's suggestion that some windows could run "at a fraction of the MB": "Yes, add it to the plan and take the
measurements necessary. Follow your suggested steps to implement the improvement."
**Why:** on the native desktop every app window loads the whole desktop page (index.html#app=NAME, oneapp59.js): the core of
base_v24.html (about 1.8 MB of script) and the modules (about 2.8 MB), less the self-contained apps the build already moves to
files loaded when opened (1.5.9 plan 10.1) and what 1.6.1 Part 23 B (lean61.js) stops an app window from building. Each window's
page is a whole document with all of that parsed and kept, even in the shared web process; Task Manager has a web process of its
own since #598 (kept: it stays responsive while the shared one is busy). Chromium mode is not concerned: its windows are part of
its one page.
**The readings (devlink, read-only; PSS / private, MB):**
- 2026-11-22 20:24 CST (000567; 12.5 min after start; Task Manager and one other window open): the shared web process 325 / 264,
  Task Manager's own 190 / 131, rudolf-native 145 / 95, the network process 33 / 22; memory used 1.4 GB of 3.4.
- What each kind of window adds, 2026-11-22 21:19-21:22 CST (devlink 000568-000570; the owner closed Task Manager, opened
  Calculator and Notepad, reopened Task Manager, then opened Settings; own memory, MB):
  - Calculator and Notepad together: the shared web process 264 -> 294, about **15 MB each** (they reuse what the shared
    process has already loaded);
  - Task Manager reopened: its own web process 132 again (110-132 as WebKit tidies it): **about 130 MB**, all of it its own;
  - Settings: the shared process 294 -> 331 at once and 466 a minute later as its panels came in: **about 170 MB**;
  - Xorg 92, rudolf-native 96, the network process 22-40 (unchanged by the windows).
- After a restart, 2026-11-22 21:28-21:36 CST (devlink 000574-000577; the kernel now refuses even root the processes'
  smaps after the restart, so these are /proc/PID/status's RssAnon, the processes' own memory): signed in, nothing open, the
  system used 650 MB (the hidden page 85, rudolf-native 69, Xorg 77, the network process 16); **WordPro +131 MB**;
  **SpreadsheetPro +41 MB more** at first (both Office apps 85 -> 257 MB), settling to 216 a minute later (WebKit's tidying,
  rudolf-native.c's memory-pressure settings); the rest of "used" rising with them was the kernel's caches (slab about 270 MB),
  given back under pressure, not a program's.
  The owner, 2026-11-22: "It feels like Rudolf should actually be running a lot leaner than it currently does."
  So: Task Manager (its own process, the whole page loaded fresh), Settings and the Office apps (WordPro, SpreadsheetPro,
  PresentPro) are where the memory goes; a small app in the shared process costs little, below this part's 40 MB bar: Calculator, Notepad and the like are
  not moved (step 3 kept only for an app measured above the bar).
- On the host (Chrome 153's renderer, 2026-11-22, private / PSS MB): a blank page 26 / 50; the desktop page signed in 106 / 134;
  as an app window (#app=taskmgr) 101 / 129; the same page with its scripts taken out 31 / 55 (its styles and markup cost about
  5 MB). So nearly all of a window's cost is the page's 3.5 MB of script being loaded, compiled and kept (about 75 MB here),
  while the scripts' live objects are small (a JS heap of 4 MB after collecting). A small page with a tenth of the script
  should bring a window from about 100 MB to about 35 MB in Chrome; WebKit's figures (JavaScriptCore) are to be measured the
  same way on the Vivobook before and after.
**Steps (each kept only if the numbers say so):**
1. **Measured on the Vivobook** (above), and on the host: each window kind's cost in the shared process and in its own; a web
   process's floor with a near-empty page; what of the page a window really runs (Chromium's precise coverage of a Task Manager,
   a Calculator and a Notepad window through a test session), so the saving is known before building.
2. **Task Manager first:** `build19.py` also makes a small page for it (`a/app-taskmgr.html`, from the same modules and the parts of
   base_v24.html it needs, by a list in the build, never a copy), which the native shell opens for Task Manager instead of
   index.html#app=taskmgr; in its own web process as now. The same rudolfd token, peer check and confinement; nothing new asked of
   rudolfd. Tests: the small page against the full page's Task Manager (its DOM, its tabs, every action; as sethooks61_t.js
   compares), Native against Chromium (same_t.sh), and the memory before and after (host and the owner's Vivobook).
3. **(By the readings: only apps measured above 40 MB; Calculator and Notepad are not.) Then the simple apps, one at a time** (Calculator, Notepad, the media player; not the shell's hidden
   page, File Explorer, Blitzen or the Office apps, which use most of the page), each kept only with a measured saving worth it
   (aim: 40 MB or more per window) and its own comparison test.
3b. **The Office apps** (WordPro, SpreadsheetPro, PresentPro), right after Task Manager: a small page each from the same
   sources (their groups are already files loaded when opened; what remains is the whole page under them), with their
   comparison tests; measured before and after.
3c. ~~**The shell's hidden page**~~ **dropped** (the owner, 2026-11-23 18:51 CST: "drop the desktop background trimming
   idea"): it needs most of what it starts, and step 1 found the cost is the page starting; the estimate was 0-25 MB.
4. **Settings, panel by panel** (the owner names it with Task Manager as the main concern): Settings reaches into most of the
   page, so a small page per panel (Sound, Display, Network...) rather than one for all of it, each with its comparison test.
5. **Oracle's Chromium apart: moved to 1.6.3** (docs/plan-1.6.3.md Part 4; the owner, 2026-11-23 18:51 CST: "Move the Oracle
   trimming to 1.6.3").
5b. **Longer term (WendigOS, docs/plan-3.0.md):** the core apps rewritten natively (GTK, 10 to 40 MB a window instead of a
   whole page each): the lean end of this, too large for 1.6.x; the owner's WendigOS session reads this part.
6. **The sign-in screen's flash:** each app window loading the whole page showed the desktop's sign-in screen for a moment
   before its app (the owner saw it early in Native's work; it was hidden since); a small page has no sign-in screen at all.
7. **Nothing weakened, nothing drifting:** a module missing from a small page is a test failure, never a quiet gap (each small page
   checks at load that the functions its list says it needs exist, and its test runs every action); Native keeps looking and
   working exactly as Chromium.
**The owner's checks:** Task Manager (and each app moved) on the Vivobook: everything it does, and the memory in Task Manager's own
Processes tab before and after.
**Step 1, measured on the host (2026-11-23; Chromium 157, `iso/qt/shell2/lean162m.js`; a renderer's private memory, MB, 20 s after
the window opened, alone in its browser):**
- How it is read: `memraw` starts Chromium by hand with no automation attached. Playwright's network domain keeps every response's
  body, the page's 3.7 MB among them, so the plan's first host readings (101 MB) were about 15 MB too high. Read this way: a blank
  page 19.6; the desktop page without its scripts 25.5-27.9; the page's script read but not run (a syntax error at its end) 37-38;
  the whole page as a Task Manager window 72-75; **the whole page with no app at all (#app=none) 76**. So Task Manager itself costs
  nothing. What costs is the whole page starting.
- Where it goes (the page cut short with `throw 0` at statement boundaries, no app): reading and compiling the script about 11;
  base_v24.html's own code before the modules about 11 (spread across it); every module's setup about 8 (spread: no module over
  2); the sign-in (the native session, `userLogin` and its additions, the catalogue, `oaOpen`) about 18. Moving only the functions
  that do not run into a file of their own (1.5 of the 3.5 MB of script) saved 2-3 MB. A small page has to leave out what the page
  *does* at start, not only what it holds.
- Chromium's coverage (precise, function by function, `lean162m.js cover`) of a session of every tab and action: a Task Manager
  window runs about 380 of the page's 2,109 top-level functions, in 79 of its 159 modules (most of them at sign-in). A Settings
  window run through every panel runs 107 modules (1,581 function starts); each panel adds 15 to 41 modules to what Settings runs
  as it opens (Display 41, Security 26, Internet 29, the smallest Notifications 15).
- The same in WebKit (JavaScriptCore): rudolf-native under Xvfb on GitHub's runner (`lean162_t.sh` on the branch
  `lean-taskmgr-small`), Task Manager's own web process: 94.5 MB private with the whole page (step 2 below).

**Step 2, Task Manager's small page: built, measured, not kept (2026-11-23).** The numbers said no, so by this part's rule the
small page is not in the release. It is kept on the branch `lean-taskmgr-small` (PR #659's first commits) in case Part 39's native
Task Manager is far off.
- What was built. `desktop/lean62.py` made the small page from the whole page as built, read statement by statement, keeping a
  list: 36 modules, 71 of base_v24.html's functions, every variable those read, every app's registration, shortcut and setting
  default. Everything else went into one file read only if ever called. What the whole page does at each sign-in for the whole
  desktop was left out: the start menu's catalogue, the desktop's icons, the lists. The hidden page named the small page to
  rudolf-native (op `tmpage`), which opened Task Manager there (`/?oa=ID`, served by rudolfd as the apps' page; nothing new
  asked of rudolfd).
- How it was checked. In Chromium it matched the whole page's Task Manager in all 22 steps (every tab and action), in what it
  told the shell and asked rudolfd, and in the settings it saved (`lean162_t.js`: 10/10). Native against Chromium was the same
  for Task Manager's rows, its title bars and its tabs (`same_t.sh` 8/9; Performance's live graphs differed). In WebKit
  (`lean162_t.sh`) the shell named the small page and opened it in Task Manager's own web process, every tab worked, and nothing
  else of the page was read.
- **The numbers:**

  | Task Manager's memory (private) | Whole page | Small page | Saved |
  |---|---|---|---|
  | Chromium, here | 74.2 MB | 63 MB | about 11 MB, 15 % |
  | Chromium, GitHub's runner | 61.7 MB | 53.1 MB | 8.6 MB |
  | **WebKit (rudolf-native), GitHub's runner** | **94.5 MB** (PSS 147.6) | **91.5 MB** (PSS 144.4) | **3 MB, about 3 %** |

  rudolf-native's WebKit is what the owner's Vivobook runs, so the saving there would be a few MB, far below the 40 MB aim, for
  about 3.5 MB more in the release and another list to keep up to date. WebKit's JavaScriptCore keeps much less of the script it
  never runs than Chromium does; what a WebKit web process holds is mostly its own floor and what the page does as it signs in.
  The real fix is Part 39's native Task Manager (aim 15 to 40 MB).
- What stays from this step: the measuring tool (`iso/qt/shell2/lean162m.js`: coverage, and memory read without automation),
  Task Manager's stand-in answers for the stand-in rudolfd (`iso/qt/host/fixtures/tm62.json`, `native_rd.py`'s `DIR/tm.json`),
  and these readings, for Part 39's comparisons.

**Step 4, Settings panel by panel (measured, not done):** Settings in Chromium is 100-104 MB. A small page keeping every module
the coverage saw Settings run (107) gave 99-101 MB, the same. A page per panel would start from about what Task Manager's small page cost (60 MB in Chromium, about 3 % less
than the whole page in WebKit), plus the panel's 15 to 41 modules. That would save at most 30-35 MB, below the 40 MB bar. It would also change how
Settings moves between panels: each panel would be a page of its own, or the rest of the page would be read at the first panel
change, back to the whole page. So it is written up as not worth it. Settings' memory is Part 39's native Settings (moved into 1.6.2 by the owner, 2026-11-23).

**The owner's checks (Vivobook):** none for this part's steps now (nothing of them is in the release). If the owner wants the
small page all the same: the branch `lean-taskmgr-small`, then Task Manager's own memory in its Processes tab before and after
(Ctrl+Shift+Esc, 20 s after it opens) and every tab and action.

### 39. Native apps for Rudolf OS too, starting in 1.6.2 (added on 2026-11-22)
The owner, 2026-11-22, after the per-window readings (Part 38: Task Manager ~130 MB, Settings ~170 MB, WordPro ~130 MB, each
app window a whole copy of the desktop page): "If native re-writes of the core apps is suitable for Rudolf as well as Rudolf
WendigOS, then make it a core fix for 1.6.2 as well as 2.0."
**Suitable for Rudolf OS:** yes. docs/plan-3.0.md's "How a native app is built" needs nothing of 2.0's: C and GTK 3 as
rudolf-native (already in the system layer, on X11 as Rudolf OS is), one program per app, `librudolf-ui` (`iso/sys/ui/`) for
the look and rudolfd's client, files and settings through rudolfd. A native app is not WendigOS-only, so it needs no build
switch: both editions build the same apps from main. The owner's rule holds as that plan already says: each native app is
screenshot-compared with its web version (under 2 % of pixels different) and passes a checklist from it before the Start
menu points to it; Chromium and Lite keep their web versions inside their page (where a window costs little), and Native
switches to the native app once it passes. Security as rudolf-native: rudolfd's token and peer check, confinement, the
account's own Linux user, nothing new opened up.
**The order for Rudolf OS, by memory saved first** (2.0's waves kept, re-ordered by the readings):
1. **librudolf-ui** (`iso/sys/ui/`): the GTK CSS theme from the page's styles (light and dark, the accent colour's rules,
   Display Properties' fonts and sizes), the dialogs, the about box, rudolfd's client, translations; with its own test
   (a sample window screenshot-compared with the page's same controls).
2. **Task Manager** (1.6.2): the first native app; ~130 MB today in its own web process; aim 15 to 40 MB. Its small page
   (Part 38 step 2) is the stopgap until the native one passes, then the native one replaces it.
3. **Settings**: **moved to 1.6.3** (docs/plan-1.6.3.md Part 3; the owner, 2026-11-23 18:27 CST: "Push settings to 1.6.3 as
   well"). What is merged (#665, #672) stays in main switched off: the native desktop keeps opening the web Settings until
   every page and the search pass in 1.6.3. ~170 MB today.
4. **The Office apps** (WordPro, SpreadsheetPro, PresentPro): **moved to 1.6.3** (docs/plan-1.6.3.md Part 1; the owner,
   2026-11-23 18:23 CST: "Move them to 1.6.3 so we can expedite the rollout of 1.6.2 stable on the beta build that
   includes native settings"). ~130 MB each today; Part 38's small pages measured too little to be made.
5. **Then 2.0's waves in their order** for the rest (Calculator, Notepad and the other small apps cost little, about 15 MB, so
   they come after the heavy ones here).
Each app's PR as docs/plan-3.0.md "Each app's pull request" says (its program, its host test under Xvfb, its screenshots
against the web version, its memory at idle against the web version, the Start menu switched once it passes).
**The owner's checks:** each native app on the Vivobook against its web version (Chromium mode), every action, and its memory
in Task Manager.
#### Status (2026-11-23, scheduled task)
- **Step 1, librudolf-ui** (`iso/sys/ui/`, PR #658, merged, and its follow-up #662): the GTK 3 theme made at build time from the page's own styles
  (`mkui.py`: its rules by their selectors, light and dark, the accent colour's rules, the Font setting and the display scaling),
  the controls GTK cannot draw as Chromium does drawn in the page's values (check box, `.tmt` table, scroll bars, the cmenu),
  the settings from rudolfd followed live, rudolfd's client (the token as rudolf-native gets it), Confirm, the administrator's
  permission (rudolfd's new `desktop/admin`: no app holds a password hash), the about box, the page's translations, the
  writing drawn greyscale and unhinted, as Chromium draws the page (the look tests pin fontconfig so: `qt/native/fonts-test.conf`;
  GitHub's runner hints and draws subpixel colour by default). rudolf-native's JSON reader and accent rules are taken from its
  source, not copied. The confinement knows a native app by its program (`WINAPI_APPS`, `winapi.py`). 101 KB in each app.
  Its sample window against the page's controls (qt/native/ui_t.sh): 97/97, the window 0.17 to 1.21 % different (light, dark,
  two accents, Liberation Sans 14 px, German), the settings followed while it runs; the same here and on GitHub's runner
  (`native-apps-check.yml`).
- **Step 2, the native Task Manager** (`/usr/bin/rudolf-taskmgr`, `iso/sys/apps/taskmgr.c`, PR #660): every tab,
  column, sort, the search box, End process, End process tree, End now (the right-click menu, Enter, Delete, Shift+Delete), the
  administrator's permission for what is not the person's own, Clear cache, the services' Restart and Restart the desktop,
  Refresh, the details, Startup's Reopen and Remove, Copy system report (made from rudolfd as the page's sysReport), Report a
  problem… and Check this computer… (the page's own dialogs, opened by the shell), Developer Console. rudolf-native starts it for
  Task Manager (Ctrl+Shift+Esc, Ctrl+Alt+Del, the start menu, the pins, the taskbar), one window, framed and listed as Task
  Manager's, and answers its Apps tab with the windows (`_RUDOLF_ASK`); Chromium and Lite keep the web one.
  Against the web one (qt/native/taskmgr_t.sh): every tab under 2 % (0.29 to 1.10 %, light and dark); its checklist 29/29; started
  by the native shell 4/4; 46/46 here and on GitHub's runner. **Memory at idle, Processes open (host): 15 MB RssAnon, 52 to 56 MB PSS, against the web one's 75 to 82 MB
  RssAnon, 134 to 137 MB PSS** (Chromium's renderer for `#app=taskmgr`; on the Vivobook the web one's own WebKit process was ~130 MB,
  Part 38). 279 KB stripped, in the release build (its 1 MB budget) with librudolf-ui.
- **Known differences, said so:** the Apps tab's own row shows "—" for Task Manager's memory (the web one estimates its page's);
  System › "Runs in" says the native desktop; Copy system report leaves out what only the page knows (the shell's notes, the
  Linux apps' check, the health log's latest; the hardware check's summary says "not run" until read from the page's storage).
- **Step 3, the native Settings** (`/usr/bin/rudolf-settings`, `iso/sys/apps/settings.c` with its pages `settings_PAGE.c` and
  `mksettings.py`, which reads the pages' list, Search in Settings' index and keywords, Settings' own styles, the time zones, the
  languages and the logo from the page at build time). **In progress, one PR per group of pages; the native desktop keeps opening the
  web Settings until every page and the search pass (the last PR switches it).**
  - **PR 1 (2026-11-23, scheduled task; branch `native-settings-1`): the window, the sidebar, Search in Settings, System, About.**
    The window as the page's (the search bar, the sidebar of the 22 pages scrolled with the page when taller than the window, the
    page scrolling on its own, the sticky footer), laid out block by block as the page's CSS lays it out (the margins collapsing, the
    .r2 grid, the table's automatic columns). System: Clock, 24-hour, Time zone (tzList's cities for each hour now), Date (the
    administrator's; doff), Use current date, Date format, Preview, Language (the window itself in the language chosen, before Apply,
    as the page's), Share my language with apps, Set the clock from the internet (time/sync, time/status), Desktop engine (the
    administrator's permission, desktop/engine?engine=), Idle windows (saved at once), Apply, Revert, Reset to defaults (each
    confirmed), the unapplied changes asked about when another page is chosen or the window closed. About: the rows (info,
    sys/status, the screen, the account, the language), Official or Custom (devmode59.js), Licences and Help (the shell opens Help,
    at its Licences: rudolf-native's `open help licences`), Copy details, For developers (the page from a file, Roll back, Restart
    the desktop: the administrator's permission where the page asks for it), Shutting down's log. Search in Settings: setsearch59.js
    in C (the same words, scores, order, bold marks), the native pages harvested as the page harvests its own.
    Against the web one (`qt/native/settings_t.sh`): **every view under 2 %: 0.32 to 0.70 %** (System and About, top and end, light,
    dark, green and pink accents); Search in Settings the same rows (System 16, About 3) and the same results for 10 searches; the
    checklist 23/23; **memory at idle with System open (host): 15.9 MB RssAnon, 35 to 59 MB PSS, against the web one's 73.4 MB RssAnon,
    124.5 to 126.2 MB PSS** (Chromium's renderer for `#app=settings`; Display is measured when its page is native). 366 KB stripped, in the
    release build (a native app's 1 MB budget) with librudolf-ui.
  - **PR 2 (2026-11-23, scheduled task; branch `native-settings-2`): Update and recovery.** Security updates (the card as the page
    words it, Check now, Download, Restart now, Roll back system…, Roll back to last stable version…, Download security updates
    automatically, Get beta versions, the Recovery line, Update address with Check this address and Save), System extensions (the
    table, Remove, Try again, Install…, Check for extensions, Start once without extensions, Restart now), the start line, Install
    Rudolf OS on this computer (each disk, Install here…, Replace the boot files only…), Recovery (the last media check, Factory
    reset…), Bring in files from the old computer (Look on the drives and what is found), Start-up of this drive (Check…, Put
    back…), Boot menu (Starts by default, Wait before starting, Save, Windows), rudolfd's job followed as the page follows it.
    librudolf-ui gets `rui_elevate_cred` (the page's `elevate({cred:true})`: the name and password, checked, sent with the request
    for rudolfd to check again, then wiped). Against the web one: every view under 2 % (0.34 to 0.70 %, now also a view in the
    middle of each long page), its search rows the same (11), its checklist 13/13; the whole test 76/76.
    **Left for PR 2b:** Bring them in (bring/import, then the page's antivirus check of what came in, its rules to be read from the
    page at build time) and an installation's offer to bring in the old computer's files first (bring62.js `bringStep`); until
    then the native button says so.
  - **PR 2b (2026-11-23/24, scheduled task; branch `native-settings-3`): Bring in files from the old computer.** `settings_bring.c`:
    Look on the drives (each copy with its drive, its people as the page's radio buttons, "brought in already" from
    `bd95bring:ACCT`), Bring them in (bring/import, the job's PROGRESS lines on a bar, then what came in, `.rudolf/bring-imported.txt`,
    checked with the page's own antivirus: the double extension, a program's header, EICAR and the page's SIGS over the first 8 MB
    and the last 4 MB of each file, their rules read at build time by mksettings.py from the page (base_v24.html's SIGS, avScan's double extension, dl27.js's part size);
    what is caught deleted with home/delete and written to the security log, `bd95seclog` 'av', as the page writes it), and before an
    installation erases a disk (`bringStep`): the disk looked at read-only (bring/scan, bring/result), each system and person with
    their folders, Windows' state, BitLocker's recovery key (bring/unlock, never kept), macOS, LUKS, Keep them (a USB drive chosen as
    `dcTargets` chooses, mounted if it is not, bring/copy, its job, a full drive and another one, files that could not be read) or
    Erase them without keeping (bring/decide), then the installation's own question. librudolf-ui gets `rui_http_h` (the caller's
    headers, a file's bytes kept whole); rudolfd answers a suffix range (`Range: bytes=-N`, the last N bytes: the page's brScan
    asks one for a file's end, and was given the whole file). Settings' named places forget a widget when it is destroyed (a
    dialog's: the state no longer reads one gone). Against the web one: the checklist 15/15 (U14: Bring them in, EICAR's file
    deleted and logged, the set marked; U15: Install here… on a disk with Windows, Keep them onto a USB drive, then the
    installation); every view under 2 % (0.34 to 0.70 %); the whole test 78/78; memory at idle with System open 15.9 MB RssAnon
    (the web one 74.8 MB); 462 KB stripped (the 1 MB budget).
    **Known differences (PR 2b):** the Bring your files dialog's people are not in a bordered box with their name in its border (the
    page's fieldset), and its Keep and Erase choices are drawn as the native check boxes, not round radio buttons.
  - **PR 3a (2026-11-24, scheduled task; branch `native-settings-4`, based on PR 2b's `native-settings-3`): Keyboard, Mouse and
    touchpad.** `settings_kbd.c`: the layouts (the account's list, `bd95kbl:ACCT`: ▲, Remove, Add a layout), Input method, Compose key
    and Clipboard history (saved at once), and the shortcuts' table (the page's order, groups and keys, read from the page at build
    time; Change, then the keys, a combination taken from another shortcut and "Shortcut moved", Default, Reset all shortcuts:
    `bd95kb:ACCT` as the page writes it). While Settings waits for the keys, rudolf-native leaves every key to it (a native app's
    "kbcap 1", as the page's `oaKeyCap`; the hardware keys and Ctrl+Alt+Del stay the shell's; asked only by a native app's own
    window, so for Settings from the last PR on, when the shell knows it as one). `settings_mouse.c`: Pointer speed and
    Acceleration, the touchpad's three settings (rudolfd's `pointer?speed=&accel=&tap=&natural=&typing=`; `ptr` and `msens` saved as
    ptrKeep saves them), Buttons and clicks (Primary button, Double-click speed with its folder to try, Scroll speed, Open with a
    single click), Restore defaults. Settings gets the page's slider (`s_range`, Chromium's range input: its track, its colours,
    its thumb, dragging and the arrow keys) and custom blocks that Search in Settings finds. Fixed in the page too: Esc on
    "Press keys…" cancelled and then gave the shortcut the Esc key (the page's message says Esc cancels). Against the web one:
    Keyboard 0.48 to 0.71 %, Mouse and touchpad 0.57 to 0.59 % (light, dark); Search the same rows (8, 12); the checklist K1-K7
    and M1-M6 13/13; every view of the five native pages under 2 % (0.34 to 0.71 %); the whole test 117/117; memory at idle with
    System open 15.9 MB RssAnon (the web one 73.6 MB); 499 KB stripped.
  - **Left for the next PRs:** Display, Sound, Multimedia, Keyboard, Mouse, Accessibility; Network, Mobile,
    Bluetooth, Oracle, Remote; Devices, Storage, Apps, Notifications; Privacy, Security, Health, Users; then the switch in
    rudolf-native (the start menu, pins, the taskbar, the desktop's right-click, Display Properties and every place that opens a
    Settings page) and the memory with Display open.
  - **Known differences (PR 1), each fixed or said why not:** About's Graphics is the system's GL renderer (the page asks its engine's
    WebGL, which names it through ANGLE: the test gives both the page's name so the rows line up); About's Storage used is the disk
    the account's files are on (dl/space; the page's is its browser storage, which a program has none of); Update the page from a
    file… picks the file in the account's folders with GTK's chooser (the page picks it from its own drive C:); changes before Apply
    show in the Settings window only (the page also shows them on its own desktop at once; the desktop follows on Apply, as both
    save then); the drop-downs open as the page's menus, not Chromium's list (their closed look is the page's).
**The owner's checklist (Vivobook, after #662 and #660 are in a beta):**
1. Native desktop: Ctrl+Shift+Esc, Ctrl+Alt+Del, the start menu, a pin and the taskbar's right-click each open the native Task
   Manager (one window, above the others for Ctrl+Alt+Del), titled and iconed as Task Manager in the taskbar.
2. Each tab against Chromium mode's Task Manager, light and dark: the same look (the writing as soft or as sharp: if not, librudolf-ui follows fontconfig instead); every sort, Find a process, End process / tree /
   now on one of your own apps (Confirm) and on another (the administrator's password; a wrong one refused), the right-click menu.
3. Performance's graphs moving, Clear cache; System's Restart (sound) and Refresh; Hardware's Check this computer… opens the check.
4. Startup: Reopen my apps and Remove, then sign out and in.
5. Copy system report (paste it in Notepad), Report a problem…, Developer Console.
6. The memory: Task Manager's own row in its Processes tab (rudolf-taskmgr) against the web one's WebKit process before (~130 MB).
**The owner's checklist for the native Settings (Vivobook; once the last Settings PR switches Native to it; until then run
`rudolf-settings sys` from a terminal on the native desktop to look):**
1. Each page against Chromium mode's Settings, light and dark: the same rows, controls and places; the sidebar and its keyboard.
2. Search in Settings: the same results as Chromium's for a few words; Enter opens the row, lit.
3. System: change the clock, 24-hour, the time zone, the date format and Apply: the taskbar's clock follows as with the web Settings;
   Revert and Reset to defaults; the date (an administrator); Set the clock from the internet; Desktop engine (the administrator's
   password; a wrong one refused); Idle windows.
4. About: the rows (Graphics names the GPU), Licences, Help, Copy details (paste it), Roll back (the administrator's password).
5. The memory: rudolf-settings in Task Manager's Processes tab against the web Settings' WebKit process (~170 MB, Part 38).
6. Update and recovery › Bring in files (PR 2b): with a USB drive holding a "Rudolf OS - Bring your files" copy, Look on the drives,
   Bring them in (an account whose files are on the disk): the files in Documents, Pictures…; the security log lists any file the
   antivirus blocked. Install here… onto a spare disk with Windows on it only if you have one to erase: Keep them onto a USB drive,
   then Cancel at Erase…? (nothing is erased); a BitLocker disk asks for its recovery key.
7. Keyboard (PR 3a): Add a layout, ▲ and Remove; Change a shortcut and press new keys: the native desktop must not act on them
   meanwhile (Super+E does not open File Explorer while Settings waits); then the new keys work and the old ones do not; Esc cancels.
8. Mouse and touchpad (PR 3a): Pointer speed, Acceleration, Tap to click, Natural scrolling and Ignore the touchpad while typing
   take effect on the Vivobook's touchpad at once; Primary button (left-handed); Restore defaults.

### 40. Windows programs from before 1.5.9, and no silent failure (added on 2026-11-23)
**What happened (the owner's Vivobook, 1.6.2b, release 2026112223; read-only devlink 000578-000579 in the main session):** Starport GE
(installed on 2026-11-02 into the desktop user's Wine prefix, /home/rudolf/.wine) did not start: its icon was there, a click did
nothing. Its launcher, /usr/local/bin/starport-ge (`cd "$HOME/.wine/drive_c/users/rudolf/StarportGE" && exec wine Launcher.exe`), runs
as the account's own Linux user since 1.5.9 (plan 15.3: Debian's home is the account's folder), whose prefix had no StarportGE, so the
cd failed ("can't cd to ..." in /run/rudolf/debian/starport-ge.log) and nothing was said. The main session fixed the Vivobook by hand
with the owner's go-ahead (the old prefix copied whole into /home/acct1001/.wine; the account's fresh one kept as
.wine.fresh-20261123); Wine's launchers and icons in ~/.local are the owner's to finish.

**Why the account had a fresh prefix (item 1):** nothing in Rudolf OS makes ~/.wine (no wineboot or WINEPREFIX anywhere in the
source); Wine makes it itself the first time any Wine program runs as a user whose prefix does not exist. Starport GE's launcher
does not (its cd fails before wine runs). So it was the first Wine run as the account. The account's folder was not new: its user
is acct1001, the first account user made on this computer, and a uid is never given again (rudolfd-users.inc), so a re-made account
would be acct1002 or later; au_migrate only changes ownership inside the account's folder and never makes or moves a prefix; 1.6.2b's
installation (promoted ~17:40 CST) and Native as the default (#620, in r2026112223) came after 08:30 that day. 08:30 UTC is
02:30 CST, inside the Wayland test with the owner (WendigOS W0 (A), 2026-11-22 02:18-02:35 CST, devlink 000555-000562), in which
Wine Notepad ran through Xwayland in the owner's Debian, as the account: almost certainly that run made the prefix (the owner's
checklist below confirms the time). The fault itself is older: since 1.5.9 nothing carried the shared prefix into an account, so
every Windows program from before failed for a signed-in account, with or without a prefix of its own; and rudolf-debian's launch
dropped the program's exit status, so the failure was silent.

**Built (one PR):**
1. **The offer** (rudolfd-wineold.inc: GET wine/old, POST wine/bring, POST wine/decline; wineold62.js): when the signed-in
   account runs Debian as its own user and the desktop user's old prefix has programs (folders of drive_c that are not Wine's own)
   that neither of the account's prefixes has, or Wine's launchers the account lacks, Rudolf offers to bring them in: once after
   sign-in (the desktop's page; on Native the hidden page), in Settings › Apps › Linux beside Wine (also after "Don't ask again"),
   and in System health while it is pending. Nothing is copied without the person's choice. With several accounts the old prefix
   was all of theirs: only an administrator's name and password start it (checked by rudolfd, desk_admin_check), and the programs'
   names are not shown, only how many. Room is checked first (the copy and 256 MB to spare).
2. **The copy** (a child of rudolfd, in the background; its progress in GET wine/old's "job"): the whole prefix (a program lives as
   much in the prefix's registry as in drive_c, and two registries cannot be merged safely), owned by the account's user (group
   1000, as Wine's own files in Debian), the old prefix never changed. **Chosen:** if the account's prefix has no programs of its own
   (Wine made it fresh, as on the Vivobook) the copy becomes ~/.wine and the account's is kept as ~/.wine.own-DATE (nothing lost, and
   launchers that use $HOME/.wine work); if it has programs of its own it stays ~/.wine and the copy goes beside it as
   ~/.wine-shared, with the launchers brought pointed at it; if every program is there already (copied by hand) only the launchers
   come. Wine's launchers, menus, their folders and the icons they name come too, never over one of the account's own. It reads as
   the desktop's user and writes as the account's (setfsuid), one folder at a time without following links; it is made in
   ~/.wine.bringing and renamed ~/.wine.brought only once whole, and only then does the account's prefix move: a copy cut off leaves
   the account's prefix as it was and is started again; while a Windows program of the account runs (its wineserver) the copy
   waits, kept, for the next try.
3. **No silent failure** (rudolf-debian.c launch_report; linux26.js lxPortal via wineold62.js): a Debian or Windows program that
   ends within 10 s with an exit status other than 0 (or a signal) leaves a request of the desktop portal's of its own kind
   ("lxfail"), which every engine collects as it does the portal's other requests (Chromium's and Lite's desktop page; the native
   desktop's hidden page, handed it by the shell): a message naming the program, how it ended and the last lines of its log
   (Wine's fixme: lines left out), and for a Windows program whose folder is only in the old prefix (or while the offer is
   pending) the offer with it. One that runs longer, or ends with 0, is not said.
4. **Tests:** iso/qt/host/wineold162_t.sh (30 checks: one account, several, too little room, a copy cut off, a running Windows
   program, links planted on either side, launchers only, declined, the portal's answer, rudolf-debian's message) and
   iso/qt/shell2/wineold162_t.js (28: the message and the offer on Chromium, Lite and Native's hidden page, several accounts, room,
   Settings, System health, the notice once); workflow wineold-check.yml on pull requests touching them.
   rudolfd's requests: wine/old and wine/decline start nothing (narrow); wine/bring starts the copy (confinepure.py, winapi.py).

**Left for later:** the copy moves into the accounts helper (rudolf-accounts.c) when Part 11 drops rudolfd's root (it needs to read
as uid 1000 and write as the account's user); the native Settings (Part 39) carries the two rows (Apps › Linux, System health) when
those panels are done; no Cancel while copying (it can be cut off and started again); one prefix whole, not program by program.

**The owner's checklist (Vivobook):**
1. Starport GE starts from its icon (after the hand copy of 2026-11-23).
2. After the owner's remaining copy of Wine's launchers and icons (~/.local, ~/.config): Starport GE's own entry in the Start menu,
   with its icon. (If they are not copied by hand, the offer now brings them: Settings › Apps › Linux, "Bring them in…".)
3. A second, test account (standard): signed in, the offer comes once, says how many programs (no names) and that an administrator
   decides; Bring them in asks for the administrator's name and password (a wrong one refused); then Starport GE starts in that
   account too. Remove the test account afterwards.
4. A deliberately broken launcher (for example a copy of starport-ge's launcher whose cd names a folder that is not there): a click
   shows "... did not start" with the log's last line, on Native, Chromium and Lite.
5. (Optional) the time of /home/acct1001/.wine.fresh-20261123/system.reg's making, in UTC: about 08:30 UTC on 2026-11-22 is the Wine
   Notepad test.

### 41. A renamed Library package keeps its saves (added on 2026-12-05)
The owner renamed the Library's space game, Ember Reach, to **Rifthelm** (another game already has the old name) and chose
the full rename: the package `rudolf-emberreach` becomes `rudolf-rifthelm`. The desktop keeps a game's saves by package
(`game:PACKAGE:GAME:ACCOUNT`, games58.js) and installs update by name, so a rename needs Rudolf OS's help:
- **rpk** (`iso/sys/rpk.c`): the Library's list may carry an 11th field, `replaces` (old names; the package's own signed
  PKGINFO says the same; `rpk-tool.py` writes it only when there is one, and rpk before 1.6.2 reads ten fields and leaves
  the rest). Update, and Install of the old name (Packages' Update button), install the new package, check that it is
  the Library's own (signed library) and names the old one in its PKGINFO, then remove the old; not, the new one goes
  again and the old stays. Status gives the installed old package its new name as its update (`renamed`). Never a
  system package, never an outside developer's. The health log records the rename.
- **The desktop** (`desktop/pkgren62.js`): a game's first load that finds nothing moves the save of the package it
  replaces (and of the game ids it says it had, `formerly`) to its own; only for the Library's own package naming the old
  one, never a developer's app frame. Taskbar pins and the desktop's app icons (and where they stood) follow. Packages
  shows the old one's update as "→ Rifthelm 0.9.0".
- Tests: `iso/qt/host/pkgrename62_t.sh` (11), `iso/qt/shell2/pkgren62_t.js` (12).
- **For the owner:** update the Vivobook to a 1.6.2 beta with this before updating Ember Reach; then Packages › Update
  (or Update all) turns it into Rifthelm, and its pilots are there on its first start. On 1.6.1, Rifthelm installs as a
  new game beside Ember Reach and starts empty: the pilots are not lost, they stay under the old name until the update.

### The checks made green (added on 2026-11-23)

The owner's item of 2026-11-22: the seven checks that had been red for days, each case found to be the test or a real bug,
and fixed. Only one real bug was found, in Native's taskbar, shown by the monitors check; every other case was a test out of
date with a deliberate change, or a test that did not fit the release it tested. No check was weakened and no limit raised.

| Check | Case | Test or bug | Evidence | Fix | PR |
|---|---|---|---|---|---|
| svc-check (host) | svc60_t.js 8, Oracle's window | test: stale since #504 | Oracle's window now runs a second tabs26.js timer, which clears the websites listed while Oracle was closed | the case expects and names both timers | #632 |
| svc-check (QEMU) | N2, N3, N5, N6, N9 | test: stale since 1.6.1 (the shell's hidden pages made one) | each alarm, reminder and timer rang once, from `do-bg`, not `do-svc` | expects `do-bg`; N1 also checks it has no window | #632 |
| portal-check (QEMU) | N6, N11, N12 | test: stale since #537 (one hidden page for the shell) | the dialog came once, above the apps; the page was hidden as `do-bg`, the test looked for `do-portal` | looks for `do-bg`; its "page on top" wait (N3, N5, N7, N9) checks again too | #631 |
| webkey-check (QEMU) | 3, 6, 7 ("the key store did not start") | test: the release's session starts its own key store since #533 (r2026112111) | TPM present (`/dev/tpmrm0`, family 2.0); this tree's `webkey_start` started a second store beside the release's | the test ends the release's store first and restores the sealed file; "no TPM 2.0" is case 9's deliberate no-TPM boot | #638 |
| roothelpers-check, confine-check (r161) | 24, 27 | test: since they were added (2026-11-21) | the release has no curl and busybox wget hides a refusal's code and body | requests go through `busybox nc` when there is no curl | #654 |
| same | 29 | test | busybox `pgrep` has no `-u` | the user's process found through `/proc/PID/status` | #654 |
| confine-check (t160, built kernel) | 11, 12, 14, 15, 16 (why it never passed) | test: the premise could not hold | the built kernel replaced the release's, so slot a no longer matched its signed list and `rudolf-update` rightly refused to make an official recovery system from it | the official recovery system is made from the release's own kernel (checked against the signed SHA-256); the lock to the official stable release is now checked directly | #654 |
| monitors-check | the taskbars differ (2.743 %, 2.006 %) | **bug in Native**, shown after 17:43 UTC | not the runner: the same image and packages pass before 17:30 UTC and fail after 20:00, when "auto" is dark; Native drew the pin and workspace edges #d1d5db where Chromium draws #334155 in dark | Native's edge follows the dark look; Native also draws the line under a pinned app as Chromium does | #641 |
| monitors-check | the result depended on the hour | test | the look was left on "auto" | the test sets dark at 100 % and light at 125 % | #641 |
| bootentry-check | "no release list for 2026111503" | test | gh-pages fetched with `--depth 1`: beta/ and stable/ hold only the newest release and there is no files/ folder | the whole gh-pages history fetched; the list and its signature taken from the commit that published that release | #655 |
| bootentry-check | then bootentry60 0a, 0b; t160b 2b, 2c, 3, 5 | test: a stale default | both replay 1.6.0 (2026111620) and expect its faults; the default release was the newest beta, 1.6.0 then, 1.6.2b now, which no longer has them | 1.6.0 by default; the run with fix=1 checks this tree's rudolfd, espcheck and bootfiles.sh on top | #655 |

Found, not fixed (a follow-up): on "auto" with no latitude set, Native's `is_dark()` uses 07:00 to 19:00 while the page works
out sunrise and sunset from the time zone's city, so the two engines disagree around dawn and dusk. No check depends on it now.

## Steps
1. Part 14 first (Discord and Steam on Native on the Vivobook, then the owner's decision on the default).
2. Part 12's checklist with the owner.
3. 21b after each beta.
4. 25b (Linux apps' progress on their taskbar buttons), then a Firefox download checked on the Vivobook.
5. Part 27 (Bring your files) after 1.6.1 is promoted: 1-4 in one or two PRs, 5 only by the owner's decision.
6. Part 29 (Rudolf's title bar on Chromium's windows from outside the page): 1-3 in one PR, then checked on the Vivobook.
7. Part 30 (the LAN game relay): built with Ember Reach 0.5.2; then the owner's checklist on two computers.
8. Names (the Standard desktop called Chromium): one PR, then on the Vivobook: Settings › System health › Desktop engine
   reads Native, Chromium, Lite and shows "In use now: Native" (or Chromium); Help › Keyboard shortcuts says the Chromium engine.
9. Part 31 (zstd for the system's images): 1 in one PR (the kernel option, shipped first); 2-3 measured in QEMU in a
   check workflow; every image switched to zstd in a later PR, at the level the numbers choose; then the owner's checklist on both machines.
10. Part 32 (Emu's N64 and Dreamcast played for real): the fixes' PR, then the check's PR; then the owner's checks on the
   Vivobook.
11. Part 33 (VPN): WireGuard in one PR, then OpenVPN, then the kill switch; tested in QEMU; the owner's check with a real VPN.
12. Part 34 (scanners): driverless eSCL first with the Scan app, then the older USB backends; the owner's check on the Canon.
13. Part 35 (network shares): SMB in File Explorer in one PR; the owner's check on a share at home if there is one.
14. Part 36 (Desert Camp): one PR; the owner's look on the Vivobook in light and dark on each engine.
15. Part 37 (the side taskbar's pop-ups and menus): one PR; the owner's look on the Vivobook.
16. Part 38 (smaller pages for app windows): the measurements, then Task Manager in one PR, then the simple apps one at a time.
17. Part 39 (native apps for Rudolf OS too): librudolf-ui, then native Task Manager in 1.6.2; Settings and the Office apps after.
18. Part 40 (Windows programs from before 1.5.9, no silent failure): one PR; then the owner's checklist on the Vivobook.
19. Part 41 (a renamed Library package keeps its saves): one PR here, before the Library's rename (Rifthelm); then the
    owner's update of Ember Reach on the Vivobook.
