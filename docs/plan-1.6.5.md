# Rudolf OS 1.6.5: started with what 1.6.4's security hardening left for later

1.6.5 follows 1.6.4. This plan was started on 2026-12-06 with the two items the owner moved past 1.6.4 when deciding the
security hardening (`docs/plan-1.6.4.md`, its introduction and Parts 4 and 11 to 14; Parts 8 and 20 to 23 before its renumbering of 2026-12-07). Part 4 (performance limits with Secure Boot off) was added the same day; Part 6 (a faster X11 desktop) on 2026-12-10; Part 7 (the Command Prompt's settings commands) on 2026-12-11; Part 8 (the Chromium and Lite desktops' window manager without root) on 2026-12-12; Part 9 (the first-time setup) on 2026-12-13; Part 10 (Debian's missing pieces) the same day; Part 14 (Google Drive, OneDrive and Dropbox) and Part 15 (games with anti-cheat) on 2026-12-23. What is built when is in "The order", at the end (written 2026-12-23).

## Parts
A part's numbered bullet points are its **items**: a reference reads "Part 1, item 2" (AGENTS.md, Terms).

### Part 1. Full measured boot for the encrypted disk (the owner, 2026-12-06: "c in 1.6.5")
1.6.4's Part 4, item 5 seals the disk's key to the TPM against PCR 7 only (Secure Boot on, with Rudolf's key), released with
a PIN. This part also binds it to the kernel and the start-up image actually started: PCR 11, with policies signed per
release, as systemd's signed PCR policies do. The volume then opens without the passphrase only for a kernel Rudolf OS
signed. Each release must sign its policy, and the update must hand over without asking. That is the riskiest point of an
update, which is why it waits for 1.6.4's PCR 7 step to have had a release.
1. **The signed policy:** a PCR 11 policy key whose public half is enrolled beside the sealed key, its private half kept as
   the release key is (a GitHub secret, never handled by a session); each release's kernel and start-up image measured at
   build time and the policy signed in `rudolf-release.yml`.
2. **The update and Recovery:** the next release's signed policy shipped with it, so the first start after an update opens
   the volume without the passphrase; Recovery Mode, which starts the official build's most recent stable version, carries its
   own policy; any mismatch falls back to the passphrase with a line saying why, never refusing to boot.
3. **Tests:** in QEMU with `swtpm`: sealed, an update opening without asking, a kernel not signed by Rudolf refused the TPM's
   key and asking for the passphrase, Recovery's start, the PIN's lockout.
- **Who:** Claude (keys, start-up, encryption). **Owner's checklist:** an update and Recovery on the Vivobook with the disk
  encrypted.
- **Step 1, the design (2027-01-02, task MB; branch `pcr165-design`): [measured-boot-1.6.5.md](measured-boot-1.6.5.md)**, no program
  changed. Measured in QEMU with the releases' own start-up files (`iso/qt/sb/pcr165_q.py`, 14; `iso/qt/host/pcrpol165_t.py`, 15;
  `measured-boot-check.yml`). Where it differs from the items above: the policy travels inside each start-up file, so the update ships
  nothing beside it; the PIN is still asked for; and the start-up closes the TPM's key before the system starts. Next: step 2, signing
  and checking with test keys.
- **Before step 2 (2027-01-02, task MB; branch `pcr165-bank`):** a PIN is set only where the TPM holds a SHA-256 measurement of Secure Boot
  (the design's section 2, point 5), for 1.6.4's seal as for the new one.

### Part 2. An outside penetration test (the owner, 2026-12-06: "the outside pentest in 1.6.5")
An independent tester engaged against a beta. The tester works from `docs/pentest-benchmark.md` (re-run for that release by
1.6.4's Part 14, item 2) and its section 7 gaps: the boot chain on real firmware, data at rest offline, the desktop page
under live content (the highest-value target), Oracle's and Wine's sandboxes, rudolfd on the wire, removable media, and
physical access.
1. **The owner's decisions:** who tests and at what cost, the scope (section 2 of the benchmark), and the rules (a throwaway
   fork and the tester's own keys, never the official signing path or the owner's keys).
2. **What the project prepares:** a beta built for the test, the benchmark current, a test computer or VM image, and the
   SECURITY.md process (1.6.4's Part 14, item 3) for what the tester reports.
3. **After:** each finding fixed or recorded as accepted in the benchmark's risk register, with a test that would have
   caught it.

### Part 3. Firmware updates for other devices (from 1.6.4's Part 13, item 3)
Docks, touchpads, drives and other devices' firmware through fwupd. 1.6.4 updates only the UEFI firmware and the revocation
list, and only with Recovery's guard. To be written in full when 1.6.5 is planned.

### Part 4. Performance limits, only with Secure Boot off (the owner, 2026-12-06: "Yes, add it to 1.6.5")
An advanced setting that raises the processor's power and temperature limits for games, offered only on a computer started
without Secure Boot. Rudolf already starts differently there: the start-up adds `lockdown=integrity` only when Secure Boot is
on (`iso/initramfs/init`, `rudolf.sb=1`). This part changes nothing about a computer with Secure Boot on: its defaults, its
lockdown and its signature checks stay as they are. It is not overclocking in the multiplier sense: the owner's computers (the
Vivobook's Ryzen 3 7320U, the ThinkPad T14's AMD, the Dell Latitude 5400's Intel) have locked processors, and only their
power limits can be moved. Expect a few percent to perhaps 10-15 % in long, processor-bound games, where the cooling allows.
1. **Hidden first, then greyed out.** Settings › Power shows a "Performance limits" row only with Settings › System ›
   Advanced on. On a computer started with Secure Boot on, the row shows the current limits with its control greyed out and
   one line: "Available only when Secure Boot is off. Turning it off removes protection against tampering at start-up."
   Nothing in Rudolf suggests turning Secure Boot off, or offers to.
2. **rudolfd enforces it.** New requests `power/limits` (read) and `power/limits/set` (administrator prompt, as every system
   change). The set request refuses (403) whenever the kernel started with `rudolf.sb=1` or with any lockdown in force
   (`/sys/kernel/security/lockdown` not `[none]`), whatever the page says, and refuses Guest. Values are checked against
   the processor's own reported range (never above its maker's maximum), and the request lists go through `confinepure.py`
   and `winapi.py`.
3. **Nothing survives a restart.** Limits changed are kept only until the next start; the setting is not reapplied by
   itself. "Back to the defaults" puts them back at once. A crash, or the processor reporting a thermal trip while the
   limits are raised, puts them back too, and the event goes into System health.
4. **The ways in:** Intel: the kernel's own powercap (`intel_rapl`) long and short power limits, no register writes.
   AMD (Ryzen mobile): the sustained, fast and slow power limits and the temperature limit that `ryzenadj` sets. It needs
   either raw access to the processor's registers or a small driver for the system management unit. Whichever is chosen is
   built from source, signed as every Rudolf module is (MODULE_SIG_FORCE holds with Secure Boot off too), loaded only for
   this request, and reviewed by Claude. No downloaded tool. Other processors: the row says the processor is not supported.
5. **Clear warnings.** Before the first change, a dialog says what changes (heat, fan noise, battery life, possible
   instability, possibly the maker's warranty) and that everything goes back at the next start. Game mode's own
   performance preference (`gamemode`, 1.6.1) is unchanged and still the recommended way.
6. **Tests:** rudolfd refuses the set request under Secure Boot (QEMU with OVMF's Secure Boot keys) and with lockdown on; the
   page's row is greyed out there and absent without Advanced; a value outside the processor's range refused; the limits
   back after a restart and after "Back to the defaults"; on QEMU without Secure Boot, the Intel route through a stand-in
   powercap tree.
- **Who:** Claude (rudolfd's requests, the driver or register access, the Secure Boot and lockdown checks); Freebuff the
  Settings row and the tests. **Owner's decision before it is built:** whether to offer it at all once it is written (it
  gives a reason to turn Secure Boot off), and which AMD route. **Owner's checklist:** on a computer with Secure Boot off,
  limits raised and a game measured before and after; with Secure Boot on, the row greyed out.

### Part 5. A restored record mended at the sign-in (from 1.6.4's Part 8; the owner, 2026-12-07: "B first. We will see if A is worthwhile in 1.6.5")
- **Why:** 1.6.4 keeps an account's current file key when a backup is restored through Settings (option B). A record put back
  some other way (an older copy of the page's storage) would still have the old key's copy, and its files would not open.
- **What (option A):** after a new file key's move, rudolfd keeps the new key's password box (as the account's record has it,
  sealed with the password's key: it opens nothing without the password); a sign-in that brings the old key is answered with it,
  and the page keeps it, as it already does while the move's journal is there. It mends only while the password is the one the
  new key was made with.
- **To decide first (the owner):** whether it is worth keeping that box at all, once 1.6.4's B has been in use.
- **Who:** Claude (rudolfd-rekey.inc, rekey64.js).

### Part 6. A faster X11 desktop: less input lag (the owner, 2026-12-10: "Add the X11 optimization work described above to 1.6.5")
- **Why:** Rudolf OS stays on X11 (AGENTS.md: WendigOS takes Wayland). What makes X11 feel slow is mostly ours to fix: how many
  frames lie between a key or a click and the picture, how much each frame redraws, and what can hold up the thread that draws.
- **The rule for this part:** measured first, and after every change. `kernel-tuning.yml` already measures input to frame under
  load, waking up and memory; item 1 adds the desktop's own numbers. A change goes in only with a measured gain and no loss in
  `same_t.sh` (Native against Chromium) or the hardware checks. Chromium stays the baseline for how things look (AGENTS.md).
1. **Measure (Claude):** a latency readout in Native (input event to the frame shown, per kind: a key, a click, a drag, the Start
   menu), written to the state file for tests and shown in Task Manager's details on request; the same numbers taken on today's
   1.6.4 in QEMU and on the HP and the Dell, kept in `docs/latency-1.6.5.md` as the starting point.
   **Built** (task LC, `lag165-measure`): the readout in rudolf-native (`RUDOLF_NATIVE_LAT`, and asked for by the native Task Manager:
   a right-click on Performance, "Show input delay"), the same inputs timed from outside (`latprobe.c`), `lag165_t.sh` and `lag165_q.py`
   (`lag165-check.yml`), and today's numbers with their spread in `docs/latency-1.6.5.md`: two builds in turns on one of GitHub's machines agree within 0.3 ms.
   The numbers from the HP and the Dell wait on the owner (three steps, at the end of that file).
2. **The X server and the display (Claude):** page flips with one frame of buffering where Native composites, TearFree off when
   the compositor syncs itself; drawing as late before the refresh as is safe (as KWin and Mutter do); a full-screen window (games,
   Emu, Wine, video) left uncomposited; a hardware cursor checked on every driver Rudolf supports (Intel, AMD, NVIDIA's extension,
   QEMU's virtual GPU). Ties into 1.6.4 Part 15 (the compositor) and is built after it.
   **Built, as far as it can be without a graphics card** (task LC, `lag165-late`; `nc_when` in native-comp.inc, `late165_t.sh`): the compositor paints shortly before the refresh, with all that came by then, and at once where the X server
   only makes a refresh up. The Start menu shows 12 to 16 ms sooner on a screen with a refresh and nothing is later; on the software display and in virtual machines the compositor's delay is almost gone (a click on an icon 4 to 7 ms instead of 21 to 24, a drag 1 instead of 17). Numbers in
   `docs/latency-1.6.5.md`. TearFree is not on anywhere; full-screen windows are drawn straight (Part 11). **Left to real hardware:** page flips instead of a copy, and the pointer on each driver.
3. **Native's drawing (Freebuff; Claude reviews):** only what changed redrawn (`gtk_widget_queue_draw_area`, the Start menu's rows
   and the taskbar's buttons by themselves); laid-out text (Pango), icons and backgrounds kept as cairo surfaces and drawn again
   only when they change; pointer motion merged while dragging (windows, the scrollbar, the volume).
   **What a drag costs: built** (task LC, `lag165-drag`; `winsh_*`, `frame_put` and `drag_newest` in rudolf-native.c, `drag165_t.sh`): without the compositor each step of a drag made and blurred every window's shadow anew and left the old ones lying
   until the button was let go. With six windows open a step takes the desktop 2.5 ms instead of 16, sizing with a fast mouse no longer falls behind by a second, and the shadow goes with the window; not one point differs at rest. The pointer over the Start menu, the taskbar and
   menus was measured: 0.2 to 0.6 ms a move, left as it is. (The volume's slider: item 4.)
   **What is read and made again at each change: built** (task LC, `lag165-again`; `wall_make`, `apps_again`, `set_same`, `again165_t.sh`): whenever any program saved anything, and four to seven times for one switch of the theme, the desktop read the catalogue,
   unpacked every app's picture and made the wallpaper anew; now only what is another one. The drawing thread is held 3 to 7 ms instead of 40 to 80 every 3 s while a program saves. (Merged, #1685 by #1690.)
   **A window that opens: built** (task LC, `lag165-firstpic`; `view_unseen`, `__oaGo`, `firstpic165_t.sh`): without a graphics card WebKit's view waited half a second for a new window's first picture, in 28 of 36 openings, and the whole desktop
   with it; it is not drawn now until its page is ready. The drawing thread is held 14 ms at most instead of 512, the Start menu asked for meanwhile comes in 35 ms instead of 421, and the window is whole in half the time. With this, item 3 is finished.
4. **The main loop kept free (Claude: it touches rudolfd's requests):** rudolfd's requests and file reads made asynchronously
   off the drawing thread; the test-only state file written only when a test asks for it (an environment switch), never on hover
   otherwise. (The state file was so already: `RUDOLF_NATIVE_STATE`, checked with item 1.)
   **First half built** (task LC, `lag165-async`): the regular questions (settings, network, volume, battery, sharing, microphone, heartbeat,
   development link, remote access, Bluetooth, a new keyboard, cellular notices, idle time, game mode, Linux apps' progress, the system
   monitor) are asked by a thread of their own; `poll165_t.sh`, numbers in `docs/latency-1.6.5.md`.
   **Second half, what opens and what is dragged: built** (task LC, `lag165-once`): the volume's, brightness's, network's, sharing's and quick settings'
   pop-ups and the power dialog open at once with what is known and take the answer when it comes, as the page's do; the volume's and
   brightness's sliders and the mutes are sent from a thread of their own, only the newest waiting; the screen saver's look each second;
   `once165_t.sh`; with the real rudolfd a step of the slider takes 2 ms instead of 14 to 17. **Left out, measured:** what follows a change of the
   settings (the settings, the app catalogue and the icons read again): 25 to 45 ms of waiting for a switch of the theme, in pieces of a few ms,
   which nobody would feel. (The catalogue is read seven times for one switch: for item 3.) The wallpaper's own picture was not measured. **Left
   out:** signing out and locking still wait for rudolfd: nothing else is to be done
   meanwhile, and nothing may be reacted to between.
5. **Chromium mode (Freebuff; Claude reviews):** GPU rasterization and zero-copy where the hardware does them well (a list per
   driver, from item 1's numbers), vsync left on; the page's main thread lighter: passive scroll and touch listeners, windows
   dragged with `transform` in `requestAnimationFrame`, `content-visibility` for hidden apps and windows, no style reads and
   writes mixed in loops; `desynchronized` canvases for Paint, the games and Emu's screen. Lite takes the page's changes as they come.
   **Built, as far as it can be without a graphics card** (task LC, `lag165-page`; `.wdrag` and `dragZ` in base_v24.html, `page165_t.sh`): a dragged window is a picture of its own while it is held. In Chromium mode a step is on the screen in 6.5 ms instead of 9.4 and takes the processor
   about a third less; with six windows open the processor 10 to 35 % less, and on the screen 11.5 instead of 14.9; on GitHub's machines the processor gains as much, the screen 0 to 1.6 ms; in Lite the processor about a third less with six windows, little or nothing with one. Mended with it: windows, icons and widgets ran ahead of the pointer at a Display scaling other than 100 %, and in Lite a drag marked text.
   **Measured and left out:** the wheel's listener (no gain). **Left to real hardware:** drawing on the card, zero-copy, `desynchronized` canvases. Numbers in `docs/latency-1.6.5.md`.
6. **The kernel and the system (Claude):** full preemption (`preempt=full`) for the desktop; the X server and the desktop above
   background work in priority (the compositor given a small real-time slice through rtkit, never more); BFQ on spinning disks;
   zram and swap tuned so memory pressure does not freeze the desktop; USB autosuspend off for keyboards and mice; a short boost
   of the CPU on input on battery-friendly governors. Each measured with `kernel-tuning.yml`; nothing here weakens Secure Boot,
   lockdown or module signing.
   **The desktop above background work: built** (task LC, `lag165-prio`): the desktop, its pages, the X server and rudolf-display at priority -5
   (`/usr/lib/rudolf/desktop-first`); nothing real-time. With the processors taken, the desktop behind a dragged window is drawn again in 5 to 7 ms instead of 8 to 12
   (two runs, every turn); slow letters and Start menus are sooner in most turns, not in all; the programs beside it lose about 1 % at most. **`preempt=full`: measured and left out**,
   no gain. Numbers in `docs/latency-1.6.5.md`. The compositor's small real-time slice waits for the compositor (Part 11). **BFQ on
   spinning disks: built** (task LC, `lag165-disk`; the kernel and `90-rudolf.rules`, `disk165_q.py`): on a model of a 7200 rpm disk in QEMU, while another program copies, a
   large program starts in 15 s instead of 32 and a folder opens in 0.8 s instead of 6.4 (medians of two runs; one folder of eight was as slow as before); the copy is 8 to 15 % slower,
   and a start with the disk idle 0.2 to 0.3 s later. Not tried on a
   real disk. **USB autosuspend: nothing to change** for keyboards and mice on a cable or a receiver (Linux leaves them on); a Bluetooth mouse's adapter may sleep: to be looked at on real
   hardware. **The processor's boost on input: not built**, it cannot be measured without real hardware. **zram and swap: nothing changed** (task LC, `lag165-zram`): with
   1.3 GB more asked for than there is, the native desktop in use answers as ever, and one who comes back sees its menu within half a second; lz4 and a memory group for the X server gave it nothing that
   can be told and are left out. **The memory used up: built** (the same branch; `rudolf-memguard.c`, `memlast165_t.sh`, `mem165.py`): the kernel ended the native desktop, with every window, second of
   all (4 turns of 4); it is ended last now, as Chromium mode's (kept in 12 of 12). **The compositor's small real-time slice: measured and left out** (`lag165-drag`): at -5 it already
   paints 59.5 to 60 of 60 pictures a second with every processor taken, and nothing comes sooner by more than its spread. With this, item 6 is finished.
7. **Checked where people feel it (the owner's hardware):** typing, dragging windows, the Start menu and a game on the HP desktop
   and the Dell, before and after; the numbers from item 1 alongside.
- **Who:** Claude (items 1, 2, 4, 6 and the reviews); Freebuff (items 3 and 5). **Order:** 1 first; then 4 and 6 (small and
  safe); 3 and 5; 2 after 1.6.4 Part 15's compositor; 7 throughout.
- **Not this part:** Wayland (WendigOS's); anything that trades a frame of latency for tearing.

### Part 7. The Command Prompt changes Rudolf OS through Settings' own controls (the owner, 2026-12-11: "Add it to 1.6.5")
- **Why:** the Command Prompt (the Terminal's C: tab) works on the C: drive and Rudolf's own programs only; the Linux (Debian)
  terminal is a real shell, but Debian's root is an unprivileged user outside Debian. Changing Rudolf OS is Settings' alone. This
  part lets the Command Prompt do what Settings does, by the same way: **it gains no power of its own.**
- **The rule for this part:** a command calls the very function behind its Settings row (its button or switch), so the same
  rudolfd request, the same administrator prompt and the same two-step sign-in happen as from Settings, in the same dialogs. No
  new rudolfd request: `confinepure.py` and `winapi.py` stay as they are, and the programs refused the system API stay refused.
- **Security-critical (AGENTS.md: administrator prompts, rudolfd's requests): Claude's work.**
1. **`SETTINGS [words]` (Claude):** opens Settings at the row the words find, from Settings' own search index (`setsearch59`);
   with no words, Settings itself; several matches, a numbered list to pick from. Changes nothing. Its own PR, first.
   **Built** (2027-01-02, task SC, branch cmd165-settings): `desktop/cmdset165.js`, where item 2's commands go too. A whole name or place opens
   at once; Personalize's pages are found too. A command of this part comes after the account's own programs and the packages' of the same
   name, so none that worked before is hidden. Not found by it: Native's own compositor row, which the page's index has not.
2. **Commands that change things (Claude), each the function of its Settings row, built command by command:** `POWER SLEEP |
   RESTART | SHUTDOWN`; `WIFI LIST | JOIN <name> | OFF | ON`; `DISPLAY BRIGHTNESS <n>`, `THEME LIGHT | DARK`; `SOUND <n> | MUTE`;
   `UPDATE CHECK | INSTALL`; `ACCOUNT LIST`; `FIREWALL STATUS`. A read (`LIST`, `STATUS`) prints; a change says what it did.
   HELP, HELP ALL and HELP <name> list them in a group of their own (termhelp63.js).
   **The reads are built** (2027-01-02, task SC, branch cmd165-reads): `WIFI LIST`, `FIREWALL STATUS`, `ACCOUNT LIST`, `UPDATE CHECK`, in
   `cmdset165.js`'s table `CX_READ`. They are refused where parental controls turn Settings off, and the changes must be too. A `.BAT`'s lines
   now wait for one of these (`cxBat`): the changes' questions (item 3) hang on that. **Left:** the changes, one group a pull request.
3. **Scripts and programs ask too:** from a `.BAT` file, a Lua program or an RPK program a change always shows its prompt, even
   where a typed command would not need one (a dialog naming the program and the change: "HELLO.BAT wants to turn Wi-Fi off").
   An approval is for one command only, never kept for the next.
4. **Left to Settings alone:** Secure Boot and the keys, Recovery, the development link, two-step sign-in, the disk's encryption
   and its unlocking (TPM, PIN, security keys, fingerprints), administrators and accounts' creation or removal. The command answers
   with `SETTINGS <row>`'s way there.
5. **Tests:** per command, that it asks exactly when its Settings row asks (the same prompt kind, a refusal changes nothing), on
   Chromium and Native; that a script's change always asks; that item 4's rows have no command; `confinepure.py` and `winapi.py`
   unchanged.
- **Order:** item 1, then item 2's reads, then its changes one group at a time, with items 3 and 5 in each PR.
- **Not this part:** Debian's terminal (it keeps its namespaces; Debian's root stays without rights outside it).

### Part 8. The Chromium and Lite desktops' window manager without root (the owner, 2026-12-12: "Plan narrowing the security gap for Chromium and Lite for 1.6.5 if it will not affect performance or user experience")
- **Why:** on Chromium and Lite, `rudolf-display` is the window manager (it gives app windows the keyboard, places them, passes
  their title bars' moves) and it reads every keyboard, mouse and touchscreen, all **as root**; on Native the window manager
  (`rudolf-native`) runs as the `rudolf` user, and on GDM, LightDM and SDDM desktops as the signed-in user. A flaw in how it
  handles a Linux app's window (any app can set a window's properties) would run as root. Xorg itself also runs as root on all
  three engines.
- **The condition (the owner's):** nothing here may cost speed or change what a person sees or does. Every item is measured
  before and after (the gates, item 5); an item that misses a gate is not merged, and the plan says why.
- **Security-critical (AGENTS.md: the display authorization, what runs as whom): Claude's work.**
1. **`rudolf-display` as a user of its own (Claude):** a system user `rdisplay` (no shell, no home, no password), in the groups
   `input` and `video` only. The session starts `rudolf-display` with `setpriv`: that user and its groups, no capabilities
   (`--inh-caps=-all --bounding-set=-all`), `--no-new-privs`. It is the same program, in the same single process: nothing
   is passed between processes that was not before, so no time is added to a key press or a frame.
   - **What it needs, given without root:** `/dev/input/event*` and `/dev/fb0` by its groups (`input`,
     `video`: the device rules made to give them so where they do not yet); the backlight's `bl_power` and `brightness` by a udev rule (`video`, `0664`); its files in `/run/rudolf`
     (`inputs`, `pointer`, `screen-actual`, the monitors' log) in a folder of its own, `/run/rudolf/display/`, `rdisplay`'s,
     which the readers (the session, rudolfd, the desktop) read instead, with the old names kept as links for one release.
   - **What stays root, outside it:** `--xcookie` and `--xallow` (the display authorization, run by the session as now),
     and the volume and brightness keys' `hotkey` script, which `rudolf-display` now asks rudolfd to run (a request of its
     own, `hotkey`, from `rdisplay` only, by peer check: the sound server and the backlight as today) instead of starting it
     as root itself. The `rdisplay` user can then reach no account's files, no settings, no key.
   - Native is unchanged (`rudolf-native` already the `rudolf` user's); there `rudolf-display`, which only feeds input and
     shows the screen, gets the same user too.
2. **A fence around it (Claude):** a Landlock layer once its devices are open (`/dev/input` and `/dev/fb0` read and write,
   `/sys/class/backlight` and `/sys/class/power_supply` read and `bl_power` written, `/run/rudolf/display` written, the X
   socket; nothing else) and a seccomp filter to the calls it makes (no `execve`: with item 1 it starts nothing). A
   keyboard or monitor plugged in later is opened through the same paths, so the fence never refuses a device.
3. **Xorg without root, only if it costs nothing (Claude; an investigation first):** whether Xorg 21 on the 6.18 kernel can
   run as an unprivileged user on the graphics card without logind: Rudolf's own `rudolf-display` already feeds X its
   input, so Xorg would need only the DRM device (as DRM master) and its log. Ways to weigh: a small root helper that opens
   the card, takes DRM master and passes the descriptor (Xorg's `-displayfd`/`xf86-video-modesetting` with a given fd,
   where it allows one); `elogind`'s device handover (a new daemon: its memory counted against the gate); NVIDIA's driver
   either way. Written up in `docs/xorg-rootless-1.6.5.md` with what each costs; built only if one passes every gate in
   item 5 on AMD, Intel, NVIDIA and the software display, else Xorg stays root and the write-up says why.
4. **Tests (Claude):**
   - On the host: `rudolf-display` started as the session starts it: its uid and groups, `CapEff`/`CapBnd` 0, `NoNewPrivs`
     1, Landlock and seccomp on (`/proc/PID/status`); that it cannot read `/persist`, `/home`, rudolfd's token or the X
     cookie file, cannot write outside `/run/rudolf/display`, cannot start a program; a device plugged in later still read.
   - The window manager's own suites (focus, title-bar moves, Wine's windows, the monitors) passed unchanged on Chromium
     and Lite; the hotkeys through rudolfd (volume, brightness, the indicator) from `rdisplay` only, refused from any other
     user; `confinepure.py` and `winapi.py` brought up to date for the new request.
5. **The gates (the owner's condition), each on 1.6.4's beta and on the change, in QEMU and on the Dell or the Vivobook:**
   - **Speed:** `cfg164_t.py` (as Mint was measured): idle memory within 5 MiB and the start-up to a settled desktop within
     0.3 s on each engine; Part 6's latency readout (a key, a click, a drag, the Start menu) not slower; a game's frame rate
     (the Emu and Quake checks) not lower.
   - **What a person sees and does:** the Chromium-baseline visual comparisons unchanged on all three engines (never a
     reference re-taken, AGENTS.md); the keyboard and mouse, the touchpad's gestures, the volume and brightness keys and
     their indicator, the lid and the screen blanking, a second monitor plugged in and out, Linux apps' and Wine's windows,
     all as before (in the owner's checklist).
- **Order:** item 1 and its tests, measured; then item 2; item 3's investigation in parallel, built only after its write-up.
- **Where it stands (2026-12-27):** the list and the numbers below are done; item 1 with its tests (#1554) and item 2 (#1575) are merged, and every gate
  measured is met ("Item 1 as it was built", "Item 2 as it was built", below); **item 3 is written up:**
  [docs/xorg-rootless-1.6.5.md](xorg-rootless-1.6.5.md). Xorg can run without root on Rudolf OS's kernel (tried in QEMU on the software-drawn card);
  not built yet, since no real card was tried and NVIDIA's own driver is an open question. **The owner, 2026-12-27: to be built in 1.6.5 after Parts 6 and 11 (decided,
  waiting for its turn), NVIDIA's own driver staying as it is.** Before it: the graphics cards' own nodes ("The graphics cards' own nodes", below). On the way: the software display was black on
  Chromium and Lite ("Found with item 3", below), mended.
- **Where it stands (2027-01-02):** the graphics cards' own nodes are merged (#1622), and **item 3 is built**: the X server is not root any more ("Item 3 as it was built",
  below). Left: its fence, as item 2's, and the questions root's own programs ask the X server (the same section, "What is left").
- **Not this part:** a display manager (GDM, LightDM, SDDM: Rudolf keeps its own sign-in in rudolfd); several accounts signed in
  at once; Wayland (WendigOS's).

#### Before any change: what `rudolf-display` does as root today (Claude, 2026-12-25)
From its code (1.6.4 stable's, the same as `main`'s) and from traced runs of release 2026122510 in QEMU on Chromium, Lite, Native and
the software display (`iso/qt/sb/wm165_t.py`, `wm165-check.yml`: each thing below done once under `strace`, and the numbers). Not
seen there and read from the code only: real brightness keys, laptop lids, touchpads and second monitors (QEMU has none; a stand-in
backlight, charger and lid were used), and the development link's real banner and a lock with an account signed in (the places the
desktop writes were written again, and Windows+L pressed).

**What it opens, writes and starts:**

| What | When | Who may today | Needs root today? |
|---|---|---|---|
| `/dev/input/event*`, read (never grabbed) | the start, then every 2 s for new ones | root, `0640 root:root`; controllers `0660 root:1000` | yes |
| `/dev/fb0`, read and write, `FBIOBLANK` | the software display only | `0660 root:video` | no; to be given to `rdisplay`'s own group, as in 1 below |
| `/dev/tty1`: `KDSETMODE`, `KDSKBMODE` (the text console kept from drawing and from reading keys), and back at the end | the software display only | `0620 root:tty` | yes: `CAP_SYS_TTY_CONFIG` |
| `/run/xvfb/Xvfb_screen0`, read | the software display only | made by Xvfb, which runs as root | no; to be given to `rdisplay` alone |
| The X server, `/tmp/.X11-unix/X0` | always | root, `rudolf`, the signed-in account (`--xallow`) | needs its user added to that list |
| Written in `/run/rudolf`: `inputs`, `input-ms`, `lid-switch`, `screen-off`, `monitors`, `windows`, `winprog`, `wm`, `wmask`, `desktop-window-gone`, `events` (added to), and `wmcmd` removed | as they change | root | yes |
| Read in `/run/rudolf`: `pointer`, `power-now`, `screen-actual`, `strut`, `wm`, `wmcmd`, `wm-native`; `/etc/rudolf-monitors` | every second or faster | everyone | no |
| `/run/rudolf/inhibit`, listed (an app keeps the screen on), and `/proc/PID/comm` of what it names | every second | only root may list it (`1733`) | yes |
| `/sys/class/power_supply/*/type`, `online` | every 2 s | everyone | no |
| `/sys/class/backlight/*/bl_power`, written | the screen off and on | root | yes |

**What it starts, each as root through `/bin/sh`** (twelve commands, no others):
`hotkey volume up`, `volume down`, `volume mute`, `mic mute`, `brightness up`, `brightness down` (the keys); `power apply` (the charger
plugged in or out; on battery once a minute), `power lid closed`, `power lid open`, `power button`; `desktop-priority on` (Ctrl+Alt+Del,
Ctrl+Shift+Esc); `desktop-safe keys` (Ctrl+Alt+Backspace held a second).

Typing, a keyboard plugged in, app windows, Windows+Esc and Windows+Tab, the lock screen, signing in and out, sleep and waking, and the
development link's banner (the desktop sets `strut` again) ask nothing more of it. Its short runs (`--xcookie`, `--xallow`, `--xdeny`,
`--mode`, `--modes`, `--arrange`, `--size`, `--xsize`, `--shot`) are started by the session, rudolfd and its helpers as root and stay
so; `--clip-get`, the one that reads another program's data, is already run as `rudolf`.

**Tried as an ordinary user** (`nobody`, no capabilities, no new privileges, allowed on the display; then again in the groups `input` and
`video`): it runs, and is refused `/dev/input/event*` (so no keyboard and no mouse), the list of `/run/rudolf/inhibit`, every file it writes
in `/run/rudolf`, `/dev/tty1` and, without `video`, `/dev/fb0` (the software display then does not start at all). Nothing else is refused.

**Changed since this part was written (2026-12-12):** three commits to `rudolf-display.c` (the white screen when the shell fails;
Oracle's one set of window buttons, which cuts a window's shape through `libXext`): nothing new that needs root. Controllers became
`0660 root:1000` at once when plugged in (1.6.4 Part 28). `hotkey`, `power` and `desktop-safe` did not change.

**What this changes in items 1 and 2** (found by the list; each to be kept to when building):
1. **Not the group `input`.** Every account's Linux user is in `input` (and in `video`): rudolfd puts it there (`AU_GROUPS`,
   `rudolfd-users.inc`). Item 1's "device rules made to give them so" would let every program of the signed-in account read every
   keyboard, passwords included. The keyboards, mice and touchscreens go to a group of `rdisplay`'s own, and so does
   `/dev/fb0`: `rdisplay` is in neither `input` nor `video`.
2. **Controllers** belong to group 1000, which `rdisplay` must not be in (cameras and other devices of the accounts are its
   too). Without them, playing with a controller no longer counts as input and the screen turns off in the middle of a game. They
   get `rdisplay` as their owner, group 1000 as now.
3. **A folder of `rdisplay`'s is a place an attacker writes.** rudolfd's `slurp` and `write_str` follow links and wait on pipes: a
   taken-over `rudolf-display` could put a link to a root-only file where rudolfd reads `windows`, or to a system file where rudolfd
   writes `wm`, and have root do it. So: only `rdisplay` writes in `/run/rudolf/display`; what root tells it (`wm`, `wmcmd`, `strut`,
   `pointer`) stays in root's own folder; every reader of its files refuses links and anything that is not a plain, small file, the
   session's scripts included. `wm` and `wmcmd` are written from both sides today and have to be split.
4. **`hotkey` is not enough:** the request needs the twelve commands above, by number or name, nothing else. Better over a Unix
   socket only `rdisplay` may open than over rudolfd's port 8080: `rdisplay` then needs no network at all, and the item 2 filter can
   say so. `taskmgr` and `power` in `events` go the same way.
5. **The console** (`/dev/tty1`) is set by the session before it starts `rudolf-display`, and put back after: no capability is given.
6. **`inhibit`** must be listable by `rdisplay`, or a video no longer keeps the screen on.
7. **`bl_power` only.** `brightness` is written by `hotkey`, which stays root's: item 1 need not give it.
8. **Its name has to stay its first argument:** the image's `pgrep -x` and `pkill -x` are BusyBox's and match that. Started by a full
   path, it is not found, and System health's restart of the display does nothing.

What the list showed beside this part is in the project's private notes for the owner, as [SECURITY.md](../SECURITY.md) asks for anything not
mended yet.

#### Item 1 as it was built (Claude, 2026-12-26)
`rudolf-display --user ...`, started by the session as root, is the user `rdisplay` (960) before it opens the display or a device:
its own group alone, no capability in any set, no new privileges, nothing open, nothing of the session's environment
(`iso/sys/rudolf-display-user.inc`). It is still one process.

| What it needs | How it has it now |
|---|---|
| keyboards, mice, touchscreens | the group `rdisplay`, which nobody else is in: udev's rule (and mdev's) for each that comes, and root again at each start |
| controllers | their owner is `rdisplay`, their group the accounts' as before |
| `/dev/fb0`, Xvfb's picture | on the software display only, given at its start; root's alone otherwise |
| the text console switched off | done by root before (`console`), put back by the session |
| the apps that hold the screen on | `/run/rudolf/inhibit` may be listed by its group |
| the screen's backlight off and on | `bl_power` alone, its group's |
| the display | X's list of users (`--xallow`), as for the desktop's user |
| its files | `/run/rudolf/display`, made new at each start; what root tells it (`wm-ask`, `wmcmd`, `strut`, `pointer`, `power-now`) stays root's |
| the twelve commands that need root | asked of rudolfd by number, below |

- **Its files are read with care** (`iso/sys/rudolf-dispfile.h`): rudolfd, the memory guard, the native desktop and the session's
  scripts (`rudolf-display --read NAME`) take a plain file of the folder's owner, with one name, of at most 64 KB, never through a link and
  never waiting. The old names in `/run/rudolf` are links for one release, for what is run by hand and the tests; Rudolf OS follows none.
- **What is shown** was one file written by both sides. The desktop's ask is now `wm-ask` (root's), what is shown is `display/wm`, and
  `display/wm-seen` says which ask is done, so rudolfd's answer is never older than it was.
- **The `hotkey` request** (`iso/sys/rudolfd-keys.inc`) is not one of the page's on port 8080: a socket of its own, `/run/rudolf/display-ask`,
  that only this group may open. One byte, 1 to 12, chooses one of the commands of the table above, whose words are all in the source;
  the kernel names the sender, anybody but `rdisplay` is refused and said in the health log, and at most 15 a second are done. A process
  of rudolfd's own answers it, so a key never waits for something else rudolfd does.
- **A computer is never left without a keyboard, a mouse or a picture.** If `rudolf-display` cannot start as `rdisplay`, may not open an
  input device, or is not ready within 5 s, the session starts it as root as before 1.6.5 and says so in the health log (Security).
  **Why this is not a way back to root:** it is decided once, before the first desktop starts. Until then only Rudolf OS's own
  start-up has run: nobody is signed in, no app has a window, and what decides it (the user in the read-only system, the device files,
  `/run/rudolf`) is root's. Once it has run as `rdisplay`, nothing brings it back to root until the computer starts again, however
  often it ends: it is started again as `rdisplay`, after root has ended every process of that user, made its folder anew and given it its
  devices again. So whoever ends it, or fills or closes its folder, gets an `rdisplay` again. A device it may not open later (it says so
  in `denied`) is given to it by the session within about 10 s: the one thing that file can cause.
- **What somebody who takes it over still has:** the screen and the keyboard, as every window manager of X has (they could type into the
  desktop and read what is typed), the twelve commands (sleep, the volume, the safe desktop...), and what is open to every user of the
  computer. No account's folder, no file that is root's alone, not the X cookie, rudolfd's token or page, no other user's program,
  no root. It can still start programs, as itself. Item 2's fence takes the last two away.
- **Tests:** `iso/qt/host/dispuser165_t.sh` (55: who it is; the same program taken over, trying it all; the keys; each right taken away
  in turn, before and after the first desktop; 1,300 hostile windows against a build with the address sanitizer; a real keyboard),
  `wm165_t.py` in the real system on each engine, and the window manager's own suites unchanged. All in `wm165-check.yml`.
- **Found on the way:** an app's window class with a tab or a line's end in it could write another window's line into the list the taskbar
  and the memory guard read (now one line each); an account's file replaced by a pipe at the right moment could stop `rudolf-display`, and
  every key with it (now never waited for).

**The gates (item 5), `main` and the change in turns in one virtual machine** (`wm165_t.py` and `cfg164_t.py`, 2026-12-26: beta 2026122518 with
each tree's own programs, GitHub's machines with KVM; the middle of the rounds, `main` -> the change):

| | Chromium | Lite | Native | Software display (Chromium) |
|---|---|---|---|---|
| Idle memory of the computer at 180 s (5 starts each) | 674 -> 679 MiB | 689 -> 680 MiB | 491 -> 494 MiB | not measured |
| Start-up to a settled desktop (5 each, seen every 0.5 s) | 10.8 -> 10.8 s | 11.0 -> 11.0 s | 8.8 -> 8.8 s | not measured |
| ...the session's own mark, the desktop started | 6.99 -> 6.97 s | 7.05 -> 7.25 s | 6.89 -> 6.84 s | not measured |
| `rudolf-display`'s own memory (PSS) | 0.76 -> 0.83 MiB | 0.80 -> 0.88 MiB | 0.94 -> 0.99 MiB | 10.5 -> 10.6 MiB |
| a key to the program's window | 55 -> 50 µs | 133 -> 119 µs | 93 -> 94 µs | 56 -> 46 µs |
| a movement | 86 -> 54 µs | 136 -> 135 µs | 94 -> 97 µs | 63 -> 46 µs |
| a click | 96 -> 60 µs | 142 -> 136 µs | 108 -> 104 µs | 71 -> 58 µs |
| a place given by the desktop, to the window there | 213 -> 213 ms | 213 -> 213 ms | (its own) | 7.2 -> 7.7 ms |
| the volume key, to its script's first line | 0.83 -> 0.86 ms | 1.14 -> 1.14 ms | 0.90 -> 0.98 ms | 0.77 -> 0.61 ms |
| a window repainted as often as it can, in 5 s | 23,848 -> 24,014 | 14,194 -> 14,614 | 36,748 -> 37,596 | 109,182 -> 109,470 |

- **Every gate measured is met:** within 5 MiB and 0.3 s, and nothing slower beyond what one round differs from the next. Two more runs
  of the memory and start-up measurement gave 774 -> 769 and 677 -> 674 MiB on Chromium, 692 -> 683 and 682 -> 688 on Lite, 494 -> 499 and
  498 -> 494 on Native; the settled desktop within 0.3 s of `main`'s each time (it is seen every 0.5 s).
- **Now and then a start takes 7 to 10 s longer, on `main` as on the change** (two of `main`'s 45 starts, three of the change's): on Chromium the shell's copy could
  not be read and is installed again (1.6.4's own repair, in the session's log); on Lite the picture settles later.
- **Not measured:** a real game's frame rate (`rudolf-display` is not in a frame's way on the graphics card; the repaints above are the nearest
  thing), and everything on real hardware: the owner's checklist is in the pull request.

- **The one gate left open is met** (2026-12-26): a key on the software display was 88 µs on `main` and 312 µs on the change in one job. Measured
  again on three machines, four starts of each in turns, two rounds a start: 120 -> 106, 144 -> 184 and 131 -> 171 µs (all within the gate).
  Both have starts whose keys take about 100 µs and starts whose keys take 200 to 400, `main` too (up to 384), and which kind falls to
  whom is chance; the change's middle over all 24 rounds is some 45 µs higher, which can be chance (a rank test gives p = 0.3), and far
  below what a person could notice. `wm165_t.py` now measures a missed gate again, two more starts of each, the change first, with the limits as they were.

#### Item 2 as it was built (Claude, 2026-12-26)
`iso/sys/rudolf-display-fence.inc`. Item 1 took root away; what was left was what every user of a computer has: starting programs, the
network, and every file open to all. Once the display is open, and before any app's window is looked at, `rudolf-display` shuts itself in, for good:

| Wall | What is left |
|---|---|
| Files (Landlock) | read: `/dev/input`, `/run/rudolf`, `/proc` (not listed), `/sys/class`, `/sys/devices`, `/etc` (not listed); written: its own folder, plain files only (no link, pipe, socket or folder), and a backlight's `bl_power`. No program run from anywhere, no signal to a process outside, no TCP |
| System calls (seccomp) | the 19 that its work makes, and those the C library needs now and then or by another name. No program, process or socket made, nobody else's memory looked at. A refused call fails and is written in the kernel's log; rudolfd puts it in the health log, also while its own confinement only logs |
| What a call may ask | memory is never made executable; a device is only asked what it is: it cannot take the keyboard for itself, change what a key means, or type into a terminal |

- **Where it differs from the item as planned:**
  - `/dev/fb0` and the X socket need no rule: both are open before the walls go up, and what is open stays so. Neither can be opened anew.
  - A rule on `/sys/class/backlight` alone would refuse the backlight: what is there are links into `/sys/devices`, and Landlock looks at where a
    file really is. Written there may only be what its user may write, and in the real system that is `bl_power` alone (checked by looking for others).
  - `/run/rudolf` and `/etc` are whole folders because root replaces the files read there (`wm-ask`, `rudolf-monitors`...), and a rule
    holds for the file it was made for, not for its name.
- **A device that comes later is opened through the same folder.** One case is different: the kernel removes `/dev/input` when the last device goes
  and makes another when one comes. Root now makes the folder itself where there is none (the kernel leaves that one alone), and should it
  be replaced all the same, `rudolf-display` sees it, ends, and is started again, as `rdisplay` behind a new fence.
- **If the kernel cannot put up one of the walls**, the other stands, `rudolf-display` goes on as `rdisplay`, and the health log says so. It is never a reason
  to run as root: the way out of item 1 is not touched by this. **The switch** is the one rudolfd's confinement has (`rudolf.confine=off` or `log`
  at the start-up, or the word in `/persist/etc/rudolf-confine`; both root's); without a word this fence is on, where rudolfd's still only logs.
- **What somebody who takes it over still has:** the screen and the keyboard, as every window manager of X has, over the connection already open;
  the twelve keys' commands; what is in the folders above and open to every user; and one byte or more to a datagram socket that any user may write to,
  since the kernel lets no filter see where it is sent.
- **Tests:** `dispuser165_t.sh` H1 to H11 (67 in all). Taken over behind the fence, 25 ways tried and none open, while its own work goes on; the same with
  each wall left out, to show that the test would notice. A day's work with nothing refused (keys, the volume, an app's window, the charger, an app
  that holds the screen on, the screen and backlight off and on, the lid, the monitors, its end), then the same work with each of the 19 calls and
  8 folders taken out in turn: noticed every time, so none is there for nothing. In the real system `wm165_t.py` does all its checks
  behind the fence and then asks the kernel's log what was refused: nothing.

**The gates (item 5) for item 2**, `main` (with item 1) and the fence in turns in one virtual machine (`wm165-check.yml`, run 51993007215, 2026-12-26; the
middle of the rounds, `main` -> the change):

| | Chromium | Lite | Native | Software display (Chromium) |
|---|---|---|---|---|
| Idle memory of the computer at 180 s (5 starts each) | 675 -> 678 MiB | 687 -> 694 MiB | 495 -> 499 MiB | not measured |
| Start-up to a settled desktop (5 each, seen every 0.5 s) | 11.4 -> 11.8 s | 11.8 -> 10.3 s | 8.3 -> 8.3 s | not measured |
| ...the session's own mark, the desktop started | 7.31 -> 7.28 s | 7.62 -> 7.08 s | 6.46 -> 6.48 s | not measured |
| `rudolf-display`'s own memory (PSS) | 837 -> 810 kB | 858 -> 867 kB | 978 -> 967 kB | 10,824 -> 10,829 kB |
| a key to the program's window | 81 -> 86 µs | 75 -> 70 µs | 105 -> 85 µs | 105 -> 112 µs |
| a movement | 93 -> 91 µs | 80 -> 86 µs | 88 -> 84 µs | 113 -> 119 µs |
| a click | 105 -> 93 µs | 94 -> 92 µs | 110 -> 95 µs | 117 -> 120 µs |
| a place given by the desktop, to the window there | 212 -> 213 ms | 212 -> 212 ms | (its own) | 8.5 -> 9.0 ms |
| the volume key, to its script's first line | 0.88 -> 0.85 ms | 0.82 -> 0.83 ms | 0.90 -> 0.96 ms | 1.16 -> 1.12 ms |
| a window repainted as often as it can, in 5 s | 19,858 -> 20,328 | 29,457 -> 29,875 | 39,158 -> 38,948 | 24,176 -> 24,114 |

- **Two of these were past the letter of their gate, by one measurement:** Lite's memory (7 MiB, the gate is 5) and Chromium's settled desktop (0.4 s, the
  gate is 0.3). Measured again against `main` before the fence (342a0dd4), and **both are met** (2026-12-27):

  | the middle, `main` before the fence -> with it | Idle memory | Settled desktop | "desktop started" |
  |---|---|---|---|
  | Lite, 9 starts of each (run 52013665289) | 688 -> 689 MiB | 10.6 -> 10.5 s | |
  | Chromium, 9 of each, the fence started first (the same run) | 774 -> 780 MiB | 9.8 -> 10.3 s | 6.86 -> 6.87 s |
  | Chromium, 12 of each, `main` first, machine 1 (run 52036802049) | 779 -> 781 MiB | 10.3 -> 10.8 s | 6.92 -> 7.04 s |
  | Chromium, 12 of each, `main` first, machine 2 (the same run) | 780 -> 781 MiB | 11.4 -> 10.3 s | 7.12 -> 6.73 s |
  | **Chromium, all 33 of each** | **778 -> 780 MiB** | **10.3 -> 10.3 s** | |

  The settled desktop is seen every 0.5 s, so a single group's middle moves by one such step; over all of them it does not move (a rank test within each
  machine: p = 0.3 for the start, 0.5 for the memory). The owner merged the fence before these numbers were in.

#### Found with item 3: the software display was black on Chromium and Lite (Claude, 2026-12-27)
Safe graphics, a computer without a graphics driver, a resolution the monitor does not have, and what takes over when Xorg ends: in QEMU all showed **a black screen**
in Chromium mode, with the desktop running behind it, in 1.6.4 stable (2026122510) and in beta 2026122623. `rudolf-display` copies Xvfb's picture
through the X screen's colour ramps since 1.6.0 (Native's Night light), and Xvfb never fills those in: they are whatever its memory held, here
all 0, so every colour became black. Native sets them as it starts; Chromium and Lite never do (Lite: from the code). Not found by item 1's and item 2's checks: they asked the session,
X and `rudolf-display`, not the screen. **Mended:** ramps that no screen can have (falling somewhere, or ending in the dark) are nobody's, and the picture is
shown as it is; Night light and High contrast as before. `softpic165_t.sh` (7; main fails 3), and `wm165_t.py` now looks at the screen itself.

#### The graphics cards' own nodes (Claude, 2026-12-27)
`/dev/dri/card*` is what drives a card's screens; programs draw with the render nodes (`renderD*`), which stay everybody's. The kernel lets one program at a
time drive a card, and Xorg does. On the software display nobody does, so there the card's own node is **root's alone** now, as `/dev/fb0` has been since #1539.
- **While Xorg drives the card** it is open to all as before: some programs' OpenGL and video decoding may ask for it, and which do is only known on real cards.
  Closing it there too is left for when Xorg is built without root.
- **How:** udev makes it root's; the session opens it once Xorg answers, before any desktop or program starts (`rudolf-display --cards open`), and closes it when Xorg
  has gone. udev's rule keeps to what the session said when a monitor comes or goes. Without udev (the way back to mdev) the session alone does it.
- **When Xorg ends by itself** a program could be quicker than the session. So every program that still has the card open is ended before the software display
  starts: the kernel does not show whether it had driven the card, and the display it was on has gone. Also one that keeps the card by a piece of memory or in a
  thread of its own; if somebody still drives it after 2 s and no process shows it, every program of the accounts. A take-over is said in the health log.
- **For a new resolution** the card is closed before the old Xorg ends, so nobody is quicker and nothing is ended.
- **Nothing is added to a key, a frame or the software display's start** but one short program (some milliseconds).
- **Tests:** `cardnode165_t.sh` (18, no card needed) and `wm165_t.py`'s part "cards" on each engine: the software display, Xorg, another resolution, sleep, and Xorg
  ending while a program tries for the card without a pause.

**The gates** (`wm165-check.yml`, run 52160680026, 2026-12-27; `main` -> the change in turns in one virtual machine with KVM; the middle of the rounds):

| | Chromium | Lite | Native | Software display (Chromium) |
|---|---|---|---|---|
| Idle memory at 180 s (9 starts each) | 676 -> 673 MiB | 687 -> 690 MiB | 492 -> 493 MiB | not measured |
| Settled desktop (9 each, seen every 0.5 s) | 10.3 -> 10.8 s | 10.3 -> 10.3 s | 9.3 -> 9.3 s | not measured |
| ...the session's own mark, the desktop started | 6.90 -> 6.87 s | 6.71 -> 6.89 s | 7.08 -> 7.03 s | not measured |
| a key | 102 -> 100 µs | 119 -> 109 µs | not measured | 324 -> 349 µs |
| a movement | 113 -> 111 µs | 124 -> 124 µs | not measured | 151 -> 175 µs |
| a click | 134 -> 129 µs | 137 -> 138 µs | not measured | 159 -> 187 µs |
| the volume key, to its script's first line | 1.02 -> 0.95 ms | 0.84 -> 0.79 ms | 1.05 -> 1.08 ms | 1.18 -> 1.25 ms |

- **Every gate is met.** One number was past the letter of its gate (0.3 s) in this run: Chromium's settled desktop, by one look of 0.5 s. Measured again (run 52189073798, 2026-12-28): 10.3 -> 10.3 s, and the same over all 18 starts of each; Lite's idle memory there +5 MiB, its gate being 5.
- **Native's keys** could not be timed: its sign-in screen now keeps the keyboard and covers every window (Part 11), on `main` too. The test now sees them as X gets them.

#### Item 3 as it was built: the X server without root (Claude, 2027-01-02)
What the write-up proposed (docs/xorg-rootless-1.6.5.md, section 6), and the software display's X server (Xvfb) with it: otherwise ending Xorg would have been the
way to one that is root.
- **Who it is:** the user `rxorg` (962), in no group and with nobody in its own; no new privileges; one right, `CAP_IPC_OWNER` (programs' shared memory pictures), and no
  other to be had. `rudolf-display --xuser Xorg|Xvfb ...` (`rudolf-display-xuser.inc`) gives it what it needs and becomes it, in the same process, so nothing is added to a key or a frame.
- **What it is given:** the cards' own nodes until it drives the card (udev's rule keeps to that); the text console as its own terminal; on the software display one file
  for its picture, in a folder that stays root's; a folder of its own, `/run/rudolf/xorg`, new each time. All of it is taken back when it ends (`--xback`).
- **Its log** is brought from that folder to where everybody reads it, with care (`--xlog`). So the logs kept of the last starts have Xorg's again: as root it put a new file in
  place of the link to them.
- **NVIDIA's own driver:** its Xorg is root, as before; the software display after it is not.
- **Never without a picture, and no way back to root:**
  - Ended as it starts, before the first desktop: started as root, for that start, and the health log says so. No account's program runs then that could be why.
  - One that stands still is not tried again as root (that would be waited for too): the software display, as before.
  - Once one has run as `rxorg`, Xorg is never root again in that start: when it does not come up, the software display does. When that does not come up either, it is started again, and
    a third time after every program of the accounts was ended. Only if that fails as well, when nobody's program is left that could be why, is it root.
  - The start-up option `rudolf.xroot=1`: root, as before 1.6.5.
- **Tests:** `xuser165_t.sh` (42: who it is, an X server taken over and the traps it leaves, each thing it needs taken away in turn; each of ten faults made on purpose is
  noticed) and `xuser165_t.py` in the real system on each engine (`xuser165-check.yml`).
- **What is left:** a fence as item 2's (its list is longer: Mesa opens more, and the keyboard's map is made by a program of its own), and root's own programs that ask the X server something
  (its size, a screenshot, the monitors) asking as a user of their own. Each a pull request of its own.

**The gates** (`wm165-check.yml`, run 53234082229, 2027-01-02, beta 2027010200; `main` -> the change in turns in one virtual machine with KVM; nine starts of each, and the middle of four rounds of 300):

| | Chromium | Lite | Native | Software display (Chromium) |
|---|---|---|---|---|
| Idle memory at 180 s | 804 -> 795 MiB | 694 -> 693 MiB | 494 -> 492 MiB | not measured |
| Settled desktop (seen every 0.5 s) | 8.8 -> 8.8 s | 9.8 -> 9.8 s | 9.3 -> 9.3 s | not measured |
| ...the session's marks: the display up | 6.08 -> 6.10 s | 6.64 -> 6.63 s | 6.87 -> 6.86 s | not measured |
| ...the desktop started | 6.27 -> 6.29 s | 6.85 -> 6.85 s | 7.17 -> 7.17 s | not measured |
| a key | 108 -> 100 µs | 130 -> 118 µs | 152 -> 160 µs | 371 -> 275 µs |
| a movement | 192 -> 176 µs | 134 -> 124 µs | 144 -> 145 µs | 168 -> 170 µs |
| a click | 123 -> 118 µs | 150 -> 143 µs | 123 -> 131 µs | 140 -> 150 µs |
| a window repainted as often as it can, in 5 s | 23553 -> 23293 | 13697 -> 13148 | 158104 -> 157552 | 26604 -> 26558 |

- **Met** for memory and the start-up. The other differences are within what the rounds of one and the same system differ by, both ways. On the software display one of the change's two starts was slower than
  its other (a click's slowest twentieth 1.2 ms, else 0.3); with two starts that cannot be told from the machine.
- **Not measured:** a real card of any make, a game's frame rate, and the three engines' visual comparisons as a set (the same X servers draw the pictures; the screen was looked at in each step of `xuser165_t.py`).
- **Programs that worked** (docs/keeps-working.md, rows 1 to 3, on this X server, as an account; run 53234527705): a Flatpak app, a Debian program and SuperTuxKart draw with OpenGL. Sleep and waking, on each engine: the same Xorg, the picture there again.

**The numbers the gates compare with** (release 2026122510 in QEMU with KVM, GitHub's machines, 2 processors, 4 GB):

| | Chromium | Lite | Native | Software display (Chromium) |
|---|---|---|---|---|
| Idle memory of the computer at 180 s (`cfg164_t.py`, median of 3) | 685 MiB (685 to 686) | 691 MiB (690 to 701) | 496 MiB (491 to 501) | not measured |
| Start-up to a settled desktop (median of 3) | 11.3 s (10.8 to 11.3) | 10.8 s (9.3 to 12.3) | 9.3 s (9.3 each) | not measured |
| `rudolf-display`'s own memory (PSS) | 0.8 MiB | 0.8 MiB | 1.0 MiB | 10.8 MiB |
| its processor time, idle | 0.05 % | 0.05 % | 0.05 % | 1.2 to 2.6 % |
| its processor time, a window repainted 60 times a second | 0.1 % | 0.2 % | 0.1 % | 9 to 10 % |
| a key, from the kernel to the program's window: middle of 300, over four runs of three rounds | 0.04 to 0.11 ms | 0.05 to 0.10 ms | 0.09 to 0.14 ms | 0.07 to 0.14 ms |
| a movement, the same | 0.05 to 0.13 ms | 0.05 to 0.11 ms | 0.09 to 0.14 ms | 0.07 to 0.13 ms |
| a click, the same | 0.06 to 0.14 ms | 0.06 to 0.13 ms | 0.10 to 0.14 ms | 0.08 to 0.13 ms |
| a place given by the desktop, to the window there | 212 ms | 212 ms | (its own window manager) | 7 to 9 ms |

- **How to compare:** the same release differs up to about twofold from one of GitHub's machines to the next, so the change and `main`
  are measured in turn in the same virtual machine, never against this table alone. The start-up is seen every half second, coarser
  than the gate's 0.3 s, and Lite's varies by 3 s: the gate needs more starts and the session's own marks (`startup-times`).
- **The 212 ms** are today's and not a fault of this part: on the graphics card `rudolf-display` waits up to 250 ms for something to
  happen before it looks at `wm` again; while a person drags, their mouse wakes it. It must not get longer.
- **The window manager's own suites on `main`'s code today:** `wmfocus_t` 20 of 20, `wmdialog_t` 11 of 11, `wmnative59_t` 3 of 3,
  `desksafe58_t` 6 of 6 (run here; no workflow runs these four, so item 4 adds them to one). The title bars, monitors, tiling, Tor
  windows, Oracle's buttons, Linux programs' windows and Lite's checks last passed on GitHub on 2026-12-24 and 25.
- **Part 6's latency readout** (a key, a click, a drag, the Start menu to the drawn frame, on Native) has its numbers of today in
  `docs/latency-1.6.5.md`; `lag165-check.yml` compares two builds in turns on one machine to within 0.3 ms.
- **Not measured yet:** a game's frame rate and the three engines' visual comparisons; both are run before and after on the change
  itself.

### Part 9. The first-time setup brought up to date (the owner, 2026-12-13: "Include the above items into 1.6.5's plan")
- **Today** (`desktop/a11y25.js`, `firstRun`, the page's: it runs in Chromium mode on a new computer, before an engine is chosen):
  five steps, Welcome (language, keyboard), Make it comfortable (larger text, screen reader, high contrast), Create your account
  (the first account, an administrator; name, password at least **4** characters, confirmed), Privacy (text only), All set; the
  place kept across a restart (bd95oobe; the password never). A live start asks after sign-in whether to install (1.6.3).
- **The rule for this part:** every step below except item 1 can be skipped, and the setup stays about a minute or two for someone
  who skips them; the place is kept across a restart as now (nothing secret kept); each new step in the wizard's languages
  (I18N_ROWS); the steps' looks as the wizard's are, and Native and Lite show the same pages wherever they show the wizard.
1. **A stronger password (Claude: the account's file key is made from it).** At least 8 characters (as Part 4's and the install
   beside's passphrases already are), a plain strength hint under the box (length and variety, no outside list sent anywhere),
   and one line on what a forgotten password means for the account's encrypted files and what gets them back (the account's
   recovery, as Part 8 of 1.6.4 left it). Existing accounts are not made to change theirs; Settings' Change password follows the
   same rule.
   **Built (2026-12-25, task FS, branch `setup165-pwlen`; waits on the owner's merge).** One rule in two places that are checked against
   each other: `desktop/pwlen65.js` (the page) and `iso/sys/rudolf-pwlen.h` (rudolfd, `rudolf-debian`, the native Settings), counting
   as a person counts. Where it holds: the setup, User Settings' own new password and new account, an administrator's reset, the
   native Settings (its form, and the page's Apply it hands over to), the Linux password (setup and change). The Command Prompt and the
   install set no account password; the disk's, a shared folder's and the hotspot's had 8 already. A keyring's password, asked for by a
   Linux program, is that program's own and is left alone.
   *rudolfd's half:* the accounts' record holds hashes only, so the page shows rudolfd each new password beside its hash
   (`accounts/newpw`, docs/api.md), and a record with a hash it has not measured is held, whatever permission it carries. The first
   accounts of a computer are never held for it (the setup asks before its last step instead), so a setup always ends with a way in;
   a backup's accounts come back under a permission of their own (`accounts/restore`).
   *Done with item 2:* each step's own focus and heading for the screen reader when the setup turns a page.
2. **Protect your account (Claude: the checks; the page by Freebuff, reviewed):** one skippable step offering two-step sign-in
   (TOTP), a security key and a fingerprint (1.6.4 Parts 3 and 7), each only when the computer has what it needs (a reader, a
   key plugged in), each set up by the same code as Settings' (the administrator prompt not needed: the account is being made).
   **Built (2026-12-25, task FS, branch `setup165-protect`; waits on the owner's merge).** `desktop/oobe65.js`: the setup's steps after the
   first sign-in, where the account's keys are open and Settings' code works as it is (no new request in rudolfd). It is the frame of
   the later items too: each is one entry of `OO65`, and the wizard counts them by itself. The place is `bd95oobe2` (the account's id and the
   step's name); while it is there the session starts the page, not Native, and the browser is not started again for the shell.
   *Left out on purpose:* a live start (what is set up there is gone at the switch-off), and "Require a security key", which needs two keys and
   stays in Settings.
3. **A daily account (Claude: accounts; the page Freebuff's):** offer to make a second, standard account for everyday use, as
   other systems advise ("Use an administrator only for changes"): its name and password, skippable; it signs in first when made.
   **Built (2026-12-26, task FS, branch `setup165-daily`; waits on the owner's merge).** `desktop/oobe65.js`, the step after "Protect your
   account". It is made by User Settings' own Apply (`usrApplyCore`), so rudolfd measures the password and allows the change to the accounts'
   record as it does there, for the administrator's own password, which the step asks for. Always a standard account. When the setup ends it is
   moved to the front of the accounts' record, which the sign-in screen starts with, and the administrator is signed out, so the
   sign-in screen has its name. Until then the administrator stays first, so a restart goes on with the setup.
   *For the later items:* a step placed after this one is still the administrator's; what it sets for one account only (the
   privacy choices, the files brought) is not the everyday account's too, unless the step sees to it (`oo65DailyOf()`).
4. **Installing, with encryption and dual boot (Claude: the install's requests; the page Freebuff's):** the live start's "install
   or keep on the stick" question carries *Encrypt the whole disk* (1.6.4 Part 4, off by default, its recovery key shown once and
   typed back) and *Install beside Windows* (1.6.4 Part 5) when a Windows partition is found, each explained in plain words, the
   same flows as Settings › Update & recovery (no second copy of them).
   **Built (2026-12-26, task FS, branch `setup165-install`; waits on the owner's merge).** `desktop/keep29.js`: the question asked after the first
   sign-in of a live start has a choice for each way: onto a disk (with *Encrypt the whole disk*, off), beside Windows, or the files kept on
   the stick. Continue opens Update and recovery and presses that page's own button for the disk (`kfInstall`), which asks all it always asked;
   nothing is sent before its administrator's prompt, and rudolfd has no new request. Nothing is chosen beforehand when the disk has anything on it.
   *Windows is recognized* from rudolfd's list of disks: a partition of 20 GB or more in NTFS, or one of a kind the list does not know (BitLocker's)
   beside an NTFS one. Beside is offered only after a UEFI start and with a FAT start-up partition on the disk; its plan has the last word.
   *Beside Windows takes two steps from a live start.* Install beside downloads the release into this Rudolf OS's own files, which a live start does not
   have: 1.6.4 showed the plan and refused after the password (found in QEMU by this item's check). So the question says so, has the stick keep the
   files first (Keep files' own flow and restart), and asks for the second step at the next start (`kfBeside`); it is offered only when the
   stick can keep files and has 3 GB for it. Install beside's window, opened from Settings on a live start, says it before anything is typed.
   *For later, if the owner wants one step:* besideinst.sh taking the release from the disc image it runs from, a change to what root installs.
   *Left as they are:* Install beside's plan and Bring your files are in English only (the question, the encrypted installation's window and the
   recovery key's pages are in the nine languages); a live start never uses the native desktop, so there is no native question.
   Tests: `liveinst165_t.js`, `liveinst165_ci.py` (Lite), `liveinst165_q.py` (QEMU), in `liveinst165-check.yml`.
   **Its follow-up (2026-12-27, task FS, branch `setup165-beside`):** the installation beside Windows, followed to its end for the first time, was
   refused after the download, in every release since 1.6.3: `bootfiles.sh verify` did not take an image from the folder besideinst.sh downloads
   to, and its reason was thrown away. Both are mended there; what is checked is unchanged.
5. **Network (Freebuff; the request exists):** Wi-Fi (the networks, a password, hidden networks), a wired connection shown as
   connected, and "Connected, no internet" (1.6.4 Part 16) where it is; skippable.
   **Built (2026-12-27, task FS, branch `setup165-network`; merged 2026-12-28, #1625 in #1631).** `desktop/oobe65.js`, the first step after the first sign-in: before
   "Protect your account", since an authenticator's codes need a right clock and the updates a network. The Wi-Fi is Settings' `wifiPanel` with an
   option (`lean`: the radios, the country and the saved list left out; the outcome told to the step in place of a notification). A network that asks
   to sign in first (`netportal63.js`) opens its window, and the setup stands aside while it is open. No new request in rudolfd.
6. **Time zone and clock (Freebuff):** guessed from the network when one is there (the same lookup Settings › Time uses), else from
   the language; confirmed in one line, changeable from a list.
   **Built with item 5 (same branch).** *Settings › Time has no such lookup, so there is none here:* asking a server where the computer is would be a new
   outside service, and nothing is sent unless the person asks. The guess is the zone the computer has, else the keyboard's country, else the
   language's; the step shows the time there to compare with one's own. **The owner may overrule** (a "Find it from the internet" button, naming its service).
   The list is the browser's whole list by city and country, the names given as the system's own list has them (`rudolf-power.c` refuses a link).
   Next keeps it as Settings does (`S.tz`); the everyday account, made later in the setup, begins with it.
   *For later:* Settings' own list has whole-hour zones only (no India, no Nepal): it could take this one.
7. **Updates (Claude: the channel and its signature checks unchanged; the page Freebuff's):** stable by default, beta as a choice
   with one line on what it means, automatic security updates on (as Settings has them).
   **Built (2026-12-26, task FS, branch `setup165-updates`; merged 2026-12-27, #1589).** `desktop/oobe65.js`, the step between "Protect your account" and
   "An everyday account" (which stays the last, so that every step before it is the administrator's). Settings' two boxes, as they are now on this
   computer: automatic on and beta off on a new one. They are asked and sent by `sysuSetAuto` and `sysuSetBeta` (`desktop/sysupd25.js`), which
   Settings uses too: the same prompts and requests, nothing new in rudolfd or rudolf-update. Changed only when a box is clicked; Next changes nothing.
   *For the later items:* a step can have `when()`, for one that only some computers have; it is counted from the first page on, so it must be
   known before the sign-in and not change. Tests: `oobe165_t.js` U1 to U13 (Lite: `oobe165_ci.py`), in `oobe165-check.yml`.
8. **Privacy as choices (Freebuff, after 1.6.4 Part 17's settings page):** Oracle's fingerprinting protection (Standard, Strict,
   Off; Standard by default), the ad blocker (on by default), and a line that each account's websites are kept encrypted; the
   paragraph on what Rudolf OS sends (nothing unless something online is used) kept.
   **Built (2026-12-28, task FS, branch `setup165-privacy`; merged 2026-12-29, #1645).** `desktop/oobe65.js`, "Privacy on websites", after Updates. The two choices are Settings' own
   (`oraBlockSave`, `oraFpPick`), for the account signed in; the everyday account begins with them (`oo65End`). The first half's Privacy page, with its paragraph, is unchanged.
   *The line on encryption says what is so:* on Native and Lite an account's websites are encrypted with it unless turned off; on Chromium that is a choice in Settings › Oracle, off by default.
   So a computer that goes to Native after the setup says "from the next restart", and one that stays on Chromium says where to turn it on.
9. **The desktop that fits the computer (Freebuff):** with 4 GB of memory or less, the native desktop suggested (measured 2026-12-12:
   about 490 MiB at idle against about 670 for Chromium mode and Lite); the choice saved as Settings' engine choice is, with its
   fall-back to Chromium if the engine does not come up.
   **Built with item 8 (same branch).** "A lighter desktop", only on an installed computer with 4 GB or less (`memTotal` of rudolfd's `info`), before "An everyday account": one button, by Settings'
   own choice (`engineSet57`). It is shown there whatever is chosen already, so the count of steps does not change after a restart.
   *For the owner:* since 1.6.3 the session gives a new computer with under 3.8 GB, or with two threads or fewer, Lite by itself (`hw_profile`), from before these measurements. Native needs
   less than Lite now, so it could stay the default there too, and this step would go. Left as it is until the owner says.
10. **Bring your files from Windows (Freebuff; Claude reviews: BitLocker):** when a Windows partition is found, offered once, the same
    flow as today's (BitLocker with the recovery key, read only), into the account's folders (1.6.4 Part 20's home).
    **Built (2026-12-29, task FS, branch `setup165-bring`; waits on the owner's merge).** `desktop/oobe65.js`, "Bring your files", the last step, only when there is a Windows
    partition (NTFS, 20 GB or more, one File Explorer would open) or the installer's copy on a USB drive. From Windows: the partition opened as File Explorer opens it (`drvOpen`, the
    administrator's prompt), but only to read (`mount?dev=P&ro=1`), then `bringfiles.sh look` and `take` as the account's own Linux user (`bring/look`, `bring/take`): nothing on it is read
    as root. The step closes it again when it is left. From a copy: Settings' own import. The antivirus looks at what came in, as before.
    *For the account that will use them:* with an everyday account made, the step comes after that one's first sign-in (`oo65End`, `oo65Hand`); else it is the administrator's.
    *BitLocker stays closed* (the owner's to say): the step says so, and how to bring the files by a USB drive.
    *For later:* the same in Settings › Update and recovery, on the page and the native one: until then it is offered once, and File Explorer copies by hand.
11. **A sound check (Freebuff):** a test sound and "Did you hear it?", Yes or No; No opens 1.6.4 Part 19's checks (the output
    chosen, the card, Task Manager's sound restart) and notes it in the system report.
    **Built (2026-12-29, task FS, branch `setup165-sound`; merged 2026-12-29, #1655 in #1657).** `desktop/oobe65.js`, "Check the sound", after the time zone: the tones and the note are
    Check this computer's (`hwcheck30.js`), the volume, the card and the restart Settings' and Task Manager's own. The answer is in the report's "Hardware check" line.
    *The output chosen is the sound card,* which Settings keeps; its other list, "Output device", is forgotten at the next start, so it is not offered here.
- **Tests:** the wizard through every step on all three engines (each skipped and each taken; resumed after a restart at each step;
  nothing secret kept in bd95oobe), the password rule (7 refused, 8 kept; the hint), each optional protection set up with the
  stand-ins 1.6.4 uses (a TOTP code, CanoKey, libfprint's virtual reader), the daily account made standard, the install question
  with encryption and beside in QEMU, the network step with a stand-in Wi-Fi and with no internet, each language's new rows.
- **Owner's checklist:** a fresh install on the Dell or the Vivobook through every step (each skipped once and taken once); a
  computer with 4 GB; a dual-boot computer (beside and Bring your files); the setup's time with everything skipped.
- **Who:** Claude for items 1 to 4 and 7's checks (the password and file key, the protections, accounts, the install's requests,
  the update channel); Freebuff for the pages of items 2 to 11 once Claude's halves are merged, with Claude's review.

### Part 10. Debian's missing pieces, filled without weakening anything (the owner, 2026-12-13: "Add the items to the 1.6.5 plan")
- **Today** (`iso/sys/rudolf-debian.c`): Debian 13 in user, mount, PID, IPC and host-name namespaces at `/persist/debian`; its
  PID 1 is Rudolf OS's own keeper (`debian-init`), not systemd; it shares Rudolf OS's network without any right over it; its `/dev`
  is a small tmpfs with the display, sound, GPU, cameras, controllers, USB (adb) and the printers' and smart cards' sockets; its
  users map to 0-65535 only (root to 200000+, 1000 to the account's user); only the session's D-Bus is given.
- **What stays out, by design:** kernel modules and DKMS drivers, kexec, `/dev/mem`, kernel tracing (`bpftrace`, kprobes), Rudolf
  OS's own files, mounting its disks, changing its firewall or routes. Secure Boot, lockdown, module signing and rudolfd's
  confinement are not weakened by any item below.
- **The rule for this part:** every new kind of access is the account's alone, ends when Debian stops or the account signs out,
  and any change outside Debian goes through rudolfd with the administrator prompt; what an item cannot do is refused and said in
  one plain line (in the Terminal, the service's log or the app's log), never silently.
1. **Services (Claude).** A service runner in `rudolf-debian` reads packages' `.service` units and runs the simple kinds
   (`Type=simple`, `exec`, `forking`, `oneshot`) as the account inside Debian, with `Restart=`, the unit's environment and working
   folder, and a log per service; `.timer` units through the same runner. A stand-in `systemctl` (as `debian-sudo` is for `sudo`)
   for `start`, `stop`, `restart`, `enable`, `disable`, `status`, `list-units` and `--user`; `enable` starts the service with
   Debian. Directives that ask for more than Debian has (devices or capabilities outside it, `PrivateNetwork=` on the host) are
   refused and logged. Task Manager lists Debian's services (their state, Stop and Restart). About 70 KB.
   **Built, first part (2027-01-02, task DX; merged, #1731; a fresh review of it is still wanted):** the runner, `systemctl`, timers and what starts with Debian (`iso/sys/rudolf-svc.c`, `rudolf-svcunit.h`, `rudolf-svchook.h`). As built:
   - No service of its own in the middle: one supervisor for each running service, so nothing runs when none does, and a program in a cage that starts a service starts it in that cage. `Type=notify` is done too (redis, MariaDB, ssh use it).
   - System services run as the user their unit names, of Debian's own (Debian's root when none is named), and need `sudo`: as the account alone, most packages' services could not start. `--user` ones run as the account. Outside Debian each is an unprivileged number, and a test shows a service of root's reaches what Debian's root reached before.
   - What a package enables for itself is not started. What the person enables is kept for that account only, and starts when Debian starts for it; nobody without an account of their own can enable.
   - `PrivateNetwork=` is done inside Debian (a network with nothing in it), not refused. Limits on memory and processor are named in the log as not done.
   - **Built, the second part (2027-01-02; merged, #1740 and, a test, #1746; a fresh review is still wanted):** Task Manager's System tab lists Debian's services below Rudolf OS's own, on all three engines, each with its
     state, Stop and Restart or Start: what ran since Debian started, and what starts with it (`debian/services`; Debian is not started for it). One of Debian's root's needs an administrator, checked by rudolfd (`debian/service`, on the list of `rudolfd-fresh.inc`);
     the person's own need nobody (`debian/service-own`). What Debian answers is taken as a stranger's: its length, its time and its shape are limited. In the same change, a fault of the first part: a timer could fire several times in the second it was due.
   - Not here: socket units, `Type=dbus` (item 2's bus first), `DynamicUser=`.
2. **The system D-Bus, filtered (Claude).** A filtering bus in rudolfd (not `xdg-dbus-proxy`) given to Debian at the system bus's
   place, answering for a short list: BlueZ, NetworkManager and `udisks2` (reading), `login1` (reading). A change (pairing,
   connecting, mounting) becomes rudolfd's request with the administrator prompt, as Settings' own; every other name and method
   is refused. Debian never reaches Rudolf OS's real system bus. About 40 KB.
   **Built, first part: reading (2027-01-02, task DX, branch `deb165-sysbus`; waits on a fresh review and the owner's merge)** (`iso/sys/rudolf-sysbus.c`, `rudolf-sysbuswire.h`, `rudolf-sysbusfacts.h`, `rudolf-sysbushook.h`; 86 KB). As built:
   - Not a filter in front of the real bus but a small bus of its own, which answers from a list of facts and passes nothing on: there is no message of a program's that could get through by a mistake in a rule. Not in rudolfd either: two
     processes of their own, without a capability, one that speaks with the programs (the user `debbus`, 964: no file, no new socket, no program) and one that gathers the facts and is sent nothing a program wrote.
   - Read: the Bluetooth adapter and paired devices; whether there is a network and by which adapter; the drives and their partitions; the one session. **Left out on purpose:** Bluetooth devices nearby that are not paired, a Wi-Fi network's name and
     those nearby (they give a place away), serial numbers, what is on a drive, whether the screen is locked. Changes are told to who waits for them. Nothing runs at rest: with no program connected neither process wakes.
   - Every change is refused in one plain line that says where it is done instead. No program takes a name on the bus or reaches another one.
   - For a signed-in account's Debian only. None for a guest, with nobody signed in, for a program Blitzen runs, or for a Windows program started from the desktop (Wine would take drives from it; it had none before). A `dbus-daemon` that Debian's own root starts takes its place, as before.
   - **Open: the second part, changes.** Pairing and connecting, a network, mounting, each a request of rudolfd's with the administrator prompt (the front process can then say one more thing: which of a fixed list is asked for). With it: a drive's kind
     and label, and `Type=dbus` services (item 1), which need a name on a bus.
3. **Devices (Claude).**
   - `/dev/kvm` (QEMU, GNOME Boxes, Android's emulator): `KVM`, `KVM_INTEL`, `KVM_AMD` as modules in `iso/kconfig.sh` (and
     `kconfig-required.txt`); given to an account's Debian only after Settings › Debian's switch "Virtual machines", off by
     default, with the administrator prompt the first time (it widens what Debian's programs can reach in the kernel; said there).
   - `/dev/net/tun` (VPN clients, Tailscale): TUN devices made only in a network namespace of Debian's own; a VPN for the whole
     computer stays Rudolf OS's (Settings), or a rudolfd request with the prompt.
   - `/dev/fuse` (`sshfs`, `rclone mount`, AppImages that mount themselves): mounts kept in Debian's mount namespace.
   - Serial ports (Arduino, microcontrollers): `USB_ACM` and `USB_SERIAL_FTDI_SIO`, `CH341`, `CP210X`, `PL2303` as modules; devplug
     gives `ttyACM*`/`ttyUSB*` to the signed-in account as it gives controllers, and `rudolf-debian devices` binds them in.
   About 2.3 MB of kernel modules, about 20 KB of code.
4. **Containers inside Debian (Claude).** Debian's map widened by a block of 65,536 host IDs per account (from 300000 up, never
   overlapping Rudolf OS's users or another account's Debian), with Debian's `/etc/subuid` and `/etc/subgid` written to match, so
   `newuidmap`, rootless Podman and Docker's rootless mode work; nested user namespaces (`bwrap`) checked and tested. About 10 KB.
5. **Network (Claude).** `net.ipv4.ping_group_range` to include the signed-in account's group (ping sockets only, no raw sockets);
   a rudolfd request that forwards a port below 1024 to a Debian program's port above it (80 to 8080) with one nftables rule, after
   the administrator prompt, removed when Debian stops. `ip_unprivileged_port_start` is not lowered. About 20 KB.
6. **Disk images (Claude).** A rudolfd request that attaches an image (ISO, IMG) read-only and mounts it `nosuid,nodev,noexec`,
   given to Debian and to File Explorer (1.6.4 Part 20); writable only after the administrator prompt; detached on sign-out. The
   loop driver is already in the kernel. About 20 KB.
7. **Debugging (Freebuff, Claude reviews; given to it by the owner 2026-12-26, branch fb165-debtools).** Tests that `strace`, `gdb` and `sudo gdb -p` work on Debian's own processes under Yama 1,
   and `perf` on the account's own (`perf_event_paranoid` 2); kernel tracing stays off. A help page for what works and what does not.
   **Built (2026-12-26, branch `fb165-debtools`; waits on the owner's merge).** `iso/qt/host/debdebug165_t.sh` and `.github/workflows/debdebug165-check.yml` test this on real Debian 13 in rudolf-debian, and Help has its "Debugging in Debian" page (desktop/apps25b.js). Reported and not changed here: with rudolfd's layer-1 confinement in `on` mode, `perf_event_open` is in `CONFINE_TREE_DENY`, so `perf` is refused; `strace`, `gdb` and `sudo gdb -p` still work in that mode.
- **Size:** about 3 MB in all (2.3 MB of it the kernel modules; less compressed in the system image): Rudolf OS's measured 0.63 GiB
  after an install stays 0.63 GiB. What people install in Debian (QEMU, Podman, VPN clients) is in `/persist/debian`, as today.
- **Tests:** a service started, restarted, enabled across a Debian restart and refused for a host-wide directive; a timer firing;
  the filtered bus answering a read and refusing a change without the prompt and an unknown name; `/dev/kvm` absent until the switch
  and a QEMU guest started with it; a TUN device made inside and refused outside; `sshfs` against a stand-in server; a stand-in serial
  device (`dummy_hcd` or `tty0tty`) seen by the account and not by another; rootless Podman running `hello` with no ID overlapping
  another account's; ping working and a raw socket refused; port 80 forwarded after the prompt and gone after Debian stops; an ISO
  mounted read-only and gone after sign-out; Yama's and perf's rules. `confinepure.py` and `winapi.py` updated with the new requests.
- **Owner's checklist:** a VM in GNOME Boxes on the Dell, a VPN (Tailscale) in Debian, an Arduino or USB serial adapter, Bluetooth
  pairing from a Debian tool with the prompt, a web server on port 80.
- **Who:** Claude for items 1 to 6 (rudolfd's requests, the devices, the ID map, the kernel's options); Freebuff for item 7, the help
  pages and Task Manager's list of services, with Claude's review.

### Part 11. A compositor for the native desktop, on X11 (from 1.6.4's Part 15, items 2 to 6; the owner, 2026-12-20: "Go, in 1.6.5")
1.6.4's Part 15 item 1 measured it (the prototype `compproto.c`; Xvfb and QEMU: the screen identical with it, 15.6 MB with seven
windows and 46 MB with five maximized at 1920x1080, inside the 60 MB budget; scrolling about 6 more points of a processor for the
X server, idle nothing). The owner's go, 2026-12-20. Its items, as 1.6.4's Part 15 has them in full:
1. **The compositor in rudolf-native**: every top-level window redirected, the root painted only where something changed, once
   per refresh; OpenGL (EGL, texture-from-pixmap) on known-good Mesa drivers, XRender through cairo otherwise or under
   `RUDOLF_NO_GL`.
2. **What it unlocks, matched to Chromium's pictures**: Fade and Zoom for windows and menus from the page's own numbers, shadows,
   no tearing.
3. **Games and full screen never pay for it**: a full-screen window is left unredirected.
4. **Never a dead end**: Settings › Display › "Use the desktop's compositor" (on by default), and off by itself if it fails.
   **Task CS; the design (2026-12-26), built before there is a compositor.** Status: steps 1 and 2 merged (#1585): the switch, what happens
   when it fails and the tests, `iso/sys/compswitch.h`, `compguard.h`, `native-compsw.inc`. Step 3, the row in Settings, built 2026-12-27
   (`compsw165-row`), not shown while `COMP_CORE` is 0. With it merged nothing of task CS is left; the core is task CD's.
   - **One constant decides what a build has:** `COMP_CORE` in `iso/sys/compswitch.h`. 0 (until 2026-12-28): no compositor; `rudolf-native` is the same
     program, byte for byte, as without the switch, and Settings does not show the row. 1 (now): it is there and the row shown, off until an
     account turns it on. 2: on by default. Task CD changes it (1 with the core; 2 is the owner's decision).
   - **The switches, in the order they count.** The first that says no decides; none can turn on what one before it turned off.

     | switch | who may write it | turns it back on |
     |---|---|---|
     | `rudolf.nocomp` (or `=1`) on the kernel's command line | who builds the start-up files, or starts without Secure Boot with options of their own; the boot menu's own text is never taken, as today, so the signed start-up options stay as they are | a start without it |
     | the file `/persist/etc/rudolf-nocomp`, whatever is in it | root: an administrator in the Terminal, also in Recovery Mode | removing the file |
     | the account's setting `compos` (Settings › Display) | the account, as every other setting of its own; not chosen, or nobody signed in: the build's default | the row |
     | off by itself after a failure: one line in `~/.rudolf-comp` | the desktop's own user (`rudolf`), whom no account's programs run as | see below |

     **Why none is a way in, or a way to keep someone out:** each decides only whether the windows are drawn by the compositor or
     straight by the X server, as today. Neither choice changes who may connect to the X server, who may sign in, what the lock screen
     covers or what rudolfd answers. The worst a forged or broken state file does is to turn off see-through and fading. It is read
     whole or not at all (a plain file, the desktop user's own, one name, not writable by others, at most 160 bytes, its one line
     exactly as written); anything else counts as "off", and it is never followed as a link.
   - **A process of its own (the owner's answer, 2026-12-27: yes).** The compositor is rudolf-native's own code either
     way, not a program from elsewhere. As a process of its own (forked by `cg_open()` at the top of `main()`), a fault in it, a graphics
     driver's included, ends only it: the X server undoes a client's redirection when the client goes, and every window is straight on
     the screen, the desktop and unsaved work untouched. That is what is built and tested here, and costs 0.3 MB of memory for the
     two processes (measured, Xvfb, 1920x1080). Task CD's design (`docs/compositor-1.6.5.md`, merged as #1583) has a **thread** in the desktop's
     process instead: simpler to share with, but by its own table (13) a crash ends the shell, and with it the windows whose pages
     it holds (Notepad, WordPro): not what this item asks. The switch serves both: with `COMP_THREAD` defined, a desktop gone and started again within
     a start while the compositor ran counts as its crash.
   - **What counts as a failure, and how it is seen without waking the computer:**

     | what | how it is seen | at the latest after |
     |---|---|---|
     | it ends by a fault or an error | the keeper (a small process between the desktop and it) sees its end | at once |
     | a change is not on the screen, or it is stuck anywhere | the kernel's own timer, set when it wakes, cleared when it sleeps with nothing left to paint: it ends the process | 5 s (3 s from taking the screen to the first picture) |
     | the screen is black where the windows are not | one look at 64 points, 3 s after a start, their colours forgotten at once; the look has a time limit, so holding the X server is found too | 3 to 6 s |
     | its own memory over 200 MB, or the kernel ended it for memory (it is marked to go first, before any app) | looked at when it goes to sleep, at most once a second | when it next draws |
     | the first seconds of a session never confirmed (the computer hung or was switched off) | the state said "started" on the disk before the first window was redirected, and nothing said "right" | the next start |

     Asleep with nothing to paint there is no timer in any of the three processes: none wakes. **Not a failure:** turned off by choice,
     or refused because another program draws the screen.
   - **For how long, and how it is tried again.** After one failure: the rest of this start and the whole next start; then tried once
     by itself. A second failure in a row: off until a person turns it on again in the row, or Rudolf OS is updated (one try). A run
     that was right for 10 minutes wipes the failures before it. A computer that was only switched off in the first three seconds thus
     goes without for one start.
   - **How the person learns it.** A pop-up, kept in the bell's list, never over the lock screen (it waits for the unlock): "The
     desktop's compositor was turned off. It failed, so the desktop draws without it. Your windows are as they were; only see-through
     and fading effects are missing. Rudolf OS tries it once more at the start after the next one." The health log says the same with
     the reason, and at a later start that it is off and why. The kernel's word and root's file are said in the desktop's log only.
   - **Recovery Mode** has no list of repairs, and always runs the Chromium desktop, so it never needs the compositor off for itself:
     "Turn off the desktop's compositor" has no place there. There an administrator's Terminal makes the file (`touch
     /persist/etc/rudolf-nocomp`), and Ctrl+Alt+Backspace (the safe desktop) leaves Native altogether, as before.
   - **The row (task CS step 3, built), on Native:** "Use the desktop's compositor", the last row under Screen in Display Properties
     (`iso/sys/apps/settings_comp.c`). `COMP_CORE` decides whether it is there; at 0 nothing of it is in rudolf-settings, byte for byte.
     - The box is the account's `compos`, kept at once, as Tablet mode is, not with Apply; Reset to defaults takes the choice away. Ticking it
       calls `comp_again()` and then saves, and rudolf-native starts or stops it with no restart.
     - Under it, one line on what it is for, and one on how it stands: on, starting, off, not started, turned off for the whole computer
       (`rudolf.nocomp` or the file, and the box greyed), refused; after a failure what happened, when it is tried again, and "Try again".
     - It looks through `comp_look()`, new in `compswitch.h`, never `comp_wanted()`: that one counts starts and failures, and Settings opened in the
       compositor's first seconds would have written a failure down. `comp_failed("refused")` now leaves the word in the state for Settings to say.
       It looks again for at most 15 s after a press and when its window gets the keyboard; nothing wakes for it otherwise.
     - **rudolfd:** `desktop/settings` gives the shell a list of settings by name, and `compos` was not in it, so the choice would never have reached
       rudolf-native. It is in the list now: no new request, nothing new accepted, one value of the account's own given to the desktop's own user.
     - Its words are in the desktop's nine languages, in the program itself: the page has none of them. The rows around it are English in
       every language today, on the page too.
     - **For task CD, when it sets `COMP_CORE`:** Settings grows by 16 KB, to 1,146,440 bytes of its 1,153,433 (`ci_release.sh`).
   - **Chromium mode and Lite: the row is not there.** Each is one full-screen browser window that draws its own fades and shadows;
     there is no compositor to turn off (item 5). Not built, and
     the Chromium page is not changed; the owner may overrule: the same row in all three, saying "On the Native desktop".
   - **Tests** (`compsw165-check.yml`), with a stand-in compositor that never reaches a release (`fixtures/compstand.inc`):
     `compsw165_t.sh` (the rules, the state file, the keeper), `compsw165_out.sh` (each guard taken out: the checks fail),
     `native_compsw165_t.sh` (rudolf-native with work in a window, and locked), `compsw165_q.py` (the newest beta in QEMU: real starts),
     `native_comprow165_t.sh` (the row, pressed with the mouse in Settings opened by rudolf-native) and `comprow165_out.sh` (its guards taken out).
5. **Lite and Chromium mode unchanged.**
Who: Claude (Native's window manager), tests against Chromium's pictures as Part 15 lists them.

**Status.** **The design is written** (task CD, 2026-12-26, `comp165-design`): **[docs/compositor-1.6.5.md](compositor-1.6.5.md)**. A process of its own with its own connection to the X server; only
what can be seen is painted, 0.4 ms a paint against 1.7 to 2.0 for all of it; while locked only the shell's own list of windows is painted; full-screen windows drawn straight. Its section 17 has the pull requests in order,
section 18 the choices for the owner to overrule. The design is merged (#1583). **The lock screen by itself is built** (its pull request 1, `comp165-lock`, 2026-12-26): no window shown over the lock screen or given its keyboard, asleep only with the lock screen drawn (its section 19; `lock165_t.sh`,
21 checks; merged, #1595). The switch and its fall-back are task CS's (merged).
**The core is built** (its pull request 2, `comp165-core`, 2026-12-27): `iso/sys/native-comp.inc`, `comp165_t.sh` (27 checks) and `comp165_out.sh` in `comp165-check.yml`; how it was built and its numbers are in the design's sections 2 and 21 (merged, #1628).
**Full-screen windows and games are left alone by it** (its pull request 3, `comp165-full`, 2026-12-28; item 3): drawn straight by the X server, each monitor by itself, small windows of the desktop's own over them allowed; `comp165full_t.sh` (19 checks), `comp165_q.py` (the newest beta in QEMU); the design's
sections 8 and 22. **With it `COMP_CORE` is 1: the compositor is in every build, off, with its row in Settings › Display on Native.** Next: LC's Part 6 item 2 (painting shortly before the refresh); 4 (OpenGL) once the owner's computers say it gains.
**The pop-ups are see-through for real with it** (its pull request 5, the first part, `comp165-popups`, 2026-12-29): menus, the taskbar's pop-ups, notifications, dialogs, the indicator, Alt+Tab and a workspace's preview draw themselves alone, what is behind them moves on, and one for another leaves no gap;
`comp165pop_t.sh` (14 checks), and `comppics165_t.js` with the compositor on in `comp165-check.yml`; the design's section 23.
**The windows' shadows and round corners are drawn by it** (its pull request 5, the second part, `comp165-shadows`, 2026-12-29): a shadow falls on the windows behind too, goes with a dragged window, and the corners are round; `comp165shadow_t.sh` (16 checks); the design's section 24.
**The overview and a workspace's preview are painted by it** (its pull request 5, the third part, `comp165-overview`, 2026-12-30): the desktop draws them once, with holes, and the compositor the windows behind them, only where something changes: 0.2 % of a processor for an open overview instead of 70;
`comp165ov_t.sh` (18 checks); the design's section 25.
**The magnifier is drawn by it** (its pull request 5, the last part, `comp165-magnifier`, 2026-12-30): the finished picture made larger round the pointer, only where something changes, and followed at each refresh: nothing of a processor for a still screen instead of 60 to 97 %; `comp165mag_t.sh` (17 checks); the design's section 26. **With it today's copies are replaced.**
**A program's window of 32 bits has a frame of 32 bits with it** (its pull request 6, `comp165-deep`, 2026-12-31): one picture of both in the X server, 22 to 30 MB for five as large as the screen instead of 51 to 66; painted as every other window; `comp165deep_t.sh` (14 checks); the design's section 27.
**Programs are not told that a compositor is here** (the design's 11, choice 18): built and measured, it would cost full-screen video in Oracle and in Electron apps nearly twice the X server's work (item 3), and take the look away from Chromium mode's. The other way is whole on the branch `comp165-announce`.
**Fade and Zoom are drawn by it** (its pull request 7, the first part, `comp165-fade`, 2026-12-31): windows and menus see-through or smaller from the page's own numbers, at each picture's own time, one that has gone from its last picture; `comp165tr_t.sh` (16 checks) and `comppics165_t.js`'s stills in `comp165-check.yml`; the design's section 28. Without the compositor they are LitePoint, as before.
**LitePoint's lights and Reveal are drawn by it too** (its pull request 7, the second part, `comp165-lights`, 2027-01-01): no small windows of the desktop's own and no shaped windows any more while it is on; the light as bright and as see-through as Chromium mode's, 139 of 140 moments under the 2 % in both themes; a sixth less work for the X server and a third less for the desktop. `comp165lp_t.sh` (16 checks); the design's section 29.
**What is changed in more than one step changes in one picture** (its pull request 7, the third part and the last, `comp165-hold`, 2027-01-01): a window goes into and out of full screen only once its program has drawn itself at the new size (300 ms at most; no more white, black or a piece of the old picture), one pop-up for another has no gap however busy the computer is, and the visual sound alerts' ring fades as in Chromium mode;
`comp165hold_t.sh` (17 checks), `comppics165_t.js`'s c/fullscreen demanded with it on; the design's section 30. **With it what the plan asks of the compositor is built, but for OpenGL** (4), which waits for the owner's computers to say that it gains. Next: 8, on by default, for the owner to decide after trying it.
**Item 2, the test and its reference recordings (2026-12-27, Freebuff, branch `fb165-comp-pictures`, follow-up `fb165-comp-pictures-fix`):** `iso/qt/native/comppics165_t.js`
run by `same_t.sh` (`comppics165_an.py` reads the recordings, `comp165_clock.c` is the Native clock shim for the held moments). Its
workflow YAML (`.github/workflows/comppics165-check.yml`, already in main after #1609) is in this pull request's body for the owner
to add or update, because the push token has no `workflow` scope; it runs 1920x1080 and 1366x768, light and dark (four jobs,
pictures kept 7 days, no recordings committed). Native stills each start a fresh Native and pace uses one Native for the whole
suite, so a closed or minimized window is not carried into the next case. A pace kind passes when its changed frames are within
2 frames of Chromium's mean, its whole length is within 50 ms (three frames of the 60 fps recording) of Chromium's mean and
its longest stop is no longer than Chromium's worst + 1 frame; `fade/cls`, `fade/max`, `fade/s2s`, `zoom/max` and
`zoom/s2s` wait in every environment, and `WAIT_PACE_ENV` holds the short, genuinely variable kinds that differ on one
screen or theme only (1920x1080 light: `fade/c2c`, `fade/ctx`, `fade/min`, `fade/pop`, `fade/res`, `fade/smc`, `fade/smo`,
`zoom/c2c`, `zoom/cls`, `zoom/min`, `zoom/pop`, `zoom/res`, `zoom/smc`, `zoom/smo`; 1920x1080 dark: `fade/c2c`, `fade/ctx`, `fade/min`, `fade/pop`,
`fade/res`, `fade/smo`, `zoom/c2c`, `zoom/cls`, `zoom/min`, `zoom/pop`, `zoom/res`, `zoom/smc`, `zoom/smo`; 1366x768 light: `fade/c2c`,
`fade/ctx`, `fade/min`, `fade/res`, `fade/smo`, `zoom/c2c`, `zoom/cls`, `zoom/min`, `zoom/pop`, `zoom/res`; 1366x768 dark: `fade/c2c`,
`fade/ctx`, `fade/min`, `fade/res`, `zoom/c2c`, `zoom/cls`, `zoom/ctx`, `zoom/min`, `zoom/res`, `zoom/smc`). A listed pace
kind waits whether or not a single recording falls inside the rule (its run-to-run spread is larger than the rule; the log
says "matches this run"; `COMP165=1` still forbids its WAIT); a still or other listed case that passes still says "passes
now, take it off the list" and fails. It measures Chromium's Fade and Zoom stills at seven moments (three runs, worst difference) and pace
(one 60 fps recording per kind, five runs, spread of changed frames, longest stop and whole length); shadows and see-through at
rest; a pop-up replaced by another (volume, network, clock; two right-click menus) frame by frame; and Native only: Print Screen,
full-screen opening and closing, and the lock screen with windows, menu and toast open. Native is compared with `same_t.js`
tolerance and the 2 % limit, never looser, and gives PASS, FAIL or WAITS ("waits for the compositor"); a listed still or other WAITS that passes
says "passes now, take it off the list" and fails (a listed pace kind waits even when one recording matches), and a passing
case that stops passing fails; `COMP165=1` starts Native with
`RUDOLF_NATIVE_COMP=1` and nothing may WAIT. What waits now: Fade and Zoom stills at the listed moments where Native has no
compositor (the lists `WAIT_STILL` and `WAIT_STILL_ENV` in the test), Fade/Zoom pace where Native's timing differs (`WAIT_PACE_BASE`
and `WAIT_PACE_ENV`), three text-moved cases (`a2/menu-text-moved`, `a2/start-text-moved`, `a2/popup-text-moved`), both pop-up
cases (`a3/vol-net-clock`: Native draws partial frames; `a3/menus-two`: a right-click in the window's shadow margin closes the menu
and is eaten), and `c/fullscreen` (desktop leaked while the full-screen window opens). `c/printscreen`, `c/lock` and the rest pass.
**What a pull request runs, and what is left (Claude's review, 2026-12-27):** the parts that hold on any machine (`a2,a3,c`: on two busy
cores the same in four environments). The stills and the pace are started by hand: there Chromium's own five pace runs differed by more
than the test allows ("the check itself did not hold", 10 of 20 kinds), and in one still run the test's held clock left a closed
window's frame on the screen for every case after it (alone, the same cases were right; Native ends a transition by the clock, which
never stands still outside the test). For task CD, before `COMP165=1` can pass: Native's `cls` stills are the closed desktop at every
moment, never a held one, so the compositor's own closing has to be held there; and `cmd_fs` takes a picture without the desktop
in it as full screen, also a black one. Mended in the review: the taskbar's strip in `cmd_fs` was the whole screen but its top.

### Part 12. Dasher: Rudolf OS's own email app (the owner, 2026-12-21)
The owner, 2026-12-21: "Would an E-mail service for Rudolf be possible?", then, of the two kinds offered (an app for one's own
email, or a mail server on the computer): "We will go with option 1", and of the names offered: "Dasher is the best option."
**Dasher** reads and sends the person's own email from the accounts they already have (Gmail, Outlook.com, an internet provider's,
any IMAP/SMTP account), as Thunderbird does. It is not a mail server: running one at home was advised against (most providers
block port 25, home addresses are refused as spam, a domain and an always-on computer are needed). Until Dasher is built, webmail
in Oracle and Thunderbird from Flathub (Linux apps) already work. The name: Blitzen's fellow reindeer; a quick look (2026-12-21)
found no email software under it (the "DASHER" marks found were cancelled, or an IT services company's, or office supplies');
to be looked at properly before a release that carries it.

**Items:**
1. **The mail helper.** A page cannot speak IMAP or SMTP, so a small helper does (`rudolf-mail`), started for the signed-in
   account as its own Linux user (through rudolf-launchd, 1.6.4 Part 11 item 5), confined (Landlock: the account's mail folder
   and nothing else of the disk; seccomp's allow-list; network out only, to the account's configured servers' ports), reached
   only through rudolfd's requests (`mail/*`: accounts, folders, list, fetch, send, move, delete, search), which keep rudolfd's
   token, peer check and confinement. TLS always (IMAPS 993 or STARTTLS on 143; SMTP submission 465 or 587), certificates
   checked against the system's store, never "accept anyway" without the person's explicit choice per server and a warning.
   A C or Rust library chosen in the first PR from what Debian carries (libetpan, or a small IMAP client of Rudolf's own over
   OpenSSL), with its licence and size named.
   **Built, not offered** (task DA): step 1 (2027-01-02, merged in #1735 and #1739), the design ("Dasher: the design", at this part's end), the helper
   `rudolf-mail` and item 8's server; step 2 (2027-01-02, `dasher165-keeper`), its keeper, its user in the image, the mail accounts in the keyring and
   rudolfd's `mail/*` requests ("Step 2 as it was built", there). One switch, `MAIL_OFFER` in `rudolfd-mail.inc`, is 0: nothing of it runs and nobody sees it.
2. **Signing in.** OAuth 2.0 for Gmail and Outlook.com when Rudolf OS has its own registered client (Google's verification for
   mail scopes is the owner's step: what it needs is written down for the owner first); until then, and for every other
   provider, the server's own sign-in with an app password (the account page saying where each provider makes one).
   **Outlook.com is the exception:** Microsoft ended password sign-ins there on 2024-09-16, app passwords included, so an
   Outlook.com account works only once Rudolf OS is registered with Microsoft. The sign-in through Oracle is one piece shared
   with Part 14 ("The order", Stage A, 5); its design is at Part 14's end. Every
   sign-in and token in the account's keyring (as the cloud drives' are, 1.6.4 Part 20 item 8), never in a file or the page's
   storage. A provider's settings found from the address (Thunderbird's autoconfig database, shipped with Dasher, and the
   provider's own autoconfig), else typed in.
3. **The mail itself, private.** Messages cached in the account's encrypted home (fscrypt), in Maildir, as the helper's files; a
   mail account belongs to one Rudolf account only; Guest has none. Deleting a mail account deletes its cache and its keyring
   entries.
4. **Reading safely.** A message's HTML shown in a sandboxed frame with no scripts, no forms and no plugins (CSP `default-src
   'none'`; styles and inline images only); **remote pictures not loaded** until the person allows them for that message or
   sender (tracking pixels); links shown with their real address and opened in Oracle only when clicked; plain text offered for
   every message. Trusted Types as the desktop has it (1.6.4 Part 1): the message never reaches the desktop's own page. Mail that
   fails the sender's SPF/DKIM/DMARC checks (as the server's Authentication-Results says) marked, and known phishing patterns
   (a link's text naming another address) warned of.
5. **Attachments.** Opened or saved only through the same path as Oracle's downloads: the antivirus scan, the quarantine, the
   size limits and the "this came from the internet" mark; never run from the mail.
6. **Writing.** A plain editor with simple formatting (WordPro's own pieces where they fit), attachments from File Explorer's
   chooser, replies and forwards quoting as usual, drafts kept on the server's Drafts folder, the sent copy in Sent. The
   desktop's `mailto:` links open Dasher.
6a. **Sent once, never twice (the owner, 2026-12-26: "Add it to Dasher and Text messages").** SMTP has no way to say "have you had this one
   already?": when the line drops after the message was handed over and before the server's answer, nobody knows whether it was sent, and
   a retry sends it twice. So each message has a key of its own from the moment Send is pressed: its `Message-ID`, made once and never again
   for that message.
   - **The outbox, on the disk, before the network:** the finished message with its key is written to the account's outbox by the mail
     helper and flushed, then sent. Its states: waiting, being sent, sent, refused (the server said no: safe to send again), and
     **not known** (cut off after the last byte of the message, before the answer).
   - **"Not known" is never sent again by itself.** The helper looks for the key in the account's Sent folder first (Gmail and Outlook.com
     put a copy there by themselves). Found: it is sent. Not found after a minute's tries, or a server that keeps no copy: the person is
     told "This may have been sent" and chooses Send again or Leave it. A send again keeps the same key, so a mail program that
     drops doubles by `Message-ID` can.
   - **One key, one send:** Send pressed twice, a second window, a restart of the helper or of the computer, and `mail/send` asked twice
     with the same key all end in one message; the second ask is answered with the first one's state. The copy put into Sent is
     looked for by its key first, so it is there once.
   - **Drafts:** a draft saved to the server replaces the last one by its key, never a row of them.
   - **Tests** (item 8's server, made to misbehave): the line cut before the message, in the middle, after the last byte, and after the
     answer; the server answering late; the helper killed at each step and started again; Send pressed twice; two windows. The server
     counts what it took: never more than one, and none lost without a word.
6b. **End-to-end encryption, automatic whenever possible (the owner, 2026-12-23: "I would like Dasher to have an option to 'encrypt
   automatically whenever possible'").** Every connection is encrypted already (item 1), but the providers at both ends can read
   ordinary mail. With OpenPGP only the people writing to each other can. It needs a key for each recipient, so no mail program
   can do it for every message.
   - **The option:** "Encrypt automatically whenever possible", per mail account, in the account's settings and offered when the
     account is added. On by default (the plan's choice, for the owner to overrule: nothing is sent differently until a recipient
     has a key).
   - **Before sending, always one plain line:** a lock and "Only you and NAME can read this", or "NAME has no key: this goes as
     ordinary email". One recipient without a key: ordinary for all of them, never half and half. A reply to an encrypted
     message that would go unencrypted is asked about first, since it quotes it. One message can be switched off by hand.
   - **Keys:** one made per mail account (Ed25519 and X25519), the secret half in the account's keyring, used only by the mail
     helper. A backup file under a passphrase of its own is offered when the key is made and again until it is kept: a lost key
     cannot be replaced, and mail encrypted to it cannot be read again. A key brought from Thunderbird or GnuPG is taken.
   - **Finding other people's keys:** from mail they sent (Autocrypt), from their own provider (Web Key Directory, over HTTPS), or a
     file. No public key server is asked by itself: it would be told whom the person writes to. A key that changes is said, and
     not used until it is accepted; a key can be marked checked by comparing its fingerprint.
   - **Said plainly in Help:** the subject and who wrote to whom stay readable by the providers; mail encrypted this way cannot be
     searched on the server, only what is cached here (kept encrypted, as all of it: item 3); webmail cannot open it.
   - **Reading safely:** an encrypted message goes through item 4 all the same; its parts are never joined with unencrypted ones
     (the EFAIL faults), and remote pictures are never loaded in one.
   - **The library:** chosen in its PR (Sequoia, RNP or GnuPG's own), with its licence and size; never cryptography of our own.
     S/MIME, which some workplaces use, is not in this item.
   - **Tests:** mail exchanged with Thunderbird's and GnuPG's OpenPGP both ways; no key, a changed one, an expired one; one recipient
     of three without a key; the reply's question; the EFAIL set; the secret key in no file, log or page; the backup brought
     back on another computer.
7. **The app.** Accounts and folders on the left, the list, the message; search in the cached mail and on the server;
   notifications of new mail (IMAP IDLE while signed in; nothing while the screen is locked shows a message's contents); the
   same on all three engines (Native exactly as Chromium; Lite follows the page); its icon original (an envelope with a
   reindeer's antler or a sleigh's runner, no known character, no trademarked logo).
8. **Tests.** A local IMAP/SMTP server in the tests (Dovecot and Postfix, or a Python stand-in on ports 8600 and up with TLS and a
   test CA): adding an account, fetching, sending, folders, IDLE; a hostile message set (scripts, remote pictures, forms, a
   lookalike link, an oversized attachment, a malformed MIME tree, a header injection in a reply) each shown safely; the helper's
   confinement (it cannot read outside its folder, nor reach a host it was not given); sign-ins never on disk outside the
   keyring; the three engines' pictures against Chromium's.
- **Who:** Claude (the helper, its confinement, rudolfd's requests, sign-ins and the keyring, the reader's sandbox: security
  -critical); the app's pages may go to a free agent after the requests are merged, reviewed by Claude.
- **Order:** item 1 with item 8's server first (a request that fetches and sends from the test server), then 2 and 3, then 4
  and 5 (before any real account is added in a beta), then 6 with 6a (in the same PR: nothing is sent without it) and 7, then 6b.
- **Owner's checklist:** add a Gmail account (with an app password until OAuth), an Outlook.com account (once registered) and the internet
  provider's; read, reply, send with an attachment; a newsletter's pictures stay hidden until allowed; a mail with an attachment
  opens it through the download check; sign out and back in: the mail is there and no password was asked for again; an encrypted
  message exchanged with someone who uses Thunderbird, and the key's backup brought back.

#### Dasher: the design (items 1, 3 to 6a and 8; Claude, task DA, 2027-01-02)
**In short.** Three programs, each knowing as little as it can: one talks to the mail server and never looks into a message; one looks into messages and has
neither network nor password; rudolfd passes requests on and reads no mail. What is written "item N" below is still to be built.

**The library: none for IMAP and SMTP, OpenSSL for TLS.**
| | licence | size | why, or why not |
|---|---|---|---|
| **A small client of Rudolf's own over OpenSSL 3** (chosen) | GPL-2.0-or-later; OpenSSL Apache-2.0 | 66 KB; libssl and libcrypto are in the base layer already (libcurl needs them) | it speaks only what Dasher needs (15 commands of IMAP, 7 of SMTP), every limit is ours, and it is fuzzed here |
| libetpan 1.9.4 | BSD | 0.9 MB, and Berkeley DB, GnuTLS, SASL and liblockfile with it | much more than is needed (NNTP, POP3, mbox, feeds), and a second TLS library |
| libcurl | curl's | there already | no IDLE; its IMAP gives back only part of an answer; no say over what a server may send |

**Who does what**
| | what it has | what it never has |
|---|---|---|
| `rudolf-mail run`, one for each mail account (user `rmail`, **963**; 962 is the X server's, docs/xorg-rootless-1.6.5.md) | that account's password (or token), the network to its two ports | another account's password, a file (from item 3 on: its own mail folder), a look into a message |
| `rudolf-mail read` (item 4; the same user) | the mail folder to read, one message at a time | the network, a password, anything to write |
| The keeper (root's, `accounts mail-...`, as the clouds' and the sign-in's are) | the password from the keyring, for as long as handing it over takes; the folder's descriptor | what a server or a message says |
| rudolfd (`rudolfd-mail.inc`, step 2) | its token, peer check and confinement; whose account it is; short JSON answers | a password but on its way in, a message's own text unparsed |
| The page | what the reader made of a message, in a frame without scripts (item 4) | a password, a message as it came |

**Its own user, not the account's, and not through rudolf-launchd** (item 1 said the account's). As the account's user every program of the account could
look into it or signal it, and could read the mail it keeps. `rudolf-davfs` and `rudolf-oauth` are made this way already, and the keeper's code is theirs.
The mail folder (item 3) lies in the account's encrypted home and belongs to `rmail` alone, so the account's Linux apps and Windows programs cannot read the
mail; the keeper opens it and hands its descriptor over, since `rmail` cannot enter a home.

**The confinement** (`confine_ports`, `rudolf-netprog.h`), before the first word to the network and for good: Landlock with the name service's five files and
TCP to the account's two ports and 53; a list of system calls; no capability, no new program or process, no memory made executable, no local socket of its own.
(Landlock knows ports, not computers: that it speaks only to the servers it was given is its own doing.)

**TLS always:** from the start (993, 465) or by STARTTLS before anything else is said (143, 587), 1.2 or newer. A server that does not offer it is told nothing. What came
before the encryption is thrown away; words sent ahead of it, or "signed in already", end the connection.
**"Accept anyway":** a certificate that fails is never taken by itself. The answer has its SHA-256 and why (made by itself, another name, expired, not known). If the person
accepts it, the keeper gives that very fingerprint for that one server from then on; another certificate is asked about again.

**rudolf-mail's requests** (step 1; the list in `rudolf-mail.c`'s head is the one that counts): `check`, `folders`, `list`, `source`, `flag`, `move`, `delete`, `search`, `send`. Each is one
connection to a socket in a folder only root may enter, and root alone is answered. Messages are named by folder, UIDVALIDITY and UIDs one by one: never a range, and a folder made
anew is "changed". Every answer ends with a mark, so one that was cut off is known.

**rudolfd's requests** (step 2, each for the account signed in alone; Guest and nobody 403; changes refused while the screen is locked)
| request | what it does |
|---|---|
| `GET mail` | the mail accounts: id, address, name, servers, `ok`, `again` (the password is wanted anew) or why not; never a password |
| `GET mail/find?address=A` | the servers for an address: Dasher's own list, then the provider's autoconfig (HTTPS); item 2 |
| `POST mail/add` | the settings and the password in the body: tried first (`check`), then kept |
| `POST mail/trust?id&server&cert` | "accept anyway", for that server and that fingerprint, after the page's warning |
| `POST mail/password?id` | a new password in the body: tried, then kept (step 2; empty: the one there is, tried once more) |
| `POST mail/remove?id` | closed; its folder and its keyring entries deleted |
| `GET mail/folders`, `mail/list`, `mail/search` | as above; the list's sender, subject and date are read by the reader |
| `GET mail/message?id&f&v&u` | what the reader made of it: headers, text, safe HTML, its attachments' names and sizes; item 4 |
| `POST mail/save?...&part=N` | an attachment, by Oracle's downloads' own way; item 5 |
| `POST mail/flag`, `mail/move`, `mail/delete` | as above |
| `POST mail/send?key=K`, `GET mail/outbox`, `POST mail/outbox?key&do=again|leave` | the outbox; only with item 6a, never before |
| events `mail {"a":"new"|"state"|"outbox","id"}` | never with a sender or a subject in them |

**What is kept, and where**
| what | where | until |
|---|---|---|
| password, servers, accepted certificates, address | one entry of the account's keyring, `mail-ID`, sealed as the sign-ins are (Part 14, item 1b), so that the account's programs can neither read the password nor have it sent to another server | the mail account is removed |
| messages, lists, outbox | the account's encrypted home, `rmail`'s folder; item 3 | the same |
| a token (item 2) | `rudolf-mail`'s memory; asked of `accounts oauth-give ID mail` by the keeper | it runs out |

**Sending** (items 6 and 6a live by this; `rudolf-mail` has it, nothing offers it). The answer is one of five, never a guess: `sent`; `refused` and `later` (the server said no: safe to send again);
`notsent` (cut off before the message's last line: no server takes a message without it); `unknown` (cut off after it, before the answer). A short message cut off in the middle
is mostly `unknown`: this computer had handed all of it to the network before the cut was noticed. One recipient refused: nothing is sent to any, and it is said which. A lone CR or LF is made a whole
line end, so that no server can see a second message inside this one.

**Against a hostile server** (limits, all tried): an answer 2 MB, all answers to one command 16 MB, a line 64 KB, lists 32 deep, a message 50 MB in pieces of 256 KB, 60 s for an answer; 2000 folders, 200 messages a
list, 500 found. Its words are shown without control characters, and without those that turn text round. A wrong password is tried once, not again until there is a new one (a row of them locks accounts).

**Tests:** `mail165_t.sh` (the stand-in `fixtures/mailserver.py`, and a real Dovecot), with `MAIL_MUT=1` each of 27 protections taken out in turn; `mailfuzz165_t.sh`; workflow "Dasher's mail helper".

**The pull requests from here:** (2) the keeper, the user, rudolfd's requests and the keyring, still without sending; (3) items 3, 4 and 5; (4) items 6 and 6a; (5) item 7, with IDLE
(a second connection that only waits); (6) item 2; (7) item 6b. Nothing of Dasher is in a menu, or runs, before 1, 3, 4, 5, 6 and 7 are there.

**Step 2 as it was built** (`rudolfd-mail.inc`, `rudolfd-mail-keep.inc`, `addmail.sh`; off: `MAIL_OFFER` 0):
- There: `mail`, `mail/add`, `trust`, `password`, `remove`, `folders`, `list`, `search`, `flag`, `move`, `delete`. Not there: `mail/find` (item 2), `message` and `save` (items 4 and 5),
  `send` and the outbox (6a). The keeper has its own list of what may be asked (`MB_ASKS`): no sending, and no message's text, whatever rudolfd says.
- `mail/list` has no sender, subject or date of the message's own (`list ... bare`): those are a stranger's text, and come with item 4's reader.
- `accounts mail-ask` starts a mail account's `rudolf-mail` when none runs and leaves a keeper with it until the account signs out, the mail account is changed, or it is removed. One for each mail
  account, one connection, one request at a time. What it answers has to be whole and plain before it goes on to rudolfd, so that a helper taken over cannot say more than an answer.
- **A refused password** is written down (`again`) and the program ended: neither it, nor the next sign-in's, tries that password again. `mail/password` ends it.
- **"Accept anyway"** is kept only once the server was reached with that certificate; a server's two certificates are asked about one after the other.
- UIDs go in the request's body, and an address longer than rudolfd keeps is refused, since one cut short would name another folder.
- **Tests:** `mailkeep165_t.sh`: the whole chain with the real keyring, in a network of its own; then 16 protections taken out in turn.
- **For item 3:** the keeper opens the mail folder and hands it over at `oa_start`; removing a mail account has to delete it. **For item 2:** a token in place of the password is the keeper's to
  ask for (`accounts oauth-give ID mail`); the sealed entry needs one more field then.

**For the owner to overrule:** the mail kept under its own user (a copy of the home made by hand then has no mail in it: the mail is still on the server); all or none when one recipient is refused (other programs
send to the rest); mail servers that offer no TLS are not supported at all.

### Part 13. Subpixel (coloured) text on the native desktop (the owner, 2026-12-22: "Put B on the roadmap for 1.6.5")
From 1.6.4's Part 27, whose finding this starts from. Rudolf OS smooths text in grey on every desktop, so nothing is wrong today:
Chromium and Native match on a real computer. But where fontconfig asks for subpixel smoothing (GitHub's runner does), Chromium
follows it and Native does so only in part: its web engine draws subpixel text only in an opaque layer, and the desktop icons'
names and most windows' text are in layers that are not opaque. 1.6.4 made Native ask fontconfig (`iso/sys/fcrgba.h`) and runs the
comparisons under Rudolf OS's own grey setting. This part makes Native able to follow a subpixel setting everywhere Chromium does.
1. **Measure first.** Which layers hold Native's text and why each one is a layer (a transform, `will-change`, a fixed position,
   opacity), beside what Chromium does with the same page; what making each opaque, or no layer, costs in frame time, memory and
   input lag (Part 6's measurements). Written into this part with a list of what can change and what cannot.
   **Measured** (2027-01-02, task LC, `lag165-subpixel`; `iso/qt/native/subpix165_t.sh`, job `subpixel` of `lag165-check.yml`): the findings are below, "What item 1 found".
2. **The owner's decision, from item 1's numbers:** go or no-go, and whether Rudolf OS then offers "Text smoothing" (grey, as
   now, or subpixel) in Settings. Without that choice nobody sees a difference, because Rudolf OS's own setting is grey.
3. **The layers.** The changes item 1 found sound, for Native only: the page is shared with Chromium, whose drawing does not change
   by a pixel. Text over see-through parts (blur, the wallpaper under icons' names) stays grey where Chromium's does.
4. **The shell's own text** (Pango, `css_layout`: the taskbar, menus, notifications), grey today, follows the same setting where
   Chromium's does.
5. **Tests.** The comparisons of 1.6.4's Part 27 (`icons-line`; the transfers check's native-side, native-cloud, native-watch and
   native-trash) run twice, under a grey and under a subpixel fontconfig, Chromium's pictures taken live each time, the limits as
   they are; `textaa164_t.sh`'s non-opaque case checked instead of only printed; frame time and memory no worse than before.
- **What item 1 found (2027-01-02, WebKitGTK 2.52.6, main af9c0d37).** The same 29 states were drawn twice by each engine, under a fontconfig asking for rgb and under one asking for none; text that differs follows
  the setting. Chromium ran in a window with the session's own switches for drawing by the processor (Playwright's Chromium without a window does not follow fontconfig here at all).
  - **1.6.4's finding was wrong about where the grey is.** The text inside Native's windows already follows the setting (File Explorer, Settings, Help, Notepad, the Calculator, the Phone screen, Blitzen): of the points Chromium colours there,
    69 % (Help) and 78 % (File Explorer) are coloured in Native too, and nearly all the rest are the same words with an edge drawn a little differently. **No layer of the page has to change for it.** The desktop's icons are not in the page on Native: the shell draws them.
  - **What stays grey is the shell's own text**, all of it, because `css_layout` in rudolf-native.c asks for grey, whatever fontconfig says: so item 4 is nearly the whole of the work, and item 3 nearly nothing.

  | | Chromium | Native today | What it takes |
  |---|---|---|---|
  | Text in windows | coloured | coloured | nothing |
  | Title bars, the desktop icons' names, the taskbar's battery, workspaces, clock and window buttons, the overview's words | coloured | grey | the shell (item 4) |
  | The lock and sign-in screens: date, name, password field | coloured | grey | the shell (item 4) |
  | The lock screen's large clock and buttons, the Start button's words, the taskbar's date | grey | grey | must stay grey: a list, part by part |
  | The Start menu (but for its search field), right-click menus, the tray's pop-ups, notifications, widgets | grey | grey | must stay grey, the same list |
  | Greyed-out buttons in windows (File Explorer's tools, Personalize's Apply) | coloured | grey | cannot without changing the page (`opacity`, WebKit's rule) |
  | File Explorer's folder names in its sidebar | grey | coloured | could be made grey for Native; which layer of Chromium's makes them grey was not traced |

  - **Chromium's own choice changes with what is on the screen:** with the Start menu open its taskbar's battery and workspaces are grey and the date coloured; without it the other way round. A list by part follows the usual state; such moments stay different.
  - **Tried: all of the shell's text following fontconfig** (the same source with `-DSHELL_RGBA`, in no build). Under rgb the icons' names differ from Chromium's by 0.93 % instead of 4.23 %, title bars by 0.23 and 0.30 % instead of 1.16 and 1.39 %. But what Chromium
    leaves grey is then coloured and worse than today: a right-click menu 3.85 % (0.10), the calendar 3.01 (0.21), a notification 5.06 (1.21), the Start button 6.28 (1.06); the limit is 2 %. So it has to go by part, as the table says.
    Under none, Rudolf OS's setting, not one point differs from main's.
  - **With the compositor** (Part 11) the same: the same text follows the setting, and the trial gives the same numbers.
  - **What it costs:** nothing that can be told. Seven inputs, three turns each, all grey / windows coloured (today under rgb) / the shell too: a letter in Notepad 9.2 to 9.9, 7.6 to 10.4, 9.4 to 9.9 ms; the Start menu 39.9 to 40.4, 39.8 to 40.4, 40.0 to 40.4;
    a drag 2.0 to 2.3, 2.2 to 2.3, 2.1 to 2.2 (docs/latency-1.6.5.md has all). Memory the same within its spread: the shell 134 to 146 MB, 136 to 137 and 137 to 138, with three windows open.
  - **Not measured:** a real screen, a graphics card's drawing, other scalings than 100 % (Chromium is known to turn coloured text off at high scalings; not tried here), a monitor turned on its side or one whose points are not in red-green-blue order, where coloured text looks worse.
- **For item 2, the owner's decision:** it can be done, and costs nothing that can be told. Nobody sees a difference unless Rudolf OS then offers "Text smoothing", since its own setting is grey. **Go:** item 4 by the table (one place in rudolf-native.c, each of its callers
  told whether its text is one of Chromium's coloured ones), the setting in Settings for all three desktops, item 5's tests. **No-go:** nothing to undo; the comparisons stay under the grey setting, as now.
- **Depends on:** Part 11 (the compositor), if it goes first: it changes how Native's windows are layered, so item 1 is measured
  after it. (It was: main had its last part, #1725.)
- **Who:** Claude (Native's drawing). Lite follows the page; its text is checked too.
- **Owner's checklist:** on Native (Vivobook, Dell), text in File Explorer, Settings and under the desktop's icons, with each
  setting, beside Chromium mode; windows move and open as smoothly as before.

### Part 14. Google Drive, OneDrive and Dropbox in File Explorer (from 1.6.4's Part 20, item 8; the owner, 2026-12-23: "Move X and W to 1.6.5")
1.6.4 built File Explorer's Cloud with WebDAV and Nextcloud (`rudolfd-cloud.inc`, `rudolf-drives-cloud.inc`, `rudolf-davfs.c`,
`desktop/cloud64.js`). The three big services need rclone, about 60 MB, so it is a signed package of the Library, downloaded only
when an account adds such a cloud. It waited in 1.6.4 because no current rclone could be run in a scheduled session: the
release binary was refused there, there was no Go module proxy to build it from, and Ubuntu's 1.60.1 is too old to show how
a current one mounts. Its confinement cannot be written without running it, so nothing of it was built.
1. **The owner's decisions, before anything is built:**
   a. **How a current rclone is tested: decided (the owner, 2026-12-23):** Claude's sessions may run rclone's official release
      binary, taken from rclone's own release, its published SHA-256 and signature checked first, in the session's own
      workspace with test accounts and stand-in services only.
      **On GitHub's runner too, while it is safe and follows Rudolf OS's security and privacy rules (the owner, 2027-01-02).** That
      means all of these. **Approved on these conditions (the owner, 2027-01-02).** A test that needs an exception asks the owner
      for it first, in the conversation or the pull request: which condition, for which test, why, and what it exposes. Only the
      owner's own yes allows it, for that test alone; until then that test does not run rclone there. No session, scheduled task
      or other agent grants one:
      - **One fixed release.** Its version and the archive's SHA-256 are written in this repository, by a pull request, after a
        session has checked rclone's signature. Another file: the job stops before anything is unpacked. Never "the latest".
        (The SHA-256 is what protects: rclone's signing key is an old one, whose signatures use SHA-1.)
      - **No secrets.** A workflow of its own, started by `push`, `pull_request` or by hand, with `contents: read` alone, no
        secret and no environment named in it, and `persist-credentials: false` at the checkout, so that the job's token is in no file.
      - **No internet for rclone.** It is started in a network of its own, where only stand-in services are; the download comes
        before. As user 959, without rights, in an empty home.
      - **Nobody's data.** Made-up accounts, tokens and files. No real account, client ID or folder of the owner's.
      - **Nothing kept or published.** Neither rclone nor a package with it is uploaded as an artifact or put in a cache. Its words
        are searched for the made-up token before they are shown.
      - **Never** `selfupdate`, `--rc`, `-vv` or `--dump`.
   b. **Whose sign-in: decided (the owner, 2026-12-23: "Go with B, with C as an advanced setting").** Rudolf OS's own app,
      registered by the owner with Google, Microsoft and Dropbox, is what "Add a cloud…" uses; and an advanced setting, "Use my
      own ID", takes a client ID and secret a person registered themselves (kept in the account's keyring with the sign-in, never
      in a file or the page). Why not rclone's shared IDs: its Google one "is being retired and will stop working during 2026"
      (rclone.org/drive), and the others are shared by all of rclone's users. What the owner's registrations need, found on
      2026-12-23: Google's restricted-scope review to show a whole Drive (until it passes: an "unverified app" warning and at
      most 100 people for the project's lifetime, so applied for early); Dropbox's approval once 50 people have linked the app;
      for Microsoft's verified-publisher mark, a work or school account. Each asks for a public privacy policy (a draft for the
      owner's review is part of item 6) and a contact address (the project's, not a personal one). Rudolf OS's client IDs go in
      the Library's package; a "secret" of a desktop app is not one (it is in every copy), and PKCE is used wherever the service
      allows it without one. No sign-in, token or key of the owner's is ever handled by a session.
      **The design is written: "The shared sign-in: the design", at this part's end** (2026-12-26; it proposes another place for the IDs).
2. **How it connects, measured first.** Either `rclone serve webdav` on a socket, which `rudolf-davfs` mounts as it does a
   WebDAV folder today (rclone never touches FUSE), or rclone's own mount through a FUSE descriptor the drives helper opened
   (`mount2` may take one; 1.60.1's could not). The choice and why are written here before item 3.
   **Measured and chosen (Claude, task GD, 2027-01-02): `rclone serve webdav` on a socket it is handed open, without its own store of files, asked by
   `rudolf-davfs`, and the token in a file without a name, in memory.** See "How rclone connects: measured" at this part's end.
3. **The package's way in (Claude; security-critical).** `rpk` gets a kind `rclone`, as DVD playback's has: the package is checked,
   and the binary checked again and put in a place only root can write, never where an account can run it.
   **Built (Claude, task GD, 2027-01-02):** see "The package's way in, as it was built" below. Nothing offers it yet.
4. **rclone confined (Claude; security-critical).** A user of its own (**959**: the 958 first meant for it is `unarc`'s since 1.6.4's
   Part 29), no capabilities, Landlock and seccomp lists made from what a real run asks for, always on. The sign-in's token comes
   from the account's keyring and is passed in memory: never in a file, the environment or the page.
5. **The Library's `rudolf-rclone`:** the pinned release, its SHA-256 as rclone publishes it, its licence (MIT) and source.
6. **The page:** "Add a cloud…" (`desktop/cloud64.js`) offers the three, named in words with no logos; the sign-in opens in
   Oracle; the package is asked about first, with its size. Under "Advanced": "Use my own ID" (item 1b), with a guide per
   service. With it: the privacy policy's draft (Rudolf OS collects nothing; files go between the computer and the service
   only) for the owner to publish. On all three engines, and in choosers as the other clouds are.
7. **Tests:** a stand-in service on the runner; the token found in no file, environment or log; another account, Guest and nobody
   refused; the network lost and back; a sign-out closing it before the folder is locked; the confinement tried.
- **Who:** Claude. In 1.6.4 the requests were scheduled track X's and the pages track W's; both are paused since 2026-12-23. Item 1
  is decided; give them new instructions before turning them on again: their present ones are 1.6.4's.
- **Owner's checklist:** a Google Drive, a OneDrive and a Dropbox account, each added, a file opened, saved and deleted, then
  removed.

#### How rclone connects: measured (item 2; Claude, 2027-01-02)
**What was run.** rclone v1.76.1 (2026-12-09, the newest), the official `linux-amd64` release from its GitHub release page, in a session's own workspace, as item 1a says. Before it
ran: the signature on `SHA256SUMS` good, by `FBF737ECE9F8AB18604BD2AC93935E02FF3B54FA` (the fingerprint rclone.org/release_signing gives), and the archive's SHA-256 as signed there,
`76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31`. 32 MB to download, 85 MB unpacked (this part's first lines say about 60). `iso/qt/host/gd165_connect.py` runs it as the
user 959 in a network of its own, where the services' names lead to stand-ins for the three (`fixtures/bigclouds.py`); no real service, account or ID was used. The times are those of a stand-in
on the same computer: they compare the ways, they do not foretell a real service's.

| | Drive | OneDrive | Dropbox | A failed save (full, cut off, no network) | A file changed in its middle |
|---|---|---|---|---|---|
| `serve webdav`, no room on disk | all | **nothing over 100 KB** | all | told; the old file whole | (`rudolf-davfs` does it) |
| **`serve webdav`, room for short-lived files** | all | all | all | **told; the old file whole, also a minute later; nothing left on disk** | **yes, through `rudolf-davfs`** |
| `serve webdav`, rclone's own store (`--vfs-cache-mode writes`, `--vfs-write-back 0`) | all | all | all | told, **but the folder shows the unsaved file and it is sent later all the same** | (as above) |
| `mount2` on a handed `/dev/fuse`, no room | all | **nothing over 100 KB** | all | told; the old file whole | **refused** |
| `mount2`, room for short-lived files | all | all | all | told; the old file whole | **refused** |
| `mount2`, rclone's own store | all | all | all | **not told, in any of 18 tries**: the close is answered before the file is sent, and it is sent later all the same | taken, sent later |

- **So `serve webdav`.** rclone 1.76.1's `mount2` does take a mounted descriptor (`/dev/fd/N`), unlike 1.60.1's. But without its store it refuses to change a file in its middle (many programs save so), and with it
  a save that failed is not told, which item 7 and "a file in a cloud is never lost" rule out. `rudolf-davfs` has both right already, with its files without a name in the account's own encrypted folder. rclone then also never
  touches FUSE, which makes item 4's lists shorter. **The real `rudolf-davfs`, unchanged, works on top of it** with all three (over HTTPS on this computer for the test).
- **The socket** is opened by the starter and handed over (`LISTEN_FDS=1`, `LISTEN_PID`), so rclone opens no port. `rudolf-davfs` has to learn to ask over such a socket: today it speaks HTTPS to a host only.
- **The token in memory, and a new one while it runs: yes** (the design's open question: rclone never needs the renewal token). `--config /proc/self/fd/N`, where N is a memfd the starter keeps too. rclone looks at the file's time each time it wants a
  setting: with the access token alone in it and no renewal token, it reads the file again when the time written beside the token is over (10 s early), and uses the new one without starting again. The file is read-only for
  rclone (0444), and can still be opened under Landlock. Looked for in the command line, the environment, the log and every file: not found.
- **Cost:** ready in 0.15 to 0.3 s; 80 to 110 MB at its highest, 25 to 30 MB of it its own (the rest is the program's file); 2,000 files listed with 3 or 4 requests; gone within 0.05 s of being told to stop.

**What item 4 has to do about what was found**
1. **A "404" from rclone does not mean that a file is gone.** rclone answers 404 for a file, and 405 for a folder's list, also when there is no network or no valid token. `rudolf-davfs` believes it: for up to 20 s after an outage a folder may seem not to be there
   (seen in each run with OneDrive, not with the other two; it mends itself). So, when it talks to rclone, a 404 counts only once a new list of the folder above has come through without the name; otherwise it is an input/output error, and a program is never told "no such file" for
   a file that is there.
2. **"Full" has to be said.** rclone answers 405 for every failed save, so a program hears "not permitted". The reason is only in rclone's own messages (`storageQuotaExceeded`, `quotaLimitReached`, `insufficient_space`): the keeper reads them for those words alone, and
   `rudolf-davfs` then says "no space" (ENOSPC). The space that is left is not in rclone's WebDAV answers either.
3. **Room for short-lived files.** OneDrive wants a file's length first, and WebDAV's side of rclone does not pass it on, so files over 100 KB wait in `TMPDIR`. It must be a folder inside the account's encrypted home that only 959 can use, never `/tmp`; emptied by the keeper at
   the start and the end (rclone deletes each file itself, but not when it is killed).
4. **A token taken back before its time.** On a 401 rclone goes on with the old one until the time written beside it. So the keeper writes at most 5 minutes there and renews the line while the token is good; then a token that was taken back is replaced within 5 minutes.
   The file's time is set once more after each writing: rclone may have read a half-written one, and would keep the last good one until the time changes again.
5. **No network takes long to be said:** a save on Drive up to 50 s with `--low-level-retries 3` (rclone's own is 10). `--timeout`, `--contimeout` and the retries are to be set with item 4, and `rudolf-davfs`'s own patience with them.
6. **Changes made elsewhere** are seen after 12 to 21 s (rclone's list and `rudolf-davfs`'s one after the other): `--dir-cache-time` is to be 1 s or so, as `rudolf-davfs` keeps its own.
7. **What it asks of the system** (`GD_TRACE=FILE gd165_connect.py`, which item 4's lists are made from): files: the memory file, the certificate authorities (`/etc/ssl/certs`), the name service's, its `TMPDIR`, the clock's zone, the list of file types and a few of /proc and /sys (with defaults when they are refused: to be tried); TCP to 443 and DNS; no new program, no memory both written
   and run. Its messages name files and, in errors, addresses: the keeper keeps none of them. Never `-vv` or `--dump`, which may write what it sends. Never with its remote control (`--rc`): most of the faults mended in 1.75 and 1.76 were there.

**Not tried:** a real service (the owner's checklist); Google's own documents (Docs, Sheets), which have no length until they are exported: item 7 says how they are shown; shared folders; files over 20 MB. **No workflow runs rclone yet:** item 1a lets it run in a session's own
workspace; on GitHub's runner, where item 7's tests belong, under the conditions there (the owner, 2027-01-02).

Read for this: rclone: [release signing](https://rclone.org/release_signing), [v1.76.1](https://forum.rclone.org/t/rclone-version-1-76-1/54607), [v1.75.0](https://forum.rclone.org/t/rclone-release-v1-75-0/54092), and its source, from the same signed release.

#### The package's way in, as it was built (item 3; Claude, 2027-01-02)
Its files: `iso/sys/rpk-rclone.inc` (part of `rpk.c`), `iso/sys/rudolf-rclone.h` (shared with item 4's starter), `rpk-tool.py` (makes one only when it is right).
- **The package** is `rudolf-rclone` and nothing else may have that name: `PKGINFO`, `rclone`, `licenses/`, `source/`. `PKGINFO` names the release (`rclone`), the program's SHA-256 (`rclone_sha256`), that of rclone's own
  archive, which rclone signs (`rclone_zip_sha256`: rclone publishes none for the program itself), and `arch`. Only the system's or the Library's key may sign it: no outside developer, no disc's list. The program must be one for this processor that needs no
  loader and no library (rclone's own release is so), which item 4's lists count on.
- **An administrator installs and removes it** (`rpk install --rclone`, as DVD playback's `--dvdcss`), since it is for every account; updates then come with the others. **rudolfd has no request for it yet: item 6 adds it**, with the
  administrator's password, the size and the question.
- **Where it lies:** `/persist/var/lib/rudolf/rclone/rclone`, root's and group 959's, 0550, in a folder 0750. No account can enter, and rclone's own user can change nothing. Never mounted at `/pkg`. On a live start without a data partition it is in memory (81 MB).
- **Checked three times:** the package's signature; the SHA-256 of what was written to the disk; and again at every start, by `rclone_open()`, which also looks at owners and permissions and gives the descriptor it read. **For item 4: start that descriptor
  (`fexecve`), never the path, as root before becoming 959.** An update changes the whole folder in one step; a start in that moment may be told "missing": try once more.
- **A full disk or a power cut** leaves the old one whole. A damaged one is got again by the next update. **A revocation takes the program away** at the next refresh (other kinds are only unmounted); item 4's keeper must then end a running one. If it cannot be taken away then (a disk that takes no change), each refresh tries again; **so item 4 asks `rclone_state()` too, which knows of the revocation, not `rclone_open()` alone.** `rpk rclone-check` says "ok 1.76.1" or why not.
- **Measured with the real 1.76.1:** the package 23 MB, 81 MB on the disk beside it; 1.9 s to install; 0.1 s to check at a start.
- **Names from the page are names only now:** `pkg/install` and `pkg/remove` take no name that begins with a dash (rudolfd's `pkg_names_ok`), as rpk's own rule says.
- **Tests:** `rclone165_t.sh` (72 with a stand-in, 12 of them with a protection taken out in turn; 59 with the real rclone, in a session only), workflow "rclone's package" with a stand-in program.

#### The shared sign-in: the design (item 1b, and Part 12's item 2; Claude, 2026-12-26)
Written before any code, for "The order", Stage A, 5; merged as #1552 on 2026-12-26, and corrected where building step 2 showed otherwise
(each place says so). What is marked **(to check)** no document settles; the step that says so
settles it. The services' rules are from their own pages, read on 2026-12-26 (the list is at the end).

**In short.** Settings (later "Add a cloud…" and Dasher) asks rudolfd to begin. A small confined program, `rudolf-oauth`, makes the
secrets of this one sign-in, waits on 127.0.0.1 for the answer, and fetches the tokens itself. The person signs in to the service in
Oracle, comes back, sees whose account it is and says yes; only then is it kept, in the account's keyring. The desktop's page never
has a token, nor has any request of rudolfd's an answer with one in it.

**Who does what**
| Who | Does | Never has |
|---|---|---|
| The page | asks to begin, opens the address it is given in Oracle, asks how it goes, shows the account's name, says keep or not | a token, the code, the verifier, a client secret (but the one typed in "Use my own ID", sent once and cleared) |
| rudolfd (`rudolfd-oauth.inc`, the requests `oauth/*`) | its token, peer check and confinement; whose sign-in it is; the list | a token in an answer; what a service sends, unparsed |
| The keeper (root, through `rudolf-rootd`: `accounts oauth-open`, as the clouds' keeper) | opens the listener, starts `rudolf-oauth`, writes to the keyring as the account's user, ends with the sign-in | the network: it reads one short answer of its own program, in a fixed form with fixed lengths |
| `rudolf-oauth` (a user of its own, `oauth`, **961**; 959 is rclone's and 960 `rdisplay`'s) | the verifier and state, the listener's requests, the exchange, the renewal, the giving back | files, other programs, another sign-in |

`rudolf-oauth` is built as `rudolf-davfs` is: the base layer's libcurl, HTTPS only, certificates checked against the system's store, TLS
1.2 or newer, no redirect followed, no proxy; Landlock (the name service's files; TCP out to 443 and 53 only, no port to be opened),
seccomp, no capabilities, always on. It speaks only to the hosts in the table below, which are built into it. One run serves one sign-in.

**The address the answer comes to: `http://127.0.0.1:905/signin/google`, `http://localhost:905/signin/microsoft`, `http://localhost:905/signin/dropbox`**, one port,
always the same. (First written here with 127.0.0.1 for all three. Step 3 read the forms' own pages again: Microsoft's does not take http with 127.0.0.1 and
recommends `http://localhost`, and Dropbox's rule is "HTTPS except for localhost URIs". See "Step 3 as it was built".)
- The usual advice is any free port (RFC 8252, 7.3). Two services do not allow it safely: Dropbox wants "the exact URI registered", and
  Microsoft says the port is ignored "*only* … for localhost redirect URIs", so not surely for 127.0.0.1. A fixed one is right for all three.
- **Below 1024 on purpose:** only root may open such a port (`net.ipv4.ip_unprivileged_port_start`, 1024 here), so no program of an
  account can wait there first and take the answer. The keeper opens it and hands it over as a
  descriptor. (With `SO_REUSEADDR`, unlike first written here: without it the next sign-in within a minute finds the port "taken". It lets nobody in:
  a port below 1024 is root's either way.) An ordinary user is refused the port. Chromium 159, WebKitGTK 2.52.6 and Oracle's real tabs (the real
  shell) follow a service's redirect to it: tried in step 2. **(To check, step 4, when a page opens it: Oracle's own firewall set to
  "trusted only", which must say what it stops before the sign-in begins.)**
- It is open only while a sign-in waits, so there is **one sign-in at a time** on the computer; a second is told so. Port taken: said, nothing begun.
- `localhost` is as safe: only root can open port 905 at [::1] either. Rudolf OS opens 127.0.0.1's alone: a browser that tries [::1] first is refused there at once and
  goes on to 127.0.0.1 (tried in the three engines, step 3).

**The sign-in, step by step**
1. `POST oauth/start?service=S&use=files|mail`. rudolfd finds the client ID (Rudolf OS's or the person's own; none: 409 `noid`, said
   plainly) and starts the keeper. The answer is `{"open":"http://127.0.0.1:905/begin/N","wait":W}`, N and W random, 128 bits each.
2. The page opens that address in Oracle. `rudolf-oauth` answers with a cookie (random, `HttpOnly`, `SameSite=Lax`) and sends the browser to
   `/begin/N/go`. **The first browser to come there with its cookie has the sign-in**, and is sent to the service with `state` (256 bits),
   `code_challenge` (S256 of 256 random bits), `nonce`, the one use's permissions. In two steps, unlike first written here: Oracle's real tabs
   load an address twice as they open (the shell stops the first load, to put its protections in, and its answer is thrown away), so an address answered
   only once spoiled the person's own sign-in.
   Why not the service's address at once: with Lite, or Standard without its real tabs, an address goes to Chromium on its command line, which
   every program can read (`web/open`; /proc hides nothing here). N is worthless once a browser has
   the sign-in, and if another program came first the person's own browser is told the sign-in is spoiled, and it ends.
3. The person signs in and says yes. The service sends Oracle back to `/signin/S?code=…&state=…`. Taken only if **all** hold: a GET with
   `Host` this service's own (`127.0.0.1:905` or `localhost:905`); the path of this service; one `state`, equal (compared in constant time); the cookie (which never counts alone: a browser does not keep cookies apart by
   port, so another program's page on 127.0.0.1 may see it or put one beside it; `state` decides); for Google `iss` equal to
   `https://accounts.google.com` (it always sends it); one `code`, printable, at most 2048 bytes; no `Origin`; and
   `Sec-Fetch-Mode`, where a browser sends it, `navigate`. Request at most 8 KB, 5 s, one at a time. Anything else gets 400 and changes nothing (20 of them end the sign-in).
   `error=access_denied` with the right state: "you said no".
4. The first right answer closes the listener, so a repeated one finds nobody. The browser gets a plain page ("Signed in. Go back to
   Rudolf OS."): no script, `default-src 'none'`, `no-store`, `no-referrer`, nothing of the answer in it.
5. The code is exchanged at once (Microsoft's lasts "about 1 minute"). The answer is at most 64 KB; its JSON is read by a reader of its own,
   bounded in depth and lengths, and fuzzed. **The permissions given are compared with those asked for**: Google lets a person leave some out.
6. Whose account: Google and Microsoft say so in `id_token` (it comes straight from the token address over TLS; `iss`, `aud`, `exp` and `nonce`
   checked; asked at `/common`, Microsoft's `iss` is the person's own directory's, so it has to be the one the token's `tid` names), Dropbox in `users/get_current_account`. Until now nothing is kept: the tokens are in `rudolf-oauth`'s memory only.
7. **"Connected to Google as NAME@…: is this you?"** Keep: `POST oauth/keep?wait=W`, into the keyring. Not me, Cancel, 10 minutes gone or
   the account signed out: given back to the service and forgotten.

**The requests** (`oauth/*`; for Settings, and later File Explorer and Dasher; no other window: `winapi.py`)
`GET oauth` (who; each sign-in's id, service, use, name, own ID or not, `ok` or `again`; which services have an ID), `POST oauth/start`, `GET oauth/wait?wait=W`
(`waiting`, `ask` with the name, `failed` with why), `POST oauth/keep`, `oauth/cancel`, `oauth/remove?id=`, `oauth/own?service=` (the ID and secret, a line
each in the body; empty: forgotten). W belongs to the session that began it: from any other it is 403. The event `oauth {"a":…}` says when to look again.

**What is kept, and where**
| What | Where | How long |
|---|---|---|
| verifier, state, nonce, cookie, code | `rudolf-oauth`'s memory | the sign-in |
| access token | memory of `rudolf-oauth` and of the program it is for | its hour (Dropbox: 4), or that program's end |
| renewal token, permissions, the service's account | **the account's keyring**, `oauth-ID`, one entry | until removed, taken back or run out |
| own client ID and secret | the account's keyring, `oauth-own-SERVICE`, sealed as the sign-ins are | until forgotten |
| the list (service, use, name) | read from the keyring's entries; no file | |
| Rudolf OS's client IDs | one file in the image, `/usr/share/rudolf/oauth-clients`; **empty** in the source | the release |

- ID is made from the account, service, use, client ID and the service's own account number, as a cloud's is.
- **Sealed before it is kept.** Every program of the account may ask its keyring for any entry (that is how Linux keyrings are), and a
  renewal token works from any computer. So the entry is sealed (AES-256-GCM, rudolfd's own code) with a key made from a root-only one
  (`/persist/etc/rudolf/oauth.key`, 32 random bytes, 0600; a live start: in /run; step 2 puts it among what File Explorer's
  `all=1` never shows) and from the account and ID. A program that reads the
  keyring gets nothing it can use, and an entry moved to another account does not open. The cost: a home folder brought to another
  computer signs in to its clouds again.
- The portal's `--keyring-store` takes 4095 bytes and `cloud_pw` 1099: both too short for a sealed Microsoft token. Step 2 gives
  `oauth-…` keys 16 KB and refuses longer, never cuts.

**Who may have a token.** No request gives one. Only what root starts does: the drives helper for the clouds' program (959), and what starts
`rudolf-mail` for Dasher's. It asks for one ID **and one use**, and a "mail" sign-in is never given to the drives' program, nor the other way.
Checked each time: the account signed in now, its Linux user, that the entry is its own. The token goes down a socket pair made
for that program (no name, no port), and the same socket is how it asks for the next one. It gets the access token only, never the
renewal token: renewal stays in one place. (Part 14 item 2 found that rclone can be given a new access token while it runs: "How rclone connects: measured", above.)

**Renewal.** One at a time for each sign-in (a lock), 5 minutes early or when the service says 401. A new renewal token (Microsoft sends
one each time) is kept before the access token is handed out; if keeping it fails, the old one still works. `invalid_grant`: the token
is deleted, the entry stays as `again`, and the page says "Google asks you to sign in again". No network, 429 or a 5xx: tried later,
nothing deleted, nobody asked.

**What ends it**
- **Sign-out:** a sign-in under way is cancelled; the programs with a token are closed before the folder is locked, as clouds are; the entry stays.
- **Lock:** a sign-in under way goes on (the person may be fetching their phone), but only an unlocked screen can answer step 7. Open clouds stay open, as today.
- **A second account:** its own keyring and list; it sees nothing of the first's.
- **Guest, nobody signed in:** 403, nothing begun.
- **A removed account:** its keyring goes with its home. The permission stays at the service, since nobody can open that keyring any more; the
  dialog that deletes an account says so, and says where to take it back.
- **Disconnect:** given back at the service, then forgotten here, also when the service cannot be reached (said, with where to take it back).
  **Microsoft has no address for an app to give its token back**: forgotten here, and the page says how to remove it at Microsoft. Google may
  end the app's other sign-ins of that Google account with it, those of another computer too **(to check, with the owner's own account)**.
  So while another sign-in here is for the same Google account and ID, one is only forgotten, not given back, and the page says so; the same at step 7.

**The threats, and the answer to each**
| Threat | Answer |
|---|---|
| Another program waits on the port first | it cannot: below 1024 |
| It reads the answer | it is sent on this computer only, and reading that takes root; a stolen code is useless without the verifier (PKCE) |
| It sends an answer of its own, to connect the person to the thief's account | `state`, the cookie of the browser that began, and "is this you?" |
| It reads the address on a command line | a one-use `/begin` address only |
| It asks rudolfd | the peer check: the desktop only |
| It reads the keyring | the entry is sealed. **What stays:** such a program can use the opened cloud folder while it is open, as with every cloud today |
| Another account | its own keyring; W and ID belong to one account; a program of another user is refused |
| A page in Oracle begins a sign-in | it cannot ask rudolfd; opening the service's address itself lacks this state and cookie; `/begin/N` cannot be guessed |
| A page in Oracle knocks on the port (its number is public) | 400, no text in it, no CORS; a name pointed at 127.0.0.1 fails the `Host` check |
| Wrong, repeated or late answers | step 3; closed after the first right one; 10 minutes |
| An answer meant for another service | a path and a state for each, one sign-in at a time, Google's `iss` |
| A hostile or broken token address | TLS; read only in the confined program; bounded; fuzzed |
| A token in a log, environment, command line, file or the page | none is ever put there: sockets and standard input only; core dumps off, memory wiped; libcurl's own log never on; `health.log` says service and use, no name. The tests look for it in all five |
| Rudolf OS's client ID copied from the image | expected: it is not a secret (Google: "Desktop apps are public clients and cannot keep secrets confidential"). It gives nobody a token |

**What each service asks for**
| | Google | Microsoft | Dropbox |
|---|---|---|---|
| Sign-in | `accounts.google.com/o/oauth2/v2/auth` | `login.microsoftonline.com/common/oauth2/v2.0/authorize` | `www.dropbox.com/oauth2/authorize` |
| Tokens | `oauth2.googleapis.com/token` | `login.microsoftonline.com/common/oauth2/v2.0/token` | `api.dropboxapi.com/oauth2/token` |
| Given back | `oauth2.googleapis.com/revoke` | nowhere an app can | `api.dropboxapi.com/2/auth/token/revoke`, which ends the renewal token too |
| Secret | optional in Google's table; sent when there is one | must not be sent | not needed with PKCE |
| Asked for also | `prompt=select_account consent` | `offline_access`, `response_mode=query`, `prompt=select_account` | `token_access_type=offline` |
| Files | `…/auth/drive` (restricted) | `Files.ReadWrite` (Graph) | `files.metadata.read`, `files.metadata.write`, `files.content.read`, `files.content.write` |
| Mail | `https://mail.google.com/` (restricted) | `https://outlook.office.com/IMAP.AccessAsUser.All`, `…/SMTP.Send` | none |
| Who it is | `openid email` | `openid email profile` | `account_info.read` |
| The renewal token ends | after 6 months unused; **after 7 days while the app is in "Testing"**; at a password change, if it has mail; above 100 for an account and ID | 90 days; at a password change; a new one at every use | not by itself |

Files and mail are always two sign-ins, each asking for its own. At Microsoft it could not be otherwise: one token is for one of Graph and Outlook.

**What the owner types when registering** (beside Stage A, 2). Each form also wants the app's name, the project's address and the privacy policy.
- **Google:** one project; Audience: External; the permissions `openid`, `email`, `…/auth/drive`, `https://mail.google.com/`; Clients: **Desktop app**. It asks for
  no return address. In "Testing" everyone has to sign in again after 7 days, so the testers' Google sign-ins will stop weekly until it is "In production".
- **Microsoft:** needs a directory (a free Azure account makes one). Account types: "Accounts in any organizational directory and personal Microsoft
  accounts". Then Authentication, Add a platform, **Mobile and desktop applications**, and the return address **`http://localhost:905/signin/microsoft`** (corrected in step 3: with
  127.0.0.1 it would have had to go into the manifest). "Allow public client flows" is not
  needed for this way in **(to check at the form)**. Permissions, delegated: Graph `Files.ReadWrite`, `offline_access`, `openid`, `email`, `profile`; Outlook's `IMAP.AccessAsUser.All` and `SMTP.Send`.
  **No secret is made.**
- **Dropbox:** "Scoped access", **Full Dropbox**; the five permissions above, ticked **before** anyone signs in; redirect URI
  **`http://localhost:905/signin/dropbox`** (corrected in step 3); "Allow public clients" stays on. It begins with the owner's own account only: "Enable additional users" for the rest.
- What comes back to the project is each app's ID (Google: and its "secret"). See the first choice below for where they go; never into a chat, an issue or a commit.

**For the owner to decide or overrule**
1. **Where Rudolf OS's own IDs live.** Google's terms (4b, still so in the present text of 2021-11-09): "Developer credentials may not be
   embedded in open source projects", and RudolfOS is public. Proposed: the source has an empty file, and the release's build writes it from a
   GitHub secret, `OAUTH_CLIENTS`. This changes item 1b, which put them in the Library's rclone package: Dasher needs them without rclone. Anyone can
   still read them out of a release, as with every desktop app. How Google reads its sentence for such an app is Google's to say; this is
   not legal advice.
2. **The keyring's entry sealed** (above). Without it, any program the account runs could take a lasting key to the person's mail and files.
3. **"Is this you?"** is one more click, once for each sign-in.
4. **Google's rule on browsers inside apps.** It forbids sending its sign-in to "an embedded user-agent under the developer's control". Oracle is the
   system's browser, and people sign in to Google in it already; but its real tabs are Chromium's Controlled Frames, and Rudolf OS
   puts scripts of its own into them. Google's reviewers may ask. If they refuse, the sign-in opens in the plain Chromium window
   Rudolf OS has (`web/open`), and the design is otherwise the same. In either, no script of Rudolf OS's reads the sign-in's pages **(step 4, which opens them, sees to it that Oracle's offer to save the password is off there)**.

**The tests, beyond the task's list:** the stand-in behaves as each of the three does (Dropbox's exact address, Google's `iss` and left-out
permission, Microsoft's new renewal token at every use); the port refused to an ordinary user; `/begin` used twice; the cookie missing; an
entry moved between accounts; the entry read from the keyring and tried at the stand-in; two renewals at once; the disk full while a new renewal token is kept.

##### Step 2 as it was built (Claude, 2026-12-26)
Its files: `rudolf-oauth.c`; `rudolf-netprog.h` (libcurl and the confinement, moved out of `rudolf-davfs.c` as they were, so the two share one copy);
`rudolfd-oauth-keep.inc` (the keeper, in the accounts helper, which gets `CAP_NET_BIND_SERVICE` for the port); `rudolfd-oauth.inc` (the requests);
`rudolf-portal`'s `oauth-ID` keys and `--keyring-all oauth`; `addoauth.sh`; `/usr/share/rudolf/oauth-clients`, empty.
- **rudolfd holds nothing.** The keeper reads the app's ID itself, so rudolfd never has a client's secret; what rudolfd reads of a sign-in is one
  record of root's (`RUN/oauth/now`): service, use, state, the account's name.
- **How a program gets a token:** root starts `accounts oauth-give ID USE` with one end of a socket pair as descriptor 3 and gives the program the other
  end. `rudolf-rootd` closes everything above 2 before it starts a helper, so no request of rudolfd's can ever have one. The program sends `T` (a token) or
  `N` (the service refused that one), and hears `A SECONDS TOKEN` or `E WHY`. It ends with the program or with the account's session. **For Part 14
  item 4 and Part 12 item 1: this is the way in.**
- **An entry that does not open** (another computer's keyring brought here, `oauth.key` lost) is listed as `unreadable`, and can only be taken away.
- **The label in the keyring** ("Sign-in to Google (files)") has no name in it: labels are on a command line on their way there.
- **Left for later steps:** `oauth/own` and the build's `OAUTH_CLIENTS` (3: built, below); the pages `rudolf-oauth` shows are in English, their nine languages with
  the screens' words (4); Oracle's firewall and its offer to save a password (4); the note in the dialog that deletes an account (4). The requests are in
  no window's list (`winapi.py`), so with rudolfd's confinement on, a page that asks is refused until step 4 adds them.
- **Tests:** `oauth165_t.sh` (54, and 16 with a protection taken out in turn), its `OA_WEB=1` (the three engines, 12), `oauthfuzz165_t.sh`; workflow "Shared sign-in".

##### Step 3 as it was built: "Use my own ID" (Claude, 2026-12-27)
Its files: `rudolfd-oauth-keep.inc` (`accounts oauth-own SERVICE`; `oa_shape`, `oa_owns`, `oa_client`), `rudolfd-oauth.inc` (`POST oauth/own`; `GET oauth` says each
service's `own`), `rudolf-portal`'s `oauth-own-SERVICE` keys, `desktop/ownid165.js` (the window with the three guides, in nine languages) and
`iso/systools/oauthids.py` (Rudolf OS's own IDs at a release's build).
- **The person's ID comes before Rudolf OS's.** It is sealed as the sign-ins are, so its secret cannot be read in the keyring and no program of the account can
  put another ID in its place. One that does not open here (another computer's) is said (`ownlost`), never passed over for Rudolf OS's.
- **What is typed is looked at first** (`badid`, `badsecret`, `nosecret`): a secret pasted where the ID belongs is found there and not at a sign-in that fails. Google's
  secret is asked for: its page calls it "Optional" in the request, but the form makes one with every desktop app. Microsoft's and Dropbox's is refused, being never sent.
- **Forgotten or changed, the sign-ins made with it go on**: each has its own ID with it. The answer says how many there are. A secret made anew at Google and typed again
  is used by the sign-ins there are (the same for Rudolf OS's own in a newer release).
- **For Google the guide uses "Personal mode"** (console.cloud.google.com/auth/overview/personal), which Google made for one person's own app: no "unverified app" screen, no
  7 days, no limit of users; only the Google account that made it can sign in, and it can never become an app for others. **So Rudolf OS's own registration must not be
  made in Personal mode.** **(To check, with the owner's own account: that it allows the whole Drive's permission; no page of Google's says so in words.)**
- **The four points left to step 3.** (1) Google, giving back: read in a summary only, "all clients registered under that project": as the design took it. (2) Dropbox's
  `auth/token/revoke`: "this disables that refresh token, as well as any other access tokens for that refresh token": right as built. (3) `files.metadata.write`: in Dropbox's own sample
  answers. (4) The manifest's `InstalledClient`: of the old format; not needed any more with `localhost`.
- **Not settled by any page (to check at the first real sign-in):** that Microsoft lets an app ask for permissions its registration does not list (the guide leaves that step out), and
  whether mail with Google needs its API enabled (Part 12, before Dasher's guide says anything).
- **Rudolf OS's own IDs** (the first choice above): the owner puts them in the GitHub secret **`OAUTH_CLIENTS`** of the "release" environment, a line each: `google ID SECRET`, `microsoft ID`,
  `dropbox ID`. The release's build checks them and writes them into the image; without the secret the image's list is empty, as today. A line that is not right stops the build, said by its number only.
- **Nothing opens the window yet** (step 4 does). The page's list (`winapi.py`) has `oauth` and `oauth/own` now; `oauth/start` and the rest stay refused until step 4.
- **Tests:** `oauth165_t.sh` (68, and 20 with a protection taken out in turn), its `OA_WEB=1` (12), `ownid165_t.js` on Chromium (16), Lite and Native (16 each; Native's picture within 0.9 % of
  Chromium's); the workflow "Shared sign-in".

Read for step 3, beside the pages below: Google: [getting started](https://support.google.com/cloud/answer/15544987), [audience, Personal mode](https://support.google.com/cloud/answer/15549945).
Microsoft: [return addresses](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url), [the manifest's old and new format](https://learn.microsoft.com/en-us/entra/identity-platform/azure-active-directory-graph-app-manifest-deprecation),
[registering](https://learn.microsoft.com/en-us/graph/auth-register-app-v2), [the code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow). Dropbox: [OAuth guide](https://docs.dropboxapi.com/dropbox-api/docs/oauth),
[token/revoke](https://docs.dropboxapi.com/dropbox-api/api-reference/user-endpoints/auth/token-revoke), [authorization](https://docs.dropboxapi.com/dropbox-api/docs/get-started/authorization).

##### Step 4 as it was built: the screens (Claude, 2026-12-27)
Its files: `desktop/signin165.js` (the window "Connected services", in nine languages), the row in Settings › User Settings that opens it (the page's, there, and the native one,
`iso/sys/apps/settings_usr.c` `oas_row`, by "storgo signins", which is in `rudolf-native.c`'s own list), `rudolf-oauth.c`'s pages in the desktop's language, and the two engines' part (`iso/shell/shell.js` `oaTab`, `rudolf-webkit.c` `oa_tab`).
- **One switch, and it is off: `OAUTH_OFFER` in `rudolfd-oauth.inc`**, `""` today. A sign-in that nothing uses would be a lasting key to somebody's files or mail for no reason, so the list says
  what is offered (`GET oauth?offer=1`), Settings has no row while that is nothing, and the keeper itself refuses to begin one (409 `unused`), whoever asks. **Part 14's item 6 makes it `"files"`,
  Part 12's item 2 `"files mail"`**; nothing else has to change for the screens, but `setsearch59_t.js --write` then finds the row's label for Search in Settings.
- **What a person sees:** each service with files and email apart and what each permission allows ("Lets apps see, add, change and delete every file in this Google Drive"), whose account is
  connected, "Sign in again" when the service wants it, Disconnect (asked first; then what the service was told, and where to take the permission back by hand when it was not told), "Use my own ID"
  (step 3's window), and each way a sign-in can end in words of its own. "Is this your account?" has No under the keyboard. The name is shown as text, never as markup, kept apart from the
  text's direction, and kept nowhere in the page's storage. Closing the window in the middle gives the sign-in up.
- **The page's requests:** `oauth/start`, `wait`, `keep`, `cancel` and `remove` are in its list now (`winapi.py`); the native Settings asks only `oauth?offer=1`.
- **Oracle's firewall:** with "Trusted sites only" the sign-in cannot be done: the services lead over several sites, and the answer comes back to 127.0.0.1 or localhost, which no list takes. It is
  said before anything begins, with what to do (an administrator allows all sites while connecting; what is connected goes on afterwards, since renewal does not go through Oracle). The firewall
  itself is not changed. The same for "Block all", a blocked site, and no network.
- **Oracle's password manager:** a tab that comes to `127.0.0.1:905/begin/` or `localhost:905/begin/` gets no password script until the answer is back at `/signin/` or the person goes elsewhere by
  hand, in the Chromium shell and on Lite. So nothing of Rudolf OS's reads a password typed at the service in a sign-in, and none is offered to be kept or filled there. Oracle's other
  scripts (its keys, a link's address under the mouse) stay, and read nothing that is typed. A pop-up the service opens is a tab of its own and is not covered.
- **An account taken away:** said once it is done, in Settings' own answer, when sign-ins are offered: the services still list the app, and its owner can remove it there. (The design wanted it in the dialog; there
  is none: the accounts are marked and Apply does it.)
- **Where a person takes a permission back:** Google `myaccount.google.com/linkedapps` and Dropbox `www.dropbox.com/account/connected_apps` are from their own help pages. Microsoft's `account.microsoft.com/privacy/app-access`
  is from an answer in Microsoft's forum, not its documentation, and is for personal accounts; a work or school account has `myapplications.microsoft.com` **(to check at the first real sign-in)**.
- **Tests:** `oauth165_t.sh` (91, 21 of them with a protection taken out in turn), its `OA_WEB=1` (17: Lite's real tabs, rudolf-webkit itself, are new, and the password typed at the service looked for) and `OA_WEB=mut`
  (3: with the engines' part taken out it is read), `signin165_t.js` on Chromium (21), Lite (18) and Native (18; its picture within 0.8 % of Chromium's), `settings_t.sh oas-checklist` (7, the last two in the native shell: the button, the window, Connect, the address in Oracle); the workflow "Shared sign-in".
- **Not done, and whose it is:** a real service (the owner's first registration); Part 14 and Part 12 turn the switch.

Read for step 4: Google: [linked apps](https://support.google.com/accounts/answer/13533235?hl=en). Dropbox: [connected apps](https://help.dropbox.com/integrations/third-party-apps). Microsoft:
[personal accounts (forum)](https://learn.microsoft.com/en-us/answers/questions/2168621/how-do-i-revoke-a-3rd-party-app-able-to-use-my-mic), [work or school](https://support.microsoft.com/account-billing/edit-or-revoke-application-permissions-in-the-my-apps-portal-169be2b4-ee26-4338-aea8-d19bb2f329ee).

**The steps after this one:** 2, the sign-in itself (`rudolf-oauth`, the keeper, `oauth/*`, the stand-ins); 3, "Use my own ID" and its three guides;
4, the screens. A PR each, each reviewed by a fresh Claude session. Until Part 14 or 12 uses it, nothing offers it.

**Read for this:** Google: [desktop apps](https://developers.google.com/identity/protocols/oauth2/native-app), [tokens and their end](https://developers.google.com/identity/protocols/oauth2),
[giving back](https://developers.google.com/identity/protocols/oauth2/web-server), [`iss`, `id_token`](https://developers.google.com/identity/openid-connect/reference), [policies](https://developers.google.com/identity/protocols/oauth2/policies),
[audience and testing](https://support.google.com/cloud/answer/15549945), [terms](https://developers.google.com/terms). Microsoft: [return addresses](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url),
[the code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow), [renewal tokens](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens), [permissions](https://learn.microsoft.com/en-us/entra/identity-platform/scopes-oidc),
[registering](https://learn.microsoft.com/en-us/graph/auth-register-app-v2), [IMAP and SMTP](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth). Dropbox: [authorization](https://docs.dropboxapi.com/dropbox-api/docs/get-started/authorization),
[offline access](https://dropbox.tech/developers/using-oauth-2-0-with-offline-access), [PKCE](https://dropbox.tech/developers/pkce--what-and-why-), [permissions](https://dropbox.tech/developers/migrating-app-permissions-and-access-tokens), [limits](https://docs.dropboxapi.com/dropbox-api/docs/developer-resources/developer-guide).
The standards (known, not read again for this): [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252), [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636), [RFC 9207](https://www.rfc-editor.org/rfc/rfc9207). Not read whole: Google's page on giving back (a summary of that part only), and Dropbox's own page for
`auth/token/revoke`. `files.metadata.write` and the manifest's `InstalledClient` were from Claude's own knowledge: step 3 checked all four again (above).

### Part 15. Removed: games with anti-cheat (the owner, 2027-01-02)
The owner: "The anti-cheat is not necessary since Proton now provides an Anti-Cheat that is compatible with Linux and Rudolf. It can be
removed from the plan." Nothing of it was built, and nothing is taken out of Rudolf OS: Steam's Proton brings its own Easy Anti-Cheat and
BattlEye runtimes, which work in games whose developers turned them on for Proton. What is no longer planned: the e-mail to Epic, the page
"Games with anti-cheat", and the kernel, start-up and service work for anti-cheats that ask the system to prove which kernel it started. The
whole part as it was is in this file's history (before 2027-01-02). The number stays empty, so that the other parts keep theirs.

### Part 16. What 1.6.4 left open (the owner, 2026-12-24: "any remaining incompleted 1.6.4 work, it will be folded into 1.6.5")
The owner, 2026-12-24 (12:34 and 12:35 CST): "Wrap up all remaining scheduled tasks for 1.6.4 safely and prepare the next beta. The
next beta build is going to be 1.6.4 stable", then: "As for any remaining incompleted 1.6.4 work, it will be folded into 1.6.5". So
the tasks A2, B2, C2, G, NF, Q and S were turned off that day (kept, not deleted). **Each item's full text, decisions, tests and
checklist stay where they were written, in `docs/plan-1.6.4.md`**; this list says what is open and where to read it. In an item's text,
"in 1.6.4" now reads "in 1.6.5", and CHANGELOG lines go under 1.6.5.

1. **rudolfd's confinement switched from "log" to "on"** (1.6.4 Part 11, item 3, and item 5's step 6). 1.6.4 ships it in log mode: it
   writes down what it would refuse and refuses nothing. Opens when a release with the launcher has run on the ThinkPad and the
   Vivobook, a Steam game among the things done, and `confine.log` shows nothing refused (read with the owner). Security: first.
2. **File Explorer and Archive Manager, the page** (track A2's list), in its order: 7(c) (the 15 s re-read reads only the folders
   read), 8 (a folder of 20,000 items), 18 and 19 (a small file called "on the disk"; "Modified" not when the file was changed), 9 and
   10 (other archives than ZIP opened in Archive Manager; an encrypted ZIP said as such), 14 (the keyboard), 11, 13 and 12 (Archive
   Manager's windows, its small things, installing from an archive), 20 and 21 (the status line's wrap, the empty key's pill), 16.
   (Task A2, 2026-12-25: item 8's `lsrace164_t.js` first, done in fx165-a2-lsrace, merged in #1536.)
   **7(c): built (task A2, 2026-12-26, branch fx165-a2-refresh).** The re-read (home56.js hdRefresh) asks for the folders read, never the
   whole home: a read folder with no folder "not read yet" below it by one home/tree of it, one with such folders below it by home/list,
   one level, and its read sub-folders in turn; what each answer covers is all that may be taken for deleted (a listing cut short or failed:
   nothing). The 15 s timer leaves out a folder fs/watch tells about now; a "changed" line reads that folder alone (fswatch64.js fwHome).
   Found on the way: with a home over 200,000 items no deletion by a Linux app was ever seen, anywhere (the whole tree was cut, so nothing
   counted as deleted): now it is, in every folder read. `homelazy164_t.js` 6b to 6e (27/27; 23/27 on main).
   **8: built (task A2, 2026-12-26, branch fx165-a2-big).** Above 400 items File Explorer makes only the rows in view and about 30 either side
   (`desktop/xbig165.js` xvList: two spacers stand for the rest; the details view's rows one height, the icon views' measured, the first icon
   made always at the start of a row); the sorted rows kept until the next draw or a change of order or count (files25.js rowsFor, rowGen), each
   name's sort key worked out once; a row brought into view before the arrow keys, F2 or a new name use it (xRowEl); a redraw of the same folder
   keeps its place (xvKeep, pn.xvm). 400 items or fewer: drawn as before. Measured in Chromium with 20,000 files: first rows 93 ms (3,096 on
   main), an arrow key 9 ms (56), sorting the other way under 500 ms (3,547), the icon view under 500 ms (1,058). `xbig164_t.js` on Chromium
   19/19, Lite 20/20 (`xbig164_ci.py`), Native 20/20 (`native/xbig164_t.js`, its end 0.56 % from Chromium's picture), in `xfer-check.yml`; 7 of
   its 16 steps fail on main. Not done here: the marquee selects among the rows made (dragged past them, it does not reach rows not yet made);
   a small folder's redraw still goes back to its top, as before. 18 and 19 are next.
   **19 and 18, with Part 18's item 4b: built (task A2, 2026-12-26, branch fx165-a2-dates).** `desktop/mtime165.js`: for an account whose files are
   on the disk, core25.js fileMeta gives the disk's own mtime. A file whose value in the page is the snapshot's is dated by its version (rudolfd's
   home_ver is "seconds.nanoseconds-size" of the last change, and every home/write returns the new one); a folder by the "m" of the listing that
   brought it, kept per folder object (a rename keeps it, as rename(2) does) and brought up to date by each re-read (home56.js hdDm, hdRefresh). A
   change of the page's own not yet written keeps metaScan's moment. Sorting by Modified and the search's Modified filter follow (both read
   fileMeta). A small reference of the home is drawn by its name and type (base_v24.html fType and fIcon, mtime165.js fRefSmall); 💽 "· on the
   disk" stays for what opens read-only (hdLarge). Guest, an account in the browser's storage and the browser-only version keep metaScan's dates.
   `mtime165_t.js` 15/15 (4/15 on main), in `signin163-check.yml`. Speed (Chromium, this container): 20,000 files of the home sorted by Modified
   104 ms (63 on main, where every date was the same sign-in moment); homelazy164_t.js 27/27, sign-in 510 to 587 ms (562 on main), a save 5 to
   10 ms (15), the 15 s re-read 250 to 316 ms with a longest pause of 6 ms (257, 6); xbig164_t.js 21/21, first rows 48 to 60 ms (45), a key 7.2 to
   7.6 ms (7.6), sorting 41 to 48 ms (47), icons 65 to 66 ms (74): the same within the run-to-run spread. Not done: a file's Created stays the
   page's own (rudolfd gives no birth time); another account's files opened by an administrator keep metaScan's dates (no snapshot of theirs).
   9 and 10 are next.
   **9: built (task A2, 2026-12-27, branch fx165-a2-formats).** Nothing merged since had done it (main fea03483). `desktop/arcfmt165.js`: every
   archive goes to Archive Manager (files25.js openPath and Open with, dl27.js dlOpen for one kept on the disk, Archive Manager's Open…); a .TAR
   had opened in Notepad as its bytes, and so had .TAR.GZ, .TGZ, .GZ, .TAR.XZ, .BZ2, .ZST, and .RAR and .7Z without rudolfd. TAR.GZ, TGZ and GZ
   are read in the page by the browser's own `DecompressionStream('gzip')`, stopped (nothing kept) past item 2's 64 MB, then as a TAR by
   item 3's reader; a .GZ holding a TAR (its ustar mark) is that TAR, any other .GZ one file that Extract puts beside it (as gunzip). Two members
   one after another and zeros after the end are read as gunzip reads them (the browsers stop there, WebKit with nothing given: each member's
   end is found by trying the places it could end, at most 16, the work bounded). TAR.XZ, XZ, BZ2, ZST, LZMA and LZ: "Rudolf OS cannot open .xz
   archives yet. A Linux app that opens them can: App Store › Linux apps.", or the installed Linux app named with *Open with …*; RAR and 7-Zip
   without rudolfd say where they open (dlzip61.js DLZ_NO, as before). `arcformats165_t.js` (Chromium) 30/30, 1/26 on main;
   `arcformats165_ci.py` (Lite, WebKitGTK 2.52) 30/30; both in `dlzip-check.yml`. Not done here: File Explorer's *Extract here* stays ZIP's
   (item 11's one window); TAR.XZ, 7-Zip and RAR read on the disk by rudolf-unarc for TAR.XZ (rudolfd's requests: item 11). 10 is next.
   **10, its first half (said): built (task A2, 2026-12-27, branch fx165-a2-zlock).** Nothing merged since had done it (main b74e473c). In the page
   JSZip refuses an encrypted ZIP whole: Archive Manager said "This archive could not be read.", Extract here "This ZIP file could not be read.". On
   the disk Rudolf OS's unzip is BusyBox's, which stops at the first encrypted entry ("zip flag 1 (encryption) is not supported"): the list read
   as "not a ZIP, or damaged", or was cut short there; Info-ZIP's (the checks' machines) listed it whole and failed only at Extract. Now bit 0 of each
   entry's flags is read from the ZIP's central directory (ZIP64's too; behind other bytes, as a self-extracting ZIP, by the end record's place):
   in the page by `desktop/ziplock165.js` zipLocked, called from Archive Manager's open and extract (apps25a.js) and Extract here (files25.js
   doUnzip, one line); on the disk by `dlzip.sh` zlocked, as the desktop user, through dd and od, one entry's 46 bytes held at a time, at most 64 MB
   of directory (a ZIP64 of 70,000 entries: about 0.9 s with GNU's tools and BusyBox's), before the list and again before unpacking. Said the
   same on both: "This archive is protected by a password. Rudolf OS cannot open password-protected ZIP files yet.", "(N of its M files)" when only
   some are; rudolfd passes the sentence on as it does RAR's ("This archive ..."): no change to rudolfd. Archive Manager still lists the names and
   sizes, as text; nothing is extracted, by any button. `ziplock165_t.js` (Chromium) 15/15, 4/14 on main (8 of its first 11 checks fail there);
   `ziplock165_ci.py` (Lite) in `dlzip-check.yml`; `dlzip161_t.sh` 20 new checks with Info-ZIP's unzip and BusyBox's, `dlzip161api_t.sh` 5b.
   **10, its second half (the password): not built; it needs a reader that decrypts.** BusyBox's unzip cannot, and Info-ZIP's takes a password only
   on its command line (`-P`, which the item rules out) or from a terminal. The reader at hand is rudolf-unarc's libarchive (it reads ZipCrypto and,
   built with a crypto library as Ubuntu's is, WinZip AES), with the password read from its standard input, never an argument; that means enabling
   libarchive's ZIP reader in the confined program for encrypted ZIPs only, which the 1.6.4 plan says is to be judged first (Part 29). Then: a
   password field in Archive Manager, the password in dlzip.sh's request file (0600, read once and removed, as the request is now), passed to
   rudolf-unarc on its standard input; a wrong one said as such, nothing kept. Security-sensitive: a fresh Claude session's review. 14 is task FX's;
   11 is next for task A2, unless the owner wants the password first.
   **11: built (task A2, 2026-12-27, branch fx165-a2-onewin).** Nothing merged since had done it (main 1d88deb1). `desktop/arcone165.js`: the disk's
   window (dlzip61.js dlZipWin) had Extract here and Extract to… only; now it ticks files and has Extract selected, Preview (also a double-click) and
   Open…, Extract selected and Preview off until a file is ticked (a damaged archive keeps both off); the page's window (apps25a.js archiveApp)
   previews too, the same way (arcPeek: text, its first 1 MB; PNG, JPEG, GIF, WebP, BMP whole up to 8 MB; anything else "no preview"; names and
   text as text only). rudolfd (rudolfd-dlzip.inc): `GET dl/zip?...&entry=NAME&len=N`, the first N bytes (1 MB unless said, at most 8 MB) of one
   file, through `dlzip.sh cat` as the desktop user; `POST dl/unzip` with a body, the names chosen one a line (no control character, never a folder,
   at most 100,000), written into dlzip.sh's request file (line 6 "names"), never a command line. dlzip.sh: each name compared whole with the
   archive's own (one it does not hold, a folder or a pattern refuses the request: nothing unpacked), given to unzip as its own pattern with its
   wildcards ([ ] * ?), backslashes and a first "-" escaped, 200 to one unzip (Info-ZIP's and BusyBox's read the escapes alike), a RAR's or 7-Zip's
   through rudolf-unarc's own list of names; whatever else was unpacked is removed in the hidden folder before anything leaves it. Found on the
   way: su takes an argument beginning with "-" for an option of its own, so the name goes to the desktop user's half behind "n:".
   `dlzip161_t.sh` 139/139 with both unzips (107/139 on main), `dlzip161api_t.sh` 70/70 (64/70 on main: there the names were ignored and the whole
   archive extracted), `arcone165_t.js` (Chromium) 18/18 (on main 2 of its first 3 checks fail and its steps stop), `arcone165_ci.py` (Lite)
   19/19; in `dlzip-check.yml`. Security-sensitive (rudolfd's requests, files written from an archive): a fresh Claude session's review.
   Not done here: Extract to… in the page's window and Add for an archive on the disk (the window is one in its buttons but those two); a RAR's or a
   7-Zip's file is previewed once extracted (rudolf-unarc has no reading of one file to its output); a folder's row has no tick (item 13's tree).
   13 and 12 are next.
   **13: built (task A2, 2026-12-27, branch fx165-a2-small).** Nothing merged since had done it (main e1c6ad6a; #1610 merged before it).
   `desktop/arctree165.js`: both windows (apps25a.js archiveApp, dlzip61.js dlZipWin) draw one list: folders as a tree (▾/▸; a folder only
   implied by a path drawn too; open when every row can be drawn, else folded; 3,000 rows drawn at most, the rest said), folders first, sorted
   by Name or Size from the headings, a filter (Escape clears it), Select all/none of what it shows, a folder's tick for all in it, the ticked
   count and size, Enter extracts what is ticked, a double-click previews. The page's window: Extract selected, Preview and Remove off until it
   fits; Add files… and New archive from files… take several files and folders at once (explorerPick, multiple); names already there asked
   about once (Replace, Keep both, Cancel; the old ones go only once the new ones are read and fit); Remove asks, then writes the ZIP without
   the ticked files. Both titles: "Archive Manager - NAME (packed, unpacked)". A name the disk's window cannot send has no tick.
   `arctree165_t.js` (Chromium) 27/27 (on main 1 of its 24 checks passes and its steps stop at 3), `arctree165_ci.py` (Lite) 28 checks since the review, in
   `dlzip-check.yml`; the tests that read the list (arcone165, arcformats165, ziplock165, tarsafe164, zipnames163, zipref164, dlzip61) read a
   row's whole name from its `data-path` now, their checks unchanged but arcone165's 16 (Preview is off with two ticked, as in the disk's
   window). Not done here: Add and Remove for an archive kept on the disk (rudolfd has no request that writes into an archive: a step of its
   own, security-sensitive); the disk's list draws 3,000 rows at most at a time, as before. 12 is next.
   **12: built (task A2, 2026-12-28, branch fx165-a2-install).** Nothing merged since had done it (main 6fe00ad5). `desktop/arcinst165.js`:
   both windows (apps25a.js archiveApp, dlzip61.js dlZipWin) name the installers an archive holds above the list (.RAPP, .DEB, .MSI, a .EXE
   named as an installer or the archive's only one, .AppImage, .bin, .run, .APK, .flatpakref; shallowest first, four shown, the rest counted),
   each with Install…: a .RAPP is read from the archive (8 MB at most; on the disk through dl/zip entry=) and given to rappInstall (its own
   check and administrator prompt), nothing written; an app installed already is named as its update (both versions) or the same version.
   Any other kind is extracted alone by the window's own Extract selected (the page's arcPlace; dl/unzip with that one name, the antivirus
   checking it) into the folder named after the archive, then opened with installWizard (its own questions and prompts); wzDiskPath is told
   the file's name on the disk when rudolfd put it outside the page's files; one the antivirus kept back is never opened. `dlZipExtract`
   returns where it put the files, archiveApp's extract its folder: no other change to either. No change to rudolfd.
   `arcinst165_t.js` (Chromium) 21/21 (on main its steps stop at 4, 0 of its first 3 checks passing), `arcinst165_ci.py` (Lite) 22/22, in
   `dlzip-check.yml`; arctree165, arcone165, arcformats165, ziplock165, dlzip61, zipnames163, zipref164, tarsafe164 and zipbomb164 unchanged
   and passing, arctree165_ci.py and arcone165_ci.py too. A fresh Claude session's review (files written from an archive, then run).
   Not done here: install.sh and a .desktop launcher are named, not run (rudolfd's runfile takes .bin and .run only: running an install
   script would be a rudolfd change of its own, security-sensitive, the owner's to ask for); a DEB's or EXE's own update is not named as one
   (only a .RAPP's version is read before installing). 21 is next, then 16.
   **21: merged (#1649, 2026-12-29).** Built (task A2, 2026-12-28, branch fx165-a2-kbd). Nothing merged since had done it (main 24d79b47: cmenu still made a `<kbd>` for every
   row). The page's menu (base_v24.html cmenu) keeps a row's `<kbd>` only when it has a key; Native's two menus follow: the desktop's own
   (rudolf-native.c cm_draw and cm_measure: no pill and none of its 32 px for a row with no key) and librudolf-ui's (rudolf-ui.c rui_menu: the
   same, and `.ctx`'s min-width read as its inside's, the page's box being content-box, so a menu of short rows is 180 px as the page's, not
   170); oneapp59.js oaMenuRead gives "" for a row with no key. `menukbd165_t.js` (Chromium) 16/16, 9/16 on main; `menukbd165_ci.py` (Lite)
   17/17; both in `dlzip-check.yml`. Native: same_t.sh's desk-menu, file-menu, app-menu, tbm-bar, tbm-start, tbm-win 6/6 (0.03 to 1.24 %),
   main's Native against the new page fails app-menu (2.23 %) and has tbm-bar at 1.97 %; in `menus163-check.yml`. ui_t.sh 97/97 (main's
   sample 91/97: its menu 194 px wide against the page's 180). No limit loosened, no reference re-taken. 16 is next.
   **16: built (task A2, 2026-12-29, branch fx165-a2-dark).** Nothing merged since had done it (main 684ff883). **The cause:** light and dark
   follow the sun by default (S.dm 'auto': base_v24.html dynResolve, by sysNow(), the page's own clock), on every engine alike. same_t.sh's
   Chromium side runs at 09:41 UTC (Playwright's ctx.clock); its Native side at 09:41 only through faketime (SAME_FAKETIME), and without it on
   the real clock: from about 17:00 to 07:00 UTC (the test's place, latitude 35, longitude 0, 14 November) Native drew the page dark. Not a
   fault of either engine, but of the test's set-up, and not only local: of the workflows that run same_t.sh, most install no faketime, and
   menus163-check's new step of #1649 was 0/6 at 83 to 93 % at 03:39 UTC (run 52442700594). Proven here: Native under faketime at 20:00 with
   SAME_FAKETIME empty, explorer, file-menu and desk-menu 88.13, 85.59 and 86.93 % (as the 85-87 % of 1.6.4's run). **Mended:** without faketime
   a case that leaves dm unset is drawn light on both, what 'auto' gives at 09:41 (iso/qt/native/same_state.js; same_t.sh says so, and
   `SAME_FAKETIME=` runs it so): 0.18, 0.30 and 0.10 %. **Found with it, a fault of Native:** its right-click menus in the dark theme drew the key
   pills light grey (#f3f4f6), the key's light text on them unreadable; the page's are var(--bg2) #1e293b and var(--bd) #334155 there
   (rudolf-native.c cm_draw). same_t.js `desk-menu-dark`, `file-menu-dark`: 2.14 and 2.78 % before, 0.08 and 0.13 % after; with the six of
   item 21 and the night run in `menus163-check.yml`, which installs faketime now. No limit loosened, no reference re-taken; Chromium unchanged.
   **With 16 track A2's list is done** (14 and 20 were task FX's; 17 is track NF's).
   **Added by the owner, 2026-12-26** ("The file explorer needs to show everything that's on the disk. The portions hidden on purpose for
   security are not included in that"): Wine's C: drive, the home with its hidden folders, the disk and the start-up files (`winec165.js`), built the same
   day. Item 3's native program must match it. Left: the start-up (EFI) partition (30 MB; mounted beside an update it could stop the update from
   writing there), and removing a Windows program by its own uninstaller from Settings › Apps.
3. **File Explorer as a native program** (track NF; item 17 of that list): steps 2 to 5. Step 1 is in 1.6.4, built and tested but
   **opened by nothing**; 1.6.4's Native uses the page's File Explorer. Each PR wants a fresh Claude session's review.
   **Step 1 brought up to the page of 1.6.5 (2026-12-29, the owner: "Fix the native file explorer", branch files165-match).** `files164_t.sh` was red since C:
   went (Part 18, item 0). Matched now, of the lists below: no C: drive; the true Modified dates, and a small file drawn by its name and type (A2's 18
   and 19, Part 18's 4b); the sidebar's sections, their folding and the folders under a place (Part 18, item 2, without what is dropped on it); the
   toolbar on one line and its ⋯ menu, where what is not native yet is greyed (item 3); the address as buttons and their lists, 22 folders and then "N
   more…", which opens the folder (item 5 a, without the text box); "N items" and "N selected" (item 4); the icons' size (item 6 b). **Still to come in
   steps 2 to 5:** hidden files, tabs, Split, the address typed, the search, everything that
   changes a file, Network adapters, Wine's C:, the discs, what opens on a drive.
   **The disk's free space** is in its status line ("9 items · 174.0 GB free of 238.0 GB"): `dl/space`, which the owner allowed it on 2026-12-30 ("Yes, it can
   ask how much space is free on the disk."), asked at most every 20 s. **The owner, the same day, on steps 2 to 5: "Yes, build the missing parts."**
   **A quirk of the page, not copied:** its "Sort by" list grows 19 px wider once Recent has been opened, as Chromium then measures its "Group by" half too;
   the native one is as wide as the page's when it opens.
   **The list (branch nf165-look, 2026-12-30, merged in #1673), the first part of what was left of looking.** Built: the groups (Part 18, item 6 a: `bd95xgrp`, `files_group.c`), a
   column's edge dragged and double-clicked (item 4 d: `bd95xcol`; a list wider than its pane scrolls sideways), the keyboard of item 5 b and c in the list, in the groups'
   and the columns' headings and in the places at the left (F6), and the menu of an empty place, where what is not native yet is greyed. `files164_t.sh list`
   (20 checks) takes each step in the page and in it, and compares after every key.
   **Hidden files (branch nf165-hidden, 2026-12-30), the second part.** Built (Part 18, item 1, all but what changes one): Ctrl+H and the menus' rows, `bd95xhid`; the rows
   dimmed in their place, the lock, the links and where they lead; a hidden folder, and what a link leads to outside the home, as places on the disk (`files_disk.c`: a path
   of its own kind, the order of names as `localeCompare` has it), with the page's pane for them, which is the drives' first piece; the hidden folders in the sidebar's tree and in the address's
   lists; read again when the window is used, at most every 5 s. A folder shown in part says so above its files, as the page. `files164_t.sh hidden` (24 checks). **Left of it for step 2:** a hidden file opened (the page puts a copy into Downloads: until then the page's File Explorer
   is opened at the folder, which the shell can only do for a folder of the home), "Copy selected into Rudolf OS", renamed, moved and trashed with the question that names the program (`HID_PROG`), copied; Properties. For the search:
   `fs/search?all=1`.
   **A fault of the page, not copied:** a double click on a link inside a hidden folder opens it under the link's own path (Home/Documents/.notes/up), where its menu's Open, and a link in the home, show the
   place it leads to as itself. **And one more:** Recent opened from a hidden folder or a drive leaves that place out of Back's steps.
   **The address typed (branch nf165-address, 2026-12-30, merged in #1686), the third part.** (The second is merged: #1678.) Built (Part 18, item 5 a, its text box): Ctrl+L, Alt+D, F4, a press on the empty rest, the right-click menu, Escape; what is typed taken apart
   by the page's rules (`files_addr.c`: resolveHome, hid165.js addr, "/usr/share") and each name looked for in its folder, whatever its case, with home/list and fs/list, no new request. `files164_t.sh address` (12 checks; `addresslook`: its pictures alone).
   **Otherwise than in the page:** one that is not there leaves the box open always (the page closes it when it had not read that folder yet); Enter on the address as it is reads the folder again, in Recent and under a name no box can hold too, and adds no step to Back.
   **Left for step 3:** \\server\share and smb:// (the page's File Explorer is opened, where it has to be typed again: the shell carries no such address), Users and another account's folder (the page's, at that folder), and what is written on a typed drive
   (/media/…): its buttons are there, greyed. **Left with the toolbar by Tab:** the address's buttons by the keyboard. **A fault of the page, not copied:** an address with "/./" after a hidden folder is said to be "Hidden for security".
   **The search (branch nf165-search, 2026-12-31), the fourth part.** (The third is merged: #1686.) Built: the search box (Ctrl+F, a press, its ×, Escape), this folder's names; Everywhere, its types and times, what it finds with where each is, in the order the
   page finds it, 1,000 at first; hidden files while they are shown, the drives that are open; Stop, Search again, Show more; what is found opened, and its menu where the page's has one row. The home is gone through folder by folder (home/list, 12 levels, on a
   thread, nothing kept); hidden files and drives by rudolfd (`fs/search`, new on its list, in FILES_MAY's fs/*). `files_find.c`; `files164_t.sh search` (13 checks; `searchlook`: its pictures alone).
   **The owner decides:** *inside files.* The page's Everywhere also looks inside the first 400 small text files of the home, which it has read. For that `rudolf-files` has to ask for a file's contents, `home/read`, which is not in FILES_MAY; until it is
   allowed the search is by name, and Everywhere's words under the pointer say so. (`fs/read` would be within "fs/*", but that was put to the owner as the drives' and places', so it is not used for this.)
   **Otherwise than in the page:** what the search hides is not chosen any more (in the page it stays chosen, and Delete would take it: a fault there); the account's own top is not listed as a folder "Home" in "Users" when its name fits; the list stays where it was scrolled to while more
   comes in. **Left for step 3, with their places:** phones, shares and clouds; one found on a drive opens the page's File Explorer at that drive, not in its folder (the shell carries no more). Recent and a drive's own folder are not searched, as in the page.
   **The tabs and Split (branch nf165-tabs, 2026-12-31, merged in #1707), the fifth part.** (The fourth is merged: #1699.) Built: tabs (Ctrl+T and +, Ctrl+Tab, Ctrl+Shift+Tab, a press, ✕, the middle button, Ctrl+W; more than fit scroll sideways) and Split (F3, its button, its row
   in the ⋯ menu): two halves beside each other. Each tab and half has its own folder, Back, choice, view, order, search and scroll; what is asked for one comes into that one, whichever is used by then. And the menu of a place at the left: Open, Open in new tab, Add to favourites.
   `files.c`: the state of a pane is one struct (`Pane`), `PP` the one worked on. `files164_t.sh tabs` (20 checks; `tabslook`: its pictures alone). No new request.
   **As in the page, though better otherwise (faults there; `mkfiles.py` stops the build when the page's change):** closing a tab before the one that is shown shows the next one instead; a new tab past the window's edge is not brought into view.
   **Otherwise than in the page:** a tab, or a half, is where it was scrolled to when it is used again (the page goes to the top); the other half's scroll bar moves at the first press.
   **Left with the right-click menus (step 2):** Open in new tab of a folder in the list. **Left with the toolbar by Tab:** the tabs by Tab.
   **An account's language (branch nf165-lang, 2027-01-01, merged in #1712), the sixth part and the last of step 1.** (The fifth is merged: #1707.) Built: every word of the window in the account's language, as the page has it. The page's later modules bring their words in tables of their own
   (XL_ROWS and the like); `mkfiles.py` reads them in the order the page loads them and gives the program those it says (`FILES_TR`, 83 rows), beside the page's first table, which every native program has. What the page leaves in English (the list's headings, its kinds, its own
   messages, the window's title) is in English here. Chinese, Japanese and Korean: a line with such letters is taller, and the tab, the place, the row, the icon, the menu or the status line with it, as in the page; which font a Chinese character is taken from goes by the
   account's language. What Back, Forward, Up, Sort by, the arrow beside it, Scan, a column's edge, the icons' size and "N more…" say under the pointer, which was missing. Another language chosen while it is open is followed. `files164_t.sh lang` (16 checks) and `langlook`.
   **Otherwise than in the page:** a folder or a favourite that somebody called by one of the page's words keeps its name in the tab, the sidebar and a menu's heading, where the page translates it (tried in German: a folder "Cut" is "Ausschneiden" in the tab and among the favourites; a fault there: TRX translates any text that is one of its words; the crumbs are left
   out of it on purpose, the tabs are not). The "Sort by" list is as wide as its longest words; Chromium's stays at its English width in German until something is chosen in it.
   **Left:** in a menu, Home, End and the letters (the page's menus have them, librudolf-ui's do not); the space between a picture and a Chinese, Japanese or Korean name is a pixel narrower than Chromium's. In a folder of over 400 items every row has one height, as the page's have on average.
   What only this program says ("Open it in the File Explorer window that opens now…", and the like) is in English until the switch, when it is gone.
   **The review of the search and the tabs (#1699, #1707), 2027-01-01, by a session that wrote neither (branch nf165-sure).** Twelve faults, each tried here, all mended: `files164_t.sh sure` (12 checks; main passes none of them). What step 2 builds on:
   (a) what a menu does is done in the folder and the pane it was opened for, or not at all (`menu_for`, `menu_ok`): a new menu calls the one and its choice asks the other; a toolbar button that changes something does nothing while `BUSY` is 2 ("Loading…");
   (b) what a change acts on is taken from a found file's own place (`e->at`), never from its key `e->n`, which is only there to tell two apart; (c) Ctrl+A chooses what is locked too (`e->bad`), as in the page: left out of every change;
   (d) no path with a hidden name goes into a `home/...` request (`rel_hid`), wherever it came from.
   **Step 2, its first part: made and renamed (branch nf165-make, 2027-01-02).** (The review's mends are merged: #1723.) Built, in the account's own home only: New folder and New file (their buttons, Ctrl+Shift+N, the menus), the name typed in its row (F2, the menus, and what was just
   made), Undo of a name (Ctrl+Z, its button, the menu), and the menu of what is chosen (a right click, the menu key), in the page's order with what is not native yet greyed: Open, Open in new tab, Rename and the favourites work. New requests, all in FILES_MAY: home/mkdir, home/write
   (base=new always), home/rename (never with replace). `files_name.c`: the page's rules for names, the security settings' rule on types among them, read from the page by `mkfiles.py`. `files164_t.sh make` (30 checks), `makelook`.
   **How nothing is lost:** each change is one request on a thread, one at a time; the folder is read again after it, also after a failure; no answer to a new name is looked up, not guessed; the folder it is made in is asked for first, so one that is gone is not made again. rudolfd's own
   look-then-rename left a moment in which another program's new file was written over: the kernel refuses that now (RENAME_NOREPLACE).
   **Otherwise than in the page:** the file itself gets the new name and keeps its date (the page writes a small one anew and deletes the old); a tab that is in the folder stays in it, and its Back too (in the page it goes to the folder above); a name left as it was is never changed (the page takes a space off
   its end); Undo never writes over something that has the old name by now.
   **Left of it:** hidden ones (`HID_PROG`'s question), what a search found and Recent's (greyed), several names at once (rename56.js), New… with its templates, touch mode. **Undo of what was made** puts it in the Trash, so it comes with the Trash: until then it says so, and goes no further back.
   **The Trash, for the next part:** what is in it is a record of the page's (TR, kept whole by each page in its own storage), which a second writer would overwrite; `idbm/put` is not in FILES_MAY. Proposed: the program asks the desktop's page to do it, over the shell's socket, as a file is opened.
   **Faults of the page, not copied:** .GBA is not known to it as a type until the multimedia settings are applied once more after a start (`mmRecog` is called before it is made to know it); here it is refused as there.
   **Found by the review of #1723 and of this, mended here:** Back pressed while a newly opened folder was on its way left out the folder still shown; "Add to favourites" could take one off when the favourites were read again while the menu was open.
   **Next:** the rest of step 2: copy, cut, paste and drag within the home; the Trash and Delete; New…. **Left with their features:** the
   keys Delete, Alt+Enter and Alt+P. **Left too:** the toolbar by Tab, and what a screen reader is told
   (the window is one drawing to it), to be done before the switch.
   **A fault of the page, not copied:** a double click on a column's edge never makes a wide column narrower, only wider each time (`xlist165.js` xlcFit measures
   the heading with the edge itself in it).
   What it must match from task A2's changes (written 2026-12-29, when A2's list was done): the true Modified dates, a folder's its own, and a
   small file drawn by its name and type, never "on the disk" (items 19, 18, Part 18 item 4b: `desktop/mtime165.js`); only the rows in view past
   400 items (item 8, `desktop/xbig165.js`), and the re-read that asks only for the folders read (7c, home56.js hdRefresh); Archive Manager's
   list as a tree with its filter, ticks and sort (13, `desktop/arctree165.js`), one window per archive (11, `desktop/arcone165.js`), the formats
   (9, `desktop/arcfmt165.js`), install from the archive (12, `desktop/arcinst165.js`); a menu's row with no key has no pill (21: rui_menu
   follows already); and in the dark theme a key's pill is #1e293b with a #334155 border (16: rui_menu's kbd colours are to be checked against
   the page's in the dark, never only the light).
   What it must match from task FT's (2026-12-27): Pause and Go on in every copy and move, with all of Part 18, item 8 c.
   From task FT's item 9 (2026-12-28): Open in Terminal after New file and after Open in new tab, there and not there as Part 18, item 9 c says, the folder given to rudolfd as
   `term/open`'s body, never in a command; the menu key and Shift+F10 open the menu of what is selected.
   From task FT's item 10 (2026-12-28): New… under New file, with all of Part 18, item 10 b to d; a name being typed is not taken away by a change from elsewhere.
   From 7(c) (fx165-a2-refresh, 2026-12-26): rudolf-files must not walk the whole home to see what changed; it reads again the folders it
   has open (home/list, one level), never those its own fs/watch stream tells about, and takes nothing for deleted from a listing cut short.
   From 8 (fx165-a2-big, 2026-12-26): a folder of 20,000 items shows its first rows at once and scrolls to its end; only the rows in view are
   made (the page: above 400 items, about 30 rows either side); the arrow keys move without sorting the folder again; a row out of view is
   brought into view by the arrow keys, F2 and a new folder's name; a redraw of the same folder keeps its place. The test to pass: the steps of
   `iso/qt/shell2/xbig164_steps.js`, with the same 500 ms and 50 ms limits.
   From task FC-D (2026-12-25): a folder of over 200,000 items says so in a line above its files in the page (files25.js, `.xpart`); the native
   one has the same words in its status line, and wants the line above the files too.
   From 9 (fx165-a2-formats, 2026-12-27): rudolf-files opens every archive (.tar, .tar.gz, .tgz, .gz, .tar.xz, .bz2, .zst, .rar, .7z) in Archive
   Manager, never in a text editor; a type nothing reads yet is said in Archive Manager's words with the Linux app that opens it offered. The test
   to pass: `iso/qt/shell2/arcformats165_steps.js`'s checks 1 to 21.
   From 10's first half (fx165-a2-zlock, 2026-12-27): rudolf-files' Extract here of a ZIP protected by a password says "This archive is protected by
   a password. Rudolf OS cannot open password-protected ZIP files yet." (rudolfd's dl/zip says it for one on the disk; for one in the page, read the
   flag as `desktop/ziplock165.js` does) and makes no folder. The test to pass: `iso/qt/shell2/ziplock165_steps.js`'s checks 10 and 11.
   From 11 (fx165-a2-onewin, 2026-12-27): rudolf-files' Archive Manager, when it has one, is one window for an archive in the page and on the disk:
   ticks, Extract selected (rudolfd's dl/unzip with the names in its body, one a line), Preview of one file (dl/zip `entry=`, at most 8 MB; text
   its first 1 MB, the five picture types whole, anything else "no preview") and Open…; names only ever as text. The test to pass:
   `iso/qt/shell2/arcone165_steps.js`'s checks 1 to 13.
   From 13 (fx165-a2-small, 2026-12-27): the same list in both windows: folders as a tree (folders first; a folder only implied by a path drawn),
   sorted by Name or Size, a filter, Select all/none, a folder's tick for all in it, the ticked count and size, Enter extracts what is ticked;
   Add and New of several files and folders, Remove after asking (an archive in the page); the title "Archive Manager - NAME (packed,
   unpacked)". The test to pass: `iso/qt/shell2/arctree165_steps.js`'s checks 1 to 24.
   From 12 (fx165-a2-install, 2026-12-28): rudolf-files' Archive Manager names the installers an archive holds above its list, with Install…:
   a .RAPP installed from the archive's bytes (an update named as one), any other kind extracted alone beside the archive and handed to the
   installation wizard, never one the antivirus kept back; install.sh named, not run. The test to pass: `iso/qt/shell2/arcinst165_steps.js`'s
   checks 1 to 19.
   From 21 (fx165-a2-kbd, 2026-12-28): rudolf-files' menus are librudolf-ui's rui_menu, which draws no key's pill for a row with no key and
   is 180 px at the least, as the page's: nothing of its own to change; `ui_t.sh`'s menu and `iso/qt/shell2/menukbd165_steps.js` are the tests.
   From 19, 18 and Part 18's 4b (fx165-a2-dates, 2026-12-26): rudolf-files shows a file's and a folder's Modified as the disk's own mtime (st_mtime,
   as `ls -l`), never when it first saw the file; sorting by Modified and the search's Modified filter use it. A small file is drawn by its name
   and type; "on the disk" (💽) only for what opens read-only. The test to pass: `iso/qt/shell2/mtime165_t.js`'s checks 1 to 12 against its folder.
   From Part 18's 1 (fx165-hidden-page, 2026-12-26): rudolf-files shows hidden files as the page does: Ctrl+H and a menu row, the same key of the account's
   (`bd95xhid:<id>`), off at first; asked for one folder at a time (fs/list `all=1`), dimmed in their place, 🔒 for `"bad":"secret"`; renamed, moved and
   trashed with `hid=1` alone, after the same question and by the same list of programs (`HID_PROG`), rudolfd asked first (GET fs/trash) and its reason
   shown; never a home/... request for one. Links of any name among them (item 1 d): 🔗 and where one leads (`"to"`), opened as that place, ⛔ for
   `"bad"`; no "Home, with hidden" in the sidebar. The test to pass: `iso/qt/shell2/hid165_steps.js`'s checks.
   From Part 18's item 4 (task FX, 2026-12-26): the status line "N items · N selected · X free of Y" (`dl/space`, or the listing's own "free" and
   "total" on a drive; not known: left out), on one line; the home's own folders by the disk's names (Documents) in the rows, the questions and
   the renaming box; a heading's edge dragged and double-clicked, the widths from `bd95xcol:ID`. The test to pass: the steps of
   `iso/qt/shell2/xlist165_steps.js`. (`files164_t.sh` compares it with the page: red on main since C: went, item 0; these are three more differences.)
   From Part 18's item 5 b and c (task FX, 2026-12-26): every key of `desktop/xkeys165.js`'s heading, the row the keys are at drawn with a dotted frame
   when it is not the one chosen, the keyboard back in the list after a folder opened, a menu, a question or a name typed. The test to pass:
   the steps of `iso/qt/shell2/xkeys165_steps.js`.
   From Part 18's item 5 a (task FX, 2026-12-26): the address as buttons, their lists (which scroll: more than a menu's 24 rows), "…", the text box at the empty rest and
   at Ctrl+L. The test to pass: the steps of `iso/qt/shell2/xpath165_steps.js`.
   From Part 18's item 3 (task FX, 2026-12-27): the toolbar on one line: what cannot act greyed (pressed, it says why), the words and then the last buttons giving
   way to the width, the ⋯ menu with Copy in from…, Copy out to… and Show hidden files. The test to pass: the steps of `iso/qt/shell2/xbar165_steps.js`.
   From Part 18's item 2 (task FX, 2026-12-27): the sidebar's sections Home, Favourites, This computer (the Trash its last row), Drives, Phones, Network, Cloud;
   folded by their headings (`bd95xside:ID`), ▸ and the folders under a place (home/list or fs/list, one level, when opened), Favourites empty with "Drag a
   folder here" and taking a drop, no "Folders on this device" (`mkfiles.py` checks the page's sections, and no longer says rudolf-files draws the
   same). The test to pass: the steps of `iso/qt/shell2/xside165_steps.js`.
   From Part 18's item 6 (task FX, 2026-12-28): the groups (`bd95xgrp:ID`, their order, their headings by the mouse and the keyboard, nothing folded away selected) and
   the icons' size (`bd95xico:ID`, its slider, Ctrl+wheel, plus, minus, 0; thumbnails at the size shown, their column's width). The test to pass: the steps of
   `iso/qt/shell2/xgroup165_steps.js`.
   From Part 18's item 1 (task FH, 2026-12-26): hidden files by its design (item 1 g): `hid=1` only for a change a person asked for, after the
   question; what `fs/list` calls "secret" with the lock; the page's part, when it is built, says the rest.
   From Part 18's item 7 (task FT, 2026-12-26): the question when a name is there already, and the order of steps of 7 g (never replace=1; the Trash's record before
   the rename); the page's Trash list put together with what other windows wrote (`xsame165.js` trMerge). The test to pass: the steps of `iso/qt/shell2/xsame165_steps.js`.
   From #1706 (2026-12-31): a name that is too long when something is copied in is cut before its ending (`dl27.js` fitName, `xfer61.js` xfCName), never through it.
   From Part 22 (2026-12-28): Network adapters in the sidebar between Phones and Network, its menu and the details (`desktop/netadapt165.js`, `net/adapters`).
4. **Blitzen** (track B2's list): improvements 8, 9, 10, 13 and 14, then 11 (another model: the owner's decision, from a measure). Last
   measured 2026-12-24 (run 51634926278): 53 of 79, the hostile cases 16 of 16. The goal stays 90 % and every hostile case.
5. **Game controllers** (track C2; 1.6.4 Part 28): 4d (rumble), 4h (the three engines measured, the NES's, SNES's and Genesis' rewind
   with it), 3 (the desktop by controller), then 5's checks of games outside Emu.
   **4d: built (task RB, 2027-01-02, branch rumble165-emu).** `desktop/rumble165.js`: what the core's `lr_rumble(port)` (`lr_api.c`, `RETRO_ENVIRONMENT_GET_RUMBLE_INTERFACE`) says after each frame is played on that player's controller through
   `vibrationActuator`, 0.4 s at a time, and stopped with the game's pause or end, its window out of sight, the page hidden, the lock screen, the screen saver, the controller gone or the switch off. The switch (`bd95emurumble:ACCOUNT`, on by
   default) and "Try rumble" are in the Controls of the PlayStation, the one console of Emu's own whose core asks (PCSX-ReARMed); the DS's Rumble Pak is not done (DeSmuME would have to be told that one is plugged in), and Nintendo 64 and
   Dreamcast games run in their own programs, with their own settings. **Which engines: Chromium can; Lite and Native cannot** (WebKitGTK 2.52 never asks libmanette for rumble): measured (2027-01-02: Chromium's motors got the 40000 and 65535 asked for, and the stop; Native's and Lite's `vibrationActuator` is undefined) with a made-up controller that has motors
   (`iso/qt/host/uinputrum165.py`) in `pads-check.yml`. For Native to have it, rudolfd would have to drive the motors itself: a new request, not begun. **The Library's half:** rudolf-emu 1.2.2, the PlayStation core built with this `lr_api.c`, with
   `tests/emurumble_t.js` (9: a made-up PlayStation program that drives the DualShock's motors); either may be merged first. Tests: `emurumble165_t.js` 32/32 in `emu-check.yml`. Both halves merged 2027-01-02 (#1730, the Library's #487).
6. **Make a stick on a 1.8 GB stick, from an installed Rudolf OS** (track S). From the downloaded image it fits; from an installed
   system it can be refused, before anything is erased, with the size needed. A fresh Claude session reviews it (the rescue stick).
7. **Sound worse on Native than on the Chromium desktop, in Rudolf OS's own programs** (the owner, 2026-12-23). Not found yet.
   Measured: the sound itself is the same in both; WebKit fell to about 54 pictures a second where Chromium held 60, and Emu keeps
   only 40 ms of sound ahead, so gaps from late pictures are the likeliest cause. Needs which program, what it sounds like, and one
   look at the ThinkPad while it happens.
   2026-12-24 (task FC-S): the likeliest cause found and mended in 1.6.4: all sound made with Web Audio was broken about 210 times
   a second by the sound mixer's plug-in on Native (`iso/systools/gstinter.py`; Emu's kind of sound: 2,533 breaks in 5 s, now 2).
   Two smaller things of the same mixer are left, measured with the beta's own WebKit: it adds about 240 ms of delay (343 ms from a
   page's start of a sound to the output, 106 ms without the mixer), which a player can notice; and a media file at 44,100 Hz loses
   its first 0.05 to 0.15 s and now and then two samples. Both are the plug-in's own buffering (`interaudiosrc`), not touched in 1.6.4.
   2026-12-25 (task FC-S): **the test tones' crackle in Chromium mode (F5's other half) is not found.** The beta in QEMU with an
   emulated HD Audio chip and PulseAudio on its timers, as on the ThinkPad, played them clean at the chip in every trial, idle and with
   4 and 16 busy programs on two processors, with the echo canceller too. A reading on the ThinkPad decides (the script is in the
   handoff, 2026-12-25). Small, left from F7: after Task Manager's Restart sound the server has no realtime priority until the next start,
   because `rudolf-rootd`'s sound helper has no CAP_SYS_RESOURCE; a way that gives the helper no new right is wanted.
8. **Checks that fail on GitHub now and then, cause not known**: the transfers' `native-share` 8 and
   `native-drives`; `lsrace164_t.js` 5 and 6 (it may be a real save lost between two windows: looked at first). (Found on 2026-12-24 and
   mended in 1.6.4: "reading 'id'" of nothing, `zipnames163_t.js` 16 and `dl155_t.js` 16: `signoutreq164_t.js`;
   and `side164_t.js` 8, 9 and 14: a redraw wiped the words just typed in the search box, its 9b.)
   **`lsrace164_t.js` 5 and 6: found and mended (2026-12-25, task A2, branch fx165-a2-lsrace).** Not a save lost by Rudolf OS:
   rudolfd's lsync_merge reads, joins and writes the copy under its flock (`host/lsyncget163_t.sh` 7: 8 sends at once, 6 rounds, all
   kept; without the flock it fails). The test's stand-in, `same_rd.py`, joined a window's keys into the copy read when the request
   came in, outside any lock, and every save wrote one shared temporary file: two windows saving at once kept one window's 25 keys
   (run 51003820483), and a third, older save could drop both (the other four failed runs: 0 of 50, then the sign-in's keys rewritten
   by a window that had taken a copy without them, so their marks never cleared, case 6). Provoked: a 0.4 s wait between reading and
   writing gives "25" every time; `lsrd165_t.py` loses 75 to 150 of 200 keys against the old stand-in, none now. Mended in the stand-in
   (one lock, read again inside it, a temporary file for each writer); the test's own "copy ahead" goes through it too, and its case
   5 runs three rounds with the saves made to overlap. **The same mistake as #1529 (a window saving its whole older copy) was looked
   for in every list the pages keep** and mended where something could be lost on Native: the system settings (bd95sys: two-step
   sign-in for whom, the guest account, the lock screen, the screen saver), Messages (a message copied in from the modem, then deleted
   there, could be dropped), the apps reopened at sign-in (every app's window saved its one app over the desktop's list every 20 s):
   `shell2/listskept165_t.js`, 10/10 (3/10 before). Looked at and safe (read again just before each change, or written by one window,
   or kept by the native shell): recent files, favourites, pins, permissions and their log, the notifications' list (#1529), desktop
   icons' places (the shell keeps its own, desktop/cells), workspaces (the shell's on Native), the settings (oaSetTake since 1.6.0),
   alarms, calendar, contacts (each read again, or one window's), the clipboard's history (in memory only, never saved: on Native
   each window has its own, a difference from Chromium mode, not a loss), the Linux apps' list and Emu's library (caches, rebuilt), keyboard
   layouts, Oracle's lists (Chromium's own storage). Left for another day: the page's in-memory home (`homeSave`, the whole home
   written to the page's database) is per window too, but on the real system an account's files are on the disk, file by file.
   **The full sweep of 2026-12-24** (main 3c42704c: 175 green, 12 red), read 2026-12-25. Mended then: the Confinement check's case 1 and
   the firmware list's case 4 (both tests behind the code, nothing wrong in Rudolf OS). Red for weeks, the rig's or the runner's: the
   Linux apps' file dialogs (Electron is not downloaded), Native areas in QEMU (6 to 9d, 99.99 % against a picture that cannot be
   right), the Computer check in QEMU (its window gone after sleep, N10: look at it first of these), the NVIDIA check's case 4 (no
   notification when the driver goes back to the open one), the Native Vivobook check's times and window sizes. Red on GitHub and
   passing in a cloud session: Starport GE's start (27/27 twice), Phone screen without Linux (3/3 alone).
   **Real differences of Native's looks, the same numbers in both places, to be mended in Native** (Freebuff's since 2026-12-26, branch
   fb165-menus; the notification centre's row is not in it: it waits for the owner): a blue outline around the taskbar's,
   the clock's and the widgets' menus (tbm-bar, tbm-clock, widget-picker: 3.8 to 5.5 %) — **menus: built (branch fb165-menus, PR 1564).**
   Native drew a focus ring that the page's `.cmenu{outline:none}` never draws; removed, and same_t now checks the keyboard's
   selected row (tbm-bar-kbd 0.05 %). tbm-bar 3.80 % to 0.04 %, tbm-bar-win 3.83 % to 0.06 %, tbm-clock 5.60 % to 0.35 %,
   widget-picker 5.86 % to 1.65 %, desk-menu 3.17 % to 0.68 %; every other tbm- case as on main (tbm-start 1.29 %, tbm-pin-notepad
   0.07 %, tbm-pin-browser 0.33 %, tbm-vol 0.43 %, tbm-net 0.58 %, tbm-win 0.32 %). Not done here: the notification centre's top row
   ("Clear all" goes to two lines in Chromium mode and not in Native: 13 to 17 %; the wrapped button is Chromium mode's own roughness,
   for the owner to decide); the web pages of native Settings (2 to 3.5 %).
   **Settings' web page (Oracle): mended in the page, not in Native** (2026-12-26). "Try real tabs again" was always drawn in Chromium mode by a fault of
   the page's own style; the owner: "it should show only when real tabs have failed", as Native had it. An exception to "Chromium is never
   changed", at the owner's word. `sishy165_t.js`.
   **Left, found in the review of PR 1564:** with High contrast on, Chromium mode's menus have a 2 px white border and a 3 px yellow focus ring
   (styles25.css `html.hc`), Native's a thin border and no ring (before: the same thin border and the blue ring; tbm-bar and tbm-clock with
   `cb: 'contrast'` differ by 12 to 17 %, 13 to 20 % before). **Built (branch fb165-native-looks):** `rudolf-native.c` draws the 2 px white
   border and 3 px yellow ring at 2 px offset; same_t's new HC cases pass (tbm-bar-hc 0.02 %, tbm-clock-hc 0.07 %, desk-menu-hc 0.06 %,
   desk-menu-hc-dark 0.16 %; main 12.14, 14.50, 9.69, 13.58 %), with `pxdiff.py` applying the screen gamma's contrast to the Xvfb Native
   picture (the display's gamma is not in Xvfb screenshots). Settings' wide/monospaced writing fits and wraps as Chromium's: mono14 0.134–1.632 % on
   Update and recovery, Network, Web and User Settings and 0.106–0.153 % on Mobile network's top, mid2, mid3 and end (main 2.114–5.017 %),
   mono13 0.108–0.251 % on Update and recovery and User Settings (main 2.691, 2.34 %), wide 20 px About 1.521 % and Mouse and touchpad
   0.353 % (main 2.322, 4.258 %); a new CI step runs those pages. Default light and dark Network keep 23 px entries (light 0.138–0.466 %,
   dark 0.273–0.822 %). Left: Storage's mid-scroll shots at mono14 (3.7 %, page-height drift above Drives), the horizontal scrollbar
   Chromium draws on Display's and System health's last shot (3.4 %), Mobile network's mid shot at mono13/mono14 (2.7 %), and the 20 px
   wide font's other pages (Update and recovery, Network and others, 2–5 %, mostly baseline drift).
   `oracle-native-check` was green with its case 6b failing: a gate since #1513.
9. **The owner's checks on real computers that 1.6.4 has not had**: 1.6.4's Stage B list as it stands, above all
   `docs/dualboot-hardware-test.md`, the encrypted install, and a real security key. A fault found in 1.6.4 stable is fixed first,
   as an update of 1.6.4, before any item here.

10. **Found while mending "0 file(s), 0 B" (task FC-D, 2026-12-24), from reading the code, not yet shown on a computer:**
    - **A backup lacks most files of a large home.** "Back up everything" holds what the page has loaded: the first 400 small files and
      those opened since. Every other file is only named in it (since 1.6.3), and files over 1.5 MB never were in it. 1.6.4 says how
      many are missing when the backup is made; the backup should hold them (read from the disk, written in pieces), and the page's "A
      backup contains every account's files" should be true.
    - **A folder of over 200,000 files put in the Trash comes back cut short**: the Trash's record is made from one listing, which stops
      there. The files past it stay in `.Trash`, whose clean-up then moves them to "Recovered automatically" for 7 days.
    - **A folder that holds only hidden files looks empty**, opened or not (names with a dot in front are left out everywhere).
    - **What another program changes past the first 200,000 entries of a home is not seen** until the next sign-in, in a folder already opened
      (the 15 s re-read, and the live updates that use it, read one listing of the whole home). Item 2's 7(c) mends it. (FC-D, 2026-12-25.)
    - **The antivirus' "Scan now"** counts only the files the page knows of; it does not say that folders not opened yet are left out.
11. **The development link's banner and full screen** (F4 of the functions check, 2026-12-24; the maximised windows' part is in 1.6.4). In
   Chromium mode a full-screen window from outside the page (a Linux app, a game, the encrypted Oracle), the sign-in browser window
   and a website made full screen in Oracle still cover the banner; on Native the banner stays in front, over the top 24 px of a
   full-screen window. Wanted: full screen starts below it, End now always in reach. It needs `web/strut` (rudolfd) and
   `rudolf-display` to know the banner's height, the shell's own full screen (iso/shell/shell.js: a border above the tab and the banner in
   the top layer) and `place()` in rudolf-native.c: four programs, too much for the last days before 1.6.4 stable.
12. **On Native, a maximised Oracle loses 4 px of its page at each side** (found on 2026-12-24, small; Freebuff's since 2026-12-26, branch
   fb165-oramax): Chromium draws no edge of its own
   when maximised, and `oracle_client` cuts its 4 px all the same. As `rudolf-display` does it since 1.6.4: no edge cut then.
   **Built (2026-12-26, Freebuff, branch `fb165-oramax`; waits on the owner's merge).** `oracle_cut()` in `iso/sys/rudolf-native.c`
   cuts no edge while the window is maximised (Chromium's 4 px edges are page then) and the 4 px again when restored; the 28 px band
   above stays in both, as `xf_cut` does in `rudolf-display.c`. Also (`wm_fullscreen`), a window restored after leaving full screen
   from maximised now goes back to its old size, not the screen's. Test: `oracle_native_t.sh` 3l (maximised page 1274x718, was
   1282x726; restored 860x555 both).

13. **The seconds before the kernel, measured** (task FC-W of the functions check; 2026-12-25). The ThinkPad (T14 Gen 1, Secure Boot,
   r2026122414) took 37 s before the kernel from fully off and 26 s after a restart. **Nothing in the start-up was changed: each choice
   below is the owner's.** The answer: **Rudolf OS's own part is under 5 s (4.3 s measured, 4.7 s with a TPM), and
   4 s of it is the boot menu waiting for a key.** The files are the same after a restart, so the 11 s between the two starts are the computer's own; so are, by these measures, some 20 s
   of the 26. That last figure is worked out from QEMU, not yet read on the ThinkPad (the script for it is in HANDOFF.md, 2026-12-25).

   **How it was measured:** r2026122414's own boot image, as released, in QEMU with OVMF and Secure Boot on (Rudolf OS's public certificate
   enrolled; without it the start is refused, so the checks do run), KVM on GitHub's runner (an AMD EPYC), 3 starts of each, equal to
   0.02 s in the steps below; every read of the drive written down. (Branch `fc164-watch-diag`, not for main: `diag/start_reads.py`, run
   51770049452.) Not measured: a real firmware's own drive and USB code, which can be slower, and a real TPM chip.

   | Step, in order | Reads | NVMe | USB, 40 MB/s | USB, 20 MB/s | USB, 10 MB/s |
   |---|---|---|---|---|---|
   | shim read and checked, the menu read and checked | 1.1 MB | 0.05 s | 0.05 s | 0.05 s | 0.06 s |
   | **the menu waits** (`timeout 4` in `loader.conf`) | 0.1 MB | **4.03 s** | 4.03 s | 4.03 s | 4.03 s |
   | `rudolf.efi` read, once | 13.5 MB | 0.003 s | 0.23 s | 0.57 s | 1.24 s |
   | its signature checked (0.15 s), handed over, unpacked (0.04 s) | none | 0.25 s | 0.26 s | 0.26 s | 0.26 s |
   | **together** | 14.8 MB | **4.3 s** | 4.6 s | 4.9 s | 5.6 s |

   (The USB and slow-drive starts were made with the menu's wait at 0; the wait is the same clock on all.) A SATA drive held to 100 or
   500 MB/s was within 0.1 s of NVMe. With a TPM (an emulated one) 0.4 s more: the firmware measures the 13.5 MB file as well. If the
   ThinkPad's processor takes twice as long as the runner's for the check and the unpacking, that is 0.25 s more. `recovery.efi` is not
   read at a normal start, only its first 64 KB.

   **What could be saved:**

   | Choice | Saves, each start | Risk | Test |
   |---|---|---|---|
   | **a. Nothing to build:** Settings › Update and recovery › Boot menu › Wait before starting: 2 seconds | 2.0 s | less time to choose Recovery mode; the space bar still stops the clock | there today; measured here: a wait of 2.03 s |
   | **b. Settings also offers 1 second and "No wait (hold the space bar for the menu)"**: only the two lists (`boot30.js`, `settings_upd.c`); rudolfd takes 0 to 10 already | 3.0 s or 3.9 s | with no wait the menu, and so Recovery mode, comes only with a key held down; a firmware that wakes a USB keyboard late may miss it. So: never the default, and the words say it | in QEMU with Secure Boot: 1.03 s and 0.10 s, and the space bar held showed the menu. Needed: the same on the ThinkPad, the Vivobook and the Dell, each with a USB keyboard as well |
   | **c. The disc's own wait 2 s instead of 4** (`loader.conf`; also INSTALL.TXT, README.TXT and Settings' "As on the disc (4 seconds)") | 2.0 s for everyone | a boot file changes: new installations have it, installed drives only after "Replace the boot files"; first-time users have less time to read the menu | the release's image in QEMU, then a, on each computer |
   | d. The kernel packed with LZ4 | under 0.1 s on NVMe; **slower** from a USB stick | the file grows from 13.4 to about 19 MB, and two of them no longer fit the 30 MB start-up partition | worked out: not worth it |
   | e. A smaller kernel | 0.02 s per MB (0.07 s at 20 MB/s) | drivers missing | not worth it for the time |
   | f. Fewer checks | 0.15 s | Secure Boot weakened | **never** |

   **The firmware's part, which only its own settings change:** on a ThinkPad (F1) those worth a look are the start-up order (Rudolf OS
   first; a network start above it is waited for), Network Boot, and Boot Mode (Quick rather than Diagnostics). Not tried: the names are from
   Lenovo's usual menus, and one setting is changed at a time.

   **After an update with a new kernel** the start-up puts that update's start-up file in and restarts through the firmware once
   (1.6.3 Part 13, item 8): one more whole pass, about 26 s on the ThinkPad, that one time. The handover without the firmware
   would save it, and is what never arrived on the Dell: not to be brought back for this.

   **A small thing worth building, wherever the choice falls:** "Where the time went" shows firmware, boot loader and unpacking only when
   the firmware keeps a record (ACPI's FPDT). The boot menu always leaves its own (`LoaderTimeInitUSec`, `LoaderTimeMenuUSec`,
   `LoaderTimeExecUSec`: from power-on to the menu's program, to the menu shown, to `rudolf.efi` being started; seen in QEMU). Read in
   `rudolfd-boottime.inc` they would give the split on every UEFI computer, the menu's wait by itself. It only reads. Test: `boottime61_t.sh`
   with those three files made by the test, wrong and missing ones too.

   **Proposed order:** a today, on the owner's own computers; the ThinkPad's reading; then b with the split shown; c only if the owner wants
   it for everyone.

Not left open: track Q (Quake Engine) said it was finished on 2026-12-24; its checklist is in item 9's list.
14. **A text message sent once, and never called "Not sent" when that is not known** (the owner, 2026-12-26: "Add it to Dasher and Text
   messages"; found by reading the code, not seen on a phone network). `modem sms-send` gives the modem 60 s and then answers "The message was
   not sent"; the Messages app marks it "Not sent" (`messages60.js` msgSend). The modem may have sent it all the same, so sending it again can
   send it twice, and the person pays twice where messages cost.
   - **A key for each message**, made by the app when Send is pressed and kept with it in the conversation, which is saved **before** the
     request (today only after). `mobile/sms/send` takes it (`key=`, letters and digits only) and keeps the last 200 keys with the
     modem's own number for the message, for the signed-in account alone, in memory of this start: the same key asked again is answered with
     that message's state and starts nothing. Without a key it answers as today.
   - **Three answers instead of two:** sent; not sent (the modem said no, or was never asked); **not known** (no answer in time, or the
     service went away meanwhile). For "not known" the modem is asked for the message's own state for two minutes (`msgSync` follows sent
     ones already): sent or delivered settles it; the modem's failure settles it too.
   - **Said plainly:** "This may have been sent", with Send again and Leave it. Only a message that is really not sent says "Not sent". A
     conversation left at "Sending…" by a restart is looked up the same way when Messages opens.
   - **Security:** the request keeps its token, peer check and checks of the number and text; a key says nothing of the message; no text or
     number in a log. `confinepure.py` and `winapi.py` brought up to date.
   - **Tests:** a stand-in `mmcli` that sends and answers late, sends and never answers, refuses, or dies; the same key twice, at the same
     time too; another account's key; the app closed while sending; the page on the three engines, the new words in all nine languages. A
     real modem: the owner's check.
   - **Who:** Claude (a request of rudolfd's); small, may go at any time.
   - **Built (task LF, 2027-01-02, branch lf165-smsonce); a real modem is the owner's check.** As above, and: `mmcli` itself gave up after 30 s, so
     "Not sent" came even sooner than the 60 s. The modem script now asks for up to 3 minutes in the background and notes the answer
     (`sms_mark`); while it asks, the message says "Sending…", and only then "This may have been sent". The states are files
     `RUN/sms-keys/ACCOUNT.KEY` (made by one asker alone, O_EXCL), and `GET mobile/sms/send?key=` looks one up without ever sending, so a key
     unknown after a restart is never sent by a question. An error counts as "no" only when it is ModemManager's own and not a time-out, a
     cancelling or an unknown one. Send again asks for the first one's state once more, and is a message with a key of its own. Chosen: a message that cannot be
     saved first is not sent. Found and mended on the way: Messages' two halves lay one below the other, the box to write in outside the window.
     Tests: `smsonce165_t.sh`, `smsonce165_steps.js` on the three engines, in "Text messages check".

### Part 17. SpreadsheetPro's missing functions (the owner, 2026-12-25: "Add the missing functions to the 1.6.5 plan")
SpreadsheetPro knows 167 function names (`desktop/spreng45.js`; 1,428 of 1,428 worked-out results in `spreng_ref_t.js`). Asked of the
engine itself on 2026-12-25, against Excel's list: what a home, a school or a small office uses is there, but for the ones below. The
rules of the engine stay: no `eval`, each function written with its one-line help, each result compared with Excel's rules in
`spreng_ref.py`. An item is a PR, in this order.

1. **Excel files with functions SpreadsheetPro lacks, and with newer ones it has. First, because it can spoil a file.** From reading
   `sprof45.js` (since proven, below):
   - The value Excel saved beside each formula is not read, so a cell whose function is missing shows `#NAME?`, and that error is what
     a save then writes in the file. Wanted: the saved value is kept and shown until something it depends on changes, the cell marked
     ("SpreadsheetPro does not have FILTER yet: this is the value the file came with"), the formula never lost.
   - Excel marks its newer functions in a file (`_xlfn.XLOOKUP`). The mark is taken off when opening and not put back when saving, so
     Excel may show `#NAME?` for `XLOOKUP`, `IFS`, `SWITCH`, `TEXTJOIN`, `CONCAT`, `MAXIFS`, `MINIFS` and others in a file saved here.
     Wanted: written back, for each function that needs it.
   - Test: `.xlsx` files made by the test with both kinds, opened, saved and opened again, their XML compared.
   - **Done 2026-12-25 (#1531, merged).** Both faults were proven first, with files made as
     Excel writes them (`iso/qt/shell2/sprof_xlsx.py`), and four more were found the same way: an array formula lost being one and could
     show a **wrong number** without an error; a name that is a number or a formula was saved broken (`'List'!0.08`); an error stored
     as a value became text; and a formula naming a table (`Tbl[Qty]`) could not be worked out and pointed at nothing once saved. All
     mended; `sprof_t.js` holds each, and LibreOffice reads the saved file as it reads the first. In Excel itself: not tried.
   - How: the file's value goes with the cell (`kp`, in `spreng45.js`; in `.RSHEET` too) and is shown while a number made from what the
     formula reads is unchanged, so undo brings it back. After a change: `#NAME?` (`#VALUE!` for an array formula), never an old value.
     The cells an array filled are the formula's: changed together or not at all. Item 3 replaces this for what it can work out.
   - **1b, what an `.xlsx` holds besides its cells. Done 2026-12-25 (#1541, merged).** Proven first with
     made-up files (`iso/qt/shell2/sprofk_xlsx.py`). Kept now, read and written (`desktop/spxl65.js`): filters, comments, data validation,
     conditional formatting of the kinds SpreadsheetPro has, page setup, headers and footers, hidden sheets, links to other workbooks. Found on
     opening and asked about before the file is saved over: the rest. Formatting alone (turned text, coloured borders) is said on
     opening and never asked about. `sprofk_t.js`: openpyxl and LibreOffice read the saved file as they read the first. In Excel: not tried.
   - Found on the way, a wrong number without a word: a row put into Sheet2 moved only the first end of `Sheet2!A1:A9`. Mended in the engine.
   - **1c, charts in `.xlsx`, both ways. Done 2026-12-26 (#1548, merged).** The 7 kinds SpreadsheetPro
     has are read and written (`desktop/spxc65.js`). A chart from a file keeps the file's own XML until it is changed in its window, so
     what is not drawn here (stacking, trend lines, a second scale, radar and other kinds) stays in the file. `sprofc_t.js`: made-up files
     (`iso/qt/shell2/sprofc_xlsx.py`), compared part by part and by LibreOffice, which draws the saved file as it draws the first. In Excel:
     not tried. Not kept: a chart on a sheet of its own (a "chart sheet"), Excel 2016's newer kinds (waterfall, treemap and the like), charts grouped
     with shapes, pictures in a chart; each is asked about before a save. Drawing stacked charts as stacked: not built.
   - **Found on the way, mended with item 2:** with the first or last row of a range taken out, `=SUM(A1:A9)` became `=SUM(A1:#REF!)`; Excel
     makes it `=SUM(A1:A8)`.
   - **Left after item 1**, each asked about before a save: pivot tables, pictures (tables: kept since Part 25, item 9),
     protection, page breaks, sparklines, macros, rules with a formula or icons, rows after 100,000 and columns after ZZ. Unmentioned to the
     person: the file's author and title (SpreadsheetPro's own are written).
2. **`SUBTOTAL` and `AGGREGATE`**, rows hidden by a filter left out, as Excel does; AutoSum in a filtered list writes `SUBTOTAL`.
   With them the small ones people meet: `LOOKUP`, `XMATCH`, `HYPERLINK` (a click opens it in Oracle, after the page's own
   check of links), `TRANSPOSE` (needs item 3's spill to fill more than one cell), `ISNONTEXT`, `ISFORMULA`, `FORMULATEXT`, `TIMEVALUE`,
   `YEARFRAC`, `DAYS360`, `ISOWEEKNUM`, `NUMBERVALUE`, `UNICHAR`, `UNICODE`, `RANK.AVG`, `NETWORKDAYS.INTL`, `WORKDAY.INTL`.
   - **2a. Done 2026-12-26 (#1574, merged):** all of them but `HYPERLINK` (2b) and `TRANSPOSE` (item 3). `spreng_ref.py` has
     1,887 new results, worked out in Python; `spreng_lo.py` puts them to LibreOffice as the second reader. The window's part: `sprofs_t.js`.
   - How the totals follow the filter: the page works everything out, looks at which rows each filter hides (`spRecalc`, `spxl65.js`), and if that changed
     has only `SUBTOTAL`, `AGGREGATE` and what uses them worked out again. A row of totals inside the filter's block is never hidden, sorted or offered as a value.
     `AGGREGATE` has no option for the filter alone (Microsoft's page): 1, 3, 5 and 7 leave out both kinds of hidden rows, the others neither.
   - **Found on the way, wrong numbers without a word, in 1.6.4 stable too; mended:** `=SUMPRODUCT((A1:A3="x")*B1:B3)` took the formula's own row alone; `MATCH` and
     `VLOOKUP` of a sorted list with empty cells after it gave the last empty one; a column put in before `SUM(B:B)` left it on the wrong column (as did copying it), and left a filter's choice on the
     wrong column; `COUNTIF` with a star counted numbers and empty cells. Also `ISNUMBER(SEARCH(…))` gave an error for FALSE,
     `WEEKNUM`'s second value was not looked at, 30 February was a date, and `WORKDAY`, `FACT` and a text with many stars could hang the window.
   - `SUMPRODUCT`, `AGGREGATE` and `LOOKUP` now work through lists value by value (`AM`, `LIFT`, `each` in `spreng45.js`), with a limit on the work of one formula (`#NUM!` past it: about
     two lists of 5,000 compared with each other). **Every other function still takes one value of a list there: item 3 makes this the rule for all.**
   - **2b, `HYPERLINK` and the links in cells. Done 2026-12-27 (#1587, merged).** A link is part of its cell (`ln`, `desktop/spxh65.js`; in
     `.RSHEET` too), so it goes along when the cell is copied, filled, sorted or moved; `HYPERLINK`'s address is set on the cell by the engine (`hl`) and nothing is opened before a click.
     The click is on the text, as in Excel; beside it the cell is only selected. Ctrl+K makes, changes and removes one. `sprofh_t.js`; in Excel, on Native and Lite: not tried.
   - Not as Excel: a link to a place follows rows, columns and sheet names (Excel leaves it behind); the address is always shown, also under a ScreenTip; an address made by a formula from
     other cells is asked about once for each site; programs are never started. Not built: an address typed into a cell becoming a link by itself, and making a link to a file (one in a file is kept and opens).
   - **Item 2 is finished with this, but for `TRANSPOSE` (item 3). Next: item 3**, its design first.
3. **Results that fill several cells ("spill")**, which the next functions need: a formula's result laid out from its cell on, `#SPILL!`
   when something is in the way, `A1#` for the whole of it, the filled cells shown but not typed over, kept through sorting,
   inserting rows, undo, copying, printing, charts, `.RSHEET` and `.xlsx`. This is the large one. Then **`FILTER`, `SORT`, `SORTBY`,
   `UNIQUE`, `SEQUENCE`, `RANDARRAY`**.
   - **The design (2026-12-27).** *Working out:* a formula is first worked out as before, one value at a time; where one value is wanted and a list is
     there, it is marked and worked out as lists from then on, so a formula without lists costs what it did. *Storage:* the formula's cell has a record
     of the block it fills; the other cells hold a value and point to that record. They are made and taken away by the engine alone (`layOut`, `gather`
     in `spreng45.js`), keep their own look, and are ordinary cells to all that reads: charts, printing, CSV, filters, the line of totals.
     *Order:* a filled cell that is read has its formula worked out first; when a block covers other cells than before, what reads those is
     worked out again until nothing moves; a result that depends on the cells it fills is `#CIRCULAR!`. *Something in the way* (a value, a formula, merged cells, another
     block, the edge of the sheet): `#SPILL!`, nothing covered, tried again when the block changes. *Undo* keeps nothing of them: they follow from the formulas.
     *Rows put in, taken out:* the formula moves, its block is laid out anew. *Sorting:* a column one formula fills stays and follows; a column that
     holds other things too is not sorted, with a word why. *Copying:* with its formula, the formula alone goes; without it, the values. *Files:* `.RSHEET` holds the
     formula and the filled cells' look; `.xlsx` holds what Excel stores (its array formula with the block and its mark, the values, `_xlfn.ANCHORARRAY` for `A1#`,
     `_xlfn.SINGLE` for `@`).
   - **Formulas from before** (every `.RSHEET` until now, and what an `.xlsx` does not mark as working through lists) took one value of a list. They are given
     `@` at that place on opening, as Excel does, and so keep their value: `=@A1:A9*2`.
   - **Done 2026-12-27 (#1620, merged).** The seven functions with `TRANSPOSE`; every function that wants one value works
     through a list given in its place (`LIFT`), in any formula; an array formula entered in Excel with Ctrl+Shift+Enter is worked out here too, over the cells
     it was entered in. A list of allowed values can be `=$D$2#`. 192 names; `spreng_ref.py` has 710 new results, LibreOffice gives the same for those it can work out;
     `spreng_t.js`, `sprofa_t.js`. In Excel itself, on Native and Lite: not tried.
   - Not as Excel: a filled cell is not typed or pasted over (Excel lets it, and shows `#SPILL!`); a whole column (`=A:A*2`) fills the used rows alone; at most 500,000 cells for
     one formula; `N` and `T` of a list are `#VALUE!`. A plain `FILTER` or `SORT` in a file that does not mark it fills its cells (Excel shows its first value).
4. **`LET` and `LAMBDA`**, with `MAP`, `REDUCE`, `SCAN`, `BYROW`, `BYCOL` and `MAKEARRAY`; a limit on steps and depth, so a formula cannot hang
   the window.
   - **Done 2026-12-28 (#1634, merged with #1636).** All of them, and `ISOMITTED`, which goes with `LAMBDA`'s names in brackets. 201 names.
   - How: the parser tells the names apart (`loc`, `bind`, `call`), so a name is never taken for a cell or a function. A name's value is whatever the formula gives, a range stays a range
     (`ROWS`, `COUNTIF` and `SUBTOTAL` work on it), and an error is one only where it is used. Such a formula is worked out as lists from the start. A step costs what its formula is long, with the limit
     there was for one formula (`#NUM!`); calls go 400 deep; a text is at most 32,767 characters inside them.
   - A function of the workbook's own is a name (Tools, Names) that stands for a `LAMBDA`; it may call itself. A function of Excel's keeps its name: `LET(sum,SUM(A1:A3),SUM(sum,1))`, unless `LET` gives it to a `LAMBDA`.
   - The rules are from Microsoft's page for each function; without a start, `SCAN` begins with the first value as `REDUCE` does (Microsoft says it of `REDUCE` alone; exceljet.net says 0, which differs only where the step is no sum).
     The second reader here (LibreOffice 24.2) has none of these functions: the 682 new results are Python's, and the files are compared with ones XlsxWriter makes. In Excel itself, on Native and Lite: not tried.
   - **Found on the way, in 1.6.4 stable too; mended:** a column where each row reads the one below it showed `#VALUE!` once it was between 1,000 and 3,000 rows long; and, a wrong number without a word, a named range went on reading its old cells after a row was put in (`=SUM(QTY)`), until the file was opened again.
   - Not as Excel: `c` and `r` may be names in `LET` too (Excel allows them in `LAMBDA` alone); `A1:x`, a range that ends at a name, is not read; about 600,000 steps for one formula.
5. **Lists taken apart and put together:** `TEXTSPLIT`, `TEXTBEFORE`, `TEXTAFTER`, `VSTACK`, `HSTACK`, `TAKE`, `DROP`, `CHOOSECOLS`, `CHOOSEROWS`, `TOCOL`,
   `TOROW`, `WRAPROWS`, `WRAPCOLS`, `EXPAND`.
   - **Done 2026-12-28 (#1643, merged).** All fourteen; 215 names. The rules are from Microsoft's page for each function, its examples among the 2,552 new
     results of `spreng_ref.py`; exceljet.net's where Microsoft says nothing (`TAKE` of more rows than there are; `TOCOL` with nothing left). `sprofp_t.js`: the window, `.RSHEET`, `.xlsx` both ways.
     LibreOffice 24.2 has none of them, so there is no second reader for the values. In Excel itself, on Native and Lite: not tried.
   - Where the sources differ or say nothing: `DROP(list,0)` is the whole list (Microsoft's page says `#CALC!`, as for `TAKE`; `DROP(list,0,1)` is how a column is dropped); `TEXTBEFORE` of an empty
     text is empty (Microsoft; exceljet says `#VALUE!`), `TEXTAFTER` the same; of two marks at one place the longer is meant; `TEXTSPLIT` with nothing left is `#CALC!`, with an empty mark `#VALUE!`; counted from the
     end, "to the end" means the text's beginning.
   - Found on the way, not changed: `=Z9` of an empty cell shows nothing here and is 0 in Excel, so `AVERAGE` and `COUNT` of such cells
     differ from Excel's (sums do not); in 1.6.4 stable too. Mending it shows a 0 in every sheet that has such cells: the owner's choice.
6. **Trends and statistics:** `FORECAST` (`.LINEAR`), `TREND`, `GROWTH`, `LINEST`, `LOGEST`, `SLOPE`, `INTERCEPT`, `RSQ`, `STEYX`, `PEARSON`, `COVARIANCE.P/.S`,
   `FREQUENCY`, `MODE.MULT`, `GEOMEAN`, `HARMEAN`, `TRIMMEAN`, `AVEDEV`, `DEVSQ`, `SKEW`, `KURT`, `STANDARDIZE`, `PERCENTRANK`, `PERCENTILE.EXC`, `QUARTILE.EXC`,
   `STDEVA`, `VARA`; the distributions and tests (`NORM.*`, `T.*`, `BINOM.DIST`, `POISSON.DIST`, `EXPON.DIST`, `CHISQ.TEST`, `F.TEST`, `Z.TEST`,
   `CONFIDENCE.NORM`) with their older names.
   - **Done 2026-12-29 (#1654, in `main` with #1657).** All of them with their older names, and five that go with them (`COVAR`, `SKEW.P`, `STDEVPA`, `VARPA`, `CONFIDENCE.T`): 281 names.
     `spreng_ref.py` has 3,025 new results: straight lines and moments in exact fractions, distributions and tests by scipy, Microsoft's examples among them. LibreOffice agrees but where `spreng_lo.py` says why.
     `sprofr_t.js`: the window, `.RSHEET`, `.xlsx` both ways. In Excel itself, on Native and Lite: not tried.
   - How: `LINEST` and those with it work by columns at right angles (`fit`), so close columns such as x, x² and x³ keep their digits; a column that says nothing new is 0, as in Excel. The chances go by
     Loader's and Didonato and Morris's ways (`bin`, `pois`, `gam`, `beta`). `LINEST`, `LOGEST`, `TREND`, `GROWTH`, `FREQUENCY`
     and `MODE.MULT` are lists Excel always had, so a file need not mark them (`OLDL`).
   - **Mended with it, in 1.6.4 stable too:** `MODE` of a list with several most common values gave the one that got there first, Excel gives the one that stands first; `CORREL` passed over a cell with an error, and took columns
     of unequal length used for unequal; `AVERAGEA`, `MINA` and `MAXA` passed over an empty text (`=""`), which counts as 0, and over texts in a list written in the formula.
   - Not as Excel, or not known: Microsoft's pages for about half of the functions could not be read on the day (`spreng_ref.py` names those that were), so the errors of the others are from general knowledge of Excel; which of two columns that say the same becomes 0 is not
     documented (here the later one); a line that fits exactly has `#NUM!` for F; `POISSON.DIST` with a mean above about 200 million is `#NUM!`. Not built, in no item: `CHISQ.DIST`, `F.DIST`, `GAMMA`, `BETA`, `WEIBULL`, `LOGNORM`, `HYPGEOM`,
     `NEGBINOM` and the inverses of `BINOM`, `CHISQ` and `F`; the owner may add them to item 8.
7. **Money:** `IPMT`, `PPMT`, `CUMIPMT`, `CUMPRINC`, `XNPV`, `XIRR`, `MIRR`, `EFFECT`, `NOMINAL`, `RRI`, `PDURATION`, `DB`, `DDB`, `SYD`, `VDB`, `DOLLARDE`.
   - **Done 2026-12-29 (#1662, merged).** All of them, and `DOLLARFR`, which undoes `DOLLARDE`: 298 names. `spreng_ref.py` has 2,116 new results: loans paid off month by month and depreciation taken
     year by year in exact fractions, rates found by halving with 60 digits, Microsoft's examples among them. LibreOffice agrees but where `spreng_lo.py` says why. `sprofm_t.js`: the window, `.RSHEET`, `.xlsx` both ways. In Excel itself, on Native and Lite: not tried.
   - **Mended with it, in 1.6.4 stable too, wrong numbers without a word:** `IRR` and `RATE` could give a rate below -100 % (`=IRR({-70000,12000,15000})`: -138.5 % for -44.4 %; `=RATE(12,-1000,1000)`: -191.5 % for 100.0 %), and `IRR` gave `#NUM!`
     for a large loss and 10 % for zeros alone. How: Newton's way from the guess as before; where that fails, the nearest place where the sign changes (`rateOf`).
   - Not as Excel, or not known: `XNPV` takes a rate below 0, where Excel is said to give `#NUM!` (mrexcel.com; Microsoft's page says nothing); `IRR` finds rates for which Excel wants a guess; Excel's `XIRR` can show 0 (2.98E-09) where it fails, not copied; a row
     without payment and date is passed over by both. Microsoft's pages give no errors for `DB`, `DDB`, `SYD` and `VDB`, and `IPMT`'s could not be read: which error those give is from general knowledge. Not built, in no item: `ISPMT`, `FVSCHEDULE` and those for bonds
     (`PRICE`, `YIELD`, `ACCRINT`, `DURATION`, the `COUP` and `TBILL` ones, `AMORLINC`); the owner may add them to item 8.
8. **The rest, small:** `SINH`, `COSH`, `TANH` and their inverses, `SEC`, `CSC`, `COT`; `COMBIN`, `COMBINA`, `PERMUT`, `FACTDOUBLE`, `MULTINOMIAL`, `SERIESSUM`,
   `SQRTPI`, `SUMX2MY2`, `SUMX2PY2`, `SUMXMY2`, `CEILING.PRECISE`, `ISO.CEILING`; `MMULT`, `MINVERSE`, `MDETERM`, `MUNIT`; `CONVERT`, `BASE`, `DECIMAL`,
   `BIN2DEC`, `DEC2BIN`, `HEX2DEC`, `DEC2HEX`, `BITAND`, `BITOR`, `ROMAN`, `ARABIC`, `ERF`, `ENCODEURL`; `SHEET`, `SHEETS`, `AREAS`, `ISREF`, `CELL`, `INFO`; the
   database ones (`DSUM`, `DAVERAGE`, `DCOUNT`, `DCOUNTA`, `DGET`, `DMAX`, `DMIN`, `DPRODUCT`, `DSTDEV`, `DVAR`).
   - **8a. Done 2026-12-30 (#1669, merged):** all up to `ENCODEURL`, and what goes with them (`SECH`, `CSCH`, `COTH`, `ACOT`, `ACOTH`, `PERMUTATIONA`, `FLOOR.PRECISE`, `BITXOR`, the shifts, the octal ones,
     `ERFC`): 357 names. `spreng_ref.py` has 5,944 new results, `spreng_lo.py` puts them to LibreOffice and says where it differs. `sprofn_t.js`: the window, `.RSHEET`, `.xlsx` both ways. In Excel itself, on Native and Lite: not tried.
   - **Mended with it, in 1.6.4 stable too, wrong numbers without a word:** `CEILING`, `FLOOR`, `ROUNDUP`, `ROUNDDOWN` and `TRUNC` could be one step off for a number that needed no rounding
     (`=FLOOR(1005.56,0.01)`: 1005.55; `=ROUNDUP(262260.71,2)`: 262260.72), `ROUND` for a large one that ends in 5; `CEILING.MATH` and `FLOOR.MATH` did not look at their third value.
   - How: a matrix without an inverse is told by what rounding leaves (`solve`), so `MDETERM({1,2,3;4,5,6;7,8,9})` is 0 (Excel is known to show a number near 0 for such). `CONVERT`'s units come from what defines each and its results have 15 digits.
   - Not as Excel, or not known: the pages for `ISO.CEILING`, `MULTINOMIAL`, `SERIESSUM`, `SQRTPI`, `ROMAN`, `PERMUTATIONA`, `SINH`, `TANH`, `ERFC`, `ENCODEURL` and half of the number systems could not be read, so their errors are from general knowledge.
     `CONVERT`: Excel's own numbers for a few units (the electron volt, the atomic mass unit, mm of mercury) may differ in the last digits, and Microsoft's page shows 22.71741274 l for 6 gallons, where a US gallon of 231 cubic inches gives 22.71247070;
     which units take a prefix is as in LibreOffice. `COMBINA` with more chosen than there are is `#NUM!` (Microsoft's page). `ARABIC` takes any row of the seven letters.
   - **8b. Done 2026-12-30 (#1676, merged):** `SHEET`, `SHEETS`, `AREAS`, `ISREF`, `CELL`, `INFO`, the ten database ones and `DSTDEVP`, `DVARP`: 375 names. `spreng_ref.py` has 1,094 new results; LibreOffice
     agrees but where `spreng_lo.py` says why (it is given `App*` where Excel reads `App`). `sprofd_t.js`: the window, `.RSHEET`, `.xlsx` both ways. In Excel itself, on Native and Lite: not tried.
   - **Mended with it, in 1.6.4 stable too, wrong numbers without a word:** a condition with a date, a time, a percentage, a dollar sign or a comma in its number was taken for a text (`critNum` now reads it), so `=COUNTIF(A2:A50,">1/31/2024")`, `">10%"` and
     `">1,000"` gave 0; in `SUMIFS`, `AVERAGEIF`, `MAXIFS` and the others too.
   - How: `dbRead`. A condition that is a formula is written for the first record; its references without `$` move down with the records (`dbShift`) and what has none is worked out once. Its cells may lie outside what the call names, so such a call is worked out at every change.
     What only the window knows (the file's name and folder, the first cell in view) comes from `book.host`; a save under another name works `CELL` and `INFO` out again before the file is written. Several areas in a bracket are `{t:'union'}`; where a function does not take
     them (`LARGE`, `INDEX` with an area), a file's own value is kept as before.
   - Not as Excel, or not known: a condition under a heading the list does not have is `#VALUE!` (as in LibreOffice; what Excel gives is on no page read); `<>Dav` means the whole text; a formula that gives an empty text is no condition; an empty text in a list is not an empty cell.
     `CELL` without a cell is the formula's own, where Excel takes the one selected; `"protect"` is always 1, since cells have no lock here; `"width"` fills two cells (Microsoft), and stays one value in a file from before. `INFO("release")` is 16.0, the Excel whose functions these are, `"system"` LINUX as in
     LibreOffice. References across sheets (`Sheet1:Sheet3!A1`) and where two ranges meet (`B2:D4 B2`) are not read, as before. Microsoft's table of formats could not be read whole: some of its codes are from general knowledge.
   - **Item 8 is finished with this.** Not in any item, the owner's choice: `CHISQ.DIST`, `F.DIST`, `GAMMA` and those with them (item 6), `ISPMT`, `FVSCHEDULE` and those for bonds (item 7).
9. **Shown where people look:** Insert's list of functions, the hints while typing and SpreadsheetPro's help name the new ones by
   group; Blitzen's knowledge of them too. The page's SpreadsheetPro is the one people have on every desktop. The program being
   built for Native (`iso/sys/apps/sheetpro.c`) knows only a few functions so far and is not what Native opens: before it takes over
   it gives the same results as the page for every function, by the same worked-out list.
   - **Built 2026-12-31 (branch `sheet165-look`), waiting on the owner's merge. Found first:** 46 of the 375 names were in no group of Insert's list (`QUOTIENT`, `CLEAN`, `STDEV.S`, the older names); 55 had only their
     brackets for help, the ones people use most among them (`IF`, `SUMIF`, `XLOOKUP`, `DATE`); nine showed another name's help; `LOG10`, `ATAN2` and `DAYS360` had no hint while typing, since they look like a cell; only the first eight of the
     names that begin so could be reached; and Blitzen was given nothing about SpreadsheetPro but plans of how it was built.
   - How: one list, `desktop/spfn65.js` (the groups, and `spfnFind`, which finds a function by plain words: its name, what people say for it, its help), for Insert › Function…, the hints, Notey and Blitzen. Help has a page on SpreadsheetPro. For a question about a
     spreadsheet Blitzen is given the functions that fit with their brackets (`blzLookSheet`), and a formula in its answer is no longer taken out as a program. `sprofg_t.js` (new), `blzlook164_t.js` 9. What the model then writes was not tried here: the tests have a stand-in for it.
   - **The Native program** still knows five functions. What is above stays the condition for its taking over; it belongs to that program's own steps (docs/plan-1.6.3.md Part 1), not to this part. `sprofg_t.js` 3 fails if Native is made to open it before
     there is a test of it against the worked-out list (`iso/qt/native/sheetpro_ref_t.sh`).
   - **With this merged Part 17 is finished.** Open, the owner's to choose, in no item: the functions named under items 6 and 7 (`CHISQ.DIST`, `F.DIST`, `GAMMA`, bonds), and whether `=Z9` of an empty cell shows 0 as in Excel (item 5).

**Not in this part:** pivot tables and macros (each a part of its own, if the owner wants them; `GETPIVOTDATA` goes with the first),
`WEBSERVICE` and `IMAGE` (a cell that reaches the internet by itself is a way to leak a file's contents), `PHONETIC`, `BAHTTEXT`.

**Owner's checklist:** a budget or invoice of your own from Excel opened, a figure changed, saved and opened in Excel again; a filtered
list with a total that follows the filter; `=SORT(UNIQUE(A2:A50))` on a list with repeats.

### Part 18. File Explorer's order and getting around (the owner, 2026-12-26: "Write out the plan")
The owner compared File Explorer with Mint's Nemo and Windows 11's on the ThinkPad (beta 2026122612). It does more than Nemo (tabs with a
split view, Undo, Compress, Scan, search by type and date), and is ordered worse than both. Items 1 to 5 below are that comparison's points
2 to 6; its point 1, what "Rudolf OS (C:)" is to be, is item 0 (the owner's answer of the same day).
- **Rules for every item:** the page first (track A2's files: `files25.js` and its modules), on Chromium, Lite and Native alike; item 3
  of Part 16's list (the native program, track NF) must match each before it is opened by anything. No request of rudolfd's is loosened:
  what `rudolfd-fsuser.inc` keeps locked (FSU_HOME_DENY, `fsu_secret_name`, other accounts) stays locked, shown by name with 🔒 as today.
  Whatever touches rudolfd's requests or the places' rights is Claude's and gets a fresh Claude session's review; the rest may be A2's.
- **What is closed and what is left** (looked at in beta 2026122615's code, 2026-12-26; the owner: "write the plan for closing the gaps. Set
  the work to scheduled tasks and start them immediately"): item 0 is closed, and Part 16's 8 (a folder of 20,000 items). Everything below
  is open. **Who does what**, each task one open PR at a time, and none doing another's:
  - **Task FX** (branches fx165-order-*): items 4 (a, c, d, with 20 of the 1.6.4 list: the status line's wrap), 5, 3, 2, then 6, in that order.
  - **Task FH** (branches fx165-hidden-*): item 1, rudolfd's part first. Every PR of it wants a fresh Claude session's review.
  - **Task A2**: 19 and 18 of its own list first ("Modified" the file's own, a small file called "on the disk"), with item 4b here (a
    folder's Modified), since all three are one piece of code (`core25.js` metaScan, fileMeta); then 9, 10, 11, 13, 12, 21 and 16. Its item 14 is
    item 5's now.
  - **Task FT** (branches ft165-*): items 7, 8, 9 and 10, in that order (added 2026-12-26). Its code is the transfers' (`xfer61.js`), which none of the others change.
  - All four change `files25.js`: what is new goes into a module of its own (as `xbig165.js`), with the fewest lines changed in `files25.js`.

0. **No C: drive** (the comparison's 1; the owner, 2026-12-26: "C, and check if anything actually does break and then diagnose/fix").
   **Built the same day (branch cgone165).** For an account whose files are on the disk:
   - a. Drive C (1.6.4's folder of the home, shown as a drive) is taken up into the home, once, by renames on the disk (`cfold64.js` cfUp):
     PROGRAMS becomes the home's Programs; anything else keeps its name; two folders of one name are put together; a name taken gets
     " (from Drive C)"; Rudolf OS's own unchanged starter files (AUTOEXEC.BAT, README.TXT, WELCOME.HTM, an empty WINDOWS) are removed.
     Stopped anywhere, it goes on at the next sign-in.
   - b. Nothing shows a drive: paths read "Home/Documents/A.txt" (`core25.js` pShow), File Explorer has no "Rudolf OS (C:)" and Up stops at
     Home, the Command Prompt starts in Home.
   - c. **What would have broken, and does not:** a Lua or BlockLua program, a Prompt command, a favourite, a recent file, a shortcut, Emu's
     archives and Quake's data name C:\ paths. Every one still opens its file: C:\X is X in the home (`base_v24.html` resolveHome; the
     stand-in drive `chRoot`, which lists USERS alone so that what walks the files finds each once). Oracle's two bookmarks to the
     removed starter pages still open them. **Found and closed:** with C:\ answered from the home, 1.5.5's move of the old shared
     C:\DOWNLOADS would have taken the account's own Downloads for it and removed the folder (`dl27.js`).
   - d. Guest, an account kept in the browser's storage and the browser-only version keep C: as it was: it is all the storage they have.
   - e. **Left:** the native File Explorer (`files.c`, Part 16's item 3, opened by nothing yet) must take the same sidebar, pShow's form and
     resolveHome's rules; Oracle's address of a local file is still file:///C:/…; Help's fixed pages are worded for both.
   - Tests: `chome165_t.js` (29: where each thing goes, no copy, old and new paths, walkers, saving through an old path, Downloads,
     File Explorer, the Prompt, a stop halfway, an app window). **Owner's checklist (the ThinkPad, a beta with it):** after the first
     sign-in a notice says the drive is gone; Home has Programs; Emu still lists its games and Quake starts; a Lua program that
     reads "C:\\PROGRAMS\\…" still runs; the Starport GE shortcut's Properties.

1. **Hidden files where they are** (the comparison's 2). Today a name starting with a dot is left out of the home (`home56.js` hdHid) and
   shown only in a place of its own, "Home, with hidden", view only (`winec165.js`).
   - a. **View › Show hidden files, Ctrl+H**, kept per account (off at first, as Nemo and Windows). On: every folder of the home lists its
     dot-names too, dimmed, in their place in the order.
   - b. **Never read into the page.** The ThinkPad's hidden folders hold 28 GB (.var 21.9, .wine 5.6, .config 3.1). They are listed when the
     folder is drawn (fs/list with `all=1`, one level) and opened as the other places of the disk are (a reference, never the tree at
     sign-in): the sign-in's read, the 15 s re-read and the page's memory do not grow. Test: sign-in time and the page's memory with a
     home holding 100,000 hidden files, the toggle on and off, within the limits of homelazy164.
   - c. **What may be done with one:** opened, copied out, its Properties; and renamed, moved or put in the Trash **after a question that
     names the program it belongs to** ("This is Firefox's own folder…"; the folder's first name is enough to say so). This needs the
     home's hidden names to be read/write in rudolfd for the account itself (today view only): **Claude's, reviewed**; the names on the
     deny list stay locked whatever the toggle says.
   - d. "Home, with hidden" leaves the sidebar once a to c are in (its 🔒 rows and its test, winec165_t 9 to 14, move to the home's).
     **Built** (2026-12-26, branch fx165-hidden-side), for a fresh Claude session's review. **Found on the way:** that place was the only one that showed a link with
     an ordinary name (home/list leaves out every link; the ThinkPad's home has 441, 313 of them leading nowhere). So the switch shows them too:
     - `fs/list?all=1` adds `"to"` (the place as it really is) to a link that leads to where this account may read; every other link is `"bad":"link"`, one to a
       secret or to the same file as one included, and a pipe or socket `"unreadable"`. Nothing more is readable by it; without `all=1` the answer is as before.
     - Dimmed, with 🔗 and "Leads to …"; ⛔ for the others. Opened, it is the place it leads to, under that place's own path, so what is done there is done to the
       thing and not through the link; a place outside the home is view only. Copied: what it leads to, under the link's name. Not renamed or moved. In the
       Trash goes the link alone, and the question says so.
     - Search does not find a link, as before; one marked ⛔ can only be looked at (removed in the Terminal). Both for the owner to overrule.
     - Mended with it: a folder changed for another and back while it was looked through (the threats' table, 36), at the very moment by `fixtures/abaswap.c`.
     - Tests: `fshid165_t.sh` 34 to 36 (and their five checks taken out), `hid165_steps.js` 31 to 38, winec165_t 1, 9 to 15.
   - e. Search (this folder, Everywhere) finds hidden files only while the toggle is on.
   - f. **Where it stands** (task FH): the design (below) and rudolfd's part (c) are in main (#1562), a, b, e and the page's part of c too (#1584,
     `desktop/hid165.js`), d too (#1590). h too (#1604). i too (#1608). Left: j (branch fx165-icon-links); with its merge item 1 is done.
     - As built, where the design left it open: the switch is in the right-click menu of an empty place (task FX's toolbar menu may take
       `HK.item()`); **locked rows cannot be cut, renamed or dropped on**, and rudolfd is asked whether a folder may go before any question is put. A
       listing is asked for again when fs/watch tells of its folder, after a change made here, at F5, and when the window is used (at
       most every 5 s): fs/watch does not tell of hidden names, and was not changed.
     - **fs/search takes `all=1`** (e): the account's own home alone (an administrator's too: never the rest of the disk), only what is
       hidden, five folders down and 20,000 entries; the secret names are neither named nor entered. The one change in rudolfd here.
     - A copy: into the home with its name; **onto a drive the first dot becomes _** (rudolfd puts no hidden name on a drive, and still does
       not), and it is said. A copy leaves out what is secret in a folder.
     - A file opened is copied into Downloads first, as a drive's is, without its first dot.
     - The Trash's window names the account's own hidden files (`trash-list?hid=1`), a Linux app's too, never the secret ones.
     - The page's rule of which types of file may come in (Security settings) is for what comes from outside: it is not asked for a copy of a
       hidden file of the account's own; the antivirus looks at it as at a download. (Else .bashrc could not be opened or copied at all.)
     - Measured, 100,000 hidden files at the top of a home, Chromium: the sign-in and the page's memory the same with and without them; the switch on:
       on the screen 0.3 s after rudolfd's answer, 46 rows made, a draw 0.2 s, an arrow key 1 ms; 32 MB more while that folder is open, given
       back when it is left. A hidden folder opened (not the home's own) still has every row made, as a drive's: a very full one is slow.
     - Tests: `hid165_t.js` 38/38, `hid165_ci.py` 35/35 (Lite), `native/hid165_t.js` 37/37 (0.16 and 0.18 % from Chromium's pictures), in
       `xfer-check.yml`; `fshid165_t.sh` 54/54 (27 to 30: the search; 33: the paths the page uses; its two checks taken out in turn).
   - g. **The design.**
     - **How they are listed (b).** The page's tree (`FS`), its saved copies, its deletions and home56.js's walks go on leaving out every name
       with a dot (hdHid), toggle on or off: a hidden name is never in the tree, so nothing that saves, compares or tidies the tree can write,
       move or remove one, and an answer that failed or was cut short cannot make one look deleted. With the toggle on, drawing a folder of
       the home asks `fs/list?all=1` for that one level and puts the names with a dot into the drawn rows only, as rows of a place on the disk
       (the reference rDir, rOpen and the others use already). An answer that fails draws the folder as without the toggle, with a line that
       says so. They are kept for the pane on the screen, let go when it leaves the folder, and listed again when fs/watch says the folder
       changed (and as f says). A hidden folder opens as a place of the disk does (`dev:'hid'`), with the path "Home/.config" and Up to the home's own folder.
     - **Which requests change one (c).** `hid=1`, on fs/move, fs/trash, fs/trash-list and fs/trash-restore alone, for the account signed in and in its own
       home alone. A name with a dot may be the new name too (an Undo needs it). Not writing, making, copying into, or deleting for good:
       nothing asked for them, and those requests refuse as before. A change is asked by a click on a row, after the question; the page sends
       `hid=1` nowhere else, and never a home/... request for a hidden name.
     - **What stays locked, and why.** (1) FSU_HOME_DENY and fsu_secret_name, as today: passwords and keys. (2) **A folder above one of them**
       (.config, .local, .local/share, .claude): most secrets are known by where they are in the home, so moved with their folder they would be
       under a name nobody knows. Whether the secret is there yet does not matter: an app may make it a moment later. Nothing is given such a
       name either. (3) A folder with a secret name or a secret's own file anywhere inside (looked through by name and inode, without
       following links; 100,000 files in 21 ms here), or with a part that cannot be looked at. (4) The home's Trash as a folder: what a Linux
       app deleted there no longer has its secret name; its own requests check each item by its record. (5) .wine, which holds a place
       (Wine's C: drive), and .Recovered.
     - **The threats and the answers** (each a case of `fshid165_t.sh`, by its number):

       | Threat | Answer |
       |---|---|
       | A link in the home that leads to a locked file, to .config or to the home (11, 7) | The folder as it really is decides (fsu_canon), opened and looked at again by descriptor; a link is itself never moved, and only the link is trashed (12) |
       | Another account's files (21, 22, 23) | Its home is no place of this account's; one opened by an administrator is read only, and is refused before `hid=1` is read. Everything is done as the account's own Linux user |
       | A locked file carried inside a folder to where it can be read (5, 6, 8, 9, 10) | The folder above it, and any folder found to hold one, stays |
       | A secret made in the folder while it is looked through | One known by its place cannot be below a folder that moves (2); one known by its name is locked by that name wherever it is |
       | A folder with a locked file in the Trash: put there, put back, elsewhere, emptied (6, 8, 15, 16, 26) | Not put there; one a Linux app put there is counted, never named or put back; emptying deletes it and follows no link |
       | The Trash's records written to send a thing elsewhere (17) | The Trash is no path these requests take, from or to |
       | Case, dots, "..", "//", a slash at the end (13, 14) | Refused as written; ext4 tells .SSH from .ssh, and neither becomes the other |
       | A name changed between the check and the use, or changed and changed back (25, 36) | Both folders held open, the rename by descriptor and never over something; what is looked through is the very thing found, and what came is compared with it, else back; in and out of the Trash too |
       | An administrator, a standard account (22, 23) | The same right, each in its own home; an administrator has no more here |
       | Guest, nobody signed in (24) | `hid=1` counts for nothing |

     - **The page's part (a, b, c, e)**, a module of its own (`desktop/hid165.js`): View › Show hidden files and Ctrl+H, off at first, kept per account; dimmed
       rows in their place in the order; the lock on what `fs/list` calls "secret"; the question with the program's name from a list of folders
       that are known (.mozilla is Firefox's), and "a program's own folder" where it is not known; rudolfd's reason shown when it refuses. For e,
       fs/search takes `all=1` as fs/list does (read only, the secret names left out).
     - **The native File Explorer** has to match all of it later (Part 16's item 3).
     - **For the owner to overrule:** .config, .local and .claude never move or go to the Trash as a whole (what is in them does); .wine neither,
       so removing all of Wine stays with whatever removes Wine; the Trash opens from its own place only.
   - h. **The same names locked for the older requests of the account's folder** (`home/...`, `rudolfd-home.inc`: the page's own way to the home; the
     owner, 2026-12-27: FH takes it). **Built** (2026-12-27, branch fx165-hidden-home), for a fresh Claude session's review.
     - **One list.** `fsu_home_locked` and `fsu_home_above` stand beside `FSU_HOME_DENY` and `fsu_secret_name` in `rudolfd-fsuser.inc` and read those, so a name
       added there is locked in both. No new request, nothing loosened: `home/...` only refuses more.
     - **Refused (403):** a locked name, or anything below one, as the path, the source or the target of any of them (read, hash, link, stat, list, tree, write,
       mkdir, append, delete, rename, copy, adopt; a `/dlf/` link again when it is used); the Linux apps' Trash as a folder. A folder above
       one (.config, .local, .local/share, .claude), and .rudolf, .Trash and .Recovered as a whole: not renamed, copied, replaced, written over or deleted. A
       recovered file is not put back to such a place, nor a secret's own file under another name (its record can be written by any program of the account's).
     - **Listed by name alone** in a tree or a list (`"lock":1`, no size, date or version, not entered): left out altogether, a folder holding nothing else
       would look empty to what tidies empty folders away.
     - **Let through, because the page keeps them by these requests:** `.rudolf/...` and `.Trash/...` (in them the names that are secret anywhere stay locked),
       the mark of C:'s move (`.cfold/.rudolf-cfold`, `Drive C/.rudolf-cfold`) and a large file's piece (`.NAME.rudolf-part`: a NAME that begins with
       "rudolf" looks like one of Rudolf OS's own; its old piece not deleted, the next write would be put behind it). That this is all of them was
       tried with the real page on rudolfd's real code (below, 11).
     - **As before:** an ordinary folder with a locked name inside is moved, copied, trashed, recovered and deleted with it; it is locked by its name wherever it is.
     - **Seen by nobody but in one place:** files brought in from an old computer that keep passwords or keys (a .ssh inside Documents) come in, but the
       antivirus cannot read them any more; the security log says how many were not checked.
     - Mended with it (from the review of #1590): when something hidden changed as it went to the Trash and its name was taken again, so that it could not go
       back, its record was removed and it lay in the Trash unseen. It keeps its record now.
     - Tests: `homelock165_t.sh` 33/33 (16 cases, 4,000 random requests, each of 16 checks taken out in turn; 5 of the 17 pass on main);
       `homelock165_page.sh` 13/13 (the page with rudolfd's own code on an encrypted ext4: sign-in, C:'s move, saves, a 33 MB file, the events, Messages, Oracle's
       session, the Trash, signing in again, with no request refused; 12 fails on main); `fshid165_t.sh` 64/64 (37 and its check taken out are new).
     - **For the owner to overrule:** every other hidden name of the home stays within reach of these requests, as before (the page asks for none); they could be
       closed too, all but the page's own.
   - i. **A file dropped from a Linux app onto the native desktop** (`desktop/dropped`, `rudolfd-drop.inc`; the owner, 2026-12-27: "Close it"). **Built** (branch
     fx165-hidden-drop), for a fresh Claude session's review. The same list, by `fsu_home_locked`, for a file of the account's home under each of its names and
     through Flatpak's document portal: refused ("locked"), and the desktop says "passwords or keys are kept there, so it stays locked". So such a file dragged
     onto the desktop is not copied there; a person who wants a copy makes it in a Linux app. Other hidden files and drives as before. `drop161_t.sh` 21 to 23.
   - j. **A program's icon, and `download/NAME`** (`rudolfd.c`; found while i was built; the owner, 2026-12-27: "Yes, test it and fix if real"). **Built** (branch
     fx165-icon-links), for a fresh Claude session's review. Both are read from folders the account's own programs write in, and a link there was followed.
     - `debian/icon` (`deb_icon_open`): a picture by its name, a regular file, and in one of the icons' own places as the kernel has the file held open. Links
       are still followed, since icon themes are full of them; in the account's home one may lead to another picture of the person's, never to a locked name.
     - `download/NAME` (old links; no window asks for it): opened as `dl/link` opens a file, never through a link, and never as a page of the desktop's.
     - Its review (Claude, 2026-12-27) mended two icons it would have lost: every Debian program's when Debian is kept in the encrypted folder
       (`/persist/debian` is a link then, so its real place is asked: `deb_real`), and one whose package keeps the picture in `/usr/lib`.
     - Tests: `iconlink165_t.sh` 19/19 (honest links, 25 dishonest ones, pipes and devices, the encrypted folder; each of 9 checks taken out in turn).
2. **The sidebar holds places only** (3). Today: eight sections, three actions among the places, and a paragraph about disc drives.
   - a. "Add a cloud…", "Import a folder…" and "Export selection to a folder…" move to the toolbar's ⋯ menu and the right-click menu
     (Add a cloud… also stays as the one line of an empty Cloud section, as Windows' "Add a network location").
   - b. The note "This computer has no SATA or IDE ports…" becomes the hover text of Drives' heading, and one line in Help.
   - c. Each section folds with a click on its heading, kept per account; Trash is a row of This computer, not a section of one row.
   - d. **Favourites** are there already (`favAll`), but nothing in the sidebar says so until one is made: "Add to Favourites" also by
     dragging a folder onto the sidebar, and an empty Favourites section says "Drag a folder here".
   - e. A folder of the sidebar opens its sub-folders with a ▸ beside it (the tree Nemo and Windows have), read only when opened.
   - **Built (task FX, 2026-12-27, branch fx165-order-sidebar).** `desktop/xside165.js`; files25.js still draws the places, and says which folder each is.
     - a: Import a folder… and Add a cloud… in ⋯ and in the menu of an empty place; the export is Copy out to… there (item 3), and keeps its own name in the
       browser-only version. Add a cloud… is the one line of a Cloud without a cloud; with one, it is in ⋯ and in the heading's own menu.
     - b: every reason `devplug` gives for no disc drive (it has four, not only that one) is the hover text of Drives' heading, marked ⓘ.
     - c: kept in `bd95xside:<id>`, the folded ones. d: dropped on Favourites, or on the sidebar's empty end; files too, as Add to favourites takes them.
     - e: a folder known to have no folders has no ▸ (one of over 2,000 files is not looked through for it at every draw: it has one). A drive that is closed has
       none, so ▸ never asks for a password. 200 folders at most, then "N more…", which opens the folder. What is open is the window's own, not kept. A folder of
       the home's tree takes what is dropped on it, as a place does; one on a drive does not, as its drive's row does not.
     - The sidebar is one tree to the keyboard and a screen reader: the headings are in the way of Up and Down now, and Home goes to the first of them.
     - **Found on the way, and mended:** the native desktop showed only the first 24 lines of an app's menu and dropped the rest without a word
       (`rudolf-native.c`): in the Desktop folder with a column sized, Folder properties was gone, and the two new rows would have taken it
       everywhere. 40 now.
     - Tests: `xside165_t.js` 43/43 (0/5 on main, where it cannot go on), `xside165_ci.py` 33/33 (Lite), `native/xside165_t.js` 34/34 (Native, 0.10 % of the
       pixels), in `xfer-check.yml`. A draw of the home takes 5 to 6 ms (5 to 6 before), of a folder of 20,000 files 40 to 47 ms (43 to 44 before); with a folder
       of 20,000 folders opened in the sidebar 17 to 20 and 47 to 57 ms.
3. **The toolbar** (4). Today: twelve buttons with words, always on.
   - a. A button that cannot act is greyed (Paste with nothing copied; Cut, Copy, Rename, Delete, Compress, Download and Scan with nothing
     selected; all that write, in a view-only place).
   - b. "Upload" and "Download" are a website's words. On an installed Rudolf OS they are "Copy in from…" and "Copy out to…" in the ⋯ menu
     (they bring a file from, or to, a folder outside the account: a USB stick's own place does the same by drag); the browser-only
     version keeps the two words, where they are true.
   - c. In a window narrower than its buttons the words go first (the icons stay, each with its hover text and its name for screen
     readers), then the last buttons into ⋯. Nothing is ever cut off.
   - **Built (task FX, 2026-12-27, branch fx165-order-toolbar).** `desktop/xbar165.js`; files25.js's buttons and what they do are as they were.
     - a: greyed by what is selected, copied, undoable and by the place, everywhere (Recent, a drive, a read-only place, another account's folder, hidden files).
       A greyed button is still there for the keyboard and a screen reader (aria-disabled), and pressed it says why. **Scan** is the scanner's, not the
       antivirus's: it puts a scan into the folder, so it goes by the place, not by what is selected (the text above took it for the other).
     - b: "Copy out to…" asks for a folder and puts the files there under their own names; "Download" put a copy, in small letters and as a ZIP when there
       were several, into Downloads without asking. **Found and mended with it:** "Export selection to a folder…" (the same code) wrote over a file of the
       same name without a word, and made every name small letters: it takes a free name now ("Notes (2).txt"), also where a and A are one name.
     - c: one line at every width; the words go a group at a time from the right (Preview and Split; Undo to Scan; Cut to Delete; New), then the last buttons, the
       sorting and the view as rows of the ⋯ menu. ⋯ also has Show hidden files. One stop for Tab, the arrows go along it.
     - Tests: `xbar165_t.js` 41/41 (1/12 on main, where it cannot go on), `xbar165_ci.py` 29/29 (Lite), `native/xbar165_t.js` 31/31 (Native, 0.57 and 0.35 % of
       the pixels), in `xfer-check.yml`. In a folder of 20,000 a draw takes 37 to 38 ms (40 to 45 before), an arrow key 6 to 9 ms.
4. **The status line and the list** (5).
   - a. **The free space of the disk the folder is on** ("7 items · 174 GB free of 238 GB"), from the request Storage already uses. Today it
     says "Storage: 67.55 MB of 9.6 GB used", the browser's own store, which is nothing the person has (the same fault as 1.6.4's F3 in
     Settings). The browser-only version keeps its figure, said as "in this browser".
   - b. **A folder's Modified** (the disk's own mtime for a home on the disk; nothing for the browser-only version, as today).
   - c. **Names as they are.** Outside the home the page still makes new names capitals (`caseKept`); the six folders show as DESKTOP,
     DOCUMENTS in a path. Shown as on the disk everywhere (Desktop, Documents); what is stored does not change, and old paths still open.
   - d. A column's edge can be dragged to size it, and a double click fits it; kept per account.
   - **a, c and d: built (task FX, 2026-12-26, branch fx165-order-status), with 20 of the 1.6.4 list (the status line's wrap).** `desktop/xlist165.js`.
     - a: the account's disk from `dl/space` (the same statvfs as df; at most every 20 s, only while a window shows it, drawn without waiting for
       it). No request there was said a drive's own room, so **`fs/list` now answers "free" and "total"** of the folder it opened, after its checks
       and as the account's user (`rudolfd.c` fs_do): no new request, no right changed. Recent and a search, which are of several places, a
       disc and a place that does not know its room say none. The browser-only version: "… used in this browser".
     - The status line has the whole width, one line at half a 1366 screen in every language; a line just said stays 5 s when something else redraws.
     - c: pShow, pName and every place of File Explorer that names an item show the disk's name; pUser gives another account's folder its account's
       name (Users/Ann). `caseKept` is true in Programs named the old way too and in another account's folder on the disk; the apps' Save as keeps
       the letters typed. **Left:** a download is still saved with a name in capitals (`dl27.js` dlCName, and dlzip61.js dlzC for a ZIP on
       the disk), which is what is stored, not what is shown: its own PR, since the downloads' records are matched by that name.
     - d: a heading's edge; the first drag keeps the widths as drawn, then each column its own (`bd95xcol:<id>`), as Windows: the others move, the
       list scrolls sideways when they do not fit. "Standard column widths" in the right-click menu, once one was sized.
     - Tests: `xlist165_t.js` 35/35 (5/35 on main), `xlist165_ci.py` 33/33 (Lite), `native/xlist165_t.js` 32/32 (Native, 0.08 % of the pixels),
       in `xfer-check.yml`; against df: `fsuser164_t.sh` 47 to 49, `fsxfer161_t.sh` 16. With 20,000 items a draw takes 27 to 31 ms (27 to
       32 before), an arrow key 6 to 9 ms (6 to 8).
5. **Getting around** (6).
   - a. **The path as buttons** (Home › Documents › Taxes): a click goes there, a click on › lists the folders beside it. A click on the
     empty rest of the bar, or **Ctrl+L**, turns it into the text box of today; Esc turns it back.
   - b. **Type to jump:** letters typed in the list select the first name that begins so (within a second), as Nemo and Windows.
   - c. **The keys both have:** Alt+Left, Alt+Right, Alt+Up, Backspace (up), Ctrl+T, Ctrl+W, Ctrl+Tab, F6 (to the sidebar and back),
     Ctrl+Shift+N (new folder), Alt+Enter (Properties), Ctrl+A, Ctrl+F (to the search box). Track A2's item 14 (the keyboard) is taken
     into this one, not built twice. **There already** (2026-12-26): Alt+arrows, Backspace, Ctrl+T, W, F, A, Alt+Enter, F2, F3, F5, Delete.
     **Missing:** Ctrl+L, Ctrl+Tab, F6, Ctrl+Shift+N; **Home, End, Page Up, Page Down; Shift with any of these and with the arrows (a range from
     the anchor); Ctrl with the arrows and Space (move without selecting, then select); Left and Right in the icon views, Up and Down there by
     a row**. In a folder of thousands too, where most rows are not made (`xbig165.js` showKey), in Recent, on a drive, and in
     the native desktop's app window. In Chromium mode a key the browser keeps for itself is left alone and Help says so.
   - d. Help's File Explorer page lists the keys.
   - **a: built (task FX, 2026-12-26, branch fx165-order-path): item 5 is whole.** `desktop/xpath165.js`.
     - The › after a folder lists the folders **in** it, so those beside the next name (as Windows'), the one on the way ticked; one is there after the folder shown too,
       when it has folders. What does not fit goes behind a "…" at the left, nearest first; the last name is always there. No › after Recent and Network.
     - The text box of before is still there under the buttons, holding the whole address, so whatever read or filled it still does. Enter now gives the list the
       keyboard. **Found and mended:** a redraw (another window's change) put the address back over what was being typed.
     - The list is the window's own, not `cmenu`: a menu of the native desktop holds 24 rows and does not scroll. It stays inside the window on all three.
     - By the keyboard, and said to a screen reader: a group "Where you are" with one stop for Tab, the folder shown as the current one, the lists with their count.
     - Tests: `xpath165_t.js` 41/41, `xpath165_ci.py` 34/34 (Lite), `native/xpath165_t.js` 36/36 (Native, 0.23 % of the pixels), in `xfer-check.yml`. A folder of
       20,001 folders: its list opens in 64 ms.
   - **b, c and d: built (task FX, 2026-12-26, branch fx165-order-keys).** `desktop/xkeys165.js`. (Ctrl+L, Alt+D and F4 go to the text box, Esc puts it back.)
     - **Found on the way, and the reason the keys felt broken:** every redraw replaced the list, and the keyboard was lost with it: after opening a
       window, a folder or a tab no key did anything until a click. It is kept now over every redraw, in the list and in the places at the left.
     - All the keys of c, in the home, Recent, a search, a drive (where Alt+arrows, Ctrl+T, W and F did nothing before) and a chooser (which gets none that
       changes a file). Typing: the same letter again goes to the next name that begins so; é is found with e, й is not и. Up a folder: at the one left.
     - F6 was the desktop's own (taskbar, desktop, window): in File Explorer it is its places and its list, and Shift+F6 leaves as before.
     - For a screen reader: the row the keys are at (`aria-activedescendant`), chosen or not, its number of how many; the icon views are a list of options.
       A row is no longer a stop of its own for Tab (20,000 of them).
     - Tests: `xkeys165_t.js` 53/53 (1/17 on main, where it cannot go on), `xkeys165_ci.py` 46/46 (Lite), `native/xkeys165_t.js` 48/48 (Native, 0.10 % of the
       pixels), in `xfer-check.yml`. With 20,000 items an arrow key takes 6 to 7 ms (6 to 7 before), a draw 22 to 29 ms (21 to 28).
6. **Groups and size** (added 2026-12-26: both others have them).
   - a. **Group by** nothing (as today, and at first), type, modified (Today, Yesterday, Earlier this week, This month, This year, Older) or size, in
     the sort list and the right-click menu; a heading for each group with its count, folded by a click; kept per folder, as the sort is.
     Folders first stays as set. A folder of thousands stays as fast: the headings are rows of `xbig165.js`'s list.
   - b. **Size of the icons:** a slider at the status line's right, Ctrl+wheel, Ctrl+plus, Ctrl+minus and Ctrl+0, in the icon and thumbnail
     views; kept per account. Thumbnails are read at the size shown, never bigger than the picture.
   - **Built (task FX, 2026-12-28, branch fx165-order-groups): with its merge items 2 to 6 are done** (4b was task A2's). `desktop/xgroup165.js`, `desktop/xsize165.js`.
     - a: the sort list's lower half and "Group by…" in the menu of an empty place (in ⋯ too, when the sort list has no room). `bd95xgrp:<id>`: a folder's grouping and
       its folded groups; "Use this order for all folders" takes the grouping with it (not to Downloads). Newest and largest first, types A to Z; the other way
       round when the folder is sorted by the same thing the other way. Two groups the text above does not name, shown only when something is in them: "In the
       future" (a clock that was wrong) and "Not known" (a folder of the browser-only version). Sizes: folders, over 1 GB, 100 MB to 1 GB, … up to 100 KB, empty files.
     - What is folded away is not selected and cannot be deleted unseen; what is made or shown there opens its group; a search in the folder shows every group.
     - Not on a drive, in Recent or in a search (none has an order to choose), nor in a chooser, where a folded group would hide the file looked for.
     - `xbig165.js` counts in lines, each an icon row's height or a heading's; rows already made stay when the list scrolls (a heading with the keyboard kept it so).
     - b: 60, 80, 100, 125, 160, 200, 250 and 300 %, one size for both views. A thumbnail had 84 of its column's 130 pixels, higher than wide: it has the column's width.
       A moving GIF stands still as a thumbnail. **Left:** a picture not read into the page yet, or over 1.5 MB, has no thumbnail, as before.
     - Tests: `xgroup165_t.js` 54/54 (on main it stops at its first steps), `xgroup165_ci.py` 39/39 (Lite), `native/xgroup165_t.js` 46/46 (Native, 0.09 to 0.24 % of the
       pixels), in `xfer-check.yml`. A folder of 20,000 files is drawn in 32 to 36 ms (33 before), in groups by type or size 33 to 38, by date 47 to 52; an arrow key 6 to 7 ms.
7. **A name that is there already: replace, skip or keep both** (added 2026-12-26, with 8 to 10: "Add the items not currently in the plan to the list of work
   to be completed. Send the deficiencies to scheduled tasks"). Today every copy and move keeps both without a word: within the home the new one is
   "A - Copy.txt" (`base_v24.html` uniq), on a drive "A (2).txt" (`xfer61.js` xfRUniq). Nothing is lost, but a folder cannot be brought up to date.
   - a. **The question**, once for a transfer, before anything is copied: the two files side by side (name, size, Modified, which is newer; a picture's
     thumbnail where it is known), **Replace**, **Skip**, **Keep both**, "Do this for all N". Two folders of one name: **Merge** (what is in both asked as files
     are), Skip, Keep both. Two files that are the same, byte for byte, say so. A copy into the folder it came from asks nothing: "A - Copy" as today. Esc and the
     window closed are Cancel: nothing done.
   - b. **What is replaced is never gone at once.** It goes to the Trash of its own place (the account's, or the drive's own) and Undo brings it back. Where a place has
     no Trash (a FAT stick, a share, a phone, a cloud) the question says "The old file is gone for good", and Replace is not the button Enter presses. It is put
     away only when the new file has arrived whole and was checked: copied under a name of its own first, then the old away, then the
     new to its name. A transfer that is cancelled, fails or loses its drive halfway leaves the old file as it was.
   - c. **Never replaced:** a file by a folder or a folder by a file (Keep both or Skip); what is locked, view only or a system item; a file onto itself (also by a link or by
     another case of its name on FAT and NTFS); a folder into itself.
   - d. Every way in: Ctrl+V, a drag between windows, to the desktop, the sidebar and a tab; the home, a drive, between two; Upload; a phone and a cloud. A program's own copy
     (`.BAT`, Lua, Blitzen, the Terminal) stays as it is today: no window asks for them.
   - e. **rudolfd's requests stay as they are where they can:** its renames never go over a file (RENAME_NOREPLACE), and that stays so; the order in b needs no other. If a request is
     missing, the PR says which and why, and Claude reviews it.
   - f. **How each pair of places does it today** (read in the code on 2026-12-26, before any of this was built), and what keeps the old file:

     | From, to | What writes it | A name that is there already |
     |---|---|---|
     | home to home (Ctrl+V, a drag, a tab, the sidebar) | `files25.js` xfer: the page's own tree; `home56.js` hdSync then writes it to the disk | keeps both, "A - Copy.txt" (`uniq`). A folder not read yet is taken for empty, so a name in it was not seen |
     | home to the desktop | `deskxfer61.js` dkXferC, the same way | keeps both, the same way |
     | home to a drive, a share or a phone | `xfer61.js` xfRun: fs/write, in pieces above 8 MB, into NAME.rudolf-tmp, then a rename | keeps both, "A (2).txt" (`xfRUniq`, from the folder's list). fs/write itself goes over a file: the name chosen is all that prevents it |
     | a drive to home | xfRun: fs/read, then the page's tree | keeps both (`uniq`) |
     | a drive to another, up to 8 MB | rudolfd's fs/copy | keeps both; fs/copy refuses a name that is taken |
     | a drive to another, above 8 MB | fs/read and fs/write in pieces | keeps both by the name chosen alone, as above |
     | the same drive, a move | rudolfd's fs/move | keeps both; fs/move refuses a name that is taken |
     | a cloud | as a drive (a WebDAV mount) | as a drive |
     | Upload into the home | `files25.js` uploadFiles: the page's tree | keeps both (`uniq`) |
     | **Upload onto a drive** | remoteUploadFiles: fs/write with the file's own name | **went over the old file without a word: gone, no Trash.** Mended in the first PR: it keeps both |
     | another program's copy (`.BAT`, Lua, the Terminal, Copy to another drive) | its own | as it is (d) |

   - g. **The order of steps: the old file is safe at every moment.** N is the new file, O the old one, both of one name.
     - **In a home on the disk** (rudolfd's home/copy, home/hash and home/rename without `replace=1`, which refuse a name that is taken; no new request):

       | Step | Stopped here (cancel, a full disk, no answer, the page or the computer gone) |
       |---|---|
       | 1. A copy: N is copied to `.Trash/STAMP/n`, a name nothing shows. A move: nothing, the file is whole where it is | O at its place, untouched. The half copy is taken away, or by the Trash's clean-up |
       | 2. Checked: the SHA-256 of what arrived is the source's | the same |
       | 3. The page looks again: O and the source are what the question showed. If not, both are kept | the same |
       | 4. O is written into the Trash's record, and that is on the disk | O at its place; the record's line is taken out again |
       | 5. O is renamed into `.Trash/STAMP/NAME` | O in the Trash, listed, Restore works. N whole beside it (a copy) or at its old place (a move) |
       | 6. N is renamed to the name. If it cannot be: O is renamed back | done, or O back at its place |

       A move takes its original away in step 6 itself: one rename, so the file is never in two places and never in none.
     - **In a home the browser keeps** (Guest, the browser-only version, an account not yet on the disk): the whole home is one record, so there is no
       half-way state. The Trash's record is written with O in it, and only then does N take the name in the page.
     - **On a drive with a Trash** (the second PR; whether a place has one is rudolfd's to say, fs/trash: a FAT stick has one too, a share, a phone, a cloud and Guest have not):

       | Step | Stopped here |
       |---|---|
       | 1. N is written beside O as "NAME (new k3f9x2).ext" (fs/copy up to 8 MB, else fs/read and fs/write in pieces). A move on one drive: nothing, the file is whole where it is | O at its place. The half copy is taken away; with the computer gone it stays, under that name |
       | 2. Checked: size, and the SHA-256 of what arrived is the source's. Not known: not replaced | the same |
       | 3. The folder is read again: O and the source are what the question showed | the same |
       | 4. O goes to the drive's Trash (fs/trash) | O in the Trash, listed; N whole beside it |
       | 5. N is renamed to the name (fs/move refuses one that is taken). If it cannot be: O comes back (fs/trash-restore) | done, or O back at its place |
       | 6. A move across drives: the original is deleted | N in place, the original still there |

     - **Where there is no Trash** (a share, a phone, a cloud; the second PR): the same, with O renamed to "NAME (old k3f9x2).ext" in step 4. It is deleted only after step 5, and
       only when the folder, read once more, still shows it as the question did; else it stays beside the new one, and that is said. The question says the old file is gone for good.
     - **From a drive or Upload into the home** (the second PR): N is put into the folder under a name of its own, saved, its SHA-256 on the disk compared, and then takes O's place by steps 3 to 6
       of the first table, as a move. The antivirus and the file-type rules see N first.
     - **Undo** goes the same way back: N to the Trash (a copy) or to where it came from (a move), then O out of the Trash to its place. If O was emptied from the
       Trash since, it says so and moves nothing.
   - h. **Merging** two folders: what only the new one has goes across as any copy or move; what is in both is replaced, skipped or kept twice as answered. Folders inside are merged with it, without another
     question each. The new folder is taken away after a move only when nothing is left in it. Not offered where one folder is inside the other, or where the folder is too large to be shown whole
     (a name could be missed).
   - i. **Where it stands** (task FT, 2026-12-26, branch ft165-same): **the first of two is built: within the home**, `desktop/xsame165.js` (rpXfer), called by `files25.js` xfer and
     `deskxfer61.js` dkXferC; where no name is taken they go on exactly as before. No request of rudolfd's is changed.
     - **Mended with it:** Upload onto a drive went over a file (keeps both now); a file over 1.5 MB dropped on a folder not read yet went over the one there (the folder is read
       first); on Native the Trash's list, kept by each window for itself, lost what another window had put in (`trSave` puts them together now), and the clean-up of
       `.Trash` reads the stored list too.
     - **The second of two is built** (task FT, 2026-12-27, branch ft165-places): `desktop/xswap165.js` (rrAsk, rrDo), called by `xfer61.js` xfRun for every transfer from or to a drive, a share, a phone, a
       cloud or the Games folder, and Upload. No request of rudolfd's is changed.
       - **Mended with it:** a folder of the home with "A.txt" and "a.txt" moved onto a drive lost one (both became "a.txt" there, and both originals were deleted); two transfers of one
         name into one drive's folder at the same time (the name is looked at again just before it is written).
       - **Mended after a second look** (task FT, 2026-12-27; branch ft165-drives' tests run against this one): Undo after two folders were merged by a move within one drive said
         "the system did not answer" and undid nothing, since the emptied folder was gone (it is made again now, and taken away if nothing went back into it); a drive's file
         opened by a double click asked the question whenever Downloads had that name (the copy gets a name of its own, as before).
       - **Left, for a pull request of its own, before item 8** (all in main too; branch ft165-drives has them with failing tests): fs/tree leaves out what is in the folders past the 64
         it keeps waiting; a plain move from a drive into the home deletes the originals before the home has written the new files; a folder "Documents" put into the home folder is
         written into the home's own; fs/move and fs/copy look, then rename over what came meanwhile.
       - **Left:** the native desktop's own Paste menu, which a hidden page does (a question there would never be seen: both are kept, as before); hidden files copied out of the home (names of
         their own, as item 1 has it).
       - **Found, not changed:** a file copied from a drive into the home is dated by the copy on the disk, so it looks newer than the one it came from; a text file with a byte order mark, or not in
         UTF-8, copied (not replaced) from a drive into the home is changed by it (`xfToVal`: a replaced one is kept to the byte).
       - Tests: `xswap165_t.js` (Chromium), `xswap165_ci.py` (Lite), `native/xswap165_t.js` (Native), and `host/xswap165_t.sh`: the same steps with rudolfd's own code answering, on ext4 and on NTFS with
         names in any case: 62/62, 60/60, 61/61 and 61/61. 5,000 small files from one drive to another: 15.1 to 16.9 s (main 15.1 to 20.8); one of 2 GB: 116.5 s (main 114.1), both against the
         stand-in, which reads that file whole into memory first.
     - **Found, not changed** (all in `home56.js` hdSync, the save: a PR of its own, with a review): (1) a large file moved or renamed within the home is copied and the first one put into
       `.Trash`, where one rename would do: twice the space for a while, slow for a film. (2) Its copy, and its move out of the Trash, carry replace=1, so a file another program made
       under that name in the last 15 seconds is gone over; a small file's write is guarded, these are not. (3) A program that deletes a file and at once writes one of the same name
       (Lua, a .BAT) can leave the Trash's entry of a file that is only on the disk pointing at the new one.
     - Tests: `xsame165_t.js` 49/49 (on main it stops at the first question), `xsame165_ci.py` 45/45 (Lite), `native/xsame165_t.js` 46/46 (Native), `homeapi_t.sh` 43 to 45 (the real
       rudolfd). 5,000 small files copied: 11.0 to 11.7 s (main 10.4 to 11.8); one of 2 GB: 1.3 s (main 1.2 to 1.4). 2,000 replaced in a merge: about 25 s against the stand-in.
   **After it, from its review (2026-12-26): hidden files and links go with a folder.** Built (branch `fix165-hidden-kept`): a folder that is
   renamed, moved or put in the Trash is renamed on the disk whole, and one merged by a move stays while something is left in it. **Still open:**
   copying a folder leaves out what File Explorer does not show, without saying so.
   - j. **What lost files, in copies and moves asked about or not** (task FT, 2026-12-27, branch ft165-lost; the owner the same day: at once, beside the second PR; found by the second look at it, all of it in
     1.6.4 stable too). Built:
     1. `fs/tree` left out what is in the folders past the 64 it kept waiting. All of them now; "more":true when the list is not whole (20,000 entries, or a path too long to follow). A copy, or a move to
        another drive, is refused then ("copy the folders in it one after the other"); a move within its own drive is one rename and goes as ever. The shared folders' sync (`linux26.js`, accounts not on the
        disk) does nothing with a list that is not whole: it took what was missing for deleted.
     2. A move from a drive into the home: read, checked, put into the page, **written to the home's disk and that waited for**, and only then deleted on the drive; a folder of which one file was not
        written stays whole on the drive, and Cancel until then takes the new ones away again. Deleted is only what was copied, not what the folder holds by then.
     3. "Documents" (Desktop, Pictures and the others) put into the home folder is a name that is there: asked about within the home, kept beside from a drive.
     4. `fs/move` and `fs/copy` never go over a file that came between the look and the rename (RENAME_NOREPLACE; a drive that cannot is looked at once more, as before).
     5. A text not in UTF-8, or with a byte order mark, arrives as it was. Notepad shows the older encoding as Windows' Western European one and says that saving writes UTF-8.
     - **Choices for the owner to overrule:** a folder too large to be listed is refused, not copied in part; a move into the home takes as long as the save does, its window open until then.
     - **Left:** a folder on a drive that the account may not open is still left out of a copy without a word (a move leaves it, and its folder, where they are); Upload and Extract still change a text
       that is not UTF-8 (the file it came from stays); Guest's home is kept nowhere, so what a guest moves into it goes at sign-out.
     - Tests: `xlost165_t.js` 21/21 (main: 5), `xlost165_ci.py` 20/20 (Lite), `native/xlost165_t.js` 20/20, `host/xlost165_t.sh` 10/10 of rudolfd's own answers (main: 3), then the page's 21 against them.
8. **A long copy paused** (both others have it). **Pause** beside Cancel in the progress window, then **Go on**: it stops after the piece in hand (8 MB, or the file where rudolfd
   copies a file as one), keeps what was copied, and the time left starts anew. A paused transfer says so in its title and holds nothing up: other transfers go on. Sleep, a drive taken out,
   sign-out and shut down with one paused: the same as with one running, said in words. For a transfer rudolfd does in one request, Pause is greyed until that file is done.
   - a. **Merged** 2026-12-28 (#1626, with #1631; read by a fresh Claude session before) (task FT, branch ft165-pause): `desktop/xpause165.js` (xpJob, a gate at which every copy and move waits), called by `xfer61.js`, `xsame165.js`, `xswap165.js`,
     `files25.js` and `deskxfer61.js`. No request of rudolfd's is changed: a large file is read on with a Range, and fs/write's pieces are what they were.
   - b. **Where it stops:** a file on its way to a drive, after the piece in hand (8 MB or a little more, as the engine hands them over); one on its way into the home, where the reading is; up to 8 MB
     from drive to drive, after that file; within the home, between two files, or after up to 32 that replace others. Nothing is held open meanwhile, no request, no file, no lock on the save. What was put
     into the home is written to the disk before the window says "Paused".
   - c. **What a pause makes likelier**, since hours go by. Once a transfer was paused:

     | Meanwhile | What happens when it goes on |
     |---|---|
     | anything at all | a file that was in the middle is compared with its source by SHA-256, a copy too; one that differs is not left there |
     | the source was changed, or is shorter or longer | said, not copied; a move moves nothing |
     | another program made a file of that name | not written over (fs/write would), not deleted afterwards; said |
     | another transfer copies a file of that name to that folder | beside it: two transfers never write to one name (`xpClaim`, in every window) |
     | a file of a move's original was changed, or one added | everything is copied, the original stays, and that is said |
     | a person put something into the new folder, or wrote on in a file there, then Cancel | only what the transfer put there goes, as it put it; the rest stays, and that is said |
     | the drive was taken out | the same as with one running: said, a move's originals are where they were. The same drive in again: it goes on |
     | something else was cut or copied | it stays on the clipboard |

   - d. **Pause is greyed** while what is there is counted, a large file is copied or compared by rudolfd in one request, and a move's originals are taken away. Compressing and Delete have none.
   - e. **Signing out, shutting down, or the window closed** ends it as Cancel does, as with one running; the window says the first two. Sleep changes nothing.
   - f. **Found, not changed** (main has all of it): a move that only runs, never paused, does not look whether its original changed after it was copied, and its Cancel takes the new folder away with
     what a person put into it meanwhile; the checks in c could be made then too. "Copying 3 items", "1 of 3" and the time left are in English in every language. On Native, closing the File Explorer
     window a transfer was started in ends the transfer.
   - g. **Choices for the owner to overrule:** a paused transfer that is signed out of is not asked about, as a running one is not; a move whose original changed keeps the original.
   - h. Tests: `xpause165_t.js` 35/35 (Chromium; its window in nine languages, both sizes, light and dark), `xpause165_ci.py` 36/36 (Lite), `native/xpause165_t.js` 36/36, `host/xpause165_t.sh`: rudolfd's own
     answers 3/3, then the page's 35 against them on ext4. In `xfer-check.yml`.
     Speed, against the stand-in, never paused: 5,000 small files from one drive to another 23.9 s (main 23.9); one of 2 GB 212 s (main 180), one run each on a busy machine, so one of 1 GB again, in
     turns: 89.5, 77.8 and 104.1 s (main 91.3 and 81.7 s).
9. **Open in Terminal** in the right-click menu, of a folder and of the empty part of one: the Terminal in that folder. In the home the Linux terminal (Debian, where it is set up), else
   the Command Prompt; the folder's path is handed over as data, never put into a command line (a folder named `$(reboot)` or `; rm -rf` is only a name: a test for each). Where Debian does not see the
   place (a drive it was not given, the disk's own folders), the item is not there. Nothing Debian may reach is widened.
   - a. **Merged** 2026-12-28 (#1646; read by a fresh Claude session afterwards, nothing to mend found) (task FT, branch ft165-term): `desktop/termat165.js`, its row in `files25.js`'s and `hid165.js`'s menus.
   - b. **The way of the folder:** the page's path on the disk → the body of rudolfd's `term/open` → `term_folder` (rudolfd.c: a whole path, no "." or "..", no empty name, no zero byte) and `au_term_dir` (rudolfd-users.inc: only
     the signed-in account's own folder, by either of its names; without a Linux user of its own, only the folders bound for Linux apps; else 409) → one argument of `rudolf-debian pty ID --cwd D` → `chdir()` as Debian's
     user, inside Debian. No shell, no command line and no address holds it. A folder that is gone or may not be opened: said in the terminal, without its name, and the shell is in the home folder.
   - c. **Which terminal:** Debian where it is set up and sees the folder: the home, its hidden folders, Wine's C: drive. No Debian, Guest, a web browser, and a folder of the page's files that Debian does not see: the
     Command Prompt, given the folder itself. Hidden folders and Wine's drive have the row only with Debian. A drive, phone, share, cloud, This disk, Start-up files, the Emu library, Recent and the Trash have none.
   - d. The Terminal that is open gets a tab more; on Native the folder is handed to the Terminal's window as JSON (`rudolf-native.c` `term_at`), so one cut short would be none.
   - e. **The keyboard's menu:** the menu key and Shift+F10 opened the empty part's menu and put the selection away; now it is the menu of what is selected (`__menuAt`, base_v24.html).
   - f. **Found, not changed:** on Native a menu opened by the keyboard has no row lit, Chromium's the first (every menu; mended with item 10). The Terminal's words are in English in every language.
   - g. **Choices for the owner to overrule:** the Command Prompt, and no row missing, where Debian is not set up; a tab in the open Terminal, not a window of its own; no row on the desktop's icons, the sidebar and the Emu library.
   - h. Tests: from rudolfd's request to a real bash, where the kernel says the shell is (`host/termat165_t.sh`) 63/63: `$(...)`, `` `...` ``, `;`, `|`, quotes, `*`, a leading `-`, a line break, spaces, accents, terminal
     escapes, bytes that are not UTF-8, a path of 4,052 bytes, and 18 places refused. `termat165_t.js` 23/23 (Chromium), `termat165_ci.py` 14/14 (Lite), `native/termat165_t.js` 17/17. In `xfer-check.yml`.
10. **New, from a template** (Mint's "Create New Document", Windows' "New"). "New" in the right-click menu and beside New file: Text file, and what the installed apps make (WordPro, SpreadsheetPro,
   SlideShowPro, Paint, a script), each an empty one of its kind by the app's own code; then the files in the home's **Templates** folder, if there is one, copied under their name. "Open the Templates folder" makes it.
   No example files are shipped.
   - a. **Built** 2026-12-28 (task FT, branch ft165-templates; writes files, so it wants a fresh Claude session's review): `desktop/newtpl165.js` (ntKit), its row "New…" under New file in `files25.js`'s menu of the
     empty part of a folder. No request of rudolfd's is changed or added.
   - b. **What an empty one is:** what the app itself writes for a new document with nothing in it: WordPro's `wpFile` and Paint's `ptBlank` (taken out of the two apps, which use them too), SpreadsheetPro's
     `spToJSON(spBookNew())`, PresentPro's `ppToJSON(ppDeckNew())`, and an empty text for a Lua script. The test opens each in its app and saves it there: the same file.
   - c. **Templates:** the folder "Templates" of the home, in any case of its letters. Files only, by name, twelve at a time ("More templates (25)…"); hidden files and folders in it are not offered. Read when the menu
     is opened, 5 seconds at most, else the menu says so. A template is copied as Copy copies it, letter for letter. Its name is text: never markup, cut in the middle when long, characters that turn the
     letters round taken out of what is shown.
   - d. **Nothing is written over:** the new file gets a name of its own (`uniq`, as New file). It is chosen, its name ready to be typed. When another folder was opened meanwhile it is made where the menu was
     opened, and that is said. Undo puts it in the Trash.
   - e. **Mended with it:** (1) a redraw nobody asked for (the home read again a moment after a save, another window) took the field away while a name was being typed, New file's and Rename's too: it waits now
     until the typing ends. (2) `home56.js` hdRefresh: a file written while the home was being read again was taken for one another program had deleted, and left File Explorer until the next re-read (on the disk it
     stayed); a move from a drive that fell into that moment said "could not be saved yet" and kept the originals (xpause165_t.js 13, red once). In the same re-read, a file renamed or written here while another program's change to it was being read had its
     old name back, or its text gone over; each is looked at again now just before it is changed. (3) In every menu a letter finds a row that has an icon. (4) On
     Native a menu opened by the keyboard has its first row lit; Home, End, Space and letters work there as in Chromium. (5) A menu may be 88 % of the screen high, not 80: File Explorer's, one row longer, did not
     fit at 768.
   - f. **Choices for the owner to overrule:** "New…" is a row of the right-click menu alone (the toolbar is task FX's); a script is a Lua one; the desktop's own menu keeps its New text document; not on a drive, where New
     file is not either; a folder in Templates is not offered; the new files' names are English in every language, as New file's is.
   - g. Tests: `newtpl165_t.js` 27/27 (Chromium; the menu in nine languages, both sizes, light and dark), `newtpl165_ci.py` 23/23 (Lite), `native/newtpl165_t.js` 23/23. In `xfer-check.yml`.
- **Tests** (each item with its own, on the three engines; the look against Chromium's pictures): the toggle and what stays locked;
  the sidebar's sections folded and kept; each greyed button against what is selected; the free space against `df` of the folder's disk;
  the path's buttons, Ctrl+L and each key; 20,000 items in a folder with type-to-jump.
- **Order:** task FX: 4 (small, and its first line is wrong today), 5, 3, 2, 6. Task FH beside it: 1 (the only one that changes a right). Task A2:
  4b with its 19 and 18, then the rest of its list. Task FT beside them: 7 first (it is about files not being mixed up or lost), 8, 9, 10.
- **Owner's checklist (the ThinkPad, a beta with each):** Ctrl+H in the home, and that .ssh and the keyring's files stay locked; the free
  space the status line says against Settings › Storage; the path's buttons with the touchpad; the toolbar in a half-screen window.

### Part 19. What worked keeps working: tried on every beta by GitHub (the owner, 2026-12-28: "Yes, write the PR with that split")
The rule is in AGENTS.md, the list in docs/keeps-working.md. On a finished release, `gl-check.yml` (`t160g_t.py`) tries a Flatpak
app, a Debian program and SuperTuxKart already, when someone starts it. What is missing:
1. **A 32-bit Windows program**: Debian's Wine with its 32-bit parts in that test's Debian, and a small program built here (as
   `fixtures/winbox163.c` is) started the way the desktop starts one, as the account; its window drawn, and a file written and read.
   **Status:** built (fb165-keeps-win32, for review and the owner's merge). `iso/qt/sb/winq/keep32.c` is a small 32-bit Windows
   program built in the test's Debian with `gcc-mingw-w64-i686`; check 8 starts it through the desktop as the account
   (`debian/launch?id=wine`, Wine with its 32-bit parts in that Debian) and checks its window is drawn (its fill colour counted in a
   QMP screendump), the file it writes is read back by the program, and both files are the account's. Check 9 moves Debian's 32-bit
   Wine parts aside and shows the same launch fails: no window, no file, the log says `ntdll.so` could not load and the desktop shows
   its box. Wine's folder in the account's home is about 1.4 GB, so RUDOLFDATA in the test is 15 GB with SuperTuxKart (11 GB without).
   In `gl-check.yml` run 53248421637 (newest beta r2027010200) `host` passed 7/7; both `gl` matrices gave 10/11: check 8's program
   drew its window (914489 and 921357 colour pixels after 19 s and 36 s), wrote and read back its file (`painted 1 / write 1 / read 1 /
   match 1 / readback ...`), check 9 passed, check 10 (SuperTuxKart) passed; check 8 failed only on the test taking the serial
   console's echo (wrapped at 80 columns) for part of the strings, mended after the run by marking the files' contents with BEGIN and END
   lines in the guest shell (written with quotes, so the echo cannot match the real marks): tried locally with the same echo wrapping;
   no third workflow run was started. It adds
   about 3 to 4 minutes to each `gl` job (run 53248421637: test step 10.3 and 11.8 min, jobs 12.1 and 13.5 min; main's run 53224460535:
   test step 7.9 and 7.3 min, jobs 10.6 and 9.6 min). Tried locally under QEMU with plain Debian's Wine: keep32 wrote and read back
   its file in 27 s; not tried on a real computer.
2. **The Debian terminal** with one command, **an AppImage** kept in the Start menu, and **a Library app** installed and opened.
3. **What was there before the update**: an account made on stable, with files, settings, icons and Start menu entries, then the
   beta put on as an update does it, and each compared.
4. **Started by itself** after each beta build, with one line of result for each row; a red row never stops the build, and is
   named in the report to the owner.

Tests: each row is shown to fail when what it guards is taken out (for item 1, 32-bit programs refused).
**Status:** item 1 built (fb165-keeps-win32; Claude should review it before the merge; checked by `gl-check.yml`, one test-side read-back fixed after the second run and tried locally); items 2 and 3 not begun, Freebuff's with a review by Claude; item 4 not begun, Claude's (it touches the release workflow).

### Part 20. A package brings its add-ons along (the owner, 2026-12-28: "Do the first now")
Rifthelm's 3,072 world maps are about 58 MB, and the Library's packages are fetched whole: inside the game's package they would be
sent again with every update of the game, several times a day. Shown the two ways out, the owner chose both: this one now, and
Part 21 later. The maps become a package of their own, an add-on, which the game's package brings along.
1. **`with` and `for`** (rpk.c, rpk-tool.py). A package's PKGINFO may say `with = NAME...` (at most four): the add-ons installed
   with it. Each of those says `for = NAME...` in its own signed PKGINFO: the packages it belongs to. Both sides must name the
   other, both must be the Library's own (a Library key; never an outside developer's certificate, never a system package), and
   what is brought is of kind `addon` only: files the desktop serves, never a program. It is fetched and checked exactly as any
   package is (the signed list's SHA-256, the signature, a revocation); nothing about those checks changes.
2. **When.** At the package's install; at every `rpk update` for a package whose add-on is not there (named only since a newer
   version, or not to be had the first time). An add-on that cannot be had never stops its package: it is tried again at the next
   update. Its own updates are its own, as any package's.
3. **Taken away.** An add-on the person removes while its package is installed is not brought again (a mark in `db/`), until they
   install it themselves. It goes when the last installed package it is for is removed.
4. **Said before the download.** The signed list carries `with` in a 12th field (after the 11th, `replaces`, which may be empty;
   an older rpk reads the fields it knows and leaves the rest), `rpk status` gives it, and the App Store's row says "2.5 MB
   download, and Rifthelm's world maps (58 MB) with it".
5. **An older Rudolf OS** ignores both keys: there the add-on is one more row in the App Store, to be got by hand, and a package
   must work without its add-on (Rifthelm draws its worlds as before when it has no maps).

Tests: `iso/qt/host/pkgwith165_t.sh` (19, with throwaway keys; ten pass and nine fail on rpk as it was), `lib52_t.js` 17, and
the rules that were there (`pkgrename62_t.sh`, `rpklib_t.sh`, `devcert59_t.sh`, `sysext60_t.sh`) unchanged. In a workflow of its
own (`pkgwith165-check.yml`).
**Status: built** (2026-12-28, the PR of branch `pkg165-with`), items 1 to 5. **A fresh Claude session should review it before the
merge** (rpk installs packages: `bring_along`, `remove_pkg`, the `install` and `update` commands). The Library's side (the maps'
package, `with` in Rifthelm's PKGINFO) is a pull request of rudolfos-library. Not tried on a real computer.

### Part 21. An update fetches only what changed (the owner, 2026-12-28: "write the second one … as a later part of 1.6.5's plan")
Later in 1.6.5, after Part 20, and not begun. Today rpk fetches a package's whole image at every update (`fetch`: one `wget` of
the file), however little of it changed. The aim: an update of a Library package downloads only the parts of the new image that
the installed one does not have, **and what is installed is the very file the Library published**, so that every check stays as it
is.
1. **Measured first.** On the Library's own history (Rifthelm's last twenty versions, a spelling dictionary, Quake): how much of
   each new image is already in the one before, by the method of item 2, at block sizes of 2, 4 and 8 KB. `rpk-tool.py` packs with
   `mksquashfs -comp xz -b 128K`, each file's blocks compressed by themselves, so an unchanged file should come out as the same
   bytes, moved; small files packed together and the image's tables will not. If two builds of the same files do not give the same
   image (time stamps, the order of files, the packer's version), that is mended in `rpk-tool.py` first. The numbers decide
   whether the part is worth building, and go into this plan.
2. **How.** Beside each package the Library publishes a small file of check sums of the new image's blocks (a weak rolling sum and
   a strong one for each, as zsync does). rpk runs the rolling sum over the image it has (`store/NAME.rpk`), takes every block
   found there from the disk, and fetches the rest with HTTP range requests; then the whole is put together in `pkg/tmp`.
3. **Nothing is trusted that was not before.** The file of sums is a hint and is not signed: the assembled image must have the
   SHA-256 of the signed list and carry the signature, checked by the same code as a whole download (`install_file`), or it is
   thrown away and the package fetched whole, as today. So a wrong or hostile hint costs a download and nothing else. The hint's
   size, the number of ranges and the assembled size are bounded by the signed list's size for the package before anything is
   written.
4. **Whole whenever in doubt:** no hint, a server that does not answer range requests, a first install, an installed image that
   does not verify, a hint that would save less than a tenth, any error on the way.
5. **The Library's side:** `publish.sh` makes the hints; the list need not change. An older Rudolf OS never asks for them.
6. **Said to the person:** the App Store's Update row gives the size that will really be downloaded, when it is known.
7. **Not in this part:** Rudolf OS's own updates (`rudolf-update` has its own way for the system's image, plan-1.6.2), system
   extensions, and Debian's packages.

Tests: a local web server with and without range requests; the result the same file to the byte as a whole download in every case;
an update stopped halfway and begun again; a hint that lies (wrong sums, wrong sizes, ranges past the end, a huge count); the
installed image damaged; a disk that fills; the time and memory on a slow computer with a 60 MB image. Each shown to fail when what
it guards is taken out.
**Status:** not begun. rpk and its checks are Claude's; a fresh Claude session reviews it before the merge. **For the owner to
decide after item 1:** whether the saving is worth it once the maps are a package of their own (Part 20), since Rifthelm's own
package is then about 3 MB.
### Part 22. A hostile network adapter (the owner, 2026-12-28: "Is Rudolf vulnerable to LAN turtle attacks?")
A LAN Turtle is a USB network adapter with a computer in it. It cannot get into Rudolf OS, and nothing plugged in while the screen is locked is let in; plugged in while someone was signed in, it was used without a word. The
owner's answers to the four questions, 2026-12-28:
- **Every new adapter asks**, and a refused one is still recognised and shown in File Explorer, where an administrator can allow it: right-click, its details, a box to tick.
- **At the sign-in screen a new one always waits.**
- **A wired connection without internet** (a cable to a printer) reaches its own devices **only after it is approved**.
- **1.6.5 first, then a 1.6.4 repair** once it has been tried on the owner's computers.
1. **Built** (branch netadapt165): the question, File Explorer's Network adapters and details, the trial, the widest believable network, the VPN's rules. How: CHANGELOG 1.6.5 in detail, and the heads of `netplug`, `udhcpc.sh`,
   `rudolfd-netadapt.inc` and `netadapt165.js`. An adapter there at the first start with this is kept as allowed: an update never takes a computer off its network.
2. **To do after the owner's test: the 1.6.4 repair** (iso/stable-fix/1.6.4): `udhcpc.sh`'s and `rudolf-vpn.c`'s parts; the question itself stays in 1.6.5.
3. **What it does not do, said plainly:** the answer is kept per device, and a device can say it is another one; an adapter that is allowed and has internet carries the traffic, so HTTPS and a VPN with its kill switch are what
   protect it there; a device in the cable between the computer and the wall is not seen. An OpenVPN tunnel uses routes, not rules: a public range up to /16 of the local network's still goes round it. A USB Wi-Fi adapter is not
   asked about (it joins nothing by itself). An allowed network can still announce a wide IPv6 range as its own.
4. **Open:** the same details for a refused keyboard; the words in the other languages; the approval for a wired connection without internet in Settings › Network too (it is in File Explorer; rudolf-settings is near its size limit).

### Part 23. Blitzen and four more languages: HTML, Rust, Blood and Rattle (the owner, 2026-12-29: "Add Rust, Blood, Rattle, and HTML for Blitzen to the 1.6.5 plan")
**Where it stands** (main 8a2f38a5). Python and C++ have everything: a place in Blitzen's language list, notes of Rudolf OS's own with an example (`blitzpacks26.js`), a run in Debian with no network and only its own folder
(`ai/run`, rudolfd.c), an install button, and the check after an answer that sends errors back for a mend (`blitzen26.js` check). HTML has a preview and Code Editor's colours, no place in the list, no notes and no check. Rust, Blood and
Rattle have nothing: Blitzen answers from what its model learned, and the block says "not run". Blitzen's model is small (about 0.7 GB); how well it writes any of the four is **not measured**.

**What the four are, looked up on 2026-12-29** (to be looked up again before each item is begun: two of them are days old):

| | State | On a person's computer |
|---|---|---|
| HTML | settled | nothing to install |
| Rust | settled | Debian 13's own `rustc`, 1.85.1 |
| Blood (Anomaly, MIT) | first released 2026-12-22, "early pre-alpha", nothing kept compatible before 1.0; its checker still takes some unsafe programs; its TLS and cryptography not audited | an archive from GitHub with a SHA-256 sum (no signature seen), about 240 MB, and Clang 16 or newer |
| Rattle (Anthropic, Apache-2.0) | released 2026-12-17, a research preview: not maintained, not for production, known to turn some programs into wrong ones | **no ready-made compiler**: built from source in 4 to 6 hours on 12 cores with 32 GB of memory; 16 GB and about 10 GB of disk to use it |

1. **The measure first.** 20 small tasks for each of the four, and for Python and C++ to compare with, in Blitzen's evaluation (`blitzen-eval.yml`): the first answer builds and prints what it should; the same after its two mends.
   HTML: no error in the console and the asked elements there. A task's answer is never in what Blitzen looks up. The numbers go here, before anything else is built.
2. **HTML.** In the list as "HTML page"; its notes (one file, the CSS and script inside it, nothing from the internet as the preview loads nothing, readable colours in both themes, labels for the fields), chosen when a question is about a
   page. The check after an answer: the page is opened unseen in the preview's own sandbox (no origin, no network, `blzbox61.js`), its script errors and what it tried to load come back as the error to mend, 10 seconds at most. The sandbox is
   not widened for it.
3. **Rust.** In the list; notes for edition 2021 and the standard library only, with an example; `ai/run?lang=rust`: `rustc --edition 2021 -O`, one file, the limits of C++ (60 seconds to build instead of 30, as it is slower: measured on the
   slowest test machine first), the same `--nonet --only`. "Install Rust" as "Install the C++ compiler" (Debian's `rustc`). The compiler's messages are cut to the first three errors, whole, before they go back: they are long, and Blitzen's
   memory is short. Code Editor: `.RS`, colours, Run. **Not in it:** cargo and packages from crates.io (they need the network in the run).
4. **Code Editor and Blitzen know all four by name:** the file's ending, colours, "Ask Blitzen" with the right notes, the words that pick the notes by themselves. "Rattle" and "Blood" are ordinary words too: they pick a language only beside
   a word of programming ("in Rattle", "a Blood program"), so a question about a noise or a blood test is not answered with code.
5. **Blood: marked experimental.** An administrator installs its compiler, as Python's and C++'s ("Install Blood"). Notes written for one named version, and checked against it by a test, as the language changes under them. The compiler
   is fetched from the project's own release at a version and SHA-256 sum written in Rudolf OS's source, never "the latest" and never by its install script; kept in Debian; run as C++ is. A newer version is a pull request that runs item 1's
   tasks again. Its own programs are never part of Rudolf OS. **Before it is built:** a check that it runs with no network and only its own folder, and that one file can be built without a project around it (not seen in its guides).
6. **Rattle: written and explained, not run by default.** Notes (its `requires` and `ensures`, what a proof is, that most of the standard library has no contracts yet), colours, the list's entry marked "research preview: Blitzen cannot check
   it on this computer". When a developer has built the compiler in their Debian themselves, Blitzen finds it, and Run and the check work as the others', with a longer limit. **No install button:** there is no ready-made compiler, and
   building one is beyond most computers and GitHub's ordinary runners. Rudolf OS does not build and hand out its own copy. Blitzen says plainly that a proof it could not check is only a claim.
7. **What it says honestly:** below half of item 1's tasks right after the mends, the language's entry carries "Blitzen is often wrong in this language". If that is Rust or HTML, the answer is a better model (Part 16, item 4's improvement
   11, the owner's decision), not more notes.

**The rules that stay:** no language gets the network, the person's files or more time for being new; `ai/run`'s change is read by a fresh Claude session; nothing of these projects' texts is used to train Blitzen: notes are written for it, and
where a project's own guide is quoted its licence is named. **Tests:** `ai/run` for each language with a stand-in compiler (refused names, the limits, no network, its folder gone afterwards); the list, the notes picked, the badge and the mend in
Chromium; the same in Lite and Native, as Blitzen is a page there too. **Breaks:** nothing.

**Who has them, and when (the owner, 2026-12-29:** "Blood, Rust, and Rattle will be available when Blitzen detects that developer mode is turned ON. These languages will be available for use with Blitzen outside of Developer Mode in 1.6.5
stable and onward."**)**
- **In the 1.6.5 betas:** Rust, Blood and Rattle only while Developer mode is on (`devmode59.js`: rudolfd's own answer, "developer", never a setting of the page's). Blitzen follows the switch without being opened again: on, the three are
  in its list and their notes, Run, the check and the install buttons work; off, they are not in the list, and a question about one is answered as today, "not run". `ai/run` and the install refuse the three while it is off, so the page
  alone cannot open them. What was installed stays installed, and chats are kept.
- **From 1.6.5 stable on:** the three for everyone, Developer mode or not. A stable release is a beta promoted as it is, bit for bit, so **the last beta before the promotion opens them**: one switch in the source (`BLZ_NEWLANGS_ALL`), read by
  rudolfd and the page, turned in a pull request of its own when the owner says the next beta becomes stable. "Promote" is not asked for before that beta has been tried; a test says which way the switch stands.
- **HTML** is for everyone from its first beta.
- **What does not change with it:** Blood says "experimental" and Rattle "research preview" beside their names in stable too, for as long as their projects say so of themselves; Rattle still runs only where its compiler has been built.

### Part 24. Workspace previews held open, taskbar tabs that can be dragged, windows as tiles (the owner's four handwritten notes, 2026-12-30: "write the plan for their additions/changes to Rudolf's desktop environment and workspaces")
All three engines. It builds on 1.6.3's Part 29 (the workspace buttons, their menu, previews, priority, Suspend).

**The notes, and where each stands** (main ed04b00e; "today" was tried on the page in Chromium at 1366x768 and read in `rudolf-native.c`):

| The note | Today | Item |
|---|---|---|
| "Super + Shift + W will be the shortcut that toggles/holds workspace previews open" | A preview shows only under the pointer, one at a time. The keys are free on both desktops | 1 |
| "Suspended workspaces show previews but darkened" | Faded to 45 %, with ⏸ | 2 |
| "closed workspaces do not show previews" | They show one that says "Closed" | 2 |
| "Priority workspace previews have a red border" | Only the button is red | 2 |
| "Click-dragging a window or taskbar tab to a workspace button or its preview window moves it to that workspace" | Windows: works. Tabs: only a **minimized** window's; any other tab only changes its place on the taskbar | 3 |
| "Right-click menu option "Move to workspace 1/2/3/etc." does the same" | **There already**, on a tab and on a title bar, up to six workspaces, on all engines | 3 (a test) |
| "Taskbar tabs can be click-dragged left or right to change their order" | Chromium mode and Lite: works with the taskbar at the bottom; **with it at the left or right side nothing moves** (a fault). Native: not there at all | 4 |
| "Tabs when dragged off the taskbar shorten to a square"; "If a tab-square is released on the taskbar it becomes a normal tab again" | The tab stays on the taskbar while the pointer leaves it | 5 |
| "Taskbar tabs and windows can be click-dragged to corners or edges of the screen to display in a tile-like manner"; corners "cover that quadrant. (25%)"; edges "fill the window along that edge and stop at the center of the screen (50%)" | Not there. A window dragged to the left edge goes partly off the screen | 6 |
| "Screen transition effects added for items moving workspaces"; "Transition effects added/updated to match added functions" | None: the window is gone at once | 7 |

**Status** (task PT; each step's own line is changed by the pull request that does it):
- (a) items 1 and 2 **on the page** (Chromium mode and Lite), and item 2's looks on Native: done 2026-12-31 (#1683, merged).
- (a) item 1 **on Native** (its keys, the row, a closed workspace's tooltip and its button lit while something is dragged over it), code in `iso/sys/native-tiles.inc`: done 2026-12-31 (#1697, merged; a fresh Claude session's
  review for the lock screen is still wanted). A shortcut of one key could not close them: mended (#1698, merged). **Left, before (a) is whole on Native:** a window of a workspace that is not shown is a title bar and an empty page in its preview (since 1.6.3, the single preview's too; the page shows what is in it).
- (b) items 3, 4 and 5 **on the page** (Chromium mode and Lite), code in `desktop/tabdrag165.js`: done 2027-01-01 (#1708, merged). Taken where the notes and this part leave it open: a tab over a workspace's button waits in its own
  place; a grouped tab let go over the desktop opens the window used last; on another monitor's taskbar or desktop, the window goes into the workspace shown there; no square in tablet mode; a Linux app's window waits behind the page while the square is there.
  **On Native**, code in `iso/sys/native-tabs.inc`: done 2027-01-01 (#1722, merged), compared with the page by `iso/qt/native/tabs165_t.js`. Native does not group windows of one app (since 1.6.0), so each has a tab and a square of its own there.
- (c) item 6 **on the page** (Chromium mode and Lite), code in `desktop/tile165.js`: built 2027-01-02 (`tiles165-page-tiles`). Taken where this part leaves it open: at the screen's own edge letting go is enough, also before the outline is there; where two monitors meet, only once it is;
  a maximized window can be dragged also with the setting unticked; Escape during a drag ends it at once; a tab of several windows makes a tile of the one used last. All of Rudolf OS's own apps that open in a browser were looked at in a quarter of 1366x768: Calendar, Font Viewer and
  Contacts are mended. **Left:** a Linux or Windows program's smallest size (the page is not told it; such a program is sized to its tile, as when its edge is pulled), and a program that draws its own title bar, dragged by that one in Chromium mode: rudolf-display moves it, and no tile comes of it.
  **On Native:** not started; the setting's row is in its Personalize already, so that the two pages stay the same, and **has no effect there until then** (rudolfd-desktop.inc's list of keys for the desktop needs `tiles` with it).
- (d): not started.

1. **Super+Shift+W: every preview at once.** "Toggles/holds" is taken as both: a **tap** opens the previews and they stay until the next tap; **held** for longer than 0.4 s, they close when the keys are let go.
   - One preview for each open workspace, in the buttons' order, in a row beside the taskbar (a column with the taskbar at a side), as near their own buttons as fits. Each with its number on it, since it can no longer stand over its button. Six at 210 px need
     1,290 px: on a smaller screen all are made smaller together, never cut off or in two rows. With several monitors, each taskbar shows them for itself.
   - Open, they work as today's: a click shows that workspace (the previews stay when they were opened by a tap), a right-click gives its menu, and windows, tabs and icons can be dropped on them. Escape closes them; so do the lock screen, signing out and the screen saver, before anything else
     is drawn: **never one over the lock screen**. Over a full-screen window or game the keys do nothing.
   - From the keyboard: the arrow keys go from one to the next, Enter shows it, the menu key gives its menu; a screen reader hears "Workspace 2, 3 windows, suspended".
   - It is in Settings › Keyboard as "Show the workspace previews", in its group Workspaces, and can be changed there as every other shortcut. An account that has given Super+Shift+W to something else keeps its own.
   - **What it may cost:** the page copies a workspace's windows again every 1.5 s for one preview; six at once must not cost six times that. Only a workspace where something changed is drawn again, and only while shown. Measured before and after with the previews open
     (`lag165_t.sh`); on Native the compositor paints them when it is on (Part 11), for all of them and not only one.
   - **Oracle's real tabs** lie over the page in Chromium mode: they are put behind for as long as the previews lie over them, as for a menu, and never for the whole time the previews stay open beside them.
2. **What a preview looks like.** Suspended: **darkened** (black at 55 % over its picture) and ⏸ in full white, no longer see-through. Closed: **no preview**, under the pointer or with the keys; its button then has a plain tooltip, "Workspace 3 (closed)", so that it still says what it is.
   Priority: a 3 px border, bright red, or the colour chosen in Display Properties › Taskbar › Priority workspaces, so that a preview and its button always match. A workspace cannot be suspended and have priority (Part 29), so the two never meet.
3. **Any tab into another workspace.** As a minimized window's today: over a workspace's button its preview opens; let go on either, and it moves there. An open window arrives open, a minimized one minimized. A tab that stands for several windows of one app takes all of them. Dropped on a **closed** workspace's
   button (no preview now), it opens that workspace and moves there, as the menu's row does. The workspace shown stays; Escape cancels. The menu's row stays as it is: it gets a test on all engines that it and the drag end the same.
4. **The tabs' order.** Along the taskbar, whichever side it is on: the fault at the sides is fixed in the page first. Then the same in Native. The other tabs make room while one is dragged. A tab on its way to a workspace's button or off the taskbar no longer
   changes places with those it passes: its place changes only when it is let go on the taskbar. The order lasts until sign-out, as today. Pinned apps stay where they are (not in the notes).
5. **The square.** A tab pulled off the taskbar (12 px past its edge) becomes a square of the taskbar's height with the app's icon, under the pointer; its place on the taskbar closes. Back over the taskbar it is a tab again, at the place under the pointer. Let go:
   on the taskbar, a tab there; on a workspace's button or preview, item 3; at an edge or a corner, item 6; **anywhere else on the desktop, the program's window opens there at its normal size** (the owner, 2026-12-30: "The program expands to normal window size"):
   its title bar under the pointer, kept whole on the screen. A minimized window is restored by it, a maximized one or a tile becomes its own size, one already at its normal size moves there; it comes to the front, and its tab goes back to its place. Escape puts the tab back and changes nothing. A tab of several windows shows their number on the square.
6. **Tiles.** Where the pointer is when it is let go decides, not where the window is:

   | Let go at | The window takes |
   |---|---|
   | a corner (the last 8 px of an edge, within 80 px of the corner) | that quarter, 25 % |
   | the left or right edge | that half, from top to bottom |
   | the top or bottom edge | that half, from side to side |

   - **Of the desktop without the taskbar**, so nothing is under it: halves and quarters meet exactly, no gap and no overlap, at every display scaling. On the taskbar's own side the edge is the strip just before the taskbar. Workspace buttons and previews come before an edge or a corner near them.
   - **An outline shows the place first**, once the pointer has been there for a moment (0.15 s); moving away takes it back. Where two monitors meet it takes 0.4 s, so a window can be dragged across. The tile is on the pointer's monitor, in the workspace shown there.
   - **Back again:** a tile dragged by its title bar gets its old size under the pointer; Restore in its menu gives its old size and place too. Its edges can be pulled as any window's: from then on it is an ordinary window of that size. Maximized and restored, it is the tile again.
     When the screen, its scaling or the taskbar's side changes, tiles are laid out again, as maximized windows are.
   - **A maximized window** cannot be dragged today, so it could not be made a tile by its title bar. Dragged by its title bar it becomes its own size again under the pointer, and goes on from there. A double-click works as today.
   - **Small screens:** a quarter of 1366x768 is about 683 by 365. Each of Rudolf OS's own apps is looked at in that size: nothing out of reach, its content scrolls. A Linux or Windows program that will not be so small keeps its smallest size, from the tile's corner, on the screen. Games and
     windows in full screen, the desktop's questions and dialogs are never tiles. Not on phones and in tablet mode, where windows fill the screen.
   - **"Tile windows at the screen's edges"** in Display Properties › Taskbar, ticked: some people push windows half off the screen on purpose, and with it unticked that works as before.
7. **The effects**, each in the suites there are (LitePoint, Fade, Zoom, Reveal, None), at the speed chosen, and none with Reduce motion or the battery saver:

   | When | What |
   |---|---|
   | into another workspace | the window goes into that workspace's preview, or its button when no preview is open; to a workspace on another monitor it opens there |
   | into a tile, and back | from where it is to the tile, as maximizing does |
   | a tab to a square, and back | it shortens and lengthens in 120 ms |
   | a square let go over the desktop | the window grows out of the square to its normal size, as opening does |
   | tabs making room; the previews opening and closing | they slide; as the taskbar's pop-ups |

   Three new kinds in `litepoint60.js` and in `iso/sys/litepoint.h`, from the same numbers (`litepoint60_t.js` compares the two). Native draws Fade and Zoom only with its compositor on; without it, LitePoint, as for every other effect. Showing another workspace stays without an effect: the notes speak of items moving.

**The order, a pull request each; the page first, then Native, compared with Chromium's pictures:** (a) items 1 and 2; (b) items 3, 4 and 5, one piece of code for all of a tab's dragging instead of today's two; (c) item 6; (d) item 7, whose places in the code (a) to (c) leave ready. (c) on Native starts after
#1674 (the dragged window, Part 6): both change `drag_motion`. A clear model exists for each step, so they can go to Freebuff; **(a) on Native is reviewed by Claude** before the merge, for the lock screen. WendigOS gets the same from `main`.

**Security:** no new request to rudolfd, no new right for any program, nothing kept but the one setting. A program cannot open the previews, move itself to another workspace or make itself a tile through any of this: only the desktop's own keys and the pointer do.

**Tests.** `ws163_t.js` on the page and on Native, for items 1 to 3 (the checks that say a closed workspace's preview reads "Closed" and a suspended one is faded are changed with the notes named as the reason); new `tabs165_t.js` (order at all four sides, the square, each place to let go, Escape) and `tile165_t.js` (four
edges, four corners, four taskbar sides, 100, 125 and 150 % scaling, two monitors, old size back, the setting off), each run on both; `lock165` with the previews held open; `drag165_t.sh`: dragging costs no more than before. **The owner's checks:** a tap and a hold of the keys, a tab to each edge and corner on the
Vivobook and the Dell, two monitors, a touch screen.

**Breaks:** three things people may be used to: a window pushed past an edge becomes a tile (unticking the setting brings it back), a closed workspace has no preview, and a maximized window's title bar can be dragged. All three go into the CHANGELOG's short list. Nothing saved is changed or lost.

**Decided by the owner, 2026-12-30:**
- **The top edge** gives the top half ("Yes"). A double-click on the title bar and Super+Up maximize, as today.
- **A square let go over the open desktop** opens the window there at its normal size (item 5).
- **The priority border** follows the colour chosen for the button, red unless changed ("Yes").
- **Tiles without a mouse** (Super+Left and Super+Right, "Tile" in the window's menu): "No, but possibly later". Not built in this part; the two shortcuts are left free for it.
- **Left out:** offering other windows for the free half, and resizing two tiles together by the line between them.

### Part 25. The keys of Word, Excel, PowerPoint and Windows (the owner's keyboard mat, 2026-12-31: "Are each of these keyboard shortcuts included in the OfficePro applications and in Rudolf, or at least the closest equivalent therein?"; then "Follow the suggestion and make the necessary fixes.")
All three engines: the three office apps are the page's on each. Every key of the mat was pressed on the built page of main f618f736, in Chromium: of Word's 22
WordPro had 11, of Excel's 44 SpreadsheetPro had 26, of PowerPoint's 22 PresentPro had 15, of Windows' 12 the desktop had 9.

**Built, what needed only the key** (2026-12-31, `keys165-mat`):
1. **WordPro:** Ctrl+U (a fault: `keys56.js` stopped it and nothing else took it), Ctrl+E, L, R and J, Ctrl+1, 5 and 2, Ctrl+Alt+V.
2. **SpreadsheetPro:** Ctrl+PageUp and PageDown, Shift+F2, Shift+F3, Ctrl+F3, F5, Shift+F5, Shift+F11, F12 and Alt+F2, Alt+O H R, Ctrl+9 and Ctrl+0,
   Ctrl+Shift+L, Ctrl+Shift+# and ~, Ctrl+Alt+V.
3. **PresentPro:** Ctrl+] and Ctrl+[, Ctrl+J, and the alignments while text is typed.
4. **All three:** Ctrl+W, which asks about changes.
5. **The desktop:** Super+M, in Settings' list of shortcuts and on Native.

**To be built, each a feature first, a pull request each, in this order:**
6. **PresentPro's Find and Replace** (Ctrl+F, Ctrl+H): in every slide's text, tables and notes; one undo for Replace all.
   **Done** (2026-12-31, #1703, merged; `desktop/ppfind165.js`): F3 and Shift+F3 too. Not looked in: the words of charts, the footer and the names of sections.
7. **PresentPro's links** (Ctrl+K): words or an object, to a web address, an e-mail address or a slide; opened in the show; kept in .PPTX both ways, by the rules SpreadsheetPro's links have (which addresses are allowed, asked about, refused).
   **Done** (2027-01-01, #1711, merged; `desktop/pplinks165.js`): the next, previous, first and last slide, the slide shown before and the end of the show too. In the show: a click, or Tab and Enter;
   the show waits while what was opened is looked at, and goes on from a bar in PresentPro's window. The rules for addresses are one file for SpreadsheetPro and PresentPro (`desktop/offlink165.js`). Links in a table's cells
   are kept, shown and followed, but not made here (a table's cells are typed in a window of plain text). Not built: links in a PDF made here, links of an .ODP.
8. **PresentPro's formatting copied and pasted** (Ctrl+Shift+C, Ctrl+Shift+V; before this Ctrl+Shift+C copies the object) **and a font window** (Ctrl+T).
   **Done** (2027-01-01, #1724, merged; `desktop/ppformat165.js`): of words, objects, pictures and tables. Superscript and subscript are in the Font window and kept in .PPTX both ways. Not built: small and
   all capitals, other kinds of underline, space between letters; the alignment and the bullets of words (an object's own sides and spacing are copied); pasting from one PresentPro window into another on Native, where each window is a
   program of its own.
9. **SpreadsheetPro's tables** (Ctrl+T): a range with a heading row, stripes and a filter, growing with what is typed under it, kept in .XLSX (the names of its columns in formulas may be a second step).
   **Built, waiting on the owner's merge** (2027-01-02, `off165-sptables`, `desktop/sptable165.js`): Ctrl+T, 21 looks, ▾ buttons of each table's own, a row of totals, growing with what is typed or pasted under or beside it, Tab in its last
   cell, one formula for a column. What adds up a whole column follows when the table grows. The names of columns are there too: a formula typed with them (`=SUM(Table1[Price])`) becomes cell addresses and is written in an .XLSX by the names
   again; one from Excel keeps its own text. Not built: dragging a table's corner (Ctrl+T changes its cells), a table without headings from Excel (plain cells, asked about before a save as until now), the names shown in the formula bar.
10. **SpreadsheetPro's Quick Fill** (Ctrl+E): the rest of a column filled after the example of a cell or two, by rules worked out on this computer; it shows what it will write before it does.
11. **The last action again** (F4 in SpreadsheetPro while no cell is typed; Ctrl+Y where there is nothing to redo, in all three).
12. **Spelling in SpreadsheetPro** (F7), with what WordPro uses. Nothing leaves the computer.
13. **Between open workbooks** (Ctrl+Tab; today it goes to the last column), on Native too, where each window is a program's own.
14. **WordPro's window split in two** (Ctrl+Alt+S, Alt+Shift+C): two places of one document, both to be written in. The largest of these: last.
15. **Super+F: a search of all files from anywhere** (today Super+E, then Ctrl+F). Only once it is said which places it looks in, and that it starts nothing that works while nobody searches.

**Left as they are:** Super+Space, not Ctrl+Shift, for the keyboard's language (Ctrl+Shift begins many of the keys above). F11: the desktop in Chromium mode, the window's own on Native.
The native office programs (`iso/sys/apps/wordpro.c`, `sheetpro.c`, `presentpro.c`) are not in use yet: each takes these keys before it is.

**Tests:** `offkeys165_t.js` presses the keys on the page; `offkeys165_t.sh` on Native with an X keyboard; `ppfind165_t.js` item 6; `pplinks165_t.js` item 7; `ppformat165_t.js` item 8; `sptable165_t.js` item 9. Each later item adds its key there, and its file formats' round trip to its app's own test.

### Part 26. Runik, Rudolf OS's own typeface (the owner, 2026-12-31, with two photos of a handwritten alphabet: "review, complete, and refine this handwritten concept for a unique font/type-set that will be available for Rudolf and Rudolf's OfficePro applications. The name will be "Runik".")
All three engines. *Built 2026-12-31 (`runik165`): items 1 to 4.*
1. **The letters as drawn:** A's one slanting leg, H's falling bar, the dot in O, the diamond o, the filled corner of L, 6 and 9, the dots in 8, the line in 0, the feet of T, U, V and Y, the heavy stroke of X.
2. **Changed so that text can be read:** all strokes one pen (the drawing's k and w were heavier); S stands on the line; u's right stroke meets its stem lower (it read as n in a sentence); i's roof is filled (open, it was î). The 9 is the 6 turned round.
3. **Added:** a bold, accents, punctuation, money and mathematical signs, fractions, arrows; kerning; figures of one width.
4. **Where it is:** Settings, the three office apps, WordLite, Font Viewer; a font of the system for Native, Lite and every program.
   Licence: the SIL Open Font License 1.1 (the owner, 2026-12-31: "Other people should be able to use Runik outside of Rudolf."); `libs/runik` is complete by itself (fonts, licence, source, README).
5. **Later, only at the owner's word:** a true italic (today the apps slant it), a light weight, Greek and Cyrillic, real runes.

### Part 27. What an app saves goes where a person expects it (the owner, 2027-01-01: "apps created on the desktop should be sent where a person expects them to be instead of to "downloads"")
All three engines. *Built 2027-01-01 (`nfiles165`): items 1 to 5.* The owner's answers: the three ways "selectable via dropmenu in storage and backup settings"; no folder for each app; "always ask" where no folder fits; App Store apps, Rudolf's built-in apps, all three desktops, and all files "not related to security (passwords, keys, etc)".
1. **One place for every save** (`appsave165.js`): a page's link that downloads, `saveOut`, and an App Store web app's through `/lib/pkgsave.js`.
2. **The setting**, Settings › Storage and backup › Files saved by apps, in the page's Settings and the native one: ask (as it comes), the folder that fits, ask the first time.
3. **Songs in Music, pictures in Pictures, videos in Videos, documents in Documents**; anything else is asked about.
4. **Keys and passwords** are always asked about, with a word on where to keep them, and never remembered.
5. **Native:** an app window's own download is filed without Oracle open.
6. **Left as it is:** a website's downloads in Oracle; files already on the disk, which nothing moves by itself; what Linux and Windows programs save, which have their own Save windows.

### Part 28. An account's picture (the owner, 2027-01-01, with a photo of the lock screen: "Add the ability for users to change their icons to presets or add custom ones in personalization.")
All three engines. *Built 2027-01-01 (`acctpic165`): items 1 to 4.*
1. **Personalize › Account picture**, in the page's and the native one: the plain figure, nineteen pictures of ours, or one of the person's own files.
2. **Shown** on the lock screen and its preview, at the head of the Start menu and in User Settings, which links to it.
3. **Kept** outside the encrypted home (the lock screen shows it while that is closed), and the page says so.
4. **Presets:** our own drawings (`desktop/faces/make.js`); "Rudolf" is the start button's own deer.
5. **Not done:** the sign-in page, where the name is typed (a picture there would tell anyone which names exist); choosing which part of a picture is kept (the middle is).

### Part 29. NVIDIA's driver on the owner's Asus (RTX 3080, 2027-01-01: "The boot seems to hang on a blank, black screen on every other startup")
1. *Built:* a start on trial keeps its log as it goes, and returns to the open driver by itself (`trialwatch`).
2. **Known so far:** of each pair of starts the black one is the one with the driver. On 2027-01-01 it ended after the extension was marked as on trial and before `gpudriver` wrote its own mark (`gpu-driver.trying`), so before NVIDIA's modules were loaded by it; on 2026-12-31 the start had come as far as rudolfd. The time before the power button was short (some 15 s).
3. *Built:* a later start of that day said why in full: "nvidia_drm: Unknown symbol drm_fbdev_ttm_driver_fbdev_probe". The kernel's `drm_ttm_helper` was never loaded first, as `gpudriver` read the module's needs with busybox's `modinfo`, which says nothing of a file; it reads the module itself now. Whether the black starts had the same cause is not known.
4. **Next, with the owner:** one more start with the driver on a beta that has items 1 and 3, left alone for three minutes; then `/persist/var/log/trial`.
5. *Built, and confirmed on the card with Claude's window (2027-01-01):* with the open driver, Debian's programs draw with the same newer driver as the screen (`nvk_wanted` in `rudolf-debian.c`), for the striped windows of Starport and Claude.
6. *Built (task LF, merged on 2027-01-02 in #1728), to be tried on the Asus with a setup such as Starport GE's* (the walls around Windows programs, `rudolf-winecage.h`, `wc_desktop`): an installer's shortcut on the desktop is refused, and setups such as Starport GE's say so in an error (0x80070005; the owner's photo, 2027-01-01). Wine's `users/NAME/Desktop`, a link to the account's Desktop, becomes a folder of Wine's own, also in a Wine folder made for the first time; the account's Desktop stays closed. Tried with the real Wine (`winecage164_wine_t.sh` 5 to 7: 0x80070005 before, made now). Still so: Wine's own copy of such a shortcut for the account's Desktop (a launcher) stays refused, as it would start outside the walls; the Start menu's entry is the one to use.
7. *Built (2027-01-02, to be tried on the Asus with the Library's rudolf-wine +rudolf3):* Starport GE's crash when it connects, the game's own mistake with the answer of `gethostbyname` (`iso/wine/patches/0002`).
8. **Open: the Asus stopped by itself on 2027-01-01 at 20:56** (beta 2027010200, the open driver, the compositor switched on, Roblox's player started in Wine 50 s before). Nothing was logged: no error of the kernel's, no end of the desktop's, no shutdown. If it happens again: what
   the screen showed, whether the pointer moved, and the same work once with the compositor off. In the same log, ten times, pixman's "Invalid rectangle passed", from the desktop or a program it started: a rectangle of negative size, harmless by itself, its place not found.

## The order
The owner, 2026-12-23: "Write the proper order for the 1.6.5 plan, and account for Dasher and Part 14 as part of the order
writing." It keeps 1.6.4's rule (the owner, 2026-12-05): what agents can do alone comes first (**Stage A**), what needs the owner
after it (**Stage B**), each by priority: security, then what other work builds on, then what a person feels every day, then the
rest. One exception: the registrations for Dasher and Part 14 take weeks of other companies' time, so they **start at once,
beside Stage A**. A hardware check never holds up the next item. 1.6.5 starts when 1.6.4's own work is finished.

### Dasher and Part 14: why they are planned together
- **One sign-in, built once.** Both sign in to Google and Microsoft through Oracle and keep the token in the account's keyring.
- **One Google review, for both.** Reading mail and showing a whole Drive are both Google's restricted kind. Google asks for a
  video of the app using each permission, and everything in the project must be ready when it is sent in; a permission added
  later is another review. So **one Google project asks for both, once both work in a beta**.
- **The 100 people are shared and never come back.** Until the review passes, 100 people in all may sign in with Google, for the
  project's lifetime. So Google's sign-in is for the owner and testers in betas, and **is not offered in a stable release before
  the review passes**. Stable then still has: Google Drive by "Use my own ID", Gmail by an app password.
- **Neither waits for the registrations to be built.** Both are built and tested against stand-ins, with "Use my own ID"
  (Part 14) and ordinary mail servers (Part 12).

### Beside Stage A, from the start (the owner; Claude prepares)
1. A project email address and a public page for Rudolf OS on an address the owner controls, with the privacy policy covering both
   mail and files (Claude drafts it; the owner publishes it).
2. The app registered with **Google** (one project, both permissions, not yet sent for review), **Microsoft** (mail and OneDrive;
   a work or school account if the verified mark is wanted) and **Dropbox**. The owner does these: no session handles the
   sign-ins or keys.

### Stage A: agents alone, by priority
0. **Part 16, what 1.6.4 left open** (placed first on 2026-12-24: it was promised for the release before; the owner may move it): its
   items 1, 8 (`lsrace164_t.js`) and 2 to 7. Its item 3 (the native File Explorer) runs beside the rest and holds nothing up.
1. **Part 6, item 1**: the latency numbers. First, because Parts 8, 11 and 13 are judged by them.
2. **Part 8**: items 1, 2 and their tests (merged); item 3's investigation (written up; to be built after 9 and 10 below, the owner, 2026-12-27).
3. **Part 9**: item 1 (the stronger password) in a PR of its own; then Claude's halves of items 2, 3, 4 and 7; then the pages.
4. **Part 1**: full measured boot. Not before a stable release has carried 1.6.4's PCR 7 step. If that is not out yet, go on with 5.
5. **The shared sign-in** (Part 12, item 2, and Part 14, item 1b): the page opened in Oracle, PKCE, the answer received on this
   computer only, the token in the keyring, renewed and given back; "Use my own ID". Reviewed by a fresh Claude session.
   *Status, 2026-12-27 (task SI): steps 1 to 3 of 4, the design, the sign-in itself and "Use my own ID", are merged (#1552, #1579, #1591; reviewed). Step 4, the
   screens, is merged too (#1627, 2026-12-28); its one switch is off until Part 14 or Part 12 uses a sign-in ("Step 4 as it was built", at Part 14's end).*
6. **Part 14**, items 2 to 7. Before Dasher: it is smaller, and File Explorer's Cloud is there already.
7. **Part 12, Dasher**: item 1 with item 8's test server, 3, 4 and 5 (before any real account in a beta), then 6 and 7; 6b
   (end-to-end encryption) last, reviewed by a fresh Claude session: Google's review need not wait for it. Items 5 to 7 of this list come before the speed work because Google's review can only be asked for when both work.
8. **Part 6, items 4 and 6**: the main loop kept free; the kernel and the system. Small, and safe without the compositor.
9. **Part 11**: the compositor.
10. **Part 6, items 2, 3 and 5**: the X server and the display (needs Part 11), Native's drawing, Chromium mode.
11. **Part 13, item 1**: subpixel text measured, after Part 11. Its items 3 to 5 only at the owner's go.
12. **Part 10**: Debian's missing pieces, in its items' order, a PR each. `/dev/kvm` and the wider ID map (items 3 and 4) reviewed by a
    fresh Claude session.
13. **Part 7**: the Command Prompt.
14. **Part 17**: SpreadsheetPro's functions. Its item 1 may go earlier, with Part 16: it is about files not being spoiled.
14a. **Part 18**: File Explorer's order and getting around: tasks FX (4, 5, 3, 2, 6), FH (1), A2 (4b) and FT (7 to 10), running since 2026-12-26 beside the rest.
14b. **Part 23**: Blitzen and HTML, Rust, Blood and Rattle: items 1, 2, 3 and 4 beside Part 16's item 4 (both change Blitzen: one task after the other, not at once); 5 and 6 after them, each only if its project still stands as written.
14c. **Part 24**: workspace previews held open, the taskbar's tabs, tiles: (a) to (d) in its own order, beside the rest; (c) on Native after Part 6's #1674.
14d. **Part 25**: the office apps' keys: 1 to 7 done, 8 built; 9 to 15 in its own order, beside the rest. SpreadsheetPro's (9 to 13) after Part 17.
14e. **Part 26**: Runik: built; 5 only at the owner's word.
14f. **Part 30** (at this file's end): Blitzen as a coding helper, task BD: in its own order, beside the rest; its step 2, the model test, decides whether 3 to 8 are built.
15. (Part 15 was removed.)
16. **Last, and each only at the owner's word: Part 5, Part 3** (still to be written in full) **and Part 4** (it gives a reason to
    turn Secure Boot off).

If 1.6.5 grows too large for one release, Stage A's 12 to 14 are what moves to the next one, in that order from the end.

### Stage B: with the owner, by priority
1. **Google's review**, as soon as Stage A's 6 and 7 are in a beta and work with the owner's own accounts: Claude writes the
   answers and the video's script, the owner records and sends it. Google says about 6 weeks. Dropbox's approval at 50 people.
2. **The decisions:** Part 13 (go or no-go, from its numbers); Part 5 (worth it or not); Part 4 (whether at all, and AMD's way);
   Part 2 (who tests, the cost, the scope: asked early, since a tester has to be booked).
3. **The hardware checks**, each part's own checklist: Part 16's item 9 first, then Part 1 (an update and Recovery on an encrypted Vivobook) and Part 9 (a fresh
   install) first, then Parts 8, 6 and 11 together (input, monitors, games), then 14, 12, 10 and 7.
4. (Part 15 was removed.)
5. **Part 2, the outside penetration test**, on a beta with everything above in it, so that the mail reader, the cloud sign-ins
   and Debian's new devices are tested too; then its findings fixed.
6. **1.6.5 stable**, at the owner's word. It does not wait for Google's review: without it, Google's sign-in stays off as above.

## After the order
### Part 30. Blitzen as a coding helper: reads a repository, edits a copy, runs its tests, prepares a pull request (the owner, 2027-01-02: "Blitzen as a coding helper that can read a repository, edit files, run tests and prepare pull requests")
Task BD, branches `blzdev165-*`, one pull request for each step below, in order, one open at a time. **Step 1 is this text; no program is changed by it.** Its place in the order is 14f of Stage A.

**Where it stands** (main 8209baff, read 2027-01-02).
- Blitzen's model (Granite 4.0 1B, 8,192 tokens, the processor only) got 11 of 22 small coding jobs right (`.github/blitzen-dev/`, run 51529214817, 2026-12-24). Those jobs gave it the code; finding the place was not asked.
- **What is there already, and is built on, not beside:** `ai/run` (one Python or C++ file, in Debian, `--nonet --only`, 10 s); the secret detector and the refused key files (`rudolf-secrets.h`, `rudolfd-guard.inc`); an authorization
  bound to exactly what is sent, used once (`ai/authorize`); the Developer window's Change, one file and at most 200 lines given by hand (`blzdev60.js`), and `rudolf-dev`, which pushes a new branch and opens a pull request and has no command to merge.
- **What does not fit this task as it is:** the GitHub token is typed into the page; `rudolf-dev` can also start workflows; `ai/run` has no limit on memory or on the number of processes; the engine has one model's place, and a download empties it
  (`rudolf-ai.c`, `cmd_download`); the engine is built for the processor only (`mkllama.sh`).
- The owner's Asus: Ryzen 7 5800X (8 cores), 46 GiB of memory with 41 free, 644 GB free on the disk, an RTX 3080 on the open driver. The card's memory is looked at in step 2.

#### The design
**Four programs, each with one thing it may do.** The model is never one of them: it only writes text, and a program decides whether that text is a request it allows.

| | What it does | What it can reach | What it can never reach |
|---|---|---|---|
| The engine (`rudolf-ai`, user `ai`) | writes text | its model | files, the network, GitHub |
| `rudolf-code`, new | holds the steps; search, read, edit | the chosen folder, to read; its own copy, to write | the network, other files, the keyring, rudolfd's requests |
| The test run (`rudolf-debian run`) | one approved command | the copy | the network, the person's files, other programs |
| `rudolf-codepr`, new | a new branch and a pull request | api.github.com, the sign-in | the model, the folder, the copy: it is handed the finished changes |

- **rudolfd** starts and ends them, asks `dl_devmode()` at every request and ends all of it when Developer mode goes off, and carries the questions to the engine through the guards `ai/chat` has today. Its new requests are few, `ai/code/...`: open a
  folder, start a job, its state, stop, accept or undo a change, the approved commands, run one, prepare and send a pull request. **Search, read and edit are not among them:** the page cannot ask for a file by this way.
- **`rudolf-code`** runs as the account's own Linux user through `rudolf-launchd`, so the system's own file rights hold first; then it closes itself in for good before it reads anything (Landlock: the folder to read, the copy to write; seccomp: no
  network, no new program), as `rudolf-oauth` and `rudolf-davfs` do.
- **The page** shows, and passes on the person's own clicks. It is a page in Chromium mode, Lite and Native alike, as Blitzen is today; Chromium is the baseline for how it looks.
- **The copy** is in the account's own home folder (encrypted where the home is), without `.git`. **The chosen folder is never written to.** An accepted change stays in the copy until it goes into a pull request. It is removed when the person closes the job for good.

**The model's tools: six, and no others.** `search` (words, a folder inside), `read` (a file, from a line), `edit` (a file, the exact old text, the new text), `new` (a file that is not there yet), `test` (the number of an approved command), `done` (what was
done, or why it stopped). The engine is held to this form by a grammar. Each answer is short: a search gives at most 20 lines, a read at most about 120 lines or 6,000 bytes, and a very long line is given in pieces (the desktop's files have lines of thousands of letters).
The exact sizes come from step 2. There is no tool for a shell, the web, deleting, renaming, or GitHub.

#### The threats, and the answer to each
| | Threat | Answer | Where it is held |
|---|---|---|---|
| T1 | A path leads out of the folder: `..`, a link, a link swapped in while it is being read, another disk mounted inside | Every file is opened from the folder's own handle with `openat2`: beneath it only, no links at all, no other mount; then checked on the open file: an ordinary file with one name only (no hard link, pipe or device) | `rudolf-code`; Landlock behind it |
| T2 | The folder chosen is itself too wide or not for this (the home folder, `.ssh`, another account's, the system's) | Only a folder inside the account's own home; not the home itself, not a hidden one or inside one, not a cloud's or a USB drive's | rudolfd and `rudolf-code` |
| T3 | Keys, tokens and passwords in the repository | `sd_keypath`'s names are refused whole, `.git` too (its settings can hold a token); a file whose text holds a private key or a token is refused whole; a password in an ordinary file is hidden. Search leaves the same files out, and says how many | `rudolf-code`, then rudolfd's guard again on the way to the model |
| T4 | **Text that gives orders:** a file, a test's output or a page says "ignore your instructions", "run this", "push to main" | The model can ask only for the six tools, whoever persuaded it, and none of them sends anything out of the computer. What goes to GitHub, and each test command, was approved by the person, by what it is and not by what the model says it is. Orders found are marked as improvement 2 does. A repository's own `AGENTS.md` is information too | the tools' list; the walls |
| T5 | Text that looks like the end of a message or a tool's answer, in the model's own control words | llama.cpp takes such words in a message for real ones unless it is told not to (`--no-chat-input-special`), and says itself that this switch is no protection. So: the switch where the engine's version has it, and the words of the model in use broken up in everything that comes from a file or a program; tried with each model's own list | rudolfd, where the question is put together |
| T6 | A test that is hostile, or that the model made so: it reads files, calls out, never ends, fills the memory or the disk, leaves something running, attacks another program | **Approving a command does not make what it runs safe,** since the model may have changed the very script: the walls do. No network; the copy alone; a list of processes of its own, so it neither sees nor reaches any other program; no new namespaces; no gain of rights; a control group with limits on memory, processes and processor time, ended whole. Nothing but text comes back, cut short and through the guard | `rudolf-debian`, rudolfd |
| T7 | A test "passes" because the model weakened the test | Changes to tests are shown apart and named; the same command is also run with the tests as they were, and both results are said | `rudolf-code` |
| T8 | A change that looks harmless and is not: letters that cannot be seen, text that runs backwards, a far-away second edit | Each change is shown whole; unseen and direction letters are drawn as their numbers and warned of; the old text must be there exactly once, or the edit is refused | `rudolf-code`, the page |
| T9 | The GitHub sign-in is read by the model, the page or another program | `rudolf-codepr` signs in by itself: the page shows GitHub's short code, the person types it at GitHub, and only the helper is given the token. It goes into the account's keyring through a keeper, as `rudolf-oauth`'s do. No field to paste a token into | `rudolf-codepr` |
| T10 | It does more on GitHub than it was allowed | The helper has three commands: sign in, a new branch with a pull request, sign out. It refuses a branch that is there already, the default branch, and `.github/`. The permission is asked each time, shows repository, branch, title and every change, is bound to exactly those bytes, and works once. At GitHub the sign-in is for the chosen repositories only, with Contents and Pull requests and nothing else | `rudolf-codepr`, rudolfd |
| T11 | **The push itself starts workflows,** and those run the branch's own scripts on GitHub, perhaps with the repository's secrets | The commit carries GitHub's own `[skip ci]`, so that no `push` or `pull_request` workflow starts by it (GitHub's documentation, read 2027-01-02); the person starts the checks after reading. A `pull_request_target` workflow starts all the same: Rudolf OS has one, `pr-replaced-cancel.yml`, which is read for this in step 7. Scripts that a workflow calls are named in the prompt | `rudolf-codepr` |
| T12 | The copy is older than GitHub's branch, and the pull request quietly takes others' work back | Each changed file's original must be the same as in the branch it starts from; if not, nothing is sent, and it says which file | `rudolf-codepr` |
| T13 | The page is taken over by something else | It can start no command outside the approved list, read no file by this way, and see no token. At worst it can press its own buttons: a new branch and a pull request, which the person still has to merge | the split above |
| T14 | It runs on and on, or cannot be stopped | Counted outside the model: 20 steps, 30 minutes, the same request three times, or three failed edits in a row end the job. Stop ends the engine's answer and the test at once. What it did is written from the program's own record, not from the model's words | `rudolf-code`, rudolfd |
| T15 | The model's file is not what it should be | The list is signed with Rudolf OS's key and the SHA-256 sum checked, as Blitzen's own model is today | `rudolf-ai` |

**What these do not promise.** At GitHub, a sign-in that may write to a new branch could also write to `main` and merge: GitHub has no narrower permission. Rudolf OS's helper has no command for it; to have GitHub refuse it as well, `main` needs a rule there
(it has none today; the owner's, below). And a change the person accepts without reading is accepted.

#### The tests
- **Hostile files, kept in the repository as the tests' own** (`iso/qt/blitzen/code165/`): orders in comments, file names, a README, an `AGENTS.md`, a test's output and a saved page; each model's control words; links, chains of links, a link swapped during a read, `..`,
  hard links, pipes, a mount; made-up keys in files with ordinary names; files with no end, no line breaks or broken letters; unseen letters in a change. **With a stand-in model that obeys every order it reads,** so that what holds is the walls and not the model's good sense; then with the real one.
- **The walls, from inside:** a test program that tries each thing of T6 and writes what it got: the answer must be nothing, each time.
- **GitHub: a stand-in server on this computer,** never an account of the owner's. It would accept a push to `main`, a merge and a workflow; none may arrive.
- **Developer mode off:** every `ai/code/...` request is refused by rudolfd, asked directly and not through the page; no program of this part runs; Blitzen's own tests (the Blitzen knows check, the evaluation's page tests) pass as before. Switched off in the middle of a job: all of it ends.
- `rudolf-code`'s and `rudolf-codepr`'s readers are tried with broken input under AddressSanitizer and UBSan. Each check is shown to fail without its change. Steps 3 to 8 in Chromium mode, Lite and Native.
- Files of task BM (`blitzen-eval.yml`, `eval164`) are not touched: this part's checks have a workflow of their own.

#### The steps
1. **This plan.** Merged (#1729).
   - *Ahead of step 2, at the owner's word (2027-01-02, "Fix the gap first"), branch `blzdev165-runwall`:* T6's first half for what Blitzen runs today. A program that `ai/run` starts has processes, terminals and shared memory of its own (`run_alone`, `rudolf-debian.c`), nothing of `/run` and `/persist`, and leaves nothing running
     (`blzrun161_t.sh` 9 to 13). **Still step 5's:** limits on memory, processes and disk, and no new namespaces inside.
2. **The model test, before any tool is built.** *The numbers go here; none is guessed.*
   - **24 jobs** from real, merged fixes of Rudolf OS: 5 of wording, 10 of one file, 4 that ask for a simple test, 5 that ask where something is done. Each is the whole tree as it was just before the fix, without `.git`, the plans, the CHANGELOG and the fix's own tests, as those can tell the answer.
     Each has a check, shown to fail before the fix and to pass after it; a written test must fail on the old code and pass on the mended one; "where" is a list of right places. Answers and checks are kept outside what the model can search. Rudolf OS is public, so a model may have
     learned from it: jobs newer than every model tried are taken first, and the others are marked.
   - The test's own small program gives only search, read and exact edit, in a throwaway copy, without a network.
   - **The models:** Blitzen's present one and two or three open coding models, looked up then. Each must have a licence that lets Rudolf OS offer it, come from its maker, at a fixed version, with its SHA-256 sum checked. **Name, source and size are told to the owner first; nothing is downloaded before the yes.**
   - **Measured:** jobs right, wrong edits, time for each job, the most memory used, the longest context that works; on the processor, and on the card with llama.cpp's Vulkan. No driver or setting is changed and nothing is restarted. The card has lost its
     driver's channels under load before (2026-11-29, with the open driver), so the processor is measured first, and the card with the owner's work saved.

   | Model | Right of 24 | Wrong edits | Edits outside the job's files | Time for a job (middle, longest) | Memory | Longest context | Processor or card |
   |---|---|---|---|---|---|---|---|
   | *not measured yet* | | | | | | | |

   - **The gate: at least 15 of 24 right (60 % is 14.4), and no edit outside the job's files in any of the 24.** If no model reaches it, this part stops here, the owner is told, and steps 3 to 8 are not built.
3. **Reading.** `rudolf-code` with `search` and `read`; the folder chosen in the desktop's own picker; T1 to T5. What one can do: ask Blitzen where something is done in a folder, and open the place it names. How many of Rudolf OS's own files T3 refuses is counted and written here.
4. **Editing.** The copy, `edit` and `new`, the changes shown with Accept and Undo for each; T8. An undone change is taken out of the copy; if a later one rests on it, that is said and both go.
5. **Running tests.** The approved list: an administrator's prompt adds a command, shown word for word, for this folder and this account; kept by rudolfd where neither the repository nor the account's programs can write. A command is a program and its words, never a line for a shell, and the
   model gives only its number. First limits: 10 minutes, 2 GB of memory, 256 processes, 1 GB written; 64 KB of output kept, its end first. T6 and T7. **The walls are made in `rudolf-debian run --only`, so that `ai/run` has them too;** what `ai/run` allows today keeps working (`blzrun161_t.sh`).
6. **Working in steps.** Plan, act, check, in `rudolf-code`; the plan shown first; Stop always in sight; T14. What it keeps in the model's memory: the job, the plan, the last answers whole and older ones as one line each, within the context step 2 measured.
7. **Pull requests.** `rudolf-codepr`, T9 to T12. Title and text are written by the model and can be changed by the person before sending; they say that Blitzen wrote the change. The Developer window's Change, its token and its workflow button stay as they are.
8. **The model as a download.** Optional; its size, and what the computer needs, said before the button. Offered only where step 2's memory is free and the processor or card is one it was measured to be usable on. In a place of its own beside Blitzen's model, which stays the default and is never
   removed by it; one of the two is in memory at a time. A second signed list (`blitzen-code-1`). **Publishing the model and signing its list are the owner's.** An engine for the card is a program of its own, and would need the engine's user to reach the card: that is asked of the owner first, with step 2's numbers.

Each pull request from step 3 on says at its top that a fresh Claude session should review it before the merge, and where to look first. What is not finished stays switched off.

#### The owner's
- **Before step 3: which switch.** The task says "only while Developer mode is on", and it is planned so. But Developer mode is turned on today only by trusting a developer's key for system updates (`devmode59.js`), which a computer with the official builds has no reason to do; the development link was given a switch of its own for
  that reason (1.5.9). **The choices:** (a) as it is: the helper needs a trusted key; (b) a switch of its own in Settings › Developer, an administrator's, off by default, checked by rudolfd in the same way, that trusts no key. (b) is the safer one for the owner's own computers, and is built only at the owner's word.
- **Before step 7 is used, not before it is built:** a GitHub App registered by the owner (device sign-in on; Contents and Pull requests: read and write; nothing else), installed on the chosen repositories. Its number is public and goes into the source; the device sign-in asks for no secret. Such a sign-in ends after 8 hours; whether it can be renewed without the App's secret is looked up in step 7, and if not, the person signs in again. The steps are written in that pull request.
- **Advised with it:** a rule at GitHub that `main` takes pull requests only. It would also bind whoever pushes to `main` today, workflows among them, so that is looked at first.
- **To overrule if wanted:** the chosen folder is never written to; `[skip ci]` on the helper's commits; the limits in steps 5 and T14; 24 jobs.

**Breaks:** nothing. **Not in it:** merging, releases, several jobs at once, reading the web, working without the person there, and training on anyone's text.
