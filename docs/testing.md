# Testing rules for Rudolf OS

Written on 2026-11-10 (plan 1.5.8, item 5.4), after the Lite desktop engine passed every check and then closed as it
started on the first real computer it reached.

## Anything that changes how the computer or the desktop starts

This covers the start-up (initramfs/init), rudolf-init, the session, the desktop engine, the shell, the display
(Xorg, Xvfb, rudolf-display), system updates and the boot files.

1. **The fallback comes first.** Before the change itself reaches a computer, there is a way back that needs no
   working desktop, and it is tested: a failing desktop engine gives way to the standard one (qt/host/deskfall57_t.sh),
   a system slot that cannot start gives way to the previous one (qt/host/startfall57_t.sh), and a stick's rescue system to it when none can (startfall58_t.sh), Recovery mode starts the
   installed system with safe settings (1.5.9: from recovery.efi, only the official system/r once checked,
   qt/host/recoveryefi59_t.sh, and in QEMU with Secure Boot, qt/sb/recovery_sb_t.sh), and Ctrl+Alt+Backspace starts the safe desktop (qt/host/desksafe58_t.sh).
2. **Test it from the system itself, not from the build machine.** A program run on the release machine finds that
   machine's libraries. Run it from the built layer (a chroot of base.sfs, as webkit-check.yml does), so a library it
   opens while running (dlopen: graphics, sound, plug-ins) and the layer lacks fails the check. ldd does not see those.
3. **Test it on the real graphics path.** Xvfb and LIBGL_ALWAYS_SOFTWARE hide what the GPU path does. Before such a
   change reaches the test laptop, it runs once on Xorg with a GPU (QEMU with virtio-gpu, or the laptop over the
   devlink by hand for a few seconds, without making it the default: `rudolf-webkit` was run this way for 15 s and
   showed "Couldn't open libGLESv2.so.2" at once).
4. **The test laptop last, with a way to read what happened.** The devlink stays on across restarts, and each start's
   logs are kept (var/log/starts, System health › Last starts), so a start that never reaches the desktop can be
   read at the next one.

## Everything else

- Host tests (qt/host/*_t.sh) for scripts and C helpers, with the paths they use moved into a temporary folder.
- Browser tests (qt/shell2/*_t.js) for the desktop, each on its own port.
- QEMU only where it is needed: installing, Encrypt my data, moving to a disk, updates and rollback, and the final
  set before a release is promoted.
- `python3 systools/deadcheck.py` (in iso/) before every pull request.

## Before a beta

A beta is what `rudolf-release2.yml` publishes from `main` (Actions > Rudolf Release, `promote` empty). It is named
`VERSION.NNNNNN`, and every computer on the beta channel takes it, so what the tree says about itself is what testers see.

1. **The version names this version, and the page is the build's.** `iso/VERSION` and the page's `RVER`/`RVERDATE`
   (`desktop/core25.js`) are the version being worked on, and `iso/www/index.html` is rebuilt from them
   (`cd desktop && python3 build19.py ../iso/www/index.html`). `vpn-check.yml`'s "The page as built is this tree's" compares
   the committed page with a fresh build and fails when they differ. A bump also carries the generated
   `iso/www/blitzen-docs.json`, its `version` and its text, because `build19.py` writes the whole file from `docs/` and the
   CHANGELOG: nothing compares that file, so a hand-edited one passes every check and still ships stale to Blitzen. Commit
   the generator's output.
2. **`main` is green, all of it.** Every check on the commit that will be released, not only those a change touched. A red
   check is a red tree, and the beta is cut from it. A check that failed once and passed on re-run was flaky: the flake is
   fixed before the beta, not retried until it passes.
3. **The keys are settled.** `RPK_SIGNING_KEY` is in the `release` environment (the workflow stops at once without it).
   `CRX_KEY_RUFFLE` and `CRX_KEY_FRAMES` decide whether the beta carries the extensions' policy: without them `mkcrx` packs
   no CRX, `extpolicy` puts no policy in place and the desktop keeps its two `--load-extension` copies. That is a correct
   beta without that part, and the announcement says so rather than leaving it to be found.
4. **The CHANGELOG has this version's section** (`## X.Y.Z (in progress)`) with what "What's new" will show, and no line
   under a released version.
5. **What ships is what was merged.** A part still being built stays on its branch. What each version has not done is in its
   plan's "Not in ..." section, so the beta's limits are known before it goes out.
6. **Dispatch, then read the release.** Rudolf Release with `promote` empty, then the beta channel's `manifest.txt` (the new
   version and its serial), the announcement, and a computer on the previous version offering the update. Promotion to stable
   is a second dispatch (`promote` = the serial) and is the owner's decision.

A beta may carry unfinished parts -- that is what a beta is for. It may not carry a red tree, a wrong version, or a generated
file that is not the generator's output.
