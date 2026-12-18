# Oracle as a program of its own, for Windows, macOS and other Linux systems (the owner, 2026-12-18)

**The owner, 2026-12-18 (05:55 CST):** "Is it possible to make a build for Oracle that can be downloaded and used on machines
running other operating systems?", then (06:03 CST): "Write the comprehensive plan for a standalone program version of the
Oracle web browser covering the points shown above." This plan covers those points: what Oracle is today and why it cannot simply be copied out, the
engine, the program's design, each of Oracle's features in turn, security and updates, signing and its costs, packaging,
licences, the name, where it lives, the order of work, tests, who builds it, and the decisions that are the owner's. It also
plans the smaller first step offered beside it: Oracle's features as an extension for Chrome and Edge.

Nothing here changes Rudolf OS's or WendigOS's own Oracle (decided, below). The standalone program is a third product beside Rudolf OS and WendigOS, and
only the owner can decide to make one (Stage 0).

## What Oracle is today, and why it is not one program

On Rudolf OS, Oracle is three things that exist only together:
- **Its window and tabs** are the desktop page's own code (`desktop/tabs26.js`, `shell26.js`, `oracle58.js`, the start page
  and site menu), running in Rudolf's Chromium with the Isolated Web App shell (`iso/shell/shell.js`, real tabs as
  `controlledframe`s), or in WebKit on Lite (`rudolf-webkit.c`), or in Native's Chromium window.
- **Its features come from rudolfd:** website passwords in the account's keyring (`oracle/pw/*`), extensions from the
  Library's reviewed list (`oracle/ext`, `oracle/extwin`), saved pages served sandboxed (`oracle/saved/*`), each account's
  websites kept in its own encrypted folder (`oraenc60.js`), the firewall that Shield's blocking sits beside, the session's
  Chromium flags and policies (`oracle_chrome` in the session), FedCM's switch.
- **Private · Tor** uses Rudolf's own Tor service (`tor59.js`) and Rudolf's Chromium profile kept in memory.

On Windows, macOS or another Linux there is no rudolfd, no Rudolf Chromium shell, no firewall of Rudolf's and no Tor service.
So a downloadable Oracle needs a small base of its own that takes rudolfd's place for Oracle's requests alone, and an engine
it carries with it.

## What the person gets

