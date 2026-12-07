# Reporting a security problem in Rudolf OS

Thank you for looking. If you have found a way around one of Rudolf OS's protections, please tell us privately first,
so it can be fixed before anyone else can use it.

## How to report it privately

Use GitHub's private vulnerability reporting: on this repository's **Security** tab, choose **Report a vulnerability**
(or go to `https://github.com/merciless146/RudolfOS/security/advisories/new`). Only you and the maintainers see the
report and its discussion.

Please **do not** open a public issue, a pull request, a discussion or a system report (the "System report" issue form)
for a security problem: those are public the moment they are made.

A useful report has:
- the version (Settings › About, for example `1.6.3.261207`, or the release serial `r2026120706`) and the desktop engine
  (Chromium, Lite or Native);
- what protection it gets around, and what an attacker needs first (a local account? physical access? a website the
  user opens? another program running as the user?);
- the steps to show it, as small as you can make them, and what you saw;
- whether you have told anyone else, and when you would like to publish.

## What is in scope

The protections Rudolf OS builds and keeps (from [the penetration-test benchmark](docs/pentest-benchmark.md), section 2):
- **Start-up and the system's integrity:** Secure Boot, kernel lockdown, kernel module signing, and the signature checks
  on the system's layers, updates and packages (the update and package signature path), Recovery Mode.
- **Accounts and their files:** the per-account Linux users, the fscrypt-encrypted home folders, Oracle's encrypted
  folders, the display authorization.
- **The system API:** `rudolfd`'s token, its peer check and its confinement, and its refusal of every program other than
  the desktop.
- **Prompts:** the administrator prompts and two-step sign-in.
- **The development link** (`rudolf-devlink`).

Also welcome, though the project's own baseline does not cover them yet: the real firmware and boot chain, the TPM, the
graphical session, live network services, the browser (Oracle, built on Chromium; Lite, built on WebKitGTK) and the Wine
sandbox under live content, and physical-access attacks (evil maid, cold boot, DMA). An upstream bug in Chromium,
WebKitGTK, the Linux kernel or Wine belongs with that project; tell us too if Rudolf OS makes it worse or ships it late.

**Never in scope, and never needed:** the project's private keys (the release key, the Secure Boot key, the Library's key)
and its GitHub tokens. Please do not try to obtain them. A control that depends on a private key is tested from its public
half; the public keys are in [AGENTS.md](AGENTS.md) ("Keys and secrets") and `iso/trusted-keys.txt`.

## Rules for testing

- Test on your own computer or virtual machine. Do not test against other people's computers or accounts.
- For anything that signs or publishes (updates, packages, extensions, the Library), use a fork of your own with your own
  throwaway keys ([docs/custom-builds.md](docs/custom-builds.md) shows how). Never use the official update addresses or the
  official Library to deliver a test.
- Do not run denial-of-service tests against GitHub or the project's update addresses, and do not read, change or delete
  anyone else's data. Stop and report as soon as you can show the problem.

## Which versions are fixed

The current stable release and the current beta. A fix is made on `main`, ships in the next beta, and reaches stable at
its next promotion; an urgent fix can be promoted on its own. Recovery Mode always starts the newest official stable
release, so a fixed stable is also what Recovery uses.

## What you can expect

- **An acknowledgement within 7 days** that the report arrived and is being looked at.
- **A first assessment within 14 days:** whether it is a security problem, how serious, and what happens next. If it is not
  one, we say why.
- **Updates as the fix is made**, in the private report, and a request to check the fix if you would like to.
- **A published advisory** once the fix has shipped in a stable release, crediting you by the name you choose (or not at
  all, if you prefer). We ask you to wait for the fix before publishing, up to 90 days from your report; if a fix needs
  longer we will say why and agree a date with you.

Rudolf OS is a small project: it has no bug bounty, and replies come from its maintainer.
