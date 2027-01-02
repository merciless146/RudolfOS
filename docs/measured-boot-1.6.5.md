# Full measured boot for the encrypted disk (1.6.5, Part 1): the design

Written 2027-01-02, before any program is changed (`docs/plan-1.6.5.md`, Part 1, step 1). What is said to be *measured* was
measured on that day in QEMU, with the start-up files of stable 1.6.4 (release 2026122816) and of beta 2027010200, and can be
measured again: `iso/qt/sb/pcr165_q.py` (the starts) and `iso/qt/host/pcrpol165_t.py` (the policy), both run by
`measured-boot-check.yml`. What is not measured says so.

**The rule above all.** Any mismatch, missing file or doubt falls back to the passphrase, with a plain line saying why. The start-up
never refuses to start over it, the passphrase and the recovery key are never removed, and an existing seal is never changed before
the new one has opened the disk once.

## In short

- Since 1.6.4 a PIN can open the encrypted disk through the computer's TPM chip, if Secure Boot is as it was (the TPM's register
  PCR 7). 1.6.5 adds: and only for a start-up file that a Rudolf OS release signed for this, and only before the system has started.
- Each start-up file carries its own small signed statement of what the TPM will have measured (the *policy*). An update brings a new
  file with a new policy inside it, so there is never a second file that could be out of step.
- The PIN is still typed. The passphrase and the recovery key always work.
- It is off until a release carries a policy **and** the person turns it on. The policies need one new key, which only the owner makes.

## 1. What is measured today

The TPM's registers (PCRs) start at zero and can only be extended, never set. Two matter here.

