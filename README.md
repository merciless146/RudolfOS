# Rudolf OS

**Rudolf** stands for **Ru**ntime **D**river **O**pen **L**inux **F**ramework.

A small desktop operating system for 64-bit PCs (Intel or AMD), started from a USB stick and installed from it.

## Install it

1. **Download** `rudolf-os-VERSION.iso` from the [latest release](../../releases/latest) (with its `.sha256` file, to check it).
2. **Make a USB stick** of 2 GB or more with [Rufus](https://rufus.ie) in **DD Image mode** (Windows) or balenaEtcher
   (any system). Everything on the stick is erased.
3. **Start the computer from the stick** with its boot menu key (F12, F8 on ASUS, F11, F10 or Esc). With Secure Boot on,
   the first start asks once to enroll Rudolf OS's key (INSTALL.TXT shows how).
4. **Try it.** After you sign in, Rudolf OS asks whether to install it on this computer or keep your files on the stick.
5. **Install:** "Install on this computer…" (or Settings › Update and recovery › Install here…), then choose the
   computer's disk. That whole disk is erased.

Each release's **INSTALL.TXT** has these steps in full, and **README.TXT** everything else (Secure Boot, problems,
making more sticks). A running Rudolf OS makes more sticks itself: Settings › Update and recovery › Make a Rudolf OS
USB stick.

## The repository

| Folder | What is in it |
| --- | --- |
| `desktop/` | Source of the desktop (`build19.py` joins the modules into one page) |
| `iso/www/` | The built desktop that goes on the disc |
| `iso/` | Everything that makes the disc image: `build_iso.sh`, start-up, system programs (`sys/`), packages (`pkgs/`, `pkgtools/`) |
| `iso/systools/` | Release tools for automatic security updates (see `iso/systools/RELEASES.md`) |
| `.github/workflows/` | Builds signed security releases every 6 hours and publishes them on GitHub Pages |

Automatic updates: installed computers check `https://merciless146.github.io/RudolfOS/stable` once a day and
accept only releases signed by the key in `iso/trusted-keys.txt`.

Making your own build, with your own keys, update address and Library, and going back to the official Rudolf OS:
[docs/custom-builds.md](docs/custom-builds.md). What else is written down: [docs/README.md](docs/README.md).

Rudolf OS is free software under the GNU General Public License, version 2 or (at your option) any later
version. See `LICENSE`.
