# Rudolf OS automatic security releases

Installed Rudolf OS computers check a signed release list once a day, download only the changed parts of the
system into a spare slot on RUDOLFDATA and switch to it at the next restart. A release that fails to start
twice is dropped and the previous system starts instead.

## How a release is made

`ci/rudolf-release.yml` (GitHub Actions; `.github/workflows/rudolf-release3.yml`) runs when started by hand (Run workflow; since 2026-12-12 no longer every 6 hours: it stays enabled, with no schedule, so no run is ever left pending while it is disabled):

1. Reads the latest release from the `beta` channel and downloads its five files.
2. `systools/chromium_fetch.sh` fetches the newest stable Chromium (Ubuntu's chromium snap by default,
   Playwright's build as the fallback). A new Chromium must render a page inside the real base layer, or the
   previous Chromium is kept.
3. Builds Linux 6.18.y when kernel.org has a newer point release (kernel + modules layers).
4. Rebuilds the desktop layer from `iso/www` (byte-identical, so skipped, when nothing changed).
5. `systools/make_release.py` writes a delta control file (`.rzs`) per file and the signed `manifest.txt`.
6. Publishes the files as GitHub release `r<serial>` and the manifest to `gh-pages/beta/`.

Promote a tested beta release: Actions > Rudolf OS release > Run workflow, promote = its serial. That copies
it to `gh-pages/stable/`, which is where computers look.
Promote the serial that was tested, not "the beta": scheduled builds publish a new beta whenever Chromium or the
kernel changes (1.2.5: 2026102102 was tested, 2026102311 had replaced it). Before promoting, check
`git show origin/gh-pages:beta/manifest.txt | grep ^serial`; if it changed since the tests, test that serial (the
stage tests and the regression suites) or promote the tested one.
1.6.0: promoting also publishes the promoted release's install release, `disc-X.Y.Z` (`disc-X.Y.Z.NNNNNN` when
`disc-X.Y.Z` exists already), made from the newest disc release's packages, licences and sources: the .iso, the
boot image (`-boot.iso`), their `.sha256`, README.TXT, INSTALL.TXT (iso/INSTALL.TXT, the steps to install, VERSION
filled in) and the source, marked Latest on the Releases page (the `disc` input given with `promote` names it instead, e.g. `1.6.0b`; a name ending in `b` is titled "(public beta)") (betas are created with `--latest=false`). It needs
the Secure Boot key (RUDOLF_SB_KEY), as a build does.
1.6.0: promoting also adds the release to `gh-pages/stable/history.txt` (every release ever promoted, signed with the
release key: systools/stable_history.py; every run of the workflow keeps it following `stable/`). Computers use it
for Settings' "Roll back to last stable version": the button shows only on a build that is not on it (or with Get
beta versions on). Each release list also says how the release keeps the accounts' data (`datafmt N`, `readsfmt
LO-HI`, from iso/datafmt): raise `datafmt` in iso/datafmt and in sys/rudolf-update.c (DATAFMT, READS_MIN, READS_MAX)
when a release keeps the data in a way the release before it cannot read, so going back to that one is refused.

A new version (iso/VERSION and a new section at the top of CHANGELOG.md): Run workflow with disc = the version
(for example 1.1.1). After building the release it also publishes the disc image `disc-<version>`
(systools/mkdisc.sh): the kernel and system layers of the newest beta release on top of the earlier disc
(disc_from), whose packages, licences and sources are kept. The release notes come from CHANGELOG.md.
Since 1.5.5 the image is published as one file (`rudolf-os-<version>.iso`, up to GitHub's 2 GB per file); discs up
to 1.5.4 were split into parts. The workflow "Disc image as one file" (`disc-whole.yml`, version = 1.5.4) joins an
older disc release's parts, checks them against its `.sha256` and attaches the whole image to that release.

## One-time setup

1. Put this source tree in a GitHub repository with the folder `iso/` at the top level, and copy
   `iso/ci/rudolf-release.yml` to `.github/workflows/rudolf-release3.yml`. Never commit a private key
   (`keys/`, `*.pem`, `*.key` are listed in `.gitignore`).
2. Signing key, on your own computer:
   ```
   openssl genpkey -algorithm ed25519 -out rudolf-signing.pem          # private: keep it offline and backed up
   openssl pkey -in rudolf-signing.pem -pubout -outform DER | tail -c 32 | base64   # public key
   openssl pkey -in rudolf-signing.pem -outform DER | tail -c 32 | base64           # value for the secret
   ```
   Put the public key in `iso/trusted-keys.txt` (computers trust only the keys listed there; the build copies
   it to `/etc/rudolf/rpk-keys`). Add the secret value (or the whole PEM file; the workflows convert it and
   check it against `iso/trusted-keys.txt`) as the repository secret `RPK_SIGNING_KEY`
   (Settings > Secrets and variables > Actions).
3. Secure Boot key (Rudolf OS 1.2.2 and later), on your own computer, in a folder outside the repository:
   `sh iso/systools/mksbkey.sh` (OpenSSL; Git Bash on Windows). Put the whole of `rudolf-sb.key` into the
   repository secret `RUDOLF_SB_KEY` and commit `rudolf-sb.crt` as `iso/boot/sb/rudolf-sb.crt`. The build
   checks the secret against that certificate (`systools/sbkeycheck.py`), signs the boot menu and the kernel
   with it, and puts the certificate on the disc for people to enroll. Keep `rudolf-sb.key` offline and
   backed up: losing it means every computer must enroll a new key.
4. Settings > Pages: deploy from the `gh-pages` branch, folder `/ (root)`. The stable address is then
   `https://OWNER.github.io/REPO/stable`.
5. Build the disc image with that address and a serial:
   `UPDATE_URL=https://OWNER.github.io/REPO/stable SERIAL=$(date -u +%Y%m%d%H) ./build_iso.sh`
6. Create a GitHub release with the tag `disc-1.1` and attach the disc image (`rudolf-os-1.1.iso`, or its
   `.partNN` pieces, plus `rudolf-os-1.1.iso.sha256`).
6. Actions > Rudolf OS release > Run workflow (promote empty). The first run finds the channels empty, takes
   the system out of the disc image, signs it as release `r<serial>` and publishes it to both `beta` and
   `stable`. From then on every run builds only what changed.

Release lists are valid for 14 days. When nothing new has been released, each run re-signs a list that would
expire within 5 days (same serial, same files), so computers keep seeing "up to date".

Packages on the disc (RUDOLF/PKG) are accepted because they come with the system on the same read-only disc:
each one must match the SHA-256 in the disc's package list. Packages and package lists from any other source
must be signed by a trusted key: sign them with `python3 iso/pkgtools/rpk-tool.py` using the same key.

## Trying a release by hand

`systools/make_release.py` with `--out` pointing at any folder served over HTTP(S) with range requests
(`qt/rangesrv.py` for local tests), then set that folder's `channel/` as the update address.
