# Rudolf OS 1.6.5: started with what 1.6.4's security hardening left for later

1.6.5 follows 1.6.4. This plan was started on 2026-12-06 with the two items the owner moved past 1.6.4 when deciding the
security hardening (`docs/plan-1.6.4.md`, its introduction and Parts 8 and 20 to 23). The rest of 1.6.5 is still to be written.

## Parts
A part's numbered bullet points are its **items**: a reference reads "Part 1, item 2" (AGENTS.md, Terms).

### Part 1. Full measured boot for the encrypted disk (the owner, 2026-12-06: "c in 1.6.5")
1.6.4's Part 8, item 5 seals the disk's key to the TPM against PCR 7 only (Secure Boot on, with Rudolf's key), released with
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
1.6.4's Part 23, item 2) and its section 7 gaps: the boot chain on real firmware, data at rest offline, the desktop page
under live content (the highest-value target), Oracle's and Wine's sandboxes, rudolfd on the wire, removable media, and
physical access.
1. **The owner's decisions:** who tests and at what cost, the scope (section 2 of the benchmark), and the rules (a throwaway
   fork and the tester's own keys, never the official signing path or the owner's keys).
2. **What the project prepares:** a beta built for the test, the benchmark current, a test computer or VM image, and the
   SECURITY.md process (1.6.4's Part 23, item 3) for what the tester reports.
3. **After:** each finding fixed or recorded as accepted in the benchmark's risk register, with a test that would have
   caught it.

### Part 3. Firmware updates for other devices (from 1.6.4's Part 22, item 3)
Docks, touchpads, drives and other devices' firmware through fwupd. 1.6.4 updates only the UEFI firmware and the revocation
list, and only with Recovery's guard. To be written in full when 1.6.5 is planned.