| Way of starting | PCR 7 (Secure Boot and who signed) | PCR 11 (the start-up file's contents) |
|---|---|---|
| Firmware → shim → menu → `rudolf.efi`, 1.6.4 | `11d4f0bd…` | `df19e350…` |
| the same, beta 1.6.5 | `11d4f0bd…` | `c6c1d426…` |
| Recovery mode (`recovery.efi`), 1.6.4 | `11d4f0bd…` | `4dd6bd64…` |
| Recovery mode, beta 1.6.5 | `11d4f0bd…` | `52112fb2…` |
| Another entry of the menu (*Check this disc*) | the same | the same as `rudolf.efi` |
| The same files on a USB stick | the same | the same as `rudolf.efi` |
| The menu starting a program signed by Ubuntu | differs | nothing |
| `rudolf.efi` signed by another key the computer trusts | differs | the same |
| Secure Boot off | differs | the same |
| `rudolf.efi` missing | the same | Recovery's: the menu starts Recovery |
| After a handover (kexec) to a slot's kernel | unchanged | unchanged |

(The values are QEMU's firmware with the releases' own files; PCR 7 is different on every model of computer.)

**By what.** The firmware measures Secure Boot's state and lists into PCR 7, and shim adds the certificate each program was trusted
through. systemd's stub, the first part of `rudolf.efi` and `recovery.efi`, measures the file's sections into PCR 11, each as its
name and then its contents, in this order: `.linux`, `.osrel`, `.cmdline`, `.initrd`, `.sbat`. Nothing in Rudolf OS measures
anything itself, and nothing uses PCR 11. (Oracle's website key uses PCR 7 and PCR 14.)

**What follows from it:**

1. **PCR 11 can be worked out from the file alone.** The value predicted from the sections was the one measured in all four cases,
   and systemd's own `systemd-measure` gives the same. So the build can sign it without a TPM.
2. **PCR 7 already keeps out every program not signed by Rudolf OS.** It cannot tell one Rudolf OS file from another: an old version,
   Recovery and a stick all look the same. Nor can it tell the start-up from the running system. Those two are what PCR 11 is for.
3. **A stick and the drive look the same in PCR 11 too**, if they hold the same release. Only saying "the start-up is over" (section
   2, point 4) closes the TPM to a system started from a stick.
4. **The disk is opened only by a kernel the firmware started.** A slot's kernel gets the disk's key handed over and asks the TPM
   nothing. So the file whose policy counts is the one in the EFI system partition, never the slot's kernel.
5. **Two files of one release differ.** The boot image (`boot.iso`) and the install disc are put together in two steps of the release
   workflow, with their own version text, so their PCR 11 differs. Each file must be signed for when it is made.

## 2. The design

**1. The policy travels inside the start-up file**, in systemd's own section for it, `.pcrsig`. The stub does not measure that
section (measured: PCR 11 is the same with and without it), and puts its contents where the start-up finds them,
`/.extra/tpm2-pcr-signature.json` (measured). `rudolf.efi` is always replaced as one file, so the policy and what it speaks for cannot
be separated by a power cut. Secure Boot's signature covers it as well. It takes about 1 KB; the partition has 2.3 MB free.

Not chosen: a policy file beside `rudolf.efi` (a second file that can be missing or old); PCR 4 (it has no signed form, so every update
would have to seal again); a value kept in the TPM's own memory (it needs the TPM's owner password and wears the chip).

**2. What is signed.** The SHA-256 policy "PCR 11 has this value", followed by the words `rudolf-os start 1`, with an RSA-2048 key of
its own. The number is a *generation*, like the one in the `.sbat` line: if a release must be withdrawn, later releases sign for
generation 2, and a seal made for 2 no longer opens for any file of generation 1. No new key is needed for that.

**3. What the seal asks for.** A new secret, sealed in the TPM with a policy of three parts, in this order:

1. PCR 11 is what a policy signed by Rudolf OS's policy key, for this generation, says (`PolicyPCR`, `PolicyAuthorize`);
2. PCR 7 is as it was when the PIN was set (`PolicyPCR`), as in 1.6.4;
3. the PIN (`PolicyAuthValue`), counted by the TPM, as in 1.6.4.

Tried against a TPM in software, with every digest worked out by hand as the build and the start-up will: 15 of 15. The next release,
Recovery and a step back open with the same seal. Another key's policy, another generation, another file's policy, a changed PCR 7 and
Secure Boot off are refused, **and none of these costs a PIN try**.

The secret opens keyslot 3 of the disk; a token `rudolf-tpm2-signed` (id 3) in the disk's header names it, with the policy key's public
half and the generation. 1.6.4's seal is keyslot 2 and token 2, and 1.6.4's start-up ignores token 3. Changing the header's public key
gains nothing: the TPM holds the key's name inside the sealed policy.

**4. "The start-up is over."** Once the disk is open, and in every case before the start-up hands over or starts the system, it extends
PCR 11 once with fixed words. From then until the next restart the TPM refuses this seal to everyone (measured with the policy).
An administrator, a program that became root, or a system started from a stick cannot use it even with the PIN.

- It is said at **every** start of a file that carries a policy, also where nothing was turned on: otherwise a stick of the same
  release would leave the TPM open. Nothing else uses PCR 11, so nothing else notices.
- If the TPM refuses it, the start goes on, and the start's log and System health say so.
- So the running system cannot try a new seal itself. It is proved at the next start (section 4).

**5. No seal without SHA-256.** Some TPMs keep their registers in SHA-1 only. Then no seal is made, and the page says why.
The same where the firmware never extended PCR 7 (still zero). Built first, for 1.6.4's PIN too (branch `pcr165-bank`): a PIN set
before on such a computer keeps opening the disk, and Settings says that it is not tied to Secure Boot.

**6. The handover keeps its own empty start-up image.** With `.pcrsig` the stub gives the kernel a small extra image, and leaves the
firmware a note of where it was. 1.5.9 found that such a note could stop the next kernel at once (`rudolf-kexec.c`). It did not happen
here in any of seven handovers that had the note, with or without the cure. The cure is cheap and already in `recovery.efi`, so every handover from a
file with a policy gets it.

**7. The chip's wires.** On computers whose TPM is a chip of its own, the secret crosses wires that someone with the computer open could
read. 1.6.4 left the remedy, an encrypted session, to 1.6.5. It needs elliptic-curve arithmetic in `rudolf-unlock` and gets a pull
request of its own, after the rest works. Until then the page's help says so.

## 3. The policy key

- RSA-2048, made by the owner offline, like the Secure Boot key. The private half is only the secret `RUDOLF_PCR_KEY` in GitHub's
  `release` environment and the owner's offline backup. The public half is `iso/boot/sb/pcr-policy.pub`. No session handles the private
  half. The steps to make it come with step 2's pull request.
- **While the secret is missing, a release is built exactly as today**: no section, no policy, and the page offers nothing. If the
  public half is there but the secret is not, the build goes on and warns.
- `mkefi.sh` signs, since both places that make start-up files call it. It then works PCR 11 out again from the **finished** file and
  checks the signature with the public half. A file whose policy does not match itself stops the release.
- It is not the Secure Boot key. Someone who stole only one of the two could not make a file that the TPM opens the disk for.
- Betas and stable use the same key, so changing channel never asks.
- Replacing it: for a while releases carry two policies, one by each key. Computers seal again for the new one when the PIN is next
  typed for that. Then the old one is dropped.
- A build of one's own (Developer mode) has no policy: it asks for the passphrase.

## 4. Turning it on, and off again

Settings › Security › Drive encryption, under 1.6.4's PIN. Off by default; an administrator's.

| Step | What happens | If the power is cut here |
|---|---|---|
| 1 | Checked first, nothing changed if any fails: Secure Boot on; SHA-256 registers; **both** start-up files in the drive's partition carry a policy that is right for them; PCR 11 at this moment is what this start must have left | nothing was changed |
| 2 | The passphrase (or the recovery key) and the PIN are typed. Where a PIN was set in 1.6.4, it must be that PIN | nothing was changed |
| 3 | The new secret is sealed, keyslot 3 added, then token 3. Keyslots 0, 1 and 2 are not touched | at most a keyslot without a token: never used, removed at the next start of the system |
| 4 | "It is used from the next start." | the old seal still works |
| 5 | Next start: the PIN opens the disk through the new seal. The start-up leaves a mark on the opened disk | no mark: step 5 again at the next start |
| 6 | The running system sees the mark and removes 1.6.4's seal (token 2, then keyslot 2) | a token or a keyslot is left over: removed at the next start |

- **If the new seal does not open at step 5**, the start-up says why, and the PIN still opens the disk through the old seal. After
  three such starts System health says that the new seal does not work on this computer, and offers to take it out.
- The old seal has to go in the end: while it is there, whatever it allows is still allowed.
- **Back to 1.6.4's way:** the same page, with the passphrase and the PIN. The PCR 7 seal is made and tried at once (the running system
  can do that), and only then is the new one removed.
