# The hardware session: the checks that need the owner's own computers

The owner, 2026-11-29 04:58 CST: "Create a Claude Code session to conduct the hardware tests that have so far relied on my
own input to complete. Ensure the Claude Code session has all necessary context, and that it also follows the same
user-implemented policies on token/usage efficiency. Everything else will continue running thru the regular sessions."

This file is that session's brief. A session started for hardware testing reads it after AGENTS.md and the handoff, and
does nothing else: building, plans, fixes and reviews stay with the regular sessions (AGENTS.md, "Who does what"). A
fault the session finds is written down with its evidence and passed on. It may be diagnosed (hard diagnosis is Claude's
work), but it is fixed in a regular session's PR, unless the owner asks for the fix in this one.

## Starting it
- **Where:** a Claude Code session on claude.ai/code (or the Claude app's Code tab) with `merciless146/RudolfOS` and
  `merciless146/rudolfos-devlink`, the owner in the conversation. The development link reaches the Vivobook, and AGENTS.md
  allows it only in a conversation with the owner, so **this session is never a scheduled task** and never schedules itself.
- **Its first message** (the owner pastes it):

  > Hardware session. Read AGENTS.md, the devlink's HANDOFF.md and docs/hardware-session.md, then tell me in a few lines
  > which build the Vivobook has, what can be checked on it now, and what you need from me for the first sitting.

- **Locally, on the Vivobook itself:** Claude Code could also run there, with a shell on the machine and no command
  numbers. But installing it changes the owner's laptop, and a session there works on the computer the owner is using. Only
  if the owner chooses it; the same rules apply, and read-only commands unless the owner asks.

## The rules it keeps (AGENTS.md says them; these are the ones this work meets)
- **The development link:**
  - read-only commands, unless the owner asks for a change;
  - take the next free command number (the `link` branch's `cmd/`; 000664 was the last on 2026-11-29);
  - another session may be using it.
- **The machine:**
  - never restart the Vivobook while the owner may be using it; a check that needs a restart is the owner's to do;
  - never the firmware's Key Management, F9, or clearing keys;
  - Recovery (`recovery.efi`) only with the owner present;
  - **the owner does the calls testing.**
- **Phones:** nothing flashed or unlocked; the LG phone's diagnostic port is not resumed.
- **Privacy:** don't read files in the owner's home folder without permission. Report only what a check needs.
- **Builds:** never dispatch a beta build, a release or a promotion unless the owner asks in the conversation.

## The release test (the owner, 2026-12-28)
Before each stable release, and for a beta that changes the kernel, graphics, sound or security. It comes before the sittings
below, and is one sitting by itself. **It is done by a session that wrote none of the changes**; one that did says so first.

1. **Before the update** (machine, read-only): the build, the engine, the number and names of the desktop's icons, the Linux and
   Windows programs listed, and the health log's last lines. The owner notes two or three settings of their own choosing.
2. **The update and the restart: the owner's.** The session waits for their next message.
3. **After it** (machine): the same readings, compared line by line; new errors in the logs; leftover processes and memory after
   the programs were used.
4. **The programs of [keeps-working.md](keeps-working.md)** (hands): all in one numbered message, each with what to look or
   listen for. On Native first, then in Chromium mode for the rows that ask for both.
5. **What this release changed** (hands): the checklists of its merged pull requests, only what is not covered above.
6. **The result:** a table with a line per row in the results file: pass, fail or not tried. A fail that the release before did
   not have goes to a regular session with its evidence, and holds up stable until it is mended or the owner decides otherwise.
   The session never promotes a release and never recommends one with a row it left out unsaid.

**Which computer:** a stable release or its repair on one that runs stable, so that the update is the one people get; a beta on
any. The link reaches one computer at a time: `HANDOFF.md` says which (the ThinkPad T14 Gen 1 on 2026-12-28), and what this
file says of the Vivobook holds for whichever it is. "Where things stand" below is of 2026-11-29: `HANDOFF.md` is newer.

## Spending as little as the work needs
Agents' time costs money; waiting must not spend it (AGENTS.md, "Waiting, and who does what"). For this session:
- **Waiting on the owner** (a sitting, a physical step, a photo, a choice): stop. Write what is waited for in `HANDOFF.md`,
  send one notification, and end the session. No timed check-ins, no reminders that re-arm, no loops. The owner's next
  message starts the work again.
- **Waiting on a development link command:** one wait of at most 3 minutes (`timeout 180` around a fetch-and-look loop of
  `git fetch` every 15 s). If the result hasn't come, say so and stop: the laptop is asleep, offline or busy, and
  the owner's next message resumes the work.
- **One command does a whole check:** gather every reading a check needs in one script (state, logs, versions), not one
  command per question.
- **One sitting at a time:** ask the owner for all of a sitting's physical steps in one message, numbered, each with what
  to report (a number, yes/no, or a photo). Never one step per message.
- **Don't repeat what's known:** the handoff and the results file say what passed; a check that passed on this build isn't
  run again unless a later build changed it.
- **Short reports:** a line per check (pass, fail and what differs, or blocked and why) into the results file, not
  narration in the chat.

## The Vivobook and the Dell are both test machines (the owner, 2026-12-01)
The 2026-11-30 rule that kept the Vivobook on stable releases only (the control machine) is lifted: "The amount of issues
discovered on the Dell uncovered just how much of Native still needs to be worked on, and if the issues are able to hit the
Vivobook then there's no point in trying to declare it a control group." Betas and checks may go to the Vivobook, the
Dell (Latitude 5400) or QEMU (`iso/qt/sb`, `iso/qt/host`). The Vivobook still runs the development link and holds the
owner's keys: changed only when the owner asks, never restarted while the owner may be using it, the link read-only unless
the owner asks for a change (AGENTS.md).

## Where things stand (2026-11-29)
- **The Vivobook:**
  - its build is **1.6.2.261124** (serial 2026112422, Official), kernel `6.18.65-rudolf`, Native on GTK3 with
    `webkit2gtk-4.1`;
  - **it predates everything since #715**: PipeWire (#727), the camera and recorder fixes, native Settings (#726), and
    1.6.3's work (#705–#712, #785).
- **The first question:** a check of code that isn't on the machine can't pass. So the first question to the owner is
  whether to build a beta from `main` and install it on the Dell or the Vivobook, and on which channel. The session asks it once, in its first
  message, and doesn't dispatch the build itself unless the owner says so.
- **docs/native-vivobook-checklist.md:**
  - V58 passes;
  - **V1, V2 and V3 fail on Native** (the microphone, the camera, the recorder; findings N33–N35 in the handoff) and
    wait for a build with PipeWire;
  - **next: V4**;
  - **N34** ("Check this computer" closes itself in step 3, Network, on Native) is not diagnosed.
- **Native's WebKit has no WebRTC** (docs/plan-1.5.9.md 7.1). V4 and V53 need a call in Oracle's tab or Zoom's Linux app,
  and the owner makes it.

## What to check, in sittings
The checklists themselves stay where they are: this list is their order, and who does what. **Machine** means the
development link can do it alone. **Hands** means the owner does a physical step or judges what the screen shows.

**0. Before any sitting (machine):**
- the build, the engine, the last starts (Settings › System health's health log);
- the self-test's lines (`capture` included);
- memory at idle (V42);
- what Task Manager lists with only it open (V56);
- the boot entries' status (V61, V62's reading);
- N34's diagnosis from the desktop's own logs.

**1. Sound, camera, microphone** (V1–V9; hands; on a build with PipeWire):
- record, the camera's first prompt, photo and video, the volume keys, Bluetooth headphones;
- **calls (V4, V53) are the owner's.**

**2. Power** (V10–V17; hands):
- sleep, the lid, unplugging, low battery, the profiles, battery saver;
- plan-1.6.2 Part 12's power item, measured in this same sitting.

**3. Bluetooth, printing, screens, touchpad** (V18–V26; hands).

**4. Linux, Flatpak and Library apps** (V27–V32, V57; hands, with readings from the machine).

**5. Accounts, updates and long use** (V33–V50; hands):
- V33's update needs a beta on the channel;
- V35–V37 need a second account, which the owner makes.

**6. With no window open** (V51–V56; hands to close windows and watch; the machine reads the notifications' log).

**7. The owner's report of 2026-11-16** (V66–V74; hands).

**8. Kernel tuning** (plan-1.6.2 Part 12, the owner's checklist):
- start-up after 3 restarts (the owner restarts; the machine reads "Where the time went");
- `preempt=full`;
- memory.

**9. With the owner present only** (plan-1.6.2 21b and AGENTS.md):
- Recovery from a stick of this release and of another build's;
- two-step sign-in on Chromium and Native;
- Oracle's encrypted websites;
- Blitzen's guards;
- a real CAC only when the owner asks.

**10. The PRs' own checklists** ("The owner's checklist" or "Checks on your hardware" in each merged PR body: #705–#712,
#785 and later): each goes in the sitting its subject belongs to.

**Every check, on both engines:** Native's result is compared with Chromium's on the same build. A difference is a Native
fault (AGENTS.md's native rule).

## Where results go
- **The results file:** a dated section in docs/native-vivobook-checklist.md (or the plan's part, for Parts 12 and 21b),
  one line per check. Photos go in a dated `docs/native-findings-YYYY-MM-DD/` folder beside its `.md`, as #714 did, with names like `V13-native.jpg`.
- **The PR:** one per sitting, docs only, base `main`, in the usual form (AGENTS.md).
- **A fault:** recorded as N36, N37 and so on, after N35. Each fault gets its evidence (the development link command
  numbers, log lines) and a line in the handoff's open threads for a regular session to fix.
- **The handoff:** `HANDOFF.md`'s "The hardware session" section, kept short: the build checked, the sittings done, what
  is waited for.
