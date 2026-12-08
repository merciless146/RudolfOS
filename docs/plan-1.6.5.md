# Rudolf OS 1.6.5: started with what 1.6.4's security hardening left for later

1.6.5 follows 1.6.4. This plan was started on 2026-12-06 with the two items the owner moved past 1.6.4 when deciding the
security hardening (`docs/plan-1.6.4.md`, its introduction and Parts 4 and 11 to 14; Parts 8 and 20 to 23 before its renumbering of 2026-12-07). Part 4 (performance limits with Secure Boot off) was added the same day. The rest of 1.6.5 is still to be written.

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
