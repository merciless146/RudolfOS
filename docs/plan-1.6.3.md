# Rudolf OS 1.6.3: the signing keys protected, native Settings, the native Office apps, fingerprint readers, Oracle's memory, Oracle's encrypted websites in the page, installing beside Windows, Oracle's passwords and extensions

1.6.3 follows 1.6.2. The owner, 2026-11-23 18:20 and 18:23 CST: "Push fingerprint scanners to 1.6.3" and, for the Office
apps' native versions, "Move them to 1.6.3 so we can expedite the rollout of 1.6.2 stable on the beta build that includes
native settings", then (18:27 CST) "Push settings to 1.6.3 as well." So 1.6.2 goes stable without the native Settings switched
on, and these parts follow it.
The owner's rule for the native desktop holds for every part: "Rudolf OS on the native desktop should appear and
function exactly as it does in Chromium mode." Chromium and Lite keep the web versions of every app unchanged.

## Parts
A part's numbered bullet points are its **items**: a reference reads "Part 3, item 4" (AGENTS.md, Terms).

### Part 0. The signing keys: only main can use them (the first step of 1.6.3; the owner, 2026-11-24 08:55 CST)
The owner asked how secure Rudolf's keys are, then: "Make it the first step of 1.6.3."
**Today.** The release key (Ed25519, secret RPK_SIGNING_KEY), the Secure Boot key (RUDOLF_SB_KEY; also offline with the
owner) and the Library's key (rudolfos-library's RPK_LIBRARY_KEY; also offline) are strong and have never been in a
repository, a disc or a computer. But they are *repository* secrets: any workflow run on any branch of the repository gets
them, so anyone with write access (the owner, and the Claude sessions, forbidden by CLAUDE.md but not by GitHub) could
push a branch with a changed workflow, run it on that branch and read them. Whoever holds the owner's GitHub account
holds the keys. Nothing is in hardware; a copy works anywhere.
**The change.**
1. **A GitHub environment "release"** in each repository (RudolfOS and rudolfos-library), Settings > Environments >
   New environment, with **Deployment branches: Selected branches: main** (no other branch, no tags). Required reviewers
   are optional: they would also hold the 6-hourly security releases until the owner approves, so not by default; they
   may be set for promotions later as a second environment.
2. **The signing jobs run in it** (`environment: release`): rudolf-release.yml (release), extensions.yml (build),
   blitzen-model.yml (publish); in rudolfos-library publish.yml (build) and certify.yml (certify). Done by this part's
   PRs; harmless before the environment exists (GitHub then makes it with no rules and the repository secrets still
   apply), so they may be merged first.
3. **The secrets move into the environment, and the repository secrets are deleted.** A secret cannot be read back from
   GitHub. The Secure Boot key and the Library's key have offline copies: the owner pastes them as environment secrets
   of the same names. The release key exists only as the secret, so it is **replaced**, which also gives Rudolf its key
   replacement plan:
   a. **Done 2026-11-24:** the owner made a new Ed25519 key offline (on the Vivobook's Terminal: `openssl genpkey
      -algorithm ed25519`) and keeps it offline; its public half `IcNJiy4zFkKUU3g3jalcgTQlneiDXv3E0/bbJt19cVg=`. Claude
      never saw or handled it.
   b. A PR adds the new public half to iso/trusted-keys.txt **after** the old one, and lets recovery.efi carry both
      (mkuki.py: one to four official keys); a release still signed by the old key ships it, so every computer that
      updates trusts both, Recovery Mode included.
   c. **Only the first key in trusted-keys.txt signs** (keycheck.py refuses any other, so a release a not-yet-updated
      computer would refuse can't be published by mistake). So until the switch the new key must **not** be the
      environment's RPK_SIGNING_KEY: the old repository secret keeps signing.
   d. **The switch,** once the release trusting both has been the stable release for a while (the owner decides; a
      few weeks lets computers that update rarely catch up): one PR puts the new key first in trusted-keys.txt; at the
      same time the owner adds the new key as the "release" environment's RPK_SIGNING_KEY and deletes the repository
      secret. The next release is signed by the new key.
   e. Later, once every supported release trusts the new key, the old public half can leave trusted-keys.txt.
   Developer mode and custom builds are unaffected (their own keys).
4. **The GitHub account:** two-factor with a hardware security key; no long-lived tokens beyond what each tool needs.
**Checks:** a workflow run on a branch other than main that asks for the environment is refused by GitHub (tried once
with a harmless job that only says whether RPK_SIGNING_KEY is set, never its value); the release, an extension and the
Library's publish still sign on main; a computer on the new release trusts both keys.
**Later (not this part):** signing through a hardware key or a cloud key service, so the private key can't be copied at all.

#### Status (2026-11-28, session): the replacement's machinery, before the switch's day
- **Item 1, checked on the server (read-only, 2026-11-28):** the environment `release` exists, its one protection rule
  is a branch policy, and the branches it allows are exactly `main` (`GET /repos/…/environments/release` and its
  branch policies). Item 2: `rudolf-release.yml`, `extensions.yml` and `blitzen-model.yml` each name it, and the
  signing step fails loudly when the secret is missing.
- **Built here:** `iso/systools/keyswitch.py` — `--status` says where the replacement stands (which key signs, whether
  the 2026-11-24 pair is still trusted, and what the switch still waits for); `--check` is the list's own invariant and
  names no key: one to four public keys in the shape `mkuki.py` reads for `recovery.efi`, no key twice, and no list
  without a key. A rotation after this one therefore passes it unchanged; it is `deadcheck.py`'s new step before every
  pull request. `--switch --yes [--to KEY]` makes the switch (that key first, the one that signed after it), and refuses
  without the owner's word, on a list that would not check, on a key the list does not trust, and on `--to` with no key
  after it — which on the day would otherwise switch to the default.
- **Its check:** `iso/qt/host/keyswitch_t.sh`, 19 cases on copies of the list (the state as it stands, each refusal, the
  gate on a later rotation's keys, the switch, a second switch, a key given twice, the wording of `--status`); and
  `.github/workflows/keyswitch-check.yml`: the tool and its 19 cases, `deadcheck.py` for every change of
  `iso/systools/**` — no workflow ran it before, so its new gate had no CI at all — with a negative control that breaks a
  copy of the list and expects deadcheck to refuse it, so the job proves the gate fires rather than only that it exits 0;
  and on `main` a job in the `release` environment that fails if `RPK_SIGNING_KEY` is not there — a broken secret shows
  now, not at the next 6-hourly release. What the plan asked as a one-off, that a branch cannot see the signing key, is
  answered by the environment's policy read from GitHub (Deployment branches: `main`), not by a job of its own.
- **The day itself (3d) is not done and cannot be:** it needs a stable release that ships both keys to have been out
  for a while (the owner's call), then `keyswitch.py --switch --yes`, the environment's `RPK_SIGNING_KEY` set to the
  new key and the repository secret deleted, and the merge — in that order, which `docs/secure-boot.md` now writes
  down under "Replacing the release key".
- **Left:** the switch's day and item 3e (the old half leaving the list); item 4, two-factor with a hardware key on
  the owner's GitHub account, which only the owner can do.

#### Status (2026-11-29, session): the switch waits for 1.6.3 on stable, and the tools now say so
The owner, 14:30 CST: "begin work on ... the release-key switch". Read first: the stable channel's release is
**2026112400** (1.6.2.261124), tagged at `3bbe4575`, which is *before* `c185d541` (2026-11-24 09:59 CST, the new key
trusted). So no computer on stable trusts the new key yet, nor does Recovery mode, which starts the newest official stable
release: a switch today would cut every stable computer off from updates for good. The beta channel's releases since
2026-11-24 trust both.
- **Built:** `keyswitch.py` reads the stable channel itself (`origin/gh-pages:stable/manifest.txt`, then
  `rSERIAL:iso/trusted-keys.txt`). `--status` says whether it trusts the new key and how old that release is;
  `--switch` refuses while it does not, or when that cannot be read ("not known" is not "yes"); `--signer-check` fails
  when the list's first key is not trusted by it, and `keyswitch-check.yml` runs it on every change of the list, after
  fetching gh-pages and that tag. `keyswitch_t.sh` 23/23 (cases 18-21 new; the switch's own cases now give the stable
  channel as files).
- **The order from here:** (1) a 1.6.3 release promoted to stable (the owner asks); (2) it stays out as long as the owner
  wants (the plan's "a few weeks"); (3) the switch's day as before: `--switch --yes`, the environment's secret, the merge.
  Nothing of it handles a key.

### Fixes
- **A Windows program's failure box says the real error** (the owner, 2026-11-28, with three photos: Starport: GE and
  Dead Frontier, started through Wine from a USB stick, both end at once (exit 3) and the box showed only Wine's
  `winebth` line, which is harmless and on every launch): `launch_report` now shows the earliest `err:` line of the log
  first and then its last lines, leaving out `fixme:` and Wine's driver-service setup (`winebth`, `wineusb`, the
  `scmdatabase_autostart_services` line after them); a log of nothing else says so. **And what it runs with** is read
  when a Windows program ends at once and shown in it: Wine's version, its 64- and 32-bit GL and Vulkan packages and any
  that is not installed cleanly, the OpenGL renderer, Vulkan's device, `/dev/dri`, the room left, and the newest logs —
  kept beside the program's log as `…/ID.diag.txt` (`LR_DIAG_CMD`, a fixed command; a test's own in `debreport.c`'s
  build). **The request is written first and the readings fill it in**: they come in a request of their own (`…-diag`, as
  the page never takes an id twice: `lxPortalPoll`'s `LX.seen`) that says whose box it fills (`"fill"`, `"of"`), which
  `wineold62.js` does, never a second box, and that carries only the readings and the file they were kept in (nothing the
  box already says), and that always comes: `lr_read_diag` keeps the check's lines, or a line of its own saying the check
  could not start or printed nothing — never nothing at all, which left two of the six runs in #762's CI with no readings
  request and no word about it. The box never waits for `glxinfo` or `vulkaninfo`, which can each take seconds. The newest logs are
  this account's only (`find … -uid $(id -u)`). The cause is the highest-ranked of Wine's lines (`lr_cause`): its own
  `wine: ` words of a failure, then any of its errors (`err:`, `err:winediag:`, its Direct3D channels), then Direct3D's
  other lines (`warn:d3d:`), a tie going to the earliest. The owner's block of commands did not have to be typed on the
  stick: it is what the box now says by itself, in 1.6.3 and after. `wineold162_t.sh` holds the error-first, the
  winediag, the `wine: ` and the `warn:d3d:` cases, the noise-only, the check read (its own request says only that), a Wine
  program's two requests (the case that would have caught the missing readings), a check that prints nothing (its line in
  the box and in the file) and the Debian-program (nothing read) cases; `wineold162_t.js` the box shown before the readings, then filled in, one box.
  PR #762.
- **Oracle's status line stays one line** (the owner, 2026-11-23 19:04 CST, with photos: a long "Goes To:" address wrapped
  onto a second line and the page above it jumped; 19:08 CST: "Add it as the first 1.6.3 fix"): PR #677.

### Part 1. The Office apps as native programs (moved from 1.6.2 Part 39, item 4)
WordPro, SpreadsheetPro and PresentPro, about 130 MB each today as web windows (1.6.2 Part 38's readings), rewritten as
native programs on librudolf-ui as the native Task Manager (1.6.2 #660) and native Settings (1.6.2 Part 39) were: each
its own /usr/bin program (rudolf-wordpro, rudolf-sheetpro, rudolf-presentpro), its checklist made from the web app's code and
tests, its windows screenshot-compared with the web version in Chromium mode (under 2 % different, light and dark, two
accent colours), its memory at idle against the web version, built in the release build within the base layer's budget.
- **The order:** WordPro first, then SpreadsheetPro, then PresentPro; one PR per app, or per part of an app when it is
  too large (WordPro: the editor and its toolbar, then styles, tables, pictures, then print and import/export).
- **The files:** documents open and save exactly as the web apps do (the same formats, the same rudolfd requests); a file
  saved by the native app opens unchanged in the web one and back.
- **The switch:** Native opens an app's native version only once that whole app passes (never half native, half web);
  until then the web app stays. Chromium and Lite keep the web apps.
- **Expected:** about 15-60 MB each instead of ~130 MB (as Task Manager went from ~130 to ~15 MB of its own), so the
  three open together free roughly 200-350 MB.
- **The owner's checklist:** each app on the Vivobook against Chromium mode's (every menu and toolbar button, a real
  document, spreadsheet and presentation of the owner's, printing), light and dark; the memory in Task Manager.
#### Files: Word compatibility (the owner, 2026-12-02)
SpreadsheetPro and PresentPro already read and write real Office files (`sprof45.js`'s `spToXlsx`/`spFromXlsx`,
`pprof45.js`'s `ppToPptx`/`ppFromPptx`, on the JSZip 3.10.1 the page already ships, MIT, in `base_v24.html`). WordPro does
not: its ".DOC" is the page's HTML behind a `<!--wp:` header, so Word and LibreOffice see a mislabelled web page, and
WordPro opens no Word file at all -- neither .DOCX nor the old binary .DOC. This section closes that gap, in this order,
one PR per item, each based on `main`; item 6 only once items 1-5 are merged. The rules for every item: Chromium is the
baseline and the page is never changed to make a native comparison pass; .RSHEET, .RDECK, .XLSX and .PPTX do not shift;
no new library unless one is truly needed (then MIT, BSD or Apache only, its exact version pinned and its licence beside
it); each app stays inside Part 1's 1 MB budget and out of `NATIVE_APPS[]`; no binary fixture is committed; and each
item adds its checks beside the existing ones and its own Status note under WordPro here, in the earlier notes' shape.
What the tree holds today (read 2026-12-02, `main` 28f9a943): `FD_DOC` (`filedlg59.js`) is `Rich document (.DOC)`,
`Web page (.HTM, .HTML)`, `Text (no formatting) (.TXT)`, and **WordLite** (`base_v24.html`, `defName:'LETTER.DOC'`)
uses the same list; `files25.js` opens `DOC`, `TXT` and `RTF` with WordPro; Settings' Default apps (`settings25.js`'s
`exts`) lists `DOC` and neither `RDOC` nor `DOCX`; `OFFICE_APPS` (`office45.js`) describes WordPro as "Documents (.DOC,
.TXT)"; the only lines that tell a person about .DOC are WordPro's own Notey's (its `KB` entry "saves to the C: drive as
a .DOC file" and its first `TIPS` line) -- Help's menu has none; `offEsc`, `offX`, `offXml` and `offDataUrl` are in
`office45.js` under those names; the page's Office test is `iso/qt/shell2/office_t.js`, the native one
`iso/qt/native/wordpro_t.sh` (`wordpro-check.yml`), and the native `wordpro.c` writes `LETTER.DOC` too.
1. **WordPro's own format, renamed honestly: .RDOC.** The same bytes -- the page's HTML with its `<!--wp:` header and
   `<style data-wp>`, everything WordPro keeps -- under the name SpreadsheetPro's .RSHEET and PresentPro's .RDECK already
   give their own formats. New documents save as .RDOC by default (`LETTER.RDOC`), and the Save
   dialog's types (`FD_DOC`) become, in this order: "WordPro document (.RDOC)", "Word document (.DOCX)", "Web page
   (.HTM)", "Text (.TXT)". **WordLite keeps today's three types** under a list of its own, since it writes HTML only and
   must not offer a .DOCX it cannot make (whether WordLite's own .DOC is renamed as well is the owner's to decide; this
   item does not touch it). **Opening is by content, never by the name alone:** a zip holding `word/document.xml` is
   .DOCX; an OLE compound file (`D0 CF 11 E0 A1 B1 1A E1`) is the old Word .DOC; text that starts with `<!--wp:`, or is
   HTML, is WordPro's own. So every .DOC WordPro saved before still opens, and is saved as .RDOC from then on -- said once,
   when that first save renames it, not on every save. `files25.js` opens .RDOC, .DOC and .DOCX with WordPro; Settings'
   Default apps gain .RDOC and .DOCX (Settings' search unaffected, its index regenerated only if a label changes);
   `OFFICE_APPS`' line names .RDOC and .DOCX; Notey's two lines say .RDOC. Until items 2 and 3 land, a .DOCX or an old
   .DOC answers with a clear "not readable yet", never a document that looks wrong.
   *Its checks:* an old .DOC opens; .RDOC round trips byte for byte; a zip and an OLE file are recognised after being
   renamed to something misleading (`.TXT`, `.RDOC`); the four dialog types in order; WordLite's list unchanged.
2. **.DOCX, read and written** -- a new `desktop/wpdocx64.js` in the style of `sprof45.js` and `pprof45.js`: one mapping
   table between the page's HTML and WordprocessingML, and the page's own JSZip.
   - **Written:** paragraphs and the heading styles (Heading 1-6, Title); bold, italic, underline, strikethrough,
     superscript and subscript; font, size, colour and highlight; alignment, indents and spacing; bulleted and numbered
     lists (`numbering.xml`); tables with merged cells, borders and shading; pictures (`word/media`); hyperlinks; page
     breaks; page size and margins (`sectPr`); headers and footers with page numbers; footnotes; comments
     (`comments.xml`); and the table of contents as fields. What has no Word form (text boxes, the checklist's boxes, the
     watermark unless it can be a header's shape) is **said once on save**, by name, never dropped silently.
   - **Read:** the same set back into WordPro's HTML, rebuilt through a fixed list of elements and styles and escaped with
     `offEsc` -- the file's own XML or HTML is never inserted. External links and images are never fetched (a linked
     picture opens as its description, saying so).
   - **Limits:** a zip over 50 MB, over 200 MB unpacked, or over 20,000 paragraphs is refused with a clear message saying
     which limit, before anything is unpacked past it.
   - *Its checks:* page -> .DOCX -> page for each feature of the written list; a hand-written .DOCX read; each limit's
     refusal; a zip bomb; an external image left unfetched; markup in the file's text coming out escaped.
3. **The old binary Word .DOC (Word 97-2003), read only.** The OLE compound file, the `WordDocument` stream's piece table
   (CLX) for the text, paragraphs and tables as text, and bold, italic, underline and font size where the character runs
   (CHPX) can be read. On opening, once: "Opened from an older Word format: some formatting may be missing. Save it as
   .DOCX or .RDOC." Nothing is ever saved back to .DOC. An encrypted file, a Word 6 file and a damaged one each get a
   message that says which, never a crash. The same limits and escaping as item 2.
   *Its checks:* a small .DOC built inside the test or made on the runner (nothing binary committed); its text and
   paragraph breaks; a bold word; an encrypted file's message; a truncated file's message.
4. **Checked against LibreOffice, in CI** -- a check workflow that installs LibreOffice on the runner only, never in
   Rudolf OS. Its fixtures are made fresh there: a known document written as HTML, converted by `soffice --headless
   --convert-to docx` and `--convert-to doc`, each opened by WordPro with its text, headings, list, table and bold words
   matching. WordPro's own .DOCX goes back through LibreOffice to text and to PDF: it opens, the text matches, the page
   count is right; and WordPro -> .DOCX -> WordPro keeps the whole of item 2's set. The same for SpreadsheetPro's .XLSX
   (values, formulas, sheet names, merged cells) and PresentPro's .PPTX (slide count, titles, text, pictures): opened
   without repair, converted to PDF. The Word-only features that are not kept are listed in the PR **from those runs**,
   never from memory; a check that cannot run is reported as not run, never as passed.
5. **Native: the same files.** When the native WordPro's files step comes (today it writes the page's .DOC, `wordpro.c`'s
   `LETTER.DOC`), it uses exactly these formats and this mapping: .RDOC by default, .DOCX through the same table, the old
   .DOC read only, the same sniffing and limits. A test that a file saved by the page opens the same in the native app is
   written now and **skips cleanly, saying so, while the native app has no files step** -- a skip that cannot be mistaken
   for a pass. The page is never changed to match Native.
6. **Optional, and last: OpenDocument** -- only once items 1-5 are done and merged: .ODT read and written in WordPro,
   .ODS and .ODP read in SpreadsheetPro and PresentPro, checked against LibreOffice as in item 4. If it needs a new
   library, the owner is asked first.
- **Every item:** each new place that makes HTML from a file's data is reviewed, then `python3 iso/systools/htmlsinks.py
  --update` is run from `iso/` and `iso/systools/htmlsinks.json` included; the PR says how far WordPro is, that it is
  still out of `NATIVE_APPS[]`, and its size against the 1 MB budget.
- **The owner's checklist:** a real Word .DOCX and an old .DOC from Word opened in WordPro; WordPro's .DOCX opened in Word
  (or Word Online) and in LibreOffice; an .XLSX and a .PPTX from SpreadsheetPro and PresentPro opened in Excel and
  PowerPoint.
#### Status (2026-12-02, session): WordPro's files, item 1 -- .RDOC, and a file told by its bytes
- **What was wrong:** WordPro saved its own HTML as `.DOC`, the name of Word's format, so Word and LibreOffice were handed a
  mislabelled web page; and it decided what a file was by its name alone, so a real Word file opened as whatever its bytes
  looked like as text (a .DOCX named `.TXT`, or an old Word .DOC brought in by *Import*, came up as a page of symbols).
- **What changed:** new documents save as `LETTER.RDOC` -- the same bytes, header and `<style data-wp>` as before. A
  document opened from a `.DOC` is saved as `NAME.RDOC` at its first save, with one note ("Saved as NAME.RDOC. WordPro's
  own documents are called .RDOC now... NAME.DOC is left as it was"); every save after that says nothing, and if a
  `NAME.RDOC` is already there the Save dialog asks where instead of replacing it. `wp25.js`'s `wpKind` reads the first
  bytes, never the name: an OLE compound file is the old Word format, a zip is looked into (`wpZipKind`, JSZip's index
  only: a Word .DOCX holds `word/document.xml`), `<!--wp:` is WordPro's own, then HTML, then text; a `data:` value that
  is not text is "not a document". Opening a path (File Explorer, Recent, a link), the Open dialog, its old list and
  *Import* (which now reads the file's bytes rather than its text) all go through it, and what cannot be read yet is
  said by name -- "... is a Word document (.DOCX). WordPro cannot read Word documents yet ... Nothing was opened." --
  with the window left as it was, untitled. `FD_DOC` is the four types in order (WordPro document, Word document, Web
  page, Text); a .DOCX chosen there is refused out loud and nothing is written, until item 2. The Open dialog's first
  type is *Documents* (.RDOC, .DOC, .DOCX, .HTM, .HTML, .TXT) so the old .DOC files are listed; **WordLite keeps its own
  three** (`FD_LITE`), since it writes HTML alone. `files25.js` and `openPath` open .RDOC, .DOC and .DOCX with WordPro;
  Settings' Default apps list .RDOC and .DOCX; File Explorer names them *WordPro document* and *Word document*; Oracle
  shows a .RDOC as it shows a .DOC; the Office group's line and Notey's two lines say .RDOC.
- **Its test: `iso/qt/shell2/rdoc163_t.js` (`wordpro-files-check.yml`), 25 passed, 0 failed:** the four types and the
  dialog showing them with `LETTER.RDOC`; .DOCX refused with nothing written; WordLite's three; an old .DOC opened with
  its heading, bold word and A4 page setup; its first save writing `OLD.RDOC` with the note, `OLD.DOC` untouched, the
  title `OLD.RDOC - WordPro`, and a second save silent; .RDOC byte for byte; `wpKind` on a .DOCX named `.TXT`, an OLE
  file named `.RDOC`, a plain zip named `.DOCX`, a real .DOCX, the old .DOC and a text file; each of the three opened
  with its own message and an empty, untitled window; the Open dialog's list; *Import* of an OLE file named `notes.txt`
  and of an old .DOC; the openers, the default opening of .RDOC and .DOCX, the type names, the Office line and Settings'
  Default apps; no page errors. `editors59_t.js` (Notepad's and WordLite's dialogs) runs in the same workflow.
- **Not in this step, by the plan's own split:** reading and writing .DOCX (item 2) and reading the old Word .DOC (item 3)
  -- both answer "not readable yet" here -- LibreOffice in CI (item 4) and the native WordPro's files (item 5: it still
  writes `LETTER.DOC`, the page's old name for the same bytes, which the page opens). WordPro is still **not** in
  `NATIVE_APPS[]`; the page's `wp25.js` grew by 2.7 KB.

#### Status (2026-11-28, session): WordPro's menu bar -- the page's eight menus, and what they hold today
- **The app had no menus at all** (its step 1 ended at the toolbar, and the plan's step 2 begins with the menu bar), so
  nothing the page puts behind a menu existed: Undo, Find, the zooms, the alignments, About. `wordpro.c` now has the
  page's own `MENUS` (base_v24.html): **File, Edit, View, Insert, Format, Table, Tools, Help**, in the page's order, each
  item with the page's label and its key (Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+P, Ctrl+K, Ctrl+H, Ctrl+Enter...), and its
  separators where the page has them -- **generated, not copied**: `mkwordpro.py` reads the menu bar at build time, as it
  already read the styles and the fonts, and writes each item with an id (`WPI_FORMAT_BOLD`, `WPI_VIEW_ZOOM_50`); the app
  says which command it has by that id, so a label the page renames follows the page, and an item or a whole menu bar the
  page loses stops the build (`a page without MENUS was not read`) instead of leaving hand-copied text behind. The one
  shape it must work to read -- the page builds View's six zooms with a `.map` -- is expanded from the page's own list,
  and any other computed item is refused by name.
- **An item is wired where its command exists:** Edit's Undo, Redo, Select all, Find… and Find and replace…; View's six
  zooms (50-200 %); Format's bold, italic, underline, strikethrough, sub- and superscript, Clear formatting, Bulleted
  list, Numbered list, Increase and Decrease indent; Help's Keyboard shortcuts and About WordPro; File's Close. They call
  the same functions the toolbar's buttons do, so a menu and a button cannot disagree.
- **The rest is greyed and refuses**, as SpreadsheetPro's are until their step: the file commands (New, Open…, Save,
  Save As…, the two exports, Page setup…, Print…, Document statistics…) with the .DOC format in step 3; Insert's tables,
  pictures, links, page breaks, dates, footnotes, the contents, headers and page numbers; Table's rows and columns;
  Tools' Notey and page colour; View's layouts, outline, marks, spell check and Notey -- they are listed so a person can
  see what is coming, and no greyed item acts.
- **Its test (the same workflow): 18 passed, 0 failed.** Case 14 reads the bar from the state: `mb 8 File,Edit,View,Insert,
  Format,Table,Tools,Help`. Case 15 opens File (`RUDOLF_WP_DO=menu:0`, the check's hand on a bar it cannot aim) and finds
  `menuopen File 14` with Page setup… and Print… in the greyed list and Close not in it. Case 16 runs Format ▸ Bold
  through the menu's own dispatch (`mi:4:0`) and finds the writing tagged `b`, which is what the toolbar's B leaves.
  Case 17 does what case 9 does for the styles: a copy of the page with `MENUS` taken out, and `mkwordpro.py` refuses it
  by name rather than writing a bar of its own. Case 18 pins, menu by menu, how many of the page's commands the app has
  not got (File 10, Edit 4, View 6, Insert 15, Format 10, Table 12, Tools 4, Help 1 -- 62): a command the page adds moves
  a number and the test fails, so nothing joins the bar as a silent greyed entry, while a wired one the page renames or
  drops stops the build by its id.
- **Not in this step:** the commands behind the greyed items (their steps), the keyboard's Alt+letter paths to a menu, and
  the screenshot comparison against the web WordPro. `wordpro` is still **not** in `NATIVE_APPS[]`: the native desktop
  keeps opening the web WordPro until the whole app passes.

#### Status (2026-11-28, session): SpreadsheetPro's mouse -- the drags, and the fill handle
- **The app handled no motion at all** (the step before this one said so): only a press. The page's own mouse is now here
  (spro45.js's `mousedown` with its `drag`, `drag.col`, `drag.row` and `fillDrag`, its `mm` and `mu`, the handle's 7 px
  square in `drawSel`, and `doFill`):
  - **From a cell**: a press chooses the cell and a drag grows the choice from where the press began (Shift still grows
    it from the press before), the cursor following it and the grid scrolling it into view as the page's own does.
  - **From a head**: a press takes the whole column or row, and a drag across the other heads grows it, as the page's
    `drag.col`/`drag.row` do; the cursor goes to the top (or left) of the view, as before.
  - **The fill handle**: the page's 7 px blue square (in white round it) now sits at the choice's bottom-right corner;
    pressing it starts a fill drag, and a dashed rectangle shows what the release would fill, on the drag's longer axis
    exactly as the page chooses it. The release fills: numbers go on by their line of best fit (1, 2 becomes 3, 4), a
    single number is copied, weekdays and months continue (full names or their first three letters, the case kept), a
    word with a number in it continues that number ("Item 1", and a leading zero's width), and a formula is copied with
    its **references moved** (`=A1*2` in B1 becomes `=A2*2` in B2 and `=A3*2` in B3; `$A$1`, `$A1` and `A$1` stay as they
    are; a sheet's name before `!` and a word in a string are not references). The filled cells keep the style of the ones
    they came from, the whole drag is one step of the history, and the filled range is left chosen -- the page's own
    results.
- **Its test (the same workflow): case 25, new**, with the mouse as a person holds it (Xvfb and xdotool: a press, motion
  part of the way and the release, tried again while what it should leave is missing): a book of 1 and 2 in A1:A2 with
  `=A1*2` in B1; A1 dragged to B2 finds `sel 1 1 0 0 1 1` and `A1:B2`; A1 dragged to A2, then its handle down to row 4's
  middle, finds A3 3, A4 4 and the choice `A1:A4`; B1's handle down to row 3's middle finds `=A2*2` (shown 4) and
  `=A3*2` (shown 6); A's head dragged to C's finds `sel 0 2 0 0 99999 2` and `A1:C100000`; the book is marked unsaved and
  the window still answers. A cell's middle is 46 + 80 c and 22 + 20 r from the grid's corner (the state's `area` line),
  and a choice's handle is at its corner, so the check computes both.
- **Not in this step, by the page's own split:** the page's scroll while the pointer is held past the edge, double-click
  on the handle (its fill as far as the column beside), the comments' tooltip on rest, the borders' drag to resize, and
  the rest of Part 1's steps; the native desktop keeps opening the web SpreadsheetPro until the whole app passes, and
  `sheets` is still not in `NATIVE_APPS[]`.

#### Status (2026-11-28, session): SpreadsheetPro's heads -- a press takes the whole column or row, and the status line adds it up
- **The heads answered nothing:** a press on a column's letter, a row's number or the corner returned before it was
  handled ("choosing a whole row or column is a later step"), so a person had no way to choose a column -- and so no way
  to see its sum, make it bold or empty it. The press is the page's now (`spro45.js`'s mousedown): a column's head takes
  the whole column from row 1 to 100 000, a row's head its whole row to ZZ, the corner the sheet (`A1:ZZ100000`, the
  page's `selAll`), and Shift grows the choice from where it started. The cursor goes to the top of the view, where the
  page puts it, so a head's press never throws the sheet to its last row.
- **The figures follow the choice:** the status line's Sum, Average, Min, Max and Count were worked out only for a choice
  of 20 000 cells or fewer, which a column never is; they now read the sheet's own cells inside the choice -- the page's
  `eachIn` -- so a column is added up and a range gives the same answer as before.
- **A big choice is bounded as the page bounds it:** a format over more than 200 000 cells (a column, a row, the sheet)
  takes the cells that hold something plus the ones on the screen, as the page's `styleSel` does, so a hundred thousand
  empty cells are not given an entry each; a style asked for with none to put on the cells walks nothing at all; Clear
  contents and Delete on such a choice take the cells that hold something rather than returning without a word; and Clear
  formats walks the sheet's own cells, which is the whole of it, since only a cell that holds something has a format to
  take (it walked the choice's rectangle until this was fixed: the whole sheet was 70 million places to look at).
- **The fault this step found:** the choice's tint painted every cell of it -- 100 000 rows for a chosen column and 70
  million for the sheet -- so a press on the corner left the window painting cells the clip throws away, and every press
  after it went unanswered (the check saw the press "do nothing" while the app was still running, its window in place).
  It paints the visible rectangle now, both ends, and the rest as the sheet is scrolled to.
- **Its test (the same workflow): 23 passed, 0 failed, 343 552 bytes**, hardened (the app's budget is 1 MB). Case 24
  opens a book of seven cells (A1 5, A2 10, A3 15, B1 `x`, A5 4, B5 6, C5 8), presses column A's head and finds
  `sel 0 0 0 0 99999 0`, the name box's `A1:A100000` and `agg 34|8.5|4|15|4`; Shift and B's head grow it across
  (`A1:B100000`, `40|8|4|15|6`, B1's text counted and not summed); row 5's head takes its row (`A5:ZZ5`,
  `18|6|4|8|3`); the corner takes the sheet (`A1:ZZ100000`, `48|8|4|15|7`), and Format ▸ Clear formatting over it --
  `RUDOLF_SP_DO=clearf`, the check's hand on a row it cannot aim -- leaves the book changed (`dirty 1`) with the window
  still answering, which a walk over the rectangle would not; and Delete on column A takes its four cells
  and nothing else (`cells 3`, C5's 8 still there), Ctrl+Z putting them back (`cells 7`). The state's new `area x y`
  line is where the grid sits in the window, because a head's press is at its corner and a check cannot guess it; each
  press is tried again while its effect is missing, and a failure prints what every press saw.
- **Not in this step, by the plan's own split:** a drag from a head (or from a cell, or the fill handle) -- the app
  handles no motion at all yet, which is the step that gives the grid its drags -- Ctrl+click for a second range, the
  widths, hiding and freezing of rows and columns, and the rest of Part 1's steps. The screenshot comparison is still
  not in it: it comes with the step that makes every view of the window. The native desktop keeps opening the web
  SpreadsheetPro until the whole app passes, and `sheets` is still not in `NATIVE_APPS[]`.

#### Status (2026-11-28, session): WordPro's functions check -- what the page's own commands were doing to the writing
- **Undo took the marks with it:** Ctrl+Z put the text back but not the bold, the italic or the find mark, because a
  step was the characters alone. A step is now the writing *and* its tag set, taken before each change (serialised with
  GTK's own tag set), so undoing a letter leaves the bold where it was, the choice and the cursor go back with the text,
  and Ctrl+Shift+Z is the redo the page has.
- **The block commands:** Bullets, Numbering, Indent and Outdent did nothing on a person's choice and could only add --
  a second press added another bullet. They act on every line of the choice, a second press takes the bullet or the
  number off (as the page's `wpBlock` does), the numbering counts up line by line, and the lines are taken by number so
  an inserted prefix does not move the ones still to come.
- **The formatting steps and Find:** a style, font, size, colour, alignment, spacing or list change is a step of the
  history now (they were applied and forgotten); Ctrl+F puts the page's `find` tag on the match, not only the choice;
  bold/italic/underline/strike are toggles of their own (a second Ctrl+B takes bold off and leaves italic), sub and sup
  take each other off, and the styles do not stack.
- **Its test (the same workflow): 13 passed, 0 failed, 278 856 bytes.** Cases 10-13: the undo that keeps the bold and
  the find mark that is on the writing; a bullet on and the same press taking it off. The bullets cases open their own
  app (`RUDOLF_WP_DO=bul`, the check's hand on the toolbar's buttons, which it cannot aim) and count the characters the
  command put in.
- **A claim that was wrong:** a "replace-all hang" I had listed is **not** real -- GTK's `gtk_text_buffer_insert`
  advances the iterator past what it inserted, so the loop always moves on. Nothing was changed for it.

#### Status (2026-11-27, scheduled task): WordPro begun, step 1 (the editor and its toolbar)
- **Branch `wordpro-1`:** `iso/sys/apps/wordpro.c` (`/usr/bin/rudolf-wordpro`, with librudolf-ui) has the page's window
  (980 x 646), the toolbar of `.wp-tb` -- the paragraph styles, the fonts, the size with its - and +, bold, italic,
  underline, strikethrough, sub- and superscript, the text colour and the highlight, the four alignments, bullets,
  numbering, the indent, the line spacing, clear formatting, undo, redo and Find -- the page's white sheet on its grey
  area with the 96 px margins and the 816 px width of Letter, and the status line's page, words, characters and zoom.
  Find and replace is the page's bar (next, previous, replace all, close). `iso/sys/apps/mkwordpro.py` reads WP_STYLES
  and WP_FONTS from `base_v24.html` at build time, so the toolbar's lists are the page's (9 styles, 12 fonts).
- **Its test:** `iso/qt/native/wordpro_t.sh` (`wordpro-check.yml`): built with `RUI_WERROR=1`, then used under Xvfb with a
  stand-in rudolfd -- the window, the lists, typing counted, Ctrl+B tagging the choice, Ctrl+F choosing what it finds, a
  second line counted the page's way (its newline is not a character). The screenshot comparison against the web WordPro
  is **not** in it yet: it comes with the step that makes every view of the window, so that no view can pass by being
  unfinished.
- **Branch `wordpro-3`: the page's menu bar** (`.wp-mb`): File, Edit, View, Insert, Format, Table, Tools and Help, each
  menu the page's own items in the page's order and with its shortcuts. What the editor can already do acts -- New,
  undo, redo, cut, copy, paste, select all, find and find-and-replace, the page's six zooms, the six toggles, the four
  case changes, clear formatting, bullets, numbering, the indent, block quote, the date and time insertions, document
  statistics, the keyboard shortcuts and About -- and what needs a later step is drawn unavailable, as the page draws an
  item that cannot be chosen. A toggle that is on, and the zoom in use, carry the page's check mark. The dropdowns are
  `rui_menu`, the desktop's menus in the page's look.
- **Branch `wordpro-4`: the bar's shortcuts, and step 2 begun** (tables and pictures): Ctrl+H opens the Find bar on its
  replace box and Shift+Ctrl+V pastes the clipboard's text alone, as the bar advertises; the document model is decided
  below; pictures and tables are places in the writing with their own data (a picture's bytes and size, a table's cells),
  the page's default 3 x 3 table, and a picture chosen through GTK's own file chooser until the page's dialog comes.
- **Branch `wordpro-5`: saving and opening the page's .DOC** (step 2's file half): the document is written as the page
  writes it -- `<!--wp:{meta}-->`, `<style data-wp>` with the page's stylesheet (read from `base_v24.html` at build time,
  so it cannot drift), the blocks as its HTML (paragraphs, the inline tags, the colour and font spans, `<table>` with
  `<th>`/`<td>`, `<img src="data:...">`) -- and opened by parsing that same subset back into the model, refusing nothing
  silently. `File > Open...`, `Save` and `Save As...` are live in the bar (GTK's own choosers until the page's dialogs
  come), with Ctrl+O and Ctrl+S; a document remembers its file. The check opens a document in the page's exact shape,
  saves it, and opens and saves that again: the same bytes, which is the round trip the model promises.
- **Branch `wordpro-8`: the unsaved changes, and format changes as steps of the history**: the title is the page's --
  the file's name, or Untitled, and `*` while the writing is not in its file -- and New, Open and Close ask the page's own
  question first (`Save changes to NAME?`, Cancel / Don't save / Save), the window's own close included, so nothing is
  thrown away unanswered; saving or opening puts the `*` away. Format changes (bold, italic, underline, strikethrough,
  size, colour, font, style, alignment, spacing, clear) are steps of the history as typed text is: an entry keeps the
  writing's runs of tags beside its text, so Ctrl+Z takes a bold away and leaves the writing, and Ctrl+Y puts it back.
- **Branch `wordpro-9`: the page's Insert table dialog, and a table's heading row and borders** (the dialogs step begun):
  `rui_form` in librudolf-ui is the page's `dialog()` with fields -- a label and its input on a row, a text, a number or
  a check, the page's primary as the last button, Escape as Cancel -- and it keeps its own copy of the fields, since the
  press comes long after the action that opened the dialog returned (a bug the check caught as `free(): invalid pointer`,
  the dialog's case now running under gdb so a crash says where it was). The Table menu's *Insert table...* and the Insert
  menu's *Table...* open the page's dialog -- Rows 3 (1 to 50), Columns 3 (1 to 20), *Header row* and *Borders* on,
  Cancel / Insert -- and Insert makes the table it asks for. A table keeps the two choices: `<th>` in its first row only
  when it has a heading row, and the page's `wp-t nb` class (a table whose borders are not drawn) when it has none -- in
  the model, in every history entry (so an undo or a redo brings them back), in what the page says (`tbl hdr 1 nb 0`) and
  in its .DOC -- and the parser reads both back, so the web WordPro's `wp-t nb` opens and saves unchanged. The check opens
  the dialog as its menu opens it and presses Insert through the answer file (3 x 3, `hdr 1`, `nb 0`, nine cells), and
  opens and saves a `.wp-t nb` table with no heading row (`hdr 0`, `nb 1`, the same class and no `<th>` in the file that
  comes back). 25 cases, all green (340640 bytes).
- **Branch `wordpro-10`: the page's Insert picture dialog and its picture tools** (item 1's next dialogs): the page's
  `imgDialog` -- *From computer*, *Web address*, *Description*, Cancel / Insert -- and its `imgTools` -- *Width* (Original,
  25, 50, 75, 100 % of the sheet), *Align* (In line, Left, Right, Centered), *Description*, and Delete picture / Cancel /
  OK -- which opens as the page's opens, on a click on the picture. `rui_form` gains the two fields those dialogs need: a
  **choice** (the page's `<select>`: its options' own words kept as ids and shown translated, so no callback compares
  translated words) and a **file** (the path, with the button that chooses one), plus `rui_form_field` and
  `rui_form_value`, the way a test reaches into a form: the check's answer file now fills a dialog's fields before it
  presses its button. A picture keeps `alt`, `wpct` (a share of the sheet's 816 px) and `walign` beside its bytes and its
  size, so an undo or a redo brings them back, the page says them (`pic alt 'Deer' w 50 align 3`) and its .DOC carries
  them as `alt="..."` and the style imgTools writes (`max-width:100%`, `width:NN%`, the float with its margin, or
  `display:block` for centred) -- and the parser reads them back, so the web WordPro's picture opens here as it was and
  saves as it was. A **web address is not read yet**: the page asks the firewall first and reads the image the browser's
  way, and both are a step of their own, so that field says so out loud. The check's cases 26-28 are the dialog filled by
  name (a file and a description), the tools set as one step of the history, and a .DOC whose picture carries
  `alt="Deer &amp; fir"` with a 75 % left-floated style, read as `w 75 align 1` and written back byte for byte. 28 cases,
  all green (349800 bytes); the check found the width tool's style read as max-width's 100 %, which is fixed.
- **Branch `wordpro-11`: the page's Hyperlink and Special characters dialogs, and a link in the model** (item 1's next
  dialogs): `linkDialog` -- *Text* and *Address*, Cancel / OK, and *Remove link* when a link stands at the cursor, on
  Ctrl+K as on its Insert item -- with the page's own rules: an address that starts with a scheme (`http:`, `https:`,
  `mailto:`, `file:` or `#`) is used as typed and anything else gets `https://`, the words are the typed ones or the
  address itself, an empty one or a bare `https://` is refused, and the words replace what was chosen, as its
  `insertHTML` does. A link is now part of the model: a run of the writing carrying its address in its own tag
  (`a:<address>`), which is what the history carries with the words, what the state says (`link <address>`), and what the
  .DOC writes as `<a href="...">` and reads back -- so the web WordPro's link opens here as it was and saves as it was. A
  run's tags are held apart by the ASCII unit separator instead of a comma, so an address holding a comma comes back
  whole. The **Special characters** dialog (`specialDlg`) is the page's own `WP_CHARS`, now read at build time by
  `mkwordpro.py` like its styles and fonts, in its 12-column grid: a press puts the character in and leaves the dialog
  standing (as a click on the page's dialog body does) and *Close* ends it -- `librudolf-ui` gains `rui_pick` for a dialog
  of small buttons, and `rui_pick_click` for a check to press one by its own character. The check's cases 29-31 are the
  dialog filled by name (an address without its scheme becomes `https://example.com`), the same dialog opened on that
  link by Ctrl+K with its Cancel keeping it, a .DOC's `<a href>` read and written back byte for byte, and `©` and `—` put
  in by the character dialog with it still standing until Close. 31 cases, all green (363256 bytes). The check found
  three things, all fixed: a tag that ends at a place is not one of the tags at that place (so the caret just after a
  link's words was said to be outside it, and is inside it now, as a browser's caret at an anchor's end is), the
  characters count was counting bytes (an em dash was 3), and the case's window search by pid finds nothing under the
  debugger, so it looks for the window by its name.
- **Not in this step, by the plan's own split:** the dialogs of those items that are still to come (open, save, import,
  export, page setup, print, header and footer), the Table menu's other items (insert and delete a row or a column, merge,
  shade, toggle borders and header row), the picture's web address and the way a floated picture wraps the writing round
  it, following a link (the page's Ctrl+click and Oracle's browser), its *Bookmark* and *Links in this document* items,
  page setup, headers and footers, the table of contents, printing, and the rest of the page's HTML (lists, the paragraph
  classes' other blocks, a nested table) -- steps 1 to 3. The native desktop keeps opening the web WordPro until the
  whole app passes, and `wordpro` is **not** in `NATIVE_APPS[]` yet.

#### The document model (decided 2026-11-27, step 2 begins: tables and pictures)
The native document is the page's document, not a text buffer that happens to look like one.
- **What a document is:** a sequence of blocks. A block is a paragraph -- text with its inline tags (bold, italic,
  underline, strikethrough, sub- and superscript, the colours, the font and size, the paragraph styles and alignments) --
  or an object: a picture or a table. Text lives in the text view's buffer; an object is a place in that same buffer (a
  child anchor, which the page itself keeps as its placeholder character U+FFFC) whose data is held beside it, so the
  cursor, the counts and the undo still move through one writing in order.
- **A picture** is its image, its pixel size and its alt text. **A table** is a grid of cells, each cell an ordered list
  of blocks (the page's `<td>` holds paragraphs, lists and nested tables too); the first cut gives each cell one
  paragraph -- the page's default 3 x 3 with a header row and borders -- and its cells' words are part of the page's
  word count.
- **What it means for the page's .DOC** (exactly the file the web WordPro writes, its `serialize()`): saving writes that
  file -- `<!--wp:{meta}-->`, `<style data-wp>` carrying the page's own stylesheet, then the blocks as the page's HTML: a
  paragraph as `<p>`/`<h1>`-`<h4>` with the page's classes and its inline tags as `<b>`, `<i>`, `<u>`, `<s>`, `<sub>`,
  `<sup>`, `<span style="color:...">`, `<span style="font-family:...;font-size:...">`; a table as `<table>` with `<th>`
  and `<td>`; a picture as `<img src="data:image/png;base64,...">` with its width and height. Opening parses that same
  subset back into blocks, and refuses out loud a file it cannot read rather than dropping silently what it does not
  understand (the page's own rule). The test the save must pass: a document the web WordPro saved opens here unchanged,
  and one saved here opens there unchanged.
- **What it costs, and what the first cut leaves out:** an entry of the history is the text with its places and, at each
  place, the object itself -- a picture's bytes (one copy shared by the writing and every entry that has it, so an
  unchanged picture costs nothing per step) and a table's cells -- so undo and redo take an object away and put the object
  back, never a place with nothing behind it. Two things that follow, and that the first cut had to learn: an entry keeps
  its own text, the places included (what a save reads leaves them out, which is right for the page's words and would lose
  where an object stands), and the page's objects are taken away before the text that holds their places is written again
  -- a widget destroyed in the middle of the buffer's own change stops the window (undo, New and an opened document) -- and
  typing in a table's cell is a step of the history as typing on the page is, since a cell's words are part of the page
  (Ctrl+Z standing in the cell is the page's undo, and the entry keeps the cells' text). A cell holds one paragraph, with no inline spans inside it yet; the page's
  insert dialogs (rows, columns, header row, borders; a picture's size and text) come with the dialogs step, so the menu
  inserts the page's default table and asks for a picture's file through GTK's own chooser.

#### Status (2026-11-28, session): SpreadsheetPro's functions check -- a changed book is not thrown away
- **The fault a person hits:** File ▸ Close threw the book away without a word (a bare `gtk_widget_destroy`, no
  `delete-event`), and New and Open replaced the cells outright. All four ways out now ask first -- the window's own X,
  File ▸ Close, New and Open... -- in the page's own overlay inside the window, with the page's three answers: **Save**
  writes the book (through the chooser when it has no file, and the act that was put off runs when that save finishes),
  **Discard** goes ahead, **Cancel** stays where it was and writes nothing. The question names the book as the page's
  does (`Book1`, or the file's name), and the status line says it too.
- **Closing ends the program:** the window's destroy alone left the loop running with the book gone, so a closed
  SpreadsheetPro stayed behind as a headless process; the window and the loop go together now.
- **Its test (the same workflow): 22 passed, 0 failed, 339 320 bytes.** Three cases of the guard. Case 20 closes a book
  of two cells with a change in it: the question is up, `dirty 1`, both cells still there, the file's bytes untouched,
  and Escape (the Cancel answer) leaves the book, the cells and the bytes as they were. Case 21 answers Save and finds
  the change written in the page's own JSON (`[[0,7],[702,"keep"]]`) with the window gone. Case 22 closes a book with
  nothing to lose and no question is asked. The check's hand on the X is `RUDOLF_SP_DO=close` (it waits for the first
  change and asks again while the question is put off) and its answer is `RUDOLF_SP_ANSWER=save|discard|cancel`, which
  calls the same callback a press on the overlay's button does (the overlay cannot be aimed by the check); the state's
  `answer` line (0 Cancel, 1 Discard, 2 Save) lets a case see which answer was given. Escape counts as Cancel, which is
  what `rui_confirm` hands its callback as -1.

#### Status (2026-11-27, scheduled task): SpreadsheetPro begun, step 1 (the window, the grid and its formulas)
- **Branch `sheetpro-1`:** `iso/sys/apps/sheetpro.c` (`/usr/bin/rudolf-sheetpro`, with librudolf-ui) has the page's window
  (1000 x 660) as `desktop/spro45.js` draws it: the page's eight menus (File, Edit, View, Insert, Format, Data, Tools,
  Help -- File's 15 rows and Data's 12, each of them working here or greyed as the page draws an item it cannot choose),
  the toolbar (the fonts and the sizes, bold, italic, underline, strikethrough, the text and fill colours, the three
  alignments, Σ, undo, redo, clear; the number formats, wrap, merge, borders, sorting, filtering and charts greyed for
  their later steps), the name box and the formula bar, the grid drawn with the page's own values (a head of 46 x 22 px,
  a column 80 px and a row 20 px at 100 %, the lines `#e2e3e3`, the head `#f3f4f6` with `#444` letters, the choice
  `#1a73e8` at 12 % with its 2 px border), the sheet tab and the status line with what a choice adds up to and the zoom.
- **What a cell is:** what was typed, never a parsed value, with its style beside it, as `sprof45.js`/`spreng45.js` keep
  it: numbers (`$` and commas allowed, a trailing %), text, TRUE and FALSE, and formulas -- references (`A1`, `$A$1`),
  ranges (`A1:B9`), `^ * / + -`, the comparisons, `&`-less strings, and SUM, AVERAGE, MIN, MAX and COUNT, with the errors
  `#DIV/0!`, `#VALUE!`, `#NAME?` and `#CIRCULAR!` (a reference that comes back to its own cell). 100 steps of undo and
  redo, each a copy of the sheet as it stood (the page's own "the cells as they were").
- **Its keys, the page's:** typing, F2, Enter (down, and back to the column the row started in when it was typed with
  Tab), Tab and Shift+Tab, Shift+Enter, the arrows, Ctrl+arrows to the edge of the data, Shift+arrows choosing more,
  Delete, Ctrl+Z and Ctrl+Y, Ctrl+B/I/U/5, Ctrl+` for the formulas, Ctrl+A, Ctrl+G and the name box (`A1`, `A1:B2`),
  Alt+= for the numbers above, Ctrl+C/X/V as tab-separated text.
- **Build time:** `iso/sys/apps/mksheetpro.py` reads the toolbar's lists from the page itself (`desktop/office45.js`'s
  OFF_FONTS, `desktop/spro45.js`'s sizes and SP_NF), as `mkwordpro.py` does for WordPro: a list it cannot find stops the
  build rather than shipping a blank toolbar.
- **Its test:** `iso/qt/native/sheetpro_t.sh` (`sheetpro-check.yml`): built with `RUI_WERROR=1` and checked hardened,
  then used under Xvfb with a stand-in rudolfd -- **14 passed, 0 failed, 317 072 bytes**: the window and its title, typing
  with Enter, a formula worked out (A3 = A1 + A2 is 12), the formula bar and the name box, Tab's run and Enter's return,
  `#DIV/0!` and `SUM(A1:A3)`, Ctrl+Down, Ctrl+A with the status line's figures (Sum 48, Average 12, Min 5, Max 24,
  Count 7), undo and redo, Ctrl+B twice, Ctrl+`, the name box's cell and range, the page's 15-row File and 12-row Data
  menus, and `mksheetpro.py` refusing a page it cannot read.
- **Not in this step, by the plan's own split:** the files (`.RSHEET`, CSV, `.xlsx`; open, save, print, PDF), charts,
  conditional formatting, data validation, sorting, filtering, the number formats, wrap, merge, borders, row and column
  sizes, frozen panes, more than one sheet, and the assistant -- steps 2 and 3. The screenshot comparison against the web
  SpreadsheetPro is **not** in it yet either: it comes with the step that makes every view of the window. The native
  desktop keeps opening the web SpreadsheetPro until the whole app passes, and `sheets` is **not** in `NATIVE_APPS[]`.
#### Status (2026-11-28, session): PresentPro's functions check -- the notes and the order of the deck
- **The notes were outside the undo:** typing a speaker's note and pressing Ctrl+Z undid the last *slide* change while
  the note stayed, because the notes were written onto the slide as they were typed and never entered the history. They
  are a step of the history now, taken when the typing pauses (one keystroke is not a step, a sentence is), and undoing
  from the notes puts the notes back and touches nothing else.
- **A slide could only stay where it was typed:** Ctrl+Up and Ctrl+Down move the chosen slide up or down the deck (the
  choice goes with it, and it is one step of the history). The page's Slide menu has the same two rows.
- **Its test (the same workflow): 18 passed, 0 failed.** Case 17 types a note (`notes:Speaker's line`), finds it on the
  slide and sees the step it puts on the history (`hist 1 2`), then presses Ctrl+Z: the note is gone and the history
  went back exactly one step (`hist 0 2` -- the history counts its first step as 0). Case 18 makes a slide and moves it
  up: `cur 0`, the new slide first, the title slide second.
#### Status (2026-11-28, session): SpreadsheetPro step 2 begun (the .RSHEET file)
- **Branch `sheetpro-2`:** a .RSHEET opens and saves exactly as `sprof45.js` writes it -- its v2 JSON: the book's styles
  (each different one once, in the page's order) and its sheet's cells as `[spK(r,c), value, formula, style]`, the value
  what the page parses (a number, TRUE or FALSE, or text -- with the page's `'` in front of a text that would read back
  as something else), sorted by the cell's key. A file the page or Oracle saved opens here, and one saved here opens
  there; the version 1 format of the old Spreadsheet is read too. The window's title is `NAME - SpreadsheetPro` with the
  page's ` *` while there are changes, New (Ctrl+N) is a book with no file, Open... (Ctrl+O) and Save, Save as...
  (Ctrl+S, Shift+Ctrl+S) are the page's own File rows and use the desktop's own file chooser, and the program takes a
  path on its command line, which is how Files launches an app with a file.
- **A book of several sheets is refused, not cut down:** this step shows one sheet. Opening a .RSHEET of two and
  saving it kept the first and dropped the rest without a word, so the loader counts the sheets before it touches the
  book and refuses one of more than a single sheet, naming the file, saying how many it has, and leaving the bytes as
  they were; the reason is on the status line before the dialog opens (whose own loop runs the state's timer).
- **CSV, read and written as the page does it:** a .CSV or .TSV opens with `sprof45.js`'s `spFromCSV` rules -- the
  first line's own delimiter (tab, then semicolon, then comma), quotes with a doubled quote inside, CRLF and a BOM
  skipped, each field a cell's text -- and the file's own name, without the extension, is the sheet's. Saving it back
  (Ctrl+S on a CSV, as the page's `doSave` does, or a Save as to a .CSV) writes what each cell shows -- the formula's
  value, not its text -- quoted where it holds a delimiter, a quote or a line break, a line each, CRLF. File's two
  greyed rows are live: Import CSV asks by the page's own title and reads the file as this step's one sheet (the page
  puts it in a new sheet; this step has one), and Export this sheet as CSV writes it wherever it is asked to without
  becoming the book's file.
- **Its test (the same workflow):** **19 passed, 0 failed, 338 896 bytes**, hardened (the app's budget is 1 MB). Case 14
  opens a .RSHEET the page wrote -- a number, a formula worked out as 10, a bold cell and a centred one -- with its name
  in the title and `dirty 0`; case 15 types into it (the page's ` *` in the window's own title, `dirty 1`) and presses
  Ctrl+S, then reads the file back: v2, the page's `app`, the cells by key (`[0,9]`, `[1,null,"=A1*2"]`,
  `[702,"x",null,0]`, `[1406,7,null,1]`), a text with a quote and a backslash, a number of 15 digits, `styles`
  `[{"b":1},{"ha":"center"}]`, the sheet's own name, and the status line's `Saved grid.RSHEET` -- the name read
  after the saver had taken the book's own away, which is how the freed path showed itself. The case caught that fault:
  Ctrl+S hands the saver the path already held, which was freed and then copied, so the title and the status line read
  freed memory; both places now take the new name first. The review of the section also made a number that is not
  finite a JSON null instead of `inf`, kept the sheet's own name rather than always saving `Sheet1`, and cut a second
  pass over the cells and a macro from the writer. Case 17 opens a two-sheet book: it is refused, `Book1` stays in the
  title, `file -`, `cells 0`, `say two.RSHEET has 2 sheets`, and the file's bytes are the same afterwards. Case 18 opens
  a CSV written with a quote inside a quoted field and CRLF, checks its cells (5, 7, `a,b`, `say "hi"`, 0.5), presses
  Ctrl+S and gets the same bytes back. Case 19 exports a .RSHEET's sheet through `RUDOLF_SP_EXPORT` and asserts the
  page's own text: `5,10,` / `x,,` / `,,7`, CRLF -- the formula's 10, and the empty cells' commas in place. (It opens
  its own book: reading case 14's after case 15 has typed into and saved it would test the order, not the export.)
- **Not in this slice, by the plan's own split:** .xlsx with its import and export rows, page setup, printing and the
  PDFs, and more than one sheet (which is why a book of several is refused rather than cut down); the number formats, the sizes and hiding of rows and columns, the merges, the frozen panes, the charts,
  the other sheets and the assistant are not carried through a save yet (the step that models each takes it on). The
  screenshot comparison is still not in it: it comes with the step that makes every view of the window. The native
  desktop keeps opening the web SpreadsheetPro until the whole app passes, and `sheets` is still not in `NATIVE_APPS[]`.

#### Status (2026-11-27, scheduled task): PresentPro begun, step 1 (the window, its slides and their places)
- **Branch `presentpro-1`:** `iso/sys/apps/presentpro.c` (`/usr/bin/rudolf-presentpro`, with librudolf-ui) has the page's
  window with its eight menus and the page's own rows (File 18, Home 20, Insert 16, Design 4, Arrange 21, Slide Show 7,
  View 7, Help 3), the toolbar of `.pp-tb` (a new slide, the layout, the font and its size, bold, italic, underline,
  strikethrough, the text colour, the three alignments, bullets, numbering, undo, redo, a duplicate and a delete), the
  184 px list of slides with the current one in the app's blue and a hidden one dimmed and struck, the stage on the
  page's `#e5e7eb` with the slide's shadow and its 960 x 540 deck, the notes bar and the status line ("Slide n of m",
  the zoom and Fit). The page's eight layouts are `pprof45.js`'s `ppLayout` boxes. A slide holds its layout and, for
  each of its text places (title, sub, body, body2, h1, h2), the words and what the toolbar set on them -- bold, italic,
  underline, strikethrough, the alignment, bullets or numbering, the size, the font and the colour -- with the layout's
  own kept as the default and taken away with a layout that has not the place. Text is typed where it sits (Enter, F2 or
  a double-click opens the editor over the place, Escape or a click away puts it on the slide, Enter is a line, Tab the
  next place), and the page's keys are its own: Ctrl+M with the page's rule that a title slide is followed by a content
  one, Ctrl+D, Ctrl+Z and Ctrl+Y, Ctrl+B/I/U, PageUp and PageDown, and Delete on the list, with the page's 60 undo steps
  taken after each change, as WordPro's and SpreadsheetPro's are.
  `iso/sys/apps/mkpresentpro.py` reads the page's themes (12), layouts (8), shapes (19), fonts (12) and sizes (17) at
  build time, so the window's lists are the page's and never drift from it.
- **Its test:** `iso/qt/native/presentpro_t.sh` (`presentpro-check.yml`): built with `RUI_WERROR=1` and `hardcheck.py`
  (295 656 bytes, hardened), then used under Xvfb with a stand-in rudolfd -- sixteen cases: the window and its eight
  menus, the lists against the page through `mkpresentpro.py`, a title typed into its place, the new slide's rule and its
  two lines, bold, the bullets and the numbering, undo, PageUp and PageDown, the two-content layout keeping the body it
  still has, a slide duplicated and another deleted, a hidden slide with the notes, the menus' own rows, and Tab and
  Enter opening the next place, and thirteen slides made so the deck outgrows the eight slots it starts with -- where
  making room copies the deck and can move it, the place a pointer bug lived: the run fills every block as it is freed
  (MALLOC_PERTURB_), so a layout read across that move comes back as the fill -- asked of the toolchain first, with a
  guarded block grown so it has to move, and the case fails where the fill cannot be seen -- and the same walk is run
  on the ASan build. The screenshot comparison against the web PresentPro is **not** in it yet: it comes with
  the step that makes every view of the window, so that no view can pass by being unfinished.
- **Not in this step, by the plan's own split:** the files (.RDECK, .PPTX, the PDFs), the text boxes, shapes, pictures,
  tables, charts and icons, the transitions and animations, the presenter view, the slide sorter, the themes, the
  background and the master, grouping and the arrangement, the clipboard, the assistant and printing -- later steps, each
  drawn as the page draws an item it cannot choose. The native desktop keeps opening the web PresentPro until the whole
  app passes, and `presentpro` is **not** in `NATIVE_APPS[]` yet.

### Part 2. Fingerprint readers (from the owner's question of 2026-11-23; moved to `docs/plan-1.6.4.md`, Part 7)
**Moved 2026-11-28:** every step of it is built (below, #750 for the native apps' administrator prompt); what is
left is the owner's checklist with a real USB reader, which is `docs/plan-1.6.4.md` Part 7. Its text stays here as
written.
A dedicated fingerprint sensor is needed (in the power button, a corner of the touchpad, a pad beside the keyboard, or
a USB reader): a touchscreen or touchpad senses at a few millimetres, far too coarse for a fingerprint's ridges.
- **What it does:** a fingerprint unlocks the lock screen and answers administrator prompts; the password always still
  works. Never the first sign-in after a restart: the account's file key (1.5.6, fscrypt) is unwrapped by the password,
  and a fingerprint cannot unwrap it without keeping the key where a fingerprint opens it (the TPM, as Windows Hello:
  a later part, if ever). Never instead of two-step sign-in's second step. Five failed tries: the password.
- **Settings › Users:** an account's fingerprints added and removed there, kept with that account, never shared.
- **How:** libfprint and fprintd (about 2-3 MB), run so that only rudolfd asks them (confinement and the listeners list
  as for every daemon). A reader libfprint does not support is named plainly in Settings › Users.
- **The Vivobook has no fingerprint reader** (checked read-only on 2026-11-23, devlink 000582): a Vivobook Go E1404FA; its
  USB devices are a hub, the Realtek Bluetooth radio (13d3:3556) and the webcam (3277:0034), its I2C devices the touchpad
  (ASUP1411, a HID touchpad) and the system's buses; nothing on SPI, no reader's ACPI id, nothing in the kernel's log. So
  this part is tested on the owner's hardware only with a USB reader from libfprint's supported list
  (https://fprint.freedesktop.org/supported-devices.html), and in host tests with fprintd's virtual device
  (libfprint's "virtual_image" driver) until then.
- **The owner's checklist** (with a supported USB reader): enrol a finger; the lock screen and an administrator prompt with it; five wrong fingers,
  then the password; after a restart the password is asked.
#### Status (2026-11-25, scheduled task)
- **Step 1 (branch `fingerprints-1`): the system's side.** One change to the design above, for the owner to see: **no
  fprintd.** fprintd is a D-Bus service that checks each caller with polkit; with only rudolfd asking, it would add a
  system bus name, polkit (which Rudolf OS does not have) and a daemon, and protect nothing more. Instead a root helper,
  `fprint` (iso/sys/rudolf-fprint.c, /usr/lib/rudolf/root/fprint, run by rudolf-rootd for rudolfd like the other root
  helpers), talks to libfprint itself for each request and ends: nothing listens, there is no service to ask (the
  listeners list says so). Its capabilities: CAP_DAC_READ_SEARCH only (to read the account's folder's key identifier),
  dropped with no_new_privs before the reader is opened; Landlock with the confinement switch on.
  - **The prints** are each account's own, in PERSIST/fprint/ACCOUNT (root's 0700), **encrypted by the kernel under the
    account's file key** (the same fscrypt key as its home folder, as Oracle's encrypted folder is). The password unwraps
    that key, so the prints can be read only while the account's files are open: after a restart or a sign-out nobody,
    root included, can read or use them, and a copy of the disk holds them encrypted. Removed with the account
    (au_sync_ids), with the reader's own copies for readers that keep prints in themselves (by their name,
    "rudolf:ACCOUNT").
  - **rudolfd** (iso/sys/rudolfd-fprint.inc; docs/api.md `fp/*`): `fp/status` (the reader, a reader libfprint does not
    support named from libfprint's own list, the account's fingers and whether a finger is taken now and why not),
    `fp/enroll` and `fp/remove` (the account's own password or an administrator's), `fp/verify` (`"for":"admin"`: an
    administrator's finger only), `fp/cancel`, `fp/password`. A finger is taken only for an account that signed in with
    its password since the start (the page's home/unlock?session=1, Native's desktop/login; signing out ends it), never
    after five fingers not recognised in a row until the password is used, never for Guest. An account whose files are
    not on the disk (older accounts) cannot have fingerprints: Settings will say so.
  - **The size: 972 KB** added to the base layer (fprint-check.yml's `size` job against beta 2026112422: libfprint with what
    it links that the base layer lacked, and its list of unsupported readers); ci_release.sh fails over its own budget,
    3 MB (systools/mkfprint.sh).
  - **Tests:** iso/qt/host/fprint163_t.sh (fprint-check.yml): libfprint's virtual reader with made-up fingerprints
    (fixtures/vfinger.py draws them from a number; never anyone's finger) on an encrypted ext4 drive: adding (passwords,
    the files not on the disk), matching, another account's finger refused, an administrator's prompt, five tries, the
    password giving the finger back, Guest, cancelling, the first sign-in after a restart, signing out, the prints
    unreadable once signed out, removing, an account removed, a release build ignoring the virtual reader.
- **Step 2 (branch `fingerprints-2`, after step 1): Settings › Users** (desktop/fprint63.js): User Settings › Sign-in
  options › Fingerprints: the account's own fingers (added with its password: a finger chosen, the reader's scans shown
  as they come from `fp/progress`, Cancel; removed with its password); an administrator's "Other accounts' fingerprints"
  (each account's Fingerprints…, the administrator's prompt; adding only while that account's files are open, its owner's
  finger on the reader). The row says plainly: no reader (a touchpad or touchscreen cannot read one), a reader libfprint
  does not support (its name and USB id), the files not on the disk, five tries. Guest none. Test:
  iso/qt/shell2/fprint63_t.js (15/15, a stand-in rudolfd). The native Settings' Users page is Part 3's: a note there.
- **Step 3 (branch `fingerprints-3`, after step 2): the lock screen and administrator prompts.**
  - **The page (Chromium and Lite, the same page):** the lock screen says "Or put your finger on the reader" while rudolfd
    says a finger is taken now, and asks the reader again after a finger not recognised (the tries left said); a match
    unlocks as a right password does. The password always still works and tells rudolfd (`fp/password`, the count starts
    again). After a finger, two-step sign-in's code is still asked (the authenticator's secret opened with the password's
    key the session holds, as after the password); an account with security keys is not offered a finger (its key's step
    needs the password). The administrator's prompt offers the signed-in administrator's finger; where rudolfd checks the
    answer itself (`{cred:1}`), the finger's one-time answer (`fp/verify`'s `"t"`, 60 s, once) goes in place of the
    password (`"fp:"+t`, taken by desk_admin_check and desktop/admin). Small hooks in core25.js (`__lockOpened`,
    `__elevOpened`, `__lockPw`); the rest in fprint63.js.
  - **Native (rudolf-native.c, fp_*):** the same line on its lock screen; desktop/unlock `{"f":true}` waits (20 s, again
    and again) for the session account's finger; an authenticator app: 401 `{"need":"code","ft"}` and the code sent with
    that one-time answer (`{"ft","c"}`: a wrong code asks again without the finger, a used answer is refused); five
    tries: rudolfd's reason shown, the reader left alone; the password unlocking gives the reader up (`fp/cancel`).
  - **Tests:** fprint163_t.sh 50/50 (adds Native's unlock with a finger, the code after it, one-time answers, an
    administrator's finger for desktop/admin once and only in its own name); fprint63_t.js 25/25 (the lock screen and
    the prompt); nativefp163_t.sh 11/11 (Xvfb, a stand-in rudolfd).
- **Left:** the owner's checklist with a real reader.
#### Status (2026-11-28, session): the native apps' administrator prompt takes a finger (Part 2's last code step)
- **The prompt** (librudolf-ui's `rui_elevate`, so every native app that asks for an administrator has it at once, the
  native Settings included when it is switched on): the account signed in, an administrator whose sign-in needs no
  security key, and rudolfd saying a finger is taken now (`fp/status`'s `ready`) — "☝️ Or NAME puts a finger on the
  reader.", or, with another administrator chosen in the prompt, "A finger answers for the account signed in only" —
  while the password works as ever. A finger not recognised is said with the tries left and the reader asked again; a
  match answers the prompt with the finger's one-time answer where the password goes (`"fp:"` and `fp/verify`'s `"t"`),
  in the account signed in's own name, which rudolfd's own check takes once (`fp_admin_pass`: desk_admin_check,
  desktop/admin). The reader is given up (`fp/cancel`) when the dialog goes, as the page's dialog does; a wrong password
  leaves the wait going, as the page's does.
- **Test** (`iso/qt/host/fpuiprompt63_t.sh`, a new `prompt` job in fprint-check.yml): the prompt as the release builds it
  (mkui.py's header and GTK 3), on Xvfb with a stand-in rudolfd (`iso/qt/host/fixtures/fpui_rd.py`) — the reader offered;
  a finger not recognised with the tries left and the reader asked again; the match's own answer in Ann's name, allowed
  once and refused the second time; the password still answering the prompt while a finger waits; `fp/cancel` sent when
  the dialog goes.
- **Left:** the owner's checklist with a real reader (Part 2's), on the Vivobook with a supported USB reader.

### Part 3. Native Settings, finished (moved from 1.6.2 Part 39, item 3)
`/usr/bin/rudolf-settings` (iso/sys/apps/settings*.c), one PR per group of pages, as begun in 1.6.2 and kept there switched off:
- **Done in 1.6.2 (in main, switched off):** the window, the sidebar, Search in Settings, System, About (#665); Update and
  recovery (#672); Bring in files (#674, if merged).
- **Left:** Display, Sound, Multimedia, Keyboard, Mouse, Accessibility; Network, Mobile, Bluetooth, Oracle, Remote; Devices,
  Storage, Apps (with Part 40's two rows: Apps › Linux "Bring them in…" and System health), Notifications; Privacy,
  Security, Health, Users (the administrator and two-step prompts exactly where the web ones are); then the switch:
  the native desktop opens rudolf-settings, at the page asked for, from every place that opens Settings.
- The tests, the memory against the web Settings (~170 MB) and the owner's checklist as 1.6.2 Part 39's PRs have them.
  Chromium and Lite keep the web Settings.
- Also in main from 1.6.2 (switched off): Keyboard, Mouse and touchpad (#676).
#### Status (2026-12-03, session; branch `native-settings-same`): every page matches Chromium's pictures
- `qt/native/settings_t.sh` passes in all four looks (light, dark, light-green, dark-pink) with its limits unchanged (2 %, PXDIFF_AA
  and SET_TOL as they were): every view of every page, 416 of 416 (104 in each look); Search in Settings' rows equal to the page's on every page; the checklist
  154 of 154.
- What was fixed in Native (Chromium unchanged): the layout's margins inside a flex column (Developer's `.sc`: a CSS flex column does
  not collapse margins, and its first message shrinks to its min-height), and Search in Settings' rows in the page's DOM order
  (Developer: 23 of 23); Storage's partition and "why" lines (mid2–5, 3.1–3.3 % → under 1.4 %); Developer's Trust another key row,
  the publisher key's words, its links and "Developer tools" heading (top/mid 3.5–3.7 % → 0.4–1.3 %); System health's Game mode
  (the reclaim switch on by default and its sentence, game/set?reclaim, mid4 2.5 % → 0.8 %); Update and recovery's disk buttons
  (their labels wrapped as the page's, mid 2.2 % → 0.5 %); Security's mid5 (2.1–2.3 % → 0.5 %: no longer a known difference).
- The tests brought up to date (named in the task): case 22's "Copy details" reads the version the way the page does (RVER), and the
  checks Part 15 moved to the Developer page are made there (Apps' Ap7 and Ap9, About's case 23, Security's S5-S7), and O4 waits for
  the Remove button just added to be laid out.
#### Status (2026-11-24, scheduled task)
- **Note from Part 2 (fingerprint readers, 2026-11-25):** the web User Settings › Sign-in options has a Fingerprints row
  (desktop/fprint63.js, branch `fingerprints-2`): the account's own fingers and, for an administrator, other accounts'
  Fingerprints…, all through rudolfd's `fp/*` (docs/api.md). The native Users page needs the same row when it is built
  (Part 3's own work: Part 2 does not touch iso/sys/apps/settings*.c).
- **PR 4 (branch `native-settings-5`): Volume Controls, Multimedia Settings, Accessibility.** `settings_vol.c`: the system volume
  (rudolfd's volume: Mute, the slider, followed every 5 s while the page is open), "Use one style everywhere", All desktop sounds and
  the 18 categories (each one's switch, style, volume and ▶; a working copy until Apply, saved as `snd` in bd95set:ACCT; Revert; Reset
  to defaults keeping the master volume), App volume (bd95mix:ACCT), Output, the sound card (audio?card=), the microphones as
  settings25.js reads /proc/asound, the microphone (audio/mic?name=) and its test (PulseAudio's simple API: the bars and the level as
  the page's analyser draws them), Calls' echo cancelling (sound/echo). The ▶, a style chosen and a volume let go are played by the
  native shell (`sfx K V P` asked of rudolf-native: the page's own tones and Rudolf styles, which the shell already plays for the
  desktop's sounds). `settings_mm.c`: the plugins (Installed, Enabled; the lock bar for a standard user), the folders and players (asked
  of the shell: `open explorer C:\PROGRAMS\INSTALLERS`, `open gameboy`, `open flash`), Flash (Ruffle) and its Check Ruffle download (the
  runtime's address asked over HTTPS), Game Boy, ZIP archives; Apply as mmPanelS (https:// checked, bd95mm, "installed plugin" in the
  security log). `settings_acc.c`: Pointer and cursor (the page's cursors drawn from their paths), the link to Mouse and touchpad,
  Vision (Colour vision, Screen reader, Text-to-speech with each language's voice and ▶: rudolfd's say, Japanese in kana as jaKana
  reads it), Hearing (Caption style's colours with GTK's colour chooser), Voice control, Virtual keyboard, Keyboard and Pointer
  assistance; Apply, Revert, Reset to defaults (DEFS.acc) as the page. mksettings.py reads the sounds' categories and styles, the
  accessibility defaults, the cursors, the voices' samples and the multimedia defaults from the page at build time.
  Against the web one (`qt/native/settings_t.sh`, the stand-in now answering audio, audio/mics and sound/echo): **every view of the
  eight native pages under 2 %: 0.34 to 0.81 %** (light, dark, green and pink accents; Volume 0.49-0.71 %, Multimedia 0.46-0.76 %,
  Accessibility 0.45-0.81 %); Search in Settings the same rows (Volume 31, Multimedia 27, Accessibility 42); the checklist V1-V8,
  A1-A4, MM1-MM5 17/17; the whole test 173/173; memory at idle with System open 16.0 MB RssAnon (the web one 75.1 MB); 587 KB
  stripped. rudolf-settings now asks rudolfd for volume, audio, audio/mics, audio/mic, sound/echo and say (all of which the page asks
  already; winapi.py --update).
  **Known differences (PR 4):** App volume lists "system" only: the page lists what made a sound in its own page (MIX.apps: on
  Standard every app's window is inside that page); on the native desktop each app's window is a page of its own, which knows only its
  own sounds and keeps that to itself, and the sound server's streams are named by their engine (WebKit, the shell), not by the app,
  so an honest list needs the windows' pages to tell it (desktop/*.js, not changed here); the native shell's own sounds do not follow
  the "system" row yet either. The screen reader: ticked, its words are said and the shell's switch follows at once, but the
  windows' pages read the saved settings, so they start reading at Apply. Live captions and voice control: the page's run on
  Chromium's speech recognition (an online service); the native desktop has none (WebKitGTK has no SpeechRecognition: 2.52 measured),
  so ticking says so at once (the page's own notification where there is none) and the switch stays off. Multimedia's plugin files
  (C:\PROGRAMS\INSTALLERS' launchers) are written by the desktop's page when it next starts (mmEnsure), and a removed plugin's
  launcher stays until then; Emu and Flash Player open as the Start menu opens them (asking to install or enable a plugin that is not
  ready); the firewall's check of a new Ruffle address is the page's alone.
  Closed (2026-12-03, branch `native-settings-gaps`): the sounds' and Accessibility's working copy reaches the native shell at once
  (the window's `_RUDOLF_PREV`, read as Settings' page's op "prev": Revert, leaving the page or closing Settings puts back the saved),
  Output device lists the sound server's outputs (pactl) and the shell plays the desktop's sounds on the one chosen ("sink NAME"),
  Visual sound alerts flash the screen with the caption when ticked ("vflash notify"; the shell's own sounds too while it is on), and
  the screen reader's words, live captions' and voice control's notice come when ticked; settings_t.js SG1-SG12.
- **PR 5 (branch `native-settings-6`): Display Properties.** What the
  page is, read from it (the probe of 2026-11-24): about 2,600 px. Its first .r2 has Dynamic Backgrounds and Static Backgrounds
  (base_v24.html dispPanelS: the .dynb buttons in a 4-column grid, 8 px apart, 2 px border, radius 8, the accent's ring when chosen;
  .dth thumbnails 'center/cover' from DYN's tl/td, which the built page holds as a/*.jpg). Then Appearance (dm, its .dmi line at 12 px
  #4b5563, Latitude when automatic: dynResolve's sunrise and sunset), Northern lights (aurora58.js: aur, aurm; ACMODES Normal, Negative,
  Complementary), Spirit Falls statue (statue58.js: stm, lnm, and the animal's sentence from ST_NAMES and stAnimal()), Background
  style, Picture (wallpaper31.js: wpimg, wpfit, wpname; Choose from my files…, From this computer…), Color 1 / Color 2, then Lock and
  sign-in screen inside the grid (lock58.js: an h4 and rows shown with display:contents; the administrator's), Font, Font size,
  Window text color, Icon text color and Icon size. After it come .sp25's sections: Taskbar (settings31.js, tbbtn59.js,
  tbprog61.js), Title bars (titlebar59.js), Colours and theme (settings25.js, accent56.js, litepoint60.js), Night light, Screen and
  Graphics (native25.js: display, power; gpudrv61.js: gpu/driver/*), Screen saver (saver31.js), Tablet mode (tablet58.js) and
  Displays (mon61.js: screen, screen/arrange). Search in Settings has 66 rows for it. Its footer covers DKEYS as the page has them
  after every module: bs b1 b2 ff fs tx ic tb is dyn dm lat accent nl nlv nlsched darkui icons tbgroup rot scale icstyle icdyn wpimg
  wpfit wpname tbac tbacm icac icacm tbstyle tablet aur aurm stm lnm gmsleep gamemode twstyle twacm tbbstyle tbbac tbbacm lpac lpacm lpbr
  tbpcol (DEFS.disp gives each default; mksettings.py reads the lists the modules push). To be built in two halves: up to Icon size,
  then Taskbar to the end. It goes to the owner as one PR, once every view of the whole page holds under 2 %.
  The defaults and keys are not all plain literals in the page's code: ff becomes DejaVu Sans through fonts47.js's renaming,
  native25.js writes `DEFS.disp.icstyle??'rudolf'`, and scale comes from DEFS.acc. So they are read from the live page, as Search
  in Settings' index is: `node iso/qt/shell2/setsearch59_t.js --write` also writes desktop/settings-disp.json (DKEYS, DEFS.disp,
  ACMODES, ST_NAMES and the accent of each statue, DYN's names and thumbnails as the built page names them), and mksettings.py reads
  that file.
- **PR 5, done (2026-11-25, scheduled task): Display Properties** (`settings_disp.c`). Every section of the page:
  - the backgrounds' thumbnails (the page's own a/*.jpg; a WebP one through libwebp);
  - Appearance, Northern lights, the Spirit Falls statue, Background style;
  - Picture: From this computer… kept as wpUse keeps it, in IndexedDB rudolfos/kv "wp:ID" through rudolfd's idbm/put, with
    bd95wpids:ACCT; Remove; Position;
  - Color 1 / Color 2, Font, Font size, the text colours, Icon size;
  - Lock and sign-in screen: bd95sys.lk, at once for an administrator, and its picture bd95lkpic;
  - Taskbar, Title bars, Colours and theme (the accent colour, its swatches, where it is used), Night light;
  - Screen: scaling and rotation in the working copy; resolution and frame rate from rudolfd's screen, with their own confirmed Apply;
  - Graphics (display?mode=), Screen saver (bd95sys, at once), Tablet mode (kept at once), Displays.
  Its footer covers DKEYS as the live page has them. desktop/settings-disp.json is written by setsearch59_t.js --write with the
  keys, the defaults, the drop-downs and the thumbnails.
  Against the web one: every view under 2 % in light, dark, light-green and dark-pink, at the top, eight places on the way down and
  the end (0.54-1.87 %); Search the same 67 rows; the checklist D1-D7; memory with Display open 16.0 MB RssAnon (the web
  Settings 73.9 MB). The test's rudolfd now answers screen and display.
  **Known differences (PR 5):**
  - Choose from my files…, for an account whose files are still in the page's own storage (drive C: kept by the page, encrypted with
    the account's file key, which only the page holds): says so ("Your files are in the desktop's own storage, which only the desktop
    opens: …") and offers From this computer…. No native program can read that storage without the page handing it the key, which
    would weaken what keeps it; such an account's files move to the disk (home56.js) and are then chosen as below.
  - Changes before Apply show in Settings only.
  - Closed (Part 3, native-settings-gaps): the lock screen's Preview -- the page's overlay (#lkprevov with lkApply's layers: the
    desktop's background, a picture of its own or a colour, its blur with the layer 3 x the blur past each edge, its darkening, the
    clock and the day large, small or none, in the middle, at the left or at the bottom, the box with 👤 and the name) as a window
    over the screen Settings is on; a key or a click closes it, the pointer moving does not. Checks L1-L4 (the whole screen against
    the page's, 0.002-0.025 %), L1b, L2b.
  - Closed (Part 3, native-settings-gaps): the icon style preview's eight icons -- icSvg's (the eight styles, their glyphs from the
    page's SVG paths, the icons matched to the wallpaper with the page's own colour from the background) on the desktop's background,
    as .icprev; and the title bar styles' own looks (standard, wire, mono, candy, retro; the accent's Normal, Negative and
    Complementary; the window behind greyed and faded as the page's). Checks G1-G11 (each cut out against the page's, 0-0.31 %).
  - Closed (Part 3, native-settings-gaps): the screen saver's moving preview (the eight styles, the time over them, 30 frames a
    second, started again when the style or Show the time changes) and its Preview (the whole screen, ended by the pointer or a key
    after 0.6 s). Checks S1-S5 (S3: the screen's mean colour within 12 of the page's Preview).
  - Closed (Part 3, native-settings-gaps): Displays' arrangement for two or three monitors -- monNorm's order, the picture (each
    monitor 1/40 of its size, the main one in the accent colour), a row each with its workspace, Make main and ◀ Left (kept at once),
    Keep this arrangement (screen/arrange?set=NAME=WS,...), the list read again 1.5 s later. Checks M1 (three monitors, against the
    page's, 0.39 %), M2, M3. The test's rudolfd answers screen with DIR/monitors' list.
  - Closed (Part 3, native-settings-gaps): Choose from my files…, for an account whose files are on the disk (USER.disk; C:\USERS\NAME
    the view of rudolfd's home): "Choose a picture for the desktop" as pickVfsFile's window (⬆, the address, the folders and pictures
    as C: names them, hidden files left out, from Documents; Enter or a double-click opens), the home read with home/tree and the
    picture with home/read, then kept as From this computer… keeps it. It goes no higher than the home (the rest of C: is the page's
    own). Checks P1-P6.
- **PR 6, done (2026-11-25, scheduled task): Network Settings, Mobile network, Bluetooth, Oracle, Remote access** (`settings_net.c`,
  `settings_mob.c`, `settings_bt.c`, `settings_web.c`, `settings_remote.c`). Each page as the web one builds it, from the same rudolfd
  requests and the page's own storage, with the administrator's prompt (rui_elevate) or the administrator's name and password in the
  request (rui_elevate_cred) exactly where the page asks for them:
  - Bluetooth: bt, bt/power, bt/scan, bt/visible, bt/pair|connect|disconnect|remove, the pairing question (bt/ask, bt/answer) while
    the page is open;
  - Remote access: remote, remote?on=, remote/end, remote/accounts, bd95user's ru (the rest of the accounts kept), System health's note;
  - Mobile network: mobile/status, mobile/airplane, mobile/settings, mobile/signal (every 5 s), mobile/connect, mobile/pin and
    mobile/puk; MDM_STATE and MOB_MODE read from the page at build time;
  - Network Settings: wifi/* (the password form, joining a hidden network, the radios, this computer's bands, saved networks with
    Metered and Forget, the country), net, net/static, net/dhcp, proxy, the Web search and Downloads rows with the footer (bd95net),
    net/metered, mobile/fcc, net/hotspot, vpn/*; MTR_KIND and VPN_POL read from the page;
  - Oracle: shell, shell?on=, shell/switch, siAsk, webSites (siDomain), WEB_SITES and SI_BANKS read from the page, the Web search and
    Downloads rows (one working copy with Network Settings), desktop/owenc, oraFree.
  settings.c gained set_show_keep, s_radio, set_jw, p_r2_mt, set_https_get (Test search), c_add's full 2 (flex 1), and a footer sticky
  in its own box (p_footer_box, p_footer_here: Oracle's, as the page's position: sticky within its Web search part).
  Against the web one: every view under 2 % in light, dark, light-green and dark-pink; Search the same rows; the checklists B1-B7,
  R1-R3, M1-M7, N1-N10, O1-O6. The test's rudolfd answers these pages' requests (settings_rd.json, same_rd.py).
  **Known differences (PR 6):**
  - ~~The pairing question of a Bluetooth device and the remote-access prompt and marker are the desktop's~~ **Closed (2026-12-02,
    Claude, branch `native-prompts`):** the native shell asks and shows them itself (rudolf-native.c tick_remote, tick_btask), above
    every window, as it does the development link's; the pages of one app no longer do (before, they came up in whichever window was
    open, or in none, so someone connected unattended had no marker at all); Settings no longer asks the pairing question itself.
    Left: the page dims the screen behind the remote question, the shell's does not (iso/qt/host/nprompts163_t.sh).
  - Test search asks the service from Settings itself, never through the relay (the relay is a browser's workaround).
  - Closed (native-settings-gaps): Why does the Wi-Fi drop? asks Blitzen the page's question with the Wi-Fi's lines ("storgo wfwhy", bzWhy in a page of one action).
  - Closed (native-settings-gaps): Add a VPN… is the page's one dialog (the file or its pasted text, the name, an OpenVPN file's login), then the administrator's prompt.
  - Closed (native-settings-gaps): Oracle with real tabs running (rudolfd's shell "active", the page's rtOn()) shows the page's note and "Without real tabs".
  - Closed (native-settings-gaps): the page's requests to rudolfd are asked off the window's thread (settings_net.c's cache, GTask), so a slow Wi-Fi scan no longer freezes the window.
- **PR 7, done (2026-11-26, scheduled task; branch native-settings-8): Notifications, Devices, Apps** (`settings_notif.c`,
  `settings_devs.c`, `settings_apps.c`). Each page as the web one builds it, from the same rudolfd requests and the page's own storage:
  - Notifications: dnd, nsnd, ntime kept at once (persistS), Send a test notification, Clear history (bd95notif:ACCT);
  - Devices: devices, devices/unsupported, tb (tb/allow with the administrator's prompt, tb/forget), print/usb, print/jobs
    (print/cancel), eject?dev=; Open asks the shell for a new "explorer-drive DEV" (rudolf-native.c native_open_page: DEV only
    [a-z0-9], at most 15), which opens File Explorer's page with &drive=DEV and that page does what devOpenDrive does
    (oneapp59.js); 📠 Open Scan; a keyboard's Settings;
  - Apps: Default apps (files25.js OPENERS tried as appsPanel tries them, worked out at build time by mksettings.py, with the Linux
    apps that open each kind: LX_MIME, LX_MIME_ALIAS; bd95defapps:ACCT), Links (bd95links:ACCT), Installed apps (bd95rapps,
    Uninstall with the administrator's prompt), Linux (debian/status, check, update, remove, wine, the job followed;
    bd95debauto), Blitzen (ai/status, unload, remove; bd95blzkeep, bd95blzoff with the administrator's prompt), For developers
    (bd95devtools), Blitzen: what it knows (ai/know/learn, notes, forget), Blitzen › Developer (ai/dev/settings, ai/dev/token:
    what is typed goes to rudolfd's keyring and is cleared from the field), Calls to phones (the shell's new "browser https://…",
    the address checked for spaces, quotes, < > and backslashes, opened in Oracle as webOpen does).
  - The page's own dialogs and windows that Apps opens (the Windows programs from before, Change the Linux password…, See what
    Blitzen knows…, Open Blitzen Developer) open in a page of one action (do-wineold, do-debpasswd, do-blzknows, do-blzdev:
    oneapp59.js's A, which the shell's "open" allows by name), as Task Manager's Check this computer… (do-hwcheck) does.
  Against the web one (light, dark, light-green, dark-pink; the test's rudolfd answering with realistic stand-in data:
  settings_rd.json, its `_ls` the page's storage): Notifications 0.32-0.34 %; Devices 0.6-0.94 %; Apps 0.55-1.57 % (top, seven
  places on the way down, the end). Search the same rows (5, 7, 19). Checklists T1-T3, Dv1-Dv5, Ap1-Ap10. The whole test
  (settings_t.sh): 432/432.
  **Known differences (PR 7):**
  - Closed (native-settings-gaps): Calls to phones' "Ask each time" is a link, as on the page.
  - Closed (native-settings-gaps): Uninstall of an App Store app ends its open windows (the shell's "wins", then "winop F end"), as rappRemove does.
- **PR 7b, done (2026-11-26, scheduled task; branch native-settings-9, on #703's): Storage and backup** (`settings_stor.c`). Most of
  the page is the page's own state, not rudolfd's: the browser storage's estimate, the account's files in C: (encrypted with the
  account's key in the page), the Trash, the Downloads kept on the disk, Back up everything and Restore (JSZip in the page). So:
  - **The page's figures:** storage56.js's new storSnap works them out where the page is, and storDo does what needs the page
    (Empty the Trash, the old items' rule, a download's Delete) and keeps the figures in the page's storage, `bd95stor:ACCT`
    (rudolfd's copy), which the native page reads. The native page asks the shell "stor OP [ARG]" when it opens and after each change;
    the shell gives it to its hidden page (do-bg's __oaDo, `do-stor`, unseen), or a hidden page of its own while that one is not there;
    the native page draws again when newer figures come (within 8 s).
  - **What it opens** (File Explorer at the home folder or Downloads, Find duplicates…, Back up everything…, Restore a backup…, the App
    Store's Linux apps, Steam, Emu, the Trash, a download kept on the disk, Back up here, Keep my files on this drive…): "storgo W
    [ARG]", a page of one action (`do-storgo`), as Apps' dialogs.
  - In both, the shell takes OP and W only from its lists; ARG (a download's place in Downloads, a partition) is escaped into the
    address, at most 150 bytes, no control characters; the page refuses a download's place with an empty part or "..".
  - **rudolfd's parts drawn here:** On this computer's disk (storage, storage/measure, every 1.5 s while measuring), RUDOLFDATA's free
    space (info), Back up to a USB stick's drives (disks), Make a Rudolf OS USB stick (sys/status, install/images, stick/info,
    sys/urlcheck, mkstick with the administrator's prompt and the size typed as stkConfirm, the job's lines as stkProgress's bar and
    time left, then what was checked and the notification), Keep files on this drive (keepfiles, power?action=reboot).
  Against the web one (light, dark, light-green, dark-pink; a USB stick, a measured disk and RUDOLFDATA in the test's rudolfd; the
  page's own figures as the page works them out): 0.40-1.46 %. Search the same 9 rows. Checklist S0-S7. The whole test
  (settings_t.sh): 469/469 (its U15 now puts its own USB drive in place of the stand-in's stick).
  **Known differences (PR 7b):**
  - Closed (native-settings-gaps): the page's own figures are asked again each time the page opens, and drawn again when they come.
  - Closed (native-settings-gaps): Back up here's steps are shown under the button (the page of one action keeps each in bd95stkbm:ACCT).
  - Restore a backup…'s file picker opens from a page of one action: the owner's checklist.
- **The owner's checklist for PR 7 (Vivobook; `rudolf-settings notif`, `devs`, `apps` from a terminal on the native desktop until
  the switch):** 1. each page against Chromium mode's, light and dark. 2. Devices: plug in a USB stick; Open shows it in File
  Explorer; ⏏ Eject; a printer's queue, Cancel. 3. Apps: a default app chosen opens that kind of file; Linux's Check and Update now;
  Bring them in… and Change the Linux password… open the page's own dialogs; See what Blitzen knows… and Open Blitzen Developer
  open their windows; Google Voice's Open in Oracle. 4. Notifications: Send a test notification shows it for the chosen time.
- **The owner's checklist for PR 7b (`rudolf-settings stor`):** 1. against Chromium mode's, light and dark. 2. Empty the Trash: the
  Trash's line and the home folder's table change within a few seconds. 3. Open File Explorer, Find duplicates…, Back up everything…
  (the Save dialog), Restore a backup… (the file picker opens). 4. Back up here with a stick plugged in: "Backup saved". 5. Make the
  stick… on a spare stick: the size asked, the bar, "It is safe to remove the stick now". 6. On a live stick: Keep my files on this drive….
- **PR 8, done (2026-11-27; branches native-settings-10 and native-settings-pr8): Privacy, Security Settings, System health,
  Users, and the switch.**
  - Done: Privacy (`settings_priv.c`): the camera's switch (camera?on=, the administrator's prompt), Saved passwords for apps
    (keyring/list, keyring/forget, each Remove asked first), App permissions (bd95perm:ACCT), Recent activity (bd95permlog:ACCT),
    Other data (Clear clipboard history: the hidden page's, "stor clipclear"), Ads and trackers in Oracle (S.oblock; the list's size
    read from desktop/orablock61.json at build time). Views 0.38-0.55 % light and dark; Search the same 8 rows; checklist P1-P6.
  - Security Settings (`settings_sec.c`), in progress: every section drawn (status cards, Firewall, Data encryption, Website blocking,
    Antivirus, System protection, Confirm, Quarantine, Activity log, Secure Boot, Developer mode, Development link, Smart cards,
    Two-step sign-in); Apply needs the administrator's own password, checked by rudolfd (desktop/admin) as the page checks it; the
    firewall, Secure Boot's request, two-step sign-in: the administrator's prompt; the development link's Allow and Switch on… and the
    DoD certificates' Remove: the administrator's name and password with the request (rui_elevate_cred); what the page does in its own
    dialogs (encrypting, the recovery key, Secure Boot's preparation, Developer mode, the link's log, installing the DoD's certificates)
    and Scan now, Quarantine all, Restore: "storgo W" and "stor OP" (sc60.js's install moved into scDodInstall for it). Views 0.42-1.75 %
    but one place (mid5, a 1 px rounding of the page's fractional layout: 2.1-2.3 %), Search the same 37 rows, checklist S1-S8.
  - System health (`settings_health.c`): the summary of the last 7 days, Power and battery (power/status, power/set at once,
    administrators only), the development link's and the accounts' Linux users' rows, Memory (memory/settings after the administrator's
    prompt), Game mode (S.gamemode with game/set, S.gmsleep), the events by kind with each one's "⚡ Why?"; Report a problem…, the
    self-test, Last starts and Blitzen's answers in a page of one action. Views 0.44-0.87 % light and dark; Search the same 33 rows;
    checklist H1-H5.
  - Users (`settings_usr.c`): the account's own row, Sign-in options, the family's controls (each app's kind, the hours,
    pcSave), two-step sign-in (otp60.js's rows), the security keys (devkey59/fido61: the keys, Add, Remove, Require), the
    fingerprints (fprint63: the account's own and, for an administrator, every other account's), Files and administrators
    (acct50.js's acSection, each reset asked for), the developer's publisher key. Views 0.38-0.55 %; Search the same 47 rows.
  - **The six actions that need a password** run the page's own dialogs (fido61.js's fidoAdd, fidoRemove, fidoRequire;
    fprint63.js's fpEnroll, fpRemove, fpOther) in a page of one action, `#app=do-storgo&w=fidoadd` and its five siblings
    (oneapp59.js's A.storgo), as Security's do: the page holds the file key, and those dialogs are the ones the page's tests
    cover. The app draws the page again once when that window closes (the next focus, not every focus).
  - **The switch:** `rudolf-settings` is in the shell's native apps (rudolf-native.c's NATIVE_APPS), so every place that opens
    Settings -- the start menu, the pins, the taskbar's right-click, Ctrl+I, quick settings, the battery's System health, the
    page's own open -- starts the native app instead of the page, at the page asked for: `tb_settings` passes `&page=NAME` and
    the shell gives it to the app as its argument (&page=usr is rudolf-settings' own). RUDOLF_NATIVE_APPS=0 keeps the page, for
    tests and as a fallback. Chromium and Lite keep the web Settings, unchanged.
  - **Known differences (PR 8):** closed (native-settings-gaps): an already-open Settings window is changed to the page asked for
    (the shell writes _RUDOLF_PAGE on it), as the page's own window is. Security's mid5 view matches now (0.5 %, branch
    native-settings-same), the rest under 2 %.
- **Left for PR 8:** the owner's checklist on the Vivobook (each of the four pages against Chromium mode's, light and dark;
  Add a security key, a fingerprint, Require a security key). (Security's mid5 view matched: native-settings-same.)
- **A note from Part 8, item 5 (2026-11-25, scheduled task, PR "Make a stick in Backup"):** Make a Rudolf OS USB stick moved
  within the page's Storage and backup into its Backup part (after "Back up to a USB stick"), with what each choice puts on it in
  plain words, a stick too small for the chosen image refused before anything is written, a bar with the step and the time
  left, and at the end what was checked and that the stick can be removed; Update and recovery keeps a line linking to it
  (`.stkmoved`). Native Settings' Storage page (still to come) carries it there, in Backup, and Update and recovery the link.
- **The owner's checklist for PR 4 (Vivobook; `rudolf-settings vol`, `mm`, `acc` from a terminal on the native desktop until the
  switch):** 1. each page against Chromium mode's, light and dark. 2. Volume Controls: Mute and the system volume follow the keys;
  ▶ on each sound and a style chosen play the same sound as Chromium mode's (they play only once the switch makes Settings a native
  app the shell knows); Apply, then a window opened and closed uses the new sounds; the sound card; the microphone and Test (speak:
  the bars move); echo cancelling. 3. Multimedia: install Ruffle (Apply), the Start menu shows Flash Player after the desktop
  restarts; the folders open in File Explorer. 4. Accessibility: Cursor size and colour change the pointer after Apply; Speak a
  sample and each language's ▶ speak; Reduce motion, Sticky keys, Mouse keys take effect; Reset to defaults. 5. The memory in Task
  Manager.

#### Status (2026-11-28, session): the app fits its 1 MB budget again, so the release builds
- **The release stopped building** (run `46070129245` of 11-27 21:24 UTC and `46123511452` of 11-28 07:56 UTC, both at "Build the
  release": `systools/ci_release.sh`'s `rudolf-settings is 1126 KB: over a native app's 1 MB budget`): its last pages took the app
  past the budget, and no beta has been made since `r2026112708` on 11-27 08:43 UTC — the PipeWire work, the terminal's tabs, the
  setup wizard and the Wine box are in no image yet.
- **What was cut: nothing of the app.** 913 KB of its source is 142 KB of strings and label tables and the rest code, so the size is
  code, and the budget is met by how it is built rather than by taking a page or a string out. Measured on one tree as the release
  builds it (hardened, no warning, stripped) on 2026-11-28: **-O2 1126 KB** (what the release did), -O2 with
  `-ffunction-sections -fdata-sections -Wl,--gc-sections` 1110 KB, **-Os 1003 KB**, **-Os with the sections 991 KB**, -Os without
  the unwind tables 911 KB. `sys/ui/build.sh` now builds `settings` with `-Os -ffunction-sections -fdata-sections -Wl,--gc-sections`:
  **991 KB, 32 KB under the 1 MB budget**, every page, label and string kept, so every caller (the release, `qt/native/settings_t.sh`,
  native-apps-check.yml's size notice) builds and measures the same program. The 1 MB rule stands as it is; the unwind tables were
  left in (911 KB without them) because a crash trace or a debugger reads them.
- **Its check:** native-apps-check.yml's settings job — the size notice, then `settings_t.sh`'s pages against the web ones.

#### Status (2026-12-01, scheduled task): Native Settings' buttons that did nothing (the owner at the Dell, 2026-11-30)
The audit (every request and every shell ask of `iso/sys/apps/settings*.c`, against rudolfd's `WINAPI_APPS`, rudolf-native's
`native_ask`/`native_open_page` lists and the page of one action, `oneapp59.js` A.storgo):

| Page | Buttons | What they ask | Answered before? | Page (Chromium) | Native before | Native now |
|---|---|---|---|---|---|---|
| Storage and backup | Open File Explorer, Find duplicates, Back up everything, Restore, Manage (Linux apps, Steam, Emu), Open (a download), Back up here, Keep my files on this drive | `storgo W` (12) | no: native_ask read only `open ...` | works | nothing | the page's own |
| Security | Encrypt my data, Unlock with the recovery key, Show progress, Restart now, Prepare Secure Boot, Get new boot files, Developer mode on/off/return, the link's Log, Install the DoD's certificates | `storgo W` (11) | no (as above) | works | nothing | works |
| Security, Privacy, Storage | Scan now, Quarantine all, Restore (a quarantined file), Clear clipboard history, Empty the Trash, Trash's rule | `stor OP` | no (as above) | works | nothing | works |
| System health | Report a problem, What's wrong, Run the self-test, **Last starts**, Why? | `storgo W` (5) | no (as above) | works | nothing | works |
| User Settings | Security keys (add, remove, require), fingerprints (add, remove, another's) | `storgo W` (6) | no (as above); and the page of one action could not save the account (saveUser: "only Settings writes the accounts") | works | nothing | works |
| User Settings | Authenticator app Set up, Reset password, Administrators can open my files, **Apply** (password, name, new account, roles, removal) | `storgo W` (4) | no: in no list, no page action | works | nothing | works (Apply: finished in the page's own User Settings, which opens) |
| Developer | Make, Use, Show the private key (publisher key); Trust a package key | `storgo W` (4) | no | works | nothing | works (administrators) |
| Security, Privacy, Storage, Health, Apps, Users | every request through the page's own helper (40 names: sc/status, vault/move, camera, keyring/*, power/*, game/*, memory/settings, storage*, mkstick, debian/*, ai/*, devlink/*, desktop/keys, fp/status...) | rudolfd | not in WINAPI_APPS (winapi.py read only `"/api/..."`): answered only because the confinement is off by default; refused with it on | works | works (confinement off) | listed |
| Update and recovery | Install from; Replace the boot files' messages; a boot image's refusal | install/images, job | yes | works (the refusal only in the log) | missing / none / log only | works; said at once (both) |
| Network | every button (Wi-Fi, Manual address, Proxy, Metered, Hotspot, VPN, modems) | 30 requests, all `"/api/..."` written out | yes, every one | works | **owner: "almost all" fail** | not found from the code |

- **Fixed (#846, branch `native-settings-buttons`):** rudolf-native reads `stor`/`storgo` asks as the apps send them (OP and W still checked
  against its lists); User Settings' and Developer's seven actions added to the shell's list and to the page's (otpSetup, acResetDlg,
  acSetAllowed with the page's own administrator prompt, dkMakeUI/dkImportUI/dkShowPrivate for administrators, the page's User Settings
  for Apply); the page of one action for an account's change may save it; winapi.py reads the helpers (40 requests added to
  WINAPI_APPS, each read from a button's or a section's code, nothing else); Update and recovery's Install from, job messages, boot-image
  refusal and failure reason. Tests: `qt/host/nativeasks163_t.sh` (fails on main: 5 of 16), `qt/shell2/storgo163_t.js` (fails on
  main: 6 of 10); `qt/native/settings_t.sh` upd and net (checklists and the light pictures) 38/38 locally.
- **Not found from the code: the Network page.** Every request its buttons send is in rudolfd's list and answered the same as the
  page's; the stand-in's checklist passes. What differed on a real computer: the native page asked rudolfd in the window's own thread,
  so a slow Wi-Fi scan froze the window. Closed (native-settings-gaps): the requests are asked off the window's thread (checkNetAsync).
- **The header's "1.6.3 (2026-11-29)"** is core25.js's RVERDATE, the same in both engines (a beta showed the version's planned
  date). **The owner, 2026-12-02: show the version and the build** ("1.6.3 beta · r2026120202", or "1.6.3 · r…" on stable),
  the same on both engines (Chromium the baseline). **Done** (2026-12-03, branch `native-settings-gaps`): the header reads the
  release that runs (`sys/status`'s `current.serial` and `beta` -- `info` carries neither, and adding them there is rudolfd's
  own part, Claude's); the page's `relBuild`/`relHead` (core25.js, settings25.js) and Native's `ver_build_text`
  (settings_upd.c) make the same line, and the planned date still shows where no serial is known (a browser, or a stand-in
  that has none). settings_t.sh's `upd` case: 7/7 with a serial in the stand-ins. The header's link is unchanged. Install from on Native sends no `sha` for an image still in parts
  (the page reads it from the .sha256 in Downloads; Make a stick's native copy has the same limit). ~~Apply's changes are typed twice on
  Native~~ **Closed (2026-12-02, Claude, branch `native-usrhand`):** the native Settings hands its Apply to the shell on a socket of
  its own, given to it as the shell starts it (RUI_SHELL_FD: no other program has it, nothing through the screen's properties); the
  shell gives it, as text and once, to an unseen page of one action (do-storgo usrhand), whose own Apply (base_v24.html
  usrApplyCore, the form's too, with build19's pwCheck, pwMake and homeRekey, acctNew) makes it with every check the page makes, and
  its answer comes back into the native form. A Settings started otherwise (from a terminal) opens the page's User Settings as before.
  **Found on the way:** every page of one action the native Settings opened (`storgo W`: Storage, Security, System health, User
  Settings, Developer) read the window's number as its action (the shell's address has "w" twice), so on a real native desktop each
  of those buttons opened a page that did nothing and closed 15 s later, and the account pages could not save; oneapp59.js oaW reads
  the action's, and storgo163_t.js now opens them at the shell's own address (3/11 on main's code, 11/11 now).

### Part 4. Oracle's Chromium, its memory (moved from 1.6.2 Part 38, item 5)
On Native, Oracle runs in Rudolf's own Chromium; each tab keeps its own process and memory, also when it has not been
looked at for an hour (estimated, before measuring: ~100-150 MB with one tab, ~450-700 MB with six). Measured with one,
three and six tabs; then only settings that lower it without weakening anything: background tabs freed after a while
(they reload when chosen), caches freed under memory pressure. Never site isolation, the sandbox, or the separation of
Oracle's Tor windows and encrypted folders. Kept only with a measured saving (estimated ~50-100 MB a background tab), with
Oracle's tests passing. The owner's checklist: Oracle on the Vivobook with several tabs, the memory in Task Manager, a
freed tab coming back as it was.
#### Status (2026-11-25, scheduled task): built (PR "Oracle's memory")
- **Measured** (`iso/qt/native/oramem63_t.js`, oracle-memory-check.yml on GitHub's runner): a real Chromium, Oracle's tabs as
  the shell makes them (Controlled Frames in an account's partition, the same in the desktop's Chromium and Oracle's own), the
  Pss of every process of that Chromium after the pages settle. Real websites (Wikipedia, GitHub, BBC News, the Guardian,
  MDN, YouTube), the Chromium snap's 158.0.8127.36 (the releases'): **1 tab** 114 MB more than none; **3 tabs** 838 MB more
  (BBC News' ads alone opened some 30 processes of their own); **6 tabs** 682 MB more. **Before:** every tab stays alive
  however long it has not been looked at. **After** (the background ones freed, the shown one alive): 3 tabs 192 MB less
  (**96 MB a background tab**), 6 tabs 395 MB less (**79 MB a background tab**). Playwright's Chromium 153: 67 and 85 MB a
  background tab; stand-in news pages: 42 MB. (The test page around the tabs is smaller than Oracle's, so the totals are
  the tabs' own; Oracle's own page adds its usual share.)
- **Kept, with that saving: background tabs freed after a while** (desktop/orasleep63.js): a tab that is not its window's
  current one and has not been for 30 minutes (Settings › Oracle › Memory: 15 minutes, 30 minutes, 1 hour, 2 hours, Never)
  is freed as game mode frees one: its page closed, its address, title and scroll kept (💤); choosing it loads it again
  and the shell scrolls it back (shell.js: the busy answer's `y`, `scrollto`). Never a tab playing sound or video, holding
  typed text, the shown one or a game's. **Under memory pressure** (the memory guard's warning, outside game mode, whose
  own freeing stays) the background tabs are freed at once, with a notification.
- **Not changed:** site isolation, Chromium's sandbox, the Tor and private windows' separation, the encrypted folders,
  the disk cache's size. No Chromium setting was found that frees a live tab's own caches on Linux without one of those,
  so what memory pressure frees is the background tabs.
- **The desktops:** Chromium and Native (the same shell and page): as above. Lite: its WebKit tabs are freed the same way
  and come back at their address, at the top (rudolf-webkit does not say how far a page was scrolled).
- **Tests:** orasleep63_t.js 19/19; Oracle's page tests as before (oracle58, private59, tor59, orahover61, orasession61,
  oraclosed61, orafind61, orablock61, orareader61, oraacct60, gamesleep59, oracledl, oraclefile60, oracleart60); the
  measuring test with each Chromium; the Oracle checks (find, closed tabs, reader, session, blocking, Goes To, downloads)
  on the branch.
- **The owner's checklist (Vivobook, Chromium and Native):** 1. open six sites in Oracle, leave five unlooked-at for 30
  minutes (or choose 15 minutes in Settings › Oracle › Memory): 💤 on them, and Task Manager's Oracle smaller; 2. choose a
  freed tab: it loads again where it was scrolled; 3. a tab playing music and one with a half-typed message stay awake;
  4. Never: nothing is freed.

#### Each tab's memory in its tooltip (the owner, 2026-11-24 22:14 CST)
The owner: "Can we have Oracle show the memory usage of a tab in the tooltip when the mouse is held over that tab?" So **each
tab's tooltip** (its title and address) **gains the memory it uses**, the same on Native, Chromium and Lite (the owner's rule),
honest about what can be known:
- **A tab alone in its process:** that process's memory, as Task Manager counts it (the proportional set size, Pss: what the
  process alone holds plus its share of what it shares), with the frames of other sites the page holds (their own processes:
  site isolation) said apart: "Memory: 180 MB (the page 120 MB; 3 frames from other sites 60 MB)".
- **Tabs sharing a process** (Chromium may put pages of one site in one process): "Shares its memory with 2 other tabs: 180 MB
  together".
- **A freed tab** (💤, above): "Memory: none until you choose it".
- **Oracle's own pages** (about:…, files on the drive): part of Oracle's page, said so.
- **Fresh when the tooltip opens:** measured when the mouse has rested on the tab, again every few seconds while it shows,
  never while no tooltip is shown.
**How it is known.** Chromium does not say which process shows which Controlled Frame, so rudolf-launch (which already
measures each page's JavaScript memory for Task Manager while it looks, over Chromium's private pipe) asks the shell's window
for a trace of its frames (DevTools' "TracingStartedInBrowser": every frame of the window and its tabs, each with its process),
reads each of those processes' Pss and RssAnon (/proc, the same user), and writes them beside the pages it already writes, the
address of each frame as a hash, not in the clear. In Oracle's own Chromium (Native, and the encrypted setting on the Chromium
desktop; also the Tor windows) its own rudolf-launch does the same for each of its windows into a file of its own, which
rudolfd's existing processes reply passes on with the rest (no new request). Lite: WebKit does not say which of its page
processes shows which tab, so Lite's tooltip says so and gives what can be known: the page processes of Lite together.
**Tests:** the tooltip's text for each case (alone, with frames of other sites, shared, freed, Oracle's own page, not yet
measured, the browser version, Lite) with a stand-in rudolfd; rudolf-launch with a real Chromium, a shell of its own and tabs on
stand-in sites (one alone, two of one site, one with a frame of another site), in both modes: each tab's process found and its
Pss read, the frames' addresses hashed; Lite's tooltip with WebKit on the runner. **The owner's checklist:** the Vivobook,
Chromium and Native: hold the mouse over a tab: its memory, and about what Task Manager's Processes shows for it; a freed tab
says none; two tabs of one site.

#### Status (2026-11-25, scheduled task): the tooltip built (PR "Oracle's tab tooltip shows its memory")
- **The page** (desktop/oratip63.js; base_v24.html's tab bar calls it for each tab): Oracle's own tooltip (the browser's, from the
  tab's title, is not shown while the mouse is on the tab; the title stays otherwise), after the mouse rests 0.6 s: the title, the
  address and the memory line; asked of rudolfd (its processes reply, Task Manager's) at once, every second until a measurement
  taken after the tooltip opened is there (up to 8 s, else "not known"), then every 3 s; nothing asked once it hides. The page is
  cut around it as for a menu.
- **rudolf-launch** (both modes): the trace of each shell window's frames (found: the shell window's own trace lists its tabs'
  frames and their processes in ~40-70 ms with only that category; asked of a tab's own target it lists only that tab; of the
  browser, none), each process's Pss and RssAnon, the addresses hashed. **rudolfd** (rudolfd.c procs_oracle_frames, small): the
  processes reply adds "oframes", the files of Oracle's own Chromium's rudolf-launch processes (only a live rudolf-launch's, only
  one JSON object); the request stays narrow (no signal sent: liveness from /proc). No new request: confinepure.py and winapi.py
  current.
- **Tests:** oratip63_t.js 24/24 (every case of the line, asked only while shown, the page cut around it; Oracle's own Chromium's
  file; Lite's own way; the browser version); oratabmem63_t.js 20/20 here (Playwright's Chromium 153) and on the runner with
  Playwright's Chromium 153 and the Chromium snap's 158.0.8127.36 (the releases', **sandboxed**, as on Rudolf OS: its renderers'
  Pss readable by the same user; a 150 MB page's process 175 MB Pss, a 80 MB frame of another site its own process, 106 MB);
  confine161_t.sh 26/26 (15c: oframes, narrow); Oracle's page tests as before (oracle-memory-check.yml).
  **Lite:** WebKit does not say which page process shows which tab (WebKitGTK has no way to ask), so its tooltip says so and gives
  its page processes together (resident memory, from rudolfd's list); tested with the stand-in, not yet with WebKit itself (the
  owner's checklist).
- **The owner's checklist (Vivobook):** 1. Chromium mode: hold the mouse over a tab: its memory, close to Task Manager ›
  Processes' number for it; a news site's tab says its frames from other sites; 2. two tabs of one site; 3. a freed tab (💤)
  says none; 4. Native: the same; 5. Lite: the tooltip says what WebKit lets it know.

### Part 5. Oracle's encrypted websites back in the page on Chromium (the owner, 2026-11-23 20:08 and 20:10 CST)
The owner: "Is it possible to have the Oracle browser in Chromium running in the same Chromium page again?", then "Yes, add
it to the end of 1.6.3."
**Today.** On the Chromium desktop, Oracle's tabs are real tabs inside the desktop page (Controlled Frames, desktop/tabs26.js),
each account in its own partition of the desktop's one shared browser profile (encrypted by this computer's TPM key, 1.6.1
Part 20). With "Keep my websites encrypted with my account" on (1.6.0 Part 22, oraenc60.js; #583), Oracle runs instead in a
Chromium of its own whose profile is the account's encrypted folder (/persist/oracle/ID, the home folder's key, locked at
sign-out), as a separate window (1.6.2 Part 29 frames it). Turning the setting off brings the tabs back into the page.
#### Status (2026-11-28, session): what is already here, and where this part starts
- **Nothing of Part 5 itself is built:** no bind mount, no forced close of a partition at sign-out, and no test that says
  where a Controlled Frame partition's files live. The part is the three proofs above, then the mount, then the tests and
  the owner's checklist.
- **Its ground is all shipped,** though, and this is what a start builds on rather than reworks:
  - **The setting and its meaning** (1.6.0 Part 22, #583; `desktop/oraenc60.js`): per account, off on Standard and on in
    Native and Lite; kept inside the account's encrypted home (`desktop/owenc`), so the drive alone cannot change it;
    turning it off asks for the account's password and is noted in System health. With it on, Oracle's websites --
    sign-ins, site data, cache and saved site passwords -- live in `/persist/oracle/ID`, the home folder's key, locked at
    sign-out (1.6.1 Part 20), and Oracle runs in a Chromium of its own (framed as a separate window, 1.6.2 Part 29).
  - **The in-page tabs it has to keep** (1.6.0-1.6.1, `desktop/tabs26.js`): Oracle's tabs are real tabs of the desktop page
    as Controlled Frames, each account in its own `persist:` partition of the desktop's one profile (that profile
    encrypted by the computer's TPM key, 1.6.1 Part 20). The setting off already uses this path; Part 5 would use it with
    the setting on.
  - **The harness a proof can borrow** (`iso/qt/native/oramem63_t.js`, Part 4): a real Chromium, an Isolated Web App of its
    own holding `<controlledframe>` tabs in an account's `persist:` partition, real or stand-in sites, and a measurement
    taken from outside the page. Part 5's first proof is the same harness with a different question asked of it.
- **Where to start, and why there:** the **first** proof -- where a partition's files are -- because the other two depend
  on its answer: the mount point it names is what gets mounted (proof 2), and the password store it finds decides the
  third. It needs no privileged code and no QEMU: one test, `iso/qt/native/oraencpart63_t.js`, in oramem63_t.js's shape,
  which has a site write a cookie, a `localStorage` key, an IndexedDB record and a service worker, saves a password, and
  then reads the profile's tree before and after: every one of them listed, each under one folder per partition or named
  where it is not, and the profile's shared files (`Network/Cookies`, `HTTP Cache`, `History`, `Login Data`, `Preferences`,
  Safe Browsing's folder) compared byte for byte. **Pass:** all of a site's data under one `Partitions/<key>` folder with
  the shared files unchanged, and the password store named; **fail:** this part is written up as not possible, with what
  was found instead, and the setting keeps its meaning today.
- **Then**, in that order: proof 2 (the mount and unmount at sign-in and sign-out, with a crash in between, on a fake
  profile), the build on Chromium, the QEMU test (sign in, a site's cookie kept, sign out, the drive read from outside),
  and the owner's checklist on the Vivobook.

#### Status (2026-11-28, session): the first proof done -- where an account's websites are, and what the mount must be
- **Built:** `iso/qt/native/oraencpart63_t.js` (`oracle-encrypted-check.yml`'s "partitions" job), in `oramem63_t.js`'s shape:
  an Isolated Web App holding `<controlledframe partition="persist:web-a1">` (as `shell.js`'s `partName` makes Oracle's tabs),
  three stand-in sites on 127.0.0.1 writing a cookie, a localStorage key, an IndexedDB record, a service worker and a cached
  resource, then every file of the profile read and each marker looked for in it, every cookie store read with sqlite3 (the
  values are encrypted), and the profile closed and opened again. **19/19** here and on the runner, with Playwright's Chromium
  153.0.8010.12 **and with the Chromium snap's 158.0.8127.36, the releases' Chromium**: the same folders, the same names. (The
  headless browser has no Isolated Web Apps at all, so the test needs a display, as Oracle's other ones do; and a snap has a
  private `/tmp`, so the test's folder moves to the home folder when `CHROME` is a snap, as `oramem63_t.js` already did.)
- **Found 1: one folder an account, and its name can be computed.** All six kinds -- cookies, localStorage, IndexedDB, service
  workers, cache and session storage (and WebStorage) -- are under ONE folder:
  `<the profile>/Default/Storage/ext/<the shell's storage key>/<bucket>`, where `<bucket>` is **sha256 of the partition's name
  without "persist:"**, its first 6 bytes as upper-case hex. Measured: `persist:web-a1` -> `FB032D4B2A06`,
  `persist:web-a2` -> `6A728CBE2721`, and a second site of the first account on a second origin landed in the **same** folder
  as its first. So a bind mount of `/persist/oracle/ID` over that one folder covers every website of an account, and rudolfd
  can compute the name instead of guessing it. The part before it (the shell's own storage key, a base64 hash) cannot be
  computed but can be found: it is the only `Storage/ext/...` tree with a `def` bucket, and it is there as soon as the shell
  starts (Chromium also shards that path with nought to two short folders of its own, so the test finds the bucket rather
  than assuming a depth).
- **Found 2: nothing of it in the profile's shared files.** The profile's own store (`Default/Cookies`) holds neither
  account's host -- each account's cookies are in its own folder's `Cookies` -- and `Default/Login Data`, `Preferences`,
  `History` and the profile's LevelDB were unchanged; every marker was inside an account's folder, and none outside.
- **Found 3: passwords cannot follow the account's key.** There is no password store per partition: the profile has one
  (`Default/Login Data`) and no `Login Data` exists under any account's folder, so a saved site password would be written
  where the mount cannot reach. It cannot happen from Oracle's tabs, though: Chromium's own password manager never sees a
  Controlled Frame (2026-11-25's finding, #684), so nothing is saved there, and Oracle's own manager (Part 7, step 1) keeps
  passwords in the account's keyring, locked with the account. What a Chromium window opened from Oracle (Part 7, step 2)
  saves is the profile's -- and with the setting on, that profile is the account's own encrypted folder, so it is still
  encrypted at rest.
- **Also found:** an account's folder is made only when its first tab opens (not at the profile's start), so rudolfd can
  make and mount it before that tab; and the website's data was still there after the profile was closed and opened again,
  inside the folder (the kept side of a mount).
- **What this settles:** the mount is one per account, at
  `<the profile>/Default/Storage/ext/<the shell's storage key>/<sha256("web-<the account's part>")'s first 6 bytes>`; and the
  setting's promise covers everything but a password Chromium itself would save, which it saves from no Oracle tab.
- **Next:** proof 2 -- the mount at sign-in and its removal at sign-out, with Chromium forced to let go of the partition's
  stores and a crash in between (on a fake profile) -- then the build on Chromium, the QEMU test and the owner's checklist.
  **Nothing of the mount is built, and nothing of the setting's behaviour is changed yet.**

#### Status (2026-11-29, scheduled session): proof 2 done -- the mount, its removal at sign-out, and a real Chromium writing into it
- **Built (step 1 of the owner's three; branch `oracle-inpage-mount`):** `iso/sys/rudolfd-webmount.inc` and one narrow request,
  `POST oracle/inpage?acct=ID` (`GET` says `{"mounted","sealed","why"}`), done as root by the drives helper (`drives web-mount ACCT`,
  then drives-home's `owm_mount`, rudolfd's own code as for the home folders). It mounts the account's encrypted Oracle folder's
  `inpage` (`/persist/oracle/ID/inpage`, the home folder's key, checked to carry the same key as the home folder) over that
  account's websites' folder in the desktop's browser, `/home/rudolf/.rudolf-browser/Default/Storage/ext/<the shell's key>/<bucket>`.
  Refused unless ID is the account signed in now (its own session, stricter than `acct_mine`: nobody signed in is refused too),
  never Guest, only with the setting on and the folder open. Every folder on the way is opened by descriptor one name at a time
  (`openat2`: no link, no other mount crossed, each the browser user's), and the mount is made onto that descriptor (`open_tree`,
  `move_mount`), nosuid, nodev, noexec. The shell's key is found, not guessed: the one 45-character `i...=` path under
  `Storage/ext` with a `def` folder (its `/` characters are folders), and with none or two nothing is mounted. (Its formula is not
  sha256 of the shell's origin, its bundle id or its app id in any form tried; finding it is enough, since where in the profile
  the mount lands cannot widen what is readable: the browser already reads the signed-in account's folder, and no other account's
  is ever mounted.) A second account's sign-in while another's mount is still there takes that one away first: never both.
- **Measured (a real Chromium, 153.0.8010.12): Chromium never lets go of a partition's files while it runs.** A minute after the
  last frame of a partition was gone, 17 of its files were still open (Cookies, Trust Tokens, Shared Dictionary, Local Storage
  and Session Storage's LevelDB, the caches). So proof 2 answers the plan's second question this way:
  - **At the mount:** a clear folder Chromium already holds (a POSIX lock on any of its files: SQLite's, LevelDB's) is refused
    -- the account's websites would be split between two places -- and the reason is kept for the page and System health.
    This happens only when the setting was off earlier in the same start of the browser.
  - **At sign-out** (rudolfd's `home_lock`, before the key is taken out, on every path that signs out): an empty, read-only
    seal is put *beneath* the mount (`MOVE_MOUNT_BENEATH`) and the mount is then taken away, so there is no moment in which a file
    Chromium makes there by name lands in the clear profile. With any file still held, **the desktop's browser is started again**
    (`shell-switch`, the Chromium desktop only; said in System health): that lets go of them all, and the second key removal
    `home_lock` already does then wipes the key. The seal stays until the account's next sign-in: the mount replaces it (beneath
    it, then the seal is taken away), or, with the setting off by then, the sign-in takes it away so the partition is the clear
    profile's again.
  - **A crash or power loss** in between: the mounts are in memory and gone; on the drive the account's websites were only ever
    written into its encrypted folder (the clear folder under the mount is never written while it is mounted, and the seal is
    read-only), and the next sign-in mounts again before the first tab.
- **Tests:** `iso/qt/host/webmount163_t.sh` (a made-up profile laid out as Chromium lays it out, a real ext4 drive with the encrypt
  feature, a private mount namespace; rudolfd's own sign-in and sign-out): **38/38**, and **41/41** with `WM_VIA=helper` (through
  the drives helper and drives-home) -- the setting off, another account, Guest and nobody signed in refused; the mount over
  exactly the account's folder, nosuid/nodev/noexec, its folder the browser user's inside the encrypted folder; what is written
  lands encrypted; sign-out takes it away and seals it, nothing of it under the seal or on the drive, also to root; a file held
  at sign-out starts the browser again and the key is wiped once it is let go; signed in again the websites are back; the
  setting off unseals; a clear folder in use is refused with why; a second account's sign-in takes the first one's away; links
  at the profile, `Storage/ext`, the key's folders and the account's folder, another mount on the way, something already mounted
  there, two shells' storages, a folder not the browser user's and no shell storage yet are all refused; a record folder the
  browser's user made is not trusted (nothing mounted), and a link put where the restart's file goes is not followed by root. Both run in
  `oracle-encrypted-check.yml`'s host job. **`iso/qt/native/oraencmount63_t.sh`** (the job "mount": as root in a private mount
  namespace) runs `oraencpart63_t.js` with the mount: Chromium running, the account signs in and is mounted before its first
  tab, then every check of proof 1 holds **and** all of the account's sites' files are in its encrypted folder (none of the
  other account's); at sign-out the mount is gone and sealed, Chromium still holds files (so it is told to start again),
  nothing of the sites is in the profile, and once Chromium has closed the key is wiped (the names unreadable, no marker on the
  drive); signed in again, the site is still signed in. **PASS** here (Playwright's Chromium 153.0.8010.12).
- **Not changed yet:** the page does not ask for the mount, so with the setting on Oracle still opens in its own window (step 3).
  Nothing of Native or Lite changes: their Oracle is a Chromium of its own whose profile is the encrypted folder already.
- **For the owner to decide:** the browser started again at sign-out (a few seconds before the sign-in screen is back) is what
  keeps the promise "locked at sign-out"; the other choice is to leave the files Chromium holds readable to it until its next
  start, as Standard's own window does for the seconds it takes to close. Built as the first; one line to change.
- **Next:** step 2 (the passwords: where Oracle's own manager keeps them with the setting on), then step 3 (the page asks for
  the mount before an account's first tab and keeps the tabs in the page when it succeeded; the window, and System health's
  why, when it did not).

#### Status (2026-11-29, scheduled session): step 2 (proof 3) done -- the passwords are already only in the account's encrypted folder
- **Where they are:** Oracle's own password manager (Part 7, step 1: rudolfd's `oracle/pw/*`, `rudolf-portal --webpw`) keeps them
  in the account's **login keyring**, which `/usr/lib/rudolf/keyring` keeps in the account's home folder
  (`~/.local/share/keyrings`). That home folder is `/persist/accounts/ID`, encrypted with the **same key** as
  `/persist/oracle/ID`, and bound as the home of the account's own Linux user (0700). So, with the setting on or off, the
  passwords live only in the account's encrypted folder, are locked at sign-out, and nothing of them reaches the desktop's
  browser, its profile or the in-page mount of step 1. Chromium's own password manager saves nothing from Oracle's tabs: it
  never sees a Controlled Frame (#684, and proof 1 found no partition with a `Login Data` of its own).
- **Nothing is moved, and on purpose:** putting them in `/persist/oracle/ID` would make them readable to the desktop's browser user
  while the account is signed in. Where they are now, only the account's own Linux user can read them.
- **Found, for the record:** the keyring has no password of its own (gnome-keyring's text format, as the keyring script says),
  so what keeps it is the home folder's encryption and its user's permissions alone: unreadable to anyone, root included, once
  signed out. The test confirms it.
- **Test:** `iso/qt/host/webpwenc163_t.sh` (`keyring-check.yml`; the real gnome-keyring-daemon, dbus and rudolf-portal, as the
  account's user, on an ext4 drive with the encrypt feature, rudolfd's own sign-in and sign-out, step 1's mount in place):
  **10/10**. A password kept with the setting on is in the keyring in the encrypted home (0700) and nowhere else on the drive
  (not in the Oracle folder, not in its mount, not in the browser's profile); with the setting off, the same place; signed out
  (the keyring stopped with the account's programs, then the key taken out) no password is readable anywhere, also to root;
  signed in again, it is there again.
- **Next:** step 3, the page's half.

#### Status (2026-11-29, scheduled session): step 3 built -- the setting on keeps Oracle's tabs in the page on Standard
- **Built (`desktop/oraenc60.js`):** on Standard with the shell (Oracle's real tabs), an account with the setting on asks rudolfd for
  the mount (`POST oracle/inpage`, step 1) right after signing in. **When it worked,** every Oracle window opens in the page,
  as with the setting off: no window of its own, the same tabs, with the websites in the account's encrypted folder. **When it
  did not** (the reason is rudolfd's, also in System health), Oracle opens in its own window (orawin), as in 1.6.1-1.6.2, and
  Settings › Oracle says why. While the mount is being asked, an Oracle window waits for the answer (it opens a moment later),
  so no tab of the account ever opens before its folder is in place. Turning the setting on later in a session asks then;
  rudolfd refuses if the account's websites were already opened in the clear this start, and Oracle uses its own window until the
  next sign-in. Signing out forgets the answer; rudolfd takes the mount away at `home/lock`. Without the shell (the desktop page
  alone) nothing is asked and the window is used, as before. Settings' text: "Oracle's tabs stay in the desktop; signing out takes
  a few seconds longer while the desktop lets go of your websites."
- **Native and Lite are unchanged,** and the native rule holds: Native's Oracle is already Rudolf's Chromium of its own whose
  profile is the encrypted folder, drawn as Oracle's windows like the page's, and Lite's tabs already use the encrypted folder
  (rudolf-webkit's `webdir`).
- **Tests:** `oraacct60_t.js` **42/42** (cases 35-41 new): the window waits for the mount and its first tab comes after it;
  mounted, Oracle opens in the page with nothing of orawin; not mounted, orawin as before and Settings says why; sign-out forgets;
  no shell, nothing asked; rudolfd's checks in its source. `winapi.h` regenerated (the page now asks `oracle/inpage`).
- **Left: the owner's checklist on the Vivobook** (Chromium mode, the setting on): two accounts in turn, each sees only its own
  signed-in sites in the page's tabs; sign out (the browser starts again once) and the data is unreadable (`ls /persist/oracle/ID`
  as root shows scrambled names, a cookie's value is in no file of `/home/rudolf/.rudolf-browser`); sign in again, still signed
  in. Then the QEMU test the plan names (sign in, a site's cookie kept, sign out, the drive read from outside) can be added to
  the release checks.

**The way to have both** (to be proven first): while the account is signed in, rudolfd mounts the account's encrypted Oracle
folder over that account's partition's storage folder inside the desktop's Chromium profile (bind mount, as Documents are
mounted over /home/rudolf for Linux apps); at sign-out the partition's tabs are closed, Chromium is made to let go of the
partition's files, then the mount is taken away and the folder locked. So the page's real tabs use the account's own
encrypted storage, and Oracle stays in the page with the setting on.
**What has to be proven before it is built:**
- Where Chromium keeps a Controlled Frame partition's files (cookies, local storage, IndexedDB, cache, service workers) and
  that all of them are under one folder per partition, with nothing of it in the profile's shared files (the network
  service's shared cookie database, the HTTP cache, Safe Browsing, preferences, history, the password store, crash reports).
- That Chromium tolerates the folder appearing at sign-in and going away at sign-out while it runs (it opens a partition's
  stores lazily and may keep them open: closing them must be forced, or the partition must be one Chromium only opens after
  the mount), and that a crash or power loss never leaves the account's websites written in the clear profile.
- Saved site passwords: whether they live in the partition or in the profile's own password store; if the latter, they stay
  in the account's own place some other way.
**If any of these fails,** the setting keeps its current meaning (Oracle in its own window) and this part is written up as
not possible, with why.
**Never weakened:** each account's websites unreadable to others and to root while it is signed out; Guest in memory only;
the TPM-keyed shared profile for accounts with the setting off; the separation of Oracle's Tor windows and private windows.
**Tests:** host (a fake profile and partitions, the mount and unmount at sign-in and sign-out, a crash in between) and on
Chromium in QEMU (sign in, a site's cookie kept, sign out, the drive read from outside: nothing of the site in the clear);
the owner's checklist: Chromium mode on the Vivobook, the setting on, Oracle's tabs in the page, signed-in sites kept after
sign-out and back in.

### Part 6. Installing beside Windows on the same drive (the owner, 2026-11-24 11:35 and 12:30 CST; moved to `docs/plan-1.6.4.md`, Part 4)
**Moved 2026-11-28:** the owner put installing beside Windows in 1.6.4, with gaps 1, 2, 4, 6, 7 and 8 of the gap
analysis. Nothing of it is built, and its text stays here as written.
The owner, installing on an ASUS desktop: "Is there a way to install it without formatting the hard drive or removing
Windows?", then "Yes, add it to 1.6.3."
**Today.** Settings > Update and recovery > Install here... writes Rudolf OS's whole disc image to the start of the
chosen disk and adds RUDOLFDATA after it (iso/sys/root/usr/lib/rudolf/install.sh): the whole disk is erased. Beside
Windows today means another disk (an internal second drive, an external SSD, or a stick with Keep my files).
**The change: "Install beside Windows..."** (UEFI computers with a GPT disk; BIOS/MBR stays whole-disk only):
1. **Room, made in Windows first.** The person shrinks Windows' partition in Windows' own Disk Management (Shrink
   Volume), which knows NTFS, BitLocker, the page file and hibernation; Rudolf OS uses only unallocated space and never
   resizes or writes to a Windows partition. The installer shows the disk's partitions by name, size and kind (EFI
   system, Microsoft reserved, Windows, recovery, free) and offers only a free area of at least 16 GB. Before that,
   Rudolf OS's own guide (and Settings' text) says how: back up, note the BitLocker recovery key (aka.ms/myrecoverykey),
   turn off Windows' Fast Startup, then Disk Management > Shrink Volume.
2. **What Rudolf OS writes, and nothing else:** one new partition in that free space, RUDOLFDATA (the installed
   system's slots, as an installed drive with boot files only already works: 1.5.3, 1.6.0 Part 16), and Rudolf OS's start-up
   files in the disk's existing EFI system partition, in their own folder only (\EFI\rudolf\: shim, Rudolf's signed
   start-up file, recovery.efi, the menu), never touching \EFI\Microsoft\ or \EFI\Boot\. If the EFI system
   partition is too small for them, it stops and says so (no resizing).
3. **Choosing at start-up:** a UEFI boot entry "Rudolf OS" (shim), put first; Rudolf's start-up menu gets a "Windows"
   entry that starts Windows Boot Manager from the same EFI system partition (systemd-boot finds it), so the person
   picks each time, with a short wait and Rudolf OS as the default (changeable in Settings > Update and recovery). The
   firmware's own boot menu (F8 on ASUS) still offers both. Windows updates that put Windows Boot Manager first again:
   Rudolf OS puts its entry back at its next start, and System health says so.
4. **Secure Boot** stays on for both: Rudolf OS through Microsoft-signed shim as now (its key enrolled once); nothing
   in the firmware's own key lists changes. BitLocker: changing the boot order can make Windows ask for its recovery
   key once; the installer says so before it starts, and the guide says where the key is.
5. **Updates and Recovery mode** work as on any installed Rudolf OS (both slots in RUDOLFDATA; recovery.efi in
   \EFI\rudolf\ starts the official stable).
6. **Removing it:** Settings > Update and recovery > "Remove Rudolf OS from this drive" (from a stick or from Windows'
   side: a guide) deletes RUDOLFDATA, \EFI\rudolf\ and the boot entry, and leaves the space unallocated for Windows to
   take back (Disk Management > Extend Volume).
7. **The computer's other systems, each a bootable choice** (the owner, 2026-11-28: "Part 6 will be expanded in scope so
   that the OS will recognize the license or fetch of whatever other operating system is installed as a bootable choice
   on the device (if possible, this might be done or assisted by referring to the options in the BIOS boot menu)").
   Windows above is the first of them; the same reading is made of the whole computer, and each system found is offered
   by name at start-up:
   - **What is read, read-only:** every EFI system partition's own folders under \EFI\ -- a vendor's folder and the
     start-up file in it (\EFI\Microsoft\Boot\bootmgfw.efi, \EFI\ubuntu\shimx64.efi, \EFI\fedora\...,
     \EFI\refind\..., \EFI\Manjaro\...) -- and the firmware's own boot entries (efibootmgr: each one's name, the disk and
     partition it is on, whether it is enabled and its place in the order). A system is named as the firmware and the
     loader's own folder name it (**Windows**, **Ubuntu**, **Fedora**...), never by reading its files; a folder whose
     name is not one known is shown by that name, with its date and size.
   - **The licence is the other system's own:** nothing here reads, checks, activates or changes it. What is recognised
     is that a system is installed and can be started, as a bootable choice -- no disk of another system is written to,
     mounted read-write, moved, or made the default by Rudolf OS.
   - **At start-up and in Settings:** Rudolf OS's menu lists them after its own entries (Rudolf OS first, the short wait
     kept), each starting the loader that was found; Settings > Update and recovery lists them with what was found, where
     it is and whether the firmware knows it, with "Start this system now" (one restart) and "Refresh". A system whose
     firmware entry has gone (a Windows update, a disk moved, a reset NVRAM) is found again from its loader's folder, so
     its entry is put back at Rudolf OS's next start, as Windows' own is.
   - **The firmware's own boot menu as the way through** (the BIOS boot menu, as the owner put it): where a loader is
     not offered by the firmware at all (a hidden or missing entry, a system on a disk the firmware does not list),
     Settings says so plainly and offers "Restart into the firmware's boot menu" (UEFI's OsIndications, else a restart
     into the firmware's setup), with the key each maker uses for its one-time boot menu (ASUS F8 or Esc, Dell F12,
     Lenovo F12, HP F9, Acer F12) and the fact that a choice made there starts that system whether or not Rudolf OS's
     menu knows it. Nothing about another system's licence is asked for or needed.
   - **Never:** the other system's files read as its own (no reading a registry, a ``/boot`` or a licence store), its
     boot loader replaced or its folder renamed, its firmware entry deleted, or its disk written to at all -- every one of
     these is read-only, and a system found is only ever started.
**Never:** a Windows partition written, resized or formatted; anything in \EFI\Microsoft\; the firmware's Secure Boot
keys changed; an install that goes on when the free area, the EFI system partition or the disk's partition table is not
what was shown.
**Tests:** in QEMU with OVMF and Secure Boot on: a made-up GPT disk laid out as Windows lays one out (an EFI system
partition with a stand-in \EFI\Microsoft\Boot\bootmgfw.efi that only prints a mark, Microsoft reserved, an NTFS
partition with files, a recovery partition, free space; no Windows files or images): install beside; every Windows
partition's checksum unchanged and \EFI\Microsoft\ unchanged; Rudolf OS starts, updates, rolls back, Recovery mode;
the menu's Windows entry starts the stand-in; the boot order put back; too little free space, a full EFI system
partition, an MBR disk and a BIOS computer refused with plain words; removal leaves the disk as before (unallocated).
For the other systems of item 7, the same QEMU disk carries a stand-in second system in its own \EFI\ folder (a loader
that only prints a mark) and a firmware entry for it, and a third folder whose name is not one known: each listed by
name at start-up and in Settings and started, the one without a firmware entry found again from its folder, the unknown
one shown by its own name, every byte of both left as it was (checksums), and "Restart into the firmware's boot menu"
offered where the firmware lists no entry at all.
**The owner's checklist** (the ASUS desktop): back up and note the BitLocker key; shrink in Disk Management; install
beside; Rudolf OS and Windows each start from the menu and from F8; a Windows update, then Rudolf OS's next start; an
update of Rudolf OS; removal and Extend Volume back.

### Part 7. Oracle's extensions, and a password manager built in (the owner, 2026-11-24 12:42 and 12:45 CST; option C, 22:14 CST)
The owner: "What would be the recommended means of adding extensions (password managers, specialized blockers, etc) to
Oracle?", then "Yes" to adding it with the built-in password manager first. Measured on 2026-11-25 (the status below):
Chromium's own password manager and extensions never reach Oracle's tabs, which are Controlled Frames in every mode, so the
owner chose (2026-11-24 22:14 CST) **"Option C": A for passwords** (Oracle's own password manager in its tabs) **and
extensions only in a Chromium window opened from Oracle.**
**The owner's rule (2026-11-24 12:50 CST), which stands:** "Whenever Oracle is running on any Chromium desktop as part of the
desktop's own Chromium, instead of over top of it, extensions must not run at all and attempting to activate them should
remind the user to change the appropriate settings. This keeps potential unauthorized extension access from the desktop and
the rest of the PC."
**Step 1: Oracle's own password manager** (docs/plan-oracle.md Item 4's design), the same on the Chromium desktop (either
setting), Native and Lite:
- **The script:** the shell's script in the tab's **isolated world** (Chromium: the Controlled Frame's content script in a world
  of its own; Lite: WebKit's user script in the "rudolf" world), which the page's own scripts cannot see or call. It finds
  sign-in forms (a password field, the name or e-mail field before it) and tells Oracle only the form's origin and that a
  password was typed; the password itself goes to Oracle only when the person says "Save".
- **"Save your password for example.com?"** after a sign-in form is sent (Save, Never for this site, Not now), kept for that
  **exact origin** (scheme, host and port: never a look-alike host, another subdomain or a cross-origin frame).
- **Filled only after a click:** the key in the password field, or the account chosen from it; never by itself, never in a
  frame of another origin, never on an http: page (local addresses included), never in a hidden field.
- **"Use a strong password"** in a new-password field: made from the system's random source, shown before it is used, saved
  with the sign-up.
- **Kept in the account's keyring** (Rudolf OS already keeps apps' sign-ins there: Settings › Privacy › Saved passwords for
  apps), so it is locked with the account and opened only by its sign-in; never in the page's storage, the session's files,
  Oracle's profile or a sync.
- **Guest, private and Tor windows never save** (nor offer to fill: they keep nothing).
- **Oracle's ☰ › Passwords:** to see (after the account's password), change and remove them, and the sites marked "Never".
- **Its security review is in its PR:** what a page can and cannot see, where the passwords are stored and when they are locked.
**Step 2: extensions in a Chromium window opened from Oracle** ("Open in a Chromium window", as Lite's "Open in Chromium"):
- From Oracle's ☰ and a tab's menu: the tab's address opens in a window of Rudolf's Chromium with **the account's own
  Chromium profile** (its own folder, in the encrypted folder when "Keep my websites encrypted with my account" is on), never
  the desktop's profile; Chromium's own window, tab strip and address bar, where Chromium's password manager and extensions
  work as in Chrome. Oracle's own tabs keep no extensions.
- **Extensions there by Chromium's enterprise policies** (Rudolf OS already writes Chromium policy):
  - ExtensionInstallAllowlist: by default a short vetted list, signed by the release key like the Library's lists (a forged
    list is refused): password managers (Bitwarden, 1Password, KeePassXC-Browser, Proton Pass), uBlock Origin Lite, Privacy
    Badger, Dark Reader. An administrator may allow any extension from the Chrome Web Store (the administrator's prompt).
    Extensions come from the Web Store, signed by Google, and update through Chromium's own updater.
  - ExtensionSettings for every extension: runtime_blocked_hosts localhost, 127.0.0.1, [::1] and Rudolf OS's own pages, so
    no extension ever reaches rudolfd or the desktop; native messaging off unless allowed for one app (KeePassXC-Browser with
    KeePassXC from Flathub).
  - Per account; Guest none. **No Tor** (a Tor window never opens a Chromium window; extensions leak identity and help
    fingerprinting). Private: a private Oracle window opens Chromium's incognito window, where an extension runs only if the
    person allowed it there, as in Chrome.
  - Settings › Oracle › Extensions: the list, add and remove, each one's permissions in plain words, its memory (each running
    extension ~20-60 MB), the administrator's switch.
- **The desktop's own Chromium runs no extension at all,** whatever Oracle's settings say: Chromium's policy on the desktop's
  profile (ExtensionInstallBlocklist "*", ExtensionSettings "*": installation_mode blocked). Rudolf's own Ruffle extension and
  the web frames extension are loaded with `--load-extension`, which that policy would also stop: this step checks on the real
  Chromium what the policy does to them and keeps them by the narrowest means that keeps every other extension out (their IDs
  only, as "allowed" with their own settings, or loaded as component extensions), said in its PR.
- **Every way of trying in the desktop's own Chromium shows the reminder,** and does nothing else: Oracle's extensions button,
  ☰ › Extensions, an extension's page on the Web Store ("Add to Chrome") and Settings › Oracle › Extensions: "Extensions only
  run in a Chromium window opened from Oracle (☰ › Open in a Chromium window), never in Oracle's tabs or the desktop's own
  Chromium." with "Open in a Chromium window" and **"Learn more"**, which opens **about:safety#extensions-desktop** (the owner,
  2026-11-24 12:55 CST): "Oracle's safety and your data", a page of Oracle's user-safety and data-security policies in the
  default bookmarks (as "Safety"; added once to bookmarks kept from before), scrolled to the entry that explains why extensions
  are unsafe in the desktop's own Chromium and highlighted. Its entries: nothing sent about you; ads and trackers blocked; your
  websites account by account (the TPM, the encrypted setting); private windows; Tor windows (and their limits); updates and
  site isolation; passwords (step 1); extensions and the desktop; Guest; what Oracle cannot do for you. **Built and tested on
  the branch oracle-safety-page** (desktop/orasafe63.js, orasafe63_t.js, oracle-safety-check.yml; "This will be part of
  Oracle's 1.6.3 work"): merged into this step, its text brought up to date with what was built (every entry true of the build).
- The Lite desktop: Lite's "Open in Chromium" is this window (the account's profile, the same policies).
**Never:** an extension in the desktop's Chromium, in Oracle's tabs, an app window or a Tor window; one reaching 127.0.0.1 or
the desktop page; an extension installed without the vetted list or the administrator's switch; a password filled without a
click, into another origin, on http: or in Guest, private and Tor windows.
**Tests:** step 1: a test sign-in page (made-up passwords): saved after "Save" only, filled after a click only, never into a
cross-origin frame, an http: page or a look-alike host, nothing in Guest, private and Tor windows, the page's own script cannot
read what the isolated world holds, locked with the account (the keyring); on Chromium, Native and Lite. Step 2: with Oracle in
the desktop's own Chromium, a stand-in extension cannot be installed or run (policy) and each way of trying shows the reminder;
in the Chromium window, a stand-in extension that tries 127.0.0.1, rudolfd's port and the desktop page: refused; a Tor window
offers no Chromium window; a forged vetted list refused; on runners, Bitwarden's and uBlock Origin Lite's real extensions
install from the policy and work (a test sign-in filled; a test ad blocked); memory with two extensions; about:safety's entries.
**The owner's checklist:** Oracle on the Vivobook: save and fill a password (a made-up one on a test site, then a real site);
☰ › Passwords; a Chromium window from Oracle with Bitwarden (or the owner's manager) signed in and filling; uBlock Origin Lite
on a busy site; a Tor window without them; the reminder and about:safety in the desktop's Oracle.
#### Status (2026-11-25, scheduled task): Chromium's own password manager and extensions do not reach Controlled Frames (#684)
- **Found: Oracle's own Chromium shows its websites in Controlled Frames too,** so Chromium's own password manager and
  extensions do not work there either. On Native (rudolf-native.c oracle_open) and with "Keep my websites encrypted with my
  account" on the Chromium desktop (rudolfd's orawin), Oracle's own Chromium runs the same shell (the Isolated Web App,
  iso/shell) as the desktop's: Oracle's toolbar and tabs are the desktop's page, and each website is a `<controlledframe>`.
  Chromium attaches its password manager and extensions' content scripts to its own tabs, not to Controlled Frames.
  Measured by `iso/qt/native/oraframes63_t.js` (oracle-frames-check.yml), the same profile, sign-in page and stand-in
  extension side by side: **a plain Chromium tab:** the password manager reads the form (its log names the site 37-44 times)
  and the extension runs; **a Controlled Frame:** the password manager never sees the form (0) and the extension never runs.
  The same with Playwright's Chromium 153 and the Chromium snap's 158.0.8127.36 (the releases' Chromium). The test fails
  with a plain message the day a Chromium release changes this.
- **The ways on, as set out for the owner:** A. Oracle's own password manager in its tabs; B. Chromium's own tabs in
  Oracle's own-profile mode (Oracle there no longer Oracle; Native unlike the Chromium desktop); C. A for passwords, and
  extensions only in a Chromium window opened from Oracle. **The owner chose C (2026-11-24 22:14 CST)**: steps 1 and 2 above.
- **Tests:** oraframes63_t.js 8/8 with each Chromium (the runner); Lite: none (WebKit has neither).
#### Status (2026-11-25, scheduled task): option C planned
- This plan rewritten for option C (PR #691 "Oracle's tab tooltip shows its memory", with Part 4's tooltip).
#### Status (2026-11-25, scheduled task): step 1 built (PR "Oracle's own password manager")
- **Built:** the store (rudolf-portal `--webpw list|get|set|del`, the account's login keyring, attributes application=rudolf-oracle,
  origin, user; everything on standard input); rudolfd `oracle/pw/list|get|set|del` (rudolfd-webpw.inc: as the account's Linux user
  in its session, as Blitzen's tokens; the origin and the user name checked again; Guest or nobody signed in: 409; not narrow: it
  runs rudolf-portal, as confinepure.py says); the shell's script (shell.js PW_JS, PW_FILL, pwSent, pwFocus) and Lite's
  (rudolf-webkit.c PW_JS, PW_FILL_FN, pw_msg, tab_pw_op); the page (desktop/orapw63.js: Oracle's bar, ☰ › Passwords; tabs26.js
  passes the events on).
- **Where it differs from the design above, and why:** the 🔑 is in **Oracle's own bar** (under the bookmarks bar), not drawn in
  the page's password field: a key drawn in the page could be covered, imitated or clicked by the page's own script; Oracle's bar
  is outside the page. "Change" in ☰ › Passwords takes the new password in a plain prompt, after the account's password.
- **Security review: what a page can and cannot see.**
  - The script runs in an **isolated world** (Chromium: the Controlled Frame's executeScript world; Lite: WebKit's "rudolf" world),
    in the **top frame only**, on **https: pages only**, and never in a private window's or Guest's tab (partitions priv-…; the
    page also never offers or saves in private, Tor or Guest windows). The page's own scripts cannot see it or its pad, nor call it.
  - **It gives the page nothing:** it reads what the person typed when a sign-in is sent (the form's submit, Enter in the password
    field, or its sign-in button: keys and clicks must be the person's own, isTrusted; a form the page submits itself still counts,
    which only makes Oracle ask). It tells the shell the user name and password **under a one-time pad** of 1024 random bytes that
    only the isolated world and the shell hold: Chromium carries the message as a console message, which Native's Oracle logs
    (--enable-logging), so a log would hold only the padded bytes; the pad is used once and replaced. Lite's goes by WebKit's own
    message to rudolf-webkit's process (no console).
  - **The origin is the tab's, not the page's word:** the shell and rudolf-webkit take it from the tab's committed top-level
    address, https: only. Kept for that **exact origin** (scheme, host, port): never a parent domain, a subdomain, another port,
    http: or a look-alike host (tested against the real keyring). A host with letters of other alphabets (xn--) is said in the bar.
  - **Filled only after the person's click in Oracle's bar** (Fill, Use it), only into the top frame (never a frame of another
    site), and only while the tab is still at that origin: checked by the shell (or rudolf-webkit) and again by the fill script.
  - A page can: see the password once filled (it is that site's); make Oracle ask "Save?" by submitting its own form. It cannot:
    read saved passwords, learn which sites are saved, have Oracle fill without a click, or get another site's password.
- **Where they are stored and when they are locked:** in the signed-in account's login keyring (gnome-keyring-daemon, in the
  account's own folder, its user's only, 0600, encrypted as its home folder is), **unlocked by its sign-in and locked when it signs
  out** (its keyring stops with its session). Never in the page's storage, Oracle's profile, rudolfd's files or a command line
  (each request's lines go to rudolf-portal on its standard input; rudolfd wipes its copies). ☰ › Passwords lists sites and user
  names only; Show and Copy ask for the account's password first. "Never for this site" (not secret) is in the account's settings.
- **Tests:** webpw63_t.sh 14/14 (the real gnome-keyring-daemon: kept, read back, replaced, listed by name only, removed; the
  origin's rules; nothing in a command line; the keyring file the user's only); orapwjs63_t.js 25/25 (the shell's and Lite's scripts
  in a real Chromium page's isolated world, read from their sources); orapw63_t.js 26/26 (the page); rudolf-webkit, rudolfd and
  rudolf-portal built; Oracle's page tests as before (oracle-passwords-check.yml, keyring-check.yml). **Not tested:** rudolfd's
  oracle/pw requests end to end with a signed-in account (they hand over to rudolf-portal, tested); Lite and Native with a real
  site: the owner's checklist.
- **The owner's checklist (Vivobook):** 1. Chromium mode: sign in to a test site with a made-up password: "Save your password?",
  Save; back on its sign-in page: 🔑 Fill fills it after the click; 2. a private and a Tor window: never asked; 3. ☰ › Passwords:
  Show asks for the account's password; Remove; 4. sign out of Rudolf OS and back in: still there (Settings › Privacy › Saved
  passwords for apps names it); 5. Native and Lite: the same; 6. then a real site of the owner's choice.
- **Next:** step 2 ("Open in a Chromium window" with extensions and the reminder; oracle-safety-page merged in). Found while starting
  it (2026-11-25): Rudolf OS's Chromium policy is one file for the whole computer (/etc/chromium/policies/managed/rudolf.json), read by
  every Chromium it starts (the desktop's, Oracle's own, the Tor windows', the browser window for sign-in sites), so "no extension in
  the desktop's own Chromium, the vetted list in the Chromium window" needs each to read its own policy: the Chromium window started
  in a mount namespace of its own with its policy folder bound over (rudolfd starts it as root before it becomes the account's user),
  the others keeping the blocking file; and the desktop's own Ruffle (`--load-extension`) checked against "every extension blocked"
  on the releases' Chromium before the policy lands (a first probe with Playwright's Chromium for Testing did not start its
  debugging port with a managed policy file present: to be measured on the runner with the snap's Chromium).

#### Status (2026-11-25, scheduled task): step 2 waits on the owner's decision (the desktop's own extensions and the policy)
- **Measured** (`iso/qt/native/oraextpol63_t.sh`, oracle-extensions-check.yml; the same with Chromium for Testing 153 and the
  Chromium snap's 158.0.8127.36, the releases', on the runner; the snap reads /etc/chromium-browser/policies/managed): a stand-in extension loaded with `--load-extension`, as the desktop loads Ruffle for Oracle and the web frames extension,
  under each kind of managed policy. **Any policy that blocks extensions** (ExtensionInstallBlocklist "*", or ExtensionSettings "*"
  blocked) **refuses every `--load-extension` one, even with its own ID allowed** (by either policy): Chromium says "Failed to load
  extension … Loading of unpacked extensions is disabled by the administrator" in a dialog **that stops its start** (the page never
  loads). So the policy written above ("ExtensionInstallBlocklist '*', no allowlist" on the desktop's profile) would stop the
  desktop itself. A policy unrelated to extensions, or ExtensionInstallSources empty + BlockExternalExtensions + the Web Store's
  addresses blocked, leaves it running.
- **And the leg cannot lose the start-up race** (2026-11-29): an unpacked `--load-extension` is registered while Chromium is
  already committing its first page, so on a busy runner that page can miss the content script -- it did once, and the leg
  reported 10 of 11. The page now reloads itself (up to 60 times, 0.4 s apart) until the script answers or the case's
  deadline passes, and a case records **whether the page loaded at all** and **whether the script ever ran** (1 or 0, not a
  count): the same finding as before, with nothing weakened -- a policy that stops Chromium's start still loads no page,
  and a policy that served the page without the extension still fails.
- **Also:** Chromium's managed policy is one folder for the whole computer (/etc/chromium/policies/managed), read by every Chromium
  Rudolf OS starts (the desktop's, Oracle's own, Tor windows', the browser window), so the Chromium window opened from Oracle needs
  its own policy folder (a mount namespace of its own, by rudolfd, before it becomes the account's user).
- **The ways on, for the owner to choose** (nothing of step 2 changed in Rudolf OS yet):
  - **1. The desktop's own extensions packaged and force-installed** (Ruffle and the web frames extension as signed CRX files,
    ExtensionInstallForcelist from a local update address served by rudolfd), and **every other extension blocked by policy**
    (ExtensionSettings "*": blocked) on the desktop's Chromium: the owner's rule enforced by Chromium itself. Needs **a new signing key
    for those CRX files** (their IDs come from it): made offline by the owner and kept as a "release" environment secret, as the
    others; Claude never handles it.
  - **2. No new key:** keep `--load-extension`, and on the desktop's Chromium block every way an extension could arrive
    (ExtensionInstallSources empty, BlockExternalExtensions, the Chrome Web Store's addresses blocked, no extensions page in the
    kiosk) plus a check at each start (rudolfd reads the desktop profile's extensions and removes any that is not Rudolf's own,
    with a note in the health log). Weaker than 1: enforced by Rudolf OS around Chromium, not by Chromium's own "blocked" rule.
  - **3.** Ruffle and the web frames extension out of the desktop's Chromium (Flash content in Oracle's tabs on the Chromium
    desktop lost), and the strict policy: not recommended.
  Recommended: **1** (Chromium itself refuses every other extension; the key is the owner's, offline, like the others).
- The Chromium window opened from Oracle (its own policy folder, the account's own profile, the vetted list) and the reminder
  with about:safety follow the choice; about:safety's text (oracle-safety-page) is made true of it then.

#### The owner's choice (2026-11-28): the desktop's own extensions packaged, and the plan's vetted list
- **Chosen: way 1** -- Ruffle and the web frames extension as **signed CRX files, force-installed**
  (`ExtensionInstallForcelist` from a local update address rudolfd serves), and **every other extension refused by Chromium
  itself** (`ExtensionSettings` `"*"`: blocked) on the desktop's Chromium -- with `--load-extension` dropped for them, which is
  what makes way 1 work at all: `oraextpol63_t.sh` measured that a blocking policy refuses every `--load-extension` extension,
  its own ID allowed or not. **And the vetted list as the plan has it**: Bitwarden, 1Password, KeePassXC-Browser, Proton Pass,
  uBlock Origin Lite, Privacy Badger, Dark Reader, **with KeePassXC-Browser's native messaging to KeePassXC from Flathub**.
- **The owner's, and only theirs:** **one new signing key per extension -- two** (RSA, since a CRX3 is signed with RSA: `CRX_KEY_RUFFLE`,
  `CRX_KEY_FRAMES`), made offline and kept in the "release" environment's secrets. **One key an extension, not one key the two**: the
  extension's ID *is* the key's (the first 16 bytes of SHA-256 of its public half), so two extensions packed with one key would claim one
  ID and Chromium would take them for the same extension -- `mkcrx63_t.sh` shows it. The IDs come from the keys, so they must never be
  lost or replaced casually. No session handles them; their public halves are the only thing that lands in the build.
- **Then, in this order, each its own PR:** 1. the CRX packing of the two extensions with that key, and the local update
  address rudolfd serves (one directory, an update manifest, nothing else); 2. the desktop Chromium's policy: the two forced,
  `"*"` blocked, `--load-extension` gone from the desktop's start; 3. the Chromium window opened from Oracle: its own policy
  folder (a mount namespace of its own, started by rudolfd before it becomes the account's user), the account's own profile,
  the vetted list signed by the release key (a forged one refused), `runtime_blocked_hosts` for localhost, 127.0.0.1, [::1]
  and Rudolf OS's own pages, native messaging for KeePassXC only, per account, Guest none, no Tor; 4. the reminder at every
  way of trying it in the desktop's Chromium (`☰ › Extensions`, an extension's Web Store page, Settings › Oracle ›
  Extensions), with "Open in a Chromium window" and "Learn more" → `about:safety#extensions-desktop` (**now landed**, above);
  5. Settings › Oracle › Extensions: the list, add and remove, each one's permissions in plain words, memory, the
  administrator's switch; 6. the page's entry rewritten to the rule as built (its last two sentences, which say the window is
  not built yet). **Its tests** as the plan sets them out: a stand-in extension cannot be installed or run in the desktop's
  Chromium and each way of trying shows the reminder; in the window, an extension that tries 127.0.0.1, rudolfd's port and
  the desktop page is refused; a Tor window offers no Chromium window; a forged vetted list refused; Bitwarden's and uBlock
  Origin Lite's real extensions install from the policy and work on the runner.

#### Step 1 built (2026-11-28): the packer, and the address's contract
- **`iso/systools/mkcrx.py`** -- nothing else in Rudolf OS made a CRX, and Chromium will not install one it cannot verify. `key` (a
  throw-away for tests), `id`, `pack` (the folder as a CRX3: `Cr24`, version 3, the header, the ZIP; the RSA signature with
  `openssl dgst` over `"CRX3 SignedData\0"` + the header's length + `SignedData` + the ZIP, which is exactly what
  `crx_verifier.cc` checks; the ID from the key's public half, a-p; a deterministic ZIP so the same tree packs to the same bytes)
  and `update` (`update.xml` in Omaha's form, each extension's `appid`, `codebase` and version, plus the
  `ExtensionInstallForcelist` entry to paste into the policy).
- **`iso/qt/host/mkcrx63_t.sh` 19/19 here**: a key and its ID (a-p, 32 letters); a stand-in packed; the CRX3 header read back;
  the ID inside is the key's; the signature verifies with openssl; the archive holds the extension's own files; the same tree
  twice is the same bytes; one changed byte in the archive is refused; Ruffle for Oracle and the web frames extension pack as
  they are (1.0, 1.1) with their own keys and IDs; `update.xml` names both and prints the forcelist lines; another key on the
  same extension is another extension; a file that is not CRX3 is refused with a reason.
- **The address's contract, pinned** -- what rudolfd must serve, and nothing else: `<dir>/update.xml` and `<dir>/<name>.crx`,
  over http on loopback. `iso/qt/native/oracrx63_t.sh` puts the policy of each form through a real Chromium (Chromium for
  Testing and the snap, on CI: a writable policy folder is needed) -- the intended one (`ExtensionSettings` `"*"` blocked, ours
  `force_installed` with the address's `update_url`, `ExtensionInstallSources` for it), the plain forcelist, and the ones that
  must install nothing (no policy, another ID, only `"*"` blocked) -- and watches for the update request, the CRX fetch and the
  extension's own script running.
- **What CI found (2026-11-28, Chromium for Testing 153)**: **Chromium installs our CRX3 from `http://127.0.0.1:8731`-style
  loopback http** -- it asks for `update.xml`, fetches the CRX, installs it and the extension's script runs -- under the
  plain forcelist, under `ExtensionSettings` `force_installed`, **and with no `ExtensionInstallSources` at all** (so the desktop's
  policy needs none; it stays in the test as the form to fall back on). A forcelist entry naming another ID **does** fetch
  `update.xml` and then refuses the CRX (its ID is the key's), and with no policy, or only `"*"` blocked, nothing is fetched
  and nothing runs. So the address rudolfd must serve is plain http on loopback, two files, and the desktop's Chromium can keep
  its two extensions while refusing every other -- the design holds.
- **Still to come:** step 2's policy in the desktop's start. The listener that serves those files is this branch's next commit
  (PR #771): a second loopback port in rudolfd with no token, which Chromium can use and the API cannot.
- **The page's extensions entry reworded** (same day, the owner's instruction): it no longer claims the refusal as something the
  build does -- "Rudolf OS is finishing a rule for this version ... every extension it is given **will** be refused ... a reminder
  **will** say why" -- and `orasafe63_t.js` now checks the tense as well as the words: **10/10** here.

#### Step 2 built (2026-11-28, session): the desktop's Chromium's policy -- the two forced, every other extension refused
- **What it does.** `iso/systools/mkcrx-ext.sh` packs Ruffle for Oracle and the web frames extension with the owner's two keys and
  writes, beside them, the update address's `update.xml` and **the policies Chromium reads**: `ExtensionSettings` with
  `"*": blocked` (Chromium itself refuses every extension not named there) and the named ones `force_installed` from
  `http://127.0.0.1:8731/ext/update.xml`, the address rudolfd serves (step 1). Two files, because the machine's folder is read by
  every Chromium on the computer: `policy-ruffle.json` names Ruffle only and is copied into `/etc/chromium/policies/managed` at
  every start, and `policy.json` names both and is the desktop page's own folder (the correction below). The session calls
  `iso/sys/root/usr/lib/rudolf/extpolicy` before anything Chromium is started and then **passes no `--load-extension` at all** --
  not to the desktop's start, not to Oracle's window, not to the Tor windows' -- because the policy's own refusal stops any
  Chromium given one (the measurement above). The generation is in the packer, not on the device, so the ids in the policy are
  the keys' and its address is `update.xml`'s, and neither can drift by hand.
- **Ruffle only, for everything but the desktop page** (the 1.5.x decision kept, and now the Tor windows' too): the machine's
  `policy-ruffle.json` names Ruffle and no other extension, so the shell (whose Oracle tabs are real pages), Oracle's own window,
  the Tor windows of both desktops and a Chromium started from a terminal get one extension and no other. `policy.json`, with the
  web frames extension added, is the desktop page's alone -- the only window whose frames need it to load sites at all.
  **What decides that is the extension's own metadata, never its file name** -- the release step packs the web frames extension
  with `--shell-excluded`, which writes `"shell": "excluded"` beside its id and version -- so renaming `frames.crx` to anything
  else changes neither policy, and a metadata file that does not say what the shell does **stops the build** instead of being
  guessed either way.
- **Corrected the same day** (the owner's question: could Oracle's Tor routing be combined with the extension system?): the
  machine's policy folder is read by **every** Chromium, so the policy as first written would have installed the web frames
  extension into Oracle's own window and into the Tor windows of both desktops as well -- real pages, behind `--proxy-server`,
  carrying an extension that removes sites' frame protections and watches for sign-in pages. It does not: the machine's policy is
  `policy-ruffle.json`, and the desktop page's Chromium reads `policy.json` from a folder of its own
  (`/run/rudolf/extdesk`, made at every start from the machine's folder with the frames extension put back), which the session
  mounts over the machine's with `iso/sys/root/usr/lib/rudolf/extns` in a **mount namespace of that one start's own** -- the
  session is root, the mount is made before `su` becomes the desktop's user, and it is gone with that start. Nothing else moves:
  with the shell, or without the owner's keys, nothing is mounted. Tor and the extension system stay apart, as this plan asked.
- **The start fails safe** (the owner's instruction, 2026-11-29): the session asks `extns --probe` **before** the policy goes
  in -- a mount namespace with a bind mount of the machine's folder over itself, which needs exactly what the real start needs
  and touches nothing. If the probe fails (no namespace, no mount), `extpolicy off` takes both policies away and the page is
  started with its two `--load-extension` copies, as before 1.6.3; the same if the desktop page's own folder cannot be made.
  The page is therefore never left with Ruffle alone, which would be a page whose frames no longer load -- the one way the
  correction above could have broken it.
- **The update address's child holds nothing** (the owner's instruction, same day): after accept it drops to `nobody`
  (`setuid`/`setgid`/`setgroups`, and serves nothing at all if it cannot drop), closes every descriptor the daemon has but the
  connection, and no more than eight are alive at once (`ext_kids`, freed as they are reaped), so a local program cannot make
  the daemon fork without limit from loopback. The three files are world-readable, so nothing is lost by the drop, and a fault
  in the request reading is now an unprivileged process with one socket instead of the system service. Checks:
  `iso/qt/host/crxaddr63_t.sh` 13-18, whose 12th still compiles rudolfd whole.
- **Nothing can be installed until the owner's two keys are made** (`CRX_KEY_RUFFLE`, `CRX_KEY_FRAMES`), and the build and the
  device each say so in one sentence when they find them missing: the release step packs nothing, writes nothing and does not
  fail; `extpolicy` removes any older policy, names both keys, and the desktop keeps the two unpacked copies -- the 1.6.2
  behaviour, unchanged. A key is never read, printed or written by anything but that one step, and only its public half reaches
  the image (the extension ids).
- **The owner's steps, written (2026-11-29, session; the owner: "begin work on ... the extensions"):** everything of steps 1
  and 2 is in `main`, and the one thing left is the two keys, which only the owner makes. `docs/secure-boot.md`, "The
  extensions' two keys", has the steps: two `openssl genrsa 2048` keys offline, kept beside the release key's backup, added
  as the `release` environment's secrets, then **Extension keys check** (`crxkeys-check.yml`, by hand on `main`), which says
  whether each is there and sound and that they differ, and prints the two IDs (public; recorded once known). It prints,
  writes and uploads no key. Steps 3 to 6 (the Chromium window from Oracle, the reminder's last places, Settings ›
  Oracle › Extensions, the page's entry) follow once the keys exist and a release has carried the policy.
- **Where they land.** The base layer is built by `systools/ci_release.sh`, whose base branch copies the whole tree over the
  previous layer (`cp -a sys/root/.`), and `systools/base-remove.txt` takes nothing under `usr/lib/rudolf/ext` back out; the
  base layer's own hash covers every file under `sys/root`, so the CRXs and the policy change it and the layer is rebuilt
  rather than skipped as unchanged. `extpol63_t.sh` proves the travel and not just the intention: it copies `sys/root` aside,
  runs the release step into the copy, does that same `cp -a` on it, and reads the policy back out of the layer's own tree into
  the managed folder. **What cannot be checked without the keys** is the last metre -- an actual release producing an image, and
  a booted machine installing from it: with no `CRX_KEY_RUFFLE`/`CRX_KEY_FRAMES` the release step writes nothing, so there is
  nothing in a built image to look for. That stays on the owner's list, not claimed here.
- **The checks** (`iso/qt/host/extpol63_t.sh`): **29/29 here** (plus the Chromium and namespace halves on CI) -- both CRXs and
  their metadata written with two throw-away keys, `update.xml` naming each under 127.0.0.1:8731, `policy.json` blocking `"*"`
  and forcing exactly the two from the same address, `policy-ruffle.json` naming Ruffle only, `extpolicy` copying the machine's
  byte for byte and building the desktop page's folder (the machine's other policies -- downloads, the shell -- kept, the frames
  extension added), leaving them alone the second time, **no frames id in the machine's folder at all**, taking both away when
  there are no CRXs and naming both keys, refusing an argument it does not take, and the session's three starts carrying a flag
  the policy empties and no `--load-extension` of their own, with the desktop page's start alone carrying the namespace and the
  shell's not; and the release step with no keys writing nothing and succeeding. Since the review: **a renamed CRX cannot move an extension in or out of the
  shell's policy** (the metadata decides), **a CRX whose metadata does not say is refused**, and **the base layer's tree carries
  what the release wrote** (that same copy, simulated). **The Chromium half is 24/24 on CI, on both of the releases' browsers**
  (Chromium for Testing 153 and the snap's 158.0.8127.36): with the generated policy Chromium asked the address for `update.xml`
  once, fetched both CRXs, and **both extensions ran** in the page; it asked for nothing else there; and a stand-in passed with
  `--load-extension` was refused -- not installed, not run, and its page never even loaded. Three things CI taught, all fixed
  before this: Chromium as root needs `--no-sandbox` (it was launched without it and exited at once), the snap has a `/tmp` of
  its own so its profile and unpacked extension must live under `$HOME`, and it reads `/etc/chromium-browser/policies/managed`
  while the device symlinks that to `/etc/chromium/policies`. **For the correction**, two more: a Chromium given the machine's
  policy alone installs Ruffle, runs it, and **never asks the address for the frames CRX at all** -- the desktop's second
  extension cannot reach a window that is not the desktop page's -- and `extns` is run **for real**, as root, on the runner's own
  kernel: inside its namespace the folder names both extensions, outside it the machine's names only Ruffle, and the machine's
  file is unchanged after the mount (as root; skipped where the test has no root).
- **What it does not prove:** that a booted image with a real rudolfd on 8731 installs them (the owner's keys, and a boot), and
  that a real profile comes up with the policy in place -- the session's part is checked as written, not run. Both are in the PR
  as limits, not claims.

#### Status (2026-11-28, session): about:safety comes into 1.6.3, its words true of the build
- **Merged with `main` and in its own PR:** what was built on `oracle-safety-page` -- `desktop/orasafe63.js` (nine entries),
  `desktop/base_v24.html` ("Safety" in Oracle's default bookmarks, and added once to bookmarks kept from before, just before
  About; `about:safety#ENTRY` scrolls to that entry and highlights it, which is where the extensions reminder's "Learn more"
  goes), `iso/qt/shell2/orasafe63_t.js` and `oracle-safety-check.yml`. **9/9 here** (Playwright's Chromium 153); the workflow
  runs it with `oracleart60_t.js` and `oracle58_t.js`.
- **Its text is made true of the build, as this step asked.** The extensions entry no longer says `Settings › Oracle ›
  Extensions` exists (step 2 is not built) and no longer claims Chromium already refuses every extension: it says the desktop
  loads none of yours there, that the rule 1.6.3 finishes has Chromium itself refuse every extension it is given, and that
  extensions will run only in a **Chromium window opened from Oracle** -- ending "Until that window is built, no extension of
  yours runs in Oracle at all." **Those two sentences change with step 2's mechanism, once the owner chooses one of the three
  below**, so the page never promises a rule the build does not have.

#### Status (2026-11-28, session): step 2's first piece in rudolfd -- the extensions' update address
- **What it is:** Chromium's force-install fetches a manifest and then a CRX file from an http address, and sends no token
  (it cannot), so it can never use rudolfd's API port. `rudolfd.c` now has a **second listener, `127.0.0.1:8731`, loopback
  only and unauthenticated by necessity**, whose whole vocabulary is `GET /ext/update.xml`, `GET /ext/ruffle.crx` and
  `GET /ext/frames.crx` -- three exact names in `/usr/lib/rudolf/ext` (the first three bytes of a request decide by exact
  string, so no `../`, no other file, no listing, no query, no other method), each read whole with `O_NOFOLLOW` and sent with
  its own content type. Everything else is one and the same `404 not here`. It writes nothing, starts nothing, runs nothing
  as root, and never dispatches to the API. If the port cannot be bound the desktop still starts; the extensions then simply
  are not installed. **What is deliberately not here:** the policy that points the desktop's Chromium at it, and the two
  CRX files themselves -- the first is step 2's next piece, the second is `mkcrx.py`, now in `main` (PR #770; the two keys it signs with are still the owner's to make).
- **Its check:** `iso/qt/host/crxaddr63_t.sh` -- **12/12 here, 14/14 on CI** (the route compiled against twenty-two other
  requests needs `gcc`, so CI runs that and the full `rudolfd.c` build: `crxaddr-check.yml`), plus the static facts that
  matter: loopback
  only on a port of its own, no writes, no root calls, no `api()` reachable from it, the file served is the route's answer
  and never the request's text, and **exactly two answers** -- a file, or the same 404 "not here" (a malformed request, an
  unknown method, a body, a missing file: one sentence), so nothing about a prober's guess can be learned from the reply.
  A review pass found and fixed three things: a request carrying a body was answered instead of refused, a `read()` cut
  short by a signal turned a good file into a 404, and a malformed head got no reply at all. **Not proved: a running rudolfd on its port** -- that needs root and a booted OS; the route's
  decisions are compiled and run, the port itself is exercised by step 2's Chromium policy when that lands, and by
  `oracrx63_t.sh`, which already proves a real Chromium installs a CRX3 from exactly such an address.

## Steps 3 to 6 built (2026-11-30, session; the owner: "Start work on all parts of item 1"): the Chromium window opened from Oracle
- **Step 3, the window** (`iso/sys/rudolfd-extwin.inc`; `POST oracle/extwin?acct=ID&url=U[&private=1]`, through the drives
  helper's `ext-window` while rudolfd's root work is the helpers', `drives-home` running rudolfd's own `exw_open`): a Chromium
  of the account's own (`--class=RudolfExt`), only for the account signed in now (its session, stricter than `acct_mine`), never
  Guest, never beside another account's window, never an `.onion` address. Its profile is in the account's encrypted Oracle
  folder (`/persist/oracle/ID/extwin`, the home folder's key, checked as `inpage` is) when the account keeps its websites
  encrypted, else its own clear folder (`~rudolf/.config/rudolf-extwin/ID`); it is closed at sign-out before the key is taken out
  (`home_lock`). Its policy folder (`RUN/extwin-pol`, root's, made again at each opening: the machine's other policies, and its
  own `rudolf-ext.json`) is bound read-only over `/etc/chromium/policies/managed` in a mount namespace of that start's own, as
  `extns` does for the desktop page; Chromium then runs as the desktop's user, in its memory group. The policy:
  `ExtensionSettings` `"*"` blocked (allowed with the administrator's switch), the vetted list allowed, Ruffle forced when its
  CRX is built, `runtime_blocked_hosts` localhost, `*.localhost`, 127.0.0.1, [::1] and 0.0.0.0 on every one;
  `ExtensionAllowedTypes` extension, `BlockExternalExtensions`, developer mode off; native messaging blocked but
  `org.keepassxc.keepassxc_browser` when KeePassXC is installed from Flathub (its manifest in the profile, pointing at
  `/usr/lib/rudolf/keepassxc-proxy`: Flathub's own proxy). A private Oracle window opens it `--incognito`.
- **The vetted list** (`/usr/share/rudolf/ext-vetted.txt`): Bitwarden, 1Password, KeePassXC-Browser, Proton Pass, uBlock Origin
  Lite, Privacy Badger, Dark Reader, each its Web Store id, kind, memory while running and what it can do in plain words. **A
  change from the plan, for the owner:** it is not a separate file signed by the release key; it is in the base layer, which the
  start-up checks block by block against the release list the release key signs, and rudolfd reads it from there only, so a
  forged list (on the drive, anywhere else) is never read. A list that can change between releases would need a signing step
  of its own in the release workflow; this one changes with a release.
- **Step 4, the reminder** (`desktop/extwin63.js`): Oracle's ☰ › Chrome Web Store extensions…, and an extension's page on the Chrome Web Store
  opened in an Oracle tab: "Extensions only run in a Chromium window opened from Oracle…", with Open in a Chromium window and
  Learn more (about:safety#extensions-desktop). ☰ › Open in a Chromium window (incognito from a private window; not in a Tor
  window or for Guest). On Lite it takes the place of "Open in Chromium" (the sites WebKit cannot play still open in the browser
  window by themselves).
- **Step 5, Settings › Oracle › Extensions** on both engines (`extwin63.js`, `iso/sys/apps/settings_web.c`; `GET oracle/ext`):
  the list (Get: its Web Store page in the window; Manage: Chromium's page of it there, when installed), the administrator's
  switch "Allow any extension from the Chrome Web Store" (`POST oracle/ext?any=`, an administrator's name and password, in
  System health), Open a Chromium window.
- **Step 6:** about:safety's entry rewritten to the window as built (and an entry taller than the window now scrolls to its
  heading).
- **Checks:** `iso/qt/host/extwin163_t.sh` 25/25 (rudolfd's own code), `iso/qt/shell2/extwin63_t.js` 12/12 (the page),
  `orasafe63_t.js` 10/10, `oracle58_t.js` 14/14 (Lite's menu), `orafind61_t.js`, `oraclosed61_t.js`, `orapw63_t.js`,
  `orareader61_t.js`, `oraacct60_t.js` as before; `oracle-extwin-check.yml` (with rudolfd, the drives helpers and native
  Settings built).
- **Not proved here** (the owner's, on the Dell): the window on a booted system (the mount, the profile, the policy read by
  Chromium: `chrome://policy`), Bitwarden or the owner's manager filling a sign-in, uBlock Origin Lite on a busy site, a Tor
  window without it, sign-out closing it.

- **The owner, 2026-12-02:** the vetted list of Oracle's Chromium extensions stays in the signed base layer, changed only with a
  release (not a separately signed list).

### Part 8. Fixes from the owner's use (the owner, 2026-11-24 22:51 CST)
"Some items to add to 1.6.3:" each fixed with a test that fails before the fix, the same on Native, Chromium and Lite
unless the item is Native's own (then Native is made to match Chromium, never the other way: the owner's rule).
1. **Paint doesn't ask to save.** "Paint app does not prompt user to save after unsaved changes are made to images."
   Closing Paint's window, opening another picture or New with unsaved changes asks "Save changes to NAME?" (Save, Don't
   save, Cancel), as Notepad and WordPro do; signing out or shutting down with Paint changed lists it like the other
   apps' unsaved work.
   - **Status (2026-11-28, session): the check made to match #708's Save dialog.** The red `paintsave163_t.js` was
     measured: it looked for a window titled "Save As" and for the file at `C:\PAINT163.PNG`, and #708 had deliberately
     replaced that name box with the shared file dialog (`filedlg59.js`, "Save picture", in the account's Pictures) -- its
     own check, `paintsavedlg63_t.js`, drives that one and passes. Reproduced both ways on the page: choosing Save in the
     question opens the dialog, filling the name writes the picture in Pictures, and the window closes. The check now drives
     that dialog and looks for the file where it is written; all ten Chromium steps pass again (the four that were red were
     the cascade of the one modal left open).
   - **Status (2026-11-25, scheduled task): asked at close and New** (PR "Paint asks to save"). Paint now knows when its
     picture changed (a stroke, a shape, a fill, Undo, Redo, Resize) since it was opened, saved or started: its window's ✕
     (and the taskbar's Close, the native frame's ✕) and New ask "Save changes to NAME?" (Save: the name asked when it has
     none, then the file written and the window closed; Don't save; Cancel or Esc); New starts an untitled picture (it kept
     the old file's name, so Save wrote the blank picture over it). Opening another picture opens a window of its own, as
     before, so nothing is lost there. **Test:** `iso/qt/native/paintsave163_t.js` (paintsave163-check.yml): Chromium mode
     11, Native 5; **before 2/8 (the rest could not run: the window had closed), after 16/16.** **Not done, a step of its
     own:** signing out or shutting down lists no app's unsaved work today, on either engine (Notepad's and WordPro's
     neither: Chromium mode saves the session, Native closes the windows at once, rudolf-native `power("logout")`); Paint
     now says what it has unsaved (`W.unsaved()`) for that list when it is built.
2. **Native's transitions are rough.** "Transitions on Native are rough/blocky." Native's window animations (open, close,
   minimize, restore, maximize, the Start menu, menus, pop-ups, LitePoint) drawn smoothly as Chromium's: measured frame
   by frame against Chromium mode (frames dropped, steps visible, the animation's length), on the Vivobook's integrated
   graphics as well as without acceleration; the soft-drawing mode kept for weak machines.
   - **Status (2026-11-25, scheduled task): fixed what was measured** (PR "Native's transitions drawn as Chromium's"). Recorded
     frame by frame (`iso/qt/native/trans163_t.js`: ffmpeg x11grab at 60 frames a second, Notepad opened from its pin,
     minimized and restored, Chromium mode and Native under Xvfb, the soft drawing). Found: **GDK sets no X shape on a window
     it did not make**, as the frames are (frame_shape's gdk_window_shape_combine_region did nothing; xwininfo -shape: "No
     window shape defined"), so no transition showed part of a window: an opening window appeared whole in one frame (72 % of
     its box changing at once) with the light drawn around it, and minimizing and restoring made it vanish and appear whole.
     Now X's SHAPE request itself (XShapeCombineRectangles from the libXext GTK has loaded, as libXcomposite is taken) during
     a transition; an app's window opening, and a window restored from its taskbar button, is given its first moment before
     it is shown; its shadow (drawn on the desktop) waits until it is whole, as the page's clip-path cuts its box-shadow. Each
     transition's frames are counted by the shell (state "lpstat", RUDOLF_LP_LOG=1 in the log). At rest the frame stays whole
     as it was: X's shape would round its corners but also cut the corners' resize grips (native59_t.sh's corner drag), so the
     rounded corners are a step of their own (the grips as windows of their own). A window opening is not there to click
     until its transition has shown it, as with the page's clip-path (native59_t.sh waits for it). **Before 2/5, after 5/5:**
     opening's biggest single-frame change 0.72 → 0.37-0.42 of the box (Chromium mode 0.32-0.66 under Xvfb), minimizing
     0.72 → 0.40-0.52, restoring 0.72 → 0.44-0.46; 13-15 frames each 240 ms transition, no gap over 50 ms; titlebeh_t.js
     16/16; native59_t.sh as main's (its 67 and 68 fail now and then on main too). **Not measured here:** the Vivobook's
     graphics (with acceleration), the start menu's and menus' transitions (their windows draw their own clip, unchanged),
     and the light's own drawing (the lines and points are small windows without see-through, there being no compositor):
     the owner's checklist.
3. **Xbox Cloud Gaming and GeForce NOW don't respond.** "Xbox gaming and GeForce apps do not respond when clicked."
   (desktop/game51.js: each opens in Oracle.) Clicking either in the Start menu, the Games tab, a pin or the desktop
   opens it, on every desktop engine (Lite: in Chromium if WebKit can't play them, said plainly); a test for each place.
   - **Status (2026-11-25, scheduled task): fixed** (PR "Xbox Cloud Gaming and GeForce NOW open from the Start menu"). The
     cause: in Chromium mode the Start menu's rows call the menu's own table of actions (base_v24.html `A`), which had
     neither game (nor the Library's games of games58.js), so a click there threw "A[a] is not a function" and did
     nothing; the pins, the desktop icons, the Games tab and the right-click Open went through `launch` and worked. A row
     without an action of its own now opens through `launch`, as its pin does. With Lite, WebKitGTK has no WebRTC, which
     both streams need: they open in Chromium's window (rudolfd's web/open, as the call sites, oracle58.js), with a
     notification saying so. **Test:** `iso/qt/native/cloudgames163_t.js` (cloudgames163-check.yml): Chromium mode 10
     places (the Start menu, its right-click Open, the Games tab, a pin, a desktop icon, for each game) and the Library
     games' rows, Lite 2, Native 6 (the Start menu, a pin, a desktop icon: Oracle's window at the game's address);
     **15/19 before, 24/24 after**. Native opened both from every place already in the test (Oracle's WebKit window);
     on the Vivobook Native's Oracle is Rudolf's Chromium: the owner's checklist.
4. **Desktop icons are slow on Native.** "Desktop icon removal/changes still take several minutes on Native." A desktop
   icon removed, renamed, added or changed shows within a second on Native, as on Chromium; find what Native waits for
   (a poll, a watch, the hidden page's sync) and measure before and after.
   - **Status (2026-11-25, scheduled task): fixed** (PR "Desktop icons at once on Native"). Measured with
     `iso/qt/native/deskicons163_t.js` (nine changes, each timed from the action to the shell drawing it). With the test's
     files in the browser's storage everything showed in 0.05-0.5 s; the owner's minutes came from two things the owner has
     and the test did not:
     1. **An account whose files are on the disk** (home56.js; the test's stand-in rudolfd now keeps such homes:
        same_rd.py `home/*`, DIR/diskhome). A page told that another saved (oneapp59.js oaFsReload) took the account's files
        from the browser's storage, which holds only its copy from before the move to the disk: every window showed the
        old desktop files, and the desktop's icons it gave took the others' new ones away until a window looked at the disk
        again (15 s on, if shown). Now such a page reads the disk again; one told while still signing in reads it once
        signed in (deskquick63.js).
     2. **A busy computer**: the shell drew the icons only from the whole catalogue (every app's picture drawn again, the
        start menu, the statue, the sounds), which the Vivobook's hidden page gave 192 s late while Steam started
        (rudolf-native.c's note of 2026-11-22), and the hidden page's next action waited for it (its "done" came after the
        catalogue). Now a page gives the shell the desktop's icons at once (op "desk", desk_quick: their names, kinds,
        pictures' keys, places, size, and when they were read, "dt"), the catalogue follows with the same "dt" and is drawn
        over them only when as new; the hidden page's actions are done once the icons are given.
     **Test:** the account on the disk and each picture 500 ms late (about 20 s a catalogue): **before 3/12, changes 3.5 to
     37 s; after 12/12, 0.02 to 0.9 s**; as before (files in the browser's storage) 11/11 both; appsbeh_t.js 27/27.
     **Follow-up (PR "Desktop icons: done before the icons"):** with the icons given before the hidden page's "done", the
     shell's Rename dialog was still open for a moment after a file's new icon showed, and a click meant for the desktop or the
     taskbar then was taken by the dialog (native59_t.sh's 62, 65-68 failed now and then: a pin clicked opened nothing). The
     icons are now given just after "done". native59_t.sh 79/79 three times (main: 62, 67, 68 failing in each of three).
5. **Make a stick refined, moved to Backup.** "'Make a stick' needs further refinement and to be moved from
   update/recovery to backup settings." Settings › Backup gains "Make a stick" (Update and recovery keeps a link to it
   while people learn the new place; Search in Settings finds it there); refined: the stick's size and model shown, the
   full image or boot files only explained in plain words, a stick too small refused before anything is written, the
   progress and the time left, a check of what was written, the stick safe to remove at the end; the native Settings'
   pages carry it in its new place.
   - **Changed back, 2026-11-29 (the owner: "the function's presence in backup settings is redundant and should just be
     combined with its section that already exists in update and recovery settings"):** Make a Rudolf OS USB stick is in
     Update and recovery alone, after Install and before Recovery (stick30.js `stkSection(c,'make')`; native
     `stick_sec_upd`); Storage and backup keeps Back up to a USB stick, whose line links to it; Security's "Make a USB
     stick…" opens it there. stick163_t.js 10/10, stick_t.js 23/23 (both now open Update and recovery); the native test's S7
     opens Update and recovery.
   - **Status (2026-11-25, scheduled task): done for the page's Settings** (PR "Make a stick in Backup"; Chromium mode and
     Lite, desktop/stick30.js). Found: on the page it was at the end of Storage and backup, after "Keep files on this drive",
     its words about the rescue stick and Recovery mode being why it read as Update and recovery's. Now in Backup's part,
     after "Back up to a USB stick"; Update and recovery has a line "Make a Rudolf OS USB stick (a rescue stick) is now in
     Storage and backup › Backup" that opens it there; Search in Settings finds it in Storage and backup
     (settings-index.json written again). Refined: each stick with its name, model and size (as before); what each choice
     puts on it in plain words (this Rudolf OS, the update address's, a whole disc image, boot files only); a stick too
     small for the chosen image refused before anything is asked or written (its button off and why said; mkstick.sh still
     checks this Rudolf OS's own size before writing); a bar with the step (from mkstick.sh's and install.sh's lines) and
     the time left (estimated from the time so far); at the end "Checked: what is on the stick matches. It is safe to
     remove the stick now." **Test:** `iso/qt/shell2/stick163_t.js` (stick163-check.yml, rudolfd's answers given by the
     test): **3/10 before, 10/10 after.** Native Settings' pages (Part 3) carry it when their Storage page is made: a
     note left in Part 3's status. The bar moves by steps: install.sh's copy (step 1) says nothing until it is done, so
     the time left is rough during it.
6. **Native's desktop menu stays open.** "Desktop right-click menu does not disappear if clicked outside of while open on
   Native. Will only close after an option is selected." On Native, a right-click menu (the desktop's, the taskbar's,
   a window's) closes when clicking anywhere outside it, pressing Esc, or switching windows, as on Chromium.
   - **Status (2026-11-25, scheduled task): fixed** (PR "Native's menus close on a click outside"). The cause: the menu's
     grab (cm_open) leaves the desktop's own windows their presses (so a right-click elsewhere opens the next menu at once),
     and the desktop, the taskbar and the apps' pages are GTK's windows, their presses and keys coming by XInput 2: none of
     them reached the menu, which closed only on a press in another program's window. Now any press outside the menu (the
     desktop, the taskbar, a title bar, inside a window, another monitor) closes it first and then goes on, as the page's
     pointerdown; Esc and Tab close it wherever the keyboard's focus is; another window chosen (Alt+Tab, a window coming up)
     closes it, as the page's blur. **Test:** `iso/qt/native/cmclose163_t.js` (menus163-check.yml): 12 steps on Chromium
     mode's page and Native, **3/12 before, 12/12 after**; tbbeh_t.js and keybeh_t.js unchanged (tbbeh's step 9 fails
     before and after: Command Prompt's key, `terminal` and `prompt`, a test of its own). Found: on Chromium mode's page
     (Playwright, one window) the menu stays open over the page's own Alt+Tab; Native closes it, the owner's words.
7. **Mute notifications** (the owner, 2026-11-26 05:25 CST): "Add a function to mute/unmute desktop notifications. The
   mute/unmute checkbox can be in the expanding menu for the notification button on the taskbar." Asked what it should do
   beside Do not disturb, the owner chose "Mute everything": a **Mute** checkbox in the notification centre's heading, left
   of Do not disturb. While on: no pop-up and no sound for any notification, an error's included; each is still kept in
   the centre and counted on the 🔔, which shows 🔕. Kept with the account's settings (`S.nmute`, bd95set) like Do not
   disturb. Native draws the same box and holds back its own pop-ups too (rudolf-native.c nc_check, toast_addf). Tested
   by qsbeh_t.js on both engines (on, off, kept; no pop-up while on). Native Settings' Notifications page (Part 3) may
   add the same switch when it is next changed.
8. **The setup wizard in the chosen language** (the owner, 2026-11-26, from FreeBuff's user test of a fresh install):
   choosing Español on the wizard's first page left steps 2-5 in English. Its 23 sentences are now rows of I18N_ROWS
   (FreeBuff's translations; the Portuguese made Brazilian like the rest, Settings' and Accessibility's names as the
   desktop's own); "Step n of m", Back/Next/Finish and the dialog's name come from T_; a red error goes once corrected.
   The password minimum stays 4 (the owner: "Keep 4 for now"). Test: oobe63_t.js. FreeBuff's other findings (the
   Terminal's HELP, the sign-in date's language, "Guest", Spanish desktop labels running together, windows opening in one
   place, Emu's first prompt) are not in it yet.
9. **The Command Prompt's HELP** (the owner, 2026-11-26, FreeBuff's text): HELP = a short list in groups with examples,
   HELP ALL = every command, HELP <name> = one explained (desktop/termhelp63.js); RPK's extra "packages: rpk help" line
   gone. Checked against what the commands do: EXPLORER opens the file manager (not "in this folder"); `CD \` did not go
   to the top (resolve() now treats a leading \ as C:\); EDIT of a missing file showed "cannot be opened" (it now makes
   the empty file where the account may write, then opens it). Test: termhelp63_t.js.
10. **FreeBuff's second round** (2026-11-26, the owner's screenshots), **done:** Paint's Save
   asked "relative to C:" with no folder picker or Cancel and saved to C:\; now the Save dialog Notepad has, in Pictures,
   with Cancel (paint-savedlg, paintsavedlg63_t.js). The ☰ menu's power button shut down at once with no menu, and closeAll()
   closed windows whatever they answered, so unsaved work was lost: now Shut down, Restart and Sign out close windows as
   their ✕ does and stop on Keep open; ⏻ Power gives the choice in the browser edition; the Shut down dialog has Sign out
   (power-menu, power63.js, power63_t.js). New text document's naming box said "Rename": now "Name your new file"
   / folder and Create, .TXT given when left out, the same on Native (newfile-name, newfile63_t.js, native59_t.sh 61-62);
   not opened by itself once named, as on Windows. **Not done yet:** Guest keeps nothing and
   says so only in Settings (a line at sign-in and a notice on the first save); double-clicking a picture opens Paint, not a viewer; a wrong user name
   once gave no message at sign-in (unconfirmed); a battery shown on a computer without one (browser edition).
11. **The Command Prompt and the Linux terminal, one Terminal** (the owner, 2026-11-28: "the way in which the application
   is supposed to allow the user to switch between Linux terminal and the C++ command prompt is broken"), **done:** the
   1.5.6 design (one app, each shell a tab, ＋ opens either) was lost in two places. **A window kept its first answer:**
   `termUI`'s newTab began `if(!ui.linux)return add('cmd')`, and `ui.linux` was set once, when the window opened (or by
   `termCheckLinux`), never again — so one failed `debian/status` (at sign-in the encrypted folder may not be open yet, or
   rudolfd busy) locked the window to the Command Prompt for its whole life: ＋ gave another Command Prompt tab, nothing
   was said, and there was no route to Linux or to Debian's own setup; with no Debian installed there was nothing offered
   at all. **And each way in opened another window:** `terminalApp()` and `termCmd()` always called `win()`, so Ctrl+Alt+T,
   the Start menu's Terminal and Command Prompt, the taskbar, `prompt()` (.BAT, Lua, rpk) and `openPath` each made a new
   Terminal, and the tabs one expected were in another. Now: `newTab` always shows the menu, built from `termLinuxReady()`
   — a fresh `termLinuxOk()` (which asks a failed status again once, `debStatus2`) with only a "yes" remembered, for 8 s —
   with `Command Prompt (C:)` always, `Linux (Debian)` when it is set up, `Set up Linux (Debian)…` (→ `termSetup()`, the
   setup page) when it is not, and, in a web browser, `Linux (Debian) — needs the installed Rudolf OS`, off. A `TERMS`
   list of the open Terminals (`termOpen()`, pruned as windows close) makes `terminalApp()`/`termCmd()` add their tab to the
   Terminal that is open and focus it, a new window only when none is. `termUI` keeps the window's current ui in `W.term`
   (so the setup page's rebuild drops the old one and its 15 s poll). The native side needed no C: the Terminal is this
   page. *Nothing in the native shell was touched, so no rebuild of `rudolf-native` is needed.*
   Tests: `termtabs63_t.js` (new — both shells in one window and switching, the ＋ menu when Debian is set up / not / after
   a failed status, `prompt()` and `terminalApp()` reusing the window, Ctrl+Shift+T; the test's rudolfd stands in for the
   daemon) and `terminal56_t.js` (1.5.6's own check, run by the same workflow) 4, 6 and 7, which asserted the old "＋ opens another
   C: tab", "prompt() opens a Terminal" and a read of the first tab only; they now assert the menu, the tab in the open
   window and the text of whichever tab the file opened.
12. **A new installation from a stick: its setup wizard is not restarted under the person's hands** (the owner,
   2026-11-28: "New installs using USB drives produced in Rudolf's update and recovery \"make a USB stick\" function are
   buggy — they'll boot normally but the startup window force-resets quickly and puts the user at the sign-in screen
   without having allowed them to make their first account (which is supposed to be their admin account). This causes
   them to be locked out of a computer which has no account that they can use"), **done:** two causes, each enough on its
   own. **A: the one-time move to the browser shell restarted the browser over the wizard.** `shell26.js`'s `shellOffer`
   moves a plain desktop page to the shell by itself right after start-up (within two minutes and with no window open:
   "Real browser tabs are ready" then `shell/switch` 600 ms later), and it asked only about the engine — on a new
   installation the page is the plain one (Standard, the only engine before setup), the mirror is ready at once
   (`idbm/ready`), and Chromium has installed the shell a few seconds in, so it fired about 6 s after the start, while the
   wizard (up at 1.2 s) had the screen. Now `shellOffer` returns unless Rudolf OS is set up (`bd95setup`, the wizard's
   last step) and while `#oobe` is on the screen: the move waits for a start after setup, or Settings › Oracle sign-in ›
   "Restart the desktop now". **B: the next start treated the placeholder account as setup.** The page keeps a placeholder
   account (`admin`, the hash of "admin") under `bd95user` at its very first start, before the wizard runs, and the
   session's `native_setup_done()` counted `bd95user` — so from the second start the Native desktop came up (install.sh
   writes it for new installations), whose sign-in screen has no setup wizard and whose only account was one nobody had
   chosen a password for. `native_setup_done()` now reads `bd95setup` alone, as the wizard's own `firstRun` does, so an
   unfinished setup starts on Standard with its wizard again (and an update repairs a computer already caught by this).
   The daemon's `setup` flag (`desktop/accounts`, Native's "not set up yet" line) is unchanged: with A and B, Native is
   never started before setup. *Nothing in the native shell was touched, so no rebuild of `rudolf-native` is needed.*
   Tests: `setuprun63_t.js` (new — a new installation: the wizard stays at step 1 while the automatic move would fire and
   when `shellOffer()` is called by hand, no `shell/switch`, no box; set up: the move still happens by itself with its
   box) and `setupnative63_t.sh` (new — the session's `native_setup_done` read from the session itself: nothing, the
   placeholder account alone, other data: Standard; `bd95setup`: Native; and the wizard's rule is the same one), both in
   `setuprun63-check.yml`; `engine57_t.js` case 7 (the Chromium desktop's move) sets up first, as its WebKit page already
   did.
   - **Follow-up (the owner, 2026-11-28): the wizard keeps its place.** "Make the wizard keep its place if the desktop
     restarts or the computer is switched off mid-setup, so the step and the name already typed come back instead of step
     1, with a check for it." The wizard's place is kept in `bd95oobe`, `{step, name}`, written as the wizard is drawn,
     the name is typed and every step is left; `firstRun` starts from it (and no longer draws a second wizard over one
     already on the screen). The password is never kept: a restart after it is typed comes back to the step that asks for
     it — the two last steps come after it — with the name still in its box and both password boxes empty, which is also
     why a saved place is capped there. The key is removed when the wizard ends, so nothing is left behind on a computer
     that is set up. Test: `setupkeep63_t.js` (new, in `setuprun63-check.yml`): step 1 at a new installation, the place as
     the name is typed, a restart back at the account step with the name, the passwords empty, the password step's restart
     back at the account step (not step 1 and never the last one), Back kept, Finish making the account (`Ann`) and
     clearing the place, and no wizard on the next start.
#### 2026-11-29: item 12 again, on a Dell installed new (the owner: "the HIGHEST priority bug to fix and prevent from EVER happening")
The owner, 17:32 CST, with a photo of the sign-in screen: the setup wizard, then the alert for real Oracle browser pages
("Real browser tabs are ready"), then the sign-in screen. Item 12's guard (shell26.js, 2026-11-28) is in every 1.6.3 beta
but **not in 1.6.2**, the only disc image and the stable channel; and **Install here copied only the stick's disc image**,
not the updates the stick ran, so even a stick from Make a USB stick on a 1.6.3 computer installed the older desktop.
- **The session's own guard** (`shell_switch_setup_ok`): a request to start the browser again for the shell before
  "bd95setup" is dropped, logged and put in System health, whoever made it, so no desktop page, old or new, can restart over
  the wizard.
- **Install here carries the running drive's updates** (`oscopy.sh` `os_running_updated`, `os_carry`; `install.sh`): a
  system update with a good, complete slot (checked with `os_check`) and the desktop update; nothing else of `/persist/os`
  (not the Linux box, apps or Blitzen's model).
- **Checks:** `iso/qt/host/setupguard163_t.sh` 13/13 (setuprun63-check.yml); 9 of its 13 fail on the code before this.
  `setupnative63_t.sh` 6/6, `mkstick_t.sh` 39/39, `layout_t.sh` 7/7.
- **Confirmed by the owner (17:36 CST, a photo of Settings › About on the Dell):** the stick was made with Make a USB stick,
  and the installed Dell runs **Rudolf OS 1.6.2** (released 2026-11-24): the stick's disc image, without the updates the
  stick carried. Exactly the second hole above.
- **What still reaches a new user until a release:** the disc image and stable are 1.6.2, without either guard. Only a
  1.6.3 release promoted to stable, with its disc image, closes that (the owner's call).

#### Status (2026-11-28, session): the section reviewed against `main` -- all twelve items are in, with their checks
- **Found in `main`, each with the test its own status names:** 1 `paintsave163_t.js` (Paint's "Save changes to"); 2
  `trans163_t.js` (X's SHAPE request in `rudolf-native.c`); 3 `cloudgames163_t.js` (a Start-menu row without an action opens
  through `launch`); 4 `deskicons163_t.js` (`op 'desk'`, `desk_quick`); 5 `stick163_t.js` ("Make a stick" in Backup);
  6 `cmclose163_t.js` (Native's menus); 7 `notifmute-check.yml` with `iso/qt/native/qsbeh_t.js` (`S.nmute`); 8 `oobe63_t.js`
  (the wizard's translated rows); 9 `termhelp63_t.js`; 10 `paintsavedlg63_t.js`, `newfile63_t.js`, `power63_t.js`; 11
  `termtabs63_t.js` (`TERMS`, `termOpen`, `newTab`'s menu); 12 `setuprun63_t.js` with `setupnative63_t.sh` and
  `setupkeep63_t.js` (`bd95setup`, `bd95oobe`).
- **What is still open is what each status already says is its own step, and none of it is claimed done:** the list of
  unsaved work at sign-out and shut-down (item 1's last paragraph); the Start menu's and menus' transitions under
  acceleration, and the rounded corners (item 2); Native Settings' Storage page carrying "Make a stick" (Part 3's, noted in
  item 5); the wizard's own remaining FreeBuff findings -- the sign-in date's language, "Guest", Spanish desktop labels
  running together, windows opening in one place, Emu's first prompt (item 8); and item 10's four: Guest's line at sign-in
  and notice on the first save, a picture opened in a viewer rather than Paint, the unconfirmed wrong-user-name message at
  sign-in, and a battery shown on a computer that has none (browser edition).

**The owner's checklist:** each item on the Vivobook (Native and Chromium).

### Part 9. Native's camera and microphone: PipeWire capture (found on the Vivobook, 2026-11-27)

**Status (2026-11-27): begun, on `pw-beside-pulse`.** The owner chose PipeWire *beside* PulseAudio: PulseAudio stays the
sound server and keeps every card; WirePlumber's ALSA monitor is off, so nothing opens a card twice, and what runs is the
daemon, its session manager and the camera's monitors (no `pipewire-pulse`). In: `systools/mkpipewire.sh` (the daemon,
WirePlumber, libpipewire, the SPA plug-ins and both packages' share trees: dpkg/ldd discovery, named failures, a 12 MB
budget), `systools/pwconf/51-no-alsa.lua` for WirePlumber 0.4 and `51-no-alsa.conf` for 0.5, the start in
`usr/lib/rudolf/sound` (after PulseAudio's socket; `restart` stops both), the wiring in `mkrootfs.sh` and
`ci_release.sh` (with its `BSRC` list), the packages in `rudolf-release.yml`, `pipewire` moved into `addwebkit.sh`'s
`FATAL` list (a capture build without the plug-in lists a camera it cannot open), and
`.github/workflows/pipewire-check.yml`, which installs the real packages, packages the layer, starts it under the
layer's own configuration and fails on any audio node or ALSA device.
**The capture rebuild, and the two switches it meets.** `addwebkit.sh` now names `gstreamer1.0-pipewire` when it stops a
build (its comment still said the plug-in was a warning), the Lite engine check installs the daemon's packages and holds
the layer to its three capture plug-ins (pipewire, interleave, transcode, the first reaching libpipewire), and the
self-test's `capture` line fails when the pipewire plug-in or the daemon is missing instead of saying the camera waits.
Settings › Privacy › Camera's switch stops WirePlumber before unloading the camera's driver -- WirePlumber's v4l2 monitor
keeps the device open, so every "camera off" would have answered "the camera is in use" -- and starts it again when the
camera comes back, which `iso/qt/host/camwp_t.sh` checks in the PipeWire check.
**Where the daemon comes from.** Both build paths carry it: `mkrootfs.sh` runs `systools/mkpipewire.sh` for the layer it
makes -- so the ARM64 build, which builds through `mkrootfs.sh`, gets it too (its base layer's log reads
`pipewire: 9019 KB`) -- and `ci_release.sh` runs the same script against the release's base layer. `mklayers.sh` keeps
every file of it in `base.sfs`: it takes out only `opt/chromium`, `usr/share/rudolf/www` and `usr/lib/modules`. WendigOS
builds the same layers from `main` and has no build switch around this, so it gets them when this part merges; the
`kryptonite` branch (last at `ec2edfa9`, 2026-11-23) has neither `mkpipewire.sh` nor the call in its `mkrootfs.sh`, so it
must merge `main` before a layer built from it has the daemon -- until then the self-test's `capture` line fails there.
**The layer itself, not the tree.** `systools/layercheck.sh` unpacks nothing: it reads a packed layer's file list and wants
the daemon and WirePlumber (executable files), the camera's `spa-0.2/v4l2/libspa-v4l2.so`, the `51-no-alsa` drop-in and
no `pipewire-pulse`; it names whatever is missing and fails. It runs on the base layer the ARM64 build makes
(`arm64-check.yml`), on the one `ci_release.sh` packs for a release, and on the one the PipeWire check makes with
`mklayers.sh` from `mkpipewire.sh`'s own tree; its nine cases are a host test needing no squashfs-tools
(`iso/qt/host/layercheck163_t.sh`, its own job in the PipeWire check).

**The fault.** On the Native desktop Camera answers "No camera is available or access is blocked" with the privacy switch
on, the check's microphone reads −120 dB (all-zero samples) and Voice Recorder records nothing; on the same build and
machine Chromium does all three (checklist V1–V3; findings N33 and N35 in docs/native-findings-2026-11-26.md).

**What the machine says** (devlink `000652` and `000653`, read-only):
- `libwebkit2gtk-4.1.so.0` names `pipewiresrc` and `pipewiredeviceprovider` and nothing else: `v4l2src` and
  `v4l2deviceprovider` appear **zero** times. Its classes are `PipeWireCaptureDeviceManager` and "WebKit PipeWire Capture
  Device Manager", it has `OpenPipeWireRemote`, and it carries "PipeWire Device Provider is missing or too old. Please
  install PipeWire >= 0.3.64."
- The image has no PipeWire in any form: no `libpipewire-0.3` under `/usr/lib`, no `pipewire` or `wireplumber` program,
  and no `libgstpipewire.so` among the 39 GStreamer plug-ins. Its sound server is PulseAudio 16.1 (`iso/sndbuild.sh`).
- The hardware is fine: `/dev/video0` and `/dev/video1` are there, `uvcvideo` bound to the UVC camera.

**Therefore.** No camera plug-in can fix this: Ubuntu 24.04's WebKitGTK 2.52 captures only through PipeWire, so the image
needs all four of (1) `libpipewire-0.3` ≥ 0.3.64, (2) the PipeWire daemon, (3) WirePlumber as its session manager with a
monitor that publishes the v4l2 camera as a node, and (4) the `pipewire` GStreamer plug-in (`gstreamer1.0-pipewire`),
which `iso/systools/addwebkit.sh` names in its copy list since 2026-11-27.

**The work.**
1. Bring PipeWire and WirePlumber into the root file system as PulseAudio is brought (`iso/sndbuild.sh`, and the sound
   server section of `iso/mkrootfs.sh`): the programs, `libpipewire-0.3`, the SPA plug-ins (at least `v4l2` and
   `support`), `/usr/share/pipewire` and `/usr/share/wireplumber`, and WirePlumber's D-Bus policy files.
2. Start them with the session, not at boot, and decide with the owner whether PipeWire runs **beside** PulseAudio or
   **as** the sound server in its place. Beside is the smaller step and keeps `rudolf-sound`'s PulseAudio commands
   (`sound`, `hotkey mic`, the volume overlay) working.
3. If it runs beside PulseAudio, turn WirePlumber's ALSA monitor off in its configuration, leaving the v4l2 (and libcamera)
   monitors: otherwise it takes the sound cards PulseAudio is using.
   `addwebkit.sh` already refuses to build when `interleave` or `transcode` is missing (`addwebkit.sh` exits 1, and the
   release build stops): `pipewire` only warns there until this Part lands, since its plug-in has nothing to reach without
   the server. When this Part installs PipeWire, add `pipewire` to that script's `FATAL` list in the same change.
4. **The microphone and the Recorder are not this camera fault** (findings N35 point 3): its source is `pulsesrc`, and what stops its WebAudio
   path — the one the level meter reads — is a GStreamer element the image does not carry: `deinterleave`, from
   gst-plugins-good's `interleave` plug-in (`libgstinterleave.so`), so each attempt ends `not-linked`. That plug-in is now
   in `addwebkit.sh`'s list; moving the sound server from PulseAudio to PipeWire is a part of its own and has nothing to do
   with it. **The Recorder is a third fault and needs its own plug-in:** WebKitGTK 2.52's `MediaRecorderPrivateGStreamer`
   builds `uritranscodebin` (GStreamer Bad's `transcode` plug-in, `libgsttranscode.so`), which the image also lacks — so
   `rec.start()` throws `NotSupportedError` and the button stays dead. `transcode` is in `addwebkit.sh`'s list now, and its
   library pulls `libgsttranscoder-1.0.so.0` with it through the script's existing `ldd` pass. **This is V3's fault as well
   as V1's:** the Camera records its video through the same `MediaRecorder` (camera track plus microphone audio in one
   `MediaStream`, `apps25b.js`), so a working camera would still leave "Record video" dead until `libgsttranscode.so` is
   in the image — V3 needs both fixes, and needs them for different reasons.
5. **Test on the Vivobook** (checklist V2 and V3): the camera's preview at 640×480, a photo and a 5 s video saved and
   opened. Then with PipeWire stopped, to see what the app says. Two checks for two paths: the hardware check's microphone
   step reads through WebAudio, so it needs `libgstinterleave.so` and should move off −120 dB; V1 and the Camera's
   "Record video" (V3) are the Recorder, which needs `libgsttranscode.so` and should then save a clip. The self-test's
   `capture` line now asks for the camera's side too: with PipeWire in the image it fails when the pipewire plug-in or the
   daemon is missing (the camera cannot capture), names which, and passes only with all three. (Host test:
   `iso/qt/host/selftest_t.sh` 12a–12f, which holds the two microphone plug-ins in, then takes the camera's plug-in and
   the daemon away, each named.) If either stays dead, its own log line names the factory that is still missing.
6. **Cost:** two more daemons and their libraries, and their memory; read the native desktop's idle figure (checklist V42)
   before and after.

**Not this Part:** Oracle's WebRTC, which Native's WebKit does not have at all (docs/plan-1.5.9.md 7.1), and the camera in
Linux apps, which use the Debian container's own stack.

#### Status (2026-11-28, session): all of its code is in `main`; only the Vivobook's readings are left
- **Verified in `main`:** `systools/layercheck.sh`, called by `ci_release.sh` for a release's packed base layer, by
  `arm64-check.yml` for the one `mkrootfs.sh` makes, and by `pipewire-check.yml` (which also runs its own nine host cases,
  `layercheck163_t.sh`, and packs a layer from `mkpipewire.sh`'s tree); `mkpipewire.sh` run by `mkrootfs.sh` and
  `ci_release.sh`; `pipewire` in `addwebkit.sh`'s `FATAL` list with its own reason; the self-test's `capture` line and its
  cases 12a-12f (the camera's plug-in and the daemon each named when missing); `camwp_t.sh` for Settings' camera switch and
  WirePlumber. **Nothing of Part 9 is left to code here.**
- **Left, and it needs the Vivobook:** checklist V1-V3 (the camera's preview, a photo, a 5 s clip, then with PipeWire
  stopped) and V42 (the idle memory, before and after) -- the owner's, on the laptop, as the part says.

#### 1.6.3.261129 on the Vivobook: V1-V3 still failed, and why (session, 2026-11-29)
The hardware session found no `pipewire` or `wireplumber` process (devlink 000665-000669). The shipped `base.sfs`
(r2026112912), taken apart and run in a chroot, showed four faults in this part's start-up and a wrong premise:
- `sound start` ran `su rudolf -c "nohup pipewire >>/run/rudolf/pipewire.log ..."`: `/run/rudolf` is root's, so the
  desktop user's shell could not open the log and ran nothing ("Permission denied"; su still returned 0). WirePlumber then
  quit at once three ways: `liblua5.4.so.0` was never copied (`mkpipewire.sh` copied the programs' libraries, not the
  modules'), it needs the session bus (its portal plug-in), and its Bluetooth monitor needs systemd-logind. All fixed
  (the log made the desktop user's, the bus named, the modules' libraries copied, `pwconf/51-no-bluez`).
- **The premise was wrong:** WebKitGTK 2.52 sets `pipewiredeviceprovider`'s rank to 0 when it starts and reaches PipeWire
  only through the xdg Camera portal, which Rudolf OS does not run. Its camera and microphone come from GStreamer's own
  device monitor: `video4linux2` (V4L2) for the camera, `pulseaudio` for the microphone. So PipeWire, now running, is not
  what makes Native capture; it stays for what else may use it (Flatpak apps), and the owner may decide to drop it.
- MediaRecorder in this WebKit records only MP4 and offers it only with an AAC encoder; the image had none (its FFmpeg
  decodes only), so the Recorder threw NotSupportedError. `voaacenc`, `x264`, `encoding` and `audiorate` are added
  (`addwebkit.sh`, fatal when missing), and rudolf-native gives the microphone a sample rate (`sys/capfix.h`), without
  which WebKit's recordings were 0 bytes. `qt/webkit/capture163_ci.sh` (webkit-check.yml) runs the session's start-up and
  the layer's own WebKit and fails on any of this; `layercheck.sh` names each missing piece.
- Left for the owner, in the next beta: V1, V2, V3 and V5 on Native.

### Part 10. Archive Manager: unpacking and installing made easier (the owner's question, 2026-11-28; item 1 in the PRs
below, items 2 to 8 moved to `docs/plan-1.6.4.md`, Part 5)

**Moved 2026-11-28:** items 2 to 8 are 1.6.4's (gap 7 of the gap analysis); item 1 is the PRs of 2026-11-28, and its
text stays here as written.

**Asked:** "assess the archive manager application and determine the necessary changes to make unpacking and working with .zip
files or installations easier and more intuitive." This part is that assessment and the list of changes; nothing of it is built
yet, and the owner chooses which items to take.

**What it is today (the two halves).** One app, `Archive Manager`, made of two pieces of code that share a name and a window and
little else:
- `apps25a.js` (the window, `regApp('archive', …)`, `archiveApp`, `tarEntries`) handles an archive **in the account's own files**
  (C:\ and everything in it): a ZIP through JSZip, a TAR by hand, listed in a table with a tick per entry, `Extract all`, `Extract
  selected`, `Add a file…`, `New archive from files…`, and `Open…` picking a file from those same files.
- `dlzip61.js` (1.6.1) handles a ZIP **kept on the disk** as a download larger than 1.5 MB (a reference into
  `/home/rudolf/Downloads/.accounts/<id>/`): `dlZipWin` lists it through rudolfd's `dl/zip` (`unzip -l`, at most 20,000 entries),
  and `Extract here` runs rudolfd's `dl/unzip` job (root writes nothing; `dlzip.sh` unpacks as the desktop user into a hidden
  folder, then moves every file flat into the account's folder), with a progress window, Cancel, the antivirus on each file, and
  then a folder of references beside the ZIP.
- File Explorer adds `Extract here` (its own, `doUnzip` → `zipToVfs`), `Compress to ZIP` (`doZip` → `vfsToZip`, folders
  included), and Open with › Archive Manager for ZIP and TAR (`files25.js`).

**Where it is hard, in the order a person meets it.**
- **The same ZIP behaves differently by where it lives, and nothing says so.** A ZIP from Oracle in Downloads gets the good path
  (read on the disk, 20,000 entries, progress, Cancel, antivirus, no size limit); the same ZIP copied anywhere else gets the
  in-memory path, and a TAR on the disk gets "Rudolf OS has no app that opens this kind of file from the disk". A person holding
  a ZIP on a USB stick cannot tell which they will get or why.
- **The in-memory path's real ceiling is the account's storage, and it fails late.** Every file is stored as a base64 `data:`
  URL in the account's own record (`fsFlush`, one IndexedDB/localStorage record), and extraction writes each member back the same
  way: about 2.4 times the archive's size, twice over. A 3–4 MB ZIP of binaries can pass `Open…` and then fill the storage
  half-way through `Extract all`, leaving a half-filled folder and `storageFull()`'s "Storage is full" with no word about what
  is in it.
- **There is no destination choice and no merging.** `Extract all` always makes a new folder (`uniq`) — extracting an update
  a second time gives "Game (2)" beside "Game" — and `dlZipExtract` always writes beside the ZIP (`dlUniq`). No "Extract to…",
  no "into this folder", no overwrite question.
- **Names are changed silently.** `dlzC` and `doUnzip` upper-case every name, replace `\ / : * ? " < > |` with `_` and cut it to
  60 characters, and `dlUniq`/`uniq` add " (2)" when two collide; nothing tells the person, and the 60-character cut can make two
  different names collide in the first place.
- **A ZIP kept on the disk can only be list-and-extract-all.** `dl/zip` lists names, sizes and folders but returns no entry's
  contents, so `Extract selected` (and a peek at one file) is impossible for exactly the big archives where it matters; a TAR or
  TAR.GZ from the disk has no path at all (`dlzOf` asks for `.ZIP`).
- **Formats.** ZIP (with no password field, though JSZip can decrypt) and TAR by hand, whose reader ignores GNU long names, pax
  headers, symlinks and hard links; `.7z`, `.rar`, `.gz`, `.tgz`, `.xz` and `.bz2` appear in File Explorer's search types and in
  Open with's Archive Manager entry is offered for them nowhere; a damaged ZIP is answered with one flat "could not be read".
- **Nothing turns an archive into an installation.** Rudolf OS already knows what to do with a `.RAPP` (`rappInstall`), a `.DEB`,
  `.EXE`/`.MSI` (Wine), an AppImage or a `.bin`/`.run` (`install56.js`'s `installWizard`, opened by a double-click); but the
  Archive Manager hands the person a folder of files and leaves them to find `setup.exe` among thirty others. That is the gap
  the question is really about.
- **The window offers little for a big archive:** no sort, no filter by name, no "Select all"/"Select none", no total of the
  ticked files, `Extract selected` always live (it answers in the status line instead), no keyboard route (Enter) to the ticked
  files, and no "Open" on one entry. `Add a file…` can only add single files (not a folder) and rewrites the whole ZIP in memory;
  nothing can be renamed or removed inside one.
- **Two doors into a damaged or blocked archive's folder:** the antivirus run on the disk path's files can block or quarantine
  them, and the in-memory path checks nothing at all — the same ZIP is scanned or not depending on where it came from.

**What to change** (each item its own PR; item 1 is the one that makes the rest possible):
1. **One path for every archive, on the disk, whatever its size.** rudolfd's `dl/zip` and `dl/unzip` take any ZIP at a path the
   account may read (not only Downloads) — a USB stick, `/home/rudolf`, a folder inside the account's own files written out to a
   temporary file first — and the window always uses them, so listing, the 20,000-entry cap, the progress window, Cancel and the
   antivirus are the same everywhere, and the in-memory path stays only as the fallback the native desktop's `/bin/sh` will not
   always be there for. **Test:** opening a 200 MB ZIP from a USB stick lists it and extracts it with progress; opening a 3 MB ZIP
   from C:\ does not touch storage.
2. **Choose where it goes, and merge when asked.** `Extract here` (a new folder, as now), `Extract to…` (a folder picker over the
   account's files and the drives), and "Extract into this folder" with a question when a name is already there (Replace, Keep
   both, Cancel for all); a second extraction into the same folder then updates instead of making "Game (2)". `dlzip.sh` takes
   the destination as a line of its request file (never a command line, as now). **Test:** extract twice into one folder → one
   folder; a name that is there → the question, and each answer.
3. **Say what was changed.** A summary line after extraction: "12 names were changed (Windows' \ : * ? are not allowed here)", and
   keep names as they are otherwise (drop the upper-casing and the 60-character cut; cut only what the filesystem refuses).
   **Test:** a ZIP of long and oddly named files extracts under its own names, and the changed ones are said.
4. **One file, and the ones you ticked, from a big archive too.** `dl/zip` gains entry contents (one entry on request, a range of
   bytes for a preview) and `dl/unzip` takes a list of names to extract, so `Extract selected` and a preview of one member work on
   the disk path as they do in memory. **Test:** tick two of 5,000 entries, `Extract selected` extracts exactly those; a text
   member previews without extracting.
5. **Install from the archive.** When an archive holds an installer — `.RAPP` (one or more), `.DEB`, `.EXE`, `.MSI`, `.AppImage`,
   `.bin`, `.run`, an `install.sh`, a folder with a `.desktop` file — the window names them above the list and offers `Install…`,
   which hands the file to what already exists (`rappInstall`, `installWizard`, with the same administrator prompt they use when
   opened from Explorer) — a zip of a game or a program then becomes two clicks instead of a hunt. When there are several, a
   short list; when the archive is an app's own update (a `.RAPP` with a higher version of one that is installed), say so.
   **Test:** a ZIP holding one `.RAPP` and one `setup.exe` offers both, and each installs as a double-click would; a ZIP holding a
   `.DESKTOP` folder offers its app.
6. **Read more, and say what is not read.** TAR.GZ, and whatever Info-ZIP already does (a password field for an encrypted ZIP,
   fed to `unzip -P` through the request file so it never appears in a command line); then `7z` through a Linux app if one is
   there, or a plain "Rudolf OS cannot read .7z; unpack it in a Linux app from Open with" for the formats it cannot. The TAR
   reader learns GNU long names and pax, and drops links rather than following them, as `dlzip.sh` already does. **Test:** a
   TAR.GZ with long names lists and extracts; an encrypted ZIP asks once and extracts; `.7z` says what it cannot do.
7. **A damaged archive is named as damaged, before anything is written.** `unzip -t` (or `unzip -l`'s rc when it fails) in the
   list step; the window says "This ZIP is damaged: 3 files fail their checksum" and `Extract` then warns instead of half-writing,
   and extraction into a new folder stays all-or-nothing (it already unpacks into a hidden folder; it must remove it when it
   stops). **Test:** a ZIP with one byte flipped is named damaged, and its folder is not left behind.
8. **The window's small things:** sort and a filter box for the list, Select all/Select none, the ticked files' count and size in
   the status line, `Extract selected` disabled until something is ticked, Enter extracting, `Add a folder…` and `Remove` inside
   the ZIP, and the archive's own total (packed and unpacked) in its title. Same for the native Settings-independent shapes it
   already has. **Test:** `iso/qt/shell2/dlzip61_t.js` gains the keyboard route, the disabled button and the sizes; a 5,000-entry
   list filters and sorts.

**Not this Part:** the antivirus, the sandbox and the administrator prompts (they stay as they are and are used, never widened);
Wine, `dpkg` and AppImage handling (`install56.js`'s own parts) and the Oracle downloads' disk references (`dl27.js`); and any
compression the desktop does not already do — no new archive format of Rudolf OS's own.

**Both editions:** all of it is the page's own code and rudolfd's helpers, so Standard, Native and Lite get it the same; the
native desktop's window is a page of its own and shows the same dialogs.

#### Status (2026-11-28, session): item 1 built (PRs "a ZIP at any path" and "asking by path")
rudolfd's half (PR #754): `GET dl/zip?path=` and `POST dl/unzip?path=` take an absolute path instead of `name=` and `acct=` —
`realpath()`ed, a plain file, under `/home/rudolf`, a mounted drive, `/tmp`, `/var/tmp` or `/srv` (`DLZIP_ROOTS` adds more, for the
checks), so a link cannot lead out; the listing is the same answer everywhere. An extraction from a path unpacks as it always
did (free space first, progress, `..` and absolute entries refused, links removed, as the desktop user) and then moves the whole
unpacked folder, in one `mv` inside the ZIP's folder, into a free folder beside it named after it (`game`, `game (2)`), keeping
the ZIP's own folders and names; the result says where with `dest`, and no account is marked as unzipping. The page's half (this
PR): `dlzOf` accepts a ZIP reference whose file is outside the accounts' folders and asks by `path=`; the window's list, the
progress window and Cancel are the same, and an extraction there ends by checking every file with the same antivirus, at its
path — `dl/read?path=` for the bytes (a new `from='path'` in `dlRead`, so `dlScanBig` is unchanged) and `dl/file?path=&to=` for
the quarantine or the deletion — then says where the folder is. Checks: `dlzip161api_t.sh` 16–22, beside cases in
`dlzip161_t.sh` for both unzips, and `dlzip61_t.js` 23–27 (a ZIP in Documents listed and extracted beside itself, the antivirus
reading and quarantining by path, nothing added to the page's own folders). What is left of item 1: the window's *in-memory*
path (a ZIP in the account's own files that was never on the disk) still reads it the old way, and choosing a destination is
item 2.

#### Status (2026-11-28, session): what is left of item 1, and why it is a step of its own
- **The one thing left of item 1 is the ZIP that was never on the disk.** To give it the disk path (the 20,000-entry list,
  the progress window, Cancel, the antivirus, no size limit) its bytes must first be written to a temporary file, and
  **no request of rudolfd's writes a path today** (`docs/api.md`: `dl/zip`, `dl/unzip`, `dl/unzipped`, `dl/read`, `dl/file`
  read, extract to a folder of their own, and move or delete inside it; none takes bytes from the page and writes them to a
  path). So it needs a new narrow request (a ZIP's bytes to a `/tmp` file of rudolfd's own making, as `dlzip.sh` takes its
  paths in a root-only file), `confinepure.py` and `winapi.py` regenerated, and its own tests: a page's half and a host's.
  **Not built here, and not claimed.** Items 2 to 8 are 1.6.4's (moved 2026-11-28).

#### Status (2026-11-29, session): item 1's last step -- the ZIP that was never on the disk
- **Built:** rudolfd's `POST dl/put?acct=&name=` (`docs/api.md`) is the one request that writes bytes the page sends, and it
  is narrow:
  - POST only, into the signed-in account's own Downloads folder only (item 1's rule);
  - a ZIP only: the name ends `.zip`, and the bytes start as a ZIP's do;
  - a **new** file only, at a free name beside one of the same name, made by descriptor with no link anywhere on the way
    and never over a file (`O_CREAT | O_EXCL | O_NOFOLLOW`), the desktop user's;
  - only when the drive keeps 64 MB free after it.
- **The page's half** (`dlzip61.js` `dlzToDisk`; `files25.js`'s Extract here): a ZIP in the account's own files larger than
  1.5 MB (the size above which a download is kept on the disk) is written there first, and its node becomes a reference to
  it, as a large download's is, so the page's storage is freed. Then Archive Manager lists and extracts it on the disk:
  20,000 entries, the progress window, Cancel, the antivirus, no size limit. A smaller one stays the page's, read as before,
  and so does any one when rudolfd is not there or refuses.
- **Checks:**
  - `dlzip161api_t.sh` 48-52: the new file and its free name; listed and extracted afterwards; GET, another account,
    `shared`, a name not `.zip`, a slash and bytes that are not a ZIP's refused; nothing written through a linked folder or
    over a link;
  - `dlzip61_t.js` 28-30: a 2 MB ZIP in Documents goes to the disk and opens in the disk window; a small one does not.
- `confinepure.py` and `winapi.py` regenerated. **Item 1 is done.**

#### Status (2026-11-29, session): item 1's rule, everywhere a request names an account
Item 1 checked the account a *Downloads* request names against the one signed in. The owner's question about account
isolation turned up the same shape across the rest of the API: an account's websites' setting (`desktop/owenc`), its desktop's
app catalogue, icons, widgets and wallpaper (`desktop/apps|cells|widgets|wallpaper`), its security keys (`keys`), the files
brought in for it (`bring/import`) and the disc images listed for its Downloads (`install/images`) each read `acct=` and
checked only that it looked like a name. All of them now ask `acct_mine()` -- one function, `acct_same()` with the session read
from `/run/rudolf/home-session` -- and refuse another account's (403) before doing anything with it. Nothing signed in is the
sign-in screen, which names the account it is about to sign in and unlocks its folder before a session exists, so that stays
allowed; `guest` and `shared` stay nobody's, as before. `dlz_acct_mine` is that same function now, not a second copy of the
rule.

**Where it is not, and why:** the encrypted folder (`/home/*`), the fingerprints (`fp`) and the security keys' list
(`keys?acct=`). Their authorisation is the account's own secret, not the session's name -- a folder is opened only by its
256-bit key (and a locked one cannot be opened at all: fscrypt has no key to read it with), a finger is added only with that
account's own password or an administrator's (`fp_cred`), and a key with the same two (`dfido_pw`), while the *list* of an
account's keys is what an administrator's password reset reads for another account before it removes the keys the old password
sealed. Put the session rule there without anything beside it and three flows that must work stop: an administrator adding a
finger for another account, an administrator resetting a password (which would skip the key removal and leave that account's
keys behind, sealed under a password that no longer exists), and a second account on the same computer opened by whoever holds
its key. The first version of this work did put it there, and the fingerprint and encrypted-folder checks said so at once.
**The folder's session check is 1.6.4 Part 1, item 1's**, and it arrives with item 2's administrator's one-time answer beside
it, which is the only shape in which it can work; a folder that was never opened with its key stays shut whatever a page
names, which is the property that matters until then.

Check: `iso/qt/host/acctiso163_t.sh` -- the rule compiled and asked twelve session values; every request that has no secret of
its own asking it, after it has read the name; and the three that have one being left out of it, with what authorises them
asserted in its place.

### Part 11. Graphics cards: Vulkan on AMD and Intel, and hardware video decoding (the owner, 2026-11-29 07:41 CST)
The owner asked whether Rudolf's graphics card support could be extended, and what it would cost in disk space and memory,
then: "Add it as 1.6.3's next step and begin the necessary work to implement it."

**What Rudolf had:**
- **The kernel:** its drivers already cover the cards: `i915` and `xe` (Intel), `amdgpu` with SI and CIK, and `radeon`
  (AMD), `nouveau` (NVIDIA), and the virtual machines' (iso/kconfig.sh). Each is loaded only for the hardware that is
  there, and their firmware is in the image (mkrootfs.sh).
- **OpenGL:** every Mesa driver is in, in `libgallium`.
- **Vulkan:** only NVIDIA's NVK (systools/addnvk.sh). The build machine installs `mesa-vulkan-drivers`, but only
  `libvulkan_nouveau.so` was taken from it.
- **Hardware video decoding:** none. `libva` is in the base layer, but no VA-API driver is, so every video in Chromium and
  the Media Player is decoded by the processor.
- **NVIDIA's own driver:** a signed system extension (1.6.1, `nvidia-driver`).

**Items:**
1. **The drivers in the base layer** (`systools/addgpu.sh`, run by `ci_release.sh` right after `addnvk.sh`; **built**,
   checked by `gpu-check.yml`):
   - **Vulkan:** RADV (AMD, GCN and newer: the Vivobook Go's Radeon 610M), ANV (Intel Skylake and newer, Arc), and Mesa's
     device select layer (the right card first on a computer with two);
   - **VA-API:** Mesa's one video driver, under the names `radeonsi` (AMD GCN and newer), `r600` (Radeon HD 2000-6000),
     `nouveau` and `virtio_gpu`, all hard links to the one file; and Intel's `iHD` (`intel-media-va-driver`, MIT),
     in `usr/lib/MA/dri/`.

   They come from Ubuntu 24.04's packages, installed on demand as `mkpipewire.sh` does. Each JSON file names its library
   by full path, and every library a driver needs that the base layer lacks is copied with it.
   - **Measured on GitHub's runner (2026-11-29, Mesa 25.2; `gpu-check.yml`, 8/8):**

     | Piece | Size |
     | :- | -: |
     | RADV | 14.9 MB |
     | ANV | 20.7 MB |
     | The device select layer | 0.1 MB |
     | Mesa's video driver | 42.5 MB |
     | Intel's iHD, with `libigdgmm` | 13.9 MB |
     | **In all (89 MB of files)** | **92 MB** |
     | **Packed with xz (what the image and an update grow by)** | **18 MB** |

     The budget is **96 MB** uncompressed, and the build fails, named, above it. The release's log prints each piece.
   - **Left out (measured):**
     - HASVK, 16.8 MB: Intel 2012-2015, which has OpenGL already.
     - lavapipe, 11.6 MB: Vulkan on the processor.
     - Mesa's `d3d12` video driver: WSL only.

     Each could come back with a line in `addgpu.sh` if a computer needs it.
   - **Memory:** nothing at idle. A driver for hardware that is not there is never loaded. A Vulkan driver is loaded only by
     a program that asks for Vulkan, and only the card's own, about 10-20 MB. The video driver is loaded only by a player
     that asks for hardware decoding.
2. **Chromium uses the hardware decoder** (**built**, the session's half; the measurements are the hardware session's). VA-API on X11 needs Chromium's features turned on in the session's
   command line (and Oracle's), checked on both engines. Native's WebKit decodes through GStreamer, whose `va` plug-in is
   then its own question. Measured: the processor's load and the battery's watts while a 1080p video plays, with and
   without it, on the Vivobook (the hardware session).
   - **Built (2026-11-29):** the session turns on Chromium's VA-API features (`AcceleratedVideoDecodeLinuxGL`,
     `AcceleratedVideoDecodeLinuxZeroCopyGL`, `AcceleratedVideoEncoder`, and their `Vaapi*` names from before 124) only when
     all of these hold:
     - the display is on the card;
     - Settings' graphics setting is "full" (ANGLE on EGL);
     - a VA-API driver is in the image.

     They go into the one `--enable-features` of each of the session's three windows, because a second one would replace
     the first. rudolfd's sign-in window takes them from `/run/rudolf/vafeat`, letters, digits and commas only. When Xorg
     stops and SwiftShader takes over, they go too. Checked by `iso/qt/host/gpudec163_t.sh` (8/8; `gpu-check.yml`).
   - **What this means, and the owner's decision it raises:** with the default setting ("games") and the software
     display, Chromium draws with SwiftShader, and VA-API's decoded frames cannot reach SwiftShader. So hardware decoding is
     used only on "full". Making "full" the default where the card and its drivers are sound is the owner's call. The
     Vivobook's watts and processor load on each setting (a 1080p video for 5 minutes) are what to decide it by.
   - **Built (2026-11-29, session; the owner, 14:30 CST: "begin work on ... the 'full' graphics default"):** the default
     with nothing chosen is now **"auto"**, a fourth value beside soft, games and full. The session's `gfx_auto` makes it
     "full" only where Xorg came up on the card with nothing wrong (glamor on, no reason given) and the card is AMD's
     (`amdgpu`) or Intel's (`i915`, `xe`), the cards whose Vulkan and VA-API drivers are now in the image. Everywhere else
     (NVIDIA's, virtual machines', the software display, Recovery and safe graphics) it is "games", as before.
     - **On trial, like a new desktop engine:** an installed start that draws on the card leaves
       `/persist/etc/rudolf-display-auto.trying` until the desktop answers. If the next start finds it still there, it
       marks `.failed`, and auto stays "games" from then on and says why. A choice made in Settings clears both (rudolfd
       and the root helper `rudolf-screen`).
     - **Settings, on both engines:** a new first option, "Automatic: the desktop too, where the card can (recommended)".
       The status line says what Automatic chose and why (rudolfd's `display` gains `auto` and `autoWhy`). A computer
       whose owner chose "games" before keeps it: only an empty setting is automatic.
     - **Tests:** `gfxauto163_t.sh` 16/16 (gpu-check.yml); `gpudec163_t.sh` 16/16; the native Settings test picks
       "full" as the third of four options now.
     - **Still the hardware session's, before 1.6.3 goes stable:** the Vivobook on Automatic (it should choose full: a
       Radeon 610M on amdgpu), a 1080p video for 5 minutes, and the watts and processor load against "games". If full
       costs more than it saves there, the rule's card list is the one line to change.
   - **Native's and Lite's WebKit** (**built**, 2026-11-29; the measurements are the hardware session's) decode through
     GStreamer, now on the card by the same rule as Chromium.
     - **What WebKitGTK 2.52 asks for** (read in its source, `GStreamerCommon.cpp`, `GStreamerRegistryScanner.cpp`,
       `GLVideoSinkGStreamer.cpp`, and in the library Ubuntu ships, 2.52.6): playbin3 with decodebin3, which takes the
       highest-ranked decoder for each stream. It names no decoder itself. It removes only the old `vaapi` plug-in
       (gstreamer-vaapi), unless `WEBKIT_GST_ENABLE_LEGACY_VAAPI` is set. Its GL video sink takes `memory:DMABuf` frames as
       they are when a GBM render device is there, so the card's frames reach the screen with no copy; its fallback sink
       takes plain frames, which the decoder then copies out.
     - **What the `va` plug-in is** (GStreamer 1.24.2, `gstreamer1.0-plugins-bad`'s `libgstva.so`, read in its
       `sys/va/plugin.c`): stateless VA-API decoders, `vah264dec`, `vah265dec`, `vavp8dec`, `vavp9dec`, `vaav1dec` and
       `vampeg2dec`, registered at rank PRIMARY+1, above FFmpeg's `avdec_*` (PRIMARY), so decodebin3 takes them first. It
       registers them per VA-API device it can open on a render node (`/dev/dri/renderD*`, found through libgudev, opened
       through libva-drm), and only for Mesa's and Intel's drivers unless `GST_VA_ALL_DRIVERS` is set. libva looks for
       drivers in `/usr/lib/MA/dri`, where addgpu.sh puts them. Its encoders, its post-processor and its JPEG decoder are
       registered at rank NONE, so nothing picks them by itself (WebKit's own video encoder may name the H.264 and AV1 ones
       for the Recorder: a check for the owner).
     - **In the image:** `systools/addwebkit.sh` copies the plug-in to a folder of its own, `usr/lib/MA/gstreamer-1.0-va`,
       not GStreamer's plug-in folder, with the libraries it needs that the layer lacks (`libgstva-1.0`, `libgstcodecs`).
       **Measured: 744 KB** (into an empty tree after WebKit's own libraries; libva, libva-drm and libgudev were already
       there). The budget is **2 MB**, and the build fails, named, above it, or when the plug-in or one of its libraries is
       missing. `layercheck.sh` asks the release's packed layer for the plug-in in that folder, and refuses it in
       GStreamer's own folder.
     - **Turned on:** `display_up` sets `VAGST` to that folder only when it has set Chromium's `VAFEAT` (the card drawing,
       Settings' "full", a VA-API driver in the image) and the plug-in is there, and writes it to `/run/rudolf/vagst`. The
       Native and Lite desktops start with `GST_PLUGIN_PATH` set to it; on every other setting GStreamer never sees the
       plug-in and decodes in software (FFmpeg's decoders, as before). When Xorg stops, it goes with `VAFEAT`, and the
       desktop starts again without it. **Why the path and not ranks:** with `GST_PLUGIN_FEATURE_RANK` every WebKit would
       still load the plug-in on every setting, and its start-up opens the card's VA-API driver (42 MB) in the plug-in
       scanner; and the decoders are named per card (`vah264dec` on the first, `varenderD129h264dec` on a second), so a
       list of names misses some. Kept out of the path, it is not read at all. GStreamer drops a plug-in from its
       registry when its folder leaves the path (checked: the next start without the folder has no `va`).
     - **Checks:** `iso/qt/host/vagst163_t.sh` runs GStreamer inside the layer's tree (a chroot, in `webkit-check.yml`, on
       an empty tree and on the latest release's base layer): no `va` without the folder, the plug-in loaded from it with
       it, gone again without it, every library it needs in the tree, and libva's driver folder the one addgpu.sh fills
       (7/7 here). The runner has no graphics card, so the plug-in loads with no decoders there. `gpudec163_t.sh` 9-16 checks
       the session's rule (16/16), `selftest_t.sh` 26-27b the self-test's words (37/37), `layercheck163_t.sh` 19-20 (20/20).
     - **The self-test's `gpu` line** says "Chromium and the Native desktop's WebKit decode video on it", or that Chromium
       does and Native's WebKit does not (no plug-in in the image), or that both decode on the processor.
     - **For the owner (the hardware session):** on the Vivobook's Radeon 610M, on "full", a 1080p video (YouTube, VP9 or
       AV1, and an H.264 MP4) on Native for 5 minutes: the processor's load and the battery's watts, with the plug-in (as
       built) and without it (Settings' "games"), compared with Chromium's on the same video; that the picture is right
       (no green frames, no tearing) and seeking works; System health › Self-test's `gpu` line; and a Camera video
       recorded on "full" (the Recorder may then use the card's encoder).
     - **If the card's decoder misbehaves on a computer:** Settings' "games" turns it off for both engines; nothing else
       changes.
3. **The self-test says what the computer has** (**built**). A `gpu` line in `usr/lib/rudolf/selftest`: the card, its
   kernel driver, whether a Vulkan driver answers for it (`vulkaninfo`'s summary, or the loader's own), and whether VA-API
   has a driver for it.
   - **Built:** the `gpu` line (`usr/lib/rudolf/selftest`) reads each card's kernel driver from sysfs. It fails, naming
     the card, when the image lacks that card's Vulkan driver or video decoder (amdgpu: `radeon_icd` and `radeonsi`;
     i915/xe: `intel_icd` and `iHD`; nouveau: NVK and `nouveau`; radeon: `r600`). It says whether Chromium decodes on the
     card or on the processor, and skips with no card. Checked by `iso/qt/host/selftest_t.sh` 24-28.
4. **System health shows it** (**done through item 3**). The card, its driver, Vulkan yes/no and hardware video yes/no, beside what
   the hardware check already measures (its frames per second).
   - System health's Self-test window shows every line of the self-test, failures first (`desktop/sec50.js`), so the `gpu`
     line is there with no change to the page. A row of its own in System health's summary, beside the hardware check's
     frames per second, is left for when that page next changes.
5. **WendigOS:** the same script in its builds (docs/plan-3.0.md). `addgpu.sh` is in `ci_release.sh`, so a WendigOS release
   built from `main` carries it with nothing more; the `kryptonite` branch gets it when `main` is next merged into it. Vulkan matters most there, for games outside Flatpak
   and for Wine.

**Not in this part:** cards newer than 6.18's drivers know (WendigOS's newer kernel is for those), and NVIDIA's proprietary
driver, which is already the `nvidia-driver` extension (built with every release and chosen in one driver manager: Part 19).

### Part 12. Choosing the system at start-up, and installing beside other systems (the owner, 2026-11-29 09:59 CST; 1.6.4's Part 4, brought back and widened)
The owner, after the question about kernel anti-cheat (Windows games whose anti-cheat runs in Windows' own kernel cannot run on
any Linux; the honest way to play them is Windows, started beside Rudolf OS): "If number 3 can be done for Rudolf in 1.6.3, and
made to cover dual/multi-boot for whatever other operating systems are on the computer (not just Windows), please implement it."

**Items:**
1. **Restart into any other system** (**built**, 2026-11-29). rudolfd's `bootmenu` lists **every** other operating system
   the firmware can start, in the firmware's own order, whichever drive it is on: Windows, a Linux (a shim, GRUB,
   systemd-boot or a kernel) or another (Haiku, a BSD...). `bootmenu/next?n=` makes one start once at the next restart
   (`BootNext`), as 1.2.5's "Restart into Windows" did for Windows alone.
   - **Left out:** this system's own entry (`BootCurrent`), Rudolf OS's, the generic `\EFI\BOOT\BOOTX64.EFI` (USB
     sticks, discs, Rudolf OS's own drive), entries with no file (the network, removable drives), and the firmware's own
     tools (setup, a shell, diagnostics, firmware updates).
   - **Where it shows:** Settings › Update and recovery › Boot menu lists them under "Other systems on this computer", each
     with its own Restart into button. The Power dialog offers the first one, on both engines (`boot30.js`,
     `rudolf-native.c` `pwr_rows`, `oneapp59.js` `do-pwr`).
   - **Secure Boot stays as it is:** the firmware checks what it starts, and nothing is enrolled for anyone.
   - **Checks:** `iso/qt/host/multiboot163_t.sh` (7/7; rudolfd compiled with its EFI variables in a folder of the test's own,
     `fixtures/bootapi.c`) and `iso/qt/shell2/boot_t.js` (13/13).
2. **Rudolf OS stays first, and says so** (already there since 1.4.1, kept). At every start, rudolfd puts the installed
   drive's "Rudolf OS" entry first again when another system's update has moved its own ahead (`boot_entry`, System health
   says what changed). With item 1, choosing another system is a choice made in Rudolf OS each time, never a change of the
   order.
3. **Installing beside other systems on the same drive** (not built; the design of 1.6.4's Part 4, widened to any system):
   - **Room is made in the other system first.** Windows' Disk Management, or the other Linux's own tools. Rudolf OS never
     resizes or writes to another system's partition.
   - **The installer works with a GPT drive's free space,** shown by name, size and kind (EFI system partition, Microsoft
     reserved, Windows, Linux, swap, recovery, free). It offers only a free area of at least 16 GB, and writes one new
     partition there (RUDOLFDATA).
   - **The size is the person's to choose** (the owner, 2026-12-01 16:19 CST: "Is it possible to set it up so that the user
     can select the amount of disk space they want to partition and encrypt for Rudolf? If so, can this value be changed
     later?" then "Write them in with your recommendations"). The installer asks how much of the free area Rudolf OS takes:
     at least 16 GB, at most the whole area, in whole GB, the whole area offered first. RUDOLFDATA ends there and the rest of
     the area stays unallocated, **right after Rudolf OS's partition**, so it can grow into it later (1.6.4 Part 5; Part 9 before 2026-12-07). Under
     the choice, one line: "Make all the room you want in Windows first. Rudolf OS can grow later only into free space left
     right after it; space you free in Windows later lands before it and cannot be used." The dry run takes the size
     (`install.sh beside --dry-run DISK [--size GB]`), prints the two partitions' exact ends, and refuses a size under 16 GB
     or over the area (a new exit code). Encrypting the partition at install is 1.6.4's (Parts 8 and 9); 1.6.3 installs it
     unencrypted, each account's files under their own fscrypt key as everywhere.
   - **Start-up files go into the drive's existing EFI system partition,** in a folder of its own (`\EFI\rudolf\`: its shim,
     MokManager and systemd-boot). It never touches `\EFI\Microsoft\`, `\EFI\BOOT\` or another system's folder. The
     firmware gets an entry of its own ("Rudolf OS", `\EFI\rudolf\shimx64.efi`). It stops, saying so, when the partition
     is too small.
   - **Why this is a step of its own:**
     - **The installer is new.** Today's `install.sh` writes the release's whole hybrid image over the drive (whole-disk
       only).
     - **systemd-boot's configuration** lives at the EFI system partition's root (`\loader\`), where another Linux's
       systemd-boot keeps its own. Rudolf OS's must move to a place of its own (its entries in the bundle, or a
       configuration read from `\EFI\rudolf\`) without breaking the stick's and the whole-disk install's.
     - **It needs a QEMU check with two systems on one drive** (one of them Windows' evaluation image, or a Linux), and the
       owner's check on the Asus desktop with Windows still starting afterwards.
   - **Not in this item:** resizing anything, a BIOS/MBR drive, repairing a system that does not start, and another
     system's files from Rudolf OS.
   - **Step 1, the reader (built, 2026-11-29):** `rudolf-gpt` (iso/sys/rudolf-gpt.c, read only, nothing mounted): `list DISK
     [MIN_MIB]` (the partitions by kind, the free areas from a whole MiB), `esp DISK N` (an EFI system partition's free
     clusters and the folders in its `\EFI\`) and `fat FILE` (a FAT image's files: the release's `efi/efiboot.img`). The GPT
     is believed only when both headers and both copies of the entries check and agree; a damaged table, a FAT that does not
     add up, or a loop in a folder's clusters is said (`bad WHY`) and offers nothing. `iso/qt/host/gpt163_t.sh` (18 cases,
     about 3 s: made-up drives, and tables and file systems made by sgdisk, mkfs.vfat and mtools; strace shows every file
     opened read-only), workflow `gpt-check.yml`. Found first on branch `gpt-reader-found` (no session that wrote it could be
     reached), reviewed and reworked here: the backup table was not checked, a header's first usable sector was not bounded,
     and its test summed a 256 GB image.
   - **Step 2, the plan as a dry run (built, 2026-11-29):** `install.sh beside --dry-run DISK` (`beside.sh`; `install.sh beside`
     goes there before anything of the whole-disk install runs, and without `--dry-run` it refuses: not built). From
     rudolf-gpt alone (nothing mounted): every partition by kind, left as it is; the largest free area of 16 GB or more;
     the one EFI system partition, its free room and folders; this Rudolf OS's start-up files measured from its own
     `efiboot.img` (shim, MokManager, the menu, `rudolf.efi`, `recovery.efi`, the certificate, the menu's files, in the target's
     clusters, plus the largest file once more, as an update writes each new file beside the old one: about 39 MiB with
     today's two 13 MB kernels); then what would be written (partition N, RUDOLFDATA, in the free area; the one new entry in
     both copies of the table; `\EFI\rudolf\`; a firmware entry "Rudolf OS" first) and what never is. Refusals, each in plain
     words with its own exit code (20-31): not UEFI, MBR, empty, damaged, hybrid MBR, no or two EFI system partitions, no
     room (BitLocker named), the EFI system partition unreadable or too small, Rudolf OS already there (RUDOLFDATA or
     `\EFI\rudolf\`), the drive it runs from, a start-up image lacking a file. `iso/qt/host/beside163_t.sh` (19 cases:
     Windows' layout, a Linux made by sgdisk with Ubuntu's and another systemd-boot's folders, every refusal; checksums and
     strace show nothing opened for writing and no writing tool started; the start-up image made by `mkimage.py fat` from
     the real menu files; also passed under busybox's shell and tools), in `gpt-check.yml`. A Windows 100 MB EFI system
     partition usually has 60-70 MB free, so today's files fit with an update's room; a fuller one is refused.
   - **Step 3, where Rudolf OS's menu keeps its configuration on a shared drive (a design: the owner's choice, nothing built).**
     - **What is so today** (read in the repository, 2026-11-29). The firmware starts shim; Ubuntu's shim (15.8, pinned in
       `iso/boot/sb/parts.txt`) starts `grubx64.efi` from **its own folder**, which is Rudolf OS's systemd-boot signed with
       the Rudolf key (`mkefi.sh`). systemd-boot 255 (the pinned one) reads its settings only from the root of the partition
       it was started from: `\loader\loader.conf`, `\loader\entries\*.conf` (and `\EFI\Linux\*.efi`). No setting moves them.
       The stick, the whole-disk install (partition 2) and every update (`bootfiles.sh` writes NAME.new beside each file,
       then renames it) use one layout, `efi/efiboot.img` (about 27 MiB: shim, MokManager, the menu, `\EFI\rudolf\rudolf.efi`
       and `recovery.efi`, the certificate, `\loader\`). Rudolf OS's `loader.conf` has `auto-entries yes`, so on a partition
       that holds `\EFI\Microsoft\Boot\bootmgfw.efi` its menu offers Windows by itself.
     - **The problem.** In an EFI system partition shared with another system, `\loader\` is not Rudolf OS's: another Linux's
       systemd-boot (Arch, Fedora's sd-boot, Pop!_OS, `bootctl install`, kernel-install's `<machine-id>-*.conf`) keeps its
       own `loader.conf` and entries there, and both menus would read the same files: one `default`, one `timeout`, each
       menu listing the other's kernels, and either system's updates rewriting what the other reads. Writing there is writing
       in another system's folder, which item 3 never does.
     - **Option A: share `\loader\`** (Rudolf OS's entries as `rudolf-*.conf`, its `loader.conf` only when none is there).
       Rejected: it writes in a folder another system owns, and the two menus still mix.
     - **Option B: a small EFI system partition of Rudolf OS's own, inside the free area** (256 MiB from the area's start,
       then RUDOLFDATA in the rest; GPT type EFI system partition, label RUDOLFBOOT). The release's start-up image goes into
       it unchanged, so `\loader\` is at the root of a partition that is Rudolf OS's alone, exactly as on the stick and the
       whole-disk install, and `bootfiles.sh`, `espcheck`, Recovery and updates keep working with only the partition's number
       found differently. The firmware entry "Rudolf OS" names that partition (`HD(N,GPT,<its GUID>,...)/\EFI\BOOT\BOOTX64.EFI`,
       as the whole-disk install's names partition 2 today).
       - For: **not one byte of the other system's EFI system partition is written** (a test can checksum it whole before and
         after); no shared folder, no "too small" refusal (Windows' 100 MB one is often nearly full); removing Rudolf OS is
         deleting its two partitions and its entry; the stick's and the whole-disk install's start-up are not changed at all.
       - Against: two EFI system partitions on one drive. The UEFI specification allows it, and Windows writes only to the one
         it started from, but Microsoft's own setups make one per drive, so a Windows feature update and the firmware's
         fallback (`\EFI\BOOT\BOOTX64.EFI` when every entry is lost: it is expected to find Windows' partition first) are
         what the QEMU and Asus checks must watch. Rudolf OS's menu no longer finds Windows by itself (systemd-boot looks only
         on its own partition): the choice of another system is item 1's Restart into (Settings, the Power dialog) and the
         firmware's own boot menu (ASUS F8), and later, if wanted, a menu entry per system made by a small Rudolf-signed
         program that sets `BootNext` and restarts (not built; it would take nothing of the other system's).
       - The dry run (step 2) would then plan two partitions and read the shared EFI system partition only to list its
         folders; the two-EFI-partitions refusal stays for drives that had two before.
     - **Option C: Rudolf OS's own systemd-boot reads its settings from beside itself** (`\EFI\rudolf\loader\` when it was
       started from `\EFI\rudolf\`, `\loader\` when from `\EFI\BOOT\`, so one binary serves the stick, the whole-disk install
       and the shared partition, never falling back to the other's `\loader\`). One new partition (RUDOLFDATA), the files in
       `\EFI\rudolf\` of the shared EFI system partition, and Windows found by the menu itself.
       - Against: systemd-boot built from source with a patch of Rudolf OS's own instead of Ubuntu's pinned package, kept in
         step with every systemd release and signed with the Rudolf key (a security-critical program the project then
         maintains); the files need the shared partition's room (about 39 MiB with an update's, refused when there is not);
         and writing in another system's EFI system partition at all, even in a folder of its own.
     - **Option D: no menu on a shared drive** (the firmware entry starts shim with `rudolf.efi` as its second stage, and a
       second entry "Rudolf OS Recovery" for `recovery.efi`). Rejected: it loses the menu's Recovery, Check and Start from
       memory entries and the timed choice, and two firmware entries are two to keep right.
     - **Not used:** the XBOOTLDR partition (systemd-boot still reads `loader.conf` only from the EFI system partition, and the
       Boot Loader Specification makes XBOOTLDR shared by every system on the drive, the same problem as A) and `\EFI\Linux\`
       (shared the same way).
     - **Recommendation: option B.** It is the only one in which no step can write to another system's start-up files: the
       promise of this item is checkable byte for byte, and nothing of the stick's or the whole-disk install's start-up
       changes. C is the fallback if the owner wants a single new partition, at the price of maintaining a patched
       systemd-boot. **The owner decides** (B, C, or another) before the writing step is built.
     - **The owner's choice (2026-11-29 14:3x CST): option B**, a start-up partition of Rudolf OS's own (asked as "B: a
       small 256 MB start-up partition of Rudolf OS's own ... so nothing in the other system's EFI partition is ever
       written", answered "B: own partition").
   - **Step 4, begun (2026-11-29, session): the table writer, and the dry run planning option B.**
     - **`rudolf-gptadd`** (iso/sys/rudolf-gptadd.c), a program of its own, so the reader keeps its promise that nothing in
       it writes: `rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --add FIRST:LAST:esp|linux:NAME [--add ...] [--dry-run]`.
       - It writes only if the table is exactly the plan's: the two checksums the dry run printed, which `rudolf-gpt list`
         now prints as its `table` line.
       - It checks the table whole, as the reader does, and the backup's entries byte for byte against the primary's.
       - It adds one or two partitions, each on whole MiB, inside the usable area, over nothing, into the lowest empty
         entries, each with a new version 4 GUID. It changes only those entries, both headers' entries checksum and the
         headers' own checksums. It writes the backup copy first and flushes it, then the primary, then reads both back
         and compares every byte with what was meant.
       - A block device is opened O_EXCL, so a drive with a partition in use is refused by the kernel itself.
       - **In the image, called by nothing yet** (2026-11-29: the release's own check builds every `sys/*.c`, so that updates
         carry each program, and stopped the 1.6.3b build without it): built hardened in `ci_release.sh`, `mkrootfs.sh` and
         the ARM64 check, like `rudolf-gpt`. It needs root and a drive's write access; no request of rudolfd's reaches it
         until the install step is built.
     - **`iso/qt/host/gptadd163_t.sh`, 20 cases:**
       - Windows' layout gets its two partitions, and only the four sectors holding the headers and the new entries change.
       - libblkid (`partx`) and `rudolf-gpt` read the new table, and `sgdisk -v` verifies it on CI.
       - Every refusal leaves the drive byte for byte as it was: a table other than the plan's, each kind of damage, an MBR,
         a hybrid MBR, a partition over Windows' by one MiB, off whole MiB, outside the usable area, the two over each
         other, no empty entry of 128, a kind or name it does not take, a third partition.
       - `--dry-run` opens the drive read-only (strace).
       - 4096-byte sectors, on a loop device (root).
       - A table made by sgdisk (another Linux's), on CI.
     - **The dry run plans B** (`beside.sh`):
       - **What it plans:** RUDOLFBOOT (256 MiB, an EFI system partition, this Rudolf OS's start-up image whole, as on the
         stick) at the free area's start, and RUDOLFDATA in the rest. The firmware entry "Rudolf OS" is for
         `\EFI\BOOT\BOOTX64.EFI` on RUDOLFBOOT.
       - **The other system's EFI system partition** is only read, for its folders and for a `\EFI\rudolf\` already
         there. Its room no longer matters, so Windows' nearly full 100 MB one is no longer refused.
       - **New refusal:** a start-up image larger than RUDOLFBOOT.
       - **Its last line before the verdict** is the table it read (`table HDR:ENTRIES`), which the writing step will
         pass to `--expect`.
       - **Tests:** `beside163_t.sh` follows (cases 1-4 and 12 rewritten; it runs on CI, which has sgdisk, mkfs.vfat and
         mtools); `gpt163_t.sh` 12/12 here, with the reader's new line counted.
   - **Step 5, built (2026-12-01): the start-up finds Rudolf OS's partitions beside another system, and a third partition.**
     - **What the plan missed** (found reading the start-up, 2026-12-01). The start-up (`initramfs/init`) looks for its boot
       image (`rudolf/id`, the boot-files-only marker, the release list) at a drive's **first partition or the whole drive**,
       and for RUDOLFDATA at **partition 3**; Replace the boot files, the start-up file switch (Part 13, item 8), espcheck and
       rudolfd's firmware entry take the EFI system partition to be **partition 2** of an **MBR** drive. Beside Windows,
       Rudolf OS's partitions are numbered after Windows' four (5, 6, 7), on a **GPT** drive: none of them would be found.
     - **The third partition, RUDOLFMEDIA** (128 MiB, between RUDOLFBOOT and RUDOLFDATA): the release's boot image
       (`boot.iso`, boot files only, about 44 MB) written into it whole, ISO 9660, exactly as a stick's partition 1 holds one.
       The start-up then finds a boot-files-only image as on every installed drive and behaves exactly as it does there (the
       system from RUDOLFDATA's slots; a factory reset keeps the installed system). The boot image cannot live as a file in
       RUDOLFBOOT: the start-up would have to keep RUDOLFBOOT mounted for it, while Replace the boot files and the start-up
       file switch write into that same partition. It is still option B: nothing is written in the other system's
       partitions, its EFI system partition included.
     - **Found by what they are, on the drive in question** (never by number), Install here's layout looked for first exactly
       as before:
       - **the start-up:** boot images in partitions other than a drive's first (ISO 9660) are looked at after the first
         partitions and before whole drives; RUDOLFDATA on the image's own drive by its label, whatever its number; every scan
         of RUDOLFDATA partitions takes these too; the EFI system partition the start-up file switch and staged boot files
         write into is the drive's RUDOLFBOOT when it has one;
       - **Replace the boot files** (`bootfiles.sh`): the files go into RUDOLFBOOT; the area at the drive's start is the
         other system's and is **never rebuilt** (refused before anything, and never as the "no room" fallback);
       - **espcheck:** checks the start-up files in RUDOLFBOOT itself (Install here's layout keeps them inside the image);
       - **rudolfd's firmware entry:** `HD(N,GPT,<RUDOLFBOOT's GUID>,start,size)/\EFI\BOOT\BOOTX64.EFI`, the partition and
         never the drive alone (the firmware would start the drive's first EFI system partition, the other system's); first
         in the order, the other system's entries kept.
     - **Checks:** `iso/qt/host/besidelayout163_t.sh` (12 cases, real loop drives made with partx: a Windows layout with Rudolf
       OS's three partitions beside it, and Install here's; rudolfd in a private mount namespace with a stand-in `/sys` and EFI
       variables); `fwswitch163_t.sh` and `ownimg163_t.sh` follow; the start-up's other tests unchanged.
   - **Step 6, built (2026-12-01): the install itself, `install.sh beside DISK [--size GB]`** (`besideinst.sh`):
     1. the plan again, now (every refusal of the dry run stands), the size taken; the power checked;
     2. the release: the newest at this computer's update address, downloaded and checked as Make a USB stick does
        (`rudolf-update stick-fetch`: its signed list, its layers, its own `boot.iso`), the official recovery system beside it,
        its boot image's start-up files signed as they must be (`bootfiles.sh verify`). So the new drive's start-up files and
        its system are one release's, and it starts with no handover. Nothing of the drive is written before this is all right;
     3. the drive: nothing on it in use;
     4. the table: `rudolf-gptadd --expect` the plan's table, three partitions (RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA); the
        kernel told of those three only;
     5. RUDOLFBOOT: FAT, the boot image's start-up files copied in and read back;
     6. RUDOLFMEDIA: the boot image whole, read back;
     7. RUDOLFDATA: ext4 ready for encryption, the release's system copied and checked (`os_check`);
     8. the firmware entry for RUDOLFBOOT, first (`rudolfd --boot-entry beside PART`).

     A step after 4 that fails takes the three out again (`rudolf-gptadd --remove`, which takes out **only** an entry named
     RUDOLFBOOT, RUDOLFMEDIA or RUDOLFDATA of Rudolf OS's kinds, so no other system's partition can be taken out this way),
     leaving the drive byte for byte as it was. `rudolf-gptadd` adds up to three now. **The size:** the dry run's
     `--size GB` (whole GB of 1024 MiB, as Windows' Disk Management counts them): from 16 GB to the free area after
     RUDOLFBOOT and RUDOLFMEDIA, the rest left free right after RUDOLFDATA.
     **Checks:** `besideinst163_t.sh` (a real loop drive laid out as Windows lays one out, the release stood in for: the
     refusals before anything is written; a failed step putting the drive back byte for byte; on GitHub's runner, which has
     FAT and ISO 9660, the whole install, Windows' partitions unchanged, and the start-up's helpers finding the three);
     `beside163_t.sh` (the size, three partitions), `gptadd163_t.sh` (three; `--remove` and its refusals),
     `besidelayout163_t.sh` (`--boot-entry beside`).
   - **Step 7, built (2026-12-01): "Remove Rudolf OS from this drive"**, `install.sh beside --remove DISK --yes`
     (`besiderm.sh`), from a USB stick (a drive's Rudolf OS cannot take itself out while it runs from it):
     1. the drive: GPT, its table trusted, Rudolf OS's three partitions found by their table entries' **name and kind**
        (a partition merely named RUDOLFDATA, of another kind, is not taken for one); nothing on them in use;
     2. the firmware's entries for its RUDOLFBOOT taken out (`rudolfd --boot-entry unbeside DISK`: only entries titled
        "Rudolf OS ..." whose path names that partition's GUID; every other entry kept, the order kept without them);
     3. the start of each of the three cleared (their file systems no longer seen there; the accounts' folders were
        encrypted and stay unreadable);
     4. their entries out of the table (`rudolf-gptadd --remove`, only those three), the kernel told of them only.
     The table is then exactly the one before Rudolf OS was installed, and the other systems' partitions byte for byte as
     they were. It says the space is unallocated and that Windows' Extend Volume reaches it only when nothing lies between,
     never promising it. **Checks:** `besiderm163_t.sh` (9 cases: every refusal changing nothing, the removal, the table and
     Windows' partitions as before); `besidelayout163_t.sh` 13b (`--boot-entry unbeside`).
     - **Left of the writing step, in order:**
       1. ~~`install.sh beside DISK [--size GB]` itself~~ (step 6, built): the dry run again (with the chosen size), `rudolf-gptadd`, `partx -a` for exactly the two, the start-up
          image into RUDOLFBOOT, RUDOLFDATA made and the system written into its slots, then the firmware entry (rudolfd's
          `boot_entry`, `HD(N,GPT,...)`), each step checked;
       2. ~~"Remove Rudolf OS from this drive"~~ (step 7, built);
       3. ~~Settings' page on both engines through a narrow rudolfd request~~ (step 8, built, 2026-12-01): Update and
          recovery's **Install beside…** on the computer's own drives with other systems (never the stick it runs from, a
          removable drive or a drive without other systems) and **Remove Rudolf OS from this drive…** on one with Rudolf OS
          beside others (`desktop/beside63.js`). The plan shown whole (without install.sh's lines), the size chosen from its
          range and the plan read again with it, the install and removal confirmed and run as a job with their messages.
          rudolfd: `install/beside-plan` (a GET, read only), `install/beside` and `install/beside-remove` (POST, the disk's
          name twice, and **an administrator's name and password checked by rudolfd itself**, when there are accounts: a
          stick before its setup has none, as for Install here), `api_beside`; the drives helper's `beside-plan`,
          `beside-install`, `beside-remove` (the disk and the size checked again). Native: its drive rows have both buttons
          and open the page's own windows in a page of one action (`storgo beside DISK`, `storgo besiderm DISK`, allowed by
          the shell), so they look and work the same. **Checks:** `beside63_t.js` 10/10, `admincheck163_t.sh` 20/20 (cases
          14-19), `besidehelper163_t.sh` 4/4; `confinepure.py`, `winapi.py` updated.
       4. the QEMU check with two systems; **built and run (2026-12-02, the scheduled session; PR "beside-qemu")**:
          `iso/qt/sb/beside63_q.py`, `.github/workflows/beside-qemu-check.yml` (manual dispatch and its own branch's pushes;
          nothing published). Built from this tree, so it waits on no published beta: this tree's kernel with its built-in
          start-up (`testkernel.sh`, as bring-check.yml's bitlocker job builds it), start-up files made by the release's own
          writer (`mkdisc.sh BOOT_ONLY=1`, `mkefi.sh`, the pinned shim and systemd-boot: `iso/qt/sb/sbparts_pinned.sh`)
          signed by a **test** Secure Boot key made in the run and deleted as soon as they are signed, its certificate in
          OVMF's db beside Microsoft's (as `recovery_sb_t.sh` does); the newest beta's layers and signed release list, checked
          block by block by the start-up with Secure Boot on. A 24 GB drive laid out as Windows lays one out (ESP with a
          stand-in `\EFI\Microsoft\Boot\bootmgfw.efi`, `winstub.c`, signed by the same test key as Windows' is by
          Microsoft; MSR; C: and the recovery partition, both NTFS), free space after it, and the firmware's "Windows Boot
          Manager" entry first. **What ran and passed** (41/41 in a rehearsal under QEMU's TCG with the newest beta's own kernel, 2026120202, whose
          start-up is this tree's; the workflow's run with this tree's kernel is in the PR):
          - from a USB stick (the boot image and RUDOLFDATA as Make a USB stick lays it out), Secure Boot on and the kernel
            locked down: the plan (a dry run), then `install.sh beside /dev/nvme0n1 --size 16` with this tree's scripts,
            `rudolf-gpt` and `rudolf-gptadd`: RUDOLFBOOT (5), RUDOLFMEDIA (6), RUDOLFDATA (7, 16 GB); the firmware's entry
            "Rudolf OS" first, naming partition 5's GUID; Windows' entry kept;
          - restarted from the drive alone: the firmware started the "Rudolf OS" entry, shim and the menu from RUDOLFBOOT,
            the start-up found RUDOLFMEDIA and RUDOLFDATA by their names (`/etc/rudolf/media` nvme0n1p6, `persist` nvme0n1p7),
            slot a in the same kernel (no handover), every layer checked, the desktop up (its start's `desktop-up`);
          - `grow.sh plan` and `grow.sh apply 1` online: the partition 1024 MiB longer, its start unchanged, ext4 grown to
            fill it; after a restart the same, the desktop up again;
          - the stand-in Windows started from its own entry with Secure Boot on (BootNext, as Restart into sets it), and the
            firmware then started Rudolf OS again, first in the order, BootNext used once;
          - from the stick again (chosen once with BootNext, as from the firmware's boot menu): `install.sh beside --remove
            /dev/nvme0n1 --yes`, the firmware's Rudolf OS entry gone and Windows' kept, and the **partition table byte for
            byte as before the install** (MBR, both headers and entries);
          - Windows' four partitions byte for byte as they were (SHA-256 on the host) after every start.
          **Found and fixed (same PR):** `grow.sh apply` told the kernel the new size with `partx -u`, which the base layer
          does not have: every online grow stopped after its table ("will be grown at the next start", exit 8) and the file
          system stayed as it was. `rudolf-gptadd DISK --tell N` (BLKPG_RESIZE_PARTITION, RUDOLFDATA only, nothing written)
          does it now, partx only where there is one (`gptadd163_t.sh` 21-22, `grow164_t.sh` 7). And the self-test's
          `listeners` line failed on the beta: the list of listeners did not name rudolfd's extensions' update address
          (127.0.0.1:8731, Part 7) or PipeWire's two sockets (Part 9); both are named now, and `listeners59_t.sh` checks
          every port rudolfd binds and PipeWire among the daemons (3c, 4); the QEMU check puts this tree's list in place and
          judges the line (5b).
          **Not tested in QEMU, and why:** a real Windows (its boot manager, BitLocker, Fast Startup, a Windows update
          rewriting its ESP or the boot order: the stand-in only prints a mark and restarts); the real release's own
          signatures on the start-up files (the test key stands in, so `bootfiles.sh verify`, which refuses it, is stood in
          as `besideinst163_t.sh` does, and the self-test's `startfiles` line says they are not the official ones); the
          download (`stick-fetch`, `recovery-fetch`: the release is on the stick); the tree's kernel loading the release's
          own modules (each build signs its own: nothing here needs one); updates, roll back and Recovery mode on such a
          drive; the Settings page's buttons (`beside63_t.js` covers them); a firmware other than OVMF (OVMF rewrites
          BootOrder from QEMU's bootindex and drops entries it was not given: so the stick is chosen with BootNext after
          the first start); a drive of 4096-byte sectors.
       5. the owner's check on the Asus desktop.
   - **What the writing step needs** (after the owner's choice; Claude's, as it is Secure Boot and start-up):
     - the plan re-read at write time and compared with the dry run's (the table's both CRC32s, the free area, the EFI system
       partition's folders): anything different stops it, nothing written;
     - a GPT writer that adds one entry (two with B) to both copies and changes nothing else (a test compares every other
       byte of the table, and of every other partition, before and after), then RUDOLFDATA as the installed system's slots
       (the boot-files-only layout of 1.5.3 and 1.6.0 Part 16) and the start-up files (B: the image into Rudolf OS's own
       partition; C: `\EFI\rudolf\` file by file, each checked, as `bootfiles.sh` does);
     - the firmware entry through rudolfd's `boot_entry` (`HD(N,GPT,...)` for a GPT drive), kept first by item 2;
     - "Remove Rudolf OS from this drive" (its partitions, its entry; the space left unallocated);
     - Settings' page on both engines, through a narrow rudolfd request (then `confinepure.py` and `winapi.py --update`);
     - **a QEMU check with two systems on one drive:** OVMF with Secure Boot on and Microsoft's keys (`OVMF_VARS_4M.ms.fd`,
       in sb-parts), a drive laid out as Windows lays one out with a stand-in `bootmgfw.efi` that prints a mark (no Windows
       files), or a Linux with its own systemd-boot: install beside, then every other partition's checksum unchanged (with B,
       the shared EFI system partition's too), Rudolf OS starts, updates, rolls back and starts Recovery, the other system
       still starts from the firmware's entry, and removal leaves the drive as before;
     - **the owner's check on the Asus desktop**: back up and note the BitLocker key; Shrink Volume; the dry run; the install;
       Rudolf OS and **Windows still starting** (from the menu or Restart into, and from F8); a Windows update, then Rudolf OS's
       next start; removal and Extend Volume back. **Extend Volume may be greyed out** (2026-12-01): Windows extends only
       into space directly after its own partition, and most Windows 10 and 11 computers have Windows' recovery partition
       there, between Windows' and Rudolf OS's partitions. Removal still leaves the space unallocated; the check notes
       whether Extend Volume worked, and "Remove Rudolf OS from this drive" says so in plain words rather than promising
       it. Rudolf OS never moves or deletes Windows' recovery partition.
4. **Secure Boot stays on for every system,** Rudolf OS through Microsoft-signed shim, as now. Rudolf OS never touches the
   firmware's own keys, so Windows keeps Secure Boot (which some games' anti-cheat requires) and so does any other system.

## Steps
- Part 0: first.
- Part 3: first, after 1.6.2 is stable.
- Part 1: after 1.6.2 is stable; WordPro first.
- Part 2: after 1.6.2 is stable.
- Part 4: after 1.6.2 is stable.
- Part 5: last, after 1.6.2 is stable.
- Part 6: after Part 3 (native Settings), before the Office apps if the owner wants it sooner.
- Part 7 (option C): step 1 (Oracle's own password manager) early; step 2 (extensions in a Chromium window opened from
  Oracle, with about:safety) after it.
- Part 8: alongside the others; each item its own PR.
- Part 10: any time after 1.6.2 is stable, when the owner wants it; item 1 first, then 5 (install from an archive) if that is the
  one that matters most; each item its own PR.

### Part 13. A start that always reaches a desktop, and defaults chosen from the hardware (the owner, 2026-11-29 20:38 CST)
The owner, after a Dell Latitude 5400 (Intel UHD 620) on 1.6.3b never brought its Chromium desktop up, with "games and the
desktop" chosen for the graphics card, and Recovery mode (Chromium too) no way back: "It may be possible to implement a check
at first-time startup for the values that would normally appear in the "about" page ... This would allow the OS to determine
which desktop engine is most appropriate for startup (can be changed later by the user like normal), and which should be
applied by default to the stable recovery mode." Answered with the plan below; the owner: "Yes".
The principle: the hardware's facts choose where a computer starts; a short trial on the computer itself confirms each risky
choice, and gives way within the same start when it fails. No list of hardware can promise a choice works (the UHD 620 is
among the best supported chips there are), so no choice may be one a computer cannot get out of.
1. **A hardware profile at the first start** (**built**, 2026-11-29, PR "start-hw-profile": session `hw_profile`, `/persist/etc/rudolf-hw-profile`, a System health line): the processor and its threads, memory, the graphics card (vendor,
   PCI ID, driver), Vulkan and video decoding (the self-test's `gpu` line), a virtual machine or not; kept once on the data
   partition and shown in System health. From rudolfd's `info` and the self-test, which About already reads: no fastfetch.
2. **The defaults it picks** (**built**, same PR: for a new installation only, marked by install.sh's `rudolf-engine-default`; Lite under 3.8 GB of memory or at two threads or fewer, otherwise the installation's Native), each changeable as now: Native where the card and memory allow it, **Lite** on
   little memory (under about 4 GB) or an old processor, Chromium only where needed; drawing on the card only for card
   families on the **checked list** (AMD's so far, from the Vivobook), every other "games and Linux apps" until checked.
3. **Every risky choice on trial, with its fallback in the same start** (**built**, 2026-11-29, PR "start-never-stuck"). Chromium's
   own GPU watchdog is off (`--disable-gpu-watchdog`), so a hung GPU process is never noticed by Chromium; the session does:
   - Chromium drawing on the card with no answer in 90 s (300 s while busy starting): software drawing for this start and the
     next ones (`/persist/etc/rudolf-chromium-card.failed`), video decoding off with it; a start cut off at the logo is caught
     at the next one (`.trying`, as Lite's trial); a choice in Settings (rudolfd's `display?mode=`, the root helper) clears both.
   - Chromium in software with no answer in 90 s (the shell's own rule first): another engine **for this start**, the person's
     choice kept: Native once set up, else Lite (the same page, its setup wizard included); nothing left, Chromium again.
   - Each said in System health.
   - **Automatic draws on AMD's cards only**, and **Intel's get no Chromium/WebKit video decoding**, until checked on real
     hardware (`gfx_auto`, `GPUVA`).
4. **Recovery mode on the safest settings, and a way out of its own engine** (**built**, same PR): it already ignores every saved
   choice (software drawing, no shell, no Lite or Native as its engine); now, if its Chromium does not answer, the same rescue
   gives it Native (or Lite) for that start.
5. **The checked list grows** (**built**, same PR: `usr/lib/rudolf/gfx-checked`, one framebuffer name prefix a line, `amdgpu` today; Automatic reads it): each hardware session's result adds a card family, so the defaults improve
   without guessing.
6. **The faults the Dell found, at the start-up** (**built**, 2026-11-30, PR "start-same-image"):
   - **Two drives with the same image** (a stick and the drive installed from it, the firmware's entry not saying which kind
     it started from): the start-up (`initramfs/init` `find_media`) now finds every drive with this image and takes the first
     whose drive has its own RUDOLFDATA, else the first after 2.5 s more for a stick to appear. The Dell's internal drive (its
     install without RUDOLFDATA) was taken first, so the stick's files ran with the drive's image and Install here refused
     the drive as in use.
   - **The image and the files on two drives** is said in System health at every such start (session `persist_where`), with
     what to do; not for a disc, nor Recovery mode from a stick (meant to use this computer's own files).
   - **Install here without RUDOLFDATA: the cause found from the code** (**built**, 2026-12-02, PR "install-rudolfdata-checked";
     a scheduled session, without the Dell). install.sh wrote the new table, then `blockdev --rereadpt DISK 2>/dev/null || true`,
     `sleep 2; mdev -s`, and only `[ -b DISK3 ]`. While **any old partition of the drive is open**, the kernel refuses to re-read
     the table (EBUSY: `disk_scan_partitions`, any open partition) and keeps the drive's OLD partitions; the error was thrown
     away, the old partition 3 (on a drive Windows laid out, its C:, about 117 MiB in) passed `[ -b ]`, and mke2fs, the
     system's copy and its byte-for-byte checks all went into it; Install here said "Rudolf OS is installed". At the next start
     the kernel read the new table: partition 3, right after the image, had no RUDOLFDATA. **Reproduced** with 1.6.2's own
     install.sh (`iso/qt/host/fixtures/install-1.6.2.sh`; 1.6.3's lines were the same) on a loop drive laid out as Windows
     lays one out (`iso/qt/host/rudolfdata163_t.sh` cases 1-4): rc 0 and "installed"; at the next start no RUDOLFDATA as
     partition 3, the start-up's own `med_data` finds none, and RUDOLFDATA's superblock sits where Windows' C: began; the same
     install with nothing held is right. A real fault, now fixed; but **probably not the Dell's**: the owner, 2026-12-02: the
     Kingston "was wiped completely of Windows before anything with Rudolf was done". A first Install here onto a blank drive
     has no old partitions to hold, so this cause needs an earlier write to the Kingston (a second Install here, or something
     else), which is not known. Candidates for a holder, kept for any drive with old partitions: Bring your files
     (`bringfiles.sh close` ignores a failed `umount` and a failed BitLocker close; a mapping `/dev/mapper/rbl-*` is not a
     `/dev/sda*` line in /proc/mounts), a program with a partition open, swap.
     **Still open for the Dell:** what was seen ("only 2 partitions", the start-up taking the Kingston's image first, which
     scans `sd?1` first) reads most like the bare disc image with no partition 3: steps 1-2 of Install here and none after.
     That is what an install cut off after the image's copy leaves (the laptop was unplugged at 37 % that evening; the power
     check before erasing came only with Part 17), or an image written straight to the drive. Neither says "installed". Waits
     on the owner's memory: how many times Install here ran on the Kingston before it was found so, whether its last
     message was "Rudolf OS is installed", and whether anything else (Rufus, Make a USB stick) ever wrote to it.
     **Ruled out, with the evidence:**
     - *The kernel not seeing partition 3 yet when mke2fs runs:* never silent: with no node install.sh stopped with "The new
       data partition did not appear" (exit 6); with an old node it is the cause above.
     - *NVMe versus SATA names:* install.sh's partition 3, Replace the boot files' and the start-up's (`part3`, `med_data`) are
       the same for sda, nvme0n1, mmcblk0, loop and vd drives (case 13); the Dell's Kingston is SATA (sda).
     - *An interrupted step reported as success:* the page reads the job's exit status; every step after the image is under
       `set -e` or checked; a job cut off (power, a crash) never writes 0. Step 1's `dd | tail -1` hides dd's status, but
       step 2 compares the copy byte for byte from the drive.
     - *Errors swallowed:* the re-read's `|| true` is the cause's enabler (gone). Found besides: keepfiles.sh's mke2fs check
       had slipped into a comment (Keep files on this drive, not Install here; fixed), and `bringfiles.sh close` ignores
       its failures (now caught by the check below).
     - *A later start, a handover, Replace the boot files, espcheck or Recovery writing over or relabelling it:* none can.
       The only writers of a drive's table after Install here (bootfiles.sh `write_area`/`area_into`, `layout_apply`) keep
       entry 3; the start-up's staged files (since 1.6.0), espcheck (through `bootfiles.sh stage`/`files`) and item 8's
       `fw_switch` write files into the EFI system partition only; Recovery writes nothing; nothing but install.sh,
       keepfiles.sh and besideinst.sh runs mke2fs, and nothing runs tune2fs or e2label. (Two drives with one image and
       another drive's RUDOLFDATA used were consequences, fixed in item 6's first two points.)
     **The fix (install.sh, layout.sh):** before anything is erased, the kernel must be able to re-read the drive's table
     (`layout_free`: no holder such as a BitLocker mapping, no swap, a re-read not refused as busy, three tries): else "DISK is
     in use: … Nothing was changed." (exit 4). After the table is written, the kernel's partition 3 must start and end where
     the table puts it, with its device node (`layout_reread`, eight tries a second apart), before mke2fs runs; a failed
     mke2fs or mount is said. After the copy, read back from the drive itself (cache dropped), as its next start will see it
     (`layout_verify`): table entry 2 the EFI system partition, entry 3 RUDOLFDATA's, and at entry 3's start the ext4 file
     system RUDOLFDATA whose UUID is the one just filled; a system copied onto it whole (its good slot complete). Only then
     "Checked: … is RUDOLFDATA, where the partition table puts it" and "installed". Every failure after the image is written
     ends with "Rudolf OS was NOT installed on DISK: why" and the drive's start cleared (`layout_spoil`: its table and the
     image's identity, and the new file system's start), so a half-made drive never starts and is never taken for an
     installed Rudolf OS; os_copy's and os_carry's failures clear it too. Each refusal or failure keeps what the kernel saw
     (`layout_diag`: the drive's partitions as the kernel has them with their holders, the table on the drive, mounts, swap,
     loop devices, the kernel's messages) in `var/log/install-DISK.txt` on the running drive's RUDOLFDATA, named in the
     message and in System health. Make a stick goes through the same checks.
   - Checks: `iso/qt/host/rudolfdata163_t.sh` 17/17 (gpt-check.yml, as root; where the kernel reads MBR and GPT tables itself,
     as on GitHub's runner, a partition is held open for real; elsewhere partx plays the re-read); `layout_t.sh` 7/7,
     `mkstick_t.sh` 39/39, `ownimg163_t.sh` 15/15, `setupguard163_t.sh` 13/13, `startsafe163_t.sh` 25/25,
     `handover163_t.sh` 24/24, `nativedefault60_t.sh` 13/13, `roothelpers161_t.sh` 90/90, `besideinst163_t.sh`,
     `besidelayout163_t.sh` as before.
   - **For the owner (hardware), when a drive with old partitions is next installed** (the Dell or the Vivobook):
     1. A drive holding Windows (or any old partitions): Install here either installs and its last lines say "Checked: … is
        RUDOLFDATA, where the partition table puts it", or refuses at once with "… is in use … Nothing was changed". After
        the first start without the stick, Settings › Update and recovery › Check this drive's start-up says all is right.
     2. If it refuses: what the computer saw is in `var/log/install-sda.txt` on the stick's RUDOLFDATA (Settings › System
        health names it); its "holders:" and "mounts" lines say what held the drive. Then restart from the stick and press
        Install here again.
     3. **If a drive is ever found without RUDOLFDATA again, before anything is wiped:** keep the stick's
        `var/log/install-*.txt` and `var/log/health.log` (its RUDOLFDATA), a photo of Install here's messages, and from the
        stick's Terminal (as administrator) the output of `cat /proc/partitions`, `ls /sys/block/sda/sda*/holders`,
        `grep -E 'sda|mapper' /proc/mounts`, `cat /proc/swaps`, `dmesg | grep -iE 'sda|partition'` and
        `dd if=/dev/sda bs=512 count=1 | od -Ax -tx1`; and whether Bring your files found Windows (or BitLocker) on it.
   - Checks: `iso/qt/host/samedrive163_t.sh` 13/13 (setuprun63-check.yml); `startfall57_t.sh`, `startfall58_t.sh`,
     `startlogs58_t.sh` 13/13 each, `recoveryefi59_t.sh` 15/15.
7. **No handover the start-up can do without, and a handover that never arrives counted** (**built**, 2026-11-30, PR
   "start-no-handover"; the owner, 2026-11-30: "Even after ... wiping the data and doing a fresh install the way the
   instructions say, it's hanging on the boot without the USB"). An installed update always started by a handover (kexec)
   from the drive's start-up files to its own kernel. On the Dell the logo stayed at every restart after an update, in
   Recovery mode, and on a fresh install from a stick with updates (Install here copies them, since "setup-never-restarted"):
   every one of those starts hands over; the drive's own system, which never does, started. Nothing counted a handover that
   hung (an installed system's start has no tries), so it never gave up. Whether the Dell's kexec itself or the newer
   kernel stops is not known yet (its Last starts will say: "handing over to slot ..." with no start after it).
   - **No handover when there is no need** (`initramfs/init` `own_build`, `start_here`): a slot whose kernel is the very one
     running (its build string in the kernel file's header, as `slot_here` has compared since 1.4.2; a kernel kept from one
     release to the next is the same file) starts in this kernel, with the options its own would have had. Normal starts,
     Recovery mode and the official recovery start-up file alike; the layers are checked as before (the official key alone
     for the official recovery).
   - **The installed system's own start-up files on a new drive** (`oscopy.sh os_bootfor`, from `install.sh`): Install here
     gives the new drive the start-up files of the system it copies onto it (its release's boot image, `os_bootimg`, as Make a
     stick has since 1.5.7: the same disc ID, its kernel byte for byte the system's), file by file (`bootfiles.sh files`). The
     new drive then starts its system with no handover. Offline: said, and it hands over as before.
   - **A handover that never arrives is counted** (`os/system/handover`, `handover-fails`): the mark left before each one is
     cleared when its system writes its start (`var/log/shutdown.log`, rudolf-init's since 1.4.5, so older systems count too)
     or by a slot's own start-up. After 2 in a row the computer starts without handovers (`os/system/no-handover`): an update
     of another kernel waits, neither tried nor counted; the system that starts is one of this kernel's (the installed one,
     the previous one, the rescue system), else the drive's own when its image is this kernel's; only with none of those, the
     handover still (the last resort). System health says it at each start, with what to do.
   - **The way out** (rudolfd `sys/startup-files`, `bootfiles.sh stage`): with no handovers, Settings > Update and recovery >
     Put back the official start-up files gives the drive those of the update waiting (else the installed system), from
     whichever system is running; the next start runs it in its own kernel. Never automatic (2026-11-16).
   - Checks: `iso/qt/host/handover163_t.sh` 24/24 (setuprun63-check.yml); `samedrive163_t.sh` 13/13, `startsafe163_t.sh`
     25/25, `setupguard163_t.sh` 13/13, `mkstick_t.sh` 39/39, `bootfiles_t.sh` 12/12, `recoveryefi59_t.sh` 15/15,
     `recefi60_t.sh` 12/12, `ownbuilds60_t.sh` 23/23, `roothelpers161_t.sh` 90/90 (`esprepair60_t.sh` 23/24 as on main).
   - **For the owner (hardware):** the Dell, installed again from the stick (online): it starts without the stick, and
     System health › Last starts says "starting slot ... in this kernel". If it does not: Recovery mode or the stick, then the
     Last starts' lines. Not on the Vivobook (the control machine, the owner, 2026-11-30; that rule was lifted on 2026-12-01): an update's restart on a
     computer whose handovers work is checked in QEMU (`iso/qt/sb`), and on the Dell.
- **Checks:** `iso/qt/host/startsafe163_t.sh` 25/25 (cases 18-25: the profile, the Lite choice by memory and threads, a virtual machine, the person's engine kept without the new installation's mark, once only, nothing live, install.sh's mark, the checked list) (the session's own functions: the card given up, kept, caught after a cut-off
  start, ended by an answer; the rescue to Native or Lite, set up or not, with Native or Lite failed too; the loop's calls and
  their order; Recovery not excluded; Settings clearing; Automatic and video decoding off Intel); `gfxauto163_t.sh` 16/16
  (Intel now games), `gpudec163_t.sh` 16/16, `setupguard163_t.sh` 13/13.
- **For the owner (hardware):** the Dell: a start on Chromium with "games and the desktop" comes up within about two minutes in
  software, and System health says why; Recovery mode reaches a desktop.

8. **No handover at all where the drive can do without one** (**built**, 2026-11-30, PR "start-no-kexec"; the owner, 2026-11-30:
   "Go ahead and write the fix and pull request so it can be tested", answering whether every update should write its own
   start-up files, which **reverses the 2026-11-16 rule that start-up files are never changed by themselves**). In QEMU on
   the published releases (iso/qt/sb/t163h_t.py, #834) the handover and 1.6.3's own system both work on SATA and NVMe; the
   Dell's hang is the Dell's own (its storage controller or its graphics after kexec, not yet known). So an installed system
   is started by the firmware with its own kernel, as the drive's own system always is:
   - **Each system's start-up file kept beside it** (`usr/lib/rudolf/slotefi`): `os/system/SLOT/rudolf.efi` (its release's
     kernel bundle from its boot image, `os_bootimg`: the same disc ID, its kernel byte for byte the slot's; the bundle
     signed by Rudolf OS, `sbverify`; carrying the slot's kernel; its sha256 kept), and `os/system/disc.efi` for the drive's
     own system. rudolf-update keeps an update's before "Ready"; the session keeps any missing one in the background at each
     start (10 tries a minute apart). Nothing is written to the EFI system partition there.
   - **The start-up switches instead of handing over** (`initramfs/init` `fw_switch`): when the system it will choose (the
     update while it has tries, else the installed one, else the drive's own) is not this kernel's and its file is whole and
     carries its kernel, the file in place (`EFI/rudolf/rudolf.efi`) is copied to RUDOLFDATA (`os/system/esp-was.efi`, read
     back), taken out, the new one written and read back (the partition has room for one bundle, not two), and the computer
     restarts through the firmware; on any failure the old one is put back. Secure Boot checks the new kernel as it checks
     every start. An update's try is counted when its own kernel starts it, not before. The next start: its kernel is the
     one put in, the mark and the kept old file go; it is not, no switch that start (the handover, as before). Only through
     the menu's first entry, from the drive holding this RUDOLFDATA; never in Recovery mode (its own file, `recovery.efi`,
     is never touched); at most 2 in a row. A missing or wrong file, or no room: as before (in this kernel when it is the
     system's own, else the handover, which item 6 counts).
   - **What is left to a handover:** Recovery mode when the recovery system's kernel is not `recovery.efi`'s; a system whose
     file could not be had (offline since its download). Both are counted by item 6.
   - Checks: `iso/qt/host/fwswitch163_t.sh` 26/26 (setuprun63-check.yml); `handover163_t.sh` 24/24.
   - **For the owner (hardware), on the Dell:** after this is in a beta and the Dell runs it (installed from the full image):
     an update's restart shows "putting in the start-up file", restarts once, and reaches sign-in; System health › Last
     starts shows "start-up file of a put in" and then slot a started in its own kernel. A second restart starts directly.

#### Status (2026-12-01, session): a crashed desktop page behind an app is restarted at once
The owner, 21:54 CST, the Dell (photos): "The desktop has crashed behind Claude Code's session ... This does happen sometimes on
the Vivobook as well, and it only ever really occurs with the Chromium desktop." Behind the app was Chromium's grey page with its
sad face: the desktop's page process (renderer) had ended, the browser itself still running, so the session's loop never saw the
browser exit, and its watchdog does not judge a desktop that is behind an app or a game (`case "$WMN" in win|game|web) AGE=0`,
1.5.6: a hidden page's timers are slowed, and a restart would close a game in it). **Fixed in the session (`desk_crashed`):** the
page's own process, which rudolfd's memory/iam names each time the page loads (`/run/rudolf/desktop-renderer`), is checked each
round; gone (or its number now another program's), the file written for this browser, and no heartbeat in 20 s: the browser is
restarted at once, whatever is in front, and System health says "the desktop's page crashed". Tests: watchlim_t.sh 25/25
(seven new cases). **Not yet known: why the page crashed.** The start's logs on the disk (`/persist/var/log/starts/0`:
session.log, page.log, kernel.log, refreshed every 10 minutes) will say whether it was memory (the kernel's OOM killer or
rudolf-memguard), Chromium's renderer itself, or its GPU process; the owner's Dell logs are the next step.

### Part 14. Game mode frees the computer for the game (the owner, 2026-11-30 15:34 and 17:27 CST; Chromium and Lite)
The owner's notes, with the changes Claude suggested and the owner took ("Write it into the 1.6.3 plan with your suggestions
included", 15:36 CST), then made part of game mode alone ("Let's make that idea I mentioned earlier part of Game Mode. That
seems like the sensible thing to do without risking stability for regular use otherwise", 17:27 CST):

> Applications that open over the Chromium/Lite desktops: the desktop underneath should sleep or otherwise compress to free as
> much memory as possible. Notifications should mute and processing power should give priority to the program running over
> the desktop. Native should not alert users when applications are opened "over the desktop" since this is redundant and
> untrue; non-Rudolf applications behave as they would normally on any other OS in Native. Rudolf records the state of the
> computer and applications running on it in a "snapshot" which includes the system logs. This information is compressed and
> given a minimal reserve of memory use that persists until the user exits or force-quits the application running "over top".
> Rudolf re-establishes the desktop environment using the snapshot and runs checks to ensure re-established functionality.

**Game mode alone.** Everything below happens only while game mode is on: something full screen (a page, a Linux window; the
native desktop's window manager says the same) or a game that asked through GameMode (1.6.1 Part 19). An ordinary app in
front, a window not full screen, leaves the desktop as it is, so everyday use is unchanged.

**What game mode does already** (1.5.1 to 1.6.1: `usr/lib/rudolf/gamemode`, `desktop/game51.js`, `gamesleep59.js`,
`gamemode61.js`): the processor's energy preference raised; for a full screen, the desktop's group at a processor weight of 20
instead of 100; notifications held in the notification centre, one summary afterwards; Oracle's other tabs asleep (a tab
playing sound or holding typed text stays awake). The memory guard (`rudolf-memguard`) and zram stay as they are.

**Changed from the notes, and why:**
- **The desktop is never frozen or closed.** On Chromium and Lite the desktop page is also the taskbar, the clock, the lock
  screen and the way back. A frozen page could not lock the computer when its person walks away. It is slowed and its memory
  compressed instead: nearly all of the gain.
- **No snapshot of the running desktop.** Chromium cannot be saved to a file and brought back (its graphics process, its
  connections and its windows do not survive that), so "re-establish from a snapshot" would be a restart: seconds on the way
  back, nothing guarding the screen meanwhile. What the snapshot is for is kept: **what is open is saved when game mode
  starts**, so a desktop that does have to give way (the memory guard, the session's watchdog) comes back as it was; the logs
  are already on the drive.

**Items (all while game mode is on):**
1. **The desktop's memory compressed while the game runs** (gamemode, root): after 30 s of game mode from a full screen that
   is not one of the desktop's own pages, the desktop group's idle memory is pushed into zram (`memory.reclaim` on its cgroup)
   down to a floor it keeps (300 MiB on Chromium, 150 on Lite), again every 60 s while game mode lasts; never while memory is
   plentiful (over 40 % free) or zram is nearly full; it stops at once when game mode ends. Nothing is closed; the pages come
   back as the desktop is used again (a short lag the first time). Not for a GameMode request alone (it cannot slow the
   desktop: 1.6.1's rule). System health says how much was freed.
2. **Notifications**: held as now, with these still shown at once: low battery, a security alert (an administrator's or
   two-step prompt, a failed sign-in), an incoming call, an alarm or timer, and the lock screen itself.
3. **What is open saved when game mode starts** (the useful part of the snapshot): the page saves its open windows and
   their places, Oracle's tabs (with the closed-tabs list it keeps) and the drafts its apps keep (Notepad, WordPro); the
   session's restart after the memory guard or the watchdog puts them back and says so. What the page already saves is
   checked first; only what is missing is added.
4. **Settings › System health › Memory**: beside game mode's switch and "In game mode, free memory for the game" (1.5.9),
   that setting also covers item 1 (on by default); off, the desktop's memory is left alone in game mode.
5. **Native: no "It opens above the desktop" notice** (`linux26.js` `lxRun.told`, `term26.js` `toldDeb`, `install56.js`'s step;
   not game mode's, but from the same notes): on Native, apps are ordinary windows, so it is redundant and untrue there. It is
   said on Chromium and Lite only. The owner's decision makes this a true difference of behaviour, not a look to match.
6. **Checks**: `gamemode161_t.sh` widened (the reclaim's timing, floor and conditions, stopped with game mode, never for a
   GameMode request alone), a page test (the urgent notifications, the save, the setting), and a QEMU check (t160-style) of a
   full-screen Linux game on Standard and Lite: the memory freed, the desktop answering on the way back.
- **Who builds it** (AGENTS.md): item 1 is root's (gamemode, cgroups): Claude. Items 2 to 5 are the page's and Settings' on
  both engines: Freebuff, with Claude reviewing.
- **Status (2026-11-30):** built by Claude, all items, at the owner's word ("Build part 14"), on `game-mode-frees-memory`.
  Item 1: `gamemode` (reclaim, `set reclaim=`, the status's `reclaim`, `freed`, `notFreeing`), rudolfd's `game/set?reclaim=`,
  the session's watchdog (5 minutes after a reclaim). Item 2: `game51.js` lets `urgent` through; `sndrs60.js`'s low battery is
  urgent; rudolf-portal marks a Linux app's critical notification, a call coming in and an alarm ringing. Item 3: Oracle's tabs
  and the Office apps' recovery copies were already kept (orasession61.js, office45.js: the copy is now also taken at once);
  new, the open windows (`gamemode63.js`). Item 4: the setting. Item 5: `lxAbove()`. Item 6: `gamemode161_t.sh` 44/44,
  `gamemode63_t.js`, `notifurgent163_t.sh`, t161g 8 to 10 (the real kernel's reclaim). Not done: the lock screen is not a
  notification (nothing changed for it); a failed sign-in or two-step prompt is a dialog of the desktop, not held either.
- **For the owner (hardware), on the Dell:** a full-screen game on Chromium, then Lite: Task Manager shows the desktop's memory
  going down after about 30 s, notifications waiting (a low battery still shown), the game smoother; back on the desktop it
  answers within a second or two, and nothing is lost. An ordinary app in front, not full screen: nothing changes. On Native:
  no "opens above the desktop" notice.
- **CI's Native sign-in failing since #837 (2026-12-01, Claude, scheduled):** not this part's, and not Native's sign-in. The
  test accounts' password is `pw-ann ü` (deskls.js); Xvfb's US keymap has no `ü`, so `xdotool type` binds it to a spare key
  for that one keypress and takes the key away at once. On a busy runner GTK reads the keypress after that and drops the `ü`:
  7 characters typed, "The user name or password is incorrect", and the desktop never comes (`gamemode161_native_t`,
  `trans163_t`; any Native test that types Ann's password could hit it). Reproduced here under load: 3 of 26 sign-ins lost the
  `ü`, none of 16 with an ASCII password. Nothing merged between the last green and the first red changed the sign-in; the
  same code passed again on later runs. Fixed in the tests: `fixtures/xkeys.py` gives `ü` a key of its own on the test
  screen, as a keyboard that has it (held for the screen's life: Xvfb puts its keymap back whenever its last program leaves),
  used by `same_t.sh` (every `SAME_SCRIPT` test), `gamemode161_native_t.sh` and `native59_t.sh`: 24 of 24 under the same
  load. The other shell tests that start their own Xvfb and type the password (`nativekey161_t`, `nativefp163_t`,
  `lean161_t`, `chunks161_t`, `rest161_t`, `native160_t`, `hwcnative160_t`, the `iso/qt/native/*_t.sh` Oracle and Office
  ones, and more) want the same one line: follow-up work for Freebuff. The password keeps its `ü` (a non-ASCII password
  through Native's sign-in stays tested). Separately, the Lite engine check (`webkit-check.yml`) has been red on main since #814 (Part 9's
  `capture163_ci.sh`: `sound start` made no PulseAudio socket in the chroot). Its log, now printed, said why: the
  check ran it with the runner's `HOME` (`/home/runner/.config/pulse` could not be made); it now has the session's
  (`/root`, as `rudolf-init` sets).

### Part 15. Developer: one tab in Settings, and the keys' sections made plain (the owner, 2026-11-30 18:32 CST; both editions)
The owner: "Is it possible to simplify the menu navigation for the development tools, particularly the ones that cover key
creation? Also, do the settings really need so many sections to generate keys if they all end up doing the same thing? If
Developer tools can get their own tab in the settings to reduce the clutter, that would be ideal." Then, after Claude's answer
and suggestions: "Write it into the 1.6.3 plan" (18:35 CST).

**Where things are today** (Chromium, Lite and Native's Settings alike):

| Where | What it is |
|---|---|
| User Settings › Developer: publisher key (`devkey59.js`, `settings_usr.c`) | the only place that **makes** a key: Ed25519, its private half only in a passphrase-protected backup file |
| Security › Developer mode (`devmode59.js`, `settings_sec.c`) | **trusts** a developer's publisher key and their update address; the public key is pasted in by hand |
| Security › Development link (`devlink40.js`, `settings_sec.c`) | the devlink's switch and log |
| Apps › For developers (`tools56.js`, `settings_apps.c`) | the Developer Console in the Start menu |
| Apps › Blitzen › Developer (`blzdev60.js`, `settings_apps.c`) | Blitzen's developer settings |
| About › For developers (`settings25.js`, `settings_about.c`) | the desktop page from a file and its roll-back; the shutdowns' timings |
| Packages › Trust another signing key (`pkg25.js`) | **trusts** a package publisher's key |

And in User Settings › Sign-in options, a 1.4 leftover row "Security key" that now only says "Security keys are under Security
keys below", beside Security keys (hardware keys), the Authenticator app and Fingerprints.

So the sections do not all do the same thing: one makes a key, two trust someone else's, the rest are ways to sign in. But they
read as near-duplicates, and a developer makes a key on one page to paste it into another.

**Items:**
1. **A Developer tab in Settings** (its own entry in Settings' list and in Settings search), in this order:
   a. **Your publisher key**: made, used from a backup, its private half shown, forgotten: as now, moved from User Settings.
   b. **Developer mode**: as now (administrators; the administrator's password and the typed confirmation every time), with one
      addition, **"Use my own publisher key"**, which fills in this account's public key instead of a copy and paste.
   c. **Trusted package keys**: the list Packages trusts, and its "Trust another signing key" (an administrator), moved beside
      the other keys; Packages keeps a link here.
   d. **Development link**: as now, moved from Security.
   e. **Tools**: the Developer Console in the Start menu (from Apps), Blitzen's developer settings (from Apps), the desktop page
      from a file and the shutdowns' timings (from About).
   Security keeps one line, "This build: Official Rudolf OS / Custom build (signed by …)", with a link to the Developer tab.
2. **Sign-in options without the duplicate**: the old "Security key" row merges into Security keys (an account that still has the
   1.4 passkey sees it listed there, with Remove), so each way to sign in appears once.
3. **Everyone sees the Developer tab; only administrators use it** (the owner, 2026-11-30 18:48 CST, corrected at 18:50:
   "All users can *see* the developer tab and the options within it, but only administrators can actually use or change
   them"). For a standard account the tab is in Settings' list and search with everything in it shown as it stands (the
   publisher key's fingerprint, Developer mode on or off and whose key, the development link's state, the tools' switches),
   but every button, switch and field is disabled, with one line at the top: "Only an administrator can change these." The
   page must not be the only guard (item 7): the development link is already refused by rudolfd without an administrator's
   name and password; Developer mode and trusting a package key are not yet, and will be. The publisher key's buttons (made in
   the page, kept per account) are refused in the page for a standard account, in Native as in Chromium. What follows for a standard account (to be said in the change's notes): it can no
   longer make, import or forget a publisher key, or show its private half, or switch the Developer Console into its Start
   menu. A key it already has is kept and shown (its public half and the backup file untouched), and an administrator's
   Developer mode can still trust it; the Developer Console stays in Task Manager and search, as since 1.5.6.
4. **Nothing about the keys themselves changes**: how they are made and kept (the backup's passphrase, PBKDF2 600 000 rounds,
   AES-GCM), what rudolfd checks, the administrator prompts, Developer mode's warning and typed confirmation, and the development
   link's rules (AGENTS.md: read-only unless the owner asks; never on a scheduled task). Moved screens only, plus the one
   button in 1b.
5. **Both editions, exactly alike**: the page's Settings (Chromium and Lite) and Native's (`settings.c`'s list, a new
   `settings_dev.c` from the pieces of `settings_usr.c`, `settings_sec.c`, `settings_apps.c` and `settings_about.c`), Settings
   search rebuilt (`node iso/qt/shell2/setsearch59_t.js --write`), and links from the old places for a release so a person
   looking where it was is sent to the new tab.
7. **rudolfd asks for the administrator itself** (found while writing item 3, 2026-11-30): `sys/developer?on=1` (Developer mode:
   one more trusted key and update address, so a build of that developer's installs like an update) and `pkg/key` (trust a
   package signing key) are refused today only by the page (its administrator prompt, `elevate`); rudolfd checks nothing
   itself, unlike `updates/beta` and `devlink/on`, which take the administrator's name and password in the body and check them
   (`desk_admin_check`, with its lockout). Both get the same: the page sends what its prompt already asks, and rudolfd refuses
   without it (403; 429 after too many tries). Turning Developer mode off, and removing a key, stay without a password, as
   turning beta versions off does. Today only the desktop reaches rudolfd (its token and the peer check) and the Developer
   Console runs code for administrators only, so no standard account is known to reach these requests; this closes the gap
   rather than a known hole. Claude's; `confinepure.py --update`, `winapi.py --update`, and host tests for both requests.
   **Built first, on its own** (the owner, 2026-11-30 18:58 CST: "Do item 7 on its own first, then start part 15"):
   `rudolfd.c` (Developer mode's handler now `api_sysdev`; `pkg/key` in `api_pkg`; both POST only), `devmode59.js` and
   `pkg25.js` send the administrator's name and password from `elevate({cred:true})`; `admincheck163_t.sh` 14/14
   (fixtures/admincheckapi.c), `devmode59_t.js` 18/18, `devlink59_t.sh` 38/38; `.github/workflows/admincheck-check.yml`.
8. **Checks**: the page tests of each section, run against the Developer tab (devkey59, devmode59, devlink40, tools56,
   blzdev60, pkg25's keys), a new one for the tab itself (its order, every account sees it, an administrator can use it and a standard account's controls are all disabled, rudolfd refusing too (item 7), the "Use my own publisher key"
   button, the old places' links), Native Settings' tests and the screenshots comparing Native with Chromium, and Settings search.
- **Status (2026-11-30):** built by Claude, after item 7 (#841), on `settings-developer-tab`: the page (`settings25.js`
  developerPanel, `dev63.js`, each module's section moved; `fido61.js` item 2; `pkg25.js` pkgTrustKey) and Native
  (`settings_dev.c`; the sections made callable from `settings_usr.c`, `settings_sec.c`, `settings_apps.c`,
  `settings_about.c`; `p_all_insensitive`; "storgo pkgkey"). Tests: `dev63_t.js` 17/17, the moved sections' own tests
  pointed at the new page (devkey59, devmode59, dl140, blzdev60, settings144), Settings search rebuilt, Native's settings_t
  with 23 pages (CI: native-apps-check; not built here, no GTK in this workspace).
- **Who builds it** (AGENTS.md): the publisher key, Developer mode and the development link are keys, signing and the
  administrator's prompts: Claude. Moving the tools, Blitzen's and About's sections and Native's matching page may go to
  Freebuff, with Claude reviewing.
- **For the owner (hardware), on the Dell:** Settings shows the Developer tab to every account, usable by an administrator and shown but disabled for a standard account; making a publisher key, turning
  Developer mode on with "Use my own publisher key" and off again, and the development link's switch all work from it; User
  Settings lists one row per way to sign in; Native matches Chromium.

### Part 16. Format a USB stick (the owner, 2026-11-30 21:19 CST; both editions)
The owner, at the Dell, needing a second stick to make a new Rudolf OS stick: "Add the ability to format USB sticks to the 1.6.3
plan". Today Rudolf OS can erase a stick only by making a Rudolf OS stick on it (Make a USB stick) or installing on it: there
is no way to make a stick an ordinary empty drive again (one partition, readable by any computer), nor to clear one that
Rufus or an older Rudolf OS left in odd shapes (an ISO area, several partitions, a small EFI partition).

**Items:**
1. **Where:**
   - File Explorer: right-click a USB stick or memory card in the sidebar › **Format…**;
   - Settings › Storage and backup › Drives: **Format…** beside each removable drive;
   - Update and recovery's drive list: **Format…** beside a stick that holds a Rudolf OS ("Make it an ordinary stick again").
2. **The dialog:**
   - what is on it now (size, partitions, their names, "a Rudolf OS stick" or "a disc image written by another program"), so
     the person can tell it is the right one;
   - **Kind:** FAT32 (the default up to 32 GB: every computer, camera and TV reads it; no file over 4 GB), exFAT (the default
     above 32 GB: large files; Windows, macOS and most TVs), NTFS (Windows), ext4 (Linux only); each with one line of what it
     is for;
   - **Name:** the stick's label (up to 11 characters for FAT32, as FAT allows), "USB STICK" by default;
   - **Quick** (the default: a new partition table and an empty file system) or **Erase every byte** (zeros over the whole
     stick, for one being given away: slow, with its time estimated and a progress bar);
   - the stick's name typed (or chosen from a list) to confirm; then **Format**.
3. **The result:** one partition over the whole stick (an MBR table for FAT32 and exFAT, the way every device expects; GPT
   above 2 TB), the file system made, the stick mounted again and opened in File Explorer, "USB STICK (D:) is ready" said.
4. **Safety:**
   - only **removable** drives (USB, SD and memory cards): never an internal drive, never the drive Rudolf OS runs from, never
     a drive holding this computer's RUDOLFDATA, its EFI system partition or Recovery, checked by rudolfd and by its helper,
     not only by the page;
   - files open on the stick are closed first (Explorer's windows, a copy in progress): it refuses while a copy is running and
     says which;
   - a stick that holds a Rudolf OS (a rescue stick: the computer's way back) asks "This stick can start this computer when
     its own drive cannot (Recovery mode). Format it anyway?";
   - who may format (**the owner, 2026-12-02: "a regular Rudolf user may format a USB stick. Admin access is not required for
     that"; not the Guest session**): any signed-in standard or administrator account, any removable stick, a Rudolf OS stick
     included (after its own question above); no administrator's password asked; the Guest session may not (refused by rudolfd,
     not only hidden by the page). Every other safety rule above stays.
5. **How:** a request `drives/format?dev=&fs=&label=&mode=quick|zero` (POST; the device and the name checked as Make a stick's
   are) run by the drives helper (root, confined: `confinepure.py --update`, `winapi.py --update`): wipefs, the partition
   table (sfdisk), then `mkfs.fat -F 32`, `mkfs.exfat`, `mkfs.ntfs -Q` or `mke2fs -t ext4`, each with the label; a job with its
   progress, as Make a stick's. The tools (dosfstools, exfatprogs, ntfs-3g's mkntfs) added to the base layer if they are not
   there, their size said in the PR.
6. **Both editions alike:** the page (File Explorer, Settings) and Native (its File Explorer's menu and Native Settings'
   Storage page), Settings search rebuilt.
7. **Checks:** a host test on loop devices standing in for sticks (each kind made and read back, the label, the refusals: an
   internal disk, the running drive, RUDOLFDATA, a bad name, a mounted stick with a copy running); a page test (the dialog,
   the confirmation, the Rudolf OS stick's question, the stick opened after); a QEMU check with a USB stick device (formatted,
   then read by the system as a plain drive).
- **Who builds it** (AGENTS.md): the request and the drives helper's part are root and confinement: Claude. The dialogs and
  menus on both editions may go to Freebuff, with Claude reviewing.
- **For the owner (hardware), on the Dell:** a stick made by Rufus (or an old Rudolf OS stick) formatted as FAT32, then read on
  another computer or a phone; one formatted as exFAT with a file over 4 GB copied on; the internal Kingston drive not offered.
- **Status (2026-12-02, Claude's share, branch `p16-format-drives`): the request and the drives helper are built; the dialogs and
  menus (item 1, 2, 6) are Freebuff's next.**
  - rudolfd (`rudolfd-format.inc`; docs/api.md "Format a USB stick"): `GET drives/format-info?dev=` and `POST drives/format?dev=&fs=&label=
    &mode=quick|zero[&confirm=rescue]` as items 4 and 5 say: any signed-in account, no password; Guest refused (403: the page's
    GUEST_SESSION or Native's session as guest); a job running refused (409, which); a Rudolf OS stick 409 `"need":"rescue"` until
    `confirm=rescue`. With no account recorded as signed in (a stick before its setup, an older account whose files are not on the
    disk) only Guest is refused, as for the desktop's other requests.
  - The rule (`rudolf-fmtcheck.h`, one copy for rudolfd and the helper): a removable whole drive; never the drive Rudolf OS runs
    from, the one holding RUDOLFDATA, nor one with a partition the system uses (mounted outside /media, swap, held). The helper adds
    the EFI system partition this computer started from (BootCurrent's entry: start, size and GUID read from the drive), a drive
    being written, Guest.
  - The helper's `format`/`format-info` and `format.sh`: devplug release first (a file open refuses it), zeros with PROGRESS lines,
    wipefs, MBR (FAT32/exFAT up to 2 TiB) or GPT, one partition from 1 MiB, `mkfs.fat -F 32` / `mkfs.exfat` / `mkntfs -Q` / `mke2fs -t
    ext4 -m 0 -E root_owner=1000:1000`, read back with blkid (kind and name), mounted again by devplug.
  - The tools (item 5): sfdisk, wipefs, partx, mkfs.fat, mkfs.exfat and mkntfs added to the base layer (`ci_release.sh`, budget 3 MB,
    its size printed by the release build; `mkrootfs.sh`): about 0.35 MB of programs, plus libfdisk, libsmartcols and libntfs-3g
    where the base lacks them (about 0.8 MB more at most).
  - Tests: `iso/qt/host/formathelper163_t.sh` 24/24 (loop devices: each kind made and read back, MBR/GPT, mode=zero, every refusal
    leaving the stick as it was), `iso/qt/host/formatapi163_t.sh` 16/16 (rudolfd through the real helper: a standard account with no
    password, Guest, a job running, the rescue question, the ESP).
  - **The dialogs and menus (2026-12-03, Freebuff, branch `p16-format-dialogs`): built.** The page (`desktop/format163.js`, its hooks
    in `files25.js` and `stick30.js`): File Explorer's Drives right-click › Format…, Settings › Storage and backup › Drives (before
    Backup) with Format… beside each removable drive, and Update and recovery's Format… on a Rudolf OS stick. The dialog: what is on
    the drive, its partitions, size and model; FAT32/exFAT/NTFS/ext4 with each one's line; the name (FAT32's typed in capitals, the
    kind's `labelMax`); Quick or Erase every byte; the name typed again; PROGRESS's share and time left, then the partition opened in
    File Explorer. Guest is offered none of them; no password; a Rudolf OS stick's 409 `"need":"rescue"` asks its own question and
    only a Yes sends `confirm=rescue`. The page's own File Explorer windows on the drive are closed before the POST. Native Settings
    draws its Drives section, its Format… beside each drive and its dialog itself (`settings_stor.c`, a second button per row).
  - Tests: `iso/qt/shell2/format163_t.js` 22/22 (Playwright, a stand-in rudolfd; its job for `.github/workflows/format-check.yml` is
    in the PR for the owner to apply: the token this branch was pushed with has no `workflow` scope, so GitHub refuses a push
    that touches a workflow file); `setsearch59_t.js` 14/14 with the new Drives row (`--write`); settings_t's `stor` case 7/15 before and after this
    branch (its mid2–mid5 pictures already differ on `main` by 3.2–3.4 %; this branch's 3.5–3.6 %), and its search row check went
    6 → 7 with the Drives row. `deadcheck.py`, `htmlsinks.py --update` (three sinks reviewed: only fixed kind strings and
    already-escaped labels reach the HTML), `winapi.py --update`, `confinepure.py --update`.
  - The native program's size: built as the release builds it (hardened, `-Os`, section GC, stripped; `build.sh`), Settings is
    1,015,120 bytes on this branch against `main`'s 1,006,928 -- 8 KB for the Drives section, its dialog and its strings, and
    **under** a native app's 1 MB budget (`ci_release.sh`, `native-apps-check.yml`). The 1,095,064 bytes this Status first
    reported came from a build without the release's flags and is not the measure; no budget question is open.
  - Part 16's review (on `p16-format-dialogs` @ 3f434c1, merged as `65daef59`) had four blockers; a follow-up fixes them and the
    should-fixes: `drives/format` in `winapi.py`'s PAGE_DYNAMIC (the page's Format was being refused by the window confinement,
    the request's path hidden in a template string); Native's name escaped, so `X&confirm=rescue` cannot ride in as a label;
    Native's kinds tested one by one against `stick.kinds` instead of all four whenever the suggestion was allowed; Close off
    while Native's job runs, and its timer removed when the dialog is destroyed (it wrote to a destroyed bar); PROGRESS's third
    number read as the seconds gone by, with the time left worked out from it; `%lld` for a stick over 2 GiB; `busy` turning
    Native's Format off; the drive read once more just before Format on both editions (a stick swapped under the same name is
    refused); `why` alone when `can:false`; and "format it again." said once. Left as a question: the typed confirmation is the
    new name, where Part 16 item 2 says the stick's own name -- changing it is the owner's/Claude's call, not a drive-safety one.
  - Left: the QEMU check with a USB stick device (formatted, then read by the system as a plain drive); the owner's hardware list.

### Part 17. The Dell's start that hung: a drive always gets the start-up of the system it runs (the owner, 2026-11-30 evening; both editions)
"Take all of the information from tonight's diagnostic and fix procedures and implement the proper measures to prevent such a
failure from ever happening again."

**What happened.** The Dell (Latitude 5400, SATA, RAID On) was installed with Install here from a stick made earlier. The
stick's system had been updated (6.18.66) but its start-up files were still the stick's image's (6.18.63). Install here copied
the newer system and wrote the older start-up, so every start handed over (kexec) from the older start-up to the system, and
that handover hangs from the Dell's internal drive (from a USB stick it works). The fix that should have followed (Install here
fetching the system's own `boot.iso` and writing its files, `os_bootfor`) never ran its course: the battery check (the laptop
unplugged, under 50 %) and the ESP too small for the new files each stopped it, and both were reported only in System health,
while Install here said "Rudolf OS is installed". The night's fix by hand: Replace the boot files from the newest `boot.iso`.

**The measures (built):**
1. **Install here writes the copied system's own, verified boot image** (`oscopy.sh os_ownimg`, `install.sh`): when the system
   it copies has another kernel than the stick's start-up, it fetches that release's `boot.iso` first, checks its signatures
   (`bootfiles.sh verify`: the image's own check, then every `.efi` on its ESP), and writes that image to the drive instead of
   the stick's. The installed system's official recovery slot is copied with it.
2. **The power check comes before anything is erased** (`install.sh power_ok`): unplugged and at 50 % or less, Install here
   stops with "Connect the computer to power first… Nothing was changed.", never halfway.
3. **No silent half-success:** when the start-up cannot be replaced (offline, no room, refused), Install here ends with a plain
   warning, "Installed, but not ready to start everywhere", saying why and what to do before restarting (Chromium, Lite and
   Native: `STARTUP-WARNING`), never "Rudolf OS is installed". `os_bootfor`'s failures are no longer returned as success.
4. **Replace the boot files when the ESP is too small** rebuilds the whole start-up area (`bootfiles.sh area_into`), keeping the
   old area to put back if the new one does not check out (`check rescue`).
5. **Make a stick:** its status no longer says "could not be made" when only a final unmount failed (`mkstick.sh cleanup`),
   and its progress names the copying of the installed system and of the official recovery (it stood at 78 %).
6. Downloads accept a release's `boot.iso.sha256` (`dl27.js`); Native's System health no longer says "Lite was turned off
   because ." on a computer that never chose Lite.

**Checks:** `ownimg163_t.sh` 15/15, `startupwarn163_t.js` 4/4, `handover163_t.sh` 24/24, `setupguard163_t.sh`, `mkstick_t.sh`,
`bootfiles_t.sh`, `stick163_t.js`, `install163_t.js`.

**For the owner (hardware), on the Dell (or, since 2026-12-01, the Vivobook):**
1. From a stick made before this build whose system was updated since: Install here, online, says it writes the start-up
   files of the system it will run; the Dell then starts without the stick, with no handover (Settings › Update and recovery ›
   Last starts).
2. Unplugged under 50 %: Install here refuses before erasing anything.
3. Offline, from that stick: it installs and shows the warning, and Replace the boot files puts it right.

### Part 18. Transition suites: LitePoint, the fades back, and a few others to choose from (the owner, 2026-12-01 06:51 CST; both editions)
"Transitions in display properties need additional options in case the user wants to change from the current SMLP transition
suite. The fading transitions can be brought back, alongside a few other options. These transition suites will have
functions for windows opening/closing/minimizing/maximizing/etc, pretty much all of the animated transitions that
SMLP/LitePoint does right now."

**What there is today.** One suite, Splitting–Merging LitePoint (1.6.0 Part 17 and 17b): `desktop/litepoint60.js` on the page
(Chromium and Lite) and `iso/sys/litepoint.h` in `rudolf-native.c` (Native), one table of times (`LP_MS`) and steps (`LP_W`)
both read. Its eleven transitions: open corner to corner (`c2c`) and side to side (`s2s`), maximize (`max`), minimize (`min`,
restoring from the taskbar plays it backward), restore from maximized (`res`), close (`cls`), the start menu opening and
closing (`smo`, `smc`), the taskbar's pop-ups (`pop`), right-click menus (`ctx`) and a window's taskbar button (`tbb`). Its
settings: the accent colour on its light (`lpac`, `lpacm`) and its brightness (`lpbr`). Reduce motion and the battery saver:
none. LitePoint replaced 1.6.0b's open, a 0.18 s fade with a scale from 96 % (`.win.wopen`), and Native's N15 overlay that
drew it from Composite pictures.

**Items:**
1. **A suite is one table and one drawing function, read by every engine.** Every suite answers all eleven transitions
   (none left out, none falling back to another suite's) at LitePoint's times (`LP_MS`: the speeds the owner chose on
   2026-11-19 stay for every suite). `lpScene(kind, t)` becomes `trScene(suite, kind, t)`: what is shown at a moment (the
   window's box, its visible part, its opacity, what is drawn over it), so the page and Native draw from the same answer and
   `litepoint60_t.js`'s comparison of the two covers every suite. LitePoint's own code moves into the first suite unchanged.
2. **The suites (the owner, 07:0x CST: LitePoint, Fade, Zoom, Reveal and None; Slide dropped):**
   - **LitePoint** (today's, the default; its accent and brightness settings shown only while it is chosen);
   - **Fade**: 1.6.0b's brought back and made whole: opening fades in and grows from 96 %, closing the reverse, minimizing
     fades and shrinks toward the window's taskbar button (restoring backward), maximizing and restoring cross-fade the
     window's old and new box, the start menu, the pop-ups and the right-click menus fade in place;
   - **Zoom**: the window grows from where it was opened (the start menu's item, the pin, the file, the parent window) and
     shrinks back to its taskbar button; menus grow from their button;
   - **Reveal**: the window is uncovered from its middle outward (a widening clip) and covered back inward, no fading: the
     cheapest on Native;
   - **None**: no transition, but separate from Reduce motion (which still means none whatever the suite).
3. **Display Properties › Colours and theme** (the page's and Native's `settings_disp.c`): two choices, as the owner chose
   (item 7): **"Window transitions"** (opening, closing, minimizing, maximizing and restoring windows: `c2c`, `s2s`, `max`,
   `min`, `res`, `cls`) and **"Menu transitions"** (the start menu, the taskbar's pop-ups, right-click menus and the taskbar's
   buttons: `smo`, `smc`, `pop`, `ctx`, `tbb`), each with a choice of suite, a short preview of each (a small window opening, minimizing and closing in the panel, as the owner's demo of
   2026-11-17), and LitePoint's own rows below it while LitePoint is chosen. The keys: `trs` (windows) and `trm` (menus), each
   `'lp'|'fade'|'zoom'|'reveal'|'none'`, in `DEFS.disp` and `DKEYS`, kept per account; Search in Settings finds "transitions", "animation",
   "fade", "LitePoint" and each suite's name (`setsearch59_t.js --write`).
4. **Chromium and Lite (the page, `shell25.js`):** opacity and transforms animated by the shared clock on the window and the
   menus, the clip for Reveal, LitePoint's canvas layer as today. No transition for a window being dragged or resized.
5. **Native (`rudolf-native.c`, no compositor):** the hard part, and the reason each suite is checked for what it costs:
   - Reveal: the X shape extension, as LitePoint's fill does: no pictures held;
   - Fade and Zoom: a window cannot be made see-through or drawn smaller without a compositor, so these draw from a picture of
     the window over a copy of what is behind it (the N15 way, which held 4–12 MB of pictures and repainted each frame),
     shown for the transition only and released at its end; maximize and restore resize the real window once, at the end
     (as LitePoint does: resizing every frame makes Oracle and Linux apps lay out again);
   - measured on the Vivobook and the Dell (frames, the memory held at the peak, the time to the window answering);
     if a suite cannot be drawn on Native as Chromium draws it, it is not offered until it can (never a Native-only
     version: the owner's rule, and Chromium is the visual baseline, AGENTS.md).
   - **The owner, item 7: "Not at first".** Native first offers only the suites that hold no pictures (LitePoint, Reveal and
     None); Fade and Zoom are built and measured on the Dell (frames and the pictures' memory at the peak), and offered on
     Native only once the owner has seen those numbers and says so. Until then Native's choice lists them as "not on the
     native desktop yet", and an account that chose them on Chromium or Lite gets LitePoint on Native.
6. **Tests:** `trans163_t.js` and `litepoint60_t.js` run for every suite (frames recorded on Chromium and on Native and
   compared, Chromium the reference; N1–N5 for each); Lite's frames against Chromium's as well; a page test for the setting,
   its search rows and Reduce motion; Native's peak memory per suite in the PR.
7. **The owner's choices (2026-12-01, answered):**
   - the suites besides LitePoint and Fade: **Zoom, Reveal and None** (Slide not);
   - Fade and Zoom on Native, holding window pictures: **"Not at first"** (item 5);
   - mixing: **windows and menus apart**, two choices (item 3).
- **Who builds it:** long, well-defined building with a model to follow (LitePoint itself): Freebuff, one PR per item or per
  suite, LitePoint's move into the table first, Fade's and Zoom's Native drawing last (behind the owner's word, item 5). No security-critical part.
- **For the owner (hardware), on the Vivobook and the Dell:** each suite on Chromium, Lite and Native: open from the start
  menu and a pin, a dialog, minimize and restore, maximize and restore, close, the start menu, a pop-up and a right-click
  menu; the speed the same as LitePoint's; Reduce motion turns every suite off.

#### Status (2026-12-03, session): Fade and Zoom are in (step 2), the page and Native's rows; Reveal and None remain

  - `desktop/litepoint60.js`: `TR_FADE` and `TR_SUITES=['lp','fade']` (the one table, `TR_SCENE`), `lpSuite(kind)` reading `trs`/`trm`,
    `fadeSceneRaw` answering all eleven at `LP_MS`'s times (open 0→1 fading and 96 %→100 %, minimising to the taskbar button's
    middle and back, max/restore cross-fading the old box out and the new one in at the half-way point, `smo`/`pop`/`ctx` in place,
    `tbb` nothing), and `lpShown(el,sc)` for the scene's opacity, zoom and shrink point. Closing fades the real window (240 ms,
    no clicks) instead of removing it at once, which LitePoint keeps doing with its frame.
  - Zoom (its own PR, after #949): `TR_ZOOM` and `TR_SUITES=['lp','fade','zoom']`, `zoomSceneRaw` answering all eleven at
    `LP_MS`'s times: a window scales out of the middle of what opened it (`G.o`, where the click was: the start menu's item, the
    pin, the file, the parent window's button) from 10 % to all of it, closes into its own middle, shrinks into its taskbar button
    (and back out of it), and pulls in to 90 % and grows the other box out of that at the half-way point when maximizing and
    restoring. The start menu and the taskbar's pop-ups grow out of their button and a right-click menu out of its corner, and
    closing them shrinks them back into it (the same keep-on-screen for the closing Fade uses). No fading and no lines: the
    element's own scale, `lpShown`'s zoom about a point, which for a menu is measured from its box on the page's layer.
  - Settings (both editions): `trs`/`trm` in `DEFS.disp` and `DKEYS` (`'lp'|'fade'|'zoom'`); the page's two rows above "Accent
    colour" and LitePoint's own rows hidden while `trs!='lp'`; Native's `settings_disp.c` the same rows (greying LitePoint's, since
    a settings cell cannot be hidden), Fade's and Zoom's options named "... (not on the native desktop yet)", `trs`/`trm` kept with the account;
    Search in Settings finds them (`animation fade litepoint zoom reveal transitions` in Display's keywords).
  - Native drew `TR_LP` alone until Part 34 (`TR_SUITES=1`): item 5's "not at first", until Fade's picture-held drawing is built and
    the owner has seen its frames and memory. **Part 34 (its native side):** Reveal is drawn there too -- `lp_reveal_scene` in
    `iso/sys/litepoint.h` is the page's `revealSceneRaw` one for one (the same clip at the same moment: 5 046 moments compared in
    `litepoint60_t.js` 22c-22d), `rudolf-native.c` picks it from `trs`/`trm` (read from Settings with the rest), and Native's
    Settings names only Fade "not on the native desktop yet". Fade, Zoom and None still wait on the shell's picture-held drawing.
  - Menus closing with Fade (its own PR, after #948): the page now keeps the menu on screen for the closing instead of hiding it
    first. `#menu`'s `display:none` (written by the start button, a click outside, a chosen item, the search box) is taken back
    before the page paints and the menu shown `inline-flex` -- seen, but still not "flex" to the code that asks whether it is
    open, so a press while it closes opens it again and the search box does not ask for the focus -- then hidden when the fade
    has run. A taskbar pop-up and a right-click menu play their opening backward before they are taken away, their id gone at
    once so a second press opens a new one and still where they were, without clicks. All of it is `desktop/litepoint60.js`: the
    shell code that writes `display:none` in a dozen places is untouched, and LitePoint is unchanged (hidden at once, no fade).
  - Tests: `litepoint60_t.js` 55/55 (four scene cases for Fade, real windows and the start menu with it chosen, the menus closing
    with it (38a-38d), Display's rows, keys and hiding, Native's source), `setsearch59_t.js` 16/16 ("fade", "animation", "transitions"), `settings_t.sh … disp`
    19/19 (the page and Native's Display page, light and dark, every scroll step, and the same searchable rows). Native Settings
    hardened: 1 123 480 bytes (main's 1 119 072 + about 4 KB; the 1 MB figure of Part 1 is already exceeded on main, not by this).
  - Tests (Zoom): `litepoint60_t.js` 72/72 (the four Zoom scene cases (44-47), real windows, menus and a pop-up with it chosen
    (48-57), Display's three suites, its hiding and Native's source (58-60)), `setsearch59_t.js` 17/17 ("zoom" finds Display too),
    `settings_t.sh … disp` (the Native page, its rows and searchable ones).
  - Not done, as the plan has it: the panel's small preview of each suite (item 3) and the rest of item 4/6's frames for every
    suite come with the other suites; Native draws Reveal's clips as the page does, and LitePoint for Fade, Zoom and None (the
    same "not on the native desktop yet").

### Part 19. NVIDIA's driver, there when it is wanted: built with every release, kept with every update, chosen in one driver manager, hosted by the Library (the owner, 2026-12-01 21:05 CST; both editions)
The owner: "Would it make sense to add the downloadable files for the drivers to the rudolfOS-library, with a driver management
application that packages already installed with the OS/desktop itself? If so, can the driver manager be set to download the drivers
from the library post-installation of the operating system should the user decide to do so?", then "Write it to 1.6.3".

**What exists (1.6.1 Part 19, in `main`):** NVIDIA's driver is the signed system extension `nvidia-driver` (iso/ext/nvidia-driver:
the pinned 595.112.07 `.run`, its SHA-256 and licence check; NVIDIA's open kernel modules built for the release's own kernel and
signed with the Rudolf OS Secure Boot key, which every Rudolf OS kernel trusts; the libraries and firmware byte for byte, as the
licence's section 1.d allows). `extensions.yml` builds and signs it with the release key and publishes it in the release
`ext-ABI16` that every computer with that base reads (`usr/share/rudolf/sysext-source`). Settings › Update and recovery › System
extensions installs it; Settings › Display › Graphics driver (desktop/gpudrv61.js, rudolfd's `gpu/driver`) chooses it; the
start-up's switch (`/usr/lib/rudolf/gpudriver`) loads it only on an eligible card (GeForce 16 and newer: 155 cards from
10de:1e00), goes back to the open driver by itself when it fails, and Recovery mode never uses it. The check build: 569 MB of
files, **205 MB to download**; nothing in the images.

**What is missing (found 2026-12-01):**
- **It has never been built signed and published.** `extensions.yml` is run by the owner only, and its last runs (2026-11-17)
  built `usbprint`; no `ext-` release holds `nvidia-driver`. Today no computer can install NVIDIA's driver.
- **It falls away at every kernel change.** An extension is built for one base and kernel; after a release whose kernel changed
  it is left out, the computer goes back to the open driver, and it stays so until the owner runs the workflow again and the person
  installs the new build.
- **Two places to do one thing:** install the extension in Update and recovery, then choose it in Display.
- **Hosted with the release, not the Library;** and older cards (GTX 900 and 10 series) are not offered at all.

**Items:**
1. **Built with every release.** `rudolf-release.yml` builds `nvidia-driver` (and any extension whose recipe says "every
   release") for the release it makes, signs and publishes it with the release, in the same run and with the same keys
   (RPK_SIGNING_KEY; RUDOLF_SB_KEY only for the modules' signing, deleted after, as extensions.yml does today). A release whose
   extension did not build says so in its notes and is not promoted to stable while computers on it would lose their driver.
   `extensions.yml` stays for building one by hand. Never run by a session (AGENTS.md: only the owner starts publishing
   workflows).
2. **Kept with every update.** When a computer has extensions installed, `rudolf-update` downloads the new release's builds of
   the same extensions with the update, checks their signatures and the signed list, and stages them in the new slot **before**
   switching. If one cannot be had, the update is held with the reason said (Settings and a notification), never started without
   the driver the person chose; the person can still choose "Update anyway, using the open driver until it is ready". A roll-back
   keeps the extensions that fit the slot it goes back to.
3. **One driver manager.** Settings › Display › Graphics driver becomes **Drivers** (shown on a computer with an NVIDIA card; later
   other optional drivers and firmware too): the card; the choices (**Open driver** (`nouveau` and NVK, the default);
   **NVIDIA's driver** with its version, its download size and its licence); one button that downloads and installs the
   extension and chooses it for the next start (an administrator's password, checked by rudolfd; a job with its progress); **Use
   the open driver again**, which removes the extension once a start without it succeeds and says the space freed. Offered once
   at the first start when Part 13's hardware profile finds an eligible card. Offline: the open driver stays, and it says so.
   System extensions in Update and recovery keeps listing it. The page and Native alike (Chromium the baseline).
4. **The Library as the host (the owner's ask; the owner, 2026-12-02: the Library's token comes with 1.6.4, docs/plan-1.6.4.md, and
   1.6.3's extensions stay hosted with the release: without the token the release workflow keeps them there, as built).** The signed extensions and their signed list are published to
   `rudolfos-library`'s releases as well as (or, once proved, instead of) the system release, and `sysext-source` names the
   Library first, the release second. **Hosting only:** the files stay signed by the release key and their modules by the Secure
   Boot key, and every computer checks those signatures, never the Library's key (1.6.0's rule in rpk.c: a package signed only by
   the Library key may never hold programs or kernel modules, so that a stolen Library key cannot change the operating system).
   Publishing into the other repository needs a token with write access to `rudolfos-library` releases only, made by the owner
   as a secret of the "release" environment (the session never handles it).
5. **Older cards (GTX 900 and 10 series), second.** They need NVIDIA's 580 series (the last for Maxwell, Pascal and Volta: to be
   confirmed) with its **closed** kernel modules, built for the release's kernel and signed with the Secure Boot key the same
   way, as a second extension `nvidia-driver-580`; offered by PCI ID below 10de:1e00. Only after item 1 to 4 work for 595, and
   only if the licence check passes for it; its size said in the PR (its GL alone is ~520 MB unpacked).
6. **Its weight, said:** the measured parts of NVIDIA's 595 series (2026-12-01, 595.99.02 as Ubuntu packages it): desktop and
   games ~310 MB unpacked (GSP firmware 98 MB, modules ~25 MB, OpenGL/EGL/Vulkan ~190 MB), video decoding +~110 MB, ray tracing
   and DLSS +~145 MB, CUDA and OpenCL +~300 MB. The extension today ships the whole set (569 MB, 205 MB to download); whether to
   split it into parts is decided from item 7's measurements, not before. Memory: nothing without an NVIDIA card; with one,
   estimated +100–200 MB at idle over `nouveau`, measured in item 7.
7. **Tests:** the release build makes and signs the extension (nvidia-check.yml's build, now inside the release's own steps,
   checked on a branch without publishing); `rudolf-update` stages the matching extension before the switch, holds the update
   when it is missing, and a roll-back keeps the right one (host tests on stand-in slots); the driver manager (Chromium the
   reference, Native the same: the card, the choices, the size, the licence, install, remove, offline); rudolfd's requests and the
   administrator check (`confinepure.py --update`, `winapi.py --update`); t161n_t.py's QEMU check unchanged (no card; a stand-in
   card refusing an unsigned module, back to the open driver; Recovery untouched).
- **What it adds to the images: nothing.** Only computers with an eligible NVIDIA card whose owner chooses it download ~205 MB,
  again with each release whose kernel changed.
- **Who builds it:** Claude (the release workflow's build and signing, rudolf-update, rudolfd and the helpers: security-critical,
  AGENTS.md); the driver manager's page can be Freebuff's once its requests exist.
- **For the owner:** the Library token (item 4); the first release built with item 1; and on a computer with an NVIDIA card
  (neither the Vivobook nor the Dell has one): Drivers offers NVIDIA's driver, installs it, a game and a video play on it, an
  update keeps it, removing it returns to the open driver, a pulled extension falls back safely, Recovery starts on the open
  driver.
- **Status (2026-12-02):** item 1 built (branch `p19-1-release-ext`): `iso/systools/ci_exts.sh` in `rudolf-release.yml`,
  after the release is built and before it is published; the extensions go to the release `ext-ABI16-KVER` (one for each
  base and kernel), which the base's `sysext-source` names first (`%k`, put in by rpk: the running kernel, or the new
  slot's for rudolf-update); `extensions.txt` with each release says what was built; `iso/systools/extpromote.sh` refuses a
  promotion that would take an extension away from computers on stable. `extensions.yml` stays for building by hand (its
  kernel extensions to the same per-kernel releases). Checked by `release-ext-check.yml` (throw-away keys, nothing
  published) and `qt/host/extrel163_t.sh`. Items 2 to 4 follow in their own PRs; item 5 after they are merged.
- **Status (2026-12-02), item 2** (branch `p19-2-update-ext`, built on item 1's): `rudolf-update download` stages the installed
  extensions' new builds in the new slot's `ext/` (`rpk sysext-stage`: every check of an install, the new slot's kernel, base
  and `sysext-source`) before the slot is complete, and keeps the running slot's own builds in its `ext/`; `sysext assemble`
  puts a slot's own build in place when the installed copy does not fit (the first start of an update, a roll-back). A
  build that cannot be had holds the update (`held.txt`, `status`'s `held`, the health log: exit 10); `rudolf-update anyway`
  (rudolfd `POST sys/anyway`, the updates helper) downloads it without, for that serial, and `ext-catchup` (after each
  check) fetches the build once published. Tested on stand-in slots: `qt/host/extupdate163_t.sh`. The page's "held" box
  and the notification read `sys/status`'s `held` (item 3's page work, Freebuff's).
- **Status (2026-12-02), item 4** (branch `p19-4-library`, built on item 1's): `iso/systools/libhost.sh` puts the signed
  packages and then their signed list in `rudolfos-library`'s release `ext-ABI16-KVER` (from `rudolf-release.yml` and
  `extensions.yml`), with the "release" environment's secret `LIBRARY_RELEASE_TOKEN` (the owner's: a fine-grained token,
  rudolfos-library only, Contents read and write); without it the upload is skipped with a notice. `sysext-source` names the
  Library's `%k` list first, the release's second, the base's hand-built third. rpk: a Library package may never hold a
  kernel module (`.ko`, compressed or not); a Library-signed list offers no extension and a Library-signed extension is
  refused (as before). Tested by `qt/host/extrel163_t.sh` 7 to 9. **Waiting on the owner:** the token.
- **Status (2026-12-02), item 3, the requests** (branch `p19-3-drivers`): rudolfd's `gpu/driver` (GET: also `offer`, `offerOnce`,
  `removing`, `removed`), `POST gpu/driver/install` (a job, `job.name` nvidia-driver, its steps in `GET job`), `POST
  gpu/driver/use-open`, `POST gpu/driver/offered`; install and use-open only for an administrator whose password rudolfd
  checks; `gpudriver install|use-open|offered`, `good` removing the extension after a start on the open driver; `rpk
  sysext-offer`. Tested by `qt/host/gpudrv163_t.sh`. **The page** (Chromium, then Native the same) is Freebuff's, from the PR's
  description of the requests and states.

### Part 20. Documents shown in the desktop: their styles kept to themselves, the internet asked first, and a second wall (the owner, 2026-12-01 23:14 CST; both editions)
The owner asked whether opening untrusted Word files (Part 1's "Files: Word compatibility") is a vulnerability already handled,
then: "Do both in 1.6.3". **What is handled:** no document can run code. Everything WordPro opens or pastes, and every other
place a file's HTML is shown, goes through `safeHtml` (desktop/sanitize59.js, 1.5.9): the browser's own inert parser, the
elements that run or load things dropped, every `on…` attribute removed, links limited to safe schemes, parsed again until
nothing changes (`sanitize59_t.js`). **Found not handled (2026-12-01):**
- a document's `<style>` elements are kept, and WordPro's editor is part of the desktop page, so a document's CSS applies to
  the whole desktop: it can hide or restyle the desktop's own parts and lay misleading text over them (no code runs); inline
  `position:fixed` does the same from a `style` attribute;
- remote pictures (`src`, `srcset`, `poster`, `background`) and CSS `url(…)` over http(s) are kept: opening a document tells
  its sender's server that it was opened, from where and when (a tracking picture, as in e-mail);
- **no second wall:** the page's Content-Security-Policy allows `'unsafe-inline'` and `'unsafe-eval'` scripts
  (base_v24.html; rudolfd's reply for the page), so a future gap in the sanitizer would run a document's code with the
  desktop's full rights (its rudolfd token, every request the page may make).
Measured: 18 inline `on…=` handlers in the page's templates, 7 `<script>` elements in base_v24.html, one `eval`/`Function` (inside
a bundled library in base_v24.html), Luau as WebAssembly (`'wasm-unsafe-eval'`, not `eval`), 125 places that make HTML from data
in `iso/systools/htmlsinks.json`.

**Items:**
1. **A document's styles kept to the document.** In `safeHtml`'s document mode (WordPro, the viewers, mail, Oracle's reader:
   every caller that shows a file or a message): `<style>` elements are parsed with the browser's own CSS parser (a
   constructable `CSSStyleSheet`, never applied while parsing) and rebuilt with every selector scoped to the document's own
   box (`html`, `body`, `:root` and `*` mapped to it), `@import`, `@namespace` and remote `@font-face` dropped, `url()` kept
   only for `data:` pictures (item 2 for remote ones); anything the parser rejects is dropped. Inline `style` attributes lose
   `position: fixed|sticky` and absolute positioning outside the document. The document's box gets `contain: layout paint`
   and `isolation: isolate`, so nothing in it can be drawn outside it. WordPro's own `<style data-wp>` is made from its
   metadata, as today.
2. **The internet asked first.** In document mode, remote `src`, `srcset`, `poster`, `background` and CSS `url(…)` are kept
   aside, not loaded (the address kept in a `data-` attribute, never fetched); the document shows a bar "This document has
   pictures from the internet. [Show them] [Not now]", per document, nothing remembered unless the person chooses "Always
   for this sender/file" where that has a meaning (mail's sender). Links stay links (they open only when clicked, in Oracle,
   as today). The desktop's own pictures and Oracle's web pages are not documents and are unchanged.
3. **A second wall: the page's Content-Security-Policy made strict**, in steps:
   a. **Report first:** a `Content-Security-Policy-Report-Only` header with the strict policy below, its reports sent to
      rudolfd (a request that only counts and logs, `csp/report`, rate-limited, nothing from it reaching HTML), while every
      page test runs (CI) and on the owner's machines: the list of what would break.
   b. **Remove what needs `'unsafe-inline'`:** the 18 inline `on…=` handlers become `addEventListener`; the page's own
      `<script>` elements move into files (or carry a hash the policy lists); style attributes set by the page's code stay
      (styles are not scripts).
   c. **Remove what needs `'unsafe-eval'`:** the one `eval`/`Function` (find which library and whether the desktop ever reaches
      that path; replace or drop it); Luau keeps `'wasm-unsafe-eval'` only; anything else found by step a.
   d. **Enforce** in Chromium (Standard), Lite (WebKit) and Native (WebKit): `script-src 'self' 'wasm-unsafe-eval' blob:`
      (no `'unsafe-inline'`, no `'unsafe-eval'`), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`,
      `form-action 'self'`, and `img-src`/`media-src`/`font-src` limited to `'self' data: blob:` plus what the desktop's own
      features need (named, each with its reason; documents' remote pictures go through item 2's choice).
   e. **(Moved to 1.6.4, Part 0: the owner, 2026-12-02, "Move it to the start of 1.6.4".)** **Trusted Types** in Chromium (`require-trusted-types-for 'script'`, with one policy whose HTML path is `safeHtml`):
      every `innerHTML` that takes data must pass through it, so a new place that forgets to sanitize fails loudly instead of
      opening a hole. WebKit (Lite, Native) has no Trusted Types: there, `htmlsinks.py` stays the check.
   Lua, BlockLua, `.RAPP` apps and Ruffle keep running in their own sandboxed frames and workers, under their own policies.
4. **The new Word readers (Part 1, steps 3–4) built on this:** they produce HTML only through document mode, so a crafted
   `.DOCX` or old `.DOC` gets every protection above; their own limits (zip and paragraph counts, bounds-checked offsets) stay
   theirs.
6. **`.RAPP` apps and the internet (the owner, 2026-12-02: "Ask once per app").** A `.RAPP` app's frame (`www/lib/rapp-frame.html`)
   gets `connect-src 'none'` (and no other way out: images, media and fonts from `data:` and `blob:` only) until the person allows
   it: the first time an app tries, one question "APP wants to use the internet. [Allow] [Not now]", the answer kept per account
   and per app (its signed name, or for an unsigned app its file's hash, so a changed file asks again), and a list in Settings ›
   Privacy › Apps and the internet where each can be taken back. The allowing is rudolfd's (a per-account record, read when the
   frame is served: its policy carries `connect-src` only for an allowed app), never the app's own say. Its tests: an app not
   allowed reaches nothing (fetch, XHR, WebSocket, an image, a form); allowed, it reaches the network and nothing of the desktop
   (127.0.0.1, rudolfd's port, the page's origin still refused); taken back, refused again.
7. **Saved web pages' own scripts, sandboxed (the owner, 2026-12-02: "Run them, sandboxed").** A web page saved to C: opens in
   Oracle in a frame of its own, served with `Content-Security-Policy: sandbox allow-scripts` and no `allow-same-origin` (an
   opaque origin: no desktop storage, no cookies, no rudolfd token), as Ruffle's and Blitzen's frames are: its scripts run, its
   own files beside it load (from a per-page address that serves only that page's folder), and it can reach the internet only as
   a web page would (no 127.0.0.1, no rudolfd). A saved page's script that tries the desktop, rudolfd or another saved page:
   refused (tested).
8. **Tests:**
   - `sanitize59_t.js`: a document's `<style>` cannot change the desktop (a rule on `body`, `.taskbar`, `*`, `:root`,
     `@import`, `url(https:…)`, `position:fixed` over the screen: the desktop's own elements unchanged, computed);
   - remote pictures not fetched until "Show them" (a local test server counting requests: 0, then 1);
   - the strict policy: every page test (Chromium, Lite, Native) passes with it enforced and reports nothing; a document
     carrying a script and an inline handler that pass a deliberately weakened sanitizer still cannot run (the policy is the
     second wall, tested by turning the first one off in the test only);
   - Trusted Types: an `innerHTML` with data and no policy is refused in Chromium.
- **Who builds it:** Claude (the page's security: the sanitizer, the policy and rudolfd's report request).
- **For the owner (hardware):** on Chromium, Lite and Native: open a Word file, a web page saved to C:, and a mail with pictures;
  the desktop looks as before, pictures from the internet wait for "Show them", and nothing else changed.
- **Status (2026-12-02), item 7** (branch `p20-7-saved-pages`, built on item 6's): **built.**
  - **What is served:** a page saved to C: (`file:///C:/…/PAGE.HTML`) is shown at once with "Opening PAGE.HTML…", while
    `desktop/savedpage63.js` hands rudolfd the page and the files beside it that are its own: the files it names (`src`, `href`,
    `poster`, `data`, `url(…)`; relative addresses only) and everything under `PAGE_files/` (as browsers save pages), at most 400
    files, 8 MB each, 24 MB in all, names in lower case (C: ignores case, a page's addresses do not); files kept on the disk are read
    through their own links. Then the tab's frame is `/sp/ID/page.html`, sandboxed to `allow-scripts`. Without rudolfd's answer (an
    older rudolfd, the web demo) the page is shown as before, where its scripts do not run.
  - **rudolfd** (`iso/sys/rudolfd-saved.inc`): `POST oracle/saved/new` (a folder in `/run/rudolf/sp/ID`, ID 32 hex digits from
    `/dev/urandom`; at most four, the oldest removed first), `POST oracle/saved/put?id=ID&path=REL` (the body; REL lower case,
    letters, digits and `._-~+,()@!$&'=` and space, at most six folders deep, never `..` or a name starting with `.`; created, never
    overwritten; over the limits 413), `POST oracle/saved/drop?id=ID`. Each folder is the account's that made it (`HOME_SESSION`):
    another account's is neither served nor changed. `GET /sp/ID/REL`: the desktop's only (the peer check, done before the narrow
    confinement as for the page), no token (a frame cannot send one); every folder and the file opened one name at a time with
    `O_NOFOLLOW` under the page's own folder (no link followed); served with `Content-Security-Policy: sandbox allow-scripts`
    (no `allow-same-origin`: an origin of its own, no storage, no cookies, no token, no access to the desktop) and a policy that
    loads only that folder (`http://127.0.0.1:8080/sp/ID/`, its path: never rudolfd's API, the desktop's page or another saved
    page) and `https:`/`wss:` (never `http:`, so never 127.0.0.1's other services), scripts inline and eval as a web page's, no
    plug-ins, forms closed (the frame's own sandbox).
  - **Tests:** `qt/host/savedpage163_t.sh` 14/14 (rudolfd's code: the id, the files kept and served, every bad name refused,
    nothing above the folder, `.acct`/`.used` never served, links put there by hand neither followed nor written through, another
    account, the 24 MB limit, four folders, drop, POST only, the peer check); `qt/shell2/savedpage163_t.js` 15/15 (Chromium, the
    desktop's enforced policy, `/sp/` and the requests served by rudolfd's code through `fixtures/savedapi.c`): the page's inline
    script and its own script file run, its data file loads, origin null; the desktop's storage, cookies, the page that shows it
    and the token refused; rudolfd's API (with or without a token), the desktop's page, its files and its other port refused;
    above its folder, C:\OUTSIDE.TXT and `/sp/` refused; https reached, an http picture from 127.0.0.1 refused; another saved
    page refused even with its address; only the page's own files sent (not NOTES.TXT beside it); the desktop's policy reported
    nothing. `oraclefile60_t.js` 7/7 and `orareader61_t.js` 32/32 (their stand-in answers no `oracle/saved/new`: the page is shown
    as before).
  - **Left:** Find in page, reader mode and Oracle's own `tel:` and hover handling reach only pages Oracle draws itself (srcdoc);
    a saved page shown from its own address is another origin by design, so they do not reach it (they could, through messages
    the page sends, in a later step). Lite and Native (WebKit) not run here.
  - **Follow-up (2026-12-03, the Oracle file check's red; Claude, scheduled task):** `tel:` and hover now reach a saved page (the copy
    handed to rudolfd carries Oracle's two frame scripts at its end; the page on C: unchanged); the 1.6.0 owner refresh
    (`frameOwnerRefresh`) covers `/sp/` frames too (it only looked at srcdoc frames, so a fresh window could stay on "Opening
    PAGE.HTML…" in Rudolf's Chromium 158: QEMU's 3a); and a capturing `message` listener refuses everything a `/sp/` frame (or a
    frame inside it) posts to the desktop but those two scripts' messages (before: a saved page's own script could make Oracle go
    to an address or open an app; `oext25.js` and `games58.js` take messages without checking who sent them). `orasaved163_t.js`
    3/8 before, 8/8 after. Find in page and reader mode still do not reach a saved page.
- **Status (2026-12-02), item 6** (branch `p20-6-rapp-net`): **built.**
  - **The frame:** `www/lib/rapp-frame.html` is closed by itself (its `<meta>`: `default-src 'none'`, scripts inline and eval only,
    pictures, media and fonts from `data:` and `blob:`, `connect-src 'none'`, `frame-src 'none'`, `form-action 'none'`), and rudolfd
    serves it with the same policy in its header (`RAPP_CSP_OFF`, `rudolfd-rappnet.inc`). The app runs in a frame inside that one
    (srcdoc, sandboxed again, its own origin, with the frame's policy): the outer frame's `frame-src 'none'` is what stops the app
    navigating its own frame away (found while testing: a policy of the app's own cannot stop that) and opening a copy of the frame
    with an allowed app's key. A refused navigation or form leaves the app's frame on an error page (Chromium's own behaviour).
  - **The choice:** rudolfd's, per account (the signed-in one, `HOME_SESSION`, never one the request names; nobody signed in and
    the guest have none) and per app, in `/persist/etc/appnet/ACCOUNT` (root's, 0600). An app's key is the SHA-256 of its id and its
    page (`rappKey`): a `.RAPP` has no signature, so there is no signed name to use yet, and a changed app asks again. The desktop
    asks for the frame as `lib/rapp-frame.html?k=KEY`; rudolfd reads its record and, only for an allowed app, serves it with
    `RAPP_CSP_NET` and without the file's closed `<meta>`: `https:` and `wss:` only (requests, pictures, media, fonts, scripts,
    styles), so rudolfd (`http://127.0.0.1:8080`), its extensions' port and the desktop's page, all plain http, stay out of reach;
    frames and forms stay closed.
  - **The question:** the app's first refused try (the frame's `securitypolicyviolation` for an http(s)/ws(s) address) sends one
    `net` call; the desktop asks "APP wants to use the internet. [Not now] [Allow]" only when rudolfd has no answer for that app and
    account, keeps either answer (`rapp/net/allow`, `rapp/net/revoke`: asked once per app), and on Allow starts the app again.
    A preview (the Code Editor's) is never asked and has no internet.
  - **Requests:** `GET rapp/net` (the signed-in account's list: key, name, allowed, when), `POST rapp/net/allow?key=K&name=N`,
    `POST rapp/net/revoke?key=K[&name=N]` (409 with nobody signed in). Narrow confinement (it writes `/persist/etc` only);
    `confinepure.py` and `winapi.py` updated (the page, and the native Settings).
  - **Settings › Privacy › Apps and the internet** (`desktop/appnet63.js`; native: `settings_priv.c` `appnet_sec`): each app, Allowed or
    Not allowed, and Take back or Allow (the change applies the next time the app opens). The native page compared with the web
    one (`settings_t.sh priv`): 9/9, 0.38–0.52 % of the pixels differ.
  - **Tests:** `qt/host/rappnet163_t.sh` 14/14 (rudolfd's code: nobody signed in and the guest refused, bad keys, allow, list, the
    frame closed or open by the account's choice, taken back, another account's choice never used, a name cannot add a line, 0600);
    `qt/shell2/rappnet163_t.js` 18/18 (Chromium, the desktop's enforced policy, the frame and `rapp/net` served by rudolfd's code
    through `fixtures/rappnetapi.c`): not allowed, fetch, XHR, WebSocket, a picture, a form, its frame navigated and a frame of its own
    with an allowed app's key reach nothing, asked once; allowed, it reaches an https site but still never rudolfd's API, page or
    other port, plain `ws:` or `http:`; taken back in Settings, refused and not asked again; another account (bob) is asked and ann's
    choice is not used. `csp163c_t.js` 18/18 (the app now one frame deeper).
  - **Left:** WebRTC (`RTCPeerConnection`) is not governed by Content-Security-Policy in Chromium or WebKit, so an app not allowed could
    still reach a STUN/TURN server it names; closing that needs the engine (a policy for the app's frames) and is a 1.6.4 item.
    Lite and Native (WebKit) not run here: the frame, its nesting and its policy are standard and the same on both.
- **Status (2026-12-02), item 3d** (branch `p20-3d-enforce`): **enforced.**
  - rudolfd's page reply sends `Content-Security-Policy` (no longer Report-Only): `CSP_SCRIPT` with the page's own hashes and
    `CSP_REST`, reports still to `csp/report`. The page's own copy (its `<meta http-equiv>`) is written by `build19.py`
    (`csphash.policy`) from rudolfd.c's two lines and the same hashes (less `frame-ancestors` and the report address, which a
    meta cannot carry), so Chromium, Lite and Native have it even from a server that sends none. No `'unsafe-inline'`, no
    `'unsafe-eval'` anywhere (`noremote.py`, `noremote162_t.js` and `cspreport163_t.sh` check it).
  - **What the desktop's own features need, named:** `img-src` and `media-src` are `'self' data: blob: https: http:`: Oracle's own
    pages are srcdoc frames with the page's policy and show the web's pictures and media (Wikipedia's pictures, the map's tiles,
    the search results' pictures, Flathub's app icons, a picture, song or film opened by its address: `mediaDoc`), and a
    document's internet pictures load once the person chose Show them (item 2's choice keeps them back before that; the policy
    cannot tell the two apart). `font-src 'self' data: blob:` (no feature needs another). `connect-src` stays unlimited (1.5.9's
    reason: downloads and the apps' imports).
  - **The page tests:** the harness enforces (`iso/qt/csp`, `CSP_ENFORCE=1`, the default in `csp-check.yml`): the same policy
    as rudolfd's, on the desktop's own page only (a test's stand-in desk is left alone), a test's own values injected at the top
    of `<head>` (before the page's `<meta charset>`) listed by hash, as the page's own are. String predicates
    (`waitForFunction("…")`, which evals in the page on every poll) are polled from the test, each try a CDP evaluation
    (keyring60, blzdev60, blzguard161, blitzknow60, signin_t; same_t's one made a function). net57's and games58's test frames
    are files of the test's own, not srcdoc frames. `sanitize59_t.js` and `hostile59_t.js` test the first wall alone (their canaries are inline
    handlers, which the second wall would stop: the page is served there without its policy, said in the test).
  - **The second wall, tested:** `csp163d_t.js` (12/12; 6/12 with the policy taken away, so it tells): safeHtml weakened in the
    test (it gives back what it gets), a document with scripts, handlers, a javascript: link and form, a srcdoc frame and another
    site's script shown in the page, inserted as a fragment (where a `<script>` would run) and opened in WordPro: nothing runs,
    each stopped thing is reported; eval, Function, setTimeout with a string, an added inline script, a javascript: frame and an
    innerHTML handler refused; WebAssembly (Luau) still compiles. `csp-check.yml` runs it with csp163, b, c and sanitize59 on
    every pull request that touches the policy (`wall`).
  - **Reports over the whole page-test suite, enforced:** see the PR (Chromium: every `shell2` test; WebKit: the Lite tests
    and native59). Before (item 3a's run on `main`, reported only): 36 distinct, 269 reports.
  - **Left:** item 3e (Trusted Types). Measured with `CSP_TT=1` (Trusted Types reported only, through the harness): one test
    (office_t) alone hands 57 distinct places' plain strings to sinks (innerHTML 170 times, DOMParser 35, insertAdjacentHTML 3,
    a script's src 4, a service worker 2); the page has about 1,000 `innerHTML` assignments (912 `innerHTML=`), 18
    `insertAdjacentHTML`, 11 `parseFromString`, 9 `srcdoc`. Each must go through a policy (safeHtml's for data, a reviewed one
    for the page's own templates) before `require-trusted-types-for 'script'` can be enforced; a default policy that lets
    everything through would only rename the hole. A part of its own (1.6.4), worked file by file with `htmlsinks.json` as the
    list. The owner's two open choices are unchanged here (items 6 and 7, their own task).
- **Status (2026-12-02), items 1 and 2** (branch `p20-1-docmode`): document mode in `desktop/sanitize59.js`, as
  `safeHtml(html, {doc: BOX})`, with `docShow(BOX, html)`, `docBar(BOX)`, `docHtml(BOX)` and `docClone(BOX)`.
  - **Styles:** a document's styles are read by a constructable `CSSStyleSheet`, never applied while parsing, and written
    again with every selector scoped to `[data-rdoc="N"]`. `html`, `body` and `:root` become the box, and a rule reaching the
    box itself keeps only how text and colour look (no position, size, margin, transform or z-index). `@import`,
    `@namespace` and the other at-rules are dropped. `@font-face` stays only with a data: font, renamed for the document,
    and `@keyframes` are renamed too. `url()` stays only for data: pictures. `position: fixed` and `sticky` leave style
    attributes. The box gets `contain: layout paint` and `isolation: isolate`.
  - **Pictures from the internet:** remote `src`, `srcset`, `poster`, `background`, `lowsrc`, `dynsrc`, the `href` of
    SVG's image and use, and CSS `url()` are kept in `data-rdoc-…` attributes and never fetched until Show them.
  - **Saving:** gives back the document's own CSS and addresses (`docClone`).
  - **Callers:** WordLite's `showDoc`, WordPro's `clean()` and `loadDoc` (opening and pasting). The Word readers (Part 1)
    give their HTML to WordPro's `loadDoc`, so they get all of it.
  - **Not yet:** Oracle's view of a file on C: (a sandboxed document of its own, so styles cannot reach the desktop; its
    remote pictures still load) waits for #881, which changes the same lines. Oracle's reader already strips a page's
    styles. A received mail is never shown here (Mail only sends).
  - **Tests:** `sanitize59_t.js` 7 to 13.
- **Status (2026-12-02), item 3c's rest** (branch `p20-3c-runner`, built on item 3b's):
  - Blitzen's sandbox, its pages' preview and `.RAPP` apps run in files served with their own policy, always sandboxed:
    `www/lib/blzbox-run.html` (a run: its worker started from what the desktop sends; `default-src 'none'`, eval in the worker
    only), `www/lib/blzbox-page.html` (a preview: the page Blitzen wrote in a srcdoc frame inside it, both policies; pictures
    and media only from `data:` and `blob:`, which the old outer frame's `default-src 'none'` had blocked) and
    `www/lib/rapp-frame.html` (the app's HTML becomes the frame's document with the `window.rudolf` bridge; the policy the apps
    had in the desktop's page). rudolfd serves the three with `Content-Security-Policy: sandbox …`, so they have no origin
    also when opened some other way. Nothing of theirs is in the desktop page's policy any more.
  - The native apps' page (`oapage61.py`): a late module's `let`/`const`/`class` names are read through closures the module
    leaves (`__OAG`), not `(0,eval)`; each late module, run as a script element, is listed by hash in that page's meta.
  - Measured (`qt/shell2/csp163c_t.js`, 18/18, Chromium, the strict policy enforced): Blitzen's JavaScript and Lua, a
    preview, a `.RAPP` app with its inline handler and the bridge, and a late name of the apps' page run, reach nothing and
    report nothing; against item 3b's page the same test gives 6/18. `blzbox161_t.sh` Standard 55/55.
  - **Left:** the `.RAPP` frame's policy keeps the apps' network as it was (no `connect-src`): whether apps may reach the
    network at all is the owner's call (there is no network permission). Saved web pages' own scripts (the same kind of
    frame, the owner's call). Item 3d: the page tests' own injected scripts and string predicates, then enforcing.
- **Status (2026-12-02), item 3b** (branch `p20-3b-inline`, built on item 3a's):
  - rudolfd injects no script: its values come as `<script type="application/json" id="rudolfd-boot">`, read by the page's first
    script, which also starts the error reporter and the storage copy (LSJS, from rudolfd.c).
  - `build19.py` lists every inline script of the page (and of the native apps' page) by SHA-256 in
    `<meta name="rudolf-script-hashes">` (`desktop/csphash.py`); rudolfd adds them to the policy's `script-src`.
  - The frames the page draws itself have the page's policy: their scripts are fixed texts in `desktop/frames63/` (`FRAMEJS`,
    hashed too, put in with `frameJs`), what they need comes as data (`frameData`), and links and buttons carry `data-u`,
    `data-act` and `data-arg` (`frames63/oracle-go.js` follows them). Done: Oracle's wrapper and all its own pages (start,
    bookmarks, history, search, safety, downloads, files, media, web search, Wikipedia, the map, find in page, hover, tel:),
    the reader, Memory's reload, the blocked-site page, the extensions page and Ruffle's pages. The first Oracle (dead code,
    replaced by its v2) is gone. The reader resolves its article's addresses itself (no `<base>`).
  - Host and QEMU tests read the token as `"token":"…"` too (both forms).
  - Measured: under an enforced policy of hashes only, the page and Oracle's pages report nothing (`qt/shell2/csp163b_t.js`);
    over the Oracle tests with the policy reported, only the tests' own injected scripts and the reader test's deliberate attack.
  - **Left:** Blitzen's sandbox (`blzbox61.js`) and the `.RAPP` apps and previews (`apps25a.js`) run code that is not the page's:
    they need a frame served with its own policy (item 3c); the native apps' page reads its lazy names with `(0,eval)`
    (`oapage61.py`, item 3c); the page tests' own injected scripts and string predicates (item 3d). Saved web pages' own scripts
    no longer run in Oracle (they would need the same frame of their own).
- **Status (2026-12-02), item 3a** (branch `p20-2-csp-report`): rudolfd's page reply carries `CSP_STRICT` (item 3d's policy)
  as `Content-Security-Policy-Report-Only`, its reports to `POST /api/csp/report` (`iso/sys/rudolfd-csp.inc`): the one
  request taken without the token (a browser's report cannot carry it), from the desktop only (the peer check); counted and
  logged as plain fields (the directive, an address's origin only, the file's name and line, 40 characters of the sample),
  60 a minute and 2000 a start at most; `GET csp/report` gives numbers only. The page tests run with the same policy reported
  through `iso/qt/csp/` (cspwatch.js for Chromium's tests, py/sitecustomize.py for the WebKit ones, cspcollect.js,
  cspsum.py, cspall.sh) and `csp-check.yml`; the list is in the PR. Tests: `qt/host/cspreport163_t.sh`.
- **Status (2026-12-02), item 3c, first** (branch `p20-3-noinline`): the one `eval`/`Function` the plan named is JSZip's
  (bundled in base_v24.html), in its `setImmediate` fallback: `new Function(""+e)` for a callback given as a string, which
  JSZip never does, so the desktop never reached it; it is now an empty function. Three more were found: the first
  Calculator's `Function` (dead code: the v2 Calculator's later definition had replaced it; removed), the Start menu's quick
  sum (now the v2 Calculator's `calcEval`) and the developer console's JavaScript (`Function`, for administrators: it now
  says why it no longer runs, and still runs Lua). Luau keeps `'wasm-unsafe-eval'` only. Still to do for 3c: Blitzen's
  sandbox (`blzbox61.js`) runs its code with `Function` in a blob: worker made by the page, so it has the page's policy:
  it needs a frame of its own with its own policy, as Ruffle's. (Done since: item 3c's rest, above.) Tests: `qt/shell2/csp163_t.js` (no eval in the built page
  and its files; the quick sum and the Calculator; under a policy that forbids eval, none tried).

### Part 21. The Linux terminal before stable (the owner, 2026-12-02 21:18 CST; both editions)
The owner, installing the Claude desktop app in the Linux terminal on Native: `echo "deb ..." | sudo tee FILE` showed the password as
it was typed, then "su: Authentication failure". "This and any other terminal-based bugs needs to be fixed before promotion." **A
promotion to stable waits for this part.** Branch `terminal-fixes` (Claude). Each fault was found in real Debian 13, as mkdebian.sh
makes it, typed at in a login shell on a pseudo-terminal (`qt/host/debterm163_t.sh`, its workflow `debterm163-check.yml`):
1. **sudo and a command's own input.** Until Debian's own sudo is installed, `sudo` is Rudolf OS's stand-in, which runs su; su asks
   on its standard input, so a command given input of its own (`... | sudo tee FILE`, `sudo cmd < file`) gave su that input as the
   password, could not hide what was typed, and failed (what was typed then ran as a command). Now the password is asked on the
   terminal (/dev/tty) and the command still reads its input; with no terminal at all, it says so (and how). The stand-in is
   Rudolf OS's own file (`/usr/lib/rudolf/debian-sudo`): mkdebian.sh installs it, and rudolf-debian binds it read only over an
   installed Debian's (sudo_current) while that file is still the stand-in, so the fix reaches every Debian set up before, at its
   next start, without waiting for the four-weekly image.
2. **sudo and sbin.** su kept the caller's PATH, which has no sbin: `sudo useradd`, `sudo dpkg-reconfigure` and the like were "not
   found". Now root's PATH, as Debian's sudo (secure_path).
3. **sudo's options.** Only one leading option was dropped, the rest taken as the command: `sudo -i`, `sudo -u USER`, `sudo -E`
   failed. Now -i and -s (a root shell, or the command through one), -u USER (runuser), -S, -n, -v, and -E -H -k -- taken.
4. **Pasting.** The Terminal sent a paste as typed keys, each newline an Enter: a pasted block ran line by line at once (bash asks
   for bracketed paste, which was bypassed), and a line of it could be taken by a password prompt. Now through xterm.js's own
   paste (`term26.js`): marked as pasted, it waits at the prompt for Enter. (`termtabs63_t.js` case 7.) Native's and Lite's
   WebKitGTK give the Paste key the clipboard as Chromium does (checked on 2.52).
5. **"command not found" with no word of what to do.** Debian's minimal image has no curl, wget, nano, less, git, ssh or gpg, so the
   instructions people follow ended there. Debian's /etc/bash.bashrc runs /usr/lib/command-not-found when it exists; Rudolf OS's
   (`/usr/lib/rudolf/debian-cnf`, no package database needed) says which package has the command and the `sudo apt install` line
   (with `apt update` first while APT has no lists). Written by mkdebian.sh, and by rudolf-debian at start when there is none or it
   is still Rudolf OS's (cnf_current: a copy, so Debian's own command-not-found package can replace it).
6. **Debian's own sudo, curl, ca-certificates, nano and less, in the image** (the owner, 2026-12-03, choosing from the choice
   below: "include all of those"). mkdebian.sh installs them into the Debian image itself ("Debian's own packages", before the
   Rudolf OS settings), so setup needs no network of its own for them and takes no longer: Debian's sudo remembers the password
   for 15 minutes, `curl ... | bash` and https work at once, and nano and less are there. The stand-in stays at
   /usr/local/bin/sudo and hands over to Debian's sudo (`[ -x /usr/bin/sudo ] && exec /usr/bin/sudo`); a Debian set up by an
   older Rudolf OS keeps the stand-in (items 1-3) until `sudo apt install sudo`. debian.txt gains a `packages` line. The
   release rebuilds the image every 4 weeks, and (2026-12-03, once the token could push workflows) at once when the
   published debian.txt's `packages` line differs from mkdebian.sh's `PKGS` (an image from before Part 21 has none), so the
   first release run after this merges (every 6 hours) publishes the image with Debian's own packages. debterm163_t.sh cases 13-17 (the packages, the owner's case through Debian's sudo, a wrong password, root's
   PATH and -u, curl with https, nano, less); cases 1-7 still test the stand-in.
- **The owner's choice (answered 2026-12-03, item 6):** the stand-in asks for the password every time (Debian's sudo remembers it
  for 15 minutes): `sudo apt install sudo` gives Debian's own. Whether setup should install Debian's sudo (and curl,
  ca-certificates, nano, less) itself: yes, built into the image.
- **The owner's checklist (Native, the Dell):** `echo test | sudo tee /tmp/t` asks without showing the password and writes the file;
  `curl` says how to install it; paste two lines with the Paste key: they wait at the prompt until Enter. **With a Debian set up
  from the new image** (Settings › Apps › Linux: remove, then set up again; your home folder's files stay): `sudo whoami`
  asks once, then a second `sudo whoami` within 15 minutes does not ask; `curl -I https://debian.org` answers; `nano` and `less`
  open. (Debian's sudo inside Rudolf OS's user namespace is only checked here: CI runs it as real root in a chroot.)

**Status (2026-12-04, Claude): a tab's programs end with it** (the owner, 2026-12-03: `hollywood` kept running after its
window closed, its tmux server starting cmatrix after cmatrix, each failing at once). rudolf-debian marks each tab's shell
(`RUDOLF_TERM=ID`, kept through sudo by `/etc/sudoers.d/rudolf-term`) and ends every process of the sandbox carrying that mark when
the tab closes, when its shell ends, or after ten minutes with nothing asking for the tab (a window gone without closing it).
iso/qt/host/debtermend163_t.sh 7/7 (background, setsid and nohup programs; another tab's and a Linux app's untouched).
Known: a program that clears its environment (`env -i`) loses the mark and is not ended. A Debian set up before this release
gets the sudo line when it is set up again; until then a program started with Debian's own sudo there is not ended.

### Part 22. One file chooser: File Explorer, for the desktop's apps, Oracle's pages and Linux apps (the owner, 2026-12-03 06:55 CST; both editions)
The owner saved a picture from the Claude desktop app (a Linux app, Electron) and got GTK's own dialog on Debian's home folder: "Why does
trying to save objects go to a place other than the desktop's own file explorer app?" Then: "Yes, add the fix to 1.6.3. Also, options in
browsers and on the desktop like 'upload a photo...' should open the file explorer app in the appropriate section from where the user can
select the file to be uploaded/used/etc." And what File Explorer is for: "The file explorer is intended to be the default method that
Rudolf's desktop environment uses to see whatever is stored on the computer that it can reach - disk, USB, cloud, bluetooth devices,
everything. It should work the same way that a file manager on any other desktop works and the view permissions for user/admin should
be appropriately set as well." The owner's split (2026-12-03 07:05 CST): **the chooser in 1.6.3 (this part), the reach in 1.6.4**
(docs/plan-1.6.4.md Part 12: the real file system with each account's permissions, phones, Bluetooth, cloud).
**Today there are three choosers, and none is File Explorer:** the desktop's apps (Notepad, WordPro, the Paint apps: `filedlg59.js`
fileDlg, the account's files); Linux apps through rudolf-portal's FileChooser and Lite's web pages (`linux26.js` lxFileDialog, Debian's
home folder only); and Oracle on the Chromium desktop and on Native, whose Chromium shows its own (GTK's) dialog. Most Linux apps (GTK,
Electron) never ask the portal at all unless told to, so they show GTK's dialog, whose "Desktop" and home folder are Debian's own, not
the account's (Documents, Pictures and Downloads there are the account's: rudolfd binds them; Desktop, Music and Videos are not).
1. **File Explorer has a "choose" mode** (Freebuff: the page, with fileDlg and lxFileDialog as its model): `explorerPick({mode:
   'open'|'save', multiple, types, name, title, who, start})` opens File Explorer itself (its sidebar, folders, views, search,
   preview, everything but changing files) in a window of its own above the asker, with a bar at the bottom: for "open", the
   chosen file(s) and Open; for "save", a name box, the type list and Save; Cancel. Its title says who asks ("Choose a picture to
   upload to github.com", "Save a picture from Claude"). **Where it opens** (the "appropriate section"): a picture is asked for
   (image types): Pictures; music: Music; a video: Videos; else the folder that asker last used (kept per app and per site), else
   Documents; a save opens where that asker last saved, else Downloads for a web page and Documents for an app. Only places a
   file can really be handed over are offered when the asker is outside the page (a website, a Linux app): the account's
   folders, the drives; never C:\'s system folders, never another account's. The same in Chromium, Native and Lite.
2. **Everything asks it:** fileDlg (the desktop's apps) and lxFileDialog (Linux apps, Lite's pages) become explorerPick, their
   callers unchanged; the native apps' file dialogs (WordPro, SheetPro: rui's "choose a file", now GTK's) ask it through the shell
   as Settings' rows do. (Freebuff, with item 1.)
3. **Oracle's pages on the Chromium desktop and on Native** (Claude: rudolf-launch, Chromium's private pipe): each Oracle tab's
   target gets `Page.setInterceptFileChooserDialog`, so Chromium shows no dialog of its own; on `Page.fileChooserOpened`, the
   input's accept and multiple are read, and the question goes to the desktop as a portal request (rudolfd's portal/req, as Linux
   apps' do: answered by the desktop page on Chromium and by a page of one action on Native, both of which already answer them),
   with the site's name; the answer's files are given back with `DOM.setFileInputFiles`, **only regular files in the account's
   own folders as they are on disk** (/home/rudolf/{Desktop,Documents,Downloads,Music,Pictures,Videos}, no "..", no link out), else
   nothing (the input stays as it was). Private windows the same; Tor windows the same (the file goes to the site through Tor).
   Lite: rudolf-webkit already hands its pages' choosers to the desktop; it now opens File Explorer (item 2).
   **Status (2026-12-03, Claude): done** (rudolf-launch `fc_*`; linux26.js lxPortal names the site). Measured with a real Chromium
   (iso/qt/native/orafile163_t.js): the click asks the desktop, the answer's files reach the site whole, a file outside the
   account's folders ("..", a link, a hidden folder, elsewhere) is refused, Cancel and a page that leaves withdraw cleanly, the
   desktop's own page is never taken, both ways rudolf-launch runs. **Not possible:** a folder input (webkitdirectory): Chromium
   takes a folder handed to it over DevTools but never lists its files inside a Controlled Frame, so the site would get nothing;
   the person is told instead. The dialog drawn is today's (lxFileDialog) until items 1-2 make it File Explorer.
4. **Linux apps ask it** (Claude: rudolf-debian's environment for Debian's apps; Flatpak apps ask the portal already): GTK 3 apps
   with `GTK_USE_PORTAL=1`, GTK 4 apps with `GDK_DEBUG=portals`, Qt apps with `QT_QPA_PLATFORMTHEME=xdgdesktopportal` where that
   plugin is there; Electron and Chromium-based apps (Claude, VS Code, Chromium itself): first find what makes them use the
   portal's FileChooser (Chromium's SelectFileDialogLinuxPortal, `--xdg-portal-required-version`, the portal's version property
   rudolf-portal answers), measured with a real Electron app on GitHub's runner before anything is set. Each kind tested against
   rudolf-portal. rudolf-portal's FileChooser gives what Linux apps send (current_name, current_folder, filters, choices) to the
   chooser, and answers with the account's folders as Debian sees them.
   Measured 2026-12-03 (Claude, Electron 33.2.1, rudolf-portal on a private session bus): its Save dialog never asked the
   portal, as it is, with `GTK_USE_PORTAL=1`, with `XDG_CURRENT_DESKTOP=GNOME`, or with `--xdg-portal-required-version=3`
   (each after a 3 s wait): it showed GTK's own dialog every time. Electron's route is still to be found (Chromium's rule for
   choosing the portal: the portal's version and the D-Bus name it looks for at start-up).
   **Status (2026-12-03, Claude): done.** Electron's route found: Chromium asks the portal's FileChooser only when it says
   version 4 or more (it said 3); rudolf-portal now says 4 to Linux apps (its OpenFile already reads v4's "directory") and 3, as
   before, to the desktop's own browser and Lite. rudolf-debian gives Debian's programs (not root's) `GTK_USE_PORTAL=1`,
   `GDK_DEBUG=portals` and `QT_QPA_PLATFORMTHEME=xdgdesktopportal`. Found on the way: GTK 3 crashed when a dialog was cancelled
   (the answer had no "uris"; GTK 3.24 reads them unchecked): fixed in rudolf-portal. Checked by iso/qt/host/debportal163_t.sh
   (Electron 33.2.1 Open and Save, GTK 3 Open, Save and Cancel, GTK 4 on GitHub's runner). Not covered: GTK 3 apps that use
   GtkFileChooserDialog directly rather than GtkFileChooserNative (GTK draws those itself, whatever the setting).
5. **The account's Desktop, Music and Videos are shared into Debian** as Documents, Pictures and Downloads are (rudolfd's binds,
   rudolf-debian's rebind; the page's copy to disk: linux26.js LX_SHARED), so "Desktop" in any dialog is the account's desktop.
   (Claude: rudolfd's binds.)
- **Tests:** File Explorer's choose mode (each starting place, the bar, open one and several, save with a type, an existing name,
  Cancel; only handable places offered to a website); each asker on the three engines: a desktop app, an Oracle page's "Upload a
  photo" (a stand-in site with `<input type=file accept=image/*>` and `multiple`), Lite's page, a GTK 3 and a GTK 4 app and an
  Electron app in real Debian (the portal's question reaching the page, the file handed back, the app getting it); rudolf-launch:
  a path outside the account's folders, a link, "..": refused; Desktop, Music, Videos seen in Debian.
- **The owner's checklist:** on the Dell (Native) and the Vivobook (Chromium): GitHub's "Upload a photo…" opens File Explorer in
  Pictures and the photo uploads; Notepad's Save as opens File Explorer; the Claude app's "Download as PNG" opens File Explorer and
  the file is in the chosen folder; "Desktop" saves to the desktop.
- **Order:** item 5 and item 4's GTK switches first (small, and the owner's case), with item 3; then items 1 and 2 (Freebuff), which
  every asker then uses. A promotion to stable waits for this part (the owner: "add the fix to 1.6.3").
- **Status (2026-12-03):** items 1 and 2 are in on `p22-explorer-pick`, one PR to `main` for Claude's review. `explorerPick` is
  File Explorer's choose mode (`desktop/xpick63.js`; the window hooks in `desktop/files25.js`), `fileDlg` and `lxFileDialog` ask
  it (the old lxFileDialog dialog is gone), and the page's own pickers that choose the account's files do too: Packages › Install
  from a file…, a VPN's file, Restore a backup (Settings and Office's Open), the Media player's Files…, the Game Boy and Flash
  players' open, Emu's Open a file…, and Add games. Its page tests are `iso/qt/shell2/xpick63_t.js` (41 checks) and
  `iso/qt/shell2/orafile163_page_t.js` (7, moved here from #937's own dialog: a website's question through the portal opens the
  chooser, named for the site, in Pictures), run by `.github/workflows/xpick-check.yml`; the portal's qemu checks (`p160_t.py`,
  `nportal160_t.sh`, `upd_t.py`) now look at the `.xpk` bar and a save outside the page in Downloads. A save's New folder is
  made and named in place -- item 2's one exception (`files25.js`'s `create` starts the rename there too, and Escape in that
  name box cancels the name only). Claude's review round: no time limit on a Native choice (a chooser window that closes
  answers null, its page writing it on `pagehide`), a withdrawn portal request aborts only its own chooser (`xpickAbort(id)`,
  never a global one), a Linux app's Save keeps the typed name's case, the drives are greyed too (`XPK_WHY`) until one can be
  handed over, and the title reaches `W.setTitle` as it is, no longer escaped twice. `nportal160_t.sh` checks both Native
  behaviours (15 checks now): two requests at once, where withdrawing one leaves the other's chooser open and it still answers,
  and a chooser's window destroyed without an answer (the shell's Close), whose page says null on `pagehide` so the asker
  answers at once and the app is told Cancel. Items 3, 4 and 5 (rudolf-launch, rudolf-debian, rui) are Claude's.

### Part 23. Starport GE's white window: web pages inside Windows programs need Wine Gecko (the owner, 2026-12-03 07:15 CST; both editions)
The owner's photo (2026-12-03): Starport GE runs, but after choosing certain options a plain white rectangle covers almost the whole
screen; along the bottom a strip of the game is still drawn (its own bottom bar, a scrolled background, its EXIT button) and the
pointer still moves. Which options is not known yet. Investigated unattended by a scheduled Claude session; branch `wine-gecko163`.
1. **The causes, ranked.**
   - **Most likely: a web page inside the game, with no Wine Gecko.** A Windows program that shows a page inside itself (Internet
     Explorer's WebBrowser control, MSHTML: a game's news, store, rankings or help; an installer's licence page) needs Wine Gecko in
     Wine. Debian has no package of it and turns Wine's own downloader off (its README.Debian for wine: "The automated downloader for
     Wine Gecko is intentionally disabled in the Debian wine packages"), and Rudolf OS never put it there: `rudolf-debian wine` installs
     only `wine wine32:i386 wine64`. Every prefix, the account's own since 1.5.9 and the shared one before it, was made without it.
     Reproduced in Debian 13's Wine 10.0 (`qt/host/winwhite163_t.sh`, workflow `winwhite163-check.yml`): a small 32-bit program of our
     own (`fixtures/winwhite.c`, nothing of the game's) puts an embedded page over its window's top part, and the page is a plain white
     rectangle with the window's own strip below it still drawn, as in the photo; Wine logs `err:mshtml:create_document_object Failed
     to init Gecko`. Not proven for Starport GE itself: no public page says which of its screens are web pages (the owner's item 3).
   - **Less likely: a second window of the game's, raised over it and never painted.** In the same test an unpainted popup is black
     (or what was under it), not white; it would be white only with a white class brush and nothing drawn. Native's handling of
     dialogs and full screen (CHANGELOG 1.5.6, 1.5.4) would also cover the whole screen, not leave the game's bottom strip.
   - **Least likely: the renderer.** DirectDraw through wined3d draws in the same test (a red fill, checked); a renderer that fails to
     present gives black or the whole game, not white after one menu choice.
2. **Fixed: Wine Gecko with Wine** (`iso/sys/rudolf-wineaddons.h`, used by `rudolf-debian`). `rudolf-debian wine` (Install Wine) and
   `rudolf-debian update` (Debian's updates, when Wine is there) put Wine Gecko's 32- and 64-bit .msi files where Debian's Wine looks,
   `/usr/share/wine/gecko`: the version this Wine was built for (read from its own appwiz.cpl; 2.47.4 for Wine 10.0), from
   dl.winehq.org over https only, each kept only if its SHA-256 is Wine's own (pinned; the test also checks them against the ones in
   Debian's appwiz.cpl), never a partial file. A version the table does not know is said, never fetched unchecked. Each prefix then
   installs it by itself the first time a page is shown, with no question, including prefixes made before (tested). Its failure
   does not fail Install Wine: it is said (a Gecko this Rudolf OS does not know is said as needing an update of Rudolf OS, not a retry). `rudolf-debian status` gains `gecko=` (both files of the version noted in `.rudolf-gecko`, which the fetch writes only when they are there for this Wine; the review of #929); Settings › Apps › Linux says
   "Wine is installed, but without Wine Gecko: web pages inside Windows programs … show as a white rectangle" with **Add Wine
   Gecko…** (the same request as Install Wine, which fetches only what is missing; an administrator's, as before;
   `qt/shell2/winwhite163_t.js`). No rudolfd request changed; nothing of the per-account users or the confinement changed.
   **Follow-up (the owner's ThinkPad, 2026-12-05: `/usr/share/wine/gecko` held no file at all — Install Wine ran 2026-12-03 13:08
   UTC, before #929 added the fetch, and both files arrived together with Debian's update at 02:10 UTC; while only the first of the
   two was on disk, 64-bit Windows programs' pages stayed blank):** whatever of the two is missing is fetched on its own (the
   script already did), a failure is now said with the file and its reason and leaves no partial file, and a Windows program's
   start fetches the missing one again beside the program (the program is not held up;
   `/run/rudolf/debian/wine-gecko.log`), so a failed or interrupted download mends itself without choosing Install Wine again. A
   file the checksum refused is no longer reported as added. The host test runs the
   fetch against a stand-in https server (`qt/host/fixtures/geckosrv.py`, `RUDOLF_GECKO_URL`, which rudolf-debian's cleared
   environment keeps out of a real one): one file missing → only it is asked for; a bad 64-bit file → refused and said; both there
   → nothing asked (`winwhite163_t.sh`, cases 6a-6c and 9b).
   **Licence and weight:** Wine Gecko is Mozilla's Gecko built by the Wine project, under the Mozilla Public License 2.0, which allows
   shipping it; it is fetched rather than put on the disc because it is 105 MB (55 187 968 + 53 898 752 bytes) that only people who
   install Wine need. Wine Mono (.NET, wine-mono-9.4.0, about 80 MB) is not fetched: nothing has asked for it yet; the same
   mechanism would take it.
3. **The owner's steps (next conversation, the Vivobook or the Dell, in the Linux Terminal as the signed-in account):**
   a. Note which option gives the white window.
   b. `ls /usr/share/wine/gecko` (before this fix: "No such file or directory") and
      `ls -d ~/.wine/drive_c/windows/syswow64/gecko ~/.wine/drive_c/windows/system32/gecko` (the prefix's own copy; none expected).
   c. `cd ~/.wine/drive_c/users/rudolf/StarportGE && WINEDEBUG=err+all,+mshtml,+loaddll wine Launcher.exe 2>&1 | grep -aiE
      'gecko|mshtml|ieframe|shdocvw|ddraw|d3d' | sort -u | head -40`, choose the option, quit the game. "Failed to init Gecko" (or
      mshtml/ieframe being loaded when the option is chosen) confirms the cause. (The folder is the one its launcher,
      /usr/local/bin/starport-ge, goes to; its usual log is /run/rudolf/debian/starport-ge.log.)
   d. With a build that has this part: Settings › Apps › Linux shows "without Wine Gecko" › Add Wine Gecko… (about 110 MB); then the
      same option shows its page. If (c) shows no Gecko line and the page stays white: a photo of Settings › System health's Wine
      line, and the output of (c), for the next diagnosis (the second and third causes above).

### Part 24. Networks that ask you to sign in first (captive portals): found, and signed in to (the owner, 2026-12-04 07:04 CST, "an issue that needs to be prioritized"; both editions)
The owner's photo (the Vivobook, Native, Oracle on https://flathub.org/): Chromium's own page "Connect to network: The
network you are using may require you to visit its login page", with a Connect button. Hotel, school, library, café, airport,
guest and workplace networks give an address, then send every web request to their own sign-in or terms page until it is
answered. Rudolf OS has nothing for them: its network is its own (wpa_supplicant and udhcpc through the network helper, no
NetworkManager), so nothing notices such a network, and Chromium's Connect wants to open the network's page in a new tab,
which Oracle's tabs (Controlled Frames) never get: on such a network a person cannot get online at all. Its firewall limits
only what comes in, and Oracle does not force encrypted DNS, so the network's page loads once something opens it.

1. **Found** (rudolfd, through the network helper's existing lines; nothing new runs as root): when an adapter gets an
   address (udhcpc's event, a fixed address set, Wi-Fi joined), when the person asks (below), and every 5 minutes while a
   portal is waiting, one plain HTTP request is made, **over the network's own DNS** (the one udhcpc wrote), to a check
   address that answers a known text: **Firefox's `http://detectportal.firefox.com/success.txt` ("success")**, and only when
   it gives no answer at all, **Ubuntu's `http://connectivity-check.ubuntu.com/` (an empty 204)** (the owner, 2026-12-04
   07:11 CST: "Firefox (main) and Ubuntu (back-up)"). Three answers:
   - the known text: **online**;
   - a redirect (30x with a Location), or any other page, or the known address's name resolving to a private address:
     **sign-in needed**, the page it was sent to kept (only an http(s) address of the network's; never file:, never this
     computer's own);
   - nothing (no DNS, no route, a time-out after 8 s): **no internet** (as today).
   The state is in rudolfd's network status (`net/status`: `"portal":{"state":"online|signin|none","url":...,"since":...}`)
   and its event (the taskbar is told at once, no polling). Settings › Privacy: "Check whether a network needs you to sign in"
   (on by default) and the check address; with it off, nothing is asked and the person opens the sign-in page by hand (item 3).
2. **Said:** the taskbar's network icon gets the "sign-in needed" mark (a small key over the bars) and its tooltip "This
   network asks you to sign in"; a notification "Sign in to <network name>" with **Sign in**; the Network flyout's
   connected network shows "Sign-in needed" and a **Sign in…** button. Said once per network joined (not every 5 minutes).
3. **The sign-in window** ("Sign in to the network"): a window of its own, an Oracle window in a mode of its own on Chromium
   and Native (rudolf-launch, its own Controlled Frame partition: **in memory only**, never the person's browsing data, its
   cookies and storage gone when it closes), a WebKit window with an ephemeral data manager on Lite:
   - it opens the page the check was sent to (else the check address itself, over plain HTTP, so the network redirects it);
   - its address bar shows the page's address, read only, and a line: "This page is your network's, not Rudolf OS's. Never
     enter a password you use elsewhere.";
   - the network's own pop-ups and new windows open in it (portals often use them); links to other sites too;
   - no downloads, no file uploads, no passwords saved or filled in, no extensions, no notifications, no camera or
     microphone, no system API (it is not the desktop): the same isolation as a private window, plus these;
   - an HTTPS page with a certificate error is shown with its error (never accepted silently);
   - when the check answers online again it says "You're connected" and closes itself after 3 s (and the notification goes).
   Opened by: the notification's Sign in, the flyout's Sign in…, Settings › Network's "Sign in to this network", and
   **Oracle's own "Connect to network" page**: its Connect (a new-window request from Chromium's interstitial, the check
   address `http://www.gstatic.com/generate_204` or the network's page) is taken by the shell and opens the sign-in window
   instead of being dropped. Once signed in, the Oracle tab that showed the error reloads.
4. **What waits behind a portal says so** rather than failing obscurely: Check for updates, the Library, Blitzen's download,
   Flathub and the Debian set-up say "This network asks you to sign in first" with Sign in…. A VPN or Tor turned on waits
   for the sign-in (their traffic would only reach the portal) and says so.
5. **Security and privacy:** the check is one request with no cookies, no identifiers, a plain user agent
   ("Rudolf OS network check"); its answer is only compared, never shown or run. The sign-in window cannot reach the desktop's
   API (rudolfd's peer check and confinement as for Oracle's pages), the person's files, or the keyring. Nothing about the
   portal is kept after the network is left, except the networks' list's "asks to sign in" note.
6. **Tests:** a stand-in network in a network namespace (veth, dnsmasq, a small HTTP server that redirects every request to
   its "terms" page until a button posts, then answers normally; the check address resolved by its DNS):
   - rudolfd: online, sign-in needed (redirect; another page; the name to a private address), no internet; the event; the
     check off; the 5-minute re-check, and online again after the stand-in's button;
   - the desktop (Playwright, Chromium baseline; Lite and Native compared): the icon's mark, the notification, the flyout's
     line and button, Settings' switch;
   - the sign-in window (rudolf-launch with a real Chromium, as orafile163_t.js): opens at the portal's page, its pop-up
     opens in it, posting the terms makes the check pass, it closes itself; its partition holds nothing afterwards; a
     download and a file input refused; Oracle's own interstitial's Connect opens it;
   - Lite's window (rudolf-webkit): the same steps.
7. **The owner's checklist:** a real portal (a café, library, hotel or phone hotspot with a sign-in page; many phones offer a
   "guest" hotspot): on the Vivobook (Chromium) and the Dell (Native), the notification within seconds of joining, the
   sign-in window, Oracle working afterwards.
8. **Who:** Claude (rudolfd's check, the network helper's lines, rudolf-launch's window, its isolation); Freebuff may do the
   taskbar, flyout and Settings rows with the page's own as the model, reviewed by Claude.

9. **Chromium's own portal detection off** in every Oracle window (its "Connect to network" page and its checks to
   `www.gstatic.com`): Rudolf OS's check replaces it, so Google is no longer asked at all, and a window that reaches a portal
   gets item 2's note and Sign in…, not Chromium's page. Whether Chromium's own check from a **Tor** window went outside Tor
   (straight to Google from this computer's address) is measured first and said in the PR; with the detection off it cannot.
   **Measured (2026-12-04, iso/qt/native/crportal163_t.sh):** it did not: behind a SOCKS proxy (a Tor window's
   `--proxy-server`), Chromium's check (`connectivitycheck.gstatic.com/generate_204`, made on a certificate error) went
   through the proxy, and nothing went straight from this computer. Turned off by the policy `AlternateErrorPagesEnabled`
   false (rudolf.json), which also ends Chromium's other "resolve network errors" requests to Google.
10. **Tor windows never make the check, and the check never goes through Tor.** It is made once per network by rudolfd,
   outside every browser window, because behind a portal Tor cannot even start; a Tor window, like Tor itself, waits for the
   sign-in (item 4). Using a different check address for Tor windows would hide nothing: the network sees this computer either
   way, and the check is not tied to anything done in Tor. The sign-in window is never a Tor window.

**Decided (the owner, 2026-12-04 07:11 CST):** Firefox's check, Ubuntu's as its back-up.

#### Done (2026-12-04)
- rudolfd's check, net/portal and net/status's `portal`, its event (#977); Chromium's own check off by the policy, measured (#978);
  the sign-in window's partition, given nothing (#979); the desktop's side (desktop/netportal63.js: the icon's mark, the
  notification, the pop-up's Sign in…, the sign-in window closing itself, Settings › Privacy, the Help's privacy statement) and the
  native desktop's (rudolf-native.c: the mark, the pop-up's words and Sign in…, Oracle's window with `&signin=PART`): Part 24's
  page PR. Left for the owner: a real sign-in network on the Vivobook and the Dell (item 8's checklist).

## Parts 25 to 29, moved from 1.6.4 on 2026-12-05: the order
The owner, 2026-12-05 (18:04 UTC): "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks
for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it." Two tracks, each run by a
scheduled task of its own (the same rules as every session: AGENTS.md; one PR per part or sensible step, base `main`; no
development link; the owner merges), side by side:
- **Files:** Part 25 (the account's own folders: a hole, small; first, as Part 27 meets its check) → Part 26 (the Archive
  Manager, items 2 to 8) → Part 27 (File Explorer as a native program, step 1) → Part 28, items 2 to 5 (phones and cameras,
  Bluetooth, cloud storage, the one sidebar). Part 28, item 1 (what "This computer" and C:\ become) waits on the owner's
  decision, asked once, in the task's first notification.
- **Workspaces:** Part 29, items 1, 3, 6, 4 and 7 (the menu, + and -, the preview, priority, dragging), then item 5 (suspend
  and restore) once it is measured in QEMU. Item 2 (which phones and TVs show a workspace) waits on the owner's decision.
- **The owner's checks** (each PR's checklist; `docs/plan-1.6.2.md` gathers them): Part 25 on the Vivobook or the Dell (nothing an
  account uses refused); Part 27 against Chromium mode's File Explorer; Part 28 with the owner's phone, a Bluetooth device and a
  cloud account; Part 29 with two monitors on the Dell.
- **Who:** the scheduled tasks are Claude's (the owner asked for them). Part 25 is security-critical (accounts and their files):
  Claude's own; the rest may be handed to Freebuff when it is free, with Claude reviewing what touches accounts' permissions.

### Part 25. The account's own folders (gap 1; the first part of 1.6.4 after Part 0)
**Moved here from 1.6.4 (its Part 1) on 2026-12-05** (the owner, 18:04 UTC: "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it."; Part 27's native File Explorer meets this part's session check, so it moves with it). Its text is as 1.6.4 had it; its references are 1.6.3's.

`dl/*`'s `acct=` was compared with the signed-in account in the Archive Manager's PRs (#754, #755, #757): the list, the
bytes, the ZIP, the extraction, the quarantine and the clear all belong to the account that signed in (with nobody signed
in nothing is refused, the sign-in screen's moment), with the guest's and the shared store open to nobody's own. `home/*` was not, and there is no administrator's way to open another
account's folder on purpose.
- **1. `home/*`'s account is the session's.** `home/list`, `home/read`, `home/tree`, `home/write`, `home/delete`,
  `home/copy` and every other request that takes `acct=` compare it with the session (`/run/rudolf/home-session`), as
  `dl/*` does: the account signed in, or nothing is answered (`{ok:false}` 403, `"another account's folder"`). `home` —
  the list the sign-in screen's own pages and the session need before anyone has signed in — stays as it is, and so does
  every request while nobody is signed in, which is what keeps the sign-in housekeeping and the host checks working.
- **2. One administrator's way in, and only that.** An administrator opening an account's folder deliberately (the
  Storage page's "Open another account's files", the system report's collection) goes through the one-time answer
  `desk_admin_check` already gives the native apps: `home/*` also accepts `t=<the one-time answer>` in place of the
  session, and the answer names the account it was given for. A standard user has no such answer, and no answer is
  accepted for the vault: the folder is still locked until its account signs in.
- **3. The downloads store's account ids are the account's own.** `dlAcct()` lower-cases the id and `dl_acct_ok` takes
  lower case only, so two accounts whose ids differ in case would share one folder under
  `/home/rudolf/Downloads/.accounts/`. Accounts are made with lower-case ids already (`au_add`), and a request keeps
  refusing anything else; this item makes the store ask the account list when it makes a folder rather than trusting its
  own lower-casing, and says so in the security log when it finds a collision (an older computer's store).
- **4. `home/list` says what it is for.** It names every account and which folders are open, which any page of the
  desktop can read. It is the sign-in screen's and the session's list; it gains the caller's own session in its answer
  and Settings › Users stops asking it for anything but its own account. (Narrowing it to the sign-in window is the
  item after it, if the owner wants it: the desktop's own pages read it today.)
- **The tests:** `iso/qt/host/home164_t.sh` (new): `home/read?acct=`, `home/write?acct=`, `home/tree?acct=`,
  `home/delete?acct=` and `home/copy?acct=` for another account refused while one is signed in; the same allowed for the
  account signed in; `home/list` unchanged for the sign-in screen and for nobody signed in; the one-time answer from an
  administrator letting one account's folder through once and not twice; a standard user's answer refused; a store with
  two ids differing in case made once and named in the log. The existing `home*` cases of `rudolfd_t.sh` and of the
  desktop's own checks stay green (they run with nobody signed in).
- **Never weakened:** each account's files stay under its own fscrypt key, unreadable while it is signed out, root
  included; the guest's files stay in memory only; nothing here widens what a page can name without the session.
- **Status (2026-12-05): built, in #1009** (Claude's; waiting on the owner's merge and the checklist in the PR). Items 1-3 as
  written: every request that names a folder answers the signed-in account (the exact id), an account an administrator let
  through, or anyone while nobody is signed in; `POST home/admit` (the administrator's own password, checked by rudolfd, only
  for the administrator who is signed in) gives a one-time answer sent once as `t=`, lasting until that folder's lock or the
  session's end; the downloads store refuses ids that differ only in case. Item 4 needed no change (`GET home` answers
  `session`; no page asks for another account). Test: `iso/qt/host/homesess163_t.sh` (the plan's `home164_t.sh`). Known
  limit: an administrator signed in with a finger only, or with a security key, gets no permission at that sign-in.

- **From Part 19, item 4 (the owner, 2026-12-02):** the Library as the host of the signed system extensions, switched on
  here: the owner creates `LIBRARY_RELEASE_TOKEN` (fine-grained, `rudolfos-library` only, Contents read and write) as a secret
  of the "release" environment; the next release then publishes the extensions there too and `sysext-source` names the Library
  first. The code is in 1.6.3 (`iso/systools/libhost.sh`); 1.6.3's releases host them with the release only.

### Part 26. The Archive Manager, items 2 to 8 (gap 7; 1.6.3's Part 10, items 2 to 8, moved here)
**Moved here from 1.6.4 (its Part 5) on 2026-12-05** (the owner, 18:04 UTC: "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it."; it was this plan's Part 10, items 2 to 8, until 2026-11-28). Its text is as 1.6.4 had it; its references are 1.6.3's.

Item 1 is the PRs of 2026-11-28 (#754, #757; #755 merged into it): one path for every archive on the disk, whatever its
size, with the antivirus by path and the guard that only ever touches the folder the extraction made. What is left is
what a person notices next; each item its own PR, as `docs/plan-1.6.3.md` writes them (kept there as written).
- **1. Choose where it goes, and merge when asked.** `Extract here`, `Extract to…` (a folder picker over the account's
  files and the drives) and "Extract into this folder" with the question when a name is already there (Replace, Keep
  both, Cancel for all); `dlzip.sh` takes the destination as a line of its request file.

  **Done, step 1 (2026-12-02), Freebuff's:** the disk ZIP's window has *Extract to…* beside *Extract here*. The folder is
  chosen in the account's own files (for a ZIP of its Downloads) or on a drive (the drives from `disks`, their folders through
  `fs/list`, as File Explorer reads them); when a name is already there the window asks once — *Replace*, *Keep both* or
  *Cancel*, which extracts nothing. `dl/unzip` takes `dest=` and `same=replace|keep`, and rudolfd allows a destination only
  where a ZIP may be read from (the desktop user's own places, a drive, /tmp; no hidden part of a path, never a link).
  `dlzip.sh extract`'s request has the destination on line 4 and the answer on line 5: the script moves each of the ZIP's own
  top-level names into it, one rename each, so a second extraction into the same folder updates it instead of making
  "Game (2)", and says what it put there with `top NAME` — the page's antivirus may read, quarantine or delete only inside
  one of those names, never another file of a folder the person chose. A folder of the account's own files takes the ZIP's
  folder there, updated in place. Tests: `iso/qt/shell2/dlzip61_t.js` 40/40 (cases 31–38: the picker, the drive, the
  question's three answers, and a second extraction into one folder), and the new `into` cases of `dlzip161_t.sh` (the
  names, the keep and replace answers, a folder that is not there) on Info-ZIP's unzip and on BusyBox's.
  **Next:** File Explorer's own *Extract here* still makes a new folder in the account's own files (the in-memory path), and
  item 2's summary should name these extractions' changed names too.
- **2. Say what was changed.** A summary line after extraction ("12 names were changed"), names kept as they are
  otherwise (no upper-casing, no 60-character cut), cut only what the filesystem refuses.
  **Status (2026-12-05): built, in #1013** (Claude's; waiting on the owner's merge). The window and its notification say what
  changed ("3 names were changed: a → b, …") and how many names and links were left out (`dl/unzipped`'s `skipped`, `links`);
  on the disk a name is kept whole, cut only where a free name would pass 255 bytes. **Not done:** "no upper-casing" for the
  account's own files on C:, whose names are kept in capitals as File Explorer's rule (rename56.js) — the owner's call; C:'s
  60-letter cut stays with it. File Explorer's in-page Extract here says the same, and no longer overwrites a name that
  differs from another only in case.
- **3. One file, and the ones you ticked, from a big archive.** `dl/zip` gains entry contents (one entry, a range of
  bytes for a preview) and `dl/unzip` a list of names, so `Extract selected` and a preview work on the disk path as they
  do in memory.
- **4. Install from the archive.** When an archive holds an installer (`.RAPP`, `.DEB`, `.EXE`, `.MSI`, `.AppImage`,
  `.bin`, `.run`, an `install.sh`, a folder with a `.desktop` file) the window names them above the list and offers
  `Install…`, which hands the file to what already exists (`rappInstall`, `installWizard`, with the administrator prompt
  they use from Explorer); an app's own update is named as one.
- **5. Read more, and say what is not read.** TAR.GZ, and whatever Info-ZIP already does (a password field for an
  encrypted ZIP, through the request file so it never appears in a command line); `7z` through a Linux app if one is
  there, or a plain sentence for the formats it cannot read; the TAR reader learns GNU long names and pax and drops
  links rather than following them.
- **6. A damaged archive is named as damaged, before anything is written.** `unzip -t` in the list step, the count of
  files that fail their checksum in the window, and an extraction into a new folder that is all-or-nothing (its hidden
  folder removed when it stops).
  **Status (2026-12-05): built, in #1014** (Claude's; after #1013). BusyBox's unzip ends with 1 at a checksum failure, which
  was taken for a warning (partial extractions); every failure is now noted as it unpacks and the extraction stops before
  anything leaves its hidden folder, naming the files. The list tests archives up to 128 MB (`dl/zip`'s `damaged`,
  `damagedNames`), and the window keeps Extract off. Known limit: BusyBox checks compressed files only, never stored ones.
- **7. The window's small things.** Sort and a filter box, Select all/Select none, the ticked files' count and size in
  the status line, `Extract selected` disabled until something is ticked, Enter extracting, `Add a folder…` and
  `Remove` inside the ZIP, and the archive's own packed and unpacked totals in its title.
- **The tests, item by item:** `iso/qt/host/dlzip164_t.sh` (new) for rudolfd's half (a destination from the request
  file, a name that is there with each answer, an entry's bytes and a range, a list of names to extract, a TAR.GZ with
  long names, an encrypted ZIP's password never in a command line, a ZIP with one byte flipped) and
  `iso/qt/shell2/dlzip164_t.js` (new) for the page's half (one folder from a second extraction, the changed names said,
  tick two of 5,000 and extract exactly those, the installers named, the filter and the disabled button). The
  antivirus, the sandbox and the administrator prompts stay exactly as they are and are used, never widened; item 1's
  guard (`dlz_in_dest`, the `acct=` check) is what every item here builds on.

#### Decision (2026-11-29): the path mode does not reach an account's Linux home

An account's Linux user is `acct<uid>`, and `/home/acct<uid>` is its home; the path mode's roots are the desktop user's
places (`docs/api.md`'s `dl/zip?path=`, and the gap analysis). The open question was whether a signed-in account should be
able to open a ZIP kept in its own Linux home through `dl/zip?path=`. **It should not, and it cannot without undoing the
split:**

- **That home is its user's own, and only its user's.** `accounts` makes it with `mkdir`, `chown <uid>`, `chmod 0700`
  (`iso/sys/rudolfd-users.inc`), and `dl/zip?path=` reads as the desktop user: the request would stop at `EACCES` before
  the root list mattered. Making it readable would mean loosening the mode on every account's home — the one thing the
  per-account Linux user exists to prevent.
- **The person's files are not there.** Each account's folders are `/persist/accounts/<id>`, and `Documents`, `Pictures`,
  `Music`, `Videos` and `Downloads` are bound from there into `/home/rudolf` (`HOME_BIND`, `iso/sys/rudolfd-home.inc`). A
  ZIP the Archive Manager shows is under a root already, and a file a Linux app saves lands in the bound `Downloads`.
- **What is left there is the Linux user's own**: dot-files, caches, the keyring. Every path with a hidden part is refused
  anyway, so the reachable part of that home is empty by the same rule.
- **A root cannot depend on who signed in.** `DLZIP_ROOTS` is the process's environment, set by root at start and by the
  checks in their own runs; it is not something a page can widen. A per-account root would make the answer depend on the
  session as well as the path, which is the shape 1.6.3 took out of the API.

**If an account ever needs a file only its Linux user can see**, that file belongs in one of the bound folders, or in a bind
of its own: the path mode keeps its rule — the desktop user's places, nothing hidden — and does not learn a second one.

**The test it needs:** `iso/qt/host/dlzip164_t.sh` (new; root, on `fixtures/dlzipapi.c` as `dlzip161api_t.sh` uses it), with
the account's home made and 0700 in the fixture: `dl/zip?path=/home/acct1001/x.zip`, and a path under a second made-up
account's home, are 403; a link under a root pointing into `/home/acct1001` is 403 (the `realpath()` is what is tested); the
same ZIP under `/home/rudolf/Documents` is 200; with `DLZIP_ROOTS` naming a temporary folder a ZIP there is 200 and one
outside it is 403; and `/home/acct1001` is asserted 0700 owned by its uid, so a change to the account helper's mode fails
this case too.

### Part 27. File Explorer as a native program, step 1 (gap 8; taken from 3.0's wave 2)
**Moved here from 1.6.4 (its Part 6) on 2026-12-05** (the owner, 18:04 UTC: "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it."). Its text is as 1.6.4 had it; its references are 1.6.3's.

On the native desktop File Explorer is a page of the whole desktop in a WebKit window: about 100 MB for a window that
should cost 15 to 40 MB — it is the desktop's most-used window, which is why this one step comes forward out of 3.0's
wave 2 (`docs/plan-3.0.md`, "The order"), and 3.0 keeps the rest of the wave.
- **1. The window and the folders.** `/usr/bin/rudolf-files` on librudolf-ui, as the native Settings and the Office
  apps are built: the page's window (its sizes and its two panes), the sidebar (Quick access, This PC, the drives and
  what is plugged in), the folder view (icons and details, the columns the page shows, sort by column, the tick and the
  status line), the address bar with its own places, back/forward/up, New folder and the context menu's own rows.
- **2. The same requests the page makes, and no new ones.** `home/*` and `file/*` through rudolfd exactly as
  `files25.js` asks them (so Part 25's session check is what the native app meets too), the drives from `disk/*`, the
  trash as the page has it. The checklist is the page's own, made from its code and its tests.
- **3. What it does not do yet, said as such:** copy, move, rename and delete in bulk (the page's own drag), the
  preview pane's viewers, search inside files, ZIP and extraction (Archive Manager's, and Part 26's when it lands),
  Wine's and Linux apps' own folders beyond what the page shows, and the drive tools. Each is drawn as the page draws a
  row it cannot choose, or left out of the native window's menu, and the page stays the way to them.
- **4. The switch.** Native opens `rudolf-files` for File Explorer (the Start menu, the taskbar, the desktop's `This
  PC`, `open explorer` asked of the shell, an app's "Show in folder") only once the whole step passes its checklist;
  Chromium and Lite keep the page.
- **The tests:** `iso/qt/native/files164_t.sh` (new) as `settings_t.sh` is: built with `RUI_WERROR=1`, checked
  hardened, used under Xvfb with a stand-in rudolfd (a home with folders, files, a drive, an empty folder, a file it
  cannot read): the window and its title, the sidebar's places, opening a folder and going back, the details' columns
  and a sort, the address bar, New folder, the context menu's rows, and a folder of 5,000 entries drawn and scrolled;
  every view compared with the web File Explorer **under 2 %** (light and dark, two accent colours); the memory at idle
  with a folder open against the page's (expected 15-40 MB against ~100 MB), recorded in the PR.
- **The owner's checklist:** File Explorer on the Vivobook against Chromium mode's — the folders he uses, a USB drive,
  a folder of photos, and Task Manager's memory for both.

### Part 28. File Explorer reaches everything the computer can, with each account's permissions (the owner, 2026-12-03; both editions)
**Moved to 1.6.4 as its Part 20 on 2026-12-13** (the owner's decisions there; nothing of this part was built in 1.6.3).
**Moved here from 1.6.4 (its Part 12) on 2026-12-05** (the owner, 18:04 UTC: "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it."). Its text is as 1.6.4 had it; its references are 1.6.3's.

The owner: "The file explorer is intended to be the default method that Rudolf's desktop environment uses to see whatever is stored on
the computer that it can reach - disk, USB, cloud, bluetooth devices, everything. It should work the same way that a file manager on any
other desktop works and the view permissions for user/admin should be appropriately set as well." Split by the owner: File Explorer as
the one chooser is Part 22; the reach is this part. **Today** File Explorer shows the account's folders and C:\ (the desktop's own
storage, mirrored to disk), the drives under /media (USB sticks, cards, other partitions, Emu's library) and network shares (1.6.2 Part
35); rudolfd's fs requests refuse everything else (rudolfd.c safe_media_path). Claude's (rudolfd's reach, the accounts' Linux users and
encrypted homes, administrator prompts), with File Explorer's pages to Freebuff once each request is there.
1. **The computer's own files, as the account may see them.** A "This computer" view of the real file system: the account's home (its
   own files, read and write), the system's folders read only (/usr, /etc and the like: what a file manager on another desktop shows),
   Debian's files (read only, and its home), the apps' folders; **another account's folders never** for a standard account, and for
   an administrator only after an administrator prompt, read only, and never an account's encrypted folder (fscrypt, Oracle's) while it
   is locked; the places that hold secrets never (rudolfd's token, the keyring, the keys, /persist/etc's records), whoever asks. The
   permissions are the files' own (each account is a Linux user since 1.5.9): rudolfd reads as the signed-in account's user, never as
   root, so what is shown is what that user may read, and a change needs that user's right or an administrator prompt (as a file
   manager's "Open as administrator"). What C:\ is then (the desktop's storage as one place among the others, or folded into the
   account's home) is the first decision of this part, the owner's.
2. **Phones and cameras by USB** (MTP and PTP: libmtp, gphoto2's library, or gvfs's backends): a drive in the sidebar while plugged in,
   its photos and files copied in and out; the phone's "allow access" asked on the phone, as on any desktop.
3. **Bluetooth file transfer** (OBEX: bluez's obexd): "Send to › Bluetooth device…" from File Explorer, and a file sent to the computer
   asked first ("Accept a file from Phone?"), then in Downloads.
4. **Cloud storage**: WebDAV and Nextcloud first (open standards), then Google Drive, OneDrive and Dropbox where they can be reached
   without a client of their own (rclone's backends, mounted as the account's user, signed in through Oracle); in the sidebar as drives,
   their sign-ins in the account's keyring, never in a file.
5. **One way to see it all:** the sidebar as other file managers have it (Home, Favourites, This computer, Drives, Phones, Network, Cloud,
   Trash), search across what is reachable, and every chooser (Part 22) offering the same places.
- **Tests:** each account's view (standard, administrator, Guest) of the real file system with rudolfd reading as that user: what is
  shown, refused and prompted; secrets never listed; a phone (a stand-in MTP device), Bluetooth's transfer (obexd with a stand-in peer),
  a WebDAV server on the runner.
- **Weight:** to be measured per item (libmtp and obexd are small; rclone about 60 MB, if chosen).

### Part 29. The taskbar's workspace buttons: a menu, more workspaces, priority, suspending, previews (the owner, 2026-12-05; all three engines)
**Status (2026-12-05, the scheduled task):** items 1, 3, 6, 4 and 7 built in the page (Chromium mode and Lite): PR "1.6.3 Part 29,
step 1" (branch `ws163-menu`, desktop/ws163.js, iso/qt/shell2/ws163_t.js 44/44; after #1008). The decisions made in building it,
for the owner to overrule: a workspace closed while it is one of the first three keeps its button, faded and dashed (a click or Open
workspace opens it again); a button past the third goes with its workspace; Ctrl+Alt+←/→ and a window moved by its menu into a closed
workspace open it; a closed workspace's icons go back to every workspace; with several monitors, as many workspaces as monitors stay
open; an icon moved into a workspace shows only there (on the main monitor, where the icons are), the others in every one as before;
Suspend workspace is in the menu, greyed, until item 5. **Step 1b (Native, items 1, 3 and 4):** PR "1.6.3 Part 29, step 1b"
(branch `ws163-native`, after step 1): rudolf-native.c draws the same buttons and menus, closes and opens workspaces as the page does
and keeps the account's choice through the page (rudolfd's desktop/settings "ws", the hidden page's do-ws); iso/qt/native/ws163_t.js
21/21 + 1 (each step's outcome the same on both engines; the buttons' pictures against Chromium's under 2 %). **Step 1c (Native,
items 6 and 7): done** (2026-12-07, the scheduled task): PR "1.6.3 Part 29 step 1c: the workspace preview and dragging on Native"
(branch `ws163-native-preview`): rudolf-native.c shows the preview on its own taskbars (each monitor's its own workspaces), its
tooltip's memory (each window's page's __oaMe, rudolfd's apps/running for Linux programs; a suspended one's before and now), a click
and a right-click there, and the three drags with Esc; the icons' workspaces kept as bd163wsic through the hidden page (do-ws &ic=).
iso/qt/native/ws163_t.js compares it with Chromium mode for each taskbar position (the preview's place within 2 px, its picture
under 2 %). Found in the page while comparing, for the owner (not changed: Chromium is the baseline): an icon dropped into a
workspace gets no place of its own there (wsDrop lays the icons through the wrapped layIcons, which leaves out an icon of a
workspace not shown), so it stays where it was let go; Native puts it at the next free place, as item 7 says. **Left:** item 2
(phones and TVs) waits on the owner.

**Item 5 (2026-12-06, the scheduled task): designed, measured in QEMU, built on all three engines.** PR "1.6.3 Part 29, item 5: rudolfd
and the page" (branch `ws163-suspend`: rudolfd's apps/hold, rudolf-memguard's hold, the page for Chromium mode and Lite), then PR
"item 5 on Native" (branch `ws163-suspend-native`, built on it: rudolf-native.c and rudolf-launch.c). The design, from what exists:
- *What "halt" means, per kind of window.* Linux apps, Windows (Wine) and Debian programs: rudolfd's new **apps/hold?ws=N** (the
  page's or the shell's list of window ids with their class and instance: "I" for the workspace's, "O" for every other's) runs
  rudolf-memguard --hold as root. It finds the apps as Task Manager's apps/running does (Flatpak sandboxes, Wine and Debian programs),
  holds each one whose windows are all in workspace N (one with a window elsewhere runs on, named), moves its processes into a group
  of their own (/sys/fs/cgroup/rudolf-hold/uUID-wsN) and freezes it with the kernel's freezer (the program does not see it, as it
  would SIGSTOP; without cgroup v2: SIGSTOP), then pushes their memory out with process_madvise(MADV_PAGEOUT) on each mapping:
  anonymous memory to the compressed swap (zram), a file's pages dropped. memory.reclaim on the group was not usable: cgroup v2 does
  not move a process's memory with it, so the group would reclaim nothing. **apps/release?ws=N|all** puts each process back in the
  group it came from (thawed) and removes the group; its memory comes back as the program touches it. **apps/held** lists them.
  Oracle's tabs: every tab of the workspace's Oracle windows sleeps as orasleep63.js's do (page closed, address, title and scroll
  kept), the shown one too (its window's `sleep(y, all)`), and the shown one wakes on Restore (`wake`); a tab playing sound or video,
  holding typed text, or full screen stays awake. The desktop's own windows: on Chromium mode and Lite they are the desktop page's
  (hidden, as any workspace not shown; their weight is the preview's figure, small); on Native each is a page of its own, and those
  that can rest (1.6.1 Part 23 C: Notepad, File Explorer, by their own __oaRest) rest at once, waking when shown.
- *What soft-close keeps.* The windows themselves are not closed: their places, sizes, minimised and maximised state, the workspace's
  icons and its windows' order are kept in wsSusp[N] (Native: the shell's own) and put back on Restore. Its priority goes (the plan),
  each monitor showing it goes back to the one it showed before that is still in use. The button is faded (.5) and the preview
  shows ⏸; its tooltip says what it used before and uses now.
- *What is never suspended*, and the menu says why ("Suspend workspace (the only one in use)"): a closed workspace, the last one in use
  (with several monitors, one each), while a question of the desktop's is open (an administrator's or two-step prompt, any dialog of
  the desktop's), while another is being suspended. What keeps running or stops is named first in a menu, Suspend or Cancel: a tab
  playing sound or holding typed text (stays awake), a game full screen, a download (goes on), the microphone or sound in use by a
  program of the workspace (paused with it).
- *Restoring*: its menu, a click on its button, a window there brought forward (W.focus), moving a window into it, setting priority on
  it, closing it (its programs let go first so they can be asked to close). A window closing elsewhere never brings a suspended
  workspace's window forward (base_v24.html's close). The desktop started again, or another account signed in, lets every hold go
  (apps/release?ws=all): nothing stays frozen with nobody to restore it; signing out ends the account's processes as before.
- *The confinement* (security-critical; rudolfd-wshold.inc, rudolf-memguard.c): only the signed-in account's own Linux user (from the
  session, never the request; Guest and nobody signed in: 403), only its sandboxes (/run/user/UID), and every process of an app must be
  wholly that user's (real, effective, saved, file-system uid), outside the desktop's memory group, not pid 1: an app with one that is
  not is left alone. Let go: only what memguard held for that user and workspace (its own 0600 root file). The request's lines are
  checked (hex id, printable class and instance, 64 lines at most) and given to memguard in a root-only file, never on a command line.
  The requests run a program, so they are never in the narrow confinement (rudolfd-confine-pure.h).
- *Measured in QEMU first* (iso/qt/host/wshold163_q.py on beta r2026120518, kernel 6.18.66-rudolf, 3 GB, no KVM; the check workflow
  wshold-check.yml runs it): an account signed in, three heavy programs as its user (300, 250 and 200 MiB, each a third random, a
  third text, a third mostly empty), two with their windows in workspace 2. Before: used 1,404 MB of 2,913 (the desktop's group 635).
  Held: the two went from 551 MB in memory to 1 MB; used 1,097 MB (**307 MB given back**); the compressed swap holds 550 MB in 191 MB;
  the desktop's group unchanged; holding took 20 s under QEMU's emulation (11 s of it the kernel compressing). Let go and used again:
  1,404 MB, each program reading its 250-300 MB back in about 8 s (emulated). The third (a window in workspace 3) was kept.
  The same on this host's 6.18 kernel with zram (lzo-rle): 315 MB in memory -> 8 MB, MemAvailable +184 MB.
  Tests: iso/qt/host/memhold163_t.sh (20 as root, 19 as a user), iso/qt/shell2/ws163_t.js 45-58 (58 of 58), Native's in its PR.

**Moved here from 1.6.4 (its Part 16) on 2026-12-05** (the owner, 18:04 UTC: "Move the file explorer and file management work to 1.6.3 and set up the scheduled tasks for it. Move the workspace overhaul to 1.6.3 as well and set up the scheduled tasks for it."). Its text is as 1.6.4 had it; its references are 1.6.3's.

The owner: "Right-click menu for the three workspace buttons on the taskbar, showing "set workspace priority...", "set
workspace to... (Monitor 1/2/3/etc, Phone 1/2/3/etc, TV 1/2/3/etc)", "suspend/restore workspace (halts all memory-intensive
processes and soft-closes the workspace, keeping a memory of the workspace's status at time of suspension)", and "open/close
workspace". Suspending or closing a workspace changes the user's desktop for the assigned monitor to whatever workspace that
monitor was previously displaying that is still open. Restoring or opening a workspace changes the user's desktop/monitor view
to that workspace instead. Setting a workspace to an available monitor/phone/tv automatically opens it there or moves it from
where it previously was. A small workspace button with a "+" instead of a number shows next to the third button, which opens a
fourth/fifth/sixth workspace in succession. Each workspace opened creates its button rightmost on the workspace list, with the
others being moved to the left. A workspace button with a "-" appears leftmost on the workspace button list when four or more
workspaces are created/opened, which removes the highest numbered workspace when left-clicked and when right-clicked lets the
user select which workspace to close. Three workspace windows is the minimum for the workspace list on the taskbar, with one
workspace being open the bare minimum. Workspaces with priority (up to 3 workspaces) will show in the workspace list as colored
bright red by default (different colors can be set for priority workspace buttons in the display properties), with suspended
workspace buttons showing as faded. Setting a workspace as a priority workspace restores it automatically if it's suspended, and
suspending a workspace removes priority status. Instead of a tooltip, hovering the mouse over a workspace button shows a small
preview window above/below/next to the taskbar and centered above/below/next to the workspace button (above/below/next being
dependent on which taskbar orientation the user has selected for the desktop). Moving the mouse inside of the workspace preview
shows the tooltip with the calculated memory being used within that workspace, and clicking it selects and changes the monitor's
view to the workspace. Right-clicking the preview gives the same right-click menu as right-clicking the workspace's button
directly."

Today: three workspaces, fixed (`NWS=3`, desktop/shell25.js); the taskbar's buttons are drawn by `wswDraw` with a plain
`title` tooltip ("Workspace N", "(empty)"); `wsGo(n)` shows a workspace; each monitor shows one workspace (desktop/mon61.js:
`MONS[k].ws`, `monShow`, Display Properties › Displays); Ctrl+Alt+←/→ and the touch swipe step between them. The native
shell keeps its own workspaces (iso/sys/rudolf-native.c). Chromium is the baseline: each item is built in the page first,
then the same in Native's shell and checked against Chromium's pictures (Lite runs the page).

1. **The menu** (right-click on a workspace button, and on its preview, item 6): **Set workspace priority…**, **Set workspace
   to…** (a submenu: Monitor 1, 2, 3…; Phone 1, 2, 3…; TV 1, 2, 3…, each only when it is there; the one it is on ticked),
   **Suspend workspace** / **Restore workspace** (one or the other, as it is), **Open workspace** / **Close workspace**. Keyboard
   reachable (the menu key, Shift+F10), as the taskbar's other menus are.
2. **Where a monitor's view goes.**
   - Suspending or closing a workspace: each monitor that showed it goes back to the workspace it showed before that is still
     open (a per-monitor history of workspaces shown; when none is left, the lowest-numbered open one).
   - Restoring or opening a workspace: the monitor it is assigned to (or the one the menu was opened on) shows it.
   - Set workspace to…: opens it on that monitor, phone or TV if it is closed, or moves it there from where it was (the
     monitor it left goes back as above). **Phones and TVs (the owner, 2026-12-05): "Any connected device via Bluetooth or USB
     that Rudolf recognizes is compatible for desktop viewing."** The submenu lists the monitors, and each phone or TV Rudolf OS
     recognises over Bluetooth or USB (rudolfd's bt and devices lists), by its kind and number. Showing a workspace on a phone or
     TV is new: how its picture gets there (a display it offers over USB, a Bluetooth link's own) is this item's first step,
     measured on the owner's devices, and a device that offers no way to show a picture is listed but greyed, saying why.
3. **More workspaces: + and -.**
   - A small **+** button after the last numbered one opens the next workspace (4, then 5, then 6). **Six at most** (the owner,
     2026-12-05: "until decided otherwise in future updates with user feedback"); at six the + is greyed. Its button appears
     rightmost; the others move left.
   - With four or more open, a small **-** button appears leftmost: left-click closes the highest-numbered workspace; right-click
     lists the workspaces to choose which to close.
   - The list always shows at least three buttons; at least one workspace is always open (the last one cannot be closed or
     suspended). **Closing a workspace closes its windows and ends its processes** (the owner, 2026-12-05). Each window is closed
     as its own ✕ would close it, so a window with unsaved work asks as it does today; its Linux apps, games and Emu are ended
     (asked to end, then ended after a few seconds).
   - `NWS` becomes the number open; Ctrl+Alt+←/→, the swipe, panels61.js and mon61.js follow it; the choice is kept per
     account, as the monitors' workspaces are.
4. **Priority.**
   - Up to three workspaces may have priority (Set workspace priority… on a fourth says so and offers to take it from one).
   - A priority workspace's button is bright red by default; Display Properties gets the colour (one colour for the priority
     buttons, a swatch and a picker, previewed at once like the other Display settings).
   - Setting priority on a suspended workspace restores it first; suspending a workspace removes its priority.
5. **Suspend and restore.**
   - Suspending halts the workspace's memory-intensive processes and soft-closes the workspace, keeping what it was at that
     moment (its windows, their places and sizes, each app's state where the app can keep it), so Restore brings it back as it
     was. Its button is drawn faded while suspended.
   - Memory-intensive: to be measured, not guessed. The pages of the workspace's windows (Oracle's tabs given back as 1.6.3 does),
     Linux apps (SIGSTOP and their memory pushed to swap/zram where there is some, SIGCONT on Restore), games and Emu paused. A
     window that cannot be held (a call, a recording, a download) is named before suspending and the person chooses.
   - The memory freed is shown in the preview's tooltip (item 6) before and after.
6. **The preview instead of the tooltip.**
   - Hovering a workspace button shows a small live preview of that workspace (its windows as they are, scaled) above the
     taskbar, below it or beside it, by the taskbar's position, centred on the button; it goes when the pointer leaves both.
   - Inside the preview, the tooltip: the memory the workspace uses, worked out from its windows' processes (rudolfd's per-process
     figures, the tabs' memory from 1.6.4 Part 10, item 3), e.g. "Workspace 2 · 1.4 GB".
   - Clicking the preview shows that workspace on the monitor; right-clicking it gives item 1's menu.
   - A suspended workspace's preview is its picture at suspension, faded.
7. **Dragging into another workspace (the owner, 2026-12-05).**
   - The previews still show while the mouse is dragging an icon or a window: dragging over a workspace button shows its preview.
   - Releasing the left button with the item inside a preview moves it to that workspace:
     - an icon lands in that workspace's icon map, in the next free grid space;
     - a window appears there centred on the desktop, normal size (not maximised).
   - A minimised window's taskbar button dragged onto a workspace button and released there moves it to that workspace. It stays
     minimised, and its button goes rightmost in the taskbar's window list.
   - The workspace the drag started in stays shown; Esc during the drag cancels it.
8. **Tests:** a page test (the menu, +/-, priority colours, suspend/restore and the monitor's view, the preview by taskbar
   position) and Native's against Chromium's pictures (same_t.sh); the memory figures against rudolfd's in a QEMU check; the
   owner's checklist with two monitors on the Dell and a phone or TV over USB or Bluetooth; the drags of item 7 (an icon, a
   window, a minimised window's button) in the page test and on Native.

The owner's answers (2026-12-05): any phone or TV Rudolf OS recognises over Bluetooth or USB (item 2); six workspaces at most
for now (item 3); a closed workspace's windows close and its processes end (item 3).

## Parts 30 to 36, moved from 1.6.4 on 2026-12-05: the order
The short, agent-only work of 1.6.4, moved (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief).
- **Claude's scheduled task, in this order:** Part 30 (the development link never sends a session's keys: it stops the next leak
  like 2026-12-03's) → Part 31 (Oracle's own Chromium with one bar: the shell's new permission is Claude's) → Part 32's rudolfd
  request (the firmware list, read-only) → Part 33's setup request and its fixed package list (apt as root inside Debian).
- **Freebuff's brief:** Part 34 (the four held transition suites: `main` merged into #955, #956, #961 and #964, their checks run
  again) → Part 35 (View source) → Part 36 (windows coloured by the theme; Claude reviews the colours' contrast) → the pages of
  Parts 32 and 33 once Claude's requests for them are merged. Claude reviews Freebuff's PRs that touch the security-critical parts.
- **The owner's checks** stay in each part's checklist and each PR.

### Part 30. The development link never sends a session's keys (from 1.6.4 Part 15, item 3)
**Moved here from 1.6.4 (its Part 15, item 3) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). The item's text is as 1.6.4 had it; the rest of that part stays in 1.6.4.

**Status (2026-12-05, Claude): merged (#1012, 19:03 UTC).** `get` of the files that hold secrets refused (their real path); the session's password key and file key (hex either case; base64 padded, unpadded, URL-safe), rudolfd's token and the link's own token replaced with "(a secret, removed)" in stdout, stderr and sent files; the result's `secretsRemoved` says so, never where. Test: `iso/qt/host/devlink163_t.py`. **Waiting on the owner's check** (in #1012): on the Vivobook with the link on, `cat /run/rudolf/native-session` comes back with the keys removed, `get` of it refused, ordinary files and screenshots unchanged.

1. **The development link never sends a session's keys.** A devlink `sh` command runs as root and its output becomes a git
   commit. Redacting by words in the script is not enough, as `res/000700.json` showed. rudolf-devlink therefore does three
   things itself:
   - it refuses `get` of the files that hold secrets: `/run/rudolf/native-session`, `native-locked`, rudolfd's token, the
     keyring, `/persist/etc/fido/` and `/persist/etc/rekey/`, the devlink's own token, and the release keys' files;
   - before writing a result, it replaces any exact copy of the values those files hold (the session's password key and
     file key, in hex and base64, and rudolfd's token) in `stdout`, `stderr` and sent files with "(a secret, removed)";
   - it notes in the result that it did, without saying where.

   This is a last check, not permission to read those files: `docs/DEVLINK.md` says not to, for people and agents alike.
### Part 31. Oracle's own Chromium shows one bar: the shell's window borderless, Chromium's ⋮ (and its "Uninstall Rudolf OS…") gone (from 1.6.4 Part 19, item 1)
**Moved here from 1.6.4 (its Part 19, item 1) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). The item's text is as 1.6.4 had it; the rest of that part stays in 1.6.4.

**Status (2026-12-05, Claude): item 1's first half built, PR #1022 (`p31-oracle-onebar`), waiting on the owner's merge.** The shell's manifest asks for an unframed window (`display_override: ["unframed"]`, Chromium 158's name for borderless) and rudolf-launch grants the shell's origin window-management (as pointer-lock); the shell's permissions policy is unchanged; the release's shell fingerprint now counts the manifest so the change reaches the computers. Test: `iso/qt/native/onebar163_t.js` (5/9 on main, 9/9). **Not done:** the ⋮ menu's items moved into Oracle's ≡ menu (About Oracle, Copy address, Zoom, Print…, Find and edit): page work, open.

**Found since** (devlink 000792-000795, 2026-12-05): the second bar is in Oracle's own Chromium (encrypted pages on; Tor windows), whose profile already has `custom_chrome_frame` false: the strip with ⋮ is Chromium's own for an installed web app's window, which that setting does not remove. The shell asks for a **borderless** window (its manifest's display mode; Isolated Web Apps only) and is given the "window-management" permission it needs, as `rudolf-launch` already gives it pointer-lock; nothing else of the shell's permissions widens (Claude: the shell is part of the system's trust). With encrypted pages off and the shell in the desktop there is one bar already. The rest of 1.6.4 Part 19 (the ⋮ on Rudolf's bar for other apps, its switch) stays in 1.6.4.

1. **Oracle, on all three engines, by default:** Chromium's own bar is gone (the shell's web app asks for no frame of its
   own: its manifest's display mode, where the shell's bundle is built, so Chromium draws only the page), and what its ⋮
   menu had moves into Oracle's ≡ menu: App info (as "About Oracle"), Copy address, Zoom (− 100 % + and full screen), Print…,
   Find and edit. **Uninstall… is not carried over** (the shell is part of the system and is updated with it). Lite and
   Chromium mode show the same single bar and the same menu (Chromium is the baseline: Native and Lite are compared with it).
### Part 32. Device firmware, seen and not touched (gap 4)
**Moved here from 1.6.4 (its Part 3) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). Its text is as 1.6.4 had it.

**Status (2026-12-05, Claude): rudolfd's request built, PR #1024 (`p32-firmware-list`), waiting on the owner's merge.** **The route: fwupdtool run per request, no daemon** (nothing listens, nothing at idle or start-up, no D-Bus). `GET fw/list[?fresh=1]`: each device's name, vendor, version, updatable, and the update fwupd knows of (version, vendor, its notes' first lines as plain text). The root helper `fwupd` (`iso/sys/rudolf-fwupd.c`) takes only `list` and runs fwupdtool only as `get-devices --json` and `get-updates --json`, with no capability (rudolf-rootd: CAP_DAC_READ_SEARCH alone, dropped), no environment but its own folder in PERSIST, and Landlock with the switch on (its folder written, devices read, no TCP); one run at a time, kept 10 minutes. Test: `iso/qt/host/fwupd163_t.sh` (31/31). **Open:** `iso/systools/mkfwupd.sh` (fwupd in the base layer: until then the request answers "tool": false), the page (Freebuff, after the merge; its PR runs `winapi.py --update`), the system report's section, and whether to offer an administrator's LVFS metadata refresh (metadata only, never firmware).

Nothing here lists or updates firmware; a mainstream system does. The machines this is tested on — the Vivobook, the
Asus desktop — have firmware that occasionally needs it, and today it is a manual job on another computer.
- **1. `fwupd`, read-only, in the base layer.** `fwupd` with what it needs (libxmlb, libjcat, gusb, glib, libarchive,
  libcurl's own copy already there), built by `iso/systools/mkfwupd.sh` the way `mkfprint.sh` builds libfprint: dpkg/ldd
  discovery, named failures, its own budget, `ci_release.sh` failing over it. Two ways to run it, both narrow: the
  daemon as a root helper asked by rudolfd (as `fprint` is), or `fwupdtool` run per request with its cache in
  PERSIST — chosen by the size and by whether the daemon's D-Bus is worth it, with the answer written here when the
  first PR is made. Either way: **CAP_DAC_READ_SEARCH and no more**, dropped before it reads a device, Landlock with
  the confinement switch on, and nothing listens.
- **2. Settings › Devices shows them.** Each device `fwupd` knows: its name, its vendor, its current firmware version,
  and "Update available: VERSION" where there is one, with the update's vendor and its own notes' first lines. Nothing
  is downloaded or written; the row says plainly what updating needs ("Update it on another computer with the vendor's
  tool", or the vendor's own instructions) — and the flashing itself is not this part.
- **3. The system report says them too,** so a report from a computer in trouble carries what its firmware is.
- **4. Off unless asked.** The daemon (or the tool) is started only when the page is opened or the report is made;
  nothing polls the firmware at idle or at start-up.
- **The tests:** `iso/qt/host/fwupd164_t.sh` (new), with a stand-in `fwupdtool`'s own JSON (a laptop with three devices,
  one having an update, one not supported): the page's rows, the report's section, the request refused for a standard
  user when the daemon is the route, and the tool not started at idle (the process list before and after a session).
  The screenshots against the web Settings under 2 %, light and dark.

- **Where (2026-12-01):** beside 1.6.3 Part 19's Drivers page in Settings › Display, so a computer's drivers and its
  firmware are found in one place; the same administrator check and the same way of saying what each would download.

### Part 33. Debian's setup: starting tools chosen on its page (the owner, 2026-12-03 05:37 CST; both editions)
**Moved here from 1.6.4 (its Part 11) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). Its text is as 1.6.4 had it.

**Status (2026-12-05, Claude): item 2 built, PR #1025 (`p33-debian-tools`), waiting on the owner's merge.** The one list is rudolf-debian.c's `TOOLS` (`rudolf-debian tools`; rudolfd's `GET debian/tools` for the page); `POST debian/setup?tools=ID,...` hands setup the ids in a file of their own (short [a-z0-9-] words only, else 400); `setup PW --tools FILE` refuses any id not on the list before setup starts, so apt is only given the list's own package names; "Installing your starting tools" after "Setting up your account" (apt-get update, install -y --no-install-recommends of what Debian lacks), Debian ready whatever happens, what was not installed said with its `sudo apt install` line. Found: Part 21 already put sudo, curl, ca-certificates, nano and less in the image, so the ticked defaults need no apt and no network. Test: `iso/qt/host/debtools163_t.sh` (21/21, real Debian 13). **Open:** the page (item 1, Freebuff, after the merge).

The owner, after 1.6.3 Part 21 (the Linux terminal's sudo stand-in, and "command not found" saying what to install): "Is there a way to
make it and other choices as selectable options during the first-time setup wizard?" Then: "1.6.4 is fine." Debian's minimal image
has no sudo of its own (Rudolf OS's stand-in asks for the password every time; Debian's remembers it 15 minutes), no curl, no
ca-certificates, no editor, no less; the setup page (term26.js debSetupPage) asks only for the Linux password.
1. **The page** (Freebuff: a page and its tests): under the password, "Starting tools", each a checkbox with one line of what it is
   and about what it adds (download, space), the total updated as they are ticked:
   - ticked: **Debian's own sudo** (remembers your password for 15 minutes), **curl and ca-certificates** (downloads, HTTPS), **nano**
     (a simple text editor), **less** (long output a page at a time; man and git use it);
   - not ticked: git, wget, openssh-client (ssh), python3 and python3-pip, build-essential (gcc, make), htop, man-db (manual pages).
   Shown only where Debian is being set up (an administrator, the installed system), as the password is.
2. **Setup installs them** (Claude: the setup request and rudolf-debian, which run apt as root inside Debian). debian/setup takes the
   choices beside the password, as names from **one fixed list in Rudolf OS** (rudolf-debian.c, the page's list made from the same
   one): anything not on it refused, never passed to apt, so a page cannot have setup install something else as root. After "Setting
   up your account", a step "Installing your starting tools" (apt-get update, then apt-get install -y of the chosen ones, its
   progress in the page's bar as apt's own lines), inside Debian as root (run_in), with the network Debian already has.
   **Never a half-set-up Debian:** if there is no network, or a package fails, Debian is still set up and ready; the last step says
   what was not installed and the one line that adds it later (`sudo apt install ...`; 1.6.3's command-not-found says so too), and
   the page shows it. Debian's sudo installed this way replaces the stand-in in use at once (it runs /usr/bin/sudo first).
3. **A Debian already set up** is not changed: it was set up without these; the terminal's command-not-found already says what to
   install. (Settings › Apps › Linux may offer the same list later, for an installed Debian: not in this part.)
4. **Tests:** the page (each box, the total, the list as sent, an administrator only); rudolf-debian with real Debian 13 as 1.6.3's
   debterm163_t.sh makes it (a name not on the list refused before apt; the chosen ones installed from a stand-in APT repository on
   the runner, so the test does not need Debian's mirrors; no network: Debian ready, the message and the line; Debian's sudo then
   remembering the password: a second sudo within the minute asks nothing).
- **Weight:** 0 in the images; the chosen tools are downloaded at setup (the defaults about 6 MB, about 20 MB on disk).
- **The owner's checklist:** set Debian up on the Dell with the defaults: `sudo` twice in a row asks once; `curl https://example.com`
  works; `nano` opens. And once with the network off: Debian is ready and says what to install later.
- **The same idea in Rudolf OS's own first-start wizard** (its own choices, such as the desktop engine) is a separate piece of work,
  not in this part.

### Part 34. The transition suites held from 1.6.3 (1.6.3 Part 18; the owner, 2026-12-04 04:05 UTC: "wait for 1.6.4")
**Moved here from 1.6.4 (its Part 17) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). Its text is as 1.6.4 had it.

1.6.3's Part 18 (`docs/plan-1.6.3.md`) gave the transitions a choice of suites. Its first steps are in 1.6.3: the suite
chooser (#879), Fade (#948) and menus closing with a Fade (#949). The owner stopped the rest on 2026-12-04 and held four built
PRs for 1.6.4, each carrying a comment that says so:
1. **#955 Zoom**, the third suite (the page, its tests and Settings' rows).
2. **#956 Reveal**, the clip suite (the page, its tests and Settings' rows).
3. **#961 None**, the fourth choice: no animation at all.
4. **#964 The previews:** the panel's short preview of each suite.
- **What is left:** merge `main` into each (they have stood since 2026-12-04, so expect conflicts in CHANGELOG and the built
  page; CHANGELOG lines move under 1.6.4's heading), rerun their checks against Chromium's pictures, and the native side of each
  suite where its PR left it to a later step (`iso/sys/litepoint.h`'s tables, as Fade's was). Freebuff (page and native drawing);
  no security part.
- **The owner's checklist:** each suite on all three engines, opening, closing, minimizing and maximizing a window and a menu,
  with None leaving nothing animated.

### Part 35. View page source in Oracle (from 1.6.4 Part 10, item 1)
**Moved here from 1.6.4 (its Part 10, item 1) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). The item's text is as 1.6.4 had it; the rest of that part stays in 1.6.4.

1. **View page source** (Freebuff: a page and its tests, with a model to follow). Ctrl+U, the page's right-click menu ("View page
   source") and Oracle's menu open a new tab beside it, "view-source: ADDRESS", read only: the page's HTML as the server sent it,
   with line numbers, colours for tags, attributes and comments, long lines wrapped (a switch), Find (Ctrl+F), and links in it
   that open in a new tab (only http, https and relative addresses; never javascript:). The text is fetched again through the
   tab's own session (its cookies, its proxy: Tor's in a Tor window, so nothing leaves outside Tor), from the cache when it is
   there, as Chrome does; a page reached by a form's POST says it cannot be fetched again rather than sending the form a second
   time. Shown only as text (textContent, never as HTML: Part 0's Trusted Types and htmlsinks.py stay clean); more than 10 MB is
   cut, and says so. The same on the three engines (Chromium's baseline): the tab is Oracle's own page, not the engine's
   view-source: (which a Controlled Frame may not navigate to, and which Lite's WebKit draws its own way). Tests: a stand-in site
   (a page with a script, a comment, a link, a 12 MB page, a POST result), each case on Chromium and on Lite's WebKit.
### Part 36. Windows coloured by the theme (the owner, 2026-12-03 21:51 CST; both editions)
**Moved here from 1.6.4 (its Part 14) on 2026-12-05** (the owner, 2026-12-05 18:10 UTC, "Yes" to moving the short agent-only work of 1.6.4 into 1.6.3, sorted into Claude's scheduled task and Freebuff's brief). Its text is as 1.6.4 had it.

The owner: "color theme selection in display properties should be able to change the color of the window's base-layer as
well ... a checkbox should be enabled for that part of the desktop's windows to have theme-based colors instead of the
defaults. Light-mode colors would be more pastel versions of the selected colors, where dark-mode colors would be fittingly
dark similar to how the blue default window background currently is."

Today a window's base layer is fixed: white in light mode (`--wbg:#fff`), dark navy in dark mode (`--wbg:#0f172a`, with
`#111827` under the window's body and `#1e293b`/`#334155` for its panels and borders: desktop/styles25.css). Display
Properties' Accent colour (`S.accent`: the picker and its swatches) colours buttons, selections and title bars, never the
base layer.

1. **The setting.** Under Accent colour, a checkbox: **"Colour the windows with the accent colour"** (`S.wtint`, off by
   default, so nothing changes for anyone who does not choose it). Previewed at once like the other Display settings;
   Apply and Revert as they are. Settings' search finds it ("window colour", "tint", "theme").
2. **The colours, worked out from the accent, one function used everywhere** (`themeTint(accent, dark)`, in the page and
   the same numbers in C for Native's shell and apps):
   - **Light mode: a pastel of the accent.** The base layer the accent mixed far towards white (in OKLCH: lightness about
     0.97, the accent's hue, chroma kept low, about 0.02-0.03); the body and panels a step deeper; borders a step deeper
     again. Text stays the light theme's.
   - **Dark mode: dark, like today's navy.** Lightness about 0.20 (today's `#0f172a` is about 0.21), the accent's hue,
     chroma kept low (about 0.03-0.05, as the navy's), with the body, panels and borders in the same steps as today's
     `#111827`/`#1e293b`/`#334155`.
   - **Readable always:** each colour is checked against the text drawn on it (at least 4.5:1, 7:1 for body text in dark
     mode), and moved in lightness until it passes. A grey or near-black accent gives a neutral tint; a very light or very
     dark one is handled the same way.
   - The default accent (`#2563eb`) in dark mode gives about today's navy, so switching it on with the default looks
     almost the same.
3. **What is tinted:** every window's frame and body, the dialogs (`.rmbox`), and the inactive title bar. What is **not**:
   what a person writes or looks at (a document's page in WordPro, a spreadsheet's cells, Notepad's text area, a picture,
   a website in Oracle), the Start menu, the taskbar and the flyouts (they keep theirs; if the owner wants them too, a
   step of its own). High contrast always wins: with it on, the tint is off.
4. **The three engines alike** (Chromium is the baseline): the page's CSS variables on Chromium and Lite; on Native,
   rudolf-native's windows and the native apps through librudolf-ui (its colours from the same settings), drawn the same.
5. **Tests:**
   - the function: the five swatches and a set of hard accents (pure yellow, white, black, grey, a dark red), in light and
     dark: the hue kept, the lightness in range, every contrast passing;
   - Playwright pictures of Display Properties, File Explorer and a dialog with it off (unchanged from today's references)
     and on, light and dark, two accents, on Chromium; Lite's and Native's against Chromium's;
   - off by default: a fresh account's windows are exactly today's.
6. **Who:** Freebuff (page and native drawing, with the page's own as the model); Claude reviews the colour function's
   contrast checks.

## Not in 1.6.3 (rewritten for the final beta, 2026-12-03; the first version was written for the beta of 2026-11-29)
What a 1.6.3 beta built from `main` today does not have, so that its limits are known before it goes out (docs/testing.md,
"Before a beta", item 5). Everything below is either moved to a later version, waiting on the owner, or a part that ships
partly built. None of them makes the beta wrong. What a promotion to stable waits for is listed after it.
- **Part 0:** the release key's switch is not made. The beta is signed by the old key, and both keys are trusted. The
  switch comes a few weeks after 1.6.3 is on stable, on the owner's day; then item 3e and item 4 (two-step sign-in with a
  hardware key on GitHub).
- **Part 1:** the native Office apps are partly built (WordPro, SpreadsheetPro and PresentPro, each partway through its steps;
  WordPro's .RDOC files are in). None is in `NATIVE_APPS[]`, so Native still opens the page's own versions, as Chromium and
  Lite do.
- **Part 2:** fingerprint readers moved to 1.6.4 (Part 7 there).
- **Part 5:** Oracle's encrypted websites are built (steps 1 to 3). Not yet: the owner's choice of whether the browser starts
  again at sign-out (built that way; one line to change), the owner's Vivobook check, and the QEMU test for the release checks.
- **Part 6:** installing beside Windows moved to 1.6.4 (Part 4 there); Part 12 item 3 brought the installing beside back.
- **Part 7, step 2:** the extensions' policy is in, but `CRX_KEY_RUFFLE` and `CRX_KEY_FRAMES` are not made yet. Without
  them the build packs no CRX, no policy is put in place, and the desktop loads its own two copies with
  `--load-extension` as before. The announcement says so.
- **Part 8:** its twelve items are in. Not built: the list of unsaved work at sign-out, Native's transitions under hardware
  drawing with rounded corners, and item 10's last four.
- **Part 9:** PipeWire beside PulseAudio is in, with Native's recordings. The camera and microphone on Native (checklist V1,
  V2, V3 and V5) are checked on the Vivobook in this beta. Whether to keep PipeWire is the owner's.
- **Part 10:** items 2 to 8 moved to 1.6.4 (item 1 is done).
- **Part 11:** built, Automatic included. Automatic chooses the card's drawing on AMD's cards only, and Intel's get no video
  decoding in Chromium or WebKit, until checked on real hardware. The Vivobook's watts and processor load on Automatic are
  checked before stable. System health's row for it is not built.
- **Part 12:** built, and the QEMU check passes. Left: the owner's check on the Asus (beside Windows, with Extend Volume).
- **Part 13:** built. The Dell's checks are made with this beta.
- **Part 14 and Part 15:** built. Game mode does not yet cover the lock screen and the sign-in prompts.
- **Part 16:** built (#899, #919), with the page's test in `format-check.yml`. Left: the QEMU check with a USB stick device,
  and whether the typed confirmation is the stick's own name rather than the new one (the owner's).
- **Part 18:** LitePoint, Fade, Zoom, Reveal and None, and the panel's small preview of each, are in on Chromium and Lite
  (Part 34, combined). Native draws LitePoint, Reveal and None (item 7, "not at first", and Part 34), and its Settings'
  preview draws those three as the page does: Fade and Zoom are named "not on the native desktop yet" there, and its
  preview shows LitePoint for them, as its desktop does.
- **Part 19:** items 1 to 4 are built. The Drivers page and its "held" box, and item 5 (older cards), are not. No release has
  been built with an extension yet, and no NVIDIA computer has checked it.
- **Part 20:** items 1, 2, 3a to 3d, 6 and 7 are in; 3e and WebRTC moved to 1.6.4. Find in page and reader mode on saved
  pages are not built, and item 4 waits on Part 1.
- **Part 21:** Debian's own sudo, curl, ca-certificates, nano and less are in the Linux terminal's Debian image (#913),
  published by the first release run after #944.
- **Part 22 and Part 23:** built (#936, #939, #946; #929).
- **Security, low and known:** the security keys' list shows another account's key names, on purpose, because an administrator's reset reads
  it. Accounts without a disk folder, and the live system's accounts, have no session for the account check yet (1.6.4,
  Part 1).

**Before stable** (the plan's own words, part by part): Part 21's and Part 22's owner checks (a promotion waits for both),
Part 11's Vivobook readings, Part 19's first release with an extension (an extension that fails to build blocks a promotion),
and the owner's hardware checks of Parts 9, 12, 13, 16 and 23.
