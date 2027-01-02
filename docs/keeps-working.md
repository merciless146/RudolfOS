# What worked keeps working: the programs every release is tried with

The owner, 2026-12-28, asked whether Rudolf OS had ever broken "the cardinal rule about not breaking userspace", and then
for this rule and this list. The rule itself is in [AGENTS.md](../AGENTS.md), "What worked keeps working".

## Why
Rudolf OS uses the stock kernel, which keeps that rule. Its own layers between the kernel and people's programs have not
always kept it (CHANGELOG.md):

| Broken in | What stopped working | Mended in |
|---|---|---|
| 1.2.3 | the Debian terminal, and Flatpak apps, on every computer running an installed update | 1.2.8 |
| 1.5.9 | every Linux app and game that draws with OpenGL | 1.6.0 |
| 1.6.3's development | Downloads, on a computer where it belongs to the account's own Linux user | 1.6.3 |
| 1.6.4's betas | "Add files" on websites, on the native desktop | 1.6.4 |

Most came from security work or from moving things, not from new features. So such a change is the one to try with this list
before its pull request is opened.

## The list
**Machine:** tried on a finished release in a virtual machine, by GitHub. **Hands:** tried on a real computer in the release
test ([hardware-session.md](hardware-session.md)). A program is only added here, never taken off without the owner's word.

| | What must still work | Machine | Hands |
|---|---|---|---|
| 1 | A Flatpak app starts from the Start menu and draws | `gl-check.yml` (a small app in Flathub's runtime) | one that is installed |
| 2 | A Debian program starts as the account and draws | `gl-check.yml` (glxinfo and glxdraw) | Claude's or Freebuff's app |
| 3 | A game that draws with OpenGL | `gl-check.yml` with `stk` 1 (SuperTuxKart) | SuperTuxKart, a few minutes, with sound |
| 4 | A 32-bit Windows program in Wine | `gl-check.yml` (a small 32-bit program in Debian's Wine) | a 32-bit one that is installed; Starport GE |
| 5 | A Library game or app | **missing** (Part 19, item 2) | Rifthelm |
| 6 | An AppImage kept in the Start menu | **missing** (Part 19, item 2) | one that is kept there |
| 7 | The Debian terminal opens and runs a command | **missing** (Part 19, item 2) | the same |
| 8 | "Add files" on a website opens the chooser and gives the file | not on a finished release | any website that takes a file |
| 9 | What was there before the update: files, settings, the desktop's icons, the Start menu's own entries, sign-in | **missing** (Part 19, item 3) | noted before the update, compared after it |
| 10 | A shortcut or a Lua program that names an old `C:\` path | not on a finished release | one of each |

Rows 1 to 4, 8 and 9 are tried on Chromium mode and on Native; Lite when the change touches it.

## A result
Pass, fail (with what it said, and whether the release before did it), or not tried (and why). "Not tried" is never written as
a pass. A fail that the release before did not have holds up **stable** until it is mended or the owner decides otherwise.
