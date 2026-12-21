# Dual boot with Windows: the real-hardware test

The owner's test of Rudolf OS beside Windows on a real computer, for the next beta (written 2026-12-21). Everything here has
passed in QEMU with a stand-in Windows (`iso/qt/sb/beside63_q.py` 41/41, `besidecrypt164_q.sh`, `shrink164_q.sh`); none of it
has been checked on a real Windows computer. QEMU cannot check real Windows, Microsoft's signed start-up files, BitLocker,
Fast Startup, updates and rollback on such a drive, or 4K-sector drives: those are what this test is for.

It gathers the checklists of 1.6.3 Part 12 item 3 (#884), 1.6.4 Part 5 items 1 to 3 (#1223, #1257, #1276) and Part 20 item 2
(#1307 and track DP's page). Stage B items 5 and 13 of `docs/plan-1.6.4.md` point here.

## Before you start

- **Computer:** the Dell (Latitude 5400) or the Asus desktop, with Windows 10 or 11 installed, UEFI, Secure Boot **on**. Not the
  Vivobook: it holds the owner's keys and the development link.
- **Beta:** the newest beta that has track DP's PR in it (File Explorer asking for the administrator on the Windows partition).
  Without it, everything except section F can still be done; F waits.
- **A Rudolf OS USB stick** made from that beta.
- **Time:** about two hours for A to E; F and G about 30 minutes each. G needs you at the computer the whole time
  (AGENTS.md: Recovery is tested only with the owner present).
- **Record as you go:** for each numbered step, pass or fail, and for a failure a phone photo of the screen. At the end, in
  Rudolf OS, Settings › System health › Report a problem, and give the report's name in the conversation.

## A. Prepare Windows (in Windows)

1. Back up anything on the computer you can't lose.
2. If BitLocker is on (Settings › Privacy & security › Device encryption, or Control Panel › BitLocker): write down the
   recovery key (also at aka.ms/myrecoverykey). Changing the start order can make Windows ask for it once.
3. Turn off Fast Startup: Control Panel › Power Options › Choose what the power buttons do › Change settings that are currently
   unavailable › untick **Turn on fast startup** › Save.
4. Disk Management (right-click Start) › right-click C: › **Shrink Volume** › shrink by at least 40 GB (32 GB for Rudolf OS, the
   rest to grow into in E). Leave the space **unallocated**: don't make a partition in it.
5. Take a photo of Disk Management's layout. Section D compares against it.

## B. Install beside Windows (from the stick)

1. Start from the stick (the firmware's one-time boot menu: F12 on the Dell). Secure Boot stays on.
   **Pass:** Rudolf OS starts with no Secure Boot warning.
2. Settings › Update and recovery › **Install beside…**. Pick the internal drive.
   **Pass:** it lists Windows' partitions and the free space; nothing is written yet.
3. Space for Rudolf OS: **32 GB** › **Show the plan with this size**.
   **Pass:** the plan shows Rudolf OS's partitions in the free space, with about 8 GB left free right after them.
4. **Install beside**, then confirm.
   **Pass:** it finishes with "Rudolf OS is installed beside the other systems"; progress shown throughout.
5. Remove the stick and restart.
   **Pass:** Rudolf OS starts from the drive by itself, with Secure Boot on.
6. Sign in, make a test account's file in Documents, restart.
   **Pass:** the file is still there.

## C. Switching between them

1. Settings › Update and recovery › Restart into (and its Boot menu).
   **Pass:** Windows is listed with its own Restart into button.
2. **Restart into** Windows.
   **Pass:** Windows starts (if it asks for the BitLocker recovery key once, type it and note that it asked). Windows works
   normally: sign in, open a file, connect to Wi-Fi.
3. Restart Windows normally.
   **Pass:** Rudolf OS starts (it starts first), not Windows.
4. The power menu's **Restart into Windows**.
   **Pass:** it starts Windows once; the next restart is Rudolf OS again.
5. The firmware's own boot menu (F12): both Windows Boot Manager and Rudolf OS are there and each starts.
6. In Windows: Windows Update installs whatever is waiting, restarts as it likes.
   **Pass:** after Windows' update, Rudolf OS still starts first and Windows still starts from Restart into.

## D. Windows untouched (in Windows)

1. Disk Management compared with A5's photo.
   **Pass:** Windows' partitions have the same sizes and letters; Rudolf OS's partitions are in the former free space.
2. Command Prompt (admin): `chkdsk C:` (read-only).
   **Pass:** no errors.

## E. Make Rudolf OS larger

1. In Rudolf OS: Settings › Storage and backup › **Make Rudolf OS larger…** › all the free space right after it (about 8 GB).
   **Pass:** "Rudolf OS is larger" (or "at the next start"); Storage and backup shows the new size after a restart; the test
   file is still there.
2. Windows still starts from Restart into, and D1's check still passes.

## F. Open the Windows partition from Rudolf OS (needs track DP's beta)

1. As an administrator: File Explorer › the Windows partition (with a shield).
   **Pass:** the administrator's prompt opens; after the password, the Windows files show.
2. Copy a photo from Windows' Pictures to your Rudolf OS Pictures; open it.
3. Save a new text file onto the Windows partition; delete it.
   **Pass:** it goes to the Trash; restore it; delete it again and empty the Trash.
4. Sign out, sign in as a standard account, open the Windows partition.
   **Pass:** the prompt asks for an administrator's name and password; the first account's window is closed.
5. Guest: **Pass:** the Windows partition doesn't open (no prompt offered).
6. A wrong password three times. **Pass:** said plainly, then a wait before trying again.
7. In Windows, turn Fast Startup back **on**, then Shut down (not Restart). Start Rudolf OS and open the Windows partition.
   **Pass:** it opens **read only**, with a banner saying why (Windows wasn't shut down fully). Turn Fast Startup off again
   afterwards.
8. The same in a website's file chooser (Oracle: any site's "add a file") and in Emu's places.
9. In Windows: the text file from step 3 and the photo are as expected; `chkdsk C:` no errors.

## G. Make Rudolf OS smaller (Recovery mode; you present)

1. A backup first: Settings › Storage and backup › **Back up everything…** to a second USB stick or another drive.
2. Restart into Recovery mode (the boot menu's Recovery mode entry). Storage and backup › **Make Rudolf OS smaller…** › by 4 GB ›
   the administrator's password.
3. Restart in Recovery mode when asked.
   **Pass:** it says done; Rudolf OS then starts normally with every file; in Windows, Disk Management shows 4 GB unallocated
   right after Rudolf OS's partition.
4. Normal start: **Pass:** a request to shrink doesn't run outside Recovery mode.

## H. Encrypted install beside (a second round)

1. From the stick: Settings › Update and recovery › **Remove Rudolf OS from this drive…**.
   **Pass:** "Rudolf OS was removed"; in Windows, Disk Management shows the space unallocated again and Windows' partitions as in A5.
2. Install beside again (B2 to B4) with **Encrypt Rudolf OS's partition** on: a passphrase twice; write down the recovery key
   shown and type it back.
3. Restart. **Pass:** the passphrase is asked at the start of Rudolf OS (not Windows); a wrong one refused; the right one starts it.
4. Make it larger (E1) with the passphrase. **Pass:** larger; the passphrase still opens it.
5. Restart into Windows and back (C2, C3). **Pass:** Windows never asks for Rudolf OS's passphrase.
6. G with the encrypted partition (owner present). **Pass:** as G3.

## I. Finish

1. Keep Rudolf OS beside Windows, or remove it (H1), whichever you prefer.
2. Report a problem in Rudolf OS (Settings › System health), then give the results (pass/fail per step, photos of failures, the
   report's name) in a conversation. Each failure becomes a fix with a test before 1.6.4 goes stable.