A browser called Oracle (the name is Stage 0's question, below) for Windows 10 and 11, macOS (Apple silicon and Intel) and
Linux (x86-64 and arm64), which looks and works as Oracle does on Rudolf OS: the same tab strip, start page with the
Stonehenge mark, address box with the shield, site menu, reader view, find, closed tabs and session restore, private
windows, saved website passwords, ad and tracker blocking, fingerprinting protection, and (Stage 3) Tor windows and the
Library's reviewed extensions. It installs and updates itself like any other program on that system, and keeps nothing
outside the person's own user folder and the system's keychain.

What it does not bring, and says so in its About page and its download page: Rudolf OS's own protections are the operating
system's, not the browser's (rudolfd's confinement, the per-account Linux users, Rudolf's firewall, Secure Boot, the fscrypt
homes). Off Rudolf OS, Oracle is a Chromium-based browser with Oracle's features, as Brave and Vivaldi are; the computer's
own security is that system's.

## The engine

| Choice | What it is | For | Against |
|---|---|---|---|
| **Electron (chosen)** | Chromium and Node in one runtime, the same on all three systems | Chromium everywhere, so pages behave as in Rudolf's Oracle; real tabs as `WebContentsView`s; sessions and partitions; `webRequest` for Shield; a mature updater and packager; MIT licence; a small team can keep it | trails Chrome's security fixes by days to a few weeks; supports only part of Chrome's extension APIs; no Widevine and no Safe Browsing in stock builds |
| Chromium Embedded Framework (CEF) | Chromium as a C/C++ library | closer control, smaller footprint | the window, tabs and updater all written in C++ for three systems; much more work for the same result |
| A Chromium fork (as Brave, Vivaldi) | Chrome's own browser, patched | every Chrome feature, full extensions, fingerprinting in the engine itself | builds of many hours on large machines, patches redone with every Chromium release (every four weeks): beyond what this project can keep |
| Tauri (or another system-webview shell) | the system's own engine: WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux | small downloads | three different engines, so three behaviours, three fingerprints and three ad-blocking paths; no Chromium extensions; WKWebView limits what a browser may do |

**Chosen: Electron**, on its newest stable release. Electron ships a major release every eight weeks, each with a newer
Chromium, and supports the three newest with security fixes (to be checked when Stage 1 starts). Oracle follows Electron's
newest stable release within days of each one (Security, below).

## The program's design

- **One main process** (Node), Oracle's own small "rudolfd for Oracle": it answers exactly the requests Oracle's page code
  makes today (`oracle/pw/*`, `oracle/saved/*`, `oracle/ext*`, the settings Oracle keeps), so the shared page code stays as
  it is. It holds the password store, the settings, the session, Shield's lists, the Tor process and the updater. It is
  the only part with Node and file access.
- **Oracle's own window** (the tab strip, address box, menus, start page, Settings › Oracle): a renderer with
  `contextIsolation`, `sandbox`, no `nodeIntegration`, a strict Content Security Policy and Trusted Types as Rudolf's page
  has (`tt64.js`'s policies), built from the desktop's own files where they fit (`tabs26.js`, `shell26.js`, `oracle58.js`,
  `orareader61.js`, `oracleart60.js`) through a small adapter that stands in for the IWA shell's messages
  (`executeScript`, `addContentScripts`, `request.createWebRequestInterceptor`). Shared code stays in `desktop/`; the
  standalone build takes it from there, so a fix to Oracle on Rudolf OS reaches the program too.
- **Web pages** are `WebContentsView`s, one per tab, each sandboxed, no preload with Node, in a session partition: one
  for the person's normal browsing, one in memory per private window, one per Tor window.
- **Between them, a narrow, checked bridge** (Electron's `contextBridge` and `ipcMain.handle`), as rudolfd's token and peer
  check are on Rudolf OS: only Oracle's own window may call it (its `webContents` id checked on every call), each request
  with its arguments validated, nothing that a web page can reach. A list of the bridge's requests is kept in the
  repository and checked by a test, as `winapi.py` keeps rudolfd's.
- **Each person's own data** lives in that system user's own folder (`%APPDATA%\Oracle`, `~/Library/Application Support/
  Oracle`, `~/.config/oracle`), protected by the system's own accounts and disk encryption (BitLocker, FileVault, LUKS).
  Rudolf OS's "Keep my websites encrypted with my account" has no separate counterpart: the system's own user accounts and
  disk encryption do that job, and the program says so in its Settings.

## Each feature

| Oracle on Rudolf OS | In the standalone program | Notes |
|---|---|---|
| Tabs, tab strip, new-tab start page | the same page code, tabs as `WebContentsView`s | the start page's mark: `oracleart60.js`'s paths |
| Find in page (plan-oracle.md item 1) | `webContents.findInPage` behind Oracle's own find bar | |
| Closed tabs, session restore (item 2) | the main process keeps the session in the profile, never for private or Tor windows | |
| Website passwords (item 4) | saved in the system's keychain: Windows Credential Manager, macOS Keychain, the Secret Service (libsecret) on Linux; or one store encrypted with Electron's `safeStorage` (whose key the system's keychain holds). The page never sees the list: a content script in an isolated world finds the form and asks Oracle, as on Rudolf OS; Show, copy, export after the system's own sign-in check (Windows Hello, Touch ID or the user's password) | Claude builds and reviews this part (security). Import and export as CSV with the warning Rudolf's has |
| Shield: ads and trackers (item 5) | EasyList and EasyPrivacy compiled to the same matcher Rudolf's build makes, applied in `session.webRequest.onBeforeRequest`; hiding rules as CSS with `insertCSS` at document start; the shield's count and per-site switch | the lists updated with Oracle's updates and between them as a list signed with Oracle's own key (never unsigned). Fallback if the matcher is slow: Ghostery's adblocker library for Electron (MPL-2.0), checked first |
| Fingerprinting protection (1.6.4 Part 17) | Part 17's per-site, per-session changes ("farbling") as a script run in the page's own world before its scripts, in every frame, through Electron's preload in the main world; WebRTC limited to the public interface (`setWebRTCIPHandlingPolicy`); the same Standard and Strict | Workers and some surfaces cannot be reached without the engine's own changes: measured with Part 17's own test page (`iso/qt/fp/fptest164.html`) on all three systems, and what is not covered said in the site menu, as Rudolf's Oracle does |
| Reader view (item 7) | `orareader61.js` with Readability (Apache-2.0), as on Rudolf OS | |
| Private windows | an in-memory partition; nothing kept | |
| Private · Tor windows | the Tor program (BSD licence) bundled and started only for a Tor window, its SOCKS proxy on that window's partition alone, every Tor window alike (Part 17's uniform fingerprint) | says plainly that Tor Browser is stronger, as `tor59.js` does; no Tor logo (AGENTS.md: no trademarked logos) |
| Extensions from the Library's reviewed list (item 6) | `session.loadExtension` for the reviewed list, each tested in Electron first (Electron supports only part of Chrome's extension APIs) | Stage 3; the Library's signing and review kept |
| Saved pages (1.6.3 Part 20 item 7) | served from the program's own protocol, sandboxed with no same-origin, as rudolfd serves them | |
| Open in Chromium (Lite's Widevine sites) | "Open in your default browser" | |
| Streaming video (Widevine) | not in stock Electron: either castlabs' Electron for Content Security (Electron with Widevine, its own licence agreement with Google through castlabs) or "Open in your default browser" for those sites | the owner's decision (Stage 0) |
| Safe Browsing (phishing and malware warnings) | not in stock Electron | a known gap, said on the download page; Google's Safe Browsing API's terms checked before adding it |
| FedCM | Electron's own support, as Chromium's, off unless chosen | |
| Permissions (camera, microphone, location, notifications) | Oracle's own prompts through `setPermissionRequestHandler`, remembered per site, shown in the site menu | |

## Security and updates

- **The engine kept current:** a check in CI notices each new Electron release; a security release goes out in Oracle within
  three days, any other within two weeks. This is the program's largest duty, and the plan's honest cost: a browser that
  falls behind is unsafe.
- **Hardening:** every Electron security recommendation on (sandbox, context isolation, no Node in pages, no `remote`, web
  security on, navigation and new windows only through Oracle's own code, `shell.openExternal` only for http(s) after
  asking); checked by a test and by Electronegativity (an audit tool for Electron apps) in CI.
- **Updates:** the program checks for updates itself (electron-updater, with Squirrel on Windows and macOS). Each update is
  verified twice: by the system's own signature (Windows Authenticode, Apple's notarization) and by Oracle's own signing key
  (an Ed25519 signature on the update's manifest, checked before anything is installed), so a stolen hosting account alone
  cannot push an update. Linux packages are verified by their own signatures (below).
- **No telemetry:** nothing is sent anywhere by the program (no crash reports unless the person chooses to send one, as
  Rudolf's "Report a broken site" writes a note and sends nothing).
- **A security review before the first release:** Claude reviews the bridge, the password store, the updater and Tor's
  wiring (AGENTS.md: keys and signing, accounts and their files are Claude's), and the penetration-test benchmark's browser
  suites (docs/pentest-benchmark.md) run against it.

## Signing, keys and their costs

- **macOS:** an Apple Developer Program membership (about US$99 a year), a Developer ID certificate, and every build
  notarized by Apple. Without it, macOS refuses to open the program unless the person overrides Gatekeeper.
- **Windows:** a code-signing certificate. Microsoft's Trusted Signing (Azure) costs about US$10 a month at last check, or
  an OV or EV certificate from a certificate authority (a few hundred US$ a year). Without one, SmartScreen warns loudly.
- **Linux:** AppImage and .deb signed with Oracle's own key (minisign or GPG); a Flatpak on Flathub signed by Flathub.
- **Oracle's own update key:** a new Ed25519 key, made offline by the owner, as the release key was (1.6.3 Part 0). Its
  private key lives only in a GitHub secret of its own environment (`oracle-release`), never Rudolf OS's release key, the
  Secure Boot key or the Library's key, and no session ever handles it (AGENTS.md). Its public key is written into this plan
  once made.
- Prices to be checked when bought; the accounts are the owner's to open, in the owner's name.

## Packaging

- **Windows:** an installer (NSIS) for each user, without needing an administrator; arm64 and x64.
- **macOS:** a universal .dmg (Apple silicon and Intel), signed and notarized.
- **Linux:** AppImage (any distribution), .deb (Debian, Ubuntu), and a Flatpak for Flathub (its own review, Stage 4); x86-64
  and arm64.
- Size: about 100 to 150 MB installed, most of it Chromium. Built by electron-builder in GitHub's runners (Windows, macOS and
  Ubuntu), never on the owner's computers.
- **Releases:** a channel of their own (GitHub releases tagged `oracle-vX.Y.Z`, and their update manifests), never Rudolf OS's
  update channels, published only when the owner asks, as Rudolf OS's releases are.

## Licences

- **Oracle's own code:** GPL-2.0-or-later, as Rudolf OS's is (LICENSE); the program's source is the repository.
- **Electron:** MIT. **Chromium:** BSD-3-Clause and its third parties, whose notices ship in the program (Electron provides
  them). **Readability:** Apache-2.0. **EasyList and EasyPrivacy:** GPLv3+ or CC BY-SA 3.0, credited in About Oracle with
  the lists' versions. **Tor:** BSD-3-Clause. **castlabs' Electron**, if chosen: its own terms, read before Stage 3.
- About Oracle lists them all, as Rudolf OS's About does.

## The name

"Oracle" is a well-known trademark of Oracle Corporation for software, including Java and its databases. Inside Rudolf OS
the name is an app's label; as a program downloaded on its own and offered to the public it is a product name, where a
clash is far more likely to matter. Before any public download, the owner decides on the name, and a trademark search (and
if wanted, a lawyer's view; Claude is not a lawyer) is done. Possible: keep "Oracle" only inside Rudolf OS and give the
standalone program a name of its own with the same Stonehenge mark (for example "Rudolf Oracle", or a new name), or keep
"Oracle" after that check. The design and the code do not depend on the choice: the name is one setting in the build.

## Where it lives

- **In this repository** (recommended), under `apps/oracle-standalone/`, so it shares `desktop/`'s Oracle code with Rudolf
  OS: its own `package.json`, its own workflows (`oracle-standalone-check.yml` for tests, `oracle-standalone-release.yml`
  for releases, dispatched only on the owner's word), its own CHANGELOG section and plan (this file).
- Or a repository of its own, with the shared files copied in by a sync job: cleaner for outside contributors, but two
  copies to keep in step. The owner's choice (Stage 0).
- Rudolf OS's builds never include it, as WendigOS's work is kept out by its build switches.

## The order

**Stage 0: the owner's decisions** (nothing built before them): whether to make it at all; its name; this repository or
its own; Widevine (castlabs) or "Open in your default browser"; which systems first; the Apple and Windows signing accounts,
and Oracle's update key made offline.

**Stage 0.5, the smaller first step (optional, can come first or alone): Oracle's features for Chrome and Edge.** An
extension (Manifest V3) with Shield (EasyList and EasyPrivacy through `declarativeNetRequest`, the shield's count and the
per-site switch), Fingerprinting protection (Part 17's changes at document start in the page's world; WebRTC limited
through Chrome's privacy settings) and reader view (Readability). It gives other systems Oracle's features without its look
or its own engine: no signing certificates, no updater (the stores update it), a fraction of the work. Published on the
Chrome Web Store (a one-time US$5 developer fee) and Edge Add-ons (free), each with its own review. It is also a test of the
features' code that the standalone program reuses.

**Stage 1: a working browser, unsigned test builds for the three systems.** The main process and bridge, Oracle's window
from the shared page code, tabs, the start page, the address box, find, closed tabs and session restore, private windows,
reader view, Shield; settings; CI building and testing on Windows, macOS and Ubuntu. Test builds as CI artifacts for the
owner only.

**Stage 2: what makes it safe to give out.** Saved website passwords (Claude), fingerprinting protection, permissions,
saved pages, the updater with Oracle's own key, signing on all three systems, the security review, the hardening audit,
Electron's releases followed.

**Stage 3: the rest of Oracle.** Private · Tor windows with the bundled Tor, the Library's reviewed extensions as far as
Electron supports them, Widevine (if chosen), import of bookmarks and passwords from other browsers.

**Stage 4: the first public release.** The download page (what it is, what it is not, Rudolf OS's protections not
included), the release channel, Flathub's submission; the owner's own checks on a Windows PC, a Mac and a Linux computer.

## Tests

- **Playwright drives the program itself** (its Electron support) on GitHub's Windows, macOS and Ubuntu runners: tabs,
  find, closed tabs, session restore, private windows keeping nothing, reader view, Shield's blocking against local test
  pages (an "ad" script and a tracker pixel from a second local host, as Rudolf's tests do), the per-site switch.
- **The bridge:** a test that a web page cannot reach any of it (each request from a tab's `webContents` refused), and that
  its list of requests matches the one kept in the repository.
- **Passwords:** saved, filled only after a click, never seen by the page, Show and export only after the system's own
  check; on each system's keychain (CI's own keychains, test entries only).
- **Fingerprinting:** Part 17's test page, its table written for all three systems, normal, private and Tor windows.
- **Updates:** an update signed with a test key accepted; one with a wrong signature, an older version or a changed file
  refused; the real key never in tests (AGENTS.md: test keys only).
- **Tor:** through a stand-in proxy, as Rudolf's fp164 tests do; the window's traffic only through it, other windows not.
- **Hardening:** Electronegativity in CI, with no unexplained finding.
- **Shared code:** Rudolf OS's own Oracle tests keep passing (the shared files are not changed in a way that breaks them).

## Who builds it

- **The plan, decisions and reviews:** Claude (AGENTS.md: plans).
- **Long, well-defined building:** Freebuff or a Claude Code scheduled task, as the owner chooses: Stage 1, packaging, the
  extension of Stage 0.5, the tests.
- **Claude, always:** the password store, the bridge's checks, the updater and its signature check, Tor's wiring, the
  security review before release, and the review of any other agent's pull request that touches them.
- **The owner:** Stage 0's decisions, the signing accounts, the update key (made offline), every release, the checks on
  real computers.

## The owner's checklist (Stage 4)

On a Windows 11 PC, a Mac and a Linux computer: install from the signed download with no warnings; sign in to a site and
save its password, then fill it after a restart; a news site's ads blocked, and the shield's switch; YouTube, a bank's site
and a Google sign-in working; reader view; a private window keeping nothing; a Tor window (Stage 3); an update installed by
the program itself.

## Decided

- **Oracle on Rudolf OS and WendigOS stays as it is** (the owner, 2026-12-18, 06:11 CST: "Oracle on Rudolf OS and WendigOS will
  continue to function as it currently does, while the standalone app version follows the standalone plan"). Both editions keep
  their own Oracle: the desktop page's tabs in Rudolf's Chromium shell, Lite's WebKit tabs, Native's Chromium window, with
  rudolfd's requests, Rudolf's firewall and Tor service, as their own plans (docs/plan-oracle.md, the 1.6.x plans, docs/plan-3.0.md)
  say. The standalone program never replaces them and is never shipped in either edition's builds or update channels. It
  only shares `desktop/`'s Oracle code: a change made for the standalone program must leave Rudolf OS's and WendigOS's Oracle
  working exactly as before (their own Oracle tests run on every such change), and anything the standalone program needs
  differently goes in its own adapter under `apps/oracle-standalone/`, never into the shared files' behaviour on Rudolf OS.
- Every Stage 0 question is still the owner's.
