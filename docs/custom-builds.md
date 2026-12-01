# Making your own Rudolf OS

Rudolf OS is free software (GPL-2.0-or-later): you may fork it, change it and build it yourself. This page explains
how, with your own keys, your own update address and your own Library. It also covers how a computer goes back to the
official Rudolf OS. The commands in the `sh ci` blocks are run in GitHub Actions on every change to this page or to
the tools it uses (`iso/qt/host/custombuild_t.sh`), so they stay correct.

## 1. Fork and build

1. Fork `merciless146/RudolfOS` on GitHub.
2. Turn on GitHub Pages for your fork (Settings › Pages › Deploy from a branch › `gh-pages`). Your update addresses
   are then `https://YOU.github.io/RudolfOS/beta` and `https://YOU.github.io/RudolfOS/stable`.
3. Make a GitHub environment named **release** (Settings › Environments › New environment) with **Deployment branches:
   Selected branches: `main`**, and add the two secrets from section 2 to it (the environment's *Add environment
   secret*), not as repository secrets. The release workflow's signing job runs in that environment (1.6.3), so only a
   run from `main` can read the keys; a repository secret could be read by a workflow pushed to any branch.
4. Run the workflow **Rudolf OS release** (Actions › Rudolf OS release › Run workflow). It builds a beta from your
   fork's `main` and publishes it to your `beta/` channel. With `promote` set to a beta's serial, it copies that beta
   to `stable/`. It also runs by itself every 6 hours (only when something changed).
5. Promoting a release (`promote`) also publishes its install release: the disc image, the boot image, their
   checksums, README.TXT and INSTALL.TXT (`disc-X.Y.Z`).
6. Every release also has a boot image (`boot.iso`, with `boot.iso.sha256`) beside it. Keep them: since 1.6.3, Install
   here and Make a stick fetch the boot image of the system they copy when the stick's own start-up is older, check it,
   and write it to the new drive. Without it, a drive installed from an older stick says "Installed, but not ready to
   start everywhere" instead.

