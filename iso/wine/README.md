# Rudolf OS's own Wine

1.6.4 Part 9 (`docs/plan-1.6.4.md`): Debian 13's own Wine, rebuilt with the fixes below, offered in the Library as
`rudolf-wine` ("Wine with Rudolf OS's game fixes"). It is optional: Debian's Wine stays the default, and removing the
package puts Debian's back. Wine is LGPL-2.1-or-later: the patches and the full source are published with the package, and
each patch is also sent upstream to WineHQ.

- `patches/` — one file per fix, applied in the order `patches/series` gives (`patch -p1` from the top of Wine's source).
  Each file says what it fixes, the program that showed it, and its test. `series` also holds the line the package's
  description shows for each.
- `tests/` — each patch's test. They make what they need themselves (fonts with fontTools, small Windows programs with
  mingw-w64); nothing from a game is used.

| Patch | Fixes | Test |
|---|---|---|
| 0001 | win32u: a font whose OS/2 average width is zero or negative (Starport GE's Venacti Bold: -363) drew text mirror-image at a set width; its average is now measured from its glyphs | `tests/negavg_t.sh` |
| 0002 | ws2_32: the answer of `gethostbyname` was freed with the thread that asked; Starport GE reads it from another thread later and crashed. The last 64 are kept | `tests/hostthread_t.sh` |
| 0003 | wined3d: an old game whose window is larger than its picture (Starport GE, maximized) had leftovers of the video memory around it. What the window gains is black, and what the program draws or fills there stays | `tests/growclear_t.sh` |

Running a test against a Wine: `WINE=/path/to/wine sh tests/negavg_t.sh` (`EXPECT=mirrored` against an unpatched Wine,
to see the fault). `.github/workflows/wine-patch-check.yml` applies the patches to Debian 13's Wine source, builds it, runs
each test both ways and Wine's own font tests: Debian's Wine first, then Rudolf's, its built packages installed over
Debian's (as the Library's package will put them). `tests/fonttests.sh run …` and `… compare DIR` run the font tests one
Wine at a time for that. Building the package is item 2: the Library's `.github/workflows/wine-build.yml` (rudolfos-library, `wine/README.md`)
builds these patches into Debian's Wine for amd64 and i386 weekly; packaging it as `rudolf-wine` is item 3.