- **Changing the PIN** makes a second new seal beside the first, in a free keyslot, by the same table.

## 5. Every way of starting, with it on

| What happens | What the person sees |
|---|---|
| A normal start | The PIN. |
| **An update.** The new system goes into its slot, with its own `rudolf.efi` beside it. Restart: the old file opens the disk (PIN), puts the new file in place and restarts through the firmware; the new file opens the disk with its own policy | The PIN twice for that one update, with the line 1.6.4 already shows about it. Never the passphrase |
| **An update without that second restart** (its kernel is the one running, or the partition has no room and it is handed over to): the start-up file in place, with its own policy, stays | The PIN once |
| An update whose file has no policy, or a wrong one (the secret was missing that day) | Before the restart, Update says that the next start will ask for the passphrase. Then the passphrase, with the reason |
| **A step back** to a version with a policy | The PIN |
| A step back to a version without one (1.6.4 or an early 1.6.5) | Settings says so before the restart. Then the passphrase; those versions cannot say why. Going forward again: the PIN |
| **Recovery mode**, from the drive | The PIN, by Recovery's own policy. The official system gets the disk's key handed over, as today |
| Recovery mode from a stick, opening this computer's drive | The PIN, if the stick's release carries a policy; otherwise the passphrase |
| A stick's own system | Nothing of this computer's drive is asked for, as today |
| **Firmware updated, or Secure Boot's lists changed** | The passphrase, with 1.6.4's line; Settings offers to set the PIN again |
| Secure Boot turned off | The passphrase, with the reason |
| The mainboard replaced, the TPM cleared, or the drive in another computer | The passphrase or the recovery key, with the reason |
| Too many wrong PINs | The passphrase, with 1.6.4's line |
| Started from BIOS, or the firmware does not measure | The passphrase, with the reason |

### An interrupted update

The policy adds no step to an update, so no new moment where a power cut matters. The moments there are:

| The power is cut | Then |
|---|---|
| while the new system downloads | the old one starts: PIN |
| between taking out the old `rudolf.efi` and naming the new one | the menu starts Recovery (measured), which has its own policy: PIN. The start-up files are put back from Settings, as today |
| after the new file is in place | the new file starts with its own policy: PIN |
| during a handover | the next start is a normal one: PIN |
| just after a PIN was typed, at any time | the TPM may count one try (measured: one, never more). It forgets it with time, as it does wrong PINs |

## 6. What the start-up says when it cannot use the seal

One line, then the prompt for the passphrase or the recovery key. The checks are made in this order, and none costs a PIN try.