Your build knows where it comes from: the workflow writes your repository into `/etc/rudolf/origin`
(`iso/systools/origin.sh`, from GitHub's own `GITHUB_REPOSITORY`). From it, your computers take:
- *Get beta versions* and stable from your own `beta/` and `stable/`;
- Blitzen's model (release `blitzen-1`) and Debian's base (release `debian-13`) from your releases (run the
  workflows **Blitzen model** and **Rudolf OS release** once, so they exist);
- Make a stick's boot files and the release downloads from your releases;
- system reports filed as issues on your repository.

Settings › About says where the build comes from. The recovery system and *Return to official Rudolf OS* stay official.

## 2. Keys

A Rudolf OS build needs two keys of its own. **Only their public halves ever go into the repository.**

**What you need:** Python 3 and the `cryptography` package, which the key tool below uses —
`sudo apt install python3-cryptography`, or `python3 -m pip install cryptography` in a virtualenv. Without it the first
command stops with `ModuleNotFoundError: No module named 'cryptography'`. `mksbkey.sh` also needs `openssl`, which
Ubuntu has already. Nothing else on this page needs installing.

**The release key** (Ed25519) signs the release lists that computers check before installing an update. Make it on
your own computer, outside the repository:

```sh ci
python3 iso/pkgtools/rpk-tool.py keygen "$KEYS"
```

This writes `rpk-signing.key` (private) and `rpk-signing.pub` (public) into `$KEYS`.

(Or make it in Rudolf OS: **Settings › Developer › Your publisher key** makes an Ed25519 key for your account, keeps its
private half only in a backup file protected by a passphrase, and shows that private half, after the passphrase, to paste
into the secret. Its public half is the 44 characters it shows.)
- Replace the line in `iso/trusted-keys.txt` with the public key (the `.pub` file's line), so your builds trust your
  releases and not the official ones.
- Put the **whole private key file** into the secret `RPK_SIGNING_KEY`. The workflow checks it matches
  `trusted-keys.txt`:

```sh ci
python3 iso/systools/keycheck.py "$KEYS/rpk-signing.key" iso/trusted-keys.txt
```

**The Secure Boot key** (RSA-2048 with a certificate) signs the start-up files, so computers with Secure Boot on
start your build once the key is enrolled:

```sh ci
(cd "$KEYS" && sh "$REPO/iso/systools/mksbkey.sh" >/dev/null)
```

- `rudolf-sb.crt` (public) replaces `iso/boot/sb/rudolf-sb.crt`.
- The whole `rudolf-sb.key` goes into the secret `RUDOLF_SB_KEY`.

**Keeping them safe:**
- Keep both private keys offline with a backup (a USB stick in a drawer, a password manager's file storage).
- Never commit them. `keys/`, `*.pem` and `*.key` are in `.gitignore`; check before every commit with `git status`.
- **If a key leaks, or you replace it:** computers that have not updated trust only the keys they shipped with, and the
  workflow signs only with the **first** key in `trusted-keys.txt` (`keycheck.py` refuses any other). So:
  1. Add the new public key as the *second* line, keep signing with the old key, and release.
  2. Promote that release to stable and let your computers update to it.
  3. `python3 iso/systools/keyswitch.py --status` says whether your stable channel trusts the new key yet.
     `python3 iso/systools/keyswitch.py --switch --yes --to NEWKEY` moves the new key first. It refuses while stable
     does not trust the new key, so no computer is cut off.
  4. In the same change, put the new private key into the **release** environment's `RPK_SIGNING_KEY`.
  5. Remove the old key from the list after a release or two.

  (The replacement of the official key in 1.6.3 follows these steps: docs/plan-1.6.3.md Part 0.)

## 3. Your own Library

The Rudolf OS Library (`merciless146/rudolfos-library`) works the same way:
- Fork it and make its key with `rpk-tool.py keygen`. The private key goes in the secret `RPK_LIBRARY_KEY`, in that
  repository's own **release** environment (Deployment branches: `main`), as in section 1.
- Packages are built and the index signed by its workflow:

```sh ci
python3 iso/pkgtools/rpk-tool.py build --key "$KEYS/rpk-signing.key" "$PKG" "$OUT"
```

- A computer uses another Library when an administrator adds it to `/persist/pkg/sources` and trusts its key in
  **Settings › Developer › Trusted package keys** (*Trust this key…*). The administrator's name and password are sent with
  the key, and rudolfd checks them itself.

## 4. Installing a custom build

- **On your own computer, from your disc:** start your disc image. With Secure Boot on, enroll your certificate first
  (MokManager, see `docs/secure-boot.md`), or turn Secure Boot off.
- **On an official Rudolf OS, by update:** **Settings › Developer › Developer mode › Turn on** (until 1.6.3 it was
  under Settings › Security). Give your release key's public half (the 44 characters in `rpk-signing.pub`; *Use my own
  publisher key* fills in your account's, if that is your release key) and your update address
  (`https://YOU.github.io/RudolfOS/beta`). An administrator confirms with a typed sentence and their password, and
  rudolfd checks the administrator itself. Every account sees Settings › Developer, but only an administrator can change
  anything on it. Rudolf OS then also installs releases signed by your key:

```sh ci
"$RU" developer on "$(cat "$KEYS/rpk-signing.pub")" https://YOU.github.io/RudolfOS/beta
"$RU" verify-manifest "$REL/channel/manifest.txt" "$REL/channel/manifest.sig"
```

What changes:
- Settings › About says **Custom build (signed by key …)** instead of Official Rudolf OS.
- The official recovery system stays official: Recovery mode in the boot menu always starts the official Rudolf OS's
  most recent stable release.
- Settings › Security keeps one line saying whether Developer mode is on, with a link to Settings › Developer.

## 5. Going back

- **Settings › Update and recovery › Return to official Rudolf OS:** Developer mode off. The official Rudolf OS starts
  at the next restart, keeping accounts, files and apps or erasing everything (your choice). Your build is removed
  once the official one has started.
- **Recovery mode** (the boot menu): the official Rudolf OS, with the same button.
- **A rescue stick:** Make a stick on another Rudolf OS computer, or the official boot image from GitHub Releases.

## 6. The name

A custom build must not call itself the official Rudolf OS:
- Give it a name of your own in `iso/VERSION`'s notes and the desktop's About page (for example "Rudolf OS, Alex's
  build").
- Use your own update addresses.
- The official recovery system, the official update addresses (`merciless146.github.io/RudolfOS`) and the official
  Library belong to the project.

## 7. A development link for your own build

Your build has the development link too (docs/DEVLINK.md): you, or any agent you choose, can run commands on a test
computer through a private repository of your own.

1. Make a **private** repository for it (for example `YOU/rudolfos-devlink`), with a branch named `link`.
   - Not your fork: the fork is public.
   - Not the official one: `merciless146/rudolfos-devlink` belongs to the project.
2. Make a **fine-grained token** for that repository alone, with Contents: Read and write and nothing else.
3. On the test computer: **Settings › Developer › Development link** (Settings › Security until 1.6.3). Tick *Allow the development link on this computer*,
   give the repository and the token, and Turn on. Leave **Ask first** on unless you are at another computer and the
   test computer is your own.
4. From your computer, or the agent's:
   ```sh
   export DEVLINK_REPO=YOU/rudolfos-devlink DEVLINK_TOKEN=...
   python3 iso/systools/devlink.py run sh 'cat /usr/share/rudolf/VERSION'
   ```
   Give an agent docs/DEVLINK.md and the client; it needs nothing else. Each result says which build answered
   (`system`: the version, and "Custom build (signed by key …)").

Keep the link's token apart from your release keys: neither ever goes into the fork, the devlink repository or a
chat.

**Blitzen as your agent** (Developer mode on): **Settings › Developer › Blitzen › Developer** (Settings › Apps › Blitzen › Developer
until 1.6.3) takes your fork's name with a
fine-grained token for it (Contents, Pull requests and Actions: read and write), and your devlink's. Its tokens are
kept in the account's keyring. Then Blitzen Developer (the chat's *Developer…*):
- **Runs**: your workflows' runs, a failed job's log, and "Ask Blitzen why it failed";
- **Change**: a file, what to change, and Blitzen's new version as a diff. *Push to a new branch and open a pull
  request* asks first, showing the branch, the file and the diff. It never pushes to your default branch or your
  workflows' files, and never merges;
- **Test computer**: a command, a file or a screenshot through your devlink, after Allow.

A shell block in a chat answer gets *On the test computer…*. Starting a workflow asks first too.

## 8. Publishing games for the official Library

Until developer certificates exist (docs/plan-1.5.9.md 8.2), a game is published through a pull request to
`merciless146/rudolfos-library`, reviewed before it is listed. The Library's own workflow signs it.

- **The sandbox.** Library web apps run in a sandbox: no access to the desktop, its storage or the system. They ask
  only for what they need in their `PKGINFO` (`permissions = saves gamepad fullscreen`), and the person
  allows it when first opening them.
- **Their API.** The Library's game kit (`lib/gamekit/gamekit.js` in rudolfos-library, the `RG` global) talks to the
  desktop: `RG.load()` and `RG.save(value)` keep saves for the account, and the desktop pauses the game when its window
  is hidden. Full screen and game controllers are the browser's own.
- **The rules** are in docs/plan-games.md.
