# What GitHub's checks cost, measured 2026-12-11

On 2026-12-10 the repository had over 900 runs queued or running at once and a pull request waited hours; the beta waited
with it. This is the measurement of the seven days before, the findings, and what was changed. `iso/systools/checkscost.py`
prints the same measure again at any time (`python3 iso/systools/checkscost.py measure`), and `full-sweep.yml` runs it
weekly with the sweep; it only reads.

## The method

- The runs of 2026-12-04 00:13 UTC to 2026-12-11 00:17 UTC: `GET /repos/merciless146/RudolfOS/actions/runs?created=DAY..DAY`,
  a day at a time and a page at a time, deduplicated by run id. **6,265 runs** of 163 workflows.
- Queue wait is `run_started_at - created_at`; duration is `updated_at - run_started_at` for a run that ended.
- One push's runs are the runs of one (head branch, head sha) started by `push` or `pull_request`.
- The pull requests come from `GET /repos/.../pulls?state=all`, matched by head branch.
- GitHub answers a runs query with at most 1,000 runs, so the three busiest days (12-08, 12-09, 12-10) are measured to
  their newest 1,000 each: the true totals are **higher** than below, never lower.

## The numbers

| | 2026-12-04 .. 2026-12-11 |
| --- | --- |
| runs | 6,265 (163 workflows) |
| ended cancelled | **2,358 (38 %)** |
| queue wait, median | 0 s |
| queue wait, p90 | 0 s |
| queue wait, longest | **4,612 s (77 min)** |
| queue wait over 5 min | 10 runs (6 of them over 30 min) |
| duration, median | 1,328 s (22 min) |
| duration, p90 | 23,457 s (6 h 31 m) |
| duration, longest | 35,757 s (9 h 56 m) |
| run-hours in all | **7,823** |
| one push's runs | 249 pushes: median **15**, mean 22.4, p90 53, most **132**; 78 pushes started over 30 runs, 14 over 60, 2 over 100 |

Runs created before their branch's pull request closed or merged, on 88 branches: **3,365**, of which **1,742 finished
after the close** and **122 were still queued or running** when measured. 263 pull requests closed or merged in the window.
That is the largest single waste in the table: a quarter of every run in the week worked for a pull request that was
already finished, and Claude cancelled 53 by hand.

### The busiest workflows (the whole table: `checkscost.py measure --top 163`)

| workflow | runs | queue median | queue longest | duration median | cancelled |
| --- | ---: | ---: | ---: | ---: | ---: |
| oracle-native-check.yml | 249 | 0 s | 3,164 s | 3,635 s | 174 |
| dlzip-check.yml | 145 | 0 s | 0 s | 1,920 s | 49 |
| multiboot-check.yml | 142 | 0 s | 0 s | 1,338 s | 51 |
| noremote-check.yml | 125 | 0 s | 0 s | 1,093 s | 43 |
| webkit-check.yml | 116 | 0 s | 0 s | 2,747 s | 42 |
| format-check.yml | 101 | 0 s | 0 s | 2,398 s | 37 |
| xfer-check.yml | 98 | 0 s | 0 s | 1,581 s | 46 |
| drivecopy-check.yml | 97 | 0 s | 0 s | 950 s | 42 |
| netportal-check.yml | 95 | 0 s | 0 s | 1,322 s | 27 |
| emu-check.yml | 95 | 0 s | 0 s | 953 s | 50 |
| monitors-check.yml | 91 | 0 s | 0 s | 1,023 s | 42 |
| oracle-encrypted-check.yml | 90 | 0 s | 0 s | 2,763 s | 24 |
| keyswitch-check.yml | 90 | 0 s | 0 s | 766 s | 31 |
| otp-check.yml | 88 | 0 s | 0 s | 950 s | 37 |
| ownbuilds-check.yml | 88 | 0 s | 0 s | 878 s | 35 |
| native-apps-check.yml | 87 | 0 s | 0 s | 3,786 s | 36 |

## What a rebuilt page starts

Two rebuilt-page commits on `main`, and the runs they started on their own (`push`):

| commit | files | push runs |
| --- | --- | --- |
| `78c4d530` ("page rebuilt after the merge") | `iso/www/index.html`, `iso/www/a/601d361afb02bd0d.html`, `iso/www/a/f6517f5dc4ab6d50.html` | **7** |
| `2c681c87` ("page rebuilt after the merge") | `iso/www/index.html`, `iso/www/a/37d711d25dea73ec.html`, `iso/www/a/c0248099d4c051db.html` | **11** |

So a rebuilt page starts 7 to 11 of the 163 checks on `main`, not almost every check: those are the checks that load the
built page as their input, and they must keep it. **13 workflows name `iso/www/index.html` in their paths**:
drivecopy, emu, multiboot, noremote, oracle-account, oracle-file, oracle-native, oracle-same, otp, qr, smartcard, sounds
and xfer. Every one of them was read: each runs a `iso/qt/shell2` or `iso/qt/native` test that loads `iso/www/index.html`,
so the page is what they test, and each keeps it (the PR that follows this one writes the reason beside each one's paths).
What a rebuilt page does **not** start is a check of a desktop module or of a system program.

The 29 `pull_request` runs on `78c4d530` were not the page's: that commit is also a pull request's merge commit
(`oraclefile164`), so its branch's push and its pull request's checks both ran on it. A pull request that rebuilds the page
starts the 13 page checks only if the page is all it changed (the rebuild commits other sessions push are exactly that, and
7-11 runs is what they cost).

## The concurrency groups

Of the 174 workflows, 173 already had `concurrency: {group: <github.workflow>-<github.ref>, cancel-in-progress: ref != main}`.
One check did not: `blitzen-windows.yml`, which builds on a pull request and publishes on `main`. It has the same group now.
The ones deliberately without a cancel (`rudolf-release3.yml`, `extensions.yml`, `disc-whole.yml`, `sweep's own`) are
publishers or the sweep, not checks, and are left alone.

## What this changes

1. **A closed pull request's runs stop by themselves**: `.github/workflows/pr-closed-cancel.yml`, on `pull_request: closed`,
   cancels every queued or running run of that pull request's head branch. It checks nothing out, runs none of the pull
   request's code, and its token is `actions: write` only. The 1,742 runs that worked past their pull request's close, and
   the 122 that were still queued, are what it is for.
   **(2026-12-27)** Its job waits for a runner behind the runs it is to cancel, so with a long queue it came too late: 708 runs of
   merged pull requests were queued or running at once, cancelled by hand. Now each check stops its own runs the moment the pull
   request closes, and no runner is needed: it also starts on `closed`, in the concurrency group of its earlier runs, with every job
   skipped. `iso/systools/closedruns.py` says what a workflow needs and writes it (`--update`); the Full sweep check runs it, so a new
   workflow without it fails there. pr-closed-cancel.yml stays for what that does not reach (its head says which).
2. **`blitzen-windows.yml` gets the group every other check has**, so a new push cancels the build of the one it replaced.
3. **The measure is printed weekly** by `full-sweep.yml`'s `cost` job (Saturdays with the sweep, or mode `cost` by hand),
   into the run's summary, so the queue's state is visible without an agent measuring it again.

## What waits

- The measure after these changes: the same `checkscost.py measure`, a week after they merge. The numbers above are the
  "before"; the "after" has to come from real runs on `main`, and this session cannot make them.
- The queue's runners are GitHub's: cancelling a run frees a runner, and no workflow change here makes a check faster in
  itself except where its setup is cached (a step of its own, in `docs` and its PR, not here).
