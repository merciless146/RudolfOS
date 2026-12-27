# Repairs of the stable release

For a fault in stable that cannot wait for the next version, while `main` is already that next version. Only when the owner asks for it.

`VERSION/BASE` is the commit of `main` that stable was built from. `VERSION/0001-NAME.patch` and so on are the repairs, made with
`git format-patch` on that commit. The release workflow makes stable's own source with these patches (`iso/systools/stablefix.sh`) and builds
from it, on top of the stable release itself: the kernel and Chromium stay stable's. Nothing is built or signed that was not merged into `main`.

1. **The patch.** On a branch from BASE: the repair alone, tried there with its tests, and CHANGELOG.md's `Summary:` line of that version
   saying it first (it becomes the update's notes). `git format-patch -1`, the file into `VERSION/`, a pull request to `main`. A patch that
   touches what signs, builds or starts the system (the workflow, `iso/systools`, the boot files, the trusted keys, `rudolf-update`, the
   version) is refused, and so is the built page (`iso/www/index.html`, `iso/www/a/`): the script builds it from the repaired source, after
   it has shown that the version's own page comes out byte for byte. More than one repair: a patch each, 0001, 0002 and so on. `sh iso/systools/stablefix.sh check VERSION` says whether it goes on.
2. **The build**, at the owner's word: the release workflow from `main` with `fix` = VERSION and nothing else. The release goes on a list of
   its own, `fix`; stable's and the betas' lists stay as they are, so no computer takes it by itself.
3. **The test**, by the owner, on a computer whose update address is set to the one that ends in `/fix`, set back afterwards.
4. **The promotion**, at the owner's word: the workflow with `promote` = the release's number. It is refused when the patches on `main` have
   changed since the build.

After it, a beta can be promoted only when it is newer than the repaired stable. The repair must also be in `main` in its own right, or the
next version would bring the fault back.