| Found | The line says |
|---|---|
| no policy in this file | This version of Rudolf OS carries no signed statement for the TPM, so the PIN cannot be used with it. |
| a policy that cannot be read, or for another key or generation | The signed statement in this start-up file is not one this computer accepts, so the PIN cannot be used. |
| PCR 11 is not what the policy says | What the TPM measured at this start is not what Rudolf OS signed, so the TPM keeps the key to itself. If you did not change the start-up files yourself, put them back in Settings once the disk is open. |
| PCR 7 changed | 1.6.4's line. |
| no TPM, or locked | 1.6.4's lines. |
| the seal opens but keyslot 3 does not | 1.6.4's line for keyslot 2. |

## 7. What it protects against, and what it does not

| Threat | Today (PCR 7 and the PIN) | With this |
|---|---|---|
| The drive taken out, or the laptop stolen without the PIN | protected | the same |
| A start-up program not signed by Rudolf OS asks the TPM | refused (measured) | the same |
| An **old Rudolf OS** with a known fault is started to get at the key, by someone who knows the PIN | allowed | refused if it has no policy (every release up to now) or is of a withdrawn generation |
| A program that became root, or a system on a **stick**, asks the TPM with a PIN it watched | allowed | refused: the start-up has said that it is over |
| Another disk put in the drive's place, so that Rudolf OS starts on the attacker's files and asks for the real one's key | the PIN stands in the way | also refused once that system runs |
| The Secure Boot key is stolen | the thief's file could ask, and needs the PIN | also needs the policy key |
| The policy, the token or the header changed on the drive | – | opens nothing; the passphrase is asked for |
| **Not solved:** a false prompt that collects the PIN or passphrase | the PIN alone is worth nothing without this TPM and this start; a passphrase is | the same |
| **Not solved:** reading the memory of a running computer; a program that is root while the disk is open | – | the same |
| **Not solved yet:** the wires of a separate TPM chip | open to someone with the computer open | until section 2, point 7 |

Other files that someone could put beside the start-up files (systemd's "credentials" and "add-ons") are measured into PCR 12 and not
used by Rudolf OS. They are not part of the seal; step 3 tests that none of them can take the policy's place.

## 8. The tests

**Now, with no program changed:** `pcr165_q.py` (14: the table of section 1, the handover, `.pcrsig`) and `pcrpol165_t.py` (15: section
2, points 2 to 4). They are run again when the stub, the bundle's maker or the handover changes.

**With step 2:** the signer's value against the one measured, for both files and both places that make them; a policy that does not
match its file stops the build; without the key, the files are byte for byte those of today; a private key never in the output or the log.

**With step 3**, in QEMU with OVMF and swtpm, each beside the same start without the change:

1. every row of section 5, and every line of section 6;
2. the power cut at every row of section 4 and of "An interrupted update", each followed by a start that opens the disk;
3. at the end of each, keyslots 0 and 1 unchanged and both keys still opening the disk;
4. after the start, root with the PIN refused; the same from a stick of the same release;
5. broken and hostile policies, tokens and files beside the bundle, with AddressSanitizer and UBSan on the readers;
6. a computer with nothing turned on, and one with only 1.6.4's PIN: as before.

**What QEMU cannot show** (the owner's checklist, on the Dell and the Vivobook): that their firmware measures as QEMU's does (step 4.1
checks it before anything is sealed), the time their TPM takes, an update and Recovery with the disk encrypted.

## 9. The pull requests

Each is whole and fit for a release; until the last, nothing of it can be turned on.

1. This design and its two checks.
2. Signing and checking in `mkefi.sh`, with test keys; the release workflow's step, idle without the secret; the owner's steps to make the
   key.
3. The start-up: reads the policy, tries the new seal, says that it is over. Without token 3 only the last is done, and only by a file
   that carries a policy.
4. The helper and rudolfd's requests: turn on, off, status, the mark and the old seal's removal.
5. The page, in the three desktops and all the languages; Update's and the step back's warnings.
6. The encrypted session for separate TPM chips.

## 10. For the owner to overrule

1. **The PIN is always needed.** systemd can also open a disk with no PIN at all; then a stolen laptop opens its own disk, and only the
   sign-in protects it. Not offered here.
2. **Off by default**, also for someone who already uses 1.6.4's PIN: it is offered, never switched on by an update.
3. **1.6.4's seal is removed** once the new one has opened the disk. Keeping it would make a step back to 1.6.4 more comfortable and
   take away most of what this part gives.
4. **"The start-up is over" is said at every start** of a file that carries a policy, for everyone.
5. **Betas and stable share one key.** With two keys a beta could not open a computer that seals for stable only, but changing channel
   would mean sealing again.
